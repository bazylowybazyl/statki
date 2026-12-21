// Radar 3D, wariant A „dysk z nóżkami” (`src/ui/radar3d/a/`): rzut, skala wysokości, kontrakt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzRadarA } from '../src/ui/radar3d/a/radarA.js';
import { elipsa, naDysk, rzutuj, scisnijWysokosc, ustawRzut } from '../src/ui/radar3d/a/rzut.js';
import { ustawKadr, utworzWejscie } from '../src/ui/radar3d/kontrakt.js';
import { sprawdzKontrakt } from './helpers/radar3dKontrakt.mjs';

const rzut = (W = 315, H = 173) => ustawRzut(ustawKadr(utworzWejscie().kadr, W, H, 1));

test('A: skala wysokości rośnie, jest symetryczna, czytelna przy ±60 i ±1000 j.', () => {
  assert.equal(scisnijWysokosc(0), 0);
  let p = 0;
  for (const dz of [10, 60, 200, 600, 1000, 3000, 4000]) {
    const v = scisnijWysokosc(dz);
    assert.ok(v > p, `rośnie przy ${dz}`);
    assert.equal(scisnijWysokosc(-dz), -v);
    p = v;
  }
  assert.ok(scisnijWysokosc(60) > 0.2, '±60 j. widać');
  assert.ok(scisnijWysokosc(1000) < 0.8, '±1000 j. nie na końcu skali');
  assert.equal(scisnijWysokosc(50000), 1);
});

test('A: rzut — środek, prawo, głąb mniejszy od bliży, wysokość w górę ekranu, odwrotność', () => {
  const r = rzut(), q = {}, d = {};
  rzutuj(r, 0, 0, 0, q);
  assert.ok(Math.abs(q.x - r.cx) < 1e-9 && Math.abs(q.y - r.cy) < 1e-9 && q.s === 1);
  const dal = rzutuj(r, 0, 1, 0, {}), bliz = rzutuj(r, 0, -1, 0, {});
  assert.ok(dal.y < r.cy && bliz.y > r.cy && dal.s < 1 && bliz.s > 1);
  assert.ok(rzutuj(r, 0.4, 0.2, 0.5, {}).y < rzutuj(r, 0.4, 0.2, 0, {}).y);
  assert.ok(rzutuj(r, 0.4, 0.2, -0.5, {}).y > rzutuj(r, 0.4, 0.2, 0, {}).y);
  assert.equal(rzutuj(r, 0.4, 0.2, 0.9, {}).x, rzutuj(r, 0.4, 0.2, 0, {}).x, 'nóżka pionowa na ekranie');
  for (const [X, Y] of [[0.3, 0.8], [-0.9, -0.1], [0.05, -0.95]]) {
    rzutuj(r, X, Y, 0, q);
    assert.ok(naDysk(r, q.x, q.y, d));
    assert.ok(Math.abs(d.X - X) < 1e-9 && Math.abs(d.Y - Y) < 1e-9);
  }
  assert.equal(naDysk(r, 10, r.yh - 1, d), false);
});

test('A: elipsa okręgu przechodzi przez rzuty punktów okręgu', () => {
  const r = rzut(), e = {}, q = {};
  for (const ro of [0.25, 0.5, 1]) {
    elipsa(r, ro, e);
    for (let a = 0; a < 6.28; a += 0.37) {
      rzutuj(r, Math.cos(a) * ro, Math.sin(a) * ro, 0, q);
      const v = ((q.x - r.cx) / e.a) ** 2 + ((q.y - e.y) / e.b) ** 2;
      assert.ok(Math.abs(v - 1) < 1e-9, `ro ${ro}, kąt ${a}: ${v}`);
    }
  }
});

sprawdzKontrakt('A', utworzRadarA);
