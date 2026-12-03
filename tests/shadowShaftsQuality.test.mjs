import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const coreSource = readFileSync(new URL('../src/3d/core3d.js', import.meta.url), 'utf8');
const planetSource = readFileSync(new URL('../src/3d/planet3d.assets.js', import.meta.url), 'utf8');
const shipsSource = readFileSync(new URL('../src/3d/hexShips3D.js', import.meta.url), 'utf8');
const hullSdfSource = readFileSync(new URL('../src/3d/hullShadowSdf.js', import.meta.url), 'utf8');
const ringSource = readFileSync(new URL('../src/3d/haloRing/haloRingGame.js', import.meta.url), 'utf8');
const beltSource = readFileSync(new URL('../src/3d/asteroids/asteroidBelt.js', import.meta.url), 'utf8');
const gameSource = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('shadow shafts are fully analytic — screen-space mask is gone', () => {
  // Maska okluzji odeszla w calosci: nie obejmowala okluderow poza kadrem
  // (cien planety znikal przy przyblizeniu), gubila male kadluby po
  // downresie+blurze i kosztowala 4 przejscia sceny na viewport.
  for (const relic of ['uOcclusionMap', 'occlusionTarget', 'occlusionWhiteMaterial', 'OCCLUSION_RENDER_LAYER', 'OCCLUSION_ORTHO_RENDER_LAYER', 'OCCLUSION_SPRITE', 'NUM_SAMPLES', 'createSeparableBlurMaterial']) {
    assert.ok(!coreSource.includes(relic), `mask relic still present in core3d.js: ${relic}`);
  }
  // Trzy rodziny analitycznych okluderow w shaderze passa: dyski, kadluby
  // (pole odleglosci sylwetki) i pierscienie.
  for (const uniformName of ['uDiscs', 'uHullA', 'uHullM', 'uHullC', 'uHullSdf', 'uHullSteps', 'uRings', 'uSunWorld', 'uCamCenter', 'uViewWorldSize', 'uSunActive']) {
    assert.ok(coreSource.includes(uniformName), `shafts shader missing uniform ${uniformName}`);
  }
  assert.match(coreSource, /const SHAFT_DISC_CAP = 48;/);
  assert.match(coreSource, /const SHAFT_HULL_CAP = HULL_SDF_SHAFT_CAP;/);
  assert.match(hullSdfSource, /export const HULL_SDF_SHAFT_CAP = 32;/);
  // Trzy ringi „Halo” (Ziemia, Mars, Jowisz) — przy 2 trzeci nie rzucał smugi.
  assert.match(coreSource, /const SHAFT_RING_CAP = 3;/);
  // Port WebGPU (zadanie 03): marsz po SDF kadłubów to funkcja TSL z hullShadowSdf.js
  // wklejana w graf passa maski (GLSL usunięty).
  assert.match(coreSource, /hullSdfShadow\(hullUniforms, worldP, d, sunDist\)/);
  assert.doesNotMatch(coreSource, /HULL_SDF_SHADOW_GLSL|createShadowShaftsShader|gl_FragColor/);
  assert.doesNotMatch(hullSdfSource, /export const HULL_SDF_SHADOW_GLSL/);
});

test('quality levels map to shaft lengths and capsule budget', () => {
  const cfgBlock = coreSource.match(/export const SHADOW_SHAFTS_QUALITY = \{([\s\S]*?)\n\};/)?.[1] || '';
  assert.ok(cfgBlock, 'SHADOW_SHAFTS_QUALITY config missing');
  for (const level of ['off:', 'low:', 'medium:', 'high:']) {
    assert.ok(cfgBlock.includes(level), `missing quality level ${level}`);
  }
  assert.match(cfgBlock, /high:\s*\{\s*enabled:\s*true,\s*discLenMul:\s*7,\s*capsuleLenMul:\s*4,\s*capsuleBudget:\s*32,\s*hullSteps:\s*32/);
  // Kroki marszu po SDF kadluba — tylko uniform, bez rekompilacji.
  for (const level of ['off', 'low', 'medium', 'high']) {
    assert.match(cfgBlock, new RegExp(`${level}:[^\\n]*hullSteps:\\s*\\d+`), `missing hullSteps for ${level}`);
  }
  assert.match(coreSource, /uShafts\.uHullSteps\.value = Math\.max\(1, Math\.min\(HULL_SDF_MAX_STEPS, Number\(shaftCfg\.hullSteps\) \|\| 24\)\);/);
  assert.match(coreSource, /setShadowShaftsQuality\(level = 'medium'\)/);
  assert.match(coreSource, /shadowShaftsQuality: this\.shadowShaftsQuality \|\| 'medium'/);
});

test('shafts write a sun-visibility mask before the scene instead of multiplying it', () => {
  // Dawniej quad mnozyl GOTOWY obraz po warstwie 0: bron i dysze (warstwa 0)
  // spadaly w umbrze pod prog bloomu, a ring dostawal drugi cien.
  const scenePassList = coreSource.match(/_scenePasses\s*=\s*\[([\s\S]*?)\]/)?.[1] || '';
  assert.ok(scenePassList.length > 0, 'scene pass chain missing');
  assert.ok(!scenePassList.includes('this.shadowShaftsPass'), 'shafts pass must not blend into the scene buffer');
  assert.ok(!coreSource.includes('BLEND_MULTIPLY_SCENE'), 'full-screen multiply blend is back');
  // Port WebGPU (zadanie 03): pass maski = QuadMesh + NodeMaterial (graf TSL budowany
  // raz w init), rysowany do sunShadowTarget; bez słońca / przy shaftach Off maska
  // wyłączona uniformem (materiały dostają pełne słońce).
  assert.match(coreSource, /this\.shadowShaftsPass = createShadowShaftsPass\(\);/);
  assert.match(coreSource, /const quad = new THREE\.QuadMesh\(material\);/);
  assert.match(coreSource, /material\.blending = THREE\.NoBlending;/);
  assert.match(coreSource, /renderer\.setRenderTarget\(target\);\s*pass\.quad\.render\(renderer\);/);
  assert.match(coreSource, /sunShadowUniforms\.uSunShadowOn\.value = 0;/);
  assert.match(coreSource, /sunShadowUniforms\.uSunShadowOn\.value = 1;/);
  // Maska: RGBA8 bez MSAA, rozmiar bufora sceny (teksel 1:1 z pikselem materiału).
  assert.match(coreSource, /this\.sunShadowTarget = new THREE\.RenderTarget\(/);
  assert.doesNotMatch(coreSource, /WebGLRenderTarget/);
  // Rozmiar przez resizeRenderTarget (wiązania tekstur po setSize — AGENTS.md „Resize celów”).
  assert.match(coreSource, /resizeRenderTarget\(this\.sunShadowTarget, bufW, bufH, readyRenderer\);/);
  // Wyjście passa = maska (R powierzchnia, G tło, B mrok gęstego pola
  // asteroid), bez służby 1 = "nic".
  assert.match(coreSource, /out\.assign\(vec4\(surfaceOut, backdropOut, clamp\(fieldDark, 0\.0, 1\.0\)\.mul\(uShaftGain\), 1\.0\)\);/);
  // Pole asteroid to mechanika, nie opcja jakosci: maska liczy sie tez przy
  // smugach Off (sam term pola, bez tarcz, kadlubow i ringow).
  assert.match(coreSource, /if \(!pass \|\| !target \|\| \(!raysOn && !fieldOn\)\) \{/);
  assert.ok(!coreSource.includes('mix(vec3(1.0), vec3(0.06, 0.10, 0.16), rawShadow)'), 'old image multiply output is back');
  // Kolejnosc w render(): maska PRZED pre-passem halo (atmosfery ja czytaja)
  // i przed lancuchem passow sceny.
  const renderAt = coreSource.indexOf('\n  render() {');
  const maskAt = coreSource.indexOf('this._renderSunShadowMask(', renderAt);
  const haloAt = coreSource.indexOf('this._renderPlanetHaloPrepass()', renderAt);
  const chainAt = coreSource.indexOf('for (const pass of this._scenePasses)', renderAt);
  assert.ok(renderAt >= 0 && maskAt > renderAt, 'render() must build the sun shadow mask');
  assert.ok(maskAt < haloAt && maskAt < chainAt, 'mask must be ready before halo pre-pass and scene passes');
  // Snapshot refrakcji ma połowę rozdzielczości — materiały czytają maskę po screenUV
  // (rozmiar aktualnego celu), więc bez przestawiania teksela (dawne _setSunShadowTexelFor).
  const maskSource = readFileSync(new URL('../src/3d/sunShadowMask.js', import.meta.url), 'utf8');
  assert.match(maskSource, /texture\(sunShadowUniforms\.uSunShadowMap, screenUV, float\(0\)\)/);
  assert.doesNotMatch(coreSource, /_setSunShadowTexelFor/);
});

test('shields render in ortho without clearing depth and never read the mask', () => {
  const shieldSource = readFileSync(new URL('../src/3d/shield3D.js', import.meta.url), 'utf8');
  // Tarcza z dema WebGPU (2026-10-05): graf TSL puli tarcz — ten sam strażnik.
  const shieldTslSource = readFileSync(new URL('../src/3d/shield/shieldPool.js', import.meta.url), 'utf8');
  // Tarcza to emisja, nie oswietlona powierzchnia.
  assert.ok(!/sunShadow|SUN_SHADOW_GLSL/.test(shieldSource), 'shield glow must not be dimmed by the sun shadow mask');
  assert.ok(!/sunShadow|SUN_SHADOW_GLSL|sunVisibility|sunFill/.test(shieldTslSource), 'shield TSL graph must not read the sun shadow mask');
  // Kamera ortho (jak swiat) + BEZ czyszczenia glebi (test glebi wzgledem kadlubow).
  // Port WebGPU: pass = opis dla runnera Core3D (bez RenderPass z addons), tuż po
  // passie ortho w łańcuchu, do tego samego celu MSAA (głębia ortho zostaje).
  assert.match(coreSource, /this\.renderPassShields = makeScenePass\('shields',\s*'ortho',\s*SHIELD_RENDER_LAYER,\s*true,\s*false,\s*false\)/);
  const chain = (coreSource.match(/_scenePasses\s*=\s*\[([\s\S]*?)\]/)?.[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
  assert.equal(chain.indexOf('this.renderPassShields'), chain.indexOf('this.renderPassOrtho') + 1, 'tarcze zaraz po świecie ortho');
  assert.match(coreSource, /const camera = this\.getPassCamera\(pass\.ortho\);/);
  // Płytki i iskry puli tarcz muszą trafić na warstwę tarcz.
  assert.match(shieldSource, /Core3D\.enableShield3D\(pool\.tileMesh\)/);
  assert.match(shieldSource, /Core3D\.enableShield3D\(pool\.sparkSprite\)/);
});

test('analytic occluders skip interiors so surfaces keep their own lighting', () => {
  // Dyski: wnetrze tarczy = oswietlenie planety; kadluby: piksel NA wlasnym
  // kadlubie (SDF < progu) = jego wlasne oswietlenie w shaderze heksow;
  // ring na powierzchni planety = uRingShadow* w shaderze planety (bez
  // podwojnego liczenia w passie).
  assert.match(coreSource, /If\(along\.lessThanEqual\(exitDist\), \(\) => \{ Continue\(\); \}\);/);
  // Pomijany CALY statek, nie jedna jego czesc — lancuch kapsul pomijal
  // tylko wnetrze tej samej kapsuly i kazda cienila kadlub pod sasiednia.
  // Tylko w kanale powierzchni: tlo (G) idzie marszem dalej, inaczej pas przy
  // brzegu kazdej wyrwy (SDF szerszy od skory) wychodzil jasna obwodka.
  assert.match(hullSdfSource, /If\(t\.lessThanEqual\(0\.0\), \(\) => \{\s*If\(hullSdfDist\(q\)\.lessThan\(wMin\), \(\) => \{ onHull\.assign\(1\.0\); \}\);/);
  assert.ok(hullSdfSource.includes('shadow.assign(max(shadow, hullShade.mul(float(1.0).sub(onHull))));'));
  assert.ok(hullSdfSource.includes('backdrop.assign(max(backdrop, hullShade));'));
  assert.match(coreSource, /If\(insideDisc\.lessThan\(0\.5\), \(\) => \{/);
});

test('planets and moons push analytic discs every frame', () => {
  const planetPushes = planetSource.match(/Core3D\.pushShaftDiscWorld\(/g) || [];
  assert.ok(planetPushes.length >= 2, 'both DirectPlanet and DirectMoon must push disc occluders');
  assert.match(planetSource, /beginShaftDiscFrame/);
  assert.match(coreSource, /pushShaftDiscWorld\(worldX, worldY, radius, strength = 1, depth = 0, axisX = worldX, axisY = worldY\)/);
  // Głębokość ciała: planety i księżyce tła (perspektywa, z = −50 000) maska rzutuje tam, gdzie je widać.
  // (planeta z ringiem przy pochylonej kamerze — tarcza widoczna R · cos tilt: visScale, ringPlanetTiltFit)
  assert.match(planetSource, /Core3D\.pushShaftDiscWorld\(this\.data\.x, this\.data\.y, visScale, 1, visualZ\)/);
  assert.match(planetSource, /const visScale = scale \* tiltFit;/);
  assert.match(planetSource, /Core3D\.pushShaftDiscWorld\(mx, my, scale, 1, z\)/);
  // Soczewka warpa: tarcza za ciałem w kadrze skoku, siła 1 − β, oś z prawdziwego środka (b.x, b.y); położenie
  // z pikseli soczewki przez lensImageToWorld (worldLens.js — obrót kadru kamery, src/3d/viewRoll.js).
  const lensPushes = planetSource.match(/Core3D\.pushShaftDiscWorld\(lwx, lwy, Math\.max\(1e-3, fit\.size \* k\), real, b\.z, b\.x, b\.y\)/g) || [];
  assert.equal(lensPushes.length, 2, 'planeta i księżyc w soczewce');
  // planety, księżyce, małe ciała i słońce (DECYZJE M5 — słońce to źródło światła: bez tarczy okluzji w masce)
  assert.equal((planetSource.match(/const lw = lensImageToWorld\(L, o\.x, o\.y, [^;]+, _lensWorld\);\s*const k = lw\.k;/g) || []).length, 4);
  // Oś smugi z CPU (uDiscAxis), nie ze środka tarczy w shaderze.
  assert.match(coreSource, /const axis = uDiscAxis\.element\(discIdx\)\.xy\.toVar\(\);/);
  assert.doesNotMatch(coreSource, /const axis = disc\.xy\.sub\(uSunWorld\)/);
});

test('ships push size-sorted hull silhouettes from the hex update loop', () => {
  assert.match(coreSource, /pushShaftHullSdf\(packed, offset = 0\)/);
  assert.match(shipsSource, /Core3D\.beginShaftHullFrame\(\);/);
  assert.match(shipsSource, /Core3D\.pushShaftHullSdf\(shaftOccluderScratch, 0\)/);
  assert.match(shipsSource, /cands\.sort\(\(a, b\) => b\.size - a\.size\)/);
  // Ring-segmenty pomijane — pierscien ma wlasny okrag-okluder.
  assert.match(shipsSource, /entity\.isRingSegment\) continue;/);
  // Budzet kadlubow wg jakosci: hexShips3D staje na nim (nie piecze
  // sylwetek, ktorych pass nie wezmie), render() tnie na wszelki wypadek.
  assert.match(coreSource, /getShaftHullBudget\(\) \{/);
  assert.match(shipsSource, /pushed < shaftHullBudget/);
  assert.match(coreSource, /shaftCfg\.capsuleBudget/);
  // Obrot i skala okludera = skora kadluba (-kat, billboard +kat; obrot sprite'a kadlubow gry = 0).
  assert.match(shipsSource, /const rot = usesBillboardOrientation\(c\.entity\) \? rawAng : -rawAng;/);
  assert.match(shipsSource, /const theta = -\(entityAngle \+ hullSpriteRotation\(entity\)\);/);
});

test('hull occluder is the silhouette distance field, not a capsule chain', () => {
  // Kapsuly nie opisza kolcow, widelca dziobu ani prostokatnej rufy: krotkie
  // pasma zwijaly sie do okregow wystajacych poza kadlub (Atlas: 131 j. za
  // rufa), a promien z najszerszego punktu zostawial pas swiatla przy burcie.
  for (const relic of ['buildHullSegments', 'splitProfileIntoBands', 'HULL_SHAFT_SEGMENTS', '_shaftHullSegments']) {
    assert.ok(!shipsSource.includes(relic), `capsule relic back in hexShips3D.js: ${relic}`);
  }
  assert.ok(!coreSource.includes('HULL_SHAFT_BANDS'), 'capsule band count back in core3d.js');
  assert.ok(shipsSource.includes('HullShadowSdf.acquire(c.grid, now)'), 'hexShips3D must acquire the hull SDF layer');
  // Sylwetka = zywe komorki kadluba ∩ alfa sprite'a (dziury po trafieniach + brak
  // szczeliny od komorek brzegowych wystajacych poza rysowana krawedz).
  assert.ok(hullSdfSource.includes('if (!grid.cellActive[i]) continue;'));
  assert.ok(hullSdfSource.includes('sampleAlphaMap(alphaMap, sx * invW, sy * invH) < HULL_SDF_ALPHA_INSIDE'));
  // Warstwa wazna tylko dla tych samych tablic komorek (zageszczenie magazynu ciala = nowe tablice);
  // sciezka heksow (shards) usunieta 2026-10-19.
  assert.ok(hullSdfSource.includes('return entry.cellsRef === grid.cellX &&'));
  assert.ok(!/\bshards\b/.test(hullSdfSource), 'heksy (shards) wrocily do hullShadowSdf.js');
  assert.ok(hullSdfSource.includes('const sameShape = entry.layer >= 0 && sameGridAs(entry, grid);'));
  // Brzeg prostokata SDF musi byc dalej niz najszerszy polcien.
  const margin = Number(hullSdfSource.match(/HULL_SDF_MARGIN_TEXELS = (\d+);/)?.[1]);
  const soft = Number(hullSdfSource.match(/HULL_SDF_SOFT_TEXELS = (\d+);/)?.[1]);
  const range = Number(hullSdfSource.match(/HULL_SDF_RANGE_TEXELS = (\d+);/)?.[1]);
  assert.ok(soft < margin && margin <= range, 'soft < margin <= range');
});

test('hull shaft starts at the hull edge and only dims the scene', () => {
  // Marsz po SDF od piksela do slonca: promien wchodzacy w kadlub tuz za
  // burta daje pelny cien, polcien rosnie z dystansem od statku.
  assert.ok(hullSdfSource.includes('const w = max(softMax.mul(clamp(t.div(span), 0.0, 1.0)), wMin).toVar();'));
  assert.ok(coreSource.includes('const hullShadow = hullSdfShadow(hullUniforms, worldP, d, sunDist).mul(HULL_SHADOW_STRENGTH).toVar();'));
  // x = powierzchnia (bez samocienia) do kanału R, y = tło (bez pominięcia własnego kadłuba) do kanału G.
  assert.ok(coreSource.includes('const backdropShadow = max(shadow, hullShadow.y).toVar('));
  assert.ok(coreSource.includes('shadow.assign(max(shadow, hullShadow.x));'));
  // Statek tylko przygasza; umbra do czerni zostaje planetom.
  assert.match(coreSource, /const HULL_SHADOW_STRENGTH = 0\.55;/);
  assert.match(coreSource, /shadow\.assign\(max\(shadow, edge\.mul\(fall\)\.mul\(max\(disc\.w, 0\.0\)\)\)\);/);
});

test('planetary rings register analytic circle occluders', () => {
  assert.match(coreSource, /setShaftRingOccluder\(key, cx, cy, radius, reach, strength = 1\)/);
  assert.match(coreSource, /removeShaftRingOccluder\(key\)/);
  // Ring „Halo” (haloRingGame.js): środek obwiedni, zasięg ×1,15 jak dawny ring;
  // rejestracja co klatkę PRZED testem kadru — cień działa także przy ringu poza
  // kadrem — ale dopiero od podpięcia brył (ring.ready): ring-archetyp buduje się
  // w tle i wcześniej kadr miał sam cień niewidocznego ringu (Mars po przylocie).
  // W soczewce warpa (2026-10-19) cień gaśnie z udziałem prawdziwego widoku (siła), zostaje na prawdziwym miejscu.
  assert.match(ringSource, /if \(e\.shadowReady && shadowK > 0\.001\) \{\s*Core3D\.setShaftRingOccluder\?\.\(e\.occluderKey, e\.place\.x, e\.place\.y, ringMid, ringMid \* HALO_GAME\.occluderReachMul, shadowK\);\s*\} else Core3D\.removeShaftRingOccluder\?\.\(e\.occluderKey\);/);
  assert.match(ringSource, /if \(!ok \|\| e\.ring !== ring\) return;\s*e\.shadowReady = true;/);
  assert.match(ringSource, /occluderReachMul: 1\.15/);
  assert.match(ringSource, /Core3D\.removeShaftRingOccluder\?\.\(e\.occluderKey\);/);
  const updateFrom = ringSource.indexOf('update(dt, cam, opts = {}) {');
  const registerAt = ringSource.indexOf('Core3D.setShaftRingOccluder?.(e.occluderKey');
  const gateAt = ringSource.indexOf('const inView =', updateFrom);
  assert.ok(updateFrom >= 0 && registerAt > updateFrom && gateAt > registerAt,
    'ring occluder must be registered before the view gate');
  // Pas cienia ringu na tarczy planety idzie za smugą ringu (ten sam klucz w Core3D).
  assert.match(coreSource, /hasShaftRingOccluder\(key\) \{ return !!key && this\.shaftRings\.has\(key\); \}/);
  assert.match(planetSource, /this\._ringOccluderKey = `halo:\$\{this\.name\}`;/);
});

test('asteroid belt darkens the sun through the field map, rocks under the plane cast no shaft discs', () => {
  // Zadanie 21: pas z dema WebGPU — mrok gęstego pola = mapa transmitancji pola w masce
  // słońca (co klatkę, gdy mapa ważna); skały gry leżą POD płaszczyzną (z = −1,45 r),
  // więc nie przesłaniają słońca statkom — dawne dyski dużych skał odeszły ze starym polem.
  assert.match(beltSource, /if \(m\.valid\) Core3D\.setSunOcclusionField\(this\.fieldMap\.texture, /);
  assert.match(beltSource, /Core3D\.clearSunOcclusionField\(\);/);
  assert.ok(!beltSource.includes('pushShaftDiscWorld'), 'skały pasa bez dysków w smugach słońca');
});

test('escape menu exposes off/low/medium/high shadow shafts option', () => {
  for (const level of ['off', 'low', 'medium', 'high']) {
    assert.ok(gameSource.includes(`data-shaft-q="${level}"`), `missing menu chip for ${level}`);
  }
  assert.match(gameSource, /sc_shadow_shafts/);
  assert.match(gameSource, /window\.Core3DShaftQuality/);
  // Presety: fast -> low, ultrafast -> off, base -> zapisany poziom.
  assert.match(gameSource, /setShadowShaftsQuality\?\.\('low'\)/);
  assert.match(gameSource, /setShadowShaftsQuality\?\.\('off'\)/);
});

test('sun shadow mask module shares uniform nodes and keeps the backdrop tint', async () => {
  const THREE = await import('three/webgpu');
  const mask = await import('../src/3d/sunShadowMask.js');
  const uniforms = mask.attachSunShadowUniforms({ own: { value: 1 } });
  // TE SAME obiekty co w module — Core3D ustawia je raz na klatke dla wszystkich.
  assert.equal(uniforms.uSunShadowMap, mask.sunShadowUniforms.uSunShadowMap);
  assert.equal(uniforms.uSunShadowTexel, mask.sunShadowUniforms.uSunShadowTexel);
  assert.equal(uniforms.uSunShadowOn, mask.sunShadowUniforms.uSunShadowOn);
  assert.equal(uniforms.uSunShadowFill, mask.sunShadowUniforms.uSunShadowFill);
  assert.equal(uniforms.own.value, 1);
  assert.deepEqual([...mask.SUN_SHAFT_BACKDROP_TINT], [0.06, 0.10, 0.16]);
  // Otoczenie w pelnym cieniu: widoczny cien, ale nie czarna kaluza (dawniej ×0,06).
  assert.equal(mask.SUN_SHADOW_FILL, 0.4);
  assert.equal(mask.sunShadowUniforms.uSunShadowFill.value, mask.SUN_SHADOW_FILL);
  assert.equal(uniforms.uFieldFillCut, mask.sunShadowUniforms.uFieldFillCut);
  assert.equal(mask.sunShadowUniforms.uFieldFillCut.value, mask.FIELD_FILL_CUT);
  // Port WebGPU (zadanie 03): wspólne WĘZŁY TSL z tym samym API `.value` — tekstura
  // maski (węzeł bazowy z uv-atrapą: bez macierzy uv) i uniformy w grupie renderu
  // (jeden zapis na render() dla wszystkich materiałów).
  const U = mask.sunShadowUniforms;
  assert.equal(U.uSunShadowMap.isTextureNode, true);
  assert.equal(U.uSunShadowMap.updateMatrix, false);
  assert.ok(U.uSunShadowMap.value?.isTexture, 'maska zastępcza zanim Core3D poda cel');
  for (const k of ['uSunShadowOn', 'uSunShadowFill', 'uFieldFillCut', 'uSunShadowTexel']) {
    assert.equal(U[k].isUniformNode, true, k);
    assert.equal(U[k].groupNode?.name, 'render', `${k} w grupie renderu`);
  }
  // Legacy GLSL (sunShadowMaskGLSL.js — od portu Z4/Z5/Z7 bez importerów; TSL nie re-eksportuje):
  // tekst bez zmian, barwa smugi = SUN_SHAFT_BACKDROP_TINT.
  const legacy = await import('../src/3d/sunShadowMaskGLSL.js');
  assert.equal(mask.SUN_SHADOW_GLSL, undefined, 'sunShadowMask.js bez re-eksportu GLSL');
  const tint = mask.SUN_SHAFT_BACKDROP_TINT.map((v) => Number(v).toPrecision(6)).join(', ');
  assert.ok(legacy.SUN_SHADOW_GLSL.includes(`vec3(${tint})`), 'barwa smugi w legacy GLSL = SUN_SHAFT_BACKDROP_TINT');
  assert.match(legacy.SUN_SHADOW_GLSL, /float sunFill\(float vis\) \{\s*return mix\(uSunShadowFill, 1\.0, vis\) \* \(1\.0 - fieldDarkness\(\) \* uFieldFillCut\);/);
  assert.match(legacy.SUN_SHADOW_GLSL, /float sunVisibility\(\)/);
  assert.match(legacy.SUN_SHADOW_GLSL, /vec3 sunShaftBackdrop\(vec3 color\)/);
  const maskSource = readFileSync(new URL('../src/3d/sunShadowMask.js', import.meta.url), 'utf8');
  assert.doesNotMatch(maskSource, /gl_FragCoord\.xy \*|textureLod\(|#include|onBeforeCompile = /, 'sunShadowMask.js bez GLSL');
  // Wbudowane materiały: hak w polach materiału (NodeLibrary.fromMaterial kopiuje je na
  // materiał węzłowy), osobny klucz programu = klucz klasy + rodzaj haka.
  const std = new THREE.MeshStandardMaterial();
  assert.equal(mask.applySunShadowToBuiltinMaterial(std, 'direct'), std, 'sygnatura bez zmian: ten sam materiał');
  assert.equal(typeof std.setupLightingModel, 'function');
  assert.equal(std.outputNode, undefined);
  assert.match(std.customProgramCacheKey(), /\|sunShadow:direct$/);
  const dust = new THREE.PointsMaterial();
  mask.applySunShadowToBuiltinMaterial(dust, 'backdrop');
  assert.equal(dust.outputNode?.isNode, true);
  assert.match(dust.customProgramCacheKey(), /\|sunShadow:backdrop$/);
  // Materiał węzłowy dostaje hak wprost, a klucz zostaje kluczem jego grafu + hak.
  const nodeMat = new THREE.MeshStandardNodeMaterial();
  const plainKey = nodeMat.customProgramCacheKey();
  mask.applySunShadowToBuiltinMaterial(nodeMat, 'direct');
  assert.equal(nodeMat.customProgramCacheKey(), `${plainKey}|sunShadow:direct`);
});

test('lit surfaces lose the sun term and dim fill; lights, glow and heat stay', () => {
  // Port WebGPU (zadanie 04): kadłuby, odłamki belek i smugi wraków w TSL (szczątki GPU heksów usunięte
  // 2026-10-19). Maska słońca przez JEDNO miejsce importu (hexShips3D.tsl.js — od zadania 03 funkcje
  // TSL z sunShadowMask.js); tu pilnujemy, KTÓRE człony ją czytają.
  const tsl = readFileSync(new URL('../src/3d/hexShips3D.tsl.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const hullFragment = tsl.slice(tsl.indexOf('function hullFragmentNode(opts)'), tsl.indexOf('// Offset fragmentu od początku mesha'));
  assert.ok(hullFragment.length > 0, 'hull graph missing');
  assert.match(hullFragment, /const sunVis = sunVisibility\(\)\.toVar\(\);/);
  assert.match(hullFragment, /const lightMul = HULL_SHARED\.uDayAmbient\.mul\(sunFill\(sunVis\)\)\.add\(dayDiffuse\.mul\(HULL_SHARED\.uDayDiffuseMul\)\.mul\(sunVis\)\);/);
  assert.match(hullFragment, /color\.addAssign\(vec3\(spec\.mul\(HULL_SHARED\.uSpecularMul\)\.mul\(litMask\)\.mul\(sunVis\)\)\);/);
  // Glow z koloru w pelnym sloncu — niebieskie elementy nie gasna w cieniu.
  assert.match(hullFragment, /const isGlowing = step\(0\.6, sunlitColor\.z\)\.mul\(step\(sunlitColor\.x, 0\.5\)\);/);
  // Odblask slonca w lakierze gasnie, odbicie nieba zostaje.
  assert.match(hullFragment, /const lobe = pow\(RdotL, glintExp\)[\s\S]*?\.mul\(sheenExp\.div\(L\.uLacquerC\.x\)\)\)\.mul\(sunVis\);/);
  // Swiatla statku, stres i zar NIE widza maski.
  const lightsLoop = hullFragment.slice(hullFragment.indexOf('Loop({ start: int(0), end: int(P.uShipLightCount)'));
  assert.ok(lightsLoop.length > 0 && !/sunVis|sunFill|sunVisibility/.test(lightsLoop), 'ship lights and heat must ignore the mask');
  // Jedno miejsce importu maski dla kadłubów, odłamków belek i smug wraków — funkcje TSL
  // biblioteki (zadanie 03), bez zastępnika z pełnym słońcem.
  assert.match(tsl, /import \{ fieldDarkness, sunFill, sunShadeUnlit, sunVisibility \} from '\.\/sunShadowMask\.js';/);
  assert.match(tsl, /export \{ fieldDarkness, sunFill, sunShadeUnlit, sunVisibility \};/);
  assert.doesNotMatch(tsl, /export const sunVisibility = \(\) => float\(1\.0\)/, 'zastępnik pełnego słońca wrócił');
  const plates = readFileSync(new URL('../src/3d/hullDebris3D.js', import.meta.url), 'utf8');
  assert.match(plates, /import \{ sunFill, sunVisibility \} from '\.\/hexShips3D\.tsl\.js';/);
  assert.match(plates, /uniforms\.uAmbient\.mul\(sunFill\(sunVis\)\)\.add\(diffuse\.mul\(uniforms\.uDiffuse\)\)/);

  const impostorSource = readFileSync(new URL('../src/3d/hexBodyImpostorBatch.js', import.meta.url), 'utf8');
  assert.match(impostorSource, /import \{ sunShadeUnlit \} from '\.\/hexShips3D\.tsl\.js';/);
  assert.match(impostorSource, /sunShadeUnlit\(aColor\.mul\(/);

  // Model 3D mostka (port WebGPU, zadanie 15: TSL w bridge3D.tsl.js): otoczenie
  // przez sunFill, słońce i własny cień przez sunVisibility; cień na kadłubie gaśnie bez słońca.
  const bridgeSource = readFileSync(new URL('../src/3d/bridge3D.tsl.js', import.meta.url), 'utf8');
  assert.match(bridgeSource, /const hullLight = U\.uB3Light\.x\.mul\(sunFill\(sunVis\)\)\.add\(vHull\.x\.sub\(U\.uB3Light\.x\)\.mul\(sunVis\)\);/);
  assert.match(bridgeSource, /const dif = max\(0\.0, NdotL\)\.mul\(U\.uB3Light\.y\)\.mul\(sh\)\.mul\(sunVis\);/);
  assert.match(bridgeSource, /const dark = float\(1\.0\)\.sub\(sh\)\.mul\(U\.uB3Shadow\.y\)\.mul\(sunVisibility\(\)\)\.add\(float\(1\.0\)\.sub\(ao\)\)\.toVar\(\);/);
  assert.match(bridgeSource, /mul\(mix\(1\.0, sh, U\.uB3Shadow\.w\.mul\(sunVis\)\)\)/);
});

test('emitters and the Halo ring never read the sun shadow mask', () => {
  const read = (rel) => readFileSync(new URL(`../src/3d/${rel}`, import.meta.url), 'utf8');
  // Emisja swieci w cieniu jak poza nim — to one maja rozswietlac umbre.
  // Efekty broni (zadanie 17): pociski, smugi i wiązki z dema bronie-webgpu (src/3d/weapons/).
  for (const rel of ['mainExhaust3D.js', 'warpPlume3D.js', 'engineExhaustBatch.js',
    'fxParticles3D.js', 'shipLights3D.js', 'shield/shieldPool.js', 'shield3D.js', 'bridgeFx3D.js',
    'weapons/projectiles.js', 'weapons/trails.js', 'weapons/beams.js', 'weapons/recipes.js', 'weapons/weaponFx.js']) {
    assert.ok(!/sunShadowUniforms|SUN_SHADOW_GLSL|sunVisibility/.test(read(rel)), `${rel} must not read the sun shadow mask`);
  }
  // Pule cząstek broni: emisja (ADD, SPARK, ARC, DIST) bez maski; oświetlane słońcem dym i odłamki
  // gaszą człon słońca maską (sunVisibility), a otoczenie przez sunFill — jak materiały kadłubów.
  const gpuFx = read('weapons/gpuFx.js');
  const body = (name) => gpuFx.slice(gpuFx.indexOf(`  ${name}() {`), gpuFx.indexOf('\n  }\n', gpuFx.indexOf(`  ${name}() {`)));
  for (const name of ['_addMaterial', '_sparkMaterial', '_distMaterial', '_arcMaterial']) {
    assert.ok(!/sunVisibility|sunFill/.test(body(name)), `gpuFx ${name}: emisja nie czyta maski słońca`);
  }
  assert.match(body('_smokeMaterial'), /sunVisibility\(\)[\s\S]*sunFill\(sunVis\)/);
  assert.match(body('_debrisMaterial'), /U\.sunCol\.mul\(0\.35\)\.mul\(shade\)\.mul\(sunVis\)/);
  // Ring ma wlasny model slonca (zacmienie + cien scian, slonce 49°).
  const ringFiles = ['haloRingGLSL.js', 'haloRingGame.js', 'index.js', 'haloRingTerrain.js', 'haloRingCity.js', 'haloRingMegastructure.js'];
  for (const rel of ringFiles) {
    assert.ok(!/sunShadowUniforms|SUN_SHADOW_GLSL|sunVisibility/.test(read(`haloRing/${rel}`)), `haloRing/${rel} must keep its own sun model`);
  }
  // Okrag ringu tylko w kanale tla — powierzchnia (R) konczy sie na kadlubach.
  assert.match(coreSource, /const surfaceShadow = float\(shadow\)\.toVar\(\);[\s\S]*If\(insideDisc\.lessThan\(0\.5\), \(\) => \{[\s\S]*backdropShadow\.assign\(max\(backdropShadow, ringShade\)\);[\s\S]*const backdropOut = clamp\(backdropShadow, 0\.0, 1\.0\)\.mul\(uShaftGain\)\.toVar\(\);/);
});

test('backdrop keeps the long shaft; ring-anchored bodies get eclipses', () => {
  // Port WebGPU (zadanie 05): mgławica, gwiazdy i ciała niebieskie w TSL (planet3d.assets.tsl.js). Maska słońca
  // przez JEDNO miejsce w module (do zadania 03 zastępnik: pełne słońce, tło bez smugi — potem import z
  // sunShadowMask.js); tu pilnujemy, KTÓRE człony ją czytają.
  const planetTsl = readFileSync(new URL('../src/3d/planet3d.assets.tsl.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const maskSites = planetTsl.match(/^(?:const sunVisibility = |const sunShaftBackdrop = |import \{[^}]*\bsun(?:Visibility|ShaftBackdrop)\b[^}]*\} from '\.\/sunShadowMask\.js';)/gm) || [];
  assert.ok(maskSites.length >= 1 && maskSites.length <= 2, 'maska słońca w jednym miejscu modułu (zastępnik albo import)');
  assert.ok(!/SUN_SHADOW_GLSL|attachSunShadowUniforms/.test(planetSource), 'planety bez GLSL maski');
  // Tło: długa smuga cienia na mgławicy i gwiazdach.
  assert.match(planetTsl, /return vec4\(sunShaftBackdrop\(color\.mul\(boost\)\), 1\.0\);/);
  // Gwiazdy: punkty i smugi warpa (zadanie 22) — obie gałęzie ze smugą tła.
  assert.match(planetTsl, /const finalColor = sunShaftBackdrop\(vColor\)\.toVar\(\);/);
  assert.match(planetTsl, /sunShaftBackdrop\(tint\)/);
  // Planety tla (perspektywa, z = -50 000) nie czytaja maski liczonej w plaszczyznie gry.
  assert.match(planetSource, /uSunShadowRecv: \{ value: this\.isRingAnchored \? 1\.0 : 0\.0 \}/);
  // Planeta przy ringu: zaćmienie gasi dzień (światło słońca, mgiełkę i łunę zachodu — w cieniu zapalają
  // się miasta), chmury, poświatę; poświata limbu — do połowy.
  assert.match(planetTsl, /const sunVisP = mix\(1\.0, sunVisibility\(\), U\.uSunShadowRecv\)\.toVar\(\);[\s\S]*?\.mul\(sunT\)\.mul\(sunVisP\);/);
  assert.match(planetTsl, /const cityOn = float\(1\.0\)\.sub\(smoothstep\([^)]*\)\.mul\(sunVisP\)\);/);
  assert.match(planetTsl, /const sunVisC = mix\(1\.0, sunVisibility\(\), U\.uSunShadowRecv\)\.toVar\(\);\s*const lit = smoothstep\([^)]*\)\.mul\(sunVisC\)/);
  assert.match(planetTsl, /glow\.mulAssign\(mix\(1\.0, sunVisibility\(\), U\.uSunShadowRecv\.mul\(0\.5\)\)\);/);
  assert.match(planetSource, /if \(this\.isRingAnchored\) applySunShadowToBuiltinMaterial\(material, 'direct'\);/);
});
