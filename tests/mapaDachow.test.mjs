// Mapa dachów budowli (`src/game/cityBuilder/mapaDachow.js`): kamera zjeżdża nad dziedziniec, a nad wieżą zostaje wysoko.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mapaDachow, wysokoscZMapy } from '../src/game/cityBuilder/mapaDachow.js';

/** Prostopadłościany [x0, x1, y0, y1, wysokość] jako trójkąty (dach i ściany). */
function bryly(lista) {
  const pos = [], idx = [];
  for (const [x0, x1, y0, y1, z] of lista) {
    const o = pos.length / 3; for (const h of [0, z]) for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) pos.push(x, y, h);
    idx.push(4, 5, 6, 4, 6, 7); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; idx.push(k, n, 4 + n, k, 4 + n, 4 + k); }
    for (let k = idx.length - 30; k < idx.length; k++) idx[k] += o;
  }
  return [new Float32Array(pos), new Uint32Array(idx)];
}

test('dziedziniec przed pałacem jest nisko, wieża wysoko, a przy ścianie granica opada stopniowo', () => {
  const m = mapaDachow(...bryly([[-65, 65, -52, 52, 0.12], [-60, 60, 6, 35, 20], [-3, 3, 14, 20, 46]]), { zbocze: 3 });
  assert.ok(wysokoscZMapy(m, 0, -40) < 1, 'środek dziedzińca'); assert.ok(wysokoscZMapy(m, 0, 17) >= 46, 'wieża'); assert.ok(wysokoscZMapy(m, 50, 20) >= 20 && wysokoscZMapy(m, 50, 20) < 24, 'skrzydło bez wieży');
  const przed = [2, -2, -6, -10].map((y) => wysokoscZMapy(m, 40, y)); assert.ok(przed.every((h, i) => i === 0 || h <= przed[i - 1]), przed.join()); assert.ok(przed[0] >= 12 && przed[3] < 2, przed.join());
});

test('pochyły dach liczy się po płaszczyźnie, nie jak pudełko', () => {
  const pos = new Float32Array([0, 0, 0, 60, 0, 30, 60, 60, 30, 0, 60, 0]), m = mapaDachow(pos, new Uint16Array([0, 1, 2, 0, 2, 3]), { zapas: 0, zbocze: 100 });
  assert.ok(wysokoscZMapy(m, 6, 30) < 8, String(wysokoscZMapy(m, 6, 30))); assert.ok(wysokoscZMapy(m, 58, 30) > 28);
});

test('poza działką granica opada od brzegu, a model bez powierzchni nie daje mapy', () => {
  const m = mapaDachow(...bryly([[-10, 10, -10, 10, 30]]), { zapas: 3, zbocze: 3 });
  assert.ok(wysokoscZMapy(m, 10, 0) >= 30); assert.ok(wysokoscZMapy(m, 23, 0) < 4, String(wysokoscZMapy(m, 23, 0))); assert.equal(wysokoscZMapy(m, 60, 0), 0); const h = wysokoscZMapy(m, 16, 0); assert.ok(h > 15 && h < 26, String(h));
  assert.equal(mapaDachow(new Float32Array(9), new Uint16Array([0, 1, 2])), null);
});

test('granica jest ciągła: jadąc kamerą nad dach nie ma skoku, tylko wejście po stoku', () => {
  const m = mapaDachow(...bryly([[-65, 65, -52, 52, 0.12], [-60, 60, 6, 35, 20], [-3, 3, 14, 20, 46]]), { zbocze: 3 }), krok = 0.05;
  for (const [x0, y0, kx, ky] of [[40, -50, 0, 1], [-70, 17, 1, 0], [-60, -48, 0.7071, 0.7071], [0, 80, 0, -1]]) {
    let poprz = wysokoscZMapy(m, x0, y0), naj = 0; for (let s = krok; s < 140; s += krok) { const h = wysokoscZMapy(m, x0 + kx * s, y0 + ky * s); naj = Math.max(naj, Math.abs(h - poprz)); poprz = h; }
    assert.ok(naj <= krok * 3 * 1.5, `skok ${naj.toFixed(2)} m na ${krok} m drogi`);
  }
});

test('nad dachem granica jest na wysokości dachu, a tuż przy ścianie najwyżej trochę niżej (kamera dodaje do niej jeszcze 6 m)', () => {
  const domy = [[-40, -12, -20, 5, 18], [5.3, 9.1, -30, 30, 33], [20, 38, 11, 27, 9.5]], m = mapaDachow(...bryly(domy), { zbocze: 3 });
  for (let x = -60; x <= 60; x += 0.7) for (let y = -45; y <= 45; y += 0.7) for (const [x0, x1, y0, y1, z] of domy) {
    const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)); if (d <= 2) assert.ok(wysokoscZMapy(m, x, y) >= z - (d === 0 ? 1e-3 : 2.2 * d), `(${x.toFixed(1)}, ${y.toFixed(1)}), ${d.toFixed(1)} m od ściany: ${wysokoscZMapy(m, x, y).toFixed(1)} przy dachu ${z}`);
  }
});
