// Ruch w ringu w rdzeniu (`src/okrety-szkielet/ruchRingu/stan.js`) na prawdziwych okrętach: duży statek jak duża bryła lodu, mały jak mała,
// powolne otarcie odsuwa statek zamiast go rozbijać, olbrzym na pochylni i platforma toru zostają na miejscu, migawka niesie same poprawki.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { najblizszaBrama21, sektorBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { LINIA_RUCHU, STATKI_RUCHU, TYP_RUCHU, ZAPIS, pochylniaZajeta21 } from '../src/game/ringStocznia/ruchRingu21.js';
import { RUCH_RINGU, RuchRinguSceny, daneRuchuRingu, ustawRuchRingu } from '../src/okrety-szkielet/ruchRingu/stan.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, DT = 1 / 60;
const m = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(m, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
const u = ukladStoczni(wejscieStoczni(m, [], 'C')), o = u.droga.orbita, S = u.srodekRingu, K = 60 * o.krok, P0 = punktOrbity21(S, o, K), POCZ = { X: P0.x, Y: P0.y }, SF = { x: S.x - POCZ.X, y: S.y - POCZ.Y };
const dane = () => structuredClone(daneRuchuRingu(u.droga, S, POCZ, false));

/**
 * Scena z okrętem `klucz` i ruchem ringu. Ruch siedzi w miejscu pierścieni, czyli tam, gdzie woła go krok sceny. `ustepuja` = false: statki
 * trzymają się wzoru, żeby zderzenie na pewno nastąpiło.
 */
async function scena(klucz = 'atlas', { ustepuja = false } = {}) {
  const sc = await scenaAi(klucz, [], { zderzenia: 'kruche' }), ruch = new RuchRinguSceny(dane()), { R, U } = ruch, zd = [];
  sc.pierscienie = { poczatekKroku: () => ruch.poczatekKroku(), krok: (s, d) => ruch.krok(s, d), wPoblizu: () => true, odcinek: () => false, migawka: () => null, zastosuj() {}, wyczysc() {} };
  if (!ustepuja) { const krok = U.krok; U.krok = (dt) => { const k = U.stan.ile; U.stan.ile = 0; krok(dt); U.stan.ile = k; R.CZYNNE.fill(1); R.ZASIEG.fill(4000); return R.zbierz(); }; }
  const g = sc.gracz, com = g.d.com;
  return { sc, ruch, R, U, zd, g, b: g.model.bodies[0],
    /** Początek modelu okrętu w osiach ringu, kurs od kierunku lotu, prędkość w osiach ringu [wzdłuż, w bok, w górę]. */
    postaw(s, bok, z, kurs, [vs, vb, vz] = [0, 0, 0]) { const p = punktOrbity21(SF, o, s, bok, z), y = p.kurs + kurs, c = Math.cos(p.kurs), n = Math.sin(p.kurs); g.ustawPoze(p.x - Math.cos(y) * com[0] + Math.sin(y) * com[1], p.y - Math.sin(y) * com[0] - Math.cos(y) * com[1], z - com[2], y, vs * c - vb * n, vs * n + vb * c, vz); },
    /** Statek typu `typ` na linii `l` najbliżej miejsca K w chwili sceny; pozostałe z tej okolicy znikają. */
    sam(typ, l, okolo = K) { R.WE[0] = sc.czas; R.WE[1] = okolo; R.WE[2] = 0; R.WE[3] = 0; R.CZYNNE.fill(1); R.ZASIEG.fill(NaN); const n = R.zbierz(); let i = -1; for (let j = 0; j < n; j++) if (R.TYP[j] === typ && R.LINIA[j] === l && (i < 0 || Math.abs(R.S[j] - okolo) < Math.abs(R.S[i] - okolo))) i = j; const w = { k: R.KLUCZ[i], s: R.S[i], bok: R.BOK[i], z: R.Z[i], v: R.V[i] }; for (let j = 0; j < n; j++) if (j !== i && R.LINIA[j] < LINIA_RUCHU.DWORZEC) U.wybij(j); return w; },
    kroki(n, co = null) { for (let i = 0; i < n; i++) { sc.krok(); zd.push(...ruch.zdarzenia); co?.(i); } }
  };
}

test('czołowe zderzenie z frachtowcem: okręt traci płyty i pęd, frachtowiec się rozpada i znika z ruchu', BEZ, async () => {
  const w = await scena(), q = w.sam(TYP_RUCHU.FRACHTOWIEC, 0), r = w.g.d.promien; w.postaw(q.s - 254 - r - 80, q.bok, q.z, 0, [300, 0, 0]); const v0 = Math.hypot(w.b.vel.x, w.b.vel.y);
  w.kroki(90);
  const rozbicie = w.zd.filter((z) => z.rodzaj === 'rozbicie'); assert.equal(rozbicie.length, 1); const z = rozbicie[0];
  assert.equal(z.klucz, q.k); assert.equal(z.typ, TYP_RUCHU.FRACHTOWIEC); assert.ok(z.predkosc > 250 && z.dl > 500 && Math.abs(Math.hypot(z.vx, z.vy) - 285) < 60, JSON.stringify(z));
  assert.ok(w.R.brak(q.k)); assert.ok(w.g.stan.licz.oderwane >= 5 && w.g.zerwLicz > 3 && !w.g.zniszczony, `${w.g.stan.licz.oderwane} płyt, ${w.g.zerwLicz} belek`);
  assert.ok(Math.hypot(w.b.vel.x, w.b.vel.y) < v0 - 15); assert.ok(w.g.ostatniStyk > 0);
});

test('mały statek: jedno trafienie w miejscu dotyku i wybuch, okręt leci dalej', BEZ, async () => {
  const w = await scena(), q = w.sam(TYP_RUCHU.PROM, 4); w.postaw(q.s - 32 - w.g.d.promien - 60, q.bok, q.z + 20, 0, [250, 0, 0]);
  w.kroki(120); assert.equal(w.zd.length, 1); assert.equal(w.zd[0].rodzaj, 'rozbicie'); assert.equal(w.zd[0].klucz, q.k); assert.equal(w.zd[0].typ, TYP_RUCHU.PROM);
  const p = w.g.model.doRamy(w.zd[0].x, w.zd[0].y, w.zd[0].z, [0, 0, 0]); assert.ok(p.every(Number.isFinite)); assert.ok(w.ruch.licz.trafienia === 1 && w.g.stan.licz.oderwane < 40 && !w.g.zniszczony); assert.ok(w.R.brak(q.k));
});

test('statek dogania wolniejszy okręt: lekkie uderzenie odpycha oba, nikt się nie rozpada, a statek zostaje w ruchu z poprawką', BEZ, async () => {
  const w = await scena(), q = w.sam(TYP_RUCHU.FRACHTOWIEC, 0), v = -245; w.postaw(q.s - 254 - w.g.d.promien - 40, q.bok, q.z, Math.PI, [v, 0, 0]);
  // okręt trzyma prędkość, żeby zderzenie było wolne przez cały czas
  const t = punktOrbity21(SF, o, q.s).kurs; let styk = 0; w.kroki(720, () => { if (!styk && w.ruch.licz.styki) styk = 1; if (!styk) { w.b.vel.x = v * Math.cos(t); w.b.vel.y = v * Math.sin(t); } });
  assert.ok(w.ruch.licz.styki > 0); assert.equal(w.zd.filter((z) => z.rodzaj === 'rozbicie').length, 0); assert.ok(!w.R.brak(q.k));
  const Z = w.R.zapisy; Z.KL[0] = q.k; const r = Z.szukaj(); assert.ok(r >= 0 && Z.STAN[r] === ZAPIS.ZYWY && Z.DS[r] < 0 && Z.RANY[r] < 1, 'statek zwolnił i pamięta uderzenie'); assert.ok(w.g.stan.licz.oderwane < 60 && !w.g.zniszczony);
});

test('mała fregata czołowo we frachtowiec wychodzi na tym najgorzej', BEZ, async () => {
  const w = await scena('custos'), q = w.sam(TYP_RUCHU.FRACHTOWIEC, 0), n = w.b.activeNodes; w.postaw(q.s - 254 - w.g.d.promien - 40, q.bok, q.z, 0, [120, 0, 0]);
  w.kroki(60); assert.ok(w.g.model.bodies[0].activeNodes < n * .8 || w.g.stan.licz.oderwane > 60, `${n} → ${w.g.model.bodies[0].activeNodes}, płyt ${w.g.stan.licz.oderwane}`);
});

test('okręt schodzi na szlak: statki same go omijają, bez jednego zderzenia', BEZ, async () => {
  const w = await scena('atlas', { ustepuja: true }); w.postaw(K, -705, 200, 0);
  let najwiecej = 0; w.kroki(35 * 60, (i) => { w.b.vel.x = w.b.vel.y = 0; w.b.vel.z = i < 24 * 60 ? -45 : 0; najwiecej = Math.max(najwiecej, w.U.stan.ustepuja); });
  assert.equal(w.zd.length, 0, JSON.stringify(w.zd[0])); assert.ok(najwiecej > 5); assert.ok(w.ruch.migawka().p.length > 8);
});

test('wielki frachtowiec na pochylni jest częścią ringu: okręt się odbija, a on stoi', BEZ, async () => {
  let k = 60; while (!pochylniaZajeta21(o, u.droga.montaz, k)) k++; const s = (k + .5) * o.krok, w = await scena('atlas', { ustepuja: true });
  w.postaw(s - 169 - w.g.d.promien - 60, 2700, -300, 0, [120, 0, 0]); w.kroki(200);
  assert.ok(w.ruch.licz.styki > 0 && w.zd.length > 0 && w.zd.every((z) => z.rodzaj === 'styk' && z.typ === TYP_RUCHU.OLBRZYM)); const c = Math.cos(punktOrbity21(SF, o, s).kurs), n = Math.sin(punktOrbity21(SF, o, s).kurs); assert.ok(w.b.vel.x * c + w.b.vel.y * n < 40, 'dalej nie poleciał');
});

test('platforma toru ze statkiem: okręt się od niej odbija, a ona jedzie dalej; rozpędzona za Bramą nie liczy styku', BEZ, async () => {
  const w = await scena('atlas', { ustepuja: true }), e = { rodzaj: 'jacht', pol: 282, s: K + 1400, y: 0, v: 0, vy: 0, gracza: false };
  w.sc.tor = null; const kol = { czynna: true, lista: [e], poza: (q, wy) => { wy.z = -199; wy.kat = 0; return wy; } }, st = { kol, zwrot: 1, naRing: (s) => s }; Object.defineProperty(w.sc, 'tor', { get: () => null, set() {}, configurable: true });
  const krok = w.ruch.krok.bind(w.ruch); w.ruch.krok = (sc, d) => krok(new Proxy(sc, { get: (t, p) => (p === 'tor' ? { st } : t[p]) }), d);
  w.postaw(K, 0, -150, 0, [90, 0, 0]); w.kroki(240); assert.ok(w.ruch.licz.styki > 0 && w.zd.some((z) => z.typ === -1 && z.rodzaj === 'styk')); assert.equal(e.s, K + 1400);
  const b = w.ruch.licz.styki; e.v = RUCH_RINGU.platforma.znika + 1; w.postaw(K + 1200, 0, -150, 0); w.kroki(5); assert.equal(w.ruch.licz.styki, b);
  // stacja w mieście B: ta sama platforma liczona w drodze jazdy w drugą stronę stoi w tym samym miejscu ringu, a jadąca ma prędkość w stronę malejącej drogi
  const S0 = 2e8; Object.assign(st, { zwrot: -1, naRing: (s) => K + S0 - s }); Object.assign(e, { s: S0 - 1400, v: 0 }); w.postaw(K, 0, -150, 0, [90, 0, 0]); w.kroki(240); assert.ok(w.ruch.licz.styki > b);
  const A = w.ruch._s, pred = [1, -1].map((zwrot) => { Object.assign(st, { zwrot, naRing: (s) => (zwrot > 0 ? s : K + S0 - s) }); Object.assign(e, { s: zwrot > 0 ? K : S0, v: 60 }); w.postaw(K, 0, -40, 0); w.kroki(1); const k = punktOrbity21(SF, o, K).kurs, c = Math.cos(k), n = Math.sin(k); return [A.x, A.y, A.dx * c + A.dy * n, A.vx * c + A.vy * n].map((q) => +q.toFixed(3)); }); assert.deepEqual(pred, [[...pred[0].slice(0, 2), 1, 60], [...pred[0].slice(0, 2), -1, -60]]);
});

test('rozkaz i migawka: same liczby, lustro dostaje poprawki i każde zdarzenie raz, reset i odlot z ringu czyszczą', BEZ, async () => {
  const d = dane(); assert.ok(!JSON.stringify(Object.keys(d.orbita)).includes('miasto')); const sc = {}; assert.equal(ustawRuchRingu(sc, d), true); assert.ok(sc.ruchRingu instanceof RuchRinguSceny); assert.equal(ustawRuchRingu(sc, null), false); assert.equal(sc.ruchRingu, null);
  const w = await scena('atlas', { ustepuja: true }), lustro = new RuchRinguSceny(dane()); w.postaw(K, -705, -1110, 0); w.kroki(3); const ile = w.zd.length; assert.ok(ile > 0, 'okręt wstawiony w środek ruchu');
  let zebrane = 0; const mig = []; w.kroki(120, () => { const p = w.ruch.migawka(); mig.push(p && structuredClone(p)); });
  for (const p of mig) for (let raz = 0; raz < 2; raz++) { lustro.zastosuj(p); zebrane += lustro.zdarzenia.length; } assert.equal(zebrane, w.zd.length - ile);
  assert.deepEqual([...lustro.poprawki], [...w.R.zapisz()]); lustro.R.wczytaj(lustro.poprawki); assert.equal(lustro.R.zapisy.licz.zapisow, w.R.zapisy.licz.zapisow);
  // odlot daleko od ringu: ruch wraca na wzór, a krok nic nie robi
  w.postaw(K, 60000, 0, 0); w.kroki(2); assert.equal(w.R.zapisy.licz.zapisow, 0); assert.equal(w.R.stan.n, 0); assert.equal(w.ruch.migawka(), null);
  w.ruch.wyczysc(); assert.ok(Number.isNaN(w.ruch.s));
});

test('brama wyjęta z montażu nie ma ruchu także w rdzeniu', () => {
  const i = najblizszaBrama21(o, K), id = u.droga.montaz.adres(sektorBramy21(o, i), u.droga.montaz.pola.zaklad), d = dane(), policz = (r) => { r.R.CZYNNE.fill(1); r.R.WE[0] = 9; r.R.WE[1] = K; r.R.WE[2] = 0; r.R.WE[3] = 300; let n = 0; for (let j = 0, k = r.R.zbierz(); j < k; j++) n += r.R.LINIA[j] === LINIA_RUCHU.FRACHT_BRAM; return n; };
  const pelny = policz(new RuchRinguSceny(d)); d.wyjete.push(id); assert.ok(pelny > 5 && policz(new RuchRinguSceny(d)) < pelny);
  assert.ok(STATKI_RUCHU.every((t) => t.promien > 0));
});
