// NOWA GRA — przełącznik F2 „Cienie Słońca na ringu” (moduł czysty). Obraz: `src/3d/ringStocznia/cienSlonca21.js`.
// Czeka na decyzję użytkownika: po niej „nowe” zostaje stałą, a wpis, bramka i dawny marsz przy oku znikają
// (`docs/nowa-gra/PLAN-swiatlo-ringu-2026-12-22.md`, etap 3).
export const PRZELACZNIK_CIENI_SLONCA = Object.freeze({
  id: 'cienieSlonca',
  nazwa: 'Cienie Słońca na ringu',
  krotko: 'cienie Słońca',
  opis: 'Nowe — cień ma kształt prawdziwych budynków, przy ścianie jest ostry, a dalej się rozmywa. Dawne — cień z planu miasta: grubszy i kanciasty, a wieże są ciemne także od strony Słońca.',
  opcje: [{ wartosc: 'nowe', etykieta: 'nowe' }, { wartosc: 'dawne', etykieta: 'dawne' }],
  domyslna: 'nowe',
  tryb: 'naZywo'
});
