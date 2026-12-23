// Rzeźba biegunów Saturna: sześciokąt i oko tam, gdzie na mapie, gładko do zera poza czapą, tylko w wypieku Saturna.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BIEGUN, rzezbaBiegunaCpu } from '../src/3d/olbrzymy/biegunSaturna.js';
import { PRZEPLYWY } from '../src/3d/olbrzymy/przeplywy.js';
import { SATURN_ATMOSPHERE } from '../src/data/saturnAtmosphere.js';

test('oko jest zapadnięte, otacza je ściana ok. 75 km, a sześciokąt ma sześć boków w fazie mapy', () => {
  const P = SATURN_ATMOSPHERE.poles.north, H = SATURN_ATMOSPHERE.hexagon;
  const dno = rzezbaBiegunaCpu(89.95, 0), sciana = Math.max(...Array.from({ length: 60 }, (_, i) => rzezbaBiegunaCpu(90 - P.eyewall - i * 0.02, 0)));
  assert.ok(sciana - dno > 65 && sciana - dno < 90, `${sciana - dno}`);
  // promień uskoku w kierunku u: wierzchołek dalej od bieguna niż środek boku
  const promien = (u) => { for (let t = 11; t < 20; t += 0.01) if (rzezbaBiegunaCpu(90 - t, u) > BIEGUN.wnetrze / 2) return t; };
  for (let k = 0; k < H.sides; k++) assert.ok(promien(H.phaseU + k * 60) - promien(H.phaseU + k * 60 + 30) > 1.2);
});
test('poza czapami zero, bez skoków', () => {
  for (const s of [65, 40, 0, -40, -80]) assert.ok(Math.abs(rzezbaBiegunaCpu(s, 100)) < 0.2, `${s}`);
  for (let s = 60; s < 90; s += 0.01) assert.ok(Math.abs(rzezbaBiegunaCpu(s, 77) - rzezbaBiegunaCpu(s + 0.01, 77)) < 3.5);
});
test('rzeźbę ma tylko Saturn', () => { for (const [k, w] of Object.entries(PRZEPLYWY)) assert.equal(!!w.rzezba, k === 'saturn'); });
