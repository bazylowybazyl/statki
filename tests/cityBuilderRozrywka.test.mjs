// City builder — ROZRYWKA (src/game/cityBuilder/rozrywka*.js): potrzeba wypoczynku, parki, wesołe miasteczko, imprezy, kasyna, hotele i
// goście, wyjazdy dla agentów, zapis, rozgrywka próbna. Miasto z prawdziwych poleceń, budynki od razu gotowe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { utworzMiasto, wykonaj, strefaMiasta, ramkaStrefy } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzWzrost, zastosujZmiany, budynkiPoziomu, poprzedniaStrefa } from '../src/game/cityBuilder/wzrostBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { BUDOWLE, RODZAJE_BUDOWLI, dopasujBudowle } from '../src/game/cityBuilder/budowleBudowy.js';
import { GOSPODARKA } from '../src/game/cityBuilder/gospodarkaLiczby.js';
import { utworzGospodarke as nowaGospodarka, krokGospodarki, podsumowanie, szczegolyBudynku, brakiPoziomu, zapiszGospodarke, wczytajGospodarke as wczytaj } from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { BUDZET, utworzBudzet, wartoscDrog, zapiszBudzet, wczytajBudzet } from '../src/game/cityBuilder/budzetBudowy.js';
import { krokBudzetu, bilansMiasta } from '../src/game/cityBuilder/podatkiBudzetu.js';
import { ROZRYWKA, MIEJSCA, IMPREZY, OKOLICA } from '../src/game/cityBuilder/rozrywkaLiczby.js';
import { odblokujRozrywke, stanMiejsca, potrzebaMiasta, mnoznikRozrywki, zapiszRozrywke, wczytajRozrywke, utworzRozrywke } from '../src/game/cityBuilder/rozrywkaMiasta.js';
import { wizyty, podroze, moznaWracac } from '../src/game/cityBuilder/rozrywkaPodroze.js';
import { przyjmijGosci } from '../src/game/cityBuilder/rozrywkaGoscie.js';
import { stanStadionu, terminy, ZAJETY } from '../src/game/cityBuilder/rozrywkaImprezy.js';
import { DOBA_S, chwilaGodziny, godzinaO, kiedyO, rytm } from '../src/game/cityBuilder/rozrywkaDoba.js';
import { DLUGI } from './helpers/dlugie.mjs';
import { danePanelu, opisZdarzenia, prognozaImprezy, zamowImpreze, odwolajImpreze, przeszkoda, ustawCene, ustawLimit } from '../src/game/cityBuilder/rozrywkaPanel.js';

const dla = (l) => l.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }));
// gra włącza rozrywkę, gdy jest gotowy choć jeden model parku; testy — zawsze
const wlacz = odblokujRozrywke, utworzGospodarke = () => wlacz(nowaGospodarka()), wczytajGospodarke = (d) => wlacz(wczytaj(d));
function miasto(konto = 5_000_000) {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 });
  const g = { m, W, G: utworzGospodarke(), B: utworzBudzet(konto), zd: [] };
  g.wylot = (b) => m.stan.wezly.find((q) => q.wylot === b);
  g.rob = (p) => {
    const przed = wartoscDrog(m.stan), r = wykonaj(m, p);
    assert.ok(r.ok, `${p.typ}: ${r.blad}`);
    g.B.konto -= Math.round(Math.max(0, wartoscDrog(m.stan) - przed));
    const { dodane, usuniete } = r.zmiany.strefy;
    zastosujZmiany(W, { usuniete, dodane: dodane.map((k) => {
      const w = strefaMiasta(m, k), pop = poprzedniaStrefa(W, usuniete, w.strefa.typ, ramkaStrefy(w.strefa));
      return { klucz: k, typ: w.strefa.typ, budynki: dla(budynkiPoziomu(m, k, 1)), sufit: w.strefa.poziom, gotowa: !pop, z: pop ? pop.klucz : null };
    }) });
  };
  g.budowla = (rodzaj, x, y) => {
    const q = dopasujBudowle(m.stan, rodzaj, x, y);
    assert.ok(q, `miejsce na ${rodzaj}`);
    g.rob({ typ: 'budowla', rodzaj, x: q.x, y: q.y, obrot: q.obrot });
    return m.stan.budowle.at(-1).id;
  };
  g.czas = (s, dt = 1) => { for (let i = 0; i < Math.round(s / dt); i++) { krokGospodarki(g.G, dt, m, W, g.zd); krokBudzetu(g.B, dt, g.G, m.stan, g.zd); } return podsumowanie(g.G); };
  g.dom = (f = () => true) => g.G.B.find((b) => b && b.m > 0 && b.mieszka > 0 && f(b));
  g.domy = () => g.G.B.filter((b) => b && b.m > 0 && b.mieszka > 0);
  g.id = (id) => g.G.B[g.G.mapa.get(id)];
  return g;
}
function droga(g, b, L, strefy = {}, klasa = 'ulica') {
  const w = g.wylot(b), d = { E: [1, 0], W: [-1, 0], N: [0, 1], S: [0, -1] }[b];
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[w.x, w.y], [w.x + d[0] * L, w.y + d[1] * L]], klasa });
  for (const [typ, s] of Object.entries(strefy)) g.rob({ typ: 'wylej', strefa: typ, x: w.x + d[0] * 300 - d[1] * 40 * s, y: w.y + d[1] * 300 + d[0] * 40 * s });
  return w;
}
let wzor = null;
/** Miasto z pracą, sklepami, mediami i usługami, ok. 3,5 tys. ludzi. Buduje się raz; każdy test dostaje świeże polecenia na tym samym zapisie. */
function pelne() {
  const g = miasto(), E = droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }, 'aleja'), Z = droga(g, 'W', 1400, { przemyslowa: -1 }, 'aleja'), N = droga(g, 'N', 1200, { mieszkaniowa: 1 }, 'aleja');
  g.budowla('elektrownia', Z.x - 300, Z.y + 100); g.budowla('stacja-mediow', Z.x - 120, Z.y + 70); g.budowla('stacja-mediow', Z.x - 180, Z.y + 70);
  g.budowla('komisariat', Z.x - 500, Z.y + 70); g.budowla('straz-pozarna', Z.x - 600, Z.y + 70); g.budowla('szpital', Z.x - 720, Z.y + 90);
  if (!wzor) { g.czas(900); wzor = JSON.stringify({ g: zapiszGospodarke(g.G), b: zapiszBudzet(g.B) }); }
  const w = JSON.parse(wzor);
  g.G = wczytajGospodarke(w.g); g.B = wczytajBudzet(w.b); g.czas(1);
  return Object.assign(g, { E, Z, N });
}
/** Budowla bez drogi, czyli bez prądu i wody. */
const odetnij = (g, id) => { const i = g.G.mapa.get(id); g.G.kot[i] = null; g.G.wersjaZabudowy++; g.G.B[i].tPrad = g.G.B[i].tWoda = -1; };
const punkt = (g, b, klucz) => szczegolyBudynku(g.G, b.id).punkty.find((p) => p.klucz === klucz);
/** Szczere „gdyby nic się nie zmieniło”: ten sam zapis bez dodatków. */
const kopia = (g) => { const k = { ...g, G: wczytajGospodarke(JSON.parse(JSON.stringify(zapiszGospodarke(g.G)))), B: wczytajBudzet(zapiszBudzet(g.B)), zd: [] }; k.czas = (s) => { for (let i = 0; i < s; i++) { krokGospodarki(k.G, 1, g.m, g.W, k.zd); krokBudzetu(k.B, 1, k.G, g.m.stan, k.zd); } return podsumowanie(k.G); }; return k; };
const Im = ROZRYWKA.imprezy;
/** Czas do startu pierwszej imprezy i do jej rozliczenia. */
const doStartu = (g) => g.G.rozrywka.imprezy[0].start - g.G.czas;
const zamowienie = (g, stadion, klucz, wiecej = {}) => ({ stadion, klucz, start: terminy(g.G, stadion, klucz).find((t) => !t.zajety)?.start, bilet: IMPREZY[klucz].bilet, reklama: 0, ...wiecej });

test('katalog: działki z oczek 26 m, komplet wpisów, tylko miejsca z modelem w pasku budowy', () => {
  assert.equal(ROZRYWKA.miesiac, BUDZET.miesiacS); assert.equal(ROZRYWKA.miesiac % ROZRYWKA.tydzien, 0);
  for (const [r, d] of Object.entries(MIEJSCA)) {
    assert.equal(d.dl % 26, 0, r); assert.equal(d.gl % 26, 0, r);
    assert.ok(BUDOWLE[r].koszt > 0 && BUDOWLE[r].utrzymanie > 0 && GOSPODARKA.budowle[r].praca >= 0, r);
    assert.equal(RODZAJE_BUDOWLI.includes(r), !BUDOWLE[r].czeka, r);
    if (!BUDOWLE[r].czeka) for (const m of BUDOWLE[r].modele || [BUDOWLE[r].model]) assert.ok(existsSync(new URL(`../dema/budynki-miasta/tn2/${m}.glb`, import.meta.url)), `${r}: ${m}`);
  }
  const { dzien, wieczor } = ROZRYWKA.imprezy.godziny; assert.ok(ZAJETY <= Math.min(wieczor - dzien, 24 - wieczor + dzien) / 24 * DOBA_S, 'stadion mieści imprezę w dzień i wieczorem tej samej doby');
  const klasy = Object.values(MIEJSCA).filter((d) => d.typ === 'stadion').map((d) => d.klasa);
  for (const [k, e] of Object.entries(IMPREZY)) { assert.ok(klasy.includes(e.klasa), k); assert.ok(e.tygodni >= 1 && e.tygodni * ROZRYWKA.tydzien + ROZRYWKA.imprezy.zjazd < DOBA_S / 2, k); }
});

test('potrzeba rośnie z miastem i poziomem domu; pierwsze domy niczego nie oczekują', () => {
  assert.equal(potrzebaMiasta(500), 0); assert.equal(potrzebaMiasta(1000), 0);
  assert.ok(potrzebaMiasta(2000) > 0.2 && potrzebaMiasta(6000) === 1 && potrzebaMiasta(1e6) === ROZRYWKA.potrzeba.max);
  const g = miasto(); droga(g, 'E', 520, { mieszkaniowa: 1 }); g.czas(60);
  assert.equal(punkt(g, g.dom(), 'wypoczynek'), undefined, 'w małej kolonii bez punktów');
  const h = pelne(), b = h.dom(), p = punkt(h, b, 'wypoczynek');
  assert.ok(p.pkt < -5, `${p.pkt}`); assert.match(p.opis, /brak parku w zasięgu spaceru/);
  const n1 = b.roz.potrzeba; b.poziom = 3; krokGospodarki(h.G, 1, h.m, null);
  assert.ok(n1 > 0);
  assert.ok(ROZRYWKA.potrzeba.poziomy.every((v, i, t) => !i || v > t[i - 1]));
});

test('park: domy w zasięgu spaceru są zadowolone i mówią dlaczego, dalsze nie; drugi taki sam park nic nie dokłada, inny trochę', () => {
  const g = pelne(), { E, N } = g;
  const id = g.budowla('park-sredni', E.x + 420, E.y - 80); g.czas(3);
  const park = g.id(id);
  const odl = (b) => Math.hypot(b.x - park.x, b.y - park.y), blisko = g.domy().sort((a, b) => odl(a) - odl(b))[0], daleko = g.domy().sort((a, b) => odl(b) - odl(a))[0];
  assert.equal(blisko.roz.park.b, park); assert.match(szczegolyBudynku(g.G, blisko.id).punkty.map((q) => q.opis).join('|'), /park \d+ min stąd|jest tylko park/);
  assert.equal(daleko.roz.park, null); assert.match(punkt(g, daleko, 'wypoczynek').opis, /brak parku/);
  assert.ok(blisko.roz.p[0] > daleko.roz.p[0] + 4);
  const jeden = blisko.roz.ma;
  g.budowla('park-sredni', E.x + 560, E.y - 80); g.czas(3);
  // dwa takie same: mija tłok, ale dom nie dostaje więcej, niż daje jeden luźny park
  const dwa = blisko.roz.ma;
  assert.ok(dwa >= jeden - 0.01 && dwa <= MIEJSCA['park-sredni'].sila + 1e-9, `${jeden} → ${dwa}`);
  g.budowla('park-maly', E.x + 330, E.y - 80); g.czas(3);
  assert.ok(blisko.roz.ma > dwa + 0.02 && blisko.roz.ma < dwa * 1.6, `inny park: ${dwa} → ${blisko.roz.ma}`);
  // skwer dla całej dzielnicy jest za mały
  const h = pelne(); const s = h.budowla('park-maly', N.x - 80, N.y + 500); h.czas(3);
  const m = h.G.rozrywka.miejsca.find((q) => q.b.id === s);
  assert.ok(m.chetnych > 0);
  if (m.przyjmuje < 0.7) assert.match(punkt(h, h.dom((b) => b.roz.park === m), 'wypoczynek').opis, /zatłoczony/);
  assert.ok(MIEJSCA['park-duzy'].min > MIEJSCA['park-sredni'].min && MIEJSCA['park-sredni'].min > MIEJSCA['park-maly'].min);
});

test('wesołe miasteczko: bilety z całego miasta, cena zmienia ochotę, hałas tylko dla sąsiadów, bez prądu nie działa', () => {
  const g = pelne(), { N } = g, id = g.budowla('wesole-miasteczko', N.x - 120, N.y + 1050);
  g.czas(30);
  const R = g.G.rozrywka, m = R.miejsca.find((q) => q.b.id === id), kr = R.tempo.miasteczko, gosci = m.chetnych;
  assert.ok(kr > 1000, `bilety ${kr}`);
  assert.ok(bilansMiasta(g.G, g.m.stan).przychod.some(([n, v]) => /wesołego/.test(n) && v > 0));
  const glosno = g.domy().filter((b) => b.roz.p[2] < 0);
  assert.ok(glosno.length > 0 && glosno.length < g.domy().length / 2); assert.match(punkt(g, glosno.sort((a, b) => a.roz.p[2] - b.roz.p[2])[0], 'halasRozrywki').opis, /wesołe miasteczko/);
  ustawCene(g.G, 10); g.czas(1);
  assert.ok(m.chetnych < gosci * 0.5, 'za drogo'); ustawCene(g.G, 99); assert.equal(R.cena, MIEJSCA['wesole-miasteczko'].cena.max);
  ustawCene(g.G, 5); g.czas(1);
  const s = stanMiejsca(g.G, id); assert.ok(s.dziala && s.pelne > 0.05 && s.pelne <= 1, JSON.stringify(s)); assert.equal(stanMiejsca(g.G, 'nie-ma'), null);
  odetnij(g, id); g.czas(2); assert.deepEqual(stanMiejsca(g.G, id), { dziala: false, pelne: 0 });
  assert.equal(m.dziala, false); assert.equal(R.tempo.miasteczko, 0);
});

test('impreza: koszt z góry, prąd w trakcie, bilety na konto, radość i renoma, które mijają; wynik mieści się w prognozie', () => {
  const g = pelne(), { Z } = g, id = g.budowla('stadion-maly', Z.x - 1100, Z.y + 80), R = g.G.rozrywka;
  assert.equal(przeszkoda(g.G, { stadion: 'nie-ma', klucz: 'mecz', start: 99, bilet: 6, reklama: 0 }), 'Najpierw zbuduj stadion.');
  g.czas(5);
  const z = zamowienie(g, id, 'koncert'), p = prognozaImprezy(g.G, z), konto = g.B.konto;
  assert.ok(p.widzow > 200 && p.widzow <= MIEJSCA['stadion-maly'].miejsc && p.czynniki.length === 6 && p.od.widzow < p.widzow && p.widzow < p.do.widzow);
  assert.match(przeszkoda(g.G, { ...z, klucz: 'gala' }), /duży stadion/); assert.match(przeszkoda(g.G, { ...z, start: z.start - DOBA_S }), /Za wcześnie/); assert.match(przeszkoda(g.G, { ...z, start: z.start + 300 }), /O tej godzinie/); assert.match(przeszkoda(g.G, { ...z, start: z.start + 5 * DOBA_S }), /Za daleki/); assert.match(przeszkoda(g.G, z, 10), /Brakuje/);
  const r = zamowImpreze(g.G, g.B, z);
  assert.ok(r.ok); assert.equal(g.B.konto, konto - IMPREZY.koncert.koszt); assert.match(przeszkoda(g.G, z), /zajęty/); assert.equal(przeszkoda(g.G, { ...z, start: z.start + DOBA_S }), null);
  assert.equal(Math.round(godzinaO(g.G, z.start)), Im.godziny.wieczor); assert.equal(terminy(g.G, id, 'koncert').length, 3); assert.ok(terminy(g.G, id, 'mecz').some((t) => /13:00/.test(t.nazwa) && !t.zajety), 'mecz także w dzień');
  assert.equal(zamowImpreze(g.G, g.B, z).ok, false);
  const bez = kopia(g); bez.G.rozrywka.imprezy = [];
  // trzy etapy: scena (sygnał do dachu) od otwarcia bram, trybuny pełne na start, puste przed zamknięciem
  const obraz = () => stanStadionu(g.G, id), czekaj = (s) => { bez.czas(s); return g.czas(s); }, prad = g.czas(1).prad.zuzycie; bez.czas(1);
  assert.deepEqual([obraz().etap, obraz().wydarzenie], ['pusty', 0]);
  czekaj(doStartu(g) - Im.zjazd + 1); assert.deepEqual([obraz().etap, obraz().wydarzenie, obraz().zapelnienie], ['zjazd', IMPREZY.koncert.wydarzenie, 0]);
  const pol = czekaj(Im.zjazd - 75) && obraz().zapelnienie; assert.ok(pol > 0.2 && pol < 0.9 * obraz().frekwencja, `${pol}`);
  czekaj(76); assert.equal(obraz().etap, 'wydarzenie'); assert.equal(obraz().zapelnienie, obraz().frekwencja); czekaj(8);
  assert.ok(podsumowanie(g.G).prad.zuzycie > prad + IMPREZY.koncert.prad * 0.8, 'światła stadionu');
  czekaj(Im.trwa - 20); assert.ok(obraz().postep > 0.9 && !g.zd.some((q) => q.stan === 'koniec'), 'jeszcze gra'); czekaj(15);
  assert.equal(obraz().etap, 'rozjazd'); czekaj(Im.wyjscie); assert.ok(obraz().zapelnienie < 0.01 && obraz().wydarzenie > 0); czekaj(Im.rozjazd - Im.wyjscie); assert.equal(obraz().etap, 'pusty');
  const k = g.zd.find((q) => q.typ === 'impreza' && q.stan === 'koniec');
  assert.ok(k.widzow >= p.od.widzow * 0.95 && k.widzow <= p.do.widzow * 1.05, `${k.widzow} w ${p.od.widzow}–${p.do.widzow}`);
  assert.ok(k.wplyw === k.widzow * z.bilet && k.widzow > 200);
  assert.ok(g.B.konto - bez.B.konto > k.wplyw * 0.9, 'bilety na koncie');
  assert.ok(k.frekwencja > 0.5 && g.G.renoma > bez.G.renoma + 1, `renoma ${g.G.renoma} > ${bez.G.renoma}`);
  assert.match(punkt(g, g.dom(), 'impreza').opis, /koncert: było świetnie/);
  g.czas(2600); bez.czas(2600);
  assert.ok(!punkt(g, g.dom(), 'impreza'), 'radość mija');
  assert.equal(g.zd.filter((q) => q.typ === 'miesiac').length > 0, true);
});

test('mało widzów to tylko strata pieniędzy: drogo, bez policji, słaba renoma, bez hotelu — nigdy minus do renomy ani nastroju', () => {
  const g = pelne(), { N } = g, komisariat = g.G.B.find((b) => b && b.kl === 'komisariat');
  g.rob({ typ: 'usun', x: komisariat.x, y: komisariat.y });
  const id = g.budowla('stadion-maly', N.x - 90, N.y + 1000); g.czas(5);
  const dobra = prognozaImprezy(g.G, zamowienie(g, id, 'mecz')); g.G.renoma = 5;
  const z = zamowienie(g, id, 'mecz', { bilet: 54 }), p = prognozaImprezy(g.G, z), czynnik = (k) => p.czynniki.find((s) => s.klucz === k);
  assert.ok(p.widzow < dobra.widzow / 3 && p.zysk < 0 && p.ocena === 'slaba', JSON.stringify([p.widzow, dobra.widzow]));
  assert.match(czynnik('cena').opis, /za drogo/); assert.match(czynnik('policja').opis, /komisariatu/); assert.match(czynnik('renoma').opis, /renomę 30/); assert.match(czynnik('noclegi').opis, /0 z 40/);
  assert.ok(p.renoma >= 0 && p.radosc >= 0);
  zamowImpreze(g.G, g.B, z); g.czas(doStartu(g) + Im.trwa + 2);
  const k = g.zd.find((q) => q.typ === 'impreza' && q.stan === 'koniec');
  assert.ok(k.ocena === 'slaba' && k.powody.length > 0 && k.wplyw < k.koszt && k.renoma >= 0 && k.radosc >= 0, JSON.stringify(k));
  assert.ok(g.domy().every((b) => b.roz.p[1] >= 0), 'nikt nie jest zły za puste trybuny');
});

test('przerwa bez prądu: ostrzeżenie z odliczaniem, krótka do przetrwania, długa kończy imprezę stratą i gorszym nastrojem', () => {
  const g = pelne(), id = g.budowla('stadion-maly', g.Z.x - 1100, g.Z.y + 80); g.czas(5);
  const R = g.G.rozrywka, nr = g.G.mapa.get(id), kot = g.G.kot[nr], wlacz2 = () => { g.G.kot[nr] = kot; g.G.wersjaZabudowy++; }, stany = () => g.zd.filter((q) => q.typ === 'impreza').map((q) => q.stan);
  zamowImpreze(g.G, g.B, zamowienie(g, id, 'mecz')); g.czas(doStartu(g) + 5);
  const koniec = R.imprezy[0].koniec; odetnij(g, id); g.czas(6);
  assert.deepEqual(stany(), ['zjazd', 'start', 'zagrozona']); assert.equal(stanStadionu(g.G, id).stoi, true);
  assert.ok(podsumowanie(g.G).uwagi.some((u) => /Stadion nie ma prądu. Mecz ligi kolonii: impreza zostanie przerwana za \d+ s/.test(u)), podsumowanie(g.G).uwagi.join('|'));
  assert.ok(danePanelu(g.G, g.B).plan[0].przerwaZa < ROZRYWKA.imprezy.przerwa);
  wlacz2(); g.czas(2); assert.equal(stany().at(-1), 'wznowiona'); assert.ok(R.imprezy[0].koniec > koniec, 'przedłuża się o przerwę');
  assert.ok(!moznaWracac(g.G, R.imprezy[0].nr, koniec, g.G.czas)); g.czas(Im.trwa); const k = g.zd.filter((q) => q.stan === 'koniec').at(-1); assert.ok(k.ocena !== 'przerwana' && k.wplyw > 0 && k.renoma >= 0);
  // długa przerwa (bez dobrych wspomnień po poprzedniej)
  g.czas(Im.rozjazd); R.wspomnienia = [];
  zamowImpreze(g.G, g.B, zamowienie(g, id, 'koncert')); g.czas(doStartu(g) - 60); const budynkow = g.m.stan.budynki.length;
  const nr2 = R.imprezy[0].nr, w = R.imprezy[0]; odetnij(g, id); g.czas(Im.przerwa + 3);
  const p = g.zd.filter((q) => q.stan === 'koniec').at(-1);
  assert.ok(p.ocena === 'przerwana' && p.wplyw === 0 && p.renoma <= -1 && p.radosc < 0, JSON.stringify(p)); assert.match(p.powody[0], /nie miał prądu przez 30 s/); assert.equal(w.stan, 'rozjazd'); assert.ok(moznaWracac(g.G, nr2, w.plan + 20, w.koniec + 20) && !moznaWracac(g.G, nr2, w.plan + 20, w.koniec + 5), 'przerwana: wracają wcześniej');
  for (const q of g.zd.filter((q) => q.typ === 'impreza')) assert.doesNotMatch(opisZdarzenia(q), /undefined|NaN/);
  wlacz2(); g.czas(3); assert.match(punkt(g, g.dom((b) => b.roz.p[1] < -0.5), 'impreza').opis, /koncert: przerwana/);
  assert.equal(g.m.stan.budynki.length, budynkow); g.czas(1500); assert.ok(g.domy().every((b) => b.roz.p[1] > -0.5), 'zły nastrój mija');
});

test('stadion galaktyczny: ma prąd, widzowie dojeżdżają, mistrzostwa dochodzą do końca; w małym mieście to strata pieniędzy, nie renomy', () => {
  const g = pelne(), { Z, G } = g; g.B.konto += 5e6;
  const id = g.budowla('stadion-galaktyczny', Z.x - 1100, Z.y + 200); g.czas(40); assert.ok(g.id(id).prad && g.id(id).woda);
  const z = zamowienie(g, id, 'mistrzostwa'), p = prognozaImprezy(G, z); assert.ok(p.widzow > 200 && !p.bezPradu && p.zysk < 0, `${p.widzow} widzów, zysk ${p.zysk}, bez prądu ${p.bezPradu}`);
  assert.ok(zamowImpreze(G, g.B, z).ok); const etapy = new Set(); for (let i = 0; i < 4000 && G.rozrywka.imprezy.length; i++) { g.czas(1); etapy.add(stanStadionu(G, id).etap); }
  const h = G.rozrywka.historia.at(-1); assert.deepEqual([...etapy], ['pusty', 'zjazd', 'wydarzenie', 'rozjazd']); assert.ok(h.widzow > 200 && h.ocena !== 'przerwana' && h.renoma >= 0 && h.radosc > 0, JSON.stringify(h));
});

test('odwołanie oddaje połowę, zburzony stadion odwołuje imprezę sam', () => {
  const g = pelne(), id = g.budowla('stadion-maly', g.Z.x - 1100, g.Z.y + 80); g.czas(5);
  const konto = g.B.konto, r = zamowImpreze(g.G, g.B, zamowienie(g, id, 'mecz'));
  assert.equal(odwolajImpreze(g.G, g.B, r.nr), IMPREZY.mecz.koszt / 2); assert.equal(g.B.konto, konto - IMPREZY.mecz.koszt / 2); assert.equal(odwolajImpreze(g.G, g.B, r.nr), 0);
  zamowImpreze(g.G, g.B, zamowienie(g, id, 'mecz'));
  const s = g.id(id); g.rob({ typ: 'usun', x: s.x, y: s.y }); g.czas(3);
  const h = g.G.rozrywka.historia.at(-1); assert.equal(h.ocena, 'odwolana'); assert.ok(h.renoma === 0 && h.wplyw === IMPREZY.mecz.koszt / 2, 'zburzony stadion: jak odwołanie');
});

test('wąska droga do stadionu: tłum stoi w korku, widzów jest mniej, a domy przy drodze się skarżą', () => {
  const wynik = (klasa) => {
    const g = pelne(), { Z } = g; g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[Z.x - 1400, Z.y], [Z.x - 1400, Z.y + 500]], klasa });
    const id = g.budowla('stadion-maly', Z.x - 1500, Z.y + 350); g.czas(5);
    const z = zamowienie(g, id, 'koncert', { bilet: 3, reklama: 2 });
    const p = prognozaImprezy(g.G, z); return { g, p, z };
  };
  const waska = wynik('dojazd'), szeroka = wynik('aleja');
  assert.ok(waska.p.korek > 1 && szeroka.p.korek < waska.p.korek / 2, `${waska.p.korek} / ${szeroka.p.korek}`);
  assert.ok(waska.p.widzow < szeroka.p.widzow * 0.95 && waska.p.zysk < szeroka.p.zysk);
  assert.match(waska.p.czynniki.find((s) => s.klucz === 'dojazd').opis, /poszerz drogi/);
  zamowImpreze(waska.g.G, waska.g.B, waska.z); waska.g.czas(doStartu(waska.g) - 60);
  assert.match(punkt(waska.g, waska.g.domy().sort((a, b) => a.roz.p[3] - b.roz.p[3])[0], 'korek').opis, /korki przez imprezę/);
});

test('kasyna miejskie: każde następne zarabia mniej, a długi i przestępczość rosną; policja i limit stawek pomagają', DLUGI, () => {
  const g = pelne(), { E, N, Z } = g, R = g.G.rozrywka, miejsca = [[N.x - 60, N.y + 300], [N.x - 60, N.y + 550], [N.x - 60, N.y + 800], [E.x + 1000, E.y - 60]];
  const kr = [], dlug = [], prz = [];
  for (const [x, y] of miejsca) { g.budowla('kasyno-miejskie', x, y); g.czas(400); kr.push(R.tempo.kasyna / R.wg.kasyna.length); dlug.push(R.dlug); prz.push(R.srednie.przestepczosc); }
  const opis = JSON.stringify([kr, dlug, prz].map((t) => t.map((v) => +v.toFixed(2))));
  assert.ok(R.wg.kasyna.length === 4 && kr[3] < kr[0] * 0.75, `na jedno kasyno ${opis}`);
  assert.ok(dlug[0] < 0.3 && dlug[3] > 0.45 && prz[3] > prz[0] * 3 && prz[3] > 0.15, opis);
  assert.match(punkt(g, g.domy().sort((a, c) => a.roz.p[4] - c.roz.p[4])[0], 'przestepczosc').opis, /przestępczość przez kasyna/); assert.match(punkt(g, g.dom((q) => q.roz.p[5] < -1), 'dlugi').opis, /długi/);
  const bez = { kr: R.tempo.kasyna, prz: R.srednie.przestepczosc };
  ustawLimit(g.G, true); g.czas(2);
  assert.ok(R.tempo.kasyna < bez.kr * 0.75 && R.srednie.przestepczosc < bez.prz);
  // bez komisariatu: kradzieże i więcej przestępstw
  const h = pelne(), k = h.G.B.find((q) => q && q.kl === 'komisariat'), id = h.budowla('kasyno-miejskie', Z.x - 900, Z.y + 80); h.czas(300);
  const zPolicja = h.G.rozrywka.srednie.przestepczosc, m = h.G.rozrywka.wg.kasyna[0]; assert.equal(m.chroni, 1);
  h.rob({ typ: 'usun', x: k.x, y: k.y }); h.czas(5);
  assert.equal(m.chroni, 0); assert.ok(h.G.rozrywka.srednie.przestepczosc > zPolicja * 1.5);
  assert.match(szczegolyBudynku(h.G, id).uwagi.join(' '), /(Zarabia|Traci) \d+ kr na miesiąc: brak komisariatu w pobliżu/);
});

test('cztery rodzaje kasyn: małe dla sąsiadów i długów, luksusowe dopiero z renomą i luksusowym hotelem; przy każdym zysk i powód', DLUGI, () => {
  const sam = (rodzaj, x, y) => { const g = pelne(); g.budowla(rodzaj, x(g), y(g)); g.czas(500); return { g, R: g.G.rozrywka, m: g.G.rozrywka.wg.kasyna[0] }; };
  const przyDomach = [(g) => g.N.x - 60, (g) => g.N.y + 500], male = sam('kasyno-male', ...przyDomach), lodzik = sam('kasyno-lodzik', ...przyDomach), miejskie = sam('kasyno-miejskie', ...przyDomach);
  const naGracza = (q) => q.R.dlug / (q.m.wplyw / q.m.b.p), zasieg = (q) => q.g.domy().filter((b) => b.roz.kasyno > 0).length;
  assert.ok(zasieg(male) < zasieg(miejskie), 'małe działa tylko w okolicy'); assert.ok(male.g.domy().some((b) => b.roz.gra > 0.9) && miejskie.g.domy().every((b) => b.roz.gra < 0.9), 'małe najmocniej zadłuża sąsiadów');
  assert.ok(naGracza(male) > 0 && miejskie.m.goscie > male.m.goscie && miejskie.m.b.p > male.m.b.p);
  // „Łodzik”: droższy od małego, mało zadłuża, a gość hotelu woli go od małego
  const M4 = MIEJSCA; assert.ok(M4['kasyno-male'].koszt < M4['kasyno-lodzik'].koszt && M4['kasyno-lodzik'].koszt < M4['kasyno-luksusowe'].koszt); assert.ok(lodzik.R.dlug < male.R.dlug / 4 && lodzik.m.zysk > 0);
  const oba = pelne(); oba.budowla('kasyno-male', oba.N.x - 60, oba.N.y + 300); oba.budowla('kasyno-lodzik', oba.N.x - 60, oba.N.y + 420); oba.budowla('hotel-miejski', oba.N.x - 65, oba.N.y + 700); oba.czas(200);
  { const kto = (r) => oba.G.rozrywka.wg.kasyna.find((q) => q.b.kl === r); assert.ok(kto('kasyno-lodzik').goscie > 3 * kto('kasyno-male').goscie, 'goście hoteli'); }
  const lx = pelne(), R = lx.G.rozrywka; lx.budowla('kasyno-luksusowe', lx.N.x - 70, lx.N.y + 500); lx.czas(200);
  const m = R.wg.kasyna[0], bezHotelu = m.wplyw, powod = () => szczegolyBudynku(lx.G, m.b.id).uwagi.join(' ');
  assert.ok(m.zysk < 0); assert.match(powod(), /^Traci .*brak luksusowego hotelu w pobliżu/);
  lx.budowla('hotel-luksusowy', lx.N.x - 70, lx.N.y + 700); lx.czas(200);
  assert.ok(m.wplyw > bezHotelu * 3 && m.zysk > 0, `${bezHotelu} → ${m.wplyw}`); assert.match(powod(), /^Zarabia .*głównie przyjezdni/);
  assert.ok(R.dlug < 0.1, 'mieszkańców prawie nie zadłuża');
  lx.G.renoma = 40; krokGospodarki(lx.G, 1, lx.m, lx.W); assert.match(powod(), /przy renomie od 70/);
  const lista = danePanelu(lx.G, lx.B).miejsca.kasyna.lista; assert.ok(lista.length === 1 && lista[0].powod && Number.isFinite(lista[0].zysk));
});

test('patrycjusze chcą luksusu, grają tylko w luksusowym kasynie i nie liczą hałasu dwa razy; roboty nie potrzebują niczego', () => {
  const g = pelne(), { G, N } = g, R = G.rozrywka, b = g.domy().filter((q) => q.klucz && Math.abs(q.x - N.x) < 200 && q.y > N.y + 450 && q.y < N.y + 700)[0];
  b.grupa = 'patrycjusze'; b.m0 = b.m; g.czas(2);                               // rezydencja na chwilę: upada dopiero po minucie w tanim miejscu
  const p0 = punkt(g, b, 'wypoczynek'); assert.ok(p0.pkt < -8, `${p0.pkt}`); assert.match(p0.opis, /brak dużego parku/);
  const potrzeba = b.roz.potrzeba; G.sumy.ludnosc = 500; krokGospodarki(G, 0.2, g.m, g.W); assert.equal(b.roz.potrzeba, potrzeba, 'nie zależy od wielkości miasta');
  // małe i miejskie kasyno ich nie obchodzi, luksusowe tak
  const jada = () => { let n = 0, inne = 0; wizyty(G, (i, m, osob, min, poCo) => { if (G.B[i] === b && poCo === 'kasyno') { if (m.d.luksus) n += osob; else inne += osob; } }); return [n, inne]; };
  g.budowla('kasyno-male', N.x - 60, N.y + 300); g.czas(5); assert.deepEqual(jada(), [0, 0]);
  g.budowla('kasyno-luksusowe', N.x - 70, N.y + 850); g.czas(5); const [n, inne] = jada(); assert.ok(n > b.mieszka && inne === 0);
  assert.equal(b.roz.p[5], 0, 'bez długów');
  g.budowla('park-duzy', N.x - 120, N.y + 560); g.czas(3); b.tanio = 0;
  const p1 = b.roz.p[0]; assert.ok(p1 > p0.pkt + 8, `${p0.pkt} → ${p1}`);
  R.wspomnienia.push({ klucz: 'gala', stadion: 'x', czas: G.czas, moc: 1, rozmach: 0.95 }); g.czas(2); assert.ok(b.roz.p[0] >= p1); assert.match(punkt(g, b, 'wypoczynek').opis, /na ich poziomie/);
  // hałas wesołego miasteczka: sąsiad liczy go sam, patrycjusz — w wartości miejsca
  g.budowla('wesole-miasteczko', N.x + 130, N.y + 1050); g.czas(3); const obok = g.domy().filter((q) => q.roz && q.roz.p[2] < -1)[0]; assert.ok(obok);
  obok.grupa = 'patrycjusze'; g.czas(1); assert.equal(obok.roz.p[2], 0); assert.equal(OKOLICA['wesole-miasteczko'].skladnik, 'halas');
  for (const [r, d] of Object.entries(MIEJSCA)) assert.equal(!!OKOLICA[r], d.typ !== 'hotel', r);
  // roboty to liczniki, nie mieszkańcy: potrzeba ta sama
  G.sumy.ludnosc = G.L.n; const przed = R.potrzebaMiasta; G.grupy.roboty = 5000; krokGospodarki(G, 1, g.m, g.W); assert.ok(Math.abs(R.potrzebaMiasta - przed) < 0.1);
});

test('potrzeba nie przekracza tego, co można postawić: same parki wystarczą, dopóki nie ma nic innego', () => {
  const g = pelne(), R = g.G.rozrywka; g.G.sumy.ludnosc = 20000;
  g.G.rozrywkaCzynna = true; const swieze = utworzRozrywke();
  assert.ok(swieze.strop === (RODZAJE_BUDOWLI.some((r) => MIEJSCA[r]?.typ === 'park') ? Math.min(swieze.strop, 1.5) : Infinity));
  R.strop = 0.5; R.dostepne = { park: true, miasteczko: false, stadion: false, kasyno: false }; g.czas(2);
  assert.ok(g.domy().every((b) => b.roz.potrzeba <= 0.5));
  R.brak = 0.7; const u = podsumowanie(g.G).uwagi.join(' '); assert.match(u, /brakuje parków/); assert.doesNotMatch(u, /miasteczka|imprez/);
});

test('hotel: łóżka dla załóg, ekip i osadników bez domu; turysta wejdzie tą samą drogą', () => {
  const g = pelne(), { G } = g; const id = g.budowla('hotel-tani', g.Z.x - 420, g.Z.y + 60); g.czas(100);
  const R = G.rozrywka, h = R.wg.hotele[0];
  assert.ok(R.goscie.some((p) => p.rodzaj === 'zaloga' && p.gdzie === G.mapa.get(id)), 'załoga w hotelu'); assert.ok(R.tempo.hotele > 0);
  const wolne = R.lozka.razem - R.lozka.goscie, n = R.goscie.length, wHotelu = przyjmijGosci(G, { rodzaj: 'turysta', skad: 'Mars', osob: wolne + 30, naS: 50, kr: 40 });
  assert.equal(wHotelu, wolne); assert.equal(R.goscie.length, n + 2, 'reszta śpi na statku'); assert.ok(R.goscie.at(-1).gdzie === 0 && R.goscie.at(-1).osob === 30);
  assert.equal(danePanelu(G, g.B).goscie.find(([k]) => k === 'turyści')[1], wolne + 30);
  g.czas(55); assert.ok(!R.goscie.some((p) => p.rodzaj === 'turysta'), 'odlecieli');
  assert.ok(h.zajete <= MIEJSCA['hotel-tani'].lozek);
  przyjmijGosci(G, { rodzaj: 'ekipa', osob: 60, naS: 20, impreza: 1 }); assert.equal(R.goscie.filter((p) => p.rodzaj === 'ekipa' && p.gdzie).reduce((s, p) => s + p.osob, 0), 60, 'ekipa ma pierwszeństwo przed załogami');
  // osadnicy: miasto bez wolnych mieszkań przyjmuje tylu, ile jest wolnych łóżek
  for (const b of G.B) if (b && b.m > 0) b.m = b.mieszka;
  G.L.n = Math.min(G.L.n, 100000); const p = podsumowanie(G);
  assert.ok(p.statek.przyleci > 0 && p.statek.przyleci <= MIEJSCA['hotel-tani'].lozek, `przyleci ${p.statek.przyleci}`);
});

test('wyjazdy dla agentów: te same strumienie co w wyniku, powtarzalne, z powrotem; widzowie jadą na stadion', () => {
  const g = pelne(), { N, Z, G } = g; g.budowla('park-sredni', N.x - 80, N.y + 500); g.budowla('kasyno-male', Z.x - 420, Z.y + 60); const id = g.budowla('stadion-maly', Z.x - 1100, Z.y + 80); g.czas(60);
  let osob = 0; wizyty(G, (i, m, n, min) => { if (min < Infinity) osob += n; });
  const t = G.czas, w = podroze(G, t, t + 120), suma = w.reduce((s, q) => s + q.osob, 0);
  assert.ok(Math.abs(suma / osob - 1) < 0.1, `${suma} ≈ ${osob} na miesiąc`);
  assert.deepEqual(podroze(G, t, t + 120), w); assert.equal(podroze(G, t, t + 60).length + podroze(G, t + 60, t + 120).length, w.length, 'kawałki czasu składają się w całość');
  for (const q of w.slice(0, 50)) { assert.ok(g.id(q.skad) && g.id(q.dokad) && q.kiedy > t && q.powrot > q.kiedy && q.min >= 0); assert.equal(q.pieszo, q.poCo === 'park'); }
  assert.ok(new Set(w.map((q) => q.poCo)).size >= 2);
  // widzowie: lista z wyprzedzeniem, dokładnie tylu, ilu w wyniku, większość na miejscu przed startem, mało pojazdów
  const prog = prognozaImprezy(G, zamowienie(g, id, 'mecz')); zamowImpreze(G, g.B, zamowienie(g, id, 'mecz')); g.czas(doStartu(g) - Im.zjazd + 1);
  const e = G.rozrywka.imprezy[0], jada = podroze(G, e.otwarcie, e.koniec).filter((q) => q.poCo === 'impreza'), razem = (l) => l.reduce((s, q) => s + q.osob, 0), autem = jada.filter((q) => !q.pieszo);
  assert.equal(e.stan, 'zjazd'); assert.equal(razem(jada), e.widzow); assert.ok(e.widzow >= prog.od.widzow * 0.95 && e.widzow <= prog.do.widzow * 1.05, `${e.widzow} w ${prog.od.widzow}–${prog.do.widzow}`);
  assert.ok(jada.every((q) => q.dokad === id && q.impreza === e.nr && q.kiedy > G.czas && q.naKiedy >= q.kiedy && q.powrot >= e.koniec && q.powrot <= e.koniec + Im.wyjscie && q.osob <= Im.pojazdy.autobus));
  assert.ok(razem(jada.filter((q) => q.naKiedy <= e.start)) > 0.9 * e.widzow, 'zdążą na start'); assert.ok(autem.length < e.widzow / 8, `${autem.length} pojazdów na ${e.widzow} widzów`);
  const kiedy = jada.map((q) => q.kiedy); assert.ok(Math.max(...kiedy) - Math.min(...kiedy) > 30, `nie ruszają wszyscy naraz: ${Math.max(...kiedy) - Math.min(...kiedy)} s`); const lista = JSON.stringify(e.wyjazdy); g.czas(5); assert.equal(JSON.stringify(e.wyjazdy), lista);
});

test('doba: impreza wieczorem, parki w dzień, kasyna nocą; dzienna suma ta sama, a pieniądze bez zmian', () => {
  const g = pelne(), { N, G } = g; g.budowla('park-sredni', N.x - 80, N.y + 500); g.budowla('kasyno-lodzik', N.x - 65, N.y + 300); g.czas(30);
  const idz = (h) => { G.godzina = h; const l = podroze(G, G.czas, G.czas + DOBA_S), n = (f) => l.filter(f).reduce((s, q) => s + q.osob, 0), pora = (q, a, b) => { const t = godzinaO(G, q.kiedy); return a < b ? t >= a && t < b : t >= a || t < b; }; return { park: n((q) => q.poCo === 'park'), parkNoc: n((q) => q.poCo === 'park' && pora(q, 23, 6)), kas: n((q) => q.poCo === 'kasyno'), kasNoc: n((q) => q.poCo === 'kasyno' && pora(q, 18, 4)) }; };
  const bez = idz(null), z = idz(12), z2 = idz(3.5);
  assert.ok(Math.abs(z.park / bez.park - 1) < 0.04 && Math.abs(z.kas / bez.kas - 1) < 0.06, JSON.stringify([bez, z])); assert.equal(z.parkNoc, 0); assert.ok(z.kasNoc > 0.75 * z.kas && Math.abs(z2.kas / z.kas - 1) < 0.06);
  for (const c of ['park', 'miasteczko', 'kasyno']) { let s = 0; for (let h = 0; h < 24; h += 0.01) s += rytm(c, h); assert.ok(Math.abs(s / 2400 - 1) < 0.01, `${c} ${s / 2400}`); }
  const m = G.rozrywka.wg.parki[0], kr = G.rozrywka.tempo.kasyna; G.godzina = 13; const dzien = stanMiejsca(G, m.b.id).pelne; G.godzina = 2; assert.equal(stanMiejsca(G, m.b.id).pelne, 0); assert.ok(dzien > 0); assert.equal(G.rozrywka.tempo.kasyna, kr);
  // zegar miasta ustala godzinę, a drobne różnice zaokrągleń nie przesuwają terminu
  G.godzina = 20; const t = chwilaGodziny(G, G.czas, 21); assert.ok(Math.abs(t - G.czas - 75) <= 1); G.godzina = 20.006; assert.equal(chwilaGodziny(G, G.czas, 21), t); assert.equal(kiedyO(G, t), 'dziś 21:00'); assert.equal(kiedyO(G, t + DOBA_S), 'jutro 21:00');
});

test('agenci na ulicach: ocena imprezy i skargi domów czytają prawdziwy korek, a nie drugi raz ten sam tłum', () => {
  const g = pelne(), { Z, G } = g; g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[Z.x - 1400, Z.y], [Z.x - 1400, Z.y + 500]], klasa: 'dojazd' }); const id = g.budowla('stadion-maly', Z.x - 1500, Z.y + 350); g.czas(5);
  const z = zamowienie(g, id, 'mecz'), sam = prognozaImprezy(G, z); assert.ok(sam.korek > 1);
  G.agenciCzynni = true; const pusto = prognozaImprezy(G, z); assert.ok(pusto.korek < 1 && pusto.widzow > sam.widzow, `${sam.widzow} → ${pusto.widzow}`);
  const T0 = G.siec.lacza.map((l) => l.T); G.siec.lacza.forEach((l) => { l.T *= 2.5; }); const korek = prognozaImprezy(G, z); assert.ok(korek.korek > 1.5 && korek.widzow < pusto.widzow); G.siec.lacza.forEach((l, i) => { l.T = T0[i]; });
  zamowImpreze(G, g.B, z); g.czas(doStartu(g) - 60); assert.ok(g.domy().every((b) => b.roz.p[3] === 0), 'płynnie: nikt się nie skarży');
  G.siec.lacza.forEach((l) => { l.T *= 2.5; }); G.rozrywka.wersjaCzasow++; g.czas(2); assert.ok(g.domy().some((b) => b.roz.p[3] < -3), 'korek od agentów');
});

test('nudne miasto: mniej chętnych, uwaga dla gracza i brak zgody na poziom 3; nowe domy nie psują liczb', () => {
  const g = pelne(), { G, N } = g, R = G.rozrywka;
  assert.equal(mnoznikRozrywki({ brak: 0.2 }), 1); assert.equal(mnoznikRozrywki({ brak: 2 }), 0);
  // wyższe poziomy domów chcą więcej, ale nie odstraszają przybyszów
  const br = R.brak, bz = g.dom(); for (const b of g.domy()) b.poziom = 4; krokGospodarki(G, 0.6, g.m, null); assert.ok(Math.abs(R.brak - br) < 0.03, `${br} → ${R.brak}`); assert.ok(bz.mieszka >= 0);
  g.czas(1);
  R.brak = 0.65; assert.ok(podsumowanie(G).uwagi.some((u) => /brakuje rozrywki.*parków/.test(u)));
  const k = g.dom().klucz; g.czas(1);
  assert.ok(brakiPoziomu(G, k, 3).some((t) => /wypoczynku|rozrywki/.test(t)), brakiPoziomu(G, k, 3).join('|')); assert.ok(!brakiPoziomu(G, k, 2).some((t) => /wypoczynku/.test(t)));
  // miejsca z policzonymi czasami, potem dużo nowych budynków naraz
  g.budowla('kasyno-miejskie', g.Z.x - 900, g.Z.y + 80); g.budowla('wesole-miasteczko', N.x - 120, N.y + 1050); g.czas(5);
  droga(g, 'S', 1200, { mieszkaniowa: 1, przemyslowa: -1 });
  for (let i = 0; i < 200; i++) { g.czas(1); assert.ok(Number.isFinite(G.renoma) && Number.isFinite(G.srednie) && Number.isFinite(R.tempo.kasyna) && Number.isFinite(R.dlug)); }
});

test('zapis: gra dalej tak samo także w środku imprezy; stary i zepsuty zapis — miasto bez rozrywki; kawałki czasu bez wpływu', () => {
  const g = pelne(), id = g.budowla('stadion-maly', g.Z.x - 1100, g.Z.y + 80); g.budowla('hotel-tani', g.Z.x - 420, g.Z.y + 60); g.budowla('park-sredni', g.N.x - 80, g.N.y + 500); g.czas(60);
  zamowImpreze(g.G, g.B, zamowienie(g, id, 'mecz')); zamowImpreze(g.G, g.B, zamowienie(g, id, 'koncert', { start: terminy(g.G, id, 'koncert').find((t) => !t.zajety).start }));
  g.czas(doStartu(g) - 90); assert.equal(g.G.rozrywka.imprezy[0].stan, 'zjazd');
  const k = kopia(g); assert.deepEqual(zapiszRozrywke(k.G.rozrywka), zapiszRozrywke(g.G.rozrywka));
  const dalej = 90 + DOBA_S + Im.trwa + 5; g.czas(dalej); k.czas(dalej);
  assert.deepEqual(zapiszRozrywke(k.G.rozrywka), zapiszRozrywke(g.G.rozrywka)); assert.equal(k.B.konto, g.B.konto); assert.equal(g.G.rozrywka.historia.length, 2);
  // dawny zapis: imprezy trwały 24 s i stały co tydzień; trwająca kończy się po swojemu, następne same się przesuwają
  const s = JSON.parse(JSON.stringify(zapiszGospodarke(g.G))), t0 = g.G.czas, dawna = (nr, start, stan) => ({ nr, klucz: 'mecz', stadion: id, tydzien: start / 30, start, koniec: start + 24, bilet: 6, reklama: 0, koszt: 5000, stan, ekipa: 0, widzow: 100, wplyw: 600, frekwencja: 0.5, przerwa: 0, stoi: null, powody: [], zDomow: stan === 'trwa' ? [[g.G.mapa.get(g.dom().id), 100.4]] : null });
  s.rozrywka.imprezy = [dawna(90, t0 - 5, 'trwa'), dawna(91, t0 + 30, 'plan'), dawna(92, t0 + 60, 'plan')]; s.rozrywka.historia = []; const D = { ...g, G: wczytajGospodarke(s), zd: [] };
  for (let i = 0; i < 24 + 90 + 2 * ZAJETY + 10; i++) krokGospodarki(D.G, 1, g.m, g.W, D.zd); assert.deepEqual(D.G.rozrywka.historia.map((h) => h.nr), [90, 91, 92]); assert.ok(D.G.rozrywka.historia.every((h) => h.widzow > 0));
  const a = pelne(), b = pelne(); a.czas(100); b.czas(100, 0.25); assert.deepEqual(zapiszRozrywke(a.G.rozrywka), zapiszRozrywke(b.G.rozrywka));
  const stary = JSON.parse(JSON.stringify(zapiszGospodarke(a.G))); delete stary.rozrywka; for (const q of stary.B) if (q) delete q.dodPrad;
  const S = wczytajGospodarke(stary); krokGospodarki(S, 5, a.m, a.W); assert.ok(Number.isFinite(S.renoma) && S.prad.zuzycie > 0); assert.equal(S.rozrywka.goscie.length, 0, 'dawny statek nie przywozi gości drugi raz');
  const pusta = zapiszRozrywke(utworzRozrywke());
  for (const zle of [undefined, null, 7, { wersja: 9 }, { wersja: 1, imprezy: 'x', goscie: [null, { osob: -1 }], cena: 'a', znuzenie: 3, historia: [{ klucz: 'nie-ma' }] }]) assert.deepEqual(zapiszRozrywke(wczytajRozrywke(zle)), pusta);
});

test('rozgrywka próbna: bez rozrywki miasto staje przy kilku tysiącach, z rozrywką rośnie i zarabia więcej, nadmiar kasyn przegrywa', DLUGI, () => {
  const graj = (co) => {
    const g = pelne(), { E, N, Z } = g, S = droga(g, 'S', 1200, { mieszkaniowa: 1, przemyslowa: -1 }, 'aleja');
    g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: N.x + 40, y: N.y + 900 });
    g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[E.x + 1040, E.y], [E.x + 1040, E.y + 1000]], klasa: 'aleja' }); g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: E.x + 1090, y: E.y + 500 }); g.rob({ typ: 'wylej', strefa: 'handlowa', x: E.x + 990, y: E.y + 500 });
    for (let i = 0; i < 5; i++) g.budowla('stacja-mediow', Z.x - 860 - 60 * i, Z.y + 70);
    if (co === 'rozrywka') {
      g.budowla('park-duzy', N.x - 130, N.y + 300); g.budowla('park-sredni', E.x + 420, E.y - 80); g.budowla('park-sredni', S.x - 80, S.y - 500); g.budowla('park-sredni', E.x + 1130, E.y + 850);
      g.budowla('wesole-miasteczko', S.x + 130, S.y - 1050); g.budowla('kasyno-male', Z.x - 420, Z.y + 60); g.budowla('hotel-tani', S.x + 60, S.y - 60);
    }
    if (co === 'kasyna') for (const [x, y] of [[N.x - 60, N.y + 200], [N.x - 60, N.y + 700], [S.x - 60, S.y - 300], [S.x + 60, S.y - 800], [E.x + 990, E.y + 300], [E.x + 700, E.y - 60]]) g.budowla('kasyno-male', x, y);
    g.czas(2400);
    return { p: podsumowanie(g.G), r: bilansMiasta(g.G, g.m.stan).roznica };
  };
  const bez = graj('bez'), z = graj('rozrywka'), k = graj('kasyna'), opis = JSON.stringify([bez, z, k].map((q) => [q.p.ludnosc, q.p.mieszkan, q.p.zadowolenie, q.r]));
  assert.ok(bez.p.ludnosc > 5000 && bez.p.ludnosc < 10500 && bez.p.zadowolenie > 45, opis);
  assert.ok(z.p.ludnosc > bez.p.ludnosc * 1.15 && z.r > bez.r * 1.2, opis);
  assert.ok(k.p.zadowolenie < bez.p.zadowolenie - 15 && k.p.ludnosc < z.p.ludnosc && k.r < z.r, opis);
});

test('moduły rozrywki są czyste: bez three, DOM i losowości rozgrywki', () => {
  const kat = new URL('../src/game/cityBuilder/', import.meta.url), pliki = readdirSync(kat).filter((p) => p.startsWith('rozrywka'));
  assert.equal(pliki.length, 7);
  for (const p of pliki) assert.doesNotMatch(readFileSync(new URL(p, kat), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /from 'three|document\.|window\.|Math\.random|performance\.now|Date\.now/, p);
});
