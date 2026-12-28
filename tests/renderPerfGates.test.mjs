import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

// Źródła czytane z LF: przy core.autocrlf=true drzewo robocze ma CRLF, a regexy niżej szukają \n.
const readSource = (url) => readFileSync(url, 'utf8').replace(/\r\n/g, '\n');

// Strażnicy poprawek z audytu rysowania (2026-09-23): każda z tych bramek
// zdejmuje pracę, której nie widać na ekranie (daleki zoom, poza kadrem,
// puste passy). Cofnięcie którejkolwiek nie psuje obrazu — tylko klatkę —
// więc bez testu wróciłaby niezauważona.

const core3d = readSource(new URL('../src/3d/core3d.js', import.meta.url));
const hexShips = readSource(new URL('../src/3d/hexShips3D.js', import.meta.url));
const shield3d = readSource(new URL('../src/3d/shield3D.js', import.meta.url));

test('skan X: nakładka skanu gaśnie po SCAN_TAG_LIFE s i rysuje bez shadowBlur', () => {
  // 2026-10-07: dawne okręgi z klamrami wokół każdego zeskanowanego kontaktu (rysowane co klatkę do końca
  // gry) zastąpiła nakładka skanu (src/ui/radar/scanOverlay.js) — wyniki gasną po SCAN_TAG_LIFE s.
  const overlay = readSource(new URL('../src/ui/radar/scanOverlay.js', import.meta.url));
  assert.match(overlay, /export const SCAN_TAG_LIFE = \d+/);
  assert.doesNotMatch(overlay, /shadowBlur/);
});

// Port WebGPU: renderer.shadowMap ma tylko enabled / type — mapa cienia odświeża się
// per światło. Zadanie 23: semantyka WebGLShadowMap z bazy — mapa rysowana tuż przed
// passem ortho (rzucający z warstwy 0) i FG (warstwa 2 + trzymacze rozgrzewki cienia 31),
// odbiorcy passa czytają świeżą mapę; planety — ostatnią. ShadowNode three r183 (raz na
// klatkę rAF, wszystkie warstwy kamery cienia) dawał łapaczowi warstwy 0 cień stacji z FG.
test('Core3D: mapa cienia słońca per pass (warstwy passa jak WebGLShadowMap) — PassShadowNode', async () => {
  assert.doesNotMatch(core3d, /shadowMap\.(autoUpdate|needsUpdate)\s*=/, 'WebGL-owe flagi mapy cienia wróciły');
  const renderAt = core3d.indexOf('\n  render() {');
  const chainAt = core3d.indexOf('for (const pass of this._scenePasses)', renderAt);
  const runAt = core3d.indexOf('this._runScenePass(pass, freePerspective);', chainAt);
  const orthoAt = core3d.indexOf('if (pass === this.renderPassOrtho) this._passSunShadow(t, 1 << pass.layer, this.shadowCatcher, false);', chainAt);
  const fgAt = core3d.indexOf('else if (pass === this.renderPassFg) this._passSunShadow(t, (1 << pass.layer) | (1 << SHADOW_WARM_LAYER), this.shadowCatcherFg, true);', chainAt);
  assert.ok(renderAt > 0 && orthoAt > chainAt && fgAt > orthoAt && runAt > fgAt, 'odświeżenie mapy w pętli passów, przed passem ortho i FG');
  assert.equal(core3d.slice(renderAt, chainAt).includes('_requestSunShadowUpdate('), false, 'bez dawnego odświeżenia raz na klatkę na starcie render()');
  const planets = readSource(new URL('../src/3d/planet3d.assets.js', import.meta.url));
  assert.match(planets, /Core3D\.setSunShadowLight\?\.\(this\.sunLight\);/);
  // Zachowanie: własny węzeł cienia, needsUpdate tylko przy włączonych cieniach, autoUpdate zawsze wyłączony.
  globalThis.window = globalThis.window || {};
  const THREE = await import('three/webgpu');
  const { Core3D } = await import('../src/3d/core3d.js');
  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.castShadow = true;
  light.shadow.camera.layers.enableAll();
  const core = Object.create(Core3D);
  core.setSunShadowLight(light);
  assert.equal(light.shadow.autoUpdate, false);
  const node = light.shadow.shadowNode;
  assert.ok(node instanceof THREE.ShadowNode && node.constructor.type === 'PassShadowNode', 'własny węzeł cienia światła');
  core.setSunShadowLight(light);
  assert.equal(light.shadow.shadowNode, node, 'drugie zgłoszenie nie podmienia węzła');
  core._requestSunShadowUpdate({ threeShadows: false }, 1);
  assert.equal(light.shadow.needsUpdate, false, 'cienie wyłączone — bez odświeżania');
  core._requestSunShadowUpdate({ threeShadows: true }, (1 << 2) | (1 << 31));
  assert.equal(light.shadow.needsUpdate, true);
  // updateBefore: odświeżenie tylko na żądanie, rzucający z warstw passa, maska kamery cienia wraca.
  const masks = [];
  node.shadowMap = { depthTexture: { version: 3 } };
  node.updateShadow = () => { masks.push(light.shadow.camera.layers.mask); node._depthVersionCached = 3; };
  node.updateBefore({});
  assert.deepEqual(masks, [((1 << 2) | (1 << 31)) | 0], 'mapa FG: warstwa 2 + trzymacze rozgrzewki cienia');
  assert.equal(light.shadow.camera.layers.mask, -1, 'maska kamery cienia przywrócona (enableAll)');
  assert.equal(light.shadow.needsUpdate, false, 'odświeżone — do następnego żądania');
  node.updateBefore({});
  assert.equal(masks.length, 1, 'bez żądania (np. pass planet) — ostatnia mapa, bez rysowania');
  core._requestSunShadowUpdate({ threeShadows: true }, 1 << 0);
  node.updateBefore({});
  assert.deepEqual(masks.slice(1), [1], 'mapa ortho: tylko warstwa 0');
  core.setSunShadowLight(null);
  assert.equal(core._sunShadowLight, null);
});

// Zadanie 23 (duża bitwa): mapa cienia przed passem z łapaczem tylko, gdy wyjdzie niepusta (rzucający w kadrze
// cienia na warstwach passa) albo czyta ją inny odbiorca; łapacz bez mapy (alfa 0) nie jest rysowany.
// FG (ostatnia mapa klatki — czytają ją planety) pomijany dopiero przy mapie znanej jako pusta.
test('Core3D: mapa cienia i łapacz pomijane bez rzucających (obraz bez zmian: łapacz rysowałby alfę 0)', async () => {
  globalThis.window = globalThis.window || {};
  const THREE = await import('three/webgpu');
  const { Core3D } = await import('../src/3d/core3d.js');
  const core = Object.create(Core3D);
  core.shadowPassStats = { updated: 0, skipped: 0 };
  core._shadowMapEmpty = false;
  core.renderer = { coordinateSystem: THREE.WebGPUCoordinateSystem };
  core.scene = new THREE.Scene();
  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.castShadow = true;
  light.position.set(0, 0, 1000);
  core.scene.add(light, light.target);
  const cam = light.shadow.camera;
  cam.left = -500; cam.right = 500; cam.top = 500; cam.bottom = -500; cam.near = 1; cam.far = 5000;
  cam.coordinateSystem = THREE.WebGPUCoordinateSystem;
  cam.updateProjectionMatrix();
  core.setSunShadowLight(light);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial());
  catcher.receiveShadow = true;
  core.scene.add(catcher);
  const t = { threeShadows: true, fgShadows: true };
  const run = (mask, last) => { light.shadow.needsUpdate = false; core.scene.updateMatrixWorld(); core._passSunShadow(t, mask, catcher, last); return [catcher.visible, light.shadow.needsUpdate]; };
  // FG, mapa nieznana (pierwsza klatka) — odświeżenie (wyjdzie pusta), potem pomijanie
  assert.deepEqual(run(4, true), [true, true], 'FG: mapa nieznana — odświeżenie');
  assert.deepEqual(run(4, true), [false, false], 'FG: mapa pusta, bez rzucających — bez mapy i łapacza');
  // ortho bez rzucających: zawsze pomijany (nie jest ostatnią mapą klatki)
  assert.deepEqual(run(1, false), [false, false]);
  // rzucający na warstwie 2 w kadrze cienia
  const box = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial());
  box.castShadow = true;
  box.layers.set(2);
  core.scene.add(box);
  assert.deepEqual(run(4, true), [true, true], 'FG: rzucający w kadrze — mapa i łapacz');
  assert.deepEqual(run(1, false), [false, false], 'ortho: rzucający tylko na warstwie 2 — pominięty');
  // rzucający poza kadrem cienia: mapa wyszłaby pusta — ale ostatnia mapa miała rzucającego: jedno odświeżenie
  box.position.set(100000, 0, 0);
  assert.deepEqual(run(4, true), [true, true], 'FG: mapa z rzucającym — odświeżenie do pustej');
  assert.deepEqual(run(4, true), [false, false], 'FG: rzucający poza kadrem cienia — pominięty');
  // bez frustumCulled — zachowawczo potrzebna
  box.frustumCulled = false;
  assert.deepEqual(run(4, true), [true, true]);
  box.frustumCulled = true;
  // niewidoczny rodzic ukrywa rzucającego (jak _projectObject)
  box.position.set(0, 0, 0);
  const group = new THREE.Group();
  group.visible = false;
  group.add(box);
  core.scene.add(group);
  run(4, true);
  assert.deepEqual(run(4, true), [false, false], 'niewidoczna gałąź — bez rzucających');
  // inny odbiorca cienia na warstwach passa czyta mapę (2026-10-17): bez rzucających wystarczy PUSTA mapa —
  // mapa już pusta: bez odświeżenia; mapa z rzucającym (poprzedni pass): jedno odświeżenie do pustej, potem nic
  const recv = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
  recv.receiveShadow = true;
  core.scene.add(recv);
  assert.deepEqual(run(1, false), [false, false], 'odbiorca na warstwie 0, mapa pusta — bez odświeżenia');
  group.visible = true;
  assert.deepEqual(run(4, true), [true, true], 'FG: rzucający — mapa niepusta');
  assert.deepEqual(run(1, false), [true, true], 'odbiorca na warstwie 0 po mapie z rzucającym — odświeżenie do pustej');
  assert.deepEqual(run(1, false), [false, false], 'odbiorca, mapa pusta — bez odświeżenia');
  box.layers.set(0);
  assert.deepEqual(run(1, false), [true, true], 'rzucający na warstwie 0 przy odbiorcy — mapa odświeżana');
  box.layers.set(2);
  group.visible = false;
  core.shadowReceiverSkip = false;
  assert.deepEqual(run(1, false), [true, true], 'A/B: shadowReceiverSkip = false — odbiorca = mapa potrzebna (dawniej)');
  delete core.shadowReceiverSkip;
  core.scene.remove(recv);
  // przełączniki wydajności cienia — dawny przepływ (bez sprawdzania)
  const t2 = { threeShadows: true, fgShadows: false };
  light.shadow.needsUpdate = false;
  core._passSunShadow(t2, 4, catcher, true);
  assert.equal(light.shadow.needsUpdate, true);
  assert.ok(core.shadowPassStats.skipped >= 4 && core.shadowPassStats.updated >= 5);
  // źródło: wywołania w pętli passów i dawny przepływ żądania mapy w środku
  assert.match(core3d, /if \(need \|\| \(\(last \|\| scan === SHADOW_SCAN_RECEIVERS\) && this\._shadowMapEmpty !== true\)\) \{/);
  assert.match(core3d, /shadow\.updateMatrices\(light\);/);
});

test('Core3D: puste passy planet/halo/ring-planet/tarcz są pomijane', () => {
  assert.match(core3d, /if \(!this\._scenePassHasContent\(pass, layerActivity\)\) continue;/);
  // (jeden świat — nowa gra: bez pre-passa halo i quada; atmosferę rysuje powłoka planety, src/3d/atmosferaPlanet.js)
  assert.match(core3d, /layerActivity\.halo !== false && this\.jedenSwiat !== true && this\.planetHaloTarget/);
  assert.match(core3d, /if \(pass === this\.planetHaloPass\) return activity\.halo !== false && this\.jedenSwiat !== true;/);
  // Właściciele flag: planety (culling) i tarcze.
  const planets = readSource(new URL('../src/3d/planet3d.assets.js', import.meta.url));
  assert.match(planets, /Core3D\.beginPlanetLayerFrame\(\)/);
  assert.match(planets, /markPlanetLayersActive\(anchoredToRing, !jedenSwiatOn\(\)\)/);
  // Tarcze (pula slotów z dema WebGPU): pass tylko, gdy któryś slot ma tarczę z płytkami.
  assert.match(shield3d, /Core3D\.setShieldLayerActive\(anyAlive\)/);
});

test('hexShips3D: pudło rysowania oddzielone od pudła rozgrzania', () => {
  // RW-31 / RW-26: pudła wspólne z grą (src/render/drawBox.js) — kadłuby 3D, zimne wraki i rekordy wież.
  assert.match(readSource(new URL('../src/render/drawBox.js', import.meta.url)), /export function isEntityInDrawBox\(entity, cull, cameraZoom\)/);
  assert.match(hexShips, /isEntityInCull, isEntityInDrawBox, DRAW_BOX_MARGIN_PX/);
  assert.match(hexShips, /isEntityInDrawBox\(entity, cullInfo, cameraZoom\)/);
  assert.match(hexShips, /for \(const entity of drawHex\) \{/);
});

// Port WebGPU (zadanie 04): tablice lamp i stref dysz nie są już uniformami per
// materiał (w WebGL wysyłane przy każdym rysowaniu, stąd needsUpdate: false przy
// zerze). Leżą w jednym buforze storage (HullLightStore) — slot na kadłub, zapis
// i wysyłka tylko przy zmianie podpisu lamp / układu dysz, nigdy przy rysowaniu.
test('hexShips3D: lampy i strefy dysz w buforze storage — wysyłka tylko przy zmianie, pusty kadłub bez slotu', () => {
  const lights = hexShips.slice(hexShips.indexOf('function syncEntityLightUniforms('), hexShips.indexOf('function disposeMeshData('));
  assert.ok(lights.length > 0);
  // Podpis bez zmian = wyjście przed zapisem.
  assert.ok(lights.indexOf('if (payload.signature === data.lightSignature) return;') < lights.indexOf('writeShipLightSlot('));
  assert.match(lights, /if \(count > 0\) writeShipLightSlot\(data\.lightSlot, payload\.lights, count\);/);
  // Zapis slotu (wspólny z wyglądem rodzaju proxy statków ruchu — E17): zakres tylko zapisanych lamp.
  const slotWrite = hexShips.slice(hexShips.indexOf('function writeShipLightSlot('));
  assert.match(slotWrite, /HullLightStore\.markDirty\(slot, 0, count \* 3\);/);
  // Zero lamp (i stref) = slot wraca do puli; shader i tak czyta tylko do licznika.
  assert.match(lights, /if \(count === 0\) releaseHullLightSlotIfUnused\(data\);/);
  const lacquer = hexShips.slice(hexShips.indexOf('function syncEntityLacquer('), hexShips.indexOf('// Lampy w shaderze kadłuba'));
  assert.ok(lacquer.indexOf('data.zoneMul === zoneMul') < lacquer.indexOf('HullLightStore.markDirty('), 'strefy tylko przy zmianie układu');
  assert.match(lacquer, /HullLightStore\.markDirty\(data\.lightSlot, HULL_LIGHT_ZONE_OFFSET, zoneCount\);/);
  // Jedna wersja bufora na klatkę (zakresy zmienionych slotów).
  assert.equal((hexShips.match(/HullLightStore\.commit\(\);/g) || []).length, 1);
  assert.match(hexShips, /HullLightStore\.release\(data\.lightSlot\);/);
});

test('shield3D: tarcza mniejsza niż 9 px na ekranie nie dostaje slotu puli (płytek, iskier, compute)', async () => {
  assert.match(shield3d, /minPx: 9,/);
  assert.match(shield3d, /rec\.onScreen = viewContains\(rec\) && rec\.rPx >= SHIELD_TUNING\.minPx;/);
  // W spoczynku zero: bez żywego slotu ani dispatchy, ani rysunków.
  assert.match(shield3d, /if \(!anyAlive && !resetPending\) \{/);
  assert.match(shield3d, /p\.tileMesh\.visible = anyAlive;/);
});

// ── Druga tura audytu (2026-09-23): przycięcia i stałe koszty w spoczynku ──

const readSrc = (path) => readSource(new URL(`../${path}`, import.meta.url));

test('wybuchy bez PointLight (światło zmieniało klucz programu) — światło przez siatkę świateł efektów', () => {
  // (yamato.js usunięty w zadaniu 17 — trafienie Yamato to receptura WeaponFx w Core3D.)
  // Wybuchy WebGPU (2026-10-07, src/3d/explosions/ + gaz src/3d/gas/): błysk, ogień i żar idą do siatki świateł
  // efektów (ctx.grid.addWorld w kroku `lights`), nie do świateł sceny three (PointLight ma tylko klej dem gazu).
  for (const path of ['src/3d/explosions/explosionFx.js', 'src/3d/explosions/explosionRecipes.js', 'src/3d/gas/gasGrid.js',
    'src/3d/gas/gasVolume.js', 'src/3d/gas/gasEmbers.js', 'src/3d/gas/gasExplosions.js']) {
    const src = readSrc(path).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
    assert.doesNotMatch(src, /PointLight|SpotLight/, path);
  }
  // Wysokość światła liczy się raz, przy wybuchu: nad zdarzeniem albo (wybuch wewnątrz okrętu) dokładnie na nim.
  const wybuchy = readSrc('src/3d/explosions/explosionFx.js');
  assert.match(wybuchy, /const zLampy = przyZrodle \? this\._optZ : this\._optZ \+ 70 \+ R \* 0\.25;/);
  assert.match(wybuchy, /grid\.addWorld\(x, y, this\.bZ\[i\], range,/);
  // Rakiety i Supernowa (port WebGPU, zadanie 19): światła wybuchów, dysz i łuków idą do
  // siatki świateł efektów Core3D (grid.addWorld), nie do świateł sceny three.
  for (const f of ['effects', 'rocketFx', 'smoke', 'fireballs', 'missileBodies', 'nebula', 'arcs', 'glow', 'plumes', 'sparks']) {
    assert.doesNotMatch(readSrc(`src/3d/rockets/${f}.js`), /PointLight|SpotLight/, f);
  }
  assert.match(readSrc('src/3d/rockets/effects.js'), /grid\.addWorld\(/);
});

test('martwe: warp „Nurt” bez własnego kontekstu i bez próbkowania gotowej klatki (Core3D)', () => {
  // Zadanie 22: stara soczewka (warpLensPass / warpLens3D / warpWorldLens / warpFx3D) usunięta
  // razem z no-opami API Core3D; nowy warp to moduły src/3d/warp/ na scenie i kroku efektów Core3D.
  assert.doesNotMatch(core3d, /import[^;]*warpLens3D|setWarpLensWorld\(|pushWarpSpaceWorld\(|setWarpViewWorld\(/);
  assert.doesNotMatch(core3d, /warpLensTarget|warpStarTarget|_prepareWarpLens|createWarpLensShader/);
  const nurt = readSrc('src/3d/warp/warpNurt.js');
  for (const file of ['warpNurt.js', 'medium.js', 'sprites.js', 'skyBend.js', 'stars.js']) {
    const src = readSrc(`src/3d/warp/${file}`);
    // Jeden renderer (Core3D), bez kanwy 2D jako tekstury i bez celu z gotową klatką („jajko”).
    assert.doesNotMatch(src, /new THREE\.(WebGPURenderer|WebGLRenderer)|getContext\(|texImage2D|composerTarget\.texture/, file);
  }
  assert.match(nurt, /Core3D\.addFxStep\(/);
  assert.match(nurt, /Core3D\.setWarpLayerActive\(/);
  assert.match(core3d, /this\.renderPassWarp = makeScenePass\('warp', 'warp', WARP_MEDIUM_RENDER_LAYER, false, false, false\);/);
  assert.match(core3d, /if \(pass === this\.renderPassWarp\) return activity\.warp === true;/);
});

test('pule rakiet (Core3D) i odłamków paneli: puste siatki są niewidoczne', () => {
  // Port WebGPU, zadanie 19: rakiety rysują pule w scenie Core3D (src/3d/rockets/); pusta pula
  // nie wchodzi do passa (zachowanie: tests/rocketFx.test.mjs).
  for (const f of ['fireballs', 'glow', 'missileBodies', 'plumes', 'sparks']) {
    assert.match(readSrc(`src/3d/rockets/${f}.js`), /this\.mesh\.visible = n > 0;/, f);
  }
  assert.match(readSrc('src/3d/rockets/arcs.js'), /this\.mesh\.visible = this\.highWater > 0;/);
  assert.match(readSrc('src/3d/rockets/nebula.js'), /this\.mesh\.visible = this\.highWater > 1;/);
  const smoke = readSrc('src/3d/rockets/smoke.js');
  assert.match(smoke, /this\.mesh\.visible = n > 1;/);
  assert.match(smoke, /this\.densityMesh\.visible = n > 1;/);
  assert.doesNotMatch(readSrc('src/game/rockets/rocketSim.js'), /this\.mesh\b/, 'lot rakiet bez własnej siatki');
  const shards = readSrc('src/vfx/panelShardManager.js');
  assert.match(shards, /if \(this\.activeCount === 0\) return;/);
  assert.match(shards, /this\.mesh\.count = 0;\s*this\.mesh\.visible = false;/);
});

// Zadanie 17: pociski rysuje ProjectileSystem (src/3d/weapons/projectiles.js — style w jednym draw
// callu, dawniej weapon3DSystem.js): barwa HDR z konfiguracji rodziny (raz na rodzinę i rozmiar
// w WeaponFx), wysyłka tylko zajętej części bufora przez stałe zakresy (liveRange.js — bez obiektu
// zakresu na klatkę).
test('pociski 3D: barwy HDR raz na rodzinę, upload tylko zajętego wycinka', () => {
  const proj = readSrc('src/3d/weapons/projectiles.js');
  assert.match(proj, /if \(n > 0\) markRange\(this\.node\.value, 0, Math\.max\(2, n\) \* FLOATS\);/);
  assert.doesNotMatch(proj, /addUpdateRange\(|needsUpdate = true/);
  const wfx = readSrc('src/3d/weapons/weaponFx.js');
  assert.match(wfx, /function projectileConf\(family, size\) \{[\s\S]*?_confCache\.get\(key\)/);
  assert.match(readSrc('src/3d/weapons/liveRange.js'), /attr\.clearUpdateRanges = keepUpdateRanges;/);
});

// Zadanie 20: overlay (i jego adaptacja jakości — skala, pomijanie klatek, zrzucanie efektów)
// usunięty. Wybuchy (2026-10-07, src/3d/explosions/): w spoczynku zero pracy — bryły gazu, żar i błyski niewidoczne
// bez instancji, symulacja gazu bez aktywnych domen nie zleca compute, wysyłka tylko zapisanego zakresu instancji.
test('wybuchy w spoczynku: puste siatki niewidoczne, gaz bez domen bez compute, wysyłka zakresu', () => {
  const vol = readSrc('src/3d/gas/gasVolume.js');
  assert.match(vol, /mesh\.visible = n > 0;/);
  assert.match(vol, /if \(n\) for \(const a of M\.attrs\) \{ a\.clearUpdateRanges\(\); a\.addUpdateRange\(0, n \* 4\); a\.needsUpdate = true; \}/);
  const grid = readSrc('src/3d/gas/gasGrid.js');
  // (gałąź bez domen: zwolnienie atlasów leniwych po `releaseAfter` — etap D, potem wyjście bez renderer.compute)
  assert.match(grid, /if \(!act\.length\) \{[\s\S]{0,700}return;\s*\}/, 'bez aktywnych domen — bez renderer.compute');
  assert.doesNotMatch(grid.slice(grid.indexOf('if (!act.length) {'), grid.indexOf('if (!act.length) {') + 600), /renderer\.compute/);
  const emb = readSrc('src/3d/gas/gasEmbers.js');
  assert.match(emb, /this\.mesh\.visible = this\.highWater > 0;/);
  assert.match(emb, /this\.mesh\.visible = n > 0;/);
  assert.doesNotMatch(emb.replace(/\/\/[^\n]*/g, ' '), /DynamicDrawUsage/);
  assert.equal(existsSync(new URL('../src/effects3d/overlay.js', import.meta.url)), false);
  assert.equal(existsSync(new URL('../src/effects3d/particlePool.js', import.meta.url)), false);
});

test('hexShips3D: rozgrzanie tekstury typu kadłuba (prewarmHexShipVisual)', () => {
  assert.match(hexShips, /export function prewarmHexShipVisual\(image\)/);
});

test('tekstury planet: dekodowanie po pobraniu i upload z kolejki Core3D', () => {
  assert.match(core3d, /queueTextureUpload\(texture\) \{/);
  assert.match(core3d, /this\.renderer\.initTexture\(texture\);/);
  // WebGPU: initTexture wymaga gotowego urządzenia — kolejka czeka na Core3D.ready
  // (tekstury planet zgłaszają się, zanim urządzenie powstanie).
  const schedule = core3d.slice(core3d.indexOf('_scheduleTextureUpload() {'), core3d.indexOf('_pumpTextureUpload() {'));
  assert.match(schedule, /if \(!this\.gpuReady\) \{[\s\S]*?this\.ready\.then\(/);
  assert.match(readSrc('src/3d/planet3d.assets.js'), /loadTexture\(path, prewarmLoadedTexture\)/);
});

// 2026-10-18 (GPU workera w rzezi): three r183 dawał listom compute (tablicom) uid znacznika „r:<nr renderu>:undefined:f…”
// — wszystkie listy między dwoma renderami miały TEN SAM uid, pula znaczników zostawiała ostatnią (gaz wybuchów, żar,
// światło gazu nie trafiały do gpuComputeMs). Core3D nadaje liście własny uid w formacie puli.
test('Core3D: listy compute mają własne uid znaczników czasu (pula nie gubi wcześniejszych list klatki)', async () => {
  globalThis.window = globalThis.window || {};
  const { Core3D } = await import('../src/3d/core3d.js');
  const core = Object.create(Core3D);
  const data = new WeakMap();
  const info = { frame: 7, compute: { frameCalls: 0 }, render: { frameCalls: 1 } };
  const backend = {
    renderer: { info },
    get(o) { let d = data.get(o); if (!d) { d = {}; data.set(o, d); } return d; },
    // ścieżka three r183 (Backend.updateTimeStampUID)
    updateTimeStampUID(ctx) {
      const prefix = ctx.isComputeNode === true ? 'c:' + info.compute.frameCalls : 'r:' + info.render.frameCalls;
      this.get(ctx).timestampUID = prefix + ':' + ctx.id + ':f' + info.frame;
    }
  };
  core._uniqueComputeListTimestamps({ backend });
  const listA = [{ isComputeNode: true }], listB = [{ isComputeNode: true }];
  const uid = (ctx) => { info.compute.frameCalls++; backend.updateTimeStampUID(ctx); return backend.get(ctx).timestampUID; };
  const a = uid(listA), b = uid(listB);
  assert.notEqual(a, b, 'dwie listy w tej samej klatce — różne uid');
  assert.match(a, /^c:\d+:L\d+:f7$/, 'format puli: przedrostek compute, numer klatki na końcu');
  info.frame = 8;
  assert.notEqual(uid(listA), a, 'ta sama lista w następnej klatce — nowy uid');
  const node = { isComputeNode: true, id: 42 };
  assert.equal(uid(node), 'c:4:42:f8', 'pojedynczy węzeł compute — ścieżka three bez zmian');
  core._uniqueComputeListTimestamps({ backend });
  assert.equal(uid(listB).split(':')[2], b.split(':')[2], 'łatka raz (drugie wywołanie nie owija ponownie)');
});
