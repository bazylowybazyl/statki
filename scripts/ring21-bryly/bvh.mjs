// DRZEWO TRÓJKĄTÓW dla wypieku: najbliższy punkt i „czy odcinek coś przecina”. Bez zależności, tablice typowane.
const LISC = 6;

export class Bvh {
  /** `t` — Float32Array/Float64Array × 9 na trójkąt. */
  constructor(t) {
    const n = t.length / 9; this.n = n; this.d2 = 0; this.x = 0; this.y = 0; this.z = 0; this.nr = -1;
    const lo = new Float32Array(n * 3), hi = new Float32Array(n * 3), sr = new Float32Array(n * 3), kol = new Int32Array(n);
    for (let i = 0; i < n; i++) { kol[i] = i; for (let k = 0; k < 3; k++) { const a = t[9 * i + k], b = t[9 * i + 3 + k], c = t[9 * i + 6 + k]; lo[3 * i + k] = Math.min(a, b, c); hi[3 * i + k] = Math.max(a, b, c); sr[3 * i + k] = (lo[3 * i + k] + hi[3 * i + k]) / 2; } }
    const maks = Math.max(1, 2 * Math.ceil(n / 2) + 4); this.p = new Float32Array(maks * 6); this.w = new Int32Array(maks * 2); let ile = 0;
    const buduj = (od, kon) => {
      const nr = ile++, P = this.p, o = 6 * nr; for (let k = 0; k < 3; k++) { P[o + k] = Infinity; P[o + 3 + k] = -Infinity; }
      const s0 = [Infinity, Infinity, Infinity], s1 = [-Infinity, -Infinity, -Infinity];
      for (let i = od; i < kon; i++) { const q = 3 * kol[i]; for (let k = 0; k < 3; k++) { if (lo[q + k] < P[o + k]) P[o + k] = lo[q + k]; if (hi[q + k] > P[o + 3 + k]) P[o + 3 + k] = hi[q + k]; if (sr[q + k] < s0[k]) s0[k] = sr[q + k]; if (sr[q + k] > s1[k]) s1[k] = sr[q + k]; } }
      if (kon - od <= LISC) { this.w[2 * nr] = -1 - od; this.w[2 * nr + 1] = kon - od; return nr; }
      const os = s1[0] - s0[0] > s1[1] - s0[1] ? (s1[0] - s0[0] > s1[2] - s0[2] ? 0 : 2) : s1[1] - s0[1] > s1[2] - s0[2] ? 1 : 2;
      let m = od; const c = (s0[os] + s1[os]) / 2; for (let i = od; i < kon; i++) if (sr[3 * kol[i] + os] < c) { const x = kol[i]; kol[i] = kol[m]; kol[m++] = x; }
      if (m - od < (kon - od) * .06 || kon - m < (kon - od) * .06) { const q = Array.from(kol.subarray(od, kon)).sort((a, b) => sr[3 * a + os] - sr[3 * b + os]); kol.set(q, od); m = (od + kon) >> 1; }
      const a = buduj(od, m), b = buduj(m, kon); this.w[2 * nr] = a; this.w[2 * nr + 1] = b; return nr;
    };
    if (n) buduj(0, n);
    this.p = this.p.slice(0, 6 * Math.max(1, ile)); this.w = this.w.slice(0, 2 * Math.max(1, ile));
    // trójkąty w kolejności liści
    this.t = new Float32Array(n * 9); this.kol = kol; for (let i = 0; i < n; i++) this.t.set(t.subarray(9 * kol[i], 9 * kol[i] + 9), 9 * i);
    this.st = new Int32Array(256); this.sd = new Float64Array(256);
  }
  _pud(nr, x, y, z) {
    const P = this.p, o = 6 * nr, a = x < P[o] ? P[o] - x : x > P[o + 3] ? x - P[o + 3] : 0, b = y < P[o + 1] ? P[o + 1] - y : y > P[o + 4] ? y - P[o + 4] : 0, c = z < P[o + 2] ? P[o + 2] - z : z > P[o + 5] ? z - P[o + 5] : 0;
    return a * a + b * b + c * c;
  }
  /** Metry do najbliższego trójkąta, najwyżej `maks`. Punkt zostaje w `x`, `y`, `z`, numer trójkąta (w kolejności liści) w `nr` (−1 — nic bliżej), `srodek` — nie leży na krawędzi. */
  odleglosc(x, y, z, maks = Infinity) {
    this.nr = -1; this.d2 = maks * maks; if (!this.n) return maks;
    const st = this.st, sd = this.sd, W = this.w; let s = 0; st[0] = 0; sd[0] = this._pud(0, x, y, z); s = 1;
    while (s) {
      const nr = st[--s]; if (sd[s] >= this.d2) continue;
      const a = W[2 * nr], b = W[2 * nr + 1];
      if (a < 0) { const od = -1 - a; for (let i = od; i < od + b; i++) this._tri(i, x, y, z); continue; }
      const da = this._pud(a, x, y, z), db = this._pud(b, x, y, z);
      if (da < db) { if (db < this.d2) { st[s] = b; sd[s++] = db; } if (da < this.d2) { st[s] = a; sd[s++] = da; } } else { if (da < this.d2) { st[s] = a; sd[s++] = da; } if (db < this.d2) { st[s] = b; sd[s++] = db; } }
    }
    return Math.sqrt(this.d2);
  }
  _tri(i, px, py, pz) {
    const T = this.t, o = 9 * i, ax = T[o], ay = T[o + 1], az = T[o + 2], abx = T[o + 3] - ax, aby = T[o + 4] - ay, abz = T[o + 5] - az, acx = T[o + 6] - ax, acy = T[o + 7] - ay, acz = T[o + 8] - az;
    const apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let v = 0, w = 0;
    if (d1 <= 0 && d2 <= 0) { /* wierzchołek a */ } else {
      const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
      if (d3 >= 0 && d4 <= d3) v = 1; else {
        const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3 || 1); else {
          const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
          if (d6 >= 0 && d5 <= d6) w = 1; else {
            const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6 || 1); else {
              const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1); v = 1 - w; } else { const m = 1 / (va + vb + vc || 1); v = vb * m; w = vc * m; }
            }
          }
        }
      }
    }
    const x = ax + abx * v + acx * w, y = ay + aby * v + acy * w, z = az + abz * v + acz * w, r = (px - x) * (px - x) + (py - y) * (py - y) + (pz - z) * (pz - z);
    if (r < this.d2) { this.d2 = r; this.x = x; this.y = y; this.z = z; this.nr = i; this.srodek = v > 1e-4 && w > 1e-4 && v + w < .9999; }
  }
  /** Czy odcinek przecina jakikolwiek trójkąt. */
  przeciety(x0, y0, z0, x1, y1, z1) {
    if (!this.n) return false;
    const st = this.st, W = this.w, P = this.p, T = this.t, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let s = 1; st[0] = 0;
    while (s) {
      const nr = st[--s], o = 6 * nr, a0 = (P[o] - x0) * ix, a1 = (P[o + 3] - x0) * ix, b0 = (P[o + 1] - y0) * iy, b1 = (P[o + 4] - y0) * iy, c0 = (P[o + 2] - z0) * iz, c1 = (P[o + 5] - z0) * iz;
      const od = Math.max(Math.min(a0, a1), Math.min(b0, b1), Math.min(c0, c1), 0), kon = Math.min(Math.max(a0, a1), Math.max(b0, b1), Math.max(c0, c1), 1); if (od > kon + 1e-6) continue;
      const a = W[2 * nr], b = W[2 * nr + 1]; if (a >= 0) { st[s++] = a; st[s++] = b; continue; }
      for (let i = -1 - a, e = i + b; i < e; i++) {
        const q = 9 * i, ax = T[q], ay = T[q + 1], az = T[q + 2], ex = T[q + 3] - ax, ey = T[q + 4] - ay, ez = T[q + 5] - az, fx = T[q + 6] - ax, fy = T[q + 7] - ay, fz = T[q + 8] - az, hx = dy * fz - dz * fy, hy = dz * fx - dx * fz, hz = dx * fy - dy * fx, det = ex * hx + ey * hy + ez * hz;
        if (det > -1e-9 && det < 1e-9) continue; const f = 1 / det, sx = x0 - ax, sy = y0 - ay, sz = z0 - az, u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue;
        const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = f * (dx * qx + dy * qy + dz * qz); if (v < 0 || u + v > 1) continue;
        const r = f * (fx * qx + fy * qy + fz * qz); if (r >= 0 && r <= 1) return true;
      }
    }
    return false;
  }
  /** Metry do pierwszego trójkąta wzdłuż jednostkowego kierunku albo `maks`; numer w `nr`. */
  promien(x, y, z, dx, dy, dz, maks) {
    let od = 0, w = maks; this.nr = -1;
    // kawałkami: `przeciety` jest szybkie dla krótkich odcinków, a dokładne miejsce znajduje połowienie
    for (let krok = 64; od < maks; krok = Math.min(512, krok * 1.5)) {
      const kon = Math.min(maks, od + krok);
      if (this.przeciety(x + dx * od, y + dy * od, z + dz * od, x + dx * kon, y + dy * kon, z + dz * kon)) { let a = od, b = kon; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (this.przeciety(x + dx * a, y + dy * a, z + dz * a, x + dx * m, y + dy * m, z + dz * m)) b = m; else a = m; } w = b; break; }
      od = kon;
    }
    return w;
  }
}
