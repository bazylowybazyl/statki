// Moduły, które zostały po wycięciu fabuły starej gry (krok 0 nowej gry 3D, 2026-12-13), a których testy były w usuniętym
// tests/storyCore.test.mjs (tag checkpoint-stara-gra-2026-12-13): maskowanie (src/game/cloak.js), tor kamery intro K-7
// (src/game/story/introCamera.js — lot intro w workerze renderu), plan bazy piratów i szyk fali (pirateBaseSite.js,
// shipyardLayout.js — dema bazy i superbroń), geometria doku K-7 (k7Dock.js). Przypadki przeniesione bez zmian.
// node --test tests/storyResztki.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { weaponRangeFor } from '../src/game/shipModifiers.js';
import { createCloak, engageCloak, breakCloak, stepCloak, isCloakHidden, toggleCloak, cloakBlockReason } from '../src/game/cloak.js';
import { buildDockIntroKeys, sampleKeys, keysDuration, topDownPose, blendPose } from '../src/game/story/introCamera.js';
import { planFleetWave, SHIPYARD_TUNE } from '../src/game/story/shipyardLayout.js';
import { planPirateBase } from '../src/game/story/pirateBaseSite.js';
import { k7BerthPose, k7HallCenter, k7IsOutsideHall, k7GameToHub, k7HubToGame, k7FrameFor } from '../src/game/story/k7Dock.js';
import { MASTER_WEAPONS } from '../src/data/weapons.js';

test('maskowanie: włączanie, ukrycie dopiero po rozbłysku, zerwanie i przeładowanie, energia', () => {
  const c = createCloak();
  assert.equal(isCloakHidden({ cloak: c }), false);
  assert.ok(engageCloak(c));
  stepCloak(c, 0.5);
  assert.equal(isCloakHidden({ cloak: c }), false, 'w trakcie włączania jeszcze widać');
  stepCloak(c, 2);
  assert.equal(isCloakHidden({ cloak: c }), true);
  assert.ok(breakCloak(c, 'ram'));
  assert.equal(c.state, 'cooldown');
  assert.equal(c.lastBreak.reason, 'ram');
  assert.ok(cloakBlockReason(c));
  assert.equal(engageCloak(c), false);
  stepCloak(c, c.tune.breakCooldownSec + 0.1);
  assert.equal(c.state, 'off');
  // energia: pełne maskowanie gaśnie samo
  c.energy = c.tune.minEnergy + 0.5;
  assert.ok(toggleCloak(c));
  let ev = null;
  for (let i = 0; i < 200 && !ev; i++) ev = stepCloak(c, 0.1);
  assert.equal(ev, 'energy');
  assert.equal(c.state, 'cooldown');
  // za mało energii — odmowa
  stepCloak(c, 100);
  c.energy = 1;
  assert.equal(engageCloak(c), false);
});

test('tor kamery intro: start w pozie menu, ciągły, koniec = kadr kamery gry z góry na Atlasie', () => {
  const start = { eye: { x: -100000, y: 50000, z: 30000 }, target: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 }, fov: 30 };
  const end = topDownPose(39000, -38000, 900 / 14500, 900, 30);
  const keys = buildDockIntroKeys({
    start,
    hall: { x: 40000, y: 40000, outX: 1, outY: 1 },
    end
  });
  const T = keysDuration(keys);
  assert.ok(T > 8 && T < 25, `długość ${T}`);
  const p0 = sampleKeys(keys, 0);
  assert.deepEqual(p0.eye, start.eye);
  let prev = sampleKeys(keys, 0);
  let maxJump = 0;
  for (let t = 0.05; t <= T; t += 0.05) {
    const p = sampleKeys(keys, t, { eye: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 }, fov: 0 });
    for (const k of ['x', 'y', 'z']) assert.ok(Number.isFinite(p.eye[k]) && Number.isFinite(p.target[k]));
    maxJump = Math.max(maxJump, Math.hypot(p.eye.x - prev.eye.x, p.eye.y - prev.eye.y, p.eye.z - prev.eye.z));
    prev = p;
  }
  assert.ok(maxJump < 12000, `skok ${maxJump}`);
  // koniec: dokładnie poza z góry (cięcie na kamerę 2D gry bez skoku kadru), pion nad Atlasem, fov 30
  const last = sampleKeys(keys, T + 5);
  assert.deepEqual(last.eye, end.eye);
  assert.deepEqual(last.target, end.target);
  assert.deepEqual(last.up, end.up);
  assert.equal(last.fov, 30);
  assert.ok(Math.abs(last.eye.x - last.target.x) < 1e-9 && Math.abs(last.eye.y - last.target.y) < 1e-9, 'pion');
  // tor nie przelatuje hali: oko przez cały lot po stronie startu albo nad halą, nigdy za nią (ku planecie)
  for (let t = 0; t <= T; t += 0.25) {
    const q = sampleKeys(keys, t);
    assert.ok(q.eye.z > 0, 'oko nad płaszczyzną gry');
  }
  // poza z góry = kadr klasycznej kamery gry
  const top = topDownPose(100, 200, 0.5, 1080, 30);
  const visH = 2 * top.eye.z * Math.tan(15 * Math.PI / 180);
  assert.ok(Math.abs(visH - 1080 / 0.5) < 1e-6);
  assert.equal(top.eye.y, -200);
  const mid = blendPose(p0, top, 0.5);
  assert.ok(Number.isFinite(mid.eye.x) && Math.abs(Math.hypot(mid.up.x, mid.up.y, mid.up.z) - 1) < 1e-9);
});

test('baza: punkt zbiórki na osi podejścia, poza czujnikami; front odwetu i szyk fali', () => {
  const center = { x: 2_000_000, y: 1_000_000 };
  const from = { x: 1_000_000, y: 1_000_000 };
  const s = planPirateBase(center, from);
  // oś od gracza do bazy (tu +x)
  assert.ok(Math.abs(s.axis) < 1e-9);
  // Punkt zbiórki poza zasięgiem wykrycia niezamaskowanego okrętu (9 km, StoryGame._detected) z zapasem,
  // ale nie dalej, niż Atlas przeleci w pół minuty (limit bojowy 500 j/s).
  const d = Math.hypot(s.rally.x - s.mouth.x, s.rally.y - s.mouth.y);
  assert.ok(d >= 12000 && d <= 16000, `zbiórka ${d} j. od wlotu`);
  // Front odwetu (2026-10-07: 11 km po skróceniu zasięgów broni): piraci formują szyk do ~5 km bliżej
  // niż środek frontu — poza zasięgiem swoich armat, a front w zasięgu rakiet manewrujących Atlasa
  // (salwy w nadlatujących zamiast pół minuty ciszy, pomiar scripts/webgpu/zasiegi-gra.mjs).
  const FORM_UP_AHEAD = 5000;
  assert.ok(SHIPYARD_TUNE.counterDistance - FORM_UP_AHEAD > MASTER_WEAPONS.armata_mk1.baseRange, 'szyk piratów poza zasięgiem ich armat');
  assert.ok(SHIPYARD_TUNE.counterDistance <= weaponRangeFor({ activeHullId: 'atlas' }, MASTER_WEAPONS.missile_rack, MASTER_WEAPONS.missile_rack.baseRange), 'front odwetu w zasięgu rakiet Atlasa');
  assert.ok(s.rally.x < s.mouth.x, 'zbiórka od strony gracza');
  const wave = planFleetWave({ x: 0, y: 0 }, 0, { battleship: 7, destroyer: 8, frigate: 15 });
  assert.equal(wave.length, 30);
  assert.equal(wave[wave.length - 1].key, 'battleship', 'flagowce przylatują ostatnie');
  const keys = new Set(wave.map((w) => `${Math.round(w.x)}|${Math.round(w.y)}`));
  assert.equal(keys.size, 30, 'każdy okręt ma własne miejsce');
});

test('K-7: stanowisko C-01 w hali, poza bramą = poza halą, kurs dziobem do tylnej ściany', () => {
  const earth = { id: 'earth', x: 1_056_000, y: 3_000_000, r: 600 };
  const pose = k7BerthPose(earth, 'C-01');
  assert.ok(pose && Number.isFinite(pose.x) && Number.isFinite(pose.angle));
  const frame = k7FrameFor(earth, 0);
  const hub = k7GameToHub(earth, frame, pose.x, pose.y);
  assert.ok(Math.abs(hub.x - (-810)) < 1e-6 && Math.abs(hub.z - 1900) < 1e-6);
  assert.equal(k7IsOutsideHall(earth, frame, pose.x, pose.y), false);
  const gate = k7HubToGame(earth, frame, -810, 7400 + 1180 + 1500);
  assert.equal(k7IsOutsideHall(earth, frame, gate.x, gate.y), true);
  // dziób (kurs gry) wskazuje ku tylnej ścianie: punkt przed dziobem ma mniejsze z huba
  const ahead = k7GameToHub(earth, frame, pose.x + Math.cos(pose.angle) * 500, pose.y + Math.sin(pose.angle) * 500);
  assert.ok(ahead.z < hub.z - 400);
  const hc = k7HallCenter(earth, 0);
  assert.ok(Math.hypot(hc.x - pose.x, hc.y - pose.y) < 6000);
});
