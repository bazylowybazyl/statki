// NOWA GRA — akcje nakładki wydajności (lista czysta, wchodzi do `AKCJE_GRY`). P — nakładka wł. / wył. (prośba użytkownika
// 2026-12-15: „perf (klawisz p) pokazujacy fps i spike'i”; pauza przeszła na Pause i ` / ~ — `src/gra/akcje.js`).
export const AKCJE_PERF = Object.freeze([
  { id: 'perf.nakladka', nazwa: 'Wydajność: FPS i skoki klatek wł. / wył.', rodzaj: 'edge', klawisze: ['KeyP'] }
]);
