// src/3d/neptunAtmosfera.js
//
// Neptun: model atmosfery z `src/data/neptunAtmosfera.js` (te same dane wypiekają mapy, scripts/planety/neptun.py) na
// wspólnym grafie lodowych olbrzymów. Wiatr na równiku wieje 400 m/s przeciwnie do obrotu, przy biegunie 250 m/s zgodnie.
import { NEPTUN_ATMOSFERA } from '../data/neptunAtmosfera.js';
import { AtmosferaLodowa, utworzLodowegoOlbrzyma } from './lodowyOlbrzym.js';

export const NEPTUN = utworzLodowegoOlbrzyma('neptun', NEPTUN_ATMOSFERA);

export class AtmosferaNeptuna extends AtmosferaLodowa {
  constructor(planet, dzien, chmury) { super(NEPTUN, planet, dzien, chmury); }
}
