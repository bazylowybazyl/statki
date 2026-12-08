// Ruch kamery i okrętu w przejściach strefy (src/game/zone/zoneJumpChoreo.js). Skok z pola bitwy (`disengage`): w
// `charge` Atlas dostaje rozkaz trzymania kursu skoku, w `out` — rozpęd do punktu przed dziobem; kamera odjeżdża CZŁONEM
// PRZEJŚCIOWYM log(zoom) (nie zoomem gracza). Granica układu (`depart`, `arrive`): bez rozkazów, kamera układu odjeżdża
// w `out` wylotu i dojeżdża w `in` przylotu, kamera strefy dostaje człon `zoomFxLog` kontrolera (gdy pole istnieje).
// Wygładzony powrót po przerwaniu; rozkaz gracza nie jest zdejmowany przy sprzątaniu; wyłącznik (`?przejscia=fade`).
// node --test tests/zoneJumpChoreo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { installZoneJumpChoreo, zoneJumpCourse, zoneJumpZoomLogAt, zoneFxZoomLogAt, ZONE_JUMP_CHOREO } from '../src/game/zone/zoneJumpChoreo.js';
import { ZONE_FX_ZOOM } from '../src/render/zoneFxLook.js';
import { createTransitionFx, createZoneTransitions } from '../src/game/zone/zoneTransitions.js';
import { installZoneFxSpecs } from '../src/game/zone/zoneFxSpecs.js';

function world(on = true, zone = undefined) {
  const fx = createTransitionFx();
  installZoneFxSpecs('', fx);
  const m = createZoneTransitions({ fx });
  const ship = { pos: { x: 1000, y: 2000 }, angle: 0.4, command: null };
  const choreo = installZoneJumpChoreo(m, {
    ship, zone, enabled: () => on,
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

test('człon kamery układu: skok z pola — dojazd i odjazd; wylot — odjazd w out; przylot — daleko w hold, dojazd w in', () => {
  const C = ZONE_JUMP_CHOREO;
  const far = Math.log(C.outZoom);
  assert.equal(zoneJumpZoomLogAt('disengage', 'charge', 0), 0);
  assert.ok(Math.abs(zoneJumpZoomLogAt('disengage', 'charge', 1) - Math.log(C.chargeZoom)) < 1e-12);
  assert.ok(Math.abs(zoneJumpZoomLogAt('disengage', 'out', 0) - Math.log(C.chargeZoom)) < 1e-12, 'ciągłość charge → out');
  assert.ok(Math.abs(zoneJumpZoomLogAt('disengage', 'out', 1) - far) < 1e-12);
  // wylot: bez ładowania, odjazd od zoomu gracza
  assert.equal(zoneJumpZoomLogAt('depart', 'charge', 1), 0);
  assert.equal(zoneJumpZoomLogAt('depart', 'out', 0), 0);
  assert.ok(Math.abs(zoneJumpZoomLogAt('depart', 'out', 1) - far) < 1e-12);
  // przylot: świat odsłania się daleko i kamera dojeżdża do zoomu gracza
  assert.equal(zoneJumpZoomLogAt('arrive', 'out', 0.8), 0, 'out przylotu jest nad sceną strefy');
  assert.equal(zoneJumpZoomLogAt('arrive', 'hold', 0.5), far);
  assert.ok(Math.abs(zoneJumpZoomLogAt('arrive', 'in', 0) - far) < 1e-12, 'ciągłość hold → in');
  assert.equal(Math.abs(zoneJumpZoomLogAt('arrive', 'in', 1)), 0);
  let prevD = Infinity;
  let prevA = -Infinity;
  for (let u = 0; u <= 1.0001; u += 0.02) {
    const d = zoneJumpZoomLogAt('depart', 'out', u);
    const a = zoneJumpZoomLogAt('arrive', 'in', u);
    assert.ok(d <= prevD + 1e-12 && zoneJumpZoomLogAt('disengage', 'out', u) <= Math.log(C.chargeZoom) + 1e-12, `odjazd monotoniczny (u=${u})`);
    assert.ok(a >= prevA - 1e-12, `dojazd monotoniczny (u=${u})`);
    prevD = d;
    prevA = a;
  }
  for (const phase of ['hold', 'in', 'settle', 'done']) assert.equal(zoneJumpZoomLogAt('depart', phase, 0.5), 0);
  assert.equal(zoneJumpZoomLogAt('arrive', 'settle', 0.5), 0);
  for (const kind of ['intercept', 'mapOpen', 'mapClose']) {
    for (const phase of ['charge', 'out', 'hold', 'in', 'settle']) assert.equal(zoneJumpZoomLogAt(kind, phase, 0.8), 0);
  }
});

test('skok z pola bitwy: charge — kurs skoku; out — rozpęd przed dziób, kamera odjeżdża; hold — rozkaz oddany, człon 0', () => {
  const w = world();
  w.m.start('disengage', { params: { dirX: Math.SQRT1_2, dirY: -Math.SQRT1_2 } });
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

test('granica układu: wylot i przylot bez rozkazów dla okrętu; kamera układu odjeżdża w out wylotu i dojeżdża w in przylotu', () => {
  // wylot
  const w = world();
  const mine = { type: 'move', target: { x: 5, y: 5 } };
  w.ship.command = mine;
  w.m.start('depart', { params: { dirX: 1, dirY: 0 } });
  assert.equal(w.m.phase, 'out', 'bez ładowania');
  let last = 0;
  let maxStep = 0;
  let atHold = null;
  const cam = () => { const z = w.choreo.zoomLog(w.m.current, 1 / 60); maxStep = Math.max(maxStep, Math.abs(z - last)); last = z; };
  w.run('hold', () => { assert.equal(w.ship.command, mine, 'okręt leci swoim kursem'); if (w.m.phase !== 'hold') cam(); else atHold = last; });
  assert.ok(atHold < Math.log(0.2), `przed zakryciem kamera daleko (${Math.exp(atHold).toFixed(3)} × zoom)`);
  assert.ok(maxStep < 0.12, `odjazd bez skoków (${maxStep})`);
  assert.equal(w.choreo.zoomLog(w.m.current, 1 / 60), 0, 'hold wylotu: człon 0 (scena układu schowana)');
  w.run('done');
  assert.equal(w.ship.command, mine);
  // przylot
  const a = world();
  a.m.start('arrive', { params: { dirX: 1, dirY: 0 } });
  let any = 0;
  a.run('hold', () => { if (a.m.phase === 'out') any = Math.max(any, Math.abs(a.choreo.zoomLog(a.m.current, 1 / 60))); });
  assert.equal(any, 0, 'out przylotu: kamera układu bez członu');
  const far = Math.log(ZONE_JUMP_CHOREO.outZoom);
  assert.equal(a.choreo.zoomLog(a.m.current, 1 / 60), far, 'hold przylotu: świat odsłoni się daleko');
  a.m.release();
  let prev = far;
  let steps = 0;
  for (let i = 0; i < 4000 && a.m.active && a.m.phase !== 'settle'; i++) {
    a.m.step(1 / 60);
    if (a.m.phase !== 'in') continue;
    const z = a.choreo.zoomLog(a.m.current, 1 / 60);
    assert.ok(z >= prev - 1e-9 && z <= 1e-9, 'dojazd monotoniczny');
    assert.ok(z - prev < 0.12, 'dojazd bez skoków');
    prev = z;
    steps++;
  }
  assert.ok(steps > 60 && prev > -0.05, `koniec in: kamera przy zoomie gracza (${prev})`);
  assert.equal(a.ship.command, null);
});

test('człon zoomu strefy (zoomFxLog): wylot — z bliska do zoomu lotu w in, przylot — wjazd w out; 0 poza tym, po końcu i po przerwaniu; brak pola — pominięte', () => {
  const zone = { zoomFxLog: 0 };
  const w = world(true, zone);
  const close = Math.log(ZONE_FX_ZOOM.close / ZONE_FX_ZOOM.flight);
  assert.ok(close > 1, 'zoom z bliska jest wyraźnie większy od zoomu lotu');
  w.m.start('depart', { params: { dirX: 1, dirY: 0 } });
  w.run('hold', () => { if (w.m.phase === 'out') assert.equal(zone.zoomFxLog, 0, 'out wylotu jest nad sceną układu'); });
  assert.ok(Math.abs(zone.zoomFxLog - close) < 1e-9, 'hold wylotu: kamera strefy już z bliska');
  w.m.release();
  let prev = close;
  let n = 0;
  for (let i = 0; i < 4000 && w.m.active; i++) {
    w.m.step(1 / 60);
    if (w.m.phase !== 'in') continue;
    assert.ok(zone.zoomFxLog <= prev + 1e-9 && zone.zoomFxLog >= -1e-9, 'odjazd strefy monotoniczny');
    assert.ok(prev - zone.zoomFxLog < 0.1, 'odjazd strefy bez skoków');
    prev = zone.zoomFxLog;
    n++;
  }
  assert.ok(n > 60 && prev < 0.02, `koniec in: zoom lotu (${prev})`);
  assert.equal(zone.zoomFxLog, 0, 'po przejściu 0');
  // przylot: wjazd w gwiazdę
  w.m.start('arrive', { params: { dirX: 1, dirY: 0 } });
  prev = 0;
  w.run('hold', () => {
    if (w.m.phase !== 'out') return;
    assert.ok(zone.zoomFxLog >= prev - 1e-9 && zone.zoomFxLog - prev < 0.1, 'wjazd monotoniczny, bez skoków');
    prev = zone.zoomFxLog;
  });
  assert.ok(Math.abs(zone.zoomFxLog - close) < 1e-9, 'hold przylotu: z bliska');
  assert.equal(zoneFxZoomLogAt({ kind: 'arrive', phase: 'in', u: 0.3 }), 0, 'in przylotu jest nad sceną układu');
  w.m.abort();
  assert.equal(zone.zoomFxLog, 0, 'przerwanie zeruje człon');
  // inne przejścia nie ruszają pola
  for (const kind of ['intercept', 'disengage', 'mapOpen', 'mapClose']) {
    const v = world(true, zone);
    v.m.start(kind, { params: { dirX: 1, dirY: 0 } });
    v.run('done', () => assert.equal(zone.zoomFxLog, 0, kind));
  }
  // kontroler bez pola: nic nie dopisujemy
  const bare = {};
  const b = world(true, bare);
  b.m.start('depart', { params: { dirX: 1, dirY: 0 } });
  b.run('done');
  assert.equal('zoomFxLog' in bare, false);
  // wyłącznik: pole zostaje 0
  const offZone = { zoomFxLog: 0 };
  const off = world(false, offZone);
  off.m.start('depart', { params: { dirX: 1, dirY: 0 } });
  off.run('done', () => assert.equal(offZone.zoomFxLog, 0));
});

test('przerwanie i cudzy rozkaz: kamera wraca płynnie, rozkaz gracza zostaje; inne przejścia i wyłącznik — bez zmian', () => {
  const w = world();
  w.m.start('disengage', { params: { dirX: 1, dirY: 0 } });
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
  // przejścia bez ruchu kamery układu i bez rozkazów
  for (const kind of ['intercept', 'mapOpen', 'mapClose']) {
    const v = world();
    v.m.start(kind, { params: { dirX: 1, dirY: 0 } });
    let any = 0;
    v.run('done', () => { any = Math.max(any, Math.abs(v.choreo.zoomLog(v.m.current, 1 / 60))); });
    assert.equal(v.ship.command, null, kind);
    assert.equal(any, 0, kind);
  }
  // wyłącznik
  for (const kind of ['depart', 'arrive', 'disengage']) {
    const off = world(false);
    off.m.start(kind, { params: { dirX: 1, dirY: 0 } });
    let any = 0;
    off.run('done', () => { any = Math.max(any, Math.abs(off.choreo.zoomLog(off.m.current, 1 / 60))); });
    assert.equal(off.ship.command, null, kind);
    assert.equal(any, 0, kind);
  }
});
