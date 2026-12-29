// Wybuchy, rdzeń reaktora, mostki i odłamki pod kamerą pochyloną (audyt 2026-12-03,
// docs/AUDYT-efekty-kamera-pochylona-2026-12-03.md, etap 2): kwady twarzą do kamery spłaszczone do warstwy z, punkt warstwy
// w kadrze na wysokości zdarzenia (tiltLayerShift — uniform `fxTiltK`), promień marszu kuli plazmy wzdłuż przodu kamery,
// obraz na pokładzie modelu (ModelHeight) — odłamki kadłuba, łuki ran, obudowa rdzenia, wybuch rdzenia; rozpad stacji na
// wysokości bryły (opcja `z` fabryki wybuchów). Z góry (tk = 0, ModelHeight nieaktywny) — liczby jak dawniej.
// node --test tests/efektyWybuchowPochylenie.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
window.wrecks = window.wrecks || [];
const THREE = await import('three/webgpu');
const { ModelHeight } = await import('../src/3d/modelHeight.js');
const { setTiltLayerShift, setBillboard3DCamera } = await import('../src/3d/tsl/billboard3D.js');
const { GasFlashes } = await import('../src/3d/gas/gasEmbers.js');
const { ExplosionFx } = await import('../src/3d/explosions/explosionFx.js');
const { PlasmaFireballSystem } = await import('../src/3d/reactorBlast/plasmaFireballs.js');
const { PlasmaJetSystem } = await import('../src/3d/reactorBlast/plasmaJets.js');
const { ReactorBlastFx } = await import('../src/3d/reactorBlast/reactorBlastFx.js');
const { fxQuadGraphs } = await import('../src/3d/fxParticles3D.js');
const { fxNoise } = await import('../src/3d/fx/noise.js');
const { FxPoolOrigin } = await import('../src/3d/fx/gpuPoolOrigin.js');
const { SimClock } = await import('../src/game/simClock.js');
const { fxRandom } = await import('../src/3d/fx/fxRandom.js');
const { RenderWorld } = await import('../src/render/renderWorld.js');
const HC = await import('../src/render/hullCommands.js');
const { installHullDamageCommands, debrisHostAt } = await import('../src/3d/hullDamageCommands.js');

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.backend.device = { limits: { maxUniformBufferBindingSize: 65536 }, features: new Set() };
function build(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.OrthographicCamera();
  b.context.material = mesh.material;
  b.build();
  return b;
}
function vertexBuffers(mesh, b) {
  const set = new Set();
  for (const a of b.attributes) {
    const ga = mesh.geometry.getAttribute(a.name);
    if (ga) set.add(ga.isInterleavedBufferAttribute ? ga.data : ga);
  }
  return set.size;
}

const DEG = Math.PI / 180;
/** Kamera pochylona 40° bez obrotu kadru (Core3D.syncCamera): osie kwadów i tk. */
function tiltCamera(tilt = 40 * DEG, roll = 0) {
  const sr = Math.sin(roll), cr = Math.cos(roll), st = Math.sin(tilt), ct = Math.cos(tilt);
  setBillboard3DCamera(true, new THREE.Vector3(cr, -sr, 0), new THREE.Vector3(ct * sr, ct * cr, st), new THREE.Vector3(st * sr, st * cr, -ct));
  setTiltLayerShift(-Math.tan(tilt) * sr, -Math.tan(tilt) * cr);
}
function topCamera() {
  setBillboard3DCamera(false);
  setTiltLayerShift(0, 0);
}

/** Obraz z wysokością na czas `fn`: pokład `top(encja, x, y)`. */
function withDeck(top, fn) {
  const saved = { active: ModelHeight.active, topFn: ModelHeight.topFn };
  ModelHeight.active = true;
  ModelHeight.topFn = top;
  try { return fn(); } finally { ModelHeight.active = saved.active; ModelHeight.topFn = saved.topFn; }
}

test('WGSL: błyski gazu, kula i strumień plazmy, bank Fx3D — przesunięcie fxTiltK, osie kamery; w limitach buforów', () => {
  const scene = new THREE.Scene();
  const flashes = new GasFlashes({ scene, grid: { origin: { x: 0, y: 0, z: 0 } } });
  const fb = new PlasmaFireballSystem({ scene, noise3D: fxNoise.noise3D(), capacity: 4 });
  const jets = new PlasmaJetSystem({ scene, noise2D: fxNoise.tile2D(), capacity: 4 });
  for (const [label, mesh] of [['GasFlashes', flashes.mesh], ['ReactorPlasmaFireball', fb.mesh], ['ReactorPlasmaJet', jets.mesh]]) {
    const b = build(mesh);
    assert.match(b.vertexShader, /fxTiltK/, `${label}: z warstwy → z obrazu (tiltLayerShift)`);
    assert.match(b.vertexShader, /fxCamFwd/, `${label}: kwad spłaszczony wzdłuż przodu kamery`);
    assert.ok(vertexBuffers(mesh, b) <= 8, `${label}: ≤ 8 buforów wierzchołków`);
  }
  // kula plazmy: promień marszu z osi kamery (fragment), nie stałe −Z
  assert.match(build(fb.mesh).fragmentShader, /fxCamFwd/, 'marsz kuli wzdłuż przodu kamery');
  // bank Fx3D (wyrzut atmosfery mostka, wyrwy bazy): bilboard i krzyż — pion widoku × 1 / cos, jęzor — do kamery ścięcia
  const G = fxQuadGraphs();
  for (const k of ['bb', 'cross', 'plume']) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    for (const [n, s] of [['iPos', 3], ['iDir', 3], ['iData', 3], ['iCol', 3]]) geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(s), s));
    const m = new THREE.NodeMaterial();
    m.vertexNode = G[k];
    m.fragmentNode = G.fragment;
    const v = build(new THREE.Mesh(geo, m)).vertexShader;
    assert.match(v, /fxTiltK/, `bank ${k}: pochylenie z tk`);
  }
});

test('GasFlashes: osie z góry z kamery, przy pochyleniu z billboard3D; dz = warstwa − z obrazu', () => {
  const flashes = new GasFlashes({ scene: new THREE.Scene(), grid: { origin: { x: 0, y: 0, z: 0 } } });
  const cam = new THREE.OrthographicCamera();
  cam.rotation.z = 0.3;   // obrót kadru (hipercruise) z góry — dawne osie kamery
  cam.updateMatrixWorld();
  topCamera();
  flashes.add(10, 20, 60, 100, 1, 0.5, 0, 0, 0);
  flashes.add(30, 40, 60, 100);   // bez z obrazu — warstwa to miejsce (dz 0)
  flashes.update(1 / 60, cam);
  assert.ok(Math.abs(flashes.U.right.value.x - Math.cos(0.3)) < 1e-6, 'z góry: prawo kamery z macierzy');
  assert.deepEqual(Array.from(flashes.aC.array.subarray(0, 2)), [60, 0]);
  tiltCamera();
  flashes.update(1 / 60, cam);
  assert.ok(Math.abs(flashes.U.right.value.x - 1) < 1e-9 && Math.abs(flashes.U.up.value.z - Math.sin(40 * DEG)) < 1e-9, 'pochylona: osie kwadów efektów');
  topCamera();
});

/** Atrapa Core3D jak tests/explosions.test.mjs. */
function fakeCore() {
  const calls = { lights: [] };
  return {
    scene: new THREE.Scene(), steps: [], calls,
    activeCam1: { x: 0, y: 0, zoom: 0.3 },
    composerTarget: { width: 1600, height: 900 },
    cameraOrtho: new THREE.OrthographicCamera(-800, 800, 450, -450, 1, 400000),
    cameraPersp: new THREE.PerspectiveCamera(45, 16 / 9, 10, 1e6),
    isFreePerspectiveCamera() { return false; },
    fxDistortion() { return { shock() { return true; }, heat() { return true; } }; },
    addFxStep(step) { this.steps.push(step); return step; },
    fx: { origin: new FxPoolOrigin({ name: 'testOriginPochylenie' }), view: { x0: -3000, y0: -1700, x1: 3000, y1: 1700 }, removeStep() {} }
  };
}
function frame(core, dt = 1 / 60) {
  SimClock.sim += dt;
  const ctx = {
    renderer: { compute() {} }, core, origin: core.fx.origin, view: core.fx.view,
    grid: { addWorld(x, y, z, range, r, g, b) { core.calls.lights.push([x, y, z]); return 0; } }
  };
  core.steps[0].spawn(ctx);
  core.steps[0].lights(ctx);
  core.steps[0].update(ctx);
}

test('rozpad stacji: opcja z — kamery 3D: domena gazu, błysk (z obrazu) i płonące odłamki na wysokości bryły; pochylona: punkt przesunięty o −tk · z; bez z — jak dawniej', () => {
  const core = fakeCore();
  core.fx.view = { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 };
  const fx = new ExplosionFx(core, {});
  frame(core, 0);
  assert.ok(fx.spawn(0, 0, 300, 'capital'));
  assert.ok(fx.spawn(9000, 0, 300, 'capital', 0, 0, { z: -100 }));
  const act = fx.grid.slots.filter((s) => s.active);
  assert.equal(act.length, 2);
  assert.deepEqual(act.map((s) => s.cz).sort((a, b) => a - b), [-100, 0], 'domena na wysokości zdarzenia');
  const f = fx.flashes;
  const zi = Array.from(f.fZi.subarray(0, f.n)).sort((a, b) => a - b);
  assert.deepEqual(zi, [-100, 0], 'błysk: z obrazu = wysokość zdarzenia');
  assert.ok(Array.from(f.fZ.subarray(0, f.n)).every((z) => z === 60), 'warstwa błysku bez zmian (kolejność głębi)');
  // wybuch z z nie scala się z domeną na płaszczyźnie (inna wysokość)
  fx.spawn(60, 0, 200, 'capital', 0, 0, { z: -900 });
  assert.equal(fx.stats.merged, 0);
  frame(core);
  // płonące odłamki pamiętają wysokość (z obrazu smugi i łba)
  let hasZ = false;
  for (let g = 0; g < fx.fN; g++) if (fx.fD[g * 12 + 11] === -100) hasZ = true;
  assert.ok(fx.fN === 0 || hasZ, 'odłamek z z obrazu rozpadu');
  assert.equal(fx._optZ, 0, 'opcja z nie przechodzi na kolejne wybuchy');
  // kamera pochylona: wybuch na płaszczyźnie gry (warstwy gazu), punkt przesunięty o −tk · z — w kadrze na wysokości bryły
  tiltCamera();
  try {
    const before = new Set(fx.grid.slots.filter((s) => s.active));
    assert.ok(fx.spawn(40000, 0, 300, 'capital', 0, 0, { z: -100 }));
    const s = fx.grid.slots.find((q) => q.active && !before.has(q));
    assert.ok(s, 'nowa domena');
    assert.equal(s.cz, 0, 'domena na płaszczyźnie gry');
    assert.ok(Math.abs(s.cx - 40000) < 1e-6);
    assert.ok(Math.abs(s.cy - (-100 * Math.tan(40 * DEG))) < 1e-6, `scena: y o −tk · z (${s.cy})`);
  } finally { topCamera(); }
  fx.dispose();
});

test('kula plazmy: z obrazu w atrybucie pf4 (warstwa − z obrazu), zerowane po push', () => {
  const pool = new PlasmaFireballSystem({ scene: new THREE.Scene(), noise3D: fxNoise.noise3D(), capacity: 4 });
  pool.begin();
  Object.assign(pool.s, { x: 0, y: 0, z: 44, R: 50, zi: 30 });
  pool.push();
  assert.equal(pool.s.zi, 0, 'wpis roboczy wyzerowany');
  Object.assign(pool.s, { z: 46, R: 50 });
  pool.push();
  pool.commit(0, 0, 0);
  assert.deepEqual(Array.from(pool.a4.array.subarray(0, 2)), [14, 46]);
  assert.equal(pool.a4.__range.count, 2, 'wysyłka zakresem atrybutu 1-liczbowego');
});

test('wybuch wtórny rdzenia na pokładzie modelu odłamu: kula, błysk i odłamki z z obrazu; z góry 0', () => {
  const core = { scene: new THREE.Scene(), fx: {}, addFxStep() {} };
  const fx = new ReactorBlastFx(core, {});
  const ent = { x: 0, y: 0, vx: 0, vy: 0 };
  fx.secondary(10, 20, ent, 30);
  assert.equal(fx.fbD[16], 0);
  assert.equal(fx.flD[14], 0);
  fx.fbN = 0; fx.flN = 0;
  withDeck((e) => (e === ent ? 31 : 0), () => fx.secondary(10, 20, ent, 30));
  assert.equal(fx.fbD[16], 31, 'kula ognia na pokładzie');
  assert.equal(fx.flD[14], 31, 'błysk na pokładzie');
  assert.equal(fx._zi, 0, 'z obrazu nie przechodzi na kolejne zdarzenia');
});

test('odłamek kadłuba: start na pokładzie modelu pod raną (gospodarz z list encji); z góry — z rekordu', () => {
  const handlers = {};
  installHullDamageCommands({ on(t, fn) { handlers[t] = fn; } });
  const got = [];
  const prevSpawn = window.spawnHullDebris;
  window.spawnHullDebris = (x, y, vx, vy, r, g, b, scale, structural, z) => { got.push(z); };
  const host = { x: 1000, y: 2000, radius: 300, beamHull: {} };
  const other = { x: 9000, y: 2000, radius: 300, beamHull: {} };
  RenderWorld.setSource({ ship: null, player2Ship: null, npcs: [other, host], wrecks: [] });
  try {
    const D = HC.HULL_DEBRIS;
    const d = new Float64Array(D.WORDS);
    d[D.X] = 1100; d[D.Y] = 1950; d[D.CELL] = 15; d[D.Z] = 0; d[D.VZ] = 40; d[D.HEADING] = NaN;
    fxRandom.seed(7);
    handlers[HC.HC.HULL_DEBRIS](null, d, 0);
    assert.equal(got[0], 0, 'z góry: z rekordu');
    withDeck((e, x, y) => (e === host ? 30 + (x - 1100) * 0 : 0), () => {
      handlers[HC.HC.HULL_DEBRIS](null, d, 0);
      assert.equal(debrisHostAt(1100, 1950), host);
      assert.equal(debrisHostAt(50000, 0), null, 'poza zasięgiem kadłubów — brak gospodarza');
      handlers[HC.HC.HULL_DEBRIS](null, d, 0);
    });
    assert.equal(got[1], 30, 'odłamek na pokładzie pancernika');
    assert.equal(got[2], 30);
  } finally {
    RenderWorld.setSource(null);
    window.spawnHullDebris = prevSpawn;
  }
});

test('żar wybuchów: szerokość smugi przez streakAcross tylko przy pochyleniu (WGSL z fxTiltK i fxCamFwd)', () => {
  const core = fakeCore();
  const fx = new ExplosionFx(core, {});
  const v = build(fx.embers.mesh).vertexShader;
  assert.match(v, /fxTiltK/, 'przełącznik pochylenia z tk');
  assert.match(v, /fxCamFwd/, 'oś szerokości prostopadle do przodu kamery');
  fx.dispose();
});

// ---------------------------------------------------------------- pokład modelu: obudowa rdzenia, łuki ran

const { HullBodies } = await import('../src/game/hullBodies.js');
const { attachReactorCores, reactorCoreFrame, reactorCoreWorld, reactorHull } = await import('../src/game/reactorCore.js');
const { makeBeamShip, hullImage } = await import('./helpers/reactorHulls.mjs');
const { createReactor3D, reactorDeckZNear } = await import('../src/3d/reactor3D.js');

test('obudowa rdzenia na pokładzie modelu: pochylona — przesunięcie w kadrze (głębia ta sama), kamery 3D — z + pokład; z góry bez zmian', () => {
  const e = makeBeamShip(HullBodies, 'battleship', 0, 0, 0.3);
  const { pngWidth, pngHeight, def } = hullImage('battleship');
  attachReactorCores(e, def.cores, { pngWidth, pngHeight });
  const core = e.reactorCores[0];
  const r3 = createReactor3D({ scene: new THREE.Scene(), markLayerActive() {}, frameOf: reactorCoreFrame, hostReady: (h) => !!reactorHull(h) });
  const w = reactorCoreWorld(core, {});
  const opts = { origin: { x: 0, y: 0 } };
  try {
    topCamera();
    r3.sync([core], 0, 1 / 60, opts);
    const p0 = Array.from(r3.instance('terran', 0).iPos);
    assert.equal(reactorDeckZNear(w.x, w.y), 0, 'z góry pokład 0');
    withDeck((h) => (h === e ? 40 : 0), () => {
      tiltCamera();
      r3.sync([core], 0, 1 / 60, opts);
      const p = r3.instance('terran', 0).iPos;
      const tg = Math.tan(40 * DEG);
      assert.ok(Math.abs(p[0] - p0[0]) < 1e-6, 'x bez zmian (obrót kadru 0)');
      assert.ok(Math.abs(p[1] - (p0[1] + 40 * tg)) < 1e-4, `y w scenie o pokład · tg w górę kadru (${p[1] - p0[1]})`);
      assert.equal(p[2], p0[2], 'głębia obudowy bez zmian (nad ściśniętą głębią modelu)');
      assert.equal(reactorDeckZNear(w.x, w.y), 40, 'pokład pod rdzeniem dla wybuchu rdzenia');
      topCamera();   // kamery 3D: tk = 0, obraz z wysokością — prawdziwe z
      r3.sync([core], 0, 1 / 60, opts);
      const q = r3.instance('terran', 0).iPos;
      assert.equal(q[0], p0[0]);
      assert.equal(q[2], p0[2] + 40, 'kamery 3D: obudowa na pokładzie');
    });
    r3.sync([core], 0, 1 / 60, opts);
    assert.deepEqual(Array.from(r3.instance('terran', 0).iPos), p0, 'z góry bit w bit');
  } finally {
    topCamera();
    HullBodies.release(e);
    for (const wr of window.wrecks) HullBodies.release(wr);
    window.wrecks.length = 0;
  }
});

const { PowerArcsFx3D, POWER_ARCS_TUNE } = await import('../src/3d/powerArcsFx3D.js');
const { makeBridgeShip } = await import('./helpers/bridgeHulls.mjs');
const { beamLatticeToWorld } = await import('../src/game/shipBridgeBeams.js');

test('łuki ran na pokładzie modelu (z 17 + pokład); z góry z 17', () => {
  const list = [];
  const pool = {
    begin() { return pool; }, at() { return pool; }, dir() { return pool; }, speed() { return pool; }, life() { return pool; },
    color() { return pool; }, colors() { return pool; }, x01() { return pool; }, x23() { return pool; }, cone() { return pool; },
    drag() { return pool; }, preAge() { return pool; }, z(z) { list.push(z); return pool; }, emit() { return pool; }
  };
  PowerArcsFx3D.reset();
  PowerArcsFx3D.attach({ weaponFx: { gpu: { arc: pool, spark: pool } } });
  fxRandom.seed(0x51c);
  const e = makeBridgeShip(HullBodies, 'battleship', 5_000_000, 4_000_000, 0.5);
  try {
    // krater w środku kadłuba (węzeł wnętrza najbliżej środka siatki)
    const b = e.beamHull.body, s = b.nodeStore, lm = b.latticeMin, d = b.dims;
    let best = -1, bd = Infinity;
    for (let i = 0; i < s.count; i++) {
      if (!s.active[i]) continue;
      const dd = (s.ix[i] - d.x / 2) ** 2 + (s.iy[i] - d.y / 2) ** 2;
      if (dd < bd) { bd = dd; best = i; }
    }
    const p = beamLatticeToWorld(e.beamHull, s.x[best] - lm.x, s.y[best] - lm.y, { x: 0, y: 0 });
    assert.ok(HullBodies.impact(e, p.x, p.y, 1e6, null, { craterRadius: 2.2 * b.cellSize }));
    const opts = { cull: { x: e.x, y: e.y, drawHalfW: 2000, drawHalfH: 1200 }, zoom: 0.6, dt: 1 / 60 };
    let ms = 1000;
    const run = (n) => { for (let k = 0; k < n; k++) { ms += 1000 / 60; opts.nowMs = ms; PowerArcsFx3D.update([e], opts); } };
    run(600);
    assert.ok(list.length > 0, 'łuki przy ranie');
    assert.ok(list.every((z) => z === POWER_ARCS_TUNE.z), 'z góry: z 17');
    list.length = 0;
    withDeck((h) => (h === e ? 30 : 0), () => run(600));
    assert.ok(list.length > 0);
    assert.ok(list.every((z) => z === POWER_ARCS_TUNE.z + 30), 'na pokładzie modelu');
  } finally {
    PowerArcsFx3D.reset();
    HullBodies.release(e);
  }
});
