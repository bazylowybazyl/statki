// Słup dymu (`dema/budowa-miasta/ogienDym.js`): droga dymu, przyklejony obraz kłębów i zapis z `assets/ogien/`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three/webgpu';
import { uniformyOgnia } from '../dema/budowa-miasta/ogienObraz.js';
import { uniformyDymu, utworzDymy } from '../dema/budowa-miasta/ogienDym.js';

const spis = JSON.parse(readFileSync(new URL('../assets/ogien/ogien.json', import.meta.url), 'utf8')).atlasy;
const nowe = (ile = 4) => utworzDymy({ tekstura: new THREE.DataTexture(new Uint8Array(4), 1, 1), opis: spis.dym }, ile, uniformyOgnia(), uniformyDymu());
const zrodlo = o => ({ x: 10, y: 20, z: 5, r0: 8, wzlot: 200, zycie: 30, wznosi: 12, wiatr: { x: 6, y: 0 }, t: 1000, nr: 3, sila: () => 1, jasny: u => u, ...o });
const miejsca = (D, slup = 0) => Array.from({ length: D.PIERSCIENI }, (_, i) => { const o = (slup * D.PIERSCIENI + i) * 8, d = D.dane; return { x: d[o], y: d[o + 1], z: d[o + 2], r: d[o + 3], gest: d[o + 4], jasny: d[o + 5], wiek: d[o + 6], s: d[o + 7] }; });

test('zapis ognia i dymu ma rozmiar z opisu i mieści się w pamięci', () => {
  let razem = 0;
  for (const [nazwa, a] of Object.entries(spis)) { const b = gunzipSync(readFileSync(new URL(`../assets/ogien/${a.plik}`, import.meta.url))); assert.equal(b.length, a.bok[0] * a.bok[1] * 4, nazwa); razem += b.length * 4 / 3; }
  assert.deepEqual([spis.dym.bok[0], spis.dym.bok[1]], [spis.dym.klatka[0] * spis.dym.klatek, spis.dym.klatka[1]]);
  assert.ok(razem < 20e6, `${(razem / 1e6).toFixed(1)} MB na karcie`);
});

test('obraz słupa domyka się w pionie i po bokach nic w nim nie ma', () => {
  const { bok: [w, h], klatka: [kw], klatek } = spis.dym, b = gunzipSync(readFileSync(new URL('../assets/ogien/dym.bin', import.meta.url)));
  let szew = 0, obok = 0, brzeg = 0;
  for (let x = 0; x < w; x++) { szew += Math.abs(b[4 * x + 3] - b[4 * ((h - 1) * w + x) + 3]); obok += Math.abs(b[4 * (200 * w + x) + 3] - b[4 * (201 * w + x) + 3]); }
  for (let k = 0; k < klatek; k++) for (let y = 0; y < h; y++) brzeg = Math.max(brzeg, b[4 * (y * w + k * kw) + 3], b[4 * (y * w + k * kw + kw - 1) + 3]);
  assert.ok(szew < obok * 2 + w, `szew ${szew}, zwykły sąsiad ${obok}`); assert.ok(brzeg < 40, `krycie na brzegu ${brzeg}`);
});

test('dym idzie w górę, z wiatrem, rozszerza się i znika na końcu', () => {
  const D = nowe(); D.zacznij(); D.slup(zrodlo()); D.zakoncz(0, -300, 200);
  const M = miejsca(D);
  assert.equal(D.liczba, 1); assert.ok(Math.hypot(M[0].x - 10, M[0].y - 20, M[0].z - 5) < 0.01, 'zaczyna się w źródle');
  for (let i = 1; i < M.length; i++) { assert.ok(M[i].z > M[i - 1].z && M[i].r > M[i - 1].r && M[i].s > M[i - 1].s, `miejsce ${i}`); }
  assert.ok(M.at(-1).x > 100 && Math.abs(M.at(-1).y - 20) < 45, 'niesie go wiatr'); assert.ok(M.at(-1).z > 160 && M.at(-1).z < 205);
  assert.equal(M.at(-1).gest, 0); assert.ok(M[3].gest > 0.9);
});

test('obraz kłębów jedzie razem z dymem: ten sam dym po chwili ma to samo miejsce na obrazie', () => {
  // Miejsce na obrazie zależy tylko od chwili, w której dym powstał: s = (wiek − czas) · c, więc po dt przesuwa się o tyle, ile przybyło czasu.
  const w = t => { const D = nowe(); D.zacznij(); D.slup(zrodlo({ t })); D.zakoncz(0, -300, 200); return miejsca(D); }, a = w(1000), b = w(1002), c0 = 200 / 12 / 8;
  a.forEach((q, i) => assert.ok(Math.abs(b[i].s - q.s + 2 * c0) < 0.01, `miejsce ${i}: ${q.s} → ${b[i].s}`));
  // Rosnący pożar podnosi słup, ale obrazu nie przesuwa: dym w tym samym wieku ma to samo miejsce.
  const rosnie = wzlot => { const D = nowe(); D.zacznij(); D.slup(zrodlo({ t: 5000, wzlot, bieg: 2 })); D.zakoncz(0, -300, 200); return miejsca(D).map(q => q.s - q.wiek * 30 * 2); }, nisko = rosnie(120), wysoko = rosnie(300);
  nisko.forEach((v, i) => assert.ok(Math.abs(v - nisko[0]) < 0.01 && Math.abs(wysoko[i] - nisko[0]) < 0.01, `miejsce ${i}: ${v}, ${wysoko[i]}`));
  // Długa gra: liczby na karcie zostają małe, a obraz nie przeskakuje.
  assert.ok(w(5e6).every(q => Math.abs(q.s) < spis.dym.dlugosc * 256 + 100));
});

test('słup nie ma przerw: następne miejsce leży w zasięgu poprzedniego, także nad wąską wieżą', () => {
  // Miasto: wąski dom, wieża i słaby ogień; las i smugi nad nim; wolny krzak i drzewo.
  for (const [r0, wzlot, zycie, wznosi, rosnie] of [[4.1, 216, 30, 12.5, 0.17], [6.3, 270, 30, 12.5, 0.17], [10.6, 310, 30, 12.5, 0.17], [10.6, 123, 30, 12.5, 0.17], [13, 320, 32, 13.5, 0.19], [5, 120, 19, 9, 0.16], [0.96, 26, 8.6, 5, 0.18], [3, 95, 12.7, 5, 0.18]]) for (const v of [0, 6.3, 9]) {
    const D = nowe(); D.zacznij(); D.slup(zrodlo({ r0, wzlot, zycie, wznosi, rosnie, wiatr: { x: v, y: 0 }, faluje: 0 })); D.zakoncz(0, -300, 200);
    const M = miejsca(D);
    for (let i = 1; i < M.length; i++) { const l = Math.hypot(M[i].x - M[i - 1].x, M[i].y - M[i - 1].y, M[i].z - M[i - 1].z) / M[i - 1].r; assert.ok(l < 1.9 && l > 0.1, `r0 ${r0}, wiatr ${v}, miejsce ${i}: ${l.toFixed(2)} promienia`); }
  }
});

test('dym zostaje po zgaszeniu ognia i odrywa się od źródła, a słupy idą od najdalszego', () => {
  const D = nowe(); D.zacznij(); D.slup(zrodlo({ sila: wiek => (wiek > 8 ? 1 : 0) })); D.slup(zrodlo({ y: 900, nr: 4 })); D.slup(zrodlo({ sila: () => 0, nr: 5 })); D.zakoncz(0, -300, 200);
  assert.equal(D.liczba, 2, 'źródło bez ognia nie daje słupa');
  const daleki = miejsca(D, 0), bliski = miejsca(D, 1);
  assert.ok(daleki[0].y > 800 && bliski[0].y < 100);
  assert.equal(bliski[0].gest, 0); assert.ok(bliski.some(q => q.gest > 0.5), 'dym sprzed zgaszenia dalej wisi');
  D.zgas(); assert.equal(D.mesh.visible, false);
});
