import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { geometriaDrzewa } from '../src/3d/haloRing/terraNova/drzewa.js';

test('Korony Terra Novy zachowują pień, wysokość i położenie głównych kęp w obu LOD', () => {
  const szczyty = [];
  for (const blisko of [false, true]) {
    const geo = geometriaDrzewa(blisko);
    const { position: p, normal: n, iKorona: k } = geo.attributes;
    assert.equal(p.count, n.count);
    assert.equal(p.count, k.count);
    assert.ok(geo.index.count / 3 <= (blisko ? 480 : 65));
    const kepy = new Map(), v = new Vector3();
    geo.computeBoundingBox();
    assert.equal(geo.boundingBox.min.z, 0);
    assert.equal(geo.boundingBox.max.z, 1);
    for (let i = 0; i < p.count; i++) {
      assert.ok(Math.abs(p.getX(i)) <= 0.5 && Math.abs(p.getY(i)) <= 0.5);
      assert.ok(Math.abs(v.fromBufferAttribute(n, i).lengthSq() - 1) < 1e-6);
      if (k.getX(i)) {
        const id = k.getW(i);
        if (!kepy.has(id) || kepy.get(id).z < p.getZ(i)) {
          kepy.set(id, new Vector3().fromBufferAttribute(p, i));
        }
      } else assert.ok(p.getZ(i) < 0.8);
    }
    assert.ok(kepy.size >= (blisko ? 14 : 7));
    szczyty.push(kepy);
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (let t = 0; t < geo.index.count; t += 3) {
      const [i, j, l] = geo.index.array.subarray(t, t + 3);
      assert.equal(k.getX(i), k.getX(j));
      assert.equal(k.getX(j), k.getX(l));
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, j).sub(a);
      c.fromBufferAttribute(p, l).sub(a);
      const kierunek = a.fromBufferAttribute(n, i).add(v.fromBufferAttribute(n, j)).add(v.fromBufferAttribute(n, l));
      assert.ok(b.cross(c).dot(kierunek) > 0, 'trójkąt ' + t / 3);
    }
    geo.dispose();
  }
  for (const [id, wierzcholek] of szczyty[0]) {
    assert.ok(wierzcholek.distanceTo(szczyty[1].get(id)) < 0.01);
  }
});
