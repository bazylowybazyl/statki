// Predykat „encja ukryta przed graczem” (mgła wojny, src/game/fogOfWar.js) — wspólny dla skóry kadłuba i efektów przy
// kadłubie. Osobny plik, bo obraz skoku (warp/warpNurt.js) bierze tylko to: import z hexShips3D.js wciągał na start nowej gry
// cały dawny rysownik kadłubów (31 plików, 13 tys. linii) razem z jego wpisami do rozgrzewki.
let entityHiddenTest = null;

/** Predykat ustawia gra (dawna pętla, worker renderu); null = nic nie jest ukryte. */
export function setEntityHiddenTest(fn) {
  entityHiddenTest = typeof fn === 'function' ? fn : null;
}

/** Encja ukryta przed graczem (ten sam predykat co kadłub). */
export function isEntityHiddenForRender(e) {
  return !!(e && entityHiddenTest && entityHiddenTest(e));
}
