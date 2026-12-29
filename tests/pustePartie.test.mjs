// Puste partie miasta: maska warstw chowa je przed rendererem, a partia trzymająca graf druku zostaje i przechodzi także przez rysunek cienia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { maskaPustych } from '../dema/budowa-miasta/pustePartie.js';

const partia = (n, trzyma = false) => { const g = new THREE.InstancedBufferGeometry(); g.instanceCount = n; const m = new THREE.Mesh(g); if (trzyma) m.userData.trzymaGraf = true; return m; };

test('pusta partia znika z warstw, a po dostaniu egzemplarzy wraca na swoją', () => {
  const grupa = new THREE.Group(), a = partia(0), b = partia(3), sprawdz = maskaPustych(); b.layers.set(2); const warstwa = b.layers.mask; grupa.add(a, b);
  grupa.traverseVisible(sprawdz); assert.equal(a.layers.mask, 0); assert.equal(b.layers.mask, warstwa);
  a.geometry.instanceCount = 1; b.geometry.instanceCount = 0; grupa.traverseVisible(sprawdz); assert.equal(a.layers.mask, 1); assert.equal(b.layers.mask, 0);
  b.geometry.instanceCount = 2; grupa.traverseVisible(sprawdz); assert.equal(b.layers.mask, warstwa);
});

test('partia, która trzyma graf, zostaje widoczna dla kamery cienia także bez egzemplarzy', () => {
  const grupa = new THREE.Group(), t = partia(0, true); grupa.add(t); grupa.traverseVisible(maskaPustych());
  assert.ok(t.layers.test(new THREE.OrthographicCamera().layers)); assert.ok(t.visible);
  const plik = readFileSync(new URL('../dema/budowa-miasta/budynki3D.js', import.meta.url), 'utf8');
  assert.match(plik, /druk \(rozgrzewka\)', bm, true\);\s+pa\.mesh\.userData\.trzymaGraf = true;/);
});
