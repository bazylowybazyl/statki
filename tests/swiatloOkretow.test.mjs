// Światło modeli okrętów „bliżej Cycles” (src/3d/ships3d/shipLight3D.tsl.js, audyt 2026-12-03):
// proporcja klucz / wypełnienie na modelu światła, niebo odbić, cień własny z mapy wysokości, AgX w poście.
import test from 'node:test';
import assert from 'node:assert/strict';

const THREE = await import('three/webgpu');
const L = await import('../src/3d/ships3d/shipLight3D.tsl.js');
const { createShipMaterial } = await import('../src/3d/ships3d/shipMaterials3D.tsl.js');
const { makeHullSkinMaterial } = await import('../src/3d/ships3d/hullSkin3D.js');
const { applySunShadowToBuiltinMaterial } = await import('../src/3d/sunShadowMask.js');

function nodeRenderer() {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  return renderer;
}

function build(renderer, material, geometry, lights) {
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(geometry, material), renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera(); b.context.material = material;
  b.lightsNode = renderer.lighting.createNode(lights);
  b.build();
  return b;
}

function skinGeometry() {
  const g = new THREE.BoxGeometry(10, 4, 3).toNonIndexed();
  const n = g.attributes.position.count;
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aLat', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aOwn', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aShade', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2));
  return g;
}

test('domyślnie wariant D (decyzja 2026-12-03): proporcja Cycles, cień własny, słońce 35°, dawne niebo; dawny wygląd pod ?statkiSwiatlo=0', () => {
  const s = L.shipLightLook();
  const D = L.SHIP_LIGHT_LOOKS.cycles;
  assert.deepEqual([s.key, s.fill, s.spec, s.amb, s.self, s.elev, s.aoDir], [D.key, D.fill, D.spec, D.amb, D.self, D.elev, D.aoDir]);
  assert.equal(s.grid, 0, 'światło efektów — tylko ?statkiSiatka=1');
  assert.equal(L.SHIP_ENV_SKY, 'gra', 'niebo Blendera tylko ?statkiNiebo=1');
  assert.ok(D.self === 1 && Math.abs(D.elev - 0.61) < 1e-9 && D.key > 1 && D.fill < 1);
  assert.deepEqual({ ...L.SHIP_LIGHT_LOOKS.gra }, { key: 1, fill: 1, spec: 1, amb: 1, self: 0, elev: 0, aoDir: 0 });
  // strojenie bez przebudowy: uniformy grupy renderu
  const prev = L.shipLightLook();
  L.setShipLightLook({ key: 2, fill: 0.5, self: 1, spec: -1 });
  assert.deepEqual([L.shipLightUniforms.key.value, L.shipLightUniforms.fill.value, L.shipLightUniforms.self.value, L.shipLightUniforms.spec.value], [2, 0.5, 1, D.spec], "spec −1 odrzucone");
  L.setShipLightLook(prev);
});

test('mapa wysokości → tekstura R16F: puste komórki nisko, prostokąt uv na środki komórek, szczyt modelu', () => {
  const hm = { x0: -10, y0: -4, cell: 2, W: 11, H: 5, top: new Float32Array(55).fill(-Infinity) };
  hm.top[2 * 11 + 5] = 7.5; hm.top[0] = 1;
  const h = L.hullHeightTexture(hm);
  assert.equal(h.texture.type, THREE.HalfFloatType);
  assert.equal(h.texture.format, THREE.RedFormat);
  assert.equal(h.texture.image.width, 11);
  assert.equal(THREE.DataUtils.fromHalfFloat(h.texture.image.data[2 * 11 + 5]), 7.5);
  assert.ok(THREE.DataUtils.fromHalfFloat(h.texture.image.data[1]) <= -999);
  assert.equal(h.info.x, 7.5);
  assert.equal(h.info.y, 2);
  // środek komórki (i, j) = (x0 + i·cell, y0 + j·cell) → uv = ((i + ½) / W, (j + ½) / H)
  const u = (x) => (x - h.rect.x) * h.rect.z, v = (y) => (y - h.rect.y) * h.rect.w;
  assert.ok(Math.abs(u(-10 + 5 * 2) - 5.5 / 11) < 1e-9);
  assert.ok(Math.abs(v(-4 + 2 * 2) - 2.5 / 5) < 1e-9);
  assert.equal(L.hullHeightTexture(null), null);
});

test('niebo odbić: dwa warianty kuli otoczenia (dawne i scen Blendera)', () => {
  assert.ok(L.shipEnvColorNode('gra').isNode);
  assert.ok(L.shipEnvColorNode('blender').isNode);
});

test('materiał kadłuba (skóra) ze światłem modeli i cieniem własnym: WGSL z marszem po mapie wysokości, maska słońca zostaje', () => {
  const renderer = nodeRenderer();
  const sun = new THREE.DirectionalLight(0xffeedd, 1.45);
  sun.castShadow = true;
  const amb = new THREE.AmbientLight(0x1b2c80, 0.5);
  const mat = makeHullSkinMaterial(createShipMaterial({ shade: true, name: 'okręt 3D (skóra) — test' }));
  applySunShadowToBuiltinMaterial(mat);
  L.applyShipLighting(mat, { selfShadow: L.hullSelfShadowNode() });
  assert.match(mat.customProgramCacheKey(), /sunShadow:direct\|shipLight:self$/);
  // światło efektów: siatka świateł gry za bramką w biegu (grid = 0 domyślnie — pętla pominięta)
  assert.equal(mat.gridLights, true);
  assert.equal(mat.gridLightsGate, L.shipLightUniforms.grid);
  assert.equal(L.shipLightUniforms.grid.value, 0);
  const b = build(renderer, mat, skinGeometry(), [sun, amb]);
  const fs = b.fragmentShader;
  assert.match(fs, /for \( var i : i32 = 0; i < 20; i \+\+ \)/, 'marsz 20 próbek');
  assert.match(fs, /textureSampleLevel\(/, 'próbki mapy z poziomem 0 (pętla, gałąź zależna od piksela)');
  assert.ok(/-1000/.test(fs), 'poza mapą — pusta komórka');
  // bez cienia własnego (partie wież / dysz): ten sam model światła, bez marszu
  const mat2 = createShipMaterial({ name: 'broń 3D — test' });
  applySunShadowToBuiltinMaterial(mat2);
  L.applyShipLighting(mat2);
  assert.match(mat2.customProgramCacheKey(), /sunShadow:direct\|shipLight$/);
  const g2 = new THREE.BoxGeometry(2, 2, 2);
  g2.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(g2.attributes.position.count), 1));
  const b2 = build(renderer, mat2, g2, [sun, amb]);
  assert.doesNotMatch(b2.fragmentShader, /for \( var i : i32 = 0; i < 20;/);
});

test('partia proxy ruchu ma światło modeli jak NPC (awans proxy → NPC bez zmiany światła)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/3d/ships3d/shipModels3DGame.js', import.meta.url), 'utf8');
  const i = src.indexOf('function proxyModelMaterial()');
  assert.ok(i >= 0, 'proxyModelMaterial w shipModels3DGame.js');
  const body = src.slice(i, src.indexOf('\n}\n', i));
  assert.match(body, /applySunShadowToBuiltinMaterial\(_proxyMat\);\s*(\/\/[^\n]*\n\s*)*applyShipLighting\(_proxyMat\)/,
    'proxy: maska słońca, potem światło modeli (bez cienia własnego)');
  // WGSL partii proxy ze światłem modeli: buduje się, w limicie buforów uniformów, bez marszu cienia własnego
  const { createProxyModelMaterial, proxyModelWarmHolder } = await import('../src/3d/ships3d/proxyModelBatch3D.js');
  const { SHIP_GLB_PALETTES } = await import('../src/3d/ships3d/ships/shipGlb.js');
  const mat = applySunShadowToBuiltinMaterial(createProxyModelMaterial([null, SHIP_GLB_PALETTES.tn]));
  L.applyShipLighting(mat);
  assert.match(mat.customProgramCacheKey(), /\|shipLight$/);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-10, -4, 0, 12, 0, 2, -10, 4, 0]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array([1, 1, 1]), 1));
  g.setAttribute('aShade', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 1, 0, 1]), 2));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1));
  const holder = proxyModelWarmHolder(mat, g);
  const renderer = nodeRenderer();
  const sun = new THREE.DirectionalLight(0xffeedd, 1.45);
  sun.castShadow = true;
  const b = renderer.backend.createNodeBuilder(holder, renderer);
  b.material = mat; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera(); b.context.material = mat;
  b.lightsNode = renderer.lighting.createNode([sun, new THREE.AmbientLight(0x1b2c80, 0.5)]);
  b.build();
  assert.doesNotMatch(b.fragmentShader, /for \( var i : i32 = 0; i < 20;/, 'bez cienia własnego');
  const ubo = Math.max((b.vertexShader.match(/var<uniform>/g) || []).length, (b.fragmentShader.match(/var<uniform>/g) || []).length);
  assert.ok(ubo <= 12, `${ubo} buforów uniformów (limit 12)`);
});

test('post: krzywa tonów za uniformem (ACES domyślnie, AgX z lookiem kontrastu)', async () => {
  const { createPostUniforms } = await import('../src/3d/tsl/postGry.js');
  const u = createPostUniforms();
  assert.ok(u.uToneMap, 'uniform krzywej tonów');
  assert.equal(u.uToneMap.value.x, 0, 'domyślnie ACES gry');
  const { agxGry } = await import('../src/3d/tsl/kolorGry.js');
  assert.equal(typeof agxGry, 'function');
});
