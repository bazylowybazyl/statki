// Start gry w K-7 (prośba użytkownika 2026-12-04): „halę pokażemy ciemną, wszystkie światła wyłączone, po czym włączymy
// wszystko po kolei” (zasilanie hali — haloPortK7Lights.js, świat ringów, blok `ring`, wejście pyłu hal) oraz „jak gracz
// siedzi w Bellatorze, to slot jest dla Atlasa — chwytaki doku trzymają powietrze” (dopasowanie stanowiska do kadłuba —
// src/game/k7BerthFit.js, ramiona paliwowe, zamki pola).
import test from 'node:test';
import assert from 'node:assert/strict';

const L = await import('../src/3d/haloRing/haloPortK7Lights.js');
const { createK7Layout } = await import('../src/3d/haloRing/haloPortK7Layout.js');
const { hallPowerToInput, hallPowerFromInput } = await import('../src/3d/gasField/hallDustLayout.js');
const { k7FuelGeometry, k7FuelRetarget, k7FuelPosePort } = await import('../src/3d/haloRing/haloPortK7Fuel.js');
const { k7BerthFit, clearK7BerthFit, K7_BERTH_FIT, K7_BERTH_FIT_KEYS } = await import('../src/game/k7BerthFit.js');
const { RING_BLOCK } = await import('../src/render/blocks/ringBlock.js');

const layout = createK7Layout();
const EARTH = { id: 'earth', name: 'Earth', x: 1e6, y: 2e6, r: 7000 };

test('harmonogram zasilania hali: NaN — praca, ciemna — 0, fala od ściany tylnej, po końcu wszystko świeci', () => {
  const P = L.K7_HALL_POWER;
  for (const kind of L.K7_HALL_POWER_KINDS) {
    assert.equal(L.k7HallPowerGain(kind, 0, 3000, NaN), 1, `${kind}: praca`);
    assert.equal(L.k7HallPowerGain(kind, 0, 3000, -1), 0, `${kind}: ciemna`);
    assert.equal(L.k7HallPowerGain(kind, 0, 3000, 0), 0, `${kind}: początek zapalania`);
    for (const z of [300, 3000, 7300]) assert.equal(L.k7HallPowerGain(kind, 1234, z, L.K7_HALL_POWER_END), 1, `${kind} z=${z}: koniec`);
    // fala: przy ścianie tylnej wcześniej niż przy bramie (ten sam rozrzut komórki — x, z w tej samej komórce co do x)
    assert.ok(L.k7HallPowerOnAt(kind, 90, 300) < L.k7HallPowerOnAt(kind, 90, 7300) + P.jitter, `${kind}: fala ku bramie`);
  }
  // kolejność rodzajów: listwy → lampy → szyby → reflektory → soczewki (początki)
  const starts = L.K7_HALL_POWER_KINDS.map((k) => P[k][0]);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] > starts[i - 1], 'rodzaje po kolei');
  // świetlówka migocze: w oknie migotania są zaniki i pełne
  const on = L.k7HallPowerOnAt('lamp', 500, 2000);
  const seen = new Set();
  for (let t = on + 0.01; t < on + P.flicker; t += 0.01) seen.add(L.k7HallPowerGain('lamp', 500, 2000, t));
  assert.ok(seen.has(P.flickFloor) && seen.has(1), 'migotanie lampy po zapaleniu');
  // słońce pod dachem: ciemna — brak, po reflektorach — pełne, praca — pełne
  assert.equal(L.k7HallSunDark(-1), 1);
  assert.equal(L.k7HallSunDark(NaN), 0);
  assert.equal(L.k7HallSunDark(L.K7_HALL_POWER_END), 0);
  assert.ok(L.k7HallSunDark(2) > 0 && L.k7HallSunDark(2) < 1);
  // obrys wnętrza hali = układ K-7
  assert.equal(P.halfWidth, layout.halfWidth);
  assert.equal(P.frontHalfWidth, layout.frontHalfWidth);
  assert.equal(P.bodyEndZ, layout.bodyEndZ);
  assert.equal(P.zBack, layout.backZ);
  assert.equal(P.zFront, layout.frontZ);
});

test('zasilanie hali w świecie ringów: ciemna stoi, zapalanie biegnie czasem klatki i wraca do pracy (NaN)', async () => {
  const { HaloRingWorld } = await import('../src/game/haloRingWorld.js');
  const world = new HaloRingWorld({ planets: [EARTH] });
  const e = world.entries.find((q) => q.key === 'earth');
  assert.ok(e, 'ring Ziemi');
  assert.ok(world.setHallPower('earth', 0, 'dark'));
  const hall = world.hall('earth', 0);
  world.frame({ nowMs: 0, gameDt: 0, frameDt: 0.5 });
  assert.equal(hall.powerT, -1, 'ciemna nie biegnie');
  world.setHallPower('earth', 0, 'start');
  world.frame({ nowMs: 16, gameDt: 0, frameDt: 0.5 });
  assert.equal(hall.powerT, 0.5, 'zapalanie w czasie klatki (także w scenie fabuły — gameDt 0)');
  for (let i = 0; i < 40; i++) world.frame({ nowMs: 16 * i, gameDt: 0, frameDt: 0.5 });
  assert.ok(Number.isNaN(hall.powerT), 'po końcu — praca');
  world.setHallPower('earth', 0, null);
  assert.ok(Number.isNaN(hall.powerT));
});

test('słowo zasilania w wejściu pyłu hal: zera = praca (wyzerowana tablica), ciemna −1, zapalanie 1 + t', () => {
  assert.equal(hallPowerToInput(NaN), 0);
  assert.equal(hallPowerToInput(undefined), 0);
  assert.equal(hallPowerToInput(-1), -1);
  assert.equal(hallPowerToInput(0), 1);
  assert.ok(Number.isNaN(hallPowerFromInput(0)), 'zero — praca');
  for (const t of [-1, 0, 0.25, 4.5]) assert.equal(hallPowerFromInput(hallPowerToInput(t)), t);
});

test('blok `ring` niesie zasilanie hali i dopasowanie stanowiska w pozie', async () => {
  const { createRingBlock, applyRingBlock, createRingMirror } = await import('../src/render/blocks/ringBlock.js');
  for (const k of K7_BERTH_FIT_KEYS) assert.ok(RING_BLOCK.POSE_KEYS.includes(k), `poza niesie ${k}`);
  const poses = new Map([['C-01', { clamp: 1, extension: 1, seat: 1, lock: 1, flow: 0, vent: 0, fx0: -900, fz0: 2500, fx1: -700, fz1: 2510, cx0: -1000, cx1: -600, cz0: 1200, cz1: 2700 }]]);
  const halls = [{ berthVersion: 1, lampLevel: 0.22, powerT: 2.5, layout: { berths: [] }, poses }];
  const world = { clock: 1, entries: [{ key: 'earth', collider: { registry: { halls }, hubOutline: () => null } }] };
  const dict = (() => { const m = new Map(), a = []; return { code(v) { if (v === null || v === undefined) return -1; if (!m.has(v)) { m.set(v, a.length); a.push(v); } return m.get(v); }, value(c) { return c < 0 ? null : a[c]; } }; })();
  const blk = { f64: new Float64Array(4096) };
  createRingBlock().pack(blk, { ringWorld: world }, { dict, resizeBlock() {} });
  const mir = applyRingBlock(blk, dict, createRingMirror());
  const h = mir.entries.earth.halls[0];
  assert.equal(h.powerT, 2.5);
  const p = h.poses.get('C-01');
  assert.equal(p.fx0, -900);
  assert.equal(p.cz1, 2700);
});

test('ramię paliwowe: wlew z pozy przelicza kąty ramienia, NaN i wyzerowane wejście — wlew stanowiska', () => {
  const b = layout.berths.find((q) => q.id === 'C-01');
  const a = b.serviceAnchors[0];
  const g = k7FuelGeometry(b, a);
  const q0 = g.q1w;
  const port = { x: a.target.x, z: a.target.z };
  assert.ok(!k7FuelRetarget(g, NaN, NaN), 'bez wlewu — bez zmiany');
  assert.ok(k7FuelRetarget(g, a.x + a.side * -350, a.z - 300), 'nowy wlew');
  assert.notEqual(g.q1w, q0, 'kąty nad nowym wlewem');
  assert.ok(g.reach, 'w zasięgu');
  assert.ok(k7FuelRetarget(g, 0, 0), 'zera — powrót do wlewu stanowiska');
  assert.equal(g.port.x, port.x);
  assert.equal(g.port.z, port.z);
  const out = {};
  k7FuelPosePort({ fx0: 1, fz0: 2, fx1: 3, fz1: 4 }, -1, out);
  assert.deepEqual(out, { x: 1, z: 2 });
  k7FuelPosePort({ fx0: 1, fz0: 2, fx1: 3, fz1: 4 }, 1, out);
  assert.deepEqual(out, { x: 3, z: 4 });
  k7FuelPosePort(null, 1, out);
  assert.ok(Number.isNaN(out.x));
});

// Okręt bez kadłuba na belkach: maska = fazowany prostokąt z wymiarów sprite'a (hullFootprint) — wystarcza do geometrii.
function shipOnBerth(world, b, w, h, shiftZ = 0) {
  const e = world.entries.find((q) => q.key === 'earth');
  const owner = world.hall('earth', 0);
  const f = owner.frame, place = e.collider.place;
  const hz = b.z + shiftZ;
  const lx = f.origin.x + b.x * f.tx + hz * f.rx;
  const ly = f.origin.y + b.x * f.ty + hz * f.ry;
  const gx = place.x + lx * place.cos - ly * place.sin;
  const gy = place.y - (lx * place.sin + ly * place.cos);
  // kurs: dziobem ku bramie (+z huba) — wektor osi z huba w grze
  const vx = f.rx * place.cos - f.ry * place.sin, vy = -(f.rx * place.sin + f.ry * place.cos);
  return { ship: { pos: { x: gx, y: gy }, angle: Math.atan2(vy, vx), w, h }, place, frame: f };
}

test('dopasowanie stanowiska: zasięg kadłuba i wlewy na kadłubie w zasięgu ramion — dla krótkiego okrętu przy słupkach', async () => {
  const { HaloRingWorld } = await import('../src/game/haloRingWorld.js');
  const world = new HaloRingWorld({ planets: [{ ...EARTH, x: 3e6, y: -1e6 }] });
  const b = layout.berths.find((q) => q.id === 'C-01');
  for (const [name, w, h, shift] of [['flagowiec', 1600, 480, 40], ['Bellator', 624, 187, 900 - 60 - 312]]) {
    const { ship, place, frame } = shipOnBerth(world, b, w, h, shift);
    const fit = {};
    assert.ok(k7BerthFit(ship, place, frame, b, fit), `${name}: na stanowisku`);
    assert.ok(Math.abs((fit.cz1 - fit.cz0) - w) < w * 0.1, `${name}: długość ${fit.cz1 - fit.cz0}`);
    assert.ok(Math.abs((fit.cx1 - fit.cx0) - h * 0.9) < h * 0.25, `${name}: szerokość ${fit.cx1 - fit.cx0}`);
    for (const a of b.serviceAnchors) {
      const px = a.side < 0 ? fit.fx0 : fit.fx1, pz = a.side < 0 ? fit.fz0 : fit.fz1;
      const d = Math.hypot(px - a.x, pz - a.z);
      assert.ok(d >= K7_BERTH_FIT.reachMin && d <= K7_BERTH_FIT.reachMax, `${name} słupek ${a.side}: wlew ${d.toFixed(0)} j. od barku`);
      assert.ok(px >= fit.cx0 && px <= fit.cx1 && pz >= fit.cz0 && pz <= fit.cz1, `${name} słupek ${a.side}: wlew na kadłubie`);
      assert.ok((px - b.x) * a.side >= -40, `${name} słupek ${a.side}: wlew po stronie słupka`);
    }
  }
  // okręt poza stanowiskiem — bez dopasowania
  const { ship, place, frame } = shipOnBerth(world, b, 624, 187, 3000);
  assert.equal(k7BerthFit(ship, place, frame, b, {}), false);
  const p = { fx0: 1, cz1: 2 };
  clearK7BerthFit(p);
  for (const k of K7_BERTH_FIT_KEYS) assert.ok(Number.isNaN(p[k]));
});

test('zamki pola: bez dopasowania rozstaw stanowiska, z dopasowaniem płyty przy burtach i na długości kadłuba', async () => {
  const THREE = await import('three');
  const { k7ClampMatrix } = await import('../src/3d/haloRing/haloPortK7.js');
  const { K7_CLAMP_PADS } = await import('../src/3d/haloRing/haloPortK7Build.js');
  const cl = { x: -810, z: 1930 };
  const m = new THREE.Matrix4();
  k7ClampMatrix(m, cl, -1, { cx0: NaN }, 1);
  assert.ok(m.equals(new THREE.Matrix4()), 'bez dopasowania — jednostkowa');
  const pose = { cx0: -1000, cx1: -620, cz0: 2120, cz1: 2740 };
  const v = new THREE.Vector3();
  for (const side of [-1, 1]) {
    k7ClampMatrix(m, cl, side, pose, 1);
    // środek płyty burty → przy krawędzi kadłuba (+10 j. na zewnątrz)
    v.set(cl.x + side * K7_CLAMP_PADS.across, 0, cl.z + K7_CLAMP_PADS.dz[0]).applyMatrix4(m);
    assert.ok(Math.abs(v.x - ((side < 0 ? pose.cx0 : pose.cx1) + side * 10)) < 1e-6, `burta ${side}: płyta przy burcie`);
    // skrajne płyty w obrysie kadłuba wzdłuż
    for (const dz of [K7_CLAMP_PADS.dz[0], K7_CLAMP_PADS.dz[K7_CLAMP_PADS.dz.length - 1]]) {
      v.set(cl.x + side * K7_CLAMP_PADS.across, 0, cl.z + dz).applyMatrix4(m);
      assert.ok(v.z > pose.cz0 && v.z < pose.cz1, `burta ${side}: płyta ${dz} na długości kadłuba (${v.z.toFixed(0)})`);
    }
  }
  // zamki otwarte (clamp 0) — płyty w rozstawie stanowiska
  k7ClampMatrix(m, cl, 1, pose, 0);
  assert.ok(m.equals(new THREE.Matrix4()));
});

test('kampania od początku na Atlasie (prośba użytkownika 2026-12-04): przesiadka przed sceną workera i rozgrzewką, zapis gracza — jak w zapisie', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(html, /const CAMPAIGN_START_HULL_ID = 'atlas';/);
  const fn = html.slice(html.indexOf('function boardCampaignStartHull()'), html.indexOf('function equipCampaignLoadout()'));
  assert.ok(fn.includes('ensurePlayerOwnsHull(CAMPAIGN_START_HULL_ID)') && fn.includes('applyPlayerHullProfile(CAMPAIGN_START_HULL_ID'), 'przesiadka ścieżką hangaru');
  const sg = html.slice(html.indexOf('async function startGame(opts = {})'));
  const call = sg.indexOf('else if (storyCampaign) boardCampaignStartHull();');
  assert.ok(call > 0, 'tylko kampania bez zapisu gracza (gałąź else wczytania zapisu)');
  const save = sg.indexOf('if (loadedSave) applyPlayerSave(loadedSave, { place: !storyCampaign });');
  assert.ok(save > 0 && save < call && call - save < 300, 'zaraz po wczytaniu zapisu gracza');
  for (const later of ['rwHost.prepare(ship.pos.x, ship.pos.y, 25000', 'initFleet();', 'equipCampaignLoadout();']) {
    assert.ok(sg.indexOf(later) > call, `przesiadka przed: ${later}`);
  }
});
