// Teren pod okrętem dla fizyki i kamery gry. Zwykła planeta to samo pole wysokości, Ziemia ma w nim gryz.
import { probka } from './pole.js';
import { probkaZiemi } from './ziemiaGryz.js';
import { DNO_GAZU } from './uklad.js';

// Olbrzym gazowy: „grunt” leży tak głęboko, że lądowanie, wrak, pociski i kamera nigdy go nie dosięgną.
function podGazem(out) {
  out.h = out.teren = -DNO_GAZU;
  out.piasek = out.susza = out.snieg = out.kra = 0;
  out.sucho = true;
  return out;
}

export const teren = (p, lon, lat, out, skala = 0) => p.gaz ? podGazem(out) : p.gryz ? probkaZiemi(p, lon, lat, out, skala) : probka(p, lon, lat, out, skala);
