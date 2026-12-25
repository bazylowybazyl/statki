// NOWA GRA — AKCJE KOLEI RINGU (stacja toru szybkiego ruchu). Lista czysta, kształt wpisu jak w `src/gra/akcje.js`.
// Jazdę prowadzą zwykłe stery lotu: W rusza platformę, S hamuje.
export const AKCJE_TORU = Object.freeze([
  { id: 'tor.zamow', nazwa: 'Szybka kolej: zamów platformę / zrezygnuj', rodzaj: 'edge', klawisze: ['KeyU'] }
]);
