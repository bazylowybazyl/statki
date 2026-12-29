import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import { przygotujPole } from '../dema/planeta-seamless/pole.js';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';
import { utworzPodmuch } from '../dema/ladowanie-cytadeli/podmuch.js';
import { utworzHamowanie } from '../dema/budowa-miasta/hamowanie3D.js';

const R = 5675000, cel = { lon: 0.5, lat: 0.36 };
const hamulce = Array.from({ length: 36 }, (_, i) => {
  const a = i * 2 * Math.PI / 36;
  return { p: [120 * Math.cos(a), 120 * Math.sin(a), 10], d: [0, 0, -1], r: 8.5 };
});

test('przy objętościowym podmuchu zostaje blask gruntu bez dysku i walca pyłu', () => {
  const dysze = { hamulce, naped: [], oslona: { p: [0, 0, 8] } };
  const silniki = utworzHamowanie({ dysze, pylObjetosciowy: true });
  silniki.klatka({ pyl: 0.9, ziemia: 1 });
  assert.equal(silniki.ziemia.children.length, 1);
  assert.match(silniki.ziemia.children[0].name, /blask/);
  assert.equal(utworzHamowanie({ dysze }).ziemia.children.length, 3);
});

test('podmuch Iglicy odtwarza te same próbki na pauzie, po skoku, zmianie kamery i powrocie na mapę', () => {
  const n = 32 * 16;
  const p = przygotujPole({ width: 32, height: 16, data: new Uint8Array(4 * n), heightM: new Int16Array(n).fill(210),
    temp: new Uint8Array(n).fill(178), moist: new Uint8Array(n).fill(165) }, R, 21);
  const scena = new Scene(), ziemia = new Group();
  const rozgrzewka = [];
  const ustaw = utworzPodmuch({ warmup: { add: w => rozgrzewka.push(...w.objects()) } }, scena, p, hamulce, ziemia);
  const [pyl] = scena.children;
  assert.deepEqual(rozgrzewka, [pyl]);
  assert.ok(pyl.geometry.isInstancedBufferGeometry && !pyl.visible);
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const r = new WebGPURenderer({ canvas });
  r.hasFeature = () => false;
  const b = r.backend.createNodeBuilder(pyl, r);
  b.material = b.context.material = pyl.material;
  b.camera = new PerspectiveCamera();
  b.scene = scena;
  b.build();
  const tablice = b.uniforms.vertex.map(v => v.node.array).filter(a => a?.[0]?.isVector4);
  const zawartosc = () => tablice.map(a => a.map(v => v.toArray()));
  const lot = utworzLot({ R, grunt: 210 });
  const klatka = tp => ustaw(lot.stan(lot.przyziemienie + tp, { cel }), lot, 0.61);
  klatka(-20);
  assert.ok(!pyl.visible);
  for (let i = -150; i <= 14; i++) klatka(i / 10);
  assert.ok(pyl.visible, 'po wyłączeniu silników wciąż leci pył');
  const zapis = zawartosc();
  const punkty = tablice.find(a => a.some(v => v.x > 50));
  assert.equal(punkty.length, 8 * 24);
  for (let i = 0; i < 8; i++) {
    const teraz = punkty[i * 24], przed = punkty[i * 24 + 20];
    assert.equal(teraz.w, 0);
    assert.ok(przed.w > 0 && przed.z === 0 && Math.hypot(przed.x, przed.y) > 100);
  }
  ziemia.position.set(145, 300, 6);
  klatka(1.4);
  assert.deepEqual(pyl.position, ziemia.position);
  assert.deepEqual(zawartosc(), zapis);
  klatka(5);
  assert.ok(!pyl.visible);
  klatka(1.4);
  assert.deepEqual(zawartosc(), zapis);
  klatka(-9);
  klatka(1.4);
  assert.deepEqual(zawartosc(), zapis);
  ustaw({}, null, 0.61);
  assert.ok(!pyl.visible);
  klatka(1.4);
  assert.deepEqual(zawartosc(), zapis);
});
