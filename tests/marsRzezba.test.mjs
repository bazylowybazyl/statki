// Mars z drobną rzeźbą z pomiaru (2,6 km na próbkę) i małymi kraterami poniżej rozdzielczości pomiaru.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { poleMarsa } from '../src/game/planeta21/mars.js';
import { mozeBycZielono, probka } from '../src/game/planeta21/pole.js';
import { PROFIL_MARSA } from '../src/game/planeta21/profilMarsa.js';
import { ZASIEG_KRATERU, profilKrateru, silaKraterow } from '../src/game/planeta21/kratery.js';
import { R_MARSA, lonSiatki } from '../src/game/planeta21/marsDane.js';
import { czyWoda } from '../src/okrety-szkielet/przyziemienie.js';
import { PLANETY_LOTU, miejsceLotu } from '../src/gra/planeta21/planetyLotu.js';
import { DLUGI } from './helpers/dlugie.mjs';

const plik = nazwa => {
  const b = gunzipSync(readFileSync(new URL(`../public/assets/planety/solar/mars/${nazwa}`, import.meta.url)));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

test('krater ma misę, wał i kończy się bez uskoku', () => {
  for (const wiek of [0, 0.5, 1]) {
    assert.ok(profilKrateru(0, wiek) < -0.03, 'dno poniżej równiny');
    const nachylenie = t => (profilKrateru(t + 1e-4, wiek) - profilKrateru(t - 1e-4, wiek)) / 2e-4;
    assert.ok(Math.abs(nachylenie(0.995) - nachylenie(1.005)) < 0.03, 'grzbiet wału bez załamania');
    let wal = 0, poprzedni = profilKrateru(0, wiek);
    for (let t = 0; t <= ZASIEG_KRATERU + 0.1; t += 0.005) {
      const h = profilKrateru(t, wiek);
      assert.ok(Math.abs(h - poprzedni) < 0.02, `uskok przy t = ${t.toFixed(3)}, wiek ${wiek}`);
      wal = Math.max(wal, h); poprzedni = h;
    }
    assert.ok(wal > 0.005, 'wał ponad równiną');
    assert.ok(Math.abs(profilKrateru(ZASIEG_KRATERU, wiek)) < 1e-9);
  }
});

test('kratery nie powstają w zieleni, na wydmach ani przy brzegu', () => {
  assert.equal(silaKraterow(1, 0.2, 0, 0.3, 1), 0);
  assert.equal(silaKraterow(1, 1, 1, 0.3, 1), 0);
  assert.equal(silaKraterow(1, 1, 0, 0.3, 0.05), 0);
  assert.ok(silaKraterow(1, 1, 0, 0.36, 1) > silaKraterow(1, 1, 0, 0, 1));
});

test('profil Marsa to same liczby, więc przechodzi do workera fizyki bez zmian', () => {
  assert.deepEqual(structuredClone(PROFIL_MARSA), PROFIL_MARSA);
  const sprawdz = (x, sciezka) => {
    if (typeof x === 'object' && x) for (const k in x) sprawdz(x[k], `${sciezka}.${k}`);
    else assert.ok(Number.isFinite(x), sciezka);
  };
  sprawdz(PROFIL_MARSA, 'profil');
});

test('drobna rzeźba zachowuje morza, jeziora i wulkany, a kratery nie robią uskoków', DLUGI, async () => {
  const p = await poleMarsa(plik('mars_lot.bin'), plik('mars_rzezba.bin')), rad = Math.PI / 180;
  const tu = (E, N) => probka(p, lonSiatki(E), N * rad, {});
  assert.ok(tu(-133.8, 18.65).h > 20000, 'Olympus Mons');
  assert.ok(czyWoda(tu(70, -42)), 'morze w Hellas');
  assert.ok(tu(-60, -7).h > 5000 && !czyWoda(tu(-60, -7)), 'sucha równina startu');
  const jezioro = tu(-80.24414, -0.08789);
  assert.ok(czyWoda(jezioro) && jezioro.h > 0 && jezioro.teren < jezioro.h, 'jezioro w kraterze nad poziomem morza');
  const start = PLANETY_LOTU.mars.miejsca.marsRzeka;
  const rzeka = probka(p, ...miejsceLotu({}, start.start), {});
  assert.ok(czyWoda(rzeka) && rzeka.rzeka < -0.01 && rzeka.jezioro > 0 && rzeka.spadek > 0.01, 'F2 nad szerokim bystrzem');
  assert.ok(start.wys - rzeka.h > 300, 'miejsce na okręt nad nurtem');
  const { marsWydmy, marsStoliwa, marsMierzeja } = PLANETY_LOTU.mars.miejsca;
  for (const m of [marsWydmy, marsStoliwa, marsMierzeja]) {
    const [lon, lat] = miejsceLotu({}, m.start);
    const g = probka(p, lon, lat);
    assert.ok(!czyWoda(g) && m.wys - g.h > 300, 'zapas wysokości na suchym starcie');
    if (m === marsWydmy) assert.ok(g.piasek > 0.9);
    if (m === marsStoliwa) assert.ok(g.stoliwo > 50);
    if (m === marsMierzeja) {
      for (const strona of [-1, 1]) {
        let woda = false;
        for (let d = 300; d <= 850; d += 25) {
          const dx = strona * Math.cos(m.kurs) * d, dy = strona * Math.sin(m.kurs) * d;
          if (czyWoda(probka(p, lon + dx / (p.R * Math.cos(lat)), lat - dy / p.R))) woda = true;
        }
        assert.ok(woda, 'woda po obu stronach mierzei');
      }
    }
  }

  // Równomiernie po kuli, z krokiem 1 m w bok.
  let lad = 0, krater = 0, skok = 0;
  const a = {}, b = {}, metr = 1 / R_MARSA;
  for (let i = 0; i < 24000; i++) {
    const lat = Math.asin(2 * ((i + 0.5) / 24000) - 1), lon = (i * 2.399963229728653) % (2 * Math.PI);
    if (Math.abs(lat) > 1.45) continue;
    probka(p, lon, lat, a); probka(p, lon + metr / Math.cos(lat), lat, b);
    assert.ok(Number.isFinite(a.h) && Number.isFinite(a.teren));
    if (a.teren > 0 && Math.abs(a.teren - b.teren) > skok) skok = Math.abs(a.teren - b.teren);
    // Woda może zalać misę na niskim brzegu, ale na dnie morza kraterów nie ma.
    if (a.teren <= 0 || a.brt < 0) { assert.ok(a.kratery < 1e-6, 'wał krateru pod wodą'); continue; }
    lad++; if (Math.abs(a.kratery) > 0.5) krater++;
  }
  assert.ok(krater / lad > 0.12 && krater / lad < 0.6, `kratery na ${(100 * krater / lad).toFixed(1)}% lądu`);
  assert.ok(skok < 6, `uskok ${skok.toFixed(2)} m na metrze`);

  // Suche miejsca pomijane przy sianiu roślin. W całym zasięgu płatu warunki wzrostu są tam zerowe.
  let suche = 0;
  for (let i = 0; i < 24000; i++) {
    const lat = Math.asin(1.3 * ((i + 0.5) / 24000) - 0.65), lon = (i * 2.399963229728653) % (2 * Math.PI);
    if (mozeBycZielono(p, lon, lat)) continue;
    suche++;
    const dx = 0.06 * ((i % 7) / 3 - 1), dy = 0.06 * ((i % 5) / 2 - 1);
    probka(p, lon + dx / p.w * 2 * Math.PI, lat + dy / p.h * Math.PI, a);
    assert.ok(Math.max(a[2], a.oaza * 0.65) <= 0.17 && a.kanion === 0 && a.tundra <= 0.15,
      `pominięta zieleń w ${(lon / rad - 180).toFixed(2)} E, ${(lat / rad).toFixed(2)} N`);
  }
  assert.ok(suche > 3600, `tylko ${suche} suchych miejsc z 24000`);
  assert.ok(mozeBycZielono({ ...p, profil: {} }, lonSiatki(-60), -7 * rad), 'bez progów kanionu liczymy wszędzie');
});
