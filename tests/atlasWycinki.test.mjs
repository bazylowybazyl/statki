import test from 'node:test';
import assert from 'node:assert/strict';
import { float, uniform } from 'three/tsl';
import { PerspectiveCamera, Vector3, Vector4 } from 'three/webgpu';
import { KATY, PASY, TAU, pierscienie, zasieg } from '../src/game/planeta21/pole.js';
import { wycinkiLotu } from '../dema/planeta-seamless/wycinek.js';
import { siatkaSwiatla } from '../dema/planeta-seamless/chmury.js';
import { mapaSwiatla, ZASIEG_SMUG } from '../dema/planeta-seamless/promienie.js';

const R = 5675000;
test('Atlas składa pierścienie z instancji bez zmiany trójkątów na szwie', () => {
  const { geo } = wycinkiLotu(R);
  const { indeks } = pierscienie(KATY, PASY);
  const n = KATY / geo.instanceCount;
  const pozycje = geo.attributes.position, lokalne = geo.index.array;
  assert.equal(geo.instanceCount * lokalne.length, indeks.length);
  assert.ok(pozycje.count < 65536 && lokalne instanceof Uint16Array);
  for (const nr of [0, 1, geo.instanceCount - 1]) {
    let j = 0;
    for (let k = 0; k < PASY; k++) {
      const od = (k ? 3 * KATY * (2 * k - 1) : 0) + nr * n * (k ? 6 : 3);
      for (let i = 0; i < n * (k ? 6 : 3); i++) {
        const a = lokalne[j++], pas = Math.round(pozycje.getZ(a) * PASY);
        const kat = (nr * n + pozycje.getX(a)) % KATY;
        const globalny = pas ? 1 + (pas - 1) * KATY + kat : 0;
        if (globalny !== indeks[od + i]) assert.fail('Niewłaściwy wierzchołek ' + (od + i));
      }
    }
  }
});

test('Atlas zachowuje widoczne pierścienie od tafli morza po szczyty przy obrocie kamery', () => {
  const { geo, kadr, ustaw } = wycinkiLotu(R);
  const bok = KATY / geo.instanceCount, promien = new Vector3();
  const pas = i => i ? (i / (3 * bok) + 1) / 2 : 0;
  let trafienia = 0, uciete = 0;
  for (const format of [0.8, 2386 / 1220, 5120 / 1440]) {
    const kamera = new PerspectiveCamera(50, format, 1, 2 * R);
    for (const [kat, az, przechyl] of [[0, 0, 0], [0.7, 0.41, 0], [1.01, 4.71, 0.2], [1.47, 5.85, 0], [1.88, 1.57, 0.7]]) {
      kamera.rotation.set(kat, przechyl, az, 'ZXY');
      for (const h of [5, 400, 1239, 6300, 11450, 36500, 84200, 119999]) {
        const wys = Math.max(2, h - 1100);
        const start = wys * 0.12, log = Math.log1p(zasieg(R, wys) / start);
        ustaw(kamera, wys, h - wys);
        const od = pas(geo.drawRange.start), doIdx = pas(geo.drawRange.start + geo.drawRange.count);
        assert.ok(od >= 0 && doIdx <= PASY && od <= doIdx);
        if (doIdx - od < PASY * 0.7) uciete++;
        for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
          promien.set(i / 5, j / 5, 0.5).applyMatrix4(kamera.projectionMatrixInverse)
            .applyQuaternion(kamera.quaternion).normalize();
          const nr = Math.floor(Math.atan2(promien.y, promien.x) * KATY / TAU);
          const lokalny = (nr - kadr.od * bok + KATY * 2) % KATY;
          if (lokalny >= geo.instanceCount * bok) assert.fail('Brakuje wycinka ' + nr);
          const b = (R + h) * promien.z;
          for (const z of [-3, 0, 1800, 7500, 14500]) {
            const delta = b * b - (h - z) * (2 * R + h + z);
            if (delta < 0) continue;
            const t = -b + (h > z ? -1 : 1) * Math.sqrt(delta);
            if (t <= 0) continue;
            const luk = R * Math.atan2(t * Math.sqrt(promien.x ** 2 + promien.y ** 2), R + h + t * promien.z);
            const k = PASY * Math.log1p(luk / start) / log;
            if (k > PASY) continue;
            if (k < od || k > doIdx) assert.fail('Wycięty pas ' + k + ' przy wysokości ' + h);
            trafienia++;
          }
        }
      }
    }
  }
  assert.ok(trafienia > 10000 && uciete > 10, 'próba obejmuje zarówno wycięcia, jak i pełną siatkę');
});

test('Okno światła idzie przed Atlasem, a próbki pozostają na siatce planety', () => {
  const wycinki = wycinkiLotu(R);
  const u = {
    E: uniform(new Vector3(0, 0, -1)), N: uniform(new Vector3(0, 1, 0)), Z: uniform(new Vector3(1, 0, 0)),
    wycinki
  };
  const m = siatkaSwiatla({}, u, R / 1000);
  const kamera = new PerspectiveCamera(50, 2386 / 1220, 1, R);
  const okno = (h, kat) => {
    kamera.rotation.x = kat;
    wycinki.ustaw(kamera, h, 0);
    assert.equal(m.ustaw(h), true);
    assert.ok(m.baza.value.toArray().every(Number.isInteger));
    return m.baza.value.clone();
  };
  for (const h of [0, 500, 12000, 85000]) {
    assert.equal(m.ustaw(h), false);
    assert.equal(m.waga.value, 0);
  }
  const pion = okno(9000, 0), bok = okno(9000, Math.PI / 2);
  assert.ok(pion.x < bok.x && pion.y < bok.y);
  assert.equal(pion.z, bok.z);
  assert.deepEqual(okno(9001, Math.PI / 2), bok);
  assert.deepEqual(okno(9000, 0), pion);
  assert.ok(okno(1700, Math.PI / 2).y < bok.y);
  assert.equal(m.waga.value, 1);
});

test('Przycięcie mapy światła obejmuje cień na ziemi i całą smugę pod chmurami', () => {
  const wycinki = wycinkiLotu(R);
  const u = {
    E: uniform(new Vector3(1, 0, 0)), N: uniform(new Vector3(0, 1, 0)), Z: uniform(new Vector3(0, 0, 1)),
    sun: uniform(new Vector3()), wys: uniform(0), baza: uniform(160), wycinki,
    pogoda: uniform(new Vector4(0, 0, 0, 0)), obloki: uniform(1), oszczedne: uniform(0)
  };
  const m = mapaSwiatla(u, R / 1000, () => ({}), () => float(0));
  const ctx = { renderer: { compute(jadro) { assert.equal(jadro, m.wypiek); } } };
  const ray = new Vector3(), q = new Vector3();
  const bok = m.mapa.image.width, rozmiar = bok * m.kmNaTeksel;
  let pelne = 0, przyciete = 0;
  for (const format of [1, 2386 / 1220, 5120 / 1440]) {
    const kamera = new PerspectiveCamera(51, format, 1, R);
    for (const [kat, az, przechyl] of [[0, 0, 0], [0.7, 0.41, 0], [0.36, 4.71, 0.2], [1.32, 5.85, 0]]) {
      kamera.rotation.set(kat, przechyl, az, 'ZXY');
      for (const h of [0.2, 1.24, 4.9, 7.79]) {
        u.wys.value = h * 1000 - u.baza.value;
        wycinki.ustaw(kamera, u.wys.value, u.baza.value);
        for (const sun of [[1, 0, 0.15], [0.7, 0.45, 0.6], [0, -0.5, 1]]) {
          u.sun.value.set(...sun).normalize();
          assert.equal(m.krok.update(ctx), true);
          const g = m.granice.value;
          if (wycinki.kadr.mu < 0.15) {
            assert.deepEqual(g.toArray(), [-1, -1, 2, 2]);
            pelne++;
            continue;
          }
          if (g.z - g.x < 0.85 || g.w - g.y < 0.85) przyciete++;
          for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
            ray.set(i / 4, j / 4, 0.5).applyMatrix4(kamera.projectionMatrixInverse)
              .applyQuaternion(kamera.quaternion).normalize();
            const r = R / 1000, b = -(r + h) * ray.z;
            const morze = b - Math.sqrt(b * b - h * (2 * r + h));
            for (const d of [0, ZASIEG_SMUG, morze]) {
              q.copy(ray).multiplyScalar(d).z += h;
              const x = m.uv.value.x + q.dot(m.X.value) / rozmiar;
              const y = m.uv.value.y + q.dot(m.Y.value) / rozmiar;
              // Filtr liniowy musi dostać również sąsiedni teksel.
              if (!(x >= g.x + 1 / bok && x <= g.z - 1 / bok &&
                    y >= g.y + 1 / bok && y <= g.w - 1 / bok)) assert.fail('Wycięta próbka światła');
            }
          }
        }
      }
    }
  }
  assert.ok(pelne > 0 && przyciete > 0);
});
