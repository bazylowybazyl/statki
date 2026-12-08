// src/game/zone/zoneRules.js
//
// STREFA W GRZE — zasady styku układ ↔ strefa po stronie świata układu (SPEC P1, P2, P3; docs/PLAN-mapa-gwiezdna.md):
//  - GRANICA UKŁADU (decyzja użytkownika 2026-11-25, § „Granica układu zamiast punktów skoku”): okrąg wokół gwiazdy
//    o promieniu `systemBoundaryRadius` — przekroczenie na zewnątrz wyzwala wylot (bez klawisza), granica zamknięta
//    (kampania, podzielony ekran, blokada masy, jednostki poza okrętem…) to miękka ściana `clampToBoundary`; wejście ze
//    strefy — pod tym samym kątem θ, `entryMargin` w głąb (`systemBoundaryEntry`);
//  - warunki wylotu (twarde: kampania, podzielony ekran, blokada masy, scena fabuły, widok RTS) — pierwszy powód odmowy;
//  - DAWNE punkty skoku w rogach świata (`worldJumpPoints`, `routeCornerToward`) — do zdjęcia z HUD-u, radaru i CIC.
// Moduł czysty (bez DOM): strona i testy node.

import { JUMP_CORNERS, worldEntryFromJump, worldEntryAtAngle } from '../sector/sectorZone.js';
import { entryCornerToward } from '../systemEntry.js';

export const ZONE_RULES = Object.freeze({
  /** Strefa punktu skoku w świecie układu [j.] — okrąg wokół rogu wejścia. */
  jumpZoneRadius: 60000,
  /** Margines rogu od brzegu świata [j.] (jak `systemEntrySpawn`). */
  cornerMargin: 250000,
  /** Blokada masy [km] (opis komunikatu; promień liczy gra — HYPERCRUISE_TUNE.massLockRange). */
  massLockKm: 12,
  /** Ucieczka z bitwy: żaden wróg bliżej niż tyle [j.] (etap 2). */
  disengageRange: 30000,
  /**
   * GRANICA UKŁADU [j.]: okrąg `boundaryInset` wewnątrz zacisku krawędzi świata (połowa świata − margines krawędzi
   * gry, 2 AU mapy — wzdłuż osi Atlas dalej nie doleci; w Układzie Słonecznym zacisk = zewnętrzna krawędź pasa Kuipera
   * 140 AU, granica ≈ 5,90 mln j. — w rzadkim dysku rozproszonym, gęstość pasa ~0,06); wejście `entryMargin` w głąb
   * (ruch do środka — bez ponownego wyzwolenia); pas ostrzegawczy `warnBelt` przed granicą — odwołanie fregaty i eskadr.
   */
  boundaryInset: 15000,
  entryMargin: 25000,
  warnBelt: 120000
});

/** Promień granicy układu [j.] dla świata o połowie boku `worldHalf` i marginesie krawędzi `edgeMargin` (zacisk gry). */
export function systemBoundaryRadius(worldHalf, edgeMargin = 0, inset = ZONE_RULES.boundaryInset) {
  return Math.max(1, Number(worldHalf) - Math.max(0, Number(edgeMargin) || 0) - inset);
}

/**
 * Atlas wobec granicy (gwiazda w cx, cy) → `out` { dist (od gwiazdy), vr (prędkość radialna, > 0 — na zewnątrz),
 * theta (kąt położenia), ux, uy (kierunek od gwiazdy) }; bez alokacji.
 */
export function boundaryProbe(x, y, vx, vy, cx, cy, out) {
  const dx = x - cx;
  const dy = y - cy;
  const d = Math.sqrt(dx * dx + dy * dy);
  const ux = d > 1e-9 ? dx / d : 1;
  const uy = d > 1e-9 ? dy / d : 0;
  out.dist = d;
  out.vr = vx * ux + vy * uy;
  out.theta = Math.atan2(uy, ux);
  out.ux = ux;
  out.uy = uy;
  return out;
}

/**
 * Miękka ściana granicy: położenie `pos` { x, y } poza okręgiem R przycięte na okrąg, składowa prędkości `vel`
 * { x, y } na zewnątrz wygaszona (styczna zostaje — Atlas sunie wzdłuż granicy). Zwraca true, gdy przycięto.
 */
export function clampToBoundary(pos, vel, cx, cy, R) {
  const dx = pos.x - cx;
  const dy = pos.y - cy;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (!(d > R) || d < 1e-9) return false;
  const ux = dx / d;
  const uy = dy / d;
  pos.x = cx + ux * R;
  pos.y = cy + uy * R;
  if (vel) {
    const vr = vel.x * ux + vel.y * uy;
    if (vr > 0) { vel.x -= vr * ux; vel.y -= vr * uy; }
  }
  return true;
}

/**
 * Wejście do układu przez granicę pod kątem θ (gwiazda w cx, cy; granica R): miejsce `margin` w głąb, kurs `heading`
 * statku strefy (odbity do środka, gdy prowadził na zewnątrz) → { x, y, angle }.
 */
export function systemBoundaryEntry(theta, heading, cx, cy, R, margin = ZONE_RULES.entryMargin) {
  const e = worldEntryAtAngle(theta, heading, Math.max(1, R - margin));
  return { x: cx + e.x, y: cy + e.y, angle: e.heading };
}

/** Cztery punkty skoku świata układu (gwiazda w sunX, sunY; pudło o połowie boku worldHalf) → tablica `out`. */
export function worldJumpPoints(sunX, sunY, worldHalf, out = [], margin = ZONE_RULES.cornerMargin) {
  out.length = 0;
  for (let c = 0; c < JUMP_CORNERS.length; c++) {
    const e = worldEntryFromJump(c, worldHalf, margin);
    out.push({ corner: c, key: JUMP_CORNERS[c].key, x: sunX + e.x, y: sunY + e.y, r: ZONE_RULES.jumpZoneRadius, heading: e.heading });
  }
  return out;
}

/** Róg (indeks) w którego strefie leży (x, y), albo −1. Najbliższy, gdy strefy się nakładają. */
export function worldJumpCornerAt(points, x, y, radius = ZONE_RULES.jumpZoneRadius) {
  let best = -1;
  let bd = radius * radius;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d <= bd) { bd = d; best = p.corner; }
  }
  return best;
}

/** Odległość [j.] do najbliższego punktu skoku → { corner, dist }. */
export function nearestWorldJumpPoint(points, x, y, out = { corner: -1, dist: Infinity }) {
  out.corner = -1;
  out.dist = Infinity;
  for (const p of points) {
    const d = Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2);
    if (d < out.dist) { out.dist = d; out.corner = p.corner; }
  }
  return out;
}

/**
 * Róg świata układu `fromSys` ({ x, y } w strefie) zwrócony ku układowi `toSys` — przez niego TRAVEL TO prowadzi
 * do celu trasy (ten sam wybór co róg wejścia „ku Słońcu”, `entryCornerToward`).
 */
export function routeCornerToward(fromSys, toSys) {
  if (!fromSys || !toSys) return 0;
  return entryCornerToward(fromSys, toSys.x, toSys.y);
}

/**
 * Powód zamknięcia granicy układu (tekst komunikatu HUD) albo null — wylot dozwolony. Warunki TWARDE (sprawdzane też
 * w `charge` / `out` wylotu): `f`: { transition (trwa przejście), dead, split (podzielony ekran), campaign (kampania
 * aktywna i nieukończona), cinematic (scena fabuły), rts (widok RTS), massLocked }. Jednostki poza okrętem (fregata,
 * eskadry) — osobno: odwołanie w pasie ostrzegawczym, granica otwiera się po powrocie (`zoneMode.boundaryStep`).
 * Hipercruise i pęd wyjścia z warpa granicy nie zamykają (warp w tunelu klej kończy na granicy).
 */
export function departBlockReason(f) {
  if (f.transition) return 'GRANICA UKŁADU: TRWA PRZEJŚCIE';
  if (f.dead) return 'GRANICA UKŁADU: OKRĘT ZNISZCZONY';
  if (f.split) return 'GRANICA UKŁADU ZAMKNIĘTA — PODZIELONY EKRAN';
  if (f.campaign) return 'GRANICA UKŁADU ZAMKNIĘTA — KAMPANIA W TOKU';
  if (f.cinematic) return 'GRANICA UKŁADU ZAMKNIĘTA — SCENA FABUŁY';
  if (f.rts) return 'GRANICA UKŁADU ZAMKNIĘTA — WIDOK RTS';
  if (f.massLocked) return `GRANICA UKŁADU ZAMKNIĘTA — BLOKADA MASY (WRÓG BLIŻEJ NIŻ ${ZONE_RULES.massLockKm} KM)`;
  return null;
}

/** Komunikat granicy zamkniętej, gdy fregata zwiadu albo eskadry są poza okrętem (odwołane). */
export const BOUNDARY_CRAFT_MESSAGE = 'GRANICA UKŁADU ZAMKNIĘTA — JEDNOSTKI WRACAJĄ NA POKŁAD';
/** Komunikat pasa ostrzegawczego (jednostki poza okrętem, Atlas leci ku granicy). */
export const BOUNDARY_WARN_MESSAGE = 'GRANICA UKŁADU BLISKO — JEDNOSTKI WRACAJĄ NA POKŁAD';

/** Powód odmowy wejścia ze strefy do układu albo null. `f`: { transition, level (eksploracja celu) }. */
export function arriveBlockReason(f) {
  if (f.transition) return 'WEJŚCIE DO UKŁADU: TRWA PRZEJŚCIE';
  if (!(f.level >= 1)) return 'WEJŚCIE DO UKŁADU: UKŁAD NIEZNANY';
  return null;
}
