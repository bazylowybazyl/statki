import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Strażnik JEDNEGO renderera (port WebGPU, zadanie 20). Historia: każde initOverlay tworzyło
// własny THREE.WebGLRenderer, więc przy strzelaniu przeglądarka przełączała się między
// trzema kontekstami na klatkę (Core3D + efekty + rakiety) — pomiar usera: „Overlay FX 3D”
// 0,22 ms na postoju → 3,45 ms przy ogniu. Potem rakiety weszły do kontekstu efektów (warstwa
// raw), w zadaniach 17–19 efekty broni, iskry, rakiety i Supernowa przeszły do sceny Core3D,
// a w zadaniu 20 ostatni efekt overlaya (wybuch reaktora) i sam overlay (drugi renderer,
// EffectComposer, bloom overlaya, kanwa `overlay3d`) zniknęły: jeden renderer, jedna kanwa 3D,
// jeden bloom. Od kroku 0 nowej gry 3D (2026-12-13) stron gry pilnujemy na index.html i gra.html (gdy jest) — dawne
// asercje kleju starego index.html (kanwy #game-root, wpięcie rakiet i wybuchów) są w tagu checkpoint-stara-gra-2026-12-13.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1 ');
const STRONY_GRY = ['index.html', 'gra.html'].filter((p) => existsSync(new URL(`../${p}`, import.meta.url)));

function jsFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) jsFiles(path, out);
    else if (/\.m?js$/.test(name)) out.push(path);
  }
  return out;
}

test('w grze jeden renderer: WebGPURenderer tylko w core3d.js, żadnego WebGLRenderer', () => {
  const root = fileURLToPath(new URL('../src', import.meta.url));
  const webgl = [];
  const webgpu = [];
  for (const path of jsFiles(root)) {
    const src = code(readFileSync(path, 'utf8'));
    const rel = path.slice(root.length + 1).replace(/\\/g, '/');
    if (/new\s+(THREE\.)?WebGLRenderer\s*\(/.test(src)) webgl.push(rel);
    if (/new\s+(THREE\.)?WebGPURenderer\s*\(/.test(src)) webgpu.push(rel);
  }
  assert.deepEqual(webgl, [], 'WebGLRenderer w src/ (drugi kontekst obok Core3D)');
  assert.deepEqual(webgpu, ['3d/core3d.js'], 'WebGPURenderer tylko w Core3D');
  for (const p of STRONY_GRY) {
    assert.doesNotMatch(code(read(p)), /new\s+(THREE\.)?(WebGLRenderer|WebGPURenderer)\s*\(/, `${p} tworzy renderer poza Core3D`);
  }
  assert.doesNotMatch(read('assets/css/main.css'), /overlay3d/, 'CSS kanwy overlaya');
});

test('overlay efektów usunięty: moduł, wpięcie w stronach gry, bloom overlaya', () => {
  assert.equal(existsSync(new URL('../src/effects3d/overlay.js', import.meta.url)), false, 'src/effects3d/overlay.js');
  for (const p of STRONY_GRY) {
    const page = code(read(p));
    assert.doesNotMatch(page, /initOverlay|startOverlay3D|overlay3D|resizeOverlay3D|rocketOverlay3D|splitOverlayContexts|overlayView|withRawLayer/, p);
    assert.doesNotMatch(page, /EffectComposer|UnrealBloomPass/, p);
  }
  // Parametry bloomu overlaya (dawny drugi bloom) — bez odbiorcy, usunięte z bloomConfig (panel bloomu F12 usunięty
  // w całości 2026-10-19).
  assert.doesNotMatch(code(read('src/3d/bloomConfig.js')), /overlay/i);
  // Kubełek PerfHUD „Overlay FX 3D” — został sam lot rakiet (wybuchy liczy render Core3D).
  const hud = read('src/ui/perfHud.js');
  assert.doesNotMatch(hud, /overlayFxTime|Overlay FX 3D/);
});

// Port WebGPU, zadanie 19: rakiety (lot: rocketSystem3D, wygląd: src/3d/rockets/) i iskry
// (SparkSystem3D) w scenie Core3D; wybuchy (2026-10-07: src/3d/explosions/ — gaz 3D, pule gry; zastąpiły
// reactorblow.js, „tragiczne, do usunięcia”) też jako krok klatki efektów.
test('rakiety, iskry i wybuchy WebGPU w scenie Core3D (kroki klatki efektów)', () => {
  assert.equal(existsSync(new URL('../src/effects3d/reactorblow.js', import.meta.url)), false, 'stary wybuch usunięty');
  const blow = code(read('src/3d/explosions/explosionFx.js'));
  assert.match(blow, /core\.addFxStep\(this\.step\)/);
  assert.doesNotMatch(blow, /overlay3D|WebGLRenderer|WebGPURenderer|new THREE\.RenderPipeline/);
  // Rozpad stacji uruchamia wybuchy fabryką (bez oddawania efektu tickowi overlaya).
  assert.doesNotMatch(code(read('src/vfx/destruction3D.js')), /overlay3D/);
});
