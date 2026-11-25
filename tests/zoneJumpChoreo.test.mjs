// Choreografia skoku w strefę (src/game/zone/zoneJumpChoreo.js): w `charge` Atlas dostaje rozkaz trzymania kursu
// skoku, w `out` — rozpęd do punktu przed dziobem; kamera odjeżdża CZŁONEM PRZEJŚCIOWYM log(zoom) (nie zoomem gracza):
// lekki dojazd w `charge`, odjazd do outZoom w `out`, 0 w `hold`, wygładzony powrót po przerwaniu; inne przejścia bez
// zmian; rozkaz gracza nie jest zdejmowany przy sprzątaniu; wyłącznik (`?przejscia=fade`).
// node --test tests/zoneJumpChoreo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { installZoneJumpChoreo, zoneJumpCourse, zoneJumpZoomLogAt, ZONE_JUMP_CHOREO } from '../src/game/zone/zoneJumpChoreo.js';
import { createTransitionFx, createZoneTransitions } from '../src/game/zone/zoneTransitions.js';
import { installZoneFxSpecs } from '../src/game/zone/zoneFxSpecs.js';

function world(on = true) {
  const fx = createTransitionFx();
  installZoneFxSpecs('', fx);
  const m = createZoneTransitions({ fx });
  const ship = { pos: { x: 1000, y: 2000 }, angle: 0.4, command: null };
  const choreo = installZoneJumpChoreo(m, {
    ship, enabled: () => on,
    setCommand: (c) => { ship.command = c; }, getCommand: () => ship.command,
    approach: (x, y, arrival) => ({ type: 'approach', target: { x, y }, arrival })
  });
  const run = (untilPhase, each = null) => {
    for (let i = 0; i < 4000 && m.active && m.phase !== untilPhase; i++) {
      if (m.phase === 'hold') m.release();
      m.step(1 / 60);
      if (each) each();
    }
  };
  return { m, ship, choreo, run };
}

test('kurs skoku: z rekordu przejścia, a bez kierunku — kąt statku', () => {
  assert.ok(Math.abs(zoneJumpCourse({ dirX: Math.SQRT1_2, dirY: -Math.SQRT1_2 }, 2) + Math.PI / 4) < 1e-9);
  assert.equal(zoneJumpCourse({ dirX: 0, dirY: 0 }, 1.25), 1.25);
  assert.equal(zoneJumpCourse(null, 0.5), 0.5);
});

test('człon kamery: charge — lekki dojazd, out — odjazd do outZoom monotonicznie, reszta faz i inne przejścia — 0', () => {
  const C = ZONE_JUMP_CHOREO;
  assert.equal(zoneJumpZoomLogAt('depart', 'charge', 0), 0);
  assert.ok(Math.abs(zoneJumpZoomLogAt('depart', 'charge', 1) - Math.log(C.chargeZoom)) < 1e-12);
  assert.ok(Math.abs(zoneJumpZoomLogAt('depart', 'out', 0) - Math.log(C.chargeZoom)) < 1e-12, 'ciągłość charge → out');
  assert.ok(Math.abs(zoneJumpZoomLogAt('disengage', 'out', 1) - Math.log(C.outZoom)) < 1e-12);
  let prev = Infinity;
  for (let u = 0; u <= 1.0001; u += 0.02) {
    const z = zoneJumpZoomLogAt('depart', 'out', u);
    assert.ok(z <= prev + 1e-12, `odjazd monotoniczny (u=${u})`);
    prev = z;
  }
  for (const phase of ['hold', 'in', 'settle', 'done']) assert.equal(zoneJumpZoomLogAt('depart', phase, 0.5), 0);
  for (const kind of ['arrive', 'intercept', 'mapOpen', 'mapClose']) assert.equal(zoneJumpZoomLogAt(kind, 'out', 0.8), 0);
});

test('wylot: charge — kurs na róg; out — rozpęd przed dziób, kamera odjeżdża; hold — rozkaz oddany, człon 0', () => {
  const w = world();
  w.m.start('depart', { params: { dirX: Math.SQRT1_2, dirY: -Math.SQRT1_2 } });
  assert.equal(w.ship.command.type, 'hold');
  assert.ok(Math.abs(w.ship.command.faceAngle + Math.PI / 4) < 1e-9);
  let maxStep = 0;
  let last = 0;
  const cam = () => { const z = w.choreo.zoomLog(w.m.current, 1 / 60); maxStep = Math.max(maxStep, Math.abs(z - last)); last = z; };
  w.run('out', cam);
  assert.ok(last > 0.05, 'koniec charge: kamera lekko bliżej');
  assert.equal(w.ship.command.type, 'approach');
  const t = w.ship.command.target;
  assert.ok(Math.abs(Math.atan2(t.y - 2000, t.x - 1000) + Math.PI / 4) < 1e-9, 'punkt rozpędu na kursie skoku');
  assert.ok(Math.abs(Math.hypot(t.x - 1000, t.y - 2000) - ZONE_JUMP_CHOREO.runway) < 1e-3);
  let atHold = null;
  w.run('hold', () => { if (w.m.phase !== 'hold') cam(); else atHold = last; });
  assert.ok(atHold < Math.log(0.2), `tuż przed błyskiem kamera daleko (${Math.exp(atHold).toFixed(3)} × zoom)`);
  assert.ok(maxStep < 0.12, `człon bez skoków (${maxStep})`);
  assert.equal(w.ship.command, null);
  assert.equal(w.choreo.zoomLog(w.m.current, 1 / 60), 0, 'hold: człon od razu 0');
  assert.equal(w.choreo.state.active, false);
  assert.ok(Math.abs(w.choreo.zoomFloor(0.5) - 0.5 * ZONE_JUMP_CHOREO.outZoom * 0.9) < 1e-12);
});

test('skok z pola bitwy: bez kierunku w rekordzie kursem jest kąt Atlasa', () => {
  const w = world();
  w.m.start('disengage', { params: { dirX: 0, dirY: 0 } });
  assert.equal(w.ship.command.faceAngle, 0.4);
  w.run('out');
  assert.ok(Math.abs(Math.atan2(w.ship.command.target.y - 2000, w.ship.command.target.x - 1000) - 0.4) < 1e-9);
});

test('przerwanie i cudzy rozkaz: kamera wraca płynnie, rozkaz gracza zostaje; inne przejścia i wyłącznik — bez zmian', () => {
  const w = world();
  w.m.start('depart', { params: { dirX: 1, dirY: 0 } });
  let z = 0;
  w.run('out');
  for (let i = 0; i < 70; i++) { w.m.step(1 / 60); z = w.choreo.zoomLog(w.m.current, 1 / 60); }
  assert.ok(z < -0.3, 'w out kamera już odjechała');
  const other = { type: 'move', target: { x: 0, y: 0 } };
  w.ship.command = other;
  w.m.abort();
  assert.equal(w.ship.command, other, 'rozkaz inny niż nasz nie jest zdejmowany');
  const z1 = w.choreo.zoomLog(null, 1 / 60);
  assert.ok(z1 < 0 && z1 > z, 'po przerwaniu człon wraca stopniowo, nie skokiem');
  for (let i = 0; i < 240; i++) z = w.choreo.zoomLog(null, 1 / 60);
  assert.equal(z, 0);
  // przejścia bez skoku w układzie
  for (const kind of ['arrive', 'intercept', 'mapOpen', 'mapClose']) {
    const v = world();
    v.m.start(kind, { params: { dirX: 1, dirY: 0 } });
    let any = 0;
    v.run('hold', () => { any = Math.max(any, Math.abs(v.choreo.zoomLog(v.m.current, 1 / 60))); });
    assert.equal(v.ship.command, null, kind);
    assert.equal(any, 0, kind);
  }
  // wyłącznik
  const off = world(false);
  off.m.start('depart', { params: { dirX: 1, dirY: 0 } });
  let any = 0;
  off.run('hold', () => { any = Math.max(any, Math.abs(off.choreo.zoomLog(off.m.current, 1 / 60))); });
  assert.equal(off.ship.command, null);
  assert.equal(any, 0);
});
