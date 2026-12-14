// Niebo nieruchome w jednym świecie 3D (nowa gra `gra.html`, `Core3D.jedenSwiat`; uwaga użytkownika 2026-12-14: „Ruszający
// się skybox — to pozostałość po 2D / izometrycznej wersji.”): macierz świat → niebo stała, obraz nieba zależy tylko od
// orientacji kamery. Bez flagi — dawna ścieżka (obrót z drogi statku) bez zmian (tests/skyScroll, tests/skySphere).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { createSkySphereUniforms } from '../src/3d/skySphere.tsl.js';
import {
  createSkyScroll, createSkyTrack, skyWorldMatrix, skyFixedWorldMatrix, skyDirAtPixel
} from '../src/3d/skyScroll.js';

const tex = () => {
  const t = new THREE.DataTexture(new Uint8Array(8).fill(20), 2, 1);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};
const cacheTex = () => new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }).texture;

/** Egzemplarz SkySphere na atrapach (wzór tests/skySphere.test.mjs: makeSky). */
async function makeSky(core) {
  const { SkySphere } = await import('../src/3d/sky3D.js');
  const S = Object.create(SkySphere);
  Object.assign(S, {
    active: true, core, U: createSkySphereUniforms(tex(), cacheTex()), flat: { visible: false, material: null }, stars: { visible: false },
    scroll: createSkyScroll(), leadTrack: createSkyTrack(), leadW: 0, viewM: new Float64Array(9), prevViewM: new Float64Array(9),
    hasPrevView: false, frameAngle: 0, split: false, cam2: null, scroll2: createSkyScroll(), viewM2: new Float64Array(9),
    _dA: new Float64Array(2), _dB: new Float64Array(2), cacheStats: { renders: 0, reused: 0, direct: 0, fast: 0, split: 0 },
    cacheM: new Float64Array(9), cacheValid: false, cacheFine: -1, cacheTexVersion: -1, texture: null,
    _clockHas: false, _clockLast: 0, fixedWorldM: null, fixedScroll: null, updates: 0
  });
  return S;
}

/** Macierz świat → niebo z uniformu (Matrix3 three trzyma kolumnami) → wierszami. */
const worldMatOf = (S) => {
  const e = S.U.worldMat.value.elements;
  const m = new Float64Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[r * 3 + c] = e[c * 3 + r];
  return m;
};

/** Droga statku: zwykły lot, dopalacz, skok o 1 mln j. (warp 250 tys. j/s), teleport, fregata zwiadu przy sterach. */
function lec(S, cam) {
  const out = [];
  let x = 1.2e6, y = -3.4e5, t = 0;
  const krok = (v, kat, n, extra = {}) => {
    for (let i = 0; i < n; i++) {
      x += Math.cos(kat) * v / 60; y += Math.sin(kat) * v / 60; t += 1 / 60;
      S.update(1 / 60, cam, { x, y }, v, 0.8, false, extra.lead || null, null, t);
      out.push(worldMatOf(S));
    }
  };
  krok(500, 0.3, 120);                                   // zwykły lot
  krok(1500, 1.1, 120);                                  // dopalacz
  krok(250000, -0.4, 240);                               // skok: 4 s × 250 tys. j/s = 1 mln j.
  x += 3e6; y -= 2e6; krok(500, 2.0, 30);                // teleport (cięcie tropiciela)
  krok(500, 2.0, 60, { lead: { x: x + 9000, y: y - 4000, v: 800, w: 1 } });   // kamera prowadzi fregatę zwiadu
  return out;
}

test('jeden świat: żadna droga okrętu nie zmienia macierzy nieba — stała = orientacja startowa (kadr startu jak dotąd)', async () => {
  const core = { jedenSwiat: true, pxScale: 1, composerTarget: { height: 1080 }, viewZoom: (c) => c.zoom };
  const S = await makeSky(core);
  const cam = { x: 0, y: 0, zoom: 1, roll: 0 };
  const start = skyWorldMatrix(createSkyScroll(), new Float64Array(9));
  const fixed = skyFixedWorldMatrix(new Float64Array(9));
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(start[i] - fixed[i]) < 1e-12, 'stała = dzisiejsza orientacja startowa');
  const mats = lec(S, cam);
  assert.ok(mats.length > 500);
  for (const m of mats) for (let i = 0; i < 9; i++) assert.ok(Math.abs(m[i] - fixed[i]) < 1e-6, `element ${i}: ${m[i]} vs ${fixed[i]}`);
  // tempo, droga nieba (warstwa mid), smuga i gaśnięcie drobnych gwiazd — zero / pełne
  assert.equal(S.speedCss, 0);
  assert.equal(S.streakPx, 0);
  assert.equal(S.scroll.driveX, 0);
  assert.equal(S.scroll.driveY, 0);
  assert.equal(S.U.fineGain.value, 1);
  assert.equal(S.U.streakLen.value, 0);
  assert.equal(S.scroll.turned, 0, 'stan obrotu nie ruszył');
});

test('bez flagi (dema, inne strony) ta sama droga dalej obraca niebo — dawna ścieżka', async () => {
  const core = { pxScale: 1, composerTarget: { height: 1080 }, viewZoom: (c) => c.zoom };
  const S = await makeSky(core);
  const mats = lec(S, { x: 0, y: 0, zoom: 1, roll: 0 });
  const a = mats[0], b = mats[mats.length - 1];
  let d = 0;
  for (let i = 0; i < 9; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
  assert.ok(d > 0.1, `niebo obrócone o drogę (różnica ${d})`);
});

const quat = (ax, ay, az, ang) => {
  const l = Math.sqrt(ax * ax + ay * ay + az * az), s = Math.sin(ang / 2) / l;
  return [ax * s, ay * s, az * s, Math.cos(ang / 2)];
};
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
];
const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

test('ten sam kwaternion kamery = ten sam kierunek nieba w tym samym pikselu (przed lotem i po skoku o 1 mln j.)', async () => {
  const core = { jedenSwiat: true, pxScale: 1, composerTarget: { height: 1080 }, viewZoom: (c) => c.zoom };
  const S = await makeSky(core);
  const cam = { x: 0, y: 0, zoom: 1, roll: 0 };
  S.update(1 / 60, cam, { x: 0, y: 0 }, 0, 1, false, null, null, 0);
  const m0 = worldMatOf(S);
  lec(S, cam);
  const m1 = worldMatOf(S);
  // kamera pochylona 40° od pionu, obrócona w azymucie (stan zablokowany nowej gry — src/gra/kamera.js)
  const q = qmul(quat(0, 0, 1, 0.7), quat(1, 0, 0, 40 * Math.PI / 180));
  const a = new Float64Array(3), b = new Float64Array(3);
  for (const [px, py] of [[0, 0], [960, 540], [1919, 1079], [123, 987]]) {
    skyDirAtPixel(m0, q, 58, 1920, 1080, px, py, a);
    skyDirAtPixel(m1, q, 58, 1920, 1080, px, py, b);
    assert.ok(ang(a, b) < 1e-6, `piksel (${px}, ${py}): ${ang(a, b)} rad`);
  }
});

test('obrót kamery o kąt obraca niebo o ten sam kąt (izometria: kąty między pikselami zachowane)', () => {
  const W = skyFixedWorldMatrix(new Float64Array(9));
  const q0 = qmul(quat(0, 0, 1, -1.2), quat(1, 0, 0, 0.6));
  const a = new Float64Array(3), b = new Float64Array(3), c = new Float64Array(3);
  for (const th of [0.01, 0.2, 1.0, 2.5]) {
    // obrót wokół własnej osi „góra” kamery (yaw kamery): środek kadru przesuwa się na niebie dokładnie o kąt
    const q1 = qmul(q0, quat(0, 1, 0, th));
    skyDirAtPixel(W, q0, 58, 1920, 1080, 959.5, 539.5, a);
    skyDirAtPixel(W, q1, 58, 1920, 1080, 959.5, 539.5, b);
    assert.ok(Math.abs(ang(a, b) - th) < 1e-9, `yaw ${th}: ${ang(a, b)}`);
    // dowolna oś świata: kąt między kierunkiem nieba w pikselu przed i po = kąt między promieniami świata (obrót sztywny)
    const r = quat(0.3, -0.5, 0.8, th);
    const q2 = qmul(r, q0);
    const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    for (const [px, py] of [[0, 0], [1500, 200], [700, 1000]]) {
      skyDirAtPixel(W, q0, 58, 1920, 1080, px, py, a);
      skyDirAtPixel(W, q2, 58, 1920, 1080, px, py, b);
      const wa = skyDirAtPixel(I, q0, 58, 1920, 1080, px, py, new Float64Array(3));
      skyDirAtPixel(I, q2, 58, 1920, 1080, px, py, c);
      assert.ok(Math.abs(ang(a, b) - ang(wa, c)) < 1e-9, `oś dowolna ${th}, piksel (${px}, ${py})`);
    }
  }
});

test('GameStars (płaskie warstwy z paralaksą) wyłączone w jednym świecie; jeden świat wymusza niebo-sferę', () => {
  const src = readFileSync(new URL('../src/3d/planet3d.assets.js', import.meta.url), 'utf8');
  const i = src.indexOf('const StarSystem');
  const upd = src.slice(src.indexOf('update: function', i), src.indexOf('update: function', i) + 900);
  assert.match(upd, /!Core3D\.isFreePerspectiveCamera\(gameCamera\) && !jedenSwiatOn\(\)/);
  const sky = readFileSync(new URL('../src/3d/sky3D.js', import.meta.url), 'utf8');
  assert.match(sky, /this\.mode = core\.jedenSwiat === true \? 'sfera'/);
  assert.match(sky, /if \(core\.jedenSwiat === true && !this\.ruchAB\) \{ this\._updateFixed\(cam, f\); return; \}/);
});
