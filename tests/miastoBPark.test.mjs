// Ruch parku „Wielka Rafa” i gondoli Koła: park.js musi dawać to samo co projekt (park.py, wzór z dane_ruchu.py), bez śmieci pamięci.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { utworzPark, nowaPoza, naMacierz, naEgzemplarz, wysokoscLiliowca } from '../src/game/miastoB/park.js';

const czytaj = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const dane = czytaj('../assets/terra-nova/miasto-b/park-tory.json'), wzor = czytaj('./dane/miastoB-park-wzor.json'), park = utworzPark(dane), wy = nowaPoza();

test('położenia i osie zgodne z park.py', () => {
  for (const w of wzor) {
    park.poza(w.id, w.nr, w.t, wy); const m = w.m, s = wy.skala, d = Math.hypot(wy.x - m[9], wy.g - m[10], wy.h - m[11]);
    assert.ok(d < 0.6, `${w.id} ${w.nr} t=${w.t}: ${d.toFixed(2)} m od wzoru`);
    const X = [m[0], m[3], m[6]], Z = [m[2], m[5], m[8]], kx = (wy.xx * X[0] + wy.xg * X[1] + wy.xh * X[2]) / s, kz = (wy.zx * Z[0] + wy.zg * Z[1] + wy.zh * Z[2]) / s;
    assert.ok(kx > 0.999 && kz > 0.999, `${w.id} ${w.nr} t=${w.t}: osie ${kx.toFixed(4)} ${kz.toFixed(4)}`);
  }
});

test('osie są prostopadłe, jednostkowe i nic nie skacze', () => {
  const p = nowaPoza();
  for (const id of park.idy) for (let i = 0; i < park.ile(id); i++) for (let t = 0; t < 400; t += 7.3) {
    park.poza(id, i, t, wy); park.poza(id, i, t + 1 / 60, p);
    const l = v => Math.hypot(wy[v + 'x'], wy[v + 'g'], wy[v + 'h']); for (const v of 'xyz') assert.ok(Math.abs(l(v) - 1) < 1e-9, id);
    assert.ok(Math.abs(wy.xx * wy.zx + wy.xg * wy.zg + wy.xh * wy.zh) < 1e-9, id);
    const d = Math.hypot(p.x - wy.x, p.g - wy.g, p.h - wy.h); if (id !== 'lodz_bystrza' || d < 200) assert.ok(d < 2.2, `${id} ${i} t=${t}: ${d} m w klatce`);        // łódź wraca z laguny na szczyt poza okiem
  }
});

test('Liliowiec: 40 s w górę, spadek 562 m w 10,7 s', () => {
  const L = { ...dane.liliowiec, faza: 0 }; assert.equal(wysokoscLiliowca(L, 0), 44); assert.ok(Math.abs(wysokoscLiliowca(L, 45) - 812) < 1e-9); assert.ok(Math.abs(wysokoscLiliowca(L, 46 + 10.704) - 250) < 1.5); assert.equal(wysokoscLiliowca(L, 74), 44);
});

test('gondole: w każdym miejscu dokładnie jedna kabina, góra mieszkalna, dół towarowy, pełny obrót w 40 minut', () => {
  const b = nowaPoza();
  for (let t = 0; t < 2400; t += 61) for (let i = 0; i < 32; i++) { park.gondola(i, t, wy, false); park.gondola(i, t, b, true); assert.notEqual(wy.widac, b.widac); assert.equal(wy.widac, wy.h > -110); assert.equal(wy.x, b.x); }
  park.gondola(3, 5, wy); park.gondola(3, 2405, b); assert.ok(Math.abs(wy.h - b.h) < 1e-6);
});

test('macierz dla siatek zestawu: prawoskrętna, schowany egzemplarz zwinięty do punktu', () => {
  const m = new Float64Array(16); park.poza('ryba_dziob', 1, 33, wy); naMacierz(wy, m, 0, 17000, 1400, 0);
  const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]); assert.ok(Math.abs(det - 1) < 1e-9); wy.widac = false; naMacierz(wy, m); assert.equal(m[0], 0);
});

test('egzemplarz zestawu: kwaternion zgodny z macierzą i z rozstawieniem zestawu', () => {
  const D = new Float64Array(16), m = new Float64Array(16);
  for (const id of park.idy) for (const t of [0, 17.3, 211]) {
    park.poza(id, park.ile(id) - 1, t, wy); wy.widac = true; naMacierz(wy, m); naEgzemplarz(wy, { x: 1, y: 2, z: 3, kat: 0 }, D); const [x, y, z, w] = D.subarray(4, 8), s = wy.skala;
    assert.ok(Math.abs(x * x + y * y + z * z + w * w - 1) < 1e-9, id);
    const Q = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
    [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]].forEach((v, i) => assert.ok(Math.abs(v / s - Q[i]) < 1e-9, `${id} t=${t} składnik ${i}`));
  }
});

test('bez nowych obiektów na położenie: najwyżej pudełka na liczby (40 B)', () => {
  const D = new Float64Array(16), r = { x: 0, y: 0, z: 0, kat: 0 }; const przebieg = () => { for (let k = 0; k < 400; k++) for (const id of park.idy) for (let i = 0; i < park.ile(id); i++) naEgzemplarz(park.poza(id, i, k * .11, wy), r, D); };
  for (let i = 0; i < 6; i++) przebieg(); let min = Infinity; for (let i = 0; i < 5; i++) { const a = process.memoryUsage().heapUsed; przebieg(); const b = process.memoryUsage().heapUsed; if (b >= a) min = Math.min(min, b - a); }
  let n = 0; for (const id of park.idy) n += park.ile(id); n *= 400; assert.ok(min < n * 40, `${(min / n).toFixed(1)} B na położenie`);
});
