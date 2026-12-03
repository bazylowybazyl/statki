// Efekty pod kamerą pochyloną (audyt 2026-12-03, docs/AUDYT-efekty-kamera-pochylona-2026-12-03.md, etap 1):
// promień piksela w kamerze pochylonej nie jest osią kamery z góry — marsz gazu wybuchów (gasVolume.js `_rayView`, kierunek
// i oko z macierzy rzutu) i plazmy warpa (warpPlume3D.js, `tiltViewDir`) idą wzdłuż promienia ścięcia; połówki gazu
// przestrzeni (z −20 / 200) przesunięte w scenie o z · tk (`tiltPlaneShift`) leżą w kadrze na płaszczyźnie gry.
// Bez pochylenia wszystko jak dawniej (macierze zero w wyrazach ścięcia — gałąź dawnego promienia).
// node --test tests/efektyKameraPochylona.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { tiltViewDir } from '../src/render/viewRoll.js';
import { tiltPlaneShift, SPACE_GAS_Z } from '../src/3d/spaceGas/spaceGasLayer.js';
import { billboard3DUniforms } from '../src/3d/tsl/billboard3D.js';

const DEG = Math.PI / 180;
const near = (a, b, eps) => Math.abs(a - b) <= eps;

async function core3dWithCameras(W, H) {
  const { Core3D } = await import('../src/3d/core3d.js');
  Core3D.isInitialized = true;
  Core3D.width = W;
  Core3D.height = H;
  Core3D.cameraOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400000);
  Core3D.cameraPersp = new THREE.PerspectiveCamera(35, W / H, 100, 500000);
  return Core3D;
}

// Lustro `_rayView` (gasVolume.js): kolumny macierzy rzutu (three: kolumnowo) → kierunek ortho w przestrzeni widoku
// i oko perspektywy (E.y = −P'[3].y / P'[1].y).
function rayViewCpu(P) {
  const e = P.elements;
  const c1y = e[5], s2y = e[9], s3y = e[13];
  const ortho = e[15] > 0.5;
  const dir = s2y !== 0 ? new THREE.Vector3(0, s2y, -c1y).normalize() : new THREE.Vector3(0, 0, -1);
  const eyeY = s3y !== 0 ? -s3y / c1y : 0;
  return { ortho, dir, eyeY };
}

const _p = new THREE.Vector3();
const pix = (camera, v) => _p.copy(v).project(camera).clone();

test('tiltViewDir = przód kwadów efektów Core3D; bez pochylenia (0, 0, −1)', async () => {
  const Core3D = await core3dWithCameras(1600, 900);
  try {
    assert.deepEqual(tiltViewDir({ tilt: 0 }), { x: 0, y: 0, z: -1 });
    assert.deepEqual(tiltViewDir(null), { x: 0, y: 0, z: -1 });
    for (const roll of [0, 0.9, -2.1]) {
      const cam = { x: 4_000_000, y: -2_500_000, zoom: 0.4, roll, tilt: 40 * DEG };
      Core3D.syncCamera(cam);
      const d = tiltViewDir(cam);
      const f = billboard3DUniforms.uCamFwd.value;
      assert.ok(near(d.x, f.x, 1e-12) && near(d.y, f.y, 1e-12) && near(d.z, f.z, 1e-12), `roll ${roll}: ${JSON.stringify(d)} ≠ ${f.toArray()}`);
    }
    Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });
  } finally {
    Core3D.isInitialized = false;
  }
});

test('promień gazu z macierzy rzutu: ortho — kierunek ścięcia (piksel stoi), perspektywa — oko przesunięte; z góry dawny', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  try {
    for (const roll of [0, 0.7]) {
      const cam = { x: 3_000_000, y: 1_000_000, zoom: 0.5, roll, tilt: 40 * DEG };
      Core3D.syncCamera(cam);
      const O = Core3D.cameraOrtho, Pp = Core3D.cameraPersp;
      O.updateMatrixWorld(); Pp.updateMatrixWorld();
      // ORTHO: kierunek widoku → świat (obrót kamery); punkt przesunięty wzdłuż niego ma ten sam piksel
      const ro = rayViewCpu(O.projectionMatrix);
      assert.ok(ro.ortho);
      const dW = ro.dir.clone().transformDirection(O.matrixWorld);
      const t = tiltViewDir(cam);
      assert.ok(near(dW.x, t.x, 1e-9) && near(dW.y, t.y, 1e-9) && near(dW.z, t.z, 1e-9), `ortho: ${dW.toArray()} ≠ ${JSON.stringify(t)}`);
      const base = new THREE.Vector3(cam.x + 700, -cam.y + 300, 40);
      const a = pix(O, base), b = pix(O, base.clone().addScaledVector(dW, 900));
      assert.ok(near(a.x, b.x, 1e-6) && near(a.y, b.y, 1e-6), 'ortho: promień nie zmienia piksela');
      // dawny promień (pion) przy pochyleniu zmienia piksel — to był błąd (gaz z góry naklejony na dno domeny)
      const c = pix(O, base.clone().add(new THREE.Vector3(0, 0, -900)));
      assert.ok(Math.abs(c.y - a.y) * H / 2 > 100, 'pion przy pochyleniu przesuwa piksel');
      // PERSPEKTYWA: oko E w przestrzeni widoku (0, E.y, 0); punkty E + k · (v − E) mają ten sam piksel
      const rp = rayViewCpu(Pp.projectionMatrix);
      assert.ok(!rp.ortho && rp.eyeY < 0, `oko perspektywy przesunięte w dół kadru: ${rp.eyeY}`);
      const vView = new THREE.Vector3(500, -200, -9000);
      const E = new THREE.Vector3(0, rp.eyeY, 0);
      const toWorld = (v) => v.clone().applyMatrix4(Pp.matrixWorld);
      const p1 = pix(Pp, toWorld(vView));
      const p2 = pix(Pp, toWorld(E.clone().add(vView.clone().sub(E).multiplyScalar(1.6))));
      assert.ok(near(p1.x, p2.x, 1e-6) && near(p1.y, p2.y, 1e-6), `perspektywa: ${p1.toArray()} ≠ ${p2.toArray()}`);
    }
    // bez pochylenia: wyrazy ścięcia DOKŁADNIE zero — shader bierze dawny promień (0, 0, −1) / od kamery przez piksel
    Core3D.syncCamera({ x: 100, y: 200, zoom: 0.8, roll: 0.4 });
    const eo = Core3D.cameraOrtho.projectionMatrix.elements, ep = Core3D.cameraPersp.projectionMatrix.elements;
    for (const v of [eo[9], eo[13], ep[9], ep[13]]) assert.ok(v === 0, `wyraz ścięcia ${v}`);   // ±0 — abs(…) > 0 fałsz
    assert.deepEqual(rayViewCpu(Core3D.cameraOrtho.projectionMatrix).dir.toArray(), [0, 0, -1]);
  } finally {
    Core3D.isInitialized = false;
  }
});

test('gaz przestrzeni: połówki przesunięte o z · tk leżą w kadrze na płaszczyźnie gry; z góry i w kamerach 3D bez przesunięcia', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  try {
    assert.deepEqual(tiltPlaneShift(0, 0.5, false), { x: 0, y: 0 });
    assert.deepEqual(tiltPlaneShift(40 * DEG, 0.5, true), { x: 0, y: 0 });
    for (const roll of [0, 1.1]) {
      const cam = { x: 1_600_000, y: 300_000, zoom: 0.3, roll, tilt: 40 * DEG };
      Core3D.syncCamera(cam);
      const O = Core3D.cameraOrtho;
      O.updateMatrixWorld();
      const tk = tiltPlaneShift(cam.tilt, roll, false);
      for (const z of [SPACE_GAS_Z.lower, SPACE_GAS_Z.upper, 40]) {
        const P0 = new THREE.Vector3(cam.x - 1200, -cam.y + 800, 0);
        const Pz = new THREE.Vector3(P0.x + z * tk.x, P0.y + z * tk.y, z);
        const a = pix(O, P0), b = pix(O, Pz);
        assert.ok(near(a.x * W / 2, b.x * W / 2, 1e-4) && near(a.y * H / 2, b.y * H / 2, 1e-4), `roll ${roll}, z ${z}: ${a.toArray()} ≠ ${b.toArray()}`);
        // bez przesunięcia górna połowa wisiała w kadrze 0,64 · z · zoom px wyżej
        if (z === SPACE_GAS_Z.upper) {
          const c = pix(O, new THREE.Vector3(P0.x, P0.y, z));
          const dpx = Math.hypot((c.x - a.x) * W / 2, (c.y - a.y) * H / 2);
          assert.ok(near(dpx, z * Math.sin(cam.tilt) * cam.zoom, 0.01), `dawne przesunięcie ${dpx} px`);
        }
      }
    }
    Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });
  } finally {
    Core3D.isInitialized = false;
  }
});

test('z warstwy → z obrazu (tiltLayerShift): Core3D ustawia tk = −tg·(sin r, cos r), punkt warstwy w kadrze na z obrazu; z góry 0', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  const { tiltLayerK } = await import('../src/3d/tsl/billboard3D.js');
  try {
    for (const roll of [0, 0.8]) {
      const cam = { x: 2_000_000, y: -700_000, zoom: 0.6, roll, tilt: 40 * DEG };
      Core3D.syncCamera(cam);
      const O = Core3D.cameraOrtho;
      O.updateMatrixWorld();
      const tk = tiltLayerK();
      const ref = tiltPlaneShift(cam.tilt, roll, false);
      assert.ok(near(tk.x, ref.x, 1e-12) && near(tk.y, ref.y, 1e-12), `tk ${JSON.stringify(tk)} ≠ ${JSON.stringify(ref)}`);
      // efekt w warstwie 44 nad rakietą na wysokości 70: obraz = punkt na z 70
      const zL = 44 + 70, zI = 70, dz = zL - zI;
      const X = cam.x + 300, Y = -cam.y - 500;
      const a = pix(O, new THREE.Vector3(X + dz * tk.x, Y + dz * tk.y, zL));
      const b = pix(O, new THREE.Vector3(X, Y, zI));
      assert.ok(near(a.x * W / 2, b.x * W / 2, 1e-4) && near(a.y * H / 2, b.y * H / 2, 1e-4), `roll ${roll}: ${a.toArray()} ≠ ${b.toArray()}`);
    }
    Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });
    assert.deepEqual(tiltLayerK(), { x: 0, y: 0 }, 'z góry tk = 0');
  } finally {
    Core3D.isInitialized = false;
  }
});

test('kwady do kamery przy pochyleniu: róg wzdłuż promienia do z środka — w kadrze ten sam, głębia płaska; z góry i w 3D bez zmian', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  try {
    const U = billboard3DUniforms;
    const cam = { x: 900_000, y: 400_000, zoom: 0.7, roll: 0.5, tilt: 40 * DEG };
    Core3D.syncCamera(cam);
    const O = Core3D.cameraOrtho;
    O.updateMatrixWorld();
    assert.ok(near(U.uTiltFlat.value, 1 / Math.cos(cam.tilt), 1e-12));
    const C = new THREE.Vector3(cam.x - 200, -cam.y + 100, 15);
    for (const [ox, oy] of [[120, 0], [0, 120], [-80, 60]]) {
      const bill = U.uCamRight.value.clone().multiplyScalar(ox).add(U.uCamUp.value.clone().multiplyScalar(oy));
      const flat = bill.clone().addScaledVector(U.uCamFwd.value, bill.z * U.uTiltFlat.value);
      assert.ok(Math.abs(flat.z) < 1e-9, `głębia płaska: ${flat.z}`);
      const a = pix(O, C.clone().add(bill)), b = pix(O, C.clone().add(flat));
      assert.ok(near(a.x * W / 2, b.x * W / 2, 1e-4) && near(a.y * H / 2, b.y * H / 2, 1e-4), 'ten sam piksel');
    }
    Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });
    assert.equal(U.uTiltFlat.value, 0, 'z góry 0');
  } finally {
    Core3D.isInitialized = false;
  }
});
