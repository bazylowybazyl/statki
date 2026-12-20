#!/usr/bin/env node
// ============================================================
// MODELE MYŚLIWCÓW I BOMBOWCÓW Z BLENDERA → DANE BRYŁ RODZAJÓW OBRAZU 3D MYŚLIWCÓW (assets/fighters3d/<rodzaj>.bin).
//
// Reguła `mysliwce`, „Obraz 3D” (KONTRAKT GEOMETRII RODZAJU, src/3d/fighters/fighters.tsl.js). Źródło: eksporty sesji
// Blendera `.tmp/blender/male-maszyny-tn/eksport/<maszyna>/<maszyna>.glb` (+ raport.json; tylko czytane). Układ eksportu
// = układ kontraktu: Blender +X dziób, +Y lewa burta, +Z góra, 1 j. = 1 j. gry; w GLB +Y w górę (x_gltf = x,
// y_gltf = z, z_gltf = −y). Kroki:
//   1. scena → trójkąty w układzie kontraktu; klapy luku (`detal__klapa-*`, w pliku otwarte) ZAMKNIĘTE (obrót węzła
//      wokół zawiasu = 0); bez naklejek (płaszczyzny z teksturą — tekstur w materiale myśliwców nie ma) i bez drobnicy
//      (`detal__drobnica` — kilkaset trójkątów, na ekranie gry niewidoczna);
//   2. część kontraktu z materiału i obiektu (MAPA_CZESCI niżej) i ton płyty z `COLOR_0.r` (ton −1…1 → 0…1; 0,5 =
//      obojętny) — średnia trójkąta, w 16 poziomach;
//   3. orientacja ścian jak w narzędziu okrętów (`orientuj`: bryła zamknięta o ujemnej objętości odwrócona, otwarta —
//      kopia tyłem; materiały eksportu są dwustronne, obraz myśliwców rysuje jedną stronę);
//   4. bez geometrii niewidocznej z żadnego kierunku (programowy bufor głębi z 96 kierunków — wnętrze, bomby w
//      zamkniętym luku);
//   5. odchudzenie do budżetu rodzaju (meshoptimizer; dysze i lampy bez odchudzania), normalne od nowa z kątem
//      załamania 40°;
//   6. środek obrysu z góry w (0, 0) (tam leżał środek sprite'a roli); `radius` = promień roli × (największy wymiar
//      modelu z góry / największy wymiar dawnego sprite'a roli) — maszyna zajmuje na ekranie tyle co dawny sprite.
// Wynik: `assets/fighters3d/<rodzaj>.bin` (format niżej, parser `parseFighterModel` w src/3d/fighters/fighterModels.js) i
// opis `assets/fighters3d/modele.json` (źródło, data eksportu, trójkąty, promień, wymiary, części).
//
// Użycie:  node scripts/mysliwce-glb-gry.mjs [rodzaj…] [--zrodlo=<katalog eksport>] [--podglad=<katalog na PNG>]
//   domyślne źródło: <repo>/.tmp/blender/male-maszyny-tn/eksport (w worktree — podaj katalog z głównego folderu).
// Po zmianie modelu w Blenderze: eksport w sesji Blendera → to narzędzie → testy `tests/fighterModels.test.mjs`.
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer';
import {
  akcesor, czytajGlb, kierunkiSfery, macierzWezla, normalneZalamania, orientuj, razy, spawaj, widoczne, zapiszPng
} from './statki-glb-gry.mjs';
import { FIGHTER_PART as P } from '../src/3d/fighters/fighters.tsl.js';
import { FIGHTER_MODEL_MAGIC, FIGHTER_MODEL_VERSION, FIGHTER_LAMP_TONE } from '../src/3d/fighters/fighterModels.js';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WYJSCIE = path.join(KORZEN, 'assets', 'fighters3d');

/** Wymiary dawnego sprite'a roli z góry [długość, rozpiętość] (src/vfx/fighterSprite.js: 2,4 · r · sx · 0,88 × 2,4 · r · sy · 0,79). */
export function spriteRoli(r, sx, sy) { return [2.4 * r * sx * 0.88, 2.4 * r * sy * 0.79]; }

/**
 * Przypisanie modeli do rodzajów (decyzja sesji 2026-12-03; użytkownik może zmienić): rodzaj obrazu (FIGHTER_KINDS),
 * maszyna eksportu, budżet trójkątów (partia do ~110 maszyn w bitwie), promień roli i sprite roli (`FIGHTER_SQUADRON_DEFS`).
 */
export const MASZYNY = [
  { rodzaj: 'fighter', zrodlo: 'mysliwiec-a-tn', budzet: 2600, promienRoli: 12, sprite: spriteRoli(12, 1, 1) },
  { rodzaj: 'interceptor', zrodlo: 'mysliwiec-b-tn', budzet: 3000, promienRoli: 12, sprite: spriteRoli(12, 1.1, 0.78) },
  { rodzaj: 'bomber', zrodlo: 'bombowiec-b-tn', budzet: 4600, promienRoli: 16, sprite: spriteRoli(16, 0.95, 1.45) },
  { rodzaj: 'torpedo', zrodlo: 'bombowiec-a-tn', budzet: 4000, promienRoli: 15, sprite: spriteRoli(15, 1.32, 0.95) }
];

const KAT_ZALAMANIA = 40;
/** Stożek żaru za wylotem dyszy MAIN (w promieniach dyszy): promień u wylotu, na końcu, długość, boki. */
const PLUMA = Object.freeze({ r0: 0.8, r1: 0.2, dl: 1.5, seg: 10 });
const TONY = 16;
const POMIN_OBIEKT = (n) => /naklejka/.test(n) || n === 'detal__drobnica';
const POMIN_MATERIAL = (n) => /^naklejka/i.test(n);
const KLAPA = (n) => /^detal__klapa-/.test(n);
const UZBROJENIE = (n) => /^detal__(rakieta|bomba)-/.test(n);

/**
 * Materiał eksportu → część kontraktu (FIGHTER_PART). Pancerz i nadbudówka → lakier (piraci: czerwień), ciemny pancerz
 * (podkład pod płytami) → panel, maszynownia / stal ciemna → grafit, stal → stal, miedź (rury w rowach) → miedź, szyba → szkło, żar dysz →
 * dysza (emisja z ciągu), lampy → lampa (barwa nawigacyjna z tonu), farby oznaczeń (żółta, czerwona) → AKCENT strony
 * (pas IFF), farba oliwkowa (korpus bomb) → grafit. W rakietach i bombach (`detal__rakieta-*`, `detal__bomba-*`) jasny
 * pancerz → uzbrojenie. Wieżyczka bombowca (`detal__wieza`) jest stała — części jak reszta (rola bombowca nie ma kąta
 * wieżyczki w grze; część WIEŻYCZKA obraca się wokół (0, 0), a oś wieżyczki modelu leży gdzie indziej).
 */
export const MAPA_CZESCI = Object.freeze({
  pancerz: P.HULL,
  pancerzNadbudowka: P.HULL,
  pancerzCiemny: P.PANEL,
  maszynownia: P.DARK,
  stalCiemna: P.DARK,
  miedz: P.COPPER,
  stal: P.STEEL,
  szybaKabiny: P.GLASS,
  zar: P.NOZZLE,
  lampaCzerwona: P.LAMP,
  lampaZielona: P.LAMP,
  lampaBiala: P.LAMP,
  farbaZolta: P.ACCENT,
  farbaCzerwona: P.ACCENT,
  farbaOliwkowa: P.DARK
});

export function czescMaterialu(material, obiekt) {
  const c = MAPA_CZESCI[material];
  if (c === undefined) return null;
  if (UZBROJENIE(obiekt) && c === P.HULL) return P.ORDNANCE;
  return c;
}

/** Ton trójkąta (0…1): lampy — barwa nawigacyjna (FIGHTER_LAMP_TONE), reszta — COLOR_0.r (0,5 bez barw). */
function tonTrojkata(material, r) {
  if (material === 'lampaCzerwona') return FIGHTER_LAMP_TONE.red;
  if (material === 'lampaZielona') return FIGHTER_LAMP_TONE.green;
  if (material === 'lampaBiala') return FIGHTER_LAMP_TONE.white;
  return r;
}

// ------------------------------------------------------------------------------------------------ scena

/**
 * Trójkąty sceny w układzie KONTRAKTU (+X nos, +Y lewe skrzydło, +Z góra), po obiektach `warstwa__nazwa`; klasa
 * trójkąta = część · TONY + poziom tonu.
 */
export function trojkatyMaszyny(glb, { czesc: czescM = czescMaterialu, ton: tonM = tonTrojkata } = {}) {
  const { json } = glb;
  const materialy = (json.materials || []).map((m) => String(m.name || '').replace(/\.\d+$/, ''));
  const obiekty = new Map();
  const nieznane = new Set();
  const pominiete = { obiekty: new Set(), trojkaty: 0 };
  const klapy = [];
  const odwiedz = (ni, rodzic, nazwaRodzica) => {
    const n = json.nodes[ni];
    const wlasna = String(n.name || '');
    const nazwa = /^[a-z]+__/.test(wlasna) ? wlasna : (nazwaRodzica || wlasna);
    // klapa luku: obrót węzła = kąt otwarcia (zawias w początku węzła) — zamknięta = bez obrotu
    const wezel = KLAPA(wlasna) ? { ...n, rotation: [0, 0, 0, 1], matrix: undefined } : n;
    if (KLAPA(wlasna)) klapy.push(wlasna);
    const m = razy(rodzic, macierzWezla(wezel));
    if (POMIN_OBIEKT(nazwa)) { pominiete.obiekty.add(nazwa); return; }
    if (n.mesh !== undefined) {
      const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
      for (const p of json.meshes[n.mesh].primitives) {
        if (p.mode !== undefined && p.mode !== 4) continue;
        const mi = p.material ?? -1;
        const mat = mi >= 0 ? materialy[mi] : '';
        const pos = akcesor(glb, p.attributes.POSITION);
        const idx = p.indices !== undefined ? akcesor(glb, p.indices, true) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
        if (POMIN_MATERIAL(mat)) { pominiete.trojkaty += idx.length / 3; continue; }
        const czesc = czescM(mat, nazwa);
        if (czesc === null) { nieznane.add(mat || '(bez nazwy)'); pominiete.trojkaty += idx.length / 3; continue; }
        const col = p.attributes.COLOR_0 !== undefined ? akcesor(glb, p.attributes.COLOR_0) : null;
        const kc = col ? json.accessors[p.attributes.COLOR_0].type === 'VEC3' ? 3 : 4 : 0;
        let o = obiekty.get(nazwa);
        if (!o) { o = { tri: [], mat: [] }; obiekty.set(nazwa, o); }
        const W = new Float64Array(pos.length);
        for (let i = 0; i < pos.length; i += 3) {
          const x = pos[i], y = pos[i + 1], z = pos[i + 2];
          const gx = m[0] * x + m[4] * y + m[8] * z + m[12];
          const gy = m[1] * x + m[5] * y + m[9] * z + m[13];
          const gz = m[2] * x + m[6] * y + m[10] * z + m[14];
          W[i] = gx; W[i + 1] = -gz; W[i + 2] = gy;               // glTF → kontrakt (wyznacznik +1 — obieg bez zmian)
        }
        for (let t = 0; t + 2 < idx.length; t += 3) {
          const a = idx[t], b = det < 0 ? idx[t + 2] : idx[t + 1], c = det < 0 ? idx[t + 1] : idx[t + 2];
          o.tri.push(W[a * 3], W[a * 3 + 1], W[a * 3 + 2], W[b * 3], W[b * 3 + 1], W[b * 3 + 2], W[c * 3], W[c * 3 + 1], W[c * 3 + 2]);
          const r = col ? (col[a * kc] + col[b * kc] + col[c * kc]) / 3 : 0.5;
          const ton = Math.max(0, Math.min(TONY - 1, Math.round(tonM(mat, r) * (TONY - 1))));
          o.mat.push(czesc * TONY + ton);
        }
      }
    }
    for (const c of n.children || []) odwiedz(c, m, nazwa);
  };
  const jedn = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of json.scenes[json.scene || 0].nodes) odwiedz(r, jedn, '');
  return { obiekty, nieznane: [...nieznane].sort(), pominiete: { obiekty: [...pominiete.obiekty].sort(), trojkaty: pominiete.trojkaty }, klapy };
}

// ------------------------------------------------------------------------------------------------ konwersja

/**
 * GLB maszyny (Buffer) → { dane: { pos, nor, idx, part, tone }, raport }. Opcje: `mapa` — { czesc(materiał, obiekt),
 * ton(materiał, COLOR_0.r) } (domyślnie maszyny TN), `rama` — { cx, cy, radius } wspólne dla poziomów LOD (środek obrysu
 * z góry i promień z modelu głównego — poziomy bez przeskoku położenia i wielkości).
 */
export async function konwertujMaszyne(buf, { budzet, promienRoli, sprite, dysze = [], kierunki = 96, mapa, rama } = {}) {
  await MeshoptSimplifier.ready;
  const glb = czytajGlb(buf);
  const { obiekty, nieznane, pominiete, klapy } = trojkatyMaszyny(glb, mapa);
  let wejscie = 0;
  const T = [], M = [];
  for (const o of obiekty.values()) {
    wejscie += o.mat.length;
    const r = orientuj(Float32Array.from(o.tri), o.mat);
    T.push(r.T); M.push(r.M);
  }
  const nT = M.reduce((s, m) => s + m.length, 0);
  const TT = new Float32Array(nT * 9), MM = new Int16Array(nT);
  { let o = 0; for (let i = 0; i < T.length; i++) { TT.set(T[i], o * 9); MM.set(M[i], o); o += M[i].length; } }
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nT * 3; i++) for (let k = 0; k < 3; k++) { const v = TT[i * 3 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
  const rozp = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  const vis = widoczne(TT, nT, kierunkiSfery(kierunki), rozp / 1400);
  let nVis = 0;
  for (let t = 0; t < nT; t++) nVis += vis[t];
  // grupy klas: spawanie, odchudzenie (dysze i lampy bez)
  const grupy = new Map();
  for (let t = 0; t < nT; t++) {
    if (!vis[t]) continue;
    let g = grupy.get(MM[t]);
    if (!g) { g = []; grupy.set(MM[t], g); }
    g.push(t);
  }
  const siatki = [];
  let stale = 0, doOdch = 0;
  for (const [klasa, lista] of [...grupy].sort((a, b) => a[0] - b[0])) {
    const Tm = new Float32Array(lista.length * 9);
    lista.forEach((t, i) => Tm.set(TT.subarray(t * 9, t * 9 + 9), i * 9));
    const s = spawaj(Tm, lista.length);
    const czesc = Math.floor(klasa / TONY);
    const bez = czesc === P.NOZZLE || czesc === P.LAMP;
    siatki.push({ klasa, czesc, ton: (klasa % TONY) / (TONY - 1), idx: s.idx, pos: Float32Array.from(s.pos), bez });
    if (bez) stale += lista.length; else doOdch += lista.length;
  }
  const cel = Math.max(0, budzet - stale);
  let blad = rozp * 0.0015, wynik = null, suma = 0;
  for (let proba = 0; proba < 16; proba++) {
    wynik = [];
    suma = stale;
    for (const s of siatki) {
      if (s.bez || doOdch <= cel) { wynik.push({ ...s, idxW: s.idx }); if (!s.bez) suma += s.idx.length / 3; continue; }
      const docel = Math.max(3, Math.floor((s.idx.length / 3) * (cel / doOdch)) * 3);
      const [idxW] = MeshoptSimplifier.simplify(s.idx, s.pos, 3, docel, blad, ['ErrorAbsolute']);
      wynik.push({ ...s, idxW });
      suma += idxW.length / 3;
    }
    if (suma <= budzet * 1.03) break;
    blad *= 1.4;
  }
  // normalne, sklejenie, środek obrysu z góry w (0, 0)
  const P3 = [], N3 = [], PART = [], TONE = [], IDX = [];
  for (const s of wynik) {
    if (!s.idxW.length) continue;
    const n = normalneZalamania(s.idxW, s.pos, KAT_ZALAMANIA);
    const baza = P3.length / 3;
    for (let i = 0; i < n.pos.length; i++) { P3.push(n.pos[i]); N3.push(n.nor[i]); }
    for (let v = 0; v < n.pos.length / 3; v++) { PART.push(s.czesc); TONE.push(s.ton); }
    for (const i of n.idx) IDX.push(baza + i);
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < P3.length; i += 3) {
    x0 = Math.min(x0, P3[i]); x1 = Math.max(x1, P3[i]);
    y0 = Math.min(y0, P3[i + 1]); y1 = Math.max(y1, P3[i + 1]);
    z0 = Math.min(z0, P3[i + 2]); z1 = Math.max(z1, P3[i + 2]);
  }
  const cx = rama ? rama.cx : (x0 + x1) / 2, cy = rama ? rama.cy : (y0 + y1) / 2;
  for (let i = 0; i < P3.length; i += 3) { P3[i] -= cx; P3[i + 1] -= cy; }
  const dl = x1 - x0, sz = y1 - y0;
  const radius = rama ? rama.radius : promienRoli * Math.max(dl, sz) / Math.max(sprite[0], sprite[1]);
  // dysze MAIN z raportu eksportu: żar w gardzieli (`zar`) patrzy w tył i z góry go nie widać — za wylotem krótki
  // stożek części DYSZA (jak wylot brył zastępczych), świeci z ciągiem także przy kamerze z góry
  for (const d of dysze) {
    const r0 = d.promien * PLUMA.r0, r1 = d.promien * PLUMA.r1, L = d.promien * PLUMA.dl;
    const xa = d.x - cx, ya = d.y - cy, za = d.z;
    const baza = P3.length / 3;
    for (let k = 0; k <= PLUMA.seg; k++) {
      const a = (k / PLUMA.seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      // normalna boku stożka: promieniowo, z pochyleniem od zwężenia
      const nl = Math.hypot(1, (r0 - r1) / L);
      P3.push(xa, ya + c * r0, za + s * r0); N3.push(-((r0 - r1) / L) / nl, c / nl, s / nl);
      P3.push(xa - L, ya + c * r1, za + s * r1); N3.push(-((r0 - r1) / L) / nl, c / nl, s / nl);
      PART.push(P.NOZZLE, P.NOZZLE); TONE.push(0.5, 0.5);
    }
    for (let k = 0; k < PLUMA.seg; k++) {
      const a0 = baza + k * 2, b0 = a0 + 1, a1 = a0 + 2, b1 = a0 + 3;
      IDX.push(a0, b0, b1, a0, b1, a1);
    }
  }
  const czesci = {};
  for (let t = 0; t < IDX.length; t += 3) {
    const nazwa = Object.keys(P).find((k) => P[k] === PART[IDX[t]]);
    czesci[nazwa] = (czesci[nazwa] || 0) + 1;
  }
  const dane = {
    pos: Float32Array.from(P3), nor: Float32Array.from(N3), idx: Uint32Array.from(IDX),
    part: Uint8Array.from(PART), tone: Float32Array.from(TONE), radius
  };
  const raport = {
    zrodloTrojkaty: wejscie, pominieteObiekty: pominiete.obiekty, pominieteTrojkaty: pominiete.trojkaty, nieznaneMaterialy: nieznane,
    klapyZamkniete: klapy, poOrientacji: nT, widoczne: nVis, budzet, trojkaty: IDX.length / 3, wierzcholki: P3.length / 3,
    bladOdchudzania: +blad.toFixed(4), przesuniecieSrodka: [+(-cx).toFixed(4), +(-cy).toFixed(4)],
    wymiary: { dlugosc: +dl.toFixed(3), rozpietosc: +sz.toFixed(3), wysokosc: +(z1 - z0).toFixed(3), zMin: +z0.toFixed(3), zMax: +z1.toFixed(3) },
    promien: +radius.toFixed(4), promienRoli, spriteRoli: sprite.map((v) => +v.toFixed(3)),
    naEkranie: { dlugosc: +(dl * promienRoli / radius).toFixed(2), rozpietosc: +(sz * promienRoli / radius).toFixed(2) },
    rama: { cx, cy, radius },
    czesci
  };
  return { dane, raport };
}

// ------------------------------------------------------------------------------------------------ zapis

const wyr4 = (n) => (n + 3) & ~3;

/**
 * Plik `.bin` (little endian): nagłówek 32 B [magia u32, wersja u32, wierzchołki u32, indeksy u32, promień f32, krok
 * pozycji f32, flagi u32 (bit 0 — indeksy 32-bit), zapas u32], pozycje Int16 × 3 (× krok), normalne Int8 × 3 (/ 127),
 * części Uint8, tony Uint8 (/ 255), indeksy Uint16 / Uint32; sekcje wyrównane do 4 B.
 */
export function zapiszBin(d) {
  const nV = d.pos.length / 3, nI = d.idx.length;
  let mxa = 0;
  for (const v of d.pos) mxa = Math.max(mxa, Math.abs(v));
  const krok = mxa / 32767;
  const i32 = nV > 65535;
  const oPos = 32, oNor = wyr4(oPos + nV * 6), oPart = wyr4(oNor + nV * 3), oTone = oPart + nV, oIdx = wyr4(oTone + nV);
  const dl = wyr4(oIdx + nI * (i32 ? 4 : 2));
  const b = Buffer.alloc(dl);
  b.writeUInt32LE(FIGHTER_MODEL_MAGIC, 0); b.writeUInt32LE(FIGHTER_MODEL_VERSION, 4);
  b.writeUInt32LE(nV, 8); b.writeUInt32LE(nI, 12);
  b.writeFloatLE(d.radius, 16); b.writeFloatLE(krok, 20); b.writeUInt32LE(i32 ? 1 : 0, 24);
  for (let i = 0; i < nV * 3; i++) b.writeInt16LE(Math.round(d.pos[i] / krok), oPos + i * 2);
  for (let i = 0; i < nV * 3; i++) b.writeInt8(Math.max(-127, Math.min(127, Math.round(d.nor[i] * 127))), oNor + i);
  for (let i = 0; i < nV; i++) { b[oPart + i] = d.part[i]; b[oTone + i] = Math.round(d.tone[i] * 255); }
  for (let i = 0; i < nI; i++) { if (i32) b.writeUInt32LE(d.idx[i], oIdx + i * 4); else b.writeUInt16LE(d.idx[i], oIdx + i * 2); }
  return b;
}

// ------------------------------------------------------------------------------------------------ podgląd (PNG)

const PODGLAD_BARWY = ['#d3d8de', '#2e333a', '#3cc0ff', '#174656', '#ffb060', '#59626c', '#d9d6cc', '#ffffff', '#a4adb6', '#a09c95', '#9a6444',
  '#949596', '#888a8b', '#7e7f80', '#727373', '#616263', '#444445', '#4a4f55', '#272d36', '#853932'];
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

/** Podgląd do oceny odchudzenia: rzut z kamery pochylonej o `tilt` (0 — z góry), części w barwach palety, światło z góry-lewej. */
export function podglad(d, { px = 640, tilt = 0, obrot = 0 } = {}) {
  const ct = Math.cos(tilt), st = Math.sin(tilt), co = Math.cos(obrot), so = Math.sin(obrot);
  const nV = d.pos.length / 3;
  const S = new Float32Array(nV * 3);
  let r = 0;
  for (let v = 0; v < nV; v++) {
    const x0 = d.pos[v * 3], y0 = d.pos[v * 3 + 1], z = d.pos[v * 3 + 2];
    const x = x0 * co - y0 * so, y = x0 * so + y0 * co;
    // ekran: u = −y (lewe skrzydło w lewo… patrzymy od rufy-dołu kadru), v = x · … — nos w górę kadru
    S[v * 3] = -y; S[v * 3 + 1] = x * ct + z * st; S[v * 3 + 2] = z * ct - x * st;
    r = Math.max(r, Math.abs(S[v * 3]), Math.abs(S[v * 3 + 1]));
  }
  const k = (px * 0.46) / r;
  const zb = new Float32Array(px * px).fill(-Infinity);
  const out = Buffer.alloc(px * px * 4);
  const L = (() => { const v = [0.35, 0.45, 0.82]; const l = Math.hypot(...v); return v.map((a) => a / l); })();
  for (let t = 0; t < d.idx.length; t += 3) {
    const ia = d.idx[t], ib = d.idx[t + 1], ic = d.idx[t + 2];
    const ax = px / 2 + S[ia * 3] * k, ay = px / 2 - S[ia * 3 + 1] * k, az = S[ia * 3 + 2];
    const bx = px / 2 + S[ib * 3] * k, by = px / 2 - S[ib * 3 + 1] * k, bz = S[ib * 3 + 2];
    const cx = px / 2 + S[ic * 3] * k, cy = px / 2 - S[ic * 3 + 1] * k, cz = S[ic * 3 + 2];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!(area < -1e-9)) continue;                              // tyłem do widza (oś y ekranu w dół odwraca obieg)
    const part = d.part[ia];
    const nx = d.nor[ia * 3] + d.nor[ib * 3] + d.nor[ic * 3], ny = d.nor[ia * 3 + 1] + d.nor[ib * 3 + 1] + d.nor[ic * 3 + 1], nz = d.nor[ia * 3 + 2] + d.nor[ib * 3 + 2] + d.nor[ic * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    const sw = part === P.NOZZLE || part === P.LAMP ? 1 : 0.35 + 0.65 * Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / nl);
    const ton = part === P.HULL || part === P.PANEL || part === P.DARK || part === P.STEEL || part === P.COPPER || part >= P.MARS_JASNY ? 1 + (d.tone[ia] - 0.5) * 0.3 : 1;
    const base = part === P.LAMP ? (d.tone[ia] < 0.25 ? [255, 40, 30] : d.tone[ia] > 0.9 ? [40, 255, 80] : d.tone[ia] < 0.4 ? [120, 190, 255] : [255, 245, 220]) : hexRgb(PODGLAD_BARWY[part] || '#ff00ff');
    const col = base.map((c) => Math.min(255, Math.round(c * sw * ton)));
    const inv = 1 / area;
    const ix0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), ix1 = Math.min(px - 1, Math.ceil(Math.max(ax, bx, cx)));
    const iy0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), iy1 = Math.min(px - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let iy = iy0; iy <= iy1; iy++) {
      const sy = iy + 0.5;
      for (let ix = ix0; ix <= ix1; ix++) {
        const sx = ix + 0.5;
        const l0 = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) * inv;
        const l1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) * inv;
        const l2 = 1 - l0 - l1;
        if (l0 < 0 || l1 < 0 || l2 < 0) continue;
        const z = l0 * az + l1 * bz + l2 * cz, p = iy * px + ix;
        if (z <= zb[p]) continue;
        zb[p] = z;
        out[p * 4] = col[0]; out[p * 4 + 1] = col[1]; out[p * 4 + 2] = col[2]; out[p * 4 + 3] = 255;
      }
    }
  }
  return { w: px, h: px, rgba: out };
}

// ------------------------------------------------------------------------------------------------ CLI

const glowny = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (glowny) {
  const arg = process.argv.slice(2);
  const opcja = (n, d) => { const a = arg.find((s) => s.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
  const wybrane = arg.filter((s) => !s.startsWith('--'));
  const lista = wybrane.length ? MASZYNY.filter((m) => wybrane.includes(m.rodzaj) || wybrane.includes(m.zrodlo)) : MASZYNY;
  if (!lista.length) { console.error(`brak maszyny: ${wybrane.join(', ')}`); process.exit(1); }
  const zrodlo = path.resolve(opcja('zrodlo', path.join(KORZEN, '.tmp', 'blender', 'male-maszyny-tn', 'eksport')));
  const podgladDir = opcja('podglad', null);
  fs.mkdirSync(WYJSCIE, { recursive: true });
  const plikOpisu = path.join(WYJSCIE, 'modele.json');
  const opis = fs.existsSync(plikOpisu) ? JSON.parse(fs.readFileSync(plikOpisu, 'utf8')) : {};
  for (const m of lista) {
    const zr = path.join(zrodlo, m.zrodlo, `${m.zrodlo}.glb`);
    if (!fs.existsSync(zr)) { console.warn(`${m.zrodlo}: brak eksportu ${zr} — pominięty`); continue; }
    const t0 = Date.now();
    const rap = path.join(zrodlo, m.zrodlo, 'raport.json');
    const eksport = fs.existsSync(rap) ? JSON.parse(fs.readFileSync(rap, 'utf8')) : {};
    const dysze = (eksport.dysze || []).filter((d) => /^MAIN/.test(d.nazwa || 'MAIN'));
    const { dane, raport } = await konwertujMaszyne(fs.readFileSync(zr), { ...m, dysze });
    const bin = zapiszBin(dane);
    fs.writeFileSync(path.join(WYJSCIE, `${m.rodzaj}.bin`), bin);
    opis[m.rodzaj] = {
      plik: `${m.rodzaj}.bin`, bajty: bin.length, zrodlo: `${m.zrodlo}/${m.zrodlo}.glb`, maszyna: eksport.maszyna || m.zrodlo,
      zrodloZmiana: fs.statSync(zr).mtime.toISOString(), dyszeEksportu: (eksport.dysze || []).length, ...raport
    };
    console.log(`${m.rodzaj} ← ${m.zrodlo}: ${raport.zrodloTrojkaty} → widoczne ${raport.widoczne} → ${raport.trojkaty} trójkątów ` +
      `(budżet ${m.budzet}, błąd ${raport.bladOdchudzania} j.), ${raport.wierzcholki} wierzchołków, ${(bin.length / 1024).toFixed(0)} KiB, ` +
      `promień ${raport.promien} (rola ${m.promienRoli}), na ekranie ${raport.naEkranie.dlugosc} × ${raport.naEkranie.rozpietosc} ` +
      `(sprite ${raport.spriteRoli.join(' × ')}), ${Date.now() - t0} ms` + (raport.nieznaneMaterialy.length ? ` — NIEZNANE MATERIAŁY ${raport.nieznaneMaterialy.join(', ')}` : ''));
    if (podgladDir) {
      fs.mkdirSync(podgladDir, { recursive: true });
      for (const [nazwa, o] of [['gora', { tilt: 0 }], ['skos', { tilt: 0.7, obrot: 0.5 }], ['bok', { tilt: 1.45, obrot: 1.2 }]]) {
        const r = podglad(dane, o);
        fs.writeFileSync(path.join(podgladDir, `${m.rodzaj}-${nazwa}.png`), await zapiszPng(r.w, r.h, r.rgba));
      }
    }
  }
  fs.writeFileSync(plikOpisu, JSON.stringify(opis, null, 1) + '\n');
}
