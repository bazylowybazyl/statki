// ============================================================
// PROMIENIE W PRAWDZIWY KADŁUB (moduł czysty: bez three i DOM): dobór miejsc lamp pyta, co leży pod punktem i czy światło ma wolną
// drogę. Drzewo pudeł na trójkątach trafień modelu (`d.glb.trafienia`), rama P0. Mapa wysokości modelu ma komórkę 4 j., więc na
// fregacie gubiłaby całe nadbudówki.
// ============================================================

const NA_LISC = 4, STOS = 64;

export class Promienie {
  /** `d` — dane modelu (`daneModelu`), `ukryte` — Set obiektów bez obrazu (wieże zastąpione modelem broni). */
  constructor(d, ukryte = null) {
    const { pos, tri, triStart } = d.glb.trafienia, nOb = triStart.length - 1;
    let n = 0;
    for (let o = 0; o < nOb; o++) if (!ukryte?.has(o)) n += (triStart[o + 1] - triStart[o]) / 3;
    const V = this.V = new Float32Array(n * 9), ob = this.ob = new Int32Array(n), C = new Float32Array(n * 3);
    let t = 0;
    for (let o = 0; o < nOb; o++) {
      if (ukryte?.has(o)) continue;
      for (let i = triStart[o]; i < triStart[o + 1]; i += 3, t++) {
        ob[t] = o;
        for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) { const v = pos[tri[i + k] * 3 + q]; V[t * 9 + k * 3 + q] = v; C[t * 3 + q] += v / 3; }
      }
    }
    this.n = n;
    this.kol = new Uint32Array(n);
    for (let i = 0; i < n; i++) this.kol[i] = i;
    // węzeł: pudło (6), lewe dziecko albo początek liścia, liczba trójkątów (0 — węzeł wewnętrzny)
    const max = Math.max(1, 2 * Math.ceil(n / 2) + 1);
    this.pudla = new Float32Array(max * 6); this.lewy = new Int32Array(max); this.ile = new Int32Array(max);
    this.wezlow = 1;
    this._st = new Int32Array(STOS); this._stT = new Float64Array(STOS);
    /** Ostatnie trafienie: odległość, obiekt, normalna ku początkowi promienia. */
    this.t = 0; this.o = -1; this.nx = 0; this.ny = 0; this.nz = 0;
    this._dziel(0, 0, n, C);
  }

  _dziel(w, a, b, C) {
    const P = this.pudla, K = this.kol, V = this.V, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], cl = [Infinity, Infinity, Infinity], ch = [-Infinity, -Infinity, -Infinity];
    for (let i = a; i < b; i++) {
      const t = K[i];
      for (let q = 0; q < 3; q++) {
        for (let k = 0; k < 3; k++) { const v = V[t * 9 + k * 3 + q]; if (v < lo[q]) lo[q] = v; if (v > hi[q]) hi[q] = v; }
        const c = C[t * 3 + q]; if (c < cl[q]) cl[q] = c; if (c > ch[q]) ch[q] = c;
      }
    }
    for (let q = 0; q < 3; q++) { P[w * 6 + q] = lo[q]; P[w * 6 + 3 + q] = hi[q]; }
    const os = ch[0] - cl[0] >= ch[1] - cl[1] ? (ch[0] - cl[0] >= ch[2] - cl[2] ? 0 : 2) : (ch[1] - cl[1] >= ch[2] - cl[2] ? 1 : 2), dl = ch[os] - cl[os];
    if (b - a <= NA_LISC || !(dl > 0)) { this.lewy[w] = a; this.ile[w] = b - a; return; }
    // podział w środku pudła środków; gdy wszystko wpada na jedną stronę — na pół
    const sr = cl[os] + dl / 2;
    let i = a, j = b - 1;
    while (i <= j) { if (C[K[i] * 3 + os] < sr) i++; else { const x = K[i]; K[i] = K[j]; K[j--] = x; } }
    if (i === a || i === b) i = (a + b) >> 1;
    const L = this.wezlow; this.wezlow += 2;
    this.lewy[w] = L; this.ile[w] = 0;
    this._dziel(L, a, i, C); this._dziel(L + 1, i, b, C);
  }

  /** Wejście promienia w pudło węzła albo Infinity. */
  _pudlo(w, ox, oy, oz, ix, iy, iz, tMax) {
    const P = this.pudla, b = w * 6;
    let a = (P[b] - ox) * ix, c = (P[b + 3] - ox) * ix, t0 = a < c ? a : c, t1 = a < c ? c : a;
    a = (P[b + 1] - oy) * iy; c = (P[b + 4] - oy) * iy;
    t0 = Math.max(t0, a < c ? a : c); t1 = Math.min(t1, a < c ? c : a);
    a = (P[b + 2] - oz) * iz; c = (P[b + 5] - oz) * iz;
    t0 = Math.max(t0, a < c ? a : c); t1 = Math.min(t1, a < c ? c : a);
    return t1 >= Math.max(t0, 0) && t0 < tMax ? Math.max(t0, 0) : Infinity;
  }

  /** Najbliższy trójkąt wzdłuż (dx, dy, dz) do `tMax` (jednostki długości kierunku). Wynik w polach `t`, `o`, `nx`… `dowolny` — byle który. */
  traf(ox, oy, oz, dx, dy, dz, tMax = Infinity, dowolny = false) {
    const ix = 1 / (Math.abs(dx) > 1e-12 ? dx : 1e-12), iy = 1 / (Math.abs(dy) > 1e-12 ? dy : 1e-12), iz = 1 / (Math.abs(dz) > 1e-12 ? dz : 1e-12);
    const S = this._st, ST = this._stT, V = this.V, K = this.kol;
    let naj = tMax, nr = -1, p = 0, w = 0, tw = this._pudlo(0, ox, oy, oz, ix, iy, iz, naj);
    if (!this.n || tw === Infinity) return false;
    for (;;) {
      if (this.ile[w]) {
        for (let i = this.lewy[w], k = i + this.ile[w]; i < k; i++) {
          const b = K[i] * 9, ax = V[b], ay = V[b + 1], az = V[b + 2];
          const e1x = V[b + 3] - ax, e1y = V[b + 4] - ay, e1z = V[b + 5] - az, e2x = V[b + 6] - ax, e2y = V[b + 7] - ay, e2z = V[b + 8] - az;
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
          if (Math.abs(det) < 1e-12) continue;
          const f = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * f;
          if (u < -1e-6 || u > 1 + 1e-6) continue;
          const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * f;
          if (v < -1e-6 || u + v > 1 + 1e-6) continue;
          const t = (e2x * qx + e2y * qy + e2z * qz) * f;
          if (t > 1e-4 && t < naj) { naj = t; nr = K[i]; if (dowolny) { this.t = t; this.o = this.ob[nr]; return true; } }
        }
      } else {
        const L = this.lewy[w], a = this._pudlo(L, ox, oy, oz, ix, iy, iz, naj), c = this._pudlo(L + 1, ox, oy, oz, ix, iy, iz, naj);
        if (a !== Infinity || c !== Infinity) {
          const lewy = a <= c;
          if (a !== Infinity && c !== Infinity) { S[p] = lewy ? L + 1 : L; ST[p++] = lewy ? c : a; }
          w = lewy ? L : L + 1;
          continue;
        }
      }
      do { if (!p) { w = -1; break; } w = S[--p]; tw = ST[p]; } while (tw >= naj);
      if (w < 0) break;
    }
    if (nr < 0) return false;
    const b = nr * 9, e1x = V[b + 3] - V[b], e1y = V[b + 4] - V[b + 1], e1z = V[b + 5] - V[b + 2], e2x = V[b + 6] - V[b], e2y = V[b + 7] - V[b + 1], e2z = V[b + 8] - V[b + 2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const l = (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1) * (nx * dx + ny * dy + nz * dz > 0 ? -1 : 1);
    this.t = naj; this.o = this.ob[nr]; this.nx = nx / l; this.ny = ny / l; this.nz = nz / l;
    return true;
  }

  /** Czy odcinek o długości `tMax` jest zasłonięty. */
  zaslania(ox, oy, oz, dx, dy, dz, tMax = Infinity) { return this.traf(ox, oy, oz, dx, dy, dz, tMax, true); }

  /** Blacha z góry (`znak` −1: patrząc w dół) albo z dołu (1) w (x, y) od wysokości `z`: true i pola wyniku, `z` trafienia w `zt`. */
  pion(x, y, z, znak = -1, tMax = Infinity) {
    if (!this.traf(x, y, z, 0, 0, znak, tMax)) return false;
    this.zt = z + znak * this.t;
    return true;
  }
}
