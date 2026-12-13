// ============================================================
// NOWA GRA — MAPA UKŁADU SŁONECZNEGO (moduł czysty). Te same stałe i rachunek co stara gra (`makeSolarPlanets`,
// `computeWorldDiameter`, `alignWorldToCenter` w tagu `checkpoint-stara-gra-2026-12-13`): `buildSystemMap` z pasem
// z `BELT_DEFINITIONS`, skalą planet `DEFAULT_PLANET_SCALE`, kątami z ziarna świata — żeby ruch statków (ruch v2) dało się
// podpiąć później bez zmian w danych. Słońce w środku świata (WORLD.w / 2).
// Ziarno: `?ziarno=` albo stałe ZIARNO_STARTU (krok 1 nie ma zapisu — świat ma być powtarzalny dla zrzutów i ocen).
// ============================================================
import { buildSystemMap, SYSTEM_MAP_CONSTANTS, systemMapAngleForSeed, normalizeWorldSeed } from '../data/systemMap.js';
import { BELT_DEFINITIONS, getOutermostBeltEdgeAu } from '../data/asteroidTypes.js';
import { DEFAULT_PLANET_SCALE } from '../config/constants.js';
import { SOL_SYSTEM } from '../data/starSystems.js';
import { computeHaloRingLayout } from '../3d/haloRing/haloRingLayout.js';

export const ZIARNO_STARTU = 20261213;

/** Ziarno świata z adresu (`?ziarno=`) albo stałe. */
export function ziarnoZAdresu(search = '') {
  let v = null;
  try { v = new URLSearchParams(String(search || '')).get('ziarno'); } catch { v = null; }
  const n = v != null ? normalizeWorldSeed(v) : null;
  return n ?? ZIARNO_STARTU;
}

/** Układ Sol: { SUN, planets, auInWorldUnits, worldSize, seed }. Planety z x, y (układ gry, y w dół). */
export function zbudujUklad(seed = ZIARNO_STARTU) {
  const beltEdge = getOutermostBeltEdgeAu(BELT_DEFINITIONS);
  const sunR = SOL_SYSTEM.star.r;
  const { auInWorldUnits, planets } = buildSystemMap(beltEdge, {
    planets: SOL_SYSTEM.planets, planetScale: DEFAULT_PLANET_SCALE, sunRadius: sunR, angleFor: systemMapAngleForSeed(seed)
  });
  const maxAu = planets.map((p) => p.orbitAU).filter(Number.isFinite).reduce((m, v) => Math.max(m, v), 0);
  const worldSize = Math.max(SYSTEM_MAP_CONSTANTS.worldTargetDiameter, (Math.max(maxAu, beltEdge) + SYSTEM_MAP_CONSTANTS.safetyMarginAu) * auInWorldUnits * 2);
  const SUN = {
    x: worldSize / 2, y: worldSize / 2, r: sunR, label: SOL_SYSTEM.label,
    color: { ...SOL_SYSTEM.star.color },
    corona: { rays: 72, jitter: 0.35, length: 0.85, pulse: 0.22, haze: 2.8 },
    seed: 93731
  };
  for (const p of planets) {
    if (p.baseR == null) p.baseR = p.r;
    p.x = SUN.x + Math.cos(p.angle) * p.orbitRadius;
    p.y = SUN.y + Math.sin(p.angle) * p.orbitRadius;
    p.label = p.name.charAt(0).toUpperCase() + p.name.slice(1);
  }
  return { SUN, planets, auInWorldUnits, worldSize, seed };
}

/**
 * Miejsce startu (układ gry): punkt na zewnątrz ringu „Halo” Ziemi, `odstep` j. za zewnętrzną krawędzią pasa
 * wojskowego, po stronie Słońca (ring i oświetlona półkula w kadrze). Zwraca { x, y, kierunekX, kierunekY, ringR }
 * — kierunek od Ziemi do punktu (jednostkowy, układ gry).
 */
export function miejsceStartu(uklad, odstep = 2600) {
  const e = uklad.planets.find((p) => p.id === 'earth');
  const L = computeHaloRingLayout(e);
  let dx = uklad.SUN.x - e.x, dy = uklad.SUN.y - e.y;
  const l = Math.sqrt(dx * dx + dy * dy) || 1; dx /= l; dy /= l;
  const r = L.outerRadius + odstep;
  return { x: e.x + dx * r, y: e.y + dy * r, kierunekX: dx, kierunekY: dy, ringR: L.outerRadius, ziemia: e };
}
