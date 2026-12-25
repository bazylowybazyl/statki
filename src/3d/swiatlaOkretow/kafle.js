// ============================================================
// ŚWIATŁA OKRĘTÓW — KAFLE EKRANU, przez które przechodzi jakiś snop (moduł czysty: bez three i DOM).
//
// Nakładka snopów czyta 32 teksele na piksel, więc rysuje tylko kafle, w których naprawdę coś jest. Snop to dwadzieścia kilka kul wzdłuż osi
// (coraz dłuższe odcinki, bo stożek się rozszerza), a kafel zapala prostokąt rzutu każdej z nich. Kula, w której albo za którą stoi
// bliska płaszczyzna, zapala cały kadr. Wynik: poziome ciągi kafli, po jednej instancji rysunku na ciąg.
// ============================================================

/** Bok kafla [px bufora]. */
export const KAFEL = 32;
export const MAX_CIAGOW = 2048;
const KUL_NA_SNOP = 28, KAFLI_NA_START = 16384;

export class KafleSnopow {
  constructor() {
    this.maska = new Uint8Array(KAFLI_NA_START);
    this.tx = 0; this.ty = 0; this.pelny = false; this.n = 0; this.ile = 0;
    /** Ciągi: x · 1, y · 2¹⁰, długość · 2²⁰ [kafle]. */
    this.ciagi = new Uint32Array(MAX_CIAGOW);
  }

  zacznij(W, H) {
    this.tx = Math.ceil(W / KAFEL); this.ty = Math.ceil(H / KAFEL);
    const n = this.tx * this.ty;
    if (n > this.maska.length) this.maska = new Uint8Array(n);
    this.maska.fill(0, 0, n);
    this.pelny = false; this.n = 0; this.ile = 0;
  }

  /** Kafle od (x0, y0) do (x1, y1) włącznie, po przycięciu do kadru; false — cały prostokąt poza kadrem. */
  zapal(x0, y0, x1, y1) {
    const a = Math.max(0, x0), b = Math.min(this.tx - 1, x1), c = Math.max(0, y0), d = Math.min(this.ty - 1, y1);
    if (a > b || c > d) return false;
    for (let y = c; y <= d; y++) this.maska.fill(1, y * this.tx + a, y * this.tx + b + 1);
    return true;
  }

  /**
   * Snop z danych shadera `A` od `s`: wierzchołek stożka względem oka (3, osie SCENY), szkło na osi, oś (3), tangens pół wiązki; zasięg w `A[s + 11]`.
   * `e` — elementy macierzy świata kamery, `P` = [rzut 0, rzut 5, rzut 8, rzut 9, bliska płaszczyzna, szerokość, wysokość bufora].
   * Zwraca, czy snop ma w kadrze choć jeden kafel. Liczby idą tablicami: V8 pakuje ułamki podawane jako argumenty.
   */
  snop(A, s, e, P) {
    const vx = A[s], vy = A[s + 1], vz = A[s + 2], b = A[s + 3], ax = A[s + 4], ay = A[s + 5], az = A[s + 6], T = A[s + 7], R = A[s + 11], near = P[4];
    let widac = false, z0 = b;
    for (let q = 1; q <= KUL_NA_SNOP; q++) {
      const u = q / KUL_NA_SNOP, z1 = b + R * u * Math.sqrt(u), zs = (z0 + z1) / 2, pol = (z1 - z0) / 2, rr = z1 * T, r = Math.sqrt(pol * pol + rr * rr);
      const x = vx + ax * zs, y = vy + ay * zs, z = vz + az * zs;
      z0 = z1;
      const X = x * e[0] + y * e[1] + z * e[2], Y = x * e[4] + y * e[5] + z * e[6], Z = -(x * e[8] + y * e[9] + z * e[10]);
      if (Z + r < near) continue;
      if (Z - r < near) {
        // Kula obok kamery: rzut nie ma sensu, ale gdy leży cała za boczną, górną albo dolną ścianą pola widzenia, kadru nie dotyka.
        // Ściana prawa: X·p0 − Z·(1 + p8) = 0 (tak samo reszta), więc odległość środka od niej wystarczy porównać z promieniem.
        const a = (X * P[0] - Z * (1 + P[2])) / Math.sqrt(P[0] * P[0] + (1 + P[2]) * (1 + P[2])), b1 = (-X * P[0] - Z * (1 - P[2])) / Math.sqrt(P[0] * P[0] + (1 - P[2]) * (1 - P[2]));
        const c = (Y * P[1] - Z * (1 + P[3])) / Math.sqrt(P[1] * P[1] + (1 + P[3]) * (1 + P[3])), d1 = (-Y * P[1] - Z * (1 - P[3])) / Math.sqrt(P[1] * P[1] + (1 - P[3]) * (1 - P[3]));
        if (a > r || b1 > r || c > r || d1 > r) continue;
        this.pelny = true; return true;
      }
      // rzut kuli w perspektywie: tangensy stycznych z osobna w poziomie i w pionie; zapas 2 px, granica ±1e6 kafli
      const m = 1 / (Z * Z - r * r), sx = r * Math.sqrt(Math.max(0, X * X + Z * Z - r * r)), sy = r * Math.sqrt(Math.max(0, Y * Y + Z * Z - r * r)), W = P[5] / KAFEL, H = P[6] / KAFEL, z2 = 2 / KAFEL;
      const l = (((X * Z - sx) * m * P[0] - P[2]) * 0.5 + 0.5) * W - z2, p = (((X * Z + sx) * m * P[0] - P[2]) * 0.5 + 0.5) * W + z2;
      const g = (0.5 - ((Y * Z + sy) * m * P[1] - P[3]) * 0.5) * H - z2, d = (0.5 - ((Y * Z - sy) * m * P[1] - P[3]) * 0.5) * H + z2;
      if (this.zapal(Math.floor(Math.max(-1e6, Math.min(1e6, l))) | 0, Math.floor(Math.max(-1e6, Math.min(1e6, g))) | 0, Math.floor(Math.max(-1e6, Math.min(1e6, p))) | 0, Math.floor(Math.max(-1e6, Math.min(1e6, d))) | 0)) widac = true;
    }
    return widac;
  }

  /** Ciągi kafli po wszystkich snopach. Za dużo ciągów: cały kadr jednym. */
  koniec() {
    const { tx, ty, maska, ciagi } = this;
    this.n = 0; this.ile = 0;
    if (!this.pelny) for (let y = 0; y < ty; y++) for (let x = 0; x < tx; x++) {
      if (!maska[y * tx + x]) continue;
      let k = x + 1;
      while (k < tx && maska[y * tx + k]) k++;
      if (this.n >= MAX_CIAGOW) { this.pelny = true; break; }
      ciagi[this.n++] = x | (y << 10) | ((k - x) << 20);
      this.ile += k - x;
      x = k;
    }
    if (this.pelny) { this.n = 0; for (let y = 0; y < ty; y++) ciagi[this.n++] = (y << 10) | (tx << 20); this.ile = tx * ty; }
    return this.n;
  }
}
