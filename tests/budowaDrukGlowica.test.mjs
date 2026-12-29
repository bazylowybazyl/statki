// Druk pod głowicą: karta (`dema/budowa-miasta/drukGlowica.tsl.js`) liczy to samo co logika (`glowicaDruku.js`).
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, instanceIndex, storage, textureStore, ivec2, textureLoad, vec4, int, float } from 'three/tsl';
import { tlumacz } from './helpers/wgslNaJs.mjs';
import { DRUKOW, drukWPunkcie, tabeleDruku, uCzasDruku, ustawOpisDruku } from '../dema/budowa-miasta/drukGlowica.tsl.js';
import { chwilaDruku, drukLinia, opisGlowicy, planDruku, postepDruku } from '../src/game/cityBuilder/glowicaDruku.js';
import { czytajObrys } from '../src/game/cityBuilder/obrysyDruku.js';
import { readFileSync } from 'node:fs';

const N = 256;
const we = new THREE.DataTexture(new Float32Array(N * 4), N, 1, THREE.RGBAFormat, THREE.FloatType), wy = new THREE.StorageTexture(N, 1);
wy.type = THREE.FloatType;
const kernel = Fn(() => {
  const i = int(instanceIndex), p = textureLoad(we, ivec2(i, 0)).toVar(), D = drukWPunkcie(p.w, p.xyz);
  textureStore(wy, ivec2(i, 0), vec4(D.jest, D.pod, D.wiek, float(1)));
})().compute(N);
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
const b = renderer.backend.createNodeBuilder(kernel, renderer);
b.build();
const biegnij = tlumacz(b.computeShader), dane = new Float32Array(N * 4), wynik = new Float32Array(N * 4);
/** Uniformy i tekstury kernela z budowniczego: tablica opisów jako bufor, reszta wprost. */
function srodowisko() {
  const O = { uniformy: {}, bufory: {}, tekstury: {} };
  for (const u of b.uniforms.compute) {
    const n = u.node;
    if (n.value?.isTexture) O.tekstury[u.name] = n.value === we ? { load: (x) => Array.from(dane.subarray(x * 4, x * 4 + 4)) } : n.value === tabeleDruku ? { load: (x, y) => Array.from(tabeleDruku.image.data.subarray((y * tabeleDruku.image.width + x) * 4, (y * tabeleDruku.image.width + x) * 4 + 4)) } : { store: ([x], v) => wynik.set(v, x * 4) };
    else if (n.array) O.bufory[u.name] = Float32Array.from(n.array.flatMap((v) => v.toArray()));
    else O.uniformy[u.name] = n.value;
  }
  return O;
}
const los = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

const MODELE = JSON.parse(readFileSync(new URL('../dema/budynki-miasta/tn2/druk.json', import.meta.url), 'utf8')).modele, zPliku = (n) => czytajObrys(MODELE[n]);
const WIEZE = { h: 60, p: [{ od: 0, do: 12, c: [{ r: [-30, 30, -12, 12], m: null }] }, { od: 12, do: 60, c: [{ r: [-28, -12, -8, 8], m: null }, { r: [10, 28, -9, 9], m: null }] }] };
const DOMY = [['dom', { L: 24, W: 14, H: 14, T: 6.6 }], ['blok w poprzek', { L: 52, W: 20, H: 36, T: 12.8, os: 1, cx: 3, cy: -5 }], ['fabryka z kominem', { obrys: zPliku('tn-fz-52x54-d-z1'), L: 54.6, W: 51.8, H: 45, T: 19.1, os: 1 }],
  ['dwie wieże na cokole', { obrys: WIEZE, L: 60, W: 24, H: 60, T: 18 }], ['kombinat, dwie drukarki', { obrys: zPliku('tn-fk-156x156-w-z1'), L: 156, W: 156, H: 88.5, T: 82, plan: 2 }, 3], ['wieżowiec, dwie drukarki', { L: 40, W: 40, H: 120, T: 31, plan: 2 }, 3]];

for (const [nazwa, o, od2 = Infinity] of DOMY) {
  test(`karta = logika: ${nazwa}`, () => {
    const D = Object.assign(opisGlowicy(planDruku(o)), { od2, t0: 100, tempo: 1 / o.T }), nr = 1 + Math.floor(los() * DRUKOW);
    ustawOpisDruku(nr, D);
    let stoi = 0, nie = 0, blisko = 0;
    for (let r = 0; r < 12; r++) {
      const t = 100 + (r + 0.37) / 12 / D.tempo, p = postepDruku(D, t), pkt = [];
      uCzasDruku.value = t;
      for (let i = 0; i < N; i++) {
        const a = (los() - 0.5) * o.L, l = (los() - 0.5) * o.W, z = los() * D.H * 0.999;
        pkt.push([a, l, z]);
        dane.set([D.cx + (D.os ? -l : a), D.cy + (D.os ? a : l), z, nr], i * 4);
      }
      const S = srodowisko();
      for (let i = 0; i < N; i++) biegnij(i, S);
      for (let i = 0; i < N; i++) {
        const pP = chwilaDruku(D, ...pkt[i]), [jest, pod, wiek] = wynik.subarray(i * 4);
        if (Math.abs(p - pP) < 1e-4) continue;
        assert.equal(jest, pP <= p ? 1 : 0, `${pkt[i].map((v) => v.toFixed(1))} p=${p.toFixed(4)} pP=${pP.toFixed(4)}`);
        if (jest) { stoi++; assert.ok(Math.abs(wiek - (p - pP) / D.tempo) < 0.05, `wiek ${wiek} / ${(p - pP) / D.tempo}`); assert.ok(pod >= 0); if (pod < 3) blisko++; } else { nie++; assert.equal(pod, -1); }
      }
    }
    assert.ok(stoi > 300 && nie > 300 && blisko > 0, `${stoi} / ${nie} / ${blisko}`);
  });
}

test('budowla bez drukarki: dawna pozioma linia', () => {
  const D = Object.assign(drukLinia(30), { t0: 0, tempo: 1 / 12 });
  ustawOpisDruku(2, D);
  uCzasDruku.value = 6;
  dane.set([-40, 3, 14.9, 2, 40, -3, 14.9, 2, 0, 0, 15.2, 2]);
  const S = srodowisko();
  for (let i = 0; i < 3; i++) biegnij(i, S);
  assert.deepEqual([wynik[0], wynik[4], wynik[8]], [1, 1, 0]);
  assert.ok(Math.abs(wynik[1] - 0.1) < 1e-3, 'metry pod linią: ' + wynik[1]);
});
