import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { POLA, SIEC } from '../src/game/ringSzeroki/siatka.js';
import { osadyLadu } from '../src/game/ringSzeroki/osady.js';
import { BOK_KOSMOS } from '../src/game/ringSzeroki/wymiary.js';

const warianty = ['plaski', 'ziemia', 'kosmos'];
const teren = (ksztalt, szerokosc, seed = 20261213) => utworzLad({ r: 6721000, kat: 1.0044, proba: { ksztalt, szerokosc, seed } });
const blisko = (a, b, eps) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b);

test('osady mają format lądu, stałe bufory, zawijają się przy R01 i wracają po oddaleniu', () => {
  for (const ksztalt of warianty) {
    const m = osadyLadu(teren(ksztalt, 150000)), { indeks, dane } = m;
    const bajty = indeks.byteLength + Object.values(dane).reduce((n, a) => n + a.byteLength, 0);
    assert.ok(2 * bajty < 5_000_000);
    assert.ok(indeks instanceof Uint32Array);
    for (const [pole, liczba] of Object.entries(POLA)) {
      assert.ok(dane[pole] instanceof Float32Array);
      assert.equal(dane[pole].length, indeks.length / 36 * 8 * liczba);
    }
    const n = m.ustaw(0, .5, 0);
    assert.ok(n > 0 && n <= indeks.length);
    assert.equal(m.ustaw(1, .5, 0), -1);
    assert.equal(m.ustaw(.000001, .5, .01), -1);
    const adres = dane.adresLadu.slice(0, n / 36 * 32);
    const u = adres.filter((_, j) => j % 4 === 0);
    assert.ok(Math.min(...u) < .001 && Math.max(...u) > .999);
    assert.equal(m.ustaw(.23, .6, 1), 0);
    assert.equal(m.ustaw(.24, .6, 1), -1);
    assert.ok(m.ustaw(.24, .6, 0) >= 0);
    assert.equal(m.ustaw(0, .5, 0), n);
    assert.deepEqual(dane.adresLadu.subarray(0, adres.length), adres);
    assert.equal(m.indeks, indeks);
    assert.equal(m.dane, dane);
    const inne = osadyLadu(teren(ksztalt, 150000, 7));
    inne.ustaw(0, .5, 0);
    assert.notDeepEqual(inne.dane.adresLadu.subarray(0, adres.length), adres);
  }
});

test('6–24 kwartały w osadzie, suche narożniki, fundamenty pod gruntem i dachy nad nim w każdym ułożeniu', () => {
  for (const ksztalt of warianty) for (const W of [80000, 150000, 220000]) {
    const lad = teren(ksztalt, W), m = osadyLadu(lad), O = lad.obwod;
    const znak = ksztalt === 'kosmos' ? 1 : ksztalt === 'ziemia' ? -1 : 0;
    const n = m.ustaw((103 * Math.PI / 180 - .92) / (2 * Math.PI), .53, 0);
    const { position, lokalna, adresLadu, gleba } = m.dane, osady = new Map();
    assert.ok(n > 0 && n % 36 === 0);
    const xyz = k => [0, 1, 2].map(j => position[3 * k + j] + lokalna[3 * k + j]);
    for (let k = 0; k < n / 36 * 8; k++) {
      const [x, y, z] = xyz(k), b = 4 * k;
      const d = lad.pion ? z + W / 2 : lad.r + BOK_KOSMOS - Math.sqrt(x*x + y*y);
      const h = znak ? znak * (Math.sqrt(x*x + y*y) - lad.r) : z;
      const s = lad.r * (lad.kat - Math.atan2(y, x));
      const p = lad.przekroj(s), grunt = lad.probka(p, d, {});
      assert.ok(d > p.zero && d < W);
      assert.ok(grunt.woda < -214 && grunt.las < .801);
      assert.ok(position[3 * k] % SIEC.krok === 0);
      blisko(adresLadu[b], s / O, 1e-7);
      blisko(adresLadu[b + 1], (d - p.od) / (W - p.od), 1e-7);
      assert.equal(adresLadu[b + 2], 0);
      assert.equal(adresLadu[b + 3], 3);
      blisko(gleba[b], d, .01);
      blisko(gleba[b + 1], h, .001);
      blisko(gleba[b + 2], grunt.woda, .01);
      assert.ok(gleba[b + 3] > 0 && gleba[b + 3] <= 1);
      if (k % 8 < 4) blisko(h, grunt.h - 24, .001);
      else assert.ok(h > grunt.h + 15 && h < grunt.h + 250);
      if (k % 8 === 0) {
        const pole = Math.floor(adresLadu[b] * 4096) * 32 + Math.floor(d / 10000);
        osady.set(pole, 1 + (osady.get(pole) || 0));
      }
    }
    for (const ile of osady.values()) assert.ok(ile >= 6 && ile <= 24);
    const a = xyz(m.indeks[6]), b = xyz(m.indeks[7]), c = xyz(m.indeks[8]);
    const ab = b.map((x, i) => x - a[i]), ac = c.map((x, i) => x - a[i]);
    const normalna = [0, 1, 2].map(i => ab[(i + 1) % 3] * ac[(i + 2) % 3] - ab[(i + 2) % 3] * ac[(i + 1) % 3]);
    assert.ok(znak ? znak * (normalna[0] * a[0] + normalna[1] * a[1]) > 0 : normalna[2] > 0);
  }
});
