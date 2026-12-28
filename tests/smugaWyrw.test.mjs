// Para i dym z rozdarć kadłuba (`src/3d/smugaWyrw/`, `src/gra/wnetrznosci/smugaWyrw.js`): brzeg dziury, próżnia, tor w powietrzu, bryła, shader.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import '../src/3d/tsl/pamiecTypow.js';
import { daneModelu, saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { DYSZ, brzegDziury, ilePowietrza, moceDymu, moceParzy } from '../src/3d/smugaWyrw/zrodla.js';
import { PIETRO, odlegloscCpu, polowkiPola, przeliczPole, wypchnijCpu } from '../src/3d/smugaWyrw/poleKadluba.js';
import { OKRES, SZUM, Smuga3D, drogaCpu } from '../src/3d/smugaWyrw/smuga3D.js';
import { SmugaWyrw } from '../src/gra/wnetrznosci/smugaWyrw.js';
import { ORBITA } from '../src/game/planeta21/uklad.js';

const BEZ = { skip: saDaneOkretow ? false : 'brak danych okrętów' };

const GLEBIA = () => new THREE.DepthTexture(1, 1);
test('kod karty buduje się i mieści w limitach', () => {
  const S = new Smuga3D(new THREE.Vector3(0, 0, 1), new THREE.Group(), GLEBIA(), 64), canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const r = new THREE.WebGPURenderer({ canvas }); r.hasFeature = () => false; r.backend.renderer = r;
  for (const { geometry, material } of [S.siatka, S.quadGlebi, S.nakladka]) {
    const b = r.backend.createNodeBuilder(new THREE.Mesh(geometry, material), r);
    b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material; b.lightsNode = r.lighting.getNode(b.scene);
    b.build();
    for (const k of [b.vertexShader, b.fragmentShader]) { assert.ok(k.length > 300, material.name); assert.ok(!/NaN|undefined/.test(k), material.name); assert.ok((k.match(/var<uniform>/g) || []).length <= 12); }
    assert.ok(!/textureSample\(/.test(b.vertexShader), 'w wierzchołkach tylko próbki z podanym poziomem');
    assert.ok(!material.depthTest && !material.depthWrite, 'głębię sceny czyta się z tekstury');
  }
  const m = S.nakladka.material;
  assert.deepEqual([m.blendSrcAlpha, m.blendDstAlpha], [THREE.ZeroFactor, THREE.OneFactor], 'alfa celu sceny niesie znaczniki Słońca');
});

test('wzór nie przeskakuje, gdy zwinie się początek pierścienia: okresy szumu dzielą połowę OKRES', () => {
  SZUM.forEach((p, i) => assert.equal((OKRES / 2) % (i ? 3 * p : p), 0, 'okres ' + p));
});

test('powietrze: w próżni nic, przy ziemi pełna smuga, para gaśnie, dym narasta i wypala się', () => {
  assert.equal(ilePowietrza(0), 0); assert.equal(ilePowietrza(0.001), 0); assert.equal(ilePowietrza(1.2), 1);
  assert.ok(ilePowietrza(0.02) > 0.1 && ilePowietrza(0.02) < 0.9);
  assert.ok(moceParzy(0) > 0.95 && moceParzy(1) < moceParzy(0.2) && moceParzy(4) === 0);
  assert.ok(moceDymu(0.2, 1) === 0 && moceDymu(4, 1) > 0.95 && moceDymu(30, 0.3) < moceDymu(30, 0.8) && moceDymu(60, 0) === 0);
});

test('tor porcji: powietrze zatrzymuje ją w miejscu, wiatr niesie, ciepły dym się wznosi', () => {
  const p = drogaCpu([0, 0, 0], [900, 0, 0], [10, 0, 0], [0, 0, 1], 1.5, 12, 6);
  assert.ok(p[0] > 60 && p[0] < 900 / 1.5 + 80, 'z 5,4 km drogi okrętu zostaje kilkaset metrów: ' + p[0]);
  assert.ok(p[2] > 40 && p[2] < 72);
});

test('brzeg dziury: dysze stoją na blachach, które zostały, i otaczają otwór', BEZ, async () => {
  const d = await daneModelu('bellator'), M = d.M, A = d.glb.trafienia.aabb, kotwy = new Int32Array(DYSZ), lok = new Float64Array(DYSZ * 3);
  let sprawdzone = 0;
  for (let o = 0; o < M.n && sprawdzone < 40; o += 7) {
    if (M.typ[o] !== 0 || M.rozmiar[o] < 30) continue;
    const stan = new Uint8Array(M.n); stan[o] = 1;
    const c = M.srodek.slice(o * 3, o * 3 + 3), r = Math.min(45, Math.max(10, 0.45 * M.rozmiar[o])), l = Math.hypot(c[1], c[2]) || 1;
    const n = brzegDziury(M, A, stan, c[0], c[1], c[2], 0, c[1] / l, c[2] / l, r, kotwy, lok);
    assert.equal(n, DYSZ, 'płyta ' + o);
    const sr = [0, 0, 0];
    for (let k = 0; k < n; k++) {
      assert.notEqual(kotwy[k], o, 'kotwa na płycie, która odpadła');
      assert.equal(stan[kotwy[k]], 0);
      const e = Math.hypot(lok[k * 3] - c[0], lok[k * 3 + 1] - c[1], lok[k * 3 + 2] - c[2]);
      assert.ok(e > 0.15 * r && e < 1.75 * r + 8, `dysza ${e.toFixed(1)} m od środka przy promieniu ${r.toFixed(1)}`);
      for (let a = 0; a < 3; a++) sr[a] += (lok[k * 3 + a] - c[a]) / n;
    }
    assert.ok(Math.hypot(...sr) < 0.9 * r, 'dysze nie stoją po jednej stronie');
    sprawdzone++;
  }
  assert.ok(sprawdzone > 20);
});

test('porcja nie zostaje w kadłubie: pole odległości wypycha ją na zewnątrz', BEZ, async () => {
  const d = await daneModelu('bellator'), ob = d.obrys, F = przeliczPole(d.glb.trafienia, ob);
  assert.equal(F.length, PIETRO);
  assert.ok(odlegloscCpu(F, ob, (ob.x0 + ob.x1) / 2, 0, ob.z1 + 300) > 250 && polowkiPola(F).length === PIETRO);
  let ile = 0, wSrodku = 0, zle = 0, g = 1;
  const los = () => (g = g * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 3000; i++) {
    const q = [ob.x0 + los() * (ob.x1 - ob.x0), ob.y0 + los() * (ob.y1 - ob.y0), ob.z0 + los() * (ob.z1 - ob.z0)], s = odlegloscCpu(F, ob, ...q);
    if (s > 0) continue;
    ile++;
    const po = wypchnijCpu(F, ob, q, 15);
    assert.ok(Number.isFinite(po));
    if (po < 0) wSrodku++;
    if (po < 7) zle++;
  }
  assert.ok(ile > 600, 'punktów w bryle ' + ile);
  assert.ok(wSrodku / ile < 0.04 && zle / ile < 0.15, `w środku zostało ${wSrodku}, za blisko ${zle} z ${ile}`);
});

/** Strona z jednym okrętem nad planetą `k` na wysokości h; rama obrazu = rama rdzenia. */
async function strona(k, h, v = [0, 0, 0]) {
  const sc = await scenaAi('bellator'), g = sc.gracz, X = k.x + k.R + h, u = { X: 5000, Y: -3000 };
  g.ustawPoze(X - u.X, -k.y - u.Y, 0, 0, ...v);
  const ctx = { u, fiz: { okrety: [g], gracz: g, atmosfera: null, spadki: null }, lot21: { k }, okr3d: { grupa: new THREE.Group(), kierunekSlonca: new THREE.Vector3(0.6, 0.2, 0.77).normalize(), obrazOkretu: () => null } };
  const S = new SmugaWyrw(ctx);
  S.obraz.wezModel = () => null;      // pole kadłuba ma własny test, tu szkoda ćwierci sekundy
  return { sc, g, ctx, S };
}
const ZIEMIA = { id: 'earth', x: 1e6, y: -2e6, R: 6371000 }, LUNA = { id: 'luna', x: 1e6, y: -2e6, R: 1728400 };
const cam = { position: new THREE.Vector3(), fov: 50, viewW: 1600, viewH: 900 };

test('w próżni i na Lunie smugi nie ma, a w powietrzu jest i zostaje na torze okrętu', BEZ, async () => {
  for (const [k, h] of [[LUNA, 3000], [ZIEMIA, ORBITA + 60000]]) {
    const { S, g } = await strona(k, h);
    S.dodaj(g, 0, 40, 10, 0, 0.8, 0.6, 26, 1, 0);
    const zapas = S.rany.find(w => w.ok).zapas;
    for (let i = 1; i <= 120; i++) S.klatka(i / 60, cam);
    assert.equal(S.stats().porcje, 0, k.id); assert.equal(S.obraz.siatka.visible, false);
    assert.equal(S.rany.find(w => w.ok).zapas, zapas, 'bez powietrza nic się nie wypala');
  }
  // Lot po łuku: narodziny porcji leżą na torze okrętu, a nie na prostej za nim.
  const { S, g, ctx } = await strona(ZIEMIA, 3000, [0, 300, 0]);
  S.dodaj(g, 0, 40, 10, 0, 0.8, 0.6, 26, 1, 0);
  const b = g.model.bodies[0], tor = [];
  let mx = b.pos.x, my = b.pos.y;                       // `ustawPoze` bierze początek modelu, a nie środek masy
  for (let i = 1; i <= 300; i++) {
    const kat = i / 60 * 0.5, vx = -300 * Math.sin(kat), vy = 300 * Math.cos(kat);
    mx += vx / 60; my += vy / 60;
    g.ustawPoze(mx, my, 0, Math.PI / 2 + kat, vx, vy, 0);
    tor.push([b.pos.x, b.pos.y, b.pos.z]);
    S.klatka(i / 60, cam);
  }
  const st = S.stats(), D = S.obraz.pula.dane, p0 = S.obraz.poczatek;
  assert.ok(st.porcje > 500 && st.widac, JSON.stringify(st));
  assert.ok(st.porcje < 13500);
  let naj = 0;
  for (let i = 0; i < S.obraz.pula.uzyte; i++) {
    const o = i * 20;
    for (let q = 0; q < 20; q++) assert.ok(Number.isFinite(D[o + q]), `porcja ${i}, pole ${q}`);
    if (D[o + 3] + D[o + 7] < 5) continue;      // wygasłe nie jadą za początkiem pierścienia
    const T = tor[Math.min(299, Math.max(0, Math.round(D[o + 3] * 60) - 1))];
    naj = Math.max(naj, Math.hypot(D[o] + p0[0] - T[0], D[o + 1] + p0[1] - T[1], D[o + 2] + p0[2] - T[2]));
  }
  assert.ok(naj < g.d.obrys.x1 - g.d.obrys.x0, 'porcje rodzą się przy okręcie: ' + naj);
  // początek pierścienia i wiatr zwinięte w okres szumu
  for (const v of S.obraz.U.faza.value.toArray()) assert.ok(v >= 0 && v < OKRES);
  // wyłącznik i reset
  S.ustaw(false); S.klatka(5.1, cam); assert.equal(S.obraz.siatka.visible, false);
  S.ustaw(true); S.poResecie(); assert.equal(S.rany.filter(w => w.ok).length, 0);
  assert.equal(ctx.okr3d.grupa.children.length, 0, 'porcje mają własną scenę, świat ich nie rysuje');
});

test('rozdarcia: sąsiednie łączą się w jedno, nadmiar wypiera najsłabsze, okręt usunięty nie dymi', BEZ, async () => {
  const { S, g, ctx } = await strona(ZIEMIA, 3000);
  for (let i = 0; i < 5; i++) S.dodaj(g, i * 8, 40, 10, 0, 1, 0, 26, 1, i * 0.1);
  assert.equal(S.rany.filter(w => w.ok).length, 1);
  for (let i = 0; i < 12; i++) S.dodaj(g, -400 + i * 130, 40, 10, 0, 1, 0, 26, 1, 1);
  assert.ok(S.rany.filter(w => w.ok).length <= 7);
  ctx.fiz.okrety = [];
  S.klatka(2, cam);
  assert.equal(S.rany.filter(w => w.ok).length, 0);
});
