// City builder — BANK I POŻYCZKI (src/game/cityBuilder/bankMiasta.js, bankPanel.js): warunki, ocena, oferty, raty, wcześniejsza spłata,
// dług i pomoc Terra Novy, zapis. Małe miasto z prawdziwych poleceń, bank dostawiony jako rekord gospodarki.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { utworzMiasto, wykonaj, strefaMiasta } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzWzrost, zastosujZmiany, budynkiPoziomu } from '../src/game/cityBuilder/wzrostBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { utworzGospodarke, krokGospodarki, zapiszGospodarke, wczytajGospodarke } from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { GOSPODARKA } from '../src/game/cityBuilder/gospodarkaLiczby.js';
import { BUDZET, utworzBudzet, zapiszBudzet, wczytajBudzet } from '../src/game/cityBuilder/budzetBudowy.js';
import { bilansMiasta, krokBudzetu, ostrzezeniaBudzetu, zatwierdzPodatki, prognozaPodatkow } from '../src/game/cityBuilder/podatkiBudzetu.js';
import { zapiszPodatki, wczytajPodatki } from '../src/game/cityBuilder/podatkiMiasta.js';
import {
  BANK, utworzBank, stanBanku, ocenaKolonii, stopaOceny, rataStala, ofertyBanku, limitDlugu, dlugBanku, ratyMiesieczne, dopiszPozyczke, pobierzRaty, kwotaSplaty,
  rozlozPozyczki, ocenMiesiac, wczytajBank
} from '../src/game/cityBuilder/bankMiasta.js';
import { bankObudzony, daneBanku, wezPozyczke, splacPozyczke } from '../src/game/cityBuilder/bankPanel.js';

const M = BUDZET.miesiacS, dla = (l) => l.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }));
let wzor = null;
/** Miasto z domami i fabrykami (budowane raz, dalej kopie) i czynnym bankiem w rekordach. */
function miasto({ bank = true, konto = 500_000, renoma = 80, bogate = true } = {}) {
  if (!wzor) {
    const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 }), G = utworzGospodarke();
    const rob = (p) => { const r = wykonaj(m, p); assert.ok(r.ok, r.blad); const { dodane, usuniete } = r.zmiany.strefy; zastosujZmiany(W, { usuniete, dodane: dodane.map((k) => { const w = strefaMiasta(m, k); return { klucz: k, typ: w.strefa.typ, budynki: dla(budynkiPoziomu(m, k, 1)), sufit: w.strefa.poziom, gotowa: true }; }) }); };
    for (const [b, s, typ] of [['E', 1, 'mieszkaniowa'], ['W', -1, 'przemyslowa']]) { const w = m.stan.wezly.find((q) => q.wylot === b); rob({ typ: 'droga', ksztalt: 'prosta', punkty: [[w.x, w.y], [w.x + s * 520, w.y]], klasa: 'ulica' }); rob({ typ: 'wylej', strefa: typ, x: w.x + s * 300, y: 40 }); }
    krokGospodarki(G, 240, m, W);
    wzor = { m, W, zapis: JSON.stringify(zapiszGospodarke(G)) };
  }
  const { m, W } = wzor, G = wczytajGospodarke(JSON.parse(wzor.zapis)), B = utworzBudzet(konto), g = { m, W, G, B, zd: [], stan: m.stan };
  krokGospodarki(G, 1, m, W); G.renoma = renoma;
  if (bogate) { zatwierdzPodatki(G, { stawki: { mieszkancy: 20, handel: 20, przemysl: 20 } }); G.podatki.miesiac.s = 0; G.wartosc.suma.fill(100); }
  if (bank) G.B.push(g.bank = { id: 'bank-1', kl: 'bank', typ: 'usluga', klucz: null, poziom: 0, m: 0, p: 40, pracuje: 40, etaty: 40, prad: true, woda: true, plac: false });
  g.miesiac = (n = 1) => { for (let i = 0; i < n; i++) krokBudzetu(B, M, G, m.stan, g.zd); return G.podatki.historia.at(-1); };
  g.wez = (k) => wezPozyczke(G, B, m.stan, k); g.dane = () => daneBanku(G, B, m.stan);
  return g;
}

test('bez banku nie ma pożyczek ani wiersza; bank działa z prądem, wodą i połową załogi', () => {
  assert.equal(GOSPODARKA.budowle[BANK.rodzaj].pilne, BANK.zaloga, 'pierwszeństwo w obsadzie sięga progu działania');
  const g = miasto({ bank: false });
  assert.equal(bankObudzony(g.G), false); assert.equal(stanBanku(g.G).stan, 'brak');
  assert.equal(g.wez('mala').ok, false); assert.ok(!bilansMiasta(g.G, g.stan).koszty.some((w) => /Raty/.test(w[0])));
  assert.match(miasto({ bogate: false }).dane().oferty[0].powod, /Za duży dług/, 'biedna kolonia nie dostanie nawet małej');
  const h = miasto();
  assert.equal(stanBanku(h.G).stan, 'czynny'); assert.ok(h.dane().oferty[0].wolno);
  for (const [pole, zle, powod] of [['prad', false, /prądu/], ['woda', false, /wody/], ['pracuje', 19, /pracowników: jest 19, potrzeba 20/]]) {
    const dobre = h.bank[pole]; h.bank[pole] = zle;
    assert.equal(stanBanku(h.G).stan, 'stoi'); assert.match(h.dane().oferty[0].powod, powod); assert.equal(h.wez('mala').ok, false);
    h.bank[pole] = dobre;
  }
});

test('ocena z renomy i spłacania ustala oprocentowanie, dostępne oferty i limit długu', () => {
  const K = utworzBank();
  assert.ok(ocenaKolonii(K, 90).ocena > ocenaKolonii(K, 40).ocena);
  assert.equal(stopaOceny(0), BANK.stopa.najwyzsza); assert.equal(stopaOceny(100), BANK.stopa.najnizsza);
  for (let i = 0; i < 12; i++) ocenMiesiac(K, 1000, 5);
  assert.equal(K.historia, BANK.ocena.max); ocenMiesiac(K, 1000, -5); assert.equal(K.historia, BANK.ocena.max + BANK.ocena.spoznienie);
  ocenMiesiac(K, 0, -5); assert.equal(K.historia, BANK.ocena.max + BANK.ocena.spoznienie, 'bez rat historia stoi');
  const g = miasto(), duzo = 200_000, oferty = (renoma) => { g.G.renoma = renoma; return ofertyBanku(utworzBank(), g.G, duzo, 1000); };
  assert.deepEqual(oferty(95).map((o) => o.wolno), [true, true, true]);
  assert.deepEqual(oferty(60).map((o) => o.wolno), [true, true, false]); assert.match(oferty(60)[2].powod, /Potrzebna ocena/);
  assert.deepEqual(oferty(10).map((o) => o.wolno), [false, false, false]);
  assert.ok(limitDlugu(70, 10_000) < limitDlugu(70, 60_000)); assert.ok(limitDlugu(30, 1e6) < limitDlugu(90, 1e6));
  assert.match(ofertyBanku(utworzBank(), g.G, 1000, 1000)[0].powod, /ocen/);
  g.G.renoma = 90; assert.match(ofertyBanku(utworzBank(), g.G, 1000, 1000)[0].powod, /Za duży dług/); assert.match(ofertyBanku(utworzBank(), g.G, duzo, -1)[0].powod, /poniżej zera/);
});

test('pożyczka kosztuje: suma rat większa od kwoty, im niższa ocena, tym drożej; raty spłacają ją co do kredytu', () => {
  for (const ocena of [30, 60, 100]) for (const o of BANK.oferty) {
    const stopa = stopaOceny(ocena), rata = rataStala(o.kwota, stopa, o.miesiecy), K = utworzBank();
    dopiszPozyczke(K, { ...o, stopa, rata }, 0);
    assert.equal(pobierzRaty(K), 0, 'pożyczka wzięta w chwili rozliczenia nie ma jeszcze odsetek');
    let suma = 0, n = 0; while (K.czynne.length && n < 50) { const zapowiedz = ratyMiesieczne(K), r = pobierzRaty(K); assert.equal(r, zapowiedz); suma += r; n++; }
    assert.equal(n, o.miesiecy); assert.ok(suma > o.kwota * 1.03 && suma < o.kwota * 1.45, `${o.klucz} przy ${ocena}: ${suma}`);
  }
  const g = miasto({ renoma: 95 }), o = g.dane().oferty[0];
  assert.equal(o.odsetki, o.razem - o.kwota);
  g.G.renoma = 60; assert.ok(g.dane().oferty[0].odsetki > o.odsetki);
});

test('miesiąc: pieniądze od razu, pierwsze rozliczenie same odsetki, potem rata jako osobny wiersz; historia zgadza się z kontem', () => {
  const g = miasto(), K = g.G.podatki.bank;
  g.miesiac(); krokBudzetu(g.B, M / 2, g.G, g.stan);
  const przed = g.B.konto, bez = bilansMiasta(g.G, g.stan).roznica, o = g.dane().oferty[0];
  assert.equal(o.prognoza.poRatach, bez - o.rata);
  assert.deepEqual(g.wez('mala'), { ok: true, kwota: o.kwota, powod: '' });
  assert.equal(g.B.konto, przed + o.kwota);
  assert.equal(bilansMiasta(g.G, g.stan).roznica, bez - o.rata, 'prognoza „po ratach” co do kredytu');
  assert.equal(prognozaPodatkow(g.G, g.stan, { stawki: g.G.podatki.stawki, ulgi: g.G.podatki.ulgi }).teraz.roznica, bez - o.rata);
  krokBudzetu(g.B, M / 2, g.G, g.stan);
  let h = g.G.podatki.historia.at(-1);
  assert.equal(h.raty, Math.round(o.kwota * o.stopa / 2)); assert.equal(h.pozyczki, o.kwota); assert.equal(h.budowa, 0);
  for (let i = 0; i < o.miesiecy; i++) { const p = g.B.konto; h = g.miesiac(); assert.ok(Math.abs(h.raty - o.rata) <= o.miesiecy); assert.equal(h.konto, p + h.roznica); assert.equal(h.budowa, 0); }
  assert.equal(K.czynne.length, 0, 'spłacona'); assert.equal(g.miesiac().raty, 0);
  assert.ok(K.historia > BANK.ocena.start + 15);
});

test('wcześniejsza spłata: kapitał i odsetki za bieżący miesiąc, przyszłe odpadają; działa także bez banku', () => {
  const g = miasto(), K = g.G.podatki.bank; g.wez('mala'); g.miesiac(3);
  const p = K.czynne[0], v = kwotaSplaty(p), reszta = p.rata * p.zostalo;
  assert.ok(v < reszta && v > p.kapital);
  g.bank.plac = true;
  const konto = g.B.konto; g.B.konto = v - 1; assert.equal(splacPozyczke(g.G, g.B, p.nr).ok, false);
  g.B.konto = konto; assert.deepEqual(splacPozyczke(g.G, g.B, p.nr), { ok: true, kwota: v, powod: '' });
  assert.equal(g.B.konto, konto - v); assert.equal(dlugBanku(K), 0); assert.equal(g.miesiac().budowa, 0);
  assert.equal(splacPozyczke(g.G, g.B, p.nr).ok, false);
  const h = miasto(), k0 = h.B.konto; h.wez('mala'); splacPozyczke(h.G, h.B, 1); assert.ok(h.B.konto < k0, 'wziąć i oddać też kosztuje');
});

test('zburzony albo ciemny bank: raty idą dalej, nowych pożyczek nie ma', () => {
  const g = miasto(); g.wez('mala'); g.miesiac();
  g.bank.prad = false; assert.equal(g.wez('mala').ok, false); assert.ok(g.miesiac().raty > 0);
  g.G.B[g.G.B.indexOf(g.bank)] = null;
  assert.equal(stanBanku(g.G).stan, 'brak'); assert.equal(bankObudzony(g.G), true, 'panel dalej potrzebny do spłaty');
  assert.ok(g.miesiac().raty > 0); assert.equal(g.dane().czynne.length, 1);
});

test('niewypłacalność: ta sama ścieżka długu co zawsze; pomoc Terra Novy rozkłada pożyczki, drugi raz koniec', () => {
  const g = miasto({ konto: 20_000 }), K = g.G.podatki.bank; g.G.renoma = 90;
  dopiszPozyczke(K, { ...BANK.oferty[1], stopa: 0.02, rata: rataStala(300_000, 0.02, 12) }, 0);
  zatwierdzPodatki(g.G, { stawki: { mieszkancy: 0, handel: 0, przemysl: 0 } }); g.miesiac();
  const t = ostrzezeniaBudzetu(g.G, g.B, bilansMiasta(g.G, g.stan)).at(-1).tekst; assert.match(t, /wszystkie stawki są na 0%/);
  let rata = 0; while (!g.zd.some((q) => q.typ === 'pomoc') && g.B.miesiace < 12) { rata = ratyMiesieczne(K); g.miesiac(); }
  const typy = g.zd.filter((q) => q.typ !== 'miesiac').map((q) => q.typ); assert.deepEqual(typy, ['dlug', 'dlug', 'pomoc'], 'jedna ścieżka');
  assert.equal(g.B.konto, BUDZET.dlug.pomoc); assert.ok(ratyMiesieczne(K) < rata * 0.7, 'raty po pomocy lżejsze'); assert.ok(dlugBanku(K) > 0, 'dług nie znika');
  assert.equal(K.historia, BANK.ocena.min < BANK.ocena.poPomocy ? Math.min(K.historia, BANK.ocena.poPomocy) : K.historia); assert.equal(g.dane().oferty.some((o) => o.wolno), false, 'bank pamięta');
  while (!g.B.przegrana && g.B.miesiace < 60) g.miesiac();
  assert.ok(g.B.przegrana); assert.equal(g.wez('mala').ok, false);
});

test('ostrzeżenie wskazuje raty, gdy to one robią deficyt; oferta ostrzega, kiedy zabraknie pieniędzy', () => {
  const g = miasto({ konto: 5_000, bogate: false }), K = g.G.podatki.bank;
  assert.ok(bilansMiasta(g.G, g.stan).roznica > 0);
  const d = g.dane().oferty[2]; assert.ok(d.prognoza.poRatach < 0 && d.prognoza.zabraknie > 0 && d.prognoza.zabraknie <= d.miesiecy);
  dopiszPozyczke(K, { ...BANK.oferty[1], stopa: 0.02, rata: rataStala(300_000, 0.02, 12) }, 0); pobierzRaty(K);
  assert.match(ostrzezeniaBudzetu(g.G, g.B, bilansMiasta(g.G, g.stan))[0].tekst, /Główny powód: raty pożyczek \([\d\s]+ kr\)/);
});

test('zapis: pożyczki wracają i spłacają się tak samo; stary albo zepsuty zapis — bez pożyczek; moduły czyste', () => {
  const g = miasto(); g.wez('mala'); krokBudzetu(g.B, 50, g.G, g.stan);
  const d = JSON.parse(JSON.stringify({ G: zapiszGospodarke(g.G), B: zapiszBudzet(g.B) }));
  const G = wczytajGospodarke(d.G), B = wczytajBudzet(d.B); assert.deepEqual(G.podatki.bank, g.G.podatki.bank);
  krokGospodarki(G, 1, g.m, g.W); krokGospodarki(g.G, 1, g.m, g.W);
  krokBudzetu(B, 5 * M, G, g.stan); krokBudzetu(g.B, 5 * M, g.G, g.stan);
  assert.deepEqual(G.podatki.bank, g.G.podatki.bank); assert.equal(G.podatki.historia.at(-1).raty, g.G.podatki.historia.at(-1).raty);
  const stary = zapiszPodatki(g.G.podatki); delete stary.bank; delete stary.miesiac.pozyczki;
  const W = wczytajPodatki(stary); assert.deepEqual(W.bank, utworzBank()); assert.equal(W.miesiac.pozyczki, 0);
  for (const zle of [null, 5, { czynne: 'x' }, { czynne: [{ nr: 1, kapital: 'a' }, null], historia: 'z' }]) assert.deepEqual(wczytajBank(zle), utworzBank());
  const K = utworzBank(); dopiszPozyczke(K, { ...BANK.oferty[0], stopa: 0.02, rata: 1 }, 0.5); rozlozPozyczki(K); assert.equal(K.czynne[0].zostalo, 12);
  for (const p of ['bankMiasta.js', 'bankPanel.js']) assert.doesNotMatch(readFileSync(new URL(`../src/game/cityBuilder/${p}`, import.meta.url), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /from 'three|document\.|window\.|Math\.random|performance\.now|Date\.now/, p);
});
