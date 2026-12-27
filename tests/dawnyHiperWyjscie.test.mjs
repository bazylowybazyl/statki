import test from 'node:test';
import assert from 'node:assert/strict';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { kuleFizyki } from '../src/gra/naped/kule.js';
import { NAPED } from '../src/okrety-szkielet/naped/automat.js';
import { HYPERCRUISE_TUNE } from '../src/data/driveModes.js';
import { DT, utworzSym } from './helpers/napedSym.mjs';

const uklad = zbudujDuzyUklad(20261213);
const Z = kuleFizyki(uklad, { X: 0, Y: 0 }).find(k => k.id === 'earth');

function nalot(h) {
  const S = utworzSym([Z], { x: Z.x + Z.R + h, y: Z.y, yaw: Math.PI });
  S.n.ustawSkale(uklad.skalaOrbit);
  S.n.przelaczHiper('dawny');
  for (let i = 0; i < 5 / DT && S.n.hc.state !== 'active'; i++) S.krok();
  assert.equal(S.n.hc.state, 'active');
  // Stan w chwili naciśnięcia O po skierowaniu dzioba na Ziemię.
  S.n.hc.speed = S.n.hc.vmax;
  S.st.vx = -S.n.hc.speed;
  S.n.przelaczHiper('dawny');
  S.krok();
  return S;
}

function doWyjscia(S) {
  assert.equal(S.n.hc.state, 'drop');
  for (let i = 0; i < 8 / DT && S.n.zajety(); i++) S.krok();
  assert.equal(S.n.hc.state, 'idle');
  assert.ok(S.st.x - Z.x >= Z.rOmin + NAPED.zapasKuli, `wysokość końcowa ${S.st.x - Z.x - Z.R} m`);
  assert.ok(S.log.minOdBryly > 0);
  assert.equal(S.st.vx, -HYPERCRUISE_TUNE.exitSpeed);
}

test('Dawny hipercruise przy pełnej prędkości, O 900 km nad Ziemią kończy lot przed atmosferą', () => {
  const S = nalot(900000);
  doWyjscia(S);
  assert.equal(S.n.hc.interrupted, true);
});

test('Dawny hipercruise sprawdza kulę także w trakcie ręcznego hamowania', () => {
  const S = nalot(2000000);
  assert.equal(S.n.hc.interrupted, false);
  doWyjscia(S);
  assert.equal(S.n.hc.interrupted, true);
});

test('Dawny hipercruise zachowuje zwykłe hamowanie, gdy wystarczy miejsca', () => {
  const S = nalot(5000000);
  doWyjscia(S);
  assert.equal(S.n.hc.interrupted, false);
});

test('Dawny hipercruise nie wymusza prędkości wyjścia, gdy nawet jeden krok naruszyłby zapas', () => {
  const S = nalot(Z.rOmin - Z.R + NAPED.zapasKuli + 1);
  assert.equal(S.n.hc.state, 'idle');
  assert.ok(S.st.x - Z.x > Z.rOmin + NAPED.zapasKuli);
  assert.equal(Math.abs(S.st.vx), 0);
});
