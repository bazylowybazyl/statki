import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANETY_LOTU, ustawWyglad, ustawZrodlo } from '../src/gra/planeta21/planetyLotu.js';
import { PLANET_MAPS } from '../src/3d/planetMaps.js';
import { PLIKI } from '../src/3d/regolitLot/daneRegolitu.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import * as T from '../scripts/planety/reguly/tslCpu.mjs';
import { daneRegolituCpu } from '../scripts/planety/reguly/daneRegolitu.mjs';
import { kierunekMiejsca } from '../src/3d/planetaReguly/siecObiektow.js';
import { regulyMarsa } from '../src/3d/marsLot/regulyMarsa.js';
import { MIASTA } from '../src/data/marsOsady.js';

const reguly = regulyMarsa(T, await daneRegolituCpu('mars'));
function probki(miejsca, piksel) {
  const kierunki = miejsca.map(([lon, lat]) => kierunekMiejsca(lon, lat));
  T.paczka(kierunki.length);
  const dir = new T.V([0, 1, 2].map(j => Float32Array.from(kierunki, v => v[j])));
  const g = reguly.grunt(dir, T.float(piksel)), noc = reguly.noc(g);
  return miejsca.map((_, i) => [g.h, g.barwa, g.woda, noc, g.nachylenie].flatMap(v => v.c.map(c => typeof c === 'number' ? c : c[i])));
}

test('Mars • F2 wybiera generator niezależnie od nieba, a dawne mapy działają tylko na żądanie', () => {
  const mars = PLANETY_LOTU.mars;
  assert.equal(mars.zrodlo.id, 'marsObraz');
  assert.equal(mars.zrodlo.domyslna, 'generator');
  assert.deepEqual(mars.zrodlo.opcje.map(o => o.wartosc), ['generator', 'mapa']);
  assert.deepEqual(PLIKI.mars, { lot: 'mars/mars_lot.bin', rzezba: 'mars/mars_rzezba.bin' });
  for (const niebo of ['blekitne', 'pylowe']) {
    const k = zbudujDuzyUklad(20261227, 'mars').ladowanie;
    ustawWyglad(k, niebo);
    ustawZrodlo(k, 'mapa');
    const dawne = PLANET_MAPS[k.mapy];
    assert.match(dawne.day, /mars_hf_color/);
    ustawZrodlo(k, mars.zrodlo.domyslna);
    const nowe = PLANET_MAPS[k.mapy];
    assert.equal(nowe.reguly, 'mars');
    for (const pole of ['day', 'night', 'spec', 'normal', 'clouds']) assert.equal(nowe[pole], undefined);
    for (const pole of ['cloudOpacity', 'specular', 'haze']) assert.deepEqual(nowe[pole], dawne[pole]);
    assert.equal(k.wyglad, niebo);
  }
});

test('Mars • jezioro powyżej 2,9 km, Hellas i ocean mają wodę z poziomą normalną, Olympus i płaskowyż suchą skałę', () => {
  const miejsca = [[-80.24414, -0.08789], [70.5, -42.4], [0, 70], [-133.8, 18.65], [-60, -7], [-40, -84]];
  for (const piksel of [4, 100, 400, 800]) {
    const wyniki = probki(miejsca, piksel);
    assert.ok(wyniki[0][0] > 2900 && wyniki[3][0] > 23000);
    for (const [i, wynik] of wyniki.entries()) {
      const [, r, g, b, woda, ...reszta] = wynik;
      assert.ok(wynik.every(Number.isFinite));
      if (i < 3) {
        assert.equal(woda, 1);
        assert.ok(b > g && g > r && reszta.every(a => a === 0));
      } else {
        assert.equal(woda, 0);
        if (i === 5) assert.ok(b > 0.4);
        else assert.ok(r > g && g > b);
      }
    }
  }
});

test('Mars • położenie świateł 46 osad i barwa lądu pozostają stałe od 600 km po grunt', () => {
  assert.equal(MIASTA.length, 46);
  const miejsca = [...MIASTA, [-60, -7], [-40, 27], [-71.5, -9.6], [180, -10], [-180, -10]];
  const wzor = probki(miejsca, 4);
  for (const piksel of [20, 85, 165, 270, 400]) {
    const wyniki = probki(miejsca, piksel);
    for (const [i, wynik] of wyniki.entries()) {
      assert.ok(wynik.every(Number.isFinite));
      if (i < MIASTA.length) assert.ok(wynik[5] > 0.05, 'zgasła osada ' + i);
      for (let j = 1; j <= 7; j++) assert.ok(Math.abs(wynik[j] - wzor[i][j]) < 0.03, [i, j, piksel, wynik[j], wzor[i][j]].join(' '));
    }
    for (let k = 1; k < 8; k++) assert.ok(Math.abs(wyniki.at(-1)[k] - wyniki.at(-2)[k]) < 0.001);
  }
});
