// Szablon wokseli budynku z siatki modelu (src/3d/woksele/szablon.js) i PULA solvera (solver.pula: dopisywanie budynków
// do pracującej sceny, wysyłka zakresami, flaga obrotWiazan) — lot Bellatorem nad miastem, etap 2. Bez GPU: wypiek
// w Node, bufory solvera po stronie CPU i WGSL z NodeBuildera.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {
  szablonBudynku, mapaDachow, kolumnyWokseli, ukladSzablonu, buforySzablonu, UKLAD_SZABLONU, czesciKolumn, przestawCzesci, bityPryzmatu, pocietaSiatka,
} from '../src/3d/woksele/szablon.js';
import { createWokseleSolver, sasiadZeSlowa, klasaZeSlowa } from '../src/3d/woksele/solver.js';
import { KIND } from '../src/3d/woksele/scena.js';
import { STRONA, KIER } from '../src/3d/woksele/budowa.js';

/** Siatka pudeł [x0, y0, x1, y1, h] (każde 12 trójkątów, od z = 0). */
function pudla(lista) {
  const p = [], t = [];
  for (const [x0, y0, x1, y1, h] of lista) {
    const b = p.length / 3;
    for (const z of [0, h]) for (const y of [y0, y1]) for (const x of [x0, x1]) p.push(x, y, z);
    for (const q of [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3]) t.push(b + q);
  }
  return { pozycje: new Float32Array(p), indeksy: new Uint32Array(t) };
}

test('mapa dachów i kolumny: pudło 40 × 30 × 60 przy dx 10 to 4 × 3 kolumny po 6 warstw, iglica cieńsza niż pół komórki znika', () => {
  const g = pudla([[-20, -15, 20, 15, 60], [-1, -1, 1, 1, 200]]);
  const mapa = mapaDachow(g.pozycje, g.indeksy, 2.5);
  const k = kolumnyWokseli(mapa, 10);
  assert.equal(k.nx, 4);
  assert.equal(k.ny, 3);
  for (let q = 0; q < k.nx * k.ny; q++) assert.equal(k.wys[q], 6, `kolumna ${q}`);
  assert.equal(k.nz, 6);
});

test('układ konstrukcji: dach dwuwarstwowy, stropy co trzy warstwy, fasada zamknięta na obwodzie warstwy otwartej, słupy we wnętrzu, wszystko spójne z gruntem', () => {
  const g = pudla([[-60, -45, 60, 45, 90]]);
  const k = kolumnyWokseli(mapaDachow(g.pozycje, g.indeksy, 2.5), 10);
  const u = ukladSzablonu(k);
  assert.equal(u.sieroty, 0);
  const U = UKLAD_SZABLONU;
  const zaj = (i, j) => i >= 0 && j >= 0 && i < k.nx && j < k.ny;
  for (let q = 0; q < u.n; q++) {
    const i = u.ijk[3 * q], j = u.ijk[3 * q + 1], kk = u.ijk[3 * q + 2];
    const top = k.wys[j * k.nx + i];
    const obw = !zaj(i - 1, j) || !zaj(i + 1, j) || !zaj(i, j - 1) || !zaj(i, j + 1);
    if (kk >= top - U.dach || kk % U.pietroCo < U.grubStropu) assert.equal(u.kind[q], KIND.STROP);
    else if (obw) assert.equal(u.kind[q], KIND.FASADA);
    else assert.equal(u.kind[q], KIND.KOLUMNA);
    // środek komórki w układzie modelu
    assert.ok(Math.abs(u.pos[3 * q] - (k.gx0 + (i + 0.5) * 10)) < 1e-4);
    assert.ok(Math.abs(u.pos[3 * q + 2] - (kk + 0.5) * 10) < 1e-4);
  }
  // obwód warstwy otwartej zamknięty: każda komórka obwodu na k = 2 jest węzłem
  const naK2 = new Set();
  for (let q = 0; q < u.n; q++) if (u.ijk[3 * q + 2] === 2) naK2.add(`${u.ijk[3 * q]},${u.ijk[3 * q + 1]}`);
  for (let i = 0; i < k.nx; i++) { assert.ok(naK2.has(`${i},0`)); assert.ok(naK2.has(`${i},${k.ny - 1}`)); }
});

test('szablon: kotwice w warstwie 0, statyka zbieżna, sprężenie i wytrzymałości, ten sam wynik dwa razy, bufory do przeniesienia', () => {
  const g = pudla([[-50, -40, 50, 40, 70], [-50, -40, -10, 0, 160]]);
  const a = szablonBudynku({ ...g, dx: 10, g: 400, klucz: 'proba' });
  const b = szablonBudynku({ ...g, dx: 10, g: 400, klucz: 'proba' });
  assert.equal(a.n, b.n);
  assert.ok(a.n > 300 && a.n < 1500, `węzłów ${a.n}`);
  const w = a.w;
  assert.equal(w.n, a.n);
  for (let i = 0; i < w.n; i++) assert.equal(w.nieruchomy[i], w.ijk[3 * i + 2] === 0 ? 1 : 0);
  assert.ok(w.info.grupy.wieza.residuum < 1e-6, `residuum ${w.info.grupy.wieza.residuum}`);
  assert.equal(w.info.grupy.wieza.sieroty, 0);
  let sciskane = 0;
  for (let q = 0; q < STRONA * w.n; q++) if (w.nbr[q] >= 0 && w.F0[q] < 0) sciskane++;
  assert.ok(sciskane > 0, 'słupy ściskane pod ciężarem');
  for (let q = 0; q < STRONA * w.n; q++) {
    if (w.nbr[q] < 0) continue;
    assert.ok(w.Ft[q] > 0 && w.Fc[q] > 0);
    assert.ok(w.Fc[q] >= 2.2 * Math.max(0, -w.f0[q]) - 1e-3, 'zapas ściskania');
  }
  assert.deepEqual(Array.from(a.w.F0.slice(0, 500)), Array.from(b.w.F0.slice(0, 500)));
  assert.equal(w.podkrokiEf, 5, 'materiał miasta przy dx 10: 5 podkroków (plan LOD)');
  const buf = buforySzablonu(a);
  assert.ok(buf.length >= 20 && buf.every((x) => x instanceof ArrayBuffer));
});

/** Normalne płaskie pudeł z `pudla` (po trójkącie) i uv z (x, y) — do cięcia siatki. */
function zNormalnymi(g) {
  const P = g.pozycje, I = g.indeksy;
  const pozycje = new Float32Array(3 * I.length), normalne = new Float32Array(3 * I.length), uv = new Float32Array(2 * I.length);
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map((v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) {
      const q = t + k, p = [a, b, c][k];
      pozycje.set(p, 3 * q);
      normalne.set([n[0] / l, n[1] / l, n[2] / l], 3 * q);
      uv.set([p[0] / 100, p[1] / 100], 2 * q);
    }
  }
  return { pozycje, normalne, uv, indeksy: null };
}
const poleTrojkatow = (P) => {
  let s = 0;
  for (let t = 0; t + 8 < P.length; t += 9) {
    const u = [P[t + 3] - P[t], P[t + 4] - P[t + 1], P[t + 5] - P[t + 2]], v = [P[t + 6] - P[t], P[t + 7] - P[t + 1], P[t + 8] - P[t + 2]];
    s += 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  }
  return s;
};

test('części: podest i wieża w rogu — wieża od wysokości podestu, każda część to ciągły zakres węzłów; sama wieża — jedna część od gruntu', () => {
  const g = pudla([[-60, -40, 60, 40, 30], [20, 0, 60, 40, 150]]);
  const kol = kolumnyWokseli(mapaDachow(g.pozycje, g.indeksy, 2.5), 10);
  const cz = czesciKolumn(kol);
  assert.equal(cz.cala, false);
  assert.equal(cz.wieze.length, 1);
  assert.equal(cz.wieze[0].kb, 3, 'wieża zaczyna się na wysokości podestu (3 warstwy)');
  const u0 = ukladSzablonu(kol);
  const u = przestawCzesci(u0, kol, cz);
  assert.deepEqual(u.czesci.map((c) => c.rodzaj), ['podest', 'wieza']);
  assert.equal(u.czesci[0].start, 0);
  assert.equal(u.czesci[1].start, u.czesci[0].n);
  assert.equal(u.czesci[0].n + u.czesci[1].n, u0.n);
  for (let q = 0; q < u0.n; q++) {
    const i = u.ijk[3 * q], j = u.ijk[3 * q + 1], k = u.ijk[3 * q + 2];
    const wWiezy = cz.kolCzesc[j * kol.nx + i] === 0 && k >= 3;
    assert.equal(q >= u.czesci[1].start, wWiezy, `węzeł ${q} (${i}, ${j}, ${k})`);
  }
  // przestawienie zachowuje zbiór węzłów
  const klucz = (a, q) => `${a[3 * q]},${a[3 * q + 1]},${a[3 * q + 2]}`;
  assert.deepEqual(new Set(Array.from({ length: u0.n }, (_, q) => klucz(u.ijk, q))), new Set(Array.from({ length: u0.n }, (_, q) => klucz(u0.ijk, q))));
  const gs = pudla([[-20, -20, 20, 20, 200]]);
  const sama = czesciKolumn(kolumnyWokseli(mapaDachow(gs.pozycje, gs.indeksy, 2.5), 10));
  assert.equal(sama.cala, true);
  assert.equal(sama.wieze[0].kb, 0);
  // szablon: części w wyniku, wieża przewracalna o tym samym zakresie
  const sz = szablonBudynku({ ...g, dx: 10, g: 400, klucz: 'podest-wieza' });
  assert.equal(sz.czesci.length, 2);
  assert.equal(sz.czesci[1].wieza, 0);
  assert.ok(sz.czesci[1].kolumn >= 12);
});

test('bity brzegu pryzmatu: ściany do komórek poza kolumnami (obok, nad, grunt), a do pomieszczeń między stropami nie', () => {
  const g = pudla([[-30, -30, 30, 30, 60]]);
  const kol = kolumnyWokseli(mapaDachow(g.pozycje, g.indeksy, 2.5), 10);
  const u = ukladSzablonu(kol);
  const bity = bityPryzmatu(kol, u.ijk, u.n);
  for (let q = 0; q < u.n; q++) {
    const i = u.ijk[3 * q], j = u.ijk[3 * q + 1], k = u.ijk[3 * q + 2];
    const ocz = (i === kol.nx - 1 ? 1 : 0) | (i === 0 ? 2 : 0) | (j === kol.ny - 1 ? 4 : 0) | (j === 0 ? 8 : 0) | (k === kol.wys[j * kol.nx + i] - 1 ? 16 : 0) | (k === 0 ? 32 : 0);
    assert.equal(bity[q], ocz, `węzeł (${i}, ${j}, ${k})`);
  }
});

test('siatka pocięta na kawałki węzłów: pole powierzchni bez zmian, kawałek w komórce swojego węzła (albo najbliższej), normalne i uv z trójkąta', () => {
  const g0 = pudla([[-25, -15, 25, 15, 47]]);
  const g = zNormalnymi(g0);
  const kol = kolumnyWokseli(mapaDachow(g.pozycje, null, 2.5), 10);
  const u = ukladSzablonu(kol);
  const s = pocietaSiatka(g, kol, u.n, u.ijk);
  assert.ok(Math.abs(poleTrojkatow(s.pos) - poleTrojkatow(g.pozycje)) < 1e-2 * poleTrojkatow(g.pozycje), 'pole');
  assert.equal(s.wezel.length, s.pos.length / 3);
  assert.ok(s.nTroj > 12 * 10, `trójkątów ${s.nTroj}`);
  const dx = 10;
  for (let v = 0; v < s.wezel.length; v++) {
    const q = s.wezel[v];
    assert.ok(Number.isInteger(q) && q >= 0 && q < u.n);
    // wierzchołek w komórce węzła z zapasem jednej komórki (komórki bez węzła — najbliższy po komórkach)
    for (let a = 0; a < 3; a++) assert.ok(Math.abs(s.pos[3 * v + a] - u.pos[3 * q + a]) <= 1.5 * dx + 1e-3, `wierzchołek ${v} oś ${a}`);
    // na powierzchni pudła
    const x = s.pos[3 * v], y = s.pos[3 * v + 1], z = s.pos[3 * v + 2];
    assert.ok(Math.min(Math.abs(Math.abs(x) - 25), Math.abs(Math.abs(y) - 15), Math.abs(z), Math.abs(z - 47)) < 1e-3);
    assert.ok(Math.abs(Math.hypot(s.nor[3 * v], s.nor[3 * v + 1], s.nor[3 * v + 2]) - 1) < 1e-4, 'normalna ściany pudła');
    assert.ok(Math.abs(s.uv[2 * v] - x / 100) < 1e-4 && Math.abs(s.uv[2 * v + 1] - y / 100) < 1e-4, 'uv z interpolacji');
  }
  // kawałki ma tylko brzeg (wnętrze pudła bez siatki)
  for (let q = 0; q < u.n; q++) {
    const i = u.ijk[3 * q], j = u.ijk[3 * q + 1], k = u.ijk[3 * q + 2];
    const brzeg = i === 0 || j === 0 || i === kol.nx - 1 || j === kol.ny - 1 || k === 0 || k === kol.wys[j * kol.nx + i] - 1;
    if (!brzeg) assert.equal(s.maKawalek[q], 0, `wnętrze ${q}`);
  }
});

/** Wzorzec stałych puli i szablon budynku do dopisania. */
function przygotuj(opcje = {}) {
  const wzor = szablonBudynku({ ...pudla([[-20, -20, 20, 20, 60]]), dx: 10, g: 400, klucz: 'wzor' }).w;
  const sz = szablonBudynku({ ...pudla([[-40, -30, 40, 30, 50]]), dx: 10, g: 400, klucz: 'bud' });
  const solver = createWokseleSolver({ maxNodes: 2048, ...opcje });
  const C = solver.pula.wczytaj(wzor, 2048);
  return { wzor, sz, solver, C };
}

test('pula: pusta scena — węzły martwe, krok układu stanu = pojemność, kernele liczą tylko zakres (min. 64)', () => {
  const { solver, C } = przygotuj();
  assert.equal(C, 2048);
  assert.equal(solver.uniformy.uN.value, 2048);
  const wez = solver.atrybuty.wez.array;
  for (let i = 0; i < C; i++) assert.equal(wez[12 * i + 3], -1);
  assert.equal(solver.pula.ustawZakres(0), 64);
  assert.equal(solver.kernele.kF.count, 64);
  assert.equal(solver.kernele.kZerujCel.count, 1, 'kernele o stałej liczbie bez zmian');
  assert.equal(solver.pula.ustawZakres(700), 704);
  assert.equal(solver.kernele.kI.count, 704);
});

test('pula: dopisz — obrót i przesunięcie pozycji, sąsiedzi + od, stan w krokach puli, pole ijk, kąt w rekordzie wiązania, wysyłka samymi zakresami', () => {
  const { sz, solver, C } = przygotuj({ obrotWiazan: true });
  const A = solver.atrybuty;
  for (const a of Object.values(A)) a.clearUpdateRanges();
  const od = 300, kat = 0.7, x = 5000, y = -1200;
  const r = solver.pula.dopisz(sz, { od, x, y, kat, oi: 64, oj: 128, og: 2 });
  assert.deepEqual(r, { od, n: sz.n });
  const w = sz.w, c = Math.cos(kat), s = Math.sin(kat);
  const wez = A.wez.array, stan = A.stan.array, maska = A.maska.array, ijk = A.ijk.array;
  const wiazF = A.wiaz.array, wiazU = new Uint32Array(wiazF.buffer, wiazF.byteOffset, wiazF.length);
  for (const q of [0, 17, w.n - 1]) {
    const i = od + q, px = w.pos[3 * q], py = w.pos[3 * q + 1];
    assert.ok(Math.abs(wez[12 * i] - (x + c * px - s * py)) < 1e-2);
    assert.ok(Math.abs(wez[12 * i + 1] - (y + s * px + c * py)) < 1e-2);
    assert.equal(wez[12 * i + 2], w.pos[3 * q + 2]);
    assert.equal(wez[12 * i + 3], w.rk[q]);
    assert.equal(stan[4 * (2 * C + 2 * i) + 7], w.flagi[q], 'flagi w części stałej przy kroku puli');
    assert.equal(stan[4 * (C + i) + 2], w.etyk[q]);
    assert.equal(maska[i], w.maska[q]);
    assert.equal(maska[C + i], w.maska[q]);
    assert.equal(ijk[i] & 1023, w.ijk[3 * q] + 64);
    assert.equal((ijk[i] >>> 10) & 1023, w.ijk[3 * q + 1] + 128);
    assert.equal(ijk[i] >>> 30, 2);
    for (let d = 0; d < KIER.length; d++) {
      const lq = STRONA * q + d, b = 8 * (STRONA * od + lq);
      if (w.nbr[lq] < 0) continue;
      assert.equal(sasiadZeSlowa(wiazU[b + 6]), w.nbr[lq] + od);
      assert.equal(klasaZeSlowa(wiazU[b + 6]), w.klasaW[lq]);
      assert.equal(wiazF[b + 2], w.F0[lq]);
      assert.ok(Math.abs(wiazF[b + 7] - kat) < 1e-6, 'kąt budynku w wolnym polu rekordu');
    }
  }
  // zakresy: wysyłka tylko wycinków (pełna nadpisałaby żywe węzły)
  const zak = (a) => a.updateRanges.map((q) => [q.start, q.count]);
  assert.deepEqual(zak(A.wez), [[12 * od, 12 * w.n]]);
  assert.deepEqual(zak(A.stan), [[4 * od, 4 * w.n], [4 * (C + od), 4 * w.n], [4 * (2 * C + 2 * od), 8 * w.n]]);
  assert.deepEqual(zak(A.maska), [[od, w.n], [C + od, w.n]]);
  assert.deepEqual(zak(A.wiaz), [[8 * STRONA * od, 8 * STRONA * w.n]]);
  assert.ok(solver.uniformy.uCap.value >= w.capEtyk);
  // zwolnij: węzły martwe
  for (const a of Object.values(A)) a.clearUpdateRanges();
  solver.pula.zwolnij(od, w.n);
  for (let i = od; i < od + w.n; i++) assert.equal(wez[12 * i + 3], -1);
  assert.deepEqual(zak(A.wez), [[12 * od, 12 * w.n]]);
});

test('pula bez flagi obrotWiazan: wolne pole rekordu wiązania zostaje 0; wczytaj po puli czyści zakresy (pełna wysyłka)', () => {
  const { sz, solver } = przygotuj();
  solver.pula.dopisz(sz, { od: 0, kat: 1.2 });
  const wiazF = solver.atrybuty.wiaz.array;
  for (let q = 0; q < STRONA * sz.n; q++) assert.equal(wiazF[8 * q + 7], 0);
  solver.wczytaj(sz.w);
  assert.equal(solver.pula.aktywna, false);
  for (const a of Object.values(solver.atrybuty)) assert.equal(a.updateRanges.length, 0);
});

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
const wgsl = (k) => { const b = renderer.backend.createNodeBuilder(k, renderer); b.build(); return b.computeShader; };

test('WGSL: obrotWiazan obraca kierunek projektowy n0 (cos, sin w kF), bez flagi kF ten sam co solver domyślny; statekZ czyta zakres wysokości kadłuba', () => {
  const zwykly = createWokseleSolver({ maxNodes: 512 });
  const zFlaga = createWokseleSolver({ maxNodes: 512, obrotWiazan: true });
  const bezFlagi = createWokseleSolver({ maxNodes: 512, obrotWiazan: false, statekZ: false });
  const kF0 = wgsl(zwykly.kernele.kF), kF1 = wgsl(zFlaga.kernele.kF), kF2 = wgsl(bezFlagi.kernele.kF);
  assert.equal(kF2, kF0);
  assert.equal((kF0.match(/\bcos\(/g) || []).length, 0);
  assert.equal((kF1.match(/\bcos\(/g) || []).length, 1);
  assert.equal((kF1.match(/\bsin\(/g) || []).length, 1);
  const st = createWokseleSolver({ maxNodes: 512, statek: true });
  const stZ = createWokseleSolver({ maxNodes: 512, statek: true, statekZ: true });
  const k0 = wgsl(st.kernele.kStatek), k1 = wgsl(stZ.kernele.kStatek);
  assert.notEqual(k0, k1);
  assert.equal(wgsl(createWokseleSolver({ maxNodes: 512, statek: true, statekZ: false }).kernele.kStatek), k0);
  assert.ok((k1.match(/var<storage/g) || []).length <= 8);
});
