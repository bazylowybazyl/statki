import test from 'node:test';
import * as THREE from 'three/webgpu';
import { scenaPlanety } from '../dema/planeta-seamless/planeta.js';
import { POGODA, PODSTAWA, STROP, PIETRO_WYSOKIE } from '../dema/planeta-seamless/chmury.js';
import assert from 'node:assert/strict';
import { DRAIN_CODE_STEP, drainFlowEncode } from '../src/3d/planetGen/planetGenDrainage.js';
import { TAU, N, przygotujPole, probka, szum, pierscienie, zasieg } from '../dema/planeta-seamless/pole.js';

const w = 32, h = 16, R = 5675000;

test('wspólna atmosfera nad gruntem i na niebie buduje oba grafy WGSL bez GPU', () => {
  // Atrapa urządzenia jak w planetGenNear.test.mjs. Generujemy kod, bez init i rysowania.
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const { scena, ustaw } = scenaPlanety(p);
  assert.ok(PODSTAWA > 0 && STROP > PODSTAWA && PIETRO_WYSOKIE > STROP);
  const kamera = new THREE.PerspectiveCamera();
  const materialy = scena.children.map(o => o.material);
  assert.equal(materialy.length, 2);
  for (const obiekt of scena.children) {
    const b = renderer.backend.createNodeBuilder(obiekt, renderer);
    b.material = b.context.material = obiekt.material;
    b.scene = scena;
    b.camera = kamera;
    b.build();
    assert.match(b.fragmentShader, /texture_3d<f32>/);
    assert.match(b.fragmentShader, /textureSampleLevel/);
    assert.match(b.fragmentShader, /break;/);
    assert.doesNotMatch(b.fragmentShader, /NaN|Infinity|undefined/);
  }
  const slonce = new THREE.Vector3(1, 0, 0);
  assert.equal(new Set(POGODA.map(p => p.wagi.join(','))).size, POGODA.length);
  for (const [i, typ] of POGODA.entries()) {
    assert.equal(typ.wagi.reduce((sum, w) => sum + w, 0), i === 0 ? 0 : 1);
    ustaw(0, lat, 2, probka(p, 0, lat), slonce, 10, 1, i);
    scena.children.forEach((o, j) => assert.equal(o.material, materialy[j]));
  }
});
const d = { width: w, height: h, data: new Uint8Array(w * h * 4),
  heightM: new Int16Array(w * h).fill(210), temp: new Uint8Array(w * h), moist: new Uint8Array(w * h) };
d.heightM[8 * w + 5] = 4900;
d.heightM[8 * w + 13] = -3200;
const ujscie = 4 * (8 * w + w - 1);
d.data[ujscie] = 6 * DRAIN_CODE_STEP; // odcinek na wschód przez południk 0°
d.data[ujscie + 1] = drainFlowEncode(510);
const p = przygotujPole(d, R, 21);
const lat = Math.PI * 0.5 / h;
const prawie = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b);

test('na tym samym równoleżniku występują góra, rzeka i morze', () => {
  const gora = probka(p, 5.5 * TAU / w, lat);
  assert.ok(gora.h > 3000 && gora.brt > 0);
  assert.ok(probka(p, 0, lat).brt < 0);
  const morze = probka(p, 13.5 * TAU / w, lat);
  assert.equal(morze.h, 0);
  assert.equal(morze.teren, -3200);
});

test('ten sam brzeg i grunt na szwie mapy i przy pełnym obrocie', () => {
  for (const lon of [-Math.PI, -0.5 * TAU / w, 0, 0.018, 2.612]) {
    const a = probka(p, lon, lat), b = probka(p, lon + TAU, lat);
    prawie(a.h, b.h);
    prawie(a.brt, b.brt);
  }
  prawie(probka(p, -1e-11, lat).h, probka(p, 1e-11, lat).h, 0.001);
  for (const b of [Math.PI / 2, -Math.PI / 2]) prawie(probka(p, 0, b).h, probka(p, 1.7, b).h);
});

test('zakręt rzeki łagodnie przechodzi przez wspólny węzeł spływu', () => {
  const data = d.data.slice();
  const i = 4 * (8 * w + 2);
  data[i] = 6 * DRAIN_CODE_STEP;
  data[i + 4] = 8 * DRAIN_CODE_STEP; // odcinek na północ
  data[i + 1] = data[i + 5] = drainFlowEncode(700);
  const a = przygotujPole({ ...d, data }, R, 21);
  const dystans = (x, y) => probka(a, (x + 0.5) * TAU / w, ((y + 0.5) / h - 0.5) * Math.PI).brt;
  assert.ok(dystans(3, 8) < 0);
  assert.ok(dystans(2.5, 7.875) < 0);
  assert.ok(dystans(3.125, 8.5) < 0);
  assert.ok(dystans(2.5, 8) > 0);
});

test('przesuwanie początku układu kamery zachowuje szczegóły wszystkich oktaw', () => {
  const a = szum(p.noise, -2.29, 0.33, 1.21);
  prawie(a, szum(p.noise, -2.29 + N, 0.33 - N, 1.21 + 2 * N));
  prawie(szum(p.noise, -1e-7, 0.3, 0.48), szum(p.noise, 1e-7, 0.3, 0.48));
  assert.ok(a >= 0 && a <= 1);
});

test('siatka jest jednym dyskiem z jedynym brzegiem za horyzontem', () => {
  const katy = 23, pasy = 8;
  const { pozycje, indeks } = pierscienie(katy, pasy);
  const boki = new Map();
  for (let i = 0; i < indeks.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indeks[i + k], b = indeks[i + (k + 1) % 3];
      assert.ok(a !== b && a < pozycje.length / 3);
      const key = Math.min(a, b) + ',' + Math.max(a, b);
      boki.set(key, (boki.get(key) || 0) + 1);
    }
  }
  let brzeg = 0;
  for (const [bok, n] of boki) {
    if (n === 2) continue;
    assert.equal(n, 1);
    assert.ok(bok.split(',').every(i => pozycje[3 * i + 2] === 1));
    brzeg++;
  }
  assert.equal(brzeg, katy);
  for (let z = 2; z < R * 5; z *= 1.4) assert.ok(zasieg(R, z) > R * Math.acos(R / (R + z)));
});
