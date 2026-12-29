// DZIURY W PŁYTACH (użytkownik 2026-12-27: „poszarpana dziura w samych płytach, dokładnie w kształcie żaru”). Moduł czysty. Płyta na brzegu
// krateru zostaje na kadłubie z wyciętym kawałkiem zamiast odpadać w całości. Dziura to kula w układzie spoczynkowym płyty (P0), do sześciu
// na płytę. Rdzeń przepuszcza przez nią pociski, a obraz odrzuca w niej piksele (`src/3d/okretySzkielet/sladyTrafienTSL.js`), z brzegiem
// poszarpanym tym samym szumem co żar. Numer bloku i miejsca idzie do strony w migawce, więc obie strony mają tę samą listę.
export const DZIUR_NA_PLYTE = 6, BLOK = DZIUR_NA_PLYTE * 4;
/** Kula bliżej niż ten udział promienia od istniejącej to ta sama dziura (salwa w jedno miejsce). */
const TA_SAMA = 0.3;

/** Miejsce na cięcia wiązką (`walka/rzaz.js`) w tym samym zakresie: sześć zapisów po cztery vec4. */
export const LICZB_RZAZOW = 6 * 16;

/** Miejsce na dziury w zakresie śladów okrętu o n płytach (wolna reszta za ranami belek): { ran, indeks, rzazy, ile } w liczbach. Zapisy cięć leżą za indeksem, kule za nimi. */
export function ukladDziur(n) {
  const ran = Math.min(16, Math.floor(n / 2)) * 8, indeks = Math.ceil(n / 4) * 4;
  const rzazy = 4 * n - ran - indeks >= LICZB_RZAZOW ? LICZB_RZAZOW : 0;
  return { ran, indeks, rzazy, ile: Math.max(0, Math.floor((4 * n - ran - indeks - rzazy) / BLOK)) };
}

export class DziuryPlyt {
  constructor(n) {
    this.maks = ukladDziur(n).ile;
    this.nr = new Uint16Array(n);                    // blok płyty + 1 (0 — cała)
    this.kule = new Float32Array(this.maks * BLOK);  // [x, y, z, promień] × DZIUR_NA_PLYTE
    this.ile = 0;
  }

  /** Dziura w płycie o. → numer kuli w `kule`, −1 — ta dziura już tu jest, −2 — brak miejsca. */
  dodaj(o, x, y, z, r) {
    if (!this.nr[o]) {
      if (this.ile === this.maks) return -2;
      this.nr[o] = ++this.ile;
    }
    const od = (this.nr[o] - 1) * BLOK, K = this.kule;
    for (let k = 0; k < DZIUR_NA_PLYTE; k++) {
      const i = od + k * 4, R = K[i + 3];
      if (R) {
        const d2 = (x - K[i]) ** 2 + (y - K[i + 1]) ** 2 + (z - K[i + 2]) ** 2, w = TA_SAMA * Math.max(r, R);
        if (d2 > w * w) continue;
        if (r <= R * 1.02) return -1;
      }
      K[i] = x; K[i + 1] = y; K[i + 2] = z; K[i + 3] = r;
      return i / 4;
    }
    return -2;
  }

  /** Czy punkt płyty (P0) leży w dziurze. */
  wewnatrz(o, x, y, z) {
    const K = this.kule;
    for (let i = (this.nr[o] - 1) * BLOK, k = 0; k < DZIUR_NA_PLYTE && K[i + 3]; k++, i += 4)
      if ((x - K[i]) ** 2 + (y - K[i + 1]) ** 2 + (z - K[i + 2]) ** 2 < K[i + 3] * K[i + 3]) return true;
    return false;
  }

  /** Płyta naprawiona. Jej blok wraca do użytku, gdy cały okręt jest bez dziur. */
  napraw(o) {
    if (!this.nr[o]) return;
    this.kule.fill(0, (this.nr[o] - 1) * BLOK, this.nr[o] * BLOK); this.nr[o] = 0;
    if (!this.nr.some(Boolean)) this.ile = 0;
  }
}
