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
  assert.ok(cel.wybuchBelki > 50, `wybuch reaktora zerwał ${cel.wybuchBelki} belek`);
  assert.ok(cel.wybuchPlyty > 100, `wybuch reaktora oderwał ${cel.wybuchPlyty} płyt`);
  for (let i = 0; i < 90; i++) sc.krok();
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
  assert.equal(lustro.wnetrznosci.wl, true);
  assert.equal(lustro.wnetrznosci.zdKroku[0], TYP_WN.RDZEN);
  assert.equal(lustro.gracz.wnStan.ciag, 1);
});

test('krok wnętrzności bez alokacji w stanie ustalonym', BEZ, async () => {
  const sc = await scena(true, ['bellator', 'iron-skull']);
  for (let i = 0; i < 30; i++) sc.krok();
  const W = sc.wnetrznosci, s = { ciag: 1, momentCiagu: 0, znosCiagu: 0, obrotK: 1, momentMaks: 0.8 };
  const f = () => { W.poczatekKroku(); W.krok(); W.ciagLotu(sc.gracz, s); };
  const b = await untilSteady(() => allocatedBytes(f, 1000), (x) => x < 2048, { warm: () => { for (let i = 0; i < 3000; i++) f(); } });
  assert.ok(b < 2048, `alokacje kroku wnętrzności: ${b} B na 1000`);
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
