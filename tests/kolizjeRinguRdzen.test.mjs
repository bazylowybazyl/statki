// KOLIZJE W RINGU TERRA NOVY JAKO CAŁOŚĆ: prawdziwe pole ścian z wypieków, prawdziwa scena fizyki, ruch statków, dok, tor, Palma Nova i okręty z AI.
// Pole samo w sobie: `ring21Bryly`, `kolizje21*`; prawo zderzenia: `ringZderzenia`; ruch: `ruchRingu*`; strona i worker: `kolizjeRinguKlej`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { WYDAJNOSC } from './helpers/wydajnosc.mjs';
import { budowa, kroki, naRingu, postaw, ring, scenaPrzyRingu, stan, wRingu } from './helpers/ringGry.mjs';
import { PLIKI_POLA21 } from '../src/game/ringStocznia/bryly21/pole21.js';
import { lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { BudowaRingu, NAZWY_SCIAN } from '../src/okrety-szkielet/ring/budowa.js';
import { PLIKI_RINGU, plikiRingu } from '../src/okrety-szkielet/ring/dane.js';
import { TYP_RINGU, ZD_RINGU } from '../src/okrety-szkielet/ring/stan.js';
import { wolnePrzyRingu } from '../src/okrety-szkielet/ring/miejsce.js';
import { planFlot, zastosujFloty } from '../src/okrety-szkielet/swiat/floty.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { utworzKolejke } from '../src/okrety-szkielet/naped/kolejkaToru.js';
import { utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { daneToru, rozkazToru } from '../src/okrety-szkielet/naped/tor.js';
import { daneDoku } from '../src/okrety-szkielet/dok/stanowiska.js';
import { rozkazDoku } from '../src/okrety-szkielet/dok/dok.js';

// `LUK`: zwykłe przęsło bez doku i bramy, przy którym nad dużą Ziemią stoi miasto (szósta wyspa). Przy 200 km jest już przerwa między wyspami i sam kanał.
const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, DLUGIE = { ...DLUGI, skip: BEZ.skip || DLUGI.skip }, LUK = 234060;
/** Zbiera uderzenia okrętu `id` z migawki ścian. */
function uderzenia(sc, id = sc.gracz.id) { const w = []; return { w, krok() { const Z = sc.ring?.migawka(); if (Z) for (let q = 0; q < Z.length; q += ZD_RINGU) if (Z[q + 2] === id) w.push({ typ: Z[q + 1], v: Z[q + 12], slizg: Z[q + 13] }); } }; }
const caly = (ok) => { const s = stan(ok); return s.belki === 0 && s.plyty === 0 && !s.zginal; };
const v = (ok) => { const b = ok.model.bodies[0].vel; return Math.hypot(b.x, b.y, b.z); };

test('pliki, budowa i wyłącznik: te same nazwy co w polu, brak pliku to błąd, a zdjęte ściany wracają bez ponownej budowy', () => {
  assert.deepEqual({ ...PLIKI_RINGU }, { ...PLIKI_POLA21 });
  assert.deepEqual(plikiRingu({ przerwa: null, miastoB: null }, false), ['lewa', 'miasto', 'kanal']); assert.deepEqual(plikiRingu({ przerwa: {}, miastoB: {} }, true), ['dworce', 'lewa', 'miasto', 'kanal', 'rozrywka', 'tor']);
  const sc = { okrety: [], lustro: false }, w = ring(), B = budowa(w); assert.ok(B.ustaw(sc, true)); const R = sc.ring; assert.ok(R.orbita.miastoB && R.pas.zDo > 4000);
  assert.equal(B.ustaw(sc, false), false); assert.equal(sc.ring, null); assert.ok(B.ustaw(sc, true)); assert.equal(sc.ring.pole, R.pole);
  assert.throws(() => new BudowaRingu().zbuduj(sc, { orbita: { ...w.o, miastoB: undefined }, srodek: w.S, miasto: null }), /brak pliku lewa/);
  const p = naRingu(w, LUK, 1600, -1300), q = sc.ring.opis(p.x, p.y, p.z); assert.ok(q.odstep < 60 && Math.abs(q.luk - LUK) < 1 && Math.abs(q.bok - 1600) < 1, JSON.stringify(q)); assert.match(NAZWY_SCIAN[q.rodzaj], /ściana|kadłub|wnęka/);
});

test('kanał: wolny dryf na burtę zostawia kadłub cały, szybki gniecie, a okręt nigdy nie wychodzi za ścianę', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w), szkody = [];
  for (const [ku, wzdluz] of [[10, 0], [120, 200], [250, 100]]) {
    sc.reset(); postaw(w, sc.gracz, { luk: LUK, bok: 950, z: -1300, v: wzdluz }); const b = sc.gracz.model.bodies[0], k = naRingu(w, LUK).kurs + Math.PI / 2, U = uderzenia(sc); b.vel.x += Math.cos(k) * ku; b.vel.y += Math.sin(k) * ku; let bok = 0;
    kroki(sc, 600, {}, () => { U.krok(); bok = Math.max(bok, wRingu(w, b.pos).bok); });
    if (ku > 100) assert.ok(U.w.length > 0, `${ku} m/s: uderzenie`); assert.ok(bok < 1260, `${ku} m/s: środek okrętu ${bok.toFixed(0)} m od osi`); assert.ok(!sc.gracz.zniszczony); szkody.push(1 - stan(sc.gracz).kadlub);
  }
  assert.ok(szkody[0] < .003 && szkody[1] > szkody[0] && szkody[2] > szkody[1], JSON.stringify(szkody));
});

test('brama G: środkiem przelot bez rysy, czołem w ścianę obok wlotu okręt się rozbija i staje', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w), s = lukBramy21(w.o, 3);
  postaw(w, sc.gracz, { luk: s, bok: 15500, kurs: -90, v: 300 }); let U = uderzenia(sc); kroki(sc, 26 * 60, { naprzod: true }, U.krok); assert.equal(U.w.length, 0); assert.ok(caly(sc.gracz) && wRingu(w, sc.gracz.model.bodies[0].pos).bok < 3000, 'doleciał do kanału');
  // portal bramy stoi 14,2 km od osi kanału; okręt mija wlot o 2300 m
  sc.reset(); postaw(w, sc.gracz, { luk: s + 2300, bok: 17500, kurs: -90, v: 400 }); assert.ok(sc.ring.przeswit(sc.gracz).odstep > 300); U = uderzenia(sc); kroki(sc, 14 * 60, { naprzod: true }, U.krok); const q = wRingu(w, sc.gracz.model.bodies[0].pos);
  assert.ok(Math.max(...U.w.map((z) => z.v)) > 200, 'czołowe'); assert.ok(U.w.some((z) => z.typ === TYP_RINGU.ZGNIOT)); assert.ok(q.bok > 14300, `zatrzymany przed ścianą: ${q.bok.toFixed(0)}`); assert.ok(stan(sc.gracz).plyty > 10 && v(sc.gracz) < 120, JSON.stringify(stan(sc.gracz)));
});

test('obrót Atlasa i superkapitałów na osi kanału o pełny okrąg niczego nie dotyka', BEZ, async () => {
  const w = ring(); for (const k of ['atlas', 'supercapital-tn']) { const sc = await scenaPrzyRingu(k, w); for (const z of [0, -1200]) { sc.reset(); postaw(w, sc.gracz, { luk: LUK, z }); const U = uderzenia(sc); let kat = 0; kroki(sc, 40 * 60, { lewo: true }, () => { U.krok(); kat += sc.gracz.model.bodies[0].angVel.z / 60; }); assert.ok(Math.abs(kat) > 6.3, `obrócony o ${kat.toFixed(1)} rad`); assert.equal(U.w.length, 0, `${k}, z ${z}`); assert.ok(caly(sc.gracz)); } }
});

test('miasto: lot w wieżę kończy się zderzeniem, a pocisk i bomba giną na ścianie', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w), G = sc.ring;
  // wieża sięga płaszczyzny gry, a droga nad domami przed nią jest wolna
  const cel = { luk: -26350, bok: -8500 }; assert.ok(G.pole.odstep(cel.luk, cel.bok, 100, null) < -10); postaw(w, sc.gracz, { luk: cel.luk - 2600, bok: cel.bok, z: 160, v: 350 }); assert.ok(G.przeswit(sc.gracz).odstep > 0, JSON.stringify(G.przeswit(sc.gracz))); const U = uderzenia(sc); kroki(sc, 12 * 60, { naprzod: true }, U.krok); const q = wRingu(w, sc.gracz.model.bodies[0].pos);
  assert.ok(U.w.length > 0 && !caly(sc.gracz), JSON.stringify(stan(sc.gracz))); assert.ok(q.luk < cel.luk + 2500, `przeleciał: ${(q.luk - cel.luk).toFixed(0)} m za wieżą`);
  // pocisk z osi kanału w burtę: ginie przed ścianą, nie za nią
  sc.reset(); postaw(w, sc.gracz, { luk: LUK, z: -1300 }); sc.krok(); const g = sc.gracz.model.bodies[0].pos, k = naRingu(w, LUK).kurs + Math.PI / 2, bylo = sc.walka.licz.ring;
  assert.ok(sc.walka.pociskZewnetrzny('railgun_mk2', g.x + Math.cos(k) * 500, g.y + Math.sin(k) * 500, -1300, Math.cos(k) * 2200, Math.sin(k) * 2200, 0, 0, 0, 0, 3, 0) >= 0); kroki(sc, 90); assert.equal(sc.walka.licz.ring, bylo + 1);
  const b = sc.bomby; assert.ok(b.zrzuc(sc.gracz.id, 'atom', { punkt: [g.x + Math.cos(k) * 9000, g.y + Math.sin(k) * 9000, -1300] }) !== false); let wybuch = null; kroki(sc, 20 * 60, {}, () => { if (b.nZd && !wybuch) wybuch = wRingu(w, { x: b.zd[1], y: b.zd[2], z: b.zd[3] }); });
  assert.ok(wybuch && wybuch.bok > 1300 && wybuch.bok < 2100, JSON.stringify(wybuch));
});

test('Palma Nova: Atlas schodzi Zapadliskiem nad wodę i wraca cały, nad laguną wisi 60 m nad lustrem, jacht siada na wodzie', BEZ, async () => {
  const w = ring(), U = w.o.miastoB.uklad, S = w.uklad.srodekRingu, start = (sc, x, g, h, kurs = 0) => { const q = U.naRing(x, g, h, {}); sc.gracz.ustawPoze(q.x + S.x - w.u.X, q.y + S.y - w.u.Y, q.z, q.kurs - kurs * Math.PI / 180); }, plan = (sc) => { const p = sc.gracz.model.bodies[0].pos; return U.naPlan(p.x + w.u.X - S.x, p.y + w.u.Y - S.y, p.z, {}); };
  const A = await scenaPrzyRingu('atlas', w), Ud = uderzenia(A), spod = A.gracz.d.obrys.z0;
  start(A, 9900, -2160, 300, 90); kroki(A, 6 * 60, { naprzod: true }, Ud.krok); kroki(A, 6 * 60, { wstecz: true }, Ud.krok); assert.ok(plan(A).g > -1700, `wleciał: ${JSON.stringify(plan(A))}`);
  start(A, 9900, -1750, 300); kroki(A, 40 * 60, { dol: true }, Ud.krok); const dno = plan(A); assert.ok(dno.h + spod > U.dane.lustroDna + 40 && dno.h + spod < U.dane.lustroDna + 90, `spód ${(dno.h + spod - U.dane.lustroDna).toFixed(0)} m nad lustrem dna`);
  kroki(A, 30 * 60, { gora: true }, Ud.krok); assert.ok(plan(A).h > 300); assert.equal(Ud.w.length, 0); assert.ok(caly(A.gracz), JSON.stringify(stan(A.gracz)));
  start(A, 1500, 2700, 700); kroki(A, 20 * 60, { dol: true }, Ud.krok); const nad = plan(A).h + spod - U.woda.poziom(1500, 2700); assert.ok(nad > 50 && nad < 75, `Atlas ${nad.toFixed(0)} m nad laguną`); assert.equal(Ud.w.length, 0);
  const J = await scenaPrzyRingu('jacht-tn', w), Uj = uderzenia(J); start(J, 1500, 2700, 320); kroki(J, 20 * 60, { dol: true }, Uj.krok); const m = plan(J).h + J.gracz.d.obrys.z0 - U.woda.poziom(1500, 2700); assert.ok(m > -10 && m < -3, `jacht zanurzony ${m.toFixed(1)} m`); assert.equal(Uj.w.length, 0); assert.ok(caly(J.gracz) && v(J.gracz) < 3);
});

test('statek na kursie: ruch ustępuje okrętowi w kanale, a ściany i statki razem nie gubią kroku', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w, { ruch: true }); postaw(w, sc.gracz, { luk: LUK, bok: -705, z: -350 }); kroki(sc, 60);
  let rozbite = 0, ustepuje = 0; const U = uderzenia(sc); kroki(sc, 50 * 60, {}, (i) => { U.krok(); const b = sc.gracz.model.bodies[0].vel; b.x = b.y = 0; b.z = i < 12 * 60 ? -45 : 0; rozbite += sc.ruchRingu.zdarzenia.filter((z) => z.rodzaj === 'rozbicie').length; ustepuje = Math.max(ustepuje, sc.ruchRingu.U.stan.ustepuja); });
  assert.ok(ustepuje > 3, `ustępuje ${ustepuje}`); assert.ok(rozbite <= 1, `rozbite ${rozbite}`); assert.equal(U.w.length, 0); assert.ok(sc.stat.ringMs >= 0 && sc.stat.ruchRinguMs > 0);
  sc.reset(); assert.equal(sc.ruchRingu.migawka(), null, 'reset oddaje statki wzorowi');
});

test('dok R01: automat wprowadza Atlasa na oba stanowiska i puszcza, bez jednego dotknięcia ściany', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w), p = w.uklad.punkty.porty.find((q) => q.id === 'R01'); sc.naped = utworzNapedSceny(sc); rozkazDoku(sc, 'miejsca', daneDoku(p, w.u));
  for (const nr of [0, 1]) {
    sc.reset(); const m = sc.dok.miejsca[nr], c = Math.cos(m.kat), s = Math.sin(m.kat), U = uderzenia(sc); sc.gracz.ustawPoze(m.x + c * 13500, m.y + s * 13500, 0, m.kat + Math.PI, -c * 260, -s * 260, 0); kroki(sc, 2);
    assert.ok(rozkazDoku(sc, 'dok').ok); let n = 0; while (sc.dok.faza !== 'stoi' && n++ < 6000) { sc.krok(); U.krok(); } assert.equal(sc.dok.faza, 'stoi'); assert.ok(sc.ring.przeswit(sc.gracz).odstep > 100, 'stanowisko ma luz');
    rozkazDoku(sc, 'dok'); n = 0; while (sc.dok.faza && n++ < 2000) { sc.krok(); U.krok(); } kroki(sc, 12 * 60, { naprzod: true }, U.krok); assert.equal(U.w.length, 0, m.id); assert.ok(caly(sc.gracz) && v(sc.gracz) > 100);
  }
});

const torem = async (k, wybor, po = 15 * 60) => {
  const w = ring('Ziemia', { przerwa: true }), sc = await scenaPrzyRingu(k, w), U = uderzenia(sc); sc.naped = utworzNapedSceny(sc); assert.ok(rozkazToru(sc, 'trasa', daneToru(w.o, w.uklad.srodekRingu, w.u, undefined, 0, true, { pod: 0, pol: 925 })).ok);
  assert.ok(rozkazToru(sc, 'start').ok); rozkazToru(sc, 'kierunek', wybor); assert.ok(rozkazToru(sc, 'jedz').ok); let n = 0, iglica = 0; const T = sc.tor.T, tor = sc.ring.pole.zabudowa.kawalki.find((q) => q.iglica), opusc = tor.iglica; tor.iglica = (st) => { iglica += st ? 1 : 100; opusc(st); };
  try { while (sc.tor.trzyma && n++ < 200 * 60) { sc.krok(); U.krok(); } } finally { tor.iglica = opusc; }
  assert.ok(!sc.tor.trzyma, 'dojechał'); assert.equal(U.w.length, 0, 'na platformie ściany nie działają'); assert.ok(caly(sc.gracz)); kroki(sc, po, {}, U.krok); assert.equal(U.w.length, 0, 'puszczony okręt nie zaczyna w ścianie'); assert.ok(caly(sc.gracz)); return { sc, w, T, iglica, U };
};
test('tor: w drodze do miasta B iglica w polu leży, a okręt schodzi z platformy w kanale bez dotknięcia ściany', BEZ, async () => {
  const { sc, w, iglica, U } = await torem('atlas', 'zjazd'); assert.equal(iglica, 0, 'iglica cały czas leży'); kroki(sc, 15 * 60, { naprzod: true }, U.krok); assert.equal(U.w.length, 0); assert.ok(wRingu(w, sc.gracz.model.bodies[0].pos).luk > sc.tor.T.sKorony + 5000);
});
test('tor: po obwodzie okręt sam schodzi na oś kanału i mija Bramę miasta A z ciągiem i bez, a ster pilota od razu to przerywa', BEZ, async () => {
  const { sc, w, U, iglica } = await torem('atlas', 'prosto'); assert.equal(iglica, 101, 'iglica podniesiona raz i opuszczona raz'); const poz = () => wRingu(w, sc.gracz.model.bodies[0].pos); kroki(sc, 45 * 60, {}, U.krok); assert.ok(Math.abs(poz().bok) < 250 && poz().luk < 302700, `bez sterów: ${JSON.stringify(poz())}`); assert.equal(U.w.length, 0); assert.ok(caly(sc.gracz)); assert.equal(sc.tor.naOs, false);
  const B = await torem('atlas', 'prosto', 60); assert.ok(B.sc.tor.naOs); kroki(B.sc, 1, { bokL: true }); assert.equal(B.sc.tor.naOs, false); kroki(B.sc, 300); assert.ok(wRingu(w, B.sc.gracz.model.bodies[0].pos).bok < -1000, 'bez zsuwania zostaje na swoim pasie');
});
test('tor: statki z kolejki nie ruszają, gdy okręt gracza wisi przed wyrzutnią, a potem jadą dalej', () => {
  const T = utworzTrase21(ring('Ziemia', { przerwa: true }).o, { rozjazdy: true }), K = utworzKolejke(T), jada = () => K.lista.filter((e) => e.faza === 'jedzie').length; for (let i = 0; i < 120; i++) K.krok(1 / 60, 5000); const start = jada();
  for (let i = 0; i < 40 * 60; i++) K.krok(1 / 60, 5000, Infinity, false, true); assert.ok(jada() <= start, `ruszyło ${jada() - start}`); for (let i = 0; i < 20 * 60; i++) K.krok(1 / 60, 5000); assert.ok(jada() > 0, 'po odlocie ruch wraca');
});
test('tor: jacht i Aquila po obwodzie i ze zjazdu do miasta B', DLUGIE, async () => { for (const k of ['jacht-tn', 'supercapital-tn']) { await torem(k, 'zjazd'); const { sc, U } = await torem(k, 'prosto'); kroki(sc, 20 * 60, { naprzod: true }, U.krok); assert.equal(U.w.length, 0, k); assert.ok(caly(sc.gracz)); } });

test('AI: w pogoni nie wlatuje w miasto ani w nabrzeże, nie rozbija się i nie strzela w ścianę', BEZ, async () => {
  const w = ring();
  for (const [co, g, a] of [['gracz nad dachami', { bok: -6000, z: 900 }, { luk: 3000, bok: 600 }], ['gracz w kanale, wróg od kosmosu', { z: -900 }, { luk: 900, bok: 13500 }], ['gracz w kanale, wróg od planety', { z: -900 }, { bok: -26000 }], ['gracz ucieka kanałem', { v: 320 }, { luk: -4500, v: 250 }]]) {
    const sc = await scenaPrzyRingu('atlas', w, { miasto: false }); postaw(w, sc.gracz, { luk: LUK, ...g }); sc.walka.ustawNastawy({ zasiegDzial: 4, zasiegRakiet: 3 });
    const p = naRingu(w, LUK + (a.luk ?? 0), a.bok ?? 0, 0), id = sc.dodajOkret('bellator', { x: p.x, y: p.y, z: 0, kurs: p.kurs + (a.v ? 0 : Math.PI), vx: Math.cos(p.kurs) * (a.v ?? 0), vy: Math.sin(p.kurs) * (a.v ?? 0), strona: 'piraci', ai: true }), ok = sc.okrety.find((q) => q.id === id), U = uderzenia(sc, id); let wMiescie = 0, zasl = 0, strz = 0;
    kroki(sc, 45 * 60, {}, () => { U.krok(); const b = sc.gracz.model.bodies[0]; const k = naRingu(w, wRingu(w, b.pos).luk).kurs, s = g.v ?? 0; b.vel.x = Math.cos(k) * s; b.vel.y = Math.sin(k) * s; b.vel.z = 0; const q = wRingu(w, ok.model.bodies[0].pos); if (q.bok < -1540 && q.bok > -22100) wMiescie++; const s0 = ok.strzalyLicz; if (ok.ai.ring.zaslania) { zasl++; if (zasl > 30) strz += s0 - (ok._s0 ?? s0); } else zasl = 0; ok._s0 = s0; });
    assert.equal(wMiescie, 0, co); assert.ok(U.w.every((z) => z.v < 25), `${co}: ${JSON.stringify(U.w.slice(0, 4))}`); assert.ok(caly(ok), `${co}: ${JSON.stringify(stan(ok))}`); assert.ok(ok.dzialajacy); assert.ok(strz < 3, `${co}: ${strz} strzałów w ścianę`);
  }
});

test('przywołany okręt i całe floty stają obok ścian, nie w nich, a z dala od ringu miejsce się nie zmienia', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w); sc.naped = utworzNapedSceny(sc); postaw(w, sc.gracz, { luk: LUK, kurs: 90 });      // dziobem w ścianę: pięć kilometrów przed dziobem jest nabrzeże
  for (let i = 0; i < 3; i++) { const p = naRingu(w, LUK, 5900, -900), id = sc.dodajOkret('bellator', { x: p.x, y: p.y, z: -900, kurs: p.kurs, strona: 'piraci' }), ok = sc.okrety.find((q) => q.id === id); assert.ok(sc.ring.przeswit(ok).odstep > 20, `okręt ${i}: ${JSON.stringify(sc.ring.przeswit(ok))}`); }
  const P = sc.kukly.map((o) => o.model.bodies[0].pos); for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) > 1000, 'jeden na drugim');
  const daleko = naRingu(w, LUK, 90000, 0), id = sc.dodajOkret('bellator', { ...daleko }), d = sc.okrety.find((q) => q.id === id), rama = d.model.ramaM; assert.ok(Math.hypot(rama.o[0] - rama.R[0] * d.d.com[0] - rama.R[1] * d.d.com[1] - daleko.x, rama.o[1] - rama.R[3] * d.d.com[0] - rama.R[4] * d.d.com[1] - daleko.y) < 1);
  sc.reset(); postaw(w, sc.gracz, { luk: LUK }); sc.krok(); const plan = planFlot(sc, { tn: Array(8).fill('bellator'), piraci: Array(8).fill('bellator') }); assert.ok(!plan.blad, plan.blad); zastosujFloty(sc, plan); assert.equal(sc.kukly.length, 16);
  for (const ok of sc.kukly) assert.ok(sc.ring.przeswit(ok).odstep > 10); assert.ok(wolnePrzyRingu(sc.ring, sc.gracz.d, daleko.x, daleko.y, 0, 0));
});

test('wyłączone kolizje: przebieg taki sam jak w grze bez nich, także w mieście i nad wodą', BEZ, async () => {
  const w = ring(), przebieg = async (jak) => { const sc = await scenaPrzyRingu('atlas', w, { kolizje: false }); if (jak) { budowa(w).ustaw(sc, true); budowa(w).ustaw(sc, false); } const wy = []; for (const p of [{ luk: LUK, bok: -1000, z: -900, kurs: 20, v: 300 }, { luk: w.o.miastoB.uklad.s0 + 9900, bok: -1500, z: -1500, kurs: -90, v: 250 }]) { sc.reset(); postaw(w, sc.gracz, p); kroki(sc, 600, { naprzod: true }); const b = sc.gracz.model.bodies[0]; wy.push(b.pos.x, b.pos.y, b.pos.z, b.vel.x, sc.gracz.zerwLicz); } return wy; };
  assert.deepEqual(await przebieg(true), await przebieg(false));
});

test('koszt kroku ścian: w kanale, nad miastem i w doku poniżej 0,15 ms, daleko od ringu prawie nic', { ...WYDAJNOSC, skip: BEZ.skip || WYDAJNOSC.skip }, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w, { ruch: true }), med = (a, q = .5) => [...a].sort((x, y) => x - y)[Math.floor(a.length * q)];
  for (let r = 0; r < 2; r++) for (const [co, p, gora] of [['kanał', { luk: LUK, z: -900 }, .15], ['nad miastem', { luk: LUK, bok: -5000, z: 500 }, .15], ['dok', { luk: 3110, bok: 7000, kurs: -90 }, .15], ['daleko', { luk: LUK, bok: 40000 }, .01]]) {
    sc.reset(); postaw(w, sc.gracz, { ...p, v: 0 }); const ms = []; kroki(sc, 600, {}, () => ms.push(sc.stat.ringMs)); if (r) assert.ok(med(ms, .95) < gora, `${co}: ${med(ms, .95).toFixed(3)} ms`);
  }
});

test('myśliwce: eskadra goniąca cel w kanale i przy burcie nie wlatuje w ściany', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w); postaw(w, sc.gracz, { luk: LUK, z: -700 }); const p = naRingu(w, LUK + 2600, 900, -1100), id = sc.dodajOkret('bellator', { x: p.x, y: p.y, z: -1100, kurs: p.kurs, strona: 'piraci', dzialajacy: false }), M = sc.mysliwce; assert.ok(id > 0); M.rozkaz('wl', true); kroki(sc, 30); M.rozkaz('z', [id]); let lata = 0, naj = 400, wBryle = 0, blisko = 0; const Q = new Float64Array(7);
  kroki(sc, 40 * 60, {}, (i) => { if (i === 600) M.rozkaz('z', [id]); lata = Math.max(lata, M.lista.length); for (const f of M.lista) { if (f.dead || f.landed) continue; Q[0] = f.x; Q[1] = f.y; Q[2] = f.z + M.zRef; sc.ring.odstepT(Q, false); if (Q[3] < 399) blisko++; if (Q[3] < 0) wBryle++; naj = Math.min(naj, Q[3]); } });
  assert.ok(lata >= 6 && blisko > 500, `maszyn ${lata}, przy ścianach ${blisko}`); assert.equal(wBryle, 0, `najgłębiej ${naj.toFixed(0)} m`);
});
