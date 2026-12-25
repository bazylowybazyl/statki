// Ziemia z reguł zamiast map (`src/3d/ziemiaLot/regulyZiemi.js`): shader bez żadnej mapy obrazkowej, barwy jak na dawnej mapie i ta sama planeta
// z każdej odległości. Reguły liczą się tu na procesorze (`scripts/planety/reguly/tslCpu.mjs`), tym samym wzorem co na karcie.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import '../src/3d/tsl/pamiecTypow.js';
import * as T from '../scripts/planety/reguly/tslCpu.mjs';
import { daneZiemiCpu } from '../scripts/planety/reguly/dane.mjs';
import { regulyZiemi } from '../src/3d/ziemiaLot/regulyZiemi.js';
import { materialZRegul } from '../src/3d/planetaReguly/globZRegul.js';
import { PLANET_MAPS } from '../src/3d/planetMaps.js';

const D = Math.PI / 180, W = [0.27, 0.62, 0.11];
const { grunt, noc } = regulyZiemi(T, daneZiemiCpu());
/** Średnia barwa liniowa okolicy `bok` stopni wokół miejsca, liczona z pikselem `piksel` metrów. */
function okolica(lon, lat, piksel, bok = 3, n = 40) {
  const k = [[], [], []];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const l = (lon + 180 + (i / (n - 1) - 0.5) * bok / Math.cos(lat * D)) * D, a = (lat + (j / (n - 1) - 0.5) * bok) * D;
    k[0].push(-Math.cos(a) * Math.cos(l)); k[1].push(Math.sin(a)); k[2].push(Math.cos(a) * Math.sin(l));
  }
  T.paczka(n * n);
  const w = grunt(new T.V(k.map(x => Float32Array.from(x))), new T.V([new Float32Array(n * n).fill(piksel)]));
  const srednia = c => typeof c === 'number' ? c : c.reduce((s, x) => s + x, 0) / c.length;
  return { barwa: w.barwa.c.map(srednia), woda: srednia(w.woda.c[0]), noc: noc(w).c.map(srednia), skonczone: w.barwa.c.every(c => c.every(Number.isFinite)) };
}
const lin = s => [1, 3, 5].map(i => { const v = parseInt(s.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const jas = b => b[0] * W[0] + b[1] * W[1] + b[2] * W[2];

test('shader kuli z reguł: żadnej mapy planety, mieści się w limitach karty', () => {
  assert.deepEqual(Object.keys(PLANET_MAPS.earthReguly).sort(), ['haze', 'pit', 'reguly']);
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false; renderer.highPrecision = true;
  const v = value => ({ value }), uniforms = { uPlanetBloom: v(0), dayTexture: v(null), nightTexture: v(null), specularTexture: v(null), normalTexture: v(null), sunPosition: v(new THREE.Vector3()), hasNightTexture: v(0),
    uBrightness: v(1), uSpecular: v(1), uSunIntensity: v(1), uHazeStrength: v(0.8), uHazeColor: v(new THREE.Vector3()), uHazeBeta: v(new THREE.Vector3()), uRingShadowStrength: v(0), uRingShadowRadius: v(0), uRingShadowReach: v(1),
    uRingShadowCenter: v(new THREE.Vector2()), uSunShadowRecv: v(0), uPitMode: v(0), uBite: v(new THREE.Vector4()) };
  const material = materialZRegul('ziemia', uniforms), mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), material), b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material; b.build();
  assert.ok((b.fragmentShader.match(/: sampler/g) || []).length <= 8, 'zapas próbników na okna i chmury');
  // Barwa nie może wejść z tekstury: te, które czyta shader, niosą wysokości, szum i cechy.
  assert.ok(!/dayTexture|nightTexture|normalTexture/.test(b.fragmentShader));
});

// Barwy dawnej mapy uśrednione na 3,5° (spisane 2026-12-25). Zgodność charakteru, nie pikseli.
const WZOR = { Sahara: [8, 23, '#d3bca5'], Arabia: [47, 22, '#d9c3ab'], Amazonia: [-62, -5, '#6a5a41'], Kongo: [22, 0, '#6b5a40'], Australia: [131, -25, '#917864'], Gobi: [105, 42, '#b59f8a'], 'step nad Donem': [35, 48, '#9e8861'],
  'Wielkie Równiny': [-98, 40, '#8b7857'], 'wyżyna Brazylii': [-48, -14, '#827053'], Syberia: [110, 60, '#65563c'], Indie: [78, 22, '#927e62'], Namib: [20, -24, '#af957f'], 'dno Pacyfiku': [-100, -10, '#877b6a'], 'dno na południu': [-105, -30, '#968c79'] };
test('barwy krain jak na dawnej mapie', () => {
  const zle = [];
  for (const [nazwa, [lon, lat, hex]] of Object.entries(WZOR)) {
    const { barwa, skonczone } = okolica(lon, lat, 2000), wzor = lin(hex), r = jas(barwa) / jas(wzor), odcien = Math.max(...[0, 1, 2].map(k => Math.abs(barwa[k] / jas(barwa) - wzor[k] / jas(wzor))));
    assert.ok(skonczone, nazwa);
    if (Math.abs(Math.log(r)) > 0.3 || odcien > 0.25) zle.push(`${nazwa}: jasność × ${r.toFixed(2)}, odcień ${odcien.toFixed(2)}`);
  }
  assert.deepEqual(zle, []);
});

test('ta sama planeta z każdej odległości: średnia jasność okolicy nie zależy od wielkości piksela', () => {
  const zle = [];
  for (const [nazwa, [lon, lat]] of Object.entries({ ...WZOR, Himalaje: [86, 28], Andy: [-69, -20], Alpy: [10, 46], 'brzeg Chile': [-72, -35], 'morze z wyspami': [-35, 20], Szanghaj: [120, 31] })) {
    const j = [240, 2000, 12000].map(p => jas(okolica(lon, lat, p).barwa));
    for (let i = 1; i < j.length; i++) if (Math.abs(Math.log(j[i] / j[i - 1])) > 0.09) zle.push(`${nazwa}: ${j.map(x => x.toFixed(3)).join(' → ')}`);
  }
  assert.deepEqual(zle, []);
});

test('morza, lód i noc stoją tam, gdzie mają', () => {
  assert.ok(okolica(-60, 28, 2000).woda > 0.9, 'szczątkowe morze na zachodnim Atlantyku');
  assert.ok(okolica(8, 23, 2000).woda === 0 && okolica(-32, 0, 2000).woda < 0.05, 'Sahara i grzbiet Atlantyku są suche');
  const gren = okolica(-42, 72, 2000).barwa; assert.ok(jas(gren) > 0.35, 'Grenlandia jasna');
  assert.ok(jas(okolica(-74, 40.7, 2000, 1).noc) > 10 * (jas(okolica(-62, -5, 2000, 1).noc) + 1e-4), 'metropolia świeci, puszcza nie');
});

test('pętle na skale i sąsiednie komórki dają to samo co kod rozwinięty', () => {
  const rozwiniete = regulyZiemi(T, { ...daneZiemiCpu(), bezSerii: true, bezPetli: true }), n = 600, k = [[], [], []];
  for (let i = 0; i < n; i++) { const y = 1.96 * ((i + 0.5) / n) - 0.98, r = Math.sqrt(1 - y * y), f = i * 2.399963; k[0].push(r * Math.cos(f)); k[1].push(y); k[2].push(r * Math.sin(f)); }
  for (const piksel of [90, 1500]) {
    const w = [grunt, rozwiniete.grunt].map(f => { T.paczka(n); return f(new T.V(k.map(x => Float32Array.from(x))), new T.V([new Float32Array(n).fill(piksel)])).barwa.c; });
    let naj = 0;
    for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) naj = Math.max(naj, Math.abs(w[0][c][i] - w[1][c][i]));
    assert.ok(naj < 2e-3, `piksel ${piksel}: różnica ${naj}`);
  }
});

test('kula z reguł rysuje się po świecie, a w skoku i przy zejściu wraca do passa planet', async () => {
  const { Core3D } = await import('../src/3d/core3d.js'), s = new THREE.Mesh(); s.layers.set(6);
  let sama = true;
  const c = { jedenSwiat: true, fx: { kilwaterLayerActive: false }, cialaPoSwiecie: null };
  Core3D.rysujPoSwiecie.call(c, [s], () => sama);
  const uloz = wolna => { wolna &&= { x: 0 }; Core3D._ulozCialaPoSwiecie.call(c, wolna); return s.layers.mask; };
  assert.equal(uloz(true), 1);
  c.fx.kilwaterLayerActive = true; assert.equal(uloz(true), 64);
  c.fx.kilwaterLayerActive = false; sama = false; assert.equal(uloz(true), 64);
  sama = true; assert.equal(uloz(false), 64); assert.equal(uloz(true), 1);
});

test('góry co 2 km: reguły i fizyka liczą tę samą wysokość, bez progów między kaflami', async () => {
  const { gunzipSync } = await import('node:zlib'), { readFileSync } = await import('node:fs'), K = 'public/assets/planety/solar/earth/';
  const plik = n => { const b = gunzipSync(readFileSync(K + n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const { rozpakujGory, wysokoscGor, GORY } = await import('../src/game/planeta21/goryPomiaru.js'), { teren } = await import('../src/3d/planetaReguly/teren.js');
  const G = rozpakujGory(plik('earth_gory.bin')), t = teren(T, daneZiemiCpu()), n = 3000, k = [[], [], []], miejsca = [];
  for (let i = 0; i < n; i++) { const lon = 70 + 30 * ((i * 0.61803) % 1), lat = 26 + 12 * ((i * 0.75488) % 1); miejsca.push([lon, lat]); const l = (lon + 180) * D, a = lat * D; k[0].push(-Math.cos(a) * Math.cos(l)); k[1].push(Math.sin(a)); k[2].push(Math.cos(a) * Math.sin(l)); }
  T.paczka(n);
  const m = t.miejsce(new T.V(k.map(x => Float32Array.from(x)))), w = t.gory(m, new T.V([new Float32Array(n).fill(200)])).c[0];
  let naj = 0, duze = 0;
  miejsca.forEach(([lon, lat], i) => { const z = wysokoscGor(G, (lon + 180) / 360, lat / 180 + 0.5); naj = Math.max(naj, Math.abs(z - w[i])); if (Math.abs(z) > 150) duze++; });
  // We float32 miejsce na siatce 20480 ma dokładność ok. 5 m, a stok do 1 : 1.
  assert.ok(naj < 12, `różnica ${naj} m`); assert.ok(duze > 250, `poprawka powyżej 150 m w ${duze} miejscach z ${n}`);
  // Przez granice kafli wysokość przechodzi gładko.
  let prog = 0;
  for (let x = 0; x < 4000; x++) { const u = (Math.floor(0.735 * GORY.w / 40) * 40 + x * 40) / GORY.w % 1, v = 0.66; prog = Math.max(prog, Math.abs(wysokoscGor(G, u - 1e-7, v) - wysokoscGor(G, u + 1e-7, v))); }
  assert.ok(prog < 9, `próg na granicy kafla ${prog} m`);
});
