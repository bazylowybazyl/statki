// SZKŁO — przełączniki w grze (F2), czyste dane. Reguła `szklo`. TYMCZASOWE: „Szkło” czeka na wybór wyglądu przez
// użytkownika (potem wybrane wartości stają się stałymi `NASTAWY_SZKLA`), „Próba szkła” znika, gdy do gry wejdzie jacht.
export const PRZELACZNIK_SZKLA = Object.freeze({
  id: 'szklo', nazwa: 'Szkło', krotko: 'szkło', tryb: 'naZywo', domyslna: 'czyste',
  opis: 'Wygląd przezroczystych szyb okrętów i oranżerii ringu: czyste, przydymione albo z mocniejszym odbiciem.',
  opcje: [
    { wartosc: 'czyste', etykieta: 'czyste' }, { wartosc: 'przydymione', etykieta: 'przydymione' },
    { wartosc: 'lustrzane', etykieta: 'mocne odbicia' }
  ]
});

export const PRZELACZNIK_SZKLA_RINGU = Object.freeze({
  id: 'szkloRingu', nazwa: 'Szkło oranżerii na ringu', krotko: 'oranżerie', tryb: 'naZywo', domyslna: 'nowe',
  opis: 'Dachy ogrodów i peronów ringu Terra Novy (podejścia Ogrody, Wieczór i Deptak): prawdziwe szkło albo dawne, ciemniejsze tafle.',
  opcje: [{ wartosc: 'nowe', etykieta: 'nowe' }, { wartosc: 'dawne', etykieta: 'dawne' }]
});

/** Nastawy przepisu (`src/3d/szklo/szkloTSL.js`) dla opcji przełącznika. */
export const WYGLADY_SZKLA = Object.freeze({
  czyste: Object.freeze({ odbicie: 1, przydymienie: 0, niebo: 1.5 }),
  przydymione: Object.freeze({ odbicie: 1.2, przydymienie: 0.55, niebo: 1.5 }),
  lustrzane: Object.freeze({ odbicie: 2.8, przydymienie: 0.1, niebo: 3 })
});

export const PRZELACZNIK_PROBY_SZKLA = Object.freeze({
  id: 'probaSzkla', nazwa: 'Próba szkła', krotko: 'próba szkła', tryb: 'przeladuj', domyslna: 'wylaczona',
  opis: 'Wycinek jachtu ze szklanym dachem nad ogrodem i basenami, powiększony czterokrotnie: obok Twojego okrętu albo zamiast niego.',
  opcje: [
    { wartosc: 'wylaczona', etykieta: 'wyłączona' }, { wartosc: 'obok', etykieta: 'obok okrętu' }, { wartosc: 'gracz', etykieta: 'lecę próbką' }
  ]
});

export const KLUCZ_PROBY = 'proba-szkla';

/** Miejsce próbki obok gracza (układ fizyki): przed dziobem z prawej, dziobem w tę samą stronę. `L`, `B` — długość i szerokość gracza. */
export function miejsceProby(x, y, z, yaw, L, B) {
  const c = Math.cos(yaw), s = Math.sin(yaw), wprzod = L * 0.25, wbok = -(B * 0.5 + 220);
  return { x: x + c * wprzod - s * wbok, y: y + s * wprzod + c * wbok, z, kurs: yaw };
}
