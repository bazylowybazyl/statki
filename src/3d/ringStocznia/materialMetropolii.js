// Instancje osadzone w lokalnej ramie przy ulicy. Budynki małej skali
// korzystają z tych samych trzech siatek i powierzchni co Terra Nova TN2.
import * as T from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, cross, dFdx, dFdy, dot, exp, float, floor, fract, int, length, sin,
  max, mix, normalGeometry, normalize, positionGeometry, pow, smoothstep, step, storage,
  texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka } from '../slonce/cienCial.js';
import { widocznoscMiasta } from './cienTarasu21.js';
import { zostawZrodla } from '../swiatloZrodel.js';
import { POCZATKI, TROJKATY, odpakujTN } from '../haloRing/terraNova/modele.js';
import { fasada } from '../haloRing/terraNova/elewacja.js';
import { powierzchniaDrzewa, wierzcholekDrzewa } from '../haloRing/terraNova/drzewa.js';
import { biuraTN, mapaBiurTN } from './biuraTN.js';
import { witrynaTN } from './technikaTN.js';
import { pasekTN } from './cienDzielnicy.js';
import { cienSlonca } from './cienSlonca21.js';
import { PLAN_TN } from '../../game/ringStocznia/dzielnice21.js';
import { blachaTN } from './mapyStoczni.js';
import { miejscePlanu, osiePlanu, wzgledemOka, zgieciePrzyOku } from './miejscePlanu.js';
import { GI, PRZED_SCIANA, nocnySpadek } from './odbiciaRingu.js';
import { swiatloRingu, walkaNa } from './swiatloRingu.js';
import { BEZ_PRZENIKANIA, PROGI_LOD_DOMOW, losDrzewa, maskaLod, odlegloscOka, progBrylyTSL, przenikanie, widocznoscLod, zanikDrzewa } from './lodDomow21.js';

const TEKSTURY_DUZYCH = new WeakMap();
// Średnie światło latarni na fasadzie ÷ średnia kanału B pod domem (dobór: `scripts/ring21-latarnie.mjs`).
const POSWIATA_ULICY = 2.53;

// Zmienna o stałym typie, przypisana w miejscu wywołania (pułapki 29 i 40 reguły `webgpu-tsl`).
export const zmienna=(w,typ=vec3(0))=>{ const v=typ.toVar(); v.assign(w); return v; };

/** Ile dawnych stałych miasta zostaje przy świetle tylko ze źródeł. W próżni nieba nie ma: w cieniu za dnia świeci planeta i odbicia (`GI`), nocą okna
 *  i latarnie. `okna` — poświata wnętrz na całej elewacji: połowa, bo resztę niosą same okna. Te same udziały biorą bryły (`sylwety21.js`).
 *  `szklo` — ile w szybach wież odbija się nocą sąsiednich okien i ulic (dawniej ta sama stała co w dzień): bez tego między oknami zostawała czerń. */
export const MIASTO_ZE_ZRODEL=Object.freeze({ niebo:.35, poswiata:.3, okna:.5, park:.5, ekspres:.35, szklo:.5 });
const NIEBO=[.056,.083,.123], POSWIATA=[.014,.019,.027], LUNA=[.039,.017,.007], LUNA_GI=[.0345,.018,.0105];   // LUNA_GI: ta sama jasność, o ćwiartkę mniej nasycona
// Poświata wnętrz na całej elewacji: dawna i spokojniejsza (jak LUNA_GI).
export const OKNA_NOCY=[.044,.018,.006], OKNA_NOCY_GI=[.0387,.0192,.0102];
/** Światło nieba i zabudowy na ścianach i dachach, bez Słońca: domy, duże budynki, drzewa i dalekie bryły (`sylwety21.js`)
 *  biorą je stąd, żeby postać domu nie zmieniała jasności. `h` — wysokość nad ulicą, `o` — odczyt `posrednie`, `gi` — 0: dawne
 *  stałe, 1: światło odbite. */
export function swiatloOtoczenia({ gora, dzien, noc, widokNieba, h, o, gi }) {
  const dawne=vec3(...NIEBO).mul(gora.mul(.61).add(.39)).mul(dzien).mul(widokNieba).add(vec3(...POSWIATA)).add(vec3(...LUNA).mul(noc));
  // Łuna miasta przychodzi z tej części kierunków, której nie zajmuje niebo; .735 to jej średni udział.
  const Z=MIASTO_ZE_ZRODEL, nowe=vec3(...NIEBO).mul(zostawZrodla(Z.niebo)).mul(dzien).add(vec3(...POSWIATA).mul(zostawZrodla(Z.poswiata))).mul(o.niebo).add(vec3(...LUNA_GI).mul(noc).mul(o.v.oneMinus()).mul(nocnySpadek(h)).mul(GI.luna.div(.735))).add(o.odbite);
  return mix(dawne,nowe,gi);
}

/** Przyziemie: światło gaśnie w kącie ściany z chodnikiem, a za dnia łagodnie na dolnych piętrach (okapy, bramy i sąsiedzi,
 *  których plan nie zna). Najmniej gaśnie ciepłe odbicie od płyt. */
export const stykSciany=(h,dzien)=>vec3(.8,1,1.2).mul(exp(max(0,h).div(-3)).mul(.22).add(smoothstep(0,26,h).oneMinus().mul(dzien).mul(.28))).oneMinus();

export const OSIE_MIASTA = ['miejsceTN','osTN','pionTN'];
export const OSIE_PARCELI = [...OSIE_MIASTA,'adresPlanu'];

export function geometriaTN2(lod) {
  const n = TROJKATY[lod]*3, a = new Float32Array(3*n);
  for (let i=0;i<n;++i) {
    a[3*i]=POCZATKI[lod]+i;
    a[3*i+1]=n;
    a[3*i+2]=lod;   // poziom szczegółowości (0 daleki … 2 pełny) — progi przenikania w wierzchołku
  }
  return new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(a,3));
}

// `przenikanie` (tylko domy TN2): wariant dla domów stojących w pasie progu szczegółowości — karta dzieli piksele
// między dwie postacie domu (`lodDomow21.js`). Odrzucanie pikseli wyłącza wczesny test głębi, dlatego ten wariant
// dostają TYLKO listy przenikania; reszta domów rysuje się materiałem bez odrzucania (pomiar: bez podziału
// przenikanie kosztowało w gęstym kadrze drugie tyle co same dodatkowe trójkąty).
export function materialMetropolii(L, typ, mapa, tn2, przenika = false) {
  const mat = new T.MeshBasicNodeMaterial();
  mat.name = 'Terra Nova / '+typ+(przenika?' · przenikanie':'');
  const wspolne=swiatloRingu();
  const dom=typ==='TN2', las=typ==='drzewa', duzy=!dom && !las;
  // Biblioteka modeli jest jedna dla obu wariantów materiału domów (8 MB na karcie).
  if (dom && !tn2.biblioteka) { const dane=new T.StorageBufferAttribute(tn2.dane,4); tn2.biblioteka=storage(dane,'vec4',dane.count).toReadOnly().setName('budynki21'); }
  const biblioteka=dom ? tn2.biblioteka : null;
  // Tekstury dużych budynków są wspólne dla materiału zwykłego i wariantu przenikania (klucz: mapa dzielnic).
  let zasoby=null;
  if (duzy) {
    zasoby=TEKSTURY_DUZYCH.get(mapa);
    if (!zasoby) TEKSTURY_DUZYCH.set(mapa,zasoby={lokale:mapaBiurTN(),metal:blachaTN(),uzycia:0});
    zasoby.uzycia++;
  }
  const lokale=zasoby?.lokale ?? null, metal=zasoby?.metal ?? null;
  mat.addEventListener('dispose',()=>{
    if (dom) tn2.atlas.dispose();
    if (duzy && --zasoby.uzycia===0) { lokale.dispose(); metal.dispose(); TEKSTURY_DUZYCH.delete(mapa); }
  });
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const P=varyingProperty('vec3','vMiastoLokalnie'), n=varyingProperty('vec3','vMiastoNormalna');
  const daneUV=varyingProperty('vec2','vMiastoProjekcja'), aux=varyingProperty('vec4','vMiastoParametry');
  // Dom: (od bliższej postaci, od dalszej) — przenikanie poziomów szczegółowości (`lodDomow21.js`).
  const zanik=przenika && !las ? varyingProperty('vec2','vMiastoZanik') : null;
  // Drzewo pojawia się przed końcem zasięgu wzorem szumu (jego shader i tak odrzuca piksele listowia).
  const zanikZieleni=las ? varyingProperty('float','vMiastoZielen') : null;
  // Para modeli dużego budynku: próg [m] i rola modelu (0 — daleki, 1 — pełny) w `userData` siatki — jeden graf
  // i jeden pipeline na wszystkie rodziny.
  const progPary=duzy && przenika ? uniform(0).onObjectUpdate(({object})=>object.userData.lodProg ?? 0) : null;
  const rolaPary=duzy && przenika ? uniform(0).onObjectUpdate(({object})=>object.userData.lodRola ?? 0) : null;
  const X=b.xyz, Z=c.xyz, Y=cross(Z,X);
  const danePlanu=attribute('adresPlanu','vec4');
  // Dom ma dobry adres w rekordzie. Reszta bierze go z miejsca, w którym stoi: ekspres nie ma adresu wcale, drzewa na
  // modelach z Blendera mają zmyślony, a przystanek wisi 33 m nad gruntem.
  // `osX.z` = 1: skraj dachu tarasu (`BEZ_PLANU` w `metropolia21.js`), gdzie plan ma domy, których na dachu nie ma. Taki
  // egzemplarz nie bierze z planu cienia, światła odbitego ani latarni.
  const miejsce=dom ? null : varyingProperty('vec4','vMiastoMiejsce'), osX=dom ? null : varyingProperty('vec3','vMiastoOsX');
  const zgiecie=dom ? varyingProperty('float','vMiastoZgiecie') : miejsce.w;
  const plan=dom ? danePlanu : vec4(miejsce.xy.div(vec2(PLAN_TN.L,PLAN_TN.W)),osX.xy), hPlanu=dom ? P.z : P.z.add(miejsce.z);
  mat.positionNode=Fn(()=>{
    const g=positionGeometry;
    if (dom) { zgiecie.assign(zgieciePrzyOku(wzgledemOka(a.xyz))); zgiecie.assign(mix(zgiecie,-1,step(1000,a.z).mul(step(.9,Z.z)).mul(step(zgiecie,1e-6)))); }
    else {
      const rel=wzgledemOka(a.xyz).toVar(), {es,et}=osiePlanu(Z,rel);
      // Ekspres (skala poniżej −1,5) trzyma w adresie wygięcie wagonu.
      miejsce.assign(miejscePlanu(rel)); osX.assign(vec3(dot(X,es),dot(X,et),step(danePlanu.y,-1).mul(step(-1.5,a.w))));
    }
    if (dom) {
      // Numer modelu w części całkowitej pola, w ćwiartkach znaczniki bliźniaka w sąsiedniej liście:
      // 0,25 — w bliższej (dokładniejszej), 0,5 — w dalszej. Bez znacznika dom rysuje się cały.
      const model=floor(a.w).toVar();
      const v=biblioteka.element(int(g.x.add(model.mul(g.y)))).toVar();
      const f=odpakujTN(v.w);
      if (przenika) {
        const kod=fract(a.w).mul(4).toVar();
        const maDalszy=step(1.5,kod).toVar(), maBlizszy=step(.5,kod.sub(maDalszy.mul(2)));
        const odl=odlegloscOka(a.xyz).toVar();
        const sredni=step(.5,g.z), pelny=step(1.5,g.z);
        const progBlizszy=mix(PROGI_LOD_DOMOW.y,PROGI_LOD_DOMOW.x,sredni);
        const progDalszy=mix(mix(progBrylyTSL(b.w),PROGI_LOD_DOMOW.y,sredni),PROGI_LOD_DOMOW.x,pelny);
        zanik.assign(vec2(mix(float(1),przenikanie(odl,progBlizszy),maBlizszy),
          mix(float(0),przenikanie(odl,progDalszy),maDalszy)));
        P.assign(v.xyz.mul(widocznoscLod(zanik)));
      } else P.assign(v.xyz);
      n.assign(f.normalna);
      daneUV.assign(f.uv);
      aux.assign(vec4(model,b.w,floor(c.w),fract(c.w).mul(1024)));
    } else if (las) {
      const r=wierzcholekDrzewa(g,normalGeometry,vec4(a.xyz,losDrzewa(a.w)),vec4(b.w,b.w.mul(.92),c.w,0));
      zanikZieleni.assign(zanikDrzewa(a));
      P.assign(r.p.mul(step(zanikZieleni,.9995))); n.assign(r.n);
      daneUV.assign(vec2(b.w,c.w));
      aux.assign(r.dane);
    } else {
      P.assign(g.mul(vec3(max(.03,b.w),max(.03,c.w),mix(float(1),a.w,step(.01,a.w))))); n.assign(normalGeometry);
      if (zanik) {
        // Model daleki jest widoczny za progiem, pełny przed nim; znacznik w polu skali wyłącza przenikanie.
        const t=przenikanie(odlegloscOka(a.xyz),progPary).toVar();
        const caly=step(BEZ_PRZENIKANIA*.5,a.w).mul(step(a.w,BEZ_PRZENIKANIA*1.5));
        zanik.assign(mix(mix(vec2(t,0),vec2(1,t),rolaPary),vec2(1,0),caly));
        P.mulAssign(widocznoscLod(zanik));
      }
    }
    let yz=P.yz;
    if (duzy) {
      // Lokalne pole UV jest wolne dla ekspresu. W nim są dwa wektory
      // przesunięć do osi toru w poprzek normalnej i wzdłuż normalnej.
      const t=P.x.mul(1/73).mul(step(a.w,-1.5));
      yz=yz.add(danePlanu.xy.mul(t)).add(danePlanu.zw.mul(t.mul(t)));
    }
    return a.xyz.add(X.mul(P.x)).add(Y.mul(yz.x)).add(Z.mul(yz.y));
  })();
  mat.colorNode=Fn(()=>{
    if (zanik) maskaLod(zanik);
    if (las) maskaLod(vec2(1,zanikZieleni));
    const N=normalize(X.mul(n.x).add(Y.mul(n.y)).add(Z.mul(n.z))).toVar();
    const rel=pozycjaWzglOka().toVar();
    const V=normalize(rel.negate()).toVar();
    // AGENT: widoczność Słońca zostaje NA PIKSEL. Liczona w wierzchołku (raz na dom) wychodzi drożej: modele domów
    // nie mają indeksu (96–5184 wierzchołki na egzemplarz), a miasto to ponad 2 mln wierzchołków na klatkę
    // (pomiar 2026-12-21: +0,3 ms karty w kadrze nad ulicami).
    const vis=zmienna(widocznoscMiasta(rel));
    const dzien=luminancjaWidocznosci(vis).mul(smoothstep(-.13,.19,dot(Z,L))).toVar();
    const noc=float(1).sub(dzien.mul(.57)).toVar();
    const gora=dot(N,Z).mul(.5).add(.5).toVar();
    const Xs=zmienna(X.mul(plan.z).add(Y.mul(plan.w)));
    const Ys=zmienna(Y.mul(plan.z).sub(X.mul(plan.w)));
    // Oś X działki to w planie (cos, sin), oś Y — (sin, −cos): plan ma t w przeciwną stronę niż Y (`ramaMiasta21`,
    // test `ring21Swiatlo`). Znak przy Y odwrotny czytał mapę wysokości z odbicia lustrzanego domu.
    const proj=vec2(dot(P.xy,plan.zw),dot(P.xy,vec2(plan.w,plan.z.negate())));
    const uv=zmienna(plan.xy.add(proj.div(vec2(PLAN_TN.L,PLAN_TN.W))),vec2(0));
    // Cień domów liczą tylko piksele, które Słońce może oświetlić. Ściana odwrócona jest w cieniu sama z siebie; korona
    // drzewa przepuszcza światło, więc bierze go zawsze.
    // `czyta` — czy egzemplarz bierze z planu cień i latarnie; dawne światło (gi = 0) brało je także na skraju dachu.
    const wMiescie=dom ? float(1) : step(osX.z,.5), czyta=dom ? float(1) : zmienna(mix(float(1),wMiescie,wspolne.gi),float(0)), gi=dom ? wspolne.gi : zmienna(wspolne.gi.mul(wMiescie),float(0)), padanie=zmienna(max(0,dot(N,L)),float(0));
    const jestSlonce=luminancjaWidocznosci(vis).greaterThan(.001).and(dot(L,Z).greaterThan(-.03)), slonceStoi=dom ? jestSlonce : jestSlonce.and(czyta.greaterThan(.5));
    const cien=cienSlonca(mapa,uv,L,Xs,Ys,Z,hPlanu,duzy,las ? slonceStoi : slonceStoi.and(padanie.greaterThan(0).or(gi.lessThan(.999))),las ? 0 : step(padanie,0).mul(gi),
      { rel, n:N, odl:length(rel), naDachu:zgiecie.lessThan(-.5), ...(duzy ? { dal:.1 } : {}) });
    const zgieciePlanu=dom ? max(zgiecie,0) : zgiecie;
    const odl=length(rel).toVar(), wPlanie=v=>vec3(dot(v,Xs),dot(v,Ys).negate(),dot(v,Z));
    const punkt=zmienna(vec3(uv.mul(vec2(PLAN_TN.L,PLAN_TN.W)),hPlanu)), nPlanu=zmienna(wPlanie(N));
    const o=wspolne.posrednie({ s:punkt.x, t:punkt.y, h:punkt.z, n:nPlanu, L:zmienna(wPlanie(L)), vis, dzien, f:zgieciePlanu, odl });
    const slonce=vis.mul(padanie).mul(.66).mul(cien.mul(mix(float(.87),GI.reszta.oneMinus(),gi)).oneMinus());
    const swiatlo=slonce.add(swiatloOtoczenia({ gora, dzien, noc, widokNieba:float(1).sub(cien.mul(.45)), h:hPlanu, o, gi })).toVar();
    // Światła walki i latarnie ulic. Z dali latarnie zastępuje średnia nocnego rzutu ulic pod domem (kanał B planu).
    const walka=wspolne.walka(N,rel,{ s:punkt.x, t:punkt.y, h:punkt.z, n:nPlanu, f:zgieciePlanu, es:Xs, et:zmienna(Ys.negate()), Z, o, gi, odsun:las?0:PRZED_SCIANA });
    if (dom || las) swiatlo.addAssign(walka);
    const ulica=()=>texture(mapa,vec2(0)).sample(uv).level(3).b.mul(exp(max(0,hPlanu).div(-13))).mul(clamp(abs(dot(N,Z)).oneMinus(),0,1)).mul(POSWIATA_ULICY);
    swiatlo.addAssign(wspolne.latarnie({ s:punkt.x, t:punkt.y, h:punkt.z, n:nPlanu, odl, dzien, poswiata:ulica, udzial:duzy?step(-1.5,a.w).mul(czyta):czyta }));
    if (duzy) {
      // Ogrody i ekspres są różnymi instancjami tej samej powierzchni metalu.
      // Wartość ujemna w polu skali oznacza foyer (-1) oraz tabor (-2).
      // Rozsył zgodny z rytmem latarni, podłużnych świetlików i świateł toru.
      const peron=step(-1.5,a.w).mul(step(a.w,-.5));
      const kolej=step(a.w,-1.5);
      const lampa=fract(P.x.add(202).mul(1/23.65).add(.5)).sub(.5);
      const kolo=vec2(lampa.mul(19),P.y.sub(78).mul(.61));
      const odblask=float(1).div(dot(kolo,kolo).mul(.054).add(1));
      const klosz=smoothstep(1,12,P.z).mul(smoothstep(23,51,P.z).oneMinus());
      const korona=smoothstep(-29,46,P.y);
      const podDachem=klosz.mul(korona.mul(.69).add(.5)).mul(odblask.mul(.83).add(.43));
      const sufit=smoothstep(8.6,11.4,P.z).oneMinus().mul(.15);
      const podswietlenie=smoothstep(14,17,P.z).mul(smoothstep(27,39,P.z).oneMinus())
        .mul(float(1).sub(smoothstep(44,55,abs(P.y.sub(39)))));
      const sciezka=pasekTN(P.x.add(202),23.65,7.36);
      swiatlo.addAssign(vec3(.27,.204,.089).mul(podswietlenie).mul(peron).mul(sciezka.add(.19)));
      const lampy=peron.mul(podDachem.mul(.61).add(sufit).add(.073));
      const sklad=kolej.mul(gora.mul(.71).add(.34));
      swiatlo.addAssign(vec3(1,.51,.167).mul(lampy).mul(noc.mul(.82).add(.45)));
      swiatlo.addAssign(vec3(.683,.466,.304).mul(sklad).mul(zostawZrodla(MIASTO_ZE_ZRODEL.ekspres)));
    }
    // Biały ekspres i żebra wież mają barwę blisko 1: błysk robił z nich lampy. Płyty metalu rozjaśniają ją jeszcze o ok. 15%.
    if (!dom && !las) { const lakier=attribute('color','vec4').rgb.mul(1.15); swiatlo.addAssign(walkaNa(lakier,walka,lakier.mul(swiatlo),gi)); }
    if (dom || las) {
      // Światło odbite zna zasłonięcie nieba przy gruncie: udawane przyciemnienia i odblask chodnika wtedy znikają, a niebo
      // w szybach, ich błysk i światło przez liście słabną razem z widokiem nieba i cieniem domów.
      const f=dom ? fasada(P,n,texture(tn2.atlas,daneUV).toVar(),aux,noc,V,N,Z,dzien,L,vis,
        mix(float(.57),.72,gi),mix(float(1),clamp(o.v.mul(2),.35,1),gi),vis.mul(cien.mul(gi).oneMinus()))
        : powierzchniaDrzewa(P,n,daneUV,vec4(0,aux.z.mul(67).add(63),aux.z.mul(27).add(137),aux.z.mul(13).add(56)),aux,N,V,L,
          dzien.mul(cien.mul(gi).mul(-.7).add(1)),noc,gi.oneMinus());
      const zGruntu=smoothstep(0,dom?28:7,P.z), styk=mix(vec3(zGruntu.mul(.66).add(.34)),dom?stykSciany(P.z,dzien):vec3(zGruntu.mul(.33).add(.67)),gi);
      const barwa=f.albedo.mul(swiatlo).mul(styk).toVar();
      if (dom) {
        // W panoramie ziemskiej elewacje matowieją od spodu. Z wysoka
        // zostają ciemne dachy z jaśniejszym obrzeżem i bursztynowe piętra.
        const front=step(n.z,.67);
        const ton=mix(vec3(.34,.36,.38),vec3(.69,.634,.56),fract(aux.w.mul(.021)));
        const pietro=smoothstep(1,11,P.z).mul(smoothstep(4,17,P.z).oneMinus());
        const okna=mix(vec3(...OKNA_NOCY),vec3(...OKNA_NOCY_GI).mul(nocnySpadek(P.z)),gi).mul(front).mul(pietro.add(.52)).mul(noc.add(.26)).mul(zostawZrodla(MIASTO_ZE_ZRODEL.okna));
        barwa.assign(barwa.mul(ton).add(f.emisja.mul(vec3(1.17,.943,.69))).add(okna));
      } else {
        const park=step(a.w,-.01);
        const cieplo=vec3(1,.76,.29).mul(.43).mul(smoothstep(0,5,P.z)).mul(park).mul(zostawZrodla(dzien.oneMinus().mul(MIASTO_ZE_ZRODEL.park)));
        barwa.assign(barwa.add(f.albedo.mul(cieplo)).mul(vec3(.81,1.03,.62)).add(f.emisja));
      }
      return vec4(barwa,1);
    }
    const kolor=attribute('color','vec4');
    const F=pow(clamp(dot(N,V),0,1).oneMinus(),4).toVar();
    const H=normalize(V.add(L)).toVar();
    const spojrzenie=vec3(dot(V,X),dot(V,Y),dot(V,Z));
    const dx=dFdx(P).toVar(),dy=dFdy(P).toVar();
    const u=mix(P.xz,P.yz,step(abs(n.y),abs(n.x)));
    const metalUV=mix(u,P.xy,step(.6,abs(n.z))).mul(1/382).toVar();
    const plyta=texture(metal,metalUV).toVar();
    const odbicie=pow(max(0,dot(N,H)),48).mul(.26);
    // obwódki szkła i metalu odbijają oświetlone otoczenie: w dzień oświetlone place, nocą okna i ulice, coraz słabiej nad dachami sąsiadów
    const szklaNiebo=zmienna(zostawZrodla(dzien.mul(o.niebo).add(dzien.oneMinus().mul(MIASTO_ZE_ZRODEL.szklo).mul(nocnySpadek(P.z).mul(.6).add(.4)))),float(0));
    const wypelnienie=vec3(.018,.034,.056).mul(F).mul(szklaNiebo).add(vis.mul(odbicie).mul(cien.oneMinus()));
    const r=kolor.rgb.mul(swiatlo).mul(plyta.r.mul(.68).add(.62)).add(wypelnienie).toVar();
    // Rzadsze listowie na brzegu korony i drobne plamki światła.
    // Z dala pokrycie wraca do ciągłej bryły.
    const plama=floor(P.mul(3.43)).toVar();
    const los=fract(sin(dot(plama,vec3(4.723,12.87,42.57))).mul(17329.381));
    const lisciasty=step(kolor.r.mul(1.18),kolor.g).mul(step(kolor.b.mul(1.38),kolor.g))
      .mul(step(kolor.a,.024)).mul(step(.064,kolor.g));
    const lisc=smoothstep(.145,.57,length(dx).min(length(dy))).oneMinus().mul(lisciasty);
    const podszyt=vec3(.036,.054,.009).mul(noc).mul(lisciasty).mul(zostawZrodla(MIASTO_ZE_ZRODEL.park));
    r.assign(r.mul(mix(float(1),los.mul(.41).add(.81),lisc)).add(podszyt));
    If(abs(kolor.a.sub(.35)).lessThan(.03),()=>{
      const okna=biuraTN(P,n,spojrzenie,F,swiatlo.add(szklaNiebo.mul(.22)),lokale,dx,dy)
        .add(wypelnienie.mul(.55)).add(vec3(.006,.017,.024).mul(gora).mul(szklaNiebo));
      r.assign(mix(okna,vec3(.156,.124,.091).mul(swiatlo),smoothstep(.72,.96,n.z)));
    });
    // Przystanki, hale peronów i pawilony: witryny z wymiarami zapisanymi w barwie.
    If(abs(kolor.a.sub(.44)).lessThan(.012),()=>{
      r.assign(witrynaTN(P,n,spojrzenie,F,swiatlo.add(szklaNiebo.mul(.1)),kolor.rgb,null,dx,dy,szklaNiebo).add(wypelnienie.mul(.4)));
    });
    const zebro=pasekTN(P.x,20.23,.62), listwa=pasekTN(P.z,5.75,.28);
    If(abs(kolor.a.sub(.47)).lessThan(.016),()=>{
      // Miedziane żebra oraz korony drzew za taflami oranżerii.
      const refleks=vec3(.18,.31,.375).mul(F).mul(szklaNiebo).add(odbicie.mul(vis));
      const u=vec2(P.x,P.y.add(P.z.mul(.82))).mul(.028);
      const ogrod=texture(metal,vec2(0)).sample(u).grad(dx.xy.mul(.028),dy.xy.mul(.028)).toVar();
      const rach=fract(P.x.mul(.013)).toVar();
      const lampa=smoothstep(.22,.49,abs(rach.sub(.5))).mul(smoothstep(.34,.59,ogrod.r));
      const okap=smoothstep(.3,.98,abs(n.z)).oneMinus();
      const panele=max(listwa,zebro).mul(.69);
      const pomarancz=vec3(1,.466,.128);
      const sztuczne=lampa.mul(.81).add(ogrod.r.mul(.26)).add(.074).mul(okap.mul(.89).add(.11));
      const wyp=vec3(.017,.056,.075).mul(swiatlo.add(szklaNiebo.mul(.28)))
        .add(pomarancz.mul(sztuczne).mul(noc.add(.61)))
        .add(vec3(.076,.056,.028).mul(ogrod.r));
      r.assign(mix(wyp.add(refleks),vec3(.049,.04,.019),panele));
    });
    If(kolor.a.greaterThan(.55),()=>{
      const emisja=mix(float(.55),1.57,step(.77,kolor.a));
      r.assign(kolor.rgb.mul(emisja.add(step(.98,kolor.a).mul(1.09))));
    });
    return vec4(r,1);
  })();
  return mat;
}

// Oddzielne zamknięte poszycie z Blendera tylko dla widocznych ogrodów
// pierwszego planu. Wnętrza i łuki są nieprzezroczyste i zapisują głębię.
// W dalekim LOD przęsła dostają barwę zbiorczą, bez dodatkowego rysowania.
export function szkloGalerii21(L) {
  const mat=new T.MeshBasicNodeMaterial({ transparent:true, depthWrite:false });
  mat.name='Terra Nova / tafle nad aleją';
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const X=b.xyz, Z=c.xyz, Y=cross(Z,X);
  mat.positionNode=Fn(()=>{
    const p=positionGeometry;
    return a.xyz.add(X.mul(p.x)).add(Y.mul(p.y)).add(Z.mul(p.z));
  })();
  mat.colorNode=Fn(()=>{
    const p=positionGeometry, n=normalGeometry;
    const N=normalize(X.mul(n.x).add(Y.mul(n.y)).add(Z.mul(n.z))).toVar();
    const rel=pozycjaWzglOka().toVar();
    const V=normalize(rel.negate()).toVar();
    const vis=zmienna(widocznoscMiasta(rel));
    const nv=clamp(dot(N,V),0,1).toVar();
    const f=pow(nv.oneMinus(),3.4).toVar();
    const R=N.mul(nv.mul(2)).sub(V).toVar();
    const v=dot(R,Z).toVar(), u=dot(R,X).mul(270).add(p.x);
    const tafla=pasekTN(p.x,5.057,.173);
    const rygle=pasekTN(p.z.add(p.y.mul(.176)),5.08,.136);
    const portal=pasekTN(p.x,20.23,.52);
    const krokwie=max(rygle,tafla);
    const szkliwo=fract(sin(dot(floor(vec2(p.x,p.z).div(5.057)),vec2(17.81,31.29))).mul(5143.15));
    const odbityPas=pasekTN(v.mul(125).add(p.z),38,2.1);
    const odbitePiony=pasekTN(u,49,9.3);
    const arkady=smoothstep(-.77,.04,v).mul(smoothstep(.04,.31,v).oneMinus());
    const cieple=vec3(1,.477,.136);
    const srebro=vec3(.164,.298,.352).mul(smoothstep(.016,.86,v));
    const widok=srebro.add(cieple.mul(arkady).mul(odbityPas.mul(.39).add(odbitePiony.mul(.21))));
    const refleks=vis.mul(pow(max(0,dot(R,L)),405)).mul(4.5);
    const zlotyBrzeg=pasekTN(p.x.add(.21),20.23,.156);
    const slupki=max(portal,krokwie);
    const kolor=vec3(.013,.052,.069).add(widok.mul(f.mul(1.26).add(.67)))
      .mul(szkliwo.mul(.42).add(.79)).add(refleks);
    const nit=mix(vec3(.043,.037,.021),vec3(.418,.257,.111),zlotyBrzeg);
    const szklo=mix(kolor,nit,slupki);
    const alfa=clamp(f.mul(.62).add(.237).add(slupki.mul(.68)),.16,.96);
    return vec4(szklo,alfa);
  })();
  return mat;
}

// Łagodny cień kontaktowy pod koroną. Bufor współdzielony z roślinami,
// więc zmiana LOD albo demontaż nie zostawia śladów bez drzew.
export function cienRoslin21(L) {
  const mat=new T.MeshBasicNodeMaterial({ transparent:true, depthWrite:false });
  mat.name='Terra Nova / cienie koron';
  const a=attribute('miejsceTN','vec4'), b=attribute('osTN','vec4'), c=attribute('pionTN','vec4');
  const q=positionGeometry;
  const X=b.xyz, Z=c.xyz, Y=cross(Z,X);
  const widac=varyingProperty('float','vCienKorony');   // cień pojawia się razem ze swoim drzewem
  mat.positionNode=Fn(()=>{
    widac.assign(zanikDrzewa(a).oneMinus());
    const przesuniecie=vec2(dot(L,X),dot(L,Y)).mul(-.36).mul(smoothstep(.04,.44,dot(L,Z)));
    const rozmiar=q.xy.add(przesuniecie).mul(b.w);
    const h=mix(float(.698),.12,step(a.w,-.02));
    return a.xyz.add(X.mul(rozmiar.x)).add(Y.mul(rozmiar.y)).add(Z.mul(h));
  })();
  mat.colorNode=Fn(()=>{
    const l=length(q.xy).toVar();
    const cieply=step(a.w,-.02);
    const maska=smoothstep(.075,.81,l).oneMinus().mul(.48).add(smoothstep(.01,.29,l).oneMinus().mul(.21));
    return vec4(vec3(.006,.009,.012),maska.mul(cieply.mul(.26).add(.72)).mul(widac));
  })();
  return mat;
}
