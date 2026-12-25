// Stała pula przęseł orbitalnych. Po przekroczeniu granicy komórki zmieniają
// się wyłącznie liczby i położenia instancji, bez kopiowania siatek z Blendera.
import * as THREE from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, cos, dFdx, dFdy, dot, float, fract, max, mix, normalGeometry, normalize,
  positionGeometry, pow, sin, smoothstep, step, texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { bokKanalu, sloncePunktu, swiatloPortu, ustawPrzerweKanalu } from '../swiatloKanalu.js';
import { ZRODLA, zeZrodel } from '../swiatloZrodel.js';
import { LAMPA_TECHNIKI, mapaTechnikiTN, numerBudowli, sterowniaTN, technikaTN, witrynaTN } from './technikaTN.js';
import { swiatloRingu } from './swiatloRingu.js';
import { blachaTN } from './mapyStoczni.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wczytajPrzeladunek } from './przeladunekM03.js';
import { przypiszMontaz } from './montazTN.js';
import { wczytajMiasto21 } from './metropolia21.js';
import { CO21, coStoi21 } from '../../game/ringStocznia/coStoi21.js';
import { numeryBram21 } from './tabliceBram21.js';
import { lewaOrbity21 } from '../../game/ringStocznia/lewa21.js';
import { wierszeKorpusu21 } from '../../game/ringStocznia/orbita21.js';
import { DOKI_PRZESEL, wczytajLewaStrone } from '../lewa21/lewaStrona.js';
import { wczytajTabor21 } from './tabor21.js';
import { PASAZE_B, przytnijGeometrie } from '../miastoB/pasazPrzyB.js';

const PI = Math.PI;
// ZASIĘG PRZĘSEŁ [sektory po każdej stronie oka]: żebra z dnem kanału, pasaż, kil, magistrala, hale i bramy G rysują
// się w uproszczonych modelach (118–200 trójkątów na przęsło, bramy 1,8–3 tys.) do 335 km — tyle co gęsta część
// nawierzchni miasta. Przy 24–46 sektorach kanał kończył się ostrą granicą ~45 km przed dziobem, a dalej zostawał
// goły, prawie czarny profil kadłuba (zgłoszenie użytkownika 2026-12-20: „droga (ta wklęsła) jest czarna”).
export const ZASIEG_PRZESEL = 177;
const TYPY = Object.freeze({
  Brama: 2, 'Brama-LOD': 2, PasDna: 64, Pylon: 16, 'Pylon-M': 40, 'Pylon-LOD': 1440, Pasaz: 24, 'Pasaz-LOD': 360, Pochylnia: 8,
  'Pochylnia-LOD': 36,
  Portal: 2, 'Portal-LOD': 24, Odprawa: 2, 'Odprawa-LOD': 24, Przelot: 2, 'Przelot-LOD': 24,
  Zatoka: 2, Kil: 36, 'Kil-LOD': 360, Warsztat: 2,
  ...Object.fromEntries([['Taras', 4, 8, 24], ['Wneka', 3, 16, 64]].flatMap(([typ, n, blisko, daleko]) =>
    Array.from({ length: n }, (_, i) => [[`${typ}-${i}`, blisko], [`${typ}-${i}-LOD`, daleko]]).flat()))
});
// LEWA STRONA (od kosmosu): co stoi w przęśle, mówi układ `lewa21.js`, a pokład, keję, stację, parkingi i statki rysuje `src/3d/lewa21/`. Tutaj zostają
// żebra, wnęki, kil, bramy, doki (`Pochylnia`) i jedna hala przeglądów w zajezdni (`Warsztat`).
// WYPOSAŻENIE ŻEBRA (r01-krawedz.py): budowle na krawędzi kanału od strony miasta i osprzęt wnęk pod nią. Stoją na adresie swojego żebra i znikają
// razem z nim. Zasięg w sektorach [pełny model, daleki]: budowla ma ok. 100 m wysokości, więc na końcu zasięgu ma kilka pikseli.
const ZASIEG_KRAWEDZI = [1, 12], ZASIEG_WNEKI = [1, 7], ZASIEG_WARSZTATU = 60;
// Co stoi w przęśle (odmiany, porty, bramy, wycięcia), rozstrzyga `coStoi21.js`, wspólny z kolizjami.

// CZOŁO OD STRONY KOSMOSU (`Kil`, `Zasilanie` z r01-burta.py): listwy na ramionach Y, lampa w ich rozwidleniu, listwa pod koroną i oprawy na
// dachu baterii. Same świecą od dawna, tutaj dochodzi ich światło na konstrukcji obok. W cieniu planety to one rysują bok ringu.
function lampyCzola(p,n) {
  const x=abs(p.x), od=(a,b,szer)=>{ const d=vec2(a,b).div(szer).toVar(); return float(1).div(dot(d,d).add(1)); };
  const lico=smoothstep(11300,11900,p.y).mul(step(p.z,-900)).mul(max(0,n.y).mul(.75).add(.25));
  // ramię: odcinek od (60, −1980) do (520, −1200)
  const t=clamp(x.sub(60).mul(.561).add(p.z.add(1980).mul(.951)).div(1000),0,.82), ramie=od(x.sub(60).sub(t.mul(561)),p.z.add(1980).sub(t.mul(951)),75);
  const wezel=od(x,p.z.add(2100),165), slup=od(x.sub(946),max(abs(p.z.add(1650)).sub(150),0),80), korona=od(p.z.add(1190),fract(p.x.div(300)).sub(.5).mul(110),95);
  const dach=smoothstep(8000,8300,p.y).mul(smoothstep(11500,11800,p.y).oneMinus()).mul(step(-1000,p.z)), rzad=fract(x.sub(180).div(540).add(.5)).sub(.5).mul(540);
  const naDachu=od(rzad,p.y.sub(10250),130).add(od(rzad,p.y.sub(10780),110).mul(.7)).add(od(rzad,p.y.sub(8500),90).mul(.5));
  return vec3(1,.47,.17).mul(lico.mul(ramie.mul(.62).add(wezel.mul(1.05)).add(slup.mul(.4)).add(korona.mul(.42))).add(dach.mul(naDachu).mul(max(0,n.z).mul(.6).add(.4)).mul(.5)));
}

function materialTarasow(slonce,arkusz,technika,liczba,zegar=null,prog=null) {
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.name=zegar?'Terra Nova / brama tranzytowa':'Terra Nova / przęsła orbitalne';
  const os = varyingProperty('vec2', 'vPrzesloOs'), nr = varyingProperty('float', 'vPrzesloNr'), wspolne = swiatloRingu();
  if(!zegar) mat.addEventListener('dispose', () => { arkusz.dispose(); technika.dispose(); });
  mat.positionNode = Fn(() => {
    const t = attribute('osadzenie', 'vec4'), p = positionGeometry;
    const c = cos(t.w).toVar(), s = sin(t.w).toVar();
    os.assign(vec2(c, s));
    nr.assign(numerBudowli(t.w, liczba));
    return vec3(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)),p.z).add(t.xyz);
  })();
  mat.colorNode = Fn(() => {
    const k = attribute('color', 'vec4');
    const p = positionGeometry, n = normalize(normalGeometry).toVar();
    const N = vec3(n.x.mul(os.x).sub(n.y.mul(os.y)), n.x.mul(os.y).add(n.y.mul(os.x)), n.z).toVar();
    const V = normalize(pozycjaWzglOka().negate()).toVar();
    const v = vec3(dot(V.xy, os), V.y.mul(os.x).sub(V.x.mul(os.y)), V.z);
    const F = pow(float(1).sub(clamp(dot(N,V),0,1)),4).toVar();
    // Metry pojedynczego modułu, niezależne od pozycji kamery i rozmiaru globu.
    const dx = vec3(0).toVar(), dy = vec3(0).toVar();
    dx.assign(dFdx(p)); dy.assign(dFdy(p));
    const a = abs(n), gora = step(max(a.x,a.y),a.z);
    const uv = mix(mix(p.xz, p.yz, step(a.y,a.x)), p.xy, gora);
    const blacha = texture(arkusz, uv.mul(1/412)).toVar();
    const wypelnienie = float(.48).add(n.z.mul(.37));
    const punkt = sloncePunktu(N), energia = swiatloPortu(N, slonce, .86, wypelnienie, true, { punkt }).toVar();
    if(zegar) {
      // W śluzie dwie przykryte galerie i otwarte patio między nimi.
      // Zasięg opraw w metrach, impuls podróżuje zgodnie z ruchem.
      const pas=smoothstep(740,955,abs(p.x)).mul(smoothstep(1810,1930,abs(p.x)).oneMinus());
      const dol=smoothstep(-625,-610,p.z).mul(smoothstep(-577,99,p.z).oneMinus());
      const burta=smoothstep(1750,2130,abs(p.x));
      const wrota=max(smoothstep(1440,2210,p.y).mul(smoothstep(5360,5730,p.y).oneMinus()),
        smoothstep(7810,8130,p.y).mul(smoothstep(12200,13100,p.y).oneMinus()));
      const cien=smoothstep(1730,2350,p.z).oneMinus().mul(wrota).mul(smoothstep(1920,2360,abs(p.x)).oneMinus());
      const ryflowanie=fract(p.y.div(775).add(.5)).sub(.5);
      const lewo=step(p.x,0);
      const impuls=fract(p.y.div(3880).add(zegar.mul(.142).mul(lewo.mul(2).sub(1))));
      const fala=float(1).sub(smoothstep(.03,.34,abs(impuls.sub(.5))));
      const lampa=vec2(abs(p.x).sub(1550).mul(.00241),ryflowanie.mul(4.66));
      const oswietlenie=float(1).div(dot(lampa,lampa).add(1));
      const kolor=mix(vec3(1,.373,.087),vec3(.058,.593,.84),lewo);
      const nawigacja=kolor.mul(oswietlenie).mul(fala.mul(1.33).add(.53)).mul(dol).mul(pas);
      const lampyPodLukiem=vec3(1,.573,.242).mul(burta.mul(.52).add(.14)).mul(wrota).mul(oswietlenie.add(.28));
      energia.mulAssign(zeZrodel(cien.mul(-.87).add(1), 1));   // cień dachu udawany mnożnikiem: teraz rzuca go mapa
      energia.addAssign(nawigacja.add(lampyPodLukiem));
    }
    energia.addAssign(wspolne.walka(N, pozycjaWzglOka()));
    const cieple = float(1).sub(smoothstep(0, 360, abs(p.z.add(768))));
    const wneka = float(1).sub(smoothstep(0, 202, abs(p.z.add(1410))));
    const posadzka=step(p.y,-1660).mul(smoothstep(-464,-418,p.z));
    const metry=p.x.add(920);
    const ly=float(-1754).add(cos(p.x.mul(Math.PI/236.5)).mul(18)).add(sin(p.x.mul(3*Math.PI/473)).mul(6));
    const oprawa=vec2(fract(metry.div(59.125).add(.5)).sub(.5).mul(59.125),p.y.sub(ly).add(8.5));
    const klosz=float(1).div(dot(oprawa,oprawa).mul(.016).add(1));
    const park=posadzka.mul(klosz.mul(1.33).add(.059));
    // Cień w niszach za ramieniem Y i miękkie plamy pod dwiema
    // klamrami podejścia. Rytm pochodzi z lokalnego początku przęsła. Budowle na pomoście (od -638) stoją już ponad niszą.
    const podpory=step(-1683,p.y).mul(step(p.y,-1090)).mul(step(p.z,-640));
    const koryto=step(p.z,-2530).mul(smoothstep(-2740,-2690,p.z));
    // Nisza zabiera lampom i światłu odbitemu; tam, gdzie wpada prawdziwe Słońce, nic nie przyciemnia.
    const nisza=smoothstep(-1516,-1218,p.y).mul(.78).add(.208), wSloncu=punkt.lum.mul(punkt.s).mul(max(0,dot(N,slonce)).mul(4).min(1));
    const skraj=mix(float(1),zeZrodel(nisza,max(nisza,wSloncu)),podpory);
    const rzut=p.z.add(1360);
    const blask=podpory.div(float(1).add(p.x.mul(p.x).mul(.000033)).add(rzut.mul(rzut).mul(.000017)));
    const rozstaw=vec2(p.x.mul(.011),p.z.add(775).mul(.008));
    const zrodlo=podpory.div(dot(rozstaw,rozstaw).add(1));
    const nadDoki=step(1850,p.y).mul(step(p.y,7820)).mul(step(-867,p.z));
    const pasy=abs(abs(p.x).sub(505)).mul(.0057);
    const luk=fract(p.y.div(836)).sub(.5).mul(2.4);
    const reflektor=nadDoki.div(pasy.mul(pasy).add(luk.mul(luk)).add(1));
    const dzienne = mix(float(1),float(.61).add(skraj.mul(.32)),podpory);
    // Pomost nad niszą: lampy kanału stoją tuż obok, więc jasny kamień bierze światło ściśnięte. Ku górze budowli ściskanie zanika.
    const pomost=step(-1683,p.y).mul(step(p.y,-1090)).mul(step(-640,p.z)).mul(smoothstep(-480,-360,p.z).oneMinus());
    // Lampy robocze co 118,25 m (`tek_latarnia` w r01-krawedz.py): ciepła plama na bruku i na ścianach obok, między nimi półcień. Stoją tylko od strony
    // miasta: po drugiej stronie kanału jest keja (`src/3d/lewa21/`) z własnym światłem.
    const lampaPomostu=vec3(fract(p.x.div(118.25)).sub(.5).mul(118.25),p.y.add(1438),p.z.add(616)).toVar();
    const odMiasta=step(bokKanalu(pozycjaWzglOka()),0);
    const plamaPomostu=pomost.mul(odMiasta).mul(float(1).div(dot(lampaPomostu,lampaPomostu).mul(.0013).add(1)));
    // Pas ciepłego światła wzdłuż krawędzi i wnęk świeci spod tych samych lamp co 118,25 m: plama przy lampie, między nimi półcień.
    // Posadzka bramy ma własne lampy pod łukami i na pasach, więc z tego pasa dostaje resztkę, bez rytmu.
    const odLampy=lampaPomostu.x.div(31), rytmLamp=zeZrodel(1,zegar ? float(.25) : float(1).div(odLampy.mul(odLampy).add(1)).mul(1.45).add(.1));
    const czolo=zegar ? vec3(0) : lampyCzola(p,n).mul(ZRODLA.nowe);
    const lampy=czolo.add(vec3(1,.474,.183).mul(cieple.mul(.117).add(wneka.mul(.109)).mul(rytmLamp).mul(skraj).add(park)))
      .add(vec3(1,.438,.119).mul(blask).mul(1.63))
      .add(vec3(.047,.479,.72).mul(zrodlo).mul(.64))
      .add(vec3(1,.641,.312).mul(reflektor).mul(.69))
      .add(vec3(1,.56,.25).mul(plamaPomostu).mul(.9));
    const lagodne=mix(float(1),float(1).div(dot(energia,vec3(.2126,.7152,.0722)).max(0).mul(.6).add(1)).mul(plamaPomostu.mul(.3).add(.8)),pomost);
    const korekcja=dzienne.mul(float(1).sub(posadzka.mul(.67))).mul(koryto.mul(-.61).add(1)).mul(lagodne);
    const odbicie = pow(max(0,dot(N,normalize(V.add(slonce)))),29).mul(.21).mul(zeZrodel(1,punkt.s.mul(punkt.lum)));
    // Ściana techniczna zmienia tylko okładzinę: światło ma to samo co metal obok, oprawy dochodzą na końcu.
    const okladzina = k.rgb.toVar(), oprawy = float(0).toVar(), faktura = blacha.r.mul(.83).add(.52).toVar();
    If(abs(k.a.sub(.41)).lessThan(.012), () => {
      const sciana = technikaTN(p,n,nr,technika,dx,dy).toVar();
      okladzina.mulAssign(sciana.rgb);
      oprawy.assign(sciana.a);
      faktura.assign(mix(faktura,.95,.6));
    });
    const kolor = okladzina.mul(energia.mul(korekcja).mul(skraj).add(lampy).add(zeZrodel(.021,0))).mul(faktura)
      .add(vec3(...LAMPA_TECHNIKI).mul(oprawy)).add(energia.mul(odbicie.mul(skraj))).add(vec3(.048,.061,.084).mul(F).mul(punkt.niebo)).toVar();
    If(abs(k.a.sub(.26)).lessThan(.012), () => {
      kolor.assign(sterowniaTN(p,n,v,F,energia,dx,dy,punkt.niebo));
    });
    If(abs(k.a.sub(.44)).lessThan(.012), () => {
      kolor.assign(witrynaTN(p,n,v,F,energia,k.rgb,nr,dx,dy,punkt.niebo));
    });
    If(abs(k.a.sub(.47)).lessThan(.016), () => {
      kolor.assign(vec3(.157,.088,.035).add(vec3(.27,.44,.49).mul(F).mul(punkt.niebo)).add(energia.mul(.17)));
    });
    If(abs(k.a.sub(.28)).lessThan(.01), () => {
      // Burty mijanych promów łapią światło opraw znad linii ruchu: pokład, a boki tylko z ukosa.
      kolor.addAssign(k.rgb.mul(vec3(.135,.105,.083)).mul(max(0,n.z).add(zeZrodel(.39,.09))));
    });
    If(k.a.greaterThan(.55), () => {
      // Lampy pozycyjne (kod .70) świecą mocniej niż płytki `soft`: mała czerwona lampka ma być widoczna w nocy.
      const emisja = mix(float(.64),1.89,step(.77,k.a)).mul(step(abs(k.a.sub(.70)),.02).mul(1.9).add(1));
      kolor.assign(k.rgb.mul(emisja.add(step(.98,k.a).mul(1.05))));
    });
    if(prog) {
      // Ten sam materiał dla wszystkich portali. Para (cos,sin) wybiera
      // tylko najbliższy próg, nawet na szwie skrętu o 2π. Inne światła
      // ostrzegawcze o tym samym kolorze są na szczycie wież kontrolnych.
      const przyProgu=abs(k.a.sub(.70)).lessThan(.02).and(p.z.lessThan(-296));
      If(przyProgu,()=>{
        const roznica=os.sub(prog.xy);
        const stan=prog.z.mul(step(dot(roznica,roznica),.00000032));
        const fala=sin(zegar.mul(5)).mul(.23).add(1);
        const ostrzezenie=mix(vec3(1.48,.61,.038),vec3(3.43,.067,.022),step(1.5,stan));
        const barwa=mix(ostrzezenie.mul(fala),vec3(.041,2.01,2.16),step(2.5,stan));
        kolor.assign(mix(vec3(.39,.313,.194),barwa,step(.5,stan)));
      });
    }
    return vec4(kolor, 1);
  })();
  return mat;
}

export async function wczytajPrzesla21(uklad, slonce, bufor = null, pokaz = null, czytajStatek, zestawLewej = undefined) {
  ustawPrzerweKanalu(uklad.droga.orbita);   // przed budową materiałów: lampy kanału nie świecą tam, gdzie kanału nie ma
  async function kit() {
    if (!bufor) {
      const res = await fetch(new URL('../../../assets/terra-nova/orbita-21.glb', import.meta.url));
      if (!res.ok) throw new Error('orbita-21.glb ' + res.status);
      bufor = await res.arrayBuffer();
    }
    const { scene } = await new GLTFLoader().parseAsync(bufor, '');
    bufor = null;      // geometrie mają własne tablice, a plik (33 MB) trzymałyby domknięcia tej funkcji
    return scene;
  }
  const arkusz=blachaTN(), technika=mapaTechnikiTN(), zegar=uniform(0), { liczba } = uklad.droga.orbita;
  const material=materialTarasow(slonce,arkusz,technika,liczba), partie={}, siatki=[];
  const sygnalProgu=uniform(new THREE.Vector3());
  const sygnalizacja=materialTarasow(slonce,arkusz,technika,liczba,zegar,sygnalProgu);
  const [modele, fracht, tabor] = await Promise.all([kit(),
    wczytajPrzeladunek(uklad.punkty.zatoka, uklad.poczatek, slonce, pokaz),
    wczytajTabor21(uklad, material, czytajStatek)]);
  const miasto = await wczytajMiasto21(uklad,modele,slonce);
  for (const [nazwa, ile] of Object.entries(TYPY)) {
    const model = modele.getObjectByName(nazwa);
    if (!model?.isMesh || model.geometry.attributes.color?.itemSize !== 4) throw new Error('Brak przęsła ' + nazwa);
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(model.geometry.index);
    for (const k of ['position','normal','color']) g.setAttribute(k, model.geometry.attributes[k]);
    g.scale(1000, 1000, 1000);
    przypiszMontaz(g, nazwa);
    // AGENT: bez DynamicDrawUsage — wysyłka tylko po `needsUpdate` (zmiana sektora), nie przy każdym rysunku.
    const bufor = new THREE.InstancedBufferAttribute(new Float32Array(ile * 4),4);
    g.setAttribute('osadzenie', bufor);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 175000);
    g.instanceCount = 0;
    const brama=/^(Portal|Odprawa|Przelot)/.test(nazwa);
    const mesh = new THREE.Mesh(g,brama?sygnalizacja:material);
    mesh.name = 'RingStocznia:21:' + nazwa;
    mesh.frustumCulled = false;
    const adresy = new Uint32Array(ile);
    mesh.userData.adresyTN = adresy;
    partie[nazwa] = { mesh, bufor, adresy, ile: 0 };
    siatki.push(mesh);
    model.material.dispose();
  }
  // Żebra nad rampą toru szybkiego ruchu i nad studniami jego nawy nie mają płyty dna: te same wierzchołki, indeksy bez trójkątów leżących w otworze kadłuba.
  if(uklad.droga.orbita.przerwa) for(const nazwa of ['Pylon','Pylon-M','Pylon-LOD']) {
    const wzor=partie[nazwa].mesh.geometry, z=wzor.attributes.position, ix=wzor.index, g=new THREE.InstancedBufferGeometry(), zostaje=[];
    for(let i=0;i<ix.count;i+=3) {
      const v=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
      if(v.some(j=>z.getZ(j)>-2600)) zostaje.push(...v);
    }
    g.setIndex(zostaje);
    for(const k of ['position','normal','color']) g.setAttribute(k,wzor.attributes[k]);
    const bufor=new THREE.InstancedBufferAttribute(new Float32Array(64*4),4), adresy=new Uint32Array(64);
    g.setAttribute('osadzenie',bufor);
    g.boundingSphere=wzor.boundingSphere;
    g.instanceCount=0;
    const mesh=new THREE.Mesh(g,material);
    mesh.name='RingStocznia:21:'+nazwa+'-Rampa';
    mesh.frustumCulled=false;
    mesh.userData.adresyTN=adresy;
    partie[nazwa+'-Rampa']={mesh,bufor,adresy,ile:0};
    siatki.push(mesh);
  }
  // Przy mieście rozrywki pasaż zostaje przycięty: przód przy lagunie i odcinek za bastionem.
  if (uklad.droga.orbita.miastoB) for (const [nazwa, wzor, plaszczyzny] of PASAZE_B) {
    const w = przytnijGeometrie(partie[wzor].mesh.geometry, plaszczyzny), g = new THREE.InstancedBufferGeometry();
    g.setIndex(w.index);
    for (const k of ['position','normal','color']) g.setAttribute(k, w.attributes[k]);
    const bufor = new THREE.InstancedBufferAttribute(new Float32Array(8 * 4), 4), adresy = new Uint32Array(8);
    g.setAttribute('osadzenie', bufor);
    g.boundingSphere = partie[wzor].mesh.geometry.boundingSphere;
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, material);
    mesh.name = 'RingStocznia:21:' + nazwa;
    mesh.frustumCulled = false;
    mesh.userData.adresyTN = adresy;
    partie[nazwa] = { mesh, bufor, adresy, ile: 0 };
    siatki.push(mesh);
  }
  const ekrany=numeryBram21(material,uklad.droga.orbita);
  siatki.push(fracht.mesh, ...tabor.siatki, ...ekrany.siatki, ...miasto.siatki);
  const { orbita: o, pula, montaz } = uklad.droga;
  // Układ lewej strony wisi na orbicie: ten sam obiekt biorą klej, napisy i ekrany.
  const strona = lewaOrbity21(o), przeslo = coStoi21(o, montaz);
  const lewa = await wczytajLewaStrone({ orbita: o, lewa: strona, montaz, wierszeKadluba: wierszeKorpusu21(o), uklad, slonce, alfa: uklad.alfaSlonca, arkusz, technika, modele: (n) => partie[n]?.mesh.geometry, zestaw: zestawLewej });
  // Cień na lewy pokład rzucają też doki i bramy G.
  const W_CIENIU = { [CO21.pochylnia]: 'Pochylnia-LOD', [CO21.brama]: 'Portal-LOD', [CO21.odprawa]: 'Odprawa-LOD', [CO21.przelot]: 'Przelot-LOD' };
  lewa.ustawPrzeslaCienia((k0, k1, dodaj) => {
    const cien = (co, adres, luk) => { const typ = W_CIENIU[co]; if (typ) dodaj(typ, luk); };
    for (let k = k0; k <= k1; k++) przeslo(k, cien);
  });
  siatki.push(...lewa.siatki);
  const pola = montaz.pola, nrZatoki = montaz.adres(Math.floor(o.przeladunek/o.krok), pola.zatoka);
  const lista = Object.values(partie);
  const stan = { miasto: miasto.stan, sektor: NaN, przeladunek: false, instancje: 0, trojkaty: 0 };
  const Z = uklad.punkty.zatoka;
  // C01 i C02 są po dwóch stronach prostej hali nad cięciwą.
  // Oba portale używają lica fizycznej bramy i zostawiają jej światło.
  const bramy = uklad.punkty.bramy.filter(b=>b.id==='C01' || b.id==='C02').map(b=>{
    const d=uklad.wymiary.gruboscBramy*.5;
    const x=b.x-uklad.srodekRingu.x-d*Math.cos(b.kurs);
    const y=b.y-uklad.srodekRingu.y-d*Math.sin(b.kurs);
    const kat=Math.atan2(y,x);
    const s=(o.kat-kat)*o.r;
    const luk=s-o.obwod*Math.round(s/o.obwod);
    const id=montaz.adres(Math.floor(luk/o.krok),pola.zaklad);
    return { id,luk,bok:Math.hypot(x,y)-o.r,obrot:b.kurs-kat+PI/2 };
  });
  let x0 = 0, y0 = 0, aktywacja = -1;
  function dodaj(adres, typ, luk, bok = 0, z = 0, obrot = 0) {
    if (montaz.obecny(adres)) postaw(adres, typ, luk, bok, z, obrot);
  }
  function postaw(adres, typ, luk, bok = 0, z = 0, obrot = 0) {
    const p = partie[typ], a = o.kat - luk / o.r;
    if (p.ile >= p.bufor.count) throw new Error('Za mała pula ' + typ);
    p.adresy[p.ile] = adres;
    p.bufor.setXYZW(p.ile++, (o.r + bok) * Math.cos(a) - x0, (o.r + bok) * Math.sin(a) - y0, z, a - PI/2 + obrot);
  }
  // Postać budowli z `coStoi21.js` w odległości `od` przęseł od oka; poza swoim zasięgiem budowla się nie rysuje.
  let od = 0;
  function stawiaj(co, adres, luk, kosmos, odmiana, wlot) {
    let typ;
    switch (co) {
      case CO21.dno: typ = 'PasDna'; break;
      // Pod wlotem zachowujemy żebro i jego numer, ale bez nadbudówki głowicy. Pylon-M kończy się 60 m pod jezdnią.
      case CO21.zebro: case CO21.zebroNadRampa:
        typ = (od <= 1 && !(wlot && kosmos) ? 'Pylon' : od <= 3 ? 'Pylon-M' : 'Pylon-LOD') + (co === CO21.zebroNadRampa ? '-Rampa' : ''); break;
      case CO21.krawedz:
        if (od > ZASIEG_KRAWEDZI[1]) return;
        typ = 'Taras-' + odmiana + (od <= ZASIEG_KRAWEDZI[0] ? '' : '-LOD'); break;
      case CO21.wneka:
        if (od > ZASIEG_WNEKI[1]) return;
        typ = 'Wneka-' + odmiana + (od <= ZASIEG_WNEKI[0] ? '' : '-LOD'); break;
      case CO21.pasaz: typ = ['Pasaz', 'Pasaz-Brzeg', 'Pasaz-Bastion'][odmiana] + (od <= 1 ? '' : '-LOD'); break;
      case CO21.brama:
        typ = od <= 5 ? 'Portal' : 'Portal-LOD';
        stan.bramy++;
        if (od <= 24) {
          const kat = o.kat - luk / o.r;
          ekrany.wpisz(wlot, o.r * Math.cos(kat) - x0, o.r * Math.sin(kat) - y0, kat - PI / 2, montaz.obecny(montaz.adres((adres >> 4) + 1, pola.zaklad)));
        }
        break;
      case CO21.odprawa: typ = od <= 2 ? 'Odprawa' : 'Odprawa-LOD'; break;
      case CO21.przelot: typ = od <= 2 ? 'Przelot' : 'Przelot-LOD'; break;
      case CO21.kil: typ = od <= 4 ? 'Kil' : 'Kil-LOD'; break;
      case CO21.warsztat:
        if (od > ZASIEG_WARSZTATU) return;
        typ = 'Warsztat'; break;
      default:
        if (od > DOKI_PRZESEL) return;      // dalej sylwetę doku rysuje pokład lewej strony
        typ = od <= 2 ? 'Pochylnia' : 'Pochylnia-LOD';
        if (odmiana === 2 && od <= 8) tabor.zajmijDok(o.kat - luk / o.r, o.r, x0, y0, od > 2);
    }
    postaw(adres, typ, luk, 0, 0, kosmos ? PI : 0);
  }
  function wypelnij(sektor) {
    // Pozycja grupy w double, reszta w metrach blisko oka, nawet po drugiej
    // stronie planety. Na szwie powracają te same typy dzielnic i ten sam rytm.
    const a = o.kat - sektor * o.krok / o.r;
    x0 = o.r * Math.cos(a); y0 = o.r * Math.sin(a);
    for (const p of lista) p.ile = 0;
    tabor.wyzerujDoki();
    ekrany.odnow();
    stan.bramy=0;
    // Kolejność OD NAJBLIŻSZYCH (0, −1, +1, −2, …): instancje rysują się w kolejności bufora, a setki żeber widzianych
    // wzdłuż kanału zasłaniają się nawzajem — bliższe pierwsze zapisują głębię i karta odrzuca zasłonięte piksele dalszych.
    for (let q = 0; q <= 2 * ZASIEG_PRZESEL; q++) {
      const j = q & 1 ? -((q + 1) >> 1) : q >> 1;
      od = Math.abs(j);
      przeslo(sektor + j, stawiaj);
    }
    if (Math.abs(sektor * o.krok - o.przeladunek) < 23900) dodaj(nrZatoki, 'Zatoka', o.przeladunek, -1360, Z.z);
    for(const b of bramy) {
      const od=Math.abs(sektor*o.krok-b.luk);
      if(od<66500) dodaj(b.id,od<12400?'Brama':'Brama-LOD',b.luk,b.bok,0,b.obrot);
    }
    stan.sektor = sektor;
    stan.rewizja = montaz.rewizja;
    stan.instancje=0;
    stan.trojkaty=ekrany.wyslij(x0+pula.cx,y0+pula.cy);
    for (const p of lista) {
      const m = p.mesh;
      m.position.set(x0 + pula.cx, y0 + pula.cy, 0);
      m.updateMatrix();
      m.geometry.instanceCount = p.ile;
      if (p.ile) p.bufor.needsUpdate = true;
      stan.instancje += p.ile;
      stan.trojkaty += m.geometry.index.count / 3 * p.ile;
    }
  }
  // `budzet` — { ms, teraz() } na porcje przebudowy list miasta w tej klatce (`metropolia21.js`); bez niego naraz.
  function pozycja(x,y,z,czas,gotowe,cam = null,budzet = null,czasGry = czas) {
    zegar.value=czas;
    const oko=cam?.position;
    miasto.pozycja(oko?.x ?? x, oko?.y ?? y, oko?.z ?? z, czas, gotowe,cam,budzet);
    const dal = Math.abs(Math.hypot(x - uklad.srodekRingu.x, y - uklad.srodekRingu.y) - o.r);
    const blisko = dal < 180000 && Math.abs(z) < 160000;
    const k = Math.round(pula.luk / o.krok);
    const sektor = k - o.liczba * Math.floor(k / o.liczba + .5);
    if (blisko && (stan.sektor !== sektor || stan.rewizja !== montaz.rewizja)) wypelnij(sektor);
    lewa.pozycja(oko ?? { x, y, z }, czasGry, gotowe, cam, blisko ? stan.sektor : NaN);      // sylwety doków zaczynają się tam, gdzie kończą się tutejsze modele
    for (const p of lista) p.mesh.visible = gotowe && blisko && p.ile > 0;
    for(const m of ekrany.siatki) m.visible=gotowe && blisko && m.geometry.instanceCount>0;
    tabor.ustaw(x0, y0, czas, gotowe && blisko && dal < 50000 && Math.abs(z) < 28000, stan, oko);
    const d2 = (x-Z.x)**2 + (y-Z.y)**2 + (z-Z.z)**2;
    stan.przeladunek = gotowe && d2 < 12500**2 && montaz.obecny(nrZatoki);
    fracht.mesh.visible = stan.przeladunek;
    if (stan.przeladunek) {
      if (aktywacja < 0) aktywacja = czas;
      fracht.ustaw(czas - aktywacja);
    } else aktywacja = -1;
  }
  wypelnij(0);
  function prog(c,s,kolor) {
    sygnalProgu.value.set(c,s,kolor);
    stan.prog=kolor;
  }
  stan.lewa = lewa.stan;
  return { siatki, pozycja, stan, fracht, tabor, miasto, lewa, prog,
    restart() { aktywacja = -1; prog(0,0,0); miasto.restart(); } };
}
