// Opcje grafiki (src/game/graphicsQuality.js): presety, normalizacja, zapis z dawnymi kluczami, dopasowanie presetu;
// „Wysoka” = wartości gry sprzed opcji (strażnik — zmiana stałej w module efektu bez tabeli presetów);
// skala renderu w Core3D (kadr kamery z kanwy CSS, px bufora na j. świata = zoom · pxScale).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const G = await import('../src/game/graphicsQuality.js');
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

test('presety: pełne, z dozwolonymi wartościami, każdy rozpoznany po zastosowaniu', () => {
  for (const id of G.GFX_PRESET_IDS) {
    const p = G.GFX_PRESETS[id];
    for (const k of G.GFX_PRESET_KEYS) {
      assert.ok(k in p, `${id}: brak ${k}`);
      assert.ok(G.GFX_SETTINGS[k].values.includes(p[k]), `${id}.${k} = ${p[k]} spoza listy`);
    }
    assert.ok(!('spaceDust' in p), 'pył kosmiczny to preferencja, nie preset');
    assert.equal(G.matchGfxPreset(G.gfxWithPreset(G.defaultGfx(), id)), id);
    assert.ok(G.GFX_EXPLOSIONS[p.explosions] && G.GFX_EFFECTS[p.effects]);
  }
  // Presety rozróżnialne (żadne dwa nie są tym samym zestawem).
  const sig = G.GFX_PRESET_IDS.map((id) => JSON.stringify(G.GFX_PRESET_KEYS.map((k) => G.GFX_PRESETS[id][k])));
  assert.equal(new Set(sig).size, sig.length);
});

test('domyślne = Wysoka; zmiana pojedynczej opcji → „Własna”; pył kosmiczny presetu nie psuje', () => {
  const d = G.defaultGfx();
  assert.equal(G.matchGfxPreset(d), 'high');
  assert.equal(G.matchGfxPreset({ ...d, bloom: 'half' }), 'custom');
  assert.equal(G.matchGfxPreset({ ...d, spaceDust: 'off' }), 'high');
  const low = G.gfxWithPreset({ ...d, spaceDust: 'off' }, 'low');
  assert.equal(low.spaceDust, 'off', 'preset nie rusza preferencji spoza presetów');
  assert.equal(low.msaa, 0);
  assert.ok(low.renderScale < 1);
  assert.equal(G.gfxWithPreset(d, 'ultra').renderScale, 1.25);
});

test('normalizacja: skala do najbliższej z listy, aliasy, śmieci → domyślne', () => {
  assert.equal(G.normalizeGfxValue('renderScale', 0.7), 0.67);
  assert.equal(G.normalizeGfxValue('renderScale', '0.85'), 0.85);
  assert.equal(G.normalizeGfxValue('renderScale', 9), 1.5);
  assert.equal(G.normalizeGfxValue('renderScale', 'x'), 1);
  assert.equal(G.normalizeGfxValue('msaa', 2), 0);   // WebGPU: 1 albo 4 próbki — 2 najbliżej 0
  assert.equal(G.normalizeGfxValue('msaa', 8), 4);
  assert.equal(G.normalizeGfxValue('shadowShafts', 'med'), 'medium');
  assert.equal(G.normalizeGfxValue('planetQuality', 'ULTRA'), 'ultra');
  assert.equal(G.normalizeGfxValue('bloom', 'nope'), 'full');
  const n = G.normalizeGfx({ bloom: 'half', obce: 1 });
  assert.deepEqual(Object.keys(n).sort(), [...G.GFX_KEYS].sort());
  assert.equal(n.bloom, 'half');
});

test('zapis: sc_gfx wygrywa, bez niego dawne klucze opcji; zapis pisze też dawne klucze', () => {
  const legacy = memStorage({ sc_planet_quality: 'medium', sc_shadow_shafts: 'low', sc_hull_light: 'classic', sc_space_dust: 'off' });
  const a = G.loadGfxSettings(legacy);
  assert.equal(a.planetQuality, 'medium');
  assert.equal(a.shadowShafts, 'low');
  assert.equal(a.hullLight, 'classic');
  assert.equal(a.spaceDust, 'off');
  assert.equal(a.renderScale, 1, 'nowe opcje — domyślne');
  assert.equal(G.matchGfxPreset(a), 'custom');

  const st = memStorage({ sc_planet_quality: 'medium' });
  const saved = G.saveGfxSettings(st, G.gfxWithPreset(G.defaultGfx(), 'ultra'));
  assert.equal(st.map.get('sc_planet_quality'), 'ultra');
  assert.equal(st.map.get('sc_shadow_shafts'), 'high');
  assert.equal(st.map.get('sc_hull_lacquer'), 'on');
  const back = G.loadGfxSettings(st);
  assert.deepEqual(back, saved);
  assert.equal(G.matchGfxPreset(back), 'ultra');

  // Zepsuty JSON — dawne klucze i domyślne, bez wyjątku.
  const bad = memStorage({ sc_gfx: '{zepsute', sc_planet_quality: 'low' });
  assert.equal(G.loadGfxSettings(bad).planetQuality, 'low');
  assert.deepEqual(G.loadGfxSettings(null), G.defaultGfx());

  // Zapis presetu Wysoka sprzed 2026-12-09 (geometria okrętów Średnia) wczytuje się jako dzisiejsza Wysoka (decyzja
  // użytkownika: „Tak, zmień preset”); Średnia geometria przy innym zestawie zostaje.
  const oldHigh = { ...G.gfxWithPreset(G.defaultGfx(), 'high'), shipGeometry: 'medium', spaceDust: 'off' };
  const up = G.loadGfxSettings(memStorage({ sc_gfx: JSON.stringify(oldHigh) }));
  assert.equal(up.shipGeometry, 'high');
  assert.equal(up.spaceDust, 'off', 'preferencje spoza presetów bez zmian');
  assert.equal(G.matchGfxPreset(up), 'high');
  const own = G.loadGfxSettings(memStorage({ sc_gfx: JSON.stringify({ ...oldHigh, bloom: 'half' }) }));
  assert.equal(own.shipGeometry, 'medium', 'Własna ze Średnią geometrią zostaje');
  assert.equal(G.loadGfxSettings(memStorage({ sc_gfx: JSON.stringify(G.gfxWithPreset(G.defaultGfx(), 'medium')) })).shipGeometry, 'medium');
});

test('?grafika= — polskie i angielskie nazwy presetów', () => {
  assert.equal(G.gfxPresetFromQuery('?grafika=niska'), 'low');
  assert.equal(G.gfxPresetFromQuery('?dev=1&grafika=srednia'), 'medium');
  assert.equal(G.gfxPresetFromQuery('?grafika=Wysoka'), 'high');
  assert.equal(G.gfxPresetFromQuery('?grafika=ultra'), 'ultra');
  assert.equal(G.gfxPresetFromQuery('?grafika=mega'), null);
  assert.equal(G.gfxPresetFromQuery(''), null);
});

test('„Wysoka” = wartości gry sprzed opcji (gaz wybuchów, budżety efektów)', async () => {
  await import('three/webgpu');
  const { EXPLOSION_TUNE } = await import('../src/3d/explosions/explosionFx.js');
  for (const [k, v] of Object.entries(G.GFX_EXPLOSIONS.high)) assert.equal(EXPLOSION_TUNE[k], v, `EXPLOSION_TUNE.${k}`);
  for (const level of G.GFX_LEVELS) {
    for (const k of Object.keys(G.GFX_EXPLOSIONS.high)) assert.ok(k in G.GFX_EXPLOSIONS[level], `${level}: ${k}`);
    for (const k of Object.keys(G.GFX_EFFECTS.high)) assert.ok(k in G.GFX_EFFECTS[level], `${level}: ${k}`);
  }
  const fx = G.GFX_EFFECTS.high;
  const num = (text, re) => Number((text.match(re) || [])[1]);
  const weap = src('src/3d/weapons/weaponFx.js');
  assert.equal(num(weap, /export const MUZZLE_PER_FRAME = (\d+)/), fx.weaponMuzzles);
  assert.equal(num(weap, /export const IMPACT_PER_FRAME = (\d+)/), fx.weaponImpacts);
  const side = src('src/3d/sideJets3D.js');
  assert.equal(num(side, /\bmaxLights:\s*([\d.]+)/), fx.sideJetLights);
  assert.equal(num(side, /\bminGasPx:\s*([\d.]+)/), fx.sideJetGasPx);
  const belt = src('src/3d/asteroids/asteroidBelt.js');
  assert.equal(num(belt, /\bmaxLitShips:\s*(\d+)/), fx.beltLitShips);
  assert.equal(num(belt, /\bmaxShadowShips:\s*(\d+)/), fx.beltShadowShips);
  assert.equal(num(src('src/3d/warp/medium.js'), /MEDIUM_COUNT_DEFAULT = (\d+)/), fx.warpParticles);
  // Budżety czytane z pól ustawianych przez opcje, nie ze stałych.
  assert.match(weap, /this\._muzzleBudget = this\.muzzlePerFrame;/);
  assert.match(weap, /this\._impactBudget = this\.impactPerFrame;/);
});

test('Core3D: skala renderu — kadr kamery z kanwy CSS, px bufora na j. świata = zoom · pxScale', () => {
  const core = src('src/3d/core3d.js');
  assert.match(core, /this\.syncCamera\(this\.activeCam1, this\._viewCssW\(\), this\._viewCssH\(\)\);/);
  assert.ok(!/this\.syncCamera\(this\.activeCam1, (this\.composerTarget|target)\.width/.test(core),
    'kadr kamery z rozmiaru bufora rozjechałby obraz 3D z nakładkami 2D przy skali ≠ 1');
  assert.match(core, /const zoom1 = this\.viewZoom\(cam1\);/);
  assert.match(core, /v\.zoom = this\.viewZoom\(cam\);/);
  assert.match(core, /samples: this\.msaaBoot > 0 \? 4 : 0/);
  assert.match(src('src/3d/warp/warpNurt.js'), /const zoom = Core3D\.viewZoom\(cam\);/);
  // MSAA i skala renderu ustawiane przed Core3D.init (pierwszy moduł strony).
  const html = src('index.html');
  const cfg = html.indexOf('Core3D.configureQuality(');
  const init = html.indexOf('initHexShips3D({ canvas');
  assert.ok(cfg > 0 && init > 0 && cfg < init, 'configureQuality przed initHexShips3D (Core3D.init)');
  for (const attr of ['data-gfx-preset="low"', 'data-gfx-preset="ultra"', 'data-gfx-scale="0.67"', 'data-gfx-msaa="0"',
    'data-gfx-bloom="half"', 'data-gfx-explosions="ultra"', 'data-gfx-effects="low"', 'data-gfx-heat="off"', 'data-gfx-hall-dust="off"']) {
    assert.ok(html.includes(attr), `brak chipa ${attr}`);
  }
});

test('Core3D: _pixelRatioFor — skala z opcji, bez niej dawne min(1,5; DPR), limit tekstury', async () => {
  await import('three/webgpu');
  const { Core3D } = await import('../src/3d/core3d.js');
  const keep = { renderScale: Core3D.renderScale, renderer: Core3D.renderer };
  try {
    Core3D.renderScale = 0.67;
    assert.equal(Core3D._pixelRatioFor(1920, 1080), 0.67);
    Core3D.renderScale = 1.5;
    assert.equal(Core3D._pixelRatioFor(1920, 1080), 1.5);
    assert.ok(Core3D._pixelRatioFor(7680, 4320) * 7680 <= 8192 + 1e-6, 'bufor ≤ 8192 px w osi');
    Core3D.renderScale = null;
    const pr = Core3D._pixelRatioFor(1600, 900);
    assert.ok(pr >= 1 && pr <= 1.5);
    assert.equal(Core3D.viewZoom({ zoom: 0.5 }), 0.5 * (Core3D.pxScale || 1));
  } finally {
    Core3D.renderScale = keep.renderScale;
  }
});

test('zniekształcenia: siła w px ekranu × pxScale, położenie w px bufora z zoomu · pxScale', async () => {
  await import('three/webgpu');
  const { DistortionField, DISTORT_HEADER } = await import('../src/3d/fx/distortion.js');
  const F = new DistortionField();
  F.begin();
  F.shock(100, 0, 50, 10, 20);
  F.commit(0, 0, 0.5 * 0.67, 1286, 723, 0, 0.67);
  const A = F.array;
  assert.ok(Math.abs(A[DISTORT_HEADER].x - 100 * 0.5 * 0.67) < 1e-9, 'x w px bufora');
  assert.ok(Math.abs(A[DISTORT_HEADER + 1].x - 20 * 0.67) < 1e-9, 'siła w px bufora');
});

test('VSync: preferencja poza presetami (domyślnie wł., od ponownego uruchomienia); co czeka na restart', () => {
  const d = G.defaultGfx();
  assert.equal(d.vsync, 'on');
  assert.equal(G.GFX_SETTINGS.vsync.preset, false);
  assert.equal(G.GFX_SETTINGS.vsync.restart, true);
  assert.ok(!G.GFX_PRESET_KEYS.includes('vsync'));
  for (const id of G.GFX_PRESET_IDS) assert.equal(G.gfxWithPreset({ ...d, vsync: 'off' }, id).vsync, 'off', `preset ${id} nie rusza VSync`);
  assert.equal(G.matchGfxPreset({ ...d, vsync: 'off' }), 'high');
  assert.equal(G.normalizeGfxValue('vsync', 'OFF'), 'off');
  assert.equal(G.normalizeGfxValue('vsync', 0), 'on');
  // co zmieni się po ponownym uruchomieniu (MSAA — próbki celu sceny tej strony, VSync — flagi tego procesu)
  assert.deepEqual(G.gfxRestartPending(d, { msaa: 4, vsync: true }), []);
  assert.deepEqual(G.gfxRestartPending({ ...d, vsync: 'off' }, { msaa: 4, vsync: true }), ['vsync']);
  assert.deepEqual(G.gfxRestartPending(d, { msaa: 4, vsync: false }), ['vsync']);
  assert.deepEqual(G.gfxRestartPending({ ...d, msaa: 0, vsync: 'off' }, { msaa: 4, vsync: true }), ['msaa', 'vsync']);
  assert.deepEqual(G.gfxRestartPending({ ...d, vsync: 'off' }, { msaa: 4, vsync: null }), [], 'przeglądarka — VSync nieznany');
  assert.deepEqual(G.gfxRestartPending({ ...d, msaa: 0 }, { msaa: 4 }), ['msaa']);
  assert.deepEqual(G.gfxRestartPending(d, null), []);
});

test('VSync w index.html: chipy, wybór z mostu Electrona przed startem, restart aplikacji, bez stałego wieku obrazu', () => {
  const html = src('index.html');
  for (const attr of ['data-gfx-vsync="on"', 'data-gfx-vsync="off"', 'data-gfx-vsync-pending', 'data-gfx-vsync-browser', 'data-gfx-restart-text']) {
    assert.ok(html.includes(attr), `brak ${attr}`);
  }
  assert.match(html, /dynamicRes: 'gfxDynRes', vsync: 'gfxVsync'/);
  const boot = html.indexOf("vsync: window.hullfallApp.vsyncSaved === false ? 'off' : 'on'");
  const frozen = html.indexOf('window.__gfxBoot = Object.freeze(');
  assert.ok(boot > 0 && frozen > 0 && boot < frozen, 'wybór VSync z pliku ustawień startu przed __gfxBoot');
  assert.match(html, /if \(save\) saveVsyncChoice\(gfxSettings\);/);
  assert.match(html, /Promise\.resolve\(hullfallApp\.relaunch\(\)\)/);
  assert.match(html, /pacing: !\(window\.hullfallApp && window\.hullfallApp\.vsync === false\)/);
  assert.match(src('src/render/renderWorkerHost.js'), /pacing: pacingDefault = true, menu3d: menu3dOpt = true \}\)/);
});

test('render w workerze: rekord obrazu z presetu (gfxRenderRecord) dochodzi do workera i jest tam stosowany (2026-10-28)', () => {
  // Dawniej do workera szły tylko skala i MSAA przy starcie — w trybie domyślnym worker liczył zawsze gaz wybuchów
  // i efekty „Wysokie” (atlas fine także przy Średniej), bloom pełny i smugi cieni domyślne Core3D.
  for (const id of G.GFX_PRESET_IDS) {
    const s = G.gfxWithPreset(null, id);
    const r = G.gfxRenderRecord(s);
    assert.deepEqual(structuredClone(r), r, `${id}: zwykły obiekt (postMessage)`);
    assert.equal(r.renderScale, s.renderScale);
    assert.deepEqual(r.explosions, { ...G.GFX_EXPLOSIONS[s.explosions] });
    for (const k of ['sideJetLights', 'sideJetGasPx', 'weaponMuzzles', 'weaponImpacts', 'beltLitShips', 'beltShadowShips', 'warpParticles']) {
      assert.equal(r.effects[k], G.GFX_EFFECTS[s.effects][k], `${id}: ${k}`);
    }
    assert.equal(r.shadowShafts, s.shadowShafts);
    assert.equal(r.bloom, s.bloom !== 'off');
    assert.equal(r.bloomScale, G.gfxBloomScale(s.bloom));
    assert.equal(r.shipGeometry, s.shipGeometry, `${id}: geometria okrętów`);
  }
  assert.equal(G.gfxRenderRecord(G.gfxWithPreset(null, 'high'), 0.75).renderScale, 0.75, 'skala z rozdzielczości dynamicznej');
  assert.equal(G.gfxRenderRecord(G.gfxWithPreset(null, 'medium')).explosions.fineGas, false, 'Średnia: bez atlasu fine');
  // strona: opcje i rozdzielczość dynamiczna wysyłają rekord do workera; worker stosuje go na swoim Core3D i modułach
  const html = src('index.html').replace(/\r\n/g, '\n');
  const apply = html.slice(html.indexOf('function applyGraphicsSettings()'), html.indexOf('function updateGraphicsUI()'));
  assert.match(apply, /rwHost\.setGfx\(gfxRenderRecord\(s, scale\)\)/);
  const dyn = html.slice(html.indexOf('function stepDynamicResolution('), html.indexOf('function updateDynResUI()'));
  assert.match(dyn, /rwHost\.readStats\(\)/, 'próbki GPU z kanału zwrotnego workera');
  assert.match(dyn, /rwHost\.setGfx\(gfxRenderRecord\(gfxSettings, scale\)\)/);
  const wk = src('src/render/render.worker.js').replace(/\r\n/g, '\n');
  assert.match(wk, /m\.type === 'gfx'\) st\.gfxChain/);
  const fn = wk.slice(wk.indexOf('async function applyGfx('), wk.indexOf('function applyBeltGfx('));
  for (const re of [/setRenderScale/, /bloomQualityScale/, /setPerfToggles/, /setShadowShaftsQuality/, /EXPLOSION_TUNE/, /muzzlePerFrame/,
    /impactPerFrame/, /setMediumCount/, /SIDE_JET_TUNE\.maxLights/, /HullLacquer\.setEnabled/, /HullLighting\.setModel/, /HALL_DUST_TUNE\.enabled/,
    /setShipGeometryQuality\(g\.shipGeometry\)/]) assert.match(fn, re);
  assert.match(apply, /setShipGeometryQuality\(s\.shipGeometry\)/, 'strona (tryb off): geometria okrętów');
  for (const v of ['low', 'medium', 'high']) assert.ok(html.includes(`data-gfx-ship-geo="${v}"`), `chip geometrii ${v}`);
  assert.equal(G.gfxRenderRecord(G.gfxWithPreset(null, 'low')).hallDust, false, 'Niska: pył hal wył. (symulacja w workerze)');
  assert.match(wk, /retMod\.retWriteGpuClock\(st\.ret, Core3D\)/, 'worker pisze liczniki próbek GPU (rozdzielczość dynamiczna strony; test ścieżki: dynResWorker.test.mjs)');
});

test('limit klatek: preferencja poza presetami (domyślnie bez limitu), zapis, ?limitKlatek= bez zapisu (2026-10-29)', () => {
  const d = G.defaultGfx();
  assert.equal(d.frameLimit, 'off');
  assert.equal(G.GFX_SETTINGS.frameLimit.preset, false);
  assert.ok(!G.GFX_SETTINGS.frameLimit.restart, 'na żywo');
  assert.ok(!G.GFX_PRESET_KEYS.includes('frameLimit'));
  for (const id of G.GFX_PRESET_IDS) assert.equal(G.gfxWithPreset({ ...d, frameLimit: '120' }, id).frameLimit, '120', `preset ${id} nie rusza limitu`);
  assert.equal(G.matchGfxPreset({ ...d, frameLimit: '60' }), 'high');
  assert.deepEqual(G.GFX_SETTINGS.frameLimit.values, ['off', '240', '144', '120', '60']);
  assert.equal(G.normalizeGfxValue('frameLimit', 120), '120');
  assert.equal(G.normalizeGfxValue('frameLimit', '144'), '144');
  assert.equal(G.normalizeGfxValue('frameLimit', 100), 'off', 'spoza listy — bez limitu');
  assert.equal(G.gfxFrameLimitFps('off'), 0);
  assert.equal(G.gfxFrameLimitFps('120'), 120);
  assert.equal(G.gfxFrameLimitFps(60), 60);
  assert.equal(G.gfxFrameLimitFps('x'), 0);
  // zapis: sc_gfx niesie limit, wczytanie go oddaje
  const st = memStorage();
  G.saveGfxSettings(st, { ...d, frameLimit: '120' });
  assert.equal(JSON.parse(st.map.get('sc_gfx')).frameLimit, '120');
  assert.equal(G.loadGfxSettings(st).frameLimit, '120');
  assert.equal(G.loadGfxSettings(memStorage({ sc_gfx: JSON.stringify({ bloom: 'half' }) })).frameLimit, 'off', 'zapis sprzed opcji — bez limitu');
  // adres (narzędzia): sesja bez zapisu
  assert.equal(G.gfxFrameLimitFromQuery('?limitKlatek=120'), '120');
  assert.equal(G.gfxFrameLimitFromQuery('?dev=1&limitKlatek=60'), '60');
  assert.equal(G.gfxFrameLimitFromQuery('?limitKlatek=0'), 'off');
  assert.equal(G.gfxFrameLimitFromQuery('?limitKlatek=off'), 'off');
  assert.equal(G.gfxFrameLimitFromQuery('?dev=1'), null);
  assert.equal(G.gfxFrameLimitFromQuery(''), null);
});

test('limit klatek w index.html: chipy, pętla gry (złożenie przed limitem, wejście po nim), tło menu, worker, PerfHUD', () => {
  const html = src('index.html').replace(/\r\n/g, '\n');
  for (const v of ['off', '240', '144', '120', '60']) assert.ok(html.includes(`data-gfx-frame-limit="${v}"`), `chip ${v}`);
  assert.ok(html.includes('data-gfx-frame-limit-now'));
  assert.match(html, /frameLimit: 'gfxFrameLimit'/);
  // ?limitKlatek= przed __gfxBoot (sesja bez zapisu, jak ?grafika=)
  const q = html.indexOf('const urlFrameLimit = gfxFrameLimitFromQuery(location.search);');
  assert.ok(q > 0 && q < html.indexOf('window.__gfxBoot = Object.freeze('));
  // pętla gry: złożenie bitmapy workera w KAŻDYM wywołaniu rAF, potem limit, potem czas klatki i wejście
  const loop = html.slice(html.indexOf('function loop(now) {'), html.indexOf('if (PAUSED || StoryGame.worldFrozen) {', html.indexOf('function loop(now) {')));
  const at = (s) => { const i = loop.indexOf(s); assert.ok(i >= 0, `brak w loop(): ${s}`); return i; };
  assert.ok(at('if (rwHost) rwHost.present();') < at('if (!frameLimitTick(now)) return;'));
  assert.ok(at('if (!frameLimitTick(now)) return;') < at('lastTime = now;'), 'lastTime tylko w klatce narysowanej (frame obejmuje pominięte)');
  assert.ok(at('if (!frameLimitTick(now)) return;') < at('pumpInput(now);'));
  // limiter: harness z zegarem wirtualnym bez limitu (FrameLimiter.bypass — pętla gry i tło menu strony); bez VSync —
  // pętla na budziku bez rAF (rAF bez taktu po klatce bez zmiany obrazu przychodzi po ~30 ms), z VSync — następne
  // wywołanie rAF; koniec klatki — nextLoopFrame
  assert.match(html, /const harnessClockVirtual = \(\) => \{ const h = window\.__harness; return !!h && h\.clock\?\.mode !== 'real'; \};/);
  assert.match(html, /frameLimiter\.bypass = harnessClockVirtual;/);
  assert.match(html, /const limitWake = frameLimiter\.wake = createFrameWake\(\{\n\s+onWake: \(\) => loop\(performance\.now\(\)\), strategy: frameWakeStrategyFromQuery\(location\.search\) \|\| '\w+'/);
  const tick = html.slice(html.indexOf('function frameLimitTick(now) {'), html.indexOf('function applyFrameLimit() {'));
  assert.match(tick, /function frameLimitTick\(now\) \{\n\s+if \(frameLimiter\.tick\(now\)\) return true;/);
  assert.match(tick, /if \(limitTimeMode\(\)\) limitWake\.schedule\(frameLimiter\.waitMs\(now\)\);\n\s+else requestAnimationFrame\(loop\);/);
  assert.match(tick, /function nextLoopFrame\(\) \{\n\s+if \(limitTimeMode\(\)\) limitWake\.schedule\(frameLimiter\.waitMs\(performance\.now\(\)\)\);\n\s+else requestAnimationFrame\(loop\);/);
  assert.match(html, /const limitTimeMode = \(\) => frameLimiter\.mode === 'time' && !document\.hidden && !harnessClockVirtual\(\);/);
  // zmiana rozmiaru okna (tryb off): kanwy wyczyszczone — najbliższa klatka gry i tła menu bez limitu; bez VSync
  // zamówienie budzika przepada, klatka w rAF tej aktualizacji obrazu; tryb worker bez wymuszenia
  const resized = tick.slice(tick.indexOf('function frameLimitResized() {'));
  assert.match(resized, /^function frameLimitResized\(\) \{\n\s+if \(rwHost\) return;\n\s+frameLimiter\.forceNext\(\);\n\s+menuBackdrop\?\.forceNextFrame\?\.\(\);\n\s+if \(limitWake\.cancel\(\)\) requestAnimationFrame\(loop\);/);
  const onResize = html.slice(html.indexOf("window.addEventListener('resize', () => {"), html.indexOf("if (camera.mode === 'focus' && camera.focusStation) {", html.indexOf("window.addEventListener('resize', () => {")));
  assert.ok(onResize.indexOf('W = canvas.width = innerWidth;') >= 0 && onResize.indexOf('frameLimitResized();') > onResize.indexOf('W = canvas.width = innerWidth;'));
  const loopAll = html.slice(html.indexOf('function loop(now) {'), html.indexOf('// =============== Render ==============='));
  assert.equal((loopAll.match(/nextLoopFrame\(\);/g) || []).length, 2, 'koniec klatki: gałąź pauzy i zwykła');
  assert.doesNotMatch(loopAll, /requestAnimationFrame\(loop\)/, 'loop() zamawia następną klatkę przez nextLoopFrame / frameLimitTick');
  const apply = html.slice(html.indexOf('function applyFrameLimit() {'), html.indexOf('function updateFrameLimitUI() {'));
  assert.match(apply, /frameLimiter\.setFps\(fps\);/);
  assert.match(apply, /frameLimiter\.setVsync\(frameLimitVsync\(\)\);/);
  assert.match(apply, /menuBackdrop\?\.setFrameLimit\?\.\(fps, frameLimitVsync\(\), harnessClockVirtual\);/);
  // wątek budzika bez VSync z góry przy limicie (pierwsze klatki nie czekają na start modułu), bez limitu — zamknięty
  assert.match(apply, /if \(frameLimiter\.mode === 'time'\) limitWake\.prepare\(\);\n\s+else limitWake\.release\(\);/);
  assert.ok(apply.indexOf('frameLimiter.setVsync(frameLimitVsync());') < apply.indexOf('limitWake.prepare()'), 'tryb limitera przed decyzją');
  assert.match(html, /const frameLimitVsync = \(\) => !\(hullfallApp && hullfallApp\.vsync === false\);/);
  const applyGfx = html.slice(html.indexOf('function applyGraphicsSettings()'), html.indexOf('function updateGraphicsUI()'));
  assert.match(applyGfx, /applyFrameLimit\(\);/);
  const startBd = html.slice(html.indexOf('function startMenuBackdrop() {'), html.indexOf('function stopMenuBackdrop() {'));
  assert.match(startBd, /applyFrameLimit\(\);/, 'tło menu dostaje limit przy starcie');
  // tło menu: pełnomocnik trybu worker → op frameLimit → MenuBackdrop3D.setFrameLimit; pętla tła pomija klatki
  assert.match(src('src/render/renderWorkerHost.js'), /setFrameLimit\(fps, vsync = true\) \{ post\(\{ op: 'frameLimit'/);
  const wk = src('src/render/render.worker.js').replace(/\r\n/g, '\n');
  assert.match(wk, /if \(op === 'frameLimit'\) \{/);
  assert.match(wk, /if \(st\.menuFrameLimit\) bd\.setFrameLimit\(st\.menuFrameLimit\.fps, st\.menuFrameLimit\.vsync\);/);
  const bd = src('src/3d/menuBackdrop3D.js').replace(/\r\n/g, '\n');
  const frame = bd.slice(bd.indexOf('  _frame(now) {'), bd.indexOf('  renderFrame(dt = 0) {'));
  assert.ok(frame.indexOf('this._limiter.tick(now)') > 0 && frame.indexOf('this._limiter.tick(now)') < frame.indexOf('this._last = now;'),
    'klatka tła pominięta przed _last — dt następnej obejmuje pominięte');
  assert.match(src('src/ui/perfHud.js'), /window\.FrameLimiter/);
});
