// Nowa gra — KONTRAKT MAŁYCH CELÓW (`src/okrety-szkielet/walka/maleCele.js`): rejestr rakiet, myśliwców i bomb dla obrony
// punktowej. Atrapa myśliwca (wejście dla sesji myśliwców): dodaj, przesuń, trafienie odcinkiem w ruchu względnym, zapalnik
// CIWS, obrażenia i obsługa śmierci, wrogość stron, pula pełna. Rakiety sceny: każda wystrzelona jest w rejestrze z punktami
// życia PD, zestrzelona gaśnie w locie (zdarzenie `ZD_ZESTRZELENIE`) i nie rani celu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MaleCele, RODZAJ_MALEGO, ZAPALNIK_CIWS, zapalnikDla, wrogieI } from '../src/okrety-szkielet/walka/maleCele.js';
import { hpRakiety, promienRakiety } from '../src/okrety-szkielet/walka/obronaPunktowa.js';
import { indeksStrony } from '../src/okrety-szkielet/ai/strony.js';
import { DT } from '../src/okrety-szkielet/stale.js';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };

/** Atrapa myśliwca: lot prosty, przesuwany raz na krok po ruchu (kontrakt pkt 3). */
function atrapa(M, x, y, z, vx, vy, vz, strona = 'piraci') {
  const m = { slot: -1, x, y, z, vx, vy, vz, zginal: 0, sprawca: -1 };
  m.slot = M.dodaj(RODZAJ_MALEGO.MYSLIWIEC, 7, strona, 12, 100, x, y, z, vx, vy, vz, 3, -1);
  m.gen = M.gen[m.slot];
  m.krok = () => { m.x += m.vx * DT; m.y += m.vy * DT; m.z += m.vz * DT; M.przesun(m.slot, m.gen, m.x, m.y, m.z, m.vx, m.vy, m.vz); };
  return m;
}

test('małe cele: atrapa myśliwca — dodaj, ruch, trafienie odcinkiem w ruchu względnym, zapalnik CIWS, śmierć', () => {
  const M = new MaleCele(8);
  const zgony = [];
  M.obsluga(RODZAJ_MALEGO.MYSLIWIEC, (s, wl, sprawca) => zgony.push([s, wl, sprawca]));
  M.nowyKrok();
  const m = atrapa(M, 0, 0, 0, 600, 0, 0);
  assert.equal(M.ile, 1); assert.equal(M.rodzaj[m.slot], RODZAJ_MALEGO.MYSLIWIEC); assert.equal(M.hp[m.slot], 100);
  m.krok();
  // pocisk z góry na dół przez miejsce, w którym myśliwiec jest w POŁOWIE kroku (x = 5): trafia tylko w ruchu względnym
  const u = M.trafienieOdcinka(m.slot, 5, 0, 100, 5, 0, -100, 0);
  assert.ok(u > 0.3 && u < 0.6, `trafienie w ruchu względnym: u = ${u}`);
  // ten sam odcinek względem samego końca kroku (myśliwiec w x = 10) też trafia (kula 12) — przesuń dalej o 30 j.: pudło
  assert.equal(M.trafienieOdcinka(m.slot, 40, 0, 100, 40, 0, -100, 0), -1, 'daleko od toru — pudło');
  // zapalnik CIWS: 25 j. obok kuli 12 j. — bez zapalnika pudło, z zapalnikiem 20 j. trafienie
  assert.equal(M.trafienieOdcinka(m.slot, 5, 30, 100, 5, 30, -100, 0), -1);
  assert.ok(M.trafienieOdcinka(m.slot, 5, 30, 100, 5, 30, -100, ZAPALNIK_CIWS) >= 0, 'zapalnik zbliżeniowy rani przy minięciu');
  assert.equal(zapalnikDla(RODZAJ_MALEGO.MYSLIWIEC, 'ciws'), ZAPALNIK_CIWS);
  assert.equal(zapalnikDla(RODZAJ_MALEGO.RAKIETA, 'ciws'), 0, 'rakiety — bez zapalnika');
  assert.equal(zapalnikDla(RODZAJ_MALEGO.MYSLIWIEC, 'beam'), 0, 'laser — bez zapalnika');
  // cel nieprzesunięty w nowym kroku: ruch przedłużony prędkością (x → x + v · DT)
  M.nowyKrok();
  const u2 = M.trafienieOdcinka(m.slot, m.x + 5, 0, 100, m.x + 5, 0, -100, 0);
  assert.ok(u2 >= 0, 'przed ruchem w kroku — tor z prędkości');
  // obrażenia: 60 + 60 → śmierć, obsługa z właścicielem i sprawcą; drugie `zadaj` i `usun` — nic
  assert.equal(M.zadaj(m.slot, 60, 5), false); assert.equal(M.hp[m.slot], 40);
  assert.equal(M.zadaj(m.slot, 60, 5), true);
  assert.deepEqual(zgony, [[m.slot, 7, 5]]);
  assert.equal(M.zyje[m.slot], 0); assert.equal(M.ile, 0);
  assert.equal(M.zadaj(m.slot, 60, 5), false); M.usun(m.slot, m.gen); assert.equal(M.ile, 0);
  // slot wraca do puli; nowe wcielenie ma inny numer `gen`
  const g0 = M.gen[m.slot], m2 = atrapa(M, 0, 0, 0, 0, 0, 0);
  assert.equal(m2.slot, m.slot); assert.notEqual(M.gen[m2.slot], g0);
  // SPÓŹNIONE wywołania właściciela martwego bytu (stare wcielenie) nie ruszają nowego bytu w tym slocie
  M.przesun(m.slot, m.gen, 999, 999, 999, 0, 0, 0); assert.equal(M.x[m2.slot], 0, 'przesun ze starym gen — nic');
  M.ustawHp(m.slot, m.gen, 1); assert.equal(M.hp[m2.slot], 100, 'ustawHp ze starym gen — nic');
  M.usun(m.slot, m.gen); assert.equal(M.zyje[m2.slot], 1, 'usun ze starym gen — nic');
  M.usun(m2.slot, m2.gen); assert.equal(M.zyje[m2.slot], 0);
});

test('przyspieszenie rakiety wymaga kolejnych próbek w tym samym wcieleniu slotu', () => {
  const M = new MaleCele(1);
  const dodaj = () => M.dodaj(RODZAJ_MALEGO.RAKIETA, 0, 'piraci', 6, 60, 0, 0, 0, 0, 0, 0, -1, -1);
  const s = dodaj(), gen = M.gen[s];
  const odczyt = () => [M.ax[s], M.ay[s], M.az[s]];
  const krok = (v) => { M.nowyKrok(); M.przesun(s, gen, 0, 0, 0, v, -v, 2 * v); };
  krok(100);
  assert.deepEqual(odczyt(), [0, 0, 0]);
  krok(105);
  assert.deepEqual(odczyt(), [5 / DT, -5 / DT, 10 / DT]);
  M.nowyKrok();
  krok(80);
  assert.deepEqual(odczyt(), [0, 0, 0], 'przerwa w śledzeniu');
  krok(85);
  M.usun(s, gen);
  assert.equal(dodaj(), s);
  krok(100);
  assert.deepEqual(odczyt(), [0, 0, 0], 'nowa rakieta ignoruje spóźniony pomiar poprzedniej');
});

test('małe cele: wrogość stron po indeksach, pula pełna, rakiety — punkty życia i kula z broni', () => {
  const M = new MaleCele(2);
  const a = M.dodaj(RODZAJ_MALEGO.MYSLIWIEC, 0, 'piraci', 10, 50, 0, 0, 0, 0, 0, 0, -1, -1);
  const b = M.dodaj(RODZAJ_MALEGO.BOMBA, 1, 'gracz', 10, 50, 0, 0, 0, 0, 0, 0, -1, -1);
  assert.equal(M.dodaj(RODZAJ_MALEGO.MYSLIWIEC, 2, 'piraci', 10, 50, 0, 0, 0, 0, 0, 0, -1, -1), -1, 'pula pełna → −1');
  assert.equal(M.licz.pelna, 1);
  assert.ok(M.wrogi(a, indeksStrony('gracz')) && M.wrogi(a, indeksStrony('tn')));
  assert.ok(!M.wrogi(a, indeksStrony('piraci')) && !M.wrogi(a, indeksStrony('neutralny')));
  assert.ok(M.wrogi(b, indeksStrony('piraci')) && wrogieI(indeksStrony('tn'), indeksStrony('piraci')));
  assert.equal(hpRakiety('missile_rack'), 60); assert.equal(hpRakiety('supernova_missile'), 80);
  assert.equal(hpRakiety('fast_missile_rack'), 40); assert.equal(hpRakiety('grad_launcher'), 20);
  assert.equal(hpRakiety('fighter_rocket'), 40, 'pole karty `pdHp`');
  assert.equal(promienRakiety('missile_rack'), 6);
});

test('małe cele w scenie: salwa rakiet w rejestrze; zestrzelona gaśnie w locie (ZD_ZESTRZELENIE) i nie rani celu', BEZ, async () => {
  const { ZD_TRAF, ZD_ZESTRZELENIE } = await import('../src/okrety-szkielet/walka/walka.js');
  const sc = await scenaAi('atlas', []);
  sc.ai.krok = () => {};
  const g = sc.gracz, p = g.model.ramaM.o;
  const id = sc.dodajOkret('bellator', { x: p[0], y: p[1] + 5000, z: p[2], kurs: 0, strona: 'piraci', ai: true });
  sc.ai.rozkaz('wlacz', id, true);
  const W = sc.walka, M = W.male;
  W.celeWskazane(g.id, [id]);
  assert.ok(W.salwaRakiet(g.id) > 0);
  for (let k = 0; k < 60 && M.ile < 6; k++) sc.krok();
  assert.ok(M.ile >= 6, `rakiety w rejestrze: ${M.ile}`);
  let s = -1;
  for (let q = 0; q < M.hi; q++) if (M.zyje[q]) { s = q; break; }
  assert.equal(M.rodzaj[s], RODZAJ_MALEGO.RAKIETA); assert.equal(M.hp[s], hpRakiety('missile_rack'));
  assert.equal(M.strona[s], indeksStrony(g.strona)); assert.equal(M.okret[s], g.id); assert.equal(M.cel[s], id);
  // rejestr jedzie z rakietą (pozycja = pozycja pocisku rakiety w puli)
  const ri = M.wlasciciel[s], r = W.rakiety[ri];
  assert.ok(Math.abs(M.x[s] - r.x) < 1e-6 && Math.abs(M.z[s] - r.z) < 1e-6);
  // zestrzelenie: obrażenia ponad punkty życia — zdarzenie w tym kroku, pocisk puli znika w następnym
  const przed = W.n, ile = M.ile, zest = W.licz.zestrzelone;
  W.zerujZdarzenia();
  assert.equal(M.zadaj(s, 1000, id), true);
  assert.equal(W.licz.zestrzelone, zest + 1);
  const T = W.trafienia;
  assert.equal(W.nTrafien, 1); assert.equal(T[12], ZD_ZESTRZELENIE); assert.equal(T[10], -1); assert.equal(T[13], id);
  assert.equal(M.ile, ile - 1);
  sc.krok();
  assert.ok(W.n <= przed - 1 + 0, `pocisk rakiety zdjęty z puli: ${przed} → ${W.n}`);
  // reszta salwy wychodzi z komór (po 3 rakiety na wyrzutnię) — każdą zestrzelić zaraz po starcie: Bellator nie dostaje
  // żadnego trafienia rakietą
  const TG = W.wiezeOkretu(g);
  let trafRak = 0;
  for (let k = 0; k < 600; k++) {
    for (let q = 0; q < M.hi; q++) if (M.zyje[q]) M.zadaj(q, 1000, id);
    sc.krok();
    for (let i = 0; i < W.nTrafien; i++) if (W.trafienia[i * ZD_TRAF + 10] === id && W.trafienia[i * ZD_TRAF + 12] === 1) trafRak++;
  }
  assert.equal(trafRak, 0, 'zestrzelone rakiety nie ranią celu');
  for (let q = 0; q < M.hi; q++) if (M.zyje[q]) M.zadaj(q, 1000, id);
  assert.ok(TG.salwa.every((x) => x === 0), 'salwa wyszła cała');
  assert.equal(M.ile, 0, 'rejestr pusty po salwie');
});

test('małe cele: obsługa trafienia (każde, także śmiertelne — przed śmiercią) i ustawHp właściciela', () => {
  const M = new MaleCele(4);
  const traf = [], zgony = [];
  M.obsluga(RODZAJ_MALEGO.MYSLIWIEC, (s, wl, sprawca) => zgony.push([s, wl, sprawca]));
  M.obslugaTrafienia(RODZAJ_MALEGO.MYSLIWIEC, (s, wl, obr, sprawca) => traf.push([s, wl, obr, sprawca, zgony.length]));
  const s = M.dodaj(RODZAJ_MALEGO.MYSLIWIEC, 42, 'piraci', 12, 100, 0, 0, 0, 0, 0, 0, -1, -1);
  assert.equal(M.zadaj(s, 12, 7), false);
  assert.deepEqual(traf, [[s, 42, 12, 7, 0]]);
  // właściciel ma własne punkty życia (trafiony inną bronią): ustawia je w slocie
  M.ustawHp(s, M.gen[s], 20, 150);
  assert.equal(M.hp[s], 20); assert.equal(M.hpMax[s], 150);
  assert.equal(M.zadaj(s, 12, 7), false); assert.equal(M.hp[s], 8);
  assert.equal(M.zadaj(s, 12, 7), true);
  assert.equal(traf.length, 3); assert.equal(traf[2][4], 0, 'trafienie śmiertelne zgłoszone przed śmiercią');
  assert.deepEqual(zgony, [[s, 42, 7]]);
  // obsługa trafienia może sama usunąć cel — wtedy bez śmierci
  const s2 = M.dodaj(RODZAJ_MALEGO.MYSLIWIEC, 43, 'piraci', 12, 5, 0, 0, 0, 0, 0, 0, -1, -1);
  M.obslugaTrafienia(RODZAJ_MALEGO.MYSLIWIEC, (q) => M.usun(q, M.gen[q]));
  assert.equal(M.zadaj(s2, 12, 7), false); assert.equal(M.zyje[s2], 0); assert.equal(zgony.length, 1);
});
