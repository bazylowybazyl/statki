// Stelaże suchego doku floty (propozycja 2026-11-22, druga wersja; `dema/stocznia-ringu/fleetRacks.js`): kilka
// stelaży obok siebie (jodełki pancerników ze szkicu użytkownika, kolumny nosicieli, kołyska Atlasa), parkowanie
// wózkami po stelażu, wyrzut całych stelaży przez otwarte plecy doku i zwolnienie okrętów dopiero za wrotami.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FLEET_CLASSES, FLEET_RACK, arrivalPose, buildFleetRacks, createFleetDock, ridePose, verifyFleetRacks
} from '../dema/stocznia-ringu/fleetRacks.js';
import { FLEET_DUTY, polyDist, polysOverlap, verifyDutyLaunch } from '../dema/stocznia-ringu/fleetDuty.js';
import { trafficHullRenderSize } from '../src/data/trafficHulls.js';
import { K7_ATLAS } from '../src/3d/haloRing/haloPortK7Layout.js';
import { YARD_R0, YARD_RING, buildYardRingLayout, pointInConvex, yardLintelPost, yardToArc } from '../dema/stocznia-ringu/layout.js';
import { buildBasinScene } from '../dema/stocznia-ringu/scene.js';
import { dockFloorPolys, fleetDockMatrices } from '../dema/stocznia-ringu/sceneRacks.js';
import { PB_MAX_GROUPS, PB_STRIDE } from '../src/3d/portBuildings/portBuildingScene.js';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';

const R = buildFleetRacks();
const HALF_PI = Math.PI / 2;

test('wymiary kadłubów z rejestru ruchu v2 (Atlas — K-7)', () => {
  for (const C of Object.values(FLEET_CLASSES)) {
    if (C.id === 'atlas') {
      assert.equal(C.len, K7_ATLAS.w);
      assert.equal(C.beam, K7_ATLAS.h);
      continue;
    }
    const z = trafficHullRenderSize(C.hullId);
    assert.equal(C.len, z.w, C.id);
    assert.equal(C.beam, z.h, C.id);
  }
});

test('kilka stelaży obok siebie: dwie jodełki po trzy pary pancerników (szkic), kolumny nosicieli, Atlas w osi', () => {
  assert.ok(R.racks.length >= 3, 'kilka stelaży');
  const chev = R.racks.filter((r) => r.type === 'chevron');
  assert.ok(chev.length >= 2, 'co najmniej dwie jodełki');
  for (const r of chev) {
    assert.equal(r.lines.length, 3);
    assert.ok(r.lines.every((ln) => ln.C.id === 'battleship' && ln.n === 1), `${r.id}: pary pancerników`);
    // ramiona jednej strony równoległe, odstęp węzłów z szerokości kadłubów
    const sn = Math.sin(FLEET_RACK.angle);
    for (let k = 1; k < r.lines.length; k++) {
      const a = r.lines[k - 1];
      const b = r.lines[k];
      assert.ok((b.y0 - a.y0) * sn + 1e-6 >= (a.C.beam + b.C.beam) / 2 + FLEET_RACK.gap, `${r.id}: węzły ${k} i ${k + 1}`);
    }
    for (const s of r.slots) {
      assert.ok(Math.abs(Math.abs(Math.atan2(s.arm.dir[0], s.arm.dir[1])) - FLEET_RACK.angle) < 1e-9, `${s.id}: ramię pod θ`);
      assert.ok(Math.abs(s.h - Math.atan2(s.arm.dir[1], s.arm.dir[0])) < 1e-9, `${s.id}: dziób ku wrotom`);
    }
  }
  const atlas = R.racks.find((r) => r.home);
  assert.ok(atlas && Math.abs(atlas.x) < 1, 'Atlas w osi wylotu na drogę');
  assert.ok(R.slots.some((s) => s.cls === 'carrier'), 'nosiciele na stelażach');
  // stelaże stoją ciasno (bez pustych pasów wyrzutu w doku)
  const xs = R.racks.map((r) => [r.x - r.halfW, r.x + r.halfW]).sort((p, q) => p[0] - q[0]);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i][0] - xs[i - 1][1] <= FLEET_RACK.rackGap + 1, 'odstęp ram sąsiednich stelaży');
});

test('dok nie rośnie: pole siłowe w miejscu dawnej ściany tylnej, stelaże w doku poniżej hali przyjęć', () => {
  const B = YARD_RING.basin;
  const oldBack = YARD_RING.innerT + YARD_RING.roadW + B.front + B.lane + B.slip + B.back;
  assert.equal(R.v.out, oldBack, 'lico zewnętrzne pasa pola = dawna ściana tylna');
  for (const r of R.racks) assert.ok(r.yTop >= R.hall.y1 - 0.5, `${r.id}: pod halą`);
  assert.deepEqual(R.problems, []);
});

test('układ i ruch: bez nachodzenia, parkowanie wolne, wyrzut bez spotkań, pola siłowego, emiterów, cudzych stelaży i płomieni', () => {
  assert.deepEqual(verifyFleetRacks(R), []);
});

test('parametry wyrzutu z zapasem: krok w każdą stronę też przechodzi', () => {
  const steps = { innerDelay: 0.5, igniteArm: 0.5, igniteBig: 0.5, push: 40, waveDelay: 0.5, extendV: 60, sideShift: 40, hold: 0.5 };
  for (const [key, d] of Object.entries(steps)) {
    for (const sg of [-1, 1]) {
      const cfg = { ...FLEET_RACK, [key]: FLEET_RACK[key] + sg * d };
      assert.deepEqual(verifyFleetRacks(buildFleetRacks({ cfg })), [], `${key} ${sg > 0 ? '+' : '−'}${d}`);
    }
  }
});

test('parkowanie: kołyska głowicy → kręgosłup → obrotnica (stop, obrót o θ) → ramię; kolumna prosto w dół', () => {
  const chev = R.racks.find((r) => r.type === 'chevron');
  for (const s of chev.slots) {
    const ride = R.rideOf(s);
    const turns = ride.phases.filter((p) => p.kind === 1);
    assert.equal(turns.length, 1, `${s.id}: jeden obrót`);
    assert.ok(Math.abs(Math.abs(turns[0].dh) - FLEET_RACK.angle) < 1e-6, `${s.id}: obrót o θ`);
    assert.ok(Math.abs(turns[0].x - chev.x) < 1e-6 && Math.abs(turns[0].y - chev.lines[s.line].y0) < 1e-6, `${s.id}: obrotnica w węźle`);
    const end = ridePose(ride, ride.T, {});
    assert.ok(Math.hypot(end.x - s.x, end.y - s.y) < 0.5 && Math.abs(end.h - s.h) < 1e-6, `${s.id}: staje na stanowisku`);
  }
  for (const s of R.slots.filter((q) => q.kind === 'col')) {
    assert.equal(R.rideOf(s).phases.filter((p) => p.kind === 1).length, 0, `${s.id}: bez obrotu`);
    const c = R.cradle(s);
    assert.ok(c.y < R.hall.y1 && Math.abs(c.x - s.x) < 1e-6, `${s.id}: kołyska w hali nad kolumną`);
  }
});

test('wyrzut: stelaże przypięte do doku (wysuw i powrót), fala 1 naraz z rozsuwem nosicieli za plecami doku, jodełki po fali 1, pole wraca na końcu', () => {
  const TL = R.timeline;
  const [w1, w2] = TL.waves;
  assert.deepEqual([...w1.ids].sort(), ['A', 'NL', 'NP'], 'fala 1: stelaż środkowy i dwa boczne (większe kadłuby)');
  assert.deepEqual([...w2.ids].sort(), ['PL', 'PP'], 'fala 2: jodełki pancerników');
  // fala 1: wszystkie okręty naraz
  const rel1 = R.slots.filter((s) => w1.ids.includes(s.rack.id)).map((s) => s.flight.tRel);
  assert.ok(Math.max(...rel1) - Math.min(...rel1) < 1e-9, 'fala 1 startuje naraz');
  // jodełki: wysuw po zwolnieniu fali 1, pancerniki startują, gdy stelaże fali 1 już wracają
  for (const r of R.racks.filter((q) => w2.ids.includes(q.id))) assert.ok(r.launch.t0 > w1.release, `${r.id}: wysuw po zwolnieniu fali 1`);
  for (const s of R.slots.filter((q) => w2.ids.includes(q.rack.id))) assert.ok(s.flight.tRel >= w1.back0, `${s.id}: start, gdy fala 1 wraca`);
  // pancernik leci wzdłuż swojego ramienia (ramiona jednej strony równoległe — osobne tory)
  for (const s of R.slots.filter((q) => q.kind === 'arm')) assert.ok(Math.abs(s.flight.hT - s.h) < 1e-12, `${s.id}: kurs ramienia`);
  const o = {};
  for (const r of R.racks) {
    // przypięty: rama zawsze prosto, przy pełnym wysuwie tył zostaje w doku, przed zamknięciem wrót stelaż jest na miejscu
    for (let t = 0; t <= TL.end; t += 0.25) {
      R.rackPose(r, t, o);
      assert.equal(o.h, HALF_PI, `${r.id}: rama prosto`);
      assert.ok(o.s >= -1e-9 && o.s <= r.launch.E + 1e-9, `${r.id}: wysuw w granicach`);
    }
    for (const x of [r.x - r.halfW, r.x, r.x + r.halfW]) assert.ok(r.yTop + r.launch.E <= R.doorInnerY(x) - FLEET_RACK.attach + 1e-6, `${r.id}: tył w doku`);
    R.rackPose(r, TL.closeStart, o);
    assert.ok(Math.abs(o.y - r.yc) < 1e-6, `${r.id}: wrócił przed zamknięciem wrót`);
  }
  // nosiciele: dolna para rozsuwa się dopiero za wrotami — tyle, żeby górna miała wolny tor prosto
  const shifted = R.slots.filter((q) => q.shift);
  assert.equal(shifted.length, 4, 'dolne pary obu stelaży nosicieli');
  for (const s of shifted) {
    R.sledPose(s, s.rack.launch.t0 + s.shift.tStart, o);
    assert.ok(o.y - s.len / 2 >= R.doorOuterY(o.x) + FLEET_RACK.sideClear - 1, `${s.id}: rozsuw za wrotami`);
    const up = R.slots.find((q) => q.col === s.col && q !== s);
    R.sledPose(s, s.flight.tRel, o);
    assert.ok(Math.abs(o.x - up.x) >= (s.beam + up.beam) / 2 + 30, `${s.id}: tor górnego wolny`);
    assert.ok(Math.sign(o.x - s.x) === s.side, `${s.id}: na swój bok`);
  }
  for (const s of R.slots) {
    // silnik nie hamuje: prędkość po zwolnieniu nie maleje
    const F = s.flight;
    let prev = 0;
    for (let k = 1; k < F.xs.length; k++) {
      const v = Math.hypot(F.xs[k] - F.xs[k - 1], F.ys[k] - F.ys[k - 1]) / FLEET_RACK.dt;
      if (k > 1) assert.ok(v >= prev - 1e-6, `${s.id}: prędkość spada w kroku ${k}`);
      prev = v;
    }
  }
  // pole siłowe: schowane w czasie fal, wraca po powrocie stelaży i odlocie okrętów z zasięgu zasłony
  assert.equal(R.doorU(0), 1);
  assert.ok(TL.closeStart >= TL.backAll && TL.closeStart >= TL.shipsClear);
  assert.equal(R.doorU(TL.end), 0);
});

// --- 3D w demach portu i ringu: układ basenu, bryły z grupami ruchomymi, przebieg doku (alarm i przylot)

const LY = buildYardRingLayout();
const transform = (e, x, z) => [e[0] * x + e[8] * z + e[12], e[2] * x + e[10] * z + e[14]];

test('układ portu: stojące pole siłowe to bryły, stanowiska na stelażach, dom Atlasa na kołysce A, bez pasa MEGA za dokiem', () => {
  const B = LY.basin;
  const F = B.racks.frame;
  assert.equal(B.rackBerths.length, B.racks.slots.length);
  const doors = LY.solids.filter((s) => s.tag === 'door');
  assert.equal(doors.length, 2);
  for (const d of B.doors) {
    const P = B.racks.doors.pose(d.leaf, 0);
    d.solid.points.forEach(([x, z], i) => {
      const q = F.at(P.poly[i][0], P.poly[i][1]);
      assert.ok(Math.hypot(q[0] - x, q[1] - z) < 1e-6, `${d.id}: wierzchołek ${i}`);
    });
  }
  // stanowiska stelaży: środek kadłuba w doku (nie w bryłach), klasa portu z klasy okrętu
  const CLS = { battleship: 'l', carrier: 'carrier', atlas: 'capital' };
  B.racks.slots.forEach((sl, i) => {
    const b = B.rackBerths[i];
    assert.equal(b.cls, CLS[sl.cls], b.id);
    for (const q of LY.solids) assert.ok(!pointInConvex(q.points, b.x, b.z), `${b.id} w bryle ${q.id}`);
  });
  assert.equal(LY.home.kind, 'rack');
  assert.equal(LY.home.berth.slot, 'A');
  assert.ok(!LY.berths.some((b) => b.id === 'B-MG1'), 'pas MEGA za dokiem ustąpił wrotom');
  // dno doku: wypukłe plastry od lica belki przy drodze do lica zewnętrznego wrót
  const polys = dockFloorPolys(B.racks);
  assert.ok(polys.length >= 8);
  for (const pts of polys) for (const [x, z] of pts) assert.ok(Number.isFinite(x) && Number.isFinite(z));
});

test('bryły basenu: grupy ruchome w limicie budowli, bez NaN; macierze w spoczynku jednostkowe, w ruchu sztywne', () => {
  const S = buildBasinScene(LY, resolvePortBuildingStyle('earth'));
  const rig = S.rig.fleet;
  const R = LY.basin.racks;
  assert.equal(rig.doors.length, 2);
  assert.equal(rig.racks.length, R.racks.length);
  assert.equal(rig.sleds.length, R.slots.length);
  assert.ok(rig.groups + 1 <= PB_MAX_GROUPS, `grup ${rig.groups}`);
  let maxGroup = 0;
  for (const set of Object.values(S.sets)) {
    for (const arr of Object.values(set)) {
      for (let i = 0; i < arr.length; i++) assert.ok(Number.isFinite(arr[i]), 'NaN w instancjach');
      for (let i = 12; i < arr.length; i += PB_STRIDE) maxGroup = Math.max(maxGroup, arr[i]);
    }
  }
  assert.equal(maxGroup, rig.groups, 'każda grupa ma bryły');
  const G = Array.from({ length: PB_MAX_GROUPS }, () => ({ elements: new Float64Array(16) }));
  const dock = createFleetDock(R, { empty: ['A'] });
  fleetDockMatrices(G, rig, dock);
  const ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  assert.equal(rig.teles.length, 4, 'poprzecznice pod dolnymi nosicielami');
  for (const g of [...rig.doors, ...rig.racks, ...rig.sleds, ...rig.teles].map((q) => q.group)) {
    G[g].elements.forEach((v, i) => assert.ok(Math.abs(v - ident[i]) < 1e-6, `grupa ${g}: spoczynek ≠ jednostkowa (${i})`));
  }
  dock.alarm();
  dock.step(dock.T.launch0 + 17);
  fleetDockMatrices(G, rig, dock);
  const F = R.frame;
  // stelaż: środek ze spoczynku trafia w środek z przebiegu
  for (const rr of rig.racks) {
    const p = dock.rackPose(rr.rack, {});
    const [x, z] = transform(G[rr.group].elements, ...F.at(rr.rack.x, rr.rack.yc));
    const q = F.at(p.x, p.y);
    assert.ok(Math.hypot(x - q[0], z - q[1]) < 1e-6, `stelaż ${rr.rack.id}`);
  }
  // pole schowane: emiter stoi, koniec zasłony z pozy stojącej trafia w pozę schowaną (skala ku emiterowi)
  for (const d of rig.doors) {
    const e = G[d.group].elements;
    const pin = F.at(...d.leaf.pin);
    const [px, pz] = transform(e, ...pin);
    assert.ok(Math.hypot(px - pin[0], pz - pin[1]) < 1e-6, 'emiter');
    const c0 = R.doors.pose(d.leaf, 0).poly[1];
    const c1 = R.doors.pose(d.leaf, 1).poly[1];
    const [tx, tz] = transform(e, ...F.at(c0[0], c0[1]));
    const q = F.at(c1[0], c1[1]);
    assert.ok(Math.hypot(tx - q[0], tz - q[1]) < 1e-6, 'koniec zasłony');
  }
});

test('przebieg doku: przylot na najgłębsze wolne stanowisko, alarm do pustego doku z polem siłowym z powrotem', () => {
  const dock = createFleetDock(buildFleetRacks(), { empty: ['PP-3P', 'NL1-1', 'NL1-2', 'NL2-1'] });
  // kolumna zapełnia się od wrót: najpierw dolne NL1-2, wolne górne NL2-1 dopiero potem
  const s1 = dock.park('carrier');
  assert.equal(s1.id, 'NL1-2');
  assert.equal(dock.park('battleship'), null, 'jeden przylot naraz');
  const P = dock.S.parking.plan;
  const o = {};
  for (let t = 0; t < P.T; t += 0.5) {
    arrivalPose(P, t, o);
    assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.h), `poza przylotu t=${t}`);
  }
  dock.step(P.T + 0.01);
  assert.ok(dock.S.occ.has('NL1-2') && !dock.S.parking, 'okręt na stanowisku');
  dock.shipPose(s1, o);
  assert.ok(Math.hypot(o.x - s1.x, o.y - s1.y) < 0.5);
  assert.equal(dock.park('carrier').id, 'NL1-1');
  dock.reset();
  // alarm: pole schowane przed pierwszą falą, na końcu wszystkie okręty odleciały, stelaże wróciły, pole stoi
  dock.alarm();
  dock.step(dock.T.launch0 - 0.01);
  assert.ok(Math.abs(dock.doorU() - 1) < 1e-9 && dock.tau < 0);
  dock.step(dock.T.end);
  assert.ok(dock.done);
  for (const s of dock.R.slots) assert.equal(dock.shipPose(s, o), false, `${s.id} wciąż w kadrze`);
  for (const r of dock.R.racks) assert.ok(Math.abs(dock.rackPose(r, {}).y - r.yc) < 1e-6, `stelaż ${r.id} nie wrócił`);
  assert.equal(dock.doorU(), 0, 'pole stoi');
});

// --- RZĄD DYŻURNY (fleetDuty.js; decyzja użytkownika 2026-11-23): wnęki skośne od strony drogi, dziobem ku wjazdowi
// K-7; na sygnał alarmu fregaty i niszczyciele wylatują drogą ringu przez pas wyjazdu K-7

const shrink = (P, k = 0.995) => {
  const c = P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length], [0, 0]);
  return P.map(([x, z]) => [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k]);
};
const shipCorners = (b, pad) => {
  const c = Math.cos(b.heading);
  const s = Math.sin(b.heading);
  const hl = b.len / 2 + pad;
  const hw = b.beam / 2 + pad;
  return [[hl, hw], [-hl, hw], [-hl, -hw], [hl, -hw]].map(([a, q]) => [b.x + c * a - s * q, b.z + s * a + c * q]);
};

test('rząd dyżurny: 18 fregat i 8 niszczycieli w wnękach skośnych od strony drogi, dziobem ku wjazdowi K-7; od hali gładko', () => {
  const D = LY.basin.duty;
  const V = LY.v;
  assert.deepEqual(D.problems, []);
  const cnt = { frigate: 0, destroyer: 0 };
  for (const b of D.berths) cnt[b.fleetCls]++;
  assert.ok(cnt.frigate >= 18 && cnt.destroyer >= 8, `fregat ${cnt.frigate}, niszczycieli ${cnt.destroyer}`);
  assert.equal(LY.basin.dutyBerths.length, D.berths.length);
  for (const p of D.pits) {
    const b = p.berth;
    // dziób ku −s (wjazd K-7) i ku drodze, oś pod kątem `angle` do lica
    const ph = b.s / YARD_R0;
    const t = [Math.cos(ph), -Math.sin(ph)];
    const n = [Math.sin(ph), Math.cos(ph)];
    const u = [Math.cos(b.heading), Math.sin(b.heading)];
    const ut = u[0] * t[0] + u[1] * t[1];
    const un = u[0] * n[0] + u[1] * n[1];
    assert.ok(ut < 0 && un < 0, `${b.id}: dziób ku wjazdowi i drodze`);
    assert.ok(Math.abs(Math.atan2(-un, -ut) - FLEET_DUTY.angle) < 0.01, `${b.id}: kąt osi do lica`);
    // wylot na licu drogi, ściana tylna przed licem od strony hali
    for (const q of p.poly.slice(0, 2)) assert.ok(Math.abs(yardToArc(q[0], q[1], {}).v - V.outer0) < 1, `${b.id}: wylot na licu drogi`);
    for (const q of p.poly) assert.ok(yardToArc(q[0], q[1], {}).v <= LY.basin.front1 - 100, `${b.id}: wnęka sięga lica od strony hali`);
    // kadłub cały w wnęce, pod licem drogi (najbliższy narożnik `noseIn` w głąb), z luzem 30 j. od brył pasa
    for (const q of shipCorners(b, 0)) {
      assert.ok(pointInConvex(p.poly, q[0], q[1]), `${b.id}: kadłub poza wnęką`);
      assert.ok(yardToArc(q[0], q[1], {}).v >= V.outer0 + FLEET_DUTY.noseIn - 1, `${b.id}: kadłub wystaje ku drodze`);
    }
    for (const q of shipCorners(b, 30)) for (const pc of D.pieces) assert.ok(!pointInConvex(pc.poly, q[0], q[1]), `${b.id}: luz 30 j. w bryle pasa`);
  }
  for (let i = 0; i < D.pits.length; i++) {
    for (let j = i + 1; j < D.pits.length; j++) assert.ok(!polysOverlap(shrink(D.pits[i].poly), shrink(D.pits[j].poly)), `wnęki ${D.pits[i].id} i ${D.pits[j].id}`);
  }
  // słupy nadproży (wjazd K-7 od strony drogi, wylot doku) nie stoją nad wnękami
  const g = LY.gate.lintelIn;
  const m = LY.basin.lintel;
  const posts = [yardLintelPost(g.s1, g.v, g.wid), yardLintelPost(m.s0, m.v, m.wid), yardLintelPost(m.s1, m.v, m.wid)];
  for (const k of posts) for (const p of D.pits) assert.ok(polyDist(k, p.poly) >= FLEET_DUTY.keepPad - 1, `słup nadproża nad wnęką ${p.id}`);
  // bryły pasa: kolizje = korpusy, wnęki poza nimi
  for (const pc of D.pieces) {
    assert.ok(LY.solids.includes(pc.solid), 'bryła pasa w kolizjach');
    for (const p of D.pits) assert.ok(!polysOverlap(shrink(p.poly), shrink(pc.poly)), `wnęka ${p.id} w bryle pasa`);
  }
});

test('rząd dyżurny: na sygnał alarmu wylot drogą przez pas wyjazdu K-7 — bez spotkań, brył, pola siłowego, stelaży i płomieni', () => {
  const dock = createFleetDock(LY.basin.racks, { duty: LY.basin.duty });
  assert.deepEqual(verifyDutyLaunch(dock, LY.solids), []);
  const P = dock.dutyPlan;
  const T = dock.T;
  assert.equal(P.ships.length, LY.basin.dutyBerths.length);
  // od razu na sygnał, kolejno od wjazdu w każdej części rzędu
  assert.ok(P.times.first <= 1, `pierwszy start po ${P.times.first} s`);
  for (const side of ['L', 'P']) {
    const list = P.ships.filter((s) => s.side === side).sort((a, b) => a.index - b.index);
    for (let i = 1; i < list.length; i++) assert.ok(list[i].start >= list[i - 1].start - 1e-9, `${list[i].id}: rusza przed bliższym wjazdu`);
  }
  // ruszają pierwsze (zanim stelaże fali 1 ruszą z wysuwem); przebieg doku trwa, aż ostatni dyżurny zniknie
  assert.ok(P.times.first < T.launch0, `pierwszy start ${P.times.first.toFixed(1)} s, wysuw stelaży ${T.launch0.toFixed(1)} s`);
  assert.ok(T.end >= P.times.end, 'koniec przebiegu przed zniknięciem ostatniego dyżurnego');
  // przez pas wyjazdu: w gardzieli wjazdu (połowa głębokości rzędu zewnętrznego) cały kadłub w pasie wyjazdu
  const g = LY.gate;
  const vMid = (LY.v.outer0 + LY.v.outer1) / 2;
  const F = dock.R.frame;
  for (const s of P.ships) {
    const pts = s.path.pts;
    let hit = null;
    for (let i = 1; i < pts.length; i++) {
      const a = yardToArc(...F.at(pts[i][0], pts[i][1]), {});
      if (a.v >= vMid) { hit = a; break; }
    }
    assert.ok(hit, `${s.id}: tor nie wychodzi przez wjazd`);
    const k = (YARD_R0 + vMid) / YARD_R0;
    const half = (s.beam / 2 + 100) / k;
    assert.ok(hit.s - half > g.s0 && hit.s + half < g.island.s0, `${s.id}: w gardzieli poza pasem wyjazdu (s ${Math.round(hit.s)})`);
  }
  // przebieg: przed alarmem wszyscy w wnękach, po końcu nikogo; od nowa — z powrotem w wnękach
  const o = {};
  for (const s of dock.duty) {
    assert.ok(dock.dutyPose(s, o) && o.phase === 'park', `${s.id}: przed alarmem w wnęce`);
    assert.ok(Math.hypot(o.x - s.x, o.y - s.y) < 1e-6);
  }
  dock.alarm();
  dock.step(T.end);
  for (const s of dock.duty) assert.equal(dock.dutyPose(s, o), false, `${s.id} wciąż w kadrze`);
  dock.reset();
  assert.equal(dock.dutyCounts().park, dock.duty.length);
});

test('rząd dyżurny: parametry wylotu z zapasem — krok w każdą stronę też przechodzi', () => {
  const steps = { rankOff: 40, trackOff: 40, turnRank: 100, turnGate: 100, veer: 0.035, rankV: 60, lat: 0.15, pitV: 30, react: 0.3, pad: 20 };
  for (const [key, d] of Object.entries(steps)) {
    for (const sg of [-1, 1]) {
      const dutyCfg = { ...FLEET_DUTY, [key]: FLEET_DUTY[key] + sg * d };
      const dock = createFleetDock(LY.basin.racks, { duty: LY.basin.duty, dutyCfg });
      assert.deepEqual(verifyDutyLaunch(dock, LY.solids, { dt: 0.1 }), [], `${key} ${sg > 0 ? '+' : '−'}${d}`);
    }
  }
});

test('bryły rzędu dyżurnego w budowli basenu: wnęki ze światłami startowymi na kanale alarmu', () => {
  const S = buildBasinScene(LY, resolvePortBuildingStyle('earth'));
  assert.equal(S.rig.duty.pits, LY.basin.dutyBerths.length);
  assert.ok(S.rig.duty.lamps >= LY.basin.dutyBerths.length * 8, `lamp ${S.rig.duty.lamps}`);
});
