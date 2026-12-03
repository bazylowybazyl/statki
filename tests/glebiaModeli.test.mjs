// GŁĘBIA MODELI OKRĘTÓW W PASSACH GRY (2026-12-03, kamera pochylona — okręty z Blendera): near kamery ortho przysunięty
// do płaszczyzny gry w passach `ortho` / `tarcze` i głębia warstwy modeli liczona wprost (D0 + z · Dz) zamiast przez
// z widoku o wielkości 150 000 we float32 — src/3d/ships3d/modelSlabDepth.js, Core3D (ORTHO_GAME_NEAR).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

const ORTHO_Z = 150000;
const f32 = Math.fround;

function passCamera(zoom, near, tilt, tiltProjection, viewH = 1440) {
  const hh = viewH / 2 / zoom, hw = hh * (5120 / 1440);
  const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, near, 400000);
  cam.position.set(6.2e6, -5.0e6, ORTHO_Z);
  cam.coordinateSystem = THREE.WebGPUCoordinateSystem;   // jak w rendererze gry: głębia 0…1
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  if (tilt) tiltProjection(cam, tilt, ORTHO_Z);
  return cam;
}

// Liczba różnych wartości głębi (float32 — bufor głębi) na warstwie kadłuba [lo, hi] próbkowanej gęsto.
function slabSteps(depthOf, lo, hi, n = 200000) {
  let steps = 0, prev = NaN;
  for (let i = 0; i <= n; i++) {
    const d = f32(depthOf(lo + ((hi - lo) * i) / n));
    if (d !== prev) { steps++; prev = d; }
  }
  return steps;
}

test('near passów gry: kilkanaście wysokości kadru nad płaszczyzną, nie bliżej niż minimum, przy małym zoomie near = 1', async () => {
  const { orthoGameNear, ORTHO_GAME_NEAR, gameDepthFromSearch } = await import('../src/3d/core3d.js');
  const above = (zoom) => ORTHO_Z - orthoGameNear(1440 / zoom);
  assert.equal(above(1.5), ORTHO_GAME_NEAR.viewHeights * 960);
  assert.equal(above(3.2), ORTHO_GAME_NEAR.minHeight, 'największe zbliżenie: minimum');
  assert.equal(orthoGameNear(1440 / 0.05), 1, 'mały zoom: dawny near');
  assert.equal(orthoGameNear(NaN), 1);
  // monotonicznie: dalej od okrętów = near wyżej
  let prev = 0;
  for (const z of [3.2, 2, 1.5, 1, 0.5, 0.2, 0.1, 0.05, 0.02]) { const a = above(z); assert.ok(a >= prev); prev = a; }
  assert.deepEqual(gameDepthFromSearch('?a=1'), { near: true, exact: true });
  assert.deepEqual(gameDepthFromSearch('?statkiGlebia=0'), { near: false, exact: false });
  assert.deepEqual(gameDepthFromSearch('?statkiGlebia=wzor'), { near: false, exact: true });
});

test('głębia wprost = głębia z macierzy rzutu kamery passa (z pochyleniem, z góry, near szeroki i przysunięty)', async () => {
  const { tiltProjection, orthoGameNear } = await import('../src/3d/core3d.js');
  const { orthoDepthPlane } = await import('../src/3d/ships3d/modelSlabDepth.js');
  for (const tilt of [0, (40 * Math.PI) / 180]) {
    for (const zoom of [3.2, 1.5, 0.4]) {
      for (const near of [1, orthoGameNear(1440 / zoom)]) {
        const cam = passCamera(zoom, near, tilt, tiltProjection);
        const pl = orthoDepthPlane(cam);
        for (const P of [[6.2e6 + 300, -5.0e6 - 120, -10.4], [6.2e6 - 80, -5.0e6 + 40, -5.3], [6.2e6, -5.0e6, 0], [6.2e6 + 5, -5.0e6, 115]]) {
          const want = new THREE.Vector3(...P).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix).z;
          const got = pl.d0 + P[2] * pl.dz;
          // ścięcie pochylenia nie rusza wiersza z: głębia zależy tylko od z świata (odwzorowanie three liczy w double)
          assert.ok(Math.abs(got - want) < 1e-9, `tilt ${tilt} zoom ${zoom} near ${near}: ${got} ≠ ${want}`);
          assert.ok(got > 0 && got < 1);
        }
        assert.ok(pl.dz < 0, 'wyżej = bliżej kamery = mniejsza głębia');
      }
    }
  }
});

test('stopnie głębi na warstwie kadłuba: dawny wzór kilkaset, wprost z przysuniętym near — tysiące', async () => {
  const { tiltProjection, orthoGameNear } = await import('../src/3d/core3d.js');
  const { orthoDepthPlane, SLAB_HULL } = await import('../src/3d/ships3d/modelSlabDepth.js');
  const tilt = (40 * Math.PI) / 180;
  // DAWNY: z widoku (float32, wielkość ~150 000) + (z_warstwy − z świata), potem wiersz z macierzy rzutu we float32
  const wide = passCamera(1.5, 1, tilt, tiltProjection);
  const e = wide.projectionMatrix.elements;
  const p22 = f32(e[10]), p23 = f32(e[14]);
  const zw = 37.25;   // punkt kadłuba 37 j. nad płaszczyzną
  const zvF = f32(zw - ORTHO_Z);
  const old = slabSteps((zm) => f32(f32(p22 * f32(zvF + f32(f32(zm) - f32(zw)))) + p23), SLAB_HULL.lo, SLAB_HULL.hi);
  assert.ok(old < 700, `dawny wzór: ${old} stopni na warstwę`);
  // NOWY, near szeroki (sam wzór): ogranicza go bufor (głębia ~0,375)
  const plW = orthoDepthPlane(wide);
  const exactWide = slabSteps((zm) => f32(f32(plW.d0) + f32(f32(zm) * f32(plW.dz))), SLAB_HULL.lo, SLAB_HULL.hi);
  assert.ok(exactWide < 1000, `wzór wprost przy near = 1: ${exactWide}`);
  // NOWY, near przysunięty: kilka tysięcy stopni przy każdym zoomie bliskim okrętom
  for (const [zoom, min] of [[3.2, 8000], [1.5, 3500], [0.8, 1800]]) {
    const cam = passCamera(zoom, orthoGameNear(1440 / zoom), tilt, tiltProjection);
    const pl = orthoDepthPlane(cam);
    const d0 = f32(pl.d0), dz = f32(pl.dz);
    const steps = slabSteps((zm) => f32(d0 + f32(f32(zm) * dz)), SLAB_HULL.lo, SLAB_HULL.hi);
    assert.ok(steps >= min, `zoom ${zoom}: ${steps} stopni (oczekiwane ≥ ${min})`);
    // stopień głębi w wysokości Bellatora (201 j. w warstwie 5,1 j.) poniżej 1/8 piksela
    const stepModel = 201 / steps;
    assert.ok(stepModel * zoom < 0.125, `zoom ${zoom}: stopień ${stepModel.toFixed(4)} j. modelu`);
  }
});

test('kolejność warstw zostaje: kadłub pod strugą MAIN, wieże nad pokładem — także w głębi wprost', async () => {
  const { tiltProjection, orthoGameNear } = await import('../src/3d/core3d.js');
  const M = await import('../src/3d/ships3d/modelSlabDepth.js');
  const cam = passCamera(1.5, orthoGameNear(960), (40 * Math.PI) / 180, tiltProjection);
  const pl = M.orthoDepthPlane(cam);
  const d = (z) => f32(f32(pl.d0) + f32(f32(z) * f32(pl.dz)));
  // zwykły obiekt passa (efekt na z = −5, pocisk z = 14): głębia z macierzy we float32 — błąd do ~0,02 j.
  const e = cam.projectionMatrix.elements;
  const std = (z) => f32(f32(f32(e[10]) * f32(z - ORTHO_Z)) + f32(e[14]));
  assert.ok(d(M.SLAB_HULL.hi) > std(-5), 'struga MAIN (z = −5) przed kadłubem');
  assert.ok(d(M.SLAB_HULL.lo) < std(-11), 'skały PLAY (z ≤ −11) za kadłubem');
  assert.ok(d(M.SLAB_TURRET_ON_MODEL.lo) < d(M.SLAB_HULL.hi), 'wieże przed pokładem');
  assert.ok(d(M.SLAB_TURRET_ON_MODEL.hi) > std(0), 'wieże na modelu za skórami sprite\'ów (z = 0)');
  assert.ok(d(M.SLAB_TURRET_ON_SPRITE.hi) > std(14), 'wieże za pociskami i efektami (z = 14)');
});
