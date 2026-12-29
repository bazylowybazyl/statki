// Wybuchy trafień w demie lotu Bellatorem nad miastem (`dema/miasto-lot/wybuchyTrafien.js`): cząstki na CPU (pierścień,
// bez alokacji w klatce), dane instancji kłębów i smug, materiały TSL — WGSL z NodeBuildera w Node (bez GPU).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { utworzWybuchy, WYBUCH } from '../dema/miasto-lot/wybuchyTrafien.js';

const nowe = () => {
  const scena = new THREE.Scene();
  const wyb = utworzWybuchy({ scena, U: { uNoc: uniform(0) }, ziarno: 7 });
  const kam = new THREE.OrthographicCamera();
  kam.position.set(0, -500, 800);
  kam.lookAt(0, 0, 0);
  kam.updateMatrixWorld();
  return { scena, wyb, kam };
};
const daneSiatki = (m) => m.geometry.getAttribute(m.geometry.attributes.iWyA ? 'iWyA' : 'iWsA').data.array;

test('trafienie Yamato: błysk, kula ognia, dym, pył (kłęby) i iskry, odłamki (smugi); dane skończone; gaśnie po czasie życia', () => {
  const { wyb, kam } = nowe();
  wyb.trafienie(100, 200, 80, 0, 1, -0.3, 1);
  wyb.klatka(1 / 60, kam);
  const s0 = wyb.stats();
  assert.equal(s0.wybuchy, 1);
  assert.ok(s0.kule >= 4, `kłęby ${s0.kule}`);              // błysk + ogień + pył (dym z opóźnieniem)
  assert.ok(s0.smugi >= 20, `smugi ${s0.smugi}`);
  const [kK, kS] = wyb.siatki;
  assert.equal(kK.geometry.instanceCount, s0.kule);
  for (const m of [kK, kS]) {
    const d = daneSiatki(m);
    for (let i = 0; i < 12 * m.geometry.instanceCount; i++) assert.ok(Number.isFinite(d[i]), `${m.name}: ${i}`);
  }
  // po 0,2 s dym już jest; po 6 s nic nie zostaje
  for (let k = 0; k < 12; k++) wyb.klatka(1 / 60, kam);
  assert.ok(wyb.stats().kule > s0.kule - 1, 'dym dołączył');
  for (let k = 0; k < 360; k++) wyb.klatka(1 / 60, kam);
  assert.equal(wyb.stats().kule, 0);
  assert.equal(wyb.stats().smugi, 0);
});

test('odłamki spadają z grawitacją świata i leżą na gruncie; iskra przy gruncie gaśnie', () => {
  const { wyb, kam } = nowe();
  wyb.wybuch(0, 0, 60, 0, -1, 0.2, 1);
  for (let k = 0; k < 90; k++) wyb.klatka(1 / 60, kam);          // 1,5 s: wyrzucone w górę (do ~100 j.) przy g = 400 spadły
  const [, kS] = wyb.siatki;
  const d = daneSiatki(kS);
  const n = kS.geometry.instanceCount;
  assert.ok(n > 0, 'odłamki żyją');
  for (let q = 0; q < n; q++) {
    assert.equal(d[12 * q + 9], wyb.RODZ.ODLAMEK, 'po 1,5 s zostały same odłamki');
    assert.ok(Math.abs(d[12 * q + 6] - 0.4) < 1e-4, 'głowa odłamka na gruncie');
  }
});

test('pierścień: przy pełnej puli najstarsze cząstki ustępują nowym, licznik instancji ≤ pojemność', () => {
  const { wyb, kam } = nowe();
  for (let i = 0; i < 400; i++) wyb.trafienie(i, 0, 50, 0, 1, 0, 1);
  wyb.klatka(1 / 60, kam);
  assert.ok(wyb.stats().kule <= WYBUCH.kulMax);
  assert.ok(wyb.stats().smugi <= WYBUCH.smugMax);
  assert.ok(wyb.stats().smugi > WYBUCH.smugMax * 0.9, 'pula smug pełna');
});

test('WGSL kłębów i smug buduje się bez buforów storage, zmienne przypisane przed użyciem', () => {
  const { scena, wyb, kam } = nowe();
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  for (const m of wyb.siatki) {
    m.geometry.instanceCount = 2;
    const b = renderer.backend.createNodeBuilder(m, renderer);
    b.scene = scena; b.camera = kam; b.material = m.material;
    b.build();
    for (const kod of [b.vertexShader, b.fragmentShader]) {
      assert.equal((kod.match(/var<storage/g) || []).length, 0);
      assert.ok(!/NaN/.test(kod));
    }
    assert.ok(/return \( 0\.982 \* /.test(b.fragmentShader) || m.name.includes('iskry'), `${m.name}: szum w kłębach`);
  }
});
