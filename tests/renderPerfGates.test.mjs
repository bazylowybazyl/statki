import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

// Źródła czytane z LF: przy core.autocrlf=true drzewo robocze ma CRLF, a regexy niżej szukają \n.
const readSource = (url) => readFileSync(url, 'utf8').replace(/\r\n/g, '\n');

// Strażnicy poprawek z audytu rysowania (2026-09-23): każda z tych bramek
// zdejmuje pracę, której nie widać na ekranie (daleki zoom, poza kadrem,
// puste passy). Cofnięcie którejkolwiek nie psuje obrazu — tylko klatkę —
// więc bez testu wróciłaby niezauważona.

const indexHtml = readSource(new URL('../index.html', import.meta.url));
const core3d = readSource(new URL('../src/3d/core3d.js', import.meta.url));
const hexShips = readSource(new URL('../src/3d/hexShips3D.js', import.meta.url));
const shield3d = readSource(new URL('../src/3d/shield3D.js', import.meta.url));

function loadCircleArcInRect() {
  const start = indexHtml.indexOf('const _circleArcScratch');
  const end = indexHtml.indexOf('function strokeHudDashedArc', start);
  assert.ok(start > 0 && end > start, 'circleArcInRect musi stać w index.html przed strokeHudDashedArc');
  const source = indexHtml.slice(start, end);
  return new Function(`${source}\nreturn circleArcInRect;`)();
}

const TAU = Math.PI * 2;

function angleInArc(a, arc) {
  // Kąt a (dowolny) należy do łuku [start, end] z dokładnością do okresu.
  const span = arc.end - arc.start;
  let d = (a - arc.start) % TAU;
  if (d < 0) d += TAU;
  return d <= span + 1e-9;
}

test('circleArcInRect: okrąg w całości poza kadrem albo obejmujący cały kadr = nic do rysowania', () => {
  const circleArcInRect = loadCircleArcInRect();
  // Daleko w bok.
  assert.equal(circleArcInRect(5000, 400, 300, 0, 0, 1920, 1080), null);
  // Zasięg Hexlance (60k j.) przy zoomie 1: kadr leży wewnątrz koła.
  assert.equal(circleArcInRect(960, 540, 60000, 0, 0, 1920, 1080), null);
  // Ten sam zasięg przy zoomie 0.035 (2100 px) — nadal obejmuje cały kadr.
  assert.equal(circleArcInRect(960, 540, 60000 * 0.035, 0, 0, 1920, 1080), null);
});

test('circleArcInRect: środek w kadrze = pełny okrąg', () => {
  const circleArcInRect = loadCircleArcInRect();
  const arc = circleArcInRect(960, 540, 400, 0, 0, 1920, 1080);
  assert.ok(arc);
  assert.equal(arc.start, 0);
  assert.equal(arc.end, TAU);
});

test('circleArcInRect: środek poza kadrem = łuk obejmujący KAŻDY widoczny punkt obwodu', () => {
  const circleArcInRect = loadCircleArcInRect();
  const cases = [
    { cx: -3000, cy: 540, r: 3500 },       // z lewej, wielki promień
    { cx: 960, cy: 9000, r: 8700 },        // z dołu
    { cx: 2500, cy: -700, r: 1400 },       // róg
    { cx: -60000 + 900, cy: 300, r: 60000 } // zasięg 60k przecinający kadr w RTS
  ];
  for (const c of cases) {
    const arc = circleArcInRect(c.cx, c.cy, c.r, 0, 0, 1920, 1080, { start: 0, end: 0 });
    assert.ok(arc, `łuk powinien istnieć dla ${JSON.stringify(c)}`);
    assert.ok(arc.end - arc.start < Math.PI, 'środek poza kadrem => łuk krótszy niż półokrąg');
    let visible = 0;
    for (let i = 0; i < 20000; i++) {
      const a = (i / 20000) * TAU;
      const x = c.cx + Math.cos(a) * c.r;
      const y = c.cy + Math.sin(a) * c.r;
      if (x < 0 || x > 1920 || y < 0 || y > 1080) continue;
      visible++;
      assert.ok(angleInArc(a, arc), `punkt pod kątem ${a.toFixed(4)} wypadł z łuku ${arc.start}..${arc.end}`);
    }
    assert.ok(visible > 0, 'przypadek testowy musi przecinać kadr');
  }
});

test('HUD: okrąg zasięgu idzie przez bramkę kadru; skan X bez pętli po kontaktach do końca gry i bez shadowBlur', () => {
  const rangeFn = indexHtml.match(/function _drawTargetingRange[\s\S]*?\n      }\n/)?.[0] || '';
  assert.match(rangeFn, /circleArcInRect\(/);
  assert.match(rangeFn, /if \(!arc\) return;/);

  // 2026-10-07: dawne okręgi z klamrami wokół każdego zeskanowanego kontaktu (rysowane co klatkę do końca
  // gry) zastąpiła nakładka skanu (src/ui/radar/scanOverlay.js) — wyniki gasną po SCAN_TAG_LIFE s.
  assert.doesNotMatch(indexHtml, /if \(!radarUiActive && scannerState\.active && scannerContacts\.length\) \{/);
  assert.match(indexHtml, /scanOverlay\.draw\(ctx, scanOverlayView\)/);
  const overlay = readSource(new URL('../src/ui/radar/scanOverlay.js', import.meta.url));
  assert.match(overlay, /export const SCAN_TAG_LIFE = \d+/);
  assert.doesNotMatch(overlay, /shadowBlur/);
});

test('kropki hardpointów NPC są tylko za DevFlags.showNpcHardpoints (domyślnie off)', () => {
  assert.match(indexHtml, /showNpcHardpoints: false/);
  assert.match(indexHtml, /if \(DevFlags\.showNpcHardpoints\) drawNpcHardpointOverlay\(ctx, npc, s\);/);
});

// Zadanie 17: trafienie = receptura rodziny z dema bronie-webgpu (WeaponFx.impact) zamiast
// fabryk overlaya (trigger*3D) i iskier SparkSystem3D.burst — bramki kadru/rozmiaru i
// cooldownu komórki zostają przed recepturą.
test('trafienia pocisków: receptura WeaponFx dopiero po bramce kadru/rozmiaru i cooldownu', () => {
  const fn = indexHtml.match(/function spawnBulletImpactEffect\(b, x, y, scale = 1\.0, hit = null\) \{[\s\S]*?\n    }\n/)?.[0] || '';
  assert.ok(fn.length > 0);
  const gate = fn.indexOf('impactFxScreenPx(x, y, fxSize) >= IMPACT_FX_MIN_PX');
  assert.ok(gate > 0, 'brak bramki rozmiaru/kadru przed efektem trafienia');
  const cooldown = fn.indexOf('impactFxCooldownReady(');
  assert.ok(cooldown > gate, 'cooldown komórki za bramką kadru');
  assert.ok(fn.indexOf('RenderCommands.writer.impact(') > cooldown, 'receptura trafienia (rekord IMPACT, RW-21) musi stać za bramkami');
  assert.doesNotMatch(fn, /trigger\w+3D\(|spark3D\.burst\(/, 'stare efekty trafień (overlay, iskry) wróciły');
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
  assert.match(core3d, /layerActivity\.halo !== false && this\.planetHaloTarget/);
  // Właściciele flag: planety (culling) i tarcze.
  const planets = readSource(new URL('../src/3d/planet3d.assets.js', import.meta.url));
  assert.match(planets, /Core3D\.beginPlanetLayerFrame\(\)/);
  assert.match(planets, /markPlanetLayersActive\(anchoredToRing, true\)/);
  // Tarcze (pula slotów z dema WebGPU): pass tylko, gdy któryś slot ma tarczę z płytkami.
  assert.match(shield3d, /Core3D\.setShieldLayerActive\(anyAlive\)/);
});

test('hexShips3D: pudło rysowania oddzielone od pudła rozgrzania', () => {
  // RW-31 / RW-26: pudła wspólne z grą (src/render/drawBox.js) — kadłuby 3D, zimne wraki i rekordy wież.
  assert.match(readSource(new URL('../src/render/drawBox.js', import.meta.url)), /export function isEntityInDrawBox\(entity, cull, cameraZoom\)/);
  assert.match(hexShips, /isEntityInCull, isEntityInDrawBox, DRAW_BOX_MARGIN_PX/);
  assert.match(hexShips, /isEntityInDrawBox\(entity, cullInfo, cameraZoom\)/);
  assert.match(hexShips, /for \(const entity of drawHex\) \{/);
  // Pudło liczy fillHexCullInfo (RW-10 — ten sam wzór dostaje migawka renderu): kadr osobno od pudła rozgrzania.
  assert.match(indexHtml, /out\.drawHalfW = viewHalfW;/);
  assert.match(indexHtml, /fillHexCullInfo\(cam, _hexCullInfo, _hexCullBox3D\);/);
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

// 2026-10-19: stary panel skanera (scannerOverviewUI) i radar celowania (radarTargetingUI) usunięte —
// kokpit ma własną listę skanu i kartę celu; w pętli nie zostało nic, co by je karmiło.
test('stary panel skanera i radar celowania: usunięte razem z klejem w pętli', () => {
  assert.doesNotMatch(indexHtml, /scannerOverviewUI|radarTargetingUI|legacyScannerPanelVisible|radarUiEnabled|radarUiActive/);
  assert.doesNotMatch(indexHtml, /scannerPassiveContacts|getRadarTargetScanData|handleRadarAction/);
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
  assert.match(readSrc('src/3d/explosions/explosionFx.js'), /grid\.addWorld\(x, y, 70 \+ R \* 0\.25, range,/);
  // Rakiety i Supernowa (port WebGPU, zadanie 19): światła wybuchów, dysz i łuków idą do
  // siatki świateł efektów Core3D (grid.addWorld), nie do świateł sceny three.
  for (const f of ['effects', 'rocketFx', 'smoke', 'fireballs', 'missileBodies', 'nebula', 'arcs', 'glow', 'plumes', 'sparks']) {
    assert.doesNotMatch(readSrc(`src/3d/rockets/${f}.js`), /PointLight|SpotLight/, f);
  }
  assert.match(readSrc('src/3d/rockets/effects.js'), /grid\.addWorld\(/);
});

test('martwe: bez regl z unpkg, warp „Nurt” bez własnego kontekstu i bez próbkowania gotowej klatki (Core3D)', () => {
  assert.doesNotMatch(indexHtml, /unpkg\.com\/regl/);
  // Zadanie 22: stara soczewka (warpLensPass / warpLens3D / warpWorldLens / warpFx3D) usunięta
  // razem z no-opami API Core3D; nowy warp to moduły src/3d/warp/ na scenie i kroku efektów Core3D.
  assert.doesNotMatch(indexHtml, /import[^;]*warpLensPass|updateWarpLens3D\(/);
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

test('CIC: bez renderu świata 3D pod planszą', () => {
  // podgląd mapy gwiezdnej z układu (tryb off) też kryje świat — ta sama gałąź (zoneMapCoversWorld, reguła `strefa-w-grze`)
  assert.match(indexHtml, /const skipWorld3D = \(CICDisplay\.active && !!ship\)(?: \|\| zoneMapCoversWorld\(\))?;/);
  // tryb worker (RW-40a): obraz 3D z workera — ta sama gałąź bez kopii klatki
  assert.match(indexHtml, /if \(skipWorld3D(?: \|\| RW_WORKER)?\) \{(?:\s*\/\/[^\n]*)?\s*ctx\.clearRect\(0, 0, W, H\);\s*Core3D\.beginHeatHazeFrame\(\);\s*\} else if \(drawHexShips3D\)/);
});

test('spawn floty: budżet initHexBody na klatkę + rozgrzanie tekstury i lakieru typu kadłuba', () => {
  // Reset raz na klatkę — w budowie kadłubów NPC (loop(), przed krokami fizyki), nie w passie rysunku.
  assert.match(indexHtml, /function buildPendingNpcHulls\(\) \{\s*beginHullInitBudgetFrame\(\);/);
  assert.equal(indexHtml.match(/beginHullInitBudgetFrame\(\);/g)?.length, 1);
  assert.equal(indexHtml.match(/buildPendingNpcHulls\(\);/g)?.length, 1);
  assert.match(indexHtml, /\|\| !hullInitBudgetAllows\(\)\) return false;/);
  // Tekstura skóry kadłuba na belkach = pełny sprite (visualImage), rozgrzany przy budowie kadłuba.
  assert.match(indexHtml, /HullBodies\.createHull\(npc, \(hexInit\?\.image \|\| sprite\.image\), \{ visualImage: sprite\.image, hullProfileId: getNpcHullRenderProfileId\(npc\) \}\);/);
  assert.match(indexHtml, /if \(npc\.beamHull\) \{\s*prewarmHexShipVisual\(sprite\.image\);/);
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
