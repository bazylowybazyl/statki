// src/game/systemEntry.js
//
// START GRACZA W UKŁADZIE BEZ DOMU (2026-11-24, reguła `uklady-gwiezdne`): Atlas wchodzi do układu tak, jak wejdzie
// ze strefy międzygwiezdnej. GRANICA UKŁADU (2026-11-25, `radius` podany): na okręgu granicy minus margines wejścia,
// pod kątem ku Słońcu w strefie (gracz „przylatuje z rdzenia”) albo podanym (`angle`), kurs na gwiazdę. Bez `radius` —
// dawny róg świata (`worldEntryFromJump`, demo i stare wywołania).
// Moduł czysty (bez DOM i three) — strona i testy node.

import { JUMP_CORNERS, worldEntryFromJump, worldEntryAtAngle, cornerAngle } from './sector/sectorZone.js';

/**
 * Róg świata (indeks `JUMP_CORNERS`) zwrócony ku punktowi (toX, toY) strefy — domyślnie ku Słońcu (0, 0).
 * `sector` — `{ x, y }` układu w strefie (ly; osie jak gra: x w prawo, y w dół). Brak położenia → 0 (NE).
 */
export function entryCornerToward(sector, toX = 0, toY = 0) {
  const x = Number(sector?.x);
  const y = Number(sector?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
  const dx = toX - x;
  const dy = toY - y;
  if (dx * dx + dy * dy < 1e-12) return 0;
  let best = 0;
  let bestDot = -Infinity;
  for (let i = 0; i < JUMP_CORNERS.length; i++) {
    const c = JUMP_CORNERS[i];
    const dot = c.dx * dx + c.dy * dy;
    if (dot > bestDot) { bestDot = dot; best = i; }
  }
  return best;
}

/** Kąt θ wokół gwiazdy układu (osie gry, y w dół) ku punktowi (toX, toY) strefy — domyślnie ku Słońcu; brak położenia → róg NE. */
export function entryAngleToward(sector, toX = 0, toY = 0) {
  const x = Number(sector?.x);
  const y = Number(sector?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return cornerAngle(0);
  const dx = toX - x;
  const dy = toY - y;
  if (dx * dx + dy * dy < 1e-12) return cornerAngle(0);
  return Math.atan2(dy, dx);
}

/**
 * Miejsce startu w układzie bez domu: { x, y, angle, corner, key, theta } w świecie gry (gwiazda w `sunX`, `sunY`,
 * pudło świata o połowie boku `worldHalf`). `angle` — kurs gry (atan2(dy, dx), y w dół) na gwiazdę. Z `radius`
 * (granica minus margines wejścia) — na okręgu pod kątem `theta` (podany, z rogu `corner` albo ku Słońcu z
 * `system.sector`); bez — róg świata (`corner` wymuszony albo róg ku Słońcu).
 */
export function systemEntrySpawn(system, { sunX, sunY, worldHalf, corner = null, margin = 250_000, radius = null, theta = null } = {}) {
  if (Number(radius) > 0) {
    const th = Number.isFinite(theta) ? theta
      : Number.isInteger(corner) && corner >= 0 && corner < JUMP_CORNERS.length ? cornerAngle(corner)
        : entryAngleToward(system?.sector);
    const e = worldEntryAtAngle(th, th + Math.PI, Number(radius));
    return { x: sunX + e.x, y: sunY + e.y, angle: e.heading, corner: null, key: 'GRANICA', theta: th };
  }
  const c = Number.isInteger(corner) && corner >= 0 && corner < JUMP_CORNERS.length
    ? corner
    : entryCornerToward(system?.sector);
  const half = Number(worldHalf) > margin * 2 ? Number(worldHalf) : margin * 4;
  const e = worldEntryFromJump(c, half, margin);
  return { x: sunX + e.x, y: sunY + e.y, angle: e.heading, corner: c, key: e.corner };
}
