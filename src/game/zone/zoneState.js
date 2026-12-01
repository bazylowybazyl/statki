// src/game/zone/zoneState.js
//
// STREFA MIĘDZYGWIEZDNA W GRZE — stan gracza w strefie (etap 1A wdrożenia, docs/PLAN-mapa-gwiezdna.md § „SPEC wdrożenia
// w grze”, reguła `strefa-w-grze`). Moduł czysty (bez three i DOM): lot Atlasa po mapie gwiezdnej (`stepShip`),
// paliwo, zegar strefy, mgła eksploracji, floty sektora, trasa („WYZNACZ KURS”), autopilot do okręgu układu, skan
// aktywny, zdarzenia flot widziane przez gracza (dziennik, alarm pościgu, przechwycenie).
//
// GRANICA UKŁADU (decyzja użytkownika 2026-11-25, docs/PLAN-mapa-gwiezdna.md § „Granica układu zamiast punktów skoku”):
// wlot statku do okręgu `ZONE.jumpRadius` znanego układu (co najmniej `SEEN`) w ruchu do środka → `state.crossing`
// { index, angle, heading } — kontroler (`zoneMode.js`) rusza z niego przylot bez klawisza; wylot z układu stawia
// statek pod tym samym kątem θ za okręgiem w ruchu od niego (`departIntoZone`), więc przejście nie wraca.
//
// FLOTY LICZĄ SIĘ NA ŻYWO W KAŻDYM TRYBIE (układ, strefa, bitwa): `stepZone(state, dt, inZone)` w pętli gry — poza
// strefą `player.active = false` (piraci nie gonią gracza, którego w strefie nie ma). Podgląd mapy z układu pokazuje
// floty „teraz”, powrót do strefy niczego nie przewija. Przeskok zegara (zapis bez bloku strefy — rozbieg 90 s,
// przyszłe przeskoki czasu) tylko przez `advanceZoneClock` (D10: do 10 min krok 0,1 s, dłużej — 1 s).
//
// Liczby lotu, paliwa, czujników i skanu 1:1 z modułu sektora (`SECTOR_FLIGHT`). Autopilot = regulator kursu z
// tłumieniem prędkości kątowej (wzór `readInput` dema `dema/mapa-gwiezdna.js` — samo P kołysze kursem). Krok bez
// alokacji poza zdarzeniami (dziennik, rzadkie).

import { createShip, stepShip, turnRateAt, fuelForDistance, timeForDistance, SECTOR_FLIGHT } from '../sector/sectorFlight.js';
import {
  createFleets, stepFleets, advanceFleets, advanceFleetsCoarse, fleetVisibleToPlayer, FLEET_MODE, FLEET_KINDS,
  FLEET_DEFAULTS, TARGET_PLAYER
} from '../sector/sectorFleets.js';
import { createExploration, updateExploration, revealSystem, EXPLORE } from '../sector/sectorExploration.js';
import { nearestSystem, zoneExitAtAngle, zoneBoundaryCrossing, cornerAngle, ZONE } from '../sector/sectorZone.js';
import { STAR_CLASSES } from '../sector/sectorStars.js';

export const ZONE_STATE = Object.freeze({
  /** Rozbieg flot bez zapisu strefy [s] (mapa wygląda „w trakcie”, nie jak na starcie). */
  runUp: 90,
  /** D10: przeskok zegara do tylu sekund — krok 0,1 s; dłuższy — krok `coarseTick`. */
  fastForwardLimit: 600,
  coarseTick: 1,
  /** Dziennik strefy: tyle ostatnich wpisów. */
  logCap: 8,
  /** Atak gracza na bandę piratów: najwyżej tyle [ly]. */
  attackRange: 0.35,
  /** Skan aktywny (X): odstęp [s], zasięg × czujniki, odsłonięcie ukrytych i pełny skan w zasięgu skanu × `scanReach`. */
  scanCooldown: 8,
  scanReach: 1.5,
  /** Fala skanu w obrazie [s]. */
  scanWave: 1.6,
  /** Autopilot: koniec przy punkcie (odległość [ly], prędkość [ly/s]). */
  apDoneDist: 0.05,
  apDoneSpeed: 0.02,
  /** Autopilot do układu (T, PPM): punkt na promieniu okręgu × tyle — w środku, więc lot przecina okrąg w ruchu. */
  apBoundaryIn: 0.75
});

const LOG_CLASS = Object.freeze({ poscig: 'hot', przechwycenie: 'hot', napad: 'hot' });

/**
 * Nowy stan strefy gracza. `opts.runUp` [s] — rozbieg flot (0 — bez, np. przed odczytem migawki zapisu);
 * `opts.lastSystemId` — ostatnio opuszczony układ (zapis, powrót).
 */
export function createZoneState(sector, opts = {}) {
  const fleets = createFleets(sector);
  const state = {
    sector,
    fleets,
    exploration: createExploration(sector),
    ship: createShip(0, 0, 0),
    clock: 0,
    /** Cel trasy („WYZNACZ KURS”): { targetId } albo null. */
    route: null,
    /** Autopilot: { x, y, system (indeks albo −1), corner (−1) } albo null. */
    autopilot: null,
    /** Wejście lotu (wypełnia klej z akcji; autopilot nadpisuje, gdy gracz nie steruje). */
    input: { thrust: 0, turn: 0, burn: false },
    player: { x: 0, y: 0, sensorMul: 1, active: false },
    near: { index: -1, dist: 0 },
    /**
     * Okrąg układu przy statku (granica w strefie): { index, corner (−1 — punktów skoku już nie ma), dist (od okręgu
     * [ly]), angle } — `jumpActive`: statek najwyżej `ZONE.jumpCapture` od okręgu znanego układu (HUD).
     */
    jump: { index: -1, corner: -1, dist: 0, angle: 0 },
    jumpActive: false,
    /** Wlot do okręgu układu w tym kroku: { index, angle, heading } albo null (kontroler rusza przylot). */
    crossing: null,
    _crossOut: { index: -1, angle: 0, heading: 0 },
    lastSystemId: opts.lastSystemId || 'sol',
    lastEventSeq: fleets.eventSeq,
    log: [],
    /** Pościg bandy za graczem: { fleet (indeks), name, dist, eta } albo null. */
    pursuit: null,
    _pursuit: { fleet: -1, name: '', dist: 0, eta: 0 },
    /**
     * Przechwycenia do obsłużenia (etap 2 — bitwa): KOLEJKA { fleetId, initiator } — czekają do końca trwającego
     * przejścia, pierwsza banda dostaje bitwę, reszta odpada jawnie (dziennik; `zoneMode.js`).
     */
    encounters: [],
    /**
     * Spotkania flot (rozmowa — src/game/zone/zoneContact.js): znaczniki informacji z rozmów na mapie
     * { x, y, label, kind, t } i chwila ostatniego pytania floty o wieści (id → zegar strefy). Nie w zapisie.
     */
    contactMarks: [],
    contactAsked: {},
    scanCd: 0,
    /** Fala skanu aktywnego: { t (zegar strefy startu albo −1), x, y }. */
    scanPulse: { t: -1, x: 0, y: 0 },
    _expEvents: [],
  };
  const runUp = opts.runUp ?? ZONE_STATE.runUp;
  if (runUp > 0) advanceZoneClock(state, runUp);
  return state;
}

/**
 * Przeskok zegara strefy o `seconds` (floty bez gracza): D10 — do `fastForwardLimit` krok stały 0,1 s, dłużej krok 1 s
 * (reszta < 1 s — krokiem stałym). Zdarzenia z przeskoku nie trafiają do dziennika. Zwraca liczbę sekund.
 */
export function advanceZoneClock(state, seconds) {
  const s = Number(seconds);
  if (!(s > 0)) return 0;
  const { fleets, sector } = state;
  let rest = s;
  if (s > ZONE_STATE.fastForwardLimit) rest = advanceFleetsCoarse(fleets, sector, s, null, ZONE_STATE.coarseTick);
  if (rest > 0) advanceFleets(fleets, sector, rest, null);
  state.clock += s;
  state.lastEventSeq = fleets.eventSeq;
  return s;
}

/** Nazwa układu na poziomie wiedzy gracza (ukryty — 'nieznany', gwiazda — katalog, od skanu — nazwa). */
export function zoneSystemName(state, index) {
  const s = state.sector.systems[index];
  if (!s) return '—';
  const lv = state.exploration.level[index];
  if (lv >= EXPLORE.SCANNED) return s.name;
  if (lv === EXPLORE.SEEN) return s.catalog;
  return 'nieznany';
}

/** Dopisuje linię do dziennika strefy (zegar strefy). */
export function zoneLog(state, text, cls = '') {
  state.log.push({ t: state.clock, text, cls });
  if (state.log.length > ZONE_STATE.logCap) state.log.shift();
}

/**
 * Autopilot do punktu (regulator kursu z tłumieniem `omega`): pisze `input` (thrust, turn, burn) i zwraca true,
 * gdy statek doszedł do punktu (prędkość ~0).
 */
export function applyZoneAutopilot(ship, ap, input) {
  const dx = ap.x - ship.x;
  const dy = ap.y - ship.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  let diff = Math.atan2(dy, dx) - ship.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const wMax = Math.max(0.05, turnRateAt(ship.speed));
  input.turn = Math.max(-1, Math.min(1, (1.2 * diff - 0.45 * ship.omega) / wMax));
  const brakeDist = (ship.speed * ship.speed) / (2 * SECTOR_FLIGHT.brake) + 0.03;
  if (d < brakeDist) input.thrust = -1;
  else input.thrust = Math.abs(diff) < 0.8 ? 1 : 0;
  input.burn = !!(input.burn || (ap.burn && d > 2));
  return d < ZONE_STATE.apDoneDist && ship.speed < ZONE_STATE.apDoneSpeed;
}

/**
 * Punkt autopilota przy układzie `index` (T, PPM): na kierunku od gwiazdy ku statkowi, `apBoundaryIn` × promień okręgu
 * — w środku okręgu, więc lot przecina granicę w ruchu i przylot rusza sam (`state.crossing`) → `out` { x, y, angle }.
 */
export function boundaryApproachPoint(sector, index, x, y, out = { x: 0, y: 0, angle: 0 }) {
  const sys = sector.systems[index];
  const dx = x - sys.x;
  const dy = y - sys.y;
  const a = dx * dx + dy * dy > 1e-12 ? Math.atan2(dy, dx) : 0;
  const r = ZONE.jumpRadius * ZONE_STATE.apBoundaryIn;
  out.x = sys.x + Math.cos(a) * r;
  out.y = sys.y + Math.sin(a) * r;
  out.angle = a;
  return out;
}

/** Autopilot do okręgu układu `index` (wejście do układu — przylot rusza przy przekroczeniu okręgu). */
export function setZoneAutopilotSystem(state, index, burn = false) {
  const sys = state.sector.systems[index];
  if (!sys) { state.autopilot = null; return null; }
  const p = boundaryApproachPoint(state.sector, index, state.ship.x, state.ship.y);
  state.autopilot = { x: p.x, y: p.y, system: index, corner: -1, burn: !!burn };
  return state.autopilot;
}

/** Autopilot do punktu strefy (PPM w pustą przestrzeń). */
export function setZoneAutopilotPoint(state, x, y) {
  state.autopilot = { x, y, system: -1, corner: -1, burn: false };
  return state.autopilot;
}

/**
 * Krok strefy o `dt` [s] czasu gry: w strefie (`inZone`) lot, eksploracja i punkt skoku; zawsze zegar strefy i floty
 * (na żywo — poza strefą `player.active = false`), zdarzenia flot. `manual` — gracz steruje sam (autopilot puszcza).
 */
export function stepZone(state, dt, inZone, manual = false) {
  if (!(dt > 0)) return;
  const { sector, ship, player, fleets } = state;
  if (inZone) {
    const input = state.input;
    if (manual) state.autopilot = null;
    else if (state.autopilot && applyZoneAutopilot(ship, state.autopilot, input)) {
      zoneLog(state, state.autopilot.system >= 0 ? `Autopilot: ${zoneSystemName(state, state.autopilot.system)}` : 'Autopilot: na miejscu');
      state.autopilot = null;
      input.thrust = 0;
      input.turn = 0;
    }
    stepShip(ship, input, dt, sector, state.clock);
    player.x = ship.x;
    player.y = ship.y;
    player.sensorMul = ship.zone.sensorMul;
    player.active = true;
    const evs = state._expEvents;
    evs.length = 0;
    if (updateExploration(state.exploration, sector, ship.x, ship.y, ship.zone.sensorMul, dt, evs)) {
      for (const ev of evs) logExploration(state, ev);
    }
    nearestSystem(sector, ship.x, ship.y, state.near);
    // granica układu w strefie: okrąg `jumpRadius` najbliższego układu; znany (co najmniej SEEN) — HUD przy okręgu i
    // wlot do środka (`crossing` — przylot bez klawisza); nieznany — statek przelatuje
    const ni = state.near.index;
    const known = ni >= 0 && state.exploration.level[ni] >= EXPLORE.SEEN;
    const was = state.jumpActive ? state.jump.index : -1;
    state.jumpActive = known && state.near.dist <= ZONE.jumpRadius + ZONE.jumpCapture;
    if (state.jumpActive) {
      const sys = sector.systems[ni];
      state.jump.index = ni;
      state.jump.corner = -1;
      state.jump.dist = state.near.dist - ZONE.jumpRadius;
      state.jump.angle = Math.atan2(ship.y - sys.y, ship.x - sys.x);
      if (was !== ni) zoneLog(state, `Granica układu: ${zoneSystemName(state, ni)}`);
    }
    state.crossing = known ? zoneBoundaryCrossing(sector, ship.x, ship.y, ship.vx, ship.vy, ship.heading, state.near, state._crossOut) : null;
  } else {
    player.active = false;
    state.jumpActive = false;
    state.crossing = null;
  }
  state.clock += dt;
  stepFleets(fleets, sector, dt, player);
  if (state.scanCd > 0) state.scanCd = Math.max(0, state.scanCd - dt);
  readFleetEvents(state, inZone);
  updatePursuit(state, inZone);
}

function logExploration(state, ev) {
  const s = state.sector.systems[ev.index];
  if (ev.level === EXPLORE.SEEN) zoneLog(state, `Wykryto gwiazdę ${s.catalog} (${STAR_CLASSES[s.star]?.label || s.star})`, 'disc');
  else if (ev.level === EXPLORE.SCANNED) zoneLog(state, `Skan: ${s.catalog} = ${s.name} — planet ${s.planets.length}`, 'disc');
  else if (ev.level === EXPLORE.VISITED && s.zone !== 'core') zoneLog(state, `Odwiedzono ${s.name}${s.pirateBase ? ' — kryjówka piratów!' : ''}`, s.pirateBase ? 'hot' : 'disc');
}

/** Zdarzenia flot w zasięgu wiedzy gracza (rdzeń — przekaźniki, dalej czujniki; dotyczące gracza — zawsze). */
function readFleetEvents(state, inZone) {
  const { fleets, sector, ship } = state;
  const relay = sector.options.coreRadius + FLEET_DEFAULTS.relayMargin;
  const sense = SECTOR_FLIGHT.sensorRange * ship.zone.sensorMul;
  for (let i = 0; i < fleets.events.length; i++) {
    const ev = fleets.events[i];
    if (ev.seq <= state.lastEventSeq) continue;
    state.lastEventSeq = ev.seq;
    const aboutPlayer = ev.b === 'gracz';
    const known = aboutPlayer || ev.x * ev.x + ev.y * ev.y < relay * relay
      || (inZone && (ev.x - ship.x) ** 2 + (ev.y - ship.y) ** 2 < sense * sense);
    if (!known) continue;
    zoneLog(state, ev.text, LOG_CLASS[ev.type] || '');
    if (ev.type === 'przechwycenie' && aboutPlayer && inZone && !state.encounters.some((e) => e.fleetId === ev.a)) {
      state.encounters.push({ fleetId: ev.a, initiator: 'pirate' });
    }
  }
}

/** Alarm pościgu: najbliższa banda w trybie HUNT na gracza → { fleet, name, dist, eta } (eta [s], Infinity — ucieczka). */
function updatePursuit(state, inZone) {
  state.pursuit = null;
  if (!inZone) return;
  const { fleets, ship } = state;
  const P = state._pursuit;
  let best = -1;
  let bd = Infinity;
  for (let i = 0; i < fleets.fleets.length; i++) {
    const f = fleets.fleets[i];
    if (f.mode !== FLEET_MODE.HUNT || f.target !== TARGET_PLAYER) continue;
    const d = Math.sqrt((f.x - ship.x) ** 2 + (f.y - ship.y) ** 2);
    if (d < bd) { bd = d; best = i; }
  }
  if (best < 0) return;
  const f = fleets.fleets[best];
  // Prędkość zbliżania: banda w pościgu (× 1,12) minus składowa prędkości Atlasa od bandy.
  const ux = bd > 1e-6 ? (ship.x - f.x) / bd : 0;
  const uy = bd > 1e-6 ? (ship.y - f.y) / bd : 0;
  const closing = FLEET_KINDS[f.kind].speed * 1.12 - (ship.vx * ux + ship.vy * uy);
  P.fleet = best;
  P.name = f.name;
  P.dist = bd;
  P.eta = closing > 0.005 ? Math.max(0, bd - FLEET_DEFAULTS.contact) / closing : Infinity;
  state.pursuit = P;
}

/** Czy gracz widzi flotę (z miejsca `viewer` { x, y } z mnożnikiem czujników `sensorMul`). */
export function zoneFleetVisible(state, f, viewer = state.ship, sensorMul = state.ship.zone.sensorMul) {
  return fleetVisibleToPlayer(f, state.sector, viewer, sensorMul);
}

/** Najbliższa widoczna banda piratów w zasięgu ataku (indeks floty albo −1). */
export function zoneAttackCandidate(state) {
  const { fleets, ship } = state;
  let best = -1;
  let bd = ZONE_STATE.attackRange * ZONE_STATE.attackRange;
  for (let i = 0; i < fleets.fleets.length; i++) {
    const f = fleets.fleets[i];
    if (f.kind !== 'pirate' || f.mode === FLEET_MODE.DOCKED || f.mode === FLEET_MODE.GONE) continue;
    if (!zoneFleetVisible(state, f)) continue;
    const d = (f.x - ship.x) ** 2 + (f.y - ship.y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/**
 * Skan aktywny (X): odsłania ukryte układy w zasięgu czujników × `scanReach` (poziom GWIAZDA) i skanuje do końca te
 * w zasięgu skanu × `scanReach`. Zwraca liczbę zmian albo −1 (skan się ładuje).
 */
export function zoneActiveScan(state) {
  if (state.scanCd > 0) return -1;
  const { sector, ship, exploration: exp } = state;
  state.scanCd = ZONE_STATE.scanCooldown;
  state.scanPulse.t = state.clock;
  state.scanPulse.x = ship.x;
  state.scanPulse.y = ship.y;
  const sense = SECTOR_FLIGHT.sensorRange * ship.zone.sensorMul * ZONE_STATE.scanReach;
  const scan = SECTOR_FLIGHT.scanRange * Math.max(0.35, ship.zone.sensorMul) * ZONE_STATE.scanReach;
  let changes = 0;
  for (let i = 0; i < sector.systems.length; i++) {
    const s = sector.systems[i];
    const lv = exp.level[i];
    if (lv >= EXPLORE.SCANNED) continue;
    const d = Math.sqrt((s.x - ship.x) ** 2 + (s.y - ship.y) ** 2);
    let next = lv;
    if (lv === EXPLORE.HIDDEN && d <= sense * (1 - 0.5 * s.nebulaDensity)) next = EXPLORE.SEEN;
    if (next >= EXPLORE.SEEN && d <= scan) next = EXPLORE.SCANNED;
    if (next !== lv) {
      revealSystem(exp, i, next);
      changes++;
      logExploration(state, { index: i, level: next });
    }
  }
  if (!changes) zoneLog(state, 'Skan aktywny: nic nowego w zasięgu');
  return changes;
}

/** Najbliższy układ rdzenia z właścicielem (tankowanie) do (x, y) → { index, dist }. */
export function nearestRefuel(sector, x, y, out = { index: -1, dist: Infinity }) {
  out.index = -1;
  out.dist = Infinity;
  for (const i of sector.core) {
    const s = sector.systems[i];
    if (!systemRefuels(s)) continue;
    const d = Math.sqrt((s.x - x) ** 2 + (s.y - y) ** 2);
    if (d < out.dist) { out.dist = d; out.index = i; }
  }
  return out;
}

/** Układ, w którym przylot napełnia bak: rdzeń z właścicielem (SPEC: „układ rdzenia (układ z właścicielem)”). */
export function systemRefuels(sys) {
  return !!sys && sys.zone === 'core' && !!sys.faction;
}

/**
 * Trasa do układu `index` z (x, y) przy paliwie `fuel`: odległość, czas (przelot / nurt), paliwo, wystarczy,
 * BEZ POWROTU (po dolocie do układu bez tankowania reszta paliwa nie starczy do najbliższego układu z tankowaniem).
 * `out` — obiekt do wypełnienia (bez alokacji).
 */
const _refuel = { index: -1, dist: Infinity };
export function zoneRouteInfo(sector, x, y, fuel, index, out = null) {
  const s = sector.systems[index];
  if (!s) return null;
  const dist = Math.max(0, Math.sqrt((s.x - x) ** 2 + (s.y - y) ** 2) - ZONE.jumpRadius);
  const need = fuelForDistance(dist);
  const enough = need <= fuel + 1e-9;
  let noReturn = false;
  let back = 0;
  if (!systemRefuels(s)) {
    const r = nearestRefuel(sector, s.x, s.y, _refuel);
    back = r.index >= 0 ? fuelForDistance(Math.max(0, r.dist - ZONE.jumpRadius)) : Infinity;
    noReturn = fuel - need < back;
  }
  // `out` — obiekt wołającego (HUD co klatkę bez alokacji); bez niego — nowy wynik
  const o = out || {};
  o.index = index; o.id = s.id; o.dist = dist; o.time = timeForDistance(dist); o.timeBurn = timeForDistance(dist, true);
  o.fuel = need; o.enough = enough; o.noReturn = noReturn; o.back = back;
  return o;
}

/** „WYZNACZ KURS”: cel trasy (id układu) albo null. */
export function setZoneRoute(state, targetId) {
  const idx = targetId == null ? -1 : state.sector.indexOf.get(targetId);
  state.route = idx >= 0 && idx !== undefined ? { targetId } : null;
  return state.route;
}

/** Indeks układu celu trasy albo −1. */
export function zoneRouteIndex(state) {
  if (!state.route) return -1;
  const i = state.sector.indexOf.get(state.route.targetId);
  return i === undefined ? -1 : i;
}

/**
 * Wylot z układu `systemId` przez granicę pod kątem θ (`theta` — położenie Atlasa wokół gwiazdy, osie gry; `heading` —
 * kurs Atlasa): statek strefy za okręgiem (`zoneExitAtAngle`: gwiazda + (jumpRadius + exitOffset) · (cos θ, sin θ)),
 * kurs Atlasa (odbity na zewnątrz, gdy prowadził do środka), prędkość przelotowa i napęd 1 (SPEC P1, faza `hold`).
 * Zwraca { system, x, y, heading, angle } albo null.
 */
export function departIntoZone(state, systemId, theta, heading = null) {
  const sys = state.sector.byId.get(systemId);
  const th = Number.isFinite(theta) ? theta : cornerAngle(0);
  const p = zoneExitAtAngle(sys, th, Number.isFinite(heading) ? heading : th);
  if (!p) return null;
  const e = { system: sys.id, x: p.x, y: p.y, heading: p.heading, angle: th };
  const ship = state.ship;
  const v = SECTOR_FLIGHT.cruise;
  ship.x = e.x;
  ship.y = e.y;
  ship.heading = e.heading;
  ship.vx = Math.cos(e.heading) * v;
  ship.vy = Math.sin(e.heading) * v;
  ship.omega = 0;
  ship.drive = 1;
  ship.slide = 0;
  ship.speed = v;
  state.lastSystemId = e.system;
  state.autopilot = null;
  state.player.x = e.x;
  state.player.y = e.y;
  state.player.active = true;
  const i = state.sector.indexOf.get(e.system);
  if (i !== undefined) revealSystem(state.exploration, i, EXPLORE.VISITED);
  return e;
}

/**
 * Przylot do układu `index` (SPEC P2, faza `hold`): eksploracja ODWIEDZONY, pełny bak w układzie rdzenia z
 * właścicielem, gracz poza strefą. Zwraca { first (pierwszy przylot), refueled }.
 */
export function arriveInSystem(state, index) {
  const s = state.sector.systems[index];
  if (!s) return null;
  const first = state.exploration.level[index] < EXPLORE.VISITED;
  revealSystem(state.exploration, index, EXPLORE.VISITED);
  const refueled = systemRefuels(s) && state.ship.fuel < SECTOR_FLIGHT.fuelMax;
  if (systemRefuels(s)) state.ship.fuel = SECTOR_FLIGHT.fuelMax;
  const ship = state.ship;
  ship.vx = 0; ship.vy = 0; ship.omega = 0; ship.drive = 0; ship.speed = 0; ship.slide = 0;
  state.lastSystemId = s.id;
  state.autopilot = null;
  state.player.active = false;
  state.jumpActive = false;
  state.crossing = null;
  state.pursuit = null;
  // cel trasy osiągnięty — kurs zdjęty (HUD układu nie wskazuje rogu ku układowi, w którym gracz już jest)
  const routeDone = !!state.route && state.route.targetId === s.id;
  if (routeDone) state.route = null;
  return { first, refueled, routeDone };
}

/**
 * Miejsce statku strefy przy układzie (podgląd mapy z układu, zapis `system`): za okręgiem pod kątem θ (kąt wejścia
 * albo położenia Atlasa wokół gwiazdy; brak — kąt rogu NE), kurs od gwiazdy.
 */
export function placeShipAtSystem(state, index, theta = null) {
  const s = state.sector.systems[index];
  if (!s) return;
  const th = Number.isFinite(theta) ? theta : cornerAngle(0);
  const p = zoneExitAtAngle(s, th, th);
  state.ship.x = p.x;
  state.ship.y = p.y;
  state.ship.heading = p.heading;
  state.player.x = state.ship.x;
  state.player.y = state.ship.y;
}
