// Automat refitu, karty konfiguracji i moduły (docs/PLAN-fitowanie.md § 4.2–4.6).
import test from 'node:test';
import assert from 'node:assert/strict';

import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { ATLAS_EDITOR_DEFAULTS } from '../src/data/atlasHardpointDefaults.js';
import { FIT_PRESETS, FIT_PRESET_IDS, FIT_KIT_PARTS, FIT_START_PRESET } from '../src/data/fitPresets.js';
import {
  SHIP_MODULES, moduleSlotType, moduleShieldMul, moduleModifierSource, moduleSlotsForHull,
  SHIP_SYSTEM_PART_PRICES
} from '../src/data/shipModules.js';
import { planFit, orderFitSlots } from '../src/game/fitPlanner.js';
import {
  setModifierSource, setModifierSourceWithClasses, clearModifierSource, weaponRangeFor, weaponRangeMul, weaponSpeedMul
} from '../src/game/shipModifiers.js';

const atlasSlots = () => ATLAS_EDITOR_DEFAULTS.hardpoints.map((h) => ({
  id: h.id, type: h.type, pos: { x: h.x, y: h.y }, mount: null, destroyed: false, size: 'Capital'
}));
const isFree = (id) => MASTER_WEAPONS[id]?.mountType === 'hangar';
const SIZE_RANK = { S: 1, M: 2, L: 3, Capital: 4 };
const fits = (def, hp) => (SIZE_RANK[def.size] || 1) <= (SIZE_RANK[hp.size || 'Capital'] || 4);

function plan(preset, hardpoints, stock, mode = 'own', extra = {}) {
  return planFit({
    hardpoints, preset, stock, mode, weapons: MASTER_WEAPONS,
    currentOf: (hp) => hp.mount || null,
    slotType: (hp, mod) => moduleSlotType(hp.type, mod),
    fits, isFree,
    hasPart: (id) => !id || id === 'ram_burn' || !!FIT_KIT_PARTS[id],
    weaponPrice: () => 1000,
    partPrice: (id) => SHIP_MODULES[id]?.price ?? SHIP_SYSTEM_PART_PRICES[id] ?? 0,
    ...extra
  });
}

test('karty: każda broń z przepisu istnieje i pasuje typem do swojego gniazda (z modułem karty)', () => {
  assert.deepEqual([...FIT_PRESET_IDS], ['universal', 'tank', 'sniper', 'missile']);
  assert.equal(FIT_START_PRESET, 'universal');
  for (const id of FIT_PRESET_IDS) {
    const p = FIT_PRESETS[id];
    if (p.module) assert.ok(SHIP_MODULES[p.module], `${id}: nieznany moduł ${p.module}`);
    for (const [slotType, spec] of Object.entries(p.slots)) {
      const eff = moduleSlotType(slotType, p.module);
      for (const wid of [...spec.want.map(([w]) => w), ...(spec.alt || [])]) {
        const def = MASTER_WEAPONS[wid];
        assert.ok(def, `${id}.${slotType}: brak broni ${wid}`);
        assert.equal(def.mountType, eff, `${id}.${slotType}: ${wid} ma mountType ${def.mountType}, gniazdo ${eff}`);
      }
    }
  }
});

test('symetria: przy braku sztuk para lustrzanych gniazd dostaje tę samą broń', () => {
  const hardpoints = atlasSlots();
  const stock = new Map([['heavy_autocannon_l', 3], ['railgun_mk2', 15]]);
  const p = plan(FIT_PRESETS.tank, hardpoints, stock);
  let heavyOnPairs = 0;
  for (const group of orderFitSlots(hardpoints, 'main')) {
    if (group.length !== 2) continue;
    assert.equal(p.mounts.get(group[0].id), p.mounts.get(group[1].id), 'para z różną bronią');
    if (p.mounts.get(group[0].id) === 'heavy_autocannon_l') heavyOnPairs += 2;
  }
  assert.equal(heavyOnPairs, 2, 'trzy sztuki: jedna para HA, trzecia nie rozbija kolejnej pary');
});

test('port bez części: pozycja „niedostępna”, plan zablokowany', () => {
  const hardpoints = atlasSlots();
  const p = plan(FIT_PRESETS.tank, hardpoints, new Map(), 'buy', {
    weaponPrice: (id) => (id === 'special_plasma_gatling' ? null : 500)
  });
  assert.ok(p.blocked);
  assert.equal(p.unavailable.get('special_plasma_gatling'), 6);
});

test('moduły: tarcze, sufit zasięgu, zamiana typów, gniazda modułów kadłubów', () => {
  assert.deepEqual({ ...moduleShieldMul('shield_booster') }, { max: 1.4, regen: 1.5, delay: 0.7, hardness: 1.5 });
  assert.deepEqual({ ...moduleShieldMul(null) }, { max: 1, regen: 1, delay: 1, hardness: 1 });
  assert.equal(moduleSlotType('special', 'missile_cells'), 'missile');
  assert.equal(moduleSlotType('main', 'missile_cells'), 'main');
  const src = moduleModifierSource('ballistic_computer');
  assert.deepEqual({ ...src.classRange }, { sniper: 1.5 });
  assert.equal(src.rangeCap, 18000);
  assert.equal(moduleModifierSource('shield_booster'), null);
  assert.equal(moduleSlotsForHull('atlas'), 1);
  assert.equal(moduleSlotsForHull('frigate'), 0);
});

test('modyfikatory okrętu: mnożnik klasy broni z sufitem, źródła się składają, zdjęcie wraca do 1', () => {
  const e = {};
  setModifierSource(e, 'system', { fireRate: 0.5, range: 1.1 });
  setModifierSourceWithClasses(e, 'fit', moduleModifierSource('ballistic_computer'));
  const lance = MASTER_WEAPONS.lance_rail_l;
  const yamato = MASTER_WEAPONS.special_yamato_cannon;
  assert.equal(weaponRangeMul(e, lance), 1.1 * 1.5);
  assert.equal(weaponRangeFor(e, lance, 10000), 16500);
  assert.equal(weaponRangeFor(e, MASTER_WEAPONS.siege_railgun, 20000), 22000); // ogólne ×1,1 bez sufitu klasy
  assert.equal(Math.round(weaponRangeFor(e, yamato, 7000)), 7700);
  assert.equal(weaponSpeedMul(e, lance), 1.4);
  assert.equal(e.modifiers.fireRate, 0.5);
  clearModifierSource(e, 'fit');
  assert.equal(Math.round(weaponRangeFor(e, lance, 10000)), 11000);
  assert.equal(weaponSpeedMul(e, lance), 1);
  clearModifierSource(e, 'system');
  assert.equal(weaponRangeFor(e, lance, 10000), 10000);
});
