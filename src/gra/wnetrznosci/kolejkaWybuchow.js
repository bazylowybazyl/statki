// NOWA GRA — KOLEJKA OPÓŹNIONYCH WYBUCHÓW „wnętrzności” (czysta: bez three i DOM; test `wnetrznosciStrona`).
//
// Wybuch wtórny czeka na chwilę fizyki (`fiz.czas` lustra) i należy do OBIEKTU okrętu lustra (nie do id): po resecie (F9)
// czas fizyki wraca do 0, a id numerują się od 1 — kolejka trzymana po id odpaliłaby stare wybuchy na nowym okręcie
// o tym samym id. Reset świata → `wyczysc()`; okręt usunięty (F10) — jego wpisy przepadają przy odpaleniu.
// Punkt wybuchu w RAMIE M okrętu — jedzie z wrakiem. Pojemność stała, bez alokacji przy dodawaniu i odpalaniu.

export class KolejkaWybuchow {
  constructor(pojemnosc = 64) {
    this.cap = pojemnosc;
    this.n = 0;
    this.ok = new Array(pojemnosc).fill(null);
    this.t = new Float64Array(pojemnosc);
    this.p = new Float64Array(pojemnosc * 3);
    this.prof = new Array(pojemnosc).fill('');
    this.size = new Float32Array(pojemnosc);
    this.os = new Uint8Array(pojemnosc);
    this.odrzucone = 0;
  }

  /** Wybuch okrętu `ok` w chwili `t` w punkcie ramy M (lx, ly, lz); false — kolejka pełna. */
  dodaj(ok, t, lx, ly, lz, profil, size, os = false) {
    if (this.n >= this.cap) { this.odrzucone++; return false; }
    const i = this.n++;
    this.ok[i] = ok; this.t[i] = t; this.p[i * 3] = lx; this.p[i * 3 + 1] = ly; this.p[i * 3 + 2] = lz;
    this.prof[i] = profil; this.size[i] = size; this.os[i] = os ? 1 : 0;
    return true;
  }

  /** Reset świata: wszystko precz. */
  wyczysc() { for (let i = 0; i < this.n; i++) this.ok[i] = null; this.n = 0; }

  /**
   * Odpala wpisy z chwilą ≤ t: `f(ok, lx, ly, lz, profil, size, os)` dla okrętu, który jest jeszcze w `okrety` (ten sam
   * obiekt lustra), wpis usunięty z kolejki w każdym razie. Zwraca liczbę odpalonych.
   */
  odpal(t, okrety, f) {
    let i = 0, n = 0;
    while (i < this.n) {
      if (this.t[i] > t) { i++; continue; }
      const ok = this.ok[i];
      if (ok && okrety.indexOf(ok) >= 0) { f(ok, this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2], this.prof[i], this.size[i], !!this.os[i]); n++; }
      const j = --this.n;
      if (i !== j) {
        this.ok[i] = this.ok[j]; this.t[i] = this.t[j]; for (let q = 0; q < 3; q++) this.p[i * 3 + q] = this.p[j * 3 + q];
        this.prof[i] = this.prof[j]; this.size[i] = this.size[j]; this.os[i] = this.os[j];
      }
      this.ok[j] = null;
    }
    return n;
  }
}
