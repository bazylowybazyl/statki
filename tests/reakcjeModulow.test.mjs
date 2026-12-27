import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, float, vec3, uniform } from 'three/tsl';
import { piksele, srodowisko, zbuduj } from './helpers/swiatlaProbne.mjs';
import { PulaSladow } from '../src/3d/okretySzkielet/sladyTrafienTSL.js';
import { daneModelu } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { ZD_TRAF } from '../src/okrety-szkielet/walka/walka.js';
import { RODZAJE_MODULOW } from '../src/okrety-szkielet/wnetrznosci/moduly.js';
import { ActiveCarrier } from '../src/game/carrierVelocity.js';
import { SimClock } from '../src/game/simClock.js';
import { ustawSlady, zapiszSlady } from '../src/gra/walka/sladyTrafien.js';
import { TrafieniaRakiet } from '../src/gra/walka/trafieniaRakiet.js';
import { utworzEfektyBomb } from '../src/3d/bomby/efektyBomb3D.js';
import { LightGrid } from '../src/3d/fx/lightGrid.js';
import { Pool, BSTRIDE } from '../src/3d/weapons/gpuFx.js';
import { JET } from '../src/3d/damageFx/gasJet.js';
import { ZasilanieObrazu } from '../src/3d/okretySzkielet/zasilanie.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';
import { WyrwyOkretu } from '../src/3d/okretySzkielet/swiatloWyrw.js';
import { SwiatloWyrw } from '../src/3d/okretySzkielet/swiatloWyrw3D.js';
import { rodzajEmisji } from '../src/3d/okretySzkielet/emisjaModulow.js';
import { srodekModulu } from '../src/3d/okretySzkielet/modulyOkretu.js';
import { SladyOkretu, NA_OBIEKT, NA_PLYTE, SLAD, cieplo } from '../src/3d/okretySzkielet/sladyTrafien.js';

const d = await daneModelu('bellator', true);
const baza = new ScenaSzkieletu({ bellator: d }, { gracz: 'bellator', szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie' }).gracz;
const X = 1e7, Y = -5e6;
function bitwa(n = 1) {
  const fx = new SwiatloWyrw(), grid = new LightGrid(), kamera = new THREE.PerspectiveCamera();
  kamera.position.set(X, Y, 2300); kamera.updateMatrixWorld();
  const sw = { obrazy: [], fiz: {}, grupa: new THREE.Group(), poId: new Map(), zasoby: {}, swiatloWyrw: fx };
  const wybuchy = [], panel = new Map(), ctx = { fiz: { czas: 0 }, u: { X, Y }, okr3d: sw, wybuch: o => wybuchy.push({ ...o }),
    przelaczniki: { dodaj(w) { panel.set(w.id, w); return w.domyslna; } } };
  const rakiety = new TrafieniaRakiet();
  ustawSlady(ctx, { trafienia: rakiety, efekty: { klebZRekordu() {} } });
  const F = { origin: { x: X, y: Y, simEpoch: 0 }, time: 0 };
  const jet = new Pool(F, 'jet', 4096, 8, 7), spark = new Pool(F, 'spark', 4096, 6, 5);
  const debris = new Pool(F, 'debris', 4096, 7, 6);
  fx.reakcje.fx.gaz = { ctx: { jet, gpu: { spark, debris } } };
  for (let i = 0; i < n; i++) {
    const ok = { ...baza, id: i, dzialajacy: true, wnStan: { rdzen: 1 }, stan: { ...baza.stan, stan: baza.stan.stan.slice() } };
    const b = baza.model.bodies[0];
    ok.model = Object.create(baza.model);
    ok.model.bodies = [{ ...b, vel: { x: 137.25, y: -82.44, z: 0 } }];
    const grupa = new THREE.Group(), zasilanie = new ZasilanieObrazu(d);
    grupa.position.set(X + 8*i, Y, 0); grupa.updateMatrixWorld(); zasilanie.ustaw(ok);
    const slady = new SladyOkretu({ dane: new Float32Array(NA_OBIEKT * d.M.n), zmiana() {} }, 0, d.M.n);
    const S = slady.swiatlo = new WyrwyOkretu(ok), R = S.moduly, U = new THREE.Vector4();
    const ob = { d, okret: ok, drg: wartosciDrgan(), bryly: new Map([[ok.sz, { kol: null }]]),
      partie: { grupa, zasilanie, slady, u: { moduly: { value: U } } }, S, R, U };
    sw.obrazy.push(ob); sw.poId.set(i, ob);
  }
  function krok(t) {
    jet.burstCount = jet.total = spark.burstCount = spark.total = debris.burstCount = debris.total = 0;
    fx.reakcje.spawn(sw, t);
    grid.begin(X, Y);
    fx.klatka(sw, grid, kamera, t);
  }
  function traf(rodzaj, t = 10, id = 0) {
    const ob = sw.obrazy[id], m = ob.R.lista.find(q => RODZAJE_MODULOW[q.rodzaj] === rodzaj);
    const T = new Float64Array(ZD_TRAF);
    T.set(ob.okret.model.zRamy(m.x0 + 1, m.y0, m.z0, [0,0,0]));
    T[10] = id; T[14] = m.o; T[9] = -1;
    ctx.fiz.czas = t;
    zapiszSlady(ctx, { nTrafien: 1, trafienia: T });
    return m;
  }
  return { fx, sw, grid, panel, jet, spark, debris, krok, traf, wybuchy, rakiety, ob: sw.obrazy[0] };
}

test('Bellator z grodziami ma 6 rodzajów materiałów, szczeliny pokrywają się z komorą i zastępują odblask', () => {
  const { ob, krok, fx } = bitwa(), { R, S, U } = ob;
  assert.deepEqual(d.glb.partie.map(P => rodzajEmisji(d.moduly, P)).filter(Boolean).sort(), [1,2,3,4,5,6]);
  for (const m of R.lista) assert.ok(srodekModulu(m, ob.okret.stan));
  const r = R.reaktor;
  for (const a of ['x','y','z']) assert.ok(Math.abs(S.komory.rdzen[a] - r[a]) < 0.01);
  krok(0); assert.equal(U.x + U.y, 0);
  S.oderwanie(0, r.x, r.y - 35, r.z, 0);
  krok(10); assert.equal(fx.stat.odblaski, 1);
  const k = U.x; krok(11); assert.ok(U.x > 0 && U.x !== k);
  ob.okret.wnStan.rdzenZniszczony = true; krok(12);
  assert.equal(U.x, 0); assert.equal(fx.stat.odblaski, 0);
});

test('ZD_TRAF[14] uruchamia iskry i łuk do żeber, utrata kondensatora daje pojedyncze rozładowanie', () => {
  const { ob, krok, fx, traf, spark } = bitwa();
  traf('reaktor'); const m = traf('kondensator');
  krok(10.5);
  assert.equal(fx.reakcje.zajete, 2);
  assert.ok(fx.luki.ile && fx.luki.buf.array[3] < 0 && spark.total > 0);
  const n = fx.luki.ile;
  krok(10.5); assert.equal(spark.total, 0);
  ob.okret.stan.stan[m.o] = 1; krok(10.6);
  assert.ok(spark.total >= 92);
  krok(10.7); assert.ok(fx.luki.ile > n);
  ob.okret.stan.stan[m.o] = 2; krok(11.5);
  assert.equal(fx.luki.ile, 0);
  traf('kondensator', 13); krok(13.5);
  assert.equal(m.utrata, 10.6); assert.equal(m.trwa, false);
});

test('paliwo zapala się po wyrzucie, tunel gaśnie od trafienia, upust i pożar ustają', () => {
  const { ob, krok, traf, jet } = bitwa();
  const m = traf('paliwo'), tunel = traf('tunel');
  ob.S.oderwanie(0, m.x0 + 1, m.y0 + 60, m.z0, 10);
  ob.S.oderwanie(m.o, m.x0, m.y0, m.z0, 10);
  ob.okret.stan.stan[m.o] = 1;
  krok(10.1);
  assert.equal(ob.S.lista[0].n, 1);
  assert.ok(m.p[4] > 0.99, 'wylot w stronę wyrwy w poszyciu');
  assert.ok(jet.total > 0 && m.czas >= 8 && m.czas <= 12);
  const rodzaje = () => Array.from({ length: jet.burstCount }, (_, i) => jet.bursts[4 * BSTRIDE * i + 3]);
  assert.ok(rodzaje().includes(JET.ICE) && !rodzaje().includes(JET.PLASMA));
  const U = ob.U, r = U.w;
  assert.ok(Math.abs(U.z - tunel.x0 - 1) < 1e-4);
  krok(10.5); assert.ok(U.w > r && rodzaje().includes(JET.PLASMA));
  assert.ok(jet.bursts.every(Number.isFinite));
  assert.equal(ActiveCarrier.vx, 0);
  krok(15); assert.ok(m.trwa && !tunel.trwa);
  krok(22.1); assert.equal(jet.total, 0);
  ob.partie.slady.napraw(tunel.o); krok(23); assert.equal(U.w, -1);
});

test('serie amunicji bez powtórki po utracie, bez odrywania wieży, z możliwością naprawy', () => {
  const { ob, krok, traf, wybuchy, rakiety, spark, debris } = bitwa();
  const m = traf('tempest'), r = traf('rakiety');
  ob.S.oderwanie(0, r.x, r.y + 42, r.z, 7);
  krok(10.1); assert.equal(wybuchy.length + rakiety.n, 2); assert.ok(spark.total > 0);
  assert.ok(debris.total > 0 && debris.bursts[9] > 0.99);
  krok(10.1); assert.equal(wybuchy.length + rakiety.n, 2); assert.equal(debris.total, 0);
  ob.okret.stan.stan[m.o] = 3;
  traf('tempest', 10.2);
  for (let j = 1; j <= 30; j++) krok(10.1 + j / 10);
  assert.ok(m.odpalone >= 4 && m.odpalone <= 8 && r.odpalone >= 3 && r.odpalone <= 4);
  assert.equal(wybuchy.length, m.odpalone);
  assert.equal(rakiety.n, r.odpalone);
  for (const w of wybuchy) {
    assert.ok(w.przyZrodle && w.size === 22);
    assert.deepEqual([w.x, -w.y, w.z], Array.from(m.p.subarray(0, 3)));
  }
  for (let j = 0; j < rakiety.n; j++) {
    const w = rakiety.pula[j];
    assert.ok(w.kaseta && 2*w.skala >= 45 && 2*w.skala <= 60);
    assert.deepEqual([w.x, w.y, w.z], [r.p[0] - X, r.p[1] - Y, r.p[2]]);
    if (j) assert.ok(w.t - rakiety.pula[j-1].t >= 0.65 - 1e-8);
  }
  assert.equal(ob.okret.stan.stan[d.moduly.gniazdo[ob.R.poObiekcie[m.o]]], 0);
  ob.okret.stan.stan[m.o] = 0; krok(14); assert.equal(m.traf, Infinity);
  traf('tempest', 15); krok(15.1); assert.equal(m.odpalone, 1);
  ob.partie.slady.reset(); krok(15.2); assert.equal(ob.R.uszkodzone, 0);
});

test('długa klatka rozsuwa detonacje rakiet, żar zaczyna się przy ostatniej', () => {
  const { krok, traf, rakiety } = bitwa();
  const m = traf('rakiety');
  krok(10); krok(11.5);
  assert.equal(rakiety.n, 2);
  krok(12.1);
  assert.equal(rakiety.n, 2);
  assert.equal(m.wypalenie, Infinity);
  krok(12.16);
  if (m.ile === 4) krok(12.85);
  assert.equal(rakiety.n, m.ile);
  assert.equal(m.wypalenie, rakiety.pula[m.ile-1].t);
  krok(13.6);
  assert.equal(m.trwa, false);
});

test('po wypaleniu żar zostaje na module i bliskich grodziach, sadza do naprawy', () => {
  for (const rodzaj of ['tempest', 'rakiety', 'paliwo', 'kondensator']) {
    const { ob, krok, traf } = bitwa(), S = ob.partie.slady, A = S.pula.dane;
    const m = traf(rodzaj);
    krok(10);
    if (rodzaj === 'kondensator') {
      krok(10.5); assert.equal(m.wypalenie, Infinity);
      ob.okret.stan.stan[m.o] = 1; krok(11);
    }
    const przed = A.slice(), start = m.ostatni;
    for (let i = 1; i <= 800 && m.trwa; i++) krok(start + i/60);
    assert.equal(m.trwa, false);
    const od = m.o * NA_PLYTE * SLAD;
    let grodzie = 0, wpis = -1;
    for (let i = 0; i < S.belki; i += SLAD) {
      if (A[i + 4] === przed[i + 4]) continue;
      const o = Math.floor(i / (NA_PLYTE * SLAD));
      assert.equal(A[i + 6], 1);
      assert.ok(A[i + 5] >= 4 && A[i + 5] <= 6 && Math.abs(A[i + 7]) >= 3);
      assert.equal(A[i + 7] < 0, o === m.o, 'tylko wypalony moduł zachowuje żar po oderwaniu');
      if (o === m.o) wpis = i;
      else { assert.equal(d.M.klasa[o], 'grodz'); grodzie++; }
    }
    assert.ok(grodzie > 0 && grodzie < 60 && wpis >= od, rodzaj);
    assert.ok(A[wpis+3] * 0.54 > Math.sqrt(m.rx*m.rx + m.ry*m.ry + m.rz*m.rz));
    const po = A.slice();
    krok(30); assert.equal(cieplo(A, wpis, 30), 0);
    assert.deepEqual(A, po);
    S.napraw(m.o); assert.equal(A[wpis+3], 0);
    S.reset(); assert.ok(A.every(v => !v));
  }
});

test('WGSL śladów po 4 s zachowuje żar wyrwanego kondensatora, po ostygnięciu tylko sadzę', () => {
  const { ob, krok, traf } = bitwa(), m = traf('kondensator');
  ob.okret.stan.stan[m.o] = 1;
  krok(10); krok(10.1);
  const S = new PulaSladow(1), A = ob.partie.slady.pula.dane;
  const od = m.o * NA_PLYTE * SLAD;
  S.dane.set(A.subarray(od, od + NA_PLYTE * SLAD));
  const mat = new THREE.NodeMaterial(), lot = uniform(1);
  mat.fragmentNode = Fn(() => S.naPlycie(float(1), vec3(m.x0, m.y0, m.z0), float(0), float(0), float(0), lot, float(0)))();
  const b = zbuduj(new THREE.Mesh(new THREE.PlaneGeometry(), mat));
  const piksel = piksele(b, srodowisko(b, new THREE.PerspectiveCamera(), {}));
  S.czas.value = 14.1;
  const czerwien = piksel(0, 0)[0];
  assert.ok(czerwien > 0.2);
  lot.value = 0;
  assert.equal(piksel(0, 0)[0], czerwien);
  lot.value = 1;
  S.czas.value = 15.3;
  assert.deepEqual([...piksel(0, 0)], [0, 0, 0, 1]);
});

test('masowe oderwanie bez rekordów trafień, wspólny limit, brak przełącznika, brak zasilania i wrak', () => {
  const { sw, fx, panel, krok, ob } = bitwa(5);
  assert.ok(!panel.has('reakcjeModulow'));
  for (const a of sw.obrazy) for (const m of a.R.lista) a.okret.stan.stan[m.o] = 1;
  krok(10);
  assert.equal(fx.reakcje.zajete, 6);
  for (const a of sw.obrazy) assert.ok(a.R.liczba <= 2);
  fx.reakcje.wl = false; krok(10);
  assert.ok(!fx.luki.mesh.visible && !ob.U.y);
  fx.reakcje.wl = true; krok(10.1); assert.equal(fx.reakcje.zajete, 6);
  ob.partie.zasilanie.sterowanie = false; krok(10.2);
  assert.equal(ob.U.y, 0); assert.equal(ob.R.liczba, 0);
  ob.okret.zniszczony = true; krok(11); assert.equal(ob.U.y, 0);
  const wrak = sw.obrazy[1];
  wrak.okret.zniszczony = true; krok(11.1); krok(12.1);
  assert.ok(wrak.U.y > 0 && wrak.U.y < 1 && !wrak.R.liczba);
  krok(15); assert.equal(wrak.U.y, 0);
});

test('Ponowne włączenie efektu w pauzie przywraca łuk, po wznowieniu pomija wyciszone wybuchy', () => {
  const { fx, panel, krok, traf, spark, rakiety } = bitwa();
  assert.ok(!panel.has('reakcjeModulow'));
  traf('kondensator'); traf('rakiety'); krok(10.2);
  const ile = fx.luki.ile;
  assert.ok(ile && rakiety.n === 1);
  fx.reakcje.wl = false; krok(10.2); assert.equal(fx.luki.ile, 0);
  fx.reakcje.wl = true; krok(10.2); assert.equal(fx.luki.ile, ile);
  fx.reakcje.wl = false; krok(10.86); assert.equal(spark.total, 0);
  fx.reakcje.wl = true; krok(11); assert.equal(rakiety.n, 1);
  krok(11.55); assert.equal(rakiety.n, 2);
});

test('zapis detonacji i osmalenia do pul bez alokacji w stanie ustalonym', async t => {
  const { ob, traf, rakiety } = bitwa(), m = traf('rakiety');
  const e = utworzEfektyBomb({ grupa: new THREE.Group(), kulMax: 128, poswiatMax: 128 });
  const T = new Float64Array([33.51, 30.82, 5.51, 0.5, -0.5, 0.71, 105.5, 120.8, 11.1, 11.62]);
  m.wypalenie = T[9];
  const zapis = () => {
    rakiety.n = 0;
    rakiety.zKasety(e, T);
    ob.partie.slady.wypalModul(ob.okret, m);
  };
  const warm = () => { for (let i = 0; i < 600; i++) zapis(); };
  warm();
  const b = await untilSteady(() => allocatedBytes(zapis, 512), n => n < 6144, { warm });
  t.diagnostic('Moduły, przyrost sterty w 512 zapisach ' + b);
  assert.ok(b < 6144, String(b));
});

test('sześć reakcji, bez alokacji na klatkę w stanie ustalonym', async t => {
  const { krok, traf, sw } = bitwa(3);
  const czas = SimClock.render;
  t.after(() => { SimClock.render = czas; });
  SimClock.render = 10.44;
  for (let i = 0; i < 3; i++) {
    traf('paliwo', 10, i);
    traf(['reaktor', 'kondensator', 'tunel'][i], 10, i);
  }
  krok(10);
  const czasy = new Array(12).fill(null);
  for (let i = 0; i < 12; i++) czasy[i] = 10.44 + i/60;
  const klatka = i => {
    if (!(i % 12)) for (let j = 0; j < 3; j++) {
      const L = sw.obrazy[j].R.lista;
      for (let k = 0; k < L.length; k++) if (L[k].trwa) L[k].ostatni = 10.42;
    }
    krok(czasy[i % 12]);
  };
  const warm = () => { for (let i = 0; i < 600; i++) klatka(i); };
  warm();
  const b = await untilSteady(() => allocatedBytes(klatka, 512), n => n < 6144, { warm });
  t.diagnostic('Moduły, przyrost sterty w 512 klatkach ' + b);
  assert.ok(b < 6144, String(b));
});
