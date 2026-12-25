import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rozgrzejRysunekPosredni } from '../src/3d/rysunekPosredni.js';

test('Pierwszy rysunek pośredni idzie pod kurtyną: jeden trójkąt z rekordu do celu 1 × 1, cel gry wraca, a nic nie zostaje na karcie', () => {
  const cele = [], gra = { nazwa: 'cel gry' }; let cel = gra, rysunek = null, oddane = 0;
  const renderer = { backend: { device: {} }, getRenderTarget: () => cel, setRenderTarget(t) { cel = t; cele.push(t); },
    render(scena, kamera) {
      const s = scena.children[0], g = s.geometry; assert.ok(kamera.isCamera); assert.equal(typeof kamera.updateProjectionMatrix, 'function', 'three woła ją przy pierwszym rysunku, a THREE.Camera jej nie ma'); assert.equal(s.frustumCulled, false);
      for (const x of [g, s.material, cel]) x.addEventListener('dispose', () => oddane++);
      rysunek = { rekord: [...g.indirect.array], cel: [cel.width, cel.height], glebia: cel.depthBuffer, indeks: g.index.array.byteLength };
    } };
  assert.equal(rozgrzejRysunekPosredni(renderer), true);
  assert.deepEqual(rysunek, { rekord: [3, 1, 0, 0, 0], cel: [1, 1], glebia: false, indeks: 8 });
  assert.equal(cel, gra); assert.equal(cele.length, 2); assert.equal(oddane, 3);
  renderer.render = () => { throw new Error('karta'); };
  assert.throws(() => rozgrzejRysunekPosredni(renderer), /karta/); assert.equal(cel, gra, 'cel wraca także po błędzie');
  assert.equal(rozgrzejRysunekPosredni({ backend: {} }), false, 'bez urządzenia nic nie rysuje');
  const C = readFileSync(new URL('../src/3d/core3d.js', import.meta.url), 'utf8');
  assert.match(C, /w\.run\('Core3D: pierwszy rysunek pośredni', \(\) => rozgrzejRysunekPosredni\(this\.renderer\)\)/, 'Core3D woła ją w rozgrzewce');
});
