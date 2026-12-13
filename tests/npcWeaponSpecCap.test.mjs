import test from 'node:test';
import assert from 'node:assert/strict';

import { SHIPS } from '../src/data/ships.js';
import { resolveNpcSpecFrameId, pickEvenlyByAngle } from '../src/game/npcWeaponSpec.js';

// Layout „jak z hpEditor.v1”: dużo więcej gniazd niż spec, rozstawionych
// dookoła kadłuba (obie burty, dziób, rufa). Kolejność zapisu celowo po burtach
// — najpierw cała lewa, potem cała prawa — żeby „pierwsze N” dało jedną burtę.
function oversizedLayout({ main = 24, aux = 30, missile = 12 } = {}) {
  const out = [];
  let id = 0;
  for (const [type, count] of [['main', main], ['aux', aux], ['missile', missile]]) {
    const half = Math.ceil(count / 2);
    for (let i = 0; i < count; i++) {
      const side = i < half ? -1 : 1; // lewa burta najpierw
      const k = i < half ? i : i - half;
      const span = Math.max(1, half - 1);
      out.push({ id: `hp_${id++}`, type, x: -300 + (600 * k) / span, y: side * (80 + (k % 3) * 20), rot: 0 });
    }
  }
  return out;
}

test('rama ze shipFrame, a bez niej z typu; myśliwiec bez ramy', () => {
  assert.equal(resolveNpcSpecFrameId({ shipFrame: 'pirate_destroyer', type: 'frigate' }, SHIPS), 'pirate_destroyer');
  assert.equal(resolveNpcSpecFrameId({ type: 'frigate_pd', isPirate: false }, SHIPS), 'terran_frigate');
  // Pirat bez ramy — sloty kadłuba TN tej klasy (piraci na kadłubach Terra Novy, 2026-12-02); jawna rama piracka wyżej.
  // Niszczyciel piratów ma własny model i ramę (Reaver z Blendera, 2026-12-03).
  assert.equal(resolveNpcSpecFrameId({ type: 'destroyer', isPirate: true }, SHIPS), 'pirate_destroyer');
  // Pancernik piratów też (Iron Skull z Blendera, 2026-12-04).
  assert.equal(resolveNpcSpecFrameId({ type: 'battleship', isPirate: true }, SHIPS), 'pirate_battleship');
  assert.equal(resolveNpcSpecFrameId({ type: 'battleship' }, SHIPS), 'terran_battleship');
  assert.equal(resolveNpcSpecFrameId({ type: 'carrier' }, SHIPS), 'terran_carrier');
  assert.equal(resolveNpcSpecFrameId({ type: 'fighter' }, SHIPS), null);
});

test('pickEvenlyByAngle: deterministyczny, całość przy k ≥ n, pusto przy k = 0', () => {
  const slots = oversizedLayout({ main: 0, aux: 10, missile: 0 });
  const a = pickEvenlyByAngle(slots, 4).map((hp) => hp.id);
  const b = pickEvenlyByAngle(slots, 4).map((hp) => hp.id);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, 4, 'bez powtórzeń');
  assert.equal(pickEvenlyByAngle(slots, 99).length, 10);
  assert.equal(pickEvenlyByAngle(slots, 0).length, 0);
  assert.equal(pickEvenlyByAngle([], 3).length, 0);
});
