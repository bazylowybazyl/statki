// Kolej ringu w demie dzielnic (dema/ring-dzielnice/kit/kolejSiec.js, kolejRuch.js, kolejObraz.js): sieć na całym
// złożeniu (magistrala z bocznicami i pętlami, obejście wózków stoczni, kolej habitatu przez dwa pylony), ruch bez
// nakładania się składów i bez zakleszczeń, obrót składu w pylonie (dach ku kamerze → dach od podłogi), ludzie
// z habitatu na dworcu i z powrotem, ładunek między przystankami dzielnic, bilans ludzi i ładunku, powtarzalność.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';
import { RING_ORDER, chainOffsets, composeRing } from '../dema/ring-dzielnice/kit/zlozenie.js';
import { ringPortElements } from '../dema/ring-dzielnice/kit/ringGryUklad.js';
import { passagePlan } from '../dema/ring-dzielnice/kit/przejscieTranzytu.js';
import { PYLON, pylonOutline, pylonPlan } from '../dema/ring-dzielnice/kit/pylonyRingu.js';
import { YARD_R0, yardToArc } from '../dema/ring-dzielnice/kit/uklad.js';
import { KOLEJ, buildRailNetwork, edgeSample, planHabitatLine, sledBypass } from '../dema/ring-dzielnice/kit/kolejSiec.js';
import { createRailTraffic } from '../dema/ring-dzielnice/kit/kolejRuch.js';
import { buildRailHabitatScene, buildRailMainScene } from '../dema/ring-dzielnice/kit/kolejObraz.js';

const style = resolvePortBuildingStyle('earth');
const ids = [...RING_ORDER.left, RING_ORDER.center, ...RING_ORDER.right];
const layouts = {};
for (const id of ids) {
  const plugin = (await import(`../dema/ring-dzielnice/${id}/index.js`)).default;
  layouts[id] = (await plugin.build({ style, whole: true, params: new URLSearchParams() })).layout;
}
const S = chainOffsets(layouts, RING_ORDER);
const ring = composeRing(ids.map((id) => ({ id, name: id, layout: layouts[id], S: S[id] })));
// jak gospodarz (dema/ring-dzielnica.js): przejścia do tranzytów, przystanki poza wycięciem rzędu, siatka pylonów
const PASSAGES = ringPortElements().filter((e) => e.kind === 'tranzyt' && e.s > ring.merged.sMin && e.s < ring.merged.sMax).map((e) => ({ ...passagePlan(e.s) }));
const inCut = (q) => q.side < 0 && PASSAGES.some((pl) => q.s + (q.len || 0) / 2 > pl.rowCut[0] && q.s - (q.len || 0) / 2 < pl.rowCut[1]);
const railStops = ring.merged.railStops.filter((q) => !inCut(q));
const skip = ringPortElements().filter((e) => e.kind === 'tranzyt').map((e) => [e.s0 - 600, e.s1 + 600]);
for (const pl of PASSAGES) skip.push([pl.rowCut[0] - 200, pl.rowCut[1] + 200]);
const pylons = pylonPlan({ sMin: ring.merged.sMin, sMax: ring.merged.sMax, skip });
const port = ring.parts.find((p) => p.id === 'port');
let sJunction = null;
{
  let best = Infinity;
  const a = {};
  const w = [0, 0];
  for (const n of port.layout.yard.tri.sledNodes) {
    port.toWorld(n.x ?? n[0], n.z ?? n[1], w);
    yardToArc(w[0], w[1], a);
    const dv = Math.abs(a.v - ring.merged.v.road);
    if (dv < best) { best = dv; sJunction = a.s; }
  }
}
const merged = { ...ring.merged, railStops };
const net = buildRailNetwork({ merged, railStops, pylons, passages: PASSAGES, bypass: sledBypass(sJunction) });
const E = net.edges;

test('kolej: sieć ciągła — krawędzie łączą się w węzłach bez skoku, łuki i obrót w granicach prędkości', () => {
  for (const nd of net.nodes) {
    for (const i of nd.in) for (const o of nd.out) {
      const a = E[i];
      const b = E[o];
      const d = Math.hypot(a.x[a.n - 1] - b.x[0], a.h[a.n - 1] - b.h[0], a.z[a.n - 1] - b.z[0]);
      assert.ok(d < 0.01, `skok ${d.toFixed(3)} j. w węźle ${nd.tag}: ${a.name} → ${b.name}`);
    }
  }
  for (const e of E) {
    assert.ok(e.n >= 2 && e.len > 50, `krawędź ${e.name}: ${e.n} próbek, ${e.len.toFixed(0)} j.`);
    for (let i = 1; i < e.n; i++) assert.ok(e.cum[i] - e.cum[i - 1] < 30, `${e.name}: luka między próbkami ${(e.cum[i] - e.cum[i - 1]).toFixed(1)} j.`);
    let vmin = Infinity;
    for (let i = 0; i < e.n; i++) vmin = Math.min(vmin, e.vlim[i]);
    assert.ok(vmin > 150, `${e.name}: ograniczenie prędkości ${vmin.toFixed(0)} j./s — łuk albo obrót za ciasny`);
  }
  // każdy węzeł zbiegu ma miejsce oczekiwania na obu torach
  for (const nd of net.nodes) if (nd.in.length > 1) for (const id of nd.in) assert.ok(nd.merge.foul[id] > 100 && nd.merge.foul[id] < 1500, `węzeł ${nd.tag}: oczekiwanie ${nd.merge.foul[id]}`);
});

test('kolej: przy każdym przystanku z deklaracji dzielnicy jest bocznica na peronie (strona +1 — tor E, −1 — tor W)', () => {
  assert.deepEqual(net.dropped, [], `przystanki bez bocznicy: ${net.dropped.join(', ')}`);
  const served = new Set();
  for (const e of E) if (e.kind === 'siding') for (const st of e.stops) served.add(st.id);
  for (const q of railStops) {
    assert.ok(served.has(q.id), `przystanek ${q.id} bez bocznicy`);
    const e = E.find((x) => x.kind === 'siding' && x.stops.some((st) => st.id === q.id));
    assert.equal(e.track, q.side > 0 ? 'E' : 'W', `${q.id}: bocznica na złym torze`);
    // bocznica leży na peronie: oś ±330 od osi drogi przy środku przystanku
    const p = {};
    edgeSample(e, e.stops.find((st) => st.id === q.id).center, p);
    assert.ok(Math.abs(Math.abs(p.v - ring.merged.v.road) - KOLEJ.sidingOff) < 1, `${q.id}: bocznica w v ${p.v.toFixed(0)}`);
  }
});

test('kolej: obejście stoczni — w porcie tory pod płozami wózków i poza zamiataniem obrotnicy', () => {
  const [a, b] = net.bypassCore;
  assert.ok(a < sJunction - 900 && b > sJunction + 9000, `obejście ${a}…${b} nie obejmuje drogi wózków od ${sJunction}`);
  for (const e of E) {
    if (e.kind !== 'main') continue;
    for (let i = 0; i < e.n; i++) {
      if (e.s[i] < a || e.s[i] > b) continue;
      assert.ok(Math.abs(e.v[i] - ring.merged.v.road) >= KOLEJ.bypassOff - 1, `${e.name}: tor przy osi w obejściu (v ${e.v[i].toFixed(0)})`);
      assert.ok(e.h[i] <= KOLEJ.hLow + 1, `${e.name}: tor nad płozami wózków (h ${e.h[i].toFixed(0)})`);
    }
  }
});

test('kolej habitatu: pylon zjazdowy z planu, wjazdowy za dworcem, tor na estakadzie habitatu nie przecina tranzytu', () => {
  const hab = net.habitat;
  assert.ok(hab, 'brak kolei habitatu');
  assert.ok(pylons.some((s) => Math.abs(s - hab.down) < 1), `pylon zjazdowy ${hab.down} spoza planu pylonów`);
  assert.ok(hab.up > ring.merged.sMax, 'pylon wjazdowy w złożeniu — przystanki dworca leżą przy jego końcu');
  assert.deepEqual(hab.extra, [hab.up]);
  const crew = railStops.filter((q) => q.goods === 'workforce');
  assert.ok(crew.length >= 2, 'dworzec bez przystanków ludzi');
  for (const q of crew) {
    assert.ok(q.s - q.len / 2 - KOLEJ.sidingRamp > hab.down + KOLEJ.junctionR, `${q.id}: bocznica dworca zachodzi na odgałęzienie pylonu zjazdowego`);
    assert.ok(q.s + q.len / 2 + KOLEJ.sidingRamp < hab.up - KOLEJ.junctionR, `${q.id}: bocznica dworca zachodzi na odgałęzienie pylonu wjazdowego`);
  }
  for (const pl of PASSAGES) assert.ok(pl.sT < hab.down - 1000 || pl.sT > hab.up + 1000, `tor habitatu przecina tranzyt w s ${pl.sT}`);
  assert.equal(hab.stations.length, 3);
  // przystanki nie wchodzą w stopy pylonów (tor przechodzi przez stopy jak przez bramy)
  const hf = pylonOutline().hf;
  for (const s of hab.stations) for (const p of [...pylons, hab.up]) assert.ok(Math.abs(s - p) > hf + KOLEJ.floorStationLen / 2, `przystanek ${s} w stopie pylonu ${p}`);
  // estakada nad zabudową habitatu (do 125 j. nad podłogą)
  assert.ok(KOLEJ.vFloor - PYLON.vFloor >= 160, 'tor habitatu za nisko nad podłogą');
});

test('kolej habitatu: skład wjeżdża w pylon, obraca się o 90° wokół osi i wyjeżdża bokiem stopy na estakadę', () => {
  const hab = net.habitat;
  const O = pylonOutline();
  const down = E[hab.edges.down];
  const p = {};
  let entered = false;
  let maxBeta = 0;
  for (let d = 0; d <= down.len; d += 10) {
    edgeSample(down, d, p);
    if (p.v < O.v1 && p.v > PYLON.vFloor) {
      entered = true;
      // w obrysie pylonu (j. świata w poprzek, z zapasem na pudło wagonu)
      const across = ((p.s - hab.down) * (YARD_R0 + p.v)) / YARD_R0;
      const half = p.v < O.footEnd ? O.hf : p.v < O.a ? O.hw + ((O.hf - O.hw) * (O.a - p.v)) / (O.a - O.footEnd) : p.v < O.b ? O.hw : O.hf;
      assert.ok(Math.abs(across) < half + 1, `tor poza pylonem: ${across.toFixed(0)} j. przy v ${p.v.toFixed(0)}`);
    }
    maxBeta = Math.max(maxBeta, p.beta);
  }
  assert.ok(entered, 'odgałęzienie nie wchodzi w pylon');
  assert.ok(Math.abs(maxBeta - Math.PI / 2) < 1e-9, `obrót ${maxBeta}`);
  // początek: dach ku kamerze (β 0) na wysokości magistrali; koniec: na estakadzie habitatu, dach od podłogi
  edgeSample(down, 0, p);
  assert.ok(p.beta === 0 && Math.abs(p.h - KOLEJ.hTruss) < 1);
  edgeSample(down, down.len, p);
  assert.ok(Math.abs(p.v - KOLEJ.vFloor) < 1 && Math.abs(p.h - KOLEJ.hFloor) < 1, `koniec zjazdu v ${p.v}, h ${p.h}`);
  // wyjazd bokiem stopy: tor habitatu zaczyna się w stopie (|x| < hf) i wychodzi z niej ku +s
  const floor = E[hab.edges.floor];
  edgeSample(floor, 0, p);
  const across0 = ((p.s - hab.down) * (YARD_R0 + p.v)) / YARD_R0;
  assert.ok(across0 > 0 && across0 < O.hf, `początek toru habitatu ${across0.toFixed(0)} j. od osi pylonu`);
  // wjazd: odwrotnie, β 90° → 0
  const up = E[hab.edges.up];
  edgeSample(up, 0, p);
  assert.ok(Math.abs(p.beta - Math.PI / 2) < 1e-9);
  edgeSample(up, up.len, p);
  assert.ok(p.beta === 0 && Math.abs(p.h - KOLEJ.hTruss) < 1);
});

test('kolej: 20 minut ruchu — bez nakładania się składów, bez zakleszczeń, ludzie i ładunek płyną, bilans 0', () => {
  const tr = createRailTraffic(net, {});
  assert.equal(tr.trains.filter((t) => t.kind === 'freight').length, 6);
  assert.equal(tr.trains.filter((t) => t.kind === 'passenger').length, 4);
  const odoAt = tr.trains.map((t) => t.odo);
  const pose = {};
  const r = {};
  let floorCars = 0;
  for (let sec = 1; sec <= 20 * 60; sec++) {
    tr.step(1);
    // nakładanie: przedziały ciał składów na każdej krawędzi
    const iv = new Map();
    for (const t of tr.trains) {
      let remain = t.length;
      let k = t.path.length - 1;
      let hi = t.d;
      while (remain > 0 && k >= 0) {
        const id = t.path[k];
        const lo = Math.max(0, hi - remain);
        if (!iv.has(id)) iv.set(id, []);
        iv.get(id).push([lo, hi, t.name]);
        remain -= hi - lo;
        k--;
        if (k >= 0) hi = E[t.path[k]].len;
      }
    }
    for (const [id, list] of iv) {
      list.sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < list.length; i++) assert.ok(list[i][0] >= list[i - 1][1] - 1, `s ${sec}: ${list[i - 1][2]} i ${list[i][2]} na sobie na ${E[id].name}`);
    }
    if (sec % 120 === 0) {
      tr.trains.forEach((t, i) => {
        assert.ok(t.odo > odoAt[i] + 1000, `${t.name} stoi od 2 minut na ${E[t.edge].name} (${t.d.toFixed(0)})`);
        odoAt[i] = t.odo;
      });
    }
    if (sec % 15 === 0) {
      for (const t of tr.trains) {
        for (let c = 0; c < t.cars.length; c++) {
          tr.carPose(t, c, pose);
          assert.ok(Number.isFinite(pose.x + pose.h + pose.z + pose.ux + pose.uh + pose.uz + pose.nx), `${t.name}: NaN w pozie`);
          const kind = E[pose.edge].kind;
          if (kind === 'floor') {
            // wagon na estakadzie habitatu: dach od podłogi (+v), bok ku kamerze
            yardToArc(pose.x, pose.z, r);
            const len = Math.hypot(pose.x, pose.z + YARD_R0);
            const rx = pose.x / len;
            const rz = (pose.z + YARD_R0) / len;
            assert.ok(pose.ux * rx + pose.uz * rz > 0.99, `${t.name}: wagon na estakadzie nie stoi kołami ku podłodze`);
            floorCars++;
          } else if (kind === 'main' && Math.abs(pose.h - KOLEJ.hTruss - 36) < 2) {
            assert.ok(pose.uh > 0.99, `${t.name}: wagon na kratownicy nie stoi dachem ku kamerze`);
          }
        }
      }
    }
  }
  assert.ok(floorCars > 50, 'skład nie jeździ po habitacie');
  const st = tr.stats();
  for (const h of tr.habitat) assert.ok(h.boardedTotal > 1000 && h.arrivedHome > 500, `${h.id}: wsiadło ${h.boardedTotal}, wróciło ${h.arrivedHome}`);
  assert.ok(st.shipped > 5000, `promy zabrały ${st.shipped} ludzi`);
  assert.ok(st.cargo.delivered + st.cargo.exported > 20, `ładunek: dowiezione ${st.cargo.delivered}, eksport ${st.cargo.exported}`);
  assert.ok(st.cargo.produced > 30 && st.cargo.consumed > 30);
  assert.deepEqual(tr.audit(), { people: 0, cargo: 0 });
});

test('kolej: ruch powtarzalny (ten sam stan po tym samym czasie)', () => {
  const a = createRailTraffic(net, {});
  const b = createRailTraffic(net, {});
  for (let i = 0; i < 300; i++) { a.step(0.5); b.step(0.5); }
  assert.deepEqual(a.trains.map((t) => [t.edge, t.d.toFixed(6), t.v.toFixed(6)]), b.trains.map((t) => [t.edge, t.d.toFixed(6), t.v.toFixed(6)]));
  assert.deepEqual(a.stats(), b.stats());
});

test('kolej: bryły magistrali i habitatu bez NaN, w rozsądnej liczbie', () => {
  const nanIn = (sc) => {
    let n = 0;
    for (const set of Object.values(sc.sets)) for (const arr of Object.values(set)) for (const v of arr) if (!Number.isFinite(v)) n++;
    for (const p of sc.plates) for (const q of p.points) if (!Number.isFinite(q[0] + q[1])) n++;
    return n;
  };
  const main = buildRailMainScene(net, style);
  const hab = buildRailHabitatScene(net, style, { pylons, names: [] });
  assert.equal(nanIn(main), 0);
  assert.equal(nanIn(hab), 0);
  assert.ok(main.instances > 5000 && main.instances < 30000, `magistrala: ${main.instances}`);
  assert.ok(hab.instances > 500 && hab.instances < 6000, `habitat: ${hab.instances}`);
});

test('kolej: jedna dzielnica osobno (dworzec) — pylony kolei habitatu spoza dzielnicy, ruch działa', async () => {
  const plugin = (await import('../dema/ring-dzielnice/dworzec/index.js')).default;
  const lay = (await plugin.build({ style })).layout;
  const one = composeRing([{ id: 'dworzec', name: 'dworzec', layout: lay, S: 0 }]);
  const lattice = pylonPlan({ sMin: one.merged.sMin, sMax: one.merged.sMax });
  const hab = planHabitatLine({ merged: one.merged, railStops: one.merged.railStops, pylons: lattice });
  assert.ok(hab && hab.extra.length === 2, 'kolej habitatu jednej dzielnicy: oba pylony spoza dzielnicy');
  const n1 = buildRailNetwork({ merged: one.merged, railStops: one.merged.railStops, pylons: lattice });
  const tr = createRailTraffic(n1, {});
  for (let i = 0; i < 600; i++) tr.step(1);
  assert.ok(tr.habitat.every((h) => h.boardedTotal > 0), 'ludzie nie wsiadają');
  assert.deepEqual(tr.audit(), { people: 0, cargo: 0 });
});
