// SMUGA Z ROZDARĆ — zgrubne pole odległości od PEŁNEJ bryły okrętu, jedno na model. Porcja pary i dymu nie wchodzi w kadłub, tylko się po nim
// zsuwa. Pole ognia (`ogienWejscia/poleOdleglosci.js`) się do tego nie nadaje: blachy mają szczeliny, więc wnętrze jest tam pustką i porcja
// utknęłaby w środku. Tu komórka jest pełna, gdy leży między skrajnymi blachami w pionie i w poprzek okrętu. Wszystkie modele mieszczą się
// w jednej teksturze, każdy na własnym piętrze. Czysty moduł, układ płyt P0, metry.
import { naF16 } from '../okretySzkielet/fazaKrawedzi.js';

export const POLE = Object.freeze({ W: 96, H: 56, D: 40, PIETER: 6 });
export const PIETRO = POLE.W * POLE.H * POLE.D;
/** Ile miejsca wokół obrysu obejmuje pudło pola (ułamek długości okrętu). */
const ZAPAS = 0.07;

/** Pudło pola dla obrysu okrętu: { x0, y0, z0, dx, dy, dz } [m]. */
export function pudloPola(ob) {
  const m = ZAPAS * (ob.x1 - ob.x0);
  return { x0: ob.x0 - m, y0: ob.y0 - m, z0: ob.z0 - m, dx: ob.x1 - ob.x0 + 2 * m, dy: ob.y1 - ob.y0 + 2 * m, dz: ob.z1 - ob.z0 + 2 * m };
}

/** Kwadraty odległości w jednej osi, dokładnie (Felzenszwalb i Huttenlocher): n liczb co `krok` od `od`, komórka `c` metrów. */
function os1(F, od, krok, n, c, f, v, z) {
  const c2 = c * c;
  for (let i = 0; i < n; i++) f[i] = F[od + i * krok];
  let k = 0;
  v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s;
    while ((s = (f[q] - f[v[k]] + c2 * (q * q - v[k] * v[k])) / (2 * c2 * (q - v[k]))) <= z[k]) k--;
    v[++k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; F[od + q * krok] = c2 * (q - v[k]) ** 2 + f[v[k]]; }
}
function odleglosci(F, c) {
  const { W, H, D } = POLE, n = Math.max(W, H, D), f = new Float64Array(n), v = new Int32Array(n + 1), z = new Float64Array(n + 2);
  for (let k = 0; k < D; k++) for (let j = 0; j < H; j++) os1(F, (k * H + j) * W, 1, W, c[0], f, v, z);
  for (let k = 0; k < D; k++) for (let i = 0; i < W; i++) os1(F, k * H * W + i, W, H, c[1], f, v, z);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) os1(F, j * W + i, W * H, D, c[2], f, v, z);
  return F;
}

/** T — trójkąty modelu { pos, tri }, ob — obrys → Float32Array(PIETRO): odległość od bryły [m], ujemna w środku. */
export function przeliczPole(T, ob) {
  const B = pudloPola(ob), { W, H, D } = POLE, c = [B.dx / W, B.dy / H, B.dz / D], P = T.pos, t = T.tri, blacha = new Uint8Array(PIETRO);
  for (let q = 0; q + 2 < t.length; q += 3) {
    const a = t[q] * 3, b = t[q + 1] * 3, d = t[q + 2] * 3;
    const ax = (P[a] - B.x0) / c[0], ay = (P[a + 1] - B.y0) / c[1], az = (P[a + 2] - B.z0) / c[2];
    const bx = (P[b] - P[a]) / c[0], by = (P[b + 1] - P[a + 1]) / c[1], bz = (P[b + 2] - P[a + 2]) / c[2], dx = (P[d] - P[a]) / c[0], dy = (P[d + 1] - P[a + 1]) / c[1], dz = (P[d + 2] - P[a + 2]) / c[2];
    const m = Math.max(1, Math.ceil(1.4 * Math.sqrt(Math.max(bx * bx + by * by + bz * bz, dx * dx + dy * dy + dz * dz, (bx - dx) ** 2 + (by - dy) ** 2 + (bz - dz) ** 2)))), s = 1 / m;
    for (let e = 0; e <= m; e++) for (let g = 0; g <= m - e; g++) {
      const i = ax + (bx * e + dx * g) * s | 0, j = ay + (by * e + dy * g) * s | 0, k = az + (bz * e + dz * g) * s | 0;
      if (i >= 0 && j >= 0 && k >= 0 && i < W && j < H && k < D) blacha[(k * H + j) * W + i] = 1;
    }
  }
  // pełne między skrajnymi blachami w pionie (1) i w poprzek (2)
  const bryla = new Uint8Array(PIETRO);
  for (let i = 0; i < W; i++) {
    for (let j = 0; j < H; j++) { let od = D, k1 = -1; for (let k = 0; k < D; k++) if (blacha[(k * H + j) * W + i]) { if (od === D) od = k; k1 = k; } for (let k = od; k <= k1; k++) bryla[(k * H + j) * W + i] |= 1; }
    for (let k = 0; k < D; k++) { let od = H, j1 = -1; for (let j = 0; j < H; j++) if (blacha[(k * H + j) * W + i]) { if (od === H) od = j; j1 = j; } for (let j = od; j <= j1; j++) bryla[(k * H + j) * W + i] |= 2; }
  }
  const poza = new Float64Array(PIETRO), wew = new Float64Array(PIETRO), wy = new Float32Array(PIETRO), pol = 0.5 * Math.min(...c);
  for (let i = 0; i < PIETRO; i++) { const p = bryla[i] === 3; poza[i] = p ? 0 : 1e12; wew[i] = p ? 1e12 : 0; }
  odleglosci(poza, c); odleglosci(wew, c);
  for (let i = 0; i < PIETRO; i++) wy[i] = bryla[i] === 3 ? pol - Math.sqrt(wew[i]) : Math.sqrt(poza[i]) - pol;
  return wy;
}

/** To samo w liczbach połówkowych, gotowe do tekstury. */
export function polowkiPola(d) { const w = new Uint16Array(d.length); for (let i = 0; i < w.length; i++) w[i] = naF16(d[i]); return w; }

/** Odczyt pola tak jak w shaderze (test i narzędzia): punkt P0 → odległość [m]. */
export function odlegloscCpu(d, ob, x, y, z) {
  const B = pudloPola(ob), { W, H, D } = POLE, n = [W, H, D], p = [(x - B.x0) / B.dx, (y - B.y0) / B.dy, (z - B.z0) / B.dz], q = [0, 0, 0], poza = [0, 0, 0], roz = [B.dx, B.dy, B.dz];
  for (let a = 0; a < 3; a++) { const c = Math.min(1 - 0.5 / n[a], Math.max(0.5 / n[a], p[a])); poza[a] = (p[a] - c) * roz[a]; q[a] = c * n[a] - 0.5; }
  let s = 0;
  const i = q.map(Math.floor), f = q.map((v, a) => v - i[a]);
  for (let k = 0; k < 8; k++) {
    const o = [k & 1, (k >> 1) & 1, k >> 2], c = o.map((v, a) => Math.min(n[a] - 1, i[a] + v)), w = o.reduce((m, v, a) => m * (v ? f[a] : 1 - f[a]), 1);
    s += w * d[(c[2] * H + c[1]) * W + c[0]];
  }
  return s + Math.sqrt(poza[0] ** 2 + poza[1] ** 2 + poza[2] ** 2);
}

/** Wypchnięcie porcji poza kadłub, lustro pętli z shadera: punkt P0 `q` (zmieniany w miejscu) i żądany odstęp [m] → odległość po wypchnięciu. */
export function wypchnijCpu(d, ob, q, chce) {
  const B = pudloPola(ob), e = [B.dx / POLE.W, B.dy / POLE.H, B.dz / POLE.D], g = [0, 0, 0];
  let s = odlegloscCpu(d, ob, q[0], q[1], q[2]);
  if (s >= chce) return s;
  for (let i = 0; i < 3; i++) {
    for (let a = 0; a < 3; a++) { const p = [...q], r = [...q]; p[a] += e[a]; r[a] -= e[a]; g[a] = (odlegloscCpu(d, ob, ...p) - odlegloscCpu(d, ob, ...r)) / e[a]; }
    const l = Math.max(0.05, Math.sqrt(g[0] ** 2 + g[1] ** 2 + g[2] ** 2)), m = Math.max(0, chce - s) / l;
    for (let a = 0; a < 3; a++) q[a] += g[a] * m;
    s = odlegloscCpu(d, ob, q[0], q[1], q[2]);
  }
  return s;
}
