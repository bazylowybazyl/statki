// Pochylenie kamery gry (prototyp rzutu „izometrycznego”, `?izo=<stopnie>`, 2026-12-01 — src/render/viewRoll.js):
// ścięcie w macierzy rzutu kamer Core3D daje ten sam piksel co rzut HUD-u (worldToScreenInto), z = 0 pokrywa się
// w ortho i perspektywie, bez pochylenia macierze są dawne bit w bit; pudła kadru i mgła wojny znają pochylenie.
// node --test tests/kameraPochylona.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { cameraTilt, cameraTiltFromSearch, rolledHalfExtents, CAMERA_TILT_MAX, CAMERA_TILT_DEFAULT_DEG } from '../src/render/viewRoll.js';
import { packFogView } from '../src/3d/fog/fogOfWarView.js';
import { billboard3DUniforms } from '../src/3d/tsl/billboard3D.js';

const DEG = Math.PI / 180;
const near = (a, b, eps) => Math.abs(a - b) <= eps;

// Rzut HUD-u (index.html worldToScreenInto, osie gry: y w dół, z w górę) — wzór z viewRoll.js.
function hudProject(cam, W, H, wx, wy, wz) {
  let dx = wx - cam.x, dy = wy - cam.y;
  const r = cam.roll || 0;
  if (r) { const c = Math.cos(r), s = Math.sin(r); const rx = c * dx + s * dy; dy = -s * dx + c * dy; dx = rx; }
  const t = cameraTilt(cam);
  if (t) dy = dy * Math.cos(t) - wz * Math.sin(t);
  return [dx * cam.zoom + W / 2, dy * cam.zoom + H / 2];
}

// Punkt gry → piksel kamery three (scena: X = x, Y = −y, Z = z).
const _v = new THREE.Vector3();
function threeProject(camera, W, H, wx, wy, wz) {
  _v.set(wx, -wy, wz).project(camera);
  return [(_v.x + 1) / 2 * W, (1 - _v.y) / 2 * H];
}

async function core3dWithCameras(W, H) {
  const { Core3D } = await import('../src/3d/core3d.js');
  Core3D.isInitialized = true;
  Core3D.width = W;
  Core3D.height = H;
  Core3D.cameraOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400000);
  Core3D.cameraPersp = new THREE.PerspectiveCamera(35, W / H, 100, 500000);
  return Core3D;
}

test('cameraTilt: brak / zły kąt = 0, sufit 80°; pudło kadru sięga 1 / cos dalej w pionie', () => {
  assert.equal(cameraTilt(null), 0);
  assert.equal(cameraTilt({ tilt: NaN }), 0);
  assert.equal(cameraTilt({ tilt: -0.3 }), 0);
  assert.equal(cameraTilt({ tilt: 0.7 }), 0.7);
  assert.equal(cameraTilt({ tilt: 2 }), CAMERA_TILT_MAX);
  const e0 = rolledHalfExtents(800, 450, 0, {});
  assert.deepEqual(e0, { hw: 800, hh: 450 });
  const e = rolledHalfExtents(800, 450, 0, {}, 40 * DEG);
  assert.equal(e.hw, 800);
  assert.ok(near(e.hh, 450 / Math.cos(40 * DEG), 1e-9));
  const er = rolledHalfExtents(800, 450, Math.PI / 2, {}, 40 * DEG);
  assert.ok(near(er.hw, 450 / Math.cos(40 * DEG), 1e-9) && near(er.hh, 800, 1e-9), 'obrót po pochyleniu');
});

test('Core3D.syncCamera: ortho pochylone = rzut HUD-u (także z obrotem i wysokością), z = 0 wspólne z perspektywą', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  try {
    for (const roll of [0, 0.9]) {
      const cam = { x: 5_000_000, y: -3_000_000, zoom: 0.35, roll, tilt: 40 * DEG };
      Core3D.syncCamera(cam);
      Core3D.cameraOrtho.updateMatrixWorld();
      Core3D.cameraPersp.updateMatrixWorld();
      for (const [ox, oy, z] of [[0, 0, 0], [900, -700, 0], [-1500, 1200, 0], [400, 300, 250], [-800, -200, -400]]) {
        const h = hudProject(cam, W, H, cam.x + ox, cam.y + oy, z);
        const o = threeProject(Core3D.cameraOrtho, W, H, cam.x + ox, cam.y + oy, z);
        assert.ok(near(o[0], h[0], 0.02) && near(o[1], h[1], 0.02), `ortho roll ${roll} (${ox}, ${oy}, ${z}): ${o} ≠ ${h}`);
        if (z === 0) {
          const p = threeProject(Core3D.cameraPersp, W, H, cam.x + ox, cam.y + oy, 0);
          assert.ok(near(p[0], h[0], 0.05) && near(p[1], h[1], 0.05), `perspektywa w z = 0: ${p} ≠ ${h}`);
        }
      }
      // rzecz nad płaszczyzną jest wyżej na ekranie także w perspektywie
      const p0 = threeProject(Core3D.cameraPersp, W, H, cam.x, cam.y, 0);
      const p1 = threeProject(Core3D.cameraPersp, W, H, cam.x, cam.y, 500);
      assert.ok(p1[1] < p0[1] - 100, 'perspektywa: z > 0 w górę kadru');
      assert.equal(Core3D.viewTilt, cam.tilt);
    }
  } finally {
    Core3D.isInitialized = false;
  }
});

test('Core3D.syncCamera: bez pochylenia macierze rzutu jak dawniej (bit w bit), kwady efektów płaskie', async () => {
  const W = 1280, H = 720;
  const Core3D = await core3dWithCameras(W, H);
  try {
    const cam = { x: 1000, y: 2000, zoom: 0.8, roll: 0.3 };
    Core3D.syncCamera({ ...cam, tilt: 30 * DEG });
    Core3D.syncCamera(cam);
    const ref = new THREE.OrthographicCamera(-W / 2 / 0.8, W / 2 / 0.8, H / 2 / 0.8, -H / 2 / 0.8, 1, 400000);
    ref.updateProjectionMatrix();
    assert.deepEqual(Array.from(Core3D.cameraOrtho.projectionMatrix.elements), Array.from(ref.projectionMatrix.elements));
    assert.deepEqual(Array.from(Core3D.cameraOrtho.projectionMatrixInverse.elements), Array.from(ref.projectionMatrixInverse.elements));
    const refP = new THREE.PerspectiveCamera(35, W / H, 100, 500000);
    refP.updateProjectionMatrix();
    assert.deepEqual(Array.from(Core3D.cameraPersp.projectionMatrix.elements), Array.from(refP.projectionMatrix.elements));
    assert.equal(billboard3DUniforms.uBill3D.value, 0);
    assert.equal(Core3D.viewTilt, 0);
  } finally {
    Core3D.isInitialized = false;
  }
});

test('Core3D.syncCamera z pochyleniem: kwady efektów twarzą do kamery — „góra” kwadu ma na ekranie pełną długość', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  try {
    const cam = { x: 0, y: 0, zoom: 1, roll: 0.6, tilt: 40 * DEG };
    Core3D.syncCamera(cam);
    Core3D.cameraOrtho.updateMatrixWorld();
    const U = billboard3DUniforms;
    assert.equal(U.uBill3D.value, 1);
    const r = U.uCamRight.value, u = U.uCamUp.value, f = U.uCamFwd.value;
    assert.ok(near(r.length(), 1, 1e-12) && near(u.length(), 1, 1e-12) && near(f.length(), 1, 1e-12));
    assert.ok(near(r.dot(u), 0, 1e-12) && near(r.dot(f), 0, 1e-12) && near(u.dot(f), 0, 1e-12), 'osie prostopadłe');
    // kwad 100 × 100 j. w osiach kwadu → 100 × 100 px przy zoomie 1
    const c = new THREE.Vector3(0, 0, 0).project(Core3D.cameraOrtho);
    const pu = u.clone().multiplyScalar(100).project(Core3D.cameraOrtho);
    const pr = r.clone().multiplyScalar(100).project(Core3D.cameraOrtho);
    const len = (a) => Math.hypot((a.x - c.x) * W / 2, (a.y - c.y) * H / 2);
    assert.ok(near(len(pu), 100, 1e-6), `góra kwadu: ${len(pu)} px`);
    assert.ok(near(len(pr), 100, 1e-6), `prawo kwadu: ${len(pr)} px`);
    // przód = kierunek promienia: przesunięcie wzdłuż niego nie rusza piksela
    const pf = f.clone().multiplyScalar(1000).project(Core3D.cameraOrtho);
    assert.ok(near(pf.x, c.x, 1e-9) && near(pf.y, c.y, 1e-9), 'promień kamery');
    Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });
  } finally {
    Core3D.isInitialized = false;
  }
});

test('mgła wojny: pochylenie w uniformie (1 / cos) i w pudle kół kadru', () => {
  const mk = () => ({
    uFogOn: { value: 0 }, uFogCount: { value: 0 }, uFogMassCount: { value: 0 }, uFogZoom: { value: 1 },
    uFogRot: { value: new THREE.Vector2(1, 0) }, uFogTiltInv: { value: 1 }, uFogBuf: { value: new THREE.Vector2() },
    uFogPersp: { value: 0 }, uFogInv: { value: new THREE.Matrix4() }, uFogCamZ: { value: 1 },
    uFogBaseA: { value: new THREE.Vector2() }, uFogBaseB: { value: new THREE.Vector2() }, uFogTime: { value: 0 },
    uFogLook: { value: new THREE.Vector4() }, uFogData: { value: Array.from({ length: 4096 }, () => new THREE.Vector4()) }
  });
  // koło 1200 j. nad środkiem kadru, bufor 1000 × 1000 px przy zoomie 1: pudło mgły (bufor / zoom — zapas ×2 na rulon)
  // ma pół 1000 j., więc bez pochylenia koło (r 50) wypada, z pochyleniem 40° (pół 1305 j.) jest w kadrze
  const world = { on: true, count: 1, circles: new Float32Array([0, -1200, 50, 1]), massCount: 0, masses: new Float32Array(8) };
  const u0 = mk();
  assert.equal(packFogView(u0, world, { refX: 0, refY: 0, zoom: 1, bufW: 1000, bufH: 1000 }), 0);
  assert.equal(u0.uFogTiltInv.value, 1);
  const u1 = mk();
  assert.equal(packFogView(u1, world, { refX: 0, refY: 0, zoom: 1, bufW: 1000, bufH: 1000, tilt: 40 * DEG }), 1, 'kadr pochylony sięga dalej');
  assert.ok(near(u1.uFogTiltInv.value, 1 / Math.cos(40 * DEG), 1e-12));
});

test('pochylenie DOMYŚLNE (40°, `?izo=0` — z góry); FG, planety i poświaty kamerą gry, tło i warp — perspektywą', async () => {
  const { Core3D, tiltPassesFromSearch } = await import('../src/3d/core3d.js');
  assert.equal(CAMERA_TILT_DEFAULT_DEG, 40);
  assert.ok(near(cameraTiltFromSearch(''), 40 * DEG, 1e-12), 'bez parametru — domyślne 40°');
  assert.ok(near(cameraTiltFromSearch('?dev=1&izo=35.5&x=1'), 35.5 * DEG, 1e-12));
  assert.equal(cameraTiltFromSearch('?izo=0'), 0, '?izo=0 — dawny widok z góry');
  assert.equal(cameraTiltFromSearch('?izo=200'), CAMERA_TILT_MAX);
  assert.equal(tiltPassesFromSearch('?izo=40'), true);
  assert.equal(tiltPassesFromSearch(''), true);
  assert.equal(tiltPassesFromSearch('?dev=1'), true);
  assert.equal(tiltPassesFromSearch('?izo=0'), false);
  assert.equal(tiltPassesFromSearch('?dev=1&izo=0'), false);
  const prev = Core3D.tiltPasses;
  try {
    Core3D.tiltPasses = false;
    assert.deepEqual([0, 1, 2, 3, 5, 6].map((l) => Core3D.isOrthoLayer(l)), [true, false, false, false, false, true]);
    Core3D.tiltPasses = true;
    assert.deepEqual([0, 1, 2, 3, 5, 6, 8].map((l) => Core3D.isOrthoLayer(l)), [true, false, true, true, true, true, false]);
  } finally {
    Core3D.tiltPasses = prev;
  }
});

test('ring „Halo” przy pochyleniu: pass ringTilt po kuli planety z ringiem, ortho, czysta głębia, bez czyszczenia koloru', async () => {
  // Zgłoszenie usera 2026-12-03 („Ziemia zasłania ring”): w passie tła ring szedł PRZED kulą planety (pass ring-planet
  // czyści głębię), a pochylona elipsa ringu wchodzi w koło tarczy — kula zamalowywała ring.
  const { readFileSync } = await import('node:fs');
  const core = readFileSync(new URL('../src/3d/core3d.js', import.meta.url), 'utf8');
  const ring = readFileSync(new URL('../src/3d/haloRing/haloRingGame.js', import.meta.url), 'utf8');
  assert.match(core, /export const RING_TILT_RENDER_LAYER = 12;/);
  assert.match(core, /this\.renderPassRingTilt = makeScenePass\('ringTilt', 'planets', RING_TILT_RENDER_LAYER, true, false\);/);
  const order = core.slice(core.indexOf('this._scenePasses = ['), core.indexOf('];', core.indexOf('this._scenePasses = [')));
  assert.ok(order.indexOf('renderPassRingPlanets') < order.indexOf('renderPassRingTilt')
    && order.indexOf('renderPassRingTilt') < order.indexOf('renderPassOrtho'), 'ringTilt po kuli, przed passem gry');
  assert.match(core, /if \(pass === this\.renderPassRingTilt\) return activity\.ringTilt === true;/);
  assert.match(core, /a\.ringTilt = false;/);
  assert.match(ring, /tiltLayers: Object\.freeze\(\{ default: RING_TILT_RENDER_LAYER, fg: 2 \}\)/);
  assert.match(ring, /const tiltRing = !lensBg && !free3d && tilt > 0 && Core3D\.tiltPasses === true;/);
  assert.match(ring, /if \(tiltRing && typeof Core3D\.markRingTiltLayerActive === 'function'\) Core3D\.markRingTiltLayerActive\(\);/);
  // kamera ortho ringu przy pochyleniu (bryła widzenia, LOD z oka perspektywy) i oko passów ortho dla haloProjectRel
  assert.match(ring, /const ringCam = tiltRing && this\._tiltCamOn \? this\.cameraTilt : this\.camera;/);
  assert.match(ring, /ring\.uniforms\.uOrthoEyeDz\.value = free3d \? 0 : orthoEyeDz;/);
});

test('ring „Halo”: RTE względem oka kamery ringu + uOrthoEyeDz w passie ortho = rzut Core3D.cameraOrtho (z pochyleniem i bez)', async () => {
  // Zgłoszenie usera 2026-12-03 („ring rozjeżdża się z planetą po drugiej stronie”, „pozostałości kamery GTA style”):
  // passy ortho (FG, ringTilt) mają oko na wysokości ORTHO_CAM_Z, a ring liczy położenia względem oka swojej kamery
  // perspektywy — bez poprawki ścięcie pochylenia przesuwało bryły o (ORTHO_CAM_Z − h) · sin.
  const { tiltProjection } = await import('../src/3d/core3d.js');
  const { readFileSync } = await import('node:fs');
  const tsl = readFileSync(new URL('../src/3d/haloRing/haloRingTSL.js', import.meta.url), 'utf8');
  assert.match(tsl, /const ortho = cameraProjectionMatrix\.element\(int\(3\)\)\.w;/);
  assert.match(tsl, /haloProjectRel: \(rel\) => haloProjectRelEye\(rel, U\.uOrthoEyeDz \|\| null\)/);
  const ORTHO_Z = 150000;
  for (const tilt of [0, (40 * Math.PI) / 180]) {
    for (const roll of [0, 0.7]) {
      const cx = 6.2e6, cy = -5.0e6, h = 41000, hw = 30000, hh = 17000;
      const pass = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.1, 400000);
      pass.position.set(cx, cy, ORTHO_Z);
      pass.rotation.z = -roll;
      pass.updateProjectionMatrix();
      pass.updateMatrixWorld(true);
      if (tilt) tiltProjection(pass, tilt, ORTHO_Z);
      const ringEye = new THREE.PerspectiveCamera(35, hw / hh, 100, 500000);
      ringEye.position.set(cx, cy, h);
      ringEye.up.set(Math.sin(roll), Math.cos(roll), 0);
      ringEye.lookAt(cx, cy, 0);
      ringEye.updateMatrixWorld(true);
      for (const P of [[cx + 12000, cy - 9000, 3000], [cx - 25000, cy + 4000, -2800], [cx, cy, 0]]) {
        const want = new THREE.Vector3(...P).applyMatrix4(pass.matrixWorldInverse).applyMatrix4(pass.projectionMatrix);
        // shader: widok = obrót kamery passa · (P − oko ringu) + (0, 0, uOrthoEyeDz · P[3][3])
        const rel = new THREE.Vector3(P[0] - ringEye.position.x, P[1] - ringEye.position.y, P[2] - ringEye.position.z);
        const view = new THREE.Vector4(rel.x, rel.y, rel.z, 0).applyMatrix4(pass.matrixWorldInverse);
        const dz = ringEye.position.z - pass.position.z;
        const v = new THREE.Vector4(view.x, view.y, view.z + dz * pass.projectionMatrix.elements[15], 1).applyMatrix4(pass.projectionMatrix);
        assert.ok(Math.abs(v.x / v.w - want.x) < 1e-9 && Math.abs(v.y / v.w - want.y) < 1e-9 && Math.abs(v.z / v.w - want.z) < 1e-9,
          `tilt ${tilt.toFixed(2)}, roll ${roll}: ${v.x / v.w}, ${v.y / v.w} ≠ ${want.x}, ${want.y}`);
      }
    }
  }
});
