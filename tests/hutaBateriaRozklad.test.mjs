// HUTA — BATERIA TRZECH PIECÓW, etap 8 „wydajność 240 Hz”: ROZKŁAD KROKU NA KLATKI. Testy w Node, bez czasu ściany
// (liczby kroków i klatek, zegar wstrzyknięty jako `simDt` klatki):
//   • komora: `stepBegin(dt, k)` + `stepRest()` = `step(dt)` (skrót stanu, także przez zbieranie i topienie);
//   • bateria: jednostki kroku (`stepUnit`) w kolejności rozkładu = `step()` (skrót), połowa „b” kotła przed „a” — wyjątek;
//   • strona (stanowiska rudy na wątku strony za interfejsem `ctl`): `stepBegin` + jednostki + `stepFinish` = `step`
//     (skrót baterii i liczniki stanowisk);
//   • harmonogram `createStepSpreader` dla 30 / 60 / 120 / 144 / 240 kl/s: jednostek na klatkę, linia tylko w klatce końca
//     kroku, zmiana pary stanów w klatce, w której `acc` przekracza DT, ułamek kroku 0…1, brak przyjść — bez zaczynania kroku.
//   • (K2-P) linia przed klatką końca kroku (`lineEarly`): kolejność jednostek bez zmian, klatka końca kroku bez jednostek,
//     model bit w bit z `step()`, księga po każdym kroku, obraz linii z kopii stanu z końca kroku (`zamrozenieLinii.js`) =
//     stan modelu referencyjnego w każdej klatce; moduły obrazu czytają tylko pola kopii (strażnik źródeł).
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { createBattery, createBatteryOreController } from '../dema/ring-dzielnice/huta/kompleks/bateria.js';
import { createOreStations, localOreTransport } from '../dema/ring-dzielnice/huta/kompleks/rudaBaterii.js';
import { JEDNOSTKA_LINII, JEDNOSTKI, KOLEJNOSC_JEDNOSTEK, createStepSpreader } from '../dema/ring-dzielnice/huta/kompleks/rozkladKroku.js';
import { STANOWISKA, stationInitB } from '../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js';
import { PHASE, STAN, createMeltChamber } from '../dema/ring-dzielnice/huta/wytop/komora.js';

const DT = 1 / 60;

test('komora — stepBegin + stepRest = step (skrót stanu przez zbieranie, topienie i zrzut)', DLUGI, () => {
  const a = createMeltChamber({ seed: 5, metal: 0, feeder: true });
  const b = createMeltChamber({ seed: 5, metal: 0, feeder: true });
  const seen = new Set();
  for (let k = 0; k < 60 * 70; k++) {
    a.step(DT);
    b.stepBegin(DT, 1);
    b.stepRest();
    seen.add(a.view.stan[STAN.phase]);
    if (k % 300 === 299) assert.equal(b.hash(), a.hash(), `krok ${k + 1}`);
  }
  assert.equal(b.hash(), a.hash());
  assert.ok(seen.has(PHASE.GATHER), 'przebieg obejmuje zbieranie');
});

test('bateria — jednostki w kolejności rozkładu = step() (skrót co 10 s, 170 s z rozbiegiem)', DLUGI, () => {
  assert.equal(JEDNOSTKI, 7);
  assert.deepEqual([...KOLEJNOSC_JEDNOSTEK].sort(), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(KOLEJNOSC_JEDNOSTEK[KOLEJNOSC_JEDNOSTEK.length - 1], JEDNOSTKA_LINII);
  const a = createBattery({ q: 1, ore: 'simple' });
  const b = createBattery({ q: 1, ore: 'simple' });
  a.begin(); b.begin();
  let checks = 0;
  while (a.time < 170) {
    a.step();
    for (const u of KOLEJNOSC_JEDNOSTEK) {
      b.stepUnit(u);
      if (u !== JEDNOSTKA_LINII) assert.ok(b.unitsDone !== 0, 'krok nie kończy się przed linią');
    }
    assert.equal(b.unitsDone, 0);
    if (a.steps % 600 === 0) { assert.equal(b.hash(), a.hash(), `krok ${a.steps}`); checks++; }
  }
  assert.equal(b.hash(), a.hash());
  assert.ok(checks >= 16);
  // połowa „b” przed „a” i ta sama jednostka dwa razy — wyjątek
  assert.throws(() => b.stepUnit(1), /przed pierwszą/);
  b.stepUnit(0);
  assert.throws(() => b.stepUnit(0), /już policzona/);
});

/** Strona za interfejsem stanowisk (`ctl`) na wątku strony: `full` — krok pełny, inaczej części. */
function pageRun(split, steps) {
  const bat = createBattery({ q: 1, ore: 'external', full: true });
  const controller = createBatteryOreController(bat);
  const B = createOreStations({ count: STANOWISKA.length, initOf: (i) => stationInitB(i, { fast: true }), transport: localOreTransport(), controller });
  B.init();
  B.begin();
  for (let k = 0; k < steps; k++) {
    assert.ok(B.canStep(), 'przyjścia z wątku strony są od razu');
    if (!split) { B.step(0); continue; }
    B.stepBegin();
    for (const u of KOLEJNOSC_JEDNOSTEK) controller.unit(u);
    // przed końcem kroku obraz rudy nie dostaje nowego kroku
    assert.equal(B.steps, k);
    B.stepFinish(0);
  }
  return { bat, B };
}
test('strona — stepBegin + jednostki + stepFinish = step (bateria i stanowiska rudy, 40 s)', DLUGI, () => {
  const n = 60 * 40;
  const A = pageRun(false, n);
  const S = pageRun(true, n);
  assert.equal(S.bat.hash(), A.bat.hash());
  const st = (R) => R.B.stations().map((s) => [s.krok, s.kopiecT, s.tasmaT, s.statek, s.etap, s.przyjscia]);
  assert.deepEqual(st(S), st(A));
  A.B.dispose(); S.B.dispose();
});

/** Harmonogram na atrapie: klatki `fps` przez `seconds`; zapis jednostek i końców kroku na klatkę. */
function spreadRun(fps, seconds, { spread = 8, canStep = () => true } = {}) {
  const sp = createStepSpreader({ dt: DT, spread });
  const frames = [];
  let cur = null;
  let begun = 0; let finished = 0;
  const api = {
    canStep,
    begin() { begun++; cur.begins++; },
    unit(u) { cur.units.push(u); },
    finish() { finished++; cur.finish++; }
  };
  const n = Math.round(fps * seconds);
  for (let f = 0; f < n; f++) {
    const acc0 = sp.acc;
    cur = { units: [], finish: 0, begins: 0, acc0 };
    sp.frame(1 / fps, api);
    cur.alpha = sp.alpha;
    cur.acc1 = sp.acc;
    frames.push(cur);
  }
  return { sp, frames, begun, finished };
}

test('harmonogram — 240 kl/s: dwie połowy komór na klatkę, linia w czwartej, para stanów zmienia się raz na krok', () => {
  const { frames, finished } = spreadRun(240, 10);
  assert.ok(Math.abs(finished - 600) <= 1, `kroków ${finished}`);
  let maxUnits = 0;
  for (const f of frames) {
    maxUnits = Math.max(maxUnits, f.units.length);
    if (f.units.includes(JEDNOSTKA_LINII)) assert.equal(f.finish, 1, 'linia tylko w klatce końca kroku');
    if (f.finish) assert.equal(f.units[f.units.length - 1], JEDNOSTKA_LINII, 'linia ostatnia w kroku');
    assert.ok(f.alpha >= 0 && f.alpha <= 1);
  }
  assert.ok(maxUnits <= 3, `jednostek na klatkę ${maxUnits}`);
  // w ustalonym rytmie: klatki 2, 2, 2, 1 (+ koniec kroku) — każda komora po połowie w różnych klatkach
  const tail = frames.slice(40, 80);
  const counts = tail.map((f) => f.units.length);
  assert.ok(counts.every((c) => c <= 2), JSON.stringify(counts));
  assert.ok(tail.filter((f) => f.finish).length >= 9 && tail.filter((f) => f.finish).length <= 11);
});

test('harmonogram — 120 / 144 kl/s: komory przed końcem kroku, linia w klatce końca', () => {
  for (const fps of [120, 144]) {
    const { frames, finished } = spreadRun(fps, 10);
    assert.ok(Math.abs(finished - 600) <= 1, `${fps}: kroków ${finished}`);
    for (const f of frames) if (f.units.includes(JEDNOSTKA_LINII)) assert.ok(f.finish >= 1);
    const spreadFrames = frames.filter((f) => !f.finish && f.units.length > 0).length;
    assert.ok(spreadFrames > frames.length * 0.3, `${fps}: klatek z jednostkami przed końcem ${spreadFrames}`);
  }
});

test('harmonogram — 60 i 30 kl/s: pełne kroki w klatce, zmiana pary stanów w klatce, w której acc przekracza DT', () => {
  for (const fps of [60, 30]) {
    const { frames, finished } = spreadRun(fps, 10);
    assert.ok(Math.abs(finished - 600) <= 2, `${fps}: kroków ${finished}`);
    let full = 0;
    for (const f of frames) {
      // krok kończy się dokładnie w klatce, w której acc przekroczył DT (ta sama arytmetyka co pętla kroków)
      let a = f.acc0 + 1 / fps; let crossed = 0;
      while (a >= DT && crossed < 8) { a -= DT; crossed++; }
      assert.equal(f.finish, crossed, `${fps}`);
      if (f.units.includes(JEDNOSTKA_LINII)) assert.ok(f.finish >= 1);
      if (f.finish && f.units.length === f.finish * JEDNOSTKI) full++;
    }
    // przy 30 kl/s zawsze dwa pełne kroki w klatce; przy 60 — niemal zawsze jeden pełny (acc dryfuje o ułamek ulp)
    assert.ok(full >= frames.filter((f) => f.finish).length * 0.9, `${fps}: pełnych kroków w klatce ${full}`);
    if (fps === 30) assert.ok(frames.every((f) => f.units.length % JEDNOSTKI === 0 || !f.finish));
  }
});

test('harmonogram — bez rozkładu (spread 0) i bez przyjść stanowisk', () => {
  const { frames } = spreadRun(240, 5, { spread: 0 });
  for (const f of frames) assert.equal(f.units.length, f.finish * JEDNOSTKI);
  // brak przyjść: krok się nie zaczyna, zaległość rośnie do 8 kroków, potem nadrabia
  let ok = false;
  const R = spreadRun(240, 2, { canStep: () => ok });
  assert.equal(R.begun, 0);
  assert.ok(R.sp.stalls > 0);
  ok = true;
  const api = { canStep: () => true, begin() {}, unit() {}, finish() {} };
  const n = R.sp.frame(1 / 240, api);
  assert.equal(n, 8, 'nadrabia najwyżej 8 kroków w klatce');
  // dokończenie zaczętego kroku poza klatką
  const sp = createStepSpreader({ dt: DT });
  let units = 0; let fin = 0;
  const api2 = { canStep: () => true, begin() {}, unit() { units++; }, finish() { fin++; } };
  sp.frame(0.5 * DT, api2);
  assert.equal(units, 4);
  assert.equal(sp.flush(api2), 1);
  assert.equal(units, JEDNOSTKI);
  assert.equal(fin, 1);
  assert.equal(sp.done, 0);
});

test('odkurzacze trzech stanowisk scalone — te same instancje (przesunięte o stanowisko), 3 rysunki zamiast 9, bez lamp', async () => {
  const { resolvePortBuildingStyle } = await import('../src/3d/portBuildings/portBuildingStyle.js');
  const { buildOrePierScene, buildOreVacScene, buildOreYardScene } = await import('../dema/ring-dzielnice/huta/ruda/scena.js');
  const { VAC_GROUPS, drawCallsOf, maxGroupOf, mergeBuildingScenes, mergedVacScenes } = await import('../dema/ring-dzielnice/huta/kompleks/scalBudowli.js');
  const style = resolvePortBuildingStyle('earth');
  const vacs = STANOWISKA.map((st) => buildOreVacScene(st.geo));
  const dxs = STANOWISKA.map((st) => st.dx);
  const M = mergedVacScenes(vacs, dxs);
  assert.equal(vacs.reduce((s, v) => s + drawCallsOf(v), 0), 9);
  assert.equal(drawCallsOf(M.scene), 3);
  assert.equal(M.scene.lamps.length, 0, 'bez lamp — oświetlenie budowli bez zmian');
  assert.equal(M.scene.labels.length, 0);
  let off = 0;
  for (let i = 0; i < vacs.length; i++) {
    for (const k of VAC_GROUPS) assert.equal(M.rigs[i][k], vacs[i].rig[k] + off);
    assert.deepEqual(M.rigs[i].ref, vacs[i].rig.ref);
    off += maxGroupOf(vacs[i]);
  }
  for (const set of ['bg', 'fg', 'roof']) {
    for (const kind of ['box', 'cyl', 'torus', 'cone']) {
      let o = 0;
      const src = vacs.flatMap((v, s) => { const r = Array.from(v.sets[set][kind], (x, i) => (i % 20 === 0 ? Math.fround(x + dxs[s]) : i % 20 === 12 && x > 0 ? x + o : x)); o += maxGroupOf(v); return r; });
      assert.deepEqual(Array.from(M.scene.sets[set][kind], (x, i) => (i % 20 === 0 ? Math.fround(x) : x)), src, `${set}/${kind}`);
    }
  }
  // zasieku i pirsu (z lampami) nie scalamy: lampa świeci na całą budowlę (okno do 2 450 j.)
  const y = buildOreYardScene(STANOWISKA[0].geo, style, { galeria: false, nearZ: STANOWISKA[0].platform[1] });
  const p = buildOrePierScene(STANOWISKA[0].geo);
  assert.ok(y.lamps.length > 0 && p.lamps.length > 0);
  assert.throws(() => mergeBuildingScenes([y, y, y]), /lamp/);
});

test('bryła ruchoma komory — zależy tylko od headX, mouthX, mouthY, trayDump i hood (klucz pamięci obrazu)', DLUGI, async () => {
  const { Budowniczy, buildChamberDynamic } = await import('../dema/ring-dzielnice/huta/wytop/wyposazenie.js');
  const { STAN_N } = await import('../dema/ring-dzielnice/huta/wytop/komora.js');
  const ch = createMeltChamber({ seed: 3, metal: 1, feeder: true });
  const KEY = [STAN.headX, STAN.mouthX, STAN.mouthY, STAN.trayDump, STAN.hood];
  const build = (S) => { const B = new Budowniczy(24000); buildChamberDynamic(B, S); return [B.n, B.pos.slice(0, B.n * 3), B.nor.slice(0, B.n * 3), B.col.slice(0, B.n * 3), B.aux.slice(0, B.n * 2), B.mov.slice(0, B.n * 3)]; };
  let checked = 0;
  for (let k = 0; k < 60 * 60; k++) {
    ch.step(DT);
    if (k % 97 !== 0) continue;
    const S = ch.view.stan;
    const ref = build(S);
    // pozostałe pola stanu zaburzone — geometria ta sama
    const R = new Float64Array(STAN_N || S.length);
    for (let i = 0; i < R.length; i++) R[i] = S[i] + 0.37 * ((i * 7919) % 13 - 6);
    for (const i of KEY) R[i] = S[i];
    assert.deepEqual(build(R), ref, `krok ${k}`);
    checked++;
  }
  assert.ok(checked > 30);
});

test('bryła ruchoma komory — żaluzje okapów na końcu: przebudowa samego końca = pełna przebudowa', DLUGI, async () => {
  const { Budowniczy, buildChamberDynamic, buildChamberDynamicBase, buildHoodLouvers } = await import('../dema/ring-dzielnice/huta/wytop/wyposazenie.js');
  const ch = createMeltChamber({ seed: 4, metal: 0, feeder: true });
  const snap = (B) => [B.n, B.pos.slice(0, B.n * 3), B.nor.slice(0, B.n * 3), B.col.slice(0, B.n * 3), B.aux.slice(0, B.n * 2)];
  const part = new Budowniczy(24000);
  let baseN = -1; let checked = 0;
  for (let k = 0; k < 60 * 80; k++) {
    ch.step(DT);
    if (k % 41 !== 0) continue;
    const S = Float64Array.from(ch.view.stan);
    if (baseN < 0 || k % 410 === 0) { buildChamberDynamicBase(part, S); baseN = part.n; buildHoodLouvers(part, S); }
    // ta sama część stała (klucz bez `hood`), inne otwarcie żaluzji: koniec przebudowany na starej części
    const S2 = Float64Array.from(S);
    S2[STAN.hood] = (k % 7) / 6;
    const full = new Budowniczy(24000);
    buildChamberDynamicBase(full, S2); const n0 = full.n; buildHoodLouvers(full, S2);
    assert.equal(full.n, buildChamberDynamic(new Budowniczy(24000), S2));
    // część na tej samej podstawie (S2 ma ten sam klucz części stałej co ostatnia pełna przebudowa `part`, gdy k % 410 === 0)
    if (k % 410 === 0) {
      part.n = baseN;
      buildHoodLouvers(part, S2);
      assert.equal(baseN, n0);
      assert.deepEqual(snap(part), snap(full), `krok ${k}`);
      checked++;
    }
  }
  assert.ok(checked >= 10);
});

// ---------------------------------------------------------------------------------------------------------------------
// (K2-P) LINIA PRZED KLATKĄ KOŃCA KROKU: harmonogram `lineEarly`, model bit w bit, obraz z kopii stanu z końca kroku.

test('harmonogram K2-P — linia przed klatką końca kroku: 240 kl/s — trzy połowy „a”, trzy „b”, linia, w klatce końca tylko koniec kroku; ta sama kolejność jednostek; ≤ 60 kl/s jak dawniej', () => {
  for (const fps of [240, 144, 120, 60, 30]) {
    const sp = createStepSpreader({ dt: DT, lineEarly: true });
    const frames = [];
    let cur = null; let units = [];
    const api = { canStep: () => true, begin() { units = []; }, unit(u) { cur.units.push(u); units.push(u); }, finish() { cur.finish++; assert.deepEqual(units, KOLEJNOSC_JEDNOSTEK, `${fps}: kolejność jednostek kroku`); } };
    for (let f = 0; f < fps * 10; f++) { cur = { units: [], finish: 0 }; sp.frame(1 / fps, api); frames.push(cur); }
    const fin = frames.reduce((s, f) => s + f.finish, 0);
    assert.ok(Math.abs(fin - 600) <= 2, `${fps}: kroków ${fin}`);
    const ends = frames.filter((f) => f.finish);
    if (fps >= 144) {
      // klatka końca kroku bez jednostek (wszystko policzone w klatkach przed nią), poza pierwszymi klatkami
      const busyEnds = ends.slice(2).filter((f) => f.units.length > 0).length;
      assert.equal(busyEnds, 0, `${fps}: klatek końca kroku z jednostkami ${busyEnds}`);
    } else if (fps === 120) {
      // jedna klatka przed końcem kroku (ułamek 0,5): sześć połów komór w niej, linia w klatce końca — jak bez opcji
      for (const f of ends.slice(2)) assert.deepEqual(f.units, [JEDNOSTKA_LINII], '120: w klatce końca tylko linia');
    }
    if (fps === 240) {
      const tail = frames.slice(40, 80);
      for (const f of tail) {
        if (f.finish) continue;
        assert.ok([0, 1, 3].includes(f.units.length), `240: jednostek w klatce ${f.units.length}`);
        if (f.units.includes(JEDNOSTKA_LINII)) assert.equal(f.units.length, 1, '240: linia w osobnej klatce');
      }
    }
    if (fps <= 60) for (const f of ends) assert.equal(f.units.length, f.finish * JEDNOSTKI, `${fps}: pełne kroki w klatce`);
    // przełączenie w biegu (pole `lineEarly`) — następna klatka bez linii przed końcem kroku
    sp.lineEarly = false;
    for (let f = 0; f < fps; f++) { cur = { units: [], finish: 0 }; sp.frame(1 / fps, api); if (cur.units.includes(JEDNOSTKA_LINII) && f > 1) assert.ok(cur.finish >= 1); }
  }
});

/**
 * Źródło obrazu linii (to, co czytają moduły obrazu linii, dzielenia, zwijania, magazynu i gałęzi): tablice widoków,
 * metody linii z indeksami z pierścieni, skalary. Zwraca opis pierwszej różnicy albo null.
 */
function lineSourceDiff(a, b) {
  const same = (x, y) => x.length === y.length && Buffer.compare(Buffer.from(x.buffer, x.byteOffset, x.byteLength), Buffer.from(y.buffer, y.byteOffset, y.byteLength)) === 0;
  const views = (pa, pb, tag) => {
    for (const k of Object.keys(pa)) {
      const x = pa[k]; const y = pb[k];
      if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) if (!same(x[i], y[i])) return `${tag}.${k}[${i}]`; } else if (!same(x, y)) return `${tag}.${k}`;
    }
    return null;
  };
  let d = views(a.line.view, b.line.view, 'linia') || views(a.mill.view, b.mill.view, 'walcownia') || views(a.divider.view, b.divider.view, 'dzielenie')
    || views(a.divider.coiler.view, b.divider.coiler.view, 'zwijarki') || views(a.yard.view, b.yard.view, 'magazyn');
  if (d) return d;
  for (const k of ['factor', 'stretch', 'lift']) if (!same(a.mill[k], b.mill[k])) return `walcownia.${k}`;
  if (a.mill.id !== b.mill.id) return 'walcownia.id';
  if (!same(a.sep, b.sep)) return 'separator';
  if (!Object.is(a.divider.time, b.divider.time)) return 'dzielenie.time';
  if (!Object.is(a.yard.time, b.yard.time)) return 'magazyn.time';
  if (a.pouring !== b.pouring) return 'pouring';
  if (!same(a.line.stan, b.line.stan) || !same(a.line.counters, b.line.counters)) return 'linia.stan / counters';
  const ring = a.line.view.ring;
  for (let i = 0; i <= ring[1]; i++) if (a.line.sliceOffset(i) !== b.line.sliceOffset(i)) return `sliceOffset(${i})`;
  for (let i = 0; i < ring[1]; i++) if (!Object.is(a.line.sliceTop(i), b.line.sliceTop(i)) || !Object.is(a.line.sliceTopU(i), b.line.sliceTopU(i))) return `sliceTop(${i})`;
  for (let k = 0; k <= ring[3]; k++) if (a.line.jetOffset(k) !== b.line.jetOffset(k)) return `jetOffset(${k})`;
  for (let k = 0; k <= ring[5]; k++) if (a.line.pipeOffset(k) !== b.line.pipeOffset(k)) return `pipeOffset(${k})`;
  const fa = new Float64Array(256); const fb = new Float64Array(256);
  for (let g = 0; g < 3; g++) {
    if (!same(a.line.branchFill(g, fa), b.line.branchFill(g, fb))) return `branchFill(${g})`;
    for (let k = 0; k <= a.line.view.branchRing[g * 2 + 1]; k++) if (a.line.branchOffset(g, k) !== b.line.branchOffset(g, k)) return `branchOffset(${g}, ${k})`;
  }
  return null;
}
const liveSource = (bat) => ({ line: bat.line, mill: bat.mill, divider: bat.divider, yard: bat.yard, sep: bat.sepTanks.view.st, pouring: bat.pouring });

test('K2-P — linia przed klatką końca kroku: model bit w bit z `step()`, księga 0 po każdym kroku; obraz linii, dzielenia, zwijarek, magazynu i separatora w każdej klatce = stan z końca kroku (240 / 144 / 120 / 60 / 30 kl/s, przez zrzut)', DLUGI, async () => {
  const { createLineFreeze } = await import('../dema/ring-dzielnice/huta/kompleks/zamrozenieLinii.js');
  const A = createBattery({ q: 1, ore: 'simple' });
  const B = createBattery({ q: 1, ore: 'simple' });
  A.begin(); B.begin();
  // do chwili ok. 15 s przed pierwszym zrzutem (rozbieg baterii: linia od ok. 52 s, zgoda na zrzut stali ok. 108 s)
  while (A.time < 92) { A.step(); B.step(); }
  const s0 = A.steps;
  assert.equal(B.hash(), A.hash());
  const F = createLineFreeze();
  assert.equal(F.freeze(B), true, 'linia jest');
  const sp = createStepSpreader({ dt: DT, lineEarly: true });
  let finishes = 0; let badAudit = 0; let lineInEnd = 0; let lineEarlyFrames = 0;
  const api = {
    canStep: () => true, begin() {}, unit(u) { B.stepUnit(u); },
    finish() {
      finishes++;
      if (B.auditCheck().r[B.AUD_R.ok] !== 1) badAudit++;
      F.freeze(B);
      // model referencyjny: pełny krok
      A.step();
      if (A.steps % 120 === 0) assert.equal(B.hash(), A.hash(), `krok ${A.steps}`);
    }
  };
  const pours0 = A.stats.pours.length;
  const pouring = new Set();
  for (const [fps, seconds] of [[240, 10], [144, 8], [120, 6], [60, 5], [30, 6]]) {
    for (let f = 0; f < fps * seconds; f++) {
      const before = B.unitsDone;
      const stepsBefore = B.steps;
      const n = sp.frame(1 / fps, api);
      if (n > 0 && sp.unitsFrame > 0 && fps >= 144 && f > 2) lineInEnd++;
      // jednostka linii poszła w klatce bez końca kroku: krok baterii skończony przed klatką końca kroku
      if (n === 0 && B.steps > stepsBefore) lineEarlyFrames++;
      void before;
      // obraz tej klatki: kopia z końca ostatniego kroku = stan modelu referencyjnego (A po tylu samych krokach)
      assert.equal(A.steps, finishes + s0);
      const d = lineSourceDiff(liveSource(A), F);
      assert.equal(d, null, `${fps} kl/s, klatka ${f}: obraz z kopii różny od stanu końca kroku: ${d}`);
      pouring.add(F.pouring);
    }
  }
  assert.equal(B.hash(), A.hash(), 'skrót po przebiegu');
  assert.equal(badAudit, 0, 'księga po każdym kroku');
  assert.ok(A.stats.pours.length > pours0, 'przebieg obejmuje zgodę na zrzut');
  assert.ok(pouring.has(-1) && [...pouring].some((p) => p >= 0), 'kocioł linii zmienia się w przebiegu');
  assert.equal(lineInEnd, 0, 'przy ≥ 144 kl/s linia nie liczy się w klatce końca kroku');
  assert.ok(lineEarlyFrames > 1000, `linia przed końcem kroku w ${lineEarlyFrames} klatkach`);
  // kopia bez alokacji po pierwszym wywołaniu — poza dwiema liczbami z getterów modelu (`divider.time`, `yard.time`: wynik
  // gettera spoza wstawienia V8 pakuje na stercie, 16 B; te same gettery czyta obraz w każdej klatce)
  const { allocatedBytes, untilSteady } = await import('./helpers/alokacje.mjs');
  const overhead = allocatedBytes(() => {}, 300);
  const bytes = await untilSteady(() => allocatedBytes(() => F.freeze(B), 300) - overhead, (b) => b <= 300 * 40);
  assert.ok(bytes <= 300 * 40, `kopia stanu linii: ${bytes} B na 300 kopii (najwyżej 40 B na kopię)`);
});

test('K2-P — moduły obrazu linii, dzielenia, zwijania i magazynu czytają z modelu tylko pola zamrażane (`zamrozenieLinii.js`)', async () => {
  const { readFileSync } = await import('node:fs');
  const base = new URL('../dema/ring-dzielnice/huta/', import.meta.url);
  // nazwy zmiennych modelu w funkcjach klatki modułów obrazu → dozwolone pola (kopia: widoki, metody lustra linii, skalary)
  const LINE = ['view', 'stan', 'counters', 'sliceOffset', 'sliceTop', 'sliceTopU', 'jetOffset', 'pipeOffset', 'branchOffset', 'branchFill'];
  const files = {
    'formowanie/stacje.js': { line: LINE, mill: ['view', 'id', 'factor', 'stretch', 'lift'] },
    'formowanie/obrazLinii.js': { line: LINE, mill: ['view'] },
    'dzielenie/obraz.js': { line: LINE, model: ['view', 'time', 'coiler'] },
    'dzielenie/zwijanieObraz.js': { line: LINE, model: ['view', 'time', 'coiler'] },
    'kompleks/magazynObraz.js': { mag: ['view'], divider: ['view', 'time'] }
  };
  for (const [f, vars] of Object.entries(files)) {
    const src = readFileSync(new URL(f, base), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [v, allowed] of Object.entries(vars)) {
      const used = new Set([...src.matchAll(new RegExp(`(?<![\\w.])${v}\\.([A-Za-z_$][\\w$]*)`, 'g'))].map((m) => m[1]));
      const extra = [...used].filter((k) => !allowed.includes(k) && !(v === 'model' && k === 'js'));
      assert.deepEqual(extra, [], `${f}: ${v}.${extra.join(', ')} — pole spoza kopii obrazu (dopisać do zamrozenieLinii.js i do tej listy)`);
    }
  }
  // zwijarki i walcownia w kopii: tylko widok (moduły obrazu nie wołają metod zwijarki ani walcowni)
  const zw = readFileSync(new URL('dzielenie/zwijanieObraz.js', base), 'utf8');
  assert.deepEqual([...new Set([...zw.matchAll(/model\.coiler\.([A-Za-z_$]+)/g)].map((m) => m[1]))], ['view']);
});
