// STUDNIE GRAWITACYJNE W WARPIE GRACZA (BRIEF-studnie, decyzja użytkownika 2026-10-26: „nie można odpalić warpa PRZY
// planecie i trzeba od niej kawałek odlecieć, ale samo przelatywanie w warpie? powinno jak najbardziej być … nie wymuszasz
// przelotu bokiem”): start skoku w studni planety / małego ciała / słońca zablokowany (odmowa z komunikatem; TRAVEL TO
// wyprowadza hipercruise'em do brzegu, potem skok), w locie studnia planety nie hamuje (słońce, baza piratów, przechwyt
// misji 2 — jak dawniej), planista bez objazdów studni planet, podłoga łącznego zwolnienia nad planetą.
// Poprawki po recenzji (2026-10-27): wyjście ze studni z hali K-7 / zatoki osią doku przez bramę, przez jądro (pas budowli
// portu) promieniowo — bez stycznej przez hale (rozgrywka ust. 1); wnętrze ringu — start wolno (ust. 2); odcinek wyjścia
// nie krótszy niż próg hipercruise'u (ust. 3); polska nazwa ciała (ust. 4); bez komunikatów stref planet w przelocie (ust. 5);
// księżyce z bryłą w zwolnieniu skoku (obraz W4).
// Logika na warpDrive.js / travelNav.js (przypadki na funkcjach dawnego index.html usunięte z wycięciem starej gry).
// node --test tests/warpStudnie.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  WARP_SLOW_FLOOR, warpSpeedFactor, WARP_FLYBY_DEFAULTS, warpFlybySlowdown, planWarpCruise, simulateWarpLeg, warpTripTuneFor,
  warpLegTimeline
} from '../src/game/warpDrive.js';
import { TRAVEL_TUNE, wellExitPoint, segmentCrossesCircle } from '../src/game/travelNav.js';
import { WARP_DRIVES } from '../src/data/driveModes.js';
import { WORLD_LENS_DEFAULTS, warpLensFrame, newWarpLensFrame, warpLensQ } from '../src/3d/warp/worldLens.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// ── pkt 4: podłoga łącznego zwolnienia ─────────────────────────────────────────────────────────────────────────────
test('pkt 4: podłoga = najgłębszy sam przelot (× 0,15); strefa × przelot nie niżej; strefa sama — bez zmian', () => {
  assert.ok(near(WARP_SLOW_FLOOR, 1 - WARP_FLYBY_DEFAULTS.depth, 1e-12), 'podłoga = sam przelot (najgłębsze zwolnienie przy ciele)');
  const fMin = warpFlybySlowdown(0, 0, 48000);   // przelot centralny nad tarczą (Jowisz)
  assert.ok(near(fMin, 0.15, 1e-12));
  assert.ok(near(warpSpeedFactor(0.3, fMin), 0.15, 1e-12), 'nad planetą w jej studni: × 0,15 (dawniej × 0,045)');
  assert.ok(near(warpSpeedFactor(0.3, fMin, 0), 0.045, 1e-12), 'bez podłogi — dawne × 0,045');
  assert.equal(warpSpeedFactor(0.3, 1), 0.3, 'strefa sama (bez ciała) — bez zmian');
  assert.equal(warpSpeedFactor(0.8, 1), 0.8);
  assert.equal(warpSpeedFactor(1, 0.5), 0.5, 'sam przelot — bez zmian');
  assert.ok(near(warpSpeedFactor(0.8, 0.15), 0.15, 1e-12), 'pas × przelot — podłoga');
  assert.ok(near(warpSpeedFactor(0.3, 0.6), 0.18, 1e-12), 'iloczyn ponad podłogą — bez zmian');
  assert.equal(warpSpeedFactor(0.1, 0.5), 0.1, 'strefa wolniejsza niż podłoga zostaje sobą (podłoga nie przyspiesza strefy)');
  assert.ok(near(warpSpeedFactor(1, 0.15 * 0.5), 0.15, 1e-12), 'dwa ciała naraz — też podłoga');
  assert.equal(warpSpeedFactor(NaN, NaN), 1);
});

test('pkt 4: plan prędkości (planWarpCruise) — przelot centralny nad Jowiszem, Mk I / II / III (uzasadnienie podłogi)', () => {
  // odcinek 1,5 mln j., Jowisz (r 48 tys., studnia 66,75 tys.) dokładnie na kursie w połowie
  const L = 1.5e6;
  const base = { dist: L, v0: 0, hullLength: 1800, bodies: [{ along: L / 2, lateral: 0, r: 48000 }],
    zone: (s) => (Math.abs(s - L / 2) < 66750 ? 0.3 : 1), entry: 0.9, lag: 6, dt: 1 / 60 };
  for (const id of ['warp_mk1', 'warp_mk2', 'warp_mk3']) {
    const tune = warpTripTuneFor(WARP_DRIVES[id].speed);
    const withFloor = planWarpCruise(base, tune);
    const old = planWarpCruise({ ...base, floor: 0 }, tune);
    assert.ok(Math.abs(withFloor.time - withFloor.target) < 0.05, `${id}: plan trafia w czas podróży`);
    // dawniej plan nadrabiał × 0,045 nad tarczą prędkością przelotową (+31–42%) — wszystko inne w kadrze szybciej
    assert.ok(old.speed > withFloor.speed * 1.3, `${id}: ${Math.round(old.speed)} vs ${Math.round(withFloor.speed)}`);
    // ta sama prędkość przelotowa: z podłogą wcześniej u celu (czas nad tarczą krótszy)
    assert.ok(simulateWarpLeg(withFloor.speed, base) < simulateWarpLeg(withFloor.speed, { ...base, floor: 0 }) - 1);
    // oś czasu planu (warpLegTimeline) — ta sama symulacja
    const T = new Float64Array(1);
    const res = {};
    assert.equal(warpLegTimeline(withFloor.speed, base, new Float64Array([L / 2]), T, res, withFloor.target + 30),
      simulateWarpLeg(withFloor.speed, base, withFloor.target + 30));
    assert.ok(T[0] > 0 && T[0] < res.exitT);
  }
  // symulator soczewki — ta sama funkcja
  assert.match(read('scripts/webgpu/warp-soczewka-sym.mjs'), /const vmax = cruise \* WD\.warpSpeedFactor\(zoneAt\(x, y, sc\), WD\.warpFlybyFactor\(/);
});

test('pkt 4: podłoga 0,15 trzyma obraz przelotu centralnego w P4 z dużym zapasem (prawdziwa mapa O1, 1080p)', () => {
  // Mapa O1 (worldLens.js: warpLensFrame / warpLensQ — kadr 1080p, kotwica 189 px pod środkiem, napęd z WARP_DRIVES): punkt
  // osi kursu za statkiem, którego obraz leży na DOLNEJ krawędzi kadru (wylot dołem), jedzie |d(q · a)/da| · v. Przy
  // prędkości podłogi z sufitu planu (WARP_SLOW_FLOOR · vMax) — z zapasem pod P4 (60 px/kl.); granica P4 — podłoga ≥ 0,3.
  const anchorY = 189;
  for (const id of ['warp_mk1', 'warp_mk2', 'warp_mk3']) {
    const F = warpLensFrame(0, -1, 960, 540, 0, anchorY, WORLD_LENS_DEFAULTS, newWarpLensFrame(), WARP_DRIVES[id].speed);
    const Q = {};
    const img = (a) => warpLensQ(0, -a, 1, F.s, F, Q).q * a;   // obraz punktu osi kursu (a < 0 — za statkiem) [px od kotwicy]
    // a na dolnej krawędzi: |img(a)| = 540 − anchorY (bisekcja; obraz za statkiem rośnie monotonicznie)
    let lo = -F.A * 0.95;
    let hi = -1;
    for (let k = 0; k < 80; k++) {
      const m = (lo + hi) / 2;
      if (-img(m) > 540 - anchorY) lo = m; else hi = m;
    }
    const a = (lo + hi) / 2;
    const rate = Math.abs(img(a + 1) - img(a - 1)) / 2;   // px na j. drogi
    const vMax = warpTripTuneFor(WARP_DRIVES[id].speed).vMax;   // sufit prędkości przelotowej planu
    const edge = rate * WARP_SLOW_FLOOR * vMax / 60;
    assert.ok(edge < 30, `${id}: dolna krawędź przy suficie prędkości ${edge.toFixed(1)} px/kl. (a ${Math.round(a)} j.)`);
    assert.ok(60 / (rate * vMax / 60) > 0.3, `${id}: granica P4 podłogi ${(60 / (rate * vMax / 60)).toFixed(2)}`);
  }
});

test('pkt 3: wyjście ze studni startu (wellExitPoint) — prosto ku celowi; przez jądro albo z jądra promieniowo; wymuszony kierunek; próg odcinka', () => {
  const well = { x: 0, y: 0, r: 55752, rIn: 46752 };
  const R = 55752 + TRAVEL_TUNE.wellExit;
  // statek w pasie studni poza jądrem (50 tys.), cel na zewnątrz — punkt na promieniu ku celowi
  const pos = { x: 50000, y: 0 };
  const p1 = wellExitPoint(pos, { x: 2e6, y: 3e5 }, well);
  assert.ok(near(Math.hypot(p1.x, p1.y), R, 1e-6));
  const u = Math.atan2(3e5, 2e6 - 50000);
  assert.ok(near(Math.atan2(p1.y - pos.y, p1.x - pos.x), u, 1e-9), 'najkrótsza droga w stronę celu');
  assert.equal(p1.radial, false);
  // cel za planetą — prosta przez jądro (ring, planeta): PROMIENIOWO (recenzja rozgrywki ust. 1 — dawna styczna jądra szła
  // przez hale K-7 i mijała planetę; promieniowy wylot + skok przez środek studni daje przelot nad tarczą)
  const p2 = wellExitPoint(pos, { x: -2e6, y: 1e5 }, well);
  assert.ok(near(p2.x, R, 1e-6) && near(p2.y, 0, 1e-6) && p2.radial === true);
  // statek w jądrze — promieniowo na zewnątrz
  const p3 = wellExitPoint({ x: 0, y: -46002 }, { x: 3e6, y: 0 }, well);
  assert.ok(near(p3.x, 0, 1e-6) && near(p3.y, -R, 1e-6));
  // kierunek wymuszony (wylot z doku osią doku) i najkrótszy odcinek (próg hipercruise'u — wydłużenie w tym samym kierunku)
  const p4 = wellExitPoint({ x: 0, y: 53000 }, { x: 0, y: -2e6 }, well, TRAVEL_TUNE.wellExit, {}, { dir: { x: 0, y: 2 }, minLen: 10300 });
  assert.ok(near(p4.x, 0, 1e-9) && near(p4.y, 53000 + 10300, 1e-6), 'osią doku, wydłużony do progu');
  const p5 = wellExitPoint({ x: 0, y: 30000 }, { x: 0, y: -2e6 }, well, TRAVEL_TUNE.wellExit, {}, { minLen: 10300 });
  assert.ok(near(p5.y, R, 1e-6), 'dłuższy niż próg — bez zmian');
  // odcinek przez koło (planista: cel w zapasie wyjścia — prosto tylko poza jądrem)
  assert.equal(segmentCrossesCircle({ x: 50000, y: 0 }, { x: -57000, y: 0 }, 0, 0, 46752), true);
  assert.equal(segmentCrossesCircle({ x: 50000, y: 0 }, { x: 57000, y: 3000 }, 0, 0, 46752), false);
});
