// tests/trafficHullModels.test.mjs — ruch cywilny tylko w 3D (2026-12-03): każdy kadłub ruchu v2 rysuje model z Blendera.
// Kadłub ruchu bez modelu = porażka (decyzja użytkownika: „cały ruch cywilny na 3D — trzeba wyrzucić te 2D”).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { TRAFFIC_HULLS } from '../src/data/trafficHulls.js';
import { TRAFFIC_HULL_MODELS, trafficHullsWithStandIn } from '../src/data/trafficHullModels.js';
import { npcHullFrame } from '../src/data/ships.js';
import { SHIP_GLB_MODELS } from '../src/3d/ships3d/ships/shipGlb.js';
import { TRAFFIC_HULL_LAYOUTS } from '../src/data/trafficHullLayouts.js';
import { readPng } from '../scripts/webgpu/png.mjs';
import { fileURLToPath } from 'node:url';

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

test('maska fizyki = rzut modelu: sprite z assets/ships/ruch, płótno i dysze MAIN z ułożenia (scripts/kadluby-ruchu-3d.mjs)', () => {
  for (const [id, L] of Object.entries(TRAFFIC_HULL_LAYOUTS)) {
    assert.equal(TRAFFIC_HULLS[id].sprite, L.sprite, `${id}: sprite kadłuba = rzut modelu`);
    assert.ok(existsSync(new URL(L.sprite)), `${id}: brak pliku sprite'a ${L.sprite}`);
    const img = readPng(fileURLToPath(L.sprite));
    assert.deepEqual([img.width, img.height], [...TRAFFIC_HULLS[id].png], `${id}: płótno jak dawny sprite (ten sam rozmiar w grze)`);
    if (L.main.length) assert.deepEqual(TRAFFIC_HULLS[id].main, L.main, `${id}: dysze MAIN z modelu`);
    assert.ok(Array.isArray(L.uklad) && L.uklad[0] > 0, `${id}: ułożenie modelu`);
  }
  // każdy kadłub z modelem kładzionym na kadłub ma ułożenie
  for (const [id, m] of Object.entries(TRAFFIC_HULL_MODELS)) if (m.fit) assert.ok(TRAFFIC_HULL_LAYOUTS[id], `${id}: brak ułożenia`);
});

test('modele zastępcze: lista do zamówienia w Blenderze', () => {
  const list = trafficHullsWithStandIn();
  assert.ok(list.length > 0);
  for (const id of list) assert.equal(TRAFFIC_HULL_MODELS[id].fit, true, `${id}: model zastępczy kładzie się na obrysie`);
});
