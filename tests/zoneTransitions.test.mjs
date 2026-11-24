// Strefa w grze (etap 1A): automat przejść (charge → out → hold → in → settle), rejestr efektów, `fade`, onPhase,
// wznowienie od `hold` po przeładowaniu (src/game/zone/zoneTransitions.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createZoneTransitions, createTransitionFx, FADE_FX, ZONE_PHASES, defaultCover, transitionSessionRecord,
  parseTransitionSession
} from '../src/game/zone/zoneTransitions.js';

const run = (m, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) m.step(dt); };

test('fade: out 0,35 s do czerni, hold czeka na release i minHold, in 0,35 s, koniec', () => {
  const fx = createTransitionFx();
  const phases = [];
  const m = createZoneTransitions({ fx, onPhase: (kind, phase) => phases.push(`${kind}:${phase}`) });
  assert.ok(m.start('depart', { seed: 7, params: { dirX: 1, dirY: 0 } }));
  assert.equal(m.phase, 'out', 'charge 0 s — od razu out');
  assert.ok(m.locked);
  run(m, 0.2);
  assert.ok(m.cover > 0.4 && m.cover < 0.8);
  run(m, 0.3);
  assert.equal(m.phase, 'hold');
  assert.equal(m.cover, 1);
  run(m, 2);
  assert.equal(m.phase, 'hold', 'bez release hold trwa');
  m.release();
  m.step(1 / 60);
  assert.equal(m.phase, 'in');
  assert.ok(m.cover > 0.9, 'in zaczyna od pełnego zakrycia (czas czekania nie skraca rozjaśnienia)');
  run(m, 0.4);
  assert.equal(m.active, false);
  assert.equal(m.cover, 0);
  assert.deepEqual(phases, ['depart:charge', 'depart:out', 'depart:hold', 'depart:in', 'depart:settle', 'depart:done']);
  assert.equal(m.last.seed, 7);
});

test('rejestr: wpis efektu zmienia czasy i krzywą zakrycia; minHold', () => {
  const fx = createTransitionFx();
  fx.register('arrive', { durations: { charge: 1, out: 1.5, in: 2.5, settle: 0.5 }, minHold: 0.3, cover: (ph, u) => (ph === 'out' ? u * u : defaultCover(ph, u)) });
  const m = createZoneTransitions({ fx });
  m.start('arrive');
  assert.equal(m.phase, 'charge');
  assert.equal(m.cover, 0);
  run(m, 1.01);
  assert.equal(m.phase, 'out');
  run(m, 0.75);
  assert.ok(Math.abs(m.cover - 0.25) < 0.05, `cover ${m.cover}`);
  run(m, 0.8);
  assert.equal(m.phase, 'hold');
  m.release();
  m.step(0.1);
  assert.equal(m.phase, 'hold', 'minHold 0,3 s');
  run(m, 0.25);
  assert.equal(m.phase, 'in');
  run(m, 2.55);
  assert.equal(m.phase, 'settle');
  assert.equal(m.locked, false, 'sterowanie wraca na początku settle');
  run(m, 0.55);
  assert.equal(m.active, false);
  assert.equal(fx.get('depart'), FADE_FX, 'reszta rodzajów — fade');
});

test('wznowienie od hold (przeładowanie) i rekord sessionStorage', () => {
  const m = createZoneTransitions({ fx: createTransitionFx() });
  m.start('arrive', { seed: 42, params: { targetName: 'Tau Ceti', tint: '#ffd' } });
  run(m, 0.5);
  const rec = transitionSessionRecord(m.current);
  assert.deepEqual(rec, { kind: 'arrive', seed: 42, params: { targetName: 'Tau Ceti', tint: '#ffd' } });
  const back = parseTransitionSession(JSON.stringify(rec), 'arrive');
  assert.deepEqual(back, rec);
  assert.deepEqual(parseTransitionSession(JSON.stringify(rec), 'intercept'), { kind: 'intercept', seed: 0, params: {} }, 'inny rodzaj w adresie — rekord domyślny');
  assert.equal(parseTransitionSession('x', 'nieznany'), null);
  const m2 = createZoneTransitions({ fx: createTransitionFx() });
  m2.start(back.kind, { ...back, from: 'hold' });
  assert.equal(m2.phase, 'hold');
  assert.equal(m2.cover, 1);
  assert.ok(m2.current.resumed);
  m2.release();
  run(m2, 0.5);
  assert.equal(m2.active, false);
});

test('jedno przejście naraz, abort, nieznany rodzaj', () => {
  const m = createZoneTransitions({ fx: createTransitionFx() });
  const seen = [];
  m.onPhase((k, p) => seen.push(p));
  assert.ok(m.start('mapOpen'));
  assert.equal(m.start('mapClose'), false);
  m.abort();
  assert.equal(m.active, false);
  assert.equal(seen.at(-1), 'abort');
  assert.throws(() => m.start('teleport'));
  assert.deepEqual(ZONE_PHASES, ['charge', 'out', 'hold', 'in', 'settle']);
});
