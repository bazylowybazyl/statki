// NOWA GRA — przełączniki F2 światła ringu (moduł czysty): „Światło ringu” (etap 1) i „Światło odbite ringu” (etap 2).
// Czekają na decyzję użytkownika: po niej „nowe” zostaje stałą, a wpis i bramki znikają
// (`docs/nowa-gra/PLAN-swiatlo-ringu-2026-12-22.md`).
export const PRZELACZNIK_SWIATLA_RINGU = Object.freeze({
  id: 'swiatloRingu',
  nazwa: 'Światło ringu',
  krotko: 'światło ringu',
  opis: 'Nowe — wybuchy, strzały i reflektory okrętów oświetlają miasto, a latarnie padają na fasady domów (najlepiej widać w cieniu planety). Dawne — ring nie reaguje na światła gry.',
  opcje: [{ wartosc: 'nowe', etykieta: 'nowe' }, { wartosc: 'dawne', etykieta: 'dawne' }],
  domyslna: 'nowe',
  tryb: 'naZywo'
});
export const PRZELACZNIK_ODBIC_RINGU = Object.freeze({
  id: 'odbiciaRingu',
  nazwa: 'Światło odbite ringu',
  krotko: 'światło odbite',
  opis: 'Nowe — słońce i latarnie odbijają się od ulic i ścian, a zaułki i podcienia widzą mniej nieba. Dawne — cień miasta wszędzie jednakowy.',
  opcje: [{ wartosc: 'nowe', etykieta: 'nowe' }, { wartosc: 'dawne', etykieta: 'dawne' }],
  domyslna: 'nowe',
  tryb: 'naZywo'
});
