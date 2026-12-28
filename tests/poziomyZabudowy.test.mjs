// Poziomy zabudowy (src/game/cityPlan/poziomyZabudowy.js): 1 niska, 2 średnia, 3 wysoka, 4 MEGA. Poziom miejsca maleje
// od środka miasta; kwartał z elementów pierzei (poziomy 1–2) leży w rzucie oczka, ma tylko klasy swojego poziomu i jest
// blokiem obwodowym (pokrycie ≥ 60% oczka — bez bram osiedla okrągłego); osiedle okrągłe poziomów 1–2 sięga środka;
// zabudowa łukami z parametrami poziomu nie bierze klas wyższych; w mieście (stolica planu) każda dzielnica ma tylko
// zabudowę swojego poziomu — budowle wielkie tylko na MEGA, kwartały wieżowe od wysokiej; plansza poziomów.
// Katalog elementów — wymiary planowanych modeli `lz-pz-…` (bez plików GLB).
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { POZIOMY_ZABUDOWY, poziomMiejsca, parametryPoziomu, szablonKwartalu } from '../src/game/cityPlan/poziomyZabudowy.js';
import { zabudujStrefeLukami } from '../src/game/cityPlan/zabudowaLukow.js';
import { lancuchRzutu } from '../src/game/cityPlan/giecieBudynkow.js';
import { kolo } from '../src/game/cityPlan/ksztalty.js';
import { strefyPoziomow } from '../src/game/cityPlan/planszaStref.js';
import { planMiasta } from '../src/game/cityPlan/planMiasta.js';
import { ukladMiasta, ukladPlanszy } from '../dema/budynki-miasta/uklad.js';

const PIERZEJE = (() => {
  const out = [];
  let idx = 20;
  for (const [kl, Ls, gl] of [['n', [24, 32, 44, 60, 80], 23.2], ['w', [24, 32, 44, 60, 80], 23.2], ['h', [32, 44, 60], 24.1], ['m', [96], 48.1]]) {
    for (const L of Ls) {
      const dl = kl === 'm' ? 112.1 : L + 5.2;
      out.push({ klocek: `lz-pz-${L}-${kl}`, klasa: kl, dl, gl, yF: -gl / 2, xMin: -dl / 2, xMax: dl / 2, idx: idx++ });
    }
  }
  return out;
})();
const SPIS = [...JSON.parse(readFileSync(new URL('./helpers/lzSpis.json', import.meta.url), 'utf8')).modele,
  ...PIERZEJE.map((e) => ({ nazwa: e.klocek, rodzaj: 'pierzeja', oczka: [0, 0], rzut: [e.dl, e.gl], klasa: e.klasa, luk: { yF: e.yF, xMin: e.xMin, xMax: e.xMax } }))];
const klasa = (nazwa) => /-([nwhm])$/.exec(nazwa)?.[1];
const DOZWOLONE = { 1: ['n'], 2: ['w', 'n'], 3: ['h', 'w'], 4: ['m', 'h'] };

test('poziom miejsca maleje od środka: centrum / śródmieście 4, mieszkaniowa 3, obrzeża 2 albo 1', () => {
  const c = { x: 0, y: 0, r: 1500 };
  assert.equal(poziomMiejsca({ typ: 'obrzeza', rho: 0.95 }, 100, 0, { centrum: c }), 4, 'w kole centrum zawsze MEGA');
  assert.equal(poziomMiejsca({ typ: 'srodmiescie', rho: 0.3 }, 5000, 0, { centrum: c }), 4);
  assert.equal(poziomMiejsca({ typ: 'mieszkaniowa', rho: 0.6 }, 5000, 0, { centrum: c }), 3);
  assert.equal(poziomMiejsca({ typ: 'obrzeza', rho: 0.8 }, 5000, 0, { centrum: c, rhoSrednia: 0.87 }), 2);
  assert.equal(poziomMiejsca({ typ: 'obrzeza', rho: 0.93 }, 5000, 0, { centrum: c, rhoSrednia: 0.87 }), 1);
  for (const lv of [1, 2, 3, 4]) assert.ok(POZIOMY_ZABUDOWY[lv].nazwa && POZIOMY_ZABUDOWY[lv].klasyRzedow.length);
});

for (const lv of [1, 2]) {
  test(`kwartał z elementów (poziom ${lv}): tylko klasy poziomu, w rzucie oczka 224 × 154, powtarzalny, z pamięci`, () => {
    const a = szablonKwartalu(lv, 3, PIERZEJE);
    assert.ok(a.length >= 6, `elementów: ${a.length}`);
    let pole = 0;
    for (const b of a) {
      assert.ok(DOZWOLONE[lv].includes(klasa(b.klocek)), `klasa ${b.klocek} na poziomie ${lv}`);
      assert.ok(Number.isInteger(b.idx));
      for (const q of lancuchRzutu({ ...b, ...b.luk, gl: b.gl }, 3)) {
        for (const [x, y] of q) assert.ok(Math.abs(x) <= 112.6 && Math.abs(y) <= 77.6, `poza oczkiem: ${x.toFixed(1)}, ${y.toFixed(1)}`);
        let p2 = 0;
        for (let i = 0, j = q.length - 1; i < q.length; j = i++) p2 += q[j][0] * q[i][1] - q[i][0] * q[j][1];
        pole += Math.abs(p2) / 2;
      }
    }
    // blok obwodowy: prostokąt z zaokrąglonymi narożami to jeden bieg zamknięty, ale nie osiedle okrągłe — z bramami
    // pierzeja rozpadała się na litery C / U (pokrycie ~45%)
    assert.ok(pole >= 0.6 * 224 * 154, `pokrycie oczka ${(100 * pole / (224 * 154)).toFixed(0)}%`);
    assert.equal(szablonKwartalu(lv, 3, PIERZEJE), a, 'ten sam obiekt z pamięci');
    assert.equal(szablonKwartalu(lv, 3 + 6, PIERZEJE), a, 'odmiana modulo liczba odmian');
    assert.notEqual(JSON.stringify(szablonKwartalu(lv, 4, PIERZEJE)), JSON.stringify(a), 'inna odmiana — inny kwartał');
  });
}

test('zabudowa łukami z parametrami poziomu: klasy tylko z poziomu (bez wyższych)', () => {
  for (const lv of [1, 2, 3, 4]) {
    const w = zabudujStrefeLukami({ id: `kolo-${lv}`, ksztalt: kolo(0, 0, 300) }, { ziarno: 3, pierzeje: PIERZEJE, wieze: [], parametry: parametryPoziomu(lv), liczby: false });
    const kl = new Set(w.budynki.filter((b) => b.luk).map((b) => klasa(b.klocek)));
    assert.ok(kl.size > 0, `poziom ${lv}: pusto`);
    for (const k of kl) assert.ok(DOZWOLONE[lv].includes(k), `poziom ${lv}: klasa ${k}`);
    // poziomy bez wież w środku: pierścienie idą do środka koła (bez pustego placu ~150 m)
    if (!POZIOMY_ZABUDOWY[lv].wieze) {
      const rMin = Math.min(...w.budynki.map((b) => Math.hypot(b.x, b.y)));
      assert.ok(rMin < 80, `poziom ${lv}: najbliżej środka ${rMin.toFixed(0)} m`);
    }
  }
});

test('plansza poziomów: cztery kolumny, w każdej tylko zabudowa swojego poziomu', () => {
  const u = ukladPlanszy(strefyPoziomow(), { ziarno: 417, lz: { modele: SPIS } });
  const wg = { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set() };
  for (const p of u.pozycje) {
    const lv = Number(/^p(\d)/.exec(p.strefa)?.[1]);
    assert.ok(lv >= 1 && lv <= 4, `pozycja bez poziomu: ${p.strefa}`);
    wg[lv].add(p.lz === 'pierzeja' ? klasa(p.model) : p.lz || p.rodzaj);
  }
  for (const k of wg[1]) assert.equal(k, 'n');
  for (const k of wg[2]) assert.ok(['n', 'w'].includes(k), `poziom 2: ${k}`);
  assert.ok(wg[3].has('kwartal') && !wg[3].has('landmark') && !wg[3].has('n'), `poziom 3: ${[...wg[3]]}`);
  assert.ok(wg[4].has('m') && wg[4].has('landmark'), `poziom 4: ${[...wg[4]]}`);
});

// — miasto: zabudowa każdej dzielnicy zgodna z jej poziomem
const SIEGE = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url);
const NAGRANIE = new URL('./helpers/cityPlanCele.json', import.meta.url);
const cityTargets = process.env.CITYPLAN_CELE !== 'nagrane' && existsSync(SIEGE) ? (await import(SIEGE.href)).cityTargets : null;
const LICZBY = { Infinity: Infinity, '-Infinity': -Infinity, NaN: NaN, '-0': -0 };
const NAGRANE = cityTargets ? null : JSON.parse(readFileSync(NAGRANIE, 'utf8'), (k, v) => (typeof v === 'string' && Object.hasOwn(LICZBY, v) ? LICZBY[v] : v));
const STOLICA = { nazwa: 'neon stolica z morzem i rzeką', rek: { radiusKm: 9, sea: [0.8, -0.6], rot: 0.35, seed: 417.3, style: 'neon', capital: true, kind: 'ujscie' } };
const cele = () => (cityTargets ? cityTargets([{ dir: [0, 0, 1], ...STOLICA.rek }], 6000) : structuredClone(NAGRANE[STOLICA.nazwa]));

test('miasto z poziomami: budowle wielkie tylko na MEGA, kwartały wieżowe od wysokiej, kamienice na niskiej i średniej', DLUGI, () => {
  const rek = { dir: [0, 0, 1], ...STOLICA.rek };
  const plan = planMiasta(rek, cele());
  const u = ukladMiasta(rek, cele(), { plan, lz: { modele: SPIS } });
  assert.ok(u.poziomy?.centrum, 'bez opisu poziomów w wyniku');
  const centrum = u.poziomy.centrum;
  const lvPoz = (p) => poziomMiejsca(u.dzielnice[p.dzielnica], p.x, p.y, { centrum, rhoSrednia: (0.75 + 1) / 2 });
  const liczby = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const p of u.pozycje) {
    if (p.rodzaj !== 'lz') continue;
    const lv = lvPoz(p);
    liczby[lv]++;
    if (p.lz === 'pierzeja') continue;      // element z kwartału lub strefy — klasę sprawdza test kwartału i łuków
    if (p.lz === 'megabudynek' || p.lz === 'centrum' || p.lz === 'landmark') assert.equal(lv, 4, `${p.lz} na poziomie ${lv}`);
  }
  for (const lv of [1, 2, 3, 4]) assert.ok(liczby[lv] > 50, `poziom ${lv}: ${liczby[lv]} budowli`);
  // elementy z kwartałów obrzeży (poziom 1) tylko niskie
  const kl1 = new Set(u.pozycje.filter((p) => p.lz === 'pierzeja' && u.dzielnice[p.dzielnica]?.typ === 'obrzeza' && u.dzielnice[p.dzielnica].rho > 0.9 && Math.hypot(p.x - centrum.x, p.y - centrum.y) > centrum.r).map((p) => klasa(p.model)));
  assert.deepEqual([...kl1], ['n']);
  // bez poziomów: dawny układ (budowle wielkie i kwartały wieżowe także w dzielnicach mieszkaniowych i na obrzeżach)
  const bez = ukladMiasta(rek, cele(), { plan, lz: { modele: SPIS }, poziomy: false });
  assert.ok(bez.pozycje.filter((p) => p.lz === 'kwartal').length > u.pozycje.filter((p) => p.lz === 'kwartal').length);
  assert.equal(bez.poziomy, undefined);
});
