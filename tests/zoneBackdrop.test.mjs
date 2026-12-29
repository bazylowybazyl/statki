// Tło strefy międzygwiezdnej — warianty `?tlo=a | b | c | stare` (src/3d/sector/zoneBackdrop.js): adres, budowa WGSL
// materiału `Strefa:tlo` w Node bez GPU, „stare” = dawny graf, ten sam graf = ten sam kod, koszt fragmentu, nastawy
// („nic w tle nie wygląda jak układ”), klej w zoneView.js i szew modułu renderu. Asercje relacyjne — nastawy będą strojone.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { generateSector, createFleets } from '../src/game/sector/index.js';
import { ZoneImage, PARALLAX_LAYERS } from '../src/3d/sector/zoneImage.js';
import {
  ZONE_BACKDROPS, ZONE_BACKDROP_DEFAULT, zoneBackdropOf, zoneBackdropFromSearch, BACKDROP_A, BACKDROP_B, BACKDROP_C
} from '../src/3d/sector/zoneBackdrop.js';
import { SKY_STARS_TUNE } from '../src/3d/skyStars.tsl.js';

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

/** Nazwy z numerami id węzłów (różne między budowami) → bez numeru. */
const norm = (s) => s.replace(/(nodeVar|nodeUniform|NodeBuffer_|object|render)\d+/g, '$1');
const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const count = (s, re) => (s.match(re) || []).length;

const renderer = nodeRenderer();
/** Budowa tła strefy → { img, b } (b: NodeBuilder materiału `Strefa:tlo`). */
function buildBackdrop(opts) {
  const img = new ZoneImage(renderer, sector, fleets, opts);
  const mesh = img.meshes.find((m) => m.material.name === 'Strefa:tlo');
  assert.ok(mesh, 'siatka Strefa:tlo');
  assert.equal(mesh, img.bgMesh, 'bgMesh = siatka tła');
  return { img, b: build(renderer, mesh, img.scene, img.camera) };
}

const built = {};
const get = (key, opts) => (built[key] ||= buildBackdrop(opts));
const frag = (v) => get(v, { backdrop: v }).b.fragmentShader;

test('tło strefy: lista wariantów i odczyt z adresu', () => {
  assert.deepEqual([...ZONE_BACKDROPS], ['a', 'b', 'c', 'stare']);
  assert.ok(['a', 'b', 'c'].includes(ZONE_BACKDROP_DEFAULT));
  assert.equal(zoneBackdropFromSearch('?dev=1&tlo=b&chmury=c'), 'b');
  assert.equal(zoneBackdropFromSearch('?tlo=stare'), 'stare');
  assert.equal(zoneBackdropFromSearch('?tlo=stareX'), ZONE_BACKDROP_DEFAULT);
  assert.equal(zoneBackdropFromSearch('?dev=1'), ZONE_BACKDROP_DEFAULT);
  assert.equal(zoneBackdropFromSearch(undefined), ZONE_BACKDROP_DEFAULT);
  assert.equal(zoneBackdropFromSearch('?xtlo=b'), ZONE_BACKDROP_DEFAULT, 'parametr musi być całym kluczem');
  assert.equal(zoneBackdropOf('nic'), ZONE_BACKDROP_DEFAULT);
});

test('tło strefy: każdy wariant buduje WGSL materiału Strefa:tlo; wygląd „stare” ma zawsze tło „stare”', () => {
  for (const v of ZONE_BACKDROPS) {
    const { img, b } = get(v, { backdrop: v });
    assert.equal(img.backdrop, v);
    assert.ok(b.fragmentShader.length > 100 && b.vertexShader.length > 100, `wariant ${v}`);
  }
  assert.equal(new ZoneImage(renderer, sector, fleets).backdrop, ZONE_BACKDROP_DEFAULT);
  const old = get('look-stare', { look: 'stare', backdrop: 'a' });
  assert.equal(old.img.backdrop, 'stare');
});

test('tło strefy: „stare” = dawny graf (ten sam WGSL co wygląd „stare”), inny niż a, b, c', () => {
  const s = frag('stare');
  const l = get('look-stare', { look: 'stare', backdrop: 'a' }).b.fragmentShader;
  if (s !== l) assert.equal(norm(s), norm(l), 'po normalizacji numerów węzłów');
  for (const v of ['a', 'b', 'c']) assert.notEqual(norm(frag(v)), norm(s), `wariant ${v} ≠ stare`);
});

test('tło strefy: ten sam wariant zbudowany dwa razy = ten sam kod', () => {
  for (const v of ZONE_BACKDROPS) {
    const again = buildBackdrop({ backdrop: v }).b.fragmentShader;
    assert.equal(norm(again), norm(frag(v)), `wariant ${v}`);
  }
});

test('tło strefy: koszt fragmentu a i b (próbki, pole gwiazd), krótszy niż „stare”, bez discard', () => {
  const stare = frag('stare');
  for (const v of ['a', 'b']) {
    const f = frag(v);
    const n = count(f, /textureSample/g);
    assert.ok(n <= 10, `wariant ${v}: textureSample ${n}`);
    assert.ok(f.length < stare.length, `wariant ${v}: ${f.length} < stare ${stare.length}`);
    assert.doesNotMatch(f, /\bdiscard\b/, `wariant ${v}: bez discard`);
  }
  assert.match(frag('a'), /skyStarHash/, 'a: ziarno z pola gwiazd nieba');
  assert.doesNotMatch(frag('b'), /skyStarHash/, 'b: bez pola gwiazd nieba');
});

test('tło strefy: nastawy — nic w tle nie wygląda jak układ', () => {
  const maxF = (grids) => Math.max(...grids.map((g) => g.fmax));
  for (const g of [...BACKDROP_A.grain.grids, ...BACKDROP_C.stars.grids]) assert.equal(g.halo, 0, `siatka ${g.salt}: bez halo`);
  // ziarno a słabsze niż najsłabsza dawna siatka
  assert.ok(maxF(BACKDROP_A.grain.grids) < SKY_STARS_TUNE.grids[0].fmax);
  // c: mniej siatek, najjaśniejsza poniżej połowy dawnej najjaśniejszej
  assert.ok(BACKDROP_C.stars.grids.length < SKY_STARS_TUNE.grids.length);
  assert.ok(maxF(BACKDROP_C.stars.grids) < 0.5 * maxF(SKY_STARS_TUNE.grids));
  // c: warstwy paralaksy — te same miejsca, rzadziej, słabiej, mniejsze
  assert.equal(BACKDROP_C.layers.length, PARALLAX_LAYERS.length);
  BACKDROP_C.layers.forEach((L, i) => {
    const O = PARALLAX_LAYERS[i];
    assert.equal(L.k, O.k);
    assert.equal(L.cell, O.cell);
    assert.equal(L.salt, O.salt);
    assert.ok(L.occ <= 0.5 * O.occ, `warstwa ${i}: occ ${L.occ}`);
    assert.ok(L.gain < O.gain, `warstwa ${i}: gain`);
    assert.ok(L.r < O.r, `warstwa ${i}: r`);
  });
  // b: dalekie galaktyki to smużki, nie punkty, i są słabe
  assert.ok(BACKDROP_B.gal.size0 >= 4);
  assert.ok(BACKDROP_B.gal.gain <= 0.3);
});

test('tło strefy: klej w zoneView.js i szew modułu renderu', () => {
  assert.ok(src('../src/3d/sector/zoneView.js').includes('backdrop: zoneBackdropFromSearch(RenderWorld.pageSearch)'));
  // sam kod, bez komentarzy (nagłówek modułu mówi „bez window, DOM”)
  const m = src('../src/3d/sector/zoneBackdrop.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const w of [/\bwindow\b/, /\bdocument\b/, /Math\.random/, /performance\.now/]) assert.doesNotMatch(m, w, 'zoneBackdrop.js: szew i losowość');
});
