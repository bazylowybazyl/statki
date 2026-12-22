// Wspólne światło ringu 21: siatka latarni w planie miasta i osie działki, którymi materiał domów czyta plan (bez GPU).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIATKA_LAMP, lampyPlanu21, siatkaLamp, swiatloLatarniCpu } from '../src/game/ringStocznia/lampyUlic21.js';
import { PLAN_TN as P, rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { FloatType, StorageTexture, Vector3 } from 'three/webgpu';
import { Fn, textureStore, uniform, uvec2, vec4 } from 'three/tsl';
import { obejmijSwiatla, scisnijWalke } from '../src/3d/ringStocznia/swiatloRingu.js';
import { kerneleWNode, mur } from './helpers/giRinguCpu.mjs';
import { ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';

const droga = (s0, t0, s1, t1, w, pas, flagi = 0) => [s0, t0, 0, s1, t1, 0, 0, 0, w, pas, flagi, (s0 + s1) / 2];

test('Światło ringu 21: latarnie stoją parami po obu stronach szerokiej ulicy, wąska i krótka ich nie ma', () => {
  const r = new Float32Array([...droga(1000, 500, 1060, 500, 42, 9), ...droga(3000, 500, 3060, 500, 14, 11), ...droga(5000, 500, 5020, 500, 42, 9), ...droga(7000, 500, 7060, 500, 42, 0, 1)]);
  const S = lampyPlanu21(r);
  assert.equal(S.n, 3);
  assert.deepEqual([S.lampy[0], S.lampy[4]], [1030, 1030]);
  assert.ok(Math.abs(Math.abs(S.lampy[1] - 500) - 21 * .961) < 1e-3 && Math.abs(S.lampy[1] + S.lampy[5] - 1000) < 1e-3);
  assert.equal(lampyPlanu21(r, new Uint8Array([1, 0, 0, 0])).n, 1, 'odcinek przy semaforze bez latarni');
});

test('Światło ringu 21: komórka zna każdą lampę w zasięgu, także przez szew planu', () => {
  let ziarno = 7;
  const los = () => (ziarno = (ziarno * 16807) % 2147483647) / 2147483647;
  const lampy = new Float32Array(4 * 400);
  for (let i = 0; i < 400; i++) lampy.set([(los() * 900 - 450 + P.L) % P.L, los() * 700, 10, 1], 4 * i);
  const S = siatkaLamp(lampy), { krok, nx, ny, zasieg } = SIATKA_LAMP;
  for (let q = 0; q < 3000; q++) {
    const s = (los() * 900 - 450 + P.L) % P.L, t = los() * 700, c = Math.floor(t / krok) * nx + Math.floor(s / krok);
    const lista = new Set(S.indeks.subarray(S.indeks[2 * c], S.indeks[2 * c] + S.indeks[2 * c + 1]));
    for (let i = 0; i < 400; i++) {
      let ds = lampy[4 * i] - s; ds -= P.L * Math.round(ds / P.L);
      if (Math.hypot(ds, lampy[4 * i + 1] - t) < zasieg) assert.ok(lista.has(i), `lampa ${i} poza listą komórki ${c}`);
    }
  }
  assert.equal(S.indeks.length, 2 * nx * ny + S.razem);
});

test('Światło ringu 21: fasada zwrócona do latarni jest jasna, odwrócona ciemna, poza zasięgiem zero', () => {
  const S = siatkaLamp(new Float32Array([10, 1000, 10.3, 1]));
  const przod = swiatloLatarniCpu(S, 22, 1000, 5, -1, 0, 0);
  assert.ok(przod > .2, 'przód ' + przod);
  assert.equal(swiatloLatarniCpu(S, 22, 1000, 5, 1, 0, 0), 0);
  assert.ok(Math.abs(swiatloLatarniCpu(S, P.L - 2, 1000, 5, 1, 0, 0) - przod) < 1e-6, 'przez szew planu');
  assert.equal(swiatloLatarniCpu(S, 70, 1000, 5, -1, 0, 0), 0);
});

test('Światło ringu 21: ramka świateł obejmuje zasięg każdego, bez świateł jest pusta', () => {
  const lights = new Float32Array(48), a = new Vector3(), b = new Vector3();
  lights.set([100, -50, 20, 30], 0); lights.set([-400, 10, 900, 100], 16);
  obejmijSwiatla({ lights, count: 2 }, a, b);
  assert.deepEqual([...a.toArray(), ...b.toArray()], [-500, -90, -10, 130, 110, 1000]);
  obejmijSwiatla({ lights, count: 0 }, a, b);
  assert.ok(a.x > b.x && a.y > b.y && a.z > b.z);
});

test('Światło ringu 21: materiał domów czyta plan w osiach działki', () => {
  const r = 6025000, o = { r, kat: .3, obwod: 2 * Math.PI * r, krok: 1892 }, rama = ramaMiasta21(o, rozwiniecie21(o));
  const p = (s, t, kat = 0) => ({ ...rama.punkt(s, t, 0, {}, kat) }), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const od = (a, b) => [(a.x - b.x) / 10, (a.y - b.y) / 10, (a.z - b.z) / 10];
  for (const [s, t] of [[5000, 3000], [21000, 7000], [30000, 16000]]) for (const kat of [0, .5, 2.1, 4]) {
    const O = p(s, t), es = od(p(s + 10, t), O), et = od(p(s, t + 10), O), a = p(s, t, kat), c = Math.cos(kat), d = Math.sin(kat);
    const X = [a.ax, a.ay, a.az], Y = [a.ny * a.az - a.nz * a.ay, a.nz * a.ax - a.nx * a.az, a.nx * a.ay - a.ny * a.ax];
    for (const [w, e] of [[dot(X, es), c], [dot(X, et), d], [dot(Y, es), d], [dot(Y, et), -c]]) assert.ok(Math.abs(w - e) < .03, `kąt ${kat}: ${w} ≠ ${e}`);
  }
  const zrodlo = readFileSync(new URL('../src/3d/ringStocznia/materialMetropolii.js', import.meta.url), 'utf8');
  assert.match(zrodlo, /proj=vec2\(dot\(P\.xy,plan\.zw\),dot\(P\.xy,vec2\(plan\.w,plan\.z\.negate\(\)\)\)\)/);
});

test('Światło ringu 21: krzywa wybuchów zostawia słabe światło, ogranicza silne, a barwy nie rozbiela', async () => {
  const K = await kerneleWNode(mur(0, 0)), E = uniform(new Vector3()), cel = new StorageTexture(4, 1);
  cel.name = 'krzywa walki'; cel.type = FloatType;
  const kernel = Fn(() => { textureStore(cel, uvec2(0, 0), vec4(scisnijWalke(E.toVar()), 1)); })().compute(1);
  const licz = (moc, b) => { E.value.set(...b).multiplyScalar(moc * .38); return K.odczytaj(kernel, cel.name, () => null)[0].slice(0, 3); };
  assert.deepEqual(licz(0, [1, 1, 1]), [0, 0, 0]);
  for (const b of [[1, .72, .45], [.55, .85, 1], [1, .5, .2]]) {   // rakieta, Yamato, działo okrętu
    const k = b.indexOf(1), szczyt = [.3, 1, 6, 26, 120, 840].map((m) => licz(m, b)[k]);
    assert.ok(Math.abs(szczyt[0] / (.3 * .38) - 1) < .1, 'skraj plamy: ' + szczyt[0]);
    for (let i = 1; i < szczyt.length; i++) assert.ok(szczyt[i] > 1.2 * szczyt[i - 1], 'jaśniejsze źródło daje jaśniejsze ognisko');
    assert.ok(szczyt[2] > .8 && szczyt[3] < 3 && szczyt[4] < 7, `rakieta ${szczyt[2]}, Gungnir ${szczyt[3]}, bomba ${szczyt[4]}`);
    for (const m of [1, 26, 120]) { const w = licz(m, b); for (let i = 0; i < 3; i++) assert.ok(w[i] / w[k] <= b[i] + 1e-6 && w[i] / w[k] > .25 * b[i], `barwa ${b} → ${w}`); }
  }
});
