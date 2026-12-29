// Światło modeli okrętów „bliżej Cycles” (src/3d/ships3d/shipLight3D.tsl.js, audyt 2026-12-03):
// proporcja klucz / wypełnienie na modelu światła, niebo odbić, cień własny z mapy wysokości, AgX w poście.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { atrapaMapyOtoczenia } from './helpers/atrapaGpu.mjs';
import { readFileSync } from 'node:fs';

const THREE = await import('three/webgpu');
const L = await import('../src/3d/ships3d/shipLight3D.tsl.js');
const { createShipMaterial } = await import('../src/3d/ships3d/shipMaterials3D.tsl.js');
const { makeHullSkinMaterial } = await import('../src/3d/ships3d/hullSkin3D.js');
const { applySunShadowToBuiltinMaterial } = await import('../src/3d/sunShadowMask.js');
const {
  LightGrid, GridLighting, enableGridLights, addShipLights, addShipDeckLights, shipLightsAdded, MODEL_LIGHT_OWNER, DECK_GRID_LOOK, OMNI, LIGHT_FLOATS
} = await import('../src/3d/fx/lightGrid.js');

// renderer jak w grze: oświetlenie z siatką świateł (Core3D: renderer.lighting = GridLighting, tryb „optIn”)
function nodeRenderer() {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  renderer.lighting = new GridLighting(new LightGrid());
  return renderer;
}

function build(renderer, material, geometry, lights) {
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(geometry, material), renderer);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera(); b.context.material = material;
  b.lightsNode = renderer.lighting.createNode(lights);
  b.build();
  return b;
}

// Pętla świateł siatki we fragmencie: od nagłówka `for ( var gridItem` do końca funkcji main.
function gridLoop(fs) {
  const i = fs.indexOf('for ( var gridItem : u32');
  assert.ok(i > 0, 'pętla siatki świateł w shaderze');
  return fs.slice(i);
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

test('domyślnie wygląd „demo” (światło dema statki-3d, 2026-12-03): słońce 2,65 w barwie dema, niebo dema, cień własny; wariant D pod ?statkiSwiatlo=d, dawny pod =0', () => {
  const s = L.shipLightLook();
  const W = L.SHIP_LIGHT_LOOKS.demo;
  const D = L.SHIP_LIGHT_LOOKS.cycles;
  assert.equal(L.SHIP_LIGHT_LOOK_START, 'demo');
  assert.deepEqual([s.key, s.fill, s.spec, s.amb, s.aux, s.self, s.elev, s.aoDir], [W.key, W.fill, W.spec, W.amb, W.aux, W.self, W.elev, W.aoDir]);
  // słońce na modelach = słońce dema: moc gry 1,45 × key w pasie 2,65–3,0 (dema 2,65 + wyrównanie zużycia pancerza), barwa
  // (1; 0,85; 0,66) względem 0xffeedd gry; niebo otoczenia dema ma radiancje ÷ 3,5 (siła mapy okrętów), więc fill = spec = 1
  assert.ok(1.45 * W.key >= 2.65 - 1e-9 && 1.45 * W.key <= 3.0, `słońce na modelach ${1.45 * W.key}`);
  const sunGame = [1, 0.855, 0.723];
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(sunGame[k] * s.tint[k] - [1, 0.85, 0.66][k]) < 0.01, `barwa słońca ${k}`);
  assert.deepEqual([W.fill, W.spec, W.amb, W.aux], [1, 1, 0, 0], 'bez niebieskiego otoczenia i fioletowego wypełnienia Core3D');
  // cień planety = czerń (decyzja 2026-12-03): w pełnym cieniu światła pośredniego nie ma, światła siatki (własne
  // lampy, efekty) tylko w cieniu — w słońcu obraz bez zmian
  assert.deepEqual([s.umbra, s.grid, s.gridSun], [0, 1, 0]);
  assert.equal(L.SHIP_ENV_SKY, 'demo', 'niebo dema; dawne ?statkiNiebo=0, Blendera ?statkiNiebo=1');
  // wariant D audytu (?statkiSwiatlo=d) zostaje jak oceniony
  assert.ok(D.self === 1 && Math.abs(D.elev - 0.61) < 1e-9 && D.key === 1.5 && D.fill === 0.45 && D.aux === 1);
  assert.deepEqual([...L.SHIP_LIGHT_TINT.cycles], [1, 1, 1]);
  // dawny wygląd (?statkiSwiatlo=0): mnożniki 1, wypełnienie w cieniu planety jak było, bez świateł siatki
  assert.deepEqual({ ...L.SHIP_LIGHT_LOOKS.gra }, { key: 1, fill: 1, spec: 1, amb: 1, aux: 1, self: 0, elev: 0, aoDir: 0, umbra: 1, grid: 0, gridSun: 0, gridGain: 1 });
  // strojenie bez przebudowy: uniformy grupy renderu
  const prev = L.shipLightLook();
  L.setShipLightLook({ key: 2, fill: 0.5, self: 1, spec: -1, umbra: 0.25, gridSun: 1 });
  assert.deepEqual([L.shipLightUniforms.key.value, L.shipLightUniforms.fill.value, L.shipLightUniforms.self.value, L.shipLightUniforms.spec.value], [2, 0.5, 1, W.spec], "spec −1 odrzucone");
  assert.deepEqual([L.shipLightUniforms.umbra.value, L.shipLightUniforms.gridSun.value], [0.25, 1]);
  L.setShipLightLook(prev);
  assert.deepEqual(L.shipLightLook(), prev);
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

test('niebo odbić: warianty kuli otoczenia (dema, dawne i scen Blendera)', () => {
  assert.ok(L.shipEnvColorNode('demo').isNode);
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
  // światła własne i efektów: siatka świateł gry za bramką w biegu (węzeł: grid × piksel z cieniem albo gridSun > 0)
  assert.equal(mat.gridLights, true);
  assert.ok(mat.gridLightsGate && mat.gridLightsGate.isNode);
  assert.equal(L.shipLightUniforms.grid.value, 1);
  mat.envMap = atrapaMapyOtoczenia(THREE, 'niebo');      // z niebem: rozproszone i odbicia idą osobno od otoczenia
  const b = build(renderer, mat, skinGeometry(), [sun, amb]);
  const fs = b.fragmentShader;
  // widoczność słońca i „światło dnia”: zmienne przypisane w głównym stosie fragmentu (jedno wcięcie), PRZED pętlą
  // siatki; światło dnia czytają pętla (światła siatki × mix(1, gridSun, dzień)) i światło pośrednie
  const loop = gridLoop(fs);
  const mGrid = loop.match(/mix\( 1\.0, render\.nodeUniform\d+, (node(?:Var|Const)\d+) \)/);
  assert.ok(mGrid, 'światła siatki ważone światłem dnia');
  // błyski efektów: zanik skupiony jak na skórze sprite'a (próg moc / zasięg), światła własne modeli (właściciel 4000) bez
  assert.match(loop, /smoothstep\( 0\.002, 0\.008, \( max\( node(?:Var|Const)\d+\.x, max\( node(?:Var|Const)\d+\.y, node(?:Var|Const)\d+\.z \) \) \/ max\( node(?:Var|Const)\d+\.w, 1\.0 \) \) \) \* step\( node(?:Var|Const)\d+\.w, 3999\.5 \)/);
  assert.equal(MODEL_LIGHT_OWNER, 4000);
  // poświata krawędzi sylwetki (udawane światło nieba) gaśnie w cieniu planety: emisja − krawędź × (1 − mix(umbra, 1, vis))
  const emis = fs.split(/\r?\n/).find((l) => l.includes('EmissiveColor = '));
  const mRim = emis.match(/- \( (node(?:Var|Const)\d+) \* vec3<f32>\( \( 1\.0 - mix\( render\.nodeUniform\d+, 1\.0, clamp\( \( \( 1\.0 - node(?:Var|Const)\d+\.x \) \/ 0\.45 \), 0\.0, 1\.0 \) \) \)/);
  assert.ok(mRim, 'emisja − krawędź × (1 − mix(umbra, 1, światło dnia))');
  assert.ok(emis.includes(`+ ${mRim[1]} )`), 'ten sam składnik krawędzi dodany i gaszony');
  assert.ok(fs.includes(`${mRim[1]} = ( ( vec3<f32>( 0.03, 0.042, 0.062 )`), 'składnik krawędzi = chłodna poświata sylwetki');
  // „światło dnia” = clamp(vis / SHIP_UMBRA_KNEE): 1 poza głębokim cieniem (także w smudze kadłuba) — tam obraz jak przed zmianą
  const day = mGrid[1];
  const mDay = fs.match(new RegExp(`\\n\\t${day} = clamp\\( \\( (node(?:Var|Const)\\d+) / 0\\.45 \\), 0\\.0, 1\\.0 \\);`));
  assert.ok(mDay && mDay.index < fs.indexOf('for ( var gridItem : u32'), 'światło dnia przypisane poza gałęziami, przed pętlą');
  const vis = mDay[1];
  const iVis = fs.search(new RegExp(`\\n\\t${vis} = \\( 1\\.0 - node(?:Var|Const)\\d+\\.x \\);`));
  assert.ok(iVis > 0 && iVis < mDay.index, 'widoczność słońca przypisana przed światłem dnia');
  // światło pośrednie: strona cienia mix(umbra, 1, dzień) (otoczenie, rozproszone IBL, odbicia), potem mix(…, k, vis)
  const cien = `mix\\( render\\.nodeUniform\\d+, 1\\.0, ${day} \\)`, shade = fs.match(new RegExp(cien, 'g')) || [];
  assert.ok(shade.length >= 3, `strona cienia = mix(umbra, 1, dzień): ${shade.length}`);
  const indirect = fs.match(new RegExp(`mix\\( (?:node(?:Var|Const)\\d+|${cien}), render\\.nodeUniform\\d+, ${vis} \\)`, 'g')) || [];
  assert.ok(indirect.length >= 2, `światło pośrednie × mix(strona cienia, k, vis): ${indirect.length} (otoczenie, rozproszone IBL)`);
  // próg = widoczność słońca w smudze kadłuba (maska: kadłuby × HULL_SHADOW_STRENGTH)
  const core = readFileSync(new URL('../src/3d/core3d.js', import.meta.url), 'utf8');
  const strength = Number(/const HULL_SHADOW_STRENGTH = ([\d.]+);/.exec(core)[1]);
  assert.ok(Math.abs(L.SHIP_UMBRA_KNEE - (1 - strength)) < 1e-9, 'próg głębokiego cienia = 1 − siła smugi kadłuba');
  // maska słońca nie gasi świateł siatki (sunShadowMask.js): w pętli nie ma mnożenia przez (1 − cień)
  assert.doesNotMatch(loop, /1\.0 - node(?:Var|Const)\d+\.x/);
  assert.match(fs.slice(0, fs.indexOf('for ( var gridItem : u32')), /1\.0 - node(?:Var|Const)\d+\.x/, 'słońce dalej × widoczność');
  // bramka pętli: grid × (gridSun > 0 albo piksel w głębokim cieniu)
  assert.match(fs, /if \( \( \( render\.nodeUniform\d+ > 0\.001 \) \|\| \( \( 1\.0 - node(?:Var|Const)\d+\.x \) < 0\.449 \) \) \)/);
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
  assert.match(b2.fragmentShader, /for \( var gridItem : u32/, 'wieże i dysze: te same światła siatki co kadłub');
});

test('maska słońca nie gasi świateł siatki także na zwykłym materiale (lampy i efekty świecą w cieniu planety)', () => {
  const renderer = nodeRenderer();
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  const mat = enableGridLights(new THREE.MeshStandardNodeMaterial({ color: 0x808080 }));
  applySunShadowToBuiltinMaterial(mat);
  const fs = build(renderer, mat, new THREE.PlaneGeometry(), [sun]).fragmentShader;
  const i = fs.indexOf('for ( var gridItem : u32');
  assert.ok(i > 0);
  assert.match(fs.slice(0, i), /1\.0 - node(?:Var|Const)\d+\.x/, 'słońce × widoczność');
  assert.doesNotMatch(fs.slice(i), /1\.0 - node(?:Var|Const)\d+\.x/, 'światła siatki bez maski');
});

test('lampy pokładowe w siatce świateł: światło nad pokładem, fala zapalania, światło bojowe, właściciel modeli', async () => {
  const { buildDeckLightWorldLamps, entityDeckLightGain } = await import('../src/game/shipLightRuntime.js');
  const { SHIP_DECK_LIGHTS } = await import('../src/data/shipDeckLights.js');
  const hx = await import('../src/3d/hexShips3D.tsl.js');
  // światło bojowe jak na skórze sprite'a (jedna czerwień w obu obrazach)
  assert.deepEqual(DECK_GRID_LOOK.battleRgb, hx.DECK_BATTLE_RGB);
  assert.equal(DECK_GRID_LOOK.battleGain, hx.DECK_BATTLE_GAIN);
  assert.ok(SHIP_DECK_LIGHTS.terran_flagship && SHIP_DECK_LIGHTS.terran_flagship.p.length >= 8, 'flagowiec gracza ma lampy pokładowe');
  const { withShipNavLights } = await import('../src/data/shipNavLights.js');
  const ship = { x: 1000, y: -2000, angle: 0.4, w: 3200, h: 960, type: 'terran_flagship', editorLights: withShipNavLights('terran_flagship', {}) };
  const lamps = buildDeckLightWorldLamps(ship, {});
  assert.equal(lamps.length, SHIP_DECK_LIGHTS.terran_flagship.p.length);
  assert.ok(lamps.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y) && d.rangeWorld > 0));
  assert.ok(lamps.some((d) => Math.abs(d.x - ship.x) > 50), 'pozycje w świecie, obrócone z kadłubem');
  const gain = entityDeckLightGain(ship, lamps[0].d);
  assert.ok(gain > 0.99 && gain <= 1.0001, `okręt pod prądem — lampy palą się w pełni (${gain})`);
  const grid = new LightGrid();
  grid.begin(ship.x, ship.y);
  const added = addShipDeckLights(grid, ship, { heightAt: () => 12, owner: MODEL_LIGHT_OWNER, strength: 1, battle: 0 });
  assert.equal(added, lamps.length);
  assert.equal(grid.count, added);
  const F = grid.lights;
  for (let i = 0; i < added; i++) {
    const o = i * LIGHT_FLOATS;
    assert.ok(F[o + 2] > 12, 'światło nad pokładem modelu (wysokość z mapy + zasięg × lift)');
    assert.equal(F[o + 15], MODEL_LIGHT_OWNER, 'właściciel: skóry kadłubów i proxy pomijają');
    assert.equal(F[o + 11], OMNI, 'lampa pokładowa świeci dookoła');
  }
  // światło bojowe: czerwień zamiast ciepłej bieli
  const warm = [F[4], F[5], F[6]];
  grid.begin(ship.x, ship.y);
  addShipDeckLights(grid, ship, { heightAt: () => 12, owner: MODEL_LIGHT_OWNER, strength: 1, battle: 1 });
  assert.ok(grid.lights[4] / Math.max(grid.lights[6], 1e-6) > warm[0] / Math.max(warm[2], 1e-6) * 3, 'tryb bojowy — czerwone');
  // okręt bez prądu — lampy pokładowe nie trafiają do siatki
  grid.begin(ship.x, ship.y);
  assert.equal(addShipDeckLights(grid, ship, { heightAt: () => 12, strength: 0 }), 0);
  // mały kadłub: zasięg lampy najwyżej maxHullFrac długości (plamy, nie cały pokład w świetle); bez długości — bez limitu
  grid.begin(ship.x, ship.y);
  addShipDeckLights(grid, ship, { heightAt: () => 12, strength: 1 });
  const free = Math.max(...lamps.map((d, i) => grid.lights[i * LIGHT_FLOATS + 3]));
  assert.ok(Math.abs(free - Math.max(...lamps.map((d) => d.rangeWorld)) * DECK_GRID_LOOK.rangeMul) < 1e-3, 'bez limitu: zasięg = plama × rangeMul');
  grid.begin(ship.x, ship.y);
  const hullLength = free * 2;
  const capped = addShipDeckLights(grid, ship, { heightAt: () => 12, strength: 1, hullLength });
  assert.equal(capped, lamps.length);
  for (let i = 0; i < capped; i++) {
    assert.ok(grid.lights[i * LIGHT_FLOATS + 3] <= hullLength * DECK_GRID_LOOK.maxHullFrac + 1e-3, 'zasięg ograniczony długością kadłuba');
  }
});

test('światła modeli po polu pasa: okręt oświetlony przez pas nie dostaje reflektorów drugi raz; kroki efektów w kolejności `order`', async () => {
  const grid = new LightGrid();
  const ship = { x: 0, y: 0, angle: 0, w: 400, h: 120, type: 'atlas' };
  grid.begin(0, 0);
  assert.equal(shipLightsAdded(grid, ship), false);
  addShipLights(grid, ship, 400, {});
  assert.equal(shipLightsAdded(grid, ship), true, 'znacznik w tej klatce siatki');
  grid.begin(0, 0);
  assert.equal(shipLightsAdded(grid, ship), false, 'nowa klatka — znacznik nieaktualny');
  const { FxFrame } = await import('../src/3d/fx/fxFrame.js');
  const fx = new FxFrame();
  const names = [];
  fx.addStep({ name: 'pas', lights() { names.push('pas'); } });
  fx.addStep({ name: 'modele', order: 10, lights() { names.push('modele'); } });
  fx.addStep({ name: 'alarm', lights() { names.push('alarm'); } });
  assert.deepEqual(fx.steps.map((st) => st.name), ['pas', 'alarm', 'modele'], 'order rosnąco, równe — w kolejności dodania');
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
