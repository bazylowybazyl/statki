// Przebudowa wież okrętu NPC (capitalAI.initAutonomousWeapons, np. po utracie gniazda).
// Działa, które zostały, wracają TYM SAMYM wpisem: przeładowanie, amunicja, ładowanie, cel i kąt lufy bez zmian.
// Dawniej każde stracone gniazdo dawało wszystkim wieżom przeładowanie 0–2 s i pełną amunicję — promień śmierci
// Colossusa był znów gotowy po 0–2 s zamiast 45 s, a wyrzutnie dostawały rakiety (brief docs/BRIEF-drednot.md § 5.1).
// node --test tests/npcWeaponRebuild.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
const { MASTER_WEAPONS } = await import('../src/data/weapons.js');
const { getLeadAim } = await import('../src/ai/aiUtils.js');
const { processAutonomousWeapons } = await import('../src/ai/capitalAI.js');

const DT = 0.05;

// Pusta scena: bez wrogów wieże tylko odliczają przeładowanie i wracają lufą do spoczynku.
function setWorld() {
  Object.assign(globalThis.window, {
    npcs: [], bullets: [], __npcRocketThreats: [], __playerRocketThreats: [], ship: null,
    wrapAngle: (a) => Math.atan2(Math.sin(a), Math.cos(a)),
    getUnitKind: () => 'other',
    hasShipChip: () => false,
    getLeadAim,
    isLineOfFireBlocked: () => false,
    spawnBulletAdapter() {},
    spawnWeaponChargeFx() {}
  });
}

// Okręt z wieżami kilku grup: trzy działa main, wyrzutnia z magazynkiem, wieża promienia śmierci (jak Colossus).
function warship() {
  const hp = (id, type, x, y, mount, extra = {}) => ({ id, type, x, y, mount, ...extra });
  const hps = [
    hp('m1', 'main', 200, -120, 'railgun_mk2'),
    hp('m2', 'main', 200, 120, 'railgun_mk2'),
    hp('m3', 'main', -150, -120, 'railgun_mk2'),
    hp('r1', 'missile', 0, -60, 'missile_rack', { maxAmmo: 12 }),
    hp('b1', 'builtin', 700, 0, 'death_ray', { rot: 90 })
  ];
  const npc = {
    id: 'colossus', type: 'supercapital', x: 0, y: 0, vx: 0, vy: 0, angle: 0, angVel: 0,
    friendly: true, radius: 500, editorHardpoints: hps,
    weapons: { main: [], aux: [], missile: [], hangar: [], special: [], special_missile: [], builtin: [] }
  };
  for (const h of hps) npc.weapons[h.type].push({ hp: h, weapon: MASTER_WEAPONS[h.mount] });
  return npc;
}

const byHp = (npc, id) => npc.autoWeapons.find((w) => w.hpOffset?.id === id);

test('nowa broń w tym samym gnieździe dostaje nowy wpis z własnym magazynkiem', () => {
  setWorld();
  const npc = warship();
  processAutonomousWeapons(npc, DT);
  const rack = byHp(npc, 'r1');
  rack.ammo = 0;

  const hp = npc.editorHardpoints[3];
  hp.mount = 'fast_missile_rack';
  npc.weapons.missile = [{ hp, weapon: MASTER_WEAPONS.fast_missile_rack }];
  npc._weaponsInit = false;
  processAutonomousWeapons(npc, DT);

  const fresh = byHp(npc, 'r1');
  assert.notEqual(fresh, rack);
  assert.equal(fresh.id, 'fast_missile_rack');
  assert.equal(fresh.ammo, 12, 'magazynek z gniazda (maxAmmo)');
  assert.ok(fresh.cd < 2, `nowa broń startuje z przeładowaniem 0–2 s, jest ${fresh.cd}`);
  assert.equal(npc.autoWeapons.length, 5);
});
