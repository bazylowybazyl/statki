// Wspólna parametryzacja z lukPlytyTSL.js. P0 → blacha z wgnieceniem
// i łukiem o zmiennej krzywiźnie w poprzek. Dopiero potem skóra szkieletu.
import { LUK } from './mocowania.js';

export const SZEROKOSC = 1.15, PROMIEN_WGNIOTU = 0.48;
export function zawin(P, b, x, y, z, out, i) {
  const j = b + LUK, L = P[j + 3];
  if (L > 0) {
    const fx = P[j + 4], fy = P[j + 5], fz = P[j + 6];
    const nx = P[j + 8], ny = P[j + 9], nz = P[j + 10];
    const dx = x - P[j], dy = y - P[j + 1], dz = z - P[j + 2];
    const f = fx * dx + fy * dy + fz * dz, h = nx * dx + ny * dy + nz * dz;
    const m = (ny * fz - nz * fy) * dx + (nz * fx - nx * fz) * dy + (nx * fy - ny * fx) * dz;
    const w = Math.max(0, 1 - (m / (L * SZEROKOSC)) ** 2);
    const g = Math.max(0, 1 - (m * m + f * f) / ((L * PROMIEN_WGNIOTU) ** 2));
    const dent = -P[b + 19] * g * g;
    const a = f + P[j + 7], kat = P[j + 11] * w * w;
    let u = 0, v = dent;
    if (a > 0 && kat > 1e-4) {
      // Łuk zachowuje długość warstwy środkowej, powyżej końca idzie po stycznej.
      const t = Math.min(a, L), r = L / kat, s = Math.sin(t / r), c = Math.cos(t / r);
      u = s * (r - h - dent) - t + (a - t) * (c - 1);
      v += (1 - c) * (r - h - dent) + (a - t) * s;
    }
    x += fx * u + nx * v; y += fy * u + ny * v; z += fz * u + nz * v;
  }
  out[i] = x; out[i + 1] = y; out[i + 2] = z;
}
