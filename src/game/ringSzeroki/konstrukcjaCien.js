// CIEŃ KONSTRUKCJI (czysty): Słońce leży w płaszczyźnie obręczy, więc cień to zadanie w przekroju z = const. Tu tabele przekrojów klamry i rogów,
// z których liczy go shader (`src/3d/ringSzeroki/konstrukcjaCien.js`), i ten sam wzór na procesorze do testów. Metry.
import { ODNOGA, ROGI } from './konstrukcja.js';
import { petlaKlamry } from './konstrukcjaPetla.js';

/** Tabela pasa klamry: `n` próbek z co `krok` od `z0`; osobno gałąź nad plecami i nad lądem. */
export const TABELA = Object.freeze({ z0: -156000, krok: 3500, n: 48 });
/** Przekrój z = const pasa klamry → { zewn, wewn }: Float32Array(4 n) = [bok od, bok do, odsunięcie osi od żebra, pół szerokości]; pusty przekrój ma od > do. */
export function tabeleKlamry() {
  const P = petlaKlamry(), { z0, krok, n } = TABELA, wy = { zewn: new Float32Array(4 * n), wewn: new Float32Array(4 * n) }, dno = P.reduce((q, p, i) => (p.p[2] < P[q].p[2] ? i : q), 0), szczyt = P.reduce((q, p, i) => (p.p[2] > P[q].p[2] ? i : q), 0);
  // pętla zaczyna się na środku pleców i idzie w górę przez port, więc ląd leży między szczytem a dnem
  P.forEach((q, i) => { const cel = i > szczyt && i < dno ? wy.wewn : wy.zewn; for (const s of [0, .5, 1]) { const b = (q.p[1] + q.n[1] * q.h * s) * 1000, z = (q.p[2] + q.n[2] * q.h * s) * 1000, f = (z - z0) / krok; for (const j of [Math.floor(f), Math.ceil(f)]) { if (j < 0 || j >= n || Math.abs(f - j) > .55) continue; const o = 4 * j; if (!cel[o + 3]) { cel[o] = cel[o + 1] = b; cel[o + 2] = q.p[0] * 1000; cel[o + 3] = q.w * 500; } else { cel[o] = Math.min(cel[o], b); cel[o + 1] = Math.max(cel[o + 1], b); } } } });
  for (const t of [wy.zewn, wy.wewn]) for (let j = 0; j < n; j++) if (!t[4 * j + 3]) { const s = [...Array(n).keys()].filter((q) => t[4 * q + 3]).sort((a, b) => Math.abs(a - j) - Math.abs(b - j))[0]; t[4 * j] = 1e6; t[4 * j + 1] = -1e6; t[4 * j + 2] = t[4 * s + 2]; t[4 * j + 3] = t[4 * s + 3] * 1.0001; }
  return wy;
}
/** Rogi: próbki co `krok` od osi szyny → [bok od, bok do, pół szerokości, 0]. */
export const TABELA_ROGOW = Object.freeze({ krok: 1500, n: 19 });
export function tabelaRogow() {
  const { krok, n } = TABELA_ROGOW, t = new Float32Array(4 * n); for (let j = 0; j < n; j++) {
    const a = j * krok / 1000; let i = ROGI.findIndex((q, k) => k && a >= q[0]); if (a > ROGI[0][0]) { t.set([1e6, -1e6, 1, 0], 4 * j); continue; } if (i < 1) { t.set([14600, 20400, 700, 0], 4 * j); continue; }
    const [a0, b0, w0, h0] = ROGI[i - 1], [a1, b1, w1, h1] = ROGI[i], f = (a0 - a) / (a0 - a1), st = Math.abs((b1 - b0) / (a0 - a1)), gr = (h0 + (h1 - h0) * f) * Math.sqrt(1 + st * st), b = b0 + (b1 - b0) * f; t.set([1000 * (b - .2 * gr), 1000 * (b + gr), 500 * (w0 + (w1 - w0) * f), 0], 4 * j);
  }
  return t;
}
/** Żebro w przekroju: [pół szerokości, wysokość nad plecami] kolejnych krawędzi, zasięg w z. */
export const ZEBRO_CIENIA = Object.freeze({ krawedzie: [[850, 1120], [610, 1615]], z: [-150500, -20800], plecy: 4000 });
export const OS_ROGOW = ODNOGA.tor * 1000;
