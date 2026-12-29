// City builder — PODATKI (src/game/cityBuilder/podatki*.js): kto płaci, stawki i ich skutki, ulgi, danina, prognoza, ostrzeżenia,
// dług i pomoc, zapis, rozgrywki próbne z kontem. Miasto z prawdziwych poleceń.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { utworzMiasto, wykonaj, strefaMiasta, ramkaStrefy } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzWzrost, zastosujZmiany, budynkiPoziomu, poprzedniaStrefa, krok as krokWzrostu } from '../src/game/cityBuilder/wzrostBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { dopasujBudowle, BUDOWLE } from '../src/game/cityBuilder/budowleBudowy.js';
import { kosztDworu } from '../src/game/cityBuilder/gospodarkaPrzywileje.js';
import { GRUPY as GRUPY_LUDZI, kosztNapraw } from '../src/game/cityBuilder/gospodarkaGrupy.js';
import { GOSPODARKA } from '../src/game/cityBuilder/gospodarkaLiczby.js';
import { PRACUJE as FLAGA_PRACUJE } from '../src/game/cityBuilder/gospodarkaLudzie.js';
import { utworzGospodarke, krokGospodarki, podsumowanie, szczegolyBudynku, wolnoPoziom, brakiPoziomu, zapiszGospodarke, wczytajGospodarke } from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { BUDZET, utworzBudzet, wartoscDrog, zapiszBudzet, wczytajBudzet } from '../src/game/cityBuilder/budzetBudowy.js';
import { PODATKI, GRUPY, Z_POZIOMAMI, DECYZJE } from '../src/game/cityBuilder/podatkiLiczby.js';
import {
  MIESIAC, PRACUJE, utworzPodatki, podstawaPodatkow, przychodPodatkow, liczbaDecyzji, punktyStawki, czescStawki, tempoStawki, chetniStawki, poprawnaStawka, ustawPodatki,
  krokPodatkow, punktyDomuP, opisDomuP, mnoznikChetnych, czescRobota, czescRobotow, zarobekMiejsca, zapiszPodatki, wczytajPodatki
} from '../src/game/cityBuilder/podatkiMiasta.js';
import { krokBudzetu, bilansMiasta, prognozaPodatkow, danePodatkow, zatwierdzPodatki, sciagnijDanine, ostrzezeniaBudzetu } from '../src/game/cityBuilder/podatkiBudzetu.js';

const dla = (l) => l.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }));
/** Miasto z kontem; `gotowe` — budynki stoją od razu, bez wzrostu poziomów (bez tego: druk i rozbudowa jak w grze). */
function miasto({ konto = BUDZET.kontoStart, gotowe = true, m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 }) } = {}) {
  const g = { m, W, G: utworzGospodarke(), B: utworzBudzet(konto), zd: [] };
  g.wylot = (b) => m.stan.wezly.find((q) => q.wylot === b);
  g.rob = (p) => {
    const przed = wartoscDrog(m.stan), r = wykonaj(m, p);
    assert.ok(r.ok, `${p.typ}: ${r.blad}`);
    g.B.konto -= Math.round(Math.max(0, wartoscDrog(m.stan) - przed));
    const { dodane, usuniete } = r.zmiany.strefy;
    zastosujZmiany(W, { usuniete, dodane: dodane.map((k) => { 
      // jak na stronie: strefa o nowym kluczu przejmuje budynki poprzedniej
      const w = strefaMiasta(m, k), pop = poprzedniaStrefa(W, usuniete, w.strefa.typ, ramkaStrefy(w.strefa));
      return { klucz: k, typ: w.strefa.typ, budynki: dla(budynkiPoziomu(m, k, 1)), sufit: w.strefa.poziom, gotowa: gotowe && !pop, z: pop ? pop.klucz : null };
    }) });
  };
  g.budowla = (rodzaj, x, y) => { const q = dopasujBudowle(m.stan, rodzaj, x, y); assert.ok(q, `miejsce na ${rodzaj}`); g.rob({ typ: 'budowla', rodzaj, x: q.x, y: q.y, obrot: q.obrot }); };
  const opcje = { uklad: (k, p) => { if (!wolnoPoziom(g.G, k, p)) return null; const l = budynkiPoziomu(m, k, p); return l ? dla(l) : null; } };
  g.czas = (s) => { for (let i = 0; i < s; i++) { if (!gotowe) krokWzrostu(W, 1, [], opcje); krokGospodarki(g.G, 1, m, W); krokBudzetu(g.B, 1, g.G, m.stan, g.zd); } return podsumowanie(g.G); };
  g.stawki = (s, ulgi = {}) => zatwierdzPodatki(g.G, { stawki: { mieszkancy: s, handel: s, przemysl: s }, ulgi });
  g.bilans = () => bilansMiasta(g.G, m.stan);
  g.typ = (t) => g.G.B.filter((b) => b && b.typ === t);
  return g;
}
function droga(g, b, L, strefy = {}, klasa = 'ulica') {
  const w = g.wylot(b), d = { E: [1, 0], W: [-1, 0], N: [0, 1], S: [0, -1] }[b];
  g.rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[w.x, w.y], [w.x + d[0] * L, w.y + d[1] * L]], klasa });
  for (const [typ, s] of Object.entries(strefy)) g.rob({ typ: 'wylej', strefa: typ, x: w.x + d[0] * 300 - d[1] * 40 * s, y: w.y + d[1] * 300 + d[0] * 40 * s });
  return w;
}
const gotowePelne = new Map();
/**
 * Miasto z domami, sklepami, fabrykami, mediami i usługami po `s` sekundach. Buduje się raz na `s`, dalej kopie z zapisu na tym samym
 * planie miasta — test, który stawia drogi, bierze `swieze`.
 */
function pelne(s, swieze = false) {
  if (!swieze) {
    if (!gotowePelne.has(s)) gotowePelne.set(s, pelne(s, true));
    const w = gotowePelne.get(s), g = miasto({ m: w.m, W: w.W });
    g.G = wczytajGospodarke(zapiszGospodarke(w.G)); g.B = wczytajBudzet(zapiszBudzet(w.B));
    g.czas(1);
    return g;
  }
  const g = miasto({ konto: 5_000_000 });
  droga(g, 'E', 1040, { mieszkaniowa: 1, handlowa: -1 }); const w = droga(g, 'W', 1040, { przemyslowa: -1 });       // budowle stają po drugiej stronie drogi niż fabryki
  g.budowla('elektrownia', w.x - 300, w.y - 100); g.budowla('stacja-mediow', w.x - 120, w.y - 60);
  g.budowla('komisariat', w.x - 500, w.y - 60); g.budowla('straz-pozarna', w.x - 600, w.y - 60); g.budowla('szpital', w.x - 720, w.y - 90);
  g.czas(s);
  return g;
}
const wszystkie = (s) => ({ mieszkancy: Array(4).fill(s), handel: Array(4).fill(s), przemysl: Array(4).fill(s) });
const suma = (t) => t.reduce((a, v) => a + v, 0);

test('płacą mieszkańcy domów i obsadzone etaty: pusta cytadela i puste budynki nie dają nic', () => {
  const g = miasto();
  g.czas(5);
  assert.equal(g.bilans().podatki.razem, 0, 'pionierzy w cytadeli nie płacą');
  droga(g, 'W', 520, { przemyslowa: 1 });
  g.G.L.flagi.fill(0);                                                          // nikt nie szuka pracy
  g.czas(3);
  assert.ok(g.typ('przemyslowa').length > 5);
  assert.equal(g.typ('przemyslowa').reduce((s, b) => s + b.pracuje, 0), 0);
  assert.equal(g.bilans().podatki.razem, 0, 'puste fabryki nie płacą');
  const h = miasto();
  droga(h, 'E', 520, { mieszkaniowa: 1 });
  h.czas(40);
  const V = podstawaPodatkow(h.G.podatki, h.G);
  assert.equal(suma(V.pracuja) + suma(V.bezrob), 300, 'dzieci i starsi nie są podatnikami');
  assert.equal(suma(V.pracuja), 300);
  const T = V.zarobek[0] * PODATKI.stawka.zwykla / 100;
  assert.ok(V.zarobek[0] > 75 && V.zarobek[0] < 100, `zarobek ${V.zarobek[0]}`);
  assert.equal(h.bilans().podatki.mieszkancy, Math.round(300 * T));
  // stracona praca: bezrobotny płaci część
  const dom = h.typ('mieszkaniowa').find((b) => b.zatrudnieni > 3), przed = h.bilans().podatki.mieszkancy;
  dom.zatrudnieni -= 3; h.G.podatki.pamiec = null;
  assert.equal(h.bilans().podatki.mieszkancy, Math.round(297 * T + 3 * T * PODATKI.bezPracy));
  assert.ok(h.bilans().podatki.mieszkancy < przed);
  assert.equal(PRACUJE, FLAGA_PRACUJE);
});

test('zakład bez prądu albo wody nie płaci, budowle miejskie i port nigdy', () => {
  const g = pelne(300), P = g.G.podatki, V = podstawaPodatkow(P, g.G);
  assert.equal(suma(V.przemysl), g.typ('przemyslowa').reduce((s, b) => s + b.pracuje, 0));
  assert.equal(suma(V.handel), g.typ('handlowa').reduce((s, b) => s + b.pracuje, 0));
  assert.ok(g.typ('usluga').some((b) => b.pracuje > 0), 'budowle mają ludzi, ale nie ma ich w podstawie');
  const f = g.typ('przemyslowa').filter((b) => b.pracuje > 0), przed = g.bilans().podatki.przemysl;
  f[0].prad = false; f[1].woda = false; P.pamiec = null;
  const V2 = podstawaPodatkow(P, g.G);
  assert.equal(V2.bezMediow, f[0].pracuje + f[1].pracuje);
  assert.ok(g.bilans().podatki.przemysl < przed);
});

test('wyższy poziom płaci więcej z tej samej stawki; stawki osobno dla grup i poziomów', () => {
  for (const g of Z_POZIOMAMI) for (let i = 1; i < 4; i++) assert.ok(PODATKI.podstawa[g][i] > PODATKI.podstawa[g][i - 1]);
  const V = podstawaPodatkow(utworzPodatki(), { ...utworzGospodarke(), B: [] });
  V.pracuja = [100, 100, 0, 0]; V.przemysl = [50, 0, 0, 10];
  const zero = liczbaDecyzji(Object.fromEntries(DECYZJE.map((d) => [d, false])));
  const s = wszystkie(10); s.mieszkancy = [0, 10, 0, 0]; s.przemysl[3] = 20;
  const R = przychodPodatkow(V, s, zero);
  assert.deepEqual(R.poziomy.mieszkancy, [0, 100 * PODATKI.zarobek.zwykly / 10, 0, 0]);
  assert.equal(R.poziomy.przemysl[3], Math.round(10 * PODATKI.podstawa.przemysl[3] / 5));
  assert.equal(R.razem, R.mieszkancy + R.handel + R.przemysl);
});

test('mieszkaniec zarabia według wartości miejsca, nie poziomu domu, i ma jedną stawkę', () => {
  const g = pelne(300), P = g.G.podatki, m = (w) => { if (w !== null) g.G.wartosc.suma.fill(w); P.pamiec = null; return g.bilans().podatki.mieszkancy; };
  const Z = PODATKI.zarobek, zwykle = m(Z.wartosc), n = suma(podstawaPodatkow(P, g.G).pracuja), bez = suma(podstawaPodatkow(P, g.G).bezrob);
  assert.equal(zwykle, Math.round((n + bez * PODATKI.bezPracy) * Z.zwykly / 10));
  assert.ok(m(80) > zwykle * 1.3 && m(10) < zwykle * 0.7);
  assert.equal(zarobekMiejsca(0) > 0, true);
  m(Z.wartosc); for (const b of g.typ('mieszkaniowa')) b.poziom = 3; P.pamiec = null;
  assert.ok(Math.abs(g.bilans().podatki.mieszkancy - zwykle) <= 1, 'wyższy dom, ten sam zarobek');
  g.G.wartosc = undefined; P.pamiec = null; assert.ok(Math.abs(g.bilans().podatki.mieszkancy - zwykle) <= 1, 'bez wartości miejsca — zwykła');
  // stary zapis z rozbiciem na poziomy: średnia
  const d = zapiszPodatki(P); d.stawki.mieszkancy = [8, 10, 12, 14]; d.odczute.mieszkancy = [8, 10, 12, 14]; d.stawki.handel = [8, 10, 12, 14];
  const W = wczytajPodatki(d);
  assert.deepEqual(W.stawki.mieszkancy, [11, 11, 11, 11]); assert.deepEqual(W.odczute.mieszkancy, [11, 11, 11, 11]); assert.deepEqual(W.stawki.handel, [8, 10, 12, 14]);
});

test('krzywe reakcji: przy zwykłej stawce zero skutków, dalej jednostajnie w dobrą albo złą stronę', () => {
  const Z = PODATKI.stawka.zwykla, bez = liczbaDecyzji({ osadnicy: 0, bezrobotni: 0, zaklady: 0, przelot: 0 });
  assert.equal(punktyStawki(Z), 0); assert.equal(czescStawki(Z), 1); assert.equal(tempoStawki(Z), 1); assert.equal(chetniStawki(Z, bez), 1);
  for (let s = 0.5; s <= 20; s += 0.5) {
    assert.ok(punktyStawki(s) < punktyStawki(s - 0.5), `punkty przy ${s}`);
    assert.ok(czescStawki(s) <= czescStawki(s - 0.5)); assert.ok(tempoStawki(s) < tempoStawki(s - 0.5)); assert.ok(chetniStawki(s, bez) < chetniStawki(s - 0.5, bez));
  }
  assert.equal(poprawnaStawka(99), PODATKI.stawka.max); assert.equal(poprawnaStawka(-3), 0); assert.equal(poprawnaStawka(7.3), 7.5); assert.equal(poprawnaStawka('x'), Z);
});

test('skutek stawki narasta: zaraz po zmianie prawie nic, po kilku minutach pełny; powód widać w domu', () => {
  const g = pelne(600), P = g.G.podatki, dom = g.typ('mieszkaniowa').find((b) => b.mieszka > 5);
  const pkt = () => szczegolyBudynku(g.G, dom.id).punkty.find((q) => q.klucz === 'podatki');
  assert.equal(pkt(), undefined, 'zwykła stawka — bez punktów');
  g.stawki(16);
  g.czas(3);
  const zaraz = pkt()?.pkt ?? 0, pelny = punktyStawki(16);
  assert.ok(zaraz > pelny * 0.2, `zaraz ${zaraz}, pełny ${pelny}`);
  let pop = P.punkty[0];
  for (let i = 0; i < 300; i++) { g.czas(1); assert.ok(P.punkty[0] <= pop + 1e-9); pop = P.punkty[0]; }
  assert.ok(Math.abs(P.punkty[0] - pelny) < 0.5);
  assert.match(pkt().opis, /wysoki podatek 16%/);
  g.stawki(4); g.czas(400);
  assert.ok(pkt().pkt > 5); assert.match(pkt().opis, /niski podatek 4%/);
});

test('wysoki podatek: gorsze zadowolenie i renoma, mniej chętnych, firmy zwalniają — ale nie wszystkich naraz; niski odwrotnie', () => {
  const graj = (s) => { const g = pelne(600); g.stawki(s); g.czas(20); const zaraz = podsumowanie(g.G).pracujacy; g.czas(340); return { ...podsumowanie(g.G), zaraz, g }; };
  const n = graj(4), z = graj(10), w = graj(20);
  assert.ok(n.zadowolenie > z.zadowolenie && z.zadowolenie > w.zadowolenie + 15, `${n.zadowolenie} > ${z.zadowolenie} > ${w.zadowolenie}`);
  assert.ok(z.renoma > w.renoma + 8);
  assert.ok(n.ludnosc >= z.ludnosc && z.ludnosc > w.ludnosc, `${n.ludnosc} ≥ ${z.ludnosc} > ${w.ludnosc}`);
  const praca = (q) => suma(podstawaPodatkow(q.g.G.podatki, q.g.G).przemysl);
  assert.ok(praca(w) < praca(z) * 0.85, `${praca(w)} z ${praca(z)}`);
  assert.ok(w.zaraz > z.zaraz * 0.9, 'po 20 s prawie wszyscy jeszcze pracują');
  assert.ok(szczegolyBudynku(w.g.G, w.g.typ('przemyslowa').find((b) => b.prad && b.woda).id).uwagi.some((u) => /Wysoki podatek/.test(u)));
  for (const b of w.g.typ('przemyslowa')) if (b.prad && b.woda) assert.ok(b.pracuje <= Math.ceil(b.p * w.g.G.podatki.etaty.przemysl[0]) + 1);
});

test('rozbudowa firm: strefa odkłada, przy niskim podatku szybciej, przy wysokim prawie stoi', () => {
  const ile = (s) => {
    const P = utworzPodatki(), G = { B: [], strefy: new Map([['f', { typ: 'przemyslowa', poziom: 1, przebudowa: false }]]) };
    ustawPodatki(P, { stawki: wszystkie(s) }); for (const g of GRUPY) P.odczute[g].fill(s);
    let t = 0; while (t < 5000 && !(P.kapital.f?.[1] >= 1)) { krokPodatkow(P, G, 1); t++; }
    return t;
  };
  const [n, z, w] = [ile(0), ile(10), ile(20)];
  assert.ok(Math.abs(z - PODATKI.rozbudowa.czas) <= 1); assert.ok(n <= z / 2 + 1); assert.ok(w > z * 6);
  const g = miasto(); droga(g, 'W', 520, { przemyslowa: 1 }, 'aleja');
  g.czas(10);
  const k = Object.keys(g.W.strefy)[0];
  assert.ok(brakiPoziomu(g.G, k, 2).some((t) => /firmy odłożyły na rozbudowę \d+%/.test(t)));
  g.czas(120);
  assert.ok(!brakiPoziomu(g.G, k, 2).some((t) => /odłożyły/.test(t)));
  // przebudowa drogi obok zmienia klucz strefy, ale nie kasuje oszczędności
  const wjazd = g.wylot('W');
  g.rob({ typ: 'klasa', x: wjazd.x - 200, y: wjazd.y, klasa: 'arteria' }); g.czas(3);
  const nowe = Object.keys(g.W.strefy).filter((q) => q !== k);
  assert.ok(nowe.length > 0 && !g.W.strefy[k], 'strefa ma nowy klucz');
  assert.ok(nowe.some((q) => !brakiPoziomu(g.G, q, 2).some((t) => /odłożyły/.test(t))));
});

test('miesiąc liczy się od średniej stawki: podbicie na ostatnią sekundę nic nie daje', () => {
  assert.equal(MIESIAC, BUDZET.miesiacS);
  const g = pelne(600), b = pelne(600), n = g.G.podatki.historia.length;
  g.czas(105); b.czas(105);
  g.stawki(20); g.czas(20); b.czas(20);
  const h = g.G.podatki.historia, hb = b.G.podatki.historia;
  assert.equal(h.length, n + 1);
  const sztuczka = (h.at(-1).mieszkancy + h.at(-1).przemysl) / (hb.at(-1).mieszkancy + hb.at(-1).przemysl);
  assert.ok(sztuczka > 1 && sztuczka < 1.15, `przychód × ${sztuczka.toFixed(2)}`);
  assert.equal(g.B.miesiace, h.length, 'każdy miesiąc rozliczony raz');
  assert.equal(h.at(-1).konto, g.B.konto);
});

test('historia: konto = poprzednie + różnica + danina − budowa', () => {
  const g = pelne(300, true);
  sciagnijDanine(g.G, g.B); droga(g, 'N', 300); g.czas(240);
  const h = g.G.podatki.historia;
  assert.ok(h.some((w) => w.danina > 0)); assert.ok(h.at(-2).budowa > 0 || h.at(-1).budowa > 0);
  for (const w of h) assert.equal(w.roznica, w.mieszkancy + w.patrycjusze + w.handel + w.przemysl + w.roboty + w.przelot + w.rozrywka - w.koszty, 'koszty z historii to wszystkie wiersze bilansu');
  for (let i = 1; i < h.length; i++) assert.equal(h[i].konto, h[i - 1].konto + h[i].roznica + h[i].danina - h[i].budowa);
});

test('ulgi: osadnicy i nowe zakłady nie płacą przez kilka miesięcy, bezrobotni wcale; każda coś daje', () => {
  const g = pelne(240), P = g.G.podatki, V = podstawaPodatkow(P, g.G);
  const R = (u) => przychodPodatkow(V, P.stawki, liczbaDecyzji({ osadnicy: false, bezrobotni: false, zaklady: false, przelot: false, ...u }), 100);
  const bez = R({});
  assert.equal(R({ osadnicy: true }).mieszkancy, 0, 'po czterech minutach wszyscy są nowi');
  assert.equal(R({ zaklady: true }).przemysl, 0);
  assert.ok(Math.abs(bez.mieszkancy - R({ bezrobotni: true }).mieszkancy - R({ bezrobotni: true }).ulgi.bezrobotni) <= 1);
  assert.equal(R({ przelot: true }).przelot, 100 * PODATKI.przelot.kr);
  const obie = R({ bezrobotni: true, osadnicy: true });
  assert.equal(obie.ulgi.bezrobotni + obie.ulgi.osadnicy, bez.mieszkancy, 'nikt nie dostaje ulgi dwa razy');
  // po czasie ulga wygasa dla dawnych
  g.czas(PODATKI.ulgi.zaklady.miesiecy * MIESIAC + 60);
  const V2 = podstawaPodatkow(P, g.G);
  assert.equal(suma(V2.nowePrzemysl), 0);
  assert.ok(suma(V2.nowiPracuja) < suma(V2.pracuja) * 0.7);
  const z = (u) => chetniStawki(10, liczbaDecyzji({ osadnicy: 0, bezrobotni: 0, zaklady: 0, przelot: 0, ...u }));
  assert.ok(z({ osadnicy: 1 }) > 1 && z({ przelot: 1 }) < 1);
  // ulga dla bezrobotnych łagodzi bezrobocie
  zatwierdzPodatki(g.G, { ulgi: { bezrobotni: true } }); g.czas(600);
  assert.ok(Math.abs(punktyDomuP(g.G.podatki, { poziom: 1, pracownicy: 10, zatrudnieni: 10 }) - PODATKI.ulgi.bezrobotni.pkt) < 0.1);
  assert.ok(Math.abs(punktyDomuP(g.G.podatki, { poziom: 1, pracownicy: 10, zatrudnieni: 0 }) - PODATKI.ulgi.bezrobotni.pkt - PODATKI.ulgi.bezrobotni.pktBezPracy) < 0.1);
});

test('danina kryzysowa: gotówka od razu, złość narasta w domach i mija, następna dopiero po przerwie', () => {
  const g = pelne(600), konto = g.B.konto, zad = podsumowanie(g.G).zadowolenie, spokoj = wczytajGospodarke(zapiszGospodarke(g.G));
  const v = sciagnijDanine(g.G, g.B);
  assert.equal(v, Math.round((g.G.sumy.pracownicy - g.G.B[0].pracownicy) * PODATKI.danina.kr));
  assert.equal(g.B.konto, konto + v);
  assert.equal(sciagnijDanine(g.G, g.B), 0, 'drugi raz nie wolno');
  g.czas(60);
  assert.ok(podsumowanie(g.G).zadowolenie < zad - 5);
  assert.match(szczegolyBudynku(g.G, g.typ('mieszkaniowa').find((b) => b.mieszka > 5).id).punkty.find((q) => q.klucz === 'podatki').opis, /danin/);
  g.czas(PODATKI.danina.przerwa * MIESIAC); krokGospodarki(spokoj, 60 + PODATKI.danina.przerwa * MIESIAC, g.m, g.W);
  const po = podsumowanie(g.G).zadowolenie, bez = podsumowanie(spokoj).zadowolenie;
  assert.ok(Math.abs(po - bez) <= 3, `po przerwie ${po}, bez daniny ${bez}`);
  assert.ok(sciagnijDanine(g.G, g.B) > 0);
  assert.equal(sciagnijDanine(utworzGospodarke(), utworzBudzet()), 0, 'pusta kolonia nie ma z czego');
});

test('prognoza przed zatwierdzeniem nic nie zmienia, a „od razu” i „potem” zgadzają się z tym, co się stanie', () => {
  // jedno miasto, a z niego kopie: bliźniak bez zmiany i po jednej na stawkę (miasto dalej rośnie, więc liczy się różnica między nimi)
  const g = pelne(1500), zapis = JSON.stringify(zapiszGospodarke(g.G));
  const kopia = () => { const G = wczytajGospodarke(JSON.parse(zapis)); krokGospodarki(G, 1, g.m, g.W); return G; };
  const dalej = (G) => { krokGospodarki(G, 480, g.m, g.W); return { R: bilansMiasta(G, g.m.stan).podatki.razem, zad: podsumowanie(G).zadowolenie }; };
  const spokoj = dalej(kopia());
  for (const s of [6, 14, 17, 20]) {
    const G = kopia(), przed = JSON.stringify(zapiszPodatki(G.podatki)), projekt = { stawki: wszystkie(s), ulgi: { ...G.podatki.ulgi } };
    const q = prognozaPodatkow(G, g.m.stan, projekt);
    assert.equal(JSON.stringify(zapiszPodatki(G.podatki)), przed);
    assert.equal(q.teraz.roznica, bilansMiasta(G, g.m.stan).roznica);
    zatwierdzPodatki(G, projekt);
    assert.equal(bilansMiasta(G, g.m.stan).roznica, q.odRazu.roznica, 'od razu — co do kredytu');
    const w = dalej(G), wyszlo = w.R / spokoj.R, mialo = q.potem.przychod.razem / q.teraz.przychod.razem;
    assert.ok(Math.abs(wyszlo - mialo) < 0.15, `${s}%: wyszło × ${wyszlo.toFixed(2)}, prognoza × ${mialo.toFixed(2)}`);
    const zad = w.zad - spokoj.zad, dz = q.zadowolenie.potem - q.zadowolenie.teraz;
    assert.ok(Math.abs(zad - dz) < 9, `${s}%: zadowolenie ${zad}, prognoza ${dz}`);
  }
});

test('ostrzeżenie o deficycie: na ile starczy pieniędzy i główny powód', () => {
  const g = pelne(600);
  assert.ok(g.bilans().roznica > 0);
  assert.deepEqual(ostrzezeniaBudzetu(g.G, g.B, g.bilans()), []);
  g.stawki(0); g.czas(130);
  g.B.konto = 100_000;
  const o = danePodatkow(g.G, g.B, g.m.stan).ostrzezenia;
  assert.equal(o.length, 1);
  assert.match(o[0].tekst, /Miasto traci .* Pieniędzy starczy na \d+ mies.* Główny powód: wszystkie stawki są na 0%\.$/);
  // powód zgadza się z tym, co panel pokazuje teraz, także długo po zmianie
  const powod = () => danePodatkow(g.G, g.B, g.m.stan).ostrzezenia[0]?.tekst.split('Główny powód: ')[1];
  g.czas(MIESIAC * 3);
  assert.equal(powod(), 'wszystkie stawki są na 0%.');
  g.stawki(1);
  assert.match(powod(), /^stawki niższe niż zwykłe 10% \(mieszkańcy, handel i biura, przemysł\)\.$/);
  zatwierdzPodatki(g.G, { stawki: { mieszkancy: 0, handel: 2, przemysl: 2 } });
  assert.equal(powod(), 'stawka 0% (mieszkańcy).');
  g.stawki(10, { osadnicy: true, bezrobotni: true, zaklady: true });
  for (const b of g.G.B) if (b) b.od = g.G.czas;
  g.G.L.od.fill(g.G.czas); g.G.podatki.pamiec = null;
  assert.match(powod(), /^ulgi, które kosztują [\d\s]+ kr\.$/);
  // drogie budowle przy zwykłych stawkach: kwoty te same co w tabeli
  const d = miasto({ konto: 9_000_000 }); droga(d, 'E', 520, { mieszkaniowa: 1 }); droga(d, 'W', 1040);
  const z = d.wylot('W'); for (let i = 0; i < 3; i++) d.budowla('szpital', z.x - 250 - 220 * i, z.y - 90);
  d.czas(60);
  const t = danePodatkow(d.G, d.B, d.m.stan), zdanie = t.ostrzezenia[0].tekst.replaceAll('\u00a0', '');
  assert.match(zdanie, new RegExp(`utrzymanie budowli \\(${t.bilans.koszty[1][1]} kr\\), a wszystkie wpływy to ${t.przychod.razem} kr`));

  const h = miasto(); droga(h, 'E', 520); h.czas(5);
  assert.match(danePodatkow(h.G, h.B, h.m.stan).ostrzezenia[0].tekst, /czekają w cytadeli na domy/);
  h.B.konto = -10;
  assert.match(danePodatkow(h.G, h.B, h.m.stan).ostrzezenia[0].tekst, /Konto poniżej zera\. Jeszcze 3 miesiące i Terra Nova spłaci dług/);
});

test('złe decyzje: trzy miesiące pod kreską — pomoc Terra Novy i utrata renomy, drugi raz — bankructwo', () => {
  const g = miasto();
  // całe pieniądze w szerokie drogi i budowle, żadnych stref
  droga(g, 'E', 2600, {}, 'arteria'); droga(g, 'N', 1900, {}, 'arteria');
  g.budowla('elektrownia', g.wylot('E').x + 500, 120);
  assert.ok(g.B.konto < 60_000, `zostało ${g.B.konto}`);
  g.B.konto = Math.min(g.B.konto, 20_000);
  g.G.renoma = 60;
  while (!g.zd.some((z) => z.typ === 'pomoc') && g.B.miesiace < 20) g.czas(MIESIAC);
  assert.deepEqual(g.zd.filter((z) => z.typ !== 'miesiac').map((z) => z.typ), ['dlug', 'dlug', 'pomoc']);
  assert.equal(g.B.konto, BUDZET.dlug.pomoc);
  assert.equal(g.G.renoma, 60 - PODATKI.pomocRenoma);
  while (!g.B.przegrana && g.B.miesiace < 60) g.czas(MIESIAC);
  assert.ok(g.B.przegrana);
  assert.equal(g.zd.filter((z) => z.typ === 'bankructwo').length, 1);
  g.czas(MIESIAC * 2);
  assert.equal(g.zd.filter((z) => z.typ === 'bankructwo').length, 1, 'jedno zdarzenie');
});

test('początek nie jest pułapką: z pustym kontem wystarczy jedna ulica z domami', () => {
  const g = miasto();
  droga(g, 'E', 520, { mieszkaniowa: 1 });
  g.B.konto = 0;
  g.czas(MIESIAC * 5);
  assert.ok(g.B.konto > 0, `konto ${g.B.konto}`);
  assert.equal(g.B.podKreska, 0);
  // nawet za długie drogi da się odratować strefą przy nich (strefa nic nie kosztuje)
  const h = miasto(), w = droga(h, 'E', 2600, {}, 'arteria');
  h.B.konto = 0; h.czas(MIESIAC);
  assert.ok(h.B.konto < 0);
  h.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: w.x + 400, y: w.y + 60 }); h.rob({ typ: 'wylej', strefa: 'przemyslowa', x: w.x + 400, y: w.y - 60 });
  h.czas(MIESIAC * 8);
  assert.ok(h.bilans().roznica > 0, `różnica ${h.bilans().roznica}`);
  assert.ok(!h.B.przegrana);
});

test('rozgrywka próbna z kontem: przy zwykłej stawce miasto się utrzymuje i rośnie, przy zerowej traci, przy najwyższej stoi', () => {
  const graj = (s) => {
    const g = miasto({ gotowe: false }); g.stawki(s);
    const E = droga(g, 'E', 1040, { mieszkaniowa: 1 }), Z = g.wylot('W');
    g.czas(120); droga(g, 'W', 1040, { przemyslowa: -1 });
    g.czas(120); g.rob({ typ: 'wylej', strefa: 'handlowa', x: E.x + 300, y: E.y - 40 });
    g.czas(240); g.budowla('stacja-mediow', Z.x - 100, Z.y - 60); g.budowla('elektrownia', Z.x - 300, Z.y - 90);
    g.czas(240); droga(g, 'N', 900, { mieszkaniowa: 1 }, 'aleja'); const N = g.wylot('N'); g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: N.x + 60, y: N.y + 500 });
    g.czas(300); g.budowla('komisariat', Z.x - 500, Z.y - 60); g.budowla('straz-pozarna', Z.x - 600, Z.y - 60); g.budowla('szpital', Z.x - 720, Z.y - 90); g.budowla('stacja-mediow', Z.x - 160, Z.y - 60);
    const min = g.B.konto; g.czas(480);
    return { g, min, p: podsumowanie(g.G), r: g.bilans().roznica };
  };
  const z = graj(10), zero = graj(0), max = graj(20);
  assert.ok(z.p.ludnosc > 4500, `mieszkańców ${z.p.ludnosc}`);
  assert.ok(z.min > 0, `konto po wszystkich zakupach ${z.min}`);
  assert.ok(z.g.G.podatki.historia.slice(2).every((h) => h.roznica > 0), 'każdy miesiąc na plusie');
  assert.ok(z.r > 30_000 && z.r < 120_000, `różnica ${z.r}`);
  assert.ok(zero.r < -10_000); assert.ok(zero.p.ludnosc >= z.p.ludnosc * 0.95);
  assert.ok(max.p.ludnosc < z.p.ludnosc / 2); assert.ok(max.r < z.r / 2);
});

test('rozrywka w bilansie: wpływy z kasyn i hoteli, bilety na konto, imprezy w historii; bez rozrywki nic się nie zmienia', () => {
  const g = pelne(300), G = g.G, bez = g.bilans();
  delete G.rozrywka;
  assert.equal(g.bilans().roznica, bez.roznica); assert.equal(g.bilans().rozrywka, 0);
  G.rozrywka = { tempo: { miasteczko: 1000, kasyna: 2500, hotele: 0 }, miesiacTeraz: { miasteczko: 900, kasyna: 2000, hotele: 0, imprezy: -3000 }, kasa: 0 };
  const b = g.bilans();
  assert.equal(b.roznica, bez.roznica + 3500);
  assert.equal(b.przychod.reduce((s, w) => s + w[1], 0), b.podatki.razem + 3500, 'wiersze sumują się do wpływów');
  const q = prognozaPodatkow(G, g.m.stan, { stawki: G.podatki.stawki, ulgi: G.podatki.ulgi });
  assert.equal(q.rozrywka, 3500); assert.equal(q.teraz.roznica, b.roznica); assert.equal(q.odRazu.roznica, b.roznica);
  // impreza: koszt zszedł z konta przy zamówieniu, bilety czekają w kasie
  const konto0 = g.B.konto, nr = g.B.miesiace; g.B.konto -= 5000; G.rozrywka.kasa = 2000;
  krokBudzetu(g.B, 1, G, g.m.stan);
  assert.equal(g.B.konto, konto0 - 3000); assert.equal(G.rozrywka.kasa, 0);
  krokBudzetu(g.B, MIESIAC - 1, G, g.m.stan);
  assert.equal(g.B.miesiace, nr + 1);
  const h = G.podatki.historia.at(-1), p = G.podatki.historia.at(-2);
  assert.deepEqual([h.rozrywka, h.imprezy, h.budowa], [2900, -3000, 0]);
  assert.equal(h.konto, p.konto + h.roznica + h.danina + h.imprezy - h.budowa);
  assert.equal(h.roznica, h.mieszkancy + h.handel + h.przemysl + h.przelot + h.rozrywka - h.drogi - h.budowle);
  assert.equal(G.rozrywka.miesiacTeraz.kasyna, 0, 'nowy miesiąc od zera');
  // powód deficytu liczy wpływy z rozrywki
  G.rozrywka.tempo.kasyna = 1e6; g.stawki(0);
  assert.deepEqual(ostrzezeniaBudzetu(G, g.B, g.bilans()), [], 'kasyna utrzymują miasto');
});

test('śpiące grupy: bez patrycjuszy i robotów nie ma ich suwaka, wiersza ani kosztu, a ich stawka niczego nie zmienia', () => {
  const g = pelne(300), d = danePodatkow(g.G, g.B, g.m.stan), b = g.bilans();
  assert.deepEqual(d.grupy.map((q) => q.klucz), ['mieszkancy', 'handel', 'przemysl']);
  assert.ok(![...b.przychod, ...b.koszty].some((w) => /patrycj|obot/i.test(w[0])));
  zatwierdzPodatki(g.G, { stawki: { patrycjusze: 20, roboty: 60 } }); g.czas(300);
  const s = pelne(300); s.czas(300);
  assert.equal(g.B.konto, s.B.konto); assert.equal(g.G.L.n, s.G.L.n);
});

test('patrycjusze: płacą od majątku i wartości miejsca, wysoka stawka zniechęca ich mocniej niż ludzi', () => {
  const g = pelne(600), P = g.G.podatki, dom = g.typ('mieszkaniowa').find((b) => b.mieszka > 5);
  g.G.wartosc.suma.fill(80); P.pamiec = null;
  const przed = g.bilans().podatki;
  dom.grupa = 'patrycjusze'; dom.pracownicy = dom.zatrudnieni = 0; g.G.sumy.patrycjusze = dom.mieszka; P.pamiec = null;
  const V = podstawaPodatkow(P, g.G), R = g.bilans().podatki, A = PODATKI.patrycjusz;
  assert.equal(V.patrycjusze, dom.mieszka);
  assert.equal(R.patrycjusze, Math.round(0.1 * A.majatek * dom.mieszka * (A.przyZerze + 0.8 * (A.przyStu - A.przyZerze))));
  assert.ok(R.mieszkancy < przed.mieszkancy, 'nie płacą drugi raz jako mieszkańcy');
  g.G.wartosc.suma.fill(100); P.pamiec = null; assert.ok(g.bilans().podatki.patrycjusze > R.patrycjusze);
  assert.ok(danePodatkow(g.G, g.B, g.m.stan).grupy.some((q) => q.klucz === 'patrycjusze' && !q.rozbicie));
  // odczuwanie: ta sama stawka, mocniejsza reakcja; danina i ulgi ich nie dotyczą
  for (const k of ['mieszkancy', 'patrycjusze']) { P.stawki[k].fill(14); P.odczute[k].fill(14); }
  krokPodatkow(P, g.G, 1);
  const czlowiek = { poziom: 1, pracownicy: 1, zatrudnieni: 1 };
  assert.ok(punktyDomuP(P, dom) < punktyDomuP(P, czlowiek) - 3);
  assert.ok(mnoznikChetnych(P, g.G, 'patrycjusze') < mnoznikChetnych(P, g.G));
  assert.match(opisDomuP(P, dom, punktyDomuP(P, dom)), /wysoki podatek 14%/);
  P.zlosc = 1; krokPodatkow(P, g.G, 1);
  assert.ok(punktyDomuP(P, dom) > punktyDomuP(P, czlowiek), 'złość za daninę tylko u ludzi');
  const q = prognozaPodatkow(g.G, g.m.stan, { stawki: { patrycjusze: Array(4).fill(20) }, ulgi: P.ulgi });
  assert.ok(q.odRazu.przychod.patrycjusze > q.teraz.przychod.patrycjusze);
  assert.equal(q.odRazu.przychod.mieszkancy, q.teraz.przychod.mieszkancy, 'reszta stawek bez zmian');
  assert.ok(q.uwagi.some((t) => /Nowi patrycjusze prawie przestaną/.test(t)));
});

test('roboty: podatek za pracującego, zwykły podatek od zajętych etatów, koszt baz i napraw osobno; stawka reguluje, ilu ich jest', () => {
  assert.equal(PODATKI.etatyRobota, GRUPY_LUDZI.roboty.naEtaty);
  const g = pelne(600), P = g.G.podatki, f = g.typ('przemyslowa').filter((b) => b.prad && b.woda && b.p >= 40), przed = g.bilans();
  assert.ok(f.length > 2);
  for (const b of f) { b.roboty = 10; b.pracuje = Math.min(b.pracuje, b.p - 20); }
  const G2 = g.G.grupy;
  Object.assign(G2, { roboty: 40 * f.length, miejsc: 40 * f.length, sprawne: 40 * f.length, pracuje: 10 * f.length }); P.pamiec = null;
  const b = g.bilans(), V = podstawaPodatkow(P, g.G);
  assert.equal(V.roboty, 10 * f.length); assert.equal(b.podatki.roboty, V.roboty * PODATKI.robot.zwykla);
  assert.equal(suma(V.przemysl), g.typ('przemyslowa').reduce((s, q) => s + (q.prad && q.woda ? Math.min(q.p, q.pracuje + (q.roboty || 0) * 2) : 0), 0));
  const koszt = b.koszty.find((w) => w[0] === 'Roboty: bazy i naprawy')[1];
  assert.equal(koszt, kosztNapraw(g.G));
  assert.equal(b.roznica, b.przychod.reduce((s, w) => s + w[1], 0) - b.koszty.reduce((s, w) => s + w[1], 0));
  const d = danePodatkow(g.G, g.B, g.m.stan);
  assert.deepEqual(d.roboty, { wplyw: b.podatki.roboty, koszt });
  assert.ok(d.grupy.find((q) => q.klucz === 'roboty').kredyty);
  assert.ok(przed.koszty.length < b.koszty.length);
  // stawka: 0 — roboty wszędzie, gdzie się da, najwyższa — żadnego; zmiana narasta
  assert.equal(czescRobota(0), 1); assert.equal(czescRobota(PODATKI.robot.max), 0);
  const start = czescRobotow(P);
  zatwierdzPodatki(g.G, { stawki: { roboty: 60 } });
  assert.equal(P.stawki.roboty[0], 60, 'kredyty, nie procent do 20');
  krokPodatkow(P, g.G, 1); assert.ok(czescRobotow(P) > start * 0.95);
  for (let i = 0; i < 600; i++) krokPodatkow(P, g.G, 1);
  assert.equal(czescRobotow(P), 0);
  // prognoza: droższe roboty — mniej robotów, ludzie wracają na ich etaty najwyżej w liczbie bezrobotnych
  P.odczute.roboty.fill(20); P.stawki.roboty.fill(20); g.G.sumy.zatrudnieni = g.G.sumy.pracownicy - 25;
  const q = prognozaPodatkow(g.G, g.m.stan, { stawki: { roboty: Array(4).fill(40) }, ulgi: P.ulgi });
  assert.ok(q.roboty.potem < q.roboty.teraz); assert.ok(q.etaty > 0 && q.etaty <= 25);
  assert.ok(q.uwagi.some((t) => /mniej robotów/.test(t)));
  assert.equal(q.naprawyPotem, (q.roboty.potem - q.roboty.teraz) * GRUPY_LUDZI.roboty.naprawa);
  assert.equal(q.potem.roznica, q.potem.przychod.razem + q.rozrywka - q.koszty - q.naprawyPotem, 'mniej robotów, tańsze naprawy');
  // mała baza: robotów i tak mniej, niż firmy chcą — podwyżka nie może ich w prognozie dodać
  G2.sprawne = 10 * f.length + 3;
  assert.equal(prognozaPodatkow(g.G, g.m.stan, { stawki: { roboty: Array(4).fill(22) }, ulgi: P.ulgi }).roboty.potem, 10 * f.length);
  G2.sprawne = 40 * f.length;
  const wiecej = prognozaPodatkow(g.G, g.m.stan, { stawki: { roboty: Array(4).fill(0) }, ulgi: P.ulgi });
  assert.ok(wiecej.roboty.potem > wiecej.roboty.teraz && wiecej.etaty <= 0);
  assert.ok(wiecej.uwagi.some((t) => /Ludzi zastąpią powoli, przez około 5 miesięcy/.test(t))); assert.equal(wiecej.odRazu.przychod.roboty, 0);
});

test('baza robotów: utrzymanie w wierszu robotów, nie drugi raz w budowlach; średnia miesiąca ze starego zapisu', async () => {
  const { bazaBilansu, bilansMiesieczny } = await import('../src/game/cityBuilder/budzetBudowy.js');
  const stan = { wezly: [], krawedzie: [], budowle: [{ rodzaj: 'baza-robotow' }, { rodzaj: 'komisariat' }] };
  const bil = bilansMiesieczny(bazaBilansu(stan, null, 300));
  assert.deepEqual(Object.fromEntries(bil.koszty), { 'Utrzymanie dróg': 0, 'Utrzymanie budowli': BUDOWLE.komisariat.utrzymanie, 'Roboty: bazy i naprawy': BUDOWLE['baza-robotow'].utrzymanie + 300 });
  const P = utworzPodatki(), G = { strefy: new Map() }; ustawPodatki(P, { stawki: wszystkie(15) });
  for (let i = 0; i < 30; i++) krokPodatkow(P, G, 1);
  const d = JSON.parse(JSON.stringify(zapiszPodatki(P)));
  for (const k of ['patrycjusze', 'roboty']) { delete d.stawki[k]; delete d.odczute[k]; delete d.miesiac.stawki[k]; }
  const W = wczytajPodatki(d);
  assert.equal(W.miesiac.s, 30, 'miesiąc w toku nie przepada'); assert.equal(W.stawki.roboty[0], PODATKI.robot.zwykla);
  assert.equal(W.miesiac.stawki.roboty[0] / 30, PODATKI.robot.zwykla);
});

test('dwór patrycjuszy: koszt w bilansie, bal prosto z konta, ulga jako średnia miesiąca, prognoza odejmuje dwór, gdy wyjadą', () => {
  const g = pelne(600), G = g.G, P = G.podatki, dom = g.typ('mieszkaniowa').find((b) => b.mieszka > 5), n = dom.mieszka;
  assert.ok(!g.bilans().koszty.some((w) => /dworu/.test(w[0])), 'bez patrycjuszy bez dworu');
  dom.grupa = 'patrycjusze'; dom.pracownicy = dom.zatrudnieni = 0; G.sumy.patrycjusze = n; P.pamiec = null;
  const b = g.bilans(), pelny = b.podatki.patrycjusze;
  assert.equal(b.koszty.find((w) => w[0] === 'Utrzymanie dworu')[1], kosztDworu(G));
  assert.equal(b.roznica, b.przychod.reduce((s, w) => s + w[1], 0) - b.koszty.reduce((s, w) => s + w[1], 0));
  // przywilej „ulga”: połowa od razu, bez czekania na następną sekundę
  G.grupy.przywileje.ulgaDo = G.czas + 1e6;
  assert.ok(Math.abs(g.bilans().podatki.patrycjusze - pelny / 2) <= 1);
  assert.match(danePodatkow(G, g.B, g.m.stan).grupy.find((q) => q.klucz === 'patrycjusze').opis, /płacą 50% \(przywilej\)/);
  const q = prognozaPodatkow(G, g.m.stan, { stawki: { patrycjusze: Array(4).fill(20) }, ulgi: P.ulgi });
  assert.ok(Math.abs(q.odRazu.przychod.patrycjusze - pelny) <= 1, 'dwa razy wyższa stawka, połowa z ulgi');
  dom.cel = dom.zad = 30;
  const w = prognozaPodatkow(G, g.m.stan, { stawki: { patrycjusze: Array(4).fill(20) }, ulgi: P.ulgi });
  assert.equal(w.patrycjuszeOdejda, n); assert.equal(w.dworPotem, 0);
  assert.equal(w.potem.przychod.patrycjusze, 0);
  // miesiąc: ulga przez połowę czasu = trzy czwarte podatku; bal schodzi z konta i ma swoje pole w historii
  krokBudzetu(g.B, MIESIAC - g.B.czasMiesiaca, G, g.m.stan);
  const konto = g.B.konto;
  for (let i = 0; i < MIESIAC; i++) { G.grupy.przywileje.ulgaDo = i < MIESIAC / 2 ? G.czas + 1 : -1; krokPodatkow(P, G, 1); }
  G.grupy.przywileje.kasa = -1300; G.sumy.patrycjusze = n;
  krokBudzetu(g.B, MIESIAC, G, g.m.stan);
  const h = P.historia.at(-1);
  assert.ok(Math.abs(h.patrycjusze - 0.75 * pelny) <= 1, `${h.patrycjusze} z ${pelny}`);
  assert.deepEqual([h.bale, h.budowa, h.dwor], [-1300, 0, kosztDworu(G)]);
  assert.equal(h.konto, konto + h.roznica - 1300);
  const d = zapiszPodatki(P); d.miesiac.s = 10; delete d.miesiac.patrycjusze; delete d.miesiac.bale;
  const W = wczytajPodatki(d); assert.equal(W.miesiac.patrycjusze, 10); assert.equal(W.miesiac.bale, 0);
});

test('prognoza chętnych na statek = zapowiedź gospodarki, także przy nudzie i drogim mieście', () => {
  const g = pelne(600), G = g.G, chetni = () => prognozaPodatkow(G, g.m.stan, { stawki: G.podatki.stawki, ulgi: G.podatki.ulgi }).chetni.teraz;
  G.renoma = 60; assert.equal(chetni(), podsumowanie(G).statek.chetni);
  const zwykle = chetni(); assert.ok(zwykle > 0);
  G.sumy.patrycjusze = Math.round(G.sumy.ludnosc * 0.02);
  assert.equal(chetni(), podsumowanie(G).statek.chetni); assert.ok(chetni() < zwykle, 'czynsze odstraszają');
  G.sumy.patrycjusze = 0; if (G.rozrywka) G.rozrywka.brak = 0.9;
  assert.equal(chetni(), podsumowanie(G).statek.chetni);
});

test('pożary: naprawy schodzą z konta i mają swoje pole w historii, nie „budowę”; stary zapis bez pola nie psuje konta', () => {
  const g = pelne(300), G = g.G, P = G.podatki;
  krokBudzetu(g.B, MIESIAC - g.B.czasMiesiaca, G, g.m.stan);
  const konto = g.B.konto; G.pozary.kasa = -12_000;
  krokBudzetu(g.B, 1, G, g.m.stan);
  assert.equal(g.B.konto, konto - 12_000); assert.equal(G.pozary.konto, g.B.konto, 'odbudowa wie, ile miasto ma'); assert.ok(G.pozary.kasa === 0);
  // zapis sprzed pożarów w środku miesiąca
  const d = JSON.parse(JSON.stringify(zapiszPodatki(P))); d.miesiac.s = 1; delete d.miesiac.pozary;
  assert.equal(wczytajPodatki(d).miesiac.pozary, 0);
  krokBudzetu(g.B, MIESIAC - 1, G, g.m.stan);
  const h = P.historia.at(-1);
  assert.deepEqual([h.pozary, h.budowa], [-12_000, 0]); assert.equal(h.konto, konto + h.roznica - 12_000); assert.equal(P.miesiac.pozary, 0);
});

test('zapis: podatki wracają bit w bit i grają dalej tak samo; stary zapis bez podatków — zwykłe stawki', () => {
  const a = pelne(400); a.stawki(13, { zaklady: true, przelot: true }); sciagnijDanine(a.G, a.B); a.czas(77);
  const dane = JSON.parse(JSON.stringify({ g: zapiszGospodarke(a.G), b: zapiszBudzet(a.B) }));
  assert.deepEqual(zapiszPodatki(wczytajPodatki(dane.g.podatki)), dane.g.podatki);
  const G = wczytajGospodarke(dane.g), B = wczytajBudzet(dane.b);
  for (let i = 0; i < 300; i++) { krokGospodarki(G, 1, a.m, a.W); krokBudzetu(B, 1, G, a.m.stan); }
  a.czas(300);
  assert.equal(B.konto, a.B.konto);
  assert.deepEqual(zapiszPodatki(G.podatki), zapiszPodatki(a.G.podatki));
  // stary zapis: bez pola podatków, bez poziomu i daty budynków
  const stary = JSON.parse(JSON.stringify(dane.g)); delete stary.podatki; for (const b of stary.B) if (b) { delete b.od; delete b.poziom; }
  const S = wczytajGospodarke(stary);
  assert.deepEqual(S.podatki.stawki, utworzPodatki().stawki);
  assert.equal(S.podatki.miesiac.przylecialo, S.przylecialo, 'dawni przybysze nie płacą za przelot');
  krokGospodarki(S, 5, a.m, a.W);
  assert.ok(bilansMiasta(S, a.m.stan).podatki.razem > 0);
  for (const zle of [undefined, null, 7, { wersja: 9 }, { wersja: 1, stawki: { mieszkancy: 'x' }, odczute: 3, miesiac: { s: 5 }, historia: 'a' }]) assert.deepEqual(wczytajPodatki(zle).stawki, utworzPodatki().stawki);
});

test('kawałki czasu nie zmieniają wyniku; moduły czyste', () => {
  const a = pelne(100), b = pelne(100);
  a.stawki(15); b.stawki(15);
  for (let i = 0; i < 200; i++) { krokGospodarki(a.G, 1, a.m, a.W); krokBudzetu(a.B, 1, a.G, a.m.stan); }
  for (let i = 0; i < 800; i++) { krokGospodarki(b.G, 0.25, b.m, b.W); krokBudzetu(b.B, 0.25, b.G, b.m.stan); }
  assert.deepEqual(zapiszPodatki(a.G.podatki), zapiszPodatki(b.G.podatki));
  assert.equal(a.B.konto, b.B.konto);
  const kat = new URL('../src/game/cityBuilder/', import.meta.url), pliki = readdirSync(kat).filter((p) => p.startsWith('podatki'));
  assert.equal(pliki.length, 3);
  for (const p of pliki) assert.doesNotMatch(readFileSync(new URL(p, kat), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /from 'three|document\.|window\.|Math\.random|performance\.now|Date\.now/, p);
});
