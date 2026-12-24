// ŁĄCZNICE (czyste: bez three, DOM i okna): małe rozjazdy dolnego pasa. W trzech miejscach trasy druga szyna odchodzi od niego w prawo, ku
// planecie, wspina się do dworca i po drugiej stronie wraca. Przejeżdża nią część statków. Lustro: scripts/blender/tor21/koncepcje/trasa/lacznice.py.
//
// Łącznica idzie w tej samej drodze ringu co pas, tylko w innym miejscu przekroju: `s` [m] → bok i wysokość. Statek nie zmienia więc ani
// tempa, ani kolejności w sznurze i nadal nie ma stanu.
import { Y_DOLNY, Z_DOLNY, lagodnie } from './obwod21.js';

/** Przęsła, w których stoją dworce: przystań na Grzbiecie, dworzec towarowy przy pasie fabrycznym, przystań na Strunie przed drugą kotwicą. */
export const LACZNICE = Object.freeze([217, 452, 575]);
/** Długość ramienia i pół prostej przy dworcu [przęsła], odejście w bok i w górę [m], `nad` — tyle szyna łącznicy leży nad szyną pasa, z której odchodzi. */
export const LACZNICA = Object.freeze({ ramie: 22, prosto: 1.5, bok: -4300, gora: 1450, nad: 2.5 });
/** Przęseł łącznicy od środka dworca w jedną stronę. */
export const RAMIE_PRZESEL = 23;

/**
 * Droga łącznic na ringu o przęśle `K`. `gdzie()` — numer łącznicy w drodze R[0] albo −1; wynik: R[1] bok [m od osi toru, planeta −], R[2] wysokość nad osią
 * pasów, R[3] i R[4] ich zmiana na metr. Liczby przez tablicę, bo woła to gorąca pętla ruchu.
 */
export function utworzLacznice(K) {
  const L = LACZNICA, R = new Float64Array(5), dl = L.ramie * K, srodki = LACZNICE.map((n) => (n + .5) * K);
  function gdzie() {
    for (let i = 0; i < srodki.length; i++) {
      const d = R[0] - srodki[i], t = 1 - (Math.abs(d) - L.prosto * K) / dl; if (t <= 0) continue;
      const w = lagodnie(t), w1 = t >= 1 ? 0 : 30 * t * t * (1 - t) * (1 - t) / dl * (d > 0 ? -1 : 1);
      R[1] = Y_DOLNY + L.bok * w; R[2] = Z_DOLNY + L.nad + (L.gora - L.nad) * w; R[3] = L.bok * w1; R[4] = (L.gora - L.nad) * w1; return i;
    }
    R[1] = Y_DOLNY; R[2] = Z_DOLNY; R[3] = R[4] = 0; return -1;
  }
  return Object.freeze({ R, srodki, gdzie });
}
