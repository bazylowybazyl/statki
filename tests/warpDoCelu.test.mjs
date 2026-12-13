// WARP ZAWSZE DO CELU (DECYZJE-2 T1–T4, 2026-10-26): wybór skoku klawiszem warpa (kurs → cel w stożku ±20° → skok
// awaryjny 400 tys. j.), planista skoku awaryjnego (skrócony przed studnią i brzegiem świata), oś czasu planu trasy,
// przyciąganie TRAVEL TO w CIC, stałe kąty planet z ziarna zapisu, hipercruise krótkich odcinków TRAVEL TO.
// node --test tests/warpDoCelu.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  WARP_COURSE_TUNE, warpConeError, pickWarpConeTarget, chooseWarpJump, warpConeAimPoint, warpChargeTurn, WARP_CHARGE_TURN,
  warpCourseInCone
} from '../src/game/warpCourse.js';
import {
  WARP_EMERGENCY, WARP_EXIT, planWarpEmergency, warpExitRampTime, createWarpExitRamp, warpLegTimeline, simulateWarpLeg,
  planWarpCruise, warpTripTuneFor, WARP_FLYBY_DEFAULTS
} from '../src/game/warpDrive.js';
import {
  TRAVEL_TUNE, travelHypercruiseLegOk, travelApproachPoint, snapTravelTarget
} from '../src/game/travelNav.js';
import {
  buildSystemMap, normalizeWorldSeed, planetAngleFromSeed, systemMapAngleForSeed, resolveWorldSeed, SYSTEM_MAP_PLANETS
} from '../src/data/systemMap.js';
import { ECONOMY_SAVE_VERSION } from '../src/game/traffic/economySave.js';
import { HYPERCRUISE_TUNE, WARP_DRIVES } from '../src/data/driveModes.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const deg = Math.PI / 180;

// ── T1: stożek celu ─────────────────────────────────────────────────────────────────────────────────────────────
test('T1 stożek: odchyłka z tarczą (dziób na studni = 0), ±20°, kolejność — najmniejsza odchyłka, potem najbliższy', () => {
  const pos = { x: 0, y: 0 };
  assert.equal(WARP_COURSE_TUNE.cone, 20 * deg);
  assert.ok(near(warpConeError(pos, 0, 100000, 100000 * Math.tan(10 * deg)), 10 * deg, 1e-9));
  // tarcza 50 tys. j. w 100 tys. j. (atan 0,5 = 26,6°) — dziób 25° obok środka trafia w tarczę
  assert.equal(warpConeError(pos, 0, 100000 * Math.cos(25 * deg), 100000 * Math.sin(25 * deg), 50000), 0);
  const legFor = (c) => ({ x: c.tx ?? c.x, y: c.ty ?? c.y, kind: 'warp' });
  const a = { x: 500000, y: 500000 * Math.tan(12 * deg), r: 0, label: 'A' };
  const b = { x: 900000, y: 900000 * Math.tan(4 * deg), r: 0, label: 'B' };
  const off = { x: 300000, y: 300000 * Math.tan(25 * deg), r: 0, label: 'poza' };
  const pick = pickWarpConeTarget(pos, 0, [a, b, off], legFor);
  assert.equal(pick.cand, b, 'mniejsza odchyłka wygrywa');
  assert.ok(near(pick.bearing, 4 * deg, 1e-9), 'dokładny namiar');
  // dwa cele na tarczy (odchyłka 0) — bliższy
  const p1 = { x: 800000, y: 0, r: 100000, label: 'daleka planeta' };
  const p2 = { x: 300000, y: 30000, r: 60000, label: 'bliska planeta' };
  assert.equal(pickWarpConeTarget(pos, 0, [p1, p2], legFor).cand, p2);
  assert.equal(pickWarpConeTarget(pos, 0, [off], legFor), null, 'poza stożkiem — nic');
  // za blisko (minDist) — pominięty
  assert.equal(pickWarpConeTarget(pos, 0, [{ x: 30000, y: 0 }], legFor, { minDist: 40000 }), null);
});

test('T1 stożek: odcinek planisty musi być skokiem w stożku (nie dolot napędem, nie objazd w bok)', () => {
  const pos = { x: 0, y: 0 };
  const c = { x: 600000, y: 0, r: 0, label: 'C' };
  const d = { x: 700000, y: 70000, r: 0, label: 'D' };
  // C: pierwszy odcinek to objazd studni 60° w bok — pominięty; D: skok prosto
  const legFor = (t) => (t === c ? { x: 100000, y: 173000, kind: 'warp' } : { x: t.x, y: t.y, kind: 'warp' });
  assert.equal(pickWarpConeTarget(pos, 0, [c, d], legFor).cand, d);
  // dolot napędem (cel bliżej niż minWarp / w studni startu) — nie jest skokiem
  assert.equal(pickWarpConeTarget(pos, 0, [c], () => ({ x: 600000, y: 0, kind: 'drive' })), null);
  assert.equal(pickWarpConeTarget(pos, 0, [c], () => null), null);
});

test('T1 wybór skoku: kurs w ±5° → cel w stożku → skok awaryjny; skok awaryjny za krótki — odmowa z powodem', () => {
  const pos = { x: 0, y: 0 };
  const legFor = (c) => ({ x: c.x, y: c.y, kind: 'warp' });
  const em = (dx, dy) => planWarpEmergency(pos, dx, dy, [], null);
  const course = { x: 500000, y: 500000 * Math.tan(4 * deg), kind: 'warp' };
  const cone = { x: 400000, y: 400000 * Math.tan(15 * deg), label: 'Mars' };
  let j = chooseWarpJump({ pos, heading: 0, courseLeg: course, courseLabel: 'K-7', candidates: [cone], legFor, emergency: em });
  assert.equal(j.kind, 'course');
  assert.equal(j.label, 'K-7');
  assert.ok(near(j.bearing, 4 * deg, 1e-9));
  // kurs poza ±5°, ale w stożku ±20° — kurs gracza wygrywa z innym celem w stożku (recenzja T ust. 6: kurs na Jowisza
  // 8° od dzioba i Mars w stożku — skok idzie kursem)
  j = chooseWarpJump({ pos, heading: 0, courseLeg: { ...course, y: 500000 * Math.tan(8 * deg) }, courseLabel: 'Jowisz', candidates: [{ ...cone, y: 0 }], legFor, emergency: em });
  assert.equal(j.kind, 'course');
  assert.equal(j.label, 'Jowisz');
  assert.ok(near(j.bearing, 8 * deg, 1e-9));
  assert.ok(warpCourseInCone(8 * deg) && !warpCourseInCone(20.01 * deg));
  // kurs poza stożkiem — cel ze stożka (kurs zostaje dla HUD-u, skok idzie do celu przed dziobem)
  j = chooseWarpJump({ pos, heading: 0, courseLeg: { ...course, y: 500000 * Math.tan(25 * deg) }, candidates: [cone], legFor, emergency: em });
  assert.equal(j.kind, 'cone');
  assert.equal(j.label, 'Mars');
  // odcinek napędem nie jest kursem skoku
  j = chooseWarpJump({ pos, heading: 0, courseLeg: { ...course, kind: 'drive' }, candidates: [], legFor, emergency: em });
  assert.equal(j.kind, 'emergency');
  assert.equal(j.bearing, 0, 'skok awaryjny dokładnie w dziób');
  assert.ok(near(j.aim.x, WARP_EMERGENCY.dist) && near(j.aim.y, 0));
  // studnia 30 tys. j. przed dziobem — za krótko
  j = chooseWarpJump({ pos, heading: 0, candidates: [], legFor, emergency: (dx, dy) => planWarpEmergency(pos, dx, dy, [{ x: 40000, y: 0, r: 9000 }], null) });
  assert.equal(j.kind, null);
  assert.equal(j.reason, 'well');
});

// ── T1: skok awaryjny ───────────────────────────────────────────────────────────────────────────────────────────
test('T1 skok awaryjny: 400 tys. j. w dziób; skrócony przed brzegiem studni (zapas jak TRAVEL TO) i świata; studnia startu nie skraca', () => {
  assert.equal(WARP_EMERGENCY.dist, 400000);
  assert.equal(WARP_EMERGENCY.minDist, TRAVEL_TUNE.minWarp, 'najkrótszy skok = najkrótszy odcinek warpem TRAVEL TO');
  assert.equal(WARP_EMERGENCY.wellMargin, TRAVEL_TUNE.wellMargin, 'koniec przed studnią z tym samym zapasem co TRAVEL TO');
  const pos = { x: 1_000_000, y: 1_000_000 };
  const free = planWarpEmergency(pos, 1, 0, [], { w: 1e7, h: 1e7 });
  assert.ok(free.ok && free.cut === 'none' && near(free.dist, 400000) && near(free.x, 1_400_000));
  // studnia na kursie: koniec dokładnie wellMargin przed brzegiem
  const well = { x: 1_300_000, y: 1_010_000, r: 50000 };
  const cut = planWarpEmergency(pos, 1, 0, [well], { w: 1e7, h: 1e7 });
  assert.equal(cut.cut, 'well');
  assert.equal(cut.well, well);
  assert.ok(near(Math.hypot(cut.x - well.x, cut.y - well.y), well.r + TRAVEL_TUNE.wellMargin, 1e-6));
  assert.ok(cut.ok && cut.dist < 400000);
  // studnia, w której statek stoi (port) — wylot, bez skracania
  const home = { x: 1_010_000, y: 1_000_000, r: 60000 };
  assert.equal(planWarpEmergency(pos, 1, 0, [home], { w: 1e7, h: 1e7 }).cut, 'none');
  // studnia za rufą / obok kursu — bez wpływu
  assert.equal(planWarpEmergency(pos, 1, 0, [{ x: 600000, y: 1_000_000, r: 50000 }, { x: 1_200_000, y: 1_200_000, r: 50000 }], null).cut, 'none');
  // brzeg świata: koniec edgeMargin przed brzegiem, za krótko — odmowa
  const edge = planWarpEmergency({ x: 9_800_000, y: 5e6 }, 1, 0, [], { w: 1e7, h: 1e7 });
  assert.equal(edge.cut, 'edge');
  assert.ok(near(edge.x, 1e7 - WARP_EMERGENCY.edgeMargin) && edge.ok);
  const wall = planWarpEmergency({ x: 9_950_000, y: 5e6 }, 1, 0, [], { w: 1e7, h: 1e7 });
  assert.equal(wall.ok, false);
  assert.equal(wall.cut, 'edge');
  // kierunek nieznormalizowany — ten sam wynik
  const n2 = planWarpEmergency(pos, 3, 4, [], null);
  assert.ok(near(n2.x - pos.x, 240000) && near(n2.y - pos.y, 320000));
});

test('T1 skok awaryjny: czasy Mk I / II / III i tempo warstw (W0) — prędkość przelotowa ponad limit kamery gwiazd', () => {
  // AGENT: STAR_SPEED_CAP w warpNurt.js — gwiazdy w warpie liczą tempo z min(v, 14 000), wszystkie warstwy (deep / mid /
  // speed) z TEJ SAMEJ prędkości kamery, więc kolejność W0 (DECYZJE-2) nie zależy od prędkości skoku. Poza mijanym ciałem
  // skok awaryjny leci ponad limitem także w strefie planety (× 0,3) — gwiazdy mają wtedy dokładnie tempo zwykłego skoku.
  // Przy mijanym ciele (zwolnienie do 1 − depth = 0,15) skok awaryjny schodzi pod limit (Mk II: 9,0 tys. j/s; w strefie
  // planety nad tarczą też 9,0 tys. — podłoga łącznego zwolnienia WARP_SLOW_FLOOR, BRIEF-studnie pkt 4; dawniej × 0,045 =
  // 2,7 tys.) — wszystkie warstwy gwiazd zwalniają w tej samej proporcji (recenzja T ust. 12).
  const cap = Number(/const STAR_SPEED_CAP = (\d+);/.exec(read('src/3d/warp/warpNurt.js'))?.[1]);
  assert.equal(cap, 14000);
  const out = {};
  for (const id of ['warp_mk1', 'warp_mk2', 'warp_mk3']) {
    const tune = warpTripTuneFor(WARP_DRIVES[id].speed);
    const plan = planWarpCruise({ dist: WARP_EMERGENCY.dist, v0: 0, hullLength: 1800, bodies: [], entry: 0.9, lag: 6, dt: 1 / 30 }, tune);
    out[id] = plan;
    assert.ok(plan.speed * 0.3 > cap, `${id}: ${Math.round(plan.speed)} j/s × 0,3 > ${cap}`);
    // przy mijanym ciele — pod limitem (tempo gwiazd × v / cap, wspólne dla warstw)
    assert.ok(plan.speed * (1 - WARP_FLYBY_DEFAULTS.depth) < cap, `${id}: przy mijanym ciele pod limitem kamery gwiazd`);
    assert.ok(plan.time > 5 && plan.time < 9, `${id}: czas do wyjścia ${plan.time.toFixed(2)} s`);
  }
  assert.ok(out.warp_mk1.time >= out.warp_mk2.time && out.warp_mk2.time >= out.warp_mk3.time - 1e-9);
});

// ── T2: plan trasy (oś czasu) ───────────────────────────────────────────────────────────────────────────────────
test('T2 plan trasy: oś czasu = ta sama symulacja co plan prędkości; znaczniki mijane po kolei; czas rampy = tHalt', () => {
  const o = { dist: 1_200_000, v0: 0, hullLength: 1800, bodies: [{ along: 600000, lateral: 120000, r: 48000 }],
    zone: (s) => (s > 300000 && s < 500000 ? 0.8 : 1), entry: 0.9, lag: 6, dt: 1 / 30 };
  const plan = planWarpCruise(o, warpTripTuneFor(175000));
  const marks = new Float64Array([600000, 300000, 500000, -1, 5e9, NaN]);
  const T = new Float64Array(6);
  const res = {};
  const t = warpLegTimeline(plan.speed, o, marks, T, res, plan.target + 30);
  assert.equal(t, simulateWarpLeg(plan.speed, o, plan.target + 30), 'ta sama oś co plan prędkości');
  assert.equal(res.exitT, t);
  assert.ok(res.exitV > 0 && res.exitS > 0 && res.exitS < o.dist);
  assert.ok(T[1] > 0 && T[1] < T[2] && T[2] < T[0] && T[0] < t, `${[...T]}`);
  assert.equal(T[3], 0, 'za punktem skoku — od razu');
  assert.ok(Number.isNaN(T[4]) && Number.isNaN(T[5]), 'po początku wyjścia / brak — NaN');
  for (const [v0, vEnd] of [[175000, 0], [60000, 1521], [3000, 1500]]) {
    assert.ok(near(warpExitRampTime(v0, 1800, vEnd), createWarpExitRamp({ v0, hullLength: 1800, vEnd }).tHalt, 1e-9));
  }
  assert.equal(WARP_EXIT.ahead, undefined, 'wysunięcie swobodnego skoku usunięte');
});

// ── T1: CIC — przyciąganie TRAVEL TO ────────────────────────────────────────────────────────────────────────────
test('T1 CIC: TRAVEL TO przyciąga do najbliższego celu (tarcza ciała liczy się jak trafienie), w próżni — punkt', () => {
  const st = { x: 1000, y: 0, snapR: 200, label: 'Stacja' };
  const planet = { x: 0, y: 0, snapR: 8000, label: 'Ziemia' };
  // klik na tarczy planety obok stacji: odległość od brzegu tarczy (0) wygrywa
  assert.equal(snapTravelTarget(3000, 3000, [st, planet], 500), planet);
  // klik przy stacji poza tarczą planety
  const far = { x: 50000, y: 0, snapR: 8000, label: 'Mars' };
  const st2 = { x: 70000, y: 0, snapR: 200, label: 'Port' };
  assert.equal(snapTravelTarget(70500, 0, [far, st2], 1000), st2);
  assert.equal(snapTravelTarget(200000, 0, [far, st2], 1000), null, 'w próżni — punkt');
  assert.equal(snapTravelTarget(0, 0, null, 10), null);
  // punkt podróży: brzeg studni + zapas od strony statku
  const ap = travelApproachPoint({ x: 0, y: 0 }, { x: 1e6, y: 0 }, 100000);
  assert.ok(near(ap.x, 100000 + TRAVEL_TUNE.wellMargin * 2) && near(ap.y, 0));
  assert.deepEqual(travelApproachPoint({ x: 5, y: 6 }, { x: 0, y: 0 }, 0), { x: 5, y: 6 });
  const cic = read('src/ui/cicDisplay.js');
  assert.match(cic, /window\.travelToSnapped\(worldX, worldY, snapR\)/);
  assert.match(cic, /hint: snap \? cicTravelHint\(snap\.label\) : 'PUNKT'/);
});

// ── T3: stałe kąty planet ───────────────────────────────────────────────────────────────────────────────────────
test('T3 kąty planet z ziarna świata: deterministyczne, zależne od id (nie od kolejności), inne dla innego ziarna', () => {
  const a1 = buildSystemMap(140, { angleFor: systemMapAngleForSeed(12345) }).planets;
  const a2 = buildSystemMap(140, { angleFor: systemMapAngleForSeed(12345) }).planets;
  const b = buildSystemMap(140, { angleFor: systemMapAngleForSeed(12346) }).planets;
  assert.deepEqual(a1.map((p) => p.angle), a2.map((p) => p.angle));
  assert.ok(a1.some((p, i) => Math.abs(p.angle - b[i].angle) > 0.1), 'inne ziarno — inny układ');
  for (const p of a1) assert.ok(p.angle >= 0 && p.angle < Math.PI * 2);
  // kąt z id: odwrócona tabela daje te same kąty planet
  const rev = buildSystemMap(140, { planets: [...SYSTEM_MAP_PLANETS].reverse(), angleFor: systemMapAngleForSeed(12345) }).planets;
  for (const p of rev) assert.equal(p.angle, planetAngleFromSeed(12345, p.id));
  // rozkład: 2000 ziaren × 8 planet — każda ćwiartka koła 20–30%
  const q = [0, 0, 0, 0];
  for (let s = 0; s < 2000; s++) for (const p of SYSTEM_MAP_PLANETS) q[Math.floor(planetAngleFromSeed(s * 7919, p.id) / (Math.PI / 2))]++;
  for (const n of q) assert.ok(n / 16000 > 0.2 && n / 16000 < 0.3, `${q}`);
  assert.equal(normalizeWorldSeed('42'), 42);
  for (const bad of [null, '', -1, 1.5, 2 ** 32, 'abc', NaN]) assert.equal(normalizeWorldSeed(bad), null, String(bad));
});

test('T3 ziarno przy starcie strony: ?ziarno=<n> / nowe, zapis tej wersji, bez zapisu albo obca wersja — nowe', () => {
  const rnd = () => 0.25;
  const save = (seed, version = ECONOMY_SAVE_VERSION) => JSON.stringify({ version, worldSeed: seed, world: { version } });
  assert.deepEqual(resolveWorldSeed('?ziarno=777', save(5), ECONOMY_SAVE_VERSION, rnd), { seed: 777, source: 'url' });
  assert.deepEqual(resolveWorldSeed('?ziarno=nowe', save(5), ECONOMY_SAVE_VERSION, rnd), { seed: 1073741824, source: 'new' });
  assert.deepEqual(resolveWorldSeed('', save(5), ECONOMY_SAVE_VERSION, rnd), { seed: 5, source: 'save' });
  assert.deepEqual(resolveWorldSeed('', JSON.parse(save(5)), ECONOMY_SAVE_VERSION, rnd), { seed: 5, source: 'save' });
  assert.equal(resolveWorldSeed('', save(5, 1), ECONOMY_SAVE_VERSION, rnd).source, 'new', 'zapis wersji 1 (losowe kąty) — nowe ziarno');
  assert.equal(resolveWorldSeed('', null, ECONOMY_SAVE_VERSION, rnd).source, 'new');
  assert.equal(resolveWorldSeed('', '{śmieci', ECONOMY_SAVE_VERSION, rnd).source, 'new');
  assert.equal(resolveWorldSeed('', save('x'), ECONOMY_SAVE_VERSION, rnd).source, 'new');
  assert.equal(resolveWorldSeed('?ziarno=-3', null, ECONOMY_SAVE_VERSION, rnd).source, 'new');
});

// ── T4: hipercruise krótkich odcinków ───────────────────────────────────────────────────────────────────────────
test('T4 hipercruise odcinka TRAVEL TO: start tylko, gdy odcinek ≥ minLeg + stopMargin (bez pętli start / wyjście)', () => {
  // Atlas: wyjście 1000 j/s, hamowanie 200 j/s² → 2500 j. + pół promienia przylotu 1600 j.
  const margin = (HYPERCRUISE_TUNE.exitSpeed ** 2) / (2 * 200) + TRAVEL_TUNE.arriveRadius * 0.5;
  assert.equal(margin, 4100);
  const lim = HYPERCRUISE_TUNE.minLeg + margin;
  assert.equal(travelHypercruiseLegOk(lim - 1, HYPERCRUISE_TUNE.minLeg, margin), false, 'dawna pętla: 6–10,1 km');
  assert.equal(travelHypercruiseLegOk(8000, HYPERCRUISE_TUNE.minLeg, margin), false);
  assert.equal(travelHypercruiseLegOk(lim, HYPERCRUISE_TUNE.minLeg, margin), true);
  assert.equal(travelHypercruiseLegOk(NaN, 6000, 0), false);
});

// ── Recenzja T (2026-10-26): obrót w ładowaniu, punkt skoku ze stożka, jądro studni startu, wylot ze studni ───────────
test('recenzja T ust. 1: punkt skoku do ciała ze stożka — namiar ≤ stożek od dzioba, wejście promienia w brzeg studni', () => {
  assert.equal(WARP_COURSE_TUNE.coneWellMargin, TRAVEL_TUNE.wellMargin * 2, '= zapas travelApproachPoint (CIC)');
  const pos = { x: 0, y: 0 };
  const m = WARP_COURSE_TUNE.coneWellMargin;
  // scenariusz recenzji: tarcza 50 tys. j. w 100 tys. j., dziób 25° obok środka — dziób trafia w studnię: bez obrotu
  const c = { x: 100000 * Math.cos(25 * deg), y: 100000 * Math.sin(25 * deg), r: 50000 };
  const a = warpConeAimPoint(pos, 0, c);
  assert.ok(Math.abs(Math.atan2(a.y, a.x)) < 1e-9, 'skok dokładnie w dziób');
  assert.ok(near(Math.hypot(a.x - c.x, a.y - c.y), 50000 + m, 1e-6), 'na brzegu studni + zapas');
  // dawniej punkt podróży na linii do środka: 25° skrętu kadłuba w skoku
  const old = travelApproachPoint(c, pos, c.r);
  assert.ok(near(Math.atan2(old.y, old.x), 25 * deg, 1e-9));
  // losowe ciała w stożku: obrót ≤ stożek, punkt = PIERWSZE wejście w okrąg studni (odcinek go nie przecina wcześniej)
  let worst = 0;
  for (let i = 0; i < 4000; i++) {
    const d = 45000 + ((i * 7919) % 2000) * 900;
    const r = 2000 + ((i * 104729) % 1000) * 0.002 * d * 0.9;
    if (!(d > r + m)) continue;
    const off = (((i * 31337) % 2001) / 1000 - 1) * (WARP_COURSE_TUNE.cone + Math.atan2(r, d));
    const body = { x: d * Math.cos(off), y: d * Math.sin(off), r };
    if (warpConeError(pos, 0, body.x, body.y, r) > WARP_COURSE_TUNE.cone) continue;
    const p = warpConeAimPoint(pos, 0, body);
    const turn = Math.abs(Math.atan2(p.y, p.x));
    worst = Math.max(worst, turn);
    assert.ok(turn <= WARP_COURSE_TUNE.cone + 1e-9, `obrót ${(turn / deg).toFixed(2)}°`);
    assert.ok(near(Math.hypot(p.x - body.x, p.y - body.y), r + m, 1e-4 * (r + m)));
    // środek odcinka pos → p leży poza studnią (pierwsze wejście)
    assert.ok(Math.hypot(p.x / 2 - body.x, p.y / 2 - body.y) > r);
  }
  assert.ok(worst > 15 * deg, `pokrycie: największy obrót ${(worst / deg).toFixed(1)}°`);
  // punkt (r = 0) — punkt podróży; statek w zapasie studni — punkt podróży
  assert.deepEqual(warpConeAimPoint(pos, 0, { x: 5, y: 6, tx: 7, ty: 8, r: 0 }), { x: 7, y: 8 });
  assert.deepEqual(warpConeAimPoint(pos, 0, { x: 50000, y: 0, tx: 1, ty: 2, r: 48500 }), { x: 1, y: 2 });
  // stożek: skok do ciała w dziób; ciało, w którego studni statek stoi — pominięte
  const legFor = (cand, aim) => ({ x: aim.x, y: aim.y, kind: 'warp' });
  const pick = pickWarpConeTarget(pos, 0, [{ ...c, label: 'P' }], legFor);
  assert.ok(pick && Math.abs(pick.err) < 1e-9, 'skok do ciała w dziób');
  assert.equal(pickWarpConeTarget(pos, 0, [{ x: 30000, y: 0, r: 40000 }], legFor), null, 'studnia startu nie jest celem');
});

test('recenzja T ust. 1: dziób dociąga się do namiaru w ładowaniu (0,8 s) — bez skrętu w skoku, bez przeregulowania', () => {
  const rate = Math.PI / 2.5;   // warp.alignRate (72°/s)
  for (const startDeg of [0, 5, 20, 24, -24]) {
    let a = startDeg * deg;
    let w = 0;
    let maxW = 0;
    let maxDw = 0;
    const sign = Math.sign(-a);
    const dt = 1 / 60;
    for (let t = 0; t < 0.8 - 1e-9; t += dt) {
      const w2 = warpChargeTurn(a, w, 0, rate, dt);
      maxDw = Math.max(maxDw, Math.abs(w2 - w));
      w = w2;
      a += w * dt;
      maxW = Math.max(maxW, Math.abs(w));
      if (sign && Math.sign(a) === sign && Math.abs(a) > 0.01 * deg) assert.fail(`przeregulowanie z ${startDeg}°`);   // za namiarem
    }
    assert.ok(Math.abs(a) < 0.3 * deg, `z ${startDeg}°: reszta ${(a / deg).toFixed(3)}° po ładowaniu`);
    assert.ok(maxW <= rate + 1e-9, 'najwyżej alignRate');
    assert.ok(maxDw <= rate * Math.min(1, WARP_CHARGE_TURN.follow / 60) + 1e-9, 'prędkość kątowa bez skoku');
  }
});

test('recenzja T ust. 8: skok awaryjny ze studni startu — wylot tak, w jądro (ring, planeta) nie', () => {
  const home = { x: 0, y: 0, r: 200000, rIn: 50000 };
  const m = WARP_EMERGENCY.wellMargin;
  // port w jądrze (40 tys. j. od środka): dziób na zewnątrz — pełny skok; w głąb — odmowa
  const port = { x: 40000, y: 0 };
  assert.equal(planWarpEmergency(port, 1, 0, [home], null).cut, 'none');
  const inward = planWarpEmergency(port, -1, 0.2, [home], null);
  assert.equal(inward.ok, false);
  assert.equal(inward.cut, 'well');
  assert.equal(planWarpEmergency(port, 0, 1, [home], null).cut, 'none', 'stycznie — wylot');
  // pas studni (150 tys. j.): dziób na jądro — koniec przed nim (z zapasem), obok jądra — bez skracania
  const band = { x: 150000, y: 0 };
  const cut = planWarpEmergency(band, -1, 0, [home], null);
  assert.equal(cut.cut, 'well');
  assert.ok(near(cut.dist, 150000 - 50000 - m, 1e-6) && cut.ok);
  assert.equal(planWarpEmergency(band, -1, 0.6, [home], null).cut, 'none', 'promień mija jądro');
  // bez rIn (dawne wpisy) — wylot jak dawniej
  assert.equal(planWarpEmergency(port, -1, 0, [{ x: 0, y: 0, r: 200000 }], null).cut, 'none');
});
