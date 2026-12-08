// Pilotowanie myśliwca przez gracza (prototyp 2026-12-03): krok sterowania, pilot z manewrami i kamera zza maszyny
// bez alokacji (gorąca pętla: krok fizyki i klatka). Osobny plik — jeden kształt encji w procesie.
import test from 'node:test';
import assert from 'node:assert/strict';

import { getFighterSquadronDef } from '../src/data/fighterSquadrons.js';
import { setFighterIntent, stepFighterFlight } from '../src/game/flight/fighterFlight.js';
import {
  createFighterPilotState, pilotAimFromScreen, requestPilotDodge, resetFighterPilot, stepFighterPilot
} from '../src/game/fighterPilot.js';
import { createPilotCamera, stepPilotCamera } from '../src/game/pilotCamera.js';
import { untilSteady, allocatedBytes } from './helpers/alokacje.mjs';

test('pilot control step, maneuvers and the chase camera do not allocate', async () => {
  const def = getFighterSquadronDef('multirole');
  const f = { id: 1, x: 0, y: 0, vx: def.maxSpeed * 0.8, vy: 0, angle: 0, fighter: true, squadronId: def.id, accel: def.accel,
    maxSpeed: def.maxSpeed, radius: def.radius, z: 0, vz: 0 };
  setFighterIntent(f, f.vx, 0);
  const st = createFighterPilotState();
  resetFighterPilot(st, f);
  const cam = createPilotCamera();
  const inp = { dt: 1 / 120, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, mvx: 0, mvy: 0, mvz: 0, speedK: 0, radius: def.radius, aspect: 16 / 9 };
  let n = 0;
  let rolls = 0;
  const frame = () => {
    n++;
    // kursor krąży wokół środka kadru; co jakiś czas unik, w połowie czasu trzymana beczka
    const a = n * 0.013;
    pilotAimFromScreen(st, 0.3 * Math.cos(a), 0.1 * Math.sin(a), cam.yaw, cam.pitch);
    st.throttleIn = (n % 600) < 300 ? 1 : -1;
    st.roll = (n % 900) < 450 ? 1 : 0;
    if (n % 257 === 0) requestPilotDodge(st, (n & 1) ? 1 : -1);
    if (n % 2 === 0) {
      if (stepFighterPilot(st, f, 1 / 60) === 1) rolls++;
      stepFighterFlight(f, 1 / 60);
      f.x += f.vx / 60; f.y += f.vy / 60; f.z += f.vz / 60;
    }
    const vh = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
    inp.x = f.x; inp.y = f.y; inp.z = f.z;
    inp.yaw = f.angle;
    inp.pitch = Math.atan2(f.vz, vh > 1 ? vh : 1);
    inp.mvx = f.__mvK ? f.__mvVx : 0;
    inp.mvy = f.__mvK ? f.__mvVy : 0;
    inp.mvz = f.__mvK ? f.__mvVz : 0;
    inp.speedK = vh / def.maxSpeed;
    stepPilotCamera(cam, inp);
  };
  for (let i = 0; i < 6000; i++) frame();
  const bytes = await untilSteady(() => allocatedBytes(frame, 4000), (b) => b < 4096, { warm: () => { for (let i = 0; i < 1000; i++) frame(); } });
  assert.ok(rolls > 3, `beczki w pomiarze (${rolls})`);
  assert.ok(Number.isFinite(f.x) && Number.isFinite(cam.eye.x) && Math.abs(f.z) <= 600 + 1e-6, 'stan skończony, sufit');
  assert.ok(bytes < 4096, `alokacje ${bytes} B na 4000 klatek (2000 kroków fizyki)`);
});
