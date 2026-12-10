// Styl Terra Nova w mieście z planu (src/game/cityBuilder/terraNovaMiasta.js): przekład układu `lz` na budowle tn-1 —
// element pod łukiem rodzica (megaramię dzielone po tym samym łuku), powtarzalność, pełne oczka zabudowane wzorcami
// (stare elementy kwartałów zastąpione, rzut wzorca w oczku, wzorce w wypełnieniach), elementy stref łuków w miejscu
// z gięciem, tylko budowle ze spisu, ulice handlowe (udział w rozsądnych granicach), wypełnienia liczą się z nowego
// układu. Katalog elementów `lz` — wymiary planowanych modeli (jak `poziomyZabudowy.test.mjs`, bez plików GLB).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ukladTerraNovy, podElement } from '../src/game/cityBuilder/terraNovaMiasta.js';
import { ZESTAWY_STREF } from '../src/game/cityBuilder/katalogBudowy.js';
import { wygnijDoSwiata, lancuchRzutu } from '../src/game/cityPlan/giecieBudynkow.js';
import { planMiasta } from '../src/game/cityPlan/planMiasta.js';
import { wypelnieniaMiasta } from '../src/game/cityPlan/wypelnienia.js';
import { ukladMiasta } from '../dema/budynki-miasta/uklad.js';

const PIERZEJE = (() => {
  const out = [];
  for (const [kl, Ls, gl] of [['n', [24, 32, 44, 60, 80], 23.2], ['w', [24, 32, 44, 60, 80], 23.2], ['h', [32, 44, 60], 24.1], ['m', [96], 48.1]]) {
    for (const L of Ls) {
      const dl = kl === 'm' ? 112.1 : L + 5.2;
      out.push({ nazwa: `lz-pz-${L}-${kl}`, rodzaj: 'pierzeja', oczka: [0, 0], rzut: [dl, gl], klasa: kl, luk: { yF: -gl / 2, xMin: -dl / 2, xMax: dl / 2 } });
    }
  }
  return out;
})();
const SPIS = [...JSON.parse(readFileSync(new URL('./helpers/lzSpis.json', import.meta.url), 'utf8')).modele, ...PIERZEJE];
const SIEGE = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url);
const NAGRANIE = new URL('./helpers/cityPlanCele.json', import.meta.url);
const cityTargets = process.env.CITYPLAN_CELE !== 'nagrane' && existsSync(SIEGE) ? (await import(SIEGE.href)).cityTargets : null;
const LICZBY = { Infinity: Infinity, '-Infinity': -Infinity, NaN: NaN, '-0': -0 };
const NAGRANE = cityTargets ? null : JSON.parse(readFileSync(NAGRANIE, 'utf8'), (k, v) => (typeof v === 'string' && Object.hasOwn(LICZBY, v) ? LICZBY[v] : v));
const MIASTO = { nazwa: 'neon miasto 6 km', rek: { radiusKm: 6, sea: [0.3, 0.95], rot: 0.9, seed: 712.6, style: 'neon', capital: false, kind: 'ujscie' } };
const rek = { dir: [0, 0, 1], ...MIASTO.rek };
const cele = () => (cityTargets ? cityTargets([rek], 6000) : structuredClone(NAGRANE[MIASTO.nazwa]));
const plan = planMiasta(rek, cele());
const U = ukladMiasta(rek, cele(), { plan, lz: { modele: SPIS } });
const T = ukladTerraNovy(U, { plan, ziarno: 712600 });

test('element pod łukiem rodzica: prosto — przesunięcie, na łuku — front elementu na łuku rodzica, ten sam środek łuku', () => {
  const p = { x: 100, y: -40, obrot: 0.7 };
  const q0 = podElement(p, 0, -24.05, 37.5, 0, -11.6);
  const c = Math.cos(0.7), s = Math.sin(0.7);
  // κ = 0: początek elementu = rodzic + R(obrót)·(dx, yF + dyb − yFm)
  assert.ok(Math.abs(q0.x - (100 + 37.5 * c - (-24.05 + 11.6) * s)) < 1e-6 && Math.abs(q0.y - (-40 + 37.5 * s + (-24.05 + 11.6) * c)) < 1e-6);
  assert.equal(q0.kappa, 0);
  for (const kappa of [1 / 42, -1 / 60, 1 / 300]) {
    for (const [dx, dyb] of [[-37.5, 0], [37.5, 0], [0, 24.9], [37.5, 24.9]]) {
      const q = podElement(p, kappa, -24.05, dx, dyb, -11.6);
      // środek frontu elementu (x = 0, y = yFm) = punkt łuku rodzica (dx, yF + dyb)
      const A = wygnijDoSwiata(0, -11.6, { ...q, yF: -11.6 }), B = wygnijDoSwiata(dx, -24.05 + dyb, { ...p, kappa, yF: -24.05 });
      assert.ok(Math.hypot(A[0] - B[0], A[1] - B[1]) < 1e-6, `κ ${kappa}, dx ${dx}, dyb ${dyb}: front ${A} ≠ łuk ${B}`);
      // koniec frontu elementu (x = ±L/2) leży na okręgu łuku rodzica o promieniu 1/κ − dyb (ten sam środek)
      const E = wygnijDoSwiata(18.6, -11.6, { ...q, yF: -11.6 }), C = wygnijDoSwiata(0, -24.05 + 1 / kappa, { ...p, kappa: 0, yF: -24.05 });
      assert.ok(Math.abs(Math.hypot(E[0] - C[0], E[1] - C[1]) - Math.abs(1 / kappa - dyb)) < 1e-6, 'koniec frontu poza okręgiem');
    }
  }
});

test('przekład: powtarzalny, bez NaN, bez dawnych elementów kwartałów i budowli wielkich, modele z katalogu Terra Novy', () => {
  const T2 = ukladTerraNovy(U, { plan, ziarno: 712600 });
  assert.deepEqual(T2.pozycje, T.pozycje);
  assert.deepEqual(T2.wypelnienia.kwartaly, T.wypelnienia.kwartaly);
  assert.equal(T.zrodlo, U);
  const tn = T.pozycje.filter((p) => p.rodzaj === 'tn');
  assert.ok(tn.length > U.pozycje.length * 0.8, `budowli: ${tn.length} (układ wejścia: ${U.pozycje.length})`);
  const katalog = new Set([...Object.values(ZESTAWY_STREF.mieszkaniowa['terranova-nowe'].elementy), ...Object.values(ZESTAWY_STREF.handlowa['terranova-handel'].elementy)].flat());
  for (const p of tn) {
    assert.ok(Number.isFinite(p.x + p.y + p.obrot) && p.rzut[0] > 0 && p.rzut[1] > 0, 'NaN albo rzut');
    assert.ok(katalog.has(p.model), `model spoza katalogu: ${p.model}`);
    if (p.luk) assert.ok(Number.isFinite(p.luk.kappa + p.luk.yF + p.luk.xMin + p.luk.xMax));
  }
  // nic z kupionego generatora poza nabrzeżami (cele są osobno)
  assert.ok(!T.pozycje.some((p) => p.rodzaj === 'lz' || p.rodzaj === 'ccg' || p.rodzaj === 'kwartal'), 'zostały pozycje lz / ccg');
  assert.equal(T.terraNova.liczby.bezModelu, 0);
  assert.deepEqual(T.terraNova.modele, [...new Set(tn.map((p) => p.model))].sort());
});

test('pełne oczka: wzorzec w rzucie oczka, w wypełnieniach; elementy łuków w miejscu z gięciem; ulice handlowe', () => {
  const W = T.wypelnienia;
  assert.ok(W.kwartaly.length >= (U.wypelnienia.kwartaly || []).length, 'oczek mniej niż kwartałów z elementów');
  for (const kw of W.kwartaly) {
    const sz = W.szablony[kw.szablon];
    assert.ok(sz?.length, `brak wzorca ${kw.szablon}`);
    for (const q of sz) {
      const rz = q.luk ? lancuchRzutu({ ...q, ...q.luk, gl: q.gl }, 6).flat() : [[q.x, q.y]];
      for (const [x, y] of rz) assert.ok(Math.abs(x) <= kw.dl / 2 + 0.8 && Math.abs(y) <= kw.gl / 2 + 0.8, `${kw.szablon}: ${q.klocek} poza oczkiem (${x.toFixed(1)}, ${y.toFixed(1)})`);
    }
  }
  // elementy stref łuków (poza megaramionami) — to samo miejsce, obrót i krzywizna co w układzie wejścia
  const wej = U.pozycje.filter((p) => p.lz === 'pierzeja' && p.strefa !== undefined && !/-m$/.test(p.model));
  const wyj = new Map(T.pozycje.filter((p) => p.strefa !== undefined && p.luk).map((p) => [`${p.x.toFixed(1)},${p.y.toFixed(1)}`, p]));
  assert.ok(wej.length > 50, `elementów łuków: ${wej.length}`);
  for (const p of wej) {
    const q = wyj.get(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    assert.ok(q, `element łuku zniknął (${p.x}, ${p.y})`);
    assert.ok(Math.abs(q.obrot - p.obrot) < 1e-4 && Math.abs(q.luk.kappa - p.luk.kappa) < 1e-9);
  }
  const L = T.terraNova.liczby;
  const udzial = L.oczkaHandlowe / L.oczka;
  assert.ok(udzial > 0.05 && udzial < 0.6, `oczek handlowych: ${(udzial * 100).toFixed(0)}%`);
  for (const t of ['pz', 'sz', 'hz', 'kw']) assert.ok((L.typy[t] || 0) > 0, `brak typu ${t}: ${JSON.stringify(L.typy)}`);
});

test('spis budowli: warianty tylko z dostępnych plików; wypełnienia liczą się z układu Terra Novy', () => {
  const dostepne = new Set(T.terraNova.modele.filter((_, i) => i % 3 !== 0));
  const T3 = ukladTerraNovy(U, { plan, ziarno: 712600, dostepne });
  for (const p of T3.pozycje) if (p.rodzaj === 'tn') assert.ok(dostepne.has(p.model), `model spoza spisu: ${p.model}`);
  const w = wypelnieniaMiasta(T, { ziarno: 7126, plan });
  assert.ok(w.liczby.kwartaly >= T.wypelnienia.kwartaly.length * 0.9, `kwartałów z planem: ${w.liczby.kwartaly}`);
  assert.ok(w.liczby.fartuchy > 0 && w.propy.length > 1000, `propów: ${w.propy.length}`);
});
