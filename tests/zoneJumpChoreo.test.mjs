// Choreografia skoku w strefę (src/game/zone/zoneJumpChoreo.js): w `charge` Atlas dostaje rozkaz trzymania kursu
// skoku, w `out` — rozpęd do punktu przed dziobem i odjazd kamery, w `hold` rozkaz i zoom wracają; inne przejścia bez
// zmian; przerwanie oddaje zoom; rozkaz gracza nie jest nadpisywany przy sprzątaniu; wyłącznik (`?przejscia=fade`).
// node --test tests/zoneJumpChoreo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { installZoneJumpChoreo, zoneJumpCourse, ZONE_JUMP_CHOREO } from '../src/game/zone/zoneJumpChoreo.js';
import { createTransitionFx, createZoneTransitions } from '../src/game/zone/zoneTransitions.js';
import { installZoneFxSpecs } from '../src/game/zone/zoneFxSpecs.js';

function world(on = true) {
  const fx = createTransitionFx();
  installZoneFxSpecs('', fx);
  const m = createZoneTransitions({ fx });
  const ship = { pos: { x: 1000, y: 2000 }, angle: 0.4, command: null };
  const camera = { zoom: 0.5, targetZoom: 0.5, minZoom: 0.035, maxZoom: 3.2 };
  const choreo = installZoneJumpChoreo(m, {
    ship, camera, enabled: () => on,
    setCommand: (c) => { ship.command = c; }, getCommand: () => ship.command,
    approach: (x, y, arrival) => ({ type: 'approach', target: { x, y }, arrival })
  });
  const run = (untilPhase) => {
    for (let i = 0; i < 4000 && m.active && m.phase !== untilPhase; i++) { if (m.phase === 'hold') m.release(); m.step(1 / 60); }
  };
  return { m, ship, camera, choreo, run };
}

test('kurs skoku: z rekordu przejścia, a bez kierunku — kąt statku', () => {
  assert.ok(Math.abs(zoneJumpCourse({ dirX: Math.SQRT1_2, dirY: -Math.SQRT1_2 }, 2) + Math.PI / 4) < 1e-9);
  assert.equal(zoneJumpCourse({ dirX: 0, dirY: 0 }, 1.25), 1.25);
  assert.equal(zoneJumpCourse(null, 0.5), 0.5);
});

test('wylot: charge — kurs na róg i lekki dojazd kamery; out — rozpęd przed dziób i odjazd; hold — sprzątanie', () => {
  const w = world();
  w.m.start('depart', { params: { dirX: Math.SQRT1_2, dirY: -Math.SQRT1_2 } });
  assert.equal(w.ship.command.type, 'hold');
  assert.ok(Math.abs(w.ship.command.faceAngle + Math.PI / 4) < 1e-9);
  assert.ok(Math.abs(w.camera.targetZoom - 0.5 * ZONE_JUMP_CHOREO.chargeZoom) < 1e-9);
  w.run('out');
  assert.equal(w.ship.command.type, 'approach');
  const t = w.ship.command.target;
  const a = Math.atan2(t.y - 2000, t.x - 1000);
  assert.ok(Math.abs(a + Math.PI / 4) < 1e-9, 'punkt rozpędu na kursie skoku');
  assert.ok(Math.abs(Math.hypot(t.x - 1000, t.y - 2000) - ZONE_JUMP_CHOREO.runway) < 1e-3);
  assert.ok(Math.abs(w.camera.targetZoom - 0.5 * ZONE_JUMP_CHOREO.outZoom) < 1e-9, 'kamera odjeżdża');
  assert.equal(w.camera.zoom, 0.5, 'zoom prowadzi sprężyna kamery gry — moduł pisze tylko cel');
  w.camera.zoom = 0.09;
  w.run('hold');
  assert.equal(w.ship.command, null);
  assert.equal(w.camera.targetZoom, 0.5);
  assert.equal(w.camera.zoom, 0.5, 'hold: zoom sprzed skoku od razu');
  assert.equal(w.choreo.state.active, false);
});

test('skok z pola bitwy: bez kierunku w rekordzie kursem jest kąt Atlasa; odjazd nie schodzi poniżej minZoom', () => {
  const w = world();
  w.camera.zoom = w.camera.targetZoom = 0.1;
  w.m.start('disengage', { params: { dirX: 0, dirY: 0 } });
  assert.equal(w.ship.command.faceAngle, 0.4);
  w.run('out');
  assert.equal(w.camera.targetZoom, w.camera.minZoom);
  assert.ok(Math.abs(Math.atan2(w.ship.command.target.y - 2000, w.ship.command.target.x - 1000) - 0.4) < 1e-9);
});

test('przerwanie i cudzy rozkaz: zoom wraca, rozkaz gracza zostaje; inne przejścia i wyłącznik — bez zmian', () => {
  const w = world();
  w.m.start('depart', { params: { dirX: 1, dirY: 0 } });
  const mine = w.ship.command;
  const other = { type: 'move', target: { x: 0, y: 0 } };
  w.ship.command = other;
  w.m.abort();
  assert.equal(w.ship.command, other, 'rozkaz inny niż nasz nie jest zdejmowany');
  assert.notEqual(mine, other);
  assert.equal(w.camera.targetZoom, 0.5);
  // przejścia bez skoku w układzie
  for (const kind of ['arrive', 'intercept', 'mapOpen', 'mapClose']) {
    const v = world();
    v.m.start(kind, { params: { dirX: 1, dirY: 0 } });
    v.run('hold');
    assert.equal(v.ship.command, null, kind);
    assert.equal(v.camera.targetZoom, 0.5, kind);
  }
  // wyłącznik
  const off = world(false);
  off.m.start('depart', { params: { dirX: 1, dirY: 0 } });
  off.run('hold');
  assert.equal(off.ship.command, null);
  assert.equal(off.camera.targetZoom, 0.5);
});
