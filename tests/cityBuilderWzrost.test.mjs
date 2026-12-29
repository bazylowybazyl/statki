// City builder — STOPNIOWY WZROST ZABUDOWY (src/game/cityBuilder/wzrostBudowy.js, etap P1): strefa zaczyna pusta
// i zabudowuje się do poziomu 1 (klasa drogi = sufit), kolejność działek z ziarna (rząd frontowy i bliżej cytadeli
// najpierw), skończona flota drukarek z doków cytadeli (kolejka, duża budowla — dwie drukarki), deterministyczność przy
// przewijaniu czasu (jednym krokiem i w kawałkach), zapis i wczytanie w trakcie budowy, odwołanie budowy i cofnięcie,
// przebudowa obok bez burzenia, „od razu” = dzisiejszy układ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzMiasto, wykonaj, zapiszMiasto, wczytajMiasto, strefaMiasta, ramkaStrefy } from '../src/game/cityBuilder/miastoBudowy.js';
import {
  WZROST, utworzWzrost, zastosujZmiany, krok, przewin, budynkiPoziomu, stanBudynku, drukBudynku, strefaGotowa, liczbyWzrostu,
  zapiszWzrost, wczytajWzrost, pozycjaDrukarki, dokDrukarki, czasDruku, poprzedniaStrefa, suwnicaDrukarki,
  rusztowaniaWzrostu, wysokoscRusztowania, placeWzrostu, opisDruku, ustawObrysyDruku
} from '../src/game/cityBuilder/wzrostBudowy.js';
import { POZIOM_KLASY, ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';

const ok = (m, p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${p.typ}: ${r.blad}`); return r; };
const wyloty = (m) => ['E', 'N', 'W', 'S'].map((b) => { const w = m.stan.wezly.find((q) => q.wylot === b); return [w.x, w.y]; });
/** Budynki układu dla logiki (środek rzutu = położenie, wysokość z rzutu — test nie zna modeli). */
const dlaLogiki = (lista) => lista.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 12 + (b.gl % 20), rzad: b.rzad, klocek: b.klocek, b }));
/** Miasto z jedną drogą z bramy E klasy `klasa` i strefą mieszkaniową po jej stronie; zwraca { m, k, r }. */
function miastoZeStrefa(klasa = 'ulica', strefa = 'mieszkaniowa', zabudowa = null) {
  const m = utworzMiasto({ ziarno: 417, ...(zabudowa ? { zabudowa } : {}) });
  const [E] = wyloty(m);
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 520, E[1]]], klasa });
  const r = ok(m, { typ: 'wylej', strefa, x: E[0] + 260, y: E[1] + 40 });
  assert.equal(r.zmiany.strefy.dodane.length, 1);
  return { m, k: r.zmiany.strefy.dodane[0], r };
}
/** Wzrost z jedną strefą (układ poziomu 1). */
function wzrostZeStrefa(m, k) {
  const W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: m.stan.ziarno });
  const w = strefaMiasta(m, k);
  zastosujZmiany(W, { dodane: [{ klucz: k, typ: w.strefa.typ, budynki: dlaLogiki(budynkiPoziomu(m, k, 1)), sufit: w.strefa.poziom }] });
  return W;
}
/** Stan do porównań: JSON z czasem zaokrąglonym (suma kroków float). */
const stan = (W) => JSON.stringify({ ...W, czas: Math.round(W.czas * 1000) / 1000 });

test('strefa zaczyna pusta na poziomie 1, klasa drogi to sufit; kolejność z ziarna — rząd frontowy i bliżej cytadeli najpierw', () => {
  for (const klasa of ['dojazd', 'ulica', 'aleja', 'arteria']) {
    const { m, k } = miastoZeStrefa(klasa);
    const W = wzrostZeStrefa(m, k);
    const z = W.strefy[k];
    assert.equal(z.poziom, 1, klasa);
    assert.equal(z.sufit, POZIOM_KLASY[klasa], `sufit ${klasa}`);
    assert.ok(z.e.every((q) => q.st === 0), 'pusta (plac budowy)');
    assert.ok(z.e.length >= 3, `działki ${klasa}: ${z.e.length}`);
    // poziom 1 = układ dojazdu: niska zabudowa niezależnie od klasy drogi
    assert.ok(budynkiPoziomu(m, k, 1).every((b) => b.poziom === 1));
    // kolejność: permutacja, powtarzalna
    assert.deepEqual([...z.kol].sort((a, b) => a - b), z.e.map((_, i) => i));
    assert.deepEqual(wzrostZeStrefa(m, k).strefy[k].kol, z.kol, 'ta sama kolejność drugi raz');
    // rząd frontowy (rzad 0) średnio wcześniej niż rzędy dalej
    const lista = budynkiPoziomu(m, k, 1), poz = new Map(z.kol.map((i, n) => [i, n]));
    const sr = (f) => { const a = lista.map((b, i) => [b, i]).filter(([b]) => f(b)).map(([, i]) => poz.get(i)); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null; };
    const front = sr((b) => (b.rzad ?? 1) === 0), dalej = sr((b) => (b.rzad ?? 1) > 0);
    if (front !== null && dalej !== null) assert.ok(front < dalej, `${klasa}: front ${front} < dalej ${dalej}`);
  }
});

test('„od razu” = dzisiejszy układ: poziom sufitu to te same obiekty budynków co strefa miasta', () => {
  const { m, k } = miastoZeStrefa('aleja');
  const w = strefaMiasta(m, k);
  assert.equal(budynkiPoziomu(m, k, w.strefa.poziom), w.budynki);
  assert.equal(budynkiPoziomu(m, k, 9), w.budynki);
  // niższy poziom: inny układ, id z poziomem, liczony raz
  const p1 = budynkiPoziomu(m, k, 1);
  assert.notEqual(p1, w.budynki);
  assert.ok(p1.every((b, i) => b.id === `${k}/p1/${i}` && b.strefa === k));
  assert.equal(budynkiPoziomu(m, k, 1), p1);
  // dojazd: poziom 1 to sufit — układ jak dziś
  const d = miastoZeStrefa('dojazd');
  assert.equal(budynkiPoziomu(d.m, d.k, 1), strefaMiasta(d.m, d.k).budynki);
});

test('drukarki z cytadeli: skończona flota, kolejka działek, start od razu, budowa kończy się, drukarki wracają do doku', () => {
  const { m, k } = miastoZeStrefa('ulica');
  const W = wzrostZeStrefa(m, k);
  const n = W.strefy[k].e.length;
  // pierwszy krok logiki: drukarki ruszają od razu (najwyżej tyle, ile działek i floty)
  przewin(W, WZROST.krok);
  const L0 = liczbyWzrostu(W);
  assert.equal(L0.drukarki.lot, Math.min(n, WZROST.drukarki), JSON.stringify(L0));
  assert.equal(L0.dzialki.druk, Math.min(n, WZROST.drukarki));
  // w każdej chwili najwyżej flota drukuje; pierwszy budynek gotowy po kilku–kilkunastu sekundach
  let pierwszy = null, maks = 0;
  for (let t = 0; t < 400 && !strefaGotowa(W, k); t++) {
    const ev = przewin(W, 1);
    if (pierwszy === null && ev.some((e) => e.typ === 'koniec')) pierwszy = W.czas;
    const L = liczbyWzrostu(W);
    maks = Math.max(maks, L.wDruku);
    assert.ok(L.drukarki.druk <= WZROST.drukarki);
  }
  assert.ok(strefaGotowa(W, k), 'strefa zabudowana');
  assert.ok(maks >= 1 && maks <= WZROST.drukarki);
  assert.ok(pierwszy > 3 && pierwszy < 30, `pierwszy budynek po ${pierwszy} s`);
  przewin(W, 60);
  const L = liczbyWzrostu(W);
  assert.equal(L.drukarki.dok, WZROST.drukarki, `drukarki w doku: ${JSON.stringify(L.drukarki)}`);
  for (const d of W.drukarki) assert.deepEqual(pozycjaDrukarki(W, d, W.czas).map(Math.round), dokDrukarki(W, d.id).map(Math.round));
});

test('druk: linia rośnie od ziemi do szczytu w czasie druku; duża budowla dostaje drugą drukarkę (szybciej)', () => {
  const W = utworzWzrost({ cytadela: { x: 0, y: 0 } });
  zastosujZmiany(W, { dodane: [{ klucz: 'kombinat', budynki: [{ x: 600, y: 0, obrot: 0, dl: 156, gl: 156, h: 30 }], sufit: 4 }] });
  przewin(W, WZROST.krok);
  // jedna działka: pierwsza drukarka leci, następna wolna dołącza (duża budowla)
  const j = W.strefy.kombinat.druk[0];
  assert.equal(j.dr.length, 2, 'dwie drukarki przy kombinacie');
  let start = null;
  for (let t = 0; t < 200 && !strefaGotowa(W, 'kombinat'); t += 0.5) {
    przewin(W, 0.5);
    const d = drukBudynku(W, 'kombinat', 0);
    if (d && start === null) start = W.czas;
    if (d) assert.ok(d.p >= 0 && d.p <= 1);
  }
  assert.ok(strefaGotowa(W, 'kombinat'));
  const jedna = czasDruku(156, 156, 30);
  assert.ok(W.czas - start < jedna, `druk dwiema drukarkami ${W.czas - start} s < jedną ${jedna} s`);
  assert.equal(drukBudynku(W, 'kombinat', 0), null);
});

test('deterministyczność: przewinięcie jednym krokiem, krokami klatek i w nierównych kawałkach daje ten sam stan (z ulepszeniem)', () => {
  const { m, k } = miastoZeStrefa('aleja');
  const A = wzrostZeStrefa(m, k), B = wzrostZeStrefa(m, k), C = wzrostZeStrefa(m, k), o = { uklad: ukladDla(m) };
  przewin(A, 200, [], o);
  for (let i = 0; i < 12000; i++) krok(B, 1 / 60, [], o);
  let t = 0, i = 0;
  while (t < 200 - 1e-9) { const d = Math.min(200 - t, [0.013, 0.37, 0.05, 1.9, 0.0071][i++ % 5]); krok(C, d, [], o); t += d; }
  assert.ok(A.strefy[k].przejscie || A.strefy[k].poziom > 1, 'w 200 s zaczęło się ulepszanie');
  assert.equal(stan(B), stan(A));
  assert.equal(stan(C), stan(A));
  assert.ok(liczbyWzrostu(A).dzialki.gotowe > 0);
});

test('zapis i wczytanie w trakcie budowy: dalsza budowa jak bez przerwy; zapis miasta niesie wzrost, zapis 5 = wszystko zbudowane', () => {
  const { m, k } = miastoZeStrefa('ulica');
  const A = wzrostZeStrefa(m, k), B = wzrostZeStrefa(m, k);
  przewin(A, 23.7);
  const L = liczbyWzrostu(A);
  assert.ok(L.dzialki.druk > 0 && L.drukarki.dok < WZROST.drukarki, 'w trakcie');
  const B2 = wczytajWzrost(JSON.parse(JSON.stringify(zapiszWzrost(A))));
  przewin(A, 40); przewin(B2, 40); przewin(B, 63.7);
  assert.equal(stan(B2), stan(A));
  assert.equal(stan(B), stan(A));
  // w zapisie miasta (wersja 6, `stan.wzrost`)
  m.stan.wzrost = zapiszWzrost(A);
  const m2 = wczytajMiasto(zapiszMiasto(m));
  assert.equal(m2.stan.wersja, 6);
  assert.equal(stan(wczytajWzrost(m2.stan.wzrost)), stan(A));
  // zły zapis wzrostu → null (strona: wszystko zbudowane)
  assert.equal(wczytajWzrost({ wersja: 99 }), null);
  assert.equal(wczytajWzrost(null), null);
  const v5 = zapiszMiasto(utworzMiasto()); v5.wersja = 5;
  assert.equal(wczytajMiasto(v5).stan.wzrost, undefined);
});

test('odwołanie budowy (usunięcie strefy) zwalnia drukarki bez sierot; cofnięcie przywraca gotowe budynki; przebudowa obok nie burzy', () => {
  const { m, k } = miastoZeStrefa('ulica');
  const W = wzrostZeStrefa(m, k);
  przewin(W, 30);
  const gotowe = W.strefy[k].e.map((q, i) => (q.st === 2 ? i : -1)).filter((i) => i >= 0);
  assert.ok(gotowe.length > 0 && gotowe.length < W.strefy[k].e.length, `w trakcie: ${gotowe.length} / ${W.strefy[k].e.length}`);
  const budynki = dlaLogiki(budynkiPoziomu(m, k, 1));
  zastosujZmiany(W, { usuniete: [k] });
  assert.equal(W.strefy[k], undefined);
  assert.ok(W.drukarki.every((d) => !d.cel || d.cel.k !== k), 'bez drukarek celujących w usuniętą strefę');
  przewin(W, 0.2);
  assert.ok(W.drukarki.every((d) => d.stan === 'dok' || (d.stan === 'lot' && !d.cel)), 'drukarki wracają');
  // cofnięcie (ta sama strefa wraca): gotowe stoją, reszta czeka
  zastosujZmiany(W, { dodane: [{ klucz: k, budynki, sufit: 2 }] });
  assert.deepEqual(W.strefy[k].e.map((q, i) => (q.st === 2 ? i : -1)).filter((i) => i >= 0), gotowe);
  // przebudowa obok: strefa o nowym kluczu z tymi samymi budynkami — gotowe zostają gotowe
  przewin(W, 5);
  const got2 = W.strefy[k].e.map((q, i) => (q.st === 2 ? i : -1)).filter((i) => i >= 0);
  zastosujZmiany(W, { usuniete: [k], dodane: [{ klucz: `${k}-nowy`, budynki, sufit: 2 }] });
  assert.deepEqual(W.strefy[`${k}-nowy`].e.map((q, i) => (q.st === 2 ? i : -1)).filter((i) => i >= 0), got2);
  assert.ok(stanBudynku(W, `${k}-nowy`, got2[0]) === 2);
  // zmiana stylu (ta sama baza klucza) przy gotowej strefie — nowa strefa gotowa od razu
  przewin(W, 300);
  assert.ok(strefaGotowa(W, `${k}-nowy`));
  zastosujZmiany(W, { usuniete: [`${k}-nowy`], dodane: [{ klucz: `${k}-nowy#styl`, budynki: budynki.slice(0, 3), sufit: 2 }] });
  assert.ok(strefaGotowa(W, `${k}-nowy#styl`));
  // strefa „gotowa” (zapis sprzed wzrostu, przełącznik „od razu”)
  zastosujZmiany(W, { dodane: [{ klucz: 'stara', budynki, sufit: 2, poziom: 2, gotowa: true }] });
  assert.ok(strefaGotowa(W, 'stara'));
});

// ------------------------------------------------------------------------------------------------ P2: ulepszanie poziomów

/** Układ poziomu dla logiki (krok z `opcje.uklad`). */
const ukladDla = (m) => (k, p) => { const l = budynkiPoziomu(m, k, p); return l ? dlaLogiki(l) : null; };
/** Przewija do warunku (krokami po 1 s); zwraca zdarzenia. */
function doWarunku(W, f, opcje, maks = 2000) {
  const ev = [];
  for (let t = 0; t < maks && !f(); t++) przewin(W, 1, ev, opcje);
  assert.ok(f(), 'warunek nie spełniony w czasie');
  return ev;
}

test('ulepszanie 1 → 2 → 3: dojrzewanie, grupy (rozbiórka przed drukiem), sufit z klasy drogi, budynki bez zmian zostają', () => {
  const { m, k } = miastoZeStrefa('aleja');
  const W = wzrostZeStrefa(m, k), opcje = { uklad: ukladDla(m) };
  assert.equal(W.strefy[k].sufit, 3);
  const ev = doWarunku(W, () => W.strefy[k].poziom === 3 && strefaGotowa(W, k), opcje, 3000);
  const z = W.strefy[k];
  // stoją tylko budynki układu poziomu 3, reszta rozebrana
  const stojace = z.e.filter((q) => q.st === 2);
  assert.ok(stojace.every((q) => q.p === 3), 'stoi tylko poziom 3');
  assert.equal(stojace.length, budynkiPoziomu(m, k, 3).length, 'cały układ poziomu 3');
  assert.ok(ev.filter((e) => e.typ === 'przejscie').length === 2 && ev.filter((e) => e.typ === 'poziom').length === 2);
  assert.ok(ev.some((e) => e.typ === 'rozebrany'), 'rozbiórki były');
  // sufit: strefa przy alei nie idzie wyżej
  przewin(W, 300, [], opcje);
  assert.equal(W.strefy[k].poziom, 3);
  assert.ok(!W.strefy[k].przejscie);
});

test('grupy przejścia: druk nowego budynku dopiero po rozbiórce starych, na które zachodzi; najwyżej dwie grupy naraz', () => {
  const { m, k } = miastoZeStrefa('ulica');
  const W = wzrostZeStrefa(m, k), opcje = { uklad: ukladDla(m) };
  doWarunku(W, () => !!W.strefy[k].przejscie, opcje);
  const z = W.strefy[k], P = z.przejscie;
  assert.equal(P.cel, 2);
  assert.ok(P.grupy.length >= 2, `grupy: ${P.grupy.length}`);
  // każda grupa: stare zachodzą na nowe (albo sama rozbiórka)
  assert.ok(P.grupy.every((G) => G.stare.length >= 1));
  let maksAktywnych = 0;
  for (let t = 0; t < 2000 && W.strefy[k].przejscie; t++) {
    przewin(W, 0.5, [], opcje);
    const Z = W.strefy[k];
    if (!Z.przejscie) break;
    maksAktywnych = Math.max(maksAktywnych, Z.przejscie.grupy.filter((G) => G.st === 1).length);
    for (const G of Z.przejscie.grupy) {
      const drukNowych = G.nowe.some((i) => Z.e[i].st === 1 || Z.e[i].st === 2);
      if (drukNowych) assert.ok(G.stare.every((i) => Z.e[i].st === 6), 'nowy drukuje się po rozbiórce starych grupy');
    }
  }
  assert.ok(maksAktywnych >= 1 && maksAktywnych <= WZROST.rownolegle, `aktywne grupy ${maksAktywnych}`);
  assert.equal(W.strefy[k].poziom, 2);
});

test('ulepszenie pod rusztowaniem: stare znikają dopiero zakryte, bez rozbiórki drukarkami; druk nowego pod osłoną; osłona opada', () => {
  const { m, k } = miastoZeStrefa('ulica');
  const W = wzrostZeStrefa(m, k), opcje = { uklad: ukladDla(m) };
  assert.equal(W.oslona, true);
  const ev0 = doWarunku(W, () => !!W.strefy[k].przejscie, opcje);
  let osl = ev0.filter((e) => e.typ === 'oslona').length, odsl = 0, zeszlo = 0, niskie = 0;
  for (let n = 0; n < 4000 && W.strefy[k].przejscie; n++) {
    const ev = [];
    przewin(W, 0.2, ev, opcje);
    const Z = W.strefy[k];
    // w grupie z rusztowaniem drukarki nie rozbierają (st 4 / 5 nie występuje)
    assert.ok(Z.e.every((q) => q.st !== 4 && q.st !== 5), 'bez rozbiórki drukarkami');
    osl += ev.filter((e) => e.typ === 'oslona').length; odsl += ev.filter((e) => e.typ === 'odslona').length;
    zeszlo += ev.filter((e) => e.typ === 'rusztowanie').length;
    if (!Z.przejscie) break;
    const r = rusztowaniaWzrostu(W);
    for (const G of Z.przejscie.grupy) {
      if (G.st !== 1 || !G.os) continue;
      // stary znika, gdy osłona już go zakryła
      const hStarych = Math.max(...G.stare.map((n) => Z.e[n].g[5]));
      if (!G.os.zakryte) assert.ok(G.stare.every((n) => Z.e[n].st === 2), 'stare stoją, póki osłona rośnie');
      else if (G.os.tL === null) assert.ok(Math.min(G.os.hc, (W.czas - G.os.tR) * WZROST.rusztowanie.wznos) >= hStarych, 'osłona nad starymi, gdy znikają');
      // płachta zasuwa się dopiero nad dachami starych (nie przecina ich), a podmiana jest po jej zamknięciu
      if (!G.os.zakryte && W.czas >= G.os.tZ - WZROST.rusztowanie.dach) assert.ok(Math.min(G.os.hc, (W.czas - G.os.tR) * WZROST.rusztowanie.wznos) >= hStarych, 'ściany nad starymi, gdy dach się zasuwa');
    }
    // po podmianie zostaje niski płot: druk widać ze wszystkich stron, nie na dnie studni
    for (const q of r) if (q.tL < 0 && W.czas > q.tZ + WZROST.rusztowanie.odkrycie + WZROST.rusztowanie.zjazd) { assert.ok(wysokoscRusztowania(q, W.czas) <= WZROST.rusztowanie.plot + 1e-6); niskie++; }
  }
  assert.equal(W.strefy[k].poziom, 2);
  assert.ok(osl >= 1 && osl === odsl && odsl === zeszlo, `osłony ${osl}, odsłony ${odsl}, zejścia ${zeszlo}`);
  assert.ok(niskie > 0, 'po podmianie zostaje niski płot');
  assert.equal(rusztowaniaWzrostu(W).length, 0, 'po przejściu bez rusztowań');
});

test('ulepszenie „rozbiórka (dawne)”: `oslona = false` — drukarki rozbierają stare jak przed rusztowaniem', () => {
  const { m, k } = miastoZeStrefa('ulica');
  const W = wzrostZeStrefa(m, k), opcje = { uklad: ukladDla(m) };
  W.oslona = false;
  const ev = doWarunku(W, () => W.strefy[k].poziom === 2 && strefaGotowa(W, k), opcje, 3000);
  assert.ok(!ev.some((e) => e.typ === 'oslona'));
  assert.ok(ev.filter((e) => e.typ === 'start').length > 0);
  // rozbiórka linią w dół: w zapisie brak `os`, a przy przejściu były stany 5 (sprawdzamy od nowa krokami)
  const { m: m2, k: k2 } = miastoZeStrefa('ulica');
  const W2 = wzrostZeStrefa(m2, k2); W2.oslona = false;
  doWarunku(W2, () => !!W2.strefy[k2].przejscie, { uklad: ukladDla(m2) });
  let rozb = false;
  for (let n = 0; n < 2000 && W2.strefy[k2].przejscie && !rozb; n++) { przewin(W2, 0.5, [], { uklad: ukladDla(m2) }); rozb = W2.strefy[k2].e.some((q) => q.st === 5); }
  assert.ok(rozb, 'drukarki rozbierają');
});

test('przemysł: małe fabryki ustępują razem pod hutę (grupa z kilkoma starymi i jednym nowym)', () => {
  const { m, k } = miastoZeStrefa('ulica', 'przemyslowa', ZABUDOWA_DOMYSLNA);
  const W = wzrostZeStrefa(m, k), opcje = { uklad: ukladDla(m) };
  doWarunku(W, () => !!W.strefy[k].przejscie, opcje);
  const z = W.strefy[k];
  const huta = z.przejscie.grupy.find((G) => G.nowe.some((i) => /^tn-fh-/.test(z.e[i].b.klocek)));
  assert.ok(huta, `grupa huty: ${z.przejscie.grupy.map((G) => G.nowe.map((i) => z.e[i].b.klocek).join('+')).join(' | ')}`);
  assert.ok(huta.stare.length >= 2, `pod hutę ustępuje ${huta.stare.length} fabryk`);
  doWarunku(W, () => W.strefy[k].poziom === 2 && strefaGotowa(W, k), opcje, 3000);
});

test('pierwszeństwo nowych stref przed ulepszeniami', () => {
  const m = utworzMiasto({ ziarno: 417 });
  const [E, , Wl] = wyloty(m);
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 520, E[1]]], klasa: 'ulica' });
  const k1 = ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: E[0] + 260, y: E[1] + 40 }).zmiany.strefy.dodane[0];
  const W = wzrostZeStrefa(m, k1), opcje = { uklad: ukladDla(m) };
  doWarunku(W, () => !!W.strefy[k1].przejscie, opcje);
  przewin(W, 5, [], opcje);
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [Wl, [Wl[0] - 520, Wl[1]]], klasa: 'ulica' });
  const k2 = ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: Wl[0] - 260, y: Wl[1] + 40 }).zmiany.strefy.dodane[0];
  zastosujZmiany(W, { dodane: [{ klucz: k2, typ: 'mieszkaniowa', budynki: dlaLogiki(budynkiPoziomu(m, k2, 1)), sufit: 2 }] });
  // dopóki nowa strefa ma działki bez drukarki, ulepszenie nie dostaje nowych zadań
  for (let t = 0; t < 600; t++) {
    const przed = new Set(Object.keys(W.strefy[k1].druk));
    przewin(W, 0.1, [], opcje);
    const czeka = W.strefy[k2].e.some((q) => q.st === 0);
    const nowe = Object.keys(W.strefy[k1].druk).filter((i) => !przed.has(i));
    if (czeka) assert.equal(nowe.length, 0, `ulepszenie dostało zadanie, gdy nowa strefa czeka (t ${t})`);
    else break;
  }
});

test('zmiana klasy drogi w dół: nowa strefa przejmuje budynki, nadmiarowe rozbierają drukarki, poziom = nowy sufit', () => {
  const m = utworzMiasto({ ziarno: 417 });
  const [E] = wyloty(m);
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 520, E[1]]], klasa: 'ulica' });
  const k = ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: E[0] + 260, y: E[1] + 40 }).zmiany.strefy.dodane[0];
  const W = wzrostZeStrefa(m, k), opcje = { uklad: ukladDla(m) };
  doWarunku(W, () => W.strefy[k].poziom === 2 && strefaGotowa(W, k), opcje, 3000);
  // klasa drogi: ulica → dojazd (sufit 1) — nowy klucz strefy
  const r = ok(m, { typ: 'klasa', x: E[0] + 260, y: E[1], klasa: 'dojazd' });
  const nowa = r.zmiany.strefy.dodane.find((q) => strefaMiasta(m, q)?.strefa.typ === 'mieszkaniowa');
  assert.ok(nowa && r.zmiany.strefy.usuniete.includes(k));
  const w = strefaMiasta(m, nowa);
  const pop = poprzedniaStrefa(W, r.zmiany.strefy.usuniete, 'mieszkaniowa', ramkaStrefy(w.strefa));
  assert.equal(pop.klucz, k);
  const L = Math.min(pop.poziom, w.strefa.poziom);
  assert.equal(L, 1);
  zastosujZmiany(W, { usuniete: r.zmiany.strefy.usuniete, dodane: [{ klucz: nowa, typ: 'mieszkaniowa', budynki: dlaLogiki(budynkiPoziomu(m, nowa, L)), sufit: w.strefa.poziom, poziom: L, z: pop.klucz }] });
  const z = W.strefy[nowa];
  assert.equal(z.przejscie?.typ, 'przebudowa');
  assert.ok(z.e.some((q) => q.st === 2 && q.stary), 'przejęte budynki poziomu 2 stoją do rozbiórki');
  const ev = doWarunku(W, () => strefaGotowa(W, nowa), opcje, 3000);
  assert.ok(ev.some((e) => e.typ === 'rozebrany' && e.k === nowa));
  const Z = W.strefy[nowa];
  assert.equal(Z.poziom, 1);
  assert.ok(Z.e.filter((q) => q.st === 2).every((q) => !q.stary), 'nadmiarowe rozebrane');
  przewin(W, 200, [], opcje);
  assert.equal(W.strefy[nowa].poziom, 1, 'sufit 1 — bez ulepszeń');
});

test('suwnica: drukarka nad budowlą rozsuwa belkę do szerokości (krótszy bok), szersza budowla — dwie obok siebie', () => {
  const W = utworzWzrost({ cytadela: { x: 0, y: 0 } });
  zastosujZmiany(W, { dodane: [
    { klucz: 'blok', budynki: [{ x: 400, y: 0, obrot: 0.3, dl: 60, gl: 24, h: 30 }], sufit: 1 },
    { klucz: 'kombinat', budynki: [{ x: -600, y: 0, obrot: 0, dl: 156, gl: 156, h: 30 }], sufit: 1 }
  ] });
  przewin(W, 10);
  const nad = (k) => W.drukarki.filter((d) => d.stan === 'druk' && d.cel && d.cel.k === k);
  const b = nad('blok');
  assert.equal(b.length, 1);
  const s = suwnicaDrukarki(W, b[0]);
  assert.ok(Math.abs(s.pol - (24 / 2 + WZROST.suwnica.zapas)) < 1e-6, `rozpiętość ${s.pol}`);
  assert.ok(Math.abs(s.kurs - 0.3) < 1e-6, 'jazda wzdłuż dłuższego boku');
  const kb = nad('kombinat');
  assert.equal(kb.length, 2);
  const s0 = suwnicaDrukarki(W, kb[0]), s1 = suwnicaDrukarki(W, kb[1]);
  assert.ok(s0.pol <= WZROST.suwnica.rozpMax / 2 && Math.abs(s0.pol - (156 / 4 + WZROST.suwnica.zapas)) < 1e-6);
  const p0 = pozycjaDrukarki(W, kb[0], W.czas), p1 = pozycjaDrukarki(W, kb[1], W.czas);
  assert.ok(Math.abs(p0[1] - p1[1]) > 60, `obok siebie: ${p0[1]} / ${p1[1]}`);
  assert.ok(s1.pol === s0.pol);
});

test('głowica nad częściami także na łuku: dwie nadbudówki po kolei, dysza nad nimi, dwie strefy z tym samym modelem dzielą tabelę', () => {
  const kappa = 1 / 120, dl = 60, gl = 23, yF = -11.5, obrot = 0.6, c = [500 - Math.sin(obrot) * (yF + 1 / kappa), 300 + Math.cos(obrot) * (yF + 1 / kappa)];
  const b = { id: 'a', klocek: 'x', x: 500, y: 300, obrot, dl, gl, z: 42, luk: { kappa, yF, xMin: -30, xMax: 30 } }, wej = { x: 500, y: 300, obrot, dl, gl, h: 30, rzad: 0, klocek: 'x', b };
  const obrys = { h: 30, p: [{ od: 0, do: 12, c: [{ r: [-30, 30, -11.5, 11.5], m: null }] }, { od: 12, do: 30, c: [{ r: [-26, -14, -5, 5], m: null }, { r: [15, 25, -6, 4], m: null }] }] };
  const W = utworzWzrost({ ziarno: 1 });
  ustawObrysyDruku(W, () => obrys);
  assert.ok(!JSON.stringify(W).includes('obrysDruku'), 'nie idzie do zapisu');
  zastosujZmiany(W, { dodane: [{ klucz: 's1', typ: 'mieszkaniowa', budynki: [wej], sufit: 1 }] });
  let nad = [0, 0], w = 0;
  for (let i = 0; i < 1500; i++) {
    krok(W, 0.03);
    const d = W.drukarki.find((q) => q.stan === 'druk');
    if (!d || W.czas < d.tOrb + 1.3) continue;
    const p = pozycjaDrukarki(W, d, W.czas, [0, 0, 0]), S = suwnicaDrukarki(W, d);
    if (!S || p[2] - 42 - WZROST.zawis < 13) continue;
    // droga po łuku od środka domu [m] i promień
    const a = Math.atan2(p[0] - c[0], -(p[1] - c[1])) - obrot, x = Math.atan2(Math.sin(a), Math.cos(a)) / kappa;
    w++;
    if (!S.pracuje) continue;
    const k = x < 0 ? 0 : 1, r = obrys.p[1].c[k].r;
    assert.ok(x > r[0] - 0.6 && x < r[1] + 0.6, `dysza pracuje przy x = ${x.toFixed(1)}`);
    assert.ok(S.pol < 5 + WZROST.suwnica.zapas + 0.6, 'belka tak szeroka jak nadbudówka');
    nad[k]++;
  }
  assert.ok(w > 60 && nad[0] > 15 && nad[1] > 15, `nad częściami: ${nad}, razem ${w}`);
  const W2 = utworzWzrost({ ziarno: 5 }), D = [W, W2].map((v) => { if (v === W2) { ustawObrysyDruku(v, () => obrys); } zastosujZmiany(v, { dodane: [{ klucz: 's9', typ: 'mieszkaniowa', budynki: [wej], sufit: 1 }] }); for (let i = 0; i < 100 && !v.strefy.s9.druk[0]; i++) krok(v, 0.1); return opisDruku(v, 's9', 0); });
  assert.ok(D[0].P && D[0].P === D[1].P, 'jedna tabela na model');
});

test('dom gięty po łuku: plac, tor drukarki i rusztowanie idą po łuku budynku i stoją na jego wysokości; dawny styl — prosto', () => {
  const kappa = 1 / 120, dl = 60, gl = 23, yF = -11.5, obrot = 0.6;
  const b = { id: 'a', klocek: 'x', x: 500, y: 300, obrot, dl, gl, z: 42, luk: { kappa, yF, xMin: -30, xMax: 30 } };
  const wej = { x: 500, y: 300, obrot, dl, gl, h: 30, rzad: 0, klocek: 'x', b };
  for (const styl of [undefined, 'dawny']) {
    const W = utworzWzrost({ ziarno: 1 });
    if (styl) W.styl = styl;
    zastosujZmiany(W, { dodane: [{ klucz: 's1', typ: 'mieszkaniowa', budynki: [wej], sufit: 1 }] });
    const P = placeWzrostu(W)[0];
    assert.equal(P.z, 42);
    assert.equal(P.hl, styl ? gl / 2 + 1.5 : gl / 2);
    let najdalej = 0, n = 0, kMin = Infinity, kMax = -Infinity;
    const c = [500 - Math.sin(obrot) * (yF + 1 / kappa), 300 + Math.cos(obrot) * (yF + 1 / kappa)];   // środek łuku
    for (let i = 0; i < 900; i++) {
      krok(W, 0.1);
      const d = W.drukarki.find((q) => q.stan === 'druk');
      if (!d || W.czas < d.tOrb + 1.3) continue;
      const p = pozycjaDrukarki(W, d, W.czas, [0, 0, 0]), S = suwnicaDrukarki(W, d);
      najdalej = Math.max(najdalej, Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - (1 / kappa - gl / 2)));
      kMin = Math.min(kMin, S.kurs); kMax = Math.max(kMax, S.kurs);
      assert.ok(p[2] >= 42 + WZROST.zawis - 1e-6);
      n++;
    }
    assert.ok(n > 30);
    if (styl) assert.ok(najdalej > 2 && kMax - kMin < 1e-9, `dawny: prosto (${najdalej})`);
    else assert.ok(najdalej < 0.05 && kMax - kMin > 0.3, `po łuku: ${najdalej.toFixed(3)}, obrót ${(kMax - kMin).toFixed(3)}`);
  }
});

test('ulepszenie długiego łańcucha: grupy po najwyżej grupaMaks nowych domów, nic nie drukuje się na stojącym, przejście się kończy', () => {
  const stare = Array.from({ length: 24 }, (_, i) => ({ x: 300 + i * 20, y: 0, obrot: 0, dl: 19.9, gl: 20, h: i === 5 ? 90 : 14, rzad: 0, klocek: 's' }));
  const nowe = Array.from({ length: 16 }, (_, i) => ({ x: 305 + i * 30, y: 0, obrot: 0, dl: 29.9, gl: 22, h: 30, rzad: 0, klocek: 'n' }));
  const W = utworzWzrost({ ziarno: 5 });
  zastosujZmiany(W, { dodane: [{ klucz: 'a', typ: 'mieszkaniowa', budynki: stare, sufit: 2 }] });
  const opcje = { uklad: () => nowe }, z = W.strefy.a;
  let grupy = 0, wysokie = 0, i = 0;
  for (; i < 12000 && z.poziom < 2; i++) {
    krok(W, 0.1, [], opcje);
    if (!z.przejscie) continue;
    grupy = z.przejscie.grupy.length;
    for (const G of z.przejscie.grupy) assert.ok(G.nowe.length <= WZROST.grupaMaks);
    for (const q of z.e) if (q.st === 1 && !q.stary) for (const s of z.e) if (s.stary && s.st !== 6) assert.ok(Math.abs(s.g[0] - q.g[0]) >= (s.g[3] + q.g[3]) / 2 - 0.7, 'druk na stojącym domu');
    wysokie = Math.max(wysokie, rusztowaniaWzrostu(W).filter((r) => r.hc > 50).length);
  }
  assert.equal(z.poziom, 2, 'przejście skończone');
  assert.ok(grupy >= 4, `grup ${grupy}`);
  assert.ok(wysokie <= 3, `wysoka osłona tylko przy wysokim domu (${wysokie})`);
});
