// src/game/zone/zoneRules.js
//
// STREFA W GRZE — zasady styku układ ↔ strefa po stronie świata układu (SPEC P1, P2, P3; docs/PLAN-mapa-gwiezdna.md):
//  - PUNKTY SKOKU W ŚWIECIE = rogi świata układu (`worldEntryFromJump`, ten sam punkt co wejście z punktu skoku strefy),
//    strefa punktu = okrąg `jumpZoneRadius` (60 tys. j.) — znaczniki w HUD-zie, CIC i na radarze;
//  - warunki wylotu (zwykły lot, bez blokady masy, poza kampanią, przejście nietrwające) — pierwszy powód odmowy;
//  - róg zwrócony ku celowi trasy („WYZNACZ KURS” → TRAVEL TO prowadzi do tego rogu).
// Moduł czysty (bez DOM): strona i testy node.

import { JUMP_CORNERS, worldEntryFromJump } from '../sector/sectorZone.js';
import { entryCornerToward } from '../systemEntry.js';

export const ZONE_RULES = Object.freeze({
  /** Strefa punktu skoku w świecie układu [j.] — okrąg wokół rogu wejścia. */
  jumpZoneRadius: 60000,
  /** Margines rogu od brzegu świata [j.] (jak `systemEntrySpawn`). */
  cornerMargin: 250000,
  /** Blokada masy [km] (opis komunikatu; promień liczy gra — HYPERCRUISE_TUNE.massLockRange). */
  massLockKm: 12,
  /** Ucieczka z bitwy: żaden wróg bliżej niż tyle [j.] (etap 2). */
  disengageRange: 30000
});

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
 * Powód odmowy wylotu z układu (tekst komunikatu HUD) albo null — wylot dozwolony. `f`: { transition (trwa
 * przejście), atJumpPoint, campaign (kampania aktywna i nieukończona), stableFlight (zwykły lot: bez warpa, rampy,
 * hipercruise'u, kina), massLocked, dead, split (podzielony ekran) }.
 */
export function departBlockReason(f) {
  if (f.transition) return 'SKOK W STREFĘ: TRWA PRZEJŚCIE';
  if (f.dead) return 'SKOK W STREFĘ: OKRĘT ZNISZCZONY';
  if (f.split) return 'SKOK W STREFĘ: NIEDOSTĘPNY NA PODZIELONYM EKRANIE';
  if (f.campaign) return 'SKOK W STREFĘ: NIEDOSTĘPNY W TRAKCIE KAMPANII';
  if (!f.atJumpPoint) return 'SKOK W STREFĘ: TYLKO W PUNKCIE SKOKU (ROGI ŚWIATA — CIC, RADAR)';
  if (!f.stableFlight) return 'SKOK W STREFĘ: TYLKO W ZWYKŁYM LOCIE (BEZ WARPA I HIPERCRUISE)';
  if (f.massLocked) return `SKOK W STREFĘ: BLOKADA MASY — WRÓG BLIŻEJ NIŻ ${ZONE_RULES.massLockKm} KM`;
  return null;
}

/** Powód odmowy skoku ze strefy do układu albo null. `f`: { transition, atJumpPoint, level (eksploracja celu) }. */
export function arriveBlockReason(f) {
  if (f.transition) return 'SKOK: TRWA PRZEJŚCIE';
  if (!f.atJumpPoint) return 'SKOK: TYLKO W PUNKCIE SKOKU UKŁADU (NE / NW / SW / SE NA OKRĘGU STUDNI)';
  if (!(f.level >= 1)) return 'SKOK: UKŁAD NIEZNANY';
  return null;
}
