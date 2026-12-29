// Budowla osobna w osiedlu z drogami: rusza tylko sąsiadów, drogi omijają jej działkę, a zburzona oddaje dawny układ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ramkaStrefy, strefaMiasta, utworzMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { dopasujBudowle, rogiBudowli } from '../src/game/cityBuilder/budowleBudowy.js';
import { siecOsiedla } from '../src/game/cityBuilder/drogiOsiedli.js';
import { szkieletOsiedla, zabudujOsiedle } from '../src/game/cityBuilder/osiedleUklad.js';
import { Zajete, prostokat4, rzutBudynku } from '../src/game/cityBuilder/osiedleGeometria.js';
import { budynkiPoBudowli, budynkiPoziomu, krok, poprzedniaStrefa, poziomDocelowy, utworzWzrost, zastosujZmiany } from '../src/game/cityBuilder/wzrostBudowy.js';

const wejscie = (b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b });
/** Miasto ze wzrostem, z tymi samymi krokami co strona budowy: ulica ze strefą po obu stronach. */
function gra(typy, klasa = 'ulica') {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA, osiedla: true }), W = m.stan.wzrost = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 });
  const rob = (p) => {
    const r = wykonaj(m, p), nowe = [];
    assert.ok(r.ok, r.blad);
    for (const k of r.zmiany.strefy.dodane) {
      if (W.strefy[k]) continue;
      const { strefa } = strefaMiasta(m, k), pop = W.pamiec[k] ? null : poprzedniaStrefa(W, r.zmiany.strefy.usuniete, strefa.typ, ramkaStrefy(strefa));
      if (pop) pop.poziom = poziomDocelowy(W.strefy[pop.klucz]);
      const poziom = pop ? Math.min(pop.poziom, strefa.poziom) : 1, lista = (pop && poziom === pop.poziom && budynkiPoBudowli(m, W, k, poziom, pop.klucz)) || budynkiPoziomu(m, k, poziom, pop && poziom === pop.poziom ? pop.klucz : k);
      nowe.push({ klucz: k, typ: strefa.typ, budynki: lista.map(wejscie), sufit: strefa.poziom, poziom, gotowa: false, z: pop?.klucz || null });
    }
    zastosujZmiany(W, { usuniete: r.zmiany.strefy.usuniete, dodane: nowe });
    return r;
  };
  const czas = (s, poziom) => { for (let i = 0; i < s; i++) krok(W, 1, [], { uklad: (k, p) => (p <= poziom ? budynkiPoziomu(m, k, p)?.map(wejscie) : null) }); };
  rob({ typ: 'droga', klasa, ksztalt: 'prosta', punkty: [[182, 0], [1200, 0]] });
  typy.forEach((t, i) => rob({ typ: 'wylej', strefa: t, x: 600, y: i ? -70 : 70 }));
  return { m, W, rob, czas, stoi: () => new Set(Object.values(W.strefy).flatMap((z) => z.e.filter((e) => e.st === 2 && !e.stary).map((e) => e.b.id))), klucze: () => m.stan.strefy.map((s) => s.klucz).sort() };
}
/** Każdy dom ma dojazd i nie stoi na działce, a drogi omijają działki i domy. */
function zdrowe(m, W, opis) {
  const D = new Zajete();
  for (const b of m.stan.budowle) D.dodaj(rogiBudowli(b), b);
  for (const [k, z] of Object.entries(W.strefy)) {
    const domy = z.e.filter((e) => e.st !== 6 && !e.stary).map((e) => e.b), S = siecOsiedla(strefaMiasta(m, k).strefa, domy), Z = new Zajete();
    assert.deepEqual(S.bezDojazdu, [], opis);
    for (const b of domy) for (const q of rzutBudynku(b)) { assert.ok(!D.trafia(q, -0.4), `${opis}: dom na działce`); Z.dodaj(q, b); }
    for (const o of S.odcinki) {
      if (o.klasa === 'podjazd' || o.klasa === 'prog') continue;
      for (let i = 1; i < o.pkt.length; i++) { const [ax, ay] = o.pkt[i - 1], [bx, by] = o.pkt[i], q = prostokat4((ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay), o.szer); assert.ok(!D.trafia(q, -0.5) && !Z.trafia(q, -0.5), `${opis}: droga ${o.klasa} przez działkę albo dom`); }
    }
  }
}

for (const [typy, klasa, poziom] of [[['mieszkaniowa', 'handlowa'], 'ulica', 2], [['przemyslowa', 'biurowa'], 'ulica', 1]]) {
  test(`budowla w strefie (${typy.join(', ')}, poziom ${poziom}): zostaje co najmniej 90% domów, strefa naprzeciwko się nie rusza`, () => {
    for (const [rodzaj, x, y] of [['przychodnia', 420, -60], ['park-maly', 700, 60], ['turbina', 620, -60]]) {
      const G = gra(typy, klasa);
      G.czas(2500, poziom);
      const przed = G.stoi(), klucze = G.klucze(), b = dopasujBudowle(G.m.stan, rodzaj, x, y, {});
      const r = G.rob({ typ: 'budowla', rodzaj, x: b.x, y: b.y, obrot: b.obrot }), po = G.stoi(), zostalo = [...przed].filter((id) => po.has(id)).length;
      assert.equal(r.zmiany.strefy.dodane.length, 1, `${rodzaj}: ruszyła się więcej niż jedna strefa`);
      assert.ok(przed.size > 40 && zostalo >= 0.9 * przed.size, `${rodzaj}: zostało ${zostalo} z ${przed.size} domów`);
      zdrowe(G.m, G.W, rodzaj);
      // buldożer oddaje strefę sprzed budowli
      G.rob({ typ: 'usun', x: b.x, y: b.y });
      assert.deepEqual(G.klucze(), klucze);
    }
  });
}

test('wielka budowla rozcina strefę: obie części mają dojazd i nie nakładają się', () => {
  const G = gra(['mieszkaniowa', 'biurowa']);
  G.czas(600, 1);
  const rodzaj = ['stadion', 'kasyno-duze', 'elektrownia', 'stadion-maly'].find((q) => dopasujBudowle(G.m.stan, q, 700, 90, {})), b = dopasujBudowle(G.m.stan, rodzaj, 700, 90, {});
  assert.ok(b, 'żadna wielka budowla się nie mieści');
  G.rob({ typ: 'budowla', rodzaj, x: b.x, y: b.y, obrot: b.obrot });
  zdrowe(G.m, G.W, rodzaj);
  const Z = new Zajete();
  for (const [k, z] of Object.entries(G.W.strefy)) { const moje = z.e.filter((e) => e.st !== 6 && !e.stary).flatMap((e) => rzutBudynku(e.b)); for (const q of moje) assert.ok(!Z.trafia(q, -0.3), 'domy dwóch stref na sobie'); for (const q of moje) Z.dodaj(q, k); }
});

test('strefa z budowlą ma szkielet dróg sprzed budowli, a strefy bez budowli liczą się bez zmian', () => {
  const G = gra(['mieszkaniowa', 'handlowa']), bez = new Map(G.m.stan.strefy.map((s) => [s.klucz, strefaMiasta(G.m, s.klucz)])), b = dopasujBudowle(G.m.stan, 'przychodnia', 420, -60, {});
  G.rob({ typ: 'budowla', rodzaj: 'przychodnia', x: b.x, y: b.y, obrot: b.obrot });
  let pelnych = 0;
  for (const s of G.m.stan.strefy) {
    const { strefa, budynki } = strefaMiasta(G.m, s.klucz);
    if (!strefa.pelna) { assert.equal(bez.get(s.klucz)?.budynki, budynki); continue; }
    pelnych++;
    assert.ok(bez.has(strefa.pelna.klucz) && strefa.dzialki.length === 1);
    assert.equal(szkieletOsiedla(strefa), szkieletOsiedla(strefa.pelna));
    // ta sama strefa liczona drugi raz daje te same domy
    const raz = (lv) => JSON.stringify(zabudujOsiedle(strefa, lv, { ziarno: 417, styl: ZABUDOWA_DOMYSLNA[strefa.typ] }));
    for (const lv of [1, 3]) assert.equal(raz(lv), raz(lv));
  }
  assert.equal(pelnych, 1);
});
