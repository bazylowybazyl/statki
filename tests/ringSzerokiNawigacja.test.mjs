import test from 'node:test';
import assert from 'node:assert/strict';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { celePodrozy, kuleFizyki } from '../src/gra/naped/kule.js';
import { trasaPodrozy } from '../src/okrety-szkielet/naped/trasa.js';

test('Home spod nawisu wychodzi najpierw bokiem, przed podejściem do G0001', () => {
  const uklad = zbudujDuzyUklad(20261213), e = uklad.planets.find(p => p.ringTN);
  const u = { X: e.x, Y: -e.y }, kule = kuleFizyki(uklad, u);
  const cel = celePodrozy(uklad, u).find(c => c.id === 'start').punkt;
  const { r, kat } = e.ringTN.plan.orbita;
  // Pod płaską częścią burty na z = −3900 i pod zewnętrznymi skosami po obu stronach.
  for (const [luk, bok, z] of [[3500000, 9000, -4260], [3500000, 11700, -3330], [1920000, -22000, -3800]]) {
    const a = kat - luk / r, p = { x: (r+bok)*Math.cos(a), y: (r+bok)*Math.sin(a), z };
    const [q] = trasaPodrozy(p, cel, kule);
    assert.ok(Math.abs(q.z - z) < 1e-5, JSON.stringify({ p, q }));
    assert.ok((Math.hypot(q.x, q.y) - r) * Math.sign(bok) >= 44000);
    assert.ok(Math.abs(Math.atan2(q.y,q.x) - Math.atan2(p.y,p.x)) < 1e-7);
  }
});
