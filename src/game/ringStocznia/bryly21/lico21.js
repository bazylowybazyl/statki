// KRAWĘDŹ OD STRONY PLANETY NAD DUŻĄ ZIEMIĄ (czyste): łamana bok(łuk) dookoła ringu z odległością i normalną w planie. Tą samą krawędzią kończą się
// kadłub (`kadlub21.js`), płyta miasta na wyspach (`miasto21.js`) i prześwit kamery (`src/gra/stocznia/przeswitOka.js`).
//
// Liczby wchodzą i wychodzą tablicą (`Q`), bo wywołanie z ułamkami w argumentach zostawia śmieci na stercie.
import { PLAN_TN, glebiaPlyty21 } from '../dzielnice21.js';
import { wierszeKorpusu21 } from '../orbita21.js';
import { ODCINEK_WYSP, szerokoscTarasu } from '../wyspy21.js';
import { PEWNE21 } from './drzewo21.js';

export class Lico21 {
  /** `wiersze` to rosnące łuki od R01 (ujemne za portem). Dwa końce tabeli domykają obwód naprzeciw R01. Dalej niż `zasieg` metrów nie szukamy. */
  constructor(o, wiersze, bok, zasieg = PEWNE21) {
    const pol = o.obwod / 2, w = [-pol, ...wiersze];
    if (w[w.length - 1] < pol) w.push(pol);
    this.S = Float64Array.from(w);
    this.B = Float64Array.from(w, s => bok(s));
    this.zasieg = zasieg;
    /** [łuk −pół obwodu … pół obwodu, bok] pytania, potem [metry, dodatnie ku planecie, normalna wzdłuż, normalna w poprzek]. */
    this.Q = new Float64Array(5);
  }
  przed(s) {
    const S = this.S;
    let a = 0, b = S.length - 1;
    while (b - a > 1) {
      const m = (a + b) >>> 1;
      if (s < S[m]) b = m; else a = m;
    }
    return a;
  }
  // Odległość od łamanej. Tuż przed zakrętem kolejne zbocze bywa bliżej od bieżącego.
  czytaj() {
    const Q = this.Q, s = Q[0], bok = Q[1], S = this.S, B = this.B, r = this.zasieg, j = this.przed(s);
    Q[3] = Q[4] = 0;
    const bokLica = B[j] + (B[j + 1] - B[j]) * (s - S[j]) / (S[j + 1] - S[j]);
    const znak = bok > bokLica ? -1 : 1;
    let i = j, naj = r * r;
    while (i > 0 && s - S[i] < r) i--;
    for (; i + 1 < S.length && S[i] < s + r; i++) {
      const dx = S[i + 1] - S[i], dy = B[i + 1] - B[i], x = s - S[i], y = bok - B[i];
      const l2 = dx * dx + dy * dy, t = Math.max(0, Math.min(1, (x * dx + y * dy) / l2));
      const a = x - dx * t, b = y - dy * t, d2 = a * a + b * b;
      if (d2 >= naj) continue;
      naj = d2;
      if (d2 < 1e-12) {
        const l = Math.sqrt(l2);
        Q[3] = dy / l; Q[4] = -dx / l;
      } else {
        const k = znak / Math.sqrt(d2);
        Q[3] = k * a; Q[4] = k * b;
      }
    }
    Q[2] = znak * Math.sqrt(naj);
  }
}

/** Lico kadłuba: te same wiersze co w siatce, już po odłożeniu otworów, ścian i skosów po drugiej stronie kanału. */
export function licoKadluba21(o, zasieg) {
  const pol = o.obwod / 2;
  return new Lico21(o, wierszeKorpusu21(o).map(s => s > pol ? s - o.obwod : s).sort((a, b) => a - b), s => -szerokoscTarasu(o, s), zasieg);
}

/** Krawędź płyty miasta, tak gęsto jak najgęstsze wiersze jej siatki w obrazie (`nawierzchnia21.js`): 16 na przęsło. */
export function licoPlyty21(o, zasieg) {
  const h = o.krok / 16, w = [];
  for (let i = Math.ceil(ODCINEK_WYSP[0] / h); i * h < ODCINEK_WYSP[1]; i++) w.push(i * h);
  return new Lico21(o, w, s => PLAN_TN.brzeg - glebiaPlyty21(o, s), zasieg);
}
