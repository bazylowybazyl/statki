// Bitwa w strefie (etap 2, reguła `strefa-w-grze`): ogniwo paliwa strefy jako osobny rodzaj kontenera-łupu
// (src/game/lootContainers.js) — zrzut deterministyczny, chwyt wiązką bez miejsca w ładowni (także przy pełnej),
// klucz `zone_fuel_cell`, nie towar ruchu v2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLootContainers, spillLootFuelCells, spillLootCargo, stepLootContainers, clearLootContainers,
  LOOT_FUEL_CELL_RES, LOOT_FUEL_CELL_KEY
} from '../src/game/lootContainers.js';
import { lootGearParams } from '../src/data/lootGear.js';
import { RESOURCES } from '../src/data/resources.js';
import { CARGO_RESOURCE_INDEX } from '../src/data/cargoContainers.js';

const DT = 1 / 60;

test('ogniwa paliwa strefy: zrzut deterministyczny (paczka na ogniwo), indeks spoza towarów, masa 0', () => {
  const a = createLootContainers();
  const b = createLootContainers();
  assert.equal(spillLootFuelCells(a, { x: 1e6, y: 2e6, vx: 30, vy: -10, count: 4, seed: 77, radius: 200 }), 4);
  spillLootFuelCells(b, { x: 1e6, y: 2e6, vx: 30, vy: -10, count: 4, seed: 77, radius: 200 });
  assert.equal(a.count, 4);
  for (let i = 0; i < 4; i++) {
    assert.equal(a.res[i], LOOT_FUEL_CELL_RES);
    assert.equal(a.mpu[i], 0);
    assert.equal(a.units[i], 1);
    assert.equal(a.x[i], b.x[i]);
    assert.equal(a.vy[i], b.vy[i]);
    assert.ok(Math.hypot(a.x[i] - 1e6, a.y[i] - 2e6) <= 200 + 1e-6);
  }
  assert.equal(spillLootFuelCells(a, { x: 0, y: 0, count: 0 }), 0);
  assert.ok(!(LOOT_FUEL_CELL_KEY in RESOURCES), 'ogniwo nie jest towarem ruchu v2');
  assert.ok(!Object.values(CARGO_RESOURCE_INDEX).includes(LOOT_FUEL_CELL_RES), 'indeks spoza tabeli towarów');
  clearLootContainers(a);
  assert.equal(a.count, 0);
});

test('ogniwa paliwa strefy: wiązka chwyta je przy PEŁNEJ ładowni (klucz zone_fuel_cell), towar czeka przy luku', () => {
  const st = createLootContainers();
  const x0 = 5e6;
  const y0 = 5e6;
  spillLootFuelCells(st, { x: x0, y: y0, count: 3, seed: 5, radius: 100 });
  spillLootCargo(st, { x: x0, y: y0, vx: 0, vy: 0, angle: 0, length: 200, width: 80, cargo: { steel: 40 }, mass: 40, seed: 9 });
  for (let i = 0; i < st.count; i++) { st.vx[i] = 0; st.vy[i] = 0; }
  const got = {};
  const env = {
    px: x0 + 800, py: y0, pvx: 0, pvy: 0, shipSpeed: 0, cx: x0 + 800, cy: y0,
    gear: lootGearParams('atlas', 'loot_tractor'),
    visible: null,
    free: () => 0,
    take: (key, units) => {
      if (key !== LOOT_FUEL_CELL_KEY) return 0;
      got[key] = (got[key] || 0) + units;
      return units;
    },
    onCollect: () => {}
  };
  for (let t = 0; t < 60 && (got[LOOT_FUEL_CELL_KEY] || 0) < 3; t += DT) stepLootContainers(st, DT, env);
  assert.equal(got[LOOT_FUEL_CELL_KEY], 3, 'wszystkie ogniwa zebrane mimo pełnej ładowni');
  let fuelLeft = 0;
  let steelLeft = 0;
  for (let i = 0; i < st.count; i++) {
    if (st.res[i] === LOOT_FUEL_CELL_RES) fuelLeft++;
    else steelLeft += st.units[i];
  }
  assert.equal(fuelLeft, 0);
  assert.ok(steelLeft > 0, 'towar nie wszedł (pełna ładownia)');
});
