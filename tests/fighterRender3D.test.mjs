// Myśliwce 3D, etap E2 (reguła `mysliwce`, „OBRAZ 3D”): blok migawki `fighters` (pakowanie ↔ odczyt, worker = off),
// ramka gry (poza z interpolacji, przechył, pochylenie, mgła, kadr, maskowanie, bomby z wysokości zrzutu, bez alokacji),
// bryły rodzajów (trójkąty, oś, obrys, normalne) i moduł obrazu na atrapie Core3D (partia na rodzaj, początek przy
// kamerze, baza nos / skrzydło), WGSL materiału w Node.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {
  FIGHTER_BLOCK, FIGHTER_KINDS, applyFighterBlock, createFighterBlock, createFighterFrame, fighterBlockSize, fighterKindIndex
} from '../src/render/blocks/fighterBlock.js';
import {
  FIGHTER_RENDER_TUNE, fighterBankTarget, fighterDrawPose, fillFighterBombFrame, fillFighterRenderFrame
} from '../src/game/fighterRenderFrame.js';
import { FIGHTER_BOMB_CAP, createFighterBombs } from '../src/game/fighterBombs.js';
import {
  BOMB_GEOMETRY_INDEX, FIGHTER_GEOMETRY_KINDS, FIGHTER_PART, FIGHTER_PIRATE_PAINT, buildFighterGeometryData
} from '../src/3d/fighters/fighters.tsl.js';
import { SHIP_GLB_PALETTES } from '../src/3d/ships3d/ships/shipGlb.js';
import { SHIP3D_MAT } from '../src/3d/ships3d/meshBuilder3D.js';
import { createFighters3D } from '../src/3d/fighters/fighters3D.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const X0 = 6_950_000;
const Y0 = 6_550_000;

function fighter(over = {}) {
  return {
    x: X0, y: Y0, vx: 600, vy: 0, angle: 0, radius: 12, fighter: true, type: 'fighter', fighterDoctrine: 'fighter',
    friendly: true, z: 0, vz: 0, maxSpeed: 1200, ...over
  };
}

test('rodzaje: doktryny eskadr → numer partii, bomby w osobnym wpisie rejestru brył', () => {
  assert.deepEqual(FIGHTER_KINDS, ['fighter', 'interceptor', 'strike', 'bomber', 'torpedo', 'gunship']);
  FIGHTER_KINDS.forEach((k, i) => assert.equal(fighterKindIndex(k), i));
  assert.equal(fighterKindIndex('nieznany'), 0);
  assert.deepEqual(FIGHTER_GEOMETRY_KINDS.slice(0, 6), FIGHTER_KINDS);
  assert.equal(FIGHTER_GEOMETRY_KINDS[BOMB_GEOMETRY_INDEX], 'bomb');
  assert.equal(FIGHTER_BLOCK.BOMB_CAP, FIGHTER_BOMB_CAP, 'blok mieści pełną pulę bomb');
});

// Pierwszy test składania: kształty encji z dalszych testów (inne pola) robią odczyty megamorficzne, a megamorficzny
// odczyt pola z liczbą zmiennoprzecinkową pakuje ją na stercie — w grze dotyczy to każdej pętli po npcs.
test('składanie ramki i bomb bez alokacji (stan ustalony JIT)', async () => {
  const list = [];
  for (let i = 0; i < 200; i++) {
    list.push(fighter({
      x: X0 + i * 30, y: Y0 + (i % 7) * 40, __flOn: true, __flOmega: (i % 5) - 2, vz: (i % 3) * 50,
      fighterDoctrine: FIGHTER_KINDS[i % 6], __pTick: 3, __px: X0 + i * 30 - 10, __py: Y0, __pz: 0, __pa: 0
    }));
  }
  const bombs = createFighterBombs({});
  const target = { x: X0, y: Y0, angle: 0 };
  for (let i = 0; i < 40; i++) bombs.drop({ x: X0 + i, y: Y0, angle: 0, z: 100 }, target, { baseDamage: 1, fallTime: 5 });
  const frame = createFighterFrame();
  const pose = (t, o) => { o.x = t.x; o.y = t.y; o.angle = 0; return true; };
  const benv = { renderPose: pose, visible: (x, y) => x === x && y === y };
  const env = {
    lerp: 0.5, tickId: 3, dt: 1 / 240, isFighter: (e) => e.fighter === true, hidden: (e) => e.dead === true,
    onScreen: (x, y, z, r) => x - X0 < 1e5 + r, cloakVis: () => 1
  };
  const run = () => { fillFighterRenderFrame(list, frame, env); fillFighterBombFrame(bombs, frame, benv); };
  for (let i = 0; i < 400; i++) run();
  assert.equal(frame.count, 200);
  assert.equal(frame.bombCount, 40);
  const bytes = await untilSteady(() => allocatedBytes(run, 200), (b) => b < 4096, { warm: () => { for (let i = 0; i < 200; i++) run(); } });
  assert.ok(bytes < 4096, `alokacje ${bytes} B na 200 klatek`);
});

function filledFrame() {
  const f = createFighterFrame();
  f.count = 3;
  for (let i = 0; i < 3; i++) {
    f.x[i] = X0 + i * 37.25; f.y[i] = Y0 - i * 11.5; f.z[i] = 300 - i * 150.5; f.yaw[i] = 0.3 * i - 1;
    f.roll[i] = 0.7 - i * 0.6; f.pitch[i] = 0.12 * i; f.thrust[i] = 0.25 + 0.3 * i; f.kind[i] = i * 2;
    f.side[i] = i & 1; f.paint[i] = i === 2 ? 1 : 0; f.turret[i] = i === 2 ? 1.1 : 0; f.cloak[i] = 1 - 0.3 * i; f.seed[i] = 1234567 * (i + 1);
    f.radius[i] = 12 + 4 * i;
  }
  f.bombCount = 2;
  for (let i = 0; i < 2; i++) {
    f.bx[i] = X0 - 50 * i; f.by[i] = Y0 + 20; f.bz[i] = 60 * (1 - 0.4 * i); f.bHeading[i] = 2.1;
    f.bT[i] = 0.4 * i; f.bRadius[i] = 5; f.bAge[i] = 0.2 * i; f.bSide[i] = 1 - i;
  }
  return f;
}

const FIELDS = ['x', 'y', 'z', 'yaw', 'roll', 'pitch', 'thrust', 'kind', 'side', 'paint', 'turret', 'cloak', 'seed', 'radius'];
const BOMB_FIELDS = ['bx', 'by', 'bz', 'bHeading', 'bT', 'bRadius', 'bAge', 'bSide'];

test('blok `fighters`: pakowanie ↔ odczyt bit w bit (worker = off), pusty blok bez ramki, limity CAP', () => {
  const frame = filledFrame();
  const block = createFighterBlock();
  assert.equal(block.name, 'fighters');
  assert.equal(block.phase, 'begin');
  const blk = { f64: new Float64Array(fighterBlockSize()) };
  block.pack(blk, { fighters: frame });
  const out = applyFighterBlock(blk, createFighterFrame());
  assert.equal(out.count, 3);
  assert.equal(out.bombCount, 2);
  for (const k of FIELDS) assert.deepEqual([...out[k].slice(0, 3)], [...frame[k].slice(0, 3)], k);
  for (const k of BOMB_FIELDS) assert.deepEqual([...out[k].slice(0, 2)], [...frame[k].slice(0, 2)], k);
  // drugi przebieg przez blok — bit w bit to samo (Float32 → Float64 → Float32 bez strat)
  block.pack(blk, { fighters: out });
  const again = applyFighterBlock(blk, createFighterFrame());
  for (const k of FIELDS) assert.deepEqual([...again[k].slice(0, 3)], [...frame[k].slice(0, 3)], k);
  block.pack(blk, { fighters: null });
  const empty = applyFighterBlock(blk, out);
  assert.equal(empty.count, 0);
  assert.equal(empty.bombCount, 0);
  // limit: więcej maszyn niż CAP — blok niesie CAP, bomby za nimi nadal czytelne
  const big = createFighterFrame(FIGHTER_BLOCK.CAP + 10);
  big.count = FIGHTER_BLOCK.CAP + 10;
  big.bombCount = 1; big.bx[0] = 42; big.bz[0] = 7;
  block.pack(blk, { fighters: big });
  const lim = applyFighterBlock(blk, createFighterFrame());
  assert.equal(lim.count, FIGHTER_BLOCK.CAP);
  assert.equal(lim.bombCount, 1);
  assert.equal(lim.bx[0], 42);
  assert.equal(lim.bz[0], 7);
  // ramka odbiorcy mniejsza niż blok — bomby i tak z właściwego miejsca
  const small = applyFighterBlock(blk, createFighterFrame(4));
  assert.equal(small.count, 4);
  assert.equal(small.bx[0], 42);
});

test('poza: interpolacja między krokami fizyki (x, y, z, kurs), zapasowa poza renderu, bieżąca', () => {
  const e = fighter({ x: 100, y: 50, z: 200, angle: 0.5, __pTick: 7, __px: 80, __py: 40, __pz: 100, __pa: 0.1 });
  const out = { x: 0, y: 0, z: 0, angle: 0 };
  fighterDrawPose(e, 0.25, 7, out);
  assert.equal(out.x, 85); assert.equal(out.y, 42.5); assert.equal(out.z, 125);
  assert.ok(Math.abs(out.angle - 0.2) < 1e-12);
  fighterDrawPose(e, 0.25, 8, out, (n, o) => { o.x = 1; o.y = 2; o.angle = 3; return true; });
  assert.deepEqual(out, { x: 1, y: 2, z: 200, angle: 3 });
  fighterDrawPose(e, 0.25, 8, out);
  assert.deepEqual(out, { x: 100, y: 50, z: 200, angle: 0.5 });
  // kurs przez ±π — krótszą drogą
  const w = fighter({ angle: -3.0, __pTick: 1, __px: 0, __py: 0, __pz: 0, __pa: 3.0 });
  fighterDrawPose(w, 0.5, 1, out);
  assert.ok(Math.abs(Math.abs(out.angle) - Math.PI) < 0.3, `kąt ${out.angle}`);
});

test('przechył: znak ze skrętu, sufit, wygładzanie w czasie klatki (pauza stoi); pochylenie z vz', () => {
  assert.equal(fighterBankTarget(0, 800, 6000), 0);
  assert.ok(fighterBankTarget(2, 800, 6000) > 0, 'skręt w prawo (kąt gry rośnie) — przechył dodatni');
  assert.ok(fighterBankTarget(-2, 800, 6000) < 0);
  assert.equal(fighterBankTarget(100, 2000, 6000), FIGHTER_RENDER_TUNE.maxBank);
  const e = fighter({ __flOn: true, __flOmega: 5, vx: 1200 });
  const frame = createFighterFrame(8);
  const env = { lerp: 1, tickId: 0, dt: 0, isFighter: (x) => !!x.fighter };
  const maxBank32 = Math.fround(FIGHTER_RENDER_TUNE.maxBank);
  fillFighterRenderFrame([e], frame, env);
  assert.equal(frame.roll[0], maxBank32, 'pierwsza klatka — od razu cel');
  e.__flOmega = 0;
  fillFighterRenderFrame([e], frame, env);
  assert.equal(frame.roll[0], maxBank32, 'pauza (dt 0) — przechył stoi');
  env.dt = 1 / 60;
  fillFighterRenderFrame([e], frame, env);
  const r1 = frame.roll[0];
  assert.ok(r1 > 0 && r1 < FIGHTER_RENDER_TUNE.maxBank * 0.95, `wygładzony ${r1}`);
  for (let k = 0; k < 120; k++) fillFighterRenderFrame([e], frame, env);
  assert.ok(Math.abs(frame.roll[0]) < 1e-3, 'wraca do poziomu');
  e.vz = 600; e.vx = 600; e.vy = 0;
  fillFighterRenderFrame([e], frame, env);
  assert.ok(Math.abs(frame.pitch[0] - Math.PI / 4) < 1e-6, 'pochylenie = atan2(vz, |v_poziom|)');
});

test('ramka: mgła i soczewka, kadr, maskowanie, rodzaj, strona, wieżyczka, ziarno stałe, promień', () => {
  const list = [
    fighter({ fighterDoctrine: 'gunship', radius: 20, turretAngle: 1.0, angle: 0.25, friendly: false }),
    fighter({ hidden: true }),
    fighter({ x: X0 + 1e6 }),
    fighter({ cloakV: 0.4, fighterDoctrine: 'bomber', radius: 16 }),
    fighter({ cloakV: 0 }),
    { x: X0, y: Y0, radius: 400 },                       // okręt — nie maszyna
    fighter({ dead: true })
  ];
  const frame = createFighterFrame(16);
  const env = {
    lerp: 1, tickId: 0, dt: 1 / 60, isFighter: (e) => !!e.fighter,
    hidden: (e) => !!e.hidden,
    onScreen: (x, y, z, r) => Math.abs(x - X0) < 5000 + r,
    cloakVis: (e) => (e.cloakV === undefined ? 1 : e.cloakV)
  };
  fillFighterRenderFrame(list, frame, env);
  assert.equal(frame.count, 2);
  assert.equal(frame.kind[0], 5);
  assert.equal(frame.side[0], 0);
  assert.ok(Math.abs(frame.turret[0] - 0.75) < 1e-6, 'wieżyczka względem nosa');
  assert.equal(frame.radius[0], 20);
  assert.equal(frame.kind[1], 3);
  assert.equal(frame.side[1], 1);
  assert.ok(Math.abs(frame.cloak[1] - 0.4) < 1e-6);
  assert.equal(frame.turret[1], 0);
  const seed0 = frame.seed[0];
  assert.ok(seed0 > 0);
  fillFighterRenderFrame(list, frame, env);
  assert.equal(frame.seed[0], seed0, 'ziarno maszyny stałe');
  assert.notEqual(frame.seed[0], frame.seed[1]);
});

test('malowanie piratów: maszyna piratów (isPirate) — 1, reszta 0; strona i malowanie w jednym polu bloku (off = worker)', () => {
  const list = [
    fighter({ friendly: false, isPirate: true }),
    fighter({ friendly: false }),
    fighter({ friendly: true })
  ];
  const frame = createFighterFrame(8);
  fillFighterRenderFrame(list, frame, { lerp: 1, tickId: 0, dt: 0, isFighter: (e) => !!e.fighter });
  assert.equal(frame.count, 3);
  assert.deepEqual([...frame.paint.slice(0, 3)], [1, 0, 0]);
  assert.deepEqual([...frame.side.slice(0, 3)], [0, 0, 1]);
  // blok: pole SIDE = strona | malowanie << 1 — bez nowej kolumny rekordu
  assert.equal(FIGHTER_BLOCK.ITEM.STRIDE, 13);
  const blk = { f64: new Float64Array(fighterBlockSize()) };
  createFighterBlock().pack(blk, { fighters: frame });
  assert.equal(blk.f64[FIGHTER_BLOCK.HEAD + FIGHTER_BLOCK.ITEM.SIDE], 2, 'pirat: strona 0, malowanie 1');
  const out = applyFighterBlock(blk, createFighterFrame(8));
  assert.deepEqual([...out.paint.slice(0, 3)], [1, 0, 0]);
  assert.deepEqual([...out.side.slice(0, 3)], [0, 0, 1]);  // kryterium gry (env.isPirate — w index.html resolveEntityFaction): frakcja piratów bez dawnej flagi
  const byFaction = [fighter({ friendly: false, factionId: 'pirates' }), fighter({ friendly: false, factionId: 'mars' })];
  fillFighterRenderFrame(byFaction, frame, { lerp: 1, tickId: 0, dt: 0, isFighter: (e) => !!e.fighter,
    isPirate: (e) => e.factionId === 'pirates' || e.isPirate === true });
  assert.deepEqual([...frame.paint.slice(0, 2)], [1, 0]);
});

test('bomby: poza celu w renderze, wysokość z₀ bombowca (0 → 60 j.) maleje do 0, mgła punktu', () => {
  const target = { x: X0, y: Y0, angle: 0, pos: { x: X0, y: Y0 }, vel: { x: 0, y: 0 } };
  const bombs = createFighterBombs({});
  const def = { baseDamage: 10, fallTime: 0.5, bombRadius: 6 };
  const high = { x: X0 + 10, y: Y0, angle: 0, vx: 0, vy: 0, z: 300 };
  const flat = { x: X0 - 10, y: Y0, angle: 0, vx: 0, vy: 0, z: 0 };
  assert.ok(bombs.drop(high, target, def));
  assert.ok(bombs.drop(flat, target, def));
  assert.equal(bombs.list[0].z0, 300);
  assert.equal(bombs.list[1].z0, 0);
  const frame = createFighterFrame(4);
  fillFighterBombFrame(bombs, frame);
  assert.equal(frame.bombCount, 2);
  assert.equal(frame.bz[0], 300);
  assert.equal(frame.bz[1], FIGHTER_RENDER_TUNE.bombDropZ);
  assert.equal(frame.bRadius[0], 6);
  bombs.step(0.25);
  // poza renderu celu przesunięta o 7 j. — bomba jedzie z nią
  fillFighterBombFrame(bombs, frame, { renderPose: (t, o) => { o.x = X0 + 7; o.y = Y0; o.angle = 0; return true; } });
  assert.ok(Math.abs(frame.bz[0] - 150) < 1e-4, `z ${frame.bz[0]}`);
  assert.equal(frame.bx[0], X0 + 17);
  fillFighterBombFrame(bombs, frame, { visible: (x) => x > X0 });
  assert.equal(frame.bombCount, 1);
});

test('bryły rodzajów: trójkąty w widełkach, nos +X, obrys z góry jak dawny sprite, normalne na zewnątrz, bez NaN', () => {
  // [długość, rozpiętość] z dawnych sprite'ów (szerokość 2,4 · r · sx, rysunek ~0,88 × ~0,79 kwadratu)
  const SPRITE = { fighter: [12, 1, 1], interceptor: [12, 1.1, 0.78], strike: [13, 1, 1.1], bomber: [16, 0.95, 1.45], torpedo: [15, 1.32, 0.95], gunship: [20, 1.18, 1.32],
    // maszyny Marsa bez pliku modelu — bryły zastępcze myśliwca i bombowca (rejestr; obraz rysuje je partiami TN)
    'fighter-mars': [12, 1, 1], 'bomber-mars': [16, 0.95, 1.45] };
  for (let i = 0; i < FIGHTER_GEOMETRY_KINDS.length; i++) {
    const name = FIGHTER_GEOMETRY_KINDS[i];
    const g = buildFighterGeometryData(i);
    const tris = g.position.length / 9;
    assert.equal(g.normal.length, g.position.length);
    assert.equal(g.part.length, g.position.length / 3);
    for (const v of g.position) assert.ok(Number.isFinite(v), `${name}: NaN w pozycji`);
    for (const v of g.normal) assert.ok(Number.isFinite(v), `${name}: NaN w normalnej`);
    for (const v of g.part) assert.ok(v >= 0 && v <= 8 && Number.isInteger(v), `${name}: część ${v}`);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < g.position.length; k += 3) {
      x0 = Math.min(x0, g.position[k]); x1 = Math.max(x1, g.position[k]);
      y0 = Math.min(y0, g.position[k + 1]); y1 = Math.max(y1, g.position[k + 1]);
    }
    if (name === 'bomb') {
      assert.ok(tris >= 60 && tris <= 400, `bomba: ${tris} trójkątów`);
      assert.ok(Math.abs(x1 - x0 - 12.5) < 1.5, `bomba: długość ${x1 - x0}`);
      continue;
    }
    if (name === 'missile') {
      // rakieta maszyny (Żądło, Grom): smukły korpus ~10 j. przy promieniu 4,5, dysza z tyłu, pas głowicy w barwie strony
      assert.ok(tris >= 60 && tris <= 400, `rakieta: ${tris} trójkątów`);
      assert.ok(Math.abs(x1 - x0 - 9.8) < 1.0, `rakieta: długość ${x1 - x0}`);
      assert.ok(y1 - y0 < 4.5, `rakieta: rozpiętość stateczników ${y1 - y0}`);
      assert.ok([...g.part].includes(FIGHTER_PART.NOZZLE) && [...g.part].includes(FIGHTER_PART.ACCENT), 'rakieta: dysza i pas głowicy');
      continue;
    }
    assert.ok(tris >= 300 && tris <= 800, `${name}: ${tris} trójkątów`);
    const [r, sx, sy] = SPRITE[name];
    assert.equal(g.radius, r, `${name}: promień nominalny`);
    const L = 2.4 * r * sx * 0.88;
    const W = 2.4 * r * sy * 0.79;
    assert.ok(Math.abs((x1 - x0) - L) / L < 0.12, `${name}: długość ${(x1 - x0).toFixed(1)} wobec sprite'a ${L.toFixed(1)}`);
    assert.ok(Math.abs((y1 - y0) - W) / W < 0.12, `${name}: rozpiętość ${(y1 - y0).toFixed(1)} wobec sprite'a ${W.toFixed(1)}`);
    assert.ok(Math.abs((x0 + x1) * 0.5) < 1.5 && Math.abs((y0 + y1) * 0.5) < 1e-6, `${name}: środek obrysu w (0, 0)`);
    // nos (+X) wąski, rufa z dyszami: najdalszy wierzchołek z przodu leży blisko osi
    let noseY = 0;
    for (let k = 0; k < g.position.length; k += 3) if (g.position[k] > x1 - 0.5) noseY = Math.max(noseY, Math.abs(g.position[k + 1]));
    assert.ok(noseY < 2.5, `${name}: nos na osi (|y| ${noseY})`);
    assert.ok([...g.part].includes(FIGHTER_PART.NOZZLE), `${name}: dysze`);
    assert.ok([...g.part].includes(FIGHTER_PART.ACCENT), `${name}: akcent strony`);
    if (name === 'gunship') assert.ok([...g.part].includes(FIGHTER_PART.TURRET), 'kanonierka: wieżyczka');
  }
  // normalne płaskie zgodne z obiegiem (przód = na zewnątrz)
  for (let i = 0; i < FIGHTER_GEOMETRY_KINDS.length; i++) {
    const g = buildFighterGeometryData(i);
    const p = g.position, nrm = g.normal;
    let bad = 0;
    for (let t = 0; t < p.length; t += 9) {
      const ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2];
      const vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * nrm[t] + ny * nrm[t + 1] + nz * nrm[t + 2] <= 0) bad++;
    }
    assert.equal(bad, 0, `${FIGHTER_GEOMETRY_KINDS[i]}: trójkąty odwrócone`);
  }
});

function fakeCore() {
  return { scene: new THREE.Scene(), activeCam1: { x: X0, y: Y0, zoom: 0.3 }, viewZoom: () => 0.3, isFreePerspectiveCamera: () => false };
}

test('obraz: partia na rodzaj (rodzaj bez maszyn nie rysuje), bomby osobno, początek przy kamerze, baza nos / skrzydło', () => {
  const mod = createFighters3D(fakeCore());
  mod.warm = true;
  const frame = filledFrame();
  mod.update(frame, { x: X0, y: Y0 }, { x: 0, y: 0 });
  assert.equal(mod.stats.fighters, 3);
  assert.equal(mod.stats.bombs, 2);
  const meshes = mod.meshes();
  assert.equal(meshes.length, 8);
  const vis = meshes.map((m) => m.visible);
  assert.deepEqual(vis, [true, false, true, false, true, false, true, false]);
  assert.equal(meshes[0].position.x, X0);
  assert.equal(meshes[0].position.y, -Y0);
  const d = meshes[0].geometry.getAttribute('iPos').data.array;
  assert.ok(Math.abs(d[0]) < 1000 && Math.abs(d[1]) < 1000, 'pozycja względem początku');
  assert.equal(d[2], 300, 'wysokość z');
  // rekord 0: kurs gry −1 (scena +1), przechył 0,7 (lewe skrzydło w górę), pochylenie 0
  const f = [d[4], d[5], d[6]], l = [d[8], d[9], d[10]];
  assert.ok(Math.abs(f[0] - Math.cos(1)) < 1e-6 && Math.abs(f[1] - Math.sin(1)) < 1e-6 && Math.abs(f[2]) < 1e-6, `nos ${f}`);
  assert.ok(Math.abs(f[0] * l[0] + f[1] * l[1] + f[2] * l[2]) < 1e-6, 'nos ⟂ skrzydło');
  assert.ok(Math.abs(l[2] - Math.sin(0.7)) < 1e-6, 'przechył > 0 — lewe skrzydło w górę');
  assert.equal(d[3], 1, 'skala = promień / promień nominalny');
  // rekord 2 (rodzaj 4) niesie kąt wieżyczki 1,1 — partia podaje go do iS.y (obraca tylko część TURRET bryły)
  const d4 = meshes[4].geometry.getAttribute('iS').data.array;
  assert.ok(Math.abs(d4[13] - -1.1) < 1e-6, 'kąt wieżyczki w scenie = −kąt gry');
  assert.equal(d4[15], 1, 'malowanie piratów w wolnym polu instancji (iS.w)');
  assert.equal(meshes[0].geometry.getAttribute('iS').data.array[15], 0, 'zwykłe malowanie — 0');
  // daleki zoom: promień na ekranie nie mniejszy niż 4 px (jak dawny sprite), bomba — 2,2 px
  mod.update(frame, { x: X0, y: Y0, zoom: 0.05 }, null);
  assert.ok(Math.abs(meshes[0].geometry.getAttribute('iPos').data.array[3] - (4 / 0.05) / 12) < 1e-4, 'skala z progu px');
  assert.ok(Math.abs(meshes[6].geometry.getAttribute('iPos').data.array[3] - (2.2 / 0.05) / 5) < 1e-4, 'bomba z progu px');
  frame.count = 0; frame.bombCount = 0;
  mod.update(frame, { x: X0, y: Y0 }, null);
  assert.ok(mod.meshes().every((m) => m.visible === false), 'pusta ramka gasi wszystkie partie');
});

test('obraz przed rozgrzewką nie rysuje (pierwszy rysunek nie kompiluje pipeline’u w klatce)', () => {
  const mod = createFighters3D(fakeCore());
  mod.warm = false;
  mod.update(filledFrame(), { x: X0, y: Y0 }, null);
  assert.equal(mod.stats.fighters, 0);
  assert.ok(mod.meshes().every((m) => m.visible === false));
});

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function buildWGSL(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

test('WGSL partii buduje się w Node: jeden materiał, najwyżej 8 buforów wierzchołków, ten sam kod przy każdej budowie', () => {
  const meshes = createFighters3D(fakeCore()).meshes();
  const mat = meshes[0].material;
  for (const m of meshes) {
    assert.equal(m.material, mat, 'wspólny materiał (graf raz na moduł)');
    assert.equal(m.geometry.index, null, 'bez indeksu — ten sam układ we wszystkich partiach');
    const set = new Set();
    for (const a of Object.values(m.geometry.attributes)) set.add(a.isInterleavedBufferAttribute ? a.data : a);
    assert.ok(set.size <= 8, `${m.name}: ${set.size} buforów`);
  }
  const w = buildWGSL(meshes[0]);
  assert.ok(w.vertex.length > 0 && w.fragment.length > 0);
  assert.ok(/discard/.test(w.fragment), 'rozpad maskowania (discard)');
  assert.ok(/vFtPaint/.test(w.fragment) && /vFtPaint/.test(w.vertex), 'malowanie piratów z instancji (varying), bez wariantu materiału');
  const again = createFighters3D(fakeCore()).meshes();
  assert.equal(buildWGSL(again[3]).fragment, w.fragment, 'ten sam WGSL przy każdej budowie');
  assert.equal(buildWGSL(again[3]).vertex, w.vertex);
});

test('malowanie piratów = czerwień okrętów pirackich (paleta modeli z Blendera): lakier — pancerz, panele — ciemny pancerz', () => {
  // decyzja użytkownika 2026-12-03: myśliwce pirackie w tym samym czerwonym co reszta piratów (okręty TN na czerwono)
  const P = SHIP_GLB_PALETTES.pirate;
  assert.equal(FIGHTER_PIRATE_PAINT.hull, P[SHIP3D_MAT.PAINT].color);
  assert.equal(FIGHTER_PIRATE_PAINT.panel, P[SHIP3D_MAT.PANEL].color);
  const red = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  for (const hex of [FIGHTER_PIRATE_PAINT.hull, FIGHTER_PIRATE_PAINT.panel]) {
    const [r, g, b] = red(hex);
    assert.ok(r > 2 * g && r > 2 * b, `${hex} — czerwień`);
  }
});