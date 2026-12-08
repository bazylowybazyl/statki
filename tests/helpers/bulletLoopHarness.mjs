// PRAWDZIWA pętla pocisków gry (bulletsAndCollisionsStep z index.html) w piaskownicy — wzór zakresu z
// tests/projectileMechanicsGame.test.mjs. Kadłuby na belkach (HullBodies), myśliwce jako koła / kule (pole
// `fighter`), tarcze z pól encji (`__testShieldR` → promień tarczy blokującej). Zdarzenia: trafienia (efekt),
// tarcza, obrażenia NPC. `glue: false` — bez kleju broni 3D (pętla sprzed E4, wycięta z dawnego index.html —
// narzędzie wzorca śladu płaskiego, tests/helpers/weapons3DFlatTrace.json).

globalThis.window = globalThis.window || {};
window.wrecks = window.wrecks || [];
const { HullBodies } = await import('../../src/game/hullBodies.js');
const M = await import('../../src/game/projectileMechanics.js');
const { stepProjectileKinematics, projectileStepSpan, shouldRemoveProjectileAfterImpact, segmentCircleToi } = await import('../../src/game/projectileTrajectory.js');
const Carrier = await import('../../src/game/carrierVelocity.js');
const { SimClock } = await import('../../src/game/simClock.js');
const { projectilePassesAlly } = await import('../../src/game/friendlyFire.js');
const RI = await import('../../src/game/rocketIntercept.js');
const { loadIndexFunction } = await import('./indexSource.mjs');
const { addWeapons3DGlue } = await import('./weapons3DGlue.mjs');
const { stampFamilyFor } = await import('../../src/3d/hullDamageStamps.js');
const { craterOptsFor, hasTrench, trenchCraters } = await import('../../src/game/hullCraters.js');

export { HullBodies };

export function plate(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = 140; data[i * 4 + 1] = 150; data[i * 4 + 2] = 160; data[i * 4 + 3] = 255; }
  return { width: w, height: h, data };
}

/** Kadłub na belkach w (x, y) — encja bez typu: pas domyślny ±70 (src/data/hullBands.js). */
export function makeHull(image, x, y, extra = {}) {
  const e = { x, y, vx: 0, vy: 0, angle: 0, angVel: 0, mass: 5000, dead: false, isWreck: false, _blkShieldR: 0, shield: null,
    hpLost: 0, radius: Math.hypot(image.width, image.height) * 0.5, ...extra };
  HullBodies.createHull(e, image);
  return e;
}

export function makeFighter(x, y, z, extra = {}) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, angle: 0, fighter: true, type: 'fighter', radius: 12, dead: false, isWreck: false,
    _blkShieldR: 0, shield: null, hpLost: 0, ...extra };
}

export function releaseAll(list) {
  for (const e of list) if (e.beamHull) HullBodies.release(e);
  for (const w of window.wrecks) HullBodies.release(w);
  window.wrecks.length = 0;
}

export function createBulletLoop(html, { glue = true } = {}) {
  const events = [];
  const game = {
    SND: null,
    bullets: [], npcs: [], wrecks: window.wrecks, ship: null, player2Ship: null, splitScreenMode: false,
    SpatialGrid: {
      list: [], _resultBuffer: [],
      clear() { this.list.length = 0; },
      insert(e) { this.list.push(e); },
      insertSwept(e) { this.list.push(e); },
      getPotentialTargetsAlongSegment() { this._resultBuffer.length = 0; for (const e of this.list) this._resultBuffer.push(e); return this._resultBuffer.length; },
      getPotentialTargets() { return this.getPotentialTargetsAlongSegment(); }
    },
    stampBulletCollisionRadii() {},
    PerfHUD: { visible: false, addTiming() {} },
    bulletTrailCount: () => 0, spawnBulletTrail() {},
    computeBulletStepBounds() {}, _bulletStepBounds: {}, filterCirclesTouchingBounds: () => 0,
    stations: [], stationCollisionRadius: () => 0, platformCollisionRadius: () => 0,
    _bulletStepStations: [], _bulletStepPlatforms: [], mercMission: null,
    stepProjectileKinematics, projectileStepSpan, SimClock,
    isTargetAlive: (t) => !!t && !t.dead, lockedTarget: null, lockedTarget2: null,
    getTargetX: (t) => (t.pos ? t.pos.x : t.x), getTargetY: (t) => (t.pos ? t.pos.y : t.y),
    wrapAngle: (a) => Math.atan2(Math.sin(a), Math.cos(a)), SIDE_ROCKET_TURN_RATE: 1,
    flakDetonationReason: () => false, detonateFlakShell() {},
    _pdEnemyRocketBuffer: [], _pdPlayerRocketBuffer: [],
    ciwsRocketReach: RI.ciwsRocketReach, ciwsShotHitsRocket: RI.ciwsShotHitsRocket, ROCKET_GRID_MIN: 24,
    killRocketThreat: () => false,
    ActiveCarrier: Carrier.ActiveCarrier, writeCarrier: Carrier.writeCarrier, writeCarrierVelocity: Carrier.writeCarrierVelocity,
    createCarrier: Carrier.createCarrier, writeEntityVelocity: Carrier.writeEntityVelocity,
    _impactCarrier: Carrier.createCarrier(), _impactRelVel: { x: 0, y: 0 }, _bulletTargetVel: { x: 0, y: 0 },
    _impactHit: { x: 0, y: 0, nx: 0, ny: -1, entity: null, relVx: 0, relVy: 0, kind: 'none', through: false, ric: false, ricDirX: 0, ricDirY: 0, ricSpeed: 0, ricLife: 0 },
    _ricRelVel: { x: 0, y: 0 }, _passCarrier: Carrier.createCarrier(), _passRelVel: { x: 0, y: 0 },
    spawnBulletImpactEffect(b, x, y, scale, hit) {
      events.push({ type: 'impact', b: b.serial, x, y, z: game.ActiveCarrier.z, entity: hit?.entity?.__name || null });
    },
    RenderCommands: { ready: true, writer: { kerf() {}, pierceExit() {}, pierceStuck() {}, torpedoWake() {} } },
    stepInsideHull: M.stepInsideHull, skipsHull: M.skipsHull, resolveHullHit: M.resolveHullHit, entryDamage: M.entryDamage,
    ricochetBounce: M.ricochetBounce,
    HIT_PENETRATE: M.HIT_PENETRATE, HIT_RICOCHET: M.HIT_RICOCHET, PASS_EXIT: M.PASS_EXIT, PASS_STUCK: M.PASS_STUCK, PASS_INSIDE: M.PASS_INSIDE,
    segmentCircleToi,
    getEntityShieldRadiusTowards: (e) => Number(e.__testShieldR) || 0,
    isEntityShieldBlocking: (e) => (Number((e._realEntity || e).__testShieldR) || 0) > 0,
    isShieldBreachedAt: () => false,
    projectilePassesAlly,
    HullBodies, HullDamageEvents: { setSource() {}, clearSource() {}, kerf() {} }, stampFamilyFor, craterOptsFor, hasTrench, trenchCraters,
    registerShieldImpact(e, x, y, dmg) { events.push({ type: 'shield', entity: e.__name || null, x, y, dmg }); },
    shieldFxClassForBullet: () => 0,
    notePowerFlick() {}, noteBridgeHit() {}, bridgeSimTime: 0,
    scoutPlayerShot: () => false, scoutTurretHit() {}, scoutDeckPasses: () => false,
    applyDamageToPlayer() {}, markPlayerDamage() {}, SensorSystem: { revealEntity() {} }, FOG_FIRE_REVEAL_SEC: 1,
    applyDamageToNPC(npc, dmg) { npc.hpLost += dmg; events.push({ type: 'dmg', entity: npc.__name || null, dmg }); },
    shouldRemoveProjectileAfterImpact, haloWorld: null,
    applyDamageToPlatform() {}, triggerMercAggro() {}, applyDamageToStation() {},
    beltWorld: null, cometField: null, RepairSwarm: { out: 0 }, trafficBubble: null, portDocks: { count: 0 },
    window: { asteroidField: null, AudioSys: null, getFighterTargetGeom: null }
  };
  if (glue) addWeapons3DGlue(html, game);
  const load = (header, name) => { game[name] = loadIndexFunction(html, header, name, game); };
  load('function removeBulletAt(index) {', 'removeBulletAt');
  load('function insertBulletGridTarget(e, dt) {', 'insertBulletGridTarget');
  load('function hullSweepImpact(entity, x0, y0, x1, y1, radius) {', 'hullSweepImpact');
  load("function applyHexImpact(entity, x, y, damage, vel, fxSource = null, fxVariant = 'impact') {", 'applyHexImpact');
  load('function writeImpactHit(out, entity, x, y, relVx, relVy, kind) {', 'writeImpactHit');
  load('function writeImpactRicochet(out, b, node) {', 'writeImpactRicochet');
  load('function applyBulletHullPass(b, pass) {', 'applyBulletHullPass');
  load('function bulletsAndCollisionsStep(dt, emitTrails = true, trailDt = dt) {', 'bulletsAndCollisionsStep');
  return {
    game,
    events,
    step(dt) { game.bulletsAndCollisionsStep(dt, false, dt); }
  };
}

/** Pocisk jak z fireWeaponCore (pola mechaniki i nośnika); `z3` — z rozgrywką 3D (z, vz). */
export function shot({ x, y, vx, vy, z = 0, vz = 0, z3 = false, serial = 1, r = 2, type = 'autocannon', damage = 10, owner = 'npc', life = 3, source = null }) {
  return {
    x, y, vx, vy, ivx: 0, ivy: 0, clock: 'sim', life, r, owner, damage, type, weaponSize: 'S', color: null, source,
    penetration: 0, explodeRadius: 0, pdHp: 0, target: null, turnRate: 0, homingDelay: 0, vfxKey: null, forceCanvas: false,
    lockOwner: null, serial, mech: null, pen: null, z3, z, pz: z, vz, ivz: 0
  };
}
