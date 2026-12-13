import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  createBulletStepBounds,
  computeBulletStepBounds,
  filterCirclesTouchingBounds,
  stationCollisionRadius
} from '../src/game/bulletStepFilters.js';
import { BeltGiants } from '../src/game/asteroidBeltGiants.js';

// ---------------------------------------------------------------------------
// Stacje i platformy: raz na krok, tylko te w pudle chmury pocisków

test('stacja poza pudłem pocisków nie trafia na listę kroku, ta w pudle tak', () => {
  const bullets = [
    { x: 0, y: 0, vx: 1200, vy: 0, r: 2 },
    { x: 500, y: 300, vx: 0, vy: -600, r: 4 }
  ];
  const bounds = computeBulletStepBounds(bullets, 1 / 120, createBulletStepBounds());
  assert.equal(bounds.count, 2);
  assert.equal(bounds.minX, 10, 'pozycja PO kroku: x + vx·dt');
  assert.equal(bounds.maxX, 500);
  assert.equal(bounds.maxY, 300 - 5, 'pozycja PO kroku: y + vy·dt');
  assert.equal(bounds.maxR, 4);

  const near = { name: 'near', x: 700, y: 100, hitR: 250 };
  const far = { name: 'far', x: 40000, y: -9000, hitR: 900 };
  const corner = { name: 'corner', x: -300, y: -300, r: 430 };
  const out = [];
  const n = filterCirclesTouchingBounds([far, near, corner], bounds, stationCollisionRadius, out);
  assert.equal(n, 2);
  assert.deepEqual(out.map((s) => s.name), ['near', 'corner'], 'kolejność zachowana');
});

test('bez skończonego promienia (stacja albo pocisk) filtr niczego nie odrzuca — jak stara pętla', () => {
  const bounds = computeBulletStepBounds([{ x: 0, y: 0, vx: 0, vy: 0, r: 2 }], 1 / 120, createBulletStepBounds());
  const odd = { x: 99999, y: 99999 };
  assert.deepEqual(filterCirclesTouchingBounds([odd], bounds, stationCollisionRadius, []), 1);
  const noR = computeBulletStepBounds([{ x: 0, y: 0, vx: 0, vy: 0 }], 1 / 120, createBulletStepBounds());
  assert.equal(noR.maxR, Infinity);
  assert.equal(filterCirclesTouchingBounds([{ x: 1e6, y: 1e6, hitR: 10 }], noR, stationCollisionRadius, []), 1);
  const empty = computeBulletStepBounds([], 1 / 120, createBulletStepBounds());
  assert.equal(filterCirclesTouchingBounds([{ x: 0, y: 0, hitR: 10 }], empty, stationCollisionRadius, []), 0);
});

// ---------------------------------------------------------------------------
// Olbrzymy pasa (zadanie 21 — stare pole z raycastem skał usunięte): pocisk pyta
// o skałę tylko przy gotowej siatce, najpierw obrys, potem jedna próbka SDF.

test('pointBlocked: poza obrysem olbrzyma bez próbki SDF', () => {
  const giants = new BeltGiants({ field: null, sites: [{ id: 'arch', seed: 1, x: 0, y: 0 }] });
  let samples = 0;
  let inside = false;
  giants.entries[0].giant = {
    ready: true,
    containsWorld: () => inside,
    sampleWorld: () => { samples++; return -100; }
  };
  assert.equal(giants.pointBlocked(50000, 0), false);
  assert.equal(samples, 0, 'poza obrysem bez próbkowania siatki');
  inside = true;
  assert.equal(giants.pointBlocked(10, 0), true);
  assert.equal(samples, 1);
  giants.entries[0].giant.ready = false;
  assert.equal(giants.pointBlocked(10, 0), false, 'siatka w budowie — pocisk leci');
});

// ---------------------------------------------------------------------------
// Tarcza bez alokacji; sweep heksów tylko do wejścia w tarczę / najlepszego t

test('kąt tarczy liczony z dwóch liczb, bez obiektu pozycji', () => {
  const src = readFileSync(new URL('../shieldSystem.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /getEntityPos\(/);
  const angle = src.slice(src.indexOf('export function shieldGridAngleTowards'), src.indexOf('export function getEntityShieldRadiusTowards'));
  assert.match(angle, /getEntityPosX\(entity\)/);
  assert.doesNotMatch(angle, /\{ x:|\{x:/);
});

test('sweep po odcinku [0, limit] znajduje ten sam węzeł co pełny, gdy leży przed limitem', async () => {
  // Kadłub na belkach (HullBodies.sweep — wynik we współdzielonym hullSweepResult, więc t i węzeł
  // pełnego sweepu kopiujemy przed skróconym).
  globalThis.window = globalThis.window || {};
  window.wrecks = window.wrecks || [];
  const { HullBodies } = await import('../src/game/hullBodies.js');
  const { makeHullTarget } = await import('./helpers/beamShotHarness.mjs');
  const e = makeHullTarget('kadłub', { x: 0, y: 0, angle: 0.3, width: 160, height: 60 });
  try {
    let checked = 0;
    for (let k = 0; k < 40; k++) {
      const y = -40 + k * 2;
      const x0 = -200, y0 = y, x1 = 200, y1 = y + 15;
      const full = HullBodies.sweep(e, x0, y0, x1, y1, 2);
      const fullT = full ? full.t : -1;
      const fullNode = full ? full.node : -1;
      for (const limit of [0.2, 0.45, 0.7]) {
        const part = HullBodies.sweep(e, x0, y0, x0 + (x1 - x0) * limit, y0 + (y1 - y0) * limit, 2);
        if (fullT >= 0 && fullT < limit) {
          assert.ok(part, `k=${k} limit=${limit}: skrócony sweep zgubił węzeł`);
          assert.ok(Math.abs(part.t * limit - fullT) < 1e-9, `k=${k}: t ${part.t * limit} ≠ ${fullT}`);
          assert.equal(part.node, fullNode);
          checked++;
        } else if (part) {
          assert.ok(part.t * limit >= fullT - 1e-9 || fullT < 0, `k=${k}: skrócony sweep trafił wcześniej niż pełny`);
        }
      }
    }
    assert.ok(checked > 10, `za mało przypadków porównania: ${checked}`);
  } finally {
    HullBodies.release(e);
  }
});
