// Myśliwce 3D, etap E3 (2026-12-02): AI pilota używa wysokości. Mini-symulacja jak w tests/fighterAI.test.mjs (mózg
// 20 Hz, pilot i ruch 60 Hz, całkowanie z) — role w 3D: nurkowanie i wyjście przelotu, podejście od dołu, bombowiec nad
// zTop, torpedowiec schodzi do zrzutu, orbita kanonierki na stałej wysokości, lądowanie przy z = 0, szyk z wysokością,
// prześwit kadłuba, awaryjne wypchnięcie pilota, sufit ±600, 60 = 120 Hz, bramka ognia 3D, bez alokacji.
import test from 'node:test';
import assert from 'node:assert/strict';

import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { getFighterSquadronDef } from '../src/data/fighterSquadrons.js';
import { hullBandOf } from '../src/data/hullBands.js';
import {
  stepFighterFlight, setFighterIntent, setFighterAltitude, setFighterHullObstacle, fighterFlightSpec, FIGHTER_FLIGHT_TUNE
} from '../src/game/flight/fighterFlight.js';

const world = { npcs: [], ship: null, shots: [], drops: [], landed: [] };
const isFighterLike = (u) => !!u && (u.fighter || u.type === 'fighter' || u.type === 'interceptor');
globalThis.window = {
  MASTER_WEAPONS,
  get npcs() { return world.npcs; },
  get ship() { return world.ship; },
  wrapAngle: (a) => { let d = a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; },
  getUnitKind: (u) => isFighterLike(u) ? 'fighter' : 'other',
  isEnemyUnit: (a, b) => !!a && !!b && !b.dead && a !== b && !!a.friendly !== !!b.friendly,
  isLineOfFireBlocked: () => false,
  spawnBulletAdapter: (owner, target, def) => {
    world.shots.push({ owner, target, def, z: owner.z, pitch: Math.atan2(owner.vz || 0, Math.hypot(owner.vx, owner.vy)), state: owner.state, sub: owner.sub,
      d: Math.hypot((target.pos ? target.pos.x : target.x) - owner.x, (target.pos ? target.pos.y : target.y) - owner.y), wz: owner.__flWz ?? NaN });
  },
  aiPickBestTarget: null,
  applySeparationForces: null,
  queryAIGrid: null
};
const { aiPickBestTarget } = await import('../src/ai/aiUtils.js');
window.aiPickBestTarget = aiPickBestTarget;
const { runAdvancedFighterAI, FIGHTER_AI_TUNE, fighterBaseAlt } = await import('../src/ai/fighterAI.js');

window.getFighterTargetGeom = (t, out) => {
  if (!t || !t.__halfLen) return false;
  out.halfLen = t.__halfLen; out.halfWid = t.__halfWid; out.axis = t.angle || 0; out.r = t.__halfLen;
  return true;
};
const inBox = (t, x, y, pad = 0) => {
  const c = Math.cos(-(t.angle || 0));
  const s = Math.sin(-(t.angle || 0));
  const lx = (x - (t.pos ? t.pos.x : t.x)) * c - (y - (t.pos ? t.pos.y : t.y)) * s;
  const ly = (x - (t.pos ? t.pos.x : t.x)) * s + (y - (t.pos ? t.pos.y : t.y)) * c;
  return Math.abs(lx) <= t.__halfLen + pad && Math.abs(ly) <= t.__halfWid + pad;
};
window.fighterOverHull = (t, x, y) => inBox(t, x, y);

const DEG = 180 / Math.PI;
let nextId = 1;
function makeFighter(sq, o = {}) {
  const def = getFighterSquadronDef(sq);
  return Object.assign({
    id: nextId++, x: 0, y: 0, vx: 0, vy: 0, angle: 0, fighter: true, type: sq === 'interceptor' ? 'interceptor' : 'fighter',
    squadronId: def.id, friendly: true, hp: def.hp, maxHp: def.hp, accel: def.accel, maxSpeed: def.maxSpeed, turn: def.turn,
    radius: def.radius, gun: def.weaponId, msl: def.missileId, mslAmmo: def.missileAmmo, gunCD: 0, mslCD: 0, z: 0, vz: 0
  }, o);
}
// Pancernik Terra Novy (Bellator): pas −86 … +114,5, obrys 1600 × 500.
function makeCapital(x, y, o = {}) {
  return Object.assign({
    id: nextId++, x, y, vx: 0, vy: 0, angle: 0, friendly: false, isPirate: false, type: 'battleship', isCapitalShip: true,
    radius: 140, hp: 30000, maxHp: 30000, __halfLen: 800, __halfWid: 250
  }, o);
}
const gridBuf = [];
function fakeGrid(x, y, r) {
  gridBuf.length = 0;
  for (const u of world.npcs) if (u && !u.dead && Math.hypot((u.pos ? u.pos.x : u.x) - x, (u.pos ? u.pos.y : u.y) - y) <= r) gridBuf.push(u);
  return { buffer: gridBuf, count: gridBuf.length };
}
function resetWorld() {
  world.npcs = []; world.ship = null; world.shots = []; world.drops = []; world.landed = [];
  window.queryAIGrid = fakeGrid;
  delete window.FighterBombs; delete window.landFighter; delete window.SQUAD;
  window.aiPickBestTarget = aiPickBestTarget;
  FIGHTER_AI_TUNE.flat = !!process.env.DBG_FLAT;
}

function simulate(fighters, seconds, { hz = 60, others = [], onTick = null } = {}) {
  const dt = 1 / hz;
  const every = Math.max(1, Math.round(hz / 20));
  const steps = Math.round(seconds * hz);
  for (let i = 0; i < steps; i++) {
    if (i % every === 0) for (const f of fighters) if (!f.dead) runAdvancedFighterAI(f, every * dt);
    for (const f of fighters) {
      if (f.dead) continue;
      stepFighterFlight(f, dt);
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    }
    for (const o of others) { if (o.dead || o.fighter) continue; o.x += (o.vx || 0) * dt; o.y += (o.vy || 0) * dt; }
    if (onTick) onTick(i * dt, i);
  }
}

// Kroki maszyny w pasie kadłuba nad jego obrysem (z promieniem maszyny).
function bandViolation(f, hull) {
  const b = hullBandOf(hull);
  const r = f.radius || 12;
  return inBox(hull, f.x, f.y, r) && f.z > b.zBot - r && f.z < b.zTop + r;
}
const wrap = (a) => window.wrapAngle(a);

// ---------------------------------------------------------------------------------------------------------------

test('hull band of a Bellator target: −86 … +114.5 (data module)', () => {
  const b = hullBandOf(makeCapital(0, 0));
  assert.equal(b.zBot, -86);
  assert.equal(b.zTop, 114.5);
});

test('strafe in 3D: dive from cruise altitude with the nose down 10–25° while firing, climb-out behind, every third pass from below; never in the hull band', () => {
  resetWorld();
  const ship = makeCapital(0, 0, { angle: 0.3 });
  const npc = makeFighter('multirole', { x: -9000, y: 2000, vx: 2000, z: 0 });
  world.npcs = [npc, ship];
  npc.target = ship; npc.targetCommitT = 999; npc.retargetTimer = 999;
  const band = hullBandOf(ship);
  let viol = 0;
  let maxAbsZ = 0;
  const passes = [];   // { below, minZ, maxZ over the hull box }
  let cur = null;
  const headings = [];
  simulate([npc], 60, {
    onTick: () => {
      if (bandViolation(npc, ship)) viol++;
      maxAbsZ = Math.max(maxAbsZ, Math.abs(npc.z));
      headings.push(Math.atan2(npc.vy, npc.vx));
      if (npc.state === 'strafe' && npc.sub === 'in') {
        if (!cur) { cur = { below: npc.__strBelow, over: [] }; passes.push(cur); }
        if (inBox(ship, npc.x, npc.y)) cur.over.push(npc.z);
      } else cur = null;
    }
  });
  const gun = MASTER_WEAPONS[npc.gun];
  if (process.env.DBG) console.log('gun shots total', world.shots.filter((s) => s.owner === npc && s.def === gun).length, 'passes', passes.length);
  assert.equal(viol, 0, 'kroki w pasie kadłuba nad obrysem');
  assert.ok(maxAbsZ <= FIGHTER_FLIGHT_TUNE.altCeil, `|z| ${maxAbsZ}`);
  const shots = world.shots.filter((s) => s.owner === npc && s.target === ship && s.sub === 'in' && s.def === gun);
  if (process.env.DBG) console.log('gun shots', shots.length, 'all', world.shots.filter((s) => s.owner === npc && s.def === gun).length);
  assert.ok(shots.length > 20, `strzały w przelotach ${shots.length}`);
  // Kąt nosa przy ogniu z góry: nurkowanie (mediana 10–25°).
  if (process.env.DBG) for (const s of shots) console.log('shot', s.z.toFixed(0), (s.pitch * DEG).toFixed(1), s.d.toFixed(0), s.wz.toFixed(0));
  const top = shots.filter((s) => s.z > band.zTop).map((s) => -s.pitch * DEG).sort((a, b) => a - b);
  assert.ok(top.length > 10, `strzały z góry ${top.length}`);
  const med = top[Math.floor(top.length / 2)];
  assert.ok(med >= 10 && med <= 25, `mediana kąta nurkowania przy ogniu ${med.toFixed(1)}°`);
  // Podejścia od dołu: co trzecie; nad obrysem pod pasem, ogień w górę.
  const below = passes.filter((p) => p.below && p.over.length);
  const above = passes.filter((p) => !p.below && p.over.length);
  assert.ok(below.length >= 1 && above.length >= 2, `przeloty: z góry ${above.length}, od dołu ${below.length}`);
  for (const p of below) assert.ok(Math.max(...p.over) < band.zBot, 'przelot od dołu pod pasem');
  for (const p of above) assert.ok(Math.min(...p.over) > band.zTop, 'przelot z góry nad pasem');
  const up = shots.filter((s) => s.z < band.zBot);
  assert.ok(up.length >= 3 && up.every((s) => s.pitch > 0), `ogień w górę spod kadłuba (${up.length})`);
  resetWorld();
});

test('bomber flies the run above zTop + bombClear and bombs only over the hull', () => {
  resetWorld();
  const ship = makeCapital(0, 0, { angle: 0.4 });
  const npc = makeFighter('bomber', { x: -7000, y: -3000, vx: 1200 });
  world.npcs = [npc, ship];
  npc.target = ship; npc.targetCommitT = 999; npc.retargetTimer = 999;
  window.FighterBombs = { drop(b, t) { world.drops.push({ z: b.z, over: inBox(t, b.x, b.y) }); return true; } };
  let viol = 0;
  simulate([npc], 45, { onTick: () => { if (bandViolation(npc, ship)) viol++; } });
  const want = hullBandOf(ship).zTop + FIGHTER_AI_TUNE.bombClear;
  assert.ok(world.drops.length >= 4, `bomb ${world.drops.length}`);
  assert.ok(world.drops.every((d) => d.over), 'nad kadłubem');
  for (const d of world.drops) assert.ok(Math.abs(d.z - want) < 12, `wysokość zrzutu ${d.z.toFixed(1)} (≈ ${want})`);
  assert.equal(viol, 0);
  resetWorld();
});

test('torpedo bomber descends to the drop altitude, launches there and climbs away', () => {
  resetWorld();
  const ship = makeCapital(0, 0, { vx: 300 });
  const npc = makeFighter('torpedo', { x: 0, y: -9000, vy: 1500 });
  world.npcs = [npc, ship];
  npc.target = ship; npc.targetCommitT = 999; npc.retargetTimer = 999;
  const launches = [];
  let simT = 0;
  const real = window.spawnBulletAdapter;
  window.spawnBulletAdapter = (owner, target, def) => { if (def?.id === owner.msl) launches.push({ t: simT, z: owner.z }); };
  const zAfter = [];
  try {
    simulate([npc], 40, { others: [ship], onTick: (t) => { simT = t; if (launches.length && t - launches[0].t > 0 && t - launches[0].t < 4) zAfter.push(npc.z); } });
  } finally { window.spawnBulletAdapter = real; }
  assert.ok(launches.length >= 1, 'odpalenie');
  for (const l of launches) assert.ok(Math.abs(l.z - FIGHTER_AI_TUNE.torpDropAlt) < FIGHTER_AI_TUNE.torpDropTol, `zrzut z ${l.z.toFixed(0)} j.`);
  assert.ok(Math.max(...zAfter) > FIGHTER_AI_TUNE.torpDropAlt + 120, 'po zrzucie wznosi się');
  resetWorld();
});

test('gunship orbits at a constant altitude above the hull band', () => {
  resetWorld();
  const ship = makeCapital(0, 0);
  const npc = makeFighter('gunship', { x: -6000, y: 0, vx: 1000 });
  world.npcs = [npc, ship];
  npc.target = ship; npc.targetCommitT = 999; npc.retargetTimer = 999;
  const zs = [];
  simulate([npc], 30, { onTick: (t) => { if (t > 12 && npc.state === 'orbit') zs.push(npc.z); } });
  const want = hullBandOf(ship).zTop + FIGHTER_AI_TUNE.orbitClear;
  assert.ok(zs.length > 600);
  assert.ok(Math.max(...zs) - Math.min(...zs) < 1, `rozrzut wysokości orbity ${(Math.max(...zs) - Math.min(...zs)).toFixed(2)}`);
  assert.ok(Math.abs(zs[0] - want) < 1, `wysokość orbity ${zs[0]} (≈ ${want})`);
  resetWorld();
});

test('RETURN in 3D: approach high, descend outboard of the tube, land only at |z| ≈ 0, never through the carrier hull', () => {
  resetWorld();
  const ship = { pos: { x: 0, y: 0 }, vel: { x: 200, y: 0 }, x: 0, y: 0, vx: 200, vy: 0, angle: 0, radius: 300, friendly: true,
    __halfLen: 900, __halfWid: 300 };
  world.ship = ship;
  window.SQUAD = { order: 'return', list: [] };
  const landed = [];
  window.landFighter = (f) => { landed.push({ z: f.z }); f.dead = true; return true; };
  // Start po drugiej stronie kadłuba niż wyrzutnia (y = +330): droga prowadzi nad Atlasem.
  const f = makeFighter('multirole', { x: 3000, y: -2500, vx: -800, z: 280, playerOwned: true, __tubeLocal: { x: 200, y: 330 } });
  f.squad = { leader: ship };
  world.npcs = [f];
  let viol = 0;
  simulate([f], 25, { onTick: (t, i) => { ship.pos.x += 200 / 60; ship.x = ship.pos.x; if (!f.dead && bandViolation(f, ship)) viol++;
    if (process.env.DBG && i % 30 === 0) console.log(t.toFixed(1), (f.x - ship.x).toFixed(0), (f.y - ship.y).toFixed(0), f.z.toFixed(0), f.__flWz?.toFixed(0), f.__flPushDir, Math.hypot(f.vx, f.vy).toFixed(0)); } });
  assert.equal(landed.length, 1, 'wylądował');
  assert.ok(Math.abs(landed[0].z) < FIGHTER_AI_TUNE.landAlt, `lądowanie przy z = ${landed[0].z}`);
  assert.equal(viol, 0, 'nie przeszedł przez kadłub nosiciela');
  resetWorld();
});

test('a strike craft out of ammo rearms at its carrier at z = 0 beside the hull', () => {
  resetWorld();
  const carrier = { id: nextId++, x: 0, y: 0, vx: 0, vy: 0, angle: 0, friendly: true, radius: 300, type: 'carrier', isCapitalShip: true,
    __halfLen: 900, __halfWid: 300 };
  const npc = makeFighter('bomber', { x: 6000, y: 2000, z: 300, mslAmmo: 0 });
  npc.squad = { leader: carrier };
  world.npcs = [npc, carrier];
  let viol = 0;
  let lowNear = 0;
  simulate([npc], 25, { onTick: () => { if (bandViolation(npc, carrier)) viol++; if (npc.state === 'rearm' && Math.abs(npc.z) < 1) lowNear++; } });
  assert.equal(npc.mslAmmo, getFighterSquadronDef('bomber').missileAmmo, 'przezbrojony');
  assert.ok(lowNear > 60, 'krąży przy nosicielu w płaszczyźnie');
  assert.equal(viol, 0);
  resetWorld();
});

test('formation: wingmen are stacked by their slot z, squadrons by their seed — no single sheet', () => {
  resetWorld();
  const leader = { id: 9001, x: 5000, y: 0, vx: 300, vy: 0, angle: 0, dead: false, radius: 300 };
  const leader2 = { id: 9002, x: 5000, y: 3000, vx: 300, vy: 0, angle: 0, dead: false, radius: 300 };
  const fs = [-1, 0, 1].map((k) => makeFighter('multirole', { x: -200, y: k * 150, squad: { leader },
    formationOffset: { x: -200, y: 120 * k, z: 22 * k } }));
  const gs = [0, 1].map((k) => makeFighter('multirole', { x: -200, y: 3000 + k * 150, squad: { leader: leader2 },
    formationOffset: { x: -200, y: 120 * k, z: 0 } }));
  world.npcs = [...fs, ...gs];
  simulate([...fs, ...gs], 8, { others: [leader, leader2] });
  const base = fighterBaseAlt(fs[1]);
  for (const [k, f] of fs.entries()) assert.ok(Math.abs(f.z - (fighterBaseAlt(f) + 22 * (k - 1))) < 1, `skrzydłowy ${k}: z ${f.z.toFixed(1)}`);
  assert.ok(Math.abs(fs[2].z - fs[0].z) > 30, 'piętrowanie skrzydłowych');
  assert.ok(Math.abs(fighterBaseAlt(gs[0]) - base) > 8, `eskadry na różnych wysokościach (${fighterBaseAlt(gs[0]).toFixed(1)} vs ${base.toFixed(1)})`);
  for (const f of [...fs, ...gs]) assert.ok(Math.abs(fighterBaseAlt(f) - FIGHTER_AI_TUNE.cruiseAlt) <= FIGHTER_AI_TUNE.squadAltSpread + FIGHTER_AI_TUNE.craftAltJitter);
  resetWorld();
});

test('clearance: a fighter in the plane heading across a hull climbs over it before reaching the footprint', () => {
  resetWorld();
  const ship = makeCapital(0, 0, { angle: Math.PI / 2 });   // kadłub w poprzek drogi
  const leader = { id: 9100, x: 9000, y: 0, vx: 0, vy: 0, angle: 0, dead: false, radius: 300 };
  const f = makeFighter('multirole', { x: -5000, y: 0, vx: 2400, z: 0, squad: { leader }, formationOffset: { x: 0, y: 0, z: -400 } });
  FIGHTER_AI_TUNE.cruiseAlt = 300;   // wysokość szyku: 300 − 400 ≈ −100 (w pasie Bellatora)
  world.npcs = [f, ship];
  let viol = 0;
  let maxOver = -Infinity;
  simulate([f], 6, { onTick: () => { if (bandViolation(f, ship)) viol++; if (inBox(ship, f.x, f.y)) maxOver = Math.max(maxOver, f.z); } });
  assert.ok(Number.isFinite(maxOver), 'przeleciał nad obrysem');
  assert.equal(viol, 0, 'prześwit utrzymany');
  assert.equal(f.__flPushN || 0, 0, 'bez awaryjnego wypchnięcia');
  resetWorld();
});

function pushRun(hz, z0) {
  const f = makeFighter('multirole', { x: -300, y: 50, vx: 1500, vy: 0, z: z0, vz: 0, angle: 0 });
  setFighterIntent(f, 1500, 0);
  setFighterAltitude(f, z0);
  setFighterHullObstacle(f, 0, 0, 0, 0, 0, 800, 250, -86, 114.5);
  const dt = 1 / hz;
  const zs = [];
  let maxLat = 0;
  for (let i = 0; i < hz * 0.6; i++) {
    stepFighterFlight(f, dt);
    f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    zs.push(f.z);
    maxLat = Math.max(maxLat, Math.abs(f.y - 50), Math.abs(f.vy));
  }
  return { f, zs, maxLat };
}

test('pilot emergency push: a fighter placed in the band over the footprint leaves vertically the shortest way, horizontal path unchanged, 60 = 120 Hz', () => {
  for (const [z0, dir] of [[60, 1], [-40, -1]]) {
    const a = pushRun(60, z0);
    const b = pushRun(120, z0);
    const r = a.f.radius;
    const exit = dir > 0 ? 114.5 + r : -86 - r;
    const tOut = (zs, hz) => (zs.findIndex((z) => dir > 0 ? z >= exit : z <= exit) + 1) / hz;
    assert.ok(tOut(a.zs, 60) > 0 && tOut(a.zs, 60) < 0.35, `${z0}: wyjście z pasa po ${tOut(a.zs, 60)} s`);
    assert.ok(Math.abs(tOut(a.zs, 60) - tOut(b.zs, 120)) <= 1 / 60 + 1e-9, '60 = 120 Hz');
    assert.ok(a.f.__flPushN >= 1, 'wypchnięcie');
    assert.ok(a.maxLat < 1e-9, `tor w poziomie bez zmian (odchyłka ${a.maxLat})`);
    assert.ok(Math.abs(a.f.vx - 1500) < 1e-9, 'prędkość pozioma bez zmian');
    assert.ok(Math.sign(a.zs[a.zs.length - 1] - z0) === dir, 'najkrótsza droga');
  }
});

test('altitude change in a role gives the same flight at 60 and 120 Hz', () => {
  const run = (hz) => {
    resetWorld();
    const ship = makeCapital(0, 0, { angle: 0.3 });
    const npc = makeFighter('multirole', { id: 777, x: -9000, y: 2000, vx: 2000 });
    world.npcs = [npc, ship];
    npc.target = ship; npc.targetCommitT = 999; npc.retargetTimer = 999;
    const zs = [];
    simulate([npc], 6, { hz, onTick: (t, i) => { if (i % (hz / 10) === 0) zs.push(npc.z); } });
    return zs;
  };
  const a = run(60);
  const b = run(120);
  let worst = 0;
  for (let k = 0; k < Math.min(a.length, b.length); k++) worst = Math.max(worst, Math.abs(a[k] - b[k]));
  assert.ok(worst < 20, `rozjazd wysokości ${worst.toFixed(1)} j.`);
  resetWorld();
});

test('dogfight in 3D: the pursuer follows a target vertically and fires with the nose on it', () => {
  resetWorld();
  const npc = makeFighter('multirole', { x: 0, y: 0, vx: 1500, z: 0 });
  const target = makeFighter('interceptor', { x: 2500, y: 300, vx: 1200, z: 450, friendly: false, angle: 0 });
  world.npcs = [npc, target];
  npc.target = target; npc.targetCommitT = 99; npc.retargetTimer = 99;
  window.aiPickBestTarget = () => target;
  let dzLate = 0;
  simulate([npc], 8, { others: [target], onTick: (t, i) => { target.angle = 0; if (t > 5) dzLate = Math.max(dzLate, Math.abs(npc.z - target.z));
    if (process.env.DBG && i % 12 === 0) { const dh = Math.hypot(target.x - npc.x, target.y - npc.y);
      console.log(t.toFixed(1), npc.state, npc.sub, dh.toFixed(0), npc.z.toFixed(0), (Math.atan2(npc.vz, Math.hypot(npc.vx, npc.vy)) * DEG).toFixed(1), (Math.atan2(target.z - npc.z, dh) * DEG).toFixed(1), (Math.abs(wrap(Math.atan2(target.y - npc.y, target.x - npc.x) - npc.angle)) * DEG).toFixed(1)); } } });
  if (process.env.DBG) console.log('dogfight shots', world.shots.filter((s) => s.owner === npc && s.target === target && s.def === MASTER_WEAPONS[npc.gun]).length);
  assert.ok(dzLate < 120, `różnica wysokości w pościgu ${dzLate.toFixed(0)} j.`);
  const shots = world.shots.filter((s) => s.owner === npc && s.target === target);
  assert.ok(shots.length > 5, `strzały ${shots.length}`);
  resetWorld();
});

test('a fighter on our tail: the defensive break also climbs or dives', () => {
  resetWorld();
  const npc = makeFighter('multirole', { x: 0, y: 0, vx: 2000, z: 300 });
  const target = makeFighter('interceptor', { x: 2000, y: 600, vx: 1500, z: 300, friendly: false });
  const attacker = makeFighter('interceptor', { x: -700, y: 0, vx: 2200, z: 300, friendly: false, angle: 0 });
  world.npcs = [npc, target, attacker];
  npc.target = target; npc.targetCommitT = 9; npc.retargetTimer = 9; npc.state = 'dogfight3D'; npc.sub = 'pursuit';
  runAdvancedFighterAI(npc, 0.05);
  assert.equal(npc.sub, 'defend');
  assert.ok(Math.abs(npc.__flWz - 300) >= FIGHTER_AI_TUNE.defendJinkZ - 1, `unik w pionie: zamiar ${npc.__flWz}`);
  resetWorld();
});

test('fire gate 3D: nose level, target far above — no shot; nose pitched onto it — shot', () => {
  resetWorld();
  const target = makeFighter('interceptor', { x: 600, y: 0, z: 400, friendly: false });
  const mk = (vz) => {
    const n = makeFighter('multirole', { x: 0, y: 0, vx: 1000, vy: 0, vz, z: 0, angle: 0, mslAmmo: 0 });
    n.target = target; n.targetCommitT = 99; n.retargetTimer = 99; n.state = 'dogfight3D'; n.sub = 'pursuit';
    return n;
  };
  world.npcs = [target];
  const level = mk(0);
  runAdvancedFighterAI(level, 0.05);
  assert.equal(world.shots.filter((s) => s.owner === level).length, 0, 'nos poziomo — bez strzału');
  const up = mk(1000 * Math.tan(Math.atan2(400, 600)));
  runAdvancedFighterAI(up, 0.05);
  assert.equal(world.shots.filter((s) => s.owner === up).length, 1, 'nos na celu — strzał');
  // Bramka wyłączona (pomiar A/B) — jak dawniej (2D).
  FIGHTER_AI_TUNE.fireGate = false;
  const level2 = mk(0);
  runAdvancedFighterAI(level2, 0.05);
  FIGHTER_AI_TUNE.fireGate = true;
  assert.equal(world.shots.filter((s) => s.owner === level2).length, 1);
  resetWorld();
});

test('launch: a fighter ejected from its carrier stays in the plane until clear of the hull, then climbs', () => {
  resetWorld();
  const carrier = { id: 9200, x: 0, y: 0, vx: 0, vy: 0, angle: 0, friendly: true, radius: 300, isCapitalShip: true, type: 'carrier',
    __halfLen: 900, __halfWid: 300 };
  const f = makeFighter('multirole', { x: 0, y: 330, vx: 0, vy: 620, z: 0, squad: { leader: carrier },
    formationOffset: { x: -200, y: 700, z: 0 }, __launchFrom: carrier });
  world.npcs = [f, carrier];
  let zWhileInside = 0;
  simulate([f], 4, { onTick: () => { if (inBox(carrier, f.x, f.y, 100)) zWhileInside = Math.max(zWhileInside, Math.abs(f.z)); } });
  assert.equal(zWhileInside, 0, 'w obrysie nosiciela — płaszczyzna');
  assert.equal(f.__flPushN || 0, 0, 'nosiciel przy starcie bez wypychania');
  assert.equal(f.__launchFrom, null);
  assert.ok(f.z > 100, `po wyjściu wznosi się (z = ${f.z.toFixed(0)})`);
  resetWorld();
});

test('master switch flat: no vertical intent, no obstacle, z stays 0', () => {
  resetWorld();
  FIGHTER_AI_TUNE.flat = true;
  const ship = makeCapital(0, 0);
  const npc = makeFighter('multirole', { x: -6000, y: 0, vx: 2000 });
  world.npcs = [npc, ship];
  npc.target = ship; npc.targetCommitT = 99; npc.retargetTimer = 99;
  simulate([npc], 6);
  assert.equal(npc.__flWz, undefined);
  assert.ok(!npc.__obOn);
  assert.equal(npc.z, 0);
  assert.equal(npc.vz, 0);
  resetWorld();
});
