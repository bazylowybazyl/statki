// Uran na grafie lodowych olbrzymów (src/3d/uranAtmosfera.js, lodowyOlbrzym*.js, detalPasow.tsl.js, osPlanety.js): wiatr z obserwacji,
// pasy i czapy, oś 98° względem Słońca, pierścienie w równiku, WGSL w Node (bez GPU), wpięcie w grę i dane wspólne z generatorem mapy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { URAN, UranAtmosfera, uranZonalWind } from '../src/3d/uranAtmosfera.js';
import { AtmosferaNeptuna, NEPTUN } from '../src/3d/neptunAtmosfera.js';
import { LODOWY_CZAPY, LODOWY_DANE, LODOWY_PASY, LODOWY_UNIFORMY, LODOWY_WIRY } from '../src/3d/lodowyOlbrzym.js';
import { createLodowyMaterial } from '../src/3d/lodowyOlbrzym.tsl.js';
import { wpiszCienPierscieni } from '../src/3d/pierscienie/planetaZPierscieniami.js';
import { bazaDysku, pierscienieSwiata, profilPlanety } from '../src/game/pierscienie/uklad.js';
import { krycieW } from '../src/game/pierscienie/profil.js';
import { PIERSCIENIE } from '../src/data/pierscienie.js';
import { URAN_ATMOSFERA as UA } from '../src/data/uranAtmosfera.js';
import { bandIndex } from '../src/3d/gasGiantAtmosphere.js';
import { OSIE_PLANET, osPlanety } from '../src/data/osiePlanet.js';
import { kwaternionOsi } from '../src/3d/osPlanety.js';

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
  const s = URAN.model.segments;
  assert.ok(s.length <= LODOWY_PASY, `${s.length}`);
  assert.equal(s[0].lo, -90); assert.equal(s.at(-1).hi, 90);
  for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i].lo - s[i - 1].hi) < 1e-9);
  assert.ok(UA.vortices.length <= LODOWY_WIRY);
  for (const v of UA.vortices) assert.ok(s[bandIndex(s, v.lat)].plateau, v.id);
  const pas = s[bandIndex(s, UA.poles.north.cap - 1)].omega * 2 * Math.PI, czapa = URAN.model.poleCoreOmega('north');
  assert.ok(Math.abs(czapa / pas - 1) < 0.12, `czapa ${czapa}, pas ${pas}`);
  assert.equal(URAN.nastawy.vortexSpeed * URAN.nastawy.poleSpeed, 1);
  // czapa z danych = czapa grafu, a sztywność (0,6 jądra) obejmuje ją całą
  assert.equal(UA.poles.north.cap, LODOWY_CZAPY.north.cap);
  assert.ok(LODOWY_CZAPY.north.core * 0.6 >= 90 - LODOWY_CZAPY.north.cap);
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

test('graf „lodowy” wspólny z Neptunem: te same węzły, różne dane; detal 3D i cień pierścieni w kodzie, limity karty', () => {
  const u = planeta(UranAtmosfera), n = planeta(AtmosferaNeptuna);
  for (const p of [u, n]) for (const k of [...Object.keys(LODOWY_UNIFORMY), ...Object.values(LODOWY_DANE), 'pierscienTexture']) assert.ok(k in p.uniforms, k);
  const mu = createLodowyMaterial(u.uniforms), mn = createLodowyMaterial(n.uniforms);
  assert.equal(mu.fragmentNode, mn.fragmentNode);
  assert.equal(u.uniforms.uLodCzapy.value.z, 1); assert.equal(n.uniforms.uLodCzapy.value.z, 0);
  assert.ok(u.uniforms.uPasDetal.value.x > 0 && u.uniforms.uLodDetal.value.x === 0 && u.uniforms.uLodChmury.value.w === 0);
  assert.ok(Math.abs(u.uniforms.uLodCzapy.value.x / URAN.model.poleCoreOmega('north') - 1) < 1e-9);
  assert.equal(n.uniforms.uPierscien.value.w, 0);
  const f = buildWGSL(mu);
  assert.ok((f.match(/var<uniform>/g) || []).length <= 12);
  assert.ok((f.match(/var \w+ : texture_/g) || []).length <= 16, 'tekstury na etap');
  // Neptun trzyma pasy pod wysokimi chmurami do 74° N jak dotąd
  assert.equal(NEPTUN.model.segments.at(-1).lo, 74);
});

test('pierścienie: w równiku Urana, z jedną osią w danych; epsilon na 51 149 km najszerszy i najjaśniejszy, reszta cienka i ciemna', () => {
  const w = PIERSCIENIE.uranus, P = pierscienieSwiata('uranus', 4e9, -2e9, 1.01e7, 0, 0), os = osPlanety('uranus', -4e9, -2e9);
  P.n.forEach((v, i) => assert.ok(Math.abs(v - os[i]) < 1e-9, 'biegun dysku = oś planety'));
  assert.ok(Math.abs(bazaDysku(w, 1, 0).n[2] - Math.cos(97.8 * Math.PI / 180)) < 1e-12);
  const p = profilPlanety('uranus'), R = w.promienKm, jasnosc = (km) => { const i = Math.round((km / R - p.od) / (p.dokad - p.od) * p.n - 0.5); return p.krycie[i] * p.barwa[i * 3 + 1]; };
  const eps = w.pasma.at(-1);
  assert.equal(eps[0], 51149);
  for (const [km, szer] of w.pasma.slice(0, -1)) {
    assert.ok(szer < eps[1] && jasnosc(km) > 0, `${km}`);
    assert.ok(jasnosc(eps[0]) > 3 * jasnosc(km), `epsilon jaśniejszy od ${km}`);
  }
  assert.ok(krycieW(p, 44000 / R) < 0.005 && krycieW(p, 49300 / R) < 0.005, 'między pierścieniami prawie pusto');
  assert.ok(P.od > P.R * 1.4 && P.dokad < P.R * 2.05);
  const c = uniformy(); wpiszCienPierscieni(P, c);
  assert.ok(c.uPierscien.value.w > 0.9 && c.pierscienTexture.value.isTexture);
});

test('wpięcie: mapa z generatora, zegar w _spin, generator czyta te same dane', () => {
  const src = read('src/3d/planet3d.assets.js');
  assert.match(src, /if \(name === 'uranus' && maps\?\.atmosphere\) this\.lodowaAtm = new UranAtmosfera\(this, dayTex\);/);
  assert.match(src, /_spin\(dt\) \{[\s\S]*?if \(this\.lodowaAtm\) this\.lodowaAtm\.step\(\);[\s\S]*?\n {4}\}/);
  const m = read('src/3d/planetMaps.js').match(/uranus: \{ day: '([^']+)', atmosphere: true/);
  assert.ok(m && existsSync(new URL(`../public/${m[1]}`, import.meta.url)), m?.[1]);
  assert.match(read('scripts/planety/uran.py'), /'uranAtmosfera\.js'\), 'URAN_ATM'\)/);
});
