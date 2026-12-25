// ŚWIATŁO TYLKO ZE ŹRÓDEŁ — jeden uniform przełącznika F2 „Światło tylko ze źródeł” (wpis: `src/gra/swiatlo/przelaczniki.js`) dla
// ringu i okrętów: 1 — nowe światło, 0 — dawne. Obie gałęzie są w shaderach, więc zmiana nie buduje żadnego potoku.
// Czeka na decyzję użytkownika: po niej „nowe” zostaje stałą, a dawne gałęzie i ten plik znikają.
import { mix, renderGroup, uniform } from 'three/tsl';

export const ZRODLA = Object.freeze({ nowe: uniform(1).setName('swiatloZrodelNowe').setGroup(renderGroup) });
export const ustawSwiatloZrodel = (v) => { ZRODLA.nowe.value = v === 'dawne' || v === false || v === 0 ? 0 : 1; };
/** Węzeł TSL: `dawne` przy starym świetle, `nowe` przy nowym. */
export const zeZrodel = (dawne, nowe) => mix(dawne, nowe, ZRODLA.nowe);
/** Mnożnik dawnej stałej jasności: 1 przy starym świetle, `zostaje` przy nowym. Dla stałych, które mają źródło (odbicie od oświetlonych placów i wody,
 *  łuna lamp), ale były za mocne, bo dobrane bez cieni. */
export const zostawZrodla = (zostaje) => mix(1, zostaje, ZRODLA.nowe);
