// Szybka ścieżka strzału lasera PD (NPC).
//
// AI (processAutonomousWeapons) zna cel i już sprawdziło linię ognia na
// sojuszników, więc strzał PD nie skanuje świata — testuje tylko swój cel:
//   1. tarczę: wejście wiązki w obrys blokującej tarczy (shieldSystem),
//   2. kadłub: sweep po węzłach kadłuba na belkach na odcinku wiązki przyciętym do okręgu
//      kadłuba, a bez kadłuba na belkach (myśliwce) — sam okrąg, jak ogólna ścieżka.
// Dawniej każda wiązka PD przechodziła przez wszystkie NPC, stacje, platformy,
// wraki i segmenty ringu, sortowała kandydatów i robiła raymarch po heksach —
// tysiące razy na sekundę w bitwie (docs/AUDYT-wydajnosc-bitwa-2026-09-24.md, 2.2).
//
// Pudło = wiązka do pełnego zasięgu bez trafienia. Wynik ląduje w `out`
// (obiekt wielokrotnego użytku), bez alokacji.

import { bandSpan } from './weapons3D.js';

// Tolerancja kierunku wiązki lasera PD do rakiety [rad, ~tan] — jak `aimTolerance` lasera gracza w ciwsStep.
export const PD_LASER_ROCKET_AIM_TOL = 0.1;

export function createPdBeamHit() {
  return { dist: 0, entity: null, kind: null, shield: false };
}

function clearHit(out, range) {
  out.dist = range;
  out.entity = null;
  out.kind = null;
  out.shield = false;
  return out;
}

function finishHit(out, entity, dist, shield, playerShip) {
  out.dist = dist;
  out.entity = entity;
  out.shield = shield;
  // Te same klasy co ogólna ścieżka (classifyBeamHitEntity w index.html) —
  // cel PD z AI to okręt, myśliwiec albo gracz, nigdy stacja ani wrak.
  if (entity === playerShip) out.kind = 'player';
  else if (entity.isRingSegment) out.kind = 'ring';
  else if (entity.hp !== undefined && entity.maxHp !== undefined) out.kind = 'npc';
  else out.kind = 'world';
  return out;
}

/**
 * @param out     wynik z createPdBeamHit()
 * @param x0,y0   wylot lufy
 * @param dirX,dirY kierunek wiązki (jednostkowy)
 * @param range   zasięg wiązki
 * @param target  cel wybrany przez AI
 * @param deps    { shieldRayEnter(e, x0, y0, dirX, dirY, maxT) → t | −1, sweepImpact(e, x0, y0, x1, y1, r),
 *                  hullRadius(e), playerShip }
 */
export function resolvePdBeamHit(out, x0, y0, dirX, dirY, range, target, deps) {
  clearHit(out, range);
  if (!target || !(range > 0)) return out;
  // Rakieta/torpeda (pocisk z `bullets` albo zastępnik rakiety 3D — rocketSystem3D.syncThreats): wiązka
  // przechodzi przez nią, gdy kierunek lufy mija ją o najwyżej PD_LASER_ROCKET_AIM_TOL (jak laser PD gracza
  // w ciwsStep) — trafienie `kind: 'rocket'`, zestrzelenie robi wołający (fireWeaponCore → killRocketThreat).
  if (target.type === 'rocket' || target.type === 'torpedo') {
    if (!(target.life > 0) || target.dead) return out;
    const rx = target.x - x0;
    const ry = target.y - y0;
    const along = rx * dirX + ry * dirY;
    if (!(along > 0) || along > range) return out;
    const perp = Math.abs(rx * dirY - ry * dirX);
    if (perp > along * PD_LASER_ROCKET_AIM_TOL + (Number(target.r) || 0)) return out;
    out.dist = Math.sqrt(rx * rx + ry * ry);
    out.entity = target;
    out.kind = 'rocket';
    return out;
  }
  const entity = target._realEntity || target;
  if (entity.dead || entity.destroyed || entity.removed) return out;
  const tx = entity.pos ? entity.pos.x : entity.x;
  const ty = entity.pos ? entity.pos.y : entity.y;
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return out;

  const fx = tx - x0;
  const fy = ty - y0;
  const along = fx * dirX + fy * dirY;
  const perpSq = fx * fx + fy * fy - along * along;
  const playerShip = deps.playerShip;

  // 1. Tarcza. Wejście w obrys jak w ogólnej ścieżce (dawniej okrąg o promieniu
  //    tarczy w stronę lufy — przy długim kadłubie wiązka kończyła się w powietrzu
  //    albo przechodziła przez tarczę przy dziobie).
  const shieldT = deps.shieldRayEnter ? deps.shieldRayEnter(entity, x0, y0, dirX, dirY, range) : -1;
  if (shieldT >= 0) return finishHit(out, entity, shieldT, true, playerShip);

  // 2. Kadłub. Okrąg kadłuba przycina wiązkę do odcinka nad siatką — sweep po
  //    węzłach dostaje małe pudło komórek zamiast całej wiązki.
  const hullR = deps.hullRadius(entity);
  if (!(hullR > 0) || perpSq > hullR * hullR) return out;
  const half = Math.sqrt(hullR * hullR - perpSq);
  const tEnter = Math.max(0, along - half);
  const tExit = Math.min(range, along + half);
  if (tEnter > tExit) return out;

  // Kadłub na belkach (hullBodies.js) — sweep daje pierwszy węzeł na drodze.
  if (entity.beamHull && deps.sweepImpact) {
    const sx0 = x0 + dirX * tEnter;
    const sy0 = y0 + dirY * tEnter;
    const sx1 = x0 + dirX * tExit;
    const sy1 = y0 + dirY * tExit;
    const sweep = deps.sweepImpact(entity, sx0, sy0, sx1, sy1, 0);
    if (!sweep || !(sweep.t >= 0)) return out;
    const dist = tEnter + (tExit - tEnter) * sweep.t;
    return finishHit(out, entity, dist, false, playerShip);
  }

  // 3. Bez kadłuba na belkach (myśliwce): okrąg kadłuba.
  return finishHit(out, entity, tEnter, false, playerShip);
}

// BROŃ W 3D (myśliwce 3D, etap E4; src/game/weapons3D.js): wiązka z wysokości z0 w kierunku 3D (dirX, dirY, dirZ —
// jednostkowy), `range` i wynik `out.dist` — długość 3D. Cel w powietrzu: maszyna (`fighter`) — kula o promieniu
// encji, pocisk z rozgrywką 3D (`z3`, torpeda lotnicza) — odległość od promienia w 3D jak w 2D; rakieta 2D — rzut
// w poziomie (wysokość rakiety to obraz). Okręt — PAS kadłuba: odcinek promienia, na którym z leży w [zBot, zTop]
// (deps.bandOf), idzie dawną drogą 2D (tarcza, kadłub) od punktu wejścia w pas — wiązka nad / pod pasem mija okręt.
const _band3 = new Float64Array(2);
export function resolvePdBeamHit3D(out, x0, y0, z0, dirX, dirY, dirZ, range, target, deps) {
  clearHit(out, range);
  if (!target || !(range > 0)) return out;
  const hd = Math.sqrt(dirX * dirX + dirY * dirY);
  if (target.type === 'rocket' || target.type === 'torpedo') {
    if (!(target.life > 0) || target.dead) return out;
    const rx = target.x - x0;
    const ry = target.y - y0;
    const rz = target.z3 === true ? (Number(target.z) || 0) - z0 : 0;
    // rakieta 2D: kierunek w poziomie (jak dawna ścieżka), długość — 3D
    const ux = target.z3 === true ? dirX : (hd > 1e-9 ? dirX / hd : 1);
    const uy = target.z3 === true ? dirY : (hd > 1e-9 ? dirY / hd : 0);
    const uz = target.z3 === true ? dirZ : 0;
    const along = rx * ux + ry * uy + rz * uz;
    if (!(along > 0) || along > range) return out;
    const d2 = rx * rx + ry * ry + rz * rz;
    const perp = Math.sqrt(Math.max(0, d2 - along * along));
    if (perp > along * PD_LASER_ROCKET_AIM_TOL + (Number(target.r) || 0)) return out;
    out.dist = target.z3 === true || hd <= 1e-9 ? Math.sqrt(d2) : Math.sqrt(d2) / hd;
    out.entity = target;
    out.kind = 'rocket';
    return out;
  }
  const entity = target._realEntity || target;
  if (entity.dead || entity.destroyed || entity.removed) return out;
  const tx = entity.pos ? entity.pos.x : entity.x;
  const ty = entity.pos ? entity.pos.y : entity.y;
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return out;
  if (entity.fighter === true) {
    // Maszyna: kula (promień encji) na promieniu 3D.
    const tz = Number(entity.z) || 0;
    const fx = tx - x0;
    const fy = ty - y0;
    const fz = tz - z0;
    const along = fx * dirX + fy * dirY + fz * dirZ;
    const perpSq = fx * fx + fy * fy + fz * fz - along * along;
    const r = deps.hullRadius(entity);
    if (!(r > 0) || perpSq > r * r) return out;
    const tEnter = Math.max(0, along - Math.sqrt(r * r - perpSq));
    if (tEnter > range) return out;
    return finishHit(out, entity, tEnter, false, deps.playerShip);
  }
  // Okręt: pas kadłuba na promieniu (parametr — droga w poziomie s; z = z0 + s · tg pochylenia).
  if (!(hd > 1e-6)) return out;
  const rangeH = range * hd;
  const tanP = dirZ / hd;
  const band = deps.bandOf ? deps.bandOf(entity) : null;
  let s0 = 0;
  let s1 = rangeH;
  if (band) {
    if (!bandSpan(z0, z0 + tanP * rangeH, band.zBot, band.zTop, _band3)) return out;
    s0 = _band3[0] * rangeH;
    s1 = _band3[1] * rangeH;
  }
  const ux = dirX / hd;
  const uy = dirY / hd;
  resolvePdBeamHit(out, x0 + ux * s0, y0 + uy * s0, ux, uy, s1 - s0, entity, deps);
  if (out.entity === null) { out.dist = range; return out; }
  out.dist = (s0 + out.dist) / hd;
  return out;
}

