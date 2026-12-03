import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const coreSource = readFileSync(new URL('../src/3d/core3d.js', import.meta.url), 'utf8');
const planetSource = readFileSync(new URL('../src/3d/planet3d.assets.js', import.meta.url), 'utf8');
// strojenie księżyców (okresy obrotu, orbity) — src/3d/moonOrbit.js (etap W nowego warpa, 2026-10-25)
// (dane strojenia — src/data/moonBodies.js, re-eksport w moonOrbit.js; zwolnienie skoku gracza przy księżycu czyta je w grze)
const moonOrbitSource = readFileSync(new URL('../src/data/moonBodies.js', import.meta.url), 'utf8');
const planetTslSource = readFileSync(new URL('../src/3d/planet3d.assets.tsl.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const gameSource = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('ring planets render through their own orthographic pass before world and foreground', () => {
  assert.match(coreSource, /const\s+RING_PLANET_RENDER_LAYER\s*=\s*6\s*;/);
  // Port WebGPU: pass sceny = opis dla runnera Core3D (makeScenePass: nazwa,
  // kubełek, warstwa, ortho, czyść kolor, czyść głębię) zamiast RenderPass z addons.
  assert.match(coreSource, /renderPassRingPlanets\s*=\s*makeScenePass\('ringPlanets',\s*'planets',\s*RING_PLANET_RENDER_LAYER,\s*true,\s*false\)/);
  // Runner: kamera ortho albo perspektywa passa z jego warstwą, głębia czyszczona przed passem.
  assert.match(coreSource, /const camera = this\.getPassCamera\(pass\.ortho\);\s*camera\.layers\.set\(pass\.layer\);/);
  // Kamery 3D (free3d): wspólna głębia passów (sharedDepth) — prawdziwe przesłanianie. Głębia czyszczona w passie sceny
  // (loadOp clear, 2026-10-29 — tests/czyszczenieWPassie.test.mjs) albo dawnym renderer.clear (A/B clearInPass = false).
  assert.match(coreSource, /const clearDepth = clearColor \|\| \(pass\.clearDepth === true && !sharedDepth\);/);
  assert.match(coreSource, /else if \(!inPass && clearDepth\) renderer\.clear\(false, true, false\);/);

  const scenePassList = coreSource.match(/_scenePasses\s*=\s*\[([\s\S]*?)\]/)?.[1] || '';
  const ringPassIndex = scenePassList.indexOf('this.renderPassRingPlanets');
  const worldPassIndex = scenePassList.indexOf('this.renderPassOrtho');
  const foregroundPassIndex = scenePassList.indexOf('this.renderPassFg');
  assert.ok(ringPassIndex >= 0, 'ring-planet pass is not part of the scene pass chain');
  assert.ok(worldPassIndex >= 0 && foregroundPassIndex >= 0, 'scene pass chain is missing world/foreground passes');
  assert.ok(ringPassIndex < worldPassIndex, 'ring planets must render below the orthographic world');
  assert.ok(ringPassIndex < foregroundPassIndex, 'ring planets must render below the foreground ring');
});

test('Earth, Mars and Jupiter (ring „Halo”) use physical radius and keep atmosphere in the anchored pass', () => {
  assert.match(planetSource, /RING_PLANET_NAMES\s*=\s*new\s+Set\(\['earth',\s*'mars',\s*'jupiter'\]\)/);
  assert.match(planetSource, /this\.isRingAnchored\s*=\s*RING_PLANET_NAMES\.has\(this\.name\)/);
  assert.match(planetSource, /const\s+scale\s*=\s*anchoredToRing[\s\S]*?resolveRingPlanetWorldRadius\(this\.data\)/);
  // pochylona kamera (`?izo=`) — planety tła też w płaszczyźnie gry (tiltBodies)
  assert.match(planetSource, /anchoredToRing \|\| tiltBodies\s*\?\s*RING_PLANET_VISUAL_Z\s*:\s*-50000/);
  assert.match(planetSource, /if\s*\(this\.isRingAnchored\)\s*\{[\s\S]*?enableRingPlanetLayer\(this\.group\)/);
  assert.match(planetSource, /const\s+visualRadius\s*=\s*RING_PLANET_NAMES\.has\(key\)[\s\S]*?resolveRingPlanetWorldRadius\(planet\)/);
});

test('planet halo has a compact shell and no noisy alpha outside the rim', () => {
  assert.match(planetSource, /HALO_DEFAULTS\s*=\s*Object\.freeze\(\{\s*sizeMul:\s*0\.985/);
  // Port WebGPU (zadanie 05): poświata to graf TSL wspólny dla planet i księżyców (buildAtmosphereGraph
  // w planet3d.assets.tsl.js), wartości per ciało w material.uniforms.
  assert.match(planetSource, /return createPlanetAtmosphereMaterial\(\{/);
  const atmosphereGraph = planetTslSource.slice(planetTslSource.indexOf('function buildAtmosphereGraph()'),
    planetTslSource.indexOf('function buildRingAtmosphereGraph()'));
  assert.ok(atmosphereGraph.includes('fragmentNode'), 'atmosphere graph was not found');
  assert.doesNotMatch(atmosphereGraph, /hash12|fragCoord|screenCoordinate/);
  assert.match(atmosphereGraph, /Discard\(alpha\.lessThanEqual\(0\.001\)\);/);
  // Podstawa potęgi z varyingu ≥ 0 (MSAA ekstrapoluje varyingi poza trójkąt — pow z ujemną podstawą to NaN).
  assert.match(atmosphereGraph, /pow\(max\(vRimMask, 0\.0\), max\(0\.35, U\.power\.mul\(0\.18\)\)\)/);
});

test('anchored planet culling checks both split-screen cameras in game coordinates', () => {
  assert.match(planetSource, /isCircleVisibleInGameCamera/);
  assert.match(planetSource, /const\s+visiblePrimary\s*=\s*isCircleVisibleInGameCamera/);
  assert.match(planetSource, /if\s*\(splitScreen\)\s*\{[\s\S]*?visibleSecondary\s*=\s*isCircleVisibleInGameCamera/);
  assert.match(planetSource, /offScreen\s*=\s*!visiblePrimary\s*&&\s*!visibleSecondary/);
});

test('planet visibility culling uses hysteresis to absorb camera shake at screen edges', () => {
  assert.match(planetSource, /this\._visibilityCulled\s*=\s*false/);
  assert.match(planetSource, /const\s+cullMarginPx\s*=\s*this\._visibilityCulled\s*\?\s*24\s*:\s*72/);
  assert.match(planetSource, /const\s+primaryCullRadius\s*=\s*worldCullRadius\s*\+\s*cullMarginPx/);
  assert.match(planetSource, /const\s+ndcPad\s*=\s*this\._visibilityCulled\s*\?\s*0\.025\s*:\s*0\.08/);
  assert.match(planetSource, /this\._visibilityCulled\s*=\s*offScreen/);
});

test('Earth moon shares the anchored scale and render pass', () => {
  assert.match(planetSource, /this\.isRingAnchored\s*=\s*RING_PLANET_NAMES\.has\(parentKey\)/);
  assert.match(planetSource, /const\s+parentR\s*=\s*this\.isRingAnchored[\s\S]*?resolveRingPlanetWorldRadius\(this\.parentData\)/);
  assert.match(planetSource, /if\s*\(this\.isRingAnchored\)\s*enableRingPlanetLayer\(this\.group\)/);
  // promień bryły z danych (src/data/moonBodies.js — ten sam liczy gra do zwolnienia skoku): planeta z ringiem × 1,
  // planeta tła × PLANET_SIZE_MULTIPLIER
  assert.match(planetSource, /const scale = moonBodyRadius\(this\.tune, parentR, this\.isRingAnchored\);/);
  assert.match(moonOrbitSource, /\(ringAnchored \? 1 : MOON_BACKDROP_MUL\)/);
  assert.match(moonOrbitSource, /export const MOON_BACKDROP_MUL = 4\.5;/);
  assert.match(planetSource, /const PLANET_SIZE_MULTIPLIER = 4\.5;/);
});

test('moons rotate visibly and receive a correctly layered halo', () => {
  assert.match(moonOrbitSource, /spinPeriodSec:\s*72/);
  assert.match(planetSource, /this\.spinSpeed\s*=\s*\(Math\.PI\s*\*\s*2\)\s*\/\s*spinPeriodSec/);
  // Kąt doby w polu (soczewka świata w skoku składa z nim obrót przelotu — worldLens.js).
  assert.match(planetSource, /this\._spinAngle\s*=\s*\(this\._spinAngle\s*\+\s*this\.spinSpeed/);
  assert.match(planetSource, /this\.mesh\.rotation\.set\(0,\s*this\._spinAngle,\s*0\)/);
  assert.match(planetSource, /this\.halo\s*=\s*new\s+THREE\.Mesh/);
  assert.match(planetSource, /enablePlanetHaloLayer\(this\.halo\)/);
  assert.match(planetSource, /this\.halo\.scale\.set\(scale,\s*scale,\s*scale\)/);
  assert.match(planetSource, /this\.halo\.material\.uniforms\.sunPosition\.value\.set/);
});

test('Earth and Mars stations are ring ports in the K-7 hall without offsetting initial player spawn', () => {
  // port ringu „Halo” zastępuje stację orbitalną (haloRingPlanets.computeHaloPortStation)
  assert.match(gameSource, /const\s+ringPort\s*=\s*computeHaloPortStation\(pl\)/);
  assert.match(gameSource, /const\s+orbitRadius\s*=\s*ringPort\s*\?\s*ringPort\.orbitRadius\s*:\s*0/);
  assert.match(gameSource, /ringPort:\s*ringPort\.key,\s*isCollidable:\s*false/);
  assert.match(gameSource, /x:\s*planet\.x\s*\+\s*Math\.cos\(spawnAngle\)\s*\*\s*spawnOrbitRadius/);
  assert.match(gameSource, /y:\s*planet\.y\s*\+\s*Math\.sin\(spawnAngle\)\s*\*\s*spawnOrbitRadius/);
});
