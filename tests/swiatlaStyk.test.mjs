// Styk części świateł okrętów: układ rekordu i lista bez alokacji (`src/3d/swiatlaOkretow/styk.js`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CIEN, KROK_REKORDU, POLE, RODZAJ, RekordySwiatel, utworzWejscie } from '../src/3d/swiatlaOkretow/styk.js';

test('pola rekordu mają osobne miejsca i mieszczą się w kroku', () => {
  const m = Object.values(POLE);
  assert.equal(new Set(m).size, m.length);
  assert.ok(Math.min(...m) === 0 && Math.max(...m) < KROK_REKORDU);
  for (const E of [RODZAJ, CIEN]) assert.equal(new Set(Object.values(E)).size, Object.keys(E).length);
});

test('nowy rekord jest czysty także po poprzedniej klatce, a pełna lista odmawia', () => {
  const L = new RekordySwiatel(2), a = L.nowy(), b = L.nowy();
  assert.deepEqual([a, b, L.nowy(), L.pominiete], [0, KROK_REKORDU, -1, 1]);
  L.dane.fill(7);
  L.zacznij();
  const o = L.nowy();
  assert.equal(o, 0);
  for (let i = 0; i < KROK_REKORDU; i++) assert.equal(L.dane[o + i], i === POLE.ND ? 1 : i === POLE.OKRET ? -1 : 0);
  assert.equal(L.n, 1);
});

test('wejście startuje z zapalonymi światłami w próżni, a każde wywołanie daje własny obiekt', () => {
  const a = utworzWejscie(), b = utworzWejscie();
  assert.equal(a.wl, true);
  assert.deepEqual([a.moc, a.mocInnych, a.osrodek.tlo, a.osrodek.n, a.sciany.n, a.szukacz.wl], [1, 1, 0, 0, 0, false]);
  assert.ok(a.sciany.dane !== b.sciany.dane && a.szukacz !== b.szukacz);
});
