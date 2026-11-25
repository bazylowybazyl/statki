// Strefa w grze (etap 2): bitwa w strefie — straty flot, wynik bitwy gracza (`applyPlayerBattle`), kadłuby gry dla klas
// floty (`src/data/fleetHulls.js`), plan spotkania, fale, szyk, łup bandy, ucieczka (src/game/zone/zoneBattle.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSector } from '../src/game/sector/sectorGen.js';
import {
  createFleets, advanceFleets, fleetSnapshot, restoreFleets, fleetComposition, fleetSizeOf, fleetCombatStrength,
  applyPlayerBattle, FLEET_MODE
} from '../src/game/sector/sectorFleets.js';
import { FLEET_HULLS, fleetHullFor } from '../src/data/fleetHulls.js';
import {
  ZONE_BATTLE, NO_WAVE, fleetCompositionAlive, pirateLootManifest, splitLootManifest, planEncounter, nextWave, waveFormation,
  encounterOrigin, canDisengage, encounterOutcome
} from '../src/game/zone/zoneBattle.js';

const sector = generateSector({ seed: 1 });
const pirate = (st) => st.fleets.find((f) => f.kind === 'pirate');

test('straty floty: pole w createFleets, migawka bez pola = 0, liczebność bez listy, siła × (1 − straty / liczebność)', () => {
  const st = createFleets(sector);
  for (const f of st.fleets) {
    assert.equal(f.losses, 0);
    assert.equal(fleetSizeOf(f), fleetComposition(f).length);
  }
  const snap = fleetSnapshot(st);
  for (const f of snap.fleets) delete f.losses;
  const back = createFleets(sector);
  assert.ok(restoreFleets(back, snap));
  assert.ok(back.fleets.every((f) => f.losses === 0), 'stara migawka bez pola');
  const f = pirate(st);
  assert.equal(fleetCombatStrength(f), f.strength);
  f.losses = Math.floor(fleetSizeOf(f) / 2);
  assert.ok(Math.abs(fleetCombatStrength(f) - f.strength * (1 - f.losses / fleetSizeOf(f))) < 1e-12);
  assert.equal(fleetCompositionAlive(f).length, fleetSizeOf(f) - f.losses);
});

test('applyPlayerBattle: zwycięstwo — rozbita, bez łupu, powrót z bazy zeruje straty; ucieczka — straty, odskok; porażka — bez zmian', () => {
  const st = createFleets(sector);
  advanceFleets(st, sector, 90);
  const f = pirate(st);
  f.loot = true;
  applyPlayerBattle(st, sector, f.id, { outcome: 'victory', destroyed: 99 });
  assert.equal(f.mode, FLEET_MODE.GONE);
  assert.equal(f.loot, false);
  assert.ok(f.timer >= 150 && f.timer <= 300);
  advanceFleets(st, sector, 310);
  assert.notEqual(f.mode, FLEET_MODE.GONE, 'wróciła z bazy');
  assert.equal(f.losses, 0);
  const g = st.fleets.filter((x) => x.kind === 'pirate')[1];
  const x0 = g.x;
  applyPlayerBattle(st, sector, g.id, { outcome: 'escape', destroyed: 3 });
  assert.equal(g.losses, 3);
  assert.equal(g.x, x0, 'zostaje w miejscu bitwy');
  assert.equal(g.mode, FLEET_MODE.RETURN, 'powrót do kryjówki');
  assert.ok(g.playerCooldown >= st.t + 59);
  applyPlayerBattle(st, sector, g.id, { outcome: 'escape', destroyed: 999 });
  assert.equal(g.mode, FLEET_MODE.GONE, 'cały skład zniszczony w ucieczkach = rozbita');
  const h = st.fleets.filter((x) => x.kind === 'pirate')[2];
  const before = JSON.stringify(h);
  applyPlayerBattle(st, sector, h.id, { outcome: 'defeat', destroyed: 4 });
  assert.equal(JSON.stringify(h), before);
  // deterministycznie: ten sam bieg dwa razy
  const a = createFleets(sector); const b = createFleets(sector);
  advanceFleets(a, sector, 60); advanceFleets(b, sector, 60);
  applyPlayerBattle(a, sector, pirate(a).id, { outcome: 'victory' });
  applyPlayerBattle(b, sector, pirate(b).id, { outcome: 'victory' });
  advanceFleets(a, sector, 400); advanceFleets(b, sector, 400);
  assert.deepEqual(fleetSnapshot(a), fleetSnapshot(b));
});

test('kadłuby gry dla klas floty: piraci — wezwania rajderskie, wybór stały z hasza id i indeksu', () => {
  const st = createFleets(sector);
  const f = pirate(st);
  for (const cls of ['fregata', 'niszczyciel', 'pancernik', 'lotniskowiec']) {
    const h = fleetHullFor(f, cls, 3);
    assert.ok(FLEET_HULLS.pirate[cls].includes(h));
    assert.equal(h.mode, 'pirate');
    assert.equal(fleetHullFor(f, cls, 3), h, 'ten sam wybór');
  }
  assert.equal(fleetHullFor(f, 'prom', 0), null, 'frachtowce poza bitwą');
  const patrol = st.fleets.find((x) => x.kind === 'patrol');
  assert.equal(fleetHullFor(patrol, 'fregata', 0).mode, 'friendly');
});

test('plan spotkania: skład bez strat, fale (≤ 12 na polu, kolejna < 8), szyk klinem 8–14 km od strony pościgu, łup na okręty', () => {
  const st = createFleets(sector);
  const f = pirate(st);
  f.strength = 4;
  f.loot = true;
  f.losses = 2;
  const plan = planEncounter(f, { initiator: 'pirate', dirX: 3, dirY: 4, heading: 1 });
  assert.equal(plan.total, fleetSizeOf(f) - 2);
  assert.ok(Math.abs(plan.dirX - 0.6) < 1e-12 && Math.abs(plan.dirY - 0.8) < 1e-12);
  const w1 = nextWave(plan, 0);
  assert.equal(w1.length, Math.min(12, plan.total));
  assert.deepEqual(nextWave(plan, 9), [], 'na polu 9 — bez fali');
  assert.equal(nextWave(plan, 9), NO_WAVE, 'bez fali — wspólna tablica (bez alokacji w klatce)');
  assert.ok(Object.isFrozen(NO_WAVE));
  if (plan.total > 12) {
    const w2 = nextWave(plan, 7);
    assert.ok(w2.length > 0 && w2.length <= 5 && w2[0] === 12);
  }
  const pos = waveFormation(plan, 0, w1.length, 1000, 2000);
  const d0 = Math.hypot(pos[0].x - 1000, pos[0].y - 2000);
  assert.ok(d0 >= ZONE_BATTLE.spawnMin - 1 && d0 <= ZONE_BATTLE.spawnMax + 1, `wierzchołek ${d0}`);
  assert.ok((pos[0].x - 1000) * plan.dirX + (pos[0].y - 2000) * plan.dirY > 0, 'od strony pościgu');
  assert.ok(pos.slice(1).every((p) => Math.hypot(p.x - 1000, p.y - 2000) > d0), 'klin za prowadzącym');
  const o = encounterOrigin(plan, 0, 0);
  assert.ok(Math.abs(o.x - 0.6 * ZONE_BATTLE.originDist) < 1e-6);
  // łup: bez strat suma części = manifest; zrabowany ładunek tylko przy loot
  const m = pirateLootManifest(f);
  assert.ok(m.fuelCells >= 3 && m.cargo.ammo_kinetic > 0);
  const lootSum = (pl) => {
    const sum = { fuel: 0, units: 0, cargo: {} };
    for (const s of pl.ships) {
      sum.fuel += s.loot.fuelCells;
      for (const [k, v] of Object.entries(s.loot.cargo)) { sum.cargo[k] = (sum.cargo[k] || 0) + v; sum.units += v; }
    }
    return sum;
  };
  f.losses = 0;
  const whole = lootSum(planEncounter(f, { initiator: 'pirate' }));
  assert.equal(whole.fuel, m.fuelCells);
  assert.deepEqual(whole.cargo, m.cargo);
  // przegląd etapu 2 (1): łup raz na życie bandy — przy stratach żywe okręty niosą tylko swoje pierwotne części
  f.losses = 2;
  const part = lootSum(plan);
  assert.ok(part.units < whole.units && part.fuel <= whole.fuel, 'suma łupu przy stratach < pełny manifest');
  f.losses = fleetSizeOf(f) - 1;
  const last = planEncounter(f, { initiator: 'pirate' });
  assert.equal(last.total, 1);
  const first = splitLootManifest(m, planEncounter({ ...f, losses: 0 }, {}).total)[0];
  assert.deepEqual(last.ships[0].loot, first, 'ostatni ocalały niesie tylko swoją część, nie cały łup');
  f.losses = 2;
  f.loot = false;
  const own = Object.keys(pirateLootManifest(f).cargo).sort();
  assert.deepEqual(own, ['ammo_kinetic', 'hull_plate', 'missile_round']);
  assert.deepEqual(splitLootManifest({ fuelCells: 5, cargo: { steel: 7 } }, 3).map((p) => [p.fuelCells, p.cargo.steel]), [[2, 3], [2, 2], [1, 2]]);
});

test('kierunek bez pościgu: przechwycenie zza rufy, atak gracza przed dziobem; ucieczka 30 km; wynik', () => {
  const f = pirate(createFleets(sector));
  const a = planEncounter(f, { initiator: 'pirate', heading: 0 });
  assert.ok(a.dirX < -0.99, 'zza rufy');
  const b = planEncounter(f, { initiator: 'player', heading: 0 });
  assert.ok(b.dirX > 0.99, 'przed dziobem');
  assert.equal(canDisengage(0, 0, [{ x: 29000, y: 0 }]), false);
  assert.equal(canDisengage(0, 0, [{ x: 31000, y: 0 }, { x: 10, y: 0, dead: true }, { pos: { x: 0, y: 40000 } }]), true);
  assert.equal(encounterOutcome(a, a.total), 'victory');
  assert.equal(encounterOutcome(a, 1), 'escape');
  assert.equal(encounterOutcome(a, a.total, true), 'defeat');
});
