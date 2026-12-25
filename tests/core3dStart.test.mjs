// Prawdziwy start Core3D (`init` → `_initGpu` → `_configureRenderer` → pierwsza klatka) na atrapie karty: wyłapuje błędy JS na drodze urządzenia.
// Strażnicy tekstu źródła ich nie widzą, a w grze kończą się napisem „Gra wymaga przeglądarki z WebGPU” (2026-12-25: zmienna z innej funkcji).
import test from 'node:test';
import assert from 'node:assert/strict';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';

const A = atrapaGpu({ szer: 1280, wys: 720 }), moduly = [];
const { createShaderModule } = A.device;
A.device.createShaderModule = (d) => { moduly.push(d.label); return createShaderModule(d); };
A.device.destroy ??= () => {}; A.device.addEventListener ??= () => {}; A.device.pushErrorScope ??= () => {}; A.device.popErrorScope ??= async () => null;
Object.defineProperty(globalThis.navigator, 'gpu', { configurable: true, value: { getPreferredCanvasFormat: () => 'bgra8unorm', requestAdapter: async () => ({ features: new Set(), limits: A.device.limits, info: {}, requestDevice: async () => A.device }) } });
A.kanwa.getContext = () => A.kontekst;

test('Core3D startuje na karcie i rysuje pierwszą klatkę nowej gry', async () => {
  const { Core3D } = await import('../src/3d/core3d.js'), { stanPamieciKarty } = await import('../src/3d/pamiecKarty.js');
  Core3D.init(A.kanwa);
  Core3D.jedenSwiat = true;
  Core3D.resize(1280, 720);
  assert.equal(await Core3D.ready, true, String(Core3D.gpuError));
  assert.equal(Core3D.renderer.backend.__lekkieModuly, true, 'łata modułów shaderów na backendzie');
  Core3D.syncCamera?.({ x: 0, y: 0, zoom: 1 }, 1280, 720);
  Core3D.render();
  assert.ok(moduly.length > 0, 'klatka zbudowała pipeline’y');
  assert.equal(stanPamieciKarty.moduly > 0, true, 'moduły idą przez łatę');
  assert.deepEqual([Core3D.composerTarget.width, Core3D.sunShadowTarget.width, Core3D.planetHaloTarget.width], [1280, 1, 1]);
  assert.deepEqual(A.zle, []);
});
