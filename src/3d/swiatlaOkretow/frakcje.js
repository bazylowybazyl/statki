// ============================================================
// CHARAKTER ŚWIATEŁ WEDŁUG FRAKCJI (moduł czysty). O frakcji decyduje model okrętu, nie strona konfliktu: lampy ma kadłub.
//
// barwa liniowa (największa składowa 1), zaplon [s] — stała rozpalania, wiazka — szerokość wiązki reflektorów, moc — całość,
// rozrzut — o tyle różnią się moce lamp, krzywo [°] — tak krzywo wiszą małe lampy (reflektory główne zawsze patrzą w osi dziobu),
// przygasa — ile razy lampa przygaśnie, zanim się rozpali, kopula — barwa podświetlenia kadłuba, poklad — moc lamp pokładowych (ciemniejsza
// blacha potrzebuje więcej, żeby bryła była tak samo czytelna).
// ============================================================
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';

const F = (o) => Object.freeze({ wiazka: 1, moc: 1, poklad: 1, rozrzut: 0, krzywo: 0, przygasa: 0, ...o });
export const FRAKCJE = Object.freeze({
  tn: F({ barwa: Object.freeze([1, 0.96, 0.9]), kopula: Object.freeze([1, 0.95, 0.87]), zaplon: 0.5 }),
  zlomiarze: F({ barwa: Object.freeze([1, 0.8, 0.53]), kopula: Object.freeze([1, 0.62, 0.28]), zaplon: 0.85, rozrzut: 0.1, poklad: 1.5 }),
  mars: F({ barwa: Object.freeze([1, 0.74, 0.45]), kopula: Object.freeze([1, 0.7, 0.4]), zaplon: 1.4, wiazka: 1.1, poklad: 1.5 }),
  piraci: F({ barwa: Object.freeze([1, 0.86, 0.62]), kopula: Object.freeze([1, 0.8, 0.5]), zaplon: 0.8, rozrzut: 0.15, krzywo: 2.5, przygasa: 2, poklad: 1.6 }),
  cywile: F({ barwa: Object.freeze([1, 0.88, 0.7]), kopula: Object.freeze([1, 0.86, 0.66]), zaplon: 0.7, moc: 0.7, poklad: 1.4 })
});
const CYWILE = new Set(['frachtowiec', 'jacht-tn', 'proba-szkla']), PIRACI = new Set(['iron-skull']);
/** Frakcja świateł modelu. */
export function frakcjaModelu(klucz) {
  const model = MODELE_SZKIELETU[klucz];
  if (model?.zlomiarze) return FRAKCJE.zlomiarze;
  return model?.mars ? FRAKCJE.mars : PIRACI.has(klucz) ? FRAKCJE.piraci : CYWILE.has(klucz) ? FRAKCJE.cywile : FRAKCJE.tn;
}
/** Barwa żarnika, z której lampa się rozpala i do której stygnie. */
export const BARWA_ZARU = Object.freeze([1, 0.55, 0.22]);
