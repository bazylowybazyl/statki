// Układy proceduralne w rejestrze (src/data/starSystems.js — sektor mapy gwiezdnej, ziarno SECTOR_SEED): wybór układu
// z adresu i z zapisu, wpisy bez domu i treści ręcznej, Słońce ręczne, start gracza w rogu świata (systemEntry.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOL_SYSTEM, STAR_SYSTEMS, SECTOR_SEED, starSector, allStarSystems, getStarSystem, resolveStarSystemId, systemHome
} from '../src/data/starSystems.js';
import { generateSector, sectorRegistryEntries, JUMP_CORNERS } from '../src/game/sector/index.js';
import { entryCornerToward, systemEntrySpawn } from '../src/game/systemEntry.js';

test('rejestr = sektor ziarna SECTOR_SEED z ręcznym Słońcem; sektor liczony raz', () => {
  assert.equal(starSector(), starSector(), 'sektor liczony raz');
  assert.equal(starSector().seed, SECTOR_SEED);
  const all = allStarSystems();
  assert.equal(all, allStarSystems());
  assert.equal(all.sol, SOL_SYSTEM, 'Słońce = wpis ręczny');
  assert.equal(STAR_SYSTEMS.sol, SOL_SYSTEM);
  const ref = sectorRegistryEntries(generateSector({ seed: SECTOR_SEED }), { handmade: { sol: SOL_SYSTEM } });
  assert.deepEqual(Object.keys(all), Object.keys(ref));
  assert.ok(Object.keys(all).length > 100);
});

test('getStarSystem: układ proceduralny bez domu i treści ręcznej, planety z rodzajem i ziarnem generatora', () => {
  const sys = getStarSystem('alfa-centauri');
  assert.ok(sys);
  assert.equal(getStarSystem(' Alfa-Centauri '), sys);
  assert.equal(sys.handmade, false);
  assert.equal(systemHome(sys), null);
  assert.ok(sys.planets.length > 0);
  for (const p of sys.planets) {
    assert.match(p.id, /^p\d+$/);
    assert.equal(typeof p.type, 'string');
    assert.equal(p.seed >>> 0, p.seed);
  }
  const hf = getStarSystem('hf-0042');
  assert.ok(hf && hf.id === 'hf-0042' && Array.isArray(hf.belts));
  assert.equal(getStarSystem('hf-99999'), null);
  assert.equal(getStarSystem('constructor'), null, 'tylko własne klucze rejestru');
});

test('wybór układu przy starcie: id z sektora z adresu i z zapisu, nieznany → Słońce', () => {
  assert.deepEqual(resolveStarSystemId('?uklad=alfa-centauri', null), { id: 'alfa-centauri', source: 'url', rejected: null });
  assert.deepEqual(resolveStarSystemId('?uklad=HF-0042', 'sol'), { id: 'hf-0042', source: 'url', rejected: null });
  assert.deepEqual(resolveStarSystemId('', 'tau-ceti'), { id: 'tau-ceti', source: 'save', rejected: null });
  assert.deepEqual(resolveStarSystemId('?uklad=sol', 'tau-ceti'), { id: 'sol', source: 'url', rejected: null });
  assert.deepEqual(resolveStarSystemId('?uklad=hf-99999', 'tau-ceti'), { id: 'tau-ceti', source: 'save', rejected: 'hf-99999' });
  assert.deepEqual(resolveStarSystemId('', 'kepler-9'), { id: 'sol', source: 'default', rejected: 'kepler-9' });
});

test('start w układzie bez domu: róg świata ku Słońcu, kurs na gwiazdę, w pudle świata', () => {
  const sunX = 6e6, sunY = 6e6, worldHalf = 6e6;
  for (const id of ['alfa-centauri', 'tau-ceti', 'hf-0042', 'hf-0100']) {
    const sys = getStarSystem(id);
    const s = systemEntrySpawn(sys, { sunX, sunY, worldHalf });
    const c = JUMP_CORNERS[s.corner];
    // róg zwrócony ku Słońcu: iloczyn kierunku rogu i kierunku do (0, 0) w strefie dodatni
    assert.ok(c.dx * -sys.sector.x + c.dy * -sys.sector.y > 0, `${id}: róg ${c.key} ku Słońcu`);
    assert.ok(s.x > 0 && s.x < 2 * worldHalf && s.y > 0 && s.y < 2 * worldHalf, `${id}: w świecie`);
    assert.ok(Math.abs(s.x - sunX) > worldHalf * 0.9 && Math.abs(s.y - sunY) > worldHalf * 0.9, `${id}: w rogu`);
    // kurs na gwiazdę
    const want = Math.atan2(sunY - s.y, sunX - s.x);
    assert.ok(Math.abs(Math.atan2(Math.sin(s.angle - want), Math.cos(s.angle - want))) < 1e-9, `${id}: kurs na gwiazdę`);
  }
  assert.equal(entryCornerToward(null), 0);
  assert.equal(entryCornerToward({ x: 5, y: 5 }), 1, 'układ na SE od Słońca → róg NW');
  assert.equal(systemEntrySpawn(getStarSystem('tau-ceti'), { sunX, sunY, worldHalf, corner: 2 }).key, 'SW');
});
