// ============================================================
// NOWA GRA — PRZEŁĄCZNIKI ŚWIATŁA OKRĘTÓW (moduł czysty). Wpisy rejestru przełączników w grze (`src/gra/przelaczniki.js`,
// panel F2; decyzja użytkownika 2026-12-14 — wariant do oceny = przełącznik w grze, nie parametr adresu).
// ============================================================

export const SWIATLO_DOMYSLNE = Object.freeze({ cien: 'wlaczony', kadlub: 'nowy', kierunek: '49' });

export const PRZELACZNIK_KIERUNKU_SLONCA = Object.freeze({
  id: 'swiatloSlonca', nazwa: 'Światło Słońca', krotko: 'Światło Słońca',
  opis: 'Skąd światło Słońca pada na okręty: z góry pod 49° (jak dotąd — pokłady jasne, burty w półmroku), niżej pod 30° albo z prawdziwego kierunku tarczy Słońca w płaszczyźnie (światło z boku, długie cienie, pokłady ciemniejsze). Cień planet zawsze z prawdziwego kierunku.',
  opcje: [{ wartosc: '49', etykieta: 'z góry 49°' }, { wartosc: '30', etykieta: 'niżej 30°' }, { wartosc: '0', etykieta: 'prawdziwy kierunek' }],
  domyslna: SWIATLO_DOMYSLNE.kierunek, tryb: 'naZywo'
});
