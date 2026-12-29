// Dysze MAIN w obrazie z wysokością (2026-12-03, prośba użytkownika: „dysze main wciąż są płaskie — przykład
// flagowiec”): struga na osi dzwonu modelu (src/data/mainNozzleAxes.js, hak src/3d/nozzleAxis.js), kwad strugi wokół osi
// twarzą do kamery (streakAcross), głębia strugi w warstwie kadłuba, rozżarzony wylot dzwonu; z góry — dawna struga.
// node --test tests/dyszeMainOs.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { MAIN_NOZZLE_AXES, MAIN_NOZZLE_AXIS_Z_GLB, nearestNozzleAxisZ } from '../src/data/mainNozzleAxes.js';
import { SHIP_EDITOR_DEFAULTS } from '../src/data/hardpointEditorDefaults.js';
import { MainExhaust3D, MainExhaustInternals, MAIN_EXHAUST_Z, createMainExhaustState, releaseMainExhaustState } from '../src/3d/mainExhaust3D.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// WGSL w Node (jak tests/silnikiTSL.test.mjs)
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function buildWGSL(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.OrthographicCamera();
  b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}
const mainOf = (src) => src.slice(src.search(/@(fragment|vertex)\s*\nfn main/));
// zmienna węzła czytana przed przypisaniem w main (pułapka 36 / 39 — slot 0 albo nieprzypisana gałąź, bez błędu)
function useBeforeAssign(src) {
  const main = mainOf(src);
  const body = main.slice(Math.max(0, main.indexOf('// code')));
  const assigned = new Set();
  const bad = [];
  for (const line of body.split('\n')) {
    const lhs = line.match(/^\s*(nodeVar\d+) = /);
    const rhs = lhs ? line.slice(line.indexOf('=') + 1) : line;
    for (const m of rhs.matchAll(/\bnodeVar\d+\b/g)) if (!assigned.has(m[0])) bad.push(`${m[0]}: ${line.trim().slice(0, 90)}`);
    if (lhs) assigned.add(lhs[1]);
  }
  return bad;
}

function meshes() {
  const I = MainExhaustInternals;
  const built = I.makeJetGeometry([0, 1, 2].map(() => new Float32Array(4 * 4)), new Float32Array(I.MAX_OWNERS * I.OWNER_VEC4 * 4));
  const atlas = I.buildAtlas();
  return {
    jets: new THREE.Mesh(built.geo, I.makeJetMaterial(atlas, built.ownerNode)),
    mouth: new THREE.Mesh(I.makeMouthGeometry(new Float32Array(I.MAX_OWNERS)), I.makeMouthMaterial(atlas, built.ownerNode))
  };
}

test('flagowiec: siedem markerów MAIN edytora → dwa rzędy dzwonów modelu (z +29 u góry, −29 u dołu)', () => {
  const list = MAIN_NOZZLE_AXES.terran_flagship;
  assert.equal(list.length, 7);
  const ed = SHIP_EDITOR_DEFAULTS.ships.terran_flagship.engines.main;
  assert.equal(ed.length, 7);
  const rows = { 29: 0, [-29]: 0 };
  for (const m of ed) {
    // offset dyszy w grze = marker edytora × hpScale 0,5 (y w dół); model: (x, −y)
    const ox = m.x * 0.5, oy = m.y * 0.5;
    const z = nearestNozzleAxisZ(list, ox, -oy);
    assert.ok(z === 29 || z === -29, `${m.id}: z ${z}`);
    rows[z]++;
    // rząd wg raportu eksportu: y 0, ±84 — góra; ±42, ±126 — dół
    const ay = Math.round(Math.abs(oy));
    assert.equal(z, ay === 0 || ay === 84 ? 29 : -29, `${m.id} (y ${oy})`);
  }
  assert.deepEqual(rows, { 29: 3, [-29]: 4 });
  // daleko od każdej dyszy — brak dopasowania; model z Blendera bez wpisu — oś eksportu z = 0
  assert.ok(Number.isNaN(nearestNozzleAxisZ(list, 0, 0)));
  assert.equal(MAIN_NOZZLE_AXIS_Z_GLB, 0);
  assert.ok(Number.isNaN(nearestNozzleAxisZ(null, 0, 0)));
  // obiekty { x, y, z, r } (modele z budowniczego, hull.nozzles) — ta sama funkcja
  assert.equal(nearestNozzleAxisZ([{ x: -100, y: 10, z: 18, r: 20 }], -95, 12), 18);
});

test('tabela osi = raport eksportu Blendera (gdy raport jest na dysku)', (t) => {
  const p = new URL('../.tmp/blender/flagowiec-tn/eksport/raport.json', import.meta.url);
  if (!existsSync(p)) { t.skip('brak raportu eksportu (.tmp poza gitem)'); return; }
  const r = JSON.parse(readFileSync(p, 'utf8'));
  const rep = (r.silnikiMain || []).map((n) => [n.wylot[0], n.wylot[1], n.wylot[2], n.promien]);
  assert.deepEqual([...MAIN_NOZZLE_AXES.terran_flagship].map((a) => [...a]).sort(), rep.sort());
});

test('push: oś dyszy i zakres kadłuba w wierszu właściciela, żar wylotu tylko z modelem; bez osi — dawna struga', async () => {
  const { Core3D } = await import('../src/3d/core3d.js');
  const wasInit = Core3D.isInitialized;
  const wasScene = Core3D.scene;
  Core3D.isInitialized = true;
  Core3D.scene = new THREE.Scene();
  try {
    const base = { x: 100, y: 200, dirX: -1, dirY: 0, radius: 30, throttle: 1, boost: false, lengthMul: 0.6, widthMul: 2.2,
      palette: 0, jetGain: 1, sparkMul: 0, pixelRadius: 20, dt: 1 / 60 };
    const flat = createMainExhaustState({ throttle: 1 });
    const axis = createMainExhaustState({ throttle: 1 });
    const o = {};
    for (let f = 0; f < 10; f++) {
      MainExhaust3D.begin(0, 0, 1 / 60);
      MainExhaust3D.push(flat, { ...base });
      MainExhaust3D.push(axis, { ...base, y: 400, z: 29, zb: -168.6, zt: 345.5 });
      MainExhaust3D.flush(1 / 60);
    }
    assert.ok(MainExhaust3D.ownerAt(flat, o));
    assert.equal(o.z, MAIN_EXHAUST_Z);
    assert.equal(o.zt, 0);
    assert.equal(o.mouth, 0, 'bez modelu (z góry) — bez wylotu');
    assert.ok(MainExhaust3D.ownerAt(axis, o));
    assert.equal(o.z, 29);
    assert.ok(Math.abs(o.zb + 168.6) < 1e-3 && Math.abs(o.zt - 345.5) < 1e-3);
    assert.ok(o.mouth > 0.5, `żar wylotu przy pełnym ciągu: ${o.mouth}`);
    assert.equal(axis.z, 29, 'iskry startują z osi dzwonu');
    assert.equal(MainExhaust3D.getStats().mouths, 1);
    assert.equal(MainExhaust3D.getStats().draws, 2, 'strugi + wyloty');
    // klatka bez push tej dyszy — wylot gaśnie od razu (dysza poza listą klatki nie świeci w starym miejscu)
    MainExhaust3D.begin(0, 0, 1 / 60);
    MainExhaust3D.push(flat, { ...base });
    MainExhaust3D.flush(1 / 60);
    assert.ok(MainExhaust3D.ownerAt(axis, o));
    assert.equal(o.mouth, 0);
    assert.equal(MainExhaust3D.getStats().draws, 1, 'bez żaru — siatka wylotów ukryta');
    releaseMainExhaustState(flat);
    releaseMainExhaustState(axis);
  } finally {
    MainExhaust3D.dispose();
    Core3D.isInitialized = wasInit;
    Core3D.scene = wasScene;
  }
});

test('WGSL: kwad strugi wokół osi do kamery (fxCamFwd), z i warstwa z wiersza właściciela, głębia z fragmentu', () => {
  const { jets, mouth } = meshes();
  const j = buildWGSL(jets);
  const m = buildWGSL(mouth);
  assert.match(j.vertex, /fxCamFwd/, 'streakAcross — szerokość prostopadła do promienia kamery');
  assert.match(j.vertex, /fxBill3D/, 'z góry (uBill3D = 0) dawna prostopadła w płaszczyźnie');
  assert.match(j.fragment, /frag_depth/, 'głębia w warstwie kadłuba');
  assert.match(m.fragment, /frag_depth/);
  assert.match(m.vertex, /fxCamFwd/, 'wylot widoczny, gdy patrzy się w dyszę');
  assert.deepEqual(useBeforeAssign(j.vertex), []);
  assert.deepEqual(useBeforeAssign(m.vertex), []);
  assert.deepEqual(useBeforeAssign(j.fragment), []);
  assert.deepEqual(useBeforeAssign(m.fragment), []);
  // MSAA + HalfFloat: uv wylotu przycięte przed liczeniem promienia
  assert.match(mainOf(m.fragment), /clamp\( nodeVarying\d+, vec2<f32>\( 0\.0 \), vec2<f32>\( 1\.0 \) \)/);
  // jeden bufor właścicieli dla obu partii, 3 × vec4 na dyszę
  assert.equal(MainExhaustInternals.OWNER_VEC4, 3);
});

test('wpięcie: engineVfxSystem pyta hak osi raz na okręt, wysokość idzie do strugi i plazmy warpa; moduł modeli wpisuje hak', () => {
  const src = read('src/3d/engineVfxSystem.js');
  assert.match(src, /const axisOn = !!\(NozzleAxis\.ship && NozzleAxis\.mainZ && NozzleAxis\.ship\(entity, axisShip\)\);/);
  assert.match(src, /NozzleAxis\.mainZ\(axisShip\.id, slot\.source \|\| slot, lx, -ly\) \* axisShip\.k : MAIN_EXHAUST_Z/);
  assert.match(src, /hyperDrive, nozzleZ\);/);
  assert.match(src, /plume\.setPose\(x, y, z, dirX, dirY, radius\);/);
  assert.match(src, /p\.z = nozzleZ;/);
  const models = read('src/3d/ships3d/shipModels3DGame.js');
  assert.match(models, /NozzleAxis\.ship = mainNozzleAxisShip;/);
  assert.match(models, /NozzleAxis\.mainZ = mainNozzleAxisZ;/);
  // z góry hak odpowiada „nie” — obraz bit w bit z dawnym
  assert.match(models, /if \(!\(_cfg\.view3D \|\| cameraTilt\(RenderWorld\.camera\) > 0\)\) return false;/);
  // rozgrzewka: strugi i wyloty w rejestrze
  assert.match(read('src/3d/mainExhaust3D.js'), /const strugi = \(\) => \(ensureBuilt\(\) \? \[mesh, mouthMesh\] : \[\]\);/);
});

test('dysze SIDE w obrazie z wysokością: struga i gaz z osi dzwonu modelu dyszy, kwad wokół osi do kamery', async () => {
  const { SideJets3D, SideJetInternals, SIDE_JET_Z, createSideJetState } = await import('../src/3d/sideJets3D.js');
  // WGSL: szerokość przez streakAcross (fxCamFwd), z z rekordu instancji, zmienne przypisane przed użyciem
  const tex = new THREE.DataTexture(new Uint8Array(16 * 4), 4, 4);
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(base.index);
  g.setAttribute('position', base.getAttribute('position'));
  g.setAttribute('uv', base.getAttribute('uv'));
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(SideJetInternals.STRIDE), SideJetInternals.STRIDE, 1);
  for (const [name, off] of SideJetInternals.ATTRS) g.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, 4, off));
  g.instanceCount = 1;
  const w = buildWGSL(new THREE.Mesh(g, SideJetInternals.makeJetMaterial(tex)));
  assert.match(w.vertex, /fxCamFwd/);
  assert.match(w.vertex, /fxBill3D/, 'z góry dawna prostopadła w płaszczyźnie');
  assert.deepEqual(useBeforeAssign(w.vertex), []);
  // push: z strugi = p.z (oś dzwonu), bez niej SIDE_JET_Z; wpięcie w engineVfxSystem i w module modeli
  const src = read('src/3d/sideJets3D.js');
  assert.match(src, /d\[o \+ 2\] = Number\.isFinite\(p\.z\) \? p\.z : SIDE_JET_Z;/);
  assert.match(src, /if \(Number\.isFinite\(p\.z\)\) _carrier\.z \+= p\.z;/, 'gaz z wylotu dzwonu');
  assert.equal(SIDE_JET_Z, 1.6);
  const eng = read('src/3d/engineVfxSystem.js');
  assert.match(eng, /jp\.z = axisOn && NozzleAxis\.sideZ \? NozzleAxis\.sideZ\(axisShip\.id, slot\.source \|\| slot, offset\.x \|\| 0, offset\.y \|\| 0\) \* axisShip\.k : NaN;/);
  const models = read('src/3d/ships3d/shipModels3DGame.js');
  assert.match(models, /NozzleAxis\.sideZ = \(id, src, ox, oy\) => nozzleAxisOnModel\(id, src, ox, oy\);/);
  // ta sama oś, na której stoi model dyszy (podstawa = oś − SIDE_THRUSTER_AXIS_Z · R)
  assert.match(models, /zb = nozzleAxisOnModel\(modelId, F\.source\[i\], F\.ox\[i\], F\.oy\[i\]\) \* k - SIDE_THRUSTER_AXIS_Z \* R;/);
  assert.equal(typeof SideJets3D.push, 'function');
  assert.equal(typeof createSideJetState, 'function');
});
