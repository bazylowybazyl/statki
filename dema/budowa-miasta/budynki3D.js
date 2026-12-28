// Budowa miasta — BUDYNKI STREF jako partie instancji (jedna siatka na model: Mesh + InstancedBufferGeometry, rekord
// w `InstancedInterleavedBuffer` — pułapki 24 i 42). Modele z katalogu city buildera (`KATALOG_BUDOWY`):
//  - elementy pierzei `lz-pz-…` (kupiony generator, `lz/`): partia GIĘTA (`materialCcg(…, { giecie: true })`, rekord
//    z `iBmC` = (κ, yF)) — także elementy stawiane prosto (κ = 0);
//  - wieże `ccg-wieza-…` (`ccg/`): partia prosta;
//  - kwartały starego zestawu (`modele/kwartal-0N`, `kwartal-zlom-0N`): materiał partii budynków z paletą modelu.
// Zmiana strefy dokłada / zdejmuje budynki tylko w partiach jej modeli (przepisanie rekordów partii); partia, której
// brakuje miejsca, dostaje większą geometrię o tym samym układzie atrybutów (bez nowego pipeline'u).
// POZIOM „Z BLISKA” (`bliska3D.js`, próba 2026-12-08): element z modelem „z bliska” (`bliska` = klocek → model) ma drugą
// partię giętą z tymi samymi rekordami; poziom globalny z zoomu (`ustawZoom`) przełącza `visible` dwóch siatek, tryb „dawne”
// (`ustawTrybBliska`) zostawia samą skorupę przy każdym zoomie. Oba poziomy rozgrzewa `wymusInstancje`. Partia „z bliska”
// dostaje tylko rekordy z OKNA wokół kadru (prostokąt w osiach ekranu: kadr na gruncie + zapas wysokości, × 1,3) — partie
// nie mają odrzucania poza kadrem (`frustumCulled = false`), więc bez okna model „z bliska” rysowałby się dla każdego
// elementu w mieście (pomiar 2026-12-08: 1202 elementy = 10,2 mln trójkątów, +2,8 ms GPU przy 5120 × 1440).
// ZESTAWY STREF (`ZESTAWY_STREF` katalogu, 2026-12-08): typ strefy budynku (`typStrefy(b)`) i wybrany zestaw podmieniają
// element pierzei na model zestawu (np. mieszkaniowa: `lz-pz-44-n` → blok Terra Novy `tn-pz-44-n`, ten sam rzut i `luk`).
// Partie WSZYSTKICH zestawów powstają i rozgrzewają się na starcie, więc przełączenie (`ustawZestaw`) tylko przenosi
// rekordy budynków między partiami (bez nowego pipeline'u); budynek pamięta partię, w której stoi (`gdzie`). Modele
// zestawu stoją na JEDNYM materiale na poziom (tablice warstw tekstur, `tablice3D.js`; warstwa w `iBmC.z` rekordu).
import { MAPA_DACHOW, mapaDachow } from '../../src/game/cityBuilder/mapaDachow.js';
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { scalGeometrie, utworzPartie } from '../budynki-miasta/miasto.js';
import { wczytajCcg, materialCcg } from '../budynki-miasta/ccg.js';
import { kluczPalety, wczytajTabele, MAKS_PALET } from '../budynki-miasta/material.js';
import { wczytajBliska, poziomBliska, pamiecTeksturBliska, POZIOM_BLISKA, POZIOM_TUZ, progiTuz } from './bliska3D.js';
import { wczytajZestawTablic, pamiecTablic } from './tablice3D.js';
import { wczytajBudowleTn, wczytajTuzTn, wyslijPorcjami, zwolnionoTuz, utworzPartieTn, pamiecBudowliTn, spisBudowliTn, brylaZastepczaTn, brylaParyTn, brylaSzybyTn } from './budowleTn.js';
import { PALETA_TN, materialTn, materialTnPara, ustawCzasTn } from './materialTn.js';
import { ustawProbe } from './zapalanie.tsl.js';
import { PROB, goniPostep, kodOkien, progZajetych } from '../../src/game/cityBuilder/oknaDomu.js';
import { ustawNoweOkna } from './szkloMiasta.js';
import { DRUKOW, ustawOpisDruku } from './drukGlowica.tsl.js';
import { utworzWnetrza } from './wnetrza3D.js';
import { utworzNumeryDruku } from '../../src/game/cityBuilder/numeryDruku.js';
import { czytajObrys } from '../../src/game/cityBuilder/obrysyDruku.js';
const PLIK_OBRYSOW = '/dema/budynki-miasta/tn2/druk.json';
import { drukLinia } from '../../src/game/cityBuilder/glowicaDruku.js';
import { poleStanu } from './stadionTn.js';
import { wariantBudynku } from '../../src/game/cityBuilder/katalogBudowy.js';
import { podlogaBudynku } from '../../src/game/cityBuilder/podlogaBudynku.js';

/** Neony i okna budynków z kupionego generatora wobec tekstury (wybór użytkownika 2026-12-27: „daj polowe”). Dzień i noc. */
const SILA_NEONOW = 0.5;

const REKORD = 8;
const CAP0 = 64;
/**
 * FABRYKI Terra Novy (umowa § 10): plac budowli leży 0,12 m nad gruntem, a płyta strefy przemysłowej (asfalt) — 0,155 m;
 * egzemplarz fabryki stoi wyżej o tyle (`iBmB.w` rekordu, czyta materiał tn-1), inaczej plac z pasami i plamami światła
 * chowa się pod płytą strefy.
 */
const PODNIES_FABRYK = 0.05;
const ROLA_OKNA = PALETA_TN.indexOf('okno');
const FABRYKA_TN = /^tn-f[zwohk]-/;

async function wczytajModel(nazwa) {
  const baza = `/dema/budynki-miasta/modele/${nazwa}`;
  const odp = await fetch(`${baza}.json`);
  if (!odp.ok) throw new Error(`brak raportu ${baza}.json (HTTP ${odp.status})`);
  const raport = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${baza}.glb`);
  return { raport, gltf };
}

/** Ziarno budynku 0…1 z jego id (odcień i światła okien). */
function ziarnoId(id) {
  let h = 2166136261;
  for (let k = 0; k < id.length; k++) { h ^= id.charCodeAt(k); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

/**
 * Wczytuje modele katalogu i buduje partie. `mat` — `utworzMaterialy({ partia: true })` (uniformy U wspólne z wieżami).
 * `wysokosc(x, y)` — grunt miasta na prawdziwym terenie [m]: budynek stoi na wysokości swojego środka (`iBmB.w` rekordu,
 * materiał `mat` z `podnies: true`). Zwraca { grupa, zmien(dodane, usuniete), wymusInstancje(), stats() }.
 */
export async function utworzBudynki({ mat, katalog, bliska = {}, opcjeBliska = {}, zestawy = {}, typStrefy = null, zastepcze = [], tn1 = false, druk = false, szklo = false, poZapisie = null, wysokosc: wysokoscGruntu = null, renderer = null, uwaga = () => {}, kurtyna = () => {} }) {
  // AGENT: `wysokosc(b)` niżej to wysokość modelu, a ta funkcja daje grunt pod nim. Wspólna nazwa stawiała całe miasto na z = 0.
  const podnies = !!wysokoscGruntu;
  /** Podłoga budynku na terenie: na płaskiej stronie 0. */
  const podloga = (b) => (podnies ? podlogaBudynku(b, wysokoscGruntu) : 0);
  const grupa = new THREE.Group();
  grupa.name = 'budowa: budynki';
  const nazwy = [...katalog.pierzeje.map((e) => e.klocek), ...katalog.wieze.map((w) => w.klocek), ...katalog.dzialki.map((d) => d.klocek)];
  // modele zestawów stref (podmiana elementów; skorupy i modele „z bliska”) — na tablicach warstw (`tablice3D.js`), jeden
  // materiał na zestaw i poziom
  const zestawyModeli = [];
  // zestawy umowy `tn-1` (budowle bez tekstur, wspólny materiał `materialTn.js`, warianty na miejsce): `budowleTn.js`
  const zestawyTn = [];
  for (const [t, zt] of Object.entries(zestawy)) {
    for (const [k, z] of Object.entries(zt)) {
      const modele = [...new Set(Object.values(z.elementy || {}).flat())];
      if (!modele.length) continue;
      if (z.umowa === 'tn-1') zestawyTn.push({ nazwa: `zestaw ${t}/${k}`, modele });
      // zestaw na tablicach tekstur: wczytany na starcie tylko DOMYŚLNY (pierwszy typu); inne — przy pierwszym wyborze
      // (`ustawZestaw` zwraca ich siatki do rozgrzewki strony pod kurtyną — nowy materiał to nowe pipeline'y)
      else zestawyModeli.push({ nazwa: `zestaw ${t}/${k}`, modele, bliska: z.bliska || {}, domyslny: Object.keys(zt)[0] === k });
    }
  }
  /** Wybrany zestaw typu strefy (domyślnie pierwszy na liście). */
  const wybor = Object.fromEntries(Object.entries(zestawy).map(([t, zt]) => [t, Object.keys(zt)[0]]));
  let gotowe = 0;
  const wszystkich = nazwy.length + zestawyModeli.filter((z) => z.domyslny).reduce((s, z) => s + z.modele.length, 0);
  const wczytane = new Map();
  const zCcg = (n) => n.startsWith('lz-') || n.startsWith('ccg-');
  const postep = () => kurtyna(`budynki: ${++gotowe} / ${wszystkich} modeli…`);
  const [, tablice] = await Promise.all([
    Promise.all(nazwy.map(async (n) => {
      try {
        wczytane.set(n, zCcg(n) ? await wczytajCcg(n) : await wczytajModel(n));
      } catch (e) { uwaga(`model ${n}: ${e?.message || e}`); }
      postep();
    })),
    Promise.all(zestawyModeli.map((z) => (z.domyslny ? wczytajZestawTablic(z.modele, z.nazwa, { uwaga, postep }) : null)))
  ]);
  /**
   * Zestawy tn-1 wczytują się NA ŻĄDANIE (pierwszy wybór zestawu, `ustawZestaw`): wspólny materiał i układ atrybutów są te
   * same co brył zastępczych, rozgrzanych na starcie — nowe partie nie tworzą pipeline'u, kosztują tylko wczytanie i wysyłkę
   * geometrii. Zwraca mapę nazwa → budowla (`wczytajBudowleTn`).
   */
  async function wczytajZestawTn(z) {
    const brak = [], wyn = new Map();
    const spis = await spisBudowliTn();
    const lista = spis ? z.modele.filter((n) => spis.has(n)) : z.modele;
    if (spis && lista.length < z.modele.length) uwaga(`${z.nazwa}: ${z.modele.length - lista.length} z ${z.modele.length} wariantów katalogu poza spisem tn2/spis.json (odrzucone w eksporcie albo niewyeksportowane)`);
    await Promise.all(lista.map(async (n) => {
      try { wyn.set(n, await wczytajBudowleTn(n)); } catch (e) { brak.push(`${n} (${String(e?.message || e).slice(0, 60)})`); }
    }));
    if (brak.length) uwaga(`${z.nazwa}: ${brak.length} z ${lista.length} budowli ze spisu bez pliku — warianty bez nich: ${brak.slice(0, 6).join(', ')}${brak.length > 6 ? '…' : ''}`);
    return wyn;
  }
  // palety starego zestawu (każdy model swoimi tabelami; identyczne tabele — jedna paleta)
  const palety = [];
  const paletaDla = (raport, n) => {
    const k = kluczPalety(raport);
    let p = palety.indexOf(k);
    if (p < 0) {
      if (palety.length >= MAKS_PALET) { uwaga(`${n}: palet ponad ${MAKS_PALET} — paleta 0`); return 0; }
      p = palety.length; palety.push(k);
      wczytajTabele(mat.U, raport, p);
    }
    return p;
  };
  const partie = new Map();         // klocek → { pa, mesh, giecie, umowa, lista: Map(id → budynek), brudna }
  for (const n of nazwy) {
    const w = wczytane.get(n);
    if (!w) continue;
    const { geo, trojkaty } = scalGeometrie(w.gltf.scene);
    const lz = n.startsWith('lz-'), ccg = n.startsWith('ccg-');
    const giecie = lz;
    const material = lz || ccg ? materialCcg(mat.U, n, w.raport, w.tekstury, { partia: true, giecie, podnies, sila: SILA_NEONOW }) : mat.partia;
    const bm = { od: 0, n: 0, paleta: lz || ccg ? 0 : paletaDla(w.raport, n), odSwiata: new THREE.Matrix4() };
    const pa = utworzPartie(geo, CAP0, material, `budowa ${n}${giecie ? ' (gięta)' : ''}`, bm, giecie);
    grupa.add(pa.mesh);
    partie.set(n, { pa, geo, material, bm, giecie, nazwa: n, trojkaty, lista: new Map(), brudna: false });
  }
  for (const n of nazwy) if (!partie.has(n)) uwaga(`brak modelu ${n} — jego budynki się nie pokażą`);
  // — zestawy stref: partie gięte na JEDNYM materiale zestawu (tablice warstw; warstwa modelu w rekordzie, `P.warstwa`)
  const tabliceZestawow = [];
  /** Partie zestawu na tablicach (skorupy); zwraca wpis `tabliceZestawow` albo null. */
  function partieZestawuTablic(z, T) {
    if (!T) return null;
    const material = materialCcg(mat.U, z.nazwa, {}, T.tekstury, { partia: true, giecie: true, podnies, sila: SILA_NEONOW, tablice: { skale: T.skale } });
    const Z = { zestaw: z, T, material, B: null };
    tabliceZestawow.push(Z);
    for (const m of T.modele) {
      const { geo, trojkaty } = scalGeometrie(m.gltf.scene);
      const bm = { od: 0, n: 0, paleta: 0, odSwiata: new THREE.Matrix4() };
      const pa = utworzPartie(geo, CAP0, material, `budowa ${m.nazwa} (gięta, ${z.nazwa})`, bm, true);
      grupa.add(pa.mesh);
      partie.set(m.nazwa, { pa, geo, material, bm, giecie: true, nazwa: m.nazwa, trojkaty, lista: new Map(), brudna: false, warstwa: m.warstwa });
    }
    for (const n of z.modele) if (!partie.has(n)) uwaga(`brak modelu ${n} (${z.nazwa}) — elementy zostaną przy modelu katalogu`);
    return Z;
  }
  zestawyModeli.forEach((z, i) => { if (z.domyslny) partieZestawuTablic(z, tablice[i]); });
  // — zestawy tn-1: bryła daleka (`lod1`) jako partia elementu, model z bliska (`lod0`) jako jej poziom „z bliska”; jeden materiał
  // `tn1` — materiał tn-1 także bez zestawów i brył zastępczych (miasto złożone w stylu Terra Nova: budowle tylko z `dolozBudowleTn`)
  const materialTn1 = tn1 || zestawyTn.length || zastepcze.length ? materialTn(mat.U, { giecie: true }) : null;
  /**
   * DRUK BUDOWLI (stopniowy wzrost zabudowy strony budowy, `druk: true`): wariant materiału tn-1 (`materialTn(…, { druk })`
   * — osobny graf, dwustronny, maska linii druku) zakładany TYLKO partiom, w których stoi budynek w druku (`drukuj`); stan druku
   * w rekordzie: `iBmB.z` = t0, `iBmC.z` = numer druku (gotowy: 1 i 0 — jak dotąd), opis druku w tablicy `drukGlowica.tsl.js`. Partia rozgrzewki wariantu stoi od
   * startu (pass sceny i cienia), więc przełączenie materiału partii nie tworzy pipeline'u. Bez `druk` (miasto złożone) — nic.
   */
  const materialDruku = druk && materialTn1 ? materialTn(mat.U, { giecie: true, druk: true }) : null;
  /** Dom, który rysuje ciąg budowy (`ciagBudowy3D.js`): w partii go nie widać, a numer druku zostaje przy nim do końca. */
  let wCiagu = null;
  /** id budynku → { t0, nr, b, D } (druk w toku; brak — gotowy); `nr` — numer druku 1 … `DRUKOW` (`numeryDruku.js`). */
  const drukStan = new Map(), numery = utworzNumeryDruku(DRUKOW);
  // pod numerem czekania leży druk, który się nie zaczął: budynku nie widać
  if (materialDruku) ustawOpisDruku(numery.czeka, Object.assign(drukLinia(10), { t0: 1e9, tempo: 1 }));
  // stropy, ściany i schody budynków w druku: jeden rysunek, plik przekrojów wczytuje się obok (bez niego druk jest pusty w środku)
  const wnetrza = materialDruku ? utworzWnetrza({ U: mat.U }) : null;
  if (wnetrza) { grupa.add(wnetrza.siatka); wnetrza.wczytaj().catch((e) => uwaga(`wnętrza druku: ${e?.message || e}`)); }
  // obrysy warstw modeli dla głowicy (`scripts/budowa-obrysy-druku.mjs`); bez pliku głowica jedzie nad całym prostokątem budynku
  // AGENT: czeka na plik, bo tabela przejazdów liczy się raz na zadanie; druk zaczęty bez obrysu zostałby przy prostokącie
  let obrysy = null;
  const czytane = new Map();
  if (materialDruku) try { const r = await fetch(PLIK_OBRYSOW); if (!r.ok) throw new Error(`HTTP ${r.status}`); obrysy = (await r.json()).modele; } catch (e) { uwaga(`obrysy druku: ${e?.message || e}`); }
  /** Obrys modelu, którym stoi budynek `b` (`czytajObrys`); null — brak. */
  function obrysDruku(b) {
    const n = obrysy && partiaDla(b)?.nazwa;
    if (!n || !obrysy[n]) return null;
    let o = czytane.get(n);
    if (!o) czytane.set(n, o = czytajObrys(obrysy[n]));
    return o;
  }
  // PARA fabryk (umowa § 10a, rola 25): osobny materiał przezroczysty (zbudowany raz) — siatka pary partii dzieli z nią
  // bufor rekordów (`dodajPare`), partia rozgrzewki stoi od startu (bez egzemplarzy), więc fabryki nie dokładają pipeline'u
  // (tylko strona z zestawem przemysłu tn-1 — miasto złożone bez fabryk nie dostaje nowej siatki ani pipeline'u)
  const zFabrykami = Object.values(zestawy.przemyslowa || {}).some((z) => z.umowa === 'tn-1');
  const materialPary = materialTn1 && zFabrykami ? materialTnPara(mat.U, { giecie: true }) : null;
  if (materialPary) {
    const w = brylaParyTn();
    const bm = { od: 0, n: 0, paleta: 0, odSwiata: new THREE.Matrix4() };
    const pa = utworzPartieTn(w.geo, 2, materialPary, 'budowa tn-1: para (rozgrzewka)', bm, true);
    pa.mesh.castShadow = false; pa.mesh.receiveShadow = false;
    grupa.add(pa.mesh);
    partie.set('tn-para (rozgrzewka)', { pa, geo: w.geo, material: materialPary, bm, giecie: true, nazwa: 'tn-para (rozgrzewka)', trojkaty: w.trojkaty, lista: new Map(), brudna: false, utworz: utworzPartieTn, zastepcza: true });
  }
  // SZYBY Z WNĘTRZEM (`szkloMiasta.js`): osobny rysunek przezroczysty na rekordach i indeksie partii, rozgrzany jak para. Bez opcji
  // `szklo` (miasto złożone, ring) budowle rysują się dawnym szkłem i nic nie dochodzi.
  const materialSzyb = szklo && materialTn1 ? materialTn(mat.U, { giecie: true, druk: true, szyby: true }) : null;
  let noweSzklo = !!materialSzyb;
  ustawNoweOkna(noweSzklo);
  if (materialSzyb) {
    const w = brylaSzybyTn();
    const bm = { od: 0, n: 0, paleta: 0, odSwiata: new THREE.Matrix4() };
    const pa = utworzPartieTn(w.geo, 2, materialSzyb, 'budowa tn-1: szyby (rozgrzewka)', bm, true);
    pa.mesh.castShadow = false; pa.mesh.receiveShadow = false;
    grupa.add(pa.mesh);
    partie.set('tn-szyby (rozgrzewka)', { pa, geo: w.geo, material: materialSzyb, bm, giecie: true, nazwa: 'tn-szyby (rozgrzewka)', trojkaty: w.trojkaty, lista: new Map(), brudna: false, utworz: utworzPartieTn, zastepcza: true });
  }
  /** Siatka szyb przy partii `pa`: te same atrybuty i indeks, zakres szyb z końca indeksu. Szkło nie rzuca cienia, bo wnętrze ma być w słońcu. */
  function dodajSzyby(pa, geo, nazwa) {
    const zakres = geo.userData.szyby;
    if (!zakres || !materialSzyb) return;
    const ig = new THREE.InstancedBufferGeometry();
    for (const [k, a] of Object.entries(geo.attributes)) ig.setAttribute(k, a);
    ig.setIndex(geo.index);
    ig.setDrawRange(zakres.od, zakres.ile);
    const mesh = new THREE.Mesh(ig, materialSzyb);
    mesh.name = nazwa;
    mesh.frustumCulled = false;
    mesh.castShadow = false; mesh.receiveShadow = false;
    grupa.add(mesh);
    pa.szyby = { mesh, ig, bufor: null, od: zakres.od, trojkaty: zakres.ile / 3 };
    synchPara(pa);
  }
  /** Siatka pary przy partii `pa` (te same atrybuty instancji — wspólny bufor rekordów; licznik z partii w `synchPara`). */
  function dodajPare(pa, para, nazwa) {
    if (!para || !materialPary) return;
    const ig = new THREE.InstancedBufferGeometry();
    for (const [k, a] of Object.entries(para.geo.attributes)) ig.setAttribute(k, a);
    ig.setIndex(para.geo.index);
    const mesh = new THREE.Mesh(ig, materialPary);
    mesh.name = nazwa;
    mesh.frustumCulled = false;
    mesh.castShadow = false; mesh.receiveShadow = false;
    grupa.add(mesh);
    pa.para = { mesh, ig, bufor: null, trojkaty: para.trojkaty };
    synchPara(pa);
  }
  /** Siatka pary partii: rekordy z bieżącego bufora partii (po powiększeniu — nowy), licznik i widoczność jak partia. */
  function synchPara(pa) {
    if (pa.para) synchSiatke(pa, pa.para, true);
    if (!pa.szyby) return;
    synchSiatke(pa, pa.szyby, noweSzklo);
    // przy nowym szkle ściany kończą się przed szybami; po powiększeniu partii geometria jest nowa, więc zakres idzie za nią
    pa.ig.setDrawRange(0, noweSzklo ? pa.szyby.od : Infinity);
  }
  function synchSiatke(pa, S, widoczna) {
    if (S.bufor !== pa.bufor) {
      for (const k of ['iBmA', 'iBmB', 'iBmC']) { const a = pa.ig.getAttribute(k); if (a) S.ig.setAttribute(k, a); }
      S.bufor = pa.bufor;
    }
    S.ig.instanceCount = pa.ig.instanceCount;
    S.mesh.visible = pa.mesh.visible && widoczna;
  }
  /** Przełącznik „Szkło w mieście”: nowe (true) albo dawne. Na żywo, bez nowych pipeline'ów; strona odświeża potem mapę cienia. */
  function ustawSzklo(nowe) {
    noweSzklo = !!nowe && !!materialSzyb;
    ustawNoweOkna(noweSzklo);
    for (const P of partie.values()) { synchPara(P.pa); if (P.bliska) synchPara(P.bliska.pa); if (P.tuz) synchPara(P.tuz.pa); }
    return noweSzklo;
  }
  // — bryły zastępcze (elementy bez modelu: głębokie i szeregowce Terra Novy) — partia pod nazwą klocka, materiał tn-1
  for (const e of zastepcze) {
    if (partie.has(e.klocek)) continue;
    const w = brylaZastepczaTn(e);
    const bm = { od: 0, n: 0, paleta: 0, odSwiata: new THREE.Matrix4() };
    const pa = utworzPartieTn(w.geo, CAP0, materialTn1, `budowa ${e.klocek} (zastępcza)`, bm, true);
    grupa.add(pa.mesh);
    partie.set(e.klocek, { pa, geo: w.geo, material: materialTn1, bm, giecie: true, nazwa: e.klocek, trojkaty: w.trojkaty, lista: new Map(), brudna: false, utworz: utworzPartieTn, zastepcza: true,
      ...(e.fabryka ? { podnies: PODNIES_FABRYK } : {}) });
  }
  if (materialDruku && zastepcze.length) {
    const w = brylaZastepczaTn(zastepcze[0]);
    const bm = { od: 0, n: 0, paleta: 0, odSwiata: new THREE.Matrix4() };
    const pa = utworzPartieTn(w.geo, 2, materialDruku, 'budowa tn-1: druk (rozgrzewka)', bm, true);
    pa.mesh.userData.trzymaGraf = true;      // stały użytkownik grafu druku, także w cieniu (`pustePartie.js`)
    grupa.add(pa.mesh);
    partie.set('tn-druk (rozgrzewka)', { pa, geo: w.geo, material: materialDruku, bm, giecie: true, nazwa: 'tn-druk (rozgrzewka)', trojkaty: w.trojkaty, lista: new Map(), brudna: false, utworz: utworzPartieTn, zastepcza: true });
  }
  /** Partie zestawu tn-1 z wczytanych budowli (bryła daleka `lod1` — partia elementu, `lod0` — jej poziom „z bliska”). */
  function partieZestawuTn(mapa) {
    for (const [n, w] of mapa) {
      if (partie.has(n)) continue;
      const bm = { od: 0, n: 0, paleta: 0, odSwiata: new THREE.Matrix4() };
      const pa = utworzPartieTn(w.lod1.geo, CAP0, materialTn1, `budowa ${n} (tn-1, daleko)`, bm, true);
      grupa.add(pa.mesh);
      const P = { pa, geo: w.lod1.geo, material: materialTn1, bm, giecie: true, nazwa: n, trojkaty: w.lod1.trojkaty, lista: new Map(), brudna: false, utworz: utworzPartieTn,
        ...(FABRYKA_TN.test(n) ? { podnies: PODNIES_FABRYK } : {}) };
      const pb = utworzPartieTn(w.lod0.geo, CAP0, materialTn1, `budowa ${n} (tn-1, z bliska)`, bm, true);
      pb.mesh.visible = false;
      grupa.add(pb.mesh);
      // para fabryk (rola 25) — osobne siatki przy obu poziomach
      dodajPare(pa, w.lod1.para, `budowa ${n} (tn-1, daleko, para)`);
      dodajPare(pb, w.lod0.para, `budowa ${n} (tn-1, z bliska, para)`);
      dodajSzyby(pa, w.lod1.geo, `budowa ${n} (tn-1, daleko, szyby)`);
      dodajSzyby(pb, w.lod0.geo, `budowa ${n} (tn-1, z bliska, szyby)`);
      P.bliska = { pa: pb, geo: w.lod0.geo, material: materialTn1, nazwa: `${n} lod0`, trojkaty: w.lod0.trojkaty, raport: w.raport, utworz: utworzPartieTn };
      if (w.raport.blisko?.plik?.endsWith('.tnm')) P.tuzOpis = { raport: w.raport, ruchOd: w.ruchOd, stan: 'czeka', progi: progiTuz(w.raport.blisko), cien: w.raport.blisko.cien !== false };
      partie.set(n, P);
    }
    _wczytaneWarianty.clear();
    widocznosc();            // nowe siatki „z bliska” — widoczność z poziomu / trybu egzemplarzy
  }
  /** Poziom „tuż przy”: wczytuje się przy pierwszym zbliżeniu, po jednym modelu naraz; do tego czasu widać `lod0`. */
  let kolejkaTuz = Promise.resolve(), zegarTuz = 0;
  const mbTuz = () => { let q = 0; for (const P of partie.values()) if (P.tuz) q += P.tuz.mb; return q; };
  function zamowTuz(P) {
    const O = P.tuzOpis;
    O.stan = 'wczytuje';
    kolejkaTuz = kolejkaTuz.then(async () => {
      try {
        const w = await wczytajTuzTn(O.raport, O.ruchOd);
        await wyslijPorcjami(renderer, w.geo);
        const pa = utworzPartieTn(w.geo, 2, P.pa.mesh.material, `budowa ${P.nazwa} (tn-1, tuż przy)`, P.bm, true);
        pa.mesh.visible = LOD.aktywny;
        grupa.add(pa.mesh);
        dodajPare(pa, w.para, `budowa ${P.nazwa} (tn-1, tuż przy, para)`);
        dodajSzyby(pa, w.geo, `budowa ${P.nazwa} (tn-1, tuż przy, szyby)`);
        P.tuz = { pa, geo: w.geo, material: materialTn1, nazwa: `${P.nazwa} blisko`, trojkaty: w.trojkaty, mb: w.mb, kiedy: ++zegarTuz, utworz: utworzPartieTn, widac: new Set() };
        P.klucz = null; O.stan = 'jest';
        oddajTuz(P);
      } catch (e) { O.stan = 'brak'; uwaga(`poziom z bliska ${P.nazwa}: ${e?.message || e}`); }
    });
  }
  /** Ponad budżet: z karty schodzi model, którego najdawniej nie było widać z bliska. `nowy` dopiero wszedł, więc zostaje. */
  function oddajTuz(nowy) {
    let mb = mbTuz();
    for (const P of [...partie.values()].filter((q) => q.tuz && q !== nowy && !q.lod?.tuz?.kadr && !q.lod?.tuz?.cien).sort((x, y) => x.tuz.kiedy - y.tuz.kiedy)) {
      if (mb <= (poz.tuzMb ?? POZIOM_TUZ.mb)) return;
      const t = P.tuz;
      mb -= t.mb; zwolnionoTuz(t.mb);
      P.tuz = null; P.tuzOpis.stan = 'czeka'; P.klucz = null;
      // tu `dispose()` jest bezpieczny: wszystkie geometrie o tych atrybutach schodzą razem
      for (const q of [t.pa, t.pa.para, t.pa.szyby]) if (q) { q.mesh.removeFromParent(); q.mesh.geometry.dispose(); }
      t.geo.dispose();
    }
  }
  const zestawTnStan = new Map();          // nazwa zestawu → Promise wczytania
  /** Warianty miejsca w zestawie: lista z katalogu → tylko wczytane (pamięć na listę). */
  const _wczytaneWarianty = new Map();
  const warianty = (lista) => {
    let w = _wczytaneWarianty.get(lista);
    if (!w) { w = lista.filter((n) => partie.has(n)); _wczytaneWarianty.set(lista, w); }
    return w;
  };
  // — poziom „z bliska”: druga partia gięta na elemencie (te same rekordy, widoczność z poziomu)
  const poz = { tuz: true, blisko: false, tryb: 'nowe', pxNaM: 0, rozgrzewka: false, wymus: null };
  /**
   * Okno rekordów partii „z bliska”: środek (x, y), osie ekranu na gruncie — w górę (fx, fy), w prawo (fy, −fx) — i półboki
   * W (w prawo), H (w górę) [m]; `tw`, `th` — przesunięcie środka, przy którym okno liczy się od nowa; null — wszystkie rekordy.
   */
  let okno = null;
  const ZAPAS_OKNA = 120;      // [m]: pół elementu (do 56 m) + wysokość × tg 40° (kamienice do ~45 m) z zapasem
  await Promise.all([...Object.entries(bliska).map(async ([n, nb]) => {
    const P = partie.get(n);
    if (!P || !P.giecie) return;
    try {
      const w = await wczytajBliska(nb, opcjeBliska);
      const { geo, trojkaty } = scalGeometrie(w.gltf.scene);
      const material = materialCcg(mat.U, nb, w.raport, w.tekstury, { partia: true, giecie: true, podnies, sila: SILA_NEONOW });
      const pa = utworzPartie(geo, P.pa.cap, material, `budowa ${nb} (gięta, z bliska)`, P.bm, true);
      pa.mesh.visible = false;
      grupa.add(pa.mesh);
      P.bliska = { pa, geo, material, nazwa: nb, trojkaty, raport: w.raport };
    } catch (e) { uwaga(`model z bliska ${nb}: ${e?.message || e}`); }
  }), ...tabliceZestawow.map((Z) => bliskaZestawuTablic(Z))]);
  /**
   * Modele „z bliska” zestawu: tablice w KOLEJNOŚCI warstw skorup (rekord „z bliska” to kopia rekordu skorupy z tą samą
   * warstwą) — brak któregoś modelu wyłącza poziom „z bliska” całego zestawu.
   */
  async function bliskaZestawuTablic(Z) {
    const lista = Z.T.modele.map((m) => Z.zestaw.bliska[m.nazwa]);
    if (!lista.length || lista.some((x) => !x)) return;
    const B = await wczytajZestawTablic(lista, `${Z.zestaw.nazwa} (z bliska)`, { uwaga });
    if (!B || B.modele.length !== lista.length) { if (B) uwaga(`${Z.zestaw.nazwa}: brak części modeli z bliska — zestaw bez poziomu z bliska`); return; }
    const material = materialCcg(mat.U, `${Z.zestaw.nazwa} (z bliska)`, {}, B.tekstury, { partia: true, giecie: true, podnies, sila: SILA_NEONOW, tablice: { skale: B.skale } });
    Z.B = B;
    for (const m of B.modele) {
      const P = partie.get(Z.T.modele[m.warstwa].nazwa);
      const { geo, trojkaty } = scalGeometrie(m.gltf.scene);
      const pa = utworzPartie(geo, P.pa.cap, material, `budowa ${m.nazwa} (gięta, z bliska, ${Z.zestaw.nazwa})`, P.bm, true);
      pa.mesh.visible = false;
      grupa.add(pa.mesh);
      P.bliska = { pa, geo, material, nazwa: m.nazwa, trojkaty, raport: m.raport };
    }
  }
  const zestawTablicStan = new Map();      // nazwa zestawu → Promise wczytania (zestawy spoza domyślnych)
  /** Zestaw na tablicach przy pierwszym wyborze: skorupy, modele z bliska; zwraca nowe siatki (do rozgrzewki strony). */
  async function wczytajZestawTablicNaZadanie(z) {
    const przed = new Set(grupa.children);
    const T = await wczytajZestawTablic(z.modele, z.nazwa, { uwaga });
    const Z = partieZestawuTablic(z, T);
    if (Z) await bliskaZestawuTablic(Z);
    _wczytaneWarianty.clear();
    widocznosc();
    return grupa.children.filter((m) => !przed.has(m));
  }
  /**
   * Widoczność poziomów: skorupa albo model „z bliska” (tryb „dawne” — zawsze skorupa); rozgrzewka — oba. Poziomy na
   * egzemplarz (`LOD.aktywny`): obie siatki widoczne, egzemplarze rozdzielone między nie rekordami (`rozloz`).
   */
  function widocznosc() {
    const b = poz.wymus ? poz.wymus === 'bliska' : poz.blisko && poz.tryb === 'nowe';
    for (const P of partie.values()) {
      if (!P.bliska) continue;
      P.pa.mesh.visible = poz.rozgrzewka || LOD.aktywny || !b;
      P.bliska.pa.mesh.visible = poz.rozgrzewka || LOD.aktywny || b;
      synchPara(P.pa); synchPara(P.bliska.pa);
      if (P.tuz) { P.tuz.pa.mesh.visible = LOD.aktywny; synchPara(P.tuz.pa); }
    }
  }

  /** Pojemność partii ≥ n: większa geometria o tym samym układzie (nowa partia, jej geometria do istniejącej siatki). */
  function pojemnosc(pa, n, geo, material, utworz, bm) {
    if (n <= pa.cap) return;
    let cap = pa.cap;
    while (cap < n) cap *= 2;
    const nowa = (utworz || utworzPartie)(geo, cap, material, pa.mesh.name, bm, true);
    // AGENT: bez `dispose()` starej geometrii — w three r183 (`Geometries.initGeometry` → onDispose) zwolnienie geometrii
    // niszczy na karcie WSZYSTKIE jej atrybuty i indeks, także wspólne z nową geometrią (pozycje, normalne, indeks modelu):
    // partia powiększona po pierwszym rysunku dawała „Buffer used in submit while destroyed” i stały obraz (miasto złożone
    // w stylu Terra Nova, 2026-12-09). Stary bufor rekordów zostaje na karcie (pojemność rośnie ×2 — razem < 2 × końcowa).
    pa.mesh.geometry = nowa.ig;
    pa.ig = nowa.ig; pa.dane = nowa.dane; pa.bufor = nowa.bufor; pa.cap = nowa.cap;
  }
  /** Koniec zapisu `k` rekordów partii: licznik instancji i wysyłka zakresu. */
  function wyslij(pa, k) {
    pa.n = k; pa.wersja = (pa.wersja || 0) + 1;
    pa.ig.instanceCount = k;
    pa.bufor.clearUpdateRanges();
    if (k) pa.bufor.addUpdateRange(0, k * pa.rek);
    pa.bufor.needsUpdate = true;
    synchPara(pa);
  }

  const stanBudowli = new Map();        // id budowli → { pole, otwarcie } (`ustawStan`)
  const zegary = new Map();             // id budowli → zegar jej części (`ustawZegary`)
  const pozary = new Map();             // id budynku → [stan, druk] osmalenia (`ustawPozar`)
  // OKNA WEDŁUG MIESZKAŃCÓW (`oknaDomu.js`): id budynku → { udzial 0–1, nr próby prądu albo 0, postep, kiedy [ms] }
  const okna = new Map(), wolneProby = Array.from({ length: PROB }, (_, k) => PROB - k);
  /** Udział zajętych mieszkań budynku, a undefined — nikt go nie podał. */
  const udzialOkien = (id) => { const k = okna.get(id); return k ? k.udzial ?? 0 : undefined; };
  /** Numery lokali modelu partii (te same w bryle dalekiej i bliskiej). */
  function lokaleModelu(P) {
    if (P.lokale) return P.lokale;
    const r = P.geo.getAttribute('_rola'), s = new Set();
    for (let k = 0; k < r.count; k++) { const id = Math.round(r.getY(k)); if (id > 0 && Math.round(r.getX(k)) % 32 === ROLA_OKNA) s.add(id); }
    return P.lokale = Uint32Array.from(s);
  }
  /** Rekordy wszystkich budynków partii do ŹRÓDŁA (`P.zrodlo`), potem rozkład na siatki poziomów (`rozloz`). */
  function zapisz(P) {
    const pa = P.pa, rek = pa.rek;
    const n = P.lista.size;
    if (!P.zrodlo || P.zrodlo.length < n * rek) P.zrodlo = new Float32Array(Math.max(pa.cap, n) * rek);
    const d = P.zrodlo;
    P.ids = P.ids && P.ids.length >= n ? P.ids : new Array(Math.max(pa.cap, n));
    let k = 0, nDruk = 0;
    const tn = P.material === materialTn1 && rek > REKORD;
    for (const b of P.lista.values()) {
      const o = k * rek;
      d[o] = b.x; d[o + 1] = b.y; d[o + 2] = Math.cos(b.obrot); d[o + 3] = Math.sin(b.obrot);
      // iBmB.w — podniesienie egzemplarza [m] (materiał tn-1: fabryki nad płytą strefy; reszta 0 — jak dotąd)
      d[o + 4] = ziarnoId(b.id); d[o + 5] = b.stan || 0; d[o + 6] = 1; d[o + 7] = (P.podnies || 0) + podloga(b);
      // iBmC = (κ, yF, warstwa modelu w tablicach zestawu, flagi: bit 0 — rysunek, bit 1 — cień; czyta je materiał tn-1)
      if (rek > REKORD) { d[o + 8] = b.luk ? b.luk.kappa : 0; d[o + 9] = b.luk ? b.luk.yF : 0; d[o + 10] = P.warstwa ?? 0; d[o + 11] = 3; }
      // druk w toku (tylko partie materiału tn-1): iBmB.z = t0, iBmC.z = numer druku
      const dr = tn && drukStan.size ? drukStan.get(b.id) : undefined;
      if (tn && materialDruku && b.id === wCiagu) { d[o + 6] = 1e9; d[o + 10] = numery.czeka; nDruk++; } else if (dr) { d[o + 6] = dr.t0; d[o + 10] = dr.nr; nDruk++; }
      // stan budowli osobnej (stadion): scena i frekwencja w polu gięcia, otwarcie dachu w polu druku
      const sb = tn && stanBudowli.size ? stanBudowli.get(b.id) : undefined;
      if (sb) { d[o + 9] = sb.pole; if (!dr) d[o + 6] = sb.otwarcie; } else if (tn && !dr && zegary.size && zegary.has(b.id)) d[o + 6] = zegary.get(b.id);
      // pożar: ognisko i zasięg ognia albo osmalony szkielet (`ogienNaScianie.tsl.js`)
      const og = tn && !dr && pozary.size ? pozary.get(b.id) : undefined;
      if (og) { d[o + 5] = og[0]; d[o + 10] = og[1]; }
      // mieszkańcy i próba prądu: kod nad flagami rysunku i cienia
      const ok = tn && okna.size ? okna.get(b.id) : undefined;
      if (ok) d[o + 11] += 4 * kodOkien(progZajetych(lokaleModelu(P), d[o + 4], ok.udzial ?? 0), ok.nr);
      P.ids[k] = b.id;
      k++;
    }
    if (materialDruku && P.material === materialTn1) {
      const m = nDruk ? materialDruku : materialTn1;
      P.nDruk = nDruk;
      P.pa.mesh.material = m;
      if (P.bliska) P.bliska.pa.mesh.material = m;
      if (P.tuz) P.tuz.pa.mesh.material = m;
    }
    P.nZr = n;
    P.brudna = false;
    P.klucz = null;            // rozkład na egzemplarze liczy się od nowa
    poZapisie?.(P, drukStan, ziarnoId, udzialOkien);      // światło miasta: kto przybył, zniknął albo skończył się drukować
    rozloz(P);
  }

  /** Dawny tryb: wszystkie rekordy w partii skorupy, w partii „z bliska” — rekordy z OKNA (pojemność jak skorupa). */
  function rozlozDawne(P) {
    const pa = P.pa, rek = pa.rek, n = P.nZr || 0;
    pojemnosc(pa, n, P.geo, P.material, P.utworz, P.bm);
    pa.dane.set(P.zrodlo.subarray(0, n * rek));
    wyslij(pa, n);
    if (P.bliska) zapiszBliska(P);
  }

  /** Rekordy z okna w partii „z bliska” (dawny tryb; pojemność jak partia skorupy). */
  function zapiszBliska(P) {
    const pa = P.pa, B = P.bliska, pb = B.pa, rek = pa.rek, n = P.nZr || 0;
    pojemnosc(pb, Math.max(pa.cap, n), B.geo, B.material, B.utworz, P.bm);
    let k = 0;
    const d = P.zrodlo;
    if (!okno) { pb.dane.set(d.subarray(0, n * rek)); k = n; }
    else {
      const { x, y, fx, fy, W, H } = okno, e = pb.dane;
      for (let i = 0; i < n; i++) {
        const o = i * rek, dx = d[o] - x, dy = d[o + 1] - y;
        if (Math.abs(dx * fy - dy * fx) > W || Math.abs(dx * fx + dy * fy) > H) continue;
        e.set(d.subarray(o, o + rek), k * rek); k++;
      }
    }
    wyslij(pb, k);
  }

  // — POZIOMY SZCZEGÓŁU NA EGZEMPLARZ (2026-12-08, pod swobodną kamerę 3D): budynek wybiera model z bliska albo bryłę
  // daleką z SWOJEGO rozmiaru na ekranie (px urządzenia na metr w jego odległości — w kamerze gry ten sam dla wszystkich,
  // jak dawny próg), egzemplarze poza kadrem (sfera budynku poza bryłą widzenia) nie idą do passa sceny, a do cienia —
  // tylko te w kuli cienia strony (z zapasem na długość cienia). W kamerze 3D bryła daleka rzuca cień także za bliskie
  // budynki, poza najbliższymi (`LOD_CIEN`); w kamerze gry — jak dotąd (model z bliska rzuca swój cień). Materiał tn-1
  // czyta flagi rekordu (rysunek / cień), więc jeden rekord niesie budynek tylko do cienia; partie innych materiałów
  // (kamienice, wypiekany zestaw) nie mają flag — dostają rekordy z sumy kadru i cienia, a cień z poziomu kadru.
  const LOD = { aktywny: false, kam: null, persp: false, wysPx: 0, tanPol: 1, near: 1, pxNaM: 0, cien: null, frustum: new THREE.Frustum(), m: new THREE.Matrix4(), sfera: new THREE.Sphere(), zmianyCienia: 0 };
  /** Bryła cienia z bliska w kamerze 3D: model z bliska rzuca cień, gdy budynek ma ≥ prog × tyle px/m (inaczej bryła daleka). */
  const LOD_CIEN = 2;
  /** Zasięg partii: promień rzutu od początku modelu [m], głębokość (dla rozciągnięcia tyłu na łuku) i wysokość. */
  function zasieg(P) {
    if (P.zas) return P.zas;
    let x = 1, y = 1, h = 1;
    for (const g of [P.geo, P.bliska && P.bliska.geo]) {
      if (!g) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox;
      x = Math.max(x, Math.abs(b.min.x), Math.abs(b.max.x)); y = Math.max(y, Math.abs(b.min.y), Math.abs(b.max.y)); h = Math.max(h, b.max.z);
    }
    P.zas = { x, y, h };
    return P.zas;
  }
  const _kl = { a: new Uint8Array(256) };
  /**
   * Rozkład rekordów źródła na siatki poziomów w trybie egzemplarzy (dawny tryb — `rozlozDawne`). Klasa rekordu (bity: 1 —
   * daleki w kadrze, 2 — daleki w cieniu, 4 — bliski w kadrze, 8 — bliski w cieniu); partia zapisuje się tylko, gdy klasy się
   * zmieniły (klucz). Zwraca, czy zmienił się zbiór rzucających cień.
   */
  function rozloz(P) {
    if (!LOD.aktywny) { rozlozDawne(P); return true; }
    const n = P.nZr || 0, rek = P.pa.rek, d = P.zrodlo, B = P.bliska;
    const flagi = P.material === materialTn1 && rek > REKORD;
    if (_kl.a.length < n) _kl.a = new Uint8Array(n * 2);
    const kl = _kl.a;
    const Z = zasieg(P), m = LOD.kam ? LOD.kam.matrixWorldInverse.elements : null;
    const wym = poz.wymus, dawne = poz.tryb === 'dawne';
    if (!P.bliskie) P.bliskie = new Set();
    let hasz = 2166136261, cienH = 2166136261;
    for (let i = 0; i < n; i++) {
      const o = i * rek, x = d[o], y = d[o + 1], kap = rek > REKORD ? Math.abs(d[o + 8]) : 0;
      // promień rzutu z zapasem na gięcie (rozciągnięcie tyłu na łuku wklęsłym) i sfera budynku
      const rr = Math.sqrt((Z.x * (1 + kap * 2 * Z.y)) ** 2 + Z.y * Z.y) + 2;
      const z0 = podnies ? d[o + 7] : 0;
      LOD.sfera.center.set(x, y, z0 + Z.h * 0.5); LOD.sfera.radius = Math.sqrt(rr * rr + Z.h * Z.h * 0.25);
      const wKadrze = LOD.frustum.intersectsSphere(LOD.sfera);
      let wCieniu = true;
      if (LOD.cien) {
        const C = LOD.cien, dx = x - C.x, dy = y - C.y, zr = C.R + rr + 2.5 * Z.h;
        wCieniu = dx * dx + dy * dy <= zr * zr;
        // opcjonalny PROSTOKĄT cienia (miasto złożone, kadr 32:9): osie ekranu (fx, fy) w górę, półboki pw (w prawo), ph
        // (w górę) [m] — ten sam zapas co koło (rzut + 2,5 × wysokość); bez pól — samo koło (strona budowy jak dotąd)
        if (wCieniu && C.pw > 0) { const m = rr + 2.5 * Z.h; wCieniu = Math.abs(dx * C.fy - dy * C.fx) <= C.pw + m && Math.abs(dx * C.fx + dy * C.fy) <= C.ph + m; }
      }
      let c = 0;
      if (wKadrze || wCieniu) {
        let blisko = false, bliskoCien = false, pxTu = 0;
        if (B) {
          let px = LOD.pxNaM;
          if (LOD.persp && m) {
            const zv = -(m[2] * x + m[6] * y + m[10] * (z0 + Z.h * 0.5) + m[14]);
            px = LOD.wysPx / (2 * Math.max(LOD.near, zv - rr * 0.5) * LOD.tanPol);
          }
          pxTu = px;
          const id = P.ids[i], przed = P.bliskie.has(id);
          // poza kadrem zawsze bryła daleka (tylko cień); stan histerezy zostaje, jaki był
          blisko = wKadrze && (wym ? wym === 'bliska' : !dawne && poziomBliska(px, przed));
          if (wKadrze && blisko !== przed) { if (blisko) P.bliskie.add(id); else P.bliskie.delete(id); }
          bliskoCien = blisko && (!flagi || !LOD.persp || wym === 'bliska' || px >= POZIOM_BLISKA.prog * LOD_CIEN);
        }
        // „tuż przy” zastępuje `lod0` w obrazie i w cieniu najbliższych budowli
        let tuz = false;
        if (blisko && P.tuzOpis && poz.tuz && !wym) {
          if (P.tuz) {
            const id = P.ids[i], przed = P.tuz.widac.has(id);
            tuz = poziomBliska(pxTu, przed, P.tuzOpis.progi);
            if (tuz !== przed) { if (tuz) P.tuz.widac.add(id); else P.tuz.widac.delete(id); }
          } else if (P.tuzOpis.stan === 'czeka' && pxTu >= (mbTuz() > (poz.tuzMb ?? POZIOM_TUZ.mb) * 0.9 ? P.tuzOpis.progi.prog : P.tuzOpis.progi.wczytaj)) zamowTuz(P);      // przy pełnej karcie nie ładuje na zapas
        }
        if (tuz) { c |= 16; if (wCieniu) c |= P.tuzOpis.cien ? 32 : (bliskoCien ? 8 : 2); }
        else if (blisko) { if (wKadrze) c |= 4; if (wCieniu) c |= bliskoCien ? 8 : 2; }
        else { if (wKadrze) c |= 1; if (wCieniu) c |= 2; }
      }
      kl[i] = c;
      hasz = Math.imul(hasz ^ (c + 64 * (i & 1023)), 16777619);
      if (c & 42) cienH = Math.imul(cienH ^ ((c & 42) + 64 * (i & 1023)), 16777619);
    }
    const klucz = `${n}|${hasz}`;
    if (klucz === P.klucz) return false;
    P.klucz = klucz;
    const zmianaCienia = cienH !== P.cienH;
    P.cienH = cienH;
    // siatka daleka: klasy 1 | 2; bliska: 4 | 8 (bez flag — cień z poziomu kadru: rekord rysuje się i w kadrze, i w cieniu)
    const pisz = (pa, geo, material, utworz, maska, bitKadr, bitCien) => {
      pojemnosc(pa, n, geo, material, utworz, P.bm);
      const e = pa.dane;
      let k = 0, nk = 0, nc = 0;
      for (let i = 0; i < n; i++) {
        const c = kl[i] & maska;
        if (!c) continue;
        const o = k * rek;
        e.set(d.subarray(i * rek, i * rek + rek), o);
        const fk = c & bitKadr ? 1 : 0, fc = c & bitCien ? 2 : 0;
        if (flagi) e[o + 11] += fk + fc - 3;      // w źródle są obie flagi, a nad nimi kod okien
        nk += fk; nc += fc ? 1 : 0; k++;
      }
      wyslij(pa, k);
      return { kadr: nk, cien: nc };
    };
    P.lod = { daleko: pisz(P.pa, P.geo, P.material, P.utworz, 3, 1, 2), blisko: B ? pisz(B.pa, B.geo, B.material, B.utworz, 12, 4, 8) : { kadr: 0, cien: 0 }, tuz: P.tuz ? pisz(P.tuz.pa, P.tuz.geo, P.tuz.material, P.tuz.utworz, 48, 16, 32) : null };
    if (P.lod.tuz?.kadr) P.tuz.kiedy = ++zegarTuz;
    if (zmianaCienia) LOD.zmianyCienia++;
    return zmianaCienia;
  }

  /** Budynek → partia: element podmieniony przez wybrany zestaw typu jego strefy albo klocek katalogu. */
  const gdzie = new Map();          // id budynku → nazwa partii, w której stoi
  const typy = new Map();           // id budynku → typ strefy (z chwili dodania)
  function modelDla(b, typ) {
    if (b.model && partie.has(b.model)) return b.model;          // pomiar / próba: model wprost
    const z = typ && wybor[typ] ? zestawy[typ][wybor[typ]] : null;
    const m = z && z.elementy ? z.elementy[b.klocek] : null;
    if (Array.isArray(m)) {
      // wariant wskazany przez zabudowę (przemysł Terra Novy: sąsiednie działki bez powtórzeń pliku) — gdy wczytany
      if (Number.isInteger(b.wariant) && m[b.wariant] && partie.has(m[b.wariant])) return m[b.wariant];
      // warianty miejsca: wybór z id budynku, sąsiedzi w strefie różni (`wariantBudynku`); bez wczytanych wariantów —
      // bryła zastępcza zestawu (np. blok handlowy na miejscu `lz-pz`), inaczej klocek
      const w = warianty(m);
      if (w.length) return w[wariantBudynku(b.id, w.length)];
      const zs = z.zastepcze && z.zastepcze[b.klocek];
      return zs && partie.has(zs) ? zs : b.klocek;
    }
    return m && partie.has(m) ? m : b.klocek;
  }
  /** Dokłada `dodane` i zdejmuje `usuniete` (listy budynków stanu); przepisuje tylko dotknięte partie. */
  function zmien(dodane = [], usuniete = []) {
    const t0 = performance.now();
    for (const b of usuniete) {
      if (drukStan.has(b.id)) drukuj(b, null);           // zburzony w trakcie druku oddaje numer
      zwolnijProbe(okna.get(b.id));
      const P = partie.get(gdzie.get(b.id) ?? b.klocek);
      if (P && P.lista.delete(b.id)) P.brudna = true;
      gdzie.delete(b.id); typy.delete(b.id);
    }
    for (const b of dodane) {
      const typ = typStrefy ? typStrefy(b) : null;
      const m = modelDla(b, typ), P = partie.get(m);
      if (!P) continue;
      P.lista.set(b.id, b); P.brudna = true; gdzie.set(b.id, m);
      if (typ) typy.set(b.id, typ);
    }
    if (okna.size) for (const b of usuniete) if (!gdzie.has(b.id)) okna.delete(b.id);
    let n = 0;
    for (const P of partie.values()) if (P.brudna) { zapisz(P); n++; }
    return { partie: n, ms: +(performance.now() - t0).toFixed(2) };
  }
  /**
   * Zestaw obrazu typu strefy (`ZESTAWY_STREF`): budynki stref tego typu przechodzą do partii modeli zestawu (albo wracają
   * do klocków katalogu). Partie są rozgrzane od startu — przełączenie to przepisanie rekordów dotkniętych partii.
   * `aktualne()` — po wczytaniu (await) pyta, czy ten wybór jest wciąż ostatni: domyślny zestaw wczytuje się w tle po
   * starcie, a wybór zrobiony w tym czasie (przycisk, harness) był potem nadpisywany; nieaktualny → `porzucone: true`, bez zmian.
   */
  async function ustawZestaw(typ, nazwa, aktualne = () => true) {
    if (!zestawy[typ] || !zestawy[typ][nazwa]) return { zestaw: wybor[typ] ?? null, przeniesione: 0, partie: 0, ms: 0 };
    // zestaw tn-1 — wczytanie budowli przy pierwszym wyborze (partie bez nowego pipeline'u)
    let wczytanieMs = 0;
    const zt = zestawyTn.find((z) => z.nazwa === `zestaw ${typ}/${nazwa}`);
    if (zt) {
      const tw = performance.now();
      if (!zestawTnStan.has(zt.nazwa)) zestawTnStan.set(zt.nazwa, wczytajZestawTn(zt).then((mapa) => { partieZestawuTn(mapa); return mapa.size; }));
      zt.wczytane = await zestawTnStan.get(zt.nazwa);
      wczytanieMs = performance.now() - tw;
    }
    // zestaw na tablicach tekstur spoza domyślnych — wczytanie przy pierwszym wyborze; nowe siatki do rozgrzewki strony
    let rozgrzej = [];
    const zm = zestawyModeli.find((z) => z.nazwa === `zestaw ${typ}/${nazwa}`);
    if (zm && !zm.domyslny) {
      const tw = performance.now();
      const nowy = !zestawTablicStan.has(zm.nazwa);
      if (nowy) { zestawTablicStan.set(zm.nazwa, wczytajZestawTablicNaZadanie(zm)); zm.nierozgrzany = true; }
      const siatki = await zestawTablicStan.get(zm.nazwa);
      // rozgrzewka strony (kurtyna) przy pierwszym ZASTOSOWANIU zestawu — także gdy pierwsze wczytanie zostało porzucone
      if (zm.nierozgrzany) rozgrzej = siatki;
      wczytanieMs = performance.now() - tw;
    }
    if (!aktualne()) return { zestaw: wybor[typ] ?? null, porzucone: true, przeniesione: 0, partie: 0, ms: 0, wczytanieMs: +wczytanieMs.toFixed(0), rozgrzej: [] };
    if (zm) zm.nierozgrzany = false;
    const t0 = performance.now();
    wybor[typ] = nazwa;
    let przen = 0;
    for (const [id, t] of typy) {
      if (t !== typ) continue;
      const stara = gdzie.get(id), P0 = partie.get(stara), b = P0 && P0.lista.get(id);
      if (!b) continue;
      const m = modelDla(b, typ);
      if (m === stara) continue;
      const P1 = partie.get(m);
      P0.lista.delete(id); P0.brudna = true; P1.lista.set(id, b); P1.brudna = true; gdzie.set(id, m); przen++;
    }
    let n = 0;
    for (const P of partie.values()) if (P.brudna) { zapisz(P); n++; }
    return { zestaw: nazwa, przeniesione: przen, partie: n, ms: +(performance.now() - t0).toFixed(2), wczytanieMs: +wczytanieMs.toFixed(0), rozgrzej };
  }

  /**
   * Rozgrzewka: każda partia z licznikiem ≥ 2 (pipeline z instancjami — pass sceny i cienia), oba poziomy elementów
   * z modelem „z bliska” widoczne; zwraca przywrócenie (rekordy i widoczność z poziomu).
   */
  function wymusInstancje() {
    const przywroc = [];
    if (wnetrza) przywroc.push(wnetrza.wymusInstancje());
    const wymus = (pa) => {
      const ig = pa.ig, c = ig.instanceCount;
      // rekordy zastępcze poza widokiem kamery nie są potrzebne: kompilacja nie rysuje; klatki pod kurtyną — daleko
      if (c < 2) {
        const d = pa.dane, rek = pa.rek;
        for (let k = c; k < 2; k++) { const o = k * rek; d[o] = 1e5 + k * 500; d[o + 1] = 1e5; d[o + 2] = 1; d[o + 3] = 0; }
        pa.bufor.needsUpdate = true;
      }
      ig.instanceCount = Math.max(2, c);
      synchPara(pa);
    };
    for (const P of partie.values()) {
      wymus(P.pa);
      if (P.bliska) wymus(P.bliska.pa);
      przywroc.push(() => { zapisz(P); });
    }
    poz.rozgrzewka = true;
    widocznosc();
    return () => { for (const f of przywroc) f(); poz.rozgrzewka = false; widocznosc(); };
  }

  /**
   * Poziom szczegółu z zoomu [px urządzenia na metr] (histereza `POZIOM_BLISKA`) i okno partii „z bliska” wokół kadru:
   * `kadr` = { x, y — punkt gruntu na środku ekranu, kurs — kierunek świata u góry ekranu [rad], pw, ph — półboki kadru na
   * gruncie w prawo i w górę ekranu [m] }. Okno liczy się od nowa, gdy środek odjedzie o ponad 30% (półboku z zapasem),
   * zmieni się kurs albo kadr urośnie lub zmaleje ponad dwa razy; zwraca, czy zmienił się poziom.
   */
  function ustawZoom(pxNaM, kadr = null, widokKam = null) {
    poz.pxNaM = pxNaM;
    if (widokKam && widokKam.kam) return ustawEgzemplarze(pxNaM, widokKam);
    if (LOD.aktywny) { LOD.aktywny = false; for (const P of partie.values()) { P.klucz = null; rozlozDawne(P); } widocznosc(); }
    if (kadr && Number.isFinite(kadr.x + kadr.y + kadr.kurs + kadr.pw + kadr.ph)) {
      const a = kadr.pw + ZAPAS_OKNA, b = kadr.ph + ZAPAS_OKNA, fx = Math.cos(kadr.kurs), fy = Math.sin(kadr.kurs);
      let nowe = !okno || Math.abs(fx - okno.fx) + Math.abs(fy - okno.fy) > 1e-3 || a * 1.3 > okno.W || b * 1.3 > okno.H || a * 2.6 < okno.W;
      if (!nowe) {
        const dx = kadr.x - okno.x, dy = kadr.y - okno.y;
        nowe = Math.abs(dx * fy - dy * fx) > okno.tw || Math.abs(dx * fx + dy * fy) > okno.th;
      }
      if (nowe) {
        okno = { x: kadr.x, y: kadr.y, fx, fy, W: a * 1.3, H: b * 1.3, tw: a * 0.3, th: b * 0.3 };
        for (const P of partie.values()) if (P.bliska) zapiszBliska(P);
        poz.przepisaniaOkna = (poz.przepisaniaOkna || 0) + 1;
      }
    }
    const b = poziomBliska(pxNaM, poz.blisko);
    if (b === poz.blisko) return false;
    poz.blisko = b;
    widocznosc();
    return true;
  }
  /**
   * Poziomy na egzemplarz (`widokKam` = { kam — kamera passa sceny (perspektywa albo ortho, macierze aktualne), wysPx —
   * wysokość kadru [px urządzenia], cien — { x, y, R } kula cienia strony albo null }): bryła widzenia z kamery, skala
   * budynku z jego głębi w widoku (ortho — `pxNaM` dla wszystkich), rozkład rekordów partii. Zwraca, czy zmienił się
   * zbiór rzucających cień (strona odświeża mapę cienia).
   */
  function ustawEgzemplarze(pxNaM, { kam, wysPx, cien = null }) {
    const wlacz = !LOD.aktywny;
    LOD.aktywny = true;
    LOD.kam = kam; LOD.persp = !!kam.isPerspectiveCamera; LOD.wysPx = wysPx; LOD.pxNaM = pxNaM;
    LOD.tanPol = LOD.persp ? Math.tan((kam.fov * Math.PI) / 360) : 1; LOD.near = kam.near || 1;
    LOD.cien = cien && Number.isFinite(cien.x + cien.y + cien.R) ? cien : null;
    LOD.m.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse);
    LOD.frustum.setFromProjectionMatrix(LOD.m, kam.coordinateSystem);
    const b = poziomBliska(pxNaM, poz.blisko);
    poz.blisko = b;
    let cienZm = wlacz;
    for (const P of partie.values()) { if (wlacz) P.klucz = null; if (rozloz(P)) cienZm = true; }
    if (wlacz) widocznosc();
    return cienZm;
  }
  /** Pomiar (zrzuty A/B przy dowolnym zoomie): 'bliska' / 'skorupa' — poziom wymuszony, null — z zoomu i trybu. */
  function wymusPoziomBliska(v) { poz.wymus = v === 'bliska' || v === 'skorupa' ? v : null; przelicz(); return poz.wymus; }
  /** Pomiar i ocena: poziom „tuż przy” włączony albo nie, `mb` — inny budżet pamięci niż z tabeli, `dom` — próg i cień modeli z własnym progiem. */
  function ustawTuz(v, mb = null, dom = null) { poz.tuz = !!v; if (mb) poz.tuzMb = mb; if (dom) for (const P of partie.values()) if (P.tuzOpis?.raport.blisko.prog) { P.tuzOpis.progi = progiTuz(dom); P.tuzOpis.cien = dom.cien !== false; } przelicz(); return { wlaczony: poz.tuz, mb: +mbTuz().toFixed(1), modele: [...partie.values()].filter((P) => P.tuz).map((P) => P.nazwa) }; }
  /** Tryb przycisku „Budynki z bliska”: 'nowe' (model z bliska od progu) albo 'dawne' (zawsze skorupa). */
  function ustawTrybBliska(tryb) {
    poz.tryb = tryb === 'dawne' ? 'dawne' : 'nowe';
    przelicz();
    return poz.tryb;
  }
  /** Po zmianie trybu / wymuszenia: dawny tryb — widoczność siatek, egzemplarze — rozkład od nowa. */
  function przelicz() {
    if (LOD.aktywny) for (const P of partie.values()) { P.klucz = null; rozloz(P); }
    widocznosc();
  }

  function stats() {
    let instancje = 0, trojkaty = 0, rysunki = 0, nb = 0, tb = 0;
    // tryb egzemplarzy: trójkąty w kadrze i w cieniu, egzemplarze poziomów
    const eg = { kadrBlisko: 0, kadrDaleko: 0, cienBlisko: 0, cienDaleko: 0, trojkatyCienia: 0, poKadrze: 0, trojkatyPary: 0, rysunkiPary: 0 };
    for (const P of partie.values()) {
      instancje += P.nZr || 0;
      if (LOD.aktywny && P.lod) {
        const L = P.lod, B = P.bliska;
        trojkaty += L.daleko.kadr * P.trojkaty + (B ? L.blisko.kadr * B.trojkaty : 0);
        eg.trojkatyCienia += L.daleko.cien * P.trojkaty + (B ? L.blisko.cien * B.trojkaty : 0);
        eg.kadrDaleko += L.daleko.kadr; eg.kadrBlisko += L.blisko.kadr; eg.cienDaleko += L.daleko.cien; eg.cienBlisko += L.blisko.cien;
        eg.poKadrze += (P.nZr || 0) - L.daleko.kadr - L.blisko.kadr;
        // para fabryk (osobne siatki przezroczyste): trójkąty egzemplarzy w kadrze
        eg.trojkatyPary += (P.pa.para ? L.daleko.kadr * P.pa.para.trojkaty : 0) + (B && B.pa.para ? L.blisko.kadr * B.pa.para.trojkaty : 0);
        if (P.pa.para && L.daleko.kadr) eg.rysunkiPary++;
        if (B && B.pa.para && L.blisko.kadr) eg.rysunkiPary++;
        if (P.pa.n) rysunki++;
        if (B) { nb += B.pa.n; tb += L.blisko.kadr * B.trojkaty; if (B.pa.n) rysunki++; }
        continue;
      }
      const zBliska = !!(P.bliska && P.bliska.pa.mesh.visible && !P.pa.mesh.visible);
      trojkaty += zBliska ? P.bliska.pa.n * P.bliska.trojkaty : P.pa.n * P.trojkaty;
      if (P.pa.n) rysunki++;
      if (P.bliska) { nb += P.bliska.pa.n; if (zBliska) tb += P.bliska.pa.n * P.bliska.trojkaty; }
    }
    const modeleBliska = [...partie.values()].filter((P) => P.bliska).map((P) => ({ klocek: P.nazwa, model: P.bliska.nazwa, trojkaty: P.bliska.trojkaty, skorupa: P.trojkaty }));
    const wZestawach = {};
    for (const [t, zt] of Object.entries(zestawy)) {
      const modele = new Set(Object.values(zt).flatMap((z) => Object.values(z.elementy || {}).flat()));
      let n = 0;
      for (const m of modele) n += partie.get(m)?.pa.n || 0;
      wZestawach[t] = { zestaw: wybor[t], budynkiWModelachZestawow: n, budynkiTypu: [...typy.values()].filter((x) => x === t).length };
    }
    return {
      modele: partie.size, palety: palety.length, instancje, trojkaty: Math.round(trojkaty), rysunki, zestawy: wZestawach,
      tabliceZestawow: tabliceZestawow.map((Z) => ({ zestaw: Z.zestaw.nazwa, warstwy: Z.T.modele.length, skorupyMb: Z.T.mb, zBliskaMb: Z.B ? Z.B.mb : 0 })), teksturyZestawowMb: pamiecTablic(), geometriaTnMb: pamiecBudowliTn(),
      bliska: { poziom: (poz.wymus ? poz.wymus === 'bliska' : poz.blisko && poz.tryb === 'nowe') ? 'z bliska' : 'skorupa', wymus: poz.wymus, tryb: poz.tryb, pxNaM: +poz.pxNaM.toFixed(3), prog: POZIOM_BLISKA.prog,
        histereza: POZIOM_BLISKA.histereza, instancjeWOknie: nb, trojkaty: tb, okno: okno ? { x: Math.round(okno.x), y: Math.round(okno.y), W: Math.round(okno.W), H: Math.round(okno.H) } : null,
        przepisaniaOkna: poz.przepisaniaOkna || 0, modele: modeleBliska, teksturyMb: pamiecTeksturBliska() },
      egzemplarze: LOD.aktywny ? { ...eg, trojkatyCienia: Math.round(eg.trojkatyCienia), kamera: LOD.persp ? '3D' : 'gra', cien: LOD.cien ? { ...LOD.cien } : null, zmianyCienia: LOD.zmianyCienia, progCieniaZBliska: POZIOM_BLISKA.prog * LOD_CIEN } : null
    };
  }

  /** Pomiar / porównanie: dokłada budowle tn-1 spoza katalogu (np. próbny blok v1) — budynek staje w nich przez `b.model`. */
  async function dolozBudowleTn(nazwy) {
    const mapa = await wczytajZestawTn({ nazwa: 'dołożone', modele: nazwy });
    partieZestawuTn(mapa);
    return [...mapa.keys()];
  }

  /** Czy wybór zestawu wczyta nowy materiał (zestaw tekstur spoza domyślnych, jeszcze nie wczytany) — strona zasłania kurtyną. */
  const potrzebaRozgrzewki = (typ, nazwa) => { const zm = zestawyModeli.find((z) => z.nazwa === `zestaw ${typ}/${nazwa}`); return !!zm && !zm.domyslny && (!zestawTablicStan.has(zm.nazwa) || !!zm.nierozgrzany); };
  /**
   * Wysokość budynku [m] — z modelu, w którym FAKTYCZNIE stoi (zestaw, wariant, bryła zastępcza; najwyższy z jego poziomów
   * szczegółu), do granicy kamery 3D; null — budynku nie ma na stronie.
   */
  function wysokosc(b) {
    const P = partie.get(gdzie.get(b.id ?? b) ?? '');
    if (!P) return null;
    // fabryki: bez obłoku pary nad kominami (`hBezPary` geometrii — kamera może wlecieć w parę, nie w komin)
    const hp = [P.geo, P.bliska && P.bliska.geo].map((g) => g && g.userData && g.userData.hBezPary).filter(Number.isFinite);
    return +(hp.length ? Math.max(...hp) : zasieg(P).h).toFixed(1);
  }
  /** Mapa wysokości modelu budowli osobnej (`mapaDachow.js`), liczona raz na model: kamera 3D może dzięki niej zjechać nad dziedziniec. */
  function dachy(b) {
    const P = Math.max(b.dl || 0, b.gl || 0) >= MAPA_DACHOW.odBoku ? partie.get(gdzie.get(b.id ?? b) ?? '') : null, g = P?.geo;
    if (!g?.index) return null;
    return (g.userData.dachy ??= mapaDachow(g.attributes.position.array, g.index.array) ?? false) || null;
  }
  /**
   * DRUK: opis druku budynku `b` (`opisDruku` logiki: przejazdy głowicy, początek i tempo) albo null (gotowy); partia, w której
   * stoi, przepisze się przy najbliższym `zmien`. Budynek spoza partii tn-1 (dawne zestawy) druku nie pokazuje.
   */
  /** Stan budowli osobnej: { scena, frekwencja 0–1, dach 0–1 (0 — otwarty) }; null — zwykły wygląd. Rekord zmienia się tylko przy zmianie. */
  function ustawStan(id, st) {
    if (!st) { if (!stanBudowli.delete(id)) return; } else {
      const pole = poleStanu(st), otwarcie = 1 - Math.min(1, Math.max(0, st.dach || 0)), p = stanBudowli.get(id);
      if (p && p.pole === pole && p.otwarcie === otwarcie) return;
      stanBudowli.set(id, { pole, otwarcie });
    }
    const P = partie.get(gdzie.get(id) ?? '');
    if (P) { P.brudna = true; zapisz(P); }
  }
  /** Osmalenie budynku: [stan, druk] z `kodOsmalenia` / `kodRuiny` albo null. Rekord zmienia się tylko przy zmianie. */
  function ustawPozar(id, kod) {
    const p = pozary.get(id);
    if (kod ? p && p[0] === kod[0] && p[1] === kod[1] : !p) return;
    if (kod) pozary.set(id, kod); else pozary.delete(id);
    const P = partie.get(gdzie.get(id) ?? '');
    if (P) { P.brudna = true; zapisz(P); }
  }
  const przepisz = (id) => { const P = partie.get(gdzie.get(id) ?? ''); if (P) { P.brudna = true; zapisz(P); } return P; };
  function zwolnijProbe(k) { if (k?.nr) { ustawProbe(k.nr, null); wolneProby.push(k.nr); k.nr = 0; } }
  /**
   * MIESZKAŃCY: `udzial` 0–1 zajętych mieszkań. Wieczorem świeci tyle okien, a pusty dom jest ciemny; null — dawny wygląd z losu. Działa w budowlach
   * tn-1. Rekord zmienia się tylko przy zmianie.
   */
  function ustawMieszkancow(id, udzial) {
    const k = okna.get(id), nowy = Number.isFinite(udzial) ? Math.min(1, Math.max(0, udzial)) : null;
    if (k ? k.udzial === nowy : nowy === null) return;
    if (k) k.udzial = nowy; else okna.set(id, { udzial: nowy, nr: 0, postep: 0, kiedy: 0 });
    if (nowy === null && !okna.get(id).nr) okna.delete(id);
    przepisz(id);
  }
  /**
   * PRÓBA PRĄDU: `postep` 0–1 co klatkę, null — koniec. Bez podanych mieszkańców dom na czas próby jest pusty. Trwa `PROBA.czas` sekund
   * PRAWDZIWYCH; przy szybszej grze obraz zostaje z tyłu, żeby nie mrugać ponad 3 razy na sekundę. Zwraca false, gdy nie ma wolnego miejsca.
   */
  function ustawProbePradu(id, postep, teraz = performance.now()) {
    let k = okna.get(id);
    if (!Number.isFinite(postep)) {
      if (!k?.nr) return true;
      zwolnijProbe(k); if (k.udzial === null) okna.delete(id);
      przepisz(id); return true;
    }
    if (!k?.nr) {
      if (!wolneProby.length || !gdzie.has(id)) return false;
      if (!k) okna.set(id, k = { udzial: null, nr: 0, postep: 0, kiedy: 0 });
      k.nr = wolneProby.pop(); k.postep = postep; k.kiedy = teraz;
      przepisz(id);
    }
    k.postep = goniPostep(k.postep, postep, (teraz - k.kiedy) / 1000); k.kiedy = teraz;
    const P = partie.get(gdzie.get(id) ?? '');
    if (P) { if (!P.geo.boundingBox) P.geo.computeBoundingBox(); ustawProbe(k.nr, k.postep, P.geo.boundingBox.max.z); }
    return true;
  }
  /** Zegar części budowli o numerach `ids` (`zegarBudowli` w `ruchTn.js`): 1 — wspólny, 1 + s — spóźniony, −1 − p — faza p i zgaszone światła. */
  function ustawZegary(ids, z) {
    const zmienione = new Set();
    for (const id of ids) {
      if (z === 1) { if (!zegary.delete(id)) continue; } else zegary.set(id, z);
      const P = partie.get(gdzie.get(id) ?? '');
      if (P) { P.brudna = true; zmienione.add(P); }
    }
    for (const P of zmienione) zapisz(P);
  }
  /** `grupa` — wspólny numer i opis (części parku); `ukryty` — bez druku, ale niewidoczny do końca (zieleń parku). */
  function drukuj(b, D, { grupa = b.id, ukryty = false } = {}) {
    const byl = drukStan.get(b.id);
    if (D && Number.isFinite(D.t0) && D.tempo) {
      const nr = ukryty ? numery.czeka : numery.wez(b.id, grupa);
      if (nr !== numery.czeka) zacznijDruk(nr, D, b, grupa === b.id);
      drukStan.set(b.id, { t0: D.t0, nr, b, D, sam: grupa === b.id });
      if (byl && byl.t0 === D.t0 && byl.nr === nr) return;      // zmieniło się tylko tempo albo druga drukarka: rekord bez zmian
    } else {
      if (!byl || b.id === wCiagu) return;
      drukStan.delete(b.id);
      const w = numery.oddaj(b.id);
      if (w.wolny) wnetrza?.usun(w.wolny);
      // numer przejmuje grupa, która czekała: jej druk idzie od miejsca, w którym powinien już być
      for (const id of w.przejete) { const q = drukStan.get(id); if (!q) continue; q.nr = w.nr; zacznijDruk(w.nr, q.D, q.b, q.sam); brudna(id); }
    }
    brudna(b.id);
  }
  const brudna = (id) => { const P = partie.get(gdzie.get(id) ?? ''); if (P) P.brudna = true; };
  function zacznijDruk(nr, D, b, sam) {
    ustawOpisDruku(nr, D);
    const Q = wnetrza && sam ? partiaDla(b) : null;
    if (Q) wnetrza.dodaj(nr, { model: Q.nazwa, D, b, z: (Q.podnies || 0) + podloga(b), ziarno: Math.floor(ziarnoId(b.id) * 1e6), wszystkie: b.id === wCiagu });
  }
  /** Dom oddany ciągowi budowy (null — wraca do partii gotowy). Zwraca dom, który był w ciągu. */
  function ustawCiag(b) {
    const id = b?.id ?? null, stary = wCiagu;
    if (id === stary) return;
    wCiagu = id;
    if (stary !== null) { const q = drukStan.get(stary); if (q) drukuj(q.b, null); przepisz(stary); }
    if (id !== null) { const q = drukStan.get(id); if (q) zacznijDruk(q.nr, q.D, q.b, q.sam); przepisz(id); }
  }
  /** Numer druku domu (0 — nie drukuje się) i jego początek. */
  const numerDruku = (id) => drukStan.get(id) ?? null;
  /** Numer, pod którym domu nie widać (druk jeszcze się nie zaczął). */
  const numerCzeka = numery.czeka;
  /** Model domu nadaje się do ciągu budowy (Terra Nova, mieszkalny, z poziomem „tuż przy”): { nazwa, raport, ruchOd } albo null. */
  function domDoCiagu(b) {
    const P = partiaDla(b), r = P?.tuzOpis?.raport;
    return r && P.material === materialTn1 && materialDruku && r.typ === 'pz' && r.hp && r.kondygnacje >= 3 && r.kondygnacje <= 7 ? { nazwa: P.nazwa, raport: r, ruchOd: P.tuzOpis.ruchOd } : null;
  }
  /** Rekord domu, jaki zapisałaby partia: gotowy, pusty w środku. */
  function rekordDomu(b) {
    const P = partiaDla(b), z = ziarnoId(b.id);
    return new Float32Array([b.x, b.y, Math.cos(b.obrot), Math.sin(b.obrot), z, b.stan || 0, 1, (P.podnies || 0) + podloga(b), b.luk ? b.luk.kappa : 0, b.luk ? b.luk.yF : 0, P.warstwa ?? 0, 3 + 4 * kodOkien(progZajetych(lokaleModelu(P), z, 0), 0)]);
  }
  const materialyDomu = () => ({ druk: materialDruku, zwykly: materialTn1, szyby: noweSzklo ? materialSzyb : null });
  /** Grunt zmienił wysokość w ramce { x0, y0, x1, y1 }: budynki, które tam stoją, przestawiają się. */
  function zmienionaWysokosc(r) {
    if (!podnies || !r) return;
    for (const P of partie.values()) {
      // próg leży przed budynkiem, do pół długości najdłuższego modelu od jego środka
      for (const b of P.lista.values()) if (b.x > r.x0 - 80 && b.x < r.x1 + 80 && b.y > r.y0 - 80 && b.y < r.y1 + 80) { P.brudna = true; break; }
      if (P.brudna) zapisz(P);
    }
  }
  /**
   * Obrys spodu modelu (wierzchołki do pół metra nad podłogą): pod nim stoi cokół. Ramka całej bryły jest za duża o okapy i szyldy, które wystają
   * poza ścianę, a cokół węższy od podstawy zostawia pod nią szparę widoczną z ulicy.
   */
  function spodModelu(P) {
    const g = P.geo;
    if (g.userData.spod) return g.userData.spod;
    const p = g.getAttribute('position'), r = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (let i = 0, n = p.count; i < n; i++) { if (p.getZ(i) > 0.5) continue; const x = p.getX(i), y = p.getY(i); if (x < r.x0) r.x0 = x; if (x > r.x1) r.x1 = x; if (y < r.y0) r.y0 = y; if (y > r.y1) r.y1 = y; }
    if (!g.boundingBox) g.computeBoundingBox();
    const q = g.boundingBox, caly = r.x1 - r.x0 > 0.6 * (q.max.x - q.min.x) && r.y1 - r.y0 > 0.6 * (q.max.y - q.min.y);
    return g.userData.spod = { ...(caly ? r : { x0: q.min.x + 0.3, x1: q.max.x - 0.3, y0: q.min.y + 0.3, y1: q.max.y - 0.3 }), sciana: barwaScian(g) };
  }
  /** Najczęstsza barwa okładziny ścian modelu tn-1 (dolna kondygnacja na zboczu jest z tego samego); null — inny zestaw. */
  function barwaScian(g) {
    const rola = g.getAttribute('_rola'), kol = g.getAttribute('color'), nor = g.getAttribute('normal'); if (!rola || !kol || !nor) return null;
    const ile = new Map(); let naj = null, n = 0;
    for (let i = 0; i < rola.count; i += 5) { if (Math.round(rola.getX(i)) !== 0 || Math.abs(nor.getZ(i)) > 0.3) continue; const k = (Math.round(kol.getX(i) * 100) << 16) | (Math.round(kol.getY(i) * 100) << 8) | Math.round(kol.getZ(i) * 100), m = (ile.get(k) || 0) + 1; ile.set(k, m); if (m > n) { n = m; naj = k; } }
    if (naj === null) return null;
    // atrybut to połowa barwy, a materiał ścina albedo do 0,88 bez zmiany odcienia
    const b = [naj >> 16, (naj >> 8) & 255, naj & 255].map((v) => v / 50), m = Math.max(...b); return b.map((v) => v * Math.min(1, 0.88 / m));
  }
  /** Rzuty stojących budynków z wysokością progu, dla cokołów (`cokoly3D.js`). */
  function* podstawy() {
    for (const P of partie.values()) {
      if (!P.lista.size) continue;
      // model z własnym fundamentem (turbina: łopaty i talus wystają poza taras) mówi sam, jaki cokół mu się należy
      const pod = P.bliska?.raport?.podstawa;
      if (pod === false) continue;
      const q = pod ? { x0: pod[0] + 0.3, x1: pod[1] - 0.3, y0: pod[2] + 0.3, y1: pod[3] - 0.3, sciana: spodModelu(P).sciana } : spodModelu(P);
      for (const b of P.lista.values()) if (!b.bezCokolu) yield { id: b.id, x: b.x, y: b.y, obrot: b.obrot, luk: b.luk, ...q, z: (P.podnies || 0) + podloga(b) };
    }
  }
  /** Partia, do której trafi budynek (zestaw, wariant, bryła zastępcza — jak `zmien`). */
  const partiaDla = (b) => partie.get(gdzie.get(b.id) ?? modelDla(b, typStrefy ? typStrefy(b) : null)) || null;
  /** Wysokość modelu budynku (także jeszcze niepostawionego) [m], bez obłoku pary; null — brak modelu. */
  function wysokoscDla(b) {
    const P = partiaDla(b);
    if (!P) return null;
    const hp = [P.geo, P.bliska && P.bliska.geo].map((g) => g && g.userData && g.userData.hBezPary).filter(Number.isFinite);
    return +(hp.length ? Math.max(...hp) : zasieg(P).h).toFixed(1);
  }
  /** Rzut modelu budynku w jego układzie (x wzdłuż obrotu): { x0, x1, y0, y1 } z ramki geometrii; null — brak modelu. */
  function rzutDla(b) {
    const P = partiaDla(b);
    if (!P) return null;
    if (!P.geo.boundingBox) P.geo.computeBoundingBox();
    const q = P.geo.boundingBox;
    return { x0: q.min.x, x1: q.max.x, y0: q.min.y, y1: q.max.y };
  }
  /** Obrys spodu modelu budynku, jak w `podstawy`; null — brak modelu. */
  const spodDla = (b) => { const P = partiaDla(b); return P ? spodModelu(P) : null; };
  /** Nazwa modelu, w którym stoi albo stanie budynek; null — brak modelu. */
  const nazwaModelu = (b) => partiaDla(b)?.nazwa ?? null;
  /** Czy druk budynku widać w materiale (partia tn-1 i wariant druku); inne zestawy — budynek pojawia się po wydrukowaniu. */
  const drukWidac = (b) => { const P = partiaDla(b); return !!P && !!materialDruku && P.material === materialTn1 && P.pa.rek > REKORD; };
  /** Czas reklam [s] (ekrany, neony, witryny materiału tn-1); `zamroz` — stała chwila (zrzuty, seria klatek), null — z klatki. */
  const czas = { zamrozony: null };
  function ustawCzas(s) { ustawCzasTn(czas.zamrozony ?? s); }
  function zamrozCzas(s) { czas.zamrozony = Number.isFinite(s) ? s : null; if (czas.zamrozony !== null) ustawCzasTn(czas.zamrozony); return czas.zamrozony; }
  return { grupa, zmien, wymusInstancje, stats, partie, ustawSzklo, ustawZoom, ustawTrybBliska, ustawTuz, wymusPoziomBliska, ustawZestaw, zestaw: (typ) => wybor[typ] ?? null, dolozBudowleTn,
    potrzebaRozgrzewki, wysokosc, dachy, ustawCzas, zamrozCzas, drukuj, obrysDruku, ustawStan, ustawZegary, ustawPozar, ustawMieszkancow, ustawProbePradu, ustawCiag, numerDruku, numerCzeka, domDoCiagu, rekordDomu, materialyDomu, wysokoscDla, rzutDla, spodDla, nazwaModelu, drukWidac, wDruku: (id) => drukStan.has(id), zmienionaWysokosc, podstawy, liczbaDrukow: () => drukStan.size, klatkaDruku: (t) => wnetrza?.klatka(t), wnetrza, numeryDruku: numery.stats };
}
