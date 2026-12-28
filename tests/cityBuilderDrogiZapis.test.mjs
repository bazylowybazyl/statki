// City builder — DROGI OSIEDLI W STARYM ZAPISIE. `tests/dane/miasto-osiedla-bez-drog.json` zrobił kod sprzed dróg (28.12.2026): duże osiedle gotowe
// na poziomie 2, drugie w połowie budowy, handel w trakcie ulepszenia, biura w przebudowie, przemysł; 3,5 tys. mieszkańców z pracą.
// Dopóki wspólne pliki nie mają opcji `osiedla` (łatka czeka na ocenę układu), testy jej wymagające się pomijają.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { utworzMiasto, wczytajMiasto, wykonaj, strefaMiasta, ramkaStrefy } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzWzrost, wczytajWzrost, zapiszWzrost, uzgodnijStrefy, zastosujZmiany, poprzedniaStrefa, budynkiPoziomu, krok as krokWzrostu } from '../src/game/cityBuilder/wzrostBudowy.js';
import { wczytajGospodarke, krokGospodarki, podsumowanie } from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { zabudujOsiedle } from '../src/game/cityBuilder/osiedleUklad.js';
import { siecOsiedla, drogiOsiedla, sasiedztwoOsiedli, wersjaDrog } from '../src/game/cityBuilder/drogiOsiedli.js';
import { Zajete, rzutBudynku, prostokat4 } from '../src/game/cityBuilder/osiedleGeometria.js';

const LATKA = utworzMiasto({ osiedla: true }).stan.osiedla === true, skip = LATKA ? false : 'wspólne pliki nie mają jeszcze opcji `osiedla`';
const zapis = () => JSON.parse(readFileSync(new URL('./dane/miasto-osiedla-bez-drog.json', import.meta.url), 'utf8'));
const dla = (l) => l.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }));
const stoi = (q) => q.st === 2 || q.st === 4 || q.st === 5, opis = (q) => `${q.b.klocek}@${Math.round(q.g[0])},${Math.round(q.g[1])}`;
const stojace = (W) => Object.values(W.strefy).flatMap((z) => z.e.filter(stoi).map(opis)).sort();
/** Kawałki jezdni sieci `D`, na których stoi któryś z budynków `lista`. */
function naJezdni(D, lista) {
  const Z = new Zajete(), out = [];
  for (const b of lista) for (const q of rzutBudynku(b)) Z.dodaj(q, b);
  for (const o of D.odcinki) {
    if (o.rodzaj !== 'droga' || o.klasa === 'podjazd') continue;
    for (let i = 1; i < o.pkt.length; i++) { const [ax, ay] = o.pkt[i - 1], [bx, by] = o.pkt[i], w = Z.trafia(prostokat4((ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay), o.szer - 0.1), 0); if (w) out.push(`${o.klasa}: ${w.kto.klocek}`); }
  }
  return out;
}
/** Zmiana stref po poleceniu, jak na stronie budowy: poprzednia strefa oddaje stojące budynki i poziom. */
function zmien(m, W, polecenie) {
  const r = wykonaj(m, polecenie);
  assert.ok(r.ok, r.blad);
  const { dodane, usuniete } = r.zmiany.strefy;
  zastosujZmiany(W, { usuniete, dodane: dodane.map((k) => {
    const w = strefaMiasta(m, k), pop = poprzedniaStrefa(W, usuniete, w.strefa.typ, ramkaStrefy(w.strefa)), poziom = pop ? Math.max(1, Math.min(pop.poziom, w.strefa.poziom)) : 1;
    return { klucz: k, typ: w.strefa.typ, budynki: dla(budynkiPoziomu(m, k, poziom, pop && pop.poziom === poziom ? pop.klucz : k)), sufit: w.strefa.poziom, poziom, z: pop ? pop.klucz : null };
  }) });
}
const zbudowane = (W) => Object.values(W.strefy).every((z) => !z.przejscie && z.e.every((q) => q.st === 2 || q.st === 6));

test('droga omija stojący dom: przy starej zabudowie urywa się przed nim, a otwiera, gdy domu już nie ma', () => {
  const d = zapis(), m = wczytajMiasto(d.miasto), pola = sasiedztwoOsiedli(m.stan, m.stan.strefy);
  let naDrodze = 0;
  for (const s0 of m.stan.strefy) {
    const s = { ...s0, ...(pola.get(s0.klucz) || {}) }, z = d.wzrost.strefy[s0.klucz];
    if (!z) continue;                                      // układ stref zmienił się od czasu zapisu: przepina je `uzgodnijStrefy`
    const stare = z.e.filter(stoi).map((q) => q.b), nowe = zabudujOsiedle(s, z.poziom, { ziarno: m.stan.ziarno, styl: m.stan.zabudowa?.[s.typ] || null }).map((b, i) => ({ id: `n${i}`, ...b }));
    naDrodze += naJezdni(siecOsiedla(s, nowe), stare).length;
    for (const zostalo of [1, 0.5, 0]) { const teraz = stare.filter((_, i) => i < stare.length * zostalo); assert.deepEqual(naJezdni(siecOsiedla(s, [...teraz, ...nowe]), teraz), [], `${s.typ}, stoi ${teraz.length} starych`); }
    assert.deepEqual(siecOsiedla(s, nowe).bezDojazdu, []);
  }
  assert.ok(naDrodze > 20, `zapis naprawdę ma domy na nowych drogach (${naDrodze})`);
});

test('zapis sprzed dróg, drogi wyłączone: te same strefy i budynki', () => {
  const d = zapis(), m = wczytajMiasto(d.miasto), W = wczytajWzrost(d.wzrost), przed = stojace(W);
  uzgodnijStrefy(W, m, (b) => dla([b])[0]);
  assert.deepEqual(stojace(W), przed);
  assert.equal(m.stan.osiedla, undefined);
});

test('zapis sprzed dróg, drogi włączone: przebudowa pod rusztowaniem, nikt nie traci domu ani pracy, żaden dom nie stoi na jezdni', { skip }, () => {
  const d = zapis(), m = wczytajMiasto(d.miasto, { osiedla: true }), W = wczytajWzrost(d.wzrost), G = wczytajGospodarke(d.gospodarka), przed = stojace(W), start = podsumowanie(G);
  const u = uzgodnijStrefy(W, m, (b) => dla([b])[0]);
  assert.equal(u.zostaje, przed.length);
  assert.equal(u.wypadlo, 0);
  assert.deepEqual(stojace(W), przed, 'zaraz po wczytaniu stoi to samo');
  assert.ok(Object.values(W.strefy).every((z) => z.przejscie?.typ === 'ulepszenie' && z.klucz.includes('#drogi')));
  let t = 0, dlugosc = 0;
  for (; t < 3000 && !zbudowane(W); t++) {
    krokWzrostu(W, 1, [], {});
    krokGospodarki(G, 1, m, W);
    if (t % 40) continue;
    const p = podsumowanie(G);
    assert.ok(p.ludnosc >= start.ludnosc && p.pracujacy >= start.pracujacy, `po ${t} s: ${p.ludnosc} ludzi, ${p.pracujacy} pracuje`);
    for (const s of m.stan.strefy) { const l = W.strefy[s.klucz].e.filter((q) => q.st !== 6); assert.deepEqual(naJezdni(drogiOsiedla(m.stan, s, l.map((q) => q.b)), l.filter((q) => q.st !== 0 && q.st !== 3).map((q) => q.b)), [], `po ${t} s`); }
  }
  assert.ok(zbudowane(W), `przebudowa skończona po ${t} s`);
  for (const s of m.stan.strefy) {
    const z = W.strefy[s.klucz], l = z.e.filter((q) => q.st === 2), D = drogiOsiedla(m.stan, s, l.map((q) => q.b));
    // stary dom, który i tak pasuje do nowego układu, zostaje na swoim miejscu (do pół metra różnicy)
    const uklad = budynkiPoziomu(m, s.klucz, z.poziom), inny = l.filter((q) => !uklad.some((b) => b.klocek === q.b.klocek && Math.abs(b.x - q.b.x) < 0.51 && Math.abs(b.y - q.b.y) < 0.51));
    assert.equal(l.length, uklad.length);
    assert.deepEqual(inny.map(opis), [], 'stoi dokładnie nowy układ');
    assert.deepEqual(D.bezDojazdu, []);
    dlugosc += D.odcinki.reduce((a, o) => a + (o.rodzaj === 'droga' ? o.dl : 0), 0);
  }
  assert.ok(dlugosc > 4000, `dróg ${Math.round(dlugosc)} m`);
});

test('zapis z inną wersją układu dróg: osiedle przechodzi na obecny układ tą samą przebudową', { skip }, () => {
  const d = zapis(), m = wczytajMiasto(d.miasto, { osiedla: true }), W = wczytajWzrost(d.wzrost);
  uzgodnijStrefy(W, m, (b) => dla([b])[0]);
  for (let t = 0; t < 3000 && !zbudowane(W); t++) krokWzrostu(W, 1, [], {});
  assert.ok(zbudowane(W));
  // ten sam zapis bez zmian zostaje, a z inną wersją w kluczach stref przebudowuje się, choć wszystko dalej stoi
  const przed = stojace(W), z = JSON.stringify(zapiszWzrost(W)), wczytaj = (t) => { const w = wczytajWzrost(JSON.parse(t)); uzgodnijStrefy(w, m, (b) => dla([b])[0]); return w; }, tenSam = wczytaj(z), inny = wczytaj(z.replace(/#drogi\d+/g, '#drogi0'));
  assert.ok(wersjaDrog(m.stan.strefy[0].klucz) > 0 && zbudowane(tenSam));
  assert.deepEqual(stojace(tenSam), przed);
  assert.deepEqual(stojace(inny), przed, 'zaraz po wczytaniu stoi to samo');
  assert.ok(Object.values(inny.strefy).every((q) => q.przejscie?.typ === 'ulepszenie'), 'każda strefa ma przebudowę');
});

test('przełącznik w grze: włączenie i wyłączenie dróg zmienia układ tą samą przebudową, cofnięcie wraca od razu', { skip }, () => {
  const d = zapis(), m = wczytajMiasto(d.miasto), W = wczytajWzrost(d.wzrost), przed = stojace(W);
  uzgodnijStrefy(W, m, (b) => dla([b])[0]);
  zmien(m, W, { typ: 'osiedla', wlacz: true });
  assert.deepEqual(stojace(W), przed, 'po przełączeniu nic nie znika');
  assert.ok(m.stan.strefy.every((s) => s.klucz.includes('#drogi') && W.strefy[s.klucz].przejscie));
  assert.equal(wykonaj(m, { typ: 'osiedla', wlacz: true }).ok, false);
  zmien(m, W, { typ: 'cofnij' });
  assert.equal(m.stan.osiedla, undefined);
  assert.deepEqual(stojace(W), przed);
  assert.ok(m.stan.strefy.every((s) => !s.klucz.includes('#drogi')));
});

test('osiedle domalowane za sklepami: sklepy robią miejsce na wjazd, reszta zostaje na swoich miejscach', { skip }, () => {
  const O = 26, m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA, osiedla: true }), W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 });
  zmien(m, W, { typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[7 * O, 0], [30 * O, 0]] });
  zmien(m, W, { typ: 'prostokat', strefa: 'handlowa', x0: 9.5 * O, y0: O, x1: 29.5 * O, y1: O });
  for (let t = 0; t < 900 && !zbudowane(W); t++) krokWzrostu(W, 1, [], {});
  const sklepy = () => Object.values(W.strefy).filter((z) => z.typ === 'handlowa').flatMap((z) => z.e.filter(stoi).map(opis)), byly = sklepy();
  assert.ok(byly.length > 8);
  zmien(m, W, { typ: 'prostokat', strefa: 'mieszkaniowa', x0: 9.5 * O, y0: 2 * O, x1: 29.5 * O, y1: 6 * O });
  const A = m.stan.strefy.find((s) => s.typ === 'handlowa');
  assert.ok(A.przejazdy?.length > 0, 'sklepy zostawiają przejazd');
  assert.deepEqual(sklepy(), byly, 'zaraz po malowaniu stoją wszystkie');
  for (let t = 0; t < 1500 && !zbudowane(W); t++) krokWzrostu(W, 1, [], {});
  const sa = new Set(sklepy()), zostalo = byly.filter((b) => sa.has(b)).length;
  assert.ok(zostalo >= byly.length * 0.4, `na swoich miejscach ${zostalo} z ${byly.length} sklepów`);
  for (const s of m.stan.strefy) assert.deepEqual(drogiOsiedla(m.stan, s, W.strefy[s.klucz].e.filter((q) => q.st === 2).map((q) => q.b)).bezDojazdu, []);
});
