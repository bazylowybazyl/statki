// Hak ringu `setCityHide` (demo `dema/ring-miasto.html` — zabudowa city buildera na wycinku habitatu Ziemi): łuki bez dawnych
// budynków miasta. Dobrowolny: bez wywołania wybór kawałków miasta jak dawniej (ta sama lista, ta sama kolejność), z łukiem —
// żaden wybrany kawałek nie wchodzi w łuk, reszta bez zmian; null przywraca dawny wybór. Shadery ringu hak omija (CPU).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createHaloRingLayout } from '../src/3d/haloRing/haloRingLayout.js';
import { HaloCityChunkSet } from '../src/3d/haloRing/haloRingCity.js';
import { HALO_TAU } from '../src/3d/haloRing/haloRingConfig.js';
import { RING_PLANET_WORLD_RADII } from '../src/3d/ringScale.js';
import { HALO_RING_PLANETS } from '../src/game/haloRingPlanets.js';

const L = createHaloRingLayout({ planetRadius: RING_PLANET_WORLD_RADII.earth, seed: HALO_RING_PLANETS.earth.seed, profile: 'earth' });

// kamera nad podłogą w sektorze z miastem (ogród albo szkło)
function camOverCity() {
  const sec = L.sectors.find((s) => s.type === 'garden' || s.type === 'glass');
  const th = sec.centerAngle;
  const r = L.radii.floorMid + 2500;
  return { th, cam: new THREE.Vector3(r * Math.cos(th), r * Math.sin(th), 600) };
}
const mkSet = () => new HaloCityChunkSet({ layout: L, cls: 'garden', blocksPerChunk: 4, blocks: Math.round(L.circumference / 140), maxChunks: 96 });
const pick = (set, cam) => { const n = set.select(null, cam, 1 / 1400, 1); return Array.from(set.sel.subarray(0, n)); };

test('bez setHide wybór kawałków jak dawniej; null po łuku wraca do dawnego', () => {
  const { th, cam } = camOverCity();
  const a = mkSet();
  const b = mkSet();
  const base = pick(a, cam);
  assert.ok(base.length > 10, `kawałków w kadrze: ${base.length}`);
  b.setHide([{ theta0: th - 0.05, theta1: th + 0.05 }]);
  const hidden = pick(b, cam);
  assert.ok(hidden.length < base.length);
  b.setHide(null);
  assert.equal(b.hide, null);
  assert.deepEqual(pick(b, cam), base);
});

test('z łukiem żaden wybrany kawałek nie wchodzi w łuk, reszta jak dawniej', () => {
  const { th, cam } = camOverCity();
  const a = mkSet();
  const base = pick(a, cam);
  const arc = { theta0: th - 0.04, theta1: th + 0.06 };
  a.setHide([arc]);
  const got = pick(a, cam);
  const mid = (arc.theta0 + arc.theta1) / 2;
  const half = (arc.theta1 - arc.theta0) / 2;
  const inArc = (c) => {
    let d = (c + 0.5) * a.chunkAngle - mid;
    d -= HALO_TAU * Math.round(d / HALO_TAU);
    return Math.abs(d) < half + a.chunkAngle * 0.5;
  };
  for (const c of got) assert.ok(!inArc(c), `kawałek ${c} w łuku`);
  assert.deepEqual(got, base.filter((c) => !inArc(c)).slice(0, got.length));
  // bufor instancji przepisany (numery bloków wybranych kawałków)
  for (let i = 0; i < got.length; i++) assert.equal(a.data[i], got[i] * a.blocksPerChunk);
});
