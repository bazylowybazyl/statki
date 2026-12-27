// Łamanie okrętów bronią (`src/okrety-szkielet/walka/lamanie.js`): krater na miarę rany, pękanie osłabionego przekroju, rozjazd części,
// śmierć, która łamie okręt i odpala przecięty reaktor. Wariant 'dawne' (domyślny w Node) zostawia stare prawo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';
import { DT } from '../src/okrety-szkielet/stale.js';
import { bronOkretu } from '../src/okrety-szkielet/walka/bronie.js';
import { WNETRZNOSCI } from '../src/okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { kraterBroni, ZD_DZIURY } from '../src/okrety-szkielet/walka/lamanie.js';
import { DZIUR_NA_PLYTE, DziuryPlyt, ukladDziur } from '../src/okrety-szkielet/plyty/dziury.js';

async function scena(lamanie) {
  const { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
  const sc = new ScenaSzkieletu({ bellator: await daneModelu('bellator', true) }, { gracz: null, kukly: ['bellator'], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.wnetrznosci.ustaw(true);
  if (lamanie) sc.ustawLamanie(lamanie);
  sc.krok();
  const ok = sc.kukly[0], kroki = (s) => { for (let i = Math.round(s / DT); i > 0; i--) sc.krok(); };
  /** Pocisk broni w lewą burtę na wysokości x (rama M). */
  const strzal = (id, x) => {
    const t = sc._promien(ok, x, 400, 0, 0, -1, 0);
    if (t) sc._trafienie(ok, t, bronOkretu(id), [0, -1, 0], 0, 0);
  };
  const czesci = () => ok.model.bodies.filter((b) => !b.dead && b.activeNodes >= 20).sort((a, b) => b.activeNodes - a.activeNodes);
  return { sc, ok, kroki, strzal, czesci };
}

test('krater mają ciężkie działa, nie lekka broń, obrona punktowa ani rakiety', () => {
  const r = (id) => kraterBroni(bronOkretu(id));
  assert.ok(r('special_yamato_cannon')[0] > r('mars_valkyrie')[0] && r('mars_valkyrie')[0] > 20);
  assert.equal(r('mars_valkyrie')[1], 260, 'głębokość z karty');
  assert.ok(r('tn_orbis')[0] > 10, 'ciągła wiązka też wypala dziurę');
  for (const id of ['railgun_mk2', 'ciws_mk1', 'missile_rack', 'mars_flak', 'mars_phobos']) assert.equal(r(id), null, id);
});

test('salwa Yamato łamie Bellatora, części rozjeżdżają się i obracają; dawne prawo zostawia jeden kawałek', { skip: !saDaneOkretow }, async () => {
  const wynik = {};
  for (const t of [undefined, 'jak2d']) {
    const { sc, ok, kroki, strzal, czesci } = await scena(t);
    assert.equal(sc.lamanie, t || 'dawne');
    for (const x of [-30, -10, 20, 45]) for (let i = 0; i < 4; i++) { strzal('special_yamato_cannon', x); kroki(0.05); }
    kroki(2.5);
    wynik[t || 'dawne'] = { ok, C: czesci(), p: ok.model.ped() };
  }
  assert.equal(wynik.dawne.C.length, 1);
  assert.equal(wynik.dawne.ok.przekroje, null, 'dawne prawo nie liczy przekrojów');
  const { ok, C } = wynik.jak2d;
  assert.ok(C.length >= 2 && ok.zniszczony, `części ${C.length}, ${ok.wrakPowod}`);
  const [a, b] = C, v = Math.hypot(a.vel.x - b.vel.x, a.vel.y - b.vel.y, a.vel.z - b.vel.z);
  assert.ok(v > 30, `rozjazd ${v.toFixed(1)} j./s`);
  assert.ok(Math.hypot(b.angVel.x, b.angVel.y, b.angVel.z) > 0.02, 'odłam się obraca');
});

test('śmierć łamie cały okręt, a przecięta komora wraku odpala reaktor raz', { skip: !saDaneOkretow }, async () => {
  const { sc, ok, kroki, czesci } = await scena('jak2d');
  sc.wnetrznosci.smierc(ok, 'utrata nośności kadłuba');
  assert.equal(czesci().length, 1);
  kroki(1);
  assert.ok(czesci().length >= 2, 'pękł w najsłabszym miejscu');
  assert.equal(sc.wnetrznosci.licz.rdzenZniszczone, 0, 'sama śmierć nie odpala reaktora');
  for (const e of ok.wn.W.komora) ok.maskaCiecia[e] = 1;
  sc.lam._zerwij(ok, 1); ok.ostatnieTrafienie = sc.czas;
  kroki(WNETRZNOSCI.rdzenZwloka + 0.2);
  assert.equal(sc.wnetrznosci.licz.rdzenZniszczone, 1);
});

test('dziury płyty: sześć na płytę, ta sama salwa się nie powiela, naprawa oddaje miejsce', () => {
  const D = new DziuryPlyt(400);
  assert.ok(D.maks > 20 && ukladDziur(8).ile >= 0);
  assert.equal(D.dodaj(5, 0, 0, 0, 20), 0);
  assert.equal(D.dodaj(5, 2, 0, 0, 20), -1, 'ta sama dziura');
  assert.equal(D.dodaj(5, 2, 0, 0, 30), 0, 'większa zastępuje');
  for (let k = 1; k < DZIUR_NA_PLYTE; k++) assert.equal(D.dodaj(5, 50 * k, 0, 0, 20), k);
  assert.equal(D.dodaj(5, 900, 0, 0, 20), -2, 'komplet');
  assert.ok(D.wewnatrz(5, 20, 0, 0) && !D.wewnatrz(5, 25, 40, 0));
  assert.equal(D.dodaj(6, 0, 0, 0, 9), DZIUR_NA_PLYTE, 'druga płyta ma własny blok');
  D.napraw(5); assert.equal(D.nr[5], 0); assert.equal(D.ile, 2);
  D.napraw(6); assert.equal(D.ile, 0);
});

test('krater zostawia nadgryzione płyty, pocisk przelatuje przez dziurę, a strona dostaje te same kule raz', { skip: !saDaneOkretow }, async () => {
  const { sc, ok, kroki, strzal } = await scena('jak2d'), st = ok.stan;
  strzal('special_yamato_cannon', 40);
  sc.lam.krok();
  assert.ok(sc.lam.licz.dziury > 5 && sc.lam.licz.plyty > 0, JSON.stringify(sc.lam.licz));
  const d = sc.lam.migawka();
  assert.equal(d.length, sc.lam.licz.dziury * ZD_DZIURY);
  assert.equal(sc.lam.migawka(), null);
  for (let j = 0; j < d.length; j += ZD_DZIURY) {
    const i = d[j + 2] * 4;
    assert.equal(d[j], ok.id);
    assert.ok(Math.abs(st.dziury.kule[i] - d[j + 3]) < 1e-3 && Math.abs(st.dziury.kule[i + 3] - d[j + 6]) < 1e-3);
    assert.ok(st.hp[d[j + 1]] <= 0.45 * st.hpMax[d[j + 1]] + 1e-6);
  }
  kroki(0.5);
  let nadgryzione = 0;
  for (let o = 0; o < st.n; o++) if (st.dziury.nr[o] && st.stan[o] === 0) nadgryzione++;
  assert.ok(nadgryzione > 5, `na kadłubie zostało ${nadgryzione}`);
  // promień w dziurę: żadna trafiona płyta nie ma punktu trafienia w swojej dziurze
  for (let x = -20; x <= 100; x += 6) for (const z of [-20, 0, 20]) {
    const t = sc._promien(ok, x, 400, z, 0, -1, 0);
    if (t && t.o >= 0 && st.dziury.nr[t.o]) assert.ok(!st.dziury.wewnatrz(t.o, t.x0, t.y0, t.z0));
  }
});

test('odłamana część zachowuje poszycie: płyta na pęknięciu idzie z większością swoich mocowań', { skip: !saDaneOkretow }, async () => {
  const zostalo = {};
  for (const czesciami of [false, true]) {
    const { sc, ok } = await scena('jak2d'), st = ok.stan, M = st.M, m = ok.model, P0 = m.P0, sz = ok.sz;
    // cięcie w poprzek kadłuba, bez trafienia; potem części się rozjeżdżają
    for (let e = 0; e < sz.a.length; e++) if ((P0[sz.a[e] * 3] - 90) * (P0[sz.b[e] * 3] - 90) <= 0) ok.maskaCiecia[e] = 1;
    sc.lam.oslabiony(ok); sc.lam._zerwij(ok, 1);
    for (let i = 0; i < 90; i++) { sc.lamanie = 'jak2d'; if (!czesciami) Object.defineProperty(st, 'czesciami', { get: () => false, set() {}, configurable: true }); sc.krok(); }
    assert.ok(m.bodies.length > 1);
    let n = 0, wsz = 0;
    for (let o = 0; o < st.n; o++) if (M.typ[o] === 0 && Math.abs(M.srodek[o * 3] - 90) < 90) { wsz++; if (st.stan[o] === 0) n++; }
    zostalo[czesciami] = n / wsz;
  }
  assert.ok(zostalo.true > zostalo.false + 0.1 && zostalo.true > 0.75, JSON.stringify(zostalo));
});

test('cięcie wzdłuż dzieli okręt na lewą i prawą połowę, reaktor wybucha dopiero, gdy się rozejdą', { skip: !saDaneOkretow }, async () => {
  const { sc, ok, kroki } = await scena('jak2d'), m = ok.model, W = sc.wnetrznosci, A = [420, 6, 0], B = [-320, 6, 0];
  const { tnijKadlub } = await import('../src/okrety-szkielet/walka/ciecie.js');
  tnijKadlub(ok, ...A, B, 45, sc.czas, new Float64Array(3), sc.lam);
  sc.lam.nacietyWiazka(ok, ...A, B);
  kroki(1);
  const polowki = () => m.bodies.map((b, i) => {
    let n = 0, y = 0, x0 = 1e9, x1 = -1e9;
    for (let k = 0; k < m.n; k++) if (m.indeksCiala(k) === i) { n++; y += m.P0[k * 3 + 1]; x0 = Math.min(x0, m.P0[k * 3]); x1 = Math.max(x1, m.P0[k * 3]); }
    return { n, y: y / n, dl: x1 - x0 };
  }).filter((c) => c.n >= 40).sort((a, b) => a.y - b.y);
  const C = polowki();
  assert.equal(C.length, 2, JSON.stringify(C));
  assert.ok(C[0].y < -50 && C[1].y > 50 && C[0].dl > 450 && C[1].dl > 450, `połowy przez całą długość: ${JSON.stringify(C)}`);
  assert.ok(ok.zniszczony && W.licz.rdzenZniszczone === 0 && ok.wn.rdzenPekl, 'rdzeń przebity, jeszcze nie wybuchł');
  kroki(WNETRZNOSCI.rdzenZwloka);
  assert.equal(W.licz.rdzenZniszczone, 1);
});

test('rdzeń przebity pociskiem iskrzy przed wybuchem, w dawnym prawie wybucha od razu', { skip: !saDaneOkretow }, async () => {
  for (const [t, od] of [['jak2d', 0], ['dawne', 1]]) {
    const { sc, ok, kroki } = await scena(t);
    sc.wnetrznosci.stan(ok).hp = 0; kroki(0.1);
    assert.ok(ok.zniszczony);
    assert.equal(sc.wnetrznosci.licz.rdzenZniszczone, od, t);
    let iskry = 0;
    for (let i = 0; i < 60; i++) { sc.krok(); iskry += ok.zerwane.length; }
    if (!od) assert.ok(iskry > 9 * 10, 'iskry z komory');
    kroki(1.5);
    assert.equal(sc.wnetrznosci.licz.rdzenZniszczone, 1, t);
  }
});
