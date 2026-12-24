// Pierścienie Saturna w rdzeniu (`src/okrety-szkielet/pierscienie/`, `naped/dysk.js`): okręt i pociski w bryłach lodu, rozbite
// nie wracają do resetu, wysokość bez granicy tylko przy planecie z pierścieniami, podróże nie kończą się w dysku.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pierscienieSwiata, zDysku, doDysku, profilPlanety } from '../src/game/pierscienie/uklad.js';
import { KLASY, POL_BRYLY, brylyKomorki } from '../src/game/pierscienie/bryly.js';
import { BRYLA, Pierscienie, ustawPierscienie } from '../src/okrety-szkielet/pierscienie/stan.js';
import { trasaPodrozy, punktPrzyCiele, promienDoKuli, trasaWolna, planujTrase, kuleTrasy } from '../src/okrety-szkielet/naped/trasa.js';
import { DYSK, pozaWarstwa, wolnaOdDysku } from '../src/okrety-szkielet/naped/dysk.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { PIERSCIENIE } from '../src/data/pierscienie.js';
import { krycieW, zbudujProfil } from '../src/game/pierscienie/profil.js';
import { celePodrozy, kuleFizyki, pasFizyki, odlegloscCelu } from '../src/gra/naped/kule.js';
import { utworzUklad as utworzUkladFizyki } from '../src/gra/uklad.js';
import { zbierzKrok, zastosujKrok } from '../src/okrety-szkielet/migawka.js';
import { indeksBroni } from '../src/okrety-szkielet/walka/walka.js';
import { NAPED } from '../src/okrety-szkielet/naped/automat.js';
import { LOT_3D } from '../src/okrety-szkielet/scena.js';
import { utworzSym, DT } from './helpers/napedSym.mjs';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' };
const RS = 13320657, saturn = () => pierscienieSwiata('saturn', 0, 0, RS, -1e8, 1e8);
const sc3 = (P, r, h = 0, v = 0) => zDysku(P, r * P.R, v, h, [0, 0, 0]);

/** Bryły klasy `k` wokół promienia `r` [promienie planety] w układzie sceny. */
function bryly(P, k, r, ile = 1) {
  const prof = profilPlanety(P.id), B = new Float32Array(KLASY[k].miejsc * POL_BRYLY), s = KLASY[k].bok, i = Math.floor(r * P.R / s), out = [];
  for (let j = 0; j < ile; j++) for (let q = 0, n = brylyKomorki(P, prof, k, i, j, B); q < n; q++) {
    const o = q * POL_BRYLY, p = zDysku(P, i * s + B[o], j * s + B[o + 1], B[o + 2], [0, 0, 0]);
    out.push({ k, i, j, m: B[o + 4], r: B[o + 3], p, klucz: `0:${k},${i},${j},${B[o + 4]}` });
  }
  return out;
}
/** Scena z Atlasem; w dysku zostają tylko bryły z listy `sam` (klucze), gdy ją podano. */
async function scena({ sam = null, gracz = 'atlas', P = saturn() } = {}) {
  const sc = await scenaAi(gracz, [], { zderzenia: 'kruche' });
  ustawPierscienie(sc, [P]);
  if (sam) {
    const C = sc.pierscienie._komorki(), stare = C.rozbite;
    C.rozbite = (c) => { stare(c); for (let q = 0; q < c.n; q++) if (!sam.includes(`${c.ip}:${c.k},${c.i},${c.j},${c.m[q]}`)) c.d[q * 4 + 3] = 0; };
  }
  return { sc, P, b: sc.gracz.model.bodies[0], pi: sc.pierscienie };
}
/** Atlas dziobem (oś X świata) przed bryłą, z prędkością `v` ku niej. */
function przed(sc, q, v, odstep = 20) {
  const g = sc.gracz, com = g.d.com, M = g.d.mapa;
  // Atlas ma dziób rozwidlony: tor idzie przez najbardziej wysunięte miejsce kadłuba, nie przez przerwę między ramionami
  let ix = M.W - 1, iy = 0;
  const pelna = (x, y) => M.top[y * M.W + x] - M.bot[y * M.W + x] > 20;
  szukaj: for (; ix > 0; ix--) for (iy = 3; iy < M.H - 3; iy++) if (pelna(ix, iy) && pelna(ix, iy - 3) && pelna(ix, iy + 3)) break szukaj;
  const o = iy * M.W + ix, x = M.x0 + ix * M.cell, y = M.y0 + iy * M.cell, z = (M.top[o] + M.bot[o]) / 2;
  g.ustawPoze(q.p[0] - x - com[0] - q.r - odstep, q.p[1] - com[1] - y, q.p[2] - com[2] - z, 0, v, 0, 0);
}
const pocisk = (sc, p, v, bronId = 'special_yamato_cannon') => {
  const W = sc.walka, j = W.n++;
  [W.px[j], W.py[j], W.pz[j]] = p; [W.vx[j], W.vy[j], W.vz[j]] = v;
  W.wiek[j] = 0; W.zycie[j] = 5; W.bron[j] = indeksBroni(bronId); W.rodzaj[j] = 0; W.strzelec[j] = -1; W.mocObj[j] = -1; W.serial[j] = W.nastSerial++; W.rak[j] = -1; W.stronaP[j] = 0; W.az[j] = 0;
};

test('duża bryła: Atlas przy 300 m/s traci prędkość i płyty, a lód pęka dopiero po ciężkiej pracy uderzenia', BEZ, async () => {
  const P = saturn(), q = bryly(P, 1, 1.78).find((x) => x.r > 50 && x.r < 65), { sc, b, pi } = await scena({ sam: [q.klucz], P });
  przed(sc, q, 300);
  let styk = 0, wKroku = -1;
  for (let i = 0; i < 300; i++) {
    sc.krok();
    for (const z of pi.zdarzenia) { assert.equal(`${z.ip}:${z.k},${z.i},${z.j},${z.m}`, q.klucz); if (z.rodzaj === 'styk') styk++; else if (z.rodzaj === 'rozbicie') wKroku = i; }
  }
  assert.ok(styk > 5 && wKroku > 20, `styki ${styk}, rozbicie w kroku ${wKroku}`);
  assert.ok(b.vel.x < 260 && b.vel.x > 50, `prędkość ${b.vel.x.toFixed(0)}`);
  assert.ok(sc.gracz.stan.licz.oderwane > 10 && sc.gracz.zerwLicz > 5 && !sc.gracz.zniszczony);
  assert.ok(pi.zbite.has(q.klucz) && sc.gracz.ostatniStyk > 0);
  // powolne oparcie się o bryłę jej nie kruszy
  const w = await scena({ sam: [q.klucz], P });
  przed(w.sc, q, 40);
  for (let i = 0; i < 240; i++) w.sc.krok();
  assert.ok(w.pi.licz.styki > 0 && w.pi.zbite.size === 0);
});

test('mała bryła: rana rośnie z rozmiarem, bryła zawsze się rozbija; żywa tarcza ją zatrzymuje', BEZ, async () => {
  const P = saturn(), mala = bryly(P, 3, 1.78).find((x) => x.r > 8 && x.r < 11), srednia = bryly(P, 2, 1.78).find((x) => x.r > 34);
  const wynik = async (q, v, tarcze = false) => {
    const { sc, pi } = await scena({ sam: [q.klucz], P });
    if (tarcze) { sc.ustawTarcze(true); sc.gracz.ustawPoze(...sc3(P, 1.5, 5e5), 0); for (let i = 0; i < 90; i++) sc.krok(); }
    const przedtem = sc.gracz.stan.licz.oderwane;
    przed(sc, q, v, tarcze ? 200 : 20);
    for (let i = 0; i < 90 && !pi.zbite.size; i++) sc.krok();
    assert.deepEqual([...pi.zbite], [q.klucz], `r ${q.r.toFixed(0)}, ${v} m/s`);
    const z = pi.zdarzenia[0];
    assert.ok(z.rodzaj === 'rozbicie' && Math.abs(Math.hypot(z.nx, z.ny, z.nz) - 1) < 1e-6 && Math.hypot(z.cx - q.p[0], z.cy - q.p[1], z.cz - q.p[2]) < 0.1);
    for (let i = 0; i < 30; i++) sc.krok();
    return { plyty: sc.gracz.stan.licz.oderwane - przedtem, belki: sc.gracz.zerwLicz, v: sc.gracz.model.bodies[0].vel.x, tarcza: pi.licz.tarcza, zyje: !sc.gracz.zniszczony };
  };
  const a = await wynik(mala, 300), b = await wynik(srednia, 400), t = await wynik(mala, 300, true);
  assert.ok(a.plyty <= 3 && a.v > 280, JSON.stringify(a));
  assert.ok(b.plyty >= 2 && b.plyty > a.plyty && b.zyje && b.v > 300, JSON.stringify(b));
  assert.ok(t.tarcza === 1 && t.plyty === 0, JSON.stringify(t));
});

test('przerwa Cassiniego jest pusta, pierścień B gęsty; gracz w skoku przechodzi przez bryły', BEZ, async () => {
  const lot = async (r, duch = false) => {
    const { sc, P, b, pi } = await scena();
    const p = sc3(P, r), e = P.e2;
    if (duch) sc.naped = { przeszkody: [], wyj: { duch: true }, resetuj() {}, krok() { return { kinematyka: false, stery: null, kat: 0, duch: true }; }, migawka: () => null };
    sc.gracz.ustawPoze(...p, Math.atan2(e[1], e[0]), e[0] * 600, e[1] * 600, 0);
    for (let i = 0; i < 90; i++) sc.krok();
    return { zbite: pi.zbite.size, styki: pi.licz.styki, v: Math.hypot(b.vel.x, b.vel.y) };
  };
  // szczelina Huygensa przy zewnętrznym brzegu B: 117 680 km, szeroka na 330
  const pusto = await lot(117680 / 60268), gesto = await lot(1.78), skok = await lot(1.78, true);
  assert.deepEqual([pusto.zbite, pusto.styki], [0, 0]);
  assert.ok(gesto.zbite > 5, `rozbite w B: ${gesto.zbite}`);
  assert.deepEqual([skok.zbite, skok.styki], [0, 0]);
});

test('pocisk i wiązka: pierwsza bryła na torze zatrzymuje ogień i pęka po wyczerpaniu wytrzymałości', BEZ, async () => {
  const P = saturn(), q = bryly(P, 2, 1.78).find((x) => x.r > 38), { sc, pi } = await scena({ sam: [q.klucz], P });
  sc.gracz.ustawPoze(...sc3(P, 1.78, 5e5), 0);
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  const strzalow = Math.ceil(BRYLA.hp * q.r * q.r / bronOkretu('special_yamato_cannon').obrazenia);
  assert.ok(strzalow >= 2 && strzalow <= 8, `r ${q.r.toFixed(0)}: ${strzalow} strzałów`);
  for (let s = 1; s <= strzalow; s++) {
    pocisk(sc, [q.p[0] - q.r - 60, q.p[1], q.p[2]], [6000, 0, 0]);
    sc.krok();
    assert.equal(sc.walka.n, 0, 'pocisk zatrzymany');
    const z = pi.zdarzenia[0], T = sc.walka.trafienia;
    assert.equal(z.rodzaj, s < strzalow ? 'trafienie' : 'rozbicie');
    assert.ok(Math.abs(z.x - (q.p[0] - q.r)) < 0.5 && z.nx < -0.99);
    assert.ok(sc.walka.nTrafien === 1 && Math.abs(T[0] - z.x) < 1e-9 && T[10] === -1);
  }
  pocisk(sc, [q.p[0] - q.r - 60, q.p[1], q.p[2]], [6000, 0, 0]);
  sc.krok();
  assert.ok(sc.walka.n === 1 && pi.zdarzenia.length === 0, 'rozbitej bryły już nie ma');
  // odcinek na 50 km przez całą warstwę (jak wiązka): bryła 20 km dalej
  const daleka = bryly(P, 0, 1.78)[0], w = await scena({ sam: [daleka.klucz], P }), W = w.sc.walka;
  w.sc.gracz.ustawPoze(...sc3(P, 1.78, 5e5), 0); w.sc.krok();
  W.bron[0] = indeksBroni('laser_pd_mk1'); W.strzelec[0] = -1; W.rodzaj[0] = 2; W.rak[0] = -1; W.stronaP[0] = 0;
  const d = [P.n[0] * 0.6 + P.e1[0] * 0.8, P.n[1] * 0.6 + P.e1[1] * 0.8, P.n[2] * 0.6 + P.e1[2] * 0.8], a = daleka.p.map((v, o) => v - d[o] * 20000);
  assert.ok(W._zderzenie(0, ...a, ...a.map((v, o) => v + d[o] * 50000)));
  assert.ok(Math.abs(Math.hypot(...a.map((v, o) => W._pkt[o] - v)) - (20000 - daleka.r)) < 1);
});

test('rozbite nie wracają, reset je przywraca, a lustro dostaje każde zdarzenie dokładnie raz', BEZ, async () => {
  const { sc, P, pi } = await scena(), lustro = await scenaAi('atlas', [], { lustro: true });
  ustawPierscienie(lustro, [structuredClone(P)]);
  const p = sc3(P, 1.78), v = P.e2.map((e) => e * 600);
  const leci = () => sc.gracz.ustawPoze(...p, Math.atan2(v[1], v[0]), ...v);
  const odebrane = [];
  const krok = () => {
    sc.krok();
    zastosujKrok(lustro, structuredClone(zbierzKrok(sc, 0))); odebrane.push(...lustro.pierscienie.zdarzenia);
    // wynik rozkazu między krokami niesie te same zdarzenia drugi raz
    zastosujKrok(lustro, structuredClone(zbierzKrok(sc, 0, false))); odebrane.push(...lustro.pierscienie.zdarzenia);
  };
  leci();
  for (let i = 0; i < 80; i++) krok();
  const tor = [...pi.zbite];
  assert.ok(tor.length > 5);
  assert.deepEqual([...lustro.pierscienie.zbite], tor);
  assert.equal(new Set(odebrane.map((z) => z.nr)).size, odebrane.length);
  assert.deepEqual(odebrane.filter((z) => z.rodzaj === 'rozbicie').map((z) => `${z.ip}:${z.k},${z.i},${z.j},${z.m}`), tor);
  // pamięć komórek wymieniona, ale lista rozbitych obowiązuje: drugi przelot tym samym torem ich nie znajduje
  pi._kom.wyczysc();
  const wersja = pi.wersja;
  assert.equal(wersja, tor.length);
  for (const c of tor) { const [k, i, j, m] = c.slice(2).split(',').map(Number), kom = pi._kom.daj(0, k, i, j); for (let q = 0; q < kom.n; q++) if (kom.m[q] === m) assert.equal(kom.d[q * 4 + 3], 0); }
  sc.reset({}); lustro.reset({});
  assert.ok(sc.pierscienie === pi && pi.zbite.size === 0 && lustro.pierscienie.zbite.size === 0 && pi.wersja > wersja);
  leci();
  for (let i = 0; i < 40; i++) krok();
  assert.ok(pi.zbite.size > 0 && [...pi.zbite].some((k) => tor.includes(k)), 'po resecie bryły stoją od nowa');
  assert.deepEqual([...lustro.pierscienie.zbite], [...pi.zbite]);
});

test('granica wysokości: przy planecie z pierścieniami jej nie ma, dalej i bez pierścieni działa jak dotąd', BEZ, async () => {
  const wznos = async (pier, r) => {
    const sc = await scenaAi('atlas', []), P = saturn(), b = sc.gracz.model.bodies[0];
    if (pier) ustawPierscienie(sc, [P]); else assert.equal(sc.pierscienie, null);
    sc.gracz.ustawPoze(r * P.dokad, 0, 900, 0, 0, 0, 280);
    sc.wejscie.gora = true;
    for (let i = 0; i < 120; i++) sc.krok();
    return b.pos.z - sc.zStartu;
  };
  assert.ok(await wznos(true, 1.2) > LOT_3D.granicaZ + 250);
  assert.ok(await wznos(true, 1.4) < LOT_3D.granicaZ + 6);
  assert.ok(await wznos(false, 1.2) < LOT_3D.granicaZ + 6);
});

/** Duży układ z pierścieniami Saturna (pole planety ustawia w grze `duzyUklad.js`). */
function uklad(seed) {
  const uk = zbudujDuzyUklad(seed), p = uk.planets.find((q) => q.id === 'saturn'), bez = kuleFizyki({ ...uk, planets: uk.planets.map((q) => (q === p ? { ...p, pierscienie: null } : q)) }, { X: 1e6, Y: -2e6 });
  p.pierscienie = pierscienieSwiata('saturn', p.x, p.y, p.ladowanie.R, uk.SUN.x, uk.SUN.y);
  const osie = { X: 1e6, Y: -2e6 }, kule = kuleFizyki(uk, osie);
  return { uk, kule, bez, pas: pasFizyki(uk, osie), k: kule.find((q) => q.id === 'saturn') };
}
const wDysku = (k, p) => { const [u, v, h] = doDysku({ ...k.dysk, x: k.x, y: k.y }, p.x, p.y, p.z, [0, 0, 0]); return { r: Math.hypot(u, v), h }; };
const wWarstwie = (k, p, zapas) => { const { r, h } = wDysku(k, p); return Math.abs(h) < k.dysk.pol + zapas && r > k.dysk.od && r < k.dysk.dokad; };

test('trasy: dysk Saturna omijany z daleka, a koniec i punkty pośrednie co najmniej 10 km od warstwy', () => {
  let ziarno = 11;
  const los = () => { ziarno = (Math.imul(ziarno, 1664525) + 1013904223) >>> 0; return ziarno / 4294967296; };
  for (const seed of [1, 7, 424242]) {
    const { kule, k, bez } = uklad(seed), D = k.dysk;
    assert.ok(Math.abs(D.x - k.x) < 1e-6 && Math.abs(D.y - k.y) < 1e-6);
    const los3 = (r0, r1) => { const z = 2 * los() - 1, f = los() * 7, r = r0 + (r1 - r0) * los(), c = Math.sqrt(1 - z * z); return { x: k.x + Math.cos(f) * c * r, y: k.y + Math.sin(f) * c * r, z: z * r }; };
    for (let i = 0; i < 900; i++) {
      const rodzaj = i % 5, zewn = () => { for (;;) { const p = los3(D.dokad * 1.01, D.dokad * 5); if (kule.every((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z) > q.rOmin)) return p; } };
      let a = rodzaj < 3 ? zewn() : los3(k.rOmin, D.dokad), b;
      if (rodzaj === 1) a = { ...a, z: 0 };
      if (rodzaj === 4) { const p = zDysku({ ...D }, D.od + (D.dokad - D.od) * los(), 0, (los() - 0.5) * 2 * D.pol, [0, 0, 0]); a = { x: p[0], y: p[1], z: p[2] }; }   // start w środku dysku
      if (rodzaj < 2) b = punktPrzyCiele(k, a); else if (rodzaj === 2 || i % 2) b = zewn(); else b = pozaWarstwa({ ...los3(k.rOmin, D.dokad), nazwa: 'x' }, kule);
      const t = trasaPodrozy(a, b, kule), opis = `ziarno ${seed}, trasa ${i}`;
      assert.ok(t.length <= 8 && Math.hypot(t.at(-1).x - b.x, t.at(-1).y - b.y, t.at(-1).z - b.z) < 1e-6, opis);
      assert.ok(wolnaOdDysku(a, t, k), `${opis}: przez dysk`);
      assert.ok(trasaWolna(a, t, kule), `${opis}: przez kulę`);
      for (const q of t) assert.ok(!wWarstwie(k, q, 10000), `${opis}: punkt w warstwie`);
      if (rodzaj < 2) { const q = wDysku(k, b), L = D.L, s = Math.sign(L[0] * D.n[0] + L[1] * D.n[1]); const R3 = Math.hypot(b.x - k.x, b.y - k.y, b.z), dzien = ((b.x - k.x) * L[0] + (b.y - k.y) * L[1]) / R3;
        // tuż nad granicą powietrza, w dzień, na półkuli po oświetlonej stronie dysku
        assert.ok(R3 > k.rOmin && R3 < k.R + 160000 && q.h * s > 0.3 * k.R && dzien > 0.35, opis); }
      // bez pierścieni ta sama trasa co przed zmianą
      if (rodzaj === 2) assert.deepEqual(trasaPodrozy(a, b, bez), planujTrase(a, b, kuleTrasy(bez, a, b)));
    }
    // cel w samym dysku (księżyc, wrak, okręt) wychodzi nad niego
    const cel = zDysku({ ...D }, 1.8 * k.R, 0, 200, [0, 0, 0]);
    assert.ok(Math.abs(wDysku(k, pozaWarstwa({ x: cel[0], y: cel[1], z: cel[2] }, kule)).h) > D.pol + DYSK.zapas);
  }
});

test('TRAVEL TO Saturn z ciał układu kończy się nad chmurami w dzień i nie przecina dysku', () => {
  const { uk, kule, pas, k } = uklad(20261213), D = k.dysk;
  for (const [skad, dokad] of [['earth', 'saturn'], ['uranus', 'saturn'], ['neptune', 'saturn'], ['saturn', 'jupiter']]) {
    const A = kule.find((q) => q.id === skad), start = punktPrzyCiele(A, kule.find((q) => q.id === dokad)), S = utworzSym(kule, { ...start, yaw: 1 }, pas);
    S.n.ustawSkale(uk.skalaOrbit); S.n.ustawCel({ id: dokad }); S.n.lec();
    let t = 0;
    do { S.krok(); t += DT; assert.ok(!wWarstwie(k, S.st, 5000)); } while (t < 150 && (S.n.podroz || t < 0.1));
    assert.ok(S.n.ostatniaPodroz?.blad < NAPED.przylot, `${skad} → ${dokad}: ${S.n.podroz?.etap}`);
    if (dokad !== 'saturn') continue;
    const s = S.st, r = [s.x - k.x, s.y - k.y, s.z], os = r[0] * D.L[0] + r[1] * D.L[1];
    assert.ok(os > 0 || Math.sqrt(r[0] ** 2 + r[1] ** 2 + r[2] ** 2 - os * os) > k.R, 'poza cieniem planety');
    const nad = odlegloscCelu({ id: 'saturn' }, kule, pas, s.x, s.y, s.z);
    assert.ok(nad > 135000 && nad < 160000, `nad 1 barem ${nad}`);
  }
});

test('skok kursem i ręczny hipercruise nie kończą się w warstwie brył', () => {
  const { kule, k } = uklad(3), D = k.dysk, n = D.n, e = D.e1, ku = Math.atan2(-n[1], -n[0]);
  const miejsce = (r, h) => { const p = zDysku({ ...D }, r * k.R, 0, h, [0, 0, 0]); return { x: p[0], y: p[1], z: p[2] }; };
  // z góry pionowo w dysk: promień kończy się przed warstwą, w przerwie między pyłem a planetą jest wolny
  const o = miejsce(1.8, 100000), r = promienDoKuli(o.x, o.y, o.z, -n[0], -n[1], -n[2], [k]);
  assert.ok(r.dysk && Math.abs(r.t - (100000 - D.pol - DYSK.kurs)) < 1);
  const w = miejsce(1.17, 100000);
  assert.equal(promienDoKuli(w.x, w.y, w.z, -n[0], -n[1], -n[2], [k]).dysk, false);
  // w środku warstwy: wzdłuż dysku zablokowany, w górę wolny z najmniejszą długością
  const s = miejsce(1.8, 0);
  assert.equal(promienDoKuli(s.x, s.y, s.z, e[0], e[1], e[2], [k]).t, 0);
  const g = promienDoKuli(s.x, s.y, s.z, n[0], n[1], n[2], [k]);
  assert.ok(g.t === Infinity && Math.abs(g.wyjscie - (D.pol + DYSK.kurs)) < 1);
  const lot = (start, kat, rozkaz) => {
    const S = utworzSym([k], { ...start, yaw: ku, kat });
    S.n[rozkaz]();
    let ile = 0;
    for (let i = 0; i < 60 * 60; i++) {
      S.krok();
      const zajety = S.n.zajety();
      if (zajety) { ile++; S.st.kat = kat; }
      if (ile && !zajety && !S.n.warp.slide) break;
    }
    return { S, ile };
  };
  for (const h of [60000, 150000, 390000]) for (const rozkaz of ['przelaczWarp', 'przelaczHiper']) {
    const { S, ile } = lot(miejsce(1.8, h), -1.0, rozkaz), q = wDysku(k, S.st);
    assert.ok(ile > 10, `${rozkaz} z ${h} m: ${S.n.komunikat?.tekst}`);
    assert.ok(q.h > D.pol, `${rozkaz} z ${h} m kończy się ${q.h.toFixed(0)} m nad płaszczyzną`);
  }
});

test('zderzenia bez trafień i pociski w pierścieniu nie alokują w stanie ustalonym', BEZ, async () => {
  const { sc, P, pi } = await scena(), p = sc3(P, 1.78);
  sc.gracz.ustawPoze(...p, 0);
  for (let i = 0; i < 60; i++) sc.krok();
  // bryły wokół okrętu zostają, a te, które go dotykają, już się rozbiły; duże odsunięte, bo styk idzie przez silnik belek
  const C = pi._kom;
  for (let k = 0; k < 2; k++) for (const c of C.miejsca) if (c && c.k === k) c.d.fill(0);
  const S = pi.seg, W = sc.walka;
  const okret = () => pi.krok(sc, null), strzal = (i) => { const d = (i % 40) * 50; S[0] = p[0] + d; S[1] = p[1] + 3000; S[2] = p[2]; S[3] = S[0] + 50; S[4] = S[1]; S[5] = S[2]; if (pi.odcinek(W, 0, 1, null)) pi._ranne.length = 0; };
  for (let i = 0; i < 3000; i++) { okret(); strzal(i); }
  const komorek = C.licz.policzone, naKrok = async (f, n, prog) => { const a = await untilSteady(() => allocatedBytes(f, n) / n, (v) => v < prog, { warm: () => { for (let i = 0; i < 2000; i++) f(i); } }); assert.ok(a < prog, `${a.toFixed(0)} B`); };
  await naKrok(okret, 400, 600);
  await naKrok(strzal, 4000, 400);
  assert.equal(C.licz.policzone, komorek, 'komórki z pamięci');
  // długi lot nie powiększa pamięci
  for (let i = 0; i < 3000; i++) { C.pudlo.set([i * 700, i * 700 + 10, 2e7, 2e7 + 10, 0, 10]); C.zbierz(0, 3); }
  assert.ok(C.miejsca.length === 512 && C.licz.policzone > komorek + 2000);
});

test('pusta lista wyłącza pierścienie, a pamięć rozbitych ma stały limit po obu stronach', () => {
  const sc = { pierscienie: null };
  assert.equal(ustawPierscienie(sc, [saturn()]), true);
  assert.equal(ustawPierscienie(sc, []), false);
  assert.equal(sc.pierscienie, null);
  const L = new Pierscienie([saturn()]);
  for (let i = 0; i < BRYLA.pamiec + 50; i++) L._dopisz(`0:3,${i},0,0`);
  assert.ok(L.zbite.size === BRYLA.pamiec && !L.zbite.has('0:3,49,0,0') && L.zbite.has('0:3,50,0,0'));
});

test('„Pierścienie Saturna” to osobny cel: 600 km nad oświetloną stroną dysku, poza cieniem; mają go tylko gęste pierścienie', () => {
  const uk = zbudujDuzyUklad(5), osie = utworzUkladFizyki(1e6, -2e6), cele = celePodrozy(uk, osie).filter((c) => c.id.startsWith('pierscienie:'));
  assert.deepEqual(cele.map((c) => c.id), ['pierscienie:saturn']);
  const k = kuleFizyki(uk, osie).find((q) => q.id === 'saturn'), D = k.dysk, q = wDysku(k, cele[0].punkt), s = Math.sign(D.L[0] * D.n[0] + D.L[1] * D.n[1]);
  assert.ok(Math.abs(q.h * s - DYSK.widokH) < 1 && Math.abs(q.r / k.R - DYSK.widokR) < 1e-6);
  const p = cele[0].punkt;
  assert.ok(odlegloscCelu(cele[0], [k], null, p.x, p.y, p.z) < 1e-6);
});

test('Neptun: pierścienie z samego pyłu nie mają brył ani wpływu na trasę, a łuki leżą tylko w pierścieniu Adamsa', () => {
  const w = PIERSCIENIE.neptune, p = zbudujProfil(w);
  assert.ok(p.bryly.every((b) => b === 0) && Math.max(...p.krycie) > 0.2);
  for (const km of [41900, 53200, 62932]) assert.ok(krycieW(p, km / w.promienKm) > 2 * krycieW(p, (km + 700) / w.promienKm), `pierścień ${km}`);
  assert.ok(w.lukiPas[0] < 62932 && w.lukiPas[1] > 62932 && w.luki.length === 5);
  const uk = zbudujDuzyUklad(7), kule = kuleFizyki(uk, { X: 0, Y: 0 }), N = kule.find((k) => k.id === 'neptune'), Z = kule.find((k) => k.id === 'earth');
  assert.ok(uk.planets.find((q) => q.id === 'neptune').pierscienie && !N.dysk && kule.find((k) => k.id === 'uranus').dysk);
  const q = punktPrzyCiele(N, Z);
  assert.ok(Math.hypot(q.x - N.x, q.y - N.y, q.z - N.z) - N.R < 200000);
});
