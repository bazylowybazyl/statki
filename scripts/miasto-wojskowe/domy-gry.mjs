// DOMY I STATKI MIASTA WOJSKOWEGO DLA GRY: przyjęte modele uproszczone do dwóch poziomów, po 16 bajtów na wierzchołek. Czyta to, co rozpakował `modele.mjs` (źródła modeli leżą poza gitem).
//   node scripts/miasto-wojskowe/domy-gry.mjs            → assets/terra-nova/miasto-w/domy.bin (gzip)
// Układ pliku: `src/game/ringSzeroki/miastoModele.js`.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier as S } from 'meshoptimizer';
import { MODELE } from '../../src/game/ringSzeroki/miastoKwartal.js';
import { STATKI_DOKOW, spakujPlik, spakujSiatke } from '../../src/game/ringSzeroki/miastoModele.js';
await S.ready;
const DANE = new URL('../../../../.tmp/miasto-wojskowe/dane/modele/', import.meta.url), WY = new URL('../../assets/terra-nova/miasto-w/', import.meta.url); mkdirSync(WY, { recursive: true });
function czytaj(nazwa, p) {
  const j = JSON.parse(readFileSync(new URL(`${nazwa}.${p}.json`, DANE))), b = readFileSync(new URL(`${nazwa}.${p}.bin`, DANE)), n = j.n, t = j.t; let o = 0; const f = (k) => { const a = new Float32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + 4 * k)); o += 4 * k; return a; };
  const P = f(3 * n), N = f(3 * n), C = f(4 * n), E = f(3 * n), U = f(2 * n), I = new Uint32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + 12 * t)); o += 12 * t; return { n, t, P, N, C, E, U, I, S: new Uint8Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + t)), front: j.front ?? 0 };
}
/** Skleja wierzchołki o tym samym miejscu i podobnej barwie: domy tn2 mają osobne na każdy trójkąt, a bez sklejenia nie ma czego upraszczać. */
function sklej(M) {
  const m = new Map(), nr = new Uint32Array(M.n), w = { P: [], N: [], C: [], E: [], U: [], R: [] }, rod = new Uint8Array(M.n); for (let t = 0; t < M.t; t++) for (let k = 0; k < 3; k++) rod[M.I[3 * t + k]] = M.S[t];
  for (let i = 0; i < M.n; i++) {
    const q = (a, k, z) => Math.round(a[k] * z), klucz = [q(M.P, 3 * i, 20), q(M.P, 3 * i + 1, 20), q(M.P, 3 * i + 2, 20), q(M.N, 3 * i, 4), q(M.N, 3 * i + 1, 4), q(M.N, 3 * i + 2, 4), q(M.C, 4 * i, 12), q(M.C, 4 * i + 1, 12), q(M.E, 3 * i, 6), rod[i]].join(); let v = m.get(klucz);
    if (v === undefined) { m.set(klucz, v = w.R.length); for (let k = 0; k < 3; k++) { w.P.push(M.P[3 * i + k]); w.N.push(M.N[3 * i + k]); w.E.push(M.E[3 * i + k]); } for (let k = 0; k < 4; k++) w.C.push(M.C[4 * i + k]); w.U.push(M.U[2 * i], M.U[2 * i + 1]); w.R.push(rod[i]); } nr[i] = v;
  }
  const I = []; for (let t = 0; t < M.t; t++) { if (M.S[t] === 1) continue; const a = nr[M.I[3 * t]], b = nr[M.I[3 * t + 1]], c = nr[M.I[3 * t + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }      // szyby otwartych balkonów pomijamy
  return { n: w.R.length, P: Float32Array.from(w.P), N: Float32Array.from(w.N), C: Float32Array.from(w.C), E: Float32Array.from(w.E), U: Float32Array.from(w.U), R: Uint8Array.from(w.R), I: Uint32Array.from(I) };
}
function uprosc(M, cel, blad, flagi) {
  if (M.I.length / 3 <= cel) return M; const A = new Float32Array(9 * M.n); for (let i = 0; i < M.n; i++) A.set([M.N[3 * i], M.N[3 * i + 1], M.N[3 * i + 2], M.C[4 * i], M.C[4 * i + 1], M.C[4 * i + 2], M.E[3 * i], M.E[3 * i + 1], M.E[3 * i + 2]], 9 * i);
const [I] = S.simplifyWithAttributes(M.I, M.P, 3, A, 9, [.25, .25, .25, .5, .5, .5, .25, .25, .25], null, 3 * cel, blad, flagi); return { ...M, I };
}
/** Same użyte wierzchołki. */
function zwarta(M) { const nr = new Int32Array(M.n).fill(-1), k = []; for (const i of M.I) if (nr[i] < 0) { nr[i] = k.length; k.push(i); } const g = (a, s) => { const w = new Float32Array(k.length * s); k.forEach((i, j) => { for (let q = 0; q < s; q++) w[j * s + q] = a[i * s + q]; }); return w; }; return { n: k.length, P: g(M.P, 3), N: g(M.N, 3), C: g(M.C, 4), E: g(M.E, 3), U: g(M.U, 2), R: Uint8Array.from(k, (i) => M.R[i]), I: Uint32Array.from(M.I, (i) => nr[i]) }; }
const lista = [...MODELE.map((m) => m[0]).filter((n) => !n.startsWith('mw-')).map((n) => [n, 5200, 900, ['Prune', 'Permissive']]), ...STATKI_DOKOW.map((n) => [n, n === 'aquila' ? 30000 : 12000, n === 'aquila' ? 8000 : 3200, ['Permissive']])], pakiet = []; let razem = [0, 0];
// Okręt to osobne płyty na szkielecie. Usuwanie małych kawałków (`Prune`) zdjęłoby pancerz i odsłoniło czarne wnętrze.
for (const [nazwa, a, b, flagi] of lista) {
  const p = !nazwa.startsWith('fala') && existsSync(new URL(nazwa + '.1.json', DANE)) ? 1 : 0, M = czytaj(nazwa, p), Q = sklej(M), Q2 = STATKI_DOKOW.includes(nazwa) ? { ...Q, C: Q.C.map((v, i) => i % 4 < 3 ? Math.max(v, .33) : v) } : Q, L = [uprosc(Q, a, .012, flagi), uprosc(Q2, b, .06, flagi)].map(zwarta); if (STATKI_DOKOW.includes(nazwa)) L.forEach((q, nr) => { for (let i = 0; i < 4 * q.n; i++) if (i % 4 < 3) q.C[i] = Math.max(q.C[i], nr ? .33 : .045); });      // z daleka szpary między płytami nie mogą świecić czernią
  L.forEach((q, i) => { razem[i] += q.I.length / 3; });
  pakiet.push({ nazwa, front: M.front, poziomy: L.map(spakujSiatke) }); console.log(nazwa.padEnd(26), 'źródło', String(M.t).padStart(7), 'sklejone', String(Q.I.length / 3).padStart(7), '→', L.map((q) => q.I.length / 3 + '/' + q.n).join('  '));
}
const plik = spakujPlik(pakiet), gz = gzipSync(plik, { level: 9 }); writeFileSync(new URL('domy.bin', WY), gz); console.log('modeli', pakiet.length, 'trójkątów', razem, 'plik', (plik.byteLength / 1e6).toFixed(1), 'MB, w repo', (gz.length / 1e6).toFixed(1));
