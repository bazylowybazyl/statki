// DOMY I STATKI MIASTA WOJSKOWEGO DLA GRY: przyjęte modele uproszczone do dwóch poziomów, po 16 bajtów na wierzchołek. Czyta to, co rozpakował `modele.mjs` (źródła modeli leżą poza gitem).
//   node scripts/miasto-wojskowe/domy-gry.mjs            → assets/terra-nova/miasto-w/domy.bin (gzip)
// Układ pliku: `src/game/ringSzeroki/miastoModele.js`.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier as S } from 'meshoptimizer';
import { MODELE } from '../../src/game/ringSzeroki/miastoKwartal.js';
import { STATKI_DOKOW, WYSOKIE, spakujPlik, spakujSiatke } from '../../src/game/ringSzeroki/miastoModele.js';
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
/** Same trójkąty, które widać z zewnątrz: okręt ma w środku pokłady, wręgi i ciemny szkielet, które zjadłyby cały budżet trójkątów i prześwitywały spod płyt. Rysuje bryłę z 32 stron i zbiera to, co zostało na wierzchu. */
function zWierzchu(M) {
  const W = 1100, z = new Float32Array(W * W), id = new Int32Array(W * W), licz = new Uint32Array(M.I.length / 3); let R = 0; for (let i = 0; i < 3 * M.n; i++) R = Math.max(R, Math.abs(M.P[i])); R *= 1.45;
  for (let k = 0; k < 32; k++) {
    const h = 1 - 2 * (k + .5) / 32, f = k * 2.399963, q = Math.sqrt(1 - h * h), d = [Math.cos(f) * q, Math.sin(f) * q, h], u = Math.abs(d[2]) < .9 ? [-d[1], d[0], 0] : [0, -d[2], d[1]], ul = Math.hypot(...u); for (let a = 0; a < 3; a++) u[a] /= ul; const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], X = new Float32Array(M.n), Y = new Float32Array(M.n), Z = new Float32Array(M.n);
    for (let i = 0; i < M.n; i++) { const a = M.P[3 * i], b = M.P[3 * i + 1], c = M.P[3 * i + 2]; X[i] = ((a * u[0] + b * u[1] + c * u[2]) / R * .5 + .5) * W; Y[i] = ((a * v[0] + b * v[1] + c * v[2]) / R * .5 + .5) * W; Z[i] = a * d[0] + b * d[1] + c * d[2]; } z.fill(-1e9); id.fill(-1);
    for (let t = 0; t < licz.length; t++) { const a = M.I[3 * t], b = M.I[3 * t + 1], c = M.I[3 * t + 2], D = (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]); if (Math.abs(D) < 1e-6) continue; const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]) - .5)), x1 = Math.min(W - 1, Math.floor(Math.max(X[a], X[b], X[c]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[c]) - .5)), y1 = Math.min(W - 1, Math.floor(Math.max(Y[a], Y[b], Y[c]) - .5)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5 - X[a], py = y + .5 - Y[a], s = (px * (Y[c] - Y[a]) - py * (X[c] - X[a])) / D, r = (py * (X[b] - X[a]) - px * (Y[b] - Y[a])) / D; if (s < 0 || r < 0 || s + r > 1) continue; const g = Z[a] + (Z[b] - Z[a]) * s + (Z[c] - Z[a]) * r, o = y * W + x; if (g > z[o]) { z[o] = g; id[o] = t; } } }
    for (let o = 0; o < W * W; o++) if (id[o] >= 0) licz[id[o]]++;
  }
  const I = []; for (let t = 0; t < licz.length; t++) if (licz[t] > 1) I.push(M.I[3 * t], M.I[3 * t + 1], M.I[3 * t + 2]); return { ...M, I: Uint32Array.from(I) };
}
/** Wysokie domy z daleka: bez osobnych płyt stropów i drobnych części. Uproszczenie rwało je na strzępy, a z kilku kilometrów i tak widać samą bryłę, pasy pięter rysuje shader. Najwyższa płyta zostaje, bo jest dachem. */
function bezPlyt(M) {
  const m = new Map(), nr = new Int32Array(M.n), r = []; for (let i = 0; i < M.n; i++) { const k = [0, 1, 2].map((q) => Math.round(M.P[3 * i + q] * 20)).join(); let v = m.get(k); if (v === undefined) { m.set(k, v = r.length); r.push(v); } nr[i] = v; } const f = (a) => { while (r[a] !== a) a = r[a] = r[r[a]]; return a; };
  for (let t = 0; t < M.I.length; t += 3) { const a = f(nr[M.I[t]]); r[f(nr[M.I[t + 1]])] = a; r[f(nr[M.I[t + 2]])] = a; } const c = new Map(); for (const i of M.I) { const k = f(nr[i]), q = c.get(k) ?? c.set(k, [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]).get(k); for (let a = 0; a < 3; a++) { q[a] = Math.min(q[a], M.P[3 * i + a]); q[a + 3] = Math.max(q[a + 3], M.P[3 * i + a]); } }
  const L = [...c.values()], zle = new Set(); for (const [k, q] of c) { const w = [q[3] - q[0], q[4] - q[1], q[5] - q[2]], x = (q[0] + q[3]) / 2, y = (q[1] + q[4]) / 2, plyta = w[2] < 1.8 && Math.max(w[0], w[1]) > 7; if (Math.max(...w) < 6 || (plyta && L.some((o) => o[5] > q[5] + 2 && x > o[0] && x < o[3] && y > o[1] && y < o[4]))) zle.add(k); }
  const I = []; for (let t = 0; t < M.I.length; t += 3) if (!zle.has(f(nr[M.I[t]]))) I.push(M.I[t], M.I[t + 1], M.I[t + 2]); return { ...M, I: Uint32Array.from(I) };
}
/** Domy tn2 mają każde okno osobno, z własną barwą. Z daleka ściana dostaje jedną barwę i okna z miejsca (rodzaj 3), dach ciemny kamień: wtedy jest co upraszczać, a ściana jest spokojna. */
function jednaSciana(M) { const C = M.C.slice(), E = new Float32Array(3 * M.n), S = M.S.slice(); for (let i = 0; i < M.n; i++) C.set(Math.abs(M.N[3 * i + 2]) > .6 ? [.24, .235, .225] : [.44, .43, .40], 4 * i); for (let t = 0; t < M.t; t++) if (S[t] !== 1) S[t] = Math.abs(M.N[3 * M.I[3 * t] + 2]) > .6 ? 0 : 3; return { ...M, C, E, S }; }
function uprosc(M, cel, blad, flagi) {
  if (M.I.length / 3 <= cel) return M; const A = new Float32Array(9 * M.n); for (let i = 0; i < M.n; i++) A.set([M.N[3 * i], M.N[3 * i + 1], M.N[3 * i + 2], M.C[4 * i], M.C[4 * i + 1], M.C[4 * i + 2], M.E[3 * i], M.E[3 * i + 1], M.E[3 * i + 2]], 9 * i);
const [I] = S.simplifyWithAttributes(M.I, M.P, 3, A, 9, [.25, .25, .25, .5, .5, .5, .25, .25, .25], null, 3 * cel, blad, flagi); return { ...M, I };
}
/** Same użyte wierzchołki. */
function zwarta(M) { const nr = new Int32Array(M.n).fill(-1), k = []; for (const i of M.I) if (nr[i] < 0) { nr[i] = k.length; k.push(i); } const g = (a, s) => { const w = new Float32Array(k.length * s); k.forEach((i, j) => { for (let q = 0; q < s; q++) w[j * s + q] = a[i * s + q]; }); return w; }; return { n: k.length, P: g(M.P, 3), N: g(M.N, 3), C: g(M.C, 4), E: g(M.E, 3), U: g(M.U, 2), R: Uint8Array.from(k, (i) => M.R[i]), I: Uint32Array.from(M.I, (i) => nr[i]) }; }
const lista = [...MODELE.map((m) => m[0]).filter((n) => !n.startsWith('mw-')).map((n) => [n, 5200, 900, ['Prune', 'Permissive']]), ...STATKI_DOKOW.map((n) => [n, n === 'aquila' ? 30000 : 12000, n === 'aquila' ? 9000 : 3600, ['Permissive']])], pakiet = []; let razem = [0, 0];
// Okręt to osobne płyty na szkielecie. Usuwanie małych kawałków (`Prune`) zdjęłoby pancerz i odsłoniło czarne wnętrze.
for (const [nazwa, a, b, flagi] of lista) {
  const p = !nazwa.startsWith('fala') && existsSync(new URL(nazwa + '.1.json', DANE)) ? 1 : 0, M = czytaj(nazwa, p), Q = STATKI_DOKOW.includes(nazwa) ? zWierzchu(sklej(M)) : sklej(M), Q2 = STATKI_DOKOW.includes(nazwa) ? { ...Q, C: Q.C.map((v, i) => i % 4 < 3 ? Math.max(v, .40) : v) } : Q, L = [uprosc(Q, a, .012, flagi), WYSOKIE.test(nazwa) ? nazwa.startsWith('tn-') ? uprosc(zWierzchu(bezPlyt(sklej(jednaSciana(M)))), 1100, .02, ['Permissive', 'Prune']) : uprosc(zWierzchu(bezPlyt(Q)), 2200, .02, ['Permissive']) : uprosc(Q2, b, .06, flagi)].map(zwarta); if (STATKI_DOKOW.includes(nazwa)) L.forEach((q, nr) => { for (let i = 0; i < 4 * q.n; i++) if (i % 4 < 3) q.C[i] = Math.max(q.C[i], nr ? .40 : .07); });      // z daleka szpary między płytami nie mogą świecić czernią
  L.forEach((q, i) => { razem[i] += q.I.length / 3; });
  pakiet.push({ nazwa, front: M.front, poziomy: L.map(spakujSiatke) }); console.log(nazwa.padEnd(26), 'źródło', String(M.t).padStart(7), 'sklejone', String(Q.I.length / 3).padStart(7), '→', L.map((q) => q.I.length / 3 + '/' + q.n).join('  '));
}
const plik = spakujPlik(pakiet), gz = gzipSync(plik, { level: 9 }); writeFileSync(new URL('domy.bin', WY), gz); console.log('modeli', pakiet.length, 'trójkątów', razem, 'plik', (plik.byteLength / 1e6).toFixed(1), 'MB, w repo', (gz.length / 1e6).toFixed(1));
