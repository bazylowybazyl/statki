// Zachowania three, na których stoi gra, a które r184–r188 zmieniły bez błędu (`src/3d/three/zgodnosc.js`). Każdy test to jeden punkt z opisu
// tamtego pliku; po następnej zmianie wersji three padnie ten, którego punkt trzeba przejrzeć.
// node --test tests/zgodnoscThree.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, atomicAdd, float, instanceIndex, instancedArray, normalLocal, positionGeometry, property, storage, uint, uniformArray, uv, vec3, vec4 } from 'three/tsl';
import { atrapaGpu, atrapaMapyOtoczenia } from './helpers/atrapaGpu.mjs';
import { wlaczZnaczniki } from '../src/3d/three/zgodnosc.js';

const A = atrapaGpu(), grupy = [], nowyEnkoder = A.device.createCommandEncoder;
A.device.createCommandEncoder = (...x) => {
  const e = nowyEnkoder(...x), poczatek = e.beginComputePass;
  e.beginComputePass = (d) => Object.assign(poczatek(d), { dispatchWorkgroups: (a, b = 1, c = 1) => grupy.push([a, b, c]) });
  return e;
};
const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
await renderer.init();
const surowy = new THREE.WebGPURenderer({ canvas: A.kanwa });
surowy.hasFeature = () => false;

const wgsl = (kernel) => { const b = surowy.backend.createNodeBuilder(kernel, surowy); b.build(); return b.computeShader.slice(b.computeShader.indexOf('// flow')); };
const bufor = instancedArray(4096, 'vec4').setName('bufor');
const pisz = () => { bufor.element(instanceIndex).assign(vec4(1)); };
const policz = (...a) => { grupy.length = 0; renderer.compute(...a); return grupy.map((g) => [...g]); };
const swiatlaWgsl = (swiatla, material, scena = new THREE.Scene()) => {
  const b = surowy.backend.createNodeBuilder(new THREE.Mesh(new THREE.SphereGeometry(), material), surowy);
  b.material = b.context.material = material; b.scene = scena; b.camera = new THREE.PerspectiveCamera(); b.lightsNode = surowy.lighting.createNode(swiatla); b.build();
  return b.fragmentShader;
};

test('compute: `count` to liczba wątków albo tablica grup, zmieniana w biegu; rozmiar podany wprost ma pierwszeństwo', () => {
  const k = Fn(pisz)().compute(1000);
  assert.deepEqual(policz(k), [[16, 1, 1]]);
  k.setCount(200);
  assert.deepEqual(policz(k), [[4, 1, 1]]);
  k.count = [3, 5, 2];
  assert.deepEqual(policz(k), [[3, 5, 2]]);
  assert.deepEqual(policz(k, [7, 1, 1]), [[7, 1, 1]]);
  assert.deepEqual(k.count, [3, 5, 2], 'rozmiar podany wprost nie zostaje');
  const drugi = Fn(pisz)().compute(64);
  assert.deepEqual(policz([k, drugi], [2, 2, 1]), [[2, 2, 1], [2, 2, 1]]);
  assert.equal(drugi.count, 64);
  assert.deepEqual(A.zle, []);
});

test('compute: bez dopisanego warunku na liczbę wątków i bez uniformu z liczbą', () => {
  const kod = wgsl(Fn(pisz)().compute(100));
  assert.doesNotMatch(kod, /return;|object\./);
});

test('numer miejsca użyty tylko w zapisie nie ginie (r188 pisał zawsze pod adres 0)', () => {
  const przypisania = (f) => wgsl(Fn(f)().compute(64)).match(/nodeVar0 = [^;]+;/g);
  const N = instanceIndex.mul(uint(2));
  assert.deepEqual(przypisania(() => { const i = uint(0).toVar(); i.assign(N); bufor.element(i).assign(vec4(1)); }), ['nodeVar0 = 0u;', 'nodeVar0 = ( instanceIndex * 2u );']);
  assert.equal(przypisania(() => { const i = uint(0).toVar(); If(instanceIndex.greaterThan(uint(4)), () => { i.assign(uint(7)); }); bufor.element(i).x.assign(1); }).length, 2);
  assert.equal(przypisania(() => { const i = uint(0).toVar(); Loop(4, () => { bufor.element(i).assign(vec4(1)); i.addAssign(uint(1)); }); }).length, 2);
  const licznik = storage(new THREE.StorageBufferAttribute(new Uint32Array(64), 1), 'uint', 64).toAtomic();
  assert.equal(przypisania(() => { const i = uint(0).toVar(); i.assign(N); atomicAdd(licznik.element(i), uint(1)); }).length, 2);
});

test('normalna ustawiona w funkcji położenia i właściwość czytana w innej funkcji dostają policzoną wartość, a nie zero', () => {
  const m = new THREE.MeshStandardNodeMaterial(), P = property('float', 'wspolna');
  m.positionNode = Fn(() => {
    const n = vec3(0).toVar(); n.assign(positionGeometry.zxy);
    If(positionGeometry.x.greaterThan(0.5), () => { n.assign(positionGeometry.yzx); });
    normalLocal.assign(n);
    return positionGeometry;
  })();
  const pisze = Fn(() => { const w = float(0).toVar(); w.assign(uv().x.mul(3)); P.assign(w); return vec3(0.5); })(), czyta = Fn(() => vec3(P))();
  m.colorNode = pisze.add(czyta);
  const b = surowy.backend.createNodeBuilder(new THREE.Mesh(new THREE.SphereGeometry(), m), surowy);
  b.material = b.context.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.lightsNode = surowy.lighting.createNode([new THREE.DirectionalLight()]); b.build();
  const n = b.vertexShader.match(/normalLocal = (nodeVar\d+);/)[1], w = b.fragmentShader.match(/wspolna = (nodeVar\d+);/)[1];
  assert.equal(b.vertexShader.match(new RegExp(`\\b${n} = `, 'g')).length, 3, 'zero, wartość i gałąź');
  assert.match(b.fragmentShader, new RegExp(`\\b${w} = \\( [^;]*3\\.0 \\);`));
});

test('światło otoczenia tylko rozproszone, a niebo z mapy osobno w `irradianceNieba`', () => {
  const metal = () => new THREE.MeshStandardNodeMaterial({ metalness: 1, roughness: 0.4 });
  for (const L of [new THREE.AmbientLight(0xffffff, 1), new THREE.HemisphereLight(0xffffff, 0x444444, 1)]) {
    const kod = swiatlaWgsl([L], metal());
    assert.match(kod, /irradiance = \( irradiance \+/, L.type);
    assert.doesNotMatch(kod, /\bradiance = \( radiance \+/, `${L.type}: bez odbić`);
  }
  let kontekst = null;
  class Podglad extends THREE.MeshStandardNodeMaterial {
    setupLightingModel(b) {
      const m = super.setupLightingModel(b), dawne = m.indirect;
      m.indirect = function (builder) { kontekst = { ...builder.context }; return dawne.call(this, builder); };
      return m;
    }
  }
  const mat = new Podglad(); mat.envMap = atrapaMapyOtoczenia(THREE, 'niebo');
  const kod = swiatlaWgsl([new THREE.AmbientLight(0xffffff, 1)], mat);
  assert.ok(kontekst.irradianceNieba?.isNode && kontekst.irradianceNieba !== kontekst.irradiance);
  assert.match(kod, /irradiance = \( irradiance \+ irradianceNieba \)/, 'niebo jest częścią światła pośredniego');
});

test('tablica uniformów: to, co wpisze hak obiektu, trafia na kartę', () => {
  const tab = uniformArray([new THREE.Vector4(), new THREE.Vector4()], 'vec4').setName('tablica');
  tab.onObjectUpdate((_, self) => { self.value.fill(7); });
  const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = tab.element(1);
  const scena = new THREE.Scene(); scena.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
  const kam = new THREE.PerspectiveCamera(); kam.position.z = 5; kam.updateMatrixWorld();
  const cel = new THREE.RenderTarget(8, 8), wyslane = [], { writeBuffer } = A.device.queue;
  A.device.queue.writeBuffer = (b, od, dane) => { wyslane.push(Float32Array.from(dane.buffer ? new Float32Array(dane.buffer, dane.byteOffset, dane.byteLength >> 2) : [])); };
  try { renderer.setRenderTarget(cel); renderer.render(scena, kam); } finally { renderer.setRenderTarget(null); A.device.queue.writeBuffer = writeBuffer; }
  assert.ok(wyslane.some((t) => t.length >= 8 && t.slice(0, 8).every((v) => v === 7)), 'wartości z haka w buforze');
});

test('wyjście do celu jedno- i dwukanałowego ma cztery składowe (mieszanie czyta alfę)', () => {
  for (const format of [THREE.RedFormat, THREE.RGFormat]) {
    surowy.setRenderTarget(new THREE.RenderTarget(4, 4, { format }));
    try { assert.match(swiatlaWgsl([], new THREE.MeshBasicNodeMaterial({ transparent: true })), /@location\( 0 \) color: vec4<f32>/); } finally { surowy.setRenderTarget(null); }
  }
});

test('kwad z własnym wierzchołkiem zostaje przy nim', () => {
  const wlasny = vec4(uv(), 0, 1), m = new THREE.NodeMaterial(); m.vertexNode = wlasny; m.fragmentNode = vec4(1);
  const kwad = new THREE.QuadMesh(m), widziane = [];
  kwad.render({ render: (o) => widziane.push(o.material.vertexNode) });
  assert.deepEqual(widziane, [wlasny]);
});

test('znaczniki czasu: każdy pass i każda lista compute dostaje osobną parę i osobny numer', async () => {
  const B = atrapaGpu(); B.device.features = new Set(['timestamp-query', 'core-features-and-limits']);
  const r = new THREE.WebGPURenderer({ canvas: B.kanwa, device: B.device, context: B.kontekst, znacznikiCzasu: true });
  await r.init();
  assert.equal(r.backend.trackTimestamp, true, 'opcja `znacznikiCzasu` włącza pulę po `init()`');
  assert.equal(wlaczZnaczniki(r), true);
  const numery = [], { przydzielZnacznik } = r.backend;
  r.backend.przydzielZnacznik = function (typ, uid, opis) { przydzielZnacznik.call(this, typ, uid, opis); numery.push([typ, uid, opis.timestampWrites?.beginningOfPassWriteIndex]); };
  const a = Fn(pisz)().compute(64), b = Fn(pisz)().compute(64), c = Fn(pisz)().compute(64);
  r.compute(a); r.compute([a, b]); r.compute([a, c]); r.compute(b);
  assert.equal(numery.length, 4);
  assert.ok(numery.every(([typ]) => typ === 'compute'));
  assert.equal(new Set(numery.map((n) => n[1])).size, 4, `numery: ${numery.map((n) => n[1])}`);
  assert.deepEqual(numery.map((n) => n[2]), [0, 2, 4, 6]);
});
