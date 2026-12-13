import test from 'node:test';
import assert from 'node:assert/strict';
import { WeaponController } from '../src/game/weaponController.js';
import { getMountedWeaponAim, mountedWeaponBase, mountedWeaponRenderAngle, stepMountedWeaponAim } from '../src/game/weaponAim.js';
import { Turret2D } from '../src/vfx/turret2D.js';
import { MASTER_WEAPONS } from '../src/data/weapons.js';

globalThis.window = {};
const { getLeadAim } = await import('../src/ai/aiUtils.js');
const close = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);

function fixture(group = 'special', weaponId = 'special_yamato_cannon', owner = 'player') {
  window.getLeadAim = getLeadAim;
  const loadouts = [-120, 120].map((y, i) => ({
    hp: { id: `${owner}-${i}`, pos: { x: 30, y }, mount: weaponId, ammo: 10 },
    weapon: MASTER_WEAPONS[weaponId]
  }));
  const ship = {
    isPlayer: true, angle: 0, pos: { x: 100, y: 200 }, vel: { x: 0, y: 0 },
    visual: { spriteScale: 3 }, weapons: { [group]: loadouts },
    turret: { angle: 1.7, offset: { x: 0, y: 0 }, maxSpeed: 2.2, maxAccel: 12, damping: 3 }
  };
  const mouse = { x: 500, y: 200 };
  const targets = [];
  const controller = new WeaponController({
    ship, owner, getMouseRef: () => mouse, getLockedTarget: () => targets[0] || null,
    getLockedTargets: () => targets, setLockedTarget: () => {}, screenToWorldFn: (x, y) => ({ x, y })
  });
  return { ship, loadouts, mouse, targets, controller };
}

function settle(controller) { for (let i = 0; i < 600; i++) controller.updateAim(1 / 60); }

test('each Yamato aims at the cursor from its own hardpoint, even on a scaled, rotated hull', () => {
  const { ship, loadouts, mouse, controller } = fixture();
  ship.angle = 0.8;
  settle(controller);
  for (const loadout of loadouts) {
    const base = mountedWeaponBase(ship, loadout.hp, {});
    const aim = getMountedWeaponAim(ship, loadout);
    close(aim.angle, Math.atan2(mouse.y - base.y, mouse.x - base.x));
    assert.notEqual(aim.angle, ship.turret.angle);
    assert.equal(getMountedWeaponAim(ship, { ...loadout }), aim, 'equipment refresh preserves the physical mount state');
  }
  assert.notEqual(getMountedWeaponAim(ship, loadouts[0]).angle, getMountedWeaponAim(ship, loadouts[1]).angle);
});

test('rotation keeps its speed limit, interpolates across +/-pi, and freezes during warp', () => {
  const state = { angle: Math.PI - 0.01, previousAngle: 0, angVel: 0 };
  const base = { x: 0, y: 0 };
  stepMountedWeaponAim(state, base, { x: -100, y: -5 }, 1 / 60);
  assert.ok(state.angVel > 0, 'turn through the short arc');
  assert.ok(Math.abs(state.angVel) <= 2.2);
  const angle = state.angle;
  stepMountedWeaponAim(state, base, { x: 100, y: 100 }, 0);
  assert.equal(state.angle, angle);
  assert.equal(state.previousAngle, angle);
  const f = fixture();
  const aim = getMountedWeaponAim(f.ship, f.loadouts[0]);
  aim.previousAngle = Math.PI - 0.1;
  aim.angle = -Math.PI + 0.1;
  close(mountedWeaponRenderAngle(f.ship, f.loadouts[0], 0.5), Math.PI);
});

test('rendered muzzles and simulated shots agree for every Yamato barrel, independent of visibility', () => {
  const { ship, loadouts, controller } = fixture();
  ship.angle = 0.6;
  settle(controller);
  Turret2D.enabled = true;
  Turret2D.beginFrame();
  Turret2D.sync(ship, ship.pos.x, ship.pos.y, ship.angle, ship.visual.spriteScale);
  for (const loadout of loadouts) {
    for (let barrel = 0; barrel < 3; barrel++) {
      const shot = controller.computeMountedMuzzle(loadout, barrel);
      const key = Turret2D.findTurretKey(shot.pos.x, shot.pos.y, 'yamato');
      const rendered = Turret2D.resolveMuzzle(key);
      close(rendered.x, shot.pos.x);
      close(rendered.y, shot.pos.y);
      close(Math.atan2(shot.dir.y, shot.dir.x), getMountedWeaponAim(ship, loadout).angle);
    }
  }
  const before = structuredClone(controller.computeMountedMuzzle(loadouts[0], 2));
  Turret2D.clear();
  Turret2D.enabled = false;
  assert.deepEqual(controller.computeMountedMuzzle(loadouts[0], 2), before);
  Turret2D.enabled = true;
});

test('main and special firing retain the assigned lock and current barrel angle during a cursor jump, for both players', () => {
  for (const owner of ['player', 'player2']) {
    for (const group of ['main', 'special', 'missile', 'special_missile']) {
      const f = fixture(group, group.includes('missile') ? 'missile_rack' : 'special_yamato_cannon', owner);
      f.targets.push({ x: 1000, y: 100 }, { x: 1000, y: 900 });
      settle(f.controller);
      const shots = [];
      window.fireWeaponCore = (ship, target, id, muzzle) => { shots.push({ target, muzzle: structuredClone(muzzle) }); return 1; };
      f.mouse.x = -9000;
      f.mouse.y = -9000;
      if (group === 'main') f.controller.fireRailBarrel(0);
      else if (group === 'missile') { f.controller.fireRocket('left'); f.controller.fireRocket('right'); }
      else f.controller.tryFireSpecialWeapons();
      assert.equal(shots.length, 2);
      shots.forEach((shot, i) => {
        const aim = getMountedWeaponAim(f.ship, f.loadouts[i]);
        assert.equal(shot.target, aim.target);
        close(Math.atan2(shot.muzzle.dir.y, shot.muzzle.dir.x), aim.angle);
      });
    }
  }
});

test('lead uses each weapon speed, locks are stable, dead/out-of-range main targets fall back to cursor', () => {
  const f = fixture('main', 'railgun_mk1');
  f.loadouts[1].weapon = MASTER_WEAPONS.special_yamato_cannon;
  const target = { x: 1000, y: 200, vx: 0, vy: 200 };
  f.targets.push(target);
  settle(f.controller);
  for (const loadout of f.loadouts) {
    const base = mountedWeaponBase(f.ship, loadout.hp, {});
    const lead = getLeadAim(base, target, loadout.weapon.baseSpeed);
    close(getMountedWeaponAim(f.ship, loadout).angle, Math.atan2(lead.y - base.y, lead.x - base.x));
  }
  target.x = 1e9;
  f.controller.updateAim(1 / 60);
  assert.equal(getMountedWeaponAim(f.ship, f.loadouts[0]).target, null);
  target.x = 1000;
  target.dead = true;
  settle(f.controller);
  const base = mountedWeaponBase(f.ship, f.loadouts[0].hp, {});
  close(getMountedWeaponAim(f.ship, f.loadouts[0]).angle, Math.atan2(f.mouse.y - base.y, f.mouse.x - base.x));
});

test('two players retain independent cursor and turn state', () => {
  const p1 = fixture();
  const p2 = fixture('special', 'special_yamato_cannon', 'player2');
  p2.mouse.x = -1000;
  p2.mouse.y = 600;
  settle(p1.controller);
  const before = getMountedWeaponAim(p1.ship, p1.loadouts[0]).angle;
  settle(p2.controller);
  assert.equal(getMountedWeaponAim(p1.ship, p1.loadouts[0]).angle, before);
  assert.notEqual(getMountedWeaponAim(p2.ship, p2.loadouts[0]).angle, before);
});

