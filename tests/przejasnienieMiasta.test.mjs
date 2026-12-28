import test from 'node:test';
import assert from 'node:assert/strict';
import { POD_CHMURAMI, przejasnienie } from '../dema/ladowanie-cytadeli/przejasnienie.js';

const cel = { x: 0, y: 0 };
const kolo = (x, y, npm, c = cel) => przejasnienie({ x, y }, c, npm, { x: 0, y: 0 });

test('pod chmurami niebo nad miastem jest naturalne', () => {
  assert.deepEqual(kolo(900, 0, POD_CHMURAMI[0]), { x: 0, y: 0 });
  assert.deepEqual(kolo(900, 0, 120), { x: 0, y: 0 });
});

test('nad podstawą chmur koło obejmuje oko, punkt patrzenia i zapas na plac', () => {
  for (const [x, y, c] of [[4400, 0, cel], [0, -9500, cel], [300, 200, { x: 5200, y: 0 }]]) {
    const k = kolo(x, y, 1650, c);
    assert.ok(k.x * 1000 >= Math.max(Math.sqrt(x * x + y * y), c.x) + 1500);
    assert.ok(k.y > k.x + 2, 'miękki brzeg');
    assert.ok(k.y < 20, 'dalej zostaje pogoda planety');
  }
});

test('obrót kamery wokół miasta nie zmienia koła, a wznoszenie rozsuwa chmury bez skoku', () => {
  const a = kolo(4400, 0, 2000), b = kolo(0, 4400, 2000);
  assert.deepEqual(a, b);
  let przed = kolo(2000, 0, POD_CHMURAMI[0]).y;
  for (let h = POD_CHMURAMI[0]; h <= POD_CHMURAMI[1]; h += 5) {
    const y = kolo(2000, 0, h).y;
    assert.ok(y >= przed && y - przed < 0.2);
    przed = y;
  }
});
