// Dalekie miasto w demie lotu Bellatorem (`dema/miasto-lot/dalekieMiasto.js`): budowle generatora poza oknem zabudowy
// jako pudła z atlasu skóry — dane modeli dla shadera, wypełnienie (poza oknem, bez schowanych), WGSL z NodeBuildera w Node.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { daneModeliDalekich, wypelnijDalekie, utworzDalekieMiasto, pudlaCzesci, VEC4_DALEKIE, PUDLA_NA_BUDYNEK } from '../dema/miasto-lot/dalekieMiasto.js';
import { VEC4_NA_MODEL } from '../dema/miasto-lot/skoraBudynkow.js';

/** Atlas „na niby”: dwa modele, afin widoków z numerów, pudła, sloty, tekstury 1 × 1. */
function atlasNaNiby() {
  const dane = new Float32Array(VEC4_NA_MODEL * 4 * 2);
  for (let i = 0; i < dane.length; i++) dane[i] = i + 1;
  const tex = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
  return {
    dane, pudla: [{ min: [-10, -20, 0], max: [10, 20, 100] }, { min: [-5, -5, 0], max: [5, 5, 300] }],
    slot: new Map([['lz-a', 0], ['ccg-b', 1]]), tekstura: tex(), teksturaEmisji: tex(),
  };
}

test('dane modeli: pięć afin widoków i liczby modelu z atlasu, potem min i max pudła', () => {
  const a = atlasNaNiby();
  const d = daneModeliDalekich(a);
  assert.equal(d.length, VEC4_DALEKIE * 4 * 2);
  for (let m = 0; m < 2; m++) {
    for (let k = 0; k < VEC4_NA_MODEL * 4; k++) assert.equal(d[VEC4_DALEKIE * 4 * m + k], a.dane[VEC4_NA_MODEL * 4 * m + k]);
    const o = VEC4_DALEKIE * 4 * m + 4 * VEC4_NA_MODEL;
    assert.deepEqual(Array.from(d.subarray(o, o + 3)), a.pudla[m].min);
    assert.deepEqual(Array.from(d.subarray(o + 4, o + 7)), a.pudla[m].max);
  }
});

test('wypełnienie: tylko pozycje poza oknem, bez schowanych; rekord (x, y, cos, sin, slot, min, max) na pudło części', () => {
  const P = [{ x: 0, y: 0, obrot: 0 }, { x: 5000, y: 0, obrot: Math.PI / 2 }, { x: 0, y: -8000, obrot: 0.3 }, { x: 900, y: 0, obrot: 0 }];
  const kand = Int32Array.from([0, 0, 1, 1, 2, 0, 3, 1]);
  // slot 0: jedno pudło modelu; slot 1: podest i wieża
  const pudla = [Float32Array.from([-10, -20, 0, 10, 20, 100]), Float32Array.from([-5, -5, 0, 5, 5, 30, -2, -2, 30, 2, 2, 300])];
  const dane = new Float32Array(16 * 8);
  const ukryte = new Set([2]);
  const n = wypelnijDalekie(dane, kand, P, (i) => ukryte.has(i), 0, 0, 1000, pudla);
  assert.equal(n, 2, 'w oknie: 0 i 3; schowana: 2; pozycja 1 — dwa pudła (podest, wieża)');
  assert.ok(Math.abs(dane[0] - 5000) < 1e-9 && Math.abs(dane[2]) < 1e-9 && Math.abs(dane[3] - 1) < 1e-9);
  assert.equal(dane[4], 1);
  assert.deepEqual(Array.from(dane.subarray(8, 11)), [-5, -5, 0]);
  assert.deepEqual(Array.from(dane.subarray(16 + 12, 16 + 15)), [2, 2, 300], 'wieża: własna wysokość');
  ukryte.clear();
  assert.equal(wypelnijDalekie(dane, kand, P, () => false, 0, 0, 1000, pudla), 3);
  assert.equal(wypelnijDalekie(dane, kand, P, () => false, 0, 0, 100000, pudla), 0, 'okno na całe miasto — bez pudeł');
});

test('pudła części szablonu: podest i wieże w układzie modelu (komórki, warstwy), za dużo części — null', () => {
  const sz = { dx: 10, gx0: -50, gy0: -30, czesci: [
    { rodzaj: 'podest', i0: 0, i1: 9, j0: 0, j1: 5, kb: 0, kt: 2 },
    { rodzaj: 'wieza', i0: 3, i1: 5, j0: 1, j1: 3, kb: 3, kt: 29 },
  ] };
  assert.deepEqual(Array.from(pudlaCzesci(sz)), [-50, -30, 0, 50, 30, 30, -20, -20, 30, 10, 10, 300]);
  assert.equal(pudlaCzesci({ ...sz, czesci: [] }), null);
  assert.equal(pudlaCzesci({ ...sz, czesci: new Array(PUDLA_NA_BUDYNEK + 1).fill(sz.czesci[1]) }), null);
});

test('WGSL pudeł: buduje się, bufory storage w granicach, piksel bez pokrycia odpada (test alfy)', () => {
  const scena = new THREE.Scene();
  const P = [{ x: 9000, y: 0, obrot: 0 }, { x: -9000, y: 100, obrot: 1 }];
  const miasto = {
    uklad: { pozycje: P }, plikPozycji: (i) => (i === 0 ? 'lz-a' : 'ccg-b'), czyUkryta: () => false,
    okno: { x: 0, y: 0, R: 7000 }, poOknie: [],
  };
  const dal = utworzDalekieMiasto({ miasto, atlas: atlasNaNiby(), U: { uNoc: uniform(0), uZasilanie: uniform(1) } });
  assert.equal(miasto.poOknie.length, 1, 'wypełnienie przy każdym przeliczeniu okna');
  assert.deepEqual(dal.stats(), { kandydaci: 2, pudla: 2 });
  miasto.poOknie[0](0, 0, 20000);
  assert.equal(dal.stats().pudla, 0);
  assert.equal(dal.siatka.visible, false);
  const przywroc = dal.rozgrzewka();
  assert.equal(dal.siatka.geometry.instanceCount, 2);
  przywroc();
  scena.add(dal.siatka);
  const kam = new THREE.OrthographicCamera();
  kam.position.set(0, -500, 800);
  kam.lookAt(0, 0, 0);
  kam.updateMatrixWorld();
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  dal.siatka.geometry.instanceCount = 2;
  const b = renderer.backend.createNodeBuilder(dal.siatka, renderer);
  b.scene = scena; b.camera = kam; b.material = dal.siatka.material;
  b.build();
  const nStorage = (kod) => (kod.match(/var<storage/g) || []).length;
  assert.ok(nStorage(b.vertexShader) <= 8 && nStorage(b.fragmentShader) <= 8, `storage: ${nStorage(b.vertexShader)} / ${nStorage(b.fragmentShader)}`);
  for (const kod of [b.vertexShader, b.fragmentShader]) assert.ok(!/NaN/.test(kod));
  assert.ok(/discard/.test(b.fragmentShader), 'test alfy (pokrycie z atlasu B)');
});
