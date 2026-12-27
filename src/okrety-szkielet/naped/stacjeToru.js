// STACJE KOLEI RINGU (moduł czysty rdzenia): przy Bramie miasta A, przy Koronie miasta B, a z siecią (`siec21.js`) także na lewym pokładzie miasta A: PORT i M1…M5. Stacja to dane,
// a kolejkę (`kolejkaToru.js`, na pokładzie `kolejkaPokladu.js`), dokowanie (`dokowanieToru.js`) i jazdę (`tor.js`) liczy ten sam kod.
//
// Wszystkie położenia są w drodze jazdy z tej stacji (`trasa21.js`): przy A to droga na ringu, przy B `S_POWROTU` + metry od Korony, więc „przed stacją”,
// „przed graczem” i „za nim” znaczy w obu to samo, choć przy B platformy jadą w drugą stronę. `zwrot` mówi tylko, w którą stronę ringu.
//
// `rodzaj`: 'rampa' — jedno miejsce na osi kanału, między jarzmami; 'poklad' — szyna wsiadania z boku kanału (`bok`), a miejsce (`slot`) ustala dopiero zamówienie.
import { POKLAD_LEWY } from '../../game/ringStocznia/lewa21.js';
import { S_POWROTU, naPowrocie } from '../../game/tor21/trasa21.js';
import { KOLEJKA_POKLADU, utworzKolejkePokladu } from './kolejkaPokladu.js';
import { KOLEJKA_TORU, utworzKolejke } from './kolejkaToru.js';
import { sufityRuchu } from './ruchOsi.js';

/** Stacja B [m od wierzchołka, dodatnie w stronę rampy]: czoło kolejki, wjazd platform spod dna, poczekalnia na zboczu szyny; strefa krótsza, bo dalej lata ruch miasta. `zbiorka` — tyle od osi, po stronie planety, objazd wznosi okręt spod szyny (`dokowanieToru.js: lot`): szyna opada tu w obie strony, więc prosto spod niej nie ma drogi w górę, a po stronie kosmosu przejście jest za wąskie. */
export const STACJA_B = Object.freeze({ czolo: 2900, wejscie: -16500, dziob: -1413, poczekalnia: -1800, jarzma: -2680, zbiorka: -1000, przed: 9000, za: 1300 });

/** Stacja na pokładzie: jak prowadzi okręt [m/s, m/s², °/s, °/s²], do jakiego boku i wysokości sięga kanał, z którego wolno wezwać platformę [m]. */
export const STACJA_POKLADU = Object.freeze({ ruch: Object.freeze({ vS: 420, aS: 175, vY: 420, aY: 170, vZ: 260, aZ: 130, obrot: 20, aObrot: 13 }) });
const SUFITY = sufityRuchu(STACJA_POKLADU.ruch);

/**
 * Stacja na pokładzie z wiersza `q` tabeli odcinków. `okno` — [od, do] drogi między ścianami sąsiednich budowli: cały kadłub musi się w nim mieścić, zanim okręt pójdzie w bok.
 * Na PORCIE kończy je znak stacji, dalej stoją doki.
 */
function stacjaPokladu(T, q, { pol, pod }) {
  const K = T.o.krok, s0 = q.nr * 1e8, okno = [q.od, q.stacja ? q.znak - 80 : q.komora[0] * K];
  return { id: q.id, nr: q.nr, rodzaj: 'poklad', nazwa: q.nazwa, zwrot: 1, slot: s0 + q.slot0, s0, bok: POKLAD_LEWY.szyna, okno, ruch: STACJA_POKLADU.ruch, suf: SUFITY, dane: q, od: q.od, do: q.front, zasieg: KOLEJKA_POKLADU.zasieg,
    naRing: (s) => s - s0, zRingu: (s) => s0 + s, kol: utworzKolejkePokladu(q, { s0, pol, pod, ziarno: q.nr }) };
}

/** Stacje trasy `T`. `pol`, `pod` — jak w `utworzKolejke`. */
export function utworzStacje(T, { pol, pod }) {
  const K = T.o.krok, A = { id: 'A', rodzaj: 'rampa', bok: 0, zwrot: 1, slot: T.sStart, brama: T.sA, jarzma: 157.05 * K, zbiorka: 0, przed: 12000, za: 1300, naRing: (s) => s, zRingu: (s) => s, kol: utworzKolejke(T, { pol, pod }) }, lista = [A];
  if (T.powrot) {
    const Q = STACJA_B, P = T.powrot, s0 = S_POWROTU, tor = { o: T.o, sStart: s0, sA: s0 + Q.czolo, krok: T.krok, szyna: (s, w) => T.poza(s, 0, 0, w) };
    lista.push({ id: 'B', rodzaj: 'rampa', bok: 0, zwrot: -1, slot: s0, brama: tor.sA, jarzma: s0 + Q.jarzma, zbiorka: Q.zbiorka, przed: Q.przed, za: Q.za, naRing: (s) => P.naRing(s - s0), zRingu: (s) => s0 + T.sKorony - s,
      kol: utworzKolejke(tor, { pol, pod, ziarno: 6, wjazd: { od: s0 + Q.wejscie, dziob: s0 + Q.dziob, poczekalnia: s0 + Q.poczekalnia } }) });
  }
  for (const q of lista) q.zasieg = KOLEJKA_TORU.zasieg;
  if (T.siec) for (const q of T.siec.lewa.odcinki) lista.push(stacjaPokladu(T, q, { pol, pod }));
  for (const q of lista) { q.r0 = q.rodzaj === 'rampa' ? q.naRing(q.slot) : q.od; q.r1 = q.rodzaj === 'rampa' ? q.r0 : q.do; q.odleglosc = .5; }      // odcinek ringu, od którego liczy się odległość
  return lista;
}

/** Różnica dróg na ringu krótszą stroną. */
export const poRingu = (d, obwod) => d - obwod * Math.round(d / obwod);
/** Jak daleko od stacji jest droga na ringu `s` [m] → `q.odleglosc`: przy rampie od miejsca postoju, na pokładzie od odcinka szyny (0, gdy okręt jest naprzeciw niego). Liczba zostaje w polu, więc krok nie tworzy śmieci. */
function zmierz(q, s, obwod) { const a = s - q.r0, b = s - q.r1, x = a - obwod * Math.round(a / obwod), y = b - obwod * Math.round(b / obwod); q.odleglosc = x >= 0 && y <= 0 ? 0 : Math.min(Math.abs(x), Math.abs(y)); }
/** Mierzy odległość do wszystkich stacji i zwraca najbliższą. */
export function najblizszaStacja(lista, s, obwod) { let naj = lista[0]; for (let i = 0; i < lista.length; i++) { const q = lista[i]; zmierz(q, s, obwod); if (q.odleglosc < naj.odleglosc) naj = q; } return naj; }
/**
 * Szyną przy stacji `q` jedzie coś spoza kolejki, więc kolejki tam nie ma. Przy B: gracz do miasta B albo pusta platforma, która dopiero chowa się pod dnem. Gdzie indziej: gracz na
 * torze, na który ta kolejka wjeżdża (`blokuje` odcinka) — stacja przy Bramie stoi z zamkniętą klapą, gdy on jedzie torem głównym pod miastem, w którąkolwiek stronę.
 */
export function zajetaSzyna(t, q = t.st) {
  if ((t.trzyma || t.pusta) && t.T.odcinek(t.trzyma ? t.s : t.pusta.s).lad) return false;
  if (!q) return false;
  if (q.id === 'B') return t.trzyma && !naPowrocie(t.s) && (t.st === q || !!t.T.siec) || !!t.pusta && t.T.sRingu(t.pusta.s) > t.T.sB;
  if (!t.T.siec || !t.trzyma || t.s === t.st?.slot) return false;
  const b = t.T.odcinek(t.s).blokuje; return !!b && b.includes(q.id);
}
/** Za ile sekund pusta platforma zwolni szynę (na oko: ok. 480 m/s w drodze pod dno). */
export const czasPustej = (t) => (t.pusta ? Math.max(1, (t.T.sPustych + 6500 - t.T.sRingu(t.pusta.s)) / 480) : 1);
