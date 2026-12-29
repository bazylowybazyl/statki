import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { Fn, float, positionLocal, vec2, vec3, vec4 } from 'three/tsl';
import { Ocean, OSIE } from '../src/3d/ocean/ocean.js';
import { CASCADE_SIZES, cascadeBands, FFT_SIZE } from '../src/3d/ocean/params.js';
import { gaussianPairs } from '../src/3d/ocean/noise.js';
import { probkaOceanu } from '../src/3d/ocean/tafla.js';
import { parametryFal } from '../dema/planeta-seamless/woda.js';

const s = { x: -4132550.37, y: 624318.83, z: 2815531.37 };
function proba() {
  let krok;
  const ocean = new Ocean({ addFxStep: k => { krok = k; } });
  const praca = [], ctx = { renderer: { compute: k => praca.push(k.map(p => Array.isArray(p.count) ? [...p.count] : p.count)) } };
  return { ocean, krok, praca, ctx, klatka: (h, t) => { ocean.klatka(s, h, t, 9.81); krok.update(ctx); } };
}

test('ocean: pasma JONSWAP są rozłączne i powtarzalne, z innym szumem dla każdej skali', () => {
  const p = cascadeBands();
  assert.equal(p[0][0], 0);
  for (let i = 1; i < p.length; i++) {
    assert.equal(p[i - 1][1], p[i][0]);
    assert.ok(p[i][0] < Math.PI * FFT_SIZE / CASCADE_SIZES[i]);
  }
  const a = gaussianPairs(32, 1337);
  assert.deepEqual(a, gaussianPairs(32, 1337));
  assert.notDeepEqual(a, gaussianPairs(32, 1337 + 7919));
  assert.ok(a.every(Number.isFinite));
});

test('ocean: rozgrzewka, pauza, spadek liczby transformat z wysokością i przełącznik F2', () => {
  const { ocean, krok, praca, ctx, klatka } = proba();
  krok.warm(ctx);
  assert.equal(praca[0].length, 5);
  const N = FFT_SIZE, pole = N * N;
  klatka(10, 0); klatka(10, 0); krok.update(ctx);
  assert.equal(ocean.kroki, 1);
  assert.deepEqual(praca[1], [3 * pole, [N, 6, 1], [N, 6, 1], 3 * pole]);
  klatka(500, 0.1);
  assert.deepEqual(praca[2], [2 * pole, [N, 4, 1], [N, 4, 1], 2 * pole]);
  assert.ok(Math.abs(ocean.gpu.zanik.value.x - Math.exp(-0.1)) < 1e-8);
  klatka(1700, 0.2);
  assert.deepEqual(praca[3], [pole, [N, 2, 1], [N, 2, 1], pole]);
  klatka(20000, 0.3);
  assert.equal(ocean.kaskady, 0);
  ocean.ustaw('dawny'); klatka(10, 0.4);
  assert.equal(praca.length, 4);
  ocean.ustaw('fft'); klatka(10, 0.4);
  assert.equal(ocean.kaskady, 3);
  assert.equal(ocean.gpu.zanik.value.lengthSq(), 0);
  klatka(500, 0.5); klatka(10, 0.6);
  assert.ok(ocean.gpu.zanik.value.x > 0 && ocean.gpu.zanik.value.y > 0);
  assert.equal(ocean.gpu.zanik.value.z, 0);
  for (const stan of ['sztorm', 'spokoj', 'fft']) {
    ocean.ustaw(stan); klatka(10, 0.6);
    assert.equal(praca.at(-1).length, 5, 'zmiana wiatru przelicza widmo także na pauzie');
    assert.equal(ocean.gpu.zanik.value.lengthSq(), 0);
    ocean.ustaw(stan); klatka(10, 0.7);
    assert.equal(praca.at(-1).length, 4, 'ten sam wiatr korzysta z gotowego widma');
  }
});

test('ocean: po przesunięciu kamery o kilometry faza w tym samym punkcie pozostaje stała', () => {
  const { ocean } = proba();
  ocean.klatka(s, 12, 0, 9.81);
  const fazy = ocean.kod.fazy.map(f => f.value.toArray());
  const d = [2048.5, -3762.25, 173.625];
  ocean.klatka({ x: s.x + d[0], y: s.y + d[1], z: s.z + d[2] }, 12, 0, 9.81);
  for (let i = 0; i < CASCADE_SIZES.length; i++) for (let j = 0; j < 2; j++) {
    const dot = OSIE[i][j].reduce((r, x, k) => r + x * d[k], 0);
    const roznica = ocean.kod.fazy[i].value.getComponent(j) - dot / CASCADE_SIZES[i] - fazy[i][j];
    assert.ok(Math.abs(roznica - Math.round(roznica)) < 1e-8);
  }
});

test('ocean: WGSL transformat, jednej tablicy tekstur i odczytów w obu etapach', () => {
  const { ocean } = proba();
  const r = new T.WebGPURenderer({ canvas: { width: 1, height: 1 } });
  r.hasFeature = () => false;
  for (const k of ocean.gpu.rozgrzewka) {
    const b = r.backend.createNodeBuilder(k, r);
    b.build();
    assert.doesNotMatch(b.computeShader, /NaN|undefined|Infinity/);
    if (k.name.includes('FFT')) assert.equal(b.computeShader.match(/workgroupBarrier/g).length, 9);
    if (k.name === 'oceanTafla') assert.match(b.computeShader, /texture_storage_2d_array<rgba16float/);
  }
  const u = { ladowisko: { ocean: ocean.kod }, fale: parametryFal() };
  const mat = new T.MeshBasicNodeMaterial();
  mat.positionNode = Fn(() => {
    const f = vec4(0).toVar();
    probkaOceanu(u, positionLocal, float(1), false, f);
    return positionLocal.add(f.xyz);
  })();
  mat.colorNode = Fn(() => {
    const f = vec4(0).toVar(), p = float(0).toVar();
    probkaOceanu(u, vec3(vec2(1), 0), float(0.1), true, f, p);
    return f.xyz.add(p);
  })();
  const b = r.backend.createNodeBuilder(new T.Mesh(new T.PlaneGeometry(), mat), r);
  b.material = b.context.material = mat;
  b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.build();
  for (const kod of [b.vertexShader, b.fragmentShader]) {
    assert.equal(kod.match(/texture_2d_array<f32>/g).length, 1);
    assert.equal(kod.match(/textureSampleLevel/g).length, 6);
  }
});
