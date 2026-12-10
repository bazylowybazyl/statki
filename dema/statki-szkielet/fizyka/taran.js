// Demo „okręt na szkielecie z płytami” — TARAN: drugi okręt jako SZTYWNA bryła (moduł czysty).
//
// Bryła = kilka pudeł w układzie okrętu (plasterki kadłuba wzdłuż X — dziób zwęża się jak model), ruch w płaszczyźnie
// gry: pozycja (x, y; z stałe), kurs (obrót wokół Z), prędkość i prędkość kątowa. Impuls ze styku zmienia oba
// (moment bezwładności wokół Z z pudeł). Krok jak `Pudlo` próby: przewidywana poza (pred) → styk → prędkość z różnicy
// poz (korekty położenia w zgniocie hamują taran — pęd idzie w zgniatane węzły celu).
// Pilot (W / S — ciąg wzdłuż kursu, A / D — obrót) jak ster okrętu 1 w `dema/statki-3d`.

export class Taran {
  /**
   * @param {{ pudla: { c: number[], h: number[] }[], M: number }} o  pudła w układzie okrętu (+X dziób), masa
   */
  constructor({ pudla, M }) {
    this.pudla = pudla.map((p) => ({ c: Float64Array.from(p.c), h: Float64Array.from(p.h) }));
    this.M = M; this.W = 1 / M;
    // moment bezwładności wokół Z: pudła jednorodne, masa ∝ objętość
    let V = 0, I = 0;
    for (const p of this.pudla) V += 8 * p.h[0] * p.h[1] * p.h[2];
    for (const p of this.pudla) {
      const m = M * 8 * p.h[0] * p.h[1] * p.h[2] / V;
      I += m * ((4 * p.h[0] * p.h[0] + 4 * p.h[1] * p.h[1]) / 12 + p.c[0] * p.c[0] + p.c[1] * p.c[1]);
    }
    this.I = I; this.WI = 1 / I;
    this.pos = new Float64Array(3); this.yaw = 0;
    this.v = new Float64Array(3); this.w = 0;
    this.pred = new Float64Array(3); this.predYaw = 0;
    this.aktywny = false;
    // obrys w układzie okrętu
    this.min = [Infinity, Infinity, Infinity]; this.max = [-Infinity, -Infinity, -Infinity];
    for (const p of this.pudla) for (let q = 0; q < 3; q++) {
      this.min[q] = Math.min(this.min[q], p.c[q] - p.h[q]); this.max[q] = Math.max(this.max[q], p.c[q] + p.h[q]);
    }
  }
  ustaw(x, y, z, yaw, vx = 0, vy = 0) {
    this.pos[0] = x; this.pos[1] = y; this.pos[2] = z; this.yaw = yaw;
    this.v[0] = vx; this.v[1] = vy; this.v[2] = 0; this.w = 0;
    this.pred.set(this.pos); this.predYaw = yaw;
  }
  przewiduj(dt) {
    for (let k = 0; k < 3; k++) this.pred[k] = this.pos[k] + this.v[k] * dt;
    this.predYaw = this.yaw + this.w * dt;
  }
  zakoncz(dt) {
    for (let k = 0; k < 3; k++) { this.v[k] = (this.pred[k] - this.pos[k]) / dt; this.pos[k] = this.pred[k]; }
    this.v[2] = 0; this.pos[2] = this.pred[2];
    this.w = (this.predYaw - this.yaw) / dt; this.yaw = this.predYaw;
  }
  /** Ster: ciąg [j/s²] wzdłuż kursu i zadany obrót [rad/s] (dochodzi z przyspieszeniem `alfa`). */
  ster(dt, ciag, obrot, alfa = 0.6) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.v[0] += c * ciag * dt; this.v[1] += s * ciag * dt;
    const dw = obrot - this.w, mx = alfa * dt;
    this.w += dw > mx ? mx : dw < -mx ? -mx : dw;
  }
  /** Prędkość punktu bryły (świat) — z obrotem wokół Z. */
  predkoscPunktu(x, y, o) {
    const rx = x - this.pos[0], ry = y - this.pos[1];
    o[0] = this.v[0] - this.w * ry; o[1] = this.v[1] + this.w * rx; o[2] = 0;
    return o;
  }
  /** Impuls (świat) w punkcie świata. */
  impuls(x, y, jx, jy, jz) {
    this.v[0] += jx * this.W; this.v[1] += jy * this.W; this.v[2] += jz * this.W;
    const rx = x - this.pos[0], ry = y - this.pos[1];
    this.w += (rx * jy - ry * jx) * this.WI;
  }
  /** Po zmianie prędkości w styku: poza przewidywana od nowa. */
  odnowPred(dt) { this.przewiduj(dt); }
  /**
   * Wniknięcie punktu świata w bryłę (poza przewidywana): najmniejsze wniknięcie przez ścianę pierwszego pudła, które
   * zawiera punkt. out: d, nx, ny, nz (normalna świata NA ZEWNĄTRZ bryły). false — poza bryłą.
   */
  wnikniecie(px, py, pz, out) {
    const c = Math.cos(this.predYaw), s = Math.sin(this.predYaw);
    const dx = px - this.pred[0], dy = py - this.pred[1], dz = pz - this.pred[2];
    const lx = c * dx + s * dy, ly = -s * dx + c * dy, lz = dz;
    for (const p of this.pudla) {
      const ux = lx - p.c[0], uy = ly - p.c[1], uz = lz - p.c[2];
      if (ux > p.h[0] || ux < -p.h[0] || uy > p.h[1] || uy < -p.h[1] || uz > p.h[2] || uz < -p.h[2]) continue;
      let best = p.h[0] - ux, ax = 0, sg = 1;
      if (ux + p.h[0] < best) { best = ux + p.h[0]; sg = -1; }
      if (p.h[1] - uy < best) { best = p.h[1] - uy; ax = 1; sg = 1; }
      if (uy + p.h[1] < best) { best = uy + p.h[1]; ax = 1; sg = -1; }
      if (p.h[2] - uz < best) { best = p.h[2] - uz; ax = 2; sg = 1; }
      if (uz + p.h[2] < best) { best = uz + p.h[2]; ax = 2; sg = -1; }
      out.d = best;
      if (ax === 0) { out.nx = c * sg; out.ny = s * sg; out.nz = 0; }
      else if (ax === 1) { out.nx = -s * sg; out.ny = c * sg; out.nz = 0; }
      else { out.nx = 0; out.ny = 0; out.nz = sg; }
      return true;
    }
    return false;
  }
  /** Czy punkt świata leży w bryle powiększonej o `zapas` (test wstępny, poza przewidywana). */
  blisko(px, py, pz, zapas) {
    const c = Math.cos(this.predYaw), s = Math.sin(this.predYaw);
    const dx = px - this.pred[0], dy = py - this.pred[1], dz = pz - this.pred[2];
    const lx = c * dx + s * dy, ly = -s * dx + c * dy, lz = dz;
    for (const p of this.pudla) {
      const ux = lx - p.c[0], uy = ly - p.c[1], uz = lz - p.c[2];
      if (ux <= p.h[0] + zapas && ux >= -p.h[0] - zapas && uy <= p.h[1] + zapas && uy >= -p.h[1] - zapas && uz <= p.h[2] + zapas && uz >= -p.h[2] - zapas) return true;
    }
    return false;
  }
  /** Pudło osiowe świata obejmujące bryłę w pozie przewidywanej (+ zapas). out: [minX, minY, minZ, maxX, maxY, maxZ]. */
  pudloSwiata(zapas, out) {
    const c = Math.cos(this.predYaw), s = Math.sin(this.predYaw);
    out[0] = out[1] = out[2] = Infinity; out[3] = out[4] = out[5] = -Infinity;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? this.max[0] : this.min[0], y = i & 2 ? this.max[1] : this.min[1], z = i & 4 ? this.max[2] : this.min[2];
      const wx = this.pred[0] + c * x - s * y, wy = this.pred[1] + s * x + c * y, wz = this.pred[2] + z;
      if (wx < out[0]) out[0] = wx; if (wx > out[3]) out[3] = wx;
      if (wy < out[1]) out[1] = wy; if (wy > out[4]) out[4] = wy;
      if (wz < out[2]) out[2] = wz; if (wz > out[5]) out[5] = wz;
    }
    for (let q = 0; q < 3; q++) { out[q] -= zapas; out[q + 3] += zapas; }
    return out;
  }
  ped() { return [this.M * this.v[0], this.M * this.v[1], 0]; }
}

/**
 * Pudła bryły z trójkątów modelu: `n` plasterków wzdłuż X, każdy — pudło osiowe wierzchołków plasterka (z dolnym
 * i górnym przycięciem kwantyli, żeby maszty i anteny nie pompowały pudła). Zwraca [{ c, h }].
 */
export function pudlaZModelu(position, n = 10, { obetnij = 0.02 } = {}) {
  let x0 = Infinity, x1 = -Infinity;
  for (let i = 0; i < position.length; i += 3) { const x = position[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; }
  const dl = (x1 - x0) / n;
  const ys = Array.from({ length: n }, () => []), zs = Array.from({ length: n }, () => []);
  for (let i = 0; i < position.length; i += 3) {
    const k = Math.min(n - 1, Math.max(0, Math.floor((position[i] - x0) / dl)));
    ys[k].push(position[i + 1]); zs[k].push(position[i + 2]);
  }
  const kw = (a, q) => a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))];
  const out = [];
  for (let k = 0; k < n; k++) {
    if (ys[k].length < 8) continue;
    ys[k].sort((a, b) => a - b); zs[k].sort((a, b) => a - b);
    const y0 = kw(ys[k], obetnij), y1 = kw(ys[k], 1 - obetnij), z0 = kw(zs[k], obetnij), z1 = kw(zs[k], 1 - obetnij);
    out.push({ c: [x0 + (k + 0.5) * dl, (y0 + y1) / 2, (z0 + z1) / 2], h: [dl / 2, Math.max(2, (y1 - y0) / 2), Math.max(2, (z1 - z0) / 2)] });
  }
  return out;
}
