// ATMOSFERA PLANET W TRYBIE JEDNEGO ŚWIATA (nowa gra, 2026-12-13 — decyzja użytkownika: atmosfera jak w demach
// planeta-seamless / planeta-zblizenie zamiast poświaty starej gry 2D): powłoka z rozpraszaniem (src/3d/atmosferaPlanet*.js,
// model z dema planeta-zblizenie — `atmosphereScatter` z planetGenShell.tsl.js), dane `src/data/atmosferyPlanet.js`.
// Sprawdza: WGSL obu siatek (Node, bez GPU), jeden graf na wszystkie planety, stan mieszania i głębi, promień jedynej kamery
// gry — perspektywy (z zewnątrz, tuż przy powłoce wobec bliskiej płaszczyzny, od środka; mgiełka powierzchni), dane
// i grubość atmosfery w rozgrywce, wyłączenie dawnej poświaty tylko w trybie jednego świata (bez flagi — jak dotąd).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { Core3D } from '../src/3d/core3d.js';
import { createAtmosferaPlanetyMaterial, atmosferaPlanetyUniformy, grafAtmosferyPlanety, ATM_PROMIEN, ATMOSPHERE_UNIFORM_KEYS } from '../src/3d/atmosferaPlanet.tsl.js';
import { AtmosferaPlanety, ustawKameryAtmosfer } from '../src/3d/atmosferaPlanet.js';
import { ATMOSFERY_PLANET, atmosferaPlanetyDane } from '../src/data/atmosferyPlanet.js';
import { atmosferaPlanety, promienPlanety } from '../src/gra/cialaNiebieskie.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const W = 1600, H = 900;
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function build(object, material, camera) {
  const b = renderer.backend.createNodeBuilder(object, renderer);
  b.material = material;
  b.scene = new THREE.Scene();
  b.camera = camera;
  b.context.material = material;
  b.build();
  return b.fragmentShader;
}
const blisko = (a, b, eps, m = '') => assert.ok(Math.abs(a - b) <= eps, `${m} ${a} ≠ ${b}`);

test('materiał powłoki: WGSL obu siatek w obu kamerach, jeden graf, addytywny bez zapisu głębi', () => {
  const u = atmosferaPlanetyUniformy(ATMOSFERY_PLANET.earth);
  for (const k of Object.keys(ATMOSPHERE_UNIFORM_KEYS)) assert.ok(u[k] && 'value' in u[k], `uniform ${k}`);
  const przod = createAtmosferaPlanetyMaterial(u, 'przod');
  const wnetrze = createAtmosferaPlanetyMaterial(u, 'wnetrze');
  const mars = createAtmosferaPlanetyMaterial(atmosferaPlanetyUniformy(ATMOSFERY_PLANET.mars));
  const g = grafAtmosferyPlanety();
  for (const m of [przod, wnetrze, mars]) {
    assert.equal(m.fragmentNode, g.fragmentNode, 'graf raz na moduł (zasada żelazna 4)');
    assert.equal(m.positionNode, g.positionNode);
    assert.equal(m.depthWrite, false);
    assert.equal(m.depthTest, true);
    assert.equal(m.transparent, true);
    assert.equal(m.blending, THREE.CustomBlending);
    assert.equal(m.blendSrc, THREE.OneFactor);
    assert.equal(m.blendDst, THREE.OneFactor);
  }
  assert.equal(przod.side, THREE.FrontSide);
  assert.ok(przod.polygonOffset && przod.polygonOffsetUnits <= -3 && !przod.polygonOffsetFactor, 'z daleka powłoka wygrywa z gruntem o kilka kroków głębi');
  assert.ok(!wnetrze.polygonOffset);
  assert.equal(wnetrze.side, THREE.BackSide);
  // pułapka 46: wektory zerowane w biegu startują od zer (w kamery to tryb promienia)
  assert.equal(u.uShCam.value.w, 0);
  const sfera = (m) => new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), m);
  for (const cam of [new THREE.PerspectiveCamera()]) {
    for (const m of [przod, wnetrze]) {
      const f = build(sfera(m), m, cam);
      assert.match(f, /for\s*\(/, 'marsz jako pętla');
      assert.equal((f.match(/textureSample/g) || []).length, 1, 'jedyna tekstura to przepuszczalność chmur olbrzyma pod okrętem (przezChmury)');
      assert.doesNotMatch(f, /NaN/);
      assert.ok(f.length < 20000, `WGSL ${f.length} znaków`);
    }
  }
});

test('promień kamery perspektywy (jedna kamera gry): z zewnątrz, tuż przy powłoce (bliska płaszczyzna), od środka', () => {
  const u = zbudujUklad(), e = u.planets.find((p) => p.id === 'earth'), R = promienPlanety(e);
  // powłoka Ziemi w grupie planety (środek w płaszczyźnie gry, skala R, bez obrotu) — jak DirectPlanet
  const grupa = new THREE.Group();
  grupa.position.set(e.x, -e.y, 0);
  grupa.scale.setScalar(R);
  const mgielka = { value: new THREE.Vector3(0.5, 0.7, 1.0) };
  const atm = new AtmosferaPlanety(ATMOSFERY_PLANET.earth, { u: mgielka, mnoznik: 0.6 });
  grupa.add(...atm.siatki);
  grupa.updateMatrixWorld(true);
  const U = atm.uniforms;
  blisko(mgielka.value.z, 0.6, 1e-12, 'mgiełka grafu powierzchni przy powłoce ×0,6');
  const p = new THREE.PerspectiveCamera(50, W / H, 2, 1e6);
  const ustaw = (x, z, near) => { p.near = near; p.position.set(e.x + x, -e.y, z); p.updateMatrixWorld(); ustawKameryAtmosfer(p); };
  // z daleka: pozycja w układzie powłoki (jednostki R), siatka z przodu
  ustaw(3 * R, R, 2);
  assert.equal(U.uShCam.value.w, ATM_PROMIEN.zewnatrz);
  blisko(U.uShCam.value.x, 3, 1e-9); blisko(U.uShCam.value.z, 1, 1e-9);
  assert.ok(atm.przod.visible && !atm.wnetrze.visible);
  // tuż za powłoką (300 j.), ale near 600 (oko 6000 j. od celu): przód powłoki przy kamerze byłby przecięty — od środka
  const Ra = R * (1 + ATMOSFERY_PLANET.earth.grubosc);
  ustaw(Ra + 300, 0, 600);
  assert.equal(U.uShCam.value.w, ATM_PROMIEN.wnetrze);
  assert.ok(!atm.przod.visible && atm.wnetrze.visible);
  blisko(mgielka.value.z, 1.0, 1e-12, 'od środka: pełna mgiełka grafu powierzchni');
  // ta sama odległość, near 2 — z przodu
  ustaw(Ra + 300, 0, 2);
  assert.equal(U.uShCam.value.w, ATM_PROMIEN.zewnatrz);
  blisko(mgielka.value.z, 0.6, 1e-12);
  // w powłoce (500 j. nad powierzchnią)
  ustaw(R + 500, 0, 2);
  assert.equal(U.uShCam.value.w, ATM_PROMIEN.wnetrze);
  assert.ok(!atm.przod.visible && atm.wnetrze.visible);
  // kamera ortho (inne strony) i grupa poza kadrem — obie siatki schowane
  const o = new THREE.OrthographicCamera(); o.updateMatrixWorld(); ustawKameryAtmosfer(o);
  assert.ok(!atm.przod.visible && !atm.wnetrze.visible);
  grupa.visible = false;
  ustaw(3 * R, R, 2);
  assert.ok(!atm.przod.visible && !atm.wnetrze.visible);
  atm.dispose();
});

test('dane atmosfer: liczby dema, grubość w rozgrywce = powłoka obrazu, Merkury bez atmosfery', () => {
  const z = ATMOSFERY_PLANET.earth;
  // Ziemia = dokładnie atmosphereUniforms dema dla terrańskiej z wodą (powłoka 1,07, Hs 0,012, 0,1 + 0,2 · 1, 1,25 · 0,95)
  assert.deepEqual([z.grubosc, z.hs, z.gestosc], [0.07, 0.012, 0.3]);
  blisko(z.sila, 1.25 * 0.95, 0.01);
  assert.deepEqual([...z.beta], [0.2, 0.47, 1.0]);
  for (const [id, a] of Object.entries(ATMOSFERY_PLANET)) {
    assert.equal(Math.max(...a.beta), 1, `${id}: beta z największą składową 1`);
    assert.ok(a.grubosc >= 5 * a.hs, `${id}: powłoka ≥ 5 wysokości skali (powietrze gaśnie przed brzegiem)`);
  }
  const u = zbudujUklad();
  for (const p of u.planets) {
    const d = atmosferaPlanetyDane(p);
    blisko(atmosferaPlanety(p), d ? promienPlanety(p) * d.grubosc : 0, 1e-9, p.id);
  }
  assert.equal(atmosferaPlanetyDane('mercury'), null);
  blisko(atmosferaPlanety(u.planets.find((p) => p.id === 'earth')), 2646, 0.5, 'Ziemia: 0,07 · 37 800');
});

test('wpięcie: dawna poświata tylko poza jednym światem (planet3d.assets.js, core3d.js)', () => {
  const pl = read('src/3d/planet3d.assets.js');
  // jeden świat: powłoka zamiast dysku limbu i powłoki halo; bez flagi — dawna ścieżka (createRingAtmosphere / halo)
  assert.match(pl, /if \(jedenSwiatOn\(\)\) \{\n\s+this\.atmosphere = null;\n\s+if \(atmDane\) \{\n\s+this\._atmGry = new AtmosferaPlanety\(atmDane, \{ u: this\.uniforms\.uHazeColor, mnoznik: ATM_HAZE_Z_POWLOKA \}\);/);
  assert.match(pl, /\} else if \(this\.isRingAnchored\) \{\n\s+\/\/ Ziemia i Mars \(pass ortho\): poświata limbu z modelu atmosfery, jak w tle menu\.\n\s+const ringAtm = createRingAtmosphere\(name/);
  assert.match(pl, /if \(this\._atmGry\) this\.group\.add\(\.\.\.this\._atmGry\.siatki\);/, 'powłoka po warstwach grupy (zostaje na warstwie 0)');
  assert.match(pl, /markPlanetLayersActive\(anchoredToRing, !jedenSwiatOn\(\)\)/);
  const core = read('src/3d/core3d.js');
  assert.match(core, /layerActivity\.halo !== false && this\.jedenSwiat !== true && this\.planetHaloTarget/, 'pre-pass halo wyłączony w jednym świecie');
  // quad halo: bez flagi jak dotąd, z flagą — pominięty (także w wolnej kamerze, gdzie wszystkie warstwy są „aktywne”)
  const quad = { quad: true };
  const ma = (jeden, halo) => Core3D._scenePassHasContent.call({ ...Core3D, planetHaloPass: quad, jedenSwiat: jeden }, quad, { halo });
  assert.equal(ma(false, true), true);
  assert.equal(ma(false, false), false);
  assert.equal(ma(true, true), false);
});
