// Soczewka osiowa (demo „Kilwater”, src/3d/warp/axialLens.js): monotoniczność, tory proste i równoległe do kursu,
// β = 0 = tożsamość, niezależność od kierunku kursu, tryby przejścia ciał.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  axialF, axialFPrime, axialFInverse, axialLensMap, AxialLens, AXIAL_LENS_DEFAULTS
} from '../src/3d/warp/axialLens.js';

const P = AXIAL_LENS_DEFAULTS;

test('F: monotoniczna, nieparzysta, F(0) = 0, F\'(0) = s, odwrotność', () => {
  assert.equal(axialF(0), 0);
  let prev = -Infinity;
  for (let a = -5e6; a <= 5e6; a += 12345) {
    const f = axialF(a);
    assert.ok(f > prev, `F nie rośnie przy a = ${a}`);
    prev = f;
    assert.ok(Math.abs(axialF(-a) + f) < 1e-6);
    assert.ok(Math.abs(axialFInverse(f) - a) < 1e-3 * Math.max(1, Math.abs(a)));
  }
  const h = 1e-3;
  assert.ok(Math.abs((axialF(h) - axialF(-h)) / (2 * h) - P.s) < 1e-6);
  assert.ok(Math.abs(axialFPrime(0) - P.s) < 1e-12);
  // daleko mocno ściska: cel 3 mln j. przed dziobem < 13 tys. j. obrazu
  assert.ok(axialF(3e6) < 13000);
});

test('F_β monotoniczna dla każdego β', () => {
  const o = {};
  for (const beta of [0, 0.1, 0.37, 0.8, 1]) {
    let prev = -Infinity;
    for (let a = -4e6; a <= 4e6; a += 9999) {
      axialLensMap(a, 0, 1, 0, beta, P, o);
      assert.ok(o.x > prev, `β = ${beta}, a = ${a}`);
      prev = o.x;
    }
  }
});

test('β = 0 — dokładnie prawdziwy obraz (tożsamość), wielkość 1', () => {
  const o = {};
  for (let i = 0; i < 200; i++) {
    const dx = Math.sin(i * 1.3) * 3e6;
    const dy = Math.cos(i * 0.7) * 2e6;
    const ang = i * 0.41;
    axialLensMap(dx, dy, Math.cos(ang), Math.sin(ang), 0, P, o);
    assert.ok(Math.abs(o.x - dx) < 1e-6 && Math.abs(o.y - dy) < 1e-6);
    assert.equal(o.k, 1);
  }
});

test('tory proste i równoległe do kursu (statek leci, ciało stoi)', () => {
  const o = {};
  for (const ang of [-Math.PI / 2, 0, Math.PI / 2, -Math.PI / 4, 2.1]) {
    const cx = Math.cos(ang), cy = Math.sin(ang);
    for (const beta of [0.3, 1]) {
      // ciało 75 tys. j. w bok od kursu; statek przelatuje od −2 mln do +2 mln j.
      const nx = -cy, ny = cx;
      const bx = 75000 * nx, by = 75000 * ny;
      let lat0 = null;
      let prevAlong = Infinity;
      for (let s = -2e6; s <= 2e6; s += 20000) {
        const shipX = s * cx, shipY = s * cy;
        axialLensMap(bx - shipX, by - shipY, cx, cy, beta, P, o);
        const along = o.x * cx + o.y * cy;
        const lat = -o.x * cy + o.y * cx;
        if (lat0 === null) lat0 = lat;
        assert.ok(Math.abs(lat - lat0) < 1e-6, 'odległość obrazu w poprzek kursu stała (tor równoległy do kursu)');
        assert.ok(along < prevAlong, 'obraz jedzie ku rufie bez zawracania');
        prevAlong = along;
      }
      assert.ok(Math.abs(lat0 - Math.pow(P.s, beta) * 75000) < 1e-6);
    }
  }
});

test('niezależność od kierunku kursu: obraz w układzie kursu ten sam', () => {
  const ref = {};
  const o = {};
  const a = 420000, l = -130000;
  axialLensMap(a, l, 1, 0, 0.7, P, ref);
  for (let k = 0; k < 24; k++) {
    const ang = k * Math.PI / 12;
    const cx = Math.cos(ang), cy = Math.sin(ang);
    // l w osi n = (−cy, cx)
    const dx = a * cx - l * cy;
    const dy = a * cy + l * cx;
    axialLensMap(dx, dy, cx, cy, 0.7, P, o);
    const along = o.x * cx + o.y * cy;
    const lat = -o.x * cy + o.y * cx;
    assert.ok(Math.abs(along - ref.x) < 1e-6 && Math.abs(lat - ref.y) < 1e-6, `kurs ${ang}`);
    assert.ok(Math.abs(o.k - ref.k) < 1e-12);
  }
});

test('ściskanie świata: bliski brzeg planety za rufą zostaje przy statku dla każdego β (mieszanie geometryczne)', () => {
  const o = {};
  const R = 29000, a0 = -40000;   // Ziemia za rufą: środek 40 tys. j., brzeg 11 tys. j. za statkiem
  let prev = Infinity;
  for (let b = 0; b <= 1.0001; b += 0.05) {
    axialLensMap(a0, 0, 1, 0, b, P, o);
    const limb = -o.x - R * o.k;     // odległość bliskiego brzegu obrazu za statkiem [j.]
    assert.ok(limb > 0, `β ${b.toFixed(2)}: brzeg za rufą`);
    assert.ok(limb <= prev + 1e-6, `β ${b.toFixed(2)}: brzeg nie odjeżdża (${limb.toFixed(0)} po ${prev.toFixed(0)})`);
    prev = limb;
  }
});

test('kieszeń kadłuba: planeta startu w ruchu przy wejściu zostaje za rufą (brzeg sylwetki ≥ pół kadłuba + odstęp)', () => {
  const lens = new AxialLens();
  const out = { x: 0, y: 0, k: 1 };
  const R = 37800;
  const ctx = { beta: 0.05, exiting: false, angle: 0, shipX: 0, shipY: 0, camX: 0, camY: 0, zoom: 0.18, W: 1920, H: 1410, targetId: 'jupiter', hullHalf: 1170, sl: 1 };
  lens.frame(ctx);
  lens.image('planet', 'earth', -(R + 2600), 0, R, out);   // w kadrze — ruch
  for (const b of [0.05, 0.3, 0.6, 0.9, 1]) {
    ctx.beta = b;
    lens.frame(ctx);
    lens.image('planet', 'earth', -(R + 2600), 0, R, out);
    const limb = -out.x - R * out.k;
    assert.ok(limb >= ctx.hullHalf - 1e-6, `β ${b}: brzeg ${limb.toFixed(0)} j. za statkiem`);
  }
  // przy wyjściu (inny tryb przejścia) kieszeni nie ma
  ctx.exiting = true; ctx.beta = 1;
  lens.frame(ctx);
  lens.image('planet', 'mars', 0, 0, 30000, out);
  assert.ok(Math.abs(out.x) < 1e-9, 'ciało pod statkiem przy wyjściu bez kieszeni');
});

test('wielkość: największa w trawersie, maleje przed dziobem i za rufą; β = 1 — tarcza zakrywa oś ⟺ prawdziwy przelot', () => {
  const o = {};
  axialLensMap(0, 50000, 1, 0, 1, P, o);
  const k0 = o.k;
  for (const a of [5000, 50000, 500000, 5e6]) {
    axialLensMap(a, 50000, 1, 0, 1, P, o); const kf = o.k;
    axialLensMap(-a, 50000, 1, 0, 1, P, o); const kb = o.k;
    assert.ok(kf < k0 && kb < k0);
  }
  // Jowisz (48 tys. j.) w trawersie: s · 48 tys. j. promienia obrazu
  assert.ok(Math.abs(48000 * k0 - 48000 * P.s) < 1e-6);
  // kMul = 1: promień obrazu r · k vs odległość obrazu w poprzek s · l — ta sama skala
  for (const l of [20000, 60000]) {
    axialLensMap(0, l, 1, 0, 1, P, o);
    const covers = 30000 * o.k > Math.abs(o.y);
    assert.equal(covers, l < 30000);
  }
});

test('AxialLens: β = 0 — prawdziwy obraz (image → false), tryby przejścia raz na przejście, cel przy wyjściu ruchem', () => {
  const lens = new AxialLens();
  const out = { x: 0, y: 0, k: 1 };
  const ctx = { beta: 0, exiting: false, angle: 0, shipX: 0, shipY: 0, camX: 0, camY: 0, zoom: 0.06, W: 1920, H: 1410, targetId: 'jupiter' };
  lens.frame(ctx);
  assert.equal(lens.image('planet', 'jupiter', 3e6, 0, 48000, out), false, 'β = 0 — gra rysuje prawdziwy obraz');
  // wejście: Ziemia w kadrze (ruch), Jowisz daleko (wynurzenie w miejscu obrazu)
  ctx.beta = 0.2;
  lens.frame(ctx);
  assert.equal(lens.image('planet', 'earth', -40000, 0, 37800, out), true);
  const eX = out.x, eK = out.k;
  assert.ok(eX > -40000 && eX < 0, 'Ziemia (ruch) między prawdziwym miejscem a obrazem');
  assert.ok(eK < 1 && eK > 0.08, 'wielkość między prawdziwą a obrazem');
  assert.equal(lens.image('planet', 'jupiter', 3e6, 0, 48000, out), true);
  const imgFull = axialF(3e6);
  assert.ok(Math.abs(out.x - imgFull) < 1e-6, 'wynurzenie: położenie z pełnej soczewki');
  const kFade = out.k;
  ctx.beta = 0.9;
  lens.frame(ctx);
  lens.image('planet', 'jupiter', 3e6, 0, 48000, out);
  assert.ok(out.k > kFade, 'wynurza się z β');
  assert.deepEqual([lens.stats.move, lens.stats.fade], [0, 1]);
  // tryb trzyma się w przejściu (Jowisz nie przechodzi w ruch, choć β rośnie)
  ctx.beta = 1;
  lens.frame(ctx);
  lens.image('planet', 'jupiter', 3e6, 0, 48000, out);
  assert.ok(Math.abs(out.x - imgFull) < 1e-6);
  // kropka ≥ minDot px
  assert.ok(48000 * out.k * ctx.zoom >= AXIAL_LENS_DEFAULTS.minDot - 1e-9);
  // wyjście: nowe przejście, cel ruchem — przy β → 0 dochodzi do prawdziwego miejsca bez skoku
  ctx.exiting = true;
  let prevX = null;
  for (let b = 1; b >= 0.0002; b -= 0.05) {
    ctx.beta = b;
    lens.frame(ctx);
    lens.image('planet', 'jupiter', 3e6, 0, 48000, out);
    if (prevX !== null) assert.ok(out.x >= prevX - 1e-6, 'cel jedzie monotonicznie ku prawdziwemu miejscu');
    prevX = out.x;
  }
  ctx.beta = 0.001;
  lens.frame(ctx);
  lens.image('planet', 'jupiter', 3e6, 0, 48000, out);
  assert.ok(Math.abs(out.x - 3e6) < 3e6 * 0.01 && Math.abs(out.k - 1) < 0.01, `prawie prawdziwe miejsce przy β → 0 (${out.x})`);
  // próg wyłączenia soczewki (β ≤ 1e-6): obraz już w prawdziwym miejscu z dokładnością do ułamka piksela
  ctx.beta = 1.1e-6;
  lens.frame(ctx);
  lens.image('planet', 'jupiter', 3e6, 0, 48000, out);
  assert.ok(Math.abs(out.x - 3e6) * ctx.zoom < 1.5, `przeskok przy wyłączeniu ${(Math.abs(out.x - 3e6) * ctx.zoom).toFixed(2)} px`);
  ctx.beta = 0;
  lens.frame(ctx);
  assert.equal(lens.image('planet', 'jupiter', 3e6, 0, 48000, out), false);
  // po resecie — nowe wejście
  ctx.beta = 0.1; ctx.exiting = false;
  lens.frame(ctx);
  lens.image('planet', 'jupiter', 3e6, 0, 48000, out);
  assert.ok(Math.abs(out.x - imgFull) < 1e-6, 'nowe wejście: daleki cel znów wynurza się w miejscu obrazu');
});
