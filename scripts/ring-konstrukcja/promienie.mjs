// Promienie przez trójkąty: drzewo pudeł, najbliższe trafienie z numerem trójkąta i stroną lica. Do wypieku światła i sprawdzania zwrotu ścian.
export class Promienie {
  /** `t` — Float64Array × 9 na trójkąt. */
  constructor(t) {
    const n = t.length / 9, kol = Int32Array.from({ length: n }, (_, i) => i), lo = new Float64Array(3 * n), hi = new Float64Array(3 * n), sr = new Float64Array(3 * n);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = t[9 * i + k], b = t[9 * i + 3 + k], c = t[9 * i + 6 + k]; lo[3 * i + k] = Math.min(a, b, c); hi[3 * i + k] = Math.max(a, b, c); sr[3 * i + k] = (a + b + c) / 3; }
    this.pud = []; this.wez = []; const buduj = (od, po) => {
      const nr = this.wez.length / 2; this.wez.push(0, 0); const p = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30], s = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30]; for (let i = od; i < po; i++) { const q = 3 * kol[i]; for (let k = 0; k < 3; k++) { if (lo[q + k] < p[k]) p[k] = lo[q + k]; if (hi[q + k] > p[k + 3]) p[k + 3] = hi[q + k]; if (sr[q + k] < s[k]) s[k] = sr[q + k]; if (sr[q + k] > s[k + 3]) s[k + 3] = sr[q + k]; } } this.pud.push(...p);
      if (po - od <= 4) { this.wez[2 * nr] = -1 - od; this.wez[2 * nr + 1] = po - od; return nr; } const d = [s[3] - s[0], s[4] - s[1], s[5] - s[2]], os = d[0] > d[1] ? (d[0] > d[2] ? 0 : 2) : d[1] > d[2] ? 1 : 2, m0 = (s[os] + s[os + 3]) / 2; let m = od; for (let i = od; i < po; i++) if (sr[3 * kol[i] + os] < m0) { const x = kol[i]; kol[i] = kol[m]; kol[m++] = x; }
      if (m - od < 1 || po - m < 1) { const q = Array.from(kol.subarray(od, po)).sort((a, b) => sr[3 * a + os] - sr[3 * b + os]); kol.set(q, od); m = (od + po) >> 1; } const a = buduj(od, m), b = buduj(m, po); this.wez[2 * nr] = a; this.wez[2 * nr + 1] = b; return nr; };
    if (n) buduj(0, n); this.pud = Float64Array.from(this.pud); this.wez = Int32Array.from(this.wez); this.kol = kol; this.t = new Float64Array(9 * n); for (let i = 0; i < n; i++) this.t.set(t.subarray(9 * kol[i], 9 * kol[i] + 9), 9 * i); this.st = new Int32Array(128); this.d = 0; this.lico = 0;
  }
  /** Najbliższe trafienie do `maks` → numer trójkąta albo −1; `d` — odległość, `lico` 1 (od przodu) albo −1. `byle` — kończy na pierwszym. */
  traf(x, y, z, a, b, c, maks, byle = false) {
    const { pud: P, wez: W, t: T, st } = this, ia = 1 / (a || 1e-12), ib = 1 / (b || 1e-12), ic = 1 / (c || 1e-12); let s = 0, naj = maks, nr = -1; st[s++] = 0;
    while (s) {
      const w = st[--s], o = 6 * w; let u = (P[o] - x) * ia, v = (P[o + 3] - x) * ia, lo = u < v ? u : v, hi = u < v ? v : u; u = (P[o + 1] - y) * ib; v = (P[o + 4] - y) * ib; if (u > v) { const q = u; u = v; v = q; } if (u > lo) lo = u; if (v < hi) hi = v; u = (P[o + 2] - z) * ic; v = (P[o + 5] - z) * ic; if (u > v) { const q = u; u = v; v = q; } if (u > lo) lo = u; if (v < hi) hi = v; if (hi < 0 || lo > hi || lo > naj) continue;
      const l = W[2 * w]; if (l >= 0) { st[s++] = l; st[s++] = W[2 * w + 1]; continue; }
      for (let i = -1 - l, k = i + W[2 * w + 1]; i < k; i++) {
        const q = 9 * i, e1x = T[q + 3] - T[q], e1y = T[q + 4] - T[q + 1], e1z = T[q + 5] - T[q + 2], e2x = T[q + 6] - T[q], e2y = T[q + 7] - T[q + 1], e2z = T[q + 8] - T[q + 2], px = b * e2z - c * e2y, py = c * e2x - a * e2z, pz = a * e2y - b * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-14) continue;
        const f = 1 / det, tx = x - T[q], ty = y - T[q + 1], tz = z - T[q + 2], uu = (tx * px + ty * py + tz * pz) * f; if (uu < 0 || uu > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, vv = (a * qx + b * qy + c * qz) * f; if (vv < 0 || uu + vv > 1) continue; const d = (e2x * qx + e2y * qy + e2z * qz) * f; if (d > 1e-9 && d < naj) { naj = d; nr = this.kol[i]; this.lico = det > 0 ? 1 : -1; if (byle) return nr; }
      }
    }
    this.d = naj; return nr;
  }
}
