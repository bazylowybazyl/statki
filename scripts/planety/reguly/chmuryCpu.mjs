// Dane chmur kuli dla podglądu na procesorze: szum kłębów jak na karcie i atlas pogody zrzucony z gry (surowe RGBA, wiersz 0 = biegun południowy).
import { existsSync, readFileSync } from 'node:fs';
import { buildCloudNoise } from '../../../src/3d/planetGen/planetGenNoise3D.js';
import { pogodaPlanety, POGODY } from '../../../src/3d/planetaReguly/pogoda.js';
import * as T from './tslCpu.mjs';
const { clamp, log2, max, vec3, wlasna } = T;

const N = 64, W = 5120, H = 2560;
export function chmuryCpu(plik) {
  const szum = buildCloudNoise(N), jest = existsSync(plik), atlas = jest ? readFileSync(plik) : null, krok = jest ? atlas.length / H : 0;
  const mipy = [{ d: atlas, w: W, h: H, krok }];
  const mip = n => mipy[n] ??= (({ d, w, h, krok: r }) => { const o = new Uint8Array(w * h), sw = w / 2, sh = h / 2;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) for (let k = 0; k < 4; k++) { const i = 2 * y * r + 8 * x + k; o[4 * (y * sw + x) + k] = (d[i] + d[i + 4] + d[i + r] + d[i + r + 4]) / 4; }
    return { d: o, w: sw, h: sh, krok: 4 * sw }; })(mip(n - 1));
  const C = { R: 6371, dryf: d => d, slonce: vec3(0, 1, 0), lod: piksel => clamp(log2(max(piksel.mul(W / (6371000 * 2 * Math.PI)), 0.01)), 0, 7),
    szum: q => wlasna(4, (i, wy, x, y, z) => {
      const X = x[i] * N - 0.5, Y = y[i] * N - 0.5, Z = z[i] * N - 0.5, a = Math.floor(X), b = Math.floor(Y), c = Math.floor(Z), f = X - a, g = Y - b, h = Z - c;
      for (let k = 0; k < 4; k++) { let s = 0; for (let j = 0; j < 8; j++) { const dx = j & 1, dy = j >> 1 & 1, dz = j >> 2; s += (dx ? f : 1 - f) * (dy ? g : 1 - g) * (dz ? h : 1 - h) * szum[4 * ((((c + dz) & 63) * N + ((b + dy) & 63)) * N + ((a + dx) & 63)) + k]; } wy[k][i] = s / 255; }
    }, q),
    atlas: (dir, lod) => wlasna(4, (i, wy, x, y, z, l) => {
      if (!jest) { for (let k = 0; k < 4; k++) wy[k][i] = Math.max(0, Math.min(1, 0.4 + 0.5 * Math.sin(9 * x[i] + 5 * y[i] + k) * Math.sin(11 * z[i] - 7 * y[i]))) * (k === 3 ? 0.6 : 0.85); return; }
      const U = (Math.atan2(z[i], -x[i]) / (2 * Math.PI) + 1) % 1, V = Math.atan2(y[i], Math.hypot(x[i], z[i])) / Math.PI + 0.5, L = Math.floor(l[i]), waga = l[i] - L;
      for (let k = 0; k < 4; k++) wy[k][i] = 0;
      for (const [n, w] of [[L, 1 - waga], [L + 1, waga]]) {
        if (!w) continue;
        const { d, w: sw, h: sh, krok: r } = mip(n), u = U * sw - 0.5, v = V * sh - 0.5, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b;
        const t = (dx, dy, k) => d[Math.min(sh - 1, Math.max(0, b + dy)) * r + 4 * ((a + dx + sw) % sw) + k];
        for (let k = 0; k < 4; k++) wy[k][i] += w * ((t(0, 0, k) * (1 - f) + t(1, 0, k) * f) * (1 - g) + (t(0, 1, k) * (1 - f) + t(1, 1, k) * f) * g) / 255;
      }
    }, dir, lod) };
  C.pogoda = pogodaPlanety(T, C.szum, POGODY.ziemia);
  return C;
}
