// NOWA GRA — AKCJE TARCZ. Lista czysta (bez three i DOM); kształt wpisu jak w `src/gra/akcje.js`. Włączenie / wyłączenie
// tarcz i ich wygląd — przełączniki „Tarcze” i „Wygląd tarcz” w panelu F2. V — TRYB TARCZE gracza (dawna postawa „TARCZE”
// starej gry: w starej grze z koła trybów pod ŚPM; w nowej grze ŚPM w wolnej kamerze przesuwa cel, więc osobny klawisz —
// V był wolny i leży obok C / X).
export const AKCJE_TARCZ = Object.freeze([
  { id: 'tarcze.postawa', nazwa: 'Tryb TARCZE: pole twardsze i widoczne, okręt wolniejszy (wł. / wył.)', rodzaj: 'edge', klawisze: ['KeyV'] }
]);
