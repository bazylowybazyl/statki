// Kadr modeli okrętów w workerze renderu (2026-12-08, koszt zbliżenia kamery): okręt poza kadrem nie dostaje egzemplarza
// modelu (pełnej geometrii ani budowanej skóry) — jak strona w trybie off (shipModel3DInView), z zapasem i histerezą.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shipModelInView, DRAW_BOX_MARGIN_PX, SHIP_MODEL_VIEW_ENTER, SHIP_MODEL_VIEW_STAY } from '../src/render/drawBox.js';

const cull = { x: 0, y: 0, halfW: 3000, halfH: 1500, drawHalfW: 1000, drawHalfH: 500 };
const ent = (x, y, radius) => ({ pos: { x, y }, radius });

test('shipModelInView: w kadrze, poza kadrem, zapas co najmniej jak strona (promień, min. 300 j.)', () => {
  assert.equal(shipModelInView(ent(0, 0, 200), cull, 1), true);
  // strona: |x − cx| ≤ drawHalfW + max(r, 300) — tu też (zapas worker ≥ strona)
  assert.equal(shipModelInView(ent(1000 + 300, 0, 100), cull, 1), true);
  assert.equal(shipModelInView(ent(0, 500 + 800, 800), cull, 1), true);
  // daleko poza
  assert.equal(shipModelInView(ent(5000, 0, 200), cull, 1), false);
  assert.equal(shipModelInView(ent(0, -4000, 200), cull, 1), false);
});

test('shipModelInView: histereza — okręt z kadru wypada dalej, niż do niego wchodzi', () => {
  const enter = 1000 + 300 + DRAW_BOX_MARGIN_PX + 1000 * SHIP_MODEL_VIEW_ENTER;
  const stay = 1000 + 300 + DRAW_BOX_MARGIN_PX + 1000 * SHIP_MODEL_VIEW_STAY;
  assert.ok(stay > enter);
  const x = (enter + stay) / 2;
  assert.equal(shipModelInView(ent(x, 0, 100), cull, 1, false), false);
  assert.equal(shipModelInView(ent(x, 0, 100), cull, 1, true), true);
  assert.equal(shipModelInView(ent(stay + 1, 0, 100), cull, 1, true), false);
});

test('shipModelInView: bez pudła rysowania (przed pierwszą stroną) — każdy okręt', () => {
  assert.equal(shipModelInView(ent(1e7, 1e7, 10), null, 1), true);
  assert.equal(shipModelInView(ent(1e7, 1e7, 10), { x: 0, y: 0, drawHalfW: NaN, drawHalfH: NaN }, 1), true);
  assert.equal(shipModelInView(ent(1e7, 1e7, 10), { x: 0, y: 0, drawHalfW: 0, drawHalfH: 0 }, 1), true);
});

test('worker podaje modelom test kadru (nie inView: null), A/B ?statkiKadr=0; moduł modeli podaje histerezę', () => {
  const w = readFileSync(new URL('../src/render/render.worker.js', import.meta.url), 'utf8');
  assert.match(w, /syncShipModels3D\(\{[^}]*inView: st\.modelViewAll \? null : st\.modelInView/);
  assert.match(w, /st\.shipModelInView\(e, st\.cull, st\.cam\.zoom, was\)/);
  assert.match(w, /statkiKadr=0/);
  const m = readFileSync(new URL('../src/3d/ships3d/shipModels3DGame.js', import.meta.url), 'utf8');
  assert.match(m, /p\.inView\(e, _instances\.get\(e\)\?\.frame === _frame - 1\)/);
});
