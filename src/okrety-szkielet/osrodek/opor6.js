// OPÓR OŚRODKA na bryle sztywnej, liczony NIEJAWNIE. Setki węzłów w ziemi albo wodzie to tłumiki o ogromnej sztywności: jawny
// krok przy 1000 m/s odwracałby prędkość i wrak drgał albo odskakiwał. Tłumiki sumują się w macierz 6 × 6 (ruch i obrót),
// a jedno rozwiązanie układu daje prędkość po kroku, stabilną przy każdym oporze i kroku czasu.
// Siła tłumika działa wzdłuż kierunku d w punkcie r (od środka masy): F = −c · d · (d · v_punktu). Jednostki: tony, metry, sekundy.
// Wejście w rejestrze `p` = [c, dx, dy, dz, rx, ry, rz], nie w argumentach: setki wywołań na krok bez obiektów na stercie.
export class Opor6 {
  constructor() {
    this.p = new Float64Array(7);
    this.C = new Float64Array(36); this.F = new Float64Array(6);
    this.A = new Float64Array(42); this.x = new Float64Array(6);
    this.I = new Float64Array(9); this._o = { x: 0, y: 0, z: 0 };
    this.jest = false;
  }
  zeruj() { this.C.fill(0); this.F.fill(0); this.jest = false; }

  tlumik() {
    const C = this.C, r = this.p, c = r[0], dx = r[1], dy = r[2], dz = r[3], rx = r[4], ry = r[5], rz = r[6], a = ry * dz - rz * dy, b = rz * dx - rx * dz, e = rx * dy - ry * dx;
    const x = c * dx, y = c * dy, z = c * dz, p = c * a, q = c * b;
    // Górny trójkąt, dolny dopisuje `rozwiaz`.
    C[0] += x * dx; C[1] += x * dy; C[2] += x * dz; C[3] += x * a; C[4] += x * b; C[5] += x * e;
    C[7] += y * dy; C[8] += y * dz; C[9] += y * a; C[10] += y * b; C[11] += y * e;
    C[14] += z * dz; C[15] += z * a; C[16] += z * b; C[17] += z * e;
    C[21] += p * a; C[22] += p * b; C[23] += p * e; C[28] += q * b; C[29] += q * e; C[35] += c * e * e;
    this.jest = true;
  }

  /** Siła stała w kroku: p[0] [kN] wzdłuż kierunku w punkcie r (wypór). */
  sila() {
    const F = this.F, r = this.p, fx = r[0] * r[1], fy = r[0] * r[2], fz = r[0] * r[3], rx = r[4], ry = r[5], rz = r[6];
    F[0] += fx; F[1] += fy; F[2] += fz;
    F[3] += ry * fz - rz * fy; F[4] += rz * fx - rx * fz; F[5] += rx * fy - ry * fx;
    this.jest = true;
  }

  /** Prędkość i obrót ciała po kroku. `tona` — ile ton ma jednostka masy silnika. */
  rozwiaz(D, b, m, dt, tona) {
    if (!this.jest) return false;
    const { C, F, A, x, I, _o: o } = this, v = b.vel, w = b.angVel;
    for (let i = 1; i < 6; i++) for (let j = 0; j < i; j++) C[6 * i + j] = C[6 * j + i];
    x[0] = v.x; x[1] = v.y; x[2] = v.z; x[3] = w.x; x[4] = w.y; x[5] = w.z;
    const s = dt / tona, im = b.invMass * s;
    for (let j = 0; j < 3; j++) {
      D._invInertiaWorld(b, m, j === 0 ? 1 : 0, j === 1 ? 1 : 0, j === 2 ? 1 : 0, o);
      I[j] = o.x * s; I[3 + j] = o.y * s; I[6 + j] = o.z * s;
    }
    // (1 + dt · M⁻¹ · C) · V′ = V + dt · M⁻¹ · F
    for (let j = 0; j < 7; j++) {
      const B = j < 6 ? C : F, k = j < 6 ? 6 : 1, d = j < 6 ? j : 0;
      const a = B[3 * k + d], c = B[4 * k + d], e = B[5 * k + d];
      for (let i = 0; i < 3; i++) {
        A[7 * i + j] = B[i * k + d] * im;
        A[7 * (i + 3) + j] = I[3 * i] * a + I[3 * i + 1] * c + I[3 * i + 2] * e;
      }
    }
    for (let i = 0; i < 6; i++) { A[8 * i] += 1; A[7 * i + 6] += x[i]; }
    for (let i = 0; i < 6; i++) {
      let p = i;
      for (let r = i + 1; r < 6; r++) if (Math.abs(A[7 * r + i]) > Math.abs(A[7 * p + i])) p = r;
      if (!(Math.abs(A[7 * p + i]) > 1e-12)) return false;
      if (p !== i) for (let j = i; j < 7; j++) { const t = A[7 * i + j]; A[7 * i + j] = A[7 * p + j]; A[7 * p + j] = t; }
      for (let r = i + 1; r < 6; r++) {
        const f = A[7 * r + i] / A[8 * i];
        if (f !== 0) for (let j = i; j < 7; j++) A[7 * r + j] -= f * A[7 * i + j];
      }
    }
    for (let i = 5; i >= 0; i--) {
      let t = A[7 * i + 6];
      for (let j = i + 1; j < 6; j++) t -= A[7 * i + j] * x[j];
      x[i] = t / A[8 * i];
    }
    v.x = x[0]; v.y = x[1]; v.z = x[2]; w.x = x[3]; w.y = x[4]; w.z = x[5];
    return true;
  }
}
