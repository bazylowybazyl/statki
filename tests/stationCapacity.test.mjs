// Pojemności magazynów stacji dla ekonomii (src/game/stationCapacity.js) — te same liczby, które przed usunięciem
// zakładki INFRASTRUCTURE (2026-12-02) dawały magazyny postawione przy starcie: Ziemia po 2 każdego rodzaju, Mars po 1,
// Jowisz 1 magazyn paliwa; reszta stacji — baza.
import test from 'node:test';
import assert from 'node:assert/strict';

import { ECONOMY_BASE_CAPACITY, STATION_STORAGE_BUILDINGS, computeStorageCapacity, getStationCapacity } from '../src/game/stationCapacity.js';
import { RESOURCES, RESOURCE_KEYS, CATEGORY } from '../src/data/resources.js';

const firstOf = (category) => RESOURCE_KEYS.find((k) => RESOURCES[k].category === category);

test('stacja bez magazynów — baza; id bez rozróżnienia wielkości liter', () => {
  assert.equal(getStationCapacity({ id: 'venus' }), ECONOMY_BASE_CAPACITY);
  assert.equal(getStationCapacity(null), ECONOMY_BASE_CAPACITY);
  assert.deepEqual(getStationCapacity({ id: 'EARTH' }), getStationCapacity({ id: 'earth' }));
});

test('magazyny podnoszą swoje kategorie: Ziemia 2×, Mars 1×, Jowisz tylko paliwo', () => {
  const ore = firstOf(CATEGORY.ORE), fuel = firstOf(CATEGORY.FUEL), gas = firstOf(CATEGORY.GAS), chem = firstOf(CATEGORY.CHEMICAL);
  const earth = getStationCapacity({ id: 'earth' });
  const mars = getStationCapacity({ id: 'mars' });
  const jupiter = getStationCapacity({ id: 'jupiter' });
  assert.equal(earth[ore], ECONOMY_BASE_CAPACITY[ore] + 2 * 320);
  assert.equal(earth[fuel], ECONOMY_BASE_CAPACITY[fuel] + 2 * 240);
  assert.equal(earth[gas], ECONOMY_BASE_CAPACITY[gas] + 2 * 260);
  assert.equal(earth[chem], ECONOMY_BASE_CAPACITY[chem] + 2 * 180);
  assert.equal(mars[ore], ECONOMY_BASE_CAPACITY[ore] + 320);
  assert.equal(jupiter[fuel], ECONOMY_BASE_CAPACITY[fuel] + 240);
  assert.equal(jupiter[ore], ECONOMY_BASE_CAPACITY[ore]);
  // 63 surowce rosną na Ziemi i Marsie, 2 (paliwa) na Jowiszu — odczyt z gry przed usunięciem zakładki
  const grown = (cap) => RESOURCE_KEYS.filter((k) => cap[k] !== ECONOMY_BASE_CAPACITY[k]).length;
  assert.equal(grown(earth), grown(mars));
  assert.ok(grown(earth) > grown(jupiter) && grown(jupiter) > 0);
  assert.deepEqual(Object.keys(STATION_STORAGE_BUILDINGS).sort(), ['earth', 'jupiter', 'mars']);
});

test('pojemności zamrożone (wołający kopiuje), liczone raz', () => {
  const a = getStationCapacity({ id: 'earth' });
  assert.ok(Object.isFrozen(a));
  assert.equal(getStationCapacity({ id: 'earth' }), a);
  assert.deepEqual(computeStorageCapacity({}), { ...ECONOMY_BASE_CAPACITY });
});
