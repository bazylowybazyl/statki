// Pionowy pas kadłuba (src/data/hullBands.js, myśliwce 3D E3 — prześwit AI, separacja; E4 — pas trafień).
import test from 'node:test';
import assert from 'node:assert/strict';

import { HULL_BANDS, HULL_BAND_DEFAULT_HALF, hullBandOf, hullBandProfileId, hullBandForProfile } from '../src/data/hullBands.js';
import { HULL_RENDER_PROFILES } from '../src/data/ships.js';

test('bands from the Blender models; hulls without a model get the beam-engine ship column ±70', async () => {
  assert.deepEqual(hullBandForProfile('terran_frigate'), { zBot: -23, zTop: 25.5 });
  assert.deepEqual(hullBandForProfile('terran_destroyer'), { zBot: -34, zTop: 38 });
  assert.deepEqual(hullBandForProfile('terran_battleship'), { zBot: -86, zTop: 114.5 });
  assert.deepEqual(hullBandForProfile('terran_supercapital'), { zBot: -145, zTop: 199 });
  for (const id of ['atlas', 'pirate_battleship', 'terran_carrier', 'container_ship', null, 'nieznany']) {
    assert.deepEqual(hullBandForProfile(id), { zBot: -70, zTop: 70 }, String(id));
  }
  const { HULL_BODY_CONFIG } = await import('../src/game/hullBodies.js');
  assert.equal(HULL_BAND_DEFAULT_HALF, HULL_BODY_CONFIG.shipColumn, 'pas domyślny = słup okrętu silnika belek');
  for (const [id, [lo, hi]] of Object.entries(HULL_BANDS)) {
    assert.ok(HULL_RENDER_PROFILES[id], `${id}: profil kadłuba istnieje`);
    assert.ok(lo < 0 && hi > 0, `${id}: pas obejmuje płaszczyznę gry`);
  }
});

test('entity → profile like the image path: player model3DProfileId, NPC shipFrame, then type and side', () => {
  assert.equal(hullBandProfileId({ model3DProfileId: 'terran_battleship', type: 'atlas' }), 'terran_battleship');
  assert.equal(hullBandProfileId({ model3DProfileId: 'atlas' }), 'atlas');
  assert.equal(hullBandProfileId({ shipFrame: 'terran_destroyer', type: 'battleship' }), 'terran_destroyer');
  assert.equal(hullBandProfileId({ shipFrame: 'destroyer' }), 'terran_destroyer');
  assert.equal(hullBandProfileId({ type: 'battleship', isPirate: false }), 'terran_battleship');
  assert.equal(hullBandProfileId({ type: 'battleship', isPirate: true }), 'pirate_battleship');
  assert.equal(hullBandProfileId({ type: 'frigate_pd' }), 'terran_frigate');
  assert.equal(hullBandProfileId({ type: 'supercapital' }), 'terran_supercapital');
  assert.equal(hullBandProfileId({ type: 'carrier' }), 'terran_carrier');
});

test('hullBandOf caches on the entity (no allocation in loops) and follows a hull change', () => {
  const e = { type: 'battleship', isPirate: false };
  const a = hullBandOf(e);
  assert.equal(a.zTop, 114.5);
  assert.equal(hullBandOf(e), a, 'ten sam obiekt przy kolejnym odczycie');
  e.isPirate = true;
  const b = hullBandOf(e);
  assert.notEqual(b, a);
  assert.deepEqual([b.zBot, b.zTop], [-70, 70]);
});
