/** Przełącznik F2: silniki Aquili i Olimpu. Czeka na ocenę użytkownika w grze; potem zostaje wybrana wersja, a wpis znika. */
export const PRZELACZNIK_SILNIKOW = {
  id: 'noweSilniki', nazwa: 'Silniki Aquili i Olimpu', krotko: 'silniki', tryb: 'naZywo', domyslna: 'nowe',
  opis: 'Nowe: silniki z widocznym wnętrzem, które hamują własnymi częściami (Aquila — gondole, Olimp — trzy wbudowane w kadłub). Dawne: beczki i szczeliny z wyskakującymi klapami. Działa od razu, na każdym takim okręcie.',
  opcje: [{ wartosc: 'nowe', etykieta: 'Nowe silniki', krotko: 'nowe' }, { wartosc: 'dawne', etykieta: 'Dawne', krotko: 'dawne' }]
};
