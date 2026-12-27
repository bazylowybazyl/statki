import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { poleZiemi } from '../src/game/planeta21/ziemia.js';
import { lonSiatki, OPAD_MORZA } from '../src/game/planeta21/ziemiaDane.js';
import { R_ZIEMI, RAMA_GRYZU, probkaZiemi } from '../src/game/planeta21/ziemiaGryz.js';
import { probka } from '../src/game/planeta21/pole.js';
import { teren } from '../src/game/planeta21/teren.js';
import { geografia, osieGlobu } from '../src/game/planeta21/uklad.js';
import { czyWoda } from '../src/okrety-szkielet/przyziemienie.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { PLANETY_LOTU, ukladZLotem } from '../src/gra/planeta21/planetyLotu.js';
import { miejsceStartu } from '../src/gra/mapaUkladu.js';
import { ustawKamerePlanety } from '../src/gra/planeta21/modul.js';
import { krokKamery, utworzKamere } from '../src/gra/kamera.js';
import { daneModelu } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';

const D = Math.PI / 180, GRYZ = 0.16;
let zapas;
function pole() {
  if (zapas) return zapas;
  const dane = gunzipSync(readFileSync(new URL('../public/assets/planety/solar/earth/earth_lot.bin', import.meta.url)));
  return zapas = poleZiemi(dane.buffer.slice(dane.byteOffset, dane.byteOffset + dane.length), { gryz: GRYZ });
}
const punkt = (lon, lat) => teren(pole(), lonSiatki(lon), lat * D);

test('Ziemia z pliku gry ma prawdziwe wysokości, resztkę mórz i suche dno oceanu', DLUGI, () => {
  const p = pole();
  assert.equal(p.R, R_ZIEMI);
  // Pomiar ma piksel 19,5 km, więc szczyt dokłada rzeźba silnika. Dawny Everest to dziś 13,6 km nad lustrem.
  let everest = 0;
  for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) everest = Math.max(everest, punkt(86.92 + i * 0.02, 27.99 + j * 0.02).h);
  assert.ok(everest > 11800 && everest < 14500, 'Everest ' + everest);
  for (const [nazwa, lon, lat] of [['Nowy Jork', -74, 40.7], ['Warszawa', 21, 52.2], ['Tokio', 139.7, 35.7]]) {
    const h = punkt(lon, lat).h - OPAD_MORZA;
    assert.ok(Math.abs(h) < 700, nazwa + ' ' + h);
  }
  assert.ok(czyWoda(punkt(142.2, 11.35)), 'Rów Mariański');
  const atlantyk = punkt(-31.6, 37.6);
  assert.ok(!czyWoda(atlantyk) && atlantyk.h > 0 && atlantyk.h < OPAD_MORZA, 'Atlantyk ' + atlantyk.h);
  assert.ok(punkt(-11.9, 38.1).sol > 0.45);
});

test('Na wypompowanej Ziemi nie płynie żadna rzeka i nie ma zielonych oaz', DLUGI, () => {
  for (const [nazwa, lon, lat] of [['Nil', 31.2, 30.05], ['Amazonka', -60, -3], ['Ganges', 88, 24.5]]) {
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
      const s = punkt(lon + i * 0.02, lat + j * 0.02);
      assert.ok(!czyWoda(s) && !s.oaza, `${nazwa} ${s.oaza}`);
    }
  }
});

test('Pole Ziemi przechodzi do fizyki, a poza gryzem jest zwykłym polem planety', DLUGI, () => {
  const p = structuredClone(pole());
  assert.equal(p.gryz, GRYZ);
  const a = {}, b = {};
  for (const [lon, lat] of [[86.92, 27.99], [-74, 40.7], [120, -30]]) {
    teren(p, lonSiatki(lon), lat * D, a); probka(p, lonSiatki(lon), lat * D, b);
    assert.equal(a.h, b.h);
    assert.ok(!a.gryz && a.odBrzegu > 0);
  }
  const srodek = teren(p, lonSiatki(15), 10 * D, a);
  assert.ok(srodek.gryz === 1 && !czyWoda(srodek));
  assert.ok(srodek.h < -0.85 * GRYZ * R_ZIEMI && srodek.h > -1.15 * GRYZ * R_ZIEMI, String(srodek.h));
});

test('Atlas wlatuje przez otwór gryzu w próżnię i zatrzymuje się dopiero na dnie', DLUGI, async () => {
  const p = pole(), atlas = await daneModelu('atlas');
  const sc = new ScenaSzkieletu({ atlas }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  const strefa = sc.planeta21 = strefaPlanety({ x: 0, y: 0, R: p.R, id: 'earth' }, p), a = strefa.stan, m = new Float64Array(9);
  osieGlobu(lonSiatki(15), 10 * D, m);
  const ustaw = h => { const q = m.slice(6).map(v => v * (p.R + h)); sc.gracz.ustawPoze(...q, 0, 0, 0, 0, orientacjaStartu(strefa, ...q, 0)); sc.krok(); };
  ustaw(3000);
  assert.ok(a.otwor && !a.wGryzie && a.rho > 0.5 && a.nad > 900000);
  sc.wejscie.dol = sc.wejscie.dopalacz = true;
  for (let i = 0; i < 3000 && a.h > -3000; i++) sc.krok();
  assert.ok(a.h <= -3000 && !a.naGruncie && !a.rozbity, `h ${a.h} ${a.powod}`);
  assert.ok(a.wGryzie && a.rho === 0 && a.q === 0);
  const dno = probkaZiemi(p, a.lon, a.lat, {}).h;
  ustaw(dno + 2500);
  assert.ok(Math.abs(a.nad - 2500) < 5, String(a.nad));
  for (let i = 0; i < 6000 && !a.naGruncie && !a.rozbity; i++) sc.krok();
  assert.ok(a.naGruncie || a.rozbity, 'dno nie zatrzymało okrętu');
  assert.ok(!a.woda && a.h > dno - 400 && a.h < dno + 900, `h ${a.h}, dno ${dno}`);
});

test('Kamera schodzi za Atlasem do gryzu, a nad zwykłym gruntem trzyma się poziomu zera', () => {
  const u = { X: 256, Y: 0 }, k = { x: 8300000, y: 4200000, R: R_ZIEMI }, m = new Float64Array(9);
  for (const [otwor, cel] of [[true, R_ZIEMI - 9000], [false, R_ZIEMI]]) {
    const pos = [k.x - u.X, -k.y, R_ZIEMI - 9000];
    const cam = krokKamery(utworzKamere(), { dt: 0, u, poza: pos, v: [0, 0] });
    ustawKamerePlanety(cam, k, [], m, [0, 0, 0], pos, u, otwor);
    assert.ok(Math.abs(cam.cel[2] - cel) < 0.01, `${otwor} ${cam.cel[2] - cel}`);
  }
});

test('Rama gryzu i mapa mają ten sam układ geograficzny', () => {
  const m = new Float64Array(9), g = {};
  osieGlobu(lonSiatki(15), 10 * D, m);
  geografia(m[6] * R_ZIEMI, m[7] * R_ZIEMI, m[8] * R_ZIEMI, g);
  const r = Math.cos(g.lat), v = [-Math.cos(g.lon) * r, Math.sin(g.lat), Math.sin(g.lon) * r];
  assert.ok(v.every((x, i) => Math.abs(x - RAMA_GRYZU.C[i]) < 1e-9), JSON.stringify([v, RAMA_GRYZU.C]));
});

test('Ziemia z F2: jeden wiersz tabeli, żadne ciało w strefie lotu, start gry nad gruntem', () => {
  const w = PLANETY_LOTU.earth, wartosci = Object.values(PLANETY_LOTU).flatMap(x => x.opcje.map(o => o.wartosc));
  assert.equal(new Set(wartosci).size, wartosci.length);
  assert.deepEqual(w.opcje.map(o => o.wartosc), Object.keys(w.tryby));
  for (const seed of [undefined, 0, 2, 21]) {
    const u = ukladZLotem(seed, 1, 'ziemiaSol'), k = u.ladowanie;
    assert.deepEqual([k.id, k.R, k.gryz, k.mapy, k.tryb], ['earth', R_ZIEMI, GRYZ, 'earthReguly', 'sol']);
    for (const c of u.planets) if (c.id !== 'earth') assert.ok(Math.hypot(c.x - k.x, c.y - k.y) > k.R + 400000, c.id);
    const s = miejsceStartu(u, 2400), h = Math.hypot(s.x - k.x, s.y - k.y) - k.R;
    assert.ok(h > 310000 && h < 500000, 'start ' + h);
  }
  // Zwykły start gry stoi dalej przy ringu małej Ziemi.
  assert.equal(ukladZLotem(undefined, 10, 'wyl'), null);
});

test('Start nad krawędzią gryzu: pod Atlasem jest grunt, 250 km ku środkowi jest już dziura', DLUGI, () => {
  const [lon, lat] = PLANETY_LOTU.earth.start;
  assert.ok(!punkt(lon, lat).gryz);
  assert.ok(punkt(lon - 1.6, lat + 1.6).gryz);
});
