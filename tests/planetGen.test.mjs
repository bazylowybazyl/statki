// Generator planet (src/3d/planetGen/): opis z ziarna (determinizm, zmienność strukturalna, zakresy, mgiełka bez
// fioletu), plan map i pamięć, kwantyle prób, grafy wypieku (WGSL w Node bez GPU — wszystkie przejścia, graf raz na
// klucz, bez odwróconych stałych krawędzi smoothstep i bez Math.random), olbrzymy na wspólnym silniku (graf 'genGas'
// raz dla wszystkich planet, tablice per obiekt, rodzaje gry bez zmian), pierścienie.
// node --test tests/planetGen.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { PLANET_GEN_TYPES, PLANET_GEN_TYPE_IDS, isPlanetGenType } from '../src/3d/planetGen/planetGenTypes.js';
import { describePlanet, plannedMaps, plannedBytes, srgb } from '../src/3d/planetGen/planetGenSpec.js';
import { makeRng, rngFor, mix32 } from '../src/3d/planetGen/planetGenRng.js';
import { PlanetGenBaker, weightedQuantiles } from '../src/3d/planetGen/planetGenBaker.js';
import { SOLID_TYPES } from '../src/3d/planetGen/planetGenSolid.tsl.js';
import {
  GEN_GAS_BAND_CAP, GEN_GAS_VORTEX_CAP, GEN_GAS_DATA_KEYS, GEN_GAS_UNIFORM_KEYS, GEN_GAS_GRAPH_MODEL,
  createGenGasEngine, createGenGasSurfaceMaterial, GenGasAtmosphere
} from '../src/3d/planetGen/planetGenGas.js';
import { bakeRingProfile, RING_PROFILE_TEXELS } from '../src/3d/planetGen/planetGenRing.js';
import { planetSurfaceUniforms, ruinUniforms } from '../src/3d/planetGen/planetGenBody.js';
import { createGenSolidSurfaceMaterial, GEN_SOLID_UNIFORM_KEYS } from '../src/3d/planetGen/planetGenSurface.tsl.js';
import { RUIN_CAP } from '../src/3d/planetGen/planetGenRuins.tsl.js';
import { createGenCloudMaterial, GEN_CLOUD_UNIFORM_KEYS } from '../src/3d/planetGen/planetGenClouds.tsl.js';
import { planetCloudUniforms } from '../src/3d/planetGen/planetGenBody.js';
import { createPlanetCloudMaterial } from '../src/3d/planet3d.assets.tsl.js';
import { createPlanetSurfaceMaterial } from '../src/3d/planet3d.assets.tsl.js';
import { PLANET_GRAPH_KEYS, PLANET_TSL_STATS, PLANET_MATERIAL_NAMES } from '../src/3d/planet3d.assets.tsl.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const DIR = 'src/3d/planetGen';
const SOURCES = readdirSync(new URL(`../${DIR}/`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => [f, read(`${DIR}/${f}`)]);
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function buildQuad(material) {
  const quad = new THREE.QuadMesh(material);
  const b = renderer.backend.createNodeBuilder(quad, renderer);
  b.material = material;
  b.scene = new THREE.Scene();
  b.camera = quad.camera;
  b.context.material = material;
  b.build();
  return b.fragmentShader;
}
function buildMesh(material) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), material);
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = material;
  b.build();
  return b.fragmentShader;
}

test('rodzaje: dziesięć identyfikatorów wspólnych z mapą gwiezdną, rodzaj powierzchni / olbrzym', () => {
  assert.deepEqual(PLANET_GEN_TYPE_IDS, ['terran', 'ocean', 'desert', 'rocky', 'ice', 'volcanic', 'barren', 'toxic', 'gas', 'ice_giant']);
  for (const t of PLANET_GEN_TYPES) {
    assert.ok(t.kind === 'solid' || t.kind === 'gas', t.id);
    assert.ok(t.rKm[0] > 0 && t.rKm[1] > t.rKm[0], t.id);
    if (t.kind === 'solid') assert.ok(SOLID_TYPES[t.id], `brak grafów rodzaju ${t.id}`);
  }
  assert.equal(isPlanetGenType('terran'), true);
  assert.equal(isPlanetGenType('earth'), false);
  assert.throws(() => describePlanet({ type: 'earth', seed: 1 }));
});

test('opis z ziarna: deterministyczny, różne ziarna — różna struktura (nie sama barwa)', () => {
  for (const type of PLANET_GEN_TYPE_IDS) {
    const a = describePlanet({ type, seed: 12345 });
    const b = describePlanet({ type, seed: 12345 });
    const strip = (s) => JSON.stringify({ ...s, look: { ...s.look, windAt: undefined } });
    assert.equal(strip(a), strip(b), `${type}: ten sam opis z tego samego ziarna`);
    // zmienność strukturalna: po 24 ziarnach rozrzut parametrów kształtu (nie barw)
    const specs = Array.from({ length: 24 }, (_, i) => describePlanet({ type, seed: mix32(99, i) }));
    const structural = {
      terran: (s) => [s.look.water, s.look.plateFreq, s.look.mountainKm, s.look.temp],
      ocean: (s) => [s.look.water, s.look.chains, s.look.islands],
      desert: (s) => [s.look.erg, s.look.mesa, s.look.style],
      rocky: (s) => [s.look.volcanoes, s.look.canyon > 0, s.look.dichotomyKm],
      ice: (s) => [s.look.style, s.look.lineae, s.look.seas],
      volcanic: (s) => [s.look.style, s.look.paterae],
      barren: (s) => [s.look.style, s.look.basins, s.look.maria],
      toxic: (s) => [s.look.style, s.look.bands],
      gas: (s) => [s.look.rows.length, s.look.vortices.length, !!s.look.ring],
      ice_giant: (s) => [s.look.rows.length, s.look.vortices.length, s.look.palette]
    }[type];
    const keys = new Set(specs.map((s) => JSON.stringify(structural(s))));
    assert.ok(keys.size >= 12, `${type}: za mała zmienność struktury (${keys.size} / 24)`);
  }
});

test('opis: zakresy, podrodzaje, mgiełka nad jasnym suchym gruntem bez błękitu (fiolet)', () => {
  for (let i = 0; i < 40; i++) {
    for (const type of PLANET_GEN_TYPE_IDS) {
      const s = describePlanet({ type, seed: mix32(7, i) });
      assert.ok(s.rKm > 0 && Number.isFinite(s.rKm));
      assert.ok(s.seedOffset.every((v) => v >= 0 && v < 1000), 'przesunięcie dziedziny < 1000 (float32)');
      assert.ok(s.haze.strength >= 0 && s.haze.strength <= 1.1);
      if (type === 'desert' || type === 'rocky') {
        assert.ok(s.haze.color[0] >= s.haze.color[2], `${type}: mgiełka niebieska nad suchym gruntem daje fiolet`);
      }
      if (type === 'terran' || type === 'ocean') {
        assert.ok(s.look.water > 0.5 && s.look.water < 1, 'udział oceanu');
        assert.ok(s.haze.beta[2] / s.haze.beta[0] < 3, 'mgiełka: współczynniki zbyt rozjechane (fiolet na pustyniach)');
      }
      if (s.kind === 'gas') {
        assert.ok(s.look.rows.length >= 6 && s.look.rows.length <= 24, `${type}: ${s.look.rows.length} pasów`);
        assert.ok(s.look.vortices.every((v) => v.a > 0 && v.b > 0 && Math.abs(v.lat) < 80));
        for (let k = 1; k < s.look.rows.length; k++) assert.ok(s.look.rows[k].lo >= s.look.rows[k - 1].lo, 'pasy rosnąco');
      }
    }
  }
});

test('plan map i pamięć: olbrzym — sam dzień; martwa — bez nocy i chmur; układ 8 planet @1024 < 60 MB', () => {
  const gas = describePlanet({ type: 'gas', seed: 1 });
  assert.deepEqual(plannedMaps(gas), { day: true, relief: false, spec: false, night: false, clouds: false });
  const barren = describePlanet({ type: 'barren', seed: 1, night: { cities: 0 } });
  const pb = plannedMaps(barren);
  assert.equal(pb.clouds, false);
  assert.equal(pb.night, false);
  assert.equal(pb.spec, false);
  const terran = describePlanet({ type: 'terran', seed: 3, night: { cities: 0.5 } });
  // morze liczy shader — bez mapy połysku; rzeźba RGBA16F
  assert.equal(plannedMaps(terran).spec, false);
  assert.equal(plannedMaps(terran).relief, true);
  assert.ok(plannedBytes(terran, 2048) < 50 * 1048576);
  const system = ['terran', 'rocky', 'desert', 'gas', 'gas', 'ice_giant', 'ice', 'barren'].map((type, i) => describePlanet({ type, seed: 50 + i }));
  const sum = system.reduce((s, x) => s + plannedBytes(x, 1024), 0);
  assert.ok(sum < 60 * 1048576, `układ @1024: ${(sum / 1048576).toFixed(1)} MB`);
});

test('kwantyle ważone polem (próba kanału w)', () => {
  const v = Float32Array.from([1, 2, 3, 4]);
  const w = Float32Array.from([1, 1, 1, 1]);
  assert.deepEqual(weightedQuantiles(v, w, [0.25, 0.5, 1]), [1, 2, 4]);
  const w2 = Float32Array.from([0, 0, 0, 1]);
  assert.deepEqual(weightedQuantiles(v, w2, [0.5]), [4]);
});

test('losowanie z ziarna: strumienie niezależne, zakresy', () => {
  const a = rngFor(5, 'teren');
  const b = rngFor(5, 'chmury');
  assert.notEqual(a.next(), b.next());
  const r = makeRng(42);
  for (let i = 0; i < 1000; i++) {
    const x = r.next();
    assert.ok(x >= 0 && x < 1);
    const d = r.dir();
    assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-9);
  }
});

test('grafy wypieku: WGSL wszystkich przejść buduje się, graf raz na klucz', DLUGI, () => {
  const baker = new PlanetGenBaker(renderer);
  const keys = [...Object.keys(SOLID_TYPES).flatMap((t) => [`field:${t}`, `day:${t}`]), 'relief', 'spec', 'night', 'clouds', 'gas'];
  for (const k of keys) {
    const g = baker.graph(k);
    assert.equal(baker.graph(k), g, `${k}: drugi raz ten sam graf`);
    const wgsl = buildQuad(g.material);
    assert.ok(wgsl.includes('fn main'), k);
    assert.doesNotMatch(wgsl, /\bNaN\b/);
  }
  for (const t of PLANET_GEN_TYPE_IDS) assert.ok(baker.passesFor(t).length >= 1);
});

test('źródła: tylko TSL, bez Math.random, bez odwróconych stałych krawędzi smoothstep (pułapka 6)', () => {
  for (const [f, src] of SOURCES) {
    const c = code(src);
    assert.doesNotMatch(c, /Math\.random/, `${f}: Math.random (zasada żelazna 9)`);
    assert.doesNotMatch(c, /ShaderMaterial|onBeforeCompile|gl_FragColor|WebGLRenderer|EffectComposer|wgslFn/, `${f}: GLSL / WebGL`);
    for (const m of c.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)) {
      assert.ok(Number(m[1]) < Number(m[2]), `${f}: smoothstep(${m[1]}, ${m[2]}, …) — stałe krawędzie odwrócone`);
    }
  }
});

test('olbrzymy: jeden graf genGas dla wielu planet, dane per obiekt, rodzaje gry bez zmian', () => {
  assert.deepEqual(Object.keys(PLANET_GRAPH_KEYS), ['surface', 'jupiter', 'saturn', 'clouds', 'atmosphere', 'ringAtmosphere', 'sun', 'sunCorona']);
  assert.equal(PLANET_MATERIAL_NAMES.genGas, undefined, 'tablica nazw gry zamrożona — genGas z rejestracji');
  const engines = [11, 12].map((seed) => {
    const spec = describePlanet({ type: 'gas', seed });
    const e = createGenGasEngine(spec);
    assert.ok(e.model.segments.length <= GEN_GAS_BAND_CAP, 'pasów ≤ pojemność');
    return { spec, e };
  });
  const mats = engines.map(({ spec, e }) => {
    const day = new THREE.Texture();
    day.image = { width: 1, height: 1 };
    day.colorSpace = THREE.SRGBColorSpace;
    const U = planetSurfaceUniforms(spec, { day });
    const atm = new GenGasAtmosphere(e, { uniforms: U, isRingAnchored: false, group: { scale: { x: 1 } } }, null);
    assert.equal(U[GEN_GAS_DATA_KEYS.bands].value.length, GEN_GAS_BAND_CAP);
    assert.equal(U[GEN_GAS_DATA_KEYS.vortices].value.length, GEN_GAS_VORTEX_CAP * 3);
    for (const k of Object.keys(GEN_GAS_UNIFORM_KEYS)) assert.ok(U[k]?.value?.isVector4, k);
    atm.sync(1.0, 0.016);
    return createGenGasSurfaceMaterial(U);
  });
  assert.equal(mats[0].fragmentNode, mats[1].fragmentNode, 'te same węzły — jeden program');
  assert.equal(mats[0].name, 'PlanetSurfaceGenGas');
  const before = PLANET_TSL_STATS.builds.genGas;
  const wgsl = buildMesh(mats[0]);
  assert.equal(PLANET_TSL_STATS.builds.genGas - before, 1);
  assert.match(wgsl, /genGasBands/);
  assert.match(wgsl, /genGasVortices/);
  // tablica per obiekt: aktualizacja kopiuje dane planety rysowanej teraz
  const bandsNode = GEN_GAS_GRAPH_MODEL.bandArray();
  const fakeFrame = (m) => ({ material: m });
  bandsNode.update(fakeFrame(mats[0]));
  const first = bandsNode.value.slice(0, 8);
  bandsNode.update(fakeFrame(mats[1]));
  const second = bandsNode.value.slice(0, 8);
  assert.notDeepEqual(Array.from(first), Array.from(second), 'różne planety — różne pasy w buforze');
});

test('pierścienie: profil deterministyczny, przerwy, alfa w zakresie', () => {
  let ring = null;
  for (let s = 1; s < 200 && !ring; s++) ring = describePlanet({ type: 'gas', seed: s }).look.ring;
  assert.ok(ring, 'część olbrzymów ma pierścienie');
  const a = bakeRingProfile(ring);
  const b = bakeRingProfile(ring);
  assert.equal(a.length, RING_PROFILE_TEXELS * 4);
  assert.deepEqual(Array.from(a), Array.from(b));
  let minA = 255;
  for (let i = Math.floor(RING_PROFILE_TEXELS * 0.1); i < RING_PROFILE_TEXELS * 0.9; i++) minA = Math.min(minA, a[i * 4 + 3]);
  assert.ok(minA < 60, 'co najmniej jedna przerwa');
});

test('barwy opisu: sRGB → liniowe', () => {
  const [r, g, b] = srgb('#ffffff');
  assert.ok(Math.abs(r - 1) < 1e-9 && Math.abs(g - 1) < 1e-9 && Math.abs(b - 1) < 1e-9);
  assert.ok(Math.abs(srgb('#808080')[0] - 0.2158) < 1e-3);
});

test('materiał powierzchni generatora (genSolid): WGSL z rzeźbą, cieniem, morzem i ruinami; graf gry bez haka', () => {
  const spec = describePlanet({ type: 'terran', seed: 3 });
  const U = planetSurfaceUniforms(spec, { day: new THREE.Texture() }, { size: 2048 });
  for (const k of Object.keys(GEN_SOLID_UNIFORM_KEYS)) assert.ok(U[k], `brak uniformu ${k}`);
  const wgsl = buildMesh(createGenSolidSurfaceMaterial(U));
  assert.match(wgsl, /fn pgNoised/);
  assert.match(wgsl, /textureSampleLevel/);   // promień cienia po mipmapach rzeźby
  assert.doesNotMatch(wgsl, /NaN/);
  // graf powierzchni gry (Ziemia, Mars…) — hak generatora go nie dotyka
  const game = buildMesh(createPlanetSurfaceMaterial(Object.fromEntries(PLANET_GRAPH_KEYS.surface.map((k) => [k, { value: k.endsWith('Texture') ? null : (k === 'sunPosition' ? new THREE.Vector3() : 0) }]))));
  assert.doesNotMatch(game, /pgNoised/);
  // uniformy: przesadzenie i amplituda detalu z opisu, teksel z rozmiaru mapy
  assert.equal(U.uGsGeo.value.x, spec.rKm);
  assert.ok(Math.abs(U.uGsGeo.value.y - Math.PI / 1024) < 1e-9);
  assert.equal(U.uGsSea.value.x, 1);
  assert.equal(planetSurfaceUniforms(describePlanet({ type: 'rocky', seed: 3 }), { day: null }, { size: 2048 }).uGsSea.value.x, 0);
  // chmury generatora: detal z hakiem, graf chmur gry bez niego
  const CU = planetCloudUniforms(spec, { clouds: new THREE.Texture() }, U);
  for (const k of Object.keys(GEN_CLOUD_UNIFORM_KEYS)) assert.ok(CU[k], `brak uniformu chmur ${k}`);
  assert.match(buildMesh(createGenCloudMaterial(CU)), /fn pgNoised/);
  const gameClouds = buildMesh(createPlanetCloudMaterial(Object.fromEntries(PLANET_GRAPH_KEYS.clouds.map((k) => [k, { value: k.endsWith('Texture') ? null : (k === 'sunPosition' ? new THREE.Vector3() : 0) }]))));
  assert.doesNotMatch(gameClouds, /pgNoised/);
});

test('ruiny: z ziarna (część planet bez ruin), nadpisanie z danych gry, puste miejsca z promieniem 0', () => {
  let none = 0;
  let some = 0;
  for (let s = 1; s <= 200; s++) {
    const r = describePlanet({ type: 'rocky', seed: s }).ruins;
    if (r.length === 0) none++; else some++;
    for (const x of r) {
      assert.ok(x.value > 0 && x.value <= 1 && x.radius > 0.005 && x.radius < 0.05);
      assert.ok(Math.abs(Math.hypot(...x.dir) - 1) < 1e-5);
    }
  }
  assert.ok(none > 20 && some > 100, `bez ruin ${none}, z ruinami ${some}`);
  assert.deepEqual(describePlanet({ type: 'terran', seed: 9 }).ruins, describePlanet({ type: 'terran', seed: 9 }).ruins);
  assert.equal(describePlanet({ type: 'terran', seed: 9, ruins: false }).ruins.length, 0);
  assert.equal(describePlanet({ type: 'terran', seed: 9, ruins: 3 }).ruins.length, 3);
  const given = describePlanet({ type: 'ice', seed: 2, ruins: [{ lat: 10, lon: 20, value: 0.4 }] }).ruins;
  assert.equal(given.length, 1);
  assert.equal(given[0].value, 0.4);
  // olbrzymy — ruiny unoszące się; bieguny z ziarna (cyklony / sześciokąt / mgła — każdy styl występuje)
  const g = describePlanet({ type: 'gas', seed: 4, ruins: 2 }).ruins;
  assert.ok(g.every((x) => x.kind === 1));
  const styles = new Set();
  for (let s = 1; s <= 40; s++) { const L = describePlanet({ type: 'gas', seed: s }).look.polar; styles.add(L.north); styles.add(L.south); }
  assert.deepEqual([...styles].sort(), [0, 1, 2]);
  // puste miejsca: promień 0 (Vector4() ma w = 1 — „ruina” na całą planetę)
  const u = ruinUniforms([{ dir: [0, 1, 0], radius: 0.02, value: 1, seed: 1, kind: 0 }]);
  assert.equal(Object.keys(u).length, RUIN_CAP * 2);
  assert.equal(u.uRuin0.value.w, 0.02);
  for (let i = 1; i < RUIN_CAP; i++) assert.equal(u[`uRuin${i * 2}`].value.w, 0, `miejsce ${i}`);
});

test('prowincje roślinności: zestawy poboczne i barwy kęp z osobnego strumienia, bez zmiany reszty planety', () => {
  const COMMON = ['zielona', 'oliwkowa', 'morska'];
  let withList = 0;
  let exotic = 0;
  const warmAccents = new Set();
  for (let seed = 1; seed <= 120; seed++) {
    const a = describePlanet({ type: 'terran', seed });
    const b = describePlanet({ type: 'terran', seed, provinces: false });
    const pr = a.look.provinces;
    assert.ok(pr && Array.isArray(pr.list) && pr.list.length <= 2, `ziarno ${seed}: 0–2 prowincje`);
    assert.equal(b.look.provinces, undefined, 'provinces: false — opis bez prowincji (dawny wygląd)');
    // reszta wyglądu z ziarna bez zmian (prowincje mają własny strumień losowy)
    const { provinces: _p, ...rest } = a.look;
    assert.deepEqual(rest, b.look, `ziarno ${seed}: prowincje nie ruszają reszty planety`);
    assert.deepEqual(describePlanet({ type: 'terran', seed }).look.provinces, pr, 'ten sam wynik z tego samego ziarna');
    let sum = 0;
    for (const x of pr.list) {
      assert.notEqual(x.vegetation, a.look.vegetation, 'prowincja ma inny zestaw niż dominujący');
      assert.ok(x.share >= 0.05 && x.share <= 0.3, `udział ${x.share}`);
      assert.ok(x.palette.forest.length === 3 && x.accents.warm.length === 3);
      assert.notEqual(x.accents.warmName, pr.accents.warmName, 'kępy prowincji w innej barwie niż w zestawie dominującym');
      if (x.vegetation === 'morska') assert.notEqual(x.accents.warmName, 'morski', 'morski akcent ginie w morskim lesie');
      if (!COMMON.includes(x.vegetation)) exotic++;
      sum += x.share;
    }
    assert.ok(sum <= 0.45, `prowincje razem ${sum} — zestaw dominujący zostaje dominujący`);
    assert.ok(pr.list.length < 2 || pr.list[0].vegetation !== pr.list[1].vegetation);
    assert.ok(pr.freq >= 1 && pr.freq <= 1.7 && pr.offset.every((v) => Math.abs(v) <= 4), 'szum prowincji: skala kontynentów, małe przesunięcie dziedziny');
    if (pr.list.length) withList++;
    warmAccents.add(pr.accents.warmName);
  }
  assert.ok(withList > 80, `większość planet ma prowincje (${withList} / 120)`);
  assert.ok(exotic > 15 && exotic < 90, `egzotyczne prowincje bywają, ale nie wszędzie (${exotic})`);
  assert.ok(warmAccents.size >= 4, `kępy w kilku barwach, nie tylko czerwone (${[...warmAccents].join(', ')})`);
  // roślinność wprost (demo): prowincje dobrane do podanego zestawu; planeta oceaniczna — bez prowincji
  const red = describePlanet({ type: 'terran', seed: 7, vegetation: 'czerwona' });
  assert.equal(red.look.vegetation, 'czerwona');
  assert.ok(red.look.provinces.list.every((x) => x.vegetation !== 'czerwona'));
  assert.equal(describePlanet({ type: 'ocean', seed: 7 }).look.provinces, undefined);
  // opis z gotowym polem `look.provinces` (planeta z pliku) zostaje nietknięty
  const kept = describePlanet({ type: 'terran', seed: 7, look: { provinces: a7() } });
  assert.deepEqual(kept.look.provinces, a7());
  function a7() { return { list: [], accents: null, freq: 1, offset: [0, 0, 0] }; }
});
