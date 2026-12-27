// FILARY TORU GŁÓWNEGO (czyste): kwiat Terra Novy pod szyną. Trzon jak łodyga wyrasta z gruntu albo z dna morza, przechodzi przez złotą obręcz
// i rozchyla się w płatki, które niosą tor po 3 km w obie strony. Stoją co dziesiąte przęsło, dookoła obwodu, poza rondem, łącznikami i miastami.
// Obraz stawia je w `src/3d/ringSzeroki/podpory.js`, rdzeń zatrzymuje na nich okręt (`ring/filaryLadu.js`).
import { DOL, LICO } from './wymiary.js';
import { doMiasta } from './miasta.js';

export const TOR = { bok: -14800, z: -75000 };
/** ile — filarów na pełny obwód, kil — zejście kila pod oś szyny [m]. */
export const FILARY = { ile: 2232, kil: 860 };
export const WYS_KILA = LICO - (TOR.bok + FILARY.kil);
/** Wysokość kwiatu nad obręczą [m]. */
export const KORONA = 3300;
/** Tu do głównego toru dochodzą inne szyny (zjazd z portu, rondo z łącznicami, powrót z pleców): filar stałby im na drodze [km]. */
const INNE_TORY = [[726, 768], [1859, 2160], [2573, 2616]];

/** Promień trzonu na ułamku wysokości t (0 grunt, 1 obręcz) i głębokość żłobień. */
export const promienTrzonu = (t) => 138 + 330 * Math.pow(1 - t, 3.4) + 34 * Math.exp(-(((t - 1) / .09) ** 2));
export const zlobienie = (t) => .055 + .30 * Math.pow(1 - t, 6);

/**
 * Płatki: cztery punkty krzywej Béziera [wzdłuż toru, w poprzek, wysokość względem kila] i półwymiary przekroju [w łuku, w poprzek] na początku i końcu.
 * Trzy pary niosą szynę coraz dalej, płatki boczne obejmują ją z obu stron.
 */
export const PLATKI = [];
for (const a of [-1, 1]) for (const b of [-1, 1]) for (const [x, w, y] of [[700, -1850, 165], [1850, -1380, 235], [3200, -900, 290]])
  PLATKI.push({ p: [[a * 45, b * 48, -KORONA], [a * (70 + x * .06), b * 95, w - 700], [a * x * .50, b * y, -300 - x * .10], [a * x, b * y, -14]], od: [96, 74], do: [40, 52], niesie: true });
for (const b of [-1, 1]) PLATKI.push({ p: [[0, b * 60, -KORONA], [0, b * 560, -2700], [0, b * 1700, -1350], [0, b * 1190, 95]], od: [98, 205], do: [15, 44], niesie: false });
export function punktPlatka(q, u, out) {
  const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u, p = q.p;
  for (let k = 0; k < 3; k++) out[k] = a * p[0][k] + b * p[1][k] + c * p[2][k] + d * p[3][k];
  return out;
}

/** Miejsca filarów na całym obwodzie: `s` [m], `d` od dolnej krawędzi, `grunt` pod stopą i `lustro` wody. Miejsce bez filaru to null. */
export function filary(lad) {
  const out = new Array(FILARY.ile).fill(null), q = {}, krok = lad.obwod / FILARY.ile, d = TOR.z - DOL;
  for (let k = 0; k < FILARY.ile; k++) {
    const s = k * krok, km = s / 1000;
    if (doMiasta(km, lad.obwod / 1000) < 1.5 || INNE_TORY.some(([a, b]) => km > a && km < b)) continue;
    lad.probka(lad.przekroj(s), d, q);
    out[k] = { s, d, grunt: Math.min(q.grunt, q.h) - 60, lustro: q.woda > 0 ? q.lustro : -1e4 };
  }
  return out;
}
/** Bryły kwiatu do zderzeń: [dół, góra względem kila, półwymiar wzdłuż toru, w poprzek]. */
export const BRYLY_KORONY = [[-KORONA, -2300, 260, 260], [-2300, -1150, 760, 330], [-1150, 0, 2300, 310], [-1900, 60, 120, 1330]];
