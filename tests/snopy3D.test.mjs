// Snopy światła 3D (src/3d/snopy/snopy3D.js, 2026-12-09): stożki reflektorów siatki świateł w passie gry — wybór
// reflektorów (CPU), przecięcie promienia ze stożkiem (lustro CPU shadera), WGSL zbudowany w Node, krok klatki
// (dane snopów, siatka w początku siatki świateł), snop 3D gaśnie w pyle pasa; podstawa pyłu pasa tylko w obszarze pasa.
// W grze: zrzuty przy różnym zoomie (kosmos, Ziemia, pas, hala K-7) — opis w regule `snopy-3d`.
// node --test tests/snopy3D.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
const THREE = await import('three/webgpu');
const { LightGrid, LIGHT_FLOATS, OMNI } = await import('../src/3d/fx/lightGrid.js');
const {
  SNOPY_TUNE, SNOPY_MAX, SNOPY_GAUSS, collectBeams, beamSpanCpu, Snopy3D
} = await import('../src/3d/snopy/snopy3D.js');

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const deg = (d) => (d * Math.PI) / 180;

function gridWith(lights) {
  const g = new LightGrid({ name: 'fxGrid' });
  g.begin(6000000, -5000000);
  for (const L of lights) g.add(...L);
  g.build(-20000, -20000, 20000, 20000);
  return g;
}
// (x, y, z, zasięg, r, g, b, rozpraszanie, oś, cos zewn., cos wewn.)
const spot = (x, y, range, half, p = 2, scatter = 0) => [x, y, 45, range, p, p, p, scatter, 1, 0, -0.06, Math.cos(deg(half)), Math.cos(deg(half * 0.55))];

test('wybór reflektorów: stożki do maxHalfDeg z zasięgiem i mocą; dookólne, szerokie, krótkie i słabe — bez snopu', () => {
  const g = gridWith([
    spot(0, 0, 9000, 11),                         // reflektor dziobowy
    [100, 0, 40, 2000, 3, 3, 3, 0.5],             // dookólne
    spot(200, 0, 3000, 70),                       // za szeroki (pół kąta 70°)
    spot(300, 0, 120, 20),                        // za krótki
    spot(400, 0, 3000, 20, 0.01),                 // za słaby
    spot(500, 0, 3400, 38, 2.8)                   // reflektor otoczenia (pół kąta 38°)
  ]);
  const idx = new Int32Array(8), w = new Float32Array(8), sc = new Float32Array(8);
  const n = collectBeams(g.lights, g.count, idx, w, sc, 8);
  assert.equal(n, 2);
  assert.deepEqual([...idx.slice(0, n)], [0, 5]);
  assert.deepEqual([...w.slice(0, n)], [1, 1]);
  assert.equal(g.lights[1 * LIGHT_FLOATS + 11], OMNI);
  // pył pasa przy lampie: snop 3D gaśnie (dustFrom → dustTo)
  const dustAt = (x) => (x < 250 ? 0 : 1);
  const n2 = collectBeams(g.lights, g.count, idx, w, sc, 8, SNOPY_TUNE, dustAt);
  assert.equal(n2, 1);
  assert.equal(idx[0], 0);
  const half = (SNOPY_TUNE.dustFrom + SNOPY_TUNE.dustTo) / 2;
  collectBeams(g.lights, g.count, idx, w, sc, 8, SNOPY_TUNE, () => half);
  assert.ok(Math.abs(w[0] - 0.5) < 1e-6, 'w połowie zaniku waga 0,5');
});

test('wybór reflektorów: przy przepełnieniu zostają najmocniejsze (moc × zasięg × waga)', () => {
  const L = [];
  for (let i = 0; i < 12; i++) L.push(spot(i * 10, 0, 1000 + i * 100, 15, 1));
  const g = gridWith(L);
  const idx = new Int32Array(4), w = new Float32Array(4), sc = new Float32Array(4);
  const n = collectBeams(g.lights, g.count, idx, w, sc, 4);
  assert.equal(n, 4);
  assert.deepEqual([...idx].sort((a, b) => a - b), [8, 9, 10, 11]);
});

test('przecięcie promienia ze stożkiem: cięciwa jak z geometrii, druga połowa stożka i kula zasięgu odcięte', () => {
  const a = [1, 0, 0];
  const cosO = Math.cos(deg(10));
  // promień pionowy w dół przez oś w odległości 1000 od wierzchołka: cięciwa 2 · 1000 · tg 10°
  const s = beamSpanCpu([1000, 0, 500], [0, 0, -1], a, cosO, 9000);
  assert.ok(s);
  assert.ok(Math.abs((s[1] - s[0]) - 2000 * Math.tan(deg(10))) < 1e-3, `cięciwa ${s[1] - s[0]}`);
  assert.ok(Math.abs(s[0] - (500 - 1000 * Math.tan(deg(10)))) < 1e-3);
  // za wierzchołkiem (druga połowa stożka podwójnego) — nic
  assert.equal(beamSpanCpu([-1000, 0, 500], [0, 0, -1], a, cosO, 9000), null);
  // poza zasięgiem — nic; obok stożka — nic
  assert.equal(beamSpanCpu([12000, 0, 500], [0, 0, -1], a, cosO, 9000), null);
  assert.equal(beamSpanCpu([1000, 400, 500], [0, 0, -1], a, cosO, 9000), null);
  // promień wzdłuż osi (od wierzchołka): przedział do zasięgu
  const s2 = beamSpanCpu([-50, 0, 0], [1, 0, 0], a, cosO, 9000);
  assert.ok(s2 && Math.abs(s2[0] - 50) < 1e-3 && Math.abs(s2[1] - 9050) < 1e-3, JSON.stringify(s2));
  // promień skośny kamery pochylonej (40°) przez snop dziobowy: przedział w kuli i w stożku
  const t = deg(40);
  const D = [0, Math.sin(t), -Math.cos(t)];
  const s3 = beamSpanCpu([3000, -300, 300], D, a, Math.cos(deg(11)), 9000);
  assert.ok(s3 && s3[1] > s3[0]);
  for (const tt of [s3[0] + 1e-3, (s3[0] + s3[1]) / 2, s3[1] - 1e-3]) {
    const X = [3000, -300 + D[1] * tt, 300 + D[2] * tt];
    const d = Math.hypot(...X);
    assert.ok(X[0] / d >= Math.cos(deg(11)) - 1e-6 && d <= 9000 + 1e-6, 'punkt przedziału w stożku i w zasięgu');
  }
});

test('moduł: siatka, materiał (addytywny, bez zapisu głębi), krok efektów, rozgrzewka; WGSL ortho i perspektywa', async () => {
  const { Core3D } = await import('../src/3d/core3d.js');
  const { WARIANT_INSTANCJI } = await import('../src/3d/rozgrzewka.js');
  const grid = gridWith([spot(0, 0, 9000, 11, 14.4, 0.9), spot(500, 200, 3400, 38, 2.8)]);
  const steps = [];
  const warm = [];
  const keep = { init: Core3D.isInitialized, scene: Core3D.scene, fx: Core3D.fx, warmup: Core3D.warmup };
  Core3D.isInitialized = true;
  Core3D.scene = new THREE.Scene();
  Core3D.fx = { grid, addStep: (s) => { steps.push(s); return s; } };
  Core3D.warmup = { add: (e) => warm.push(e) };
  try {
    assert.equal(Snopy3D.ensure(), true);
    assert.equal(Snopy3D.ensure(), true, 'drugie wywołanie nic nie dokłada');
    assert.equal(steps.length, 1);
    assert.equal(steps[0].name, 'snopy 3D');
    assert.equal(warm.length, 1);
    assert.equal(warm[0].variant, WARIANT_INSTANCJI);
    assert.equal(warm[0].phase, 'loading');
    const mesh = Snopy3D.mesh;
    assert.deepEqual(warm[0].objects(), [mesh]);
    assert.ok(Core3D.scene.children.includes(mesh));
    const m = mesh.material;
    assert.equal(m.blending, THREE.CustomBlending);
    assert.equal(m.blendSrc, THREE.OneFactor);
    assert.equal(m.blendDst, THREE.OneFactor);
    assert.equal(m.depthWrite, false);
    assert.equal(m.depthTest, true);
    assert.equal(m.side, THREE.FrontSide);
    assert.equal(mesh.layers.mask, 1, 'pass gry (warstwa 0)');
    assert.equal(mesh.visible, false);
    // krok klatki: dane snopów, liczba instancji, siatka w początku siatki świateł (macierz od razu)
    steps[0].update({ grid, time: 2 });
    assert.equal(Snopy3D.stats.beams, 2);
    assert.equal(mesh.geometry.instanceCount, 2);
    assert.equal(mesh.visible, true);
    assert.deepEqual([Snopy3D.beamData[0], Snopy3D.beamData[1], Snopy3D.beamData[4], Snopy3D.beamData[5]], [0, 1, 1, 1]);
    assert.equal(mesh.position.x, 6000000);
    assert.equal(mesh.position.y, -5000000);
    assert.equal(mesh.matrixWorld.elements[12], 6000000, 'macierz świata odświeżona w kroku');
    for (const v of Snopy3D.U.noiseOff.value.toArray()) assert.ok(v >= 0 && v < 256);
    // wyłączone — schowane
    SNOPY_TUNE.enabled = false;
    steps[0].update({ grid, time: 2 });
    assert.equal(mesh.visible, false);
    SNOPY_TUNE.enabled = true;
    // WGSL w Node: kamera z góry pochylona (ścięcie) i perspektywa
    for (const camera of [new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000), new THREE.PerspectiveCamera()]) {
      const renderer = new THREE.WebGPURenderer({ canvas });
      renderer.hasFeature = () => false;
      const b = renderer.backend.createNodeBuilder(mesh, renderer);
      b.material = m;
      b.scene = Core3D.scene;
      b.camera = camera;
      b.context.material = m;
      const t0 = performance.now();
      b.build();
      const ms = performance.now() - t0;
      const vs = b.vertexShader;
      const fs = b.fragmentShader;
      assert.match(vs, /fn main/);
      assert.match(fs, /fn main/);
      assert.doesNotMatch(fs, /\bfor \(/, 'bez pętli marszu — kwadratura Gaussa rozwinięta w grafie');
      assert.equal(SNOPY_GAUSS, 5);
      assert.match(fs, /discard/);
      assert.match(vs, /snopy3DBeams/, 'dane snopów z bufora storage');
      assert.match(fs, /fxGridLights/, 'światło z bufora siatki');
      assert.doesNotMatch(fs, /pow\(\s*-/, 'bez potęgi z ujemną podstawą');
      const vin = ((vs.match(/fn main\s*\(([\s\S]*?)\)\s*->/) || ['', ''])[1].match(/@location\( ?\d+ ?\)/g) || []).length;
      assert.ok(vin <= 1, `${vin} atrybutów wierzchołka (sama pozycja stożka)`);
      assert.ok(ms < 3000, `budowa NodeBuildera ${ms.toFixed(0)} ms`);
    }
  } finally {
    Core3D.isInitialized = keep.init;
    Core3D.scene = keep.scene;
    Core3D.fx = keep.fx;
    Core3D.warmup = keep.warmup;
  }
  assert.ok(SNOPY_MAX >= 32);
});

test('pas: gęstość ośrodka na CPU (lustro _column), podstawa pyłu tylko w obszarze pasa (A/B basePresence 0)', async () => {
  const { uniform } = await import('three/tsl');
  const { FieldMap } = await import('../src/3d/asteroids/fieldMap.js');
  const { VolumeLight } = await import('../src/3d/asteroids/volumetrics.js');
  const { getBeltMedium, VOLUME_DEFAULTS } = await import('../src/3d/asteroids/beltMedium.js');
  const fm = new FieldMap();
  // mapa 48 × 48: lewa połowa — pas (G 0,6), prawa — dziura (G 0)
  const H = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < 48; j++) for (let i = 0; i < 48; i++) fm.data[(j * 48 + i) * 4 + 1] = H(i < 24 ? 0.6 : 0);
  Object.assign(fm._map, { x0: -24000, y0: -24000, w: 48000, h: 48000, valid: true });
  assert.ok(Math.abs(fm.sampleDust(-12000, 0) - 0.6) < 1e-3);
  assert.equal(fm.sampleDust(12000, 0), 0);
  assert.ok(Math.abs(fm.sampleDust(0, 0) - 0.3) < 0.02, 'brzeg — dwuliniowo');
  assert.ok(Math.abs(fm.sampleDust(-1e6, 0) - 0.6) < 1e-3, 'poza mapą — brzeg (ClampToEdge)');
  const renderer = { compute() {} };
  const grid = new LightGrid({ name: 'fxGrid' });
  const v = new VolumeLight({ renderer, grid, fieldMap: Object.assign(fm, { origin: fm.origin || uniform(new THREE.Vector2()) }), parent: new THREE.Group(), layer: 0 });
  const medium = getBeltMedium();
  assert.equal(typeof medium.dustAt, 'function');
  medium.U.on.value = 0;
  assert.equal(medium.dustAt(-12000, 0), 0, 'ośrodek wyłączony (pas poza kadrem) — 0');
  v.update({ camX: 0, camY: 0, zoom: 0.2, viewW: 1920, viewH: 1080, time: 0, originX: 0, originY: 0 });
  assert.equal(medium.U.on.value, 1);
  const base = VOLUME_DEFAULTS.base;
  assert.ok(Math.abs(medium.dustAt(-12000, 0) - (base + 0.6)) < 2e-3, 'w pasie: podstawa + pył pola');
  assert.equal(medium.dustAt(12000, 0), 0, 'w dziurze: bez podstawy');
  v.cfg.basePresence = 0;
  v.update({ camX: 0, camY: 0, zoom: 0.2, viewW: 1920, viewH: 1080, time: 0, originX: 0, originY: 0 });
  assert.ok(Math.abs(medium.dustAt(12000, 0) - base) < 1e-6, 'A/B: dawna podstawa w całym kadrze');
  v.disable();
  assert.equal(medium.dustAt(-12000, 0), 0);
  // shader kolumny: podstawa × obecność z kanału G (gałąź z uniformem)
  const src = readFileSync(new URL('../src/3d/asteroids/volumetrics.js', import.meta.url), 'utf8');
  assert.match(src, /U\.base\.mul\(pres\)\.add\(fmap\.g\)/);
});

test('strażnik: snopy w rozgrzewce kadłubów (strona i worker), siatka odświeża macierz w kroku', () => {
  const hex = readFileSync(new URL('../src/3d/hexShips3D.js', import.meta.url), 'utf8');
  const body = hex.slice(hex.indexOf('export function prewarmHexShips3D'), hex.indexOf('export function resizeHexShips3D'));
  assert.match(body, /ensureSnopy3D\(\);/);
  const src = readFileSync(new URL('../src/3d/snopy/snopy3D.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /mesh\.position\.set\(ox, oy, 0\);\n\s*mesh\.updateMatrixWorld\(\);/);
  assert.doesNotMatch(src, /Math\.random|window\.|document\./);
});
