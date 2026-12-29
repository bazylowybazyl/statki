// Kilwater na tafli (demo „Kilwater”, src/3d/warp/wakeFx.js): obwiednia faz skoku, lustro CPU refrakcji bez fałd przy
// każdym zoomie i rozdzielczości, kadłub czysty, tory strug ze wzoru (zawijanie fazy bez przeskoku), WGSL w Node.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import {
  WAKE_TUNE, wakeEnvelope, wakeFieldCpu, wakeUniformValues, newWakeUniformArray, wakeWavelengths,
  streakAlongCpu, buildStreakList, STREAK_PHASE_WRAP, WakeFxInternals
} from '../src/3d/warp/wakeFx.js';
import { FxRandom } from '../src/3d/fx/fxRandom.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const HL = 900;      // Atlas: 1800 j. długości
const HW = 322;      // 806 × 0,8 / 2

test('obwiednia: ładowanie — elipsy po kolei, kop — fala i błysk, lot — ramiona, wyjście — wierzchołek przed dziób i gaśnięcie w chwili zatrzymania', () => {
  const T = WAKE_TUNE;
  const e = wakeEnvelope({ mode: 'idle' });
  assert.equal(e.arms + e.bow + e.flow + e.waveAmp + e.flash + e.streaks, 0, 'spoczynek — nic');
  // ładowanie: elipsa i startuje po elipsie i − 1, każda 0 → 1 → 0
  const c = wakeEnvelope({ mode: 'charge', charge01: 0.1 });
  assert.ok(c.rings[0].amp > 0 && c.rings[2].amp === 0);
  const c1 = wakeEnvelope({ mode: 'charge', charge01: 1 });
  for (const r of c1.rings) assert.ok(r.amp < 1e-9 || r.t >= 0.999, 'pod koniec ładowania elipsy dobiegły do statku');
  assert.equal(c1.arms, 0);
  // kop: fala rośnie, błysk gaśnie
  const k0 = wakeEnvelope({ mode: 'flight', kickAge: 0.02, speedFrac: 0.1 });
  const k1 = wakeEnvelope({ mode: 'flight', kickAge: 0.4, speedFrac: 0.8 });
  assert.ok(k1.waveR > k0.waveR && k0.waveAmp > k1.waveAmp && k0.flash > k1.flash);
  assert.ok(k0.flashU < 0, 'błysk kopu przy rufie');
  // lot: im szybciej, tym węższy kąt
  const slow = wakeEnvelope({ mode: 'flight', kickAge: 3, speedFrac: 0.15 });
  const fast = wakeEnvelope({ mode: 'flight', kickAge: 3, speedFrac: 1 });
  assert.equal(fast.arms, 1);
  assert.ok(fast.theta < slow.theta);
  assert.equal(fast.waveAmp, 0, 'fala kopu przeminęła');
  // wyjście: wierzchołek V idzie od rufy do przodu monotonicznie i dochodzi do apexExit w chwili zatrzymania
  let prev = -Infinity;
  const tb = 1.15;
  for (let a = 0; a <= tb; a += 0.05) {
    const x = wakeEnvelope({ mode: 'exit', exitAge: a, tBrake: tb, speedFrac: 0.3 });
    assert.ok(x.apex >= prev, 'wierzchołek nie cofa się');
    assert.equal(x.flash, 0, 'błysku przed zatrzymaniem nie ma');
    prev = x.apex;
  }
  const at = wakeEnvelope({ mode: 'exit', exitAge: tb, tBrake: tb });
  assert.ok(Math.abs(at.apex - T.apexExit) < 1e-9 && at.apexExit !== 0);
  assert.ok(T.apexExit >= 3 && T.apexExit <= 5, 'przed dziobem o 1–2 długości kadłuba');
  // przylot = jedno zdarzenie: błysk, fala i gaśnięcie kilwateru w tej samej chwili
  const b = wakeEnvelope({ mode: 'exit', exitAge: tb + 1e-3, tBrake: tb });
  assert.ok(b.flash > 0.9 * T.brakeFlash && b.waveAmp > 0.9 * T.brakeWave && b.arms > 0.98);
  const late = wakeEnvelope({ mode: 'exit', exitAge: tb + 1.2, tBrake: tb });
  assert.ok(late.arms < 0.01 && late.flash < 1e-3 && late.waveAmp === 0, 'po zatrzymaniu gaśnie');
});

test('błyski: kop przy rufie, zatrzymanie przy dziobie; wydłużone wzdłuż kursu, w poprzek nie szersze niż kadłub (bez okrągłego obłoku)', () => {
  const o = { ou: 0, ov: 0, mist: 0, flash: 0 };
  const kick = uniformsFor({ mode: 'flight', kickAge: 0.01, speedFrac: 0.05 }, 0.1, 1, 0.766).U;
  const stop = uniformsFor({ mode: 'exit', exitAge: 1.151, tBrake: 1.15, speedFrac: 0.02 }, 0.1, 1, 0.766).U;
  assert.ok(kick[10][0] <= -0.95 * HL, `błysk kopu przy rufie (u = ${kick[10][0]})`);
  assert.ok(stop[10][0] >= 0.95 * HL, `błysk zatrzymania przy dziobie (u = ${stop[10][0]})`);
  for (const U of [kick, stop]) {
    const su = U[10][1], sv = U[13][0];
    assert.ok(su > 1.5 * sv, `wydłużony wzdłuż kursu (${su} / ${sv})`);
    assert.ok(sv <= HW, `w poprzek nie szerszy niż pół szerokości kadłuba (${sv} > ${HW})`);
    // lustro CPU: połowa jasności dalej wzdłuż kursu niż w poprzek
    wakeFieldCpu(U[10][0] + su, 0, U, o);
    const along = o.flash;
    wakeFieldCpu(U[10][0], su, U, o);
    assert.ok(along > 3 * o.flash, `wzdłuż ${along} ≫ w poprzek ${o.flash}`);
  }
});

// Stany do sprawdzenia fałd: [opis, faza skoku, faza wzoru]
const STATES = [
  ['ładowanie 50%', { mode: 'charge', charge01: 0.5 }],
  ['ładowanie 85%', { mode: 'charge', charge01: 0.85 }],
  ['kop +0,05 s', { mode: 'flight', kickAge: 0.05, speedFrac: 0.05 }],
  ['kop +0,4 s', { mode: 'flight', kickAge: 0.4, speedFrac: 0.6 }],
  ['lot', { mode: 'flight', kickAge: 3, speedFrac: 1 }],
  ['przelot (zwolnienie)', { mode: 'flight', kickAge: 6, speedFrac: 0.15 }],
  ['wyjście', { mode: 'exit', exitAge: 0.8, tBrake: 1.15, speedFrac: 0.2 }],
  ['zatrzymanie', { mode: 'exit', exitAge: 1.2, tBrake: 1.15, speedFrac: 0.02 }]
];

function uniformsFor(state, zpx, ampScale, cosTilt, ph = 0.37) {
  const env = wakeEnvelope(state);
  const U = newWakeUniformArray();
  // kadr 1920 × 1080 (× skala) w płaszczyźnie
  const W = 1920 * ampScale, H = 1080 * ampScale / cosTilt;
  const halfDiag = 0.5 * Math.sqrt(W * W + H * H) / zpx;
  wakeUniformValues(env, { hl: HL, hw: HW, zpx, cosTilt, ampScale, armLen: halfDiag * WAKE_TUNE.armReach, armPhase: ph, flowPhase: 0.61 }, U);
  return { U, halfDiag };
}

test('refrakcja bez fałd: gradient przesunięcia ≪ 1 przy każdym zoomie, rozdzielczości i fazie (lustro CPU shadera)', () => {
  const o = { ou: 0, ov: 0, mist: 0, flash: 0 };
  let worst = 0;
  let worstAt = '';
  for (const [name, state] of STATES) {
    for (const zpx of [0.02, 0.047, 0.1, 0.2, 0.6]) {
      for (const ampScale of [1, 1440 / 1080]) {
        const { U, halfDiag } = uniformsFor(state, zpx, ampScale, Math.cos(40 * Math.PI / 180));
        // siatka w px płaszczyzny wokół statku (kadr), różnice skończone krokiem 0,5 px
        const ext = Math.min(halfDiag, 26 * HL) * zpx;   // px
        const n = 60;
        const h = 0.5;
        for (let i = 0; i <= n; i++) {
          for (let j = 0; j <= n; j++) {
            const pu = -ext + (2 * ext * i) / n + 0.13;
            const pv = -ext + (2 * ext * j) / n + 0.29;
            const at = (a, b) => { wakeFieldCpu(a / zpx, b / zpx, U, o); return [o.ou, o.ov]; };
            const [a0, b0] = at(pu - h, pv);
            const [a1, b1] = at(pu + h, pv);
            const [c0, d0] = at(pu, pv - h);
            const [c1, d1] = at(pu, pv + h);
            const j11 = (a1 - a0) / (2 * h), j21 = (b1 - b0) / (2 * h);
            const j12 = (c1 - c0) / (2 * h), j22 = (d1 - d0) / (2 * h);
            const g = Math.max(Math.abs(j11), Math.abs(j12), Math.abs(j21), Math.abs(j22));
            // fałda: det(I + J) ≤ 0
            const det = (1 + j11) * (1 + j22) - j12 * j21;
            assert.ok(det > 0.3, `${name}, zoom ${zpx}: det ${det.toFixed(3)} przy (${pu.toFixed(0)}, ${pv.toFixed(0)}) px`);
            if (g > worst) { worst = g; worstAt = `${name}, zoom ${zpx}, skala ${ampScale.toFixed(2)}`; }
          }
        }
      }
    }
  }
  assert.ok(worst < 0.5, `największy gradient ${worst.toFixed(3)} (${worstAt})`);
});

test('kadłub czysty: w obrysie kadłuba przesunięcie i poświata ≈ 0 w każdej fazie', () => {
  const o = { ou: 0, ov: 0, mist: 0, flash: 0 };
  for (const [name, state] of STATES) {
    const { U } = uniformsFor(state, 0.1, 1, 0.766);
    for (let u = -HL; u <= HL; u += HL / 10) {
      for (let v = -HW; v <= HW; v += HW / 5) {
        wakeFieldCpu(u, v, U, o);
        assert.ok(Math.abs(o.ou) < 1e-9 && Math.abs(o.ov) < 1e-9 && o.mist < 1e-9, `${name}: (${u}, ${v})`);
      }
    }
  }
});

test('amplituda refrakcji ograniczona szerokością grzbietu: przy dalekim zoomie słabsza, nigdy powyżej strojenia', () => {
  const o = { ou: 0, ov: 0, mist: 0, flash: 0 };
  const peak = (zpx) => {
    const { U } = uniformsFor({ mode: 'flight', kickAge: 3, speedFrac: 1 }, zpx, 1, 1);
    let m = 0;
    for (let du = 2 * HL; du < 20 * HL; du += HL / 4) {
      for (let v = 0; v < 8 * HL; v += HL / 40) {
        wakeFieldCpu(U[1][0] - du, v, U, o);
        m = Math.max(m, Math.hypot(o.ou, o.ov));
      }
    }
    return m;
  };
  const far = peak(0.02), near = peak(0.3);
  assert.ok(near <= WAKE_TUNE.armAmp + WAKE_TUNE.flowAmp + 1e-6, `blisko ${near}`);
  assert.ok(near >= far - 0.05, `daleko ${far} ≤ blisko ${near} (dolna granica szerokości w px — przy dalekim zoomie co najwyżej tyle samo)`);
  assert.ok(far > 0.5, 'przy dalekim zoomie refrakcja nadal jest');
});

test('ramiona V: poświata wzdłuż ramion, kąt zgodny z obwiednią, nic przed wierzchołkiem (poza spiętrzeniem)', () => {
  const o = { ou: 0, ov: 0, mist: 0, flash: 0 };
  const { U } = uniformsFor({ mode: 'flight', kickAge: 3, speedFrac: 1 }, 0.047, 1, 1);
  U[10][3] = 0;   // bez poświaty przepływu (pasma między ramionami)
  const apex = U[1][0], tanT = U[1][1];
  // największa poświata w przekroju za rufą leży na linii ramienia
  const du = 12 * HL;
  let best = -1, bestV = 0;
  for (let v = 0; v < 8 * HL; v += 5) {
    wakeFieldCpu(apex - du, v, U, o);
    if (o.mist > best) { best = o.mist; bestV = v; }
  }
  assert.ok(Math.abs(bestV - du * tanT) < 0.05 * du * tanT + 40, `ramię przy v = ${bestV}, oczekiwane ${(du * tanT).toFixed(0)}`);
  // daleko przed dziobem — nic
  wakeFieldCpu(apex + 12 * HL, 0, U, o);
  assert.ok(o.mist < 1e-6 && Math.abs(o.ou) + Math.abs(o.ov) < 1e-6);
});

test('strugi: tor ze wzoru, zawinięcie fazy co 256 rozpiętości bez przeskoku, tempo warstw pod < na < nad', () => {
  const rnd = new FxRandom(1234);
  const list = buildStreakList(50, 1, 1, rnd);
  for (const s of list) {
    const speed = s[2];
    assert.equal(Math.round(speed * STREAK_PHASE_WRAP), speed * STREAK_PHASE_WRAP, 'tempo — wielokrotność 1/256');
    for (const ph of [0.3, 17.25, 200.5]) {
      const a = streakAlongCpu(s[1], speed, ph, 50000);
      const b = streakAlongCpu(s[1], speed, ph + STREAK_PHASE_WRAP, 50000);
      assert.ok(Math.abs(a - b) < 1e-3, 'zawinięcie fazy nie przesuwa strugi');
      assert.ok(a >= -25000 && a < 25000);
    }
  }
  const T = WAKE_TUNE;
  assert.ok(T.streakSpeed.below < T.streakSpeed.plane && T.streakSpeed.plane < T.streakSpeed.above);
  assert.ok(T.streakBright.below < T.streakBright.plane, 'pod płaszczyzną ciemniej');
  assert.ok(T.streakZ.below < 0 && T.streakZ.above > 0);
  assert.ok(T.streaksAbove < T.streaksPlane / 4, 'nad statkiem rzadko');
});

test('długości wzoru i szerokości: dolne granice w px skalują się z wysokością kadru', () => {
  const a = wakeWavelengths(HL, 0.05, 1);
  const b = wakeWavelengths(HL, 0.05, 2);
  assert.ok(b.minR > a.minR * 1.99 && b.coreMin > a.coreMin * 1.99);
  assert.ok(a.flowV >= WAKE_TUNE.minLamPx / 0.05 - 1e-6);
});

// ── WGSL w Node (bez GPU) ──────────────────────────────────────────────────────────────────────────────────────────
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function buildMesh(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}
const uniformBuffers = (wgsl) => (wgsl.match(/var<uniform>/g) || []).length;
function assertNoReversedSmoothstep(wgsl) {
  const re = /smoothstep\(\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*,/g;
  let m;
  while ((m = re.exec(wgsl))) assert.ok(Number(m[1]) < Number(m[2]), `odwrócone krawędzie: ${m[0]}`);
}

test('WGSL: refrakcja, poświata i strugi budują się w limitach; bez pow / log / atan; refrakcja B = A = 0', () => {
  const plane = new THREE.PlaneGeometry(1, 1);
  const inst = new THREE.InstancedBufferGeometry();
  inst.setIndex(plane.index);
  inst.setAttribute('position', plane.getAttribute('position'));
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(16), 8, 1);
  inst.setAttribute('iStrA', new THREE.InterleavedBufferAttribute(buf, 4, 0));
  inst.setAttribute('iStrB', new THREE.InterleavedBufferAttribute(buf, 4, 4));
  inst.instanceCount = 2;
  const meshes = [
    new THREE.Mesh(plane, WakeFxInternals.makeDistMaterial()),
    new THREE.Mesh(plane, WakeFxInternals.makeMistMaterial()),
    new THREE.Mesh(inst, WakeFxInternals.makeStreakMaterial(false)),
    new THREE.Mesh(inst, WakeFxInternals.makeStreakMaterial(true))
  ];
  for (const mesh of meshes) {
    const w = buildMesh(mesh);
    for (const s of [w.vertex, w.fragment]) {
      assert.ok(uniformBuffers(s) <= 12, `${mesh.material.name}: bufory uniformów`);
      assertNoReversedSmoothstep(s);
    }
    // fragment bez pow / log / atan (wierzchołki mają atan z haka rulonu Core3D — rulon.js, każdy materiał)
    assert.doesNotMatch(w.fragment, /\bpow\(|\blog\(|\blog2\(|\batan2?\(/, `${mesh.material.name}: bez pow / log / atan`);
    const mat = mesh.material;
    assert.equal(mat.forceSinglePass, true);
    assert.equal(mat.depthWrite, false);
    assert.equal(mat.transparent, true);
  }
  const dist = buildMesh(meshes[0]).fragment;
  assert.match(dist, /vec4<f32>\([^;]*0\.0, 0\.0 ?\)/, 'refrakcja pisze B = A = 0 (maskowanie)');
  // strugi nad statkiem bez testu głębi (przechodzą przed kadłubem), reszta z testem
  assert.equal(meshes[3].material.depthTest, false);
  assert.equal(meshes[2].material.depthTest, true);
  assert.equal(meshes[1].material.depthTest, true, 'poświata pod kadłubem (test głębi) — kadłub czysty');
});

test('moduł efektu: bez Math.random, window, DOM i importów src/game (szew renderu)', () => {
  const src = read('src/3d/warp/wakeFx.js');
  assert.doesNotMatch(src, /Math\.random/);
  assert.doesNotMatch(src, /\bwindow\./);
  assert.doesNotMatch(src, /document\./);
  assert.doesNotMatch(src, /from '[^']*\/game\//);
  const lens = read('src/3d/warp/axialLens.js');
  assert.doesNotMatch(lens, /Math\.random|\bwindow\.|document\.|from '/, 'soczewka osiowa — czysty moduł bez importów');
});
