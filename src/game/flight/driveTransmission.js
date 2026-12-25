// Player drive modes and travel transmission. Gameplay stays in the 2D flight loop.
//
// JEDNA TABELA LOTU (decyzja użytkownika 2026-10-01): kadłub gracza z wpisem w SHIP_FLIGHT_SPECS
// (src/data/shipFlightSpecs.js) lata w trybie bojowym DOKŁADNIE liczbami tej tabeli — tymi samymi co NPC:
// limit prędkości, przyspieszenie, hamowanie, strafe, prędkość i przyspieszenie obrotu. Fizyka gracza
// dalej idzie przez dysze (thrusterModel.js), więc mnożniki ciągu bocznego i momentu KALIBRUJE się
// do tabeli na prawdziwym układzie dysz kadłuba (`calibrateDriveToShip`, sonda z headingControl.js).
// Dawne mnożniki klas (HULL_DRIVE_PROFILES: fregata 4800 j/s, Atlas 10 000 j/s) zostają tylko dla
// kadłubów bez wpisu (megafrachtowiec) i trybu podróżnego. Tryb manewrowy = ułamek limitu bojowego
// z mocniejszymi dyszami bocznymi (dokowanie).

import { SHIP_PHYSICS } from './thrusterModel.js';
import { resolveShipTurnCapability, thrusterGeometrySignature } from './headingControl.js';
import { playerFlightSpec } from '../../data/shipFlightSpecs.js';
import { BOOST_DRIVE } from '../../data/driveModes.js';

const freezeGears = (values) => Object.freeze(values.map((maxSpeed, index) => Object.freeze({
  maxSpeed,
  accelerationScale: Math.max(0.5, 1 - index * 0.06),
  colorTempK: Math.round(6500 + index * (11500 / Math.max(1, values.length - 1)))
})));

export const DRIVE_MODES = Object.freeze({
  combat: Object.freeze({
    id: 'combat',
    label: 'BOJOWY',
    gears: freezeGears([3000]),
    accelerationScale: 2.2,
    sideForceScale: 1.6,
    turnAccelerationScale: 1.0,
    maxTurnSpeedScale: 1.0,
    linearFriction: 0.99935,
    governorDeceleration: 4200
  }),
  maneuver: Object.freeze({
    id: 'maneuver',
    label: 'MANEWROWY',
    gears: freezeGears([400]),
    accelerationScale: 1.65,
    sideForceScale: 3.5,
    turnAccelerationScale: 1.85,
    maxTurnSpeedScale: 1.55,
    linearFriction: 0.9989,
    governorDeceleration: 5200
  }),
  travel: Object.freeze({
    id: 'travel',
    label: 'PODRÓŻ',
    gears: freezeGears([2500, 4500, 7000, 9500, 12000, 14500, 17000, 20000]),
    accelerationScale: 0.72,
    sideForceScale: 0.9,
    turnAccelerationScale: 0.58,
    maxTurnSpeedScale: 0.58,
    linearFriction: 0.99982,
    governorDeceleration: 2600
  })
});

export const DRIVE_MODE_ORDER = Object.freeze(['combat', 'maneuver', 'travel']);

const DEFAULT_HULL_DRIVE_CONFIG = Object.freeze({
  defaultMode: 'combat',
  availableModes: DRIVE_MODE_ORDER,
  defaultAuto: false,
  maxSpeed: Object.freeze({})
});

// Tryby napędu są wyposażeniem kadłuba, a nie globalną cechą wszystkich
// statków. Atlas ma napęd bojowy i manewrowy (liczby z tabeli lotu — do 2026-10-01
// miał własny limit 10 000 j/s), natomiast Bertha — w danych gry nadal nazywana
// megafreighterem — używa napędu podróżnego jako podstawowego i nie ma napędu bojowego.
export const HULL_DRIVE_CONFIGS = Object.freeze({
  atlas: Object.freeze({
    defaultMode: 'combat',
    availableModes: Object.freeze(['combat', 'maneuver']),
    defaultAuto: false,
    maxSpeed: Object.freeze({})
  }),
  // Superkapitały: te same tryby co Atlas, własne wiersze tabeli lotu.
  augusta: Object.freeze({
    defaultMode: 'combat',
    availableModes: Object.freeze(['combat', 'maneuver']),
    defaultAuto: false,
    maxSpeed: Object.freeze({})
  }),
  olimp: Object.freeze({
    defaultMode: 'combat',
    availableModes: Object.freeze(['combat', 'maneuver']),
    defaultAuto: false,
    maxSpeed: Object.freeze({})
  }),
  megafreighter: Object.freeze({
    defaultMode: 'travel',
    availableModes: Object.freeze(['travel', 'maneuver']),
    defaultAuto: true,
    maxSpeed: Object.freeze({})
  })
});

// Limity bazowe należą do supercapitala. Mniejsze kadłuby dostają większą
// obwiednię prędkości i wyraźnie mocniejsze sterowanie, ale nadal korzystają z
// tego samego modelu fizyki i governora.
export const HULL_DRIVE_PROFILES = Object.freeze({
  fighter: Object.freeze({
    speedScale: Object.freeze({ combat: 1.8, maneuver: 3.0, travel: 1.15 }),
    mainForceScale: 1.25,
    sideForceScale: 1.35,
    turnAccelerationScale: 1.25,
    maxTurnSpeedScale: 1.15,
    governorScale: 1.15,
    dragScale: 1.35
  }),
  frigate: Object.freeze({
    speedScale: Object.freeze({ combat: 1.6, maneuver: 2.25, travel: 1.1 }),
    mainForceScale: 1.05,
    sideForceScale: 1.15,
    turnAccelerationScale: 1.1,
    maxTurnSpeedScale: 0.72,
    governorScale: 1.0,
    dragScale: 1.2
  }),
  destroyer: Object.freeze({
    speedScale: Object.freeze({ combat: 1.4, maneuver: 1.75, travel: 1.02 }),
    mainForceScale: 0.82,
    sideForceScale: 0.78,
    turnAccelerationScale: 0.78,
    maxTurnSpeedScale: 0.58,
    governorScale: 0.78,
    dragScale: 0.95
  }),
  battleship: Object.freeze({
    speedScale: Object.freeze({ combat: 1.2, maneuver: 1.3, travel: 0.92 }),
    mainForceScale: 0.58,
    sideForceScale: 0.5,
    turnAccelerationScale: 0.5,
    maxTurnSpeedScale: 0.42,
    governorScale: 0.55,
    dragScale: 0.72
  }),
  carrier: Object.freeze({
    speedScale: Object.freeze({ combat: 1.0, maneuver: 1.0, travel: 0.82 }),
    mainForceScale: 0.4,
    sideForceScale: 0.34,
    turnAccelerationScale: 0.32,
    maxTurnSpeedScale: 0.3,
    governorScale: 0.4,
    dragScale: 0.62
  }),
  megafreighter: Object.freeze({
    speedScale: Object.freeze({ combat: 0.92, maneuver: 0.95, travel: 0.72 }),
    mainForceScale: 0.48,
    sideForceScale: 0.78,
    turnAccelerationScale: 0.9,
    maxTurnSpeedScale: 0.7,
    governorScale: 0.44,
    dragScale: 0.62
  }),
  supercapital: Object.freeze({
    speedScale: Object.freeze({ combat: 1.0, maneuver: 1.0, travel: 0.75 }),
    mainForceScale: 0.3,
    sideForceScale: 0.26,
    turnAccelerationScale: 0.24,
    maxTurnSpeedScale: 0.22,
    governorScale: 0.32,
    dragScale: 0.55
  })
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));
const DEG = Math.PI / 180;

// --- tabela lotu (kadłuby z wpisem w SHIP_FLIGHT_SPECS) ---
// Ciąg główny rośnie z obrotami rdzenia (spool 0,46–1,15): tabelowe przyspieszenie przypada
// na ten poziom obrotów, pełne obroty dają niewielki zapas.
const SPEC_SPOOL_REF = 0.95;
// Tryb manewrowy względem bojowego.
const SPEC_MANEUVER = Object.freeze({ speed: 0.5, minSpeed: 120, accel: 0.8, side: 1.6, turnAccel: 1.35, turnRate: 1.2 });
// Hamowanie napędu po przekroczeniu limitu (zmiana trybu) względem tabelowego.
const SPEC_GOVERNOR_DECEL = 2;

function specSpeedLimit(spec, modeId) {
  return modeId === 'maneuver'
    ? Math.max(SPEC_MANEUVER.minSpeed, spec.maxSpeed * SPEC_MANEUVER.speed)
    : spec.maxSpeed;
}

function usesFlightSpec(state, modeId) {
  return !!state.flightSpec && (modeId === 'combat' || modeId === 'maneuver');
}

const RPM_LOAD_LEAD = Object.freeze({
  combat: 0.36,
  maneuver: 0.3,
  travel: 0.22
});

export const DRIVE_RPM_MAX = 8000;
export const TRAVEL_SHIFT_RPM = Object.freeze({
  cueStart: 6200,
  greenFull: 6400,
  ideal: 6500,
  redBlendStart: 6550,
  late: 6700
});

const rpmRatio = rpm => rpm / DRIVE_RPM_MAX;

function smoothstep01(value) {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function updateMainForceScale(state) {
  // Ciąg jest celowo słabszy zanim rdzeń napędu wejdzie na obroty. Przy
  // pełnym RPM dostępny jest niewielki zapas ponad nominalną moc silnika.
  state.spoolForceMultiplier = 0.46 + smoothstep01(state.rpm) * 0.69;
  state.mainForceScale = state.baseMainForceScale * state.spoolForceMultiplier * (Number(state.stanceThrust) || 1);
}

function updateShiftCue(state) {
  if (state.mode !== 'travel' || state.gear >= state.gearCount) {
    state.shiftCueIntensity = 0;
    state.shiftCueDanger = 0;
    return;
  }

  state.shiftCueIntensity = smoothstep01(
    (state.rpm - rpmRatio(TRAVEL_SHIFT_RPM.cueStart))
      / rpmRatio(TRAVEL_SHIFT_RPM.greenFull - TRAVEL_SHIFT_RPM.cueStart)
  );
  state.shiftCueDanger = smoothstep01(
    (state.rpm - rpmRatio(TRAVEL_SHIFT_RPM.redBlendStart))
      / rpmRatio(TRAVEL_SHIFT_RPM.late - TRAVEL_SHIFT_RPM.redBlendStart)
  );
}

function resolveMode(modeId) {
  return DRIVE_MODES[modeId] || DRIVE_MODES.combat;
}

function normalizeDriveHullId(hullClass) {
  const key = String(hullClass || '').toLowerCase();
  if (key.includes('megafreighter') || key.includes('bertha')) return 'megafreighter';
  // Flagowiec gracza (okręt startowy od 2026-12-02) — tryby napędu Atlasa.
  if (key === 'atlas' || key === 'flagship') return 'atlas';
  return key;
}

function resolveHullDriveConfig(hullId) {
  return HULL_DRIVE_CONFIGS[normalizeDriveHullId(hullId)] || DEFAULT_HULL_DRIVE_CONFIG;
}

function getConfiguredModeSpeedScale(hullId, hullClass, modeId) {
  const config = resolveHullDriveConfig(hullId);
  const override = Number(config.maxSpeed?.[modeId]);
  const mode = resolveMode(modeId);
  const baseMax = Number(mode.gears.at(-1)?.maxSpeed) || 1;
  if (override > 0) return override / baseMax;
  return getModeSpeedScale(hullClass, modeId);
}

function syncHullDriveConfig(state) {
  const config = resolveHullDriveConfig(state.hullId);
  state.availableModes = config.availableModes;
  state.defaultMode = config.defaultMode;
  state.defaultAuto = config.defaultAuto;
  // Tabela lotu tylko dla kadłubów z napędem bojowym (megafrachtowiec lata skrzynią podróżną).
  const spec = config.availableModes.includes('combat') ? playerFlightSpec(state.hullId) : null;
  if ((state.flightSpec?.id || null) !== (spec?.id || null)) state.calib = null;
  state.flightSpec = spec;
  state.modeMaxSpeeds = state.modeMaxSpeeds || {};
  for (const modeId of DRIVE_MODE_ORDER) {
    const mode = DRIVE_MODES[modeId];
    state.modeMaxSpeeds[modeId] = usesFlightSpec(state, modeId)
      ? specSpeedLimit(spec, modeId)
      : mode.gears.at(-1).maxSpeed * getConfiguredModeSpeedScale(state.hullId, state.hullClass, modeId);
  }
  return config;
}

function resolveInitialMode(hullId, modeId) {
  const config = resolveHullDriveConfig(hullId);
  const requested = DRIVE_MODES[modeId]?.id;
  return requested && config.availableModes.includes(requested)
    ? requested
    : config.defaultMode;
}

export function normalizeDriveHullClass(hullClass) {
  const key = String(hullClass || '').toLowerCase();
  if (key.includes('megafreighter') || key.includes('bertha')) return 'megafreighter';
  if (key.includes('fighter') || key.includes('interceptor')) return 'fighter';
  if (key.includes('frigate')) return 'frigate';
  if (key.includes('destroyer')) return 'destroyer';
  if (key.includes('battleship')) return 'battleship';
  if (key.includes('carrier')) return 'carrier';
  if (key === 'capital') return 'carrier';
  return 'supercapital';
}

function resolveHullProfile(hullClass) {
  return HULL_DRIVE_PROFILES[normalizeDriveHullClass(hullClass)] || HULL_DRIVE_PROFILES.supercapital;
}

function getModeSpeedScale(hullClass, modeId) {
  const profile = resolveHullProfile(hullClass);
  return Math.max(0.1, Number(profile.speedScale?.[modeId]) || 1);
}

function selectTravelGearForSpeed(speed, hullClass, hullId = hullClass) {
  const gears = DRIVE_MODES.travel.gears;
  const safeSpeed = Math.max(0, Number(speed) || 0);
  const speedScale = getConfiguredModeSpeedScale(hullId, hullClass, 'travel');
  for (let i = 0; i < gears.length; i++) {
    if (safeSpeed <= gears[i].maxSpeed * speedScale * 0.92) return i + 1;
  }
  return gears.length;
}

function syncDerivedState(state, speed = 0) {
  const mode = resolveMode(state.mode);
  const hullProfile = resolveHullProfile(state.hullClass);
  const speedScale = getConfiguredModeSpeedScale(state.hullId, state.hullClass, mode.id);
  const gearIndex = clamp((state.gear | 0) - 1, 0, mode.gears.length - 1);
  const gear = mode.gears[gearIndex];
  const previousMax = gearIndex > 0 ? mode.gears[gearIndex - 1].maxSpeed * speedScale : 0;
  const gearMaxSpeed = gear.maxSpeed * speedScale;
  const rpmFloor = previousMax * 0.62;
  const rpmSpan = Math.max(1, gearMaxSpeed - rpmFloor);

  state.gear = gearIndex + 1;
  state.gearCount = mode.gears.length;
  if (usesFlightSpec(state, mode.id)) return syncSpecDerivedState(state, mode, hullProfile, speed);
  state.brakeAccel = 0;
  state.brakeTurnAccel = 0;
  state.speedLimit = gearMaxSpeed;
  state.modeMaxSpeed = mode.gears[mode.gears.length - 1].maxSpeed * speedScale;
  state.speedRpm = clamp(((Number(speed) || 0) - rpmFloor) / rpmSpan, 0, 1);
  state.rpmTarget = clamp(
    state.speedRpm + state.throttle * (RPM_LOAD_LEAD[mode.id] || 0.3),
    0,
    1
  );
  state.engineColorTempK = gear.colorTempK;
  state.baseMainForceScale = mode.accelerationScale * gear.accelerationScale * hullProfile.mainForceScale;
  updateMainForceScale(state);
  state.sideForceScale = mode.sideForceScale * hullProfile.sideForceScale;
  state.turnAccelerationScale = mode.turnAccelerationScale * hullProfile.turnAccelerationScale;
  state.maxTurnSpeedScale = mode.maxTurnSpeedScale * hullProfile.maxTurnSpeedScale;
  state.linearFriction = 1 - ((1 - mode.linearFriction) * hullProfile.dragScale);
  state.governorDeceleration = mode.governorDeceleration * hullProfile.governorScale;
  return state;
}

// Tryb bojowy / manewrowy kadłuba z tabeli lotu: limit, ciąg, hamowanie i obrót z SHIP_FLIGHT_SPECS.
// Mnożniki dysz bocznych i momentu pochodzą z kalibracji na układzie dysz (calibrateDriveToShip);
// przed nią — dawne mnożniki klasy (okręt jeszcze bez sprite'a i dysz).
function syncSpecDerivedState(state, mode, hullProfile, speed) {
  const spec = state.flightSpec;
  const man = mode.id === 'maneuver';
  const limit = specSpeedLimit(spec, mode.id);
  state.speedLimit = limit;
  state.modeMaxSpeed = limit;
  state.speedRpm = clamp((Number(speed) || 0) / Math.max(1, limit), 0, 1);
  state.rpmTarget = clamp(state.speedRpm + state.throttle * (RPM_LOAD_LEAD[mode.id] || 0.3), 0, 1);
  state.engineColorTempK = mode.gears[0].colorTempK;
  const accel = spec.accel * (man ? SPEC_MANEUVER.accel : 1);
  state.baseMainForceScale = accel / (Math.max(1, SHIP_PHYSICS.SPEED) * SPEC_SPOOL_REF);
  updateMainForceScale(state);
  const calib = state.calib;
  const side = calib ? calib.sideForceScale : mode.sideForceScale * hullProfile.sideForceScale;
  const turn = calib ? calib.turnAccelerationScale : mode.turnAccelerationScale * hullProfile.turnAccelerationScale;
  state.sideForceScale = side * (calib && man ? SPEC_MANEUVER.side : 1);
  state.turnAccelerationScale = turn * (calib && man ? SPEC_MANEUVER.turnAccel : 1);
  state.maxTurnSpeedScale = (spec.turnRate * DEG / Math.max(0.05, SHIP_PHYSICS.MAX_TURN_SPEED))
    * (man ? SPEC_MANEUVER.turnRate : 1);
  state.linearFriction = 1 - ((1 - mode.linearFriction) * hullProfile.dragScale);
  state.governorDeceleration = spec.decel * SPEC_GOVERNOR_DECEL;
  // Hamulec (S, tłumik, autopilot): tabelowe hamowanie zamiast dawnych tysięcy j/s²; obrót gaśnie
  // z tabelowym przyspieszeniem kątowym (physicsStep w index.html).
  state.brakeAccel = spec.decel;
  state.brakeTurnAccel = spec.turnAccel * DEG * 1.5;
  return state;
}

function calibrationKey(state, ship) {
  return `${state.hullId}|${state.flightSpec.id}|${thrusterGeometrySignature(ship)}|${SHIP_PHYSICS.SPEED}`;
}

/**
 * Kalibruje mnożniki dysz do tabeli lotu na PRAWDZIWYM układzie dysz statku: ciąg boczny tak, by strafe
 * dawał spec.strafeAccel, moment tak, by obrót miał spec.turnAccel (dyszami bocznymi, a kadłub bez nich —
 * odchyleniem głównych, jak wybiera resolveShipTurnCapability). Tania: liczy tylko po zmianie kadłuba
 * albo układu dysz (klucz). Zwraca true, gdy przeliczyła.
 */
export function calibrateDriveToShip(state, ship, speed = 0) {
  const spec = state?.flightSpec;
  if (!spec || !ship?.visual) return false;
  const key = calibrationKey(state, ship);
  if (state.calib && state.calib.key === key) return false;
  const probeDrive = { sideForceScale: 1, mainForceScale: 1, shiftBoostMultiplier: 1, turnAccelerationScale: 1, maxTurnSpeedScale: 1 };
  const raw = resolveShipTurnCapability(ship, probeDrive, { mainAssist: 'auto', intact: true }, {});
  const side = raw.strafeAccel > 1 ? clamp(spec.strafeAccel / raw.strafeAccel, 0.02, 12) : 1;
  probeDrive.sideForceScale = side;
  probeDrive.mainForceScale = spec.accel / Math.max(1, SHIP_PHYSICS.SPEED);
  const cap = resolveShipTurnCapability(ship, probeDrive, { mainAssist: 'auto', intact: true }, {});
  const turn = cap.accel > 1e-6 ? clamp((spec.turnAccel * DEG) / cap.accel, 0.01, 80) : 1;
  state.calib = { key, sideForceScale: side, turnAccelerationScale: turn };
  syncDerivedState(state, speed);
  return true;
}

export function createDriveTransmission(options = {}) {
  const hullId = normalizeDriveHullId(options.hullClass);
  const hullClass = normalizeDriveHullClass(options.hullClass);
  const hullConfig = resolveHullDriveConfig(hullId);
  const mode = resolveInitialMode(hullId, options.mode);
  const state = {
    mode,
    hullId,
    hullClass,
    availableModes: hullConfig.availableModes,
    defaultMode: hullConfig.defaultMode,
    defaultAuto: hullConfig.defaultAuto,
    modeMaxSpeeds: {},
    auto: options.auto == null ? hullConfig.defaultAuto : !!options.auto,
    gear: 1,
    gearCount: 1,
    speedLimit: 0,
    modeMaxSpeed: 0,
    rpm: 0,
    rpmTarget: 0,
    speedRpm: 0,
    throttle: clamp(options.throttle, 0, 1),
    engineColorTempK: 8000,
    baseMainForceScale: 1,
    spoolForceMultiplier: 0.46,
    mainForceScale: 1,
    sideForceScale: 1.6,
    turnAccelerationScale: 1,
    maxTurnSpeedScale: 1,
    linearFriction: 0.999,
    governorDeceleration: 3000,
    shiftBoostTimer: 0,
    shiftBoostDuration: 0.82,
    shiftBoostMultiplier: 1,
    shiftCooldown: 0,
    lastShiftQuality: 'none',
    shiftSerial: 0,
    shiftCueIntensity: 0,
    shiftCueDanger: 0,
    // Tabela lotu kadłuba (albo null), kalibracja dysz do niej, hamulec z tabeli.
    flightSpec: null,
    calib: null,
    brakeAccel: 0,
    brakeTurnAccel: 0,
    // Zryw (system okrętu F, src/game/flight/ramBurn.js): limit prędkości na czas zrywu
    // i hamowanie napędu przy powrocie do limitu trybu.
    burnLimit: 0,
    burnBrake: 0,
    // Dopalacz (Shift, 2026-10-05): limit prędkości na czas dopalacza (driveBoostSpeed), 0 = wyłączony;
    // boostHold — ponad limitem dopalacza prędkość nie rośnie (applyDriveSpeedGovernor).
    boostLimit: 0,
    boostHold: 0,
    // Postawa okrętu (src/game/shipModes.js — TARCZE / PRZELOT): mnożnik limitu prędkości regulatora
    // i ciągu głównego. 1 = bojowy.
    stanceLimit: 1,
    stanceThrust: 1
  };
  syncHullDriveConfig(state);
  if (mode === 'travel') state.gear = selectTravelGearForSpeed(options.speed, state.hullClass, state.hullId);
  return syncDerivedState(state, options.speed);
}

export function setDriveHullClass(state, hullClass, speed = 0) {
  if (!state) return false;
  const nextHullId = normalizeDriveHullId(hullClass);
  const nextClass = normalizeDriveHullClass(hullClass);
  const changed = state.hullId !== nextHullId || state.hullClass !== nextClass;
  state.hullId = nextHullId;
  state.hullClass = nextClass;
  const config = syncHullDriveConfig(state);
  if (!config.availableModes.includes(state.mode)) {
    state.mode = config.defaultMode;
    state.auto = config.defaultAuto;
    state.shiftBoostTimer = 0;
    state.shiftBoostMultiplier = 1;
    state.shiftCooldown = 0.18;
    state.lastShiftQuality = 'none';
    state.shiftCueIntensity = 0;
    state.shiftCueDanger = 0;
  }
  state.gear = state.mode === 'travel'
    ? selectTravelGearForSpeed(speed, state.hullClass, state.hullId)
    : 1;
  syncDerivedState(state, speed);
  return changed;
}

export function setDriveMode(state, modeId, speed = 0) {
  if (!state) return false;
  const requested = DRIVE_MODES[modeId]?.id;
  if (!requested || !state.availableModes?.includes(requested)) return false;
  const next = DRIVE_MODES[requested];
  if (state.mode === next.id) return false;
  state.mode = next.id;
  state.gear = next.id === 'travel' ? selectTravelGearForSpeed(speed, state.hullClass, state.hullId) : 1;
  state.shiftBoostTimer = 0;
  state.shiftBoostMultiplier = 1;
  state.shiftCooldown = 0.18;
  state.lastShiftQuality = 'none';
  state.shiftCueIntensity = 0;
  state.shiftCueDanger = 0;
  syncDerivedState(state, speed);
  return true;
}

export function cycleDriveMode(state, direction = 1, speed = 0) {
  if (!state) return null;
  const modes = state.availableModes?.length ? state.availableModes : DRIVE_MODE_ORDER;
  const index = modes.indexOf(state.mode);
  const current = index >= 0 ? index : 0;
  const next = (current + (direction >= 0 ? 1 : -1) + modes.length) % modes.length;
  setDriveMode(state, modes[next], speed);
  return state.mode;
}

export function setDriveAuto(state, enabled) {
  if (!state) return false;
  state.auto = !!enabled;
  return state.auto;
}

function recordShift(state, quality, boostMultiplier) {
  state.lastShiftQuality = quality;
  state.shiftSerial++;
  state.shiftCooldown = 0.34;
  state.shiftBoostTimer = boostMultiplier > 1 ? state.shiftBoostDuration : 0;
  state.shiftBoostMultiplier = boostMultiplier;
}

export function shiftDriveUp(state, speed = 0, automatic = false) {
  if (!state || state.mode !== 'travel' || state.shiftCooldown > 0 || state.gear >= state.gearCount) return 'blocked';
  const currentRpm = clamp(state.rpm, 0, 1);
  const cueStart = rpmRatio(TRAVEL_SHIFT_RPM.cueStart);
  const perfectStart = rpmRatio(TRAVEL_SHIFT_RPM.greenFull);
  const perfectEnd = rpmRatio(TRAVEL_SHIFT_RPM.redBlendStart);
  const lateStart = rpmRatio(TRAVEL_SHIFT_RPM.late);
  let quality = 'early';
  let boostMultiplier = 1;
  if (automatic) {
    quality = 'auto';
    boostMultiplier = currentRpm >= cueStart && currentRpm <= lateStart ? 1.18 : 1;
  } else if (currentRpm >= perfectStart && currentRpm <= perfectEnd) {
    quality = 'perfect';
    boostMultiplier = 1.58;
  } else if (currentRpm >= cueStart && currentRpm <= lateStart) {
    quality = 'good';
    boostMultiplier = 1.34;
  } else if (currentRpm > lateStart) {
    quality = 'late';
  }
  state.gear++;
  recordShift(state, quality, boostMultiplier);
  syncDerivedState(state, speed);
  return quality;
}

export function shiftDriveDown(state, speed = 0, automatic = false) {
  if (!state || state.mode !== 'travel' || state.shiftCooldown > 0 || state.gear <= 1) return false;
  state.gear--;
  recordShift(state, automatic ? 'auto-down' : 'down', 1);
  syncDerivedState(state, speed);
  return true;
}

export function updateDriveTransmission(state, speed, throttle, dt) {
  if (!state) return state;
  const step = clamp(dt, 0, 0.12);
  state.shiftCooldown = Math.max(0, state.shiftCooldown - step);
  state.shiftBoostTimer = Math.max(0, state.shiftBoostTimer - step);
  if (state.shiftBoostTimer <= 0) state.shiftBoostMultiplier = 1;

  state.throttle = clamp(throttle, 0, 1);
  syncDerivedState(state, speed);
  const rpmResponse = state.rpmTarget >= state.rpm ? 3.8 : 2.45;
  const rpmBlend = 1 - Math.exp(-rpmResponse * step);
  state.rpm += (state.rpmTarget - state.rpm) * rpmBlend;
  state.rpm = clamp(state.rpm, 0, 1);
  updateMainForceScale(state);
  updateShiftCue(state);

  if (state.auto && state.mode === 'travel' && state.shiftCooldown <= 0) {
    const speedValue = Math.max(0, Number(speed) || 0);
    const throttleValue = clamp(throttle, 0, 1);
    if (throttleValue > 0.35
      && state.gear < state.gearCount
      && speedValue >= state.speedLimit * 0.56
      && state.rpm >= rpmRatio(TRAVEL_SHIFT_RPM.greenFull)) {
      shiftDriveUp(state, speedValue, true);
    } else if (throttleValue < 0.08 && state.gear > 1) {
      const previousLimit = DRIVE_MODES.travel.gears[state.gear - 2].maxSpeed
        * getConfiguredModeSpeedScale(state.hullId, state.hullClass, 'travel');
      if (speedValue < previousLimit * 0.58) shiftDriveDown(state, speedValue, true);
    }
  }
  return state;
}

// Limit prędkości dopalacza (Shift): tabela lotu (`boostSpeed`, Atlas 1137 j/s — tabela napędów
// src/data/driveModes.js), bez wpisu — BOOST_DRIVE.boostMul × limit bojowy. Jeden limit (PRZELOTU nie ma od 2026-10-22).
export function driveBoostSpeed(state) {
  if (!state) return 0;
  const spec = state.flightSpec;
  const base = Math.max(1, Number(state.speedLimit) || 1);
  return Number(spec?.boostSpeed) || base * BOOST_DRIVE.boostMul;
}

export function applyDriveSpeedGovernor(state, velocity, dt) {
  if (!state || !velocity) return 0;
  const vx = Number(velocity.x) || 0;
  const vy = Number(velocity.y) || 0;
  const speed = Math.hypot(vx, vy);
  // Zryw podnosi limit; po nim napęd wraca do limitu trybu hamowaniem zrywu (burnBrake).
  const boostLimit = Number(state.boostLimit) || 0;
  const limit = Math.max(1, (Number(state.speedLimit) || 1) * (Number(state.stanceLimit) || 1),
    Number(state.burnLimit) || 0, boostLimit);
  // Dopalacz wiąże limit: ponad nim prędkość nie rośnie i spada tempem regulatora (E5, 2026-10-21). Ciąg dopalacza w PRZELOCIE
  // (× postawa × dopalacz) jest mocniejszy od hamowania regulatora — dawniej limit był miękki: 3000 → 3061,
  // a 1800 → 3283 j/s w grze (scripts/webgpu/napedy-gra.mjs).
  const boostBound = boostLimit > 0 && limit === boostLimit;
  if (speed <= limit || speed <= 1e-6) {
    state.boostHold = 0;
    return speed;
  }

  const overshoot = speed - limit;
  const decel = Math.max(Number(state.governorDeceleration) || 0, Number(state.burnBrake) || 0);
  const maxReduction = Math.max(0, decel) * clamp(dt, 0, 0.12);
  let nextSpeed = Math.max(limit, speed - Math.min(overshoot, maxReduction));
  const hold = Number(state.boostHold) || 0;
  if (boostBound && hold > 0) nextSpeed = Math.max(limit, Math.min(nextSpeed, hold - maxReduction));
  state.boostHold = boostBound ? nextSpeed : 0;
  const scale = nextSpeed / speed;
  velocity.x = vx * scale;
  velocity.y = vy * scale;
  return nextSpeed;
}

export function getDriveMode(state) {
  return resolveMode(state?.mode);
}
