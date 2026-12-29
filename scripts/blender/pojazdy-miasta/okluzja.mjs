// POJAZDY MIASTA — światło otoczenia w wierzchołkach: ile nieba widać z punktu (0…1). Promienie z rozkładem cosinusa,
// bliższa zasłona waży mocniej. Drzewo brył z podziałem po osi najdłuższej, bez zależności.
export class Drzewo {
  /** @param {Float64Array|Float32Array} T trójkąty: 9 liczb na trójkąt */
  constructor(T) {
    const n = T.length / 9; this.T = T; this.por = Uint32Array.from({ length: n }, (_, i) => i);
    const sr = new Float64Array(n * 3); for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) sr[i * 3 + a] = (T[i * 9 + a] + T[i * 9 + 3 + a] + T[i * 9 + 6 + a]) / 3;
    this.W = []; const { por, W } = this;
    const buduj = (a, b) => {
      const p = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], s = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = a; i < b; i++) { const t = por[i]; for (let q = 0; q < 3; q++) { for (let r = 0; r < 3; r++) { const v = T[t * 9 + r * 3 + q]; if (v < p[q]) p[q] = v; if (v > p[q + 3]) p[q + 3] = v; } const c = sr[t * 3 + q]; if (c < s[q]) s[q] = c; if (c > s[q + 3]) s[q + 3] = c; } }
      const w = W.length / 8; W.push(...p, 0, 0); if (b - a <= 4) { W[w * 8 + 6] = -(a + 1); W[w * 8 + 7] = b; return w; }
      let os = 0; for (let q = 1; q < 3; q++) if (s[q + 3] - s[q] > s[os + 3] - s[os]) os = q;
      const m = (a + b) >> 1; por.subarray(a, b).sort((x, y) => sr[x * 3 + os] - sr[y * 3 + os]); buduj(a, m); W[w * 8 + 7] = buduj(m, b); return w;
    };
    if (n) buduj(0, n); this.W = Float64Array.from(W); this.stos = new Int32Array(128);
  }

  /** Odległość do najbliższego trójkąta na promieniu albo `maks`. */
  traf(ox, oy, oz, dx, dy, dz, maks) {
    const { W, T, por, stos } = this, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let g = 0; stos[g++] = 0;
    while (g) {
      const w = stos[--g] * 8, x0 = (W[w] - ox) * ix, x1 = (W[w + 3] - ox) * ix, y0 = (W[w + 1] - oy) * iy, y1 = (W[w + 4] - oy) * iy, z0 = (W[w + 2] - oz) * iz, z1 = (W[w + 5] - oz) * iz;
      const a = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0), b = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), maks); if (!(a <= b)) continue;
      const l = W[w + 6]; if (l >= 0) { stos[g++] = W[w + 7]; stos[g++] = w / 8 + 1; continue; }
      for (let i = -l - 1; i < W[w + 7]; i++) {
        const t = por[i] * 9, e1x = T[t + 3] - T[t], e1y = T[t + 4] - T[t + 1], e1z = T[t + 5] - T[t + 2], e2x = T[t + 6] - T[t], e2y = T[t + 7] - T[t + 1], e2z = T[t + 8] - T[t + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) continue;
        const inv = 1 / det, sx = ox - T[t], sy = oy - T[t + 1], sz = oz - T[t + 2], u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) * inv; if (d > 1e-5 && d < maks) maks = d;
      }
    }
    return maks;
  }
}

/** Okluzja punktów: pozycje (cofnięte od krawędzi przez wołającego), normalne, `promieni`, `zasieg` w metrach. */
export function okluzja(drzewo, P, N, promieni = 48, zasieg = 1.2) {
  const n = P.length / 3, wy = new Float32Array(n), K = new Float64Array(promieni * 3);
  for (let j = 0; j < promieni; j++) { const r1 = (j + 0.5) / promieni, r = Math.sqrt(r1), f = ((j * 0.6180339887498949) % 1) * 2 * Math.PI; K[j * 3] = r * Math.cos(f); K[j * 3 + 1] = r * Math.sin(f); K[j * 3 + 2] = Math.sqrt(1 - r1); }
  for (let i = 0; i < n; i++) {
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; let ux, uy, uz; if (Math.abs(nz) < 0.9) { ux = -ny; uy = nx; uz = 0; } else { ux = 0; uy = -nz; uz = ny; }
    const l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= l; uy /= l; uz /= l; const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    const k = ((i * 0.7548776662466927) % 1) * 2 * Math.PI, c = Math.cos(k), s = Math.sin(k), ox = P[i * 3] + nx * 0.004, oy = P[i * 3 + 1] + ny * 0.004, oz = P[i * 3 + 2] + nz * 0.004; let z = 0;
    for (let j = 0; j < promieni; j++) {
      const a = K[j * 3] * c - K[j * 3 + 1] * s, b = K[j * 3] * s + K[j * 3 + 1] * c, w = K[j * 3 + 2], d = drzewo.traf(ox, oy, oz, a * ux + b * vx + w * nx, a * uy + b * vy + w * ny, a * uz + b * vz + w * nz, zasieg);
      if (d < zasieg) { const q = d / zasieg; z += 1 - q * Math.sqrt(q); }
    }
    wy[i] = 1 - z / promieni;
  }
  return wy;
}
