// City builder — WJAZDY FABRYK: modele zakładów Terra Novy mają od ulicy płot z jednym wjazdem, więc podjazd musi trafić dokładnie w niego. Czysty JS.
import { GLEBOKIE_PRZEMYSLU_TN } from './katalogBudowy.js';

/** Przejazd przez chodnik [m]: ciężarówka z kontenerem (10,2 × 2,75 m) skręca z jezdni pasem 8 m, a między słupkami płotu zostaje z boku zapas. */
export const PODJAZD_ZAKLADU = Object.freeze({ szer: 8, zapas: 0.5 });
/** Ciężarówka staje na drodze przed bramą, gdy plac za płotem jest krótszy niż `plac` [m]; tyle metrów krawężnika od środka bramy w obie strony zostaje wolne. */
export const POSTOJ_CIEZAROWKI = Object.freeze({ plac: 10.5, zasieg: 14 });
/**
 * Model → [środek wjazdu od środka frontu wzdłuż osi x modelu, szerokość przerwy w płocie, wolny plac za płotem w pasie 4 m na wprost wjazdu] w metrach.
 * Zmierzone na bryłach; nowy model fabryki musi mieć tu wpis (`tests/cityBuilderDrogiOsiedli.test.mjs`).
 */
export const WJAZDY_FABRYK = Object.freeze({
  'tn-fk-156x156-w-z1': [-57.3, 10, 13.1], 'tn-fk-156x156-w-z2': [57.3, 10, 12.7], 'tn-fk-156x156-w-z3': [-57.3, 10, 12.4],
  'tn-fh-104x104-n-z1': [-33.8, 9, 17.7], 'tn-fh-104x104-n-z2': [33.8, 9, 18.2], 'tn-fh-104x104-n-z3': [-33.8, 9, 42.7],
  'tn-fz-78x54-d-z1': [15, 6, 9.2], 'tn-fz-78x54-d-z2': [-21.3, 6, 6.3], 'tn-fz-78x54-d-z3': [15, 6, 9.2],
  'tn-fz-52x54-d-z1': [4.4, 6, 7.4], 'tn-fw-52x54-d-z1': [-7.8, 6.5, 7.8], 'tn-fw-52x54-d-z2': [7.9, 6.5, 7.4], 'tn-fo-52x54-d-z1': [-8.4, 7, 5.4], 'tn-fo-52x54-d-z2': [8.8, 7, 5.6]
});
/**
 * Wjazd budynku `b` albo null, gdy to nie fabryka z płotem: { x — od środka frontu [m], u — to samo jako część połowy frontu, szer — podjazd między słupkami,
 * szerU — przy krawężniku, glab — wolny plac za płotem }.
 */
export function wjazdFabryki(b) {
  const w = WJAZDY_FABRYK[GLEBOKIE_PRZEMYSLU_TN[b.klocek]?.modele[b.wariant]], P = PODJAZD_ZAKLADU;
  return w ? { x: w[0], u: (2 * w[0]) / b.dl, szer: Math.min(P.szer, w[1] - P.zapas), szerU: P.szer, glab: w[2] } : null;
}
