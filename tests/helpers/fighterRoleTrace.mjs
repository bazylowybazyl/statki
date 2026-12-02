// Ślad ról myśliwców na mini-symulacji (mózg 20 Hz + pilot + ruch 60 Hz, jak tests/fighterAI.test.mjs): przelot nad
// okrętem, kocioł z obroną, nalot bombowca, torpedowiec, orbita kanonierki, przezbrojenie, POWRÓT z lądowaniem,
// szyk przy liderze, orbita strażnika piratów. Skrót FNV-1a z bitów Float64 stanu po każdym kroku (x, y, z, vx, vy,
// vz, kurs, stan, podfaza, strzały, bomby, lądowania). Math.random — ziarno (wybór celu, rakiety).
// Myśliwce 3D, etap E3: wzorce nagrane na kodzie sprzed E3 (commit 6aa5db3e, pokrętło cruiseAlt = 0) — przy wyłączniku
// `FighterAITune.flat` (?mysliwcePlasko=1) lot i decyzje mają być bit w bit takie same.
//   node -e "import('./tests/helpers/fighterRoleTrace.mjs').then(m => m.fighterRoleTraces(<url katalogu src>)).then(console.log)"
//   fighterRoleTraces(srcUrl, { prep(api) }) — srcUrl: URL katalogu `src/` (z ukośnikiem na końcu).
// Moduł instaluje własną atrapę `window` — uruchamiaj w osobnym procesie / pliku testu.

const _f64 = new Float64Array(1);
const _u32 = new Uint32Array(_f64.buffer);
function mix(h, v) {
  _f64[0] = Number.isFinite(v) ? v : (v === undefined ? -7.5e300 : (v === null ? -6.5e300 : v));
  for (let k = 0; k < 2; k++) {
    let w = _u32[k];
    for (let b = 0; b < 4; b++) {
      h ^= w & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
      w >>>= 8;
    }
  }
  return h;
}
const STATES = ['guard', 'engage_formation', 'dogfight3D', 'strafe', 'bomb_run', 'torp_run', 'orbit', 'rearm', 'rtb'];
const SUBS = ['merge', 'pursuit', 'overshoot', 'defend', 'in', 'out', 'turn', 'setup', 'break'];

export async function fighterRoleTraces(srcUrl, { prep = null, seconds = null } = {}) {
  const world = { npcs: [], ship: null, shots: 0, drops: 0, landed: 0 };
  const isFighterLike = (u) => !!u && (u.fighter || u.type === 'fighter' || u.type === 'interceptor');
  const { MASTER_WEAPONS } = await import(new URL('data/weapons.js', srcUrl));
  globalThis.window = {
    MASTER_WEAPONS,
    get npcs() { return world.npcs; },
    get ship() { return world.ship; },
    wrapAngle: (a) => { let d = a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; },
    getUnitKind: (u) => isFighterLike(u) ? 'fighter' : 'other',
    isEnemyUnit: (a, b) => !!a && !!b && !b.dead && a !== b && !!a.friendly !== !!b.friendly,
    isLineOfFireBlocked: () => false,
    spawnBulletAdapter: () => { world.shots++; },
    aiPickBestTarget: null,
    applySeparationForces: null,
    queryAIGrid: null
  };
  const aiUtils = await import(new URL('ai/aiUtils.js', srcUrl));
  window.aiPickBestTarget = aiUtils.aiPickBestTarget;
  const ai = await import(new URL('ai/fighterAI.js', srcUrl));
  const flight = await import(new URL('game/flight/fighterFlight.js', srcUrl));
  const { getFighterSquadronDef } = await import(new URL('data/fighterSquadrons.js', srcUrl));
  const api = { ai, flight };
  if (prep) prep(api);

  const gridBuf = [];
  const fakeGrid = (x, y, r) => {
    gridBuf.length = 0;
    for (const u of world.npcs) if (u && !u.dead && Math.hypot(u.x - x, u.y - y) <= r) gridBuf.push(u);
    return { buffer: gridBuf, count: gridBuf.length };
  };
  window.getFighterTargetGeom = (t, out) => {
    if (!t || !t.__halfLen) return false;
    out.halfLen = t.__halfLen; out.halfWid = t.__halfWid; out.axis = t.angle || 0; out.r = t.__halfLen;
    return true;
  };
  window.fighterOverHull = (t, x, y) => {
    if (!t.__halfLen) return Math.hypot(x - t.x, y - t.y) <= (t.radius || 50);
    const c = Math.cos(-(t.angle || 0)), s = Math.sin(-(t.angle || 0));
    const lx = (x - t.x) * c - (y - t.y) * s, ly = (x - t.x) * s + (y - t.y) * c;
    return Math.abs(lx) <= t.__halfLen && Math.abs(ly) <= t.__halfWid;
  };

  let nextId = 1;
  const makeFighter = (sq, o = {}) => {
    const def = getFighterSquadronDef(sq);
    return Object.assign({
      id: nextId++, x: 0, y: 0, vx: 0, vy: 0, angle: 0, fighter: true, type: sq === 'interceptor' ? 'interceptor' : 'fighter',
      squadronId: def.id, friendly: true, hp: def.hp, maxHp: def.hp, accel: def.accel, maxSpeed: def.maxSpeed, turn: def.turn,
      radius: def.radius, gun: def.weaponId, msl: def.missileId, mslAmmo: def.missileAmmo, gunCD: 0, mslCD: 0, z: 0, vz: 0
    }, o);
  };
  const makeEnemy = (x, y, o = {}) => Object.assign({ id: nextId++, x, y, vx: 0, vy: 0, angle: 0, fighter: true, type: 'interceptor',
    friendly: false, hp: 80, radius: 12, z: 0, vz: 0 }, o);
  const makeCapital = (x, y, o = {}) => Object.assign({ id: nextId++, x, y, vx: 0, vy: 0, angle: 0, friendly: false, isPirate: true,
    type: 'battleship', isCapitalShip: true, radius: 140, hp: 30000, maxHp: 30000, __halfLen: 800, __halfWid: 250 }, o);

  const reset = () => {
    world.npcs = []; world.ship = null; world.shots = 0; world.drops = 0; world.landed = 0;
    window.queryAIGrid = null;
    delete window.FighterBombs; delete window.landFighter; delete window.SQUAD;
    window.aiPickBestTarget = aiUtils.aiPickBestTarget;
  };

  function run(fighters, secs, { others = [], onTick = null } = {}) {
    const hz = 60;
    const dt = 1 / hz;
    const every = 3;
    let h = 0x811c9dc5;
    const steps = Math.round((seconds || secs) * hz);
    for (let i = 0; i < steps; i++) {
      if (i % every === 0) for (const f of fighters) if (!f.dead) ai.runAdvancedFighterAI(f, every * dt);
      for (const f of fighters) {
        if (f.dead) continue;
        flight.stepFighterFlight(f, dt);
        f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.vz !== undefined) f.z = (Number(f.z) || 0) + f.vz * dt;
      }
      for (const o of others) { if (o.dead || o.fighter) continue; o.x += (o.vx || 0) * dt; o.y += (o.vy || 0) * dt; }
      if (onTick) onTick(i * dt);
      for (const f of fighters) {
        h = mix(h, f.x); h = mix(h, f.y); h = mix(h, f.z); h = mix(h, f.vx); h = mix(h, f.vy); h = mix(h, f.vz);
        h = mix(h, f.angle); h = mix(h, STATES.indexOf(f.state)); h = mix(h, SUBS.indexOf(f.sub)); h = mix(h, f.mslAmmo);
        h = mix(h, f.turretAngle);
      }
      h = mix(h, world.shots); h = mix(h, world.drops); h = mix(h, world.landed);
    }
    return h.toString(16).padStart(8, '0');
  }

  const realRandom = Math.random;
  let seed = 12345;
  Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const out = {};
  try {
    // Przelot nad okrętem (myśliwiec, szturmowy).
    for (const sq of ['multirole', 'strike']) {
      reset();
      const ship = makeCapital(0, 0, { angle: 0.3 });
      const f = makeFighter(sq, { x: -9000, y: 2000, vx: 2000 });
      world.npcs = [f, ship]; f.target = ship; f.targetCommitT = 999; f.retargetTimer = 999;
      out['strafe_' + sq] = run([f], 30);
    }
    // Kocioł: pościg, mijanka, obrona przed myśliwcem na ogonie.
    {
      reset();
      const a = makeFighter('multirole', { x: 0, y: 0, vx: 2000 });
      const b = makeFighter('interceptor', { x: 5000, y: 1200, vx: -1500, friendly: false });
      const c = makeFighter('interceptor', { x: -900, y: 100, vx: 2200, friendly: false });
      world.npcs = [a, b, c];
      window.queryAIGrid = fakeGrid;
      out.dogfight = run([a, b, c], 20);
    }
    // Bombowiec.
    {
      reset();
      const ship = makeCapital(0, 0, { angle: 0.4 });
      const f = makeFighter('bomber', { x: -7000, y: -3000, vx: 1200 });
      world.npcs = [f, ship]; f.target = ship; f.targetCommitT = 999; f.retargetTimer = 999;
      window.FighterBombs = { drop() { world.drops++; return true; } };
      out.bomber = run([f], 40);
    }
    // Torpedowiec.
    {
      reset();
      const ship = makeCapital(0, 0, { vx: 300 });
      const f = makeFighter('torpedo', { x: 0, y: -9000, vy: 1500 });
      world.npcs = [f, ship]; f.target = ship; f.targetCommitT = 999; f.retargetTimer = 999;
      out.torpedo = run([f], 30, { others: [ship] });
    }
    // Kanonierka.
    {
      reset();
      const ship = makeCapital(0, 0);
      const f = makeFighter('gunship', { x: -6000, y: 0, vx: 1000 });
      world.npcs = [f, ship]; f.target = ship; f.targetCommitT = 999; f.retargetTimer = 999;
      out.gunship = run([f], 25);
    }
    // Przezbrojenie przy nosicielu.
    {
      reset();
      const carrier = { id: nextId++, x: 0, y: 0, vx: 0, vy: 0, angle: 0, friendly: true, radius: 300, type: 'carrier' };
      const f = makeFighter('bomber', { x: 6000, y: 2000, mslAmmo: 0 });
      f.squad = { leader: carrier };
      world.npcs = [f];
      out.rearm = run([f], 20);
    }
    // POWRÓT i lądowanie.
    {
      reset();
      const ship = { pos: { x: 0, y: 0 }, vel: { x: 200, y: 0 }, x: 0, y: 0, vx: 200, vy: 0, angle: 0, radius: 300, friendly: true };
      world.ship = ship;
      window.SQUAD = { order: 'return', list: [] };
      window.landFighter = (q) => { world.landed++; q.dead = true; return true; };
      const f = makeFighter('multirole', { x: 4000, y: -3000, vx: -500, playerOwned: true, __tubeLocal: { x: 200, y: 260 } });
      f.squad = { leader: ship };
      world.npcs = [f];
      out.rtb = run([f], 20, { onTick: () => { ship.pos.x += 200 / 60; ship.x = ship.pos.x; } });
    }
    // Szyk przy liderze.
    {
      reset();
      const leader = { id: nextId++, x: 5000, y: 0, vx: 300, vy: 0, angle: 0, dead: false, radius: 300 };
      const fs = [0, 1, 2].map((k) => makeFighter('multirole', { x: -k * 200, y: k * 150, squad: { leader }, formationOffset: { x: -200 * (k + 1), y: 120 * (k % 2 ? 1 : -1) } }));
      world.npcs = fs.slice();
      out.guard = run(fs, 8, { others: [leader] });
    }
  } finally {
    Math.random = realRandom;
  }
  return out;
}
