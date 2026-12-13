import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Strażnicy poprawek błędów z audytu rysowania (2026-09-23): regexy w stylu repo
// (moduły z WebGL nie wczytają się w node). Testy degradacji heks-asteroid
// odeszły ze starym polem (zadanie 21 portu WebGPU).

// CRLF → LF: regexy niżej liczą na `\n`, a checkout z core.autocrlf daje CRLF.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// Fala z refrakcją (dawne window.trigger3DShockwave) była od 2026-09-24 tylko dla rakiet
// supernova; od zadania 19 (port WebGPU) nie ma jej wcale — Yamato, wybuchy reaktorów
// i rozpad stacji jej nie odpalają, a rakiety zgłaszają źródła zniekształceń Core3D.
// Wybuchy WebGPU (2026-10-07, src/3d/explosions/ — zastąpiły reactorblow.js): fala to SAMA refrakcja i gorące
// powietrze — źródła zniekształceń Core3D w ŚWIECIE gry (bez świecącego okręgu, bez dawnej fali overlaya).
const code = (path) => read(path).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

// Port WebGPU, zadanie 19: fale, implozja i gorące powietrze rakiet (także Supernowej) to źródła
// zniekształceń Core3D (src/3d/fx/distortion.js) zgłaszane w ŚWIECIE gry — oś y odwraca commit
// źródeł (behawioralnie: tests/rocketFx.test.mjs); rakiety nie wołają już pushHeatHazeWorld ani
// dawnej fali trigger3DShockwave (fala Supernowej = sama refrakcja, bez świecącego obrysu).
test('fala i haze wybuchów w świecie gry (zniekształcenia Core3D); rakiety i Supernowa przez zniekształcenia Core3D', () => {
  const blow = code('src/3d/explosions/explosionFx.js');
  assert.match(blow, /field\.shock\(x, y, fr,/, 'fala wybuchu: źródło zniekształceń w świecie gry (x, y), sama refrakcja');
  assert.match(blow, /field\.heat\(x, y, R \*/, 'haze wybuchu: źródło zniekształceń w świecie gry (x, y)');
  assert.doesNotMatch(blow, /pushHeatHazeWorld|trigger3DShockwave|useShockwave3D/, 'wybuchy bez starego haze i fali');
  const rockets = code('src/game/rockets/rocketSim.js');
  assert.doesNotMatch(rockets, /pushHeatHazeWorld|trigger3DShockwave|makeSupernovaMissileBlow/, 'rakiety bez starego haze i fali');
  const fx = code('src/3d/rockets/effects.js');
  assert.match(fx, /field\.shock\(this\.sx\[i\] \+ S\[o \+ 6\] \* a, this\.sy\[i\] \+ S\[o \+ 7\] \* a,/, 'fala w świecie gry (x, y), nie w osi sceny');
  assert.match(fx, /field\.implode\(this\.nvx\[i\], this\.nvy\[i\],/);
  assert.match(fx, /field\.heat\(this\.hx\[i\] \+ H\[o \+ 3\] \* a, this\.hy\[i\] \+ H\[o \+ 4\] \* a,/);
  // Yamato i reszta broni (zadanie 17): receptury z dema bronie-webgpu (src/3d/weapons/) — fala
  // to zniekształcenie Core3D (pula DIST, sama refrakcja — decyzja 2026-09-27: efekty z dema),
  // nigdy dawna fala overlaya trigger3DShockwave.
  for (const f of ['recipes.js', 'weaponFx.js', 'gpuFx.js']) {
    assert.doesNotMatch(code(`src/3d/weapons/${f}`), /trigger3DShockwave|sw3d\(/, `${f}: broń bez fali overlaya`);
  }
  assert.doesNotMatch(code('src/3d/core3d.js'), /Shockwave3DManager|trigger3DShockwave|refractionTarget/, 'Core3D bez fali z refrakcją');
});

// Dawny bloom overlaya dostawał od efektów modyfikatory (Supernowa podbijała, Yamato przygaszało)
// liczone co klatkę od bazy — bez zapisu/przywracania konfiguracji (dwa niezależne „zapisz /
// przywróć” psuły bloom do końca sesji). Od zadania 20 overlaya nie ma; efekty ruszają post
// Core3D tylko przez Core3D.fx.post (kasowany co klatkę), a konfiguracji bloomu nie zapisuje nikt.
test('bloom tylko Core3D: efekty przez Core3D.fx.post, bez zapisu/przywracania bazy', () => {
  assert.doesNotMatch(code('src/3d/explosions/explosionFx.js') + code('src/3d/gas/gasVolume.js') + code('src/3d/gas/gasEmbers.js'), /setBloomConfig|setBloomModifier|DevVFX/);
  // Yamato nie jest już w overlayu (zadanie 17 — receptura WeaponFx w Core3D): bez modyfikatora
  // i bez zapisu konfiguracji bloomu.
  const weaponFx = code('src/3d/weapons/weaponFx.js') + code('src/3d/weapons/recipes.js');
  assert.doesNotMatch(weaponFx, /setBloomConfig|setBloomModifier|__yamatoBloomSuppression/);
  // Supernowa (zadanie 19) nie jest już w overlayu: podbicie bloomu i przygaszenie idą przez
  // Core3D.fx.post (kasowane co klatkę efektów), bez zapisu/przywracania konfiguracji bloomu.
  const rocketFx = code('src/3d/rockets/rocketFx.js');
  assert.match(rocketFx, /if \(d\.bloomBoost > post\.bloomBoost\) post\.bloomBoost = d\.bloomBoost;/);
  assert.doesNotMatch(rocketFx, /setBloomConfig|DevVFX/);
  assert.match(code('src/3d/fx/fxFrame.js'), /this\.post\.exposure = 1;\s*this\.post\.bloomBoost = 0;/, 'post efektów kasowany co klatkę');
});

// Skóra kadłuba na belkach (dawne updateEntityMesh / getGridActiveExtent siatki heksów usunięte 2026-10-19).
test('updateBeamSkinMesh: po nowym ciele dane encji od nowa; nowe dane przed zwolnieniem starych', () => {
  const hex = read('src/3d/hexShips3D.js');
  const fn = hex.match(/function updateBeamSkinMesh\(entity, data, camX, camY, cameraZoom\) \{[\s\S]*?\n}\n/)?.[0] || '';
  assert.ok(fn.length > 0);
  assert.match(fn, /let mesh = data\.mesh;/);
  assert.match(fn, /data\.hull !== hull \|\| data\.body !== hull\.body/);
  assert.match(fn, /data = createBeamSkinMesh\(entity\);\s*disposeMeshData\(previous\);\s*if \(!data\) return;\s*mesh = data\.mesh;/);
  // Pętla rysowania stempluje klatkę na AKTUALNYCH danych (updateBeamSkinMesh mógł je podmienić).
  assert.match(hex, /\(state\.entityMeshes\.get\(entity\) \|\| data\)\.lastDrawFrame = frameId;/);
});

test('wraki/fragmenty: smuga i cienie z obrysu żywych węzłów, nie ze sprite rodzica', () => {
  const hex = read('src/3d/hexShips3D.js');
  assert.match(hex, /if \(!allowsSolidArmorLod\(entity\)\) \{\s*const mm = body\._boundsMinMax;/);
  assert.match(hex, /const bodyRadiusPx = Math\.max\(halfW, halfH\) \* zoomPx;/);
  assert.match(hex, /if \(entity\.isWreck === true \|\| grid\.isFragment === true\) \{[\s\S]{0,300}?const mm = entity\.beamHull\.body\._boundsMinMax;/,
    'selekcja cieni wraków/fragmentów');
});

// Port WebGPU, zadanie 19: dawne RocketFireGPU / RocketSmokeGPU zastąpił dym compute z dema
// rakiet; pierścienie z wysyłką zakresów (iskry, łuki) mają test zachowania w
// tests/rocketFx.test.mjs („pierścień: zawinięcie = dwa wycinki, bez pełnego bufora”).
test('cząstki rakiet: stare pule uploadu CPU zastąpione (dym compute, pierścienie z zakresami)', () => {
  const rockets = code('src/game/rockets/rocketSim.js');
  assert.doesNotMatch(rockets, /RocketFireGPU|RocketSmokeGPU|fireGPU|smokeGPU/);
  assert.match(code('src/3d/rockets/smoke.js'), /this\._qRange\.count = n \* 16;/, 'zlecenia dymu: jeden zakres na stałe, tylko zapisana część');
  for (const path of ['src/3d/rockets/sparks.js', 'src/3d/rockets/arcs.js']) {
    assert.match(code(path), /import \{ ringAttr, RingUpload \} from '\.\/ringUpload\.js';/, `${path}: pierścień przez ringUpload`);
    assert.doesNotMatch(code(path), /_wrapped|addUpdateRange/, `${path}: bez pełnego bufora po zawinięciu`);
  }
  assert.match(code('src/3d/rockets/ringUpload.js'), /at\.clearUpdateRanges = \(\) => \{\};/, 'zakresy na stałe (bez push na klatkę)');
});

test('destrukcja stacji nie rusza zasobów szablonu GLB', () => {
  assert.match(read('src/3d/stations3D.js'), /o\.geometry\.userData\.__sharedTemplateAsset = true;/);
  const d3 = read('src/vfx/destruction3D.js');
  assert.match(d3, /child\.material = Array\.isArray\(child\.material\)\s*\? child\.material\.map\(_cloneOwnedMaterial\)\s*: _cloneOwnedMaterial\(child\.material\);/);
  const debris = read('src/vfx/destructionDebrisManager.js');
  assert.match(debris, /!child\.geometry\.userData\?\.__sharedTemplateAsset/);
  assert.match(debris, /!m\.userData\?\.__sharedTemplateAsset/);
});
