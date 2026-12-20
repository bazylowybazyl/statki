import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fala, entalpia, GAZ, PROMIEN_OSLONY } from '../dema/ladowanie-cytadeli/hipersonika.js';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';

const R = 5675000;
function blisko(a, b, tol = 1e-8) {
  assert.ok(Math.abs(a - b) <= tol * Math.max(Math.abs(b), 1e-30), a + ' ≠ ' + b);
}

test('poniżej prędkości dźwięku i w próżni nie ma skoku ani pozostałości jonizacji', () => {
  const s = {};
  fala(s, 260, 0.001, 7200);
  assert.ok(s.elektrony > 1e19);
  for (const [rho, v] of [[0, 7250], [1.2, 0], [1.2, 300]]) {
    fala(s, 260, rho, v);
    assert.equal(s.sprezenie, 1);
    assert.equal(s.tempFali, 260);
    assert.equal(s.predkoscZaFala, v);
    assert.equal(s.cisnienieFali, rho * GAZ * 260);
    for (const k of ['elektrony', 'jonizacja', 'atomy', 'azotAtomowy', 'tlenAtomowy', 'odstepFali'])
      assert.equal(s[k], 0, k);
  }
});

test('słaba fala odpowiada wzorom dla gazu doskonałego', () => {
  const s = {}, T = 260;
  fala(s, T, 1, 1.5 * Math.sqrt(1.4 * GAZ * T));
  blisko(s.sprezenie, 6 * 2.25 / 7.25);
  blisko(s.cisnienieFali / (GAZ * T), (7 * 2.25 - 1) / 6);
  blisko(s.tempFali / T, (7 * 2.25 - 1) / (6 * s.sprezenie));
});

test('za silną falą zachowane są strumienie masy, pędu i energii z drganiami i dysocjacją', () => {
  const s = {};
  for (const T of [187, 225, 287]) for (const rho of [1e-10, 0.00001, 0.004, 0.13, 1.2]) {
    for (const u of [800, 1700, 2600, 4500, 5750, 7100, 7500]) {
      fala(s, T, rho, u);
      const n = s.azotAtomowy, o = s.tlenAtomowy, v = s.predkoscZaFala;
      const r = rho * s.sprezenie, p = r * GAZ * (1 + 0.79 * n + 0.21 * o) * s.tempFali;
      assert.ok(s.tempFali > T && s.sprezenie > 1 && s.elektrony >= 0);
      assert.ok(o >= n && o <= 1 && n >= 0 && s.jonizacja < 1);
      blisko(r * v, rho * u);
      blisko(p, s.cisnienieFali);
      blisko(p + r * v * v, rho * (GAZ * T + u * u));
      blisko(entalpia(s.tempFali, n, o) + v * v / 2, entalpia(T, 0, 0) + u * u / 2, 1e-6);
    }
  }
});

test('silne wejście rozbija cząsteczki i zbliża falę do spodu osłony', () => {
  const s = {}, b = {};
  fala(s, 245, 0.002, 7000);
  fala(b, 245, 0.002, 2500);
  assert.ok(s.tlenAtomowy > 0.99 && s.azotAtomowy > 0.2 && s.azotAtomowy < 0.7);
  assert.ok(s.tempFali > 5800 && s.tempFali < 7800);
  assert.ok(s.sprezenie > 10 && s.odstepFali < b.odstepFali);
  blisko(s.odstepFali * s.sprezenie, 0.78 * PROMIEN_OSLONY);
  assert.ok(b.jonizacja < 1e-7 && s.jonizacja > 1e-4);
  // W bardzo rozrzedzonym gazie warstwa jest zbyt krótka na osiągnięcie równowagi.
  fala(s, 187, 1e-10, 7000);
  const k = 5.3e6 / 6.02214076e23 * Math.exp(-31900 / s.tempFali);
  const beta = 4e-13 * Math.sqrt(300 / s.tempFali);
  const rownowaga = Math.sqrt(k / beta) * s.atomy;
  assert.ok(s.elektrony > 0 && s.elektrony < 0.1 * rownowaga);
});

test('opór hipersoniczny wynika z nacisku, a żar może być silny przy słabej jonizacji', () => {
  for (const orbitalny of [true, false]) {
    const lot = utworzLot({ R, orbitalny, grunt: 68 });
    const s = lot.stan(20);
    const alfa = Math.atan2(s.vd, -s.vh) - s.pochylenie;
    const u = s.v * Math.cos(alfa);
    const nacisk = s.cisnienieFali - s.rho * GAZ * s.temp + s.rho * u * s.predkoscZaFala / 2;
    blisko(s.oporN, 0.745 * 69000 * nacisk * Math.cos(alfa));
    assert.ok(s.strumien > 0 && s.strumien < 1.74e-4 * Math.sqrt(s.rho / PROMIEN_OSLONY) * u ** 3);
    assert.ok(s.plazma > 0.9 && s.tempFali > s.temperatura);
    assert.ok(orbitalny ? s.jonizacja > 1e-4 : s.jonizacja < 1e-7);
    assert.ok(lot.stan(26).elektrony < s.elektrony * 0.01);
    lot.stan(lot.czas, s);
    assert.equal(s.elektrony + s.odstepFali + s.plazma + s.strumien, 0);
    assert.deepEqual(lot.stan(20, s), lot.stan(20));
  }
});
