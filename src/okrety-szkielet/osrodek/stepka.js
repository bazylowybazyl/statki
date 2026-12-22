// ŁAMANIE STĘPKI — kadłub o długości kilometra, któremu ziemia albo woda zatrzymuje jeden koniec, nie obraca się jak kij, tylko
// pęka. Dla przekrojów wzdłuż kadłuba liczymy, jaką siłę i moment musi przenieść konstrukcja, żeby część przed przekrojem miała to
// samo przyspieszenie co reszta: Σ (masa · przyspieszenie − siła ośrodka). Ponad nośność przekrój drze się od strony rozciąganej.
/**
 * przeciazenie — poprzeczne przyspieszenie [m/s²], przy którym całe belki przekroju są na granicy; osiowe — ile razy więcej znosi
 * ściskanie wzdłuż; czas — ile trwa rozdarcie na wskroś [s]; odstep — najkrótsza oderwana sekcja (udział długości).
 */
export const STEPKA = { przeciazenie: 130, osiowe: 5, czas: 0.28, odstep: 0.16, wezly: 60 };
const K = 14, P = 6;                 // przekroje; na przekrój: siła 3, moment 3 (wokół środka ciała)

export class Stepka {
  constructor() { this.S = new Float64Array((K + 1) * P); this.F = new Float64Array(0); this.licz = 0; this.zlamania = 0; this.masa = 0; this.L = 1; this.belek = 1; }

  /** Nowe zderzenie: nośność przekroju liczy się z całego okrętu, więc krótki odłam znosi dużo więcej niż kadłub. */
  reset() { this.masa = 0; this.zlamania = 0; this.licz = 0; }

  zacznij(b) {
    const n = b.nodeStore.count * 3;
    if (this.F.length < n) this.F = new Float64Array(n * 2); else this.F.fill(0, 0, n);
    this.v = this.v || new Float64Array(6);
    const v = this.v; v[0] = b.vel.x; v[1] = b.vel.y; v[2] = b.vel.z; v[3] = b.angVel.x; v[4] = b.angVel.y; v[5] = b.angVel.z;
  }
  /**
   * Po rozwiązaniu ruchu: czy któryś przekrój pęka. Siły ośrodka na węzły [kN, osie świata] czekają w `F`, `tona` — ton na jednostkę
   * masy, `akt` — zapis ciała (trwające pęknięcie, policzone przekroje).
   */
  krok(D, b, m, dt, tona, akt) {
    const s = b.nodeStore, e = b.beamStore;
    if (akt.pek) return this._drzyj(D, b, dt, akt);
    if (b.activeNodes < STEPKA.wezly) return;
    const v = this.v, F = this.F, ax = (b.vel.x - v[0]) / dt, ay = (b.vel.y - v[1]) / dt, az = (b.vel.z - v[2]) / dt;
    const ox = (b.angVel.x - v[3]) / dt, oy = (b.angVel.y - v[4]) / dt, oz = (b.angVel.z - v[5]) / dt;
    if (ax * ax + ay * ay + az * az + (ox * ox + oy * oy + oz * oz) * b.radius * b.radius * 0.1 < 400) return;
    const S = this.S; S.fill(0);
    let x0 = Infinity, x1 = -Infinity;
    for (let i = 0; i < s.count; i++) if (s.active[i]) { if (s.x[i] < x0) x0 = s.x[i]; if (s.x[i] > x1) x1 = s.x[i]; }
    const L = x1 - x0, kr = L / K;
    if (!(L > 8 * b.cellSize)) return;
    for (let i = 0; i < s.count; i++) {
      if (!s.active[i]) continue;
      const x = s.x[i], y = s.y[i], z = s.z[i], q = Math.min(K - 1, Math.floor((x - x0) / kr)) * P;
      const rx = m[0] * x + m[1] * y + m[2] * z, ry = m[3] * x + m[4] * y + m[5] * z, rz = m[6] * x + m[7] * y + m[8] * z, M = s.mass[i] * tona;
      const fx = M * (ax + oy * rz - oz * ry) - F[3 * i], fy = M * (ay + oz * rx - ox * rz) - F[3 * i + 1], fz = M * (az + ox * ry - oy * rx) - F[3 * i + 2];
      S[q] += fx; S[q + 1] += fy; S[q + 2] += fz;
      S[q + 3] += ry * fz - rz * fy; S[q + 4] += rz * fx - rx * fz; S[q + 5] += rx * fy - ry * fx;
    }
    // Belki przekrojów liczą się od nowa dopiero, gdy jakaś pękła.
    let B = akt.przekroje;
    if (!B || B.store !== e || B.zywe !== b.liveBeams) {
    B = akt.przekroje = B || { store: e, zywe: 0, t: new Float64Array(K * 3) };
    B.store = e; B.zywe = b.liveBeams; B.t.fill(0);
    for (let q = 0; q < e.count; q++) {
      if (e.broken[q]) continue;
      const a = s.x[e.a[q]], c = s.x[e.b[q]], od = Math.ceil((Math.min(a, c) - x0) / kr), doo = Math.floor((Math.max(a, c) - x0) / kr);
      for (let k = Math.max(1, od); k <= doo && k < K; k++) {
        const o = k * 3; B.t[o]++; B.t[o + 1] += (s.y[e.a[q]] + s.y[e.b[q]]) / 2; B.t[o + 2] += (s.z[e.a[q]] + s.z[e.b[q]]) / 2;
      }
    }
    }
    let belek = 0;
    for (let k = 1; k < K; k++) belek = Math.max(belek, B.t[k * 3]);
    if (b.mass > this.masa) { this.masa = b.mass; this.L = L; this.belek = belek; }
    // Nośność mierzona największym przekrojem całego okrętu: zwężony dziób i nadgryziona stępka pękają wcześniej.
    const Mc = this.masa * tona, momentMaks = Mc * STEPKA.przeciazenie * this.L / 8, silaMaks = Mc * STEPKA.przeciazenie * STEPKA.osiowe / 2;
    let fx = 0, fy = 0, fz = 0, mx = 0, my = 0, mz = 0, naj = 1, gdzie = 0, ty = 0, tz = 0;
    for (let k = 1; k < K; k++) {
      const o = (k - 1) * P;
      fx += S[o]; fy += S[o + 1]; fz += S[o + 2]; mx += S[o + 3]; my += S[o + 4]; mz += S[o + 5];
      const q = k * 3, n = B.t[q];
      if (k * kr < STEPKA.odstep * this.L || (K - k) * kr < STEPKA.odstep * this.L || n === 0) continue;
      // Moment względem środka przekroju, w osiach kadłuba: zgina składowa poprzeczna do x.
      const cx = x0 + k * kr, cy = B.t[q + 1] / n, cz = B.t[q + 2] / n;
      const rx = m[0] * cx + m[1] * cy + m[2] * cz, ry = m[3] * cx + m[4] * cy + m[5] * cz, rz = m[6] * cx + m[7] * cy + m[8] * cz;
      const gx = mx - (ry * fz - rz * fy), gy = my - (rz * fx - rx * fz), gz = mz - (rx * fy - ry * fx);
      const My = m[1] * gx + m[4] * gy + m[7] * gz, Mz = m[2] * gx + m[5] * gy + m[8] * gz, os = m[0] * fx + m[3] * fy + m[6] * fz;
      const w = (Math.sqrt(My * My + Mz * Mz) / momentMaks + Math.abs(os) / silaMaks) / Math.pow(Math.min(1, n / this.belek), 1.4);
      if (w > naj) { naj = w; gdzie = k; ty = -Mz; tz = My; }
    }
    if (!gdzie) return;
    const l = Math.sqrt(ty * ty + tz * tz) || 1;
    this.zlamania++;
    // Płaszczyzna pęknięcia trochę skośna, rozdarcie biegnie od strony rozciąganej.
    const los = (this.licz = Math.imul(this.licz + 77, 48271) >>> 0) / 4294967296;
    const pek = akt.pek = { x: x0 + gdzie * kr, y: ty / l, z: tz / l, skos: (los - 0.5) * 0.7, t: 0, r: 0 };
    for (let i = 0; i < s.count; i++) if (s.active[i]) pek.r = Math.max(pek.r, Math.abs(s.y[i] * pek.y + s.z[i] * pek.z));
    this._drzyj(D, b, dt, akt);
  }

  _drzyj(D, b, dt, akt) {
    const p = akt.pek, s = b.nodeStore, e = b.beamStore;
    p.t += dt / STEPKA.czas;
    const front = p.r * (1 - 2 * Math.min(1, p.t));
    let ile = 0;
    for (let q = 0; q < e.count; q++) {
      if (e.broken[q]) continue;
      const i = e.a[q], j = e.b[q], ha = s.y[i] * p.y + s.z[i] * p.z, hb = s.y[j] * p.y + s.z[j] * p.z;
      if (Math.max(ha, hb) < front) continue;
      const a = s.x[i] - p.x - p.skos * ha, c = s.x[j] - p.x - p.skos * hb;
      if (a * c > 0) continue;
      e.broken[q] = 1; ile++;
    }
    if (ile) {
      b.liveBeams = Math.max(0, b.liveBeams - ile); b.structureDirty = b.meshDirty = true;
      D.perf.beamsBroken += ile;
      if (!b.noSplit && !D.splitQueue.includes(b)) D.splitQueue.push(b);
    }
    if (p.t >= 1) akt.pek = null;
  }
}
