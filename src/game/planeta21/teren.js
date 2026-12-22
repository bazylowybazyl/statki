// Teren pod okrętem dla fizyki i kamery gry. Zwykła planeta to samo pole wysokości, Ziemia ma w nim gryz.
import { probka } from './pole.js';
import { probkaZiemi } from './ziemiaGryz.js';

export const teren = (p, lon, lat, out, skala = 0) => p.gryz ? probkaZiemi(p, lon, lat, out, skala) : probka(p, lon, lat, out, skala);
