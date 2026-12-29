// City builder — LOTY DO PRACY (src/game/cityBuilder/gospodarkaLoty.js) i SKLEPY BEZ TOWARU (`G.dostawy` z ruchu ulicznego): kto lata i kiedy,
// limit stacji, awaria, koniec korka, zapis; pusty sklep nie liczy się w zasięgu ani w obsłudze, ale nikogo nie zwalnia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzMiasto, wykonaj, strefaMiasta } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzWzrost, zastosujZmiany, budynkiPoziomu } from '../src/game/cityBuilder/wzrostBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { dopasujBudowle } from '../src/game/cityBuilder/budowleBudowy.js';
import { czasPrzejazdu } from '../src/game/cityBuilder/gospodarkaDojazdy.js';
import { LATA } from '../src/game/cityBuilder/gospodarkaLudzie.js';
import { LOTY, ZASIEG_STACJI, lotDoPracy } from '../src/game/cityBuilder/gospodarkaLoty.js';
import {
  utworzGospodarke, krokGospodarki, noweCzasy, podsumowanie, przygotujGospodarke, szczegolyBudynku, zapowiedzBudowli, zapiszGospodarke, wczytajGospodarke
} from '../src/game/cityBuilder/gospodarkaBudowy.js';

const dla = (l) => l.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }));
/** Domy i sklepy na wschodzie, fabryki na zachodzie, elektrownia i woda; po 300 s. */
function miasto() {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 }), w = (b) => m.stan.wezly.find((q) => q.wylot === b);
  const g = { m, W, G: utworzGospodarke(), E: w('E'), Z: w('W') };
  g.rob = (p) => {
    const r = wykonaj(m, p), { dodane = [], usuniete = [] } = r.zmiany?.strefy || {};
    assert.ok(r.ok, `${p.typ}: ${r.blad}`);
    zastosujZmiany(W, { usuniete, dodane: dodane.map((k) => { const q = strefaMiasta(m, k); return { klucz: k, typ: q.strefa.typ, budynki: dla(budynkiPoziomu(m, k, 1)), sufit: q.strefa.poziom, gotowa: true, z: null }; }) });
  };
  g.budowla = (rodzaj, x, y) => { const q = dopasujBudowle(m.stan, rodzaj, x, y); assert.ok(q, `miejsce na ${rodzaj}`); g.rob({ typ: 'budowla', rodzaj, x: q.x, y: q.y, obrot: q.obrot }); return m.stan.budowle.at(-1).id; };
  g.czas = (s) => { for (let i = 0; i < s; i++) krokGospodarki(g.G, 1, m, W); return podsumowanie(g.G); };
  g.korek = (k) => { for (const l of g.G.siec.lacza) l.T = l.T0 * k; noweCzasy(g.G); };
  g.rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[g.E.x, g.E.y], [g.E.x + 1300, g.E.y]] }); g.rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[g.Z.x, g.Z.y], [g.Z.x - 1500, g.Z.y]] });
  g.elektr = g.budowla('elektrownia', g.Z.x - 1380, g.Z.y - 90); g.budowla('stacja-mediow', g.Z.x - 1240, g.Z.y - 70); g.budowla('stacja-mediow', g.Z.x - 1180, g.Z.y - 70);
  g.domy = [g.E.x + 700, g.E.y - 60]; g.fabryki = [g.Z.x - 700, g.Z.y - 60];
  return g;
}
const zabuduj = (g, s = 300) => { g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: g.E.x + 300, y: g.E.y + 40 }); g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: g.Z.x - 300, y: g.Z.y + 40 }); g.czas(s); return g; };
/** Numery latających; przy okazji sprawdza, że sumy domów, liczniki stacji i loty zgadzają się z ludźmi. */
function lataja(g) {
  const { G } = g, { B, L } = G, out = [], suma = new Map(), ile = new Map();
  for (let i = 0; i < L.n; i++) {
    if (L.praca[i] >= 0) suma.set(L.dom[i], (suma.get(L.dom[i]) || 0) + L.min[i]);
    const q = lotDoPracy(G, i);
    assert.equal(!!q, !!(L.flagi[i] & LATA));
    if (!q) continue;
    const d = B[L.dom[i]], p = B[L.praca[i]];
    assert.ok(q.a !== q.b && B[q.a].kl === 'stacja-aut' && B[q.b].kl === 'stacja-aut');
    assert.ok(Math.hypot(d.x - B[q.a].x, d.y - B[q.a].y) <= ZASIEG_STACJI && Math.hypot(p.x - B[q.b].x, p.y - B[q.b].y) <= ZASIEG_STACJI);
    ile.set(q.a, (ile.get(q.a) || 0) + 1); ile.set(q.b, (ile.get(q.b) || 0) + 1); out.push(i);
  }
  for (const [d, s] of suma) assert.ok(Math.abs(B[d].sumaMin - s) < 0.05, `suma minut domu ${d}: ${B[d].sumaMin} i ${s}`);
  for (const [s, n] of ile) { assert.equal(B[s].leci, n); assert.ok(n <= LOTY.miejsc); }
  return out;
}

test('loty: bez korka i z jedną stacją nikt nie lata; w korku latają ludzie z zasięgu obu stacji, najwyżej 250 na stację, i mają krótszy dojazd', () => {
  const g = miasto(), a = g.budowla('stacja-aut', ...g.domy); zabuduj(g, 480);
  g.korek(4); g.czas(30);
  assert.equal(lataja(g).length, 0, 'jedna stacja nic nie daje');
  assert.match(szczegolyBudynku(g.G, a).uwagi.join(' '), /potrzebna druga czynna stacja/);
  g.budowla('stacja-aut', ...g.fabryki); g.korek(1); g.czas(60);
  assert.equal(lataja(g).length, 0, 'po pustych ulicach autem jest szybciej');
  const praca = podsumowanie(g.G).pracujacy;
  g.korek(4); g.czas(60);
  const kto = lataja(g), { L, kot, siec } = g.G;
  assert.ok(kto.length > 100, `lata ${kto.length}`);
  assert.ok(kto.every((i) => L.min[i] < czasPrzejazdu(siec, kot[L.dom[i]], kot[L.praca[i]])));
  assert.ok(podsumowanie(g.G).pracujacy >= praca);
  assert.match(szczegolyBudynku(g.G, a).uwagi.join(' '), new RegExp(`Lata stąd do pracy albo z pracy ${kto.length} z 250 osób`));
});

test('loty: koniec korka albo brak prądu na stacji odsyła ludzi na ulicę, z prawdziwym czasem i bez utraty pracy', () => {
  const g = miasto(), a = g.budowla('stacja-aut', ...g.domy); zabuduj(g, 480); g.budowla('stacja-aut', ...g.fabryki);
  g.korek(4); g.czas(60); assert.ok(lataja(g).length > 100);
  g.korek(1); g.czas(60); assert.equal(lataja(g).length, 0, 'ulice puste');
  g.korek(4); g.czas(60); const kto = lataja(g), { L, kot, siec, B } = g.G, praca = kto.map((i) => L.praca[i]);
  assert.ok(kto.length > 100);
  const s = g.m.stan.budowle.find((b) => b.id === a); g.rob({ typ: 'usun', x: s.x, y: s.y }); g.czas(2);
  assert.equal(lataja(g).length, 0, 'stacji nie ma');
  kto.forEach((i, k) => { assert.equal(L.praca[i], praca[k]); assert.ok(Math.abs(L.min[i] - czasPrzejazdu(siec, kot[L.dom[i]], kot[L.praca[i]])) < 1e-3); });
  assert.ok(B.every((b) => !b || b.stacja < 0 || B[b.stacja].kl === 'stacja-aut'));
});

test('loty: wczytany zapis ma tych samych latających i te same czasy, zanim minie pierwsza sekunda', () => {
  const g = miasto(); g.budowla('stacja-aut', ...g.domy); zabuduj(g, 480); g.budowla('stacja-aut', ...g.fabryki);
  g.korek(4); g.czas(60);
  const kto = lataja(g), G = wczytajGospodarke(JSON.parse(JSON.stringify(zapiszGospodarke(g.G))));
  przygotujGospodarke(G, g.m, g.W);
  assert.ok(kto.length > 50, `lata ${kto.length}`);
  assert.deepEqual(lataja({ G }), kto);
  assert.ok(kto.every((i) => Math.abs(G.L.min[i] - g.G.L.min[i]) < 1e-6));
});

test('loty: pełna stacja nie bierze więcej niż 250 osób, reszta jedzie ulicą', () => {
  const g = miasto(); g.budowla('stacja-aut', ...g.domy); zabuduj(g, 720); g.budowla('stacja-aut', ...g.fabryki);
  g.korek(4); g.czas(90);
  const kto = lataja(g), { B, L } = g.G;
  let chetnych = 0; for (let i = 0; i < L.n; i++) if (L.praca[i] >= 0 && B[L.dom[i]].stacja >= 0 && B[L.praca[i]].stacja >= 0 && B[L.dom[i]].stacja !== B[L.praca[i]].stacja) chetnych++;
  assert.ok(chetnych > LOTY.miejsc, `z zasięgu obu stacji ${chetnych}`);
  assert.equal(kto.length, LOTY.miejsc);
});

test('podpowiedź stacji: zasięg pieszo, kto w nim jest i że potrzebna druga', () => {
  const g = zabuduj(miasto()), da = (p, G = g.G) => zapowiedzBudowli(g.m, 'stacja-aut', p[0], p[1], G).opis;
  assert.match(da(g.domy), /^bierze 300 kW · dla domów i firm do 400 m pieszo: mieszka [1-9]\d*, pracuje 0 · potrzebna druga stacja, najlepiej ponad kilometr stąd$/);
  g.budowla('stacja-aut', ...g.domy); g.czas(2);
  assert.match(da(g.fabryki), /mieszka 0, pracuje \d+$/, 'druga stacja jest daleko, więc bez ostrzeżenia');
  assert.match(da([g.domy[0] - 500, g.domy[1]]), /za blisko drugiej stacji \(500 m\), ulicą będzie szybciej$/);
});

test('sklep bez towaru: nie liczy się w zasięgu ani w obsłudze, załoga zostaje; po dostawie wraca', () => {
  const g = miasto(); g.rob({ typ: 'wylej', strefa: 'handlowa', x: g.E.x + 300, y: g.E.y - 40 }); zabuduj(g);
  const { B } = g.G, sklepy = B.filter((b) => b && b.typ === 'handlowa' && b.pracuje > 0), dom = B.filter((b) => b && b.m > 0).sort((a, b) => b.x - a.x)[0], sklep = dom.tSklep, obsluga = g.G.obsluga, praca = sklepy.reduce((s, b) => s + b.pracuje, 0);
  assert.ok(sklepy.length > 3 && sklep < 3);
  const zapas = new Map(sklepy.map((b) => [b.id, 0])); g.G.dostawy = { zapas, puste: new Set(zapas.keys()), wersja: 1 };
  const p = g.czas(20);
  assert.ok(dom.tSklep > sklep + 0.5, `do sklepu ${sklep} → ${dom.tSklep} min`); assert.ok(g.G.obsluga < obsluga);
  assert.ok(sklepy.reduce((s, b) => s + b.pracuje, 0) >= praca, 'nikt nie stracił pracy');
  assert.ok(p.uwagi.some((u) => /^Puste półki: \d+ z \d+ sklepów/.test(u)));
  assert.ok(szczegolyBudynku(g.G, sklepy[0].id).uwagi.includes('Puste półki, sklep czeka na dostawę.'));
  g.G.dostawy.puste.clear(); for (const k of zapas.keys()) zapas.set(k, 0.6);
  g.czas(10); assert.ok(dom.tSklep > sklep + 0.5, 'zmiana liczy się dopiero z nową wersją');
  g.G.dostawy.wersja++; g.czas(20);
  assert.equal(dom.tSklep, sklep); assert.ok(szczegolyBudynku(g.G, sklepy[0].id).uwagi.includes('Towaru na półkach: 60%.'));
});
