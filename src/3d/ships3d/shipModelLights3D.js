// src/3d/ships3d/shipModelLights3D.js
//
// ŚWIATŁA WŁASNE MODELI OKRĘTÓW W SIATCE ŚWIATEŁ (2026-12-03; decyzja użytkownika: „cień planety = czarno, hull powinien
// być czarny i oświetlany tylko przez światła własne”). Model 3D okrętu nie ma pętli lamp w shaderze (skóra sprite'a ma
// payload lamp kadłuba — hexShips3D), więc jego lampy idą do siatki świateł gry (Core3D.fx.grid), którą materiały modeli
// czytają za bramką (shipLight3D.tsl.js — w cieniu pełne, w słońcu × gridSun):
//   • LAMPY POKŁADOWE (tabela SHIP_DECK_LIGHTS — mostek, reaktor, broń, hangary, grzbiet): małe dookólne światła tuż nad
//     pokładem modelu — plamy na kadłubie; gasną z komórką kadłuba, zasilaniem (fala rozruchu od reaktora) i maskowaniem,
//     tryb bojowy / alarm — czerwone (`addShipDeckLights`);
//   • REFLEKTORY (dalekie i otoczenia) i błyski LAMP NAWIGACYJNYCH — `addShipLights` jak w pasie asteroid, profil
//     SPACE_SHIP_LIGHTS (bez sztucznego światła dookoła, bez rozproszenia w ośrodku); w pasie światła pola dodaje pas
//     (AsteroidBelt._addShipLights) — okręt, który ma je już w tej klatce (`shipLightsAdded`), drugich nie dostaje.
// Światła mają właściciela MODEL_LIGHT_OWNER: skóra sprite'a kadłubów i proxy ruchu go pomija (własne lampy i reflektory
// sąsiadów liczy z payloadu — z siatki byłyby drugi raz).
//
// Klatka: syncShipModels3D zgłasza okręty rysowane modelem (`begin` / `note` — poza RENDERU kadłuba, ta sama co model:
// reguła pas-asteroid, POZA ŚWIATEŁ), krok Core3D.fx „światła modeli okrętów” (order 10 — po pasie) dodaje światła
// w fazie świateł. Budżet: gracz pierwszy, potem najbliżsi środka kadru; okręt mały na ekranie i okręt poza głębokim
// cieniem (przy gridSun = 0 światła miałyby mnożnik 0) — bez świateł. Bez alokacji w klatce.
import { Core3D } from '../core3d.js';
import { RenderWorld } from '../../render/renderWorld.js';
import {
  addShipDeckLights, addShipLights, shipLightsAdded, shipLightsHullLength, FIELD_SHIP_LIGHTS, MODEL_LIGHT_OWNER
} from '../fx/lightGrid.js';
import { SHIP_UMBRA_KNEE, shipLightUniforms } from './shipLight3D.tsl.js';

/** Strojenie (konsola / harness przez setShipModels3DLook({ lamp, beams })). */
export const SHIP_MODEL_LIGHTS = {
  on: true,
  lamp: 1,            // mnożnik mocy lamp pokładowych
  beams: 1,           // mnożnik mocy reflektorów i lamp nawigacyjnych
  maxDeckShips: 24,   // okrętów z lampami pokładowymi na klatkę
  maxBeamShips: 4,    // okrętów z reflektorami i lampami nawigacyjnymi w siatce (poza pasem — tam liczy pas)
  minHullPx: 60,      // okręt krótszy na ekranie [px] — bez świateł własnych w siatce
  minDeckPx: 2.5,     // zasięg lampy pokładowej mniejszy na ekranie [px] — bez światła
  sunCull: SHIP_UMBRA_KNEE, // widoczność słońca, od której cień nie jest głęboki (światła siatki mają tam mnożnik 0)
  battleFadeS: 1.2    // przejście rejs ↔ tryb bojowy [s] (jak lampy kadłuba — hexShips3D POWER_BATTLE_FADE_S)
};

// Światła pola okrętu POZA pasem asteroid: bez światła dookoła (w pasie ratuje kadłub w mroku pola — tu kadłub w cieniu
// ma być czarny), bez rozproszenia w ośrodku i rozbłysku lampy (pył hal K-7 i gaz przestrzeni mają własne światła),
// reflektory dalekie krótsze (nie ma pyłu, który pokazałby snop — liczy się kadłub przed dziobem).
export const SPACE_SHIP_LIGHTS = Object.freeze({
  spot: Object.freeze({ ...FIELD_SHIP_LIGHTS.spot, rangeMul: 4, maxRange: 7000, scatter: 0, flare: 0 }),
  flood: Object.freeze({ ...FIELD_SHIP_LIGHTS.flood, scatter: 0, flare: 0 }),
  omni: Object.freeze({ ...FIELD_SHIP_LIGHTS.omni, intensity: 0 }),
  nav: Object.freeze({ ...FIELD_SHIP_LIGHTS.nav, scatter: 0 })
});

const CAP = 64;
const _ents = new Array(CAP).fill(null);
const _insts = new Array(CAP).fill(null);
const _x = new Float64Array(CAP);
const _y = new Float64Array(CAP);
const _a = new Float64Array(CAP);
const _len = new Float64Array(CAP);
const _score = new Float64Array(CAP);
let _n = 0;
let _zoom = 1;
let _camX = 0;
let _camY = 0;
let _step = null;

const stats = { ships: 0, deck: 0, beamShips: 0, sunlit: 0, small: 0 };
/** Stan ostatniej klatki świateł: okręty zgłoszone, lampy pokładowe w siatce, okręty z reflektorami, pominięte. */
export function shipModelLightsStats() { return stats; }

/** Początek klatki modeli (syncShipModels3D): kamera kadru — kolejka od środka kadru, progi w px ekranu. */
export function beginShipModelLights(cam, zoom) {
  for (let i = 0; i < _n; i++) { _ents[i] = null; _insts[i] = null; }
  _n = 0;
  stats.small = 0;
  _zoom = Math.max(1e-4, Number(zoom) || Number(cam?.zoom) || 1);
  _camX = Number(cam?.x) || 0;
  _camY = Number(cam?.y) || 0;
  if (_step === null && Core3D.fx && typeof Core3D.addFxStep === 'function') {
    _step = Core3D.addFxStep({ name: 'światła modeli okrętów', order: 10, lights: lightsStep });
  }
}

/**
 * Okręt rysowany modelem w tej klatce: encja, poza renderu kadłuba (x, y, kąt encji — bez obrotu sprite'a), egzemplarz
 * modelu (wysokość pokładu pod lampą). Kolejka: gracz pierwszy, potem najbliżsi środka kadru (najwyżej maxDeckShips).
 */
export function noteShipModelLights(entity, x, y, angle, inst) {
  const T = SHIP_MODEL_LIGHTS;
  if (!T.on || !entity || entity.isWreck === true) return;
  const len = shipLightsHullLength(entity);
  if (len * _zoom < T.minHullPx) { stats.small++; return; }
  const max = Math.min(CAP, T.maxDeckShips | 0);
  let score = -1;
  if (entity !== RenderWorld.ship) {
    const dx = x - _camX, dy = y - _camY;
    score = dx * dx + dy * dy;
  }
  let at = _n;
  while (at > 0 && _score[at - 1] > score) at--;
  if (at >= max) return;
  const last = Math.min(_n, max - 1);
  for (let k = last; k > at; k--) {
    _ents[k] = _ents[k - 1]; _insts[k] = _insts[k - 1];
    _x[k] = _x[k - 1]; _y[k] = _y[k - 1]; _a[k] = _a[k - 1]; _len[k] = _len[k - 1]; _score[k] = _score[k - 1];
  }
  _ents[at] = entity; _insts[at] = inst || null;
  _x[at] = x; _y[at] = y; _a[at] = angle; _len[at] = len; _score[at] = score;
  if (_n < max) _n++;
}

// Wysokość pokładu modelu w punkcie świata gry (z sceny): świat (x, −y) → układ ciała (odwrotny obrót) → grupa modelu
// (środek i skala sprite'a) — jak pokład pod wieżą (shipModels3DGame.turretMuzzleZ). Egzemplarz bieżącego okrętu.
let _hInst = null;
function deckHeightAt(x, y) {
  const inst = _hInst;
  const hull3D = inst && inst.assets ? inst.assets.hull : null;
  if (!hull3D || typeof hull3D.heightAt !== 'function') return 0;
  const k = inst.modelGroup.scale.x || 1;
  const th = inst.root.rotation.z;
  const c = Math.cos(th);
  const s = Math.sin(th);
  const dx = x - inst.root.position.x;
  const dy = -y - inst.root.position.y;
  const hz = hull3D.heightAt((c * dx + s * dy - inst.modelGroup.position.x) / k, (-s * dx + c * dy - inst.modelGroup.position.y) / k);
  return Number.isFinite(hz) ? Math.max(0, hz * k) : 0;
}

// Tryb bojowy (światło bojowe floty albo alarm): płynne przejście barwy lamp per okręt, zegar klatki efektów.
const _battle = new WeakMap();
function battleOf(entity, nowMs) {
  let m = _battle.get(entity);
  const goal = entity.__battleLights === true || entity.__alarmCode > 0 ? 1 : 0;
  if (m === undefined) { m = { v: goal, at: nowMs }; _battle.set(entity, m); return m.v; }
  const dt = Math.max(0, Math.min(0.25, (nowMs - m.at) * 0.001));
  m.at = nowMs;
  const step = dt / Math.max(1e-3, SHIP_MODEL_LIGHTS.battleFadeS);
  m.v += Math.max(-step, Math.min(step, goal - m.v));
  return m.v;
}

// Okręt cały poza głębokim cieniem: lustro CPU tarcz maski i pola pasa (Core3D.sunVisibilityAtWorld) w środku i na
// końcach kadłuba. Smug kadłubów lustro nie zna — nie są głębokim cieniem (SHIP_UMBRA_KNEE), światła siatki i tak
// mają w nich mnożnik 0.
function fullySunlit(x, y, angle, len, lim) {
  if (typeof Core3D.sunVisibilityAtWorld !== 'function') return false;
  if (Core3D.sunVisibilityAtWorld(x, y) < lim) return false;
  const hx = Math.cos(angle) * len * 0.5;
  const hy = Math.sin(angle) * len * 0.5;
  return Core3D.sunVisibilityAtWorld(x + hx, y + hy) >= lim && Core3D.sunVisibilityAtWorld(x - hx, y - hy) >= lim;
}

const _pose = { x: 0, y: 0, angle: 0 };
const _deckOpts = { pose: _pose, heightAt: deckHeightAt, battle: 0, strength: 1, owner: MODEL_LIGHT_OWNER, minRange: 0, hullLength: 0 };
const _beamOpts = { profile: SPACE_SHIP_LIGHTS, pose: _pose, owner: MODEL_LIGHT_OWNER, time: 0, strength: 1, shadows: null };

function lightsStep(ctx) {
  const n = _n;
  _n = 0;
  stats.ships = n; stats.deck = 0; stats.beamShips = 0; stats.sunlit = 0;
  if (n === 0) return;
  const T = SHIP_MODEL_LIGHTS;
  const U = shipLightUniforms;
  const grid = ctx.grid;
  const on = T.on && grid && U.grid.value > 0.5;
  const sunToo = U.gridSun.value > 0.001;
  const nowMs = Core3D.frameNowMs();
  _deckOpts.minRange = T.minDeckPx / _zoom;
  _deckOpts.strength = T.lamp;
  _beamOpts.time = nowMs * 0.001;
  _beamOpts.strength = T.beams;
  let beams = 0;
  for (let i = 0; i < n; i++) {
    const e = _ents[i];
    const inst = _insts[i];
    _ents[i] = null; _insts[i] = null;
    if (!on || !e || e.dead) continue;
    const x = _x[i], y = _y[i], a = _a[i];
    if (!sunToo && fullySunlit(x, y, a, _len[i], T.sunCull)) { stats.sunlit++; continue; }
    _pose.x = x; _pose.y = y; _pose.angle = a;
    if (T.lamp > 0) {
      _hInst = inst;
      _deckOpts.battle = battleOf(e, nowMs);
      // limit zasięgu lamp od długości BRYŁY modelu w świecie (model z Blendera); długość z obrysu lamp — zapas
      const am = inst ? inst.assets : null;
      const ml = am && am.lenModel > 0 && inst.modelGroup ? am.lenModel * inst.modelGroup.scale.x : 0;
      _deckOpts.hullLength = ml > 0 ? ml : _len[i];
      stats.deck += addShipDeckLights(grid, e, _deckOpts);
    }
    // Reflektory i lampy nawigacyjne: okręt z budżetu; ten, któremu pas dodał już światła pola, zajmuje miejsce w budżecie
    // (w pasie kolejka pasa i ta idą tą samą drogą: gracz, potem środek kadru — nic ponad światła pasa).
    if (beams < T.maxBeamShips && T.beams > 0) {
      if (!shipLightsAdded(grid, e)) addShipLights(grid, e, _len[i], _beamOpts);
      beams++;
    }
  }
  _hInst = null;
  stats.beamShips = beams;
}
