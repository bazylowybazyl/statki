// TOR SZYBKIEGO RUCHU: stałe obrazu wspólne dla rozstawienia (`miejscaSieci21.js`), listy egzemplarzy (`src/3d/tor21/rozklad21.js`, `siecToru21.js`) i materiałów. Osobny plik bez importów, bo te moduły czytają się nawzajem.

/** Sposób ustawienia: prosto, wygięte po osi rampy, podpora rozciągana w pionie, a od `wiraz` w górę numer miejsca na obwodzie (`luk21.js`).
 * Ułamek przy „prosto” to siła wygaszenia wsporników. */
export const TRYB = Object.freeze({ prosto: 0, rampa: 1, podpora: 2, wiraz: 3 });
/** Powierzchnia, a obok niej światło: + 8 · własne (0 — Słońce, 1… — zestaw linii tunelu) + 128 · poprzedniego przęsła + 2048 · następnego. */
/** `bok` platformy gracza, gdy wraca pasem głównym z miasta B: palce działają, a materiał odwraca jej osie (światła tunelu, odbicia). */
export const POD_PRAD = -.5;
export const RODZAJ = Object.freeze({ zwykly: 0, fabryka: 1, statek: 2, szyny: 3, wstega: 4, platforma: 5, rampa: 6, czolo: 7 });
/**
 * Czym oświetlona jest rzecz w mieście A, + 32768 · numer: 0 jak na reszcie toru, 1 wnętrze z łuną lamp wypieczoną w siatce, 2 otwarty pokład, 3 przejazd przez lico portalu
 * (przed nim pokład, za nim zestaw świateł rury; drogę lica niesie `warstwaCienia`).
 */
export const BITY_OSWIETLENIA = 32768, OSWIETLENIE = Object.freeze({ zwykle: 0, wnetrze: 1, poklad: 2, portal: 3, krok: BITY_OSWIETLENIA });
/** Przesunięcie `dz` miejsca w buforze gięcia, które znaczy „wysokość świateł ze świata, nie z części”. */
export const WYSOKOSC_SWIATA = 1e6;
export const PROGI_TORU = Object.freeze({ pelny: 11500, sredni: 70000, szyny: 26000, pas: .05, statek: 4600, statekSredni: 15000, statekKoniec: 95000, szklo: 21000, para: 16000, czoloPelne: 26000, czoloSrednie: 300000, czoloKoniec: 4000000, paraCzola: 45000 });
