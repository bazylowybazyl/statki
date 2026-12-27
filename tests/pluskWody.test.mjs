// Pociski, rakiety i wiązki w wodzie planety (`src/okrety-szkielet/walka/wodaPlanety.js`) — rdzeń i migawka.
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { buforyWalki, zbierzWalke, zastosujWalke } from '../src/okrety-szkielet/walka/migawkaWalki.js';
import { ZD_STRZAL } from '../src/okrety-szkielet/walka/walka.js';
import { ZD_WODA } from '../src/okrety-szkielet/walka/wodaPlanety.js';
import { RODZAJ } from '../src/okrety-szkielet/walka/bronie.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { osieGlobu } from '../src/game/planeta21/uklad.js';
import { teren } from '../src/game/planeta21/teren.js';

const R = 5675000, szer = 32, wys = 16, TAU = 2 * Math.PI;
const d = await daneModelu('atlas');
function pole(h) {
  const heightM = new Int16Array(szer * wys);
  for (let y = 0; y < wys; y++) for (let x = 0; x < szer; x++) heightM[y * szer + x] = h(x, y);
  return przygotujPole({ width: szer, height: wys, data: new Uint8Array(szer * wys * 4), heightM,
    temp: new Uint8Array(szer * wys).fill(150), moist: new Uint8Array(szer * wys) }, R, 21);
}
const ocean = pole(() => -1400), lad = pole(() => 210), brzeg = pole(x => x < 16 ? 210 : -1400);

function scena(p) {
  const sc = new ScenaSzkieletu({ atlas: d }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.planeta21 = p && strefaPlanety({ x: 0, y: 0, R }, p);
  const h = 30000, m = p && orientacjaStartu(sc.planeta21, R + h, 0, 0, 0);
  sc.gracz.ustawPoze(p ? R + h : 0, 0, 0, 0, 0, 0, 0, m);
  sc.krok();
  return sc;
}
/** Punkt h metrów nad poziomem morza i osie miejsca (wschód, północ, pion). */
function miejsce(lon, lat, h) {
  const m = osieGlobu(lon, lat, new Float64Array(9)) ?? new Float64Array(9);
  osieGlobu(lon, lat, m);
  return { m, p: [m[6] * (R + h), m[7] * (R + h), m[8] * (R + h)] };
}
const wzdluz = (m, e, n, u) => [0, 1, 2].map(q => m[q] * e + m[3 + q] * n + m[6 + q] * u);
function strzel(sc, id, q, v, zycie = 20) {
  return sc.walka.pociskZewnetrzny(id, ...q.p, ...wzdluz(q.m, ...v), 0, 0, 0, zycie, 0);
}
/** Kroki do pierwszego zdarzenia wody → rekord (kopia) albo null. */
function doWody(sc, s = 8) {
  for (let i = 0; i < s * 60; i++) { sc.krok(); if (sc.walka.nWody) return Array.from(sc.walka.wodaZd.subarray(0, ZD_WODA)); }
  return null;
}
const promien = z => Math.sqrt(z[0] ** 2 + z[1] ** 2 + z[2] ** 2);

test('pocisk ginie na lustrze morza, zdarzenie ma punkt na wodzie, kierunek i broń', () => {
  const sc = scena(ocean), W = sc.walka, q = miejsce(1, 0.4, 2400);
  strzel(sc, 'railgun_mk2', q, [1400, 300, -900]);
  const przed = W.woda.pytania, z = doWody(sc);
  assert.ok(z, 'brak zdarzenia');
  assert.equal(W.n, 0);
  assert.ok(Math.abs(promien(z) - R) < 0.2, 'punkt ' + (promien(z) - R));
  const v = wzdluz(q.m, 1400, 300, -900), dl = Math.hypot(...v);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(z[3 + k] - v[k] / dl) < 1e-6);
  assert.ok(Math.abs(z[6] - dl) < 1e-3 && z[8] === RODZAJ.POCISK && z[10] === 1 && Math.abs(z[11]) < 0.01);
  // droga trwa ponad 150 kroków, a pytań o teren jest kilkanaście
  assert.ok(W.woda.pytania - przed < 40, 'pytania ' + (W.woda.pytania - przed));
  sc.krok();
  assert.equal(W.nWody, 0, 'zdarzenie tylko w jednym kroku');
});

test('nad lądem pocisk leci jak dotąd i spod ziemi nie wzbija wody', () => {
  const sc = scena(lad);
  strzel(sc, 'railgun_mk2', miejsce(1, 0.4, 2400), [900, 0, -900]);
  assert.equal(doWody(sc, 5), null);
  assert.equal(sc.walka.n, 1);
  // przy brzegu: przez skarpę pod dno morza — wejście jest w lądzie, więc bez rozbryzgu
  const s2 = scena(brzeg), g = {};
  let lon = 0;
  for (let i = 0; i < 4000 && !lon; i++) { const a = Math.PI * (0.94 + 0.12 * i / 4000); teren(brzeg, a, 0.1, g); if (g.h <= 0) lon = a; }
  assert.ok(lon, 'brak brzegu');
  const l = lon - 1500 / (R * Math.cos(0.1)), h = teren(brzeg, l, 0.1, g).h;
  assert.ok(h > 0);
  strzel(s2, 'railgun_mk2', miejsce(l, 0.1, h + 150), [1500, 0, -1500]);
  assert.equal(doWody(s2, 4), null);
  // ten sam brzeg, tor ponad skarpą — trafia w wodę
  strzel(s2, 'railgun_mk2', miejsce(lon + 3000 / R, 0.1, 900), [1500, 0, -900]);
  assert.ok(doWody(s2, 4));
});

test('okręt nad wodą zatrzymuje pocisk przed lustrem', () => {
  const sc = scena(ocean), b = sc.gracz.model.bodies[0].pos, n = Math.hypot(b.x, b.y, b.z);
  const q = [b.x, b.y, b.z].map(v => v * (1 + 1500 / n)), v = [b.x, b.y, b.z].map(x => -x / n * 2400);
  sc.walka.pociskZewnetrzny('railgun_mk2', ...q, ...v, 0, 0, 0, 60, 0);
  let trafienia = 0, woda = 0;
  for (let i = 0; i < 16 * 60; i++) { sc.krok(); trafienia += sc.walka.nTrafien; woda += sc.walka.nWody; }
  assert.ok(trafienia >= 1 && woda === 0, trafienia + ' / ' + woda);
});

test('rakieta wpada do wody, a jej wybuch tuż nad lustrem też ją wzbija', () => {
  const sc = scena(ocean), W = sc.walka, q = miejsce(1, 0.4, 900), cel = miejsce(1.0002, 0.4, -300).p, dol = wzdluz(q.m, 0.6, 0, -0.8);
  W.rakietaZewnetrzna('missile_rack', ...q.p, ...dol, [0, 0, 0], 0, -1, null, -1, ...cel);
  const z = doWody(sc, 10);
  assert.ok(z && z[8] === RODZAJ.RAKIETA && z[10] === 1, JSON.stringify(z));
  assert.ok(Math.abs(promien(z) - R) < 0.2);
  const blisko = miejsce(1.0002, 0.4, 14).p;
  W.rakietaZewnetrzna('missile_rack', ...q.p, ...dol, [0, 0, 0], 0, -1, null, -1, ...blisko);
  const w = doWody(sc, 10);
  assert.ok(w && w[10] > 0.2 && w[10] <= 1, JSON.stringify(w));
  assert.ok(Math.abs(promien(w) - R) < 0.2);
});

test('wiązka kończy się na wodzie, a wycelowana w niebo jej nie szuka', () => {
  const sc = scena(ocean), W = sc.walka, q = miejsce(1, 0.4, 1200);
  W.zerujZdarzenia();
  W.wiazkaZewnetrzna('mars_pd', ...q.p, ...wzdluz(q.m, 0.6, 0, -0.8), 4000, 0, 0, 0, 0);
  assert.equal(W.nWody, 1);
  const s = W.strzaly.subarray(0, ZD_STRZAL);
  assert.ok(Math.abs(Math.hypot(s[12], s[13], s[14]) - R) < 0.3);
  const przed = W.woda.pytania;
  W.wiazkaZewnetrzna('mars_pd', ...miejsce(1, 0.4, 40000).p, ...wzdluz(q.m, 0.6, 0, 0.8), 4000, 0, 0, 0, 0);
  assert.equal(W.woda.pytania, przed);
  assert.equal(W.nWody, 1);
});

test('bez planety i daleko od niej teren nie jest pytany', () => {
  const sc = scena(null);
  sc.walka.pociskZewnetrzny('railgun_mk2', 5000, 0, 0, 2000, 0, 0, 0, 0, 0, 5, 0);
  for (let i = 0; i < 60; i++) sc.krok();
  assert.equal(sc.walka.woda.pytania, 0);
  const s2 = scena(ocean), n0 = s2.walka.woda.pytania;
  s2.walka.pociskZewnetrzny('railgun_mk2', R + 400000, 0, 0, 0, 2000, 0, 0, 0, 0, 5, 0);
  for (let i = 0; i < 60; i++) s2.krok();
  assert.equal(s2.walka.woda.pytania, n0);
});

test('migawka niesie zdarzenia wody tylko, gdy są', () => {
  const sc = scena(ocean), lustro = scena(ocean);
  sc.krok();
  let k = zbierzWalke(sc);
  assert.equal(k.woda, null);
  zastosujWalke(lustro, k);
  assert.equal(lustro.walka.zd.nWody, 0);
  strzel(sc, 'railgun_mk2', miejsce(1, 0.4, 300), [900, 0, -900]);
  assert.ok(doWody(sc));
  k = zbierzWalke(sc);
  zastosujWalke(lustro, k);
  assert.equal(lustro.walka.zd.nWody, 1);
  assert.deepEqual(Array.from(lustro.walka.zd.woda), Array.from(sc.walka.wodaZd.subarray(0, ZD_WODA)));
});

test('oderwana płyta: jedno wejście w morze, pakiet w lustrze, brak fal pod wodą, na lądzie i przy wynurzeniu', () => {
  const sc = scena(ocean), lustro = scena(ocean), s = sc.gracz.stan, W = sc.walka.odlamkiWody;
  s.wolne.push(0); s.stan[0] = 1;
  sc.stat.kroki = 0;
  sc.czas = 1;
  s.lotT0[0] = 0;
  s.lotP0.set([R + 97, 0, 0]); s.wv.set([-100, 0, 0]);
  W.krok(sc);
  assert.equal(W.n, 1);
  const k = zbierzWalke(sc);
  assert.ok(buforyWalki(k, []).includes(k.odlamkiWody.buffer));
  zastosujWalke(lustro, k);
  const z = lustro.walka.zd.odlamkiWody;
  assert.ok(Math.abs(z[0] - R) < 0.06);
  assert.deepEqual([...z.slice(1)], [0, 0, s.M.rozmiar[0], 100]);
  assert.equal(s.wv[0], -100);
  sc.czas += 1 / 15;
  W.krok(sc);
  assert.equal(zbierzWalke(sc).odlamkiWody, null);
  s.lotP0[0] = R - 104; s.wv[0] = 100;
  W.krok(sc);
  assert.equal(W.n, 0);
  sc.planeta21.pole = lad;
  s.lotP0[0] = R + 104; s.wv[0] = -100;
  W.krok(sc);
  assert.equal(W.n, 0);
});
