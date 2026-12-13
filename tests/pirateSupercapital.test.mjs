import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, CAPITAL_SHIP_TEMPLATES, getHullRenderSize, resolveEntityHullProfileId } from '../src/data/ships.js';
import { SHIP_EDITOR_DEFAULTS } from '../src/data/hardpointEditorDefaults.js';
import { migratePirateSpriteLayout } from '../src/data/pirateSpriteMigration.js';
import { createNpcHardpointRuntime } from '../src/game/npcHardpointRuntime.js';
import { resolveNpcSpecFrameId } from '../src/game/npcWeaponSpec.js';
import { getCallInHullFrame, getCallInSpawnPolicy } from '../src/game/callInSpawnPolicy.js';
import { resolveBridgeHullKey } from '../src/game/shipBridgeRuntime.js';
import { resolveShipFlightHullId } from '../src/game/flight/shipFlightModel.js';

const id = 'pirate_supercapital';
const layout = SHIP_EDITOR_DEFAULTS.ships[id];

test('piracki supercapital: ten sam kadłub dla spawnu, lotu, renderu, hardpointów i mostka', () => {
  const template = CAPITAL_SHIP_TEMPLATES[id];
  const policy = getCallInSpawnPolicy('pirate', template);
  assert.equal(policy.isPirate, true);
  assert.equal(policy.friendly, false);
  assert.equal(policy.registerFleet, false);
  // NPC piratów latają kadłubem Terra Novy tej klasy (PIRATE_HULL_AS_TERRAN, decyzja użytkownika 2026-12-02) — dla
  // superkapitału to flagowiec (2026-12-03: flagowiec = dopracowany Colossus): rama, render, gniazda, sloty i mostek
  // flagowca, osiągi lotu pirackiego supercapitala.
  const tn = 'terran_flagship';
  assert.equal(getCallInHullFrame(id, policy, template), tn);
  for (const npc of [{ type: id, isPirate: true }, { type: 'supercapital', shipFrame: tn, isPirate: true }]) {
    assert.equal(resolveEntityHullProfileId(npc), tn);
    assert.equal(resolveNpcSpecFrameId(npc, SHIPS), tn);
    assert.equal(resolveBridgeHullKey(npc), tn);
    assert.equal(resolveShipFlightHullId(npc), id);
  }
  // Jawna rama piracka (kadłub zdobyczny, dawny zapis) — wszystko z ramy pirackiej, jak dawniej.
  const own = { type: 'supercapital', shipFrame: id };
  assert.equal(resolveEntityHullProfileId(own), id);
  assert.equal(resolveNpcSpecFrameId(own, SHIPS), id);
  assert.equal(resolveBridgeHullKey(own), id);
  assert.equal(resolveShipFlightHullId(own), id);
  assert.equal(getHullRenderSize(id, 1671, 941).w, 1200);
});

test('układ użytkownika: 6 MAIN, 9 SPECIAL, 4 AUX i po 4 dysze MAIN/SIDE', () => {
  const counts = layout.hardpoints.reduce((out, p) => { out[p.type] = (out[p.type] || 0) + 1; return out; }, {});
  assert.deepEqual(counts, { main: 6, special: 9, aux: 4 });
  assert.equal(layout.engines.main.length, 4);
  assert.equal(layout.engines.side.length, 4);
  assert.ok(layout.hardpoints.some((p) => p.id === 'm_kn6ptwj'));
  assert.ok(!layout.hardpoints.some((p) => p.id === 'm_elbzlpw'));
});

test('stary zapis edytora usuwa tylko zatwierdzony duplikat, również przy odczycie NPC', () => {
  const original = structuredClone(layout);
  original.hardpoints.push({ id: 'm_elbzlpw', type: 'special', x: 177.55, y: 137.08 });
  const migrated = migratePirateSpriteLayout(id, original);
  assert.equal(original.hardpoints.length, 20);
  assert.equal(migrated.hardpoints.length, 19);
  assert.equal(migratePirateSpriteLayout(id, migrated), migrated);
  const nineSlots = { ...original, hardpoints: original.hardpoints.filter(p => p.id !== 'm_z3wjp20') };
  assert.equal(migratePirateSpriteLayout(id, nineSlots), nineSlots, '9 SPECIAL ma pozostać nawet z bliską parą');
  original.hardpoints.at(-1).x = 250;
  assert.equal(migratePirateSpriteLayout(id, original), original, 'przesunięte gniazdo ma pozostać');

  original.hardpoints.at(-1).x = 177.55;
  const savedStorage = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => JSON.stringify({ ships: { [id]: original } }) };
  try {
    const runtime = createNpcHardpointRuntime({ defaultShips: SHIP_EDITOR_DEFAULTS.ships });
    runtime.refreshCache(true);
    // Jawna rama piracka (NPC piratów bez niej latają kadłubem TN — PIRATE_HULL_AS_TERRAN, 2026-12-02).
    const npc = { type: id, isPirate: true, shipFrame: id };
    assert.equal(runtime.applyLayoutToNpc(npc), true);
    assert.equal(npc.editorHardpoints.length, 19);
  } finally {
    if (savedStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = savedStorage;
  }
});
