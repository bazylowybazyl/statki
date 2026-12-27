// Przesiew nie zmienia kolejności ani progu ostatecznej decyzji. Osiem narożników jak w oktawaKraterow().
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, szum3D } from '../src/game/planeta21/pole.js';
import { kandydaciKraterow, wybierzMaskeKraterow, PROGI_KRATEROW as progi } from '../dema/planeta-seamless/krateryTSL.js';
import * as T from '../scripts/planety/reguly/tslCpu.mjs';

test('Mars — dobór maski w TSL obejmuje oba brzegi każdego przedziału K', () => {
  assert.deepEqual(progi, [0.10, 0.25, 0.43, 0.66]);
  const granice = progi.map(Math.fround), bity = [3, 31, 127, 191];
  const K = Float32Array.from([0, ...granice.flatMap(x => [x - 1e-6, x, x + 1e-6]), 1]);
  T.paczka(K.length);
  const maski = wybierzMaskeKraterow(T, T.vec4(...bity.map(x => x / 255)), new T.V([K]), granice).c[0];
  for (let i = 0; i < K.length; i++) {
    const j = granice.findIndex(x => K[i] <= x);
    assert.equal(Math.round(maski[i] * 255), j < 0 ? 255 : bity[j], 'K=' + K[i]);
  }
});

test('Mars — każdy kanał przesiewu pokrywa wszystkie dopuszczalne kratery, łącznie ze szwami', () => {
  const szum = szum3D(21), rgba = kandydaciKraterow(szum, progi), M = N - 1;
  assert.equal(rgba.length, 4 * N ** 3);
  const adres = (x, y, z) => 4 * ((13 * x & M) + N * ((19 * y & M) + N * (23 * z & M)));
  for (let z = -N; z < 0; z++) for (let y = -N / 2; y < N / 2; y++) for (let x = 0; x < N; x++) {
    const n = adres(x, y, z);
    for (let k = 0; k < 8; k++) {
      const i = adres(x + (k & 1), y + (k >> 1 & 1), z + (k >> 2));
      const los = (5 * szum[i] + 11 * szum[i + 1] + 17 * szum[i + 2] + 29 * szum[i + 3]) & 255;
      const prog = 0.9 * (los / 255), gpu = Math.fround(los * Math.fround(0.9 / 255));
      for (let j = 0; j < 4; j++) {
        const jest = rgba[n + j] & (1 << k);
        if (jest ? prog > progi[j] + 0.9 / 255 + 1e-7 : prog <= progi[j] || gpu <= Math.fround(progi[j])) {
          assert.fail(`komórka ${x},${y},${z}, bit ${k}, K ≤ ${progi[j]}, próg ${prog}, maska ${rgba[n + j]}`);
        }
      }
    }
  }
});
