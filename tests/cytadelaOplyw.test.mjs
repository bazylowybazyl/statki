import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { utworzOplyw } from '../dema/ladowanie-cytadeli/oplyw.js';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';

function scenaTestowa() {
  const scena = new THREE.Scene(), grupa = new THREE.Group();
  scena.add(grupa);
  const klapy = Array.from({ length: 4 }, (_, i) => {
    const wezel = new THREE.Group();
    wezel.position.set(0, 66, 139).applyAxisAngle(new THREE.Vector3(0, 0, 1), i * Math.PI / 2);
    wezel.rotation.z = i * Math.PI / 2;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      -27, 0, 0, 27, 0, 0, -19, 28, 130, 19, 28, 130
    ], 3));
    wezel.add(new THREE.Mesh(g));
    grupa.add(wezel);
    return { wezel, koniec: new THREE.Vector3(-27, 29, 130) };
  });
  const model = {
    grupa, M: { podstawa: { bok: 280, sciecie: 36 } },
    dysze: { oslona: { p: [0, 0, 8.3], r: 104.5 } },
    koncowkiKlap: () => klapy
  };
  const oplyw = utworzOplyw(model);
  grupa.add(oplyw.grupa);
  return { scena, model, oplyw, gaz: oplyw.grupa.children[0] };
}

function zbuduj(scena, gaz) {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const b = renderer.backend.createNodeBuilder(gaz, renderer);
  b.material = b.context.material = gaz.material;
  b.camera = new THREE.PerspectiveCamera();
  b.scene = scena;
  b.build();
  return b;
}

test('opływ ma jeden rysunek i objętościową całkę gazu w WGSL', () => {
  const { scena, oplyw, gaz } = scenaTestowa();
  assert.equal(oplyw.grupa.visible, false);
  const przywroc = oplyw.rozgrzewka();
  assert.equal(oplyw.grupa.visible, true);
  assert.equal(oplyw.grupa.children.length, 1);
  assert.ok(gaz.geometry.isInstancedBufferGeometry);
  assert.ok(gaz.material.forceSinglePass && gaz.material.transparent);
  assert.ok(gaz.material.depthTest && !gaz.material.depthWrite);
  const b = zbuduj(scena, gaz);
  assert.doesNotMatch(b.vertexShader + b.fragmentShader, /NaN|Infinity|undefined/);
  assert.match(b.vertexShader, /textureSampleLevel/);
  assert.match(b.vertexShader, /cameraProjectionMatrix/);
  assert.match(b.fragmentShader, /cross\(/);
  assert.match(b.fragmentShader, /inverseSqrt\(/);
  assert.match(b.fragmentShader, /exp\(/);
  przywroc();
  assert.equal(oplyw.grupa.visible, false);
});

test('obszar spiętrzenia leży pod osłoną, gaz omija naroża i ma dodatnie promienie', () => {
  const { gaz } = scenaTestowa();
  const { instanceCount, attributes: a } = gaz.geometry;
  for (const attr of Object.values(a)) assert.ok(attr.array.every(Number.isFinite));
  const konce = new Set();
  let pod = 0, boki = 0, slad = 0;
  for (let i = 0; i < instanceCount; i++) {
    assert.ok(a.gOs.getW(i) > 0 && a.gGaz.getX(i) > 0);
    const x = Math.abs(a.gPunkt.getX(i)), y = Math.abs(a.gPunkt.getY(i)), z = a.gPunkt.getZ(i);
    const k = a.gPunkt.getW(i);
    if (k) { konce.add(k); continue; }
    if (z < -25 && x + y < 50) ++pod;
    if (z >= 30 && z < 60) {
      assert.ok(Math.max(x, y) >= 140 || x + y >= 280 - 36);
      ++boki;
    }
    if (z > 400) ++slad;
  }
  assert.ok(pod && boki && slad);
  assert.deepEqual([...konce], [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('lot przechodzi od próżni przez grzanie do wirów końcowych w osiach klap i wygaszenia', () => {
  const { scena, model, oplyw, gaz } = scenaTestowa();
  const b = zbuduj(scena, gaz);
  const u = b.uniforms.vertex.map(v => v.node);
  const przeplyw = u.find(n => n.value?.isVector3).value;
  const moce = u.find(n => n.value?.isVector4).value;
  const punkty = u.find(n => n.array?.[0]?.isVector3).array;
  const lot = utworzLot({ R: 5675000 });
  oplyw.ustaw(lot.stan(0), 0);
  assert.equal(oplyw.grupa.visible, false);
  const s = lot.stan(20);
  oplyw.ustaw(s, 20);
  assert.ok(oplyw.grupa.visible && moce.x > 0.9 && moce.z === 0);
  const alfa = Math.atan2(s.vd, -s.vh) - s.pochylenie;
  assert.ok(Math.abs(przeplyw.x + Math.tan(alfa)) < 1e-10);
  const klapa = model.koncowkiKlap()[0];
  model.grupa.position.set(5000000, -18000, 430000);
  model.grupa.rotation.y = -0.8;
  klapa.wezel.rotation.x = 0.96;
  oplyw.ustaw(lot.stan(29), 29);
  assert.ok(oplyw.grupa.visible && moce.x === 0 && moce.z > 0.9);
  const lokalnie = new THREE.Vector3(-19, 28, 130);
  lokalnie.applyMatrix4(klapa.wezel.matrix);
  assert.ok(lokalnie.distanceTo(punkty[1]) < 1e-6);
  assert.ok(Math.abs(punkty[1].distanceTo(punkty[2]) - 38) < 1e-6);
  assert.equal(punkty[0].lengthSq(), 0);
  oplyw.ustaw(lot.stan(lot.czas), lot.czas);
  assert.equal(oplyw.grupa.visible, false);
});
