// Myśliwce 3D, etap E3: pilot z przeszkodą-kadłubem (sprawdzenie pasa w każdym kroku, awaryjne wypchnięcie) bez
// alokacji. Osobny plik: jeden kształt encji (inne testy w procesie robią wywołania pilota polimorficznymi).
import test from 'node:test';
import assert from 'node:assert/strict';

import { getFighterSquadronDef } from '../src/data/fighterSquadrons.js';
import { stepFighterFlight, setFighterIntent, setFighterAltitude, setFighterHullObstacle } from '../src/game/flight/fighterFlight.js';
import { untilSteady, allocatedBytes } from './helpers/alokacje.mjs';

function makeFighter(sq, o = {}) {
  const def = getFighterSquadronDef(sq);
  return Object.assign({ id: 1, x: 0, y: 0, vx: 0, vy: 0, angle: 0, fighter: true, squadronId: def.id, accel: def.accel,
    maxSpeed: def.maxSpeed, radius: def.radius, z: 0, vz: 0 }, o);
}

test('pilot with a hull obstacle (check every step, emergency push) does not allocate', async () => {
  // Pilot to gorąca pętla (każdy krok fizyki każdego myśliwca). Mózg (20 Hz) alokuje jak przed E3 (Math.hypot
  // i pakowanie liczb w dawnych gałęziach) — część 3D dokłada ~30 B na takt (pomiar w raporcie E3).
  const f = makeFighter('multirole', { x: -1500, y: 50, vx: 1500, z: 40, vz: 0 });
  setFighterIntent(f, 1500, 0);
  setFighterAltitude(f, 40);
  const step = () => {
    setFighterHullObstacle(f, 0, 0, 0, 0, 0, 800, 250, -86, 114.5);
    for (let k = 0; k < 3; k++) {
      stepFighterFlight(f, 1 / 60);
      f.x += f.vx / 60; f.y += f.vy / 60; f.z += f.vz / 60;
    }
    if (f.x > 1500) { f.x = -1500; f.z = 40; f.vz = 0; }   // znów w pas nad obrysem — kolejne wypchnięcie
  };
  for (let i = 0; i < 3000; i++) step();
  const bytes = await untilSteady(() => allocatedBytes(step, 2000), (b) => b < 4096, { warm: () => { for (let i = 0; i < 500; i++) step(); } });
  assert.ok(f.__flPushN > 10, 'wypchnięcia w pomiarze');
  assert.ok(bytes < 4096, `alokacje ${bytes} B na 2000 taktów (6000 kroków pilota)`);
});
