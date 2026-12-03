// tests/trafficHullModels.test.mjs — ruch cywilny tylko w 3D (2026-12-03): każdy kadłub ruchu v2 rysuje model z Blendera.
// Kadłub ruchu bez modelu = porażka (decyzja użytkownika: „cały ruch cywilny na 3D — trzeba wyrzucić te 2D”).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { TRAFFIC_HULLS } from '../src/data/trafficHulls.js';
import { TRAFFIC_HULL_MODELS, trafficModelFit, trafficHullsWithStandIn } from '../src/data/trafficHullModels.js';
import { TRAFFIC_HULL_OUTLINES } from '../src/data/trafficHullOutlines.js';
import { npcHullFrame } from '../src/data/ships.js';
import { SHIP_GLB_MODELS } from '../src/3d/ships3d/ships/shipGlb.js';
import { allOutlines } from '../scripts/obrysy-kadlubow-ruchu.mjs';

const glb = (file, lod) => new URL(`../assets/ships3d/${file}${lod ? `_lod${lod}` : ''}.glb`, import.meta.url);

test('każdy kadłub ruchu ma model 3D: wpis tabeli, pliki trzech poziomów, wpis rejestru modeli', () => {
  for (const id of Object.keys(TRAFFIC_HULLS)) {
    const m = TRAFFIC_HULL_MODELS[id];
    assert.ok(m, `${id}: kadłub ruchu bez modelu 3D (src/data/trafficHullModels.js)`);
    for (let lod = 0; lod < 3; lod++) assert.ok(existsSync(glb(m.file, lod)), `${id}: brak pliku assets/ships3d/${m.file}${lod ? `_lod${lod}` : ''}.glb`);
    // rejestr modeli gry: kadłub ruchu pod własnym id albo okręt pod ramą NPC (piraci → kadłub TN tej klasy)
    const key = SHIP_GLB_MODELS[id] ? id : npcHullFrame(id);
    assert.ok(SHIP_GLB_MODELS[key], `${id}: brak wpisu ${key} w SHIP_GLB_MODELS (shipGlb.js)`);
    assert.equal(SHIP_GLB_MODELS[key].file, m.file, `${id}: plik rejestru = plik tabeli`);
  }
  for (const id of Object.keys(TRAFFIC_HULL_MODELS)) assert.ok(TRAFFIC_HULLS[id], `${id}: wpis tabeli modeli bez kadłuba ruchu`);
});

test('obrysy sprite\'ów aktualne (node scripts/obrysy-kadlubow-ruchu.mjs --zapisz)', () => {
  const now = allOutlines();
  assert.deepEqual(Object.keys(TRAFFIC_HULL_OUTLINES).sort(), Object.keys(TRAFFIC_HULLS).sort());
  for (const [id, o] of Object.entries(now)) assert.deepEqual([...TRAFFIC_HULL_OUTLINES[id]], o, `${id}: obrys nieaktualny`);
});

test('ułożenie na obrysie: skala jednakowa, model w obrysie i styka się z nim w jednym wymiarze, środek w środku', () => {
  const bounds = { min: [-317, -52, -40], max: [317, 52, 60] };
  for (const outline of [[298.63, 88.46, 1.23, -2.29], [121, 42, -2.7, -2], [49, 36, 0.4, -2.6]]) {
    const f = trafficModelFit(bounds, outline);
    const L = 634 * f.s, B = 104 * f.s;
    assert.ok(L <= outline[0] + 1e-6 && B <= outline[1] + 1e-6, 'model w obrysie');
    assert.ok(Math.abs(L - outline[0]) < 1e-6 || Math.abs(B - outline[1]) < 1e-6, 'styka się w jednym wymiarze');
    assert.ok(Math.abs(f.dx - outline[2]) < 1e-9, 'środek x');
    assert.ok(Math.abs(f.dy + outline[3]) < 1e-9, 'środek y (oś Y modelu = −y sprite\'a)');
  }
});

test('modele zastępcze: lista do zamówienia w Blenderze', () => {
  const list = trafficHullsWithStandIn();
  assert.ok(list.length > 0);
  for (const id of list) assert.equal(TRAFFIC_HULL_MODELS[id].fit, true, `${id}: model zastępczy kładzie się na obrysie`);
});
