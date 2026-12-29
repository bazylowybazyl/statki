// Zestrzelony okręt spada na planetę i rozpada się po drodze (`src/okrety-szkielet/spadanie.js`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { grzaniePowietrza } from '../src/okrety-szkielet/aerodynamika.js';
import { CZESC_SPADKU, SPADANIE } from '../src/okrety-szkielet/spadanie.js';
import { zastosujKrok, zbierzKrok } from '../src/okrety-szkielet/migawka.js';
import { TYP_WN, ZD_WN } from '../src/okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { powietrzeCiala } from '../src/game/planeta21/powietrzeCial.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { stanPodejscia } from '../src/gra/planeta21/wskazniki.js';
import { odczyty } from '../src/gra/planeta21/przyrzady.js';

const BEZ = { skip: saDaneOkretow ? false : 'brak danych okrętów' }, DT = 1/60;
const k = { x: 3000, y: -2000, R: 6371000, id: 'earth' }, szer = 32, wys = 16;
const pole = przygotujPole({ width: szer, height: wys, data: new Uint8Array(szer*wys*4), heightM: new Int16Array(szer*wys).fill(210),
  temp: new Uint8Array(szer*wys), moist: new Uint8Array(szer*wys) }, k.R, 21);
const d = saDaneOkretow ? { atlas: await daneModelu('atlas'), bellator: await daneModelu('bellator') } : null;

/** Gracz 1000 km nad planetą, Bellator `h` metrów nad nią z prędkością (w dół, w bok). */
function scena(h, dol = 0, bok = 0, tryb = 'rozpad', lustro = false) {
  const sc = new ScenaSzkieletu(d, { gracz: 'atlas', kukly: ['bellator'], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', lustro });
  sc.wnetrznosci.ustaw(true); sc.ustawZderzenia('kruche'); sc.ustawGrunt('ustepuje'); sc.ustawSpadanie(tryb);
  const p = sc.planeta21 = strefaPlanety(k, pole), ok = sc.kukly[0], X = k.x + k.R;
  sc.gracz.ustawPoze(X + 1e6, k.y, 0, 0);
  ok.ustawPoze(X + h, k.y, 0, 0, -dol, bok, 0, orientacjaStartu(p, X + h, k.y, 0, 0));
  const lec = s => { for (let i = 0; i < Math.round(s*60); i++) sc.krok(); };
  const spadek = () => zbierzKrok(sc, DT, false).spadki?.[0] ?? null;
  return { sc, ok, p, lec, spadek, b: ok.model.bodies[0] };
}

test('spada tylko okręt, który nie działa, nad planetą i przy włączonym wariancie', BEZ, () => {
  const zywy = scena(90000);
  zywy.lec(1);
  assert.equal(zywy.spadek(), null, 'sprawny okręt trzyma wysokość');
  assert.ok(Math.abs(zywy.b.vel.x) < 1);

  const daleko = scena(400000);
  daleko.sc.wnetrznosci.smierc(daleko.ok, 'test'); daleko.lec(1);
  assert.equal(daleko.spadek(), null, 'przy ringu wrak dryfuje');
  assert.ok(Math.abs(daleko.b.vel.x) < 1);

  const dawny = scena(90000, 0, 0, 'dawne');
  dawny.sc.wnetrznosci.smierc(dawny.ok, 'test'); dawny.lec(1);
  assert.equal(dawny.spadek(), null);
  assert.ok(Math.abs(dawny.b.vel.x) < 1);

  const wrak = scena(90000);
  wrak.sc.wnetrznosci.smierc(wrak.ok, 'test'); wrak.lec(2);
  assert.ok(wrak.b.vel.x < -60, 'wrak spada ' + wrak.b.vel.x);
  assert.equal(wrak.spadek().id, wrak.ok.id);
  assert.equal(wrak.sc.gracz.zniszczony, false);
});

test('okręt bez żadnego silnika też spada', BEZ, () => {
  const { sc, ok, lec, spadek, b } = scena(60000);
  lec(0.1);
  sc.wnetrznosci.stan(ok).silZywe = 0;
  sc.wnetrznosci.stan(ok).silZyje.fill(0);
  lec(1.5);
  assert.ok(!ok.dzialajacy && /silnik/.test(ok.wrakPowod) && b.vel.x < -20);
  assert.ok(spadek());
});

test('powietrze zrywa poszycie, łamie kadłub i rozsuwa części; pęknięcia dają zdarzenia dla obrazu', BEZ, () => {
  const { sc, ok, lec, spadek } = scena(34000, 2500, 400);
  sc.krok(); sc.wnetrznosci.smierc(ok, 'test');
  let zd = 0, zar = 0;
  for (let i = 0; i < 11*60; i++) {
    sc.krok();
    for (let q = 0; q < sc.wnetrznosci.nZd; q++) if (sc.wnetrznosci.zd[q*ZD_WN] === TYP_WN.PEKNIECIE) zd++;
    zar = Math.max(zar, spadek()?.zar ?? 0);
  }
  const s = spadek(), n = s.c.length/CZESC_SPADKU;
  assert.ok(s.pekniec >= 2 && s.pekniec <= SPADANIE.pekniec && n >= 3, `pęknięć ${s.pekniec}, części ${n}`);
  assert.ok(ok.stan.licz.oderwane > 0.15*ok.stan.n && ok.stan.licz.oderwane < 0.85*ok.stan.n, 'do ziemi nie leci goły szkielet: oderwane płyty ' + ok.stan.licz.oderwane);
  assert.ok(zd >= s.pekniec && zar > 0.3 && !s.lezy, `zdarzeń ${zd}, żar ${zar}`);
  const h = []; for (let q = 0; q < n; q++) h.push(Math.hypot(s.c[q*CZESC_SPADKU] - k.x, s.c[q*CZESC_SPADKU + 1] - k.y, s.c[q*CZESC_SPADKU + 2]) - k.R);
  assert.ok(Math.max(...h) - Math.min(...h) > 400, 'lżejsze części zostają wyżej');
  for (const b of ok.model.bodies) if (!b.dead) assert.ok(Number.isFinite(b.pos.x + b.pos.y + b.pos.z + b.vel.x + b.angVel.x));
});

test('upadek: płonące części wybuchają tam, gdzie spadły, a wrak gracza też', BEZ, () => {
  const { sc, p, lec } = scena(30000), g = sc.gracz, X = k.x + k.R;
  g.ustawPoze(X + 14000, k.y, 0, 0, -1500, 300, 0, orientacjaStartu(p, X + 14000, k.y, 0, 0));
  p.aktywna = true; lec(0.1);
  sc.wnetrznosci.smierc(g, 'test');
  const upadki = [];
  let wGorze = 0, sciana = 0;
  for (let i = 0; i < 60*60 && upadki.length < 3; i++) {
    sc.krok();
    for (let q = 0; q < sc.wnetrznosci.nZd; q++) {
      const o = q*ZD_WN, Z = sc.wnetrznosci.zd;
      if (Z[o] !== TYP_WN.PEKNIECIE || Z[o + 1] !== g.id) continue;
      const h = Math.hypot(Z[o + 2] - k.x, Z[o + 3] - k.y, Z[o + 4]) - k.R;
      const pion = Math.hypot(Z[o + 9], Z[o + 10], Z[o + 11]);
      if (pion > 0.5) { upadki.push(Z[o + 8]); assert.ok(h < 1200 && Math.abs(pion - 1) < 1e-4, 'upadek na wysokości ' + h); } else wGorze++;
    }
    const O = zbierzKrok(sc, DT).osrodek;
    if (O) for (let q = 0; q < O.nZd; q++) sciana = Math.max(sciana, O.zd[q*14 + 9]*(O.zd[q*14 + 10] > 200));
  }
  assert.equal(sc.spadanie.licz.uderzenia, 1, 'ciało główne uderza raz');
  assert.ok(wGorze > 0 && upadki.length >= 2 && upadki.length <= SPADANIE.upadkow + 1, `w górze ${wGorze}, przy ziemi ${upadki.length}`);
  assert.ok(upadki.every(r => r > 10 && r < 400), 'rozmiary ' + upadki);
  assert.ok(sciana > 300, 'wielki wyrzut ziemi z prędkością ' + sciana);
});

test('gaz wybuchu leci z wrakiem w próżni, a w gęstym powietrzu zostaje z tyłu', async () => {
  const { oporGazu } = await import('../src/gra/wnetrznosci/obraz.js');
  const s = { h: 68000, v: 2970, q: 412, lezy: false }, nizej = { ...s, h: 27000, v: 3180, q: 142000 };
  assert.ok(oporGazu(s) < 0.1 && oporGazu(nizej) > 3 && oporGazu(nizej) < 5);
  assert.equal(oporGazu({ ...s, h: 90, v: 0, q: 0, lezy: true }), 5);
  assert.equal(oporGazu({ ...s, h: 30000, v: 5, q: 1 }), 0, 'zestrzelony w zawisie');
});

test('rozpad jest powtarzalny', BEZ, () => {
  const bieg = () => { const q = scena(30000, 2400); q.sc.krok(); q.sc.wnetrznosci.smierc(q.ok, 'test'); q.lec(6); return [...q.spadek().c, q.ok.stan.licz.oderwane, q.ok.zerwLicz]; };
  assert.deepEqual(bieg(), bieg());
});

test('wrak pali się do ziemi i gaśnie, gdy stanie; migawka dochodzi do lustra', BEZ, () => {
  const { sc, ok, lec, spadek, b } = scena(1500, 260);
  sc.krok(); sc.wnetrznosci.smierc(ok, 'test'); lec(3);
  const w = spadek();
  assert.ok(!w.lezy && w.zar < 0.01, 'przy ziemi nic się nie żarzy');
  lec(22);
  const s = spadek();
  assert.ok(s.lezy && s.v < 40 && s.nad < 400 && s.c[8] < 0.25, JSON.stringify({ v: s.v, nad: s.nad, pozar: s.c[8] }));
  assert.equal(sc.spadanie.licz.uderzenia, 1);
  // Leżący wrak nie liczy się i nie drgnie, także po zabraniu mu wykopu.
  lec(14);
  const p0 = { ...b.pos };
  assert.ok(sc.spadanie.lista[0].spi && spadek().c[8] === 0, 'wrak śpi');
  sc.spadanie._oddajPole(sc.spadanie.lista[0]); lec(1);
  assert.ok(Math.hypot(b.pos.x - p0.x, b.pos.y - p0.y, b.pos.z - p0.z) < 0.01);
  const lustro = scena(1500, 0, 0, 'rozpad', true).sc;
  zastosujKrok(lustro, zbierzKrok(sc, DT));
  assert.deepEqual(lustro.spadki, zbierzKrok(sc, DT).spadki);
  sc.reset();
  assert.equal(zbierzKrok(sc, DT).spadki, null);
});

test('przyrządy wraku gracza: prześwit z tego kroku, a katastrofa dopiero po zetknięciu z ziemią', BEZ, () => {
  const { sc, p, lec } = scena(30000), g = sc.gracz, a = p.stan;
  g.ustawPoze(k.x + k.R + 9000, k.y, 0, 0, -300, 0, 0, orientacjaStartu(p, k.x + k.R + 9000, k.y, 0, 0));
  p.aktywna = true; lec(0.2);
  sc.wnetrznosci.smierc(g, 'test'); lec(2);
  assert.ok(a.rozbity && a.nad > 3000, 'jeszcze leci: ' + a.nad);
  assert.equal(stanPodejscia(a), 'Okręt spada');
  assert.ok(Math.abs(odczyty(a).przeswit - a.nad) < 1);
  for (let i = 0; i < 60 && !a.powod; i++) lec(1);
  assert.equal(stanPodejscia(a), 'Katastrofa');
  assert.ok(odczyty(a).przeswit < 600);
});

test('jeden wzór na żar: mniejszy odłam grzeje się mocniej, a przy ziemi i wolno nic', () => {
  const a = {}, zar = (h, v, r) => grzaniePowietrza(k, powietrzeCiala(k, h, a), v, r);
  assert.ok(zar(45000, 2600, 4) > zar(45000, 2600, 100) && zar(45000, 2600, 100) > 0);
  assert.equal(zar(500, 900, 4), 0);
  assert.equal(zar(60000, 300, 4), 0);
});
