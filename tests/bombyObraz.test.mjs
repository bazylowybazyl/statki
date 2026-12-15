// Bomby nowej gry — OBRAZ (`src/3d/bomby/`): WGSL materiałów kłębów, smug, poświat, kadłubków i kul budowany w Node
// (bez GPU), wierzchołki z `modelViewMatrix` (duże liczby świata tylko na CPU — nie `cameraViewMatrix` z pozycją świata),
// pule efektów: pozycje względem początku klatki, bez alokacji ponad pule; tekstura szumu jak w demie.
// node --test tests/bombyObraz.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;         // jak w grze (Core3D): modelViewMatrix składany na CPU w double
function buildRender(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

test('bomby: WGSL kłębów, smug, poświat, kadłubków i kul buduje się; wierzchołki z modelViewMatrix', async () => {
  const { utworzEfektyBomb } = await import('../src/3d/bomby/efektyBomb3D.js');
  const { utworzKuleBomb } = await import('../src/3d/bomby/kuleBomb3D.js');
  const grupa = new THREE.Group();
  const e = utworzEfektyBomb({ grupa, kulMax: 64, sladowMax: 4, punktowSladu: 16, poswiatMax: 32, kadlubkowMax: 4 });
  const k = utworzKuleBomb(grupa);
  for (const m of [...e.siatki, k.siatki[0], k.siatki[k.siatki.length - 1]]) {
    const w = buildRender(m);
    assert.ok(w.vertex.length > 100 && w.fragment.length > 100, `${m.name}: WGSL`);
    if (/kłęby|smugi|poświaty/.test(m.name)) assert.ok(!/cameraViewMatrix/.test(w.vertex), `${m.name}: bez cameraViewMatrix w wierzchołkach`);
  }
});

test('bomby: pule efektów — pozycje względem początku klatki (małe liczby przy dużym świecie)', async () => {
  const { utworzEfektyBomb } = await import('../src/3d/bomby/efektyBomb3D.js');
  const grupa = new THREE.Group();
  const e = utworzEfektyBomb({ grupa, kulMax: 64, sladowMax: 4, punktowSladu: 16, poswiatMax: 32, kadlubkowMax: 4 });
  const P = [5.2e6, -3.1e6, 40];
  e.poczatekKlatki(P[0], P[1], P[2]);
  e.kleb(P[0] + 100, P[1] - 50, P[2] + 10, 10, 0, 0, 20, 60, 5, 0.5, 0.3, 0.3, 0.3);
  e.swiatlo(P[0] + 7, P[1], P[2], P[0] + 7, P[1], P[2], 30, 1, 1, 1, 5, 2);
  const s = e.slad(3, 20, 3, 0.4, 0.8, 0.8, 0.8);
  e.punktSladu(s, P[0], P[1], P[2], true); e.punktSladu(s, P[0] + 200, P[1], P[2], true);
  const kam = { przod: [0, 0.64, -0.77], prawo: [1, 0, 0], gora: [0, 0.77, 0.64], oko: [P[0], P[1] - 3000, P[2] + 3600] };
  e.klatka(0.1, kam, [0.4, -0.3, 0.86]);
  const st = e.stats();
  assert.equal(st.kleby, 1); assert.equal(st.poswiaty, 1); assert.equal(st.segmenty, 1);
  const kl = e.siatki[1].geometry.attributes.iKlA.data.array;
  // 100 + prędkość 10 j/s z oporem 0,6/s przez 0,1 s
  assert.ok(Math.abs(kl[0] - (100 + 10 * Math.exp(-0.06) * 0.1)) < 1e-3 && Math.abs(kl[1] + 50) < 1e-3, `kłąb względem początku: ${kl[0]}, ${kl[1]}`);
  const pw = e.siatki[2].geometry.attributes.iPwA.data.array;
  assert.ok(Math.abs(pw[0] - 7) < 1e-6, 'poświata względem początku');
  // w próżni kłąb nie unosi się i nie dryfuje z wiatrem: tylko własna prędkość z oporem
  e.klatka(0.1, kam, null);
  assert.equal(kl[2], 10 + 0, 'z bez wyporu i bez gruntu');
});

test('bomby: tekstura szumu taka jak w demie (te same liczby przy tym samym ziarnie)', async () => {
  const { danePolaSzumu } = await import('../src/3d/bomby/efektyBomb3D.js');
  const { danePolaSzumu: demo } = await import('../dema/miasto-lot/efektyDymu.js');
  const a = danePolaSzumu(32, 7), b = demo(32, 7);
  assert.deepEqual(Array.from(a), Array.from(b));
});
