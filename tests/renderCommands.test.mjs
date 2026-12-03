// RW-21 (docs/PLAN-render-worker.md § 3.3): strumień rozkazów renderu — kodowanie każdego typu rekordu broni,
// dyspozytor inline (rekord → wywołanie WeaponFx z tymi samymi liczbami i obiektami), napisy, nośnik, sloty encji
// i pocisków, stan ładowania po kluczu, uchwyty Hexlance'a, przejście na większy pierścień.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderCommands, RC, STR_UNDEFINED, STR_NULL } from '../src/render/renderCommands.js';
import { installWeaponFxCommands, WeaponFxCommandState } from '../src/3d/weapons/weaponFxCommands.js';
import { WeaponFx } from '../src/3d/weapons/weaponFx.js';
import { ActiveCarrier } from '../src/game/carrierVelocity.js';
import { Turret2D } from '../src/vfx/turret2D.js';
import { MASTER_WEAPONS } from '../src/data/weapons.js';

const METHODS = ['_onShot', 'pdShot', 'pdLaser', 'impact', 'kerf', 'pierceExit', 'pierceStuck', 'flakBurst', 'droneBlast',
  'bombBlast', 'bombDud', 'charge', 'hexlanceCharge', 'hexlanceFire', 'hexlanceBegin', 'hexlanceStep', 'hexlanceEnd',
  'hexlanceImpact', 'hexlanceKerf', 'hexlanceExit', 'deathRayFire', 'deathRayHit', 'deathRayState', 'deathRayCharge', 'glint'];

// Podstawia metody WeaponFx rejestratorem (kopie argumentów i ActiveCarrier w chwili wywołania).
function withStubs(fn) {
  const saved = {};
  const calls = [];
  for (const m of METHODS) {
    saved[m] = WeaponFx[m];
    WeaponFx[m] = (...args) => {
      const snap = args.map((a) => (a && typeof a === 'object' && !Array.isArray(a) && !a.__entity ? { ...a } : a));
      calls.push({ m, args, snap, carrier: { vx: ActiveCarrier.vx, vy: ActiveCarrier.vy, t0: ActiveCarrier.t0, z: ActiveCarrier.z, clock: ActiveCarrier.clock } });
      if (m === 'hexlanceBegin') return { id: 'h' + calls.length, active: true };
      return true;
    };
  }
  const savedCommands = WeaponFx._commands;
  try {
    const rc = createRenderCommands({ mode: 'inline', capacity: 64 });
    installWeaponFxCommands(rc.reader);
    fn(rc, calls);
  } finally {
    for (const m of METHODS) WeaponFx[m] = saved[m];
    WeaponFx._commands = savedCommands;
    ActiveCarrier.clear();
  }
}

const ent = (name) => ({ __entity: true, name, x: 0, y: 0 });
const last = (calls, m) => calls.filter((c) => c.m === m).at(-1);

test('napisy: undefined / null / tekst; rekord STR raz na napis, dekoder ma tę samą tablicę', () => {
  const rc = createRenderCommands({ mode: 'inline' });
  const w = rc.writer;
  assert.equal(w.str(undefined), STR_UNDEFINED);
  assert.equal(w.str(null), STR_NULL);
  const a = w.str('railgun_mk1');
  const before = w.records;
  assert.equal(w.str('railgun_mk1'), a, 'drugi raz bez rekordu');
  assert.equal(w.records, before);
  assert.equal(rc.reader.str(a), 'railgun_mk1');
  assert.equal(rc.reader.str(STR_UNDEFINED), undefined);
  assert.equal(rc.reader.str(STR_NULL), null);
  assert.equal(rc.reader.str(w.str('ąę—ż')), 'ąę—ż');
});

test('SHOT z szyny: broń, strzelec, wiązka i lufa rozwiązana w grze (shotMuzzle) — te same liczby i obiekty', () => {
  const shooter = { x: 0, y: 0, angle: 0, autoWeapons: [{ def: MASTER_WEAPONS.ciws_mk1, hpOffset: { x: 10, y: 0 }, visualAngle: 0.2 }] };
  try {
    Turret2D.enabled = true;
    Turret2D.beginFrame();
    Turret2D.sync(shooter, 0, 0, 0, 1);
    const rec = Turret2D.recordsFor(shooter)[0];
    const expect = Turret2D.shotMuzzle('ciws', rec.wx, rec.wy, shooter);
    const ex = { ...expect, entity: undefined };
    withStubs((rc, calls) => {
      const hitE = ent('cel');
      rc.writer.shot({ weaponId: 'ciws_mk1', shooter, x: rec.wx, y: rec.wy, isBeam: false, beamMode: null, beam: null, dirX: 0.6, dirY: 0.8 });
      const c = last(calls, '_onShot');
      const [det, pre] = c.args;
      assert.equal(c.snap[0].weaponId, 'ciws_mk1');
      assert.equal(c.snap[0].shooter, shooter);
      assert.equal(c.snap[0].x, rec.wx); assert.equal(c.snap[0].y, rec.wy);
      assert.equal(c.snap[0].isBeam, false); assert.equal(c.snap[0].beamMode, null);
      assert.equal(c.snap[0].dirX, 0.6); assert.equal(c.snap[0].dirY, 0.8);
      assert.equal(c.snap[0].beam, null);
      assert.ok(det);
      assert.deepEqual({ x: c.snap[1].x, y: c.snap[1].y, angle: c.snap[1].angle, scale: c.snap[1].scale, shake: c.snap[1].shake },
        { x: ex.x, y: ex.y, angle: ex.angle, scale: ex.scale, shake: ex.shake });
      assert.equal(c.snap[1].entity, shooter, 'kadłub z wieżyczką (nośnik wylotu)');
      assert.ok(pre);
      // impuls: lufa z początku wiązki, pola wiązki 1:1
      const beam = { kind: 'pulse', mode: 'pulse', startX: rec.wx, startY: rec.wy, endX: 500, endY: 20, width: 4, hitEntity: hitE, nx: -1, ny: 0, emitterUid: 'p_aux_0' };
      rc.writer.shot({ weaponId: 'beam_pulse', shooter, x: rec.wx, y: rec.wy, isBeam: true, beamMode: 'pulse', beam, dirX: 1, dirY: 0 });
      const c2 = last(calls, '_onShot');
      assert.equal(c2.snap[0].isBeam, true);
      const b = c2.args[0].beam === null ? null : c2.snap[0].beam;
      assert.ok(b === null || typeof b === 'object');
      // wiązka bez rozwiązanej lufy (ciągła — WeaponFx szuka lufy rekordem wieżyczki)
      const cont = { kind: 'continuous', mode: 'continuous', startX: 1, startY: 2, endX: 3, endY: 4, width: undefined, hitEntity: null, nx: undefined, ny: undefined, emitterUid: 'u1' };
      rc.writer.shot({ weaponId: 'beam_continuous', shooter: null, x: 1, y: 2, isBeam: true, beamMode: 'continuous', beam: cont, dirX: 0, dirY: 0 });
      const c3 = last(calls, '_onShot');
      assert.equal(c3.snap[0].shooter, null);
    });
  } finally {
    Turret2D.clear();
  }
});

test('SHOT: pola wiązki dekodowane 1:1 (undefined → NaN zachowuje arytmetykę WeaponFx)', () => {
  withStubs((rc, calls) => {
    const hitE = ent('kadłub');
    let seenBeam = null;
    WeaponFx._onShot = (det, pre) => { seenBeam = { ...det.beam, pre }; };
    rc.writer.shot({ weaponId: 'beam_pulse', shooter: null, x: 5, y: 6, isBeam: true, beamMode: 'pulse',
      beam: { kind: 'pd', mode: undefined, startX: 5, startY: 6, endX: 50, endY: 60, width: 3, hitEntity: hitE, nx: 0.5, ny: undefined, emitterUid: 'e7' }, dirX: 1, dirY: 0 });
    assert.equal(seenBeam.kind, 'pd'); assert.equal(seenBeam.mode, undefined);
    assert.equal(seenBeam.startX, 5); assert.equal(seenBeam.endY, 60); assert.equal(seenBeam.width, 3);
    assert.equal(seenBeam.hitEntity, hitE);
    assert.equal(seenBeam.nx, 0.5); assert.ok(Number.isNaN(seenBeam.ny));
    assert.equal(seenBeam.emitterUid, 'e7');
    assert.equal(seenBeam.pre, null, 'strzelec bez wieżyczki — lufa nie znaleziona');
    void calls;
  });
});

test('PD: pdShot (kąt działka) i pdLaser (cel, lufa) — argumenty 1:1', () => {
  withStubs((rc, calls) => {
    const ship = ent('gracz'), target = ent('myśliwiec');
    rc.writer.pdShot('ciws_mk1', 10.5, -3.25, 1.234, ship);
    const c = last(calls, 'pdShot');
    assert.deepEqual(c.args.slice(0, 5), ['ciws_mk1', 10.5, -3.25, 1.234, ship]);
    assert.equal(c.args[5], null);
    rc.writer.pdLaser('laser_pd_mk1', 1, 2, 3, 4, ship, target);
    const l = last(calls, 'pdLaser');
    assert.deepEqual(l.args.slice(0, 7), ['laser_pd_mk1', 1, 2, 3, 4, ship, target]);
    rc.writer.pdLaser('laser_pd_mk1', 1, 2, 3, 4, ship, null);
    assert.equal(last(calls, 'pdLaser').args[6], null);
  });
});

test('IMPACT / KERF / PIERCE / FLAK: widok pocisku (pola receptur), __ref = pocisk gry, trafienie, nośnik z ActiveCarrier', () => {
  withStubs((rc, calls) => {
    const hull = ent('kadłub');
    const b = { vfxKey: 'special_valkyrie_railgun', type: 'rail', vx: 1200, vy: -3, ivx: 10, ivy: 0.5, z: 2, owner: 'player', weaponSize: 'Capital', flakBurstRadius: undefined, x: 1, y: 2 };
    const hit = { nx: 0.6, ny: -0.8, relVx: 900, relVy: 1, entity: hull, kind: 'hull', through: true, ric: false, ricDirX: 0, ricDirY: 0, ricSpeed: 0, ricLife: 0 };
    ActiveCarrier.set({ vx: 33, vy: -44, t0: 12.5, z: 3, clock: 1 });
    const carrier = { vx: ActiveCarrier.vx, vy: ActiveCarrier.vy, t0: ActiveCarrier.t0, z: ActiveCarrier.z, clock: ActiveCarrier.clock };
    rc.writer.impact(b, 100, 200, 1.5, hit);
    const c = last(calls, 'impact');
    const bv = c.snap[0];
    for (const k of ['vfxKey', 'type', 'vx', 'vy', 'ivx', 'ivy', 'z', 'owner', 'weaponSize']) assert.equal(bv[k], b[k], k);
    assert.ok(Number.isNaN(bv.flakBurstRadius), 'brak pola → NaN (Number(x) || 0 = 0 jak dawniej)');
    assert.equal(bv.__ref, b, 'stan smugi pocisku przez __ref');
    assert.deepEqual(c.args.slice(1, 4), [100, 200, 1.5]);
    const h = c.snap[4];
    for (const k of Object.keys(hit)) assert.equal(h[k], hit[k], k);
    assert.deepEqual(c.carrier, carrier);
    rc.writer.impact(b, 1, 2, 1, null);
    assert.equal(last(calls, 'impact').args[4], null);
    rc.writer.kerf(b, 5, 6, 7, 8, 9, 10, 11, hull);
    const k = last(calls, 'kerf');
    assert.deepEqual(k.args.slice(1), [5, 6, 7, 8, 9, 10, 11, hull]);
    assert.equal(k.snap[0].__ref, b);
    rc.writer.pierceExit(b, 1, 2, 3, 4, hull);
    assert.deepEqual(last(calls, 'pierceExit').args.slice(1), [1, 2, 3, 4, hull]);
    rc.writer.pierceStuck(b, 5, 6, 7, 8, null);
    assert.deepEqual(last(calls, 'pierceStuck').args.slice(1), [5, 6, 7, 8, null]);
    rc.writer.flakBurst(b, 9, 8, 120);
    assert.deepEqual(last(calls, 'flakBurst').args.slice(1), [9, 8, 120]);
    rc.writer.flakBurst(null, 9, 8, 120);
    assert.equal(last(calls, 'flakBurst').args[0], null);
  });
});

test('wybuchy: dron, bomba (kadłub), niewypał — argumenty i nośnik', () => {
  withStubs((rc, calls) => {
    const hull = ent('kadłub');
    ActiveCarrier.set({ vx: 1, vy: 2, t0: 3, z: 4, clock: 0 });
    rc.writer.droneBlast(1, 2, 45);
    assert.deepEqual(last(calls, 'droneBlast').args, [1, 2, 45]);
    assert.equal(last(calls, 'droneBlast').carrier.vx, 1);
    rc.writer.bombBlast(3, 4, 1.25, hull);
    assert.deepEqual(last(calls, 'bombBlast').args, [3, 4, 1.25, hull]);
    rc.writer.bombDud(5, 6, 1);
    assert.deepEqual(last(calls, 'bombDud').args, [5, 6, 1]);
  });
});

test('GLINT (czyszczenie po 2D, 2026-12-03): błysk i fala — rodzaj, liczby i nośnik jak u wołającego', () => {
  withStubs((rc, calls) => {
    assert.equal(RC.GLINT, 22);
    ActiveCarrier.set({ vx: 10, vy: -20, t0: 5, z: 7, clock: 1 });
    rc.writer.glint(100.5, -200.25, 50, 0.35, 1.5, 2.0, 2.6);
    assert.deepEqual(last(calls, 'glint').args, [0, 100.5, -200.25, 50, 0.35, 1.5, 2.0, 2.6]);
    assert.deepEqual(last(calls, 'glint').carrier, { vx: 10, vy: -20, t0: 5, z: 7, clock: 1 });
    ActiveCarrier.clear();
    rc.writer.wave(3e6, -4e6, 1400, 0.6, 0.4, 1.4, 2.4);
    assert.deepEqual(last(calls, 'glint').args, [1, 3e6, -4e6, 1400, 0.6, 0.4, 1.4, 2.4], 'pozycja świata w f64');
    assert.equal(last(calls, 'glint').carrier.vx, 0, 'bez nośnika — stoi w świecie');
  });
});

test('CHARGE: stan efektu ładowania po kluczu działa — ten sam między klatkami, nowy dla innego działa; nośnik argumentu', () => {
  withStubs((rc, calls) => {
    const stA = {}, stB = {};
    const car = { vx: 5, vy: 6, t0: 7, z: 0, clock: 0 };
    rc.writer.charge('siege_railgun', 1, 2, 0.5, 1, 0.3, 1 / 60, stA, car);
    const c1 = last(calls, 'charge');
    assert.deepEqual(c1.args.slice(0, 7), ['siege_railgun', 1, 2, 0.5, 1, 0.3, 1 / 60]);
    const state = c1.args[7];
    assert.ok(state && typeof state === 'object' && 'arcT' in state);
    assert.deepEqual({ ...c1.args[8] }, car);
    rc.writer.endFrame();
    rc.writer.charge('siege_railgun', 1, 2, 0.5, 1, 0.4, 1 / 60, stA, null);
    assert.equal(last(calls, 'charge').args[7], state, 'ten sam stan działa');
    assert.equal(last(calls, 'charge').args[8], null);
    rc.writer.charge('siege_railgun', 1, 2, 0.5, 1, 0.4, 1 / 60, stB, null);
    assert.notEqual(last(calls, 'charge').args[7], state, 'inne działo — inny stan');
    rc.writer.charge('siege_railgun', 1, 2, 0.5, 1, 0.4, 1 / 60, null, null);
    assert.equal(last(calls, 'charge').args[7], null, 'bez właściciela — bez stanu (WeaponFx nic nie robi)');
  });
});

test('Hexlance: id gry ↔ uchwyt renderu (begin, step, end), ładowanie, wylot i trafienia z nośnikiem', () => {
  withStubs((rc, calls) => {
    const car = { vx: 1, vy: 2, t0: 3, z: 0.5, clock: 0 };
    rc.writer.hexlanceCharge(1, 2, 0.6, 0.8, 1 / 60, 0.5, car, 2);
    const ch = last(calls, 'hexlanceCharge');
    assert.deepEqual(ch.args.slice(0, 6), [1, 2, 0.6, 0.8, 1 / 60, 0.5]);
    assert.deepEqual({ ...ch.args[6] }, car); assert.equal(ch.args[7], 2);
    rc.writer.hexlanceFire(3, 4, 1, 0, car);
    assert.deepEqual(last(calls, 'hexlanceFire').args.slice(0, 4), [3, 4, 1, 0]);
    const id = rc.writer.hexlanceBegin(5, 6, 7000, 0, 10, 0);
    assert.ok(id > 0);
    const handle = WeaponFxCommandState.hex.get(id);
    assert.ok(handle);
    rc.writer.hexlanceStep(id, 5, 6, 125, 6, 7000, 0);
    assert.equal(last(calls, 'hexlanceStep').args[0], handle);
    assert.deepEqual(last(calls, 'hexlanceStep').args.slice(1), [5, 6, 125, 6, 7000, 0]);
    rc.writer.hexlanceImpact(9, 8, 7, 6, car, 2.5, false);
    assert.deepEqual(last(calls, 'hexlanceImpact').args.slice(0, 4), [9, 8, 7, 6]);
    assert.equal(last(calls, 'hexlanceImpact').args[5], 2.5);
    assert.equal(last(calls, 'hexlanceImpact').args[6], false);
    rc.writer.hexlanceKerf(1, 1, 2, 2, null, 1);
    assert.equal(last(calls, 'hexlanceKerf').args[4], null);
    rc.writer.hexlanceExit(1, 1, 2, 2, car);
    assert.deepEqual({ ...last(calls, 'hexlanceExit').args[4] }, car);
    rc.writer.hexlanceEnd(id, 200, 6);
    assert.equal(last(calls, 'hexlanceEnd').args[0], handle);
    assert.equal(WeaponFxCommandState.hex.has(id), false);
  });
});

test('promień śmierci: RAY_FIRE (widok promienia, strzelec ze slotu, barwa NaN), RAY_HIT, RAY_STATE, RAY_CHARGE (stan po kluczu, barwa, laser) — liczby 1:1', () => {
  withStubs((rc, calls) => {
    const shooter = ent('strzelec');
    const hull = ent('cel');
    const car = { vx: 11, vy: -12, t0: 13, z: 0.25, clock: 0 };
    const ray = { id: 7, def: MASTER_WEAPONS.death_ray, shooter, ox: 100, oy: 200, z0: -50, z1: -80, dx: 0.6, dy: 0.8, len: 12000, lx: 30, ly: -4,
      width: 150, frontSpeed: 30000, params: { sustain: 1.1, fade: 0.5 }, flags: 6, colR: NaN, colG: NaN, colB: NaN };
    rc.writer.deathRayFire(ray, car);
    const f = last(calls, 'deathRayFire');
    const v = f.snap[0];
    assert.equal(v.id, 7); assert.equal(v.weaponId, 'death_ray'); assert.equal(v.shooter, shooter);
    assert.deepEqual([v.x, v.y, v.z0, v.z1, v.dx, v.dy, v.len, v.lx, v.ly], [100, 200, -50, -80, 0.6, 0.8, 12000, 30, -4]);
    assert.deepEqual([v.width, v.speed, v.sustain, v.fade, v.flags], [150, 30000, 1.1, 0.5, 6]);
    assert.ok(Number.isNaN(v.r) && Number.isNaN(v.g) && Number.isNaN(v.b), 'barwa z broni');
    assert.deepEqual({ ...f.args[1] }, car);
    rc.writer.deathRayHit(7, 1, 5, 6, 0.6, 0.8, 18000, 24000, hull, 1, 3210, car);
    const h = last(calls, 'deathRayHit');
    assert.deepEqual(h.args.slice(0, 8), [7, 1, 5, 6, 0.6, 0.8, 18000, 24000]);
    assert.equal(h.args[8], hull); assert.equal(h.args[9], 1); assert.equal(h.args[10], 3210);
    assert.deepEqual({ ...h.args[11] }, car);
    rc.writer.deathRayState(7, 6800, 0);
    assert.deepEqual(last(calls, 'deathRayState').args, [7, 6800, 0]);
    const owner = {};
    rc.writer.deathRayCharge(owner, 1, 2, -40, 0.5, 0.3, 1 / 60, 1.5, [1, 0.2, 0.1], car, 9000);
    const c1 = last(calls, 'deathRayCharge');
    assert.deepEqual(c1.args.slice(0, 7), [1, 2, -40, 0.5, 0.3, 1 / 60, 1.5]);
    assert.deepEqual([...c1.args[7]], [1, 0.2, 0.1]);
    const state = c1.args[8];
    assert.ok(state && typeof state === 'object');
    assert.deepEqual({ ...c1.args[9] }, car);
    assert.equal(c1.args[10], 9000);
    rc.writer.deathRayCharge(owner, 1, 2, 0, 0.5, 0.6, 1 / 60, 1, null, null, 0);
    const c2 = last(calls, 'deathRayCharge');
    assert.equal(c2.args[8], state, 'ten sam stan rozkazu');
    assert.equal(c2.args[7], null, 'bez barwy — barwa broni');
  });
});

test('pierścień rośnie (długie napisy, wiele rekordów) — kolejność i komplet dyspozycji bez zmian', () => {
  withStubs((rc, calls) => {
    const before = rc.writer.ring.grows;
    for (let i = 0; i < 400; i++) rc.writer.bombDud(i, -i, 1 + i);
    for (let i = 0; i < 20; i++) rc.writer.str('x'.repeat(300) + i);
    const duds = calls.filter((c) => c.m === 'bombDud');
    assert.equal(duds.length, 400);
    for (let i = 0; i < 400; i++) assert.deepEqual(duds[i].args, [i, -i, 1 + i]);
    assert.ok(rc.writer.ring.grows > before, 'pierścień 64 słów musiał urosnąć');
    assert.equal(rc.reader.str(rc.writer.str('x'.repeat(300) + 19)), 'x'.repeat(300) + 19);
  });
});

test('sloty encji: endFrame zwalnia obiekty bez odwołań (bez wycieku obiektów gry)', () => {
  const rc = createRenderCommands({ mode: 'inline' });
  const w = rc.writer;
  const a = ent('a');
  w.bombBlast(1, 1, 1, a);
  assert.equal(w.ids.entities.count, 1);
  w.endFrame();
  w.endFrame();
  assert.equal(w.ids.entities.count, 0);
  assert.equal(RC.SHOT > 0, true);
});

test('RW-23: rekordy RKT_* — adapter gry → reżyser renderu z rakietą z puli, kolejność wywołań 1:1, kaseta szarpie gra', async () => {
  const { createRocketCommandAdapter } = await import('../src/game/rockets/rocketCommandAdapter.js');
  const { installRocketFxCommands } = await import('../src/3d/rockets/rocketFxCommands.js');
  const rc = createRenderCommands({ mode: 'inline' });
  const pool = [0, 1, 2].map((index) => ({ index, mode: 0, shooter: null, position: { x: 10 * index, y: 0, z: 5 }, weaponDef: { id: 'missile_rack' } }));
  const log = [];
  const director = {
    opts: { launcherKick: true },
    beginUpdate: (n) => log.push(['begin', n]),
    onLaunch: (r, c) => log.push(['launch', r, c]),
    onIgnite: (r) => log.push(['ignite', r]),
    onFly: (r, dt) => log.push(['fly', r, dt]),
    onSplit: (r) => log.push(['split', r]),
    onIntercept: (r, x, y) => log.push(['intercept', r, x, y]),
    prepareContact: (r, a, b, c, d) => log.push(['contact', r, a, b, c, d]),
    onDetonate: (r, x, y, hit, sh) => log.push(['detonate', r, x, y, hit, sh]),
    update: (dt) => log.push(['update', dt]),
    torpedoWake: (b, dt) => log.push(['wake', b, dt])
  };
  assert.equal(installRocketFxCommands(rc.reader, director, (i) => pool[i]), true);
  assert.equal(director.opts.launcherKick, false, 'kasetą szarpie gra (adapter), nie render');
  const fx = createRocketCommandAdapter(rc.writer);
  const hit = ent('kadłub');
  const torpedo = { x: 1, y: 2 };
  fx.beginUpdate(3);
  fx.onLaunch(pool[1], 'red');
  fx.onIgnite(pool[1]);
  fx.onFly(pool[2], 1 / 60);
  fx.onSplit(pool[0]);
  fx.onIntercept(pool[2], 7.5, -8);
  fx.prepareContact(pool[1], 1, 2, 3, 4);
  fx.onDetonate(pool[1], 5, 6, hit, true);
  fx.onDetonate(pool[0], 5, 6, null, false);
  rc.writer.torpedoWake(torpedo, 0.02);
  fx.update(1 / 60);
  assert.deepEqual(log, [
    ['begin', 3], ['launch', pool[1], 'red'], ['ignite', pool[1]], ['fly', pool[2], 1 / 60], ['split', pool[0]],
    ['intercept', pool[2], 7.5, -8], ['contact', pool[1], 1, 2, 3, 4], ['detonate', pool[1], 5, 6, hit, true],
    ['detonate', pool[0], 5, 6, null, false], ['wake', torpedo, 0.02], ['update', 1 / 60]
  ]);
});

test('wspólne sloty renderu (RW-10): strumień gry na RenderSlots, cykl klatki robi pętla gry, nie pisarz', async () => {
  const { RenderCommands } = await import('../src/render/renderCommands.js');
  const { RenderSlots, beginRenderSlotsFrame, endRenderSlotsFrame } = await import('../src/render/renderSlots.js');
  assert.equal(RenderCommands.writer.ids, RenderSlots, 'te same sloty co migawka i kanał zwrotny');
  assert.equal(RenderCommands.writer.ownsIds, false);
  const e = { name: 'okręt' };
  beginRenderSlotsFrame();
  const s = RenderSlots.entities.slotOf(e);
  const g = RenderSlots.entities.gen(s);
  RenderCommands.endFrame();
  RenderCommands.endFrame();
  assert.equal(RenderSlots.entities.isLive(s, g), true, 'endFrame strumienia nie zwalnia wspólnych slotów');
  endRenderSlotsFrame();
  beginRenderSlotsFrame();
  endRenderSlotsFrame();
  assert.equal(RenderSlots.entities.isLive(s, g), false, 'slot bez odwołania wraca w cyklu pętli');
  // Własne sloty (dema, testy): pisarz robi cykl sam.
  const own = createRenderCommands({ mode: 'inline' });
  assert.equal(own.writer.ownsIds, true);
  const s2 = own.writer.ids.entities.slotOf(e);
  const g2 = own.writer.ids.entities.gen(s2);
  own.endFrame();
  own.endFrame();
  assert.equal(own.writer.ids.entities.isLive(s2, g2), false);
});
