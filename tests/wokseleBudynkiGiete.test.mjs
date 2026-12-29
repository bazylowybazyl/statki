// Zniszczenia budynków GIĘTYCH po łuku (lot Bellatorem nad miastem, elementy pierzei `lz-pz-…` z zabudowy łukami;
// prośba użytkownika 2026-12-07): szablon wokseli wypiekany na wygiętych pozycjach (`src/3d/woksele/szablon.js`, opcja
// `giecie`) — ten sam wzór gięcia co gra (`giecieBudynkow.js`), kolumny i części jak prosty model, kąty wiązań po łuku,
// krzywizna spoczynkowa linii zginania, kontakt końców i ściśniętego tyłu przycięty; budynek gięty STOI na wzorcu CPU
// solvera (bez krzywizny spoczynkowej się sypie); geometria po stronie CPU (`dema/miasto-lot/promien.js`: odgięcie,
// promień kursora, pudła rzutu, kolizja kadłuba); dopisanie do puli solvera pisze kąty wiązań i krzywiznę.
// Bryła „na niby” (prostopadłościan jak element pierzei) — modele GLB nie są w repozytorium.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/3d/three/zgodnosc.js';
import { szablonBudynku } from '../src/3d/woksele/szablon.js';
import { STRONA, popcnt } from '../src/3d/woksele/budowa.js';
import { createWokseleSolver } from '../src/3d/woksele/solver.js';
import { wygnijPunkt, wygnijDoSwiata } from '../src/game/cityPlan/giecieBudynkow.js';
import { doModelu, zModelu, promienBudynku, wysokoscPod, pudloRzutu, kolizjaKadluba } from '../dema/miasto-lot/promien.js';
import { WzorzecCpu } from '../dema/woksele-zawalenia/wzorzec-cpu.js';

/** Prostopadłościan [x0, x1] × [y0, y1] × [0, h] (12 trójkątów, bez indeksów). */
function bryla(x0, x1, y0, y1, h) {
  const v = [];
  for (const z of [0, h]) for (const y of [y0, y1]) for (const x of [x0, x1]) v.push([x, y, z]);
  const t = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];
  return Float32Array.from(t.flatMap((k) => v[k]));
}
// materiał puli miasta (ZNISZCZENIA.material w `dema/miasto-lot/zniszczenia.js`)
const MAT = { skalaBud: 0.35, klasy: { strop: { SF: 5, kontaktSzok: 0.08 }, kolumna: { SF: 5, kontaktSzok: 0.08 }, fasada: { SF: 4, kontaktSzok: 0.08 }, rdzen: { SF: 5, kontaktSzok: 0.08 } } };
// element jak `lz-pz-44-n` (49,2 × 23,2 m, front na y = −11,6) i wieża jak `lz-pz-60-h` (66 × 24 × 114 m)
const NISKI = { pozycje: bryla(-24.6, 24.6, -11.6, 11.6, 28.8), yF: -11.6, xMin: -24.6, xMax: 24.6 };
const WIEZA = { pozycje: bryla(-33, 33, -12, 12, 114), yF: -12, xMin: -33, xMax: 33 };
const szablon = (el, kappa, o = {}) => szablonBudynku({
  pozycje: el.pozycje, indeksy: null, dx: 10, g: 400, nakladka: MAT, klucz: `proba${el.xMax}`,
  giecie: kappa ? { kappa, yF: el.yF } : null, konce: { xMin: el.xMin, xMax: el.xMax, szczelina: 0.3 }, ...o,
});

test('szablon gięty: pozycje węzłów = wzór gry (wygnijPunkt) na pozycjach prostego modelu; kolumny, części i ijk bez zmian', () => {
  const kappa = 1 / 42;
  const p = szablon(NISKI, 0), g = szablon(NISKI, kappa);
  assert.equal(g.n, p.n);
  assert.deepEqual([g.nx, g.ny, g.nz, g.gx0, g.gy0], [p.nx, p.ny, p.nz, p.gx0, p.gy0]);
  assert.deepEqual(Array.from(g.w.ijk), Array.from(p.w.ijk));
  assert.deepEqual(Array.from(g.kolCzesc), Array.from(p.kolCzesc));
  assert.deepEqual(g.czesci.map((c) => [c.start, c.n, c.rodzaj]), p.czesci.map((c) => [c.start, c.n, c.rodzaj]));
  assert.deepEqual(Array.from(g.posModelu), Array.from(p.w.pos));
  const t = [0, 0];
  for (let q = 0; q < g.n; q++) {
    wygnijPunkt(g.posModelu[3 * q], g.posModelu[3 * q + 1], kappa, NISKI.yF, t);
    assert.ok(Math.abs(g.w.pos[3 * q] - t[0]) < 1e-3 && Math.abs(g.w.pos[3 * q + 1] - t[1]) < 1e-3, `węzeł ${q}`);
    assert.equal(g.w.pos[3 * q + 2], g.posModelu[3 * q + 2]);
  }
  assert.deepEqual(g.giecie, { kappa, yF: NISKI.yF });
  assert.equal(p.giecie, null);
  assert.equal(p.w.katWiazan, undefined);
});

test('szablon gięty: kąt wiązania = κ · x środka, krzywizna spoczynkowa linii osi x = 2|1/κ − (y − yF)|(1 − cos κ·dx)', () => {
  const kappa = -1 / 60;
  const g = szablon(NISKI, kappa), w = g.w, pm = g.posModelu;
  for (let q = 0; q < g.n; q++) {
    const b0 = 2 * Math.abs(1 / kappa - (pm[3 * q + 1] - NISKI.yF)) * (1 - Math.cos(kappa * 10));
    assert.ok(Math.abs(w.b0Luk[q] - b0) < 1e-4, `b0 węzła ${q}: ${w.b0Luk[q]} ≠ ${b0}`);
    for (let d = 0; d < STRONA; d++) {
      const j = w.nbr[STRONA * q + d];
      if (j < 0) continue;
      assert.ok(Math.abs(w.katWiazan[STRONA * q + d] - kappa * 0.5 * (pm[3 * q] + pm[3 * j])) < 1e-6);
      // długość wiązania z wygiętych pozycji
      const l = Math.hypot(w.pos[3 * j] - w.pos[3 * q], w.pos[3 * j + 1] - w.pos[3 * q + 1], w.pos[3 * j + 2] - w.pos[3 * q + 2]);
      assert.ok(Math.abs(w.R0[STRONA * q + d] - l) < 1e-3);
    }
  }
});

test('kontakt: węzły końców elementu nie sięgają dalej niż pół szczeliny za koniec, ściśnięty tył — sfera ≤ s · dx · 0,99 − 0,05', () => {
  for (const kappa of [0, 1 / 42]) {
    const g = szablon(NISKI, kappa), pm = g.posModelu;
    for (let q = 0; q < g.n; q++) {
      const x = pm[3 * q], y = pm[3 * q + 1], s = 1 - kappa * (y - NISKI.yF);
      const dEnd = Math.min(x - NISKI.xMin, NISKI.xMax - x);
      assert.ok(g.w.rk[q] <= Math.max(0.5, s * dEnd + 0.15) + 1e-6, `κ ${kappa}: węzeł ${q} rk ${g.w.rk[q]} przy końcu ${dEnd}`);
      if (s < 1) assert.ok(g.w.rk[q] <= Math.max(0.5, s * 10 * 0.99 - 0.05) + 1e-6);
    }
  }
  // budynek bez `konce` (kwartał, wieża generatora) — kontakt jak z wypieku
  const bez = szablonBudynku({ pozycje: NISKI.pozycje, indeksy: null, dx: 10, g: 400, nakladka: MAT, klucz: 'bez' });
  assert.ok(Math.max(...bez.w.rk) > 4);
});

/** Bieg wzorca CPU: przesunięcie największe [j.] i zerwane bity wiązań po `kroki` krokach. */
function bieg(w, kroki) {
  const m = new WzorzecCpu(w);
  const p0 = Float32Array.from(m.pos);
  const b0 = m.maskaW.reduce((s, x) => s + popcnt(x), 0);
  for (let k = 0; k < kroki; k++) m.krok();
  let maxD = 0;
  for (let i = 0; i < w.n; i++) maxD = Math.max(maxD, Math.hypot(m.pos[3 * i] - p0[3 * i], m.pos[3 * i + 1] - p0[3 * i + 1], m.pos[3 * i + 2] - p0[3 * i + 2]));
  return { maxD, zerwane: b0 - m.maskaW.reduce((s, x) => s + popcnt(x), 0) };
}

test('budynek gięty stoi na wzorcu CPU (łuk wypukły 42 m, wklęsły 50 m, wieża 114 m), bez krzywizny spoczynkowej linii — sypie się', () => {
  for (const [el, kappa] of [[NISKI, 1 / 42], [NISKI, -1 / 50], [WIEZA, 1 / 42], [WIEZA, -1 / 50]]) {
    const { maxD, zerwane } = bieg(szablon(el, kappa).w, 40);
    assert.ok(maxD < 0.15 && zerwane === 0, `κ ${kappa.toFixed(4)}, wys. ${el === WIEZA ? 114 : 28.8}: przesunięcie ${maxD.toFixed(3)}, zerwane ${zerwane}`);
  }
  // A/B: ten sam szablon bez b0Luk (sprężyny zginania ciągną do prostej) — element pęka sam
  const g = szablon(NISKI, 1 / 42);
  const { maxD, zerwane } = bieg({ ...g.w, b0Luk: undefined }, 40);
  assert.ok(zerwane > 0 || maxD > 1, `bez krzywizny spoczynkowej stał: ${maxD.toFixed(3)} m, zerwane ${zerwane}`);
});

test('promien.js: odgięcie świat ↔ model, wysokość pod punktem, promień kursora i pudło rzutu budynku giętego', () => {
  const sz = szablon(WIEZA, 0);
  const b = { x: 500, y: -300, obrot: 0.7, luk: true, kappa: 1 / 42, yF: WIEZA.yF, r: 0 };
  pudloRzutu(b, -33, -12, 33, 12, (b._p = {}));
  b.r = Math.hypot(b._p.cx - b.x, b._p.cy - b.y) + Math.hypot(b._p.hx, b._p.hy);
  const m = [0, 0], w = [0, 0];
  for (const [x, y] of [[-30, -10], [0, 0], [28, 9]]) {
    zModelu(b, x, y, w);
    doModelu(b, w[0], w[1], m);
    assert.ok(Math.abs(m[0] - x) < 1e-6 && Math.abs(m[1] - y) < 1e-6);
  }
  // koniec elementu: wygięty róg frontu leży daleko od prostego — wysokość i promień kursora idą za wygiętym
  wygnijDoSwiata(30, -5, b, w);
  const prosty = [b.x + Math.cos(b.obrot) * 30 - Math.sin(b.obrot) * -5, b.y + Math.sin(b.obrot) * 30 + Math.cos(b.obrot) * -5];
  assert.ok(Math.hypot(w[0] - prosty[0], w[1] - prosty[1]) > 8, 'przy końcu gięcie ma być wyraźne');
  assert.ok(wysokoscPod(sz, b, w[0], w[1]) > 100);
  const t = promienBudynku(sz, b, [w[0], w[1], 400], [0, 0, -1]);
  assert.ok(Math.abs(400 - t - wysokoscPod(sz, b, w[0], w[1])) < 0.1, `t ${t}`);
  // promień z boku na wysokości 50 m trafia ścianę (nie dalej niż środek)
  const tb = promienBudynku(sz, b, [b.x - 400 * Math.cos(b.obrot + Math.PI / 2), b.y - 400 * Math.sin(b.obrot + Math.PI / 2), 50], [Math.cos(b.obrot + Math.PI / 2), Math.sin(b.obrot + Math.PI / 2), 0]);
  assert.ok(tb > 300 && tb < 400, `z boku t ${tb}`);
  assert.equal(promienBudynku(sz, b, [b.x + 400, b.y + 400, 400], [0, 0, -1]), Infinity);
  // pudło rzutu obejmuje cały wygięty obrys
  const P = b._p, c = Math.cos(b.obrot), s = Math.sin(b.obrot);
  for (let k = 0; k <= 16; k++) for (const y of [-12, 12]) {
    wygnijDoSwiata(-33 + (66 * k) / 16, y, b, w);
    const ex = w[0] - P.cx, ey = w[1] - P.cy;
    assert.ok(Math.abs(c * ex + s * ey) <= P.hx + 1e-6 && Math.abs(-s * ex + c * ey) <= P.hy + 1e-6);
  }
  // kolizja kadłuba przy wygiętym końcu (pudło rzutu jest zachowawcze: obejmuje cały łuk), daleko od budynku — nie
  const kad = (cx, cy) => ({ cx, cy, kurs: 0, hx: 3, hy: 3, z0: 0, z1: 50 });
  wygnijDoSwiata(31, 0, b, w);
  assert.ok(kolizjaKadluba(kad(w[0], w[1]), sz, b));
  assert.ok(!kolizjaKadluba(kad(b.x + c * 200, b.y + s * 200), sz, b));
  assert.ok(!kolizjaKadluba({ ...kad(w[0], w[1]), z0: 200, z1: 260 }, sz, b), 'nad wieżą');
});

test('pula solvera: dopisanie szablonu giętego pisze kąt wiązania = obrót budynku + κ·x środka i krzywiznę spoczynkową węzła', () => {
  const g = szablon(NISKI, 1 / 42), w = g.w;
  const solver = createWokseleSolver({ maxNodes: 512, obrotWiazan: true, zginLuk: true });
  const wzor = szablon(NISKI, 0).w;
  solver.pula.wczytaj(wzor, 256);
  const od = 40, kat = 0.6;
  solver.pula.dopisz(g, { od, x: 100, y: 50, kat });
  const wiazF = new Float32Array(solver.atrybuty.wiaz.array.buffer);
  const stan = solver.atrybuty.stan.array, C = 256;
  for (let q = 0; q < w.n; q++) {
    assert.ok(Math.abs(stan[4 * (2 * C + 2 * (od + q)) + 4 + 2] - w.b0Luk[q]) < 1e-6, `b0 węzła ${q}`);
    for (let d = 0; d < STRONA; d++) {
      const bb = 8 * (STRONA * (od + q) + d);
      assert.ok(Math.abs(wiazF[bb + 7] - (kat + w.katWiazan[STRONA * q + d])) < 1e-6);
    }
  }
  // szablon prosty: kąt budynku, krzywizna 0
  solver.pula.dopisz(szablon(NISKI, 0), { od: 120, x: 0, y: 0, kat });
  assert.equal(stan[4 * (2 * C + 2 * 120) + 4 + 2], 0);
  assert.ok(Math.abs(wiazF[8 * (STRONA * 120) + 7] - kat) < 1e-6);
});
