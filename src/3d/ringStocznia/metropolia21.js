// Instancje działek i wyróżników panoramy w sąsiedztwie kamery.
// Sektory pokrywają też ujemne s i łączenie obwodu przy R01. Poza nimi
// pozostaje mipmapowany rzut ulic i dachów na tym samym profilu terenu.
import { PlaneGeometry } from 'three/webgpu';
import { geometriaDrzewa } from '../haloRing/terraNova/drzewa.js';
import { wczytajModele } from '../haloRing/terraNova/modele.js';
import { MONTAZ_TN, przypiszMontaz } from './montazTN.js';
import { PLAN_TN as P, typWiezy21, rozwiniecie21, wPorcie21, zgiecie21, pasmo21, krawedzTarasu21, miejsceKorony21, alejaKorony21, obiegKorony21 } from '../../game/ringStocznia/dzielnice21.js';
import { wczytajDzielnice21, ramaMiasta21, partia21, ustawOsie21 } from './daneDzielnic21.js';
import { nawierzchnia21 } from './nawierzchnia21.js';
import { geometriaTN2, materialMetropolii, cienRoslin21, szkloGalerii21, OSIE_MIASTA, OSIE_PARCELI } from './materialMetropolii.js';
import { materialSylwet21, geometriaSylwety21 } from './sylwety21.js';
import { zielence21 } from './parki21.js';
import { transport21, zasiegDrogi21 } from './transport21.js';

const { floor,ceil,round,abs,hypot,sin,cos } = Math;

function dzialki(dane,drogi) {
  // Podział przestrzenny po pierwotnych współrzędnych działki, nie po
  // położeniu domu w danym poziomie szczegółowości.
  const gestosc=576, m=P.L/gestosc, n=P.W/gestosc, tab=[];
  const duze=[],dominanty=[];
  for (let i=0;i<m*n;++i) tab.push({s:(i%m+.5)*gestosc,t:(floor(i/m)+.5)*gestosc,id:[],drogi:[]});
  for (let j=0;j<dane.length;j+=8) {
    if (dane[j+3]>=256 && (dane[j+3]<280 || (dane[j+3]>=290 && dane[j+3]<300))) duze.push(j);
    // Dwa najwyższe modele pierzei tworzą drugą linię dachów za wieżami.
    // Pozostają na tych samych parcelach przy zmianie dystansu i nachylenia.
    else if(dane[j+3]===284 || dane[j+3]===285) dominanty.push(j);
    else tab[floor(dane[j]/gestosc)%m+m*floor(dane[j+1]/gestosc)].id.push(j);
  }
  for (let j=0;j<drogi.length;j+=12) {
    const s=drogi[j+11],t=(drogi[j+1]+drogi[j+4])/2;
    tab[floor(s/gestosc)%m+m*floor(t/gestosc)].drogi.push(j);
  }
  // AGENT: działki i drogi komórki stoją w kolejności OD NAJDALEJ WIDOCZNYCH (sortowanie stabilne, raz przy wczytaniu),
  // a `zasieg` trzyma kwadrat ich zasięgu — pętle przebudowy (`miasto`, `transport21.drogi`) kończą komórkę na pierwszej
  // pozycji spoza zasięgu zamiast przeglądać wszystkie (~100 działek i ~50 dróg na komórkę przy każdej przebudowie).
  for (const b of tab) {
    b.id.sort((x,y)=>zasiegDzialki(dane,y)-zasiegDzialki(dane,x));
    b.zasieg=Float64Array.from(b.id,j=>{ const z=zasiegDzialki(dane,j); return z<0?-1:z**2; });
    b.drogi.sort((x,y)=>zasiegDrogi21(drogi,y)-zasiegDrogi21(drogi,x));
  }
  return { tab,duze,dominanty };
}
// Największa odległość środka komórki od oka, przy której działka wchodzi do przebudowy (−1: nigdy). Wzór jest jeden
// z progiem w pętli `miasto` — zmiana progów idzie tutaj.
function zasiegDzialki(d,j) {
  const typ=d[j+3];
  if (typ===-2) return -1;
  if (typ===-1) return 3490;
  if (typ>=300) return 6950;
  return progDzialki(typ,d[j+6])+500;
}
const progDzialki=(typ,wys)=>typ>=280?Math.min(21800,8700+wys*68):Math.min(18300,4230+wys*213);
// Orientacja pod budynkiem jest stała dla danego numeru dzielnicy.
// Bufor ma rozmiar jednego planu. Przy przekraczaniu granicy komórki
// starsze wpisy podmieniają się pojedynczo, bez budowania listy świata.
// x,y liczymy lokalnie względem pierwszej parceli okresu, co zapewnia
// milimetrową precyzję również po drugiej stronie planety.
function pozycjeDomow(n,o,u,rama) {
  const wsp=new Float32Array(9*n), okres=new Int32Array(n);
  let znak=0, ox=0, oy=0;
  function poczatek(k,x0,y0) {
    znak=k+0x10000;
    const kat=o.kat-k*u.okres/o.r;
    ox=o.r*cos(kat)-x0; oy=o.r*sin(kat)-y0;
  }
  function pobierz(id,s,t,h,poz,kat) {
    const j=id*9;
    if(okres[id]!==znak) {
      okres[id]=znak;
      rama.punkt(s,t,h,poz,kat);
      wsp[j]=poz.x-ox; wsp[j+1]=poz.y-oy; wsp[j+2]=poz.z;
      wsp[j+3]=poz.ax; wsp[j+4]=poz.ay; wsp[j+5]=poz.az;
      wsp[j+6]=poz.nx; wsp[j+7]=poz.ny; wsp[j+8]=poz.nz;
    } else {
      poz.x=wsp[j]+ox; poz.y=wsp[j+1]+oy; poz.z=wsp[j+2];
      poz.ax=wsp[j+3]; poz.ay=wsp[j+4]; poz.az=wsp[j+5];
      poz.nx=wsp[j+6]; poz.ny=wsp[j+7]; poz.nz=wsp[j+8];
    }
  }
  return {poczatek,pobierz};
}

export async function wczytajMiasto21(uklad,modele,L) {
  const {orbita:o,montaz,pula}=uklad.droga;
  const u=rozwiniecie21(o);
  const [dane,tn2]=await Promise.all([wczytajDzielnice21(),wczytajModele()]);
  const {domy:d}=dane;
  const {tab,duze,dominanty}=dzialki(d,dane.drogi);
  const numerTarasu=dane.n+dane.k;
  let numery=0;
  const drogiGorne=new Uint32Array(dane.k);
  for(let j=0;j<dane.drogi.length;j+=12) {
    const r=dane.drogi, q=((r[j+1]+r[j+4])/(2*P.W)-.044)/.47;
    if(r[j+9]!==11 && q>=.058 && q<=.911) drogiGorne[j/12]=++numery;
  }
  montaz.zarejestrujDzielnice(numerTarasu+dane.n+34+numery);
  const adres=montaz.dzialka;
  const rama=ramaMiasta21(o,u);
  const miejsce=pozycjeDomow(dane.n,o,u,rama);
  const grunt=nawierzchnia21(o,u,L,dane.mapa,montaz);
  const budynki=materialMetropolii(L,'TN2',dane.mapa,tn2), drzewa=materialMetropolii(L,'drzewa',dane.mapa);
  const ikony=materialMetropolii(L,'ogrody i wieżowce',dane.mapa);
  const kamienice=[18800,1950,128].map((liczba,i)=>partia21('TN2-'+i,geometriaTN2(i),budynki,liczba,OSIE_PARCELI));
  const trawniki=zielence21(L);
  const zagajniki=[11300,990].map((liczba,i)=>partia21('Gaj-'+i,geometriaDrzewa(i===1),drzewa,liczba,OSIE_PARCELI));

  function zestaw(typ,n,ruch=false,mat=ikony) {
    const model=modele.getObjectByName(typ);
    if (!model?.isMesh) throw new Error('Brak modelu '+typ);
    const g=model.geometry;
    g.scale(1000,1000,1000);
    przypiszMontaz(g,typ);
    model.material.dispose();
    return partia21(typ,g,mat,n,OSIE_PARCELI,ruch);
  }
  const sylwety=partia21('Daleka zabudowa',geometriaSylwety21(),materialSylwet21(L),142000,OSIE_MIASTA);
  const statyczne=[...kamienice,...zagajniki,trawniki,sylwety];
  const cienParku=cienRoslin21(L);
  const cienie=zagajniki.map((z,i)=>{
    const p=partia21('Podszyt-'+i,new PlaneGeometry(2,2),cienParku,1,OSIE_PARCELI,true);
    // Jeden bufor instancji, dwa rysowania bez powtórnego zapisu na GPU.
    for(const k of OSIE_PARCELI) p.mesh.geometry.setAttribute(k,z.mesh.geometry.attributes[k]);
    p.mesh.renderOrder=-2;
    return p;
  });
  function para(nazwa,n,m) {
    const p=[zestaw(nazwa+'-LOD',n),zestaw(nazwa,m)];
    statyczne.push(...p);
    return p;
  }
  const bloki=[];
  for (let i=0;i<12;++i) bloki[256+i]=para('Wieza-'+i,372,87);
  for (let i=0;i<3;++i) bloki[270+i]=para('Arkadia-'+i,28,8);
  for (let i=0;i<6;++i) bloki[280+i]=para('Pierzeja-'+i,1870,152);
  for (let i=0;i<3;++i) bloki[290+i]=para('Skwer-'+i,98,28);
  for (let i=0;i<3;++i) bloki[300+i]=para('Pawilon-'+i,310,47);
  // Uproszczony obrys bierzemy z obu modeli Blendera,
  // bez poszerzania bryły do pełnej wielkości działki.
  const obrysy=[];
  for(const typ of [284,285]) {
    const g=bloki[typ][0].mesh.geometry;
    g.computeBoundingBox();
    const {min,max}=g.boundingBox;
    obrysy[typ]={x:max.x-min.x,y:max.y-min.y};
  }
  const podpory=para('Konsola',68,16);
  const pasaz=[para('Ogrod',330,26),para('Peron',124,14)];
  const szklo=szkloGalerii21(L);
  const tafle=[zestaw('Ogrod-Szklo',26,false,szklo),zestaw('Peron-Szklo',14,false,szklo)];
  statyczne.push(...tafle);
  const szczyt=para('Korona',3,2);
  const perony=para('Przystanek',52,8);
  const oprawa=[0,1,2].map(i=>para('Bulwar-'+i,32,12));
  const balkony=[0,1,2].map(i=>para('Loggia-'+i,32,12));
  const drogaGora=para('Bulwar-Jezdnia',34,16);
  const ruch=transport21(o,u,dane,rama,L,zestaw,przejazd,poza);
  statyczne.push(ruch.jezdnia,ruch.odnoga,ruch.kolebka,ruch.latarnie,ruch.semafory);
  const partie=[...statyczne,...cienie,...ruch.flota];
  const siatki=[grunt.mesh,...partie.map(p=>p.mesh)];
  const stan={dominanty:0,pawilony:0,domy:0,wieze:0,ogrody:0,gaje:0,trojkaty:0,aut:0,piesi:0,pociagow:0,przystanki:0,tarasy:0,jezdnie:0};
  const oko={x:0,y:0,z:0}, widok={x:Infinity,y:0,z:0};
  const poz={},kafel={};
  let x0=0,y0=0,sektor=NaN,rewizja=-1;
  const odl2=a=>(a.x-oko.x)**2+(a.y-oko.y)**2+(a.z-oko.z)**2;

  // Stożek z zapasem na obrót między kolejnymi aktualizacjami. Rysowanie
  // z wielu kamer bez podanego kierunku zachowuje pełny wycinek koła.
  let fx=0, fy=0, fz=0, katWidoku=-1;
  function poza(a,r) {
    if(katWidoku<0) return false;
    const dx=a.x-oko.x,dy=a.y-oko.y,dz=a.z-oko.z;
    return dx*fx+dy*fy+dz*fz+r < katWidoku * Math.sqrt(dx*dx+dy*dy+dz*dz);
  }

  function ogrody() {
    // Belka pasażu jest dzielona na cztery odcinki ogrodów. Co kilka
    // przęseł kopuła podnosi się nad przystankiem szybkiej kolei.
    for (let j=-36;j<=36;++j) {
      const i=sektor+j;
      if ((montaz.adres(i,0)&16)===0) konsola(i);
      for(let k=0;k<4;++k) {
        const s=(i+(k+.5)*.25)*o.krok;
        if (wPorcie21(o,s,0)) continue;
        const id=montaz.adres(i,montaz.pola.ogrod+k);
        if (!montaz.obecny(id)) continue;
        rama.punkt(s,-235,0,poz);
        const dl=odl2(poz);
        if (dl>59500**2 || poza(poz,820)) continue;
        const peron=((id>>2)%3===0 && k===1) || ((id>>2)%5===0 && k===3);
        ustawOsie21(pasaz[+peron][+(dl<2070**2)],poz,id,-1,1,1,s/u.skala,0);
        if(dl<2070**2) ustawOsie21(tafle[+peron],poz,id,-1,1,1,s/u.skala,0);
        stan.ogrody++;
      }
    }
  }

  function konsola(i) {
    const s=(i+.5)*o.krok, f=zgiecie21(u,s), id=montaz.adres(i,montaz.pola.konsola);
    if(f<.91 || !montaz.obecny(id)) return;
    rama.punkt(s,P.W,0,poz);
    if (poza(poz,3120)) return;
    // Pion światowy przy podporze stropu. Rozpiętość maleje u końca okapu.
    const kat=o.kat-s/o.r;
    poz.ax=sin(kat); poz.ay=-cos(kat); poz.az=0;
    poz.nx=poz.ny=0; poz.nz=1;
    ustawOsie21(podpory[+(odl2(poz)<11600**2)],poz,id,.14+.86*f,1,((f-.43)/.57)**2,s/u.skala,P.W);
  }
  // Zabudowa na górnym tarasie. Rzut ma ten sam obrót i przesunięcie
  // co mapa w nawierzchni. Adres górnej parceli jest niezależny od tego,
  // co znajduje się pod nią po drugiej stronie sklepienia.
  const gorny={}, lewo={}, prawo={};
  function naDachu(s,q,kat,osadzenie) {
    const {przod,tyl,dach,f}=krawedzTarasu21(u,s,gorny);
    const y=przod+(tyl-przod)*q;
    const k=o.kat-s/o.r, sx=sin(k), sy=-cos(k);
    let g=0;
    if(f<1) {
      const l=krawedzTarasu21(u,s-4,lewo).dach;
      const r=krawedzTarasu21(u,s+4,prawo).dach;
      g=(r-l)/(8+8*y/o.r);
    }
    const n=1/Math.sqrt(1+g*g);
    poz.x=-sy*(o.r+y)-x0; poz.y=sx*(o.r+y)-y0; poz.z=dach-osadzenie;
    poz.ax=sx*n*cos(kat)+sy*sin(kat);
    poz.ay=sy*n*cos(kat)-sx*sin(kat);
    poz.az=g*n*cos(kat);
    poz.nx=-sx*g*n; poz.ny=-sy*g*n; poz.nz=n;
  }

  const duzeNaDachu=duze.filter(j=>d[j+3]<270 || d[j+3]>=290);
  const pierzejeNaDachu=[];
  for(let j=0;j<d.length;j+=8) if((d[j+3]>=280 && d[j+3]<290) || d[j+3]>=300) pierzejeNaDachu.push(j);

  // Pozycje pni pochodzą z tych samych części co fundament ogrodu. Po
  // odczepieniu przęsła odchodzi całe nasadzenie. Kilkaset drzew z wielu
  // modeli trafia do tych samych dwóch buforów co parki w głębi miasta.
  function nasadzenia(kod) {
    if(!kod) return [];
    return Object.values(MONTAZ_TN[kod]).flatMap(c=>c.sad ?? []);
  }
  const uprawy=statyczne.map(p=>({p,sad:nasadzenia(p.mesh.geometry.userData.montazTN)})).filter(w=>w.sad.length);
  const aleje=nasadzenia('Pasaz');
  const drzewo={}, trzon={};
  function rozstaw(tab,id,x,y,z,ax,ay,az,nx,ny,nz) {
    const bx=ny*az-nz*ay, by=nz*ax-nx*az, bz=nx*ay-ny*ax;
    drzewo.ax=ax; drzewo.ay=ay; drzewo.az=az;
    drzewo.nx=nx; drzewo.ny=ny; drzewo.nz=nz;
    for(let i=0;i<tab.length;i+=6) {
      const dx=tab[i],dy=tab[i+1],dz=tab[i+2];
      drzewo.x=x+ax*dx+bx*dy+nx*dz;
      drzewo.y=y+ay*dx+by*dy+ny*dz;
      drzewo.z=z+az*dx+bz*dy+nz*dz;
      const dl=odl2(drzewo);
      if(dl>2030**2 || poza(drzewo,262)) continue;
      const w=tab[i+3], h=tab[i+4], los=-.27-Math.abs(tab[i+5])*.477;
      ustawOsie21(zagajniki[+(dl<465**2)],drzewo,id,los,w,h,dx,0);
      stan.gaje++;
    }
  }
  function sad() {
    for(const {p,sad} of uprawy) {
      const d=p.d;
      for(let k=0;k<p.n;k++) {
        const j=k*p.tab.stride;
        rozstaw(sad,p.adresy[k],d[j],d[j+1],d[j+2],d[j+4],d[j+5],d[j+6],d[j+8],d[j+9],d[j+10]);
      }
    }
    for(let k=sektor-2;k<=sektor+2;k++) {
      const s=(k+.5)*o.krok, id=montaz.adres(k,montaz.pola.pasaz);
      if(!montaz.obecny(id) || wPorcie21(o,s,0)) continue;
      rama.punkt(s,P.brzeg,-P.poziom,trzon);
      rozstaw(aleje,id,trzon.x,trzon.y,trzon.z,trzon.ax,trzon.ay,trzon.az,0,0,1);
    }
  }

  // Park ma jedną działkę. Każde drzewo w jej obrębie dostaje własny
  // rozmiar, odmianę i położenie w lokalnej płaszczyźnie, także na łuku.
  function zagajnik(j,id,dl) {
    const rodzaj=d[j+7], szpaler=rodzaj===2||rodzaj===3, chodnik=rodzaj===3, klin=rodzaj===4;
    if(dl>(chodnik?1630:szpaler?2190:klin?3040:2590)**2) return;
    const dlugosc=d[j+4], szerokosc=d[j+5];
    const wyspa=!chodnik && dl<1860**2 && szerokosc>6.2;
    if(wyspa) ustawOsie21(trawniki,poz,id,((id*71)&1023)/1024,dlugosc*.53,szerokosc*.54);
    const ile=klin?Math.max(3,Math.min(14,Math.round(dlugosc*szerokosc/178))):szpaler?Math.max(1,round(dlugosc/(chodnik?16.5:14.5))):Math.min(7,Math.max(2,round(dlugosc*szerokosc/295)));
    const part=zagajniki[+(dl<252**2)];
    const {x,y,z,ax,ay,az,nx,ny,nz}=poz;
    const bx=ny*az-nz*ay, by=nz*ax-nx*az, bz=nx*ay-ny*ax;
    const kat=d[j+2], c=cos(kat), s=sin(kat);
    for(let i=0;i<ile;i++) {
      const zi=(Math.imul(id^(i*2377),0x6bb9837b)>>>0);
      const a=(zi&1023)/1024, b=((zi>>>10)&1023)/1024, v=(zi>>>20)/4096;
      const x0=(i+.5+(a-.5)*(szpaler?.074:.64))/ile-.5;
      const X=dlugosc*(klin?x0*.72+(x0<0?-.069:.069):x0*.95);
      const Y=szpaler?0:szerokosc*(i%2?1:-1)*(.095+b*.196);
      const h=chodnik?7.1+v*3.3:Math.min(22,d[j+6]*(.79+v*.34));
      const w=chodnik?4.7+a*2.7:Math.min(h*(.5+a*.38),szerokosc*.92);
      const grunt=wyspa?.952:0;
      poz.x=x+ax*X+bx*Y+nx*grunt; poz.y=y+ay*X+by*Y+ny*grunt; poz.z=z+az*X+bz*Y+nz*grunt;
      ustawOsie21(part,poz,id,b*19,w,h,d[j]+X*c+Y*s,d[j+1]+X*s-Y*c,kat);
      stan.gaje++;
    }
  }

  function domTN(j,id,dl,granica) {
    const wys=d[j+6];
    if (dl>Math.min(granica,1410+62*wys)**2) {
      ustawOsie21(sylwety,poz,id,d[j+4],d[j+5],wys);
      return;
    }
    const grupa=kamienice[dl<217**2?2:dl<(640+11*wys)**2?1:0];
    const nasiono=(Math.imul(id,1319)&1023)/1024;
    ustawOsie21(grupa,poz,id,d[j+3],wys,d[j+7]+nasiono,d[j],d[j+1],d[j+2]);
    stan.domy++;
  }

  // Na planie szczytu przęsła alej i niska zabudowa mają osobne adresy.
  const aleja={dach:{},n:0}, auto={};
  const idBulwaru=i=>adres(aleja.okres,numerTarasu+dane.n+17+i);
  function gzyms(sc) {
    alejaKorony21(u,o,sc,aleja);
    const {n,krok}=aleja;
    for(let i=-n;i<n;i++) {
      const s=sc+(i+.5)*krok, id=idBulwaru(i);
      if(!montaz.obecny(id)) continue;
      naDachu(s,0,0,0);
      if(poza(poz,930)) continue;
      const dl=odl2(poz);
      if(dl>39500**2) continue;
      const typ=(i+39+(i%5===0?1:0))%3;
      ustawOsie21(oprawa[typ][+(dl<3710**2)],poz,id,0,1,1,s/u.skala,0);
      ustawOsie21(balkony[typ][+(dl<2300**2)],poz,id,0,1,1,s/u.skala,0);
      ustawOsie21(drogaGora[+(dl<2160**2)],poz,id,0,1,1,s/u.skala,0);
      stan.tarasy++;
    }
  }
  // Zespół loggii ma dwa kierunki spaceru. Dopóki kamera nie
  // zbliży się do nawisu, nie wyznaczamy pozycji pojedynczych ludzi.
  function naKrawedzi(piesi,czas,sOka) {
    const {przod,tyl,dach}=aleja.dach;
    const sc=aleja.sc;
    if(abs(oko.z-dach)>610 || abs(sOka-sc)>aleja.polowa+650) return;
    naDachu(sOka,231/(tyl-przod),0,-10.5);
    if(odl2(poz)>706**2) return;
    const od=aleja.n*aleja.krok;
    for(let kier=-1;kier<=1;kier+=2) {
      const krok=15.1+1.6*kier;
      const offset=czas*(1.4*kier+.08);
      const j0=round((sOka-sc-offset)/krok);
      for(let j=j0-43;j<=j0+43;j++) {
        const hash=Math.imul(j+173*kier,0x6bb9837b)>>>0;
        const los=(hash&1023)/1024;
        const x=(j+los*.73)*krok+offset;
        const nr=floor(x/aleja.krok);
        if(abs(x)>od-2 || !montaz.obecny(idBulwaru(nr))) continue;
        const ile=1+(hash>>>17)%3;
        for(let l=0;l<ile;l++) {
          const y=231+1.99*kier+(l-1)*1.01+.31*(los-.5);
          naDachu(sc+x+l*.32,y/(tyl-przod),kier>0?0:Math.PI,-10.51);
          if(odl2(poz)>548**2 || poza(poz,27)) continue;
          const faza=czas*(6.37+.41*kier)+los*7.1+l*2.9;
          ustawOsie21(piesi,poz,0,(los+.31*l)%1,sin(faza),cos(faza));
        }
      }
    }
  }
  function przejazd(auta,czas,piesi,sOka) {
    if(!aleja.n || oko.z<5100) return;
    naKrawedzi(piesi,czas,sOka);
    for(let tor=0;tor<2;tor++) {
      const r=tor?16.8:6.14, L=aleja.polowa*4+Math.PI*2*r;
      const n=round(L/(tor?75:54)), krok=L/n;
      for(let j=0;j<n;j++) {
        const los=Math.imul(j+173*tor,0x2c1b3c6d)>>>0;
        const m=krok*(j+((los>>>11)&255)/661)+czas*(tor?17.2:13.9);
        obiegKorony21(aleja,m,r,auto);
        if(!montaz.obecny(idBulwaru(auto.i))) continue;
        naDachu(auto.s,auto.q,auto.kat,-14.17);
        if(odl2(poz)<5410**2 && !poza(poz,430))
          ustawOsie21(auta,poz,0,los%7===1?1.52:1,(los&1023)/1024);
      }
    }
  }

  // Na dachu są dwie arterie i sieć ulic bocznych. Ta sama projekcja
  // co dla domów, z oddzielnym numerem montażowym każdego fragmentu.
  function drogiNaTarasie(k,pocz,b,sc,kompleks) {
    const r=dane.drogi, part=ruch.odnoga;
    for(const j of b.drogi) {
      const nr=drogiGorne[j/12];
      if(!nr) continue;
      const s=pocz+r[j+11]*u.skala;
      if(zgiecie21(u,s)<.87) continue;
      const q=((r[j+1]+r[j+4])/(2*P.W)-.044)/.47;
      if(kompleks && abs(s-sc)<1320 && q<.202) continue;
      const id=adres(k,numerTarasu+dane.n+33+nr);
      if(!montaz.obecny(id)) continue;
      const w=r[j+8]/2, pas=r[j+9];
      const kat=Math.atan2(r[j+4]-r[j+1],r[j+3]-r[j]);
      const h=pas===10?.35:pas===9?.52:.75;
      const i=16*part.n, buf=part.d;
      part.adresy[part.n++]=id;
      for(let m=0;m<2;m++) {
        const a=r[j+6+m], skos=w/Math.max(.68,sin(a-kat));
        naDachu(pocz+r[j+m*3]*u.skala,(r[j+1+m*3]/P.W-.044)/.47,a-Math.PI,-h);
        const l=i+m*4;
        buf[l]=poz.x; buf[l+1]=poz.y; buf[l+2]=poz.z;
        buf[l+8]=poz.ax*skos; buf[l+9]=poz.ay*skos; buf[l+10]=poz.az*skos; buf[l+11]=h;
      }
      buf[i+3]=w; buf[i+7]=(pas===10?4:3)+((r[j+10]&24)<<2);
    }
  }

  function niskieNaTarasie(k,pocz,sOka,sc,kompleks) {
    for(const b of tab) {
      const s0=pocz+b.s*u.skala;
      if(abs(sOka-s0)>10300 || b.t<940 || b.t>9010 || zgiecie21(u,s0)<.829) continue;
      naDachu(s0,(b.t/P.W-.044)/.47,0,0);
      const od=odl2(poz);
      if(od>10300**2 || poza(poz,1280)) continue;
      if(od<6210**2) drogiNaTarasie(k,pocz,b,sc,kompleks);
      for(let h=0;h<b.id.length;h++) {
        const j=b.id[h], typ=d[j+3];
        if(typ>=256 || typ===-2 || (typ===-1 && od>3500**2)) continue;
        const q=(d[j+1]/P.W-.044)/.47;
        if(q<.058 || q>.911) continue;
        const s=pocz+d[j]*u.skala;
        if((kompleks && abs(s-sc)<1320 && q<.202) || zgiecie21(u,s)<.866) continue;
        const id=adres(k,numerTarasu+j/8);
        if(!montaz.obecny(id)) continue;
        naDachu(s,q,d[j+2],.54);
        const dl=odl2(poz);
        if(dl>9650**2) continue;
        if(typ===-1) zagajnik(j,id,dl);
        else domTN(j,id,dl,2170);
      }
    }
  }

  function gornyTaras(sOka) {
    const sc=round(sOka/u.zespol)*u.zespol;
    const kompleks=miejsceKorony21(u,sc);
    const nadDachem=oko.z>6210;
    aleja.n=0;
    if(kompleks && abs(sOka-sc)<56700 && oko.z>4200) gzyms(sc);
    if(kompleks && abs(sOka-sc)<73200) {
      const id=adres(round(sc/u.okres),numerTarasu+dane.n);
      const q=.126;
      naDachu(sc,q,0,28);
      if(montaz.obecny(id) && !poza(poz,2020)) {
        const s=(sc/u.okres+.29)*P.L;
        ustawOsie21(szczyt[+(odl2(poz)<8710**2)],poz,id,0,1,1,s,(.044+q*.47)*P.W);
        stan.tarasy++;
      }
    }
    // Z poziomu kanału dach zasłania sam siebie. Wtedy pozostaje
    // sylweta głównego zespołu. Z boku pojawiają się również wieże.
    if(!nadDachem && oko.z<3200) return;
    const k0=floor(sOka/u.okres+.29);
    for(let k=k0-2;k<=k0+2;k++) {
      const pocz=(k-.29)*u.okres;
      if(abs(pocz+u.okres*.5-sOka)>u.okres*.5+40500) continue;
      function ustaw(j,dom) {
        const t=d[j+1], q=(t/P.W-.044)/.47;
        if(q<.074 || q>.911) return;
        const s=pocz+d[j]*u.skala;
        if(abs(sOka-s)>(dom?12400:40000) || zgiecie21(u,s)<.866) return;
        if(kompleks && abs(s-sc)<1320 && q<.202) return;
        const id=adres(k,numerTarasu+j/8);
        if(!montaz.obecny(id)) return;
        const typ=d[j+3], skwer=typ>=290;
        naDachu(s,q,d[j+2],typ>=300?.31:dom?1.8:skwer?3.5:5);
        const dl=odl2(poz);
        if(dl>(dom?12200:39500)**2 || poza(poz,dom?490:970)) return;
        if(typ>=300) { pawilon(typ,id,dl,j); return; }
        const model=typ<262?typWiezy21(u,k,d[j],t,typ,true):typ;
        const p=bloki[model][+(dl<(dom?1460:3640)**2)];
        const a=dom?Math.min(1.05,d[j+4]/95):1,b=dom?Math.min(1.32,d[j+5]/59):1;
        ustawOsie21(p,poz,id,0,a,b,d[j],t,d[j+2]);
        stan.tarasy++;
      }
      for(const j of duzeNaDachu) ustaw(j,false);
      if(nadDachem && abs(pocz+u.okres*.5-sOka)<u.okres*.5+12400) {
        for(const j of pierzejeNaDachu) ustaw(j,true);
        niskieNaTarasie(k,pocz,sOka,sc,kompleks);
      }
    }
  }

  const odcinek={};
  function przejscie(s,t,r) {
    if(t<10100 || t>17200 || (t>11900 && t<15210) || zgiecie21(u,s)<.095) return false;
    const g=pasmo21(u,s,t<14300?0:1,odcinek);
    return abs(g.t-t)<247*g.w+r;
  }
  function pierzeja(j,t,id,dl) {
    ustawOsie21(bloki[d[j+3]][+(dl<1710**2)],poz,id,0,
      Math.min(1.05,d[j+4]/95),Math.min(1.32,d[j+5]/59),d[j],t,d[j+2]);
    stan.pierzeje++;
  }

  // `czesc`: 0 — pierzeje-dominanty, 1 — przystanki i wieże (dwa kroki przebudowy w porcjach).
  function artykulacja(k,s0,sOka,czesc) {
    // Z bramy i z orbity wciąż widać miejskie pierzeje o wysokości
    // 169 i 203 m. Daleko wystarczają dwie ściany i dach. Nie włączamy
    // przy tym pozostałych domów, drzew ani ruchu w oddalonych dzielnicach.
    if(czesc===0) for(const j of dominanty) {
      const s=s0+d[j]*u.skala, t=d[j+1], wys=d[j+6];
      const zasieg=wys*303;
      if(abs(sOka-s)>zasieg || wPorcie21(o,s,t,d[j+4]*.55) || przejscie(s,t,d[j+4]*.56)) continue;
      const id=adres(k,j/8);
      if(!montaz.obecny(id)) continue;
      rama.punkt(s,t,-.27,poz,d[j+2]);
      const dl=odl2(poz);
      if(dl>zasieg*zasieg || poza(poz,330)) continue;
      if(dl>Math.min(21800,8700+wys*68)**2) {
        const obrys=obrysy[d[j+3]];
        ustawOsie21(sylwety,poz,id,obrys.x*Math.min(1.05,d[j+4]/95),obrys.y*Math.min(1.32,d[j+5]/59),wys);
        stan.dominanty++;
      } else pierzeja(j,t,id,dl);
    }
    if(czesc===0) return;
    for (const przystanek of dane.kolej.perony) {
      const j=przystanek.i, s=s0+d[j]*u.skala, t=d[j+1];
      if (abs(s-sOka)>18300) continue;
      const id=adres(k,j/8);
      if (!montaz.obecny(id)) continue;
      rama.punkt(s,t,d[j+6]+.16,poz,d[j+2]);
      const dl=odl2(poz);
      if (dl>18200**2 || poza(poz,476)) continue;
      ustawOsie21(perony[+(dl<2020**2)],poz,id,0,1,1,d[j],t,d[j+2]);
      stan.przystanki++;
    }
    for (const j of duze) {
      const s=s0+d[j]*u.skala,t=d[j+1],typ=d[j+3];
      const skwer=typ>=290,palac=typ>=270 && !skwer;
      if (abs(s-sOka)>69400 || wPorcie21(o,s,t,palac?905:skwer?230:125) || przejscie(s,t,skwer?223:138)) continue;
      const id=adres(k,j/8);
      if (!montaz.obecny(id)) continue;
      rama.punkt(s,t,palac?-1:-2,poz,d[j+2]);
      const dl=odl2(poz);
      if (dl>(palac?68700:skwer?18900:55300)**2 || poza(poz,palac?2110:1260)) continue;
      const model=typ<262?typWiezy21(u,k,d[j],t,typ):typ;
      ustawOsie21(bloki[model][+(dl<(palac?7200:skwer?3620:4530)**2)],poz,id,0,1,1,d[j],t,d[j+2]);
      stan.wieze++;
    }
  }
  function pawilon(typ,id,dl,j) {
    if(dl>6410**2 || poza(poz,291)) return;
    const part=bloki[typ][+(dl<1160**2)];
    ustawOsie21(part,poz,id,0,1,1,d[j],d[j+1],d[j+2]);
    stan.pawilony++;
  }
  // Komórki planu [od, doKomorki) okresu k — przebudowa woła je porcjami (`przebudowa`).
  function miasto(k,s0,sOka,od0,doKomorki) {
    miejsce.poczatek(k,x0,y0);
    for (let nrKomorki=od0;nrKomorki<doKomorki;++nrKomorki) {
      const b=tab[nrKomorki];
      const ulica=s0+b.s*u.skala;
      if (abs(ulica-sOka)>22750 || wPorcie21(o,ulica,b.t,-416)) continue;
      rama.punkt(ulica,b.t,35,kafel);
      const od=odl2(kafel);
      if (od>22600**2 || poza(kafel,1320)) continue;
      if (od<19100**2) ruch.drogi(k,b.drogi,od,oko,adres,montaz);
      for (let h=0;h<b.id.length;++h) {
        if (od>b.zasieg[h]) break;   // kolejność od najdalej widocznych (`dzialki`)
        const j=b.id[h], typ=d[j+3], wys=d[j+6];
        const duzy=typ>=280, prog=progDzialki(typ,wys);
        const s=s0+d[j]*u.skala,t=d[j+1];
        if (wPorcie21(o,s,t,d[j+4]*.55) || przejscie(s,t,d[j+4]*.56)) continue;
        const id=adres(k,j/8);
        if (!montaz.obecny(id)) continue;
        miejsce.pobierz(j/8,s,t,typ===-1?(d[j+7]===3?1.54:-.43):-.27,poz,d[j+2]);
        const dl=odl2(poz);
        if(typ>=300) {
          pawilon(typ,id,dl,j);
        } else if (duzy) {
          if(dl>prog*prog) continue;
          pierzeja(j,t,id,dl);
        } else if (typ===-1) {
          zagajnik(j,id,dl);
        } else {
          if (dl>prog*prog) continue;
          domTN(j,id,dl,9840);
        }
      }
    }
  }

  let poprzedniKoszt=0;
  // PRZEBUDOWA LIST W PORCJACH (decyzja użytkownika 2026-12-21: „Rozłóż przebudowę”). Wypisanie instancji miasta
  // to 4–6 ms naraz, co 183 m lotu i przy obrocie kamery — przy 240 Hz zgubiona klatka. Generator oddaje sterowanie
  // między porcjami (`yield`), a `pozycja` ciągnie go co klatkę w budżecie czasu. W trakcie:
  //   - siatki stałe rysują POPRZEDNI stan: liczby idą do tablic CPU, a licznik instancji, położenie siatki i wysyłka
  //     na kartę zmieniają się dopiero w zatwierdzeniu (`wyslij`), w osobnej klatce;
  //   - ruch co klatkę czyta zatwierdzone komplety list (`ruch.zatwierdz`, `piesi21.js`), przy zmianie początku ramy
  //     przesunięte o różnicę (`ruch.przesun`);
  //   - `yield` stoi tylko tam, gdzie żadna zmienna robocza (`poz`, `kafel`, `a` / `b` / `p` transportu) nie jest w użyciu:
  //     między komórkami planu, okresami i etapami. Nowy etap z własnym stanem roboczym — w jednym kroku.
  // Wartość `true` z `yield` kończy pracę w tej klatce: klatka z wysyłką buforów na kartę (nawierzchnia po zmianie
  // sektora ok. 5 MB, zatwierdzenie list ok. 2 MB) nie dostaje już innych porcji. `etap` nazywa ostatni krok (narzędzia).
  const PORCJA_KOMOREK=16, PORCJA_WIERSZY=96;
  let etap='';
  function* przebudowa(i,sOka,wZasiegu,x,y,z,dx,dy,cam) {
    const fi=cam?.przod;
    sektor=i;
    if (fi) {
      fx=fi[0]; fy=fi[1]; fz=fi[2];
      const pol=Math.atan(Math.tan(cam.fov*Math.PI/360)*Math.hypot(1,cam.aspect));
      katWidoku=Math.cos(pol+.24);
    } else katWidoku=-1;
    rewizja=montaz.rewizja;
    const kat=o.kat-i*o.krok/o.r;
    const nx=o.r*cos(kat), ny=o.r*sin(kat);
    if (nx!==x0 || ny!==y0) ruch.przesun(x0-nx,y0-ny);
    x0=nx; y0=ny;
    rama.poczatek(x0,y0);
    oko.x=dx-x0; oko.y=dy-y0; oko.z=z;
    widok.x=x; widok.y=y; widok.z=z;
    for (const p of statyczne) p.n=0;
    ruch.odnow();
    stan.tarasy=stan.przystanki=stan.pawilony=stan.pierzeje=stan.dominanty=stan.domy=stan.wieze=stan.ogrody=stan.gaje=0;
    etap='start'; yield;
    if (grunt.zacznij(i,x0,y0,pula)) {
      etap='nawierzchnia';
      while (!grunt.krok(PORCJA_WIERSZY)) yield;
      yield true;
    }
    if (wZasiegu) {
      ogrody();
      gornyTaras(sOka);
      etap='ogrody i taras'; yield;
      const k0=floor((sOka-69900)/u.okres), k1=floor((sOka+69900)/u.okres);
      for (let k=k0;k<=k1;++k) {
        etap='artykulacja';
        artykulacja(k,k*u.okres,sOka,0);
        yield;
        artykulacja(k,k*u.okres,sOka,1);
        yield;
        if(abs((k+.5)*u.okres-sOka)<u.okres*.5+23000) {
          etap='miasto';
          for (let c=0;c<tab.length;c+=PORCJA_KOMOREK) {
            miasto(k,k*u.okres,sOka,c,Math.min(tab.length,c+PORCJA_KOMOREK));
            yield;
          }
        }
      }
      sad();
      etap='sad';
    }
    yield true;
    etap='zatwierdzenie';
    poprzedniKoszt=grunt.mesh.geometry.drawRange.count/3;
    for (const p of statyczne) {
      p.wyslij(x0+pula.cx,y0+pula.cy);
      poprzedniKoszt+=p.n*p.koszt;
    }
    for(let j=0;j<cienie.length;j++) {
      const c=cienie[j],z=zagajniki[j];
      c.mesh.position.copy(z.mesh.position);
      c.mesh.updateMatrix();
      c.mesh.geometry.instanceCount=c.n=z.n;
      poprzedniKoszt+=c.n*c.koszt;
    }
    ruch.zatwierdz();
    stan.jezdnie=ruch.jezdnia.n+ruch.odnoga.n;
    stan.sylwety=sylwety.n;
  }

  // `budzet` — { ms, teraz() }: czas na porcje przebudowy w tej klatce (zegar wstrzykiwany — testy liczą kroki).
  // Bez budżetu (testy, narzędzia) przebudowa kończy się w tym samym wywołaniu. Naraz idzie też pierwsza budowa
  // i skok oka (teleport, F9): stary stan stoi wtedy gdzie indziej i przez kilka klatek miasta by nie było.
  // Przebudowa w toku kończy się od razu, gdy stan na karcie przestaje wystarczać. Stożek odsiewu ma 0,24 rad zapasu,
  // a przebudowa rusza po obrocie o 0,148 cięciwy (8,5°) — stary stan pokrywa kadr jeszcze przez ok. 5° obrotu od jej
  // startu (próg 0,09 cięciwy; szybki obrót kamery kończy więc przebudowę naraz, jak dawniej). Drugi próg: oko
  // odjechało od startu przebudowy o ponad 300 m.
  const SKOK_OKA=2000, POSPIECH_OBROT=.09**2, POSPIECH_RUCH=300**2;
  let praca=null, pracaNaraz=false;
  function pozycja(x,y,z,czas,widoczne,cam,budzet=null) {
    const dx=x-uklad.srodekRingu.x,dy=y-uklad.srodekRingu.y;
    const od=hypot(hypot(dx,dy)-o.r,z);
    const blisko=widoczne && od<293000;
    const wZasiegu=blisko && od<80000;
    const sOka=(o.kat-Math.atan2(dy,dx))*o.r;
    const i=round(sOka/o.krok);
    const fi=cam?.przod;
    const ruchOka=(x-widok.x)**2+(y-widok.y)**2+(z-widok.z)**2;
    const obrotOka=fi ? (fx-fi[0])**2+(fy-fi[1])**2+(fz-fi[2])**2 : 0;
    const obrot=fi ? obrotOka>.022 : katWidoku>=0;
    const skok=!budzet || !(ruchOka<=SKOK_OKA**2);
    if (praca===null && blisko && (obrot || sektor!==i || rewizja!==montaz.rewizja || ruchOka>183**2)) {
      praca=przebudowa(i,sOka,wZasiegu,x,y,z,dx,dy,cam);
      pracaNaraz=false;
    }
    if (praca!==null) {
      if (skok || obrotOka>POSPIECH_OBROT || ruchOka>POSPIECH_RUCH) pracaNaraz=true;
      // Co najmniej jeden krok na klatkę, zegar sprawdzany PO kroku — zagłodzony wątek też kończy przebudowę.
      const t0=pracaNaraz?0:budzet.teraz();
      for (;;) {
        const krok=praca.next();
        if (krok.done) { praca=null; break; }
        if (!pracaNaraz && (krok.value===true || budzet.teraz()-t0>=budzet.ms)) break;
      }
    }
    const jedzie=wZasiegu && od<50400;
    if (jedzie) {
      oko.x=dx-x0; oko.y=dy-y0; oko.z=z;
      // Bryła miasta w przekroju ringu: od promenady przy kanale po pancerz, od fundamentów po dach Korony.
      const bokOka=hypot(dx,dy)-o.r;
      const odMiasta=hypot(Math.max(0,-22300-bokOka,bokOka+1900),Math.max(0,-1200-z,z-8900));
      ruch.ruch(sOka,oko,czas,x0+pula.cx,y0+pula.cy,stan,adres,montaz,odMiasta);
    } else {
      for (const p of ruch.flota) p.mesh.geometry.instanceCount=p.n=0;
      stan.naPrzejsciach=stan.sygnalizatory=stan.zielone=stan.naUlicach=stan.zBliska=stan.latarnie=stan.piesi=stan.aut=stan.dojazdy=stan.pociagow=0;
    }
    stan.trojkaty=blisko?poprzedniKoszt:0;
    for (const p of ruch.flota) stan.trojkaty+=p.n*p.koszt;
    grunt.mesh.visible=blisko;
    // Licznik zatwierdzony, nie `p.n`: w trakcie przebudowy w porcjach `p.n` siatek stałych dopiero rośnie.
    for (const p of partie) p.mesh.visible=wZasiegu && p.mesh.geometry.instanceCount>0;
  }
  return {siatki,stan,pozycja,restart:ruch.restart,wToku:()=>praca!==null,etap:()=>etap};
}
