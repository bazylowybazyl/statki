// Nowa gra — MYŚLIWCE W RDZENIU (`src/okrety-szkielet/mysliwce/`, reguła `mysliwce-gra`): eskadry gracza pod Z
// (start z wyrzutni Atlasa, eskorta, atak, powrót i lądowanie), prześwit nad kadłubem (prawdziwa bryła — mapa wysokości),
// dobór celów (cel z namiaru pierwszy), broń przez pulę walki (tarcza, płyty, IFF), kocioł bez „szału”, wrogi nosiciel,
// styki (skok gracza, reset), migawka do lustra, determinizm.
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };
const kroki = (sc, s, co = null) => { for (let k = 0, n = Math.round(s * 60); k < n; k++) { sc.krok(); if (co) co(k); } };
function wrog(sc, odl, { ai = false, model = 'bellator', dy = 0, dz = 0, tylem = false } = {}) {
  const p = sc.gracz.model.ramaM.o, yaw = sc.gracz.kurs();
  const id = sc.dodajOkret(model, { x: p[0] + Math.cos(yaw) * odl - Math.sin(yaw) * dy, y: p[1] + Math.sin(yaw) * odl + Math.cos(yaw) * dy, z: p[2] + dz,
    kurs: tylem ? yaw : yaw + Math.PI, strona: 'piraci', ai, dzialajacy: true });
  return sc.okrety.find((o) => o.id === id);
}
const gracza = (M) => M.lista.filter((f) => f.playerOwned);

/** Maszyna wewnątrz bryły okrętu: komórka mapy wysokości pod nią i wysokość w [bot − r, top + r] (rama M). */
function wBryle(ok, f, zRef, q = [0, 0, 0]) {
  const m = ok.d.mapa, r = f.radius || 12;
  ok.model.doRamy(f.x, f.y, f.z + zRef, q);
  const cx = Math.floor((q[0] - m.x0) / m.cell), cy = Math.floor((q[1] - m.y0) / m.cell);
  if (cx < 0 || cy < 0 || cx >= m.W || cy >= m.H) return false;
  const c = cy * m.W + cx, t = m.top[c];
  return Number.isFinite(t) && q[2] < t + r * 0.5 && q[2] > m.bot[c] - r * 0.5;
}

test('wyrzutnie Atlasa z wnęk burtowych: 3 na burtę, przy burcie, od dziobu do rufy', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const T = sc.mysliwce.wyrzutnie(sc.gracz, 6);
  assert.equal(T.length, 6);
  assert.deepEqual(T.map((t) => t.side).sort(), [-1, -1, -1, 1, 1, 1]);
  const ob = sc.gracz.d.obrys;
  for (const t of T) {
    assert.ok(/wneka/.test(t.nazwa), t.nazwa);
    assert.ok(Math.abs(t.local.y) > 0.4 * (ob.y1 - ob.y0) / 2, `wyrzutnia przy burcie: y ${t.local.y}`);
    assert.ok(t.local.x > ob.x0 && t.local.x < ob.x1);
  }
  // okręt bez wnęk (Bellator) — z obrysu mapy
  const b = wrog(sc, 6000);
  const TB = sc.mysliwce.wyrzutnie(b, 2);
  assert.equal(TB.length, 2);
});

test('Z: start z hangarów → ESKORTA → ATAK → POWRÓT i lądowanie wszystkich; po lądowaniu bezczynne', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  assert.equal(M.rozkaz('z'), 1);
  assert.equal(M.rozkazGracza.order, 'escort');
  kroki(sc, 4);
  const s = M.stanGracza();
  assert.equal(s.wLocie, s.pelny, `wszystkie w locie po 4 s: ${JSON.stringify(s)}`);
  assert.equal(s.pelny, 54);
  // eskorta: maszyny przy Atlasie
  const p = sc.gracz.model.bodies[0].pos;
  kroki(sc, 4);
  for (const f of gracza(M)) assert.ok(Math.hypot(f.x - p.x, f.y - p.y) < 6000, `eskorta przy Atlasie: ${Math.hypot(f.x - p.x, f.y - p.y)}`);
  assert.equal(M.rozkaz('z'), 3); assert.equal(M.rozkazGracza.order, 'attack');
  kroki(sc, 1);
  assert.equal(M.rozkaz('z'), 4); assert.equal(M.rozkazGracza.order, 'return');
  let t = 0;
  while (M.rozkazGracza.order === 'return' && t < 60 * 60) { sc.krok(); t++; }
  assert.equal(M.rozkazGracza.order, 'idle', `wszystkie wylądowały w ${(t / 60).toFixed(1)} s`);
  assert.equal(M.licz.ladowania, 54);
  assert.equal(M.n, 0);
  // następne Z — start od nowa (pełne eskadry)
  assert.equal(M.rozkaz('z'), 1);
});

test('prześwit: maszyny nie wchodzą w bryłę okrętów (mapa wysokości) — eskorta i atak na Bellatora', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce, b = wrog(sc, 5000);
  M.rozkaz('z'); kroki(sc, 4);
  M.rozkaz('cele', [b.id]); M.rozkaz('z');
  let probki = 0, wewnatrz = 0, push = 0;
  const q = [0, 0, 0];
  kroki(sc, 25, (k) => {
    if (k % 3) return;
    for (const f of M.lista) {
      if (f.__launchFrom) continue;        // start z wyrzutni (w płaszczyźnie, nosiciel zwolniony z prześwitu)
      probki++;
      if (wBryle(b, f, M.zRef, q) || wBryle(sc.gracz, f, M.zRef, q)) wewnatrz++;
    }
  });
  for (const f of M.lista) push += f.__flPushN || 0;
  assert.ok(probki > 5000, `próbki ${probki}`);
  assert.ok(wewnatrz / probki < 0.002, `w bryle ${wewnatrz} z ${probki} próbek (wypchnięcia ${push})`);
});

test('ATAK: cel z namiaru pierwszy, Bellator dostaje (tarcza, potem płyty); własny Atlas bez ran od maszyn (IFF)', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  sc.ustawTarcze(true);
  const M = sc.mysliwce, b = wrog(sc, 6000), c = wrog(sc, 6000, { model: 'iron-skull', dy: 2500 });
  M.rozkaz('z'); kroki(sc, 4);
  const at0 = sc.gracz.zerwLicz, atP0 = sc.gracz.stan.licz.oderwane || 0, tarcze0 = sc.walka.licz.trafieniaTarcz;
  M.rozkaz('cele', [b.id]); M.rozkaz('z');
  let naB = 0, naC = 0;
  kroki(sc, 20, (k) => { if (k % 30 === 0) for (const f of M.lista) { if (f.target === M.widokOkretu(b.id)) naB++; else if (f.target === M.widokOkretu(c.id)) naC++; } });
  assert.ok(naB > 4 * naC, `cel z namiaru pierwszy: na Bellatora ${naB}, na Iron Skulla ${naC}`);
  assert.ok(sc.walka.licz.trafieniaTarcz > tarcze0, 'trafienia w pole Bellatora');
  assert.ok((b.stan.licz.oderwane || 0) > 0 || b.zerwLicz > 0, `Bellator ranny: płyty ${b.stan.licz.oderwane}, belki ${b.zerwLicz}`);
  assert.equal(sc.gracz.zerwLicz, at0, 'Atlas bez zerwanych belek od własnych maszyn');
  assert.equal(sc.gracz.stan.licz.oderwane || 0, atP0, 'Atlas bez oderwanych płyt od własnych maszyn');
});

test('kocioł: wroga eskadra ginie od maszyn gracza; lot bez „szału” (zawrotki > 150° w < 1,3 s rzadko)', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  M.rozkaz('z'); kroki(sc, 4);
  const p = sc.gracz.model.bodies[0].pos, yaw = sc.gracz.kurs();
  M.rozkaz('wrogaEskadra', { x: p.x + Math.cos(yaw) * 5000, y: p.y + Math.sin(yaw) * 5000, z: p.z + 300, rola: 'multirole', ile: 9 });
  const tory = new Map();
  kroki(sc, 40, (k) => {
    if (k % 6) return;
    for (const f of M.lista) { let tr = tory.get(f.id); if (!tr) tory.set(f.id, tr = []); tr.push([k / 60, Math.atan2(f.vy, f.vx), Math.hypot(f.vx, f.vy)]); }
  });
  const wrogie = M.lista.filter((f) => f.isPirate).length;
  assert.ok(wrogie < 9, `wroga eskadra traci maszyny: zostało ${wrogie} z 9`);
  assert.ok(M.licz.smierci > 0);
  // miara dawnego narzędzia (`mysliwce-zachowanie-gra.mjs`): kurs prędkości obrócony o > 150° w 1,2 s, przerwa 1,2 s między
  // zliczeniami, prędkość > 80 j/s
  let zaw = 0, min = 0;
  for (const tr of tory.values()) {
    if (tr.length < 5) continue;
    min += (tr[tr.length - 1][0] - tr[0][0]) / 60;
    let ost = -9;
    for (let i = 1; i < tr.length; i++) {
      const [t, psi, sp] = tr[i];
      if (sp < 80 || t - ost < 1.2) continue;
      for (let j = i - 1; j >= 0 && t - tr[j][0] <= 1.2; j--) {
        if (tr[j][2] < 80) continue;
        let d = Math.abs(psi - tr[j][1]); if (d > Math.PI) d = 2 * Math.PI - d;
        if (d > 150 * Math.PI / 180) { zaw++; ost = t; break; }
      }
    }
  }
  const naMin = zaw / min;
  // dawny „szał”: ~44–47 / min; po przebudowie 2026-10-14 / E3 — kocioł 7, przelot nad okrętem 14
  assert.ok(naMin < 10, `zawrotki ${naMin.toFixed(2)} / maszynę / min`);
});

test('wrogi nosiciel (przełącznik): Bellator z AI wypuszcza maszyny piratów przy wrogu w zasięgu; bez przełącznika — nie', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  wrog(sc, 7000, { ai: true });
  kroki(sc, 6);
  assert.equal(M.n, 0, 'rdzeń domyślnie bez wrogich nosicieli');
  assert.equal(M.licz.starty, 0);
  M.rozkaz('wrogNosiciele', true);
  // Sprawdzamy start całej partii. CIWS Atlasa może ją zestrzelić przed końcem próby.
  const piraci = new Set();
  kroki(sc, 6, () => {
    for (const f of M.lista) if (f.isPirate) {
      piraci.add(f.id);
      assert.ok(f.squad.leader?.__widok, 'nosiciel jako lider');
    }
  });
  assert.ok(piraci.size >= 4, `maszyny piratów: ${piraci.size}`);
  assert.equal(piraci.size, M.licz.starty);
});

test('reset (F9) czyści maszyny, kolejkę i rozkaz', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  M.rozkaz('z'); M.rozkaz('wrogaEskadra', { ile: 4 }); kroki(sc, 2);
  assert.ok(M.n > 0);
  sc.reset();
  assert.equal(M.n, 0); assert.equal(M.kolejka.length, 0); assert.equal(M.rozkazGracza.order, 'idle');
});

test('migawka: pakiet maszyn → lustro (pola, zdarzenia startu, stan eskadr)', BEZ, async () => {
  const { zbierzMysliwce, zastosujMysliwce, POLA_MASZYNY, ZD_MYS, ZD_TYP } = await import('../src/okrety-szkielet/mysliwce/mysliwce.js');
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  M.rozkaz('z');
  let startow = 0;
  kroki(sc, 1, () => { const k = zbierzMysliwce(sc); for (let i = 0; i < k.nZd; i++) if (k.zd[i * ZD_MYS] === ZD_TYP.START) startow++; });
  const k = zbierzMysliwce(sc);
  assert.equal(k.n, M.n);
  assert.equal(k.dane.length, M.n * POLA_MASZYNY);
  assert.ok(startow > 0 && startow === M.licz.starty, `zdarzenia startu ${startow}, starty ${M.licz.starty}`);
  const f = M.lista[0];
  assert.equal(k.dane[0], f.id); assert.equal(k.dane[1], f.x); assert.equal(k.dane[3], f.z + M.zRef);
  assert.equal(k.gracz[3], 1, 'rozkaz ESKORTA');
  const lustro = { mysliwce: { lustro: null, poprz: null } };
  zastosujMysliwce(lustro, k);
  assert.equal(lustro.mysliwce.lustro, k);
});

test('determinizm: dwa przebiegi z tym samym ziarnem — maszyny bit w bit', BEZ, async () => {
  const przebieg = async () => {
    const sc = await scenaAi('atlas', []);
    const M = sc.mysliwce;
    wrog(sc, 5000);
    M.rozkaz('z'); kroki(sc, 3); M.rozkaz('wrogaEskadra', { ile: 6 }); M.rozkaz('z'); kroki(sc, 5);
    return M.lista.map((f) => [f.id, f.x, f.y, f.z, f.hp]).sort((a, b) => a[0] - b[0]);
  };
  assert.deepEqual(await przebieg(), await przebieg());
});

test('bombowce: nalot NAD kadłubem, bomby spadają i trafiają (z tarczą i bez), powrót po przezbrojenie', BEZ, async () => {
  const { indeksBroni, ZD_TRAF, ZD_TARCZA } = await import('../src/okrety-szkielet/walka/walka.js');
  const BI = indeksBroni('fighter_bomb');
  for (const tarcze of [true, false]) {
    const sc = await scenaAi('atlas', []);
    sc.ustawTarcze(tarcze);
    const M = sc.mysliwce;
    M.rozkaz('sklad', 'mieszany');
    const b = wrog(sc, 6000);
    M.rozkaz('z'); kroki(sc, 4);
    M.rozkaz('cele', [b.id]); M.rozkaz('z');
    let wKadlub = 0, wPole = 0, przezbrojenie = 0;
    kroki(sc, 30, () => {
      const W = sc.walka;
      for (let k = 0; k < W.nTrafien; k++) if (W.trafienia[k * ZD_TRAF + 9] === BI && W.trafienia[k * ZD_TRAF + 10] === b.id) wKadlub++;
      for (let k = 0; k < W.nTarcz; k++) if (W.tarczeZd[k * ZD_TARCZA + 10] === BI) wPole++;
      for (const f of M.lista) if (f.state === 'rearm') przezbrojenie++;
    });
    assert.ok(M.licz.bomby >= 24, `zrzucone bomby: ${M.licz.bomby}`);
    assert.ok(wKadlub + wPole >= 0.7 * M.licz.bomby, `tarcze ${tarcze}: trafienia bomb ${wKadlub} w kadłub + ${wPole} w pole z ${M.licz.bomby}`);
    assert.ok(wKadlub > 0, 'bomby ranią kadłub');
    assert.ok(przezbrojenie > 0, 'bombowce bez bomb wracają po przezbrojenie');
  }
});

test('torpedowiec: torpeda lotnicza dolatuje i trafia okręt (punkt celu w grubości kadłuba, lot bez wachlarza salwy)', BEZ, async () => {
  const { indeksBroni, ZD_TRAF } = await import('../src/okrety-szkielet/walka/walka.js');
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce, BI = indeksBroni('aerial_torpedo'), g = sc.gracz;
  sc.walka.ustawObrone('wyl');      // celność lotu torpedy (zestrzeliwanie przez PD — test „torpedy maszyn są małymi celami”)
  const p = g.model.ramaM.o, yaw = g.kurs();
  M.rozkaz('wrogaEskadra', { x: p[0] + Math.cos(yaw) * 9000, y: p[1] + Math.sin(yaw) * 9000, z: p[2] + 300, rola: 'torpedo', ile: 4 });
  let wOkret = 0, wProznie = 0;
  kroki(sc, 40, () => {
    const W = sc.walka;
    for (let k = 0; k < W.nTrafien; k++) if (W.trafienia[k * ZD_TRAF + 9] === BI) { if (W.trafienia[k * ZD_TRAF + 10] === g.id) wOkret++; else wProznie++; }
  });
  assert.ok(wOkret >= 4, `torpedy w Atlasa: ${wOkret}, w próżni: ${wProznie}`);
  assert.ok(wOkret > 2 * wProznie, `torpedy w Atlasa: ${wOkret}, w próżni: ${wProznie}`);
});

test('rakieta trafiająca maszynę wprost liczy obrażenia raz (wybuch pomija trafioną) — prawdziwa rakieta maszyny', BEZ, async () => {
  const { MASTER_WEAPONS } = await import('../src/data/weapons.js');
  const { indeksStrony } = await import('../src/okrety-szkielet/ai/strony.js');
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce, W = sc.walka;
  M.rozkaz('wrogaEskadra', { ile: 1, rola: 'gunship' });
  const f = M.lista[0];
  f.hp = f.maxHp = 1e6;                      // przeżyje — liczy się suma obrażeń z jednej rakiety
  const dmg = MASTER_WEAPONS.fighter_missile.baseDamage, zR = M.zRef;
  const d = [Math.cos(f.angle), Math.sin(f.angle), 0];
  // wyrzut 250 j. przed maszyną, w jej stronę — rakieta goni ją (slot, generacja) i trafia wprost
  const px = f.x + d[0] * 250, py = f.y + d[1] * 250, pz = f.z + zR;
  const j = W.rakietaZewnetrzna('fighter_missile', px, py, pz, -d[0], -d[1], 0, [0, 0, 0], indeksStrony('gracz'), -1, null, f.slot, f.x, f.y, f.z + zR);
  assert.ok(j >= 0);
  const hp0 = f.hp;
  for (let k = 0; k < 120 && f.hp === hp0; k++) sc.krok();
  for (let k = 0; k < 10; k++) sc.krok();      // wybuch tego samego kroku już policzony; kolejne kroki — nic
  const strata = hp0 - f.hp;
  assert.ok(strata > 0, 'rakieta doleciała');
  assert.ok(strata <= dmg + 1e-6, `obrażenia ${strata} ≤ ${dmg} (trafienie wprost raz, bez wybuchu na tej samej maszynie)`);
});

test('ponowne użycie slotu puli: rakieta, lider i zagrożenie nie przechodzą na nową maszynę', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  M.rozkaz('wrogaEskadra', { ile: 3 });
  const lider = M.lista[0], skrzydlowy = M.lista[1], slot = lider.slot, gen = lider.gen;
  skrzydlowy.__threat = lider;
  const P = [0, 0, 0];
  assert.ok(M.punktMaszyny(slot, gen, P), 'cel żyje');
  lider.hp = -1; sc.krok();                       // lider ginie, slot wraca do puli
  assert.equal(M.punktMaszyny(slot, gen, P), false, 'rakieta porzuca martwy cel');
  M.rozkaz('z'); for (let i = 0; i < 60; i++) sc.krok();
  const nowa = M.pula[slot];
  assert.ok(!nowa.dead && nowa.playerOwned, 'slot zajęty przez maszynę gracza');
  assert.equal(M.punktMaszyny(slot, gen, P), false, 'stara generacja nie wskazuje nowej maszyny');
  assert.notEqual(skrzydlowy.squad.leader, nowa, 'skrzydłowy wroga nie leci za maszyną gracza');
  assert.notEqual(skrzydlowy.__threat, nowa);
});

test('F9: przebieg po resecie = przebieg świeżej sceny (losowanie i numery maszyn od nowa)', BEZ, async () => {
  const przebieg = (sc) => {
    const M = sc.mysliwce;
    M.rozkaz('z'); for (let i = 0; i < 180; i++) sc.krok();
    M.rozkaz('wrogaEskadra', { ile: 6 }); for (let i = 0; i < 240; i++) sc.krok();
    return M.lista.map((f) => [f.id, f.x, f.y, f.z, f.hp]).sort((a, b) => a[0] - b[0]);
  };
  const a = await scenaAi('atlas', []);
  przebieg(a); a.reset();
  const poResecie = przebieg(a);
  const swieza = przebieg(await scenaAi('atlas', []));
  assert.deepEqual(poResecie, swieza);
});

test('straty zostają: hangar ma stan, zniszczone maszyny odbudowują się powoli, Z wypuszcza tyle, ile jest', BEZ, async () => {
  const { MYSLIWCE } = await import('../src/okrety-szkielet/mysliwce/mysliwce.js');
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  M.rozkaz('z'); for (let i = 0; i < 240; i++) sc.krok();
  const pelny = M.stanGracza().pelny;
  let zabite = 0;
  for (const f of M.lista) if (f.playerOwned && zabite < 10) { f.hp = -1; zabite++; }
  sc.krok();
  M.rozkaz('z'); M.rozkaz('z');                  // atak, powrót
  let t = 0; while (M.rozkazGracza.order !== 'idle' && t < 3600) { sc.krok(); t++; }
  const s0 = M.stanGracza();
  assert.equal(s0.wHangarze, pelny - zabite + M.licz.odbudowane, `w hangarach po powrocie: ${s0.wHangarze} (odbudowane ${M.licz.odbudowane})`);
  assert.ok(s0.wHangarze < pelny, 'straty nie wróciły od ręki');
  // odbudowa: jedna maszyna na hangar co `odbudowaS`
  const n = Math.ceil(MYSLIWCE.odbudowaS * 60) + 2;
  for (let i = 0; i < n; i++) sc.krok();
  const s1 = M.stanGracza();
  assert.ok(s1.wHangarze > s0.wHangarze && s1.wHangarze <= s0.wHangarze + MYSLIWCE.wyrzutnieAtlasa, `odbudowa: ${s0.wHangarze} → ${s1.wHangarze}`);
  M.rozkaz('z'); for (let i = 0; i < 300; i++) sc.krok();
  assert.equal(M.stanGracza().wLocie, s1.wHangarze, 'Z wypuszcza tyle, ile jest w hangarach');
});

test('skok na prawdziwym automacie napędu: POWRÓT od rozkazu TRAVEL TO, w skoku maszyny znikają BEZ straty; napęd nie czeka', BEZ, async () => {
  const { zbierzMysliwce, ZD_MYS, ZD_TYP } = await import('../src/okrety-szkielet/mysliwce/mysliwce.js');
  const { utworzNapedSceny } = await import('../src/okrety-szkielet/naped/wpiecie.js');
  /** Krok skoku (duch napędu) po rozkazie TRAVEL TO 300 tys. j. na północ; z maszynami albo bez. */
  const przebieg = async (zMaszynami) => {
    const sc = await scenaAi('atlas', []);
    sc.naped = utworzNapedSceny(sc);
    const M = sc.mysliwce;
    if (zMaszynami) { M.rozkaz('z'); for (let i = 0; i < 300; i++) sc.krok(); }
    // cel ZA rufą (300 tys. j.): obrót o 180° przed ładowaniem skoku — czas, który POWRÓT daje maszynom
    const p = sc.gracz.model.ramaM.o, yaw = sc.gracz.kurs();
    sc.naped.ustawCel({ x: p[0] - Math.cos(yaw) * 300000, y: p[1] - Math.sin(yaw) * 300000, z: p[2], nazwa: 'punkt' }); sc.naped.lec();
    let krokPowrotu = -1, krokDucha = -1, znikniecia = 0;
    for (let k = 0; k < 60 * 40 && krokDucha < 0; k++) {
      sc.krok();
      if (krokPowrotu < 0 && M.rozkazGracza.order === 'return') krokPowrotu = k;
      const pk = zbierzMysliwce(sc);
      for (let q = 0; q < pk.nZd; q++) if (pk.zd[q * ZD_MYS] === ZD_TYP.ZNIKNIECIE) znikniecia++;
      if (sc.naped.wyj.duch) krokDucha = k;
    }
    for (let k = 0; k < 3; k++) { sc.krok(); const pk = zbierzMysliwce(sc); for (let q = 0; q < pk.nZd; q++) if (pk.zd[q * ZD_MYS] === ZD_TYP.ZNIKNIECIE) znikniecia++; }
    return { sc, M, krokPowrotu, krokDucha, znikniecia };
  };
  const a = await przebieg(true), b = await przebieg(false);
  assert.ok(a.krokDucha > 0, 'skok ruszył');
  assert.equal(a.krokDucha, b.krokDucha, 'napęd nie czeka na maszyny (ten sam krok skoku z maszynami i bez)');
  assert.ok(a.krokPowrotu >= 0 && a.krokPowrotu < 5, `POWRÓT od rozkazu podróży (krok ${a.krokPowrotu}), przed ładowaniem skoku`);
  assert.ok(a.krokDucha - a.krokPowrotu > 60, `maszyny mają czas: ${((a.krokDucha - a.krokPowrotu) / 60).toFixed(1)} s od POWROTU do skoku`);
  assert.equal(a.M.lista.filter((f) => f.playerOwned).length, 0, 'w skoku żadnej maszyny gracza w locie');
  const s = a.M.stanGracza();
  assert.equal(s.wHangarze, s.pelny, `bez straty: w hangarach ${s.wHangarze} / ${s.pelny} (znikło ${a.znikniecia}, lądowania ${a.M.licz.ladowania})`);
  assert.equal(a.M.rozkazGracza.order, 'idle');
});

test('zmiana składu hangarów nie dopełnia strat: zapas = pojemność − w locie − w kolejce', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  M.rozkaz('z'); kroki(sc, 4);
  let zabite = 0;
  for (const f of M.lista) if (f.playerOwned && zabite < 20) { f.hp = -1; zabite++; }
  sc.krok();
  for (const sklad of ['mieszany', 'mysliwce', 'mieszany']) {
    M.rozkaz('sklad', sklad); sc.krok();
    const s = M.stanGracza();
    assert.ok(s.wHangarze + s.wLocie + s.wKolejce <= s.pelny, `${sklad}: w hangarach ${s.wHangarze} + w locie ${s.wLocie} + w kolejce ${s.wKolejce} ≤ ${s.pelny}`);
  }
});

test('wrogi nosiciel ma hangar ze stanem: po stracie partii następne tylko z zapasu i odbudowy', BEZ, async () => {
  const { MYSLIWCE } = await import('../src/okrety-szkielet/mysliwce/mysliwce.js');
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  M.rozkaz('wrogNosiciele', true);
  wrog(sc, 6000, { ai: true });
  const maks = MYSLIWCE.wrog.zatoki * MYSLIWCE.wrog.naZatoke;
  let startyWroga = 0;
  // każda maszyna piratów ginie zaraz po starcie (zestrzelona) — dawniej nosiciel wypuszczał 4 co 4,5–7 s bez końca
  kroki(sc, 40, () => { for (const f of M.lista) if (f.isPirate && f.hp > 0 && !f.__liczona) { f.__liczona = true; startyWroga++; f.hp = -1; } });
  assert.ok(startyWroga >= 4, `nosiciel wypuścił maszyny: ${startyWroga}`);
  assert.ok(startyWroga <= maks + M.licz.odbudowaneWroga, `starty ${startyWroga} ≤ zapas ${maks} + odbudowa ${M.licz.odbudowaneWroga}`);
  assert.ok(M.licz.odbudowaneWroga <= MYSLIWCE.wrog.zatoki * Math.ceil(40 / MYSLIWCE.odbudowaS), 'odbudowa wroga ~1 maszyna na zatokę co 15 s');
});

test('cel wskazany NEUTRALNY: eskadry na ATAKU biją go i trafiają (jak wieże — rozkaz gracza)', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  const fr = wrog(sc, 6000, { model: 'frachtowiec' });
  sc.ai.rozkaz('strona', fr.id, 'neutralny');
  M.rozkaz('z'); kroki(sc, 4);
  M.rozkaz('cele', [fr.id]); M.rozkaz('z');
  const t0 = sc.walka.licz.trafienia;
  kroki(sc, 15);
  assert.ok((fr.stan.licz.oderwane || 0) > 0 || fr.zerwLicz > 0, `frachtowiec ranny: płyty ${fr.stan.licz.oderwane}, belki ${fr.zerwLicz}`);
  assert.ok(sc.walka.licz.trafienia > t0);
});

test('prześwit przy Bellatorze z AI w ruchu i zwrocie (atak, cel wskazany)', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  sc.ustawTarcze(false);
  const M = sc.mysliwce, b = wrog(sc, 5000, { ai: true, tylem: true });   // tyłem do Atlasa — AI zawraca do walki
  M.rozkaz('z'); kroki(sc, 4);
  M.rozkaz('cele', [b.id]); M.rozkaz('z');
  const p0x = b.model.bodies[0].pos.x, p0y = b.model.bodies[0].pos.y, k0 = b.kurs();
  let probki = 0, wewnatrz = 0;
  const q = [0, 0, 0];
  kroki(sc, 30, (k) => {
    if (k % 3) return;
    for (const f of M.lista) { if (f.__launchFrom) continue; probki++; if (wBryle(b, f, M.zRef, q)) wewnatrz++; }
  });
  const p1 = b.model.bodies[0].pos, dr = Math.hypot(p1.x - p0x, p1.y - p0y);
  let dk = Math.abs(b.kurs() - k0); if (dk > Math.PI) dk = 2 * Math.PI - dk;
  assert.ok(dr > 300 && dk > 0.15, `Bellator z AI w ruchu (${dr.toFixed(0)} j.) i zwrocie (${(dk * 180 / Math.PI).toFixed(0)}°)`);
  assert.ok(wewnatrz / probki < 0.003, `w bryle ruchomego Bellatora ${wewnatrz} z ${probki}`);
});

// ------------------------------------------------------------------------------------------------- obrona punktowa (małe cele)

test('obrona punktowa: CIWS Bellatora zestrzeliwuje maszyny gracza (strata hangaru), CIWS Atlasa wrogie maszyny; własnych nie bije', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  const b = wrog(sc, 5000);
  M.rozkaz('z'); kroki(sc, 4);
  const pelny = M.stanGracza().pelny;
  M.rozkaz('cele', [b.id]); M.rozkaz('z');
  M.rozkaz('wrogaEskadra', { ile: 9 });          // wroga eskadra przed dziobem Atlasa — jego CIWS
  const { indeksStrony } = await import('../src/okrety-szkielet/ai/strony.js');
  const { ZD_MYS, ZD_TYP } = await import('../src/okrety-szkielet/mysliwce/mysliwce.js');
  const IG = indeksStrony('gracz');
  let smierciGracza = 0;
  kroki(sc, 30, () => { for (let q = 0; q < M.nZd; q++) if (M.zd[q * ZD_MYS] === ZD_TYP.SMIERC && M.zd[q * ZD_MYS + 8] === IG) smierciGracza++; });
  assert.ok(M.licz.zestrzelonePd > 0, `zestrzelone przez PD: ${M.licz.zestrzelonePd} (trafienia PD ${M.licz.trafieniaPd})`);
  assert.equal(M.licz.pdWlasne, 0, 'PD nie bije maszyn własnej strony');
  assert.ok(smierciGracza > 0, 'maszyny gracza giną (PD Bellatora i wroga eskadra)');
  M.rozkaz('z');                                  // POWRÓT
  let t = 0; while (M.rozkazGracza.order !== 'idle' && t < 3600) { sc.krok(); t++; }
  // strata hangaru: brak, który odbudowa uzupełnia po jednej maszynie na wyrzutnię co 15 s (powrót trwa dłużej)
  const s = M.stanGracza();
  assert.ok(s.wHangarze < pelny || M.licz.odbudowane > 0, `straty w hangarach: ${s.wHangarze} / ${pelny}, odbudowane ${M.licz.odbudowane}`);
});

test('obrona punktowa: torpedy maszyn są małymi celami — CIWS celu je zestrzeliwuje', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce, W = sc.walka;
  M.rozkaz('wrogaEskadra', { ile: 4, rola: 'torpedo' });
  const z0 = W.licz.zestrzelone;
  kroki(sc, 25);
  assert.ok(W.licz.zestrzelone > z0, `torpedy zestrzelone: ${W.licz.zestrzelone - z0}`);
});
