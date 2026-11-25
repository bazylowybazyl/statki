// Strefa w grze (etap 1A): punkty skoku w świecie układu (rogi), warunki wylotu i skoku, róg ku celowi trasy
// (src/game/zone/zoneRules.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSector } from '../src/game/sector/sectorGen.js';
import { worldEntryFromJump, cornerAngle, headingAcross, zoneExitAtAngle, ZONE } from '../src/game/sector/sectorZone.js';
import { systemEntrySpawn } from '../src/game/systemEntry.js';
import {
  worldJumpPoints, worldJumpCornerAt, nearestWorldJumpPoint, routeCornerToward, departBlockReason, arriveBlockReason, ZONE_RULES,
  systemBoundaryRadius, boundaryProbe, clampToBoundary, systemBoundaryEntry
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

test('granica zamknięta i wejście: pierwszy powód (warunki twarde; hipercruise i warp granicy nie zamykają)', () => {
  const ok = { massLocked: false, campaign: false, transition: false };
  assert.equal(departBlockReason(ok), null);
  assert.match(departBlockReason({ ...ok, campaign: true }), /ZAMKNIĘTA — KAMPANIA/);
  assert.match(departBlockReason({ ...ok, massLocked: true }), /ZAMKNIĘTA — BLOKADA MASY/);
  assert.match(departBlockReason({ ...ok, split: true }), /PODZIELONY EKRAN/);
  assert.match(departBlockReason({ ...ok, cinematic: true }), /SCENA FABUŁY/);
  assert.match(departBlockReason({ ...ok, rts: true }), /RTS/);
  assert.match(departBlockReason({ ...ok, dead: true, massLocked: true }), /ZNISZCZONY/);
  assert.equal(departBlockReason({ ...ok, stableFlight: false, atJumpPoint: false }), null, 'dawne pola bez znaczenia');
  assert.equal(arriveBlockReason({ level: 1 }), null);
  assert.match(arriveBlockReason({ level: 0 }), /NIEZNANY/);
  assert.match(arriveBlockReason({ level: 3, transition: true }), /TRWA/);
});

test('granica układu: promień w zacisku krawędzi świata, sonda, miękka ściana, wejście pod kątem z odbiciem kursu', () => {
  // Układ Słoneczny: AU 42 253,5 j., zacisk krawędzi 2 AU → granica 6 mln − 84,5 tys. − 15 tys. ≈ 5,90 mln
  const au = 42253.52112676056;
  const R = systemBoundaryRadius(6e6, 2 * au);
  assert.ok(Math.abs(R - (6e6 - 2 * au - ZONE_RULES.boundaryInset)) < 1e-6);
  assert.ok(R > 140 * au - 20000 && R < 140 * au, 'w rzadkim dysku rozproszonym, przed krawędzią 140 AU');
  const o = boundaryProbe(6e6 + R, 6e6, 300, 40, 6e6, 6e6, {});
  assert.ok(Math.abs(o.dist - R) < 1e-6 && Math.abs(o.vr - 300) < 1e-9 && Math.abs(o.theta) < 1e-12);
  // ściana: położenie na okrąg, prędkość na zewnątrz wygaszona, styczna zostaje
  const pos = { x: 6e6 + R + 5000, y: 6e6 };
  const vel = { x: 400, y: 70 };
  assert.equal(clampToBoundary(pos, vel, 6e6, 6e6, R), true);
  assert.ok(Math.abs(pos.x - (6e6 + R)) < 1e-6 && Math.abs(pos.y - 6e6) < 1e-6);
  assert.ok(Math.abs(vel.x) < 1e-9 && vel.y === 70);
  const inside = { x: 6e6 + R - 10, y: 6e6 };
  assert.equal(clampToBoundary(inside, { x: 1, y: 0 }, 6e6, 6e6, R), false);
  // ruch do środka za okręgiem — położenie przycięte, prędkość bez zmian
  const v2 = { x: -50, y: 0 };
  clampToBoundary({ x: 6e6 + R + 10, y: 6e6 }, v2, 6e6, 6e6, R);
  assert.equal(v2.x, -50);
  // wejście pod kątem θ: entryMargin w głąb, kurs do środka (odbity, gdy prowadził na zewnątrz)
  const th = cornerAngle(2);
  const e = systemBoundaryEntry(th, th + Math.PI + 0.4, 6e6, 6e6, R);
  assert.ok(Math.abs(Math.hypot(e.x - 6e6, e.y - 6e6) - (R - ZONE_RULES.entryMargin)) < 1e-6);
  assert.ok(Math.abs(Math.atan2(e.y - 6e6, e.x - 6e6) - th) < 1e-9);
  assert.ok(Math.abs(e.angle - (th + Math.PI + 0.4 - 2 * Math.PI)) < 1e-9 || Math.abs(Math.cos(e.angle - (th + Math.PI + 0.4)) - 1) < 1e-9, 'kurs do środka bez zmian');
  const e2 = systemBoundaryEntry(th, th + 0.2, 6e6, 6e6, R);
  assert.ok(Math.cos(e2.angle - th) <= 1e-9, 'kurs na zewnątrz odbity do środka');
  assert.ok(Math.abs(Math.sin(e2.angle - th) - Math.sin(0.2)) < 1e-9, 'składowa styczna bez zmian');
});

test('funkcje kąta sektora: kąt rogu, odbicie kursu, wyjście do strefy pod tym samym kątem', () => {
  assert.ok(Math.abs(cornerAngle(0) + Math.PI / 4) < 1e-12);
  assert.ok(Math.abs(cornerAngle(2) - 3 * Math.PI / 4) < 1e-12);
  assert.ok(Math.abs(headingAcross(0.3, 0, 1) - 0.3) < 1e-12, 'na zewnątrz — bez zmian');
  assert.ok(Math.abs(headingAcross(Math.PI - 0.3, 0, 1) - 0.3) < 1e-12, 'do środka → odbity');
  assert.ok(Math.abs(headingAcross(0.3, 0, -1) - (Math.PI - 0.3)) < 1e-12);
  const sys = sector.byId.get('tau-ceti');
  const o = zoneExitAtAngle(sys, cornerAngle(3), cornerAngle(3) + Math.PI);
  assert.ok(Math.abs(Math.hypot(o.x - sys.x, o.y - sys.y) - (ZONE.jumpRadius + ZONE.exitOffset)) < 1e-12);
  assert.ok(Math.abs(Math.cos(o.heading - cornerAngle(3)) - 1) < 1e-12, 'prosto do środka → prosto na zewnątrz');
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
