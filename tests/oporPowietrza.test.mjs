// Opór powietrza (`src/okrety-szkielet/oporPowietrza.js`): prędkość ustalona z gęstości, cięższe manewry, nic w próżni.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scena, ustalona } from '../scripts/opor-powietrza.mjs';
import { manewryWPowietrzu, oporBryly, zdazyStanac } from '../src/okrety-szkielet/oporPowietrza.js';
import { oplyw, rozkazLotu } from '../src/okrety-szkielet/aerodynamika.js';
import { strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { utworzLot } from '../src/okrety-szkielet/lot.js';
import { ORBITA } from '../src/game/planeta21/uklad.js';

const DT = 1 / 60, W = { dopalacz: false }, WS = { dopalacz: true };
const KLAWISZE = { W: 'naprzod', S: 'wstecz', '+': 'dopalacz', R: 'gora', F: 'dol', A: 'lewo', D: 'prawo', Q: 'bokL', E: 'bokP',
  '↑': 'dziobGora', '↓': 'dziobDol', '←': 'beczkaL', '→': 'beczkaP' };
function trzymaj(sc, stery) { for (const [k, pole] of Object.entries(KLAWISZE)) sc.wejscie[pole] = stery.includes(k); }
function lec(S, s, stery = '') { trzymaj(S.sc, stery); for (let i = 0; i < Math.round(s / DT); i++) S.sc.krok(); }
/** Czas [s] do spełnienia warunku na trzymanych sterach. */
function czas(S, stery, warunek, maks = 60) { trzymaj(S.sc, stery); let n = 0; while (!warunek(S.a) && n * DT < maks) { S.sc.krok(); n++; } return n * DT; }

test('pełny ciąg przy gruncie Ziemi ustala się dużo niżej niż w dawnym locie, a z wysokością rośnie bez skoku do dawnych wartości', () => {
  const w = ustalona('earth', 0, 'nowy', W), ws = ustalona('earth', 0, 'nowy', WS);
  assert.ok(w > 450 && w < 600, `W ${w}`);
  assert.ok(ws > 900 && ws < 1100, `W + Shift ${ws}`);
  for (const o of [W, WS]) {
    let dawna = 0;
    for (let h = 0; h <= 60000; h += 1000) {
      const v = ustalona('earth', h, 'nowy', { ...o, s: 60 });
      assert.ok(v > dawna - 0.5 && (!dawna || v / dawna < 1.09), `${h} m: ${dawna} → ${v}`);
      dawna = v;
    }
    const stara = ustalona('earth', 60000, 'dawny', o);
    assert.ok(dawna > 0.99 * stara && dawna <= stara, `60 km: ${dawna} wobec ${stara}`);
    assert.equal(ustalona('earth', ORBITA, 'nowy', o), ustalona('earth', ORBITA, 'dawny', o), 'nad atmosferą bez zmian');
  }
});

test('gęstsze powietrze znaczy wolniej: Wenus < Ziemia = Mars, chmury Jowisza pośrodku', () => {
  const v = (id, h = 0) => ustalona(id, h, 'nowy', WS);
  assert.equal(v('mars'), v('earth'));
  assert.ok(v('venus') > 350 && v('venus') < 0.65 * v('earth'), `${v('venus')}`);
  assert.ok(v('jupiter') > v('earth') && v('jupiter', -40000) < v('jupiter') && v('jupiter', 60000) > v('jupiter'));
});

test('za szybki okręt wytraca prędkość oporem do tej samej wartości, klapy i ciąg wsteczny obniżają ją jeszcze bardziej', () => {
  const v = ustalona('earth', 0, 'nowy', W), z = o => ustalona('earth', 0, 'nowy', { ...W, ...o });
  assert.ok(Math.abs(z({ v0: 5000 }) - v) < 1);
  assert.ok(z({ rewers: 1 }) < 0.88 * v, `rewers ${z({ rewers: 1 })}`);
  assert.ok(z({ klapy: true }) < 0.96 * v, `klapy ${z({ klapy: true })}`);
  assert.equal(z({ rewers: undefined }), v, 'bez pola `rewers` w migawce');
  const p = strefaPlanety({ id: 'earth' }, null);
  Object.assign(p.stan, { rho: 1.225, mach: 1.5 });
  const czysty = oporBryly(p);
  p.stan.klapy = 1; const zKlapami = oporBryly(p);
  p.stan.rewers = 1; assert.ok(zKlapami > 1.3 * czysty && oporBryly(p) > 1.3 * zKlapami);
});

test('prędkość ustalona i hamowanie nie zależą od kroku fizyki 60 / 120 Hz', () => {
  for (const o of [W, WS]) for (const h of [0, 20000]) {
    const a = ustalona('earth', h, 'nowy', o), b = ustalona('earth', h, 'nowy', { ...o, dt: 1 / 120 });
    assert.ok(Math.abs(a / b - 1) < 0.005, `${h}: ${a} ${b}`);
  }
  // hamowanie w trakcie: 3 s od 5000 m/s na 20 km
  const [a, b] = [1 / 60, 1 / 120].map(dt => ustalona('earth', 20000, 'nowy', { ...W, v0: 5000, s: 3, dt }));
  assert.ok(a < 4000 && Math.abs(a / b - 1) < 0.005, `${a} ${b}`);
});

test('opór nigdy nie dodaje energii ani nie odwraca ruchu, w każdym ustawieniu, z klapami i ciągiem wstecznym', () => {
  const p = strefaPlanety({ id: 'earth' }, null), a = p.stan, s = { vx: 0, vy: 0, vz: 0 };
  for (let i = 0; i < 4000; i++) {
    // kadłub obrócony wokół osi poprzecznej o f, kierunek lotu dowolny
    const f = i * 0.7, g = i * 1.31, q = i * 0.37, v = 20 + (i * 97) % 6000;
    p.dx = Math.cos(f); p.dz = Math.sin(f); p.ux = -Math.sin(f); p.uz = Math.cos(f);
    s.vx = v * Math.cos(g) * Math.cos(q); s.vy = v * Math.sin(g) * Math.cos(q); s.vz = v * Math.sin(q);
    a.h = (i * 613) % 90000; a.reczny = i % 2 === 0; a.klapyWl = i % 3 === 0; a.rewers = i % 5 / 4;
    const x = s.vx, y = s.vy, z = s.vz;
    oplyw(p, s, i % 7 ? DT : 1 / 30);
    assert.ok(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz <= v * v * (1 + 1e-12), `${i}`);
    assert.ok(a.reczny || x * s.vx + y * s.vy + z * s.vz >= 0, `${i}: ruch wstecz`);
    assert.ok(a.opor >= 0 && Number.isFinite(a.opor));
  }
});

test('w próżni nic się nie zmienia: lot nad Luną co do bitu, kosmos, orbita i gryz Ziemi bez mnożników', async () => {
  const bieg = async tryb => {
    const S = await scena('luna', 12000, tryb), b = S.b;
    lec(S, 1, 'WA+'); lec(S, 1, 'QR↓W'); lec(S, 1, '→D'); lec(S, 1, 'S'); lec(S, 1, 'F+');
    assert.ok(S.a.rho === 0 && S.a.predkosc > 50);
    return [b.pos, b.vel, b.angVel].flatMap(v => [v.x, v.y, v.z]);
  };
  assert.deepEqual(await bieg('nowy'), await bieg('dawny'));
  const s = utworzLot(), mnozniki = () => [s.bokPowietrza, s.tlumObrotu, s.obrotPostawa, s.obrotMaksPostawa];
  const strefa = (id, h, pola) => { const p = strefaPlanety({ id }, null); p.stan.h = h; return Object.assign(p, { stan: { ...p.stan, h, ...pola } }); };
  for (const p of [null, strefa('earth', ORBITA), strefa('mercury', 100), strefa('earth', -900000, { wGryzie: true })]) { manewryWPowietrzu(s, p); assert.deepEqual(mnozniki(), [1, 0, 1, 1]); }
  manewryWPowietrzu(s, strefa('earth', 0));
  assert.ok(s.bokPowietrza < 0.6 && s.obrotPostawa < 0.6 && s.obrotMaksPostawa < 0.7 && s.tlumObrotu > 0.2);
});

for (const okret of ['supercapital-tn', 'supercapital-mars']) {
  test(`${okret}: przy gruncie wszystkie obroty i przesuw w bok są cięższe, a stabilizacja dalej trzyma i wyrównuje`, async () => {
    const pomiar = async (tryb, h = 6000) => {
      const nowa = () => scena('earth', h, tryb, okret), kat = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
      const A = await nowa(), k0 = A.a.kurs, kurs = czas(A, 'A', a => kat(a.kurs, k0) > Math.PI / 4);
      const dziob = czas(await nowa(), '↓', a => a.kat < -Math.PI / 6);
      const B = await nowa(), beczka = czas(B, '←', a => a.przechyl < -Math.PI / 3);
      const Q = await nowa(); lec(Q, 3, 'Q'); const bok = Q.a.v;
      assert.ok(rozkazLotu(B.p, 'poziom', B.sc.lot)); lec(B, 8);
      assert.ok(Math.abs(B.a.przechyl) < 0.01 && Math.abs(B.a.kat) < 0.01, `wyrównanie: ${B.a.przechyl} ${B.a.kat}`);
      return { kurs, dziob, beczka, bok };
    };
    const n = await pomiar('nowy'), d = await pomiar('dawny');
    for (const k of ['kurs', 'dziob', 'beczka']) assert.ok(n[k] > 1.15 * d[k] && n[k] < 2.2 * d[k], `${k}: ${d[k].toFixed(2)} → ${n[k].toFixed(2)} s`);
    assert.ok(n.bok < 0.7 * d.bok && n.bok > 0.3 * d.bok, `bok: ${d.bok} → ${n.bok} m/s`);
  });

  test(`${okret}: nurkowanie z orbity zwalnia samo, „Hamuj” zostawia dość drogi, potem lądowanie i start`, async () => {
    const S = await scena('earth', 141000, 'nowy', okret), { sc, p, a } = S;
    lec(S, 4, '↓W+');
    let v = 0, hamowanie = 0;
    trzymaj(sc, 'W+');
    for (let i = 0; i < 6000 && !a.hamuj && !a.rozbity; i++) { v = a.predkosc; sc.krok(); hamowanie = Math.max(hamowanie, (v - a.predkosc) / DT); }
    assert.ok(a.predkosc > 900 && a.predkosc < 1700 && a.zapas < 9000, `ostrzeżenie na ${a.zapas} m przy ${a.predkosc} m/s`);
    assert.ok(hamowanie > 200 && hamowanie < 650, `opór hamuje z orbity do ${hamowanie} m/s²`);
    rozkazLotu(p, 'poziom', sc.lot);
    assert.ok(czas(S, 'S', x => !x.reczny, 20) < 10 && !a.rozbity && a.zapas > 0 && a.predkosc < 2, `S zatrzymuje, ${a.zapas} m`);
    czas(S, 'F+', x => x.naGruncie || x.rozbity);
    assert.ok(a.naGruncie && !a.rozbity && a.uderzenie < 4, a.powod);
    lec(S, 2);
    const start = czas(S, 'R+', x => x.h > ORBITA, 120);
    assert.ok(!a.naGruncie && a.h > ORBITA && start < 75, `start ${start} s`);
  });
}

test('bez stabilizacji obrót w powietrzu gaśnie, a w próżni trwa', async () => {
  const beczka = async (id, h) => {
    const S = await scena(id, h, 'nowy');
    S.sc.przelaczStabilizacje(false);
    const tempo = () => { const w = S.b.angVel; return Math.sqrt(w.x * w.x + w.y * w.y + w.z * w.z); };
    lec(S, 1, '←'); const t0 = tempo(); lec(S, 4);
    return tempo() / t0;
  };
  assert.ok(await beczka('earth', 6000) < 0.65);
  assert.ok(Math.abs(await beczka('luna', 12000) - 1) < 0.01);
});

test('przełącznik działa w biegu i przeżywa reset, dawny wariant wraca do dawnych prędkości', async () => {
  const S = await scena('earth', 6000, 'nowy');
  assert.equal(S.sc.trybOporu, 'nowy');
  assert.equal(S.sc.ustawOpor('dawny'), 'dawny');
  S.sc.krok(); assert.equal(S.p.oporDawny, true); assert.equal(oporBryly(S.p), 0);
  S.sc.reset(); assert.equal(S.sc.trybOporu, 'dawny');
  assert.equal(S.sc.ustawOpor('cokolwiek'), 'nowy');
  assert.ok(ustalona('earth', 0, 'dawny', WS) > 3000);
});

test('droga hamowania: w próżni v² / 2a, w powietrzu krótsza', () => {
  const p = strefaPlanety({ id: 'luna' }, null); p.stan.h = 90000;
  assert.ok(zdazyStanac(p, -1000, 2710, 185) && !zdazyStanac(p, -1000, 2695, 185) && !zdazyStanac(p, -5, 0, 185));
  const z = strefaPlanety({ id: 'earth' }, null); z.stan.h = 2500;
  assert.ok(zdazyStanac(z, -1000, 2300, 185));
  z.oporDawny = true; assert.ok(!zdazyStanac(z, -1000, 2300, 185));
});
