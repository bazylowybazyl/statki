// STACJE KOLEI RINGU (moduł czysty rdzenia): przy Bramie miasta A i przy Koronie miasta B. Stacja to dane, a kolejkę (`kolejkaToru.js`), dokowanie
// (`dokowanieToru.js`) i jazdę (`tor.js`) liczy ten sam kod.
//
// Wszystkie położenia są w drodze jazdy z tej stacji (`trasa21.js`): przy A to droga na ringu, przy B `S_POWROTU` + metry od Korony, więc „przed stacją”,
// „przed graczem” i „za nim” znaczy w obu to samo, choć przy B platformy jadą w drugą stronę. `zwrot` mówi tylko, w którą stronę ringu.
import { S_POWROTU, naPowrocie } from '../../game/tor21/trasa21.js';
import { utworzKolejke } from './kolejkaToru.js';

/** Stacja B [m od wierzchołka, dodatnie w stronę rampy]: czoło kolejki, wjazd platform spod dna, poczekalnia na zboczu szyny; strefa krótsza, bo dalej lata ruch miasta. `zbiorka` — tyle od osi, po stronie planety, objazd wznosi okręt spod szyny (`dokowanieToru.js: lot`): szyna opada tu w obie strony, więc prosto spod niej nie ma drogi w górę, a po stronie kosmosu przejście jest za wąskie. */
export const STACJA_B = Object.freeze({ czolo: 2900, wejscie: -16500, dziob: -1413, poczekalnia: -1800, jarzma: -2680, zbiorka: -1000, przed: 9000, za: 1300 });

/** Stacje trasy `T`. `pol`, `pod` — jak w `utworzKolejke`. */
export function utworzStacje(T, { pol, pod }) {
  const K = T.o.krok, A = { id: 'A', zwrot: 1, slot: T.sStart, brama: T.sA, jarzma: 157.05 * K, zbiorka: 0, przed: 12000, za: 1300, naRing: (s) => s, zRingu: (s) => s, kol: utworzKolejke(T, { pol, pod }) }, lista = [A];
  if (T.powrot) {
    const Q = STACJA_B, P = T.powrot, s0 = S_POWROTU, tor = { o: T.o, sStart: s0, sA: s0 + Q.czolo, krok: T.krok, szyna: (s, w) => T.poza(s, 0, 0, w) };
    lista.push({ id: 'B', zwrot: -1, slot: s0, brama: tor.sA, jarzma: s0 + Q.jarzma, zbiorka: Q.zbiorka, przed: Q.przed, za: Q.za, naRing: (s) => P.naRing(s - s0), zRingu: (s) => s0 + T.sKorony - s,
      kol: utworzKolejke(tor, { pol, pod, ziarno: 6, wjazd: { od: s0 + Q.wejscie, dziob: s0 + Q.dziob, poczekalnia: s0 + Q.poczekalnia } }) });
  }
  return lista;
}

/** Stacja, przy której jest droga na ringu `s`: bliższa z dwóch. */
export function najblizszaStacja(lista, s) { let naj = lista[0]; for (let i = 1; i < lista.length; i++) if (Math.abs(lista[i].naRing(lista[i].slot) - s) < Math.abs(naj.naRing(naj.slot) - s)) naj = lista[i]; return naj; }
/** Szyną przy stacji B jedzie coś spoza kolejki: gracz do miasta B albo pusta platforma, która dopiero chowa się pod dnem. */
export const zajetaSzyna = (t) => t.st?.id === 'B' && (t.trzyma && !naPowrocie(t.s) || !!t.pusta && t.T.sRingu(t.pusta.s) > t.T.sB);
/** Za ile sekund pusta platforma zwolni szynę (na oko: ok. 480 m/s w drodze pod dno). */
export const czasPustej = (t) => (t.pusta ? Math.max(1, (t.T.sPustych + 6500 - t.T.sRingu(t.pusta.s)) / 480) : 1);
