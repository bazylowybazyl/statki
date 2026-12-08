// src/game/fighterRenderFrame.js
//
// MYŚLIWCE 3D, etap E2 — ramka obrazu maszyn i bomb lotniczych (reguła `mysliwce`, „OBRAZ 3D”). Gra składa ją raz na
// klatkę renderu, PRZED obrazem 3D (blok migawki `fighters` — src/render/blocks/fighterBlock.js; tryb `off` — ta sama
// ramka do src/3d/fighters/fighters3D.js). Render niczego o mgle wojny, soczewce skoku i maskowaniu nie wie: ramka
// niesie tylko maszyny do narysowania, z widocznością maskowania 0…1.
//
// Poza maszyny = poza rysunku kanwy (pętla NPC w `render()`): interpolacja między krokami fizyki `__px / __py / __pz /
// __pa` (zapis w `npcStep` w tym kroku), inaczej poza zapasowa z `env.fallbackPose` (pozy renderu NPC) albo bieżąca.
// PRZECHYŁ z pilota: przeciążenie boczne ω · v (ω — `__flOmega`, tempo skrętu wektora prędkości) względem
// `latAccel` karty, sufit `FIGHTER_RENDER_TUNE.maxBank`, wygładzony stałą czasu `bankTau` w czasie klatki (pauza stoi).
// POCHYLENIE nosa = atan2(vz, |v_poziom|). Ciąg z prędkości względem `maxSpeed` karty. MALOWANIE: maszyna piratów
// (frakcja piratów — gra podaje `env.isPirate` z resolveEntityFaction; bez niego flaga `isPirate`) — 1, reszta — 0.
//
// Moduł CZYSTY (bez three, DOM i `window`); bez alokacji na klatkę (ramka z typowanymi tablicami, wspólne skrawki).
import { FIGHTER_BLOCK, fighterKindIndex } from '../render/blocks/fighterBlock.js';
import { fighterFlightSpec, fighterManeuverRoll } from './flight/fighterFlight.js';

export const FIGHTER_RENDER_TUNE = {
  /** Sufit przechyłu [rad] (~65°). */
  maxBank: 65 * Math.PI / 180,
  /** Stała czasu wygładzenia przechyłu [s]. */
  bankTau: 0.14,
  /** Ciąg: podstawa i udział prędkości (|v| / maxSpeed). */
  thrustBase: 0.25,
  thrustSpeed: 0.75,
  /** Wysokość zrzutu bomby, gdy bombowiec leciał w płaszczyźnie gry [j.] (= BOMB_DROP_HEIGHT kanwy). */
  bombDropZ: 60
};

const TWO_PI = Math.PI * 2;
function wrap(a) {
  a = (a + Math.PI) % TWO_PI;
  if (a < 0) a += TWO_PI;
  return a - Math.PI;
}

const _pose = { x: 0, y: 0, z: 0, angle: 0 };
const _fb = { x: 0, y: 0, angle: 0, live: false };
const _rp = { x: 0, y: 0, angle: 0 };
let _seedNext = 0x2f1d;

/**
 * Poza rysunku maszyny w chwili klatki → `out` { x, y, z, angle } (ta sama co sprite kanwy): interpolacja między
 * krokami fizyki, gdy `npcStep` zapisał pozę początku kroku w kroku `tickId`; inaczej `fallback(npc, out)` (true —
 * wypełnił x, y, angle) albo bieżąca.
 */
export function fighterDrawPose(npc, lerp, tickId, out, fallback = null) {
  const z = Number.isFinite(npc.z) ? npc.z : 0;
  if (npc.__pTick === tickId && Number.isFinite(npc.__px)) {
    out.x = npc.__px + (npc.x - npc.__px) * lerp;
    out.y = npc.__py + (npc.y - npc.__py) * lerp;
    out.z = Number.isFinite(npc.__pz) ? npc.__pz + (z - npc.__pz) * lerp : z;
    const a1 = Number(npc.angle) || 0;
    out.angle = Number.isFinite(npc.__pa) ? wrap(npc.__pa + wrap(a1 - npc.__pa) * lerp) : a1;
    return out;
  }
  out.z = z;
  if (fallback !== null && fallback(npc, _fb) === true) {
    out.x = _fb.x; out.y = _fb.y; out.angle = _fb.angle;
    return out;
  }
  out.x = npc.x; out.y = npc.y; out.angle = Number(npc.angle) || 0;
  return out;
}

/** Docelowy przechył [rad] z tempa skrętu ω [rad/s], prędkości v i przeciążenia karty (czysta — testy). */
export function fighterBankTarget(omega, speed, latAccel, T = FIGHTER_RENDER_TUNE) {
  const a = Math.max(1, Number(latAccel) || 1);
  let k = (Number(omega) || 0) * (Number(speed) || 0) / a;
  if (k > 1) k = 1; else if (k < -1) k = -1;
  return k * T.maxBank;
}

/**
 * Ramka maszyn: `list` — encje (npcs), `frame` — z `createFighterFrame`. env:
 *   lerp, tickId       — α klatki (pauza: 1) i numer kroku fizyki (pozy `__p*`),
 *   dt                 — czas klatki do wygładzenia przechyłu [s] (pauza: 0),
 *   isFighter(e)       — maszyna do obrazu 3D,
 *   hidden(e)          — mgła wojny albo kropka soczewki skoku (nie rysować),
 *   cloakVis(e, x, y, z) → 0…1 (opcjonalnie; bez — 1),
 *   onScreen(x, y, z, r) → bool (opcjonalnie; bez — bez cięcia kadrem),
 *   fallbackPose(e, out) → bool (opcjonalnie — poza renderu NPC),
 *   isPirate(e) → bool (opcjonalnie — malowanie piratów; bez — flaga `isPirate` encji).
 * Zwraca liczbę maszyn.
 */
export function fillFighterRenderFrame(list, frame, env) {
  const T = FIGHTER_RENDER_TUNE;
  frame.count = 0;
  if (!list) return 0;
  const lerp = env.lerp > 0 ? (env.lerp < 1 ? env.lerp : 1) : 0;
  const dt = env.dt > 0 ? env.dt : 0;
  const kBank = dt > 0 ? 1 - Math.exp(-dt / T.bankTau) : 0;
  const isFighter = env.isFighter;
  const hidden = env.hidden || null;
  const cloakVis = env.cloakVis || null;
  const onScreen = env.onScreen || null;
  const fallback = env.fallbackPose || null;
  const isPirate = env.isPirate || null;
  const cap = Math.min(frame.cap, FIGHTER_BLOCK.CAP);
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e || e.dead || !isFighter(e)) continue;
    // przechył wygładza się także poza kadrem (maszyna wlatująca w kadr nie skacze)
    const spec = fighterFlightSpec(e);
    const vx = Number(e.vx) || 0;
    const vy = Number(e.vy) || 0;
    const vz = Number.isFinite(e.vz) ? e.vz : 0;
    const vh = Math.sqrt(vx * vx + vy * vy);
    const target = e.__flOn ? fighterBankTarget(e.__flOmega, vh, spec.latAccel, T) : 0;
    // stan wygładzenia w tablicy typowanej encji (zapis liczby do pola obiektu pakuje ją na stercie co klatkę)
    let st = e.__fxBank;
    if (st === undefined) { st = e.__fxBank = new Float64Array(1); st[0] = target; }
    const bank = st[0] + (target - st[0]) * kBank;
    st[0] = bank;
    if (hidden !== null && hidden(e)) continue;
    if (n >= cap) continue;
    const p = fighterDrawPose(e, lerp, env.tickId, _pose, fallback);
    const r = Number(e.radius) > 0 ? Number(e.radius) : 12;
    if (onScreen !== null && !onScreen(p.x, p.y, p.z, r)) continue;
    const vis = cloakVis !== null ? cloakVis(e, p.x, p.y, p.z) : 1;
    if (!(vis > 0.01)) continue;
    if (!(e.__fxSeed > 0)) { _seedNext = (Math.imul(_seedNext, 1103515245) + 12345) & 0x7fffffff; e.__fxSeed = _seedNext | 1; }
    const kind = fighterKindIndex(e.fighterDoctrine || (e.type === 'interceptor' ? 'interceptor' : 'fighter'));
    const v = Math.sqrt(vh * vh + vz * vz);
    const sp = v / Math.max(1, spec.maxSpeed);
    frame.x[n] = p.x;
    frame.y[n] = p.y;
    frame.z[n] = p.z;
    frame.yaw[n] = p.angle;
    // manewr gracza (beczka, unik) dokłada obrót bryły — bez manewru sam przechył ze skrętu, jak dotąd
    frame.roll[n] = e.__mvK ? bank + fighterManeuverRoll(e, e.__pTick === env.tickId ? lerp : 1) : bank;
    frame.pitch[n] = vz !== 0 ? Math.atan2(vz, Math.max(vh, 1)) : 0;
    frame.thrust[n] = Math.min(1, T.thrustBase + T.thrustSpeed * (sp < 1 ? sp : 1));
    frame.kind[n] = kind;
    frame.side[n] = e.friendly === true ? 1 : 0;
    frame.paint[n] = (isPirate !== null ? isPirate(e) : e.isPirate === true) ? 1 : 0;
    frame.turret[n] = kind === 5 && Number.isFinite(e.turretAngle) ? wrap(e.turretAngle - p.angle) : 0;
    frame.cloak[n] = vis < 1 ? vis : 1;
    frame.seed[n] = e.__fxSeed;
    frame.radius[n] = r;
    n++;
  }
  frame.count = n;
  return n;
}

/**
 * Bomby lotnicze → ramka (`frame.bombCount`): `bombs` — pula z `createFighterBombs` (list + count). env:
 *   renderPose(target, out) → bool — poza celu W RENDERZE { x, y, angle } (kadłub interpolowany; bez — z kroku fizyki),
 *   visible(x, y) → bool          — punkt widoczny (mgła wojny, soczewka); bez — wszystkie.
 * Wysokość: z₀ · (1 − t), z₀ — wysokość bombowca przy zrzucie (`bomb.z0`), przy 0 — `bombDropZ`. Bomba spadku 3D
 * (`bomb.mode3`, myśliwce 3D E4) leci w świecie: położenie rozgrywki (px → x, pz → z) interpolowane alfą `env.lerp`.
 */
export function fillFighterBombFrame(bombs, frame, env = null) {
  frame.bombCount = 0;
  if (!bombs) return 0;
  const n = bombs.count | 0;
  if (n <= 0) return 0;
  const T = FIGHTER_RENDER_TUNE;
  const renderPose = env && env.renderPose ? env.renderPose : null;
  const visible = env && env.visible ? env.visible : null;
  const cap = Math.min(frame.bombCap, FIGHTER_BLOCK.BOMB_CAP);
  let m = 0;
  for (let i = 0; i < n && m < cap; i++) {
    const b = bombs.list[i];
    if (!b) continue;
    const t = Math.min(1, Math.max(0, Number(b.t) || 0));
    let wx = b.x;
    let wy = b.y;
    let h = Number(b.heading) || 0;
    if (b.mode3 === true) {
      // Spadek 3D (E4): bomba leci w świecie — położenie rozgrywki interpolowane między krokami fizyki (alfa klatki).
      const a = env && Number.isFinite(env.lerp) ? env.lerp : 1;
      wx = b.px + (b.x - b.px) * a;
      wy = b.py + (b.y - b.py) * a;
      if (!Number.isFinite(wx) || !Number.isFinite(wy)) continue;
      if (visible !== null && !visible(wx, wy)) continue;
      frame.bx[m] = wx;
      frame.by[m] = wy;
      frame.bz[m] = b.pz + (b.z - b.pz) * a;
      frame.bHeading[m] = h;
      frame.bT[m] = t;
      frame.bRadius[m] = Number(b.radius) > 0 ? Number(b.radius) : 5;
      frame.bAge[m] = Number(b.age) || 0;
      frame.bSide[m] = b.friendly ? 1 : 0;
      m++;
      continue;
    }
    if (renderPose !== null && !b.orphan && b.target && renderPose(b.target, _rp) === true) {
      const rc = Math.cos(_rp.angle);
      const rs = Math.sin(_rp.angle);
      wx = _rp.x + b.lx * rc - b.ly * rs;
      wy = _rp.y + b.lx * rs + b.ly * rc;
      h = _rp.angle + (Number(b.relHeading) || 0);
    }
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) continue;
    if (visible !== null && !visible(wx, wy)) continue;
    const z0 = Number.isFinite(b.z0) && b.z0 !== 0 ? b.z0 : T.bombDropZ;
    frame.bx[m] = wx;
    frame.by[m] = wy;
    frame.bz[m] = z0 * (1 - t);
    frame.bHeading[m] = h;
    frame.bT[m] = t;
    frame.bRadius[m] = Number(b.radius) > 0 ? Number(b.radius) : 5;
    frame.bAge[m] = Number(b.age) || 0;
    frame.bSide[m] = b.friendly ? 1 : 0;
    m++;
  }
  frame.bombCount = m;
  return m;
}

/** Rakiety maszyn: promień korpusu [j.] wg broni (Grom — cięższy) i domyślny. */
export const FIGHTER_MISSILE_RADIUS = Object.freeze({ fighter_rocket: 5.6, default: 4.5 });

/**
 * Rakiety maszyn → ramka (`frame.missileCount`; przebudowa uzbrojenia myśliwców 2026-12-03). `bullets` — tablica pocisków
 * gry; rakieta maszyny = pocisk z rozgrywką 3D (`z3`) typu `rocket` (Żądło, Grom — `bulletRocket` w MASTER_WEAPONS).
 * Położenie W CHWILI OBRAZU tym samym wzorem co WeaponFx.sync (płomień stylu MISSILE i korpus muszą się zgadzać):
 * pocisk na zegarze renderu (`b.clock === env.clockRender`) cofnięty o opóźnienie renderu `env.renderLag`
 * (SimClock.sim − SimClock.render), przed chwilą wystrzału — tylko z prędkością odziedziczoną (iv). Kurs i pochylenie
 * z ruchu WZGLĘDEM strzelca (v − iv; jak smuga). env.visible(x, y) — mgła wojny (bez — wszystkie), env.simNow —
 * SimClock.sim. Bez alokacji.
 */
export function fillFighterMissileFrame(bullets, frame, env = null) {
  frame.missileCount = 0;
  if (!bullets || !(frame.missileCap > 0)) return 0;
  const visible = env && env.visible ? env.visible : null;
  const lagAll = env && env.renderLag > 0 ? env.renderLag : 0;
  const simNow = env && Number.isFinite(env.simNow) ? env.simNow : 0;
  const clockRender = env && env.clockRender !== undefined ? env.clockRender : 1;
  const cap = Math.min(frame.missileCap, FIGHTER_BLOCK.MISSILE_CAP);
  const n = bullets.length;
  let m = 0;
  for (let i = 0; i < n && m < cap; i++) {
    const b = bullets[i];
    if (!b || b.z3 !== true || b.type !== 'rocket' || !(b.life > 0)) continue;
    const ivx = Number(b.ivx) || 0;
    const ivy = Number(b.ivy) || 0;
    const ivz = Number(b.ivz) || 0;
    const vx = Number(b.vx) || 0;
    const vy = Number(b.vy) || 0;
    const vz = Number(b.vz) || 0;
    let lag = 0;
    let rel = 0;
    if (b.clock === clockRender) {
      lag = lagAll;
      const born = Number(b.bornSim);
      rel = Number.isFinite(born) ? Math.min(lag, Math.max(0, simNow - born)) : lag;
    }
    const x = b.x - ivx * lag - (vx - ivx) * rel;
    const y = b.y - ivy * lag - (vy - ivy) * rel;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (visible !== null && !visible(x, y)) continue;
    const z = (Number(b.z) || 0) - ivz * lag - (vz - ivz) * rel;
    const rx = vx - ivx;
    const ry = vy - ivy;
    const rh = Math.sqrt(rx * rx + ry * ry);
    frame.mx[m] = x;
    frame.my[m] = y;
    frame.mz[m] = z;
    frame.mYaw[m] = Math.atan2(ry, rx);
    frame.mPitch[m] = Math.atan2(vz - ivz, rh > 1e-6 ? rh : 1e-6);
    frame.mRadius[m] = b.vfxKey === 'fighter_rocket' ? FIGHTER_MISSILE_RADIUS.fighter_rocket : FIGHTER_MISSILE_RADIUS.default;
    frame.mSide[m] = b.owner === 'player' || b.owner === 'player2' ? 1 : 0;
    m++;
  }
  frame.missileCount = m;
  return m;
}
