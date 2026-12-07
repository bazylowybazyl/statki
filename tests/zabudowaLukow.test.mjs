// Zabudowa łukami (src/game/cityPlan/zabudowaLukow.js): pierzeja gięta po linii zabudowy strefy, pierścienie
// wewnętrzne, wieże w środku. Strefy planszy kształtów (koło — osiedle okrągłe, elipsa, prostokąt z łukiem ronda, klin,
// L, wycinek pierścienia, prostokąt z otworem): rzuty w strefie, bez nakładania, front pierwszego rzędu na obrysie,
// gięcie w granicach ściśnięcia i rozciągnięcia, powtarzalność. Linia zabudowy: zaokrąglone naroża wypukłe, przerwa
// w wklęsłym i ostrym. Miasto (stolica planu): zabudowa łukami tylko przy rondach, reszta układu bit w bit jak bez niej.
// Katalog elementów — wymiary planowanych modeli `lz-pz-…` (bez plików GLB).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { zabudujStrefeLukami, liniaZabudowy, ZABUDOWA_LUKOW } from '../src/game/cityPlan/zabudowaLukow.js';
import { lancuchRzutu, wygnijDoSwiata } from '../src/game/cityPlan/giecieBudynkow.js';
import { KATALOG_STREF } from '../src/game/cityPlan/zabudowaStrefy.js';
import { strefyPlanszy } from '../src/game/cityPlan/planszaStref.js';
import { odlKsztaltu, prostokat, wielokat, kolo } from '../src/game/cityPlan/ksztalty.js';
import { planMiasta } from '../src/game/cityPlan/planMiasta.js';
import { ukladMiasta, katalogPierzei, strefaPrzyLuku } from '../dema/budynki-miasta/uklad.js';

/** Katalog elementów pierzei o wymiarach planowanych modeli (front L + cokół sklepów 2 × 2,6 m, głębokość 23,2 m). */
const PIERZEJE = (() => {
  const out = [];
  for (const [kl, Ls] of [['n', [24, 32, 44, 60, 80]], ['w', [24, 32, 44, 60, 80]], ['h', [32, 44, 60]]]) {
    for (const L of Ls) out.push({ klocek: `lz-pz-${L}-${kl}`, klasa: kl, dl: L + 5.2, gl: 23.2, yF: -11.6, xMin: -(L + 5.2) / 2, xMax: (L + 5.2) / 2 });
  }
  return out;
})();
const WIEZE = KATALOG_STREF.filter((k) => !k.siatka);
const KWARTAL = KATALOG_STREF.find((k) => k.siatka);

const czworokaty = (b) => (b.luk ? lancuchRzutu({ ...b, ...b.luk, gl: b.gl }, 3) : [prost4(b)]);
function prost4(b) {
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot), hx = b.dl / 2, hy = b.gl / 2;
  return [[b.x - c * hx + s * hy, b.y - s * hx - c * hy], [b.x + c * hx + s * hy, b.y + s * hx - c * hy], [b.x + c * hx - s * hy, b.y + s * hx + c * hy], [b.x - c * hx - s * hy, b.y - s * hx + c * hy]];
}
/** Czy wielokąty wypukłe zachodzą na siebie głębiej niż `tol` (SAT). */
function zachodza(A, B, tol) {
  for (const W of [A, B]) for (let i = 0, j = W.length - 1; i < W.length; j = i++) {
    const ex = W[i][0] - W[j][0], ey = W[i][1] - W[j][1], l = Math.hypot(ex, ey);
    if (l < 1e-9) continue;
    const ax = -ey / l, ay = ex / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of A) { const v = x * ax + y * ay; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
    for (const [x, y] of B) { const v = x * ax + y * ay; b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
    if (a0 >= b1 - tol || b0 >= a1 - tol) return false;
  }
  return true;
}

const STREFY = strefyPlanszy().filter((s) => s.id !== 'blok');
const wyniki = new Map(STREFY.map((s) => [s.id, zabudujStrefeLukami(s, { ziarno: 7, pierzeje: PIERZEJE, wieze: WIEZE, kwartal: KWARTAL })]));

for (const s of STREFY) {
  test(`zabudowa łukami (${s.nazwa}): rzuty w strefie, bez nakładania, gięcie w granicach`, () => {
    const w = wyniki.get(s.id);
    const giete = w.budynki.filter((b) => b.luk);
    assert.ok(giete.length >= 6, `za mało elementów giętych: ${giete.length}`);
    const Q = w.budynki.map(czworokaty);
    for (let a = 0; a < Q.length; a++) {
      for (const q of Q[a]) for (const [x, y] of q) assert.ok(odlKsztaltu(s.ksztalt, x, y) <= 0.6, `${w.budynki[a].klocek} #${a} poza strefą o ${odlKsztaltu(s.ksztalt, x, y).toFixed(2)} m`);
      for (let b = a + 1; b < Q.length; b++) {
        for (const qa of Q[a]) for (const qb of Q[b]) assert.ok(!zachodza(qa, qb, 0.05), `nakładają się #${a} ${w.budynki[a].klocek} i #${b} ${w.budynki[b].klocek}`);
      }
    }
    for (const b of giete) {
      const k = b.luk.kappa;
      if (k > 0) assert.ok(1 - k * b.gl >= ZABUDOWA_LUKOW.sciskTylu - 1e-9, `za mocne gięcie wypukłe ${b.klocek}: R ${(1 / k).toFixed(1)} m`);
      else assert.ok(1 - k * b.gl <= ZABUDOWA_LUKOW.rozciagTylu + 1e-9, `za mocne gięcie wklęsłe ${b.klocek}: R ${(1 / k).toFixed(1)} m`);
    }
    // front pierwszego rzędu leży na obrysie strefy (środek frontu ≤ odchyłka + zapas od krawędzi) — poza zaokrągleniami
    // naroży (łuk wypukły ciaśniejszy niż R 120 m leży w głębi strefy, o r · (1 − cos θ/2))
    for (const b of giete.filter((q) => q.rzad === 0 && q.luk.kappa < 1 / 120)) {
      const [fx, fy] = wygnijDoSwiata(0, b.luk.yF, { ...b, ...b.luk });
      assert.ok(Math.abs(odlKsztaltu(s.ksztalt, fx, fy)) <= ZABUDOWA_LUKOW.odchylka + 0.6, `front ${b.klocek} odstaje od obrysu o ${odlKsztaltu(s.ksztalt, fx, fy).toFixed(2)} m`);
    }
    // front nie wychodzi ze strefy dalej niż `wystaje` (próbki co 2 m)
    for (const b of giete) {
      for (let x = b.luk.xMin; x <= b.luk.xMax; x += 2) {
        const [fx, fy] = wygnijDoSwiata(x, b.luk.yF, { ...b, ...b.luk });
        assert.ok(odlKsztaltu(s.ksztalt, fx, fy) <= ZABUDOWA_LUKOW.wystaje + 0.35, `front ${b.klocek} wystaje ze strefy o ${odlKsztaltu(s.ksztalt, fx, fy).toFixed(2)} m`);
      }
    }
    assert.ok(w.liczby.front >= 0.7, `front ${w.liczby.front}`);
  });
}

test('zabudowa łukami: koło — osiedle okrągłe (≥ 3 pierścienie współśrodkowe, wieże w środku), powtarzalność', () => {
  const w = wyniki.get('kolo');
  const s0 = STREFY.find((q) => q.id === 'kolo');
  const rzedy = new Set(w.budynki.filter((b) => b.luk).map((b) => b.rzad));
  assert.ok(rzedy.size >= 3, `pierścieni: ${rzedy.size}`);
  assert.ok(w.budynki.some((b) => !b.luk && b.rola === 'wnetrze'), 'bez wież w środku');
  // elementy pierścienia 0 gięte wypukło (środek łuku w środku koła), promień ≈ 300 m (krótkie elementy na wielokącie
  // obrysu: krzywizna z trzech punktów do ~10% — front i tak odstaje < 0,1 m), środek prostego rzutu 300 − 11,6 m od środka
  for (const b of w.budynki.filter((q) => q.luk && q.rzad === 0)) {
    assert.ok(Math.abs(1 / b.luk.kappa - 300) < 40, `R ${1 / b.luk.kappa}`);
    assert.ok(Math.abs(Math.hypot(b.x - s0.ksztalt.x, b.y - s0.ksztalt.y) - (300 + b.luk.yF)) < 0.5, 'środek elementu na pierścieniu');
  }
  const s = STREFY.find((q) => q.id === 'kolo');
  assert.equal(JSON.stringify(zabudujStrefeLukami(s, { ziarno: 7, pierzeje: PIERZEJE, wieze: WIEZE })), JSON.stringify(w));
});

test('zabudowa łukami: prostokąt z łukiem ronda — pierzeja po łuku wklęsłym (κ < 0) i kwartały siatki', () => {
  const w = wyniki.get('luk');
  assert.ok(w.budynki.some((b) => b.rola === 'siatka'), 'bez kwartałów siatki');
  const wklesle = w.budynki.filter((b) => b.luk && b.rzad === 0 && b.luk.kappa < -1 / 600);
  assert.ok(wklesle.length >= 2, `elementów po łuku ronda: ${wklesle.length}`);
});

test('linia zabudowy: kwadrat — jeden bieg zamknięty z czterema zaokrągleniami; klin z ostrym narożem — bieg otwarty', () => {
  const kw = liniaZabudowy(prostokat(0, 0, 0, 300, 300) && [[-150, -150], [150, -150], [150, 150], [-150, 150]]);
  assert.equal(kw.length, 1);
  assert.ok(kw[0].zamkniety);
  // obwód z łukami: 4 · (300 − 2t) + 4 · (π/2) · r, r = promień maks., t = r
  const r = ZABUDOWA_LUKOW.promien[1];
  assert.ok(Math.abs(kw[0].L - (4 * (300 - 2 * r) + 2 * Math.PI * r)) < 1.5, `obwód ${kw[0].L}`);
  const klin = liniaZabudowy([[0, 0], [400, 0], [0, 120]]);
  assert.ok(klin.length >= 1 && klin.every((b) => !b.zamkniety), 'klin z ostrym narożem przerywa linię');
  // wklęsłe naroże (L) przerywa linię
  const L = liniaZabudowy([[0, 0], [300, 0], [300, 100], [100, 100], [100, 300], [0, 300]]);
  assert.ok(L.length >= 1 && L.every((b) => !b.zamkniety));
});

test('zabudowa łukami: strefa za mała na element — bez budynków, bez błędu', () => {
  const w = zabudujStrefeLukami({ id: 'mala', ksztalt: kolo(0, 0, 9) }, { pierzeje: PIERZEJE, wieze: WIEZE });
  assert.equal(w.budynki.length, 0);
  const w2 = zabudujStrefeLukami({ id: 'trojkat', ksztalt: wielokat([[0, 0], [30, 0], [0, 20]]) }, { pierzeje: PIERZEJE });
  assert.equal(w2.budynki.length, 0);
});

// — miasto: zabudowa łukami tylko przy rondach, reszta układu bez zmian
const SIEGE = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url);
const NAGRANIE = new URL('./helpers/cityPlanCele.json', import.meta.url);
const cityTargets = process.env.CITYPLAN_CELE !== 'nagrane' && existsSync(SIEGE) ? (await import(SIEGE.href)).cityTargets : null;
const LICZBY = { Infinity: Infinity, '-Infinity': -Infinity, NaN: NaN, '-0': -0 };
const NAGRANE = cityTargets ? null : JSON.parse(readFileSync(NAGRANIE, 'utf8'), (k, v) => (typeof v === 'string' && Object.hasOwn(LICZBY, v) ? LICZBY[v] : v));
const STOLICA = { nazwa: 'neon stolica z morzem i rzeką', rek: { radiusKm: 9, sea: [0.8, -0.6], rot: 0.35, seed: 417.3, style: 'neon', capital: true, kind: 'ujscie' } };
const celeStolicy = () => (cityTargets ? cityTargets([{ dir: [0, 0, 1], ...STOLICA.rek }], 6000) : structuredClone(NAGRANE[STOLICA.nazwa]));

test('miasto: pierzeja gięta tylko w strefach przy rondach; reszta układu bit w bit jak bez zabudowy łukami', () => {
  const rek = { dir: [0, 0, 1], ...STOLICA.rek };
  const plan = planMiasta(rek, celeStolicy());
  const spis = JSON.parse(readFileSync(new URL('./helpers/lzSpis.json', import.meta.url), 'utf8')).modele;
  const modele = [...spis, ...PIERZEJE.map((e) => ({ nazwa: e.klocek, rodzaj: 'pierzeja', oczka: [0, 0], rzut: [e.dl, e.gl], klasa: e.klasa, luk: { yF: e.yF, xMin: e.xMin, xMax: e.xMax } }))];
  assert.equal(katalogPierzei(modele).length, PIERZEJE.length);
  // bez poziomów zabudowy (`poziomy: false`): łuki tylko przy łukach planu, reszta jak dawniej
  const z = ukladMiasta(rek, celeStolicy(), { plan, lz: { modele }, poziomy: false });
  const bez = ukladMiasta(rek, celeStolicy(), { plan, lz: { modele }, luki: false, poziomy: false });
  // strefy zabudowy łukami: nieregularne, przy rondzie (to samo kryterium co układ)
  const strefyLukow = plan.strefyZabudowy.filter((q) => !q.regularna && q.reszta && strefaPrzyLuku(q.reszta, plan));
  assert.ok(strefyLukow.length >= 4 * plan.ronda.length * 0.75, `stref przy łukach: ${strefyLukow.length} (rond ${plan.ronda.length})`);
  const wStrefieLukow = (p) => strefyLukow.some((q) => odlKsztaltu(q.reszta, p.x, p.y) < 2);
  const giete = z.pozycje.filter((p) => p.luk);
  assert.ok(giete.length > 200, `elementów giętych: ${giete.length}`);
  for (const p of giete) assert.ok(wStrefieLukow(p), `element gięty poza strefą przy rondzie: ${Math.round(p.x)}, ${Math.round(p.y)}`);
  // poza tymi strefami ta sama zabudowa, w tej samej kolejności (bryły siatki — wszystkie; pierzeje stref — poza strefami łuków)
  const reszta = (u) => JSON.stringify(u.pozycje.filter((p) => !p.pierzeja || !wStrefieLukow(p)));
  assert.equal(reszta(z), reszta(bez));
  assert.ok(z.liczby.strefy.luki === strefyLukow.length && z.liczby.lz.rodzaje.pierzeja === giete.length);
});
