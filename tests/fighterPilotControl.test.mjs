// Pilotowanie myśliwca przez gracza (prototyp 2026-12-03): wejście gracza → zamiar pilota (src/game/fighterPilot.js)
// i kamera zza maszyny (src/game/pilotCamera.js). Pętla jak w grze: klatka (kamera, cel nosa z promienia spod
// kursora) → krok fizyki (stepFighterPilot → stepFighterFlight → całkowanie).
import test from 'node:test';
import assert from 'node:assert/strict';

import { getFighterSquadronDef } from '../src/data/fighterSquadrons.js';
import {
  FIGHTER_FLIGHT_TUNE, FIGHTER_MANEUVER, FIGHTER_MANEUVER_TUNE, fighterFlightSpec, fighterManeuverKind,
  setFighterIntent, stepFighterFlight
} from '../src/game/flight/fighterFlight.js';
import {
  FIGHTER_PILOT_TUNE, angleToDir, createFighterPilotState, pilotAimFromRay, pilotAimFromScreen, pilotAimFromStick, requestPilotDodge,
  resetFighterPilot, stepFighterPilot
} from '../src/game/fighterPilot.js';
import { PILOT_CAMERA_TUNE, createPilotCamera, resetPilotCamera, stepPilotCamera } from '../src/game/pilotCamera.js';

let nextId = 1;
function makeFighter(squadronId, overrides = {}) {
  const def = getFighterSquadronDef(squadronId);
  return Object.assign({
    id: nextId++, x: 0, y: 0, vx: 0, vy: 0, angle: 0, fighter: true,
    squadronId: def.id, accel: def.accel, maxSpeed: def.maxSpeed, turn: def.turn, radius: def.radius, z: 0, vz: 0
  }, overrides);
}

function physics(st, f, dt) {
  const started = stepFighterPilot(st, f, dt);
  stepFighterFlight(f, dt);
  f.x += f.vx * dt;
  f.y += f.vy * dt;
  f.z += f.vz * dt;
  return started;
}

/** Kierunek jednostkowy (układ gry) z kursu i pochylenia. */
function dirOf(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [Math.cos(yaw) * cp, Math.sin(yaw) * cp, Math.sin(pitch)];
}

/** Maszyna za sterami gracza w locie prostym wzdłuż +x. */
function piloted(squadronId, { speedK = 0.8, z0 = 0 } = {}) {
  const f = makeFighter(squadronId);
  const spec = fighterFlightSpec(f);
  f.vx = spec.maxSpeed * speedK;
  f.z = z0;
  setFighterIntent(f, f.vx, 0);
  const st = createFighterPilotState();
  resetFighterPilot(st, f);
  return { f, spec, st };
}

/**
 * Pętla gry: klatki `fps`, kroki fizyki 60 Hz; kursor trzyma stałe wychylenie (dYaw, dPitch) od środka kadru
 * (kamera patrzy wzdłuż wygładzonego nosa). Zwraca ślad.
 */
function flyWithCursor(squadronId, cursor, { seconds = 3, fps = 60, hz = 60, z0 = 0, speedK = 0.8 } = {}) {
  const { f, spec, st } = piloted(squadronId, { z0, speedK });
  const cam = createPilotCamera();
  const inp = { dt: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, mvx: 0, mvy: 0, mvz: 0, speedK: 0, radius: f.radius, aspect: 16 / 9 };
  const dt = 1 / hz;
  let acc = 0;
  let maxW = 0, maxLat = 0, maxVz = 0, maxZ = 0, maxSpeed = 0;
  const zs = [];
  const frames = Math.round(seconds * fps);
  for (let n = 0; n < frames; n++) {
    const t = n / fps;
    const cur = typeof cursor === 'function' ? cursor(t) : cursor;
    // cel nosa z położenia kursora na ekranie (wychylenie w jednostkach ogniskowej), jak w grze
    pilotAimFromScreen(st, Math.tan(cur[0]), Math.tan(cur[1]) / Math.cos(cur[0]), cam.yaw, cam.pitch);
    acc += 1 / fps;
    while (acc >= dt - 1e-12) {
      acc -= dt;
      const vx0 = f.vx, vy0 = f.vy;
      physics(st, f, dt);
      const sp = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
      const ax = (f.vx - vx0) / dt, ay = (f.vy - vy0) / dt;
      // przyspieszenie w poprzek prędkości
      const lat = sp > 1 ? Math.abs(ax * (-f.vy / sp) + ay * (f.vx / sp)) : 0;
      maxLat = Math.max(maxLat, lat);
      maxW = Math.max(maxW, Math.abs(f.__flOmega));
      maxVz = Math.max(maxVz, Math.abs(f.vz));
      maxZ = Math.max(maxZ, Math.abs(f.z));
      maxSpeed = Math.max(maxSpeed, Math.sqrt(sp * sp + f.vz * f.vz));
    }
    zs.push(f.z);
    const vh = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
    inp.dt = 1 / fps;
    inp.x = f.x; inp.y = f.y; inp.z = f.z;
    inp.yaw = f.angle;
    inp.pitch = Math.atan2(f.vz, vh > 1 ? vh : 1);
    inp.speedK = Math.sqrt(vh * vh + f.vz * f.vz) / spec.maxSpeed;
    stepPilotCamera(cam, inp);
  }
  return { f, spec, st, cam, maxW, maxLat, maxVz, maxZ, maxSpeed, zs };
}

// ------------------------------------------------------------------ cel nosa

test('aim: cursor in the middle keeps the course, off-centre turns the nose that way with the gain', () => {
  const st = createFighterPilotState();
  const T = FIGHTER_PILOT_TUNE;
  const cam = dirOf(0.7, 0.1);
  pilotAimFromRay(st, cam[0], cam[1], cam[2], cam[0], cam[1], cam[2]);
  assert.ok(Math.abs(st.aimYaw - 0.7) < 1e-12 && Math.abs(st.aimPitch - 0.1) < 1e-12, 'środek kadru — kierunek kamery');
  // martwa strefa
  const near = dirOf(0.7 + T.aimDead * 0.6, 0.1);
  pilotAimFromRay(st, near[0], near[1], near[2], cam[0], cam[1], cam[2]);
  assert.ok(Math.abs(st.aimYaw - 0.7) < 1e-9, 'martwa strefa');
  // w prawo (kąt gry rośnie) i w górę
  const off = dirOf(0.7 + 0.3, 0.1 + 0.2);
  pilotAimFromRay(st, off[0], off[1], off[2], cam[0], cam[1], cam[2]);
  const m = Math.sqrt(0.3 * 0.3 + 0.2 * 0.2);
  const k = (m - T.aimDead) / m;
  assert.ok(Math.abs(st.aimYaw - (0.7 + 0.3 * k * T.aimGain)) < 1e-9, `kurs ${st.aimYaw}`);
  assert.ok(Math.abs(st.aimPitch - (0.1 + 0.2 * k * T.aimGainPitch)) < 1e-9, `pochylenie ${st.aimPitch}`);
  // sufit pochylenia
  const up = dirOf(0.7, 1.4);
  pilotAimFromRay(st, up[0], up[1], up[2], cam[0], cam[1], cam[2]);
  assert.equal(st.aimPitch, T.pitchMax);
  // przejście przez ±π: krótszą drogą
  const camB = dirOf(Math.PI - 0.05, 0);
  const rayB = dirOf(-Math.PI + 0.1, 0);
  pilotAimFromRay(st, rayB[0], rayB[1], rayB[2], camB[0], camB[1], camB[2]);
  const want = Math.PI - 0.05 + 0.15 * ((0.15 - T.aimDead) / 0.15 * T.aimGain);
  assert.equal(st.aimPitch, 0, 'kursor w bok w poziomie — pochylenie bez zmian');
  const d = Math.atan2(Math.sin(st.aimYaw - want), Math.cos(st.aimYaw - want));
  assert.ok(Math.abs(d) < 1e-9, 'kurs przez ±π');
  // lot płaski: bez pochylenia
  st.flat = true;
  pilotAimFromRay(st, off[0], off[1], off[2], cam[0], cam[1], cam[2]);
  assert.equal(st.aimPitch, 0);
  // gałka pada = wychylenie kursora
  st.flat = false;
  pilotAimFromStick(st, 1, -1, 0.2, 0);
  assert.ok(st.aimYaw > 0.2 + T.padYaw && st.aimPitch < -T.padPitch * 0.9, 'gałka: w prawo i w dół');
});

test('aim from the screen: sideways on the level of the centre is a level turn; above the centre climbs', () => {
  const st = createFighterPilotState();
  const T = FIGHTER_PILOT_TUNE;
  // kamera pozioma: kursor w prawo o tg 0,3 → kurs + wzmocnienie × (0,3 − martwa strefa), pochylenie dokładnie 0
  pilotAimFromScreen(st, Math.tan(0.3), 0, 1.1, 0);
  assert.ok(Math.abs(st.aimYaw - (1.1 + (0.3 - T.aimDead) * T.aimGain)) < 1e-9, `kurs ${st.aimYaw}`);
  assert.equal(st.aimPitch, 0);
  pilotAimFromScreen(st, -Math.tan(0.3), 0, 1.1, 0);
  assert.ok(Math.abs(st.aimYaw - (1.1 - (0.3 - T.aimDead) * T.aimGain)) < 1e-9, 'w lewo lustrzanie');
  // środek kadru: kierunek kamery (także pochylonej)
  pilotAimFromScreen(st, 0, 0, -0.4, 0.2);
  assert.ok(Math.abs(st.aimYaw + 0.4) < 1e-12 && Math.abs(st.aimPitch - 0.2) < 1e-12);
  // kursor nad środkiem o tg 0,2: pochylenie kamery + wzmocnienie × (0,2 − martwa strefa), kurs bez zmian
  pilotAimFromScreen(st, 0, Math.tan(0.2), -0.4, 0.1);
  assert.ok(Math.abs(st.aimYaw + 0.4) < 1e-12);
  assert.ok(Math.abs(st.aimPitch - (0.1 + (0.2 - T.aimDead) * T.aimGainPitch)) < 1e-9, `pochylenie ${st.aimPitch}`);
  // zgodność z promieniem: ten sam kierunek podany jako promień daje ten sam cel nosa
  const a = createFighterPilotState();
  const camYaw = 0.6, camPitch = 0.15, nx = 0.35, ny = -0.2;
  pilotAimFromScreen(st, nx, ny, camYaw, camPitch);
  const cp = Math.cos(camPitch), sp = Math.sin(camPitch), cy = Math.cos(camYaw), sy = Math.sin(camYaw);
  const f = [cy * cp, sy * cp, sp], r = [-sy, cy, 0], u = [-cy * sp, -sy * sp, cp];
  const ray = [f[0] + r[0] * nx + u[0] * ny, f[1] + r[1] * nx + u[1] * ny, f[2] + r[2] * nx + u[2] * ny];
  const l = Math.sqrt(ray[0] ** 2 + ray[1] ** 2 + ray[2] ** 2);
  pilotAimFromRay(a, ray[0] / l, ray[1] / l, ray[2] / l, f[0], f[1], f[2]);
  assert.ok(Math.abs(a.aimYaw - st.aimYaw) < 1e-9 && Math.abs(a.aimPitch - st.aimPitch) < 1e-9, 'ekran = promień kamery bez przechyłu');
});

test('angleToDir: angle between a unit direction and a point', () => {
  assert.ok(Math.abs(angleToDir(1, 0, 0, 5, 0, 0)) < 1e-12);
  assert.ok(Math.abs(angleToDir(1, 0, 0, 0, 3, 0) - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(angleToDir(1, 0, 0, -2, 0, 0) - Math.PI) < 1e-12);
  assert.equal(angleToDir(1, 0, 0, 0, 0, 0), 0);
});

// ------------------------------------------------------------------ lot

test('cursor held to the right turns the craft right, steadily, inside the limits of its flight card', () => {
  for (const id of ['multirole', 'interceptor', 'bomber', 'gunship']) {
    const r = flyWithCursor(id, [0.35, 0], { seconds: 3 });
    assert.ok(r.f.angle > 0.6 || r.f.angle < -0.6, `${id}: kurs zmieniony (${r.f.angle})`);
    assert.ok(r.maxW <= r.spec.maxTurn + 1e-9, `${id}: tempo skrętu ${r.maxW} ≤ ${r.spec.maxTurn}`);
    assert.ok(r.maxLat <= r.spec.latAccel * 1.02 + r.spec.accel, `${id}: przeciążenie boczne ${r.maxLat} ≤ karta ${r.spec.latAccel}`);
    assert.ok(r.maxSpeed <= r.spec.maxSpeed + 1e-6, `${id}: prędkość ≤ maxSpeed`);
    // lewo — lustrzanie
    const l = flyWithCursor(id, [-0.35, 0], { seconds: 3 });
    assert.ok(Math.abs(l.f.x - r.f.x) < 1e-6 && Math.abs(l.f.y + r.f.y) < 1e-6, `${id}: skręt w lewo jest lustrem skrętu w prawo`);
  }
  // pierwsza sekunda: kąt rośnie (w prawo = zgodnie z ruchem wskazówek na ekranie)
  const first = flyWithCursor('multirole', [0.35, 0], { seconds: 0.8 });
  assert.ok(first.f.angle > 0.15 && first.f.vy > 0, 'skręt w prawo: kąt i vy rosną');
});

test('cursor back in the middle: the craft flies straight on its new course', () => {
  const r = flyWithCursor('multirole', (t) => (t < 1 ? [0.4, 0] : [0, 0]), { seconds: 3.5 });
  assert.ok(Math.abs(r.f.__flOmega) < 1e-3, `skręt wygasł (${r.f.__flOmega})`);
  assert.ok(Math.abs(r.f.angle) > 0.3, 'nowy kurs');
  const course = Math.atan2(r.f.vy, r.f.vx);
  assert.ok(Math.abs(Math.atan2(Math.sin(course - r.cam.yaw), Math.cos(course - r.cam.yaw))) < 0.01, 'kamera dogoniła kurs');
});

test('a turn with the cursor on the level of the centre keeps the height (the banked frame does not pull the nose down)', () => {
  for (const side of [0.35, -0.35]) {
    const r = flyWithCursor('multirole', [side, 0], { seconds: 4, z0: 250 });
    assert.ok(r.cam.roll * side > 0.02, 'kadr jest przechylony w stronę zakrętu');
    assert.ok(Math.abs(r.f.z - 250) < 1e-6 && Math.abs(r.f.vz) < 1e-9, `wysokość w zakręcie ${r.f.z}`);
  }
});

test('cursor back on the level of the centre levels the flight; above the centre the climb is steady', () => {
  // 0,6 s nurkowania, potem kursor w środek: pochylenie gaśnie, wysokość staje (nie leci dalej w dół do sufitu)
  const r = flyWithCursor('multirole', (t) => (t < 0.6 ? [0, -0.12] : [0, 0]), { seconds: 4, z0: 400 });
  const ceil = FIGHTER_FLIGHT_TUNE.altCeil - FIGHTER_PILOT_TUNE.ceilMargin;
  assert.ok(r.f.z < 395 && r.f.z > -ceil + 100, `po wyrównaniu z = ${r.f.z}`);
  assert.ok(Math.abs(r.f.vz) < 1e-6, `lot poziomy (vz = ${r.f.vz})`);
  const n = r.zs.length;
  assert.ok(Math.abs(r.zs[n - 1] - r.zs[n - 60]) < 1e-6, 'ostatnia sekunda bez zmiany wysokości');
  // stałe wychylenie w górę: pochylenie nosa ustala się na 2 × wychylenie (celownik nosa na wysokości kursora)
  const up = flyWithCursor('multirole', [0, 0.1], { seconds: 0.9, z0: -500 });
  const vh = Math.sqrt(up.f.vx * up.f.vx + up.f.vy * up.f.vy);
  const pitch = Math.atan2(up.f.vz, vh);
  const want = 2 * (0.1 - FIGHTER_PILOT_TUNE.aimDead) * FIGHTER_PILOT_TUNE.aimGainPitch;
  assert.ok(Math.abs(pitch - want) < 0.03, `pochylenie ${pitch} vs ${want}`);
  assert.ok(Math.abs(up.cam.pitch - pitch * PILOT_CAMERA_TUNE.pitchK) < 0.02, 'kamera pochylona o część pochylenia nosa');
});

test('the turn does not depend on the display rate (60 vs 240 frames per second)', () => {
  const a = flyWithCursor('multirole', [0.3, 0.1], { seconds: 2, fps: 60 });
  const b = flyWithCursor('multirole', [0.3, 0.1], { seconds: 2, fps: 240 });
  const da = Math.abs(Math.atan2(Math.sin(a.f.angle - b.f.angle), Math.cos(a.f.angle - b.f.angle)));
  assert.ok(da < 0.12, `kurs po 2 s: 60 kl/s ${a.f.angle}, 240 kl/s ${b.f.angle}`);
  assert.ok(Math.abs(a.f.z - b.f.z) < 25, `wysokość po 2 s: ${a.f.z} / ${b.f.z}`);
});

test('nose up climbs inside the climb rate and stops under the ceiling; level cursor holds the height', () => {
  const ceil = FIGHTER_FLIGHT_TUNE.altCeil - FIGHTER_PILOT_TUNE.ceilMargin;
  for (const id of ['multirole', 'interceptor', 'bomber']) {
    const up = flyWithCursor(id, [0, 0.3], { seconds: 6 });
    assert.ok(up.maxVz <= up.spec.climbRate + 1e-6, `${id}: |vz| ${up.maxVz} ≤ climbRate ${up.spec.climbRate}`);
    assert.ok(up.maxZ <= ceil + 1e-6, `${id}: wysokość ${up.maxZ} ≤ ${ceil}`);
    assert.ok(up.f.z > ceil - 2, `${id}: doszedł pod sufit (${up.f.z})`);
    assert.ok(Math.abs(up.f.vz) < 1, `${id}: pod sufitem bez prędkości pionowej`);
    const down = flyWithCursor(id, [0, -0.3], { seconds: 6 });
    assert.ok(down.f.z < -ceil + 2 && down.maxZ <= ceil + 1e-6, `${id}: dół ${down.f.z}`);
  }
  // lekko w górę przez pół sekundy (zakres lotu ±600 j. maszyna przecina w ~1,5 s), potem kursor w środek:
  // wysokość zostaje
  const { f, spec, st } = piloted('multirole');
  const dt = 1 / 60;
  st.aimYaw = 0; st.aimPitch = 0.12;
  for (let i = 0; i < 30; i++) physics(st, f, dt);
  assert.ok(f.z > 10 && f.z < ceil - 100 && f.vz > 0, `wznoszenie (${f.z})`);
  // prędkość pionowa = V · sin(pochylenia): nos (prędkość) wskazuje tam, gdzie kursor
  assert.ok(Math.abs(f.vz - st.throttle * spec.maxSpeed * Math.sin(0.12)) < 1, `vz ${f.vz}`);
  st.aimPitch = 0;
  for (let i = 0; i < 120; i++) physics(st, f, dt);
  const z1 = f.z;
  assert.ok(Math.abs(f.vz) < 1e-6, 'wyrównanie');
  for (let i = 0; i < 120; i++) physics(st, f, dt);
  assert.ok(Math.abs(f.z - z1) < 1e-6, 'wysokość trzymana');
});

test('flat flight (`?mysliwcePlasko=1`): no height, no vertical speed', () => {
  const { f, st } = piloted('multirole');
  st.flat = true;
  st.aimYaw = 0.5; st.aimPitch = 0.6;
  st.roll = 1;
  for (let i = 0; i < 240; i++) {
    physics(st, f, 1 / 60);
    assert.ok(f.z === 0 && f.vz === 0, 'z i vz zerami');
  }
});

test('throttle lever: W / S move it and it stays; the craft never stops', () => {
  const T = FIGHTER_PILOT_TUNE;
  const { f, spec, st } = piloted('multirole', { speedK: 0.9 });
  assert.ok(Math.abs(st.throttle - 0.9) < 1e-9, 'dźwignia z bieżącej prędkości');
  const dt = 1 / 60;
  st.throttleIn = -1;
  for (let i = 0; i < 240; i++) physics(st, f, dt);
  assert.equal(st.throttle, T.throttleMin);
  assert.ok(Math.abs(f.vx - spec.maxSpeed * T.throttleMin) < 1, `prędkość minimalna ${f.vx}`);
  st.throttleIn = 0;
  for (let i = 0; i < 60; i++) physics(st, f, dt);
  assert.equal(st.throttle, T.throttleMin, 'dźwignia zostaje');
  st.throttleIn = 1;
  for (let i = 0; i < 300; i++) physics(st, f, dt);
  assert.equal(st.throttle, 1);
  assert.ok(Math.abs(f.vx - spec.maxSpeed) < 1e-6, 'pełna prędkość');
  // przejęcie stojącej maszyny: dźwignia nie niżej niż 0,6
  const g = makeFighter('bomber');
  resetFighterPilot(st, g);
  assert.ok(st.throttle >= 0.6);
  assert.ok(Number.isNaN(st.aimYaw), 'nos jak leci, dopóki nie ma kursora');
});

test('without a cursor aim the craft keeps its course', () => {
  const { f, st } = piloted('multirole');
  f.vx = 600; f.vy = 600;
  for (let i = 0; i < 60; i++) physics(st, f, 1 / 60);
  assert.ok(Math.abs(Math.atan2(f.vy, f.vx) - Math.PI / 4) < 1e-9, 'kurs bez zmian');
});

// ------------------------------------------------------------------ manewry z wejścia

test('dodge on a key edge starts at once; held roll repeats after the pilot gap', () => {
  const dt = 1 / 60;
  const { f, st } = piloted('multirole');
  st.aimYaw = 0;
  physics(st, f, dt);
  requestPilotDodge(st, -1);
  assert.equal(physics(st, f, dt), FIGHTER_MANEUVER.DODGE, 'unik w tym samym kroku');
  assert.equal(st.dodge, 0, 'zgłoszenie zużyte');
  assert.equal(f.__mvDir, -1);
  while (fighterManeuverKind(f) !== 0) physics(st, f, dt);
  assert.ok(f.y < -5, `unik w lewo (y = ${f.y})`);
  // unik w przerwie: zgłoszenie czeka najwyżej dodgeBuffer i przepada
  requestPilotDodge(st, 1);
  let started = 0;
  for (let i = 0; i < Math.ceil(FIGHTER_PILOT_TUNE.dodgeBuffer * 60) + 2; i++) started = started || physics(st, f, dt);
  assert.equal(started, 0, 'unik w przerwie nie rusza');
  assert.equal(st.dodge, 0, 'zgłoszenie przepadło po buforze');
  // beczka trzymana: kolejne obroty po przerwie
  st.roll = 1;
  let rolls = 0;
  for (let i = 0; i < 60 * 4; i++) if (physics(st, f, dt) === FIGHTER_MANEUVER.ROLL) rolls++;
  const cycle = f.__mvDur + FIGHTER_MANEUVER_TUNE.gap + 2 * dt;
  assert.ok(rolls >= Math.floor(4 / cycle) && rolls <= Math.ceil(4 / cycle) + 1, `beczki w 4 s: ${rolls}`);
  st.roll = 0;
  for (let i = 0; i < 120; i++) physics(st, f, dt);
  assert.equal(fighterManeuverKind(f), 0, 'puszczony klawisz — beczka się kończy');
});

// ------------------------------------------------------------------ kamera

function camInput(o = {}) {
  return Object.assign({ dt: 1 / 60, x: 1000, y: -500, z: 120, yaw: 0.4, pitch: 0.1, mvx: 0, mvy: 0, mvz: 0, speedK: 0.5, radius: 14, aspect: 16 / 9 }, o);
}

test('camera: behind the craft on the nose line, a bit above, looking along the nose', () => {
  const T = PILOT_CAMERA_TUNE;
  const cam = createPilotCamera();
  const inp = camInput();
  stepPilotCamera(cam, inp);
  // układ THREE: y = −y gry
  const lp = 0.1 * T.pitchK;                                  // kamera pochyla się o część pochylenia nosa
  const look = [Math.cos(0.4) * Math.cos(lp), -Math.sin(0.4) * Math.cos(lp), Math.sin(lp)];
  const toCraft = [inp.x - cam.eye.x, -inp.y - cam.eye.y, inp.z - cam.eye.z];
  const along = toCraft[0] * look[0] + toCraft[1] * look[1] + toCraft[2] * look[2];
  const back = (inp.radius * T.backR + T.backBase) * (1 + T.speedBack * 0.5);
  assert.ok(Math.abs(cam.back - back) < 1e-9);
  assert.ok(along > back * 0.95 && along < back * 1.05, `maszyna ${along} j. przed okiem (odległość ${back})`);
  assert.ok(cam.eye.z > inp.z - Math.sin(lp) * back, 'oko nad linią patrzenia przez maszynę');
  const lookOut = [cam.target.x - cam.eye.x, cam.target.y - cam.eye.y, cam.target.z - cam.eye.z];
  const len = Math.sqrt(lookOut[0] ** 2 + lookOut[1] ** 2 + lookOut[2] ** 2);
  assert.ok(Math.abs(len - T.lookAhead) < 1e-6);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(lookOut[i] / len - look[i]) < 1e-9, 'kierunek patrzenia: kurs nosa, część pochylenia');
  assert.ok(Math.abs(cam.up.z - 1) < 1e-12, 'bez skrętu kadr poziomo');
  assert.ok(cam.fov >= T.fovBase && cam.fov <= T.fovBase + T.fovSpeed);
  assert.equal(cam.near, T.near);
});

test('camera: the look direction catches up with the nose exponentially, the same at any frame rate', () => {
  const run = (fps, seconds) => {
    const cam = createPilotCamera();
    stepPilotCamera(cam, camInput({ dt: 1 / fps, yaw: 0, pitch: 0 }));
    for (let i = 0; i < Math.round(seconds * fps); i++) stepPilotCamera(cam, camInput({ dt: 1 / fps, yaw: 1.0, pitch: 0.3 }));
    return cam;
  };
  const a = run(60, 0.3);
  const b = run(240, 0.3);
  const want = 1.0 * (1 - Math.exp(-PILOT_CAMERA_TUNE.follow * 0.3));
  assert.ok(Math.abs(a.yaw - want) < 1e-9 && Math.abs(b.yaw - want) < 1e-9, `kurs kamery ${a.yaw} / ${b.yaw} vs ${want}`);
  assert.ok(Math.abs(a.pitch - b.pitch) < 1e-9);
  const late = run(60, 3);
  assert.ok(Math.abs(late.yaw - 1.0) < 1e-6 && Math.abs(late.pitch - 0.3 * PILOT_CAMERA_TUNE.pitchK) < 1e-6, 'po 3 s kamera za nosem');
  // w zakręcie w prawo kadr przechyla się w prawo (góra kadru w stronę prawej ręki pilota), najwyżej rollMax
  assert.ok(a.roll > 0 && a.roll <= PILOT_CAMERA_TUNE.rollMax + 1e-12);
  const right = [-Math.sin(a.yaw), -Math.cos(a.yaw)];           // prawa strona pilota w układzie THREE
  assert.ok(a.up.x * right[0] + a.up.y * right[1] > 0, 'góra kadru w prawo');
  assert.ok(Math.abs(late.roll) < 1e-4, 'po zakręcie kadr wraca do poziomu');
  // przez ±π krótszą drogą
  const cam = createPilotCamera();
  stepPilotCamera(cam, camInput({ yaw: Math.PI - 0.1 }));
  for (let i = 0; i < 6; i++) stepPilotCamera(cam, camInput({ yaw: -Math.PI + 0.1 }));
  assert.ok(Math.abs(cam.yaw) > Math.PI - 0.11, `kurs kamery ${cam.yaw} został przy ±π`);
});

test('camera: a maneuver moves the craft in the frame, then the camera catches up', () => {
  const cam = createPilotCamera();
  stepPilotCamera(cam, camInput({ yaw: 0, pitch: 0 }));
  const eye0y = cam.eye.y;
  // przesunięcie manewru 200 j/s w bok (+y gry) przez 0,2 s — maszyna jedzie w bok, kamera zostaje w tyle
  let y = -500;
  for (let i = 0; i < 12; i++) { y += 200 / 60; stepPilotCamera(cam, camInput({ yaw: 0, pitch: 0, y, mvy: 200 })); }
  assert.ok(cam.ey > 15 && cam.ey < 40, `niedogonione przesunięcie ${cam.ey} j.`);
  const lag = -(cam.eye.y - eye0y);                         // ruch oka w osi y gry
  assert.ok(lag < (y + 500) * 0.6, `oko przesunęło się mniej niż maszyna (${lag} vs ${y + 500})`);
  for (let i = 0; i < 240; i++) stepPilotCamera(cam, camInput({ yaw: 0, pitch: 0, y }));
  assert.ok(Math.abs(cam.ey) < 1e-6, 'kamera dogoniła maszynę');
});

test('camera: pause holds the frame; reset starts from the craft pose; wide screens cap the horizontal angle', () => {
  const cam = createPilotCamera();
  stepPilotCamera(cam, camInput({ yaw: 0 }));
  stepPilotCamera(cam, camInput({ yaw: 1 }));
  const yaw = cam.yaw, roll = cam.roll;
  for (let i = 0; i < 10; i++) stepPilotCamera(cam, camInput({ dt: 0, yaw: 1 }));
  assert.ok(cam.yaw === yaw && cam.roll === roll, 'pauza: kamera stoi');
  resetPilotCamera(cam);
  stepPilotCamera(cam, camInput({ yaw: -2, pitch: -0.2 }));
  assert.ok(cam.yaw === -2 && cam.pitch === -0.2 * PILOT_CAMERA_TUNE.pitchK && cam.roll === 0 && cam.ex === 0, 'po resecie od pozy maszyny');
  // 32:9 — kąt poziomy nie przekracza hfovMax
  stepPilotCamera(cam, camInput({ aspect: 32 / 9, speedK: 1 }));
  const hfov = 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * (32 / 9)) * 180 / Math.PI;
  assert.ok(hfov <= PILOT_CAMERA_TUNE.hfovMax + 1e-6, `kąt poziomy ${hfov}`);
  assert.ok(cam.fov > 20, 'kąt pionowy rozsądny');
  // długa klatka (zacięcie) nie wyrzuca kamery
  stepPilotCamera(cam, camInput({ dt: 5, yaw: 0.5 }));
  assert.ok(Number.isFinite(cam.eye.x) && Number.isFinite(cam.yaw));
});
