// Mostek 3D w „widoku gry” z pochyleniem (src/3d/tsl/pochylenieFg.js; generator kadłubów i demo miasta — mostki
// pochylają się razem z miastem 3D): WGSL bryły budowany w Node bez GPU. Strażnik pułapki 39 (reguła webgpu-tsl):
// pozycja wierzchołka liczona BEZ WARUNKU — wspólny węzeł pozycji widoku zbudowany najpierw w gałęzi perspektywy
// wektora widoku dawał w kamerze ortho pozycję z nieprzypisanej zmiennej (wszystkie mostki znikały, bez błędu).
// Wyłączone pochylenie (gra) = dzisiejszy wierzchołek (select, nie mnożenie przez s = 1).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
window.wrecks = window.wrecks || [];
const THREE = await import('three/webgpu');
const { Bridge3D } = await import('../src/3d/bridge3D.js');
const { LEAN_FG_DEFAULTS, leanFgGain, leanFgCameraHeight } = await import('../src/3d/tsl/pochylenieFg.js');
const { HULL_CITY3D_TUNE } = await import('../src/3d/hullCity3D/hullCity3D.js');

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;

function buildWGSL(mesh) {
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(mesh.geometry, mesh.material), renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.OrthographicCamera();
  b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

const mainOf = (src) => src.slice(src.indexOf('fn main'));

/**
 * Zmienne `nodeVarN` czytane, zanim KAŻDA ścieżka je przypisała: przypisanie tylko w jednej gałęzi if (bez drugiej)
 * nie liczy się po wyjściu z bloku; w obu gałęziach if / else — liczy się.
 */
function unassignedUses(main) {
  const body = main.slice(main.indexOf('// code'));
  const stack = [{ set: new Set(), kind: 'root' }];
  const bad = [];
  const has = (v) => stack.some((f) => f.set.has(v));
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (/^\}\s*else\s*\{$/.test(line)) {
      const f = stack.pop();
      stack.push({ set: new Set(), kind: 'else', ifSet: f.set });
      continue;
    }
    if (line === '}') {
      const f = stack.pop();
      if (f.kind === 'else') for (const v of f.set) if (f.ifSet.has(v)) stack[stack.length - 1].set.add(v);
      continue;
    }
    const lhs = line.match(/^(nodeVar\d+) = /);
    const rhs = lhs ? line.slice(line.indexOf('=') + 1) : line;
    for (const m of rhs.matchAll(/\bnodeVar\d+\b/g)) if (!has(m[0])) bad.push(`${m[0]}: ${line.slice(0, 100)}`);
    if (lhs) stack[stack.length - 1].set.add(lhs[1]);
    if (/^if\s*\(.*\{$/.test(line)) stack.push({ set: new Set(), kind: 'if' });
  }
  return bad;
}

test('bryła mostka: zmienne wierzchołka przypisane na każdej ścieżce przed użyciem; pochylenie wyborem, nie mnożeniem', () => {
  assert.ok(Bridge3D.attach(new THREE.Scene()));
  try {
    const K = Bridge3D.kinds[0];
    const { vertex } = buildWGSL(K.mesh);
    const main = mainOf(vertex);
    assert.deepEqual(unassignedUses(main), [], 'zmienna czytana przed przypisaniem (pułapka 39)');
    // pozycja = rzut × (widok × instancja) × pozycja — poza gałęzią (wcięcie jednego poziomu w main)
    assert.match(main, /\n\tnode(?:Var|Const)\d+ = \( render\.cameraProjectionMatrix \* \( node(?:Var|Const)\d+ \* vec4<f32>\( position, 1\.0 \) \) \);/);
    // pochylenie: gałąź po włączniku (uniform > 0,5), druga gałąź przepisuje rzut bez zmian
    assert.match(main, /node(?:Var|Const)\d+ = vec4<f32>\( node(?:Var|Const)\d+\.xy, \( node(?:Var|Const)\d+\.z \* node(?:Var|Const)\d+ \), \( node(?:Var|Const)\d+\.w \* node(?:Var|Const)\d+ \) \);/);
    // cień na kadłubie i okna FG — bez pochylenia w shaderze (cień leży na płaszczyźnie, okna liczy CPU)
    assert.equal(Bridge3D.uniforms.uB3Lean.value.x, 0, 'domyślnie wyłączone (gra)');
  } finally {
    Bridge3D.dispose();
  }
});

test('przesada pochylenia: CPU = wzór shadera i miasta 3D (1× z bliska, g przy całym okręcie, log Hc pomiędzy)', () => {
  // te same liczby co miasto 3D (HULL_CITY3D_TUNE.lean*) — mostek pochyla się razem z miastem
  assert.equal(LEAN_FG_DEFAULTS.gain, HULL_CITY3D_TUNE.leanGain);
  assert.equal(LEAN_FG_DEFAULTS.byZoom, HULL_CITY3D_TUNE.leanByZoom);
  assert.equal(LEAN_FG_DEFAULTS.nearHc, HULL_CITY3D_TUNE.leanNearHc);
  assert.equal(LEAN_FG_DEFAULTS.farHc, HULL_CITY3D_TUNE.leanFarHc);
  assert.equal(LEAN_FG_DEFAULTS.minS, HULL_CITY3D_TUNE.leanMinS);
  const lean = { on: true, gain: 6, byZoom: true };
  assert.equal(leanFgGain(800, lean), 1);
  assert.equal(leanFgGain(9000, lean), 6);
  const mid = Math.sqrt(1200 * 7000);
  assert.ok(Math.abs(leanFgGain(mid, lean) - 3.5) < 1e-9, 'połowa drogi po log Hc');
  assert.equal(leanFgGain(3000, { on: true, gain: 4, byZoom: false }), 4, 'przesada stała');
  assert.equal(leanFgGain(3000, { on: false }), 1, 'wyłączone');
  // wysokość kamery FG: (h / 2) / tg 17,5° / zoom (Core3D.syncCamera)
  assert.ok(Math.abs(leanFgCameraHeight(900, 1) - 450 / Math.tan(17.5 * Math.PI / 180)) < 1e-9);
});
