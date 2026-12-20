// NOWA GRA (krok 5) — STRONY OKRĘTÓW W RDZENIU (moduł czysty: bez three, DOM i okna).
//
// Każdy okręt sceny ma pole `strona` (napis z `STRONY`): gracz i Terra Nova (TN) kontra piraci; neutralny nikogo nie bije
// i nikt go nie wybiera na cel (gracz strzela, w co chce — jego ogień nie pyta o stronę). Migawka niesie indeks strony
// (`indeksStrony`), interfejs strony (znaczniki IFF, karta celu, radar) bierze ją z lustra.
// Kukły resetu i okręty dodane bez strony dostają stronę modelu (`STRONA_MODELU`): Bellator i Iron Skull to cele
// ćwiczebne — piraci, frachtowiec — neutralny, Atlas, Custos i Hasta — TN. Panel flot jawnie wybiera stronę dla
// każdego modelu (`dodajOkret(…, { strona: 'tn' })`).

export const STRONY = Object.freeze(['neutralny', 'gracz', 'tn', 'piraci']);
const INDEKS = new Map(STRONY.map((s, i) => [s, i]));
export const indeksStrony = (s) => INDEKS.get(s) ?? 0;
export const stronaZIndeksu = (i) => STRONY[i | 0] || 'neutralny';
/** Strona okrętu bez jawnej (kukły, okręty dodane w biegu). */
export const STRONA_MODELU = Object.freeze({ bellator: 'piraci', 'iron-skull': 'piraci', frachtowiec: 'neutralny', atlas: 'tn', hasta: 'tn', custos: 'tn' });
export const stronaModelu = (klucz) => STRONA_MODELU[klucz] || 'neutralny';
export const poprawnaStrona = (s) => (INDEKS.has(s) ? s : null);

const sojusz = (s) => s === 'gracz' || s === 'tn';
/** Czy strony a i b są wrogie (gracz / TN ↔ piraci). */
export function wrogie(a, b) {
  return (sojusz(a) && b === 'piraci') || (a === 'piraci' && sojusz(b));
}
