// City builder (src/game/cityBuilder/): stan miasta jako dane, polecenia, komórki zabudowy, strefy z komórek i zabudowa.
// Powtarzalność (te same polecenia — ten sam stan), zapis i wczytanie, cofnij, lokalność zmian (strefy i budynki daleko
// od zmiany zostają bit w bit), komórki (kolumny i rzędy po oczku, naroża proste, odstęp standardowy: kwartał między
// równoległymi drogami wypełniony bez dziur i nakładek dla czterech klas), wylanie i prostokąt komórek, łuk, skrzyżowanie
// skośne bez nakładek stref, podział drogi zostawia malowanie, buldożer usuwa komórki, podział ziemi między dwiema
// drogami po połowie, kwartał zamknięty drogami w całości, cytadela (cokół, cztery bramy z początkami dróg, klasa
// z dołączonej drogi, ochrona, strefy poza cokołem), drogi (przecięcia, łuk, krzywa, przyciąganie do końca początku),
// zakręty (węzeł o dwóch ramionach → łuk, ponowne dopasowanie po zmianie klasy), przejścia klas (zwężenie, plan gruntu
// bez łaty), łuki i ronda gładkie, zamknięte końce, rondo, buldożer, zmiana klasy i poziom zabudowy, budynki w strefach
// i bez nakładania, lista zmian (kawałki gruntu, strefy, strony komórek), plan ręczny gruntu.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  utworzMiasto, wykonaj, zapiszMiasto, wczytajMiasto, planGruntu, terenJakoLaka, gruntStrefy, strefaMiasta, lukPrzezPunkty,
  krzywaGladka, kawalkiRamki, komorkiPolecenia, liczbyMiasta, stronaKomorek
} from '../src/game/cityBuilder/miastoBudowy.js';
import { KAWALEK } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { CYTADELA, ZAKRETY, PRZEJSCIA, KOMORKI, KLASY_BUDOWY, SIATKA, polSzerokosci, POZIOM_KLASY, odstepStandardowy } from '../src/game/cityBuilder/katalogBudowy.js';
import { komorkaPod, wWielokacie } from '../src/game/cityBuilder/komorkiBudowy.js';
import { cykleGrafu } from '../src/game/cityBuilder/strefyBudowy.js';
import { odlCokolu, obrysCokolu, problemySkrzyzowan, SKRZYZOWANIA } from '../src/game/cityBuilder/grafBudowy.js';
import { rondaStanu, problemyRond } from '../src/game/cityBuilder/rondaDrog.js';
import { przejsciaStanu } from '../src/game/cityBuilder/przejsciaDrog.js';
import { dodatkiDrog } from '../src/game/cityBuilder/dodatkiDrog.js';
import { odlKsztaltu, naWielokaty } from '../src/game/cityPlan/ksztalty.js';
import { lancuchRzutu } from '../src/game/cityPlan/giecieBudynkow.js';
import { gruntMiasta } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { R as RODZ } from '../src/game/cityPlan/grunt/przekroje.js';

/** Wolne końce początków dróg cytadeli w kolejności bram E, N, W, S. */
const wyloty = (m) => ['E', 'N', 'W', 'S'].map((b) => { const w = m.stan.wezly.find((q) => q.wylot === b); return w ? [w.x, w.y] : null; });
/** Największy skręt w węźle o dwóch ramionach (poza pierścieniami rond) [°] i jego miejsce. */
function maksSkret(st) {
  const kr = st.wezly.map(() => []);
  st.krawedzie.forEach((k, i) => { kr[k.a].push(i); kr[k.b].push(i); });
  let maks = 0, gdzie = null;
  st.wezly.forEach((w, i) => {
    if (kr[i].length !== 2 || kr[i].some((e) => st.krawedzie[e].pierscien)) return;
    const d = kr[i].map((e) => { const k = st.krawedzie[e], o = st.wezly[k.a === i ? k.b : k.a], L = Math.hypot(o.x - w.x, o.y - w.y); return [(o.x - w.x) / L, (o.y - w.y) / L]; });
    const sk = 180 - (Math.acos(Math.max(-1, Math.min(1, d[0][0] * d[1][0] + d[0][1] * d[1][1]))) * 180) / Math.PI;
    if (sk > maks) { maks = sk; gdzie = [w.x, w.y]; }
  });
  return { maks, gdzie };
}
const ok = (m, p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${p.typ}: ${r.blad}`); return r; };
/** Skręt w wierzchołku B łamanej A → B → C [°]. */
const skretTrzech = (A, B, C) => {
  const ax = B[0] - A[0], ay = B[1] - A[1], bx = C[0] - B[0], by = C[1] - B[1];
  return (Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by))))) * 180) / Math.PI;
};
const json = (m) => JSON.stringify(zapiszMiasto(m));

/**
 * Miasto testowe: aleja na wschód z ulicami poprzecznymi (kwartał zamknięty), łuk z wylotu N, rondo, strefy czterech
 * typów (wylania i prostokąt komórek).
 */
function miastoTestowe() {
  const m = utworzMiasto({ ziarno: 417 });
  const [E, NE] = wyloty(m);
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 700, E[1]]], klasa: 'aleja' });
  for (const dx of [220, 440]) ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + dx, E[1] - 230], [E[0] + dx, E[1] + 230]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 220, E[1] + 230], [E[0] + 440, E[1] + 230]], klasa: 'ulica' });
  ok(m, { typ: 'rondo', x: E[0] + 700, y: E[1], ksztalt: 'kolo' });
  ok(m, { typ: 'droga', ksztalt: 'luk', punkty: [NE, [NE[0] + 200, NE[1] + 300], [NE[0] + 60, NE[1] + 600]], klasa: 'ulica' });
  // kwartał zamknięty (aleja, dwie ulice poprzeczne złączone ulicą u góry — rogi u góry to zakręty, więc ulice to jeden
  // odcinek wokół trzech boków): wylanie strony alei i strony wewnętrznej ulic
  const xs = E[0] + 330;
  for (const [x, y] of [[xs, E[1] + 40], [xs, E[1] + 210]]) ok(m, { typ: 'wylej', x, y, strefa: 'mieszkaniowa' });
  ok(m, { typ: 'wylej', x: xs, y: E[1] - 45, strefa: 'handlowa' });
  ok(m, { typ: 'wylej', x: E[0] + 560, y: E[1] + 45, strefa: 'biurowa' });
  ok(m, { typ: 'prostokat', x0: E[0] + 470, y0: E[1] - 40, x1: E[0] + 520, y1: E[1] - 95, strefa: 'przemyslowa' });
  ok(m, { typ: 'wylej', x: NE[0] + 225, y: NE[1] + 300, strefa: 'mieszkaniowa' });
  return m;
}

/** Rzuty budynku (gięte — łańcuch czworokątów). */
const czworokaty = (b) => (b.luk ? lancuchRzutu({ x: b.x, y: b.y, obrot: b.obrot, kappa: b.luk.kappa, yF: b.luk.yF, xMin: b.luk.xMin, xMax: b.luk.xMax, gl: b.gl }, 6) : [prost4(b)]);
function prost4(b) {
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot), hx = b.dl / 2, hy = b.gl / 2;
  return [[b.x - c * hx + s * hy, b.y - s * hx - c * hy], [b.x + c * hx + s * hy, b.y + s * hx - c * hy], [b.x + c * hx - s * hy, b.y + s * hx + c * hy], [b.x - c * hx - s * hy, b.y - s * hx + c * hy]];
}
function rozdzielone(A, B, zapas = 0) {
  for (const W of [A, B]) for (let i = 0, j = W.length - 1; i < W.length; j = i++) {
    const ex = W[i][0] - W[j][0], ey = W[i][1] - W[j][1], l = Math.hypot(ex, ey);
    if (l < 1e-9) continue;
    const ax = -ey / l, ay = ex / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of A) { const v = x * ax + y * ay; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
    for (const [x, y] of B) { const v = x * ax + y * ay; b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
    if (a0 - b1 >= zapas || b0 - a1 >= zapas) return true;
  }
  return false;
}

test('cytadela: cokół z czterema bramami, początki dróg chronione, klasa z dołączonej drogi, strefy poza cokołem', () => {
  const m = utworzMiasto();
  const c = m.stan.cytadela, H = CYTADELA.bok / 2;
  const W = wyloty(m);
  // cztery początki: brama w portalu (węzeł bramy z id cytadeli) → wolny koniec dlPoczatku m przed licem, ulica
  const kat = { E: [1, 0], N: [0, 1], W: [-1, 0], S: [0, -1] };
  ['E', 'N', 'W', 'S'].forEach((b, i) => {
    const d = kat[b];
    assert.deepEqual(W[i], [d[0] * (H + CYTADELA.dlPoczatku), d[1] * (H + CYTADELA.dlPoczatku)], `koniec początku ${b}`);
    const g = m.stan.wezly.find((w) => w.brama === b);
    assert.ok(g && g.cytadela === c.id && g.typ === 'brama', `węzeł bramy ${b}`);
    assert.deepEqual([g.x, g.y], [d[0] * (H - CYTADELA.glebokoscBramy), d[1] * (H - CYTADELA.glebokoscBramy)]);
  });
  assert.equal(m.stan.krawedzie.length, 4);
  assert.ok(m.stan.krawedzie.every((k) => k.chroniona && k.brama && k.klasa === CYTADELA.klasa));
  assert.equal(m.stan.ronda.length, 0, 'bez ronda cytadeli');
  assert.equal(m.stan.strefy.length, 0);
  // cokół: ośmiokąt ze ściętymi narożami, odległość ze znakiem
  assert.equal(obrysCokolu(c).length, 8);
  assert.ok(odlCokolu(c, 0, 0) < 0 && Math.abs(odlCokolu(c, H, 0)) < 1e-9 && odlCokolu(c, H + 10, 0) > 9.99);
  assert.ok(odlCokolu(c, H - 5, H - 5) > 0, 'ścięty naroże');
  // ochrona i błędy: buldożer, zmiana klasy, droga przez cokół, przez bok początku, koniec na cokole
  assert.equal(wykonaj(m, { typ: 'usun', x: W[0][0] - 10, y: W[0][1] }).ok, false, 'buldożer nie rusza początku');
  assert.equal(wykonaj(m, { typ: 'klasa', x: W[0][0] - 10, y: W[0][1], klasa: 'aleja' }).ok, false, 'klasa początku tylko z dołączonej drogi');
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[H - 30, 200], [H - 30, -200]], klasa: 'ulica' }).ok, false, 'przez cokół');
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[H + 25, 120], [H + 25, -120]], klasa: 'ulica' }).ok, false, 'przez bok początku');
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[0, 0], [600, 600]], klasa: 'ulica' }).ok, false, 'start na cokole');
  assert.equal(wykonaj(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: 0, y: 0 }).ok, false, 'na cokole bez komórek');
  // dołączona aleja: początek bierze jej klasę (ta sama szerokość); zburzona — początek wraca do ulicy na swoje miejsce
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [W[0], [W[0][0] + 500, W[0][1]]], klasa: 'aleja' });
  assert.equal(m.stan.krawedzie.find((k) => k.brama === 'E').klasa, 'aleja');
  assert.deepEqual(przejsciaStanu(m.stan), [], 'bez schodka między początkiem a drogą');
  // strefa przy cokole: granica po licu cokołu (nic na cokole), budynki poza nim; komórki nie mają środka na cokole
  ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: W[0][0] + 200, y: 45 });
  assert.ok(m.stan.strefy.length >= 1);
  for (const S of m.komorki.strony) for (const kol of S.geo.kol) kol.sr.forEach((p) => { if (p) assert.ok(odlCokolu(c, p[0], p[1]) > 0, `komórka ze środkiem na cokole ${p}`); });
  for (const s of m.stan.strefy) for (const r of naWielokaty(s.ksztalt, { tol: 0.25 })) for (const [x, y] of r.p) assert.ok(odlCokolu(c, x, y) > -0.3, `strefa na cokole: ${x}, ${y}`);
  for (const b of m.stan.budynki) for (const q of czworokaty(b)) for (const [x, y] of q) assert.ok(odlCokolu(c, x, y) > -0.5, `budynek ${b.id} na cokole`);
  ok(m, { typ: 'usun', x: W[0][0] + 300, y: W[0][1] });
  const E = m.stan.krawedzie.filter((k) => k.brama === 'E');
  assert.equal(E.length, 1);
  assert.equal(E[0].klasa, CYTADELA.klasa);
  assert.deepEqual(wyloty(m)[0], W[0], 'wolny koniec na swoim miejscu');
});

test('te same polecenia dają ten sam stan (dwa przebiegi od zera)', () => {
  const a = miastoTestowe(), b = miastoTestowe();
  assert.equal(json(a), json(b));
  assert.ok(a.stan.strefy.length >= 5, `strefy: ${a.stan.strefy.length}`);
  assert.ok(a.stan.budynki.length >= 20, `budynki: ${a.stan.budynki.length}`);
});

test('zapis i wczytanie zwracają ten sam stan; dalsze polecenie daje ten sam wynik co na oryginale', () => {
  const a = miastoTestowe();
  const zapis = json(a);
  const b = wczytajMiasto(zapis);
  assert.equal(json(b), zapis, 'wczytany = zapisany');
  const c = wczytajMiasto(JSON.parse(zapis));
  const E = wyloty(a)[0];
  // komórki wczytanego miasta takie same (podpisy stron z malowaniem)
  assert.deepEqual(c.komorki.strony.map((S) => S.obraz), a.komorki.strony.map((S) => S.obraz));
  const p = { typ: 'wylej', strefa: 'biurowa', x: E[0] + 330, y: E[1] - 45 };
  ok(a, p); ok(c, p);
  assert.equal(json(c), json(a));
  assert.throws(() => wczytajMiasto({ ...JSON.parse(zapis), wersja: 99 }), /wersja/);
});

test('cofnięcie przywraca stan (droga, rondo, wylanie, prostokąt, czyszczenie, buldożer, klasa)', () => {
  const m = miastoTestowe();
  const E = wyloty(m)[0];
  const polecenia = [
    { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 330, E[1] + 600], [E[0] + 330, E[1] + 900]], klasa: 'dojazd' },
    { typ: 'rondo', x: E[0] + 220, y: E[1], ksztalt: 'kolo' },
    { typ: 'wylej', strefa: 'biurowa', x: E[0] + 330, y: E[1] - 45 },
    { typ: 'prostokat', strefa: 'handlowa', x0: E[0] + 310, y0: E[1] + 40, x1: E[0] + 370, y1: E[1] + 90 },
    { typ: 'wylej', strefa: null, x: E[0] + 330, y: E[1] + 40 },
    { typ: 'klasa', x: E[0] + 440, y: E[1] + 120, klasa: 'aleja' },
    { typ: 'usun', x: E[0] + 330, y: E[1] + 750 }
  ];
  for (const p of polecenia) {
    const przed = json(m);
    const r = wykonaj(m, p);
    assert.ok(r.ok, `${p.typ}: ${r.blad}`);
    assert.notEqual(json(m), przed, `${p.typ} coś zmienia`);
    const c = wykonaj(m, { typ: 'cofnij' });
    assert.ok(c.ok);
    assert.equal(json(m), przed, `cofnięcie ${p.typ}`);
    // cofnięcie zgłasza zmiany odwrotne
    assert.deepEqual(c.zmiany.strefy.dodane.slice().sort(), r.zmiany.strefy.usuniete.slice().sort());
    assert.deepEqual(c.zmiany.strefy.usuniete.slice().sort(), r.zmiany.strefy.dodane.slice().sort());
    assert.deepEqual(c.zmiany.komorki.dodane.slice().sort(), r.zmiany.komorki.usuniete.slice().sort(), `${p.typ}: strony komórek`);
    assert.ok(r.zmiany.komorki.dodane.length > 0, `${p.typ}: zmienia strony komórek`);
    ok(m, p);
  }
  assert.equal(wykonaj(utworzMiasto(), { typ: 'cofnij' }).ok, false);
});

test('zmiana w jednym miejscu nie zmienia stref i budynków daleko od niej', () => {
  const m = utworzMiasto();
  const W = wyloty(m);
  const [E, , Wl] = W;
  // dwie dzielnice po przeciwnych stronach cytadeli
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 600, E[1]]], klasa: 'ulica' });
  ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: E[0] + 300, y: E[1] + 25 });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [Wl, [Wl[0] - 600, Wl[1]]], klasa: 'ulica' });
  ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: Wl[0] - 300, y: Wl[1] + 25 });
  const strefyW = () => m.stan.strefy.filter((s) => naWielokaty(s.ksztalt, { tol: 0.5 })[0].p[0][0] < -300);
  const przed = JSON.stringify({ s: strefyW(), b: m.stan.budynki.filter((b) => b.x < -300) });
  const obiektyPrzed = m.stan.budynki.filter((b) => b.x < -300);
  const stronyW = () => m.komorki.strony.filter((S) => S.lanc.ramka.x1 < -150).map((S) => S.obraz).sort();
  const stronyPrzed = stronyW();
  assert.ok(obiektyPrzed.length > 3);
  // zmiany na wschodzie: nowa droga poprzeczna, malowanie drugiej strony, rondo, cofnięcie
  const r1 = ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 300, E[1] - 200], [E[0] + 300, E[1] + 200]], klasa: 'aleja' });
  ok(m, { typ: 'wylej', strefa: 'handlowa', x: E[0] + 150, y: E[1] - 25 });
  ok(m, { typ: 'rondo', x: E[0] + 600, y: E[1], ksztalt: 'kolo' });
  assert.equal(JSON.stringify({ s: strefyW(), b: m.stan.budynki.filter((b) => b.x < -300) }), przed, 'zachód bez zmian');
  assert.deepEqual(stronyW(), stronyPrzed, 'komórki zachodu bez zmian');
  // te same obiekty budynków (postęp budowy przeżywa przebudowę obok)
  const po = m.stan.budynki.filter((b) => b.x < -300);
  assert.ok(po.every((b, i) => b === obiektyPrzed[i]));
  // lista zmian: kawałki gruntu tylko przy zmienionej drodze (wschód), strefy usunięte tylko ze wschodu
  assert.ok(r1.zmiany.kawalkiDrog.length > 0);
  assert.ok(r1.zmiany.kawalkiDrog.every((k) => Number(k.split(',')[0]) >= 0), `kawałki: ${r1.zmiany.kawalkiDrog}`);
});

test('strefa między dwiema drogami dzieli się po połowie (ta sama klasa i różne klasy)', () => {
  for (const [klA, klB] of [['ulica', 'ulica'], ['aleja', 'ulica']]) {
    const m = utworzMiasto();
    const E = wyloty(m)[0];
    // dwie równoległe drogi 120 m od siebie (oś–oś): ziemia między krawędziami dzieli się po połowie
    const y0 = E[1] + 400, y1 = y0 + 120;
    ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 200, y0], [E[0] + 900, y0]], klasa: klA });
    ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 200, y1], [E[0] + 900, y1]], klasa: klB });
    ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: E[0] + 550, y: y0 + polSzerokosci(klA) + 5 });
    ok(m, { typ: 'wylej', strefa: 'biurowa', x: E[0] + 550, y: y1 - polSzerokosci(klB) - 5 });
    const sA = m.stan.strefy.find((s) => s.typ === 'mieszkaniowa'), sB = m.stan.strefy.find((s) => s.typ === 'biurowa');
    assert.ok(sA && sB, 'obie strefy');
    const kA = y0 + polSzerokosci(klA), kB = y1 - polSzerokosci(klB);      // krawędzie dróg (chodniki)
    const srodek = (kA + kB) / 2;
    const x = E[0] + 550;
    for (const [yy, wA] of [[srodek - 1, true], [srodek + 1, false], [kA + 2, true], [kB - 2, false]]) {
      assert.equal(odlKsztaltu(sA.ksztalt, x, yy) < 0, wA, `${klA}/${klB}: y = ${yy} w strefie A`);
      assert.equal(odlKsztaltu(sB.ksztalt, x, yy) < 0, !wA, `${klA}/${klB}: y = ${yy} w strefie B`);
    }
    // granica dokładnie w połowie (±0,3 m): szukanie połowieniem
    let a = kA, b = kB;
    for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (odlKsztaltu(sA.ksztalt, x, c) < 0) a = c; else b = c; }
    assert.ok(Math.abs(a - srodek) < 0.3, `${klA}/${klB}: granica ${a.toFixed(2)} ≠ połowa ${srodek.toFixed(2)}`);
    // budynki nie wchodzą na cudzą połowę
    for (const bd of m.stan.budynki) {
      const s = bd.strefa === sA.klucz ? sA : sB;
      for (const q of czworokaty(bd)) for (const [px, py] of q) assert.ok(odlKsztaltu(s.ksztalt, px, py) < 0.6, `budynek ${bd.id} poza strefą`);
    }
  }
});

test('kwartał zamknięty drogami jednego typu i węższy niż dwa pasy jest jedną strefą w całości', () => {
  const m = utworzMiasto();
  const E = wyloty(m)[0];
  // kwartał 150 × 110 m (oś–oś) z ulic: ziemia ~124 × 84 m < 2 × 60 m
  const x0 = E[0] + 300, x1 = x0 + 150, y0 = E[1] + 300, y1 = y0 + 110;
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 300, E[1]]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x0, E[1]], [x0, y1 + 100]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x0 - 100, y0], [x1 + 100, y0]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x1, y0 - 100], [x1, y1 + 100]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x0 - 100, y1], [x1 + 100, y1]], klasa: 'ulica' });
  const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  // wylanie każdej z czterech stron kwartału (wylanie kończy się na skrzyżowaniu)
  for (const [x, y] of [[xm, y0 + 18], [xm, y1 - 18], [x0 + 18, ym], [x1 - 18, ym]]) ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x, y });
  const wKwartale = m.stan.strefy.filter((s) => odlKsztaltu(s.ksztalt, xm, ym) < 0);
  assert.equal(wKwartale.length, 1, 'środek kwartału w jednej strefie');
  const s = wKwartale[0];
  // ziemia kwartału (bez dróg) cała w strefie: próbki co 10 m
  let w = 0, n = 0;
  for (let x = x0 + 14; x <= x1 - 14; x += 10) for (let y = y0 + 14; y <= y1 - 14; y += 10) { n++; if (odlKsztaltu(s.ksztalt, x, y) < 0) w++; }
  assert.equal(w, n, `${w}/${n} próbek ziemi kwartału w strefie`);
  // jeden pierścień obrysu (bez cięć wewnątrz) i budynki na obwodzie
  assert.equal(naWielokaty(s.ksztalt, { tol: 0.25 }).length, 1);
  assert.ok(m.stan.budynki.filter((b) => b.strefa === s.klucz).length >= 6);
});

test('drogi: przecięcie to skrzyżowanie, łuk i krzywa gęste i gładkie, koniec przyciąga się do końca początku; za krótka i na cokole — błąd', () => {
  const m = utworzMiasto();
  const [E, NE] = wyloty(m);
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 3, E[1] + 4], [E[0] + 500, E[1]]], klasa: 'ulica' });
  const wylot = m.stan.wezly.findIndex((w) => Math.hypot(w.x - E[0], w.y - E[1]) < 0.01);
  assert.ok(wylot >= 0);
  assert.equal(m.stan.krawedzie.filter((k) => k.a === wylot || k.b === wylot).length, 2, 'droga zaczyna się na wylocie');
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 250, E[1] - 200], [E[0] + 250, E[1] + 200]], klasa: 'aleja' });
  const X = m.stan.wezly.findIndex((w) => Math.hypot(w.x - E[0] - 250, w.y - E[1]) < 0.05);
  assert.ok(X >= 0, 'węzeł przecięcia');
  assert.equal(m.stan.krawedzie.filter((k) => k.a === X || k.b === X).length, 4);
  assert.ok(['skrzyzowanie', 'swiatla'].includes(m.stan.wezly[X].typ));
  const luk = lukPrzezPunkty(NE, [NE[0] + 200, NE[1] + 200], [NE[0], NE[1] + 400], 10);
  assert.ok(luk.length > 20);
  for (const p of luk) assert.ok(Math.abs(Math.hypot(p[0] - NE[0], p[1] - (NE[1] + 200)) - 200) < 1e-6, 'łuk na okręgu');
  // łuk ciasny: najwyżej katLuku na odcinek (gładki z bliska)
  const ciasny = lukPrzezPunkty([0, 0], [60, 60], [120, 0], 10);
  for (let i = 1; i < ciasny.length - 1; i++) assert.ok(skretTrzech(ciasny[i - 1], ciasny[i], ciasny[i + 1]) <= 5.01, 'łuk co ≤ 5°');
  const kr = krzywaGladka([[0, 500], [100, 560], [200, 500], [300, 560]], 12);
  assert.ok(kr.length > 20);
  for (let i = 1; i < kr.length; i++) assert.ok(Math.hypot(kr[i][0] - kr[i - 1][0], kr[i][1] - kr[i - 1][1]) < 14);
  for (let i = 1; i < kr.length - 1; i++) assert.ok(skretTrzech(kr[i - 1], kr[i], kr[i + 1]) <= 5.5 || Math.hypot(kr[i][0] - kr[i - 1][0], kr[i][1] - kr[i - 1][1]) <= 4.01, 'krzywa gładka');
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 600, E[1] + 300], [E[0] + 605, E[1] + 300]], klasa: 'ulica' }).ok, false, 'za krótka');
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[10, 10], [900, 900]], klasa: 'ulica' }).ok, false, 'start na cokole');
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 600, E[1] + 300], [E[0] + 900, E[1] + 300]], klasa: 'autostrada' }).ok, false, 'klasa spoza builderа');
  // droga ku cokołowi — błąd, żaden węzeł nie leży na cokole
  assert.equal(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[60, -900], [60, -100]], klasa: 'ulica' }).ok, false, 'na cokół');
  for (const w of m.stan.wezly) if (!w.brama) assert.ok(odlCokolu(m.stan.cytadela, w.x, w.y) > 0, 'węzeł na cokole');
  // planarność: cykle półkrawędzi obejmują każdą półkrawędź raz
  const cykle = cykleGrafu(m.stan.wezly, m.stan.krawedzie);
  assert.equal(cykle.reduce((s, c) => s + c.length, 0), 2 * m.stan.krawedzie.length);
});

test('rondo: pierścień ulicy, drogi w środku znikają, wyspa w gruncie; buldożer na pierścieniu usuwa rondo', () => {
  const m = utworzMiasto();
  const E = wyloty(m)[0];
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 800, E[1]]], klasa: 'aleja' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 400, E[1] - 300], [E[0] + 400, E[1] + 300]], klasa: 'ulica' });
  const r = ok(m, { typ: 'rondo', x: E[0] + 410, y: E[1] + 5, ksztalt: 'elipsa' });
  assert.equal(m.stan.ronda.length, 1);
  const ro = m.stan.ronda[0];
  assert.ok(Math.hypot(ro.x - (E[0] + 400), ro.y - E[1]) < 0.01, 'środek przyciągnięty do skrzyżowania');
  assert.ok(Math.abs(Math.abs(Math.cos(ro.obrot)) - 1) < 1e-3, 'dłuższa oś wzdłuż alei');
  for (const w of m.stan.wezly) {
    const c = Math.cos(ro.obrot), s = Math.sin(ro.obrot), lx = (w.x - ro.x) * c + (w.y - ro.y) * s, ly = -(w.x - ro.x) * s + (w.y - ro.y) * c;
    assert.ok((lx / (ro.a - 1)) ** 2 + (ly / (ro.b - 1)) ** 2 >= 1 - 1e-6, 'brak węzłów w środku ronda');
  }
  const pierscien = m.stan.krawedzie.filter((k) => k.pierscien === ro.id);
  assert.ok(pierscien.length >= 20 && pierscien.every((k) => k.klasa === 'ulica' && k.wyspa === 'L'));
  // 4 wloty na pierścieniu (węzły pierścienia z 3 ramionami)
  const st = m.stan.wezly.map(() => 0);
  for (const k of m.stan.krawedzie) { st[k.a]++; st[k.b]++; }
  const naP = new Set(pierscien.flatMap((k) => [k.a, k.b]));
  assert.equal([...naP].filter((w) => st[w] === 3).length, 4);
  assert.ok(r.zmiany.kawalkiDrog.length > 0);
  // wyspa w planie gruntu (zieleń z krawężnikiem) i za blisko drugiego ronda — błąd
  assert.equal(planGruntu(m).ronda.length, 1);
  assert.equal(wykonaj(m, { typ: 'rondo', x: E[0] + 450, y: E[1], ksztalt: 'kolo' }).ok, false);
  // punkt pierścienia pod kątem 45° (z dala od wlotów)
  const c45 = Math.cos(ro.obrot), s45 = Math.sin(ro.obrot), lx = ro.a * Math.SQRT1_2, ly = ro.b * Math.SQRT1_2;
  ok(m, { typ: 'usun', x: ro.x + lx * c45 - ly * s45, y: ro.y + lx * s45 + ly * c45 });
  assert.equal(m.stan.ronda.length, 0);
  assert.ok(m.stan.krawedzie.every((k) => !k.pierscien));
});

test('zmiana klasy: odcinek między skrzyżowaniami, poziom zabudowy z klasy drogi (sufit)', () => {
  const m = utworzMiasto();
  const E = wyloty(m)[0];
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 600, E[1]]], klasa: 'dojazd' });
  ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: E[0] + 300, y: E[1] + 20 });
  assert.ok(m.stan.strefy.length >= 1 && m.stan.strefy.every((s) => s.poziom === POZIOM_KLASY.dojazd));
  for (const [kl, lv] of [['ulica', 2], ['aleja', 3], ['arteria', 4]]) {
    ok(m, { typ: 'klasa', x: E[0] + 300, y: E[1] + 2, klasa: kl });
    assert.ok(m.stan.krawedzie.filter((k) => !k.chroniona).every((k) => k.klasa === kl));
    assert.ok(m.stan.strefy.length >= 1 && m.stan.strefy.every((s) => s.poziom === lv), `poziom ${lv}`);
    assert.ok(m.stan.budynki.every((b) => b.poziom === lv));
  }
  // budynki MEGA (arteria) wyższe klasy niż przy dojeździe: element `m` albo wieże
  assert.ok(m.stan.budynki.some((b) => /-m$|ccg-/.test(b.klocek)), 'MEGA przy arterii');
  assert.equal(wykonaj(m, { typ: 'klasa', x: E[0] + 300, y: E[1] + 2, klasa: 'arteria' }).ok, false, 'ta sama klasa');
});

test('budynki: w swojej strefie, bez nakładania, typy stref z różnymi bryłami; wylanie nie przechodzi przez skrzyżowanie', () => {
  const m = miastoTestowe();
  const wgStrefy = new Map(m.stan.strefy.map((s) => [s.klucz, s]));
  for (const b of m.stan.budynki) {
    const s = wgStrefy.get(b.strefa);
    assert.ok(s, `strefa budynku ${b.id}`);
    for (const q of czworokaty(b)) for (const [x, y] of q) assert.ok(odlKsztaltu(s.ksztalt, x, y) < 0.7, `budynek ${b.id} (${b.klocek}) poza strefą: ${odlKsztaltu(s.ksztalt, x, y).toFixed(2)}`);
    assert.equal(b.postep, 1);
    assert.equal(b.stan, 0);
  }
  const B = m.stan.budynki, Q = B.map(czworokaty);
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    if (Math.hypot(B[i].x - B[j].x, B[i].y - B[j].y) > 400) continue;
    for (const a of Q[i]) for (const b of Q[j]) assert.ok(rozdzielone(a, b, -0.05), `nakładanie ${B[i].id} / ${B[j].id}`);
  }
  const rodzaje = (typ) => new Set(B.filter((b) => wgStrefy.get(b.strefa).typ === typ).map((b) => b.rodzaj));
  assert.ok(rodzaje('mieszkaniowa').has('lz'));
  assert.ok(rodzaje('biurowa').has('ccg'), 'biurowa przy alei — wieże generatora');
  // wylanie z komórki alei przed skrzyżowaniem: tylko ta strona alei do skrzyżowań (bez ulicy poprzecznej)
  const E = wyloty(m)[0];
  const lista = komorkiPolecenia(m, E[0] + 150, E[1] + 40);
  assert.ok(lista && lista.length >= 6);
  assert.equal(new Set(lista.map((q) => q.si)).size, 1, 'jedna strona drogi');
  const S = m.komorki.strony[lista[0].si];
  assert.equal(S.lanc.klasa, 'aleja');
  for (const q of lista) for (const [x, y] of q.wiel) assert.ok(x <= E[0] + 220 - polSzerokosci('ulica') + 0.05 && y >= E[1] + polSzerokosci('aleja') - 0.05, `komórka poza stroną alei do skrzyżowania: ${x}, ${y}`);
});

test('lista zmian i grunt: plan ręczny dla gruntMiasta, kawałki dróg tylko przy zmianie, łąka za miastem, płyty stref', () => {
  const m = utworzMiasto();
  const E = wyloty(m)[0];
  const r = ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 400, E[1]]], klasa: 'ulica' });
  assert.deepEqual(r.zmiany.kawalkiDrog, kawalkiRamki({ x0: E[0], y0: E[1], x1: E[0] + 400, y1: E[1] }, 160).sort());
  const r2 = ok(m, { typ: 'wylej', strefa: 'mieszkaniowa', x: E[0] + 200, y: E[1] + 25 });
  assert.equal(r2.zmiany.kawalkiDrog.length, 0, 'malowanie nie rusza dróg');
  assert.equal(r2.zmiany.strefy.dodane.length, 1);
  assert.deepEqual([r2.zmiany.komorki.dodane.length, r2.zmiany.komorki.usuniete.length], [1, 1], 'jedna strona komórek do przerysowania');
  assert.ok(stronaKomorek(m, r2.zmiany.komorki.dodane[0]), 'strona po podpisie obrazu');
  const plan = planGruntu(m, { R: 3000 });
  const dane = terenJakoLaka(gruntMiasta(plan, { okno: { x0: -1000, y0: -1000, x1: 1000, y1: 1000 } }));
  assert.ok(dane.kawalki.length >= 4);
  assert.ok(dane.liczby.pasy > 0, 'pasy ruchu dla ruchu pojazdów (etap 5)');
  let teren = 0;
  for (const k of dane.kawalki) for (let i = 0; i < k.pow.length; i += 4) if (k.pow[i] === RODZ.teren) { teren++; assert.equal(k.pow[i + 3], 0.5); }
  assert.ok(teren > 0);
  for (const k of dane.kawalki) for (const v of k.pozycje) assert.ok(Number.isFinite(v));
  const w = strefaMiasta(m, r2.zmiany.strefy.dodane[0]);
  const g = gruntStrefy(w.strefa, w.budynki, { ziarno: 417 });
  assert.ok(g.kawalki.length >= 1 && g.kawalki.every((k) => k.indeksy.length > 0));
});

test('plan gruntu w oknie (drogi w zasięgu) daje kawałki okna bit w bit jak cały graf', () => {
  const m = miastoTestowe();
  const E = wyloty(m)[0];
  // dalsze drogi poza oknem: siatka na zachodzie
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[-1500, -600], [-1500, 900]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[-2200, 300], [-900, 300]], klasa: 'aleja' });
  for (const okno of [{ x0: 0, y0: -1000, x1: 1999.99, y1: 999.99 }, { x0: -2000, y0: 0, x1: -0.01, y1: 999.99 }]) {
    const pelny = gruntMiasta(planGruntu(m, { R: 4000 }), { okno });
    const czesc = gruntMiasta(planGruntu(m, { R: 4000, okno }), { okno });
    const wOknie = (k) => k.ox >= okno.x0 - 1e-6 && k.ox + KAWALEK <= okno.x1 + 0.02 && k.oy >= okno.y0 - 1e-6 && k.oy + KAWALEK <= okno.y1 + 0.02;
    const A = pelny.kawalki.filter(wOknie), B = czesc.kawalki.filter(wOknie);
    assert.ok(A.length >= 2);
    assert.equal(B.length, A.length);
    for (let i = 0; i < A.length; i++) {
      assert.equal(`${B[i].warstwa}|${B[i].ix},${B[i].iy}`, `${A[i].warstwa}|${A[i].ix},${A[i].iy}`);
      for (const pole of ['pozycje', 'normalne', 'pow', 'noc', 'indeksy']) assert.deepEqual(B[i][pole], A[i][pole], `${pole} kawałka ${A[i].ix},${A[i].iy}`);
    }
    assert.ok(planGruntu(m, { R: 4000, okno }).drogi.krawedzie.length < m.stan.krawedzie.length, 'okno bierze część dróg');
  }
  assert.ok(E[0] > 0);
});

test('zakręty: węzeł o dwóch ramionach to łuk styczny (prosta, łuk, krzywa, początek cytadeli), bez łaty w gruncie; po zmianie klasy łuk dopasowany', () => {
  const m = utworzMiasto();
  const [E, N, Wl, S] = wyloty(m);
  // prosta pod kątem prostym z początku E (zakręt częściowo na początku drogi cytadeli), narożnik ulic, łuk do końca
  // ulicy pod kątem, krzywa z N
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0], E[1] + 400]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0], E[1] + 400], [E[0] + 500, E[1] + 400]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[490, -300], [490, 100]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'luk', punkty: [S, [150, -450], [490, -300]], klasa: 'aleja' });
  ok(m, { typ: 'droga', ksztalt: 'krzywa', punkty: [N, [-50, 260], [-120, 300], [-200, 310], [-260, 360], [-280, 450]], klasa: 'dojazd' });
  void Wl;
  const { maks, gdzie } = maksSkret(m.stan);
  assert.ok(maks < ZAKRETY.minKat, `węzeł o dwóch ramionach ze skrętem ${maks.toFixed(1)}° w ${gdzie}`);
  const luki = new Map();
  for (const k of m.stan.krawedzie) if (k.zakret) luki.set(k.zakret.join(','), k);
  assert.ok(luki.size >= 3, `łuków: ${luki.size}`);
  for (const k of luki.values()) assert.ok(k.zakret[2] >= polSzerokosci(k.klasa) + ZAKRETY.zapas - 0.05, `promień ${k.zakret[2]} przy klasie ${k.klasa}`);
  // początek E: krótszy (zakręt zaczyna się na nim), nadal z bramy, chroniony, klasy drogi
  const pE = m.stan.krawedzie.filter((k) => k.brama === 'E');
  assert.equal(pE.length, 1);
  assert.ok(pE[0].chroniona && pE[0].klasa === 'ulica');
  // grunt: żaden węzeł o dwóch ramionach nie jest łatą skrzyżowania (cofnięcie 0 — styk na skos)
  const dane = gruntMiasta(planGruntu(m, { R: 2000 }), { okno: { x0: -1000, y0: -1000, x1: 999.99, y1: 999.99 }, bezTerenu: true });
  const laty2 = dane.polaczenia.filter((J) => J.ramion === 2 && J.cofniecie > 0);
  assert.equal(laty2.length, 0, `łaty w węzłach o dwóch ramionach: ${JSON.stringify(laty2.slice(0, 3))}`);
  // zmiana klasy drogi z E na arterię: początek bierze arterię, łuk dopasowany do szerokości (promień ≥ pół pasa + zapas)
  ok(m, { typ: 'klasa', x: E[0], y: E[1] + 250, klasa: 'arteria' });
  assert.equal(m.stan.krawedzie.find((k) => k.brama === 'E').klasa, 'arteria');
  const lukE = m.stan.krawedzie.filter((k) => k.zakret && k.klasa === 'arteria');
  assert.ok(lukE.length >= 3, 'łuk arterii');
  for (const k of lukE) assert.ok(k.zakret[2] >= polSzerokosci('arteria') + ZAKRETY.zapas - 0.05, `promień ${k.zakret[2]}`);
  assert.ok(maksSkret(m.stan).maks < ZAKRETY.minKat);
  // zburzenie drogi z zakrętem — początek E wraca na swoje miejsce
  ok(m, { typ: 'usun', x: E[0], y: E[1] + 250 });
  assert.deepEqual(wyloty(m)[0], E);
});

test('przejście klas: zwężenie na szerszym ramieniu (30–60 m), plan gruntu bez łaty i bez krawędzi zwężenia, wypełnienie koła korytarza', () => {
  const m = utworzMiasto();
  const E = wyloty(m)[0];
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 300, E[1]]], klasa: 'aleja' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 300, E[1]], [E[0] + 700, E[1]]], klasa: 'ulica' });
  const P = przejsciaStanu(m.stan);
  assert.equal(P.length, 1);
  const p = P[0];
  assert.equal(p.klasaW, 'aleja'); assert.equal(p.klasaN, 'ulica');
  assert.ok(p.L >= PRZEJSCIA.min && p.L <= PRZEJSCIA.maks, `długość ${p.L}`);
  assert.ok(Math.abs(p.wezelCiecia[0] - (E[0] + 300 - p.L)) < 0.01 && Math.abs(p.wezelCiecia[1] - E[1]) < 0.01, 'cięcie na szerszym ramieniu');
  // plan: aleja od punktu cięcia (płaskie ucięcie), ulica do węzła; w gruncie bez łaty w węźle przejścia
  const plan = planGruntu(m, { R: 2000 });
  const alejeP = plan.drogi.krawedzie.filter((k) => k.klasa === 'aleja');
  const maksX = Math.max(...alejeP.flatMap((k) => [plan.drogi.wezly[k.a].x, plan.drogi.wezly[k.b].x]));
  assert.ok(Math.abs(maksX - p.wezelCiecia[0]) < 0.01, `aleja w planie do ${maksX}`);
  const dane = gruntMiasta(plan, { okno: { x0: -1000, y0: -1000, x1: 999.99, y1: 999.99 }, bezTerenu: true });
  assert.equal(dane.polaczenia.filter((J) => J.ramion === 2 && J.cofniecie > 0).length, 0);
  // dodatki: zwężenie i wypełnienie (chodnik w kole korytarza alei za węzłem), zamknięte końce
  const d = dodatkiDrog(m.stan);
  assert.equal(d.liczby.zwezenia, 1);
  assert.equal(d.liczby.wypelnienia, 1);
  assert.equal(d.liczby.koncowki, 4, 'trzy wolne początki i koniec ulicy');
  for (const k of d.kawalki) for (const v of k.pozycje) assert.ok(Number.isFinite(v));
  // chodnik wypełnienia sięga krawędzi pasa alei (koło 30 m wokół węzła), nie wchodzi na ulicę
  let maksR = 0;
  const N = m.stan.wezly[p.wezel];
  for (const k of d.kawalki) for (let i = 0; i < k.pow.length / 4; i++) {
    if (k.pow[4 * i] !== RODZ.chodnik) continue;
    const x = k.pozycje[3 * i] + k.ox, y = k.pozycje[3 * i + 1] + k.oy;
    if (x > N.x + 0.5 && Math.abs(y - N.y) > polSzerokosci('ulica') + 0.2) maksR = Math.max(maksR, Math.hypot(x - N.x, y - N.y));
  }
  assert.ok(Math.abs(maksR - polSzerokosci('aleja')) < 0.3, `wypełnienie do ${maksR.toFixed(2)} m`);
  // ulica dołączona do początku cytadeli: bez przejścia (początek ma klasę drogi)
  const m2 = utworzMiasto();
  ok(m2, { typ: 'droga', ksztalt: 'prosta', punkty: [wyloty(m2)[1], [0, 900]], klasa: 'dojazd' });
  assert.equal(przejsciaStanu(m2.stan).length, 0);
});

test('ronda i łuki gładkie (≤ 5° na odcinek); dodatki dróg w oknie bit w bit jak z całego stanu', () => {
  const m = utworzMiasto();
  const E = wyloty(m)[0];
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 800, E[1]]], klasa: 'aleja' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 400, E[1] - 300], [E[0] + 400, E[1] + 300]], klasa: 'ulica' });
  ok(m, { typ: 'rondo', x: E[0] + 400, y: E[1], ksztalt: 'kolo' });
  const ro = m.stan.ronda[0];
  const pier = m.stan.krawedzie.filter((k) => k.pierscien === ro.id);
  assert.ok(pier.length >= 70, `odcinki pierścienia: ${pier.length}`);
  for (const k of pier) {
    const A = m.stan.wezly[k.a], B = m.stan.wezly[k.b];
    const kat = Math.abs(Math.atan2(B.y - ro.y, B.x - ro.x) - Math.atan2(A.y - ro.y, A.x - ro.x));
    assert.ok(Math.min(kat, 2 * Math.PI - kat) <= (5.05 * Math.PI) / 180, 'odcinek pierścienia ≤ 5°');
  }
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[E[0] + 800, E[1]], [E[0] + 1200, E[1] + 200]], klasa: 'ulica' });
  for (const okno of [{ x0: 0, y0: -1000, x1: 999.99, y1: 999.99 }, { x0: 1000, y0: -1000, x1: 1999.99, y1: 999.99 }]) {
    const pelny = dodatkiDrog(m.stan, { okno: null }).kawalki, czesc = dodatkiDrog(m.stan, { okno }).kawalki;
    const wOknie = (k) => k.ox >= okno.x0 - 1e-6 && k.ox + KAWALEK <= okno.x1 + 0.02 && k.oy >= okno.y0 - 1e-6 && k.oy + KAWALEK <= okno.y1 + 0.02;
    const A = pelny.filter(wOknie), B = czesc.filter(wOknie);
    assert.ok(A.length >= 1);
    assert.equal(B.length, A.length);
    for (let i = 0; i < A.length; i++) for (const pole of ['pozycje', 'normalne', 'pow', 'noc', 'indeksy']) assert.deepEqual(B[i][pole], A[i][pole]);
  }
});

test('skrzyżowania: kąt ostry i skrzyżowanie za blisko — błąd z opisem; rozwidlenie Y z końca drogi (łuk wraca do narożnika); ramię na łuku prostowane', () => {
  const m = utworzMiasto();
  const pod = (x, y, st, L) => [x + Math.cos((st * Math.PI) / 180) * L, y + Math.sin((st * Math.PI) / 180) * L];
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[600, 900], [1200, 900]], klasa: 'ulica' });
  // kąt ostry (35°) — odrzucony, stan bez zmian; 50° — przyjęty
  const przed = json(m);
  const r35 = wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[800, 900], pod(800, 900, 35, 300)], klasa: 'ulica' });
  assert.equal(r35.ok, false);
  assert.match(r35.blad, /ostry kąt/);
  assert.equal(json(m), przed, 'odrzucone polecenie nie zmienia stanu');
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[800, 900], pod(800, 900, 50, 300)], klasa: 'ulica' });
  // skrzyżowanie 40 m od innego przy alei — odrzucone (potrzeba dłuższej prostej)
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[600, 1600], [1300, 1600]], klasa: 'aleja' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[900, 1600], [900, 1900]], klasa: 'ulica' });
  const r40 = wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[940, 1600], [940, 1300]], klasa: 'ulica' });
  assert.equal(r40.ok, false);
  assert.match(r40.blad, /za blisko/);
  assert.deepEqual(problemySkrzyzowan(m.stan), [], 'stan bez zepsutych skrzyżowań');
  // rozwidlenie Y: pień, gałąź pod 30° (zakręt — łuk), druga gałąź z końca pnia → łuk wraca do narożnika, skrzyżowanie w nim
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[2000, 900], [2300, 900]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[2300, 900], pod(2300, 900, 30, 280)], klasa: 'ulica' });
  assert.ok(m.stan.krawedzie.some((k) => k.zakret), 'pień z gałęzią — zakręt');
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[2300, 900], pod(2300, 900, -30, 280)], klasa: 'ulica' });
  const Y = m.stan.wezly.findIndex((w) => Math.hypot(w.x - 2300, w.y - 900) < 0.05);
  assert.ok(Y >= 0, 'węzeł rozwidlenia w narożniku');
  assert.equal(m.stan.krawedzie.filter((k) => k.a === Y || k.b === Y).length, 3);
  assert.ok(!m.stan.krawedzie.some((k) => k.zakret && Math.hypot(k.zakret[0] - 2300, k.zakret[1] - 900) < 1), 'łuk narożnika zniknął');
  // droga po łuku zaczęta na prostej: ramię łuku przy skrzyżowaniu wyprostowane (cięciwa ≥ potrzeba naroży)
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[3000, 900], [3600, 900]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'luk', punkty: [[3300, 900], [3360, 1050], [3280, 1200]], klasa: 'ulica' });
  const X = m.stan.wezly.findIndex((w) => Math.hypot(w.x - 3300, w.y - 900) < 0.05);
  const ram = m.stan.krawedzie.filter((k) => k.a === X || k.b === X);
  assert.equal(ram.length, 3);
  for (const k of ram) { const A = m.stan.wezly[k.a], B = m.stan.wezly[k.b]; assert.ok(Math.hypot(B.x - A.x, B.y - A.y) > 30, 'ramię skrzyżowania wyprostowane'); }
  assert.deepEqual(problemySkrzyzowan(m.stan), []);
  assert.equal(SKRZYZOWANIA.minKat, 45);
});

test('rondo: jedna jezdnia okrężna rysowana osobno (plan bez pierścienia, wloty przycięte), szerokie wloty zwężają się, wlot pod ostrym kątem — błąd', () => {
  const m = utworzMiasto();
  const x = 1500, y = 900;
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x - 330, y], [x, y]], klasa: 'aleja' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x, y], [x + 330, y]], klasa: 'arteria' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x, y], [x, y + 300]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x, y - 300], [x, y]], klasa: 'dojazd' });
  ok(m, { typ: 'rondo', x, y, ksztalt: 'kolo' });
  const [R0] = rondaStanu(m.stan);
  assert.equal(R0.wloty.length, 4);
  const wg = Object.fromEntries(R0.wloty.map((w) => [w.klasa, w]));
  assert.ok(wg.aleja.zwezenie && wg.arteria.zwezenie, 'aleja i arteria zwężają się przed rondem');
  assert.equal(wg.aleja.zwezenie.klasaN, R0.klasa);
  assert.ok(!wg.ulica.zwezenie && !wg.dojazd.zwezenie);
  assert.deepEqual(problemyRond(m.stan), []);
  // plan gruntu: bez krawędzi pierścienia (pierścień rysują dodatki), wloty od punktu cięcia
  const plan = planGruntu(m, { R: 3000 });
  assert.ok(plan.drogi.krawedzie.every((k) => k.linia !== -6), 'brak pierścienia w planie');
  const dane = gruntMiasta(plan, { okno: { x0: 1000, y0: 0, x1: 1999.99, y1: 1999.99 }, bezTerenu: true });
  assert.equal(dane.polaczenia.filter((J) => Math.hypot(J.x - x, J.y - y) < 120 && J.ramion >= 3).length, 0, 'brak łat skrzyżowań na pierścieniu');
  const d = dodatkiDrog(m.stan);
  assert.equal(d.liczby.ronda, 1);
  // jedna jezdnia: oznakowanie pierścienia tylko przerywane (bez linii podwójnej) w pasie osi
  let farbaNaPierscieniu = 0;
  for (const k of d.kawalki) for (let i = 0; i < k.pow.length / 4; i++) {
    if (k.pow[4 * i] !== RODZ.farba) continue;
    const px = k.pozycje[3 * i] + k.ox, py = k.pozycje[3 * i + 1] + k.oy, rr = Math.hypot(px - x, py - y);
    if (Math.abs(rr - 80) < 1) farbaNaPierscieniu++;
  }
  assert.equal(farbaNaPierscieniu, 0, 'pierścień bez linii ciągłych w osi');
  // rondo, przez które droga przechodzi ukośnie przy brzegu elipsy — błąd (wlot pod ostrym kątem)
  const m2 = utworzMiasto();
  ok(m2, { typ: 'droga', ksztalt: 'prosta', punkty: [[1000, 900], [1800, 900]], klasa: 'aleja' });
  ok(m2, { typ: 'droga', ksztalt: 'prosta', punkty: [[1400, 600], [1400, 1200]], klasa: 'ulica' });
  ok(m2, { typ: 'droga', ksztalt: 'prosta', punkty: [[1510, 600], [1510, 1200]], klasa: 'dojazd' });
  const r = wykonaj(m2, { typ: 'rondo', x: 1400, y: 900, ksztalt: 'elipsa' });
  assert.equal(r.ok, false);
  assert.match(r.blad, /wlot ronda/);
});

test('plansza połączeń: każdy rodzaj połączenia — dobrze albo zablokowane z opisem; bez zepsutych skrzyżowań, łat w węzłach o dwóch ramionach i rond z błędem', async () => {
  const { planszaPolaczen, ZABLOKOWANE } = await import('./helpers/planszaPolaczen.mjs');
  const m = utworzMiasto();
  for (const k of planszaPolaczen()) {
    const wyniki = k.polecenia.map((p) => wykonaj(m, p));
    const zle = wyniki.filter((r) => !r.ok);
    if (ZABLOKOWANE[k.id]) {
      assert.equal(zle.length, 1, `${k.id}: jedno polecenie odrzucone`);
      assert.match(zle[0].blad, ZABLOKOWANE[k.id], `${k.id}: ${zle[0].blad}`);
    } else assert.equal(zle.length, 0, `${k.id} (${k.opis}): ${zle.map((r) => r.blad).join(' | ')}`);
  }
  assert.deepEqual(problemySkrzyzowan(m.stan), []);
  assert.deepEqual(problemyRond(m.stan), []);
  assert.ok(maksSkret(m.stan).maks < ZAKRETY.minKat, 'węzły o dwóch ramionach bez narożnika');
  const dane = gruntMiasta(planGruntu(m, { R: 7000 }), { okno: { x0: 0, y0: 0, x1: 5999.99, y1: 3999.99 }, bezTerenu: true });
  assert.equal(dane.polaczenia.filter((J) => J.ramion === 2 && J.cofniecie > 0).length, 0, 'łata w węźle o dwóch ramionach');
  const d = dodatkiDrog(m.stan);
  assert.equal(d.liczby.ronda, 2);
  for (const k of [...d.kawalki, ...dane.kawalki]) for (const v of k.pozycje) assert.ok(Number.isFinite(v));
});

/** Trójkąty kawałków gruntu w ramce (warstwa, rodzaj, wierzchołki do 1 cm) — porównanie bez kolejności rysunku. */
function trojkatyGruntu(dane, r) {
  const out = [];
  for (const k of dane.kawalki) {
    if (k.ox + KAWALEK < r.x0 || k.ox > r.x1 || k.oy + KAWALEK < r.y0 || k.oy > r.y1) continue;
    const v = (i) => [Math.round((k.pozycje[3 * i] + k.ox) * 100), Math.round((k.pozycje[3 * i + 1] + k.oy) * 100), Math.round(k.pozycje[3 * i + 2] * 100), k.pow[4 * i]];
    for (let q = 0; q < k.indeksy.length; q += 3) {
      const t = [v(k.indeksy[q]), v(k.indeksy[q + 1]), v(k.indeksy[q + 2])];
      if (t.every((p) => p[0] < r.x0 * 100 || p[0] > r.x1 * 100 || p[1] < r.y0 * 100 || p[1] > r.y1 * 100)) continue;
      out.push(`${k.warstwa}|${t.map((p) => p.join(',')).sort().join(';')}`);
    }
  }
  return out.sort();
}

test('liczba ramion węzła w obie strony: L + trzecia droga w narożniku = T położone od razu; zburzenie i cofnięcie = L; kawałek węzła na liście zmian', () => {
  const C = [1040, 1040], W0 = [780, 1040], N0 = [1040, 1300], S0 = [1040, 780];
  const d = (p, kl = 'ulica') => ({ typ: 'droga', ksztalt: 'prosta', punkty: p, klasa: kl });
  const ramka = { x0: C[0] - 200, y0: C[1] - 200, x1: C[0] + 200, y1: C[1] + 200 };
  const grunt = (m) => trojkatyGruntu(dodatkiIGrunt(m), ramka);
  function dodatkiIGrunt(m) {
    const okno = { x0: 0, y0: 0, x1: 1999.99, y1: 1999.99 };
    const g = gruntMiasta(planGruntu(m, { R: 3000 }), { okno, bezTerenu: true });
    return { kawalki: [...g.kawalki, ...dodatkiDrog(m.stan, { okno }).kawalki] };
  }
  const kawalekC = `${Math.floor(C[0] / KAWALEK)},${Math.floor(C[1] / KAWALEK)}`;
  for (const kl of ['ulica', 'aleja']) {
    // L z zakrętem, trzecia droga kończy się w narożniku (kliknięcie w narożnik — łuk wraca do narożnika)
    const m = utworzMiasto();
    ok(m, d([W0, C], kl)); ok(m, d([C, N0], kl));
    assert.ok(m.stan.krawedzie.some((k) => k.zakret), `${kl}: L ma łuk`);
    const r = ok(m, d([S0, C], kl));
    assert.ok(r.zmiany.kawalkiDrog.includes(kawalekC), `${kl}: kawałek z węzłem na liście zmian`);
    assert.ok(!m.stan.krawedzie.some((k) => k.zakret), `${kl}: w T nie ma łuku`);
    const J = m.stan.wezly.findIndex((w) => w.x === C[0] && w.y === C[1]);
    assert.equal(m.stan.krawedzie.filter((k) => k.a === J || k.b === J).length, 3, `${kl}: trzy ramiona w narożniku`);
    // T położone od razu: przelotowa S–N i boczna z zachodu
    const t = utworzMiasto();
    ok(t, d([S0, N0], kl)); ok(t, d([W0, C], kl));
    assert.deepEqual(grunt(m), grunt(t), `${kl}: grunt T z L = grunt T od razu`);
    // zburzenie trzeciego ramienia — z powrotem L (jak położone od razu)
    const u = ok(m, { typ: 'usun', x: S0[0], y: S0[1] + 60 });
    assert.ok(u.zmiany.kawalkiDrog.includes(kawalekC));
    const l = utworzMiasto();
    ok(l, d([W0, C], kl)); ok(l, d([C, N0], kl));
    assert.deepEqual(grunt(m), grunt(l), `${kl}: grunt po zburzeniu ramienia = L od razu`);
    // cofnięcie zburzenia — znów T; drugie cofnięcie — L
    ok(m, { typ: 'cofnij' });
    assert.deepEqual(grunt(m), grunt(t), `${kl}: cofnięcie zburzenia = T`);
    ok(m, { typ: 'cofnij' });
    assert.deepEqual(grunt(m), grunt(l), `${kl}: cofnięcie dołączenia = L`);
  }
  // zmiana klasy ramienia T i przejście klas z drogą dołączoną z boku: skrzyżowanie, nie przejście szerokości
  const m = utworzMiasto();
  ok(m, d([[700, 1040], C], 'aleja')); ok(m, d([C, [1400, 1040]], 'ulica'));
  assert.equal(przejsciaStanu(m.stan).length, 1);
  ok(m, d([S0, C]));
  assert.equal(przejsciaStanu(m.stan).length, 0, 'z trzecim ramieniem — skrzyżowanie');
  ok(m, { typ: 'klasa', x: S0[0], y: S0[1] + 100, klasa: 'aleja' });
  assert.deepEqual(problemySkrzyzowan(m.stan), []);
  // dołączenie z boku w środek zwężenia — odrzucone z opisem (za blisko)
  const m2 = utworzMiasto();
  ok(m2, d([[700, 1040], C], 'aleja')); ok(m2, d([C, [1400, 1040]], 'ulica'));
  const r2 = wykonaj(m2, d([[1010, 780], [1010, 1040]]));
  assert.equal(r2.ok, false);
  assert.match(r2.blad, /za blisko/);
});

// ------------------------------------------------------------------------------------------------ komórki zabudowy

/** Ile komórek (wielokątów) zawiera punkt. */
function komorekWPunkcie(m, x, y) {
  let n = 0;
  for (const S of m.komorki.strony) for (const kol of S.geo.kol) for (const P of kol.wiel) if (P && wWielokacie(P, x, y)) n++;
  return n;
}

test('komórki: odstęp standardowy (13 / 15 oczek), kwartał między równoległymi drogami cały w komórkach — bez dziur i nakładek, cztery klasy', () => {
  const g = SIATKA.oczko;
  assert.deepEqual(KLASY_BUDOWY.map((k) => odstepStandardowy(k) / g), [13, 13, 15, 15]);
  for (const kl of KLASY_BUDOWY) {
    const m = utworzMiasto();
    const S = odstepStandardowy(kl), w = polSzerokosci(kl);
    const y0 = 520, y1 = y0 + S, x0 = 780, x1 = 780 + 2 * S;
    // dwie równoległe drogi i dwie poprzeczne (kwartał zamknięty), wylanie czterech stron kwartału
    ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x0 - 260, y0], [x1 + 260, y0]], klasa: kl });
    ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x0 - 260, y1], [x1 + 260, y1]], klasa: kl });
    ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x0, y0 - 260], [x0, y1 + 260]], klasa: kl });
    ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[x1, y0 - 260], [x1, y1 + 260]], klasa: kl });
    for (const [x, y] of [[(x0 + x1) / 2, y0 + w + 5], [(x0 + x1) / 2, y1 - w - 5], [x0 + w + 5, (y0 + y1) / 2], [x1 - w - 5, (y0 + y1) / 2]]) ok(m, { typ: 'wylej', x, y, strefa: 'mieszkaniowa' });
    // każda próbka ziemi kwartału w dokładnie jednej komórce
    let dziury = 0, nakladki = 0;
    for (let x = x0 + w + 1.3; x < x1 - w; x += 9.7) for (let y = y0 + w + 1.1; y < y1 - w; y += 9.3) {
      const n = komorekWPunkcie(m, x, y);
      if (n === 0) dziury++; else if (n > 1) nakladki++;
    }
    assert.equal(dziury, 0, `${kl}: dziury`);
    assert.equal(nakladki, 0, `${kl}: nakładki`);
    // jedna strefa = cała ziemia kwartału; rzędy rozciągnięte najwyżej o `rozciag`
    assert.equal(m.stan.strefy.length, 1, `${kl}: jedna strefa`);
    assert.ok(Math.abs(m.stan.strefy[0].pole - (x1 - x0 - 2 * w) * (y1 - y0 - 2 * w)) < 2, `${kl}: pole strefy ${m.stan.strefy[0].pole}`);
    for (const Sd of m.komorki.strony) for (const kol of Sd.geo.kol) for (let j = 0; j + 1 < kol.D.length; j++) {
      const r = kol.D[j + 1] - kol.D[j];
      assert.ok(r >= g * (1 - KOMORKI.rozciag) - 1e-6 && r <= g * (1 + KOMORKI.rozciag) + 1e-6, `${kl}: rząd ${r}`);
    }
    // działki 224 × 154 m mieszczą się w głębi (handlowa)
    if (kl === 'aleja') {
      ok(m, { typ: 'wylej', x: (x0 + x1) / 2, y: y0 + w + 5, strefa: 'handlowa' });
      assert.ok(m.stan.budynki.some((b) => b.rodzaj === 'stary'), 'kwartał handlowy 224 × 154 m');
    }
  }
});

test('wylanie i prostokąt komórek: jedna strona do skrzyżowań, ten sam stan, zmiana typu, czyszczenie, błędy', () => {
  const m = utworzMiasto();
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[520, 520], [1560, 520]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[1040, 260], [1040, 780]], klasa: 'ulica' });
  // wylanie: komórki strony północnej od 520 do skrzyżowania 1040 (ślepy koniec — bez naroża)
  const lista = komorkiPolecenia(m, 700, 540);
  assert.ok(lista.length >= 6 * 15, `komórek ${lista.length}`);
  assert.equal(new Set(lista.map((q) => q.si)).size, 1);
  for (const q of lista) for (const [x, y] of q.wiel) assert.ok(x <= 1040 - 13 + 0.05 && y >= 533 - 0.05, `poza stroną: ${x}, ${y}`);
  const r = ok(m, { typ: 'wylej', x: 700, y: 540, strefa: 'mieszkaniowa' });
  assert.equal(liczbyMiasta(m).malowane, lista.length);
  assert.equal(r.zmiany.strefy.dodane.length, 1);
  assert.equal(wykonaj(m, { typ: 'wylej', x: 700, y: 540, strefa: 'mieszkaniowa' }).ok, false, 'ten sam typ — błąd');
  assert.equal(wykonaj(m, { typ: 'wylej', x: 700, y: 2000, strefa: 'mieszkaniowa' }).ok, false, 'poza komórkami — błąd');
  assert.equal(wykonaj(m, { typ: 'wylej', x: 700, y: 540, strefa: 'stadion' }).ok, false, 'nieznany typ — błąd');
  // prostokąt w środku pomalowanego: kolumny i rzędy od–do, inny typ — strefa dzieli się
  const K = m.komorki, a = komorkaPod(K, 640, 550), b = komorkaPod(K, 760, 610);
  const prost = komorkiPolecenia(m, 640, 550, 760, 610);
  assert.equal(prost.length, (Math.abs(b.c - a.c) + 1) * (Math.abs(b.j - a.j) + 1));
  ok(m, { typ: 'prostokat', x0: 640, y0: 550, x1: 760, y1: 610, strefa: 'biurowa' });
  assert.deepEqual(m.stan.strefy.map((s) => s.typ).sort(), ['biurowa', 'mieszkaniowa']);
  // wylanie z komórki biurowej — tylko ten prostokąt (ten sam stan), zmiana na handlową
  assert.equal(komorkiPolecenia(m, 700, 580).length, prost.length);
  ok(m, { typ: 'wylej', x: 700, y: 580, strefa: 'handlowa' });
  assert.ok(m.stan.strefy.some((s) => s.typ === 'handlowa') && !m.stan.strefy.some((s) => s.typ === 'biurowa'));
  // czyszczenie prostokątem i wylaniem
  ok(m, { typ: 'prostokat', x0: 640, y0: 550, x1: 760, y1: 610, strefa: null });
  assert.equal(liczbyMiasta(m).malowane, lista.length - prost.length);
  ok(m, { typ: 'wylej', x: 900, y: 540, strefa: null });
  assert.equal(liczbyMiasta(m).malowane, 0);
  assert.equal(m.stan.strefy.length, 0);
  assert.equal(wykonaj(m, { typ: 'wylej', x: 900, y: 540, strefa: null }).ok, false, 'nic do wyczyszczenia');
  // malowanie w stanie: przedziały krawędzi z kodem każdego rzędu
  ok(m, { typ: 'prostokat', x0: 600, y0: 545, x1: 700, y1: 600, strefa: 'przemyslowa' });
  const kr = m.stan.krawedzie.filter((k) => k.strefy);
  assert.ok(kr.length >= 1);
  for (const k of kr) for (const st of ['L', 'P']) for (const [t0, t1, kody] of k.strefy[st]) {
    assert.ok(t0 < t1 && t0 >= 0 && t1 <= 1);
    assert.equal(kody.length, KOMORKI.rzedy);
    assert.match(kody, /^[mhpb-]+$/);
  }
});

test('komórki na łuku i skrzyżowanie skośne: obie strony łuku, strefy różnych typów bez nakładek', () => {
  const m = utworzMiasto();
  ok(m, { typ: 'droga', ksztalt: 'luk', punkty: [[600, 600], [900, 760], [1200, 600]], klasa: 'ulica' });
  ok(m, { typ: 'wylej', x: 900, y: 790, strefa: 'mieszkaniowa' });
  ok(m, { typ: 'wylej', x: 900, y: 730, strefa: 'handlowa' });
  assert.deepEqual(m.stan.strefy.map((s) => s.typ).sort(), ['handlowa', 'mieszkaniowa']);
  // komórki łuku: boki wzdłuż drogi gładkie (wierzchołki krawędzi chodnika), wszystkie poza korytarzem
  for (const S of m.komorki.strony) for (const kol of S.geo.kol) for (const P of kol.wiel) if (P) for (const [x, y] of P) {
    let dmin = Infinity;
    const p = S.lanc.p;
    for (let i = 0; i + 1 < p.length; i++) { const A = p[i], B = p[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy))); dmin = Math.min(dmin, Math.hypot(A[0] + dx * t - x, A[1] + dy * t - y)); }
    assert.ok(dmin >= polSzerokosci('ulica') - 0.1, `wierzchołek komórki w korytarzu: ${dmin}`);
  }
  assert.ok(m.stan.budynki.length >= 10);
  // skrzyżowanie pod 60°: cztery strefy wokół, żadna próbka w dwóch strefach
  const s = utworzMiasto();
  ok(s, { typ: 'droga', ksztalt: 'prosta', punkty: [[600, 1600], [1600, 1600]], klasa: 'ulica' });
  ok(s, { typ: 'droga', ksztalt: 'prosta', punkty: [[1000, 1600], [1000 + 400 * Math.cos(Math.PI / 3), 1600 + 400 * Math.sin(Math.PI / 3)]], klasa: 'ulica' });
  ok(s, { typ: 'wylej', x: 850, y: 1625, strefa: 'mieszkaniowa' });
  ok(s, { typ: 'wylej', x: 1300, y: 1625, strefa: 'biurowa' });
  ok(s, { typ: 'wylej', x: 1150, y: 1800, strefa: 'handlowa' });
  ok(s, { typ: 'wylej', x: 1050, y: 1800, strefa: 'przemyslowa' });
  assert.equal(s.stan.strefy.length, 4);
  let nakl = 0;
  for (let x = 700; x < 1500; x += 6) for (let y = 1600; y < 1950; y += 6) {
    let c = 0;
    for (const q of s.stan.strefy) if (odlKsztaltu(q.ksztalt, x, y) < -0.05) c++;
    if (c > 1) nakl++;
  }
  assert.equal(nakl, 0, 'nakładki stref w narożu skośnym');
  for (const b of s.stan.budynki) {
    const q = s.stan.strefy.find((z) => z.klucz === b.strefa);
    for (const c4 of czworokaty(b)) for (const [x, y] of c4) assert.ok(odlKsztaltu(q.ksztalt, x, y) < 0.7, `budynek ${b.id} poza strefą`);
  }
});

test('podział drogi nowym skrzyżowaniem zostawia malowanie; buldożer usuwa komórki i strefy; cofnięcie wraca', () => {
  const m = utworzMiasto();
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[520, 520], [1560, 520]], klasa: 'ulica' });
  ok(m, { typ: 'wylej', x: 1000, y: 540, strefa: 'mieszkaniowa' });
  const przed = liczbyMiasta(m).malowane;
  assert.equal(m.stan.strefy.length, 1);
  // droga poprzeczna: strona dzieli się na dwie, obie malowane (bez komórek pod skrzyżowaniem), dwie strefy
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[1040, 260], [1040, 780]], klasa: 'ulica' });
  const po = liczbyMiasta(m);
  assert.ok(po.malowane >= przed - 2 * 21 - 6 && po.malowane < przed, `malowane ${przed} → ${po.malowane}`);
  assert.equal(m.stan.strefy.length, 2);
  for (const S of m.komorki.strony) S.geo.kol.forEach((kol, c) => kol.sr.forEach((p, j) => {
    if (p && Math.abs(p[0] - 1040) > 13 + 26 * 6 && p[1] > 520 && p[1] < 520 + 13 + 26 * 6 && S.lanc.klasa === 'ulica' && Math.abs(S.lanc.p[0][1] - 520) < 1) assert.notEqual(S.kody[c][j], '-', `komórka ${p} bez malowania po podziale`);
  }));
  // buldożer na drodze z malowaniem: znikają jej komórki i strefa po zachodniej stronie
  ok(m, { typ: 'usun', x: 700, y: 520 });
  assert.equal(m.stan.strefy.length, 1);
  assert.equal(komorkaPod(m.komorki, 800, 545), null, 'bez komórek zburzonego odcinka');
  ok(m, { typ: 'cofnij' });
  assert.equal(m.stan.strefy.length, 2);
  assert.equal(liczbyMiasta(m).malowane, po.malowane);
});

test('prowadnica odstępu standardowego: pierwszy punkt drogi przyciąga się do prostej 13 / 15 oczek od osi drogi równoległej', async () => {
  const { celPunktu, prowadniceOdstepu } = await import('../src/game/cityBuilder/siatkaBudowy.js');
  const m = utworzMiasto();
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[520, 520], [1560, 520]], klasa: 'ulica' });
  const siatka = m.stan.siatka;
  // ulica: 13 oczek (338 m), punkt 7 m od prowadnicy → na prowadnicy, w węźle siatki
  const c = celPunktu(m.stan, [903, 520 + 338 + 7], { siatka, prowadnice: 'ulica' });
  assert.deepEqual([c.x, c.y], [910, 858]);
  assert.deepEqual(c.prowadnica, { odstep: 338, oczka: 13 });
  // aleja przy ulicy: 14 oczek; po drugiej stronie drogi — prowadnica też
  assert.equal(prowadniceOdstepu(m.stan, 900, 520 - 364 + 4, 'aleja')[0].oczka, 14);
  // daleko od prowadnicy — zwykły węzeł siatki, bez prowadnicy
  const d = celPunktu(m.stan, [903, 700], { siatka, prowadnice: 'ulica' });
  assert.equal(d.prowadnica, undefined);
  // droga położona na prowadnicy: kwartał bez dziur między nimi (rzędy obu stron spotykają się w połowie)
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[c.x - 390, c.y], [c.x + 390, c.y]], klasa: 'ulica' });
  for (let x = 700; x < 1100; x += 37) for (let y = 534; y < 845; y += 23) assert.equal(komorekWPunkcie(m, x, y), 1, `(${x}, ${y})`);
});

test('kwartały z narożami T i zakrętem (długi odcinek prosty przed łukiem): bez dziur na przekątnych i bez nakładek', () => {
  const m = utworzMiasto();
  const d = (p) => ({ typ: 'droga', ksztalt: 'prosta', punkty: p, klasa: 'ulica', dokladnie: true });
  for (const p of [d([[182, 0], [1196, 0]]), d([[520, -338], [520, 676]]), d([[858, -338], [858, 676]]), d([[1196, -338], [1196, 676]]), d([[520, 338], [1196, 338]]), d([[520, -338], [1196, -338]]), d([[520, 676], [1196, 676]])]) ok(m, p);
  for (const [x0, y0] of [[520, 0], [858, 0], [520, -338], [858, -338], [520, 338], [858, 338]]) {
    let dziury = 0, nakladki = 0;
    for (let x = x0 + 14.3; x < x0 + 325; x += 11.9) for (let y = y0 + 14.1; y < y0 + 325; y += 11.3) {
      const n = komorekWPunkcie(m, x, y);
      if (n === 0) dziury++; else if (n > 1) nakladki++;
    }
    assert.equal(dziury, 0, `kwartał ${x0}, ${y0}: dziury`);
    assert.equal(nakladki, 0, `kwartał ${x0}, ${y0}: nakładki`);
  }
});

test('handel na styku ulicy i arterii: dwie strefy, każda na poziomie swojej drogi; przemysł łączy się w jeden plac', () => {
  const strefy = (typ) => {
    const m = utworzMiasto({ ziarno: 417 }), w = (b) => m.stan.wezly.find((q) => q.wylot === b), E = w('E'), S = w('S');
    for (const p of [
      { typ: 'droga', ksztalt: 'prosta', punkty: [[E.x, 0], [E.x + 1040, 0]], klasa: 'ulica' }, { typ: 'droga', ksztalt: 'prosta', punkty: [[0, S.y], [0, S.y - 1040]], klasa: 'arteria' },
      { typ: 'wylej', strefa: typ, x: E.x + 300, y: -40 }, { typ: 'wylej', strefa: typ, x: 60, y: S.y - 300 }
    ]) assert.ok(wykonaj(m, p).ok);
    return m.stan.strefy.map((s) => [s.poziom, m.stan.budynki.filter((b) => b.strefa === s.klucz).length]).sort((a, b) => a[0] - b[0]);
  };
  const h = strefy('handlowa');
  assert.deepEqual(h.map((q) => q[0]), [2, 4]);
  assert.ok(h[0][1] >= 5, `sklepy przy ulicy: ${h[0][1]}`);
  assert.deepEqual(strefy('przemyslowa').map((q) => q[0]), [4]);
});
