// Nowa gra — OBRONA PUNKTOWA w rdzeniu (`src/okrety-szkielet/walka/obronaPunktowa.js`): CIWS Atlasa i Bellatora same biją
// małe cele wroga (rakiety, atrapa myśliwca przez kontrakt `maleCele.js`). Salwa wroga w Atlasa — z PD dochodzi mniej,
// salwa gracza w Bellatora — PD wroga zestrzeliwuje część; lufy rozłożone po celach i nigdy na martwym celu; zasięg po
// mnożniku (bez strzelania w próżnię), pole ostrzału (cel pod kadłubem), blokada skoku, zniszczony gracz, przełącznik,
// urwane wieże; zapalnik CIWS w myśliwca; pocisk PD zatrzymuje tarcza obcego okrętu; migawka do lustra.
// Alokacje — `obronaPunktowaAlokacje.test.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { RODZAJ_MALEGO } from '../src/okrety-szkielet/walka/maleCele.js';
import { DT } from '../src/okrety-szkielet/stale.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };
const OBRONA = 4, RAKIETY = 3;
const seg = (...a) => Float64Array.from(a);

async function scenaPd(o = {}) {
  const { NASTAWY_GRY } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scenaAi('atlas', []);
  sc.ai.krok = () => {};
  sc.walka.ustawNastawy(NASTAWY_GRY);
  if (o.tryb) sc.walka.ustawObrone(o.tryb);
  return sc;
}
function wrog(sc, dx, dy, model = 'bellator', dz = 0) {
  const p = sc.gracz.model.ramaM.o;
  const id = sc.dodajOkret(model, { x: p[0] + dx, y: p[1] + dy, z: p[2] + dz, kurs: 0, strona: 'piraci', ai: true });
  sc.ai.rozkaz('wlacz', id, true);
  return sc.okrety.find((q) => q.id === id);
}
/** Atrapa myśliwca: slot w rejestrze, ruch na początku kroku (kontrakt: przesuń po ruchu, przed walką). */
function atrapa(sc, x, y, z, vx = 0, vy = 0, vz = 0, strona = 'piraci', hp = 100) {
  const M = sc.walka.male;
  const a = { x, y, z, vx, vy, vz, zginal: false };
  a.slot = M.dodaj(RODZAJ_MALEGO.MYSLIWIEC, 99, strona, 12, hp, x, y, z, vx, vy, vz, -1, -1);
  M.obsluga(RODZAJ_MALEGO.MYSLIWIEC, () => { a.zginal = true; });
  const nk = M.nowyKrok.bind(M);
  a.gen = M.gen[a.slot];
  M.nowyKrok = () => { nk(); if (!a.zginal) { a.x += a.vx * DT; a.y += a.vy * DT; a.z += a.vz * DT; M.przesun(a.slot, a.gen, a.x, a.y, a.z, a.vx, a.vy, a.vz); } };
  return a;
}
/** Salwa okrętu w cel (wyrzutnie gotowe) i kroki do końca salwy: trafienia rakietą w cel, zestrzelenia, strzały PD. */
async function salwa(sc, strzelcy, cel, maxKroki = 900) {
  const { ZD_TRAF, ZD_ZESTRZELENIE } = await import('../src/okrety-szkielet/walka/walka.js');
  const W = sc.walka, r = { traf: 0, zest: 0, pdStrzaly0: W.licz.pdStrzaly, niezywy: 0, rozne: 0, zlyLicznik: 0, zestrzWPuli: 0 };
  for (const s of strzelcy) {
    const T = W.wiezeOkretu(s);
    for (let i = 0; i < T.n; i++) if (T.def[i].grupa === RAKIETY) T.przel[i] = 0;
    W.celeWskazane(s.id, [cel.id]);
    W.salwaRakiet(s.id);
  }
  for (let k = 0; k < maxKroki; k++) {
    sc.krok();
    for (let i = 0; i < W.nTrafien; i++) {
      const o = i * ZD_TRAF;
      if (W.trafienia[o + 12] === 1 && W.trafienia[o + 10] === cel.id) r.traf++;
      if (W.trafienia[o + 12] === ZD_ZESTRZELENIE) r.zest++;
    }
    // rakieta zestrzelona w tym kroku nie zostaje w puli (migawka jej nie niesie — smuga kończy się w miejscu zestrzelenia)
    for (let i = 0; i < W.n; i++) if (W.rak[i] >= 0 && W.rakZestrzel[W.rak[i]]) r.zestrzWPuli++;
    // lufy PD obrońcy: nigdy na martwym celu, rozłożone po celach
    const T = W.wiezeOkretu(cel);
    if (T.pd) {
      const cele = new Set();
      for (let i = 0; i < T.n; i++) {
        const s = T.pd.cel[i];
        if (s < 0) continue;
        if (!(W.male.zyje[s] && W.male.gen[s] === T.pd.gen[i])) r.niezywy++;
        cele.add(s);
      }
      if (cele.size > r.rozne) r.rozne = cele.size;
      // licznik luf na zagrożeniach (`zP`) = wieże, które naprawdę mają ten cel (każda raz)
      const S = T.pd;
      for (let k = 0; k < S.nZ; k++) {
        let n = 0;
        for (let i = 0; i < T.n; i++) if (S.cel[i] === S.zK[k] && W.male.zyje[S.zK[k]] && W.male.gen[S.zK[k]] === S.gen[i]) n++;
        if (n !== S.zP[k]) r.zlyLicznik++;
      }
    }
    if (k > 120 && W.male.ile === 0) break;
  }
  r.pdStrzaly = W.licz.pdStrzaly - r.pdStrzaly0;
  return r;
}

test('PD Atlasa: salwa trzech Bellatorów w Atlasa — z PD dochodzi mniej rakiet; lufy rozłożone, nigdy na martwym celu', BEZ, async () => {
  const wyniki = {};
  for (const tryb of ['wyl', 'wszyscy']) {
    const sc = await scenaPd({ tryb });
    const ws = [wrog(sc, -1800, 9000), wrog(sc, 0, 9000), wrog(sc, 1800, 9000)];
    wyniki[tryb] = await salwa(sc, ws, sc.gracz);
  }
  const bez = wyniki.wyl, z = wyniki.wszyscy;
  assert.equal(bez.zest, 0); assert.equal(bez.pdStrzaly, 0, 'PD wyłączona — bez strzałów');
  assert.ok(bez.traf >= 20, `bez PD rakiety dochodzą: ${bez.traf}`);
  // zasięg PD ×2 (stały mnożnik): ~12 zestrzelonych z 36, dochodzi ~17 (bez PD ~25) — balans czeka na ocenę użytkownika
  assert.ok(z.zest >= 8, `PD Atlasa zestrzeliwuje: ${z.zest}`);
  assert.ok(z.traf <= bez.traf * 0.85, `z PD dochodzi mniej: ${z.traf} (bez PD ${bez.traf})`);
  assert.equal(z.niezywy, 0, 'żadna lufa na martwym celu');
  assert.equal(z.zlyLicznik, 0, 'licznik luf na celu = wieże z tym celem (bez podwójnego liczenia)');
  assert.equal(z.zestrzWPuli, 0, 'zestrzelona rakieta znika z puli w kroku zestrzelenia');
  assert.ok(z.rozne >= 5, `lufy na różnych celach naraz: ${z.rozne}`);
});

test('PD wroga: salwa gracza w Bellatora — CIWS Bellatora zestrzeliwuje część rakiet', BEZ, async () => {
  const sc = await scenaPd();
  const b = wrog(sc, 0, 9000);
  const r = await salwa(sc, [sc.gracz], b);
  assert.ok(r.pdStrzaly > 15, `Bellator strzela z CIWS: ${r.pdStrzaly}`);
  assert.ok(r.zest >= 1, `zestrzelone rakiety gracza: ${r.zest}`);
  assert.equal(r.niezywy, 0);
  assert.equal(r.zlyLicznik, 0, 'oderwane wieże Bellatora zwalniają cel od razu');
});

test('PD: atrapa myśliwca w zasięgu — ostrzał i śmierć; poza zasięgiem — bez strzałów (bez strzelania w próżnię)', BEZ, async () => {
  const sc = await scenaPd();
  const W = sc.walka, p = sc.gracz.model.ramaM.o;
  // daleko (12 tys. j. nad pokładem przed dziobem — CIWS ×4 = 6000 j.): cisza
  const a = atrapa(sc, p[0], p[1] + 12000, p[2] + 1500, 0, 0, 0);
  for (let k = 0; k < 120; k++) sc.krok();
  assert.equal(W.licz.pdStrzaly, 0, 'cel poza zasięgiem — wieże milczą');
  assert.ok(!a.zginal);
  // podlatuje: 800 j/s w stronę Atlasa
  a.vy = -800;
  for (let k = 0; k < 900 && !a.zginal; k++) sc.krok();
  assert.ok(W.licz.pdStrzaly > 0, 'w zasięgu — ostrzał');
  assert.ok(a.zginal, `atrapa zestrzelona (strzały ${W.licz.pdStrzaly}, trafienia ${W.licz.pdTrafienia})`);
  // po śmierci: lufy wolne (żadna nie celuje w slot atrapy)
  sc.krok();
  const T = W.wiezeOkretu(sc.gracz);
  assert.ok([...T.pd.cel].every((s) => s < 0), 'lufy wolne po śmierci celu');
});

test('PD: zapalnik CIWS — pocisk mijający myśliwca o 25 j. rani go; ten sam tor obok rakiety — pudło', BEZ, async () => {
  const { trafienieMalych, PD_ZAPALNIK } = await import('../src/okrety-szkielet/walka/obronaPunktowa.js');
  const { indeksBroni } = await import('../src/okrety-szkielet/walka/walka.js');
  const { indeksStrony } = await import('../src/okrety-szkielet/ai/strony.js');
  const { MaleCele } = await import('../src/okrety-szkielet/walka/maleCele.js');
  const M = new MaleCele(4); M.nowyKrok();
  const mys = M.dodaj(RODZAJ_MALEGO.MYSLIWIEC, 0, 'piraci', 12, 100, 0, 0, 0, 0, 0, 0, -1, -1);
  const rak = M.dodaj(RODZAJ_MALEGO.RAKIETA, 1, 'piraci', 6, 60, 0, 500, 0, 0, 0, 0, -1, -1);
  const ciws = indeksBroni('ciws_mk1'), laser = indeksBroni('laser_pd_mk1'), st = indeksStrony('gracz'), out = new Float64Array(2);
  assert.equal(PD_ZAPALNIK[ciws], 20); assert.equal(PD_ZAPALNIK[laser], 0);
  assert.ok(trafienieMalych(M, st, ciws, seg(-100, 25, 0, 100, 25, 0), out, -1) && out[0] === mys, 'CIWS: zapalnik przy myśliwcu');
  assert.ok(!trafienieMalych(M, st, laser, seg(-100, 25, 0, 100, 25, 0), out, -1), 'bez zapalnika — pudło');
  assert.ok(!trafienieMalych(M, st, ciws, seg(-100, 525, 0, 100, 525, 0), out, -1), 'rakieta: zapalnik nie działa');
  assert.ok(!trafienieMalych(M, indeksStrony("piraci"), ciws, seg(-100, 0, 0, 100, 0, 0), out, -1), 'własnej strony nie bije');
  void rak;
});

test('PD: cel pod kadłubem ostrzeliwuje tylko dolna bateria, blokady skoku, zniszczenia, przełącznika i urwania wieży', BEZ, async () => {
  const naped = (sc, duch, state) => ({ _gracz: sc.gracz, resetuj() {}, przeszkody: [], krok: () => null, wyj: { duch }, warp: { state } });
  // 600 j. pod środkiem Atlasa, poza kątem wszystkich górnych luf.
  {
    const { ZD_STRZAL } = await import('../src/okrety-szkielet/walka/walka.js');
    const sc = await scenaPd();
    const p = sc.gracz.model.ramaM.o;
    atrapa(sc, p[0], p[1], p[2] - 600);
    for (let k = 0; k < 120; k++) {
      sc.krok();
      for (let j = 0; j < sc.walka.nStrzalow; j++) {
        const i = sc.walka.strzaly[j * ZD_STRZAL + 11];
        assert.equal(sc.gracz.walka.def[i].gora, -1);
      }
    }
    assert.ok(sc.walka.licz.pdTrafienia > 0);
  }
  const wPolu = async (fn) => {
    const sc = await scenaPd();
    const p = sc.gracz.model.ramaM.o;
    atrapa(sc, p[0], p[1] + 2500, p[2] + 800);
    fn(sc);
    for (let k = 0; k < 120; k++) sc.krok();
    return sc.walka.licz.pdStrzaly;
  };
  assert.ok(await wPolu(() => {}) > 0, 'cel nad dziobem — ostrzał');
  assert.equal(await wPolu((sc) => { sc.naped = naped(sc, true, 'idle'); }), 0, 'skok (duch) — PD milczy');
  assert.equal(await wPolu((sc) => { sc.naped = naped(sc, false, 'charging'); }), 0, 'ładowanie skoku — PD milczy');
  assert.equal(await wPolu((sc) => { sc.gracz.zniszczony = true; }), 0, 'zniszczony gracz nie strzela');
  assert.equal(await wPolu((sc) => { sc.walka.ustawObrone('wyl'); }), 0, 'przełącznik: wył.');
  assert.equal(await wPolu((sc) => { sc.walka.ustawObrone('wrogowie'); }), 0, 'przełącznik: tylko wrogowie — Atlas milczy');
  assert.ok(await wPolu((sc) => { sc.walka.ustawObrone('gracz'); }) > 0, 'przełącznik: tylko gracz');
  assert.equal(await wPolu((sc) => {
    const T = sc.walka.wiezeOkretu(sc.gracz);
    for (let i = 0; i < T.n; i++) if (T.def[i].grupa === OBRONA) T.zyje[i] = 0;
  }), 0, 'urwane wieże PD wypadają z obrony');
  // przełącznik przeżywa reset sceny
  const sc = await scenaPd({ tryb: 'gracz' });
  sc.reset();
  assert.equal(sc.walka.pdTryb, 'gracz');
});

test('PD: pocisk CIWS trafia tarczę obcego okrętu jak każdy pocisk; mały cel za tarczą jest bezpieczny', BEZ, async () => {
  const { indeksBroni, ZD_TARCZA } = await import('../src/okrety-szkielet/walka/walka.js');
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scenaPd({ tryb: 'wyl' });
  sc.ustawTarcze(true);
  const b = wrog(sc, 0, 3000);
  for (let k = 0; k < 120; k++) sc.krok();            // pole wstaje
  const W = sc.walka, bp = b.model.bodies[0].pos;
  const a = atrapa(sc, bp.x, bp.y + 1200, bp.z + 20);   // za Bellatorem (z Atlasa przez jego pole)
  const g = sc.gracz, T = W.wiezeOkretu(g), i = T.def.findIndex((w) => w.grupa === OBRONA), B = bronOkretu('ciws_mk1');
  const P = [bp.x, bp.y - 1500, bp.z + 20];
  let polaCiws = 0;
  for (let n = 0; n < 20; n++) {
    W.strzalPd(g, T.def[i], i, B, indeksBroni('ciws_mk1'), P, [0, 1, 0], [0, 0, 0]);
    for (let k = 0; k < 2; k++) {
      sc.krok();
      for (let q = 0; q < W.nTarcz; q++) if (W.tarczeZd[q * ZD_TARCZA] === b.id && W.tarczeZd[q * ZD_TARCZA + 10] === indeksBroni('ciws_mk1')) polaCiws++;
    }
  }
  for (let k = 0; k < 60; k++) {
    sc.krok();
    for (let q = 0; q < W.nTarcz; q++) if (W.tarczeZd[q * ZD_TARCZA] === b.id && W.tarczeZd[q * ZD_TARCZA + 10] === indeksBroni('ciws_mk1')) polaCiws++;
  }
  assert.ok(polaCiws >= 15, `pociski CIWS na tarczy Bellatora: ${polaCiws}`);
  assert.ok(!a.zginal && W.male.hp[a.slot] === 100, 'mały cel za tarczą nietknięty');
});

test('migawka: cel wieży PD, tryb obrony i liczniki idą do lustra', BEZ, async () => {
  const { zbierzWalke, zastosujWalke } = await import('../src/okrety-szkielet/walka/migawkaWalki.js');
  const sc = await scenaPd({ tryb: 'gracz' });
  const p = sc.gracz.model.ramaM.o;
  atrapa(sc, p[0], p[1] + 2500, p[2] + 800, 0, 0, 0, 'piraci', 1e6);
  for (let k = 0; k < 30; k++) sc.krok();
  const pak = zbierzWalke(sc);
  const lustro = await scenaPd();
  zastosujWalke(lustro, pak);
  const T = sc.walka.wiezeOkretu(sc.gracz), L = lustro.walka.wiezeOkretu(lustro.gracz);
  assert.ok(T.pd.cel.some((s) => s >= 0), 'wieże PD mają cel');
  assert.deepEqual([...L.pd.cel], [...T.pd.cel]);
  assert.equal(L.pd.aktywna, true);
  assert.equal(lustro.walka.pdTryb, 'gracz');
  assert.equal(lustro.walka.nPd, sc.walka.nPd);
  assert.equal(lustro.walka.licz.pdStrzaly, sc.walka.licz.pdStrzaly);
});

test('PD: pudła CIWS nie ranią sojuszników ani neutralnych; PD nie bije rakiet własnej strony', BEZ, async () => {
  const { ZD_TRAF, indeksBroni } = await import('../src/okrety-szkielet/walka/walka.js');
  const ciws = indeksBroni('ciws_mk1');
  for (const [odl, dz] of [[4000, 0], [2500, 0], [2500, 2500]]) {
    // trzy Bellatory jednej strony, salwa Atlasa w środkowego: CIWS skrajnych strzelają do rakiet lecących w środkowego
    const sc = await scenaPd({ tryb: 'wrogowie' });
    const ws = [-1800, 0, 1800].map(x => wrog(sc, x, odl, 'bellator', dz)), ids = ws.map(w => w.id);
    const W = sc.walka;
    // Cruise może przelecieć ponad pokładem. W próbie z Atlasem poniżej
    // odłączamy górne stanowiska, żeby przypisać przechwycenia dolnym CIWS.
    if (dz) for (const ok of ws) {
      const T = W.wiezeOkretu(ok);
      for (let i = 0; i < T.n; i++) if (T.def[i].grupa === OBRONA && T.def[i].gora > 0) T.zyje[i] = 0;
    }
    W.celeWskazane(sc.gracz.id, [ids[1]]); W.salwaRakiet(sc.gracz.id);
    let ff = 0, zest = 0;
    for (let k = 0; k < 900; k++) {
      sc.krok();
      for (let i = 0; i < W.nTrafien; i++) {
        const o = i * ZD_TRAF, T = W.trafienia;
        if (T[o + 9] === ciws && T[o + 10] >= 0 && ids.includes(T[o + 10])) ff++;
        if (T[o + 12] === 3) zest++;
      }
      if (k > 120 && W.male.ile === 0) break;
    }
    assert.equal(ff, 0, `${odl} j.: trafienia CIWS w okręty własnej strony`);
    assert.ok(W.licz.pdTrafienia > 0 && W.licz.pdStrzaly > W.licz.pdTrafienia, `${odl} j.: ostrzał rakiet`);
    assert.ok(zest > 0, `${odl} j. / z +${dz}: zestrzelenia ${zest}`);
  }
  // neutralny frachtowiec za rakietą (na linii strzału CIWS Atlasa): 0 trafień CIWS w niego
  {
    const sc = await scenaPd();
    const p = sc.gracz.model.ramaM.o, W = sc.walka;
    const idN = sc.dodajOkret('frachtowiec', { x: p[0], y: p[1] + 3800, z: p[2] + 700, kurs: 0, strona: 'neutralny' });
    atrapa(sc, p[0], p[1] + 2500, p[2] + 460, 0, 0, 0, 'piraci', 1e6);
    let ffN = 0;
    for (let k = 0; k < 240; k++) {
      sc.krok();
      for (let i = 0; i < W.nTrafien; i++) { const o = i * ZD_TRAF; if (W.trafienia[o + 9] === ciws && W.trafienia[o + 10] === idN) ffN++; }
    }
    assert.ok(W.licz.pdStrzaly > 30, `Atlas strzela do atrapy: ${W.licz.pdStrzaly}`);
    assert.equal(ffN, 0, 'neutralny za celem — bez trafień CIWS');
  }
  // rakiety Atlasa w locie obok jego CIWS (salwa w Bellatora): Atlas do nich nie strzela; cele wież PD — tylko wrogie
  {
    const sc = await scenaPd({ tryb: 'gracz' });
    const b = wrog(sc, 0, 7000), W = sc.walka, T = W.wiezeOkretu(sc.gracz);
    W.celeWskazane(sc.gracz.id, [b.id]); W.salwaRakiet(sc.gracz.id);
    for (let k = 0; k < 300; k++) {
      sc.krok();
      for (let i = 0; i < T.n; i++) { const s = T.pd ? T.pd.cel[i] : -1; if (s >= 0) assert.fail(`wieża PD Atlasa celuje w mały cel ${s} (własna rakieta)`); }
    }
    assert.equal(W.licz.pdStrzaly, 0, 'PD nie strzela do własnych rakiet');
  }
});

test('PD: pocisk żyje do celu z zapasem (pudło nie leci przez cały zasięg)', BEZ, async () => {
  const { PD } = await import('../src/okrety-szkielet/walka/obronaPunktowa.js');
  const { NASTAWY_GRY, bronOkretu, lotBroni } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scenaPd();
  const p = sc.gracz.model.ramaM.o, W = sc.walka;
  const a = atrapa(sc, p[0], p[1] + 1500, p[2] + 400, 0, 0, 0, 'piraci', 1e6);
  const lot = lotBroni(bronOkretu('ciws_mk1'), NASTAWY_GRY);
  let n = 0, zle = 0, krotsze = 0;
  for (let k = 0; k < 120; k++) {
    sc.krok();
    // pocisk wystrzelony w tym kroku (wiek 0, w miejscu wylotu): życie ≤ (odległość do celu + zapas) / prędkość
    for (let i = 0; i < W.n; i++) {
      if (W.wiek[i] !== 0 || W.rak[i] >= 0) continue;
      n++;
      const d = Math.hypot(a.x - W.px[i], a.y - W.py[i], a.z - W.pz[i]);
      if (W.zycie[i] > (d + PD.zapasLotu) / lot.predkosc * 1.05 + 1e-6) zle++;
      if (W.zycie[i] < lot.zycie - 1e-6) krotsze++;
    }
  }
  assert.ok(n > 20, `strzały PD: ${n}`);
  assert.equal(zle, 0, 'życie pocisku nie dłuższe niż lot do celu z zapasem');
  assert.ok(krotsze === n, `każdy krótszy niż pełny lot broni (${krotsze} / ${n})`);
});

test('PD neutralnego: frachtowiec (3 × laser PD) broni się przed rakietami W NIEGO, do cudzych nie strzela; wiązka do celu + zapas', BEZ, async () => {
  const { ZD_STRZAL, ZD_TRAF, ZD_ZESTRZELENIE, indeksBroni } = await import('../src/okrety-szkielet/walka/walka.js');
  const { PD } = await import('../src/okrety-szkielet/walka/obronaPunktowa.js');
  const { NASTAWY_GRY, bronOkretu, lotBroni } = await import('../src/okrety-szkielet/walka/bronie.js');
  const laser = indeksBroni('laser_pd_mk1'), zasL = lotBroni(bronOkretu('laser_pd_mk1'), NASTAWY_GRY).zasieg;
  const przebieg = async (wFrachtowiec) => {
    const sc = await scenaPd();
    const p = sc.gracz.model.ramaM.o, W = sc.walka;
    const idF = sc.dodajOkret('frachtowiec', { x: p[0] + 1200, y: p[1] + 2200, z: p[2], kurs: 0, strona: 'neutralny' });
    W.obronaOkretu(idF, true);   // frachtowiec bez AI = bierna kukła (PD wyłączona) — test mierzy jego laser PD, więc jawnie
    const b = wrog(sc, 0, 7000);
    const cel = wFrachtowiec ? idF : sc.gracz.id;
    W.celeWskazane(b.id, [cel]); W.salwaRakiet(b.id);
    const r = { strzalyF: 0, zest: 0, wiazki: [], zestF: 0 };
    for (let k = 0; k < 900; k++) {
      sc.krok();
      for (let i = 0; i < W.nStrzalow; i++) {
        const o = i * ZD_STRZAL, S = W.strzaly;
        if (S[o + 10] === idF && S[o + 9] === laser) { r.strzalyF++; r.wiazki.push(Math.hypot(S[o + 12] - S[o], S[o + 13] - S[o + 1], S[o + 14] - S[o + 2])); }
      }
      for (let i = 0; i < W.nTrafien; i++) if (W.trafienia[i * ZD_TRAF + 12] === ZD_ZESTRZELENIE && W.trafienia[i * ZD_TRAF + 13] === idF) r.zestF++;
      if (k > 120 && W.male.ile === 0) break;
    }
    return r;
  };
  const wNiego = await przebieg(true);
  assert.ok(wNiego.strzalyF > 2, `frachtowiec strzela do rakiet w niego: ${wNiego.strzalyF}`);
  // zestrzeleń zwykle brak: laser PD bije rakiety × 0,5 (8 obrażeń na trafienie wobec 60 punktów życia Cruise) — balans
  // wiązka PD: do celu + zapas, nie do pełnego zasięgu (pudło nie świeci we wrogi kadłub za rakietą)
  assert.ok(wNiego.wiazki.every((d) => d < zasL - 50), `wiązki krótsze niż zasięg ${zasL}: najdłuższa ${Math.max(...wNiego.wiazki).toFixed(0)}`);
  void PD;
  const obok = await przebieg(false);
  assert.equal(obok.strzalyF, 0, 'rakiety lecące w Atlasa obok neutralnego — neutralny nie strzela');
});

test('PD biernej kukły (okręt NPC bez AI) wyłączona; gracz i okręt z AI — bez zmian; narzędzia włączają jawnie', BEZ, async () => {
  const { obronaAktywna } = await import('../src/okrety-szkielet/walka/obronaPunktowa.js');
  const sc = await scenaPd({ tryb: 'wszyscy' });
  const W = sc.walka, p = sc.gracz.model.ramaM.o;
  const kId = sc.dodajOkret('bellator', { x: p[0] + 1700, y: p[1], z: p[2], kurs: 0, strona: 'neutralny' });
  const kukla = sc.okrety.find((q) => q.id === kId), zAi = wrog(sc, 0, 9000);
  assert.equal(obronaAktywna(W, sc.gracz, false), true, 'gracz');
  assert.equal(obronaAktywna(W, zAi, false), true, 'okręt z AI');
  assert.equal(obronaAktywna(W, kukla, false), false, 'bierna kukła');
  // salwa okrętu z AI W BIERNĄ KUKŁĘ: jej CIWS milczy (z obroną jawnie włączoną — strzela: drugi przebieg)
  const strzalyKukly = () => W.wiezeOkretu(kukla).pd?.strzaly | 0;
  const s0 = strzalyKukly();
  const T = W.wiezeOkretu(zAi);
  for (let i = 0; i < T.n; i++) if (T.def[i].grupa === RAKIETY) T.przel[i] = 0;
  W.celeWskazane(zAi.id, [kId]); W.salwaRakiet(zAi.id);
  for (let k = 0; k < 600; k++) { sc.krok(); if (k > 120 && W.male.ile === 0) break; }
  assert.equal(strzalyKukly() - s0, 0, 'CIWS biernej kukły milczy');
  W.obronaOkretu(kId, true);
  for (let i = 0; i < T.n; i++) if (T.def[i].grupa === RAKIETY) T.przel[i] = 0;
  W.salwaRakiet(zAi.id);
  for (let k = 0; k < 600; k++) { sc.krok(); if (k > 120 && W.male.ile === 0) break; }
  assert.ok(strzalyKukly() - s0 > 5, `kukła z obroną jawnie strzela: ${strzalyKukly() - s0}`);
  assert.equal(obronaAktywna(W, kukla, false), true, 'jawnie włączona');
  W.obronaOkretu(kId, false);
  assert.equal(obronaAktywna(W, kukla, false), false);
});
