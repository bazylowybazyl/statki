import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicNodeMaterial, Uint16BufferAttribute, Vector3 } from 'three/webgpu';
import { scalKadlub } from '../dema/ladowanie-cytadeli/scalKadlub.js';

test('partie Iglicy zachowują oba poziomy, rolę powierzchni i obrót wokół lokalnego zawiasu', () => {
  const grupa = new Group(), material = new MeshBasicNodeMaterial();
  grupa.position.set(35, 40, -110);
  grupa.rotation.y = 0.41;
  const M = { klapy: [{ nazwa: 'klapa_E' }], stopy: [], wrota: [], naped: [] };
  const plyty = [2, 7].map(rola => {
    const g = new BoxGeometry(2, 3, 5);
    g.setAttribute('rolaTn', new Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(rola), 1));
    const pokoje = new Uint16BufferAttribute(g.attributes.position.count * 2, 2, true);
    pokoje.array.set([rola * 256, 48 * 256]);
    g.setAttribute('oknaTn', pokoje);
    return g;
  });
  const oczekiwane = [];
  for (let i = 0; i < 2; i++) {
    const lod = new Group(), klapa = new Group();
    lod.name = 'LOD' + i;
    lod.visible = !i;
    grupa.add(lod);
    klapa.name = M.klapy[0].nazwa;
    klapa.position.x = 94;
    lod.add(klapa);
    for (const os of [lod, klapa]) {
      const podstawa = new Group();
      podstawa.rotation.z = 0.54;
      os.add(podstawa);
      for (const [j, g] of plyty.entries()) {
        const o = new Mesh(g, material);
        o.position.set(i + 2, j * 7, 0);
        podstawa.add(o);
        oczekiwane.push({ klapa, os, o });
      }
    }
  }
  for (const { klapa } of oczekiwane) klapa.rotation.x = 0.9;
  grupa.updateMatrixWorld(true);
  const pozycje = oczekiwane.map(({ o }) =>
    new Vector3().fromBufferAttribute(o.geometry.attributes.position, 0).applyMatrix4(o.matrixWorld));
  for (const { klapa } of oczekiwane) klapa.rotation.x = 0;
  scalKadlub({ grupa, M, material });
  assert.deepEqual(grupa.children.map(o => o.visible), [true, false]);
  for (const { klapa } of oczekiwane) klapa.rotation.x = 0.9;
  grupa.updateMatrixWorld(true);
  for (const [i, { os, o }] of oczekiwane.entries()) {
    const siatki = os.children.filter(c => c.isMesh);
    assert.equal(siatki.length, 1);
    const partia = siatki[0], a = partia.geometry.attributes;
    const j = (i % 2) * o.geometry.attributes.position.count;
    assert.equal(a.rolaTn.getX(j), o.geometry.attributes.rolaTn.getX(0));
    assert.equal(a.oknaTn.normalized, true);
    assert.equal(a.oknaTn.getX(j), o.geometry.attributes.oknaTn.getX(0));
    assert.equal(a.oknaTn.getY(j), o.geometry.attributes.oknaTn.getY(0));
    assert.equal(partia.geometry.index.count, 2 * o.geometry.index.count);
    const v = new Vector3().fromBufferAttribute(a.position, j).applyMatrix4(partia.matrixWorld);
    assert.ok(v.distanceTo(pozycje[i]) < 1e-5);
  }
});
