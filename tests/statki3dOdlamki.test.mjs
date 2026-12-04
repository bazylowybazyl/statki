// Demo statków 3D — zadanie „odłamki i drgania” (2026-12-03): wspólne jądro obrazu (`fizyka/gladko.js`, tryb `spline`),
// małe odłamy jako kawałki 3D (`fizyka/styk.js` `ustawMaleOdlamy`, `fizyka/cialo.js` `StanCiala.odlam`, `fizyka/zlom.js`
// `maleOdlamy`), koziołkowanie średnich odłamów w obrazie (`fizyka/koziol.js`) i odbicia kawałków 3D od kadłubów
// (`fizyka/odbicia.js`). Moduły czyste — w Node, bez GPU i bez czasu ściany; fizyka z ziarnem.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
const G = await import('../dema/statki-3d/fizyka/gladko.js');
const STYK = await import('../dema/statki-3d/fizyka/styk.js');
const { utworzCialoOkretu, krokCial } = await import('../dema/statki-3d/fizyka/cialo.js');
const { ZlomOkretu, LOS, NASTAWY_ZLOMU } = await import('../dema/statki-3d/fizyka/zlom.js');
const K = await import('../dema/statki-3d/fizyka/koziol.js');
const O = await import('../dema/statki-3d/fizyka/odbicia.js');
const { HullBodies } = await import('../src/game/hullBodies.js');

const poza = (x, y, kat) => ({ ...G.rekordPozy(), zywe: 1, c: Math.cos(kat), s: Math.sin(kat), tx: x, ty: y, x, y, kat });
function zZiarnem(s, fn) {
  const orig = Math.random;
  let a = s >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}

// ------------------------------------------------------------------------------------------- 0. wspólne jądro obrazu

test('wspólne jądro: wagi sumują się do 1, α = 0 → (0, ¼, ½, ¼), α = 1 → (¼, ½, ¼, 0); opóźnienie 1 krok', () => {
  const w = [0, 0, 0, 0];
  for (const a of [0, 0.2, 0.5, 0.8, 1]) { G.wagiSpline(a, w); assert.ok(Math.abs(w[0] + w[1] + w[2] + w[3] - 1) < 1e-12); }
  assert.deepEqual(G.wagiSpline(0, w), [0, 0.25, 0.5, 0.25]);
  assert.deepEqual(G.wagiSpline(1, w), [0.25, 0.5, 0.25, 0]);
  assert.equal(G.opoznienieObrazu(true), 1 / 60);
  assert.equal(G.opoznienieObrazu(false), G.POL_KROKU);
  // ruch jednostajny P_k = 10 k: obraz w chwili α = (N − 2 + α) · 10 — opóźnienie 2 kroki względem P_N, 1 względem t_{N−1}
  const st = { liczbaCial: 1, ciala: [poza(30, 0, 0)], cialaPrzed: [poza(20, 0, 0)], cialaPrzed2: [poza(10, 0, 0)], cialaPrzed3: [poza(0, 0, 0)] };
  const out = { liczbaCial: 0, ciala: [] };
  for (const a of [0, 0.25, 0.5, 1]) { G.pozyGladkie(st, a, 1, out, true, true); assert.ok(Math.abs(out.ciala[0].tx - (10 + 10 * a)) < 1e-9, `α ${a}: ${out.ciala[0].tx}`); }
  // dawna ścieżka bez zmian (spline = false): S_{N−1} + α (S_N − S_{N−1})
  G.pozyGladkie(st, 0.5, 1, out); assert.ok(Math.abs(out.ciala[0].tx - 20) < 1e-9);
});

test('wspólne jądro: ciągłe w położeniu i prędkości przez granicę kroku (pozy i wgniecenia jednym filtrem), FIR2 gasi drganie co krok', () => {
  // ciąg pozycji z drganiem naprzemiennym ±3 j. na ruchu przyspieszonym
  const P = (n) => 0.5 * n * n + (n % 2 ? 3 : -3);
  const pozyStanu = (n) => ({ liczbaCial: 1, ciala: [poza(P(n), 0, 0)], cialaPrzed: [poza(P(n - 1), 0, 0)], cialaPrzed2: [poza(P(n - 2), 0, 0)], cialaPrzed3: [poza(P(n - 3), 0, 0)] });
  const out = { liczbaCial: 0, ciala: [] };
  const X = (n, a) => G.pozyGladkie(pozyStanu(n), a, 1, out, true, true).ciala[0].tx;
  const h = 1e-4;
  for (let n = 5; n < 12; n++) {
    assert.ok(Math.abs(X(n, 1) - X(n + 1, 0)) < 1e-9, 'położenie ciągłe');
    const v1 = (X(n, 1) - X(n, 1 - h)) / h, v0 = (X(n + 1, h) - X(n + 1, 0)) / h;
    assert.ok(Math.abs(v1 - v0) < 1e-3, `prędkość ciągła: ${v1} / ${v0}`);
  }
  // drganie ±3 nie przechodzi: w chwilach α = 1 obraz = gładka parabola (bez składowej naprzemiennej)
  const d2 = [];
  for (let n = 6; n < 12; n++) d2.push(X(n + 1, 1) - 2 * X(n, 1) + X(n - 1, 1));
  for (const v of d2) assert.ok(Math.abs(v - 1) < 1e-9, `druga różnica ${v}`);
  // wgniecenia przez ten sam filtr: te same wagi co pozy
  const N = 1, hW = new G.HistoriaWgniecen(N, 2, { spline: true }), stW = { przesun: new Float32Array(2), cialo: new Int16Array(1) };
  for (let n = 0; n <= 8; n++) { stW.przesun[0] = P(n); hW.zapisz(stW, true); }
  const o = new Float32Array(2);
  for (const a of [0, 0.3, 1]) { hW.mieszaj(a, o, stW); assert.ok(Math.abs(o[0] - X(8, a)) < 1e-3, `α ${a}: wgniecenie ${o[0]} vs poza ${X(8, a)}`); }
});

test('wspólne jądro: komórka w wraku z historią rodzica zostaje w filtrze (bez skoku); bez dziedziczenia — wartość bieżąca; tryb dawny bez zmian', () => {
  const N = 1, o = new Float32Array(2);
  const run = (spline, rodzic) => {
    const h = new G.HistoriaWgniecen(N, 2, { c1: true, spline });
    const st = { przesun: new Float32Array(2), cialo: new Int16Array(1), rodzicHistorii: [-1, rodzic] };
    for (let n = 0; n < 6; n++) { st.przesun[0] = n; st.cialo[0] = 0; h.zapisz(st, true); }
    st.przesun[0] = 6; st.cialo[0] = 1; h.zapisz(st, true);        // komórka przechodzi do wraku 1
    h.mieszaj(0.5, o, st);
    return o[0];
  };
  const W = [0, 0, 0, 0]; G.wagiSpline(0.5, W);
  const filtr = W[0] * 6 + W[1] * 5 + W[2] * 4 + W[3] * 3;
  assert.ok(Math.abs(run(true, 0) - filtr) < 1e-6, 'dziedziczona historia — filtr');
  assert.equal(run(true, -1), 6, 'wrak bez historii — bieżące');
  assert.equal(run(false, 0), 6, 'tryb dawny (c1): skok na bieżące jak dotąd');
});

test('wspólne jądro: poza i czas śmierci komórki = obraz w chwili α = 0 (cialo.js, gladkoSpline)', () => {
  const a1 = poza(20, 5, 0.2), a2 = poza(10, 4, 0.1), a3 = poza(0, 1, 0.05);
  const st = { liczbaCial: 1, ciala: [poza(30, 7, 0.3)], cialaPrzed: [a1], cialaPrzed2: [a2], cialaPrzed3: [a3] };
  const out = { liczbaCial: 0, ciala: [] };
  const q = G.pozyGladkie(st, 0, 1, out, true, true).ciala[0], p = G.pozaStartuObrazu(a1, a2, a3, G.rekordPozy());
  for (const k of ['c', 's', 'tx', 'ty']) assert.ok(Math.abs(q[k] - p[k]) < 1e-12, k);
  // prawdziwe ciało: śmierć w kroku → czas t_{N−1} − 1/60
  zZiarnem(5, () => {
    const c = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
    c.gladko = true; c.gladkoSpline = true;
    for (let i = 0; i < 4; i++) krokCial([c]);
    const s = c.siatka;
    c.traf(s.X0 + s.nx * s.cs * 0.5, -10, 'yamato', { sonda: 12 });
    const st2 = c.stan();
    assert.ok(st2.liczbaNowych > 0);
    const k = st2.noweSmierci[0];
    assert.ok(Math.abs(st2.smierc[k * 4] - (st2.czasPrzed - 1 / 60)) < 1e-6);
    assert.ok(Array.isArray(st2.cialaPrzed3) && st2.cialaPrzed3[0].zywe === 1);
    c.zwolnij();
  });
});

test('wspólne jądro w bryle (scena pion): pozyGladkieBryly ze spline — α = 0 jak pozaStartuObrazuBryly', () => {
  const pb = (x, kat) => { const r = G.rekordPozyBryly(); r.zywe = 1; r.qz = Math.sin(kat / 2); r.qw = Math.cos(kat / 2); r.tx = x; r.x = x; G.macierzKwat(r.qx, r.qy, r.qz, r.qw, r.m); return r; };
  const a1 = pb(20, 0.2), a2 = pb(10, 0.1), a3 = pb(0, 0);
  const st = { liczbaCial: 1, ciala: [pb(30, 0.3)], cialaPrzed: [a1], cialaPrzed2: [a2], cialaPrzed3: [a3] };
  const out = { liczbaCial: 0, ciala: [] };
  const q = G.pozyGladkieBryly(st, 0, out, true, true).ciala[0], p = G.pozaStartuObrazuBryly(a1, a2, a3, G.rekordPozyBryly());
  assert.ok(Math.abs(q.tx - 10) < 1e-9 && Math.abs(p.tx - 10) < 1e-9);
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(q.m[i] - p.m[i]) < 1e-12);
});

// -------------------------------------------------------------------------------------------------- 1. małe odłamy

test('małe odłamy: próg silnika podniesiony i przywracany; drobnica rozpadu znakowana tylko z wysp ≥ progu gry', () => {
  HullBodies.init();
  const cfg = HullBodies.engine.config, baza = cfg.splitMinNodes;
  assert.equal(STYK.ustawMaleOdlamy(true), STYK.PROG_ODLAMU);
  assert.equal(cfg.splitMinNodes, STYK.PROG_ODLAMU);
  assert.equal(STYK.ustawMaleOdlamy(false), baza);
  // rzaz odcina wąski pas (≥ 4 i < progu węzłów): bez opcji — wrak; z opcją — drobnica znakowana w StanCiala.odlam
  const przebieg = (wl) => zZiarnem(9, () => {
    STYK.ustawMaleOdlamy(wl);
    try {
      const c = utworzCialoOkretu({ x: 0, y: 0, kat: 0 }); const s = c.siatka;
      // przy dziobie: rzaz odcina ~28 komórek (5 kolumn od najdalszej kolumny szablonu)
      let x1 = 0; for (let k = 0; k < c.szablon.length; k++) if (c.szablon[k]) x1 = Math.max(x1, k % s.nx);
      const x = s.X0 + (x1 - 4) * s.cs;
      c.tnij(x, -400, x, 400, {});
      for (let i = 0; i < 30; i++) krokCial([c]);
      const st = c.stan();
      let odl = 0, wraki = 0; for (let k = 0; k < st.cialo.length; k++) { if (st.cialo[k] === -1 && st.odlam[k]) odl++; if (st.cialo[k] > 0) wraki++; }
      c.zwolnij();
      return { odl, wraki };
    } finally { STYK.ustawMaleOdlamy(false); }
  });
  const bez = przebieg(false), z = przebieg(true);
  assert.equal(bez.odl, 0, 'bez opcji: brak znakowania wysp jako odłamów (okruchy < 4 — jak dotąd)');
  assert.ok(bez.wraki > 0 && bez.wraki < STYK.PROG_ODLAMU, `bez opcji: mały wrak ${bez.wraki} kom.`);
  assert.equal(z.wraki, 0, 'z opcją: mały wrak nie powstaje');
  assert.ok(z.odl >= 4, `z opcją: komórki odłamu ${z.odl}`);
});

test('małe odłamy (złom stylu 6): komórki drobnicy → bryły w locie (góra / dół), bez ściany krateru; mocniejszy pion i szybszy obrót', () => {
  const s = { nx: 10, ny: 10, cs: 15, X0: -75, Y0: -75 }, N = 100;
  const st = {
    nx: 10, ny: 10, cs: 15, X0: -75, Y0: -75, cialo: new Int16Array(N), przesun: new Float32Array(N * 2), przesunOst: new Float32Array(N * 2),
    smierc: new Float32Array(N * 4), smiercPoza: new Float32Array(N * 4), noweSmierci: new Int32Array(N), liczbaNowych: 0,
    przyczyna: new Uint8Array(N), kop: new Float32Array(N * 3), ped: new Float32Array(N * 3), wlasciciel: new Int16Array(N).fill(-1),
    odlam: new Uint8Array(N), wersja: 1, liczbaCial: 1, ciala: [poza(0, 0, 0)], czas: 1,
  };
  // komórki 0–49 żyją (okręt), 50–61 giną jako drobnica (przyczyna zgniot — bez opcji poszłyby na stertę)
  for (let k = 0; k < N; k++) { st.cialo[k] = k < 50 ? 0 : -2; st.smiercPoza[k * 4] = 1; }
  const smierc = (z) => {
    for (let k = 50; k < 62; k++) {
      st.cialo[k] = -1; st.smierc[k * 4] = 1; st.smierc[k * 4 + 1] = 300; st.przyczyna[k] = 1; st.odlam[k] = 1; st.wlasciciel[k] = 0;
      st.noweSmierci[st.liczbaNowych++] = k;
    }
    st.wersja++; z.aktualizuj(st, null, 1); st.liczbaNowych = 0;
  };
  const z = new ZlomOkretu({ siatka: s, styl: 6, maleOdlamy: true });
  z.energiaStyku = 800;
  smierc(z);
  for (let k = 50; k < 62; k++) { assert.equal(z.los[k], LOS.BRYLA, `komórka ${k}`); assert.equal(z.podpora[k], -1, 'bez ściany krateru'); }
  const b = z.b;
  let ile = 0, gora = 0, dol = 0;
  for (let i = 0; i < z.M; i++) {
    if (!b.zywa[i]) continue;
    ile++;
    const vr = Math.hypot(b.vx[i] - 300, b.vy[i], b.vz[i]);
    assert.ok(Math.abs(b.vz[i]) >= NASTAWY_ZLOMU.vz6m * vr - 1e-3, 'pion ≥ vz6m × wyrzut');
    if (b.vz[i] > 0) gora++; else dol++;
    assert.ok(Math.hypot(b.wx[i], b.wy[i], b.wz[i]) >= NASTAWY_ZLOMU.obrot6m * 0.6 * 0.45 - 1e-6, 'obrót nowego trybu');
  }
  assert.ok(ile >= 2 && gora >= 1 && dol >= 1, `bryły ${ile}, w górę ${gora}, w dół ${dol}`);
  // bez opcji ta sama śmierć to zgniot: komórki przy żywym kadłubie idą na stertę (los ZLOM), nie w bryły drobnicy
  const z0 = new ZlomOkretu({ siatka: s, styl: 6 });
  for (let k = 50; k < 62; k++) st.cialo[k] = -2;
  smierc(z0);
  assert.ok(Array.from({ length: 12 }, (_, j) => z0.los[50 + j]).some((l) => l === LOS.ZLOM), 'bez opcji — sterta jak dotąd');
});

// ------------------------------------------------------------------------------------------------- 2. koziołkowanie

test('koziołkowanie: start od zera z ciągłą prędkością, tylko średnie odłamy bez styku; pauza w styku; dziecko dziedziczy', () => {
  assert.equal(K.drogaKozla(0), 0);
  const tau = K.ROZBIEG, e = 1e-6;
  assert.ok(Math.abs((K.drogaKozla(tau + e) - K.drogaKozla(tau - e)) / (2 * e) - 1) < 1e-4, 'prędkość ciągła na końcu rozbiegu');
  assert.ok(K.drogaKozla(1e-3) < 1e-5, 'start bez skoku');
  const nx = 20, ny = 10, N = nx * ny;
  const st = { nx, ny, cs: 15, X0: 0, Y0: 0, cialo: new Int16Array(N), liczbaCial: 3, ciala: [poza(0, 0, 0), poza(0, 0, 0), poza(0, 0, 0)], rodzicHistorii: [-1, -1, -1] };
  // ciało 0: 150 komórek, wrak 1: 40 komórek, wrak 2: 10 komórek
  for (let k = 0; k < N; k++) st.cialo[k] = k < 150 ? 0 : k < 190 ? 1 : 2;
  st.ciala.forEach((c, i) => { c.zywe = 1; c.nr = i; });
  const kz = new K.KozlyOkretu({ szablon: new Uint8Array(N).fill(1), zSrodek: 10 });
  let styk = new Set([1]);
  const out = K.wynikKozla();
  for (let t = 0; t <= 0.5; t += 1 / 60) kz.krok(st, t, (nr) => styk.has(nr));
  assert.equal(kz.poza(1, 0.5, out), false, 'w styku — bez kozła');
  assert.equal(kz.poza(0, 0.5, out), false, 'okręt — nigdy');
  styk = new Set();
  let t = 0.5;
  for (; t <= 1.0; t += 1 / 60) kz.krok(st, t, (nr) => styk.has(nr));
  assert.ok(kz.poza(1, t, out), 'po spokoju — kozioł');
  const t0 = kz.c[1].t0;
  // tuż po starcie: obrót ≈ I (bez skoku)
  kz.poza(1, t0 + 1e-3, out);
  assert.ok(Math.abs(out.r[0] - 1) < 1e-6 && Math.abs(out.r[8] - 1) < 1e-6 && Math.abs(out.t[2]) < 1e-4);
  // oś w płaszczyźnie gry: r · (ax, ay, 0) = (ax, ay, 0)
  kz.poza(1, t0 + 3, out);
  const s1 = kz.c[1];
  assert.ok(Math.abs(out.r[0] * s1.ax + out.r[1] * s1.ay - s1.ax) < 1e-9 && Math.abs(out.r[6] * s1.ax + out.r[7] * s1.ay) < 1e-9);
  // środek komórek odłamu na wysokości zSrodek stoi w miejscu (poza dryfem)
  const c = [s1.cx, s1.cy, s1.cz], q = [0, 1, 2].map((i) => out.r[i * 3] * c[0] + out.r[i * 3 + 1] * c[1] + out.r[i * 3 + 2] * c[2] + out.t[i]);
  assert.ok(Math.abs(q[0] - c[0]) < 1e-9 && Math.abs(q[1] - c[1]) < 1e-9);
  // pauza w styku: kąt stoi
  styk = new Set([1]);
  kz.krok(st, t0 + 3, (nr) => styk.has(nr));
  const a1 = kz.czasAktywny(1, t0 + 3.5), a2 = kz.czasAktywny(1, t0 + 5);
  assert.equal(a1, a2, 'pauza');
  styk = new Set();
  kz.krok(st, t0 + 5, () => false);
  assert.ok(Math.abs(kz.czasAktywny(1, t0 + 5) - a2) < 1e-9 && kz.czasAktywny(1, t0 + 6) > a2 + 0.99, 'wznowienie bez skoku');
  // rozpad: dziecko (wrak 3) z historią rodzica 1 dziedziczy kozła
  st.liczbaCial = 4; st.ciala.push({ ...poza(0, 0, 0), nr: 3 }); st.rodzicHistorii.push(1);
  for (let k = 170; k < 190; k++) st.cialo[k] = 3;
  kz.krok(st, t0 + 6, () => false);
  const o1 = K.wynikKozla(), o3 = K.wynikKozla();
  kz.poza(1, t0 + 6.2, o1); kz.poza(3, t0 + 6.2, o3);
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(o1.r[i] - o3.r[i]) < 1e-12);
  // za duży (połówka) i za mały — nie
  assert.equal(kz.poza(2, t0 + 6, out), true, 'wrak 10 komórek (≥ KOZIOL_MIN) — tak');
  const kz2 = new K.KozlyOkretu({ szablon: new Uint8Array(150).fill(1) });
  assert.equal(kz2.limit, Math.floor(150 * K.KOZIOL_UDZIAL));
});

// ------------------------------------------------------------------------------------------------------ 3. odbicia

function kadlubTestowy() {
  // okręt 20 × 10 komórek po 15 j. w (0, 0), wysokość −10 … 30, nieruchomy
  const nx = 20, ny = 10, N = nx * ny;
  const st = { nx, ny, cs: 15, X0: 0, Y0: 0, cialo: new Int16Array(N), liczbaCial: 1, ciala: [{ ...poza(0, 0, 0), vx: 0, vy: 0, w: 0, zywe: N }] };
  const mapa = { w: (x, y) => (x >= 0 && y >= 0 && x < 300 && y < 150 ? 30 : -Infinity) };
  return { st, pozy: null, mapa, zMin: new Float32Array(N).fill(-10) };
}
function brylaLeci(z, i, P, v, t0 = 0) {
  const b = z.b;
  b.zywa[i] = 1; b.komorek[i] = 2; b.r[i] = 20; b.nr[i] = i + 1;
  b.px[i] = P[0]; b.py[i] = P[1]; b.pz[i] = P[2]; b.t0[i] = t0;
  b.vx[i] = v[0]; b.vy[i] = v[1]; b.vz[i] = v[2];
  b.wx[i] = 0.4; b.wy[i] = -0.3; b.wz[i] = 0.9;
  b.pc[i] = 1; b.ps[i] = 0; b.ptx[i] = 0; b.pty[i] = 0;
}

test('odbicia: kawałek wpadający w kadłub z góry odbija się w górę (strata energii), tor ciągły w położeniu i orientacji', () => {
  const h = kadlubTestowy();
  const z = new ZlomOkretu({ siatka: { nx: 20, ny: 10, cs: 15, X0: 0, Y0: 0 }, styl: 6 });
  brylaLeci(z, 0, [150, 75, 60], [10, 0, -120]);
  const ob = new O.OdbiciaKawalkow();
  // krok co 1/60: kawałek wpada w mapę (30 + zapas) po ~0,3 s
  let tb = -1;
  const p0 = [0, 0, 0], p1 = [0, 0, 0], Q0 = new Float64Array(9), Q1 = new Float64Array(9);
  for (let n = 1; n < 60 && tb < 0; n++) {
    const t = n / 60;
    z.pozycjaBryly(0, t, p0); O.orientacjaBryly(z.b, 0, t, Q0);
    if (ob.krok([z], [h], t) > 0) {
      tb = t;
      z.pozycjaBryly(0, t, p1); O.orientacjaBryly(z.b, 0, t, Q1);
      for (let j = 0; j < 3; j++) assert.ok(Math.abs(p1[j] - p0[j]) < 1e-6, `położenie ciągłe (${j}): ${p0[j]} → ${p1[j]}`);
      for (let j = 0; j < 9; j++) assert.ok(Math.abs(Q1[j] - Q0[j]) < 1e-6, 'orientacja ciągła');
    }
  }
  assert.ok(tb > 0, 'odbicie było');
  const b = z.b;
  assert.ok(b.vz[0] > 0 && b.vz[0] < 120 * O.SPREZYSTOSC + 1e-6, `vz po odbiciu ${b.vz[0]}`);
  assert.ok(Math.abs(b.vx[0] - 10 * (1 - O.TARCIE)) < 1e-6, 'tarcie stycznej');
  // po odbiciu kawałek wychodzi: następne kroki już nie odbijają, a środek idzie w górę
  const n0 = ob.licz.odbicia;
  for (let n = 1; n < 30; n++) ob.krok([z], [h], tb + n / 60);
  assert.equal(ob.licz.odbicia, n0);
  z.pozycjaBryly(0, tb + 0.5, p0);
  assert.ok(p0[2] > p1[2]);
  // shader: ta sama droga odrzutu (k stałe) — pozycjaBryly w tb + 1 s = p(tb) + v · 1
  z.pozycjaBryly(0, tb + 1, p0);
  assert.ok(Math.abs(p0[2] - (p1[2] + b.vz[0])) < 1e-6);
  assert.ok(z.wersjaBryl > 0 && z._bZm0 === 0 && z._bZm1 === 0, 'wiersz do wysyłki');
});

test('odbicia: w bok (wejście przez burtę), kawałek oddalający się i nad kadłubem — bez odbicia; martwa komórka — przelot', () => {
  const h = kadlubTestowy();
  const z = new ZlomOkretu({ siatka: { nx: 20, ny: 10, cs: 15, X0: 0, Y0: 0 }, styl: 6 });
  brylaLeci(z, 0, [-20, 75, 5], [200, 0, 0]);
  const ob = new O.OdbiciaKawalkow();
  for (let n = 1; n < 30; n++) ob.krok([z], [h], n / 60);
  assert.equal(ob.licz.odbicia, 1);
  assert.ok(z.b.vx[0] < 0 && z.b.vx[0] > -200 * O.SPREZYSTOSC - 1e-6, `vx ${z.b.vx[0]}`);
  // oddala się (w środku, ale z prędkością na zewnątrz): bez zmian
  const z2 = new ZlomOkretu({ siatka: { nx: 20, ny: 10, cs: 15, X0: 0, Y0: 0 }, styl: 6 });
  brylaLeci(z2, 0, [150, 75, 20], [0, 0, 50]);
  assert.equal(new O.OdbiciaKawalkow().krok([z2], [h], 0.1), 0);
  // dziura w kadłubie: komórki pod torem martwe — przelot
  for (let k = 0; k < h.st.cialo.length; k++) if (((k % 20) >= 8 && (k % 20) <= 12)) h.st.cialo[k] = -1;
  const z3 = new ZlomOkretu({ siatka: { nx: 20, ny: 10, cs: 15, X0: 0, Y0: 0 }, styl: 6 });
  brylaLeci(z3, 0, [150, 75, 60], [0, 0, -120]);
  const ob3 = new O.OdbiciaKawalkow();
  for (let n = 1; n < 90; n++) ob3.krok([z3], [h], n / 60);
  assert.equal(ob3.licz.odbicia, 0, 'przez dziurę na wylot');
});

test('odbicia: oś × kąt — macierz z osKat odtwarza orientację (także kąt bliski π)', () => {
  const b = { t0: [0], wx: [0.3], wy: [-1.2], wz: [0.5], ox: [2.9], oy: [0.4], oz: [-0.7], k0: [O.K_STALE] };
  const Q = O.orientacjaBryly(b, 0, 1.7, new Float64Array(9)), o = O.osKat(Q, [0, 0, 0]);
  const b2 = { t0: [0], wx: [0], wy: [0], wz: [0], ox: [o[0]], oy: [o[1]], oz: [o[2]], k0: [O.K_STALE] };
  const Q2 = O.orientacjaBryly(b2, 0, 0, new Float64Array(9));
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(Q[i] - Q2[i]) < 1e-6, `${i}: ${Q[i]} vs ${Q2[i]}`);
});

// --------------------------------------------------------------------------------------------- styk „bez odbicia”

test('styk „bez odbicia”: restitution 0 przy zbliżaniu w styku, poza nim nastawy gry; wariant „gra” bez zmian', () => {
  HullBodies.init();
  const cfg = HullBodies.engine.config;
  STYK.ustawStyk('gra');
  const gra = { restitution: cfg.restitution, crushStrength: cfg.crushStrength };
  assert.ok(gra.restitution > 0);
  const w = STYK.WARIANTY_STYKU.bezOdbicia;
  assert.equal(w.zgniotSzybki.plus.restitution, 0);
  assert.equal(w.zgniotSzybki.crushStrength, gra.crushStrength, 'granica zgniotu gry');
  assert.equal(STYK.ustawStyk('bezOdbicia'), 'bezOdbicia');
  // dwa okręty: zbliżanie 300 j/s → restitution 0; rozchodzenie się → gra
  const a = utworzCialoOkretu({ x: 0, y: 0, kat: 0 }), b = utworzCialoOkretu({ x: 0, y: 900, kat: 0 });
  try {
    a.okret.vy = -300;                                         // gra: y w dół — ku okrętowi b (Y dema +900)
    assert.equal(STYK.zgniotSzybki(a, b), true);
    assert.equal(cfg.restitution, 0);
    a.okret.vy = 300;
    STYK.zgniotSzybki(a, b);
    assert.equal(cfg.restitution, gra.restitution);
  } finally { a.zwolnij(); b.zwolnij(); STYK.ustawStyk('gra'); }
  assert.equal(cfg.restitution, gra.restitution);
  assert.equal(cfg.crushStrength, gra.crushStrength);
});
