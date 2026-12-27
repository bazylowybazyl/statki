// NOWA GRA — KROK 2 (lot od planety do planety): czyste części napędu (`src/okrety-szkielet/naped/`, `src/gra/naped/kule.js`).
// Omijanie kul (trasa nie wchodzi w żadną kulę dla losowych par ciał, wiele ziaren układu), automat skoku (ładowanie,
// kop, rampa), wyjście z pędem (ślizg modelem lotu), tabela napędów, TRAVEL TO na prawdziwym modelu lotu `lot.js`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { zbudujUklad, miejsceStartu, SKALA_UKLADU_DOMYSLNA } from '../src/gra/mapaUkladu.js';
import { utworzUklad } from '../src/gra/uklad.js';
import { kuleFizyki, pasFizyki, punktPasa, polePasa, celePodrozy } from '../src/gra/naped/kule.js';
import { planujTrase, punktPrzyCiele, odcinekWolny, trasaWolna, promienDoKuli, tNajblizszy } from '../src/okrety-szkielet/naped/trasa.js';
import { NapedGracza, drogaPoWyjsciu, NAPED } from '../src/okrety-szkielet/naped/automat.js';
import { WARP_DRIVES, HYPERCRUISE_ENGINES, playerHullDrives } from '../src/data/driveModes.js';
import { WARP_EXIT_MOMENTUM } from '../src/game/warpDrive.js';
import { AKCJE_NAPEDU } from '../src/gra/naped/akcje.js';
import { AKCJE_GRY } from '../src/gra/akcje.js';
import { utworzSym, modelLotu, DT } from './helpers/napedSym.mjs';

/** Układ ze ziarnem i początek fizyki przy starcie (jak `start.js`); skala jak gra — ×10 (decyzja użytkownika 2026-12-14). */
function swiat(ziarno, orbity = SKALA_UKLADU_DOMYSLNA) {
  const uk = zbudujUklad(ziarno, { orbity });
  const s = miejsceStartu(uk, 2400);
  const u = utworzUklad(s.x, -s.y);
  return { uk, u, kule: kuleFizyki(uk, u), pas: pasFizyki(uk, u) };
}

function prng(seed) {
  let a = seed | 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Najmniejszy zapas trasy (a + punkty) od promienia omijania kul (> 0 — poza kulami), próbkowany po odcinkach. */
function zapasTrasy(a, punkty, kule) {
  let min = Infinity, p = a;
  for (const q of punkty) {
    for (const k of kule) {
      const t = tNajblizszy(p.x, p.y, p.z || 0, q.x, q.y, q.z || 0, k.x, k.y, 0);
      const x = p.x + (q.x - p.x) * t - k.x, y = p.y + (q.y - p.y) * t - k.y;
      const d = Math.sqrt(x * x + y * y) - k.rOmin;
      if (d < min) min = d;
    }
    p = q;
  }
  return min;
}

test('kule: Słońce i planety w układzie fizyki, promień omijania obejmuje atmosferę i płytę ringu', () => {
  const { kule, pas } = swiat(20261213);
  assert.equal(kule[0].id, 'sun');
  for (const k of kule) {
    assert.ok(k.rOmin > k.R + k.atm, `${k.id}: rOmin ponad atmosferę`);
    if (k.ring > 0) assert.ok(k.rOmin > k.ring, `${k.id}: rOmin ponad płytę ringu`);
  }
  const z = kule.find((k) => k.id === 'earth');
  assert.ok(z.ring > z.R, 'Ziemia ma ring szerszy niż kula');
  // start (początek fizyki) leży poza kulą i płytą ringu Ziemi
  const d0 = Math.hypot(z.x, z.y);
  assert.ok(d0 > z.R + z.atm && d0 > z.ring, 'start poza kulą i ringiem');
  assert.ok(pas.r1 > pas.r0 && pas.r0 > 0);
  const q = punktPasa(pas, 0, 0), dq = Math.hypot(q.x - pas.x, q.y - pas.y);
  assert.ok(Math.abs(dq - pas.rSr) < 1e-6, 'punkt pasa na środku szerokości');
  // gęste pole: najbliższy szczyt pól (układ gry → fizyka), bez szczytów — środek szerokości
  const { u } = swiat(20261213);
  const szczyty = [{ x: u.X + 1000, y: -(u.Y + 2000) }, { x: u.X + 500000, y: -u.Y }];
  const p = polePasa(pas, szczyty, u, 0, 0);
  assert.ok(Math.abs(p.x - 1000) < 1e-6 && Math.abs(p.y - 2000) < 1e-6, `szczyt ${p.x}, ${p.y}`);
  assert.deepEqual(polePasa(pas, [], u, 0, 0), punktPasa(pas, 0, 0));
});

test('trasa: dla losowych par ciał (5 ziaren × 80 par w skali gry + 1 ziarno w ×1) żaden odcinek nie wchodzi w kulę ani płytę ringu', () => {
  let n = 0, maxPkt = 0;
  // ×1 zostaje w przełączniku „Skala układu” — jedno ziarno w ×1
  for (const [ziarno, skala] of [[20261213], [7], [1234567], [99], [424242], [20261213, 1]]) {
    const { kule } = swiat(ziarno, skala);
    const los = prng(ziarno);
    for (let i = 0; i < 80; i++) {
      const A = kule[(los() * kule.length) | 0], B = kule[(los() * kule.length) | 0];
      if (A === B) continue;
      // start przy ciele A (losowa strona), cel — punkt dolotu przy ciele B od strony startu
      const ang = los() * Math.PI * 2;
      const a = { x: A.x + Math.cos(ang) * (A.rOmin + 500 + los() * 20000), y: A.y + Math.sin(ang) * (A.rOmin + 500 + los() * 20000), z: 0 };
      const b = punktPrzyCiele(B, a);
      assert.ok(Math.hypot(b.x - B.x, b.y - B.y) > B.rOmin, 'punkt dolotu poza strefą omijania');
      const tr = planujTrase(a, b, kule);
      assert.equal(tr[tr.length - 1], tr[tr.length - 1]);
      assert.ok(Math.hypot(tr[tr.length - 1].x - b.x, tr[tr.length - 1].y - b.y) < 1e-6, 'ostatni punkt = cel');
      assert.ok(trasaWolna(a, tr, kule), `ziarno ${ziarno}: ${A.id} → ${B.id} przecina kulę`);
      assert.ok(zapasTrasy(a, tr, kule) > -1e-6, `ziarno ${ziarno}: ${A.id} → ${B.id} zapas ${zapasTrasy(a, tr, kule)}`);
      maxPkt = Math.max(maxPkt, tr.length);
      n++;
    }
  }
  assert.ok(n >= 360, `par: ${n}`);
  assert.ok(maxPkt <= 12, `najwięcej punktów trasy ${maxPkt}`);
});

test('trasa: odcinek przez środek Słońca dostaje objazd, prosty odcinek obok — bez punktów', () => {
  const kule = [{ id: 'sun', x: 0, y: 0, R: 200000, rOmin: 220000 }];
  const a = { x: -1e6, y: 0, z: 0 }, b = { x: 1e6, y: 0, z: 0 };
  assert.equal(odcinekWolny(a, b, kule), false);
  const tr = planujTrase(a, b, kule);
  assert.ok(tr.length >= 2 && trasaWolna(a, tr, kule));
  const c = { x: 1e6, y: 300000, z: 0 }, d = { x: -1e6, y: 300000, z: 0 };
  assert.deepEqual(planujTrase(c, d, kule), [d]);
  // promień do kuli: odległość do brzegu strefy
  const r = promienDoKuli(-1e6, 0, 0, 1, 0, 0, kule);
  assert.ok(Math.abs(r.t - (1e6 - 220000)) < 1e-6 && r.kula === kule[0]);
});

test('tabela napędów: Atlas — warp Mk II 175 tys. j/s, hipercruise Mk I 20 tys. j/s; wyjście z pędem k × limit bojowy', () => {
  const model = modelLotu();
  const lot = model.utworzLotSym();
  const n = new NapedGracza({ spec: lot.spec, dlugosc: 1980, kadlub: 'atlas', model });
  const d = playerHullDrives('atlas', lot.spec.flightClass);
  assert.equal(n.warpDriveId, d.warp);
  assert.equal(n.warpSpeed, WARP_DRIVES[d.warp].speed);
  assert.equal(n.hc.vmax, HYPERCRUISE_ENGINES[d.hypercruise].vmax);
  assert.equal(n.vWyjscia, WARP_EXIT_MOMENTUM.k * lot.spec.maxSpeed);
  // droga po wyjściu: ślizg modelem lotu do limitu bojowego, potem hamulec do zatrzymania
  const p = drogaPoWyjsciu(n.vWyjscia, model);
  assert.ok(p.slizg > 1000 && p.droga > p.slizg && p.czas > p.czasSlizgu);
});

test('akcje napędu: klawisze bez kolizji z resztą gry (warp CapsLock / 9, hipercruise O, cel N / B, Enter)', () => {
  const kody = new Map();
  for (const a of AKCJE_GRY) for (const k of a.klawisze) { assert.ok(!kody.has(k), `${k}: ${kody.get(k)} i ${a.id}`); kody.set(k, a.id); }
  const w = AKCJE_NAPEDU.find((a) => a.id === 'naped.warp');
  assert.ok(w.klawisze.includes('CapsLock') && w.klawisze.includes('Digit9'));
  assert.ok(AKCJE_NAPEDU.find((a) => a.id === 'naped.hiper').klawisze.includes('KeyO'));
  const cele = celePodrozy(zbudujUklad());
  assert.ok(cele.some((c) => c.id === 'pas') && cele.some((c) => c.id === 'mars') && cele.some((c) => c.id === 'jupiter'));
  assert.ok(cele.findIndex((c) => c.id === 'pas') === cele.findIndex((c) => c.id === 'mars') + 1, 'pas za Marsem');
});

/** TRAVEL TO na mini-symulacji (model lotu gry); zwraca przebieg i log. */
function podroz(S, cel, limit = 240) {
  S.n.ustawCel(cel); S.n.lec();
  let t = 0;
  const przebieg = [];
  let poRampie = null;
  while (t < limit) {
    S.krok(); t += DT;
    const w = S.n.warp, v = Math.hypot(S.st.vx, S.st.vy);
    przebieg.push({ t, v, etap: S.n.podroz?.etap || null, warp: w.state, rampa: !!(w.exitRamp && w.exitRamp.active), slizg: w.slide });
    if (w.exitRamp && !w.exitRamp.active && poRampie === null) poRampie = { t, v };
    if (!S.n.podroz && t > 0.1) break;
  }
  return { t, przebieg, poRampie };
}

test('automat: TRAVEL TO Ziemia → Mars — trasa omija Ziemię, skok, wyjście z pędem, przylot przy punkcie, bez wlotu w kulę', () => {
  const { kule } = swiat(20261213);
  const S = utworzSym(kule, { x: 0, y: 0, yaw: Math.PI / 2 });
  S.n.ustawSkale(SKALA_UKLADU_DOMYSLNA);   // jak gra (rozkaz `kule` z `skala`)
  const { t, przebieg, poRampie } = podroz(S, { id: 'mars' });
  const o = S.n.ostatniaPodroz;
  assert.ok(o && o.cel === 'Mars', 'przylot');
  assert.ok(t < 120, `czas podróży ${t.toFixed(1)} s`);
  assert.ok(o.blad < NAPED.przylot * 1.5, `błąd dolotu ${o.blad}`);
  assert.ok(o.skoki >= 1, 'co najmniej jeden skok');
  // okręt nigdy w kuli ani w płycie ringu (zapas do promienia omijania — trajektoria z modelu lotu, nie tylko trasa)
  assert.ok(S.log.minOdKul > 0, `najbliżej powierzchni: ${S.log.minOdKul} (${S.log.kulaMin})`);
  assert.ok(S.log.minOdBryly > 0, `najbliżej atmosfery / płyty ringu: ${S.log.minOdBryly} (${S.log.brylaMin})`);
  // wyjście z pędem: po rampie prędkość = k × limit bojowy, potem ślizg do limitu i hamowanie
  assert.ok(poRampie, 'rampa wyjścia się skończyła');
  assert.ok(Math.abs(poRampie.v - S.n.vWyjscia) < 30, `prędkość po rampie ${poRampie.v} ≈ ${S.n.vWyjscia}`);
  const iR = przebieg.findIndex((p) => p.t === poRampie.t);
  const slizg = przebieg.slice(iR).filter((p) => p.etap === 'slizg');
  assert.ok(slizg.length > 30, 'ślizg trwa');
  assert.ok(slizg[slizg.length - 1].v < slizg[0].v, 'ślizg zwalnia');
  // prędkość skoku: dziesiątki tysięcy j/s
  assert.ok(S.log.maxV > 50000, `v max ${S.log.maxV}`);
});

test('automat: ładowanie 0,8 s dociąga dziób do kursu, w skoku kurs stoi, okręt jest duchem', () => {
  const S = utworzSym([], { x: 0, y: 0, yaw: 0 });
  // cel 200 tys. j. na północ: obrót autopilotem do stożka, ładowanie dociąga resztę
  S.n.ustawCel({ x: 0, y: 200000, z: 0, nazwa: 'punkt' }); S.n.lec();
  S.krok();
  let t = DT, tLad = null, tKop = null, yawKop = null, duch = false, kursy = new Set();
  while (t < 60 && S.n.podroz) {
    const o = S.krok(); t += DT;
    if (S.n.warp.state === 'charging' && tLad === null) tLad = t;
    if (S.n.warp.state === 'active' && tKop === null) { tKop = t; yawKop = S.st.yaw; }
    if (S.n.warp.state === 'active') { duch = duch || o.duch; kursy.add(Math.round(S.st.yaw * 1e4)); }
  }
  assert.ok(tLad !== null && tKop !== null, 'ładowanie i kop');
  assert.ok(Math.abs(tKop - tLad - 0.8) < 0.05, `ładowanie ${(tKop - tLad).toFixed(3)} s`);
  assert.ok(Math.abs(yawKop - Math.PI / 2) < 0.5 * Math.PI / 180, `kurs przy kopie ${(yawKop * 180 / Math.PI).toFixed(2)}°`);
  assert.ok(kursy.size <= 2, 'w skoku bez skrętu');
  assert.ok(duch, 'skok = duch (bez zderzeń)');
  const o = S.n.ostatniaPodroz;
  assert.ok(o && Math.hypot(S.st.x - 0, S.st.y - 200000) < NAPED.przylot * 1.5, `koniec ${S.st.x.toFixed(0)}, ${S.st.y.toFixed(0)}`);
});

test('automat: skok kursem kończy się przed kulą na kursie; za blisko — odmowa', () => {
  const kule = [{ id: 'p', nazwa: 'Planeta', x: 0, y: 300000, R: 30000, rOmin: 34000 }];
  const S = utworzSym(kule, { x: 0, y: 0, yaw: Math.PI / 2 });
  S.n.przelaczWarp();
  // po rampie i ślizgu okręt leci dalej limitem bojowym (skok kursem bez hamulca — stery gracza): koniec ślizgu
  let t = 0, poRampie = false;
  while (t < 40) { S.krok(); t += DT; const r = S.n.warp.exitRamp; if (r && !r.active) poRampie = true; if (poRampie && !S.n.warp.slide) break; }
  assert.ok(S.n.licz.skoki === 1, 'skok');
  assert.ok(S.st.y < 300000 - 34000, `koniec przed kulą: y ${S.st.y.toFixed(0)}`);
  // tuż przy kuli: odmowa (komunikat), bez ładowania
  const S2 = utworzSym(kule, { x: 0, y: 300000 - 34000 - 20000, yaw: Math.PI / 2 });
  S2.n.przelaczWarp(); S2.krok();
  assert.equal(S2.n.warp.state, 'idle');
  assert.match(S2.n.komunikat.tekst, /Planeta na kursie/);
});

test('automat: dawny hipercruise kursem wychodzi przed kulą (bezpiecznik); S — wyjście', () => {
  const kule = [{ id: 'p', nazwa: 'Planeta', x: 0, y: 400000, R: 30000, rOmin: 34000 }];
  const S = utworzSym(kule, { x: 0, y: 0, yaw: Math.PI / 2 });
  S.n.przelaczHiper('dawny');
  let t = 0, maxV = 0;
  while (t < 120) { S.krok(); t += DT; maxV = Math.max(maxV, Math.hypot(S.st.vx, S.st.vy)); if (t > 6 && S.n.hc.state === 'idle') break; }
  assert.ok(maxV > 15000, `hipercruise rozpędził się: ${maxV}`);
  assert.equal(S.n.hc.state, 'idle');
  assert.ok(S.st.y < 400000 - 34000, `wyjście przed kulą: y ${S.st.y.toFixed(0)}`);
  // S w locie = wyjście
  const S2 = utworzSym([], { x: 0, y: 0, yaw: 0 });
  S2.n.przelaczHiper('dawny');
  for (let i = 0; i < 60 * 8; i++) S2.krok();
  assert.equal(S2.n.hc.state, 'active');
  S2.reka.wstecz = true; S2.krok(); S2.reka.wstecz = false;
  assert.equal(S2.n.hc.state, 'drop');
});

test('automat: stery ręczne przerywają podróż w locie zwykłym, nie w skoku (warp nietykalny)', () => {
  const S = utworzSym([], { x: 0, y: 0, yaw: Math.PI / 2 });
  S.n.ustawCel({ x: 0, y: 300000, z: 0, nazwa: 'punkt' }); S.n.lec();
  let t = 0;
  while (t < 30 && S.n.warp.state !== 'active') { S.krok(); t += DT; }
  assert.equal(S.n.warp.state, 'active');
  S.reka.lewo = S.reka.beczkaP = true;
  for (let i = 0; i < 10; i++) S.krok();
  S.reka.lewo = S.reka.beczkaP = false;
  assert.ok(S.n.podroz, 'w skoku klawisze nie przerywają');
  // po zakończeniu: nowa podróż i ster ręczny w obrocie — przerwanie z komunikatem, cel zostaje
  for (const ster of ['naprzod', 'dziobGora', 'dziobDol', 'beczkaL', 'beczkaP']) {
    const S2 = utworzSym([], { x: 0, y: 0, yaw: 0 });
    S2.n.ustawCel({ x: 0, y: 300000, z: 0, nazwa: 'punkt' }); S2.n.lec();
    S2.krok(); S2.krok();
    assert.equal(S2.n.podroz.etap, 'obrot');
    S2.reka[ster] = true; S2.krok(); S2.reka[ster] = false;
    assert.equal(S2.n.podroz, null);
    assert.ok(S2.n.cel, 'cel zostaje');
  }
});

test('automat: podróż z wysokości sprowadza okręt do płaszczyzny ciał (z celu = 0) — w skoku i w locie zwykłym', () => {
  const S = utworzSym([], { x: 0, y: 0, z: 38300, yaw: Math.PI / 2 });
  S.n.ustawCel({ x: 0, y: 300000, z: 0, nazwa: 'punkt' }); S.n.lec();
  let t = 0;
  while (t < 90) { S.krok(); t += DT; if (!S.n.podroz && t > 0.1) break; }
  assert.ok(S.n.ostatniaPodroz, 'przylot');
  assert.ok(Math.abs(S.st.z) < 200, `wysokość po podróży ${S.st.z.toFixed(0)}`);
  // krótki dolot (bez skoku) też schodzi na wysokość celu
  const S2 = utworzSym([], { x: 0, y: 0, z: 600, yaw: Math.PI / 2 });
  S2.n.ustawCel({ x: 0, y: 5000, z: 0, nazwa: 'punkt' }); S2.n.lec();
  t = 0;
  while (t < 90) { S2.krok(); t += DT; if (!S2.n.podroz && t > 0.1) break; }
  assert.ok(Math.abs(S2.st.z) < 150, `wysokość po dolocie ${S2.st.z.toFixed(0)}`);
});

test('automat: trasa omija okręty sceny (kukły — strefy z obrysu), cel w strefie okrętu wypchnięty na jej brzeg', () => {
  const S = utworzSym([], { x: 0, y: 0, yaw: Math.PI / 2 });
  S.n.przeszkody = [{ id: 'okret:0', x: 0, y: 150000, z: 0, R: 900, rOmin: 2400 }, { id: 'okret:1', x: 0, y: 300000, z: 0, R: 900, rOmin: 2400 }];
  S.n.ustawCel({ x: 0, y: 300000, z: 0, nazwa: 'punkt w kukle' }); S.n.lec();
  let t = 0, minOd = Infinity;
  while (t < 120) {
    S.krok(); t += DT;
    for (const o of S.n.przeszkody) minOd = Math.min(minOd, Math.hypot(S.st.x - o.x, S.st.y - o.y) - o.R);
    if (!S.n.podroz && t > 0.1) break;
  }
  assert.ok(S.n.ostatniaPodroz, 'przylot');
  assert.ok(minOd > 0, `najbliżej kadłuba kukły: ${minOd.toFixed(0)} j.`);
  assert.ok(Math.hypot(S.st.x, S.st.y - 300000) > 2400, 'stoi poza strefą kukły w celu');
});

test('automat: migawka — kształt pól czytanych przez stronę (obraz skoku, HUD)', () => {
  const S = utworzSym([], { x: 0, y: 0, yaw: 0 });
  const m = S.n.migawka();
  for (const k of ['tryb', 'warp', 'hiper', 'cel', 'podroz', 'komunikat', 'poWarpie']) assert.ok(k in m, k);
  for (const k of ['state', 'charge', 'chargeTime', 'dir', 'speed', 'cruise', 'flybyFactor', 'exitRamp', 'slide']) assert.ok(k in m.warp, `warp.${k}`);
  assert.equal(m.tryb, 'bojowy');
  assert.doesNotThrow(() => structuredClone(m));
});

// ---- przegląd 12-14: wyjście bez przestrzelenia, trasa po zatrzymaniu, CapsLock w podróży, ślady styku ducha ----------

test('automat: najszybszy napęd (warp Mk III, przelot do ~580 tys. j/s) wychodzi bez przestrzelenia punktu — sprawdzenie przed ruchem', () => {
  for (const L of [1e7, 3.6e6, 450000]) {
    const S = utworzSym([], { x: 0, y: 0, yaw: Math.PI / 2 }, null, { warpDrive: 'warp_mk3' });
    S.n.ustawCel({ x: 0, y: L, z: 0, nazwa: 'punkt' }); S.n.lec();
    let t = 0, yWyjscia = null, vKroku = 0, yKonca = null;
    while (t < 200 && (S.n.podroz || t < 0.1)) {
      const przed = S.n.warp.state;
      S.krok(); t += DT;
      if (S.n.warp.state === 'active') vKroku = Math.max(vKroku, S.n.warp.v);
      if (przed === 'active' && S.n.warp.state !== 'active') yWyjscia = S.st.y;
      if (S.n.warp.exitRamp && !S.n.warp.exitRamp.active && yKonca === null) yKonca = S.st.y;
    }
    const o = S.n.ostatniaPodroz;
    assert.ok(o && o.blad < NAPED.przylot * 1.5, `L ${L}: błąd dolotu ${o && o.blad}`);
    assert.ok(yWyjscia !== null && yWyjscia < L, `L ${L}: wyjście przed punktem (${yWyjscia})`);
    // koniec rampy nie dalej niż punkt minus droga ślizgu i hamulca (z tolerancją jednego kroku przy prędkości wyjścia)
    assert.ok(yKonca <= L - S.n.poWarpie.droga + S.n.vWyjscia * DT + 1, `L ${L}: koniec rampy ${yKonca.toFixed(0)} wobec ${(L - S.n.poWarpie.droga).toFixed(0)}`);
    // okręt nigdy za punktem (przestrzelenie o krok przy 400 tys. j/s to ~6,7 tys. j.)
    assert.ok(S.st.y < L + NAPED.przylot, `L ${L}: koniec ${S.st.y.toFixed(0)}`);
    if (L === 1e7) assert.ok(vKroku > 400000, `przelot ${vKroku.toFixed(0)} j/s (krok ${(vKroku * DT).toFixed(0)} j.)`);
  }
});

test('automat: po zatrzymaniu trasa liczy się od nowa z bieżącego miejsca — każdy odcinek wolny od kul', () => {
  const { kule } = swiat(20261213);
  const S = utworzSym(kule, { x: 0, y: 0, yaw: Math.PI / 2 });
  S.n.ustawSkale(SKALA_UKLADU_DOMYSLNA);   // jak gra (rozkaz `kule` z `skala`)
  S.n.ustawCel({ id: 'mars' }); S.n.lec();
  let t = 0, przeplan = 0, trasa = null;
  while (t < 240 && (S.n.podroz || t < 0.1)) {
    S.krok(); t += DT;
    const p = S.n.podroz;
    if (p && p.trasa !== trasa) {
      if (trasa !== null) {
        przeplan++;
        assert.ok(trasaWolna({ x: S.st.x, y: S.st.y, z: 0 }, p.trasa.slice(p.i), kule), `przeplanowana trasa wolna (t ${t.toFixed(1)})`);
      }
      trasa = p.trasa;
    }
  }
  assert.ok(S.n.ostatniaPodroz && S.n.ostatniaPodroz.cel === 'Mars', 'przylot');
  assert.ok(przeplan >= 1, `przeplanowania po zatrzymaniu: ${przeplan}`);
  assert.ok(S.n.licz.hiper + S.n.licz.skoki < 8, `bez pętli rozruchów: skoki ${S.n.licz.skoki}, hipercruise ${S.n.licz.hiper}`);
});

test('automat: CapsLock w skoku TRAVEL TO kończy całą podróż (cel zostaje), automat nie skacze dalej', () => {
  const S = utworzSym([], { x: 0, y: 0, yaw: Math.PI / 2 });
  S.n.ustawCel({ x: 0, y: 2e6, z: 0, nazwa: 'punkt' }); S.n.lec();
  let t = 0;
  while (t < 30 && S.n.warp.state !== 'active') { S.krok(); t += DT; }
  assert.equal(S.n.warp.state, 'active', 'skok trwa');
  for (let i = 0; i < 30; i++) S.krok();
  S.n.przelaczWarp();
  assert.equal(S.n.podroz, null, 'podróż skończona');
  assert.ok(S.n.cel && S.n.cel.nazwa === 'punkt', 'cel zostaje wybrany');
  for (let i = 0; i < 60 * 40; i++) S.krok();
  assert.equal(S.n.licz.skoki, 1, 'bez kolejnego skoku');
  assert.equal(S.n.warp.state, 'idle');
  assert.ok(Math.hypot(S.st.vx, S.st.vy) < 600, 'stoi albo leci limitem bojowym');
});

test('scena: gracz-duch w skoku — pary z graczem bez styku i z wyzerowanymi śladami (iskry nie sypią się przez skok)',
  { skip: !existsSync('./assets/statki-szkielet/atlas') && 'brak danych w assets/statki-szkielet' }, async () => {
    const { ScenaSzkieletu, daneModelu } = await import('../src/okrety-szkielet/scena.js');
    const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
    const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
    const { utworzNapedSceny } = await import('../src/okrety-szkielet/naped/wpiecie.js');
    const dane = (k) => {
      const p = plikiModelu(k), f = (u) => '.' + u;
      const ab = (u) => { const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
      return daneModelu(JSON.parse(readFileSync(f(p.szkielet), 'utf8')), JSON.parse(readFileSync(f(p.plyty), 'utf8')), parsujGlb(ab(f(p.glb))), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k });
    };
    const sc = new ScenaSzkieletu({ atlas: dane('atlas'), bellator: dane('bellator') }, { gracz: 'atlas', kukly: ['bellator'] });
    sc.naped = utworzNapedSceny(sc);
    // pary styku powstają z siatki i znikają, gdy okręty się rozjadą (krok 3) — co krok pary BIEŻĄCE z graczem
    const zGraczem = () => sc.pary.filter((p) => p.A === sc.gracz || p.B === sc.gracz);
    assert.ok(zGraczem().length >= 1, 'pary z graczem');
    sc.naped.rozkaz('warp');
    let k = 0, sprawdzone = 0;
    while (k < 120) {
      const pary = zGraczem();
      for (const p of pary) p.styk.nSladow = 7;
      sc.krok(); k++;
      if (sc.naped.wyj.duch) for (const p of pary) if (sc.pary.includes(p)) { assert.equal(p.styk.nSladow, 0, 'ślady pary ducha wyzerowane'); sprawdzone++; }
    }
    assert.ok(sprawdzone >= 1, `kroki ducha z parą: ${sprawdzone}`);
  });


test('iskry: przeskok początku pierścienia wysyła sloty [0, uzyte), nie cały bufor', async () => {
  const { PulaIskier } = await import('../src/3d/okretySzkielet/iskry.js');
  const p = new PulaIskier(1000), z = [0, 0, 0, 0];
  p.zakresy(z);
  for (let i = 0; i < 7; i++) p.dodaj(i, 0, 0, 0, 0, 0, 0, 1, 0.5, 1, 1);
  p.zakresy(z);
  p.doUzytych = true;
  assert.equal(p.zakresy(z), 1);
  assert.deepEqual(z, [0, 7, 0, 0]);
  assert.equal(p.zakresy(z), 0, 'raz');
});

test('kamera: zastosujKadr — oddalenie i przesunięcie przeliczają oko, cel, odległość, skalę, near / far i x / y razem', async () => {
  const { utworzKamere, krokKamery, zastosujKadr, rzutNaEkran } = await import('../src/gra/kamera.js');
  const k = utworzKamere(1600, 900);
  const u = utworzUklad(1e6, -2e6);
  const c = krokKamery(k, { dt: 0, u, poza: [100, 200, 0], v: [0, 0] });
  const d0 = c.odleglosc, px0 = c.pxNaJednostke, cel0 = c.cel.slice();
  zastosujKadr(c, { oddalenie: 2 });
  assert.ok(Math.abs(c.odleglosc - 2 * d0) < 1e-6, 'odległość × 2');
  assert.ok(Math.abs(c.pxNaJednostke - px0 / 2) < 1e-9 && c.zoom === c.pxNaJednostke, 'skala przy celu / 2');
  assert.deepEqual(c.cel, cel0, 'cel stoi');
  const oko = Math.hypot(c.position.x - c.cel[0], c.position.y - c.cel[1], c.position.z - c.cel[2]);
  assert.ok(Math.abs(oko - c.odleglosc) < 1e-6, 'oko w odległości od celu');
  assert.ok(Math.abs(c.near - 0.1 * c.odleglosc) < 1e-6 && c.far > c.odleglosc, `near ${c.near}, far ${c.far}`);
  // skala przy celu zgodna z rzutem: 100 j. w bok przy celu = 100 · pxNaJednostke px
  const a = rzutNaEkran(c, c.cel[0], c.cel[1], c.cel[2]), b = rzutNaEkran(c, c.cel[0] + c.prawo[0] * 100, c.cel[1] + c.prawo[1] * 100, c.cel[2] + c.prawo[2] * 100);
  assert.ok(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - 100 * c.pxNaJednostke) < 1e-3, 'skala = rzut');
  zastosujKadr(c, { przesuniecie: [-500, 300, 0] });
  assert.ok(Math.abs(c.cel[0] - (cel0[0] - 500)) < 1e-9 && Math.abs(c.cel[1] - (cel0[1] + 300)) < 1e-9, 'cel przesunięty');
  assert.ok(Math.abs(c.x - c.cel[0]) < 1e-9 && Math.abs(c.y + c.cel[1]) < 1e-9, 'x / y = cel w układzie gry');
});

// ---- podgląd skali układu (`?orbity=N`, 2026-12-14) ------------------------------------------------------------------

test('skala orbit: mapa × N — odległości od Słońca i pas × N, rozmiary ciał bez zmian; bez parametru bit w bit', async () => {
  const { skalaOrbitZAdresu } = await import('../src/gra/mapaUkladu.js');
  assert.equal(skalaOrbitZAdresu(''), 1);
  assert.equal(skalaOrbitZAdresu('?orbity=5'), 5);
  assert.equal(skalaOrbitZAdresu('?ziarno=7&orbity=10'), 10);
  assert.equal(skalaOrbitZAdresu('?orbity=0'), 1);
  assert.equal(skalaOrbitZAdresu('?orbity=abc'), 1);
  const z = 20261213;
  assert.deepEqual(zbudujUklad(z, { orbity: 1 }), zbudujUklad(z), 'N = 1 — ten sam układ');
  const a = zbudujUklad(z);
  assert.equal(a.skalaOrbit, 1);
  for (const N of [5, 10]) {
    const b = zbudujUklad(z, { orbity: N });
    assert.equal(b.skalaOrbit, N);
    assert.ok(Math.abs(b.auInWorldUnits / a.auInWorldUnits - N) < 1e-9, 'AU × N');
    assert.equal(b.SUN.r, a.SUN.r, 'Słońce bez zmian');
    for (const p of a.planets) {
      const q = b.planets.find((x) => x.id === p.id);
      assert.equal(q.r, p.r, `${p.id}: promień bez zmian`);
      assert.equal(q.angle, p.angle, `${p.id}: kąt bez zmian`);
      const da = Math.hypot(p.x - a.SUN.x, p.y - a.SUN.y), db = Math.hypot(q.x - b.SUN.x, q.y - b.SUN.y);
      assert.ok(Math.abs(db / da - N) < 1e-6, `${p.id}: odległość od Słońca × ${N} (${(db / da).toFixed(4)})`);
    }
    const pa = pasFizyki(a, utworzUklad(0, 0)), pb = pasFizyki(b, utworzUklad(0, 0));
    assert.ok(Math.abs(pb.r0 / pa.r0 - N) < 1e-9 && Math.abs(pb.r1 / pa.r1 - N) < 1e-9, 'pas × N');
    // start przy ringu Ziemi — ten sam odstęp od Ziemi
    const sa = miejsceStartu(a, 2400), sb = miejsceStartu(b, 2400);
    assert.ok(Math.abs(Math.hypot(sa.x - sa.ziemia.x, sa.y - sa.ziemia.y) - Math.hypot(sb.x - sb.ziemia.x, sb.y - sb.ziemia.y)) < 1e-6, 'start przy ringu');
  }
});

test('skala orbit: TRAVEL TO Ziemia → Mars w × 5 i × 10 trwa jak w × 1, bez przestrzelenia i bez wlotu w kulę', () => {
  const czasy = {};
  for (const N of [1, 5, 10]) {
    const { kule } = swiat(20261213, N);
    const S = utworzSym(kule, { x: 0, y: 0, yaw: Math.PI / 2 });
    S.n.ustawSkale(N);
    const { t } = podroz(S, { id: 'mars' }, 300);
    const o = S.n.ostatniaPodroz;
    assert.ok(o && o.cel === 'Mars', `× ${N}: przylot`);
    assert.ok(o.blad < NAPED.przylot * 1.5, `× ${N}: błąd dolotu ${o.blad}`);
    assert.ok(S.log.minOdBryly > 0, `× ${N}: najbliżej bryły ${S.log.minOdBryly} (${S.log.brylaMin})`);
    czasy[N] = t;
  }
  for (const N of [5, 10]) assert.ok(Math.abs(czasy[N] / czasy[1] - 1) < 0.12, `czas × ${N}: ${czasy[N].toFixed(1)} s wobec ${czasy[1].toFixed(1)} s`);
});

test('skala orbit: skok × N — plan skoku tyle samo czasu, prędkości × N, hipercruise × N', () => {
  const A = utworzSym([], { x: 0, y: 0, yaw: Math.PI / 2 }), B = utworzSym([], { x: 0, y: 0, yaw: Math.PI / 2 });
  B.n.ustawSkale(10);
  assert.equal(B.n.hc.vmax, A.n.hc.vmax * 10);
  assert.equal(B.n.skokKursem, A.n.skokKursem * 10);
  const czas = (S, L) => { S.n.ustawCel({ x: 0, y: L, z: 0, nazwa: 'p' }); S.n.lec(); let t = 0, vm = 0;
    while (t < 200 && (S.n.podroz || t < 0.1)) { S.krok(); t += DT; vm = Math.max(vm, S.n.warp.v || 0); }
    return { t, vm, blad: S.n.ostatniaPodroz?.blad }; };
  const a = czas(A, 1.2e6), b = czas(B, 1.2e7);
  assert.ok(Math.abs(b.t / a.t - 1) < 0.05, `czas ${b.t.toFixed(2)} s wobec ${a.t.toFixed(2)} s`);
  assert.ok(b.vm > 8 * a.vm, `prędkość ${b.vm.toFixed(0)} wobec ${a.vm.toFixed(0)}`);
  assert.ok(b.blad < NAPED.przylot * 1.5, `błąd dolotu × 10: ${b.blad}`);
});

