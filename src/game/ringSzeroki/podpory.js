// FILARY TORU GŁÓWNEGO na odcinku wzorcowym (czyste): co dziesiąte przęsło Struny, od dna morza albo gruntu do kila.
// Obraz stawia je w `src/3d/ringSzeroki/podpory.js`, rdzeń zatrzymuje na nich okręt (`ring/filaryLadu.js`).
import { DOL, LICO } from './wymiary.js';

export const TOR = { bok: -14800, z: -75000 };
/** [m] odstęp po obwodzie, odcinek, zejście kila pod oś szyny. */
export const FILARY = { krok: 18916, od: 4560000, do: 5195000, kil: 860 };
/** Noga: rozstaw przy gruncie i pod kilem (wzdłuż obwodu), półwymiary przekroju dołem i górą [m]. */
export const NOGA = { rozstawDol: 1750, rozstawGora: 210, dol: [170, 235], gora: [74, 120] };
export const WYS_KILA = LICO - (TOR.bok + FILARY.kil);

export function filary(lad) {
  const out = [], q = {}, n = Math.round((FILARY.do - FILARY.od) / FILARY.krok);
  for (let k = 0; k <= n; k++) {
    const s = FILARY.od + k * FILARY.krok, p = lad.przekroj(s);
    lad.probka(p, TOR.z - DOL, q);
    // Stopy stoją głębiej niż dno i zbocze między nogami.
    out.push({ s, d: TOR.z - DOL, grunt: Math.min(q.grunt, q.h) - 90, lustro: q.woda > 0 ? q.lustro : -1e4 });
  }
  return out;
}
/** Środek nogi (znak −1 / +1) na ułamku wysokości t: odsunięcie po obwodzie. Łuk rozchyla się ku dołowi. */
export const odsuniecieNogi = (t) => NOGA.rozstawGora + (NOGA.rozstawDol - NOGA.rozstawGora) * (1 - t) * (1 - .55 * t);
export const wymiarNogi = (t, i) => NOGA.dol[i] + (NOGA.gora[i] - NOGA.dol[i]) * Math.pow(t, .7);
/** Ściągi między nogami: [ułamek wysokości, grubość m, szerokość względem nogi]. Obraz i zderzenia biorą te same. */
export const SCIAGI = [[.30, 120, .62], [.62, 96, .62], [.985, 150, 1.5]];
