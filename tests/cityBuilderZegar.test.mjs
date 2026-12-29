// City builder — ZEGAR MIASTA (src/game/cityBuilder/zegarMiasta.js): jedna godzina dla nieba, prądu, rozrywki i ruchu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GODZINA_BEZ_ZAPISU, krokZegara, napisGodziny, utworzZegar, wczytajZegar, zapiszZegar } from '../src/game/cityBuilder/zegarMiasta.js';
import { GODZINA_STARTU, poraGodziny } from '../src/game/cityBuilder/dobaMiasta.js';
import { AGENCI } from '../src/game/cityBuilder/agenciLiczby.js';
import { GODZIN_NA_S } from '../src/game/cityBuilder/gospodarkaEnergia.js';
import { DOBA_S } from '../src/game/cityBuilder/rozrywkaDoba.js';

const blisko = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test('doba trwa 30 minut gry, dzień zmienia się o północy, a godzina zawsze leży w 0…24', () => {
  const Z = utworzZegar();
  assert.ok(Z.dzien === 1 && blisko(Z.godzina, GODZINA_STARTU), 'nowe miasto: światło jak przy lądowaniu');
  assert.equal(AGENCI.doba, 1800);
  let zmian = 0, d = Z.dzien;
  for (let i = 0; i < 1800 * 60; i++) { const h = krokZegara(Z, 1 / 60); assert.ok(h >= 0 && h < 24); if (Z.dzien !== d) { zmian++; d = Z.dzien; assert.ok(h < 0.01, `nowy dzień o ${h}`); } }
  assert.equal(zmian, 1); assert.equal(Z.dzien, 2); assert.ok(blisko(Z.godzina, GODZINA_STARTU));
});

test('długość klatki i prędkość czasu niczego nie zmieniają, pauza stoi', () => {
  const a = utworzZegar({ godzina: 5 }), b = utworzZegar({ godzina: 5 }), c = utworzZegar({ godzina: 5 });
  for (let i = 0; i < 6000; i++) krokZegara(a, 1 / 60);
  for (let i = 0; i < 100; i++) krokZegara(b, 1);
  for (let i = 0; i < 2000; i++) krokZegara(c, (1 / 60) * 3);
  assert.ok(blisko(a.godzina, b.godzina) && blisko(a.godzina, c.godzina)); assert.ok(blisko(a.godzina, 5 + 100 * GODZIN_NA_S));
  const h = a.godzina; for (const dt of [0, -1, NaN, undefined]) assert.equal(krokZegara(a, dt), h);
});

test('zapis i wczytanie: ta sama chwila, a dawny zapis bez zegara zaczyna rano pierwszego dnia', () => {
  const Z = utworzZegar({ dzien: 3, godzina: 23.99 }); krokZegara(Z, 700);
  const W = wczytajZegar(JSON.parse(JSON.stringify(zapiszZegar(Z))));
  assert.equal(W.dzien, 4); assert.ok(blisko(W.godzina, Z.godzina, 1e-3));
  for (const zly of [undefined, null, {}, { godzina: 'x' }]) { const N = wczytajZegar(zly); assert.ok(N.dzien === 1 && blisko(N.godzina, GODZINA_BEZ_ZAPISU)); }
  assert.equal(poraGodziny(GODZINA_BEZ_ZAPISU), 'dzien');
});

test('wszyscy mają tę samą dobę, a napis zegara zmienia się co 10 minut', () => {
  assert.equal(DOBA_S, AGENCI.doba); assert.ok(blisko(GODZIN_NA_S * AGENCI.doba, 24));
  assert.deepEqual([7, 7.17, 23.99, 0, 24, 13.5].map((h) => napisGodziny(h)), ['7:00', '7:10', '23:50', '0:00', '0:00', '13:30']);
  assert.equal(napisGodziny(17.7, 1), '17:42');
});
