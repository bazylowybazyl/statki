// Pasy układu gwiezdnego (src/data/systemBelts.js): Słońce — ręczne BELT_DEFINITIONS, układ z sektora — pierścienie
// z wpisu rejestru; pole pasa (AsteroidBeltField) i świat pasa (BeltWorld → fieldArgs do renderu) biorą je wprost.
// Planety z opisem generatora w grze (src/3d/planetGenGame.js — genPlanetDesc).
import test from 'node:test';
import assert from 'node:assert/strict';
import { systemBeltDefinitions, systemBeltOfKind } from '../src/data/systemBelts.js';
import { BELT_DEFINITIONS, getOutermostBeltEdgeAu } from '../src/data/asteroidTypes.js';
import { SOL_SYSTEM, allStarSystems, getStarSystem } from '../src/data/starSystems.js';
import { AsteroidBeltField } from '../src/game/asteroidBeltField.js';
import { genPlanetDesc } from '../src/3d/planetGenGame.js';

test('Słońce: definicje ręczne; układy z sektora: pierścienie z wpisu w skali Słońca', () => {
  assert.equal(systemBeltDefinitions(SOL_SYSTEM), BELT_DEFINITIONS);
  assert.equal(systemBeltDefinitions(null), BELT_DEFINITIONS);
  const solEdge = getOutermostBeltEdgeAu(BELT_DEFINITIONS);
  let rock = 0;
  let ice = 0;
  for (const sys of Object.values(allStarSystems())) {
    if (sys.handmade) continue;
    const defs = systemBeltDefinitions(sys);
    assert.equal(defs.length, sys.belts.length, `${sys.id}: pasy`);
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      assert.equal(d.id, sys.belts[i].id);
      assert.equal(d.shape, 'ring');
      assert.ok(d.innerAU > 0 && d.outerAU > d.innerAU && d.outerAU <= solEdge, `${sys.id}/${d.id}: ${d.innerAU}–${d.outerAU} w skali Słońca`);
      assert.ok(!['main', 'kuiper', 'nea'].includes(d.id), 'id pasów Słońca nie wchodzą do układów z sektora');
      assert.ok(Array.isArray(d.types) && d.types.length && d.types[0].ore);
      if (d.kind === 'ice') { ice++; assert.equal(d.ice, 1); } else rock++;
    }
    const first = systemBeltOfKind(defs, 'asteroid');
    assert.equal(first, defs.find((d) => d.kind === 'asteroid') || null);
  }
  assert.ok(rock > 20 && ice > 20, `pasy skalne ${rock}, lodowe ${ice}`);
});

test('pole pasa układu z sektora: regiony z wpisu, gęstość w pasie, zero poza nim', () => {
  const sys = Object.values(allStarSystems()).find((s) => !s.handmade && s.belts.some((b) => b.kind === 'asteroid'));
  const defs = systemBeltDefinitions(sys);
  const au = 42253.52;
  const sun = 6e6;
  const field = new AsteroidBeltField({ planets: [], sunX: sun, sunY: sun, auToWorld: au, beltDefs: defs });
  const ids = new Set(field.regions.map((r) => r.beltId));
  for (const d of defs) assert.ok(ids.has(d.id), `region ${d.id}`);
  assert.ok(!ids.has('main') && !ids.has('greeks'), 'bez regionów Słońca');
  const belt = systemBeltOfKind(defs, 'asteroid');
  const mid = (belt.innerAU + belt.outerAU) / 2 * au;
  const inside = field.densityAt(sun + mid, sun);
  const outside = field.densityAt(sun + (belt.outerAU + 6) * au, sun);
  assert.ok(inside > 0, `gęstość w pasie ${inside}`);
  assert.equal(outside, 0);
});

test('planeta z opisem generatora: rodzaj i ziarno z danych gry, planety Słońca bez opisu', () => {
  const sys = getStarSystem('alfa-centauri');
  const p = sys.planets[0];
  assert.deepEqual(genPlanetDesc({ id: p.id, baseR: p.baseR, gen: { type: p.type, seed: p.seed } }), { type: p.type, seed: p.seed, r: p.baseR });
  assert.equal(genPlanetDesc({ id: 'earth', type: 'terran' }), null, 'planeta Słońca (bez gen) — mapy z plików');
  assert.equal(genPlanetDesc({ gen: { type: 'nieznany', seed: 1 } }), null);
});
