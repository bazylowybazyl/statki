// KOMPLEKS HUTY, ETAP 5 — KOMINY Z DYMEM (dema/ring-dzielnice/huta/kompleks: komin.js, kominBryly.js, smuga.js,
// smugaTSL.js). Testy w Node, bez GPU i bez czasu ściany:
//   • MODEL: kanał (przepływ tłokowy), skrzynia wentylatora (wypływ pierwszego rzędu), trzon — emisja idzie za gazem
//     z opóźnieniem, całka emisji = gaz, który wszedł, bilans 0 po każdym kroku, przy postoju 0; bez alokacji;
//   • W KOMPLEKSIE: emisja idzie za gazem zebranym przez odciąg (opóźnienie z korelacji), konto emisji w księdze;
//   • SMUGA: bez gazu nic, kłąb unosi się, rośnie, rzednie i stygnie, znosi go ciąg; przy stałym ciągu nie wchodzi nad
//     piec, linię ani kopiec (w rzucie); powtarzalna z ziarna; bez Math.random; bez alokacji;
//   • BRYŁY: komin i skrzynia na płycie stacji, kanał pod pokładem hali, nic nad piecem, linią ani kopcem;
//   • WGSL partii smugi buduje się w Node.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAZ_SLOTS, GAZ_STRIDE } from '../dema/ring-dzielnice/huta/wytop/gaz.js';
import { LICZNIK, LICZNIK_N, UNITS_PER_TON } from '../dema/ring-dzielnice/huta/wytop/komora.js';
import { KOMORA } from '../dema/ring-dzielnice/huta/wytop/geometria.js';
import { NACZYNIE } from '../dema/ring-dzielnice/huta/formowanie/geometria.js';
import { createStationGeometry } from '../dema/ring-dzielnice/huta/ruda/geometria.js';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';
import { FxRandom } from '../src/render/fxRandomCore.js';
import { HALA_K, KOMIN_PLYTA, KOMPLEKS, POKLAD } from '../dema/ring-dzielnice/huta/kompleks/uklad.js';
import { KOM, KOMIN, KOMIN_FIZ, KOMIN_WYLOT, WIATR, createStack } from '../dema/ring-dzielnice/huta/kompleks/komin.js';
import { buildChimneyScene } from '../dema/ring-dzielnice/huta/kompleks/kominBryly.js';
import { PUFF, PUFF_N, SMUGA, createPlume } from '../dema/ring-dzielnice/huta/kompleks/smuga.js';
import { createComplex, stationInitOptions } from '../dema/ring-dzielnice/huta/kompleks/kompleks.js';
import { createRudaHost } from '../dema/ring-dzielnice/huta/ruda/ruda.worker.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const DT = KOMPLEKS.DT;
const geo = createStationGeometry({ tail: KOMPLEKS.tail });
/** Obszary, nad którymi smugi ani bryły komina w rzucie z góry być nie może: piec (kołnierz), pas linii, zasiek z kopcem. */
const PIEC = [KOMPLEKS.XC, KOMPLEKS.ZC, NACZYNIE.flange.rOut + 20];
const LINIA = [KOMPLEKS.XC + NACZYNIE.flange.rOut, HALA_K.z0, HALA_K.x1, HALA_K.z1];
const KOPIEC = [geo.bunker.x0 - geo.bunker.wallT, geo.bunker.z0 - geo.bunker.wallT, geo.bunker.x1 + geo.bunker.wallT, geo.bunker.z1 + geo.bunker.wallT];
const discHitsRect = (cx, cz, r, b) => {
  const dx = Math.max(b[0] - cx, 0, cx - b[2]);
  const dz = Math.max(b[1] - cz, 0, cz - b[3]);
  return dx * dx + dz * dz < r * r;
};
const discHitsDisc = (x, z, r, c) => Math.hypot(x - c[0], z - c[1]) < r + c[2];
/** Wejście wylotu smugi przez tablicę `inp`. */
const fd = (p, e, m, v, T, d) => { p.inp[0] = m; p.inp[1] = v; p.inp[2] = T; p.inp[3] = d; p.feed(e); };

/** Komora-atrapa: liczniki i bufor rekordów; `arrive(n)` — n jednostek oddanych separatorowi w kroku. */
function fakeChamber() {
  const counters = new Float64Array(LICZNIK_N);
  const gasBuf = new Float32Array(GAZ_SLOTS * GAZ_STRIDE);
  return {
    chamber: { counters }, gasBuf,
    arrive(n) { counters[LICZNIK.gasTank] += n; },
    source(units, temp, dym) { gasBuf.fill(0); gasBuf[3] = units; gasBuf[9] = temp; gasBuf[11] = dym; counters[LICZNIK.gasAir] += units; }
  };
}

test('kompleks/komin — model: emisja za gazem z opóźnieniem kanału i trzonu, wygładzona wentylatorem; całka = gaz, bilans 0, postój 0, bez alokacji', async () => {
  const F = fakeChamber();
  const S = createStack({ chamber: F.chamber, gasBuf: F.gasBuf });
  const st = S.view.st;
  const D = S.delays;
  assert.ok(D.duct > 1.5 && D.duct < 3, `kanał ${D.duct.toFixed(2)} s`);
  assert.equal(D.stack, KOMIN_FIZ.stackTime);
  const em = [];
  const inn = [];
  let bad = 0;
  // 2 s postoju, 1 s dopływu 1 t/s, 20 s postoju
  for (let k = 0; k < 60 * 23; k++) {
    const a = k >= 120 && k < 180 ? 26 : 0;
    F.source(0, 0, 0);
    F.arrive(a);
    S.step();
    inn.push(a);
    em.push(st[KOM.emitStep]);
    if (S.balance() !== 0 || st[KOM.duct] < 0 || st[KOM.fan] < 0 || st[KOM.stack] < 0) bad++;
  }
  assert.equal(bad, 0, 'bilans modelu ≠ 0 albo konto ujemne');
  // postój przed: nic; emisja nie zaczyna się przed przejściem kanałem i trzonem
  assert.equal(em.slice(0, 120).reduce((s, v) => s + v, 0), 0, 'emisja przy postoju');
  const first = em.findIndex((v) => v > 0);
  assert.ok((first - 120) * DT >= D.duct + D.stack - 2 * DT, `emisja ${((first - 120) * DT).toFixed(2)} s po dopływie`);
  // całka emisji = gaz, który wszedł; na końcu nic w drodze, emisja 0
  assert.equal(st[KOM.emitted], st[KOM.inflow]);
  assert.equal(st[KOM.inflow], 26 * 60);
  assert.equal(S.flue, 0);
  assert.equal(em[em.length - 1], 0);
  // opóźnienie środka masy = kanał + stała wentylatora + trzon (± 2 kroki); szczyt niższy niż dopływ (wygładzenie)
  const cm = (a) => a.reduce((s, v, i) => s + v * i, 0) / a.reduce((s, v) => s + v, 0);
  const lag = (cm(em) - cm(inn)) * DT;
  assert.ok(Math.abs(lag - (D.duct + D.fanTau + D.stack)) < 0.05, `opóźnienie ${lag.toFixed(2)} s`);
  assert.ok(Math.max(...em) < 0.6 * 26, 'wentylator wygładza szczyt');
  // wylot: prędkość z przepływu (przy postoju — sam ciąg powietrza), gęstość względna ≤ 1
  assert.ok(Math.abs(st[KOM.vExit] - KOMIN_FIZ.vAir) < 1 && st[KOM.rho] > 0.99);
  // bez alokacji
  let i = 0;
  const step = () => { F.source(i % 7 === 0 ? 40 : 0, 0.6, 0.5); F.arrive(i % 5 === 0 ? 30 : 0); S.step(); i++; };
  const b = await untilSteady(() => allocatedBytes(step, 600), (v) => v < 4096, { warm: () => { for (let k = 0; k < 600; k++) step(); }, rounds: 40, pauseMs: 30 });
  assert.ok(b < 4096, `krok komina alokuje ${b} B na 600 kroków`);
});

test('kompleks/komin — w kompleksie: emisja idzie za gazem zebranym przez odciąg (opóźnienie), konto emisji w księdze, bilans 0', DLUGI, () => {
  // (runda 2, etap 4) bez separatora — cały gaz do komina (etap 5): opóźnienie emisji wobec zebranego mierzy się na tym
  // samym gazie (z separatorem udział dymu zmienia się w obiegu)
  const K = createComplex({ metal: 0, fullAfterRunUp: false, separator: false });
  const host = createRudaHost((m) => { if (m.type === 'arrived') K.arrived(m); else if (m.type === 'snap') host.handle({ type: 'recycle', buf: m.buf }); });
  host.handle({ type: 'init', gen: 1, ore: K.metal.ore, seed: 7, sun: [0.3, 0.7, 0.2], run: true, station: stationInitOptions() });
  const n0 = K.begin();
  host.handle({ type: 'run', gen: 1, to: K.L + 1, cmds: K.cmds.slice(0, n0 * 3), snap: 0 });
  const st = K.stack.view.st;
  const coll = [];
  const em = [];
  let bad = 0;
  let prevColl = 0;
  for (let k = 0; k < 60 * 260; k++) {
    const n = K.step();
    host.handle({ type: 'run', gen: 1, to: K.steps + K.L + 1, cmds: n ? K.cmds.slice(0, n * 3) : null, snap: 0 });
    const a = K.audit();
    if (!a.ok) bad++;
    coll.push(st[KOM.collected] - prevColl);
    prevColl = st[KOM.collected];
    em.push(st[KOM.emitStep]);
  }
  assert.equal(bad, 0, 'księga całości ≠ 0');
  const a = K.audit();
  assert.equal(a.styk[3], 0, 'styk: gasTank + gasOut komory = weszło do kanału');
  assert.ok(a.tony.komin > 100 && a.tony.tlen === 0, `emisja ${a.tony.komin.toFixed(1)} t`);
  // gaz zebrany = w rurze komory + w drodze do wylotu + wypuszczony
  const C = K.chamber.counters;
  assert.equal(st[KOM.collected], C[LICZNIK.gasDuct] + K.stack.flue + K.stack.emitted);
  // opóźnienie emisji wobec zebranego (szczyt korelacji wzajemnej przepływów wygładzonych 0,5 s): rura komory 3 s +
  // kanał + wentylator + trzon ≈ 8,8 s
  const smooth = (x) => { const o = new Float64Array(x.length); let v = 0; for (let i = 0; i < x.length; i++) { v += (x[i] - v) * 0.033; o[i] = v; } return o; };
  const c = smooth(coll.slice(60 * 100));
  const e = smooth(em.slice(60 * 100));
  let best = -1;
  let bestLag = 0;
  const mc = c.reduce((s, v) => s + v, 0) / c.length;
  const me = e.reduce((s, v) => s + v, 0) / e.length;
  for (let L = 0; L <= 60 * 20; L += 6) {
    let s = 0;
    for (let i = 0; i + L < c.length; i++) s += (c[i] - mc) * (e[i + L] - me);
    if (s > best) { best = s; bestLag = L; }
  }
  const D = K.stack.delays;
  const want = D.chamberDuct + D.duct + D.fanTau + D.stack;
  assert.ok(Math.abs(bestLag * DT - want) < 1.5, `opóźnienie emisji ${(bestLag * DT).toFixed(1)} s (oczekiwane ok. ${want.toFixed(1)} s)`);
});

test('kompleks/separator — opar do zbiorników, dym do kanału (udział dymu przy separatorze); zbiorniki napełniają się po kolei, pełny oddaje do sieci; bilans 0; bez alokacji', async () => {
  const F = fakeChamber();
  const S = createStack({ chamber: F.chamber, gasBuf: F.gasBuf, separator: true });
  const st = S.view.st;
  const cap = 40 * UNITS_PER_TON;
  let bad = 0;
  // gaz o udziale dymu 0,3 (źródło w komorze, lustro rury) — 30 s po 1 t/s
  const fills = [];
  for (let k = 0; k < 60 * 120; k++) {
    F.source(k < 60 * 30 ? 26 : 0, 0.6, 0.3);
    F.arrive(k >= 60 * 3 && k < 60 * 33 ? 26 : 0);
    S.step();
    if (S.balance() !== 0 || st[KOM.tanks] < 0 || st[KOM.duct] < 0) bad++;
    if (k % 60 === 0) fills.push(st[KOM.tank0]);
  }
  assert.equal(bad, 0, 'bilans separatora ≠ 0 albo konto ujemne');
  const inflow = st[KOM.inflow];
  assert.equal(inflow, 26 * 60 * 30);
  assert.equal(st[KOM.toTanks] + st[KOM.toFlue], inflow, 'zbiorniki + kanał = gaz przy separatorze');
  // udział dymu przy separatorze = udział w gazie źródeł (lustro powietrza komory i rury)
  assert.ok(Math.abs(st[KOM.toFlue] / inflow - 0.3) < 0.003, `dym do kanału ${(st[KOM.toFlue] / inflow).toFixed(4)}`);
  assert.equal(st[KOM.emitted], st[KOM.toFlue], 'emisja = dym (po przejściu)');
  // opar 21 t w pierwszym zbiorniku (pojemność 40 t) — napełnianie rośnie monotonicznie, nic do sieci
  assert.ok(fills.every((v, i) => i === 0 || v >= fills[i - 1]), 'napełnienie maleje bez oddania');
  assert.equal(st[KOM.tanks], st[KOM.toTanks]);
  assert.equal(st[KOM.oxyOut], 0);
  // drugi przebieg: pełny zbiornik oddaje do sieci w ok. 4 s, napełnianie przechodzi na następny
  const F2 = fakeChamber();
  const S2 = createStack({ chamber: F2.chamber, gasBuf: F2.gasBuf, separator: true });
  const s2 = S2.view.st;
  let drained = -1;
  for (let k = 0; k < 60 * 200; k++) {
    F2.source(26, 0.6, 0);
    F2.arrive(26);
    S2.step();
    if (S2.balance() !== 0) bad++;
    if (drained < 0 && s2[KOM.oxyOut] >= cap) drained = k;
  }
  assert.equal(bad, 0);
  assert.ok(drained > 0 && s2[KOM.oxyOut] >= 3 * cap, `do sieci ${(s2[KOM.oxyOut] / UNITS_PER_TON).toFixed(0)} t`);
  assert.ok(s2[KOM.tankFill] >= 0 && s2[KOM.tankFill] < 3);
  // bez separatora: cały gaz do kanału, zbiorniki puste
  const F3 = fakeChamber();
  const S3 = createStack({ chamber: F3.chamber, gasBuf: F3.gasBuf });
  for (let k = 0; k < 600; k++) { F3.source(26, 0.6, 0.3); F3.arrive(26); S3.step(); }
  assert.equal(S3.view.st[KOM.toTanks], 0);
  assert.equal(S3.view.st[KOM.toFlue], S3.view.st[KOM.inflow]);
  // bez alokacji
  let i = 0;
  const step = () => { F2.source(i % 7 === 0 ? 40 : 0, 0.6, 0.5); F2.arrive(i % 5 === 0 ? 30 : 0); S2.step(); i++; };
  const b = await untilSteady(() => allocatedBytes(step, 600), (v) => v < 4096, { warm: () => { for (let k = 0; k < 600; k++) step(); }, rounds: 40, pauseMs: 30 });
  assert.ok(b < 4096, `krok separatora alokuje ${b} B na 600 kroków`);
});

test('kompleks/separator — w kompleksie: zbiorniki napełniają się w obiegu, księga = obraz (konta zbiorników, tlen do sieci, emisja), bilans 0', DLUGI, () => {
  const K = createComplex({ metal: 0, fullAfterRunUp: false });
  const host = createRudaHost((m) => { if (m.type === 'arrived') K.arrived(m); else if (m.type === 'snap') host.handle({ type: 'recycle', buf: m.buf }); });
  host.handle({ type: 'init', gen: 1, ore: K.metal.ore, seed: 7, sun: [0.3, 0.7, 0.2], run: true, station: stationInitOptions() });
  const n0 = K.begin();
  host.handle({ type: 'run', gen: 1, to: K.L + 1, cmds: K.cmds.slice(0, n0 * 3), snap: 0 });
  const st = K.stack.view.st;
  let bad = 0;
  let sumFill = 0;
  let rises = 0;
  let prevSum = -1;
  for (let k = 0; k < 60 * 300; k++) {
    const n = K.step();
    host.handle({ type: 'run', gen: 1, to: K.steps + K.L + 1, cmds: n ? K.cmds.slice(0, n * 3) : null, snap: 0 });
    if (!K.audit().ok) bad++;
    // co 8 s: suma napełnienia zbiorników (bez oddawania rośnie)
    if (k % 480 === 0) {
      sumFill = st[KOM.tank0] + st[KOM.tank1] + st[KOM.tank2];
      if (prevSum >= 0 && sumFill > prevSum + 0.01) rises++;
      prevSum = sumFill;
    }
  }
  assert.equal(bad, 0, 'księga całości ≠ 0');
  const a = K.audit();
  assert.equal(a.styk[3], 0, 'styk: gasTank + gasOut komory = weszło do separatora');
  const T = a.tony;
  // zebrane = w rurze komory + zbiorniki + tlen do sieci + kanał, skrzynia, trzon + emisja
  const C = K.chamber.counters;
  assert.equal(st[KOM.collected], C[LICZNIK.gasDuct] + K.stack.tanks + K.stack.oxygenOut + K.stack.flue + K.stack.emitted);
  assert.ok(Math.abs(T.zbiorniki - K.stack.tanks / 1536) < 1e-9 && Math.abs(T.tlen - K.stack.oxygenOut / 1536) < 1e-9);
  // obraz zbiorników = konta księgi (napełnienie × pojemność)
  const fillT = (st[KOM.tank0] + st[KOM.tank1] + st[KOM.tank2]) * 40;
  assert.ok(Math.abs(fillT - T.zbiorniki) < 1e-6, `listwy ${fillT.toFixed(2)} t, księga ${T.zbiorniki.toFixed(2)} t`);
  // opar to większość gazu (dym kupy 0,85 … bąble 0,15), tlen oddany do sieci, komin dymi
  const share = st[KOM.toTanks] / st[KOM.inflow];
  assert.ok(share > 0.45 && share < 0.8, `opar ${share.toFixed(3)}`);
  assert.ok(T.tlen >= 40 && T.komin > 30, `tlen ${T.tlen.toFixed(1)} t, komin ${T.komin.toFixed(1)} t`);
  assert.ok(rises >= 10, `zbiorniki rosły w ${rises} próbkach co 8 s`);
});

test('kompleks/smuga — kłęby: bez gazu nic; unoszenie, wzrost, stygnięcie, rzednięcie, znoszenie ciągiem; nie nad piecem, linią ani kopcem; powtarzalna; bez alokacji', async () => {
  const src = readFileSync(new URL('../dema/ring-dzielnice/huta/kompleks/smuga.js', import.meta.url), 'utf8') + readFileSync(new URL('../dema/ring-dzielnice/huta/kompleks/smugaTSL.js', import.meta.url), 'utf8');
  assert.ok(!/Math\.random\(/.test(src), 'smuga bez Math.random');
  const ORE = { x: geo.blower.x + 104, y: 418, z: geo.blower.z - 44, r: 13, kind: 1 };
  const mk = (seed) => createPlume({ rng: new FxRandom(seed), emitters: [{ x: KOMIN_WYLOT[0], y: KOMIN_WYLOT[1], z: KOMIN_WYLOT[2], r: KOMIN.stack.mouthR, kind: 0 }, ORE] });
  // bez gazu: nic
  const p0 = mk(3);
  for (let k = 0; k < 600; k++) { fd(p0, 0, 0, 60, 290, 0.5); p0.step(DT); }
  assert.equal(p0.st.spawned, 0, 'kłęby bez gazu');
  // kłąb z jednego wyrzutu: unosi się, rośnie, stygnie, rzednie, znosi go ciąg; żar tylko przy gorącym gazie
  const p1 = mk(5);
  for (let k = 0; k < 12; k++) { fd(p1, 0, 2 * DT, 300, 900, 0.6); p1.step(DT); }
  const P = p1.P;
  const q = 0;
  assert.equal(P[q + PUFF.alive], 1);
  assert.ok(P[q + PUFF.glow] > 0, 'gaz 900 K — żar u wylotu');
  const s0 = { y: P[q + PUFF.y], r: P[q + PUFF.r], th: P[q + PUFF.th], tau: P[q + PUFF.tau], x: P[q + PUFF.x], z: P[q + PUFF.z] };
  let mono = true;
  let prevR = s0.r;
  let prevTau = s0.tau;
  for (let k = 0; k < 60 * 15; k++) {
    p1.step(DT);
    if (P[q + PUFF.r] < prevR - 1e-9 || P[q + PUFF.tau] > prevTau + 1e-9) mono = false;
    prevR = P[q + PUFF.r]; prevTau = P[q + PUFF.tau];
  }
  assert.ok(mono, 'kłąb rośnie i rzednie monotonicznie');
  assert.ok(P[q + PUFF.y] > s0.y + 150, `unoszenie ${(P[q + PUFF.y] - s0.y).toFixed(0)} j.`);
  assert.ok(P[q + PUFF.th] < 0.2 * s0.th, 'kłąb stygnie');
  const along = (P[q + PUFF.x] - s0.x) * WIATR.dx + (P[q + PUFF.z] - s0.z) * WIATR.dz;
  assert.ok(along > 0.6 * WIATR.v * 15, `znoszenie ciągiem ${along.toFixed(0)} j. w 15 s`);
  // gaz chłodny: bez żaru
  const p2 = mk(6);
  for (let k = 0; k < 12; k++) { fd(p2, 0, DT, 120, 600, 0.5); p2.step(DT); }
  assert.equal(p2.P[PUFF.glow], 0, 'gaz 600 K nie świeci');
  // STAŁY CIĄG przez 60 s z przepływem nominalnym i pyłem stanowiska: żaden kłąb (z promieniem) nad piecem, linią, kopcem
  const run = (seed) => {
    const p = mk(seed);
    const hits = [];
    for (let k = 0; k < 60 * 60; k++) {
      fd(p, 0, 0.8 * DT, 260, 700, 0.5);
      fd(p, 1, 0.03 * DT, 60, 330, 1);
      p.step(DT);
      if (k % 30 === 0) {
        for (let i = 0; i < p.cap; i++) {
          const o = i * PUFF_N;
          if (p.P[o + PUFF.alive] === 0 || p.P[o + PUFF.tau] < 0.02) continue;
          const x = p.P[o + PUFF.x]; const z = p.P[o + PUFF.z]; const r = p.P[o + PUFF.r];
          if (discHitsDisc(x, z, r, PIEC) || discHitsRect(x, z, r, LINIA) || discHitsRect(x, z, r, KOPIEC)) hits.push([k, i, x | 0, z | 0, r | 0]);
        }
      }
    }
    return { p, hits };
  };
  const A = run(11);
  assert.deepEqual(A.hits.slice(0, 4), [], 'smuga nad piecem, linią albo kopcem');
  assert.ok(A.p.st.alive > 100 && A.p.st.alive < SMUGA.cap, `kłębów ${A.p.st.alive}`);
  // powtarzalność z ziarna
  const B = run(11);
  assert.deepEqual(Array.from(B.p.P.slice(0, PUFF_N * 50)), Array.from(A.p.P.slice(0, PUFF_N * 50)));
  // bez alokacji (krok kłębów i bufor obrazu)
  const pl = A.p;
  // (ruch kłębów: bez narodzin — narodziny idą 7 razy na sekundę i zostają w kodzie bazowym V8; tu krok ruchu ok. 220 kłębów)
  pl.inp[0] = 0;
  const step = () => { pl.feed(0); pl.step(DT); };
  const b = await untilSteady(() => allocatedBytes(step, 120), (v) => v < 4096, { warm: () => { for (let k = 0; k < 60; k++) step(); }, rounds: 30, pauseMs: 30 });
  assert.ok(pl.st.alive > 50, `kłębów w pomiarze ${pl.st.alive}`);
  assert.ok(b < 4096, `krok smugi alokuje ${b} B na 120 kroków`);
});

test('kompleks/komin — bryły: komin i skrzynia na płycie stacji, kanał od separatora pod pokładem hali, nic nad piecem, linią ani kopcem', () => {
  const sc = buildChimneyScene(resolvePortBuildingStyle('earth'));
  const R = sc.rig;
  const DECK = HALA_K.deckY;
  const DECK_BOT = DECK - HALA_K.thick;
  const inR = (r, x, z) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
  assert.ok(POKLAD.pieces.some((p) => p.id === 'komin' && p.r === KOMIN_PLYTA), 'płyta stacji w pokładzie zakładu');
  for (const set of Object.values(sc.sets)) for (const list of Object.values(set)) assert.ok(list.every((v) => Number.isFinite(v)), 'NaN w bryłach komina');
  // komin: stopa na pokładzie, cokół w płycie, (runda 4) wylot wyraźnie ponad kotłem — 184 j. (1:1) nad kołnierzem naczynia,
  // który stoi 760 j. nad płaszczyzną gry; bryły komina rysują się w konwencji gry (× 0,42 — jak kocioł pod hakiem): wylot
  // ≤ 400 j. sceny
  const S = R.stack;
  assert.equal(S.y0, DECK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) assert.ok(inR(KOMIN_PLYTA, S.x + sx * S.plinth / 2, S.z + sz * S.plinth / 2), 'cokół komina na płycie');
  const flangeK7 = KOMORA.deckY - KOMPLEKS.YK;
  assert.ok(S.y1 >= flangeK7 + 170 && S.y1 <= flangeK7 + 200, `wylot na K-7 ${S.y1} (kołnierz kotła ${flangeK7})`);
  {
    // trzon górny w scenie do wylotu w konwencji gry: najwyższa bryła komina ma wierzch na (wylot − 116) · 0,42, ≤ 400 j.
    let top = -Infinity;
    for (const set of Object.values(sc.sets)) for (const [kind, d] of Object.entries(set)) for (let o = 0; o < d.length; o += 20) if (kind === 'cyl' || kind === 'box') top = Math.max(top, d[o + 1] + d[o + 5] / 2);
    assert.ok(Math.abs(top - (S.y1 - 116) * 0.42) < 4 && top <= 400, `wierzch komina w scenie ${top.toFixed(0)}, wylot ${((S.y1 - 116) * 0.42).toFixed(0)}`);
  }
  assert.ok(Math.abs(KOMIN_WYLOT[0] - S.x) < 1e-9 && Math.abs(KOMIN_WYLOT[2] - S.z) < 1e-9);
  // skrzynia filtra i wentylator na płycie
  const Fi = R.filter;
  for (const [x, z] of [[Fi.x0, Fi.z0], [Fi.x1, Fi.z1]]) assert.ok(inR(KOMIN_PLYTA, x, z), 'skrzynia filtra na płycie');
  assert.ok(inR(KOMIN_PLYTA, R.fan.x + R.fan.r, R.fan.z) && R.fan.y - R.fan.r > DECK, 'wentylator nad płytą');
  // kanał: od dennicy rozdzielacza, w dół przez pokład, bieg pod spodem płyty (z obejmami), pion do dna skrzyni
  const [a, b, c, d] = R.duct;
  assert.ok(Math.abs(a.a[2] - (KOMIN.sep.z + KOMIN.sep.r * 0.55)) < 1e-9 && a.a[0] === KOMIN.sep.x, 'kanał zaczyna się przy separatorze');
  assert.ok(c.a[1] + c.r <= DECK_BOT - 10, 'bieg kanału pod spodem pokładu');
  assert.ok(c.b[2] > HALA_K.z1 && inR(Fi ? [Fi.x0, Fi.z0, Fi.x1, Fi.z1] : [], d.b[0], d.b[2]), 'pion kanału wchodzi w skrzynię na płycie');
  assert.ok(R.hangers.length >= 4 && R.hangers.every((h) => h.y1 === DECK_BOT), 'obejmy kanału do spodu płyty');
  for (let i = 1; i < R.hangers.length; i++) assert.ok(R.hangers[i].z - R.hangers[i - 1].z <= KOMIN.duct.hangerStep + 1, 'obejmy co ≤ 300 j.');
  assert.ok(b.b[1] <= c.a[1] + 1e-9 && b.a[1] >= DECK, 'kolano przez pokład');
  // w rzucie z góry: komin, skrzynia i wentylator poza piecem, pasem linii i zasiekiem (kanał pod pokładem nie liczy się)
  for (const [x, z, r] of [[S.x, S.z, S.plinth * 0.71], [(Fi.x0 + Fi.x1) / 2, (Fi.z0 + Fi.z1) / 2, 180], [R.fan.x, R.fan.z, R.fan.r + 40]]) {
    assert.ok(!discHitsDisc(x, z, r, PIEC) && !discHitsRect(x, z, r, LINIA) && !discHitsRect(x, z, r, KOPIEC), `bryła (${x}, ${z}) nad piecem, linią albo kopcem`);
  }
});

test('kompleks/smuga — WGSL partii smugi buduje się w Node (jeden materiał, bez NaN w stałych)', async () => {
  const THREE = await import('three/webgpu');
  const { SmugaObraz, smugaHeight } = await import('../dema/ring-dzielnice/huta/kompleks/smugaTSL.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const root = new THREE.Group();
  const o = new SmugaObraz({ root, cap: 64 });
  const m = o.mesh;
  const bld = renderer.backend.createNodeBuilder(m, renderer);
  bld.material = m.material; bld.scene = new THREE.Scene(); bld.camera = new THREE.PerspectiveCamera(); bld.context.material = m.material;
  bld.build();
  assert.ok(bld.vertexShader.length > 200 && bld.fragmentShader.length > 200);
  assert.ok(!/NaN|Infinity/.test(bld.fragmentShader + bld.vertexShader));
  assert.equal(root.children.length, 1, 'jedna siatka (jeden rysunek) na wszystkie wyloty');
  // bufor obrazu z kłębów: liczba instancji = żywe kłęby, kolejność od najdalszego
  const pl = createPlume({ rng: new FxRandom(2), emitters: [{ x: 0, y: 420, z: 0, r: 50, kind: 0 }], cap: 64 });
  for (let k = 0; k < 300; k++) { fd(pl, 0, DT, 200, 700, 0.5); pl.step(DT); }
  o.frame(pl, 1, [0, 3000, 0]);
  assert.equal(o.count, pl.st.alive);
  assert.equal(o.geometry.instanceCount, pl.st.alive);
  // (runda 2) kłęby komina komory (rodzaj 0) rysują się 1:1 nad płaszczyzną gry, pył stanowiska rudy (1) — ściśnięte
  assert.equal(smugaHeight(1116, 0), 1000);
  assert.ok(Math.abs(smugaHeight(1116, 1) - 420) < 1e-9);
  assert.equal(smugaHeight(16, 1), -100);
  // (runda 4) kompleks w konwencji gry: dym i pył × 0,42 nad płaszczyzną (`above`, `dustAbove`), pod płaszczyzną 1:1
  assert.ok(Math.abs(smugaHeight(1116, 0, 0.42, 0.42) - 420) < 1e-9 && Math.abs(smugaHeight(1116, 1, 0.42, 0.42) - 420) < 1e-9);
  assert.equal(smugaHeight(16, 0, 0.42, 0.42), -100);
  const k7z = (y) => smugaHeight(y, 0);
  let ok = true;
  for (let k = 1; k < o.count; k++) {
    const d0 = (o.data[(k - 1) * 12 + 1]);
    const d1 = (o.data[k * 12 + 1]);
    const r0 = o.data[(k - 1) * 12] ** 2 + (k7z(d0) - 3000) ** 2 + o.data[(k - 1) * 12 + 2] ** 2;
    const r1 = o.data[k * 12] ** 2 + (k7z(d1) - 3000) ** 2 + o.data[k * 12 + 2] ** 2;
    if (r1 > r0 + 1e-3) ok = false;
  }
  assert.ok(ok, 'kłęby od najdalszego');
});

// ======================================================================================================================
// (bateria, etap 2+3) TRZY KOMINY: rura zbiorcza kotła do separatora (`preLen`), własny kanał do jednostki komina
// (`ductLen`), WSPÓLNY separator i trzy zbiorniki oparu (`tanks: 'shared'` + `createSeparatorTanks`). Komin jednego kotła —
// testy wyżej bez zmian.
import { createSeparatorTanks } from '../dema/ring-dzielnice/huta/kompleks/komin.js';
import { DROGI_GAZU } from '../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js';

test('bateria/kominy — emisja komina idzie za gazem SWOJEGO kotła (rura zbiorcza, kanał, wentylator, trzon), opar do wspólnych zbiorników, bilans 0, bez alokacji', async () => {
  const F = [fakeChamber(), fakeChamber(), fakeChamber()];
  const S = F.map((f, i) => createStack({ chamber: f.chamber, gasBuf: f.gasBuf, separator: true, tanks: 'shared', preLen: DROGI_GAZU[i].zbiorcza, ductLen: DROGI_GAZU[i].kanal }));
  const T = createSeparatorTanks();
  // opóźnienia z długości dróg (prędkość gazu w rurach 1 000 j./s)
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(S[i].delays.pre - DROGI_GAZU[i].zbiorcza / KOMIN_FIZ.ductSpeed) < DT, `rura zbiorcza ${i}: ${S[i].delays.pre.toFixed(2)} s`);
    assert.ok(Math.abs(S[i].delays.duct - DROGI_GAZU[i].kanal / KOMIN_FIZ.ductSpeed) < DT);
  }
  assert.ok(S[0].delays.pre > S[1].delays.pre && S[1].delays.pre > S[2].delays.pre, 'K-N najdalej od separatora, K-P najbliżej');
  const em = [[], [], []];
  let bad = 0;
  // kocioł 1 (K-S) gazuje od 2 s przez 3 s, kocioł 0 (K-N) od 10 s przez 2 s, kocioł 2 (K-P) wcale
  const on = (i, t) => (i === 1 && t >= 2 && t < 5) || (i === 0 && t >= 10 && t < 12);
  for (let k = 0; k < 60 * 40; k++) {
    const t = k * DT;
    for (let i = 0; i < 3; i++) { F[i].source(on(i, t) ? 26 : 0, 0.6, 0.4); F[i].arrive(on(i, t) ? 26 : 0); S[i].step(); }
    for (let i = 0; i < 3; i++) { const u = S[i].view.st[KOM.oparOut]; if (u > 0) T.put(u); }
    T.drain();
    for (let i = 0; i < 3; i++) { em[i].push(S[i].view.st[KOM.emitStep]); if (S[i].balance() !== 0) bad++; }
    if (T.balance() !== 0) bad++;
  }
  assert.equal(bad, 0, 'bilans kominów i zbiorników ≠ 0');
  // komin K-P stoi (jego kocioł nie gazował); K-S i K-N dymią po opóźnieniu swojej drogi
  assert.equal(em[2].reduce((s, v) => s + v, 0), 0, 'komin K-P bez gazu swojego kotła');
  for (const [i, t0] of [[1, 2], [0, 10]]) {
    const first = em[i].findIndex((v) => v > 0) * DT;
    const D = S[i].delays;
    assert.ok(first - t0 >= D.pre + D.duct + D.stack - 2 * DT, `komin ${i}: emisja ${(first - t0).toFixed(2)} s po gazie (droga ${(D.pre + D.duct + D.stack).toFixed(2)} s)`);
    assert.equal(S[i].emitted + S[i].flue + S[i].sentToTanks, S[i].inflow, `komin ${i}: gaz = emisja + w drodze + opar`);
    assert.ok(Math.abs(S[i].emitted / S[i].inflow - 0.4) < 0.01, `komin ${i}: dym do komina ${(S[i].emitted / S[i].inflow).toFixed(3)}`);
  }
  // opar dwóch kotłów we wspólnych zbiornikach
  assert.equal(T.received, S[0].sentToTanks + S[1].sentToTanks + S[2].sentToTanks);
  assert.equal(T.tanks + T.oxygenOut + T.vented, T.received);
  assert.ok(T.view.st[KOM.tank0] > 0, 'zbiornik napełniany');
  // bez alokacji
  let i = 0;
  const step = () => { for (let q = 0; q < 3; q++) { F[q].source(i % 7 === q ? 40 : 0, 0.6, 0.5); F[q].arrive(i % 5 === q ? 30 : 0); S[q].step(); const u = S[q].view.st[KOM.oparOut]; if (u > 0) T.put(u); } T.drain(); i++; };
  const b = await untilSteady(() => allocatedBytes(step, 600), (v) => v < 4096, { warm: () => { for (let k = 0; k < 600; k++) step(); }, rounds: 40, pauseMs: 30 });
  assert.ok(b < 4096, `krok trzech kominów i zbiorników alokuje ${b} B na 600 kroków`);
});
