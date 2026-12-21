// src/ui/radar3d/napisy.js
//
// Napisy kontaktów radaru 3D, wspólne dla wariantów (czyste): nazwa, odległość w PRZESTRZENI (z różnicą wysokości) i Δz.
// Napis powstaje tylko po zmianie zaokrąglonych wartości — bez nowych napisów w klatce, gdy nic się nie zmieniło.

import { formatRadarDistance } from '../radar/radarConfig.js';

/** Nazwa śladu: rozpoznany — nazwa (albo klasa), nierozpoznany — numer śladu „T07” albo „KONTAKT”. */
export function nazwaSladu(slad) {
  if (slad.classified) return slad.name || slad.cls || 'KONTAKT';
  if (slad.no > 0) return NUMERY[slad.no] || (NUMERY[slad.no] = `T${slad.no < 10 ? '0' : ''}${slad.no}`);
  return 'KONTAKT';
}
const NUMERY = [];

/** Krok zaokrąglenia Δz w napisie [j.]: co metr przy małych różnicach, grubiej przy dużych. */
function krokDz(dz) {
  const a = Math.abs(dz);
  return a < 100 ? 1 : a < 10000 ? 10 : 100;
}

/** Różnica wysokości jak w podpisie celu w świecie: „Δz +390”, „Δz −1240”, „Δz +12,3 km”, „Δz 0”. */
export function napisDz(dz) {
  const k = krokDz(dz);
  const v = Math.round(dz / k) * k;
  if (v === 0) return 'Δz 0';
  const a = Math.abs(v);
  return `Δz ${v > 0 ? '+' : '−'}${a < 10000 ? a : `${(a / 1000).toFixed(1).replace('.', ',')} km`}`;
}

/** Rekord napisu jednego kontaktu (trwały — jeden na miejsce, w którym napis się rysuje). */
export function utworzOpis() {
  return { slad: null, nazwa: '', dist: '', dz: '', tekst: '', liczby: '', _q: NaN, _k: 0 };
}

/**
 * Napis kontaktu względem własnego okrętu: o.nazwa, o.dist („12,4 km”), o.dz („Δz +340”), o.liczby
 * („12,4 km · Δz +340”), o.tekst („NAZWA · 12,4 km · Δz +340”). Odległość w przestrzeni.
 */
export function opisSladu(o, slad, okret) {
  const dx = slad.sx - okret.x, dy = slad.sy - okret.y, dz = slad.sz - okret.z;
  const dist = formatRadarDistance(Math.sqrt(dx * dx + dy * dy + dz * dz));
  const k = krokDz(dz);
  const q = Math.round(dz / k);
  const nazwa = nazwaSladu(slad);
  if (o.slad === slad && o.nazwa === nazwa && o.dist === dist && o._q === q && o._k === k) return o;
  o.slad = slad;
  o.nazwa = nazwa;
  o.dist = dist;
  o._q = q;
  o._k = k;
  o.dz = napisDz(dz);
  o.liczby = `${dist} · ${o.dz}`;
  o.tekst = `${nazwa} · ${o.liczby}`;
  return o;
}
