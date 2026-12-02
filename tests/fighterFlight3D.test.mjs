// Myśliwce 3D, etap E1 (2026-12-02): kanał pionowy pilota (src/game/flight/fighterFlight.js) — wysokość `z`
// nad płaszczyzną gry i prędkość pionowa `vz`; zamiar mózgu setFighterAltitude. Okręty zostają płaskie.
// Krok jak w npcStep: pilot pisze vx / vy / vz, ruch całkuje x / y / z.
import test from 'node:test';
import assert from 'node:assert/strict';

import { getFighterSquadronDef } from '../src/data/fighterSquadrons.js';
import * as flight from '../src/game/flight/fighterFlight.js';
import { fighterFlightTrace } from './helpers/fighterFlightTrace.mjs';

const { stepFighterFlight, setFighterIntent, setFighterAltitude, fighterFlightSpec, FIGHTER_FLIGHT_TUNE } = flight;

let nextId = 1;
function makeFighter(squadronId, overrides = {}) {
  const def = getFighterSquadronDef(squadronId);
  return Object.assign({
    id: nextId++, x: 0, y: 0, vx: 0, vy: 0, angle: 0, fighter: true,
    squadronId: def.id, accel: def.accel, maxSpeed: def.maxSpeed, turn: def.turn, radius: def.radius
  }, overrides);
}

/** Krok fizyki jak w npcStep: pilot, potem całkowanie pozycji (także z). */
function step(npc, dt) {
  stepFighterFlight(npc, dt);
  npc.x += npc.vx * dt;
  npc.y += npc.vy * dt;
  if (Number.isFinite(npc.vz)) npc.z = (Number(npc.z) || 0) + npc.vz * dt;
}

// Wzorzec nagrany na pilocie sprzed kanału pionowego (commit 32a8bdec): scenariusz i skrót — helpers/fighterFlightTrace.mjs.
const TRACE_BEFORE_VERTICAL = { 60: '9376f487', 120: 'fc59013c' };

test('vertical channel off: horizontal flight is bit-identical to the pilot before the vertical channel', () => {
  for (const hz of [60, 120]) {
    const want = TRACE_BEFORE_VERTICAL[hz];
    assert.equal(fighterFlightTrace(flight, makeFighter, { hz }), want, `${hz} Hz: encja bez pól z / vz`);
    assert.equal(fighterFlightTrace(flight, makeFighter, { hz, prep: (f) => { f.z = 0; f.vz = 0; } }), want,
      `${hz} Hz: z = 0, vz = 0`);
    assert.equal(fighterFlightTrace(flight, makeFighter, { hz, prep: (f) => { f.z = 0; f.vz = 0; setFighterAltitude(f, 0); } }), want,
      `${hz} Hz: zamiar wysokości 0`);
    assert.equal(fighterFlightTrace(flight, makeFighter, { hz, prep: (f) => { setFighterAltitude(f, 0, 400); } }), want,
      `${hz} Hz: zamiar 0 z sufitem wznoszenia`);
  }
});

test('flight card: climb rate and vertical acceleration derive from the squadron card', () => {
  for (const id of ['interceptor', 'multirole', 'strike', 'bomber', 'torpedo', 'gunship']) {
    const spec = fighterFlightSpec(makeFighter(id));
    assert.ok(Math.abs(spec.climbRate - spec.maxSpeed * FIGHTER_FLIGHT_TUNE.climbRateFrac) < 1e-9, `${id}: climbRate`);
    assert.ok(Math.abs(spec.vertAccel - spec.latAccel * FIGHTER_FLIGHT_TUNE.vertAccelFrac) < 1e-9, `${id}: vertAccel`);
    assert.ok(spec.climbRate > 0 && spec.climbRate <= spec.maxSpeed);
  }
});

function climbRun(squadronId, hz, wantZ, { seconds = 4, climbMax = Infinity, vx = 0, z0 = 0 } = {}) {
  const npc = makeFighter(squadronId, { vx, vy: 0, z: z0, vz: 0 });
  const spec = fighterFlightSpec(npc);
  const dt = 1 / hz;
  setFighterIntent(npc, vx, 0);
  setFighterAltitude(npc, wantZ, climbMax);
  const zs = [];
  let maxVz = 0;
  let maxAz = 0;
  let overshoot = 0;
  const dir = Math.sign(wantZ - z0);
  for (let i = 0; i < Math.round(seconds * hz); i++) {
    const vz0 = npc.vz;
    step(npc, dt);
    maxVz = Math.max(maxVz, Math.abs(npc.vz));
    maxAz = Math.max(maxAz, Math.abs(npc.vz - vz0) / dt);
    overshoot = Math.max(overshoot, dir * (npc.z - wantZ));
    zs.push(npc.z);
  }
  return { npc, spec, zs, maxVz, maxAz, overshoot };
}

test('climb reaches the requested altitude without overshoot, within the climb rate and vertical acceleration', () => {
  for (const [sq, wantZ] of [['multirole', 300], ['bomber', 300], ['interceptor', 580], ['gunship', -560]]) {
    for (const hz of [60, 120]) {
      const r = climbRun(sq, hz, wantZ, { seconds: 5 });
      assert.ok(r.overshoot <= 1e-9, `${sq} ${hz} Hz: przestrzelenie ${r.overshoot}`);
      assert.ok(r.maxVz <= r.spec.climbRate + 1e-9, `${sq}: |vz| ${r.maxVz} > climbRate ${r.spec.climbRate}`);
      assert.ok(r.maxAz <= r.spec.vertAccel * (1 + 1e-9), `${sq}: |a_z| ${r.maxAz} > vertAccel ${r.spec.vertAccel}`);
      assert.equal(r.npc.z, wantZ, `${sq} ${hz} Hz: wysokość domknięta na celu`);
      assert.equal(r.npc.vz, 0, `${sq} ${hz} Hz: bez drgań przy celu`);
    }
  }
});

test('hard altitude ceiling (E3): the pilot never takes a fighter beyond ±altCeil, whatever the intent', () => {
  const ceil = FIGHTER_FLIGHT_TUNE.altCeil;
  assert.equal(ceil, 600);
  for (const [sq, wantZ] of [['interceptor', 2500], ['gunship', -800], ['multirole', 1e9]]) {
    for (const hz of [60, 120]) {
      const r = climbRun(sq, hz, wantZ, { seconds: 5 });
      const worst = Math.max(...r.zs.map((z) => Math.abs(z)));
      assert.ok(worst <= ceil + 1e-9, `${sq} ${hz} Hz: |z| ${worst}`);
      assert.equal(r.npc.z, Math.sign(wantZ) * ceil, `${sq} ${hz} Hz: domknięcie na suficie`);
      assert.equal(r.npc.vz, 0);
    }
  }
});

test('the brain climb ceiling limits |vz|', () => {
  const r = climbRun('interceptor', 60, 3000, { seconds: 3, climbMax: 250 });
  assert.ok(r.maxVz <= 250 + 1e-9, `|vz| ${r.maxVz}`);
  assert.ok(r.npc.z > 250 * 2, 'wznosi się z sufitem mózgu');
});

test('back to the plane: the vertical channel switches itself off (z = 0, vz = 0 exactly)', () => {
  const npc = makeFighter('multirole', { vx: 1500, vy: 0 });
  setFighterIntent(npc, 1500, 0);
  setFighterAltitude(npc, 400);
  for (let i = 0; i < 240; i++) step(npc, 1 / 60);
  assert.equal(npc.z, 400);
  setFighterAltitude(npc, 0);
  for (let i = 0; i < 240; i++) step(npc, 1 / 60);
  assert.equal(npc.z, 0);
  assert.equal(npc.vz, 0);
});

test('altitude change gives the same flight at 60 and 120 Hz physics', () => {
  const a = climbRun('multirole', 60, 600, { seconds: 2, vx: 1500 });
  const b = climbRun('multirole', 120, 600, { seconds: 2, vx: 1500 });
  let worst = 0;
  for (let k = 0; k < a.zs.length; k++) worst = Math.max(worst, Math.abs(a.zs[k] - b.zs[2 * k + 1]));
  assert.ok(worst < 600 * 0.03, `rozjazd wysokości ${worst.toFixed(2)} j.`);
  // Czas dojścia do 95% celu.
  const t95 = (zs, hz) => (zs.findIndex((z) => z >= 570) + 1) / hz;
  assert.ok(Math.abs(t95(a.zs, 60) - t95(b.zs, 120)) <= 1 / 60 + 1e-9, 'czas dojścia');
  assert.ok(Math.abs(a.npc.x - b.npc.x) < 20, `rozjazd poziomy ${Math.abs(a.npc.x - b.npc.x)}`);
});

test('total speed stays within maxSpeed while climbing; climbing turns are wider (shared g budget)', () => {
  const npc = makeFighter('interceptor');
  const spec = fighterFlightSpec(npc);
  npc.vx = spec.maxSpeed; npc.vy = 0; npc.z = 0; npc.vz = 0;
  // Pełny skręt (cel za plecami) i wznoszenie na raz.
  setFighterIntent(npc, -spec.maxSpeed, 1);
  setFighterAltitude(npc, 20000);
  const dt = 1 / 60;
  let heading = 0;
  let worstTotal = 0;
  let worstG = 0;
  let turnClimb = 0;
  // Okno 0,2 s: pionowe przyspieszenie trwa (vz rośnie do climbRate) — w nim skręt ma mniej przeciążenia bocznego.
  const WINDOW = 12;
  for (let i = 0; i < 90; i++) {
    const vz0 = npc.vz;
    step(npc, dt);
    const hs = Math.sqrt(npc.vx * npc.vx + npc.vy * npc.vy);
    worstTotal = Math.max(worstTotal, Math.sqrt(hs * hs + npc.vz * npc.vz) - spec.maxSpeed);
    const h = Math.atan2(npc.vy, npc.vx);
    const omega = Math.abs(Math.atan2(Math.sin(h - heading), Math.cos(h - heading))) / dt;
    heading = h;
    const lat = omega * hs;
    const az = Math.abs(npc.vz - vz0) / dt;
    if (i > 0) worstG = Math.max(worstG, Math.sqrt(lat * lat + az * az) / spec.latAccel);
    if (i < WINDOW) turnClimb += omega * dt;
  }
  assert.ok(worstTotal <= 1e-6, `prędkość całkowita ponad maxSpeed o ${worstTotal}`);
  assert.ok(worstG <= 1.001, `przeciążenie całkowite ${worstG.toFixed(3)} × latAccel`);
  // Ten sam skręt bez wznoszenia — dalej obrócony (skręt ze wznoszeniem szerszy).
  const flat = makeFighter('interceptor', { vx: spec.maxSpeed, vy: 0 });
  setFighterIntent(flat, -spec.maxSpeed, 1);
  let hf = 0;
  let turnFlat = 0;
  for (let i = 0; i < WINDOW; i++) {
    step(flat, dt);
    const h = Math.atan2(flat.vy, flat.vx);
    turnFlat += Math.abs(Math.atan2(Math.sin(h - hf), Math.cos(h - hf)));
    hf = h;
  }
  assert.ok(turnClimb < turnFlat, `skręt ze wznoszeniem ${turnClimb.toFixed(3)} rad ≥ płaski ${turnFlat.toFixed(3)} rad`);
});

test('NaN on the vertical channel does not poison the fighter state', () => {
  const npc = makeFighter('multirole', { vx: 1000, vy: 0, z: NaN, vz: NaN });
  setFighterIntent(npc, 1000, 0);
  setFighterAltitude(npc, NaN, NaN);
  for (let i = 0; i < 30; i++) step(npc, 1 / 60);
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'angle']) assert.ok(Number.isFinite(npc[k]), `${k} = ${npc[k]}`);
  assert.equal(npc.z, 0);
  assert.equal(npc.vz, 0);
  // Zamiar NaN wpisany wprost (z pominięciem setFighterAltitude) — też bez skażenia.
  npc.__flWz = NaN;
  npc.z = 120;
  for (let i = 0; i < 120; i++) step(npc, 1 / 60);
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) assert.ok(Number.isFinite(npc[k]), `${k} = ${npc[k]}`);
  assert.equal(npc.z, 0, 'zamiar NaN = płaszczyzna gry');
});
