// Dron zwiadowczy — korpus 3D (plan czyszczenia po 2D § B): ramka obrazu z gry (poza w chwili klatki, wysokość, flagi),
// blok migawki `spotter` (pakowanie ↔ odczyt, worker = off) i moduł obrazu src/3d/spotterDrone/spotterDrones3D.js na
// atrapie Core3D (partia korpusów, kogut aktywnego, lampy, dysza, początek przy kamerze, najmniejszy rozmiar, WGSL).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { SpotterDroneSystem, SPOTTER_RENDER_FLAG } from '../src/game/spotterDrone.js';
import {
  SPOTTER_BLOCK, applySpotterDroneBlock, createSpotterDroneBlock, createSpotterDroneFrame, spotterDroneBlockSize
} from '../src/render/blocks/spotterDroneBlock.js';
import { SPOTTER_3D_TUNE, createSpotterDrones3D, spotterBeaconLevel } from '../src/3d/spotterDrone/spotterDrones3D.js';
import { buildSpotterDroneGeometry } from '../src/3d/spotterDrone/spotterDrone.tsl.js';

const X0 = 6_950_000;
const Y0 = 6_550_000;

function flyingDrones() {
  SpotterDroneSystem.init();
  assert.equal(SpotterDroneSystem.deploy(X0, Y0, X0 + 60000, Y0), true);
  for (let k = 0; k < 30; k++) SpotterDroneSystem.update(1 / 60, null, null);
  return SpotterDroneSystem.getDrones();
}

test('flagi: ramka gry = blok `spotter`; blok mieści wszystkie drony gry', () => {
  assert.equal(SPOTTER_RENDER_FLAG.ACTIVE, SPOTTER_BLOCK.ACTIVE);
  assert.equal(SPOTTER_RENDER_FLAG.STATION, SPOTTER_BLOCK.STATION);
  assert.equal(SPOTTER_RENDER_FLAG.RETURNING, SPOTTER_BLOCK.RETURNING);
  assert.ok(SPOTTER_BLOCK.CAP >= SpotterDroneSystem.config.maxDrones);
});

test('ramka: poza cofnięta o lag po kursie, wysokość obrazu, aktywny dron, filtr soczewki', () => {
  const drones = flyingDrones();
  const d = drones[0];
  assert.equal(d.state, 'transit');
  assert.ok(d.speed > 1000);
  const frame = SpotterDroneSystem.fillRenderFrame(createSpotterDroneFrame(), 0.01);
  assert.equal(frame.count, 1);
  assert.ok(Math.abs(frame.x[0] - (d.x - Math.cos(d.angle) * d.speed * 0.01)) < 1e-6, 'x cofnięty o lag');
  assert.ok(Math.abs(frame.y[0] - (d.y - Math.sin(d.angle) * d.speed * 0.01)) < 1e-6, 'y cofnięty o lag');
  assert.equal(frame.z[0], SpotterDroneSystem.config.renderZ);
  assert.equal(frame.flags[0] & SPOTTER_RENDER_FLAG.ACTIVE, SPOTTER_RENDER_FLAG.ACTIVE);
  assert.ok(frame.thrust[0] > 0 && frame.thrust[0] <= 1);
  assert.equal(frame.uid[0], d.num);
  // lag 0 — poza z kroku; dron w kropce soczewki — bez obrazu
  SpotterDroneSystem.fillRenderFrame(frame, 0);
  assert.equal(frame.x[0], d.x);
  SpotterDroneSystem.fillRenderFrame(frame, 0, () => true);
  assert.equal(frame.count, 0);
  // drugi dron (po odnowieniu) nie jest aktywny
  for (let k = 0; k < 400; k++) SpotterDroneSystem.update(1 / 60, null, null);
  assert.equal(SpotterDroneSystem.deploy(X0, Y0, X0, Y0 + 30000), true);
  SpotterDroneSystem.fillRenderFrame(frame, 0);
  assert.equal(frame.count, 2);
  assert.equal(frame.flags[1] & SPOTTER_RENDER_FLAG.ACTIVE, 0);
  SpotterDroneSystem.init();
});

test('blok `spotter`: pakowanie ↔ odczyt bit w bit (worker = off), pusty blok bez ramki, limit CAP', () => {
  flyingDrones();
  const frame = SpotterDroneSystem.fillRenderFrame(createSpotterDroneFrame(), 0.004);
  SpotterDroneSystem.init();
  const block = createSpotterDroneBlock();
  assert.equal(block.name, 'spotter');
  assert.equal(block.phase, 'begin');
  const blk = { f64: new Float64Array(spotterDroneBlockSize()) };
  block.pack(blk, { spotter: frame });
  const out = applySpotterDroneBlock(blk, createSpotterDroneFrame());
  assert.equal(out.count, frame.count);
  for (const k of ['x', 'y', 'z', 'ang', 'thrust', 'age', 'uid', 'flags']) {
    assert.deepEqual([...out[k].slice(0, out.count)], [...frame[k].slice(0, frame.count)], k);
  }
  block.pack(blk, { spotter: null });
  assert.equal(applySpotterDroneBlock(blk, out).count, 0);
  const big = createSpotterDroneFrame(SPOTTER_BLOCK.CAP + 4);
  big.count = SPOTTER_BLOCK.CAP + 4;
  block.pack(blk, { spotter: big });
  assert.equal(applySpotterDroneBlock(blk, out).count, SPOTTER_BLOCK.CAP);
});

// Atrapa Core3D: scena, kamera gry przy dronach, zoom.
function fakeCore(ppu = 0.6) {
  return { scene: new THREE.Scene(), activeCam1: { x: X0, y: Y0, zoom: ppu }, viewZoom: () => ppu, isFreePerspectiveCamera: () => false };
}

function oneFrame(n) {
  const frame = createSpotterDroneFrame();
  frame.count = n;
  for (let i = 0; i < n; i++) {
    frame.x[i] = X0 + i * 80; frame.y[i] = Y0; frame.z[i] = 40; frame.ang[i] = 0.3; frame.thrust[i] = 0.8;
    frame.age[i] = 1; frame.uid[i] = i + 1; frame.flags[i] = i === 0 ? SPOTTER_BLOCK.ACTIVE : 0;
  }
  return frame;
}

test('obraz: korpusy w jednej partii, z z ramki, kurs sceny = −kurs gry, aktywny w stanie instancji; początek przy kamerze', () => {
  const mod = createSpotterDrones3D(fakeCore(1));
  mod.warm = true;
  const frame = oneFrame(2);
  const cam = { x: X0, y: Y0, zoom: 1 };
  mod.update(frame, cam, { x: 0, y: 0 }, 0.0, 1600, 900);
  assert.equal(mod.stats.drones, 2);
  // kogut aktywnego (faza 0 + 1·0,17 < 0,3·0,7) świeci, lampy pozycyjne 2 × 2, dysza 2 × 1
  assert.ok(mod.stats.lights >= 2 * 2 + 2 + 1);
  const [bodies, lights] = mod.warmupMeshes();
  assert.equal(bodies.geometry.instanceCount, 2);
  assert.equal(bodies.visible, true);
  assert.equal(lights.visible, true);
  assert.equal(bodies.position.x, X0);
  assert.equal(bodies.position.y, -Y0);
  const d = bodies.geometry.getAttribute('iPos').data.array;
  assert.ok(Math.abs(d[0]) < 1000 && Math.abs(d[1]) < 1000, 'pozycja względem początku');
  assert.equal(d[2], 40, 'wysokość obrazu z ramki');
  assert.ok(Math.abs(d[3] - -0.3) < 1e-6, 'kurs sceny = −kurs gry');
  assert.equal(d[4], SPOTTER_3D_TUNE.length, 'z bliska — wymiar prawdziwy');
  assert.equal(d[10], 1, 'aktywny');
  assert.equal(d[12 + 10], 0, 'nieaktywny');
  // dron poza kadrem — pominięty; pusta ramka — siatki niewidoczne
  frame.x[1] = X0 + 1e6;
  mod.update(frame, cam, null, 0.1, 1600, 900);
  assert.equal(mod.stats.drones, 1);
  frame.count = 0;
  mod.update(frame, cam, null, 0.2, 1600, 900);
  assert.equal(bodies.visible, false);
  assert.equal(lights.visible, false);
});

test('obraz z daleka: korpus najmniej minLengthPx (jak dawny trójkąt kanwy)', () => {
  const ppu = 0.05;
  const mod = createSpotterDrones3D(fakeCore(ppu));
  mod.warm = true;
  mod.update(oneFrame(1), { x: X0, y: Y0, zoom: ppu }, null, 0, 1600, 900);
  const d = mod.warmupMeshes()[0].geometry.getAttribute('iPos').data.array;
  assert.ok(Math.abs(d[4] * ppu - SPOTTER_3D_TUNE.minLengthPx) < 1e-3, `długość ${d[4] * ppu} px`);
});

test('obraz przed rozgrzewką nie rysuje (pierwszy rysunek nie kompiluje pipeline’u w klatce)', () => {
  const mod = createSpotterDrones3D(fakeCore());
  mod.warm = false;
  mod.update(oneFrame(1), { x: X0, y: Y0, zoom: 0.6 }, null, 0, 1600, 900);
  assert.equal(mod.stats.drones, 0);
});

test('kogut: aktywny błyska częściej niż pozostałe', () => {
  let a = 0, b = 0;
  for (let k = 0; k < 2000; k++) {
    const t = k * 0.005;
    if (spotterBeaconLevel(t, 3, true) > 0) a++;
    if (spotterBeaconLevel(t, 3, false) > 0) b++;
  }
  assert.ok(a > 2 * b, `${a} / ${b}`);
});

test('bryła: normalne na zewnątrz (zgodne z obiegiem), w obrysie [−½, ½]', () => {
  const g = buildSpotterDroneGeometry();
  const p = g.getAttribute('position').array;
  const nrm = g.getAttribute('normal').array;
  for (let i = 0; i < p.length; i += 3) {
    assert.ok(Math.abs(p[i]) <= 0.5 + 1e-6 && Math.abs(p[i + 1]) <= 0.5 + 1e-6 && Math.abs(p[i + 2]) <= 0.5 + 1e-6);
  }
  const idx = g.getIndex().array;
  let bad = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nrm[a] + ny * nrm[a + 1] + nz * nrm[a + 2] < 0) bad++;
  }
  assert.equal(bad, 0, 'trójkąty odwrócone');
  // Normalne ścian bocznych na zewnątrz od osi bryły (bez ścian dna i wieka): składowa pozioma zgodna z odsunięciem
  // od środka drona w obrysie — sprawdzenie grube na kadłubku (punkty z |y| > 0,02).
  let out = 0, inn = 0;
  for (let i = 0; i < p.length; i += 3) {
    if (Math.abs(nrm[i + 2]) > 0.9 || Math.abs(p[i + 1]) < 0.02) continue;
    if (p[i + 1] * nrm[i + 1] >= 0) out++; else inn++;
  }
  assert.ok(out > inn * 4, `${out} na zewnątrz, ${inn} do środka`);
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

test('WGSL partii dronów buduje się w Node (bryła, światła), najwyżej 8 buforów wierzchołków, ten sam kod co budowę', () => {
  const mod = createSpotterDrones3D(fakeCore());
  const meshes = mod.warmupMeshes();
  for (const m of meshes) {
    const w = buildWGSL(m);
    assert.ok(w.vertex.length > 0 && w.fragment.length > 0, m.name);
    const set = new Set();
    for (const a of Object.values(m.geometry.attributes)) set.add(a.isInterleavedBufferAttribute ? a.data : a);
    assert.ok(set.size <= 8, `${m.name}: ${set.size} buforów`);
  }
  const again = createSpotterDrones3D(fakeCore()).warmupMeshes();
  assert.equal(buildWGSL(meshes[0]).fragment, buildWGSL(again[0]).fragment, 'bryła: ten sam WGSL przy każdej budowie');
});

test('kanwa: drawDrones bez korpusu (trójkąt zdjęty — korpus w 3D), HUD przy wysokości obrazu; strona i worker wołają obraz', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const src = read('src/game/spotterDrone.js');
  const draw = src.slice(src.indexOf('  drawDrones('), src.indexOf('  drawPiP('));
  assert.doesNotMatch(draw, /applyPlaneTransform|ctx\.fill\(\)/, 'trójkąt korpusu na kanwie');
  assert.match(draw, /worldToScreen\(_pose\.x, _pose\.y, cam, DRONE_CONFIG\.renderZ\)/, 'napis i pasek HP przy korpusie');
  const html = read('index.html');
  assert.match(html, /if \(RW_WORKER\) renderSnapshot\.addBlock\(createSpotterDroneBlock\(\)\);/);
  assert.match(html, /f\.spotter = RW_WORKER \? _spotterRender : null;/);
  assert.match(html, /sharedSpotterDrones3D\(\)\.update\(_spotterRender, cam,/);
  assert.match(html, /SpotterDroneSystem\.drawDrones\(ctx, cam, worldToScreen, gameTime, _spotterLag\)/);
  const worker = read('src/render/render.worker.js');
  assert.match(worker, /applySpotterDroneBlock\(sblk, st\.spotterFrame\)/);
});
