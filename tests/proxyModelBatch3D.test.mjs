// Modele 3D z Blendera na proxy statków ruchu v2 (2026-12-03, „statki ruchu muszą mieć modele”): partia na model
// i poziom (src/3d/ships3d/proxyModelBatch3D.js), lista klatki od ShipProxyBatch3D (src/3d/proxyModelFrame.js),
// wybór modelu z rejestru SHIP_GLB_MODELS (piraci — model TN tej klasy w czerwieni), kadłuby bez modelu — sprite.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';

import { Core3D } from '../src/3d/core3d.js';
import { ShipProxyBatch3D } from '../src/3d/shipProxyBatch3D.js';
import { ProxyModelFrame } from '../src/3d/proxyModelFrame.js';
import { ProxyTurretFrame } from '../src/3d/proxyTurretFrame.js';
import {
  PROXY_MODEL_INST_STRIDE, ProxyModelBatch, ProxyModelBatchNodeMaterial, createProxyModelMaterial, proxyModelInstanceScratch,
  proxyModelVertexCpu, proxyModelWarmHolder, writeProxyModelInstance
} from '../src/3d/ships3d/proxyModelBatch3D.js';
import { registerShipGlb, resetShipGlbs, SHIP_GLB_MODELS, SHIP_GLB_PALETTES } from '../src/3d/ships3d/ships/shipGlb.js';
import { applySunShadowToBuiltinMaterial } from '../src/3d/sunShadowMask.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// Mała geometria w układzie modeli gry (position, normal, uv, aMat, indeks) — jak toGeometry modelu z GLB.
function tinyGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-10, -4, 0, 12, 0, 2, -10, 4, 0]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array([1, 1, 1]), 1));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1));
  return g;
}

test('rekord instancji: poza = obrót θ i skala k wokół środka sprite\'a (lustro CPU wierzchołka)', () => {
  const t = proxyModelInstanceScratch();
  Object.assign(t, { x: 100, y: -50, k: 2, cos: Math.cos(0.3), sin: Math.sin(0.3), palette: 5, zb: -1, zt: 3, lo: -10.4, hi: -5.3 });
  const d = new Float32Array(PROXY_MODEL_INST_STRIDE);
  writeProxyModelInstance(d, 0, t);
  assert.deepEqual([...d].map((v) => Math.round(v * 1000) / 1000),
    [100, -50, 0, 2, 0.955, 0.296, 5, 0, -1, 3, -10.4, -5.3].map((v) => Math.round(Math.fround(v) * 1000) / 1000));
  const [x, y, z] = proxyModelVertexCpu(t, 10, 0, 1);
  assert.ok(Math.abs(x - (100 + 20 * Math.cos(0.3))) < 1e-9 && Math.abs(y - (-50 + 20 * Math.sin(0.3))) < 1e-9 && z === 2);
});

test('partia: atrybuty modelu wspólne z bryłą NPC, jeden bufor instancji, wysyłka zakresem, pusta — bez rysunku', () => {
  const scene = new THREE.Scene();
  const src = tinyGeometry();
  const mat = new THREE.MeshBasicNodeMaterial();
  const b = new ProxyModelBatch(scene, mat, src, 'test');
  assert.equal(b.mesh.geometry.getAttribute('position'), src.getAttribute('position'), 'bez kopii geometrii modelu');
  assert.equal(b.mesh.geometry.index, src.index);
  const t = proxyModelInstanceScratch();
  b.begin(5, 6);
  for (let i = 0; i < 40; i++) b.push(t); // pojemność rośnie ×2 (16 → 64)
  b.end();
  assert.equal(b.mesh.visible, true);
  assert.equal(b.mesh.geometry.instanceCount, 40);
  assert.deepEqual([b.mesh.position.x, b.mesh.position.y], [5, 6]);
  assert.equal(b.draws, 1);
  b.begin(0, 0);
  b.end();
  assert.equal(b.mesh.visible, false);
  assert.equal(b.draws, 0);
});

// WGSL bez GPU (wzór tests/turretBatch3D.test.mjs).
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function buildWGSL(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.OrthographicCamera();
  b.context.material = mesh.material;
  b.lightsNode = renderer.lighting.createNode([]); // aoNode (ton i AO modeli, shade: true) dokłada węzeł do świateł buildera
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

test('materiał partii: WGSL z rekordem instancji, paleta z rekordu, warstwa głębi flat, w limitach', () => {
  const palettes = [null, SHIP_GLB_PALETTES.tn, SHIP_GLB_PALETTES.pirate];
  const mat = applySunShadowToBuiltinMaterial(createProxyModelMaterial(palettes));
  assert.ok(mat instanceof ProxyModelBatchNodeMaterial);
  const holder = proxyModelWarmHolder(mat, tinyGeometry());
  assert.equal(holder.receiveShadow, true, 'rozgrzewka w stanie siatek partii (receiveShadow w kluczu three)');
  const w = buildWGSL(holder);
  for (const name of ['iPmPos', 'iPmRot', 'iPmSlab', 'aMat']) assert.ok(w.vertex.includes(name), `atrybut ${name}`);
  assert.ok(/ship3dPalColor/.test(w.fragment), 'palety wspólnego grafu modeli (stała nazwa bufora)');
  const main = w.vertex.slice(w.vertex.indexOf('fn main'));
  const assignN = main.search(/normalLocal\s*=/);
  const useN = main.search(/v_normalViewGeometry\s*=/);
  assert.ok(assignN >= 0 && useN > assignN, 'normalna z rekordu przypisana przed normalną widoku');
  assert.ok(/@interpolate\(\s*flat/.test(w.vertex + w.fragment), 'paleta i warstwa głębi stałe na instancję (flat)');
  const ubo = Math.max((w.vertex.match(/var<uniform>/g) || []).length, (w.fragment.match(/var<uniform>/g) || []).length);
  assert.ok(ubo <= 12, `${ubo} buforów uniformów (limit 12)`);
  const vb = new Set((w.vertex.match(/@location\(\d+\)/g) || [])).size;
  assert.ok(vb <= 16, `${vb} wejść wierzchołka`);
});

// --- ShipProxyBatch3D: wybór modelu --------------------------------------------------------------------------------
// Atrapa Core3D bez GPU (jak tests/shipProxyBatch3D.test.mjs).
Core3D.scene = new THREE.Scene();
Core3D.isInitialized = true;
Core3D.width = 1920;
Core3D.height = 1080;
ShipProxyBatch3D.setImageResolver((hullId) => ({ width: 64, height: 32, hullId }));
const cam = { x: 7_080_000, y: 6_290_000, zoom: 0.5 };
const actor = (id, hull, extra = {}) => ({ courseId: id, hullId: hull, x: cam.x + 10, y: cam.y + 20, angle: 0.7, prevX: cam.x + 10,
  prevY: cam.y + 20, prevAngle: 0.7, vx: 0, vy: 0, speed: 0, throttle: 0, ...extra });
const fakeData = { position: new Float32Array(9), normal: new Float32Array(9), uv: new Float32Array(6), mat: new Float32Array(3),
  index: new Uint16Array([0, 1, 2]), vertexCount: 3, triangleCount: 1, unknownMaterials: [], bounds: { min: [0, 0, 0], max: [1, 1, 1] } };

test('proxy kadłuba z modelem: rekord listy modeli, bez mostka i obudowy rdzenia; plik w drodze — bez obrazu', () => {
  resetShipGlbs();
  ShipProxyBatch3D.dispose();
  // bez pliku w rejestrze — proxy czeka (ruch tylko w 3D: kwadu ze sprite'em nie ma)
  ShipProxyBatch3D.update([actor('c-1', 'terran_frigate')], 1, cam);
  assert.equal(ProxyModelFrame.count, 0);
  assert.equal(ShipProxyBatch3D.stats.waitingModel, 1, 'model w drodze');
  // plik doszedł — ten sam kadłub rysuje model sam
  registerShipGlb('terran_frigate', fakeData);
  ShipProxyBatch3D.update([actor('c-1', 'terran_frigate')], 1, cam);
  assert.equal(ProxyModelFrame.count, 1);
  const r = ProxyModelFrame.list[0];
  assert.equal(r.modelId, 'terran_frigate');
  assert.equal(r.paint, 'tn');
  assert.deepEqual([r.x, r.y, r.angle, r.k], [cam.x + 10, cam.y + 20, 0.7, 1]);
  // nadbudówka i maszynownia w modelu — bez modelu mostka i obudowy rdzenia (jak NPC z modelem): moduł ich nie rysuje
  assert.doesNotMatch(read('src/3d/shipProxyBatch3D.js'), /drawProxyBridges|createFramedReactorCore/);
  // rekord stały na kurs — histereza poziomu szczegółów przeżywa klatkę
  r.lod = 2;
  ShipProxyBatch3D.update([actor('c-1', 'terran_frigate')], 1, cam);
  assert.equal(ProxyModelFrame.list[0], r);
  assert.equal(r.lod, 2);
});

test('pirat ruchu: model TN tej klasy w czerwieni (decyzja 2026-12-02); flaga piratów na kadłubie TN — też czerwień', () => {
  resetShipGlbs();
  ShipProxyBatch3D.dispose();
  registerShipGlb('terran_frigate', fakeData);
  ShipProxyBatch3D.update([actor('p-1', 'pirate_frigate'), actor('p-2', 'terran_frigate', { pirate: true }), actor('t-1', 'terran_frigate')], 1, cam);
  assert.equal(ProxyModelFrame.count, 3);
  const byPaint = ProxyModelFrame.list.slice(0, 3).map((r) => `${r.modelId}:${r.paint}`);
  assert.deepEqual(byPaint, ['terran_frigate:pirate', 'terran_frigate:pirate', 'terran_frigate:tn']);
  // wieże proxy z modelem — na pokładzie modelu (shipModels3DGame czyta g.modelId)
  for (let i = 0; i < ProxyTurretFrame.count; i++) assert.equal(ProxyTurretFrame.list[i].modelId, 'terran_frigate');
});

test('kadłuby cywilne: model pod id kadłuba ruchu, pusty przebieg chowa ładunek', () => {
  resetShipGlbs();
  ShipProxyBatch3D.dispose();
  for (const id of Object.keys(SHIP_GLB_MODELS)) registerShipGlb(id, fakeData);
  ShipProxyBatch3D.update([actor('f-1', 'container_ship'), actor('f-2', 'heavy_freighter', { empty: true })], 1, cam);
  // ruch cywilny tylko w 3D: model pod własnym id kadłuba ruchu, pusty przebieg chowa ładunek
  assert.equal(ProxyModelFrame.count, 2);
  assert.deepEqual([ProxyModelFrame.list[0].modelId, ProxyModelFrame.list[1].modelId], ['container_ship', 'heavy_freighter']);
  assert.deepEqual([ProxyModelFrame.list[0].empty, ProxyModelFrame.list[1].empty], [false, true]);
  assert.equal(ShipProxyBatch3D.stats.models, 2, 'oba modelem');
  resetShipGlbs();
  ShipProxyBatch3D.dispose();
});

test('shipModels3DGame: partia proxy na wspólnych paletach, rozgrzewka w obu kamerach, wieże i dysze na modelu proxy', () => {
  const src = read('src/3d/ships3d/shipModels3DGame.js');
  assert.match(src, /createProxyModelMaterial\(SHARED_PALETTES\)/, 'te same palety co modele NPC');
  assert.match(src, /name: 'modele 3D proxy ruchu', objects: warmupProxyModels3D, layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI/);
  assert.match(src, /name: 'modele 3D proxy ruchu \(kamery 3D\)', objects: warmupProxyModels3D, layer: 0, ortho: false/);
  assert.match(src, /shipGlbLodFor\(r\.lod, am\.lenModel \* k \* zpx, _lodForce\)/, 'te same progi LOD co NPC');
  assert.match(src, /modelId = heightModelIdOf\(e\);/, 'dysze SIDE proxy z modelem na osi burty modelu');
  assert.match(src, /const id = heightModelIdOf\(e\);/, 'struga MAIN proxy z modelem z osi dzwonu');
});
