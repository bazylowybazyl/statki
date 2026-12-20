// Ogień marsjańskiego superokrętu przez właściwy rdzeń i geometrię gniazd.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { daneModelu } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { belkiStrzalu } from '../src/okrety-szkielet/plyty/bronBelki.js';
import { bronOkretu, NASTAWY_GRY } from '../src/okrety-szkielet/walka/bronie.js';
import { ZD_STRZAL, ZD_TRAF, ZD_TARCZA, ZD_ROZDZIAL, ID_BRONI, WALKA, ramaWiezy, wylotLufy } from '../src/okrety-szkielet/walka/walka.js';
import { zbierzWalke, zastosujWalke } from '../src/okrety-szkielet/walka/migawkaWalki.js';
import { RODZAJ_MALEGO } from '../src/okrety-szkielet/walka/maleCele.js';
import { DT } from '../src/okrety-szkielet/stale.js';

const mars = 'supercapital-mars';
const dane = { skip: !existsSync('assets/statki-szkielet/supercapital-mars/plyty.json') };
async function scena() {
  const modele = { [mars]: await daneModelu(mars), bellator: await daneModelu('bellator') };
  const sc = new ScenaSzkieletu(modele, { gracz: mars, kukly: ['bellator'], szkielet: 'rzadki', masy: 'gra', trybKukiel: 'dzialajace', zgniot: 'wgryzanie' });
  sc.gracz.ustawPoze(0, 0, 0, 0);
  sc.kukly[0].ustawPoze(3300, 0, 0, 0);
  sc.kukly[0].dzialajacy = false;
  sc.walka.ustawNastawy(NASTAWY_GRY);
  sc.krok();
  return sc;
}

test('Valkyrie i Deimos przebijają wąski pas szkieletu tylko do swojej głębokości, liczonej od trafienia', () => {
  const sz = { a: [0, 2, 4, 6], b: [1, 3, 5, 7], klasa: [1, 1, 1, 1], przekroj: [1, 1, 1, 1] };
  const X = [11,0,-3, 11,0,3, 100,6,-3, 100,6,3, 302,0,-3, 302,0,3, 710,0,-3, 710,0,3];
  const traf = b => belkiStrzalu(sz, X, [0, 0, 0, 0], 1, b, b.obrazenia, -500,0,0, 1,0,0, 0, 10,0,0, null, 950);
  const v = traf(bronOkretu('mars_valkyrie')), d = traf(bronOkretu('mars_deimos'));
  assert.deepEqual(v.belki, [0]);
  assert.equal(v.przyRdzeniu, 0);
  assert.deepEqual(d.belki, [0, 1, 2]);
  assert.ok(d.przyRdzeniu > 0 && d.przyRdzeniu < 1600);
});

test('Phobos zmienia emitery, Valkyrie ładuje się tylko przy wciśniętym spuście i wystrzeliwuje parę', dane, async () => {
  const sc = await scena(), g = sc.gracz, W = sc.walka, T = g.walka;
  const iV = T.def.findIndex(w => w.bron === 'mars_valkyrie');
  W.ogien(g.id, 2, true, { okret: sc.kukly[0].id, lokalny: [0, 0, 0] });
  for (let k = 0; k < 10; k++) sc.krok();
  assert.ok(T.ladowanie[iV] > 0 && T.ladowanie[iV] < 1);
  const pakiet = zbierzWalke(sc);
  T.ladowanie.fill(0);
  zastosujWalke(sc, pakiet);
  assert.ok(T.ladowanie[iV] > 0);
  W.ogien(g.id, 2, false);
  sc.krok();
  assert.equal(T.ladowanie[iV], 0);
  assert.equal(W.licz.strzaly, 0);
  W.ogien(g.id, 1, true);
  W.ogien(g.id, 2, true);
  const salwy = [], impulsy = new Map();
  for (let k = 1; k <= 28; k++) {
    sc.krok();
    const S = W.strzaly;
    for (let o = 0; o < W.nStrzalow * ZD_STRZAL; o += ZD_STRZAL) {
      const i = S[o + 11], id = ID_BRONI[S[o + 9]];
      if (id === 'mars_valkyrie') {
        assert.equal(k, Math.ceil(T.bron[i].ladowanie / DT));
        if (i === iV) salwy.push(S[o + 14]);
      } else {
        assert.equal(id, 'mars_phobos');
        const n = impulsy.get(i) || 0, P = [], M = [], L = [];
        ramaWiezy(g, T.def[i], P, M);
        wylotLufy(T.def[i], T.yaw[i], T.pitch[i], n % 2, P, M, L, []);
        for (let a = 0; a < 3; a++) assert.ok(Math.abs(S[o + a] - L[a]) < 0.01);
        assert.ok(S[o + 12] < 3800 && S[o + 12] > 2000, 'wiązka kończy się na Bellatorze');
        impulsy.set(i, n + 1);
      }
    }
  }
  assert.deepEqual(salwy, [0, 1]);
  assert.deepEqual([...impulsy.values()], [2, 2, 2, 2, 2]);
});

test('Phobos zatrzymuje się na tarczy i zadaje jej podwójne obrażenia', dane, async () => {
  const sc = await scena(), W = sc.walka, cel = sc.kukly[0];
  cel.dzialajacy = true;
  sc.ustawTarcze(true);
  for (let k = 0; k < 40; k++) sc.krok();
  W.ogien(sc.gracz.id, 1, true, { okret: cel.id, lokalny: [0, 0, 0] });
  for (let k = 0; k < 10 && !W.nTarcz; k++) sc.krok();
  assert.ok(W.nTarcz > 0);
  assert.equal(W.nTrafien, 0);
  for (let o = 0; o < W.nTarcz * ZD_TARCZA; o += ZD_TARCZA) {
    assert.equal(W.tarczeZd[o], cel.id);
    assert.equal(W.tarczeZd[o + 7], 2 * bronOkretu('mars_phobos').obrazenia);
    assert.equal(ID_BRONI[W.tarczeZd[o + 10]], 'mars_phobos');
  }
});

test('Hydra rozdziela tylko żywych nosicieli na sześć samodzielnych, zestrzeliwalnych mikrorakiet', dane, async () => {
  const sc = await scena(), g = sc.gracz, W = sc.walka, cel = sc.kukly[0];
  W.ustawObrone('wyl');
  W.ogien(g.id, 3, true, { okret: cel.id, lokalny: [0, 0, 0] });
  sc.krok();
  W.ogien(g.id, 3, false);
  assert.equal(W.n, 4);
  assert.equal(W.male.zadaj(W.rakSlot[W.rak[0]], 999, cel.id), true);
  let rozdzialy = 0, zbita = false;
  for (let k = 0; k < 450 && W.n; k++) {
    sc.krok();
    const S = W.trafienia;
    for (let o = 0; o < W.nTrafien * ZD_TRAF; o += ZD_TRAF) {
      if (S[o + 12] !== ZD_ROZDZIAL) continue;
      assert.equal(S[o + 13], g.id);
      assert.equal(ID_BRONI[S[o + 9]], 'mars_hydra');
      assert.ok(S[o] > 1300 && S[o] < 2400);
      rozdzialy++;
    }
    if (!zbita && rozdzialy) {
      const sub = [];
      for (let i = 0; i < W.n; i++) {
        if (ID_BRONI[W.bron[i]] !== 'mars_hydra_sub') continue;
        const r = W.rak[i];
        assert.equal(W.rakCel[r], cel.id);
        assert.equal(W.male.hp[W.rakSlot[r]], 20);
        assert.equal(W.strzelec[i], g.id);
        sub.push(i);
      }
      assert.equal(sub.length, rozdzialy * 6);
      assert.equal(new Set(sub.map(i => W.vz[i])).size, sub.length);
      zbita = W.male.zadaj(W.rakSlot[W.rak[sub[0]]], 25, cel.id);
    }
  }
  assert.ok(zbita);
  assert.equal(rozdzialy, 7);
  assert.equal(W.licz.rakRozdzielone, 7);
  assert.equal(W.licz.zestrzelone, 2);
  assert.equal(W.licz.rakWystrzelone, 8 + 7 * 6);
  assert.ok(W.licz.rakKadlub > 30);
  assert.equal(W.male.ile, 0);
  assert.equal(W.rakWolne.length, WALKA.maksRakiet);
});

test('PD Marsa strzela z obu luf flaku i laserów, odłamki trafiają grupę, oszczędzają swoich i neutralnych', dane, async () => {
  const sc = await scena(), W = sc.walka, M = W.male;
  const cele = ['piraci', 'piraci', 'tn', 'neutralny', 'gracz'].map((st, i) =>
    M.dodaj(RODZAJ_MALEGO.MYSLIWIEC, 99 + i, st, 12, 1000, 1200, 40 * i, 240, 0, 0, 0, -1, -1));
  const lufy = new Set();
  let laser = false;
  for (let k = 0; k < 95; k++) {
    sc.krok();
    const S = W.strzaly;
    for (let o = 0; o < W.nStrzalow * ZD_STRZAL; o += ZD_STRZAL) {
      if (ID_BRONI[S[o + 9]] === 'mars_pd') laser = true;
      if (ID_BRONI[S[o + 9]] === 'mars_flak') lufy.add(S[o + 14]);
    }
  }
  assert.ok(laser);
  assert.deepEqual([...lufy], [0, 1]);
  assert.ok(W.licz.pdTrafienia > W.licz.pdStrzaly);
  assert.ok(cele.slice(0, 2).every(s => M.hp[s] < 900));
  assert.ok(cele.slice(2).every(s => M.hp[s] === 1000));
});

test('AI okrętu Marsa korzysta z wszystkich trzech grup w zasięgu po nastawach gry', dane, async () => {
  const sc = await scena(), W = sc.walka;
  const id = sc.dodajOkret(mars, { x: -3000, y: 0, z: 100, kurs: 0, strona: 'piraci', ai: true });
  sc.ai.rozkaz('wlacz', id, true);
  W.ustawObrone('wyl');
  const strzaly = new Set();
  for (let k = 0; k < 190 && strzaly.size < 3; k++) {
    sc.krok();
    for (let o = 0; o < W.nStrzalow * ZD_STRZAL; o += ZD_STRZAL) {
      if (W.strzaly[o + 10] === id && W.strzaly[o + 11] >= 0) strzaly.add(ID_BRONI[W.strzaly[o + 9]]);
    }
  }
  assert.deepEqual([...strzaly].sort(), ['mars_hydra', 'mars_phobos', 'mars_valkyrie']);
});
