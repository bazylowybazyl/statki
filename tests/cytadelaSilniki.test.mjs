import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { utworzFale } from '../dema/budowa-miasta/falaUderzeniowa.js';
import { drganiaSilnikow, efektyPrzyziemienia, LADOWANIE_MODELU as L, utworzLadowanieModelu } from '../dema/budowa-miasta/ladowanieModelu.js';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';

test('dysze, fala i osmalenie zachowują przebieg lądowania z budowy miasta', () => {
  const miasto = utworzLadowanieModelu({ atmosfera: false });
  const wynik = {}, front = {};
  for (const t of [0, L.tHam, L.tHam + 0.23, 8, 10.5, 10.85, 11.5, 13, 16, 0]) {
    const s = miasto.klatka(t);
    const fx = efektyPrzyziemienia(s.h, t - L.tHam, t - L.tDol, L, wynik, front);
    assert.equal(fx, wynik);
    for (const k of ['ham', 'pyl', 'pylR', 'ziemia', 'spalenie', 'fala']) assert.deepEqual(fx[k], s[k]);
    if (fx.fala) assert.equal(fx.fala, front);
  }
  assert.equal(wynik.fala, null);
  assert.equal(wynik.spalenie, 0);
  assert.ok(efektyPrzyziemienia(1200, 0.23, -10).ham > 1.2);
  assert.equal(efektyPrzyziemienia(900, 1, -8).ham, 1.1);
  const kontakt = efektyPrzyziemienia(0, 8, 0);
  assert.equal(kontakt.ham, 1.4);
  assert.equal(kontakt.ziemia, 1.4);
  assert.equal(kontakt.pyl, 1.25);
  assert.equal(kontakt.fala.sila, 26);
  const po = efektyPrzyziemienia(0, 9, 0.7);
  assert.equal(po.ham + po.ziemia, 0);
  assert.ok(po.fala.r > kontakt.fala.r && po.fala.sila < kontakt.fala.sila && po.pylR > kontakt.pylR);
  const koniec = efektyPrzyziemienia(0, 12, 3.6);
  assert.equal(koniec.fala, null);
  assert.equal(koniec.pyl, 0);
  assert.equal(koniec.spalenie, 1);
});

test('zapłon przy podejściu jest związany z hamowaniem na wybranym torze', () => {
  for (const grunt of [0, 665, 5000]) {
    const lot = utworzLot({ R: 5675000, grunt });
    assert.ok(lot.zaplon > 0 && lot.zaplon < lot.przyziemienie);
    assert.equal(lot.stan(lot.zaplon - 0.1).ham, 0);
    const s = lot.stan(lot.zaplon + 0.23);
    assert.ok(s.ham > 0 && s.h > 720 && s.tp < 0);
    const fx = efektyPrzyziemienia(s.h, s.odZaplonu, s.tp);
    assert.ok(fx.ham > 1.2 && fx.pyl === 0 && fx.ziemia === 0);
    lot.stan(lot.przyziemienie, s);
    assert.equal(efektyPrzyziemienia(s.h, s.odZaplonu, s.tp).ham, 1.4);
  }
});

test('impuls kamery od silników gaśnie po kontakcie i powtarza się po przewinięciu', () => {
  const dr = new Float64Array(3);
  const kontakt = drganiaSilnikow(10.5, 0, 9.1, 0, dr).slice();
  assert.ok(kontakt.some(x => Math.abs(x) > 1));
  drganiaSilnikow(14.5, 0, 13.1, 4, dr);
  assert.ok(dr.every(x => Math.abs(x) < 0.001));
  drganiaSilnikow(0, 1750, -1.4, -10.5, dr);
  assert.ok(dr.every(x => x === 0));
  assert.deepEqual(drganiaSilnikow(10.5, 0, 9.1, 0, dr), kontakt);
});

test('front fali pozostaje na lądowisku po przeniesieniu początku układu kamery', () => {
  const fala = utworzFale();
  const kamera = new PerspectiveCamera(50, 16 / 9, 1, 10000);
  const renderer = { getDrawingBufferSize: v => v.set(1920, 1080) };
  kamera.position.set(0, -800, 700);
  kamera.lookAt(new Vector3(0, 0, 0));
  fala.ustaw(renderer, kamera, 0, 0, 350, 70, 26);
  const a = fala.uA.value.clone(), b = fala.uB.value.clone();
  assert.ok(a.z > 100 && b.x > 0 && b.y > 0 && b.y < 1);
  kamera.position.add(new Vector3(284, 108, -137));
  fala.ustaw(renderer, kamera, 284, 108, 350, 70, 26, -137);
  assert.ok(a.clone().sub(fala.uA.value).length() < 1e-6);
  assert.ok(b.clone().sub(fala.uB.value).length() < 1e-6);
  fala.wylacz();
  assert.equal(fala.uB.value.x, 0);
});
