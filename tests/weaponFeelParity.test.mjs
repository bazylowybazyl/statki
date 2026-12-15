import test from 'node:test';
import assert from 'node:assert/strict';
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { RECIPES } from '../src/3d/weapons/recipes.js';
import { RECIPES as DEMO_RECIPES } from '../dema/bronie-webgpu/recipes.js';
import { WEAPON_FX } from '../src/3d/weapons/weaponFxTable.js';
import { continuousBeamState, continuousBeamAngle } from '../src/game/continuousBeam.js';

const weapon = MASTER_WEAPONS.beam_continuous;

test('smuga jest wyborem receptury jak w demie; lekka broń nie dostaje trwałego śladu', () => {
  for (const [id, entry] of Object.entries(WEAPON_FX)) {
    const def = MASTER_WEAPONS[id];
    if (def.category === 'beam') continue;
    // Promień śmierci ma w demie własny sterownik wiązki. W grze wpis do galerii nie może włączać smugi.
    if (entry.fx === 'deathRay' || !DEMO_RECIPES[entry.fx]) { assert.equal(RECIPES[entry.fx].projectile(def.size).trail, -1, id); continue; }
    const demo = DEMO_RECIPES[entry.fx].projectile({ def });
    const game = RECIPES[entry.fx].projectile(def.size);
    assert.equal(game.trail >= 0, !!demo.trailOpts, id);
  }
});

test('wiązka: 2,6 s ognia, 1,1 s przerwy, oddzielne emitery i ponowne naciśnięcie', () => {
  const shooter = {};
  let state;
  for (let i = 0; i <= 80; i++) {
    const time = i * 0.05;
    state = continuousBeamState(shooter, 'a', weapon, time);
    assert.equal(state.firing, time < 2.6 || time >= 3.7, `t=${time}`);
  }
  const held = continuousBeamState(shooter, 'a', weapon, 4);
  assert.equal(held, state, 'pauza nie tworzy stanu ani nie przesuwa cyklu');
  assert.equal(continuousBeamState(shooter, 'b', weapon, 4).start, 4);
  assert.equal(continuousBeamState(shooter, 'a', weapon, 4.5).start, 4.5, 'nowa seria po puszczeniu spustu');
  assert.equal(continuousBeamState(shooter, 'a', weapon, 0).start, 0, 'reset zegara nowej gry');
});

test('powolne cięcie po burcie: bez skoku na początku, ograniczony kąt, ręczny kursor bez dryfu', () => {
  const state = continuousBeamState({}, 'sweep', weapon, 0);
  const target = { radius: 300, w: 1200, angle: Math.PI / 2 };
  assert.equal(continuousBeamAngle(state, 0, 0, 0, 0, target, 1000, 0), 0);
  const values = Array.from({ length: 120 }, (_, i) => continuousBeamAngle(state, 0, i / 60, 0, 0, target, 1000, 0));
  assert.ok(Math.max(...values) - Math.min(...values) > 0.003);
  for (let i = 1; i < values.length; i++) assert.ok(Math.abs(values[i] - values[i - 1]) < 0.001);
  assert.ok(values.every(v => Math.abs(v) <= 0.031));
  target.angle = 0;
  assert.notEqual(continuousBeamAngle(state, 0, 2, 0, 0, target, 1000, 0), 0, 'cięcie także patrząc wzdłuż kadłuba');
  assert.equal(continuousBeamAngle(state, 0.7, 2, 0, 0, null, 1000, 0), 0.7);
});
