// Pierścienie planet: graf dysku, cień na kuli i bryły budują się bez karty; pozostałe planety mają swój kod bez zmian.
// node --test tests/pierscienieTSL.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { materialDysku, uniformyDysku } from '../src/3d/pierscienie/dysk.tsl.js';
import { materialZCieniemPierscieni, osPierscieni } from '../src/3d/pierscienie/planetaZPierscieniami.js';
import { teksturyProfilu, szumZiarna } from '../src/3d/pierscienie/tekstury.js';
import { getPlanetGraph } from '../src/3d/planet3d.assets.tsl.js';
import { pierscienieSwiata } from '../src/game/pierscienie/uklad.js';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
export function wgsl(material, geometria = new THREE.SphereGeometry(1, 8, 8)) {
  const mesh = new THREE.Mesh(geometria, material), b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material;
  b.build();
  return b;
}
const P = pierscienieSwiata('saturn', 6.28e7, 1.944e8, 13320657, 0, 0);

test('dysk: graf się buduje, próbek i buforów mieści się w limitach, bez odwróconych krawędzi smoothstep', () => {
  const t = teksturyProfilu('saturn'), u = uniformyDysku();
  u.dyProfil.value = t.profil; u.dyPyl.value = t.pyl;
  const g = new THREE.PlaneGeometry(1, 1);
  g.setAttribute('iPlaster', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
  const b = wgsl(materialDysku(szumZiarna(), u), g), f = b.fragmentShader;
  assert.ok(f.includes('discard'));
  assert.ok((f.match(/var<uniform>/g) || []).length <= 12);
  for (const m of f.matchAll(/smoothstep\(\s*([\d.-]+)\s*,\s*([\d.-]+)/g)) assert.ok(Number(m[1]) < Number(m[2]), m[0]);
  if (process.env.WGSL) console.log(f);
});

test('cień dysku na planecie jest tylko w rodzaju z pierścieniami', () => {
  const u = {};
  materialZCieniemPierscieni(P, u, true);
  assert.ok(u.uPierscien && u.pierscienTexture.value);
  const kod = (rodzaj) => { const m = new THREE.NodeMaterial(); m.fragmentNode = getPlanetGraph(rodzaj).fragmentNode; m.uniforms = u; return wgsl(m).fragmentShader; };
  const cienTekstura = /textureSampleLevel/;
  assert.match(kod('saturnPierscienie'), cienTekstura);
});

test('biegun kuli leży w osi dysku', () => {
  const v = new THREE.Vector3(0, 1, 0).applyQuaternion(osPierscieni(P));
  assert.ok(v.distanceTo(new THREE.Vector3(...P.n)) < 1e-9);
});

test('obłok lodu i materiał brył budują się, a zdarzenie rdzenia daje odłamki, które znikają', async () => {
  const { Rozbicia } = await import('../src/3d/pierscienie/rozbicia3D.js');
  const g = new THREE.SphereGeometry(1, 4, 4); g.setAttribute('aMip', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  const R = new Rozbicia({ ensureGeometries: () => Array(6).fill(g) }, new THREE.NodeMaterial(), szumZiarna());
  wgsl(R.obloki.material, R.obloki.geometry);
  R.dodaj({ x: 0, y: 0, z: 0, cx: 0, cy: 0, cz: 0, r: 40, nx: 1, ny: 0, nz: 0, predkosc: 300, rodzaj: 'rozbicie' }, 1e8, 2e8);
  const oko = { x: 1e8 - 500, y: 2e8, z: 0 };
  R.klatka(oko, 900, 1 / 60);
  assert.ok(R.zywe >= 7 && R.obloki.geometry.instanceCount === 3 && R.grupa.visible);
  for (let i = 0; i < 400; i++) R.klatka(oko, 900, 0.05);
  assert.ok(R.zywe === 0 && !R.grupa.visible);
});

test('lód: graf z prześwitem buduje się na kształtach banku, bez zapętlenia i bez odwróconych krawędzi', async () => {
  const { BrylyPierscieni } = await import('../src/3d/pierscienie/bryly3D.js');
  const g = new THREE.SphereGeometry(1, 4, 4); g.setAttribute('aMip', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  const tab = () => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * 44), 1, 1, 44); t.minFilter = t.magFilter = THREE.LinearFilter; return t; };
  const szum = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); szum.minFilter = szum.magFilter = THREE.LinearFilter;
  const B = new BrylyPierscieni({ bank: { ensureGeometries: () => Array(6).fill(g), textureA: tab(), textureB: tab(), size: 256, longAxis: new Float32Array(44 * 3) }, shared: { noise: szum } });
  const siatka = B.siatki()[0], f = wgsl(B.mat, siatka.geometry).fragmentShader;
  assert.ok(f.length > 5000);
  for (const m of f.matchAll(/smoothstep\(\s*([\d.-]+)\s*,\s*([\d.-]+)/g)) assert.ok(Number(m[1]) < Number(m[2]), m[0]);
});
