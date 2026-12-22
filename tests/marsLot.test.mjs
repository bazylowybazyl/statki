import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { poleMarsa } from '../src/game/planeta21/mars.js';
import { probka } from '../src/game/planeta21/pole.js';
import { ORBITA, LOT_LOKALNY, osieGlobu } from '../src/game/planeta21/uklad.js';
import { R_MARSA, lonSiatki } from '../src/game/planeta21/marsDane.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { kuleSwiata, wlotWCialo } from '../src/gra/cialaNiebieskie.js';
import { celePodrozy, kuleFizyki, odlegloscCelu } from '../src/gra/naped/kule.js';
import { ukladZLotem } from '../src/gra/planeta21/planetyLotu.js';
import { punktPrzyCiele } from '../src/okrety-szkielet/naped/trasa.js';
import { czyWoda } from '../src/okrety-szkielet/przyziemienie.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { daneModelu } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';

test('Mars w Sol ma jeden cel, spójny promień i dolot ponad atmosferę', () => {
  assert.equal(ukladZLotem(undefined, 10, 'sol'), null);
  const u = ukladZLotem(undefined, 10, 'marsSol');
  const osie = {X:0, Y:0};
  const stary = kuleFizyki(zbudujUklad(undefined,{orbity:10}), osie).find(c => c.id === 'mars');
  assert.ok(stary.ring > stary.R && stary.R < R_MARSA);
  assert.equal(u.skalaOrbit, 10);
  for (const seed of [0,2,21,20261213]) {
    const ciasny = ukladZLotem(seed, 1, 'mars');
    const ziemia = ciasny.planets.find(c => c.id === 'earth');
    const m = ciasny.ladowanie;
    assert.equal(ciasny.skalaOrbit <= 12, true);
    assert.ok(Math.hypot(m.x-ziemia.x,m.y-ziemia.y) > m.R+400000);
  }
  assert.equal(celePodrozy(u).filter(c => c.id === 'mars').length, 1);
  assert.equal(u.planeta21, undefined);
  const kule = kuleFizyki(u, osie), mars = kule.find(c => c.id === 'mars');
  const meta = punktPrzyCiele(mars, kule.find(c => c.id === 'earth'));
  const h = odlegloscCelu(mars, kule, null, meta.x, meta.y);
  assert.ok(h > ORBITA && h < LOT_LOKALNY, String(h));
  assert.equal(mars.R, R_MARSA);
  assert.equal(mars.ring, 0);
  assert.ok(wlotWCialo(kuleSwiata(u), mars.x, -mars.y, mars.R+1000).ladowanie);
});

function teren() {
  const plik = new URL('../public/assets/planety/solar/mars/mars_lot.bin', import.meta.url);
  const dane = gunzipSync(readFileSync(plik));
  return poleMarsa(dane.buffer.slice(dane.byteOffset, dane.byteOffset+dane.length));
}

test('Mars z pliku gry ma morze Hellas, Olympus Mons i wodę nad poziomem oceanu w kraterach', DLUGI, () => {
  const p = teren();
  const punkt = (x,y) => probka(p, lonSiatki(x), y*Math.PI/180);
  assert.equal(p.R, R_MARSA);
  assert.ok(czyWoda(punkt(70.5,-42.4)));
  assert.ok(punkt(-133.8,18.65).h > 20000);
  for (const [x,y] of [[-156.35742,-13.79883], [-80.24414,-0.08789], [45.08789,39.11133], [66.88477,-21.88477]]) {
    const g = punkt(x,y);
    assert.ok(g.h > 0 && g.teren < g.h && g.jezioro < 0 && czyWoda(g), x + ' ' + y);
  }
  assert.equal(punkt(-80.24414,-0.08789).h, punkt(-80.24414,-0.08).h);
});

test('Atlas na Marsie schodzi z orbity, ląduje na płaskowyżu, woduje w kraterze i wraca nad atmosferę', DLUGI, async () => {
  const p = teren(), atlas = await daneModelu('atlas');
  for (const [lon,lat,woda] of [[-60,-7,false], [-80.24414,-0.08789,true]]) {
    const sc = new ScenaSzkieletu({atlas}, {gracz:'atlas', kukly:[], szkielet:'rzadki',
      masy:'gra', zgniot:'wgryzanie', trybKukiel:'dzialajace'});
    const strefa = sc.planeta21 = strefaPlanety({x:0, y:0, R:p.R, id:'mars'}, p);
    const m = new Float64Array(9), a = strefa.stan;
    osieGlobu(lonSiatki(lon), lat*Math.PI/180, m);
    const xyz = m.slice(6).map(v => v*(p.R+ORBITA+6000));
    sc.gracz.ustawPoze(...xyz, Math.PI/2, 0,0,0, orientacjaStartu(strefa,...xyz,Math.PI/2));
    sc.krok();
    sc.wejscie.dol = sc.wejscie.dopalacz = true;
    for (let i=0; i<6000 && !a.naGruncie && !a.rozbity; i++) sc.krok();
    assert.ok(a.naGruncie && !a.rozbity, a.powod);
    assert.equal(a.woda, woda);
    for (let i=0; i<120; i++) sc.krok();
    assert.ok(a.naGruncie && (!woda || a.zanurzenie > 0));
    sc.wejscie.dol = false;
    sc.wejscie.gora = true;
    for (let i=0; i<5000 && a.h<ORBITA; i++) sc.krok();
    assert.ok(!a.naGruncie && !a.rozbity && a.h>=ORBITA);
  }
});
