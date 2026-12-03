// Obraz wydobycia przy pochylonej kamerze (src/render/miningTilt.js): kotwica obrazu ciała (`viewZ`) z przejęcia,
// dziedziczona przez odłamy, przekazywana do workera; pole kotwic dla okruchów, dronów i laserów; przesunięcie obrazu
// ≡ rzut z wysokością z − kotwica (HUD strony liczy tak samo jak render).
import test from 'node:test';
import assert from 'node:assert/strict';

import { AsteroidMining as MiningBase, RockBody, createYield } from '../src/game/asteroidMining.js';
import { ROCK_TYPE_INDEX } from '../src/game/asteroidRockKinds.js';
import { MiningTiltField, bodyViewZ, bodyReach, MINING_TILT_MARGIN, MINING_TILT_FADE } from '../src/render/miningTilt.js';
import { createMiningPackState, packMiningFrame, createMiningReplica, applyMiningFrame } from '../src/render/miningSync.js';

class AsteroidMining extends MiningBase {
  constructor(o = {}) { super({ ...o, config: { rubble: false, ...(o.config || {}) } }); }
}
const lumpy = (shape, x, y, z) => 1 + 0.08 * Math.sin(3 * x + shape) * Math.cos(2 * y) + 0.05 * z * z;
function rockRecord(type, r, id = 4242) {
  return {
    id, x: 1000, y: 2000, r, d: 2 * r, shape: 3, type: ROCK_TYPE_INDEX[type],
    qx: 0, qy: 0, qz: 0, qw: 1, ax: 0, ay: 0, az: 1, spin: 0, phase: 0, sx: 1, sy: 1, sz: 1, seed: 0.37
  };
}

test('kotwica obrazu: przejęcie daje z skały pola, odłamy dziedziczą ją po rodzicu', () => {
  const sys = new AsteroidMining({ radiusAt: lumpy, seed: 7 });
  const z = -300 * 1.45;
  const b = sys.activate(rockRecord('ice', 300), { z });
  assert.equal(b.viewZ, z, 'viewZ = z z przejęcia (ten sam, z którym warstwa pasa przesuwała skałę)');
  assert.equal(bodyViewZ(b), z);
  const res = sys.detonate(b, b.p[0], b.p[1], b.p[2], 1, createYield());
  assert.equal(res.outcome, 'breach');
  assert.ok(res.bodies.length >= 1, 'są odłamy-ciała');
  for (const piece of res.bodies) {
    assert.equal(piece.viewZ, z, 'odłam ma kotwicę rodzica, nie własny środek');
    assert.notEqual(piece.p[2], z, 'środek odłamu leży gdzie indziej niż kotwica');
  }
});

test('kotwica obrazu: bez viewZ — bieżący środek ciała', () => {
  const b = new RockBody({ type: 0, r: 100, cs: 20, nx: 4, ny: 4, nz: 4 });
  b.p[2] = -77;
  assert.ok(Number.isNaN(b.viewZ));
  assert.equal(bodyViewZ(b), -77);
});

test('worker: replika ciała dostaje kotwicę obrazu z wiadomości klatki', () => {
  const sys = new AsteroidMining({ radiusAt: lumpy, seed: 7 });
  const b = sys.activate(rockRecord('copper', 260), { z: -377 });
  const msg = packMiningFrame(sys, null, createMiningPackState(), null);
  const rep = applyMiningFrame(msg, createMiningReplica(), RockBody);
  const r = rep.mining.bodies.find((x) => x.id === b.id);
  assert.ok(r, 'replika ciała');
  assert.equal(r.viewZ, -377);
});

test('pole kotwic: pełna w obrysie z zapasem, liniowo gaśnie, 0 dalej; najbliższe ciało wygrywa', () => {
  const body = (x, y, viewZ) => ({ alive: true, p: [x, y, viewZ + 50], viewZ, cs: 20, nx: 10, ny: 10, nz: 10 });
  const a = body(0, 0, -400);
  const reach = bodyReach(a) + MINING_TILT_MARGIN;
  const f = new MiningTiltField(1).build([a, body(20000, 0, -900), { alive: false, p: [0, 0, 0], viewZ: -5000, cs: 1, nx: 1, ny: 1, nz: 1 }]);
  assert.equal(f.n, 2, 'martwe ciało pominięte, pojemność rośnie sama');
  assert.equal(f.anchorAt(0, 0), -400);
  assert.equal(f.anchorAt(reach - 1, 0), -400, 'w obrysie z zapasem — pełna kotwica');
  assert.ok(Math.abs(f.anchorAt(reach + MINING_TILT_FADE / 2, 0) - (-200)) < 1e-9, 'w połowie wygaszania — połowa');
  assert.equal(f.anchorAt(reach + MINING_TILT_FADE + 1, 0), 0, 'za wygaszeniem — bez przesunięcia (statek, dok dronów)');
  assert.equal(f.anchorAt(20000, 0), -900, 'drugie ciało — jego kotwica');
});

test('przesunięcie obrazu o −A · (tkx, tky) ≡ rzut z wysokością z − A (HUD strony = render)', () => {
  // rzut strony (index.html worldToScreenInto): obrót kadru R(−roll), potem dy · cos − z · sin; osie gry (y w dół)
  const proj = (x, y, z, tilt, roll) => {
    const c = Math.cos(roll), s = Math.sin(roll);
    const rx = c * x + s * y, ry = -s * x + c * y;
    return [rx, ry * Math.cos(tilt) - z * Math.sin(tilt)];
  };
  for (const [tilt, roll] of [[0.698, 0], [0.698, 0.4], [0.5, -1.1]]) {
    const tk = Math.tan(tilt);
    const tkx = tk * Math.sin(roll), tky = tk * Math.cos(roll);   // asteroidBelt._computeView (osie sceny)
    const x = 1234, y = -567, z = -300, A = -870;
    // scena: (x, −y) − A · (tkx, tky) → gra: (x − tkx · A, y + tky · A)
    const shifted = proj(x - tkx * A, y + tky * A, z, tilt, roll);
    const lifted = proj(x, y, z - A, tilt, roll);
    assert.ok(Math.abs(shifted[0] - lifted[0]) < 1e-9 && Math.abs(shifted[1] - lifted[1]) < 1e-9, `tilt ${tilt}, roll ${roll}`);
  }
});
