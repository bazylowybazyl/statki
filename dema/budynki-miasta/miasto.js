// Budynki miasta — MIASTO Z BRYŁ (krok 3a, strona `dema/budynki-miasta.html?miasto=1`): gotowe bryły GLB stawiane
// z rekordu miasta jako PARTIE instancji, ze stanami zniszczenia i trafieniami oblężenia.
//
//  - Układ: `uklad.js` (czysty JS) z rekordu miasta (`MIASTO_PRZYKLAD`, bez wypieku planety) i celów
//    `cityTargets([rekord], R_PLANETY_KM)` (`src/3d/planetGen/planetGenSiege.js` — tylko import).
//  - Okno zabudowy: instancje tylko w kole `PROMIEN_OKNA` wokół punktu, na który patrzy kamera; okno przesuwa się
//    po kracie `KRATA_OKNA`, gdy kamera odejdzie dalej niż `PRZESUW_OKNA`. Reszta miasta — płaski grunt (i morze).
//  - Partie: jedna siatka na model-odmianę (`Mesh` + `InstancedBufferGeometry`; części GLB scalone w jedną geometrię
//    w układzie budynku, poza węzłów z pliku), jeden materiał partii (`mat.partia`) dla wszystkich; rekord instancji
//    w `InstancedInterleavedBuffer` (8 liczb: x, y, cos, sin | ziarno, stan, k — mnożnik wysokości nad podium, umowa: 1 — osiedle 1.2, 0 — inny
//    klocek, −1 — cel). Cele oblężenia — każdy własna
//    siatka z jedną instancją na wspólnej geometrii modelu (własny zakres lamp z JSON `lampy`); klocki bez lamp
//    rzucających światło (świecą samą emisją). Lampy tylko celów w oknie, które stoją — tablica lamp się nie przepełni
//    (≤ 9 celów × 32 ≤ 512).
//  - Stany: 0 cały, 1 uszkodzony, 2 zniszczony (atrybut `iBmB.y`, obraz — materiał). Trafienie (`trafienie(x, y)`):
//    `siegeHit` dla celów (stan celów z wyniku oblężenia: zniszczone 2, uszkodzone 1, kapitol trafiony — 1), klocki
//    wg odległości od punktu (< `HIT_RADIUS_KM` — 2, < × `HIT_DAMAGE_REACH` — 1); punkt pod stojącą osłoną (także sam
//    emiter) — klocki bez szkód, cele tylko wg `siegeHit` (pochłonięte albo trafiony generator).
//  - Tryb `?lz=1` (`lz.js`, umowa `ccg-2`): spis `lz/spis.json` → `opcje.lz` układu (budowle łączone zamiast
//    kwartałów, zespołów, kompleksów i arkologii); modele `lz-…` jak wieże próby `ccg` (`wczytajCcg`, `materialCcg`
//    z `partia: true`, partia na model). Spis bez kwartałów / bez pliku — tryb wyłączony z uwagą.
// Bez alokacji w klatce: `klatka(celX, celY)` przelicza okno tylko po przesunięciu; zapis rekordów do stałych tablic.
import * as THREE from 'three/webgpu';
import { cityTargets, createSiege, siegeHit, siegeStatus, HIT_RADIUS_KM, HIT_DAMAGE_REACH } from '../../src/3d/planetGen/planetGenSiege.js';
import { tangentFrame } from '../../src/3d/planetGen/planetGenCities.js';
import { kluczPalety, wczytajTabele, wpiszLampy, wpiszPozycjeLamp, lampyRaportu, MAKS_PALET } from './material.js';
import { wczytajCcg, materialCcg, pamiecTekstur } from './ccg.js';
import { wczytajSpisLz } from './lz.js';
import { ukladMiasta, promienObrysuUkladu, plikKlocka, plikCeluZestawu, szkodaKlocka, flagaUmowy, kategorieLz, RODZAJE_KLOCKOW, PROMIEN_RODZAJU } from './uklad.js';

/** Zestawy brył (style plików) i style miasta (generator planet). */
export const ZESTAWY = Object.freeze(['neon', 'terra', 'mars', 'zlom']);
export const STYLE_MIASTA = Object.freeze(['neon', 'ziemski', 'monument']);
/** Promień planety rekordu przykładowego [km] (do kierunków trafień). */
export const R_PLANETY_KM = 6000;
/** Rekord przykładowy (kształt `planetCities`, bez wypieku planety): stolica 9 km, morze na południowy wschód. */
export const MIASTO_PRZYKLAD = Object.freeze({
  dir: [0, 0, 1], radiusKm: 9, sea: [0.8, -0.6], rot: 0.35, seed: 417.3, style: 'neon', capital: true
});
/** Okno zabudowy [m]: promień, krata środka i przesunięcie kamery, po którym okno idzie za nią. */
export const PROMIEN_OKNA = 2500;
export const KRATA_OKNA = 250;
export const PRZESUW_OKNA = 375;
/** Kadr PRZEGLĄDU (kilka dzielnic naraz): szerokość kadru [m] i promień okna zabudowy na ten czas [m]. */
export const PRZEGLAD = Object.freeze({ szer: 10000, okno: 5600 });
/** Pas gruntu pod alejami: barwa gruntu zestawu × `mnoznik` + `dodatek`. */
export const JASNOSC_ALEI = Object.freeze({ mnoznik: 1.45, dodatek: 0.025 });
/** Rekord instancji: liczby na instancję. */
const REKORD = 8;
/** Barwa morza (materiał gruntu, paleta morza): id 10 = grunt. */
const TABELE_MORZA = Object.freeze({ materialy: [{ id: 10, barwa: [0.012, 0.048, 0.085], szorstkosc: 0.18, metal: 0 }], swiatla: [] });

/** Model z teksturami z kupionego generatora (próba `ccg-…`, budowla łączona `lz-…`) — materiał `materialCcg`. */
const zTekstur = (n) => n.startsWith('ccg-') || n.startsWith('lz-');

const _m4 = new THREE.Matrix4();
const _n3 = new THREE.Matrix3();
const _v = new THREE.Vector3();

/**
 * Scala siatki sceny glTF w jedną geometrię w układzie budynku (Blender: +X przód, +Z góra): poza węzłów z pliku,
 * glTF +Y → +Z. Atrybuty: position, normal, color (vec4), uv; indeks Uint32.
 */
export function scalGeometrie(gltfScene) {
  const uklad = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  gltfScene.updateMatrixWorld(true);
  const czesci = [];
  let nV = 0, nI = 0;
  gltfScene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.getAttribute('position')) return;
    const g = o.geometry;
    const n = g.getAttribute('position').count;
    const ni = g.index ? g.index.count : n;
    czesci.push({ g, m: new THREE.Matrix4().multiplyMatrices(uklad, o.matrixWorld), n, ni });
    nV += n; nI += ni;
  });
  const pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), kol = new Float32Array(nV * 4), uvs = new Float32Array(nV * 2);
  const idx = new Uint32Array(nI);
  let v0 = 0, i0 = 0;
  for (const { g, m, n, ni } of czesci) {
    _n3.getNormalMatrix(m);
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), C = g.getAttribute('color'), T = g.getAttribute('uv');
    for (let k = 0; k < n; k++) {
      _v.set(P.getX(k), P.getY(k), P.getZ(k)).applyMatrix4(m);
      pos[(v0 + k) * 3] = _v.x; pos[(v0 + k) * 3 + 1] = _v.y; pos[(v0 + k) * 3 + 2] = _v.z;
      if (N) { _v.set(N.getX(k), N.getY(k), N.getZ(k)).applyMatrix3(_n3).normalize(); } else _v.set(0, 0, 1);
      nor[(v0 + k) * 3] = _v.x; nor[(v0 + k) * 3 + 1] = _v.y; nor[(v0 + k) * 3 + 2] = _v.z;
      if (C) {
        kol[(v0 + k) * 4] = C.getX(k); kol[(v0 + k) * 4 + 1] = C.getY(k); kol[(v0 + k) * 4 + 2] = C.getZ(k);
        kol[(v0 + k) * 4 + 3] = C.itemSize > 3 ? C.getW(k) : 0;
      } else { kol[(v0 + k) * 4] = 0.5; }
      if (T) { uvs[(v0 + k) * 2] = T.getX(k); uvs[(v0 + k) * 2 + 1] = T.getY(k); }
    }
    for (let k = 0; k < ni; k++) idx[i0 + k] = v0 + (g.index ? g.index.getX(k) : k);
    v0 += n; i0 += ni;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(kol, 4));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return { geo, trojkaty: nI / 3, bezKoloru: czesci.some((c) => !c.g.getAttribute('color')) };
}

/**
 * Partia: siatka z `InstancedBufferGeometry` na geometrii modelu, rekord instancji o pojemności `cap`. `giecie` —
 * elementy pierzei giętej (`lz-pz-…`): rekord dłuższy o `iBmC` = (κ, yF, 0, 0) — materiał `materialCcg(…, { giecie })`.
 */
export function utworzPartie(baza, cap, material, nazwa, bm, giecie = false) {
  const rek = giecie ? REKORD + 4 : REKORD;
  const ig = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'normal', 'color', 'uv']) ig.setAttribute(k, baza.getAttribute(k));
  ig.setIndex(baza.index);
  const dane = new Float32Array(Math.max(2, cap) * rek);
  const bufor = new THREE.InstancedInterleavedBuffer(dane, rek, 1);
  ig.setAttribute('iBmA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
  ig.setAttribute('iBmB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
  if (giecie) ig.setAttribute('iBmC', new THREE.InterleavedBufferAttribute(bufor, 4, 8));
  ig.instanceCount = 0;
  const mesh = new THREE.Mesh(ig, material);
  mesh.name = nazwa;
  mesh.frustumCulled = false;      // pudło geometrii modelu leży w początku, instancje — w całym mieście
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.bm = bm;
  return { mesh, ig, dane, bufor, cap: Math.max(2, cap), n: 0, rek };
}

/**
 * Buduje miasto. `ctx` = { scena (Three.Scene), mat (utworzMaterialy({ partia: true })), params (URLSearchParams),
 * modele (lista plików), wczytajModel(nazwa) → { raport, gltf }, uwaga(tekst), kurtynaTekst(tekst) }.
 */
export async function zbudujMiasto(ctx) {
  const { scena, mat, params, modele, wczytajModel, uwaga } = ctx;
  const zestaw = ZESTAWY.includes(params.get('zestaw')) ? params.get('zestaw') : 'neon';
  const stylArg = params.get('styl');
  const styl = STYLE_MIASTA.includes(stylArg) ? stylArg : MIASTO_PRZYKLAD.style;
  if (params.has('zestaw') && zestaw !== params.get('zestaw')) uwaga(`?zestaw=${params.get('zestaw')}: nieznany (znane: ${ZESTAWY.join(', ')}) — neon`);
  if (stylArg !== null && styl !== stylArg) uwaga(`?styl=${stylArg}: nieznany (znane: ${STYLE_MIASTA.join(', ')}) — ${styl}`);
  // rekord i plan z zewnątrz (strona gruntu z osiedlami, `dema/miasto-razem.html`): ten sam rekord co plan miasta,
  // plan → `ukladMiasta(…, { plan })`; `ctx.grunt === false` — bez gruntu, morza i pasów alei tej strony (grunt daje
  // warstwa gruntu i dróg). Bez tych pól — jak dotąd.
  const rekord = ctx.rekord ? { ...ctx.rekord } : { ...MIASTO_PRZYKLAD, style: styl };
  const okno = { R: Math.max(800, Number(params.get('okno')) || PROMIEN_OKNA), x: NaN, y: NaN };

  let siege = createSiege([rekord], R_PLANETY_KM);
  // bez plików kompleksów (zestaw neon jako zapas) blok kompleksu = grupa wież tej samej odmiany
  const kompleksy = modele.some((n) => /^kompleks-\d+$/.test(n));
  const zespoly = modele.some((n) => /^zespol-\d+$/.test(n));
  if (!kompleksy) uwaga('brak modeli kompleks-NN — bloki kompleksów jako grupy wież');
  if (!zespoly) uwaga('brak modeli zespol-NN — zespoły 2 × 2 jako grupy wież');
  // PRÓBA `?ccg=1|2` (`ccg.js`): zespoły (1) i także kompleksy (2) jako siatki wież z kupionego generatora
  let ccg = Math.max(0, Math.min(2, Number(params.get('ccg')) | 0));
  // tryb `?lz=1` (`lz.js`, umowa ccg-2): budowle łączone zamiast kwartałów, zespołów, kompleksów i arkologii
  let lz = null;
  if (params.get('lz') === '1') {
    try {
      const spis = await wczytajSpisLz();
      for (const b of spis.bledy) uwaga(`lz: ${b}`);
      if (spis.modele.length) lz = { modele: spis.modele };
      else uwaga('lz: spis bez poprawnych modeli — tryb wyłączony');
    } catch (e) {
      uwaga(`lz: ${e.message} — tryb wyłączony`);
    }
    if (lz && ccg) { uwaga('?lz=1 razem z ?ccg — ccg pominięte'); ccg = 0; }
  }
  // `ctx.uklad` — gotowy układ albo funkcja ({ lz }) → układ (plansza stref strony złożonej: `ukladPlanszy`, bez
  // celów; funkcja dostaje spis `lz` wczytany wyżej); inaczej układ z rekordu (i planu)
  let uklad = typeof ctx.uklad === 'function' ? ctx.uklad({ lz }) : ctx.uklad || ukladMiasta(rekord, siege.targets, { kompleksy, zespoly, ccg, ...(lz ? { lz } : {}), ...(ctx.plan ? { plan: ctx.plan, kliny: ctx.kliny !== false, luki: ctx.luki !== false } : {}), poziomy: ctx.poziomy !== false && params.get('poziomy') !== '0' });
  if (uklad.lzUwaga) { uwaga(uklad.lzUwaga); lz = null; }
  // STYL TERRA NOVA (strona złożona, `src/game/cityBuilder/terraNovaMiasta.js`): przekład gotowego układu — pozycje rodzaju
  // `tn` (budowle umowy tn-1) nie mają tu partii ani plików; rysuje je moduł strony budowy (`dema/budowa-miasta/budynki3D.js`)
  if (typeof ctx.przeksztalcUklad === 'function') uklad = ctx.przeksztalcUklad(uklad, { lz });
  if (lz) {
    const kat = kategorieLz(lz.modele);
    for (const [k, opis] of [['L', 'landmark'], ['M21', 'megabudynek 2 × 1'], ['M22', 'megabudynek 2 × 2'], ['C22', 'centrum 2 × 2']]) {
      if (!kat[k].length) uwaga(`lz: w spisie brak modelu „${opis}” — jego pola wypełniają kwartały`);
    }
  }
  const { e: osE, n: osN } = tangentFrame(rekord.dir);

  // — pliki: odmiany klocków użyte w układzie i cele; brakujący plik zestawu → plik neon (uwaga)
  const plikDla = (nazwaZestawu, nazwaNeon) => {
    if (zTekstur(nazwaZestawu) || modele.includes(nazwaZestawu)) return nazwaZestawu;
    uwaga(`brak modelu ${nazwaZestawu} — zamiast niego ${nazwaNeon}`);
    return modele.includes(nazwaNeon) ? nazwaNeon : null;
  };
  // budowla łączona (`lz`): plik z pola `model` (spis), nie z odmiany
  const kluczPoz = (p) => (p.rodzaj === 'lz' ? `lz:${p.model}` : `${p.rodzaj}:${p.odmiana}`);
  const plikiKlockow = new Map();
  for (const p of uklad.pozycje) {
    if (p.rodzaj === 'tn') continue;
    const k = kluczPoz(p);
    if (plikiKlockow.has(k)) continue;
    plikiKlockow.set(k, p.rodzaj === 'lz' ? p.model : plikDla(plikKlocka(p.rodzaj, p.odmiana, zestaw), plikKlocka(p.rodzaj, p.odmiana, 'neon')));
  }
  const plikiCelow = new Map();
  for (const c of uklad.cele) if (!plikiCelow.has(c.kind)) plikiCelow.set(c.kind, plikDla(plikCeluZestawu(c.kind, zestaw), plikCeluZestawu(c.kind, 'neon')));
  const nazwy = [...new Set([...plikiKlockow.values(), ...plikiCelow.values()].filter(Boolean))].sort();
  ctx.kurtynaTekst?.(`miasto: ${nazwy.length} modeli (${zestaw}, styl ${styl})…`);
  const wczytane = new Map();
  await Promise.all(nazwy.map(async (n) => { wczytane.set(n, await (zTekstur(n) ? wczytajCcg(n) : wczytajModel(n))); }));

  // — palety (umowa 1.1): model rysuje się swoimi tabelami; paleta morza na końcu
  const palety = [];
  const paletaDla = (raport, nazwa) => {
    const klucz = kluczPalety(raport);
    let p = palety.findIndex((x) => x.klucz === klucz);
    if (p < 0) {
      if (palety.length >= MAKS_PALET - 1) { uwaga(`${nazwa}: palet ponad ${MAKS_PALET - 1} — paleta 0`); return 0; }
      p = palety.length;
      palety.push({ klucz, modele: [], styl: typeof raport.styl === 'string' ? raport.styl : null, raport });
      wczytajTabele(mat.U, raport, p);
    }
    palety[p].modele.push(nazwa);
    return p;
  };
  const modeleGeo = new Map();
  // modele stawiane z gięciem (pozycje z `luk` — pierzeja gięta, `zabudowaLukow.js`): partia z rekordem `iBmC`
  const gietePliki = new Set();
  for (const p of uklad.pozycje) if (p.luk && p.rodzaj === 'lz') gietePliki.add(p.model);
  for (const n of nazwy) {
    const { raport, gltf } = wczytane.get(n);
    const { geo, trojkaty, bezKoloru } = scalGeometrie(gltf.scene);
    const zCcg = zTekstur(n);
    if (bezKoloru && !zCcg) uwaga(`${n}: część siatek bez COLOR_0`);
    // wieża / budowla generatora (`ccg-…`, `lz-…`): własny materiał z tekstur (materiał na model), paleta 0 (tabele nieużywane)
    // `material` — zawsze materiał PROSTEJ partii (moduły lotu klonują go dla własnych rekordów); partia gięta rysuje się
    // wariantem `materialGiety` (rekord z `iBmC`)
    const giecie = zCcg && gietePliki.has(n);
    const material = zCcg ? materialCcg(mat.U, n, raport, wczytane.get(n).tekstury, { partia: true }) : mat.partia;
    const materialGiety = giecie ? materialCcg(mat.U, n, raport, wczytane.get(n).tekstury, { partia: true, giecie: true }) : null;
    modeleGeo.set(n, { geo, trojkaty, raport, material, materialGiety, paleta: zCcg ? 0 : paletaDla(raport, n), giecie });
  }
  const paletaMorza = palety.length;
  palety.push({ klucz: 'morze', modele: [], styl: 'morze' });
  wczytajTabele(mat.U, TABELE_MORZA, paletaMorza);

  // — partie klocków: jedna na model-odmianę
  const grupa = new THREE.Group();
  grupa.name = 'miasto';
  const partie = [];               // { nazwa, mesh, ig, dane, bufor, cap, n, trojkaty, idx: [indeksy pozycji] }
  const partiaPliku = new Map();
  const partiaPozycji = new Int32Array(uklad.pozycje.length).fill(-1);
  uklad.pozycje.forEach((p, i) => {
    const plik = plikiKlockow.get(kluczPoz(p));
    if (!plik) return;
    if (!partiaPliku.has(plik)) partiaPliku.set(plik, []);
    partiaPliku.get(plik).push(i);
  });
  for (const [plik, idx] of partiaPliku) {
    const g = modeleGeo.get(plik);
    const bm = { od: 0, n: 0, paleta: g.paleta, odSwiata: new THREE.Matrix4() };
    const pa = utworzPartie(g.geo, idx.length, g.giecie ? g.materialGiety : g.material, `partia ${plik}${g.giecie ? ' (gięta)' : ''}`, bm, g.giecie);
    pa.nazwa = plik; pa.trojkaty = g.trojkaty;
    // umowa 1.2 (osiedla z polem `wieze`): flaga w rekordzie — numer wieży z COLOR_0.A w materiale
    pa.umowa = flagaUmowy(uklad.pozycje[idx[0]].rodzaj, g.raport);
    const k = partie.length;
    for (const i of idx) partiaPozycji[i] = k;
    partie.push(pa);
    grupa.add(pa.mesh);
  }

  // — cele: siatka na cel (jedna instancja), lampy z JSON
  const stanPozycji = new Uint8Array(uklad.pozycje.length);
  const cele = [];
  for (const c of uklad.cele) {
    const plik = plikiCelow.get(c.kind);
    if (!plik) continue;
    const g = modeleGeo.get(plik);
    const bm = { od: 0, n: 0, paleta: g.paleta, odSwiata: new THREE.Matrix4() };
    const pa = utworzPartie(g.geo, 1, g.material, `cel ${c.kind} #${c.id} (${plik})`, bm);
    const lampy = lampyRaportu(g.raport);
    const swiatOdBudynku = new THREE.Matrix4().makeRotationZ(c.obrot).setPosition(c.x, c.y, 0);
    cele.push({ ...c, plik, pa, bm, lampy, swiatOdBudynku, trojkaty: g.trojkaty, stan: 0, widoczny: false });
    grupa.add(pa.mesh);
  }
  scena.add(grupa);

  // — grunt i morze: dwie półpłaszczyzny po obu stronach linii brzegu (materiał gruntu, paleta morza dla wody)
  const [sx, sy] = uklad.brzeg.s;
  const POL = 40000;
  const polplaszczyzna = (strona, nazwa, paleta, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(POL, 2 * POL), mat.grunt);
    m.name = nazwa;
    m.rotation.z = Math.atan2(sy, sx);
    const d = uklad.brzeg.d + strona * POL / 2;
    m.position.set(sx * d, sy * d, z);
    m.receiveShadow = true;
    m.userData.bm = { od: 0, n: 0, paleta, odSwiata: new THREE.Matrix4() };
    scena.add(m);
    return m;
  };
  const bezGruntu = ctx.grunt === false;
  const grunt = bezGruntu ? null : polplaszczyzna(-1, 'grunt miasta', palety.length > 1 ? 0 : 0, -0.02);
  const morze = bezGruntu ? null : polplaszczyzna(1, 'morze', paletaMorza, -1.6);

  // — ALEJE między dzielnicami: jaśniejszy pas gruntu — jedna siatka z płaskich kwadów oczek alei (`uklad.aleje`,
  //   pełne oczko z ulicami: sąsiednie kwady łączą się w pas), materiał gruntu, własna paleta: grunt zestawu (id 10
  //   palety 0) rozjaśniony `JASNOSC_ALEI`
  const aleje = (() => {
    const lista = uklad.aleje;
    if (!lista.length || bezGruntu) return null;
    const m10 = (palety[0]?.raport?.materialy || []).find((m) => m.id === 10);
    const b0 = m10?.barwa || [0.11, 0.11, 0.085];
    const paletaAlei = palety.length;
    palety.push({ klucz: 'aleje', modele: [], styl: 'aleje' });
    wczytajTabele(mat.U, { materialy: [{ id: 10, barwa: b0.map((c) => Math.min(1, c * JASNOSC_ALEI.mnoznik + JASNOSC_ALEI.dodatek)), szorstkosc: 0.9, metal: 0 }], swiatla: [] }, paletaAlei);
    const [ux, uy] = uklad.siatka.u, [vx, vy] = uklad.siatka.v, [ou, ov] = uklad.siatka.oczko;
    const hu = ou / 2, hv = ov / 2;
    const n = lista.length;
    const pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = new Uint32Array(n * 6);
    for (let k = 0; k < n; k++) {
      const [x, y] = lista[k];
      const rogi = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let r = 0; r < 4; r++) {
        const [a, b] = rogi[r];
        pos[k * 12 + r * 3] = x + ux * hu * a + vx * hv * b;
        pos[k * 12 + r * 3 + 1] = y + uy * hu * a + vy * hv * b;
        pos[k * 12 + r * 3 + 2] = 0;
        nor[k * 12 + r * 3 + 2] = 1;
        uv[k * 8 + r * 2] = (a + 1) / 2; uv[k * 8 + r * 2 + 1] = (b + 1) / 2;
      }
      idx.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(geo, mat.grunt);
    m.name = 'aleje miasta';
    m.position.z = 0.04;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.userData.bm = { od: 0, n: 0, paleta: paletaAlei, odSwiata: new THREE.Matrix4() };
    // kwady tylko w oknie zabudowy (jak klocki): indeks przepisywany przy przeliczeniu okna, zakres rysunku = kwady w oknie
    m.userData.okno = (cx, cy, R) => {
      // cały kwad w oknie (środek o pół przekątnej oczka bliżej) — pas nie wystaje za zabudowę na skraju okna
      const R2 = Math.max(0, R - 0.5 * Math.hypot(ou, ov)) ** 2;
      let w = 0;
      for (let k = 0; k < n; k++) {
        const dx = lista[k][0] - cx, dy = lista[k][1] - cy;
        if (dx * dx + dy * dy > R2) continue;
        const b = k * 4;
        idx[w] = b; idx[w + 1] = b + 1; idx[w + 2] = b + 2; idx[w + 3] = b; idx[w + 4] = b + 2; idx[w + 5] = b + 3;
        w += 6;
      }
      geo.index.needsUpdate = true;
      geo.setDrawRange(0, w);
    };
    scena.add(m);
    return m;
  })();

  // ------------------------------------------------------------------------------------------------ okno i stany

  const zapiszRekord = (pa, k, x, y, obrot, ziarno, stan, wys, umowa, luk = null) => {
    const o = k * pa.rek, d = pa.dane;
    d[o] = x; d[o + 1] = y; d[o + 2] = Math.cos(obrot); d[o + 3] = Math.sin(obrot);
    d[o + 4] = ziarno; d[o + 5] = stan; d[o + 6] = wys; d[o + 7] = umowa;
    if (pa.rek > REKORD) { d[o + 8] = luk ? luk.kappa : 0; d[o + 9] = luk ? luk.yF : 0; d[o + 10] = 0; d[o + 11] = 0; }
  };
  const listaLamp = [];
  let liczbaLamp = 0;
  // Pozycje schowane (lot Bellatorem, etap 2: budynek obudzony w solverze wokseli rysują woksele, nie instancja GLB).
  const ukryte = new Uint8Array(uklad.pozycje.length);
  // AGENT: zmiana `ukryte` tylko znaczy okno do przeliczenia (raz, w najbliższej `klatka` — przed rysunkiem tej samej
  // klatki). Wypełnienie to przebieg po wszystkich pozycjach i pełna wysyłka buforów wszystkich partii: przy taranie
  // z dopalaczem kilkanaście pobudek i wyparć w jednym kroku dawało kilkanaście wypełnień pod rząd (przestój ~220 ms).
  let oknoBrudne = false;
  // Po każdym wypełnieniu okna: (cx, cy, R) — moduły rysujące to, co jest POZA oknem (lot Bellatorem: dalekie miasto
  // z atlasu skóry, `dema/miasto-lot/dalekieMiasto.js`)
  const poOknie = [];
  /** Instancje w oknie wokół (cx, cy), lampy stojących celów w oknie. */
  function wypelnijOkno(cx, cy) {
    oknoBrudne = false;
    okno.x = cx; okno.y = cy;
    const R2 = okno.R * okno.R;
    for (const pa of partie) pa.n = 0;
    const P = uklad.pozycje;
    for (let i = 0; i < P.length; i++) {
      const k = partiaPozycji[i];
      if (k < 0 || ukryte[i]) continue;
      const p = P[i];
      const dx = p.x - cx, dy = p.y - cy;
      if (dx * dx + dy * dy > R2) continue;
      const pa = partie[k];
      zapiszRekord(pa, pa.n++, p.x, p.y, p.obrot, p.ziarno, stanPozycji[i], p.k, pa.umowa, p.luk);
    }
    for (const pa of partie) { pa.ig.instanceCount = pa.n; pa.bufor.needsUpdate = true; }
    listaLamp.length = 0;
    for (const c of cele) {
      const d = Math.hypot(c.x - cx, c.y - cy) - c.r;
      // `okno.celeZawsze` (lot Bellatorem: dalekie miasto) — cele rysują się i poza oknem (kilka siatek), lampy tylko w oknie
      c.widoczny = d < okno.R || okno.celeZawsze === true;
      zapiszRekord(c.pa, 0, c.x, c.y, c.obrot, ((c.id * 0.6180339) % 1), c.stan, 1, -1);      // −1: cel (bez odcienia z ziarna)
      c.pa.n = c.widoczny ? 1 : 0;
      c.pa.ig.instanceCount = c.pa.n;
      c.pa.bufor.needsUpdate = true;
      c.bm.n = 0;
      if (d < okno.R && c.stan < 2) listaLamp.push(c);
    }
    liczbaLamp = wpiszLampy(mat.U, listaLamp);
    for (const c of listaLamp) wpiszPozycjeLamp(mat.U, c, c.swiatOdBudynku);
    if (grunt) grunt.userData.bm.n = liczbaLamp;
    if (morze) morze.userData.bm.n = liczbaLamp;
    if (aleje) { aleje.userData.bm.n = liczbaLamp; aleje.userData.okno(cx, cy, okno.R); }
    for (const f of poOknie) f(cx, cy, okno.R);
  }

  /** Promień okna zabudowy [m] (kadr przeglądu — większy); przeliczenie przy najbliższej `klatka`. */
  const oknoDomyslne = okno.R;
  function ustawOkno(R) {
    const r = Math.max(800, Number(R) || oknoDomyslne);
    if (r === okno.R) return;
    okno.R = r; okno.x = NaN; okno.y = NaN;
  }

  /**
   * Okno idzie za kamerą (krata `KRATA_OKNA`). Zwraca true, gdy okno się przesunęło (mapa cienia do odświeżenia); zmiana
   * schowanych pozycji (`ukryj`) przelicza okno w miejscu, bez przesunięcia.
   */
  function klatka(celX, celY) {
    const dx = celX - okno.x, dy = celY - okno.y;
    if (Number.isFinite(okno.x) && dx * dx + dy * dy < PRZESUW_OKNA * PRZESUW_OKNA) {
      if (oknoBrudne) wypelnijOkno(okno.x, okno.y);
      return false;
    }
    wypelnijOkno(Math.round(celX / KRATA_OKNA) * KRATA_OKNA, Math.round(celY / KRATA_OKNA) * KRATA_OKNA);
    return true;
  }

  /** Punkt miasta [m] (wschód, północ) → kierunek jednostkowy na planecie (jak `cityTargets`). */
  const kierunek = (x, y) => {
    const d = [0, 1, 2].map((i) => rekord.dir[i] + (osE[i] * x + osN[i] * y) / (R_PLANETY_KM * 1000));
    const l = Math.hypot(d[0], d[1], d[2]);
    return [d[0] / l, d[1] / l, d[2] / l];
  };
  const pod = (x, y) => siege.targets.find((t) => t.kind === 'oslona' && t.alive && Math.hypot(t.local[0] * 1000 - x, t.local[1] * 1000 - y) <= t.shieldKm * 1000) || null;

  /** Trafienie z orbity w punkt (x, y) [m]. Wynik: { absorbed, oslona, cele: { destroyed, damaged }, klocki: { zniszczone, uszkodzone } }. */
  function trafienie(x, y) {
    const oslona = pod(x, y);
    const res = siegeHit(siege, kierunek(x, y));
    for (const id of res.destroyed) { const c = cele.find((q) => q.id === id); if (c) c.stan = 2; }
    for (const id of res.damaged) { const c = cele.find((q) => q.id === id); if (c) c.stan = Math.max(c.stan, 1); }
    if (res.capitol) for (const c of cele) if (c.kind === 'kapitol') c.stan = Math.max(c.stan, 1);
    let zniszczone = 0, uszkodzone = 0;
    if (!oslona && !res.absorbed) {
      const r2 = HIT_RADIUS_KM * 1000, r1 = r2 * HIT_DAMAGE_REACH;
      const P = uklad.pozycje;
      for (let i = 0; i < P.length; i++) {
        const sz = szkodaKlocka(P[i], x, y, r2, r1);
        if (sz === 2) { if (stanPozycji[i] < 2) zniszczone++; stanPozycji[i] = 2; } else if (sz === 1 && stanPozycji[i] < 1) { stanPozycji[i] = 1; uszkodzone++; }
      }
    }
    wypelnijOkno(okno.x, okno.y);
    return {
      x: Math.round(x), y: Math.round(y), absorbed: res.absorbed, pod_oslona: oslona ? oslona.id : -1,
      cele: { destroyed: res.destroyed.slice(), damaged: res.damaged.slice(), capitol: res.capitol },
      klocki: { zniszczone, uszkodzone }
    };
  }

  /** Odbudowa wszystkiego (klawisz R): nowe oblężenie, stany 0. */
  function odbuduj() {
    siege = createSiege([rekord], R_PLANETY_KM);
    stanPozycji.fill(0);
    for (const c of cele) c.stan = 0;
    wypelnijOkno(okno.x, okno.y);
  }

  // — punkty kadrów i serii trafień (deterministyczne, z układu)
  const celWgId = (id) => uklad.cele.find((c) => c.id === id);
  const oslony = uklad.cele.filter((c) => c.kind === 'oslona').sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  const osl1 = oslony[0] || null;
  const naLadzie = (x, y, zapas) => x * sx + y * sy < uklad.brzeg.d - zapas;
  const gestosc = (x, y, r) => { let n = 0; for (const p of uklad.pozycje) if (Math.hypot(p.x - x, p.y - y) < r) n++; return n; };
  const wolnyOdCelow = (x, y, zapas) => uklad.cele.every((c) => Math.hypot(c.x - x, c.y - y) > c.r + zapas);
  const pozaOslonami = (x, y, zapas) => oslony.every((o) => Math.hypot(o.x - x, o.y - y) > o.shield + zapas);
  let punktOtwarty = null;
  if (osl1) {
    for (const rr of [2200, 2500, 2800]) {
      for (let k = 0; k < 36 && !punktOtwarty; k++) {
        const a = (k / 36) * Math.PI * 2;
        const x = osl1.x + Math.cos(a) * rr, y = osl1.y + Math.sin(a) * rr;
        if (!naLadzie(x, y, 400) || Math.hypot(x, y) > 0.8 * promienObrysuUkladu(uklad, x, y)) continue;
        if (!wolnyOdCelow(x, y, 450) || !pozaOslonami(x, y, 300) || gestosc(x, y, 450) < 6) continue;
        punktOtwarty = [x, y];
      }
      if (punktOtwarty) break;
    }
  }
  let punktOsloniety = null;
  if (osl1 && punktOtwarty) {
    const a0 = Math.atan2(punktOtwarty[1] - osl1.y, punktOtwarty[0] - osl1.x);
    for (let k = 0; k < 12 && !punktOsloniety; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * (Math.PI / 3 + Math.floor(k / 2) * 0.35);
      const x = osl1.x + Math.cos(a) * 900, y = osl1.y + Math.sin(a) * 900;
      if (wolnyOdCelow(x, y, 250) && naLadzie(x, y, 300) && gestosc(x, y, 350) >= 4) punktOsloniety = [x, y];
    }
  }
  const nab = uklad.pozycje.filter((p) => p.rodzaj === 'nabrzeze');
  const srodekNab = nab.length ? nab.reduce((a, p) => { const d = Math.hypot(p.x, p.y); return d < a.d ? { d, p } : a; }, { d: Infinity, p: null }).p : null;
  function punktStyku() {
    const kom = uklad.pozycje.filter((p) => p.rodzaj === 'kompleks');
    const [ou, ov] = uklad.siatka.oczko;
    let best = null, bd = Infinity;
    for (let a = 0; a < kom.length; a++) for (let b = a + 1; b < kom.length; b++) {
      const p = kom[a], q = kom[b];
      if (p.dzielnica !== q.dzielnica) continue;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (Math.abs(d - 3 * ou) > 0.5 && Math.abs(d - 3 * ov) > 0.5) continue;
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, dm = Math.hypot(mx, my);
      if (dm < bd) { bd = dm; best = [mx, my]; }
    }
    return best || [0, 0];
  }
  const miejsca = {
    srodek: [0, 0],
    nabrzeze: srodekNab ? [srodekNab.x - sx * 500, srodekNab.y - sy * 500] : [sx * uklad.brzeg.d * 0.8, sy * uklad.brzeg.d * 0.8],
    trafienia: osl1 && punktOtwarty ? [(osl1.x + punktOtwarty[0]) / 2, (osl1.y + punktOtwarty[1]) / 2] : [0, 0],
    // styk: środek ulicy między dwoma sąsiednimi kompleksami jednej dzielnicy (750 m w u albo 540 m w v), najbliżej
    // środka miasta — kadr z bliska na kładki nad ulicą
    styk: punktStyku(),
    // śródmieście: kapitol z otoczeniem z bliska (co stoi przy celach)
    srodmiescie: (() => { const k = uklad.cele.find((c) => c.kind === 'kapitol'); return k ? [k.x, k.y] : [0, 0]; })(),
    // ccg: zbliżenie na kwartał wież generatora najbliżej środka miasta (środek siatki — średnia wież w promieniu 260 m)
    ccg: (() => {
      const w = uklad.pozycje.filter((p) => p.rodzaj === 'ccg');
      if (!w.length) return [0, 0];
      const p0 = w.reduce((a, p) => (Math.hypot(p.x, p.y) < Math.hypot(a.x, a.y) ? p : a), w[0]);
      const blisko = w.filter((p) => Math.hypot(p.x - p0.x, p.y - p0.y) < 260);
      return [blisko.reduce((s, p) => s + p.x, 0) / blisko.length, blisko.reduce((s, p) => s + p.y, 0) / blisko.length];
    })(),
    // lz: kwartały budowli łączonych najbliżej środka miasta (środek kwartału łączonego najbliżej (0, 0))
    lz: (() => {
      const w = uklad.pozycje.filter((p) => p.rodzaj === 'lz' && (p.lz === 'kwartal' || p.lz === 'landmark'));
      if (!w.length) return [0, 0];
      const p0 = w.reduce((a, p) => (Math.hypot(p.x, p.y) < Math.hypot(a.x, a.y) ? p : a), w[0]);
      return [p0.x, p0.y];
    })(),
    // lz-mega: megabudynek albo centrum najbliżej środka miasta, z otoczeniem
    'lz-mega': (() => {
      const w = uklad.pozycje.filter((p) => p.rodzaj === 'lz' && (p.lz === 'megabudynek' || p.lz === 'centrum'));
      if (!w.length) return [0, 0];
      const p0 = w.reduce((a, p) => (Math.hypot(p.x, p.y) < Math.hypot(a.x, a.y) ? p : a), w[0]);
      return [p0.x, p0.y];
    })(),
    // przegląd: środek lądu miasta (od strony przeciwnej do morza), kilka dzielnic w kadrze
    przeglad: [-sx * uklad.R * 0.12, -sy * uklad.R * 0.12]
  };
  /** Seria trafień (narzędzie zrzutów): otwarty teren, pod osłoną (pochłonięte), dwa razy w emiter osłony. */
  const seria = () => {
    const pkt = [];
    if (punktOtwarty) pkt.push(punktOtwarty);
    if (punktOsloniety) pkt.push(punktOsloniety);
    if (osl1) pkt.push([osl1.x, osl1.y], [osl1.x, osl1.y]);
    return pkt.map(([x, y]) => trafienie(x, y));
  };

  // — rozgrzewka: każda partia i cel z licznikiem ≥ 2 (pipeline z instancjami, pass sceny i cienia)
  function wymusInstancje() {
    const przywroc = [];
    for (const pa of [...partie, ...cele.map((c) => c.pa)]) {
      const c = pa.ig.instanceCount;
      pa.ig.instanceCount = Math.max(2, c);
      przywroc.push(() => { pa.ig.instanceCount = c; });
    }
    return () => { for (const f of przywroc) f(); };
  }

  function stats() {
    let instancje = 0, trojkaty = 0, partieWOknie = 0;
    for (const pa of partie) { instancje += pa.n; trojkaty += pa.n * pa.trojkaty; if (pa.n > 0) partieWOknie++; }
    for (const c of cele) if (c.widoczny) { instancje++; trojkaty += c.trojkaty; partieWOknie++; }
    const obrona = siegeStatus(siege, 0);
    return {
      zestaw, styl, rekord: { radiusKm: rekord.radiusKm, sea: rekord.sea, rot: rekord.rot, seed: rekord.seed, style: rekord.style, capital: rekord.capital },
      ccg: ccg ? { tryb: ccg, tekstury: pamiecTekstur('ccg-') } : null,
      lz: lz ? { liczby: uklad.liczby.lz, modeleSpisu: lz.modele.length, tekstury: pamiecTekstur('lz-') } : null,
      uklad: { liczby: uklad.liczby, pozycje: uklad.pozycje.length, brzeg: uklad.brzeg, aleja: uklad.aleja, kompleksy, zespoly, kwadyAlei: uklad.aleje.length, dzielnice: uklad.dzielnice.map((d) => ({ id: d.id, typ: d.typ, kompleks: d.kompleks, kwartal: d.kwartal, bloki: d.bloki })) },
      okno: { x: okno.x, y: okno.y, R: okno.R, instancje, trojkaty: Math.round(trojkaty), siatkiZInstancjami: partieWOknie, lampy: liczbaLamp },
      partie: partie.length, cele: cele.map((c) => ({ id: c.id, kind: c.kind, plik: c.plik, x: Math.round(c.x), y: Math.round(c.y), stan: c.stan, widoczny: c.widoczny, lampy: c.bm.n })),
      stany: { uszkodzone: stanPozycji.reduce((s, v) => s + (v === 1), 0), zniszczone: stanPozycji.reduce((s, v) => s + (v === 2), 0) },
      obrona, trafienia: siege.hits.length, miejsca,
      palety: palety.map((p) => ({ styl: p.styl, modele: p.modele.length }))
    };
  }

  /** Tekst stanu obrony (panel strony). */
  function opisObrony() {
    const o = siegeStatus(siege, 0);
    return `baterie ${o.batteries[0]}/${o.batteries[1]} · osłony ${o.shields[0]}/${o.shields[1]} · bazy ${o.bases[0]}/${o.bases[1]} · desant ${o.landingOpen ? 'OTWARTY' : 'zamknięty'}`;
  }

  /**
   * Lot Bellatorem, etap 2: pozycja `i` układu schowana (true) albo z powrotem (false) — instancja znika z partii przy
   * przeliczeniu okna w najbliższej `klatka` (przed rysunkiem tej samej klatki, razem z wokselami).
   */
  function ukryj(i, tak = true) {
    const v = tak ? 1 : 0;
    if (ukryte[i] === v) return;
    ukryte[i] = v;
    oknoBrudne = true;          // przeliczenie raz, w najbliższej `klatka` (AGENT przy `oknoBrudne`)
  }
  /** Plik modelu pozycji układu (partia klocków) albo null. */
  const plikPozycji = (i) => (partiaPozycji[i] >= 0 ? partie[partiaPozycji[i]].nazwa : null);

  return {
    zestaw, styl, rekord, uklad, okno, grupa, grunt, morze, aleje, partie, cele, miejsca, palety,
    klatka, wypelnijOkno, ustawOkno, przeglad: PRZEGLAD, trafienie, odbuduj, seria, wymusInstancje, stats, opisObrony,
    celWgId, promienRodzaju: PROMIEN_RODZAJU, rodzaje: RODZAJE_KLOCKOW,
    // lot Bellatorem, etap 2 (zniszczenia na wokselach): modele (geometria, raport, materiał, tekstury), plik pozycji, chowanie instancji
    modele: modeleGeo, tekstury: (n) => wczytane.get(n)?.tekstury ?? null, plikPozycji, ukryj, czyUkryta: (i) => ukryte[i] === 1, poOknie
  };
}
