// Ruch na drogach i w szklanej galerii. Rozkład na każdym pasie jest
// okresowy w długości TRASY, więc pojazd nie przyspiesza na łuku, a zmiana
// sektora widoczności nie resetuje fazy. Nawierzchnia i ruch używają tych
// samych punktów stycznych przy rondach, wiaduktach i na skraju wypieku.
import * as T from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cross, dot, float, fwidth, length, max, mix, normalGeometry, normalize,
  positionGeometry, pow, smoothstep, step, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { PLAN_TN, wPorcie21, zgiecie21 } from '../../game/ringStocznia/dzielnice21.js';
import { wPrzerwie21 } from '../../game/tor21/przerwa21.js';
import { FAZA_21, kmFali21, falaAut21, stanSwiatel21, kmEkspresu21, numerKm, punktSzyny21, lukPociagu21 } from '../../game/ringStocznia/ruchUlic21.js';
import { partia21, ustawOsie21 } from './daneDzielnic21.js';
import { swiatlaAut21, ustawOprawy21 } from './oprawy21.js';
import { piesi21, piesiNaUlicach21 } from './piesi21.js';
import { STYK_21, cienStyku21 } from './cienStyku21.js';
import { pasekTN } from './cienDzielnicy.js';
import { OSIE_MIASTA } from './materialMetropolii.js';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { normalnaSciany, swiatloUlicy } from './swiatloUlicy.js';
import { zostawZrodla } from '../swiatloZrodel.js';
const { PI,sin,abs:modul,floor,max:wieksza }=Math;
// Pojazdy nocą: latarnie z listy (`dal` — ich średnia na ulicach) i cała dawna stała, bo na wąskich ulicach latarni nie ma.
const NOCA={ nocna:1, lampy:{ dal:.15 } };

function torGeometry() {
  const pos=[], indeks=[];
  function pas(a,b,c,d) {
    const j=pos.length/3;
    pos.push(0,a,b,1,a,b,1,c,d,0,c,d);
    indeks.push(j,j+1,j+2,j,j+2,j+3);
  }
  pas(-1,0,1,0); // jezdnia
  pas(-1,-2.8,-1,0); pas(1,0,1,-2.8); pas(1,-2.8,-1,-2.8);
  pas(-.96,0,-.96,1.3); pas(.96,1.3,.96,0);
  // Cięciwy sygnalizowane w danych planu mają parę słupów i wysięgnik.
  // W pozostałych przęsłach wierzchołki podpory schodzą do punktu.
  for (const y of [-.54,.54]) {
    const i=pos.length/3;
    for (const [h,sz,m] of [[-4,.16,1.14],[-6,.113,.62],[-5,.147,.62]]) {
      for (const [a,b] of [[-.047,-1],[.047,-1],[.047,1],[-.047,1]])
        pos.push(.5+a,y*m+b*sz,h);
    }
    for(let k=0;k<8;++k) {
      const a=i+k, b=i+(k%4===3?k-3:k+1);
      indeks.push(a,b,b+4,a,b+4,a+4);
    }
  }
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3)).setIndex(indeks);
}

function materialJezdni(L,mapa,szklo=false) {
  const m=new T.MeshBasicNodeMaterial();
  m.name='Terra Nova / węzły i estakady';
  const ulica=swiatloUlicy(L,mapa);
  const norma=varyingProperty('vec3','vEstakadaN');
  const metry=varyingProperty('vec2','vEstakadaM');   // droga wzdłuż odcinka i wysokość nad jezdnią [m]
  const przejscie=varyingProperty('vec2','vZebra');
  const wyspa=varyingProperty('vec2','vAzyl');
  const wymiar=varyingProperty('vec4','vEstakadaD');
  m.positionNode=Fn(()=>{
    const a=attribute('drogaA','vec4'), b=attribute('drogaB','vec4');
    const c=attribute('lewaA','vec4'), d=attribute('lewaB','vec4');
    const g=positionGeometry;
    const N=normalize(cross(b.xyz.sub(a.xyz),c.xyz.add(d.xyz)));
    if (szklo) norma.assign(normalize(N.mul(g.z.sub(11.1).max(0).mul(.17)).add(normalize(c.xyz).mul(g.y))));
    else norma.assign(N);
    const p=mix(a.xyz,b.xyz,g.x).add(mix(c.xyz,d.xyz,g.x).mul(g.y)).toVar();
    ulica.ustaw(p,N);
    const h=g.z.toVar();
    const typ=b.w.mod(16);
    If(g.z.lessThan(-3),()=>{
      const wys=mix(c.w,d.w,g.x);
      h.assign(mix(mix(wys.mul(.21).add(3.43).negate(),wys.negate().sub(3),step(-5.5,g.z)),float(-1.85),step(-4.5,g.z)));
      If(b.w.mod(32).lessThan(15),()=>{p.assign(a.xyz); h.assign(0);});
    });
    If(typ.greaterThan(2),()=>{h.assign(h.min(0));});
    const dL=length(b.xyz.sub(a.xyz));
    metry.assign(vec2(g.x.mul(dL),h));
    const k1=step(32,b.w.mod(64)), k2=step(64,b.w.mod(128));
    wyspa.assign(vec2(step(128,b.w.mod(256)),step(256,b.w)));
    // Dwa końce tego samego fragmentu mogą należeć do różnych skrzyżowań.
    przejscie.assign(vec2(mix(float(1000),metry.x,k1),mix(float(1000),dL.sub(metry.x),k2)));
    wymiar.assign(vec4(g.y,a.w,typ,g.z));
    return p.add(N.mul(h));
  })();
  m.colorNode=Fn(()=>{
    const g=wymiar, v=abs(g.x), r=v.mul(g.y);
    const N=normalize(norma).toVar();
    // Belki, bariery i słupy mają własne ściany, a dawny wzór świecił na nie jak na jezdnię.
    const sciana=szklo ? N : mix(N,normalnaSciany(pozycjaWzglOka()),step(.02,abs(g.w)));
    // `g.w` słupów to numer wierzchołka, nie wysokość. Latarnie z listy biorą arterie i ich wiadukty (42 m szerokości): ciemny
    // asfalt bez nich schodził nocą do czerni. Węższe ulice mają lampy tuż przy krawędzi, narysowane niżej.
    // Na skrzyżowaniach latarni nie ma, stąd większa niż na gruncie część nocnej stałej.
    const swiatlo=ulica.swiatlo({ Z:N, n:sciana, K:.89, odblask:.53*.105, h:metry.y, blisko:!szklo, dawne:{ n:N }, nocna:.85,
      lampy:szklo ? null : { dal:.4, udzial:step(18,g.y) } });
    const wSwietle=(barwa,stala)=>{ const r=barwa.mul(swiatlo.natezenie(stala)).toVar(); return r.add(swiatlo.odWalki(barwa,r)); };
    // Środek drogi jest rozdzielony pasem lub podwójną linią.
    // Przerywane oznakowanie znika łagodnie poniżej jednego piksela.
    const piksel=max(.1,fwidth(r));
    const szyna=float(1).sub(smoothstep(.15,.43,abs(r.sub(2.84))));
    const kolej=step(.5,g.z).mul(float(1).sub(step(1.5,g.z)));
    const os=step(g.z, .5);
    const lokalna=step(3.5,g.z);
    const metr=metry.x;
    const ile=mix(float(1),float(2),step(9,g.y)).add(step(18,g.y).mul(2));
    const pasRuchu=g.y.mul(.77).sub(.67).div(ile);
    const kreska=pasekTN(r.sub(.67),pasRuchu,.21).mul(pasekTN(metr,11,4.5)).mul(step(1.16,r));
    const separator=float(1).sub(smoothstep(.43,1.3,r));
    const ciagla=clamp(float(.19).sub(abs(r.sub(mix(float(.49),1.27,os)))).div(piksel).add(.5),0,float(.38).div(piksel).min(1));
    const kraweznik=smoothstep(.81,.87,v);
    const latarnie=pasekTN(metr,22.5,2.4);
    const obwod=smoothstep(.95,.98,v);
    const krawedz=float(1).sub(smoothstep(.009,.027,abs(v.sub(.77))));
    const doWezla=przejscie.x.min(przejscie.y).sub(g.y.mul(.84));
    const przejazd=smoothstep(-.3,.12,doWezla);
    const doSrodka=przejscie.x.min(przejscie.y);
    const zeSwiatlami=mix(wyspa.x,wyspa.y,step(przejscie.y,przejscie.x));
    const pasy=mix(doWezla,doSrodka.sub(22.9),zeSwiatlami);
    const stop=step(abs(doSrodka.sub(33)),.29).mul(zeSwiatlami).mul(step(1.02,r));
    const zebra=max(stop,step(.73,pasy).mul(step(pasy,4.52)).mul(pasekTN(r,1.6,.81)));
    const znak=mix(max(max(ciagla,kreska),max(krawedz,zebra)),szyna,kolej).mul(przejazd);
    const asfalt=mix(vec3(.029,.044,.061),vec3(.09,.10,.125),lokalna);
    const pas=mix(asfalt,vec3(.128,.155,.171),separator.mul(os));
    const fugowanie=max(pasekTN(metr,1.84,.064),pasekTN(r,.92,.061));
    const mosiadz=pasekTN(r.sub(g.y.mul(.889)),1000,.123).mul(latarnie.mul(.57).add(.43));
    const kostka=vec3(.23,.216,.188).mul(fugowanie.mul(-.43).add(1)).add(vec3(.199,.127,.056).mul(mosiadz));
    const farba=mix(pas.add(vec3(.46,.45,.408).mul(znak)),kostka,kraweznik.mul(przejazd));
    const zrodla=latarnie.mul(przejazd).mul(obwod.add(separator.mul(os).mul(.46))).mul(float(1).sub(lokalna.mul(.63)));
    const kolor=wSwietle(farba,.13).add(vec3(1,.54,.205).mul(zrodla.mul(1.25).add(obwod.mul(przejazd).mul(.1)))).toVar();
    // Jasny azyl pomiędzy dwiema liniami i dwie listwy odblaskowe.
    const ds=abs(doSrodka.sub(25.44));
    const azyl=step(ds,3.54).mul(step(r,.84)).mul(zeSwiatlami);
    const skraj=step(3,ds);
    kolor.assign(mix(kolor,wSwietle(vec3(.39,.324,.236),.17).add(vec3(1,.514,.089).mul(skraj)),azyl));
    const poszycie=mix(vec3(.067,.093,.132),vec3(.417,.392,.337),step(-5.84,g.w));
    If(g.w.lessThan(-.25),()=>{ kolor.assign(wSwietle(poszycie,.123)); });
    if(szklo) {
      const zebraDachu=pasekTN(metr,10,.63), zebraPodpor=pasekTN(metr,33,.98);
      // Miedziane żebra, podświetlony gzyms i morska tafla szkła.
      const dach=step(10.98,g.w);
      const belka=zebraPodpor;
      const zloty=wSwietle(vec3(.69,.46,.223),.49);
      const listwa=step(10.67,g.w).mul(step(g.w,11.62)).add(step(g.w,1.21));
      const szklo=wSwietle(vec3(.031,.094,.113),.32).add(vec3(.061,.083,.086).mul(zostawZrodla(.3)));
      const mosiadz=mix(szklo,zloty,zebraDachu);
      const pas=mix(vec3(.008,.015,.022),mosiadz,dach);
      If(g.w.greaterThan(1.21).and(g.w.lessThan(10.67)).and(belka.lessThan(.32)),()=>{ Discard(); });
      kolor.assign(mix(pas,zloty,belka).add(vec3(.684,.332,.116).mul(listwa)));
    }
    return vec4(kolor,1);
  })();
  return m;
}

// Auta i dostawcze vany. Mniejsze źródła światła poszerzają się o ułamek
// piksela wraz z odległością od kamery. Tył czerwony, przód chłodnobiały.
function geometriaAut() {
  const pos=[],indeks=[],kolor=[];
  const przekroj=[[-3,.38],[-2.81,1.46],[-1.85,1.52],[-1.21,2.13],[.93,2.13],[2.12,1.4],[2.98,1.13],[3,.38]];
  function sciana(A,B,C,D,id) {
    const v=pos.length/3;
    for (const p of [A,B,C,D]) { pos.push(...p); kolor.push(id); }
    indeks.push(v,v+1,v+2,v,v+2,v+3);
  }
  for (let i=0;i<przekroj.length-1;i++) {
    const [x,z]=przekroj[i], [u,v]=przekroj[i+1];
    sciana([x,-1.23,z],[u,-1.23,v],[u,1.23,v],[x,1.23,z],i===2 || i===4 ? 1:0);
  }
  for (const k of [-1,1]) {
    const y=k*1.23;
    sciana([-3,y,.38],[3,y,.38],[2.12,y,1.4],[-2.81,y,1.46],0);
    sciana([-1.85,y,1.46],[2.12,y,1.4],[.93,y,2.13],[-1.21,y,2.13],1);
    const x=k*3.1;
    sciana([x,-1.1,.69],[x,1.1,.69],[x,1.1,1.07],[x,-1.1,1.07],k>0?2:3);
  }
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('latarnia',new T.Float32BufferAttribute(kolor,1)).setIndex(indeks);
}

// Bliskie pojazdy TN zachowują nachylenie, barwę karoserii i punkty
// odbicia z tego samego rekordu, z którego korzysta ruch daleki.
function lakierTN(los) {
  const chlodny=mix(vec3(.033,.073,.117),vec3(.308,.46,.54),smoothstep(.07,.53,los));
  const jasny=mix(vec3(.701,.59,.403),vec3(.74,.138,.049),smoothstep(.81,.9,los));
  return mix(chlodny,jasny,smoothstep(.57,.59,los));
}

function pojazdTN(L,mapa,sygnaly) {
  const m=new T.MeshBasicNodeMaterial();
  m.name='Terra Nova / komunikacja miejska z bliska';
  const ulica=swiatloUlicy(L,mapa);
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const g=positionGeometry, n=normalGeometry, X=b.xyz, Z=c.xyz, Y=cross(Z,X);
  m.positionNode=Fn(()=>{
    ulica.ustaw(a.xyz,Z);
    return a.xyz.add(X.mul(g.x)).add(Y.mul(g.y)).add(Z.mul(g.z));
  })();
  m.colorNode=Fn(()=>{
    const N=normalize(X.mul(n.x).add(Y.mul(n.y)).add(Z.mul(n.z))).toVar();
    const V=normalize(pozycjaWzglOka().negate()).toVar();
    const k=attribute('color','vec4');
    const F=pow(clamp(dot(N,V),0,1).oneMinus(),4);
    const swiatlo=ulica.swiatlo({ Z, n:N, K:.83, odblask:.36*.105, h:g.z, ...NOCA });
    const spokojna=swiatlo.natezenie(.13).toVar(), energia=spokojna.add(swiatlo.walka).toVar();
    const metal=mix(k.rgb,lakierTN(b.w),step(abs(k.a.sub(.11)),.015));
    const blik=pow(max(0,dot(N,normalize(V.add(L)))),43);
    const lakier=metal.add(blik.mul(.26)).mul(smoothstep(-.2,.86,g.z).mul(.81).add(.19)).toVar(), bezWalki=lakier.mul(spokojna).toVar();
    const jasnosc=bezWalki.add(swiatlo.odWalki(lakier,bezWalki));
    const wynik=jasnosc.add(vec3(.076,.097,.128).mul(F).mul(zostawZrodla(swiatlo.dzien.mul(.7).add(.05)))).toVar();
    If(abs(k.a.sub(.35)).lessThan(.025),()=>{
      const barwa=mix(vec3(.019,.052,.079),vec3(.215,.351,.427),F.add(smoothstep(1.3,2.4,g.z).mul(.41)));
      wynik.assign(barwa.add(energia.mul(.109)).add(vec3(.144,.072,.022).mul(smoothstep(1.97,2.15,g.z))));
    });
    If(k.a.greaterThan(.61),()=>{
      const lampa=mix(vec3(2.84,.01,.004),vec3(2.54,2.031,1.58),step(.758,k.a));
      wynik.assign(mix(lampa,vec3(1.41,.655,.216),step(.849,k.a)));
      // Ujemny indeks odróżnia optykę sygnalizatora od świateł auta.
      // W obu kasetach zapala się tylko jeden z trzech kloszy.
      If(b.w.lessThan(-.5),()=>{
        const faza=mix(sygnaly.x,sygnaly.y,step(b.w,-1.5));
        const indeks=step(.754,k.a).add(step(.95,k.a));
        const jasny=step(abs(faza.sub(indeks)),.25);
        const barwa=mix(mix(vec3(5.1,.042,.024),vec3(3.21,1.64,.015),step(.5,indeks)),
          vec3(.022,3.8,1.19),step(1.5,indeks));
        wynik.assign(mix(barwa.mul(.016).add(.017),barwa,jasny));
      });
    });
    return vec4(wynik,1);
  })();
  return m;
}

// Zachowujemy jeden bufor odbić nawet przy zmianie siatki nad kołami.
// Przejście następuje w odległości około 30–40 pikseli długości nadwozia.
// Cień styku sięga dalej niż model, więc bierze rekord przed tym progiem.
function rozdzielAuta(auta,modele,oko,styk) {
  const a=auta.d;
  let blisko=0;
  for(let i=0;i<auta.n;i++) {
    const j=i*12;
    const wymiar=a[j+3];
    const d2=(a[j]-oko.x)**2+(a[j+1]-oko.y)**2+(a[j+2]-oko.z)**2;
    const typ=wymiar>1.64?2:wymiar>1.22?1:0;
    styk.auto(a,j,typ,d2);
    if(d2>(146*wymiar+49)**2) continue;
    const p=modele[typ];
    if(p.n>=p.ile) continue;
    const k=p.n++*16;
    for(let b=0;b<12;b++) p.d[k+b]=a[j+b];
    a[j+11]=1;
    blisko++;
  }
  return blisko;
}

function materialAut(L,mapa) {
  const m=new T.MeshBasicNodeMaterial();
  m.name='Terra Nova / ruch na ulicach';
  m.side=T.DoubleSide;
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const rodzaj=attribute('latarnia','float'), ulica=swiatloUlicy(L,mapa);
  m.positionNode=Fn(()=>{
    ulica.ustaw(a.xyz,c.xyz);
    const g=positionGeometry, x=b.xyz, n=c.xyz;
    // Zderzak wyprzedza o kilka cm przekrój kabiny.
    const p=mix(float(1),float(1.11),step(1.5,rodzaj));
    const punkt=x.mul(g.x.mul(a.w)).add(cross(n,x).mul(g.y.mul(p))).add(n.mul(g.z.mul(p)));
    return a.xyz.add(punkt.mul(c.w.oneMinus()));
  })();
  m.colorNode=Fn(()=>{
    const z=rodzaj;
    const g=positionGeometry;
    const kolor=lakierTN(b.w).toVar();
    const szyba=mix(vec3(.014,.028,.045),vec3(.095,.23,.275),smoothstep(1.55,2.13,g.z));
    const slup=float(1).sub(smoothstep(.05,.17,abs(g.x)));
    If(z.greaterThan(.5),()=>{ kolor.assign(mix(szyba,kolor,slup)); });
    const kolo=length(vec3(abs(g.x).sub(1.94),g.z.sub(.47),0));
    kolor.assign(mix(vec3(.015,.021,.031),kolor,smoothstep(.35,.52,kolo)));
    kolor.mulAssign(smoothstep(.21,.79,g.z));
    // Dawniej auto z dali nie znało światła i świeciło samym lakierem. Teraz ma ten sam wzór co model z bliska.
    const swiatlo=ulica.swiatlo({ Z:c.xyz, n:normalnaSciany(pozycjaWzglOka()), K:.83, odblask:.36*.105, h:g.z, ...NOCA });
    kolor.mulAssign(mix(vec3(1),swiatlo.natezenie(.13).add(swiatlo.walka),swiatlo.gi));
    If(z.greaterThan(1.5),()=>{
      const v=normalize(pozycjaWzglOka().negate());
      const znak=mix(float(1),-1,step(2.5,z));
      const widoczne=dot(v,b.xyz).mul(znak).mul(.47).add(.53);
      const lampy=mix(float(.06),1,smoothstep(.37,.6,abs(g.y)));
      kolor.assign(mix(vec3(2.02,2.28,2.44),vec3(2.65,.105,.021),step(2.5,z)).mul(widoczne).mul(lampy));
    });
    return vec4(kolor,1);
  })();
  return m;
}

const a={}, b={}, p={}, q={};
const wOkolicy = (s,L) => s-L*Math.round(s/L);
const modulo = (a,n) => a-n*floor(a/n);
// Rama z planu stoi poziomo także na pochyłej jezdni: na zjeździe (do 12%) zderzaki furgonu mijałyby nawierzchnię o pół metra.
// `spad` — przyrost wysokości na metr jazdy.
function pochyl(q,spad) {
  if(spad===0) return;
  const l=1/Math.sqrt(1+spad*spad), {ax,ay,az,nx,ny,nz}=q;
  q.ax=(ax+nx*spad)*l; q.ay=(ay+ny*spad)*l; q.az=(az+nz*spad)*l;
  q.nx=(nx-ax*spad)*l; q.ny=(ny-ay*spad)*l; q.nz=(nz-az*spad)*l;
}
// Jezdnia między końcami odcinka jest prosta, a grunt zawiniętego tarasu wygięty, więc w środku długiego odcinka wisi nad nim
// do pół metra. O tyle trzeba podnieść auto, latarnię i sygnalizator, inaczej koła i cień wchodzą pod asfalt.
//   krzywiznaOdcinka — 0 poza łukiem; podniesienie — w miejscu f (0…1) odcinka od t1 do t2 [m]
const wzniesienie=t=>{ const q=Math.min(wieksza(0,t-PLAN_TN.zalom),PLAN_TN.dlugoscLuku); return q*q/2+PLAN_TN.dlugoscLuku*wieksza(0,t-PLAN_TN.zalom-PLAN_TN.dlugoscLuku); };
const krzywiznaOdcinka=(u,s,t1,t2)=>t1===t2 || wieksza(t1,t2)<=PLAN_TN.zalom || Math.min(t1,t2)>=PLAN_TN.zalom+PLAN_TN.dlugoscLuku ? 0 : zgiecie21(u,s)*PI/2/PLAN_TN.dlugoscLuku;
const podniesienie=(k,t1,t2,f)=>k===0 ? 0 : k*(wzniesienie(t1)*(1-f)+wzniesienie(t2)*f-wzniesienie(t1+(t2-t1)*f));
// Osłony nad fragmentami linii między dworcami. Ta sama cięciwa i te
// same skosy co podtorze. Poniżej zostaje wolny widok na wagony.
function dachTorow() {
  const pos=[], indeks=[];
  const przekroj=[[-1.62,0],[-1.62,1.2],[-1.62,11.1]];
  for(let i=1;i<=9;++i) {
    const k=PI*(1-i/9);
    przekroj.push([1.62*Math.cos(k),11.1+6.3*sin(k)]);
  }
  przekroj.push([1.62,1.2],[1.62,0]);
  for(let i=0;i<przekroj.length;++i) {
    const [y,z]=przekroj[i], j=i*2;
    pos.push(0,y,z,1,y,z);
    if(i>0) indeks.push(j-2,j-1,j,j,j-1,j+1);
  }
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3)).setIndex(indeks);
}

// Największa odległość środka komórki od oka, przy której odcinek drogi wchodzi do przebudowy. Listy dróg komórek
// są posortowane malejąco po tej wartości (`metropolia21.js: dzialki`) — `drogi` kończy pętlę na pierwszym za daleko.
export function zasiegDrogi21(r,j) {
  const pas=r[j+9];
  return (r[j+10]&1)?19100:pas===11?3410:pas>=10?5290:7720;
}

// Odcinki ulic wzdłuż ringu przy przerwie na tor szybkiego ruchu: środek i połowa rozpiętości razem ze skosami jezdni [m od
// początku okresu]. Odcinek przecięty krawędzią miasta znika cały, a z nim latarnie, sygnalizatory, piesi i jadące po nim auta.
function rozpietosciUlic(r,skala) {
  const w=new Float32Array(r.length/6);
  for(let j=0;j<r.length;j+=12) {
    const kat=Math.atan2(r[j+4]-r[j+1],r[j+3]-r[j]);
    let lo=Infinity, hi=-Infinity;
    for(let m=0;m<2;m++) {
      const s=r[j+3*m]*skala, a=r[j+6+m], e=modul(Math.cos(a))*r[j+8]/2/wieksza(.68,sin(a-kat))+1;
      lo=Math.min(lo,s-e); hi=wieksza(hi,s+e);
    }
    w[j/6]=(lo+hi)/2; w[j/6+1]=(hi-lo)/2;
  }
  return w;
}

export function transport21(o,u,dane,rama,L,zestaw,ruchNaDachu,poza) {
  const { drogi:r,ciagi,ulice,kolej,swiatla }=dane;
  const rozpietosc=o.przerwa ? rozpietosciUlic(r,u.skala) : null;
  // `pocz` — początek okresu planu na łuku (dach tarasu ma własny).
  const uciety=(pocz,j)=>rozpietosc!==null && wPrzerwie21(o,pocz+rozpietosc[j/6],rozpietosc[j/6+1]);
  // Miasto rozrywki: odcinek ulicy przecięty granicą też znika cały. Dach tarasu nad nim zostaje, więc to osobne pytanie.
  const polowaUlicy=o.miastoB ? Float32Array.from({length:r.length/12},(_,i)=>Math.hypot(r[i*12+3]-r[i*12],r[i*12+4]-r[i*12+1])/2+r[i*12+8]/2) : null;
  const wMiescie=(pocz,j)=>polowaUlicy!==null && o.miastoB.usuwa(pocz+r[j+11]*u.skala,(r[j+1]+r[j+4])/2,polowaUlicy[j/12]);
  const kolebka=partia21('Świetliki',dachTorow(),materialJezdni(L,dane.mapa,true),784,['drogaA','drogaB','lewaA','lewaB']);
  kolebka.mesh.material.name='Terra Nova / szlak pod szkłem';
  kolebka.mesh.material.side=T.DoubleSide;
  const jezdnia=partia21('Estakady',torGeometry(),materialJezdni(L,dane.mapa),10800,['drogaA','drogaB','lewaA','lewaB']);
  const odnoga=partia21('Ulice',torGeometry(),jezdnia.mesh.material,18100,['drogaA','drogaB','lewaA','lewaB']);
  odnoga.mesh.geometry.setDrawRange(0,6);
  odnoga.koszt=2;
  const latarnie=ustawOprawy21();
  const auta=partia21('Auta',geometriaAut(),materialAut(L,dane.mapa),8240,OSIE_MIASTA,true);
  const reflektory=swiatlaAut21(auta,L);
  const blisko=zestaw('Kolej',10,true), daleko=zestaw('Kolej-LOD',84,true);
  const ludzie=piesi21(o,rama,L,dane.mapa);
  const chodniki=piesiNaUlicach21(dane,odnoga,ludzie.piesi);
  const styk=cienStyku21(L,dane.mapa);
  const fazy=uniform(new T.Vector2());
  const lakier=pojazdTN(L,dane.mapa,fazy);
  const semafory=zestaw('Sygnal',64,false,lakier);
  const sygnalNaOdcinku=new Map();
  for(const slup of swiatla.slupy) {
    const lista=sygnalNaOdcinku.get(slup.j);
    if(lista) lista.push(slup); else sygnalNaOdcinku.set(slup.j,[slup]);
  }
  const detale=[zestaw('Taksowka',176,true,lakier),zestaw('Kurier',96,true,lakier),zestaw('Omnibus',96,true,lakier)];
  const flota=[auta,blisko,daleko,ludzie.piesi,styk.partia,reflektory,...detale];
  const pasy=[];
  function pas(nr,v,y,odstep,trasa=ciagi[nr]) {
    const wezly=nr===9?trasa.wezly:swiatla.glowne[nr];
    const fala=wezly?.length ? falaAut21(trasa,wezly,v,nr===9) : null;
    const n=fala?fala.n:Math.round(trasa.dl/odstep);
    pasy.push({nr,v,y,n,odstep:trasa.dl/n,trasa,fala});
  }
  for(const z of [-1,1]) {
    for(let i=0;i<4;i++) pas(0,z*(41-4*i),z*(2.61+i*3.88),84+13*i);
    for(let i=2;i<=7;i++) {
      const osiedle=i===2 || i===7;
      pas(i,z*(osiedle?13:19),z*(osiedle?3.02:2.61),117);
      pas(i,z*(osiedle?11:15),z*(osiedle?7.68:10.34),149);
    }
  }
  pas(1,1,0,4100);
  const rozstawCzasu=kolej.okres/pasy[pasy.length-1].n;
  for(const aleja of swiatla.boczne) {
    pas(9,16,6.52,0,aleja);
    pas(9,-16,-6.52,0,aleja);
  }
  let poczatekSwiatel=0;
  // Lista bocznych ulic przy oku w dwóch kompletach jak chodniki (`piesi21.js`): przebudowa w porcjach pisze do
  // `boczneB`, `dojazdy` co klatkę czytają `boczne`; `zatwierdz` na końcu przebudowy zamienia komplety.
  let boczne=new Int32Array(2*12500), boczneB=new Int32Array(2*12500);
  let uzyte=0, uzyteB=0;
  function odnow() { uzyteB=0; chodniki.odnow(); styk.odnow(); }
  function zatwierdz() {
    const t=boczne; boczne=boczneB; boczneB=t; uzyte=uzyteB;
    chodniki.zatwierdz(); styk.zatwierdz();
  }
  function przesun(dx,dy) { chodniki.przesun(dx,dy); styk.przesun(dx,dy); }
  function drogi(k,fragment,od,pozycja,adres,montaz) {
    for (let z=0;z<fragment.length;++z) {
      const j=fragment[z];
      if (od > zasiegDrogi21(r,j)**2) break;
      const s=k*u.okres+r[j+11]*u.skala;
      const pas=r[j+9], most=r[j+10]&1, leg=(r[j+10]&2) && !kolej.podstawa[j/12];
      const t=(r[j+1]+r[j+4])/2;
      const mala=pas>=10;
      if (wPorcie21(o,s,t,52) || uciety(k*u.okres,j) || wMiescie(k*u.okres,j)) continue;
      const id=adres(k,dane.n+j/12);
      if (!montaz.obecny(id)) continue;
      rama.punkt(s,t,5,p);
      const dl2=(p.x-pozycja.x)**2+(p.y-pozycja.y)**2+(p.z-pozycja.z)**2;
      if (dl2>(most?18300:pas===11?2610:mala?4480:6970)**2) continue;
      if (pas>=8 && !swiatla.wybrane[j/12] && dl2<(pas===11?1120:pas===10?1590:2350)**2) {
        boczneB[uzyteB++]=k; boczneB[uzyteB++]=j;
      }
      const kat=Math.atan2(r[j+4]-r[j+1],r[j+3]-r[j]);
      const s1=s+(r[j]-r[j+11])*u.skala, s2=s+(r[j+3]-r[j+11])*u.skala;
      // Różne poziomy ścieralnych warstw eliminują migotanie
      // asfaltu na skrzyżowaniu arterii z ulicą poprzeczną.
      const h=most?.13:pas===11?.09:mala?.24:pas>=8?.36:.45;
      rama.punkt(s1,r[j+1],r[j+2]+h,a,r[j+6]-PI);
      rama.punkt(s2,r[j+4],r[j+5]+h,b,r[j+7]-PI);
      const w=r[j+8]/2;
      const w1=w/wieksza(.68,sin(r[j+6]-kat)), w2=w/wieksza(.68,sin(r[j+7]-kat));
      if(!most && w===21 && dl2<1350**2 && swiatla.wygas[j/12]) {
        const lista=sygnalNaOdcinku.get(j);
        if(lista) for(const slup of lista) {
          const ds=r[j+3]-r[j], dt=r[j+4]-r[j+1], f=Math.min(1,wieksza(0,((slup.s-r[j])*ds+(slup.t-r[j+1])*dt)/(ds*ds+dt*dt)));
          rama.punkt(k*u.okres+slup.s*u.skala,slup.t,slup.h+podniesienie(krzywiznaOdcinka(u,s,r[j+1],r[j+4]),r[j+1],r[j+4],f),q,slup.kat);
          ustawOsie21(semafory,q,id,1,slup.poprzeczna?-2:-1);
          styk.postaw(q,STYK_21.SYGNAL,1,pozycja);
        }
      } else if(!most || pas===0) {
        if(w>=12 && dl2<(pas===0?2150:pas===10?962:1320)**2 && !poza(p,157)) {
          const ds=r[j+3]-r[j],dt=r[j+4]-r[j+1];
          const odcinek=Math.hypot(ds,dt);
          if(odcinek>35) {
            const srodek=(r[j+2]+r[j+5])*.5+h+podniesienie(krzywiznaOdcinka(u,s,r[j+1],r[j+4]),r[j+1],r[j+4],.5);
            for(let str=-1;str<=1;str+=2) {
              const y=pas===0?0:w*.961*str;
              rama.punkt(s-dt*y*u.skala/odcinek,t+ds*y/odcinek,srodek,q,kat);
              ustawOsie21(latarnie,q,id,pas===0?1.32:1,(j%79)/79);
              styk.postaw(q,STYK_21.LATARNIA,pas===0?1.32:1,pozycja);
              if(pas===0) break;
            }
          }
        }
      }
      const part=!most ? odnoga : jezdnia;
      const i=16*part.n, d=part.d;
      part.adresy[part.n++]=id;
      d[i]=a.x; d[i+1]=a.y; d[i+2]=a.z; d[i+3]=w;
      d[i+4]=b.x; d[i+5]=b.y; d[i+6]=b.z;
      d[i+7]=(leg&&most?16:0)+(pas<=1?pas:most?2:mala?4:3)+((r[j+10]&24)<<2)+128*swiatla.zebry[j/12];
      d[i+8]=a.ax*w1; d[i+9]=a.ay*w1; d[i+10]=a.az*w1; d[i+11]=r[j+2];
      d[i+12]=b.ax*w2; d[i+13]=b.ay*w2; d[i+14]=b.az*w2; d[i+15]=r[j+5];
      if(!most && dl2<657**2) chodniki.dopisz(i,j);
      if(pas===1 && kolej.tunele[j/12]) {
        const z=16*kolebka.n;
        for(let l=0;l<16;l++) kolebka.d[z+l]=d[i+l];
        kolebka.adresy[kolebka.n++]=id;
      }
    }
  }

  // Na bocznych ulicach pojazdy są gęstsze przy bulwarach. Rozstaw
  // i prędkość obejmują całą ulicę, a nie każdy z jej fragmentów.
  function dojazdy(czas) {
    for(let i=0;i<uzyte;i+=2) {
      const rep=boczne[i], j=boczne[i+1], l=j/3;
      const klasa=r[j+9], ds=r[j+3]-r[j], dt=r[j+4]-r[j+1];
      const dl=ulice[l+1], krok=ulice[l+2], vel=ulice[l+3];
      const przesuniecie=klasa===8 ? 0:klasa===9 ? 4.1:klasa===10 ? 3.2:2.24, spad=(r[j+5]-r[j+2])/dl;
      const wysokosc=(r[j+10]&1)?.19:klasa===11?.16:klasa===10?.31:.49, krzywa=krzywiznaOdcinka(u,u.okres*rep+u.skala*r[j+11],r[j+1],r[j+4]);
      for(let str=1;str>=-1;str-=2) {
        const odjazd=czas*vel*str+(str<0?37:0)-ulice[l];
        const cykl=floor(odjazd/krok);
        let nr=-cykl;
        for(let x=odjazd-krok*cykl;x<dl;x+=krok,nr++) {
          const f=x/dl;
          const s=u.okres*rep+u.skala*(r[j]+ds*f-str*dt/dl*przesuniecie);
          const t=r[j+1]+dt*f+str*ds/dl*przesuniecie;
          const h=r[j+2]+(r[j+5]-r[j+2])*f+wysokosc+podniesienie(krzywa,r[j+1],r[j+4],f);
          rama.punkt(s,t,h,q,Math.atan2(dt,ds)+(str<0?PI:0));
          if(poza(q,130)) continue;
          pochyl(q,spad*str);
          const los=Math.imul((krok*29+str*1023+nr)|0,0x243f6a89)>>>0;
          ustawOsie21(auta,q,0,los%13===1?1.52:1,(los&1023)/1024);
        }
        if(klasa===8) break;
      }
    }
  }

  function ekspres(part,s,q,tor,m) {
    const j=part.n*16+12;
    ustawOsie21(part,q,0,-2,1,1);
    if (!tor) {
      part.d[j+2]=0;
      return;
    }
    punktSzyny21(tor,r,m-73,u,s,p);
    rama.punkt(p.s,p.t,p.h,a);
    punktSzyny21(tor,r,m+73,u,s,p);
    rama.punkt(p.s,p.t,p.h,b);
    lukPociagu21(a,q,b,part.d,j);
  }

  // Po F9 ustawiamy najbliższy ekspres w kadrze. Zwykła zmiana
  // kilometrażu, sektora, LOD ani cofnięcie kamery nie zatrzymuje ruchu.
  let poczatek=null, odStacji=0;
  const kursy=Math.round(o.obwod/78.4), dystans=o.obwod/kursy;
  // KULA ODCINKA DROGI (środek i promień względem początku ramy): pojazd na odcinku, którego kula leży poza
  // zasięgiem albo poza stożkiem widoku, i tak odpadłby po `rama.punkt` — pomijamy go przed tym rachunkiem.
  // Trzy okresy planu wokół oka (miejsce z k mod 3), ważność po `rama.wersja` (zmiana początku ramy).
  const nOdc=r.length/12, kulaK=new Int32Array(3*nOdc).fill(0x7fffffff), kulaW=new Int32Array(3*nOdc);
  const kula=new Float32Array(12*nOdc), srodek={x:0,y:0,z:0};
  function kulaOdcinka(k,g,u0) {
    const i=(((k%3)+3)%3)*nOdc+g/12;
    if (kulaK[i]!==k || kulaW[i]!==rama.wersja) {
      const ds=r[g+3]-r[g], dt=r[g+4]-r[g+1];
      rama.punkt(u0+u.skala*r[g],r[g+1],r[g+2],a);
      rama.punkt(u0+u.skala*r[g+3],r[g+4],r[g+5],b);
      rama.punkt(u0+u.skala*(r[g]+ds*.5),r[g+1]+dt*.5,(r[g+2]+r[g+5])*.5,p);
      const da=Math.sqrt((a.x-p.x)**2+(a.y-p.y)**2+(a.z-p.z)**2), db=Math.sqrt((b.x-p.x)**2+(b.y-p.y)**2+(b.z-p.z)**2);
      // zapas: przesunięcie pasa w bok (do ~15 m), wysokość pojazdu, strzałka łuku tarasu między końcami
      kula[4*i]=p.x; kula[4*i+1]=p.y; kula[4*i+2]=p.z; kula[4*i+3]=wieksza(da,db)*1.08+32;
      kulaK[i]=k; kulaW[i]=rama.wersja;
    }
    return 4*i;
  }
  // true — żaden pojazd odcinka nie przejdzie testu odległości `zasieg` ani stożka `poza(q, pr)`.
  function odcinekPoza(k,g,u0,oko,zasieg,pr) {
    const i=kulaOdcinka(k,g,u0), R=kula[i+3];
    srodek.x=kula[i]; srodek.y=kula[i+1]; srodek.z=kula[i+2];
    const dx=srodek.x-oko.x, dy=srodek.y-oko.y, dz=srodek.z-oko.z, d=zasieg+R;
    return dx*dx+dy*dy+dz*dz>d*d || poza(srodek,pr+2*R);
  }
  // WIDOCZNE KAWAŁKI TRASY. Z tysięcy pojazdów planu w stożku kamery jeździ kilka, więc najpierw przeglądamy odcinki trasy (paczkami
  // po 16, każda z własną kulą), a pętla pasa skacze po samych pojazdach, które mogą na nich stać. Dokładne testy pojazdu zostają te same.
  const PACZKA=16, przeglady=new Map();
  let numerPrzegladu=0;
  function przeglad(trasa) {
    let w=przeglady.get(trasa);
    if (!w) {
      const n=Math.ceil(trasa.odcinki.length/PACZKA);
      przeglady.set(trasa,w={ n, numer:0, ile:0, od:new Float64Array(trasa.odcinki.length), do:new Float64Array(trasa.odcinki.length),
        kulaK:new Int32Array(3*n).fill(0x7fffffff), kulaW:new Int32Array(3*n), kula:new Float32Array(12*n) });
    }
    return w;
  }
  function kulaPaczki(w,trasa,k,nr,u0) {
    const i=(((k%3)+3)%3)*w.n+nr;
    if (w.kulaK[i]!==k || w.kulaW[i]!==rama.wersja) {
      const l0=nr*PACZKA, l1=Math.min(trasa.odcinki.length,l0+PACZKA);
      let x=0, y=0, z=0, R=0;
      for (let l=l0;l<l1;++l) { const j=kulaOdcinka(k,trasa.odcinki[l],u0); x+=kula[j]; y+=kula[j+1]; z+=kula[j+2]; }
      x/=l1-l0; y/=l1-l0; z/=l1-l0;
      for (let l=l0;l<l1;++l) { const j=kulaOdcinka(k,trasa.odcinki[l],u0); R=wieksza(R,Math.sqrt((kula[j]-x)**2+(kula[j+1]-y)**2+(kula[j+2]-z)**2)+kula[j+3]); }
      w.kula[4*i]=x; w.kula[4*i+1]=y; w.kula[4*i+2]=z; w.kula[4*i+3]=R+1;
      w.kulaK[i]=k; w.kulaW[i]=rama.wersja;
    }
    return 4*i;
  }
  // Kilometry [od, do] kawałków, których `odcinekPoza` nie odrzuca. `okno` — połowa okna kilometrażu wokół oka (0 — cała trasa).
  function widoczne(trasa,k,u0,sOka,oko,zasieg,pr,okno) {
    const w=przeglad(trasa);
    if (w.numer===numerPrzegladu) return w;
    const {km,odcinki}=trasa, pocz=r[odcinki[0]]+u0-sOka;
    let ile=0, ostatni=-2;
    w.numer=numerPrzegladu;
    for (let nr=0;nr<w.n;++nr) {
      const l0=nr*PACZKA, l1=Math.min(odcinki.length,l0+PACZKA);
      if (okno>0 && modul(wOkolicy(pocz+(km[l0]+km[l1])*.5,u.okres))-(km[l1]-km[l0])*.5>okno) continue;
      const i=kulaPaczki(w,trasa,k,nr,u0), R=w.kula[i+3], d=zasieg+R;
      srodek.x=w.kula[i]; srodek.y=w.kula[i+1]; srodek.z=w.kula[i+2];
      const dx=srodek.x-oko.x, dy=srodek.y-oko.y, dz=srodek.z-oko.z;
      if (dx*dx+dy*dy+dz*dz>d*d || poza(srodek,pr+3*R)) continue;
      for (let l=l0;l<l1;++l) {
        if (odcinekPoza(k,odcinki[l],u0,oko,zasieg,pr)) continue;
        if (l===ostatni+1) w.do[ile-1]=km[l+1]; else { w.od[ile]=km[l]; w.do[ile++]=km[l+1]; }
        ostatni=l;
      }
    }
    w.ile=ile;
    return w;
  }
  // Zielona fala: czy grupa aut z cyklu `c` może stać na widocznym kawałku trasy.
  function cyklWidoczny(fala,c,w) {
    const od=fala.zakres[2*c], kon=fala.zakres[2*c+1], L=fala.dl;
    for (let i=0;i<w.ile;++i) {
      const a=w.od[i]-1, b=w.do[i]+1;
      if ((od<=b && kon>=a) || (od+L<=b && kon+L>=a) || (od-L<=b && kon-L>=a)) return true;
    }
    return false;
  }
  // `odMiasta` — odległość oka od bryły miasta w przekroju ringu (dolne ograniczenie odległości do każdego pojazdu):
  // pas, którego zasięg jest mniejszy, nie ma czego pokazać i jego pętla się nie liczy (oko wysoko nad ringiem).
  function ruch(sOka,oko,czas,x0,y0,stan,adres,montaz,odMiasta=0) {
    for (const p of flota) p.n=0;
    const rep=floor(sOka/u.okres);
    const urwane=montaz.rewizja!==0;
    if (poczatek===null) {
      poczatek=sOka+370-czas*47;
      poczatekSwiatel=czas-5;
      let min=Infinity;
      for(const postoj of kolej.perony) {
        const s=dane.domy[postoj.i]*u.skala;
        const od=modul(wOkolicy(s-sOka-206,u.okres));
        if (od<min) {
          min=od;
          odStacji=postoj.czas-11-czas;
        }
      }
    }
    const start=czas*47+poczatek;
    // Pociągi nad palmiarniami. Odcinki przez fundamenty portów
    // prowadzą pod powierzchnią. Osobny tor biegnie wewnątrz miasta.
    const dyst=o.obwod / Math.round(o.obwod/(o.krok*2));
    const r0=Math.round((sOka-start)/dyst);
    for (let i=r0-6;i<=r0+6 && odMiasta<20300;++i) {
      const s=start+i*dyst;
      if (wPorcie21(o,s,0,74)) continue;
      rama.punkt(s,-153,49,q);
      const d=(q.x-oko.x)**2+(q.y-oko.y)**2+(q.z-oko.z)**2;
      if (d<20300**2) ekspres(d<5200**2?blisko:daleko,s,q);
    }
    // Dojazd do dworców między torowiskiem i ogrodami tylnymi.
    // Nierówny rytm, identyczny na styku sąsiednich przęseł. Dwa pasy.
    for(let kierunek=-1;kierunek<=1 && odMiasta<4030;kierunek+=2) {
      const odjazd=czas*14.1*kierunek+25*kierunek;
      const srodek=Math.round((sOka-odjazd)/dystans);
      for(let j=srodek-53;j<=srodek+53;++j) {
        const cykl=j-kursy*floor(j/kursy);
        const los=Math.imul(cykl*19+kierunek,0x6bb9837b)>>>0;
        const s=j*dystans+odjazd+((los>>>13)%37-18);
        if(wPorcie21(o,s,0,9) || wPrzerwie21(o,s,20)) continue;   // plama reflektorów sięga 17 m przed auto
        if(urwane && !montaz.obecny(montaz.adres(floor(s/o.krok),montaz.pola.pasaz))) continue;
        rama.punkt(s,-64+5.1*kierunek,.74,q,kierunek>0?0:PI);
        if((q.x-oko.x)**2+(q.y-oko.y)**2+(q.z-oko.z)**2<4030**2)
          ustawOsie21(auta,q,0,los%5===1?1.77:1,(los&1023)/1024);
      }
    }
    const takt=czas-poczatekSwiatel;
    fazy.value.set(stanSwiatel21(takt),stanSwiatel21(takt,true));
    stan.sygnalizatory=semafory.mesh.geometry.instanceCount;   // stan zatwierdzony (przebudowa bywa w toku)
    stan.zielone=fazy.value.x===2?1:fazy.value.y===2?2:0;
    for (let k=rep-1;k<=rep+1;++k) {
      const u0=k*u.okres;
      numerPrzegladu++;
      for (let i=0;i<pasy.length;++i) {
        const {nr,v,y,n,odstep,trasa,fala}=pasy[i];
        const zasieg=nr===1?23700:nr===9?2350:8750;
        if (odMiasta>zasieg) continue;
        if(nr===9 && (u0+trasa.smin*u.skala>sOka+zasieg || u0+trasa.smax*u.skala<sOka-zasieg)) continue;
        const pocz=r[trasa.odcinki[0]];
        const faza=czas*v+(nr===1?odStacji:i*179);
        const baza=faza-odstep*floor(faza/odstep);
        if (modul(u0+u.okres*.5-sOka)>u.okres*.5+zasieg) continue;
        const kawalki=nr===1?null:widoczne(trasa,k,u0,sOka,oko,zasieg,360,nr===9?0:zasieg+875);
        if (kawalki!==null && kawalki.ile===0) continue;
        const cykl=fala?floor((takt-fala.faza)/FAZA_21.okres):0;
        let kw=0;
        for (let j=0;j<n;++j) {
          if (fala) {
            // auta jednej grupy są w cyklu `cykl` albo o jeden wcześniejszym
            const g=j/fala.grupa;
            if (g===floor(g) && !cyklWidoczny(fala,modulo(g+cykl,fala.cykle.length),kawalki) && !cyklWidoczny(fala,modulo(g+cykl-1,fala.cykle.length),kawalki)) { j+=fala.grupa-1; continue; }
          } else if (kawalki!==null && j>0 && j<n-1) {
            // równy odstęp (z losowym przesunięciem do 0,21): skok do pierwszego auta, które może być na widocznym kawałku
            while (kw<kawalki.ile && (kawalki.do[kw]-baza)/odstep+.2101<j) kw++;
            const pierwszy=kw<kawalki.ile?Math.ceil((kawalki.od[kw]-baza)/odstep-.2101):n-1;
            if (pierwszy>j) j=Math.min(pierwszy,n-1);
          }
          const indeks=fala?j:j-floor(faza/odstep);
          const ziarno=Math.imul(indeks-n*floor(indeks/n)+i*1303,0x1b873593)>>>0;
          const los=(ziarno^(ziarno>>>7))>>>0;
          let m=fala?kmFali21(fala,j,takt):baza+j*odstep+(nr===1?0:((los%421)/1000-.21)*odstep);
          // AGENT: „+” jest potrzebny. Bez niego V8 nie wie, że wynik to liczba, i trzyma `m` na stercie dla każdego pojazdu: 280 KB śmieci na klatkę i zacięcia po 40 ms.
          if (nr===1) m=+kmEkspresu21(kolej,faza+j*rozstawCzasu);
          if (m<0) m+=trasa.dl;
          if (m>=trasa.dl) m-=trasa.dl;
          // Pierwszy test w kilometrażu, zanim ustalimy dokładne przęsło.
          if (nr!==9 && modul(wOkolicy(pocz+u0+m-sOka,u.okres))>zasieg+875) continue;
          const l=numerKm(trasa.km,m), g=trasa.odcinki[l], dl=trasa.km[l+1]-trasa.km[l];
          if (urwane && !montaz.obecny(adres(k,dane.n+g/12))) continue;
          const f=(m-trasa.km[l])/dl;
          const ds=r[g+3]-r[g], dt=r[g+4]-r[g+1];
          const s=u0+u.skala*(r[g]+ds*f-dt*y/dl), t=r[g+1]+dt*f+ds*y/dl;
          if (modul(s-sOka)>zasieg || wPorcie21(o,s,t,51)) continue;
          // skład ma 147 m i nie może stać na brakującym przęśle
          if (rozpietosc!==null && (uciety(u0,g) || (nr===1 && wPrzerwie21(o,s,160)))) continue;
          if (wMiescie(u0,g)) continue;
          if (odcinekPoza(k,g,u0,oko,zasieg,360)) continue;
          const h=r[g+2]+f*(r[g+5]-r[g+2])+(nr<=1?.16:nr===9?(r[g+10]&1)?.19:.49:.47)
            +(nr===1 ? 0 : podniesienie(krzywiznaOdcinka(u,u0+u.skala*r[g+11],r[g+1],r[g+4]),r[g+1],r[g+4],f));
          rama.punkt(s,t,h,q,Math.atan2(dt,ds)+(v<0?PI:0));
          const d=(q.x-oko.x)**2+(q.y-oko.y)**2+(q.z-oko.z)**2;
          if (d>zasieg**2 || poza(q,360)) continue;
          if (nr===1) ekspres(d<5200**2?blisko:daleko,s,q,trasa,m);
          else {
            pochyl(q,(r[g+5]-r[g+2])/dl*(v<0?-1:1));
            ustawOsie21(auta,q,0,los%7===1?1.87:1,(los&1023)/1024);
          }
        }
      }
    }
    const naTrasie=auta.n;
    dojazdy(czas);
    ruchNaDachu(auta,czas,ludzie.piesi,sOka);
    ludzie.ruch(sOka,oko,czas,montaz,poza);
    const deptak=ludzie.piesi.n;
    chodniki.ruch(oko,czas,poza);
    stan.naPrzejsciach=chodniki.przejscia(oko,takt,poza);
    stan.naUlicach=ludzie.piesi.n-deptak;
    stan.piesi=ludzie.piesi.n;
    stan.dojazdy=auta.n-naTrasie;
    stan.zBliska=rozdzielAuta(auta,detale,oko,styk);
    styk.piesi(ludzie.piesi,oko);
    styk.slupy(oko);
    stan.cieni=styk.partia.n;
    for (const p of flota) p.wyslij(x0,y0);
    stan.latarnie=latarnie.mesh.geometry.instanceCount;
    stan.aut=auta.n;
    stan.pociagow=blisko.n+daleko.n;
  }
  return {drogi,ruch,uciety,jezdnia,odnoga,kolebka,latarnie,semafory,odnow,zatwierdz,przesun,flota,restart(){poczatek=null;}};
}
