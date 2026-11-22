// src/ai/aiUtils.js

import { isCloakHidden } from '../game/cloak.js';
import { isOutOfAction } from '../game/outOfAction.js';
import { getFighterSquadronDef } from '../data/fighterSquadrons.js';

const _clampTurnOut = { vx: 0, vy: 0 };
export function clampTurnVec(vx, vy, wantVx, wantVy, dt, maxDeg, out = _clampTurnOut) {
  // NaN recovery: if current velocity is NaN, treat as zero (stationary)
  if (!Number.isFinite(vx)) vx = 0;
  if (!Number.isFinite(vy)) vy = 0;
  if (!Number.isFinite(wantVx) || !Number.isFinite(wantVy)) { out.vx = vx; out.vy = vy; return out; }
  const maxRad = (maxDeg * Math.PI / 180) * dt;
  const a = Math.atan2(vy, vx);
  const b = Math.atan2(wantVy, wantVx);
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const lim = Math.max(-maxRad, Math.min(maxRad, d));
  const speed = Math.hypot(wantVx, wantVy);
  const ang = a + lim;
  out.vx = Math.cos(ang) * speed;
  out.vy = Math.sin(ang) * speed;
  return out;
}

const _leadAimOut = { x: 0, y: 0 };
/**
 * Punkt wyprzedzenia dla pocisku o prędkości wylotowej `projSpeed`.
 *
 * Pocisk dziedziczy 100% prędkości strzelca (src/game/carrierVelocity.js), więc
 * liczy się ruch celu WZGLĘDEM strzelca: w jego układzie pocisk leci prosto
 * z prędkością wylotową, a cel z prędkością v_celu − v_strzelca. Zwracany punkt
 * leży w tym układzie — kierunek od strzelca do niego to kierunek lufy, a odległość
 * = droga pocisku względem strzelca (zapalnik flaku).
 *
 * `shooterVel` — prędkość punktu wylotu ({x, y}). Bez niej strzelec stoi — tak
 * liczy np. sterowanie myśliwca (kurs na przechwycenie, nie lufa).
 */
export function getLeadAim(shooter, target, projSpeed, out = _leadAimOut, shooterVel = null) {
  const helperWindow = typeof window !== 'undefined' ? window : null;
  const targetX = typeof helperWindow?.getTargetX === 'function'
    ? helperWindow.getTargetX(target)
    : (target?.pos ? target.pos.x : (target?.worldX ?? target?.x));
  const targetY = typeof helperWindow?.getTargetY === 'function'
    ? helperWindow.getTargetY(target)
    : (target?.pos ? target.pos.y : (target?.worldY ?? target?.y));
  // ?? only catches null/undefined, NOT NaN — guard explicitly
  let vx = target.vx ?? target.vel?.x ?? 0;
  let vy = target.vy ?? target.vel?.y ?? 0;
  if (!Number.isFinite(vx)) vx = 0;
  if (!Number.isFinite(vy)) vy = 0;
  // Broń natychmiastowa (`baseSpeed: Infinity` — promień śmierci): bez wyprzedzenia. Wzór niżej dawał −∞ / −∞ = NaN.
  if (!Number.isFinite(projSpeed)) {
    out.x = targetX;
    out.y = targetY;
    return out;
  }
  let svx = shooterVel ? Number(shooterVel.x) : 0;
  let svy = shooterVel ? Number(shooterVel.y) : 0;
  if (!Number.isFinite(svx)) svx = 0;
  if (!Number.isFinite(svy)) svy = 0;
  const rvx = vx - svx;
  const rvy = vy - svy;
  const px = targetX - shooter.x;
  const py = targetY - shooter.y;
  const A = (rvx * rvx + rvy * rvy) - projSpeed * projSpeed;
  const B = 2 * (px * rvx + py * rvy);
  const C = (px * px + py * py);
  let t = 0;
  if (Math.abs(A) < 1e-3) {
    t = -C / Math.max(B, -1e-3);
  } else {
    const disc = B * B - 4 * A * C;
    t = (disc > 0) ? (-B - Math.sqrt(disc)) / (2 * A) : 0;
  }
  t = Math.max(0, Math.min(2.0, t));
  out.x = targetX + rvx * t;
  out.y = targetY + rvy * t;
  return out;
}

export function isEnemyUnit(self, other) {
  if (!self || !other || other.dead || other === self) return false;

  if (other === window.ship) return !self.friendly;
  if (self === window.ship) return !other.friendly;

  if (typeof self.friendly === 'boolean' && typeof other.friendly === 'boolean') {
    if (self.friendly !== other.friendly) return true;
  }

  if (self.team && other.team && self.team !== other.team) return true;

  if (!!self.isPirate !== !!other.isPirate) {
    if (!!self.friendly === !!other.friendly) return true;
  }

  return false;
}

export function isAiFighterUnit(u) {
  return !!(u && (u.fighter || u.type === 'fighter' || u.type === 'interceptor'));
}

/**
 * Doktryna maszyny eskadry (src/data/fighterSquadrons.js): mózg trzyma ją w `fighterDoctrine`, przed pierwszym
 * tickiem — z karty eskadry; bez karty przechwytujący po typie, reszta myśliwiec.
 */
export function aiFighterDoctrine(u) {
  if (u.fighterDoctrine) return u.fighterDoctrine;
  if (u.squadronId) return getFighterSquadronDef(u.squadronId).doctrine || 'fighter';
  return u.type === 'interceptor' ? 'interceptor' : 'fighter';
}

// Wspólna skala scoringu celów. Wydzielone z aiPickBestTarget, żeby mózgi mogły
// PORÓWNAĆ obecny cel z kandydatem na tej samej skali — histereza po samym
// dystansie nie umiała odróżnić "gracz" od "myśliwiec lecący tuż obok gracza".
// Role myśliwców (2026-10-14): bombowiec / torpedowiec / kanonierka biją wyłącznie okręty (myśliwiec = -∞),
// szturmowy woli okręty, przechwytujący i wielozadaniowy wolą myśliwce, a wśród nich maszyny uderzeniowe.
export function scoreAiTarget(self, target, amFighter) {
  if (!self || !target) return -Infinity;
  const isMe = (amFighter === undefined) ? isAiFighterUnit(self) : amFighter;

  const tx = target.pos ? target.pos.x : target.x;
  const ty = target.pos ? target.pos.y : target.y;
  const dx = tx - self.x;
  const dy = ty - self.y;
  const distSq = dx * dx + dy * dy;

  let score = -distSq * 0.00016;

  const playerShip = (typeof window !== 'undefined') ? window.ship : null;
  const targetIsFighter = target !== playerShip && isAiFighterUnit(target);
  if (isMe) {
    const doc = aiFighterDoctrine(self);
    if (STRIKE_DOCTRINES.has(doc)) {
      if (targetIsFighter) return -Infinity;
      score += 4200;
    } else if (doc === 'strike') {
      score += targetIsFighter ? 2600 : 4200;
    } else if (target === playerShip) {
      // Gracz atrakcyjny, ale NIE jest magnesem — wrogie okręty (2600) i myśliwce
      // (5000) biją gracza w scoringu, żeby flota się rozdzielała na cele.
      score += 1600;
    } else if (targetIsFighter) {
      score += 5000;
      // Bombowiec, torpedowiec i kanonierka niosą zagrożenie dla okrętów — myśliwce osłony biją je najpierw.
      if (STRIKE_DOCTRINES.has(aiFighterDoctrine(target))) score += (doc === 'interceptor') ? 1800 : 900;
    } else {
      // Wrogie okręty: przelot z działek (myśliwiec), przechwytujący — tylko gdy nie ma maszyn.
      score += (doc === 'interceptor') ? 1400 : 2600;
    }
  } else if (target === playerShip) {
    score += 4200; // player is never a fighter
  } else {
    score += targetIsFighter ? 2200 : 4200;
  }

  if (distSq < 350 * 350) score += 1200;
  return score;
}

const STRIKE_DOCTRINES = new Set(['bomber', 'torpedo', 'gunship']);

export function aiPickBestTarget(self, rangeLimit) {
  const tPick0 = (typeof performance !== 'undefined') ? performance.now() : 0;

  let bestTarget = null;
  let bestScore = -Infinity;

  const MAX_RANGE = rangeLimit || 20000;
  const MAX_RANGE_SQ = MAX_RANGE * MAX_RANGE;

  const amFighter = isAiFighterUnit(self);

  // In-place check for player ship
  // Zamaskowany gracz (src/game/cloak.js) nie jest kandydatem na cel.
  if (!self.friendly && window.ship && !isCloakHidden(window.ship) && isEnemyUnit(self, window.ship)) {
    const u = window.ship;
    const dx = u.pos.x - self.x;
    const dy = u.pos.y - self.y;
    if (dx * dx + dy * dy <= MAX_RANGE_SQ) {
      bestScore = scoreAiTarget(self, u, amFighter);
      bestTarget = u;
    }
  }

  // Note: spatial grid is intentionally NOT used here. Realistic SEARCH_RANGE
  // values (6000-30000) blow past the grid's useful span (cell size 600 →
  // hundreds of cells), and aiPickBestTarget is already throttled by
  // retargetTimer (1-1.5s/fighter), so a per-call iteration over npcs[] is
  // both simpler and faster than going through the shared result buffer.
  const pooledCandidates = window.getAIOpposingCandidates?.(self);
  const candidates = Array.isArray(pooledCandidates) ? pooledCandidates : (window.npcs || []);
  for (let i = 0; i < candidates.length; i++) {
    const u = candidates[i];
    // wyłączony z walki (hulk, okręt w remoncie — src/game/outOfAction.js) nie jest celem
    if (!isEnemyUnit(self, u) || isCloakHidden(u) || isOutOfAction(u)) continue;

    const ux = u.pos ? u.pos.x : u.x;
    const uy = u.pos ? u.pos.y : u.y;
    const dx = ux - self.x;
    const dy = uy - self.y;
    if (dx * dx + dy * dy > MAX_RANGE_SQ) continue;

    const score = scoreAiTarget(self, u, amFighter);
    if (score > bestScore) {
      bestScore = score;
      bestTarget = u;
    }
  }

  if (typeof window !== 'undefined' && typeof performance !== 'undefined') {
    window.__aiTargetPickMs = (window.__aiTargetPickMs || 0) + (performance.now() - tPick0);
  }

  return bestTarget;
}

export function getEffectiveRange(self, target, baseRange) {
  const selfR = self?.radius || 50;
  const targetR = target?.radius || 50;
  return baseRange + selfR + targetR;
}

window.clampTurnVec = clampTurnVec;
window.getLeadAim = getLeadAim;
window.isEnemyUnit = isEnemyUnit;
window.aiPickBestTarget = aiPickBestTarget;
window.scoreAiTarget = scoreAiTarget;
window.getEffectiveRange = getEffectiveRange;
