// NOWA GRA — AKCJE BOMB (lista czysta, kształt wpisu jak w `src/gra/akcje.js`). Zrzut w punkt pod kursorem
// (okręt pod kursorem — bomba leci w niego i jedzie za nim).
export const AKCJE_BOMB = Object.freeze([
  { id: 'bomba.atom', nazwa: 'Bomba atomowa w punkt pod kursorem', rodzaj: 'edge', klawisze: ['Digit5', 'Numpad5'] },
  { id: 'bomba.plazma', nazwa: 'Bomba plazmowa w punkt pod kursorem', rodzaj: 'edge', klawisze: ['Digit6', 'Numpad6'] },
  { id: 'bomba.supernova', nazwa: 'Supernova w punkt pod kursorem', rodzaj: 'edge', klawisze: ['Digit7', 'Numpad7'] }
]);
