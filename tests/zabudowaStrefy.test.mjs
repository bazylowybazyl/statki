// Zabudowa stref nieregularnych (src/game/cityPlan/zabudowaStrefy.js): zestaw kształtów — koło, elipsa, prostokąt
// z wyciętą ćwiartką elipsy (przykład użytkownika: kąt prosty z jednej strony, łuk ronda z drugiej), klin, L, wklęsły
// wielokąt, wycinek pierścienia, prostokąt z otworem. Pilnuje: rzuty w obrysie, bez nakładania, determinizm,
// niezależność stref, pokrycie rzutami i zabudowa obwodu pierzeją (progi na osiągniętym poziomie), pełny prostokąt
// oczek — kwartały co do pozycji jak dotąd. Bez mierzenia czasu ściany.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prostokat, kolo, elipsa, wielokat, wycinekPierscienia, roznica, prostokatWKsztalcie } from '../src/game/cityPlan/ksztalty.js';
import { zabudujStrefe, ZABUDOWA } from '../src/game/cityPlan/zabudowaStrefy.js';

/** Siatka oczek 3 × 3 bloku (oczko 250 × 180 m) obróconego o `obrot` wokół (x, y). */
const siatkaBloku = (x, y, obrot) => {
  const ux = Math.cos(obrot), uy = Math.sin(obrot), vx = -uy, vy = ux;
  const oczka = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) oczka.push([x + i * 250 * ux + j * 180 * vx, y + i * 250 * uy + j * 180 * vy]);
  return { u: [ux, uy], oczka, kwartal: [224, 154] };
};

const KSZTALTY = [
  { nazwa: 'koło', ksztalt: kolo(0, 0, 300) },
  { nazwa: 'elipsa', ksztalt: elipsa(0, 0, 0.4, 380, 220) },
  // przykład użytkownika: blok z kątem prostym i ćwiartką elipsy ronda w rogu
  { nazwa: 'prostokąt z łukiem ronda', ksztalt: roznica(prostokat(0, 0, 0, 724, 514), elipsa(362, 257, 0, 260, 200)), siatka: siatkaBloku(0, 0, 0) },
  { nazwa: 'klin', ksztalt: wielokat([[0, 0], [620, 0], [0, 360]]) },
  { nazwa: 'L', ksztalt: wielokat([[0, 0], [600, 0], [600, 220], [220, 220], [220, 560], [0, 560]]) },
  { nazwa: 'wklęsły wielokąt', ksztalt: wielokat([[0, 0], [520, 60], [380, 240], [560, 460], [120, 420], [180, 220]]) },
  { nazwa: 'wycinek pierścienia', ksztalt: wycinekPierscienia(0, 0, 220, 520, 0.2, 1.9) },
  { nazwa: 'prostokąt z otworem', ksztalt: roznica(prostokat(0, 0, 0.3, 724, 514), kolo(0, 0, 160)), siatka: siatkaBloku(0, 0, 0.3) }
];
/**
 * Progi (na osiągniętym poziomie, stan 2026-12-03 — pokrycie 64–78%, front 73–98%): pokrycie strefy rzutami i część
 * obwodu z frontem budynku ≤ 6 m.
 */
const PROGI = { pokrycie: 0.58, front: 0.68 };

const sat = (a, b, zapas) => {
  const g = (q) => ({ x: q.x, y: q.y, c: Math.cos(q.obrot), s: Math.sin(q.obrot), hx: q.dl / 2 + zapas / 2, hy: q.gl / 2 + zapas / 2 });
  const A = g(a), B = g(b), dx = B.x - A.x, dy = B.y - A.y;
  for (const [ax, ay] of [[A.c, A.s], [-A.s, A.c], [B.c, B.s], [-B.s, B.c]]) {
    const ra = A.hx * Math.abs(A.c * ax + A.s * ay) + A.hy * Math.abs(-A.s * ax + A.c * ay);
    const rb = B.hx * Math.abs(B.c * ax + B.s * ay) + B.hy * Math.abs(-B.s * ax + B.c * ay);
    if (Math.abs(dx * ax + dy * ay) > ra + rb) return false;
  }
  return true;
};

for (const P of KSZTALTY) {
  test(`zabudowa strefy (${P.nazwa}): w obrysie, bez nakładania, pokrycie i pierzeja, determinizm`, (t) => {
    const strefa = { id: P.nazwa, ksztalt: P.ksztalt, siatka: P.siatka };
    const w = zabudujStrefe(strefa, { ziarno: 7 });
    t.diagnostic(`budynki ${w.budynki.length}, pokrycie ${(w.liczby.pokrycie * 100).toFixed(1)}%, front ${(w.liczby.front * 100).toFixed(1)}%, role ${JSON.stringify(w.budynki.reduce((o, b) => ((o[b.rola] = (o[b.rola] || 0) + 1), o), {}))}`);
    assert.ok(w.budynki.length > 0);
    // (kwartał oczka styka się z krawędzią bloku co do milimetra — test zawierania jest zachowawczy o ~0,05 m: luz 0,2 m)
    for (const b of w.budynki) {
      const luz = b.rola === 'siatka' ? 0.2 : 0;
      assert.ok(prostokatWKsztalcie(P.ksztalt, b.x, b.y, b.obrot, b.dl - luz, b.gl - luz, 0), `${b.klocek} (${b.x}, ${b.y}) poza obrysem`);
    }
    for (let a = 0; a < w.budynki.length; a++) for (let c = a + 1; c < w.budynki.length; c++) {
      assert.ok(!sat(w.budynki[a], w.budynki[c], ZABUDOWA.szczelina - 0.05), `nakładają się ${a} i ${c}`);
    }
    assert.ok(w.liczby.pokrycie >= PROGI.pokrycie, `pokrycie ${w.liczby.pokrycie}`);
    assert.ok(w.liczby.front >= PROGI.front, `front ${w.liczby.front}`);
    assert.equal(JSON.stringify(zabudujStrefe(strefa, { ziarno: 7 })), JSON.stringify(w));
    // kształt jako dane: po JSON ten sam wynik
    assert.equal(JSON.stringify(zabudujStrefe(JSON.parse(JSON.stringify(strefa)), { ziarno: 7 })), JSON.stringify(w));
  });
}

test('zabudowa strefy: pełny prostokąt oczek — kwartały w środkach oczek (jak dotąd), także bez znacznika regularnej', () => {
  const s = siatkaBloku(1200, -400, 0.35);
  // teren bloku planu: 2 · 250 + 224 × 2 · 180 + 154 m (kwartały skrajnych oczek stykają się z krawędzią)
  const blok = prostokat(1200, -400, 0.35, 724, 514);
  for (const regularna of [true, false]) {
    const w = zabudujStrefe({ id: 'blok', ksztalt: blok, regularna, siatka: s });
    const siatkowe = w.budynki.filter((b) => b.rola === 'siatka');
    assert.equal(siatkowe.length, 9);
    siatkowe.forEach((b, k) => {
      assert.ok(Math.abs(b.x - s.oczka[k][0]) < 0.01 && Math.abs(b.y - s.oczka[k][1]) < 0.01);
      assert.ok(Math.abs(b.obrot - 0.35) < 1e-4);
    });
  }
});

test('zabudowa strefy: wynik jednej strefy nie zależy od innych', () => {
  const A = { id: 'a', ksztalt: KSZTALTY[2].ksztalt, siatka: KSZTALTY[2].siatka };
  const sam = JSON.stringify(zabudujStrefe(A, { ziarno: 3 }));
  zabudujStrefe({ id: 'b', ksztalt: KSZTALTY[0].ksztalt }, { ziarno: 3 });
  assert.equal(JSON.stringify(zabudujStrefe(A, { ziarno: 3 })), sam);
});

test('plansza kształtów strony złożonej: grunt po obrysie bez NaN, układ powtarzalny, budynki w strefach', async () => {
  const { strefyPlanszy, gruntPlanszy } = await import('../src/game/cityPlan/planszaStref.js');
  const { ukladPlanszy } = await import('../dema/budynki-miasta/uklad.js');
  const { readFileSync } = await import('node:fs');
  const strefy = strefyPlanszy();
  const g = gruntPlanszy(strefy);
  assert.ok(g.kawalki.length > 0 && g.liczby.trojkaty > 1000);
  for (const k of g.kawalki) for (const v of k.pozycje) assert.ok(Number.isFinite(v));
  const modele = JSON.parse(readFileSync(new URL('./helpers/lzSpis.json', import.meta.url), 'utf8')).modele;
  const u = ukladPlanszy(strefy, { ziarno: 417.3, lz: { modele } });
  assert.equal(JSON.stringify(ukladPlanszy(strefy, { ziarno: 417.3, lz: { modele } })), JSON.stringify(u));
  assert.ok(u.liczby.kwartaly > 0 && u.liczby.wieze > 0);
  assert.equal(new Set(u.pozycje.filter((p) => p.rodzaj === 'ccg').map((p) => p.odmiana)).size, 5, 'wieże wszystkich odmian katalogu');
  const wg = Object.fromEntries(strefy.map((s) => [s.id, s]));
  for (const p of u.pozycje) assert.ok(prostokatWKsztalcie(wg[p.strefa].ksztalt, p.x, p.y, p.obrot, 20, 20, 0), `${p.rodzaj} (${p.x}, ${p.y}) poza strefą ${p.strefa}`);
});
