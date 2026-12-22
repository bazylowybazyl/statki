// Zderzenia „kruche” (2026-12-21): duże okręty łamią się o siebie i o grunt planety (`ZDERZENIA_KRUCHE` w scena.js,
// `ROZBICIE_KRUCHE` w wrakPlanety.js, `uderzenieWGrunt` w wnetrznosci.js). Wariant dawny ('sztywne') jest domyślny
// w rdzeniu — jego zachowanie pilnują `statkiSzkielet`, `atlasLadowanie`, `wnetrznosciRdzen`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { ScenaSzkieletu, ZDERZENIA_KRUCHE } from '../src/okrety-szkielet/scena.js';
import { StykOkretow } from '../src/okrety-szkielet/fizyka/stykOkretow.js';
import { orientacjaStartu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { BEAM_PRESETS } from '../src/game/beamBody3D.js';

const pomin = saDaneOkretow ? false : 'brak danych okrętów (assets/statki-szkielet)';
const OPCJE = { stezenia: true, siatka: 'pelna', tryb: 'okret', trybKukiel: 'dzialajace', stabilizatory: 'mocne', zgniot: 'wgryzanie', masy: 'gra', szkielet: 'rzadki' };

async function scena(cel, zderzenia) {
  const modele = { atlas: await daneModelu('atlas'), [cel]: await daneModelu(cel) };
  const sc = new ScenaSzkieletu(modele, { ...OPCJE, gracz: 'atlas', kukly: [cel], ...(zderzenia ? { zderzenia } : {}) });
  sc.zderzeniaOdlamkow = true; sc.ustawSprezystosc(true); sc.wnetrznosci.ustaw(true);
  return sc;
}

/** Granice zerwania belek ciała głównego względem tabeli silnika: największy iloraz (mnożnik twardości belek). */
function mnoznikBelek(ok) {
  const e = ok.model.bodies[0].beamStore;
  let m = 0;
  for (let q = 0; q < e.count; q++) m = Math.max(m, e.brk[q] / BEAM_PRESETS[e.type[q]].break);
  return m;
}

test('rdzeń bez opcji liczy zderzenia po dawnemu; „kruche” przycina granice belek tylko twardym okrętom', { skip: pomin }, async () => {
  const dawne = await scena('bellator');
  assert.equal(dawne.zderzenia, 'sztywne');
  assert.equal(dawne.sufitBelek(), 0);
  assert.ok(Math.abs(mnoznikBelek(dawne.gracz) - 4) < 1e-9, 'Atlas: belki × twardość 4');
  assert.ok(Math.abs(mnoznikBelek(dawne.kukly[0]) - 0.6) < 1e-9);

  const sc = await scena('bellator', 'kruche');
  assert.equal(sc.zderzenia, 'kruche');
  assert.ok(Math.abs(mnoznikBelek(sc.gracz) - ZDERZENIA_KRUCHE.sufitBelek) < 1e-9, 'Atlas: belki × sufit');
  assert.ok(Math.abs(mnoznikBelek(sc.kukly[0]) - 0.6) < 1e-9, 'Bellator słabszy niż sufit — bez zmian');
  // granica zerwania ściskanej belki musi być osiągalna (odkształcenie ściskania < 100%)
  const e = sc.gracz.model.bodies[0].beamStore, breakMul = sc.cfg.globalBreakMul;
  for (let q = 0; q < e.count; q++) assert.ok(e.brk[q] * breakMul < 1, 'belka pęka przed zgnieceniem do zera');

  // przełącznik w biegu: żywe okręty i okręt dodany po zmianie; reset zachowuje wariant
  assert.equal(sc.ustawZderzenia('sztywne'), 'sztywne');
  assert.ok(Math.abs(mnoznikBelek(sc.gracz) - 4) < 1e-9);
  sc.ustawZderzenia('kruche');
  assert.ok(Math.abs(mnoznikBelek(sc.gracz) - ZDERZENIA_KRUCHE.sufitBelek) < 1e-9);
  sc.reset();
  assert.equal(sc.zderzenia, 'kruche');
  assert.ok(Math.abs(mnoznikBelek(sc.gracz) - ZDERZENIA_KRUCHE.sufitBelek) < 1e-9);
  const id = sc.dodajOkret('atlas', { x: 9000, y: 0, z: 0, kurs: 0 });
  assert.ok(Math.abs(mnoznikBelek(sc.okrety.find((o) => o.id === id)) - ZDERZENIA_KRUCHE.sufitBelek) < 1e-9);
});

test('para styku dostaje twardość względną tylko w „kruchych”', { skip: pomin }, async () => {
  const sc = await scena('bellator', 'kruche');
  const p = { styk: { wgryzanie: null, twardoscPary: -1, ujscie: null, restytucja: null }, A: sc.gracz, B: sc.kukly[0] };
  sc._ustawPare(p);
  assert.equal(p.styk.twardoscPary, ZDERZENIA_KRUCHE.twardoscPary);
  sc.ustawZderzenia('sztywne');
  sc._ustawPare(p);
  assert.equal(p.styk.twardoscPary, 0);
  assert.equal(typeof StykOkretow.prototype._rozwiaz, 'function');
});

/** Taran gracza w burtę kukły z trzymanym ciągiem; zwraca liczniki i największe zadarcie dziobu gracza [°]. */
function taran(sc, v, sekundy) {
  const g = sc.gracz, c = sc.kukly[0];
  sc.krok();
  sc.taranuj(v, 'prawa');
  let zadarcie = 0;
  for (let i = 0; i < Math.round(sekundy * 60); i++) {
    sc.wejscie.naprzod = true; sc.wejscie.dopalacz = true;
    sc.krok();
    const R = g.model.ramaM.R;
    zadarcie = Math.max(zadarcie, Math.abs(Math.asin(Math.max(-1, Math.min(1, R[6])))) * 180 / Math.PI);
  }
  const czesci = (ok) => ok.model.czesci().length;
  return { belkiA: g.zerwLicz / g.sz.a.length, belkiC: c.zerwLicz / c.sz.a.length, czesciA: czesci(g), czesciC: czesci(c), zadarcie, gZniszczony: g.zniszczony, cDziala: c.dzialajacy };
}

test('Atlas w supercapital Marsa: sztywne — okręty wjeżdżają na siebie prawie całe, kruche — dziób się kruszy i wchodzi w burtę', { ...DLUGI, skip: pomin || DLUGI.skip }, async (t) => {
  const s = taran(await scena('supercapital-mars'), 400, 6);
  const k = taran(await scena('supercapital-mars', 'kruche'), 400, 6);
  t.diagnostic(`sztywne: belki ${(s.belkiA * 100).toFixed(1)}% / ${(s.belkiC * 100).toFixed(1)}%, części ${s.czesciA} / ${s.czesciC}, zadarcie ${s.zadarcie.toFixed(0)}°`);
  t.diagnostic(`kruche:  belki ${(k.belkiA * 100).toFixed(1)}% / ${(k.belkiC * 100).toFixed(1)}%, części ${k.czesciA} / ${k.czesciC}, zadarcie ${k.zadarcie.toFixed(0)}°`);
  assert.ok(s.belkiA < 0.06 && s.belkiC < 0.06, 'dawne prawo: belki prawie nie pękają');
  assert.ok(k.belkiA > 0.08 && k.belkiC > 0.05, 'kruche: oba kadłuby tracą belki');
  assert.ok(k.belkiA > 2.5 * s.belkiA && k.belkiC > 2.5 * s.belkiC);
  assert.ok(k.czesciA >= 2, 'dziób taranującego odpada w częściach');
  assert.ok(k.zadarcie < 15, 'kruche: taranujący nie wjeżdża na cel');
});

test('kruche nie zmieniają tarana w mały okręt: Atlas ledwo to czuje, Bellator ginie', { ...DLUGI, skip: pomin || DLUGI.skip }, async (t) => {
  const k = taran(await scena('bellator', 'kruche'), 300, 4);
  t.diagnostic(`Atlas belki ${(k.belkiA * 100).toFixed(2)}%, Bellator ${(k.belkiC * 100).toFixed(1)}%, części ${k.czesciC}`);
  assert.ok(k.belkiA < 0.005 && !k.gZniszczony);
  assert.ok(k.belkiC > 0.2 && !k.cDziala && k.czesciC >= 2);
});

// --- rozbicie o planetę --------------------------------------------------------------------------------------------
const R = 5675000, szer = 32, wys = 16;
function teren(h) {
  return przygotujPole({ width: szer, height: wys, data: new Uint8Array(szer * wys * 4), heightM: new Int16Array(szer * wys).fill(h),
    temp: new Uint8Array(szer * wys), moist: new Uint8Array(szer * wys) }, R, 21);
}
async function nadPlaneta(h, zderzenia) {
  const sc = new ScenaSzkieletu({ atlas: await daneModelu('atlas') }, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia });
  sc.wnetrznosci.ustaw(true);
  const g = sc.gracz, b = g.model.bodies[0];
  const p = sc.planeta21 = strefaPlanety({ x: 0, y: 0, R }, teren(210));
  g.ustawPoze(R + h, 0, 0, Math.PI / 2, 0, 0, 0, orientacjaStartu(p, R + h, 0, 0, Math.PI / 2));
  sc.krok();
  return { sc, g, b, p, a: p.stan };
}
const v3 = (b) => Math.sqrt(b.vel.x ** 2 + b.vel.y ** 2 + b.vel.z ** 2);

test('rozbicie „kruche”: wrak wchodzi w grunt z prędkością lotu, reaktor wybucha dopiero po chwili, raz', { ...DLUGI, skip: pomin || DLUGI.skip }, async (t) => {
  const { sc, g, b, a } = await nadPlaneta(900, 'kruche');
  b.vel.x = -300; a.reczny = true;          // spadek płasko 300 m/s
  let vPrzed = 0, kroki = 0;
  while (!a.rozbity && kroki++ < 600) { vPrzed = v3(b); sc.krok(); }
  assert.ok(a.rozbity && g.zniszczony, 'okręt rozbity i bez sterowania');
  assert.ok(v3(b) > 0.9 * vPrzed, `pęd zostaje (${vPrzed.toFixed(0)} → ${v3(b).toFixed(0)} m/s)`);
  assert.equal(sc.wnetrznosci.licz.rdzenZniszczone, 0, 'reaktor nie wybucha w chwili dotknięcia gruntu');
  const belkiStyk = g.zerwLicz;
  assert.ok(belkiStyk < 0.15 * g.sz.a.length, 'udar pierwszego styku jest miejscowy');
  let doWybuchu = 0;
  while (sc.wnetrznosci.licz.rdzenZniszczone === 0 && doWybuchu < 240) { sc.krok(); doWybuchu++; }
  t.diagnostic(`wybuch reaktora ${(doWybuchu / 60).toFixed(2)} s po uderzeniu, belki przy styku ${belkiStyk}, po wybuchu ${g.zerwLicz}`);
  assert.equal(sc.wnetrznosci.licz.rdzenZniszczone, 1);
  assert.ok(doWybuchu >= 6 && doWybuchu <= 160, 'wybuch po dolocie komory do gruntu, najpóźniej po 2,5 s');
  for (let i = 0; i < 360; i++) sc.krok();
  assert.equal(sc.wnetrznosci.licz.rdzenZniszczone, 1, 'jeden wybuch');
  assert.equal(sc.wnetrznosci.licz.smierci, 0, 'bez drugiego zdarzenia śmierci');
  assert.ok(g.zerwLicz > 0.2 * g.sz.a.length, 'kadłub rozbity');
  for (const c of g.model.bodies) if (!c.dead) assert.ok(Number.isFinite(c.pos.x + c.pos.y + c.pos.z + c.vel.x + c.angVel.x));
  assert.ok(v3(b) < 40, 'wrak osiada');
  // reset: okręt od nowa, bez czekającego wybuchu (bez kroków — układ startowy sceny leży w środku planety testu)
  sc.reset();
  assert.ok(!sc.gracz.zniszczony && sc.zderzenia === 'kruche');
  assert.ok(!sc.gracz.wn || sc.gracz.wn.gruntDo < 0, 'nowy okręt nie czeka na wybuch');
  assert.ok(!sc.planeta21.stan.rozbity);
});

test('rozbicie „sztywne” (domyślne w rdzeniu): prędkość ścięta w kroku uderzenia, wybuch od razu', { ...DLUGI, skip: pomin || DLUGI.skip }, async () => {
  const { sc, g, b, a } = await nadPlaneta(900);
  b.vel.x = -300; a.reczny = true;
  let vPrzed = 0, kroki = 0;
  while (!a.rozbity && kroki++ < 600) { vPrzed = v3(b); sc.krok(); }
  assert.ok(a.rozbity && g.zniszczony);
  assert.ok(v3(b) < 0.6 * vPrzed);
  assert.equal(sc.wnetrznosci.licz.rdzenZniszczone, 1);
});
