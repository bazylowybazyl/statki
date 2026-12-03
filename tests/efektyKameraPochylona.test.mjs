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

// ── Etap 3 audytu: refrakcja i gorące powietrze (rzut własny w px / UV kadru) ──────────────────────────────────────
// Piksel NDC → px bufora (x od lewej, y od GÓRY) i px sceny względem środka (y w górę).
const ndcToPx = (n, W, H) => ({ x: (n.x + 1) * W / 2, y: (1 - n.y) * H / 2 });

test('źródła refrakcji (distortion.js) przy pochyleniu: środek = piksel three (także z wysokością), fala — elipsa na płaszczyźnie gry; z góry dawne liczby', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  const { DistortionField, distortionOffsetCpu, DISTORT_HEADER, DISTORT_STRIDE } = await import('../src/3d/fx/distortion.js');
  try {
    for (const roll of [0, 0.7]) {
      const cam = { x: 3_000_000, y: -1_200_000, zoom: 0.6, roll, tilt: 40 * DEG };
      Core3D.syncCamera(cam);
      const O = Core3D.cameraOrtho;
      O.updateMatrixWorld();
      const ct = Math.cos(cam.tilt);
      const toPx = (gx, gy, gz) => ndcToPx(pix(O, new THREE.Vector3(gx, -gy, gz)), W, H);
      const gx = cam.x + 350, gy = cam.y - 220;   // świat gry (y w dół)
      const R = 300, w = 60, S = 10;
      const F = new DistortionField();
      F.begin();
      assert.ok(F.shock(gx, gy, R, w, S, 0.35));
      assert.ok(F.implode(gx - 200, gy + 150, 200, 8, 0.35, 70));   // źródło na wysokości 70 (np. pokład reaktora)
      assert.equal(F.commit(cam.x, cam.y, cam.zoom, W, H, 0, 1, roll, cam.tilt), 2);
      const A = F.array;
      // środki źródeł = piksel three (px sceny względem środka bufora, y w górę)
      for (const [k, x, y, z] of [[0, gx, gy, 0], [1, gx - 200, gy + 150, 70]]) {
        const n = pix(O, new THREE.Vector3(x, -y, z));
        const b = DISTORT_HEADER + k * DISTORT_STRIDE;
        assert.ok(near(A[b].x, n.x * W / 2, 1e-4) && near(A[b].y, n.y * H / 2, 1e-4),
          `roll ${roll}, źródło ${k}: (${A[b].x}, ${A[b].y}) ≠ (${n.x * W / 2}, ${n.y * H / 2})`);
      }
      assert.ok(near(1 + A[0].w, 1 / ct, 1e-12) && near(1 - A[1].w, ct, 1e-12), 'nagłówek: 1 / cos − 1 i 1 − cos');
      // kształt fali: front = okrąg R na płaszczyźnie gry (w kadrze elipsa), przesunięcie wzdłuż RZUTU promienia
      // płaszczyzny, długość = szczyt profilu × długość rzutu jednostkowego promienia, antysymetria wokół frontu
      F.begin();
      F.shock(gx, gy, R, w, S, 0.35);
      F.commit(cam.x, cam.y, cam.zoom, W, H, 0, 1, roll, cam.tilt);
      const xm = 0.71;
      const peak = S * 2.33 * xm * Math.exp(-xm * xm);
      const p0 = toPx(gx, gy, 0);
      for (const th of [0, 0.6, Math.PI / 2, 2.4, -1.1]) {
        const ux = Math.cos(th), uy = Math.sin(th);
        const at = (r) => { const q = toPx(gx + ux * r, gy + uy * r, 0); return { ...distortionOffsetCpu(F, q.x, q.y) }; };
        const p1 = toPx(gx + ux * 100, gy + uy * 100, 0);
        let ex = p1.x - p0.x, ey = -(p1.y - p0.y);   // rzut promienia w px sceny (y w górę)
        const el = Math.hypot(ex, ey);
        ex /= el; ey /= el;
        const front = at(R);
        assert.ok(Math.hypot(front.x, front.y) < 1e-6 * S, `roll ${roll}, θ ${th}: na froncie (okrąg płaszczyzny) zero — ${front.x}, ${front.y}`);
        const out = at(R + xm * w), inn = at(R - xm * w);
        const mag = Math.hypot(out.x, out.y);
        assert.ok(near(out.x / mag, ex, 1e-6) && near(out.y / mag, ey, 1e-6), `roll ${roll}, θ ${th}: przesunięcie wzdłuż rzutu promienia`);
        assert.ok(near(mag, peak * el / (100 * cam.zoom), 1e-6 * peak), `roll ${roll}, θ ${th}: długość ${mag} ≠ ${peak * el / (100 * cam.zoom)}`);
        assert.ok(near(inn.x, -out.x, 1e-6) && near(inn.y, -out.y, 1e-6), `roll ${roll}, θ ${th}: antysymetria`);
      }
      if (roll === 0) {
        // dawny okrąg w kadrze (R · zoom px w pionie) nie jest frontem — pion płaszczyzny jest dłuższy o 1 / cos
        const o = distortionOffsetCpu(F, p0.x, p0.y - R * cam.zoom);
        assert.ok(Math.abs(o.y) > 0.5, `okrąg ekranu ≠ front (${o.y})`);
      }
    }
    // Z GÓRY: tilt 0 = dawne wywołanie (bez argumentu) co do bitu, nagłówek w = 0, wysokość źródła bez znaczenia
    const fill = (F, z) => {
      F.begin();
      F.shock(6_000_100, -2_000_050, 400, 60, 12, 0.35, z);
      F.heat(5_999_900, -1_999_950, 150, 3, 1, 0.5, 2.5, 0, 7, 1, z);
      F.bubble(6_000_040, -2_000_010, 90, 40, 20, 0.3, -1, 1.4, 0.2, z);
    };
    const F0 = new DistortionField(), F1 = new DistortionField();
    fill(F0, 0); fill(F1, 85);
    F0.commit(6_000_000, -2_000_000, 0.5, 1920, 1080, 12.5, 1, 0.4);
    F1.commit(6_000_000, -2_000_000, 0.5, 1920, 1080, 12.5, 1, 0.4, 0);
    assert.deepEqual(F1.array.map((v) => v.toArray()), F0.array.map((v) => v.toArray()));
    assert.equal(F0.array[0].w, 0);
    assert.equal(F0.array[1].w, 0);
    const rc = Math.cos(0.4), rs = Math.sin(0.4), wx = 100, wy = -50;
    assert.equal(F0.array[DISTORT_HEADER].y, -(-rs * wx + rc * wy) * 0.5, 'dawny wzór px (y w górę)');
    const a = { ...distortionOffsetCpu(F0, 960 + 50, 540 - 25) };
    const b = { ...distortionOffsetCpu(F1, 960 + 50, 540 - 25) };
    assert.deepEqual(b, a);
    Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });
  } finally {
    Core3D.isInitialized = false;
  }
});

test('gorące powietrze „uber” przy pochyleniu: dysza = piksel three (z osią dzwonu), stożek na płaszczyźnie (wzdłuż / w poprzek jak w świecie), kafle go obejmują; z góry dawne liczby', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  const { MAX_HEAT_HAZE_SOURCES, HEAT_TILE_PX, HEAT_TILE_CAP, createPostUniforms, heatHazeTileMask } = await import('../src/3d/tsl/postGry.js');
  const fakeFor = (cam) => Object.assign(Object.create(Core3D), {
    isInitialized: true, width: W, height: H, cameraOrtho: {},
    heatHazeSources: new Float32Array(MAX_HEAT_HAZE_SOURCES * 4), heatHazeDirs: new Float32Array(MAX_HEAT_HAZE_SOURCES * 2),
    heatHazeCount: 0, heatHazeMaxSources: MAX_HEAT_HAZE_SOURCES, perfToggles: { heatHaze: true },
    activeCam1: cam, _postUniforms: createPostUniforms(), composerTarget: null
  });
  try {
    for (const roll of [0, 1.1]) {
      const cam = { x: 2_400_000, y: 900_000, zoom: 0.8, roll, tilt: 40 * DEG };
      Core3D.syncCamera(cam);
      const O = Core3D.cameraOrtho;
      O.updateMatrixWorld();
      const ct = Math.cos(cam.tilt);
      const fake = fakeFor(cam);
      // dysza w scenie (Y = −y gry) na osi dzwonu z = 29 (flagowiec, górny rząd), wydech (0,6; −0,8) w scenie
      const sx = cam.x + 260, sy = -cam.y + 140, sz = 29, R = 20, dX = 0.6, dY = -0.8;
      assert.equal(fake.pushHeatHazeWorld(sx, sy, sz, R, 1, dX, dY), true);
      const S = fake.heatHazeSources, D = fake.heatHazeDirs;
      const n0 = pix(O, new THREE.Vector3(sx, sy, sz));
      assert.ok(near(S[0], (n0.x + 1) / 2, 1e-6) && near(S[1], (n0.y + 1) / 2, 1e-6),
        `roll ${roll}: UV źródła (${S[0]}, ${S[1]}) ≠ three (${(n0.x + 1) / 2}, ${(n0.y + 1) / 2})`);
      assert.ok(near(fake.heatHazeTiltCos, ct, 1e-12));
      // stożek (lustro pętli „uber”): p = (uvGl − źródło) · (aspekt, 1) · (1, 1 / cos) → wzdłuż / w poprzek = świat / R
      const asp = W / H, rUv = S[2];
      for (const [L, C] of [[60, 0], [100, 25], [140, -30]]) {
        const P = new THREE.Vector3(sx + L * dX - C * dY, sy + L * dY + C * dX, sz);
        const n = pix(O, P);
        const px = ((n.x + 1) / 2 - S[0]) * asp, py = ((n.y + 1) / 2 - S[1]) / ct;
        const along = (px * D[0] + py * D[1]) / rUv;
        const across = (px * -D[1] + py * D[0]) / rUv;
        assert.ok(near(along, L / R, 1e-4) && near(across, C / R, 1e-4), `roll ${roll}, (${L}, ${C}): wzdłuż ${along}, w poprzek ${across}`);
      }
      // kafle: punkt osi stożka (3 R za wylotem) leży w kaflu z bitem źródła
      const tiles = new Uint32Array(HEAT_TILE_CAP);
      const nt = heatHazeTileMask(tiles, S, D, 1, asp, W, H, fake.heatHazeTiltCos);
      assert.ok(nt > 0);
      const q = ndcToPx(pix(O, new THREE.Vector3(sx + 3 * R * dX, sy + 3 * R * dY, sz)), W, H);
      const word = tiles[Math.floor(q.y / HEAT_TILE_PX) * Math.ceil(W / HEAT_TILE_PX) + Math.floor(q.x / HEAT_TILE_PX)];
      assert.equal(word & 1, 1, `roll ${roll}: kafel osi stożka bez bitu źródła`);
      // uniform „uber”: (cos, 1 / cos)
      fake._updatePostUniforms(true, fake.heatHazeCount, 0);
      const T = fake._postUniforms.uHeatTilt.value;
      assert.ok(near(T.x, ct, 1e-12) && near(T.y, 1 / ct, 1e-12), `uHeatTilt ${T.toArray()}`);
    }
    // Z GÓRY: dawny wzór UV (wysokość bez znaczenia), uHeatTilt = (1, 1)
    const cam0 = { x: 2_400_000, y: 900_000, zoom: 0.8 };
    const fake0 = fakeFor(cam0);
    assert.equal(fake0.pushHeatHazeWorld(cam0.x + 260, -cam0.y + 140, 29, 20, 1, 0.6, -0.8), true);
    assert.equal(fake0.pushHeatHazeWorld(cam0.x + 260, -cam0.y + 140, -4, 20, 1, 0.6, -0.8), true);
    const halfW = W / 2 / cam0.zoom, halfH = H / 2 / cam0.zoom;
    const u0 = Math.fround((cam0.x + 260 - (cam0.x - halfW)) / (2 * halfW));
    const v0 = Math.fround((-cam0.y + 140 - (-cam0.y - halfH)) / (2 * halfH));
    assert.deepEqual(Array.from(fake0.heatHazeSources.subarray(0, 2)), [u0, v0]);
    assert.deepEqual(Array.from(fake0.heatHazeSources.subarray(4, 6)), [u0, v0]);
    assert.equal(fake0.heatHazeTiltCos, 1);
    fake0._updatePostUniforms(true, fake0.heatHazeCount, 0);
    assert.deepEqual(fake0._postUniforms.uHeatTilt.value.toArray(), [1, 1]);
    Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });
  } finally {
    Core3D.isInitialized = false;
  }
});

test('soczewka bańki warpa na mgławicy (WarpNurt._commitSky): środek = piksel three płaszczyzny gry; z góry dawne liczby', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  const { WarpNurt } = await import('../src/3d/warp/warpNurt.js');
  const { WARP_SKY_BEND, clearWarpSkyBend } = await import('../src/3d/warp/skyBend.js');
  const prevTarget = Core3D.composerTarget;
  Core3D.composerTarget = { width: W, height: H };
  try {
    const lens = { x: 300, y: -180, angle: 0.3, a: 120, b: 80, amp: 5, front: 2 };   // względem kamery, osie gry
    const run = (cam) => {
      const self = Object.assign(Object.create(WarpNurt), {
        frame: { lens: { count: 1, items: [lens] } }, _roll: Number(cam.roll) || 0, _tilt: Number(cam.tilt) || 0,
        _lensPx: [{ x: 0, y: 0, ax: 1, ay: 0, a: 1, b: 1, amp: 0, front: 3 }]
      });
      self._commitSky({ cam }, cam.x, cam.y, cam.zoom);
      return WARP_SKY_BEND.array[1].clone();
    };
    for (const roll of [0, 0.9]) {
      const cam = { x: 1_500_000, y: -700_000, zoom: 0.7, roll, tilt: 40 * DEG };
      Core3D.syncCamera(cam);
      const O = Core3D.cameraOrtho;
      O.updateMatrixWorld();
      const d = run(cam);
      const q = ndcToPx(pix(O, new THREE.Vector3(cam.x + lens.x, -(cam.y + lens.y), 0)), W, H);
      assert.ok(near(d.x, q.x, 1e-4) && near(d.y, q.y, 1e-4), `roll ${roll}: (${d.x}, ${d.y}) ≠ three (${q.x}, ${q.y})`);
    }
    // z góry — dawny wzór
    const d0 = run({ x: 1_500_000, y: -700_000, zoom: 0.7 });
    assert.equal(d0.x, W * 0.5 + lens.x * 0.7);
    assert.equal(d0.y, H * 0.5 + lens.y * 0.7);
    Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });
  } finally {
    clearWarpSkyBend();
    Core3D.composerTarget = prevTarget;
    Core3D.isInitialized = false;
  }
});

test('pył kosmiczny (warstwa p = 1) pod kamerą pochyloną: piksel drobiny = piksel three punktu płaszczyzny pod nią (ścięcie tiltProjection, obrót kadru) — tam czyta światło; z góry G4.w = 0', async () => {
  const W = 1600, H = 900;
  const Core3D = await core3dWithCameras(W, H);
  const D = await import('../src/3d/dust/spaceDust.js');
  const T = D.SPACE_DUST_TUNE;
  const inst = D.buildDustInstances(T, 'ortho');
  const m = { x: 0, y: 0, fade: 0 };
  const s = { x: 0, y: 0, fade: 0 };
  try {
    for (const roll of [0, 0.8]) {
      const cam = { x: 2_000_000, y: -700_000, zoom: 0.6, roll, tilt: 40 * DEG };
      Core3D.syncCamera(cam);
      const O = Core3D.cameraOrtho;
      O.updateMatrixWorld();
      // widok jak w haku passa ortho (spaceDust3D.js _beforeOrtho): kamera passa w scenie, px na j., obrót z kamery three
      const view = { camX: O.position.x, camY: O.position.y, zoomPx: W / (O.right - O.left), halfW: W / 2, halfH: H / 2, roll: -O.rotation.z, tilt: cam.tilt, time: 1, vis: 1 };
      const u = D.writeDustUniforms(T, view, new Float32Array(D.dustUniformCount() * 4));
      assert.ok(near(u[19], Math.cos(cam.tilt), 1e-7));
      let n = 0;
      for (let i = 0; i < inst.count; i++) {
        const slot = inst.data[i * D.DUST_INSTANCE_STRIDE + 3];
        if (T.layers[slot >> 1].p !== 1) continue;
        D.dustMotePx(u, inst.data, i, T, m);
        D.dustMoteScreenPx(u, inst.data, i, T, s);
        // punkt płaszczyzny pod drobiną (shader: P = pos / zoom — światło siatki i dysz) w scenie, z = 0
        const c = pix(O, new THREE.Vector3(view.camX + m.x / view.zoomPx, view.camY + m.y / view.zoomPx, 0));
        assert.ok(near(s.x, c.x * W / 2, 2e-3) && near(s.y, c.y * H / 2, 2e-3), `roll ${roll}, drobina ${i}: (${s.x}, ${s.y}) ≠ (${c.x * W / 2}, ${c.y * H / 2})`);
        n++;
      }
      assert.ok(n > 200, `${n} drobin warstwy p = 1`);
    }
    Core3D.syncCamera({ x: 0, y: 0, zoom: 1 });
    assert.equal(D.writeDustUniforms(T, { zoomPx: 1, halfW: 800, halfH: 450 }, new Float32Array(D.dustUniformCount() * 4))[19], 0, 'z góry — gałąź pochylenia pominięta');
  } finally {
    Core3D.isInitialized = false;
  }
});
