// Drzewa toru szybkiego ruchu: miejsca z eksportu, poziomy tekstur, listy razem z pełnym modelem i materiał (src/3d/tor21/drzewaToru.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { BAJTY_DRZEWA, poziomyDrzew, rozpakujDrzewa } from '../src/3d/tor21/drzewaToru.js';
import { spakujDrzewa } from '../scripts/tor21-gry.mjs';

const plik = (p) => new URL('../assets/terra-nova/' + p, import.meta.url), bin = readFileSync(plik('tor21/drzewa.bin')), tor = JSON.parse(readFileSync(plik('tor21/tor21.json'))), zestaw = JSON.parse(readFileSync(plik('tor21-drzewa/drzewa.json')));
const M = rozpakujDrzewa(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length), zestaw.gatunki), zDrzewami = Object.entries(tor.czesci).filter(([, c]) => c.drzewa);

test('miejsca drzew: każda część ma własny ciągły zakres, a drzewa stoją w jej bryle', () => {
  let od = 0; for (const [id, c] of zDrzewami) { assert.equal(c.drzewa[0], od, id); od += c.drzewa[1]; } assert.equal(od, M.n); assert.equal(bin.length, M.n * BAJTY_DRZEWA);
  for (const id of ['oranzerie', 'tarasy', 'przystan', 'wieze', 'pierscien'].map((q) => 'grzbiet-' + q)) assert.ok(tor.czesci[id].drzewa?.[1] > 1000, id);
  for (const id of ['akwedukt-przeslo', 'akwedukt-rozeta', 'kotwica-miasto-struna', 'kotwica-struna-miasto', 'tunel-struna-studnia', 'tunel-akwedukt-nawa']) assert.ok(tor.czesci[id].drzewa?.[1] > 20, id);
  // czoła miast: bloki pokrywają cały zakres części, a miejsca liczą się od początku bloku
  const poczatek = (c, i) => { const q = c.bloki?.find(([a, ile]) => i - c.drzewa[0] >= a && i - c.drzewa[0] < a + ile); assert.ok(!c.bloki || q); return q ? q.slice(2) : [0, 0, 0]; };
  for (const [id, c] of zDrzewami) { if (c.bloki) { let n = 0; for (const [a, ile] of c.bloki) { assert.equal(a, n); assert.ok(ile <= 900); n += ile; } assert.equal(n, c.drzewa[1]); } const [x0, y0, z0, x1, y1, z1] = c.poziomy[0].prostokat; for (let i = c.drzewa[0]; i < c.drzewa[0] + c.drzewa[1]; i++) {
    const [wx, wy, wz, h] = M.a.subarray(i * 4, i * 4 + 4), [px, py, pz] = poczatek(c, i), x = wx + px, y = wy + py, z = wz + pz, g = Math.floor(M.b[i * 4 + 1]); assert.ok(x > x0 - 12 && x < x1 + 12 && y > y0 - 12 && y < y1 + 12 && z > z0 - 25 && z < z1 + 1, `${id}: ${x} ${y} ${z}`); assert.ok(h > 2 && h < 100 && zestaw.gatunki[g], `${id}: wysokość ${h}, gatunek ${g}`);
  } }
});

test('gatunki: na torze rosną wszystkie grupy, w palmiarniach palmy', () => {
  const ile = (id) => { const [od, n] = tor.czesci[id].drzewa, w = {}; for (let i = od; i < od + n; i++) { const q = zestaw.gatunki[Math.floor(M.b[i * 4 + 1])].nazwa; w[q] = (w[q] ?? 0) + 1; } return w; }, A = ile('grzbiet-oranzerie'), B = ile('grzbiet-tarasy');
  assert.ok(A.palma + A.daktylowiec + A.paproc > 500, JSON.stringify(A)); assert.ok(B.zwis > 300 && B.wisnia + B.kwitnace > 60 && B.cyprys > 40, JSON.stringify(B)); assert.ok(Object.keys(B).length >= 10);
  const py = readFileSync(new URL('../scripts/blender/tor21/koncepcje/trasa/zielen.py', import.meta.url), 'utf8').match(/^GATUNKI = dict\((.*)\)/m)[1].split(',').map((q) => q.trim().split('=')[0]); assert.deepEqual(py, zestaw.gatunki.map((g) => g.nazwa), 'kolejność gatunków w Blenderze i w wypieku');
});

test('zapis miejsc: spakowane i rozpakowane drzewo ma te same wymiary', () => {
  const b = spakujDrzewa([[-901.3, 2870.25, 811.9, 31.2, 11.7, 4, 3, .6, 1.2, 1.9]]), q = rozpakujDrzewa(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), zestaw.gatunki);
  assert.ok(Math.abs(q.a[0] + 901.3) < .07 && Math.abs(q.a[1] - 2870.25) < .07 && Math.abs(q.a[3] - 31.2) < .02); assert.ok(Math.abs(q.b[0] * zestaw.gatunki[3].promien - 11.7) < .02); assert.ok(Math.abs(q.b[1] - 3 - 4 / (2 * Math.PI)) < .01); assert.equal(q.b[2] & 255, 242);
});

test('poziomy tekstur trzymają krycie i barwę liści, a pusty brzeg ich nie ściemnia', () => {
  const W = 32, H = 32, b = new Uint8Array(W * H * 4), k = new Uint8Array(W * H * 12); for (let i = 0; i < W * H; i++) { const l = (i % W + (i / W | 0)) % 2; b.set(l ? [100, 200, 60, 255] : [0, 0, 0, 255], i * 4); for (let q = 0; q < 3; q++) k[((i / W | 0) * W * 3 + i % W + q * W) * 4] = q < 2 ? 128 : l * 255; }
  const { A, B } = poziomyDrzew(b, k, W, H, 4); assert.deepEqual(A.map((q) => q.width), [32, 16, 8, 4]); assert.equal(B[3].data.length, 32);
  for (const p of A.slice(1)) for (let i = 0; i < p.width * p.height; i++) assert.ok(p.data[i * 4 + 1] > 195 && p.data[i * 4 + 3] > 120 && p.data[i * 4 + 3] < 175, `${p.width}: ${p.data.slice(i * 4, i * 4 + 4)}`);
});

test('rozmiar: obrazki do 3,5 MB, miejsca do 1,6 MB, przęsło do 4 tysięcy roślin', () => {
  assert.ok(statSync(plik('tor21-drzewa/barwa.webp')).size + statSync(plik('tor21-drzewa/ksztalt.webp')).size < 3.5e6); assert.ok(bin.length < 1.6e6); assert.ok(zDrzewami.every(([, c]) => c.bloki || c.drzewa[1] < 4000));
});
