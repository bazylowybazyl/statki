// src/render/zoneScreen.js — JEDNOSTKA EKRANU STREFY MIĘDZYGWIEZDNEJ (zgłoszenie użytkownika 2026-11-27: „na mapie
// gwiezdnej wszystko wydaje mi się za małe, przybliżenie też jest zablokowane za bardzo”). Czysty moduł (bez three, DOM
// i `window`) — wspólny dla kontrolera strefy (`zoneMode.js`), nakładki 2D (`zoneOverlay.js`) i obrazu GPU
// (`src/3d/sector/zoneImage.js`, `zoneFleets.js`).
//
// Rozmiary strefy dobierano na klatkach 1280 × 720; zoom był w px CSS na ly bez związku z oknem, więc na ekranie 1440 px
// wysokości wszystko (kadr w ly, gwiazdy, okręty, linie, napisy) było względem ekranu o połowę mniejsze. Teraz:
//   - JEDNOSTKA `unit` = wysokość okna [px CSS] / 720 (0,75 … 3): stałe kamery (`ZONE_CAMERA` — „jednostki na ly”), rozmiary
//     gwiazd i okrętów, odstępy szyku, grubości i kreski linii, odsunięcia przy gwiazdach i promienie trafień myszą liczą
//     się w px LOGICZNYCH (klatka 720 px), a na ekranie × `unit` — kadr w pionie ten sam w każdym oknie;
//   - SKALA NAPISÓW osobno (`zoneTextScale`): jak HUD gry (`clamp(H / 1080, 0,85, 1,4)`, blok skali HUD-u w index.html)
//     × 1,05, nie mniej niż 1 — najmniejszy napis strefy (10 px przy 720) ma na 1440 px ~14 px, ale nie rośnie × `unit`
//     ponad napisy kokpitu;
//   - zoom w kontrolerze i w widoku zostaje w PRAWDZIWYCH px CSS na ly (`fitZoom` — cała mapa w oknie); obraz i nakładka
//     dzielą go przez `unit` (px logiczne).

export const ZONE_SCREEN = Object.freeze({
  /** Wysokość okna [px CSS], przy której jednostka = 1 (klatki narzędzi 1280 × 720). */
  refH: 720,
  unitMin: 0.75,
  unitMax: 3,
  /** Skala napisów: jak HUD gry (H / 1080 w 0,85 … 1,4) × `textGain`, najmniej 1. */
  textRefH: 1080,
  textMin: 0.85,
  textMax: 1.4,
  textGain: 1.05
});

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Jednostka ekranu strefy z wysokości okna [px CSS]; zła wysokość → 1. */
export function zoneScreenUnit(hCss) {
  const h = Number(hCss);
  if (!(h > 0)) return 1;
  return clamp(h / ZONE_SCREEN.refH, ZONE_SCREEN.unitMin, ZONE_SCREEN.unitMax);
}

/** Skala napisów strefy z wysokości okna [px CSS] (1 przy 720 px, ~1,4 przy 1440 px). */
export function zoneTextScale(hCss) {
  const h = Number(hCss);
  if (!(h > 0)) return 1;
  const S = ZONE_SCREEN;
  return Math.max(1, clamp(h / S.textRefH, S.textMin, S.textMax) * S.textGain);
}

/**
 * Rozmiar gwiazdy [px LOGICZNE] (`zoneStarSize`) × rozmiar klasy (`STAR_CLASSES.mapSize`): do zoomu lotu (190) zoom
 * logiczny [px / ly] · k jak dawniej (z podłogą `min`), wyżej 190 · k · (z / 190)^`upExp` — bez sufitu: cała mapa ~3 px
 * (na 1440 px wysokości ~6), lot ~14 (~28), najbliżej (760) ~46 (~91); dawny sufit 20 px przy 267 px / ly. Obraz GPU
 * (`STAR_SIZE` w zoneImage.js — to samo wyrażenie w shaderze) i nakładka liczą tak samo.
 */
export const ZONE_STAR_SIZE = Object.freeze({ k: 0.075, min: 3, flight: 190, upExp: 0.84 });

/** Rozmiar gwiazdy [px logiczne] przy zoomie logicznym [px / ly] (bez rozmiaru klasy). */
export function zoneStarSize(pxPerLyLogical) {
  const S = ZONE_STAR_SIZE;
  const z = Math.max(0, Number(pxPerLyLogical) || 0);
  return Math.max(S.min, Math.min(z * S.k, S.flight * S.k * Math.pow(z / S.flight, S.upExp)));
}

/**
 * Skala ikon okrętów z zoomu LOGICZNEGO [px / ly]: do zoomu lotu (190) jak dawniej — pierwiastek z podłogą (cała mapa
 * 0,42), powyżej prawie liniowo (wykładnik 0,85 — dawny sufit 1,35 przy 346 px / ly zdjęty), całość × `gain` (ikony na
 * 1440 px wysokości: Atlas w locie ~55 px, najbliżej ~180; fregata ~16 i ~53).
 */
export const ZONE_SHIP_SCALE = Object.freeze({ flight: 190, minScale: 0.42, upExp: 0.85, gain: 1.15 });

/** Wzrost ponad zoom lotu (1 do lotu, potem (z / 190)^0,85) — także dla znaczników nakładki przy okrętach. */
export function zoneShipUp(pxPerLyLogical) {
  const r = Number(pxPerLyLogical) / ZONE_SHIP_SCALE.flight;
  return r > 1 ? Math.pow(r, ZONE_SHIP_SCALE.upExp) : 1;
}

/** Skala ikon okrętów (obraz GPU `shipScaleFor`, ikony zastępcze nakładki). */
export function zoneShipScale(pxPerLyLogical) {
  const S = ZONE_SHIP_SCALE;
  const r = Math.max(0, Number(pxPerLyLogical) || 0) / S.flight;
  const s = r > 1 ? Math.pow(r, S.upExp) : Math.max(S.minScale, Math.sqrt(r));
  return s * S.gain;
}
