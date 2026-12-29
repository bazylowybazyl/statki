// Lodowe olbrzymy (src/3d/lodowyOlbrzym*.js) i Neptun: wiatr, pasy, wiry, tempo z odległości, WGSL w Node, dane wspólne z generatorem.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { LODOWY_DANE, LODOWY_PASY, LODOWY_UNIFORMY, tempoZOdleglosci } from '../src/3d/lodowyOlbrzym.js';
import { createLodowyMaterial } from '../src/3d/lodowyOlbrzym.tsl.js';
import { AtmosferaNeptuna, NEPTUN } from '../src/3d/neptunAtmosfera.js';
import { NEPTUN_ATMOSFERA } from '../src/data/neptunAtmosfera.js';
import { bandIndex } from '../src/3d/gasGiantAtmosphere.js';
import { PLANET_TSL_STATS } from '../src/3d/planet3d.assets.tsl.js';
import { PLANET_MAPS } from '../src/3d/planetMaps.js';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
const wgsl = (material) => {
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), material), renderer);
  Object.assign(b, { material, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() });
  b.context.material = material;
  b.build();
  return b.fragmentShader;
};
const tex = () => { const t = new THREE.Texture(); t.image = { width: 1, height: 1 }; return t; };
const planeta = (R = 9998000) => {
  const u = { dayTexture: { value: tex() }, nightTexture: { value: null }, specularTexture: { value: tex() }, normalTexture: { value: tex() },
    sunPosition: { value: new THREE.Vector3() }, uHazeColor: { value: new THREE.Vector3() }, uHazeBeta: { value: new THREE.Vector3() },
    uRingShadowCenter: { value: new THREE.Vector2() }, uBite: { value: new THREE.Vector4() } };
  for (const k of ['uPlanetBloom', 'hasNightTexture', 'uBrightness', 'uSpecular', 'uSunIntensity', 'uHazeStrength', 'uRingShadowStrength',
    'uRingShadowRadius', 'uRingShadowReach', 'uSunShadowRecv', 'uPitMode']) u[k] = { value: 0 };
  const g = new THREE.Group();
  g.scale.setScalar(R);
  return { uniforms: u, group: g };
};

test('Neptun: wiatr przeciwny do obrotu na równiku (400 m/s), zgodny przy biegunie południowym (250 m/s)', () => {
  const w = NEPTUN.model.windAt;
  assert.ok(Math.abs(w(0) + 398) < 2);
  let naj = 0;
  for (let x = -85; x < -55; x += 0.5) naj = Math.max(naj, w(x));
  assert.ok(naj > 230 && naj < 270, `dżet południowy ${naj}`);
  assert.equal(w(90), 0); assert.equal(w(-90), 0);
});

test('Neptun: pasy mieszczą się w buforze, plamy z chmurami jadą w jednym pasie, każda ze swoją prędkością', () => {
  const s = NEPTUN.model.segments;
  assert.ok(s.length <= LODOWY_PASY, `${s.length} pasów`);
  assert.equal(s[0].lo, -90); assert.equal(s.at(-1).hi, 90);
  for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i].lo - s[i - 1].hi) < 1e-9);
  const plamy = NEPTUN_ATMOSFERA.wiry.map((w) => bandIndex(s, w.lat));
  assert.equal(new Set(plamy).size, 3);
  for (const [i, w] of NEPTUN_ATMOSFERA.wiry.entries()) {
    const p = s[plamy[i]];
    assert.ok(p.plateau, w.id);
    assert.equal(Math.sign(p.omega), Math.sign(w.drift));
  }
  // chmury na południowym brzegu Wielkiej Ciemnej Plamy sięgają 1,58 półosi od środka
  const W = NEPTUN_ATMOSFERA.wiry[0];
  assert.ok(s[plamy[0]].lo < W.lat - 1.58 * W.b);
});

test('tempo atmosfery maleje z bliska, z daleka jest pełne', () => {
  assert.equal(tempoZOdleglosci(3e7, 1e7), 1);
  assert.ok(Math.abs(tempoZOdleglosci(1.07e7, 1e7) - 0.0583) < 1e-3);
  assert.ok(tempoZOdleglosci(1e7, 1e7) > 0);
});

test('graf „lodowy”: jeden na wszystkie planety, bufory w limicie, cień i chmury w kodzie', () => {
  const p = planeta(), a = new AtmosferaNeptuna(p, p.uniforms.dayTexture.value, tex());
  for (const k of [...Object.keys(LODOWY_UNIFORMY), ...Object.values(LODOWY_DANE)]) assert.ok(k in p.uniforms, k);
  assert.ok(Math.abs(p.uniforms.uLodChmury.value.x - 100e3 / 9998000) < 1e-9);
  assert.equal(p.uniforms.uLodChmury.value.w, 1);
  a.sync(1 / 60, 1 / 60);
  assert.ok(p.uniforms[LODOWY_DANE.pasy].value.some((v) => v.y > 0));
  const m = createLodowyMaterial(p.uniforms), f = wgsl(m);
  const q = planeta(), m2 = createLodowyMaterial(q.uniforms);
  assert.equal(m2.fragmentNode, m.fragmentNode);
  assert.equal(PLANET_TSL_STATS.materials.lodowy, 2);
  assert.ok((f.match(/var<uniform>/g) || []).length <= 12);
  assert.ok((f.match(/var \w+ : texture_/g) || []).length <= 16, 'tekstury na etap');
  assert.match(f, /lodowyPasy/);
  assert.match(f, /lodowyWiry/);
  for (const x of f.matchAll(/pow\( (.{0,24})/g)) assert.match(x[1], /^max\( 0\.0,/);
});

test('mapy Neptuna są w grze i pochodzą z tych samych danych co ruch', () => {
  const m = PLANET_MAPS.neptune;
  for (const k of ['day', 'wysokieChmury']) assert.ok(existsSync(new URL(`../public/${m[k]}`, import.meta.url)), m[k]);
  assert.match(readFileSync(new URL('../scripts/planety/neptun.py', import.meta.url), 'utf8'), /'neptunAtmosfera\.js'\), 'NEPTUN_ATM'/);
});
