// Efekty broni pod kamerą pochyloną (audyt 2026-12-03, docs/AUDYT-efekty-kamera-pochylona-2026-12-03.md, etap 2):
// z warstwy → z obrazu w shaderach pul, pocisków, smug i wiązek (tiltLayerShift — uniform `fxTiltK`), szerokość wiązki do
// kamery (streakAcross), trafienie w DALEKĄ burtę na krawędzi pokładu modelu (pokład × max(0, n·g), g — „góra kadru”),
// wiązki od lufy modelu do trafienia, koniec lasera PD i opadanie pocisku CIWS na wysokości obrazu rakiety (hak
// pdTargetZOf). Z góry (tk = 0, ModelHeight nieaktywny) — liczby jak dawniej.
// node --test tests/efektyBroniPochylenie.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Core3D } from '../src/3d/core3d.js';
import { FxFrame } from '../src/3d/fx/fxFrame.js';
import { WeaponFx, SHOT_DROP_TAU, PULSE_CAP } from '../src/3d/weapons/weaponFx.js';
import { GpuFx, FX_LAYER_Z, BSTRIDE } from '../src/3d/weapons/gpuFx.js';
import { ProjectileSystem, PROJECTILE_LAYER_Z } from '../src/3d/weapons/projectiles.js';
import { TrailSystem, TRAIL_LAYER_Z } from '../src/3d/weapons/trails.js';
import { BeamSystem, BEAM_LAYER_Z } from '../src/3d/weapons/beams.js';
import { FxPoolOrigin } from '../src/3d/fx/gpuPoolOrigin.js';
import { LightGrid } from '../src/3d/fx/lightGrid.js';
import { createTile2DTexture } from '../src/3d/fx/noise.js';
import { ModelHeight } from '../src/3d/modelHeight.js';
import { setTiltLayerShift, tiltLayerK } from '../src/3d/tsl/billboard3D.js';
import { ActiveCarrier } from '../src/game/carrierVelocity.js';

const DEG = Math.PI / 180;
const near = (a, b, eps) => Math.abs(a - b) <= eps;

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function vertexWgsl(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.OrthographicCamera();
  b.context.material = mesh.material;
  b.build();
  return b.vertexShader;
}

// Scena i kamery Core3D (syncCamera ustawia tk) + pule WeaponFx (jak tests/weaponFxPierce.test.mjs).
Core3D.isInitialized = true;
Core3D.width = 1600;
Core3D.height = 900;
Core3D.cameraOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400000);
Core3D.cameraPersp = new THREE.PerspectiveCamera(35, 1600 / 900, 100, 500000);
Core3D.scene = Core3D.scene || new THREE.Scene();
Core3D.fx = Core3D.fx || new FxFrame();
assert.ok(WeaponFx.ensure());
globalThis.window = Object.assign(globalThis.window || {}, { camera: { shakeMag: 0, shakeTime: 0, shakeDur: 0, zoom: 1, addShake() {} } });

/** Obraz z wysokością na czas `fn`: pokład modelu `top`, lufa `muzzle`, obraz rakiety `rocketZ` (pdTargetZOf). */
function withHeight({ top = 40, muzzle = 30, rocketZ = 70, active = true } = {}, fn) {
  const saved = { active: ModelHeight.active, topFn: ModelHeight.topFn, muzzleFn: ModelHeight.muzzleFn, mz: WeaponFx.muzzleZOf, pd: WeaponFx.pdTargetZOf };
  const pdCalls = [];
  ModelHeight.active = active;
  ModelHeight.topFn = () => top;
  ModelHeight.muzzleFn = () => muzzle;
  WeaponFx.muzzleZOf = () => (active ? muzzle : 0);
  WeaponFx.pdTargetZOf = (x, y, r) => { pdCalls.push([x, y, r]); return rocketZ; };
  try { return fn(pdCalls); } finally {
    ModelHeight.active = saved.active; ModelHeight.topFn = saved.topFn; ModelHeight.muzzleFn = saved.muzzleFn;
    WeaponFx.muzzleZOf = saved.mz; WeaponFx.pdTargetZOf = saved.pd;
  }
}

function tiltCam(roll) {
  const cam = { x: 2_000_000, y: -700_000, zoom: 0.6, roll, tilt: 40 * DEG };
  Core3D.syncCamera(cam);
  return cam;
}
const topDown = () => Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });

// Z paczki ostatniej emisji puli ADD (z = FX_LAYER_Z + nośnik).
function lastAddZ(before) {
  const pool = WeaponFx.gpu.pools.add;
  assert.ok(pool.burstCount > before, 'receptura wyemitowała paczkę ADD');
  return pool.bursts[(before) * BSTRIDE * 4 + 6];
}

test('WGSL: pule, pociski, smugi i wiązki przesuwają wierzchołek o fxTiltK × z warstwy; wiązka szeroka do kamery', () => {
  const noise = createTile2DTexture(64);
  const origin = new FxPoolOrigin({ name: 'tstTilt' });
  const fx = new GpuFx({ origin, noise, grid: new LightGrid({ name: 'tstTiltGrid' }) }).build(new THREE.Scene());
  const want = new Map([
    [fx.addMesh, FX_LAYER_Z], [fx.sparkMesh, FX_LAYER_Z], [fx.smokeMesh, FX_LAYER_Z], [fx.debrisMesh, FX_LAYER_Z + 2],
    [fx.distMesh, FX_LAYER_Z], [fx.arcMesh, FX_LAYER_Z],
    [new ProjectileSystem({ noise, origin }).build(new THREE.Scene()).mesh, PROJECTILE_LAYER_Z],
    [new TrailSystem({ noise, origin }).build(new THREE.Scene()).mesh, TRAIL_LAYER_Z],
    [new BeamSystem({ noise, origin }).build(new THREE.Scene()).mesh, BEAM_LAYER_Z]
  ]);
  for (const [mesh, z] of want) {
    const v = vertexWgsl(mesh);
    const m = v.match(/fxTiltK \* vec2<f32>\( ([0-9.]+) \)/g) || [];
    assert.equal(m.length, 1, `${mesh.name}: jedno przesunięcie warstwy (${m.join(' | ')})`);
    assert.ok(m[0].includes(`( ${z.toFixed(1)} )`), `${mesh.name}: z warstwy ${z} (${m[0]})`);
  }
  const beamV = vertexWgsl([...want.keys()].at(-1));
  assert.match(beamV, /fxCamFwd/, 'wiązka: szerokość przez streakAcross (oś 3D × kierunek widoku)');
  assert.equal(FX_LAYER_Z, 15);
  assert.equal(PROJECTILE_LAYER_Z, 14);
  assert.equal(TRAIL_LAYER_Z, 14);
  assert.equal(BEAM_LAYER_Z, 16);
});

test('„góra kadru” z tk = (sin roll, −cos roll) w osiach gry: przesunięcie wzdłuż niej podnosi punkt w kadrze', () => {
  try {
    for (const roll of [0, 0.8, -2.3]) {
      tiltCam(roll);
      const O = Core3D.cameraOrtho;
      O.updateMatrixWorld();
      const k = tiltLayerK();
      const kl = Math.sqrt(k.x * k.x + k.y * k.y);
      const gx = -k.x / kl, gy = k.y / kl;
      assert.ok(near(gx, Math.sin(roll), 1e-12) && near(gy, -Math.cos(roll), 1e-12), `roll ${roll}: g = (${gx}, ${gy})`);
      // punkt płaszczyzny gry przesunięty o 500 j. wzdłuż g (gra: y w dół → scena −y) — wyżej w kadrze, nie w bok
      const X = 2_000_300, Y = -700_000 + 200;
      const a = new THREE.Vector3(X, -Y, 0).project(O);
      const b = new THREE.Vector3(X + gx * 500, -(Y + gy * 500), 0).project(O);
      assert.ok((b.y - a.y) * 450 > 100, `roll ${roll}: przesunięcie w górę kadru ${(b.y - a.y) * 450} px`);
      assert.ok(Math.abs(b.x - a.x) * 800 < 1e-3, `roll ${roll}: bez ruchu w bok`);
    }
  } finally { topDown(); }
});

test('normalna dalekiej burty: pokład × max(0, n·g); bliska i boczna burta 0; z góry i bez obrazu z wysokością 0', () => {
  const hull = { x: 0, y: 0 };
  try {
    withHeight({ top: 40 }, () => {
      for (const roll of [0, 1.1]) {
        tiltCam(roll);
        const gx = Math.sin(roll), gy = -Math.cos(roll);
        assert.ok(near(WeaponFx._farSideLift(hull, 0, 0, gx, gy), 40, 1e-9), `roll ${roll}: daleka burta — pokład`);
        assert.equal(WeaponFx._farSideLift(hull, 0, 0, -gx, -gy), 0, `roll ${roll}: bliska burta — płaszczyzna`);
        assert.ok(WeaponFx._farSideLift(hull, 0, 0, -gy, gx) < 1e-9, `roll ${roll}: burta boczna — 0`);
        const c = Math.cos(60 * DEG), s = Math.sin(60 * DEG);   // 60° od góry kadru
        assert.ok(near(WeaponFx._farSideLift(hull, 0, 0, gx * c - gy * s, gx * s + gy * c), 40 * c, 1e-9), `roll ${roll}: skos × cos`);
        assert.equal(WeaponFx._farSideLift(null, 0, 0, gx, gy), 0, 'bez encji 0');
      }
      topDown();
      assert.equal(WeaponFx._farSideLift(hull, 0, 0, 0, -1), 0, 'z góry tk = 0 → 0');
    });
    tiltCam(0);
    withHeight({ top: 40, active: false }, () => {
      assert.equal(WeaponFx._farSideLift(hull, 0, 0, 0, -1), 0, 'ModelHeight nieaktywny → 0');
    });
  } finally { topDown(); }
});

test('trafienie: nośnik efektu w dalekiej burcie na pokładzie, w bliskiej na płaszczyźnie; ActiveCarrier wraca', () => {
  const hull = { x: 0, y: 0, angle: 0 };
  const bullet = { vfxKey: 'siege_railgun', type: 'rail', weaponSize: 'Capital', owner: 'npc', vx: 0, vy: -3000, ivx: 0, ivy: 0 };
  const hitAt = (ny) => ({ nx: 0, ny, entity: hull, relVx: 0, relVy: -ny * 3000, kind: 'hull', through: false, ric: false });
  const run = (y, ny) => {
    ActiveCarrier.set({ vx: 0, vy: 0, t0: 0, z: 0, clock: 0 });
    const before = WeaponFx.gpu.pools.add.burstCount;
    assert.equal(WeaponFx.impact(bullet, 0, y, 1, hitAt(ny)), true);
    assert.equal(ActiveCarrier.z, 0, 'nośnik wołającego bez zmian po trafieniu');
    return lastAddZ(before);
  };
  try {
    withHeight({ top: 40 }, () => {
      tiltCam(0);   // góra kadru = −y gry
      assert.ok(near(run(-100, -1), FX_LAYER_Z + 40, 1e-4), 'daleka burta: z warstwy nad pokładem');
      assert.ok(near(run(100, 1), FX_LAYER_Z, 1e-4), 'bliska burta: płaszczyzna gry');
      topDown();
      assert.ok(near(run(-100, -1), FX_LAYER_Z, 1e-4), 'z góry: jak dawniej');
    });
  } finally { WeaponFx.reset(); topDown(); ActiveCarrier.clear(); }
});

test('wiązka PD: początek na lufie modelu, koniec na obrazie rakiety (pdTargetZOf); z góry 0 i bez pytania', () => {
  const ship = { x: 0, y: 0, angle: 0 };
  const lastPulse = () => WeaponFx._pulses[(WeaponFx._pulseHead + PULSE_CAP - 1) % PULSE_CAP];
  try {
    tiltCam(0);
    withHeight({ muzzle: 30, rocketZ: 70 }, (calls) => {
      assert.equal(WeaponFx.pdLaser('laser_pd_mk1', 0, 0, 300, -100, ship, null), true);
      const p = lastPulse();
      assert.equal(p.z0, 30, 'początek: wylot lufy');
      assert.equal(p.z1, 70, 'koniec: obraz rakiety');
      assert.deepEqual(calls.at(-1).slice(0, 2), [300, -100], 'pytanie w punkcie celu');
    });
    withHeight({ muzzle: 30, rocketZ: 70, active: false }, (calls) => {
      topDown();
      assert.equal(WeaponFx.pdLaser('laser_pd_mk1', 0, 0, 300, -100, ship, null), true);
      const p = lastPulse();
      assert.equal(p.z0, 0);
      assert.equal(p.z1, 0);
      assert.equal(calls.length, 0, 'z góry hak nie jest pytany');
    });
  } finally { WeaponFx.reset(); topDown(); }
});

test('pocisk CIWS: z lufy na wysokość obrazu rakiety przy środku toru (raz przy narodzinach); inne pociski — na płaszczyznę', () => {
  const source = { x: 0, y: 0, angle: 0 };
  const mk = (type, vfxKey) => ({ type, vfxKey, source, x: 100, y: 0, vx: 900, vy: 0, ivx: 0, ivy: 0, age: 0.1, life: 0.5, weaponSize: 'S' });
  try {
    tiltCam(0);
    withHeight({ muzzle: 30, rocketZ: 70 }, (calls) => {
      const b = mk('ciws', 'ciws_mk1');
      const st = {};
      WeaponFx._initBulletState(st, b, b.x, b.y, b.vx, b.vy);
      assert.equal(st.liftZ0, 30);
      assert.equal(st.liftZ1, 70);
      // tor: wylot (10, 0), droga 900 × (0,1 + 0,5) = 540 j. → środek (280, 0), promień 1,1 × 270
      const [qx, qy, r] = calls.at(-1);
      assert.ok(near(qx, 280, 1e-9) && near(qy, 0, 1e-9) && near(r, 297, 1e-9), `pytanie ${calls.at(-1)}`);
      assert.equal(WeaponFx._shotLift(st, { age: 0 }), 30, 'start na lufie');
      const mid = WeaponFx._shotLift(st, { age: SHOT_DROP_TAU });
      assert.ok(near(mid, 70 + (30 - 70) * Math.exp(-1), 1e-9), `τ: ${mid}`);
      assert.ok(near(WeaponFx._shotLift(st, { age: 10 }), 70, 1e-6), 'na końcu — obraz rakiety');
      const n = calls.length;
      const st2 = {};
      const v = mk('autocannon', 'vulcan_minigun');
      WeaponFx._initBulletState(st2, v, v.x, v.y, v.vx, v.vy);
      assert.equal(st2.liftZ1, 0, 'zwykły pocisk schodzi na płaszczyznę');
      assert.equal(calls.length, n, 'zwykły pocisk nie pyta o rakietę');
    });
    topDown();
    withHeight({ active: false }, (calls) => {
      const b = mk('ciws', 'ciws_mk1');
      const st = {};
      WeaponFx._initBulletState(st, b, b.x, b.y, b.vx, b.vy);
      assert.equal(st.liftZ0, 0);
      assert.equal(st.liftZ1, 0);
      assert.equal(WeaponFx._shotLift(st, b), 0, 'z góry bez podniesienia');
      assert.equal(calls.length, 0);
    });
  } finally { WeaponFx.reset(); topDown(); }
});

test('Światło receptury zapala się na wysokości zdarzenia, a nie w płaszczyźnie z = 0 (walka nad planetą)', () => {
  topDown();
  const L = Core3D.fx.lights, z = -3_310_000;
  L.clear(); L.clearView();
  ActiveCarrier.set({ vx: 0, vy: 0, t0: 0, z: z - FX_LAYER_Z });
  try {
    WeaponFx.ctx.lights.flash(0, 0, 1, 0.8, 0.55, 26, 2600, 0.35, 2, 0, 70);
    WeaponFx.ctx.lights.point(0, 0, 1, 1, 1, 2, 300);
    assert.ok(near(L.fz[0], z + 70 - FX_LAYER_Z, 1), `błysk na ${L.fz[0]}`);
    assert.ok(near(L.pdata[0], z + 40 - FX_LAYER_Z, 1), `światło punktowe na ${L.pdata[0]}`);
    ActiveCarrier.clear();
    WeaponFx.ctx.lights.flash(0, 0, 1, 1, 1, 5, 200, 0.2);
    assert.equal(L.fz[1], 60, 'bez nośnika wysokość z receptury');
    WeaponFx.ctx.lights.owner = 7;
    assert.equal(L.owner, 7, 'właściciel błysku trafia do puli');
  } finally { L.owner = 0; L.clear(); ActiveCarrier.clear(); }
});
