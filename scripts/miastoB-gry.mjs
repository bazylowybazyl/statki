#!/usr/bin/env node
// MIASTO ROZRYWKI „PALMA NOVA”: SUROWE SIATKI → ZESTAW GRY `assets/terra-nova/miasto-b/` (krok 2 z 2).
// Krok 1: scripts/blender/tor21/miasto-b/eksport.py, woła ten skrypt sam. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Zestaw”.
//   node scripts/miastoB-gry.mjs [części…] [--sprawdz] [--swieze] [--watki=3]
//   MIASTOB_ZESTAW=<katalog> — próba obok gotowego zestawu, MIASTOB_SUROWE=<katalog> — inne wejście
//
// CO SIĘ DZIEJE Z MODELEM: plan (x, g, h) → rama miasta (X lot, Y kosmos = −g, Z góra) z nawinięciem według normalnych; brakujące poziomy
// z odchudzenia (`tor21-gry.mjs`); zacienienie zakamarków i łuna lamp promieniami; wyrównanie średniej barwy poziomów; pakowanie do 16 bajtów
// na wierzchołek; spawanie tych, które po spakowaniu są równe; kolejność pod pamięć karty.
//
// PLIK CZĘŚCI `<część>.bin`: bufory meshopt jeden za drugim, adresy w `miasto-b.json`. Wierzchołek (STRIDE = 16):
//   u16 × 3  pozycja w pudle siatki;  u16  normalna, ośmiościan 8 + 8 bitów
//   u8 × 3   barwa, pierwiastek z liniowej;  u8  kod powierzchni × 255
//   u8       odsłonięcie (255 — otwarte niebo), w szkle numer rodzaju szyby;  u8 × 3  łuna lamp, pierwiastek z (natężenie / LUNA)
// Ekran: pozycja f32 × 3, normalna f32 × 3, uv f32 × 2 (32 bajty), w osiach modelu.
//
// `miasto-b.json`: czesci.<część> = { plik, odcisk }, modele.<id> = { czesc, nazwa, pudlo, r, progi, ruch?, poziomy: [{ v: [od, bajty, ile], i: […], pudlo }],
// szklo?, ekrany?, drzewa? }, rozstaw.<część>.<id> = [[x, g, h, obrót°, skala, ziarno, …], …] w PLANIE. Część może stawiać modele innej.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { MeshoptEncoder } from 'meshoptimizer';
import { czytajSurowe, drugaStrona, drzewo, gotowe, kodSzkla, poziomDaleki, poziomSredni, rozpisz, szkloSrednie, wybierz } from './tor21-gry.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SUROWE = path.resolve(KORZEN, process.env.MIASTOB_SUROWE ?? '.tmp/miasto-b/surowe');
export const ZESTAW = path.resolve(KORZEN, process.env.MIASTOB_ZESTAW ?? 'assets/terra-nova/miasto-b');
const PAMIEC = path.join(KORZEN, '.tmp/miasto-b/gotowe');
/** WERSJA — układ bajtów i manifestu (sprawdza ją gra), WYPIEK — wzory niżej: po ich zmianie podnieś, a pamięć gotowych modeli się unieważni. */
export const WERSJA = 2, WYPIEK = 8;
export const STRIDE = 16, STRIDE_EKRANU = 32;
/** Łuna w wierzchołku sięga tego natężenia. */
export const LUNA = 4;
const lum = (r, g, b) => r * .2126 + g * .7152 + b * .0722;
/** Moc świecącego kodu, jak w materiale (`zestawMaterial.js`). */
export const mocKodu = (kod) => (kod <= .55 ? 0 : kod < .77 ? .64 : kod < .98 ? 1.89 : 2.94);
export const KOD_WODY = .52;
/** Elewacja z daleka: warstwy 14 m z pasem okien o udziale 38 / 56 / 74% (`zestawMaterial.js`, `fasada`). */
export const FASADY = [[.290, .38], [.302, .56], [.314, .74]];
const udzialOkien = (kod) => (Math.abs(kod - .35) < .03 && kod > .325 ? 1 : kod > .286 && kod < .318 ? Math.min(.74, Math.max(.38, .38 + (kod - .29) * 15)) : 0);
const OKNA = [.30, .155, .058];      // średnie światło zapalonych okien hotelu nocą

// ── Osie i nawinięcie ──
/** Plan → rama miasta, narożniki tak, żeby (b − a) × (c − a) patrzyło jak normalna. Trójkąty zerowe wypadają. → { …w, odwrocone, zerowe } */
export function doRamy(w) {
  const nT = w.n / 3, lista = [], odwr = []; let odwrocone = 0;
  for (let t = 0; t < nT; t++) {
    const P = w.p, a = t * 9, ex = P[a + 3] - P[a], ey = P[a + 1] - P[a + 4], ez = P[a + 5] - P[a + 2], fx = P[a + 6] - P[a], fy = P[a + 1] - P[a + 7], fz = P[a + 8] - P[a + 2], nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, d = Math.hypot(nx, ny, nz);
    if (!(d > 1e-7)) continue;
    const N = w.nor, s = nx * (N[a] + N[a + 3] + N[a + 6]) - ny * (N[a + 1] + N[a + 4] + N[a + 7]) + nz * (N[a + 2] + N[a + 5] + N[a + 8]);
    lista.push(t); odwr.push(s < 0); if (s > 0) odwrocone++;      // zgodny z umową trójkąt po odbiciu osi wymaga odwrócenia
  }
  const n = lista.length * 3, o = { n, p: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4), uv: w.uv ? new Float32Array(n * 2) : null, luna: w.luna ? new Float32Array(n * 3) : null, odwrocone, zerowe: nT - lista.length };
  lista.forEach((t, i) => { for (let v = 0; v < 3; v++) { const z = t * 3 + (odwr[i] ? 2 - v : v), c = i * 3 + v; o.p[c * 3] = w.p[z * 3]; o.p[c * 3 + 1] = -w.p[z * 3 + 1]; o.p[c * 3 + 2] = w.p[z * 3 + 2]; o.nor[c * 3] = w.nor[z * 3]; o.nor[c * 3 + 1] = -w.nor[z * 3 + 1]; o.nor[c * 3 + 2] = w.nor[z * 3 + 2]; for (let k = 0; k < 4; k++) o.kol[c * 4 + k] = w.kol[z * 4 + k]; if (o.luna) for (let k = 0; k < 3; k++) o.luna[c * 3 + k] = w.luna[z * 3 + k]; if (o.uv) { o.uv[c * 2] = w.uv[z * 2]; o.uv[c * 2 + 1] = w.uv[z * 2 + 1]; } } });
  return o;
}

export function pudloN(p) { const w = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < w[k]) w[k] = p[i]; if (p[i] > w[k + 3]) w[k + 3] = p[i]; } return w; }
const poleTrojkata = (P, a) => { const e = [P[a + 3] - P[a], P[a + 4] - P[a + 1], P[a + 5] - P[a + 2]], f = [P[a + 6] - P[a], P[a + 7] - P[a + 1], P[a + 8] - P[a + 2]]; return Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2; };
export const poleSiatki = (w) => { let s = 0; for (let t = 0; t < w.n / 3; t++) s += poleTrojkata(w.p, t * 9); return s; };

// ── Rzut do kontroli i do wyrównania barw ──
/** Kierunki, z których ogląda się budowle: dookoła z lekka z góry, bokiem, prawie z góry. */
const kierunki = (lista) => lista.map((q) => { const l = Math.hypot(...q), d = q.map((v) => -v / l), u0 = [-d[1], d[0], 0], m = Math.hypot(...u0), u = u0.map((v) => v / m); return { d, u, v: [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]] }; });
const KIERUNKI = kierunki([[1, 0, .25], [-1, 0, .25], [0, 1, .25], [0, -1, .25], [.7, .7, .12], [-.7, .7, .12], [.7, -.7, .5], [-.7, -.7, .5], [.2, .1, 1]]);
/** Do sprawdzania zwrotu ścian: gęściej dookoła, także od spodu. */
const DOOKOLA = kierunki([...Array(8).keys()].flatMap((i) => [[Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4), i % 2 ? .55 : .06]]).concat([...Array(5).keys()].map((i) => [Math.cos(i * 1.2566 + .3), Math.sin(i * 1.2566 + .3), 1.6]), [[.05, .02, 1], [.9, .3, -.7], [-.6, .8, -.7], [-.4, -.9, -.7], [.1, .05, -1]]));
/** Rzut równoległy bez odrzucania tyłów. → { W, H, kto: numer najbliższego trójkąta albo −1, tyl: czy widać go od tyłu } */
export function rzut(p, nT, { d, u, v }, h, okno) {
  const [x0, y0, W, H] = okno, gl = new Float32Array(W * H).fill(Infinity), kto = new Int32Array(W * H).fill(-1), tyl = new Uint8Array(W * H), S = new Float64Array(9);
  for (let t = 0; t < nT; t++) {
    const o = t * 9; for (let k = 0; k < 3; k++) { const X = p[o + k * 3], Y = p[o + k * 3 + 1], Z = p[o + k * 3 + 2]; S[k * 3] = (X * u[0] + Y * u[1] + Z * u[2]) / h - x0; S[k * 3 + 1] = (X * v[0] + Y * v[1] + Z * v[2]) / h - y0; S[k * 3 + 2] = X * d[0] + Y * d[1] + Z * d[2]; }
    const pole = (S[3] - S[0]) * (S[7] - S[1]) - (S[4] - S[1]) * (S[6] - S[0]); if (Math.abs(pole) < 1e-9) continue;
    const xa = Math.max(0, Math.ceil(Math.min(S[0], S[3], S[6]) - .5)), xb = Math.min(W - 1, Math.floor(Math.max(S[0], S[3], S[6]) - .5)), ya = Math.max(0, Math.ceil(Math.min(S[1], S[4], S[7]) - .5)), yb = Math.min(H - 1, Math.floor(Math.max(S[1], S[4], S[7]) - .5));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const l0 = ((S[3] - x - .5) * (S[7] - y - .5) - (S[4] - y - .5) * (S[6] - x - .5)) / pole; if (l0 < 0) continue; const l1 = ((S[6] - x - .5) * (S[1] - y - .5) - (S[7] - y - .5) * (S[0] - x - .5)) / pole; if (l1 < 0 || l0 + l1 > 1) continue;
      const z = l0 * S[2] + l1 * S[5] + (1 - l0 - l1) * S[8], q = y * W + x; if (z < gl[q] - 1e-3) { gl[q] = z; kto[q] = t; tyl[q] = pole > 0 ? 1 : 0; }
    }
  }
  return { W, H, kto, tyl };
}
function oknoRzutu(p, { u, v }, h) { let a = Infinity, b = -Infinity, c = Infinity, e = -Infinity; for (let i = 0; i < p.length; i += 3) { const x = (p[i] * u[0] + p[i + 1] * u[1] + p[i + 2] * u[2]) / h, y = (p[i] * v[0] + p[i + 1] * v[1] + p[i + 2] * v[2]) / h; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > e) e = y; } const x0 = Math.floor(a) - 1, y0 = Math.floor(c) - 1; return [x0, y0, Math.ceil(b) - x0 + 1, Math.ceil(e) - y0 + 1]; }

/**
 * Gra rysuje jedną stronę ściany, więc ściana widziana z zewnątrz od tyłu to dziura: dostaje drugą stronę odsuniętą o ułamek promienia.
 * `odwracaj` (opis `zwrot: 'auto'`) — ściana widoczna WYŁĄCZNIE od tyłu zostaje odwrócona; bez zgody części nie wolno, bo wnętrze misy widać
 * z zewnątrz tylko od tyłu, a zwrot ma dobry. `najwiecej` — sufit dołożonych.
 */
export function naprawZwroty(w, najwiecej = Infinity, odwracaj = false, px = 460) {
  const nT = w.n / 3, pud = pudloN(w.p), rozm = Math.max(pud[3] - pud[0], pud[4] - pud[1], pud[5] - pud[2]), h = rozm / px, przod = new Uint32Array(nT), tyl = new Uint32Array(nT);
  for (const k of DOOKOLA) { const q = rzut(w.p, nT, k, h, oknoRzutu(w.p, k, h)); for (let i = 0; i < q.kto.length; i++) if (q.kto[i] >= 0) (q.tyl[i] ? tyl : przod)[q.kto[i]]++; }
  let odwrocone = 0; const druga = [];
  for (let t = 0; t < nT; t++) {
    if (!tyl[t]) continue;
    if (odwracaj && tyl[t] > przod[t] * 12) { odwroc(w, t); odwrocone++; if (przod[t] > 2) druga.push(t); } else if (tyl[t] > 1) druga.push(t);
  }
  druga.sort((a, b) => Math.max(tyl[b], przod[b]) - Math.max(tyl[a], przod[a])); const D = druga.slice(0, najwiecej); if (!D.length) return Object.assign(w, { odwrocone2: odwrocone, plecy: 0 });
  const n = w.n + D.length * 3, o = { n, p: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4), uv: null, luna: w.luna ? new Float32Array(n * 3) : null }, od = Math.min(.08, rozm / 5000); o.p.set(w.p); o.nor.set(w.nor); o.kol.set(w.kol); o.luna?.set(w.luna);
  D.forEach((t, i) => { for (let v = 0; v < 3; v++) { const z = t * 3 + 2 - v, c = w.n + i * 3 + v; for (let k = 0; k < 3; k++) { o.nor[c * 3 + k] = -w.nor[z * 3 + k]; o.p[c * 3 + k] = w.p[z * 3 + k] - w.nor[z * 3 + k] * od; } for (let k = 0; k < 4; k++) o.kol[c * 4 + k] = w.kol[z * 4 + k]; if (o.luna) for (let k = 0; k < 3; k++) o.luna[c * 3 + k] = w.luna[z * 3 + k]; } });
  return Object.assign(o, { odwrocone2: odwrocone, plecy: D.length });
}
function odwroc(w, t) { for (const [T, k] of [[w.p, 3], [w.nor, 3], [w.kol, 4], [w.luna, 3]]) if (T) for (let q = 0; q < k; q++) { const a = t * 3 * k + q, b = a + 2 * k, z = T[a]; T[a] = T[b]; T[b] = z; } for (let i = t * 9; i < t * 9 + 9; i++) w.nor[i] = -w.nor[i]; }

/** Miara poziomów wobec pełnego modelu: { tylem: udział pikseli poziomu widzianych od tyłu, obrys: średnie IoU sylwetki, barwa: [r, g, b] dzienna, swieci: jasność linii } */
export function miara(w, wzor = null, px = 200) {
  const pud = pudloN((wzor ?? w).p), h = Math.max(pud[3] - pud[0], pud[4] - pud[1], pud[5] - pud[2]) / px, s = [0, 0, 0], sw = [0, 0, 0]; let tylem = 0, ile = 0, iou = 0, dzienne = 0;
  for (const k of KIERUNKI) {
    const o = oknoRzutu((wzor ?? w).p, k, h), q = rzut(w.p, w.n / 3, k, h, o); let cz = 0, su = 0; const z = wzor ? (wzor.rzuty ??= new Map()).get(k) ?? wzor.rzuty.set(k, rzut(wzor.p, wzor.n / 3, k, h, o)).get(k) : null;
    for (let i = 0; i < q.kto.length; i++) {
      const t = q.kto[i], b = z ? z.kto[i] >= 0 : false, a = t >= 0 && !q.tyl[i]; if (a && b) cz++; if (a || b) su++; if (t < 0) continue;
      ile++; if (q.tyl[i]) { tylem++; continue; }
      const c = t * 12, kod = w.kol[c + 3], m = mocKodu(kod); if (m) for (let j = 0; j < 3; j++) sw[j] += w.kol[c + j] * m;
      else { const nz = w.nor[t * 9 + 2], E = .55 + .35 * nz, okna = udzialOkien(kod); for (let j = 0; j < 3; j++) s[j] += OKNA[j] * .6 * okna + w.kol[c + j] * E * (1 - okna); dzienne++; }
    }
    if (z) iou += cz / Math.max(1, su) / KIERUNKI.length;
  }
  return { tylem: tylem / Math.max(1, ile), obrys: wzor ? iou : 1, barwa: s.map((v) => v / Math.max(1, ile)), swieci: sw.map((v) => v / Math.max(1, ile)), pikseli: ile };
}
/** Poziom dostaje średnią barwę ścian i jasność linii pełnego modelu (mnożniki w granicach). */
function wyrownaj(w, wzor, m0) {
  const m = miara(w, wzor), ogr = (v, a, b) => Math.min(b, Math.max(a, v)), k = m0.barwa.map((v, j) => ogr(v / Math.max(m.barwa[j], 1e-4), .6, 1.6)), l0 = lum(...m0.swieci), l1 = lum(...m.swieci), s = l1 > 1e-4 ? ogr(l0 / l1, .3, 1.6) : 1;
  for (let i = 0; i < w.n; i++) { const kod = w.kol[i * 4 + 3], f = mocKodu(kod) ? [s, s, s] : udzialOkien(kod) === 1 ? null : k; if (f) for (let j = 0; j < 3; j++) w.kol[i * 4 + j] = Math.min(1, w.kol[i * 4 + j] * f[j]); }
  return miara(w, wzor);
}

/**
 * Poziom 2 budowli to kilkaset trójkątów: piętra nie mają w nim własnej geometrii i goła ściana bieleje, a nocą gaśnie. Ściana, za którą na pełnym
 * modelu widać na przemian okna i okapy, dostaje kod elewacji warstwowej, a barwę samych okapów. `traf` — promienie w pełny model `w0`.
 */
export function elewacjeZDaleka(w, w0, traf, r) {
  const luz = Math.min(90, r * .35); let ile = 0;
  for (let t = 0; t < w.n / 3; t++) {
    const kod = w.kol[t * 12 + 3], P = w.p.subarray(t * 9, t * 9 + 9); if (mocKodu(kod) || kod > .4) continue;
    const e = [P[3] - P[0], P[4] - P[1], P[5] - P[2]], f = [P[6] - P[0], P[7] - P[1], P[8] - P[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], d = Math.hypot(...n); if (!(d > 60) || Math.abs(n[2]) > d * .8) continue;
    let okna = 0, sciany = 0; const c = [0, 0, 0], N = Math.min(120, 24 + Math.round(d / 160));
    for (let i = 0; i < N; i++) { let u = (.5 + i * .7548776662) % 1, v = (.5 + i * .5698402909) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const o = [0, 1, 2].map((k) => P[k] + e[k] * u + f[k] * v + n[k] / d * luz), q = traf(o[0], o[1], o[2], -n[0] / d, -n[1] / d, -n[2] / d, luz * 2.4); if (q < 0) continue; const k0 = w0.kol[q * 12 + 3]; if (mocKodu(k0)) continue; if (udzialOkien(k0) > .5) okna++; else { sciany++; for (let k = 0; k < 3; k++) c[k] += w0.kol[q * 12 + k]; } }
    const s = okna / Math.max(1, okna + sciany); if (okna + sciany < N * .25 || s < .14) continue; const nowy = s > .86 ? .35 : FASADY.reduce((a, b) => (Math.abs(b[1] - s) < Math.abs(a[1] - s) ? b : a))[0]; ile++;
    for (let v = 0; v < 3; v++) { w.kol[t * 12 + v * 4 + 3] = nowy; if (sciany) for (let k = 0; k < 3; k++) w.kol[t * 12 + v * 4 + k] = c[k] / sciany; }
  }
  return ile;
}

// ── Zakamarki i łuna ──
const PROMIENI = 28;
const POLKULA = Array.from({ length: PROMIENI }, (_, i) => { const r = Math.sqrt((i + .5) / PROMIENI), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
/** Odsłonięcie (0…1) i łuna lamp (RGB) na narożnik: promienie po półkuli, próbka odsunięta ku środkowi dużej ściany, żeby ciemny kąt nie rozlewał się na całą. */
export function wypiek(w, traf, zasieg) {
  const ao = new Float32Array(w.n).fill(1), luna = new Float32Array(w.n * 3), pamiec = new Map(), skok = Math.max(.12, zasieg / 420), odsun = Math.max(.03, zasieg / 2600);
  const swiatlo = (px, py, pz, nx, ny, nz) => {
    const klucz = `${Math.round(px / skok)},${Math.round(py / skok)},${Math.round(pz / skok)},${Math.round(nx * 3)},${Math.round(ny * 3)},${Math.round(nz * 3)}`; let q = pamiec.get(klucz); if (q) return q;
    const s = nz < 0 ? -1 : 1, a = -1 / (s + nz), b = nx * ny * a, t = [1 + s * nx * nx * a, s * b, -s * nx], u = [b, s + ny * ny * a, -ny]; let cien = 0; const l = [0, 0, 0];
    for (const [x, y, z] of POLKULA) {
      const nr = traf(px + nx * odsun, py + ny * odsun, pz + nz * odsun, t[0] * x + u[0] * y + nx * z, t[1] * x + u[1] * y + ny * z, t[2] * x + u[2] * y + nz * z, zasieg); if (nr < 0) continue;
      const c = nr * 12, kod = w.kol[c + 3], m = mocKodu(kod); cien += 1 - traf.d / zasieg;
      if (m) for (let k = 0; k < 3; k++) l[k] += w.kol[c + k] * m; else if (Math.abs(kod - .35) < .03) for (let k = 0; k < 3; k++) l[k] += OKNA[k]; else if (Math.abs(kod - KOD_WODY) < .012) for (let k = 0; k < 3; k++) l[k] += w.kol[c + k] * .5;
    }
    q = [1 - cien / PROMIENI, l[0] / PROMIENI, l[1] / PROMIENI, l[2] / PROMIENI]; pamiec.set(klucz, q); return q;
  };
  for (let t = 0; t < w.n / 3; t++) {
    const kod = w.kol[t * 12 + 3]; if (mocKodu(kod)) continue;
    const P = (v, k) => w.p[t * 9 + v * 3 + k], c = [0, 1, 2].map((k) => (P(0, k) + P(1, k) + P(2, k)) / 3), bok = Math.max(...[[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(P(a, 0) - P(b, 0), P(a, 1) - P(b, 1), P(a, 2) - P(b, 2)))), f = Math.min(.34, .04 + bok / (zasieg * 6));
    for (let v = 0; v < 3; v++) { const i = t * 3 + v, q = swiatlo(...[0, 1, 2].map((k) => P(v, k) + (c[k] - P(v, k)) * f), w.nor[i * 3], w.nor[i * 3 + 1], w.nor[i * 3 + 2]); ao[i] = q[0]; luna[i * 3] = q[1]; luna[i * 3 + 1] = q[2]; luna[i * 3 + 2] = q[3]; }
  }
  if (w.luna) luna.set(w.luna);      // część zna swoje lampy lepiej
  return { ao, luna };
}

// ── Pakowanie ──
const u8 = (v) => Math.min(255, Math.max(0, Math.round(v * 255)));
function osmioscian(x, y, z) { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s; if (z < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1), b = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; v = b; } return u8(u * .5 + .5) * 256 + u8(v * .5 + .5); }
/** Narożniki → { v: bajty (STRIDE na wierzchołek), idx, ile, pudlo } ze wspólnymi wierzchołkami i kolejnością pod kartę. */
export function spakuj(w, W, rodzajSzkla = false) {
  const pud = pudloN(w.p), sk = [0, 1, 2].map((k) => 65535 / Math.max(pud[k + 3] - pud[k], 1e-6)), a16 = new Uint16Array(w.n * 8), a8 = new Uint8Array(a16.buffer), a32 = new Uint32Array(a16.buffer);
  for (let i = 0; i < w.n; i++) {
    for (let k = 0; k < 3; k++) a16[i * 8 + k] = Math.round((w.p[i * 3 + k] - pud[k]) * sk[k]); a16[i * 8 + 3] = osmioscian(w.nor[i * 3], w.nor[i * 3 + 1], w.nor[i * 3 + 2]);
    const b = i * 16 + 8; for (let k = 0; k < 3; k++) a8[b + k] = u8(Math.sqrt(Math.min(1, Math.max(0, w.kol[i * 4 + k])))); a8[b + 3] = u8(w.kol[i * 4 + 3]);
    if (rodzajSzkla) { a8[b + 4] = Math.round((w.kol[i * 4 + 3] - .471) * 1000); continue; }
    a8[b + 4] = u8(W ? W.ao[i] : 1); if (W) for (let k = 0; k < 3; k++) a8[b + 5 + k] = u8(Math.sqrt(Math.min(1, W.luna[i * 3 + k] / LUNA)));
  }
  let rozm = 1024; while (rozm < w.n * 2) rozm *= 2; const tab = new Int32Array(rozm).fill(-1), skad = [], nr = new Uint32Array(w.n);
  for (let i = 0; i < w.n; i++) { const o = i * 4; let h = (Math.imul(a32[o], 0x9e3779b1) ^ Math.imul(a32[o + 1], 0x85ebca77) ^ Math.imul(a32[o + 2], 0xc2b2ae3d) ^ Math.imul(a32[o + 3], 0x27d4eb2f)) >>> 0; h = (h ^ h >>> 15) & rozm - 1; for (;;) { const j = tab[h]; if (j < 0) { tab[h] = skad.length; nr[i] = skad.length; skad.push(i); break; } const s = skad[j] * 4; if (a32[s] === a32[o] && a32[s + 1] === a32[o + 1] && a32[s + 2] === a32[o + 2] && a32[s + 3] === a32[o + 3]) { nr[i] = j; break; } h = h + 1 & rozm - 1; } }
  const idx = [], ta = (v, u) => a16[skad[v] * 8] === a16[skad[u] * 8] && a16[skad[v] * 8 + 1] === a16[skad[u] * 8 + 1] && a16[skad[v] * 8 + 2] === a16[skad[u] * 8 + 2];
  for (let t = 0; t < w.n; t += 3) { const a = nr[t], b = nr[t + 1], c = nr[t + 2]; if (!ta(a, b) && !ta(b, c) && !ta(a, c)) idx.push(a, b, c); }
  if (!idx.length) idx.push(0, 0, 0);
  const I = Uint32Array.from(idx), [mapa, ile] = MeshoptEncoder.reorderMesh(I, true, true), v = new Uint32Array(ile * 4); for (let j = 0; j < mapa.length; j++) if (mapa[j] !== 0xffffffff) v.set(a32.subarray(skad[j] * 4, skad[j] * 4 + 4), mapa[j] * 4);
  return { v: new Uint8Array(v.buffer), idx: I, ile, pudlo: pud, trojkaty: I.length / 3 };
}

// ── Model ──
const zaokr = (t, k = 100) => t.map((v) => Math.round(v * k) / k);
/** Promień kuli wokół środka pudła i sam środek: od niej liczą się progi. */
export function kula(pud) { const s = [0, 1, 2].map((k) => (pud[k] + pud[k + 3]) / 2); return { s, r: Math.hypot(pud[3] - s[0], pud[4] - s[1], pud[5] - s[2]) }; }
/** Trójkąt o boku e ma `px` pikseli z tej odległości [m] (1080 wierszy, 50°). */
const zPikseli = (e, px) => e * 1158 / px;
export function progiModelu(opis, pola, trojkaty, r) {
  if (opis.progi) return opis.progi.map(Number); const e = (k) => Math.sqrt(2 * pola[k] / Math.max(1, trojkaty[k]));
  const m1 = Math.min(2500, Math.max(250, zPikseli(e(1), 9))), m2 = Math.min(13000, Math.max(m1 * 2.2, zPikseli(e(2), 9)));
  return [Math.round(m1), Math.round(m2), Math.round(Math.min(90000, Math.max(m2 * 1.5, r * 2 * 1158 / 1.3)))];
}
/** Pole `luna` warstwy (światło lamp policzone przez część), którego nie zna wspólne czytanie surowych plików. */
function lunaSurowa(kat, id, opis) { let b = null; return (n) => { const w = opis.warstwy[n], q = w.pola.l; if (!q) return null; b ??= fs.readFileSync(path.join(kat, `${id}.bin`)); return new Float32Array(b.buffer.slice(b.byteOffset + q[0], b.byteOffset + q[0] + w.narozniki * 12)); }; }
/** Drzewa bliżej siebie niż oczko [m] sklejają się w kępę; model z mniejszą liczbą drzew zostaje bez kęp. */
const KEPA = { oczko: 15, od: 12, boki: 5 };
/**
 * Poziom 1 z zielenią. Obrazki drzew (`zestawDrzewa.js`) kończą się po kilku kilometrach i liście palmy bez nich robiły się szare, więc na dalszym modelu
 * stoją kępy: korona z pięciu trójkątów. Dokładane po wyrównaniu barwy, żeby ciemna zieleń nie rozjaśniała reszty modelu.
 */
export function zKepami(w, drzewa) {
  if (!drzewa || drzewa.length < KEPA.od) return w;
  const grupy = new Map(); for (const d of drzewa) { const k = `${Math.floor(d[0] / KEPA.oczko)},${Math.floor(d[1] / KEPA.oczko)},${Math.floor(d[2] / 9)}`; (grupy.get(k) ?? grupy.set(k, []).get(k)).push(d); }
  const m = KEPA.boki, ile = grupy.size * m * 3, p = new Float32Array(w.n * 3 + ile * 3), nor = new Float32Array(w.n * 3 + ile * 3), kol = new Float32Array(w.n * 4 + ile * 4), luna = w.luna ? new Float32Array(w.n * 3 + ile * 3) : null; p.set(w.p.subarray(0, w.n * 3)); nor.set(w.nor.subarray(0, w.n * 3)); kol.set(w.kol.subarray(0, w.n * 4)); luna?.set(w.luna.subarray(0, w.n * 3));
  let o = w.n, nr = 0; const sr = (l, k) => l.reduce((s, d) => s + d[k], 0) / l.length;
  for (const l of grupy.values()) {
    const x = sr(l, 0), y = sr(l, 1), z = sr(l, 2), h = sr(l, 3), r = Math.max(...l.map((d) => Math.hypot(d[0] - x, d[1] - y) + Math.min(5.5, Math.max(1.2, d[4])) * .85)), q = Math.sin(++nr * 12.9898) * 43758.5453, los = q - Math.floor(q), barwa = [0, 1, 2].map((k) => Math.min(.2, [.040, .078, .020][k] * (.8 + .5 * los) * sr(l, 7 + k)));
    const kr = (i) => { const f = 2 * Math.PI * i / m + nr * 1.7; return [Math.cos(f), Math.sin(f)]; };
    for (let i = 0; i < m; i++) { const a = kr(i), b = kr(i + 1); for (const [c, wierzch] of [[a, 0], [b, 0], [a, 1]]) { p.set(wierzch ? [x, y, z + h * .96] : [x + c[0] * r, y + c[1] * r, z + h * .42], o * 3); nor.set(wierzch ? [0, 0, 1] : [c[0] * .8, c[1] * .8, .6], o * 3); kol.set([...barwa, 0], o * 4); o++; } }
  }
  return { ...w, n: o, p, nor, kol, luna, uv: null };
}
export function budujModel(id, kat) {
  const { opis: surowy, warstwy } = czytajSurowe(id, kat), opis = surowy.opis ?? {}, uwagi = [], dzienne = [];
  const lampy = lunaSurowa(kat, id, surowy), wez = (n) => { if (!warstwy[n]) return null; const w = doRamy({ ...warstwy[n], luna: lampy(n) }); if (w.zerowe) dzienne.push(`${n}: ${w.zerowe} zerowych`); return w; };
  let p0 = wez('poziom0'); const jestSzklo = wybierz(p0, kodSzkla); if (jestSzklo.n) uwagi.push(`poziom 0 ma ${jestSzklo.n / 3} trójkątów szkła: przenieś je do „szklo”`);
  const wlasne = p0.n / 3; if (opis.obie_strony && !p0.luna) { const q = drugaStrona(p0); if (q.plecy) { dzienne.push(`druga strona: ${q.plecy}`); p0 = q; } }
  // dom z kilkoma arkuszami (balustrady, daszki) kontra bryła otwarta z natury (półka, mur oporowy, misa), której tyłu gra nie pokazuje
  const auto = opis.zwrot === 'auto', przed = miara(p0).tylem, otwarta = !!opis.otwarte || !auto && przed > .08;
  if (!otwarta && przed > .002) { p0 = naprawZwroty(p0, Math.round(p0.n / 3 * .3), auto); dzienne.push(`ściany tyłem do widza: ${(przed * 100).toFixed(1)}% pikseli; druga strona ${p0.plecy}${auto ? `, odwrócone ${p0.odwrocone2}` : ''}`); }
  else if (otwarta && !opis.otwarte) uwagi.push(`${(przed * 100).toFixed(0)}% pikseli widać od tyłu ścian: jeśli to bryła otwarta z natury, wpisz w opis „otwarte: True”, jeśli zwroty są niepewne — „zwrot: 'auto'”`);
  const T0 = p0.n / 3, traf0 = drzewo(p0), cele = [Math.max(24, Math.round(T0 * .1)), Math.max(12, Math.round(T0 * .01))], poz = [p0];
  for (const k of [1, 2]) {
    let w = wez(`poziom${k}`);
    if (!w) { if (T0 <= cele[k - 1] * 1.3) w = p0; else { const g = (k === 1 ? poziomSredni : poziomDaleki)({ ...p0, uv: null }, traf0, cele[k - 1]); w = rozpisz(g); dzienne.push(`poziom ${k} z odchudzenia, ${g.opis}`); } }
    if (w !== p0 && !otwarta && miara(w).tylem > .002) { const T = w.n / 3; w = naprawZwroty(w, Math.round(T * .3), auto); if (w.plecy) dzienne.push(`poziom ${k}: druga strona ${w.plecy}`); }
    if (k === 2 && w !== p0) { const n = elewacjeZDaleka(w, p0, traf0, kula(pudloN(p0.p)).r); if (n) dzienne.push(`poziom 2: ${n} ścian z warstwami okien`); }
    poz.push(w);
  }
  const m0 = miara(p0), miary = [m0]; for (const k of [1, 2]) miary.push(poz[k] === p0 ? m0 : wyrownaj(poz[k], p0, m0));
  const drzewa = surowy.drzewa?.map(([x, y, z, h, r, o, ...q]) => [x, -y, z, h, r, -o, ...q]); if (poz[1] !== p0) poz[1] = zKepami(poz[1], drzewa);
  const pA = pudloN(p0.p), pB = pudloN(poz[1].p), pud = pA.map((v, i) => (i < 3 ? Math.min : Math.max)(v, pB[i])), K = kula(pud), zasieg = Math.min(420, Math.max(3, K.r * .55)), siatki = [];
  for (const [k, w] of poz.entries()) siatki.push(k && w === p0 ? siatki[0] : spakuj(w, wypiek(w, k ? drzewo(w) : traf0, zasieg)));
  const pola = poz.map(poleSiatki), tr = siatki.map((s) => s.trojkaty), wpis = { nazwa: opis.nazwa ?? id, pudlo: zaokr(pud), srodek: zaokr(K.s), r: Math.round(K.r * 100) / 100, progi: progiModelu(opis, pola, tr, K.r), trojkaty: tr, budzet: opis.budzet ?? (wlasne > 14000 ? 60000 : 12000), wlasne };
  if (opis.ruch) wpis.ruch = opis.ruch; if (drzewa) wpis.drzewa = drzewa;
  const wynik = { wpis, siatki, szklo: null, ekrany: [] };
  const sz = wez('szklo'); if (sz) { const m = { ...sz, kol: sz.kol }; wynik.szklo = [spakuj(m, null, true)]; const zwykle = wybierz(sz, (a) => a < .4745); wpis.szkloTr = m.n / 3; if (zwykle.n / 3 > 300 && zwykle.n === sz.n) wynik.szklo.push(spakuj(szkloSrednie(zwykle, 160), null, true)); }
  for (const n of Object.keys(warstwy)) if (n.startsWith('ekran-')) {
    const w = wez(n), d = new Float32Array(w.n * 8); let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < w.n; i++) { d.set(w.p.subarray(i * 3, i * 3 + 3), i * 8); d.set(w.nor.subarray(i * 3, i * 3 + 3), i * 8 + 3); d[i * 8 + 6] = w.uv[i * 2]; d[i * 8 + 7] = w.uv[i * 2 + 1]; u0 = Math.min(u0, w.uv[i * 2]); u1 = Math.max(u1, w.uv[i * 2]); v0 = Math.min(v0, w.uv[i * 2 + 1]); v1 = Math.max(v1, w.uv[i * 2 + 1]); }
    if (v0 < -.01 || v1 > 1.01) uwagi.push(`ekran ${n.slice(6)}: V od ${v0.toFixed(2)} do ${v1.toFixed(2)}, a ma być 0…1`);
    wynik.ekrany.push({ nazwa: n.slice(6), v: new Uint8Array(d.buffer), ile: w.n, u: zaokr([u0, u1]) });
  }
  // Kontrola
  const { budzet } = wpis; if (wlasne > budzet * 1.02) uwagi.push(`poziom 0 ma ${wlasne} trójkątów, limit ${budzet}`);
  if (tr[1] > Math.max(400, budzet * .16)) uwagi.push(`poziom 1 ma ${tr[1]} trójkątów, a ma mieć ok. ${Math.round(budzet * .1)}`); if (tr[2] > Math.max(120, budzet * .02)) uwagi.push(`poziom 2 ma ${tr[2]} trójkątów, a ma mieć ok. ${Math.round(budzet * .01)}`);
  miary.forEach((m, k) => { if (!otwarta && m.tylem > .02) uwagi.push(`poziom ${k}: ${(m.tylem * 100).toFixed(1)}% pikseli widać od tyłu ściany (dziura albo zła normalna; arkusze: opis obie_strony)`); if (k && m.obrys < (k === 1 ? .90 : .80)) uwagi.push(`poziom ${k}: sylwetka zgadza się w ${(m.obrys * 100).toFixed(0)}%`); });
  wpis.kontrola = miary.map((m) => ({ tylem: Math.round(m.tylem * 1e4) / 1e4, obrys: Math.round(m.obrys * 1e3) / 1e3, barwa: zaokr(m.barwa, 1e4), swieci: Math.round(lum(...m.swieci) * 1e4) / 1e4 }));
  return { ...wynik, uwagi, dzienne };
}

/** Bufory modelu zakodowane meshoptem, jeden za drugim: { wpis (adresy względem początku), dane } */
export function zakoduj(m) {
  const kaw = []; let od = 0; const dodaj = (b) => { kaw.push(b); const o = od; od += b.length; return [o, b.length]; };
  const siatka = (s) => ({ v: [...dodaj(MeshoptEncoder.encodeVertexBuffer(s.v, s.ile, STRIDE)), s.ile], i: [...dodaj(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(s.idx.buffer, s.idx.byteOffset, s.idx.byteLength), s.idx.length, 4)), s.idx.length], pudlo: s.pudlo.map((v) => Math.round(v * 1e4) / 1e4) });
  const pam = new Map(), raz = (s) => { let q = pam.get(s); if (!q) pam.set(s, q = siatka(s)); return q; };
  const wpis = { ...m.wpis, poziomy: m.siatki.map(raz) }; if (m.szklo) wpis.szklo = m.szklo.map(raz);
  if (m.ekrany.length) wpis.ekrany = m.ekrany.map((e) => ({ nazwa: e.nazwa, u: e.u, v: [...dodaj(MeshoptEncoder.encodeVertexBuffer(e.v, e.ile, STRIDE_EKRANU)), e.ile] }));
  return { wpis, dane: Buffer.concat(kaw.map((b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength))) };
}
const przesun = (wpis, o) => { const q = structuredClone(wpis), s = (a) => { a[0] += o; }, byly = new Set(); for (const g of [...q.poziomy, ...(q.szklo ?? [])]) if (!byly.has(g)) { byly.add(g); s(g.v); s(g.i); } for (const e of q.ekrany ?? []) s(e.v); return q; };

function zrob({ czesc, id, swieze }) {
  const t0 = performance.now(), kat = path.join(SUROWE, czesc), odcisk = JSON.parse(fs.readFileSync(path.join(kat, `${id}.json`), 'utf8')).odcisk + '-' + WERSJA + '.' + WYPIEK, plik = path.join(PAMIEC, czesc, `${id}`);
  if (!swieze && fs.existsSync(plik + '.json')) { const q = JSON.parse(fs.readFileSync(plik + '.json', 'utf8')); if (q.odcisk === odcisk) return { czesc, id, ...q, zPamieci: true }; }
  const m = budujModel(id, kat), { wpis, dane } = zakoduj(m), q = { odcisk, wpis, uwagi: m.uwagi, dzienne: m.dzienne, bajty: dane.length, czas: (performance.now() - t0) / 1000 };
  fs.mkdirSync(path.dirname(plik), { recursive: true }); fs.writeFileSync(plik + '.bin', dane); fs.writeFileSync(plik + '.json', JSON.stringify(q)); return { czesc, id, ...q };
}

/** Kilka części eksportuje naraz, a manifest jest jeden: czytanie i zapis idą po kolei. Blokada starsza niż minuta jest po ubitym procesie. */
async function wezZapis() {
  const b = path.join(KORZEN, '.tmp/miasto-b/zapis.lock'); fs.mkdirSync(path.dirname(b), { recursive: true });
  for (;;) { try { fs.mkdirSync(b); return () => fs.rmdirSync(b); } catch { try { if (Date.now() - fs.statSync(b).mtimeMs > 60000) fs.rmdirSync(b); } catch { /* właśnie zwolniona */ } await new Promise((ok) => setTimeout(ok, 150)); } }
}

/** Zapis przez plik obok i zamianę nazwy: gra i podgląd nigdy nie czytają pliku w połowie pisania. Bez zmian w treści plik zostaje. */
function podmien(cel, dane) {
  const b = Buffer.from(dane); if (fs.existsSync(cel) && fs.statSync(cel).size === b.length && fs.readFileSync(cel).equals(b)) return;
  const obok = `${cel}.${process.pid}.tmp`; fs.writeFileSync(obok, b); for (let i = 0; ; i++) { try { fs.renameSync(obok, cel); return; } catch (e) { if (i > 20) { fs.rmSync(obok, { force: true }); throw e; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); } }      // Windows: serwer trzyma plik otwarty
}

async function main() {
  const par = process.argv.slice(2), chce = par.filter((a) => !a.startsWith('--')), swieze = par.includes('--swieze'), sprawdz = par.includes('--sprawdz');
  const czesci = fs.readdirSync(SUROWE).filter((k) => fs.existsSync(path.join(SUROWE, k, 'rozstaw.json')) && (!chce.length || chce.includes(k))).sort(), kolejka = [], roz = {}, wyn = {};
  for (const cz of czesci) { roz[cz] = JSON.parse(fs.readFileSync(path.join(SUROWE, cz, 'rozstaw.json'), 'utf8')); for (const id of roz[cz].modele) kolejka.push({ czesc: cz, id, swieze, rozm: fs.statSync(path.join(SUROWE, cz, `${id}.bin`)).size }); }
  kolejka.sort((a, b) => b.rozm - a.rozm); const ile = Math.min(kolejka.length, Number(par.find((a) => a.startsWith('--watki='))?.slice(8) ?? 4)); let zlych = 0;
  await Promise.all(Array.from({ length: ile }, () => new Promise((ok, zle) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { miastoB: true } }), dalej = () => (kolejka.length ? w.postMessage(kolejka.shift()) : w.terminate().then(ok));
    w.on('error', zle); w.on('message', (q) => { if (q) { if (q.blad) { zlych++; console.log(`!! ${q.czesc}/${q.id}: ${q.blad}`); } else { (wyn[q.czesc] ??= {})[q.id] = q; const k = q.wpis.kontrola; console.log(`${q.czesc}/${q.id}: ${q.wpis.trojkaty.join(' / ')}${q.wpis.szkloTr ? ` + szkło ${q.wpis.szkloTr}` : ''}, progi ${q.wpis.progi.join(' / ')} m, sylwetka ${k.slice(1).map((m) => (m.obrys * 100).toFixed(0) + '%').join(' / ')}, ${(q.bajty / 1024).toFixed(0)} kB${q.zPamieci ? '' : `, ${q.czas.toFixed(1)} s`}${q.uwagi.map((u) => '\n    ! ' + u).join('')}${q.zPamieci ? '' : q.dzienne.map((u) => '\n    ' + u).join('')}`); } } dalej(); });
  })));
  if (sprawdz) { console.log('Sama kontrola: nic nie zapisano w assets.'); process.exitCode = zlych ? 1 : 0; return; }
  const oddaj = await wezZapis(); try {
  fs.mkdirSync(ZESTAW, { recursive: true }); const cel = path.join(ZESTAW, 'miasto-b.json'), stare = fs.existsSync(cel) ? JSON.parse(fs.readFileSync(cel, 'utf8')) : null, M = stare?.wersja === WERSJA ? stare : { wersja: WERSJA, czesci: {}, modele: {}, rozstaw: {} };
  for (const cz of czesci) {
    for (const [id, m] of Object.entries(M.modele)) if (m.czesc === cz) delete M.modele[id]; delete M.rozstaw[cz];
    const kaw = []; let od = 0; for (const id of roz[cz].modele) { const q = wyn[cz]?.[id]; if (!q) continue; if (M.modele[id]) { console.log(`!! ${cz}/${id}: ten id ma już część „${M.modele[id].czesc}”, pomijam`); zlych++; continue; } const b = fs.readFileSync(path.join(PAMIEC, cz, `${id}.bin`)); M.modele[id] = { czesc: cz, ...przesun(q.wpis, od) }; kaw.push(b); od += b.length; }
    const b = Buffer.concat(kaw); podmien(path.join(ZESTAW, `${cz}.bin`), b); M.czesci[cz] = { plik: `${cz}.bin`, bajty: b.length, odcisk: crypto.createHash('sha1').update(b).digest('hex').slice(0, 12) };
  }
  for (const cz of czesci) M.rozstaw[cz] = roz[cz].miejsca;
  for (const [cz, r] of Object.entries(M.rozstaw)) for (const id of Object.keys(r)) if (!M.modele[id]) console.log(`!! ${cz} stawia „${id}”, a takiego modelu w zestawie jeszcze nie ma`);
  const uzyte = new Set(Object.values(M.rozstaw).flatMap((r) => Object.keys(r))), bez = Object.keys(M.modele).filter((id) => !uzyte.has(id)); if (bez.length) console.log(`   bez miejsca w rozstaw(): ${bez.join(', ')}`);
  const poId = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])); M.czesci = poId(M.czesci); M.modele = poId(M.modele); M.rozstaw = poId(M.rozstaw); podmien(cel, JSON.stringify(M) + '\n');
  const S = Object.entries(M.modele); console.log(`Zestaw: ${S.length} modeli, ${Object.values(M.rozstaw).flatMap((r) => Object.values(r)).reduce((s, q) => s + q.length, 0)} sztuk, poziom 0 razem ${S.reduce((s, [, m]) => s + m.trojkaty[0], 0)} trójkątów, ${(Object.values(M.czesci).reduce((s, q) => s + q.bajty, 0) / 1048576).toFixed(1)} MB`); if (zlych) process.exitCode = 1;
  } finally { oddaj(); }
}
if (!isMainThread && workerData?.miastoB) { await gotowe(); parentPort.on('message', (q) => { let w; try { w = zrob(q); } catch (e) { w = { ...q, blad: e.stack.split('\n').slice(0, 3).join(' | ') }; } parentPort.postMessage(w); }); parentPort.postMessage(null); }
else if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { await gotowe(); await main(); }
