import test from 'node:test';
import assert from 'node:assert/strict';

import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { PD_CHIP_ID } from '../src/data/chips.js';
import { chipListHas } from '../src/game/shipChips.js';
import {
  PD_HULL_SCORE,
  isPointDefenseWeapon,
  pdCanTargetKind
} from '../src/ai/pointDefenseTargeting.js';

// ---------------------------------------------------------------------------
// Klasa PD i reguła

test('PD = każda broń na gnieździe aux (CIWS, laser PD, flak) i tylko ona', () => {
  const aux = Object.values(MASTER_WEAPONS).filter(isPointDefenseWeapon).map((w) => w.id).sort();
  assert.ok(aux.includes('ciws_mk1') && aux.includes('laser_pd_mk1') && aux.includes('flak_s'), aux.join(','));
  for (const w of Object.values(MASTER_WEAPONS)) {
    assert.equal(isPointDefenseWeapon(w), w.mountType === 'aux', w.id);
  }
});

test('bez chipa PD bierze rakiety i myśliwce, z chipem także kadłuby', () => {
  assert.equal(pdCanTargetKind('rocket', false), true);
  assert.equal(pdCanTargetKind('fighter', false), true);
  for (const hull of ['frigate', 'destroyer', 'battleship', 'other']) {
    assert.equal(pdCanTargetKind(hull, false), false, hull);
    assert.equal(pdCanTargetKind(hull, true), true, hull);
  }
  // Kadłub z chipem przegrywa z najdalszą rakietą: kara za dystans PD ≤ 5 200² · 0,001.
  assert.ok(PD_HULL_SCORE < 1000 - 5200 * 5200 * 0.001 - 1);
});

// ---------------------------------------------------------------------------
// AI NPC — prawdziwe processAutonomousWeapons

// Rodzaj jednostki dla AI (w grze `window.getUnitKind` z kleju strony) — w teście tylko to, czego używa wybór celu.
const getUnitKind = (npc) => {
  if (!npc) return 'unknown';
  if (npc.fighter || npc.type === 'fighter' || npc.type === 'interceptor' || npc.type === 'drone') return 'fighter';
  if (npc.type && (npc.type.includes('frigate') || npc.type === 'corvette')) return 'frigate';
  if (npc.type === 'destroyer') return 'destroyer';
  if (npc.type === 'battleship' || npc.type === 'carrier' || npc.isCapitalShip) return 'battleship';
  return 'other';
};

function installAiWindow({ npcs = [], rockets = [] } = {}) {
  const shots = [];
  globalThis.window = {
    npcs,
    bullets: [],
    __npcRocketThreats: rockets,
    __playerRocketThreats: [],
    wrapAngle: (a) => Math.atan2(Math.sin(a), Math.cos(a)),
    getUnitKind,
    hasShipChip: (entity, chipId) => chipListHas(entity?.chips, chipId),
    isLineOfFireBlocked: () => false,
    spawnBulletAdapter: (owner, target) => { shots.push(target); }
  };
  return shots;
}

function pdShip(weaponId = 'laser_pd_mk1', extra = {}) {
  return {
    id: 'pd_owner',
    x: 0,
    y: 0,
    angle: 0,
    friendly: true,
    weapons: {
      main: [],
      aux: [{ hp: { id: 'aux0', type: 'aux', x: 0, y: 0, mount: weaponId }, weapon: MASTER_WEAPONS[weaponId] }],
      missile: []
    },
    ...extra
  };
}

const pirate = (type, x, extra = {}) => ({ type, x, y: 0, isPirate: true, friendly: false, ...extra });

// Działo startuje z losowym cooldownem do 2 s (initAutonomousWeapons).
async function runAi(npc, seconds = 4) {
  const { processAutonomousWeapons } = await import('../src/ai/capitalAI.js');
  for (let t = 0; t < seconds; t += 0.05) processAutonomousWeapons(npc, 0.05);
}

test('NPC: PD bez chipa nie strzela do kadłuba', async () => {
  const frigate = pirate('frigate', 400);
  const shots = installAiWindow({ npcs: [frigate] });
  await runAi(pdShip());
  assert.equal(shots.length, 0, 'PD wystrzelił w fregatę bez chipa');
});

test('NPC: PD bez chipa strzela do myśliwca, nawet gdy kadłub jest bliżej', async () => {
  const frigate = pirate('frigate', 200);
  const fighter = pirate('fighter', 800, { fighter: true });
  const shots = installAiWindow({ npcs: [frigate, fighter] });
  await runAi(pdShip());
  assert.ok(shots.length > 0, 'PD milczy mimo myśliwca w zasięgu');
  assert.ok(shots.every((t) => t === fighter), 'PD strzelił w coś innego niż myśliwiec');
});

// Kolejność rakieta/myśliwiec zostaje jak była (preferencja 1000 vs 900 minus
// kara za dystans) — reguła PD dotyczy tylko kadłubów.
test('NPC: PD bierze rakietę; przy podobnym dystansie rakieta wygrywa z myśliwcem', async () => {
  const rocket = { type: 'rocket', x: 300, y: 0, vx: -100, vy: 0, life: 5, owner: 'npc' };
  let shots = installAiWindow({ npcs: [pirate('frigate', 200)], rockets: [rocket] });
  await runAi(pdShip(), 3);
  assert.ok(shots.length > 0 && shots.every((t) => t === rocket), 'PD bez chipa ma bronić przed rakietą');

  const fighter = pirate('fighter', 350, { fighter: true });
  shots = installAiWindow({ npcs: [fighter], rockets: [rocket] });
  await runAi(pdShip(), 3);
  assert.ok(shots.length > 0 && shots.every((t) => t === rocket), 'rakieta 300 u vs myśliwiec 350 u');
});

test('NPC z PD CHIP-em: kadłub dozwolony, ale zawsze za myśliwcem', async () => {
  const frigate = pirate('frigate', 200);
  const shots = installAiWindow({ npcs: [frigate] });
  await runAi(pdShip('laser_pd_mk1', { chips: [PD_CHIP_ID] }));
  assert.ok(shots.length > 0 && shots.every((t) => t === frigate), 'z chipem PD ma brać kadłub, gdy nic innego nie ma');

  const fighter = pirate('fighter', 950, { fighter: true });
  const shots2 = installAiWindow({ npcs: [frigate, fighter] });
  await runAi(pdShip('laser_pd_mk1', { chips: new Set([PD_CHIP_ID]) }));
  assert.ok(shots2.length > 0 && shots2.every((t) => t === fighter), 'daleki myśliwiec ma wygrać z bliskim kadłubem');
});

test('NPC: kadłub zapamiętany w cachedTarget sprzed zmiany reguł jest porzucany (bez chipa)', async () => {
  const frigate = pirate('frigate', 300);
  const shots = installAiWindow({ npcs: [frigate] });
  const npc = pdShip('ciws_mk1');
  const { processAutonomousWeapons } = await import('../src/ai/capitalAI.js');
  processAutonomousWeapons(npc, 0.05); // init działa
  const weapon = npc.autoWeapons[0];
  assert.equal(weapon.pd, true);
  weapon.cachedTarget = frigate;
  weapon.scanCd = 99;
  weapon.cd = 0;
  processAutonomousWeapons(npc, 0.05);
  assert.equal(shots.length, 0, 'PD dostrzelał kadłub z cache');
  assert.equal(weapon.cachedTarget, null);
});

test('NPC: broń główna nadal strzela do kadłubów', async () => {
  const frigate = pirate('frigate', 800);
  const shots = installAiWindow({ npcs: [frigate] });
  const npc = pdShip();
  npc.weapons.aux = [];
  npc.weapons.main = [{ hp: { id: 'm0', type: 'main', x: 0, y: 0, mount: 'railgun_mk2' }, weapon: MASTER_WEAPONS.railgun_mk2 }];
  await runAi(npc);
  assert.ok(shots.length > 0 && shots.every((t) => t === frigate));
});

// ---------------------------------------------------------------------------
// Myśliwce 3D, etap E4 (broń w 3D — src/game/weapons3D.js): obrona punktowa liczy zasięg do maszyny w powietrzu w 3D,
// broń płaska (działa główne) nie bierze maszyny nad / pod pasem — płaski pocisk jej nie sięga.

test('E4 NPC: PD — zasięg do myśliwca w 3D (wysoko poza zasięgiem nie jest celem), nisko — jest', async () => {
  // laser PD: zasięg 1000; poziomo 800, wysokość 700 → 3D ~1063 (poza), wysokość 300 → ~854 (w zasięgu)
  const high = pirate('fighter', 800, { fighter: true, z: 700, radius: 12 });
  let shots = installAiWindow({ npcs: [high] });
  await runAi(pdShip());
  assert.equal(shots.length, 0, 'PD strzelił do maszyny poza zasięgiem 3D');
  const low = pirate('fighter', 800, { fighter: true, z: 300, radius: 12 });
  shots = installAiWindow({ npcs: [low] });
  await runAi(pdShip());
  assert.ok(shots.length > 0 && shots.every((t) => t === low), 'PD milczy mimo maszyny w zasięgu 3D');
});

test('E4 NPC: broń główna nie bierze myśliwca nad pasem, bierze kadłub; maszyna w płaszczyźnie — jak dawniej', async () => {
  const main = (npcExtra) => pdShip('laser_pd_mk1', {
    weapons: { main: [{ hp: { id: 'm0', type: 'main', x: 0, y: 0, mount: 'railgun_mk2' }, weapon: MASTER_WEAPONS.railgun_mk2 }], aux: [], missile: [] },
    ...npcExtra
  });
  const air = pirate('fighter', 600, { fighter: true, z: 300, radius: 12 });
  let shots = installAiWindow({ npcs: [air] });
  await runAi(main());
  assert.equal(shots.length, 0, 'działo główne marnuje ogień na maszynę nad pasem');
  const frigate = pirate('frigate', 1500);
  shots = installAiWindow({ npcs: [air, frigate] });
  await runAi(main());
  assert.ok(shots.length > 0 && shots.every((t) => t === frigate), 'działo główne ma bić kadłub');
  const flat = pirate('fighter', 600, { fighter: true, z: 0, radius: 12 });
  shots = installAiWindow({ npcs: [flat] });
  await runAi(main());
  assert.ok(shots.length > 0 && shots.every((t) => t === flat), 'maszyna w płaszczyźnie (z = 0) — cel jak przed E4');
});

test('E4 NPC: ?mysliwcePlasko=1 (FighterAITune.flat) — wybór celów bez 3D', async () => {
  const high = pirate('fighter', 800, { fighter: true, z: 700, radius: 12 });
  const shots = installAiWindow({ npcs: [high] });
  window.FighterAITune = { flat: true };
  await runAi(pdShip());
  assert.ok(shots.length > 0, 'płasko: zasięg w 2D (800 < 1000)');
});
