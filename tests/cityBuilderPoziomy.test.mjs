// City builder — POZIOMY DRÓG: mosty, pochylnie i tunele (`src/game/cityBuilder/poziomyDrog.js`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utworzMiasto, wykonaj, zapiszMiasto, wczytajMiasto, liczbyMiasta, planGruntu, WERSJA_MIASTA } from '../src/game/cityBuilder/miastoBudowy.js';
import {
  POZIOMY, NACHYLENIE, rodzajeKrawedzi, widokGruntu, widokPoziomow, problemyPoziomow, drogiPodPromieniem, zW
} from '../src/game/cityBuilder/poziomyDrog.js';
import { komorkaPod } from '../src/game/cityBuilder/komorkiBudowy.js';
import { sasiedztwoStanu } from '../src/game/cityBuilder/grafBudowy.js';

const KROK = POZIOMY.krok;
const ok = (m, p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${p.typ} ${JSON.stringify(p.poziomy || '')}: ${r.blad}`); return r; };
const blad = (m, p) => { const r = wykonaj(m, p); assert.equal(r.ok, false, `${p.typ} miało być odrzucone`); return r.blad; };
const droga = (punkty, poziomy, klasa = 'ulica', ksztalt = 'prosta') => ({ typ: 'droga', ksztalt, punkty, klasa, ...(poziomy ? { poziomy } : {}) });
/** Węzły stanu w punkcie (x, y) (± 1 m). */
const wezlyW = (st, x, y) => st.wezly.filter((w) => Math.hypot(w.x - x, w.y - y) < 1);

/** Miasto z drogą wschodnią w gruncie i mostem nad nią (0 → +1 → 0) w x = 500. */
function zMostem() {
  const m = utworzMiasto();
  ok(m, droga([[182, 0], [900, 0]]));
  ok(m, droga([[500, -400], [500, -150]], [0, 1]));
  ok(m, droga([[500, -150], [500, 150]], [1, 1]));
  ok(m, droga([[500, 150], [500, 400]], [1, 0]));
  return m;
}

test('most nad drogą: przejazd bez węzła, poziom w węzłach, pochylnie liniowo', () => {
  const m = zMostem(), st = m.stan;
  assert.equal(wezlyW(st, 500, 0).length, 0, 'na przecięciu nie ma węzła');
  const gora = st.wezly.filter((w) => w.z);
  assert.deepEqual(gora.map((w) => [w.x, w.y, w.z]).sort((a, b) => a[1] - b[1]), [[500, -150, KROK], [500, 150, KROK]]);
  const R = rodzajeKrawedzi(st);
  assert.equal(R.filter((r) => r === 1).length, 3, 'dwie pochylnie i płyta');
  assert.equal(R.filter((r) => r === 2).length, 0);
  // droga w gruncie nadal jedną krawędzią od początku cytadeli do końca (bez podziału pod mostem)
  const g = widokGruntu(st);
  assert.ok(g.krawedzie.some((k) => Math.abs(g.wezly[k.a].x - 182) < 1 && Math.abs(g.wezly[k.b].x - 900) < 1));
  assert.equal(widokPoziomow(st).krawedzie.length, 3);
  assert.deepEqual(problemyPoziomow(st), []);
});

test('rysowanie bez poziomów zostaje bez pola z (zapis jak przed poziomami)', () => {
  const m = utworzMiasto();
  ok(m, droga([[182, 0], [900, 0]]));
  ok(m, droga([[500, -300], [500, 300]], [0, 0]));
  assert.ok(m.stan.wezly.every((w) => !('z' in w)));
  assert.equal(wezlyW(m.stan, 500, 0).length, 1, 'skrzyżowanie w gruncie jak dotąd');
  assert.equal(widokGruntu(m.stan), m.stan, 'widok gruntu = ten sam stan');
});

test('tunel pod drogą i pod strefą z budynkami (strefa bez zmian)', () => {
  const m = utworzMiasto();
  ok(m, droga([[182, 0], [1100, 0]]));
  ok(m, { typ: 'wylej', x: 700, y: 60, strefa: 'mieszkaniowa' });
  const strefy0 = m.stan.strefy.map((s) => s.klucz), budynki0 = m.stan.budynki.length;
  assert.ok(budynki0 > 0);
  // tunel od południa: zjazd daleko za strefą, pod drogą i pod strefą, wyjazd na północy za strefą (pochylnia zajmuje
  // teren jak droga — wyjazd dalej niż dwa pasy komórek od drogi, inaczej zabrałby jej najgłębsze komórki)
  ok(m, droga([[700, -500], [700, -280]], [0, -1]));
  ok(m, droga([[700, -280], [700, 420]], [-1, -1]));
  ok(m, droga([[700, 420], [700, 640]], [-1, 0]));
  const R = rodzajeKrawedzi(m.stan);
  assert.ok(R.includes(2), 'część w pełni pod ziemią');
  assert.equal(wezlyW(m.stan, 700, 0).length, 0, 'bez węzła pod drogą');
  assert.deepEqual(m.stan.strefy.map((s) => s.klucz), strefy0, 'strefa nad tunelem bez zmian');
  assert.equal(m.stan.budynki.length, budynki0);
  // komórka nad tunelem istnieje (tunel nie zajmuje terenu)
  assert.ok(komorkaPod(m.komorki, 700, 100));
});

test('pochylnia na łuku: wysokości węzłów rosną liniowo po długości', () => {
  const m = utworzMiasto();
  ok(m, droga([[182, 0], [400, 0]]));
  ok(m, droga([[400, 0], [600, 120], [800, 0]], [0, 1], 'ulica', 'luk'));
  const st = m.stan;
  const luk = st.wezly.filter((w) => w.x > 400 && w.x < 800).sort((a, b) => a.x - b.x);
  assert.ok(luk.length > 10);
  for (let i = 1; i < luk.length; i++) assert.ok(zW(luk[i]) >= zW(luk[i - 1]) - 1e-9, 'wysokość nie maleje wzdłuż łuku');
  const koniec = wezlyW(st, 800, 0)[0];
  assert.equal(koniec.z, KROK);
  assert.deepEqual(problemyPoziomow(st), []);
});

test('T na poziomie mostu, kikut przy skrzyżowaniu w gruncie', () => {
  const m = zMostem();
  ok(m, droga([[500, -100], [300, -100]], [1, 1]));
  const T = wezlyW(m.stan, 500, -100)[0];
  assert.ok(T && T.z === KROK);
  assert.equal(sasiedztwoStanu(m.stan)[m.stan.wezly.indexOf(T)].length, 3);
  // pochylnia zaczęta w środku drogi w gruncie: płaski kikut, potem pochylnia
  ok(m, droga([[750, 0], [750, -300]], [0, 1]));
  const st = m.stan, adj = sasiedztwoStanu(st);
  const J = st.wezly.findIndex((w) => Math.abs(w.x - 750) < 1 && Math.abs(w.y) < 1);
  assert.ok(J >= 0 && adj[J].length === 3 && !st.wezly[J].z, 'skrzyżowanie w gruncie');
  const ramie = adj[J].map((e) => st.krawedzie[e]).find((k) => Math.abs(st.wezly[k.a === J ? k.b : k.a].x - 750) < 1);
  const o = st.wezly[ramie.a === J ? ramie.b : ramie.a];
  assert.ok(!o.z && Math.abs(o.y) > 30, `kikut płaski ${Math.abs(o.y)} m`);
});

test('blokady: za stromo (z najkrótszą długością), prześwit, skrzyżowanie na pochylni, zmiana klasy', () => {
  const m = zMostem();
  const b1 = blad(m, droga([[700, -100], [700, -60]], [0, 1]));
  assert.match(b1, /za stromo/);
  assert.match(b1, new RegExp(`${Math.ceil(KROK / NACHYLENIE.ulica)} m`));
  assert.match(blad(m, droga([[800, -80], [800, 80]], [0, 1], 'dojazd')), /prześwit/);
  // droga w gruncie przez środek pochylni mostu (na wysokości ok. 3 m)
  assert.match(blad(m, droga([[400, -270], [600, -270]], [0, 0])), /prześwit/);
  // pochylnia 8% ulicy → aleja (6%) za stroma
  const m2 = utworzMiasto();
  ok(m2, droga([[182, 0], [400, 0]]));
  ok(m2, droga([[400, 0], [480, 0]], [0, 1]));
  assert.match(blad(m2, { typ: 'klasa', x: 440, y: 0, z: 3, klasa: 'aleja' }), /za stromo/);
  // poza zakresem poziomów
  assert.match(blad(m2, droga([[182, 300], [400, 300]], [0, POZIOMY.max + 1])), /zakresem/);
});

test('buldożer: most (z = poziom mostu), droga pod nim, cofnij; zapis i wczytanie (też wersji 4)', () => {
  const m = zMostem();
  const przed = JSON.stringify(m.stan);
  ok(m, { typ: 'usun', x: 500, y: 0, z: KROK });
  assert.equal(rodzajeKrawedzi(m.stan).filter((r) => r).length, 0, 'most z pochylniami zniknął');
  assert.equal(m.stan.wezly.filter((w) => w.z).length, 0);
  ok(m, { typ: 'cofnij' });
  assert.equal(JSON.stringify(m.stan), przed);
  ok(m, { typ: 'usun', x: 500, y: 0, z: 0 });
  assert.equal(rodzajeKrawedzi(m.stan).filter((r) => r === 1).length, 3, 'most stoi');
  assert.ok(!m.stan.krawedzie.some((k) => rodzajeKrawedzi(m.stan)[m.stan.krawedzie.indexOf(k)] === 0 && Math.abs(m.stan.wezly[k.b].x - 900) < 1), 'droga pod mostem zburzona');
  ok(m, { typ: 'cofnij' });
  const zap = zapiszMiasto(m);
  assert.equal(zap.wersja, WERSJA_MIASTA);
  assert.equal(JSON.stringify(wczytajMiasto(zap).stan), JSON.stringify(m.stan));
  const v4 = zapiszMiasto(utworzMiasto());
  v4.wersja = 4;
  assert.equal(wczytajMiasto(v4).stan.wersja, WERSJA_MIASTA);
  const v5 = zapiszMiasto(utworzMiasto());
  v5.wersja = 5;
  assert.equal(wczytajMiasto(v5).stan.wersja, WERSJA_MIASTA, "zapis 5 (bez wzrostu) wczytuje się jako 6");
});

test('komórki: wzdłuż mostu i pochylni brak; strefy nie wchodzą pod płytę; powtarzalność', () => {
  const a = zMostem(), b = zMostem();
  assert.equal(JSON.stringify(a.stan), JSON.stringify(b.stan));
  const K = a.komorki;
  for (const S of K.strony) assert.equal(!!S.lanc.bezKomorek, false, 'strony tylko dróg w gruncie');
  // tuż przy moście (x = 540, daleko od drogi w gruncie) — komórka mostu nie istnieje
  assert.equal(komorkaPod(K, 540, -250), null);
  ok(a, { typ: 'wylej', x: 420, y: 40, strefa: 'mieszkaniowa' });
  // żaden budynek w korytarzu mostu (pół szerokości ulicy 13 m)
  for (const bd of a.stan.budynki) assert.ok(Math.abs(bd.x - 500) > 13, `budynek ${bd.id} pod mostem`);
  assert.ok(liczbyMiasta(a).budynki > 0);
});

test('rondo tylko w gruncie: most nad rondem zostaje', () => {
  const m = utworzMiasto();
  ok(m, droga([[182, 0], [900, 0]]));
  ok(m, droga([[600, -400], [600, -200]], [0, 1]));
  ok(m, droga([[600, -200], [600, 200]], [1, 1]));
  ok(m, droga([[600, 200], [600, 400]], [1, 0]));
  const r = wykonaj(m, { typ: 'rondo', x: 600, y: 0, ksztalt: 'kolo' });
  assert.ok(r.ok, r.blad);
  assert.equal(m.stan.ronda.length, 1);
  assert.equal(rodzajeKrawedzi(m.stan).filter((x) => x === 1).length, 3, 'most nad rondem bez zmian');
});

test('wskazanie promieniem: most nad drogą wygrywa, druga na liście — droga pod nim', () => {
  const m = zMostem();
  // promień z góry pochylony 40° (jak kamera strony) celujący w punkt (500, 0)
  const th = 40 * Math.PI / 180, D = [0, Math.sin(th), -Math.cos(th)], O = [500 - D[0] * 2000, 0 - D[1] * 2000, -D[2] * 2000];
  // trafienie pomostu na wysokości 6 m: punkt promienia na z = 6
  const t6 = (O[2] - KROK) / -D[2], P = [O[0] + D[0] * t6, O[1] + D[1] * t6, KROK];
  const O2 = [P[0] - D[0] * 2000, P[1] - D[1] * 2000, P[2] - D[2] * 2000];
  const lista = drogiPodPromieniem(m.stan, O2, D);
  assert.ok(lista.length >= 2);
  assert.equal(lista[0].z, KROK);
  assert.equal(lista[1].z, 0);
});

test('plan gruntu bez mostów: pochylnie i płyta poza planem, styk płasko ucięty', () => {
  const m = zMostem();
  const plan = planGruntu(m, { R: 2000 });
  assert.equal(plan.drogi.krawedzie.length, widokGruntu(m.stan).krawedzie.length);
  const g = widokGruntu(m.stan);
  // wolny koniec pochylni nie jest stykiem; styk z drogą w gruncie byłby bramą (tu pochylnie zaczynają się luzem)
  assert.ok(g.wezly.every((w) => w.brama !== 'poziom' || !w.z));
});

test('komórki: most w poprzek strefy zabiera tylko swój rzut; zjazd do tunelu z dala nie zmienia strefy; cofnij', () => {
  const m = utworzMiasto();
  ok(m, droga([[182, 0], [1222, 0]]));
  ok(m, { typ: 'wylej', x: 600, y: 60, strefa: 'mieszkaniowa' });
  ok(m, { typ: 'wylej', x: 600, y: -60, strefa: 'mieszkaniowa' });
  const komorki = (K) => {
    const out = [];
    for (const S of K.strony) S.geo.kol.forEach((kol, c) => kol.sr.forEach((p, j) => { if (p && kol.ist[j]) out.push(p); }));
    return out;
  };
  const przed = komorki(m.komorki), stanPrzed = JSON.stringify(m.stan);
  // most +1 w poprzek ulicy w x = 702 (pochylnie daleko od strefy)
  ok(m, droga([[702, -420], [702, -150]], [0, 1]));
  ok(m, droga([[702, -150], [702, 150]], [1, 1]));
  ok(m, droga([[702, 150], [702, 420]], [1, 0]));
  const po = komorki(m.komorki);
  const klucz = (p) => `${Math.round(p[0])},${Math.round(p[1])}`;
  const zostaly = new Set(po.map(klucz));
  const zniknely = przed.filter((p) => !zostaly.has(klucz(p)));
  assert.ok(zniknely.length > 0, 'most zabiera komórki pod sobą');
  // znikają tylko komórki o środku w rzucie płyty (pół ulicy 13 m + mur 0,6 m + pół oczka 13 m)
  for (const p of zniknely) assert.ok(Math.abs(p[0] - 702) < 13 + 0.6 + 13 + 0.01, `komórka ${klucz(p)} daleko od mostu`);
  assert.ok(przed.length - po.length < 30, `ubyło ${przed.length - po.length} komórek`);
  // żaden budynek nie wchodzi pod płytę
  for (const b of m.stan.budynki) assert.ok(Math.abs(b.x - 702) > 13 || Math.abs(b.y) < 13, `budynek ${b.id} pod mostem`);
  // zjazd do tunelu 130 m od strefy: strefy bez zmian
  const strefy = m.stan.strefy.map((s) => s.klucz).join('|');
  ok(m, droga([[950, -560], [950, -300]], [0, -1]));
  assert.equal(m.stan.strefy.map((s) => s.klucz).join('|'), strefy, 'strefy bez zmian po zjeździe z dala');
  for (let i = 0; i < 4; i++) ok(m, { typ: 'cofnij' });
  assert.equal(JSON.stringify(m.stan), stanPrzed);
});

test('grupy rysunku: most nad połączonym mostem i droga nad samą sobą — osobne plany wysokości', async () => {
  const { skladowePoziomow, grupyRysunku, obrazSkladowej } = await import('../src/game/cityBuilder/obrazPoziomow.js');
  const m = utworzMiasto();
  ok(m, droga([[2300, 500], [2300, 750]], [0, 1]));
  ok(m, droga([[2300, 750], [2300, 1100]], [1, 1]));
  ok(m, droga([[2300, 1100], [2000, 1100]], [1, 1]));
  ok(m, droga([[2000, 1100], [2000, 900]], [1, 2]));
  ok(m, droga([[2000, 900], [2700, 900]], [2, 2]));
  const [sk] = skladowePoziomow(m.stan);
  assert.equal(grupyRysunku(m.stan, sk.krawedzie).length, 2);
  const o = obrazSkladowej(m.stan, sk, { R: 4000 });
  // jezdnia nad punktem przecięcia (2300, 900): dwie wysokości (+1 i +2), bez wartości pośrednich
  const z = new Set(), px = 2300 - 1.7, py = 900 + 1.3;
  for (const k of o.kawalki) for (let t = 0; t < k.indeksy.length; t += 3) {
    const v = [k.indeksy[t], k.indeksy[t + 1], k.indeksy[t + 2]];
    if (!v.every((i) => k.pow[4 * i] === 2)) continue;
    const P = v.map((i) => [k.pozycje[3 * i] + k.ox, k.pozycje[3 * i + 1] + k.oy, k.pozycje[3 * i + 2]]);
    const d = (P[1][1] - P[2][1]) * (P[0][0] - P[2][0]) + (P[2][0] - P[1][0]) * (P[0][1] - P[2][1]);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((P[1][1] - P[2][1]) * (px - P[2][0]) + (P[2][0] - P[1][0]) * (py - P[2][1])) / d;
    const l2 = ((P[2][1] - P[0][1]) * (px - P[2][0]) + (P[0][0] - P[2][0]) * (py - P[2][1])) / d, l3 = 1 - l1 - l2;
    if (l1 < 0 || l2 < 0 || l3 < 0) continue;
    z.add(Math.round(l1 * P[0][2] + l2 * P[1][2] + l3 * P[2][2]));
  }
  assert.deepEqual([...z].sort((a, b) => a - b), [6, 12]);
  const p = utworzMiasto();
  ok(p, droga([[2900, 680], [3200, 680]]));
  ok(p, droga([[3200, 680], [3600, 680], [3600, 1000], [3400, 1000], [3400, 450]], [0, 2], 'ulica', 'krzywa'));
  const [sp] = skladowePoziomow(p.stan);
  assert.equal(grupyRysunku(p.stan, sp.krawedzie).length, 2, 'pętla nad sobą — dwie grupy');
});

test('styk klas: pochylnia innej klasy z wolnego końca drogi w gruncie zaczyna się płaskim kikutem z przejściem klas', () => {
  const m = utworzMiasto();
  ok(m, droga([[182, 0], [600, 0]]));
  ok(m, droga([[600, 0], [900, 0]], [0, 1], 'aleja'));
  const st = m.stan, R = rodzajeKrawedzi(st);
  const kikut = st.krawedzie.find((k, i) => !R[i] && k.klasa === 'aleja');
  assert.ok(kikut, 'płaski kikut alei w gruncie');
  assert.deepEqual(problemyPoziomow(st), []);
  // zmiana klasy samej pochylni na ulicę — styk z kikutem alei: blokada
  assert.match(blad(m, { typ: 'klasa', x: 800, y: 0, z: 4, klasa: 'ulica' }), /różne klasy na styku/);
});
