// Panel flot i rozkaz workera: rzeczywiste modele, ten sam plan w lustrze i rdzeniu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { akcjaZbocza } from '../src/gra/akcje.js';
import { gotowaFlota } from '../src/gra/ai/panelFlot.js';
import { planFlot, zastosujFloty, LIMIT_FLOT } from '../src/okrety-szkielet/swiat/floty.js';
import { KUKLY, MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { stronaModelu } from '../src/okrety-szkielet/ai/strony.js';
import { stronaInterfejsu } from '../src/gra/interfejs/encje.js';
import { NASTAWY_GRY } from '../src/okrety-szkielet/walka/bronie.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { wnetrznosciModelu } from '../src/okrety-szkielet/wnetrznosci/dane.js';
import { zbierzKrok, zastosujKrok, zbierzPaczke, zastosujPaczke } from '../src/okrety-szkielet/migawka.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' };

test('zamiana gracza w locie i w pauzie zachowuje świat i od razu tworzy tarczę w lustrze', BEZ, async () => {
  const sc = await scenaAi('atlas', ['bellator']), lu = await scenaAi('atlas', ['bellator'], { lustro: true });
  sc.ustawTarcze(true, true);
  sc.krok();
  const npc = sc.kukly[0], czas = sc.czas, id = sc.gracz.id, stary = sc.gracz;
  assert.equal(sc.zmienOkretGracza('brak'), false);
  assert.equal(sc.gracz, stary);
  const p = [170, -8100, 40], v = [5, -4, 3];
  stary.ustawPoze(...p, .6, ...v);
  const srodek = [...stary.model.ramaM.o];
  for (const k of ['bellator', 'atlas']) {
    assert.ok(sc.zmienOkretGracza(k, { paliwo: .4 }));
    assert.ok(lu.zmienOkretGracza(k));
    zastosujKrok(lu, zbierzKrok(sc));
    zastosujPaczke(lu, zbierzPaczke(sc, {}, true).paczka);
    assert.equal(sc.czas, czas);
    assert.equal(sc.okrety.length, 2);
    assert.equal(sc.okrety[1], npc);
    assert.equal(sc.gracz.id, id);
    assert.equal(sc.gracz, sc.okrety[0]);
    assert.equal(sc.gracz.d.klucz, k);
    assert.equal(lu.gracz.d.klucz, k);
    assert.ok(sc.gracz.tarcza.max > 0);
    assert.equal(lu.gracz.tarcza.val, sc.gracz.tarcza.max);
    assert.ok(Math.abs(sc.gracz.paliwo.ile / sc.gracz.paliwo.maks - .4) < 1e-5);
    const b = sc.gracz.model.bodies[0];
    assert.deepEqual([b.vel.x, b.vel.y, b.vel.z], v);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(sc.gracz.model.ramaM.o[i] - srodek[i]) < 1e-4);
  }
  sc.krok();
  assert.ok(sc.czas > czas);
  sc.zmienOkretGracza('bellator');
  sc.reset();
  assert.equal(sc.gracz.d.klucz, 'bellator');
});

test('migawka płyt przenosi rozproszone zmiany jednym buforem i zachowuje kilka kroków do rysowania', BEZ, async () => {
  const sc = await scenaAi(), lu = await scenaAi('atlas', [], { lustro: true });
  const st = sc.gracz.stan, lustro = lu.gracz.stan, znane = {};
  function przenies(pelna = false) {
    const { paczka, transfer } = zbierzPaczke(sc, znane, pelna);
    const P = structuredClone(paczka, { transfer });
    zastosujPaczke(lu, P);
    assert.deepEqual(lustro.poza, st.poza);
    return P.okrety[0];
  }
  przenies(true);
  lustro.wezBrud();
  for (const o of [st.n - 1, 0, st.n - 1]) {
    st.poza[o * POZA_FLOAT + 3] += 5;
    st._brud(o);
  }
  const a = przenies();
  assert.deepEqual([...a.pozaO], [0, st.n - 1]);
  assert.equal(a.pozaO.buffer, a.poza.buffer);
  assert.equal(a.poza.length, 2 * POZA_FLOAT);
  assert.equal(przenies().poza, undefined);
  for (let o = 12; o < 16; o++) { st.poza[o * POZA_FLOAT + 7] = 4; st._brud(o); }
  const b = przenies();
  assert.equal(b.pozaLo, 12);
  assert.equal(b.pozaO, undefined);
  assert.equal(lustro.brudN, 6);
  assert.deepEqual(lustro.wezBrud([]), [0, st.n]);
  assert.equal(przenies(true).poza.length, st.n * POZA_FLOAT);
});

test('[ otwiera panel bitew testowych, Escape zamyka wierzchni ekran, F3 nadal przywołuje wroga', () => {
  assert.equal(akcjaZbocza('BracketLeft'), 'ai.floty');
  assert.equal(akcjaZbocza('Escape'), 'interfejs.zamknij');
  assert.equal(akcjaZbocza('F3'), 'ai.dodajWroga');
  assert.deepEqual(gotowaFlota({ bellator: {} }, 3, 'piraci'), ['bellator', 'bellator', 'bellator']);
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

test('presety poligonu rozdzielają eskortę Terra Novy i Złomiarzy, jawna strona ma pierwszeństwo', () => {
  const tn = ['pancernik-tn', 'niszczyciel-tn', 'fregata-tn'], zlom = ['bellator', 'hasta', 'custos'];
  assert.deepEqual(gotowaFlota(MODELE_SZKIELETU, 3), tn);
  assert.deepEqual(gotowaFlota(MODELE_SZKIELETU, 3, 'piraci'), zlom);
  assert.deepEqual(gotowaFlota(MODELE_SZKIELETU, 5), ['atlas', ...tn, tn[0]]);
  assert.deepEqual(gotowaFlota(MODELE_SZKIELETU, 5, 'piraci'), ['iron-skull', ...zlom, zlom[0]]);
  for (const k of tn) {
    assert.equal(stronaModelu(k), 'tn'); assert.equal(stronaInterfejsu(null, k), 'sojusznik');
    assert.equal(stronaInterfejsu('piraci', k), 'wrog');
  }
  for (const k of zlom) {
    assert.equal(stronaModelu(k), 'piraci'); assert.equal(stronaInterfejsu(null, k), 'wrog');
    assert.equal(stronaInterfejsu('tn', k), 'sojusznik');
  }
});

test('eskorta Złomiarzy ma właściwą skalę, uzbrojenie i silniki oraz walczy po obu stronach', BEZ, async () => {
  const eskorta = ['custos', 'hasta'];
  const sc = await scenaAi('atlas', eskorta, { kukly: KUKLY });
  sc.walka.ustawNastawy(NASTAWY_GRY);
  sc.ustawTarcze(true);
  sc.wnetrznosci.ustaw(true);
  zastosujFloty(sc, planFlot(sc, { tn: eskorta, piraci: eskorta, odNowa: true }));
  assert.deepEqual(sc.kukly.map((ok) => ok.d.klucz), [...eskorta, ...eskorta]);
  for (let i = 0; i < 150; i++) sc.krok();
  for (const ok of sc.kukly) {
    const d = ok.d, fregata = d.klucz === 'custos', ile = fregata ? 2 : 4;
    assert.equal(d.szkielet, 'rzadki');
    const pudla = d.pj.obiekty.map((o) => o.pudlo);
    const dlugosc = Math.max(...pudla.map((p) => p.max[0])) - Math.min(...pudla.map((p) => p.min[0]));
    assert.equal(Math.round(dlugosc * (d.uklad?.s || 1)), fregata ? 154 : 249);
    assert.equal(d.masa, fregata ? 10000 : 25000);
    assert.equal(ok.tarcza.max, fregata ? 650 : 2200);
    const wn = wnetrznosciModelu(d, ok.sz, ok.model.P0);
    assert.equal(wn.silniki.n, ile);
    assert.ok(wn.silniki.x.every((x) => x < 0));
    const wieze = wiezeModelu(d);
    assert.equal(wieze.filter((w) => w.bron === 'laser_pd_mk1').length, ile);
    const dziala = wieze.filter((w) => w.bron === 'railgun_mk2');
    assert.equal(dziala.length, ile);
    assert.ok(dziala.every((w) => Math.abs(w.skala - (fregata ? 0.38 : 0.532)) < 1e-6));
    assert.ok(wieze.every((w) => w.ukryjCzesc && w.rodzinaObrazu));
    assert.equal(dziala.filter(w => w.gora === -1).length, ile / 2);
    assert.equal(wieze.filter(w => w.bron === 'laser_pd_mk1' && w.gora === -1).length, 1);
    const cel = sc.kukly.find((o) => o.id === ok.ai.m.celId);
    assert.ok(cel && cel.strona !== ok.strona && ok.strzalyLicz > 0, d.nazwa);
  }
});

test('30 na 30 mieści się przy ringu i w budżecie, odrzucenie składu nie resetuje świata', BEZ, async () => {
  const sc = await scenaAi('atlas', ['custos', 'hasta', 'pancernik-tn', 'niszczyciel-tn', 'fregata-tn'], { kukly: KUKLY });
  const ring = { x: 59400, y: 0, z: 0, R: 45000, ring: 57000 };
  sc.naped = { kule: [ring] };
  const tn = gotowaFlota(sc.modele, 30), piraci = gotowaFlota(sc.modele, 30, 'piraci');
  assert.equal(tn.length, 30); assert.equal(piraci.length, 30);
  assert.ok(!tn.includes('frachtowiec') && !piraci.includes('frachtowiec'));
  const plan = planFlot(sc, { tn, piraci, odNowa: true });
  assert.equal(plan.dodaj.length, 60);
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
