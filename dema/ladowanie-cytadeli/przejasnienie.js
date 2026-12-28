// PRZEJAŚNIENIE NAD MIASTEM — czysty rachunek (bez three). Chmury zasłaniałyby plac budowy dopiero, gdy oko jest nad ich
// podstawą, więc rozsuwają się w kole wokół miasta, które obejmuje też drogę wzroku do placu. Dalej zostaje pogoda planety,
// po horyzont. Koło nie zależy od kierunku patrzenia, dlatego obrót kamery nie topi ani nie tworzy chmur.
import { smooth } from '../planeta-seamless/pole.js';

/** Wysokość oka [m n.p.m.]: od pierwszej liczby koło rośnie, przy drugiej (podstawa chmur) jest pełne. */
export const POD_CHMURAMI = [700, 1230];
/** Zapas za okiem i placem budowy [km] oraz szerokość brzegu: ułamek promienia i stała część [km]. */
const ZAPAS = 1.6, BRZEG = [0.3, 2.5];

/**
 * `oko`, `cel` — położenie oka i punktu patrzenia w metrach miasta (x wschód, y północ), `npm` — wysokość oka [m n.p.m.].
 * Wynik `out` w km: x — do tego promienia nie ma chmur, y — od tego wraca pogoda planety. Zera wyłączają przejaśnienie.
 */
export function przejasnienie(oko, cel, npm, out) {
  const w = smooth(POD_CHMURAMI[0], POD_CHMURAMI[1], npm);
  const daleko = Math.sqrt(Math.max(oko.x * oko.x + oko.y * oko.y, cel.x * cel.x + cel.y * cel.y)) / 1000;
  out.x = w * (daleko + ZAPAS);
  out.y = w * ((daleko + ZAPAS) * (1 + BRZEG[0]) + BRZEG[1]);
  return out;
}
