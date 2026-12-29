// ============================================================
// NOWA GRA — PRZEŁĄCZNIKI ŚWIATŁA OKRĘTÓW (moduł czysty). Wpisy rejestru przełączników w grze (`src/gra/przelaczniki.js`,
// panel F2; decyzja użytkownika 2026-12-14 — wariant do oceny = przełącznik w grze, nie parametr adresu).
// ============================================================

export const SWIATLO_DOMYSLNE = Object.freeze({ cien: 'wlaczony', kadlub: 'nowy', kierunek: '0' });

export const PRZELACZNIK_KIERUNKU_SLONCA = Object.freeze({
  id: 'swiatloSlonca', nazwa: 'Światło Słońca', krotko: 'Światło Słońca',
  opis: 'W trybie 3D światło i cienie podążają za tarczą Słońca. Odwrócony pokład jest w cieniu, a odbicie od planety jest słabsze z bliska. Do porównania możesz ustawić stały kąt nad płaszczyzną układu.',
  opcje: [{ wartosc: '0', etykieta: 'prawdziwy kierunek 3D' }, { wartosc: '30', etykieta: 'z góry 30°' }, { wartosc: '49', etykieta: 'z góry 49°' }],
  domyslna: SWIATLO_DOMYSLNE.kierunek, tryb: 'naZywo'
});
