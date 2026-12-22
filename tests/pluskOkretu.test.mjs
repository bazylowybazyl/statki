// Okręt wpada do wody: prawdziwy lot i kadłub z rdzenia → miejsca wzbitej wody z kleju strony (`src/gra/planeta21/pluski.js`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three/webgpu';
import { daneModelu } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { pluski } from '../src/gra/planeta21/pluski.js';

const R = 5675000, szer = 32, wys = 16, d = await daneModelu('atlas');
const pole = h => przygotujPole({ width: szer, height: wys, data: new Uint8Array(szer * wys * 4), heightM: new Int16Array(szer * wys).fill(h),
  temp: new Uint8Array(szer * wys).fill(150), moist: new Uint8Array(szer * wys) }, R, 21);
const ocean = pole(-1400), lad = pole(210);

/** Lot od wysokości h; `ster(wejscie, stan)` co krok; `s` sekund po pierwszym styku. → miejsca wody */
function lec(p, h, ster, s, wariant = 'nowy') {
  const sc = new ScenaSzkieletu({ atlas: d }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.wnetrznosci.ustaw(true);
  sc.planeta21 = strefaPlanety({ x: 0, y: 0, R }, p);
  sc.gracz.ustawPoze(R + h, 0, 0, Math.PI / 2, 0, 0, 0, orientacjaStartu(sc.planeta21, R + h, 0, 0, Math.PI / 2));
  const wynik = [], M = new Matrix4(), W = pluski({ dodaj: (o, t) => wynik.push({ ...o, t }), czysc() {} }, { x: 0, y: 0, R }, p);
  W.ustawWariant(wariant);
  let styk = null;
  for (let i = 0, t = 0; i < 1500; i++, t += 1 / 60) {
    const a = sc.planeta21.stan;
    ster(sc.wejscie, a);
    sc.krok();
    const { R: q, o } = sc.gracz.model.ramaM;
    M.set(q[0], q[1], q[2], o[0], q[3], q[4], q[5], o[1], q[6], q[7], q[8], o[2], 0, 0, 0, 1);
    W.okret(a, M, t);
    if (styk === null && (a.naGruncie || a.rozbity)) styk = t;
    if (styk !== null && t > styk + s) break;
  }
  return { wynik, stan: sc.planeta21.stan };
}
const naDol = w => { w.dol = true; };
const nurkuj = (w, a) => { w.naprzod = w.dziobDol = w.dopalacz = !a.rozbity; };
const lustro = m => Math.sqrt(m.x * m.x + m.y * m.y + m.z * m.z) - R;

test('spokojne wodowanie: niskie ściany wody po obu burtach, bez słupa', () => {
  const { wynik, stan } = lec(ocean, 330, naDol, 5);
  assert.ok(stan.naGruncie && !stan.rozbity);
  assert.ok(wynik.length >= 14 && wynik.length < 160, 'miejsc ' + wynik.length);
  assert.ok(wynik.every(m => Math.abs(lustro(m)) < 0.5 && m.Hs === 0 && m.Hk < 40));
  // burty odrzucają wodę od siebie: połowa w jedną, połowa w drugą stronę
  const [a] = wynik, strony = wynik.map(m => Math.sign(m.kx * a.kx + m.ky * a.ky + m.kz * a.kz));
  assert.ok(Math.abs(strony.filter(s => s > 0).length - wynik.length / 2) <= wynik.length * 0.1);
});

test('katastrofa: wielki plusk w punkcie styku i ściany wody w skali okrętu', () => {
  const { wynik, stan } = lec(ocean, 1850, nurkuj, 2);
  assert.ok(stan.rozbity && stan.kontaktWoda);
  const g = wynik.reduce((a, b) => b.Hs > a.Hs ? b : a);
  assert.ok(g.Hs > 300 && g.r > 100, JSON.stringify({ r: g.r, Hs: g.Hs }));
  const u = Math.hypot(g.x - stan.kontaktX, g.y - stan.kontaktY, g.z - stan.kontaktZ);
  assert.ok(u < 60, 'odległość od styku ' + u);
  assert.ok(wynik.every(m => Math.abs(lustro(m)) < 0.5));
});

test('na lądzie i w wariancie dawnym okręt nie wzbija wody', () => {
  assert.equal(lec(lad, 700, naDol, 1).wynik.length, 0);
  assert.equal(lec(ocean, 330, naDol, 2, 'dawny').wynik.length, 0);
});
