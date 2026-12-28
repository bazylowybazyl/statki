// Kontrola zwrotu ścian: w grze widać tylko lico. Promień puszczony z lica nie powinien trafiać w plecy innej ściany (byłby w środku bryły).
//   node scripts/ring-konstrukcja/zwrot.mjs [poziom]
import { rytmKonstrukcji } from '../../src/game/ringSzeroki/konstrukcja.js';
import { zbudujModuly } from '../../src/game/ringSzeroki/konstrukcjaModuly.js';
import { Promienie } from './promienie.mjs';
import { przeksztalcenie, sasiedztwo } from './kontekst.mjs';

const krok = rytmKonstrukcji(6721000).krok / 1000, M = new Map(zbudujModuly(krok).map((m) => [m.id, m])), det = +(process.argv[2] ?? 0), KIER = []; for (let i = 0; i < 24; i++) { const z = 1 - (i + .5) / 24, r = Math.sqrt(1 - z * z), a = i * 2.39996; KIER.push([r * Math.cos(a), r * Math.sin(a), z]); }
const bylo = new Set(); let zle = 0;
for (const rodzaj of ['zwykle', 'klamra', 'wrota', 'brama', 'otwarte']) {
  const L = sasiedztwo(krok, rodzaj, 1), T = []; for (const e of L) { const g = M.get(e.id).poziomy[det], q = przeksztalcenie(e); if (!g) continue; for (let i = 0; i < g.idx.length; i += 3) { const v = [0, 1, 2].map((k) => { const o = 3 * g.idx[i + (q.odwrocone ? 2 - k : k)]; return q.p(g.pos[o] / 1000, g.pos[o + 1] / 1000, g.pos[o + 2] / 1000); }); T.push(...v.flat()); } }
  const P = new Promienie(Float64Array.from(T)); let t = 0;
  for (const e of L) {
    const g = M.get(e.id).poziomy[det]; if (!g) continue; const nowy = !bylo.has(e.id); bylo.add(e.id); const wg = new Map();
    for (let i = 0; i < g.idx.length; i += 3, t++) {
      if (!nowy) continue; const a = T.slice(9 * t, 9 * t + 9), u = [3, 4, 5].map((k) => a[k] - a[k - 3]), v = [6, 7, 8].map((k) => a[k] - a[k - 6]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], pole = Math.hypot(...n), N = n.map((x) => x / pole), c = [0, 1, 2].map((k) => (a[k] + a[k + 3] + a[k + 6]) / 3);
      const s = N[2] < 0 ? -1 : 1, q = -1 / (s + N[2]), b = N[0] * N[1] * q, X = [1 + s * N[0] * N[0] * q, s * b, -s * N[0]], Y = [b, s + N[1] * N[1] * q, -N[1]], zPlecow = (zn) => { let o = 0; for (const [x, y, z] of KIER) { const d = [0, 1, 2].map((k) => X[k] * x + Y[k] * y + N[k] * z * zn), nr = P.traf(c[0] + N[0] * zn * .004, c[1] + N[1] * zn * .004, c[2] + N[2] * zn * .004, ...d, 400); if (nr >= 0 && P.lico < 0) o++; } return o / KIER.length; };
      const przod = zPlecow(1), tyl = 0, m = g.mat[g.idx[i]], w = wg.get(m) ?? [0, 0]; w[0] += pole * (1 - przod); w[1] += pole * przod; wg.set(m, w);
    }
    for (const [m, [d, z]] of wg) if (z > .12 * (d + z)) { zle++; console.log(rodzaj, e.id, 'tworzywo', m, 'z lica widać plecy', (100 * z / (d + z)).toFixed(0) + '%', 'pole', (z / 2).toFixed(1), 'km²'); }
  }
}
console.log(zle ? `${zle} grup do obejrzenia` : 'zwrot w porządku');
