// src/game/zone/zoneSave.js
//
// BLOK ZAPISU STREFY (SPEC § „Zapis”, docs/PLAN-mapa-gwiezdna.md) — opcjonalne pole `zone` zapisu gracza (klucz
// `game`, src/game/playerSave.js; wersja zapisu gracza bez zmian — stare zapisy ważne):
//
//   zone: {
//     v: 1, sectorSeed, sectorVersion,        // inne niż w grze → blok odrzucony, reszta zapisu ważna
//     location:
//         { kind: 'system', id, angle }                                          // angle: kąt θ ostatniego wejścia przez granicę
//                                                                                 // albo null (stary zapis z rogiem `corner` → kąt rogu)
//       | { kind: 'zone', x, y, vx, vy, heading, omega, drive, lastSystemId }    // ly, stan `stepShip`
//       | { kind: 'battle', x, y, heading, fleetId, initiator, lastSystemId },   // spotkanie od początku
//     fuel, clock,                            // zegar strefy [s] = czas flot
//     exploration,                            // serializeExploration()
//     fleets,                                 // fleetSnapshot()
//     route: { targetId } | null
//   }
//
// Brak bloku (albo blok odrzucony) = gracz w układzie `systemId`, pełny bak, eksploracja startowa, floty od zera z
// rozbiegiem 90 s (`createZoneState`). Moduł czysty (testy node).

import { serializeExploration, restoreExploration } from '../sector/sectorExploration.js';
import { fleetSnapshot, restoreFleets } from '../sector/sectorFleets.js';
import { SECTOR_FLIGHT } from '../sector/sectorFlight.js';
import { createZoneState, placeShipAtSystem, advanceZoneClock, ZONE_STATE } from './zoneState.js';
import { cornerAngle } from '../sector/sectorZone.js';

export const ZONE_SAVE_V = 1;
export const ZONE_LOCATION_KINDS = Object.freeze(['system', 'zone', 'battle']);

const fin = (v, def = 0) => (Number.isFinite(Number(v)) ? Number(v) : def);
const r6 = (v) => Math.round(fin(v) * 1e6) / 1e6;

/** Położenie z zapisu → postać kanoniczna albo null (śmieci, nieznany układ sektora). */
export function normalizeZoneLocation(loc, sector) {
  if (!loc || typeof loc !== 'object' || !ZONE_LOCATION_KINDS.includes(loc.kind)) return null;
  const known = (id) => typeof id === 'string' && sector.byId.has(id);
  if (loc.kind === 'system') {
    if (!known(loc.id)) return null;
    // granica układu (2026-11-25): kąt wejścia; stary zapis z rogiem (punkty skoku w rogach świata) → kąt tego rogu
    const a = loc.angle == null ? NaN : Number(loc.angle);
    const c = loc.corner == null ? NaN : Number(loc.corner);
    const angle = Number.isFinite(a) ? r6(a) : Number.isInteger(c) && c >= 0 && c <= 3 ? r6(cornerAngle(c)) : null;
    return { kind: 'system', id: loc.id, angle };
  }
  const last = known(loc.lastSystemId) ? loc.lastSystemId : null;
  if (!Number.isFinite(Number(loc.x)) || !Number.isFinite(Number(loc.y))) return null;
  if (loc.kind === 'zone') {
    return {
      kind: 'zone', x: r6(loc.x), y: r6(loc.y), vx: r6(loc.vx), vy: r6(loc.vy), heading: r6(loc.heading),
      omega: r6(loc.omega), drive: r6(loc.drive), lastSystemId: last
    };
  }
  return {
    kind: 'battle', x: r6(loc.x), y: r6(loc.y), heading: r6(loc.heading),
    fleetId: typeof loc.fleetId === 'string' ? loc.fleetId : null,
    initiator: loc.initiator === 'player' ? 'player' : 'pirate',
    lastSystemId: last
  };
}

/**
 * Blok `zone` zapisu z bieżącego stanu strefy (`createZoneState`) i położenia gracza (`location` — postać jak wyżej;
 * `zone` — z rekordu statku, gdy `location.kind === 'zone'` bez pól). `opts.fleetPatch` — { [fleetId]: pola } nadpisane w
 * migawce flot (rozmowa z bandą, która dopadła Atlasa: w zapisie banda wraca do pościgu — `contactSaveFleetPatch`,
 * src/game/zone/zoneContact.js; stan gry bez zmian).
 */
export function buildZoneSave(state, location, opts = null) {
  const { sector, ship } = state;
  let loc = location;
  if (loc && loc.kind === 'zone' && !Number.isFinite(Number(loc.x))) {
    loc = { kind: 'zone', x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy, heading: ship.heading, omega: ship.omega, drive: ship.drive, lastSystemId: state.lastSystemId };
  }
  return {
    v: ZONE_SAVE_V,
    sectorSeed: sector.seed >>> 0,
    sectorVersion: sector.version | 0,
    location: normalizeZoneLocation(loc, sector),
    fuel: Math.round(fin(ship.fuel, SECTOR_FLIGHT.fuelMax) * 100) / 100,
    clock: Math.round(fin(state.clock) * 1000) / 1000,
    exploration: serializeExploration(state.exploration),
    fleets: patchFleets(fleetSnapshot(state.fleets), opts?.fleetPatch),
    route: state.route && typeof state.route.targetId === 'string' ? { targetId: state.route.targetId } : null
  };
}

/** Łatki rekordów flot w migawce zapisu (kopie rekordów — stan gry bez zmian). */
function patchFleets(snap, patch) {
  if (!patch || typeof patch !== 'object') return snap;
  for (const f of snap.fleets) if (patch[f.id]) Object.assign(f, patch[f.id]);
  return snap;
}

/**
 * Odczyt bloku `zone` zapisu → `{ zone, reason }`. `zone` = null, gdy brak, śmieci, inna wersja bloku, inne ziarno
 * albo wersja sektora (reszta zapisu gracza zostaje ważna — o tym decyduje wołający), położenie nieczytelne.
 */
export function parseZoneSave(raw, sector) {
  if (raw === null || raw === undefined) return { zone: null, reason: 'brak' };
  let data = raw;
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch { return { zone: null, reason: 'nieczytelny' }; }
  }
  if (!data || typeof data !== 'object') return { zone: null, reason: 'nieczytelny' };
  if (data.v !== ZONE_SAVE_V) return { zone: null, reason: `wersja bloku ${data.v}` };
  if ((data.sectorSeed >>> 0) !== (sector.seed >>> 0)) return { zone: null, reason: `inne ziarno sektora (${data.sectorSeed})` };
  if ((data.sectorVersion | 0) !== (sector.version | 0)) return { zone: null, reason: `inna wersja sektora (${data.sectorVersion})` };
  const location = normalizeZoneLocation(data.location, sector);
  if (!location) return { zone: null, reason: 'położenie nieczytelne' };
  const fuel = Math.max(0, Math.min(SECTOR_FLIGHT.fuelMax, fin(data.fuel, SECTOR_FLIGHT.fuelMax)));
  const route = data.route && typeof data.route.targetId === 'string' && sector.byId.has(data.route.targetId) ? { targetId: data.route.targetId } : null;
  return {
    zone: {
      v: ZONE_SAVE_V, sectorSeed: sector.seed >>> 0, sectorVersion: sector.version | 0,
      location, fuel, clock: Math.max(0, fin(data.clock)),
      exploration: data.exploration || null, fleets: data.fleets || null, route
    },
    reason: null
  };
}

/**
 * Stan strefy z bloku zapisu (wynik `parseZoneSave`) albo — bez bloku — świeży (rozbieg 90 s). Migawka flot z innym
 * sektorem albo liczbą flot → floty od zera z rozbiegiem (eksploracja i paliwo zostają). Statek: `zone` — stan lotu z
 * zapisu; `system` / `battle` — przy układzie (`system`: punkt skoku rogu wejścia, gracz poza strefą).
 * Zwraca { state, fleetsRestored }.
 */
export function restoreZoneState(sector, zone) {
  if (!zone) return { state: createZoneState(sector), fleetsRestored: false };
  const state = createZoneState(sector, { runUp: 0 });
  let fleetsRestored = false;
  if (zone.fleets && restoreFleets(state.fleets, zone.fleets)) {
    fleetsRestored = true;
    state.lastEventSeq = state.fleets.eventSeq;
  } else {
    // floty od zera (inny sektor, inna liczba flot): rozbieg jak bez zapisu
    advanceZoneClock(state, ZONE_STATE.runUp);
  }
  // zegar strefy (burze) z zapisu — floty niosą własny czas w migawce
  state.clock = zone.clock;
  state.exploration = restoreExploration(sector, zone.exploration);
  state.ship.fuel = zone.fuel;
  state.route = zone.route ? { targetId: zone.route.targetId } : null;
  const loc = zone.location;
  if (loc.kind === 'zone') {
    Object.assign(state.ship, { x: loc.x, y: loc.y, vx: loc.vx, vy: loc.vy, heading: loc.heading, omega: loc.omega, drive: loc.drive });
    state.ship.speed = Math.sqrt(loc.vx * loc.vx + loc.vy * loc.vy);
    if (loc.lastSystemId) state.lastSystemId = loc.lastSystemId;
    state.player.x = loc.x;
    state.player.y = loc.y;
  } else if (loc.kind === 'battle') {
    Object.assign(state.ship, { x: loc.x, y: loc.y, heading: loc.heading });
    if (loc.lastSystemId) state.lastSystemId = loc.lastSystemId;
    state.player.x = loc.x;
    state.player.y = loc.y;
  } else {
    state.lastSystemId = loc.id;
    placeShipAtSystem(state, sector.indexOf.get(loc.id), loc.angle);
  }
  return { state, fleetsRestored };
}
