import test from 'node:test';
import assert from 'node:assert/strict';

// Okręt wyłączony z walki (src/game/outOfAction.js; zgłoszenie użytkownika 2026-11-20 z misji 1: sojusznicze AI
// podświetlało i atakowało okręty w remoncie — uszkodzone, bez załogi, wyłączone): nie jest celem AI ani kontaktem
// obrazu sytuacji floty.
globalThis.window = globalThis.window || {};

const { isOutOfAction } = await import('../src/game/outOfAction.js');
const { createShipPower, POWER_OFF, POWER_SHUTDOWN, POWER_STARTUP, POWER_ON } = await import('../src/game/shipPower.js');
const A = await import('../src/ai/fleetAwareness.js');
const U = await import('../src/ai/aiUtils.js');

function pirate(x, y, extra = {}) {
  return { x, y, vx: 0, vy: 0, type: 'destroyer', radius: 60, mission: true, friendly: false, isPirate: true, hp: 900, maxHp: 1000, ...extra };
}
function friendly(x, y, extra = {}) {
  return { x, y, vx: 0, vy: 0, type: 'destroyer', radius: 60, mission: true, friendly: true, hp: 1000, maxHp: 1000, ...extra };
}
function powered(state) {
  const p = createShipPower(true);
  p.state = state;
  return p;
}
// okręt w remoncie bazy piratów: uśpiony (bez mózgu) i wyłączony, kadłub niepełny
const repairShip = (x, y) => pirate(x, y, { combatDisabled: true, shipPower: powered(POWER_OFF), __repair: true, hp: 400 });

test('wyłączony z walki: hulk, wrak, uśpiony i wyłączony — tak; uśpiony w rozruchu albo w pracy — nie', () => {
  assert.equal(isOutOfAction(pirate(0, 0)), false, 'zwykły okręt');
  assert.equal(isOutOfAction(pirate(0, 0, { hp: 10 })), false, 'uszkodzony, ale walczy');
  assert.equal(isOutOfAction(pirate(0, 0, { isBridgeHulk: true })), true, 'hulk (flaga encji)');
  assert.equal(isOutOfAction(pirate(0, 0, { bridgeState: { commandLost: true } })), true, 'hulk (stan mostka)');
  assert.equal(isOutOfAction(pirate(0, 0, { isWreck: true })), true);
  assert.equal(isOutOfAction(repairShip(0, 0)), true, 'w remoncie');
  assert.equal(isOutOfAction(pirate(0, 0, { combatDisabled: true, shipPower: powered(POWER_SHUTDOWN) })), true, 'w gaszeniu');
  assert.equal(isOutOfAction(pirate(0, 0, { combatDisabled: true, shipPower: powered(POWER_STARTUP) })), false,
    'załoga po alarmie uruchamia reaktor — znowu cel');
  assert.equal(isOutOfAction(pirate(0, 0, { combatDisabled: true, shipPower: powered(POWER_ON) })), false,
    'uśpiony z zasilaniem (cywil po awansie) — nie');
  assert.equal(isOutOfAction(pirate(0, 0, { combatDisabled: true })), false, 'bez stanu zasilania = praca');
  assert.equal(isOutOfAction(pirate(0, 0, { shipPower: powered(POWER_OFF) })), false, 'wyłączony, ale nie uśpiony (gracz, dryf) — nie');
});

test('obraz sytuacji floty: okręt w remoncie i hulk nie są kontaktami ani celami', () => {
  A.resetFleetAwareness();
  const wing = friendly(0, 0);
  const repair = repairShip(2000, 0);
  const hulk = pirate(2500, 0, { isBridgeHulk: true });
  const live = pirate(9000, 0);
  A.updateFleetAwareness([wing, repair, hulk, live], null, 0, true);
  assert.equal(A.isVisibleToSide('friendly', repair), false);
  assert.equal(A.isVisibleToSide('friendly', hulk), false);
  assert.equal(A.isVisibleToSide('friendly', live), true);
  assert.equal(A.pickContactTarget(wing, { player: null, leash: null }), live, 'cel = okręt w walce, nie bliższy okręt w remoncie');
  // kontakt, który stał się hulkiem, znika od razu (bez ducha — flota nie szuka go po ostatniej pozycji)
  live.isBridgeHulk = true;
  A.updateFleetAwareness([wing, repair, hulk, live], null, 0, true);
  assert.equal(A.getSideContact('friendly', live), null);
  assert.equal(A.pickContactTarget(wing, { player: null, leash: null }), null);
});

test('najlepszy cel AI (myśliwce, dawny wybór) pomija okręty wyłączone z walki', () => {
  window.ship = null;
  window.getAIOpposingCandidates = null;
  const fighter = friendly(0, 0, { type: 'fighter', fighter: true });
  const repair = repairShip(300, 0);
  const live = pirate(4000, 0);
  window.npcs = [fighter, repair, live];
  assert.equal(U.aiPickBestTarget(fighter, 20000), live);
  live.combatDisabled = true;
  live.shipPower = powered(POWER_OFF);
  assert.equal(U.aiPickBestTarget(fighter, 20000), null);
  window.npcs = [];
});
