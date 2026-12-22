// Gra i demo korzystają ze wspólnej interpretacji pomiarów MOLA.
export { R_MARSA, POZIOM_MORZA, siatkaMarsa, dopasujPole, lonSiatki } from '../../src/game/planeta21/marsDane.js';

/** Miejsca pokazu: długość wschodnia i szerokość w stopniach. */
export const MIEJSCA = Object.freeze([
  { id: 'glob', nazwa: 'Cały Mars', lon: -62, lat: 6, wys: null, kurs: 0 },
  { id: 'olympus', nazwa: 'Olympus Mons', lon: -133.8, lat: 18.65, wys: 900000, kurs: 0 },
  { id: 'valles', nazwa: 'Valles Marineris', lon: -62, lat: -11, wys: 700000, kurs: 0 },
  { id: 'brzeg', nazwa: 'Brzeg oceanu', lon: -18, lat: 14, wys: 500000, kurs: 0 },
  { id: 'hellas', nazwa: 'Morze Hellas', lon: 70.5, lat: -42.4, wys: 1100000, kurs: 0 },
  { id: 'biegun', nazwa: 'Biegun północny', lon: -40, lat: 84, wys: 900000, kurs: 0 }
]);
