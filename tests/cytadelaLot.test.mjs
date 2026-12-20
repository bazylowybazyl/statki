import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';

const R = 5675000, G = 9.80665;
const lot = utworzLot({ R, orbitalny: true });

test('domyślny start z zawisu i pionowe zejście nie przesuwają cytadeli względem celu', () => {
  const pion = utworzLot({ R, grunt: 68 });
  const s = pion.stan(0);
  assert.equal(pion.droga, 0);
  assert.equal(s.v, 0);
  assert.equal(s.h, 320000 - 68);
  assert.equal(s.nap + s.ham, 0);
  assert.ok(pion.stan(1).nap > 0 && pion.stan(1).vh < 0);
  const fazy = [];
  for (let i = 0; i <= pion.czas * 60 + 1; i++) {
    pion.stan(i / 60, s);
    if (s.faza !== fazy.at(-1)) fazy.push(s.faza);
    for (const k of ['d', 'vd', 'ad', 'wiatrD', 'pochylenie']) assert.ok(s[k] === 0, k);
    assert.ok(s.v === -s.vh && s.vh <= 0);
    assert.ok(Number.isFinite(s.wiatrH) && Number.isFinite(s.przeciazenie));
    if (s.q > 0) assert.equal(s.nap, 0);
    if (s.v > 0) assert.equal(s.wiatrH, 1);
  }
  assert.deepEqual(fazy, ['pion', 'wejscie', 'plazma', 'klapy', 'hamowanie', 'przyziemienie', 'koniec']);
  const goraco = pion.stan(21);
  assert.ok(goraco.plazma > 0.9 && goraco.mach > 5 && goraco.strumien > 40000);
  assert.ok(pion.stan(26).temperatura > goraco.temperatura);
  assert.deepEqual(pion.stan(0, s), pion.stan(0));
});

test('hamowanie na pionowym torze uwzględnia krótszą kolumnę powietrza w górach', () => {
  for (const grunt of [0, 665, 2500, 3500, 5000, 7000]) {
    const pion = utworzLot({ R, grunt });
    const s = {};
    for (let t = 0; t < pion.przyziemienie; t += 0.025) {
      pion.stan(t, s);
      assert.ok(s.nap * s.ham === 0 && s.d === 0 && s.vh <= 0);
      if (t > pion.zaplon) assert.ok(s.ham > 0);
    }
    pion.stan(pion.przyziemienie - 0.01, s);
    assert.ok(s.h > 0 && s.h < 0.02 && s.v < 1 && s.stopy === 1);
    pion.stan(pion.przyziemienie, s);
    assert.equal(s.h + s.v + s.d, 0);
    pion.stan(pion.czas, s);
    assert.equal(s.ham + s.nap + s.klapy + s.pyl, 0);
  }
});

test('z orbity kołowej sprowadza impuls wsteczny, a w próżni pojazd zachowuje moment pędu', () => {
  const start = lot.stan(0);
  assert.equal(start.h, 320000);
  assert.equal(start.vh, 0);
  assert.equal(start.vd, Math.sqrt(G * R * R / (R + start.h)));
  assert.equal(start.pochylenie, Math.PI / 2);
  assert.equal(start.d, lot.droga);
  assert.ok(start.d > R && start.d < 1.3 * R);
  assert.ok(lot.stan(1).ham > 0);
  const a = lot.stan(4), b = lot.stan(9);
  assert.ok(a.vd < start.vd && b.vh < a.vh && a.vh < 0);
  for (const s of [a, b]) {
    assert.equal(s.ham + s.q + s.rho + s.strumien + s.smugi + s.plazma, 0);
  }
  const stosunek = b.vd * (R + b.h) / (a.vd * (R + a.h));
  assert.ok(Math.abs(stosunek - 1) < 1e-6);
});

test('po wejściu opór odbiera energię, osłona reaguje na grzanie z opóźnieniem', () => {
  const s = lot.stan(20);
  assert.equal(s.ham, 0);
  assert.ok(s.mach > 10 && s.plazma > 0.9 && s.oslona > 0.9);
  assert.ok(Math.abs(s.q - 0.5 * s.rho * s.v ** 2) < 1e-9);
  assert.ok(Math.abs(s.mach - s.v / Math.sqrt(1.4 * 287 * s.temp)) < 1e-9);
  // Moc tracona na opór na kilogram. Nośność prostopadła do v nie wykonuje pracy.
  const g = G * R * R / (R + s.h) ** 2;
  const strata = -s.vd * s.ad - s.vh * (s.ah + g);
  const cd = s.oporN / (s.q * 69000);
  assert.ok(cd > 1.3 && cd < 1.5);
  assert.ok(Math.abs(strata - s.oporN * s.v / 1.25e8) < 1e-7);
  let grzanie = 0, temperatura = 0, napor = 0, tG, tT, tQ;
  for (let i = 0; i < lot.przyziemienie * 60; i++) {
    const t = i / 60;
    lot.stan(t, s);
    if (s.strumien > grzanie) { grzanie = s.strumien; tG = t; }
    if (s.temperatura > temperatura) { temperatura = s.temperatura; tT = t; }
    if (s.q > napor) { napor = s.q; tQ = t; }
  }
  assert.ok(tG < tT && tT < tQ);
  assert.ok(grzanie > 200000 && temperatura > 1400 && napor > 90000);
  assert.equal(lot.stan(tQ).klapy, 0);
});

test('przewijanie lotu daje ten sam stan co płynny przelot, także po końcu', () => {
  const s = {}, fazy = [];
  let d = Infinity, h = Infinity;
  for (let i = 0; i <= lot.czas * 60 + 1; i++) {
    assert.equal(lot.stan(i / 60, s), s);
    if (s.faza !== fazy.at(-1)) fazy.push(s.faza);
    assert.ok(s.h >= 0 && s.h <= h && s.d >= 0 && s.d <= d);
    assert.ok(s.vh <= 0 && s.vd >= 0);
    h = s.h;
    d = s.d;
    if (s.v > 0) {
      assert.ok(Math.abs(s.wiatrD * s.v + s.vd) < 1e-9);
      assert.ok(Math.abs(s.wiatrH * s.v + s.vh) < 1e-9);
      const alfa = Math.atan2(s.vd, -s.vh) - s.pochylenie;
      assert.ok(alfa >= 0 && alfa <= 0.152);
    }
    for (const k of ['ham', 'plazma', 'smugi', 'oslona', 'stopy', 'klapy', 'pyl']) {
      assert.ok(s[k] >= 0 && s[k] <= 1, k);
    }
  }
  assert.deepEqual(fazy, ['deorbitacja', 'wejscie', 'plazma', 'klapy', 'hamowanie', 'przyziemienie', 'koniec']);
  for (const t of [20.7, 0, lot.czas, 43.1, lot.przyziemienie]) {
    assert.deepEqual(lot.stan(t, s), lot.stan(t));
  }
});

test('pionowe podejście i miękkie przyziemienie nad niziną i wysoko w górach', () => {
  for (const grunt of [0, 3000, 7000]) {
    const l = grunt ? utworzLot({ R, grunt, orbitalny: true }) : lot;
    assert.ok(l.czas >= 55 && l.czas < 70);
    assert.equal(l.stan(0).h + grunt, 320000);
    const s = {};
    for (let t = 0; t < l.przyziemienie; t += 0.05) {
      l.stan(t, s);
      if (s.h < 2000) assert.ok(s.d < 1 && s.vd < 1);
      if (s.h < 1000) assert.ok(s.ham > 0.2 && s.klapy === 1);
    }
    l.stan(l.przyziemienie - 0.01, s);
    assert.ok(s.h > 0 && s.h < 0.02 && s.v < 1 && s.vh < 0);
    assert.equal(s.stopy, 1);
    l.stan(l.przyziemienie, s);
    for (const k of ['tp', 'h', 'd', 'v', 'vd', 'vh', 'q', 'pochylenie']) assert.equal(s[k], 0);
    assert.ok(s.ham > 0 && s.pyl > 0);
    l.stan(l.czas, s);
    assert.equal(s.ham + s.pyl + s.klapy + s.v, 0);
    assert.equal(s.stopy, 1);
  }
});
