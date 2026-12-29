// Stocznia wojskowa w polu ścian ringu (`stoczniaZderzenia.js`, wypiek `scripts/stocznia-w-gry.mjs zderzenia`) i droga gracza z doku: basen, brama, kanał, krawędź, wylot alei, plac miasta.
import assert from 'node:assert/strict';
import test from 'node:test';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import './helpers/ladRingu.mjs';
import { budowa, kroki, naRingu, ring, scenaPrzyRingu, wRingu } from './helpers/ringGry.mjs';
import { LUZ, pomiar, steryZlotej, zlotaLinia } from '../scripts/stocznia-trasa.mjs';
import { lewaOrbity21 } from '../src/game/ringStocznia/lewa21.js';
import { RODZAJ_MIASTA21 } from '../src/game/ringStocznia/bryly21/miasto21.js';
import { STOCZNIA_W, redaStoczni } from '../src/game/ringSzeroki/stocznia.js';
import { gniazdaStoczni, wFizyce } from '../src/okrety-szkielet/dok/stanowiska.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { rozkazDoku } from '../src/okrety-szkielet/dok/dok.js';

const BEZ = { skip: !saDaneOkretow && 'brak danych okrętów' }, w = ring('Ziemia', { przerwa: true }), s0 = STOCZNIA_W.s, P = STOCZNIA_W.pirs, wB = STOCZNIA_W.basen, out = { n: [0, 0, 0], rodzaj: 0 };
const pole = () => { const p = budowa(w).ring.pole; p.zabudowa.zMapaLadu(); return p; };
/** Gniazdo gracza w fizyce tej sceny. */
const gniazda = () => wFizyce(gniazdaStoczni(P, (x, b) => { const p = naRingu(w, s0 + x, b, 0); return { x: p.x + w.u.X, y: p.y + w.u.Y, kurs: p.kurs }; }), w.u);

test('basen jest pusty aż po dno, a za jego brzegiem leży zwykły pokład', () => {
  const F = pole(), d = (x, b, z) => F.odstep(s0 + x, b, z, out);
  for (const x of [-5600, 2600, 5000]) { assert.ok(d(x, 9000, -850) > 150, `x ${x}: ${d(x, 9000, -850)}`); const dno = d(x, 9000, wB.dno + 120); assert.ok(dno > 60 && dno < 126, `dno w x ${x}: ${dno}`); assert.ok(d(x, 9000, wB.dno - 60) < 0, 'pod dnem jest kadłub ringu'); }
  assert.ok(d(-1000, 8000, 0) < 0, 'Augusta stoi na pochylni'); assert.ok(d(-2720, 4970, 0) < 0 && out.rodzaj === RODZAJ_MIASTA21.stocznia, 'Aquila przy nabrzeżu');
  assert.ok(d(wB.od - 600, 6000, -900) < 0 && d(wB.do + 700, 5200, -900) < 0, 'pokład obok basenu'); const q = d(8300, 5400, -700); assert.ok(q > 60 && q < 150, `nad pokładem ${q}`);
  // skok wartości między kawałkami pola: okręt nie dostaje ściany w środku lotu
  for (const x of [-5780, -2300, 1200, 4500]) for (const z of [0, 900]) { const a = d(x - 3, 6200, z), b = d(x + 3, 6200, z); assert.ok(Math.abs(a - b) < 20, `styk w x ${x}: ${a} i ${b}`); }
});

test('w przęsłach stoczni nie ma zwykłych doków, a brama G obok i doki dalej zostają', () => {
  const L = lewaOrbity21(w.o), K = w.o.krok, x0 = s0 - w.o.obwod, ids = new Set(); for (let k = Math.floor((x0 + STOCZNIA_W.od) / K) + 1; (k + 1) * K < x0 + STOCZNIA_W.do; k++) L.moduly(k, (id) => ids.add(id)); assert.deepEqual([...ids].sort(), ['keja-gladka', 'keja-rozdzielnia']);
  const p = L.przeslo(Math.floor((x0 + STOCZNIA_W.do + 900) / K), {}); assert.equal(p.przeszkoda, 2, 'za wschodnim końcem stoi brama G');
});

test('małe okręty: gniazdo, basen, brama, kanał i krawędź na poziomie gry, dalej aleja aż po plac', BEZ, async () => {
  for (const [okret, gniazdo] of [['custos', 60], ['hasta', 30]]) {
    const sc = await scenaPrzyRingu(okret, w), M = pomiar({ sc, w, naRingu }), Z = M.zloto(0, 150); for (const q of Z) assert.ok(q.d >= (q.x < -5800 ? gniazdo : LUZ), `${okret} na x ${q.x.toFixed(0)}, b ${q.b.toFixed(0)}: ${q.d.toFixed(0)} m`);
    for (const z of [-5000, -9000, -14000]) assert.ok(M.aleja(z, 700) >= LUZ, `${okret}, wjazd ${z}`); for (const z of [-19000, -40000, -60000, -71500, -73500, -75000]) assert.ok(M.aleja(z, 700) >= LUZ, `${okret}, aleja ${z}`);
  }
});

test('Olimp i Augusta: nad stocznią i kanałem 2 km nad poziomem gry, wjazd w aleję 3,3 km nad lądem, a pod bramą placu 900 m', BEZ, async () => {
  for (const okret of ['olimp-mars', 'augusta-tn']) {
    const sc = await scenaPrzyRingu(okret, w), M = pomiar({ sc, w, naRingu }), [x, b, z] = redaStoczni(5300); assert.ok(M.przeswit(s0 + x, b, z, [1, 0, 0], [0, 0, 1]) > 150, `${okret} na redzie: ${M.przeswit(s0 + x, b, z, [1, 0, 0], [0, 0, 1])}`);
    for (const q of zlotaLinia(500)) assert.ok(M.przeswit(s0 + q[0], q[1], 2750, [Math.cos(q[2]), Math.sin(q[2]), 0], [0, 0, 1]) >= LUZ, `${okret} nad stocznią, x ${q[0].toFixed(0)}`); for (const q of M.zloto(2000, 400)) if (q.b < 1500) assert.ok(q.d >= LUZ, `${okret} nad kanałem: ${q.d}`);
    for (const z2 of [-5000, -7000, -10000, -14000, -18000]) assert.ok(M.aleja(z2, 3300) >= LUZ, `${okret}, wjazd ${z2}: ${M.aleja(z2, 3300)}`); for (const z2 of [-19000, -30000, -45000, -64000, -70000, -71500, -73000, -74000, -75000]) assert.ok(M.aleja(z2, 900) >= 40, `${okret}, aleja ${z2}: ${M.aleja(z2, 900)}`);
  }
  for (const okret of ['atlas', 'supercapital-tn', 'supercapital-mars']) { const sc = await scenaPrzyRingu(okret, w), M = pomiar({ sc, w, naRingu }), [x, b, z] = redaStoczni(1760); assert.ok(M.przeswit(s0 + x, b, z, [1, 0, 0], [0, 0, 1]) > 150, `${okret} na redzie: ${M.przeswit(s0 + x, b, z, [1, 0, 0], [0, 0, 1])}`); }
});

test('gniazdo w prawdziwych ścianach: start w uchwytach, odlot i powrót automatem, a po drodze żadnego otarcia', BEZ, async () => {
  const sc = await scenaPrzyRingu('custos', w); rozkazDoku(sc, 'miejsca', gniazda()); assert.ok(rozkazDoku(sc, 'start', 'N1').ok); let uderzen = 0; const licz = () => { uderzen += sc.ring.nZd; }; kroki(sc, 60, {}, licz); const g = sc.gracz, gdzie = () => { const q = wRingu(w, g.model.bodies[0].pos); return { x: q.luk - (s0 - w.o.obwod), b: q.bok, z: q.z }; };
  const a = gdzie(); assert.ok(Math.hypot(a.x - P.postoj, a.b - P.b) < 12, JSON.stringify(a)); rozkazDoku(sc, 'dok'); let n = 0; while (sc.dok.faza && n++ < 900) kroki(sc, 1, {}, licz); assert.equal(sc.dok.faza, null);
  kroki(sc, 900, { naprzod: true }, licz); const b = gdzie(); assert.ok(b.x > P.wylot + 900 && Math.abs(b.b - P.b) < 60, JSON.stringify(b)); assert.equal(uderzen, 0);
  sc.gracz.ustawPoze(...(() => { const p = naRingu(w, s0 + P.wylot + 1500, P.b + 250, 60); return [p.x, p.y, 60, p.kurs + 2.6, 0, 0, 0]; })()); kroki(sc, 5); const o = rozkazDoku(sc, 'dok'); assert.ok(o.ok, o.powod); n = 0; while (sc.dok.faza !== 'stoi' && n++ < 7200) kroki(sc, 1, {}, licz); assert.equal(sc.dok.faza, 'stoi', `po ${(n / 60).toFixed(0)} s`); assert.equal(uderzen, 0);
});

test('ściana gniazda zatrzymuje okręt jak każda ściana ringu', BEZ, async () => {
  const sc = await scenaPrzyRingu('custos', w), p = naRingu(w, s0 + P.postoj, P.b, 0), k = p.kurs + Math.PI / 2; sc.gracz.ustawPoze(p.x, p.y, 0, k, Math.cos(k) * 280, Math.sin(k) * 280, 0); const ile = [0]; kroki(sc, 240, {}, () => { ile[0] += sc.ring.nZd; }); const q = wRingu(w, sc.gracz.model.bodies[0].pos); assert.ok(ile[0] > 0, 'uderzenie'); assert.ok(Math.abs(q.bok - P.b) < 160, `bok ${q.bok}`);
});

test('złotą linią klawiszami gracza: fregata wylatuje z gniazda, skręca, mija bramę i staje nad kanałem bez otarcia', BEZ, async () => {
  const L = zlotaLinia(20), KL = { KeyW: 'naprzod', KeyS: 'wstecz', KeyA: 'lewo', KeyD: 'prawo', KeyQ: 'bokL', KeyE: 'bokP', KeyR: 'gora', KeyF: 'dol' }, O = w.o.obwod;
  for (const okret of ['fregata-tn', 'custos'].filter((k) => k in MODELE_SZKIELETU)) for (const v of [300, 500]) {
    const sc = await scenaPrzyRingu(okret, w), g = sc.gracz, p = naRingu(w, s0 + P.postoj, P.b, 0); g.ustawPoze(p.x, p.y, 0, p.kurs, 0, 0, 0); kroki(sc, 2); let otarc = 0, st = null, i = 0, q = null, linia = 0;
    for (; i < 60 * 90; i++) {
      const b = g.model.bodies[0], r = wRingu(w, b.pos), a = w.o.kat - r.luk / w.o.r, R = g.model.ramaM.R, ps = Math.atan2(R[3], R[0]) - a + Math.PI / 2, x = r.luk - s0; q = { x: x - O * Math.round(x / O), b: r.bok, z: r.z, psi: Math.atan2(Math.sin(ps), Math.cos(ps)), vx: b.vel.x * Math.sin(a) - b.vel.y * Math.cos(a), vb: b.vel.x * Math.cos(a) + b.vel.y * Math.sin(a), vz: b.vel.z, omega: b.angVel.z };
      if (i % 2 === 0) { st = steryZlotej(q, L, v); if (st.koniec) break; for (const k in sc.wejscie) sc.wejscie[k] = false; for (const k of st.klawisze) sc.wejscie[KL[k]] = true; linia = Math.max(linia, st.odLinii); } sc.krok(); otarc += sc.ring.nZd;
    }
    assert.ok(st.koniec, `${okret} ${v}: ${JSON.stringify(q)}`); assert.equal(otarc, 0, `${okret} ${v} m/s`); assert.ok(linia < 90, `${okret} ${v}: ${linia.toFixed(0)} m od linii`); assert.ok(Math.abs(q.b) < 250 && Math.abs(q.x - 9700) < 250, JSON.stringify(q)); assert.equal(g.wn.kadlub, 1);
  }
});
