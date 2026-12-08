// Myśliwce 3D, etap E4 — BROŃ W 3D (src/game/weapons3D.js, klej w index.html; reguła `mysliwce`, „Broń w 3D”).
// Pas trafień kadłuba, kula 3D myśliwca, odcinek w ruchu względnym z wysokością, tarcza w pasie, flak i wiązka PD
// w 3D, bomby z prawdziwym spadkiem, torpeda lotnicza schodząca do pasa przed celem, wybór kierunku strzału
// (planShot3D), ślad płaski = kod sprzed E4 bit w bit, 60 = 120 Hz, bez alokacji.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  bandSpan, segmentSphereToi, leadAim3D, flatShotReaches, shipAimHeight, torpedoDescentVz, craftZ, WEAPONS3D_STATS, WEAPONS3D_TUNE
} from '../src/game/weapons3D.js';
import { segmentCircleToi } from '../src/game/projectileTrajectory.js';
import { collectFlakBurstHits } from '../src/game/flakSystem.js';
import { createPdBeamHit, resolvePdBeamHit3D } from '../src/game/pdBeamFastPath.js';
import { createFighterBombs, bombFallTime, FIGHTER_BOMB_FALL_ACCEL } from '../src/game/fighterBombs.js';
import { hullBandOf } from '../src/data/hullBands.js';
import { readIndexHtml, loadIndexFunction } from './helpers/indexSource.mjs';
import { addWeapons3DGlue } from './helpers/weapons3DGlue.mjs';
import { untilSteady, allocatedBytes } from './helpers/alokacje.mjs';
const { createBulletLoop, makeHull, makeFighter, plate, releaseAll, shot, HullBodies } = await import('./helpers/bulletLoopHarness.mjs');
const { runFlatScene } = await import('./helpers/weapons3DFlatScene.mjs');

const html = readIndexHtml();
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

// ---------------------------------------------------------------- pętla pocisków gry

test('ślad płaski (z = 0 wszędzie): pętla z bronią 3D = pętla sprzed E4 bit w bit (wzorzec z 551247aa)', () => {
  const golden = readFileSync(new URL('./helpers/weapons3DFlatTrace.json', import.meta.url), 'utf8').trim();
  // Scena ma pociski CIWS przy maszynach w płaszczyźnie: zapalnik zbliżeniowy CIWS (decyzja 2026-12-03) to świadoma
  // zmiana wyniku w 3D — bez zapalnika (ciwsFuse 0) pętla 3D przy z = 0 jest dawną pętlą bit w bit.
  const fuse = WEAPONS3D_TUNE.ciwsFuse;
  WEAPONS3D_TUNE.ciwsFuse = 0;
  let now;
  try { now = JSON.stringify(runFlatScene(html, { glue: true })); } finally { WEAPONS3D_TUNE.ciwsFuse = fuse; }
  assert.equal(now, golden, 'ślad płaski różni się od kodu sprzed E4');
  // ?mysliwcePlasko=1 — ten sam ślad także z zapalnikiem w strojeniu (płasko zapalnik się nie włącza)
  const flat = JSON.stringify(runFlatScene(html, { glue: true, scope: { FIGHTER_AI_TUNE: { flat: true } } }));
  assert.equal(flat, golden, '?mysliwcePlasko=1 — ten sam ślad');
  assert.ok(fuse > 0);
  const withFuse = JSON.stringify(runFlatScene(html, { glue: true }));
  assert.notEqual(withFuse, golden, 'zapalnik CIWS zmienia wynik sceny z pociskami CIWS przy maszynach (3D)');
});

test('zapalnik zbliżeniowy CIWS: pocisk mijający maszynę w ~20 j. (3D, ruch względny) rani ją; reszta broni i płasko — bez', () => {
  const run = (b, { z = 300, flat = false, vx = 0, vz = 0 } = {}) => {
    const loop = createBulletLoop(html);
    loop.game.FIGHTER_AI_TUNE.flat = flat;
    const f = makeFighter(0, 0, z, { __name: 'F', vx, vz });
    loop.game.npcs.push(f);
    loop.game.bullets.push(b);
    WEAPONS3D_STATS.reset();
    fly(loop);
    return { hits: loop.events.filter((e) => e.type === 'impact'), fuse: WEAPONS3D_STATS.ciwsFuse };
  };
  const R = 12 + 2;   // promień maszyny + pocisku
  const F = WEAPONS3D_TUNE.ciwsFuse;
  assert.equal(F, 20);
  // nad maszyną o 30 j.: bez zapalnika mija (R 14), z zapalnikiem (R + 20 = 34) trafia
  let r = run(shot({ x: -900, y: 0, vx: 3000, vy: 0, z: 330, z3: true, type: 'ciws', owner: 'player' }));
  assert.equal(r.hits.length, 1, 'CIWS 30 j. nad maszyną — zapalnik');
  assert.equal(r.fuse, 1, 'licznik zapalnika');
  assert.equal(run(shot({ x: -900, y: 0, vx: 3000, vy: 0, z: 330, z3: true, type: 'autocannon' })).hits.length, 0, 'działko — bez zapalnika');
  assert.equal(run(shot({ x: -900, y: 0, vx: 3000, vy: 0, z: 300 + R + F + 3, z3: true, type: 'ciws', owner: 'player' })).hits.length, 0, 'poza zapalnikiem');
  // w poprzek w płaszczyźnie maszyny (z = 0): pocisk płaski CIWS mija o 25 j. w bok — zapalnik; płasko — pudło jak dawniej
  r = run(shot({ x: -900, y: 25, vx: 3000, vy: 0, type: 'ciws', owner: 'player' }), { z: 0 });
  assert.equal(r.hits.length, 1, 'z = 0, 25 j. w bok — zapalnik');
  assert.equal(run(shot({ x: -900, y: 25, vx: 3000, vy: 0, type: 'ciws', owner: 'player' }), { z: 0, flat: true }).hits.length, 0, 'płasko — bez zapalnika');
  // najbliższe podejście W ŚRODKU kroku, nie na końcach: szybki pocisk (100 j. na krok) mija maszynę o 25 j. w połowie
  // odcinka; końce odcinka są ~55 j. od niej
  {
    const loop = createBulletLoop(html);
    const f = makeFighter(0, 0, 0, { __name: 'F' });
    loop.game.npcs.push(f);
    loop.game.bullets.push(shot({ x: -50, y: 25, vx: 6000, vy: 0, type: 'ciws', owner: 'player', r: 0.5 }));
    fly(loop, 1);
    assert.equal(loop.events.filter((e) => e.type === 'impact').length, 1, 'podejście w połowie kroku');
  }
  // ruch względny: maszyna wznosi się 3000 j/s (50 j. na krok), pocisk CIWS przecina jej x w połowie kroku 45 j. nad
  // jej wysokością z końca kroku — w ruchu względnym podejście 20 j. (zapalnik), z pozy końca kroku byłoby 45 j.
  {
    const loop = createBulletLoop(html);
    const f = makeFighter(0, 0, -25, { __name: 'F', vz: 3000 });
    loop.game.npcs.push(f);
    loop.game.bullets.push(shot({ x: -50, y: 0, vx: 6000, vy: 0, z: 20, z3: true, type: 'ciws', owner: 'player', r: 0.5 }));
    fly(loop, 1);
    assert.equal(loop.events.filter((e) => e.type === 'impact').length, 1, 'ruch względny z wysokością');
  }
});

const DT = 1 / 60;
function fly(loop, steps = 120, npcs = loop.game.npcs, dt = DT) {
  for (let i = 0; i < steps && loop.game.bullets.length; i++) {
    for (const e of npcs) { e.x += (e.vx || 0) * dt; e.y += (e.vy || 0) * dt; if (e.fighter) e.z += (e.vz || 0) * dt; }
    loop.step(dt);
  }
}

test('pas kadłuba: pocisk 3D nad / pod pasem przelatuje, w pasie trafia; nurkujący trafia pokład', () => {
  const run = (b) => {
    const loop = createBulletLoop(html);
    const hull = makeHull(plate(400, 200), 0, 0, { __name: 'A' });
    loop.game.npcs.push(hull);
    loop.game.bullets.push(b);
    WEAPONS3D_STATS.reset();
    fly(loop);
    releaseAll([hull]);
    return { ev: loop.events.filter((e) => e.type === 'impact'), dmg: hull.hpLost, stats: { ...WEAPONS3D_STATS } };
  };
  const band = hullBandOf({});
  assert.deepEqual([band.zBot, band.zTop], [-70, 70], 'kadłub bez profilu — pas ±70');
  let r = run(shot({ x: -900, y: 0, vx: 3000, vy: 0, z: 200, z3: true }));
  assert.equal(r.ev.length, 0, 'nad pasem — bez trafienia');
  assert.ok(r.stats.overBand >= 1, 'licznik przelotu nad pasem');
  r = run(shot({ x: -900, y: 0, vx: 3000, vy: 0, z: -200, z3: true }));
  assert.equal(r.ev.length, 0, 'pod pasem — bez trafienia');
  assert.ok(r.stats.underBand >= 1, 'licznik przelotu pod pasem');
  r = run(shot({ x: -900, y: 0, vx: 3000, vy: 0, z: 0, z3: true }));
  assert.equal(r.ev.length, 1, 'w pasie — trafienie');
  assert.ok(r.ev[0].x < -150, 'trafienie w burtę od strony lotu');
  assert.equal(r.stats.bandHull, 1);
  // nurkowanie 15° z 200 j. nad środkiem obrysu: wejście w pas (z = 72) w punkcie nad pokładem
  const vx = 3000 * Math.cos(15 * Math.PI / 180);
  const vz = -3000 * Math.sin(15 * Math.PI / 180);
  r = run(shot({ x: -300, y: 0, vx, vy: 0, z: 150, vz, z3: true }));
  assert.equal(r.ev.length, 1, 'nurkujący pocisk trafia pokład');
  assert.ok(r.ev[0].x > -200 && r.ev[0].x < 200, `trafienie nad obrysem (x = ${r.ev[0].x})`);
  near(r.ev[0].z, 72, 3, 'wysokość trafienia = brzeg pasa (zTop + r)');
  assert.equal(r.stats.deckEntry, 1);
});

test('tarcza zajmuje pas kadłuba: w pasie zatrzymuje, nad pasem pocisk mija tarczę i kadłub', () => {
  const run = (z) => {
    const loop = createBulletLoop(html);
    const hull = makeHull(plate(400, 200), 0, 0, { __name: 'A', __testShieldR: 320, _blkShieldR: 320, _blkShieldProg: 1, shield: { val: 1000, max: 1000 } });
    loop.game.npcs.push(hull);
    loop.game.bullets.push(shot({ x: -900, y: 0, vx: 3000, vy: 0, z, z3: true }));
    fly(loop);
    releaseAll([hull]);
    return loop.events;
  };
  const inBand = run(0);
  assert.equal(inBand.filter((e) => e.type === 'shield').length, 1, 'tarcza w pasie');
  near(inBand.find((e) => e.type === 'shield').x, -322, 3, 'na obrysie tarczy');
  const over = run(150);
  assert.equal(over.length, 0, 'nad pasem — ani tarcza, ani kadłub');
});

test('kula 3D myśliwca: pocisk płaski mija maszynę na wysokości, pocisk 3D na jej wysokości trafia', () => {
  const run = (b, z = 300) => {
    const loop = createBulletLoop(html);
    const f = makeFighter(0, 0, z, { __name: 'F' });
    loop.game.npcs.push(f);
    loop.game.bullets.push(b);
    WEAPONS3D_STATS.reset();
    fly(loop);
    return loop.events.filter((e) => e.type === 'impact');
  };
  assert.equal(run(shot({ x: -900, y: 0, vx: 3000, vy: 0 })).length, 0, 'płaski pod maszyną na 300 j.');
  const hit = run(shot({ x: -900, y: 0, vx: 3000, vy: 0, z: 300, z3: true }));
  assert.equal(hit.length, 1);
  near(hit[0].z, 300, 1e-9, 'efekt na wysokości maszyny');
  assert.equal(run(shot({ x: -900, y: 0, vx: 3000, vy: 0, z: 330, z3: true })).length, 0, '30 j. nad maszyną (r 12 + 2)');
  assert.equal(run(shot({ x: -900, y: 0, vx: 3000, vy: 0, z: 310, z3: true })).length, 1, '10 j. nad środkiem — w kuli');
  assert.equal(run(shot({ x: -900, y: 0, vx: 3000, vy: 0 }), 0).length, 1, 'maszyna w płaszczyźnie — płaski trafia jak dawniej');
});

test('odcinek w ruchu względnym z wysokością: wznosząca się maszyna — pocisk na jej wysokości z połowy kroku trafia', () => {
  // maszyna wznosi się 3000 j/s (50 j. na krok 1/60 s); pocisk przecina jej x w połowie kroku
  const run = (z) => {
    const loop = createBulletLoop(html);
    const f = makeFighter(0, 0, -25, { __name: 'F', vz: 3000 });
    loop.game.npcs.push(f);
    // pocisk startuje 50 j. przed maszyną, 6000 j/s: w kroku 100 j. — x maszyny w połowie
    loop.game.bullets.push(shot({ x: -50, y: 0, vx: 6000, vy: 0, z, z3: true, r: 0.5 }));
    fly(loop, 1);
    return loop.events.filter((e) => e.type === 'impact').length;
  };
  assert.equal(run(0), 1, 'wysokość maszyny w połowie kroku (−25 + 25)');
  assert.equal(run(25), 0, 'wysokość z końca kroku — w ruchu względnym pudło');
  assert.equal(run(-25), 0, 'wysokość z początku kroku — pudło');
});

test('60 = 120 Hz: pocisk 3D na manewrującą maszynę — ten sam wynik i punkt trafienia', () => {
  const run = (dt, z) => {
    const loop = createBulletLoop(html);
    const f = makeFighter(800, 100, 280, { __name: 'F', vx: -400, vy: -300, vz: 120 });
    loop.game.npcs.push(f);
    loop.game.bullets.push(shot({ x: -500, y: -200, vx: 2800, vy: 0, z, vz: 0, z3: true }));
    fly(loop, Math.round(2 / dt), loop.game.npcs, dt);
    return loop.events.filter((e) => e.type === 'impact');
  };
  for (const z of [300, 330, 400]) {
    const a = run(1 / 60, z);
    const b = run(1 / 120, z);
    assert.equal(a.length, b.length, `z = ${z}`);
    if (a.length) { near(a[0].x, b[0].x, 2, 'x'); near(a[0].z, b[0].z, 1, 'z'); }
  }
});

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

test('torpeda lotnicza schodzi do pasa celu PRZED celem (60 i 120 Hz)', () => {
  const scope = {
    isTargetAlive: (t) => !!t && !t.dead,
    getTargetX: (t) => t.x, getTargetY: (t) => t.y,
    writeEntityVelocity: (e, out) => { out.x = e.vx || 0; out.y = e.vy || 0; return out; },
    window: { getFighterTargetGeom: (t, out) => { out.r = 120; return true; } }
  };
  addWeapons3DGlue(html, scope);
  const run = (dt) => {
    const target = { x: 2800, y: 0, vx: 0, vy: 0, type: 'frigate', shipFrame: 'terran_frigate', radius: 60 };
    const band = hullBandOf(target);
    const b = { x: 0, y: 0, z: 100, vx: 1250, vy: 0, vz: 0, ivx: 0, ivy: 0, ivz: 0, target };
    let zAtEdge = null;
    for (let t = 0; t < 4; t += dt) {
      scope.stepTorpedoDescent(b, dt);
      b.x += b.vx * dt; b.z += b.vz * dt;
      if (zAtEdge === null && b.x >= target.x - 120) zAtEdge = b.z;
    }
    return { zAtEdge, band };
  };
  const a = run(1 / 60), c = run(1 / 120);
  for (const r of [a, c]) assert.ok(r.zAtEdge <= r.band.zTop && r.zAtEdge >= r.band.zBot, `w pasie przed burtą (z = ${r.zAtEdge})`);
  near(a.zAtEdge, c.zAtEdge, 1, '60 = 120 Hz');
  // profil sam w sobie: przy z w pasie — vz = 0; sufit prędkości pionowej
  assert.equal(torpedoDescentVz(0, 1000, 1250, -23, 25.5, 1250, DT), 0);
  assert.ok(Math.abs(torpedoDescentVz(500, 10, 1250, -23, 25.5, 1250, DT)) <= 0.35 * 1250 + 1e-9);
});

// ---------------------------------------------------------------- kierunek strzału (planShot3D z index.html)

function planScope() {
  const scope = {
    isTargetAlive: (t) => !!t && !t.dead,
    getTargetX: (t) => t.x, getTargetY: (t) => t.y,
    writeEntityVelocity: (e, out) => { out.x = e.vx || 0; out.y = e.vy || 0; return out; },
    isPointDefenseWeapon: (w) => w.mountType === 'aux',
    isFlakWeapon: (w) => w.category === 'flak',
    window: {}
  };
  addWeapons3DGlue(html, scope);
  scope.planShot3D = loadIndexFunction(html, 'function planShot3D(shooter, target, weapon, muzzle, speed, aimPoint, baseAngle, range) {', 'planShot3D', scope);
  return scope;
}

test('planShot3D: myśliwiec na okręt — wzdłuż nosa w pasie; na myśliwca — wyprzedzenie 3D; PD do maszyny — w jej z', () => {
  const S = planScope();
  const gun = { category: 'ciws', mountType: 'fighter' };
  const muzzle = (x, y, vx = 0, vy = 0) => ({ pos: { x, y }, baseVel: { x: vx, y: vy } });
  // myśliwiec nurkuje 15° (vz / v), okręt 1000 j. przed nim; punkt celowania 2D w środku okrętu
  const v = 2000, p = 15 * Math.PI / 180;
  const fighter = { fighter: true, x: 0, y: 0, z: 300, vx: v * Math.cos(p), vy: 0, vz: -v * Math.sin(p) };
  const ship = { x: 1000, y: 0, type: 'battleship', shipFrame: 'terran_battleship' };
  // punkt celowania jak getLeadAim w grze (układ strzelca): okręt stoi, strzelec leci vx
  const tl = 1000 / (3000 + fighter.vx);
  const s = S.planShot3D(fighter, ship, gun, muzzle(0, 0, fighter.vx, 0), 3000, { x: 1000 - fighter.vx * tl, y: 0 }, 0, 1200);
  assert.ok(s, 'strzał 3D');
  // nos: 300 − 1000 · tg 15° = 32 — w pasie Bellatora (−86…114,5): kierunek ≈ nos poprawiony o ruch pionowy strzelca
  const zHit = s.z0 + (s.sp * 3000 + s.ivz) * (1000 / (s.cp * 3000 + fighter.vx));
  // tolerancja: punkt celowania 2D gry liczy czas lotu z pełną prędkością poziomą (pochylenie ją zmniejsza o ~2%)
  near(zHit, 300 - 1000 * Math.tan(p), 12, 'pocisk dochodzi do okrętu na wysokości nosa');
  // na myśliwca: punkt spotkania
  const enemy = { fighter: true, x: 900, y: 200, z: 450, vx: -300, vy: 400, vz: 100 };
  const me = { fighter: true, x: 0, y: 0, z: 300, vx: 1500, vy: 0, vz: 0 };
  const s2 = S.planShot3D(me, enemy, gun, muzzle(0, 0, 1500, 0), 3000, { x: 900, y: 200 }, 0, 1200);
  const t = S._lead3D[3];
  const bx = (Math.cos(s2.angle) * s2.cp * 3000 + 1500) * t;
  const by = Math.sin(s2.angle) * s2.cp * 3000 * t;
  const bz = 300 + (s2.sp * 3000 + 0) * t;
  near(bx, 900 - 300 * t, 1e-6, 'x spotkania'); near(by, 200 + 400 * t, 1e-6, 'y'); near(bz, 450 + 100 * t, 1e-6, 'z');
  // okręt (bez pola fighter) strzelający PD do maszyny w powietrzu — z płaszczyzny w jej z
  const pd = { mountType: 'aux', category: 'ciws' };
  const capital = { x: 0, y: 0, vx: 0, vy: 0 };
  const s3 = S.planShot3D(capital, { ...enemy, vx: 0, vy: 0, vz: 0 }, pd, muzzle(0, 0), 2000, { x: 900, y: 200 }, 0, 1500);
  assert.equal(s3.z0, 0);
  near(s3.sp, 450 / Math.hypot(900, 200, 450), 1e-9, 'pochylenie na maszynę');
  // działo główne okrętu do maszyny — płasko (null); maszyna w płaszczyźnie — PD płasko
  assert.equal(S.planShot3D(capital, enemy, { mountType: 'main', category: 'rail' }, muzzle(0, 0), 2000, { x: 900, y: 200 }, 0, 1500), null);
  assert.equal(S.planShot3D(capital, { ...enemy, z: 0 }, pd, muzzle(0, 0), 2000, { x: 900, y: 200 }, 0, 1500), null);
  // płasko: brak strzałów 3D
  S.FIGHTER_AI_TUNE.flat = true;
  assert.equal(S.planShot3D(fighter, ship, gun, muzzle(0, 0), 3000, { x: 1000, y: 0 }, 0, 1200), null);
});

// ---------------------------------------------------------------- bez alokacji

test('bez alokacji: pomocniki broni 3D (pas, kula, wyprzedzenie, profil torpedy) i krok bomby 3D', async () => {
  // Pomocniki pętli pocisków (moduł czysty; kandydat 3D z index.html składa tylko je i sweep kadłuba — wycięty do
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
