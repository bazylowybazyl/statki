// Oko kamery nad miastem ringu 21 — dane dla odwrotności `ramaMiasta21` liczonej na karcie
// (`src/3d/ringStocznia/miejscePlanu.js`): położenie względem oka → miejsce w planie (moduł czysty: bez three i DOM).
import { PLAN_TN as P } from './dzielnice21.js';

export const POL_OKA21 = 12;
/**
 * Raz na klatkę, w double. `x, y, z` — oko względem środka ringu [m], `o` — orbita, `u` — `rozwiniecie21(o)`.
 * `out` (tablica na `POL_OKA21` liczb):
 *   0–3   kierunek od osi ringu do oka (cosinus, sinus), odległość oka od osi, promień osi kanału
 *   4–7   wysokość oka nad promieniem osi, z, miejsce w planie s (0…L), skala okresu
 *   8–11  odległość wzdłuż ringu od środka najbliższego zespołu tarasu, numer zespołu, długość zespołu, ich liczba (minus wyłącza zgięcie i cień dachu)
 */
export function okoWPlanie21(x, y, z, o, u, out) {
  const R = Math.sqrt(x * x + y * y), luk = (o.kat - Math.atan2(y, x)) * o.r;
  const s = luk - o.obwod * Math.floor(luk / o.obwod), okres = P.L * u.skala, nr = Math.round(s / u.zespol);
  out[0] = x / R; out[1] = y / R; out[2] = R; out[3] = o.r;
  out[4] = R - o.r; out[5] = z; out[6] = (s - okres * Math.floor(s / okres)) / u.skala; out[7] = u.skala;
  out[8] = s - nr * u.zespol; out[9] = nr; out[10] = u.zespol; out[11] = u.plaski ? -u.zespoly : u.zespoly;
  return out;
}
