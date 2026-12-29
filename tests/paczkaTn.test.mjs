// Paczka modelu `.tnm`: po spakowaniu i odczycie karta dostaje tę samą siatkę co z GLB (`dema/budowa-miasta/paczkaTn.js`, `spakuj.mjs`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { bezSwiatlaOtoczenia, spakuj } from '../scripts/blender/budowle-miasta/spakuj.mjs';
import { rozpakujTnm } from '../dema/budowa-miasta/paczkaTn.js';

/** Płatki po dwa trójkąty: ściany, szyby z wnętrzem i para, każdy ze swoją rolą, numerem okna i ruchem. */
function model(ile = 90) {
  const n = ile * 4, t = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), fl: new Float32Array(n * 7), kol: new Uint8Array(n * 4), u1: new Uint16Array(n * 2), ruch: new Float32Array(n) }, I = [[], [], []];
  for (let q = 0; q < ile; q++) {
    const a = q * 0.37, os = [Math.cos(a), Math.sin(a), 0], cz = q % 9 === 8 ? 2 : q % 9 > 5 ? 1 : 0, rola = [0, 31.2375, 25][cz];
    for (let k = 0; k < 4; k++) {
      const v = q * 4 + k, u = k === 1 || k === 2 ? 1 : 0, w = k > 1 ? 1 : 0, r = 60 + q * 0.21;
      t.pos.set([os[0] * r - os[1] * u * 2.4, os[1] * r + os[0] * u * 2.4, w * 3.1 + q * 0.043].map((x) => Math.round(x * 100) / 100), v * 3);      // pełne centymetry: porównanie nie trafia w granicę zaokrąglenia
      t.nor.set(os, v * 3);
      t.fl.set([q * 3.3 + u * 2.4, w * 3.1, rola, cz === 1 ? 700000 + q : 0, 2.4, 3.1, q % 5], v * 7);
      t.kol.set([120, 110, 90 + (q % 7), 40 + ((v * 37) % 200)], v * 4); t.u1.set([u * 65535, w * 65535], v * 2); t.ruch[v] = q % 11 === 3 ? 2 : 0;
    }
    I[cz].push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
  }
  return { ...t, idx: Uint32Array.from([...I[0], ...I[1]]), para: Uint32Array.from(I[2]), opis: { szyby: { od: I[0].length, ile: I[1].length }, hBezPary: 9 } };
}
const bufor = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
/** Trójkąt jako zestaw narożników w kolejności obiegu, od najmniejszego: porządek wierzchołków w pliku się zmienia, obraz nie. */
const trojkaty = (t, idx, mnoznik, ruchOd) => { const o = []; for (let k = 0; k < idx.length; k += 3) { const w = [0, 1, 2].map((j) => { const v = idx[k + j], z = (x, d) => (Math.round(x / d) * d + 0).toFixed(2);
  const rola = t.fl[v * 7 + 2] + (t.ruch?.[v] ? mnoznik * (ruchOd + t.ruch[v]) : 0); return [z(t.pos[v * 3], 0.01), z(t.pos[v * 3 + 1], 0.01), z(t.pos[v * 3 + 2], 0.01), Math.fround(rola).toFixed(3), t.fl[v * 7 + 3], ...t.kol.subarray(v * 4, v * 4 + 4), ...t.u1.subarray(v * 2, v * 2 + 2)].join(','); });
  const m = w.indexOf([...w].sort()[0]); o.push([w[m], w[(m + 1) % 3], w[(m + 2) % 3]].join(' ')); } return o.sort(); };

test('paczka oddaje te same trójkąty, role, numery okien, barwy i ruch', async () => {
  const t = model(), b = await spakuj(t), w = await rozpakujTnm(bufor(b), { ruchOd: 40, mnoznik: 32 });
  assert.equal(w.wierzcholki, 360); assert.equal(w.trojkaty, t.idx.length / 3); assert.deepEqual(w.opis, t.opis);
  const s = t.opis.szyby;
  // ściany, szyby i para zostają w swoich częściach indeksu, bo strona rysuje je osobno
  assert.deepEqual(trojkaty(w, w.idx.subarray(0, s.od)), trojkaty(t, t.idx.subarray(0, s.od), 32, 40));
  assert.deepEqual(trojkaty(w, w.idx.subarray(s.od)), trojkaty(t, t.idx.subarray(s.od), 32, 40));
  assert.deepEqual(trojkaty(w, w.para), trojkaty(t, t.para, 32, 40));
});

test('dokładność: pół milimetra położenia i płyt, sześć setnych stopnia normalnej', async () => {
  const t = model(), w = await rozpakujTnm(bufor(await spakuj(t))), klucz = (q, v) => q.u1[v * 2] + ',' + q.u1[v * 2 + 1] + ',' + Math.round(q.pos[v * 3 + 2] * 1000) + ',' + Math.round(q.pos[v * 3] * 20) + ',' + Math.round(q.pos[v * 3 + 1] * 20);
  const zr = new Map(); for (let v = 0; v < 360; v++) zr.set(klucz(t, v), v);
  let ile = 0;
  for (let v = 0; v < w.wierzcholki; v++) {
    const o = zr.get(klucz(w, v)); if (o === undefined) continue; ile++;
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(w.pos[v * 3 + c] - t.pos[o * 3 + c]) < 0.00035);
    for (let c = 0; c < 2; c++) assert.ok(Math.abs(w.fl[v * 7 + c] - t.fl[o * 7 + c]) < 0.0004);
    const kat = Math.acos(Math.min(1, w.nor[v * 3] * t.nor[o * 3] + w.nor[v * 3 + 1] * t.nor[o * 3 + 1] + w.nor[v * 3 + 2] * t.nor[o * 3 + 2])) * 180 / Math.PI;
    assert.ok(kat < 0.08, `normalna ${kat}`);
  }
  assert.ok(ile > 300, `porównanych ${ile}`);
});

test('paczka jest dużo mniejsza od tablic karty, a zły plik daje zrozumiały błąd', async () => {
  const b = await spakuj(model(3000));
  assert.ok(b.length * 8 < 3000 * 4 * 60, `${b.length} bajtów`);
  await assert.rejects(rozpakujTnm(new TextEncoder().encode('<!doctype html>').buffer), /to nie jest paczka modelu/);
});
test('model z przebiegu próbnego, bez światła otoczenia, nie wejdzie do gry', () => {
  const kol = (ao) => Uint8Array.from({ length: 400 }, (_, i) => (i % 4 === 3 ? ao(i >> 2) : 120));
  assert.equal(bezSwiatlaOtoczenia(kol(() => 255)), true); assert.equal(bezSwiatlaOtoczenia(kol((v) => (v < 60 ? 255 : 140))), false); assert.equal(bezSwiatlaOtoczenia(model().kol), false);
});
