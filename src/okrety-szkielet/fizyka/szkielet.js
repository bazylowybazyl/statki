// Demo „okręt na szkielecie z płytami” — SZKIELET z eksportu Blendera (`szkielet-fizyka.json`) → graf węzłów i belek.
// Moduł czysty (bez three, DOM i fs): działa w przeglądarce i w Node (testy).
//
// Plik jest już oczyszczony w Blenderze (scalenia, podziały, stężenia jako klasa `stezenie` na końcu listy), więc
// tu tylko przepisanie do tablic typowanych. Klasy belek → rodzaje belek silnika gry (te same prawa: sztywność,
// granica plastyczności, zerwanie — BEAM_PRESETS z src/game/beamBody3D.js), jak w próbie `.tmp/szkielet-fizyka/`:
// główna → BULKHEAD, drugorzędna i łącznik → FRAME, trzeciorzędna i stężenie → INTERIOR.
import { BEAM_PRESETS, BEAM_TYPE } from '../../game/beamBody3D.js';

export const KLASY = Object.freeze(['glowna', 'drugorzedna', 'trzeciorzedna', 'lacznik', 'stezenie']);
export const K = Object.freeze(Object.fromEntries(KLASY.map((k, i) => [k, i])));
export const RODZAJ = Object.freeze([BEAM_TYPE.BULKHEAD, BEAM_TYPE.FRAME, BEAM_TYPE.INTERIOR, BEAM_TYPE.FRAME, BEAM_TYPE.INTERIOR]);
export const PRAWA = Object.freeze(RODZAJ.map((t) => BEAM_PRESETS[t]));

/**
 * JSON szkieletu → { n, pos: Float64Array(3n) (układ okrętu: +X dziób, +Y lewa burta, +Z góra), a, b: Int32Array,
 * klasa: Uint8Array, przekroj: Float64Array (w·h), liczbaModelu, stezenia }.
 * `stezenia: false` — bez belek klasy `stezenie` (wariant c+ próby); indeksy węzłów te same w obu wariantach.
 */
export function szkieletZJson(json, { stezenia = true, uklad = null } = {}) {
  // uklad { s, dx, dy } — skala modelu do skali gry: x' = s·x + dx, y' = s·y + dy, z' = s·z (jak `uklad` w scripts/statki-glb-gry.mjs)
  const us = uklad?.s || 1, udx = uklad?.dx || 0, udy = uklad?.dy || 0;
  const n = json.wezly.length;
  const pos = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) { const w = json.wezly[i]; pos[i * 3] = us * w[0] + udx; pos[i * 3 + 1] = us * w[1] + udy; pos[i * 3 + 2] = us * w[2]; }
  const belki = stezenia ? json.belki : json.belki.filter((b) => b.klasa !== 'stezenie');
  const m = belki.length;
  const a = new Int32Array(m), b = new Int32Array(m), klasa = new Uint8Array(m), przekroj = new Float64Array(m);
  let st = 0;
  // RZADKI SZKIELET Z BLENDERA (12-10): stężenie niesione przez obiekt (płyta / część) ma pole `obiekt` — liczy się
  // w fizyce, nie jest rysowane (`niewid`) i zrywa się, gdy obiekt odpada (`OkretSzkieletu`, „STĘŻENIA OBIEKTÓW”).
  // Pełny szkielet nie ma takich belek: `niewid` = null, `obiektNazwa` = null.
  // Belka z polem `ukryta` (jacht) przechodzi przez wnętrze widoczne z zewnątrz przez szyby. Liczy się jak każda, bo stoi za
  // sztywność żeber, podłóg i ścian tego wnętrza, ale nikt jej tam nie zbudował, więc nie ma obrazu ani iskier.
  let obiektNazwa = null, niewid = null;
  for (let e = 0; e < m; e++) {
    const bl = belki[e];
    if (bl.obiekt != null) { if (!obiektNazwa) obiektNazwa = new Array(m).fill(null); obiektNazwa[e] = bl.obiekt; }
    if (bl.obiekt != null || bl.ukryta) { if (!niewid) niewid = new Uint8Array(m); niewid[e] = 1; }
    a[e] = bl.a; b[e] = bl.b;
    const k = K[bl.klasa];
    klasa[e] = k === undefined ? K.trzeciorzedna : k;
    if (klasa[e] === K.stezenie) st++;
    przekroj[e] = (bl.przekroj?.w || 3) * (bl.przekroj?.h || 3) * us * us;
  }
  return { n, pos, a, b, klasa, przekroj, liczbaModelu: json.liczbaBelekModelu ?? (m - st), stezenia: st, obiektNazwa, niewid };
}

export function dlugosc(sz, e) {
  const p = sz.pos, ia = sz.a[e] * 3, ib = sz.b[e] * 3;
  const dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Masy węzłów: stal belek (długość × przekrój, po połowie na koniec, bez stężeń), znormalizowane do masy okrętu M. */
export function masyWezlow(sz, M) {
  const mw = new Float64Array(sz.n);
  for (let e = 0; e < sz.a.length; e++) {
    if (sz.klasa[e] === K.stezenie) continue;
    const m = dlugosc(sz, e) * sz.przekroj[e];
    mw[sz.a[e]] += m * 0.5; mw[sz.b[e]] += m * 0.5;
  }
  let s = 0;
  for (let i = 0; i < sz.n; i++) s += mw[i];
  const minM = (s / sz.n) * 0.05;          // węzeł tylko na stężeniach — mała masa, nie zero
  s = 0;
  for (let i = 0; i < sz.n; i++) { mw[i] = Math.max(mw[i], minM); s += mw[i]; }
  for (let i = 0; i < sz.n; i++) mw[i] *= M / s;
  return mw;
}

/** Stopień węzłów (liczba belek) — do warunku oderwania płyt (udział zerwanych belek węzła). */
export function stopnieWezlow(sz) {
  const d = new Int32Array(sz.n);
  for (let e = 0; e < sz.a.length; e++) { d[sz.a[e]]++; d[sz.b[e]]++; }
  return d;
}

/**
 * Stężenia niesione przez obiekty (rzadki szkielet): nazwy obiektów → indeksy `M` (mocowania). Zapisuje w `sz`:
 * `obiekt` (Int32Array, −1 — belka bez obiektu) i listę CSR obiektów ze stężeniami: `stezOb` (indeksy obiektów),
 * `stezOd` (początki w `stezBelki`, długość +1), `stezBelki` (indeksy belek). Bez `obiektNazwa` — nic.
 */
export function oznaczStezeniaObiektow(sz, M) {
  if (!sz.obiektNazwa) return sz;
  const m = sz.a.length, ind = new Map();
  for (let o = 0; o < M.n; o++) ind.set(M.nazwa[o], o);
  const obiekt = new Int32Array(m).fill(-1), wg = new Map();
  for (let e = 0; e < m; e++) {
    const nz = sz.obiektNazwa[e];
    if (nz == null) continue;
    const o = ind.get(nz);
    if (o === undefined) continue;
    obiekt[e] = o;
    if (!wg.has(o)) wg.set(o, []);
    wg.get(o).push(e);
  }
  const obs = [...wg.keys()].sort((x, y) => x - y);
  const stezOb = Int32Array.from(obs), stezOd = new Int32Array(obs.length + 1);
  let n = 0;
  for (let i = 0; i < obs.length; i++) { stezOd[i] = n; n += wg.get(obs[i]).length; }
  stezOd[obs.length] = n;
  const stezBelki = new Int32Array(n);
  for (let i = 0; i < obs.length; i++) stezBelki.set(wg.get(obs[i]), stezOd[i]);
  sz.obiekt = obiekt; sz.stezOb = stezOb; sz.stezOd = stezOd; sz.stezBelki = stezBelki;
  return sz;
}
