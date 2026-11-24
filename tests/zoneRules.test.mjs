// Strefa w grze (etap 1A): punkty skoku w świecie układu (rogi), warunki wylotu i skoku, róg ku celowi trasy
// (src/game/zone/zoneRules.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSector } from '../src/game/sector/sectorGen.js';
import { worldEntryFromJump } from '../src/game/sector/sectorZone.js';
import { systemEntrySpawn } from '../src/game/systemEntry.js';
import {
  worldJumpPoints, worldJumpCornerAt, nearestWorldJumpPoint, routeCornerToward, departBlockReason, arriveBlockReason, ZONE_RULES
} from '../src/game/zone/zoneRules.js';

const sector = generateSector({ seed: 1 });
const HALF = 6e6;

test('punkty skoku świata = rogi wejścia (systemEntrySpawn), strefa 60 tys. j.', () => {
  const pts = worldJumpPoints(6e6, 6e6, HALF);
  assert.equal(pts.length, 4);
  for (const p of pts) {
    const s = systemEntrySpawn({ sector: null }, { sunX: 6e6, sunY: 6e6, worldHalf: HALF, corner: p.corner });
    assert.equal(p.x, s.x);
    assert.equal(p.y, s.y);
    const e = worldEntryFromJump(p.corner, HALF);
    assert.equal(p.heading, e.heading);
  }
  const ne = pts[0];
  assert.equal(worldJumpCornerAt(pts, ne.x + 59000, ne.y), 0);
  assert.equal(worldJumpCornerAt(pts, ne.x + 61000, ne.y), -1);
  assert.equal(worldJumpCornerAt(pts, 6e6, 6e6), -1);
  const n = nearestWorldJumpPoint(pts, ne.x + 1000, ne.y);
  assert.equal(n.corner, 0);
  assert.ok(Math.abs(n.dist - 1000) < 1e-6);
  assert.equal(ZONE_RULES.jumpZoneRadius, 60000);
});

test('róg ku celowi trasy', () => {
  const sol = sector.byId.get('sol');
  const target = { x: sol.x + 5, y: sol.y - 5 };   // NE na mapie (y w dół)
  assert.equal(routeCornerToward(sol, target), 0);
  assert.equal(routeCornerToward(sol, { x: sol.x - 5, y: sol.y + 5 }), 2);
});

test('warunki wylotu i skoku: pierwszy powód odmowy', () => {
  const ok = { atJumpPoint: true, stableFlight: true, massLocked: false, campaign: false, transition: false };
  assert.equal(departBlockReason(ok), null);
  assert.match(departBlockReason({ ...ok, atJumpPoint: false }), /PUNKCIE SKOKU/);
  assert.match(departBlockReason({ ...ok, campaign: true }), /KAMPANII/);
  assert.match(departBlockReason({ ...ok, massLocked: true }), /BLOKADA MASY/);
  assert.match(departBlockReason({ ...ok, stableFlight: false }), /ZWYKŁYM LOCIE/);
  assert.equal(arriveBlockReason({ atJumpPoint: true, level: 1 }), null);
  assert.match(arriveBlockReason({ atJumpPoint: true, level: 0 }), /NIEZNANY/);
  assert.match(arriveBlockReason({ atJumpPoint: false, level: 3 }), /PUNKCIE SKOKU/);
});

test('strona pustki: VOID_SYSTEM poza rejestrem, adres ?strefa=1', async () => {
  const { VOID_SYSTEM, VOID_SYSTEM_ID, isVoidPageSearch, getStarSystem, allStarSystems } = await import('../src/data/starSystems.js');
  assert.equal(VOID_SYSTEM.id, VOID_SYSTEM_ID);
  assert.equal(VOID_SYSTEM.planets.length, 0);
  assert.equal(VOID_SYSTEM.belts.length, 0);
  assert.equal(VOID_SYSTEM.handmade, false);
  assert.ok(VOID_SYSTEM.star.hidden);
  assert.equal(getStarSystem(VOID_SYSTEM_ID), null);
  assert.ok(!Object.prototype.hasOwnProperty.call(allStarSystems(), VOID_SYSTEM_ID));
  assert.ok(isVoidPageSearch('?strefa=1&wczytaj=1'));
  assert.ok(!isVoidPageSearch('?uklad=sol'));
});
