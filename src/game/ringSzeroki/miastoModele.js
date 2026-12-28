// MODELE MIASTA W JEDNEJ PULI (czyste): domy z pliku (`scripts/miasto-wojskowe/domy-gry.mjs`) i bryły liczone w grze (`miastoBryly.js`) w tym samym zapisie, więc rysuje je jeden materiał.
//
// Wierzchołek to cztery liczby u32:
//   [0] x | y << 16, [1] z | normalna 8 + 8 << 16 (ośmiościan)      położenie w pudle modelu
//   [2] barwa r | g | b (pierwiastek, po 8 bitów) | K << 24         K < 128: chropowatość K / 127; K ≥ 128: rodzaj powierzchni K − 128 z `POWIERZCHNIE`
//   [3] światło własne r | g | b (pierwiastek z e / 4) albo, przy powierzchni z miejscem, u | v << 16 po ćwierć metra
import { TWORZYWA_MIASTA } from './miastoBufor.js';

/** Statki przy pirsach: okręty floty i frachtowce portu. */
export const STATKI_DOKOW = Object.freeze(['aquila', 'pancernik', 'niszczyciel', 'velox', 'm03', 'statek-62', 'statek-96', 'statek-150', 'statek-220']);
/** Domy, które robią sylwetkę miasta: mają średni poziom bez płyt stropów (`domy-gry.mjs`). Pozostałe za progiem pełnego modelu stają się od razu pudłami z piętrami liczonymi w shaderze. */
export const WYSOKIE = /^(fala|zespol-terra|wieza-terra|oslona-terra|tn-b[nxwsl]-.*-[wh]-)/;
/** Dom widoczny z każdej odległości ma co najmniej tyle [m³ obwiedni]. */
export const CIEZKI = 6e5;
export const POWIERZCHNIE = Object.freeze({ okna: 0, piętraZMiejsca: 1, FASADA: 2, TECHNIKA: 3, SKORUPA: 4, KOPULA: 5 });
const { round, max, min, sqrt, abs } = Math, b8 = (v) => max(0, min(255, round(v))), pierw = (v) => b8(sqrt(max(0, v)) * 255);
const osmio = (x, y, z) => { const s = abs(x) + abs(y) + abs(z) || 1; let u = x / s, v = y / s; if (z < 0) { const a = (1 - abs(v)) * (u < 0 ? -1 : 1), b = (1 - abs(u)) * (v < 0 ? -1 : 1); u = a; v = b; } return b8((u + 1) * 127.5) | b8((v + 1) * 127.5) << 8; };

/** M = { n, P, N, C (rgb + chropowatość), E, U, R (0 zwykła, 2 okna z kratki, 3 piętra z miejsca), I } → { v: Uint32Array, i: Uint32Array, pudlo: [6] }. */
export function spakujSiatke(M) {
  const w = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < 3 * M.n; i++) { const k = i % 3; w[k] = min(w[k], M.P[i]); w[k + 3] = max(w[k + 3], M.P[i]); } for (let k = 0; k < 3; k++) w[k + 3] = max(w[k + 3], w[k] + .01);
  const v = new Uint32Array(4 * M.n), q = (i, k) => max(0, min(65535, round((M.P[3 * i + k] - w[k]) / (w[k + 3] - w[k]) * 65535)));
  for (let i = 0; i < M.n; i++) { const o = 4 * i, r = M.R?.[i] ?? 0, uv = M.K ? M.K[i] >= 0 : r === 2; v[o] = q(i, 0) | q(i, 1) << 16; v[o + 1] = q(i, 2) | osmio(M.N[3 * i], M.N[3 * i + 1], M.N[3 * i + 2]) << 16; v[o + 2] = pierw(M.C[4 * i]) | pierw(M.C[4 * i + 1]) << 8 | pierw(M.C[4 * i + 2]) << 16 | (M.K && M.K[i] >= 0 ? 128 + M.K[i] : r === 2 ? 128 : r === 3 ? 129 : b8(M.C[4 * i + 3] * 127) & 127) << 24; v[o + 3] = uv ? (round(max(0, M.U[2 * i]) * 4) & 65535) | (round(max(0, M.U[2 * i + 1]) * 4) & 65535) << 16 : pierw(M.E[3 * i] / 4) | pierw(M.E[3 * i + 1] / 4) << 8 | pierw(M.E[3 * i + 2] / 4) << 16; }
  return { v, i: Uint32Array.from(M.I), pudlo: w };
}
const KOD = { FASADA: POWIERZCHNIE.FASADA, TECHNIKA: POWIERZCHNIE.TECHNIKA, SKORUPA: POWIERZCHNIE.SKORUPA, KOPULA: POWIERZCHNIE.KOPULA };
/** `Bufor` z `miastoBryly.js` → ten sam zapis co domy. */
export function zBufora(B) {
  const n = B.ile, C = new Float32Array(4 * n), E = new Float32Array(3 * n), K = new Int8Array(n).fill(-1); for (let i = 0; i < n; i++) { const t = TWORZYWA_MIASTA[B.m[i]]; if (t.moc) { C.set([.02, .02, .02, t.szorst], 4 * i); E.set(t.barwa.map((c) => c * t.moc), 3 * i); } else C.set([...t.barwa, t.szorst], 4 * i); if (t.uv) K[i] = KOD[t.nazwa]; }
  return spakujSiatke({ n, P: B.p, N: B.n, C, E, U: B.uv, K, I: B.idx });
}

// ── Plik: nagłówek JSON (długość u32), za nim wierzchołki i indeksy wszystkich modeli ──
export function spakujPlik(modele) {
  const opis = [], cz = []; let nv = 0, ni = 0; for (const m of modele) opis.push({ nazwa: m.nazwa, front: m.front, poziomy: m.poziomy.map((p) => { const q = { v: [nv, p.v.length / 4], i: [ni, p.i.length], pudlo: p.pudlo.map((x) => Math.round(x * 1000) / 1000) }; nv += p.v.length / 4; ni += p.i.length; return q; }) });
  const j = new TextEncoder().encode(JSON.stringify(opis)), od = 8 + (j.length + 3 & ~3), b = new Uint8Array(od + 16 * nv + 4 * ni), d = new DataView(b.buffer); d.setUint32(0, j.length, true); d.setUint32(4, nv, true); b.set(j, 8); const V = new Uint32Array(b.buffer, od, 4 * nv), I = new Uint32Array(b.buffer, od + 16 * nv, ni); let a = 0, c = 0; for (const m of modele) for (const p of m.poziomy) { V.set(p.v, a); a += p.v.length; I.set(p.i, c); c += p.i.length; } return b;
}
/** Rozpakowany plik → [{ nazwa, front, poziomy: [{ v, i, pudlo }] }]. */
export function czytajPlik(bajty) {
  const b = bajty.byteOffset % 4 ? bajty.slice() : bajty, d = new DataView(b.buffer, b.byteOffset), nj = d.getUint32(0, true), nv = d.getUint32(4, true), od = 8 + (nj + 3 & ~3), opis = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + nj))), V = new Uint32Array(b.buffer, b.byteOffset + od, 4 * nv), I = new Uint32Array(b.buffer, b.byteOffset + od + 16 * nv, (b.byteLength - od - 16 * nv) / 4);
  return opis.map((m) => ({ nazwa: m.nazwa, front: m.front, poziomy: m.poziomy.map((p) => ({ v: V.subarray(4 * p.v[0], 4 * (p.v[0] + p.v[1])), i: I.subarray(p.i[0], p.i[0] + p.i[1]), pudlo: p.pudlo })) }));
}
