import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzPerf } from '../dema/ladowanie-cytadeli/perf.js';

test('P pokazuje historię narysowanych klatek i skoki również sprzed włączenia', () => {
  const fps = {}, skoki = { classList: { toggle() {} } }, ostatni = {};
  const wykres = {
    clearRect() { this.czerwone = 0; },
    fillRect() { if (this.fillStyle === '#ff826d') this.czerwone++; }
  };
  const pola = {
    '[data-fps]': fps, '[data-skoki]': skoki, '[data-ostatni]': ostatni,
    canvas: { width: 400, height: 60, getContext: () => wykres }
  };
  const panel = { hidden: true, querySelector: s => pola[s] };
  const perf = utworzPerf({ querySelector: () => panel });
  let t = 0;
  for (; t <= 1000; t += 10) perf.klatka(t);
  perf.klatka(t += 110);
  assert.equal(fps.textContent, undefined);
  perf.przelacz();
  perf.klatka(t += 10);
  assert.equal(panel.hidden, false);
  assert.equal(skoki.textContent, 1);
  assert.equal(ostatni.textContent, '120,0 ms');
  assert.equal(wykres.czerwone, 1);
  for (let i = 0; i < 550; i++) perf.klatka(t += 10);
  assert.equal(fps.textContent, 100);
  assert.equal(skoki.textContent, 0);
  assert.equal(wykres.czerwone, 0);
  assert.equal(ostatni.textContent, '120,0 ms');
  perf.klatka(t += 2000);
  assert.equal(ostatni.textContent, '—');
  assert.equal(skoki.textContent, 0);
  perf.przelacz();
  assert.equal(panel.hidden, true);
});
