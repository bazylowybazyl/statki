// NOWA GRA — AKCJE AI (krok 5 planu: przeciwnik lata i strzela). Lista czysta (bez three i DOM); kształt wpisu jak
// w `src/gra/akcje.js`. Klawisze deweloperskie z wolnych F (F1, F3 — powłoka zabiera im akcję przeglądarki:
// `KODY_BEZ_DOMYSLNEJ`). Wariantów do oceny nie ma pod klawiszami — są w panelu przełączników (F2).
export const AKCJE_AI = Object.freeze([
  { id: 'ai.floty', nazwa: 'Bitwa testowa — panel flot', rodzaj: 'edge', klawisze: ['KeyG'] },
  { id: 'ai.zamknijFloty', nazwa: 'Zamknij panel flot', rodzaj: 'edge', klawisze: ['Escape'] },
  { id: 'ai.dodajWroga', nazwa: 'Dodaj wrogiego Bellatora z AI przed dziobem (deweloperskie)', rodzaj: 'edge', klawisze: ['F3'] },
  { id: 'ai.przelacz', nazwa: 'AI okrętów bojowych wroga wł. / wył. (deweloperskie)', rodzaj: 'edge', klawisze: ['F1'] }
]);
