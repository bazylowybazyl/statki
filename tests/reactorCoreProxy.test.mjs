// Rdzenie kadłubów ruchu v2 bez markera (TRAFFIC_AUTO_CORE_MARKERS = autoReactorMarker na prawdziwym kadłubie — czyta je
// scripts/lampy-pokladowe.mjs) i cień SDF proxy. Obudowy rdzenia na proxy nie ma od 2026-12-03 (ruch cywilny tylko w 3D:
// proxy rysuje model, jak NPC z modelem — maszynownia w modelu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import * as THREE from 'three';
globalThis.window ??= globalThis;
const { Core3D } = await import('../src/3d/core3d.js');
const { ShipProxyBatch3D } = await import('../src/3d/shipProxyBatch3D.js');
const { resolveReactorKind } = await import('../src/3d/reactor3D.js');
const { TRAFFIC_HULLS } = await import('../src/data/trafficHulls.js');
const { REACTOR_CORE_MARKERS, TRAFFIC_AUTO_CORE_MARKERS, trafficCoreMarker } = await import('../src/data/reactorCores.js');
const { getHullRenderSize } = await import('../src/data/ships.js');
const { readPng } = await import('../scripts/webgpu/png.mjs');
const { resizeBox } = await import('./helpers/reactorHulls.mjs');
const { HullBodies } = await import('../src/game/hullBodies.js');
const { attachReactorCores, reactorCoreFrame } = await import('../src/game/reactorCore.js');
const { trafficHullsWithAutoCore, autoCoreMarkerFor } = await import('../scripts/rdzenie-auto-ruchu.mjs');
const { applyTrafficBlock, packTrafficBlock, TRAFFIC_BLOCK } = await import('../src/render/blocks/trafficBlock.js');

test('rdzenie z automatu kadłubów ruchu bez markera: tabela = autoReactorMarker na prawdziwym kadłubie', () => {
  const ids = trafficHullsWithAutoCore();
  assert.deepEqual(Object.keys(TRAFFIC_AUTO_CORE_MARKERS).sort(), [...ids].sort(), 'tabela = kadłuby bez markera');
  for (const id of ids) {
    const m = autoCoreMarkerFor(id);
    const t = TRAFFIC_AUTO_CORE_MARKERS[id];
    assert.ok(m, `${id}: automat`);
    for (const k of ['x', 'y', 'r']) assert.ok(Math.abs(m[k] - t[k]) < 0.02, `${id}.${k}: tabela ${t[k]}, automat ${m[k]} — node scripts/rdzenie-auto-ruchu.mjs`);
  }
  for (const id of Object.keys(TRAFFIC_HULLS)) assert.ok(trafficCoreMarker(id), `${id}: marker rdzenia proxy`);
});

// Atrapa Core3D bez GPU (jak tests/shipProxyBatch3D.test.mjs).
Core3D.scene = new THREE.Scene();
Core3D.isInitialized = true;
Core3D.width = 1920;
Core3D.height = 1080;
ShipProxyBatch3D.setImageResolver((hullId) => ({ width: 64, height: 32, hullId }));

function npcCore(id, pose) {
  const img = readPng(fileURLToPath(TRAFFIC_HULLS[id].sprite));
  const size = getHullRenderSize(id, img.width, img.height);
  const e = { x: pose.x, y: pose.y, vx: 0, vy: 0, angle: pose.angle, angVel: 0, mass: 1e4, hp: 1000, maxHp: 1000, type: id, shipFrame: id };
  HullBodies.createHull(e, resizeBox(img, size.w, size.h), {
    visualImage: { naturalWidth: img.width, naturalHeight: img.height, width: img.width, height: img.height }
  });
  const marker = REACTOR_CORE_MARKERS[id] || [TRAFFIC_AUTO_CORE_MARKERS[id]];
  const [core] = attachReactorCores(e, marker, { pngWidth: img.width, pngHeight: img.height });
  return { e, core };
}

test('cień SDF proxy: kandydat okludera w zasięgu kadru + 30 tys. j. (także tuż poza kadrem), bez drobnicy', () => {
  const cam = { x: 0, y: 0, zoom: 0.5 };
  // pierwsza klatka tworzy rodzaj (obraz z resolvera), druga ma już kandydata cienia
  ShipProxyBatch3D.update([{ courseId: 41, hullId: 'container_ship', x: 0, y: 0, angle: 0 }], 1, cam);
  ShipProxyBatch3D.update([{ courseId: 41, hullId: 'container_ship', x: 0, y: 0, angle: 0 }], 1, cam);
  assert.equal(ShipProxyBatch3D.stats.shadows, 1);
  // poza kadrem (bez rysunku), ale w zasięgu cienia
  ShipProxyBatch3D.update([{ courseId: 41, hullId: 'container_ship', x: 9000, y: 0, angle: 0 }], 1, cam);
  assert.equal(ShipProxyBatch3D.stats.drawn, 0);
  assert.equal(ShipProxyBatch3D.stats.shadows, 1);
  ShipProxyBatch3D.update([{ courseId: 41, hullId: 'container_ship', x: 200000, y: 0, angle: 0 }], 1, cam);
  assert.equal(ShipProxyBatch3D.stats.shadows, 0);
  const src = readFileSync(new URL('../src/3d/hexShips3D.js', import.meta.url), 'utf8');
  assert.match(src, /packHullShaftOccluder\(shaftOccluderScratch, 0, c\.ex, c\.ey, -c\.proxy\.angle, 1, 1, occ\.layout, occ\.layer, strength\)/);
});
