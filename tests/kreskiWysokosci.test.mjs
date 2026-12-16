// Kreski wysokości okrętów (nowa gra, `src/gra/mysliwce/kreski.js`): próg z wysokości kadłuba, barwa strony, znak u stopy,
// brak kreski zniszczonego, pozycje względem punktu odniesienia siatki, wygaszanie w skoku gracza.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KRESKI_OKRETOW as T, ODCINKI_OKRETU, barwaKreski, progKreski, kreskaOkretu, napedBlokujeKreski, krokMnoznika } from '../src/gra/mysliwce/kreski.js';
import { stronaInterfejsu } from '../src/gra/interfejs/encje.js';
import { OBRAZ_MYSLIWCOW } from '../src/gra/mysliwce/obraz.js';

const bufory = (n = 16) => ({ P: new Float32Array(n * 6), C: new Float32Array(n * 6) });
const okret = (o = {}) => ({ x: 1000, y: -500, z: 400, yaw: 0, dlugosc: 1000, wys: 120, strona: 'wrog', zniszczony: false, ...o });
const O = { x: 900, y: -450, z: 0 };

test('próg: w kadłubie 0, narasta gładko, potem 1 — symetrycznie nad i pod płaszczyzną', () => {
  const wys = 120, h = 60;
  assert.equal(progKreski(0, wys), 0);
  assert.equal(progKreski(h, wys), 0);
  assert.equal(progKreski(h + T.zapas, wys), 0);
  const d = Math.max(T.narostMin, h * T.narost);
  assert.equal(progKreski(h + T.zapas + d, wys), 1);
  assert.equal(progKreski(5000, wys), 1);
  // ciągłość: brak skoku większego niż krok narostu
  let prev = 0;
  for (let z = 0; z <= 300; z += 1) {
    const w = progKreski(z, wys);
    assert.ok(w >= prev - 1e-12, 'monotoniczna');
    assert.ok(w - prev < 0.06, `skok przy z = ${z}`);
    assert.equal(w, progKreski(-z, wys));
    prev = w;
  }
  // wyższy kadłub — później
  assert.ok(progKreski(120, 300) < progKreski(120, 60));
});

test('barwa strony: ta sama co kreski maszyn, neutralny stonowany i pod progiem bloomu', () => {
  assert.deepEqual([...barwaKreski('gracz')], OBRAZ_MYSLIWCOW.barwy.swoj);
  assert.deepEqual([...barwaKreski('sojusznik')], OBRAZ_MYSLIWCOW.barwy.swoj);
  assert.deepEqual([...barwaKreski('wrog')], OBRAZ_MYSLIWCOW.barwy.wrog);
  const n = barwaKreski('neutralny');
  assert.notDeepEqual([...n], [...barwaKreski('wrog')]);
  assert.notDeepEqual([...n], [...barwaKreski('gracz')]);
  // strona z rdzenia przez interfejs
  assert.deepEqual(barwaKreski(stronaInterfejsu('piraci', 'x')), barwaKreski('wrog'));
  assert.deepEqual(barwaKreski(stronaInterfejsu('tn', 'x')), barwaKreski('sojusznik'));
  assert.deepEqual(barwaKreski(stronaInterfejsu(null, 'frachtowiec')), barwaKreski('neutralny'));
  for (const s of ['gracz', 'wrog', 'neutralny']) for (const c of barwaKreski(s)) assert.ok(c * Math.max(T.pion, T.stopa) < 0.9);
});

test('kreska: pion do płaszczyzny, odcinek kursu ku dziobowi, poprzeczka w stopie — względem punktu odniesienia', () => {
  const { P, C } = bufory();
  const zPl = 50;
  const k = kreskaOkretu(P, C, 0, 16, okret({ yaw: Math.PI / 2 }), O, zPl);
  assert.equal(k, ODCINKI_OKRETU);
  const bx = 100, by = -50, bz = 400, fz = zPl;
  // pion
  assert.deepEqual([...P.slice(0, 6)].map((v) => +v.toFixed(3)), [bx, by, bz, bx, by, fz]);
  // kurs (yaw 90° — północ, +y): od rufy (−tyl·L) do dziobu (+przód·L), na płaszczyźnie
  const kurs = [...P.slice(6, 12)].map((v) => +v.toFixed(3));
  assert.deepEqual(kurs, [bx, by - T.tyl * 1000, fz, bx, by + T.przod * 1000, fz].map((v) => +v.toFixed(3)));
  assert.ok(T.przod > T.tyl);
  assert.ok(Math.abs((T.przod + T.tyl) - 0.5) < 1e-9, 'ok. połowy długości kadłuba');
  // poprzeczka prostopadle do kursu, środek w stopie
  const q = [...P.slice(12, 18)];
  assert.ok(Math.abs((q[0] + q[3]) / 2 - bx) < 1e-3 && Math.abs((q[1] + q[4]) / 2 - by) < 1e-3);
  assert.ok(Math.abs(q[1] - q[4]) < 1e-3 && Math.abs(Math.abs(q[0] - q[3]) - 2 * T.poprzeczka * 1000) < 1e-3);
  assert.equal(q[2], fz); assert.equal(q[5], fz);
  // barwa wroga × jasność
  assert.ok(Math.abs(C[0] - T.barwy.wrog[0] * T.pion) < 1e-6);
  assert.ok(Math.abs(C[6] - T.barwy.wrog[0] * T.stopa) < 1e-6);
});

test('bez kreski: zniszczony, przy płaszczyźnie, mnożnik skoku 0, brak miejsca w buforze', () => {
  const { P, C } = bufory();
  assert.equal(kreskaOkretu(P, C, 0, 16, okret({ zniszczony: true }), O, 0), 0);
  assert.equal(kreskaOkretu(P, C, 0, 16, okret({ z: 30 }), O, 0), 0);
  assert.equal(kreskaOkretu(P, C, 0, 16, okret(), O, 0, 0), 0);
  assert.equal(kreskaOkretu(P, C, 14, 16, okret(), O, 0), 14);
  assert.equal(kreskaOkretu(P, C, 0, 16, null, O, 0), 0);
  // pod płaszczyzną — kreska w górę
  const k = kreskaOkretu(P, C, 0, 16, okret({ z: -400 }), O, 0);
  assert.equal(k, ODCINKI_OKRETU);
  assert.ok(P[5] > P[2]);
});

test('narastanie: jasność kreski = próg × mnożnik (bez przeskoku)', () => {
  const { P, C } = bufory();
  const d = okret({ z: 60 + T.zapas + 10 });
  kreskaOkretu(P, C, 0, 16, d, O, 0);
  const w = progKreski(d.z, d.wys);
  assert.ok(w > 0 && w < 1);
  assert.ok(Math.abs(C[0] - T.barwy.wrog[0] * T.pion * w) < 1e-6);
  kreskaOkretu(P, C, 0, 16, okret({ z: 4000 }), O, 0, 0.5);
  assert.ok(Math.abs(C[0] - T.barwy.wrog[0] * T.pion * 0.5) < 1e-6);
});

test('skok i hipercruise gracza gaszą kreski; wygaszanie wykładnicze', () => {
  assert.equal(napedBlokujeKreski(null), false);
  assert.equal(napedBlokujeKreski({ warp: { state: 'idle' }, hiper: { state: 'idle' } }), false);
  assert.equal(napedBlokujeKreski({ warp: { state: 'charging' }, hiper: { state: 'idle' } }), true);
  assert.equal(napedBlokujeKreski({ warp: { state: 'active' } }), true);
  assert.equal(napedBlokujeKreski({ warp: { state: 'idle', exitRamp: { t: 0 } } }), true);
  assert.equal(napedBlokujeKreski({ warp: { state: 'idle' }, hiper: { state: 'active' } }), true);
  let m = 1;
  for (let i = 0; i < 6; i++) m = krokMnoznika(m, 0, 1 / 60);
  assert.ok(m > 0.3 && m < 1);
  for (let i = 0; i < 200; i++) m = krokMnoznika(m, 0, 1 / 60);
  assert.equal(m, 0);
  assert.equal(krokMnoznika(0.5, 1, 0), 0.5);
});
