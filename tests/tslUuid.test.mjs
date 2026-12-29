// Pułapka 38 (2026-10-09): od r188 three rozpoznaje węzły po numerze, więc węzły zbudowane po `reseed` harnessu się nie sklejają.
// Tekstury dalej skleja po uuid (4 × Math.random): pilnuje ich src/3d/tsl/uuidWezlow.js.
// node --test tests/tslUuid.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import './helpers/bezKarty.mjs';

globalThis.window = globalThis.window || {};
const THREE = await import('three/webgpu');
const { Fn, float, instanceIndex, instancedArray, positionLocal, texture, uniform, vec2, vec3 } = await import('three/tsl');
const { tslUuidStan } = await import('../src/3d/tsl/uuidWezlow.js');

const readModule = (spec) => readFileSync(fileURLToPath(import.meta.resolve(spec)), 'utf8').replace(/\r\n/g, '\n');

// Math.random z ziarnem jak w harnessie (mulberry32): reseed(v) tym samym ziarnem odtwarza ciąg.
let s = 0;
let calls = 0;
const reseed = (v) => { s = v >>> 0; };
Math.random = () => {
  calls++;
  s = (s + 0x6D2B79F5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
// Strażnik zgłasza kolizję przez console.error — w teście cicho.
const quiet = (fn) => {
  const err = console.error;
  console.error = () => {};
  try { return fn(); } finally { console.error = err; }
};
const buildCompute = (node) => quiet(() => {
  const b = renderer.backend.createNodeBuilder(node, renderer);
  b.build();
  return b.computeShader;
});
const buildFragment = (material) => quiet(() => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material);
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = material;
  b.build();
  return b.fragmentShader;
});
const out = instancedArray(64, 'float').setName('tslUuidOut');

test('kernel zbudowany po reseed: stała zostaje stałą (minimalny przypadek pułapki 38)', () => {
  reseed(1234);
  const a = float(instanceIndex); // „przy starcie strony”
  reseed(1234); // harness: reseed(to samo ziarno)
  const c = float(0.0104166); // „po starcie”: nowy węzeł
  const wgsl = buildCompute(Fn(() => { out.element(instanceIndex).assign(a.add(c)); })().compute(64));
  assert.match(wgsl, /\( f32\( instanceIndex \) \+ 0\.0104166 \)/, 'w WGSL stała 1/N, nie drugi f32(instanceIndex)');
});

test('materiał zbudowany po reseed: stała w shaderze fragmentów', () => {
  reseed(99);
  const a = float(positionLocal.y);
  reseed(99);
  const c = float(0.75);
  const m = new THREE.MeshBasicNodeMaterial();
  m.colorNode = vec3(a.add(c), 0, 0);
  const frag = buildFragment(m);
  assert.match(frag, /0\.75/, 'stała 0.75 w shaderze fragmentów');
});

test('three: węzeł ma numer zamiast uuid, tekstury dzielą uniform po uuid', () => {
  const src = readFileSync(new URL('../node_modules/three/build/three.nodes.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /getHash\( \/\*builder\*\/ \) \{\s*return this\.id;/, 'Node.getHash = numer węzła');
  assert.match(src, /getUniformHash\( builder \) \{[\s\S]{0,400}return this\.value\.uuid;/, 'TextureNode: hasz uniformu = uuid TEKSTURY');
  const przed = calls;
  assert.ok(new THREE.Node().isNode);
  assert.equal(calls, przed, 'węzeł nie zużywa losowań harnessu');
});

test('strażnik: dwie tekstury z tym samym uuid — dwa wiązania tekstur, kolizja policzona', () => {
  const t1 = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  const t2 = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  t2.uuid = t1.uuid;
  const before = tslUuidStan.tekstury;
  const wgsl = buildCompute(Fn(() => {
    out.element(instanceIndex).assign(texture(t1, vec2(0.5)).level(0).x.add(texture(t2, vec2(0.5)).level(0).x));
  })().compute(64));
  assert.equal((wgsl.match(/: texture_2d<f32>;/g) || []).length, 2, 'dwie tekstury = dwa wiązania');
  assert.ok(tslUuidStan.tekstury > before, 'kolizja tekstur policzona');
  // ta sama tekstura dwa razy — jedno wiązanie (dzielenie z założenia, bez kolizji)
  const t3 = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  const n = tslUuidStan.kolizje;
  const wgsl2 = buildCompute(Fn(() => {
    out.element(instanceIndex).assign(texture(t3, vec2(0.25)).level(0).x.add(texture(t3, vec2(0.75)).level(0).x));
  })().compute(64));
  assert.equal((wgsl2.match(/: texture_2d<f32>;/g) || []).length, 1, 'ta sama tekstura — jedno wiązanie');
  assert.equal(tslUuidStan.kolizje, n, 'bez kolizji');
});
