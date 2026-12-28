// Brzeg lewej strony ringu (`src/game/ringStocznia/brzeg21.js`): szerokości z umowy, profil burty, elementy muru i to, czego zwężenie nie może ruszyć.
// Bez karty; duża Ziemia i Planeta 21. Umowa: docs/nowa-gra/KONTRAKT-ksztalt-lewej-strony.md, punkt 2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ukladRingu } from '../scripts/ring21-bryly/uklady.mjs';
import { PROFILE_BRZEGU, W_DOKI, W_PELNY, W_WASKI, brzegOrbity21, profilBrzegu21, utworzBrzeg21 } from '../src/game/ringStocznia/brzeg21.js';
import { BRZEG_PROFILU, korpusOrbity21, liczbyOrbity21, profilKadluba21, wierszeKorpusu21 } from '../src/game/ringStocznia/orbita21.js';
import { CO_LEWA, MIASTA_LEWEJ, MODULY_LEWA, PRZESZKODA_LEWA as P, lewaOrbity21 } from '../src/game/ringStocznia/lewa21.js';
import { sektorBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { wiezeOrbity21 } from '../src/game/ringStocznia/wieze21.js';
import { CO21, coStoi21 } from '../src/game/ringStocznia/coStoi21.js';
import { Kadlub21 } from '../src/game/ringStocznia/bryly21/kadlub21.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const RINGI = ['Ziemia', 'Planeta 21'].map((nazwa) => { const u = ukladRingu(nazwa, { przerwa: true }), o = u.droga.orbita; return { nazwa, u, o, K: o.krok, B: brzegOrbity21(o), L: lewaOrbity21(o) }; });
const PRZEKROJ = { poklad: -842, polKanalu: 1540, dno: -2700, spod: -4350 }, D = W_DOKI, N = W_WASKI, F = W_PELNY;
/** Tabela 2.1: szerokość na granicach przęseł i połówek; między wierszami prosta. */
const TABELA = [[5, F], [5.5, D], [9.5, D], [10, F], [43, F], [44.5, N], [46, N], [47, D], [49, D], [49.5, F], [59, F], [60.5, N], [71, N], [72, D], [74, D], [74.5, F], [80, F], [81.5, N], [92, N], [93, D], [95, D], [95.5, F], [101, F], [102.5, N], [110, N], [111, D], [113, D],
  [113.5, F], [123, F], [124.5, N], [135, N], [136, D], [138, D], [138.5, F], [160, F], [400, F]];
const ZACHOD = { Ziemia: [[-60, F], [-28, F], [-27.5, D], [-22.5, D], [-22, F]], 'Planeta 21': [[-60, F], [-25.5, F], [-25, D], [-22.5, D], [-22, F]] };

// Na dużej Ziemi skosy zastępują część przekrojów tarasów, więc sama różnica
// liczby wierszy nie mówi już, czy powstał wiersz dla każdego załamania.
function sprawdzSkosy(o, brzeg, wiersze) {
  const sa = new Set(wiersze);
  for (const s of brzeg.wiersze) assert.ok(sa.has(s - o.obwod * Math.floor(s / o.obwod)), 'brak skosu ' + s);
}

for (const { nazwa, u, o, K, B, L } of RINGI) {
  test(`${nazwa}: szerokość brzegu z tabeli umowy, na każdym okrążeniu`, () => {
    const T = [...ZACHOD[nazwa], ...TABELA];
    for (let i = 1; i < T.length; i++) for (let j = 0; j <= 8; j++) { const x = T[i - 1][0] + (T[i][0] - T[i - 1][0]) * j / 8, W = T[i - 1][1] + (T[i][1] - T[i - 1][1]) * j / 8; for (const s of [x * K, x * K + 3 * o.obwod]) assert.ok(Math.abs(B.szer(s) - W) < 1e-3, `przęsło ${x}: ${B.szer(s)}, w umowie ${W}`); }
    for (let k = 161; k < o.liczba - 60; k += 7) assert.ok(B.szer((k + .3) * K) === F && B.pelne(k) === 1 && B.droga(k) === 2 && B.nachylenie((k + .3) * K) === 0);
    // skos wszędzie pod tym samym kątem, prosta droga z kosmosu tylko na całym pełnym przęśle
    assert.ok(Math.abs(B.nachylenie(43.2 * K) + 5100 / 1.5 / K) < 1e-9 && Math.abs(B.nachylenie(46.5 * K) - 5100 / 1.5 / K) < 1e-9 && Math.abs(Math.atan(1700 / (K / 2)) * 180 / Math.PI - 60.9) < .05);
    assert.deepEqual([5, 7, 9, 10, 43, 44, 45, 46, 47, 49, 50].map((k) => B.droga(k)), [1, 1, 1, 2, 0, 0, 0, 0, 1, 1, 2]); assert.deepEqual([4, 5, 42, 43, 49, 50].map((k) => B.pelne(k)), [1, 0, 1, 0, 0, 1]);
    // węzły: rosnąco, razem z przejściami przez 8900
    const w = B.wezly; for (let i = 2; i < w.length; i += 2) assert.ok(w[i] > w[i - 2]); for (const x of [43.5, 59.5, 80.5, 101.5, 123.5]) assert.ok(Array.from({ length: w.length / 2 }, (_, i) => i).some((i) => Math.abs(w[2 * i] - x * K) < .01 && w[2 * i + 1] === D), `przejście ${x}`);
    // wąskiego, prostego muru jest 77 km, a pokładu ubywa ok. 527 km²
    let waskie = 0, ubylo = 0; for (let s = -32 * K; s < 160 * K; s += 20) { const W = B.szer(s); waskie += W === N ? 20 : 0; ubylo += (F - W) * 20; } assert.ok(Math.abs(waskie - 77000) < 900 && Math.abs(ubylo / 1e6 - (nazwa === 'Ziemia' ? 527 : 519)) < 3, `${waskie} m, ${(ubylo / 1e6).toFixed(0)} km²`);
  });

  test(`${nazwa}: skos nie wchodzi w dok, parking, port, komorę ani rurę`, () => {
    const w = {}, POL = { 'rura-a': 1180, 'rura-b': 1180, 'rura-port': 1180, 'rura-arkada': 1180, 'rura-kolejki': 250, 'szyny-rampa': 510, 'szyna-kolejki': 122, 'lacznica-szyna': 122 }, profil = new Float64Array(20); let doki = 0, miejsca = 0, pod = 0;
    const waski = (s, dl) => { let W = F; for (let i = 0; i <= 24; i++) W = Math.min(W, B.szer(s - dl / 2 + dl * i / 24)); return W; };
    for (let k = B.miasta[0].od; k <= 159; k++) {
      const q = L.przeslo(k, w), W = waski((k + .5) * K, K - .01); if (q.co === CO_LEWA.dok) doki++;
      if (q.przeszkoda !== P.brak && q.przeszkoda !== P.zajezdnia || [CO_LEWA.stacja, CO_LEWA.przystanek, CO_LEWA.parking, CO_LEWA.dworzec].includes(q.co)) assert.equal(W, F, `przęsło ${k}, przeszkoda ${q.przeszkoda}, co ${q.co}`); else if (q.co === CO_LEWA.dok || q.przeszkoda === P.zajezdnia) assert.ok(W >= D, `dok ${k}`);
      L.moduly(k, (id, s, odm, zw, bok, dl) => { const m = MODULY_LEWA[id], b1 = m.os === 'szyna' ? bok + (POL[id] ?? 510) : m.bok[1] + (m.os ? 0 : bok), W1 = waski(s, dl - .02); assert.ok(b1 <= W1, `${id} na km ${(s / 1e3).toFixed(1)}: bok ${b1.toFixed(0)}, brzeg ${W1.toFixed(0)}`); });
      L.podPokladem(k, (id, s, odm, zw, bok, dl) => { const m = MODULY_LEWA[id], b1 = m.bok ? m.bok[1] : bok + POL[id], W1 = waski(s, dl); if (b1 === undefined || Number.isNaN(b1)) return; pod++; profilBrzegu21(W1, profil); assert.ok(b1 <= profil[18] - 100, `${id} na km ${(s / 1e3).toFixed(1)}: bok ${b1.toFixed(0)} wystaje z kadłuba`); if (id.startsWith('komora')) assert.ok(W1 >= D - 80 /* jej czoło wystaje 20 m na skos */, `${id} pod wąskim brzegiem`); });
    }
    for (const p of L.parkingi) if (p.przesla[0] >= B.miasta[0].od && p.przesla[1] <= 159) miejsca += p.miejsca;
    assert.equal(doki, nazwa === 'Ziemia' ? 31 : 29); assert.equal(miejsca, nazwa === 'Ziemia' ? 2579 : 2349); assert.ok(pod > 200);
    // parkingi ze środka odcinków stoją zaraz za przystankiem, z tym samym numerem i tą samą liczbą miejsc
    for (const [id, a, b] of [['M2-P', 55, 58], ['M5-P', 119, 122]]) { const p = L.parkingi.find((q) => q.id === id); assert.deepEqual([p.przesla, p.miejsca], [[a, b], 392]); }
    assert.deepEqual(L.odcinki.map((q) => q.windy.length), [1, 1, 2, 2, 1, 2]);
  });

  test(`${nazwa}: okna nalotu małych statków między wieżami, tylko w mieście przy starcie`, () => {
    const OKNA = { 'P-31': [-55.94, 1200], PORT: [-12.42, 1200], M2: [103, 1200], 'M2-P': [107.84, 1200], M3: [150.14, 880], M4: [189.87, 880], M5: [224.08, 1200], 'M5-P': [228.93, 1200], 'TN-B': [291.37, 1200] };
    for (const p of L.parkingi) { const w = OKNA[p.id]; if (!w || (nazwa !== 'Ziemia' && p.id === 'P-31')) { assert.equal(p.nalot, null, p.id); continue; } assert.ok(Math.abs(p.nalot.s / 1000 - w[0]) < .02 && p.nalot.szer === w[1], `${p.id}: ${JSON.stringify(p.nalot)}`); assert.equal(p.nalot, p.nalot, 'liczy się raz'); assert.ok(p.nalot.s > p.start && p.nalot.s < p.start + p.ile * K / 2); }
  });

  test(`${nazwa}: poza miastem kadłub, przęsła i pole ścian są takie same co do bitu`, () => {
    // ta sama orbita z pustym brzegiem to ring sprzed zmiany kształtu
    const s = { ...liczbyOrbity21(o) }; s.brzeg21 = utworzBrzeg21({ ...s, przerwa: null }); assert.equal(s.brzeg21.miasta.length, 0);
    const A = korpusOrbity21(PRZEKROJ, o.r, s, 0), C = korpusOrbity21(PRZEKROJ, o.r, o, 0), a = wierszeKorpusu21(s), c = wierszeKorpusu21(o), n = 3 * A.profil.length, wMiescie = (x) => { const y = (x > o.obwod / 2 ? x - o.obwod : x) / K; return y > -30 && y < 141; }, gdzie = new Map(c.map((x, i) => [x, i])); let ile = 0;
    assert.deepEqual(A.profil, C.profil); a.forEach((x, i) => { if (wMiescie(x)) return; const j = gdzie.get(x); assert.notEqual(j, undefined, `wiersz ${x} zniknął`); for (let q = 0; q < n; q++) if (A.punkty[n * i + q] !== C.punkty[n * j + q]) assert.fail(`wiersz ${x}, liczba ${q}`); ile++; });
    assert.equal(c.filter((x) => !wMiescie(x)).length, ile, 'nowe wiersze są tylko w mieście'); assert.ok(ile > 3000);
    sprawdzSkosy(o, B, c);
    if (!o.ladRingu) assert.ok(c.length - a.length > 60 && c.length - a.length < 80, `${c.length - a.length} wierszy więcej`);
    const H = new Kadlub21(s), J = new Kadlub21(o); let z = 7; const los = () => { z = Math.imul(z ^ (z >>> 15), 0x2c1b3c6d) + 0x297a2d39 >>> 0; return z / 4294967296; };
    for (let i = 0; i < 40000; i++) { const x = (142 + (o.liczba - 60 - 142) * los()) * K; for (const X of [H, J]) { X.Q[0] = x; } H.Q[1] = J.Q[1] = -22500 + 34800 * los(); H.Q[2] = J.Q[2] = 600 - 6400 * los(); H.czytaj(); J.czytaj(); for (let q = 3; q < 7; q++) if (H.Q[q] !== J.Q[q]) assert.fail(`pole w ${x}: ${H.Q} i ${J.Q}`); }
    // kil i skraj: poza miastem jak dotąd, w mieście kil tylko pod bramami, a mur tylko tam, gdzie kila nie ma
    const nowe = coStoi21(o, u.droga.montaz), stare = coStoi21(s, u.droga.montaz), kile = (f, k) => { let q = 0; f(k, (co) => { if (co === CO21.kil) q++; }); return q; }, skraje = (X, k) => { let q = 0; X.moduly(k, (id) => { if (id === 'skraj') q++; }); return q; }, l = lewaOrbity21(s), w = {};
    for (const k of [...Array.from({ length: 260 }, (_, i) => i - 90), 5000, 12001, 20000]) {
      const p = L.przeslo(k, w).przeszkoda, miasto = B.wMiescie(k); let e = 0; B.burta(k, () => { e++; }); if (miasto && p !== P.brama) assert.equal(kile(nowe, k), 0, `kil w przęśle ${k}`); else assert.equal(kile(nowe, k), kile(stare, k), `kil w przęśle ${k}`);
      assert.equal(e > 0, miasto && [P.brak, P.zajezdnia, P.dworzec].includes(p), `mur w przęśle ${k}`); if (!miasto) assert.equal(skraje(L, k), skraje(l, k)); if (miasto && L.przeslo(k, w).co) assert.equal(skraje(L, k), [0, 1].filter((h) => B.najwezejWPolowce(2 * k + h) === F).length);
    }
  });

  test(`${nazwa}: mur przylega do burty bez przerw, a ramy nie stoją w wieżach`, () => {
    const E = [], ile = {}; for (let k = B.miasta[0].od; k <= 159; k++) B.burta(k, (id, s, bok, kat, dl, odmiana, zwrot) => { assert.equal(Math.floor(s / K + 1e-9), k); E.push({ id, s, bok, kat, dl, odmiana, zwrot }); ile[id] = (ile[id] ?? 0) + 1; });
    assert.equal(E.length, nazwa === 'Ziemia' ? 841 : 813); if (nazwa === 'Ziemia') assert.deepEqual([ile.gzyms, ile['pas-szeroki'] + ile['pas-waski'], ile.rama, ile.slup, ile['spod-szeroki'] + ile['spod-waski'], ile['spod-skos-a'] + ile['spod-skos-b']], [187, 292, 110, 14, 214, 24]);
    const DL = { gzyms: 946, 'pas-szeroki': 946, 'pas-waski': 946, 'spod-szeroki': 946, 'spod-waski': 946, 'spod-skos-a': 946, 'spod-skos-b': 1892 };
    for (const e of E) { if (DL[e.id]) assert.ok(e.dl / DL[e.id] > .965 && e.dl / DL[e.id] < 1.035, `${e.id}: rozciągnięty ${(e.dl / DL[e.id]).toFixed(3)}`); if (/^pas|^rama/.test(e.id)) assert.ok(Math.abs(e.bok - B.lico(e.s)) < 1.5, `${e.id} obok lica`); if (e.id === 'gzyms') assert.ok(Math.abs(e.bok - B.szer(e.s)) < 1.5); if (/^spod-skos/.test(e.id)) assert.equal(e.bok, 0); if (/^pas|^gzyms|^rama/.test(e.id)) assert.ok(Math.abs(Math.tan(e.kat) - (e.id === 'gzyms' ? B.nachylenie(e.s) : (B.lico(e.s + 1) - B.lico(e.s - 1)) / 2)) < .01, `${e.id}: kąt`); }
    // pasy jeden za drugim: koniec poprzedniego jest początkiem następnego, z przerwami tylko w bramach, portach i hali C
    const pasy = E.filter((e) => /^pas/.test(e.id)).sort((p, q) => p.s - q.s), w = {}; for (let i = 1; i < pasy.length; i++) { const a = pasy[i - 1], b = pasy[i], luka = Math.hypot(b.s - Math.cos(b.kat) * b.dl / 2 - a.s - Math.cos(a.kat) * a.dl / 2, b.bok - Math.sin(b.kat) * b.dl / 2 - a.bok - Math.sin(a.kat) * a.dl / 2); if (luka < .5) continue; const p = L.przeslo(Math.floor((a.s + b.s) / 2 / K), w).przeszkoda; assert.ok(p !== P.brak && p !== P.zajezdnia && p !== P.dworzec, `przerwa ${luka.toFixed(0)} m na km ${(a.s / 1e3).toFixed(1)}`); }
  });
}

test('Następne miasto dostaje wąski mur i wieże samym wierszem tabeli, a pierwsze zostaje bez zmian', () => {
  const { o, B } = RINGI[0], s = { ...liczbyOrbity21(o) }, kon = sektorBramy21(o, 46) + 6; s.brzeg21 = utworzBrzeg21(s, [...MIASTA_LEWEJ, { id: 'DRUGIE', brzeg: { odBramy: 40, do: kon } }]); const Q = s.brzeg21, W = wiezeOrbity21(s), K = s.krok, m = Q.miasta[1], A = wiezeOrbity21(o).wieze;
  assert.equal(Q.miasta.length, 2); for (let x = -40; x < 170; x += .31) assert.equal(Q.szer(x * K), B.szer(x * K)); assert.deepEqual(W.wieze.filter((w) => w.s < 400000).map((w) => [w.id, w.s, w.bok]), A.map((w) => [w.id, w.s, w.bok]));
  assert.ok(m.bramy.length === 7 && Math.min(...m.W) === N && m.W[0] === F && m.W[m.W.length - 1] === F); const nowe = W.wieze.filter((w) => w.s > 400000); assert.ok(nowe.length > 40 && nowe.some((w) => w.rodzaj === 'mur' && w.bok < 6100) && nowe.every((w) => w.s > m.od * K - 5000 && w.s < (m.do + 1) * K + 5000)); assert.equal(new Set(W.wieze.map((w) => w.id)).size, W.wieze.length);
  let mur = 0; for (let k = m.od; k <= m.do; k++) Q.burta(k, () => { mur++; }); assert.ok(mur > 300); const L = lewaOrbity21(s), w = {}; for (let k = m.od; k <= m.do; k++) if (L.przeslo(k, w).co === CO_LEWA.dok) assert.ok(Q.najwezej(k) >= D, `dok ${k}`);
  const X = korpusOrbity21(PRZEKROJ, o.r, s, 0); assert.ok(X.punkty.every(Number.isFinite));
  assert.ok(X.n > wierszeKorpusu21(o).length + 40);
  sprawdzSkosy(s, Q, wierszeKorpusu21(s));
  const H = new Kadlub21(s), h = m.W.findIndex((v, i) => v === N && m.W[i + 1] === N); H.Q[0] = (m.od + h / 2 + .2) * K; H.Q[1] = 6000; H.Q[2] = -2000; H.czytaj(); assert.ok(Math.abs(H.Q[3] - 100) < .01 && H.Q[5] === 1);
});

test('Pierwsza kolumna profilu to dzisiejszy kadłub, a między kolumnami każdy punkt idzie po prostej', () => {
  const p = profilKadluba21().slice(BRZEG_PROFILU, BRZEG_PROFILU + 10).flatMap(([y, z]) => [y, z]); assert.deepEqual([...PROFILE_BRZEGU[0].p], p); assert.deepEqual(Array.from(profilBrzegu21(F, new Float64Array(20))), p);
  for (const [W, a, b] of [[9750, 0, 1], [7200, 1, 2]]) { const w = profilBrzegu21(W, []); for (let i = 0; i < 20; i++) assert.ok(Math.abs(w[i] - (PROFILE_BRZEGU[a].p[i] + PROFILE_BRZEGU[b].p[i]) / 2) < 1e-9); }
  for (const { W, p: q } of PROFILE_BRZEGU) assert.ok(q[0] === W && q[1] === -842 && q[15] === -3900, 'dolna krawędź tak daleko od płaszczyzny odbicia jak pokład');
});

test('Odczyt brzegu nie tworzy śmieci', async () => {
  const { B, K } = RINGI[0], wy = new Float64Array(20); let suma = 0, i = 0; const krok = () => { i = (i * 7919 + 13) % 260000; const s = i - 40000; suma += B.szer(s) + B.lico(s) + B.droga(i % 200); B.profil(s, wy); }; for (let j = 0; j < 40000; j++) krok(); void K;
  const n = 20000, bajty = await untilSteady(() => allocatedBytes(krok, n), (b) => b / n < 100, { warm: () => { for (let j = 0; j < 20000; j++) krok(); } }); assert.ok(bajty / n < 100, `${(bajty / n).toFixed(0)} B na odczyt`);/* same wyniki pięciu funkcji, żadnych obiektów */ assert.ok(suma > 0);
});
