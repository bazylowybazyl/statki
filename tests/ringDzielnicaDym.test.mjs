// Dym zakładów ringu Ziemi (dema/ring-dzielnice/kit/dym.js, dymBryly.js; prośba użytkownika 2026-11-20: „dodaj kominy do
// fabrycznych części ringu, które zgodnie z fizyką powinny dym produkować — warstwa dymu na gameplayu … uliczki”):
// kominy stoją na bryłach swoich zakładów (czyste zakłady bez kominów), dym w płaszczyźnie gry wychodzi z wolnego punktu
// opadania, pole dymu daje scenę `smoke` wejścia gazu przestrzeni (strugi z udziałem sadzy i oparów, raster brył,
// obwiednia przy zakładach — pusto daleko od nich), kłęby płyną z wiatrem, a górna połowa warstwy leży pod dachami.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';
import { k7HeightToZ } from '../src/3d/haloRing/haloPortK7Layout.js';
import { pointInConvex, yardPoint, yardToArc } from '../dema/ring-dzielnice/kit/uklad.js';
import { RING_ORDER, chainOffsets, composeRing } from '../dema/ring-dzielnice/kit/zlozenie.js';
import {
  DYM_PUFF, DYM_PUFF_N, DYM_TUNE, DYM_VENT_TYPE, DYM_VENT_TYPES, KOMINY, composeChimneys, createChimneyPlumes, createRingSmokeField,
  smokeWindDir
} from '../dema/ring-dzielnice/kit/dym.js';
import { buildChimneyScene } from '../dema/ring-dzielnice/kit/dymBryly.js';
import { SPACE_GAS_IN, SPACE_GAS_SCENE, createSpaceGasInputState, packSpaceGasFrame } from '../src/game/spaceGasInput.js';
import { createBeltGasLook, createRingGasLook, createSmokeGasLook, farEnvCpu } from '../src/3d/spaceGas/spaceGasBelt.js';

const style = resolvePortBuildingStyle('earth');
const ids = [...RING_ORDER.left, RING_ORDER.center, ...RING_ORDER.right];
const layouts = {};
for (const id of ids) {
  const plugin = (await import(`../dema/ring-dzielnice/${id}/index.js`)).default;
  layouts[id] = (await plugin.build({ style, whole: true, params: new URLSearchParams() })).layout;
}
const S = chainOffsets(layouts, RING_ORDER);
const ring = composeRing(ids.map((id) => ({ id, name: id, layout: layouts[id], S: S[id] })));
const P0 = { x: 7_080_000, y: 6_290_000 };
const { chimneys, index } = composeChimneys(ring.parts, ring.solids);
const field = createRingSmokeField({ chimneys, index, parts: ring.parts, solids: ring.solids, P0 });

test('dym: kominy tylko w zakładach z procesem cieplnym; komin stoi na bryle swojej dzielnicy (cokół też)', () => {
  for (const clean of ['elektronika', 'sklady', 'dworzec']) assert.equal(KOMINY[clean], undefined, `${clean} — zakład czysty bez kominów`);
  for (const id of ['fabryki', 'zbrojownia', 'port', 'huta']) assert.ok(KOMINY[id]?.length > 0, `${id} ma kominy`);
  const ids = new Set();
  for (const [part, list] of Object.entries(KOMINY)) {
    const solids = layouts[part].solids;
    for (const c of list) {
      assert.ok(!ids.has(c.id), `id ${c.id} powtórzone`);
      ids.add(c.id);
      assert.ok(c.soot >= 0 && c.fume >= 0 && c.soot + c.fume <= 1, `${c.id}: skład dymu`);
      if (c.own) {
        assert.ok(solids.some((q) => String(q.id).includes(c.solid)), `${c.id}: bryła ${c.solid} w dzielnicy`);
        continue;
      }
      assert.ok(c.top > c.base + 300, `${c.id}: komin wyższy od dachu`);
      // środek i cokół (r · 1,22 + 34) w bryłach dzielnicy (w którejkolwiek — dach albo pokład rzędu)
      const R = c.r * 1.22 + 34;
      const pts = [[c.s, c.v]];
      for (let k = 0; k < 8; k++) pts.push([c.s + Math.cos(k * Math.PI / 4) * R, c.v + Math.sin(k * Math.PI / 4) * R]);
      for (const [s, v] of pts) {
        const [x, z] = yardPoint(s, v, [0, 0]);
        assert.ok(solids.some((q) => pointInConvex(q.points, x, z)), `${c.id}: punkt (${Math.round(s)}, ${Math.round(v)}) poza bryłami ${part}`);
      }
    }
  }
});

test('dym: każdy komin ma wolny punkt opadania pod końcem toru kłębów (z wiatrem), poza ringiem', () => {
  // (etap 4b-b) zmienione oczekiwanie: liczba kominów z katalogu albo z układu dzielnicy (`layout.kominy` — huta z baterią
  // ma trzy kominy zamiast H-1 z katalogu); było: suma katalogu `KOMINY`
  assert.equal(chimneys.length, ids.reduce((a, id) => a + (layouts[id].kominy || KOMINY[id] || []).length, 0));
  const o = {};
  let downwind = 0;
  for (const c of chimneys) {
    assert.ok(c.land, `${c.id}: brak punktu opadania`);
    assert.ok(c.land.dist <= DYM_TUNE.landDrift + DYM_TUNE.landMax, `${c.id}: za daleko (${c.land.dist})`);
    assert.ok(index.clear(c.land.x, c.land.z, DYM_TUNE.landClear), `${c.id}: punkt opadania w bryle`);
    yardToArc(c.land.x, c.land.z, o);
    assert.ok(o.v > 0, `${c.id}: punkt opadania w ringu`);
    assert.ok(Math.abs(Math.hypot(c.wind[0], c.wind[1]) - 1) < 1e-9);
    if ((c.land.x - c.x) * c.wind[0] + (c.land.z - c.z) * c.wind[1] > 0) downwind++;
  }
  // jeden dym: warstwa w płaszczyźnie gry zaczyna się tam, dokąd płyną kłęby — dla większości kominów z wiatrem
  assert.ok(downwind >= chimneys.length - 2, `punkt opadania z wiatrem: ${downwind}/${chimneys.length}`);
  // struga w polu płynie z wiatrem
  for (const v of field.vents) {
    const c = chimneys.find((q) => q.id === v.id);
    assert.ok(Math.abs(v.dx - c.wind[0]) < 1e-9 && Math.abs(v.dy - c.wind[1]) < 1e-9, `${v.id}: kierunek strugi = wiatr`);
  }
  // wiatr wzdłuż ringu ku +s: w środku złożenia (s = 0) głównie +x
  const w = smokeWindDir(0, 3000, 40, 10);
  assert.ok(w[0] > 0.9 && w[1] > 0, `wiatr ${w}`);
});

function pack(camX, camY, zoomHalf = 4000) {
  const out = new Float64Array(SPACE_GAS_IN.size);
  const st = createSpaceGasInputState();
  packSpaceGasFrame(out, st, {
    dt: 1 / 60, camX, camY, halfW: zoomHalf * 16 / 9, halfH: zoomHalf, simTime: 1, renderTime: 1, physTick: 60, physHz: 60,
    field, scene: SPACE_GAS_SCENE.smoke, anchorX: field.anchorX, anchorY: field.anchorY, sunX: P0.x - 1e6, sunY: P0.y,
    windowCells: 256, cell: 64, iceTypes: DYM_VENT_TYPES, time: 3, enabled: true, giants: field.giants
  });
  return out;
}

test('dym: pole sceny `smoke` — przy fabrykach strugi kominów z sadzą i oparami, raster brył; przy dworcu pusto', () => {
  const I = SPACE_GAS_IN;
  const fab = chimneys.find((c) => c.id === 'F-A1');
  const out = pack(P0.x + fab.land.x, P0.y + fab.land.z);
  assert.equal(out[I.scene], SPACE_GAS_SCENE.smoke);
  assert.equal(out[I.active], 1);
  assert.ok(out[I.envMax] > 0.2, `obwiednia przy fabrykach ${out[I.envMax]}`);
  const n = out[I.jets] | 0;
  assert.ok(n >= 2, `strugi kominów w oknie: ${n}`);
  let soot = 0;
  for (let i = 0; i < n; i++) {
    const b = I.jetBase + i * I.jetStride;
    assert.ok(out[b + 5] > 0, 'wydajność strugi');
    assert.ok(out[b + 6] >= 0 && out[b + 7] >= 0 && out[b + 6] + out[b + 7] <= 1, 'udziały sadzy i oparów');
    soot += out[b + 6];
  }
  assert.ok(soot > 0, 'kominy fabryk niosą sadzę');
  assert.equal(out[I.rasterOn], 1, 'bryły dzielnic w rastrze przeszkód');
  // dworzec (koniec złożenia ku +s): daleko od zakładów — bez gazu
  const dw = ring.parts.find((p) => p.id === 'dworzec');
  const [x, z] = yardPoint(dw.sMax + 20000, 6000, [0, 0]);
  const far = pack(P0.x + x, P0.y + z);
  assert.equal(far[I.active], 0, 'za dworcem bez dymu');
  assert.equal(DYM_VENT_TYPES.has(DYM_VENT_TYPE), true);
});

test('dym: raster brył zwężony — teksel przy ścianie budowli zostaje gazem, środek bryły jest przeszkodą', () => {
  const g = field.giants.entries[0].giant;
  // środek bryły fabryk (hala walcowni)
  const p = ring.parts.find((q) => q.id === 'fabryki');
  const [x0, z0] = p.toWorld(...yardPoint(-5000, 6000, [0, 0]), [0, 0]);
  assert.equal(g.sampleWorld(P0.x + x0, P0.y + z0), -1, 'środek hali — przeszkoda');
  // brzegi zabudowy fabryk (krawędź bryły, za którą jest wolna przestrzeń): 20 j. w głąb bryły — wolne dla gazu
  let edges = 0;
  for (const q of ring.solids) {
    if (q.part !== 'fabryki') continue;
    const n = q.points.length;
    for (let i = 0; i < n; i++) {
      const [ax, az] = q.points[i], [bx, bz] = q.points[(i + 1) % n];
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const l = Math.hypot(bx - ax, bz - az);
      if (l < 400) continue;
      let nx = (bz - az) / l, nz = -(bx - ax) / l;
      if (pointInConvex(q.points, mx + nx * 5, mz + nz * 5)) { nx = -nx; nz = -nz; }
      if (index.inside(mx + nx * 30, mz + nz * 30)) continue;      // krawędź wewnętrzna (sąsiednia bryła)
      const ix = mx - nx * 20, iz = mz - nz * 20;
      if (!index.inside(ix, iz)) continue;
      assert.equal(g.sampleWorld(P0.x + ix, P0.y + iz), 1, `${q.id}: przy licu — gaz (zwężenie rastra)`);
      edges++;
    }
  }
  assert.ok(edges > 20, `sprawdzone brzegi: ${edges}`);
});

test('dym: kłęby płyną z wiatrem, nie wyżej niż sufit nad wylotem, gasną przed końcem życia; bez NaN; huta na żywo — bez H-1', () => {
  const PF = DYM_PUFF, PN = DYM_PUFF_N;
  const pl = createChimneyPlumes({ chimneys, seed: 1234 });
  for (let i = 0; i < 20 * 30; i++) pl.step(1 / 30);
  assert.ok(pl.st.alive > 50, `kłęby: ${pl.st.alive}`);
  let along = 0, n = 0, hMax = -Infinity;
  for (let i = 0; i < pl.cap; i++) {
    const q = i * PN;
    if (!pl.P[q + PF.alive]) continue;
    for (const k of ['x', 'h', 'z', 'r', 'tau', 'm', 'soot', 'fume']) assert.ok(Number.isFinite(pl.P[q + PF[k]]), `${k} skończone`);
    const c = pl.emitters[pl.P[q + PF.em] | 0];
    const h = pl.P[q + PF.h];
    const ceil = Math.max(c.topZ + 3, Math.min(c.topZ + DYM_TUNE.riseMax, DYM_TUNE.puffCeil));
    assert.ok(h >= c.topZ && h <= ceil + 1e-9, `${c.id}: kłąb między wylotem a sufitem (${h.toFixed(1)})`);
    hMax = Math.max(hMax, h - c.topZ);
    assert.equal(pl.P[q + PF.soot], c.soot, 'kłąb niesie skład komina');
    along += (pl.P[q + PF.x] - c.x) * c.wind[0] + (pl.P[q + PF.z] - c.z) * c.wind[1];
    n++;
  }
  assert.ok(along / n > 100, `kłęby znoszone z wiatrem (śr. ${Math.round(along / n)} j.)`);
  assert.ok(hMax > 20, `kłęby się unoszą (${hMax.toFixed(1)} j.)`);
  // widoczność: miękkie wejście u wylotu, pełna w środku życia, 0 na końcu — przejmuje warstwa w płaszczyźnie gry
  assert.equal(pl.fadeOf(0), 0);
  assert.equal(pl.fadeOf(DYM_TUNE.puffLife * 0.4), 1);
  assert.equal(pl.fadeOf(DYM_TUNE.puffLife), 0);
  // kamera gry przy pełnym zbliżeniu (zoom 3,2, okno 1 080 px: 535 j. nad płaszczyzną, bliska płaszczyzna 100 j.)
  assert.ok(DYM_TUNE.puffCeil < 535 - 100, 'sufit kłębów poniżej bliskiej płaszczyzny kamery');
  for (const c of chimneys) {
    if (c.own) continue;
    assert.ok(c.topZ + DYM_TUNE.riseMax <= DYM_TUNE.puffCeil, `${c.id}: kominy dzielnic wznoszą kłęby o pełne riseMax`);
  }
  const live = createChimneyPlumes({ chimneys, skip: (c) => c.own });
  assert.equal(live.emitters.some((c) => c.id === 'H-1'), false);
  // powtarzalność z ziarna
  const a = createChimneyPlumes({ chimneys, seed: 7 }), b = createChimneyPlumes({ chimneys, seed: 7 });
  for (let i = 0; i < 90; i++) { a.step(1 / 30); b.step(1 / 30); }
  assert.deepEqual(Array.from(a.P), Array.from(b.P));
});

test('dym: obraz kłębów — WGSL w Node, jeden rysunek, poza kołem kwadu gęstość 0, kolejność od najdalszego', async () => {
  const THREE = await import('three/webgpu');
  const { KlebyDymu, KLEB_STRIDE } = await import('../dema/ring-dzielnice/kit/dymKlebyTSL.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const root = new THREE.Group();
  const o = new KlebyDymu({ root, cap: DYM_TUNE.puffCap });
  const m = o.mesh;
  const bld = renderer.backend.createNodeBuilder(m, renderer);
  bld.material = m.material; bld.scene = new THREE.Scene(); bld.camera = new THREE.PerspectiveCamera(); bld.context.material = m.material;
  bld.build();
  assert.ok(bld.vertexShader.length > 200 && bld.fragmentShader.length > 200);
  assert.ok(!/NaN|Infinity/.test(bld.fragmentShader + bld.vertexShader));
  assert.ok(!/\bpow\(/.test(bld.fragmentShader), 'bez pow() (ujemna podstawa = NaN w WGSL)');
  assert.equal(root.children.length, 1, 'jedna siatka na wszystkie kominy');
  // wygląd sceny dymu warstwy gazu przechodzi na kłęby (jeden dym)
  const look = createSmokeGasLook();
  o.setLook(look);
  assert.deepEqual(o.U.alb0.value.toArray(), look.albedo[0]);
  // bufor klatki: liczba instancji = żywe kłęby, kolejność od najdalszego od kamery, widoczność z modelu
  const pl = createChimneyPlumes({ chimneys, seed: 5 });
  for (let i = 0; i < 10 * 30; i++) pl.step(1 / 30);
  const cam = [chimneys[0].x, 3000, chimneys[0].z];
  o.frame(pl, cam);
  assert.equal(o.count, pl.st.alive);
  assert.equal(o.geometry.instanceCount, pl.st.alive);
  let prev = Infinity, ok = true;
  for (let k = 0; k < o.count; k++) {
    const d = o.data;
    const b = k * KLEB_STRIDE;
    const dd = (d[b] - cam[0]) ** 2 + (d[b + 1] - cam[1]) ** 2 + (d[b + 2] - cam[2]) ** 2;
    if (dd > prev * (1 + 1e-5)) ok = false;
    prev = dd;
    if (!(d[b + 7] >= 0 && d[b + 7] <= 1)) ok = false;
  }
  assert.ok(ok, 'kłęby od najdalszego, widoczność 0…1');
});

test('dym: struga sceny dymu wolna i szeroka, bez pyłu; pas i ring — dawna struga gejzeru i pył', () => {
  const k = createSmokeGasLook();
  assert.ok(k.vent && k.vent.speed < 100 && k.vent.vol > 0, 'dym osiada i rozpływa się, nie tryska');
  assert.equal(k.dust, false);
  for (const look of [createBeltGasLook(), createRingGasLook()]) {
    assert.equal(look.vent, undefined, 'pas i ring bez nadpisania strugi');
    assert.notEqual(look.dust, false, 'pas i ring z pyłem');
  }
});

test('dym: bryły kominów — trzon nad korytarzem lotu w zestawie fg, wylot na wysokości z katalogu, bez NaN', () => {
  for (const [part, list] of Object.entries(KOMINY)) {
    const own = list.filter((c) => !c.own);
    if (!own.length) continue;
    const sc = buildChimneyScene(own);
    assert.equal(sc.rig.stacks.length, own.length);
    let fg = 0;
    for (const set of Object.values(sc.sets)) for (const arr of Object.values(set)) for (const v of arr) assert.ok(Number.isFinite(v), `${part}: NaN w bryłach`);
    for (const arr of Object.values(sc.sets.fg)) fg += arr.length;
    assert.ok(fg > 0, `${part}: trzon górny w fg`);
    for (const s of sc.rig.stacks) assert.ok(s.split >= 400 && s.split < s.top, `${s.id}: podział trzonu na spodzie korytarza lotu`);
  }
});

test('dym: wygląd sceny — górna połowa warstwy pod dachami rzędów, pas i ring bez mgiełki równej (pole dalekie bez zmian)', () => {
  const k = createSmokeGasLook();
  assert.ok(k.upperZ < k7HeightToZ(250) && k.upperZ > 15, `górna połowa ${k.upperZ} między efektami gry a wierzchem rzędów`);
  assert.ok(k.flat > 0 && k.flat <= 1);
  // pas i ring: flat brak → lustro pola dalekiego bit w bit jak z flat 0
  for (const look of [createBeltGasLook(), createRingGasLook()]) {
    assert.ok(!(look.flat > 0));
    const a = farEnvCpu(1234, -5678, 10, 20, 0.7, 0.3, look, [0, 0, 0, 0]);
    const b = farEnvCpu(1234, -5678, 10, 20, 0.7, 0.3, { ...look, flat: 0 }, [0, 0, 0, 0]);
    assert.deepEqual(a, b);
  }
  // mgiełka równa: dym w obwiedni także tam, gdzie pas ma przerwę między ławicami (z1…z3 → 0)
  let zeros = 0, hazy = 0;
  for (let i = 0; i < 400; i++) {
    const x = i * 977.3, y = -i * 613.1;
    const p = farEnvCpu(x, y, 0, 0, 0.8, 0.1, createRingGasLook(), [0, 0, 0, 0]);
    const s = farEnvCpu(x, y, 0, 0, 0.8, 0.1, k, [0, 0, 0, 0]);
    if (p[0] + p[1] + p[2] < 1e-3) { zeros++; if (s[0] + s[1] + s[2] > 0.1) hazy++; }
  }
  assert.ok(zeros > 0 && hazy === zeros, `mgiełka w przerwach ławic: ${hazy}/${zeros}`);
});

// ---------------------------------------------------------------------------
// HUTA Z BATERIĄ TRZECH PIECÓW (etap 4b-a): układ dzielnicy `buildHutaDistrictLayout({ bateria: true })` niesie katalog
// kominów `layout.kominy` = H-1…H-3 (po jednym na kocioł); w złożeniu bez baterii — H-1 jak dotąd.
const { buildHutaDistrictLayout } = await import('../dema/ring-dzielnice/huta/dzielnica.js');
const { KOMINY_B, KOMINY_WYLOT, DZIELNICA_B } = await import('../dema/ring-dzielnice/huta/kompleks/ukladBaterii.js');
const { drawZ } = await import('../dema/ring-dzielnice/huta/kompleks/uklad.js');
const { KOMINY_HUTA_BATERIA } = await import('../dema/ring-dzielnice/kit/dym.js');

test('dym (huta z baterią): trzy kominy na swoich bryłach, wylot jak rysunek komina, wydatek razem jak jeden kocioł, wolne punkty opadania', () => {
  const hb = buildHutaDistrictLayout({ bateria: true });
  assert.equal(hb.kominy, KOMINY_HUTA_BATERIA);
  const lay = { ...layouts, huta: hb };
  const ringB = composeRing(ids.map((id) => ({ id, name: id, layout: lay[id], S: S[id] })));
  const { chimneys: cb, index: ib } = composeChimneys(ringB.parts, ringB.solids);
  const huta = cb.filter((c) => c.part === 'huta');
  assert.deepEqual(huta.map((c) => c.id), ['H-1', 'H-2', 'H-3']);
  assert.equal(KOMINY_HUTA_BATERIA.length, KOMINY_B.length);
  let gain = 0;
  huta.forEach((c, i) => {
    const U = KOMINY_B[i];
    const def = KOMINY_HUTA_BATERIA[i];
    assert.ok(c.own && def.solid === `HUTA komin ${U.id}`, `${c.id}: bryła komina ${U.id}`);
    assert.ok(hb.solids.some((q) => q.id === def.solid), `${c.id}: bryła ${def.solid} w dzielnicy`);
    // środek bryły = trzon komina baterii (układ dzielnicy: x kompleksu + DX)
    assert.ok(Math.abs(c.local[0] - (U.stack.x + DZIELNICA_B.dx)) < 1e-6 && Math.abs(c.local[1] - U.stack.z) < 1e-6, `${c.id}: miejsce ${c.local}`);
    // wylot na wysokości rysunku komina (K-7 → konwencja gry)
    assert.ok(Math.abs(c.topZ - drawZ(KOMINY_WYLOT[i][1] - 116)) < 1, `${c.id}: wylot ${c.topZ} wobec ${drawZ(KOMINY_WYLOT[i][1] - 116)}`);
    assert.ok(c.land, `${c.id}: brak punktu opadania`);
    assert.ok(ib.clear(c.land.x, c.land.z, DYM_TUNE.landClear), `${c.id}: punkt opadania w bryle`);
    const o = {};
    yardToArc(c.land.x, c.land.z, o);
    assert.ok(o.v > 0, `${c.id}: punkt opadania w ringu`);
    assert.ok((c.land.x - c.x) * c.wind[0] + (c.land.z - c.z) * c.wind[1] > 0, `${c.id}: punkt opadania pod wiatr`);
    gain += c.gain;
  });
  assert.ok(Math.abs(gain - KOMINY.huta[0].gain) < 1e-12, `suma wydatków ${gain}`);
  // pozostałe kominy ringu bez zmian
  const rest = (list) => list.filter((c) => c.part !== 'huta').map((c) => [c.id, c.x, c.z, c.land && c.land.x, c.land && c.land.z]);
  assert.deepEqual(rest(cb), rest(chimneys));
  // pole dymu i kłęby: trzy strugi huty, huta na żywo — bez kłębów H-1…H-3 (własne smugi kompleksu)
  const fb = createRingSmokeField({ chimneys: cb, index: ib, parts: ringB.parts, solids: ringB.solids, P0 });
  assert.deepEqual(fb.vents.filter((v) => v.id.startsWith('H-')).map((v) => v.id), ['H-1', 'H-2', 'H-3']);
  const live = createChimneyPlumes({ chimneys: cb, skip: (c) => c.own });
  assert.equal(live.emitters.some((c) => c.part === 'huta'), false);
});

// (etap 4b-b) zmienione oczekiwanie: złożenie DOMYŚLNE ma hutę z baterią (trzy kominy H-1…H-3 z układu); jeden komin H-1
// z katalogu — wariant `?bateria=0` (`{ bateria: false }`)
test('dym (huta): złożenie domyślne — bateria, trzy kominy z układu; bez baterii — jeden komin huty H-1 z katalogu', () => {
  assert.equal(layouts.huta.kominy, KOMINY_HUTA_BATERIA);
  assert.deepEqual(chimneys.filter((c) => c.part === 'huta').map((c) => c.id), ['H-1', 'H-2', 'H-3']);
  const h1 = buildHutaDistrictLayout({ bateria: false });
  assert.equal(h1.kominy, undefined);
  const ring1 = composeRing(ids.map((id) => ({ id, name: id, layout: id === 'huta' ? h1 : layouts[id], S: S[id] })));
  const { chimneys: c1 } = composeChimneys(ring1.parts, ring1.solids);
  const h = c1.filter((c) => c.part === 'huta');
  assert.deepEqual(h.map((c) => [c.id, c.gain]), [['H-1', KOMINY.huta[0].gain]]);
  // pozostałe kominy ringu (i ich punkty opadania) te same przy obu wariantach huty
  const rest = (list) => list.filter((c) => c.part !== 'huta').map((c) => [c.id, c.x, c.z, c.land && c.land.x, c.land && c.land.z]);
  assert.deepEqual(rest(c1), rest(chimneys));
});
