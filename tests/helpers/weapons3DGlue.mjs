// Klej BRONI W 3D z index.html (myśliwce 3D, etap E4) do testów, które wycinają z gry pętlę pocisków, obronę
// punktową albo killRocketThreat: dokłada do zakresu `scope` moduł src/game/weapons3D.js, pas kadłuba, wyłącznik
// płasko (FIGHTER_AI_TUNE — atrapa { flat }) i funkcje kleju wycięte z index.html (te same, co w grze). Funkcje, które
// test podał w zakresie sam, zostają (np. atrapy).

import * as WEAPONS3D from '../../src/game/weapons3D.js';
import { hullBandOf } from '../../src/data/hullBands.js';
import { ciwsShotHitsRocket3D } from '../../src/game/rocketIntercept.js';
import { loadIndexFunction } from './indexSource.mjs';

const GLUE = [
  ['function fighters3DOn() {', 'fighters3DOn'],
  ['function isAirTarget(t) {', 'isAirTarget'],
  ['function airTargetZ(t) {', 'airTargetZ'],
  ['function isAntiAirWeapon(weapon) {', 'isAntiAirWeapon'],
  ['function bullet3DCandidate(b, npc, realNpc, craft, segX0, segY0, span, fromStepStart, hitT) {', 'bullet3DCandidate'],
  ['function bulletAboveWorld(b) {', 'bulletAboveWorld'],
  ['function flakFuseDz(b, e) {', 'flakFuseDz'],
  ['function stepTorpedoDescent(b, dt) {', 'stepTorpedoDescent'],
  ['function stepMissile3D(b, dt) {', 'stepMissile3D'],
  ['function rocketThreatCarrier(rb) {', 'rocketThreatCarrier'],
  ['function pdShotPitch(aim3D, out) {', 'pdShotPitch']
];

export function addWeapons3DGlue(html, scope) {
  for (const [k, v] of Object.entries(WEAPONS3D)) if (!(k in scope)) scope[k] = v;
  if (!('hullBandOf' in scope)) scope.hullBandOf = hullBandOf;
  // wyłącznik płasko — atrapa (fighterAI.js wymaga window przy imporcie); test 3D / płasko podmienia pole flat
  if (!('FIGHTER_AI_TUNE' in scope)) scope.FIGHTER_AI_TUNE = { flat: false };
  if (!('ciwsShotHitsRocket3D' in scope)) scope.ciwsShotHitsRocket3D = ciwsShotHitsRocket3D;
  if (!('_z3Cand' in scope)) scope._z3Cand = { t: -1, x: 0, y: 0, z: 0, shield: false, hex: false, node: -1, breach: false, deck: false };
  if (!('_z3Span' in scope)) scope._z3Span = new Float64Array(2);
  if (!('_torpGeom' in scope)) scope._torpGeom = { r: 50, halfLen: 50, halfWid: 50, axis: 0 };
  if (!('_torpTv' in scope)) scope._torpTv = { x: 0, y: 0 };
  if (!('_missileAim' in scope)) scope._missileAim = new Float64Array(4);
  if (!('_pdAim3D' in scope)) scope._pdAim3D = new Float64Array(4);
  if (!('_pdPitch' in scope)) scope._pdPitch = { cp: 1, sp: 0, dist: 0 };
  if (!('_shot3DVel' in scope)) scope._shot3DVel = { x: 0, y: 0 };
  if (!('_shot3D' in scope)) scope._shot3D = { z0: 0, ivz: 0, angle: 0, cp: 1, sp: 0, dist: 0 };
  if (!('_lead3D' in scope)) scope._lead3D = new Float64Array(4);
  for (const [header, name] of GLUE) {
    if (!(name in scope)) scope[name] = loadIndexFunction(html, header, name, scope);
  }
  return scope;
}
