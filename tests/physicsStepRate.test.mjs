import test from 'node:test';
import assert from 'node:assert/strict';
import { stepDecay120, ticksAt120, REF_STEP_DT } from '../src/game/stepDecay.js';

// Krok fizyki przełączany ?physHz (domyślnie 60 Hz od 2026-10-11). Stałe strojone „na krok
// 1/120 s” muszą dawać ten sam przebieg w czasie rzeczywistym przy 60/240 Hz,
// a przy 120 Hz — dokładnie te same wartości co przed przełącznikiem.

test('stepDecay120: przy kroku 1/120 s współczynnik bez zmian (bit w bit)', () => {
  assert.equal(REF_STEP_DT, 1 / 120);
  for (const k of [0.991, 0.99, 0.995, 1, 0.5]) assert.equal(stepDecay120(k, 1 / 120), k);
});

test('stepDecay120: ten sam zanik na sekundę przy 60 i 240 Hz', () => {
  const k = 0.991;
  const perSecond = Math.pow(k, 120);
  let v60 = 1;
  for (let i = 0; i < 60; i++) v60 *= stepDecay120(k, 1 / 60);
  let v240 = 1;
  for (let i = 0; i < 240; i++) v240 *= stepDecay120(k, 1 / 240);
  assert.ok(Math.abs(v60 - perSecond) < 1e-12, `${v60} vs ${perSecond}`);
  assert.ok(Math.abs(v240 - perSecond) < 1e-12, `${v240} vs ${perSecond}`);
});

test('ticksAt120: ten sam czas w krokach innej długości, przy 1/120 s wartość bez obróbki', () => {
  assert.equal(ticksAt120(12, 1 / 120), 12);
  assert.equal(ticksAt120(8.5, 1 / 120), 8.5);
  assert.equal(ticksAt120(12, 1 / 60), 6);
  assert.equal(ticksAt120(12, 1 / 240), 24);
  assert.equal(ticksAt120(1, 1 / 60), 1, 'co najmniej jeden krok');
});
