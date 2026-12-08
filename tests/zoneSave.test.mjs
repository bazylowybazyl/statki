// Strefa w grze (etap 1A): blok `zone` zapisu gracza — budowa, odczyt, odrzucenie przy innym ziarnie / wersji
// sektora, odtworzenie stanu (src/game/zone/zoneSave.js), zapis gracza z blokiem (src/game/playerSave.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSector } from '../src/game/sector/sectorGen.js';
import { fleetSnapshot } from '../src/game/sector/sectorFleets.js';
import { EXPLORE } from '../src/game/sector/sectorExploration.js';
import { createZoneState, stepZone, departIntoZone, setZoneRoute } from '../src/game/zone/zoneState.js';
import { cornerAngle } from '../src/game/sector/sectorZone.js';
import { buildZoneSave, parseZoneSave, restoreZoneState, normalizeZoneLocation } from '../src/game/zone/zoneSave.js';
import { buildPlayerSave, parsePlayerSave } from '../src/game/playerSave.js';

const sector = generateSector({ seed: 1 });

function flownState() {
  const st = createZoneState(sector);
  departIntoZone(st, 'sol', cornerAngle(0));
  st.input.thrust = 1;
  st.input.turn = 0.3;
  for (let i = 0; i < 600; i++) stepZone(st, 1 / 60, true);
  setZoneRoute(st, 'barnard');
  return st;
}

test('blok strefy: zapis → JSON → odczyt → ten sam stan lotu, flot i eksploracji; dalszy bieg identyczny', () => {
  const st = flownState();
  const block = buildZoneSave(st, { kind: 'zone' });
  assert.equal(block.v, 1);
  assert.equal(block.location.kind, 'zone');
  assert.equal(block.location.lastSystemId, 'sol');
  const { zone, reason } = parseZoneSave(JSON.parse(JSON.stringify(block)), sector);
  assert.equal(reason, null);
  const { state: back, fleetsRestored } = restoreZoneState(sector, zone);
  assert.ok(fleetsRestored);
  assert.deepEqual(fleetSnapshot(back.fleets), fleetSnapshot(st.fleets));
  assert.deepEqual(Array.from(back.exploration.level), Array.from(st.exploration.level));
  assert.ok(Math.abs(back.ship.x - st.ship.x) < 1e-5 && Math.abs(back.ship.heading - st.ship.heading) < 1e-5);
  assert.equal(back.route.targetId, 'barnard');
  assert.ok(Math.abs(back.ship.fuel - st.ship.fuel) < 0.01);
  // floty po odczycie idą dalej tak samo
  for (let i = 0; i < 300; i++) { stepZone(back, 0.1, false); stepZone(st, 0.1, false); }
  assert.deepEqual(fleetSnapshot(back.fleets), fleetSnapshot(st.fleets));
});

test('blok strefy: inne ziarno albo wersja sektora → odrzucony (powód), śmieci → odrzucone', () => {
  const st = createZoneState(sector);
  const block = buildZoneSave(st, { kind: 'system', id: 'sol', corner: 0 });
  assert.match(parseZoneSave({ ...block, sectorSeed: 2 }, sector).reason, /ziarno/);
  assert.match(parseZoneSave({ ...block, sectorVersion: 99 }, sector).reason, /wersja sektora/);
  assert.match(parseZoneSave({ ...block, v: 2 }, sector).reason, /wersja bloku/);
  assert.equal(parseZoneSave('{zle', sector).zone, null);
  assert.equal(parseZoneSave({ ...block, location: { kind: 'system', id: 'nie-ma' } }, sector).zone, null);
  assert.equal(normalizeZoneLocation({ kind: 'system', id: 'sol', corner: 7 }, sector).angle, null);
  // granica układu: kąt wejścia; stary zapis z rogiem → kąt rogu
  assert.equal(normalizeZoneLocation({ kind: 'system', id: 'sol', angle: 1.2345678912 }, sector).angle, 1.234568);
  assert.equal(normalizeZoneLocation({ kind: 'system', id: 'sol', corner: 1 }, sector).angle, Math.round(cornerAngle(1) * 1e6) / 1e6);
  assert.equal(normalizeZoneLocation({ kind: 'system', id: 'sol', angle: 0.5, corner: 1 }, sector).angle, 0.5);
});

test('blok strefy: położenie „system” — statek przy punkcie skoku rogu, migawka flot z innego sektora → rozbieg', () => {
  const st = createZoneState(sector);
  const block = buildZoneSave(st, { kind: 'system', id: 'tau-ceti', corner: 2 });
  const { zone } = parseZoneSave(block, sector);
  const { state } = restoreZoneState(sector, zone);
  assert.equal(state.lastSystemId, 'tau-ceti');
  const tau = sector.byId.get('tau-ceti');
  assert.ok(state.ship.x < tau.x && state.ship.y > tau.y, 'kąt rogu SW (stary zapis z rogiem)');
  assert.ok(Math.abs(Math.atan2(state.ship.y - tau.y, state.ship.x - tau.x) - cornerAngle(2)) < 1e-5);
  // nowy zapis z kątem
  const b2 = buildZoneSave(st, { kind: 'system', id: 'tau-ceti', angle: 0.7 });
  const s2 = restoreZoneState(sector, parseZoneSave(b2, sector).zone).state;
  assert.ok(Math.abs(Math.atan2(s2.ship.y - tau.y, s2.ship.x - tau.x) - 0.7) < 1e-9, 'statek strefy pod kątem wejścia');
  const bad = parseZoneSave({ ...block, fleets: { seed: 5, fleets: [] } }, sector).zone;
  const r = restoreZoneState(sector, bad);
  assert.equal(r.fleetsRestored, false);
  assert.ok(r.state.fleets.t >= 89.9, 'rozbieg 90 s');
  assert.equal(restoreZoneState(sector, null).state.clock, 90, 'bez bloku — świeży stan');
});

test('zapis gracza niesie opcjonalny blok zone; stary zapis bez bloku ważny; strona pustki przyjmuje zapis strefy', () => {
  const st = createZoneState(sector);
  departIntoZone(st, 'sol', cornerAngle(0));
  const zone = buildZoneSave(st, { kind: 'zone' });
  const base = { worldSeed: 5, systemId: 'sol', player: { x: 100, y: 200, angle: 0, credits: 10 } };
  const withZone = buildPlayerSave({ ...base, zone });
  assert.equal(withZone.zone.location.kind, 'zone');
  const without = buildPlayerSave(base);
  assert.equal('zone' in without, false, 'bez bloku — kształt zapisu jak dawniej');
  const p = parsePlayerSave(JSON.stringify(withZone), { worldSeed: 5, systemId: 'sol' });
  assert.equal(p.reason, null);
  assert.equal(p.save.zone.location.kind, 'zone');
  // strona pustki (`?strefa=1`): inny układ strony, ale zapis w strefie — przyjęty
  assert.match(parsePlayerSave(JSON.stringify(withZone), { worldSeed: 5, systemId: 'pustka' }).reason, /inny układ/);
  assert.equal(parsePlayerSave(JSON.stringify(withZone), { worldSeed: 5, systemId: 'pustka', zonePage: true }).reason, null);
  const sysSave = buildPlayerSave({ ...base, zone: buildZoneSave(st, { kind: 'system', id: 'sol', corner: 0 }) });
  assert.match(parsePlayerSave(JSON.stringify(sysSave), { worldSeed: 5, systemId: 'pustka', zonePage: true }).reason, /inny układ/,
    'zapis w układzie na stronie pustki — nie');
  assert.ok(st.exploration.level[sector.indexOf.get('sol')] === EXPLORE.VISITED);
});
