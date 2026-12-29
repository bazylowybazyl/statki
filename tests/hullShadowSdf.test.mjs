import './helpers/bezKarty.mjs';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, float, texture, uniform, uniformArray, uv, vec2, vec4 } from 'three/tsl';
import {
  HULL_SDF_LAYER_SIZE,
  HULL_SDF_LAYER_COUNT,
  HULL_SDF_MAX_STEPS,
  HULL_SDF_OCCLUDER_FLOATS,
  HULL_SDF_SHAFT_CAP,
  HULL_SDF_TRACE_CONSTANTS,
  HullShadowSdf,
  bakeHullSdfLayer,
  createHullSdfPlaceholderTexture,
  hullSdfShadow,
  measureHullExtent,
  packHullShaftOccluder,
  planHullSdfLayout,
  rasterizeHullMask,
  refineSdfEdges,
  sampleSdfLayer,
  signedDistanceField,
  squaredDistanceTransform,
  traceHullShadowCpu,
  hullShadowAabb
} from '../src/3d/hullShadowSdf.js';

const L = HULL_SDF_LAYER_SIZE;
const CELL_R = 5;
const ROW_H = Math.sqrt(3) * CELL_R;

// Siatka komórek kadłuba jak beamShadowGrid w hexShips3D (tablice typowane: piksel sprite'a od lewego górnego
// rogu, żywe, promień koła opisanego). Komórki w gęstym układzie (kolumny co 1,5 r, co druga przesunięta o pół
// wiersza) — koła opisane pokrywają płaszczyznę bez dziur.
function makeGrid(srcWidth, srcHeight, inside) {
  const xs = [];
  const ys = [];
  for (let c = 0; c * CELL_R * 1.5 < srcWidth; c++) {
    for (let ro = 0; ro * ROW_H < srcHeight; ro++) {
      const x = c * CELL_R * 1.5;
      const y = ro * ROW_H + (c % 2 ? ROW_H * 0.5 : 0);
      if (inside(x - srcWidth / 2, y - srcHeight / 2)) { xs.push(x); ys.push(y); }
    }
  }
  const n = xs.length;
  return {
    srcWidth, srcHeight, pivot: null,
    cellX: Float32Array.from(xs), cellY: Float32Array.from(ys), cellActive: new Uint8Array(n).fill(1),
    cellCount: n, cellRadius: CELL_R, activeStructuralCount: n
  };
}

// Komórki zniszczone (trafienia, wyrwy): pred(x, y) w pikselach sprite'a od lewego górnego rogu.
function killCells(grid, pred) {
  for (let i = 0; i < grid.cellCount; i++) {
    if (grid.cellActive[i] && pred(grid.cellX[i], grid.cellY[i])) { grid.cellActive[i] = 0; grid.activeStructuralCount--; }
  }
}

// Kadłub testowy: korpus 360×120 + dwa zęby dziobu (+x) z przerwą 40 px.
const forkHull = (x, y) => {
  if (x >= -200 && x <= 60 && Math.abs(y) <= 60) return true;
  if (x > 60 && x <= 200 && Math.abs(y) >= 20 && Math.abs(y) <= 60) return true;
  return false;
};

function bake(grid) {
  const data = new Uint8Array(L * L);
  const layout = bakeHullSdfLayer(grid, null, data, 0, {});
  return { data, layout };
}

// Mesh kadłuba: T(ex, -ey) · Rz(rot) · S(sx, -sy) — punkt lokalny do three-space.
function meshToWorld(lx, ly, ex, ey, rot, sx, sy) {
  const X = sx * lx, Y = -sy * ly;
  const c = Math.cos(rot), s = Math.sin(rot);
  return [ex + c * X - s * Y, -ey + s * X + c * Y];
}

test('EDT zgadza się z brute force', () => {
  const w = 23, h = 17;
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const mask = new Uint8Array(w * h).map(() => (rnd() < 0.12 ? 1 : 0));
  const got = squaredDistanceTransform(mask, w, h, 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = Infinity;
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        if (mask[yy * w + xx] === 1) best = Math.min(best, (x - xx) ** 2 + (y - yy) ** 2);
      }
      assert.equal(got[y * w + x], best, `teksel ${x},${y}`);
    }
  }
});

test('SDF: ujemne w środku, zero w połowie między tekselem pełnym a pustym', () => {
  const w = 20, h = 12;
  const inside = new Uint8Array(w * h);
  for (let y = 3; y < 9; y++) for (let x = 4; x < 16; x++) inside[y * w + x] = 1;
  const sdf = signedDistanceField(inside, w, h);
  assert.equal(sdf[5 * w + 4], -0.5);          // brzegowy pełny
  assert.equal(sdf[5 * w + 3], 0.5);           // brzegowy pusty
  assert.ok(sdf[6 * w + 9] < -2);              // głęboko w środku
  assert.equal(sdf[6 * w + 0], 3.5);           // 4 teksele od brzegu
});

test('pieczenie: sylwetka z żywych komórek, margines wokół, poza siatką „daleko”', () => {
  const grid = makeGrid(420, 160, forkHull);
  const { data, layout } = bake(grid);
  assert.ok(layout.gw <= L && layout.gh <= L);
  // zakres komórek + promień + margines 12 tekseli z każdej strony
  const ext = measureHullExtent(grid);
  assert.ok(layout.originX < ext.minX - 11 * layout.texel);
  assert.ok(layout.originX + layout.gw * layout.texel > ext.maxX + 11 * layout.texel);
  const at = (lx, ly) => sampleSdfLayer(data, 0, (lx - layout.originX) / (layout.texel * L), (ly - layout.originY) / (layout.texel * L));
  assert.ok(at(-100, 0) < 0.45, 'środek korpusu w środku sylwetki');
  assert.ok(at(150, 40) < 0.5, 'ząb dziobu w środku sylwetki');
  assert.ok(at(150, 0) > 0.5, 'przerwa między zębami NIE jest kadłubem');
  assert.ok(at(-100, 140) > 0.9, 'daleko od burty');
  assert.equal(data[(L - 1) * L + (L - 1)], 255, 'poza siatką kadłuba = daleko');
});

test('krawędź z alfy: zero SDF poniżej teksela od prawdziwej burty', () => {
  // Komórki sięgają dalej niż burta, więc krawędź wyznacza alfa (jak w grze).
  const grid = makeGrid(400, 200, (x, y) => Math.abs(x) < 170 && Math.abs(y) < 75);
  const layout = planHullSdfLayout(measureHullExtent(grid), CELL_R, {});
  const n = layout.gw * layout.gh;
  const mask = new Uint8Array(n);
  const hex = new Uint8Array(n);
  const sdf = new Float32Array(n);
  // Wiersz przez środek statku, zero SDF interpolowane liniowo jak w teksturze.
  const zeroCrossing = () => {
    const gy = Math.round((0 - layout.originY) / layout.texel - 0.5);
    for (let gx = 0; gx < layout.gw - 1; gx++) {
      const a = sdf[gy * layout.gw + gx], b = sdf[gy * layout.gw + gx + 1];
      if (gx * layout.texel + layout.originX > 0 && a < 0 && b >= 0) {
        return layout.originX + (gx + 0.5 + a / (a - b)) * layout.texel;
      }
    }
    return NaN;
  };
  let worstBinary = 0, worstRefined = 0;
  for (const edge of [150.1, 150.37, 150.63, 150.9, 151.8, 152.45]) {
    // Alfa 1 px na piksel sprite'a, wygładzona na krawędzi (pokrycie piksela).
    const alpha = { data: new Uint8Array(400 * 200), w: 400, h: 200 };
    for (let y = 0; y < 200; y++) for (let x = 0; x < 400; x++) {
      const lx = x + 0.5 - 200, ly = y + 0.5 - 100;
      const cx = Math.min(1, Math.max(0, edge - Math.abs(lx) + 0.5));
      alpha.data[y * 400 + x] = Math.abs(ly) < 60 ? Math.round(cx * 255) : 0;
    }
    rasterizeHullMask(grid, layout, alpha, mask, hex);
    signedDistanceField(mask, layout.gw, layout.gh, sdf);
    worstBinary = Math.max(worstBinary, Math.abs(zeroCrossing() - edge) / layout.texel);
    refineSdfEdges(sdf, hex, grid, layout, alpha);
    worstRefined = Math.max(worstRefined, Math.abs(zeroCrossing() - edge) / layout.texel);
  }
  assert.ok(worstBinary > 0.25, `maska binarna powinna pływać (było ${worstBinary.toFixed(3)})`);
  assert.ok(worstRefined < 0.2, `po doprecyzowaniu < 0,2 teksela (było ${worstRefined.toFixed(3)})`);
});

test('pakowanie okludera odwraca przekształcenie mesha kadłuba', () => {
  const grid = makeGrid(420, 160, forkHull);
  const { layout } = bake(grid);
  const packed = new Float32Array(HULL_SDF_OCCLUDER_FLOATS);
  const cases = [
    [1200, -300, -0.7, 1, 1],
    [-5000, 800, 2.3, 1.6, 1.6],
    [0, 0, 0, 0.8, 1.25],
    [300, 90, -3.0, -1, 1]      // lustro X
  ];
  for (const [ex, ey, rot, sx, sy] of cases) {
    packHullShaftOccluder(packed, 0, ex, ey, rot, sx, sy, layout, 3);
    for (const [lx, ly] of [[-150, 30], [120, -45], [0, 0]]) {
      const [wx, wy] = meshToWorld(lx, ly, ex, ey, rot, sx, sy);
      const rx = wx - packed[0], ry = wy - packed[1];
      const u = packed[4] * rx + packed[5] * ry;
      const v = packed[6] * rx + packed[7] * ry;
      assert.ok(Math.abs(u - (lx - layout.originX) / (layout.texel * L)) < 1e-5, `u dla rot ${rot}`);
      assert.ok(Math.abs(v - (ly - layout.originY) / (layout.texel * L)) < 1e-5, `v dla rot ${rot}`);
    }
    assert.equal(packed[10], 3);
    assert.ok(Math.abs(packed[8] - (layout.gw - 0.5) / L) < 1e-6);
  }
});

function setupTrace(grid, { ex = 0, ey = 0, rot = 0, sx = 1, sy = 1 } = {}) {
  const { data, layout } = bake(grid);
  const packed = new Float32Array(HULL_SDF_OCCLUDER_FLOATS);
  packHullShaftOccluder(packed, 0, ex, ey, rot, sx, sy, layout, 0);
  // Słońce daleko w kierunku d (three-space).
  return (lx, ly, d, extra = null) => {
    const [wx, wy] = meshToWorld(lx, ly, ex, ey, rot, sx, sy);
    const len = Math.hypot(d[0], d[1]);
    return traceHullShadowCpu(wx, wy, d[0] / len, d[1] / len, 1e9, packed, 0, data, { steps: 24, lenMul: 3, ...extra });
  };
}

test('cień startuje przy burcie, kadłub nie rzuca cienia sam na siebie', () => {
  const grid = makeGrid(420, 160, forkHull);
  const toSunPlusX = [1, 0];               // słońce od dziobu (+x sprite'a = +x three przy rot 0)
  const shade = setupTrace(grid);
  assert.ok(shade(-212, 0, toSunPlusX) > 0.95, 'tuż za rufą: pełny cień');
  assert.ok(shade(-400, 0, toSunPlusX) > 0.9, 'dalej za rufą: nadal cień');
  assert.equal(shade(-100, 0, toSunPlusX), 0, 'środek kadłuba: bez samocienia');
  assert.equal(shade(-190, 50, toSunPlusX), 0, 'kadłub przy rufie: bez samocienia');
  assert.equal(shade(230, 0, toSunPlusX), 0, 'przed dziobem (od strony słońca): światło');
  assert.equal(shade(-300, 160, toSunPlusX), 0, 'obok kadłuba, poza półcieniem: światło');
  assert.equal(shade(-3000, 0, toSunPlusX), 0, 'poza zasięgiem smugi: światło');
});

// Kanał tła (maska G — mgławica, gwiazdy) bez pominięcia własnego kadłuba: sylwetka SDF jest szersza
// od rysowanej skóry przy dziurach, więc z pominięciem tło w pasie przy brzegu wyrwy wychodziło
// oświetlone, a głębiej w cieniu — jasna obwódka wyglądała jak przezroczysty kadłub (2026-10-07).
test('kanał tła: pod własnym kadłubem i w wyrwie cień, powierzchnia bez samocienia', () => {
  const grid = makeGrid(420, 160, forkHull);
  // Zamknięta wyrwa w korpusie: x ∈ (-100, -40), |y| < 25.
  killCells(grid, (gx, gy) => gx - 210 > -100 && gx - 210 < -40 && Math.abs(gy - 80) < 25);
  const shade = setupTrace(grid);
  const toSun = [1, 0];
  const back = { backdrop: true };
  assert.equal(shade(-115, 0, toSun), 0, 'blacha przy brzegu wyrwy: powierzchnia bez samocienia');
  assert.ok(shade(-115, 0, toSun, back) > 0.95, 'tło pod tą samą blachą: cień jak w głębi wyrwy');
  assert.ok(shade(-70, 0, toSun, back) > 0.9, 'środek wyrwy: tło w cieniu kadłuba od strony słońca');
  assert.ok(shade(-70, 0, toSun) > 0.9, 'środek wyrwy: powierzchnia (np. odłamek) też');
  assert.ok(shade(20, 40, toSun, back) > 0.95, 'tło pod pełnym korpusem');
  assert.equal(shade(230, 0, toSun, back), 0, 'przed dziobem (od strony słońca): światło');
  assert.equal(shade(-300, 160, toSun, back), 0, 'obok kadłuba, poza półcieniem: światło');
});

test('przerwa w widelcu dziobu przepuszcza światło (kapsuła ją zalewała)', () => {
  const grid = makeGrid(420, 160, forkHull);
  const shade = setupTrace(grid, { rot: 0.9, ex: 700, ey: -200, sx: 1.3, sy: 1.3 });
  // Słońce przed dziobem, wzdłuż osi zębów (w układzie statku +x) — w świecie
  // obrócone razem z meshem.
  const dirLocal = [1, 0];
  const [ax, ay] = meshToWorld(0, 0, 0, 0, 0.9, 1, 1);
  const [bx, by] = meshToWorld(dirLocal[0], dirLocal[1], 0, 0, 0.9, 1, 1);
  const d = [bx - ax, by - ay];
  assert.equal(shade(150, 0, d), 0, 'środek przerwy: promień wychodzi otwartym końcem widelca');
  assert.ok(shade(50, 0, d) === 0, 'korpus: bez samocienia');
  assert.ok(shade(-230, 0, d) > 0.95, 'za rufą: cień całego kadłuba');
});

test('dziura po trafieniach wpuszcza światło po ponownym upieczeniu', () => {
  const grid = makeGrid(420, 160, forkHull);
  // Wyrwa przez całą szerokość korpusu przy x ∈ [-60, -20].
  killCells(grid, (gx) => gx - 210 > -60 && gx - 210 < -20);
  const shade = setupTrace(grid);
  const toSunDown = [0, -1];               // słońce „pod” statkiem w three-space = +y sprite'a
  assert.equal(shade(-40, -90, toSunDown), 0, 'za wyrwą: światło przechodzi');
  assert.ok(shade(-120, -90, toSunDown) > 0.9, 'za pełnym korpusem: cień');
});

test('warstwy: wspólna dla świeżej floty, własna po trafieniu, nowa po zmianie tablic komórek, LRU', () => {
  HullShadowSdf.ensureTexture();
  const image = { width: 420, height: 160 };   // bez DOM: sama maska komórek
  const a = makeGrid(420, 160, forkHull);
  const b = makeGrid(420, 160, forkHull);
  a.armorImage = image;
  b.armorImage = image;

  HullShadowSdf.beginFrame(1);
  const ea = HullShadowSdf.acquire(a, 0);
  const eb = HullShadowSdf.acquire(b, 0);
  assert.ok(ea && eb);
  assert.equal(ea, eb, 'świeże kadłuby tego typu dzielą warstwę');
  assert.equal(HullShadowSdf.stats.bakes, 1);

  const hit = (grid, from, count) => {
    for (let i = from; i < from + count; i++) grid.cellActive[i] = 0;
    grid.activeStructuralCount -= count;
  };
  // Draśnięcie (kilka komórek): dalej wspólna sylwetka, bez pieczenia.
  hit(a, 10, 3);
  HullShadowSdf.beginFrame(2);
  assert.equal(HullShadowSdf.acquire(a, 100), eb);
  assert.equal(HullShadowSdf.stats.bakes, 0);
  // Poważne trafienie: własna warstwa, szablon zostaje dla reszty floty.
  hit(a, 100, 40);
  HullShadowSdf.beginFrame(3);
  const ea2 = HullShadowSdf.acquire(a, 200);
  assert.notEqual(ea2.layer, eb.layer);
  assert.equal(HullShadowSdf.stats.bakes, 1);
  // Drobny ubytek: bez pieczenia przez REBAKE_MS, a nawet po nim (za mały).
  hit(a, 200, 1);
  HullShadowSdf.beginFrame(4);
  HullShadowSdf.acquire(a, 700);
  HullShadowSdf.beginFrame(5);
  HullShadowSdf.acquire(a, 1500);
  assert.equal(HullShadowSdf.stats.bakes, 0, 'drobny ubytek czeka');
  HullShadowSdf.beginFrame(6);
  HullShadowSdf.acquire(a, 4300);
  assert.equal(HullShadowSdf.stats.bakes, 1, 'drobny ubytek po REBAKE_SMALL_MS');
  // Duży ubytek: pieczenie po REBAKE_MS.
  hit(a, 300, 30);
  HullShadowSdf.beginFrame(7);
  HullShadowSdf.acquire(a, 4800);
  assert.equal(HullShadowSdf.stats.bakes, 0);
  HullShadowSdf.beginFrame(8);
  HullShadowSdf.acquire(a, 5400);
  assert.equal(HullShadowSdf.stats.bakes, 1, 'duży ubytek po REBAKE_MS');
  assert.equal(HullShadowSdf.acquire(b, 5400), eb, 'reszta floty dalej na szablonie');

  // Wrak: ten sam obiekt siatki, nowe tablice komórek (zagęszczenie magazynu ciała po rozpadzie).
  const wreck = makeGrid(420, 160, (x, y) => x < -100 && Math.abs(y) < 50);
  wreck.isFragment = true;
  wreck.armorImage = image;
  HullShadowSdf.beginFrame(9);
  const w1 = HullShadowSdf.acquire(wreck, 6000);
  const w1Width = w1.layout.gw;
  const next = makeGrid(420, 160, (x, y) => Math.abs(x) < 150 && Math.abs(y) < 50);
  for (const k of ['cellX', 'cellY', 'cellActive', 'cellCount', 'activeStructuralCount']) wreck[k] = next[k];
  HullShadowSdf.beginFrame(10);
  const w2 = HullShadowSdf.acquire(wreck, 6100);
  assert.equal(HullShadowSdf.stats.bakes, 1, 'nowe tablice komórek = nowe pieczenie');
  assert.notEqual(w2.layout.gw, w1Width);

  // Budżet klatki: najwyżej 2 pieczenia i 2,5 ms ich czasu; pierwsze pieczenie klatki idzie zawsze. Zegar budżetu
  // podmieniony — każdy odczyt przesuwa czas o `tick` ms, pieczenie czyta go dwa razy, więc kosztuje `tick` ms
  // (czasem ściany pierwsze pieczenie na obciążonej maszynie przekraczało budżet i drugie przepadało).
  let shape = 0;
  const freshGrids = (n) => Array.from({ length: n }, () => {
    const w = 300 + 10 * shape++;
    const g = makeGrid(w, 120, (x, y) => Math.abs(x) < 100 && Math.abs(y) < 40);
    g.armorImage = { width: w, height: 120 };
    return g;
  });
  const bakeFrame = (frameId, n) => {
    HullShadowSdf.beginFrame(frameId);
    return freshGrids(n).map((g) => HullShadowSdf.acquire(g, 7000));
  };
  const realClock = HullShadowSdf.clock;
  let fakeNow = 0;
  let tick = 0;
  HullShadowSdf.clock = () => (fakeNow += tick);
  try {
    let got = bakeFrame(11, 3);
    assert.ok(got[0] && got[1], 'dwa pieczenia w klatce');
    assert.equal(got[2], null, 'trzecie pieczenie czeka na następną klatkę');
    tick = 1;
    got = bakeFrame(12, 3);
    assert.ok(got[0] && got[1], 'pieczenia po 1 ms mieszczą się w budżecie');
    assert.equal(got[2], null);
    tick = 3;
    got = bakeFrame(13, 2);
    assert.ok(got[0], 'pierwsze pieczenie klatki idzie zawsze');
    assert.equal(got[1], null, 'pieczenie 3 ms wyczerpało budżet 2,5 ms');
    assert.equal(HullShadowSdf.stats.bakeMs, 3);
    tick = 1000;
    got = bakeFrame(14, 2);
    assert.ok(got[0], 'zagłodzony wątek: dalej jedno pieczenie na klatkę');
    assert.equal(got[1], null);
  } finally {
    HullShadowSdf.clock = realClock;
  }

  // LRU: zapełniamy wszystkie warstwy; nowy kształt wypiera najdawniej używaną.
  let frame = 15;
  const many = [];
  for (let i = 0; i < HULL_SDF_LAYER_COUNT + 1; i++) {
    const g = makeGrid(200, 80, (x, y) => Math.abs(x) < 60 + (i % 7) && Math.abs(y) < 30);
    g.armorImage = { width: 200, height: 80, id: i };
    many.push(g);
    HullShadowSdf.beginFrame(frame++);
    assert.ok(HullShadowSdf.acquire(g, 5000 + i), `kształt ${i} dostaje warstwę`);
  }
  assert.ok(HullShadowSdf.stats.evictions > 0);
  const layers = new Set(HullShadowSdf.layers.map((l) => l.owner));
  assert.equal(layers.size, HULL_SDF_LAYER_COUNT, 'każda warstwa ma jednego właściciela');
});

test('kadłub bez żywej komórki: bez cienia (także z szablonu), bez wyjątku, bez pieczenia co klatkę', () => {
  HullShadowSdf.reset();
  const image = { width: 420, height: 160, id: 'hulk' };
  const fleet = makeGrid(420, 160, forkHull);
  const hulk = makeGrid(420, 160, forkHull);
  fleet.armorImage = image;
  hulk.armorImage = image;
  const strip = (grid, from, to) => {
    for (let i = from; i < to; i++) grid.cellActive[i] = 0;
    grid.activeStructuralCount -= to - from;
  };
  // Wyniki acquire porównujemy przez ===: assert.equal na wpisie z tablicą
  // komórek rozwija ją w komunikacie porażki (OOM).
  HullShadowSdf.beginFrame(1);
  const tpl = HullShadowSdf.acquire(fleet, 0);
  assert.ok(tpl && tpl.layer >= 0, 'szablon floty');
  strip(hulk, 0, 60);
  HullShadowSdf.beginFrame(2);
  const own = HullShadowSdf.acquire(hulk, 0);
  assert.ok(own && own.layer >= 0 && own !== tpl, 'własna warstwa po poważnym trafieniu');
  const ownLayer = own.layer;

  // Ostatnia komórka zniszczona, stara sylwetka dojrzała do pieczenia. Tu acquire
  // rzucał TypeError: pieczenie oddało warstwę, a _touch sięgał po layers[-1].
  strip(hulk, 60, hulk.cellCount);
  HullShadowSdf.beginFrame(3);
  assert.ok(HullShadowSdf.acquire(hulk, 5000) === null, 'pusty kadłub nie rzuca cienia');
  assert.ok(HullShadowSdf.layers[ownLayer].owner === null, 'warstwa wraca do puli');
  assert.ok(HullShadowSdf.acquire(fleet, 5000) === tpl, 'szablon zostaje dla reszty floty');

  const bake = HullShadowSdf._bake;
  let bakeCalls = 0;
  HullShadowSdf._bake = function (...args) {
    bakeCalls++;
    return bake.apply(this, args);
  };
  try {
    for (let f = 4; f < 9; f++) {
      HullShadowSdf.beginFrame(f);
      assert.ok(HullShadowSdf.acquire(hulk, f * 5000) === null, `klatka ${f}: bez cienia szablonu`);
    }
    assert.equal(bakeCalls, 0, 'pusty kadłub nie piecze się co klatkę');
  } finally {
    HullShadowSdf._bake = bake;
  }

  // Komórki wracają (odrost — nowa liczba żywych): sylwetka piecze się od razu.
  for (let i = 60; i < hulk.cellCount; i++) hulk.cellActive[i] = 1;
  hulk.activeStructuralCount = hulk.cellCount - 60;
  HullShadowSdf.beginFrame(9);
  const back = HullShadowSdf.acquire(hulk, 50000);
  assert.ok(back && back.layer >= 0 && back !== tpl, 'cień wraca z własnej warstwy');
  assert.equal(HullShadowSdf.stats.bakes, 1);
});

test('pieczenie wgrywa jedną warstwę przez hak (WebGPU), bez haka / przed pierwszym wgraniem — całą tablicę', () => {
  HullShadowSdf.reset();
  const tex = HullShadowSdf.ensureTexture();
  const calls = [];
  const prev = HullShadowSdf.layerUploader;
  try {
    // Hak odmawia (tablica jeszcze nie na GPU) — needsUpdate jak dotąd.
    HullShadowSdf.layerUploader = (t, layer) => { calls.push(layer); return false; };
    const a = makeGrid(300, 120, (x, y) => Math.abs(x) < 100 && Math.abs(y) < 40);
    a.armorImage = { width: 300, height: 120, id: 'hak-a' };
    let v = tex.version;
    HullShadowSdf.beginFrame(1);
    const ea = HullShadowSdf.acquire(a, 0);
    assert.ok(ea && ea.layer >= 0);
    assert.deepEqual(calls, [ea.layer]);
    assert.ok(tex.version > v, 'odmowa haka = needsUpdate');
    assert.ok(tex.layerUpdates.has(ea.layer));
    // Hak przyjmuje — tablica bez needsUpdate (three r183 w WebGPU wgrałby wszystkie 64 warstwy).
    HullShadowSdf.layerUploader = (t, layer) => { calls.push(layer); return t === tex; };
    const b = makeGrid(310, 120, (x, y) => Math.abs(x) < 90 && Math.abs(y) < 40);
    b.armorImage = { width: 310, height: 120, id: 'hak-b' };
    v = tex.version;
    HullShadowSdf.beginFrame(2);
    const eb = HullShadowSdf.acquire(b, 0);
    assert.ok(eb && eb.layer >= 0 && eb.layer !== ea.layer);
    assert.equal(calls.at(-1), eb.layer);
    assert.equal(tex.version, v, 'warstwa poszła hakiem — bez pełnego wgrania');
    assert.equal(HullShadowSdf.stats.layerUploads, 1);
  } finally {
    HullShadowSdf.layerUploader = prev;
  }
});

// Port WebGPU (zadanie 03): marsz po SDF to funkcja TSL (hullSdfShadow) wklejana w graf
// passa maski — dawny test tekstu GLSL zastępuje WGSL zbudowany w Node (bez GPU):
// te same stałe co lustro CPU, próbki warstw z jawnym poziomem 0 i indeksem warstwy,
// pętle z granicą z uniformów (bez rozwijania w JS). Liczby z GPU ↔ lustro CPU i maska
// w grze ↔ baza WebGL: scripts/webgpu/maska-slonca.mjs.
test('TSL: marsz po tablicy warstw ze stałymi lustra CPU, próbki jawnym LOD, pętle z uniformów', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const placeholder = createHullSdfPlaceholderTexture();
  // Pusta tablica czytałaby się jako „wszędzie kadłub” — zastępcza to „daleko” (255).
  assert.equal(placeholder.isDataArrayTexture, true);
  assert.equal(placeholder.image.data[0], 255);
  assert.equal(placeholder.magFilter, THREE.LinearFilter, 'filtr liniowy: ścieżka textureSampleLevel wybierana przy budowie');
  const u = {
    uHullSdf: texture(placeholder, vec2(0.5)),
    uHullCount: uniform(0, 'int'),
    uHullSteps: uniform(24, 'int'),
    uHullLenMul: uniform(3.0),
    uHullA: uniformArray(v4(HULL_SDF_SHAFT_CAP), 'vec4'),
    uHullM: uniformArray(v4(HULL_SDF_SHAFT_CAP), 'vec4'),
    uHullC: uniformArray(v4(HULL_SDF_SHAFT_CAP), 'vec4')
  };
  const material = new THREE.NodeMaterial();
  material.fragmentNode = Fn(() => vec4(hullSdfShadow(u, uv().mul(1000.0), vec2(1.0, 0.0), float(1.0e6)), 0.0, 1.0))();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material);
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = material;
  b.build();
  const wgsl = b.fragmentShader;
  assert.match(wgsl, /texture_2d_array<f32>/);
  const samples = wgsl.match(/textureSampleLevel\( \w+, \w+_sampler, [^;]*, i32\( \w+ \), 0\.0 \)/g) || [];
  assert.equal(samples.length, 2, 'próbka samocienia + próbka marszu, obie z poziomem 0 i warstwą');
  assert.doesNotMatch(wgsl, /textureSample\(/, 'bez próbek z pochodnymi w pętli zależnej od piksela');
  // Stałe marszu = te, z których liczy lustro CPU (traceHullShadowCpu).
  const C = HULL_SDF_TRACE_CONSTANTS;
  for (const [name, value] of Object.entries({ uvMin: C.uvMin, softRatio: C.softRatio, selfRatio: C.selfRatio, stepRatio: C.stepRatio, penumbraStep: C.penumbraStep })) {
    assert.ok(wgsl.includes(String(value)), `stała ${name} (${value}) w WGSL`);
  }
  // Jedna pętla po kadłubach i jedna po krokach, granice z uniformów (int), bez rozwinięcia.
  assert.equal((wgsl.match(/for \( var hullIdx : i32 = 0; hullIdx < \w+\.\w+; hullIdx \+\+ \)/g) || []).length, 1);
  assert.equal((wgsl.match(/for \( var hullStep : i32 = 0; hullStep < \w+\.\w+; hullStep \+\+ \)/g) || []).length, 1);
  assert.ok(HULL_SDF_MAX_STEPS >= 24, 'Core3D obcina uHullSteps do HULL_SDF_MAX_STEPS');
  // Lustro CPU i marsz dzielą rozkład siatki (planowanie z tych samych stałych).
  const layout = planHullSdfLayout({ minX: -100, maxX: 100, minY: -40, maxY: 40, count: 10 }, 5);
  assert.ok(layout.gw > 0 && layout.gh > 0);
});

// Pudło cienia kadłuba (uHullB, hullShadowAabb — szybkie odrzucenie piksela w masce słońca, 2026-10-17): każdy piksel,
// który marsz zacienia (oba kanały, słońce daleko i blisko, obroty, skale, zasięg), leży w pudle — inaczej odrzucenie
// zmieniłoby obraz. Pudło nie jest też dużo większe od prawdziwego obszaru cienia.
test('hullShadowAabb: pudło zawiera każdy piksel w cieniu kadłuba (marsz CPU), bez nadmiaru', () => {
  const grid = makeGrid(420, 160, forkHull);
  const { data, layout } = bake(grid);
  const packed = new Float32Array(HULL_SDF_OCCLUDER_FLOATS);
  const bb = new Float64Array(4);
  let rnd = 12345;
  const r = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
  let shaded = 0, hugeBoxes = 0, sumRatio = 0, boxes = 0;
  for (let c = 0; c < 24; c++) {
    const ex = (r() - 0.5) * 20000, ey = (r() - 0.5) * 20000, rot = (r() - 0.5) * 6.3;
    const sc = 0.6 + r() * 1.4, sx = r() < 0.2 ? -sc : sc, sy = sc;
    const lenMul = 2 + r() * 2;
    packHullShaftOccluder(packed, 0, ex, ey, rot, sx, sy, layout, 0);
    const ang = r() * 6.283, sunR = c % 6 === 0 ? 3000 + r() * 4000 : 1e6 + r() * 5e6;
    const sunX = ex + Math.cos(ang) * sunR, sunY = -ey + Math.sin(ang) * sunR;
    hullShadowAabb(bb, 0, packed, 0, sunX, sunY, lenMul);
    const huge = bb[2] - bb[0] > 1e20;
    if (huge) hugeBoxes++;
    // próbki w szerokim kwadracie wokół kadłuba
    const R = (420 * sc + packed[3] * lenMul) * 1.6;
    let inShadow = 0, area = 0;
    let sx0 = Infinity, sy0 = Infinity, sx1 = -Infinity, sy1 = -Infinity;
    for (let k = 0; k < 5000; k++) {
      const wx = ex + (r() - 0.5) * 2 * R, wy = -ey + (r() - 0.5) * 2 * R;
      const dx = sunX - wx, dy = sunY - wy, dd = Math.hypot(dx, dy);
      if (dd < 1) continue;
      const s0 = traceHullShadowCpu(wx, wy, dx / dd, dy / dd, dd, packed, 0, data, { steps: 32, lenMul });
      const s1 = traceHullShadowCpu(wx, wy, dx / dd, dy / dd, dd, packed, 0, data, { steps: 32, lenMul, backdrop: true });
      if (s0 > 0 || s1 > 0) {
        inShadow++;
        assert.ok(wx >= bb[0] && wx <= bb[2] && wy >= bb[1] && wy <= bb[3], `przypadek ${c}: piksel w cieniu poza pudłem (${wx.toFixed(1)}, ${wy.toFixed(1)})`);
        if (wx < sx0) sx0 = wx; if (wx > sx1) sx1 = wx; if (wy < sy0) sy0 = wy; if (wy > sy1) sy1 = wy;
      }
    }
    shaded += inShadow;
    if (!huge && inShadow > 50) { sumRatio += ((bb[2] - bb[0]) * (bb[3] - bb[1])) / Math.max(1, (sx1 - sx0) * (sy1 - sy0)); boxes++; }
  }
  assert.ok(shaded > 1500, `za mało pikseli w cieniu do sprawdzenia: ${shaded}`);
  assert.ok(hugeBoxes >= 1 && hugeBoxes <= 6, `słońce blisko → pudło „wszędzie” (${hugeBoxes})`);
  assert.ok(boxes > 10 && sumRatio / boxes < 2.5, `pudło nie za luźne: średnio ${(sumRatio / boxes).toFixed(2)} × obszaru cienia`);
});

test('hullSdfShadow: odrzucenie pudłem (uHullB) przed odczytem A / M / C kadłuba', () => {
  const src = readFileSync(new URL('../src/3d/hullShadowSdf.js', import.meta.url), 'utf8').split(String.fromCharCode(13)).join('');
  const at = src.indexOf('const hB = u.uHullB.element(hullIdx);');
  assert.ok(at > 0 && at < src.indexOf('const hA = u.uHullA.element(hullIdx).toVar();'), 'pudło przed A');
  const core = readFileSync(new URL('../src/3d/core3d.js', import.meta.url), 'utf8');
  assert.ok(core.includes('hullShadowAabb(bb, 0, hulls, base, sunW.x, sunW.y, lenMul);'));
});
