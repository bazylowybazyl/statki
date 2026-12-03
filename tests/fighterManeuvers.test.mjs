// Pilotowanie myśliwca przez gracza (prototyp 2026-12-03): kanał MANEWRÓW pilota (src/game/flight/fighterFlight.js —
// beczka i unik jako przesunięcie toru dokładane do lotu z zamiaru). Krok jak w npcStep: pilot pisze vx / vy / vz,
// ruch całkuje x / y / z.
import test from 'node:test';
import assert from 'node:assert/strict';

import { getFighterSquadronDef } from '../src/data/fighterSquadrons.js';
import {
  FIGHTER_FLIGHT_TUNE, FIGHTER_MANEUVER, FIGHTER_MANEUVER_TUNE, cancelFighterManeuver, fighterDodgeCooldown,
  fighterFlightSpec, fighterManeuverKind, fighterManeuverRoll, setFighterAltitude, setFighterIntent,
  startFighterManeuver, stepFighterFlight
} from '../src/game/flight/fighterFlight.js';
import { fillFighterRenderFrame } from '../src/game/fighterRenderFrame.js';
import { createFighterFrame } from '../src/render/blocks/fighterBlock.js';

const { ROLL, DODGE } = FIGHTER_MANEUVER;

let nextId = 1;
function makeFighter(squadronId, overrides = {}) {
  const def = getFighterSquadronDef(squadronId);
  return Object.assign({
    id: nextId++, x: 0, y: 0, vx: 0, vy: 0, angle: 0, fighter: true,
    squadronId: def.id, accel: def.accel, maxSpeed: def.maxSpeed, turn: def.turn, radius: def.radius, z: 0, vz: 0
  }, overrides);
}

function step(npc, dt) {
  stepFighterFlight(npc, dt);
  npc.x += npc.vx * dt;
  npc.y += npc.vy * dt;
  npc.z += npc.vz * dt;
}

/** Maszyna w locie prostym wzdłuż +x z prędkością V na wysokości z0 (zamiar: trzymaj kurs i wysokość). */
function cruising(squadronId, { speedK = 0.8, z0 = 200 } = {}) {
  const f = makeFighter(squadronId);
  const spec = fighterFlightSpec(f);
  const V = spec.maxSpeed * speedK;
  f.vx = V;
  f.z = z0;
  setFighterIntent(f, V, 0);
  setFighterAltitude(f, z0);
  return { f, spec, V };
}

/** Lot z manewrem: ślad co krok do końca manewru + `tail` sekund. */
function runManeuver(squadronId, kind, dir, hz, { vertical = true, tail = 0.5, z0 = 200, speedK = 0.8 } = {}) {
  const { f, spec, V } = cruising(squadronId, { z0, speedK });
  const dt = 1 / hz;
  for (let i = 0; i < hz / 2; i++) step(f, dt);            // pół sekundy lotu prostego
  const x0 = f.x;
  assert.equal(startFighterManeuver(f, kind, dir, vertical), true, 'manewr wystartował');
  const dur = f.__mvDur;
  const steps = Math.round((dur + tail) * hz);
  const rows = [];
  let maxLat = 0, maxUp = -Infinity, maxDown = Infinity, maxA = 0, endStep = -1;
  for (let i = 0; i < steps; i++) {
    const vx0 = f.vx, vy0 = f.vy, vz0 = f.vz;
    step(f, dt);
    const ax = (f.vx - vx0) / dt, ay = (f.vy - vy0) / dt, az = (f.vz - vz0) / dt;
    if (i > 0) maxA = Math.max(maxA, Math.sqrt(ax * ax + ay * ay + az * az));   // krok 0: skok prędkości uniku
    if (Math.abs(f.y) > Math.abs(maxLat)) maxLat = f.y;
    maxUp = Math.max(maxUp, f.z - z0);
    maxDown = Math.min(maxDown, f.z - z0);
    if (endStep < 0 && fighterManeuverKind(f) === 0) endStep = i;
    rows.push({ t: (i + 1) * dt, x: f.x - x0, y: f.y, z: f.z });
  }
  return { f, spec, V, dur, rows, maxLat, maxUp, maxDown, maxA, endStep, z0 };
}

test('roll: a closed loop around the flight line — sideways and back, up and down, speed unchanged', () => {
  for (const id of ['multirole', 'interceptor', 'bomber']) {
    for (const dir of [1, -1]) {
      const r = runManeuver(id, ROLL, dir, 60);
      const amp = r.f.__mvAmp;
      assert.ok(r.dur >= FIGHTER_MANEUVER_TUNE.rollTimeMin - 1 / 30 && r.dur <= FIGHTER_MANEUVER_TUNE.rollTimeMax + 1 / 30,
        `${id}: czas beczki ${r.dur}`);
      // w bok o 2 · promień po stronie `dir` (kurs +x: prawo = +y gry)
      assert.ok(Math.abs(r.maxLat - dir * 2 * amp) < amp * 0.02, `${id} dir ${dir}: szczyt boku ${r.maxLat} vs ${dir * 2 * amp}`);
      assert.ok(amp > 8, `${id}: promień pętli ${amp} j. widać na ekranie`);
      // pion: najpierw w górę, potem w dół, symetrycznie
      const zPeak = amp * FIGHTER_MANEUVER_TUNE.rollHeight * 1.299;
      assert.ok(Math.abs(r.maxUp - zPeak) < zPeak * 0.03, `${id}: szczyt w górę ${r.maxUp} vs ${zPeak}`);
      assert.ok(Math.abs(r.maxDown + zPeak) < zPeak * 0.03, `${id}: szczyt w dół ${r.maxDown}`);
      // po manewrze: z powrotem na linii lotu, ta sama prędkość i wysokość
      const f = r.f;
      assert.equal(fighterManeuverKind(f), 0);
      assert.ok(Math.abs(f.y) < 1e-6, `${id}: powrót na linię lotu (y = ${f.y})`);
      assert.ok(Math.abs(f.z - r.z0) < 1e-6, `${id}: wysokość ${f.z}`);
      assert.ok(Math.abs(f.vx - r.V) < 1e-6 && Math.abs(f.vy) < 1e-6 && Math.abs(f.vz) < 1e-6, `${id}: prędkość po manewrze`);
      // droga wzdłuż kursu jak bez manewru
      const last = r.rows[r.rows.length - 1];
      assert.ok(Math.abs(last.x - r.V * last.t) < 1e-6 * r.V, `${id}: droga wzdłuż kursu`);
      // przeciążenie manewru w granicach karty (szczyt ~2,2 · rollG · latAccel w bok + pion)
      assert.ok(r.maxA < r.spec.latAccel * 1.35, `${id}: przeciążenie ${r.maxA} vs latAccel ${r.spec.latAccel}`);
    }
  }
});

test('roll and dodge: the same path at 60 and 120 Hz', () => {
  for (const [kind, name] of [[ROLL, 'beczka'], [DODGE, 'unik']]) {
    for (const id of ['multirole', 'interceptor']) {
      const a = runManeuver(id, kind, 1, 60);
      const b = runManeuver(id, kind, 1, 120);
      assert.equal(a.dur, b.dur, `${name} ${id}: ten sam czas manewru`);
      let worst = 0;
      for (let i = 0; i < a.rows.length; i++) {
        const p = a.rows[i];
        const q = b.rows[i * 2 + 1];
        worst = Math.max(worst, Math.abs(p.y - q.y), Math.abs(p.z - q.z));
      }
      // unik tnie prędkość na starcie — odzysk prędkości (accel · dt) jest ten sam w obu krokach, tor w bok i w pionie też
      assert.ok(worst < 1e-6, `${name} ${id}: różnica toru 60 / 120 Hz ${worst}`);
      assert.ok(Math.abs(a.endStep / 60 - b.endStep / 120) <= 1 / 60 + 1e-9, `${name} ${id}: koniec w tej samej chwili`);
    }
  }
});

test('dodge: a lasting sidestep at the cost of speed, with a cooldown', () => {
  for (const dir of [1, -1]) {
    const { f, spec, V } = cruising('multirole');
    const dt = 1 / 60;
    for (let i = 0; i < 30; i++) step(f, dt);
    assert.equal(startFighterManeuver(f, DODGE, dir), true);
    // koszt prędkości od razu
    assert.ok(Math.abs(f.vx - V * FIGHTER_MANEUVER_TUNE.dodgeSpeedKeep) < 1e-9, 'prędkość × dodgeSpeedKeep');
    assert.ok(Math.abs(fighterDodgeCooldown(f) - 1) < 1e-9, 'przerwa pełna');
    assert.equal(startFighterManeuver(f, DODGE, dir), false, 'drugi unik w trakcie pierwszego');
    const dur = f.__mvDur;
    const amp = f.__mvAmp;
    assert.ok(Math.abs(amp - FIGHTER_MANEUVER_TUNE.dodgeG * spec.latAccel * dur * dur / 6) < 1e-9);
    assert.ok(amp > spec.maxSpeed * 0.02, `przesunięcie ${amp} j. — wyraźne`);
    let n = 0;
    while (fighterManeuverKind(f) !== 0 && n < 200) { step(f, dt); n++; }
    assert.ok(Math.abs(n * dt - dur) <= dt + 1e-9, `czas uniku ${n * dt} s`);
    assert.ok(Math.abs(f.y - dir * amp) < 1e-6, `przesunięcie w bok ${f.y} vs ${dir * amp}`);
    assert.ok(Math.abs(f.vy) < 1e-6, 'po uniku bez prędkości bocznej');
    assert.ok(Math.abs(f.z - 200) < 1e-9 && f.vz === 0, 'unik bez pionu');
    // przerwa: unik odmówiony, beczka po krótkiej przerwie dozwolona
    assert.equal(startFighterManeuver(f, DODGE, dir), false, 'unik w przerwie');
    for (let i = 0; i < Math.ceil(FIGHTER_MANEUVER_TUNE.gap * 60) + 1; i++) step(f, dt);
    assert.ok(fighterDodgeCooldown(f) > 0 && fighterDodgeCooldown(f) < 1);
    assert.equal(startFighterManeuver(f, ROLL, dir), true, 'beczka w przerwie uniku');
    cancelFighterManeuver(f);
    while (fighterDodgeCooldown(f) > 0 && n < 2000) { step(f, dt); n++; }
    assert.ok(Math.abs(n * dt - FIGHTER_MANEUVER_TUNE.dodgeCooldown) < 0.2, `przerwa uniku ~${FIGHTER_MANEUVER_TUNE.dodgeCooldown} s (było ${n * dt})`);
    assert.equal(startFighterManeuver(f, DODGE, dir), true, 'unik po przerwie');
    // prędkość wraca do zadanej
    for (let i = 0; i < 240; i++) step(f, dt);
    assert.ok(Math.abs(Math.sqrt(f.vx * f.vx + f.vy * f.vy) - V) < 1e-6, 'prędkość odzyskana');
  }
});

test('maneuver needs a flight intent and refuses while another one runs', () => {
  const f = makeFighter('multirole', { vx: 900 });
  assert.equal(startFighterManeuver(f, ROLL, 1), false, 'bez zamiaru');
  setFighterIntent(f, 900, 0);
  assert.equal(startFighterManeuver(f, 7, 1), false, 'nieznany rodzaj');
  assert.equal(startFighterManeuver(f, ROLL, 1), true);
  assert.equal(startFighterManeuver(f, ROLL, -1), false, 'beczka w beczce');
  assert.equal(startFighterManeuver(f, DODGE, 1), false, 'unik w beczce');
});

test('roll keeps inside the flight ceiling', () => {
  for (const top of [1, -1]) {
    const ceil = FIGHTER_FLIGHT_TUNE.altCeil;
    const { f } = cruising('interceptor', { z0: top * (ceil - 4) });
    const dt = 1 / 60;
    for (let i = 0; i < 20; i++) step(f, dt);
    assert.equal(startFighterManeuver(f, ROLL, 1), true);
    let worst = 0;
    for (let i = 0; i < 200; i++) { step(f, dt); worst = Math.max(worst, Math.abs(f.z)); }
    assert.ok(worst <= ceil + 1e-6, `|z| ${worst} ≤ sufit ${ceil}`);
    assert.ok(Math.abs(f.z - top * (ceil - 4)) < 1e-6, 'po manewrze wysokość zadana');
    assert.ok(Math.abs(f.vz) < 1e-6);
  }
});

test('flat flight: a roll without the vertical part never writes height', () => {
  const f = makeFighter('multirole', { vx: 1000 });
  setFighterIntent(f, 1000, 0);
  const dt = 1 / 60;
  assert.equal(startFighterManeuver(f, ROLL, 1, false), true);
  let side = 0;
  for (let i = 0; i < 200; i++) {
    step(f, dt);
    assert.ok(f.z === 0 && f.vz === 0, 'z i vz zostają zerami');
    side = Math.max(side, f.y);
  }
  assert.ok(side > 5, 'pętla w bok jest');
  assert.ok(Math.abs(f.y) < 1e-6);
});

test('during a maneuver the turn gets a part of the lateral budget; the base course still follows the intent', () => {
  const dt = 1 / 60;
  const turnRate = (withRoll) => {
    const { f, spec, V } = cruising('multirole');
    for (let i = 0; i < 30; i++) step(f, dt);
    setFighterIntent(f, 0, V);                       // skręt o 90° w prawo
    if (withRoll) startFighterManeuver(f, ROLL, 1);
    let maxW = 0;
    for (let i = 0; i < 30; i++) { step(f, dt); maxW = Math.max(maxW, Math.abs(f.__flOmega)); }
    return { maxW, spec, V, f };
  };
  const a = turnRate(false);
  const b = turnRate(true);
  assert.ok(b.maxW < a.maxW * (FIGHTER_MANEUVER_TUNE.turnKeep + 0.08), `skręt w manewrze ${b.maxW} vs ${a.maxW}`);
  assert.ok(b.maxW > a.maxW * 0.25, 'maszyna nadal skręca');
  // kurs bazowy doszedł bliżej zamiaru: nos (kąt encji) idzie za lotem z zamiaru, nie za prędkością pętli
  assert.ok(b.f.angle > 0.1 && b.f.angle < Math.PI / 2 + 1e-6, `nos ${b.f.angle}`);
});

test('a craft that finished its maneuvers flies exactly like one that never did any', () => {
  const dt = 1 / 60;
  const a = cruising('multirole').f;
  const b = cruising('multirole').f;
  startFighterManeuver(b, ROLL, 1);
  for (let i = 0; i < 200; i++) { step(a, dt); step(b, dt); }
  assert.equal(fighterManeuverKind(b), 0);
  // ten sam stan bazowy (pętla wróciła na linię lotu z błędem zaokrągleń) → wyrównaj i porównaj dalszy lot bit w bit
  b.x = a.x; b.y = a.y; b.z = a.z; b.vx = a.vx; b.vy = a.vy; b.vz = a.vz; b.angle = a.angle; b.__flOmega = a.__flOmega;
  setFighterIntent(a, 300, 900); setFighterIntent(b, 300, 900);
  setFighterAltitude(a, -150); setFighterAltitude(b, -150);
  for (let i = 0; i < 300; i++) {
    step(a, dt); step(b, dt);
    assert.ok(a.x === b.x && a.y === b.y && a.z === b.z && a.vx === b.vx && a.vy === b.vy && a.vz === b.vz && a.angle === b.angle,
      `krok ${i}: lot po manewrach bit w bit`);
  }
});

test('cancel: the maneuver speed goes away, the craft keeps its base flight', () => {
  const { f, V } = cruising('multirole');
  const dt = 1 / 60;
  for (let i = 0; i < 10; i++) step(f, dt);
  startFighterManeuver(f, ROLL, -1);
  for (let i = 0; i < 12; i++) step(f, dt);
  assert.ok(Math.abs(f.vy) > 5, 'w pętli jest prędkość boczna');
  cancelFighterManeuver(f);
  assert.equal(fighterManeuverKind(f), 0);
  assert.ok(Math.abs(f.vx - V) < 1e-6 && Math.abs(f.vy) < 1e-6 && Math.abs(f.vz) < 1e-6, 'prędkość bazowa');
  assert.equal(fighterManeuverRoll(f), 0);
});

test('body roll of a maneuver: full turn in a roll, a bank and back in a dodge; interpolated between steps', () => {
  const dt = 1 / 60;
  for (const dir of [1, -1]) {
    const { f } = cruising('multirole');
    step(f, dt);
    startFighterManeuver(f, ROLL, dir);
    let prev = 0;
    let n = 0;
    while (n < 200) {
      step(f, dt); n++;
      if (fighterManeuverKind(f) === 0) break;
      const r = fighterManeuverRoll(f) * dir;
      if (f.__mvT < f.__mvDur) {
        assert.ok(r > prev - 1e-12, 'obrót rośnie w jedną stronę');
        // między krokami: α = 0 → kąt poprzedniego kroku, α = 0,5 → pomiędzy
        const mid = fighterManeuverRoll(f, 0.5) * dir;
        assert.ok(mid >= prev - 1e-9 && mid <= r + 1e-9, 'interpolacja między krokami');
        assert.ok(Math.abs(fighterManeuverRoll(f, 0) * dir - prev) < 1e-9, 'α = 0 → kąt poprzedniego kroku');
        prev = r;
      }
    }
    assert.ok(prev > Math.PI * 1.9 && prev < Math.PI * 2, `obrót przed końcem ${prev} — prawie pełny`);
    assert.equal(fighterManeuverRoll(f), 0, 'po beczce 0 (pełny obrót = pozycja wyjściowa)');
  }
  const { f } = cruising('multirole');
  step(f, dt);
  startFighterManeuver(f, DODGE, 1);
  let peak = 0;
  while (fighterManeuverKind(f) !== 0) { step(f, dt); peak = Math.max(peak, fighterManeuverRoll(f)); }
  assert.ok(Math.abs(peak - FIGHTER_MANEUVER_TUNE.dodgeBank) < 0.08, `szczyt przechyłu uniku ${peak}`);
  assert.equal(fighterManeuverRoll(f), 0);
});

test('render frame: the maneuver roll is added to the bank; a craft without a maneuver is unchanged', () => {
  const frame = createFighterFrame(8);
  const env = { lerp: 1, tickId: 0, dt: 0, isFighter: (e) => !!e.fighter };
  const dt = 1 / 60;
  const a = cruising('multirole').f;
  const b = cruising('multirole').f;
  for (let i = 0; i < 5; i++) { step(a, dt); step(b, dt); }
  fillFighterRenderFrame([a, b], frame, env);
  assert.equal(frame.count, 2);
  assert.equal(frame.roll[0], frame.roll[1], 'bez manewru ten sam przechył');
  startFighterManeuver(b, ROLL, 1);
  for (let i = 0; i < 20; i++) { step(a, dt); step(b, dt); }
  fillFighterRenderFrame([a, b], frame, env);
  const extra = frame.roll[1] - frame.roll[0];
  assert.ok(Math.abs(extra - fighterManeuverRoll(b, 1)) < 1e-5, `obrót beczki w ramce ${extra}`);
  assert.ok(extra > 0.5, 'beczka w prawo: przechył dodatni (lewe skrzydło w górę)');
  // pochylenie nosa w ramce idzie z prędkości (z pętlą) — skończone
  assert.ok(Number.isFinite(frame.pitch[1]) && Number.isFinite(frame.yaw[1]));
});
