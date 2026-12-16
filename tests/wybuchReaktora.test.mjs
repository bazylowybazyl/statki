// Wybuch reaktora (`src/3d/wybuchReaktora/fable/`, klej `src/gra/wnetrznosci/wybuchReaktora.js`): profil czasu, skalowanie
// z L, pula, reset, cofnięcie czasu = ta sama klatka, WGSL wszystkich materiałów budowany w Node (bez GPU).
// node --test tests/wybuchReaktora.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { wybuchDoTestow } from '../src/3d/wybuchReaktora/fable/index.js';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function buduj(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = mesh.material;
  const cel = new THREE.RenderTarget(4, 4, { depthBuffer: true });
  renderer.getRenderTarget = () => cel;
  b.build();
  return { v: b.vertexShader, f: b.fragmentShader };
}

test('wybuch reaktora: WGSL wszystkich siatek buduje się w Node, bez stałych odwróconych progów', () => {
  const w = wybuchDoTestow();
  for (const s of w.siatki) {
    const k = buduj(s);
    assert.ok(k.v.length > 100 && k.f.length > 100, s.name);
    if (process.env.ZRZUT_WGSL) console.log(`==== ${s.name}\n${process.env.ZRZUT_WGSL === 'f' ? k.f : k.v}`);
    assert.ok(!/cameraViewMatrix/.test(k.v), `${s.name}: pozycja przez modelViewMatrix`);
    for (const m of (k.v + k.f).matchAll(/smoothstep\( *([\d.-]+), *([\d.-]+),/g)) assert.ok(Number(m[1]) < Number(m[2]), `${s.name}: ${m[0]}`);
  }
});
