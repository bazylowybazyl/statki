import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { pierscienie, KATY, PASY, TAU } from '../dema/planeta-seamless/pole.js';
import { wycinkiGruntu } from '../dema/planeta-seamless/wycinek.js';

test('wycinki zachowują wszystkie trójkąty i ich orientację od środka do horyzontu', () => {
  const { indeks } = pierscienie(KATY, PASY);
  const geo = new BufferGeometry();
  wycinkiGruntu(geo, indeks);
  const dane = geo.index.array;
  assert.equal(geo.drawRange.count, indeks.length);
  assert.deepEqual(dane.subarray(indeks.length), dane.subarray(0, indeks.length / 2));
  // Pierwszy wierzchołek wyznacza parę trójkątów na pierścieniu,
  // drugi rozróżnia ich kolejność. Środkowy wachlarz ma tylko jeden.
  const byl = new Uint8Array(indeks.length / 3);
  for (let i = 0; i < indeks.length; i += 3) {
    const a = dane[i], b = dane[i + 1], c = dane[i + 2];
    const nr = a === 0 ? b - 1 : KATY + 2 * (a - 1) + Number(b !== a + KATY);
    if (byl[nr] || indeks[nr * 3] !== a || indeks[nr * 3 + 1] !== b || indeks[nr * 3 + 2] !== c)
      assert.fail('Powtórzony lub zmieniony trójkąt ' + nr);
    byl[nr] = 1;
  }
});

test('wycinek zawiera wszystkie widoczne kierunki, także przez szew i po obrocie kamery', () => {
  const { indeks } = pierscienie(KATY, PASY);
  const geo = new BufferGeometry();
  const ustaw = wycinkiGruntu(geo, indeks);
  const dane = geo.index.array;
  const kamera = new PerspectiveCamera(50, 16 / 9, 1, 2000000);
  const r = new Vector3();
  for (const kat of [0, 0.28, 0.93, 1.56, 2.8]) {
    for (const az of [0, 0.54, 1.57, 2.6, 3.74, 5.65]) {
      kamera.rotation.set(kat, 0, az, 'ZXY');
      ustaw(kamera);
      const { start, count } = geo.drawRange;
      assert.ok(start + count <= dane.length && count <= indeks.length);
      if (!kat) assert.equal(count, indeks.length);
      if (kat === 0.93) assert.ok(count < indeks.length * 0.46);
      const kierunki = new Set();
      for (let i = start; i < start + count; i += 3) {
        if (dane[i] === 0) kierunki.add(dane[i+1] - 1);
      }
      assert.equal(kierunki.size * (2 * PASY - 1) * 3, count);
      for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
        r.set(i / 10, j / 10, 0.5).applyMatrix4(kamera.projectionMatrixInverse).applyQuaternion(kamera.quaternion);
        const k = Math.floor(Math.atan2(r.y, r.x) * KATY / TAU);
        assert.ok(kierunki.has((k + KATY) % KATY));
      }
    }
  }
});
