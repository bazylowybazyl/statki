// Panel flot i rozkaz workera: rzeczywiste modele, ten sam plan w lustrze i rdzeniu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { akcjaZbocza } from '../src/gra/akcje.js';
import { gotowaFlota } from '../src/gra/ai/panelFlot.js';
import { planFlot, zastosujFloty, LIMIT_FLOT } from '../src/okrety-szkielet/swiat/floty.js';
import { KUKLY } from '../src/okrety-szkielet/modele.js';
import { NASTAWY_GRY } from '../src/okrety-szkielet/walka/bronie.js';
import { zbierzKrok, zastosujKrok, zbierzPaczke, zastosujPaczke } from '../src/okrety-szkielet/migawka.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' };

test('G otwiera panel, Escape zamyka, F3 nadal przywołuje wroga', () => {
  assert.equal(akcjaZbocza('KeyG'), 'ai.floty');
  assert.equal(akcjaZbocza('Escape'), 'ai.zamknijFloty');
  assert.equal(akcjaZbocza('F3'), 'ai.dodajWroga');
  assert.deepEqual(gotowaFlota({ bellator: {} }, 3), ['bellator', 'bellator', 'bellator']);
  assert.deepEqual(gotowaFlota({ frachtowiec: {} }, 5), []);
});

test('posiłki przy graczu usuwają tylko kukły startowe, kolejne okręty omijają poprzednie', BEZ, async () => {
  const sc = await scenaAi('atlas', KUKLY);
  sc.ustawKukly('wraki');
  const g = sc.gracz;
  g.ustawPoze(1500000, -1800000, 330, 0);
  const p = g.model.ramaM.o;
  const pierwszy = sc.dodajOkret('bellator', { x: p[0] + 2400, y: p[1], z: p[2] });
  const sklad = { tn: ['frachtowiec'], piraci: ['atlas'] };
  for (let i = 0; i < 2; i++) zastosujFloty(sc, planFlot(sc, sklad));
  assert.equal(sc.gracz, g);
  assert.equal(sc.kukly.length, 5);
  assert.equal(sc.kukly[0].id, pierwszy);
  for (const [i, ok] of sc.kukly.entries()) {
    const q = ok.model.ramaM.o;
    if (i) {
      assert.equal(ok.strona, i % 2 ? 'tn' : 'piraci');
      assert.ok(ok.ai.wl && ok.dzialajacy && !ok.kuklaResetu);
      assert.ok(Math.abs(q[2] - p[2]) < 30);
      assert.ok(i % 2 ? ok.model.ramaM.R[0] > 0.99 : ok.model.ramaM.R[0] < -0.99);
    }
    for (const inny of sc.kukly.slice(0, i)) {
      const b = inny.model.ramaM.o;
      assert.ok(Math.hypot(q[0] - b[0], q[1] - b[1]) > ok.d.promien + inny.d.promien);
    }
  }
});

test('20 na 20 mieści się przy ringu i w budżecie, odrzucenie składu nie resetuje świata', BEZ, async () => {
  const sc = await scenaAi('atlas', KUKLY);
  const ring = { x: 59400, y: 0, z: 0, R: 45000, ring: 57000 };
  sc.naped = { kule: [ring] };
  const lista = gotowaFlota(sc.modele, 20);
  assert.equal(lista.length, 20);
  assert.ok(!lista.includes('frachtowiec'));
  const plan = planFlot(sc, { tn: lista, piraci: lista, odNowa: true });
  assert.equal(plan.dodaj.length, 40);
  const zajete = [{ ...sc.uklad.gracz, r: sc.gracz.d.promien }];
  for (const { model, miejsce: m } of plan.dodaj) {
    const r = sc.modele[model].promien;
    assert.ok(Math.hypot(m.x - ring.x, m.y - ring.y) > ring.ring + r);
    for (const p of zajete) assert.ok(Math.hypot(m.x - p.x, m.y - p.y) > r + p.r);
    zajete.push({ ...m, r });
  }
  const stare = sc.okrety.slice();
  for (const tn of [[], ['brak'], Array(LIMIT_FLOT.okrety + 1).fill('bellator'), Array(30).fill('iron-skull')]) {
    const zly = planFlot(sc, { tn, odNowa: true });
    assert.ok(zly.blad);
    zastosujFloty(sc, zly);
    assert.ok(sc.okrety.length === stare.length && stare.every((ok, i) => sc.okrety[i] === ok));
  }
});

test('nowa bitwa resetuje gracza, obie floty strzelają, lustro odtwarza id, F9 przywraca kukły', BEZ, async () => {
  const sc = await scenaAi('atlas', KUKLY), lu = await scenaAi('atlas', KUKLY, { lustro: true });
  sc.walka.ustawNastawy(NASTAWY_GRY);
  const sklad = { tn: ['atlas', 'iron-skull'], piraci: ['bellator', 'atlas'], odNowa: true };
  const plan = planFlot(sc, sklad);
  const g = sc.gracz;
  g.ustawPoze(58000, 70000, 500, -0.7);
  sc.dodajOkret('bellator', { x: 25000 });
  assert.deepEqual(planFlot(sc, sklad), plan);
  zastosujFloty(sc, plan);
  zastosujFloty(lu, structuredClone(plan));
  assert.notEqual(sc.gracz, g);
  assert.equal(sc.czas, 0);
  assert.deepEqual(sc.kukly.map((ok) => ok.strona), ['tn', 'tn', 'piraci', 'piraci']);
  for (let i = 0; i < 150; i++) sc.krok();
  zastosujKrok(lu, zbierzKrok(sc, 0));
  zastosujPaczke(lu, zbierzPaczke(sc, {}, true).paczka);
  assert.deepEqual(lu.okrety.map((o) => o.id), sc.okrety.map((o) => o.id));
  for (const ok of lu.kukly) {
    const cel = lu.okrety.find((c) => c.id === ok.aiStan.cel);
    assert.ok(ok.aiStan.wl && cel && cel.strona !== ok.strona && cel !== lu.gracz);
    assert.ok(ok.strzalyLicz > 0, ok.d.nazwa);
  }
  sc.reset();
  assert.deepEqual(sc.kukly.map((ok) => ok.d.klucz), KUKLY);
  assert.ok(sc.kukly.every((ok) => ok.kuklaResetu && !ok.ai));
});
