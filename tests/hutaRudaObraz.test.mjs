// HUTA — BATERIA, etap 5b: OBRAZ RUDY NA EGZEMPLARZACH, PARTIA STANOWISK, ŁADUNEK Z POZĄ STATKU, STEROWANIE STANOWISKAMI.
//   • obraz rudy i pył: trzy stanowiska = te same materiały (jeden graf), ten sam WGSL; wartości stanowisk niezależne
//     (węzeł czyta zestaw rysowanej siatki — `userData.ruda` / `userData.rudaPyl`);
//   • partia stanowisk: kraty w zakresach jednego bufora, ziarna w ruchu składane po kolei z granicami, wartości stanowiska
//     (barwy, wielkość, przesunięcie, poza ładowni) w tablicy `rudaSlots` — osobny graf budowany raz;
//   • krata ładowni jedzie pozą statku (ciało sztywne) — zgodnie z modelem stanowiska (raport 5a);
//   • interfejs „sterowanie stanowiskami” (atrapa workera): rozkazy na krok n + L + 1, przyjścia z kroku n, zgody pasa
//     z arbitra bez nachodzących rezerwacji, rezerwacja liczona jak w stanowisku.
// Bez czasu ściany (kroki i stan).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
async function nodeRenderer() {
  const THREE = await import('three/webgpu');
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const build = (mesh) => {
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = mesh.material;
    b.scene = new THREE.Scene();
    b.camera = new THREE.PerspectiveCamera();
    b.context.material = mesh.material;
    b.build();
    return { vertex: b.vertexShader, fragment: b.fragmentShader };
  };
  return { THREE, build };
}
async function oreModules() {
  const { createStationGeometry } = await import('../dema/ring-dzielnice/huta/ruda/geometria.js');
  const { TUNE } = await import('../dema/ring-dzielnice/huta/ruda/stanowisko.js');
  const obraz = await import('../dema/ring-dzielnice/huta/ruda/obraz.js');
  const pyl = await import('../dema/ring-dzielnice/huta/ruda/pyl.js');
  const { ORES } = await import('../dema/ring-dzielnice/huta/ruda/rudy.js');
  return { createStationGeometry, TUNE, ...obraz, ...pyl, ORES };
}
const LAYOUT = (TUNE) => ({ movingLen: (TUNE.bodiesHold + TUNE.pipeCap + 4000) * 12 });

test('ruda/egzemplarze: trzy stanowiska = te same materiały i ten sam WGSL (obraz i pył); wartości osobne, przypięte do grup', async () => {
  const { THREE, build } = await nodeRenderer();
  const M = await oreModules();
  const geo = M.createStationGeometry();
  const O = [0, 1, 2].map(() => new M.RudaObraz({ root: new THREE.Group(), geo, tune: M.TUNE, sunDir: new THREE.Vector3(0.3, 0.4, 0.8), layout: LAYOUT(M.TUNE) }));
  const P = O.map((o) => new M.RudaPyl({ bgGroup: o.bgGroup, fgGroup: o.fgGroup }));
  const lists = O.map((o, i) => [...o.warmupMeshes(), ...P[i].warmupMeshes()]);
  const n = lists[0].length;
  for (const l of lists) assert.equal(l.length, n);
  const seen = new Set();
  for (let k = 0; k < n; k++) {
    const m0 = lists[0][k].material;
    if (m0.name === 'Tasmociag') { assert.ok(lists[1][k].material.vertexNode === m0.vertexNode, 'taśma: wspólny graf'); continue; }
    assert.equal(lists[1][k].material, m0, `${lists[0][k].name}: ten sam materiał`);
    assert.equal(lists[2][k].material, m0);
    if (seen.has(m0.name)) continue;
    seen.add(m0.name);
    const w0 = build(lists[0][k]);
    const w2 = build(lists[2][k]);
    assert.equal(w2.vertex, w0.vertex, `${m0.name}: wierzchołki`);
    assert.equal(w2.fragment, w0.fragment, `${m0.name}: fragment`);
  }
  assert.equal(seen.size, 10, `rodzaje materiałów: ${[...seen].join(', ')}`);
  // zestawy wartości osobne; stan wisi na grupie stanowiska, siatki go znajdują
  assert.notEqual(O[0].U, O[1].U);
  for (const o of O) for (const m of o.warmupMeshes()) if (m.material.name !== 'Tasmociag') assert.equal(M.rudaStateOf(m), o.V);
  for (let i = 0; i < 3; i++) assert.equal(M.pylStateOf(P[i].sets.bg.mesh), P[i].U);
});

test('ruda/wartości: węzeł czyta wartości stanowiska rysowanej siatki; zapis do A nie zmienia B; siatka bez stanu — domyślne', async () => {
  const { THREE } = await nodeRenderer();
  const M = await oreModules();
  const geo = M.createStationGeometry();
  const A = new M.RudaObraz({ root: new THREE.Group(), geo, tune: M.TUNE, sunDir: new THREE.Vector3(0, 1, 0), layout: LAYOUT(M.TUNE) });
  const B = new M.RudaObraz({ root: new THREE.Group(), geo, tune: M.TUNE, sunDir: new THREE.Vector3(0, 1, 0), layout: LAYOUT(M.TUNE) });
  A.setOre(M.ORES[2]);
  B.setOre(M.ORES[1]);
  const N = M.rudaNodes();
  assert.equal(M.rudaNodes(), N, 'węzły raz na moduł');
  const mA = A.bunker.underMesh;
  const mB = B.bunker.underMesh;
  N.U.shade0.update({ object: mA });
  const sA = N.U.shade0.value.toArray();
  N.U.shade0.update({ object: mB });
  const sB = N.U.shade0.value.toArray();
  assert.deepEqual(sA, M.ORES[2].shades[0].map((v) => Math.fround(v)).map((v, i) => sA[i]), 'barwa stanowiska A');
  assert.notDeepEqual(sA, sB, 'inna ruda — inna barwa');
  N.U.grain.update({ object: mA });
  assert.ok(Math.abs(N.U.grain.value.x - 3.55 * M.ORES[2].grainScale) < 1e-9);
  N.U.grain.update({ object: mB });
  assert.ok(Math.abs(N.U.grain.value.x - 3.55 * M.ORES[1].grainScale) < 1e-9);
  // kamera / alfa klatki stanowiska
  A.U.frame.value.x = 0.25;
  B.U.frame.value.x = 0.75;
  N.U.frame.update({ object: A.hold.underMesh });
  assert.equal(N.U.frame.value.x, 0.25);
  N.U.frame.update({ object: B.liner });
  assert.equal(N.U.frame.value.x, 0.75);
  assert.equal(A.U.frame.value.x, 0.25, 'zapis do B nie zmienia A');
  // podkład zasieku i ładowni: osobne zestawy rodzaju (strefa 0 / 1), wycięcie szczeliny taśmy z geometrii
  N.F.bunker.zone.update({ object: mA });
  assert.equal(N.F.bunker.zone.value, 0);
  N.F.hold.zone.update({ object: A.hold.underMesh });
  assert.equal(N.F.hold.zone.value, 1);
  N.F.bunker.cut0.update({ object: mA });
  assert.equal(N.F.bunker.cut0.value.x, geo.belt.slot.x0);
  // siatka bez stanu: wartości domyślne, bez wyjątku
  N.U.shade1.update({ object: new THREE.Mesh() });
  assert.ok(Number.isFinite(N.U.shade1.value.x));
  // pył: barwa rudy stanowiska
  const pA = new M.RudaPyl({ bgGroup: A.bgGroup, fgGroup: A.fgGroup });
  const pB = new M.RudaPyl({ bgGroup: B.bgGroup, fgGroup: B.fgGroup });
  pA.setOre(M.ORES[2]);
  pB.setOre(M.ORES[1]);
  const NP = M.pylNodes();
  NP.color.update({ object: pA.sets.bg.mesh });
  const cA = NP.color.value.toArray();
  NP.color.update({ object: pB.sets.fg.mesh });
  assert.notDeepEqual(NP.color.value.toArray(), cA);
});

test('ruda/partia: trzy stanowiska w jednym rysunku na rodzaj — zakresy krat, ziarna w ruchu z granicami, wartości stanowisk w tablicy', async () => {
  const { THREE, build } = await nodeRenderer();
  const M = await oreModules();
  const geo = M.createStationGeometry();
  const root = new THREE.Group();
  const capBg = 4000;
  const P = new M.RudaPartia({ root, geo, caps: { fg: M.TUNE.bodiesHold + M.TUNE.pipeCap, bg: capBg } });
  const PP = new M.RudaPylPartia({ bgGroup: P.bgGroup, fgGroup: P.fgGroup });
  const dx = [-1640, 460, 2560];
  const O = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    g.position.set(dx[i], 0, 0);
    root.add(g);
    P.setOffset(i, dx[i]);
    PP.setOffset(i, dx[i]);
    const o = new M.RudaObraz({ root: g, geo, tune: M.TUNE, sunDir: new THREE.Vector3(0, 1, 0), layout: LAYOUT(M.TUNE), belt: false, partia: P, slot: i });
    o.setOre(M.ORES[[2, 0, 1][i]]);
    new M.RudaPyl({ bgGroup: o.bgGroup, fgGroup: o.fgGroup, partia: PP, slot: i }).setOre(M.ORES[[2, 0, 1][i]]);
    O.push(o);
  }
  root.userData.ruda = O[0].V;
  // obraz stanowiska bez własnych stosów, ziaren w ruchu i taśmy (rysuje partia / montaż)
  for (const o of O) {
    const names = o.warmupMeshes().map((m) => m.material.name);
    assert.deepEqual(names.sort(), ['RudaCienDzwonu', 'RudaLukGlebia', 'RudaPodkladLadownia', 'RudaPodkladZasiek', 'RudaPokladGlebia', 'RudaWykladzinaLadowni']);
  }
  // partia: 5 + 5 stosów (dwie szczegółowości), 2 × (2 + cień) ziaren w ruchu, 2 pyłu — jeden materiał na rodzaj
  const pm = [...P.warmupMeshes(), ...PP.warmupMeshes()];
  assert.equal(pm.length, 18);
  const mats = new Set(pm.map((m) => m.material));
  assert.equal(mats.size, 4, 'stos, ruch, cień, pył');
  for (const m of mats) {
    const mesh = pm.find((q) => q.material === m);
    const w = build(mesh);
    assert.ok(/rudaSlots|rudaPylSlots/.test(w.vertex), `${m.name}: tablica stanowisk ze stałą nazwą`);
    assert.ok(!/NodeBuffer_\d/.test(w.vertex), `${m.name}: bez nazwy z id węzła`);
  }
  // kraty stanowisk w zakresach jednego bufora: kolumna c stanowiska i → instancja i · N + c
  const N = geo.bunker.nx * geo.bunker.nz;
  assert.equal(O[1].bunker.inst.buffer, P.grids.bunker.data.buffer);
  assert.equal(O[1].bunker.inst.byteOffset, N * 32 * 4);
  assert.equal(P.grids.bunker.meshes[0].mesh.geometry.instanceCount, 3 * N);
  assert.deepEqual(P.grids.bunker.meshes[0].mesh.userData.rudaSlotB.toArray(), [N, 2 * N, M.SLOT_E.xfBunker, 1]);
  // ziarna w ruchu: zakresy po kolei, granice = liczby ziaren stanowisk
  const S = 12;
  for (let i = 0; i < 3; i++) {
    const mv = O[i].moving.bg;
    for (let k = 0; k < (i + 1) * 5; k++) mv.data[k * S] = 1000 * (i + 1) + k;
    mv.count = (i + 1) * 5;
  }
  P.markMoving();
  P.flush();
  const B = P.moving.bg;
  assert.equal(B.count, 30);
  assert.deepEqual([B.bounds.x, B.bounds.y], [5, 15]);
  assert.equal(B.data[0], 1000);
  assert.equal(B.data[5 * S], 2000);
  assert.equal(B.data[15 * S], 3000);
  assert.equal(B.meshes.near.geometry.instanceCount, 30);
  // wartości stanowisk w tablicy: barwy rudy, przesunięcie stanowiska, poza ładowni
  const e = (i, k) => M.rudaSlotNodes().values[i * M.SLOT_W + k];
  assert.ok(Math.abs(e(0, M.SLOT_E.shade0).x - M.ORES[2].shades[0][0]) < 1e-6);
  assert.ok(Math.abs(e(1, M.SLOT_E.shade0).x - M.ORES[0].shades[0][0]) < 1e-6);
  assert.deepEqual(e(2, M.SLOT_E.xfBunker).toArray(), [1, 0, 2560, 0]);
  O[1].frame({ alpha: 1, pxK: 1000, shipOff: 0, beltTravel: 0, shipVisible: true, shipPose: { x: 0, z: geo.berthZ, heading: -Math.PI / 2 } });
  assert.deepEqual(e(1, M.SLOT_E.xfHold).toArray().map((v) => +v.toFixed(6)), [1, 0, 460, 0], 'statek przy pirsie: ładownia bez obrotu');
  assert.equal(e(1, M.SLOT_E.vis).x, 1);
  O[1].frame({ alpha: 1, pxK: 1000, shipOff: 0, beltTravel: 0, shipVisible: false, shipPose: { x: 0, z: geo.berthZ, heading: -Math.PI / 2 } });
  assert.equal(e(1, M.SLOT_E.vis).x, 0, 'statek poza dzielnicą: ładownia się nie rysuje');
  // pył: pierścień stanowiska w swoim zakresie, barwa i czas stanowiska
  const pyl1 = PP.sets.bg;
  assert.equal(pyl1.mesh.geometry.instanceCount, 3 * PP.cap);
});

test('ruda/ładunek z pozą statku: krata ładowni (układ przy pirsie) → układ stanowiska jak ciało sztywne (model 5a)', async () => {
  const { THREE } = await nodeRenderer();
  const M = await oreModules();
  const { createOreStation, SHIP_POSE, LANE } = await import('../dema/ring-dzielnice/huta/ruda/stanowisko.js');
  const { stationOptionsFrom } = await import('../dema/ring-dzielnice/huta/ruda/ruda.worker.js');
  const { stationInitB, STANOWISKA } = await import('../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js');
  const geo = STANOWISKA[1].geo;
  const B0 = geo.berthZ;
  const xf = new Float64Array(4);
  const p = [0, 0];
  // przy pirsie: tożsamość
  M.holdPoseXform(0, B0, -Math.PI / 2, B0, xf);
  for (const [x, z] of [[geo.hold.x0, geo.hold.z0], [geo.hold.x1, geo.hold.z1], [17, B0 + 40]]) {
    M.holdPointAt(x, z, xf, p);
    assert.ok(Math.abs(p[0] - x) < 1e-9 && Math.abs(p[1] - z) < 1e-9);
  }
  // dowolna poza: środek statku → (x, z); punkt kraty d j. przed środkiem (w stronę dziobu) zostaje d j. przed nim
  // wzdłuż kursu; odległości zachowane (ciało sztywne)
  for (const [x, z, h] of [[300, 12990, 0], [-120, 12000, -Math.PI / 4], [55, 12400, -Math.PI], [0, 12990, -2.3]]) {
    M.holdPoseXform(x, z, h, B0, xf);
    M.holdPointAt(0, B0, xf, p);
    assert.ok(Math.abs(p[0] - x) < 1e-9 && Math.abs(p[1] - z) < 1e-9, 'środek kadłuba');
    // przy pirsie dziób w −z: punkt (0, B0 − d) leży d przed środkiem
    M.holdPointAt(0, B0 - 250, xf, p);
    assert.ok(Math.abs(p[0] - (x + 250 * Math.cos(h))) < 1e-6 && Math.abs(p[1] - (z + 250 * Math.sin(h))) < 1e-6, 'wzdłuż kursu');
    const a = M.holdPointAt(geo.hold.x0, geo.hold.z0, xf, [0, 0]);
    const b = M.holdPointAt(geo.hold.x1, geo.hold.z1, xf, [0, 0]);
    assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - Math.hypot(geo.hold.x1 - geo.hold.x0, geo.hold.z1 - geo.hold.z0)) < 1e-6);
  }
  // grupa ładowni w obrazie = to samo przekształcenie (macierz grupy na punkcie kraty)
  const o = new M.RudaObraz({ root: new THREE.Group(), geo, tune: M.TUNE, sunDir: new THREE.Vector3(0, 1, 0), layout: LAYOUT(M.TUNE), belt: false });
  o.frame({ alpha: 1, pxK: 1000, shipOff: 0, beltTravel: 0, shipVisible: true, shipPose: { x: 210, z: 12800, heading: -0.9 } });
  M.holdPoseXform(210, 12800, -0.9, B0, xf);
  const v = new THREE.Vector3(geo.hold.x1, 7, geo.hold.z0).applyMatrix4(o.holdGroup.matrix);
  M.holdPointAt(geo.hold.x1, geo.hold.z0, xf, p);
  assert.ok(Math.abs(v.x - p[0]) < 1e-6 && Math.abs(v.z - p[1]) < 1e-6 && v.y === 7, 'macierz grupy ładowni');
  // model: w manewrze podejścia poza statku z migawki stanowiska prowadzi kratę — środek kadłuba zgodny z pozą
  const st = createOreStation(stationOptionsFrom(stationInitB(1, { start: 'away', shipDelay: 0, laneGrant: 'auto', fast: true }), 0, 11));
  const pose = new Float64Array(SHIP_POSE.size);
  let sawTurn = false;
  for (let k = 0; k < 60 * 30; k++) {
    st.step(1 / 60);
    st.shipPose(pose);
    if (pose[SHIP_POSE.leg] === 2) {
      sawTurn = true;
      M.holdPoseXform(pose[SHIP_POSE.x], pose[SHIP_POSE.z], pose[SHIP_POSE.heading], B0, xf);
      M.holdPointAt(0, B0, xf, p);
      assert.ok(Math.abs(p[0] - pose[SHIP_POSE.x]) < 1e-9 && Math.abs(p[1] - pose[SHIP_POSE.z]) < 1e-9);
      // ładunek w manewrze leży w kracie (zero ciał ładowni) — obraz przenosi go pozą bez zmian kształtu
      assert.equal(st.counters().suction, 0);
      break;
    }
  }
  assert.ok(sawTurn, 'statek doszedł do obrotu');
  assert.equal(st.wantsLane, LANE.none);
});

/** Atrapa workera rudy: odpowiada na `init` (układ) i `run` (przyjścia: k ziaren w kroku s = 1 + s % 3, cechy = s & 255). */
function fakeTransport(log, lane = () => 0) {
  return (i, onMsg) => {
    let step = 0;
    return (m) => {
      if (m.type === 'init') { onMsg({ type: 'ready', gen: m.gen, layout: { movingLen: 12 }, ore: 0, initMs: 0 }); return; }
      if (m.type !== 'run') return;
      const from = step + 1;
      const counts = [];
      const traits = [];
      for (let s = from; s <= m.to; s++) { const k = 1 + (s % 3); counts.push(k); for (let q = 0; q < k; q++) traits.push(s & 255); }
      if (m.cmds) for (let k = 0; k < m.cmds.length; k += 3) log.push({ i, posted: m.to, s: m.cmds[k], kind: m.cmds[k + 1], v: m.cmds[k + 2] });
      step = m.to;
      const cn = new Float64Array(23);
      cn[19] = lane(i, m.to);
      // wiadomość asynchronicznie (jak worker)
      Promise.resolve().then(() => onMsg({ type: 'arrived', gen: m.gen, from, to: m.to, counts: Int32Array.from(counts), traits: Uint8Array.from(traits), cn }));
    };
  };
}

test('ruda/sterowanie stanowiskami (atrapa workera): rozkazy na krok n + L + 1, przyjścia z kroku n, zgody pasa bez nachodzenia rezerwacji', async () => {
  const { createOreStations, createDemoController, createLaneArbiter } = await import('../dema/ring-dzielnice/huta/kompleks/rudaBaterii.js');
  const { RUN_CMD } = await import('../dema/ring-dzielnice/huta/ruda/ruda.worker.js');
  const { LANE } = await import('../dema/ring-dzielnice/huta/ruda/stanowisko.js');
  const log = [];
  // stanowiska S-A i S-B zgłaszają podejście w tej samej chwili (od kroku 30), S-C — odjazd od kroku 600
  const wants = (i, s) => (i < 2 && s >= 30 ? LANE.in : i === 2 && s >= 600 ? LANE.out : 0);
  let granted = [0, 0, 0];
  const lane = (i, s) => (granted[i] && s >= granted[i] ? 0 : wants(i, s));
  const taken = [0, 0, 0];
  const seen = [];
  const C = {
    arb: createLaneArbiter({ count: 3 }),
    step(n, ctl) {
      const out = new Uint8Array(8);
      for (let i = 0; i < 3; i++) {
        const k = ctl.take(i, out);
        taken[i] += k;
        if (n > 0 && i === 0) seen.push([n, k, out[0]]);
      }
      if (n === 5) ctl.order(1, 120);
      if (n === 7) ctl.hold(2, true);
      C.arb.step(n, ctl);
      for (let i = 0; i < 3; i++) if (C.arb.granted.some((g) => g.i === i) && !granted[i]) granted[i] = n + ctl.L + 1;
    }
  };
  const B = createOreStations({ transport: fakeTransport(log, lane), controller: C, onError: (t) => { throw new Error(t); } });
  B.init();
  await B.ready;
  B.begin();
  await B.stepN(6000, 0);
  const L = B.L;
  // przyjścia z kroku n: k = 1 + n % 3 ziaren z cechą n & 255
  for (const [n, k, t] of seen.slice(0, 40)) { assert.equal(k, 1 + (n % 3)); assert.equal(t, n & 255); }
  let sum = 0;
  for (let n = 1; n <= 6000; n++) sum += 1 + (n % 3);
  assert.equal(taken[0], sum, 'każde ziarno odebrane raz');
  // rozkazy: krok stanowiska n + L + 1
  const ord = log.find((e) => e.kind === RUN_CMD.ORDER);
  assert.deepEqual([ord.i, ord.s, ord.v, ord.posted], [1, 5 + L + 1, 120, 5 + L + 1]);
  const hold = log.find((e) => e.kind === RUN_CMD.HOLD);
  assert.deepEqual([hold.i, hold.s, hold.v], [2, 7 + L + 1, 1]);
  // zgody pasa: obie stanowiska dostały zgodę, nie w tym samym kroku (rezerwacje nachodzą — S-B czeka na S-A albo odwrotnie)
  const lanes = log.filter((e) => e.kind === RUN_CMD.LANE);
  const g0 = lanes.find((e) => e.i === 0);
  const g1 = lanes.find((e) => e.i === 1);
  assert.ok(g0 && g1, 'zgody dla S-A i S-B');
  assert.notEqual(g0.s, g1.s, 'jednoczesne zgłoszenia — kolejno');
  assert.equal(lanes.filter((e) => e.i === 0).length, 1, 'jedna zgoda na zgłoszenie');
  // przyznane rezerwacje nie nachodzą na siebie (czas × x)
  const G = C.arb.log;
  assert.ok(G.length >= 2);
  const P = (i, kind) => B.ctl.lanePlan(i, kind).rows;
  const t0 = (s) => (s - 1) / 60;
  const shift = (rows, t) => { const r = Float64Array.from(rows); for (let k = 0; k < r.length; k += 4) { r[k] += t; r[k + 1] += t; } return r; };
  assert.equal(C.arb.overlaps(shift(P(0, LANE.in), t0(g0.s)), shift(P(1, LANE.in), t0(g1.s))), false, 'rezerwacje S-A i S-B rozłączne');
  // odjazd S-C też dostał zgodę
  assert.ok(lanes.some((e) => e.i === 2));
  // sterownik demonstracyjny: zamówienia co okres, przesunięte w fazie
  const D = createDemoController();
  const ctl = { take: () => 0, order: (i) => { D._o = D._o || []; D._o.push(i); }, wantsLane: () => 0, laneStartTime: () => 0, lanePlan: () => ({ rows: new Float64Array(0) }), grantLane() {}, L };
  for (let n = 0; n <= 60 * 200; n++) D.step(n, ctl);
  assert.deepEqual(Array.from(D.zamowienia), [3, 3, 2], 'S-A 4/100/196 s, S-B 12/104/196 s, S-C 20/120 s');
});

test('ruda/sterowanie: rezerwacja pasa ze sterowania = rezerwacja stanowiska (+ przesunięcie stanowiska)', async () => {
  const { createOreStations } = await import('../dema/ring-dzielnice/huta/kompleks/rudaBaterii.js');
  const { createOreStation, LANE } = await import('../dema/ring-dzielnice/huta/ruda/stanowisko.js');
  const { stationOptionsFrom } = await import('../dema/ring-dzielnice/huta/ruda/ruda.worker.js');
  const { stationInitB, STANOWISKA } = await import('../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js');
  const B = createOreStations({ transport: () => () => {}, count: 3 });
  const i = 2;
  const st = createOreStation(stationOptionsFrom(stationInitB(i, { prewarm: false }), 0, 13));
  for (const kind of [LANE.in, LANE.out]) {
    const a = B.ctl.lanePlan(i, kind).rows;
    const b = st.lanePlan(kind).rows;
    assert.equal(a.length, b.length);
    for (let k = 0; k < a.length; k += 4) {
      assert.ok(Math.abs(a[k] - b[k]) < 1e-9 && Math.abs(a[k + 1] - b[k + 1]) < 1e-9);
      assert.ok(Math.abs(a[k + 2] - (b[k + 2] + STANOWISKA[i].dx)) < 1e-9 && Math.abs(a[k + 3] - (b[k + 3] + STANOWISKA[i].dx)) < 1e-9);
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// (K2-P) PODWÓJNY BUFOR OBRAZU RUDY: migawki przygotowane przed klatką końca kroku, w klatce końca — zamiana i wysyłka.
// Dwa takie same zestawy (stanowiska na wątku strony, sterownik demonstracyjny, partia + trzy obrazy): A — dawna ścieżka
// (`applySnapshot` przy odbiorze), B — podwójny bufor. Atrapa GPU: każdy bufor wysyłki dostaje w „rysunku” zakresy
// zgłoszone od poprzedniego rysunku (jak three: bez zakresów — całość), potem `clearUpdateRanges`. W KAŻDEJ klatce kopie
// GPU, liczniki instancji, widoczność, granice stanowisk, wartości stanowisk, ułamek kroku i stan maszyn obu zestawów są
// identyczne.

/** Transport na wątku strony z opóźnieniem wiadomości ze stanowiska (`delay(i, k)` klatek; kolejność zachowana). */
async function delayedLocalTransport(delay) {
  const { localOreTransport } = await import('../dema/ring-dzielnice/huta/kompleks/rudaBaterii.js');
  const base = localOreTransport();
  const queue = [];
  const lastDue = [0, 0, 0];
  const nMsg = [0, 0, 0];
  let frame = 0;
  const tr = (i, onMsg) => base(i, (m) => {
    const d = tr.on && delay ? delay(i, nMsg[i]++) : 0;
    if (d <= 0 && !queue.some((e) => e.i === i)) { onMsg(m); return; }
    const due = Math.max(lastDue[i], frame + d);
    lastDue[i] = due;
    queue.push({ i, due, m, onMsg });
  });
  tr.on = false;
  tr.tick = () => {
    frame++;
    for (let q = 0; q < queue.length;) { if (queue[q].due <= frame) { const e = queue.splice(q, 1)[0]; e.onMsg(e.m); } else q++; }
  };
  return tr;
}

async function oreImageSetup({ double, delay = null }) {
  const { THREE } = await nodeRenderer();
  const M = await oreModules();
  const { createOreStations, createDemoController } = await import('../dema/ring-dzielnice/huta/kompleks/rudaBaterii.js');
  const { STANOWISKA, RUDA_STANOWISK } = await import('../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js');
  const { oreOf } = await import('../dema/ring-dzielnice/huta/ruda/rudy.js');
  const transport = await delayedLocalTransport(delay);
  const imgs = [];
  const B = createOreStations({
    count: 3, transport, controller: createDemoController(), onError: (t) => { throw new Error(t); },
    ...(double ? { onPrepare: (i, v) => imgs[i].prepareSnapshot(v), onCommit: (i) => imgs[i].commitSnapshot() } : { onSnap: (i, v) => imgs[i].applySnapshot(v) })
  });
  // migawki przed obrazem czekają w kolejce (jak w montażu: `deferSnaps`)
  B.deferSnaps = true;
  B.init();
  await B.ready;
  const root = new THREE.Group();
  const capFg = M.TUNE.bodiesHold + M.TUNE.pipeCap;
  let capBg = 0;
  for (const S of B.st) capBg = Math.max(capBg, S.layout.movingLen / 12 - capFg);
  const P = new M.RudaPartia({ root, geo: STANOWISKA[0].geo, caps: { fg: capFg, bg: capBg }, slots: 3 });
  for (const st of STANOWISKA) {
    const g = new THREE.Group();
    g.position.set(st.dx, 0, 0);
    root.add(g);
    P.setOffset(st.i, st.dx);
    const o = new M.RudaObraz({ root: g, geo: st.geo, tune: M.TUNE, sunDir: new THREE.Vector3(0.3, 0.4, 0.8), layout: B.st[st.i].layout, belt: false, partia: P, slot: st.i, double });
    o.setSun(-0.6, 0.75, 0.25);
    o.setOre(oreOf(RUDA_STANOWISK[st.i]));
    imgs.push(o);
  }
  // atrapa GPU: bufory wysyłki partii (kraty, ziarna w ruchu) i podkładów stanowisk
  const bufs = [P.grids.bunker.buf, P.grids.hold.buf, P.moving.fg.buf, P.moving.bg.buf, ...imgs.flatMap((o) => [o.bunker.underAttr, o.hold.underAttr])];
  const gpu = bufs.map((b) => ({ b, mirror: new Float32Array(b.array.length), ver: -1 }));
  B.deferSnaps = false;
  B.begin();
  transport.on = true;
  return { B, P, imgs, gpu, transport, M };
}
function gpuDraw(X) {
  for (const g of X.gpu) {
    g.changed = false;
    if (g.b.version === g.ver) continue;
    g.changed = true;
    const rs = g.b.updateRanges;
    if (!rs.length) g.mirror.set(g.b.array);
    else for (const r of rs) for (let k = r.start; k < r.start + r.count; k++) g.mirror[k] = g.b.array[k];
    g.b.clearUpdateRanges();
    g.ver = g.b.version;
  }
}
const _pose = { x: 0, z: 0, heading: 0 };
function oreImageFrame(X, simDt) {
  X.transport.tick();
  X.B.live = true;
  const n = X.B.advance(simDt);
  X.B.pump(n);
  for (let i = 0; i < 3; i++) {
    const S = X.B.st[i];
    if (!S.cur.has) continue;
    const p = S.poseL;
    _pose.x = p[0]; _pose.z = p[1]; _pose.heading = p[2];
    X.imgs[i].frame({ alpha: S.alpha, pxK: 1000, shipOff: 0, beltTravel: 0, minPx: 1.5, shipVisible: p[14] > 0.5, shipPose: _pose });
  }
  X.P.flush();
  gpuDraw(X);
  // stan obrazu tej klatki (tablica wartości stanowisk partii jest wspólna dla obu zestawów — odczyt zaraz po klatce)
  const vals = X.M.rudaSlotNodes().values.map((v) => v.toArray());
  const meshes = [];
  for (const G of Object.values(X.P.grids)) for (const q of G.meshes) meshes.push([q.mesh.visible, q.mesh.geometry.instanceCount, ...q.mesh.userData.rudaSlotB.toArray()]);
  for (const Mv of Object.values(X.P.moving)) meshes.push([Mv.count, Mv.meshes.near.visible, Mv.meshes.far.visible, Mv.shadow.visible, Mv.meshes.near.geometry.instanceCount, Mv.bounds.x, Mv.bounds.y]);
  return { n, vals, meshes, alpha: X.B.st.map((S) => S.alpha), frameU: X.imgs.map((o) => o.U.frame.value.toArray()), lerp: X.B.st.map((S) => [...S.lerpS, ...S.poseL]) };
}
const sameBits = (a, b) => Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;

test('ruda/K2-P — podwójny bufor obrazu rudy: obraz w każdej klatce jak bez bufora (240 / 144 / 120 / 60 / 30 kl/s, także z opóźnionymi migawkami); w klatce końca kroku bez przygotowania migawek', DLUGI, async () => {
  // jedna para zestawów (budowa stanowisk ok. 5 s), odcinki z różnym tempem klatek po kolei w tym samym przebiegu
  const delay = (i, k) => (k * 7 + i * 3) % 5;
  const A = await oreImageSetup({ double: false, delay });
  const Bx = await oreImageSetup({ double: true, delay });
  const segs = [[240, 6, false], [144, 3, false], [120, 3, false], [60, 3, false], [30, 3, false], [240, 4, true], [240, 2, false]];
  for (const [fps, seconds, late] of segs) {
    const tag = `${fps} kl/s${late ? ' (migawki opóźnione)' : ''}`;
    A.transport.on = late; Bx.transport.on = late;
    const P0 = { ...Bx.B.profile().bufor };
    const frames = Math.round(fps * seconds);
    let endFrames = 0; let lateInEnd = 0;
    for (let f = 0; f < frames; f++) {
      const late0 = Bx.B.prof.prepLate;
      const a = oreImageFrame(A, 1 / fps);
      const b = oreImageFrame(Bx, 1 / fps);
      assert.equal(b.n, a.n, `${tag}, klatka ${f}: ten sam rytm kroków`);
      // (pierwsza sekunda odcinka: zmiana tempa — przyrost ułamka kroku z poprzedniego tempa)
      if (b.n > 0) { endFrames++; if (f > fps && Bx.B.prof.prepLate > late0) lateInEnd++; }
      for (let k = 0; k < A.gpu.length; k++) {
        // (kopie GPU zmieniają się tylko przy wysyłce — porównanie, gdy któryś zestaw wysłał, i na końcu odcinka)
        if (!A.gpu[k].changed && !Bx.gpu[k].changed && f < frames - 1) continue;
        const ma = A.gpu[k].mirror; const mb = Bx.gpu[k].mirror;
        if (!sameBits(ma, mb)) {
          let at = 0; while (at < ma.length && Object.is(ma[at], mb[at])) at++;
          assert.fail(`${tag}, klatka ${f}: bufor GPU ${k} różny od liczby ${at} (${ma[at]} ≠ ${mb[at]})`);
        }
      }
      assert.deepEqual(b.meshes, a.meshes, `${tag}, klatka ${f}: siatki partii`);
      assert.deepEqual(b.vals, a.vals, `${tag}, klatka ${f}: wartości stanowisk`);
      assert.deepEqual(b.frameU, a.frameU, `${tag}, klatka ${f}: wartości klatki stanowisk`);
      assert.deepEqual(b.lerp, a.lerp, `${tag}, klatka ${f}: stan maszyn i poza statku`);
    }
    const P = Bx.B.profile().bufor;
    const early = P.wczesniej - P0.wczesniej;
    const atRecv = P.przyOdbiorze - P0.przyOdbiorze;
    if (fps >= 120 && !late) {
      assert.ok(early >= 3 * (endFrames - fps / 20) * 0.98, `${tag}: migawki przygotowane przed końcem kroku (${early} na ${endFrames} kroków)`);
      assert.equal(lateInEnd, 0, `${tag}: w klatce końca kroku żadna migawka nie liczy się od zera`);
    }
    if (fps <= 60) assert.equal(early, 0, `${tag}: każda klatka kończy krok — ścieżka pełnych kroków`);
    if (late) assert.ok(atRecv > 0 && early > 0, `${tag}: część przygotowana przy odbiorze (${atRecv}), część wcześniej (${early})`);
  }
  assert.ok(Bx.imgs.some((o) => o.counts.fg + o.counts.bg > 50), 'ziarna w ruchu w kadrze');
  assert.ok(Bx.imgs.every((o) => o.counts.uploads > 1000), 'migawki każdego stanowiska');
  A.B.dispose(); Bx.B.dispose();
});

test('ruda/K2-P — przygotowanie i zamiana migawki bez alokacji (kraty przyrostowe, ziarna w ruchu)', DLUGI, async () => {
  const { allocatedBytes, untilSteady } = await import('./helpers/alokacje.mjs');
  const { SNAP, snapViews } = await import('../dema/ring-dzielnice/huta/ruda/ruda.worker.js');
  const X = await oreImageSetup({ double: true });
  let saved = null;
  let si = -1;
  for (let f = 0; f < 60 * 40 && !saved; f++) {
    oreImageFrame(X, 1 / 60);
    // migawka z przyrostowymi kratami i ziarnami w ruchu — kopia bufora (oryginał wraca do stanowiska)
    if (f > 60 * 3) {
      for (const S of X.B.st) {
        if (saved || !S.oreQ.length) continue;
        const x = S.oreQ[0].v.extra;
        if (x[SNAP.holdAll] < 0.5 && x[SNAP.bunkerAll] < 0.5 && x[SNAP.bunkerCount] > 0 && x[SNAP.nHold] + x[SNAP.nBunker] + x[SNAP.nPipe] + x[SNAP.nBelt] > 20) { saved = S.oreQ[0].v.buf.slice(0); si = S.i; }
      }
    }
  }
  assert.ok(saved, 'migawka do próby');
  const v = snapViews(saved, X.B.st[si].layout);
  const o = X.imgs[si];
  o.commitSnapshot();
  const run = () => { o.prepareSnapshot(v); o.commitSnapshot(); };
  for (let k = 0; k < 200; k++) run();
  const bytes = await untilSteady(() => allocatedBytes(run, 200), (b) => b < 4096, { warm: () => { for (let k = 0; k < 200; k++) run(); } });
  assert.ok(bytes < 4096, `alokacje ${bytes} B na 200 przygotowań i zamian (z narzutem pomiaru ok. 2,4 KB)`);
  X.B.dispose();
});
