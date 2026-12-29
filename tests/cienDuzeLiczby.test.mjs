// Cień Słońca przy dużych liczbach świata (nowa gra, skala układu ×10 — zgłoszenie 2026-12-14: czarne, pełzające plamy
// na płytach okrętu). three liczy współrzędne cienia jako `macierz cienia × positionWorld` we float32; przy okręcie
// ~65 mln j. od zera świata krok float32 to 8 j. `PassShadowNode` z `precyzyjny` (Core3D.jedenSwiat) liczy odczyt
// w układzie kamery: pozycja względem oka z positionView, macierz cienia × przesunięcie do oka złożona w double.
// Reguły `core3d` (mapa cienia słońca) i `naped-gry` („DUŻE LICZBY”); pomiar w grze: `gra-zrzuty.mjs --sceny cienOkretu`.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { PassShadowNode } from '../src/3d/core3d.js';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };

function zbuduj(shadowNode) {
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  renderer.shadowMap.enabled = true;
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  if (shadowNode) sun.shadow.shadowNode = shadowNode(sun);
  const scene = new THREE.Scene();
  scene.add(sun);
  const material = new THREE.MeshStandardNodeMaterial();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material);
  mesh.receiveShadow = true;
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material;
  b.scene = scene;
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = material;
  const lights = renderer.lighting.getNode(scene);
  lights.setLights([sun]);
  b.lightsNode = lights;
  b.build();
  return { fs: b.fragmentShader, sun };
}

test('PassShadowNode bez flagi = węzeł cienia three (dema, stara ścieżka — ten sam WGSL)', () => {
  const a = zbuduj(null).fs;
  const b = zbuduj((s) => new PassShadowNode(s)).fs;
  assert.equal(b, a);
  assert.doesNotMatch(b, /cienWzglKamery/);
});

test('PassShadowNode precyzyjny: odczyt cienia z pozycji względem kamery (positionView, obrót kamery), macierz złożona na CPU', () => {
  const { fs } = zbuduj((s) => new PassShadowNode(s, { precyzyjny: true }));
  assert.match(fs, /cienWzglKamery/);
  assert.match(fs, /cameraWorldMatrix/);
  assert.match(fs, /v_positionView/);
  // dawny odczyt zostaje w kodzie za uniformem `precyzja` (A/B narzędzi bez kompilacji): select TSL buduje się jako if / else
  assert.match(fs, /if \(/);
});

test('macierz względna = macierz cienia × przesunięcie do oka kamery (double), co render', () => {
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  const n = new PassShadowNode(sun, { precyzyjny: true });
  sun.shadow.matrix.makeScale(1 / 5600, 1 / 5600, 1 / 10000).setPosition(0.5, 0.5, 0.3);
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(63658379.25, -69909655.5, 4200);
  cam.updateMatrixWorld();
  const M = n.macierzWzgl;
  // wywołanie jak w three: UniformNode.update → onRenderUpdate(frame)
  M.update({ camera: cam });
  const p = new THREE.Vector3(63658412.125, -69909601.75, 180);
  const a = p.clone().applyMatrix4(sun.shadow.matrix);
  const b = p.clone().sub(cam.position).applyMatrix4(M.value);
  assert.ok(a.distanceTo(b) < 1e-9, `${a.toArray()} vs ${b.toArray()}`);
  assert.equal(n.precyzja.value, 1);
});

// LUSTRO BŁĘDU float32 (to, co liczy GPU): dawny odczyt S·p wobec nowego M·(p − C) dla odbiorcy przy kamerze.
const f = Math.fround;
function mulF32(m, v) {
  // kolejność jak w WGSL: suma kolumn × składowe (każde działanie z zaokrągleniem float32)
  const e = m.elements.map(f), o = [0, 0, 0, 0];
  for (let r = 0; r < 4; r++) {
    let s = f(e[r] * v[0]);
    s = f(s + f(e[4 + r] * v[1]));
    s = f(s + f(e[8 + r] * v[2]));
    s = f(s + f(e[12 + r] * v[3]));
    o[r] = s;
  }
  return o;
}
function bladOdczytu(skala) {
  // świat ×N: okręt ~6,4e6·N j. od zera świata; macierz cienia kadru ±2800 j., far 10 000 (planet3d.assets.js)
  const X = 6365838 * skala + 1234.567, Y = -6990966 * skala - 765.4321;
  const light = new THREE.OrthographicCamera(-2800, 2800, 2800, -2800, 1, 10000);
  light.position.set(X + 1700, Y - 1900, 3000);
  light.lookAt(X, Y, 0);
  light.updateMatrixWorld();
  const S = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1)
    .multiply(light.projectionMatrix).multiply(light.matrixWorldInverse);
  const C = new THREE.Vector3(X - 300, Y - 2400, 2600);
  const M = S.clone().multiply(new THREE.Matrix4().makeTranslation(C.x, C.y, C.z));
  let maxStary = 0, maxNowy = 0;
  for (let i = 0; i < 64; i++) {
    const p = [X + (i * 37.13) % 400 - 200, Y + (i * 91.7) % 600 - 300, 20 + (i * 13.3) % 60];
    const ok = new THREE.Vector3(...p).applyMatrix4(S);
    const stary = mulF32(S, [f(p[0]), f(p[1]), f(p[2]), 1]);
    const nowy = mulF32(M, [f(p[0] - C.x), f(p[1] - C.y), f(p[2] - C.z), 1]);
    // błąd w j. świata: x, y — × 5600 (kadr), z — × 10 000 (far)
    const d = (o) => Math.max(Math.abs(o[0] - ok.x) * 5600, Math.abs(o[1] - ok.y) * 5600, Math.abs(o[2] - ok.z) * 10000);
    maxStary = Math.max(maxStary, d(stary));
    maxNowy = Math.max(maxNowy, d(nowy));
  }
  return { maxStary, maxNowy };
}

test('lustro float32: dawny odczyt gubi j. przy ×10 (więcej niż bias 3 j.), odczyt względem kamery — setne j.', () => {
  const x1 = bladOdczytu(1), x10 = bladOdczytu(10);
  // bias −0,0003 × far 10 000 = 3 j. głębi (SUN_SHADOW_TUNE)
  assert.ok(x10.maxStary > 3, `×10 dawny ${x10.maxStary}`);
  assert.ok(x1.maxStary < x10.maxStary, `×1 ${x1.maxStary} < ×10 ${x10.maxStary}`);
  assert.ok(x10.maxNowy < 0.05, `×10 nowy ${x10.maxNowy}`);
  assert.ok(x1.maxNowy < 0.05, `×1 nowy ${x1.maxNowy}`);
});
