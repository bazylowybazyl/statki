// Ląd ringu w pętli fizyki bez śmieci na stercie. Osobny plik, bo fizyka idzie w workerze bez three: sam import three zmienia w procesie kształt zwykłych
// obiektów `{ x, y, z }` (opisy funkcji `{ x: 'float' }`) i każdy zapis ułamka byłby tu nową liczbą, której w workerze nie ma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';
import { LICO } from '../src/game/ringSzeroki/wymiary.js';
import './helpers/ladRingu.mjs';
import { gruntLadu } from '../src/okrety-szkielet/ring/gruntLadu.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const o = zbudujDuzyUklad(21).planets.find(p => p.id === 'earth').ringTN.plan.orbita;

test('szum terenu i zwykły kontakt ze stokiem nie alokują w pętli', async () => {
  const L = utworzLad(o), q = {}, grunt = gruntLadu({ x: 0, y: 0, ladRingu: o.ladRingu });
  const luk = 2838, kat = o.kat - luk/o.r, c = Math.cos(kat), s = Math.sin(kat), R = [c,-s,0,s,c,0,0,0,1];      // między podporami toru
  const rho = o.r + LICO - L.probka(L.przekroj(luk), 75000, q).h;
  const pos = { x: rho*c, y: rho*s, z: -75000.25 }, vel = { x: c, y: s, z: .25 };
  const obrys = { x0:-10, x1:10, y0:-10, y1:10, z0:-10, z1:10 };
  const ok = { model: { bodies: [{ radius: 18, pos, vel }], D: { _refreshRot: () => R } }, d: { obrys } };
  const probka = i => L.probka(L.przekroj(i*91.7), i*5.25, q);
  function kontakt(i) {
    pos.x = rho*c; pos.y = rho*s; pos.z = -75000 + (i % 5)*.25;
    vel.x = c; vel.y = s; vel.z = .25;
    return grunt.kontakt(ok);
  }
  assert.ok(kontakt(0));
  for (const [krok, n] of [[probka, 20000], [kontakt, 2000]]) {
    const warm = () => { for (let i = 0; i < n; i++) krok(i); };
    const b = await untilSteady(() => allocatedBytes(krok, n), x => x / n < 4, { warm });
    assert.ok(b / n < 4, `${krok.name}: ${b / n} B na odczyt`);
  }
});
