// Miasto na grzbiecie (prototyp do makiety, src/game/hullDesign/hullDesignCity.js): to samo wejście daje to samo
// miasto, miasto jest lustrzane względem osi, bryły nie wchodzą na moduły ani poza odsłoniętą maszynownię płytki,
// przy gniazdach broni trzyma stożek ostrzału, a małe okręty schodzą do niskich brył albo do zera. Bez zegara ściennego.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hullDesignPreset } from '../src/game/hullDesign/hullDesignPresets.js';
import { buildHullField } from '../src/game/hullDesign/hullDesignGeometry.js';
import { buildHullBoard, hullBoardSample } from '../src/game/hullDesign/hullDesignBoard.js';
import { pipeModuleSdf } from '../src/game/hullDesign/hullDesignPipes.js';
import { buildHullCity, hullCitySample, HD_CITY_VARIANTS, HD_CITY_TUNE } from '../src/game/hullDesign/hullDesignCity.js';

/** Drednot z otwartym rowem osi (jak w makiecie tematów 1 i 3: zdjęte płyty grzbietu). */
function openTrench(d0) {
  const d = structuredClone(d0);
  d.shapes = d.shapes.filter((s) => !(s.kind === 'block' && (s.level ?? 1) >= 1 && s.y === 0 && s.x > -2700 && s.x < 2460));
  return d;
}
const cache = {};
function setup(k) {
  if (cache[k]) return cache[k];
  const d = k === 'row' ? openTrench(hullDesignPreset('dreadnought')) : hullDesignPreset(k);
  const field = buildHullField(d);
  return (cache[k] = { field, board: buildHullBoard(field, { variant: 'A' }) });
}
function digest(arr) {
  const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

test('miasto: to samo pole, płytka i wariant → to samo miasto; inne ziarno → inne', () => {
  const { field, board } = setup('row');
  for (const v of Object.keys(HD_CITY_VARIANTS)) {
    const a = buildHullCity(field, board, { variant: v }), b = buildHullCity(field, board, { variant: v });
    assert.equal(JSON.stringify(a.bldgs), JSON.stringify(b.bldgs), `wariant ${v}`);
    assert.equal(digest(a.id), digest(b.id), `wariant ${v}: raster`);
    assert.ok(a.stats.bldgs > 50, `wariant ${v}: za mało brył na drednocie (${a.stats.bldgs})`);
    assert.ok(a.stats.dominants >= 3, `wariant ${v}: dominanty (${a.stats.dominants})`);
  }
  const c = buildHullCity(field, board, { variant: 'A', seed: 4242 });
  assert.notEqual(JSON.stringify(c.bldgs), JSON.stringify(buildHullCity(field, board, { variant: 'A' }).bldgs));
});

test('miasto: lustro — bryły po stronie y ≤ 0 albo na osi, próbka (x, y) = próbka (x, −y)', () => {
  const { field, board } = setup('row');
  const city = buildHullCity(field, board, { variant: 'A' });
  for (const b of city.bldgs) {
    if (b.axis) assert.equal(b.y, 0);
    else assert.ok(b.y + b.hh <= 1e-9, 'bryła po stronie y > 0');
  }
  const s1 = {}, s2 = {};
  let n = 0;
  for (const b of city.bldgs) {
    for (let q = 0; q < 6; q++) {
      const x = b.x + b.hw * (((q * 0.618) % 1) * 2 - 1) * 0.9, y = -(b.y + b.hh * (((q * 0.755) % 1) * 2 - 1) * 0.9);
      hullCitySample(city, x, y, s1); hullCitySample(city, x, -y, s2);
      assert.deepEqual({ ...s1, v: 0 }, { ...s2, v: 0 });
      if (s1.h > 0) n++;
    }
  }
  assert.ok(n > 100, `za mało próbek w bryłach (${n})`);
});

test('miasto: bryły stoją na odsłoniętej maszynowni, z dala od modułów; przy gniazdach broni — stożek ostrzału', () => {
  const { field, board } = setup('row');
  const mods = field.expanded.modules;
  const Du = board.detail;
  for (const v of Object.keys(HD_CITY_VARIANTS)) {
    const city = buildHullCity(field, board, { variant: v });
    const s = {}, bs = {};
    for (let bi = 0; bi < city.bldgs.length; bi++) {
      const b = city.bldgs[bi];
      for (let q = 0; q < 9; q++) {
        const x = b.x + b.hw * ((q % 3) - 1) * 0.95, y = Math.min(0, b.y + b.hh * (Math.floor(q / 3) - 1) * 0.95);
        hullCitySample(city, x, y, s);
        if (s.h <= 0) continue;
        hullBoardSample(board, x, y, bs);
        assert.ok(bs.dom > 0.5, `${v}: bryła ${bi} poza maszynownią płytki (${x.toFixed(0)}, ${y.toFixed(0)})`);
        for (const m of mods) assert.ok(pipeModuleSdf(m, x, y) > 0, `${v}: bryła ${bi} na module ${m.type}`);
      }
      // stożek ostrzału: wierzch bryły (z masztem) nie wyżej niż sufit z każdej wieży
      const top = Math.max(...b.tiers.map((t) => t.h));
      for (const f of city.fire) {
        const dx = Math.max(0, Math.abs(f.x - b.x) - b.hw), dy = Math.max(0, Math.abs(f.y - b.y) - b.hh);
        const d = Math.hypot(dx, dy) - f.r;
        const cap = HD_CITY_TUNE.turretTop + Math.max(0, d / Du - HD_CITY_TUNE.fireClear) * HD_CITY_TUNE.fireSlope;
        assert.ok(top <= cap + 1e-6, `${v}: bryła ${bi} (${top.toFixed(1)} jd) ponad stożkiem ostrzału (${cap.toFixed(1)} jd)`);
      }
    }
  }
});

test('miasto: małe okręty — Bellator i Citadella bez zabudowy, Colossus najwyżej niskie bryły', () => {
  for (const k of ['bellator', 'citadella']) {
    const { field, board } = setup(k);
    for (const v of Object.keys(HD_CITY_VARIANTS)) assert.equal(buildHullCity(field, board, { variant: v }).bldgs.length, 0, `${k} ${v}`);
  }
  const { field, board } = setup('colossus');
  for (const v of Object.keys(HD_CITY_VARIANTS)) {
    const city = buildHullCity(field, board, { variant: v });
    for (const b of city.bldgs) assert.ok(b.H <= HD_CITY_TUNE.lowCap + 1e-6 && !b.dom, `Colossus ${v}: bryła ${b.H} jd`);
  }
});
