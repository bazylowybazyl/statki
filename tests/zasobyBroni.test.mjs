// Nowa gra — ENERGIA I AMUNICJA (`src/okrety-szkielet/walka/zasoby.js`): akumulator i reaktor na okręt, zapłata za strzał, zwrot za przerwane
// ładowanie, pierwszeństwo ciężkiej broni, salwy zwykłych rakiet, rakiety energetyczne Terra Novy bez limitu. Rdzeń bez rozkazu liczy
// walkę bez zasobów (nastawa `zasoby`), więc pozostałe testy walki ich nie widzą.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi, daneModelu } from './helpers/aiScena.mjs';
import { MASTER_WEAPONS, isEnergy } from '../src/data/weapons.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { bronOkretu, NASTAWY_GRY, NASTAWY_WALKI, nastawyWalki } from '../src/okrety-szkielet/walka/bronie.js';
import { ENERGIA_MODELI, ZASOBY, ZasobyOkretu } from '../src/okrety-szkielet/walka/zasoby.js';
import { mocBroni, ustawBron, pasuje } from '../src/okrety-szkielet/dok/uzbrojenie.js';
import { Superbronie } from '../src/okrety-szkielet/walka/superbronie.js';
import { DT } from '../src/okrety-szkielet/stale.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };
const BATERIA = 2, RAKIETY = 3;
const KLASY_TN = ['pancernik', 'niszczyciel', 'fregata'];
/** Akumulator okrętu testowego: 100 MJ, 10 MW (klucz spoza tabeli dostaje domyślny, więc liczby wpisane są na wierzchu). */
function zasoby(bronie, moc = 10, maks = 100) {
  const z = new ZasobyOkretu('test', bronie);
  z.mocMaks = z.moc = moc; z.podstawa = z.maks = z.energia = maks; z._granice(bronie);
  return z;
}
const bron = (energia, amunicja = -1, pd = false) => ({ energia, amunicja, pd });

test('charakter flot: Terra Nova ma większe reaktory, Mars mocniejszą i dalszą broń, rakiety energetyczne są słabsze i bez magazynu', () => {
  for (const [tn, mars] of [['supercapital-tn', 'supercapital-mars'], ['augusta-tn', 'olimp-mars'], ...KLASY_TN.map((k) => [k + '-tn', k + '-mars'])]) {
    assert.ok(ENERGIA_MODELI[tn].moc >= 1.5 * ENERGIA_MODELI[mars].moc, `${tn}: moc`);
    assert.ok(ENERGIA_MODELI[tn].maks >= 1.5 * ENERGIA_MODELI[mars].maks, `${tn}: akumulator`);
  }
  for (const k of Object.keys(ENERGIA_MODELI)) assert.ok(MODELE_SZKIELETU[k], `${k} jest w rejestrze okrętów`);
  // każda broń Terra Novy sięga bliżej niż jej odpowiednik u Marsa
  for (const [tn, mars] of [['tn_orbis', 'mars_valkyrie'], ['tn_orbis_l', 'mars_valkyrie'], ['tn_orbis_m', 'mars_phobos'], ['tn_orbis_g', 'mars_deimos'], ['tn_orbis_g', 'mars_valkyrie4'], ['tn_fulmen', 'mars_hydra'], ['tn_fulmen_s', 'mars_hydra'], ['tn_fulmen_t', 'torpedo_salvo'], ['tn_fulmen_t', 'mars_kerber']])
    assert.ok(bronOkretu(tn).zasieg < bronOkretu(mars).zasieg, `${tn}: zasięg`);
  for (const id of ['tn_fulmen', 'tn_fulmen_s', 'tn_fulmen_t']) {
    assert.ok(isEnergy(id) && MASTER_WEAPONS[id].ammo === undefined, id);
    const B = bronOkretu(id);
    assert.ok(B.energia > 0 && B.amunicja === -1, `${id}: energia zamiast amunicji`);
  }
  const F = bronOkretu('tn_fulmen'), C = bronOkretu('missile_rack');
  assert.ok(F.obrazenia * F.salwa < 0.6 * C.obrazenia * C.salwa, 'salwa Fulmenów jest słabsza od salwy zwykłych rakiet');
  assert.ok(F.falaWewnatrz === C.falaWewnatrz && F.falaWewnatrz > 0, 'wybucha na poszyciu, jak każda rakieta (bez tego fala rozrywała wnętrze dwadzieścia razy mocniej)');
  assert.ok(C.energia === 0 && C.amunicja > 0, 'zwykła rakieta ma policzone salwy');
});

async function sila(k) {
  const { wiezeModelu } = await import('../src/okrety-szkielet/walka/gniazda.js');
  // obrażenia na sekundę z całego cyklu, bez obrony punktowej; Hydra liczy się z mikrorakiet, które wypuszcza
  const naS = (id) => {
    const B = bronOkretu(id), H = id === 'mars_hydra' ? MASTER_WEAPONS.mars_hydra : null, lufy = B.kategoria === 'rocket' || B.kategoria === 'torpedo' ? 1 : B.lufy;
    return (H ? H.splitCount * bronOkretu('mars_hydra_sub').obrazenia : B.obrazenia) * lufy * B.salwa / (B.ladowanie + (B.salwa - 1) * B.odstepSalwy + B.przeladowanie);
  };
  return wiezeModelu(await daneModelu(k)).filter((w) => !bronOkretu(w.bron).pd).reduce((s, w) => s + naS(w.bron), 0);
}

for (const k of KLASY_TN) test(`siła ognia: ${k} Terra Novy bije słabiej niż ${k} Marsa`, BEZ, async () => {
  const tn = await sila(k + '-tn'), mars = await sila(k + '-mars');
  assert.ok(tn > 0 && tn < 0.95 * mars, `${k}: TN ${Math.round(tn)}, Mars ${Math.round(mars)}`);
});

const D = MASTER_WEAPONS.mars_deimos;      // bateria osiowa stoi poza listą wież
const deimos = D.baseDamage * D.barrels / D.cooldown;
test('siła ognia: Aquila bije słabiej niż okręt Marsa klasy Capital', BEZ, async () => {
  const aquila = await sila('supercapital-tn'), mars = await sila('supercapital-mars') + deimos;
  assert.ok(aquila < 0.95 * mars, `Aquila ${Math.round(aquila)}, Mars ${Math.round(mars)}`);
});

test('siła ognia: Augusta bije słabiej niż Olimp, mocniej od okrętów klasy Capital', BEZ, async () => {
  const mars = await sila('supercapital-mars') + deimos, augusta = await sila('augusta-tn');
  assert.ok(augusta > 3 * mars, `Augusta ${Math.round(augusta)}`);
  // superlaser liczony ostrożnie: same impulsy w tarczę na cały cykl (ładowanie, wiązka, przeładowanie)
  const L = MASTER_WEAPONS.mars_superlaser, superlaser = L.baseDamage * L.superlaser.sustain / L.superlaser.impuls / (L.chargeTime + L.cooldown);
  const olimp = await sila('olimp-mars') + deimos + superlaser;
  assert.ok(augusta < 0.95 * olimp, `Augusta ${Math.round(augusta)}, Olimp ${Math.round(olimp)}`);
});

for (const k of KLASY_TN) test(`${k} TN: rdzeń w pierścieniu, moc na ciągły ogień, zmiana wyrzutni w doku`, BEZ, async () => {
  const model = k + '-tn', d = await daneModelu(model), { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
  const sc = new ScenaSzkieletu({ [model]: d }, { gracz: model, kukly: [], szkielet: 'rzadki', masy: 'gra' });
  sc.walka.ustawNastawy(NASTAWY_GRY); sc.wnetrznosci.ustaw(true);
  const ok = sc.gracz, N = sc.wnetrznosci.stan(ok).W, R = N.rdzen;
  const pudla = d.pj.obiekty.filter((o) => o.obiektSceny === 'systemy__reaktor').map((o) => o.pudlo);
  assert.ok(pudla.length > 0);
  for (const [i, x] of [R.x, R.y, R.z].entries()) {
    const a = Math.min(...pudla.map((p) => p.min[i])), b = Math.max(...pudla.map((p) => p.max[i]));
    assert.ok(Math.abs(x + d.com[i] - (a + b) / 2) < 0.1, `środek reaktora na osi ${i}`);
    if (i === 1) assert.ok(R.r > 0.45 * (b - a) && 2 * R.r <= b - a, 'promień mieści się w pierścieniu');
  }
  assert.equal(N.silniki.n, { pancernik: 3, niszczyciel: 2, fregata: 1 }[k]);
  const t = sc.wnetrznosci.tRdzenia(ok, [R.x, 400, R.z], [0, -1, 0]);
  assert.ok(Math.abs(t - (400 - R.y - R.r)) < 0.1, 'przecięcie rdzenia od burty');

  const W = sc.walka.wiezeOkretu(ok), Z = W.zasoby, moc = mocBroni(ok);
  assert.ok(moc > 0 && moc <= Z.moc);
  assert.deepEqual(Z.salwy(), [-1, -1]);
  for (let i = 0; i < W.n; i++) {
    assert.ok(Z.bierz(i), `pełna salwa, gniazdo ${i}`);
    Z.wystrzelone(i);
  }
  const i = W.def.findIndex((w) => w.bron === 'tn_fulmen_s'), F = W.def[i];
  assert.ok(i >= 0 && pasuje(F, 'tn_fulmen'));
  assert.ok(ustawBron(ok, i, 'tn_fulmen'));
  assert.equal(Z.koszt[i], MASTER_WEAPONS.tn_fulmen.energyCost);
  assert.ok(ustawBron(ok, i, F.bron));
  assert.equal(Z.koszt[i], MASTER_WEAPONS.tn_fulmen_s.energyCost);
  assert.equal(W.def[i], F);
});

test('akumulator: zapłata, ładowanie, zwrot przerwanego strzału', () => {
  const z = zasoby([bron(30), bron(0)]);
  assert.ok(z.bierz(0)); assert.equal(z.energia, 70); assert.equal(z.oplacone[0], 30);
  z.oddaj(0); assert.equal(z.energia, 100); assert.equal(z.oplacone[0], 0);
  assert.ok(z.bierz(0)); z.wystrzelone(0); z.oddaj(0);
  assert.equal(z.energia, 70, 'po strzale nie ma czego oddawać');
  assert.ok(z.bierz(1), 'działo balistyczne nic nie bierze'); assert.equal(z.energia, 70);
  for (let i = 0; i < 60; i++) z.krok(DT, true, 1);
  assert.ok(Math.abs(z.energia - 80) < 1e-6);
  for (let i = 0; i < 600; i++) z.krok(DT, true, 1);
  assert.equal(z.energia, 100, 'nie ponad pojemność');
  z.energia = 0;
  for (let i = 0; i < 60; i++) z.krok(DT, true, 0);
  assert.ok(Math.abs(z.energia - 10 * ZASOBY.mocBezRdzenia) < 1e-6, 'dogorywający reaktor daje część mocy');
  const e = z.energia; z.krok(DT, false, 1); assert.equal(z.energia, e, 'zgaszony okręt nie ładuje');
});

test('ciężka broń ma pierwszeństwo, obrona punktowa rezerwę', () => {
  const B = [bron(60), bron(5), bron(1, -1, true)], z = zasoby(B, 0);
  z.energia = 40;
  assert.ok(z.bierz(1), 'nikt większy nie czeka'); z.wystrzelone(1);
  assert.equal(z.bierz(0), false); z.krok(DT, true, 1);
  assert.equal(z.bierz(1), false, 'mała broń zostawia energię tej, która czeka');
  z.krok(DT, true, 1); z.krok(DT, true, 1);
  assert.ok(z.bierz(1), 'wielka przestała czekać (straciła cel)');
  z.energia = z.rezerwa + 2;
  assert.equal(z.bierz(1), false, 'rezerwa zostaje dla obrony punktowej');
  assert.ok(z.bierzWprost(1), 'a ona może ją brać');
});

test('amunicja: salwa mniej, puste nie strzela, dok uzupełnia. Limit tylko tam, gdzie go daje karta', () => {
  const z = zasoby([bron(0, 2), bron(10)]);
  assert.deepEqual(z.salwy(), [2, 2]);
  assert.ok(z.bierz(0) && z.bierz(0)); assert.equal(z.bierz(0), false);
  assert.deepEqual(z.salwy(), [0, 2]);
  z.energia = 5; z.uzupelnij();
  assert.deepEqual(z.salwy(), [2, 2]); assert.equal(z.energia, z.maks);
  assert.deepEqual(zasoby([bron(10)]).salwy(), [-1, -1]);
});

test('najdroższa broń zawsze mieści się w akumulatorze, także po wymianie w doku', () => {
  const B = [bron(5), bron(0)], z = zasoby(B, 10, 20);
  assert.equal(z.maks, 20);
  B[1] = bron(40); z.zmianaBroni(1, B);
  assert.equal(z.maks, 60); assert.equal(z.energia, 60);
  B[1] = bron(0); z.zmianaBroni(1, B);
  assert.equal(z.maks, 20); assert.equal(z.energia, 20);
});

test('nastawy: rdzeń bez rozkazu liczy walkę bez zasobów, gra z nimi', () => {
  assert.equal(NASTAWY_WALKI.zasoby, false); assert.equal(NASTAWY_GRY.zasoby, true);
  assert.equal(nastawyWalki({}, NASTAWY_GRY).zasoby, true);
  assert.equal(nastawyWalki({ zasoby: false }, NASTAWY_GRY).zasoby, false);
  assert.equal(nastawyWalki({ zasoby: 'tak' }, NASTAWY_WALKI).zasoby, false);
});

test('Aquila: seria kuli bierze energię raz, na początku ładowania. Bez energii kula czeka, balistyczne działka strzelają', BEZ, async () => {
  const sc = await scenaAi('supercapital-tn', []);
  sc.walka.ustawNastawy(NASTAWY_GRY); sc.ai.krok = () => {};
  const g = sc.gracz, p = g.model.ramaM.o, id = sc.dodajOkret('bellator', { x: p[0], y: p[1] + 2900, z: p[2] + 60, kurs: 0, strona: 'piraci', ai: false });
  const W = sc.walka.wiezeOkretu(g), Z = W.zasoby, kule = W.def.map((w, i) => (w.bron === 'tn_orbis' ? i : -1)).filter((i) => i >= 0);
  sc.walka.ogien(g.id, BATERIA, true, { okret: id, lokalny: [0, 0, 0] });
  let n = 0;
  while (!kule.some((i) => W.ladowanie[i] > 0) && n++ < 600) sc.krok();
  assert.ok(n < 600, 'kula zaczęła ładować');
  const naStart = Z.pobrane;
  assert.ok(Math.abs(naStart / bronOkretu('tn_orbis').energia - Math.round(naStart / bronOkretu('tn_orbis').energia)) < 1e-6 && naStart > 0, 'energia zeszła na początku ładowania');
  for (let i = 0; i < 90; i++) sc.krok();
  assert.equal(Z.pobrane, kule.length * bronOkretu('tn_orbis').energia, 'jedna zapłata na serię każdej kuli');
  // przerwane ładowanie oddaje energię
  for (let i = 0; i < 600 && !kule.some((q) => W.ladowanie[q] > 0); i++) sc.krok();
  const wTrakcie = Z.pobrane;
  sc.walka.ogien(g.id, BATERIA, false); sc.krok(); sc.krok();
  assert.ok(Z.pobrane < wTrakcie && kule.every((q) => !Z.oplacone[q]), 'puszczony spust oddaje energię');
  // pusty akumulator bez mocy: kula milczy
  Z.mocMaks = 0; Z.energia = 1;
  sc.walka.ogien(g.id, BATERIA, true, { okret: id, lokalny: [0, 0, 0] });
  const pobrane = Z.pobrane;
  for (let i = 0; i < 300; i++) sc.krok();
  assert.ok(kule.every((q) => !W.ladowanie[q]) && Z.pobrane === pobrane, 'bez energii nie strzela');
});

test('salwa: Fulmeny Aquili idą bez końca, dopóki jest energia, a rakiety Atlasa się kończą', BEZ, async () => {
  for (const [model, bezLimitu] of [['supercapital-tn', true], ['atlas', false]]) {
    const sc = await scenaAi(model, []);
    sc.walka.ustawNastawy(NASTAWY_GRY); sc.ai.krok = () => {};
    const g = sc.gracz, p = g.model.ramaM.o, id = sc.dodajOkret('iron-skull', { x: p[0], y: p[1] + 6000, z: p[2], kurs: 0, strona: 'piraci', ai: false });
    const W = sc.walka.wiezeOkretu(g), Z = W.zasoby, wyrz = W.def.map((w, i) => (w.grupa === RAKIETY ? i : -1)).filter((i) => i >= 0);
    sc.walka.celeWskazane(g.id, [id]);
    const zapas = Z.salwy(), n = bezLimitu ? 30 : zapas[1] / wyrz.length;
    assert.deepEqual(zapas, bezLimitu ? [-1, -1] : [zapas[1], zapas[1]]);
    for (let s = 0; s < n; s++) {
      for (const i of wyrz) { W.przel[i] = 0; W.salwa[i] = 0; }
      Z.energia = Z.maks;
      assert.equal(sc.walka.salwaRakiet(g.id), wyrz.length, `${model}: salwa ${s + 1}`);
    }
    for (const i of wyrz) { W.przel[i] = 0; W.salwa[i] = 0; }
    if (bezLimitu) Z.energia = 1;
    assert.equal(sc.walka.salwaRakiet(g.id), 0);
    assert.equal(W.salwaCele, -3, 'napis: brak amunicji albo energii');
    sc.walka.ustawNastawy({ zasoby: false });
    assert.equal(sc.walka.salwaRakiet(g.id), wyrz.length, 'przełącznik „bez ograniczeń”');
  }
});

test('superbroń płaci na początku ładowania, anulowana oddaje, bez energii nie rusza', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  sc.walka.ustawNastawy(NASTAWY_GRY); sc.ai.krok = () => {};
  const g = sc.gracz, p = g.model.ramaM.o, S = sc.superbronie, Z = sc.walka.wiezeOkretu(g).zasoby, H = MASTER_WEAPONS.hexlance_siege.energyCost;
  assert.ok(S instanceof Superbronie && H > 0);
  const cel = { punkt: [p[0], p[1] + 6000, p[2]] }, e0 = Z.energia;
  assert.equal(S.uruchom('hexlance', cel), 'ok'); assert.equal(Z.energia, e0 - H);
  assert.equal(S.uruchom('anuluj'), 'anulowano'); assert.equal(Z.energia, e0);
  Z.energia = H - 1;
  assert.equal(S.uruchom('hexlance', cel), 'energia'); assert.equal(S.stan.faza, '');
  Z.energia = e0; Z.mocMaks = 0;
  assert.equal(S.uruchom('hexlance', cel), 'ok');
  for (let i = 0; i < 120; i++) sc.krok();
  assert.ok(S.stan.strzal === 1 && Math.abs(Z.energia - (e0 - H)) < 1e-3, 'po strzale energia nie wraca');
});

test('Augusta: dwa reaktory ze wspólną wytrzymałością, wszystkie grupy broni i energia na pełną salwę', { ...BEZ }, async () => {
  const d = await daneModelu('augusta-tn'), { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
  const sc = new ScenaSzkieletu({ 'augusta-tn': d }, { gracz: 'augusta-tn', kukly: [], szkielet: 'rzadki', masy: 'gra', trybKukiel: 'dzialajace' });
  sc.walka.ustawNastawy(NASTAWY_GRY); sc.wnetrznosci.ustaw(true);
  const g = sc.gracz, W = sc.walka.wiezeOkretu(g), N = sc.wnetrznosci, s = N.stan(g), R = s.W.rdzen, D = s.W.druga.rdzen;
  assert.ok(R.y > 200 && D.y < -200 && R.hp === D.hp, 'reaktory leżą w obu dolinach');
  // tor z każdej burty najpierw trafia w bliższy reaktor
  const lewa = N.tRdzenia(g, [R.x, 2000, R.z], [0, -1, 0]), prawa = N.tRdzenia(g, [R.x, -2000, R.z], [0, 1, 0]);
  assert.ok(Math.abs(lewa - (2000 - R.y - R.r)) < 2 && Math.abs(prawa - (2000 + D.y - D.r)) < 2, `${lewa} ${prawa}`);
  const b = { wybuch: 0, obrazenia: 0 };
  N.poTrafieniu(g, b, 900, D.x, D.y, D.z); assert.equal(s.trafiona, s.W.druga);
  N.poTrafieniu(g, b, 900, R.x, R.y, R.z); assert.equal(s.trafiona, s.W);
  assert.equal(s.hp, s.hpMax - 1800, 'wspólna pula');
  const Z = W.zasoby; let salwa = 0;
  for (let i = 0; i < W.n; i++) salwa += Z.koszt[i];
  assert.ok(Z.maks >= salwa, `akumulator ${Z.maks} starcza na strzał wszystkich luf naraz (${salwa})`);
  s.hp = 1; N.poTrafieniu(g, b, 900, D.x, D.y, D.z); sc.krok();
  assert.ok(g.zniszczony && s.falaC[1] < -200, 'wybucha trafiony reaktor');
});
