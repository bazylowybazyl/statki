// Cięcie gorącą wiązką (`src/okrety-szkielet/walka/rzaz.js`) i rana po nim: położenie części z węzłów, szczelina zamiast pasa bez płyt,
// strony po rozpadzie, ściana zakrzepłego metalu w obrysie przekroju, zapis w puli śladów i kopie płyt po drugiej stronie.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { DT } from '../src/okrety-szkielet/stale.js';
import { NASTAWY_GRY } from '../src/okrety-szkielet/walka/bronie.js';
import { LAMANIE } from '../src/okrety-szkielet/walka/lamanie.js';
import { RZAZOW_NA_OKRET, TYP_RZAZU, ZD_RZAZU, chwilaRzazu, czescPlyty, odRzazu, pozaCzesci, pudloRzazu, rzazDoP0, stronaCzesci, zRekordu } from '../src/okrety-szkielet/walka/rzaz.js';
import { LICZB_RZAZOW, ukladDziur } from '../src/okrety-szkielet/plyty/dziury.js';
import { siatkaRzazu, wKadlubie } from '../src/3d/okretySzkielet/siatkaRzazu.js';
import { materialRzazu } from '../src/3d/okretySzkielet/zarRzazuTSL.js';

const blisko = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('położenie części: obrót i przesunięcie z węzłów, zapis cięcia trafia w to samo miejsce części', () => {
  const P0 = new Float64Array(60), X = new Float64Array(60), cz = new Uint8Array(20), T = new Float64Array(12);
  const kat = 0.9, c = Math.cos(kat), s = Math.sin(kat), p = [40, -7, 3];
  for (let k = 0; k < 20; k++) {
    const x = 90 * Math.sin(k * 1.3), y = 30 * Math.cos(k * 2.1), z = 8 * Math.sin(k * 0.7);
    P0.set([x, y, z], k * 3); X.set([c * x - s * y + p[0], s * x + c * y + p[1], z + p[2]], k * 3); cz[k] = 3;
  }
  X[0] = NaN;                                                // zniszczony węzeł się nie liczy
  assert.equal(pozaCzesci(P0, X, cz, 3, T), 19);
  blisko(T[0], c); blisko(T[1], -s); blisko(T[9], p[0], 1e-5); blisko(T[10], p[1], 1e-5);
  assert.equal(pozaCzesci(P0, X, cz, 1, T), 0, 'nie ma takiej części');
  const m = { typ: TYP_RZAZU.SZCZELINA, N: [0.6, 0.8, 0], C: [5, 6, 7], S: [0, 0, 0.01], s0: 2, r: 14 }, w = rzazDoP0(m, T);
  for (let k = 1; k < 20; k++) {
    const i = k * 3;
    blisko(odRzazu(m, X[i], X[i + 1], X[i + 2]), odRzazu(w, P0[i], P0[i + 1], P0[i + 2]), 1e-4);
    blisko(chwilaRzazu(m, X[i], X[i + 1], X[i + 2]), chwilaRzazu(w, P0[i], P0[i + 1], P0[i + 2]), 1e-4);
  }
});

test('pudło płyty wobec szczeliny i tunelu', () => {
  const A = [-10, 20, 0, 10, 30, 4], o = [0, 0];
  pudloRzazu({ typ: TYP_RZAZU.SZCZELINA, N: [0, 1, 0], C: [0, 0, 0] }, A, 0, o);
  assert.deepEqual(o, [20, 30]);
  pudloRzazu({ typ: TYP_RZAZU.TUNEL, N: [1, 0, 0], C: [0, 0, 0] }, A, 0, o);
  assert.ok(o[0] > 0 && o[0] <= 20 && Math.abs(o[1] - Math.hypot(30, 4)) < 1e-9);
});

test('zapisy cięć mieszczą się w zakresie śladów okrętu, a cyfry stron w liczbie zmiennoprzecinkowej', () => {
  for (const n of [120, 1897, 8000]) {
    const D = ukladDziur(n);
    assert.equal(D.rzazy, LICZB_RZAZOW);
    assert.ok(D.ran + D.indeks + D.rzazy + D.ile * 24 <= 4 * n, String(n));
  }
  assert.ok(2048 * 4 ** RZAZOW_NA_OKRET <= 2 ** 24);
  assert.ok(ukladDziur(8191).ile < 2048, 'numer bloku dziur nie wchodzi w cyfry');
});

test('ściana leży na brzegu szczeliny, w bryle kadłuba i patrzy w ranę; tunel ma ścianę dookoła osi', { skip: !saDaneOkretow }, async () => {
  const d = await daneModelu('bellator', true), z = { typ: 0, nr: 0, N: [0, 1, 0], C: [0, 0, 0], S: [0, 0, 0.0015], s0: 5, r: 14 };
  for (const strona of [1, -1]) {
    const G = siatkaRzazu(z, d.mapa, d.obrys, strona);
    let pole = 0;
    for (let v = 0; v < G.pos.length; v += 3) {
      const y = G.pos[v + 1] * strona;
      assert.ok(y > 14 - 2 && y < 14 + 9, `ściana przy brzegu szczeliny: ${y}`);
      assert.ok(G.nor[v + 1] * strona < 0, 'patrzy w szczelinę');
      blisko(G.dane[v / 3 * 4 + 3], 5 + 0.0015 * G.pos[v + 2], 1e-4);
    }
    for (let t = 0; t < G.idx.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((q) => G.idx[t + q] * 3), P = G.pos;
      pole += Math.abs((P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[b + 2] - P[a + 2]) * (P[c] - P[a])) / 2;
    }
    let przekroj = 0;
    for (let x = d.obrys.x0; x < d.obrys.x1; x += 4) for (let h = d.obrys.z0; h < d.obrys.z1; h += 2) if (wKadlubie(d.mapa, x, 17.2 * strona, h)) przekroj += 8;
    assert.ok(pole > 0.93 * przekroj && pole < 1.07 * przekroj, `zasklepia cały przekrój: ${pole} / ${przekroj}`);
  }
  const T = siatkaRzazu({ ...z, typ: 1, N: [1, 0, 0], S: [0.001, 0, 0], r: 30 }, d.mapa, d.obrys, 1);
  for (let v = 0; v < T.pos.length; v += 3) { const r = Math.hypot(T.pos[v + 1], T.pos[v + 2]); assert.ok(r > 28 && r < 39); assert.ok(T.nor[v + 1] * T.pos[v + 1] + T.nor[v + 2] * T.pos[v + 2] < 0); }
  assert.equal(siatkaRzazu({ ...z, C: [0, 5000, 0] }, d.mapa, d.obrys, 1), null, 'obok kadłuba nie ma ściany');
});

test('Gungnir przecina Bellatora wąską szczeliną: płyty zostają na połówkach, każda ma swoją stronę', { skip: !saDaneOkretow }, async () => {
  const { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
  const sc = new ScenaSzkieletu({ atlas: await daneModelu('atlas', true), bellator: await daneModelu('bellator', true) }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.gracz.ustawPoze(0, 0, 0, 0); sc.walka.ustawNastawy(NASTAWY_GRY); sc.tarczeWl = false; sc.ustawLamanie('jak2d'); sc.krok();
  const ok = sc.walka.okretId(sc.dodajOkret('bellator', { x: 3000, y: 0, z: 0, kurs: Math.PI, strona: 'piraci', ai: false })), st = ok.stan, M = st.M;
  const calych = () => { let n = 0; for (let o = 0; o < st.n; o++) if (st.stan[o] === 0 && M.typ[o] === 0) n++; return n; }, przed = calych();
  assert.equal(sc.superbronie.uruchom('gungnir', { okret: ok.id, lokalny: [0, 0, 0] }, 0), 'ok');
  const rekordy = [];
  for (let i = 0; i < 5.6 / DT; i++) { sc.krok(); const r = sc.lam.migawkaRzazow(); if (r) for (let j = 0; j < r.length; j += ZD_RZAZU) rekordy.push(r.slice(j, j + ZD_RZAZU)); }
  assert.deepEqual(rekordy.map((r) => r[2]), [TYP_RZAZU.SZCZELINA, TYP_RZAZU.KONIEC], 'jeden zapis na cięcie i jego koniec');
  const z = zRekordu(rekordy[0], 0);
  assert.equal(z.r, LAMANIE.szczelina);
  assert.ok(Math.abs(z.N[1]) > 0.99 && Math.abs(z.C[1]) < 1, 'płaszczyzna wzdłuż okrętu przez jego oś');
  const czesci = ok.model.bodies.filter((b) => !b.dead && b.activeNodes > 60);
  assert.equal(czesci.length, 2);
  assert.ok(calych() > 0.8 * przed, `na połówkach zostaje poszycie: ${calych()} z ${przed}`);
  const cz = Int16Array.from({ length: ok.sz.n }, (_, k) => ok.model.indeksCiala(k)), L = st.rzazy, P0 = ok.model.P0;
  let plus = 0, minus = 0;
  for (let o = 0; o < st.n; o++) {
    if (!L.plyta[o] || st.stan[o] !== 0) continue;
    const c = czescPlyty(M, o, ok.X, cz);
    if (c < 0) continue;
    assert.equal(L.strona[o], stronaCzesci(z, P0, ok.X, cz, c));
    if (L.strona[o] > 0) plus++; else if (L.strona[o] < 0) minus++;
  }
  assert.ok(plus > 3 && minus > 3, `przecięte płyty po obu stronach: ${plus}, ${minus}`);
  const o = L.plyta.findIndex((b, i) => b && st.stan[i] === 0 && L.strona[i] > 0);
  assert.ok(L.wewnatrz(o, 0, 0, 0) && L.wewnatrz(o, 0, -60, 0) && !L.wewnatrz(o, 0, 60, 0), 'pocisk leci przez szczelinę i przez brakującą połowę płyty');
  L.napraw(o); assert.equal(L.plyta[o], 0);
});

test('strona: ściana na każdej połówce jedzie z nią, a kopia płyt za szczeliną nie kasuje wspólnych wierzchołków kadłuba', { skip: !saDaneOkretow }, async () => {
  const { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
  const { PartiePlyt, ZasobyPlyt } = await import('../src/3d/okretySzkielet/partia.js');
  const { RanyCiecia } = await import('../src/3d/okretySzkielet/ranyCiecia.js');
  const { wartosciDrgan } = await import('../src/3d/okretySzkielet/drganiaTSL.js');
  const sc = new ScenaSzkieletu({ atlas: await daneModelu('atlas', true), bellator: await daneModelu('bellator', true) }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.gracz.ustawPoze(0, 0, 0, 0); sc.walka.ustawNastawy(NASTAWY_GRY); sc.tarczeWl = false; sc.wnetrznosci.ustaw(true); sc.ustawLamanie('jak2d'); sc.krok();
  const ok = sc.walka.okretId(sc.dodajOkret('bellator', { x: 3000, y: 0, z: 0, kurs: Math.PI, strona: 'piraci', ai: false })), st = ok.stan;
  const Z = new ZasobyPlyt({ obiekty: 8192, wektoryPbr: 1024, nowyWyglad: true }), P = new PartiePlyt(Z, ok.d, wartosciDrgan(), null, { faza: false, naprawa: false }), rany = new RanyCiecia(P, Z);
  let skasowane = 0;
  P.G.geo.addEventListener('dispose', () => skasowane++);
  sc.superbronie.uruchom('gungnir', { okret: ok.id, lokalny: [0, 0, 0] }, 0);
  const kopie = new Set();
  const kroki = (s) => { for (let i = 0; i < s / DT; i++) {
    sc.krok();
    const r = sc.lam.migawkaRzazow();
    if (r) for (let j = 0; j < r.length; j += ZD_RZAZU) rany.rekord(ok, r, j);
    if (i % 2) { rany.klatka(ok, true); const g = rany.siatkaKopii?.geometry; if (g?.index && !kopie.has(g)) { kopie.add(g); g.addEventListener('dispose', () => skasowane++); } }
  } };
  kroki(5.6);
  assert.equal(rany.sciany.length, 2);
  const dwie = rany.sciany.map((s) => [...s.siatki].filter(([, m]) => m.visible).map(([c]) => c));
  assert.ok(dwie.every((c) => c.length === 1) && dwie[0][0] !== dwie[1][0], `każda ściana na swojej części: ${JSON.stringify(dwie)}`);
  // odstęp ścian rośnie razem z połówkami
  const y = () => rany.sciany.map((s) => [...s.siatki.values()].find((m) => m.visible).matrix.elements[13]), odstep = () => { const [a, b] = y(); return Math.abs(a - b); }, d0 = odstep();
  kroki(0.5);
  assert.ok(odstep() > d0 + 15, `${d0} → ${odstep()}`);
  assert.ok(rany.kopie.length > 5, `przecięte płyty mają drugą połowę: ${rany.kopie.length}`);
  const S = P.slady;
  for (const k of rany.kopie) {
    const c = S.cyfry[k.o] % 4;
    assert.ok(c >= 2 && k.cyfry % 4 === 5 - c, 'oryginał i kopia rysują przeciwne strony');
    if (st.stan[k.o] === 0) assert.notEqual(czescPlyty(st.M, k.o, ok.X, ok.czescWezla), k.czesc);
  }
  kroki(3.5);                                              // wybuch reaktora i dalsze pękanie
  assert.equal(skasowane, 0, 'żadna geometria ze wspólnymi wierzchołkami nie idzie do dispose()');
  assert.ok(rany.belki.some(Boolean));
  const wolne = Z.licz.uzyte;
  rany.zwolnij();
  assert.equal(Z.licz.uzyte, wolne - P.nOb, 'zakres kopii wraca do puli');
  assert.equal(rany.sciany.length, 0);
});

test('Orbis Aquili w to samo miejsce: rana rośnie z każdą salwą i trzecia przecina Bellatora; salwy w różne miejsca go nie przecinają', { skip: !saDaneOkretow }, async () => {
  const { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  const B = bronOkretu('tn_orbis');
  const proba = async (miejsca) => {
    const sc = new ScenaSzkieletu({ bellator: await daneModelu('bellator', true) }, { gracz: null, kukly: ['bellator'], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
    sc.ustawLamanie('jak2d'); sc.krok();
    const ok = sc.kukly[0], zasiegi = [], typy = [];
    for (const x of miejsca) {
      for (let k = 0; k < B.salwa; k++) { const t = sc._promien(ok, x, 400, 0, 0, -1, 0); if (t) sc._trafienie(ok, t, B, [0, -1, 0], 0, 0); for (let i = 0; i < 4; i++) sc.krok(); }
      const r = sc.lam.migawkaRzazow();
      if (r) for (let j = 0; j < r.length; j += ZD_RZAZU) typy.push(r[j + 2]);
      zasiegi.push(ok.przekroje?.nadciecia[0]?.w.S[1] ?? 0);
      for (let i = 0; i < 0.8 / DT; i++) sc.krok();
      if (sc.lam.rzazy.length) { const q = sc.lam.migawkaRzazow(); for (let j = 0; j < q.length; j += ZD_RZAZU) typy.push(q[j + 2]); }
      zasiegi.czesci = ok.model.bodies.filter((b) => !b.dead && b.activeNodes > 60).length;
      if (zasiegi.czesci > 1) break;
    }
    return { ok, zasiegi, typy };
  };
  const { ok, zasiegi, typy } = await proba([30, 30, 30, 30]);
  assert.equal(zasiegi.length, 3, `przecięty trzecią salwą: ${zasiegi.map(Math.round)}`);
  assert.ok(zasiegi[0] > 14 && zasiegi[1] > zasiegi[0] && zasiegi[2] > zasiegi[1], String(zasiegi));
  assert.equal(zasiegi.czesci, 2);
  const N = ok.przekroje.nadciecia[0].w.N;
  assert.ok(Math.abs(N[0]) > 0.99, 'strzał w burtę tnie w poprzek');
  assert.ok(typy.filter((t) => t === TYP_RZAZU.NADCIECIE).length > 20 && typy.at(-1) === TYP_RZAZU.KONIEC);
  assert.equal((await proba([-190, 10, 200])).zasiegi.czesci, 1, 'trzy salwy w trzy miejsca nie przecinają');
});

test('płaszczyzna nadcięcia: w poprzek przy strzale z burty i z góry, wzdłuż od dziobu, zawsze zawiera kierunek strzału', async () => {
  const { plaszczyznaNadciecia, nacina } = await import('../src/okrety-szkielet/walka/nadciecie.js');
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  for (const d of [[0, -1, 0], [0, 0, -1], [0.5, -0.8, -0.33], [1, 0, 0], [-0.98, 0.1, -0.17]]) {
    const l = Math.hypot(...d), u = d.map((v) => v / l), N = plaszczyznaNadciecia(u);
    blisko(Math.hypot(...N), 1); blisko(N[0] * u[0] + N[1] * u[1] + N[2] * u[2], 0);
    if (Math.abs(u[0]) < 0.8) assert.ok(Math.abs(N[0]) > 0.75, `w poprzek: ${N}`); else assert.ok(Math.abs(N[0]) < 0.3, `wzdłuż: ${N}`);
  }
  for (const id of ['tn_orbis', 'tn_orbis_l', 'tn_orbis_g']) assert.ok(nacina(bronOkretu(id)), id);
  for (const id of ['tn_orbis_m', 'mars_valkyrie', 'special_yamato_cannon', 'laser_pd_mk1']) assert.ok(!nacina(bronOkretu(id)), id);
});

test('materiał ściany buduje się i rysuje', async () => {
  const A = atrapaGpu(), r = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await r.init();
  const { uniform } = await import('three/tsl');
  const g = new THREE.BufferGeometry(), sc = new THREE.Scene(), kam = new THREE.PerspectiveCamera();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -5, 1, 0, -5, 0, 1, -5]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('rzaz', new THREE.BufferAttribute(new Float32Array(12), 4));
  g.setIndex([0, 1, 2]);
  sc.add(new THREE.Mesh(g, materialRzazu(uniform(3), new THREE.Vector3(0, 0, 1))));
  r.render(sc, kam);
  assert.ok(A.licz.rysunki >= 1); assert.deepEqual(A.zle, []);
});
