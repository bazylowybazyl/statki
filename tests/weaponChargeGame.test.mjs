import test from 'node:test';
import assert from 'node:assert/strict';

// Wpięcie ładowania broni w sterowanie ogniem (zadanie 18-B, src/game/weaponCharge.js):
// P2 (WeaponController) i AI (capitalAI.processAutonomousWeapons). Mjolnir:
// 3 s ładowania tylko na postoju (|v| ≤ 30 j/s, |ω| ≤ 0,05 rad/s), Valkyrie 0,28 s; naciśnięcie
// klawisza tylko zgłasza strzał, ładowanie i strzał idą w kroku fizyki; efekt ładowania z
// receptury broni (WeaponFx.charge).
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { WeaponController } from '../src/game/weaponController.js';
import * as C from '../src/game/weaponCharge.js';
import { RenderCommands } from '../src/render/renderCommands.js';

globalThis.window = globalThis.window || {};
const { getLeadAim } = await import('../src/ai/aiUtils.js');
const DT = 1 / 120;

function fixture(weaponId, owner = 'player') {
  window.getLeadAim = getLeadAim;
  const loadouts = [-120, 120].map((y, i) => ({
    hp: { id: `${owner}-${weaponId}-${i}`, pos: { x: 30, y }, mount: weaponId, specialCd: 0 },
    weapon: MASTER_WEAPONS[weaponId]
  }));
  const ship = {
    isPlayer: true, angle: 0, angVel: 0, pos: { x: 100, y: 200 }, vel: { x: 0, y: 0 },
    visual: { spriteScale: 3 }, weapons: { special: loadouts },
    turret: { angle: 0, offset: { x: 0, y: 0 }, maxSpeed: 2.2, maxAccel: 12, damping: 3 }
  };
  const mouse = { x: 5000, y: 200 };
  const controller = new WeaponController({
    ship, owner, getMouseRef: () => mouse, getLockedTarget: () => null,
    getLockedTargets: () => [], setLockedTarget: () => {}, screenToWorldFn: (x, y) => ({ x, y })
  });
  for (let i = 0; i < 240; i++) controller.updateAim(DT);   // wieżyczki wycelowane
  return { ship, loadouts, mouse, controller };
}

test('P2 (WeaponController): Mjolnir ładuje 3 s w update(), strzela z obu zaczepów', () => {
  const f = fixture('siege_railgun', 'player2');
  const shots = [];
  window.fireWeaponCore = (ship, target, id) => { shots.push(id); return MASTER_WEAPONS[id].cooldown; };
  window.warp = { state: 'idle', isBusy: () => false };
  window.stationUI = { open: false };
  let charges = 0;
  const chargeOrig = RenderCommands.writer.charge;
  RenderCommands.writer.charge = () => { charges++; };
  try {
    assert.equal(f.controller.tryFireSpecialWeapons(), true);
    let steps = 0;
    for (; steps < 800 && shots.length === 0; steps++) f.controller.update(DT);
    assert.equal(shots.length, 2);
    assert.ok(Math.abs(steps * DT - 3.0) <= 2 * DT, `P2 strzał po 3 s: ${steps * DT}`);
    assert.ok(charges > 600);
    f.ship.vel.x = 100;
    f.controller.tryFireSpecialWeapons();
    for (let k = 0; k < 2000; k++) f.controller.update(DT);
    assert.equal(shots.length, 2, 'w ruchu Mjolnir P2 nie strzela');
  } finally {
    RenderCommands.writer.charge = chargeOrig;
    delete window.fireWeaponCore; delete window.warp; delete window.stationUI;
  }
});

test('AI: działo z chargeTime ładuje przed strzałem (Valkyrie 0,28 s), Mjolnir tylko na postoju', async () => {
  const { processAutonomousWeapons } = await import('../src/ai/capitalAI.js');
  const run = async (weaponId, npcVx, seconds) => {
    const shots = [];
    const charges = [];
    const frigate = { type: 'frigate', x: 3000, y: 0, isPirate: true, friendly: false };
    globalThis.window = Object.assign(globalThis.window, {
      npcs: [frigate], bullets: [], __npcRocketThreats: [], __playerRocketThreats: [],
      wrapAngle: (a) => Math.atan2(Math.sin(a), Math.cos(a)),
      getUnitKind: (t) => (t.type === 'frigate' ? 'frigate' : 'other'),
      hasShipChip: () => false, isLineOfFireBlocked: () => false,
      // Czas od początku pętli do KOŃCA kroku, w którym padł strzał.
      spawnBulletAdapter: (owner, target, def) => { shots.push({ t: clock + 0.05, id: def.id }); },
      spawnWeaponChargeFx: (owner, weapon, u) => { charges.push(u); }
    });
    const npc = {
      id: 'ai', shipFrame: 'terran_supercapital', x: 0, y: 0, vx: npcVx, vy: 0, angle: 0, angVel: 0, friendly: true,
      weapons: { main: [{ hp: { id: 'm0', type: 'main', x: 0, y: 0, mount: weaponId }, weapon: MASTER_WEAPONS[weaponId] }], aux: [], missile: [] }
    };
    let clock = 0;
    processAutonomousWeapons(npc, 0.05);
    npc.autoWeapons[0].cd = 0;
    // Losowe cd z initAutonomousWeapons < dt rusza ładowanie już w wywołaniu wyżej — zegar testu liczy od zera.
    if (npc.autoWeapons[0].charge) C.cancelCharge(npc.autoWeapons[0].charge);
    for (; clock < seconds; clock += 0.05) processAutonomousWeapons(npc, 0.05);
    return { shots, charges, weapon: npc.autoWeapons[0] };
  };
  const vk = await run('special_valkyrie_railgun', 0, 1.0);
  assert.ok(vk.shots.length >= 1, 'Valkyrie NPC strzela');
  assert.ok(vk.shots[0].t >= 0.28 - 1e-9, `po ładowaniu: ${vk.shots[0].t}`);
  assert.ok(vk.charges.length >= 5 && vk.charges.every((u) => u >= 0 && u <= 1), 'efekt ładowania przez hak gry');
  const mjStill = await run('siege_railgun', 0, 4.0);
  assert.equal(mjStill.shots.length, 1);
  assert.ok(mjStill.shots[0].t >= 3.0 - 1e-9, `Mjolnir NPC po 3 s: ${mjStill.shots[0].t}`);
  const mjMoving = await run('siege_railgun', 200, 6.0);
  assert.equal(mjMoving.shots.length, 0, 'Mjolnir NPC w ruchu nie strzela');
  // Broń bez chargeTime — bez zmian (strzał bez ładowania, bez haka efektu).
  const rail = await run('railgun_mk2', 200, 0.2);
  assert.ok(rail.shots.length >= 1 && rail.charges.length === 0);
});
