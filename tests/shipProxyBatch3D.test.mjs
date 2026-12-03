// Proxy statków ruchu v2 (src/3d/shipProxyBatch3D.js). Od 2026-12-03 ruch cywilny tylko w 3D: każdy kadłub ruchu rysuje
// model z Blendera (rekordy ProxyModelFrame — partia proxyModelBatch3D.js), kwadów ze sprite'em nie ma. Tu: rekordy modeli
// (poza, interpolacja, przycinanie), widoki lamp i ich budżet, dysze MAIN, pick, model w drodze bez obrazu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import * as THREE from 'three';
import { Core3D } from '../src/3d/core3d.js';
import { ShipProxyBatch3D } from '../src/3d/shipProxyBatch3D.js';
import { ProxyModelFrame } from '../src/3d/proxyModelFrame.js';
import { TRAFFIC_HULLS, trafficHullRenderSize } from '../src/data/trafficHulls.js';
import { mainExhaustPaletteIndex } from '../src/data/engineFx.js';
import { registerShipGlb, resetShipGlbs, loadShipGlbs, SHIP_GLB_MODELS } from '../src/3d/ships3d/ships/shipGlb.js';

const source = readFileSync(new URL('../src/3d/shipProxyBatch3D.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('moduł proxy: bez kwadów ze sprite\'em, bez GLSL i API WebGL; pozy względem początku przy kamerze', () => {
  assert.doesNotMatch(source, /new THREE\.ShaderMaterial|sunShadowMaskGLSL|gl_Position|WebGLRenderer|setUsage\(/);
  assert.doesNotMatch(source, /shipProxyBatch3D\.tsl|acquireProxyHullLook|PlaneGeometry|proxyModele/, 'ścieżka 2D usunięta');
  assert.match(source, /sceneOriginNearCamera\(origin, camera\)/);
});

// Atrapa Core3D bez GPU: scena three, rozmiar widoku, obrazek {width, height}; modele „wczytane” (dane atrapy).
Core3D.scene = new THREE.Scene();
Core3D.isInitialized = true;
Core3D.width = 1920;
Core3D.height = 1080;
ShipProxyBatch3D.setImageResolver((hullId) => ({ width: 64, height: 32, hullId }));
const fakeData = { position: new Float32Array(9), normal: new Float32Array(9), uv: new Float32Array(6), mat: new Float32Array(3),
  cargo: new Float32Array(3), index: new Uint16Array([0, 1, 2]), vertexCount: 3, triangleCount: 1, unknownMaterials: [],
  bounds: { min: [0, 0, 0], max: [1, 1, 1] } };
const loadModels = () => { resetShipGlbs(); for (const id of Object.keys(SHIP_GLB_MODELS)) registerShipGlb(id, fakeData); };
// moduł modeli rusza wczytywanie plików przy imporcie (w Node fetch pada) — najpierw koniec tej próby, potem atrapy
await loadShipGlbs().catch(() => {});
loadModels();

const cam = { x: 7_080_000, y: 6_290_000, zoom: 0.5 };
function actor(o) {
  return { courseId: o.id, unitClass: o.cls, hullId: o.hull, x: o.x, y: o.y, angle: o.angle ?? 0,
    prevX: o.px ?? o.x, prevY: o.py ?? o.y, prevAngle: o.pa ?? o.angle ?? 0,
    vx: o.vx ?? 0, vy: o.vy ?? 0, speed: o.speed ?? 0, throttle: o.throttle ?? 0, mode: o.mode, empty: o.empty };
}
const recs = () => ProxyModelFrame.list.slice(0, ProxyModelFrame.count);

test('rekord modelu: kadłub z klasy kursu, poza w świecie gry, malowanie, pusty przebieg', () => {
  const a = actor({ id: 'haul-00001', cls: 'freighter-medium', x: cam.x + 100, y: cam.y - 50, angle: 0.5, empty: true });
  ShipProxyBatch3D.update([a], 1, cam);
  const [r] = recs();
  assert.equal(ProxyModelFrame.count, 1);
  assert.equal(r.modelId, 'container_ship', 'klasa kursu → kadłub → model pod id kadłuba');
  assert.deepEqual([r.x, r.y, r.angle], [cam.x + 100, cam.y - 50, 0.5]);
  assert.equal(r.paint, 'tn');
  assert.equal(r.empty, true);
  assert.equal(ShipProxyBatch3D.stats.models, 1);
});

test('interpolacja między krokami bańki (alpha) i przycinanie do kadru', () => {
  const a = actor({ id: 'haul-00002', hull: 'container_ship', x: cam.x + 100, y: cam.y, px: cam.x, py: cam.y, angle: 0.4, pa: 0 });
  const far = actor({ id: 'haul-00003', hull: 'container_ship', x: cam.x + 1e6, y: cam.y });
  ShipProxyBatch3D.update([a, far], 0.25, cam);
  const [r] = recs();
  assert.ok(Math.abs(r.x - (cam.x + 25)) < 1e-6, `x = prev + 0,25 · Δ, jest ${r.x - cam.x}`);
  assert.ok(Math.abs(r.angle - 0.1) < 1e-6, 'kąt interpolowany');
  assert.equal(ShipProxyBatch3D.stats.drawn, 1);
  assert.equal(ShipProxyBatch3D.stats.culled, 1);
});

test('rekord stały na kurs (histereza LOD); model w drodze — bez obrazu; krycie < 0,5 — bez modelu', () => {
  const a = actor({ id: 'haul-00004', hull: 'tanker', x: cam.x, y: cam.y });
  ShipProxyBatch3D.update([a], 1, cam);
  const r0 = recs()[0];
  ShipProxyBatch3D.update([a], 1, cam);
  assert.equal(recs()[0], r0, 'ten sam obiekt rekordu');
  ShipProxyBatch3D.update([{ ...a, proxyOpacity: 0.3 }], 1, cam);
  assert.equal(ProxyModelFrame.count, 0);
  resetShipGlbs();
  ShipProxyBatch3D.update([a], 1, cam);
  assert.equal(ProxyModelFrame.count, 0);
  assert.equal(ShipProxyBatch3D.stats.waitingModel, 1, 'plik w drodze — proxy czeka');
  loadModels();
});

test('lampy pozycyjne: widoki z bloku lamp kadłuba; z daleka bez billboardów', () => {
  const near = { x: cam.x, y: cam.y, zoom: 0.5 };
  const destroyer = actor({ id: 'haul-00050', hull: 'terran_destroyer', x: near.x, y: near.y });
  const freighter = actor({ id: 'haul-00051', hull: 'container_ship', x: near.x + 1200, y: near.y });
  ShipProxyBatch3D.update([destroyer, freighter], 1, near);
  assert.equal(ShipProxyBatch3D.stats.lights, 2, 'widoki lamp pozycyjnych (billboardy) — niszczyciel i frachtowiec');
  ShipProxyBatch3D.update([destroyer], 1, { ...near, zoom: 0.003 });
  assert.equal(ShipProxyBatch3D.stats.lights, 0);
});

test('budżet lamp proxy w puli billboardów: przy nadmiarze zostają kadłuby największe na ekranie', () => {
  const near = { x: cam.x, y: cam.y, zoom: 0.5 };
  // 100 promów × 6 lamp > budżet; jeden duży (ciężki frachtowiec) musi zostać.
  const list = [];
  for (let i = 0; i < 100; i++) list.push(actor({ id: `haul-3${i}`, hull: 'inter_station_shuttle', x: near.x + (i % 10) * 130 - 600, y: near.y + Math.floor(i / 10) * 70 - 350 }));
  list.push(actor({ id: 'haul-39999', hull: 'heavy_freighter', x: near.x, y: near.y }));
  ShipProxyBatch3D.update(list, 1, near);
  const kept = ShipProxyBatch3D.stats.lights;
  assert.ok(kept * 6 <= 384 && kept > 0, `widoków lamp ${kept}`);
  assert.equal(ShipProxyBatch3D.stats.lightsDropped, 101 - kept);
});

test('dysze: widok encji z układem MAIN kadłuba (dysze modelu), postój bez dysz, budżet na flotę', () => {
  const moving = actor({ id: 'haul-00020', cls: 'raider', x: cam.x, y: cam.y, speed: 300, vx: 300, throttle: 0.5 });
  const docked = actor({ id: 'haul-00021', cls: 'freighter-medium', x: cam.x + 400, y: cam.y });
  ShipProxyBatch3D.update([moving, docked], 1, cam);
  const views = ShipProxyBatch3D.engineEntities;
  assert.equal(views.length, 1, 'stojący przy stanowisku nie odpala dysz');
  const view = views[0];
  const { w, h } = trafficHullRenderSize('pirate_raider');
  const [pw, ph] = TRAFFIC_HULLS.pirate_raider.png;
  const marker = TRAFFIC_HULLS.pirate_raider.main[0];
  assert.equal(view.visual.mainThrusters.length, TRAFFIC_HULLS.pirate_raider.main.length);
  assert.ok(Math.abs(view.visual.mainThrusters[0].offset.x - marker[0] * w / pw) < 1e-9);
  assert.ok(Math.abs(view.visual.mainThrusters[0].offset.y - marker[1] * h / ph) < 1e-9);
  assert.equal(view.visual.engineFx.mainPaletteIndex, mainExhaustPaletteIndex('rakieta'), 'piraci: paleta rakiety');
  assert.equal(view.proxyModelId, 'pirate_raider', 'struga z osi dysz modelu');
  assert.equal(view.thrusterInput.main, 0.5);

  // Ta sama encja w następnej klatce = ten sam obiekt widoku (stan strug EngineVfxSystem).
  ShipProxyBatch3D.update([moving], 1, cam);
  assert.equal(ShipProxyBatch3D.engineEntities[0], view);

  const fleet = [];
  for (let i = 0; i < 80; i++) fleet.push(actor({ id: `haul-2${i}`, cls: 'tug', x: cam.x + (i % 10) * 200, y: cam.y + Math.floor(i / 10) * 150, speed: 200, throttle: 1 }));
  ShipProxyBatch3D.update(fleet, 1, cam);
  assert.equal(ShipProxyBatch3D.engineEntities.length, 48, 'pula strug MAIN jest wspólna — proxy mają limit');

  // Warp bańki: dopalacz MAIN, nie plazma (pula WARP_PLUME_CAP zostaje dla gracza).
  const warp = actor({ id: 'haul-00030', cls: 'freighter-large', x: cam.x, y: cam.y, speed: 5700, throttle: 0, mode: 'warp' });
  ShipProxyBatch3D.update([warp], 1, cam);
  assert.equal(ShipProxyBatch3D.engineEntities[0].__editorBoost, true);
});

test('pickAt: proxy pod punktem świata z ostatniej klatki', () => {
  const a = actor({ id: 'haul-00040', hull: 'container_ship', x: cam.x + 500, y: cam.y + 200 });
  ShipProxyBatch3D.update([a], 1, cam);
  assert.equal(ShipProxyBatch3D.pickAt(cam.x + 510, cam.y + 205), a);
  assert.equal(ShipProxyBatch3D.pickAt(cam.x - 5000, cam.y), null);
});
