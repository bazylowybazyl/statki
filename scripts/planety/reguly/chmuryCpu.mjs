// Dane chmur kuli dla podglądu na procesorze: szum kłębów jak na karcie i atlas pogody zrzucony z gry (surowe RGBA, wiersz 0 = biegun południowy).
import { existsSync, readFileSync } from 'node:fs';
import { buildCloudNoise } from '../../../src/3d/planetGen/planetGenNoise3D.js';
import { float, vec3, wlasna } from './tslCpu.mjs';

const N = 64, W = 5120, H = 2560;
export function chmuryCpu(plik) {
  const szum = buildCloudNoise(N), jest = existsSync(plik), atlas = jest ? readFileSync(plik) : null, krok = jest ? atlas.length / H : 0;
  return { R: 6371, dryf: vec3(0), slonce: vec3(0, 1, 0), lod: () => float(0),
    szum: q => wlasna(4, (i, wy, x, y, z) => {
      const X = x[i] * N - 0.5, Y = y[i] * N - 0.5, Z = z[i] * N - 0.5, a = Math.floor(X), b = Math.floor(Y), c = Math.floor(Z), f = X - a, g = Y - b, h = Z - c;
      for (let k = 0; k < 4; k++) { let s = 0; for (let j = 0; j < 8; j++) { const dx = j & 1, dy = j >> 1 & 1, dz = j >> 2; s += (dx ? f : 1 - f) * (dy ? g : 1 - g) * (dz ? h : 1 - h) * szum[4 * ((((c + dz) & 63) * N + ((b + dy) & 63)) * N + ((a + dx) & 63)) + k]; } wy[k][i] = s / 255; }
    }, q),
    atlas: dir => wlasna(4, (i, wy, x, y, z) => {
      if (!jest) { for (let k = 0; k < 4; k++) wy[k][i] = Math.max(0, Math.min(1, 0.4 + 0.5 * Math.sin(9 * x[i] + 5 * y[i] + k) * Math.sin(11 * z[i] - 7 * y[i]))) * (k === 3 ? 0.6 : 0.85); return; }
      const u = ((Math.atan2(z[i], -x[i]) / (2 * Math.PI) + 1) % 1) * W - 0.5, v = (Math.atan2(y[i], Math.hypot(x[i], z[i])) / Math.PI + 0.5) * H - 0.5, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b;
      const t = (dx, dy, k) => atlas[Math.min(H - 1, Math.max(0, b + dy)) * krok + 4 * ((a + dx + W) % W) + k];
      for (let k = 0; k < 4; k++) wy[k][i] = ((t(0, 0, k) * (1 - f) + t(1, 0, k) * f) * (1 - g) + (t(0, 1, k) * (1 - f) + t(1, 1, k) * f) * g) / 255;
    }, dir) };
}
