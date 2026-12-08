// Strefa w grze (etap 1A): stan gracza w strefie — lot, floty na żywo, przewijanie D10, eksploracja, autopilot,
// trasa, wylot i przylot (src/game/zone/zoneState.js, reguła `strefa-w-grze`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSector } from '../src/game/sector/sectorGen.js';
import { cornerAngle } from '../src/game/sector/sectorZone.js';
import { createFleets, advanceFleets, advanceFleetsCoarse, fleetSnapshot, FLEET_MODE, TARGET_PLAYER } from '../src/game/sector/sectorFleets.js';
import { SECTOR_FLIGHT } from '../src/game/sector/sectorFlight.js';
import { EXPLORE } from '../src/game/sector/sectorExploration.js';
import { ZONE, jumpPointPosition } from '../src/game/sector/sectorZone.js';
import {
  createZoneState, advanceZoneClock, stepZone, setZoneAutopilotSystem, applyZoneAutopilot, zoneRouteInfo, setZoneRoute,
  zoneRouteIndex, departIntoZone, arriveInSystem, zoneActiveScan, zoneAttackCandidate, systemRefuels, ZONE_STATE
} from '../src/game/zone/zoneState.js';

const sector = generateSector({ seed: 1 });

test('stan strefy: rozbieg flot 90 s = advanceFleets 90 s (zegar strefy = 90)', () => {
  const st = createZoneState(sector);
  const ref = createFleets(sector);
  advanceFleets(ref, sector, 90);
  assert.equal(st.clock, 90);
  assert.deepEqual(fleetSnapshot(st.fleets), fleetSnapshot(ref));
  assert.equal(st.player.active, false);
  assert.equal(st.ship.fuel, SECTOR_FLIGHT.fuelMax);
});

test('advanceZoneClock: do 10 min krok 0,1 s, dłużej krok 1 s — ta sama długość = ten sam wynik', () => {
  const a = createZoneState(sector, { runUp: 0 });
  const ref = createFleets(sector);
  advanceZoneClock(a, 300);
  advanceFleets(ref, sector, 300);
  assert.deepEqual(fleetSnapshot(a.fleets), fleetSnapshot(ref), 'krótki przeskok = krok stały');
  const b = createZoneState(sector, { runUp: 0 });
  const c = createZoneState(sector, { runUp: 0 });
  advanceZoneClock(b, 3600.25);
  advanceZoneClock(c, 3600.25);
  assert.deepEqual(fleetSnapshot(b.fleets), fleetSnapshot(c.fleets), 'determinizm długiego przeskoku');
  assert.equal(b.clock, 3600.25);
  // długi przeskok liczy się krokiem 1 s: ~3600 kroków + 2–3 kroki reszty
  const d = createFleets(sector);
  const rest = advanceFleetsCoarse(d, sector, 3600.25, null, 1);
  assert.ok(Math.abs(rest - 0.25) < 1e-9);
  assert.ok(b.fleets.tick < 3610, `kroków ${b.fleets.tick}`);
});

test('floty na żywo poza strefą: gracz nieaktywny nie jest celem pościgu', () => {
  const st = createZoneState(sector);
  // Atlas tuż przy bandzie w drodze — poza strefą (inZone = false) piraci go nie widzą
  const pirate = st.fleets.fleets.find((f) => f.kind === 'pirate');
  st.ship.x = pirate.x + 0.3;
  st.ship.y = pirate.y;
  for (let i = 0; i < 600; i++) stepZone(st, 1 / 60, false);
  assert.equal(st.player.active, false);
  assert.ok(!st.fleets.fleets.some((f) => f.mode === FLEET_MODE.HUNT && f.target === TARGET_PLAYER));
  assert.ok(Math.abs(st.clock - 100) < 1e-6);
});

test('lot w strefie: autopilot doprowadza do punktu skoku układu, punkt skoku w zasięgu', () => {
  const st = createZoneState(sector);
  departIntoZone(st, 'sol', cornerAngle(0));
  assert.equal(st.player.active, true);
  assert.ok(st.ship.speed > 0.19);
  const target = sector.indexOf.get('alfa-centauri');
  setZoneAutopilotSystem(st, target);
  let reached = false;
  for (let i = 0; i < 60 * 60 && !reached; i++) {
    stepZone(st, 1 / 60, true);
    if (st.jumpActive && st.jump.index === target) reached = true;
  }
  assert.ok(reached, 'punkt skoku Alfa Centauri w zasięgu wejścia');
  assert.ok(st.ship.fuel < SECTOR_FLIGHT.fuelMax, 'paliwo spalone');
  assert.ok(st.exploration.level[target] === EXPLORE.VISITED);
});

test('autopilot: regulator z tłumieniem nie kołysze (kurs zbiega)', () => {
  const st = createZoneState(sector, { runUp: 0 });
  st.ship.x = 0; st.ship.y = 0; st.ship.heading = Math.PI;
  st.autopilot = { x: 3, y: 0, system: -1, corner: -1, burn: false };
  let done = false;
  let maxOmega = 0;
  for (let i = 0; i < 60 * 120 && !done; i++) {
    stepZone(st, 1 / 60, true);
    if (i > 600) maxOmega = Math.max(maxOmega, Math.abs(st.ship.omega));
    done = st.autopilot === null;
  }
  assert.ok(done, 'doszedł i stanął');
  assert.ok(maxOmega < 0.2, `bez kołysania po rozbiegu (omega ${maxOmega})`);
  assert.ok(typeof applyZoneAutopilot === 'function');
  assert.ok(Math.hypot(st.ship.x - 3, st.ship.y) < 0.12);
});

test('trasa: czas, paliwo, „bez powrotu” dla pogranicza poza zasięgiem', () => {
  const sol = sector.byId.get('sol');
  const ac = sector.indexOf.get('alfa-centauri');
  const r = zoneRouteInfo(sector, sol.x, sol.y, 100, ac);
  assert.ok(r.dist > 3 && r.dist < 4.5);
  assert.ok(r.enough);
  assert.equal(r.noReturn, false, 'rdzeń z właścicielem tankuje');
  // daleki układ pogranicza przy małym zapasie — bez powrotu
  const far = sector.systems.findIndex((s) => s.zone === 'frontier' && Math.hypot(s.x, s.y) > 30);
  const r2 = zoneRouteInfo(sector, sol.x, sol.y, 70, far);
  assert.ok(!r2.enough || r2.noReturn);
  const st = createZoneState(sector, { runUp: 0 });
  setZoneRoute(st, 'tau-ceti');
  assert.equal(zoneRouteIndex(st), sector.indexOf.get('tau-ceti'));
  setZoneRoute(st, 'nie-ma');
  assert.equal(st.route, null);
});

test('przylot: rdzeń z właścicielem napełnia bak, pogranicze nie; pierwszy przylot odsłania układ', () => {
  const st = createZoneState(sector, { runUp: 0 });
  st.ship.fuel = 20;
  const tau = sector.indexOf.get('tau-ceti');
  assert.ok(systemRefuels(sector.systems[tau]));
  setZoneRoute(st, 'tau-ceti');
  const r = arriveInSystem(st, tau);
  assert.equal(st.route, null, 'cel trasy osiągnięty — kurs zdjęty');
  assert.ok(r.routeDone);
  assert.equal(st.ship.fuel, SECTOR_FLIGHT.fuelMax);
  assert.ok(r.refueled);
  assert.equal(st.lastSystemId, 'tau-ceti');
  const fr = sector.systems.findIndex((s) => s.zone === 'frontier' && !s.faction);
  st.ship.fuel = 20;
  const r2 = arriveInSystem(st, fr);
  assert.equal(st.ship.fuel, 20);
  assert.ok(r2.first);
  assert.equal(st.exploration.level[fr], EXPLORE.VISITED);
});

test('wylot przez granicę: statek strefy za okręgiem pod tym samym kątem, kurs Atlasa (do środka — odbity), ruch od okręgu', () => {
  const st = createZoneState(sector, { runUp: 0 });
  const th = cornerAngle(2);
  const e = departIntoZone(st, 'tau-ceti', th, th + 0.3);
  assert.equal(e.system, 'tau-ceti');
  const tau = sector.byId.get('tau-ceti');
  const d = Math.hypot(st.ship.x - tau.x, st.ship.y - tau.y);
  assert.ok(Math.abs(d - (ZONE.jumpRadius + ZONE.exitOffset)) < 1e-9);
  assert.ok(Math.abs(Math.atan2(st.ship.y - tau.y, st.ship.x - tau.x) - th) < 1e-9);
  assert.ok(Math.abs(st.ship.heading - (th + 0.3 - 2 * Math.PI)) < 1e-9 || Math.abs(Math.cos(st.ship.heading - th - 0.3) - 1) < 1e-12, 'kurs Atlasa');
  departIntoZone(st, 'tau-ceti', th, th + Math.PI);
  assert.ok(Math.abs(Math.cos(st.ship.heading - th) - 1) < 1e-9, 'kurs do środka → na zewnątrz');
  assert.ok(st.ship.vx * Math.cos(th) + st.ship.vy * Math.sin(th) > 0, 'ruch od okręgu');
  assert.ok(st.ship.x < tau.x && st.ship.y > tau.y);
});

test('skan aktywny: odsłania ukryte i skanuje w zasięgu, potem ładowanie', () => {
  const st = createZoneState(sector, { runUp: 0 });
  const i = sector.systems.findIndex((s) => s.zone === 'frontier' && st.exploration.level[sector.indexOf.get(s.id)] === EXPLORE.SEEN);
  const s = sector.systems[i];
  st.ship.x = s.x + 2; st.ship.y = s.y;
  st.ship.zone.sensorMul = 1;
  const n = zoneActiveScan(st);
  assert.ok(n >= 1);
  assert.equal(st.exploration.level[i], EXPLORE.SCANNED);
  assert.equal(zoneActiveScan(st), -1, 'skan się ładuje');
  stepZone(st, ZONE_STATE.scanCooldown + 0.1, true);
  assert.ok(zoneActiveScan(st) >= 0);
});

test('atak: widoczna banda piratów w 0,35 ly', () => {
  const st = createZoneState(sector);
  const f = st.fleets.fleets.find((x) => x.kind === 'pirate' && x.mode !== FLEET_MODE.DOCKED && x.mode !== FLEET_MODE.GONE)
    || st.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = FLEET_MODE.LOITER;
  st.ship.x = f.x + 0.2; st.ship.y = f.y;
  assert.equal(st.fleets.fleets[zoneAttackCandidate(st)], f);
  st.ship.x = f.x + 1;
  assert.equal(zoneAttackCandidate(st), -1);
});

test('krok strefy w strefie: przechwycenie gracza → kolejka encounters (zaczep etapu 2)', () => {
  const st = createZoneState(sector);
  departIntoZone(st, 'sol', cornerAngle(0));
  // banda tuż obok, w pościgu za graczem
  const f = st.fleets.fleets.find((x) => x.kind === 'pirate');
  f.mode = FLEET_MODE.HUNT; f.target = TARGET_PLAYER; f.hunt = 30; f.hop = -1;
  f.x = st.ship.x + 0.1; f.y = st.ship.y; f.cooldown = 0;
  st.input.thrust = 0;
  for (let i = 0; i < 120 && !st.encounters.length; i++) stepZone(st, 1 / 60, true);
  assert.equal(st.encounters.length, 1, 'przechwycenie w kolejce');
  assert.equal(st.encounters[0].fleetId, f.id);
  assert.ok(st.log.some((l) => l.text.startsWith('Przechwycenie')));
});
