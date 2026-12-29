import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, PerspectiveCamera, Raycaster, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import { KOD_ROLI as K, materialCytadeli } from '../dema/budowa-miasta/cytadelaModel3D.js';
import { elewacjaCytadeli, pancerzKlapy, sektorKorony } from '../dema/budowa-miasta/elewacjaCytadeli.js';

for (const daleko of [false, true]) {
  test(`Iglica LOD${Number(daleko)} — spójne partie poszycia i piętra, wolne doki i szyb`, () => {
    const fasada = elewacjaCytadeli(K, daleko);
    const klapa = pancerzKlapy(K, daleko), korona = sektorKorony(K, daleko);
    const role = new Set(Object.values(K));
    for (const g of [fasada, klapa, korona]) {
      const { position, normal, rolaTn, oknaTn } = g.attributes;
      assert.equal(position.count, rolaTn.count);
      assert.equal(position.count, oknaTn.count);
      assert.equal(oknaTn.normalized, true);
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(normal.array.every(Number.isFinite));
      assert.ok(rolaTn.array.every(r => role.has(r)));
      // Kod barwy musi być stały w obrębie każdego trójkąta.
      const a = g.index.array;
      for (let i = 0; i < a.length; i += 3) {
        const k = rolaTn.getX(a[i]);
        assert.equal(rolaTn.getX(a[i + 1]), k);
        assert.equal(rolaTn.getX(a[i + 2]), k);
      }
    }
    const { rolaTn, oknaTn } = fasada.attributes;
    const pietra = new Set();
    for (let i = 0; i < rolaTn.count; i++) {
      if (rolaTn.getX(i) === K.tn_atrium) pietra.add(oknaTn.array[2 * i + 1]);
    }
    assert.ok(pietra.size >= 4 * 19);
    const { material } = materialCytadeli();
    const mesh = new Mesh(fasada, material), promien = new Raycaster();
    // Osiem otworów o wysokości 9,4 m na wysokości 79 m, po dwa na bok.
    for (let bok = 0; bok < 4; bok++) {
      const os = new Vector3(0, 0, 1), a = bok * Math.PI / 2;
      const kierunek = new Vector3(-1, 0, 0).applyAxisAngle(os, a);
      for (const u of [-57, -49, -41, 41, 49, 57]) {
        for (const z of [74.3, 79, 83.7]) {
          promien.set(new Vector3(150, u, z).applyAxisAngle(os, a), kierunek);
          assert.equal(promien.intersectObject(mesh).length, 0);
        }
      }
    }
    promien.set(new Vector3(0, 0, 330), new Vector3(0, 0, -1));
    assert.equal(promien.intersectObject(mesh).length, 0);
    // Najbliżej krawędzi klapy jest tył żebra tuż po ruszeniu z kasety.
    // Współrzędne w układzie zawiasu E, pozostałe są jego obrotami o 90°.
    const p = fasada.attributes.position;
    for (let kat = 0; kat <= 56; kat++) {
      const c = Math.cos(kat * Math.PI / 180), s = Math.sin(kat * Math.PI / 180);
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(p.getY(i));
        if (x > 27.5 || p.getX(i) < 30) continue;
        const y = 66.58334 - p.getX(i), z = p.getZ(i) - 139.34285;
        const h = z * c - y * s;
        if (h < 34 || h > 130) continue;
        const glebokosc = y * c + z * s - (0.221 * h - 5.34);
        if (glebokosc > -0.5 && glebokosc < 6.55) assert.ok(x > 27 - (h - 43) * 0.048, 'kolizja z klapą');
      }
    }
    korona.computeBoundingBox();
    assert.ok(korona.boundingBox.max.x < 0 && korona.boundingBox.min.y > -36.55);
    klapa.computeBoundingBox();
    assert.ok(klapa.boundingBox.max.z < 130 && klapa.boundingBox.min.z > 0);
  });
}

test('materiał galerii buduje WGSL ze skalą okien w pikselach i sterowaniem żarem osłony', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const { material } = materialCytadeli();
  const b = renderer.backend.createNodeBuilder(new Mesh(elewacjaCytadeli(K, true), material), renderer);
  b.material = b.context.material = material;
  b.scene = new Scene();
  b.camera = new PerspectiveCamera();
  b.build();
  assert.match(b.vertexShader, /oknaTn/);
  assert.match(b.fragmentShader, /fwidth\(/);
  assert.match(b.fragmentShader, /cytadelaSila/);
  assert.doesNotMatch(b.vertexShader + b.fragmentShader, /NaN|Infinity|undefined/);
});
