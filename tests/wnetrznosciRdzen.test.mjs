// NOWA GRA — „WNĘTRZNOŚCI” OKRĘTU W RDZENIU (`src/okrety-szkielet/wnetrznosci/`): rdzeń reaktora (co do niego dochodzi,
// a co nie), śmierć od rdzenia i wybuch reaktora w symulacji, zerwany szkielet komory, silniki → ciąg, wrak milczy,
// gracz zniszczony, wyłączone = jak dawniej, kanał migawki do lustra, brak alokacji w kroku.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const BEZ = { skip: saDaneOkretow ? false : 'brak danych okrętów w assets/statki-szkielet' };

async function zModulow() {
  const WN = await import('../src/okrety-szkielet/wnetrznosci/wnetrznosci.js');
  const { PRZYCZYNA } = await import('../src/okrety-szkielet/plyty/mocowania.js');
  const MG = await import('../src/okrety-szkielet/migawka.js');
  return { ...WN, PRZYCZYNA, ...MG };
}

/** Scena: Atlas + Bellator (kukła działająca), wnętrzności wł. */
async function scena(wl = true, kukly = ['bellator']) {
  const sc = await scenaAi('atlas', kukly);
  sc.wnetrznosci.ustaw(wl);
  return sc;
}

/** Strzał ciężki (Yamato 450) z prawej burty (−Y ramy M) w punkt (x, z) ramy M celu. */
const strzalBurta = (sc, cel, x, y0, z, bron = 'ciezka') => sc.strzelM(bron, x, y0, z, 0, 1, 0, cel);

test('rdzeń: Yamato przez burtę w komorę → śmierć od rdzenia i wybuch reaktora (belki, płyty w locie, zdarzenie)', BEZ, async () => {
  const { wnetrznosciModelu, TYP_WN, ZD_WN } = await zModulow();
  const sc = await scena(true);
  const cel = sc.kukly[0];
  const R = wnetrznosciModelu(cel.d, cel.sz, cel.model.P0).rdzen;
  const zerw0 = cel.zerwLicz, pl0 = cel.stan.licz.oderwane;
  let n = 0, rdzenDmg = 0, zd = null;
  for (; n < 40 && !cel.zniszczony; n++) {
    const w = strzalBurta(sc, cel, R.x + ((n % 3) - 1) * 3, -400, R.z + ((n >> 1) % 3 - 1) * 3);
    rdzenDmg += w.rdzen || 0;
    sc.krok();
    if (sc.wnetrznosci.nZd) zd = sc.wnetrznosci.zd.slice(0, sc.wnetrznosci.nZd * ZD_WN);
  }
  assert.ok(cel.zniszczony, `Bellator nie zginął po ${n} strzałach (rdzeń ${cel.wn?.hp})`);
  assert.equal(cel.wrakPowod, 'rdzeń reaktora');
  assert.equal(cel.dzialajacy, false);
  assert.ok(n >= 3 && n <= 30, `trafienia Yamato do śmierci: ${n}`);
  assert.ok(rdzenDmg >= R.hp, `energia w rdzeniu ${rdzenDmg}`);
  assert.ok(zd && zd[0] === TYP_WN.RDZEN && zd[1] === cel.id, 'zdarzenie RDZEN');
  // fala wybuchu w `falaKroki` krokach
  for (let i = 0; i < 90; i++) sc.krok();
  assert.ok(cel.wybuchBelki > 50, `wybuch reaktora zerwał ${cel.wybuchBelki} belek`);
  assert.ok(cel.wybuchPlyty > 100, `wybuch reaktora oderwał ${cel.wybuchPlyty} płyt`);
  assert.ok(cel.zerwLicz > zerw0 + 50 && cel.stan.licz.oderwane > pl0 + 100);
  assert.ok(cel.stan.wolne.length > 100, 'płyty lecą jako płyty (lot analityczny)');
  // okolica rozerwana: kadłub traci węzły ciała głównego (rozpad szkieletu wokół komory)
  assert.ok(cel.model.bodies[0].activeNodes < 0.8 * cel.wezly0, `węzły ciała głównego ${cel.model.bodies[0].activeNodes} / ${cel.wezly0}`);
});

test('rdzeń: lekka broń przez poszycie nie dochodzi; strzał obok komory i wyłączone wnętrzności — rdzeń cały', BEZ, async () => {
  const { wnetrznosciModelu } = await zModulow();
  const sc = await scena(true);
  const cel = sc.kukly[0];
  const R = wnetrznosciModelu(cel.d, cel.sz, cel.model.P0).rdzen;
  // Tempest (12) w komorę przez burtę: płyty i belki zjadają energię
  let lekka = 0;
  for (let i = 0; i < 30; i++) { lekka += strzalBurta(sc, cel, R.x, -400, R.z, 'lekka').rdzen || 0; sc.krok(); }
  assert.equal(lekka, 0, `lekka broń doszła do rdzenia: ${lekka}`);
  // Yamato w dziób, tor nie przecina komory
  let obok = 0;
  for (let i = 0; i < 10; i++) { obok += strzalBurta(sc, cel, R.x + 200, -400, R.z).rdzen || 0; sc.krok(); }
  assert.equal(obok, 0);
  assert.equal(cel.zniszczony, false);
  // wyłączone: ten sam ostrzał w komorę nie rusza rdzenia ani nie daje zdarzeń
  const sc2 = await scena(false);
  const c2 = sc2.kukly[0];
  for (let i = 0; i < 25; i++) { strzalBurta(sc2, c2, R.x, -400, R.z); sc2.krok(); assert.equal(sc2.wnetrznosci.nZd, 0); }
  assert.equal(c2.zniszczony, false);
  assert.equal(c2.wn, null, 'wyłączone — stan wnętrzności nie powstaje');
});

test('rdzeń: zerwany szkielet komory (taran, cięcie) niszczy rdzeń', BEZ, async () => {
  const { wnetrznosciModelu, WNETRZNOSCI } = await zModulow();
  const sc = await scena(true);
  const cel = sc.kukly[0];
  const K = Array.from(wnetrznosciModelu(cel.d, cel.sz, cel.model.P0).komora);
  assert.ok(K.length >= 8);
  // mniej niż próg — rdzeń żyje
  const pol = K.slice(0, Math.floor(K.length * WNETRZNOSCI.komoraZerwane) - 1);
  cel.model.zerwijBelki(pol); for (const e of pol) cel.zerw[e] = 1;
  sc.krok();
  assert.equal(cel.zniszczony, false);
  cel.model.zerwijBelki(K); for (const e of K) cel.zerw[e] = 1;
  sc.krok();
  assert.equal(cel.zniszczony, true);
  assert.equal(cel.wrakPowod, 'rdzeń reaktora');
});

test('silniki: oderwane po jednej burcie — mniej ciągu i znos, wszystkie — dryf; wył. — pełny ciąg', BEZ, async () => {
  const { PRZYCZYNA } = await zModulow();
  async function lot(tryb, wl = true) {
    const sc = await scena(wl);
    const g = sc.gracz;
    g.ustawPoze(0, -20000, 0, Math.PI / 2);
    const s = sc.wnetrznosci.stan(g), S = s.W.silniki;
    for (let i = 0; i < S.n; i++) if (tryb === 'wszystkie' || (tryb === 'lewa' && S.y[i] > 1)) g.stan.oderwij(g.model, S.o[i], PRZYCZYNA.BRON, 0, 0, -5, 0);
    sc.krok();
    const b = g.model.bodies[0], x0 = b.pos.x, y0 = b.pos.y;
    sc.wejscie.naprzod = true;
    for (let i = 0; i < 300; i++) sc.krok();
    return { s, naprzod: b.pos.y - y0, wBok: b.pos.x - x0 };
  }
  const pelny = await lot('komplet'), lewa = await lot('lewa'), brak = await lot('wszystkie'), wyl = await lot('wszystkie', false);
  assert.equal(pelny.s.udzial, 1);
  assert.ok(lewa.s.udzial > 0.4 && lewa.s.udzial < 0.9, `udział ciągu ${lewa.s.udzial}`);
  assert.ok(lewa.naprzod < 0.85 * pelny.naprzod, `droga ${lewa.naprzod} vs ${pelny.naprzod}`);
  assert.ok(Math.abs(lewa.wBok) > 30, `znos w bok ${lewa.wBok}`);
  assert.ok(Math.abs(pelny.wBok) < 1);
  assert.equal(brak.s.udzial, 0);
  assert.ok(Math.abs(brak.naprzod) < 1, `bez silników okręt dryfuje (${brak.naprzod})`);
  assert.ok(Math.abs(wyl.naprzod - pelny.naprzod) < 1, 'wyłączone wnętrzności — pełny ciąg mimo oderwanych silników');
});

test('wrak milczy: zniszczony NPC i zniszczony gracz nie strzelają; gracz bez lotu, AI go nie celuje', BEZ, async () => {
  const { wnetrznosciModelu } = await zModulow();
  const sc = await scena(true);
  const cel = sc.kukly[0], g = sc.gracz;
  // gracz: rdzeń w zero → zniszczony
  const s = sc.wnetrznosci.stan(g); s.hp = 0;
  sc.krok();
  assert.equal(g.zniszczony, true);
  assert.equal(g.wrakPowod, 'rdzeń reaktora');
  const strzaly0 = g.strzalyLicz;
  sc.walka.ogien(g.id, 2, true, { okret: cel.id, lokalny: [0, 0, 10] });
  const lot0 = sc.lot.kroki;
  sc.wejscie.naprzod = true;
  for (let i = 0; i < 120; i++) sc.krok();
  assert.equal(g.strzalyLicz, strzaly0, 'zniszczony gracz nie strzela');
  assert.equal(sc.lot.kroki, lot0, 'zniszczony gracz nie leci (model lotu stoi — wrak dryfuje z pędem wybuchu)');
  // NPC z AI: gracz zniszczony nie jest celem
  sc.ai.rozkaz('wlacz', cel.id, true);
  for (let i = 0; i < 60; i++) sc.krok();
  assert.notEqual(cel.ai.m.celId, g.id, 'AI nie celuje zniszczonego gracza');
  // NPC zniszczony od rdzenia: nie strzela
  const R = wnetrznosciModelu(cel.d, cel.sz, cel.model.P0).rdzen;
  sc.wnetrznosci.stan(cel).hp = 0; sc.krok();
  assert.equal(cel.zniszczony, true);
  const sN = cel.strzalyLicz;
  sc.walka.ogien(cel.id, 1, true, { punkt: [0, 0, 0] });
  for (let i = 0; i < 120; i++) sc.krok();
  assert.equal(cel.strzalyLicz, sN);
  void R;
});

test('migawka: stan wnętrzności i zdarzenia kroku trafiają do lustra', BEZ, async () => {
  const { zbierzKrok, zastosujKrok, TYP_WN, STAN_WN } = await zModulow();
  const sc = await scena(true);
  const lustro = await scenaAi('atlas', ['bellator'], { lustro: true });
  const cel = sc.kukly[0];
  sc.wnetrznosci.stan(cel).hp = 0;
  sc.krok();
  const k = zbierzKrok(sc, 0);
  assert.ok(k.wn && k.wn.stan.length === sc.okrety.length * STAN_WN);
  zastosujKrok(lustro, k);
  const oL = lustro.kukly[0];
  assert.equal(oL.zniszczony, true);
  assert.equal(oL.wnStan.rdzenZniszczony, true);
  assert.equal(oL.wnStan.kadlub, 0);
  assert.equal(lustro.wnetrznosci.wl, true);
  assert.equal(lustro.wnetrznosci.zdKroku[0], TYP_WN.RDZEN);
  assert.equal(lustro.gracz.wnStan.ciag, 1);
});

test('kadłub: nadcięcie zmienia migawkę bez oderwania płyty, przełącznik i reset nie zostawiają starego odczytu', BEZ, async () => {
  const { zbierzKrok, zastosujKrok } = await zModulow();
  const sc = await scena(), lustro = await scenaAi('atlas', ['bellator'], { lustro: true });
  const krok = () => { sc.krok(); zastosujKrok(lustro, zbierzKrok(sc, 0)); };
  krok();
  const c = sc.kukly[0], l = lustro.kukly[0];
  assert.equal(l.wnStan.kadlub, 1);
  const w = sc.strzelM('lekka', -150, 0, 400, 0, 0, -1, c);
  assert.ok(w.traf && !w.oderwane.length && !w.belkiZerwane);
  krok();
  assert.ok(c.wn.kadlub > 0.99 && c.wn.kadlub < 1);
  assert.equal(l.wnStan.kadlub, c.wn.kadlub);
  const po = c.wn.kadlub;
  krok();
  assert.equal(c.wn.kadlub, po, 'bez kolejnego trafienia ubytek nie nalicza się ponownie');
  sc.wnetrznosci.ustaw(false); krok();
  assert.equal(l.wnStan.kadlub, null);
  sc.wnetrznosci.ustaw(true); krok();
  assert.equal(l.wnStan.kadlub, po);
  sc.reset(); sc.krok();
  assert.equal(sc.kukly[0].wn.kadlub, 1);
});

test('wybuch na kilku płytach nie dodaje ich energii do przebicia po torze', BEZ, async () => {
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  const rakieta = bronOkretu('missile_rack');
  for (const bron of [rakieta, { ...rakieta, falaWewnatrz: null }]) {
    const sc = await scena(), c = sc.kukly[0];
    const traf = sc._promien(c, -150, 0, 400, 0, 0, -1);
    const hp = c.stan.hp[traf.o], poch = Math.min(hp, bron.obrazenia * c.stan.pochlanianie[traf.o]);
    const w = sc._trafienie(c, traf, bron, traf.rd, 0, 0);
    assert.ok(w.pochloniete > poch, 'fala objęła również sąsiednie płyty');
    assert.equal(w.reszta, bron === rakieta ? 0 : bron.obrazenia - poch);
  }
});

test('Bellator dziobem z 5 km: pełna salwa rakiet Atlasa otwiera pancerz i nie przebija się wprost do reaktora', BEZ, async () => {
  const { NASTAWY_GRY } = await import('../src/okrety-szkielet/walka/bronie.js');
  const { DT } = await import('../src/okrety-szkielet/stale.js');
  const sc = await scena(), c = sc.kukly[0], g = sc.gracz, p = g.model.bodies[0].pos, W = sc.walka;
  c.ustawPoze(p.x + 5000, p.y, p.z, Math.PI);
  sc.tarczeWl = true;
  W.ustawNastawy(NASTAWY_GRY);
  W.ustawObrone('wszyscy'); W.obronaOkretu(c.id, true);
  for (let i = 0; i < 1.5 / DT; i++) sc.krok();
  W.celeWskazane(g.id, [c.id]); W.salwaRakiet(g.id);
  for (let i = 0; i < 9 / DT; i++) sc.krok();
  assert.equal(W.licz.rakWystrzelone, 57);
  assert.ok(W.licz.rakTarcza > 0 && W.licz.rakKadlub > 0);
  assert.ok(c.stan.licz.oderwane > 100 && c.wn.kadlub < 0.9, 'rakiety muszą wyrwać poszycie');
  assert.ok(c.wn.kadlub > 0 && c.wn.hp > 0 && c.dzialajacy, c.wrakPowod);
});

test('Bellator burtą: kilka salw samego Yamato w jeden punkt rozbija kadłub mimo sprawnego reaktora', BEZ, async () => {
  const { GRUPY, NASTAWY_GRY, bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  const { ZD_STRZAL, indeksBroni } = await import('../src/okrety-szkielet/walka/walka.js');
  const { DT } = await import('../src/okrety-szkielet/stale.js');
  const { TYP_WN, ZD_WN } = await zModulow();
  const sc = await scena(), c = sc.kukly[0], g = sc.gracz, p = g.model.bodies[0].pos, W = sc.walka;
  c.ustawPoze(p.x + 3000, p.y, p.z, Math.PI / 2);
  W.ustawNastawy(NASTAWY_GRY);
  const yamato = bronOkretu('special_yamato_cannon'), bi = indeksBroni(yamato.id);
  const okres = yamato.przeladowanie / DT;
  for (let i = 0; i < 1.5 / DT; i++) sc.krok();
  W.ogien(g.id, GRUPY.BATERIA, true, { okret: c.id, lokalny: [180, 0, 0] });
  // Wieże przeładowują się z rozrzutem. Grupujemy strzały rozdzielone krótkimi odstępami.
  let ostatni = -Infinity, salwy = 0;
  for (let k = 0; k < 6 * okres && c.dzialajacy; k++) {
    sc.krok();
    for (let i = 0; i < W.nStrzalow; i++) {
      const o = i * ZD_STRZAL;
      if (W.strzaly[o + 9] !== bi || W.strzaly[o + 10] !== g.id) continue;
      if (k - ostatni > okres / 2) salwy++;
      ostatni = k;
    }
  }
  assert.ok(salwy >= 3 && salwy <= 5, `salwy do wraku: ${salwy}`);
  assert.equal(c.wrakPowod, 'utrata nośności kadłuba');
  assert.ok(c.zerwLicz > 0, 'ciężkie działa zrywają belki');
  assert.equal(c.wn.hp, c.wn.hpMax); assert.equal(c.wn.kadlub, 0);
  assert.equal(c.zniszczony, true); assert.equal(c.dzialajacy, false);
  const wn = sc.wnetrznosci;
  assert.ok(wn.zd.subarray(0, wn.nZd * ZD_WN).some((v, i) => i % ZD_WN === 0 && v === TYP_WN.SMIERC));
  for (let i = 0; i < 10; i++) sc.krok();
  assert.equal(wn.licz.smierci, 1); assert.equal(wn.licz.rdzenZniszczone, 0);
});

test('krok wnętrzności bez alokacji w stanie ustalonym', BEZ, async () => {
  const sc = await scena(true, ['bellator', 'iron-skull']);
  for (let i = 0; i < 30; i++) sc.krok();
  const W = sc.wnetrznosci, s = { ciag: 1, momentCiagu: 0, znosCiagu: 0, obrotK: 1, momentMaks: 0.8 };
  const f = () => { W.poczatekKroku(); W.krok(); W.ciagLotu(sc.gracz, s); };
  // próg 4 KB na 1000 wywołań: sam pomiar ma ~1,5 KB narzutu; alokacja na wywołanie (≥ 16 B) daje ≥ 16 KB
  const b = await untilSteady(() => allocatedBytes(f, 1000), (x) => x < 4096, { warm: () => { for (let i = 0; i < 3000; i++) f(); } });
  assert.ok(b < 4096, `alokacje kroku wnętrzności: ${b} B na 1000`);
});

test('rozszczelnienie: płyty nad wnętrzem → wyrwy z normalną na zewnątrz; limity i zapas powietrza', BEZ, async () => {
  const { TYP_WN, ZD_WN, WNETRZNOSCI } = await zModulow();
  const sc = await scena(true);
  const cel = sc.kukly[0];
  const wyrwy = [];
  for (let i = 0; i < 600; i++) {
    // pokład z góry, z dala od komory (x < −60), co 3 kroki
    if (i % 3 === 0) sc.strzelM('ciezka', -230 + (i % 9) * 20, ((i * 7) % 5 - 2) * 30, 400, 0, 0, -1, cel);
    sc.krok();
    const W = sc.wnetrznosci;
    assert.ok(W._wyrwyKroku <= WNETRZNOSCI.wyrwyNaKrok);
    for (let k = 0; k < W.nZd; k++) if (W.zd[k * ZD_WN] === TYP_WN.WYRWA) wyrwy.push({ t: sc.czas, n: Array.from(W.zd.slice(k * ZD_WN + 9, k * ZD_WN + 12)) });
    if (cel.zniszczony) break;
  }
  assert.ok(wyrwy.length >= 2, `wyrwy: ${wyrwy.length}`);
  for (let i = 1; i < wyrwy.length; i++) assert.ok(wyrwy[i].t - wyrwy[i - 1].t >= WNETRZNOSCI.wyrwaOdstep - 1e-9, 'odstęp wyrw okrętu');
  // pokład z góry — normalna z dodatnim pionem (na zewnątrz kadłuba)
  assert.ok(wyrwy.filter((w) => w.n[2] > 0.3).length >= 1, JSON.stringify(wyrwy.map((w) => w.n.map((v) => +v.toFixed(2)))));
  const maks = Math.floor((1 + 1e-9) / WNETRZNOSCI.wyrwaKoszt) + 1;
  assert.ok(wyrwy.length <= maks, `zapas powietrza ogranicza wyrwy: ${wyrwy.length} ≤ ${maks}`);
  assert.ok(cel.wn.powietrze < 1 && cel.wn.powietrze >= 0);
});

test('urwane stanowisko: wieża ginie z gniazdem → zdarzenie z rodzajem zawartości i impuls; zniszczony okręt — cisza', BEZ, async () => {
  const { TYP_WN, ZD_WN, rodzajStanowiska } = await zModulow();
  const { wiezeModelu } = await import('../src/okrety-szkielet/walka/gniazda.js');
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  assert.equal(rodzajStanowiska(bronOkretu('missile_rack')), 2);
  assert.equal(rodzajStanowiska(bronOkretu('laser_pd_mk1')), 1);
  assert.equal(rodzajStanowiska(bronOkretu('railgun_mk2')), 0);
  const sc = await scena(true);
  const cel = sc.kukly[0];
  sc.krok();
  const W = wiezeModelu(cel.d), w = W.find((q) => q.gora > 0);
  const pl0 = cel.stan.licz.oderwane;
  let zd = null;
  for (let i = 0; i < 30 && !zd; i++) {
    sc.strzelM('ciezka', w.p[0], w.p[1], w.p[2] + 300, 0, 0, -1, cel);
    sc.krok();
    const Z = sc.wnetrznosci;
    for (let k = 0; k < Z.nZd; k++) if (Z.zd[k * ZD_WN] === TYP_WN.STANOWISKO) zd = Array.from(Z.zd.slice(k * ZD_WN, (k + 1) * ZD_WN));
  }
  assert.ok(zd, 'zdarzenie urwanego stanowiska');
  assert.ok(Math.floor(zd[8] / 1000) >= 0 && Math.floor(zd[8] / 1000) <= 2 && zd[8] % 1000 >= 15);
  assert.ok(zd[11] > 0.5, 'wieża górna — wybuch w górę');
  assert.ok(cel.stan.licz.oderwane > pl0, 'impuls rozrywa sąsiednie płyty');
  // zniszczony okręt: wieże giną w wybuchu reaktora bez zdarzeń stanowisk
  sc.wnetrznosci.stan(cel).hp = 0;
  let st = 0;
  for (let i = 0; i < 30; i++) { sc.krok(); const Z = sc.wnetrznosci; for (let k = 0; k < Z.nZd; k++) if (Z.zd[k * ZD_WN] === TYP_WN.STANOWISKO) st++; }
  assert.equal(st, 0);
});

test('reset: zdarzenia sprzed resetu nie idą w wyniku rozkazu; martwy okręt po resecie żyje', BEZ, async () => {
  const sc = await scena(true);
  sc.wnetrznosci.stan(sc.kukly[0]).hp = 0;
  sc.krok();
  assert.ok(sc.wnetrznosci.nZd > 0);
  sc.reset();
  assert.equal(sc.wnetrznosci.nZd, 0, 'reset czyści zdarzenia kroku');
  assert.equal(sc.kukly[0].zniszczony, false);
  assert.equal(sc.wnetrznosci.wl, true, 'przełącznik przeżywa reset');
});

test('wrak nie wybucha drugi raz: po rozpadzie i z trybu „wraki” rdzeń, wyrwy i stanowiska milczą', BEZ, async () => {
  const { wnetrznosciModelu, TYP_WN, ZD_WN } = await zModulow();
  const sc = await scena(true);
  const cel = sc.kukly[0];
  sc.ustawKukly('wraki');
  const R = wnetrznosciModelu(cel.d, cel.sz, cel.model.P0).rdzen;
  let zd = 0;
  for (let i = 0; i < 30; i++) { strzalBurta(sc, cel, R.x, -400, R.z); sc.krok(); zd += sc.wnetrznosci.nZd; }
  assert.equal(zd, 0, 'wrak z trybu „wraki” — bez zdarzeń');
  assert.equal(cel.zniszczony, false);
  // śmierć przez rozpad, potem rdzeń w zero — bez wybuchu reaktora
  const sc2 = await scena(true);
  const c2 = sc2.kukly[0];
  sc2.wnetrznosci.smierc(c2, 'test');
  sc2.wnetrznosci.stan(c2).hp = 0;
  const typy = [];
  for (let i = 0; i < 5; i++) { sc2.krok(); for (let k = 0; k < sc2.wnetrznosci.nZd; k++) typy.push(sc2.wnetrznosci.zd[k * ZD_WN]); }
  assert.ok(!typy.includes(TYP_WN.RDZEN), 'wrak po rozpadzie nie wybucha reaktorem');
});

test('komora z bieżących belek: kadłub pęknięty z reaktorem w odciętej części — komora nietrafialna', BEZ, async () => {
  const { wnetrznosciModelu } = await zModulow();
  const sc = await scena(true);
  const cel = sc.kukly[0];
  const W = sc.wnetrznosci, s = W.stan(cel), R = wnetrznosciModelu(cel.d, cel.sz, cel.model.P0).rdzen;
  const c = [0, 0, 0];
  assert.ok(W._srodekKomory(cel, s, c));
  assert.ok(Math.hypot(c[0] - R.x, c[1] - R.y, c[2] - R.z) < 5, 'w spoczynku — miejsce z tabeli');
  assert.ok(W.tRdzenia(cel, [R.x, -400, R.z], [0, 1, 0]) > 0);
  // „kadłub pękł”: węzły komory poza ciałem głównym
  const orig = cel.model.indeksCiala.bind(cel.model);
  const wezlyKomory = new Set(); for (const e of s.W.komora) { wezlyKomory.add(cel.sz.a[e]); wezlyKomory.add(cel.sz.b[e]); }
  cel.model.indeksCiala = (k) => (wezlyKomory.has(k) ? 1 : orig(k));
  assert.equal(W._srodekKomory(cel, s, c), false);
  assert.ok(Number.isNaN(W.tRdzenia(cel, [R.x, -400, R.z], [0, 1, 0])));
  assert.equal(W.poTrafieniu(cel, { wybuch: 55, obrazenia: 1000 }, 900, R.x, R.y, R.z), 0);
  cel.model.indeksCiala = orig;
});

test('rakieta: wybuch dochodzi do komory przez szkielet (droga), liczony raz — większe z toru i wybuchu', BEZ, async () => {
  const { wnetrznosciModelu } = await zModulow();
  const sc = await scena(true, ['frachtowiec']);
  const cel = sc.kukly[0], W = sc.wnetrznosci, s = W.stan(cel);
  const R = wnetrznosciModelu(cel.d, cel.sz, cel.model.P0).rdzen, rak = { wybuch: 55, obrazenia: 1000 };
  // punkt na burcie przy maszynowni: wybuch przez szkielet słabszy niż w linii prostej
  const pb = [R.x, cel.d.obrys.y0 + 2, R.z];
  const d = Math.max(0, Math.hypot(pb[0] - R.x, pb[1] - R.y, pb[2] - R.z) - R.r), f = 1 - d / rak.wybuch;
  const prosto = rak.obrazenia * 0.6 * f * f;
  const hp0 = s.hp;
  const dm = W.poTrafieniu(cel, rak, 0, pb[0], pb[1], pb[2]);
  assert.ok(dm < prosto, `szkielet zjada część wybuchu: ${dm.toFixed(0)} < ${prosto.toFixed(0)}`);
  // tor większy niż wybuch — liczony tylko tor
  s.hp = hp0;
  const dm2 = W.poTrafieniu(cel, rak, 400, pb[0], pb[1], pb[2]);
  assert.equal(dm2, Math.max(400, dm));
});

test('silniki: moment z niesymetrii nie przeważa sterów; NPC z połową silników nie wpada w wirowanie', BEZ, async () => {
  const { PRZYCZYNA } = await zModulow();
  const { utworzLot, krokLotu, wejscieLotu } = await import('../src/okrety-szkielet/lot.js');
  // model lotu: moment na suficie, ster przeciw — obrót idzie w stronę steru
  const s = utworzLot({ x: 0, y: 0, z: 0, kurs: 0 }), w = wejscieLotu();
  s.ciag = 0.4; s.obrotK = 0.76; s.momentCiagu = -1; s.znosCiagu = 0; s.momentMaks = Math.min(0.8, 0.9 * s.obrotK);
  w.naprzod = true; w.dopalacz = true; w.prawo = true;
  for (let i = 0; i < 120; i++) krokLotu(s, w, 1 / 60);
  assert.ok(s.omega < 0, `ster w prawo wygrywa z momentem w lewo (ω ${s.omega.toFixed(3)})`);
  // NPC Bellator z AI bez silników prawej burty: leci na gracza, prędkość kątowa w limicie
  const sc = await scena(true);
  const g = sc.gracz, cel = sc.kukly[0];
  g.ustawPoze(0, -6000, 0, Math.PI / 2);
  const st = sc.wnetrznosci.stan(cel), S = st.W.silniki;
  for (let i = 0; i < S.n; i++) if (S.y[i] < -1) cel.stan.oderwij(cel.model, S.o[i], PRZYCZYNA.BRON, 0, 0, -5, 0);
  sc.ai.rozkaz('wlacz', cel.id, true);
  const b = cel.model.bodies[0], d0 = Math.hypot(b.pos.x - g.model.bodies[0].pos.x, b.pos.y - g.model.bodies[0].pos.y);
  let wMax = 0;
  for (let i = 0; i < 600; i++) { sc.krok(); wMax = Math.max(wMax, Math.abs(b.angVel.z)); }
  const d1 = Math.hypot(b.pos.x - g.model.bodies[0].pos.x, b.pos.y - g.model.bodies[0].pos.y);
  assert.ok(st.udzial < 0.7, `udział ciągu ${st.udzial}`);
  const turnRate = cel.ai.lot.spec.turnRate * Math.PI / 180;
  assert.ok(wMax <= turnRate * 1.05, `ω max ${wMax.toFixed(3)} ≤ ${turnRate.toFixed(3)}`);
  assert.ok(d1 < d0 - 300, `podchodzi do celu: ${d0.toFixed(0)} → ${d1.toFixed(0)}`);
});

test('gracz: śmierć przez rozpad; śmierć w hipercruise — napęd staje, dysze gasną, prędkość w limicie; bez silników — bez skoku', BEZ, async () => {
  const { PRZYCZYNA, TYP_WN, ZD_WN } = await zModulow();
  const { utworzNapedSceny } = await import('../src/okrety-szkielet/naped/wpiecie.js');
  const { BLOKADA_SILNIKOW } = await import('../src/okrety-szkielet/naped/automat.js');
  // rozpad gracza
  const sc = await scena(true);
  const g = sc.gracz, sz = g.sz;
  const glowne = []; for (let e = 0; e < sz.a.length; e++) if (sz.klasa[e] === 0) glowne.push(e);
  g.model.zerwijBelki(glowne); for (const e of glowne) g.zerw[e] = 1;
  const typy = [];
  for (let i = 0; i < 30 && !g.zniszczony; i++) { sc.krok(); for (let k = 0; k < sc.wnetrznosci.nZd; k++) typy.push(sc.wnetrznosci.zd[k * ZD_WN]); }
  assert.equal(g.zniszczony, true, 'gracz ginie przez rozpad');
  assert.ok(typy.includes(TYP_WN.SMIERC));
  // śmierć w hipercruise'ie
  const sc2 = await scena(true);
  sc2.naped = utworzNapedSceny(sc2);
  const g2 = sc2.gracz;
  g2.ustawPoze(0, -30000, 0, -Math.PI / 2);
  sc2.naped.rozkaz('hiper');
  for (let i = 0; i < 400; i++) sc2.krok();
  assert.notEqual(sc2.naped.hc.state, 'idle', 'hipercruise w toku');
  sc2.wejscie.lewo = true;
  sc2.wnetrznosci.stan(g2).hp = 0;
  for (let i = 0; i < 3; i++) sc2.krok();
  assert.equal(g2.zniszczony, true);
  assert.equal(sc2.naped.hc.state, 'idle', 'automat napędu przerwany');
  assert.equal(sc2.naped.wyj.duch, false);
  assert.equal(sc2.sterDysz.obrot, 0, 'dysze zgaszone');
  const v = g2.model.bodies[0].vel;
  assert.ok(Math.hypot(v.x, v.y, v.z) <= sc2.lot.spec.maxSpeed + 60, `wrak nie leci z prędkością hipercruise'u: ${Math.hypot(v.x, v.y, v.z).toFixed(0)}`);
  // bez silników: skok i hipercruise nie startują
  const sc3 = await scena(true);
  sc3.naped = utworzNapedSceny(sc3);
  const g3 = sc3.gracz, S = sc3.wnetrznosci.stan(g3).W.silniki;
  for (let i = 0; i < S.n; i++) g3.stan.oderwij(g3.model, S.o[i], PRZYCZYNA.BRON, 0, 0, -5, 0);
  sc3.krok(); sc3.krok();
  assert.equal(sc3.naped.rozkaz('hiper'), BLOKADA_SILNIKOW);
  assert.equal(sc3.naped.rozkaz('warp'), BLOKADA_SILNIKOW);
  for (let i = 0; i < 30; i++) sc3.krok();
  assert.equal(sc3.naped.hc.state, 'idle');
});

test('styk z tarczami i kierowaniem ognia: pocisk na polu nie dochodzi do rdzenia; martwy gracz bez pola i bez salwy', BEZ, async () => {
  const { wnetrznosciModelu } = await zModulow();
  const sc = await scena(true);
  sc.ustawTarcze(true);
  const g = sc.gracz, cel = sc.kukly[0];
  const R = wnetrznosciModelu(cel.d, cel.sz, cel.model.P0).rdzen;
  for (let i = 0; i < 240; i++) sc.krok();             // rozruch pól
  assert.ok(cel.tarcza && cel.tarcza.blokuje(), 'pole Bellatora stoi');
  // bateria gracza w komorę Bellatora, póki pole blokuje: trafienia zatrzymuje pole — rdzeń cały
  sc.walka.ogien(g.id, 2, true, { okret: cel.id, lokalny: [R.x, R.y, R.z] });
  let kroki = 0;
  while (cel.tarcza.blokuje() && kroki < 600) { sc.krok(); kroki++; }
  assert.equal(sc.wnetrznosci.licz.rdzenTrafienia, 0, `pole przepuściło energię do rdzenia (${kroki} kroków ognia)`);
  sc.walka.ogien(g.id, 2, false);
  // martwy gracz: pole gaśnie, salwa rakiet odmowa, salwa w toku urwana
  assert.equal(sc.walka._poleIstnieje(g), true);
  sc.wnetrznosci.stan(g).hp = 0; sc.krok();
  assert.equal(g.zniszczony, true);
  assert.equal(sc.walka._poleIstnieje(g), false, 'martwy gracz bez tarczy');
  assert.equal(sc.walka.salwaRakiet(g.id), 0);
  assert.equal(g.walka.salwaCele, -1, 'salwa martwego gracza — broń zablokowana');
});
