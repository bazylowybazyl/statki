// Identyfikatory nośnika prędkości (src/game/carrierVelocity.js) i zegara
// symulacji (src/game/simClock.js), których używa kod wycinany z index.html
// (fireWeaponCore, spawnBulletAdapter, fireRailBarrel). Harnessy dokładają je
// do zakresu `with (scope)` / kontekstu vm — to te same moduły co w grze.

import { SimClock, CLOCK_RENDER, CLOCK_SIM } from '../../src/game/simClock.js';
import { continuousBeamState, continuousBeamAngle } from '../../src/game/continuousBeam.js';
import {
  ActiveCarrier,
  createCarrier,
  writeCarrier,
  writeCarrierVelocity,
  writePointVelocity,
  isInterpolatedEntity,
  isRenderClockEntity,
  projectileClockOf,
  writeEntityVelocity
} from '../../src/game/carrierVelocity.js';
import * as WEAPONS3D from '../../src/game/weapons3D.js';
import { hullBandOf } from '../../src/data/hullBands.js';
import { weaponRangeFor, weaponSpeedMul } from '../../src/game/shipModifiers.js';

export const CARRIER_SCOPE = Object.freeze({
  SimClock,
  continuousBeamState,
  continuousBeamAngle,
  CLOCK_RENDER,
  CLOCK_SIM,
  ActiveCarrier,
  createCarrier,
  writeCarrier,
  writeCarrierVelocity,
  writePointVelocity,
  isInterpolatedEntity,
  isRenderClockEntity,
  projectileClockOf,
  // Modyfikatory okrętu (src/game/shipModifiers.js): zasięg i prędkość pocisku ze źródeł i klas broni (fitowanie).
  weaponRangeFor,
  weaponSpeedMul,
  // Broń w 3D (myśliwce 3D, E4 — src/game/weapons3D.js): pas kadłuba, kula myśliwca, wyprzedzenie 3D; wyłącznik płasko.
  ...WEAPONS3D,
  hullBandOf,
  // wyłącznik płasko (FIGHTER_AI_TUNE.flat) — atrapa: fighterAI.js wymaga window przy imporcie
  FIGHTER_AI_TUNE: { flat: false },
  writeEntityVelocity,
  // Rój dronów naprawczych (src/game/repairSwarm.js) bez dronów w powietrzu — wiązka ich nie sprawdza.
  RepairSwarm: Object.freeze({ out: 0 })
});
