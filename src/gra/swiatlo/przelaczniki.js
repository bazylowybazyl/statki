// ============================================================
// NOWA GRA — PRZEŁĄCZNIKI ŚWIATŁA OKRĘTÓW (moduł czysty). Wpisy rejestru przełączników w grze (`src/gra/przelaczniki.js`,
// panel F2; decyzja użytkownika 2026-12-14 — wariant do oceny = przełącznik w grze, nie parametr adresu).
// ============================================================

export const SWIATLO_DOMYSLNE = Object.freeze({ cien: 'wlaczony', kadlub: 'nowy', kierunek: '49' });

/** `przyZmianie` dokłada moduł (`modul.js`) — wpisy tu bez skutków ubocznych. */
export const PRZELACZNIK_CIENIA_PLANET = Object.freeze({
  id: 'cienPlanet', nazwa: 'Cień planet', krotko: 'Cień planet',
  opis: 'Planety, księżyce i małe ciała rzucają cień na okręty: w pełnym cieniu kadłub jest czarny (świecą tylko okna, lampy i dysze), na brzegu cienia planety z atmosferą światło czerwienieje jak o zachodzie.',
  opcje: [{ wartosc: 'wlaczony', etykieta: 'włączony' }, { wartosc: 'wylaczony', etykieta: 'wyłączony' }],
  domyslna: SWIATLO_DOMYSLNE.cien, tryb: 'naZywo'
});

export const PRZELACZNIK_KADLUBA = Object.freeze({
  id: 'kadlub', nazwa: 'Kadłub', krotko: 'Kadłub',
  opis: 'Nowy — twarde ciepłe światło Słońca, ciemna strona w cieniu, chłodna poświata od planety, odblaski wędrujące po płytach. Dawny — jasne „niebo studyjne” z dema (blady kadłub).',
  opcje: [{ wartosc: 'nowy', etykieta: 'nowy' }, { wartosc: 'dawny', etykieta: 'dawny wygląd' }],
  domyslna: SWIATLO_DOMYSLNE.kadlub, tryb: 'naZywo'
});

export const PRZELACZNIK_KIERUNKU_SLONCA = Object.freeze({
  id: 'swiatloSlonca', nazwa: 'Światło Słońca', krotko: 'Światło Słońca',
  opis: 'Skąd światło Słońca pada na okręty: z góry pod 49° (jak dotąd — pokłady jasne, burty w półmroku), niżej pod 30° albo z prawdziwego kierunku tarczy Słońca w płaszczyźnie (światło z boku, długie cienie, pokłady ciemniejsze). Cień planet zawsze z prawdziwego kierunku.',
  opcje: [{ wartosc: '49', etykieta: 'z góry 49°' }, { wartosc: '30', etykieta: 'niżej 30°' }, { wartosc: '0', etykieta: 'prawdziwy kierunek' }],
  domyslna: SWIATLO_DOMYSLNE.kierunek, tryb: 'naZywo'
});

/** Wspólny dla ringu i okrętów (uniform `ZRODLA.nowe`, `src/3d/swiatloZrodel.js`). Czeka na decyzję użytkownika (reguła `swiatlo-zrodel`). */
export const PRZELACZNIK_ZRODEL = Object.freeze({
  id: 'swiatloZrodla', nazwa: 'Światło tylko ze źródeł', krotko: 'światło ze źródeł',
  opis: 'Nowe — jasno jest tam, gdzie świeci Słońce, lampa, neon, okno, silnik, pocisk albo wybuch: dachy i ściany ringu rzucają prawdziwe cienie, a bitwa oświetla kadłuby także w Słońcu. Dawne — ring równo jasny, bez cieni dachów i bram.',
  opcje: [{ wartosc: 'nowe', etykieta: 'nowe' }, { wartosc: 'dawne', etykieta: 'dawne' }],
  domyslna: 'nowe', tryb: 'naZywo'
});
