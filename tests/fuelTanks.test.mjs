// Tabela zbiorników paliwa (src/data/fuelTanks.js: rozmiar wybuchu, klasa, pojemność automatu). Przypadek z usuniętego
// tests/fuelTank.test.mjs (src/game/fuelTank.js poszedł do archiwum ze starą grą 2D, krok 0 nowej gry 3D, 2026-12-13).
// node --test tests/fuelTanks.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const DATA = await import('../src/data/fuelTanks.js');

test('dane: rozmiar ∝ √pojemności z granicami, klasa z długości, pojemność automatu z powierzchni', () => {
  const s1 = DATA.fuelTankBlastSize(400), s4 = DATA.fuelTankBlastSize(1600);
  assert.ok(Math.abs(s4 / s1 - 2) < 1e-9, '√');
  assert.equal(DATA.fuelTankBlastSize(0), DATA.FUEL_TANK_TUNE.minSize);
  assert.equal(DATA.fuelTankBlastSize(1e9), DATA.FUEL_TANK_TUNE.maxSize);
  assert.equal(DATA.fuelTankClassForLength(180), 'escort');
  assert.equal(DATA.fuelTankClassForLength(340), 'cruiser');
  assert.equal(DATA.fuelTankClassForLength(700), 'capital');
  assert.ok(DATA.fuelTankCapacityForArea(2e5) > DATA.fuelTankCapacityForArea(2e4));
  for (const [k, v] of Object.entries(DATA.FUEL_TANK_PROFILE_BY_CLASS)) assert.equal(k, v);
});
