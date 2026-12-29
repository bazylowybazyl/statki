// City builder — LINIE ENERGETYCZNE I RURY (`polaczeniaBudowy.js`, `gospodarkaPrzeplywy.js`): polecenia, koszt, cofanie, zapis; osobne osiedle bez
// połączenia, z linią i rurami, z własnymi źródłami; przepustowość, urwane i zbędne połączenia, prognoza nocy przez linię.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzMiasto, wykonaj, strefaMiasta, zapiszMiasto, wczytajMiasto } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzWzrost, zastosujZmiany, budynkiPoziomu } from '../src/game/cityBuilder/wzrostBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { dopasujBudowle } from '../src/game/cityBuilder/budowleBudowy.js';
import { BUDZET, bazaBilansu, bilansMiesieczny, wartoscDrog } from '../src/game/cityBuilder/budzetBudowy.js';
import { POLACZENIA, dlugoscPolaczenia, dopasujKoniec, kosztPolaczenia, polaczeniePod, problemPolaczenia } from '../src/game/cityBuilder/polaczeniaBudowy.js';
import { policzPrzeplywy } from '../src/game/cityBuilder/gospodarkaPrzeplywy.js';
import { KLASY, nowaCzesc, prognozaCzesci, prognozaGrupy } from '../src/game/cityBuilder/gospodarkaEnergia.js';
import { krokZegara, utworzZegar } from '../src/game/cityBuilder/zegarMiasta.js';
import {
  utworzGospodarke, krokGospodarki, podsumowanie, siecMediow, szczegolyBudynku, stanPolaczen, zapowiedzBudowli, zapowiedzStrefy, zapiszGospodarke, wczytajGospodarke
} from '../src/game/cityBuilder/gospodarkaBudowy.js';

const dla = (l) => l.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }));
/** Cytadela z ulicą na wschód i OSOBNA ulica 1500 m na północ od niej (y = 1500, x 200…1200), bez drogi między nimi. */
function miasto() {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 }), g = { m, W, G: utworzGospodarke(), zegar: null };
  g.polec = (p) => {
    const r = wykonaj(m, p), { dodane = [], usuniete = [] } = r.zmiany?.strefy || {};
    if (r.ok) zastosujZmiany(W, { usuniete, dodane: dodane.map((k) => { const q = strefaMiasta(m, k); return { klucz: k, typ: q.strefa.typ, budynki: dla(budynkiPoziomu(m, k, 1)), sufit: q.strefa.poziom, gotowa: true, z: null }; }) });
    return r;
  };
  g.rob = (p) => { const r = g.polec(p); assert.ok(r.ok, `${p.typ}: ${r.blad}`); return r; };
  g.budowla = (rodzaj, x, y) => { const q = dopasujBudowle(m.stan, rodzaj, x, y); assert.ok(q, `miejsce na ${rodzaj}`); g.rob({ typ: 'budowla', rodzaj, x: q.x, y: q.y, obrot: q.obrot }); return m.stan.budowle.at(-1).id; };
  g.lacz = (rodzaj, p) => { g.rob({ typ: 'polaczenie', rodzaj, p }); return m.stan.polaczenia.at(-1).id; };
  g.czas = (s) => { for (let i = 0; i < s; i++) krokGospodarki(g.G, 1, m, W, [], g.zegar ? krokZegara(g.zegar, 1) : null); return podsumowanie(g.G); };
  g.E = m.stan.wezly.find((q) => q.wylot === 'E');
  g.rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[g.E.x, g.E.y], [g.E.x + 900, g.E.y]] });
  g.rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[200, 1500], [1200, 1500]] });
  /** Trasa od ulicy przy cytadeli do ulicy osiedla, w miejscu `x`. */
  g.trasa = (x = 700) => { const a = dopasujKoniec(m.stan, x, g.E.y + 20), b = dopasujKoniec(m.stan, x, 1480); return [[a.x, a.y], [x + 60, 800], [b.x, b.y]]; };
  g.osiedle = (b) => b && b.y > 1000;
  return g;
}
const wOsiedlu = (g, f = () => true) => g.G.B.filter((b) => g.osiedle(b) && f(b));

test('polecenie: linia i rury mają koszt od metra niższy niż ulica, utrzymanie, cofanie, zapis i buldożer', () => {
  const g = miasto(), { m } = g, p = g.trasa(), przed = wartoscDrog(m.stan), pusty = JSON.stringify(zapiszMiasto(m));
  const r = g.rob({ typ: 'polaczenie', rodzaj: 'linia', p }), dl = dlugoscPolaczenia(p);
  assert.equal(r.zmiany.polaczenia.dodane.length, 1); assert.equal(r.zmiany.drogi, false);
  assert.equal(wartoscDrog(m.stan) - przed, kosztPolaczenia('linia', p));
  assert.ok(POLACZENIA.linia.zaMetr + POLACZENIA.rury.zaMetr <= BUDZET.zaMetr.ulica / 2, 'linia z rurami razem najwyżej za pół ulicy');
  for (const k of Object.values(POLACZENIA)) if (k.zaMetr) { assert.ok(k.utrzymanieKm < BUDZET.utrzymanieKm.ulica / 2); }
  assert.ok(Math.abs(kosztPolaczenia('linia', p) - dl * POLACZENIA.linia.zaMetr) <= 50);
  g.rob({ typ: 'polaczenie', rodzaj: 'rury', p: g.trasa(300) });
  assert.ok(bilansMiesieczny(bazaBilansu(m.stan)).koszty.some(([n, v]) => n === 'Utrzymanie linii i rur' && v > 0));
  const zapis = JSON.parse(JSON.stringify(zapiszMiasto(m))); assert.deepEqual(wczytajMiasto(zapis).stan.polaczenia, m.stan.polaczenia);
  assert.equal(polaczeniePod(m.stan, 760, 803).rodzaj, 'linia'); assert.equal(polaczeniePod(m.stan, 900, 800), null);
  const u = g.rob({ typ: 'usunPolaczenie', id: m.stan.polaczenia[0].id }); assert.equal(u.zmiany.polaczenia.usuniete[0].rodzaj, 'linia'); assert.equal(m.stan.polaczenia.length, 1);
  g.rob({ typ: 'cofnij' }); assert.deepEqual(m.stan.polaczenia.map((q) => q.rodzaj), ['linia', 'rury']);
  g.rob({ typ: 'cofnij' }); g.rob({ typ: 'cofnij' }); assert.equal(JSON.stringify(zapiszMiasto(m)), pusty, 'po cofnięciu zapis jak dawniej, bez nowych pól');
  assert.equal(g.polec({ typ: 'usunPolaczenie', id: 'linia-9' }).ok, false);
});

test('trasa: końce przyciągają się do ulicy i do źródła, a zła trasa ma zdanie dla gracza', () => {
  const g = miasto(), { stan } = g.m, p = g.trasa(), pow = (q, r = 'linia') => problemPolaczenia(stan, r, q);
  assert.equal(pow(p), null); assert.match(pow([[700, 800], p[2]]), /zacznij przy ulicy albo przy źródle/); assert.match(pow([p[0], [700, 800]]), /doprowadź do ulicy albo do źródła/);
  const a = dopasujKoniec(stan, 400, g.E.y + 25), b = dopasujKoniec(stan, 800, g.E.y + 25);
  assert.match(pow([[a.x, a.y], [b.x, b.y]]), /łączą już ulice, a one niosą prąd i wodę/); assert.match(pow([[a.x, a.y], [a.x + 5, a.y]]), /za krótkie/);
  assert.match(pow(p, 'gaz'), /nieznany rodzaj/); assert.match(pow([[NaN, 0], p[2]]), /zła trasa/); assert.equal(dopasujKoniec(stan, 700, 800), null);
  const id = g.budowla('farma-sloneczna', 600, 1570), f = g.m.stan.budowle.find((q) => q.id === id), k = dopasujKoniec(g.m.stan, f.x + 5, f.y + 5);
  assert.deepEqual([k.typ, k.id, k.opis], ['budowla', id, 'Farma słoneczna']);
});

test('osobne osiedle: bez połączenia nie ma prądu ani wody i gracz wie dlaczego; linia i rury je ożywiają, praca jest na miejscu', () => {
  const g = miasto(); g.czas(2);
  assert.match(zapowiedzStrefy(g.G, 700, 1540), /^Ta ulica nie jest połączona z cytadelą\. Brakuje prądu i wody: pociągnij linię energetyczną i rury albo postaw tu własne źródła\. Praca i sklepy też muszą być na miejscu\.$/);
  assert.equal(zapowiedzStrefy(g.G, 600, 40), null);
  g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 700, y: 1540 }); g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: 700, y: 1460 });
  let p = g.czas(60); const n = wOsiedlu(g).length;
  assert.ok(n > 10 && wOsiedlu(g, (b) => b.prad || b.woda || b.mieszka).length === 0);
  assert.ok(p.uwagi.some((u) => /^Północna dzielnica nie ma prądu ani wody, bo nie jest połączona z miastem\. Pociągnij linię energetyczną i rury albo postaw tam własne źródła\.$/.test(u) || /^Północno-wschodnia dzielnica nie ma prądu ani wody/.test(u)), p.uwagi.join(' | '));
  assert.ok(!p.uwagi.some((u) => u.startsWith('Za mało')), 'miastu niczego nie brakuje');
  assert.match(szczegolyBudynku(g.G, wOsiedlu(g)[0].id).uwagi.join(' '), /Nie ma prądu, bo ta część miasta nie jest połączona\. Pociągnij linię energetyczną/);
  g.lacz('linia', g.trasa(700)); p = g.czas(3);
  assert.ok(wOsiedlu(g).every((b) => b.prad && !b.woda)); assert.ok(p.uwagi.some((u) => /dzielnica nie ma wody, bo nie jest połączona z miastem\. Pociągnij rury/.test(u)));
  g.lacz('rury', g.trasa(740)); p = g.czas(120);
  assert.ok(wOsiedlu(g).every((b) => b.prad && b.woda)); assert.ok(p.ludnosc > 0 && wOsiedlu(g).reduce((s, b) => s + b.mieszka, 0) > 200, 'ludzie wprowadzają się bez drogi');
  for (let i = 0; i < g.G.L.n; i++) if (g.osiedle(g.G.B[g.G.L.dom[i]]) && g.G.L.praca[i] >= 0) assert.ok(g.osiedle(g.G.B[g.G.L.praca[i]]), 'praca tylko tam, dokąd da się dojechać');
  assert.match(zapowiedzStrefy(g.G, 700, 1540), /^Ta ulica nie jest połączona z cytadelą\. Praca i sklepy też muszą być na miejscu\.$/);
  const s = stanPolaczen(g.G); assert.ok(s.length === 2 && s.every((q) => q.czynna && q.przeplyw > 0 && !q.przeciazona)); assert.match(s[0].opis, /^Niesie \d,\d z 8,0 MW\.$/);
});

test('osiedle bez pracy na miejscu nie ściąga ludzi tylko dlatego, że w mieście pracy nie brakuje', () => {
  const g = miasto(); g.lacz('linia', g.trasa(700)); g.lacz('rury', g.trasa(740));
  g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 700, y: 1540 }); g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: g.E.x + 300, y: 40 }); g.czas(120);
  assert.equal(wOsiedlu(g).reduce((s, b) => s + b.mieszka, 0), 0);
  g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: 700, y: 1460 }); g.czas(120);
  assert.ok(wOsiedlu(g).reduce((s, b) => s + b.mieszka, 0) > 200, 'po postawieniu fabryk ruszają');
});

test('przepustowość: za słaba linia gasi budynki na końcu osiedla i mówi, co dołożyć; druga obok wystarcza', () => {
  const g = miasto(); g.budowla('elektrownia', g.E.x + 700, -110); g.budowla('stacja-mediow', g.E.x + 500, -60);
  g.lacz('linia', g.trasa(300)); g.lacz('rury', g.trasa(340)); g.lacz('rury', g.trasa(360));
  g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 700, y: 1540 }); g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: 700, y: 1460 });
  let p; for (let i = 0; i < 20 && !(p = g.czas(60)).prad.bez; i++);                // osiedle rośnie, aż przekroczy 8 MW
  const ciemne = wOsiedlu(g, (b) => !b.prad);
  assert.ok(ciemne.length > 0, `osiedle bierze ${stanPolaczen(g.G)[0].opis}`);
  const swiec = wOsiedlu(g, (b) => b.prad && b.typ !== 'usluga'); assert.ok(Math.min(...ciemne.map((b) => b.x)) > Math.max(...swiec.map((b) => b.x)) - 120, 'gaśnie koniec najdalszy od linii');
  assert.ok(p.uwagi.some((u) => /^Linia energetyczna do północn(ej|o-wschodniej) dzielnicy jest przeciążona, dołóż drugą\.$/.test(u)), p.uwagi.join(' | '));
  assert.ok(!p.uwagi.some((u) => u.startsWith('Za mało prądu')));
  const s = stanPolaczen(g.G)[0]; assert.ok(s.przeciazona && s.obciazenie > 0.99); assert.match(s.opis, /Dołóż drugą linię/);
  assert.match(szczegolyBudynku(g.G, ciemne[0].id).uwagi.join(' '), /linia energetyczna do tej dzielnicy jest za słaba, dołóż drugą/);
  g.lacz('linia', g.trasa(320)); p = g.czas(3);
  assert.equal(wOsiedlu(g, (b) => !b.prad).length, 0); assert.equal(p.prad.bez, 0);
  const obie = stanPolaczen(g.G).filter((q) => q.rodzaj === 'linia'); assert.ok(Math.abs(obie[0].przeplyw - obie[1].przeplyw) < 1e-6, 'równoległe dzielą się po równo'); assert.ok(obie.every((q) => !q.przeciazona));
});

test('własne źródła zamiast połączenia, a nadwyżka osiedla płynie linią do miasta', () => {
  const g = miasto(); g.budowla('mala-elektrownia', 1100, 1560); g.budowla('stacja-mediow', 1000, 1560);
  g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 500, y: 1540 }); g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: 500, y: 1460 }); g.czas(120);
  assert.ok(wOsiedlu(g).every((b) => b.prad && b.woda) && wOsiedlu(g).reduce((s, b) => s + b.mieszka, 0) > 200);
  // miasto przy cytadeli potrzebuje ponad 5 MW: gaśnie, aż dostanie linię z osiedla
  g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: g.E.x + 300, y: -40 }); g.budowla('komisariat', g.E.x + 700, 50); g.czas(3);
  g.G.B.find((b) => b && b.kl === 'komisariat').dodPrad = 6000; g.czas(2);
  assert.ok(g.G.prad.bez > 0); g.lacz('linia', g.trasa()); g.czas(2);
  assert.equal(g.G.prad.bez, 0); assert.ok(stanPolaczen(g.G)[0].przeplyw > 100);
});

test('urwana i zbędna: po zburzeniu ulicy przy końcu nic nie płynie, a po połączeniu drogą linia jest niepotrzebna; cofnięcie wszystko naprawia', () => {
  const g = miasto(); g.lacz('linia', g.trasa()); g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 700, y: 1540 }); g.czas(3);
  assert.ok(wOsiedlu(g).every((b) => b.prad));
  g.rob({ typ: 'usun', x: g.E.x + 450, y: 0 }); g.czas(3);
  assert.equal(stanPolaczen(g.G)[0].czynna, false); assert.equal(stanPolaczen(g.G)[0].stan, 'urwane'); assert.match(stanPolaczen(g.G)[0].opis, /nic nie płynie/); assert.ok(wOsiedlu(g).every((b) => !b.prad));
  g.rob({ typ: 'cofnij' }); g.czas(3); assert.ok(stanPolaczen(g.G)[0].czynna && wOsiedlu(g).every((b) => b.prad));
  g.rob({ typ: 'droga', ksztalt: 'krzywa', klasa: 'ulica', punkty: [[g.E.x + 900, 0], [1500, 300], [1500, 1200], [1200, 1500]] }); g.czas(3);
  assert.equal(stanPolaczen(g.G)[0].stan, 'zbedne', 'zbędne to nie awaria'); assert.match(stanPolaczen(g.G)[0].opis, /Ulice już łączą oba końce/); assert.ok(wOsiedlu(g).every((b) => b.prad && b.woda));
});

test('rozgałęzienie: linia podpięta do linii zasila drugie osiedle, dzieli z pierwszym wspólny odcinek i gaśnie razem z nim', () => {
  const g = miasto(), { m } = g; g.budowla('elektrownia', g.E.x + 700, -110);
  g.rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[-1200, 900], [-300, 900]] });
  const L1 = g.lacz('linia', g.trasa(700)), t = m.stan.polaczenia[0].p, S = dopasujKoniec(m.stan, 730, 420, 'linia');
  assert.deepEqual([S.typ, S.id, S.opis], ['polaczenie', L1, 'Linia energetyczna']); assert.equal(dopasujKoniec(m.stan, 730, 420), null, 'bez rodzaju nic nie łapie'); assert.equal(dopasujKoniec(m.stan, 730, 420, 'rury'), null, 'rury nie łapią linii');
  const k = dopasujKoniec(m.stan, -302, 880), p2 = [[S.x, S.y], [k.x, k.y]];
  assert.match(problemPolaczenia(m.stan, 'rury', p2), /zacznij przy ulicy/); assert.match(problemPolaczenia(m.stan, 'linia', [p2[0], [t[1][0], t[1][1]]]), /na tej samej linii/);
  const L2 = g.lacz('linia', p2);
  g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 700, y: 1540 }); g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: -750, y: 940 }); g.czas(3);
  const zach = () => g.G.B.filter((b) => b && b.x < -250 && b.y > 700), st = (id) => stanPolaczen(g.G).find((q) => q.id === id);
  assert.ok(zach().length > 5 && zach().every((b) => b.prad) && wOsiedlu(g).every((b) => b.prad));
  const suma = [...zach(), ...wOsiedlu(g)].reduce((s, b) => s + szczegolyBudynku(g.G, b.id).zuzycie.prad, 0);
  assert.ok(Math.abs(st(L1).przeplyw - suma) < 0.02 * suma + 30, 'wspólny odcinek niesie prąd dla obu'); assert.ok(st(L2).przeplyw < st(L1).przeplyw);
  // za duży pobór w obu osiedlach naraz: wąski jest wspólny odcinek
  g.budowla('komisariat', -900, 850); g.budowla('komisariat', 900, 1450); g.czas(2); for (const b of g.G.B) if (b && b.kl === 'komisariat') b.dodPrad = 4500; g.czas(2);
  assert.ok(st(L1).przeciazona && !st(L2).przeciazona); assert.ok(podsumowanie(g.G).uwagi.some((u) => /Linia energetyczna do .* dzielnicy jest przeciążona/.test(u)));
  g.rob({ typ: 'usunPolaczenie', id: L1 }); g.czas(2); assert.ok(!st(L2).czynna && /nic nie płynie/.test(st(L2).opis)); assert.ok([...zach(), ...wOsiedlu(g)].every((b) => !b.prad));
  g.rob({ typ: 'cofnij' }); g.czas(2); assert.ok(st(L1).czynna && st(L2).czynna);
});

test('ślepa odnoga i odnoga przy samym końcu linii nie psują przepływu', () => {
  const g = miasto(), { m } = g; g.lacz('linia', g.trasa(700)); g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 700, y: 1540 }); g.czas(3); const ile = stanPolaczen(g.G)[0].przeplyw;
  const S = dopasujKoniec(m.stan, 740, 600, 'linia'), a = dopasujKoniec(m.stan, 1190, 1480), t = m.stan.polaczenia[0].p;
  g.lacz('linia', [[S.x, S.y], [1000, 900], [a.x, a.y]]); g.czas(2);
  let s = stanPolaczen(g.G); assert.ok(s.every((q) => q.czynna)); assert.ok(Math.abs(Math.max(...s.map((q) => q.przeplyw)) - ile) < 1, 'dwie drogi do tego samego osiedla niosą razem tyle samo');
  // odnoga urywa się, gdy znika droga przy jej końcu: główna linia działa dalej
  g.rob({ typ: 'cofnij' }); const w = dopasujKoniec(m.stan, t[2][0], t[2][1], 'linia'); assert.equal(w.typ, 'droga', 'przy ulicy wygrywa ulica');
  g.rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[1500, 700], [1900, 700]] }); const k = dopasujKoniec(m.stan, 1502, 685); const L3 = g.lacz('linia', [[S.x, S.y], [k.x, k.y]]); g.czas(2);
  assert.ok(stanPolaczen(g.G).every((q) => q.czynna)); g.rob({ typ: 'usun', x: 1700, y: 700 }); g.czas(2);
  s = stanPolaczen(g.G); assert.equal(s.find((q) => q.id === L3).czynna, false); assert.ok(s[0].czynna && wOsiedlu(g).every((b) => b.prad));
});

test('widok sieci: części z bilansem i stanem, numery części na drogach, kierunek przepływu i źródła', () => {
  const g = miasto(); g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 700, y: 1540 }); g.czas(3);
  let v = siecMediow(g.G, 'prad'); const os = () => v.droga[g.m.stan.krawedzie.findIndex((k) => g.m.stan.wezly[k.a].y > 1400)], cz = (nr) => v.czesci.find((c) => c.nr === nr);
  assert.equal(v.droga.length, g.m.stan.krawedzie.length); assert.equal(v.czesci.length, 2); assert.deepEqual([cz(os()).stan, cz(os()).moc, cz(g.G.siec.glowna).stan, cz(g.G.siec.glowna).moc], ['brak', 0, 'jest', 5000]);
  assert.ok(cz(os()).zuzycie > 0); assert.deepEqual(v.zrodla.map((q) => q.id), ['cytadela']); assert.deepEqual(v.polaczenia, []);
  g.lacz('linia', g.trasa()); g.lacz('linia', g.trasa(500).reverse()); g.czas(2); v = siecMediow(g.G, 'prad');
  assert.equal(cz(os()).stan, 'jest'); assert.ok(Math.abs(cz(os()).netto - cz(os()).zuzycie) < 1); assert.ok(v.polaczenia[0].plynie > 0 && v.polaczenia[1].plynie < 0, 'znak mówi, w którą stronę trasy płynie prąd');
  assert.equal(siecMediow(g.G, 'woda').czesci.find((c) => c.nr === os()).stan, 'brak'); assert.deepEqual(siecMediow(utworzGospodarke(), 'prad').czesci, []);
});

test('źródło bez drogi: po zburzeniu jego ulicy linia prosto do farmy dalej niesie prąd', () => {
  const g = miasto(), id = g.budowla('elektrownia', 700, 1620), e = g.m.stan.budowle.find((q) => q.id === id), a = dopasujKoniec(g.m.stan, 700, g.E.y + 20), k = dopasujKoniec(g.m.stan, e.x, e.y + 60);
  g.lacz('linia', [[a.x, a.y], [500, 900], [450, 1700], [k.x, k.y]]); g.czas(2);
  assert.equal(g.G.prad.moc, 65000); g.rob({ typ: 'usun', x: 400, y: 1500 }); g.czas(2);
  assert.ok(!g.m.stan.krawedzie.some((q) => g.m.stan.wezly[q.a].y > 1000), 'drogi już nie ma');
  assert.ok(stanPolaczen(g.G)[0].czynna); assert.equal(g.G.rozdzial.prad.czesci.size, 2);
});

test('noc przez linię: prognoza grupy z mocnym połączeniem jest taka sama jak jednej sieci, a za słabe połączenie widać od razu', () => {
  const Q = (o) => ({ ...nowaCzesc(), ...o, zuzycie: { ...nowaCzesc().zuzycie, ...(o.zuzycie || {}) } });
  const miasto1 = Q({ stale: 5000, zuzycie: { mieszkaniowa: 3000, przemyslowa: 2500, usluga: 200 } }), farma = Q({ slonce: 1500, pojemnosc: 45000, magMoc: 6000, energia: 3000, zuzycie: { mieszkaniowa: 2500 } });
  const razem = Q({ stale: 5000, slonce: 1500, pojemnosc: 45000, magMoc: 6000, energia: 3000 }); for (const k of KLASY) razem.zuzycie[k] = miasto1.zuzycie[k] + farma.zuzycie[k];
  const C = new Map([[0, miasto1], [1, farma]]), linia = (przep) => [{ a: 0, b: 1, przep, ile: 1, plynie: 0, waska: false }];
  for (const h of [3, 12, 20]) { const a = prognozaGrupy(C, linia(1e6), h), b = prognozaCzesci(razem, h); assert.ok(b.brak > 500 && Math.abs(a.brak - b.brak) < 1e-6 && a.od === b.od && a.do === b.do, `godzina ${h}: ${a.brak} i ${b.brak}`); }
  const D = new Map([[0, miasto1], [1, Q({ slonce: 9000, pojemnosc: 45000, magMoc: 6000, energia: 20000, zuzycie: { mieszkaniowa: 1500 } })]]);
  assert.equal(prognozaGrupy(D, linia(1e6), 12).brak, 0, 'mocna linia: farma z osiedla przeprowadza miasto przez noc'); assert.ok(prognozaGrupy(D, linia(300), 12).brak > 300, 'za słaba: brakuje, choć prądu jest dość');
  // w grze: farma w osiedlu, zegar chodzi, podpowiedź liczy całą połączoną grupę
  const g = miasto(); g.zegar = utworzZegar({ godzina: 12 }); g.budowla('farma-sloneczna', 1100, 1570); g.lacz('linia', g.trasa()); g.lacz('rury', g.trasa(740));
  g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 500, y: 1540 }); g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: 500, y: 1460 }); g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: g.E.x + 300, y: 40 }); g.czas(200);
  assert.match(zapowiedzBudowli(g.m, 'magazyn-energii', 900, 1560, g.G).opis, /przechowa 45 MWh/);
});

test('przepływy: nic nie ginie, żadna linia nie niesie ponad miarę, a brak przy wolnej nadwyżce zawsze wskazuje wąskie gardło', () => {
  let ziarno = 7; const los = (n) => { ziarno = (ziarno * 1103515245 + 12345) & 0x7fffffff; return ziarno % n; };
  for (let proba = 0; proba < 300; proba++) {
    const n = 2 + los(6), W = new Map(Array.from({ length: n }, (_, i) => [i, { moc: los(3) ? 0 : los(40000), mag: los(4) ? 0 : los(9000), popyt: los(12000), miejsce: los(4) ? 0 : los(9000) }])), K = [];
    for (let i = 0; i < n + 1; i++) { const a = los(n), b = los(n); if (a < b && !K.some((k) => k.a === a && k.b === b)) K.push({ a, b, przep: 1000 + los(9000), ile: 1, plynie: 0, waska: false }); }
    policzPrzeplywy(W, K);
    const V = [...W.values()]; assert.ok(Math.abs(V.reduce((s, w) => s + w.netto, 0)) < 1e-6);
    for (const k of K) assert.ok(Math.abs(k.plynie) <= k.przep + 1e-6);
    for (const [c, w] of W) { const bil = K.reduce((s, k) => s + (k.b === c ? k.plynie : k.a === c ? -k.plynie : 0), 0); assert.ok(Math.abs(bil - w.netto) < 1e-6); assert.ok(w.moc + w.mag + w.netto + w.brakuje >= w.popyt - 1e-6); if (w.brakuje > 1 && w.zostaloWGrupie > 1) assert.ok(K.some((k) => k.waska), 'jest wąskie gardło'); }
  }
});

test('zapis w grze: miasto z liniami liczy się po wczytaniu dalej tak samo', () => {
  const g = miasto(); g.lacz('linia', g.trasa()); g.lacz('rury', g.trasa(740)); g.rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: 700, y: 1540 }); g.rob({ typ: 'wylej', strefa: 'przemyslowa', x: 700, y: 1460 }); g.czas(150);
  const M = wczytajMiasto(JSON.parse(JSON.stringify(zapiszMiasto(g.m)))), H = wczytajGospodarke(JSON.parse(JSON.stringify(zapiszGospodarke(g.G))));
  for (let i = 0; i < 60; i++) krokGospodarki(H, 1, M, g.W); g.czas(60);
  assert.deepEqual(zapiszGospodarke(H), zapiszGospodarke(g.G)); assert.deepEqual(stanPolaczen(H), stanPolaczen(g.G));
});
