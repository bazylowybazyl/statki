// Ogień spadających części okrętu (`src/3d/okretySzkielet/ogienWejscia/odpadki.js`): kształt z węzłów, ciągłość przy pękaniu, gaśnięcie.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import '../src/3d/tsl/pamiecTypow.js';                       // jak w grze: bez niej budowa grafu trwa sekundy
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { CZESC_SPADKU, zbierzSpadki } from '../src/okrety-szkielet/spadanie.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { KAFEL, Skladowe, kafelCzesci, zasiegCzesci } from '../src/3d/okretySzkielet/ogienWejscia/ksztaltCzesci.js';
import { OGIEN_ODPADKOW, OgienOdpadkow } from '../src/3d/okretySzkielet/ogienWejscia/odpadki.js';
import { MIEJSC, WEKTOROW } from '../src/3d/okretySzkielet/ogienWejscia/odpadkiTSL.js';

const BEZ = { skip: saDaneOkretow ? false : 'brak danych okrętów' }, DT = 1 / 60;
const SLONCE = { x: 0.8, y: 0.3, z: 0.52 }, GORA = { x: 1, y: 0, z: 0 };

/** Dwa prostopadłościany z węzłów co 10 m połączone jedną belką. */
function dwieBryly() {
  const pos = [], a = [], b = [], nr = new Map();
  const bryla = (ox, nx, ny, nz) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    nr.set(`${ox + i},${j},${k}`, pos.length / 3); pos.push((ox + i) * 10, j * 10, k * 10);
    for (const [di, dj, dk] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { const q = nr.get(`${ox + i - di},${j - dj},${k - dk}`); if (q !== undefined && i >= di) { a.push(q); b.push(pos.length / 3 - 1); } }
  } };
  bryla(0, 12, 6, 5); bryla(20, 6, 6, 5);
  a.push(nr.get('11,0,0')); b.push(nr.get('20,0,0'));
  return { sz: { a, b, pos: Float64Array.from(pos), n: pos.length / 3 }, X: Float64Array.from(pos) };
}

test('węzły trafiają do właściwej części, a kafel zna początek i koniec bryły na nitce wiatru', () => {
  const { sz, X } = dwieBryly(), zerw = new Uint8Array(sz.a.length), S = new Skladowe(sz.n), kto = new Int32Array(8);
  assert.equal(S.licz(sz, zerw).ile, 1, 'całość po belkach');
  zerw[zerw.length - 1] = 1;
  assert.equal(S.licz(sz, zerw).ile, 2, 'po zerwaniu łącznika dwie części');
  S.dopasuj(X, 2, [55, 25, 20, 225, 25, 20], [70, 45], kto);
  assert.deepEqual([S.od[kto[0] + 1] - S.od[kto[0]], S.od[kto[1] + 1] - S.od[kto[1]]], [360, 180]);
  // wiatr wzdłuż osi x: większa bryła ma 110 m długości
  const E = [1, 0, 0, 0, 1, 0, 0, 0, 1], Z = zasiegCzesci(S, X, kto[0], E, 55, 25, 20, new Float64Array(7));
  assert.deepEqual([...Z], [-55, 55, -25, 25, -20, 20, 360]);
  const T = kafelCzesci(S, X, kto[0], E, 55, 25, 20, [-55, 55, 0, 0, 40, 40], 10, new Float32Array(KAFEL * KAFEL * 4)), w = (x, y) => T.subarray((y * KAFEL + x) * 4, (y * KAFEL + x) * 4 + 4);
  const srodek = w(16, 16), rog = w(1, 1);
  assert.ok(srodek[0] < 0.02 && srodek[1] > 0.98 && srodek[2] > 0.8, [...srodek].join(' '));
  assert.ok(rog[2] < 0.05, 'poza bryłą pusto');
  for (const v of T) assert.ok(v >= -0.001 && v <= 1.001);
});

const k = { x: 3000, y: -2000, R: 6371000, id: 'earth' }, W = 32, H = 16;
const pole = przygotujPole({ width: W, height: H, data: new Uint8Array(W * H * 4), heightM: new Int16Array(W * H).fill(210), temp: new Uint8Array(W * H), moist: new Uint8Array(W * H) }, k.R, 21);
const d = saDaneOkretow ? { atlas: await daneModelu('atlas'), bellator: await daneModelu('bellator') } : null;

/** Bellator zniszczony `h` metrów nad planetą, a przy nim ogień jak na stronie. */
function spadanie(h, dol, bok = 0) {
  const sc = new ScenaSzkieletu(d, { gracz: 'atlas', kukly: ['bellator'], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.wnetrznosci.ustaw(true); sc.ustawZderzenia('kruche'); sc.ustawGrunt('ustepuje'); sc.ustawSpadanie('rozpad');
  const p = sc.planeta21 = strefaPlanety(k, pole), ok = sc.kukly[0], X = k.x + k.R;
  sc.gracz.ustawPoze(X + 1e6, k.y, 0, 0);
  ok.ustawPoze(X + h, k.y, 0, 0, -dol, bok, 0, orientacjaStartu(p, X + h, k.y, 0, 0));
  sc.krok(); sc.wnetrznosci.smierc(ok, 'test');
  const kroki = [], O = new OgienOdpadkow({ warmup: { add: w => kroki.push(w) }, addFxStep: s => kroki.push(s) }, new THREE.Group()), fiz = { spadki: null, okrety: sc.okrety }, kam = { x: 0, y: 0, z: 0, px: 900 };
  const klatka = (krok = true) => {
    if (krok) sc.krok();
    fiz.spadki = zbierzSpadki(sc);
    const b = ok.model.bodies[0].pos; kam.x = b.x + 900; kam.y = b.y + 1500; kam.z = b.z + 400;
    O.klatka(fiz, () => null, DT, kam, SLONCE, GORA);
  };
  return { sc, ok, O, fiz, klatka, kroki };
}
/** Ile ognia widać: suma po częściach, ważona wielkością. */
const ognia = O => { let s = 0; for (const c of O.czesci) if (c.zyje && c.maKafel) s += c.sila * Math.max(c.zar, c.pozar) * c.R * c.R; return s; };

test('ogień nie owija miejsc, w których gra niczego nie rysuje', () => {
  const { sz, X } = dwieBryly(), E = [1, 0, 0, 0, 1, 0, 0, 0, 1], kto = new Int32Array(8), zerw = new Uint8Array(sz.a.length);
  zerw[zerw.length - 1] = 1;
  // belki przy pierwszych 5 warstwach większej bryły liczy tylko fizyka
  const niewid = Uint8Array.from(sz.a, (a, e) => (Math.min(X[a * 3], X[sz.b[e] * 3]) < 45 ? 1 : 0)), S = new Skladowe(sz.n).licz({ ...sz, niewid }, zerw);
  S.dopasuj(X, 1, [55, 25, 20], [70], kto);
  assert.equal(S.od[kto[0] + 1] - S.od[kto[0]], 360, 'część rozpoznana po wszystkich węzłach');
  assert.equal(zasiegCzesci(S, X, kto[0], E, 55, 25, 20, new Float64Array(7))[0], -5, 'kształt zaczyna się od widocznych belek');
  // przypięta płyta oddaje swoje węzły, oderwana nie
  const M = { n: 1, rozne: Int32Array.of(0, 1, -1), nRozne: Uint8Array.of(2) };
  assert.equal(zasiegCzesci(S.licz({ ...sz, niewid }, zerw, { M, stan: Uint8Array.of(0) }), X, kto[0], E, 55, 25, 20, new Float64Array(7))[0], -55);
  assert.equal(zasiegCzesci(S.licz({ ...sz, niewid }, zerw, { M, stan: Uint8Array.of(1) }), X, kto[0], E, 55, 25, 20, new Float64Array(7))[0], -5);
});

test('ogień narasta, przechodzi na kawałki pękającego kadłuba bez skoku i pali się na każdym z nich', BEZ, () => {
  const { O, fiz, klatka } = spadanie(34000, 2500, 400);
  let przed = 0, skok = 0, naj = 0, sladow = 0;
  for (let i = 0; i < 11 * 60; i++) {
    klatka();
    const t = ognia(O);
    naj = Math.max(naj, t); skok = Math.max(skok, Math.abs(t - przed)); przed = t;
    sladow = Math.max(sladow, O.czesci.filter(c => c.gasnie).length);
    for (let q = 0; q < O.n * WEKTOROW * 4; q++) assert.ok(Number.isFinite(O.gpu.dane.array[q]), `liczba ${q} w klatce ${i}`);
  }
  assert.ok(skok < 0.09 * naj, `największy skok ${(100 * skok / naj).toFixed(1)}% na klatkę`);
  assert.ok(sladow > 0, 'pęknięcie zostawia gasnący ślad');
  const s = fiz.spadki[0], n = s.c.length / CZESC_SPADKU, plonie = O.czesci.filter(c => c.zyje && !c.gasnie && c.maKafel && c.sila > 0.9);
  assert.ok(n >= 3 && plonie.length === n, `części ${n}, płonie ${plonie.length}`);
  assert.ok(O.n <= MIEJSC && O.gpu.gaz.visible && O.gpu.gaz.geometry.instanceCount === 2 * O.n);
  // Kolejność części w migawce się zmienia, a ogień trzyma się numeru ciała.
  const byly = plonie.map(c => [c.cialo, c.i]).sort().join('|'), c = s.c, odwr = new Float64Array(c.length);
  for (let q = 0; q < n; q++) odwr.set(c.subarray(q * CZESC_SPADKU, (q + 1) * CZESC_SPADKU), (n - 1 - q) * CZESC_SPADKU);
  fiz.spadki = [{ ...s, c: odwr }];
  O.klatka(fiz, () => null, DT, { x: s.c[0] + 900, y: s.c[1] + 1500, z: 400, px: 900 }, SLONCE, GORA);
  assert.equal(O.czesci.filter(q => q.zyje && !q.gasnie).map(q => [q.cialo, q.i]).sort().join('|'), byly);
});

test('ogień gaśnie po upadku i znika po resecie; bez spadania nic się nie rysuje', BEZ, () => {
  const { sc, O, fiz, klatka } = spadanie(9000, 1500);
  for (let i = 0; i < 180; i++) klatka();
  assert.ok(O.n > 0 && O.czesci.some(c => c.pozar > 0.2), 'nad ziemią się pali');
  const S = sc.spadanie.lista[0];
  for (let i = 0; i < 40 * 60 && S.p.spada; i++) klatka();
  assert.ok(!S.p.spada, 'wrak dotknął ziemi');
  let klatek = 0;
  while (O.n && klatek++ < 30 * 60) klatka();
  assert.equal(O.n, 0, 'po upadku ognia nie ma');
  assert.equal(O.gpu.gaz.visible, false);
  const nowy = spadanie(9000, 1500);
  for (let i = 0; i < 180; i++) nowy.klatka();
  nowy.fiz.spadki = null; nowy.fiz.okrety = [];
  nowy.O.klatka(nowy.fiz, () => null, DT, { x: 0, y: 0, z: 0, px: 900 }, SLONCE, GORA);
  nowy.O.klatka(nowy.fiz, () => null, DT, { x: 0, y: 0, z: 0, px: 900 }, SLONCE, GORA);
  assert.ok(!nowy.O.gpu.gaz.visible && nowy.O.czesci.every(c => !c.zyje));
  assert.equal(fiz.okrety, sc.okrety);
});

test('najwyżej tyle części naraz, ile jest miejsc: zostają największe na ekranie', () => {
  const { sz, X } = dwieBryly(), rama = { o: [0, 0, 0], pos: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  const okrety = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, X, zerw: new Uint8Array(sz.a.length), zerwLicz: 0, sz, d: { obrys: { x0: 0, x1: 250, y0: 0, y1: 50, z0: 0, z1: 40 } }, model: { ramaM: rama } }));
  const O = new OgienOdpadkow({ warmup: { add() {} } }, new THREE.Group());
  const spadki = okrety.map((o, i) => { const c = new Float64Array(8 * CZESC_SPADKU); for (let q = 0; q < 8; q++) c.set([55 + 300 * q, 25, 20 + 900 * i, 0, 0, -400, 80 - q * 8 - i, 0.2, 1, 9000, q], q * CZESC_SPADKU); return { id: o.id, c }; });
  for (let i = 0; i < 120; i++) O.klatka({ spadki: spadki.slice(), okrety }, () => null, DT, { x: 1000, y: -4000, z: 0, px: 900 }, SLONCE, { x: 0, y: 0, z: 1 });
  const zywe = O.czesci.filter(c => c.zyje && !c.gasnie && c.chce);
  assert.ok(zywe.length <= OGIEN_ODPADKOW.zywych && O.czesci.length === MIEJSC, String(zywe.length));
});

test('jeden graf na wszystkie części; obie siatki idą do rozgrzewki', () => {
  const wpisy = [], O = new OgienOdpadkow({ warmup: { add: w => wpisy.push(w) }, addFxStep: s => wpisy.push(s) }, new THREE.Group());
  assert.deepEqual(wpisy.filter(w => w.objects).map(w => w.phase), ['loading', 'loading']);
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }, r = new THREE.WebGPURenderer({ canvas });
  r.hasFeature = () => false;
  for (const s of [O.gpu.gaz, O.gpu.iskry]) {
    s.geometry.instanceCount = 2;
    const b = r.backend.createNodeBuilder(s, r); b.material = b.context.material = s.material; b.camera = new THREE.PerspectiveCamera(); b.scene = new THREE.Scene(); b.build();
    assert.match(b.vertexShader + b.fragmentShader, /ogienOdpadkow/);
    if (s === O.gpu.gaz) assert.match(b.fragmentShader, /output\.depth/, 'głębia w miejscu, w którym gaz świeci');
  }
});
