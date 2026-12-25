// KLEJ POLA ŚWIATŁA RINGU (lampy bram, neony, okna i miasto na kadłubach okrętów): plik wypieku na kartę i miejsce oka co klatkę.
// Obraz i odczyt: `src/3d/ringStocznia/poleSwiatla21.js`, wypiek: `scripts/ring21-pole-swiatla.mjs`. Woła go moduł stoczni.
import { POLE_RINGU, ustawPlanPola, ustawPoleRingu, wczytajPoleRingu } from '../../3d/ringStocznia/poleSwiatla21.js';
import { rozwiniecie21 } from '../../game/ringStocznia/dzielnice21.js';

let ring = null;
/** Przy starcie stoczni, pod kurtyną. `mapa` — plan miasta (kanał B: światło ulic i okien). Błąd zostawia okrętom dawne lampy kanału. */
export async function startPolaRingu(ctx, uklad, mapa) {
  const o = uklad?.droga?.orbita;
  if (!o) return;
  try { await wczytajPoleRingu(); } catch (e) { ctx.zglos?.('światło ringu na okrętach: ' + e.message); return; }
  ustawPlanPola(mapa);
  ring = { o, u: rozwiniecie21(o), c: uklad.srodekRingu };
}
const PROMIEN_STANOWISKA = 2600;      // [m] tyle wokół okrętu w uchwytach świecą mocniejsze reflektory; sąsiednie stanowisko leży 6220 m dalej
/** Co klatkę, przed rysunkiem. `kamera` — kamera tego renderu, null — ring schowany. `dok` — ile mocniej świeci stanowisko z okrętem w uchwytach,
 *  `x, y, z` — miejsce tego okrętu w scenie: reszta ringu świeci jak zwykle. */
export function klatkaPolaRingu(kamera, dok = 1, x = 0, y = 0, z = 0) {
  if (!ring) return;
  if (!kamera) { ustawPoleRingu(); return; }
  const e = kamera.matrixWorld.elements;
  POLE_RINGU.dok.value = dok; POLE_RINGU.dokGdzie.value.set(x - e[12], y - e[13], z - e[14], PROMIEN_STANOWISKA);
  ustawPoleRingu(e[12] - ring.c.x, e[13] - ring.c.y, e[14], ring.o, ring.u);
}
