// KOSZT BUDOWY GRAFU BRYŁ GAZU WYBUCHÓW (pułapka 40, reguła `webgpu-tsl`; 2026-11-25, ładowanie przylotu z przeładowaniem):
// `.toVar()` wyrażenia pyta o typ źródła przy KAŻDYM użyciu (three r183 nie pamięta typu), a marsz gazu czyta `rd`, `ro`,
// `t`, gęstość setki razy — NodeBuilder bryły liczył 8,6 mln wywołań getNodeType (~0,9 s na bryłę, ~11 s CPU workera
// renderu na ekranie ładowania: ~20 brył × kamera z góry i 3D). Zmienne marszu idą przez `gasVar(typ, wyrażenie)`
// (typ ze stałej, przypisanie w miejscu) — ~60 tys. wywołań. Strażnik liczy wywołania (deterministyczne), nie czas ściany.
// node --test tests/gasVolumeBuild.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
const THREE = await import('three/webgpu');
const { GasGrid } = await import('../src/3d/gas/gasGrid.js');
const { GasVolume } = await import('../src/3d/gas/gasVolume.js');

function noiseTex() {
  const t = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1);
  t.type = THREE.HalfFloatType;
  return t;
}
function rng(seed = 1) {
  let s = seed >>> 0;
  return { next() { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; } };
}
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;

// licznik wywołań getNodeType wszystkich klas węzłów three (każda klasa z własną metodą)
let calls = 0;
const wrapped = new Set();
function wrapClass(C) {
  const p = C && C.prototype;
  if (!p || wrapped.has(p) || !Object.prototype.hasOwnProperty.call(p, 'getNodeType')) return;
  wrapped.add(p);
  const f = p.getNodeType;
  p.getNodeType = function (...a) { calls++; return f.apply(this, a); };
}
for (const v of Object.values(THREE)) if (typeof v === 'function' && v.prototype instanceof THREE.Node) wrapClass(v);
wrapClass(THREE.Node);

function buildCount(mesh, camera) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.camera = camera;
  b.scene = new THREE.Scene();
  calls = 0;
  b.build();
  return { calls, wgsl: b.fragmentShader };
}

test('bryły gazu (przód, tył, domeny głębokie): budowa NodeBuildera bez wykładniczego pytania o typy', () => {
  const grid = new GasGrid({ N: 96, NZ: 36, slots: 4, jacobi: 15, noise3D: noiseTex(), rng: rng(7), maxHulls: 8, hullBands: 3 });
  const vol = new GasVolume({ grid, noise3D: noiseTex(), curl3D: noiseTex(), slotBase: 0 });
  const ms = vol.createMeshes({});
  const deep = vol.createDeepMeshes({});
  const ortho = new THREE.OrthographicCamera(-800, 800, 450, -450, 1, 400000);
  const persp = new THREE.PerspectiveCamera(35, 16 / 9, 10, 400000);
  const meshes = [['tył', ms.back], ['przód', ms.front], ['głęboka: przód pudła', deep.out.mesh], ['głęboka: tył pudła', deep.in.mesh]];
  assert.ok(meshes.every(([, m]) => m && m.isMesh), 'bryły powstały');
  for (const [name, mesh] of meshes) {
    for (const cam of [ortho, persp]) {
      const { calls: n, wgsl } = buildCount(mesh, cam);
      assert.ok(wgsl && wgsl.length > 1000, `${name}: WGSL zbudowany`);
      // przed poprawką: ~8,6 mln (bryła podstawowa); po: ~62 tys. — sufit z zapasem ×4
      assert.ok(n < 250000, `${name} (${cam.type}): getNodeType ${n} wywołań — wyrażenie z .toVar() czytane wiele razy? (gasVar)`);
    }
  }
});
