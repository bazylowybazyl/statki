// OSIE ULIC MIASTA WOJSKOWEGO W TABELI (czyste): grunt pod miastem maluje karta, a osie są gładkimi krzywymi, więc idą do bufora jako próbki. Metry od środka miasta.
import { OSIE } from './miastoWojsko.js';

/** Próbki co 2^LOG jednostek siatki lądu. `W_POPRZEK`: aleja, towarowa, cywilna, skraj lewy i prawy (x dla danego d). `WZDLUZ`: doki górne i dolne, ulica górna i dolna (z dla danego x). */
export const LOG_OSI = 8, POL_X = 74000, SZER = 150000;
const P = ['aleja', 'towar', 'ludzie', 'skrajL', 'skrajP'], L = ['dokiG', 'dokiD', 'ulicaG', 'ulicaD'];
/** `s0` — środek miasta [m od R01]. → { t: Float32Array, nD, i0, nX, odX } */
export function tabelaOsi(jednostka, s0) {
  const krok = 2 ** LOG_OSI, nD = Math.ceil(SZER / jednostka / krok) + 2, i0 = Math.floor((s0 - POL_X) / jednostka / krok) * krok, nX = Math.ceil(2 * POL_X / jednostka / krok) + 2, t = new Float32Array(5 * nD + 4 * nX);
  for (let i = 0; i < nD; i++) P.forEach((n, k) => { t[5 * i + k] = OSIE[n](i * krok * jednostka - SZER); }); for (let i = 0; i < nX; i++) L.forEach((n, k) => { t[5 * nD + 4 * i + k] = OSIE[n]((i0 + i * krok) * jednostka - s0); }); return { t, nD, i0, nX, odX: 5 * nD };
}
