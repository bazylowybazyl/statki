// Wezwania okrętów w nowej grze: szyki, droga dolotu, rezerwa i jej przebieg, eskorta w AI, światło przylotu. Fizyka i AI — prawdziwy rdzeń.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { ODSTEP, klin, kola, ksztaltOkretu, poLinii, przyGraczu, rozsun, zachodzi } from '../src/okrety-szkielet/wezwania/szyk.js';
import { biegDolotu, hamowanie, planDolotu } from '../src/okrety-szkielet/wezwania/dolot.js';
import { CZASY, REZERWA, Wezwania } from '../src/okrety-szkielet/wezwania/wezwania.js';
import { ESKORTA } from '../src/okrety-szkielet/wezwania/eskorta.js';
import { LIMIT_FLOT } from '../src/okrety-szkielet/swiat/floty.js';
import { TRYB_AI } from '../src/okrety-szkielet/ai/mozg.js';
import { steryZZamiaru, nowyZamiar } from '../src/okrety-szkielet/ai/pilot.js';
import { wejscieLotu } from '../src/okrety-szkielet/lot.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { AKCJE_WEZWAN } from '../src/gra/wezwania/akcje.js';
import { plytaRingu, plytaTN } from '../src/gra/wezwania/teren.js';
import { OPIS } from '../src/gra/wezwania/sylwetki.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { B, barwyOkretu, scena3d, ustawBarwy } from '../src/gra/interfejs/barwy.js';

const DANE = { skip: !saDaneOkretow && 'brak danych okrętów' }, DT = 1 / 60;
const FLOTA = {
  tn: ['pancernik-tn', 'niszczyciel-tn', 'fregata-tn'],
  zlomiarze: ['bellator', 'hasta', 'custos'],
  mars: ['pancernik-mars', 'niszczyciel-mars', 'fregata-mars']
};
const lista = [['a', 624, 392], ['b', 624, 392], ['c', 256, 144], ['c', 256, 144], ['c', 256, 144], ['d', 160, 72], ['d', 160, 72], ['d', 160, 72], ['d', 160, 72]].map(([klucz, m, szer]) => ({ klucz, m, szer }));
const GRACZ = { x: 0, y: 0, kurs: 0.7, m: 1760, szer: 704 }, PUSTO = { kule: [], ringi: [] };
const luka = (a, b) => -zachodzi(kola(a, new Float64Array(9)), kola(b, new Float64Array(9)), 0, [0, 0]);
const najmniejszaLuka = (L) => { let n = Infinity; for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) n = Math.min(n, luka(L[i], L[j])); return n; };
const kat = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('szyki: nikt na nikogo nie wchodzi, lżejszy ustępuje cięższemu, gracz i stojące okręty zostają na miejscu', () => {
  for (const L of [klin(lista, 300, 200, 1), przyGraczu(lista, GRACZ), klin(lista, 9000, 0, 0)]) {
    const w = rozsun(L, [GRACZ]); assert.equal(w.length, lista.length); assert.ok(najmniejszaLuka([GRACZ, ...w]) > ODSTEP * 0.6, `luka ${najmniejszaLuka([GRACZ, ...w])}`);
  }
  assert.equal(klin(lista, 9000, 0, 0)[0].klucz, 'a', 'największy na czele');
  const [duzy, maly] = rozsun([{ klucz: 'a', m: 624, szer: 392, x: 0, y: 0, kurs: 0 }, { klucz: 'd', m: 160, szer: 72, x: 60, y: 90, kurs: 0 }]);
  assert.ok(Math.hypot(duzy.x, duzy.y) < 0.2 * Math.hypot(maly.x - 60, maly.y - 90), 'pancernik prawie nie drgnął');
  const razem = rozsun([0, 1, 2].map(() => ({ klucz: 'd', m: 160, szer: 72, x: 5, y: 5, kurs: 0 }))); assert.ok(najmniejszaLuka(razem) > ODSTEP * 0.6, 'okręty w jednym punkcie też się rozchodzą');
});

test('linia: okręty równo po długości, największe w środku, dziobami do celu albo na zewnątrz od gracza', () => {
  const linia = Array.from({ length: 21 }, (_, i) => ({ x: 4000, y: -3000 + i * 300 })), g = { ...GRACZ, kurs: 0 };
  const w = poLinii(lista, linia, g); for (const q of w) { assert.ok(Math.abs(q.x - 4000) < 1 && Math.abs(q.y) <= 3000); assert.ok(kat(q.kurs, 0) < 0.1, 'na zewnątrz'); }
  assert.ok(Math.abs(w[0].y) < 800 && w[0].m === 624, 'największy przy środku linii');
  for (const q of poLinii(lista, linia, g, { x: -9000, y: 0 })) assert.ok(kat(q.kurs, Math.PI) < 0.1, 'do celu');
  assert.equal(poLinii([], linia, g).length, 0);
});

test('droga dolotu: wolna z kursem szyku, zajęta z krótszym dolotem albo innym kursem, bez wyjścia z podanym powodem', () => {
  const q = { klucz: 'custos', m: 160, szer: 72 }, mj = { x: 0, y: 0, z: 0, kurs: 0 }, p = planDolotu(q, mj, PUSTO);
  assert.equal(p.D, 3600); assert.equal(p.kurs, 0); assert.ok(Math.abs(p.x0 + 3600) < 1e-6 && p.y0 === 0);
  const okret = (o) => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, kurs: Math.PI / 2, m: 624, szer: 392, ...o });
  const kr = planDolotu(q, mj, { ...PUSTO, okrety: [okret({ x: -2600 })] }); assert.ok(kr.D < 2300 && kr.kurs === 0, 'okręt na torze: krótszy dolot');
  const bok = planDolotu(q, mj, { ...PUSTO, okrety: [okret({ x: -600 })] }); assert.ok(kat(bok.kurs, 0) > 0.2, 'okręt tuż za miejscem: inny kurs');
  assert.equal(planDolotu(q, mj, { ...PUSTO, okrety: [okret({ x: -1800, z: 900 })] }).D, 3600, 'okręt wysoko nad torem nie przeszkadza');
  const wRuchu = planDolotu(q, mj, { ...PUSTO, okrety: [okret({ x: -900, y: -900, vy: 900 })] }); assert.ok(wRuchu.D < 3600 || wRuchu.kurs !== 0, 'okręt, który wleci na tor');
  const planeta = { id: 'x', nazwa: 'Mars', x: -9000, y: 0, z: 0, R: 5000, atm: 300, ring: 0 }, obok = planDolotu(q, mj, { kule: [planeta], ringi: [] }); assert.ok(!obok.blad && (obok.D < 3600 || obok.kurs !== 0));
  assert.deepEqual(planDolotu(q, mj, { kule: [{ ...planeta, R: 9000 }], ringi: [] }), { blad: 'Mars' });
});

test('ring: kanał lotu wolny wzdłuż osi, przez płytę nikt nie leci, nad dachami i na zewnątrz wolno', () => {
  const r = { rim: 6718000, droga: { przekroj: { os: 3000, polKanalu: 1540, brzeg: 10780 }, orbita: {} }, srodekRingu: { x: 5e6, y: 7e6 } }, u = { X: 5e6, Y: 7e6 + 6721000 }, T = { kule: [], ringi: [plytaRingu(r, u)] };
  const P = T.ringi[0], q = { klucz: 'bellator', m: 624, szer: 392 }; assert.equal(P.kanal, 6721000); assert.ok(Math.abs(P.x) < 1e-6 && Math.abs(P.y + 6721000) < 1e-6);
  const wzdluz = planDolotu(q, { x: 0, y: 0, z: 0, kurs: 0 }, T); assert.equal(wzdluz.kurs, 0); assert.equal(wzdluz.D, 3600);
  const wPoprzek = planDolotu(q, { x: 0, y: 0, z: 0, kurs: Math.PI / 2 }, T); assert.ok(!wPoprzek.blad && wPoprzek.D <= 1200, 'w poprzek kanału tylko krótki dolot');
  assert.equal(planDolotu(q, { x: 0, y: 5000, z: 0, kurs: 0 }, T).blad, 'ring Terra Novy'); assert.equal(planDolotu(q, { x: 0, y: 5000, z: 10000, kurs: 0 }, T).D, 3600, 'ponad Koroną');
  assert.equal(planDolotu(q, { x: 0, y: 19000, z: 0, kurs: 0 }, T).D, 3600); assert.ok(planDolotu(q, { x: 0, y: 17000, z: 0, kurs: Math.PI / 2 }, T).D < 1900, 'nie przez nabrzeże');
});

async function scena(frakcja = 'tn', wiecej = [], poza = [0, 0, 0, 0.6]) {
  const gracz = frakcja === 'zlomiarze' ? 'bellator' : `supercapital-${frakcja}`, modele = {}; for (const k of new Set([gracz, ...FLOTA[frakcja], ...wiecej])) modele[k] = await daneModelu(k);
  const sc = new ScenaSzkieletu(modele, { gracz, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' }); sc.gracz.ustawPoze(...poza);
  const S = { sc, zd: [], teren: PUSTO, W: null };
  S.W = new Wezwania(sc, frakcja, { dodaj: (k, m) => sc.dodajOkret(k, m), usun: (id) => sc.usunOkret(id), ai: (co, id, v) => sc.ai.rozkaz(co, id, v), teren: () => S.teren, zdarzenie: (co, q, opis) => S.zd.push([co, q.klucz, opis, +S.W.czas.toFixed(2)]) });
  /** Kroki rdzenia i wezwań; `co` wołane po każdym. */
  S.bieg = async (s, co) => { for (let i = 0; i < Math.round(s * 60); i++) { sc.krok(); S.W.krok(DT); await null; if (co) co(); } };
  S.miejsce = (q) => { const g = S.W.gracz(), c = Math.cos(g.kurs), s = Math.sin(g.kurs); return { x: g.x + c * q.szyk.x - s * q.szyk.y, y: g.y + s * q.szyk.x + c * q.szyk.y }; };
  S.blad = (q) => { const a = ksztaltOkretu(S.W.okret(q.id), {}), m = S.miejsce(q); return Math.hypot(a.x - m.x, a.y - m.y); };
  S.cale = () => sc.okrety.every((o) => o.zerwLicz === 0);
  return S;
}
const wszyscy = (W) => W.lista(W.typy.map((t) => t.ile));

test('dolot na prawdziwej fizyce: każdy model staje w wyznaczonym miejscu', DANE, async () => {
  for (const frakcja of Object.keys(FLOTA)) {
    const { sc } = await scena(frakcja); sc.gracz.ustawPoze(0, 90000, 0, 0);
    for (const klucz of FLOTA[frakcja]) for (const D of [3600, 800]) {
      const b = biegDolotu(hamowanie(klucz), D), d = sc.dane(klucz), id = sc.dodajOkret(klucz, { x: -D, y: 0, z: 0, kurs: 0, vx: b.v0, dzialajacy: true, strona: 'tn', ai: false }), ok = sc.okrety.find((o) => o.id === id);
      for (let i = 0; i < Math.round(b.T * 60) + 3; i++) sc.krok(); const p = ok.model.bodies[0];
      assert.ok(Math.abs(p.pos.x - d.com[0]) < 5 && Math.abs(p.pos.y - d.com[1]) < 5, `${klucz} D ${D}: ${(p.pos.x - d.com[0]).toFixed(1)} j. od miejsca`); assert.ok(Math.hypot(p.vel.x, p.vel.y) < 5 && ok.zerwLicz === 0, klucz); sc.usunOkret(id);
    }
  }
});

test('cała flota do mnie: wszyscy dolatują bez zderzeń, na czas, po jednym, i stoją w szyku z AI', DANE, async () => {
  for (const frakcja of Object.keys(FLOTA)) {
    const S = await scena(frakcja), { W, sc } = S, L = W.przyMnie(wszyscy(W)), za = W.zaIle(L), w = W.wezwij(L, 'przy'); assert.equal(w.ile, L.length); assert.deepEqual(w.brak, {}); assert.equal(W.wDrodze.length, L.length);
    assert.deepEqual(W.typy.map((t) => t.ile), REZERWA[frakcja].map((t) => t.ile)); const wyjscia = []; let n = sc.okrety.length;
    await S.bieg(za + 2, () => { if (sc.okrety.length !== n) { n = sc.okrety.length; wyjscia.push(W.czas); } });
    assert.ok(W.okrety.every((q) => q.stan === 'stoi'), W.okrety.map((q) => q.stan).join()); assert.equal(sc.okrety.length, L.length + 1); assert.ok(S.cale(), 'nikt się nie otarł');
    for (let i = 1; i < wyjscia.length; i++) assert.ok(wyjscia[i] - wyjscia[i - 1] > CZASY.odstep - 0.02, 'odstęp wyjść');
    for (const q of W.okrety) { assert.ok(S.blad(q) < 40, `${q.klucz} ${S.blad(q).toFixed(0)} j.`); const ok = W.okret(q.id); assert.equal(ok.strona, 'tn'); assert.ok(ok.ai.wl); assert.ok(kat(ksztaltOkretu(ok, {}).kurs, W.gracz().kurs) < 0.1); }
    assert.equal(S.zd.filter((z) => z[0] === 'stanal').length, L.length); assert.deepEqual(W.wezwij(L, 'przy'), { ile: 0, brak: {} }, 'rezerwa pusta');
  }
});

test('eskorta idzie za graczem prosto i w skręcie, „Zostań” stoi, w skoku gracza nikt nie rusza', DANE, async () => {
  const S = await scena(), { W, sc } = S; W.wezwij(W.przyMnie(W.lista([1, 2, 2])), 'przy'); await S.bieg(19); const L = W.okrety.filter((q) => q.stan === 'stoi'), [zostaje, ...ida] = L; assert.equal(L.length, 5);
  W.rozkaz(zostaje, 'zostan'); const m0 = ksztaltOkretu(W.okret(zostaje.id), {}), g0 = { ...W.gracz() };
  sc.wejscie.naprzod = true; await S.bieg(8); sc.wejscie.lewo = true; await S.bieg(3); sc.wejscie.lewo = false; await S.bieg(8);
  assert.ok(Math.hypot(W.gracz().x - g0.x, W.gracz().y - g0.y) > 4000 && kat(W.gracz().kurs, g0.kurs) > 0.5, 'gracz odleciał i skręcił');
  for (const q of ida) assert.ok(S.blad(q) < 120, `${q.klucz} ${S.blad(q).toFixed(0)} j. od miejsca w szyku`);
  const m1 = ksztaltOkretu(W.okret(zostaje.id), {}); assert.ok(Math.hypot(m1.x - m0.x, m1.y - m0.y) < 60, 'ten z „Zostań” stoi');
  W.rozkaz(zostaje, 'przy'); const daleko = S.blad(zostaje); await S.bieg(16); assert.ok(S.blad(zostaje) < daleko - 1500, `dogania lecącego gracza: ${daleko.toFixed(0)} → ${S.blad(zostaje).toFixed(0)}`); sc.wejscie.naprzod = false; sc.wejscie.wstecz = true; await S.bieg(2.5); sc.wejscie.wstecz = false; await S.bieg(16);
  assert.ok(S.blad(zostaje) < 150, `wrócił do szyku: ${S.blad(zostaje).toFixed(0)}`);
  // gracz-duch (skok, hipercruise): eskorta wyhamowuje i czeka
  sc.naped = { wyj: { duch: true }, kule: [], przeszkody: [], resetuj() {}, krok() { return this.wyj; }, _gracz: sc.gracz }; sc.wejscie.naprzod = false; await S.bieg(6);
  for (const q of L) { const v = W.okret(q.id).model.bodies[0].vel; assert.ok(Math.hypot(v.x, v.y) < 10, `${q.klucz} stoi: ${Math.hypot(v.x, v.y).toFixed(0)} j./s`); } assert.ok(S.cale());
});

test('z wrogiem w zasięgu eskorta walczy i omija kadłub gracza, potem wraca do szyku', DANE, async () => {
  const S = await scena('mars', ['bellator'], [0, 0, 0, 1.2]), { W, sc } = S; W.wezwij(W.przyMnie(W.lista([0, 2, 4])), 'przy'); await S.bieg(15); assert.equal(W.okrety.filter((q) => q.stan === 'stoi').length, 6);
  const wrog = sc.dodajOkret('bellator', { x: 5200, y: 1800, z: 0, kurs: 3, dzialajacy: true, strona: 'piraci', ai: false }), a = {}, g = {}; let naj = Infinity, walczylo = 0, strzalow = 0;
  await S.bieg(12, () => { ksztaltOkretu(sc.gracz, g); for (const q of W.skrzydlo) { const ok = W.okret(q.id); if (!ok) continue; naj = Math.min(naj, luka(ksztaltOkretu(ok, a), g)); if (ok.ai.m.celId === wrog) walczylo++; } });
  for (const q of W.skrzydlo) strzalow += W.okret(q.id).strzalyLicz || 0; assert.ok(walczylo > 1000 && strzalow > 20, `walczą: ${walczylo}, strzałów ${strzalow}`); assert.ok(naj > 0, `najbliżej kadłuba gracza ${naj.toFixed(0)} j.`); assert.equal(sc.gracz.zerwLicz, 0);
  sc.usunOkret(wrog); await S.bieg(20); for (const q of W.skrzydlo) { assert.equal(W.okret(q.id).ai.m.tryb, TRYB_AI.CZUWA); assert.ok(S.blad(q) < 120, `${q.klucz} ${S.blad(q).toFixed(0)}`); }
});

test('okręty bez pola eskorty liczą się bit w bit tak samo', DANE, async () => {
  const stan = async (ruszaj) => {
    const S = await scena('tn', ['iron-skull', 'bellator', 'custos']), { sc } = S;
    for (const [k, x, y, strona] of [['bellator', 1500, 900, 'tn'], ['custos', -900, 700, 'tn'], ['iron-skull', 6000, 500, 'piraci'], ['bellator', 7000, -900, 'piraci']]) sc.dodajOkret(k, { x, y, z: 0, kurs: 0, dzialajacy: true, strona, ai: true });
    for (const ok of sc.okrety) if (ok.ai) ruszaj(ok.ai); for (let i = 0; i < 600; i++) sc.krok();
    return sc.okrety.map((o) => { const b = o.model.bodies[0]; return [b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.angVel.z, o.zerwLicz, o.strzalyLicz]; });
  };
  const bez = await stan((A) => { delete A.eskorta; delete A.wSzyku; delete A.wezwany; delete A.bok; }), z = await stan(() => {}); assert.deepEqual(z, bez); assert.ok(z.some((q) => q[7] > 0), 'bitwa się toczyła');
});

test('rezerwa: odwołany i odesłany wracają, stracony nie, reset oddaje wszystkich', DANE, async () => {
  const S = await scena(), { W, sc } = S, [bel, has, cus] = W.typy; W.wezwij(W.przyMnie(W.lista([0, 0, 3])), 'przy'); assert.equal(W.ile(cus, 'gotowy'), 3); W.odwolaj(); assert.equal(W.ile(cus, 'gotowy'), 6);
  W.wezwij(W.przyMnie(W.lista([0, 1, 2])), 'przy'); await S.bieg(12); const [h] = W.okrety.filter((q) => q.typ === has && q.stan === 'stoi'), [c1, c2] = W.okrety.filter((q) => q.typ === cus && q.stan === 'stoi'), n = sc.okrety.length;
  W.odeslij(h); assert.equal(h.stan, 'odlatuje'); W.odeslij(h); await S.bieg(CZASY.odlot + 0.1); assert.equal(h.stan, 'gotowy'); assert.equal(sc.okrety.length, n - 1); assert.equal(W.ile(has, 'gotowy'), 4);
  W.okret(c1.id).dzialajacy = false; await S.bieg(0.1); assert.equal(c1.stan, 'stracony'); assert.equal(W.ile(cus, 'gotowy'), 4); assert.ok(S.zd.some((z) => z[0] === 'stracony')); assert.equal(W.wezwij(W.przyMnie(W.lista([0, 0, 6])), 'przy').ile, 4, 'więcej nie ma');
  W.reset(); assert.ok(W.okrety.every((q) => q.stan === 'gotowy' && q.id === null)); assert.equal(c2.id, W.okrety.includes(c2) ? null : c2.id); assert.equal(W.ile(bel, 'gotowy'), 2);
});

test('cała flota upuszczona klinem w jeden punkt: wszyscy dolatują i nikt się nie ociera', DANE, async () => {
  for (const frakcja of ['tn', 'mars']) {
    const S = await scena(frakcja), { W } = S, L = W.rozstaw(klin(wszyscy(W), 3600, 600, 0.6)); assert.ok(najmniejszaLuka(L) > 70, `odstęp ${najmniejszaLuka(L).toFixed(0)} j., mniejszego dolot nie przyjmie`);
    assert.equal(W.wezwij(L).ile, L.length); await S.bieg(W.zaIle(L) + 5); assert.ok(W.okrety.every((q) => q.stan === 'stoi'), W.okrety.map((q) => q.stan).join()); assert.ok(S.cale(), `${frakcja}: otarcie`);
  }
});

test('upuszczony daleko czeka na miejscu, zawołany „Przy mnie” dostaje wolne miejsce w szyku; trafiony przy odlocie nie wraca do rezerwy', DANE, async () => {
  const S = await scena(), { W, sc } = S; W.wezwij(W.przyMnie(W.lista([0, 1, 1])), 'przy'); W.wezwij(W.rozstaw(klin(W.lista([0, 0, 2]), 14000, 3000, 0.6))); await S.bieg(16);
  const D = W.okrety.filter((q) => q.stan === 'stoi' && q.rozkaz === 'zostan'), B = W.okrety.filter((q) => q.stan === 'stoi' && q.rozkaz === 'przy'); assert.deepEqual([D.length, B.length], [2, 2]);
  const m0 = D.map((q) => ksztaltOkretu(W.okret(q.id), {})); sc.wejscie.naprzod = true; await S.bieg(4); sc.wejscie.naprzod = false; D.forEach((q, i) => { const a = ksztaltOkretu(W.okret(q.id), {}); assert.ok(Math.hypot(a.x - m0[i].x, a.y - m0[i].y) < 40, 'czeka tam, gdzie go upuszczono'); });
  for (const q of D) W.rozkaz(q, 'przy'); const g = W.gracz(), M = [...D, ...B].map((q) => ({ x: q.eskorta.x + q.typ.cx - g.cx, y: q.eskorta.y + q.typ.cy - g.cy, kurs: 0, m: q.typ.m, szer: q.typ.szer }));
  for (const m of M) assert.ok(Math.hypot(m.x, m.y) < 3000, 'miejsce przy graczu'); assert.ok(najmniejszaLuka([{ x: 0, y: 0, kurs: 0, m: g.m, szer: g.szer }, ...M]) >= ODSTEP - 1, 'miejsca się nie nakładają');
  const p0 = ksztaltOkretu(W.okret(D[0].id), {}); await S.bieg(5); const p1 = ksztaltOkretu(W.okret(D[0].id), {}); assert.ok(Math.hypot(p1.x - g.x, p1.y - g.y) < Math.hypot(p0.x - g.x, p0.y - g.y) - 1500, 'leci do gracza');
  W.odeslij(B[0]); W.okret(B[0].id).dzialajacy = false; await S.bieg(CZASY.odlot + 0.2); assert.equal(B[0].stan, 'stracony'); assert.equal(W.wezwij(W.przyMnie(W.lista([0, 4, 0])), 'przy').ile, 3);
});

test('dolot w punkt, pauza, zajęte miejsce, brak miejsca, limit świata, gracz za daleko', DANE, async () => {
  const S = await scena(), { W, sc } = S, [q0] = W.rozstaw(klin(W.lista([0, 1, 0]), 3000, -2000, 0.6)); W.wezwij([q0]); await S.bieg(5); const za = W.wDrodze[0].za; for (let i = 0; i < 90; i++) sc.krok(); assert.equal(W.wDrodze[0].za, za, 'bez kroku gry odliczanie stoi');
  await S.bieg(7); const q = W.skrzydlo[0], a = ksztaltOkretu(W.okret(q.id), {}); assert.equal(q.stan, 'stoi'); assert.ok(Math.hypot(a.x - 3000, a.y + 2000) < 40, 'stanął tam, gdzie go upuszczono');
  const [obok] = W.rozstaw(klin(W.lista([1, 0, 0]), 3000, -2000, 0.6)); assert.ok(luka(obok, a) > ODSTEP * 0.6, 'miejsce odsunięte od okrętu, który już stoi');
  // cała droga zajęta: odmowa z powodem, okręt zostaje w rezerwie
  S.teren = { kule: [{ id: 'x', nazwa: 'Mars', x: 0, y: 0, z: 0, R: 50000, atm: 0, ring: 0 }], ringi: [] }; const zle = W.przyMnie(W.lista([1, 0, 0])); assert.equal(zle[0].blad, 'Mars'); assert.deepEqual(W.wezwij(zle, 'przy'), { ile: 0, brak: { Mars: 1 } });
  // droga zajęta dopiero przy wyjściu: kilka prób, potem powrót do rezerwy
  S.teren = PUSTO; W.wezwij(W.przyMnie(W.lista([0, 0, 1])), 'przy'); S.teren = { kule: [{ id: 'x', nazwa: 'Mars', x: 0, y: 0, z: 0, R: 50000, atm: 0, ring: 0 }], ringi: [] }; await S.bieg(14); assert.equal(W.wDrodze.length, 0); assert.deepEqual(S.zd.at(-1).slice(0, 3), ['brak', 'fregata-tn', 'Mars']); S.teren = PUSTO;
  // limit okrętów świata razem z tymi, które lecą
  const { okrety } = sc; sc.okrety = [...okrety, ...Array.from({ length: LIMIT_FLOT.okrety - okrety.length }, () => okrety[1])]; const w = W.wezwij(W.lista([0, 0, 3]).map((o, i) => ({ ...o, x: 9000 + i * 400, y: 0, z: 0, kurs: 0, blad: '' }))); assert.equal(w.ile, 1); assert.equal(w.brak.limit, 2); sc.okrety = okrety;
  // gracz skoczył: ten z „Zostań” czeka, ten przy graczu wraca do rezerwy, lecący w punkt zawraca
  sc.gracz.ustawPoze(ESKORTA.daleko * 3, 0, 0, 0); W.rozkaz(q, 'zostan'); await S.bieg(1); assert.equal(q.stan, 'stoi'); await S.bieg(8); assert.deepEqual(S.zd.at(-1).slice(0, 3), ['brak', 'fregata-tn', 'daleko']); W.rozkaz(q, 'przy'); await S.bieg(0.1); assert.equal(q.stan, 'gotowy'); assert.equal(sc.okrety.length, 1);
});

// Ring z jednym kanałem (oś przez zero, wzdłuż X, pół szerokości 1540 j.) i jedną bramą na x = 6000 (pół szerokości 1660 j.), która wychodzi w kosmos (+Y).
const OS = 6721000, RING = { nazwa: 'ring Terra Novy', x: 0, y: -OS, ...plytaTN(OS), kanal: OS, pol: 1540,
  przeswit: (x, y) => { const b = Math.hypot(x, y + OS) - OS, l = Math.atan2(x, y + OS) * OS; return Math.min(800, Math.max(1540 - Math.abs(b), Math.min(1660 - Math.abs(l - 6000), b + 1540), b - 15100)); } };
const ZIEMIA = { id: 'earth', nazwa: 'Ziemia', x: 0, y: -OS, z: 0, R: 6371000, atm: 0, ring: 0, rOmin: 6373000, plyta: plytaTN(OS) };
const wScianie = (L) => L.filter((q) => { for (const t of [-0.5, 0, 0.5]) if (RING.przeswit(q.x + Math.cos(q.kurs) * q.m * t, q.y + Math.sin(q.kurs) * q.m * t) < q.szer * 0.4) return true; return false; }).length;
const wRingu = async (frakcja, poza) => { const S = await scena(frakcja, [], poza); S.teren = { kule: [ZIEMIA], ringi: [RING] }; S.sc.naped = utworzNapedSceny(S.sc); S.sc.naped.rozkaz('kule', [ZIEMIA], null, { skala: 1 }); return S; };
/** Gracz leci po punktach: łuk o promieniu 1600 j., prędkość `v` narasta jak w grze, za ostatnim punktem staje. */
function prowadz(S, punkty, v) {
  const g = S.sc.gracz.model.bodies[0]; let kurs = S.W.gracz().kurs, u = 0, i = 0;
  return () => {
    const [x, y] = punkty[i], dx = x - g.pos.x, dy = y - g.pos.y, d = Math.hypot(dx, dy); if (d < 1600 && i < punkty.length - 1) i++;
    const e = Math.atan2(Math.sin(Math.atan2(dy, dx) - kurs), Math.cos(Math.atan2(dy, dx) - kurs)), w = d < 1600 ? 0 : Math.sign(e) * Math.min(Math.abs(e) / DT, u / 1600); kurs += w * DT;
    u = i === punkty.length - 1 && d < 1600 ? Math.max(0, u - 200 * DT) : Math.min(v, u + 160 * DT); g.vel.x = Math.cos(kurs) * u; g.vel.y = Math.sin(kurs) * u; g.vel.z = 0; g.angVel.x = g.angVel.y = 0; g.angVel.z = w;
  };
}

test('między ścianami ringu: każdy okręt dostaje wolne miejsce, najbliższe zamiast zajętego, i nie wychodzi w ścianę', DANE, async () => {
  for (const poza of [[0, 0, 0, 0], [6000, 9000, 0, -Math.PI / 2], [6000, 1500, 0, Math.PI / 2]]) {
    const S = await wRingu('tn', poza), { W } = S, L = W.przyMnie(wszyscy(W)); assert.ok(L.every((q) => !q.blad), `${poza}: ${L.map((q) => q.blad).join()}`); assert.equal(wScianie(L), 0); assert.ok(najmniejszaLuka([W.gracz(), ...L]) > ODSTEP * 0.6);
    assert.ok(L.some((q) => q.slot), 'ktoś ustąpił ścianie'); assert.ok(L.every((q) => Math.hypot(q.x - poza[0], q.y - poza[1]) < 4500), 'blisko gracza');
    // upuszczony wprost w ścianę zostaje odmówiony: gracz widzi, dlaczego
    assert.equal(W.rozstaw(klin(W.lista([1, 0, 0]), 0, 6000, 0))[0].blad, 'ring Terra Novy');
    assert.equal(W.wezwij(L, 'przy').ile, 12); let zle = 0; await S.bieg(W.zaIle(L) + 4, () => { zle += wScianie(W.skrzydlo.filter((q) => W.okret(q.id)).map((q) => ksztaltOkretu(W.okret(q.id), {}))); });
    assert.equal(zle, 0, 'przylot przez ścianę'); assert.ok(W.okrety.every((q) => q.stan === 'stoi'), W.okrety.map((q) => q.stan).join()); assert.ok(S.cale());
  }
});

for (const [frakcja, v] of [['tn', 507], ['mars', 400]]) test(`kolumna w ringu (${frakcja}): flota leci po śladzie gracza przez bramę i zakręt, bez ścian i bez otarcia, a za ringiem wraca do szyku`, DANE, async () => {
  // z kosmosu przez bramę w kanał
  const S = await wRingu(frakcja, [6000, 18000, 0, -Math.PI / 2]), { W } = S, stan = () => W.skrzydlo.map((q) => ksztaltOkretu(W.okret(q.id), {})); W.wezwij(W.przyMnie(wszyscy(W)), 'przy'); await S.bieg(22); const n = W.okrety.length; assert.equal(stan().length, n);
  let lot = prowadz(S, [[6000, 0], [30000, -60]], v), zle = 0; await S.bieg(26500 / v, () => { lot(); zle += wScianie(stan()); }); const G = W.gracz(); assert.ok(G.x > 8000 && Math.abs(G.y) < 500, `gracz w kanale: ${G.x.toFixed(0)}, ${G.y.toFixed(0)}`);
  assert.equal(zle, 0, `${frakcja}: okręt w ścianie`); assert.ok(S.cale(), `${frakcja}: otarcie`);
  for (const q of stan()) assert.ok(q.x < G.x - 900 && q.x > G.x - 5200 && Math.abs(q.y - G.y) < 620, `w kolumnie za graczem: ${(q.x - G.x).toFixed(0)}, ${(q.y - G.y).toFixed(0)}`); if (frakcja === 'mars') return;
  // gracz staje i zawraca w miejscu: okręty robią mu przejście, potem lecą za nim z powrotem i na zewnątrz
  const g = S.sc.gracz.model.bodies[0]; await S.bieg(4, () => { const u = Math.max(0, Math.hypot(g.vel.x, g.vel.y) - 200 * DT); g.vel.x = u; g.vel.y = 0; g.angVel.z = 0; }); await S.bieg(Math.PI / 0.31, () => { g.vel.x = g.vel.y = 0; g.angVel.z = 0.31; });
  lot = prowadz(S, [[6000, 0], [6000, 24000]], v); await S.bieg(105, () => { lot(); zle += wScianie(stan()); }); assert.equal(zle, 0, `${frakcja}: okręt w ścianie w drodze powrotnej`); assert.ok(S.cale(), `${frakcja}: otarcie po zawróceniu`);
  assert.ok(W.gracz().y > 20000 && Math.hypot(g.vel.x, g.vel.y) < 5, 'gracz stoi za ringiem'); assert.ok(W.skrzydlo.every((q) => !W.okret(q.id).ai.kolumna), 'kolumna rozwiązana');
  for (const q of W.skrzydlo) assert.ok(S.blad(q) < 150, `${q.klucz} ${S.blad(q).toFixed(0)}`);
});

test('prawdziwy ring ze ścianami i statkami ruchu: z kosmosu i z doku cała flota przylatuje i leci za graczem bez jednej zerwanej belki', { ...DANE, ...DLUGI }, async () => {
  const { naRingu, ring, scenaPrzyRingu, wRingu } = await import('./helpers/ringGry.mjs'), { utworzPrzeswit } = await import('../src/gra/stocznia/przeswitOka.js'), { dworce21 } = await import('../src/game/dworzec21/miejsca21.js'), w = ring('Ziemia'), P = utworzPrzeswit(w.uklad, { dworce: dworce21(w.o) });
  const kula = { ...ZIEMIA, x: w.S.x, y: w.S.y, plyta: plytaTN(w.o.r) }, teren = { kule: [kula], ringi: [plytaRingu(w.uklad, w.u, P)] };
  for (const [frakcja, start, trasa] of [['tn', [-17971, 17850], [[-17971, 0], [6000, 0], [30000, 0]]], ['tn', [3108, 10344], [[3108, 0], [30000, 0]]], ['mars', [-17971, 17850], [[-17971, 0], [6000, 0], [30000, 0]]]]) {
    const sc = await scenaPrzyRingu(`supercapital-${frakcja}`, w, { ruch: true, miasto: false }), p = naRingu(w, ...start), kurs = p.kurs - Math.PI / 2; for (const k of FLOTA[frakcja]) sc.modele[k] ??= await daneModelu(k);
    sc.naped = utworzNapedSceny(sc); sc.naped.rozkaz('kule', [kula], null, { skala: 1 }); sc.gracz.ustawPoze(p.x, p.y, 0, kurs, 0, 0, 0);
    const W = new Wezwania(sc, frakcja, { dodaj: (k, m) => sc.dodajOkret(k, m), usun: (id) => sc.usunOkret(id), ai: (co, id, v) => sc.ai.rozkaz(co, id, v), teren: () => teren, zdarzenie() {} });
    const bieg = async (s, co) => { for (let i = 0; i < s * 60; i++) { co?.(); sc.krok(); W.krok(DT); await null; } }, S = { sc, W }, opis = `${frakcja} ${start}`; await bieg(0.5);
    const L = W.przyMnie(wszyscy(W)); assert.ok(L.every((q) => !q.blad), opis); W.wezwij(L, 'przy'); await bieg(23); assert.ok(W.okrety.every((q) => q.stan === 'stoi'), `${opis}: ${W.okrety.map((q) => q.stan).join()}`); assert.ok(sc.okrety.every((o) => !o.zerwLicz), `${opis}: otarcie przy przylocie`);
    await bieg(55, prowadz(S, trasa.map(([l, b]) => { const q = naRingu(w, l, b); return [q.x, q.y]; }), 500)); const G = W.gracz(), g = wRingu(w, G); assert.ok(Math.abs(g.bok) < 400 && g.luk > -14000, `${opis}: gracz w kanale ${g.luk.toFixed(0)}, ${g.bok.toFixed(0)}`);
    assert.ok(sc.okrety.every((o) => !o.zerwLicz), `${opis}: otarcie w locie ${sc.okrety.map((o) => o.zerwLicz).join()}`); for (const q of W.skrzydlo) { const k = ksztaltOkretu(W.okret(q.id), {}); assert.ok(Math.hypot(k.x - G.x, k.y - G.y) < 5200, `${q.klucz} został w tyle`); }
  }
});

test('prześwit ringu w układzie fizyki; pilot trzyma limit prędkości i wychylenie dziobu', () => {
  const r = { rim: 1000, droga: { przekroj: { os: 100, polKanalu: 1540, brzeg: 10780 }, orbita: {} }, srodekRingu: { x: 500, y: 700 } }, P = { r: 1100, kat: Math.PI / 2, oka: (luk, bok, z) => [luk, bok, z] }, u = { X: 500, Y: 700 };
  const [l, b, z] = plytaRingu(r, u, P).przeswit(1110 * Math.sin(0.1), 1110 * Math.cos(0.1), 40); assert.ok(Math.abs(l - 110) < 1e-6 && Math.abs(b - 10) < 1e-6 && z === 40); assert.equal(plytaRingu(r, u).przeswit, null);
  const Z = nowyZamiar(), cialo = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 400, y: 0, z: 0 }, angVel: { z: 0 } }, sp = { maxSpeed: 600, decel: 400, turnRate: 30, turnAccel: 30 }; Object.assign(Z, { px: 5000, py: 0, mvx: 400, face: 0 });
  assert.ok(steryZZamiaru(Z, cialo, 0, sp, wejscieLotu()).naprzod); Z.limit = 300; const w = steryZZamiaru(Z, cialo, 0, sp, wejscieLotu()); assert.ok(w.wstecz && !w.naprzod, 'ponad limitem hamuje');
  Object.assign(Z, { limit: Infinity, px: 0, py: 5000 }); assert.ok(steryZZamiaru(Z, cialo, 0.3, sp, wejscieLotu()).lewo, 'swobodny dziób idzie za prędkością'); Z.wychyl = 0.2; assert.ok(steryZZamiaru(Z, cialo, 0.3, sp, wejscieLotu()).prawo, 'przytrzymany wraca do kierunku lotu');
});

test('kiedy nikt nie doleci: skok, hipercruise, kolej, dok, nisko nad planetą, wrak', DANE, async () => {
  const { W, sc } = await scena(); assert.equal(W.blokada(), ''); sc.napedStan = { tryb: 'bojowy', warp: { state: 'idle' } }; assert.equal(W.blokada(), '');
  for (const [pole, v, co] of [['napedStan', { tryb: 'warp', warp: { state: 'active' } }, 'skok'], ['napedStan', { tryb: 'bojowy', warp: { state: 'charging' } }, 'skok'], ['napedStan', { tryb: 'hiper', warp: { state: 'idle' } }, 'hiper'], ['torStan', { trzyma: true }, 'kolej'], ['dokStan', { faza: 'stoi' }, 'dok'], ['atmosfera', { h: 3000 }, 'grunt']]) { const bylo = sc[pole]; sc[pole] = v; assert.equal(W.blokada(), co); sc[pole] = bylo; }
  W.wezwij(W.przyMnie(W.lista([0, 0, 2])), 'przy'); assert.equal(W.wDrodze.length, 2);
  sc.gracz.zniszczony = true; assert.equal(W.blokada(), 'zniszczony'); W.krok(DT); assert.equal(W.wDrodze.length, 0, 'po śmierci gracza lecący zawracają'); assert.equal(W.gracz(), null); assert.deepEqual(W.wezwij([]), { ile: 0, brak: {} });
});

test('klawisz G, sylwetki wszystkich okrętów rezerwy', async () => {
  assert.deepEqual(AKCJE_WEZWAN.map((a) => [a.id, a.rodzaj, ...a.klawisze]), [['wezwania.otworz', 'edge', 'KeyG']]);
  const { AKCJE_GRY, akcjaZbocza } = await import('../src/gra/akcje.js'); if (AKCJE_GRY.some((a) => a.id === 'wezwania.otworz')) assert.equal(akcjaZbocza('KeyG'), 'wezwania.otworz');
  for (const [frakcja, klucze] of Object.entries(FLOTA)) {
    assert.deepEqual(REZERWA[frakcja].map((t) => t.klucz), klucze);
    for (const klucz of klucze) {
      assert.equal(barwyOkretu(MODELE_SZKIELETU[klucz]), frakcja);
      assert.ok(OPIS[klucz].szer > 0);
      for (let i = 0; i < 12; i++) assert.ok(existsSync(`assets/interfejs/pole/${klucz}-${String(i).padStart(2, '0')}.webp`), `${klucz} ${i}`);
    }
  }
  ustawBarwy('zlomiarze');
  assert.equal(B.zar, '#e0a31f'); assert.equal(scena3d().id, 'zlomiarze');
  ustawBarwy('mars');
});

test('światło przylotu: narasta przed wyjściem, gaśnie po nim, w spoczynku nic nie rysuje, rozgrzewka przy ładowaniu', async () => {
  const THREE = await import('three/webgpu'), { ObrazPrzylotu } = await import('../src/gra/wezwania/przylot.js'), wpisy = [], poId = new Map();
  const ctx = { u: { X: 5e6, Y: -3e6 }, okr3d: { grupa: new THREE.Group(), poId }, Core3D: { warmup: { add: (w) => wpisy.push(w) } } }, O = new ObrazPrzylotu(ctx);
  assert.equal(wpisy.length, 1); assert.equal(wpisy[0].phase, 'loading'); assert.deepEqual(wpisy[0].objects(), O.grupa.children, 'rozgrzane to, co się rysuje'); assert.equal(O.grupa.children.length, 1);
  const cam = { cel: [5e6, -3e6, 0], position: { x: 5e6, y: -3e6 - 4000, z: 5000 }, przod: [0, 0.64, -0.77], prawo: [1, 0, 0], gora: [0, 0.77, 0.64] }, plan = { x0: -3600, y0: 0, z: 0, kurs: 0, T: 2 }, q = { stan: 'leci', id: null, klucz: 'hasta', typ: { m: 256 }, kurs: 0, z: 0, za: 2.4, plan };
  const dane = O.siatka.geometry.getAttribute('iPwA').data.array, jasnosc = () => { let s = 0; for (let i = 0; i < O.siatka.geometry.instanceCount; i++) s += dane[12 * i + 7]; return s; };
  O.klatka([{ ...q, plan: null }], DT, cam); assert.equal(O.grupa.visible, false); const j = []; for (const za of [2.4, 2.25, 2.1, 2.0]) { q.za = za; O.klatka([q], DT, cam); j.push(jasnosc()); } assert.ok(j[0] < 0.5 && j[1] > j[0] && j[2] > j[1] && j[3] > j[2], j.join());
  assert.ok(Math.abs(O.grupa.position.x) < 1 && Math.abs(dane[0]) < 5000, 'małe liczby w buforze');
  q.stan = 'wychodzi'; q.id = 7; O.dodaj(q, false); O.klatka([q], DT, cam); assert.ok(jasnosc() > 3); const po = []; for (let i = 0; i < 70; i++) { O.klatka([q], DT, cam); po.push(O.grupa.visible ? jasnosc() : 0); } assert.equal(po.at(-1), 0); assert.equal(O.grupa.visible, false); assert.ok(po[40] < po[10]);
  q.stan = 'odlatuje'; O.dodaj(q, true); O.klatka([q], DT, cam); const start = jasnosc(); for (let i = 0; i < 27; i++) O.klatka([q], DT, cam); assert.ok(jasnosc() > start); O.klatka([q], 0, cam); const stoi = jasnosc(); O.klatka([q], 0, cam); assert.equal(jasnosc(), stoi, 'pauza'); for (let i = 0; i < 90; i++) O.klatka([], DT, cam); assert.equal(O.grupa.visible, false);
  assert.equal(O.wolne.length, 24, 'rekordy wracają do puli');
});
