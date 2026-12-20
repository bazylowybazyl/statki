import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';
import { utworzSladChmur, DZ } from '../dema/ladowanie-cytadeli/sladChmur.js';

const R = 5675000, grunt = 68;
const dysze = { oslona: { r: 104.5 }, hamulce: [{ r: 32, d: [0, 0, -1] }] };
const na = z => 4 * (z / DZ);

function przelot(orbitalny = false, naped = dysze, wysokosc = grunt) {
  const lot = utworzLot({ R, grunt: wysokosc, orbitalny });
  const slad = utworzSladChmur(naped);
  slad.przygotuj(lot, wysokosc);
  const ustaw = (t, x = 0, y = 0) => slad.aktualizuj(t, lot.stan(t).czasFizyki, x, y);
  return { lot, ustaw, pole: slad.pole };
}

test('powietrze rusza przy przejściu kadłuba, a wyrwa rozszerza się po jego odejściu', () => {
  const { lot, ustaw, pole } = przelot();
  assert.equal(ustaw(20), false);
  assert.equal(ustaw(30.75), true);
  assert.equal(pole[na(3000) + 2], 0);
  const r = pole[na(4000) + 2];
  assert.ok(r > 140 && r < 330);
  const klatka = pole.slice();
  ustaw(lot.czas);
  assert.ok(pole[na(4000) + 2] > r + 150);
  assert.ok(pole[na(3000) + 2] > 350);
  ustaw(30.75);
  assert.deepEqual(pole, klatka);
  ustaw(20);
  assert.ok(pole.every(x => x === 0));
});

test('ślad na łuku podąża za trasą, a po lądowaniu przemieszcza się z wiatrem i zanika', () => {
  const { lot, ustaw, pole } = przelot(true);
  const t = lot.czas;
  ustaw(t);
  assert.ok(pole[na(11000)] < -1800);
  assert.ok(Math.abs(pole[na(4000)]) < 1);
  ustaw(t, 12, -6);
  const i = na(4000), x = pole[i], y = pole[i + 1], r = pole[i + 2];
  ustaw(t + 10, 12, -6);
  assert.ok(Math.abs(pole[i] - x - 120) < 0.001);
  assert.ok(Math.abs(pole[i + 1] - y + 60) < 0.001);
  ustaw(t + 120);
  assert.ok(pole[i + 2] < r / 3);
  assert.equal(ustaw(t + 180), false);
  assert.ok(pole.every(x => x === 0));
});

test('dysze hamujące dokładają pęd tylko tam, gdzie pracują, także na płaskowyżu', () => {
  const a = przelot(false, dysze, 2400);
  const b = przelot(false, { ...dysze, hamulce: [] }, 2400);
  a.ustaw(a.lot.czas);
  b.ustaw(b.lot.czas);
  assert.ok(a.pole.every(Number.isFinite));
  assert.equal(a.pole[na(2350) + 2], 0);
  assert.ok(a.pole[na(3500) + 2] > b.pole[na(3500) + 2]);
  assert.equal(a.pole[na(8000) + 2], b.pole[na(8000) + 2]);
});

test('przy stałej gęstości przyrost sześcianu promienia jest proporcjonalny do impulsu', () => {
  const slad = utworzSladChmur(dysze);
  const promien = oporN => {
    // Pionowy przelot z prędkością 200 m/s. Przejście przez 4 km w 45. sekundzie.
    slad.przygotuj({
      przyziemienie: 65,
      stan(t, s) {
        Object.assign(s, { h: 13000 - t * 200, vh: -200, d: 0, czasFizyki: t,
          rho: 1, oporN, hamowanieN: 0, klapy: 0 });
        return s;
      }
    }, 0);
    slad.aktualizuj(46, 46, 0, 0);
    return slad.pole[na(4000) + 2];
  };
  const r = promien(0);
  assert.equal(r, dysze.oslona.r);
  const przyrost = promien(1e8) ** 3 - r ** 3;
  assert.ok(przyrost > 0);
  assert.ok(Math.abs((promien(2e8) ** 3 - r ** 3) / przyrost - 2) < 1e-5);
});
