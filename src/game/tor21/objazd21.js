// OBJAZD WYRZUTNI (czyste): statki kanału miasta A nie lecą przez jarzma, szyny i platformę toru szybkiego ruchu. Przed nimi szlak wznosi
// się ponad doki i odchodzi łukiem od planety, w otwartą przestrzeń; statki z przeciwka tą samą drogą schodzą do kanału. Bez przerwy
// w ringu nic się nie zmienia. Tak samo w mieście B, gdzie szyna wychodzi z dna kanału i zatacza nad nim łuk (przęsła 1001–1007): szlaki przechodzą nad jej
// obudową. Woła go `src/game/ringStocznia/ruchRingu21.js` dla każdego szlaku, który idzie kanałem, więc obraz i zderzenia mają te same miejsca.
//
// RAMPA PORTU (`orbita.tunelA`, km 13…38): szyna powrotu wychodzi tam z dna na płaszczyznę gry i schodzi z powrotem, a od ściany do ściany nie ma obok niej miejsca. Szlaki wznoszą
// się więc nad nią, między halą C a portem R01, i lecą wyżej niż platforma z okrętem i niżej niż sklepienia obu budowli.
import { PRZESLO_WYRZUTNI } from './trasa21.js';

/** [przęsła] i [m]: skąd szlak się wznosi, gdzie skręca, gdzie znika; o ile w górę i w bok (kosmos). Skręt kończy się pod kątem ok. 60°. */
export const OBJAZD_WYRZUTNI = Object.freeze({ wznosi: 146, skreca: 149.6, koniec: PRZESLO_WYRZUTNI - .6, wGore: 2600, wBok: 15000, polKanalu: 1700 });

/**
 * Nad rampą portu [m na ringu]: `od`…`do` — odcinek ze zmienioną wysokością, `wznosi` i `opada` — na jakiej drodze od jego końców. `gora` — o ile w górę szlak z danego boku (promy i
 * frachtowce lecą na trzech wysokościach), razem ok. 900 m nad płaszczyzną gry.
 */
export const OBJAZD_PORTU = Object.freeze({ od: 14500, do: 39500, opada: 8500, wznosi: 9000, gora: Object.freeze([[600, 2150], [800, 2000], [Infinity, 1750]]) });
/** Rampa toru w mieście B [przęsła]: szlak zaczyna się wznosić, jest nad obudową, zaczyna schodzić, wraca na swoją wysokość; `z` — wysokość nad szyną [m]. */
export const OBJAZD_RAMPY = Object.freeze({ od: 997.5, nad: 1001.6, koniec: 1006.6, doo: 1010.7, z: -310 });
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/**
 * Miejsce statku na szlaku `pas` [m od osi kanału] w drodze `s`: wy.bok, wy.gora — odsunięcie [m], wy.kurs — skręt dzioba [rad, dodatni ku
 * kosmosowi przy locie z rosnącą drogą]. `z` — zwykła wysokość szlaku [m] (nad rampą miasta B wszystkie lecą na tej samej). Zwraca false, gdy szlak już się skończył (wyrzutnia aż do przerwy).
 */
export function objazdWyrzutni21(o, s, pas, wy, z = -1110) {
  wy.bok = wy.gora = wy.kurs = 0;
  if (!o.przerwa || Math.abs(pas) > OBJAZD_WYRZUTNI.polKanalu) return true;
  if (o.tunelA) {
    const R = OBJAZD_PORTU, x = s - o.obwod * Math.round((s - R.od) / o.obwod);
    if (x > R.od && x < R.do) { let i = 0; while (Math.abs(pas) > R.gora[i][0]) i++; wy.gora = R.gora[i][1] * Math.min(gladko((x - R.od) / R.opada), gladko((R.do - x) / R.wznosi)); return true; }
  }
  const Q = OBJAZD_WYRZUTNI, K = o.krok, B = OBJAZD_RAMPY, r = (s - o.obwod * Math.round((s - 1004 * K) / o.obwod)) / K;
  if (r > B.od && r < B.doo) { wy.gora = (B.z - z) * gladko((r - B.od) / (B.nad - B.od)) * gladko((B.doo - r) / (B.doo - B.koniec)); return true; }
  const x = s - o.obwod * Math.round((s - Q.koniec * K) / o.obwod);
  if (x <= Q.wznosi * K || x > o.przerwa.od * K) return true;
  if (x > Q.koniec * K) return false;
  wy.gora = Q.wGore * gladko((x - Q.wznosi * K) / ((Q.skreca - Q.wznosi) * K));
  const dl = (Q.koniec - Q.skreca) * K, t = Math.max(0, (x - Q.skreca * K) / dl);
  wy.bok = Q.wBok * t * t; wy.kurs = Math.atan(2 * Q.wBok * t / dl);
  return true;
}
