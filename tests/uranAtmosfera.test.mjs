// Żywa atmosfera Urana (src/3d/uranAtmosfera.js, detalPasow.tsl.js, tempoPasow.js, osPlanety.js): wiatr z obserwacji, pasy i czapy,
// oś 98° względem Słońca, tempo z wysokości, WGSL budowany w Node (bez GPU), wpięcie w grę i dane wspólne z generatorem mapy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { URAN_MODEL, URAN_BAND_CAP, URAN_VORTEX_CAP, URAN_ATM_TUNE, UranAtmosfera, uranZonalWind } from '../src/3d/uranAtmosfera.js';
import { URAN_UNIFORM_KEYS } from '../src/3d/uranAtmosfera.tsl.js';
import { URAN_ATMOSFERA as UA } from '../src/data/uranAtmosfera.js';
import { bandIndex } from '../src/3d/gasGiantAtmosphere.js';
import { tempoZWysokosci } from '../src/3d/tempoPasow.js';
import { OSIE_PLANET, osPlanety } from '../src/data/osiePlanet.js';
import { kwaternionOsi } from '../src/3d/osPlanety.js';
import { PLANET_GRAPH_KEYS, PLANET_MATERIAL_NAMES, createSaturnSurfaceMaterial, createUranusSurfaceMaterial } from '../src/3d/planet3d.assets.tsl.js';
import { SaturnAtmosphere } from '../src/3d/saturnAtmosphere.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function buildWGSL(material) {
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), material), renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material;
  b.build();
  return b.fragmentShader;
}
const tex = (cs = THREE.NoColorSpace) => { const t = new THREE.Texture(); t.image = { width: 1, height: 1 }; t.colorSpace = cs; return t; };
const V3 = (...a) => new THREE.Vector3(...a);
const uniformy = () => ({
  uPlanetBloom: { value: 0.2 }, dayTexture: { value: tex(THREE.SRGBColorSpace) }, nightTexture: { value: null }, specularTexture: { value: tex() },
  normalTexture: { value: tex() }, sunPosition: { value: V3() }, hasNightTexture: { value: 0 }, uBrightness: { value: 1 }, uSpecular: { value: 0 },
  uSunIntensity: { value: 1 }, uHazeStrength: { value: 0.3 }, uHazeColor: { value: V3(0.6, 0.86, 0.9) }, uHazeBeta: { value: V3(0.13, 0.08, 0.06) },
  uRingShadowStrength: { value: 0 }, uRingShadowRadius: { value: 0 }, uRingShadowReach: { value: 1 }, uRingShadowCenter: { value: new THREE.Vector2() },
  uSunShadowRecv: { value: 0 }, uPitMode: { value: 0 }, uBite: { value: new THREE.Vector4() }
});
const planeta = (Klasa, uniforms = uniformy()) => {
  const p = { uniforms, group: { scale: { x: 1e7 }, position: V3() }, isRingAnchored: false };
  p.atm = new Klasa(p, uniforms.dayTexture.value);
  return p;
};

test('wiatr z obserwacji: na równiku pod obrót, szczyt ok. 260 m/s przy 56° N, zero na biegunach', () => {
  assert.equal(UA.wind.length, 180 / UA.windStepDeg + 1);
  assert.ok(uranZonalWind(0) < -30 && uranZonalWind(0) > -60);
  assert.ok(uranZonalWind(56) > 250 && uranZonalWind(56) < 265);
  assert.equal(uranZonalWind(90), 0); assert.equal(uranZonalWind(-90), 0);
  // czapa 65–85° N obraca się jak ciało sztywne: 4,08°/h
  for (let f = 66; f <= 84; f += 3) {
    const naH = uranZonalWind(f) * 3600 / (UA.radiusEqKm * 1000 * Math.cos(f * Math.PI / 180)) * 180 / Math.PI;
    assert.ok(Math.abs(naH - 4.08) < 0.25, `${f}°: ${naH.toFixed(2)}°/h`);
  }
});

test('pasy: ciągłe od bieguna do bieguna, mieszczą się w buforze, wiry w pasach o stałej prędkości, czapa jedzie z pasem obok', () => {
  const s = URAN_MODEL.segments;
  assert.ok(s.length <= URAN_BAND_CAP, `${s.length}`);
  assert.equal(s[0].lo, -90); assert.equal(s.at(-1).hi, 90);
  for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i].lo - s[i - 1].hi) < 1e-9);
  assert.ok(UA.vortices.length <= URAN_VORTEX_CAP);
  for (const v of UA.vortices) assert.ok(s[bandIndex(s, v.lat)].plateau, v.id);
  const pas = s[bandIndex(s, UA.poles.north.cap - 1)].omega * 2 * Math.PI, czapa = URAN_MODEL.poleCoreOmega('north');
  assert.ok(Math.abs(czapa / pas - 1) < 0.12, `czapa ${czapa}, pas ${pas}`);
  assert.equal(URAN_ATM_TUNE.vortexSpeed * URAN_ATM_TUNE.poleSpeed, 1);
});

test('oś 98°: leży prawie w płaszczyźnie gry, czapa płn. oświetlona, obraz z dolotu ten sam dla każdego miejsca na orbicie', () => {
  const u = OSIE_PLANET.uranus, q = new THREE.Quaternion();
  for (let k = 0; k < 12; k++) {
    const a = k * 0.55, sx = Math.cos(a) * 3e9, sy = Math.sin(a) * 3e9, os = osPlanety('uranus', sx, sy);
    assert.ok(Math.abs(Math.hypot(...os) - 1) < 1e-12);
    assert.ok(Math.abs(os[2] - Math.cos(97.8 * Math.PI / 180)) < 1e-12 && os[2] < 0);
    const doSlonca = os[0] * Math.cos(a) + os[1] * Math.sin(a);
    assert.ok(Math.abs(doSlonca - Math.cos(u.odSlonca * Math.PI / 180) * Math.sin(97.8 * Math.PI / 180)) < 1e-9);
    assert.ok(doSlonca > 0.4 && doSlonca < 0.75);
    // biegun mapy (v = 1, +Y kuli) trafia w oś niezależnie od doby
    const b = V3(0, 1, 0).applyQuaternion(kwaternionOsi('uranus', sx, sy, 1.7 * k, q));
    assert.ok(b.distanceTo(V3(...os)) < 1e-6);
  }
  assert.equal(osPlanety('jupiter', 1, 0), null);
});

test('tempo: pełne z daleka, przy chmurach maleje z wysokością, bez pozycji kamery 1', () => {
  const s = V3(1e9, 0, 0), R = 1e7, z = (h) => tempoZWysokosci({ position: V3(1e9 + R * (1 + h), 0, 0) }, s, R);
  assert.equal(z(5), 1);
  assert.ok(z(0.07) < 0.06 && z(0.07) > 0.03);
  assert.ok(z(0) > 0 && z(0.001) <= z(0.01));
  assert.equal(tempoZWysokosci({ zoom: 2 }, s, R), 1); assert.equal(tempoZWysokosci(null, s, R), 1);
});

test('WGSL: detal tylko u Urana, bufory w limicie, próbki mapy z gradientem, Saturn bez zmian w kluczach', () => {
  const p = planeta(UranAtmosfera);
  for (const k of PLANET_GRAPH_KEYS.uranus) assert.ok(k in p.uniforms, k);
  assert.deepEqual(Object.keys(URAN_UNIFORM_KEYS).filter((k) => !(k in URAN_MODEL.uniformKeys)), ['uPasDetal', 'uPasDetalB']);
  const m = createUranusSurfaceMaterial(p.uniforms), f = buildWGSL(m);
  assert.equal(m.name, PLANET_MATERIAL_NAMES.uranus);
  assert.match(f, /uranPasy/); assert.match(f, /uranWiry/);
  assert.ok((f.match(/var<uniform>/g) || []).length <= 4);
  assert.equal([...f.matchAll(/textureSampleGrad\(/g)].length, 24);   // Saturn 12, tu druga próbka ku Słońcu (rzeźba)
  const main = f.slice(f.indexOf('fn main'));
  const l = main.match(/(\w+) = vPasLocal;/)[1];
  assert.ok(main.indexOf(`dpdx( ${l} )`) > 0 && main.indexOf(`dpdx( ${l} )`) < main.indexOf('for ('), 'pochodne przed pętlami');
  const s = planeta(SaturnAtmosphere), g = buildWGSL(createSaturnSurfaceMaterial(s.uniforms));
  assert.doesNotMatch(g, /uPasDetal|vPasLocal|uran/);
});

test('wpięcie: mapa z generatora, zegar w _spin, generator czyta te same dane', () => {
  const src = read('src/3d/planet3d.assets.js');
  assert.match(src, /if \(name === 'uranus' && maps\?\.atmosphere\) this\.uranAtm = new UranAtmosfera\(this, dayTex\);/);
  assert.match(src, /_spin\(dt\) \{[\s\S]*?if \(this\.uranAtm\) this\.uranAtm\.step\(\);[\s\S]*?\n {4}\}/);
  const m = read('src/3d/planetMaps.js').match(/uranus: \{ day: '([^']+)', atmosphere: true/);
  assert.ok(m && existsSync(new URL(`../public/${m[1]}`, import.meta.url)), m?.[1]);
  assert.match(read('scripts/planety/uran.py'), /'uranAtmosfera\.js'\), 'URAN_ATM'\)/);
});
