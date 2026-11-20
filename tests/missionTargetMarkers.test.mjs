import test from 'node:test';
import assert from 'node:assert/strict';
import { createMissionTargetMarkers, MISSION_TARGET_TUNE } from '../src/ui/missionTargetMarkers.js';
import { ViewState3D } from '../src/game/view3D.js';
import { layoutSelectionLabels } from '../src/ui/commandOverlay.js';

function canvasSpy() {
  const labels = [];
  const rects = [];
  return {
    labels, rects, save() {}, restore() {}, setLineDash() {}, translate() {}, rotate() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, rect() {}, fillRect() {}, strokeText() {},
    strokeRect: (x, y, w, h) => rects.push({ x, y, w, h }),
    measureText: (text) => ({ width: text.length * 7 }), fillText: (text) => labels.push(text),
    reset() { labels.length = 0; rects.length = 0; }
  };
}
const target = (entity, label = 'Wieżyczka 01') => ({ entity, label, radius: 50 });
const view = () => ({
  ship: { pos: { x: 0, y: 0 } }, W: 1000, H: 700, radarRange: 1000, time: 1,
  project(x, y, out) { out.x = 500 + x; out.y = 350 + y; out.depth = 1; return out; }
});
// bez prezentacji: każdy cel od razu z samą ramką
const plain = () => createMissionTargetMarkers({ ...MISSION_TARGET_TUNE, present: false });
const STEP = MISSION_TARGET_TUNE.stepSec + MISSION_TARGET_TUNE.gapSec + 0.01;

test('markery misji: tylko wskazane cele, aktualny zasięg radaru i żywa pozycja encji', () => {
  const painter = plain(), ctx = canvasSpy(), v = view();
  const turret = { pos: { x: 300, y: 300 }, x: 99999, y: 99999, hp: 100 };
  const distant = { x: 1001, y: 0, hp: 100 };
  const targets = new Map([['turret', target(turret)], ['far', target(distant, 'Daleki cel')]]);
  assert.equal(painter.draw(ctx, targets, v), 1);
  assert.equal(ctx.labels.length, 0, 'po prezentacji sama ramka — bez podpisu');
  // Cel jedzie z encją; snapshot x/y i poprzedni zasięg niczego nie odsłaniają.
  turret.pos.x = 1001; turret.pos.y = 0;
  assert.equal(painter.draw(ctx, targets, v), 0);
  v.radarRange = 2000;
  assert.equal(painter.draw(ctx, targets, v), 2, 'zmiana zasięgu radaru działa bez ponownej rejestracji');
  targets.delete('turret');
  assert.equal(painter.draw(ctx, targets, v), 1, 'zdjęty cel nie zostaje w cache rysunku');
  targets.clear();
  assert.equal(painter.draw(ctx, targets, v), 0);
});

test('markery misji: wrak, rozbita stacja, odlot i maskowanie chowają ramkę od razu', () => {
  const painter = plain(), ctx = canvasSpy(), v = view();
  const entity = { x: 100, y: 0, hp: 100 };
  const targets = new Map([['target', target(entity)]]);
  assert.equal(painter.draw(ctx, targets, v), 1);
  for (const flag of ['dead', 'destroyed', '_destroyed3D', 'removed', 'warpedOut']) {
    entity[flag] = true;
    assert.equal(painter.draw(ctx, targets, v), 0, flag);
    entity[flag] = false;
  }
  entity.hp = 0;
  assert.equal(painter.draw(ctx, targets, v), 0);
  entity.hp = 100;
  entity.cloak = { state: 'on' };
  assert.equal(painter.draw(ctx, targets, v), 0);
});

test('markery misji: cele wchodzą po kolei z podpisem, grupa jednym krokiem, potem sama ramka', () => {
  const painter = createMissionTargetMarkers(), ctx = canvasSpy(), v = view();
  v.radarRange = 5000;
  const targets = new Map();
  targets.set('tower', target({ x: -300, y: -200, hp: 100 }, 'Podstawa wieży'));
  for (let i = 0; i < 6; i++) targets.set(`crew-${i}`, { entity: { x: -250 + i * 100, y: 150, hp: 100 }, label: `D-0${i + 1}`, radius: 30, group: 'Z załogą' });
  targets.set('boss', target({ x: 300, y: -200, hp: 100 }, 'Supercapital Iron Skull'));

  // krok 1: sam pierwszy cel, z podpisem; reszta czeka w kolejce (bez ramek)
  assert.equal(painter.draw(ctx, targets, v), 1);
  assert.ok(ctx.labels.includes('PODSTAWA WIEŻY'), ctx.labels.join(' | '));
  assert.ok(!ctx.labels.includes('SUPERCAPITAL IRON SKULL'));
  // w trakcie kroku dalej ten sam
  ctx.reset(); v.time += 0.6;
  assert.equal(painter.draw(ctx, targets, v), 1);
  // krok 2: cała grupa naraz, jeden podpis „GRUPA / ×n · km”
  ctx.reset(); v.time += STEP;
  assert.equal(painter.draw(ctx, targets, v), 7, 'pierwszy cel (sama ramka) + 6 z grupy');
  assert.ok(ctx.labels.includes('Z ZAŁOGĄ'), ctx.labels.join(' | '));
  assert.ok(ctx.labels.some((t) => t.startsWith('×6 · ')), ctx.labels.join(' | '));
  assert.ok(!ctx.labels.includes('PODSTAWA WIEŻY'), 'cel po swoim kroku — bez podpisu');
  assert.ok(!ctx.labels.includes('D-03'), 'członek grupy bez własnego podpisu');
  // krok 3: ostatni
  ctx.reset(); v.time += STEP;
  assert.equal(painter.draw(ctx, targets, v), 8);
  assert.ok(ctx.labels.includes('SUPERCAPITAL IRON SKULL'));
  // po wszystkim: same ramki
  ctx.reset(); v.time += STEP;
  assert.equal(painter.draw(ctx, targets, v), 8);
  assert.equal(ctx.labels.length, 0, ctx.labels.join(' | '));
  assert.equal(painter.stats().queued, 0);
});

test('markery misji: podpis po prezentacji tylko pod kursorem i przy celu pilnym', () => {
  const painter = plain(), ctx = canvasSpy(), v = view();
  const a = { x: -200, y: 0, hp: 100 };
  const b = { x: 200, y: 0, hp: 100 };
  const targets = new Map([['a', target(a, 'Reaktor AG-1')], ['b', { ...target(b, 'D-04 · 0:21'), urgent: true }]]);
  painter.draw(ctx, targets, v);
  assert.ok(!ctx.labels.includes('REAKTOR AG-1'));
  assert.ok(ctx.labels.includes('D-04 · 0:21'), 'odliczanie startu — podpis pilny');
  ctx.reset();
  v.mouse = { x: 300, y: 350 };   // nad ramką celu a
  painter.draw(ctx, targets, v);
  assert.ok(ctx.labels.includes('REAKTOR AG-1'), 'kursor nad ramką — podpis');
});

test('markery misji: ramka nigdy na cały ekran — cel większy niż limit dostaje ramkę skupioną', () => {
  const painter = plain(), ctx = canvasSpy(), v = view();
  v.radarRange = 50000;
  // habitat z promieniem miasta 1640 j. przy zoomie 1 — dawniej ramka przycięta do krawędzi = cały ekran
  const habitat = { x: 0, y: 0, hp: 100 };
  const targets = new Map([['yard', { entity: habitat, label: 'Habitat', radius: 1640 }]]);
  painter.draw(ctx, targets, v);
  const cap = Math.max(MISSION_TARGET_TUNE.capMin, MISSION_TARGET_TUNE.capFrac * 700);
  assert.ok(ctx.rects.length > 0);
  for (const r of ctx.rects) assert.ok(r.w <= 2 * MISSION_TARGET_TUNE.compactHalf + 2, `ramka ${r.w} px`);
  // z daleka (mały obrys) — zwykła ramka wokół obrysu, w limicie
  ctx.reset();
  v.project = (x, y, out) => { out.x = 500 + x * 0.03; out.y = 350 + y * 0.03; out.depth = 1; return out; };
  painter.draw(ctx, targets, v);
  const big = Math.max(...ctx.rects.map((r) => r.w));
  assert.ok(big > 2 * MISSION_TARGET_TUNE.compactHalf + 10 && big <= 2 * cap + 2, `ramka ${big} px`);
  // histereza: tuż ponad limitem ramka wraca do zwykłej dopiero poniżej 85% limitu
  ctx.reset();
  const scaleAt = (half) => (half - MISSION_TARGET_TUNE.pad) / 1640;
  v.project = (x, y, out) => { const k = scaleAt(cap * 1.05); out.x = 500 + x * k; out.y = 350 + y * k; out.depth = 1; return out; };
  painter.draw(ctx, targets, v);   // ponad limitem — skupiona
  ctx.reset();
  v.project = (x, y, out) => { const k = scaleAt(cap * 0.95); out.x = 500 + x * k; out.y = 350 + y * k; out.depth = 1; return out; };
  painter.draw(ctx, targets, v);
  assert.ok(Math.max(...ctx.rects.map((r) => r.w)) <= 2 * MISSION_TARGET_TUNE.compactHalf + 2, 'w paśmie histerezy zostaje skupiona');
});

test('markery misji: ten sam cel z nowym podpisem nie wraca do kolejki, nowy etap (nowe ID) — tak', () => {
  const painter = createMissionTargetMarkers(), ctx = canvasSpy(), v = view();
  const ent = { x: 100, y: 0, hp: 100 };
  const targets = new Map([['ram-0', { entity: ent, label: 'D-01', radius: 40, group: 'Rząd' }]]);
  painter.draw(ctx, targets, v);
  v.time += STEP; painter.draw(ctx, targets, v);
  ctx.reset(); v.time += 0.2;
  targets.set('ram-0', { entity: ent, label: 'D-01 · 0:30', radius: 40, group: 'Rząd' });   // skrypt podmienia rekord
  painter.draw(ctx, targets, v);
  assert.equal(ctx.labels.length, 0, 'podmiana podpisu nie odpala prezentacji');
  // nowy etap: ten sam okręt pod nowym ID
  targets.delete('ram-0');
  targets.set('crew-0', { entity: ent, label: 'D-01', radius: 40, group: 'Z załogą' });
  ctx.reset(); v.time += 0.1;
  painter.draw(ctx, targets, v);
  assert.ok(ctx.labels.includes('D-01'), 'nowe ID — nowa prezentacja');
});

test('markery misji: cele grupy poza kadrem przy jednej krawędzi — jeden grot', () => {
  const painter = createMissionTargetMarkers(), ctx = canvasSpy(), v = view();
  v.radarRange = 5000;
  const targets = new Map();
  for (let i = 0; i < 6; i++) targets.set(`e-${i}`, { entity: { x: 1500, y: -40 + i * 15, hp: 100 }, label: `Eskorta 0${i + 1}`, radius: 40, group: 'Eskorta' });
  assert.equal(painter.draw(ctx, targets, v), 6);
  assert.deepEqual(ctx.labels.filter((t) => t.endsWith(' km')), ['×6 · 1,5 km']);
});

test('układ podpisów celów: kreska wyprowadzenia nie rośnie ponad limit', () => {
  const frame = (x0, y0, x1, y1) => ({ x0, y0, x1, y1, len: 150, prev: { sx: 1, sy: -1, gap: 180 } });
  // Ciasny tłum ramek (12 celów prawie w jednym miejscu): bez limitu układ szukał miejsca kreskami 80–180 px.
  const entries = [];
  for (let k = 0; k < 12; k++) {
    const x = 500 + (k % 3) * 2, y = 400 + Math.floor(k / 3) * 2;
    entries.push(frame(x, y, x + 40, y + 40));
  }
  layoutSelectionLabels(entries, 1600, 900, [], { maxGap: 52 });
  for (const e of entries) assert.ok(e.place.gap <= 52, `kreska ${e.place.gap} px`);
  layoutSelectionLabels(entries, 1600, 900, [], { maxGap: 52, drop: true });
  assert.ok(entries.some((e) => e.place === null), 'drop: podpis bez miejsca znika, zostaje ramka');
});

test('markery misji: cele na granicy radaru poza kadrem i za kamerą 3D zachowują wskaźnik', () => {
  const painter = createMissionTargetMarkers(), ctx = canvasSpy(), v = view();
  const targets = new Map([['edge', target({ x: 1000, y: 0, hp: 100 })]]);
  assert.equal(painter.draw(ctx, targets, v), 1, 'dokładnie na granicy radaru');
  assert.ok(ctx.labels.includes('WIEŻYCZKA 01'), 'prezentacja celu poza kadrem — podpis przy grocie');
  const camera = new ViewState3D();
  camera.setLookAt({ x: 0, y: 0, z: 500 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 45, v.W, v.H, 10, 10000);
  v.project = (x, y, out) => camera.project(x, y, 0, out);
  targets.set('edge', target({ x: 100, y: 50, hp: 100 }));
  assert.equal(painter.draw(ctx, targets, v), 1, 'rzut perspektywy, bez camera.zoom');
  camera.setLookAt({ x: 0, y: 0, z: 500 }, { x: 0, y: 0, z: 1000 }, { x: 0, y: 1, z: 0 }, 45, v.W, v.H, 10, 10000);
  assert.equal(painter.draw(ctx, targets, v), 1, 'cel za kamerą ma wskaźnik krawędzi');
});

test('markery misji: poza renderu z gry (interpolowana) zamiast pozycji z kroku fizyki', () => {
  const painter = plain(), ctx = canvasSpy(), v = view();
  const ent = { x: 0, y: 0, hp: 100 };
  v.poseOf = (e, out) => { out.x = 200; out.y = 0; return out; };
  painter.draw(ctx, new Map([['t', target(ent)]]), v);
  const r = ctx.rects[ctx.rects.length - 1];
  assert.ok(Math.abs(r.x + r.w / 2 - 700) < 2, `środek ramki ${r.x + r.w / 2}`);
});
