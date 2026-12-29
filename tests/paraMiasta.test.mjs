// Para nad kominami miasta (`materialTnPara`): materiał buduje się z partią gięta i prostą, a słup rozszerza się od wylotu.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { lights, uniform } from 'three/tsl';
import { PARA_TN, materialTnPara } from '../dema/budowa-miasta/materialTn.js';
import { brylaParyTn } from '../dema/budowa-miasta/budowleTn.js';

const renderer = new THREE.WebGPURenderer({ canvas: { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } } });
renderer.hasFeature = () => false;

test('para: oba warianty budują się, poprawne krawędzie, bez zapisu głębi', () => {
  const U = { uNoc: uniform(0), uZasilanie: uniform(1) }, { geo } = brylaParyTn();
  for (const n of ['iBmA', 'iBmB', 'iBmC']) geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
  for (const giecie of [true, false]) {
    const m = materialTnPara(U, { giecie }), b = renderer.backend.createNodeBuilder(new THREE.Mesh(geo, m), renderer);
    b.material = b.context.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.lightsNode = lights([]); b.build();
    const kod = b.vertexShader + b.fragmentShader;
    assert.doesNotMatch(kod, /\bNaN\b|Infinity|undefined/);
    assert.deepEqual([...kod.matchAll(/smoothstep\(\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*,/g)].filter((x) => +x[1] >= +x[2]).map((x) => x[0]), []);
    assert.match(b.vertexShader, new RegExp(String(PARA_TN.szerzej)), 'rozszerzanie liczy się w wierzchołkach');
    assert.ok(m.transparent && !m.depthWrite && m.forceSinglePass);
  }
});
