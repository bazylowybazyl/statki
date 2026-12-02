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
import { RING_V, pointInConvex, yardPoint, yardTangent, yardToArc } from '../dema/ring-dzielnice/kit/uklad.js';
import { RING_ORDER, chainOffsets, composeRing } from '../dema/ring-dzielnice/kit/zlozenie.js';
import { KOMINY_HUTA_BATERIA } from '../dema/ring-dzielnice/kit/dym.js';
import { k7ConvexOverlap } from '../src/3d/haloRing/haloPortK7Layout.js';
import plugin, { hutaBateriaZAdresu } from '../dema/ring-dzielnice/huta/index.js';
import { HUTA_BATERIA_DOMYSLNIE, HUTA_DZIELNICA, TRUCK, buildHutaDistrictLayout, truckAccess } from '../dema/ring-dzielnice/huta/dzielnica.js';
import { circlePoly, complexSolids } from '../dema/ring-dzielnice/huta/kompleks/kolizje.js';
import * as UB from '../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js';
import { KOMPLEKS, MAGAZYN, OBRYS } from '../dema/ring-dzielnice/huta/kompleks/uklad.js';
import { KOMIN } from '../dema/ring-dzielnice/huta/kompleks/komin.js';
import { issueShaft } from '../dema/ring-dzielnice/huta/kompleks/magazynBryly.js';
import { buildHutaLayout } from '../dema/ring-dzielnice/huta/uklad.js';
import { TUNE, createHutaProcess } from '../dema/ring-dzielnice/huta/proces.js';
import { atlas, districtProbe, rect, registerDistrictTests } from './helpers/ringDzielnica.mjs';

// (etap 4b-b) wariant domyślny wtyczki to bateria — testy kompleksu z jednym kotłem budują go jawnie (`?bateria=0`)
const built = plugin.build({ style: resolvePortBuildingStyle('earth'), params: new URLSearchParams('bateria=0') });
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
  const whole = plugin.build({ style: resolvePortBuildingStyle('earth'), whole: true, params: new URLSearchParams('bateria=0') });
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

// ---------------------------------------------------------------------------
// BATERIA TRZECH PIECÓW — wariant dzielnicy (etap 4b-a; `buildHutaDistrictLayout({ bateria: true })`): kontrakt dzielnic,
// bryły baterii za rzędem, bramy i dojazdy ciężarówek do stanowisk wydawania i kosza złomu, towary trzech metali, statki
// rudy (pas dokowy, okręgi obrotu, dojścia), złożenie całego ringu z baterią. Wariant domyślny (jeden kocioł) bez zmian.
const LB = buildHutaDistrictLayout({ bateria: true });
const HB = LB.huta;
const DXB = UB.DZIELNICA_B.dx;
// (etap 4b-b) wariant DOMYŚLNY wtyczki (bez parametru adresu) = bateria — on przechodzi testy wspólne dzielnic
const builtB = plugin.build({ style: resolvePortBuildingStyle('earth') });
registerDistrictTests(test, assert, { ...builtB.layout, id: 'huta (bateria, wariant domyślny)' });
const PB = districtProbe(LB);
const polyOf = (pts) => pts.map(([x, z]) => ({ x, z }));
/** Odległość punktu od wielokąta wypukłego (0 w środku). */
function distToPoly(pts, x, z) {
  if (pointInConvex(pts, x, z)) return 0;
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % pts.length];
    const ex = bx - ax;
    const ez = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
    d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return d;
}

test('huta (bateria): wariant domyślny to bateria (etap 4b-b, D-1); `?bateria=0` / `{ bateria: false }` — jeden kocioł bez zmian', () => {
  // (etap 4b-b) zmienione oczekiwanie: stała przełączona na baterię (było: false — jeden kocioł domyślnie)
  assert.equal(HUTA_BATERIA_DOMYSLNIE, true);
  const a = buildHutaDistrictLayout({ bateria: false });
  // (pamięć wielokątów sond `poly` dopisywana do brył przez inne testy — poza porównaniem)
  const pick = (q) => JSON.stringify({ solids: q.solids, pits: q.pits, berths: q.berths, truckBays: q.truckBays, railStops: q.railStops, openings: q.openings, huta: q.huta }, (k, v) => (k === 'poly' ? undefined : v));
  assert.equal(pick(a), pick(buildHutaDistrictLayout({ bateria: false })), 'powtarzalnie');
  assert.equal(pick(L), pick(a), 'wtyczka z `?bateria=0` buduje jeden kocioł');
  assert.equal(pick(buildHutaDistrictLayout()), pick(LB), 'układ domyślny = bateria');
  assert.equal(pick(builtB.layout), pick(LB), 'wtyczka bez parametru buduje baterię');
  assert.equal(pick(plugin.build({ style: resolvePortBuildingStyle('earth'), params: new URLSearchParams('bateria=1') }).layout), pick(LB));
  assert.equal(hutaBateriaZAdresu(new URLSearchParams('bateria=0')), false);
  assert.equal(hutaBateriaZAdresu(new URLSearchParams('')), true);
  assert.equal(hutaBateriaZAdresu(null), true);
  assert.equal(a.kominy, undefined, 'jeden kocioł: kominy z katalogu `KOMINY.huta` (H-1)');
  assert.equal(a.huta.bateria, undefined);
  assert.equal(HB.bateria, true);
  assert.equal(builtB.bateria, true);
  assert.equal(built.bateria, undefined);
  assert.equal(LB.kominy, KOMINY_HUTA_BATERIA, 'bateria: trzy kominy w dymie ringu idą z układem (jedna opcja)');
  assert.equal(LB.sMax - LB.sMin, L.sMax - L.sMin, 'ta sama długość dzielnicy — złożenie ringu bez przesunięć');
  // opis w panelu gospodarza: w Node (bez adresu strony) — wariant domyślny
  assert.ok(plugin.sub.startsWith('Bateria trzech pieców'), plugin.sub);
});

test('huta (bateria): wtyczka — rzędy i zatoki bez NaN, widoki w dzielnicy, montaż tylko w przeglądarce', () => {
  assert.equal(builtB.buildings.length, 2);
  for (const def of builtB.buildings) {
    assert.ok(def.scene.instances > 20 && def.scene.instances < 6000, `${def.name}: ${def.scene.instances} instancji`);
    for (const set of Object.values(def.scene.sets)) for (const arr of Object.values(set)) for (const v of arr) assert.ok(Number.isFinite(v), `NaN w ${def.name}`);
    assert.ok(def.scene.lamps.length <= 8, `${def.name}: ${def.scene.lamps.length} lamp`);
  }
  // widoki: najwyżej 6 (gospodarz: 8 klawiszy z „Cała dzielnica” i „Droga”), kadry w dzielnicy (|s| ≤ sHalf + 1 500, v < 15 000 — kadr z marginesem nad pasem dokowym)
  assert.ok(builtB.views.length <= 6 && builtB.views.length >= 5);
  const o = {};
  for (const v of builtB.views) {
    assert.ok(v.frame || (v.at && v.at.every(Number.isFinite) && Number.isFinite(v.heading)), `widok ${v.name}`);
    if (v.frame) for (const [x, z] of v.frame) { yardToArc(x, z, o); assert.ok(Math.abs(o.s) <= LB.sMax + 1500 && o.v < 15000, `${v.name}: kadr poza dzielnicą (s ${o.s.toFixed(0)}, v ${o.v.toFixed(0)})`); }
  }
  // postój Atlasa (widok „Atlas przy pasie dokowym”) wolny od brył
  const av = builtB.views.find((v) => v.at);
  const [ax, az] = yardPoint(av.at[0], av.at[1]);
  assert.equal(PB.hit(atlas(ax, az, av.heading)), null, 'postój Atlasa w bryle');
  assert.equal(builtB.mount(), null, 'montaż przed prepare');
  assert.equal(typeof builtB.prepare, 'function');
  assert.equal(typeof builtB.until, 'function');
  // statki rudy rysuje bateria (proxy) — gospodarz nie stawia statków w dokach rudy
  for (const b of LB.berths.filter((q) => q.kind === 'ore')) assert.equal(builtB.hulls(b), null);
  // złożenie całego ringu: te same bryły (bateria bez symulacji)
  const whole = plugin.build({ style: resolvePortBuildingStyle('earth'), whole: true });
  assert.equal(whole.layout.solids.length, LB.solids.length);
});

test('huta (bateria): zakład bez obrotu za rzędem (x = x kompleksu − 5 260), bryły = batterySolids, obrys z pasem w dzielnicy', () => {
  assert.equal(DXB, -5260);
  const hk = LB.solids.filter((s) => s.zone === 'HK');
  const ref = UB.batterySolids(DXB, 0);
  assert.equal(hk.length, ref.length);
  hk.forEach((s, i) => { assert.equal(s.id, ref[i].id); assert.deepEqual(s.points, ref[i].points); });
  const o = {};
  for (const s of hk) for (const [x, z] of s.points) {
    yardToArc(x, z, o);
    assert.ok(o.v > RING_V.outer1, `${s.id}: bryła baterii w rzędzie (v=${o.v.toFixed(0)})`);
    assert.ok(Math.abs(o.s) <= LB.sMax && o.v < 14000, `${s.id}: poza dzielnicą (s=${o.s.toFixed(0)}, v=${o.v.toFixed(0)})`);
  }
  // obrys zakładu z pasem dokowym: w |s| ≤ 8 200 (narożniki, łuk liczony w s)
  const bx = HB.complexBoxPas;
  for (const x of [bx[0], bx[2]]) for (const z of [bx[1], bx[3]]) { yardToArc(x, z, o); assert.ok(Math.abs(o.s) <= LB.sMax, `obrys z pasem: s=${o.s.toFixed(0)}`); }
  for (const id of ['kocioł K-N z pomostem', 'kocioł K-S z pomostem', 'kocioł K-P z pomostem', 'komin K-N', 'komin K-S', 'komin K-P', 'magazyn K', 'magazyn R', 'stanowisko rudy S-A', 'pirs rudy S-C']) assert.ok(hk.some((s) => s.id === `HUTA ${id}`), `brak bryły ${id}`);
});

test('huta (bateria): Atlas nie wleci w kotły, składy, kominy ani stanowiska rudy', () => {
  const cases = [
    ...UB.KOTLY.map((K) => [`kocioł ${K.id}`, K.x + DXB, K.z, `kocioł ${K.id}`]),
    ['magazyn K', (UB.MAG_K.x0 + UB.MAG_K.x1) / 2 + DXB, (UB.MAG_K.rails[0] + UB.MAG_K.rails[1]) / 2, 'magazyn K'],
    ['magazyn R', (UB.MAG_R.x0 + UB.MAG_R.x1) / 2 + DXB, (UB.MAG_R.rails[0] + UB.MAG_R.rails[1]) / 2, 'magazyn R'],
    ['komin K-S', UB.KOMINY_B[1].stack.x + DXB, UB.KOMINY_B[1].stack.z, 'komin'],
    ...UB.STANOWISKA.map((s) => [`stanowisko ${s.id}`, (s.platform[0] + s.platform[2]) / 2 + DXB, (s.platform[1] + s.platform[3]) / 2, `stanowisko rudy ${s.id}`])
  ];
  for (const [name, x, z, want] of cases) {
    const sol = LB.solids.filter((s) => s.id.includes(want));
    assert.ok(sol.length, `brak bryły ${want}`);
    for (let a = 0; a < 360; a += 45) {
      // Atlas (długi kadłub) przy składzie K sięga też rzędu zewnętrznego — liczy się, że wchodzi w bryłę zakładu
      const sh = atlas(x, z, (a * Math.PI) / 180);
      assert.ok(sol.some((s) => k7ConvexOverlap(sh, s.poly || (s.poly = polyOf(s.points)))), `Atlas w ${name} (kurs ${a}°) poza bryłą`);
    }
  }
});

test('huta (bateria): statki rudy — stanowiska, dojścia dziobem, okręgi obrotu i pas dokowy wolne; węzeł autostrady na granicy dzielnicy', () => {
  const D = HB.oreDock;
  const ore = LB.berths.filter((b) => b.kind === 'ore');
  assert.equal(ore.length, 3);
  const fp = hullFootprint('heavy_freighter');
  for (const b of ore) assert.ok(fp.length <= b.length + 1 && fp.width <= b.width + 1, `${b.id}: frachtowiec nie mieści się`);
  // dojście: statek (kurs −90°, dziobem do ringu) od stanowiska przy pirsie do osi pasa — bez brył (luz 20 j. przy burtach)
  for (const p of D.approaches) {
    for (let z = p.z0 + UB.STATEK.length / 2; z <= p.z1; z += 100) assert.equal(PB.hit(rect(p.x, z, UB.STATEK.heading, UB.STATEK.length, UB.STATEK.width + 40)), null, `dojście ${p.id} (z=${z})`);
  }
  // okręgi obrotu w miejscu: wolne od brył (luz 20 j.), rozłączne, w |s| ≤ sHalf i w z ≤ 14 000 (układ zakładu)
  for (const t of D.turns) {
    const c = polyOf(circlePoly(t.x, t.z, t.r + 20, 48));
    for (const s of LB.solids) assert.ok(!k7ConvexOverlap(c, s.poly || (s.poly = polyOf(s.points))), `okrąg obrotu ${t.id} w ${s.id}`);
    assert.ok(t.pierEndGap > 50, `${t.id}: okrąg przy końcu pirsu ${t.pierEndGap}`);
    assert.ok(t.sMin >= LB.sMin && t.sMax <= LB.sMax, `${t.id}: okrąg poza dzielnicą`);
    assert.ok(t.z + t.r <= UB.PAS.autostrada, `${t.id}: okrąg za z 14 000 układu zakładu`);
    // ZNANY KONFLIKT (raport etapu 4b-a): układ zakładu jest prosty, a łuk v 14 000 (autostrada) zakrzywia się — okrąg
    // obrotu wystaje za niego (S-A ok. 377 j.); test pilnuje liczby, żeby nie urosła po cichu
    assert.ok(Math.abs(t.overHighway - Math.max(0, t.vMax - 14000)) < 1e-9 && t.overHighway < 400, `${t.id}: wystaje ${t.overHighway.toFixed(0)} j.`);
  }
  for (let i = 0; i + 1 < D.turns.length; i++) assert.ok(D.turns[i + 1].x - D.turns[i].x > 2 * D.turns[i].r, 'okręgi obrotu sąsiadów rozłączne');
  // pas dokowy: od węzła (oś pasa na zachodniej granicy s = −sHalf, na łuku autostrady) do osi S-C — bez brył
  assert.ok(Math.abs(D.node.s - LB.sMin) < 1e-6, `węzeł na granicy: s=${D.node.s}`);
  assert.ok(Math.abs(D.node.v - 14000) < 10, `węzeł na łuku autostrady: v=${D.node.v.toFixed(0)}`);
  assert.equal(PB.hit(polyOf(D.lane.points)), null, 'pas dokowy w bryle');
  assert.ok(D.lane.x1 === UB.STANOWISKA[2].dx + DXB && D.lane.xStart === UB.PAS.x0 + DXB);
  assert.ok(D.lane.vMax < 14000, `pas dokowy (od początku z układu do S-C) pod autostradą: v=${D.lane.vMax.toFixed(0)}`);
  // opis miejsca: statek przy pirsie — „ruda”
  const out = {};
  for (const b of ore) { const a = yardToArc(b.x, b.z, {}); assert.ok(LB.locate(b.x, b.z, a, out) && out.place === 'ruda', `opis ${b.id}`); }
});

test('huta (bateria): bramy przez rząd zewnętrzny, ulice na wschód od zakładu, windy; dojazd do każdego stanowiska wydawania policzony', () => {
  const acc = HB.truck;
  const byId = Object.fromEntries(acc.lanes.map((q) => [q.id, q]));
  // (etap 7a, D-10) K-W na kolumnie 2 (dawna propozycja K-W*) — dojazd jest, przejazd pod szybem K-E; propozycji już nie ma
  for (const id of ['K-W', 'K-E', 'R-W', 'R-E', 'Z']) assert.ok(byId[id].ok, `${id}: brak dojazdu ${JSON.stringify(byId[id].blockedBy)}`);
  assert.equal(byId['K-W*'], undefined);
  assert.deepEqual(UB.MAG_K.issue[0], [2, 0]);
  assert.deepEqual(byId['K-W'].passesUnder, ['K-E']);
  assert.ok(acc.lanes.every((q) => !q.proposal));
  // oba stanowiska K przy krawędzi od strony rzędu (wiersz 0); R — wiersz 2 (krawędź od przestrzeni), wejście od wschodu
  for (const id of ['K-W', 'K-E']) assert.equal(byId[id].z, UB.MAG_K.rows[0]);
  for (const id of ['R-W', 'R-E']) assert.equal(byId[id].z, UB.MAG_R.rows[2]);
  const sh = issueShaft(UB.MAG_K, 1);
  assert.deepEqual(byId['K-E'].shafts[0], [sh[0] + DXB, sh[1], sh[2] + DXB, sh[3]]);
  // bramy: WJAZD na zachód od WYJAZD (ruch prawostronny ku +s), obie w dzielnicy, na wschód od składów
  const [gi, go] = HB.gates;
  assert.ok(gi.s < go.s && go.s + go.half <= LB.sMax && gi.x > UB.MAG_K.x1 + DXB && gi.x > UB.MAG_R.x1 + DXB, 'bramy');
  // trasy: przez rząd tylko otworem bramy; na poziomie gry (do windy) i przy wyjeździe — jezdnia (pół szerokości + 40 j.) z dala od brył
  const o = {};
  const clearPlane = (id, pts) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 25));
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n;
        const z = a[1] + ((b[1] - a[1]) * k) / n;
        yardToArc(x, z, o);
        assert.ok(o.v <= 14000 && Math.abs(o.s) <= LB.sMax, `${id}: trasa poza dzielnicą`);
        if (o.v > RING_V.outer0 && o.v < RING_V.outer1) { assert.ok(LB.openings.some((g) => o.s > g.s0 && o.s < g.s1), `${id}: przez rząd poza bramą (s=${o.s.toFixed(0)})`); continue; }
        if (o.v <= RING_V.outer1) continue;
        for (const sld of LB.solids) assert.ok(distToPoly(sld.points, x, z) > TRUCK.width / 2 + 40, `${id}: jezdnia przy bryle ${sld.id} (${x.toFixed(0)}, ${z.toFixed(0)})`);
      }
    }
  };
  for (const L2 of acc.lanes.filter((q) => q.ok)) {
    clearPlane(L2.id, L2.route.slice(0, L2.liftAt + 1));
    clearPlane(`${L2.id} wyjazd`, L2.exit);
    assert.ok(L2.routeLen > 0 && L2.routeLen < 12000 && L2.exitLen < 12000, `${L2.id}: trasa ${L2.routeLen} / ${L2.exitLen}`);
    assert.ok(L2.reverse >= 0 && L2.reverse < 3500, `${L2.id}: tyłem ${L2.reverse}`);
  }
  // windy: platformy na poziomie gry poza bryłami, nie zachodzą na siebie ani na ulice; zjazd K / R pod posadzkę, Z — do pokładu
  const lifts = Object.values(acc.lifts);
  for (const W of lifts) {
    const r = [W.x0, W.z - W.w / 2, W.x1, W.z + W.w / 2];
    for (const sld of LB.solids) assert.ok(!k7ConvexOverlap(polyOf([[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]), sld.poly || (sld.poly = polyOf(sld.points))), `${W.id} w ${sld.id}`);
    for (const x of [acc.streets.in, acc.streets.out]) assert.ok(x + acc.streets.half < W.x0 || x - acc.streets.half > W.x1, `${W.id} na ulicy`);
  }
  for (let i = 0; i < lifts.length; i++) for (let j = i + 1; j < lifts.length; j++) {
    const a = lifts[i];
    const b = lifts[j];
    assert.ok(a.x1 < b.x0 || b.x1 < a.x0 || Math.abs(a.z - b.z) > (a.w + b.w) / 2, `${a.id} i ${b.id} zachodzą`);
  }
  assert.equal(byId['K-E'].drop, TRUCK.drop);
  assert.equal(byId.Z.drop, TRUCK.road - UB.HALA_B.deckY);
  // pas K pod posadzką i winda K przed kasetą na węźle toru (≥ 20 j.)
  const kz0 = UB.MAG_K.rows[UB.MAG_K.track] - UB.MAG_K.hz;
  assert.ok(byId['K-E'].lane[3] <= kz0 - 20 && acc.lifts.K.z + acc.lifts.K.w / 2 <= kz0 - 20, 'pas K przy kasecie');
  // poziomy: wyrób na dole stołu nad pokładem naczepy, zapas nad kabiną
  for (const id of ['K-W', 'K-E', 'R-W', 'R-E']) {
    assert.ok(byId[id].bed <= MAGAZYN.floorY + MAGAZYN.stand - MAGAZYN.stol.drop, `${id}: pokład naczepy nad dołem stołu`);
    assert.ok(byId[id].headroom > 100, `${id}: zapas ${byId[id].headroom}`);
  }
  // R-W leży głębiej — dojazd pod szybem R-E (szeregowanie stołu)
  assert.deepEqual(byId['R-W'].passesUnder, ['R-E']);
});

test('huta (bateria): zatoki — towary trzech metali i złom z ekonomii, przy szybach i przy koszu złomu; przystanek kolei', () => {
  const bays = LB.truckBays;
  assert.equal(bays.length, 3);
  const all = new Set();
  const acc = HB.truck;
  for (const bay of bays) {
    assert.ok(bay.inner && bay.dir === 'out' && RESOURCES[bay.goods] && bay.towary.includes(bay.goods), `zatoka ${bay.id}`);
    for (const g of bay.towary) { assert.ok(RESOURCES[g], `nieznany towar ${g}`); all.add(g); }
    assert.ok(bay.stops.length >= 1);
    for (const st of bay.stops) {
      const ln = acc.lanes.find((q) => q.id === st.id);
      assert.ok(ln && ln.ok, `${bay.id}: postój ${st.id} bez dojazdu`);
      for (const s2 of ln.shafts) assert.ok(Math.abs((s2[0] + s2[2]) / 2 - ln.x) < 1e-9 && Math.abs((s2[1] + s2[3]) / 2 - ln.z) < 1e-9, `${st.id}: naczepa nie pod szybem`);
    }
    // miejsce zatoki = najgłębszy postój pasa; (etap 7a) zatoka K — postój K-E (K-W nad zatoką R: wspólny test porównuje s)
    const deep = bay.stops.some((q) => q.id === 'K-W') ? bay.stops.find((q) => q.id === 'K-E') : bay.stops.reduce((a, b) => (b.x < a.x ? b : a));
    if (bay.stops.some((q) => q.id === 'K-W')) assert.deepEqual(bay.stops.map((q) => q.id), ['K-W', 'K-E'], 'zatoka K: oba postoje');
    assert.ok(Math.abs(bay.s - deep.s) < 1e-6 && Math.abs(bay.v - deep.v) < 1e-6);
  }
  for (const g of ['steel', 'aluminum', 'copper_wire', 'scrap']) assert.ok(all.has(g), `brak towaru ${g}`);
  // kosz złomu: przy wylocie tunelu przetopu, pod jego dnem; (etap 7a) arkusz 640 j. mieści się w koszu; winda Z tuż obok
  // stanowiska odbioru kosza (kosz = `KOSZ_ZLOMU` układu baterii)
  const K = HB.kosz;
  const tun = UB.TUNELE_B.find((t) => t[0] === 'przetop')[1];
  assert.ok(Math.abs(K.x0 - (tun.x1 + DXB + 10)) < 1e-9 && K.z0 <= tun.z0 && K.z1 >= tun.z1, 'kosz przy wylocie przetopu');
  assert.ok(K.y0 + K.h < tun.bottom, 'wierzch kosza pod dnem tunelu');
  assert.ok(K.x1 - K.x0 - 2 * UB.KOSZ_ZLOMU.wall >= 640 + 2 * UB.KOSZ_ZLOMU.pole.luz, 'arkusz złomu mieści się w koszu');
  assert.ok(Math.abs(K.x0 - DXB - UB.KOSZ_ZLOMU.x0) < 1e-9 && K.cap === UB.KOSZ_ZLOMU.pojemnosc);
  assert.ok(Math.abs(acc.lifts.Z.x0 - K.odbior.x1 - 20) < 1e-9 && Math.abs(acc.lifts.Z.z - (K.odbior.z0 + K.odbior.z1) / 2) < 1e-9);
  assert.ok(acc.lifts.Z.z - acc.lifts.Z.w / 2 > K.z1, 'winda Z poza osią lotu złomu (kosz łapie arkusz w osi tunelu)');
  assert.equal(LB.railStops.length, 1);
  for (const p of LB.railStops) assert.ok(RESOURCES[p.goods]);
});

test('huta (bateria): cały ring składa się także z baterią — bez przerw, bryły w wycinkach, stanowiska poza bryłami, Atlas na drodze', async () => {
  const ids = [...RING_ORDER.left, RING_ORDER.center, ...RING_ORDER.right];
  const layouts = {};
  for (const id of ids) {
    if (id === 'huta') { layouts[id] = LB; continue; }
    const pl = (await import(`../dema/ring-dzielnice/${id}/index.js`)).default;
    layouts[id] = (await pl.build({ style: resolvePortBuildingStyle('earth'), whole: true, params: new URLSearchParams() })).layout;
  }
  const S = chainOffsets(layouts, RING_ORDER);
  const ring = composeRing(ids.map((id) => ({ id, name: id, layout: layouts[id], S: S[id] })));
  assert.deepEqual(ring.parts.map((p) => p.id), ['elektronika', 'huta', 'fabryki', 'port', 'zbrojownia', 'sklady', 'dworzec']);
  for (let i = 0; i + 1 < ring.parts.length; i++) assert.ok(Math.abs(ring.parts[i].sMax - ring.parts[i + 1].sMin) < 1e-6, 'przerwa w złożeniu');
  const o = {};
  const p = ring.parts.find((q) => q.id === 'huta');
  for (const s of ring.solids) {
    if (s.part !== 'huta') continue;
    for (const [x, z] of s.points) { yardToArc(x, z, o); assert.ok(o.s >= p.sMin - 1 && o.s <= p.sMax + 1, `${s.id}: poza wycinkiem`); }
  }
  const hit = (shape) => { for (const s of ring.solids) if (k7ConvexOverlap(shape, s.poly || (s.poly = polyOf(s.points)))) return s.id; return null; };
  const out = {};
  for (const b of ring.berths.filter((q) => q.part === 'huta')) {
    assert.equal(hit(rect(b.x, b.z, b.heading, b.length + 40, b.width + 40)), null, `stanowisko ${b.id}`);
    ring.locate(b.x, b.z, out);
    assert.equal(out.part && out.part.id, 'huta');
  }
  for (const off of [-RING_V.laneOff, 0, RING_V.laneOff]) {
    for (let s = p.sMin - 1500; s <= p.sMax + 1500; s += 220) {
      const [x, z] = yardPoint(s, ring.merged.v.road + off);
      assert.equal(hit(atlas(x, z, yardTangent(s))), null, `droga przy hucie s=${Math.round(s)}`);
    }
  }
  assert.equal(ring.merged.truckBays.filter((q) => q.part === 'huta').length, 3);
});

test('huta (bateria): ramki widoków wtyczki (K2-W, W9) — treść w kadrze przy 32:9 i 16:9 (z panelem gospodarza i bez), strona rudy wyśrodkowana na zakładzie, punkt dolotu statków poza kadrem strony rudy', async () => {
  const { topK } = await import('../dema/ring-dzielnice/huta/kompleks/widoki.js');
  const O = UB.OBJETOSCI_B;
  const DX = LB.huta.DX;
  // gospodarz (`dema/ring-dzielnica.js` `frameBox`): margines 1,08, panel 350 px po prawej (kamera przesunięta o panel / 2 / zoom)
  const cam = (frame, W, H, panel) => {
    const [[x0, z0], [x1, z1]] = frame;
    const zoom = Math.max(0.004, Math.min((Math.max(W, 640) - panel) / ((x1 - x0) * 1.08), Math.max(H, 360) / ((z1 - z0) * 1.08)));
    return { zoom, x: (x0 + x1) / 2 + panel / 2 / zoom, z: (z0 + z1) / 2 };
  };
  const px = (c, x, h, W, H) => Math.max(W, 640) / 2 + (x - c.x) * (topK(H) / (topK(H) / c.zoom - h));
  const pz = (c, z, h, H) => Math.max(H, 360) / 2 + (z - c.z) * (topK(H) / (topK(H) / c.zoom - h));
  const views = {
    'Bateria trzech pieców': [...O.pas, ...O.zasieki, ...O.kotly, ...O.magazyny, ...O.kominy],
    'Strona rudy i pas dokowy': [...O.pas, ...O.zasieki, ...O.tasmy, ...O.stanowiska],
    'Rząd kotłów i kolektor': O.kotly,
    'Magazyny K i R, kosz złomu': O.magazyny
  };
  for (const [name, vols] of Object.entries(views)) {
    const v = builtB.views.find((q) => q.name === name);
    assert.ok(v && v.frame, name);
    for (const [W, H] of [[5120, 1440], [3440, 1440], [2560, 1440], [1920, 1080]]) for (const panel of [0, 350]) {
      const c = cam(v.frame, W, H, panel);
      for (const [x0, z0, x1, z1, h0, h1] of vols) for (const x of [x0, x1]) for (const z of [z0, z1]) for (const h of [h0, h1]) {
        const a = px(c, x + DX, h, W, H);
        const b = pz(c, z, h, H);
        assert.ok(a >= -0.5 && a <= W - panel + 0.5 && b >= -0.5 && b <= H + 0.5, `${name} ${W}×${H}${panel ? ' z panelem' : ''}: punkt (${x}, ${z}, h ${h}) poza kadrem (${a.toFixed(0)}, ${b.toFixed(0)})`);
      }
    }
  }
  // STRONA RUDY przy 32:9: zakład z pasem wyśrodkowany (luki po bokach podobne — dawniej pusta lewa połowa), punkt dolotu poza kadrem
  const v = builtB.views.find((q) => q.name === 'Strona rudy i pas dokowy');
  for (const panel of [0, 350]) {
    const c = cam(v.frame, 5120, 1440, panel);
    const left = px(c, UB.OBRYS_PAS[0] + DX, 0, 5120, 1440);
    const right = 5120 - panel - px(c, UB.OBRYS_PAS[2] + DX, 0, 5120, 1440);
    assert.ok(left > 0 && right > 0 && Math.abs(left - right) < 0.1 * (5120 - panel), `luki po bokach zakładu ${left.toFixed(0)} / ${right.toFixed(0)} px`);
  }
  for (const [W, H] of [[5120, 1440], [3440, 1440], [2560, 1440], [1920, 1080]]) for (const panel of [0, 350]) {
    const c = cam(v.frame, W, H, panel);
    assert.ok(px(c, UB.DOLOT_X + UB.STATEK.length / 2 + DX, 120, W, H) < 0, `${W}×${H}: dziób statku w punkcie dolotu w kadrze strony rudy`);
  }
});
