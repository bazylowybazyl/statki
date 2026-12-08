// Przebudowa uzbrojenia myśliwców (2026-12-03, prośba użytkownika: „myśliwce korzystają z ciws tego samego co statki;
// powinny mieć własne bronie i rakiety”; „strzelanie — są poziome linie”). Rakiety maszyn (Żądło, Grom) — pociski
// `bullets` z rozgrywką 3D: naprowadzanie w 3D (steerMissile3D), prawdziwa pętla pocisków gry (maszyna — kula 3D,
// okręt — pas kadłuba), ramka obrazu (korpus w partii myśliwców w miejscu obrazu pocisku), blok migawki, partia rakiet;
// pocisk działka i płomień rakiety w płaszczyźnie kadru (PSTYLE.DART / MISSILE) z progiem szerokości z odległości od oka
// w kamerze perspektywy. Bez alokacji tam, gdzie pętla jest gorąca.
// node --test tests/fighterArmament.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { steerMissile3D, missileShipAimZ, WEAPONS3D_TUNE } from '../src/game/weapons3D.js';
import { stepProjectileKinematics } from '../src/game/projectileTrajectory.js';
import { fillFighterMissileFrame, FIGHTER_MISSILE_RADIUS } from '../src/game/fighterRenderFrame.js';
import { createFighterFrame, packFighterBlock, applyFighterBlock, fighterBlockSize, FIGHTER_BLOCK } from '../src/render/blocks/fighterBlock.js';
import { createFighters3D } from '../src/3d/fighters/fighters3D.js';
import { MISSILE_GEOMETRY_INDEX, FIGHTER_GEOMETRY_KINDS } from '../src/3d/fighters/fighters.tsl.js';
import { ProjectileSystem, PSTYLE } from '../src/3d/weapons/projectiles.js';
import { BeamSystem } from '../src/3d/weapons/beams.js';
import { FxPoolOrigin } from '../src/3d/fx/gpuPoolOrigin.js';
import { GpuFx } from '../src/3d/weapons/gpuFx.js';
import { LightGrid } from '../src/3d/fx/lightGrid.js';
import { createTile2DTexture } from '../src/3d/fx/noise.js';
import { billboard3DView, billboard3DUniforms, setBillboard3DView } from '../src/3d/tsl/billboard3D.js';
import { readIndexHtml } from './helpers/indexSource.mjs';
import { untilSteady, allocatedBytes } from './helpers/alokacje.mjs';

const { createBulletLoop, makeFighter, makeHull, plate, releaseAll, shot } = await import('./helpers/bulletLoopHarness.mjs');
const html = readIndexHtml();
const DEG = Math.PI / 180;

function missile({ x = 0, y = 0, z = 300, vx = 3000, vy = 0, vz = 0, ivx = 0, ivy = 0, ivz = 0, turnRate = 1200, life = 2 } = {}) {
  return { x, y, z, pz: z, px: x, py: y, vx, vy, vz, ivx, ivy, ivz, turnRate: turnRate * DEG, homingDelay: 0, life, age: 0 };
}

test('steerMissile3D: obrót najwyżej turnRate · dt, szybkość względem strzelca bez zmian, zbiega do kierunku celu', () => {
  const dt = 1 / 60;
  const tr = 600 * DEG;
  const aim = new Float64Array(4);
  const b = missile({ vx: 3000 });
  aim[0] = 0; aim[1] = 2000; aim[2] = 300; aim[3] = tr;   // cel 90° w bok, na tej samej wysokości
  steerMissile3D(b, aim, dt);
  assert.ok(Math.abs(Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) - 3000) < 1e-6, 'szybkość bez zmian');
  assert.ok(Math.abs(Math.atan2(b.vy, b.vx) - tr * dt) < 1e-9, 'obrót = turnRate · dt');
  // z prędkością odziedziczoną: szybkość WŁASNA (v − iv) bez zmian, iv zostaje
  const e = missile({ vx: 3400, ivx: 400 });
  steerMissile3D(e, aim, dt);
  const ox = e.vx - 400, oy = e.vy, oz = e.vz;
  assert.ok(Math.abs(Math.sqrt(ox * ox + oy * oy + oz * oz) - 3000) < 1e-6, 'szybkość własna bez zmian');
  assert.ok(Math.abs(Math.atan2(oy, ox) - tr * dt) < 1e-9, 'obrót własnej prędkości o turnRate · dt');
  // w pionie: cel pod rakietą — nos schodzi w dół (vz < 0), też ograniczony
  const c = missile({ z: 300 });
  aim[0] = 3000; aim[1] = 0; aim[2] = -300;
  steerMissile3D(c, aim, dt);
  assert.ok(c.vz < 0 && Math.abs(Math.asin(-c.vz / 3000) - tr * dt) < 1e-9, 'zejście w pionie o turnRate · dt');
  // mały kąt — dokładnie na cel
  const d = missile({ z: 0 });
  aim[0] = 1000; aim[1] = 5; aim[2] = 0;
  steerMissile3D(d, aim, dt);
  assert.ok(Math.abs(Math.atan2(d.vy, d.vx) - Math.atan2(5, 1000)) < 1e-12);
});

test('missileShipAimZ: w pasie — bez zmian, nad / pod — przycięta do pasu zwężonego o aimInset', () => {
  const inset = WEAPONS3D_TUNE.aimInset;
  assert.equal(missileShipAimZ(10, -70, 70), 10);
  assert.ok(Math.abs(missileShipAimZ(300, -70, 70) - (70 - 140 * inset)) < 1e-12);
  assert.ok(Math.abs(missileShipAimZ(-400, -70, 70) - (-70 + 140 * inset)) < 1e-12);
});

test('rakieta maszyny w PRAWDZIWEJ pętli pocisków: trafia maszynę na innej wysokości (kula 3D), przy 60 i 120 Hz', () => {
  for (const hz of [60, 120]) {
    const loop = createBulletLoop(html);
    const g = loop.game;
    const target = makeFighter(1500, 400, -150, { __name: 'cel', vx: -200, vy: 300, vz: 60 });
    g.npcs = [target];
    const b = shot({ x: 0, y: 0, vx: 3000, vy: 0, z: 300, vz: 0, z3: true, type: 'rocket', damage: 280, r: 8, owner: 'player', life: 2 });
    b.target = target; b.turnRate = MASTER_WEAPONS.fighter_missile.turnRate * DEG; b.homingDelay = 0;
    g.bullets.push(b);
    let hit = false;
    for (let k = 0; k < hz * 2 && !hit; k++) {
      target.x += target.vx / hz; target.y += target.vy / hz; target.z += target.vz / hz;
      g.SimClock.sim = (g.SimClock.sim || 0) + 1 / hz;
      loop.step(1 / hz);
      hit = loop.events.some((e) => e.type === 'dmg' && e.entity === 'cel');
    }
    assert.ok(hit, `${hz} Hz: rakieta trafiła maszynę (z ${target.z.toFixed(0)}, rakieta z ${b.z.toFixed(0)})`);
  }
});

test('rakieta maszyny na okręt: z wysokości 300 schodzi w pas kadłuba i trafia (bez celu — leci prosto nad pasem)', () => {
  const loop = createBulletLoop(html);
  const g = loop.game;
  const hull = makeHull(plate(240, 120), 2200, 0, { __name: 'kadlub' });
  g.npcs = [hull];
  const b = shot({ x: 0, y: 0, vx: 3200, vy: 0, z: 300, z3: true, type: 'rocket', damage: 700, r: 9, owner: 'player', life: 1.2, serial: 2 });
  b.target = hull; b.turnRate = MASTER_WEAPONS.fighter_rocket.turnRate * DEG;
  g.bullets.push(b);
  const free = shot({ x: 0, y: 40, vx: 3200, vy: 0, z: 300, z3: true, type: 'rocket', damage: 700, r: 9, owner: 'player', life: 1.2, serial: 3 });
  g.bullets.push(free);
  try {
    for (let k = 0; k < 70; k++) { g.SimClock.sim = (g.SimClock.sim || 0) + 1 / 60; loop.step(1 / 60); }
    const dmg = loop.events.filter((e) => e.type === 'dmg' && e.entity === 'kadlub');
    assert.equal(dmg.length, 1, `jedno trafienie (kierowana), niekierowana mija pas górą: ${JSON.stringify(loop.events.map((e) => e.type))}`);
    assert.ok(Math.abs(free.z - 300) < 1e-9, 'niekierowana bez zmiany wysokości');
  } finally { releaseAll([hull]); }
});

test('naprowadzanie 3D bez alokacji', async () => {
  const b = missile();
  const aim = new Float64Array(4);
  aim[0] = 2000; aim[2] = -100; aim[3] = 20;
  let i = 0;
  const step = () => {
    aim[1] = ((i++ & 63) - 32) * 30.5;
    steerMissile3D(b, aim, 1 / 60);
    stepProjectileKinematics(b, 1 / 60);
    if (b.x > 1800) { b.x = 0; b.y = 0; b.z = 300; b.vx = 3000; b.vy = 0; b.vz = 0; }
  };
  for (let k = 0; k < 5000; k++) step();
  const bytes = await untilSteady(() => allocatedBytes(step, 4000), (x) => x < 4096, { warm: () => { for (let k = 0; k < 500; k++) step(); } });
  assert.ok(bytes < 4096, `alokacje ${bytes} B na 4000 kroków (pakowanie liczb byłoby ≥ 16 B na krok)`);
});

test('ramka rakiet: tylko pociski z3 typu rocket, położenie wzorem WeaponFx (zegar renderu), kurs i pochylenie z ruchu względnego', () => {
  const frame = createFighterFrame(8, 4, 4);
  const CR = 1;
  const bullets = [
    { x: 1000, y: 500, z: 200, vx: 3000, vy: 0, vz: -300, ivx: 1000, ivy: 0, ivz: 0, life: 1, type: 'rocket', z3: true, clock: CR, bornSim: 9.9, owner: 'player', vfxKey: 'fighter_rocket' },
    { x: 0, y: 0, z: 0, vx: 2000, vy: 0, vz: 0, life: 1, type: 'ciws', z3: true },                  // działko — nie
    { x: 0, y: 0, z: 0, vx: 2000, vy: 0, vz: 0, life: 1, type: 'rocket', z3: false },               // rakieta okrętu kanwy — nie
    { x: -50, y: 80, z: -40, vx: 0, vy: 2500, vz: 0, life: 1, type: 'rocket', z3: true, clock: 0, owner: 'npc', vfxKey: 'fighter_missile' },
    { x: 9e9, y: 0, z: 0, vx: 1, vy: 0, vz: 0, life: 1, type: 'rocket', z3: true, clock: 0, owner: 'npc' }   // we mgle
  ];
  const env = { renderLag: 0.01, simNow: 10, clockRender: CR, visible: (x) => x < 1e9 };
  assert.equal(fillFighterMissileFrame(bullets, frame, env), 2);
  // zegar renderu: cofnięta o iv · lag + (v − iv) · rel, rel = min(lag, sim − born) = 0,01
  assert.ok(Math.abs(frame.mx[0] - (1000 - 1000 * 0.01 - 2000 * 0.01)) < 1e-9);
  assert.ok(Math.abs(frame.mz[0] - (200 + 300 * 0.01)) < 1e-5);
  assert.ok(Math.abs(frame.mYaw[0]) < 1e-6 && Math.abs(frame.mPitch[0] - Math.atan2(-300, 2000)) < 1e-6);
  assert.ok(Math.abs(frame.mRadius[0] - FIGHTER_MISSILE_RADIUS.fighter_rocket) < 1e-5);
  assert.equal(frame.mSide[0], 1);
  // zegar kroku: bez cofnięcia
  assert.equal(frame.mx[1], -50);
  assert.ok(Math.abs(frame.mYaw[1] - Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(frame.mRadius[1] - FIGHTER_MISSILE_RADIUS.default) < 1e-5);
  assert.equal(frame.mSide[1], 0);
  // blok migawki: rakiety za bombami, ten sam wynik po drugiej stronie
  frame.count = 1; frame.x[0] = 5; frame.kind[0] = 0;
  frame.bombCount = 1; frame.bx[0] = 7; frame.bz[0] = 3;
  const blk = { f64: new Float64Array(fighterBlockSize()) };
  packFighterBlock(blk.f64, frame);
  assert.equal(blk.f64[3], 2);
  const out = applyFighterBlock(blk, createFighterFrame());
  assert.equal(out.count, 1); assert.equal(out.bombCount, 1); assert.equal(out.missileCount, 2);
  assert.equal(out.bx[0], 7);
  for (const k of ['mx', 'my', 'mz', 'mYaw', 'mPitch', 'mRadius', 'mSide']) {
    for (let i = 0; i < 2; i++) assert.equal(out[k][i], frame[k][i], `${k}[${i}]`);
  }
  assert.ok(FIGHTER_BLOCK.MISSILE_CAP >= 128);
});

test('ramka rakiet bez alokacji', async () => {
  const frame = createFighterFrame(8, 4, 64);
  const bullets = [];
  for (let i = 0; i < 300; i++) {
    bullets.push({ x: i * 10, y: 0, z: 100, vx: 3000, vy: i, vz: -20, ivx: 10, ivy: 0, ivz: 0, life: 1, type: i % 3 ? 'rocket' : 'ciws',
      z3: true, clock: 1, bornSim: 5, owner: 'npc', vfxKey: 'fighter_missile', r: 8 });
  }
  const env = { renderLag: 0.004, simNow: 5.01, clockRender: 1, visible: () => true };
  const run = () => fillFighterMissileFrame(bullets, frame, env);
  for (let k = 0; k < 2000; k++) run();
  const bytes = await untilSteady(() => allocatedBytes(run, 2000), (b) => b < 2048, { warm: () => { for (let k = 0; k < 300; k++) run(); } });
  assert.ok(bytes < 2048, `alokacje ${bytes} B na 2000 ramek`);
});

function fakeCore() {
  return { scene: new THREE.Scene(), activeCam1: { x: 0, y: 0, zoom: 0.3 }, viewZoom: () => 0.3, isFreePerspectiveCamera: () => false };
}

test('obraz: partia rakiet maszyn (bryła rodzaju `missile`, ten sam materiał), nos wzdłuż kursu i pochylenia', () => {
  assert.equal(FIGHTER_GEOMETRY_KINDS[MISSILE_GEOMETRY_INDEX], 'missile');
  const mod = createFighters3D(fakeCore());
  mod.warm = true;
  const frame = createFighterFrame(4, 4, 4);
  frame.missileCount = 1;
  frame.mx[0] = 100; frame.my[0] = 50; frame.mz[0] = 220; frame.mYaw[0] = 0.5; frame.mPitch[0] = -0.3; frame.mRadius[0] = 4.5; frame.mSide[0] = 1;
  mod.update(frame, { x: 0, y: 0, zoom: 0.3 }, null);
  assert.equal(mod.stats.missiles, 1);
  const meshes = mod.meshes();
  assert.equal(meshes.length, 8);
  assert.ok(meshes[7].visible && meshes.slice(0, 7).every((m) => !m.visible), 'rysuje tylko partia rakiet');
  assert.equal(meshes[7].material, meshes[0].material, 'wspólny materiał (jeden pipeline)');
  const d = mod.missileBatch().data;
  // nos: kurs sceny = −kurs gry, pochylenie −0,3 (w dół)
  assert.ok(Math.abs(d[4] - Math.cos(-0.5) * Math.cos(-0.3)) < 1e-6 && Math.abs(d[6] - Math.sin(-0.3)) < 1e-6);
  assert.equal(d[2], 220);
  assert.equal(d[7], 1, 'dysza świeci (ciąg 1)');
});

// --- obraz pocisków: style w płaszczyźnie kadru i progi w kamerze perspektywy -------------------------------------------
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function vertexWgsl(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = mesh.material;
  b.build();
  return b.vertexShader;
}

test('WGSL: pociski — oś DART / MISSILE rzutowana na kadr (maska stylu ≥ 8) i próg px z głębokości; wiązki — próg z głębokości końców', () => {
  const noise = createTile2DTexture(64);
  const origin = new FxPoolOrigin({ name: 'tstArm' });
  const pv = vertexWgsl(new ProjectileSystem({ noise, origin }).build(new THREE.Scene()).mesh);
  assert.match(pv, /fxPersp/, 'pociski: przełącznik kamery perspektywy');
  assert.match(pv, /fxFocalPx/, 'pociski: px z ogniskowej i głębokości');
  assert.match(pv, /fxCamFwd/, 'pociski: rzut osi na kadr');
  const bv = vertexWgsl(new BeamSystem({ noise, origin }).build(new THREE.Scene()).mesh);
  assert.match(bv, /fxFocalPx/);
  assert.match(bv, /fxPersp/);
  assert.equal(PSTYLE.DART, 8);
  assert.equal(PSTYLE.MISSILE, 9);
  // iskry i łuki (szerokość w px): w kamerze perspektywy z głębokości punktu — iskra trafienia odbita ku kamerze zza
  // maszyny była pasem szerokim na ~50 j. (px / zoom gry 0,18)
  const fx = new GpuFx({ origin, noise, grid: new LightGrid({ name: 'tstArmGrid' }) }).build(new THREE.Scene());
  for (const mesh of [fx.sparkMesh, fx.arcMesh]) assert.match(vertexWgsl(mesh), /fxFocalPx/, `${mesh.name}: px z głębokości`);
});

test('kamera perspektywy: stan CPU i uniformy (ogniskowa, oko); ortho — wyłączone (progi z zoomu jak dawniej)', () => {
  setBillboard3DView(true, { x: 10, y: -20, z: 300 }, 1037);
  assert.equal(billboard3DView.persp, true);
  assert.equal(billboard3DUniforms.uPersp.value, 1);
  assert.equal(billboard3DUniforms.uFocalPx.value, 1037);
  assert.deepEqual([billboard3DView.x, billboard3DView.y, billboard3DView.z], [10, -20, 300]);
  setBillboard3DView(false);
  assert.equal(billboard3DView.persp, false);
  assert.equal(billboard3DUniforms.uPersp.value, 0);
});
