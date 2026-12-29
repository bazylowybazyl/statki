// Efekty przejść strefy międzygwiezdnej (src/3d/zoneFx/): oś czasu jako czysta funkcja stanu przejścia (zakrycie 1
// w `hold` każdego rodzaju, ciągłość zakrycia na granicach faz i w fazie, spoczynek poza przejściem, zoom i kadr
// kamery wracają do lotu), zasięg kadru w metryce czoła (lustro CPU), WGSL nakładki i refrakcji zbudowany w Node
// (bez GPU; bez pow, bez operacji biegunowych), uniformy skończone przy skrajnych wejściach, ekran ładowania na
// atrapie kanwy 2D, strażnik szwu (bez window, DOM, Math.random i importów gry).
// node --test tests/zoneFx.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

globalThis.window = globalThis.window || {};
const THREE = await import('three/webgpu');
const {
  ZONE_FX_TIMING, ZONE_FX_KINDS, ZONE_FX_PHASES, ZONE_FX_FRONT, ZONE_FX_ZOOM, newZoneFxLook, zoneFxLook, zoneFxCover,
  zoneFxFrontCover, zoneFxCoverAt, registerZoneFx
} = await import('../src/3d/zoneFx/zoneFxLook.js');
const { ZoneFxOverlay, frontReach } = await import('../src/3d/zoneFx/zoneFxOverlay.js');
const { drawZoneLoading, ZoneLoadingLook } = await import('../src/3d/zoneFx/zoneLoadingLook.js');
delete globalThis.window;

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const code = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
const tr = (kind, phase, u, t = 1) => ({ kind, phase, u, t, seed: 7 });
const look = (kind, phase, u, t) => zoneFxLook(tr(kind, phase, u, t), newZoneFxLook());

test('czasy faz: każdy rodzaj ma cztery czasy i minHold; rejestr dostaje wszystkie wpisy', () => {
  assert.deepEqual([...ZONE_FX_KINDS].sort(), ['arrive', 'depart', 'disengage', 'intercept', 'mapClose', 'mapOpen']);
  const seen = [];
  registerZoneFx({ register: (kind, entry) => seen.push([kind, entry]) });
  assert.equal(seen.length, ZONE_FX_KINDS.length);
  for (const [kind, entry] of seen) {
    assert.deepEqual(Object.keys(entry.durations), ['charge', 'out', 'in', 'settle'], kind);
    for (const v of Object.values(entry.durations)) assert.ok(Number.isFinite(v) && v >= 0, kind);
    assert.ok(entry.minHold > 0, kind);
    // zakrycie liczy GRA: czysta funkcja cover(phase, u) we wpisie — 1 w hold, 0 na początku i końcu
    assert.equal(typeof entry.cover, 'function', kind);
    assert.equal(entry.cover('hold', 0.3), 1, kind);
    assert.equal(entry.cover('out', 1), 1, kind);
    assert.equal(entry.cover('in', 0), 1, kind);
    assert.equal(entry.cover('out', 0), 0, kind);
    assert.equal(entry.cover('settle', 1), 0, kind);
    assert.equal(entry.cover('in', 0.37), zoneFxCoverAt(kind, 'in', 0.37));
  }
  // mapa układu ↔ mapa gwiezdna: razem ~0,7 s
  for (const k of ['mapOpen', 'mapClose']) {
    const d = ZONE_FX_TIMING[k].durations;
    assert.ok(Math.abs(d.out + d.in - 0.7) < 1e-9, k);
  }
});

test('zakrycie: 1 w hold i na styku out → hold → in; 0 na początku i na końcu przejścia; bez skoków w fazie', () => {
  for (const kind of ZONE_FX_KINDS) {
    assert.equal(look(kind, 'hold', 0).cover, 1, `${kind}: hold`);
    assert.equal(look(kind, 'hold', 1).cover, 1, `${kind}: hold koniec`);
    assert.equal(look(kind, 'out', 1).cover, 1, `${kind}: koniec out`);
    assert.equal(look(kind, 'in', 0).cover, 1, `${kind}: początek in`);
    assert.equal(look(kind, 'charge', 0).cover, 0, `${kind}: start`);
    assert.equal(look(kind, 'out', 0).cover, 0, `${kind}: początek out`);
    assert.equal(look(kind, 'in', 1).cover, 0, `${kind}: koniec in`);
    assert.equal(look(kind, 'settle', 1).cover, 0, `${kind}: koniec`);
    assert.equal(zoneFxCover(tr(kind, 'hold', 0.5)), 1);
    for (const phase of ZONE_FX_PHASES) {
      let prev = look(kind, phase, 0).cover;
      for (let u = 0.005; u <= 1.0001; u += 0.005) {
        const c = look(kind, phase, u).cover;
        // najdalszy róg kadru zakrywa się w ostatnich ~3% fazy — stromo, ale bez nieciągłości
        assert.ok(Math.abs(c - prev) < 0.2, `${kind}/${phase} u=${u.toFixed(3)}: skok zakrycia ${prev} → ${c}`);
        assert.ok(c >= 0 && c <= 1);
        prev = c;
      }
    }
  }
});

test('spoczynek: brak przejścia i nieznany rodzaj → nakładka nie rysuje, kamera bez zmian', () => {
  for (const t of [null, undefined, { kind: 'cos', phase: 'out', u: 0.5, t: 1 }]) {
    const o = zoneFxLook(t, newZoneFxLook());
    assert.equal(o.active, 0);
    assert.equal(o.cover, 0);
    assert.equal(o.zoomMul, 1);
    assert.equal(o.focus, 0);
  }
  // rekord wołającego jest zerowany przy każdym wywołaniu (bez resztek poprzedniego przejścia)
  const o = newZoneFxLook();
  zoneFxLook(tr('intercept', 'out', 0.6), o);
  assert.ok(o.shear > 0 && o.alarm > 0);
  zoneFxLook(tr('depart', 'charge', 0.2), o);
  assert.equal(o.shear, 0);
  assert.equal(o.alarm, 0);
});

test('kamera strefy: wylot odjeżdża z 2000 do 190 px/ly monotonicznie, przylot wjeżdża w gwiazdę, koniec = lot', () => {
  const Z = ZONE_FX_ZOOM;
  assert.ok(Math.abs(look('depart', 'in', 0).zoomMul * Z.flight - Z.close) < 1e-6);
  assert.equal(look('depart', 'in', 1).zoomMul, 1);
  assert.equal(look('depart', 'settle', 0.5).zoomMul, 1);
  let prev = Infinity;
  for (let u = 0; u <= 1.0001; u += 0.01) {
    const z = look('depart', 'in', u).zoomMul;
    assert.ok(z <= prev + 1e-12, `odjazd monotoniczny (u=${u})`);
    prev = z;
  }
  prev = 0;
  for (const [phase, n] of [['charge', 50], ['out', 100]]) {
    for (let i = 0; i <= n; i++) {
      const o = look('arrive', phase, i / n);
      assert.ok(o.zoomMul >= prev - 1e-9, `wjazd monotoniczny (${phase} ${i})`);
      prev = o.zoomMul;
    }
  }
  assert.ok(Math.abs(prev * Z.flight - Z.close) < 1e-6, 'koniec out przylotu = 2000 px/ly');
  assert.equal(look('arrive', 'out', 1).focus, 1, 'kamera w gwieździe');
  // ciągłość zoomu charge → out
  assert.ok(Math.abs(look('arrive', 'charge', 1).zoomMul - look('arrive', 'out', 0).zoomMul) < 1e-9);
  assert.ok(Math.abs(look('intercept', 'charge', 1).zoomMul - look('intercept', 'out', 0).zoomMul) < 1e-9);
  assert.ok(Math.abs(look('intercept', 'charge', 1).zoomMul * Z.flight - Z.contact) < 1e-6);
  // mapa: 420 → 190 i z powrotem
  assert.ok(Math.abs(look('mapOpen', 'in', 0).zoomMul * Z.flight - Z.map) < 1e-6);
  assert.equal(look('mapOpen', 'in', 1).zoomMul, 1);
  assert.equal(look('mapClose', 'out', 0).zoomMul, 1);
  assert.ok(Math.abs(look('mapClose', 'out', 1).zoomMul * Z.flight - Z.map) < 1e-6);
});

test('wygląd: błysk tylko jako czoło z HDR (ton 0), mapa — ciemna kurtyna; refrakcja i alarm tylko w przechwyceniu', () => {
  assert.equal(look('depart', 'hold', 0).tone, 0);
  assert.equal(look('mapOpen', 'hold', 0).tone, 1);
  assert.equal(look('mapClose', 'hold', 0).tone, 1);
  assert.ok(look('intercept', 'charge', 0.5).alarm > 0);
  assert.ok(look('intercept', 'out', 0.6).shear > 0);
  for (const kind of ['depart', 'arrive', 'disengage', 'mapOpen', 'mapClose']) {
    for (const phase of ZONE_FX_PHASES) for (const u of [0, 0.3, 0.7, 1]) {
      const o = look(kind, phase, u);
      assert.equal(o.shear, 0, `${kind}/${phase}`);
      assert.equal(o.alarm, 0, `${kind}/${phase}`);
    }
  }
  // barwa z pól płaskich stanu, faza smug z czasu przejścia
  const o = zoneFxLook({ kind: 'arrive', phase: 'out', u: 0.5, t: 2, tintR: 1, tintG: 0.5, tintB: 0.25 }, newZoneFxLook());
  assert.deepEqual([o.tintR, o.tintG, o.tintB], [1, 0.5, 0.25]);
  assert.ok(o.streakPhase > 0 && look('arrive', 'out', 0.5, 4).streakPhase === 2 * o.streakPhase);
  // HUD: stary gaśnie przed błyskiem, nowy wchodzi dopiero w settle
  assert.equal(look('depart', 'out', 0.5).hudFrom, 0);
  assert.equal(look('depart', 'in', 0.9).hudTo, 0);
  assert.equal(look('depart', 'settle', 1).hudTo, 1);
  // wszystkie pola skończone
  for (const kind of ZONE_FX_KINDS) for (const phase of ZONE_FX_PHASES) for (const u of [-1, 0, 0.5, 1, 2, NaN]) {
    for (const [k, v] of Object.entries(look(kind, phase, u))) assert.ok(Number.isFinite(v), `${kind}/${phase}/${u}: ${k}`);
  }
});

test('czoło błysku: zakrycie piksela i zasięg kadru (kotwica w kadrze i poza nim, wydłużenie)', () => {
  assert.equal(zoneFxFrontCover(0, 0), 0);
  assert.equal(zoneFxFrontCover(ZONE_FX_FRONT.full, 1), 1);
  assert.equal(zoneFxFrontCover(0.5, 0), 1);
  assert.equal(zoneFxFrontCover(0.5, 0.6), 0);
  const a = frontReach(800, 450, 0, -1, 1, 1600, 900);
  assert.equal(a.min, 0);
  assert.ok(Math.abs(a.max - Math.hypot(800, 450)) < 1e-9);
  // wydłużenie 4 × wzdłuż kursu (kurs w górę): pion liczy się ćwiartką
  const b = frontReach(800, 450, 0, -1, 4, 1600, 900);
  assert.ok(Math.abs(b.max - Math.hypot(800, 450 / 4)) < 1e-9);
  // kotwica poza kadrem (gwiazda za rufą): najbliższy punkt kadru to róg albo krawędź
  const c = frontReach(-300, 1300, 1, 0, 1, 1600, 900);
  assert.ok(Math.abs(c.min - Math.hypot(300, 400)) < 1e-9);
  assert.ok(Math.abs(c.max - Math.hypot(1900, 1300)) < 1e-9);
  const d = frontReach(800, -200, 1, 0, 1, 1600, 900);
  assert.ok(Math.abs(d.min - 200) < 1e-9);
});

test('stan renderu: rodzaj i faza jako indeksy tabel; obraz rysuje zgodnie z cover z gry (1 = pełne zakrycie)', () => {
  const a = zoneFxLook({ kind: 'intercept', phase: 'out', u: 0.6, t: 1.5 }, newZoneFxLook());
  const b = zoneFxLook({ kind: ZONE_FX_KINDS.indexOf('intercept'), phase: ZONE_FX_PHASES.indexOf('out'), u: 0.6, t: 1.5 }, newZoneFxLook());
  assert.deepEqual(b, a);
  assert.equal(zoneFxCoverAt(2, 2, 0.5), 1);
  // gra mówi cover = 1 (np. hold trwa, a u z migawki jest jeszcze stare) → kadr zakryty w całości
  const c = zoneFxLook({ kind: 'depart', phase: 'out', u: 0.9, t: 4, cover: 1 }, newZoneFxLook());
  assert.equal(c.cover, 1);
  assert.equal(zoneFxFrontCover(c.frontR, 1), 1, 'czoło obejmuje najdalszy piksel');
  const m = zoneFxLook({ kind: 'mapOpen', phase: 'out', u: 0.5, t: 0.1, cover: 1 }, newZoneFxLook());
  assert.equal(m.flat, 1);
  // liczba z gry jest przepisywana do rekordu; bez niej — ta sama funkcja
  assert.equal(zoneFxLook({ kind: 'depart', phase: 'in', u: 0.2, t: 5, cover: 0.42 }, newZoneFxLook()).cover, 0.42);
  for (const kind of ZONE_FX_KINDS) for (const phase of ZONE_FX_PHASES) for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    assert.equal(look(kind, phase, u).cover, zoneFxCoverAt(kind, phase, u), `${kind}/${phase}/${u}`);
  }
});

// ── WGSL bez GPU ──────────────────────────────────────────────────────────────────────────────────────────────────
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function buildWgsl(material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.scene = new THREE.Scene();
  b.material = material;
  b.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  b.context = { ...(b.context || {}) };
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

test('WGSL: nakładka i refrakcja budują się w Node; bez pow, atan i normalize zera; jeden graf na egzemplarz', () => {
  const fx = new ZoneFxOverlay();
  const a = buildWgsl(fx.material);
  assert.match(a.fragment, /fn main/);
  assert.doesNotMatch(a.fragment, /\bpow\s*\(/, 'bez pow() (ujemna podstawa = NaN)');
  assert.doesNotMatch(a.fragment, /\batan2?\s*\(/, 'bez współrzędnych biegunowych — przepływ równoległy do kursu');
  const d = buildWgsl(fx.createDistortMaterial());
  assert.match(d.fragment, /fn main/);
  assert.doesNotMatch(d.fragment, /\bpow\s*\(/);
  assert.doesNotMatch(d.fragment, /\bnormalize\s*\(/, 'kierunek fali dzielony przez max(r, 1) — bez NaN w środku');
  // dwie siatki = jeden materiał (jeden program)
  const m1 = fx.createMesh();
  const m2 = fx.createMesh();
  assert.equal(m1.material, m2.material);
  assert.equal(fx.createDistortMaterial(), fx.createDistortMaterial());
});

test('apply: uniformy skończone przy skrajnych wejściach; siatka widoczna tylko, gdy jest co rysować', () => {
  const fx = new ZoneFxOverlay();
  const mesh = fx.createMesh();
  const view = { width: 1600, height: 900, pxScale: 1.5, shipX: 800, shipY: 450, anchorX: -900, anchorY: 2100, dirX: 0.7, dirY: -0.7, starRadius: 180, seed: 12345 };
  const o = newZoneFxLook();
  assert.equal(fx.apply(zoneFxLook(null, o), view), false);
  assert.equal(mesh.visible, false);
  assert.equal(fx.apply(zoneFxLook(tr('depart', 'charge', 0.5), o), view), false, 'ładowanie wylotu rysuje gra');
  assert.equal(fx.apply(zoneFxLook(tr('depart', 'hold', 0), o), view), true);
  assert.equal(mesh.visible, true);
  for (const kind of ZONE_FX_KINDS) for (const phase of ZONE_FX_PHASES) for (const u of [0, 0.5, 1]) {
    for (const v of [view, { ...view, dirX: 0, dirY: 0 }, { width: 1, height: 1, shipX: 0, shipY: 0, dirX: 1, dirY: 0 }]) {
      fx.apply(zoneFxLook(tr(kind, phase, u, 3), o), v);
      for (const [name, un] of Object.entries(fx.U)) {
        const val = un.value;
        const list = typeof val === 'number' ? [val] : val.toArray();
        for (const x of list) assert.ok(Number.isFinite(x), `${kind}/${phase}/${u}: ${name}`);
      }
    }
  }
  // kurs zerowy → kierunek domyślny (w górę), bez NaN
  fx.apply(zoneFxLook(tr('depart', 'in', 0.2), o), { ...view, dirX: 0, dirY: 0 });
  assert.deepEqual(fx.U.dir.value.toArray(), [0, -1]);
  assert.equal(fx.distortActive(zoneFxLook(tr('intercept', 'out', 0.6), o)), true);
  assert.equal(fx.distortActive(zoneFxLook(tr('mapOpen', 'out', 0.6), o)), false);
});

// ── ekran ładowania (kanwa 2D podana przez stronę) ────────────────────────────────────────────────────────────────
function fakeCtx() {
  const calls = [];
  const grad = { addColorStop() {} };
  const ctx = new Proxy({ calls }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k === 'measureText') return (s) => ({ width: String(s).length * 7 });
      return (...a) => { calls.push([k, ...a]); };
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  return ctx;
}

test('ekran ładowania: oba wyglądy rysują na podanej kanwie 2D tekst celu i postęp; bez wyjątków przy skrajnych wejściach', () => {
  assert.deepEqual(Object.keys(ZoneLoadingLook).sort(), ['arrive', 'intercept']);
  for (const kind of ['arrive', 'intercept']) {
    for (const st of [
      { t: 0, progress: 0, reveal: 0, exit: 0 },
      { t: 3.2, progress: 0.4, reveal: 1, exit: 0 },
      { t: 9, progress: 1, reveal: 1, exit: 1 },
      { t: NaN, progress: 7, reveal: -1, exit: 2 }
    ]) {
      const ctx = fakeCtx();
      drawZoneLoading(ctx, 1600, 900, { kind, ...st, seed: 5, dirX: 0.7, dirY: -0.7, tint: [1, 0.6, 0.3], targetName: 'Tau Ceti', starClass: 'żółty karzeł G', owner: 'Terra Nova', bandName: 'Banda Kruka' });
      const texts = ctx.calls.filter((c) => c[0] === 'fillText').map((c) => String(c[1]));
      if (st.reveal > 0 && st.exit < 1) {
        assert.ok(texts.some((s) => /Tau Ceti|Banda Kruka/i.test(s)), `${kind}: nazwa celu`);
      }
      assert.ok(ctx.calls.some((c) => c[0] === 'fillRect'), `${kind}: tło`);
    }
  }
});

// ── sterownik dema (kształt stanu jak automat gry) ────────────────────────────────────────────────────────────────
test('sterownik dema: fazy po kolei, fazy o czasie 0 pominięte, praca tylko w hold (raz), hold nie krótszy niż minHold', async () => {
  const { TransitionDriver } = await import('../dema/przejscia-strefy-sterownik.js');
  const d = new TransitionDriver(ZONE_FX_TIMING);
  const phases = [];
  d.onPhase = (kind, phase) => phases.push(`${kind}:${phase}`);
  let holds = 0;
  let coverAtHold = -1;
  let done = 0;
  d.start('depart', { seed: 3, fields: { p6: 4 }, onHold: (st) => { holds++; coverAtHold = st.cover; }, onDone: () => { done++; } });
  assert.deepEqual(Object.keys(d.state), ['kind', 'phase', 'u', 't', 'seed', 'cover', 'dirX', 'dirY', 'tintR', 'tintG', 'tintB', 'reload', 'p6', 'p7']);
  let prevT = 0;
  let coverMinInHold = 1;
  for (let i = 0; i < 2000 && d.active; i++) {
    d.step(1 / 60);
    if (!d.state) break;
    assert.ok(d.state.t >= prevT && d.state.u >= 0 && d.state.u <= 1);
    prevT = d.state.t;
    assert.equal(d.state.cover, zoneFxCover(d.state), 'sterownik wpisuje zakrycie z funkcji efektu');
    if (d.state.phase === 'hold') coverMinInHold = Math.min(coverMinInHold, d.state.cover);
  }
  assert.deepEqual(phases, ['depart:out', 'depart:hold', 'depart:in', 'depart:settle'], 'wylot bez ładowania (charge 0)');
  assert.equal(holds, 1);
  assert.equal(coverAtHold, 1, 'praca gry w hold przy pełnym zakryciu');
  assert.equal(coverMinInHold, 1);
  assert.equal(done, 1);
  const T = ZONE_FX_TIMING.depart;
  assert.ok(Math.abs(prevT - (T.durations.charge + T.durations.out + T.minHold + T.durations.in + T.durations.settle)) < 0.05);
  // mapa: charge i settle = 0 → pominięte; hold z udawanym ładowaniem trwa holdTime
  phases.length = 0;
  d.start('mapOpen');
  for (let i = 0; i < 600 && d.active; i++) d.step(1 / 240);
  assert.deepEqual(phases, ['mapOpen:out', 'mapOpen:hold', 'mapOpen:in']);
  d.start('arrive', { holdTime: 4 });
  let inHold = 0;
  for (let i = 0; i < 3000 && d.active; i++) { d.step(1 / 100); if (d.state && d.state.phase === 'hold') inHold++; }
  assert.ok(Math.abs(inHold / 100 - 4) < 0.05, `hold ${inHold / 100} s`);
  // duży krok przechodzi przez kilka faz bez gubienia czasu
  d.start('mapClose');
  d.step(10);
  assert.equal(d.active, false);
});

// ── strażnik szwu ─────────────────────────────────────────────────────────────────────────────────────────────────
test('moduły zoneFx: bez window, DOM, Math.random, performance.now i importów gry', () => {
  const dir = new URL('../src/3d/zoneFx/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
  assert.ok(files.includes('zoneFxLook.js') && files.includes('zoneFxOverlay.js') && files.includes('zoneLoadingLook.js'));
  for (const f of files) {
    const src = code(`src/3d/zoneFx/${f}`);
    assert.doesNotMatch(src, /\bwindow\b|\bdocument\b|\bnavigator\b|\blocalStorage\b/, `${f}: bez window / DOM`);
    assert.doesNotMatch(src, /Math\.random|performance\.now|Date\.now/, `${f}: bez losowości i zegara ściany`);
    assert.doesNotMatch(src, /from\s+'[^']*\/(game|ai|ui)\//, `${f}: bez importów gry`);
    assert.doesNotMatch(src, /WebGPURenderer|RenderPipeline|PostProcessing|RenderTarget|\bpass\s*\(/, `${f}: bez własnego renderera, celów i passów`);
  }
  // oś czasu jest czysta: bez three
  assert.doesNotMatch(code('src/3d/zoneFx/zoneFxLook.js'), /from\s+'three/);
  assert.doesNotMatch(code('src/3d/zoneFx/zoneLoadingLook.js'), /from\s+'three/);
});
