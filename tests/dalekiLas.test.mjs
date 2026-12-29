import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { KOMORKA, parametryLasu, ustawFazeLasu } from '../dema/planeta-seamless/dalekiLas.js';
import { scenaPlanety } from '../dema/planeta-seamless/planeta.js';
import { przygotujPole } from '../dema/planeta-seamless/pole.js';

const R = 5675000, E = new THREE.Vector3(0, 0, 1), N = new THREE.Vector3(0, 1, 0);
const punkt = (e, n) => ({ x: R, y: n, z: e });

test('krata dalekich koron stoi w miejscu, gdy kamera leci', () => {
  const las = parametryLasu(), f = las.faza.value;
  ustawFazeLasu(las, punkt(0, 0), E, N);
  assert.deepEqual([f.x, f.y], [0, 0], 'pierwsze ustawienie tylko zapamiętuje miejsce');
  ustawFazeLasu(las, punkt(10 * KOMORKA, 0), E, N);
  assert.ok(Math.abs(f.x - 10) < 1e-9 && f.y === 0, 'dziesięć komórek na wschód');
  ustawFazeLasu(las, punkt(10 * KOMORKA, -2.5 * KOMORKA), E, N);
  assert.ok(Math.abs(f.y - (4096 - 2.5)) < 1e-9, 'faza zawija się w okresie kraty');
  // Punkt gruntu o stałym miejscu na planecie ma w osiach kamery współrzędne
  // pomniejszone o jej drogę. Suma z fazą wskazuje wciąż tę samą komórkę.
  const pien = [33.25, 7.5];
  const komorka = () => [f.x + (pien[0] * KOMORKA - las.stan.z) / KOMORKA, f.y + (pien[1] * KOMORKA - las.stan.y) / KOMORKA];
  const przed = komorka();
  for (let i = 1; i <= 400; i++) ustawFazeLasu(las, punkt(10 * KOMORKA + i * 37.3, -2.5 * KOMORKA + i * 11.9), E, N);
  const po = komorka();
  const okres = v => Math.abs(v - 4096 * Math.round(v / 4096));
  assert.ok(okres(po[0] - przed[0]) < 1e-6 && okres(po[1] - przed[1]) < 1e-6);
});

test('skok kamery w inne miejsce planety nie przesuwa kraty', () => {
  const las = parametryLasu(), f = las.faza.value;
  ustawFazeLasu(las, punkt(0, 0), E, N);
  ustawFazeLasu(las, punkt(100, 50), E, N);
  const [x, y] = [f.x, f.y];
  ustawFazeLasu(las, punkt(2500000, -900000), E, N);
  assert.deepEqual([f.x, f.y], [x, y]);
  ustawFazeLasu(las, punkt(2500000 + KOMORKA, -900000), E, N);
  assert.ok(Math.abs(f.x - x - 1) < 1e-9, 'po skoku lot liczy się dalej');
});

test('grunt rysuje dalekie korony', () => {
  const w = 32, h = 16;
  const d = { width: w, height: h, data: new Uint8Array(w * h * 4),
    heightM: new Int16Array(w * h).fill(210), temp: new Uint8Array(w * h), moist: new Uint8Array(w * h) };
  const g = new THREE.BoxGeometry();
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
  const buk = { manifest: { odmiany: [0, 1, 2].map(i => ({ lod: [{ wezel: 'buk' }, { wezel: 'buk' }], srodekObrazka: [0, 0, 7 + i], bokObrazka: 18 + i })),
      impostory: { azymuty: 8, elewacje: [20, 50, 80] } }, geometrie: new Map([['buk', g]]),
    tekstury: { kora: new THREE.Texture(), liscie: new THREE.Texture(), imp: new THREE.Texture(), impN: new THREE.Texture() } };
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const { scena } = scenaPlanety(przygotujPole(d, R, 21), null, false, null, buk);
  const kamera = new THREE.PerspectiveCamera();
  const kod = obiekt => {
    const b = renderer.backend.createNodeBuilder(obiekt, renderer);
    b.material = b.context.material = obiekt.material;
    b.scene = scena;
    b.camera = kamera;
    b.build();
    return b.fragmentShader;
  };
  const grunt = kod(scena.children[0]);
  assert.doesNotMatch(grunt, /NaN|Infinity|undefined/);
  // Losowanie pni PCG i pętla po kolumnach kraty trafiają do shadera gruntu.
  assert.match(grunt, /747796405u/);
  assert.match(grunt, /277803737u/);
});
