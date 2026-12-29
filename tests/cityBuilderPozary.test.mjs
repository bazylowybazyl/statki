// Pożary w mieście: ogień, wozy, ruina i odbudowa, uczciwość, zapis, panel. Miasto próbne zasiedlone jak w demie agentów.
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { wczytajMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { krokGospodarki, zapiszGospodarke, wczytajGospodarke } from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { podpal, plonie, pozaryCzynne, szansaPozaru, wartoscBudynku, wezwania, wozWyjechal, wozNaMiejscu, wozOdjechal, mozeWracac, ustawPozary, odbierzKasePozarow, wczytajPozary } from '../src/game/cityBuilder/pozaryMiasta.js';
import { danePozarow, uwagiPozarow, uwagiOgnia, opisPozaru } from '../src/game/cityBuilder/pozaryPanel.js';
import { POZARY, FAZY_POZARU } from '../src/game/cityBuilder/pozaryLiczby.js';
import { zasiedl } from '../dema/agenci-miasta/ludzie.js';

const plik = readFileSync(new URL('../dema/agenci-miasta/miasta/srednie.json', import.meta.url), 'utf8');
/** Miasto 5 tys. osób z jedną strażą albo bez niej; `cicho` — nic nie zapala się samo. */
function miasto({ straz = true, cicho = true } = {}) {
  const m = wczytajMiasto(plik);
  if (!straz) for (const b of [...m.stan.budowle]) if (b.rodzaj === 'straz-pozarna') assert.ok(wykonaj(m, { typ: 'usun', x: b.x, y: b.y }).ok);
  const { G } = zasiedl(m, 5000), g = { G, m, zd: [] }; G.pozaryCzynne = true;
  if (!cicho) G.pozary.ostrzezenie = G.czas - POZARY.ostrzezenie;
  g.czas = (s, f = () => false) => { for (let i = 0; i < s; i++) { if (cicho) { G.pozary.ostrzezenie = G.czas; } krokGospodarki(G, 1, m, null, g.zd); if (f()) return i + 1; } return s; };
  g.typ = (typ, f = () => true) => G.B.find((b) => b && b.typ === typ && f(b));
  g.stany = () => g.zd.filter((q) => q.typ === 'pozar').map((q) => q.stan);
  return g;
}
const straz = (g) => g.G.B.find((b) => b && b.kl === 'straz-pozarna');

test('straż w zasięgu: wóz dojeżdża, gasi, budynek chwilę stoi zamknięty, a miasto płaci tylko za naprawę', () => {
  const g = miasto(), { G } = g, s = straz(g), b = G.B.filter((q) => q && q.typ === 'przemyslowa' && q.pracuje > 5).sort((a, c) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(c.x - s.x, c.y - s.y))[0], ludzi = b.pracuje;
  const p = podpal(G, b, g.zd); g.czas(POZARY.ogien.zgloszenie + 2); assert.equal(G.pozary.lista[0], p); assert.ok(p.zgloszony && p.droga.length > 0, 'wóz ruszył');
  const fazy = new Set(); g.czas(900, () => { fazy.add(p.faza); assert.ok(FAZY_POZARU.includes(p.faza) && p.sila >= 0 && p.sila <= 1); return !G.pozary.lista.length; });
  assert.deepEqual(G.pozary.lista, []); assert.ok(!p.ruina && p.spalone < 0.5 && fazy.has('dogaszanie') && fazy.has('slad'), [...fazy].join());
  assert.ok(!b.zamkniety && !b.plac && b.pracuje >= ludzi * 0.95, 'załoga została'); assert.ok(p.koszt < wartoscBudynku(b) * 0.5);
  assert.equal(odbierzKasePozarow(G, 1e6), -p.koszt); assert.equal(odbierzKasePozarow(G), 0); assert.deepEqual(g.stany(), ['zgloszony', 'ugaszony', 'koniec']);
});

test('bez straży: ruina, ogień u sąsiadów, potem drukarki; nikt nie ginie i wszyscy wracają', DLUGI, () => {
  const g = miasto({ straz: false }), { G } = g, ludnosc = G.sumy.ludnosc, blisko = (b) => G.B.filter((q) => q && q !== b && q.m > 0 && Math.hypot(q.x - b.x, q.y - b.y) - q.r - b.r < 6).length;
  const b = G.B.filter((q) => q && q.m > 0 && q.mieszka > 20).sort((a, c) => blisko(c) - blisko(a))[0], nr = G.mapa.get(b.id), mieszka = b.mieszka;
  G.pozary.konto = 0; podpal(G, b, g.zd); let najwiecej = 0, czekalo = 0;
  g.czas(1500, () => { najwiecej = Math.max(najwiecej, G.pozary.lista.length); czekalo = Math.max(czekalo, G.sumy.wPrzebudowie); return false; });
  assert.ok(G.B[nr].spalony && G.B[nr].plac, 'ruina bez pieniędzy czeka'); assert.ok(uwagiPozarow(G).some((t) => /pieniądze/.test(t)));
  assert.ok(najwiecej > 1 && najwiecej <= POZARY.przeskok.razem, `w ognisku ${najwiecej}`); assert.ok(czekalo >= mieszka); assert.equal(G.sumy.ludnosc, ludnosc, 'nikt nie zginął');
  odbierzKasePozarow(G, 1e7); g.czas(900, () => !G.pozary.lista.length);
  assert.deepEqual(G.pozary.lista, []); assert.ok(!G.B[nr].plac && !G.B[nr].spalony); assert.equal(G.sumy.wPrzebudowie, 0); assert.ok(G.B[nr].mieszka >= mieszka * 0.9, `${G.B[nr].mieszka} z ${mieszka}`); assert.ok(odbierzKasePozarow(G) < 0);
});

test('elektrownia bez straży staje na krócej niż 45 s i nigdy nie jest ruiną', DLUGI, () => {
  const g = miasto({ straz: false }), { G } = g, e = G.B.find((b) => b && b.kl === 'elektrownia'), p = podpal(G, e, g.zd); let stoi = 0, przed = [p.sila, p.spalone];
  g.czas(2000, () => { if (e.zamkniety) stoi++; assert.ok(Math.abs(p.sila - przed[0]) < 0.05 && Math.abs(p.spalone - przed[1]) < 0.05, 'obraz nie skacze'); przed = [p.sila, p.spalone]; return !G.pozary.lista.length; });
  assert.ok(stoi > 0 && stoi < 45, `stała ${stoi} s`); assert.ok(!p.ruina && p.koszt >= 0.95 * POZARY.zrodla.strata * wartoscBudynku(e), `koszt ${p.koszt}`); assert.ok(!g.zd.some((q) => q.typ === 'zwolnienia'));
});

test('uczciwość: ostrzeżenie dobę wcześniej, limit ognisk naraz, małe miasto się nie pali, a wyłączone pożary gasną', DLUGI, () => {
  const g = miasto({ straz: false, cicho: false }), { G } = g; G.pozary.ostrzezenie = null; const t0 = G.czas; g.czas(2); assert.deepEqual(g.stany(), ['zapowiedz']); assert.ok(uwagiPozarow(G).some((t) => /jutro/.test(t)));
  g.czas(POZARY.ostrzezenie - 5); assert.equal(G.pozary.nr, 0); assert.ok(!pozaryCzynne(G)); let naraz = 0;
  g.czas(3600, () => { naraz = Math.max(naraz, new Set(G.pozary.lista.filter(plonie).map((p) => p.ognisko)).size); return false; });
  assert.ok(G.pozary.nr >= 2, `pożarów ${G.pozary.nr}`); assert.ok(naraz <= Math.min(POZARY.szansa.maks, 1 + Math.floor(G.sumy.ludnosc / POZARY.szansa.naOgnisko))); assert.ok(G.czas - t0 > POZARY.ostrzezenie);
  for (const p of G.pozary.lista) if (plonie(p) && !p.ruina) p.spalone = 0.2;
  podpal(G, g.typ('handlowa', (b) => !b.plac), g.zd); ustawPozary(G, false); const n = G.pozary.nr; g.czas(POZARY.gaszenie.wylaczone + POZARY.ogien.dopala + 3); assert.ok(!G.pozary.lista.some(plonie)); g.czas(1800); assert.equal(G.pozary.nr, n);
});

test('szansa: przemysł i elektrownia częściej niż dom, dom częściej niż biuro; brak wody i załogi szkodzą, straż pomaga, a sama straż się nie pali', () => {
  const g = miasto(), { G } = g, baza = { ...g.typ('mieszkaniowa'), m: 100, m0: 0, p: 0, mieszka: 50, poziom: 2, woda: true, plac: false, zamkniety: false, tUslug: [99, 99, 99, 99] }, s = (o) => szansaPozaru(G, { ...baza, ...o });
  const dom = s({}), zaklad = { m: 0, p: 100, pracuje: 100, mieszka: 0 };
  assert.ok(s({ ...zaklad, typ: 'przemyslowa' }) > 2 * dom && s({ ...zaklad, typ: 'usluga', kl: 'elektrownia' }) > s({ ...zaklad, typ: 'przemyslowa' }) && dom > s({ ...zaklad, typ: 'biurowa' }));
  assert.ok(s({ woda: false }) > dom && s({ tUslug: [2, 99, 99, 99] }) < dom && s({ poziom: 1, od: G.czas - 9999, mieszka: 100 }) > dom); assert.ok(s({ ...zaklad, typ: 'przemyslowa', pracuje: 10 }) > s({ ...zaklad, typ: 'przemyslowa' }));
  assert.equal(szansaPozaru(G, straz(g)), 0); assert.equal(s({ ...zaklad, typ: 'usluga', kl: 'park-maly' }), 0);
});

test('wozy z ulic: wezwanie z liczbą brakujących, meldunki, powrót dopiero po ogniu; bez wozu na miejscu ogień rośnie', () => {
  const g = miasto(), { G } = g, b = g.typ('mieszkaniowa', (q) => q.mieszka > 10); G.agenciCzynni = true; const p = podpal(G, b, g.zd);
  assert.deepEqual(wezwania(G), [], 'nikt jeszcze nie zgłosił'); g.czas(POZARY.ogien.zgloszenie + 1); assert.deepEqual(wezwania(G).map((w) => [w.nr, w.id, w.brakuje]), [[p.nr, b.id, 1]]); assert.equal(G.B[wezwania(G)[0].cel], b);
  wozWyjechal(G, p.nr, 's1', 90); assert.deepEqual(wezwania(G), []); assert.match(danePozarow(G).pali[0].opis, /za 2 min|za 90 s|za 1 min/); const przed = p.sila; g.czas(60); assert.ok(p.sila > przed);
  wozOdjechal(G, p.nr, 's1'); assert.equal(wezwania(G)[0].brakuje, 1, 'wóz zawrócił'); wozWyjechal(G, p.nr, 's2', 5); wozNaMiejscu(G, p.nr, 's2'); assert.equal(p.wozy, 1); assert.ok(!mozeWracac(G, p.nr));
  const Z = wczytajPozary(JSON.parse(JSON.stringify(G.pozary))); assert.equal(Z.lista[0].wozy, 0, 'ruchu się nie zapisuje, ogień prosi o wozy od nowa');
  g.czas(400, () => mozeWracac(G, p.nr)); assert.ok(mozeWracac(G, p.nr) && !p.ruina); wozOdjechal(G, p.nr, 's2'); assert.equal(p.wozy, 0);
});

test('zapis w środku pożaru gra dalej tak samo, a dawny i zepsuty zapis to miasto bez pożarów', () => {
  const g = miasto({ cicho: false }), { G } = g; podpal(G, g.typ('przemyslowa')); g.czas(150);
  const d = JSON.parse(JSON.stringify(zapiszGospodarke(G))), H = wczytajGospodarke(JSON.parse(JSON.stringify(d))); H.pozaryCzynne = true; H.statek.t = G.statek.t;
  for (let i = 0; i < 500; i++) { krokGospodarki(G, 1, g.m, null); krokGospodarki(H, 1, g.m, null); }
  assert.deepEqual(JSON.parse(JSON.stringify(H.pozary)), JSON.parse(JSON.stringify(G.pozary)));
  delete d.pozary; assert.deepEqual(wczytajGospodarke(d).pozary.lista, []);
  for (const zly of [null, 5, {}, { lista: [null, { nr: 1 }, { id: 'x', sila: 'a' }], historia: 3 }]) { const R = wczytajPozary(zly); assert.deepEqual([R.lista, R.wlaczone, R.historia], [[], true, []]); }
});

test('zburzony budynek kończy pożar; panel i karta mówią, co się dzieje', () => {
  const g = miasto(), { G } = g, b = G.B.find((q) => q && q.kl === 'magazyn'); podpal(G, b, g.zd); g.czas(40); const D = danePozarow(G);
  assert.equal(D.pali.length, 1); assert.deepEqual([D.pali[0].id, D.pali[0].x, D.pali[0].y, D.stacji], [b.id, b.x, b.y, 1]); assert.match(D.pali[0].opis, /straż|gasi|gaszą/); assert.match(uwagiOgnia(G, b)[0], /^Pożar/); assert.match(uwagiPozarow(G)[0], /1 pożar/);
  { const p = G.pozary.lista[0], kot = G.kot[G.mapa.get(b.id)]; p.droga = []; p.wozy = 0; G.kot[G.mapa.get(b.id)] = null; assert.match(danePozarow(G).pali[0].opis, /nie ma przejazdu/); G.kot[G.mapa.get(b.id)] = kot; assert.match(danePozarow(G).pali[0].opis, /zajęte/); }
  for (const q of g.zd.filter((z) => z.typ === 'pozar')) assert.ok(opisPozaru(q)?.length > 10);
  assert.ok(wykonaj(g.m, { typ: 'usun', x: b.x, y: b.y }).ok); g.czas(5); assert.deepEqual(G.pozary.lista, []); assert.equal(danePozarow(G).pali.length, 0);
});

test('moduły pożarów są czyste: bez three, DOM i losowości rozgrywki', () => {
  const kat = new URL('../src/game/cityBuilder/', import.meta.url), pliki = readdirSync(kat).filter((p) => p.startsWith('pozary')); assert.equal(pliki.length, 3);
  for (const p of pliki) assert.doesNotMatch(readFileSync(new URL(p, kat), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /from 'three|document\.|window\.|Math\.random|performance\.now|Date\.now/, p);
});
