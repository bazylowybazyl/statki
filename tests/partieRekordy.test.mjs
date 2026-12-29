// Szyby i para rysują się z rekordów partii budynku. Po powiększeniu partii (trzeci taki sam budynek) muszą przejść na nowy bufor,
// inaczej karta odrzuca całą klatkę („Instance range … Invalid CommandBuffer”).
import test from 'node:test';
import assert from 'node:assert/strict';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';

const A = atrapaGpu(); A.device.features = new Set(['core-features-and-limits']);
const T = await import('three/tsl'), THREE = await import('three/webgpu'), { podepnijRekordy, utworzPartieTn } = await import('../dema/budowa-miasta/budowleTn.js');
const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
const poza = [], enk = A.device.createCommandEncoder, potok = A.device.createRenderPipeline; let rysunkow = 0;
// karta sprawdza to samo: rysunek nie może wyjść poza bufor egzemplarzy
A.device.createRenderPipeline = (d) => Object.assign(potok(d), { opis: { ...d } });      // three używa jednego opisu w kółko
A.device.createCommandEncoder = (...x) => { const e = enk(...x), pass = e.beginRenderPass; e.beginRenderPass = (d) => { const p = pass.call(e, d), buf = []; let q = null; p.setPipeline = (v) => { q = v; }; p.setVertexBuffer = (i, b) => { buf[i] = b; };
  p.drawIndexed = (n, ile) => { rysunkow++; q.opis.vertex.buffers.forEach((u, i) => { if (u.stepMode === 'instance' && ile * u.arrayStride > buf[i].size) poza.push(`${ile} po ${u.arrayStride} B, bufor ${buf[i].size}`); }); }; return p; }; return e; };
const scena = new THREE.Scene(), kam = new THREE.PerspectiveCamera(), rt = new THREE.RenderTarget(16, 16); kam.position.z = 20; kam.updateMatrixWorld();
const rysuj = () => { poza.length = rysunkow = 0; renderer.setRenderTarget(rt); renderer.render(scena, kam); renderer.setRenderTarget(null); assert.ok(rysunkow > 0, 'nic się nie narysowało'); return [...poza]; };

const baza = new THREE.BoxGeometry(4, 4, 4), m = new THREE.MeshBasicNodeMaterial();
m.positionNode = T.positionLocal.add(T.attribute('iBmA', 'vec4').xyz).add(T.attribute('iBmB', 'vec4').x).add(T.attribute('iBmC', 'vec4').x);
/** Drugi rysunek na atrybutach modelu, jak szyby (zakres z końca indeksu) i para (cały indeks) w `budynki3D.js`. */
const dodatek = (zakres) => { const ig = new THREE.InstancedBufferGeometry(); for (const [k, a] of Object.entries(baza.attributes)) ig.setAttribute(k, a); ig.setIndex(baza.index); if (zakres) ig.setDrawRange(...zakres); const mesh = new THREE.Mesh(ig, m); mesh.frustumCulled = false; return { mesh, ig, bufor: null }; };

for (const [nazwa, zakres] of [['szyby', [18, 18]], ['para', null]]) test(`${nazwa}: trzeci, czwarty i piąty taki sam budynek rysuje się z powiększonego bufora`, () => {
  const S = dodatek(zakres), krok = (cap, ile) => { podepnijRekordy(S, partie.get(cap) ?? partie.set(cap, utworzPartieTn(baza, cap, m, 'dom', null, true)).get(cap)); S.ig.instanceCount = ile; return rysuj(); }, partie = new Map();
  scena.clear(); scena.add(S.mesh);
  assert.deepEqual(krok(2, 1), []); const pierwsza = S.ig; assert.deepEqual(krok(2, 2), []); assert.equal(S.ig, pierwsza, 'bez zmiany bufora geometria zostaje');
  for (const [cap, ile] of [[4, 3], [4, 4], [8, 5]]) {
    assert.deepEqual(krok(cap, ile), [], `${ile} budynków`);
  }
  assert.equal(S.mesh.geometry, S.ig); assert.equal(S.ig.getAttribute('iBmA'), partie.get(8).ig.getAttribute('iBmA')); assert.equal(S.ig.getAttribute('position'), baza.getAttribute('position'), 'bufory modelu wspólne');
  assert.equal(S.ig.index, baza.index); assert.deepEqual([S.ig.drawRange.start, S.ig.drawRange.count], zakres ?? [0, Infinity]);
});
