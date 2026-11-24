// src/game/systemEntry.js
//
// START GRACZA W UKŁADZIE BEZ DOMU (2026-11-24, reguła `uklady-gwiezdne`): Atlas wchodzi do układu tak, jak wejdzie
// z punktu skoku strefy międzygwiezdnej — w rogu świata (`worldEntryFromJump`, `src/game/sector/sectorZone.js`),
// z kursem na gwiazdę. Dopóki strefa nie jest w grze, róg wybiera kierunek ze strefy ku Słońcu (gracz „przylatuje
// z rdzenia”); gdy zapis gracza zacznie nieść róg wejścia, wołający poda go wprost (`corner`).
// Moduł czysty (bez DOM i three) — strona i testy node.

import { JUMP_CORNERS, worldEntryFromJump } from './sector/sectorZone.js';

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

/**
 * Miejsce startu w układzie bez domu: { x, y, angle, corner, key } w świecie gry (gwiazda w `sunX`, `sunY`, pudło
 * świata o połowie boku `worldHalf`). `angle` — kurs gry (atan2(dy, dx), y w dół) na gwiazdę. `corner` — wymuszony
 * róg (0…3); bez niego — róg ku Słońcu z `system.sector`.
 */
export function systemEntrySpawn(system, { sunX, sunY, worldHalf, corner = null, margin = 250_000 } = {}) {
  const c = Number.isInteger(corner) && corner >= 0 && corner < JUMP_CORNERS.length
    ? corner
    : entryCornerToward(system?.sector);
  const half = Number(worldHalf) > margin * 2 ? Number(worldHalf) : margin * 4;
  const e = worldEntryFromJump(c, half, margin);
  return { x: sunX + e.x, y: sunY + e.y, angle: e.heading, corner: c, key: e.corner };
}
