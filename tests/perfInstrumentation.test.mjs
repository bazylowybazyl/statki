import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// PerfHUD ma własny moduł: markup i agregacja liczników żyją w perfHud.js.
const perfHudJs = readFileSync(new URL('../src/ui/perfHud.js', import.meta.url), 'utf8');
const core3dJs = readFileSync(new URL('../src/3d/core3d.js', import.meta.url), 'utf8');
const hexShips3dJs = readFileSync(new URL('../src/3d/hexShips3D.js', import.meta.url), 'utf8');
// Światła dysz (PointLight na pulę najmocniejszych dysz) żyją w batchu dysz —
// dawny Engineeffects.js po porcie WebGPU (zadanie 13) ma już tylko tekstury.
const engineEffectsJs = readFileSync(new URL('../src/3d/engineExhaustBatch.js', import.meta.url), 'utf8');

const requiredPhysicsCounters = [
  'preAiTime',
  'projectileTime',
  'destructiblePrepTime',
  'hardpointTime',
  'worldZoneTime',
  'playerSystemsTime',
  'scanUiTime',
  'playerFlightTime',
  'wreckPrepTime',
  'ciwsTime',
  'bulletGridTime',
  'bulletMoveVfxTime',
  'bulletInterceptTime',
  'bulletNpcHitTime',
  'bulletAsteroidTime',
  'bulletRingTime',
  'bulletMiscHitTime',
  'npcFireTime',
  'npcFireScanTime',
  'npcFireSpawnTime',
  'aiSquadsTime',
  'aiSupportWingTime',
  'aiNpcStepTime',
  'aiNpcGridTime',
  'aiNpcEnemyBrainTime',
  'aiNpcFriendlyBrainTime',
  'aiNpcOtherTime',
  'aiPirateMissionTime',
  'aiSeparationTime',
  'aiWeaponScanTime',
  'aiTargetPickTime'
];

const requiredRenderCounters = [
  'renderPrepTime',
  'render3dUpdateTime',
  'render3dPlanetsUpdateTime',
  'render3dRingsUpdateTime',
  'render3dStationsUpdateTime',
  'render3dWorldUpdateTime',
  'render3dAsteroidsUpdateTime',
  'render3dDestructionUpdateTime',
  'render3dHexUpdateTime',
  'render3dShieldsUpdateTime',
  'render3dDrawTime',
  'render2dWorldTime',
  'render2dNpcTime',
  'render2dPlayerTime',
  'renderHudTime',
  'renderUiTime',
  'render3dCoreCallTime',
  'render3dCoreRenderTime',
  'render3dComposerTime',
  'render3dBlitTime'
];

const requiredDrawInfoElementIds = [
  'perfDrawCallsRefraction',
  'perfDrawCallsBg',
  'perfDrawCallsPlanets',
  'perfDrawCallsShafts',
  'perfDrawCallsOrtho',
  'perfDrawCallsFg',
  'perfDrawCallsBloom',
  'perfDrawCallsPost',
  'perfDrawCallsOther'
];

test('PerfHUD exposes and resets the measured AI decision cadence', () => {
  assert.ok(perfHudJs.includes('id="perfAiCadence"'), 'perfAiCadence row is missing');
  assert.ok(perfHudJs.includes('aiDecisionTicks: 0'), 'AI decision accumulator is missing');
  assert.ok(perfHudJs.includes('markAiDecisionTick()'), 'AI decision marker is missing');
  assert.ok(perfHudJs.includes('this.display.aiDecisionHz = this.accum.aiDecisionTicks / flushSeconds'), 'actual AI Hz calculation is missing');
  assert.ok(perfHudJs.includes('this.accum.aiDecisionTicks = 0'), 'AI decision accumulator reset is missing');
});

test('PerfHUD exposes physics subsection counters in the panel', () => {
  const requiredElementIds = [
    'perfPreAi',
    'perfProjectiles',
    'perfDestructiblePrep',
    'perfHardpoints',
    'perfWorldZone',
    'perfPlayerSystems',
    'perfScanUi',
    'perfPlayerFlight',
    'perfWreckPrep',
    'perfCiws',
    'perfBulletGrid',
    'perfBulletMoveVfx',
    'perfBulletIntercept',
    'perfBulletNpcHit',
    'perfBulletAsteroids',
    'perfBulletRing',
    'perfBulletMiscHits',
    'perfNpcFire',
    'perfNpcFireScan',
    'perfNpcFireSpawn',
    'perfAiSquads',
    'perfAiSupportWing',
    'perfAiNpcStep',
    'perfAiNpcGrid',
    'perfAiNpcEnemyBrain',
    'perfAiNpcFriendlyBrain',
    'perfAiNpcOther',
    'perfAiPirateMission',
    'perfAiSeparation',
    'perfAiWeaponScan',
    'perfAiTargetPick'
  ];

  for (const id of requiredElementIds) {
    assert.ok(perfHudJs.includes(`id="${id}"`), `${id} row is missing`);
  }
});

test('PerfHUD exposes render subsection counters in the panel', () => {
  const requiredElementIds = [
    'perfRenderPrep',
    'perfRender3dUpdate',
    'perfRender3dPlanetsUpdate',
    'perfRender3dRingsUpdate',
    'perfRender3dStationsUpdate',
    'perfRender3dWorldUpdate',
    'perfRender3dAsteroidsUpdate',
    'perfRender3dDestructionUpdate',
    'perfRender3dHexUpdate',
    'perfRender3dShieldsUpdate',
    'perfRender3dDraw',
    'perfRender2dWorld',
    'perfRender2dNpc',
    'perfRender2dPlayer',
    'perfRenderHud',
    'perfRenderUi',
    'perfRender3dCoreCall',
    'perfRender3dCoreRender',
    'perfRender3dComposer',
    'perfRender3dBlit'
  ];

  for (const id of requiredElementIds) {
    assert.ok(perfHudJs.includes(`id="${id}"`), `${id} row is missing`);
  }
});

test('PerfHUD exposes the untracked frame gap in the panel', () => {
  assert.ok(perfHudJs.includes('id="perfFrameUntracked"'), 'perfFrameUntracked row is missing');
  assert.ok(perfHudJs.includes('id="barFrameUntracked"'), 'barFrameUntracked is missing');
  assert.ok(perfHudJs.includes('frameUntrackedTime'), 'frameUntrackedTime display state is missing');
  // Untracked = klatka minus wszystkie mierzone buckety najwyższego poziomu
  // (fizyka, rysowanie, deformacje destruktora, lot rakiet — dawny kubełek overlaya).
  assert.ok(perfHudJs.includes('this.display.frameUntrackedTime = Math.max(0, this.display.frameMs'), 'frame gap calculation is missing');
  assert.ok(perfHudJs.includes('- this.display.physicsTime'), 'frame gap should subtract physics time');
  assert.ok(perfHudJs.includes('- this.display.drawTime'), 'frame gap should subtract draw time');
  assert.ok(perfHudJs.includes('- this.display.rocketsTime'), 'frame gap should subtract rocket flight time');
});

test('PerfHUD exposes enemy versus allied NPC counts', () => {
  assert.ok(perfHudJs.includes('id="perfNpcTeams"'), 'perfNpcTeams row is missing');
  assert.ok(perfHudJs.includes('enemyNpcCount'), 'enemy NPC count display state is missing');
  assert.ok(perfHudJs.includes('friendlyNpcCount'), 'friendly NPC count display state is missing');
  assert.ok(perfHudJs.includes('enemyFighterCount'), 'enemy fighter count display state is missing');
  assert.ok(perfHudJs.includes('friendlyFighterCount'), 'friendly fighter count display state is missing');
});

test('PerfHUD exposes engine PointLight diagnostics and toggle', () => {
  assert.ok(perfHudJs.includes('id="perfPointLights"'), 'perfPointLights row is missing');
  assert.ok(perfHudJs.includes('id="perfToggleEngineLights"'), 'engine light toggle is missing');
  assert.ok(perfHudJs.includes('enginePointLights'), 'engine point light toggle state is missing');
  assert.ok(perfHudJs.includes('enginePointLightCount'), 'engine point light count is missing');
  assert.ok(core3dJs.includes('enginePointLights'), 'Core3D engine light perf toggle is missing');
  assert.ok(engineEffectsJs.includes('userData.enginePointLight'), 'engine exhaust PointLight marker is missing');
  assert.ok(engineEffectsJs.includes('areEnginePointLightsEnabled'), 'engine exhaust PointLight toggle check is missing');
});

test('PerfHUD exposes draw-call pass breakdown rows', () => {
  for (const id of requiredDrawInfoElementIds) {
    assert.ok(perfHudJs.includes(`id="${id}"`), `${id} row is missing`);
  }
  assert.ok(perfHudJs.includes('formatDrawInfo'), 'draw-call formatter is missing');
  assert.ok(perfHudJs.includes('ri.passes'), 'PerfHUD does not read Core3D pass breakdowns');
});

test('PerfHUD exposes collapsible section controls', () => {
  const requiredToggles = [
    'data-perf-toggle="physics"',
    'data-perf-toggle="ai"',
    'data-perf-toggle="render"',
    'data-perf-toggle="render3dDraw"'
  ];

  for (const toggle of requiredToggles) {
    assert.ok(perfHudJs.includes(toggle), `${toggle} is missing`);
  }

  assert.ok(perfHudJs.includes('collapsedSections'), 'PerfHUD collapsed section state is missing');
  assert.ok(perfHudJs.includes('applySectionCollapse'), 'PerfHUD collapse applier is missing');
  assert.ok(perfHudJs.includes('data-perf-caret'), 'PerfHUD caret markers are missing');
});

test('PerfHUD tracks and resets physics subsection timings', () => {
  for (const key of requiredPhysicsCounters) {
    assert.ok(perfHudJs.includes(`${key}: 0`), `${key} is missing from PerfHUD state`);
    assert.match(perfHudJs, new RegExp(`this\\.display\\.${key}\\s*=\\s*this\\.accum\\.${key}`), `${key} is missing from flush`);
    assert.match(perfHudJs, new RegExp(`this\\.accum\\.${key}\\s*=\\s*0`), `${key} is missing from resetAccum`);
  }
});

test('PerfHUD tracks and resets render subsection timings', () => {
  for (const key of requiredRenderCounters) {
    assert.ok(perfHudJs.includes(`${key}: 0`), `${key} is missing from PerfHUD state`);
    assert.match(perfHudJs, new RegExp(`this\\.display\\.${key}\\s*=\\s*this\\.accum\\.${key}`), `${key} is missing from flush`);
    assert.match(perfHudJs, new RegExp(`this\\.accum\\.${key}\\s*=\\s*0`), `${key} is missing from resetAccum`);
  }
});

test('3D draw exposes core render and blit timings', () => {
  assert.ok(core3dJs.includes('lastFramePerf'), 'Core3D lastFramePerf is missing');
  assert.ok(core3dJs.includes('composerMs'), 'Core3D composer timing is missing');
  assert.ok(core3dJs.includes('renderTotalMs'), 'Core3D total render timing is missing');
  assert.ok(hexShips3dJs.includes('__hexShips3DLastDrawPerf'), 'hexShips3D draw perf bridge is missing');
  assert.ok(hexShips3dJs.includes('coreCallMs'), 'hexShips3D core call timing is missing');
  assert.ok(hexShips3dJs.includes('blitMs'), 'hexShips3D blit timing is missing');
});

test('Core3D exposes renderer.info deltas per render pass', () => {
  // Port WebGPU: bez EffectComposer passy nie są owijane (_wrapRenderInfoPass
  // zniknął) — runner passów mierzy sam (_runScenePass, _renderPost), a draw
  // calle to render.drawCalls (render.calls w WebGPU liczy wywołania render()).
  const requiredCore3dSnippets = [
    'lastFrameRenderInfo',
    '_runScenePass(pass, ',
    "this._addRenderInfoDelta(pass.bucket, performance.now() - t0, before);",
    "this._addRenderInfoDelta('post', performance.now() - t0, before);",
    '_addRenderInfoDelta',
    '_resetRenderInfoBuckets',
    'target.calls = Number(src?.drawCalls) || 0;',
    "bucketName === 'fg'",
    "bucketName === 'bloom'",
    "bucketName === 'refraction'"
  ];

  for (const snippet of requiredCore3dSnippets) {
    assert.ok(core3dJs.includes(snippet), `${snippet} is missing from Core3D draw-call instrumentation`);
  }
  // Snapshot refrakcji fali (shockwave3D) usunięty w zadaniu 19 — kubełek „refraction” zostaje
  // (PerfHUD i harness czytają listę kubełków), bez pomiaru.
  assert.ok(!core3dJs.includes("this._addRenderInfoDelta('refraction');"), 'snapshot refrakcji wrócił');
  assert.ok(!core3dJs.includes('_wrapRenderInfoPass'), 'passy nie są już owijane — mierzy runner');
  // Kubełki: nazwy czyta harness (zrzuty.mjs → perf.passes) i PerfHUD (ri.passes).
  for (const name of ['refraction', 'bg', 'planets', 'shafts', 'ortho', 'fg', 'bloom', 'post', 'other']) {
    assert.ok(core3dJs.includes(`'${name}'`), `kubełek ${name}`);
  }
});

test('Core3D: draw calle z render.drawCalls, suma per render, reset liczników raz na klatkę', async () => {
  globalThis.window = globalThis.window || {};
  const { Core3D } = await import('../src/3d/core3d.js');
  const info = { frame: 7, render: { drawCalls: 10, calls: 99, triangles: 30, points: 0, lines: 0 }, resets: 0, reset() { this.resets++; this.render.drawCalls = 0; this.render.triangles = 0; } };
  const core = Object.assign(Object.create(Core3D), {
    renderer: { info },
    lastFrameRenderInfo: null,
    _renderInfoStart: { calls: 0, triangles: 0, points: 0, lines: 0 },
    _renderInfoBefore: { calls: 0, triangles: 0, points: 0, lines: 0 },
    _renderInfoFrame: -1
  });
  core._beginRenderInfo();
  assert.equal(info.resets, 1);
  info.render.drawCalls += 4; info.render.triangles += 8;
  core._finalizeRenderInfoBuckets();
  assert.equal(core.lastFrameRenderInfo.total.calls, 4, 'draw calle, nie wywołania render()');
  // Drugi render w tej samej klatce (podzielony ekran): bez resetu, suma = przyrost.
  core._beginRenderInfo();
  assert.equal(info.resets, 1, 'reset raz na klatkę rAF');
  info.render.drawCalls += 3;
  core._finalizeRenderInfoBuckets();
  assert.equal(core.lastFrameRenderInfo.total.calls, 3);
  info.frame = 8;
  core._beginRenderInfo();
  assert.equal(info.resets, 2);
});
