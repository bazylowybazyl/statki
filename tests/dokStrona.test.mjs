// Dok okrętu po stronie strony, bez DOM i karty: treść panelu, zapis wyposażenia, kamera i klawisze.
import test from 'node:test';
import assert from 'node:assert/strict';
import { opisDoku } from '../src/gra/dok/opisDoku.js';
import { KAMERA_DOKU, KAMERA_GNIAZDA, PRZELACZNIK_DOKU, PRZELACZNIK_PALIWA, PRZELACZNIK_PROBY_DOKU, czytajWyposazenie, kadrDoku, kadrOdRazu, krokKadruDoku, prowadzDok, startProby, utworzKadrDoku, zapiszWyposazenie } from '../src/gra/dok/stanDoku.js';
import { GNIAZDO_W } from '../src/okrety-szkielet/dok/stanowiska.js';
import { AKCJE_GRY } from '../src/gra/akcje.js';
import { applyCameraRigRing } from '../src/game/cameraRig.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';

const stan = (o = {}) => ({ id: 'D01', nazwa: 'Dok D01', faza: 'stoi', wolne: true, wStrefie: true, blisko: true, odleglosc: 0, uchwyt: 1,
  naprawa: { trwa: false, postep: 0, czas: 0, zakres: null, kadlub: .81, wszystko: { czas: 63, koszt: 17700 }, uklady: { czas: 20, koszt: 9000 }, zostalo: { plyty: 117, belki: 136, wieze: 6, silniki: 0, dysze: 1, rdzen: .02 } },
  uzbrojenie: { moc: 480, trwa: null, kolejka: null, odmowa: '', grupy: [{ nazwa: 'Bateria', zniszczone: 1, bron: 'Yamato ×4' }, { nazwa: 'Działa', zniszczone: 0, bron: 'Lanca ×9, Helios ×3' }] },
  paliwo: { ile: 1456, maks: 4160, trwa: false, podpiete: 0, czas: 31, koszt: 8100 }, ...o });
const q = (o = {}) => ({ otwarta: 'naprawa', okret: 'Atlas', ...o });
const czesc = (o, id) => o.czesci.find((c) => c.id === id), tekst = (o) => JSON.stringify(o);

test('panel: daleko od doku go nie ma, przed bramą prosi o dok, poza strefą mówi, gdzie podlecieć', () => {
  assert.equal(opisDoku(null, q()), null); assert.equal(opisDoku(stan({ faza: null, blisko: false }), q()), null);
  const a = opisDoku(stan({ faza: null }), q()); assert.deepEqual(a.przyciski.map((p) => [p.tekst, p.klawisz]), [['Poproś o dok', 'I']]);
  const b = opisDoku(stan({ faza: null, wStrefie: false, odleglosc: 12400 }), q()); assert.equal(b.przyciski.length, 0); assert.match(b.wskazowka, /12,4 km/);
  for (const faza of ['naprowadza', 'osiada', 'odpina']) assert.ok(opisDoku(stan({ faza }), q()).wiersze.length, faza);
});
test('panel: naprawa pokazuje tylko to, co zepsute, z czasem i ceną; w trakcie da się ją przerwać', () => {
  const n = czesc(opisDoku(stan(), q()), 'naprawa'); assert.deepEqual(n.wiersze.map((w) => w[0]), ['Poszycie', 'Szkielet', 'Wieże', 'Dysze manewrowe', 'Reaktor']); assert.equal(n.wiersze[0][1], '117 płyt'); assert.match(n.przyciski[0].dopisek, /1:03.*17\s700/u); assert.equal(n.przyciski.length, 2);
  const s = stan(); s.naprawa = { ...s.naprawa, trwa: true, postep: .4, czas: 38 }; const t = opisDoku(s, q({ otwarta: 'uzbrojenie' })); assert.deepEqual(czesc(t, 'naprawa').przyciski.map((p) => p.akcja), ['naprawa.stop']); assert.match(t.wskazowka, /przerywa naprawę/);
  assert.match(czesc(t, 'uzbrojenie').uwaga, /po naprawie/);
});
test('panel: uzbrojenie mówi, co stoi na okręcie, i otwiera zbrojownię; w trakcie wymiany pokazuje postęp, a odlot mówi, na co poczeka', () => {
  const u = czesc(opisDoku(stan(), q()), 'uzbrojenie'); assert.deepEqual(u.wiersze, [['Bateria', 'Yamato ×4'], ['Działa', 'Lanca ×9, Helios ×3']]); assert.deepEqual(u.przyciski.map((p) => p.akcja), ['zbrojownia']); assert.match(u.uwaga, /1 gniazdo jest zniszczone/);
  const T = { bron: 'Goliath', zostalo: 2, ile: 3, czas: 20, postep: .5, etap: 2, nosnik: 'suwnica', przyplywa: false, odplywa: false, trzyma: true }, s = stan(); s.uzbrojenie = { ...s.uzbrojenie, trwa: T };
  const a = opisDoku(s, q()); assert.equal(a.przyciski[0].wylaczony, false); assert.match(a.wskazowka, /po osadzeniu broni/); assert.deepEqual(czesc(a, 'uzbrojenie').wiersze[1], ['Suwnica', 'odkłada ją na barkę']);
  s.uzbrojenie.trwa = { ...T, etap: -1, przyplywa: true, trzyma: false }; const b = opisDoku(s, q()); assert.equal(b.wskazowka, ''); assert.equal(czesc(b, 'uzbrojenie').wiersze[1][0], 'Barka');
  // kilka wymian po kolei: numer, czas razem z następnymi i pasek całości; ostatnie gniazdo ostatniej wymiany nie ma czego przerywać
  s.uzbrojenie = { ...s.uzbrojenie, trwa: { ...T, zostalo: 1 }, kolejka: { nr: 2, ile: 3, czas: 40, postep: .4 } }; const c = czesc(opisDoku(s, q()), 'uzbrojenie'); assert.deepEqual(c.wiersze.at(-1), ['Wymiana', '2 z 3']); assert.match(c.stan, /1 gniazdo.*1:00/); assert.equal(c.pasek, .4); assert.deepEqual(c.przyciski.map((p) => p.akcja), ['bron.stop']);
  s.uzbrojenie.kolejka = { nr: 3, ile: 3, czas: 0, postep: .9 }; assert.equal(czesc(opisDoku(s, q()), 'uzbrojenie').przyciski.length, 0);
  s.uzbrojenie = { ...stan().uzbrojenie, odmowa: 'Goliath: Nie ma gdzie jej osadzić' }; assert.match(czesc(opisDoku(s, q()), 'uzbrojenie').uwaga, /Goliath/);
  for (const o of [a, b, opisDoku(s, q())]) assert.doesNotMatch(tekst(o), /undefined|NaN/);
});
test('panel: pogięty szkielet bez braków też można naprawić, okręt bez gniazd mówi to wprost', () => {
  const s = stan(); s.uzbrojenie = { ...s.uzbrojenie, grupy: [] }; assert.match(czesc(opisDoku(s, q()), 'uzbrojenie').uwaga, /nie ma gniazd/);
  s.naprawa = { ...s.naprawa, kadlub: 1, wszystko: { czas: 9, koszt: 200 }, uklady: { czas: 0, koszt: 0 }, zostalo: { plyty: 0, belki: 0, krzywe: 30, wieze: 0, silniki: 0, dysze: 0, rdzen: 0 } };
  const n = czesc(opisDoku(s, q()), 'naprawa'); assert.deepEqual(n.wiersze, [['Szkielet', 'pogięty']]); assert.equal(n.przyciski[0].akcja, 'naprawa.wszystko');
});
test('zapis: broń i paliwo osobno na okręt, uszkodzony zapis nie psuje gry', () => {
  const D = new Map(), M = { getItem: (k) => D.get(k) ?? null, setItem: (k, v) => D.set(k, v) };
  assert.deepEqual(czytajWyposazenie(M, 'atlas'), { bron: {}, paliwo: null });
  zapiszWyposazenie(M, 'atlas', { bron: { g1: 'a' }, paliwo: .42 }); zapiszWyposazenie(M, 'jacht-tn', { bron: {}, paliwo: 1 });
  assert.deepEqual(czytajWyposazenie(M, 'atlas'), { bron: { g1: 'a' }, paliwo: .42 }); assert.equal(czytajWyposazenie(M, 'jacht-tn').paliwo, 1);
  for (const z of ['{', 'null', '{"v":1,"okrety":"zepsute"}', '{"v":1,"okrety":[]}', '{"okrety":{"atlas":{"bron":[1,2],"paliwo":"x"}}}', '{"okrety":{"atlas":{"bron":{"g":5},"paliwo":7}}}']) { D.set('hullfall.gra.wyposazenie', z); const w = czytajWyposazenie(M, 'atlas'); assert.deepEqual(w.bron, {}); assert.ok(w.paliwo === null || w.paliwo === 1); assert.equal(zapiszWyposazenie(M, 'atlas', { bron: { g: 'b' }, paliwo: .5 }), true); assert.deepEqual(czytajWyposazenie(M, 'atlas'), { bron: { g: 'b' }, paliwo: .5 }); }
  assert.equal(zapiszWyposazenie({ getItem: () => null, setItem() { throw new Error('pełny'); } }, 'atlas', { bron: {}, paliwo: 1 }), false); assert.equal(zapiszWyposazenie(null, 'atlas', {}), false);
});
test('kamera: przy wlocie za rufą, w uchwytach z boku i z góry, po odlocie oddaje kadr bez skoku', () => {
  const K = utworzKadrDoku(), r = { obsluga: K, sila: 0, pochyl: 0 }, kat = 2.7, st = { faza: null }; const krok = (n, faza) => { st.faza = faza; let naj = 0; for (let i = 0; i < n; i++) { const p = r.pochyl; krokKadruDoku(K, st, kat, 1700, 1 / 60); prowadzDok(r); naj = Math.max(naj, Math.abs(r.pochyl - p)); } return naj; };
  krok(5, null); assert.equal(prowadzDok(r), false);
  krok(60, 'naprowadza'); assert.equal(r.sila, 1); const za = kat + Math.PI - Math.PI / 2; assert.ok(Math.abs(r.kierunek - za) < 1e-9, 'oś rigu za rufą okrętu, który wlatuje z kosmosu');
  assert.ok(krok(400, 'osiada') < .6); assert.ok(Math.abs(r.kierunek - za - KAMERA_DOKU.bok * Math.PI / 180) < .01); assert.ok(Math.abs(r.pochyl - (KAMERA_DOKU.kat - 68)) < .1); assert.ok(r.najblizej < 1700);
  krok(400, 'stoi'); assert.ok(Math.abs(r.wPrawo - KAMERA_DOKU.wPrawo) < .01, 'okręt obok panelu'); const przes = [0, 0, 0]; applyCameraRigRing({ w: 1, nad: 0, az: 90, logH: Math.log(1000), wPrawo: .16, pochyl: 0 }, przes); assert.ok(Math.abs(przes[0]) < 1e-6 && Math.abs(przes[1] - 160) < 1e-6);
  // wymiana broni: kadr podchodzi do gniazda i barki, potem wraca na cały okręt
  K.praca = { x: 500, y: -200, r: 700 }; krok(400, 'stoi'); assert.ok(Math.abs(Math.hypot(r.kuPracy[0], r.kuPracy[1]) - Math.hypot(500, 200)) < 1); assert.ok(r.przybliz < .6); K.praca = null; krok(500, 'stoi'); assert.ok(Math.hypot(...r.kuPracy) < 1 && r.przybliz > .99);
  assert.ok(krok(500, null) < .6); assert.equal(r.wPrawo, 0); assert.equal(r.najblizej, undefined); assert.equal(r.pochyl, 0); assert.equal(prowadzDok({}), false);
  assert.ok(kadrDoku(1700) >= 1700 && kadrDoku(200) === KAMERA_DOKU.najmniej); const p = startProby({ x: 0, y: 0, kat: 0 }); assert.ok(p.x > 12000 && Math.abs(p.kurs - Math.PI) < 1e-9);
  assert.ok('obsluga' in utworzKadrRingu({ rim: 1, droga: { przekroj: { os: 1 } }, punkty: { porty: [] }, kadrDoku: K }) && utworzKadrRingu({ rim: 1, droga: { przekroj: { os: 1 } }, punkty: { porty: [] }, kadrDoku: K }).obsluga === K);
});
test('światło doku: białe okręty dostają słabsze lampy i łuki, ciemne pełne', async () => {
  const { daneModelu, saDaneOkretow } = await import('./helpers/aiScena.mjs'), { jasnoscKadluba, przygaszenie } = await import('../src/gra/dok/jasnosc.js'); if (saDaneOkretow === false) return;
  const p = {}; for (const k of ['atlas', 'supercapital-tn', 'supercapital-mars', 'jacht-tn']) p[k] = przygaszenie(jasnoscKadluba(await daneModelu(k)));
  assert.ok(p.atlas === 1 && p['supercapital-mars'] > .9 && p['supercapital-tn'] < .75 && p['jacht-tn'] < p['supercapital-tn'], JSON.stringify(p)); assert.ok(przygaszenie(jasnoscKadluba({})) <= 1);
});
test('szybka próba: kamera ringu czeka na okręt przed dokiem i prowadzi go od razu, bez klawisza Alt', async () => {
  const { modulDoku } = await import('../src/gra/dok/modul.js'), ctx = { kam: { ring: { start: { x: 0, y: 0 }, podglad: true } } }, p = startProby({ x: 5e6, y: -2e6, kat: 1.1 });
  modulDoku.kameraNa(ctx, p.x, p.y); assert.deepEqual(ctx.kam.ring, { start: { x: p.x, y: p.y }, podglad: false }); assert.doesNotThrow(() => modulDoku.kameraNa({ kam: {} }, 1, 2));
});
test('panel broni w lustrze: po naprawie znika uwaga o zniszczonych gniazdach', async () => {
  const { saDaneOkretow } = await import('./helpers/aiScena.mjs'); if (!saDaneOkretow) return;
  const { wPorcie } = await import('./helpers/dokScena.mjs'), { modulDoku } = await import('../src/gra/dok/modul.js'), S = await wPorcie('jacht-tn', { lustro: true }), { g } = S; S.sc.walka.wiezeOkretu(g);
  const m = Object.assign(Object.create(modulDoku), { ctx: { fiz: S.lustro }, q: {}, _okretGrup: undefined, _kluczGrup: null }); S.krok(2); assert.equal(m.grupy()[0].zniszczone, 0);
  g.stan.oderwij(g.model, g.walka.def[0].o, 1, 0, 0, 20, g.stan._czasLotu); await S.wDoku(); assert.equal(m.grupy()[0].zniszczone, 1);
  assert.ok(S.rozkaz('napraw', 'wszystko').ok); S.do(() => !S.t.naprawa, 100); S.krok(2); assert.equal(m.grupy()[0].zniszczone, 0);
});
test('klawisze i przełączniki: I i ] nie są zajęte, wartości domyślne są wśród opcji', () => {
  for (const id of ['dok.dok', 'dok.czesc']) { const a = AKCJE_GRY.find((x) => x.id === id); assert.ok(a, id); for (const k of a.klawisze) assert.equal(AKCJE_GRY.filter((x) => x.klawisze?.includes(k)).length, 1, k); }
  for (const p of [PRZELACZNIK_DOKU, PRZELACZNIK_PROBY_DOKU, PRZELACZNIK_PALIWA]) assert.ok(p.opcje.some((o) => o.wartosc === p.domyslna), p.id);
});

test('gniazdo stoczni: kadr stoi od razu za rufą i mieści się w ścianach, a panel nie proponuje wymiany broni', () => {
  const K = utworzKadrDoku(), kat = .9, dl = 160, st = { faza: 'stoi', strona: -1 }, r = { obsluga: K, sila: 0, pochyl: 0 }; kadrOdRazu(K, st, kat, dl, GNIAZDO_W); prowadzDok(r);
  assert.ok(Math.abs(Math.sin(r.kierunek - (kat - Math.PI / 2 + KAMERA_GNIAZDA.bok * Math.PI / 180))) < 1e-6, 'oko patrzy z ruchem okrętu ku wylotowi'); assert.ok(Math.abs(r.pochyl - (KAMERA_GNIAZDA.kat - 68)) < 1e-6); const p = r.pochyl, k = r.kierunek; krokKadruDoku(K, st, kat, dl, 1 / 60, GNIAZDO_W); prowadzDok(r); assert.ok(Math.abs(r.pochyl - p) + Math.abs(r.kierunek - k) < 1e-6, 'nic nie dojeżdża');
  const odl = kadrDoku(dl, GNIAZDO_W) / 2 / Math.tan(25 * Math.PI / 180); assert.ok(odl < GNIAZDO_W.postoj - 40, `oko ${odl.toFixed(0)} m za okrętem, tylna ściana ${GNIAZDO_W.postoj}`); assert.equal(kadrDoku(1700), 1700 * KAMERA_DOKU.kadr, 'R01 bez zmian');
  const o = opisDoku(stan({ id: 'N1', nazwa: 'Gniazdo N1', uzbrojenie: { bezBroni: true, moc: 12, trwa: null, kolejka: null, odmowa: '', grupy: [{ nazwa: 'Działa', zniszczone: 0, bron: 'Lanca ×2' }] } }), q({ otwarta: 'uzbrojenie' })), u = czesc(o, 'uzbrojenie'); assert.equal(u.przyciski.length, 0); assert.match(u.uwaga, /R01/); assert.ok(u.wiersze.length);
});

test('F9 i ponowny wybór „dok startowy”: kadr stoi za rufą mimo kroków policzonych przed rozkazem, a dawne oddalenie wraca po odlocie', async () => {
  const { modulDoku } = await import('../src/gra/dok/modul.js'), { START_DOKU, startLotu } = await import('../src/gra/ringSzeroki/start.js'), { utworzKamere } = await import('../src/gra/kamera.js'), { gniazdaStoczni } = await import('../src/okrety-szkielet/dok/stanowiska.js');
  for (const [nazwa, zniszczony, odNowa, kroki] of [['F9', false, true, 2], ['F2 po rozbiciu', true, false, 2], ['F2, świat stoi', false, false, 0]]) {
    const kam = utworzKamere(1600, 900), dawny = kam.zoomCel = .031, gracz = { zniszczony, d: { klucz: 'custos', nazwa: 'Custos', obrys: { x0: -67, x1: 93, y0: -38, y1: 34 } } }, ctx = { kam, u: { X: 0, Y: 0 }, fiz: { gracz, dokStan: null }, okr3d: { obrazGracza: () => null }, F: { reset() { gracz.zniszczony = false; } } };
    const m = Object.assign(Object.create(modulDoku), { ctx, port: {}, miejsca: [{}, {}, gniazdaStoczni({ wylot: 0, b: 0, co: 460 }, (x) => ({ x, y: 0, kurs: .4 }))[0]], kadr: utworzKadrDoku(), zd: [], faza: null, stan: null, zoom: null, brzmienia() {}, zapisz() {} }); let wLocie = kroki;
    m.rozkaz = async (n) => { assert.equal(n, 'start'); for (; wLocie > 0; wLocie--) { ctx.fiz.dokStan = { id: 'D02', faza: null }; m.poKrokuFizyki(ctx); } ctx.fiz.dokStan = { id: 'N1', faza: 'stoi' }; m.poKrokuFizyki(ctx); return { ok: true, id: 'N1', caly: true }; }; ctx.dok = { naStart: () => m.naStart() };
    const w = await startLotu(ctx, null, START_DOKU, odNowa); assert.ok(w.ok, nazwa); const dok = kam.viewH / (kadrDoku(160, GNIAZDO_W) / .71); assert.ok(Math.abs(kam.zoom - dok) < 1e-9 && Math.abs(kam.zoomCel - dok) < 1e-9, `${nazwa}: oddalenie ${kam.zoomCel}, w doku ${dok}`); assert.ok(Math.abs(m.kadr.bok - KAMERA_GNIAZDA.bok * Math.PI / 180) < 1e-6 && m.kadr.waga === 1, nazwa);
    ctx.fiz.dokStan = { id: 'N1', faza: null }; m.poKrokuFizyki(ctx); assert.equal(kam.zoomCel, dawny, `${nazwa}: po odlocie`);
  }
});
