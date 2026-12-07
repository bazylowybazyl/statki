// Czas planety w kadrze przy przelocie w skoku (demo „Tunel”, dema/warp-tunel.html) — liczony na FIZYCE GRY, bez
// przeglądarki: układ planet i trasy jak scena demo (dema/warp-iso: Ziemia → Jowisz, Mars na kursie albo 75 tys. j.
// z boku), plan prędkości `planWarpCruise` z `warpTripTuneFor(napęd)`, prędkość w locie = przelotowa ×
// `warpSpeedFactor(strefa, warpFlybyFactor)` (podłoga 0,15 — jak index.html, physicsStep), ciała zwolnienia bez startu
// i celu, z zasięgiem księżyców (`warpMoonReach(moonsOf(id))` — jak gra), rampa wyjścia z pędem. Kadr: prostokąt
// w płaszczyźnie gry wokół statku przesunięty o `--wyprzedzenie` pół kadru przed dziób (kadr lotu), zoom `--zoom`
// [px CSS / j.], kamera pochylona `--izo` [°] (pion kadru / cos).
//
//   node scripts/warp-tunel-okno.mjs [--zoom 0.0469] [--rozmiar 1920x1080] [--izo 40] [--wyprzedzenie 0.3]
//     [--kursy gora,prawo] [--json plik]
// Kurs „gora” — wzdłuż pionu kadru, „prawo” — wzdłuż poziomu (zakręty obrazu nie zmieniają drogi: skok jest prosty).
import { writeFileSync } from 'node:fs';
import { buildSystemMap, SYSTEM_MAP_CONSTANTS, moonsOf } from '../src/data/systemMap.js';
import { BELT_DEFINITIONS, getOutermostBeltEdgeAu } from '../src/data/asteroidTypes.js';
import { DEFAULT_PLANET_SCALE } from '../src/config/constants.js';
import { RING_PLANET_WORLD_RADII } from '../src/3d/ringScale.js';
import { WARP_DRIVES, WARP_DRIVE } from '../src/data/driveModes.js';
import { SHIP_FLIGHT_SPECS } from '../src/data/shipFlightSpecs.js';
import {
  planWarpCruise, warpTripTuneFor, warpFlybyFactor, warpSpeedFactor, warpMoonReach, createWarpExitRamp,
  sampleWarpExitRamp, warpExitRampDistance
} from '../src/game/warpDrive.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : '1']);
  return acc;
}, []));
const [VW, VH] = String(args.rozmiar || '1920x1080').split('x').map(Number);
const ZOOM = Number(args.zoom || 0.0469);
const TILT = Number(args.izo ?? 40) * Math.PI / 180;
const LEAD = Number(args.wyprzedzenie ?? 0.3);
const KURSY = String(args.kursy || 'gora,prawo').split(',');
const ATLAS = SHIP_FLIGHT_SPECS.atlas;
const HULL_LEN = 1800;

// --- układ jak dema/warp-iso/scena.js (baseLayout, marsAngle, applyLayout) ---
const SUN = { x: 6_000_000, y: 6_000_000, r: SYSTEM_MAP_CONSTANTS.sunRadius };
const EARTH_ANGLE = -0.62;
const JUPITER_ANGLE = EARTH_ANGLE + 1.2;
const OTHER_ANGLES = { mercury: 2.3, venus: 2.0, saturn: 2.9, uranus: -2.5, neptune: -1.6 };
const START_GAP = 7000, STOP_GAP = 6000;
const bodyRadius = (p) => RING_PLANET_WORLD_RADII[p.id] || (Number(p.r) || 100) * 4.5;
function marsAngle(rE, rM, rJ, lateral) {
  const ex = rE * Math.cos(EARTH_ANGLE), ey = rE * Math.sin(EARTH_ANGLE);
  const jx = rJ * Math.cos(JUPITER_ANGLE), jy = rJ * Math.sin(JUPITER_ANGLE);
  const dx = jx - ex, dy = jy - ey;
  const a = dx * dx + dy * dy, b = 2 * (ex * dx + ey * dy), c = ex * ex + ey * ey - rM * rM;
  const t = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
  const px = ex + dx * t, py = ey + dy * t;
  const len = Math.sqrt(a);
  let nx = -dy / len, ny = dx / len;
  if (nx * px + ny * py < 0) { nx = -nx; ny = -ny; }
  const phi = Math.atan2(ny, nx);
  const k = Math.max(-1, Math.min(1, (nx * ex + ny * ey + lateral) / rM));
  const a0 = Math.atan2(py, px);
  const th1 = phi + Math.acos(k), th2 = phi - Math.acos(k);
  const near = (th) => Math.abs(Math.atan2(Math.sin(th - a0), Math.cos(th - a0)));
  return near(th1) <= near(th2) ? th1 : th2;
}
function layout(marsLateral) {
  const belt = getOutermostBeltEdgeAu(BELT_DEFINITIONS);
  const opts = { planetScale: DEFAULT_PLANET_SCALE, sunRadius: SUN.r };
  const radii = {};
  for (const p of buildSystemMap(belt, { ...opts, angleFor: () => 0 }).planets) radii[p.id] = p.orbitRadius;
  const angles = { ...OTHER_ANGLES, earth: EARTH_ANGLE, jupiter: JUPITER_ANGLE, mars: marsAngle(radii.earth, radii.mars, radii.jupiter, marsLateral) };
  const map = buildSystemMap(belt, { ...opts, angleFor: (def) => angles[def.id] ?? 0 });
  for (const p of map.planets) { p.x = SUN.x + Math.cos(p.angle) * p.orbitRadius; p.y = SUN.y + Math.sin(p.angle) * p.orbitRadius; }
  return map;
}

function run(marsLateral, driveKey, kurs) {
  const { planets, auInWorldUnits } = layout(marsLateral);
  const by = (id) => planets.find((p) => p.id === id);
  const from = by('earth'), to = by('jupiter'), mars = by('mars');
  let dx = to.x - from.x, dy = to.y - from.y;
  const d = Math.hypot(dx, dy); dx /= d; dy /= d;
  const fr = bodyRadius(from);
  const sx = from.x + dx * (fr + START_GAP), sy = from.y + dy * (fr + START_GAP);
  const rT = bodyRadius(to);
  const dd = (to.x - sx) * dx + (to.y - sy) * dy;
  const limbX = sx + dx * (dd - rT), limbY = sy + dy * (dd - rT);
  const vEnd = 3 * ATLAS.maxSpeed;
  const glide = (vEnd * vEnd - ATLAS.maxSpeed * ATLAS.maxSpeed) / (2 * ATLAS.decel);
  const endX = limbX - dx * (STOP_GAP + glide), endY = limbY - dy * (STOP_GAP + glide);
  // strefy jak scena / gra: studnie planet × 0,3, pas główny × 0,8
  const wells = planets.map((p) => {
    const r = Number.isFinite(p.r) ? p.r : 100;
    let w;
    if (RING_PLANET_WORLD_RADII[p.id]) w = bodyRadius(p) * 1.4 + 12000;
    else if (p.orbitZone) w = p.orbitZone.gravity || r * 8;
    else w = Math.max(r * 2.2, r + 1500) + 10000;
    return { p, w };
  });
  const main = BELT_DEFINITIONS.find((b) => b.id === 'main' && b.shape === 'ring');
  const beltIn = main ? Math.max(50, main.innerAU * auInWorldUnits) : 0, beltOut = main ? main.outerAU * auInWorldUnits : 0;
  const zoneAt = (x, y) => {
    for (const { p, w } of wells) { const ex = x - p.x, ey = y - p.y; if (ex * ex + ey * ey <= w * w) return WARP_DRIVE.zones.planet; }
    const rr = Math.hypot(x - SUN.x, y - SUN.y);
    return beltOut > 0 && rr >= beltIn && rr <= beltOut ? WARP_DRIVE.zones.belt : 1;
  };
  const flyBodies = planets.filter((p) => p !== from && p !== to).map((p) => ({ x: p.x, y: p.y, r: bodyRadius(p), reach: warpMoonReach(moonsOf(p.id)), id: p.id }));
  const speed = WARP_DRIVES[`warp_${driveKey}`].speed;
  const dist = (endX - sx) * dx + (endY - sy) * dy;
  const planBodies = flyBodies.map((b) => ({ along: (b.x - sx) * dx + (b.y - sy) * dy, lateral: (b.y - sy) * dx - (b.x - sx) * dy, r: b.r, reach: b.reach }));
  const plan = planWarpCruise({ dist, v0: 0, hullLength: HULL_LEN, bodies: planBodies, zone: (sd) => zoneAt(sx + dx * sd, sy + dy * sd), entry: 0.9, lag: 6, dt: 1 / 30, floor: 0.15 },
    { ...warpTripTuneFor(speed), vMax: speed });
  // kadr: wzdłuż kursu — pion (kurs „gora”) albo poziom (kurs „prawo”) ekranu
  const hwS = VW * 0.5 / ZOOM, hhS = VH * 0.5 / ZOOM / Math.cos(TILT);
  const along = kurs === 'gora' ? hhS : hwS, across = kurs === 'gora' ? hwS : hhS;
  const lead = LEAD * along;
  // fizyka skoku jak index.html (physicsStep, warp 'active') + rampa wyjścia
  const dt = 1 / 240;
  let x = sx, y = sy, v = 0, t = 0, prog = 0, inFrame = 0, firstIn = -1, lastIn = -1, vMin = Infinity, ramp = null;
  let phase = 'active';
  for (let i = 0; i < 240 * 80; i++) {
    if (phase === 'active') {
      prog = Math.min(1, prog + dt / 0.9);
      const ease = prog * prog * (3 - 2 * prog);
      const fb = warpFlybyFactor(x, y, dx, dy, flyBodies, flyBodies.length);
      const maxV = plan.speed * warpSpeedFactor(zoneAt(x, y), fb);
      const target = maxV * ease;
      v += (target - v) * Math.min(1, 6 * dt);
      const rem = (endX - x) * dx + (endY - y) * dy;
      if (rem <= warpExitRampDistance(v, HULL_LEN, vEnd)) { ramp = createWarpExitRamp({ v0: v, hullLength: HULL_LEN, dirX: dx, dirY: dy, vEnd }); phase = 'exit'; }
    } else if (phase === 'exit') {
      ramp.age += dt;
      const s = sampleWarpExitRamp(ramp, ramp.age, {});
      v = s.speed;
      if (s.phase === 'done') break;
    }
    x += dx * v * dt; y += dy * v * dt; t += dt;
    // Mars w kadrze: tarcza przecina prostokąt kadru (środek kadru = statek + wyprzedzenie)
    const cx = x + dx * lead, cy = y + dy * lead;
    const ox = mars.x - cx, oy = mars.y - cy;
    const a = Math.abs(ox * dx + oy * dy), c = Math.abs(oy * dx - ox * dy);
    const gx = Math.max(0, a - along), gy = Math.max(0, c - across);
    if (Math.hypot(gx, gy) <= bodyRadius(mars)) {
      inFrame += dt;
      if (firstIn < 0) firstIn = t;
      lastIn = t;
      vMin = Math.min(vMin, v);
    }
  }
  return {
    cruise: Math.round(plan.speed), planT: +plan.time.toFixed(2), inFrame: +inFrame.toFixed(2),
    vMars: Number.isFinite(vMin) ? Math.round(vMin) : null, odT: firstIn >= 0 ? +firstIn.toFixed(2) : null, doT: lastIn >= 0 ? +lastIn.toFixed(2) : null,
    kadr: `${Math.round(2 * along / 1000)} × ${Math.round(2 * across / 1000)} tys. j.`
  };
}

const out = {};
console.log(`kadr ${VW}×${VH}, zoom ${ZOOM}, pochylenie ${(TILT * 180 / Math.PI).toFixed(0)}°, wyprzedzenie ${LEAD} pół kadru`);
for (const [trasa, lat] of [['nad', 0], ['jowisz', 75000]]) {
  for (const kurs of KURSY) {
    for (const naped of ['mk1', 'mk2', 'mk3']) {
      const r = run(lat, naped, kurs);
      out[`${trasa}-${kurs}-${naped}`] = r;
      console.log(`${trasa.padEnd(7)} ${kurs.padEnd(6)} ${naped}  przelotowa ${String(r.cruise).padStart(6)} j/s  plan ${String(r.planT).padStart(5)} s  Mars w kadrze ${String(r.inFrame).padStart(5)} s  (od ${r.odT} do ${r.doT} s, najwolniej ${r.vMars} j/s)  kadr ${r.kadr}`);
    }
  }
}
if (args.json) writeFileSync(args.json, JSON.stringify(out, null, 2));
