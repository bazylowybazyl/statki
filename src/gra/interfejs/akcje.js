// NOWA GRA — AKCJE INTERFEJSU (krok 4 planu: kokpit, radar, skan, namierzanie, czujka). Lista czysta (bez three i DOM);
// kształt wpisu jak w `src/gra/akcje.js`: { id, nazwa, rodzaj: 'hold' | 'edge' | 'tap', klawisze: [KeyboardEvent.code] }.
// Klawisze jak w starej grze: X — skan, T — cel (stara gra: cel priorytetowy), Tab — następny cel (stara gra: CIC — mapy
// CIC jeszcze nie ma; gdy wróci, Tab do ustalenia z użytkownikiem). Dawne T / K / Backspace kroku 1 (taran pokazowy,
// kukły, reset) przeniesione na F4 / F8 / F9 (`src/gra/akcje.js`; F5 zostaje przeładowaniem strony).
export const AKCJE_INTERFEJSU = Object.freeze([
  { id: 'interfejs.skan', nazwa: 'Skan aktywny (impuls)', rodzaj: 'edge', klawisze: ['KeyX'] },
  { id: 'interfejs.namierz', nazwa: 'Namierz cel pod kursorem / najbliższy wróg; ponownie — zwolnij', rodzaj: 'edge', klawisze: ['KeyT'] },
  { id: 'interfejs.nastepny', nazwa: 'Następny cel', rodzaj: 'edge', klawisze: ['Tab'] }
]);
