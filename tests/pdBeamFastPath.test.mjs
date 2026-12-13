import test from 'node:test';
import assert from 'node:assert/strict';

import { createPdBeamHit, resolvePdBeamHit } from '../src/game/pdBeamFastPath.js';

// ---------------------------------------------------------------------------
// Moduł: test samego celu

function deps(overrides = {}) {
  return {
    shieldRayEnter: () => -1,
    sweepImpact: null,
    hullRadius: (e) => e.radius,
    playerShip: null,
    ...overrides
  };
}

test('tarcza celu: wiązka kończy się na wejściu w obrys tarczy', () => {
  const out = createPdBeamHit();
  const target = { x: 500, y: 0, radius: 30, hp: 10, maxHp: 10 };
  resolvePdBeamHit(out, 0, 0, 1, 0, 1000, target, deps({ shieldRayEnter: () => 400 }));
  assert.equal(out.entity, target);
  assert.equal(out.shield, true);
  assert.equal(out.kind, 'npc');
  assert.ok(Math.abs(out.dist - 400) < 1e-9, `dist ${out.dist}`);
});

test('kadłub na belkach: sweep dostaje odcinek przycięty do okręgu kadłuba', () => {
  const out = createPdBeamHit();
  const target = { x: 600, y: 0, radius: 50, hp: 10, maxHp: 10, beamHull: {} };
  let seen = null;
  const sweepImpact = (e, x0, y0, x1, y1, r) => { seen = [x0, y0, x1, y1, r]; return { t: 0.25 }; };
  resolvePdBeamHit(out, 0, 0, 1, 0, 1000, target, deps({ sweepImpact }));
  assert.deepEqual(seen, [550, 0, 650, 0, 0], 'sweep po odcinku nad kadłubem');
  assert.equal(out.entity, target);
  assert.equal('shard' in out, false, 'wynik bez heksa (kadłuby tylko na belkach)');
  assert.equal(out.shield, false);
  assert.ok(Math.abs(out.dist - 575) < 1e-9);
});

test('kadłub na belkach bez trafionego węzła = pudło do pełnego zasięgu', () => {
  const out = createPdBeamHit();
  const target = { x: 600, y: 0, radius: 50, beamHull: {} };
  resolvePdBeamHit(out, 0, 0, 1, 0, 1000, target, deps({ sweepImpact: () => null }));
  assert.equal(out.entity, null);
  assert.equal(out.dist, 1000);
});

test('myśliwiec bez siatki: okrąg kadłuba; gracz dostaje klasę player', () => {
  const out = createPdBeamHit();
  const fighter = { x: 300, y: 10, radius: 20, hp: 5, maxHp: 5, fighter: true };
  resolvePdBeamHit(out, 0, 0, 1, 0, 1000, fighter, deps());
  assert.equal(out.entity, fighter);
  assert.equal(out.kind, 'npc');
  assert.ok(out.dist > 280 && out.dist < 300);

  const player = { pos: { x: 200, y: 0 }, radius: 40 };
  resolvePdBeamHit(out, 0, 0, 1, 0, 1000, player, deps({ playerShip: player }));
  assert.equal(out.kind, 'player');
});

test('cel poza zasięgiem, za lufą, obok wiązki albo martwy = pudło', () => {
  const out = createPdBeamHit();
  const d = deps();
  for (const target of [
    { x: 2000, y: 0, radius: 20 },
    { x: -300, y: 0, radius: 20 },
    { x: 500, y: 200, radius: 20 },
    { x: 500, y: 0, radius: 20, dead: true }
  ]) {
    resolvePdBeamHit(out, 0, 0, 1, 0, 1000, target, d);
    assert.equal(out.entity, null, JSON.stringify(target));
    assert.equal(out.dist, 1000);
  }
});

test('rakieta jako cel (2026-10-12): wiązka w tolerancji kierunku trafia rakietę — kind rocket, bez skanu kadłubów', () => {
  const out = createPdBeamHit();
  const rocket = { type: 'rocket', x: 300, y: 0, r: 2, life: 1 };
  resolvePdBeamHit(out, 0, 0, 1, 0, 1000, rocket, deps());
  assert.equal(out.entity, rocket);
  assert.equal(out.kind, 'rocket');
  assert.ok(Math.abs(out.dist - 300) < 1e-9);
  // Zastępnik rakiety 3D (rocketSystem3D.syncThreats) — ta sama ścieżka; 0,08 rad obok osi wiązki = w tolerancji.
  const r3d = { type: 'rocket', rocket3d: true, x: 500, y: 40, r: 4, life: 1, dead: false };
  resolvePdBeamHit(out, 0, 0, 1, 0, 1000, r3d, deps());
  assert.equal(out.entity, r3d);
});

test('rakieta jako cel: poza tolerancją kierunku, za lufą, poza zasięgiem albo już zestrzelona — pudło', () => {
  const out = createPdBeamHit();
  for (const target of [
    { type: 'rocket', x: 300, y: 60, r: 2, life: 1 },     // 0,2 rad obok
    { type: 'rocket', x: -300, y: 0, r: 2, life: 1 },     // za lufą
    { type: 'rocket', x: 1300, y: 0, r: 2, life: 1 },     // dalej niż zasięg
    { type: 'rocket', x: 300, y: 0, r: 2, life: -1 },     // zestrzelona
    { type: 'rocket', rocket3d: true, x: 300, y: 0, r: 2, life: 1, dead: true }
  ]) {
    resolvePdBeamHit(out, 0, 0, 1, 0, 1000, target, deps());
    assert.equal(out.entity, null, JSON.stringify(target));
    assert.equal(out.dist, 1000);
  }
});

// ---------------------------------------------------------------------------
// Okablowanie: AI podaje cel PD

test('AI podaje cel PD przy strzale obrony punktowej', async () => {
  const { readFileSync } = await import('node:fs');
  const ai = readFileSync(new URL('../src/ai/capitalAI.js', import.meta.url), 'utf8');
  assert.match(ai, /opts\.pdTarget = weapon\.pd \? bestTarget : null;/);
});
