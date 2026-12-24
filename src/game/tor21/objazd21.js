// OBJAZD WYRZUTNI (czyste): statki kanału miasta A nie lecą przez jarzma, szyny i platformę toru szybkiego ruchu. Przed nimi szlak wznosi
// się ponad doki i odchodzi łukiem od planety, w otwartą przestrzeń; statki z przeciwka tą samą drogą schodzą do kanału. Bez przerwy
// w ringu nic się nie zmienia. Woła go `src/3d/ringStocznia/tabor21.js` dla każdego szlaku, który idzie kanałem.
import { PRZESLO_WYRZUTNI } from './trasa21.js';

/** [przęsła] i [m]: skąd szlak się wznosi, gdzie skręca, gdzie znika; o ile w górę i w bok (kosmos). Skręt kończy się pod kątem ok. 60°. */
export const OBJAZD_WYRZUTNI = Object.freeze({ wznosi: 146, skreca: 149.6, koniec: PRZESLO_WYRZUTNI - .6, wGore: 2600, wBok: 15000, polKanalu: 1700 });

const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/**
 * Miejsce statku na szlaku `pas` [m od osi kanału] w drodze `s`: wy.bok, wy.gora — odsunięcie [m], wy.kurs — skręt dzioba [rad, dodatni ku
 * kosmosowi przy locie z rosnącą drogą]. Zwraca false, gdy szlak już się skończył (wyrzutnia aż do przerwy).
 */
export function objazdWyrzutni21(o, s, pas, wy) {
  wy.bok = wy.gora = wy.kurs = 0;
  if (!o.przerwa || Math.abs(pas) > OBJAZD_WYRZUTNI.polKanalu) return true;
  const Q = OBJAZD_WYRZUTNI, K = o.krok, x = s - o.obwod * Math.round((s - Q.koniec * K) / o.obwod);
  if (x <= Q.wznosi * K || x > o.przerwa.od * K) return true;
  if (x > Q.koniec * K) return false;
  wy.gora = Q.wGore * gladko((x - Q.wznosi * K) / ((Q.skreca - Q.wznosi) * K));
  const dl = (Q.koniec - Q.skreca) * K, t = Math.max(0, (x - Q.skreca * K) / dl);
  wy.bok = Q.wBok * t * t; wy.kurs = Math.atan(2 * Q.wBok * t / dl);
  return true;
}
