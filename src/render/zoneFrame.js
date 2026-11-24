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
//   - stan przejścia { kind, phase, u, t, seed, params } — rodzaje i fazy jako napisy z tabel niżej (w bloku —
//     indeksy), `params` — 8 liczb (nazwy w ZONE_TRANSITION_PARAMS).

/** Rodzaje przejść (indeks = kod w bloku; 0 — brak przejścia). */
export const ZONE_TRANSITION_KINDS = Object.freeze(['none', 'depart', 'arrive', 'intercept', 'disengage', 'mapOpen', 'mapClose']);
/** Fazy przejścia (indeks = kod w bloku; 0 — brak). */
export const ZONE_TRANSITION_PHASES = Object.freeze(['none', 'charge', 'out', 'hold', 'in', 'settle']);
/** Parametry liczbowe przejścia (8 liczb w bloku): kierunek lotu na ekranie, barwa celu (liniowo), przeładowanie, 2 wolne. */
export const ZONE_TRANSITION_PARAMS = Object.freeze(['dirX', 'dirY', 'tintR', 'tintG', 'tintB', 'reload', 'p6', 'p7']);
/** Pojemność bloku: floty i układy sektora (sektor ziarna 1: 44 floty, 160 układów). */
export const ZONE_LIMITS = Object.freeze({ fleets: 96, systems: 256 });

/** Nowy stan przejścia (obiekt do ponownego użycia). */
export function createZoneTransition() {
  const params = {};
  for (const k of ZONE_TRANSITION_PARAMS) params[k] = 0;
  return { kind: 'none', phase: 'none', u: 0, t: 0, seed: 0, params };
}

const num = (v) => (typeof v === 'number' && v === v ? v : 0);

/**
 * Kopia stanu przejścia gry (src/game/zone/zoneTransitions.js) do `dst` bez alokacji. `src` null / bez `kind` =
 * brak przejścia. Barwa: `params.tintR / G / B` albo `params.tint` jako [r, g, b] / { r, g, b }; `reload` — bool albo liczba.
 */
export function copyZoneTransition(dst, src) {
  const p = dst.params;
  if (!src || !src.kind || src.kind === 'none') {
    dst.kind = 'none'; dst.phase = 'none'; dst.u = 0; dst.t = 0; dst.seed = 0;
    for (const k of ZONE_TRANSITION_PARAMS) p[k] = 0;
    return dst;
  }
  dst.kind = ZONE_TRANSITION_KINDS.includes(src.kind) ? src.kind : 'none';
  dst.phase = ZONE_TRANSITION_PHASES.includes(src.phase) ? src.phase : 'none';
  dst.u = num(src.u); dst.t = num(src.t); dst.seed = num(src.seed) >>> 0;
  const sp = src.params || null;
  for (const k of ZONE_TRANSITION_PARAMS) p[k] = sp ? (k === 'reload' ? (sp.reload === true ? 1 : num(sp.reload)) : num(sp[k])) : 0;
  const tint = sp && sp.tint;
  if (tint && typeof tint === 'object') {
    p.tintR = num(tint[0] ?? tint.r); p.tintG = num(tint[1] ?? tint.g); p.tintB = num(tint[2] ?? tint.b);
  }
  return dst;
}

/**
 * Widok klatki strefy (gra pisze co klatkę, obraz czyta). Jednostki: ly, s, px CSS na ly; osie jak gra (y w dół).
 *   time — zegar strefy (= czas flot), camX / camY / zoom — kamera (zoom = px CSS na ly; drżenie w burzy — w kamerze),
 *   ship — statek gracza (stan `stepShip`: x, y, heading, speed, drive, burn), shipVisible — 0 chowa Atlas i jego ogon,
 *   fleet* — na flotę w kolejności `fleets.fleets`: położenie TERAZ (z ekstrapolacją reszty kroku 10 Hz), kurs,
 *     prędkość, tryb (FLEET_MODE), widoczna dla gracza (0 / 1 — obraz nie pokazuje nic ponad widoczność), pościg (0 / 1),
 *     straty `losses` (obraz rysuje skład bez strat),
 *   explore — poziom eksploracji na układ (EXPLORE; ukryty — gwiazda nie świeci),
 *   nebula / storm — warunki przy statku (gęstość pyłu przed kamerą), routeTarget — indeks układu celu trasy albo −1,
 *   selected — podświetlony układ (podgląd mapy, LPM) albo −1, transition — stan przejścia (ten sam obiekt co
 *   ZONE_PAGE.transition — ZoneView.setTransition kopiuje do niego).
 */
export function createZoneViewState(nFleets = ZONE_LIMITS.fleets, nSystems = ZONE_LIMITS.systems, transition = null) {
  const nf = Math.max(0, Math.min(ZONE_LIMITS.fleets, nFleets | 0));
  const ns = Math.max(0, Math.min(ZONE_LIMITS.systems, nSystems | 0));
  return {
    time: 0, camX: 0, camY: 0, zoom: 190,
    ship: { x: 0, y: 0, heading: 0, speed: 0, drive: 0, burn: false },
    shipVisible: 1,
    fleetCount: nf,
    fleetX: new Float32Array(nf), fleetY: new Float32Array(nf), fleetHeading: new Float32Array(nf),
    fleetSpeed: new Float32Array(nf), fleetMode: new Float32Array(nf), fleetVisible: new Float32Array(nf),
    fleetChase: new Float32Array(nf), fleetLosses: new Float32Array(nf),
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
  lightPages: 0
};
