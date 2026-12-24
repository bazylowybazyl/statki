// Przełącznik F2 „Opór powietrza” (rozkaz workera `opor`, rdzeń `src/okrety-szkielet/oporPowietrza.js`).
// TYMCZASOWY (2026-12-23): czeka na ocenę użytkownika, potem wpis, `F.opor` i wariant 'dawny' znikają (reguła `opor-powietrza`).
export const PRZELACZNIK_OPORU = {
  id: 'oporPowietrza', nazwa: 'Opór powietrza', krotko: 'opór powietrza', tryb: 'naZywo', domyslna: 'nowy',
  opis: 'Nowy: im gęstsze powietrze, tym wolniej okręt leci i ciężej się obraca. Przy gruncie Ziemi W daje ok. 540 m/s, a W z Shiftem ok. 980 m/s. Wyżej jest szybciej, na orbicie bez zmian. Dawny: te same prędkości przy gruncie i na orbicie.',
  opcje: [{ wartosc: 'nowy', etykieta: 'Nowy' }, { wartosc: 'dawny', etykieta: 'Dawny' }]
};
