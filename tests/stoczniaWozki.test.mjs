// Wózki na kratownicy stoczni Ziemi (dema/stocznia-ringu/yardSleds.js) — ruch jak wagonik na szynach: rozbieg
// i hamowanie bez szarpnięć, postój dokładnie na obrotnicy, obrót w miejscu o 90° z łagodnym startem i stopem, kurs
// i położenie bez skoków przez cały przejazd; rozkład z wolnymi oknami — przez godzinę pracy stoczni żadne dwie ramy
// wózków się nie spotykają, a każda pochylnia oddaje kadłuby.
import test from 'node:test';
import assert from 'node:assert/strict';
import { YARD_TRI, buildYardRingLayout } from '../dema/stocznia-ringu/layout.js';
import {
  SLED_MOTION, SLED_PAD, createSledTraffic, createTrackLeg, planSled, rectsOverlap, sledPose, sledTurn90, speedAt, speedProfile, wrapPi
} from '../dema/stocznia-ringu/yardSleds.js';
import { SUPPLY_MOTION, createSupplyTraffic, supplyZones } from '../dema/stocznia-ringu/yardSupply.js';
import { trafficHullRenderSize } from '../src/data/trafficHulls.js';

const M = SLED_MOTION;

test('profil prędkości: rusza i staje bez szarpnięć, przyspieszenie ciągłe i ograniczone, staje dokładnie na końcu', () => {
  for (const L of [200, 900, 1300, 4000, 12000]) {
    const p = speedProfile(L, M.vmax, M.accel, true);
    const o = {};
    speedAt(p, 0, o);
    assert.equal(o.d, 0);
    assert.equal(o.v, 0);
    speedAt(p, p.T, o);
    assert.ok(Math.abs(o.d - L) < 1e-6, `L ${L}: koniec ${o.d}`);
    assert.ok(o.v < 1e-6, `L ${L}: staje (v ${o.v})`);
    const dt = 0.01;
    let pv = 0;
    let pa = 0;
    let pd = 0;
    for (let t = dt; t <= p.T + 1e-9; t += dt) {
      speedAt(p, t, o);
      const a = (o.v - pv) / dt;
      assert.ok(o.v <= M.vmax + 1e-9, `L ${L}: prędkość ${o.v}`);
      assert.ok(o.d >= pd - 1e-9, `L ${L}: nie cofa się`);
      assert.ok(Math.abs(a) <= M.accel * 1.01, `L ${L}: przyspieszenie ${a.toFixed(2)} w t ${t.toFixed(2)}`);
      // szarpnięcie (zmiana przyspieszenia) skończone: przyspieszenie bez skoków
      if (t > 2 * dt) assert.ok(Math.abs(a - pa) <= M.accel * 0.05, `L ${L}: skok przyspieszenia w t ${t.toFixed(2)}`);
      assert.ok(Math.abs(o.d - pd - ((o.v + pv) / 2) * dt) < 0.05, `L ${L}: droga zgodna z prędkością`);
      pv = o.v;
      pa = a;
      pd = o.d;
    }
  }
  // ostatni odcinek: bez hamowania — przelot do końca
  const q = speedProfile(9000, M.vmax, M.accel, false);
  const o = {};
  speedAt(q, q.T - 0.5, o);
  assert.ok(Math.abs(o.v - M.vmax) < 1e-6);
});

test('wózek dojeżdża do obrotnicy, staje, obraca się w miejscu o 90° i dopiero rusza', () => {
  // tor w kształcie litery L: wschód 3 000 j. → obrotnica → południe (oś z w dół ekranu) 3 000 j. — skręt w prawo
  const track = {
    legs: [createTrackLeg([[0, 0], [3000, 0]]), createTrackLeg([[3000, 0], [3000, 3000]])],
    nodes: [{ kind: 'test', x: 3000, z: 0 }]
  };
  const plan = planSled(track, 800, 400);
  const turn = plan.phases[1];
  assert.equal(plan.phases.length, 3);
  assert.ok(Math.abs(turn.dh - Math.PI / 2) < 1e-9, 'skręt w prawo o 90°');
  const o = {};
  // tuż przed obrotnicą wózek jeszcze jedzie po prostej, z kursem toru
  sledPose(plan, turn.t0 - 1, o);
  assert.ok(o.x < 3000 && Math.abs(o.z) < 1e-9 && Math.abs(o.h) < 1e-9 && o.v > 0);
  // przez cały obrót środek stoi na obrotnicy, kurs przechodzi od 0 do 90° bez skoku
  let ph = 0;
  for (let t = turn.t0; t <= turn.t0 + turn.T; t += 0.05) {
    sledPose(plan, t, o);
    assert.ok(Math.hypot(o.x - 3000, o.z) < 1e-9, `obrót w miejscu (t ${t.toFixed(2)})`);
    assert.equal(o.v, 0);
    assert.ok(o.h >= ph - 1e-12 && o.h <= Math.PI / 2 + 1e-12, 'kurs narasta monotonicznie');
    ph = o.h;
  }
  // obrót rusza i staje łagodnie: prędkość kątowa 0 na początku i końcu, najwyżej (π/2) · π / (2 · czas obrotu)
  assert.ok(Math.abs(turn.Tr - sledTurn90(800)) < 1e-9, 'czas obrotu o 90° z długości ramy');
  const wMax = ((Math.PI / 2) * Math.PI) / (2 * turn.Tr);
  const h = (t) => sledPose(plan, t, o).h;
  const eps = 0.01;
  assert.ok(Math.abs(h(turn.t0 + turn.dwell + eps) - h(turn.t0 + turn.dwell)) / eps < wMax * 0.02, 'obrót rusza od zera');
  assert.ok(Math.abs(h(turn.t0 + turn.dwell + turn.Tr) - h(turn.t0 + turn.dwell + turn.Tr - eps)) / eps < wMax * 0.02, 'obrót staje do zera');
  // po obrocie wózek rusza dopiero w nowym kierunku (bez łuku przez naroże)
  sledPose(plan, turn.t0 + turn.T + 2, o);
  assert.ok(Math.abs(o.x - 3000) < 1e-9 && o.z > 0 && Math.abs(o.h - Math.PI / 2) < 1e-9);
});

test('przejazd z pochylni na drogę ringu: położenie i kurs ciągłe, prędkość bez skoków, start z pozy pochylni', () => {
  const L = buildYardRingLayout({ yard: 'earth' });
  const o = {};
  for (const s of L.yard.tri.slips) {
    const size = trafficHullRenderSize(s.def.hulls[0]);
    const plan = planSled(s.track, size.w + SLED_PAD.len, size.h + SLED_PAD.beam);
    sledPose(plan, 0, o);
    assert.ok(Math.hypot(o.x - s.cx, o.z - s.cz) < 1e-6 && Math.abs(wrapPi(o.h - s.heading)) < 1e-6, `${s.id}: start z pozy kadłuba na pochylni`);
    const dt = 1 / 60;
    let wTurn = 0;
    for (const p of plan.phases) if (p.dh !== undefined) wTurn = Math.max(wTurn, ((Math.abs(p.dh) * Math.PI) / (2 * p.Tr)) * 1.06);
    let px = o.x;
    let pz = o.z;
    let phh = o.h;
    let pv = 0;
    let turns = 0;
    let wasTurning = false;
    for (let t = dt; t <= plan.T; t += dt) {
      sledPose(plan, t, o);
      const step = Math.hypot(o.x - px, o.z - pz);
      const v = step / dt;
      assert.ok(step <= M.vmax * dt + 1e-6, `${s.id}: skok położenia ${step.toFixed(2)} j. w t ${t.toFixed(2)}`);
      assert.ok(Math.abs(v - pv) <= M.accel * dt * 1.2 + 1e-6, `${s.id}: skok prędkości ${(v - pv).toFixed(2)} w t ${t.toFixed(2)}`);
      const w = Math.abs(wrapPi(o.h - phh)) / dt;
      assert.ok(w <= wTurn, `${s.id}: skok kursu ${(w * dt).toFixed(4)} rad w t ${t.toFixed(2)}`);
      if (o.turning && !wasTurning) turns++;
      wasTurning = o.turning;
      px = o.x;
      pz = o.z;
      phh = o.h;
      pv = v;
    }
    assert.equal(turns, 3, `${s.id}: trzy postoje z obrotem`);
  }
});

test('kolejka wolnych okien: godzina pracy stoczni bez spotkań wózków, każda pochylnia oddaje kadłuby', () => {
  // ta sama logika co demo portu i wtyczka portu: pochylnia buduje → gotowy kadłub stoi ≥ 10 s → prośba o wyjazd
  // (kolejka w kolejności gotowości) → wyjazd w zarezerwowanym oknie → przerwa → nowa stępka
  const L = buildYardRingLayout({ yard: 'earth' });
  const traffic = createSledTraffic();
  const slips = L.yard.tri.slips.map((sl, i) => ({ sl, phase: 'build', t: sl.def.build * ((i * 0.37) % 1), n: 0, req: null, done: 0, waits: [] }));
  const dt = 0.25;
  let T = 0;
  let maxActive = 0;
  const a = {};
  const b = {};
  for (let step = 0; step < 3600 / dt; step++) {
    T += dt;
    for (const r of slips) {
      r.t += dt;
      if (r.phase === 'build') {
        if (r.t >= r.sl.def.build) { r.phase = 'ready'; r.t = 0; }
      } else if (r.phase === 'ready') {
        if (r.t < 10) continue;
        if (!r.req) {
          const hull = r.sl.def.hulls[(r.n + r.sl.k) % r.sl.def.hulls.length];
          const size = trafficHullRenderSize(hull);
          r.req = traffic.request(planSled(r.sl.track, size.w + SLED_PAD.len, size.h + SLED_PAD.beam), T, r);
        }
        if (T >= r.req.departAt) {
          r.waits.push(r.req.departAt - (T - r.t + 10));
          r.req = null;
          r.phase = 'gap';
          r.t = 0;
        }
      } else if (r.t >= 8) {
        r.phase = 'build';
        r.t = 0;
        r.n++;
      }
    }
    traffic.update(T);
    traffic.sweep(T, (tr) => { tr.data.done++; });
    const act = traffic.active.filter((tr) => tr.t0 <= T);
    maxActive = Math.max(maxActive, act.length);
    for (let i = 0; i < act.length; i++) {
      traffic.pose(act[i], T, a);
      for (let j = i + 1; j < act.length; j++) {
        traffic.pose(act[j], T, b);
        const pa = act[i].plan;
        const pb = act[j].plan;
        assert.equal(rectsOverlap(a.x, a.z, a.h, pa.hl, pa.hw, b.x, b.z, b.h, pb.hl, pb.hw), false,
          `wózki ${act[i].data.sl.id} i ${act[j].data.sl.id} spotykają się w t ${T.toFixed(2)}`);
      }
    }
  }
  // każda pochylnia oddaje kadłuby (kolejka nie zagładza pochylni bliżej skrzyżowania), żaden kadłub nie czeka
  // w nieskończoność
  for (const r of slips) {
    assert.ok(r.done >= 6, `${r.sl.id}: oddane kadłuby ${r.done}`);
    assert.ok(Math.max(...r.waits) < 400, `${r.sl.id}: najdłuższe czekanie ${Math.max(...r.waits).toFixed(0)} s`);
  }
  assert.ok(maxActive >= 6, `na kratownicy naraz najwyżej ${maxActive} wózków`);
});

test('kolejka: szukanie okna porcjami, rezerwacje w kolejności próśb, późniejsza prośba może wyjechać wcześniej', () => {
  // dwa tory w kształcie litery L, wspólna druga noga — drugi wózek musi poczekać na pierwszego
  const legA = createTrackLeg([[0, -3000], [0, 0]]);
  const legB = createTrackLeg([[-3000, 0], [0, 0]]);
  const common = createTrackLeg([[0, 0], [6000, 0]]);
  const far = createTrackLeg([[0, 5000], [0, 9000]]);
  const trackA = { legs: [legA, common], nodes: [{ kind: 'test', x: 0, z: 0 }] };
  const trackB = { legs: [legB, common], nodes: [{ kind: 'test', x: 0, z: 0 }] };
  const trackFar = { legs: [far, createTrackLeg([[0, 9000], [3000, 9000]])], nodes: [{ kind: 'test', x: 0, z: 9000 }] };
  const traffic = createSledTraffic();
  const r1 = traffic.request(planSled(trackA, 600, 300), 0, 'A');
  const r2 = traffic.request(planSled(trackB, 600, 300), 0, 'B');
  const r3 = traffic.request(planSled(trackFar, 600, 300), 0, 'daleko');
  traffic.update(0, 1);
  assert.equal(r1.departAt, 0, 'pierwsza prośba — od razu');
  assert.equal(r2.departAt, Infinity, 'budżet prób wyczerpany — druga czeka na następny krok');
  for (let k = 0; k < 200 && traffic.queue.length; k++) traffic.update(0, 4);
  assert.ok(r2.departAt > 0 && Number.isFinite(r2.departAt), `druga w oknie po pierwszej (${r2.departAt})`);
  assert.equal(r3.departAt, 0, 'trzecia na osobnym torze — wyjeżdża od razu, przed drugą');
  assert.equal(traffic.fits(r2.plan, r2.departAt), false, 'rezerwacja zajmuje okno');
});

test('statki dostaw czekają przed zajętą obrotnicą: godzina pracy bez przelotu przez wózek, ruch nie staje', () => {
  const L = buildYardRingLayout({ yard: 'earth' });
  const Tr = L.yard.tri;
  const HULLS = ['container_ship', 'long_haul_freighter', 'tanker', 'heavy_harvester', 'refinery_tender', 'container_ship', 'long_haul_freighter'];
  const span = Tr.supply.len + 6000;
  const sizeOf = (h) => { const z = trafficHullRenderSize(h); return { len: z.w, beam: z.h }; };
  const ships = HULLS.map((hullId, i) => ({ id: `d${i}`, hullId, ...sizeOf(hullId), d: (span * i) / HULLS.length + 900 * ((i * 0.61) % 1) }));
  const frameOf = (h) => { const z = sizeOf(h); return { len: z.len + SLED_PAD.len, beam: z.beam + SLED_PAD.beam }; };
  const shipR = Math.max(...ships.map((s) => 0.5 * Math.hypot(s.len, s.beam)));
  const zones = supplyZones(Tr, Tr.supply, frameOf, shipR);
  // strefy tylko tam, gdzie obraca się duży kadłub: obie przeloty przez skrzyżowanie z drogą ringu, oba przy
  // skrzyżowaniu z odcinkiem od hali, pochylnie capital (A) i nosiciela (B1); małe pochylnie (C, B2–B5) bez stref
  const kinds = new Set(zones.flatMap((z) => z.nodes.map((n) => n.slip || n.kind)));
  for (const k of ['crossing', 'junction', 'A1', 'A2', 'A3', 'B1']) assert.ok(kinds.has(k), `strefa ${k}`);
  for (const k of ['C1', 'C4', 'C7', 'B3', 'B5']) assert.ok(!kinds.has(k), `bez strefy ${k}`);
  for (let i = 1; i < zones.length; i++) assert.ok(zones[i].d0 - zones[i - 1].d1 >= SUPPLY_MOTION.zoneGap, 'strefy rozdzielone');

  const traffic = createSledTraffic();
  const supply = createSupplyTraffic({ path: Tr.supply, span, speed: YARD_TRI.supplySpeed, ships, zones, sleds: traffic });
  const slips = Tr.slips.map((sl, i) => ({ sl, phase: 'build', t: sl.def.build * ((i * 0.37) % 1), n: 0, req: null }));
  const dt = 0.25;
  let T = 0;
  let longest = 0;
  const run = new Map();
  const a = {};
  const b = {};
  for (let step = 0; step < 3600 / dt; step++) {
    T += dt;
    for (const r of slips) {
      r.t += dt;
      if (r.phase === 'build') {
        if (r.t >= r.sl.def.build) { r.phase = 'ready'; r.t = 0; }
      } else if (r.phase === 'ready') {
        if (r.t < 10) continue;
        if (!r.req) {
          const hull = r.sl.def.hulls[(r.n + r.sl.k) % r.sl.def.hulls.length];
          r.req = traffic.request(planSled(r.sl.track, frameOf(hull).len, frameOf(hull).beam), T, r);
        }
        if (T >= r.req.departAt) { r.req = null; r.phase = 'gap'; r.t = 0; }
      } else if (r.t >= 8) {
        r.phase = 'build';
        r.t = 0;
        r.n++;
      }
    }
    traffic.update(T);
    supply.step(T, dt);
    traffic.sweep(T);
    const act = traffic.active.filter((tr) => tr.t0 <= T);
    for (const sh of supply.ships) {
      const w = sh.waiting ? (run.get(sh) || 0) + dt : 0;
      run.set(sh, w);
      longest = Math.max(longest, w);
      if (!supply.pose(sh, a)) continue;
      for (const tr of act) {
        traffic.pose(tr, T, b);
        assert.equal(rectsOverlap(a.x, a.z, a.h, sh.hl, sh.hw, b.x, b.z, b.h, tr.plan.hl, tr.plan.hw), false,
          `statek ${sh.id} przelatuje przez wózek ${tr.data.sl.id} w t ${T.toFixed(2)}`);
      }
      for (const q of supply.ships) {
        if (q === sh || !supply.pose(q, b)) continue;
        assert.equal(rectsOverlap(a.x, a.z, a.h, sh.hl, sh.hw, b.x, b.z, b.h, q.hl, q.hw), false, `statki ${sh.id} i ${q.id} w t ${T.toFixed(2)}`);
      }
    }
  }
  // ruch dostaw nie staje: okrążenie ~250 s, czekanie krótkie
  for (const sh of supply.ships) assert.ok(sh.laps >= 12, `${sh.id}: ${sh.laps} okrążeń w godzinę`);
  const waited = supply.ships.reduce((s, sh) => s + sh.waited, 0);
  assert.ok(waited > 0, 'statki dostaw czasem czekają przed obrotnicą');
  assert.ok(longest < 60, `najdłuższe czekanie ${longest.toFixed(1)} s`);
});

test('prostokąty: osie rozdzielające', () => {
  assert.equal(rectsOverlap(0, 0, 0, 100, 50, 250, 0, 0, 100, 50), false);
  assert.equal(rectsOverlap(0, 0, 0, 100, 50, 190, 0, 0, 100, 50), true);
  // obrócony o 45° narożnikiem w bok drugiego
  assert.equal(rectsOverlap(0, 0, 0, 100, 50, 0, 120, Math.PI / 4, 60, 60), true);
  assert.equal(rectsOverlap(0, 0, 0, 100, 50, 0, 140, Math.PI / 4, 60, 60), false);
});
