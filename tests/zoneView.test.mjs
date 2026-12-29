// Strefa międzygwiezdna w Core3D (etap 1B, docs/PLAN-mapa-gwiezdna.md § „SPEC wdrożenia w grze”): grafy obrazu strefy
// i wypieków budują się w Node (WGSL bez GPU), blok migawki `zone` (przejście zawsze, widok tylko przy aktywnej strefie),
// lekka strona strefy i odbiór stron po niej, getter RenderWorld.zoneTransition, mgiełka = wzór rozgrywki.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { generateSector, createFleets, CLOUD_FIELD, CLOUD_LOOKS, SECTOR_DEFAULTS } from '../src/game/sector/index.js';
import { ZoneImage, ZONE_LOOKS, ZONE_LOOK_DEFAULT, ZONE_GAS_KEYS, zoneLookOf, zoneLookFromSearch } from '../src/3d/sector/zoneImage.js';
import { ZoneBakes } from '../src/3d/sector/zoneBakes.js';
import {
  ZONE_PAGE, ZONE_LIMITS, ZONE_TRANSITION_FIELDS, ZONE_TRANSITION_KINDS, ZONE_TRANSITION_PHASES, createZoneViewState, createZoneTransition, copyZoneTransition
} from '../src/render/zoneFrame.js';
import { createZoneBlock, packZoneBlock, applyZoneBlock, createZoneMirror } from '../src/render/blocks/zoneBlock.js';
import { HEAD, HEAD_FLAG, createSnapshotViews } from '../src/render/snapshotLayout.js';
import { SnapshotPacker, createSnapshotFrame } from '../src/render/snapshotPack.js';
import { TripleBufferReader } from '../src/render/tripleBuffer.js';
import { RenderWorld } from '../src/render/renderWorld.js';

const sector = generateSector({ seed: 1 });
const fleets = createFleets(sector);

function nodeRenderer() {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  return renderer;
}

function build(renderer, mesh, scene, camera) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = scene;
  b.camera = camera;
  b.context.material = mesh.material;
  b.build();
  return b;
}

test('obraz strefy: WGSL każdej warstwy buduje się w Node, ≤ 8 buforów wierzchołków, bez pow poza tłem', () => {
  const renderer = nodeRenderer();
  const img = new ZoneImage(renderer, sector, fleets);
  const names = new Set();
  for (const mesh of img.meshes) {
    const b = build(renderer, mesh, img.scene, img.camera);
    const name = mesh.material.name;
    names.add(name);
    assert.ok(b.vertexShader.length > 100 && b.fragmentShader.length > 100, name);
    // tło: pow z biblioteki gwiazd nieba i ACES gry (dodatnia podstawa — jak tło gry); reszta — bez pow (NaN w HDR)
    if (name !== 'Strefa:tlo') assert.doesNotMatch(b.fragmentShader, /\bpow\(/, `${name}: bez pow`);
    const bufs = new Set();
    for (const a of Object.values(mesh.geometry.attributes)) bufs.add(a.isInterleavedBufferAttribute ? a.data : a);
    assert.ok(bufs.size <= 8, `${name}: bufory ${bufs.size}`);
    // addytywne emitery: alfa 1 albo siła (pułapka 43) — materiały przezroczyste jednym przebiegiem
    if (mesh.material.transparent) assert.equal(mesh.material.forceSinglePass, true, `${name}: forceSinglePass`);
  }
  // wygląd domyślny 'mieszane': siatka chmur na każdy styl obecny na mapie (ziarno 1 — wszystkie trzy)
  assert.equal(ZONE_LOOK_DEFAULT, 'mieszane');
  for (const n of ['Strefa:tlo', ...ZONE_GAS_KEYS.map((k) => `Strefa:chmury:gaz-${k}`), 'Strefa:burze', 'Strefa:pioruny', 'Strefa:szlaki', 'Strefa:gwiazdy', 'Strefa:ogony', 'Strefa:sylwetki', 'Strefa:dysze', 'Strefa:pyl']) {
    assert.ok(names.has(n), `warstwa ${n}`);
  }
  assert.ok(!names.has('Strefa:mgielka'), 'wygląd chmur: bez dawnej mgiełki');
  // A/B `?chmury=stare`: dawny wygląd — mgiełka zamiast chmur, materiały też się budują
  const old = new ZoneImage(renderer, sector, fleets, { look: 'stare' });
  const oldNames = new Set(old.meshes.map((m) => m.material.name));
  assert.ok(oldNames.has('Strefa:mgielka') && ![...oldNames].some((n) => n.startsWith('Strefa:chmury')));
  for (const mesh of old.meshes) {
    if (!/mgielka|mglawica/.test(mesh.material.name)) continue;
    const b = build(renderer, mesh, old.scene, old.camera);
    assert.ok(b.fragmentShader.length > 100, mesh.material.name);
  }
  // scena strefy bez świateł (klucz materiałów gry bez zmian) i z kamerą ortho w ly
  let lights = 0;
  img.scene.traverse((o) => { if (o.isLight) lights++; });
  assert.equal(lights, 0);
  assert.ok(img.camera.isOrthographicCamera);
});

test('wypieki strefy: tło 2560 × 1600, 6 mgławic 1280 × 800; materiały wypiekacza budują się; kroki bez rysunku przed bramką', () => {
  const renderer = nodeRenderer();
  const bakes = new ZoneBakes(renderer, sector);
  assert.equal(bakes.bgBaker.width, 2560);
  assert.equal(bakes.bgBaker.height, 1600);
  assert.equal(bakes.nebTargets.length, 6);
  for (const t of bakes.nebTargets) { assert.equal(t.width, 1280); assert.equal(t.height, 800); }
  const list = bakes.compileList();
  assert.ok(list.length >= 10, `materiały wypiekacza: ${list.length}`);
  for (const s of list) {
    const b = build(renderer, s.obj, new THREE.Scene(), s.cam);
    assert.ok(b.fragmentShader.length > 50, s.obj.material.name);
    assert.ok(s.target && s.target.isRenderTarget, `${s.obj.material.name}: cel passu`);
  }
  // bramka zamknięta: krok nic nie robi (materiały nierozgrzane — żadnego rysunku w klatce gry)
  assert.equal(bakes.isOpen, false);
  assert.equal(bakes.step(), false);
  assert.equal(bakes.stats.steps, 0);
});

test('chmury: wzór w shaderze jak cloudDensityAt (pole płatów, szum rozgrywki, stałe z CLOUD_FIELD i ZONE)', () => {
  const game = readFileSync(new URL('../src/game/sector/sectorZone.js', import.meta.url), 'utf8');
  const img = readFileSync(new URL('../src/3d/sector/zoneClouds.js', import.meta.url), 'utf8');
  const g = game.slice(game.indexOf('export function cloudFieldAt'), game.indexOf('export function nebulaDensityAt'));
  // pole płatów: Σ w · max(1 − d²/r², 0)²
  assert.match(g, /const t = \(dx \* dx \+ dy \* dy\) \/ \(r \* r\);/);
  assert.match(g, /q \+= L\[i \+ 3\] \* k \* k;/);
  assert.match(img, /const k = max\(float\(1\.0\)\.sub\(dot\(d, d\)\.mul\(inv\)\), 0\.0\)\.toVar\(\);/);
  assert.match(img, /q\.addAssign\(L\.w\.mul\(k\)\.mul\(k\)\);/);
  assert.match(img, /Loop\(CLOUD_FIELD\.lobesMax,/);
  // szum rozgrywki i brzeg
  assert.match(g, /x \* k \+ 17\.3, y \* k - 5\.1, n\.seed, 3/);
  assert.match(img, /\.mul\(k\)\.add\(17\.3\)/);
  assert.match(img, /\.mul\(k\)\.sub\(5\.1\)/);
  assert.match(img, /fbmGame\(px, py, seed, 3\)/);
  assert.match(g, /q \+ \(nz - 0\.5\) \* F\.noise \* \(ramp < 1 \? ramp : 1\)/);
  assert.match(img, /s\.assign\(q\.add\(nz\.sub\(0\.5\)\.mul\(F\.noise\)\.mul\(min\(q\.mul\(F\.noiseRamp\), 1\.0\)\)\)\);/);
  assert.match(g, /const k = ZONE\.cloudNoiseScale;/);
  assert.match(img, /const k = ZONE\.cloudNoiseScale;/);
  assert.match(img, /const F = CLOUD_FIELD;/);
  // stałe wzoru podaje zoneImage.js z modułu rozgrywki (moduł chmur sam nie importuje gry — szew renderu)
  const zi = readFileSync(new URL('../src/3d/sector/zoneImage.js', import.meta.url), 'utf8');
  assert.match(zi, /buildZoneClouds\(sector, this\.U, this\._noiseA, this\._noiseB, \{ ZONE, CLOUD_FIELD \}\)/);
  // gaz dostaje też skalę chmur (faktura i przepływ dzielone przez CLOUD_SCALE); siatka na styl z listą chmur stylu
  assert.match(zi, /const consts = \{ ZONE, CLOUD_FIELD, CLOUD_SCALE \};/);
  assert.match(zi, /buildZoneGas\(sector, this\.U, this\._noiseB, this\._noiseC, consts, key, \{ clouds: list, storms \}\)/);
  assert.match(zi, /import \{[^}]*\bCLOUD_SCALE\b[^}]*\} from '\.\.\/\.\.\/game\/sector\/index\.js';/);
  assert.doesNotMatch(img, /from '\.\.\/\.\.\/game\//);
});

test('chmury: tablica uniformów kłębów (chmury × lobesMax × 16 B) mieści się w 64 KB dla ziaren 1, 7, 42', () => {
  for (const seed of [1, 7, 42]) {
    const sec = seed === 1 ? sector : generateSector({ seed });
    const bytes = sec.clouds.length * CLOUD_FIELD.lobesMax * 16;
    assert.ok(bytes <= 65536, `ziarno ${seed}: ${sec.clouds.length} chmur → ${bytes} B`);
  }
  // cel generatora (opcja `clouds`) też się mieści — generator stawia najwyżej tyle
  assert.ok(SECTOR_DEFAULTS.clouds * CLOUD_FIELD.lobesMax * 16 <= 65536);
});

test('chmury: wygląd z adresu strony (`?chmury=mieszane | a | b | c | pianka | stare`), każdy wariant buduje WGSL', () => {
  assert.deepEqual([...ZONE_LOOKS], ['mieszane', 'a', 'b', 'c', 'pianka', 'stare']);
  assert.equal(ZONE_LOOK_DEFAULT, 'mieszane');
  // style gazu w kolejności indeksu `cloud.look` sektora
  assert.deepEqual([...ZONE_GAS_KEYS], [...CLOUD_LOOKS]);
  assert.equal(zoneLookFromSearch('?chmury=mieszane'), 'mieszane');
  assert.equal(zoneLookFromSearch('?dev=1&renderWorker=1&chmury=stare'), 'stare');
  assert.equal(zoneLookFromSearch('?chmury=a&limitKlatek=30'), 'a');
  assert.equal(zoneLookFromSearch('?chmury=pianka'), 'pianka');
  assert.equal(zoneLookFromSearch('?dev=1&chmury=stareX'), ZONE_LOOK_DEFAULT);
  assert.equal(zoneLookFromSearch('?dev=1'), ZONE_LOOK_DEFAULT);
  assert.equal(zoneLookFromSearch(undefined), ZONE_LOOK_DEFAULT);
  assert.equal(zoneLookOf('chmury'), ZONE_LOOK_DEFAULT);
  // wyrażenie w źródle bez znaków sterujących (błąd z 2026-11-27: znak cofania zamiast \b)
  const src = readFileSync(new URL('../src/3d/sector/zoneImage.js', import.meta.url), 'utf8');
  const fn = src.slice(src.indexOf('export function zoneLookFromSearch'), src.indexOf('export function zoneLookFromSearch') + 300);
  // eslint-disable-next-line no-control-regex
  assert.doesNotMatch(fn, /[\x00-\x08\x0b\x0c\x0e-\x1f]/, 'znak sterujący w wyrażeniu');
  const view = readFileSync(new URL('../src/3d/sector/zoneView.js', import.meta.url), 'utf8');
  assert.match(view, /const look = zoneLookFromSearch\(RenderWorld\.pageSearch\);/);
  const renderer = nodeRenderer();
  const checkMesh = (img, mesh, tag) => {
    const b = build(renderer, mesh, img.scene, img.camera);
    assert.ok(b.fragmentShader.length > 1000, tag);
    assert.doesNotMatch(b.fragmentShader, /\bpow\(/, `${tag}: bez pow`);
    assert.equal(mesh.material.forceSinglePass, true, tag);
  };
  // 'mieszane' (domyślny): siatka na styl, każda z chmurami swojego stylu, razem wszystkie chmury sektora
  {
    const img = new ZoneImage(renderer, sector, fleets);
    assert.equal(img.look, 'mieszane');
    const byLook = ZONE_GAS_KEYS.map((_, k) => sector.clouds.filter((n) => n.look === k).length);
    const present = ZONE_GAS_KEYS.filter((_, k) => byLook[k] > 0);
    assert.equal(img.cloudMeshes.length, present.length);
    assert.equal(img.clouds, img.cloudMeshes[0]);
    let total = 0;
    for (const mesh of img.cloudMeshes) {
      const m = /^Strefa:chmury:gaz-([abc])$/.exec(mesh.material.name);
      assert.ok(m, `nazwa ${mesh.material.name}`);
      const k = ZONE_GAS_KEYS.indexOf(m[1]);
      assert.equal(mesh.geometry.instanceCount, byLook[k], `${mesh.material.name}: chmury stylu`);
      total += mesh.geometry.instanceCount;
      checkMesh(img, mesh, mesh.material.name);
    }
    assert.equal(total, sector.clouds.length);
    assert.deepEqual(img.cloudMeshes.map((x) => x.material.name).sort(), present.map((k) => `Strefa:chmury:gaz-${k}`).sort());
  }
  for (const look of ['a', 'b', 'c', 'pianka']) {
    const img = new ZoneImage(renderer, sector, fleets, { look });
    assert.equal(img.look, look);
    // wymuszony styl: jedna siatka ze wszystkimi chmurami
    assert.equal(img.cloudMeshes.length, 1, look);
    const mesh = img.clouds;
    assert.equal(mesh.material.name, look === 'pianka' ? 'Strefa:chmury' : `Strefa:chmury:gaz-${look}`);
    if (look !== 'pianka') assert.equal(mesh.geometry.instanceCount, sector.clouds.length, look);
    checkMesh(img, mesh, look);
  }
});

test('chmury-gaz: kształt z wzoru rozgrywki (pole płatów, szum na u32, stałe z CLOUD_FIELD i ZONE), bez cieniowania reliefu', () => {
  const img = readFileSync(new URL('../src/3d/sector/zoneGas.js', import.meta.url), 'utf8');
  assert.match(img, /cloudFieldTsl\(CLOUD_FIELD, lobes, int\(vB\.z\.add\(0\.5\)\), w, q, gq\);/);
  assert.match(img, /const kN = ZONE\.cloudNoiseScale;/);
  assert.match(img, /w\.x\.mul\(kN\)\.add\(17\.3\)/);
  assert.match(img, /w\.y\.mul\(kN\)\.sub\(5\.1\)/);
  assert.match(img, /fbmGame\(px, py, seed, 3\)/);
  assert.match(img, /q\.add\(nz\.sub\(0\.5\)\.mul\(F\.noise\)\.mul\(ramp\)\)/);
  assert.match(img, /const ramp = f1\(min\(q\.mul\(F\.noiseRamp\), 1\.0\)\);/);
  // gaz = świecenie i pochłanianie z gęstości: żadnych normalnych ani światła padającego z boku
  assert.doesNotMatch(img, /normalize\(|\bnrm\b/);
  assert.doesNotMatch(img, /from '\.\.\/\.\.\/game\//);
});

test('chmury: płaty każdego skupiska w tablicy uniformów jak w danych, brakujące — płat zerowy; burze po kolei', async () => {
  const { buildZoneClouds, STORMS_PER_CLOUD } = await import('../src/3d/sector/zoneClouds.js');
  const { CLOUD_FIELD, cloudFieldAt } = await import('../src/game/sector/index.js');
  const { uniform, texture, vec2 } = await import('three/tsl');
  const { cloudNoisePlaceholder } = await import('../src/3d/sector/zoneClouds.js');
  const U = { pxPerLy: uniform(100), time: uniform(0), cloudLod: uniform(0), cloudGain: uniform(1) };
  const { ZONE } = await import('../src/game/sector/index.js');
  const c = buildZoneClouds(sector, U, texture(cloudNoisePlaceholder(), vec2(0)), texture(cloudNoisePlaceholder(), vec2(0)), { ZONE, CLOUD_FIELD });
  const M = CLOUD_FIELD.lobesMax;
  const arr = c.lobes.array;
  assert.equal(arr.length, sector.clouds.length * M);
  // pole z tablicy uniformów (wzór shadera liczony tu w JS) = pole rozgrywki w punktach próbnych
  sector.clouds.forEach((n, i) => {
    assert.ok(n.lobes.length / 4 <= M, `${n.id}: płatów ${n.lobes.length / 4}`);
    for (const [px, py] of [[n.x, n.y], [n.x + n.r * 0.4, n.y - n.r * 0.3], [n.lobes[0], n.lobes[1]]]) {
      let q = 0;
      for (let k = 0; k < M; k++) {
        const L = arr[i * M + k];
        const dx = px - L.x;
        const dy = py - L.y;
        const kk = Math.max(1 - (dx * dx + dy * dy) / (L.z * L.z), 0);
        q += L.w * kk * kk;
      }
      assert.ok(Math.abs(q - cloudFieldAt(n, px, py)) < 1e-9, `${n.id}: pole`);
    }
    // burze skupiska leżą w sector.storms jedna za drugą (shader bierze indeks pierwszej i liczbę)
    assert.ok(n.storms.length <= STORMS_PER_CLOUD, `${n.id}: burz ${n.storms.length}`);
    if (n.storms.length) {
      const first = sector.storms.findIndex((s) => s.cloud === n.id);
      n.storms.forEach((sid, k) => assert.equal(sector.storms[first + k].id, sid));
    }
  });
  assert.equal(c.storms.length, Math.max(1, sector.storms.length));
});

test('chmury: kafle szumu w plikach = wzór z kodu bajt w bajt, średnia wysokość kłębów jak CLOUD_NOISE.meanH', async () => {
  const { buildCloudNoise, CLOUD_NOISE } = await import('../src/3d/sector/zoneCloudNoise.js');
  const { zoneBakeStamp, zoneCloudNoiseStampMatches } = await import('../src/3d/sector/zoneBakeStamp.js');
  const { SECTOR_SEED } = await import('../src/data/starSystems.js');
  const { SECTOR_VERSION } = await import('../src/game/sector/index.js');
  const { readPng } = await import('../scripts/webgpu/png.mjs');
  const { fileURLToPath } = await import('node:url');
  const dir = new URL('../public/assets/strefa/', import.meta.url);
  const N = buildCloudNoise();
  assert.equal(N.size, CLOUD_NOISE.size);
  const msg = 'kafle szumu chmur nieaktualne — policz od nowa: node scripts/strefa-szum.mjs';
  [N.a, N.b, N.c].forEach((px, i) => {
    const png = readPng(fileURLToPath(new URL(CLOUD_NOISE.files[i], dir)));
    assert.equal(png.width, N.size, msg);
    assert.equal(png.height, N.size, msg);
    assert.equal(Buffer.compare(Buffer.from(png.data.buffer, png.data.byteOffset, png.data.byteLength), Buffer.from(px.buffer, px.byteOffset, px.byteLength)), 0, `${CLOUD_NOISE.files[i]}: ${msg}`);
  });
  let sum = 0;
  for (let i = 0; i < N.a.length; i += 4) sum += N.a[i];
  assert.ok(Math.abs(sum / (N.a.length / 4) / 255 - CLOUD_NOISE.meanH) < 0.01, 'średnia H');
  assert.ok(N.stats.clipped < 0.01, `gradient przycięty w ${N.stats.clipped}`);
  const file = JSON.parse(readFileSync(new URL('stempel.json', dir), 'utf8'));
  assert.ok(zoneCloudNoiseStampMatches(file, zoneBakeStamp(SECTOR_SEED, SECTOR_VERSION)), msg);
});

function fillView(v) {
  v.time = 123.5; v.camX = 4.25; v.camY = -3.5; v.zoom = 190; v.viewW = 1600; v.viewH = 900; v.unit = 1.25;
  Object.assign(v.ship, { x: 4.1, y: -3.4, heading: 0.7, speed: 0.18, drive: 1, burn: true, visible: 0 });
  for (let i = 0; i < v.fleetX.length; i++) {
    v.fleetX[i] = i + 0.5; v.fleetY[i] = -i; v.fleetHeading[i] = i * 0.1; v.fleetSpeed[i] = 0.1;
    v.fleetMode[i] = i % 7; v.fleetVisible[i] = i & 1; v.fleetChase[i] = i % 3 === 0 ? 1 : 0; v.fleetLosses[i] = i % 4;
    v.fleetFaction[i] = (i % 6) - 1;
  }
  for (let i = 0; i < v.explore.length; i++) v.explore[i] = i % 4;
  v.nebula = 0.4; v.storm = 0.2; v.routeTarget = 17; v.selected = 5;
}

test('blok zone: przejście zawsze, widok tylko przy aktywnej strefie; lustro w kształcie widoku', () => {
  const def = createZoneBlock();
  assert.equal(def.name, 'zone');
  const blk = { f64: new Float64Array(def.f64), u8: new Uint8Array(def.u8) };
  const z = {
    seed: 1, version: 1, systems: sector.systems.length, fleets: fleets.fleets.length, active: false,
    view: createZoneViewState(fleets.fleets.length, sector.systems.length), transition: createZoneTransition()
  };
  fillView(z.view);
  copyZoneTransition(z.transition, { kind: 'depart', phase: 'out', u: 0.25, t: 3.5, seed: 77, cover: 0.5, dirX: 0.6, dirY: -0.8, tintR: 1, tintG: 0.5, tintB: 0.25, reload: true, p7: 9, targetName: 'Tau Ceti' });
  packZoneBlock(blk, z);
  const m = createZoneMirror();
  applyZoneBlock(blk, m);
  assert.equal(m.seed, 1);
  assert.equal(m.systems, sector.systems.length);
  assert.equal(m.active, false);
  assert.equal(m.transition.kind, 'depart');
  assert.equal(m.transition.phase, 'out');
  assert.equal(m.transition.u, 0.25);
  assert.equal(m.transition.seed, 77);
  assert.deepEqual(ZONE_TRANSITION_FIELDS.map((k) => m.transition[k]), [0.5, 0.6, -0.8, 1, 0.5, 0.25, 1, 0, 9]);
  assert.equal(m.transition.targetName, undefined, 'napisy zostają po stronie gry');
  // tabele rodzajów i faz (SPEC § „Haki przejść”) — indeks 0 = brak
  assert.deepEqual(ZONE_TRANSITION_KINDS.slice(1), ['depart', 'arrive', 'intercept', 'disengage', 'mapOpen', 'mapClose']);
  assert.deepEqual(ZONE_TRANSITION_PHASES.slice(1), ['charge', 'out', 'hold', 'in', 'settle']);
  assert.equal(m.view.time, 0, 'strefa nieaktywna — widok nie idzie');
  z.active = true;
  packZoneBlock(blk, z);
  applyZoneBlock(blk, m);
  assert.equal(m.active, true);
  const v = m.view;
  assert.equal(v.time, 123.5); assert.equal(v.camX, 4.25); assert.equal(v.camY, -3.5); assert.equal(v.zoom, 190);
  assert.equal(v.ship.burn, true); assert.equal(v.ship.heading, 0.7); assert.equal(v.ship.visible, 0);
  assert.equal(v.viewW, 1600); assert.equal(v.viewH, 900);
  assert.equal(v.unit, 1.25, 'jednostka ekranu strefy (src/render/zoneScreen.js) idzie do workera');
  assert.equal(v.fleetCount, fleets.fleets.length);
  for (let i = 0; i < fleets.fleets.length; i++) {
    assert.equal(v.fleetX[i], Math.fround(i + 0.5)); assert.equal(v.fleetVisible[i], i & 1); assert.equal(v.fleetLosses[i], i % 4);
    assert.equal(v.fleetFaction[i], (i % 6) - 1);
  }
  assert.equal(v.systemCount, sector.systems.length);
  for (let i = 0; i < sector.systems.length; i++) assert.equal(v.explore[i], i % 4);
  assert.equal(v.routeTarget, 17); assert.equal(v.selected, 5);
  // koniec przejścia
  copyZoneTransition(z.transition, null);
  packZoneBlock(blk, z);
  applyZoneBlock(blk, m);
  assert.equal(m.transition.kind, 'none');
  assert.equal(m.transition.phase, 'none');
});

test('widok klatki: obiekt stały (tablice typowane, pojemność bloku), przejście wspólne z ZONE_PAGE', () => {
  const v = createZoneViewState(fleets.fleets.length, sector.systems.length, ZONE_PAGE.transition);
  assert.ok(v.fleetX instanceof Float32Array && v.fleetX.length === fleets.fleets.length);
  assert.ok(v.explore instanceof Uint8Array && v.explore.length === sector.systems.length);
  assert.equal(v.transition, ZONE_PAGE.transition);
  const big = createZoneViewState(10_000, 10_000);
  assert.equal(big.fleetX.length, ZONE_LIMITS.fleets);
  assert.equal(big.explore.length, ZONE_LIMITS.systems);
});

function emptyFrame() {
  const f = createSnapshotFrame();
  f.cam = { x: 0, y: 0, zoom: 1 };
  f.camNoShake = { x: 0, y: 0, zoom: 1 };
  f.W = 1600; f.H = 900; f.dpr = 1;
  f.npcs = []; f.wrecks = []; f.coldWrecks = []; f.stations = []; f.bullets = [];
  return f;
}

test('lekka strona strefy: ZONE | LIGHT, blok zone; po lekkich stronach odbiór liczony sprzed nich', () => {
  let reader = null;
  const packer = new SnapshotPacker({
    shared: false,
    onLayout: (buf, layout) => { reader = new TripleBufferReader(buf, { views: (b, off) => createSnapshotViews(b, off, layout) }); }
  });
  assert.ok(packer.layout.blocks.some((b) => b.name === 'zone'), 'blok zone rejestruje sam pakujący');
  const f = emptyFrame();
  const z = {
    seed: 1, version: 1, systems: sector.systems.length, fleets: fleets.fleets.length, active: false,
    view: createZoneViewState(fleets.fleets.length, sector.systems.length), transition: createZoneTransition()
  };
  f.zone = z;
  fillView(z.view);
  // pełne strony 1–3 (odebrana 2), potem lekkie 4–6 (odebrane 4, 6), pełne 7…
  for (let k = 1; k <= 3; k++) { f.lastConsumed = k - 1; packer.begin(f); packer.finish(f); }
  assert.ok(reader.acquire());
  assert.equal(reader.page.head[HEAD.FLAGS] & HEAD_FLAG.ZONE, 0, 'pełna strona bez strefy — bez ZONE');
  z.active = true;
  f.lastConsumed = 2; packer.packZonePage(f);
  f.lastConsumed = 4; assert.equal(packer.packZonePage(f), 5, 'packZonePage zwraca numer strony');
  f.lastConsumed = 4; packer.packZonePage(f);
  assert.ok(reader.acquire());
  const h = reader.page.head;
  assert.equal(h[HEAD.K], 6);
  assert.equal(h[HEAD.FLAGS] & (HEAD_FLAG.ZONE | HEAD_FLAG.LIGHT), HEAD_FLAG.ZONE | HEAD_FLAG.LIGHT);
  assert.equal(h[HEAD.W], 1600);
  const m = applyZoneBlock(reader.page.blocks.zone, createZoneMirror());
  assert.equal(typeof packer.packZonePage, 'function');
  assert.equal(m.active, true);
  assert.equal(m.view.time, 123.5);
  // powrót do układu: worker potwierdził lekką stronę 6 — pakujący liczy odbiór sprzed lekkich (2)
  z.active = false;
  f.lastConsumed = 6; packer.begin(f);
  assert.equal(f.lastConsumed, 2, 'pierwsza pełna strona po strefie: odbiór sprzed lekkich stron');
  packer.finish(f);
  f.lastConsumed = 6; packer.begin(f);
  assert.equal(f.lastConsumed, 2, 'pełna strona 7 jeszcze nieodebrana');
  packer.finish(f);
  f.lastConsumed = 7; packer.begin(f);
  assert.equal(f.lastConsumed, 7, 'odebrana pełna strona po strefie — zwykły odbiór');
  packer.finish(f);
  assert.ok(reader.acquire());
  assert.equal(reader.page.head[HEAD.FLAGS] & HEAD_FLAG.ZONE, 0);
  // pełna strona przy aktywnej strefie (gra pakuje jeszcze świat) — ZONE bez LIGHT
  z.active = true;
  f.lastConsumed = 8; packer.begin(f); packer.finish(f);
  assert.ok(reader.acquire());
  assert.equal(reader.page.head[HEAD.FLAGS] & (HEAD_FLAG.ZONE | HEAD_FLAG.LIGHT), HEAD_FLAG.ZONE);
});

test('RenderWorld.zoneTransition: tryb off — ZONE_PAGE strony, źródło migawki — pole lustra', () => {
  RenderWorld.setSource(null);
  copyZoneTransition(ZONE_PAGE.transition, { kind: 'arrive', phase: 'hold', u: 1, t: 2, seed: 5 });
  assert.equal(RenderWorld.zoneTransition, ZONE_PAGE.transition);
  assert.equal(RenderWorld.zoneTransition.kind, 'arrive');
  const mirror = createZoneMirror();
  RenderWorld.setSource({ zoneTransition: mirror.transition, zoneActive: true });
  assert.equal(RenderWorld.zoneTransition, mirror.transition);
  assert.equal(RenderWorld.zoneActive, true);
  RenderWorld.setSource(null);
  copyZoneTransition(ZONE_PAGE.transition, null);
});

test('obrazy tła strefy z plików: stempel public/assets/strefa zgodny z kodem (ziarno, wersja sektora, nastawy), pliki są', async () => {
  const { zoneBakeStamp, zoneBakeStampMatches, zoneBakeUnits, ZONE_BAKE_VERSION } = await import('../src/3d/sector/zoneBakeStamp.js');
  const { SECTOR_SEED } = await import('../src/data/starSystems.js');
  const { SECTOR_VERSION } = await import('../src/game/sector/index.js');
  const { existsSync, statSync } = await import('node:fs');
  const dir = new URL('../public/assets/strefa/', import.meta.url);
  const file = JSON.parse(readFileSync(new URL('stempel.json', dir), 'utf8'));
  const code = zoneBakeStamp(SECTOR_SEED, SECTOR_VERSION);
  assert.equal(file.v, ZONE_BAKE_VERSION);
  assert.ok(zoneBakeStampMatches(file, code),
    'stempel plików niezgodny z kodem — wypiecz od nowa: node scripts/webgpu/strefa-wypiek.mjs --zapisz 1 (zmiana nastaw stylu, ziarna albo wersji sektora)');
  for (const u of zoneBakeUnits(SECTOR_SEED)) {
    const f = new URL(u.file, dir);
    assert.ok(existsSync(f) && statSync(f).size > 1000, `plik ${u.file}`);
    // nagłówek RIFF / WEBP
    const head = readFileSync(f).subarray(0, 12).toString('latin1');
    assert.ok(head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP', `${u.file}: WebP`);
  }
  // inna nastawa = inny hasz (stempel wykrywa zmianę stylu)
  const other = zoneBakeStamp(SECTOR_SEED + 1, SECTOR_VERSION);
  assert.notEqual(other.hash, code.hash);
});

test('obraz strefy: setTextures podmienia obrazy tła bez przebudowy grafu (klony próbek czytają wartość bazy)', () => {
  const renderer = nodeRenderer();
  const img = new ZoneImage(renderer, sector, fleets);
  const bg = new THREE.Texture();
  const neb = Array.from({ length: 6 }, () => new THREE.Texture());
  const before = img.meshes.map((m) => m.material.fragmentNode);
  img.setTextures(bg, neb);
  assert.equal(img._bgBase.value, bg);
  for (const n of img._nebBases) assert.equal(n.base.value, neb[n.v]);
  assert.deepEqual(img.meshes.map((m) => m.material.fragmentNode), before, 'graf bez zmian');
});

test('floty: barwa wiersza z widoku (fleetFaction — indeks CORE_FACTIONS) co klatkę, piraci czerwoni, bez frakcji — szara', async () => {
  const { CORE_FACTIONS } = await import('../src/game/sector/index.js');
  const { FACTIONS } = await import('../src/data/factions.js');
  const renderer = nodeRenderer();
  const img = new ZoneImage(renderer, sector, fleets);
  const F = img.fleets;
  const view = createZoneViewState(fleets.fleets.length, sector.systems.length);
  const r = fleets.fleets.findIndex((f) => f.kind === 'trade');
  const p = fleets.fleets.findIndex((f) => f.kind === 'pirate');
  view.fleetFaction[r] = 2;
  view.fleetFaction[p] = 1;
  F.update(1 / 60, 1, view, 190);
  assert.equal(F.rowColor[r], FACTIONS[CORE_FACTIONS[2]].color);
  assert.equal(F.rowColor[p], '#ff5a4a', 'piraci czerwoni niezależnie od indeksu');
  const col = (row) => { const o = (row * (F.hist.length / 4 / F.rows) + (F.hist.length / 4 / F.rows - 1)) * 4; return [F.hist[o], F.hist[o + 1], F.hist[o + 2]]; };
  const c2 = new THREE.Color(FACTIONS[CORE_FACTIONS[2]].color);
  assert.deepEqual(col(r).map((x) => +x.toFixed(4)), [c2.r, c2.g, c2.b].map((x) => +Math.fround(x).toFixed(4)));
  view.fleetFaction[r] = 0;
  F.update(1 / 60, 1.02, view, 190);
  assert.equal(F.rowColor[r], FACTIONS[CORE_FACTIONS[0]].color, 'konwój zmienił frakcję — barwa za nim');
  view.fleetFaction[r] = -1;
  F.update(1 / 60, 1.04, view, 190);
  assert.equal(F.rowColor[r], '#9fb4d0');
});
