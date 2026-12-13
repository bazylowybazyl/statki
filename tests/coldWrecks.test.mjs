import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Zimne wraki: warunki zamrożenia, budżety klatki, limit liczby zimnych, ten sam obiekt wraku po odmrożeniu
// i liczniki PerfHUD. Prawdziwe kadłuby na belkach (HullBodies); atrapą jest tylko obraz (płyta RGBA) i to,
// czego system pyta grę (odwołania, kadr, obudzone ciała). Migawka ciała, ciała do rysowania, limit węzłów
// i warunki właściwe belkom — tests/coldWrecksBeam.test.mjs. (Dawną wersję tych testów na wrakach heksowych
// usunięto 2026-10-19 razem z silnikiem heksów.)

globalThis.window = globalThis.window || {};
window.wrecks = [];
const { HullBodies } = await import('../src/game/hullBodies.js');
const { TowConstraintSystem } = await import('../src/game/towSystem.js');
const { createColdWreckSystem, COLD_WRECK_CONFIG, THAW_RESULT } = await import('../src/game/coldWrecks.js');
const D = HullBodies.engine;

function plate(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 130; data[i * 4 + 1] = 140; data[i * 4 + 2] = 150; data[i * 4 + 3] = 255;
  }
  return { width: w, height: h, data };
}

const IMAGE = plate(180, 75);

function ship(x = 0, y = 0) {
  const e = { x, y, vx: 0, vy: 0, angle: 0.2, angVel: 0, mass: 5000 };
  HullBodies.createHull(e, IMAGE);
  return e;
}

// Wrak gotowy do zamrożenia: śpi od dawna, cisza po trafieniu (zegar HullBodies), bez czekającego rozpadu.
function sleepyWreck(x = 0, y = 0) {
  window.wrecks.length = 0;
  const e = ship(x, y);
  const w = HullBodies.convertToWreck(e);
  e.dead = true;
  assert.ok(w && w.beamHull, 'wrak z kadłuba');
  window.wrecks.length = 0;
  w.vx = 0; w.vy = 0; w.angVel = 0;
  w._wreckSleeping = true;
  w._wreckSleptSec = COLD_WRECK_CONFIG.afterSec + 1;
  w._lastImpactMs = (HullBodies.simTime - COLD_WRECK_CONFIG.afterSec - 5) * 1000;
  w.beamHull.body.structureDirty = false;
  D.splitQueue.length = 0;
  HullBodies.sleep(w);
  return w;
}

test('zamrożenie → odmrożenie: ten sam obiekt — łup, ładunek, wiek; lina odpięta w haku przed uśpieniem ciała', () => {
  const w = sleepyWreck(1200, -900);
  const salvage = { weapons: [{ weaponId: 'railgun_heavy', cell: '3,1' }], materials: { scrap: 40, steel: 12 }, label: 'Test Hull' };
  w._salvage = salvage;
  w._cargoManifest = { steel: 5 };
  w._cargoOrderId = 'order-1';
  w._wreckAge = 99;
  const cargoRef = w._cargoManifest;
  const wrecks = [w];
  const coldWrecks = [];
  const tow = new TowConstraintSystem();
  const anchor = ship(3000, -900);
  tow.attach(anchor, w, { length: 300 });
  assert.equal(tow.isAttached(w), true);
  const calls = [];
  const system = createColdWreckSystem({
    wrecks,
    coldWrecks,
    onBeforeFreeze: (wreck, snap) => {
      calls.push({ wreck, snap, hadBody: HullBodies.hasHull(wreck) });
      tow.detachBody(wreck, 'wreck-cold');
    }
  });
  assert.equal(system.freeze(w), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].wreck, w);
  assert.equal(calls[0].snap, w._coldSnapshot, 'hak dostaje migawkę (smuga zapisuje się na niej)');
  assert.equal(calls[0].hadBody, true, 'hak przed zwolnieniem ciała (smuga czyta zasięg żywych węzłów)');
  assert.equal(tow.isAttached(w), false, 'lina odpięta');
  assert.equal(wrecks.includes(w), false);
  assert.deepEqual(coldWrecks, [w]);
  assert.equal(w.isCold, true);
  assert.equal(w.isCollidable, false, 'duch dla okrętów i pocisków');
  assert.equal(w.vx, 0);
  assert.equal(w.angVel, 0);
  const summary = w._coldSnapshot.summary;
  assert.equal(summary.label, 'Test Hull');
  assert.equal(summary.weapons, 1);
  assert.equal(summary.hasCargo, true);
  assert.equal(summary.hasScrap, true);

  assert.equal(system.thaw(w, 'test'), THAW_RESULT.THAWED);
  assert.deepEqual(wrecks, [w]);
  assert.equal(coldWrecks.length, 0);
  assert.equal(w.isCold, false);
  assert.equal(w.isCollidable, true);
  assert.equal(w._wreckSleeping, false, 'obudzony');
  assert.equal(w._coldSnapshot, null);
  assert.ok(HullBodies.hasHull(w), 'kadłub wrócił');
  assert.equal(w._salvage, salvage, 'manifest łupu to ten sam obiekt');
  assert.equal(w._cargoManifest, cargoRef, 'ładunek to ten sam obiekt');
  assert.equal(w._cargoOrderId, 'order-1');
  assert.equal(w._wreckAge, 99);
});

test('warunki zamrożenia: odwołania, ruch w pobliżu, niedawne trafienie, kadr, krótki sen i noWreckSleep blokują; reszta marznie w budżecie klatki', () => {
  const wrecks = [];
  for (let i = 0; i < 10; i++) wrecks.push(sleepyWreck(i * 2000, 0));

  const towed = sleepyWreck(0, 20000);
  const cut = sleepyWreck(2000, 20000);
  const locked = sleepyWreck(4000, 20000);
  const hovered = sleepyWreck(6000, 20000);
  const nearShip = sleepyWreck(0, -30000);
  const nearSleeper = sleepyWreck(0, -60000);
  const recentlyHit = sleepyWreck(0, 40000);
  recentlyHit._lastImpactMs = HullBodies.simTime * 1000;
  const onScreen = sleepyWreck(2000, 40000);
  const restless = sleepyWreck(4000, 40000);
  restless._wreckSleptSec = COLD_WRECK_CONFIG.afterSec - 1;
  const holding = sleepyWreck(6000, 40000);
  holding.noWreckSleep = true;
  const blocked = [towed, cut, locked, hovered, nearShip, recentlyHit, onScreen, restless, holding];
  wrecks.push(...blocked, nearSleeper);

  const liveShip = { x: 800, y: -30000, radius: 200, vx: 300, vy: 0 };
  const sleepingNeighbour = { x: -300, y: -60000, radius: 100, isWreck: true, _wreckSleeping: true };
  const coldWrecks = [];
  const references = new Set([towed, cut, locked]);
  const system = createColdWreckSystem({
    wrecks,
    coldWrecks,
    markReferences: (stamp) => { for (const w of references) w._coldRefStamp = stamp; },
    isReferenced: (w) => w === hovered,
    isVisuallySafe: (w) => w !== onScreen,
    getAwakeBodies: () => [liveShip, sleepingNeighbour, nearShip]
  });

  assert.deepEqual(blocked.map((w) => system.explain(w)),
    ['odwolanie', 'odwolanie', 'odwolanie', 'odwolanie-wprost', 'ruch-w-poblizu', 'trafiony-niedawno', 'kadr', 'spi-krotko', 'bez-snu']);
  for (const w of blocked) assert.equal(system.isFreezeCandidate(w), false);
  assert.equal(system.isFreezeCandidate(nearSleeper), true, 'śpiący sąsiad nie blokuje');
  assert.equal(system.isFreezeCandidate(wrecks[0]), true);

  system.step(1 / 60);
  assert.equal(coldWrecks.length, COLD_WRECK_CONFIG.freezePerFrame, 'budżet zamrożeń na klatkę');
  system.step(1 / 60);
  assert.equal(coldWrecks.length, COLD_WRECK_CONFIG.freezePerFrame * 2);
  for (let i = 0; i < 4; i++) system.step(1 / 60);
  assert.equal(coldWrecks.length, 11, '10 zwykłych + śpiący sąsiad');
  for (const w of blocked) {
    assert.equal(w.isCold, false);
    assert.ok(wrecks.includes(w) && HullBodies.hasHull(w), 'zablokowany zostaje w wrecks, z kadłubem');
  }

  // Kilka sekund później nadal nic z zablokowanych — skan co 0,5 s ich nie weźmie.
  for (let i = 0; i < 300; i++) system.step(1 / 60);
  assert.equal(coldWrecks.length, 11);
});

test('thawWreck: najwyżej jedno odmrożenie na klatkę, reszta w kolejce z wywołaniem zwrotnym', () => {
  const a = sleepyWreck(0, 0);
  const b = sleepyWreck(5000, 0);
  const wrecks = [a, b];
  const coldWrecks = [];
  const system = createColdWreckSystem({ wrecks, coldWrecks });
  system.freeze(a);
  system.freeze(b);
  assert.equal(coldWrecks.length, 2);

  const ready = [];
  system.step(1 / 60); // nowa klatka: budżet 1
  assert.equal(system.thaw(a, 'tow', w => ready.push(w)), THAW_RESULT.THAWED);
  assert.equal(system.thaw(b, 'salvage', w => ready.push(w)), THAW_RESULT.QUEUED);
  assert.deepEqual(ready, [a]);
  assert.equal(b.isCold, true);
  system.step(1 / 60);
  assert.deepEqual(ready, [a, b], 'kolejka odmroziła w następnej klatce i wywołała akcję');
  assert.equal(b.isCold, false);
  assert.ok(wrecks.includes(b) && HullBodies.hasHull(b));
  // Już gorący: akcja od razu.
  assert.equal(system.thaw(b, 'tow', w => ready.push(w)), THAW_RESULT.THAWED);
  assert.equal(ready.length, 3);
});

test('getFrameId: budżet odmrożeń na klatkę rAF, także dla wywołań z UI między krokami', () => {
  const a = sleepyWreck(0, 0);
  const b = sleepyWreck(5000, 0);
  const c = sleepyWreck(9000, 0);
  const wrecks = [a, b, c];
  const coldWrecks = [];
  let frame = 7;
  const system = createColdWreckSystem({ wrecks, coldWrecks, getFrameId: () => frame });
  for (const w of [a, b, c]) system.freeze(w);
  assert.equal(system.thaw(a, 'ui'), THAW_RESULT.THAWED);
  assert.equal(system.thaw(b, 'ui'), THAW_RESULT.QUEUED, 'ta sama klatka');
  frame++;
  assert.equal(system.thaw(c, 'ui'), THAW_RESULT.THAWED, 'nowa klatka bez step() — nowy budżet');
  system.step(1 / 60); // ta sama klatka co c: kolejka czeka
  assert.equal(b.isCold, true);
  frame++;
  system.step(1 / 60);
  assert.equal(b.isCold, false);
});

test('MAX_COLD_WRECKS: wyrzuca najdalszego od gracza, nigdy wraka z ładunkiem', () => {
  const near = sleepyWreck(100, 0);
  const mid = sleepyWreck(3000, 0);
  const far = sleepyWreck(9000, 0);
  const farthestCargo = sleepyWreck(60000, 0);
  farthestCargo._cargoManifest = { ore_iron: 3 };
  const farther = sleepyWreck(20000, 0);
  for (const w of [near, mid, far, farthestCargo, farther]) w._salvage = { weapons: [], materials: { scrap: 3 }, label: 'Wrak' };
  const wrecks = [near, mid, far, farthestCargo, farther];
  const coldWrecks = [];
  const evicted = [];
  const system = createColdWreckSystem({
    wrecks,
    coldWrecks,
    config: { maxCold: 3 },
    getPlayerPos: () => ({ x: 0, y: 0 }),
    onEvicted: w => evicted.push(w)
  });
  for (const w of [...wrecks]) system.freeze(w);
  assert.equal(coldWrecks.length, 5);
  system.enforceColdLimit();
  assert.deepEqual(new Set(evicted), new Set([farther, far]));
  assert.equal(coldWrecks.length, 3);
  assert.ok(coldWrecks.includes(farthestCargo), 'ładunek nigdy nie idzie do recyklingu');
  for (const w of evicted) {
    assert.equal(w.dead, true);
    assert.equal(w.isCold, false);
    assert.equal(w._coldSnapshot, null);
    assert.equal(w._salvage, null, 'łup czyszczony dopiero przy recyklingu');
    assert.equal(HullBodies.hasHull(w), false, 'kadłub zwolniony');
  }
});

test('PerfHUD: liczniki wraków gorących, śpiących i zimnych', () => {
  const hud = readFileSync(new URL('../src/ui/perfHud.js', import.meta.url), 'utf8');
  assert.match(hud, /Wraki gorące \/ śpiące \/ zimne/);
  assert.match(hud, /coldWreckCount: Array\.isArray\(coldWrecks\) \? coldWrecks\.length : 0/);
});
