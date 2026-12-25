// src/ui/radar3d/napisy.js
//
// Napisy kontaktów radaru 3D (czyste): nazwa, odległość w PRZESTRZENI (z różnicą wysokości) i o ile wyżej albo niżej.
// Napis powstaje tylko po zmianie zaokrąglonych wartości — bez nowych napisów w klatce, gdy nic się nie zmieniło.

import { formatRadarDistance } from '../radar/radarConfig.js';

/** Nazwa śladu: rozpoznany — nazwa (albo klasa), nierozpoznany — numer śladu „T07” albo „Kontakt”. */
export function nazwaSladu(slad) {
  if (slad.classified) return slad.name || slad.cls || 'Kontakt';
  if (slad.no > 0) return NUMERY[slad.no] || (NUMERY[slad.no] = `T${slad.no < 10 ? '0' : ''}${slad.no}`);
  return 'Kontakt';
}
const NUMERY = [];

/** Krok zaokrąglenia różnicy wysokości w napisie [j.]: co metr przy małych różnicach, grubiej przy dużych. */
function krokDz(dz) {
  const a = Math.abs(dz);
  return a < 100 ? 1 : a < 10000 ? 10 : 100;
}

/** Różnica wysokości: „390 m wyżej”, „1240 m niżej”, „12,3 km wyżej”; na tej samej wysokości — nic. */
export function napisDz(dz) {
  const k = krokDz(dz);
  const v = Math.round(dz / k) * k;
  if (v === 0) return '';
  const a = Math.abs(v);
  return `${a < 10000 ? `${a} m` : `${(a / 1000).toFixed(1).replace('.', ',')} km`} ${v > 0 ? 'wyżej' : 'niżej'}`;
}

/** Rekord napisu jednego kontaktu (trwały — jeden na miejsce, w którym napis się rysuje). */
export function utworzOpis() {
  return { slad: null, nazwa: '', liczby: '', _dist: '', _q: NaN, _k: 0 };
}

/** Napis kontaktu względem własnego okrętu: o.nazwa i o.liczby („12,4 km, 340 m wyżej”). Odległość w przestrzeni. */
export function opisSladu(o, slad, okret) {
  const dx = slad.sx - okret.x, dy = slad.sy - okret.y, dz = slad.sz - okret.z;
  const dist = formatRadarDistance(Math.sqrt(dx * dx + dy * dy + dz * dz));
  const k = krokDz(dz);
  const q = Math.round(dz / k);
  const nazwa = nazwaSladu(slad);
  if (o.slad === slad && o.nazwa === nazwa && o._dist === dist && o._q === q && o._k === k) return o;
  o.slad = slad;
  o.nazwa = nazwa;
  o._dist = dist;
  o._q = q;
  o._k = k;
  const wys = napisDz(dz);
  o.liczby = wys ? `${dist}, ${wys}` : dist;
  return o;
}
