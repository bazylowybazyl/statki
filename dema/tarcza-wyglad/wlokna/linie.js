// dema/tarcza-wyglad/wlokna/linie.js — LINIE POLA w spoczynku (czyste, bez three): południki pola od dziobu do rufy, co równą
// długość łuku, lekko poplątane szumem. Rekord węzła = 3 × vec4: [punkt, bin dziury], [normalna, s 0…1], [w poprzek, odstęp węzłów].
import { binPunktu, normalnaPola, punktPowierzchni } from '../../../src/okrety-szkielet/tarcze/ksztalt.js';

export const WLOKIEN = 176, WEZLOW = 128;

/** Gładki szum okresowy po włóknie (suma sinusów o losowych fazach). */
function plataniec(los) {
  const f = Array.from({ length: 7 }, (_, q) => ({ a: 1 + q, b: 1.3 + 2.9 * los(), p: los() * 6.283, w: 1 / (1 + 0.45 * q) }));
  const sw = f.reduce((a, x) => a + x.w, 0);
  return (phi, s) => f.reduce((a, x) => a + x.w * Math.sin(x.a * phi + x.b * 6.283 * s + x.p), 0) / sw;
}

export function liniePola(K, los) {
  const N = WLOKIEN, M = WEZLOW, D = new Float32Array(N * M * 12), G = 420, th0 = 0.16, p = [0, 0, 0], n = [0, 0, 0];
  const gesty = plataniec(los), wolny = plataniec(los), tor = new Float64Array((G + 1) * 3), luk = new Float64Array(G + 1);
  const dlugosci = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const phi0 = (i + 0.35 * (los() - 0.5)) / N * 2 * Math.PI;
    for (let g = 0; g <= G; g++) {
      const s = g / G, th = th0 + (Math.PI - 2 * th0) * s, okno = Math.sin(Math.PI * s);
      const phi = phi0 + okno * (0.10 * wolny(phi0, s) + 0.035 * gesty(phi0 * 3, s * 1.7));
      punktPowierzchni(K, Math.cos(th) * K.e[0], Math.sin(th) * Math.cos(phi) * K.e[1], Math.sin(th) * Math.sin(phi) * K.e[2], p);
      tor[g * 3] = p[0]; tor[g * 3 + 1] = p[1]; tor[g * 3 + 2] = p[2];
      luk[g] = g ? luk[g - 1] + Math.sqrt((p[0] - tor[g * 3 - 3]) ** 2 + (p[1] - tor[g * 3 - 2]) ** 2 + (p[2] - tor[g * 3 - 1]) ** 2) : 0;
    }
    dlugosci[i] = luk[G];
    for (let j = 0, g = 0; j < M; j++) {
      const cel = luk[G] * j / (M - 1);
      while (g < G - 1 && luk[g + 1] < cel) g++;
      const t = Math.min(1, (cel - luk[g]) / Math.max(1e-6, luk[g + 1] - luk[g])), o = (i * M + j) * 12;
      const tx = tor[g * 3 + 3] - tor[g * 3], ty = tor[g * 3 + 4] - tor[g * 3 + 1], tz = tor[g * 3 + 5] - tor[g * 3 + 2];
      const x = tor[g * 3] + tx * t, y = tor[g * 3 + 1] + ty * t, z = tor[g * 3 + 2] + tz * t;
      normalnaPola(K, x, y, z, n);
      let bx = n[1] * tz - n[2] * ty, by = n[2] * tx - n[0] * tz, bz = n[0] * ty - n[1] * tx;
      const l = Math.sqrt(bx * bx + by * by + bz * bz) || 1; bx /= l; by /= l; bz /= l;
      D.set([x, y, z, binPunktu(K, x, y, z), n[0], n[1], n[2], j / (M - 1), bx, by, bz, luk[G] / (M - 1)], o);
    }
  }
  return { dane: D, dlugosci };
}

/** Najbliższy węzeł punktu ramy M → [włókno, węzeł] (krople metalu; kilka razy na trafienie). */
export function najblizszyWezel(D, x, y, z, out) {
  let bi = 0, b2 = Infinity;
  for (let o = 0, q = 0; o < D.length; o += 12, q++) { const dx = D[o] - x, dy = D[o + 1] - y, dz = D[o + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < b2) { b2 = d2; bi = q; } }
  out[0] = (bi / WEZLOW) | 0; out[1] = bi % WEZLOW;
  return out;
}
