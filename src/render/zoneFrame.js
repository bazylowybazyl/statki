// src/render/zoneFrame.js — STAN STREFY MIĘDZYGWIEZDNEJ strony dla renderu (SPEC wdrożenia mapy gwiezdnej,
// docs/PLAN-mapa-gwiezdna.md § „Haki przejść”, § „Etapy i granice plików” — styk 1A ↔ 1B).
//
// Czysty moduł (bez three, DOM i `window`), wspólny dla strony i workera renderu:
//   - `ZONE_PAGE` — jeden obiekt strony: ziarno i rozmiar sektora (ZoneView.init), tryb strefy (ZoneView.setActive),
//     widok klatki (ZoneView.frame — obiekt z createZoneViewState) i STAN PRZEJŚCIA (ZoneView.setTransition — co
//     klatkę w każdym trybie: efekty wylotu grają nad sceną układu). Pakuje go blok `zone` (blocks/zoneBlock.js),
//     w trybie off czyta go `RenderWorld.zoneTransition`;
//   - `createZoneViewState` — widok klatki: obiekt STAŁY z tablicami typowanymi (gra wypełnia go co klatkę bez
//     alokacji); ten sam kształt ma lustro bloku w workerze;
//   - stan przejścia { kind, phase, u, t, seed, cover, dirX, dirY, tintR, tintG, tintB, reload, p6, p7 } — pola PŁASKIE
//     (SPEC § „Haki przejść”); rodzaje i fazy jako napisy z tabel niżej (w bloku — indeksy), liczby po kolei z
//     ZONE_TRANSITION_FIELDS; `cover` (zakrycie 0…1) liczy GRA (czysta funkcja wpisu rejestru efektu), obraz rysuje
//     według niej; napisy (targetName…) zostają po stronie gry.

/** Rodzaje przejść (indeks = kod w bloku; 0 — brak przejścia). */
export const ZONE_TRANSITION_KINDS = Object.freeze(['none', 'depart', 'arrive', 'intercept', 'disengage', 'mapOpen', 'mapClose']);
/** Fazy przejścia (indeks = kod w bloku; 0 — brak). */
export const ZONE_TRANSITION_PHASES = Object.freeze(['none', 'charge', 'out', 'hold', 'in', 'settle']);
/**
 * Liczby przejścia (pola płaskie, w bloku po kolei): zakrycie kadru 0…1 (liczy gra), kierunek lotu na ekranie, barwa
 * gwiazdy celu albo bandy (0…1), przeładowanie (0 / 1), dwie liczby efektu.
 */
export const ZONE_TRANSITION_FIELDS = Object.freeze(['cover', 'dirX', 'dirY', 'tintR', 'tintG', 'tintB', 'reload', 'p6', 'p7']);
/** Pojemność bloku: floty i układy sektora (sektor ziarna 1: 44 floty, 160 układów). */
export const ZONE_LIMITS = Object.freeze({ fleets: 96, systems: 256 });

/** Nowy stan przejścia (obiekt do ponownego użycia; pola płaskie). */
export function createZoneTransition() {
  const tr = { kind: 'none', phase: 'none', u: 0, t: 0, seed: 0 };
  for (const k of ZONE_TRANSITION_FIELDS) tr[k] = 0;
  return tr;
}

const num = (v) => (typeof v === 'number' && v === v ? v : 0);
let _warned = false;

/**
 * Kopia stanu przejścia gry (src/game/zone/zoneTransitions.js) do `dst` bez alokacji. `src` null / bez `kind` / `kind`
 * 'none' = brak przejścia. Liczby z pól płaskich (`reload` — bool albo liczba); nieznany rodzaj albo faza → 'none' i jedno
 * ostrzeżenie w konsoli (automat gry nie importuje nic z src/render — napisy zamienia ten moduł).
 */
export function copyZoneTransition(dst, src) {
  if (!src || !src.kind || src.kind === 'none') {
    dst.kind = 'none'; dst.phase = 'none'; dst.u = 0; dst.t = 0; dst.seed = 0;
    for (const k of ZONE_TRANSITION_FIELDS) dst[k] = 0;
    return dst;
  }
  const okKind = ZONE_TRANSITION_KINDS.includes(src.kind);
  const okPhase = ZONE_TRANSITION_PHASES.includes(src.phase);
  if ((!okKind || !okPhase) && !_warned) {
    _warned = true;
    console.warn(`[strefa] nieznany rodzaj albo faza przejścia: ${src.kind} / ${src.phase} — obraz bez przejścia`);
  }
  dst.kind = okKind && okPhase ? src.kind : 'none';
  dst.phase = okKind && okPhase ? src.phase : 'none';
  dst.u = num(src.u); dst.t = num(src.t); dst.seed = num(src.seed) >>> 0;
  for (const k of ZONE_TRANSITION_FIELDS) dst[k] = k === 'reload' ? (src.reload === true ? 1 : num(src.reload)) : num(src[k]);
  return dst;
}

/**
 * Widok klatki strefy (gra pisze co klatkę, obraz czyta). Jednostki: ly, s, px CSS na ly; osie jak gra (y w dół).
 *   time — zegar strefy (= czas flot), camX / camY / zoom — kamera (zoom = px CSS na ly; drżenie w burzy — w kamerze),
 *   viewW / viewH — kadr [px CSS] (0 — rozmiar kanwy Core3D),
 *   ship — statek gracza (stan `stepShip`: x, y, heading, speed, drive, burn; visible — 0 chowa Atlas i jego ogon:
 *     podgląd mapy z układu),
 *   fleet* — na flotę w kolejności `fleets.fleets`: położenie TERAZ (z ekstrapolacją reszty kroku 10 Hz), kurs,
 *     prędkość, tryb (FLEET_MODE), widoczna dla gracza (0 / 1 — obraz nie pokazuje nic ponad widoczność), pościg (0 / 1),
 *     straty `losses` (obraz rysuje skład bez strat), frakcja `fleetFaction` (indeks w `CORE_FACTIONS` sektora, −1 = bez
 *     frakcji — piraci i inne; barwa floty idzie co klatkę: konwoje zmieniają frakcję z kursem),
 *   explore — poziom eksploracji na układ (EXPLORE; ukryty — gwiazda nie świeci),
 *   nebula / storm — warunki przy statku (gęstość pyłu przed kamerą), routeTarget — indeks układu celu trasy albo −1,
 *   selected — podświetlony układ (podgląd mapy, LPM) albo −1, transition — stan przejścia (ten sam obiekt co
 *   ZONE_PAGE.transition — ZoneView.setTransition kopiuje do niego).
 */
export function createZoneViewState(nFleets = ZONE_LIMITS.fleets, nSystems = ZONE_LIMITS.systems, transition = null) {
  const nf = Math.max(0, Math.min(ZONE_LIMITS.fleets, nFleets | 0));
  const ns = Math.max(0, Math.min(ZONE_LIMITS.systems, nSystems | 0));
  return {
    // zoom [px CSS / ly], unit — jednostka ekranu strefy (wysokość okna / 720, `src/render/zoneScreen.js`): obraz rysuje
    // w px logicznych (zoom / unit), rozmiary w px rosną z oknem
    time: 0, camX: 0, camY: 0, zoom: 190, viewW: 0, viewH: 0, unit: 1,
    ship: { x: 0, y: 0, heading: 0, speed: 0, drive: 0, burn: false, visible: 1 },
    fleetCount: nf,
    fleetX: new Float32Array(nf), fleetY: new Float32Array(nf), fleetHeading: new Float32Array(nf),
    fleetSpeed: new Float32Array(nf), fleetMode: new Float32Array(nf), fleetVisible: new Float32Array(nf),
    fleetChase: new Float32Array(nf), fleetLosses: new Float32Array(nf), fleetFaction: new Float32Array(nf).fill(-1),
    systemCount: ns,
    explore: new Uint8Array(ns),
    nebula: 0, storm: 0, routeTarget: -1, selected: -1,
    transition: transition || createZoneTransition()
  };
}

/**
 * Strona: jeden obiekt stanu strefy dla renderu. seed / version / systems / fleets — sektor z ZoneView.init (0 = strefa
 * jeszcze nie wpięta), active — tryb strefy (scena strefy zamiast passów układu), view — widok ostatniej klatki strefy.
 */
export const ZONE_PAGE = {
  seed: 0, version: 0, systems: 0, fleets: 0,
  active: false,
  view: null,
  transition: createZoneTransition(),
  /** Licznik lekkich stron (narzędzia). */
  lightPages: 0,
  /** Tryb worker: odczyt gotowości obrazu strefy z kanału zwrotnego (ustawia host workera — RET_FLAG.ZONE_READY). */
  readyProbe: null,
  /** Tryb worker: obraz strefy w workerze niedostępny (RET_FLAG.ZONE_ERROR) — `ZoneView.usable` strony. */
  errorProbe: null
};
