// Efekty rakiet pod kamerą pochyloną (audyt 2026-12-03, docs/AUDYT-efekty-kamera-pochylona-2026-12-03.md § 2.4, 3, 4):
// z warstwy → z obrazu per duszek w pulach rakiet (tiltLayerShift — uniform `fxTiltK`; mapa gęstości dymu płaska),
// wpis roboczy `s.zi` zerowany po zapisie (kontrakt dla wybuchów i reaktora — domyślnie płaszczyzna gry), części jednego
// zdarzenia na jednej wysokości obrazu (rakieta: lot + podniesienie startu z wyrzutni; wybuch na poszyciu: pokład
// w punkcie styku), `imageZNear` dla obrony punktowej, iskry tarcia w połowie burty. Z góry (ModelHeight nieaktywny,
// tk = 0) bez podniesienia i bez skrótu LIFT_K tylko przy pochyleniu.
// node --test tests/rakietyKameraPochylona.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { FxFrame } from '../src/3d/fx/fxFrame.js';
import { RocketFx } from '../src/3d/rockets/rocketFx.js';
import { LIFT_K, LIFT_H, LAUNCH_LIFT_TAU, ROCKET_BODY_LENGTH } from '../src/3d/rockets/effects.js';
import { SparkSystem3D, grindImageZ } from '../src/3d/sparkSystem3D.js';
import { ModelHeight } from '../src/3d/modelHeight.js';
import { setTiltLayerShift } from '../src/3d/tsl/billboard3D.js';
import { MASTER_WEAPONS } from '../src/data/weapons.js';

const near = (a, b, eps, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≠ ${b} (±${eps})`);

// --- atrapy jak w tests/rocketFx.test.mjs: renderer z licznikami, Core3D (scena, klatka efektów) ---
const gpu = {
  info: { frame: 1, compute: { frameCalls: 0 } },
  compute() {}, getRenderTarget() { return null; }, setRenderTarget() {}, getClearColor(c) { return c; },
  getClearAlpha() { return 0; }, setClearColor() {}, clear() {}, render() {}
};
const cam = { x: 0, y: 0, zoom: 1 };
const fx = new FxFrame();
const core = {
  scene: new THREE.Scene(), fx, activeCam1: cam,
  addFxStep(step) { return fx.addStep(step); }, removeFxStep(step) { fx.removeStep(step); },
  fxDistortion() { return fx.distortionSources(); }, prewarmPass() {}
};
fx.attach(gpu, core);
const rfx = new RocketFx(core);
const director = rfx.director;

function fakeRocket(index, weaponId = 'missile_rack', x = 0, y = 0, heading = 0, speed = 3000) {
  const def = MASTER_WEAPONS[weaponId];
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return {
    index, active: true, state: 'POWERED', weaponDef: def, bodyScale: Number(def.bodyScale) || 1,
    position: new THREE.Vector3(x, 0, y), velocity: new THREE.Vector3(c * speed, 0, s * speed),
    frameVel: new THREE.Vector3(0, 0, 0), visualDir: new THREE.Vector3(c, 0, s),
    quaternion: new THREE.Quaternion(), maxThrust: 1, currentThrust: 1, guidancePhase: 'intercept',
    timeSinceLaunch: 1, target: null, shooter: null
  };
}

function resetAll() {
  rfx.clear();
  director.hasView = false;
  director.zoom = 1;
  director.tilted = false;
  rfx.attachRockets(null);
}

/** Obraz z wysokością (kamera pochylona) na czas `fn`: pokład `top`, wylot wyrzutni `muzzle`. */
function withHeight({ top = 30, muzzle = 90, active = true } = {}, fn) {
  const saved = { active: ModelHeight.active, topFn: ModelHeight.topFn, muzzleFn: ModelHeight.muzzleFn };
  ModelHeight.active = active;
  ModelHeight.topFn = () => top;
  ModelHeight.muzzleFn = () => muzzle;
  try { return fn(); } finally { Object.assign(ModelHeight, saved); }
}

// Zlecenia dymu z kolejki CPU: [x, y, z warstwy, z obrazu].
function recordPuffs(fn) {
  const sm = rfx.smoke;
  const n0 = sm.spawnCount;
  fn();
  const out = [];
  for (let i = n0; i < sm.spawnCount; i++) out.push([sm._qx[i], sm._qy[i], sm._qdata[i * 14], sm._qdata[i * 14 + 13]]);
  return out;
}

// --- WGSL ------------------------------------------------------------------------------------

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const wgsl = new THREE.WebGPURenderer({ canvas });
wgsl.hasFeature = () => false;
wgsl.lighting = gpu.lighting;
function buildMesh(mesh) {
  const b = wgsl.backend.createNodeBuilder(mesh, wgsl);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.OrthographicCamera();
  b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}
function buildCompute(node) {
  const b = wgsl.backend.createNodeBuilder(node, wgsl);
  b.build();
  return b.computeShader;
}

test('WGSL: pule rakiet przesuwają wierzchołek o z warstwy − z obrazu (fxTiltK), kształt do kamery (fxBill3D); mapa gęstości płaska', () => {
  if (!SparkSystem3D.isInitialized) SparkSystem3D.init(core.scene);
  const meshes = [...rfx.meshes, SparkSystem3D.pool.mesh];
  for (const m of meshes) {
    const { vertex } = buildMesh(m);
    assert.match(vertex, /fxTiltK/, `${m.name}: tiltLayerShift`);
    assert.ok(Object.keys(m.geometry.attributes).length <= 8, `${m.name}: bufory wierzchołków`);
    // kadłubek to bryła 3D — bez billboardu; reszta płaskich kwadów twarzą do kamery przy pochyleniu
    if (m !== rfx.bodies.mesh) assert.match(vertex, /fxBill3D/, `${m.name}: kształt w kamerach 3D i pochylonej`);
  }
  // Mapa gęstości (samocień z góry) czyta pozycję NIEPRZESUNIĘTĄ — bez tk i billboardu.
  const dens = buildMesh(rfx.smoke.densityMesh).vertex;
  assert.doesNotMatch(dens, /fxTiltK|fxBill3D/, 'mapa gęstości dymu płaska');
  // Kernele dymu budują się (z obrazu w sV.z — bez całkowania w pionie).
  for (const node of [rfx.smoke.emitNode, rfx.smoke.stepNode, rfx.smoke.lightNode]) assert.ok(buildCompute(node).length > 200);
  // Kula ognia i kłąb dymu: oświetlenie w osiach kwadu (kierunek słońca / normalna przez osie kamery).
  assert.match(buildMesh(rfx.fireballs.mesh).fragment, /fxCamRight/, 'kula ognia: słońce w osiach kwadu');
  assert.match(buildMesh(rfx.smoke.mesh).fragment, /fxCamRight/, 'dym: normalna do świata');
});

// --- kontrakt wpisów roboczych: zi zapisane i zerowane po zapisie -------------------------------

test('kontrakt `zi`: push / pushStreak / add zapisują z obrazu, wpis zerowany po zapisie (domyślnie płaszczyzna gry)', () => {
  resetAll();
  // Duszki blasku: C.w
  const glow = rfx.glow;
  glow.begin();
  Object.assign(glow.s, { x: 1, y: 2, z: 90, size: 10, r: 1, g: 1, b: 1, zi: 55 });
  glow.push();
  assert.equal(glow.s.zi, 0, 'glow.push zeruje zi');
  assert.equal(glow.c.array[3], 55);
  Object.assign(glow.s, { size: 10, dx: 1, dy: 0, stretch: 3, zi: 12 });
  glow.pushStreak();
  assert.equal(glow.s.zi, 0, 'glow.pushStreak zeruje zi');
  assert.equal(glow.c.array[7], 12);
  glow.s.size = 10;
  glow.push();
  assert.equal(glow.c.array[11], 0, 'bez podania — płaszczyzna gry');
  glow.add(0, 0, 90, 5, 1, 1, 1, 0, 1, 0, 1, 33);
  assert.equal(glow.c.array[15], 33, 'add(…, zi)');
  // Dym: Q[13] → sV.z
  const sm = rfx.smoke;
  const n0 = sm.spawnCount;
  Object.assign(sm.s, { x: 5, y: 6, z: 14, life: 1, size0: 1, growth: 1, opacity: 0.2, pal: 0, zi: 70 });
  sm.push();
  assert.equal(sm.s.zi, 0, 'smoke.push zeruje zi');
  assert.equal(sm._qdata[n0 * 14 + 13], 70);
  sm.spawn(0, 0, 14, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0.2, 0, null, 21);
  assert.equal(sm._qdata[(n0 + 1) * 14 + 13], 21, 'spawn(…, zi)');
  sm.push();
  assert.equal(sm._qdata[(n0 + 2) * 14 + 13], 0);
  // wysyłka: z obrazu w B.z zlecenia (sV.z cząstki)
  sm._prepareEmit();
  assert.equal(sm._q[n0 * 16 + 6], 70, 'zlecenie: B.z = z obrazu');
  sm.spawnCount = 0;
  // Płomienie, kadłubki
  const pl = rfx.plumes;
  pl.begin();
  Object.assign(pl.s, { len: 10, width: 2, zi: 40 });
  pl.push([1, 1, 1], [1, 1, 1], [1, 1, 1]);
  assert.equal(pl.s.zi, 0);
  assert.equal(pl.p2.array[3], 40);
  const bd = rfx.bodies;
  bd.begin();
  Object.assign(bd.s, { length: 16, zi: 41 });
  bd.push([1, 1, 1], [1, 1, 1]);
  assert.equal(bd.s.zi, 0);
  assert.equal(bd.b4.array[0], 41);
  bd.add(0, 0, 44, 0, 16, [1, 1, 1], [1, 1, 1], 0, 0, 17);
  assert.equal(bd.b4.array[1], 17);
  // Kule ognia: fb2.w
  rfx.fireballs.clear();
  rfx.fireballs.add(0, 0, 0, 36, 100, 1, 1, 1, 0, 0, 1, 0, 26);
  rfx.fireballs.add(0, 0, 0, 30, 100, 1);
  rfx.fireballs.update(0.01, 0, 0);
  assert.equal(rfx.fireballs.f2.array[3], 26);
  assert.equal(rfx.fireballs.f2.array[7], 0, 'kula bez podania — płaszczyzna gry');
  rfx.fireballs.clear();
  // Iskry: sk2.w
  if (!SparkSystem3D.isInitialized) SparkSystem3D.init(core.scene);
  const pool = SparkSystem3D.pool;
  const S = SparkSystem3D.stage();
  const h0 = pool.head;
  Object.assign(S, { life: 1, size: 0.5, drag: 1, zi: 18 });
  SparkSystem3D.pushStaged();
  assert.equal(S.zi, 0, 'iskry: wpis zerowany');
  assert.equal(pool.a2.array[h0 * 4 + 3], 18);
  SparkSystem3D.emit(0, 0, 10, 0, 0.3, 0.5, 1, null, 9);
  assert.equal(pool.a2.array[pool.head === 0 ? (pool.capacity - 1) * 4 + 3 : (pool.head - 1) * 4 + 3], 9, 'emit(…, zi)');
  // Łuki: ar4, wpis s.zi zerowany po łuku
  const arcs = rfx.arcs;
  const a0 = arcs.head;
  arcs.s.zi = 64;
  arcs.bolt(0, 0, 0, 100, 0, { next: () => 0.5, uint32: () => 1 }, 0.1, 0);
  assert.equal(arcs.s.zi, 0, 'bolt zeruje zi');
  assert.equal(arcs.a4.array[a0], 64);
  arcs.line(0, 0, 0, 100, 0, 0.2, 1, 3, [1, 1, 1], [1, 1, 1], 95);
  assert.equal(arcs.a4.array[(arcs.head + arcs.capacity - 1) % arcs.capacity], 0, 'linia bez podania — 0');
  arcs.clear();
});

// --- reżyser: części jednego zdarzenia na jednej wysokości obrazu ------------------------------

test('start z wyrzutni: podniesienie = wylot wyrzutni strzelca, gaśnie e^(−t/τ); kadłubek, płomień, dym i para na wysokości obrazu', () => {
  resetAll();
  withHeight({ muzzle: 90 }, () => {
    const r = fakeRocket(31, 'missile_rack', 400, 200, 0, 0);
    r.shooter = { x: 400, y: 200 };
    r.state = 'EJECTED';
    const launch = recordPuffs(() => director.onLaunch(r));
    assert.equal(director.lift0[31], 90, 'wylot wyrzutni');
    near(director.lz[31], 90, 1e-9, 'tuż po starcie pełne podniesienie');
    assert.ok(launch.length > 4 && launch.every((p) => p[3] === 90), 'para wyrzutu na pokładzie wyrzutni');
    // błysk wyrzutu: fd[23]
    assert.equal(director.fd[(director.fN - 1) * 24 + 23], 90);
    // lot: po 0,4 s podniesienie e^−1
    director.update(LAUNCH_LIFT_TAU);
    r.state = 'POWERED';
    r.position.y = 20;
    r.velocity.set(3000, 0, 0);
    r.position.x += 50;
    const trail = recordPuffs(() => director.onFly(r, 1 / 60));
    near(director.lz[31], 90 * Math.exp(-1), 1e-9, 'gaśnie z τ');
    const nozzleZ = 20 + director.lz[31];
    assert.ok(trail.length > 0);
    for (const p of trail) assert.ok(p[3] <= 90 + 1e-6 && p[3] >= nozzleZ - 1e-6, `smuga między obrazem dyszy w starej i nowej pozie: ${p[3]}`);
    // kadłubek i płomień tej klatki: z obrazu = wysokość + podniesienie (dysza w poziomie na tej samej)
    rfx.bodies.begin(); rfx.plumes.begin();
    director.addMissiles([r], 0, 0);
    near(rfx.bodies.b4.array[0], 20 + director.lz[31], 1e-4, 'kadłubek');
    near(rfx.plumes.p2.array[3], 20 + director.lz[31], 1e-4, 'płomień');
    // imageZNear: obraz rakiety w promieniu, 0 poza nim
    rfx.attachRockets([r]);
    near(rfx.imageZNear(r.position.x + 3, r.position.z, 10), 20 + director.lz[31], 1e-9, 'imageZNear');
    assert.equal(rfx.imageZNear(r.position.x + 300, r.position.z, 10), 0, 'poza promieniem — 0');
    rfx.attachRockets(null);
  });
  // z góry (ModelHeight nieaktywny): bez podniesienia
  withHeight({ active: false }, () => {
    const r = fakeRocket(32, 'missile_rack', 0, 0, 0, 0);
    r.shooter = { x: 0, y: 0 };
    director.onLaunch(r);
    assert.equal(director.lift0[32], 0);
    assert.equal(director.lz[32], 0);
  });
});

test('imageZNear: najbliższa żywa rakieta (wysokość lotu + podniesienie), martwe pominięte, bez alokacji', () => {
  resetAll();
  const a = fakeRocket(41, 'missile_rack', 100, 0);
  const b = fakeRocket(42, 'missile_rack', 104, 0);
  const c = fakeRocket(43, 'missile_rack', 101, 0);
  a.position.y = 50; b.position.y = 80; c.position.y = 120;
  c.active = false;
  for (const r of [a, b, c]) { director.lift0[r.index] = 0; director.lz[r.index] = 0; }
  director.lz[42] = 7;
  const list = [a, b, c, null];
  rfx.attachRockets(list);
  assert.equal(rfx.imageZNear(102.5, 0, 20), 87, 'najbliższa żywa (b: 80 + 7), martwa c pominięta');
  assert.equal(rfx.imageZNear(100, 0, 20), 50);
  assert.equal(rfx.imageZNear(100, 0, -1), 0, 'ujemny promień — 0');
  rfx.attachRockets(null);
  assert.equal(rfx.imageZNear(100, 0, 20), 0, 'bez listy — 0');
});

test('wybuch na poszyciu: błysk, kula ognia, iskry, odłamki, sadza i przypalenie na pokładzie w punkcie styku; w próżni — 0', () => {
  resetAll();
  if (!SparkSystem3D.isInitialized) SparkSystem3D.init(core.scene);
  const pool = SparkSystem3D.pool;
  withHeight({ top: 30 }, () => {
    const r = fakeRocket(51, 'missile_rack', 0, 0);
    director.onLaunch(r);
    director.clear();   // bez błysku wyrzutu (płaszczyzna — strzelec bez modelu) w liście duszków niżej
    const hull = { x: 10, y: 0, vx: 0, vy: 0, angle: 0 };
    const f0 = director.fN;
    const h0 = pool.head;
    const puffs = recordPuffs(() => director._standard(r, director.kind[51], 0, 0, hull, hull, -1, 0));
    assert.equal(director.fd[f0 * 24 + 23], 30, 'błysk');
    assert.equal(rfx.fireballs.f[8], 30, 'kula ognia');
    assert.ok(pool.head !== h0 && pool.a2.array[h0 * 4 + 3] === 30, 'iskry');
    assert.ok(director.gN > 0 && director.gd[9] === 30, 'odłamki');
    assert.ok(director.cN > 0 && director.cd[5] === 30, 'przypalenie');
    assert.ok(puffs.length > 0 && puffs.every((p) => p[3] === 30), 'sadza');
    // odłamki niosą z obrazu do swojego dymu i duszków
    const smoke = recordPuffs(() => { for (let k = 0; k < 6; k++) director.update(1 / 60); });
    assert.ok(smoke.length > 0 && smoke.every((p) => p[3] === 30), 'dym odłamków i przypalenia');
    rfx.glow.begin();
    director.addGlows(null, 0, 0);
    const C = rfx.glow.c.array;
    let n = 0;
    for (let i = 0; i < rfx.glow.count; i++) { assert.equal(C[i * 4 + 3], 30, `duszek ${i}`); n++; }
    assert.ok(n > 2, 'błysk, odłamki, przypalenie');
    // w próżni (bez kadłuba) — płaszczyzna gry
    resetAll();
    const g0 = director.fN;
    director._standard(r, director.kind[51], 500, 0, null, null, -1, 0);
    assert.equal(director.fd[g0 * 24 + 23], 0);
    assert.equal(rfx.fireballs.f[8], 0);
  });
  resetAll();
});

test('LIFT_K (skrót perspektywy z góry) tylko bez pochylenia; rocketFx bierze pochylenie z tiltLayerK', () => {
  resetAll();
  const r = fakeRocket(61, 'missile_rack', 0, 0);
  director.onLaunch(r);
  r.position.y = LIFT_H;
  const L = ROCKET_BODY_LENGTH * r.bodyScale;
  rfx.bodies.begin();
  director.addMissiles([r], 0, 0);
  near(rfx.bodies.b0.array[3], L * (1 + LIFT_K), 1e-4, 'z góry — skrót');
  director.tilted = true;
  rfx.bodies.begin();
  director.addMissiles([r], 0, 0);
  near(rfx.bodies.b0.array[3], L, 1e-4, 'pochylona — prawdziwa długość');
  // krok efektów ustawia `tilted` z uniformu tk (Core3D.syncCamera)
  const ctx = fx.ctx;
  ctx.renderer = gpu;
  setTiltLayerShift(-0.5, -0.6);
  try { rfx._update(ctx); assert.equal(director.tilted, true); } finally { setTiltLayerShift(0, 0); }
  rfx._update(ctx);
  assert.equal(director.tilted, false);
  resetAll();
});

test('iskry tarcia kadłubów: połowa burty w punkcie styku (niższy z dwóch), bez encji i z góry 0', () => {
  withHeight({ top: 40 }, () => {
    const A = {}; const B = {};
    assert.equal(grindImageZ(A, null, 0, 0), 20);
    assert.equal(grindImageZ(null, null, 0, 0), 0);
    const saved = ModelHeight.topFn;
    ModelHeight.topFn = (e) => (e === A ? 60 : 16);
    assert.equal(grindImageZ(A, B, 0, 0), 8, 'wspólny pas burt — niższy kadłub');
    ModelHeight.topFn = saved;
    if (!SparkSystem3D.isInitialized) SparkSystem3D.init(core.scene);
    const pool = SparkSystem3D.pool;
    const h0 = pool.head;
    SparkSystem3D.grindingBurst(0, 0, 1, 0, 0, 1, 50, 50, 0, 0, 3, 1, A);
    assert.equal(pool.a2.array[h0 * 4 + 3], 20, 'snop z encją');
    const h1 = pool.head;
    SparkSystem3D.grindingBurst(0, 0, 1, 0, 0, 1, 50, 50, 0, 0, 3, 1);
    assert.equal(pool.a2.array[h1 * 4 + 3], 0, 'bez encji — płaszczyzna gry');
  });
  withHeight({ top: 40, active: false }, () => assert.equal(grindImageZ({}, null, 0, 0), 0, 'z góry 0'));
});
