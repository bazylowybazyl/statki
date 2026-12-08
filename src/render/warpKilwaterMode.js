// src/render/warpKilwaterMode.js — przełącznik obrazu skoku gracza (czysty; strona gry i moduły renderu w obu trybach).
//
// NOWY WARP „KILWATER” (domyślnie od 2026-12-08 — wdrożenie dema `dema/warp-kilwater-gemini`, docs/WARP-KILWATER-wdrozenie.md;
// moduł src/3d/warp/kilwater/): tafla przestrzeni z klinem, strugi, efekty ładowania, wir odlotu 3D, kadr bez obrotu.
// `?warp=stary` — DAWNY obraz skoku gracza (soczewka świata „podniesiony świat”, smugi gwiazd skoku, boki kadru W1–W3,
// fale i błysk kopu gry, obrót kadru w warpie i hipercruisie) — tylko dla harnessu do porównań; kod dawnego warpa zostaje
// do sprzątania po akceptacji (etap C). Strona czyta `location.search`, render — `RenderWorld.pageSearch` (worker: adres
// strony z wiadomości init).

/** true — nowy warp (kilwater), false — dawny (`?warp=stary`). */
export function warpKilwaterFromSearch(search) {
  return !/[?&]warp=stary(?:&|$)/.test(typeof search === 'string' ? search : '');
}
