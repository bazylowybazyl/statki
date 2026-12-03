// Myśliwce 3D, etap E5 — HUD i wybór myszą z wysokością (reguła `mysliwce`, „HUD i wybór”).
// Rzut znaczników z wysokością (pochylenie 40° i 0°), wybór myszą maszyny na wysokości (klik, ramka, T — trafia tam,
// gdzie ją widać; okręt bez zmian), chmury eskadr, radar (rekord i ślad z wysokością) i CIC (podpis wysokości).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readIndexHtml, loadIndexFunction } from './helpers/indexSource.mjs';
import { cameraRoll, cameraTilt } from '../src/render/viewRoll.js';
import { craftViewShift, craftApparentInto } from '../src/game/craftView.js';
import { fcPickNearPoint } from '../src/game/fireControl.js';
import { craftZ } from '../src/game/weapons3D.js';
import { createIffMarkers, IFF_HOSTILE } from '../src/ui/iffMarkers.js';
import { computeFighterClouds, computeBattles } from '../src/game/fighterClouds.js';
import { createRadarFeed } from '../src/ui/radar/radarFeed.js';
import { createRadarTracker, stepRadarTracker, radarTheta } from '../src/ui/radar/radarTracker.js';
import { RADAR_TUNE } from '../src/ui/radar/radarConfig.js';

globalThis.window = globalThis.window || {};
const { cicAltLabel, CIC_ALT_MIN } = await import('../src/ui/cicDisplay.js');

const DEG = Math.PI / 180;
const W = 1600;
const H = 900;
const html = readIndexHtml();

// Rzut i odwrotność HUD-u — prawdziwe funkcje gry (index.html), kamera ortho z pochyleniem.
function makeView(tiltDeg, roll = 0) {
  const camera = { x: 200, y: -150, zoom: 0.45, tilt: tiltDeg * DEG, roll };
  const scope = {
    camera,
    cameraRoll,
    cameraTilt,
    isView3DCamera: () => false,
    View3D: null,
    Game3D: null,
    _stwRay: null,
    getViewportForCamera: () => ({ x: 0, y: 0, w: W, h: H })
  };
  scope.worldToScreenInto = loadIndexFunction(html, 'function worldToScreenInto(wx, wy, cam, out, wz = 0) {', 'worldToScreenInto', scope);
  scope.screenToWorld = loadIndexFunction(html, 'function screenToWorld(sx, sy, camRef = camera) {', 'screenToWorld', scope);
  // wybór myszą: przesunięcie widocznego punktu płaszczyzny (craftPickShift / craftApparentPoint z gry)
  scope.craftViewShift = craftViewShift;
  scope.craftApparentInto = craftApparentInto;
  scope.craftZ = craftZ;
  scope._craftPickK = { kx: 0, ky: 0, on: false };
  scope._craftApp = { x: 0, y: 0 };
  scope.craftPickShift = loadIndexFunction(html, 'function craftPickShift() {', 'craftPickShift', scope);
  scope.craftApparentPoint = loadIndexFunction(html, 'function craftApparentPoint(e, x, y) {', 'craftApparentPoint', scope);
  // poza obrazu maszyny (w grze fighterDrawPose z alfą klatki) — atrapa: pola __rx / __ry albo poza fizyki
  scope.craftHudPose = (e) => ({ x: e.__rx ?? e.x, y: e.__ry ?? e.y, z: e.z || 0, angle: 0 });
  scope.craftPickPoint = loadIndexFunction(html, 'function craftPickPoint(e, x, y) {', 'craftPickPoint', scope);
  return scope;
}

const fighter = () => ({ fighter: true, x: 1000, y: 400, z: 300, radius: 12, friendly: true, type: 'fighter' });
const shipAt = (x, y) => ({ x, y, radius: 400, friendly: true, isCapitalShip: true, type: 'battleship' });

test('E5: widoczny punkt płaszczyzny maszyny = punkt pod kursorem nad jej obrazem (40°, z obrotem kadru i bez)', () => {
  for (const roll of [0, 0.7, -2.3]) {
    const v = makeView(40, roll);
    const f = fighter();
    const s = v.worldToScreenInto(f.x, f.y, v.camera, { x: 0, y: 0 }, f.z);
    const w = v.screenToWorld(s.x, s.y);
    v.craftPickShift();
    const a = v.craftApparentPoint(f, f.x, f.y);
    assert.ok(Math.abs(a.x - w.x) < 1e-6 && Math.abs(a.y - w.y) < 1e-6, `roll ${roll}: ${a.x},${a.y} vs ${w.x},${w.y}`);
    // przesunięcie = z · tg(40°) w stronę „góry kadru” — dawny rachunek mijał maszynę o ~250 j.
    const d = Math.hypot(a.x - f.x, a.y - f.y);
    assert.ok(Math.abs(d - 300 * Math.tan(40 * DEG)) < 1e-6);
  }
  // z góry (`?izo=0`, K — z góry): bez przesunięcia
  const flat = makeView(0);
  flat.craftPickShift();
  const f = fighter();
  const a = flat.craftApparentPoint(f, f.x, f.y);
  assert.equal(a.x, f.x);
  assert.equal(a.y, f.y);
  assert.equal(flat._craftPickK.on, false);
  // okręt (z = 0) — bez przesunięcia także przy pochyleniu
  const v = makeView(40);
  v.craftPickShift();
  const sh = shipAt(-800, 200);
  const b = v.craftApparentPoint(sh, sh.x, sh.y);
  assert.equal(b.x, sh.x);
  assert.equal(b.y, sh.y);
});

test('E5: klik i ramka RTS zaznaczają maszynę tam, gdzie ją widać; okręt jak dawniej', () => {
  for (const tilt of [40, 0]) {
    const v = makeView(tilt);
    const f = fighter();
    const sh = shipAt(-2500, 900);
    v.selectableAllies = () => [sh, f];
    v.selectablePointOf = (u) => u.pos || u;
    v.selectableRadiusOf = (u) => Math.max(24, Number(u?.radius || 24));
    const pick = loadIndexFunction(html, 'function pickSelectableAllyAtWorld(worldPoint) {', 'pickSelectableAllyAtWorld', v);
    const sF = v.worldToScreenInto(f.x, f.y, v.camera, { x: 0, y: 0 }, f.z);
    assert.equal(pick(v.screenToWorld(sF.x, sF.y)), f, `tilt ${tilt}: klik w obraz maszyny`);
    const sS = v.worldToScreenInto(sh.x, sh.y, v.camera, { x: 0, y: 0 }, 0);
    assert.equal(pick(v.screenToWorld(sS.x, sS.y)), sh, `tilt ${tilt}: klik w okręt`);
    if (tilt) {
      // klik w punkt płaszczyzny POD maszyną (dawne miejsce wyboru) już jej nie łapie
      const sBase = v.worldToScreenInto(f.x, f.y, v.camera, { x: 0, y: 0 }, 0);
      assert.equal(pick(v.screenToWorld(sBase.x, sBase.y)), null, 'punkt pod maszyną to nie maszyna');
    }
    // ramka 40 px wokół obrazu maszyny
    const sel = { rect: null, units: new Set(), active: true, dragging: true, additive: false };
    v.Selection = sel;
    v.clearSelection = () => { sel.units.clear(); };
    v.setSelectionUnits = (units) => { sel.units.clear(); for (const u of units) sel.units.add(u); };
    const finish = loadIndexFunction(html, 'function finishSelection() {', 'finishSelection', v);
    const p0 = v.screenToWorld(sF.x - 20, sF.y - 20);
    const p1 = v.screenToWorld(sF.x + 20, sF.y + 20);
    sel.rect = { x0: p0.x, y0: p0.y, x1: p1.x, y1: p1.y };
    finish();
    assert.ok(sel.units.has(f) && !sel.units.has(sh), `tilt ${tilt}: ramka nad obrazem maszyny`);
  }
});

test('E5: wybór myszą bierze pozę OBRAZU maszyny (interpolacja klatki), nie pozę z kroku fizyki', () => {
  const v = makeView(40);
  // obraz maszyny 60 j. za pozą fizyki (szybka maszyna, α klatki < 1)
  const f = { ...fighter(), __rx: 940 };
  v.selectableAllies = () => [f];
  v.selectablePointOf = (u) => u.pos || u;
  v.selectableRadiusOf = (u) => Math.max(24, Number(u?.radius || 24));
  const pick = loadIndexFunction(html, 'function pickSelectableAllyAtWorld(worldPoint) {', 'pickSelectableAllyAtWorld', v);
  const sImg = v.worldToScreenInto(940, f.y, v.camera, { x: 0, y: 0 }, f.z);
  const sPhys = v.worldToScreenInto(f.x, f.y, v.camera, { x: 0, y: 0 }, f.z);
  assert.equal(pick(v.screenToWorld(sImg.x, sImg.y)), f, 'klik w obraz');
  assert.equal(pick(v.screenToWorld(sPhys.x, sPhys.y)), null, 'poza fizyki 60 j. dalej (hitR 36) — nie tam, gdzie widać');
});

test('E5: namiar T / cel pod kursorem (fcPickNearPoint) — maszyna na wysokości tam, gdzie ją widać', () => {
  const v = makeView(40);
  const f = { ...fighter(), friendly: false };
  const sh = { x: -3000, y: 0, radius: 300 };
  const list = [{ e: f }, { e: sh }];
  const env = {
    alive: () => true, tx: (e) => e.x, ty: (e) => e.y, tr: (e) => Math.max(12, e.radius), tz: craftZ,
    viewK: v._craftPickK
  };
  v.craftPickShift();
  const sF = v.worldToScreenInto(f.x, f.y, v.camera, { x: 0, y: 0 }, f.z);
  const m = v.screenToWorld(sF.x, sF.y);
  assert.equal(fcPickNearPoint(list, 2, m.x, m.y, 60, env), f);
  // bez przesunięcia (dawny rachunek) kursor nad obrazem maszyny jej nie łapie
  assert.equal(fcPickNearPoint(list, 2, m.x, m.y, 60, { ...env, viewK: null }), null);
  // okręt bez zmian
  assert.equal(fcPickNearPoint(list, 2, sh.x + 50, sh.y, 60, env), sh);
  // widok z góry: przesunięcie wyłączone — kursor nad (x, y)
  const flat = makeView(0);
  flat.craftPickShift();
  assert.equal(fcPickNearPoint(list, 2, f.x, f.y, 60, { ...env, viewK: flat._craftPickK }), f);
});

test('E5: kwadrat IFF maszyny w rzucie z wysokością (40° — wyżej na ekranie; 0° — jak płasko)', () => {
  for (const tilt of [40, 0]) {
    const v = makeView(tilt);
    const iff = createIffMarkers();
    iff.begin({ W, H, project: (x, y, out, z = 0) => { v.worldToScreenInto(x, y, v.camera, out, z); out.depth = 1; return out; } });
    const rects = [];
    const ctx = {
      save() {}, restore() {}, setLineDash() {}, beginPath() {}, stroke() {},
      rect(x, y, w, h) { rects.push([x + w / 2, y + h / 2]); }
    };
    assert.ok(iff.add(1000, 400, 0, IFF_HOSTILE, true, 300));
    iff.draw(ctx);
    const s = v.worldToScreenInto(1000, 400, v.camera, { x: 0, y: 0 }, 300);
    const base = v.worldToScreenInto(1000, 400, v.camera, { x: 0, y: 0 }, 0);
    // środek kwadratu (zaokrąglony do piksela) — w rzucie maszyny
    assert.ok(Math.abs(rects[0][0] - s.x) <= 1 && Math.abs(rects[0][1] - s.y) <= 1, `tilt ${tilt}`);
    if (tilt) assert.ok(base.y - s.y > 50, 'maszyna na 300 j. — kwadrat wyraźnie nad punktem płaszczyzny');
    else assert.ok(Math.abs(base.y - s.y) < 1e-9);
  }
});

test('E5: chmury eskadr — środek na średniej wysokości, bąbel obejmuje maszyny tam, gdzie je widać', () => {
  const v = makeView(40);
  const k = craftViewShift(v.camera, { kx: 0, ky: 0, on: false });
  const desc = [
    { x: 0, y: 0, z: 400, team: 'friendly' },
    { x: 200, y: 50, z: 0, team: 'friendly' },
    { x: 100, y: -60, z: -200, team: 'friendly' },
    { x: 600, y: 0, z: 100, team: 'enemy' }
  ];
  const { clouds } = computeFighterClouds(desc, { linkDist: 720, viewK: k, minRadius: 1, radiusPad: 0 });
  const fr = clouds.find((c) => c.team === 'friendly');
  assert.ok(Math.abs(fr.cz - 200 / 3) < 1e-9);
  const zoom = v.camera.zoom;
  const c = v.worldToScreenInto(fr.cx, fr.cy, v.camera, { x: 0, y: 0 }, fr.cz);
  for (const m of desc.slice(0, 3)) {
    const s = v.worldToScreenInto(m.x, m.y, v.camera, { x: 0, y: 0 }, m.z);
    assert.ok(Math.hypot(s.x - c.x, s.y - c.y) <= fr.radius * zoom + 1e-6, 'maszyna w bąblu na ekranie');
  }
  // bez widoku (dawne wywołanie) — promień w płaszczyźnie, wysokość nie wpływa
  const flat = computeFighterClouds(desc, { linkDist: 720, minRadius: 1, radiusPad: 0 }).clouds.find((q) => q.team === 'friendly');
  assert.ok(flat.radius < fr.radius);
  const { battles } = computeBattles(clouds, { engageDist: 1300, viewK: k });
  assert.equal(battles.length, 1);
  assert.ok(Number.isFinite(battles[0].centroid.z) && Number.isFinite(battles[0].friendlyCentroid.z));
});

test('E5: radar — rekord myśliwca niesie wysokość, ślad: żywa (ciągły) albo z malowania', () => {
  const fb = createRadarFeed(RADAR_TUNE);
  const ship = { pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, angle: 0 };
  const ally = { x: 2000, y: 0, z: 320, vx: 0, vy: 0, fighter: true, type: 'fighter', friendly: true };
  const foe = { x: 3000, y: 500, z: -250, vx: 0, vy: 0, fighter: true, type: 'fighter', friendly: false };
  const bb = { x: -4000, y: 0, z: 999, type: 'battleship', friendly: false, isCapitalShip: true };
  const feed = fb.collect({ ship, range: 20000, npcs: [ally, foe, bb], isHostile: (e) => !e.friendly, hullMetrics: () => ({ worldW: 300, worldH: 100 }) });
  const byKey = new Map(feed.targets.slice(0, feed.count).map((r) => [r.key, r]));
  assert.equal(byKey.get(ally).z, 320);
  assert.equal(byKey.get(foe).z, -250);
  assert.equal(byKey.get(bb).z, 0, 'okręt — płaszczyzna gry (pole z nie jest rozgrywką okrętu)');
  feed.theta = radarTheta(0, 'head');
  const tr = createRadarTracker(RADAR_TUNE);
  const dt = 1 / 30;
  for (let i = 0; i < Math.round(RADAR_TUNE.sweepPeriod * 2 / dt); i++) stepRadarTracker(tr, feed, dt, RADAR_TUNE);
  assert.equal(tr.tracks.get(ally).sz, 320, 'sojusznik ciągły — żywa wysokość');
  assert.equal(tr.tracks.get(foe).sz, -250, 'wróg — wysokość z malowania');
  ally.z = 100;
  foe.z = 50;
  stepRadarTracker(tr, feed, dt, RADAR_TUNE);
  assert.equal(tr.tracks.get(ally).sz, 100);
  assert.equal(tr.tracks.get(foe).sz, -250, 'między malowaniami wysokość wroga stoi');
  assert.ok(RADAR_TUNE.altMarkMin > 0 && RADAR_TUNE.altMarkMin === CIC_ALT_MIN);
});

test('E5: CIC — podpis wysokości kontaktu od progu', () => {
  assert.equal(cicAltLabel(340), '▲340');
  assert.equal(cicAltLabel(-280.4), '▼280');
  assert.equal(cicAltLabel(CIC_ALT_MIN - 1), '');
  assert.equal(cicAltLabel(0), '');
  assert.equal(cicAltLabel(undefined), '');
});

test('E5: wybór i HUD w grze idą przez wspólne pomocniki (index.html)', () => {
  // cel na ekranie (celownik priorytetu, strzałki) — maszyna z wysokością
  assert.match(html, /const screen = targetScreenInto\(target, camRef, _fcHudTgtScr\)/);
  assert.match(html, /const screen = targetScreenInto\(cursorTarget, camRef, _fcHudTgtScr\)/);
  // celownik wyprzedzenia celu-maszyny — wyprzedzenie 3D na wysokości spotkania
  assert.match(html, /leadAim3D\(p\.x - interpPos\.x, p\.y - interpPos\.y, p\.z,/);
  // kierowanie ogniem: wysokość i przesunięcie widoku w env wyboru
  assert.match(html, /tz: craftZ,\s*\n\s*viewK: _craftPickK,/);
  // skan X i kwadraty IFF z wysokością
  assert.match(html, /poseOf: \(e\) => \(e && e\.fighter === true \? craftHudPose\(e\) : null\)/);
  assert.match(html, /iffMarkers\.add\(cp\.x, cp\.y, 0, .*cp\.z\)/);
  // chmury eskadr: środek i bąbel na wysokości
  assert.match(html, /worldToScreen\(cloud\.cx, cloud\.cy, cam, cloud\.cz\)/);
});
