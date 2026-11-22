// Dzielnica ringu „huta” (dema/ring-dzielnice/huta) z KOMPLEKSEM HUTY (runda 3, etap 2): testy wspólne dzielnic oraz
// własne — bryły kolizji kompleksu w płaszczyźnie lotu (Atlas nie wleci w kocioł, magazyny, komin, estakadę, stanowisko),
// kompleks za rzędem zewnętrznym w wycinku i pod autostradą, statek rudy od strony kosmosu z wolnym korytarzem, zatoki
// ciężarówek pod posadzkami składów (dojazd przez bramę w rzędzie, liczony — K-W zamknięty podnośnikiem), przystanek kolei,
// towary z ekonomii, bryły wtyczki bez NaN. Na końcu dawny zakład „widoczny proces” (moduły `uklad.js`, `proces.js` zostają):
// bilans materiału i powtarzalność.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';
import { RESOURCES } from '../src/data/resources.js';
import { hullFootprint } from '../src/game/traffic/dockLayout.js';
import { RING_V, pointInConvex, yardToArc } from '../dema/ring-dzielnice/kit/uklad.js';
import plugin from '../dema/ring-dzielnice/huta/index.js';
import { HUTA_DZIELNICA, TRUCK, buildHutaDistrictLayout, truckAccess } from '../dema/ring-dzielnice/huta/dzielnica.js';
import { complexSolids } from '../dema/ring-dzielnice/huta/kompleks/kolizje.js';
import { KOMPLEKS, MAGAZYN, OBRYS } from '../dema/ring-dzielnice/huta/kompleks/uklad.js';
import { KOMIN } from '../dema/ring-dzielnice/huta/kompleks/komin.js';
import { issueShaft } from '../dema/ring-dzielnice/huta/kompleks/magazynBryly.js';
import { buildHutaLayout } from '../dema/ring-dzielnice/huta/uklad.js';
import { TUNE, createHutaProcess } from '../dema/ring-dzielnice/huta/proces.js';
import { atlas, districtProbe, rect, registerDistrictTests } from './helpers/ringDzielnica.mjs';

const built = plugin.build({ style: resolvePortBuildingStyle('earth') });
const L = built.layout;
const Hd = L.huta;
const DX = Hd.DX;
registerDistrictTests(test, assert, L);
const P = districtProbe(L);

test('huta: kompleks stoi za rzędem zewnętrznym, wyśrodkowany na osi dzielnicy, bryły kompleksu w strefie HK', () => {
  assert.ok(Math.abs(OBRYS[0] + DX + (OBRYS[2] + DX)) < 1e-9, 'obrys kompleksu na osi dzielnicy');
  const hk = L.solids.filter((s) => s.zone === 'HK');
  assert.equal(hk.length, complexSolids().length);
  const o = {};
  for (const s of hk) for (const [x, z] of s.points) {
    yardToArc(x, z, o);
    assert.ok(o.v > RING_V.outer1 + 1000, `${s.id}: bryła kompleksu przy rzędzie zewnętrznym (v=${o.v.toFixed(0)})`);
  }
  for (const id of ['kocioł z pomostem', 'estakada-z', 'estakada-x', 'stanowisko rudy', 'pirs rudy', 'komin', 'magazyn K', 'magazyn R']) assert.ok(hk.some((s) => s.id === `HUTA ${id}`), `brak bryły ${id}`);
});

test('huta: Atlas nie wleci w kocioł, magazyny K i R, komin, stanowisko rudy (poza w środku i przelot przez obrys)', () => {
  const at = (x, z) => [x + DX, z];
  const cases = [
    ['kocioł', at(KOMPLEKS.XC, KOMPLEKS.ZC), 'kocioł'],
    ['magazyn K', at((MAGAZYN.K.x0 + MAGAZYN.K.x1) / 2, (MAGAZYN.K.rails[0] + MAGAZYN.K.rails[1]) / 2), 'magazyn K'],
    ['magazyn R', at((MAGAZYN.R.x0 + MAGAZYN.R.x1) / 2, (MAGAZYN.R.rails[0] + MAGAZYN.R.rails[1]) / 2), 'magazyn R'],
    ['komin', at(KOMIN.stack.x, KOMIN.stack.z), 'komin'],
    ['stanowisko', at(0, 10700), 'stanowisko']
  ];
  for (const [name, [x, z], want] of cases) {
    for (let a = 0; a < 360; a += 45) {
      const id = P.hit(atlas(x, z, (a * Math.PI) / 180));
      assert.ok(id && id.includes(want), `Atlas w ${name} (kurs ${a}°): ${id}`);
    }
  }
  // przelot wzdłuż osi kotła (z = ZC) od zachodu do wschodu: musi trafić w kocioł, zanim minie jego środek
  let first = null;
  for (let x = -2600; x <= KOMPLEKS.XC; x += 40) {
    const id = P.hit(atlas(x + DX, KOMPLEKS.ZC, 0));
    if (id) { first = { id, x }; break; }
  }
  assert.ok(first && first.x < KOMPLEKS.XC - 600, `przelot przez oś kotła: ${JSON.stringify(first)}`);
  // przelot nad magazynem K od drogi (z rosnące) — zatrzyma się na krawędzi składu
  let hitK = null;
  const xk = (MAGAZYN.K.x0 + MAGAZYN.K.x1) / 2;
  for (let z = RING_V.outer1 + 900; z <= MAGAZYN.K.rails[1]; z += 40) { const id = P.hit(atlas(xk + DX, z, Math.PI / 2)); if (id) { hitK = { id, z }; break; } }
  assert.ok(hitK && hitK.id.includes('magazyn K') && hitK.z < MAGAZYN.K.rails[0], `przelot nad składem K: ${JSON.stringify(hitK)}`);
});

test('huta: statek rudy od strony kosmosu — pole stanowiska i korytarz przylotu wolne, z dala od drogi; rufa przy pirsie pod autostradą', () => {
  const b = L.berths.find((q) => q.kind === 'ore');
  assert.ok(b, 'brak stanowiska rudy');
  const fp = hullFootprint('heavy_freighter');
  assert.ok(fp.length <= b.length + 1 && fp.width <= b.width + 1, 'frachtowiec nie mieści się na stanowisku');
  const lane = Hd.oreLane;
  for (let z = lane.z0 + b.length / 2; z <= lane.z1 - b.length / 2; z += 200) assert.equal(P.hit(rect(b.x, z, b.heading, b.length, b.width)), null, `podejście statku rudy (z=${z})`);
  const o = {};
  for (const [x, z] of lane.points) { yardToArc(x, z, o); assert.ok(o.v > RING_V.outer1 + 3000, 'korytarz statku rudy przy drodze'); assert.ok(Math.abs(o.s) < L.sMax, 'korytarz poza dzielnicą'); }
  yardToArc(b.x, b.z + b.length / 2, o);
  assert.ok(o.v < 14000, `rufa statku przy pirsie nad autostradą (v=${o.v.toFixed(0)})`);
});

test('huta: zatoki ciężarówek pod posadzkami składów — przy szybach wydawania, poziomy, dojazd przez bramę; K-W zamknięty podnośnikiem', () => {
  const acc = truckAccess();
  const byId = Object.fromEntries(acc.lanes.map((q) => [q.id, q]));
  assert.equal(byId['K-W'].ok, false, 'K-W: pas pod posadzką zamyka podnośnik W');
  assert.ok(byId['K-W'].blockedBy.some((t) => t.startsWith('podnośnik K')), JSON.stringify(byId['K-W'].blockedBy));
  for (const id of ['K-E', 'R', 'K-W*']) assert.ok(byId[id].ok, `${id}: brak dojazdu`);
  // zatoki z deklaracji: tylko dostępne, przy szybach stanowisk wydawania
  const bays = L.truckBays;
  assert.equal(bays.length, 2);
  for (const bay of bays) {
    assert.ok(bay.inner && bay.dir === 'out' && RESOURCES[bay.goods], `zatoka ${bay.id}`);
    const lane = acc.lanes.find((q) => q.label === bay.label);
    for (const sh of lane.shafts) assert.ok(lane.x + DX > (sh[0] + DX) - lane.trailer / 2 && Math.abs(lane.z - (sh[1] + sh[3]) / 2) < 1, `${bay.id}: naczepa nie stoi pod szybem`);
    // poziomy: wyrób na dole stołu (spód −394) nad pokładem naczepy, naczepa pod posadzką z zapasem nad kabiną
    assert.ok(lane.bed <= MAGAZYN.floorY + MAGAZYN.stand - MAGAZYN.stol.drop, 'pokład naczepy nad dołem stołu');
    assert.ok(lane.headroom > 100, `${bay.id}: zapas pod posadzką ${lane.headroom}`);
  }
  // szyby z magazynu (te same liczby co bryły)
  assert.deepEqual(byId['K-E'].shafts[0], issueShaft(MAGAZYN.K, 1));
  // trasa: brama WJAZD → ulica za rzędem → winda → pas; przez rząd tylko otworem bramy, na ulicy poza bryłami
  const o = {};
  for (const id of ['K-E', 'R']) {
    const r = byId[id].route;
    for (let i = 1; i < r.length; i++) {
      const [a, b] = [r[i - 1], r[i]];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 25);
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n + DX;
        const z = a[1] + ((b[1] - a[1]) * k) / n;
        yardToArc(x, z, o);
        if (o.v > RING_V.outer0 && o.v < RING_V.outer1) assert.ok(L.openings.some((g) => o.s > g.s0 && o.s < g.s1), `${id}: przez rząd poza bramą (s=${o.s.toFixed(0)})`);
        // ulica na poziomie drogi (przed windą): nic z płaszczyzny lotu nad nią
        if (i <= 3) for (const sld of L.solids) assert.ok(!pointInConvex(sld.points, x, z), `${id}: ulica w bryle ${sld.id}`);
      }
    }
    assert.ok(byId[id].routeLen > 0 && byId[id].routeLen < 20000, `${id}: trasa ${byId[id].routeLen}`);
  }
  assert.ok(TRUCK.drop > 400 && acc.rampLen > 5000, 'zjazd pod posadzkę: winda zamiast rampy');
  assert.equal(L.railStops.length, 1);
  for (const p of [...L.truckBays, ...L.railStops]) assert.ok(RESOURCES[p.goods], `nieznany towar „${p.goods}” (${p.id})`);
  // bramy: wjazd przed składem K, wyjazd za windą (oś ulicy x na v 6 300)
  assert.ok(HUTA_DZIELNICA.gates[0].x < MAGAZYN.K.x0 + DX && HUTA_DZIELNICA.gates[1].x > acc.lift.x + DX, 'bramy po obu stronach składu K');
});

test('huta: wtyczka buduje rzędy i zatoki bez NaN, widoki w limicie, montaż kompleksu tylko w przeglądarce', () => {
  assert.equal(built.buildings.length, 2);
  for (const def of built.buildings) {
    assert.ok(def.scene.instances > 20 && def.scene.instances < 6000, `${def.name}: ${def.scene.instances} instancji`);
    for (const set of Object.values(def.scene.sets)) for (const arr of Object.values(set)) for (const v of arr) assert.ok(Number.isFinite(v), `NaN w ${def.name}`);
    assert.ok(def.scene.lamps.length <= 8, `${def.name}: ${def.scene.lamps.length} lamp`);
  }
  assert.ok(built.views.length <= 6);
  for (const v of built.views) assert.ok(v.frame || (v.at && v.at.every(Number.isFinite)), `widok ${v.name}`);
  assert.equal(built.mount(), null, 'montaż przed prepare');
  assert.equal(typeof built.prepare, 'function');
  // złożenie całego ringu: bryły bez symulacji; ?hutaZywa=1 — na żywo
  const whole = plugin.build({ style: resolvePortBuildingStyle('earth'), whole: true });
  assert.equal(whole.layout.solids.length, L.solids.length);
});

// ---------------------------------------------------------------------------
// Dawny zakład „widoczny proces” (moduły zostają; wtyczka ich nie używa)
test('huta (dawny zakład): bilans materiału — ruda i metal nie rodzą się ani nie znikają', () => {
  const proc = createHutaProcess(buildHutaLayout().huta, { seed: 11, prewarm: 0 });
  for (let i = 0; i < 60 * 180; i++) {
    proc.step(1 / 60);
    if (i % 1800 === 0) { const a = proc.audit(); for (const e of [...a.oreErr, ...a.metalErr]) assert.ok(Math.abs(e) < 1e-6, `bilans w kroku ${i}: ${e}`); }
  }
  const a = proc.audit();
  for (const e of [...a.oreErr, ...a.metalErr]) assert.ok(Math.abs(e) < 1e-6, `bilans na końcu: ${e}`);
  for (let i = 0; i < 5; i++) assert.ok(proc.stock[i] >= 0 && proc.stock[i] <= TUNE.bunkerCap + 1);
});
