// City builder — GOSPODARKA (src/game/cityBuilder/gospodarka*.js): pionierzy i statki, stały dom i stała praca, prąd i woda po
// drogach, zadowolenie z powodami, renoma, warunki poziomów stref, zapis. Miasto z prawdziwych poleceń, budynki od razu gotowe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { utworzMiasto, wykonaj, wczytajMiasto, strefaMiasta } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzWzrost, zastosujZmiany, budynkiPoziomu, poprzedniaStrefa, wczytajWzrost, uzgodnijStrefy, rozpocznijPrzejscie, krok as krokWzrostu } from '../src/game/cityBuilder/wzrostBudowy.js';
import { ramkaStrefy } from '../src/game/cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA, GLEBOKIE_BIUR_TN } from '../src/game/cityBuilder/katalogBudowy.js';
import { dopasujBudowle, BUDOWLE, RODZAJE_BUDOWLI } from '../src/game/cityBuilder/budowleBudowy.js';
import { MIEJSCA, IMPREZY, ROZRYWKA } from '../src/game/cityBuilder/rozrywkaLiczby.js';
import { ZAJETY } from '../src/game/cityBuilder/rozrywkaImprezy.js';
import { AGENCI } from '../src/game/cityBuilder/agenciLiczby.js';
import { GOSPODARKA, pojemnoscBudynku } from '../src/game/cityBuilder/gospodarkaLiczby.js';
import { DOJAZDY, utworzDojazdy, kotwica, czasPrzejazdu } from '../src/game/cityBuilder/gospodarkaDojazdy.js';
import { WYJEZDZA, PATRYCJUSZ } from '../src/game/cityBuilder/gospodarkaLudzie.js';
import {
  utworzGospodarke, krokGospodarki, podsumowanie, szczegolyBudynku, wolnoPoziom, brakiPoziomu, noweCzasy, przygotujGospodarke, zapowiedzBudowli, zapiszGospodarke, wczytajGospodarke
} from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { utworzWartosc, krokWartosci, wartoscW, opisWartosci, nakladkaWartosci, WARTOSC } from '../src/game/cityBuilder/gospodarkaWartosc.js';
import { GRUPY, obsada, trasyRobotow, ustawPatrycjuszy, kosztNapraw } from '../src/game/cityBuilder/gospodarkaGrupy.js';
import { PRZYWILEJE, odpowiedzPrzywilej, odbierzKaseGrup, czescPodatkuPatrycjuszy } from '../src/game/cityBuilder/gospodarkaPrzywileje.js';
import { mocBudynku, rozdziel, utworzRozdzial } from '../src/game/cityBuilder/gospodarkaMedia.js';
import { punktyDomu, chetni } from '../src/game/cityBuilder/gospodarkaZadowolenie.js';
import { podpal } from '../src/game/cityBuilder/pozaryMiasta.js';
import { WIATR, wiatrMiejsca, opisWiatru } from '../src/game/cityBuilder/gospodarkaWiatr.js';
import { podstawaPodatkow } from '../src/game/cityBuilder/podatkiMiasta.js';

const dla = (l) => l.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }));
/** Miasto z gotową zabudową poziomu 1: `rob(polecenie)`, `budowla(rodzaj, x, y)`, `czas(s, dt)`. */
function miasto() {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 });
  const g = { m, W, G: utworzGospodarke(), zd: [] };
  g.wylot = (b) => m.stan.wezly.find((q) => q.wylot === b);
  g.rob = (p) => {
    const r = wykonaj(m, p);
    assert.ok(r.ok, `${p.typ}: ${r.blad}`);
    const { dodane, usuniete } = r.zmiany.strefy;
    zastosujZmiany(W, { usuniete, dodane: dodane.map((k) => {
      const w = strefaMiasta(m, k), pop = poprzedniaStrefa(W, usuniete, w.strefa.typ, ramkaStrefy(w.strefa));
      return { klucz: k, typ: w.strefa.typ, budynki: dla(budynkiPoziomu(m, k, 1)), sufit: w.strefa.poziom, gotowa: !pop, z: pop ? pop.klucz : null };
    }) });
    return r;
  };
  g.budowla = (rodzaj, x, y) => { const q = dopasujBudowle(m.stan, rodzaj, x, y); assert.ok(q, `miejsce na ${rodzaj}`); return g.rob({ typ: 'budowla', rodzaj, x: q.x, y: q.y, obrot: q.obrot }); };
  g.czas = (s, dt = 1) => { const n = Math.round(s / dt); for (let i = 0; i < n; i++) krokGospodarki(g.G, dt, m, W, g.zd); return podsumowanie(g.G); };
  return g;
}
/** Droga z bramy `b` w dal o `L` m; `strefy` — { typ: strona ±1 }. */
function droga(g, b, L, strefy = {}, klasa = 'ulica') {
  const w = g.wylot(b), d = { E: [1, 0], W: [-1, 0], N: [0, 1], S: [0, -1] }[b];
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[w.x, w.y], [w.x + d[0] * L, w.y + d[1] * L]], klasa });
  for (const [typ, s] of Object.entries(strefy)) g.rob({ typ: 'wylej', strefa: typ, x: w.x + d[0] * 300 - d[1] * 40 * s, y: w.y + d[1] * 300 + d[0] * 40 * s });
  return w;
}
const budynki = (g, f) => g.G.B.filter((b) => b && f(b));
const domy = (g) => budynki(g, (b) => b.m > 0);

test('start: 500 pionierów w cytadeli z pracą w porcie; bez domów nikt nie przylatuje', () => {
  const g = miasto(), p = g.czas(300);
  assert.equal(p.ludnosc, GOSPODARKA.cytadela.pionierzy);
  assert.equal(p.wCytadeli, 500);
  assert.equal(p.pracujacy, 300);
  assert.equal(p.bezrobotni, 0);
  assert.equal(p.zadowolenie, null);
  assert.equal(p.statek.za, null, 'statek nie leci, dopóki nie ma domów');
  assert.equal(p.popyt.mieszkania, 1);
  assert.match(p.uwagi[0], /W cytadeli czeka na dom: 500 osób/);
});

test('pionierzy wprowadzają się od razu, potem statki: najmniejsza z trzech liczb', () => {
  const g = miasto();
  droga(g, 'E', 520, { mieszkaniowa: 1 });
  let p = g.czas(30);
  assert.equal(p.wCytadeli, 0, 'wszyscy w domach');
  assert.equal(p.ludnosc, 500);
  assert.equal(p.pracujacy, 300, 'praca w porcie zostaje po przeprowadzce');
  assert.ok(p.statek.za > 0);
  // bez wolnej pracy chętnych jest mało; z fabrykami — dużo więcej
  const bez = p.statek.przyleci;
  droga(g, 'W', 520, { przemyslowa: 1 });
  p = g.czas(5);
  assert.ok(p.wolnaPraca > 500);
  assert.ok(p.statek.przyleci > 3 * bez, `${p.statek.przyleci} > 3 × ${bez}`);
  assert.equal(p.statek.przyleci, Math.min(p.statek.miejsca, p.statek.chetni, p.wolneMieszkania));
  const zapowiedz = p.statek;
  p = g.czas(zapowiedz.za + 1);
  const s = g.zd.filter((z) => z.typ === 'statek').at(-1);
  assert.ok(s.przylecialo > 0 && s.przylecialo <= zapowiedz.miejsca);
  assert.equal(p.ludnosc, 500 + g.G.przylecialo - g.G.odlecialo);
});

test('każdy ma stały dom i stałą pracę: nic się nie zmienia, dopóki stoją', () => {
  const g = miasto();
  droga(g, 'E', 520, { mieszkaniowa: 1 }); droga(g, 'W', 520, { przemyslowa: 1 });
  g.czas(100);
  const L = g.G.L, n = L.n, dom = L.dom.slice(0, n), praca = L.praca.slice(0, n);
  g.czas(200);
  assert.ok(g.G.L.n > n, 'miasto dalej rośnie');
  assert.equal(g.G.odlecialo, 0);
  for (let i = 0; i < n; i++) {
    assert.equal(g.G.L.dom[i], dom[i]);
    if (praca[i] >= 0) assert.equal(g.G.L.praca[i], praca[i]);
  }
  // liczniki budynków zgadzają się z ludźmi, nikt nie przekracza pojemności
  const licz = new Map();
  for (let i = 0; i < g.G.L.n; i++) { const d = g.G.L.dom[i]; licz.set(d, (licz.get(d) || 0) + 1); }
  g.G.B.forEach((b, i) => { if (b && i) { assert.ok(b.mieszka <= b.m); assert.ok(b.pracuje <= b.p); if (b.m) assert.equal(b.mieszka, licz.get(i) || 0); } });
});

test('prąd kończy się na końcu sieci, elektrownia go przywraca; stacja bez prądu nie daje wody', () => {
  const g = miasto();
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); droga(g, 'W', 1040, { przemyslowa: 1 });
  let p = g.czas(480);
  assert.ok(p.prad.zuzycie > p.prad.moc, `zużycie ${p.prad.zuzycie} ponad moc cytadeli`);
  assert.ok(p.prad.bez > 0);
  assert.ok(g.zd.some((z) => z.typ === 'media' && z.co === 'prad' && z.brak));
  assert.ok(p.uwagi.some((u) => /Za mało prądu/.test(u)));
  // bez prądu są tylko budynki dalej od źródła niż każdy z prądem
  const st = budynki(g, (b) => b.typ !== 'cytadela' && b.typ !== 'usluga');
  const zPradem = Math.max(...st.filter((b) => b.prad).map((b) => b.tPrad)), bez = Math.min(...st.filter((b) => !b.prad).map((b) => b.tPrad));
  assert.ok(bez >= zPradem, `${bez} ≥ ${zPradem}`);
  const w = g.wylot('W') || g.m.stan.wezly.find((q) => q.x < -200);
  g.budowla('elektrownia', w.x - 300, w.y - 100);
  p = g.czas(10);
  assert.equal(p.prad.bez, 0);
  assert.equal(p.prad.moc, GOSPODARKA.cytadela.prad + 60000);
  const woda = p.woda.moc;
  g.budowla('stacja-mediow', w.x - 120, w.y - 60);
  assert.equal(g.czas(2).woda.moc, woda + 2000);
  g.G.B.find((b) => b && b.kl === 'stacja-mediow').prad = false;
  const stacja = g.G.B.findIndex((b) => b && b.kl === 'stacja-mediow'), kot = g.G.kot[stacja];
  g.G.kot[stacja] = null; g.G.rozdzial.prad.siec = null;                       // odcięta od dróg
  assert.equal(g.czas(1).woda.moc, woda, 'bez prądu pompy stoją');
  g.G.kot[stacja] = kot;
});

test('korek nie odcina prądu: bez zasilania są te same budynki co na pustych ulicach, choć dojazd jest dłuższy', () => {
  // najdalej od cytadeli są fabryki na zachodzie; domy na wschodzie są bliżej, ale jadą przez ulicę, która się zakorkuje
  const g = miasto(), E = droga(g, 'E', 700, { mieszkaniowa: 1 });
  droga(g, 'W', 1300, { przemyslowa: 1 });
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[E.x + 350, E.y], [E.x + 350, E.y - 300]], klasa: 'ulica' });
  const ciemne = () => budynki(g, (b) => !b.prad);
  for (let i = 0; i < 90 && ciemne().length < 3; i++) g.czas(10);
  const { B, kot, siec: S, wersjaZabudowy } = g.G, dom = B.findIndex((b) => b && b.m > 0 && b.x > E.x + 450), blisko = B.findIndex((b) => b && b.m > 0 && b.x < E.x + 200);
  /** Rozdział od zera, jak po postawieniu nowego budynku. */
  const odciete = () => { rozdziel(B, kot, S, 'prad', utworzRozdzial(), wersjaZabudowy); return ciemne().map((b) => b.id).sort(); };
  const puste = odciete(), minut = czasPrzejazdu(S, kot[0], kot[dom]);
  assert.ok(puste.length >= 3 && ciemne().every((b) => b.typ === 'przemyslowa'), `ciemne są najdalsze fabryki (${puste.length})`);
  // korek między cytadelą a przecznicą: tak samo podnosi `T` ruch uliczny (`agenciMiasta.js`)
  S.lacza[kot[blisko].l].T *= 6; S.odWezla.fill(undefined);
  assert.ok(czasPrzejazdu(S, kot[0], kot[dom]) > 1.5 * minut, 'dojazd naprawdę się wydłużył');
  assert.deepEqual(odciete(), puste);
});

test('korek wydłuża dojazd i psuje nastrój po trochu, ale nikomu nie zabiera pracy', () => {
  const g = miasto(), E = droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 });
  droga(g, 'W', 1040, { przemyslowa: 1 });
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[E.x + 520, E.y], [E.x + 520, E.y - 300]], klasa: 'ulica' });
  g.czas(240);
  const { L, siec: S } = g.G, sredni = () => { let s = 0, n = 0; for (let i = 0; i < L.n; i++) if (L.praca[i] >= 0) { s += L.min[i]; n++; } return s / n; };
  const przed = sredni(), praca = podsumowanie(g.G).pracujacy, stale = L.praca.slice(0, L.n), zad = podsumowanie(g.G).zadowolenie;
  for (const l of S.lacza) l.T = l.T0 * 4;
  noweCzasy(g.G);
  assert.ok(Math.abs(sredni() - przed) < 1e-6, 'sam sygnał niczego nie liczy');
  const p = g.czas(20);
  assert.ok(sredni() > przed + 3, `dojazd ${przed.toFixed(1)} → ${sredni().toFixed(1)} min`);
  assert.equal(g.G.doOdswiezenia, 0);
  assert.ok(p.pracujacy >= praca);
  for (let i = 0; i < stale.length; i++) if (stale[i] >= 0) assert.equal(L.praca[i], stale[i], 'każdy zostaje w swojej pracy');
  assert.ok(g.czas(60).zadowolenie < zad, 'długi dojazd psuje nastrój');
});

test('bank dostaje połowę załogi przed innymi miejscami pracy, resztę jak wszyscy', () => {
  const g = miasto();
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 1040, { przemyslowa: 1 });
  const p = g.czas(200);
  assert.ok(p.wolnaPraca > 200 && p.bezrobotni < 10, 'pracy jest więcej niż ludzi');
  g.budowla('bank', w.x - 900, w.y - 60);
  g.czas(100);
  const b = g.G.B.find((q) => q && q.kl === 'bank');
  assert.ok(b.pracuje >= 20, `załoga banku ${b.pracuje} z ${b.p}`);
  assert.ok(b.pracuje < b.p, 'druga połowa nie ma pierwszeństwa');
});

test('port kolonistów: czynny port to 150 miejsc na statku więcej, najwyżej dwa porty; bez prądu statek jest zwykły', () => {
  const g = miasto(), w = droga(g, 'W', 1500);
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 });
  const bez = g.czas(30).statek.miejsca, da = () => zapowiedzBudowli(g.m, 'port-kolonistow', w.x - 1300, w.y - 110, g.G).opis;
  assert.match(da(), /^bierze 600 kW · statek zabierze o 150 osadników więcej$/);
  g.budowla('port-kolonistow', w.x - 300, w.y - 110); assert.equal(g.czas(5).statek.miejsca, bez + 150);
  g.budowla('port-kolonistow', w.x - 600, w.y - 110); assert.equal(g.czas(5).statek.miejsca, bez + 300);
  assert.match(da(), /dwa porty wystarczą/);
  g.budowla('port-kolonistow', w.x - 900, w.y - 110); assert.equal(g.czas(5).statek.miejsca, bez + 300, 'trzeci nic nie dodaje');
  for (const b of g.G.B) if (b) b.prad = false;
  assert.equal(podsumowanie(g.G).statek.miejsca, bez, 'ciemne porty nie przyjmują statku');
  assert.equal(chetni(90, 500, 0, 200), chetni(90, 200, 0), 'bez wolnej pracy port nie zwozi bezrobotnych');
  assert.equal(chetni(90, 500, 1000, 200), 500, 'z wolną pracą statek leci pełny');
});

test('szkoła: domy w zasięgu są zadowolone; brak przeszkadza dopiero, gdy gracz może ją postawić; poziom 3 jej nie wymaga', () => {
  const g = miasto(), w = droga(g, 'E', 1040, { mieszkaniowa: 1 });
  g.czas(60);
  const pkt = (b, ludnosc) => punktyDomu(b, ludnosc, 1).find((p) => p.klucz === 'szkola'), dom = domy(g)[0], jest = RODZAJE_BUDOWLI.includes('szkola');
  assert.equal(pkt(dom, 1000), undefined);
  assert.equal(pkt(dom, 5000)?.pkt, jest ? GOSPODARKA.zadowolenie.usluga.minus : undefined);
  g.budowla('szkola', w.x + 400, w.y - 70); g.czas(30);
  assert.deepEqual(pkt(dom, 5000), { klucz: 'szkola', pkt: 5, opis: 'szkoła albo uczelnia w zasięgu' });
  const k = Object.keys(g.W.strefy).find((q) => g.W.strefy[q].typ === 'mieszkaniowa');
  assert.ok(!brakiPoziomu(g.G, k, 3).some((t) => t.includes('szkoła')) && brakiPoziomu(g.G, k, 3).some((t) => t.includes('szpital')));
});

test('dzielnica bez połączenia z cytadelą nie ma prądu ani wody i nikt się do niej nie wprowadza', () => {
  const g = miasto();
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[900, 900], [1500, 900]], klasa: 'ulica' });
  g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 1200, y: 940 });
  let p = g.czas(60);
  assert.ok(p.mieszkan > 500);
  assert.equal(p.wCytadeli, 500);
  assert.equal(p.bezMediow, domy(g).length);
  // droga do bramy łączy dzielnicę
  const E = g.wylot('E');
  g.rob({ typ: 'droga', ksztalt: 'krzywa', punkty: [[E.x, E.y], [500, E.y], [700, 300], [900, 900]], klasa: 'ulica' });
  p = g.czas(40);
  assert.equal(p.bezMediow, 0);
  assert.equal(p.wCytadeli, 0);
});

test('zadowolenie: suma punktów z powodami; bez pracy i bez prądu ludzie odlatują, a renoma spada', () => {
  const g = miasto();
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 1040, { przemyslowa: 1 });
  const p0 = g.czas(300), renoma = p0.renoma;
  assert.ok(p0.zadowolenie > 60 && renoma > 60, `zadowolenie ${p0.zadowolenie}, renoma ${renoma}`);
  const b = domy(g).find((q) => q.mieszka > 5), s = szczegolyBudynku(g.G, b.id);
  assert.ok(s.punkty.length >= 3 && s.punkty.every((q) => q.opis && q.pkt));
  const suma = GOSPODARKA.zadowolenie.baza + s.punkty.reduce((a, q) => a + q.pkt, 0);
  assert.ok(Math.abs(suma - b.cel) < 1.5, `${suma} ≈ ${b.cel}`);
  // droga do fabryk zburzona przy bramie: praca przepada, najbardziej dotknięte domy pustoszeją
  g.rob({ typ: 'usun', x: w.x - 200, y: w.y });
  let p = g.czas(3);
  assert.ok(p.bezrobotni > 100);
  assert.ok(p.uwagi.some((u) => /Bez pracy/.test(u)));
  p = g.czas(300);
  assert.ok(g.G.odlecialo > 0, 'ktoś odleciał');
  assert.ok(p.renoma < renoma - 5, `renoma ${p.renoma} < ${renoma}`);
});

test('zakład bez prądu zwalnia po minucie', () => {
  const g = miasto();
  droga(g, 'E', 520, { mieszkaniowa: 1 }); droga(g, 'W', 520, { przemyslowa: 1 });
  g.czas(300);
  const f = budynki(g, (b) => b.typ === 'przemyslowa' && b.pracuje > 0)[0], i = g.G.B.indexOf(f);
  g.G.kot[i] = null; g.G.wersjaZabudowy++; f.tPrad = f.tWoda = -1;
  g.czas(30);
  assert.ok(f.pracuje > 0, 'krótka przerwa — ludzie czekają');
  g.czas(40);
  assert.equal(f.pracuje, 0);
  assert.ok(g.zd.some((z) => z.typ === 'zwolnienia' && z.id === f.id));
});

test('dom pusty w mieście bez usług dalej się zapełnia (szansa na pracę jak w reszcie miasta)', () => {
  const g = miasto();
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); droga(g, 'W', 1040, { przemyslowa: 1 });
  const w = g.m.stan.wezly.find((q) => q.x < -1000);
  g.budowla('elektrownia', w.x + 500, w.y - 100); g.budowla('stacja-mediow', w.x + 300, w.y - 60);
  const p = g.czas(900);
  assert.ok(p.ludnosc > 1800, `ludność ${p.ludnosc}`);
  assert.ok(p.statek.przyleci > 0);
  assert.ok(domy(g).some((b) => b.mieszka > 0 && szczegolyBudynku(g.G, b.id).punkty.some((q) => q.klucz === 'policja' && q.pkt < 0)));
});

test('przebudowa drogi obok zmienia klucz strefy, ale mieszkańcy zostają u siebie', () => {
  const g = miasto(), E = droga(g, 'E', 520, { mieszkaniowa: 1 });
  g.czas(40);
  const przed = new Map(domy(g).map((b) => [`${b.kl}@${Math.round(b.x)},${Math.round(b.y)}`, b.mieszka])), klucze = Object.keys(g.W.strefy);
  g.rob({ typ: 'klasa', x: E.x + 200, y: E.y, klasa: 'aleja' });
  assert.notDeepEqual(Object.keys(g.W.strefy), klucze, 'strefa ma nowy klucz');
  const p = g.czas(1);
  // kto trzyma dane pod kluczem strefy, dostaje przejście nowy → stary na jeden krok
  assert.deepEqual([...g.G.noweKlucze].map(([n, st]) => [n in g.W.strefy, klucze.includes(st)]), [[true, true]]);
  const zostalo = domy(g).filter((b) => przed.get(`${b.kl}@${Math.round(b.x)},${Math.round(b.y)}`) !== undefined);
  assert.ok(zostalo.length > 0);
  const razem = domy(g).reduce((s, b) => s + b.mieszka, 0) + p.wCytadeli;
  assert.equal(razem, 500, 'nikt nie zniknął');
  assert.ok(domy(g).every((b) => g.W.strefy[b.klucz]), 'rekordy wskazują nową strefę');
});

test('przebudowa na wyższy poziom: mieszkańcy i pracownicy przechodzą do nowych budynków grupy, nie do cytadeli', () => {
  for (const oslona of [true, false]) {
    const g = miasto();
    g.W.oslona = oslona;
    droga(g, 'E', 520, { mieszkaniowa: 1, handlowa: -1 }, 'aleja'); const w = droga(g, 'W', 520, { przemyslowa: 1 });
    g.budowla('elektrownia', w.x - 300, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60);
    g.czas(300);
    const L = g.G.L, przed = L.n, praca = podsumowanie(g.G).pracujacy, odlot = g.G.odlecialo;
    const opcje = { uklad: (k, p) => (p > 2 ? null : dla(budynkiPoziomu(g.m, k, p))) };
    let wCytadeli = 0, bezrobotni = 0, wPrzebudowie = 0, sek = 0;
    const gotowe = () => Object.values(g.W.strefy).every((z) => z.poziom === 2 && !z.przejscie);
    for (; sek < 900 && !gotowe(); sek++) {
      krokWzrostu(g.W, 1, [], opcje);
      const p = g.czas(1);
      if (p.statek.za === 45) continue;                                        // świeżo przylecieli szukają domu
      wCytadeli = Math.max(wCytadeli, p.wCytadeli); bezrobotni = Math.max(bezrobotni, p.bezrobotni); wPrzebudowie = Math.max(wPrzebudowie, p.wPrzebudowie);
    }
    assert.ok(gotowe(), `przebudowa skończona po ${sek} s`);
    assert.ok(wPrzebudowie > 100, `naraz w przebudowie ${wPrzebudowie}`);
    assert.ok(wCytadeli <= 330, `w cytadeli najwyżej jeden statek: ${wCytadeli}`);
    assert.ok(bezrobotni <= 330, `bez pracy najwyżej jeden statek: ${bezrobotni}`);
    const p = g.czas(20);
    assert.equal(p.wPrzebudowie, 0, 'wszyscy w nowych domach');
    assert.ok(p.ludnosc >= przed && p.pracujacy >= praca);
    assert.equal(g.G.odlecialo, odlot, 'nikt przez to nie odleciał');
    assert.ok(g.G.B.every((b) => !b || (b.mieszka <= b.m && b.pracuje <= b.p)));
    assert.ok(domy(g).every((b) => !b.plac));
  }
});

test('podatnicy: tylko ludzie w domach i obsadzone etaty, według poziomu; puste budynki nic nie wnoszą', () => {
  const g = miasto(), suma = (o) => o.reduce((a, b) => a + b, 0), podstawa = () => podstawaPodatkow(g.G.podatki, g.G);
  droga(g, 'E', 520, { mieszkaniowa: 1, handlowa: -1 }, 'aleja'); droga(g, 'W', 520, { przemyslowa: 1 });
  const p = g.czas(300);
  let o = podstawa();
  // płacą dorośli mieszkający w domach: pracujący i bezrobotni (dzieci, starsi i ludzie w cytadeli — nie)
  assert.equal(suma(o.pracuja) + suma(o.bezrob), p.pracujacy + p.bezrobotni - g.G.B[0].pracownicy);
  assert.equal(suma(o.handel) + suma(o.przemysl) + o.bezMediow + g.G.B[0].pracuje, p.pracujacy);
  assert.equal(o.pracuja[0], suma(o.pracuja), 'cała zabudowa na poziomie 1');
  assert.ok(suma(o.pracuja) + suma(o.bezrob) < p.ludnosc - p.wCytadeli, 'dzieci i starsi nie płacą');
  // po przebudowie ludzie przechodzą na poziom 2
  const opcje = { uklad: (k, q) => (q > 2 ? null : dla(budynkiPoziomu(g.m, k, q))) };
  for (let i = 0; i < 400; i++) { krokWzrostu(g.W, 1, [], opcje); g.czas(1); }
  o = podstawa();
  assert.ok(o.pracuja[1] > 0 && o.przemysl[1] > 0);
});

test('nowy układ zostawia puste miejsce po domu (droga, zieleń): jego mieszkańcy idą do innych nowych domów strefy, nie do cytadeli', () => {
  const g = miasto();
  droga(g, 'E', 700, { mieszkaniowa: 1 }, 'aleja');
  g.czas(200); g.G.statek.t = 1e9; g.czas(30);
  const [k, z] = Object.entries(g.W.strefy)[0], L = g.G.L, cele = dla(budynkiPoziomu(g.m, k, 2)), blisko = (q, d) => Math.abs(q.x - d.x) < (q.dl + 60) / 2 + 26 && Math.abs(q.y - d.y) < (q.gl + 60) / 2 + 26;
  const d = domy(g).find((b) => b.mieszka > 5 && cele.some((q) => blisko(q, b)) && cele.some((q) => !blisko(q, b)));
  rozpocznijPrzejscie(g.W, z, cele.filter((q) => !blisko(q, d)), 2, 'ulepszenie', g.W.czas);
  assert.ok(z.przejscie.grupy.some((q) => !q.nowe.length && q.stare.some((j) => z.e[j].b.id === d.id)), 'dom jest w grupie bez nowych budynków');
  const nr = g.G.mapa.get(d.id), ludzie = [];
  for (let i = 0; i < L.n; i++) if (L.dom[i] === nr) ludzie.push([i, L.praca[i] >= 0]);
  let sek = 0;
  for (; sek < 900 && z.przejscie; sek++) { krokWzrostu(g.W, 1, [], { uklad: () => null }); g.czas(1); for (const [i, pracowal] of ludzie) { assert.notEqual(L.dom[i], 0, `cytadela po ${sek} s`); if (pracowal) assert.ok(L.praca[i] >= 0); } }
  g.czas(5);
  assert.ok(!z.przejscie && !g.G.mapa.has(d.id), 'domu już nie ma');
  assert.ok(ludzie.length > 5 && ludzie.every(([i]) => g.G.B[L.dom[i]].poziom === 2));
});

test('rezydencja w ulepszanej strefie: dwór ze służbą przechodzi do nowego domu, patrycjusze nie czekają na odlot; po zapisie tak samo', () => {
  const g = miasto(), w = droga(g, 'W', 520, { przemyslowa: 1 });
  droga(g, 'E', 700, { mieszkaniowa: 1 }, 'aleja');
  g.budowla('elektrownia', w.x - 300, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60);
  g.czas(200); g.G.statek.t = 1e9; g.czas(30);
  const [k, z] = Object.entries(g.W.strefy).find(([, q]) => q.typ === 'mieszkaniowa'), cele = dla(budynkiPoziomu(g.m, k, 2));
  const maly = (b) => cele.some((q) => Math.abs(q.x - b.x) < q.dl / 2 && Math.abs(q.y - b.y) < q.gl / 2 && pojemnoscBudynku('mieszkaniowa', q.klocek, q.dl, q.gl).m <= GRUPY.patrycjusze.maksDom);
  const d = domy(g).find((b) => b.mieszka > 10 && maly(b)), nr = g.G.mapa.get(d.id), L = g.G.L;
  // dwór w środku: dziesięciu mieszkańców to patrycjusze, reszta wraca do cytadeli
  let n = 0;
  for (let i = 0; i < L.n; i++) if (L.dom[i] === nr) { if (n < 10) { n++; L.flagi[i] = PATRYCJUSZ; L.praca[i] = -1; } else L.dom[i] = 0; }
  Object.assign(d, { grupa: 'patrycjusze', m0: d.m, m: 12, p: 12 });
  g.czas(3); g.G.grupy.ostatnia = 1e9;
  rozpocznijPrzejscie(g.W, z, cele, 2, 'ulepszenie', g.W.czas);
  let naj = 0, sek = 0;
  for (; sek < 900 && (g.G.mapa.has(d.id) || sek < 5); sek++) {
    krokWzrostu(g.W, 1, [], { uklad: () => null }); g.czas(1);
    if (sek === 60) { g.G = wczytajGospodarke(JSON.parse(JSON.stringify(zapiszGospodarke(g.G)))); g.G.statek.t = 1e9; }
    const G = g.G; let c = 0; for (let i = 0; i < G.L.n; i++) if (G.L.flagi[i] & PATRYCJUSZ && G.L.dom[i] === 0) c++; naj = Math.max(naj, c);
  }
  const rez = budynki(g, (b) => b.grupa === 'patrycjusze' && !b.plac);
  assert.equal(naj, 0, `patrycjuszy w cytadeli ${naj}`);
  assert.equal(rez.length, 1); assert.equal(rez[0].mieszka, 10); assert.equal(rez[0].poziom, 2);
});

test('po wczytaniu: przygotowanie liczy mapę wartości od razu i niczego nie zmienia w dalszej grze', () => {
  const g = zTerenem(miasto(), 600, 60);
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); droga(g, 'W', 700, { przemyslowa: 1 });
  const M = { stan: g.m.stan, teren: g.teren };
  for (let i = 0; i < 200; i++) krokGospodarki(g.G, 1, M, g.W);
  const zapis = JSON.stringify(zapiszGospodarke(g.G)), A = wczytajGospodarke(JSON.parse(zapis)), B = wczytajGospodarke(JSON.parse(zapis));
  let odczytow = 0;
  const T = { punkt: (x, y) => { odczytow++; return g.teren.punkt(x, y); }, wysokosc: (x, y) => { odczytow++; return g.teren.wysokosc(x, y); } };
  przygotujGospodarke(A, { stan: g.m.stan, teren: T }, g.W);
  const n = A.wartosc.czynne.length, przed = odczytow;
  assert.ok(n > 300 && przed < 6 * n, `teren czytany ${przed} razy na ${n} komórek`);
  assert.ok(A.wartosc.czynne.every((c) => A.wartosc.teren[c]), 'cała mapa gotowa');
  przygotujGospodarke(A, { stan: g.m.stan, teren: T }, g.W); assert.equal(odczytow, przed, 'drugi raz nic nie robi');
  krokGospodarki(A, 1 / 6, { stan: g.m.stan, teren: T }, g.W); assert.equal(odczytow, przed, 'pierwszy krok nie czyta terenu');
  krokGospodarki(B, 1 / 6, M, g.W);
  for (let i = 0; i < 60; i++) { krokGospodarki(A, 1, M, g.W); krokGospodarki(B, 1, M, g.W); }
  assert.deepEqual(zapiszGospodarke(A), zapiszGospodarke(B));
});

test('służby na sygnale: korek nie zmniejsza ich zasięgu, a długi czas przyjazdu psuje nastrój i mówi, czego brakuje', () => {
  const g = miasto(), w = droga(g, 'W', 700); droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 });
  g.budowla('szpital', w.x - 300, w.y - 80); g.czas(120);
  const d = domy(g).filter((b) => b.tUslug[2] <= GOSPODARKA.zadowolenie.usluga.minuty), przed = d.map((b) => b.tUslug[2]), sklep = d.map((b) => b.tSklep), pkt = () => punktyDomu(d[0], 3000, 1).find((p) => p.klucz === 'szpital');
  assert.ok(d.length > 5); assert.deepEqual(pkt(), { klucz: 'szpital', pkt: 5, opis: 'szpital blisko' });
  for (const l of g.G.siec.lacza) l.T = l.T0 * 3;
  noweCzasy(g.G); g.czas(30);
  assert.deepEqual(d.map((b) => b.tUslug[2]), przed, 'karetka jedzie tak samo szybko');
  assert.ok(d.some((b, i) => b.tSklep > sklep[i] + 0.1), 'do sklepu jedzie się w korku');
  // czasy przyjazdu mierzy ruch uliczny
  const czas = (minut, wyjazdow = 8) => { g.G.sluzby = { szpital: { wyjazdow, minut, najdluzej: minut + 2 }, ostatnie: [] }; g.czas(1); };
  czas(9, 2); assert.equal(pkt().pkt, 5, 'dwa wyjazdy to jeszcze nie średnia');
  czas(3); assert.deepEqual(pkt(), { klucz: 'szpital', pkt: 5, opis: 'szpital blisko, karetka dojeżdża w 3 min' });
  assert.ok(!podsumowanie(g.G).uwagi.some((u) => u.includes('karetkę')));
  czas(7); assert.deepEqual(pkt(), { klucz: 'szpital', pkt: 1, opis: 'karetka jedzie średnio 7 min, brakuje wozów' });
  assert.ok(podsumowanie(g.G).uwagi.includes('Za długo czeka się na karetkę: średnio 7 min. Brakuje wozów, postaw przychodnię.'));
  czas(30); assert.equal(pkt().pkt, GOSPODARKA.zadowolenie.usluga.wolno.minus, 'mały minus, nie jak brak szpitala');
  const s = szczegolyBudynku(g.G, g.G.B.find((b) => b && b.kl === 'szpital').id);
  assert.ok(s.uwagi.includes('Czas przyjazdu w mieście: średnio 30 min, najdłużej 32 min.'));
  assert.equal(zapiszGospodarke(g.G).sluzby, undefined, 'czasy przyjazdu nie idą do zapisu');
});

test('korek na własnej ulicy: przejazd wzdłuż niej i wyjazd w obie strony trwa tyle razy dłużej, ile korek', () => {
  const g = miasto(), E = droga(g, 'E', 1040);
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[E.x + 520, E.y], [E.x + 520, E.y - 400]], klasa: 'ulica' });
  const S = utworzDojazdy(g.m.stan), k = (x, y = 30) => kotwica(S, x, E.y + y), a = k(E.x + 100), b = k(E.x + 400), c = k(E.x + 490, -250), t = (p, q, pusta) => czasPrzejazdu(S, p, q, pusta);
  assert.equal(a.l, b.l); assert.notEqual(a.l, c.l);
  const L = S.lacza[a.l], start = t(a, a), ab = t(a, b) - start, ac = t(a, c);
  assert.ok(ab > 0);
  L.T = 3 * L.T0; S.odWezla.fill(undefined);
  assert.ok(Math.abs(t(a, b) - start - 3 * ab) < 1e-9, 'wzdłuż jednej ulicy');
  assert.ok(Math.abs(t(a, b) - t(b, a)) < 1e-9, 'w obie strony tyle samo');
  assert.ok(t(a, c) > ac + 1.9 * ab, 'wyjazd z zakorkowanej ulicy na inną');
  assert.ok(Math.abs(t(a, b, true) - start - ab) < 1e-9 && Math.abs(t(a, c, true) - ac) < 1e-9, 'wóz na sygnale jedzie jak po pustej');
});

test('wielka działka: każda budowla z katalogu po postawieniu ma drogę, prąd i wodę, także po przebudowie sieci dróg', () => {
  const g = miasto(), w = droga(g, 'W', 700, {}, 'arteria'), e = droga(g, 'E', 1300, {}, 'arteria');
  g.budowla('elektrownia', w.x - 300, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60); g.budowla('stacja-mediow', w.x - 500, w.y - 60);
  const wielkie = Object.keys(BUDOWLE).filter((r) => Math.min(BUDOWLE[r].dl, BUDOWLE[r].gl) >= 150);
  assert.ok(wielkie.some((r) => Math.min(BUDOWLE[r].dl, BUDOWLE[r].gl) / 2 + 13 > DOJAZDY.zasieg), 'jest działka większa niż zwykły zasięg');
  for (const r of wielkie) {
    const m = g.m.stan.budowle.length; g.budowla(r, e.x + 700, e.y - BUDOWLE[r].gl / 2 - 20); assert.equal(g.m.stan.budowle.length, m + 1);
    const { id, x, y } = g.m.stan.budowle.at(-1), rek = () => g.G.B[g.G.mapa.get(id)];
    g.czas(5); assert.ok(g.G.kot[g.G.mapa.get(id)], `${r}: brak drogi`); assert.ok(rek().prad && rek().woda, `${r}: prąd ${rek().prad}, woda ${rek().woda}`);
    g.rob({ typ: 'usun', x, y }); g.czas(2);
  }
  const r = wielkie.find((k) => Math.min(BUDOWLE[k].dl, BUDOWLE[k].gl) / 2 + 13 > DOJAZDY.zasieg); g.budowla(r, e.x + 700, e.y - BUDOWLE[r].gl / 2 - 20);
  const id = g.m.stan.budowle.at(-1).id; g.czas(5);
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[e.x + 200, e.y], [e.x + 200, e.y + 400]], klasa: 'ulica' }); g.czas(5);
  assert.ok(g.G.kot[g.G.mapa.get(id)] && g.G.B[g.G.mapa.get(id)].prad, 'nowa droga w mieście nie odłącza stadionu');
});

test('pożar i naprawa (`zamkniety`): budynek stoi, ludzie i załoga zostają, nikt nowy się nie wprowadza; źródło nie daje prądu, strefa nie rośnie', () => {
  const g = miasto(), w = droga(g, 'W', 1300, { przemyslowa: 1 }); droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 });
  g.budowla('mala-elektrownia', w.x - 900, w.y - 60); g.czas(200);
  const { B, L, mapa } = g.G, dom = domy(g).find((b) => b.mieszka > 5 && b.mieszka < b.m), fab = budynki(g, (b) => b.typ === 'przemyslowa' && b.pracuje > 5)[0], el = B.find((b) => b && b.kl === 'mala-elektrownia');
  const ludzi = dom.mieszka, zaloga = fab.pracuje, praca = podsumowanie(g.G).pracujacy, moc = g.G.prad.moc, zadania = g.zd.length, k = dom.klucz;
  dom.zamkniety = fab.zamkniety = true;
  g.czas(150);
  assert.equal(dom.mieszka, ludzi, 'mieszkańcy zostają, nowi nie przychodzą'); assert.ok(fab.pracuje >= zaloga, 'załoga czeka'); assert.ok(podsumowanie(g.G).pracujacy >= praca);
  assert.ok(!g.zd.slice(zadania).some((z) => z.typ === 'zwolnienia')); assert.equal(podsumowanie(g.G).bezMediow, 0, 'to nie brak prądu');
  assert.deepEqual(brakiPoziomu(g.G, k, 2), ['odbudowa po pożarze']); assert.equal(wolnoPoziom(g.G, k, 2), false);
  dom.zamkniety = fab.zamkniety = false; g.czas(90);
  assert.ok(dom.mieszka > ludzi, 'po naprawie znów można się wprowadzać'); assert.ok(!brakiPoziomu(g.G, k, 2).includes('odbudowa po pożarze'));
  el.zamkniety = true; g.czas(1); assert.equal(g.G.prad.moc, moc - 15000, 'płonąca elektrownia nie daje prądu'); el.zamkniety = false; g.czas(1); assert.equal(g.G.prad.moc, moc);
  assert.ok(mapa.size > 0);
});

test('ruina (`spalony`): mieszkańcy i pracownicy czekają jak w przebudowie i wracają po odbudowie; ruina nie działa i nie znika sama', () => {
  const g = miasto(), w = droga(g, 'W', 1300, { przemyslowa: 1 }); droga(g, 'E', 1040, { mieszkaniowa: 1 });
  g.budowla('mala-elektrownia', w.x - 900, w.y - 60); g.czas(200); g.G.statek.t = 1e9; g.czas(30);
  const dom = domy(g).find((b) => b.mieszka > 5), fab = budynki(g, (b) => b.typ === 'przemyslowa' && b.pracuje > 5)[0], el = g.G.B.find((b) => b && b.kl === 'mala-elektrownia'), ludzi = dom.mieszka, zaloga = fab.pracuje, n = g.G.L.n, moc = g.G.prad.moc;
  for (const b of [dom, fab, el]) { b.spalony = b.plac = true; g.G.wersjaZabudowy++; }
  const p = g.czas(120);
  assert.equal(p.ludnosc, n, 'nikt nie ginie'); assert.equal(dom.mieszka, ludzi); assert.equal(fab.pracuje, zaloga); assert.ok(p.wPrzebudowie >= ludzi);
  assert.equal(g.G.prad.moc, moc - 15000); assert.ok([dom, fab, el].every((b) => b.plac && g.G.mapa.has(b.id)), 'ruina czeka, aż ktoś ją odbuduje');
  for (const b of [dom, fab, el]) b.spalony = false;
  g.czas(3); assert.ok([dom, fab, el].every((b) => !b.plac)); assert.equal(dom.mieszka, ludzi); assert.equal(fab.pracuje, zaloga); assert.equal(g.G.prad.moc, moc);
});

test('pożar w kroku gospodarki: bez straży dom płonie do ruiny i wraca z tymi samymi ludźmi; zapis w środku pożaru gra dalej tak samo', () => {
  const g = miasto(); droga(g, 'W', 1300, { przemyslowa: 1 }); droga(g, 'E', 1040, { mieszkaniowa: 1 });
  g.czas(200); g.G.statek.t = 1e9; g.czas(30);
  const n = g.G.L.n, d = domy(g).find((b) => b.mieszka > 5), nr = g.G.mapa.get(d.id), ludzi = d.mieszka;
  g.czas(20); assert.deepEqual(g.G.pozary.lista, [], 'bez bezpiecznika nic się nie pali');
  g.G.pozaryCzynne = true; podpal(g.G, d);
  g.czas(200); assert.ok(g.G.pozary.lista.some((p) => p.id === d.id));
  const Z = JSON.parse(JSON.stringify(zapiszGospodarke(g.G))), H = wczytajGospodarke(Z); H.pozaryCzynne = true;
  let ruina = false;
  for (let i = 0; i < 1500 && g.G.pozary.lista.length; i++) { g.czas(1); krokGospodarki(H, 1, g.m, g.W); if (g.G.B[nr].spalony && !ruina) { ruina = true; assert.ok(szczegolyBudynku(g.G, d.id).uwagi.length > 0, 'klik w ruinę mówi, co się stało'); assert.ok(podsumowanie(g.G).uwagi.length > 0); } if (i % 100 === 0) assert.deepEqual(H.pozary.lista, g.G.pozary.lista, `po ${i} s`); }
  assert.ok(ruina, 'spłonął do końca'); assert.equal(g.G.pozary.lista.length, 0, 'odbudowany');
  assert.equal(g.G.L.n, n, 'nikt nie zginął'); assert.equal(g.G.B[nr].mieszka, ludzi); assert.ok(!g.G.B[nr].plac && !g.G.B[nr].zamkniety);
  assert.deepEqual(wczytajGospodarke({ ...Z, pozary: undefined }).pozary.lista, [], 'stary zapis bez pożarów');
});

test('uczelnia: z tego samego miejsca obsługuje domy, do których szkoła już nie sięga', () => {
  const zasieg = (rodzaj) => {
    const g = miasto(), w = droga(g, 'W', 1040); droga(g, 'E', 1040, { mieszkaniowa: 1 });
    g.czas(30);
    for (const l of g.G.siec.lacza) l.T = l.T0 * 3;                             // miasto trzy razy rozleglejsze
    g.budowla(rodzaj, w.x - 800, w.y - 90); noweCzasy(g.G); g.czas(30);
    const d = domy(g), t = d.map((b) => czasPrzejazdu(g.G.siec, g.G.kot[g.G.mapa.get(b.id)], g.G.kot[g.G.mapa.get(g.G.B.find((q) => q && q.kl === rodzaj).id)]));
    return { ile: d.filter((b) => punktyDomu(b, 1000, 1).some((p) => p.klucz === 'szkola' && p.pkt > 0)).length, wszystkich: d.length, w8: t.filter((v) => v <= 8).length, w16: t.filter((v) => v <= 16).length };
  };
  const s = zasieg('szkola'), u = zasieg('uczelnia');
  assert.equal(s.ile, s.w8); assert.equal(u.ile, u.w16);
  assert.ok(u.ile > s.ile + 5, `szkoła ${s.ile}, uczelnia ${u.ile} z ${u.wszystkich} domów`);
});

test('ratusz: tylko jeden w mieście; czynny podnosi zadowolenie każdego domu, bez prądu albo załogi — nie', () => {
  const g = miasto(), w = droga(g, 'W', 1040, { przemyslowa: 1 });
  droga(g, 'E', 700, { mieszkaniowa: 1, handlowa: -1 });
  g.czas(200);
  const pkt = () => domy(g).map((b) => punktyDomu(b, 1000, 1).find((p) => p.klucz === 'ratusz')?.pkt ?? 0);
  assert.match(zapowiedzBudowli(g.m, 'ratusz', w.x - 700, w.y - 80).opis, /\+4 zadowolenia w całym mieście/);
  g.budowla('ratusz', w.x - 700, w.y - 80); g.czas(3);
  assert.ok(pkt().every((v) => v === 0), 'bez załogi jeszcze nic nie daje');
  g.czas(120);
  const r = g.G.B.find((b) => b && b.kl === 'ratusz');
  assert.ok(r.pracuje >= r.p / 2, `załoga ${r.pracuje} z ${r.p}`);
  assert.ok(pkt().length > 5 && pkt().every((v) => v === GOSPODARKA.zadowolenie.ratusz));
  const q = dopasujBudowle(g.m.stan, 'ratusz', w.x - 400, w.y - 80), drugi = wykonaj(g.m, { typ: 'budowla', rodzaj: 'ratusz', x: q.x, y: q.y, obrot: q.obrot });
  assert.equal(drugi.ok, false); assert.match(drugi.blad, /ratusz już stoi w mieście/);
  g.rob({ typ: 'usun', x: r.x, y: r.y }); g.czas(5);
  assert.ok(pkt().every((v) => v === 0), 'po zburzeniu dodatek znika');
  g.budowla('ratusz', w.x - 400, w.y - 80);
});

test('przerwana przebudowa (strefa skasowana w połowie) — ludzie wracają do cytadeli, nikt nie ginie', () => {
  const g = miasto(), E = droga(g, 'E', 520, { mieszkaniowa: 1 }, 'aleja');
  g.czas(60);
  const k = Object.keys(g.W.strefy)[0], opcje = { uklad: (q, p) => dla(budynkiPoziomu(g.m, q, p)) };
  for (let i = 0; i < 400 && podsumowanie(g.G).wPrzebudowie < 50; i++) { krokWzrostu(g.W, 1, [], opcje); g.czas(1); }
  assert.ok(podsumowanie(g.G).wPrzebudowie >= 50);
  // zapis w środku przebudowy niczego nie gubi
  const kopia = wczytajGospodarke(JSON.parse(JSON.stringify(zapiszGospodarke(g.G)))), n = g.G.L.n;
  krokGospodarki(kopia, 1, g.m, g.W);
  assert.ok(Math.abs(podsumowanie(kopia).wPrzebudowie - g.czas(1).wPrzebudowie) <= 1);
  g.rob({ typ: 'wylej', strefa: null, x: E.x + 300, y: E.y + 40 });
  assert.equal(g.W.strefy[k], undefined);
  const p = g.czas(1);
  assert.equal(p.wPrzebudowie, 0);
  assert.equal(p.mieszkan, 0);
  assert.equal(p.wCytadeli + p.odlatuja, p.ludnosc);
  assert.ok(p.ludnosc >= n);
});

test('poziomy stref: 2 — praca i sklep, 3 — usługi w zasięgu; braki opisane zdaniami', () => {
  const g = miasto();
  droga(g, 'E', 520, { mieszkaniowa: 1, handlowa: -1 }, 'aleja'); droga(g, 'W', 1040, { przemyslowa: 1 });
  const w = g.m.stan.wezly.find((q) => q.x < -1000);
  g.budowla('elektrownia', w.x + 300, w.y - 100); g.budowla('stacja-mediow', w.x + 150, w.y - 60);
  const k = Object.keys(g.W.strefy).find((q) => g.W.strefy[q].typ === 'mieszkaniowa');
  g.czas(20);
  assert.ok(wolnoPoziom(g.G, k, 1) === false || brakiPoziomu(g.G, k, 1).length === 0);
  assert.ok(brakiPoziomu(g.G, k, 2).some((t) => /zajęte mieszkania/.test(t)));
  assert.equal(wolnoPoziom(g.G, k, 2), false);
  g.czas(700);
  g.W.strefy[k].dojrzewa = 0;
  g.czas(2);
  assert.deepEqual(brakiPoziomu(g.G, k, 2), []);
  assert.equal(wolnoPoziom(g.G, k, 2), true);
  const b3 = brakiPoziomu(g.G, k, 3);
  for (const u of ['straż', 'policja', 'szpital']) assert.ok(b3.some((t) => t.includes(u)), u);
  g.budowla('komisariat', w.x + 900, w.y - 60); g.budowla('straz-pozarna', w.x + 800, w.y - 60); g.budowla('szpital', w.x + 680, w.y - 80);
  g.czas(20);
  assert.deepEqual(brakiPoziomu(g.G, k, 3), []);
  // nieznana strefa (jeszcze plac budowy) — nie rośnie
  assert.equal(wolnoPoziom(g.G, 'nie-ma', 2), false);
});

test('ten sam czas w dowolnych kawałkach daje ten sam wynik; zapis gra dalej tak samo', () => {
  const buduj = () => { const g = miasto(); droga(g, 'E', 520, { mieszkaniowa: 1, handlowa: -1 }); droga(g, 'W', 520, { przemyslowa: 1 }); return g; };
  const a = buduj(), b = buduj(), bez = (d) => JSON.stringify({ ...d, reszta: 0 });
  a.czas(240); b.czas(240, 0.1);
  assert.equal(bez(zapiszGospodarke(a.G)), bez(zapiszGospodarke(b.G)));
  const dane = JSON.parse(JSON.stringify(zapiszGospodarke(a.G)));
  b.G = wczytajGospodarke(dane);
  const pa = a.czas(120), pb = b.czas(120);
  assert.equal(pa.ludnosc, pb.ludnosc);
  assert.deepEqual(pa.popyt, pb.popyt);
  assert.equal(bez(zapiszGospodarke(a.G)), bez(zapiszGospodarke(b.G)));
  assert.equal(wczytajGospodarke(null).L.n, 500, 'brak zapisu — nowa kolonia');
  assert.equal(wczytajGospodarke({ wersja: 99 }).L.n, 500);
});

test('dojazdy: dalej — dłużej, szersza droga — szybciej, bez połączenia — nie da się', () => {
  const czas = (klasa, x1) => {
    const g = miasto(), w = droga(g, 'E', 1040, {}, klasa), S = utworzDojazdy(g.m.stan);
    return czasPrzejazdu(S, kotwica(S, w.x + 60, w.y + 30), kotwica(S, w.x + x1, w.y + 30));
  };
  assert.ok(czas('ulica', 900) > czas('ulica', 300) + 1);
  assert.ok(czas('arteria', 900) < czas('ulica', 900));
  const g = miasto(), E = droga(g, 'E', 520), Wz = droga(g, 'W', 520);
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[900, 900], [1500, 900]], klasa: 'ulica' });
  const S = utworzDojazdy(g.m.stan), a = kotwica(S, E.x + 300, 40), b = kotwica(S, Wz.x - 300, 40);
  assert.ok(Number.isFinite(czasPrzejazdu(S, a, b)), 'przez cytadelę da się przejechać');
  assert.ok(Math.abs(czasPrzejazdu(S, a, b) - czasPrzejazdu(S, b, a)) < 1e-4);
  assert.equal(czasPrzejazdu(S, a, kotwica(S, 1200, 940)), Infinity);
  assert.equal(kotwica(S, 5000, 5000), null);
});

test('liczby: budowle z katalogu mają rolę, pojemność z klocka, nie z wysokości modelu', () => {
  assert.deepEqual(Object.keys(GOSPODARKA.budowle).sort(), Object.keys(BUDOWLE).sort());
  assert.ok(pojemnoscBudynku('mieszkaniowa', 'tn-sz-32-d', 37.2, 23.2).m < pojemnoscBudynku('mieszkaniowa', 'lz-pz-32-n', 37.2, 23.2).m);
  assert.ok(pojemnoscBudynku('mieszkaniowa', 'tn-os-104-w', 103.7, 103.7).m > 300);
  assert.equal(pojemnoscBudynku('przemyslowa', 'tn-fh-104', 103.7, 103.7).p, 200);
  assert.ok(pojemnoscBudynku('handlowa', 'tn-hp-26', 25.7, 25.7).p > 0);
});

test('wiatr: wzgórze daje więcej niż równina, dolina mniej; moc źródła mnoży się przez miejsce; zapowiedź przed postawieniem', () => {
  const garb = (h) => ({ wysokosc: (x, y) => h * Math.exp(-(x * x + y * y) / (2 * 150 * 150)) });
  const w = (h) => wiatrMiejsca(garb(h), 0, 0);
  assert.equal(wiatrMiejsca(null, 500, 0).czynnik, 1, 'płaska strona bez planety');
  assert.ok(Math.abs(w(0).czynnik - 1) < 1e-9);
  assert.ok(w(20).czynnik > 1.3 && w(20).nad > 15, `wzgórze ${w(20).czynnik}`);
  assert.ok(w(-20).czynnik < 0.75);
  assert.equal(w(500).czynnik, WIATR.max); assert.equal(w(-500).czynnik, WIATR.min);
  assert.ok(wiatrMiejsca(garb(40), 400, 0).czynnik < 1, 'pod wzgórzem wieje słabiej');
  assert.match(opisWiatru(w(20)), /^wiatr 1\d\d%, 1\d m nad okolicą$/);
  assert.match(opisWiatru(w(0)), /płasko/);
  // moc źródła × miejsce
  assert.equal(mocBudynku({ typ: 'usluga', kl: 'elektrownia', czynnik: 0.5, prad: true }, 'prad'), 30000);
  const g = miasto();
  assert.match(zapowiedzBudowli(g.m, 'elektrownia', 0, 0).opis, /^daje 60,0 MW$/);
  assert.match(zapowiedzBudowli(g.m, 'szpital', 0, 0).opis, /^bierze 400 kW$/);
  assert.equal(zapowiedzBudowli(g.m, 'nie-ma', 0, 0), null);
});

test('potrzeba wypoczynku czeka, aż park da się postawić: bez przycisku nie ma kary', () => {
  const g = miasto();
  assert.equal(g.G.rozrywkaCzynna, RODZAJE_BUDOWLI.some((r) => MIEJSCA[r]?.typ === 'park'));
  g.G.rozrywkaCzynna = false;
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); droga(g, 'W', 1040, { przemyslowa: 1 });
  const w = g.m.stan.wezly.find((q) => q.x < -1000);
  g.budowla('elektrownia', w.x + 500, w.y - 100); g.budowla('stacja-mediow', w.x + 300, w.y - 60);
  g.czas(900);
  assert.ok(g.G.sumy.ludnosc > 1800);
  assert.equal(g.G.rozrywka.brak, 0);
  assert.ok(domy(g).every((b) => !szczegolyBudynku(g.G, b.id).punkty.some((q) => q.klucz === 'wypoczynek')));
});

test('źródła zależne od miejsca: ujęcie daje wodę tylko przy brzegu; nowe budowle śpią bez przycisku, ale działają w logice', () => {
  for (const r of ['turbina', 'mala-elektrownia', 'farma-sloneczna', 'ujecie-wody', 'oczyszczalnia', 'przychodnia', 'posterunek', 'bank']) assert.equal(RODZAJE_BUDOWLI.includes(r), !BUDOWLE[r].czeka, r);
  const g = miasto(), rzeka = (y0) => ({ wysokosc: () => 0, punkt: (x, y) => ({ z: 0, woda: y0 - y }) });
  const w = droga(g, 'E', 1040), za = (y0) => zapowiedzBudowli({ teren: rzeka(y0) }, 'ujecie-wody', w.x + 300, 60);
  assert.equal(za(150).woda, 9000); assert.match(za(150).opis, /do brzegu 90 m$/);
  assert.ok(za(230).woda > 0 && za(230).woda < 9000);
  assert.ok(za(600).woda <= 0); assert.match(za(600).opis, /za daleko od rzeki/);
  g.budowla('ujecie-wody', w.x + 300, 60); g.budowla('turbina', w.x + 500, 60); g.budowla('farma-sloneczna', w.x + 700, 60);
  const krok = (y0) => { g.G = utworzGospodarke(); for (let i = 0; i < 3; i++) krokGospodarki(g.G, 1, { stan: g.m.stan, teren: rzeka(y0) }, g.W); return podsumowanie(g.G); };
  assert.equal(krok(150).woda.moc, GOSPODARKA.cytadela.woda + 9000);
  const p = krok(2000);
  assert.equal(p.woda.moc, GOSPODARKA.cytadela.woda, 'z dala od rzeki nic nie daje');
  assert.equal(p.prad.moc, GOSPODARKA.cytadela.prad + 3000 + 4500);
  assert.ok(szczegolyBudynku(g.G, g.m.stan.budowle[0].id).uwagi.some((u) => /Za daleko od rzeki/.test(u)));
});

test('mała usługa działa tylko blisko: przychodnia zastępuje szpital najbliższym domom, dalszym nie', () => {
  const g = miasto(), w = droga(g, 'E', 1950, { mieszkaniowa: 1 });
  const zasieg = (rodzaj) => {
    g.budowla(rodzaj, w.x + 120, w.y - 80); g.czas(20);
    const d = domy(g).filter((b) => b.tUslug[2] <= GOSPODARKA.zadowolenie.usluga.minuty), naj = Math.max(0, ...d.map((b) => b.x));
    g.rob({ typ: 'usun', x: g.m.stan.budowle[0].x, y: g.m.stan.budowle[0].y }); g.czas(20);
    return { ile: d.length, naj };
  };
  const maly = zasieg('przychodnia'), duzy = zasieg('szpital');
  assert.ok(maly.ile > 0, 'najbliższe domy mają opiekę');
  assert.ok(maly.naj < duzy.naj - 300, `przychodnia do ${Math.round(maly.naj)} m, szpital do ${Math.round(duzy.naj)} m`);
});

test('oczyszczalnie oddają razem najwyżej połowę zużycia miasta', () => {
  const g = miasto();
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 1040, { przemyslowa: 1 });
  g.budowla('elektrownia', w.x - 300, w.y - 100);
  g.czas(200);
  g.budowla('oczyszczalnia', w.x - 480, w.y - 80);
  let p = g.czas(5);
  const odzysk = () => p.woda.moc - GOSPODARKA.cytadela.woda, polowa = () => p.woda.zuzycie / 2;
  assert.ok(Math.abs(odzysk() - polowa()) < 0.03 * polowa(), `${odzysk()} ≈ ${polowa()}`);
  const jedna = odzysk();
  g.budowla('oczyszczalnia', w.x - 620, w.y - 80);
  p = g.czas(5);
  assert.ok(odzysk() < jedna * 1.1, 'druga nie robi wody z niczego');
  assert.match(zapowiedzBudowli(g.m, 'oczyszczalnia', 0, 0).opis, /najwyżej 50% zużycia miasta/);
  g.rob({ typ: 'usun', x: g.m.stan.budowle[0].x, y: g.m.stan.budowle[0].y });      // bez elektrowni: prądu nie starcza, budowle osobne i tak dostają pierwsze
  p = g.czas(5);
  assert.ok(odzysk() <= polowa() * 1.05);
});

/** Zapis ze starego kodu: handel przy ulicy i arterii był jedną strefą (dziś dwie), 77 sklepów, pełna obsada. */
function staryZapis(zmien = () => {}) {
  const d = JSON.parse(readFileSync(new URL('./dane/miasto-handel-laczony.json', import.meta.url), 'utf8'));
  zmien(d);
  const g = { m: wczytajMiasto(d.miasto), W: wczytajWzrost(d.wzrost), G: wczytajGospodarke(d.gospodarka) }, wejscie = (b) => dla([b])[0];
  g.sklepy = () => Object.values(g.W.strefy).filter((z) => z.typ === 'handlowa').flatMap((z) => z.e.filter((q) => q.st === 2).map((q) => `${q.b.klocek}@${Math.round(q.g[0])},${Math.round(q.g[1])}`));
  g.uzgodnij = () => uzgodnijStrefy(g.W, g.m, wejscie);
  g.czas = (s, opcje = {}) => { for (let i = 0; i < s; i++) { krokWzrostu(g.W, 1, [], opcje); krokGospodarki(g.G, 1, g.m, g.W); } return podsumowanie(g.G); };
  g.wejscie = wejscie;
  return g;
}

test('zapis sprzed zmiany układu stref: sklepy stoją dalej, bez dubli i duchów, nikt nie traci pracy', () => {
  const g = staryZapis(), przed = g.sklepy(), praca = podsumowanie(g.G).pracujacy, ludzi = g.G.L.n;
  assert.equal(przed.length, 77);
  const klucze = new Set(g.m.stan.strefy.map((s) => s.klucz));
  assert.ok(Object.keys(g.W.strefy).some((k) => !klucze.has(k)), 'zapis naprawdę ma strefę, której już nie ma');
  const u = g.uzgodnij();
  assert.deepEqual([u.stare, u.strefy, u.zostaje, u.wypadlo], [1, 2, 77, 0]);
  assert.deepEqual(Object.keys(g.W.strefy).sort(), [...klucze].sort(), 'wzrost i miasto mają te same strefy');
  assert.deepEqual(g.sklepy().sort(), przed.sort(), 'te same sklepy w tych samych miejscach');
  assert.equal(new Set(g.sklepy()).size, 77, 'bez dubli');
  const p = g.czas(3);
  assert.ok(p.pracujacy >= praca, `praca ${p.pracujacy} z ${praca}`);
  assert.equal(p.ludnosc, ludzi);
  assert.equal(budynki(g, (b) => b.typ === 'handlowa').length, 77);
  // zgodny stan zostaje bez zmian
  const stan = JSON.stringify(g.W);
  assert.equal(g.uzgodnij().stare, 0);
  assert.equal(JSON.stringify(g.W), stan);
});

test('stara strefa wyższa, niż pozwala ulica: dojrzewa i przebudowuje się zwykłym przejściem, praca zostaje', () => {
  const g = staryZapis((d) => { for (const z of Object.values(d.wzrost.strefy)) if (z.typ === 'handlowa') { z.poziom = 4; for (const q of z.e) q.p = 4; } });
  g.uzgodnij();
  const H = () => Object.values(g.W.strefy).filter((z) => z.typ === 'handlowa').sort((a, b) => a.sufit - b.sufit);
  assert.deepEqual(H().map((z) => [z.poziom, z.sufit]), [[1, 2], [4, 4]]);
  const praca = g.czas(2).pracujacy;
  let naj = praca;
  for (let i = 0; i < 40 && H()[0].poziom < 2; i++) naj = Math.min(naj, g.czas(20, { uklad: (k, q) => budynkiPoziomu(g.m, k, q).map(g.wejscie) }).pracujacy);
  assert.equal(H()[0].poziom, 2, 'strefa przy ulicy dorosła do swojego sufitu');
  assert.ok(naj > 0.9 * praca, `najmniej pracujących ${naj} z ${praca}`);
});

test('zapis w trakcie budowy: place, których strefy już nie ma, zastępuje nowy układ; drukarki wracają do pracy', () => {
  const g = staryZapis((d) => { for (const z of Object.values(d.wzrost.strefy)) if (z.typ === 'handlowa') z.e.forEach((q, i) => { if (i % 2) q.st = 0; }); });
  const stalo = g.sklepy().length, u = g.uzgodnij();
  assert.equal(u.zostaje, stalo);
  assert.ok(g.W.drukarki.every((d) => !d.cel || g.W.strefy[d.cel.k]), 'żadna drukarka nie leci do nieistniejącej strefy');
  g.czas(400);
  assert.ok(g.sklepy().length > stalo, `dobudowane: ${g.sklepy().length} z ${stalo}`);
  assert.equal(new Set(g.sklepy()).size, g.sklepy().length);
});

test('nikt nie odlatuje bez powodu, a czekających zabiera statek', () => {
  const g = miasto();
  droga(g, 'E', 520, { mieszkaniowa: 1 });
  g.czas(30);
  const { L } = g.G;
  for (let i = 0; i < 40; i++) L.flagi[i] |= WYJEZDZA;
  let p = g.czas(1);
  assert.equal(p.odlatuja, 40);
  p = g.czas(p.statek.za + 1);
  assert.equal(p.odlatuja, 0);
  assert.equal(g.G.odlecialo, 40);
});

// ------------------------------------------------------------------------------------------------ wartość miejsca i grupy

/** Teren z rzeką na północy (y > 420) i garbem w (gx, gy); drogi i strefy go nie pytają (miasto płaskie), czyta go tylko gospodarka. */
const zTerenem = (g, gx = 0, gy = 1e5, h = 40) => { g.teren = { punkt: (x, y) => ({ z: 0, woda: 420 - y }), wysokosc: (x, y) => h * Math.exp(-((x - gx) ** 2 + (y - gy) ** 2) / (2 * 140 * 140)) }; return g; };
/** Krok gospodarki z podstawionym terenem (stan miasta bez zmian). */
const czasZ = (g, s) => { const M = { stan: g.m.stan, teren: g.teren || null }; for (let i = 0; i < s; i++) krokGospodarki(g.G, 1, M, g.W, g.zd); return podsumowanie(g.G); };

test('wartość miejsca: widok, wzgórze i park podnoszą, fabryka obniża; każdy punkt ma powód; poza miastem nic', () => {
  const g = zTerenem(miasto(), 500, 60);
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[g.wylot('E').x, 0], [1300, 0]], klasa: 'ulica' });
  g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 400, y: 40 });
  czasZ(g, 60);
  const v = (x, y) => wartoscW(g.G, x, y);
  assert.ok(v(500, 60) > v(900, 60) + 8, `wzgórze ${v(500, 60)} > równina ${v(900, 60)}`);
  assert.ok(v(1100, 150) > v(1100, -150) + 3, 'bliżej rzeki drożej');
  assert.equal(v(1300, 3000), null);
  const o = opisWartosci(g.G, 500, 60);
  assert.ok(Math.abs(o.wartosc - (WARTOSC.baza + o.punkty.reduce((a, p) => a + p.pkt, 0))) < 1.5, 'suma powodów = wartość');
  assert.ok(o.punkty.some((p) => p.klucz === 'wzgorze') && o.punkty.every((p) => p.opis));
  const przed = v(1150, -60);
  g.budowla('park-sredni', 1150, -80);
  czasZ(g, 10);
  assert.ok(v(1150, 60) > przed + 8, 'park podnosi okolicę');
  const daleko = v(500, 60);
  g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: 1000, y: -40 });
  czasZ(g, 20);
  assert.ok(v(1000, 60) < v(500, 60), 'fabryka obniża');
  assert.ok(Math.abs(v(500, 60) - daleko) < 36);
  // nakładka: ta sama tablica, bez zmian nic nie liczy
  const n = nakladkaWartosci(g.G), kopia = n.dane.slice();
  assert.equal(n.dane.length, n.n * n.n);
  assert.equal(n.dane[Math.floor((60 - n.y0) / n.bok) * n.n + Math.floor((500 - n.x0) / n.bok)], 1 + Math.round(v(500, 60)));
  assert.equal(nakladkaWartosci(g.G, n), n); assert.deepEqual(n.dane, kopia);
});

test('wartość liczona po trochu dochodzi do tego samego co naraz; zmiana psuje tylko okolicę', () => {
  const g = zTerenem(miasto(), 500, 60);
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); droga(g, 'W', 1040, { przemyslowa: 1 });
  czasZ(g, 200);
  const V = g.G.wartosc, naraz = { ...g.G, wartosc: utworzWartosc() };
  krokWartosci(naraz, g.teren, true);
  for (const c of V.czynne) assert.ok(Math.abs(V.suma[c] - naraz.wartosc.suma[c]) < 1e-3);
  const n = V.policzone;
  czasZ(g, 5);
  assert.equal(V.policzone, n, 'bez zmian nic się nie liczy');
  g.budowla('park-maly', 900, -60);
  czasZ(g, 5);
  assert.ok(V.policzone > n && V.policzone - n < V.czynne.length / 2, `${V.policzone - n} z ${V.czynne.length} komórek`);
});

test('roboty: składa je fabryka, gdy jest baza; zastępują dwa etaty, wypychają ludzi powoli, bez techników i prądu stoją', () => {
  const g = miasto();
  droga(g, 'E', 520, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 1040, { przemyslowa: 1 });
  g.budowla('elektrownia', w.x - 300, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60);
  let p = g.czas(240);
  assert.equal(p.grupy.roboty.ile, 0, 'bez bazy nie ma robotów');
  const f = () => budynki(g, (b) => b.typ === 'przemyslowa'), prad = p.prad.zuzycie;
  g.budowla('baza-robotow', w.x - 600, w.y - 80);
  p = g.czas(400);
  assert.ok(p.grupy.roboty.ile > 50, `robotów ${p.grupy.roboty.ile}`);
  assert.ok(p.grupy.roboty.pracuje > 0 && p.prad.zuzycie > prad);
  for (const b of f()) { assert.ok(b.pracuje + 2 * b.roboty <= b.p + 1 || b.nadmiar > 0); assert.ok(2 * b.roboty <= b.p * GRUPY.roboty.maks + 1e-9); assert.ok(obsada(b) <= b.p); }
  assert.equal(kosztNapraw(g.G), p.grupy.roboty.pracuje * GRUPY.roboty.naprawa);
  const t = trasyRobotow(g.G);
  assert.equal(t.reduce((a, q) => a + q.ile, 0), p.grupy.roboty.pracuje, 'każdy pracujący robot ma kurs z bazy');
  // bez techników nic nie działa
  const baza = g.G.B.find((b) => b && b.kl === 'baza-robotow'), i = g.G.B.indexOf(baza);
  for (let k = 0; k < g.G.L.n; k++) if (g.G.L.praca[k] === i) g.G.L.praca[k] = -1;
  baza.p = baza.etaty = 0;
  p = g.czas(3);
  assert.equal(p.grupy.roboty.sprawne, 0);
  assert.equal(p.grupy.roboty.pracuje, 0);
  assert.equal(p.grupy.roboty.naprawy, 0, 'kto stoi, ten się nie zużywa');
  assert.ok(p.uwagi.some((u) => /Roboty stoją/.test(u)));
});

test('roboty wypierają załogę powoli: puste etaty od razu, zajęte przez kilka miesięcy, z ostrzeżeniem, zanim ludzie odlecą', () => {
  const g = miasto();
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 520, { przemyslowa: 1 });
  g.budowla('elektrownia', w.x - 410, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60); g.budowla('baza-robotow', w.x - 260, w.y - 80);
  // pełna załoga ludzi, a w bazie nagle komplet robotów
  let p;
  for (let i = 0; i < 120; i++) { p = g.czas(10); g.G.grupy.roboty = 0; if (p.wolnaPraca < 20) break; }
  const f = () => budynki(g, (b) => b.typ === 'przemyslowa'), ludzi = () => f().reduce((a, b) => a + b.pracuje, 0), etatow = f().reduce((a, b) => a + b.p, 0), n = ludzi(), odl = g.G.odlecialo;
  assert.ok(n > 0.9 * etatow, `załoga ${n} z ${etatow}`);
  g.G.podatki.stawki.roboty = g.G.podatki.stawki.roboty.map(() => 0); g.G.podatki.odczute.roboty = g.G.podatki.odczute.roboty.map(() => 0);
  g.G.grupy.roboty = 200;
  p = g.czas(60);
  assert.ok(ludzi() > 0.82 * n, `po pół miesiąca zostaje ${ludzi()} z ${n}`);
  assert.ok(p.grupy.roboty.wypieraja > 0);
  assert.ok(p.uwagi.some((u) => /Roboty przejmują etaty/.test(u)), p.uwagi.join(' | '));
  assert.equal(g.G.odlecialo, odl, 'ostrzeżenie jest przed odlotami');
  g.czas(240);
  assert.ok(ludzi() < 0.8 * n, `po dwóch i pół miesiąca ${ludzi()} z ${n}`);
});

test('patrycjusze: dopiero sławna kolonia i cenne miejsce; rezydencja z domu, służba, odlot i powrót domu do ludzi', () => {
  const g = zTerenem(miasto(), 600, 60);
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 1040, { przemyslowa: 1 });
  g.budowla('elektrownia', w.x - 300, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60); g.budowla('komisariat', w.x - 480, w.y - 60); g.budowla('straz-pozarna', w.x - 560, w.y - 60);
  let p = czasZ(g, 60);
  assert.equal(p.grupy.patrycjusze.ile, 0);
  assert.equal(p.grupy.patrycjusze.rezydencje, 0, 'młoda kolonia nikogo takiego nie przyciąga');
  g.budowla('park-maly', 640, -60);
  p = czasZ(g, 240); g.G.renoma = 90; p = czasZ(g, 120);
  const R = budynki(g, (b) => b.grupa === 'patrycjusze');
  assert.ok(R.length > 0, 'powstała rezydencja');
  assert.ok(R.every((b) => wartoscW(g.G, b.x, b.y) >= GRUPY.patrycjusze.wyjscie && b.m < b.m0));
  assert.ok(p.grupy.patrycjusze.ile > 0, 'ktoś przyleciał');
  for (let k = 0; k < g.G.L.n; k++) { const patr = !!(g.G.L.flagi[k] & PATRYCJUSZ), d = g.G.B[g.G.L.dom[k]]; if (g.G.L.dom[k]) assert.equal(d.grupa === 'patrycjusze', patr, 'każdy w swoim domu'); if (patr) assert.equal(g.G.L.praca[k], -1); }
  assert.ok(R.some((b) => b.pracuje > 0), 'służba przychodzi do pracy');
  const s = szczegolyBudynku(g.G, R[0].id);
  assert.equal(s.nazwa, 'Rezydencja');
  assert.ok(s.punkty.some((q) => q.klucz === 'miejsce') && s.punkty.some((q) => q.klucz === 'sluzba'));
  // gracz cofa zgodę: rezydencje pustoszeją i wracają do zwykłych mieszkań
  const n = p.ludnosc; ustawPatrycjuszy(g.G, false);
  const ilu = p.grupy.patrycjusze.ile;
  p = czasZ(g, 60);
  assert.ok(p.grupy.patrycjusze.ile > ilu * 0.6, `nikt nie jest wyrzucany nagle: ${p.grupy.patrycjusze.ile} z ${ilu}`);
  assert.equal(p.statek.patrycjusze, 0, 'nowi nie przylatują');
  p = czasZ(g, 700);
  assert.ok(p.grupy.patrycjusze.ile < ilu / 2, `odpływ: ${p.grupy.patrycjusze.ile} z ${ilu}`);
  assert.ok(domy(g).every((b) => b.grupa === 'patrycjusze' || (b.p === 0 && b.pracuje === 0)), 'pusta rezydencja znów jest zwykłym domem');
  assert.ok(p.ludnosc > n / 2);
});

test('dwa rodzaje robotów z miejsca pracy: fabryka — humanoidalne, magazyn — ciężkie, które biorą więcej prądu', () => {
  const g = miasto();
  droga(g, 'E', 520, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 1040, { przemyslowa: 1 });
  g.budowla('elektrownia', w.x - 300, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60); g.budowla('baza-robotow', w.x - 600, w.y - 80);
  g.czas(200); g.G.grupy.roboty = 200;
  let p = g.czas(20);
  assert.equal(p.grupy.roboty.ciezkie, 0);
  const baza = g.G.B.find((b) => b && b.kl === 'baza-robotow'), prad = szczegolyBudynku(g.G, baza.id).zuzycie.prad;
  g.budowla('magazyn', w.x - 460, w.y - 80);
  p = g.czas(20);
  assert.ok(p.grupy.roboty.ciezkie > 0 && p.grupy.roboty.humanoidalne > 0);
  assert.ok(szczegolyBudynku(g.G, baza.id).zuzycie.prad > prad);
  const t = trasyRobotow(g.G), magazyn = g.m.stan.budowle.find((b) => b.rodzaj === 'magazyn').id;
  assert.ok(t.every((q) => (q.zaklad === magazyn) === (q.rodzaj === 'ciezkie')));
});

test('przywileje: żądanie co kilka miesięcy; odmowa psuje nastrój rezydencji, zgoda kosztuje; czynsze bolą zwykłych sąsiadów', () => {
  const g = zTerenem(miasto(), 600, 60);
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 1040, { przemyslowa: 1 });
  g.budowla('elektrownia', w.x - 300, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60); g.budowla('park-maly', 640, -60);
  g.budowla('komisariat', w.x - 450, w.y - 60); g.budowla('straz-pozarna', w.x - 530, w.y - 60); g.budowla('szpital', w.x - 640, w.y - 80);
  czasZ(g, 200);
  const P = g.G.grupy.przywileje;
  let p;
  const doZadania = () => { for (let i = 0; i < 80 && !P.zadanie; i++) { g.G.renoma = 95; p = czasZ(g, 10); } assert.ok(P.zadanie, 'żądanie'); return P.zadanie; };
  const Z = doZadania();
  assert.ok(p.grupy.patrycjusze.ile >= PRZYWILEJE.odIlu);
  assert.equal(p.grupy.patrycjusze.zadanie.rodzaj, 'bal');
  assert.ok(p.uwagi.some((u) => /żądają balu/.test(u)));
  assert.ok(odpowiedzPrzywilej(g.G, true));
  assert.equal(odbierzKaseGrup(g.G), -Z.kr); assert.equal(odbierzKaseGrup(g.G), 0);
  assert.ok(P.nastroj > 0);
  assert.equal(doZadania().rodzaj, 'ulga');
  odpowiedzPrzywilej(g.G, true);
  assert.equal(czescPodatkuPatrycjuszy(g.G), 0.5);
  // brak odpowiedzi to odmowa
  doZadania(); p = czasZ(g, PRZYWILEJE.czeka + 1);
  assert.equal(P.zadanie, null);
  assert.ok(P.nastroj < -10);
  const R = budynki(g, (b) => b.grupa === 'patrycjusze' && b.mieszka)[0];
  assert.ok(szczegolyBudynku(g.G, R.id).punkty.some((q) => q.klucz === 'przywileje' && q.pkt < 0));
  assert.ok(domy(g).some((b) => b.grupa === 'ludzie' && szczegolyBudynku(g.G, b.id).punkty.some((q) => q.klucz === 'czynsz' && q.pkt < 0)));
  assert.equal(odpowiedzPrzywilej(g.G, true), false, 'nie ma na co odpowiadać');
});

test('zapis z grupami gra dalej tak samo; stary zapis bez grup — sami ludzie', () => {
  const g = zTerenem(miasto(), 600, 60);
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 1040, { przemyslowa: 1 });
  g.budowla('elektrownia', w.x - 300, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60); g.budowla('baza-robotow', w.x - 600, w.y - 80);
  g.budowla('park-maly', 640, -60);
  czasZ(g, 200); g.G.renoma = 90; czasZ(g, 100);
  assert.ok(podsumowanie(g.G).grupy.patrycjusze.ile > 0 && podsumowanie(g.G).grupy.roboty.ile > 0);
  const d = JSON.parse(JSON.stringify(zapiszGospodarke(g.G))), h = { ...g, G: wczytajGospodarke(d), zd: [] };
  const a = czasZ(g, 60), b = czasZ(h, 60);
  assert.deepEqual(b.grupy, a.grupy);
  assert.equal(b.ludnosc, a.ludnosc);
  delete d.grupy; for (const q of d.B) if (q) for (const k of ['grupa', 'm0', 'roboty', 'tanio', 'wartosc']) delete q[k];
  assert.equal(podsumowanie(wczytajGospodarke(d)).grupy.roboty.ile, 0);
});

test('żądanie gali: termin obejmuje przygotowania, najbliższy wieczór i całą galę, a graczowi zostają co najmniej 3 minuty na decyzję', () => {
  // najgorszy przypadek: przygotowania kończą się tuż po 21:00, więc gala dopiero następnego wieczoru
  const najdluzej = IMPREZY.gala.tygodni * ROZRYWKA.tydzien + AGENCI.doba + ZAJETY;
  assert.ok(PRZYWILEJE.gala >= najdluzej + 180, `termin ${PRZYWILEJE.gala} s, potrzeba ${najdluzej} s`);
});

test('biura Terra Novy: etaty z powierzchni pięter modelu, wyższy budynek daje więcej pracy, żaden nie wpada w wartość domyślną', () => {
  const l = Object.entries(GLEBOKIE_BIUR_TN); assert.ok(l.length > 3);
  for (const [k, b] of l) { assert.ok(b.kond > 0, k); const { m, p } = pojemnoscBudynku('biurowa', k, 52, 52); assert.equal(m, 0); assert.equal(p, Math.max(4, Math.round((52 * 52 * b.kond) / GOSPODARKA.naEtat.biurowa)), k); }
  const s = l.sort((a, b) => a[1].kond - b[1].kond), et = (q) => pojemnoscBudynku('biurowa', q[0], 52, 52).p; assert.ok(et(s.at(-1)) > 1.5 * et(s[0]));
});

test('moduły gospodarki są czyste: bez three, DOM i losowości rozgrywki', () => {
  const kat = new URL('../src/game/cityBuilder/', import.meta.url);
  const pliki = readdirSync(kat).filter((p) => p.startsWith('gospodarka'));
  assert.equal(pliki.length, 13);
  for (const p of pliki) {
    const kod = readFileSync(new URL(p, kat), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(kod, /from 'three|document\.|window\.|Math\.random|performance\.now|Date\.now/, p);
  }
});

test('dom w ciągu budowy przyjmuje ludzi dopiero po próbie prądu, choć druk już się skończył', () => {
  const g = miasto(); droga(g, 'E', 520, { mieszkaniowa: 1 });
  const k = Object.keys(g.W.strefy)[0], id = g.W.strefy[k].e.find((q) => q.st === 2).b.id;
  g.W.ciag = { k, id, t0: g.W.czas - 10, T: 9, gotowy: g.W.czas + 30 };
  g.czas(20); assert.equal(g.G.mapa.get(id), undefined); assert.ok(domy(g).length > 0, 'inne domy działają');
  // pionierzy zajęli już inne domy; ten jest otwarty dla następnych
  g.W.czas += 31; g.czas(20);
  const b = g.G.B[g.G.mapa.get(id)]; assert.ok(b.m > 0 && b.prad && b.woda && !b.plac && b.kl);
});
