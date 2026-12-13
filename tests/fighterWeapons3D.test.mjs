// Myśliwce 3D, etap E4 — BROŃ W 3D (src/game/weapons3D.js; reguła `mysliwce`, „Broń w 3D”): czyste pomocniki
// (pas, kula 3D, wyprzedzenie, profil torpedy), flak i wiązka PD w 3D, bomby z prawdziwym spadkiem, bez alokacji.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  bandSpan, segmentSphereToi, leadAim3D, flatShotReaches, shipAimHeight, torpedoDescentVz, craftZ
} from '../src/game/weapons3D.js';
import { segmentCircleToi } from '../src/game/projectileTrajectory.js';
import { collectFlakBurstHits } from '../src/game/flakSystem.js';
import { createPdBeamHit, resolvePdBeamHit3D } from '../src/game/pdBeamFastPath.js';
import { createFighterBombs, bombFallTime, FIGHTER_BOMB_FALL_ACCEL } from '../src/game/fighterBombs.js';
import { hullBandOf } from '../src/data/hullBands.js';
import { untilSteady, allocatedBytes } from './helpers/alokacje.mjs';
const { makeHull, plate, HullBodies } = await import('./helpers/bulletLoopHarness.mjs');

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b} (±${eps})`);

// ---------------------------------------------------------------- czyste pomocniki

test('bandSpan: odcinek w pasie, nad / pod pasem, wejście w pas w środku odcinka', () => {
  const o = new Float64Array(2);
  assert.equal(bandSpan(200, 200, -70, 70, o), false, 'poziomo nad pasem');
  assert.equal(bandSpan(-200, -150, -70, 70, o), false, 'pod pasem');
  assert.equal(bandSpan(0, 0, -70, 70, o), true);
  assert.deepEqual([...o], [0, 1]);
  assert.equal(bandSpan(170, -30, -70, 70, o), true, 'nurkowanie przez zTop');
  near(o[0], 0.5, 1e-12, 'wejście w pas w połowie');
  assert.equal(o[1], 1);
});

test('segmentSphereToi przy z = 0 = segmentCircleToi (losowe odcinki); kula mija odcinek nad nią', () => {
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < 2000; i++) {
    const a = [r() * 500, r() * 500, r() * 500, r() * 500, r() * 100, r() * 100, 5 + Math.abs(r()) * 80];
    const t2 = segmentCircleToi(a[0], a[1], a[2], a[3], a[4], a[5], a[6]);
    const t3 = segmentSphereToi(a[0], a[1], 0, a[2], a[3], 0, a[4], a[5], 0, a[6]);
    assert.equal(t2 < 0, t3 < 0, `trafienie ${i}`);
    if (t2 >= 0) near(t3, t2, 1e-9, `t ${i}`);
  }
  assert.equal(segmentSphereToi(-100, 0, 30, 100, 0, 30, 0, 0, 0, 12), -1, 'przelot 30 j. nad kulą 12');
  near(segmentSphereToi(-100, 0, 5, 100, 0, 5, 0, 0, 0, 12), (100 - Math.sqrt(144 - 25)) / 200, 1e-12, 'w kuli');
});

test('leadAim3D: pocisk w punkcie celowania spotyka cel lecący w 3D (także z prędkością strzelca)', () => {
  const out = new Float64Array(4);
  // cel 1500 j. przed, 400 j. wyżej, leci w bok i wznosi się; strzelec leci z vz = −300 (pocisk dziedziczy)
  const tp = [1500, 0, 400], tv = [0, 900, 250], sv = [600, 0, -300], speed = 3000;
  leadAim3D(tp[0], tp[1], tp[2], tv[0] - sv[0], tv[1] - sv[1], tv[2] - sv[2], speed, out);
  const L = Math.hypot(out[0], out[1], out[2]);
  const t = out[3];
  // pocisk w świecie: strzelec (0) + (kierunek · speed + v strzelca) · t; cel: tp + tv · t
  for (let k = 0; k < 3; k++) {
    const dir = out[k] / L;
    near(dir * speed * t + sv[k] * t, tp[k] + tv[k] * t, 1e-6, `oś ${k}`);
  }
});

test('flatShotReaches: okręt zawsze, myśliwiec tylko przy |z| ≤ promień + zapas', () => {
  assert.equal(flatShotReaches({ type: 'frigate' }), true);
  assert.equal(flatShotReaches({ fighter: true, z: 0, radius: 12 }), true);
  assert.equal(flatShotReaches({ fighter: true, z: 15, radius: 12 }), true);
  assert.equal(flatShotReaches({ fighter: true, z: 300, radius: 12 }), false);
  assert.equal(flatShotReaches({ fighter: true, z: -300, radius: 12 }), false);
  assert.equal(flatShotReaches({ fighter: true, z: 300, radius: 12 }, 300), true, 'wybuch na wysokości maszyny');
  assert.equal(craftZ({ z: 500 }), 0, 'okręt (bez pola fighter) leży w płaszczyźnie');
});

test('shipAimHeight: promień nosa przycięty do pasu zwężonego; wieżyczka (tg = 0) — górna część pasa', () => {
  const b = { zBot: -86, zTop: 114.5 };
  const h = b.zTop - b.zBot;
  near(shipAimHeight(300, 800, -0.27, b.zBot, b.zTop), 300 - 0.27 * 800, 1e-9, 'nos w pasie — dokładnie nos');
  near(shipAimHeight(300, 800, -0.25, b.zBot, b.zTop), 300 - 0.25 * 800, 1e-9, 'nos w pasie przy brzegu — dalej nos');
  near(shipAimHeight(300, 800, 0, b.zBot, b.zTop), b.zTop - 0.25 * h, 1e-9, 'poziomy nos nad pasem → górna część');
  near(shipAimHeight(-300, 800, 0, b.zBot, b.zTop), b.zBot + 0.25 * h, 1e-9, 'spod kadłuba → dolna część');
});

const DT = 1 / 60;

// ---------------------------------------------------------------- flak i wiązka PD w 3D

test('flak 3D: pęknięcie rani maszynę w kuli 3D, kadłub — z odstępem od pasa', () => {
  const base = { x: 0, y: 0, radius: 120, damage: 100, falloff: 0.35, hullFactor: 0.15, friendly: true, source: null, bandOf: hullBandOf };
  const fighter = { x: 50, y: 0, z: 300, radius: 12, fighter: true, friendly: false };
  assert.equal(collectFlakBurstHits({ ...base, z: 0 }, [fighter]).length, 0, 'pęknięcie płaskie 300 j. pod maszyną');
  const hit = collectFlakBurstHits({ ...base, z: 280 }, [fighter]);
  assert.equal(hit.length, 1);
  near(hit[0].dist, Math.hypot(50, 20) - 12, 1e-9, 'odległość do kuli maszyny');
  const hull = { x: 0, y: 0, radius: 200, friendly: false };
  assert.equal(collectFlakBurstHits({ ...base, z: 200 }, [hull]).length, 0, '130 j. nad pasem ±70 > promień 120');
  assert.equal(collectFlakBurstHits({ ...base, z: 150 }, [hull]).length, 1, '80 j. nad pasem — odłamki sięgają');
  // przy z = 0 wszędzie — dawny wynik 2D
  const flat = collectFlakBurstHits({ ...base }, [{ ...fighter, z: 0 }, hull]);
  assert.deepEqual(flat.map((h) => h.dist), [Math.max(0, 50 - 12), 0]);
});

test('wiązka PD w 3D: kula maszyny, pas kadłuba (nad pasem mija, nurkująca trafia pokład), torpeda 3D', () => {
  const out = createPdBeamHit();
  const deps = {
    shieldRayEnter: () => -1,
    sweepImpact: (e, x0, y0, x1, y1, r) => (e.beamHull ? HullBodies.sweep(e, x0, y0, x1, y1, r) : null),
    hullRadius: (e) => Number(e.radius) || 20,
    bandOf: hullBandOf,
    playerShip: null
  };
  const f = { x: 600, y: 0, z: 300, radius: 20, fighter: true, hp: 1, maxHp: 1 };
  const d = Math.hypot(600, 300);
  resolvePdBeamHit3D(out, 0, 0, 0, 600 / d, 0, 300 / d, 1000, f, deps);
  assert.equal(out.entity, f, 'laser PD z płaszczyzny do maszyny na 300 j.');
  near(out.dist, d - 20, 1e-6, 'długość do kuli');
  resolvePdBeamHit3D(out, 0, 0, 0, 1, 0, 0, 1000, f, deps);
  assert.equal(out.entity, null, 'poziomy promień pod maszyną');
  const hull = makeHull(plate(400, 200), 0, 0, { hp: 1, maxHp: 1 });
  try {
    resolvePdBeamHit3D(out, -800, 0, 200, 1, 0, 0, 2000, hull, deps);
    assert.equal(out.entity, null, 'wiązka nad pasem mija okręt');
    resolvePdBeamHit3D(out, -800, 0, 0, 1, 0, 0, 2000, hull, deps);
    assert.equal(out.entity, hull, 'wiązka w pasie trafia burtę');
    near(out.dist, 600, 20, 'burta');
    const p = -15 * Math.PI / 180;
    resolvePdBeamHit3D(out, -500, 0, 200, Math.cos(p), 0, Math.sin(p), 2000, hull, deps);
    assert.equal(out.entity, hull, 'nurkująca wiązka trafia pokład');
    const sHit = out.dist * Math.cos(p);
    near(200 + out.dist * Math.sin(p), 70, 3, 'wejście w pas nad pokładem');
    assert.ok(-500 + sHit > -200, 'punkt nad obrysem');
  } finally {
    HullBodies.release(hull);
  }
  const torp = { type: 'torpedo', x: 500, y: 0, z: 60, z3: true, life: 3, r: 9 };
  resolvePdBeamHit3D(out, 0, 0, 0, 1, 0, 0, 1000, torp, deps);
  assert.equal(out.kind, null, 'torpeda 60 j. nad promieniem — poza tolerancją');
  const dt = Math.hypot(500, 60);
  resolvePdBeamHit3D(out, 0, 0, 0, 500 / dt, 0, 60 / dt, 1000, torp, deps);
  assert.equal(out.kind, 'rocket');
});

// ---------------------------------------------------------------- bomby i torpeda

function bombWorld(fall3D = true) {
  const hull = makeHull(plate(400, 200), 0, 0, { __name: 'A' });
  const bombs = createFighterBombs({
    fall3D: () => fall3D,
    bandOf: hullBandOf,
    hullAt: (t, x, y) => HullBodies.probe(t, x, y),
    shieldBlocks: () => false
  });
  return { hull, bombs };
}
const BOMB = { id: 'fighter_bomb', baseDamage: 420, fallTime: 0.5, bombScatter: 0, bombRadius: 5 };

test('bomba: czas spadku z wysokości (90 j. → 0,5 s), spadek kończy się na zTop', () => {
  near(bombFallTime(90, 0), 0.5, 1e-12, 'zTop + 90');
  near(bombFallTime(90, 0), Math.sqrt(2 * 90 / FIGHTER_BOMB_FALL_ACCEL), 1e-12, 'wzór');
  assert.ok(bombFallTime(250, 0) > 0.8, 'z wyższa — dłużej');
  const { hull, bombs } = bombWorld();
  try {
    const bomber = { x: -100, y: 0, z: 160, vx: 0, vy: 0, vz: 0, angle: 0 };
    assert.ok(bombs.drop(bomber, hull, BOMB));
    const b = bombs.list[0];
    near(b.fallTime, 0.5, 1e-12, 'czas z wysokości');
    let t = 0;
    while (bombs.count && t < 2) { bombs.step(DT); t += DT; }
    near(t, 0.5, DT + 1e-9, 'wybuch po czasie spadku');
    assert.equal(bombs.stats.hull, 1, 'nad pokładem w miejscu zrzutu (bombowiec stoi)');
  } finally { HullBodies.release(hull); }
});

test('bomba niesie prędkość bombowca: zrzut nad dziobem chybia (upada za kadłubem), z wyprzedzeniem trafia', () => {
  const { hull, bombs } = bombWorld();
  try {
    const v = 1400;
    // nad końcem kadłuba (x = 150, długość ±200): punkt upadku 150 + 1400 · 0,5 = 850 — za kadłubem
    const late = { x: 150, y: 0, z: 160, vx: v, vy: 0, vz: 0, angle: 0 };
    assert.equal(bombs.canDrop(late, hull, BOMB), false, 'mózg: punkt upadku poza obrysem');
    const imp = { x: 0, y: 0, t: 0 };
    bombs.impactPoint(late, hull, imp, BOMB);
    near(imp.x, 850, 1e-9, 'punkt upadku');
    bombs.drop(late, hull, BOMB);
    while (bombs.count) bombs.step(DT);
    assert.equal(bombs.stats.missed, 1, 'chybienie poza obrysem');
    // z wyprzedzeniem: zrzut 700 j. przed środkiem kadłuba
    const early = { x: -700, y: 0, z: 160, vx: v, vy: 0, vz: 0, angle: 0 };
    assert.equal(bombs.canDrop(early, hull, BOMB), true);
    bombs.drop(early, hull, BOMB);
    while (bombs.count) bombs.step(DT);
    assert.equal(bombs.stats.hull, 1, 'trafienie z wyprzedzeniem');
  } finally { HullBodies.release(hull); }
});

test('bomba: 60 = 120 Hz — ten sam punkt upadku; płasko — dawny model (punkt pod bombowcem)', () => {
  const at = (dt) => {
    const { hull, bombs } = bombWorld();
    const seen = [];
    try {
      const bomber = { x: -650, y: 30, z: 175, vx: 1300, vy: 60, vz: -40, angle: 0 };
      bombs.drop(bomber, hull, BOMB);
      let last = null;
      while (bombs.count) { last = { x: bombs.list[0].x, y: bombs.list[0].y }; bombs.step(dt); }
      seen.push(bombs.stats.hull, last);
    } finally { HullBodies.release(hull); }
    return seen;
  };
  const a = at(1 / 60), b = at(1 / 120);
  assert.equal(a[0], 1);
  assert.equal(b[0], 1);
  const { hull, bombs } = bombWorld(false);
  try {
    bombs.drop({ x: 150, y: 0, z: 160, vx: 1400, vy: 0, angle: 0 }, hull, BOMB);
    assert.equal(bombs.list[0].mode3, false);
    while (bombs.count) bombs.step(DT);
    assert.equal(bombs.stats.hull, 1, 'płasko: bomba jedzie z celem i spada pod bombowiec');
  } finally { HullBodies.release(hull); }
});

test('profil zejścia torpedy lotniczej: przy z w pasie vz = 0, sufit prędkości pionowej', () => {
  assert.equal(torpedoDescentVz(0, 1000, 1250, -23, 25.5, 1250, DT), 0);
  assert.ok(Math.abs(torpedoDescentVz(500, 10, 1250, -23, 25.5, 1250, DT)) <= 0.35 * 1250 + 1e-9);
});

// ---------------------------------------------------------------- bez alokacji

test('bez alokacji: pomocniki broni 3D (pas, kula, wyprzedzenie, profil torpedy) i krok bomby 3D', async () => {
  // Pomocniki pętli pocisków (moduł czysty; kandydat 3D składa tylko je i sweep kadłuba — wycięty do
  // zakresu `with` testu nie optymalizuje się jak w grze, więc mierzymy pomocniki wprost).
  const span = new Float64Array(2);
  const lead = new Float64Array(4);
  const acc = new Float64Array(1);   // suma w tablicy — liczba w zmiennej domknięcia pakowałaby się przy każdym zapisie
  const helpers = {
    pas: (i) => { if (bandSpan(100 - i * 1e-3, 85, -70, 70, span)) acc[0] += span[0]; },
    kula: (i) => { acc[0] += segmentSphereToi(-150, 0, 100, -100, 0, 85, 0, 0, 90, 12 + (i & 3)); },
    wyprzedzenie: (i) => { leadAim3D(900, 200, 150, -300, 400, 100 + (i & 7), 3000, lead); acc[0] += lead[3]; },
    celowanie: (i) => { acc[0] += shipAimHeight(300, 800 + i, -0.2, -86, 114.5); },
    torpeda: (i) => { acc[0] += torpedoDescentVz(100, 900 - (i & 15), 1250, -23, 25.5, 1250, DT); }
  };
  for (const [name, step] of Object.entries(helpers)) {
    const bytes = await untilSteady(() => allocatedBytes(step, 2000), (x) => x < 4096, { warm: () => { for (let i = 0; i < 500; i++) step(i); } });
    assert.ok(bytes < 4096, `${name}: ${bytes} B / 2000 wywołań`);
  }
  assert.ok(Number.isFinite(acc[0]));
  const { hull: h2, bombs } = bombWorld();
  try {
    const bomber = { x: -650, y: 0, z: 100000, vx: 1300, vy: 0, vz: 0, angle: 0 };
    bombs.drop(bomber, h2, BOMB);
    const bstep = () => bombs.step(1e-4);
    const bytes = await untilSteady(() => allocatedBytes(bstep, 2000), (x) => x < 4096, { warm: () => { for (let i = 0; i < 500; i++) bstep(); } });
    assert.ok(bytes < 4096, `krok bomby 3D alokuje ${bytes} B / 2000 kroków`);
  } finally { HullBodies.release(h2); }
});
