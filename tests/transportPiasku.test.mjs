import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { vec2 } from 'three/tsl';
import { TransportPiasku } from '../dema/planeta-seamless/transportPiasku.js';
import { WIATR, LICZBA } from '../dema/planeta-seamless/transportPiaskuTSL.js';

const pustynia = { teren: 380, brt: 1, piasek: 0.96, snieg: 0, lodowiec: 0, kra: 0 };
function scena() {
  const miejsce = { x: 12000000, y: -6150000, g: 3.71 };
  const grupa = new T.Group();
  grupa.position.set(miejsce.x + 3389880, -miejsce.y, 0);
  grupa.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2);
  const uniformy = { E: { value: new T.Vector3(0, 0, 1) }, N: { value: new T.Vector3(0, 1, 0) } };
  const core = { scene: new T.Scene(), warmup: { add(w) { core.w = w; } }, addFxStep(k) { core.k = k; } };
  const p = new TransportPiasku(core, { uniformy, wysokosc(xy, zPiaskiem) {
    assert.equal(zPiaskiem, true);
    return vec2(xy.x.mul(0.1), 1);
  } }, miejsce, new T.PerspectiveCamera());
  const log = [], ctx = { renderer: { compute: a => log.push(a) } };
  function klatka(t, s = pustynia, dysze = null, wys = 60) {
    p.klatka(t, grupa, s, wys, 0.9, dysze);
    core.k.update(ctx);
  }
  return { p, grupa, miejsce, core, ctx, log, klatka };
}

test('piasek: siatka i oba kernele w rozgrzewce, odczyt pakietów w wierzchołku', () => {
  const { p, core, ctx, log } = scena();
  core.k.warm(ctx);
  assert.deepEqual(log, [[p.gpu.mapa, p.gpu.krok]]);
  assert.equal(core.w.phase, 'loading');
  assert.deepEqual(core.w.objects(), [p.gpu.mesh]);
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new T.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  for (const o of [...p.oba, p.gpu.mesh]) {
    const b = renderer.backend.createNodeBuilder(o, renderer);
    if (o.material) {
      b.material = b.context.material = o.material;
      b.scene = core.scene;
      b.camera = new T.PerspectiveCamera();
    }
    b.build();
    assert.doesNotMatch(b.computeShader || b.vertexShader + b.fragmentShader, /NaN|undefined/);
    assert.match(b.computeShader || b.vertexShader, /var<storage/);
    if (o === p.gpu.krok) assert.match(b.computeShader, /3\.71/);
  }
});

test('piasek: poza piaskiem, na wysokości i w pauzie nie ma kolejnych obliczeń', () => {
  const { klatka, p, log } = scena();
  for (const warunek of [{ piasek: 0 }, { brt: -1 }, { teren: -5 }, { snieg: 1 }, { kra: 1 }, { lodowiec: 1 }])
    klatka(1, { ...pustynia, ...warunek });
  klatka(2, pustynia, null, 3000);
  assert.equal(log.length, 0);
  klatka(3);
  assert.equal(p.gpu.mesh.geometry.instanceCount, WIATR);
  assert.equal(p.gpu.krok.count, WIATR);
  assert.equal(p.gpu.czas.value.z, 1);
  klatka(3);
  klatka(3.01);
  assert.equal(log.length, 1);
  assert.ok(Math.abs(p.gpu.widok.value.x - 0.01) < 1e-8);
  klatka(3.04);
  assert.deepEqual(log, [p.oba, p.gpu.krok]);
  assert.equal(p.stat.wiatr, 2);
  p.wl = false;
  klatka(3.12);
  assert.equal(p.gpu.mesh.visible, false);
  assert.equal(log.length, 2);
});

test('piasek jest zakotwiczony w planecie, zmiana pola przelicza pakiety i zachowuje ułamki metra', () => {
  const { klatka, grupa, miejsce, p } = scena();
  klatka(1);
  const { mesh, rama, czas } = p.gpu;
  const przed = mesh.position.clone();
  grupa.position.y += 15;
  klatka(1.05);
  assert.equal(p.stat.mapy, 1);
  assert.ok(mesh.position.equals(przed));
  miejsce.x += 400;
  grupa.position.x += 400;
  grupa.position.y += 190.125;
  klatka(1.1);
  assert.equal(p.stat.mapy, 2);
  assert.equal(czas.value.w, 1);
  assert.equal(czas.value.z, 0);
  assert.ok(mesh.position.equals(grupa.position));
  assert.ok(new T.Vector3(2, 8, 1).applyMatrix4(rama.value).distanceTo(new T.Vector3(2, -197.125, 1)) < 1e-6);
  const faza = p.gpu.wiatr.value.y * 205.125 * 0.046;
  assert.ok(Math.abs(Math.sin(p.gpu.porywy.value.x) - Math.sin(faza)) < 1e-6);
  klatka(0);
  assert.equal(czas.value.z, 1);
  assert.equal(czas.value.w, 0);
});

test('przy skośnym widoku mapa wysokości, pakiety i źródła trafiają razem pod środek kadru', () => {
  const { klatka, grupa, p } = scena();
  p.kamera.matrixWorld.makeRotationX(Math.PI / 4);
  const cele = Array.from({ length: 8 }, () => new T.Vector4(3389880, 1300, 0, 1));
  const strugi = { cele, rodzaj: cele.map(() => new T.Vector4(0, 1, 0, 10)), piasek: new Float32Array(8).fill(1) };
  klatka(1, pustynia, strugi, 1300);
  assert.ok(Math.abs(p.gpu.przesuniecie.value.y - 1300) < 1e-6);
  assert.ok(Math.abs(p.gpu.mesh.position.y - grupa.position.y - 1300) < 1e-6);
  assert.ok(Math.abs(p.gpu.dysze[0].y) < 1e-6);
  assert.equal(p.maska, 255);
});

test('piasek: tylko lokalny aktywny wylot na wydmie zastępuje zwykły pył, potem osad opada', () => {
  const { klatka, p } = scena();
  const cele = Array.from({ length: 8 }, () => new T.Vector4(3389880, 39.25, 16, 1.3));
  const strugi = { cele, rodzaj: cele.map(() => new T.Vector4(0, 1, 0, 11)), piasek: [0, 1, 1, 1, 0.2, 0, 0, 0] };
  cele[1].w = 0;
  cele[2].y = 1900;
  klatka(1, pustynia, strugi);
  assert.equal(p.gpu.mesh.geometry.instanceCount, LICZBA);
  assert.equal(p.gpu.krok.count, LICZBA);
  assert.equal(p.maska, 1 << 3);
  assert.equal(p.stat.dysze, 1);
  const d = p.gpu.dysze[3];
  assert.ok(Math.abs(d.x + 16) < 1e-5 && d.y === 39.25 && d.w === 1);
  klatka(1.1);
  assert.equal(d.w, 0);
  assert.equal(p.stat.dysze, 1);
  assert.equal(p.gpu.mesh.geometry.instanceCount, LICZBA);
  for (let i = 1; i < 50; i++) klatka(1.1 + i * 0.1);
  assert.equal(p.gpu.mesh.geometry.instanceCount, WIATR);
  assert.equal(p.gpu.krok.count, WIATR);
});
