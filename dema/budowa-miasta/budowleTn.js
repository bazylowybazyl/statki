// Budowa miasta — BUDOWLE UMOWY `tn-1` (nasz generator budynków, 2026-12-08): wczytanie `<nazwa>.glb` (węzły `lod0` — model
// z bliska, `lod1` — bryła daleka) i `<nazwa>.json` z `dema/budynki-miasta/tn2/`, geometria partii dla wspólnego materiału
// (`materialTn.js`). Atrybuty upakowane (`upakuj`: uv / _rola / _par — jeden bufor float32, color — unorm8, uv1 — unorm16) —
// z pozycją, normalną i rekordem instancji to 6 buforów wierzchołków (limit 8 na pipeline, pułapka three r183). Wszystkie
// budowle, oba poziomy i bryły zastępcze mają ten sam układ atrybutów → jeden pipeline sceny i jeden cienia na cały zestaw.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MA_PASAZ, ROLA_SZYBY, jestTafla, kluczTafli, oznaczTafle, szybaZWnetrzem } from './szkloMiasta.js';
import { MNOZNIK_RUCHU, zarejestrujRuchyTn } from './ruchTn.js';

export const KATALOG_TN2 = '/dema/budynki-miasta/tn2';
const REKORD = 8;
/** Układ danych pośrednich (przed upakowaniem): nazwa → [przesunięcie, składowe]; 13 liczb na wierzchołek. */
const UKLAD = Object.freeze({ uv: [0, 2], uv1: [2, 2], color: [4, 4], _rola: [8, 2], _par: [10, 3] });
const KROK = 13;
const _m = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _v = new THREE.Vector3();
let _bajty = 0;

/** Pamięć geometrii budowli tn-1 na karcie [MB] (wierzchołki + indeksy, bez rekordów instancji). */
export function pamiecBudowliTn() { return +(_bajty / 1048576).toFixed(1); }

/**
 * Role, w których materiał rozróżnia dół i górę tafli: rolety, poprzeczka okna, wnętrza sklepów, znaki, klamki drzwi. Eksport glTF odwraca
 * `v` drugiego UV, a materiał liczy taflę od dołu. Modele ze znacznikiem `uv1_v: 'w-gore'` w JSON-ie mają `v` już dobrze.
 */
const ROLE_TAFLI = new Set([4, 5, 12, 13, 16, 17, 22, 23, 24, 25, 28, 31]);   // okno, okno-klatka, szklo, drzwi, ekran, szyld, witryna, okno-biuro, zar, para, szklo-hali, szyba
/** Stawia tafle na nogi w danych pośrednich `st` (`KROK` liczb na wierzchołek). Zwraca liczbę zmienionych wierzchołków. */
export function prostujTafle(st, n, raport) {
  if (raport?.uv1_v === 'w-gore') return 0;
  let ile = 0;
  for (let k = 0; k < n; k++) { const o = k * KROK; if (ROLE_TAFLI.has(Math.round(st[o + UKLAD._rola[0]]) % 32)) { st[o + UKLAD.uv1[0] + 1] = 1 - st[o + UKLAD.uv1[0] + 1]; ile++; } }
  return ile;
}

/** Geometria z siatki glTF (Y w górę) w układzie Blendera (Z w górę) jak `scalGeometrie`: pozycja, normalna, bufor przeplatany, indeksy. */
export function geometria(mesh, ruchOd = null, raport = null, galeria = false) {
  const g = mesh.geometry;
  _m.makeRotationX(Math.PI / 2).multiply(mesh.matrixWorld);
  _n3.getNormalMatrix(_m);
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), n = P.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), st = new Float32Array(n * KROK);
  for (let k = 0; k < n; k++) {
    _v.set(P.getX(k), P.getY(k), P.getZ(k)).applyMatrix4(_m); pos[k * 3] = _v.x; pos[k * 3 + 1] = _v.y; pos[k * 3 + 2] = _v.z;
    _v.set(N.getX(k), N.getY(k), N.getZ(k)).applyMatrix3(_n3).normalize(); nor[k * 3] = _v.x; nor[k * 3 + 1] = _v.y; nor[k * 3 + 2] = _v.z;
  }
  for (const [nazwa, [o, s]] of Object.entries(UKLAD)) {
    const A = g.getAttribute(nazwa);
    if (!A) throw new Error(`brak atrybutu ${nazwa} (umowa tn-1)`);
    if (A.isInterleavedBufferAttribute || A.itemSize !== s) {
      for (let k = 0; k < n; k++) for (let c = 0; c < s; c++) st[k * KROK + o + c] = A.getComponent(k, c);
      continue;
    }
    // szybko: tablica wprost (atrybut znormalizowany — skala typu: COLOR_0 z eksportera Blendera to uint16)
    const a = A.array, sk = !A.normalized ? 1 : a instanceof Uint16Array ? 1 / 65535 : a instanceof Uint8Array ? 1 / 255 : 1;
    for (let k = 0, i = 0; k < n; k++) { const d = k * KROK + o; for (let c = 0; c < s; c++, i++) st[d + c] = a[i] * sk; }
  }
  prostujTafle(st, n, raport);
  // części ruchome: numer ruchu w modelu (`_ruch`) → numer w tablicy strony, dopisany do pola roli (`ruchTn.js`)
  const ruch = ruchOd === null ? null : g.getAttribute('_ruch');
  if (ruch) for (let k = 0; k < n; k++) { const r = Math.round(ruch.getX(k)); if (r) st[k * KROK + UKLAD._rola[0]] += MNOZNIK_RUCHU * (ruchOd + r); }
  const I = g.index;
  // PARA (rola 25, umowa § 10a) — przezroczysta, rysuje ją osobny materiał (`materialTnPara`): jej trójkąty idą do osobnego
  // indeksu na TYCH SAMYCH atrybutach (bez kopii wierzchołków); reszta budowli — bez nich
  let nPary = 0, nSzyb = 0;
  // SZYBY Z WNĘTRZEM stoją na końcu wspólnego indeksu: ściany rysują wszystko przed nimi, szyby osobny przezroczysty rysunek
  // reszty, a dawne szkło cały indeks jednym rysunkiem. Przełączenie to sam zakres rysowania (`synchPara` w `budynki3D.js`).
  const szyba = (v) => szybaZWnetrzem(Math.round(st[v * KROK + 8]) % 32, st[v * KROK + 10], st[v * KROK + 11], galeria);
  for (let k = 0; k < I.count; k += 3) if (Math.round(st[I.getX(k) * KROK + 8]) % 32 === ROLA_PARY) nPary += 3; else if (szyba(I.getX(k))) nSzyb += 3;
  const Ix = n < 65536 ? Uint16Array : Uint32Array;
  const idx = new Ix(I.count - nPary), idxP = nPary ? new Ix(nPary) : null;
  for (let k = 0, a = 0, b = 0, c = idx.length - nSzyb; k < I.count; k += 3) {
    const para = nPary && Math.round(st[I.getX(k) * KROK + 8]) % 32 === ROLA_PARY, sz = nSzyb && !para && szyba(I.getX(k));
    for (let j = 0; j < 3; j++) { if (para) idxP[b++] = I.getX(k + j); else if (sz) idx[c++] = I.getX(k + j); else idx[a++] = I.getX(k + j); }
  }
  oznaczTafle(pos, st, idx, { krok: KROK, uv: 2, rola: 8 });
  const geo = upakuj(pos, nor, st, n, idx);
  if (nSzyb) geo.userData.szyby = { od: idx.length - nSzyb, ile: nSzyb };
  // wysokość bez obłoku pary (granica kamery 3D: kominy, nie para — przez obłok kamera może przelecieć)
  if (nPary) { let h = 0; for (let k = 0; k < idx.length; k++) h = Math.max(h, pos[idx[k] * 3 + 2]); geo.userData.hBezPary = h; }
  return { geo, trojkaty: idx.length / 3, wierzcholki: n, para: idxP ? { geo: geometriaPary(geo, idxP), trojkaty: nPary / 3 } : null };
}

/** Rola `para` w palecie (umowa § 10a). */
export const ROLA_PARY = 25;
/** Geometria pary: atrybuty budowli (te same obiekty — jeden bufor na karcie), własny indeks. */
function geometriaPary(geo, idx) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  _bajty += idx.byteLength;
  return g;
}

/**
 * UPAKOWANIE na kartę (60 B na wierzchołek zamiast 76): pozycja i normalna float32, bufor float32 [uv (metry), _rola, _par]
 * (7 liczb), barwa z AO — unorm8 × 4, UV modułu — unorm16 × 2. Budowle i bryły zastępcze mają TEN SAM układ (jeden pipeline).
 */
function upakuj(pos, nor, st, n, idx) {
  const fl = new Float32Array(n * 7), kol = new Uint8Array(n * 4), u1 = new Uint16Array(n * 2);
  const c8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255))), c16 = (x) => Math.max(0, Math.min(65535, Math.round(x * 65535)));
  for (let k = 0; k < n; k++) {
    const o = k * KROK, f = k * 7;
    fl[f] = st[o]; fl[f + 1] = st[o + 1]; fl[f + 2] = st[o + 8]; fl[f + 3] = st[o + 9]; fl[f + 4] = st[o + 10]; fl[f + 5] = st[o + 11]; fl[f + 6] = st[o + 12];
    u1[k * 2] = c16(st[o + 2]); u1[k * 2 + 1] = c16(st[o + 3]);
    kol[k * 4] = c8(st[o + 4]); kol[k * 4 + 1] = c8(st[o + 5]); kol[k * 4 + 2] = c8(st[o + 6]); kol[k * 4 + 3] = c8(st[o + 7]);
  }
  return zlozGeometrie({ pos, nor, fl, kol, u1, idx });
}

/** Geometria z gotowych tablic karty (z `upakuj` albo z wątku pobocznego). */
function zlozGeometrie({ pos, nor, fl, kol, u1, idx }) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const ib = new THREE.InterleavedBuffer(fl, 7);
  geo.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 0));
  geo.setAttribute('_rola', new THREE.InterleavedBufferAttribute(ib, 2, 2));
  geo.setAttribute('_par', new THREE.InterleavedBufferAttribute(ib, 3, 4));
  geo.setAttribute('color', new THREE.BufferAttribute(kol, 4, true));
  geo.setAttribute('uv1', new THREE.BufferAttribute(u1, 2, true));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  _bajty += pos.byteLength + nor.byteLength + fl.byteLength + kol.byteLength + u1.byteLength + idx.byteLength;
  return geo;
}

/**
 * Spis budowli w katalogu (`spis.json` pisze eksport: { umowa: 'tn-1', modele: [nazwa…] }) — strona pyta tylko o budowle ze
 * spisu (brakujący plik serwer dev oddaje jako `index.html` gry, ~0,6 s na zapytanie). Brak spisu → null (pytanie o wszystkie).
 */
export async function spisBudowliTn({ katalog = KATALOG_TN2, pliki = SPISY_TN2 } = {}) {
  // spisy: `spis.json` (mieszkaniówka, handel) i osobny `spis-przemysl.json` (fabryki, umowa § 10) — suma; brak pierwszego → null
  const zbior = new Set();
  for (const [i, plik] of pliki.entries()) {
    try {
      const o = await fetch(`${katalog}/${plik}`);
      if (!o.ok) { if (i === 0) return null; continue; }
      const s = await o.json();
      if (!(s && s.umowa === 'tn-1' && Array.isArray(s.modele))) { if (i === 0) return null; continue; }
      for (const n of s.modele) zbior.add(n);
    } catch { if (i === 0) return null; }
  }
  return zbior;
}
/** Spisy budowli w katalogu tn2 (pierwszy obowiązkowy; `spis-osobne.json` — budowle osobne, `scripts/blender/budowle_osobne_tn.py`). */
export const SPISY_TN2 = Object.freeze(['spis.json', 'spis-przemysl.json', 'spis-osobne.json']);

/** Wczytuje budowlę: { raport, lod0: { geo, trojkaty, wierzcholki }, lod1: { … } }. */
export async function wczytajBudowleTn(nazwa, { katalog = KATALOG_TN2 } = {}) {
  const odp = await fetch(`${katalog}/${nazwa}.json`);
  if (!odp.ok) throw new Error(`brak raportu ${katalog}/${nazwa}.json (HTTP ${odp.status})`);
  const raport = await odp.json();
  if (raport.umowa !== 'tn-1') throw new Error(`${nazwa}: umowa ${raport.umowa}, oczekiwana tn-1`);
  const gltf = await new GLTFLoader().loadAsync(`${katalog}/${nazwa}.glb`);
  gltf.scene.updateMatrixWorld(true);
  const wezly = {};
  gltf.scene.traverse((o) => { if (o.isMesh && (o.name === 'lod0' || o.name === 'lod1')) wezly[o.name] = o; });
  if (!wezly.lod0 || !wezly.lod1) throw new Error(`${nazwa}: brak węzła lod0 albo lod1`);
  const ruchOd = zarejestrujRuchyTn(raport);
  const galeria = MA_PASAZ.test(nazwa);
  return { raport, ruchOd, lod0: geometria(wezly.lod0, ruchOd, raport, galeria), lod1: geometria(wezly.lod1, ruchOd, raport, galeria) };
}

let watekTuz = null, nrTuz = 0;
const zadaniaTuz = new Map();
/** Poziom „tuż przy” z osobnej paczki (`raport.blisko.plik`, format `paczkaTn.js`): ten sam układ atrybutów i te same numery ruchu co `lod0`. */
export async function wczytajTuzTn(raport, ruchOd, { katalog = KATALOG_TN2, podzial = null } = {}) {
  const plik = raport.blisko.plik, adres = new URL(plik.startsWith('/') ? plik : `${katalog}/${plik}`, globalThis.location.href).href;
  if (!watekTuz) {
    watekTuz = new Worker(new URL('./tuzTn.worker.js', import.meta.url), { type: 'module', name: 'budowle-z-bliska' });
    watekTuz.onmessage = ({ data }) => { const z = zadaniaTuz.get(data.nr); zadaniaTuz.delete(data.nr); if (z) { if (data.blad) z.zle(new Error(data.blad)); else z.ok(data.t); } };
    watekTuz.onerror = (e) => { const b = new Error(`wątek modeli z bliska: ${e.message || 'nie wstał'}`); for (const z of zadaniaTuz.values()) z.zle(b); zadaniaTuz.clear(); watekTuz.terminate(); watekTuz = null; };
  }
  const t = await new Promise((ok, zle) => { const nr = ++nrTuz; zadaniaTuz.set(nr, { ok, zle }); watekTuz.postMessage({ nr, adres, ruchOd, mnoznik: MNOZNIK_RUCHU, podzial }); });
  const geo = zlozGeometrie(t);
  Object.assign(geo.userData, t.opis);
  const bajty = t.pos.byteLength + t.nor.byteLength + t.fl.byteLength + t.kol.byteLength + t.u1.byteLength + t.idx.byteLength + (t.para ? t.para.byteLength : 0);
  return { geo, trojkaty: t.trojkaty, wierzcholki: t.wierzcholki, mb: bajty / 1048576, para: t.para ? { geo: geometriaPary(geo, t.para), trojkaty: t.para.length / 3 } : null, podzial: t.podzial };
}

/** Bufory geometrii na kartę po jednym na klatkę: 17 MB naraz to szarpnięcie. Bez `renderer` robi to three przy pierwszym rysunku. */
export async function wyslijPorcjami(renderer, geo) {
  const A = renderer?._attributes, g = geo.attributes;
  if (!A) return;
  for (const [a, typ] of [[g.position, 1], [g.normal, 1], [g.uv, 1], [g.color, 1], [g.uv1, 1], [geo.index, 2]]) {      // 1 — wierzchołki, 2 — indeks (`AttributeType`)
    A.update(a, typ);
    await new Promise((ok) => requestAnimationFrame(ok));
  }
}

/** Zwolniona geometria poziomu „tuż przy” schodzi z licznika pamięci. */
export function zwolnionoTuz(mb) { _bajty -= mb * 1048576; }

/**
 * BRYŁA ZASTĘPCZA elementu bez modelu (elementy głębokie i szeregowce Terra Novy — do czasu budowli z generatora): ten sam
 * układ atrybutów co budowla `tn-1` (wspólny materiał, jeden pipeline). Ściany z okładziny z pasami okien na kondygnacjach
 * (okna z id — nocą świecą jak w budowlach), dach z płyt, płyta chodnika pod rzutem. `e` = { typ: 'kw' | 'wp' | 'dw' | 'os' |
 * 'sz', dl, gl, h } [m]; początek = środek rzutu na gruncie (jak element katalogu).
 */
export function brylaZastepczaTn(e) {
  const P = [], N = [], S = [], I = [];
  const OKL = [0.97 * 0.5, 0.88 * 0.5, 0.72 * 0.5], DACH = [1.1 * 0.25, 1.05 * 0.25, 0.95 * 0.25], NAW = [0.9 * 0.25, 0.88 * 0.25, 0.84 * 0.25], RAMA = [0.07 * 0.5, 0.075 * 0.5, 0.085 * 0.5];
  let id = 1;
  /** Czworokąt a b c d (CCW z zewnątrz): normalna n, uv w metrach (s, t), uv1, kolor rgb + AO (dół / góra), rola, id, par. */
  const quad = (a, b, c, d, n, uvm, uv1, kol, ao, rola, nr, par) => {
    const v0 = P.length / 3;
    if (jestTafla(rola)) rola += kluczTafli((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2);
    [a, b, c, d].forEach((p, k) => {
      P.push(...p); N.push(...n);
      S.push(uvm[k][0], uvm[k][1], uv1[k][0], uv1[k][1], kol[0], kol[1], kol[2], ao[k], rola, nr, par[0], par[1], par[2]);
    });
    I.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
  };
  const U01 = [[0, 0], [1, 0], [1, 1], [0, 1]];
  /** Prostopadłościan x0..x1 × y0..y1 × z0..z1: cztery ściany z pasami okien (piętra co 3,4 m od z0 + h0) i dach. */
  const blok = (x0, x1, y0, y1, z0, z1, h0 = 4.8) => {
    const sciany = [[[x0, y0], [x1, y0], [0, -1, 0]], [[x1, y0], [x1, y1], [1, 0, 0]], [[x1, y1], [x0, y1], [0, 1, 0]], [[x0, y1], [x0, y0], [-1, 0, 0]]];
    for (const [[ax, ay], [bx, by], n] of sciany) {
      const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
      quad([ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1], n, [[0, z0], [L, z0], [L, z1], [0, z1]], U01, OKL, [0.72, 0.72, 1, 1], 0, 0, [0, 0, 0]);
      const przesla = Math.max(1, Math.round(L / 3.4)), w = L / przesla;
      for (let z = z0 + h0; z + 2.4 < z1 - 0.6; z += 3.4) {
        for (let k = 0; k < przesla; k++) {
          const s0 = k * w + 0.45, s1 = (k + 1) * w - 0.45, zt = z + 1.9, o = 0.04;
          const p = (s, zz) => [ax + ux * s + n[0] * o, ay + uy * s + n[1] * o, zz];
          quad(p(s0, z + 0.5), p(s1, z + 0.5), p(s1, zt), p(s0, zt), n, [[s0, z], [s1, z], [s1, zt], [s0, zt]], U01, RAMA, [0.9, 0.9, 1, 1], 4, id++, [s1 - s0, zt - z - 0.5, 2]);
        }
      }
    }
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], U01, DACH, [1, 1, 1, 1], 6, 0, [0, 0, 0]);
  };
  /**
   * HANDEL (umowa § 9) na ścianach prostopadłościanu: w parterze witryny (rola 22, sklep na dwa przęsła, wnętrze z haszu),
   * nad nimi szyldy co drugie przęsło (17), ciąg neonu na całej ścianie (18–21, barwa i tryb z haszu), wyżej pas ekranu
   * (16) na środkowych 60% dłuższych ścian. `boki` — które ściany (0 front −y, 1 +x, 2 +y, 3 −x).
   */
  let nrH = 0;
  const handel = (x0, x1, y0, y1, z0, boki = [0, 1, 2, 3], ekranWys = 2.8) => {
    const sciany = [[[x0, y0], [x1, y0], [0, -1, 0]], [[x1, y0], [x1, y1], [1, 0, 0]], [[x1, y1], [x0, y1], [0, 1, 0]], [[x0, y1], [x0, y0], [-1, 0, 0]]];
    const dl = Math.max(x1 - x0, y1 - y0);
    for (const b of boki) {
      const [[ax, ay], [bx, by], n] = sciany[b];
      const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
      const p = (s, zz, o) => [ax + ux * s + n[0] * o, ay + uy * s + n[1] * o, zz];
      const q = (s0, s1, z0q, z1q, o, rola, nr, par, kol = RAMA) => quad(p(s0, z0q, o), p(s1, z0q, o), p(s1, z1q, o), p(s0, z1q, o), n, [[s0, z0q], [s1, z0q], [s1, z1q], [s0, z1q]], U01, kol, [1, 1, 1, 1], rola, nr, par);
      const przesla = Math.max(1, Math.round(L / 3.6)), w = L / przesla;
      let sklep = 0;
      for (let k = 0; k < przesla; k++) {
        if (k % 2 === 0) sklep = id++;
        const wnetrze = (sklep * 7 + nrH) % 4;
        q(k * w + 0.12, (k + 1) * w - 0.12, z0 + 0.25, z0 + 3.55, 0.05, 22, sklep, [w - 0.24, 3.3, wnetrze]);
        if (k % 2 === 0) {
          // szyld nad wejściem sklepu (środek sklepu, do 2,8 m szerokości); co trzeci okrągły
          const sc = (k + (k + 1 < przesla ? 1 : 0.5)) * w, pol = Math.min(1.4, w * 0.6), okragly = sklep % 3 === 0;
          const pw = okragly ? 0.42 : pol;
          q(sc - pw, sc + pw, z0 + 3.66, okragly ? z0 + 4.5 : z0 + 4.4, 0.12, 17, id++, [2 * pw, okragly ? 0.84 : 0.74, okragly ? 1 : 0]);
        }
      }
      const rolaNeonu = 18 + ((nrH + Math.round(dl)) % 4);
      q(0.2, L - 0.2, z0 + 4.6, z0 + 4.74, 0.14, rolaNeonu, id++, [L - 0.4, 1, nrH % 2]);
      if (L >= dl * 0.7 && L > 14) {
        const s0 = L * 0.2, s1 = L * 0.8, nr = id++;
        q(s0, s1, z0 + 5.1, z0 + 5.1 + ekranWys, 0.16, 16, nr, [s1 - s0, ekranWys, (nr + nrH) % 3]);
        q(s0 - 0.1, s1 + 0.1, z0 + 5.0, z0 + 5.08, 0.17, 18 + ((nrH + Math.round(dl) + 2) % 4), id++, [s1 - s0 + 0.2, 1, 1]);
      }
      nrH++;
    }
  };
  const hx = e.dl / 2 - 2.6, hy = e.gl / 2 - 2.6, h = e.h;
  // płyta chodnika pod rzutem
  quad([-e.dl / 2 + 0.15, -e.gl / 2 + 0.15, 0.05], [e.dl / 2 - 0.15, -e.gl / 2 + 0.15, 0.05], [e.dl / 2 - 0.15, e.gl / 2 - 0.15, 0.05], [-e.dl / 2 + 0.15, e.gl / 2 - 0.15, 0.05],
    [0, 0, 1], [[-e.dl / 2, -e.gl / 2], [e.dl / 2, -e.gl / 2], [e.dl / 2, e.gl / 2], [-e.dl / 2, e.gl / 2]], U01, NAW, [0.8, 0.8, 0.8, 0.8], 7, 0, [0, 0, 0]);
  if (e.typ === 'kw') {
    const s = 14;          // skrzydła wokół dziedzińca
    blok(-hx, hx, -hy, -hy + s, 0.05, h); blok(-hx, hx, hy - s, hy, 0.05, h);
    blok(-hx, -hx + s, -hy + s, hy - s, 0.05, h - 3.4); blok(hx - s, hx, -hy + s, hy - s, 0.05, h - 3.4);
  } else if (e.typ === 'wp') {
    blok(-hx, hx, -hy, hy, 0.05, 12); blok(-12, 12, -11, 11, 12, h, 3.0);
  } else if (e.typ === 'dw') {
    blok(-hx, hx, -hy, hy, 0.05, 8); blok(-hx + 3, -hx + 20, -8, 9, 8, h * 0.68, 3.0); blok(hx - 22, hx - 3, -9, 10, 8, h, 3.0);
  } else if (e.typ === 'os') {
    blok(-hx, hx, -hy, hy, 0.05, 6);
    blok(-hx + 4, -hx + 44, -hy + 4, -hy + 20, 6, h * 0.55, 3.0); blok(-hx + 4, -hx + 20, -hy + 26, hy - 4, 6, h * 0.7, 3.0);
    blok(hx - 26, hx - 4, hy - 26, hy - 4, 6, h, 3.0);
  } else if (e.typ === 'pg') {
    // pierzeja głęboka: skrzydło od ulicy i od podwórza (po 18 m) spięte jednym bokiem (układ U / L generatora)
    blok(-hx, hx, -hy, -hy + 18, 0.05, h); blok(-hx, hx, hy - 18, hy, 0.05, h - 3.4); blok(-hx, -hx + 14, -hy + 18, hy - 18, 0.05, h - 3.4);
  } else if (e.typ === 'hz' || e.typ === 'hs') {
    // handel przy ulicy: blok 18 m (rząd sklepików 14 m, 1–2 kondygnacje) od frontu, handel na froncie i bokach
    const y0 = -e.gl / 2 + 2.45, g = e.typ === 'hs' ? 14 : 18;
    blok(-hx, hx, y0, y0 + g, 0.05, h, e.typ === 'hs' ? 4.8 : 8.2); handel(-hx, hx, y0, y0 + g, 0.05, [0, 1, 3], e.typ === 'hs' ? 1.6 : 2.8);
  } else if (e.typ === 'hp' || e.typ === 'hm' || e.typ === 'hg') {
    // pawilon / supermarket / galeria: jedna bryła na rzucie, handel dookoła
    blok(-hx, hx, -hy, hy, 0.05, h, e.typ === 'hg' ? 8.2 : h); handel(-hx, hx, -hy, hy, 0.05, [0, 1, 2, 3], e.typ === 'hp' ? 1.4 : 3.2);
  } else if (e.typ === 'hw' || e.typ === 'hc') {
    // wieża z galerią w podium / centrum: podium handlu, nad nim wieża (centrum — trzy)
    blok(-hx, hx, -hy, hy, 0.05, 11, 11); handel(-hx, hx, -hy, hy, 0.05, [0, 1, 2, 3], 3.6);
    if (e.typ === 'hw') blok(-12, 12, -11, 11, 11, h, 3.0);
    else { blok(-hx + 6, -hx + 30, -hy + 6, -hy + 28, 11, h, 3.0); blok(hx - 30, hx - 6, -hy + 6, -hy + 28, 11, h * 0.75, 3.0); blok(-14, 14, hy - 30, hy - 6, 11, h * 0.6, 3.0); }
  } else if (e.typ === 'fk' || e.typ === 'fh' || e.typ === 'fz') {
    // fabryka (umowa § 10) do czasu wczytania budowli: plac (nawierzchnia 0,12 m — jak plac budowli), hala w tylnej części działki, komin przy hali
    quad([-hx, -hy, 0.12], [hx, -hy, 0.12], [hx, hy, 0.12], [-hx, hy, 0.12], [0, 0, 1], [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]], U01, NAW, [0.9, 0.9, 0.9, 0.9], 7, 0, [0, 0, 0]);
    const hh = e.typ === 'fk' ? 16 : e.typ === 'fh' ? 30 : 13, gl = e.gl * 0.55;
    blok(-hx + 3, hx - 3, hy - gl, hy - 3, 0.12, hh, hh);
    const kr = e.typ === 'fk' ? 3.2 : 2.2, kx = hx * 0.45, ky = hy - gl * 0.5;
    blok(kx - kr, kx + kr, ky - kr, ky + kr, hh, Math.min(e.h - 14, hh + 30), 1e3);
  } else {
    // szeregowce: domy po ~8 m wzdłuż frontu, front 2,45 m za krawędzią rzutu, głębokość 12 m, różne wysokości
    const y0 = -e.gl / 2 + 2.45, y1 = y0 + 12, nd = Math.max(2, Math.round((2 * hx) / 8)), w = (2 * hx) / nd;
    for (let k = 0; k < nd; k++) blok(-hx + k * w, -hx + (k + 1) * w - 0.2, y0, y1, 0.05, h - (k % 3) * 1.2, 3.6);
  }
  const n = P.length / 3;
  const geo = upakuj(new Float32Array(P), new Float32Array(N), new Float32Array(S), n, n < 65536 ? new Uint16Array(I) : new Uint32Array(I));
  return { geo, trojkaty: I.length / 3, wierzcholki: n };
}

/**
 * BRYŁA PARY do rozgrzewki materiału pary (`materialTnPara`): mały stożek z rolą 25 w układzie atrybutów budowli — partia
 * stoi w scenie od startu (bez egzemplarzy), więc pipeline pary jest gotowy, zanim przyjdą fabryki.
 */
export function brylaParyTn() {
  const P = [], N = [], S = [], I = [];
  const n = 12, h = 10, r0 = 1, r1 = 3;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    for (const [r, z, v] of [[r0, 0, 0], [r1, h, 1]]) {
      P.push(c * r, s * r, z); N.push(c, s, 0.2);
      S.push(a * r, z, k / n, v, 0.5, 0.5, 0.5, 1, ROLA_PARY, 1, h, r0, 1);
    }
    if (k < n) { const b = k * 2; I.push(b, b + 2, b + 3, b, b + 3, b + 1); }
  }
  const nv = P.length / 3;
  const geo = upakuj(new Float32Array(P), new Float32Array(N), new Float32Array(S), nv, new Uint16Array(I));
  return { geo, trojkaty: I.length / 3, wierzcholki: nv };
}

/** Tafla szyby z wnętrzem do rozgrzewki jej materiału (`materialTn(…, { szyby: true })`), jak `brylaParyTn` dla pary. */
export function brylaSzybyTn() {
  const P = [], N = [], S = [];
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(u * 4, v * 4, 3); N.push(0, 0, 1); S.push(u * 4, v * 4, u, v, 0.5, 0.5, 0.5, 1, ROLA_SZYBY + kluczTafli(2, 2, 3), 1, 4, 4, 2); }
  const geo = upakuj(new Float32Array(P), new Float32Array(N), new Float32Array(S), 4, new Uint16Array([0, 1, 2, 0, 2, 3]));
  return { geo, trojkaty: 2, wierzcholki: 4 };
}

/**
 * Rekordy partii `pa` pod drugim rysunkiem `S` = { mesh, ig, bufor } (szyby, para). Po powiększeniu partii bufor jest nowy, a wtedy siatka dostaje NOWĄ
 * geometrię: three r183 poznaje zmianę po `attribute.id`, którego `InterleavedBufferAttribute` nie ma, więc podmiana atrybutu w tej samej geometrii
 * zostawiała rysunek przy starym, za małym buforze i karta odrzucała całą klatkę. Dawna geometria bez `dispose()`: zabrałoby wspólne bufory modelu.
 */
export function podepnijRekordy(S, pa) {
  if (S.bufor === pa.bufor) return;
  const ig = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(S.ig.attributes)) ig.setAttribute(k, a);
  for (const k of ['iBmA', 'iBmB', 'iBmC']) { const a = pa.ig.getAttribute(k); if (a) ig.setAttribute(k, a); }
  ig.setIndex(S.ig.index); ig.setDrawRange(S.ig.drawRange.start, S.ig.drawRange.count);
  S.ig = S.mesh.geometry = ig; S.bufor = pa.bufor;
}

/** Partia instancji na geometrii budowli (jak `utworzPartie` w `miasto.js`, z wszystkimi atrybutami geometrii). */
export function utworzPartieTn(baza, cap, material, nazwa, bm, giecie = true) {
  const rek = giecie ? REKORD + 4 : REKORD;
  const ig = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(baza.attributes)) ig.setAttribute(k, a);
  ig.setIndex(baza.index);
  const dane = new Float32Array(Math.max(2, cap) * rek);
  const bufor = new THREE.InstancedInterleavedBuffer(dane, rek, 1);
  ig.setAttribute('iBmA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
  ig.setAttribute('iBmB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
  if (giecie) ig.setAttribute('iBmC', new THREE.InterleavedBufferAttribute(bufor, 4, 8));
  ig.instanceCount = 0;
  const mesh = new THREE.Mesh(ig, material);
  mesh.name = nazwa;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.bm = bm;
  return { mesh, ig, dane, bufor, cap: Math.max(2, cap), n: 0, rek };
}
