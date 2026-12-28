// KOLIZJE W RINGU: miejsca i zachowania, które kontrola pokazała jako zepsute. Okręt puszczony w bryle, wolny ślizg wzdłuż żeber, napędy i autopilot przy
// ścianach, automaty doku i stacji kolei, powrót z obwodu nad kolejką, wiele okrętów w ruchu statków i pole w miejscach, gdzie nie zgadzało się z obrazem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { budowa, kroki, lukDoku, naRingu, postaw, ring, scenaPrzyRingu, stan, wRingu } from './helpers/ringGry.mjs';
import { ZD_RINGU } from '../src/okrety-szkielet/ring/stan.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { daneToru, rozkazToru } from '../src/okrety-szkielet/naped/tor.js';
import { daneDoku, zDoku } from '../src/okrety-szkielet/dok/stanowiska.js';
import { rozkazDoku } from '../src/okrety-szkielet/dok/dok.js';
import { lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { BRZEG_PROFILU, PRZEKROJ_KADLUBA21, korpusOrbity21, wierszeKorpusu21 } from '../src/game/ringStocznia/orbita21.js';
import { STATKI_RUCHU, utworzRuchRingu21 } from '../src/game/ringStocznia/ruchRingu21.js';
import { objazdWyrzutni21 } from '../src/game/tor21/objazd21.js';
import { wPrzerwie21 } from '../src/game/tor21/przerwa21.js';
import { dworce21 } from '../src/game/dworzec21/miejsca21.js';
import { cumy21, statek21 } from '../src/game/dworzec21/bryly21.js';

/** Miejsce w kanale między wyspami miasta i drugie na wyspie, gdzie obok kanału stoją domy (nad dużą Ziemią miasto jest tylko na wyspach). */
const NA_WYSPIE = 142000;
const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, DLUGIE = { ...DLUGI, skip: BEZ.skip || DLUGI.skip }, LUK = 200000;
const licznik = (sc, id = sc.gracz.id) => { const w = { n: 0, v: 0, krok() { const Z = sc.ring?.migawka(); if (Z) for (let q = 0; q < Z.length; q += ZD_RINGU) if (Z[q + 2] === id) { w.n++; w.v = Math.max(w.v, Z[q + 12]); } } }; return w; };
const caly = (ok) => { const s = stan(ok); return s.belki === 0 && s.plyty === 0 && !s.zginal; };
const v = (ok) => { const b = ok.model.bodies[0].vel; return Math.hypot(b.x, b.y, b.z); };
const przeswit = (sc) => sc.ring.przeswit(sc.gracz).odstep;
/** Prędkość okrętu w osiach ringu [wzdłuż, w bok] m/s. */
const rozpedz = (w, ok, wzdluz, bok) => { const b = ok.model.bodies[0], k = naRingu(w, wRingu(w, b.pos).luk).kurs, c = Math.cos(k), s = Math.sin(k); b.vel.x = c * wzdluz - s * bok; b.vel.y = s * wzdluz + c * bok; };

test('puszczony w bryle: w kilka sekund wychodzi z każdej ściany na otwartą przestrzeń, bez rysy i bez steru', DLUGIE, async () => {
  const w = ring(), burta = [[1200, 0], [1500, 0], [1700, 0], [2600, 0], [900, 90], [1600, 90]].map(([bok, kurs]) => ({ bok, z: -1300, kurs }));
  for (const [k, M] of [['atlas', [...burta, { bok: -1400, z: -1300 }, { bok: -3000, z: -1300 }, { luk: lukDoku(w, LUK), bok: 5000, z: 700 }, { luk: lukDoku(w, LUK), bok: 5000, z: 0 }, { bok: 0, z: -2700 }, { luk: NA_WYSPIE, bok: -9000, z: -400 }]], ['jacht-tn', [{ bok: 1200, z: -1300 }, { bok: 1700, z: -1300, kurs: 40 }, { luk: NA_WYSPIE, bok: -9000, z: -500 }]]]) {
    const sc = await scenaPrzyRingu(k, w);
    for (const m of M) {
      sc.reset(); postaw(w, sc.gracz, { luk: LUK, ...m }); sc.krok(); const co = `${k} ${JSON.stringify(m)}`; assert.ok(sc.gracz.ring.wychodzi && sc.gracz.ring.przepustki > 0, co); let n = 0; while (sc.gracz.ring.wychodzi && n++ < 8 * 60) sc.krok();
      assert.ok(n < 7 * 60, `${co}: nadal w ścianie, ${przeswit(sc).toFixed(0)} m`); assert.ok(przeswit(sc) >= 0, co); assert.ok(caly(sc.gracz), co);
      // wyszedł naprawdę, a nie do komory w środku budowli: prosto w górę, wzdłuż ringu albo w bok ma półtora kilometra wolnej drogi
      const P = sc.ring.pozy, c = P.cialo(sc.gracz), a = naRingu(w, wRingu(w, sc.gracz.model.bodies[0].pos).luk).kurs, D = [[0, 0, 1], [Math.cos(a), Math.sin(a), 0], [-Math.cos(a), -Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [Math.sin(a), -Math.cos(a), 0]]; assert.ok(D.some((d) => P.droga(sc.gracz, c, P.dzisiaj(sc.gracz), ...d, 0, 1500, 1) === Infinity), co);
      kroki(sc, 60); assert.ok(v(sc.gracz) < 3 && caly(sc.gracz), `${co}: nie wylatuje z rozpędem`);
    }
  }
});

test('kolizje włączone, gdy okręt stoi w ścianie: wychodzi, a lot wzdłuż ściany zostaje pilotowi', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w), B = budowa(w); B.ustaw(sc, false); postaw(w, sc.gracz, { luk: LUK, bok: 1049, z: -1293 }); rozpedz(w, sc.gracz, 80, 0); kroki(sc, 30); B.ustaw(sc, true); let bok = 9e9; kroki(sc, 6 * 60, {}, () => { bok = wRingu(w, sc.gracz.model.bodies[0].pos).bok; });
  assert.ok(bok < 1000 && przeswit(sc) >= 0 && caly(sc.gracz)); assert.ok(wRingu(w, sc.gracz.model.bodies[0].pos).luk > LUK + 100, 'nie stanął w miejscu');
});

test('wolny ślizg wzdłuż ściany z żebrami nie zostawia śladu, a wieża i ściana bramy zatrzymują okręt', BEZ, async () => {
  const w = ring();
  for (const k of ['atlas', 'supercapital-tn', 'jacht-tn']) {
    const sc = await scenaPrzyRingu(k, w);
    for (const [wzdluz, zn] of [[300, 1], [300, -1], [500, 1]]) {
      sc.reset(); let bok = 0; do { bok += 8; postaw(w, sc.gracz, { luk: LUK, bok: zn * bok, z: -1300 }); } while (przeswit(sc) > 20); postaw(w, sc.gracz, { luk: LUK, bok: zn * (bok - 8), z: -1300 }); const U = licznik(sc);
      rozpedz(w, sc.gracz, wzdluz, zn * 5); kroki(sc, 600, {}, () => { if (!U.n) rozpedz(w, sc.gracz, wzdluz, zn * 5); U.krok(); });
      const s = stan(sc.gracz); assert.ok(U.n > 0, 'dotknął ściany'); assert.ok(s.belki <= 4 && s.plyty <= 1 && s.kadlub > .985, `${k} ${wzdluz} m/s, burta ${zn}: ${JSON.stringify(s)}`); assert.ok(v(sc.gracz) > .55 * wzdluz, `${k}: ślizg nie jest zderzeniem, ${v(sc.gracz).toFixed(0)} m/s`);
    }
  }
  // próg niczego nie zmienia tam, gdzie okręt trafia w przeszkodę czołem
  const sc = await scenaPrzyRingu('atlas', w); postaw(w, sc.gracz, { luk: lukBramy21(w.o, 3) + 2300, bok: 17500, kurs: -90, v: 400 }); kroki(sc, 14 * 60, { naprzod: true }); assert.ok(wRingu(w, sc.gracz.model.bodies[0].pos).bok > 14300 && v(sc.gracz) < 60 && stan(sc.gracz).belki > 40);
});

test('napęd przy ringu: nie rusza w ścianę, hipercruise staje przed ringiem, a przerwany skok kończy się w wolnym miejscu', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w); sc.naped = utworzNapedSceny(sc); const nowy = (p) => { sc.reset(); sc.naped = utworzNapedSceny(sc); postaw(w, sc.gracz, p); kroki(sc, 10); };
  for (const [co, kurs] of [['hiper', 90], ['warp', 90], ['hiper', -90], ['warp', -90]]) { nowy({ luk: LUK, z: -900, kurs }); sc.naped.rozkaz(co); let duch = 0; kroki(sc, 60, {}, () => { duch += sc.naped.wyj.duch ? 1 : 0; }); assert.equal(duch, 0, `${co} ${kurs}`); assert.match(sc.naped.komunikat?.tekst ?? '', /ściana ringu na kursie/); kroki(sc, 5 * 60, {}, () => { duch += sc.naped.wyj.duch ? 1 : 0; }); assert.ok(duch === 0 && caly(sc.gracz)); }
  // z kosmosu ku ringowi: wychodzi przed ścianą i sam hamuje, także przy prędkościach układu dużych planet (×60)
  // (nad wolnym pokładem między dokami droga na płaszczyźnie gry jest otwarta aż do ściany miasta, więc tam staje dopiero nad kanałem)
  let U; for (const [skala, luk, od, doo] of [[1, lukDoku(w, LUK), 8000, 20000], [60, lukDoku(w, LUK), 8000, 20000], [1, LUK, -1250, 20000], [60, LUK, -1250, 20000]]) { nowy({ luk, bok: 60000, kurs: -90 }); sc.naped.ustawSkale(skala); sc.naped.rozkaz('hiper'); U = licznik(sc); let lecial = 0; kroki(sc, 45 * 60, {}, () => { U.krok(); lecial += sc.naped.wyj.duch ? 1 : 0; }); const q = wRingu(w, sc.gracz.model.bodies[0].pos); assert.ok(lecial > 30 && q.bok > od && q.bok < doo, `×${skala} ${JSON.stringify(q)}`); assert.ok(U.n === 0 && caly(sc.gracz) && v(sc.gracz) < 8, `stoi: ${v(sc.gracz).toFixed(0)}`); }
  // skok przez ring przerwany w dowolnej chwili
  for (const po of [0, 4, 8]) { nowy({ luk: LUK + 311 * po, bok: 30000, kurs: -90 }); sc.naped.rozkaz('warp'); let faza = 0, od = 0, p0 = null; U = licznik(sc); kroki(sc, 25 * 60, {}, (i) => { U.krok(); const d = sc.naped.wyj.duch; if (d && !faza) { faza = 1; od = i; } if (faza === 1 && i >= od + po) { sc.naped.rozkaz('przerwij'); faza = 2; } if (faza === 2 && !d && !p0) p0 = przeswit(sc); }); assert.ok(p0 > 10, `po ${po} krokach oddany ${p0?.toFixed(0)} m od ściany`); assert.ok(U.n === 0 && caly(sc.gracz)); }
});

test('TRAVEL TO z wnętrza ringu: autopilot najpierw odsuwa okręt, potem go obraca, i niczego nie dotyka', BEZ, async () => {
  const w = ring(), sc = await scenaPrzyRingu('atlas', w);
  for (const [co, p] of [['przy burcie', { bok: 800, z: -1200 }], ['przy ścianie miasta', { bok: -800, z: -1200 }], ['nad domami', { luk: NA_WYSPIE, bok: -9000, z: 100 }], ['oś', { bok: 0, z: 0 }]]) {
    sc.reset(); sc.naped = utworzNapedSceny(sc); postaw(w, sc.gracz, { luk: LUK, ...p }); kroki(sc, 5); const c = naRingu(w, LUK, 300000, 0), U = licznik(sc); sc.naped.rozkaz('lec', { x: c.x, y: c.y, z: 0, nazwa: 'punkt' }); let start = -1; kroki(sc, 40 * 60, {}, (i) => { U.krok(); if (start < 0 && sc.naped.wyj.duch) start = i / 60; });
    assert.ok(start > 0 && start < 20, `${co}: rusza po ${start.toFixed(0)} s`); assert.equal(U.n, 0, co); assert.ok(caly(sc.gracz), co); assert.ok(Math.abs(wRingu(w, sc.gracz.model.bodies[0].pos).bok - 300000) < 2500, `${co}: doleciał`);
  }
});

test('dok R01: automat omija mury portu, a rezygnacja w każdej chwili oddaje stery w wolnym miejscu', DLUGIE, async () => {
  const w = ring(), port = w.uklad.punkty.porty.find((q) => q.id === 'R01');
  for (const [k, M] of [['atlas', [[7570, 2050, 950, -90, 3.3], [6500, 1000, 950, -90, 2.3], [-4200, -1500, 0, 90, 1.3]]], ['jacht-tn', [[-990, 0, -900, 0, 2], [7570, 2050, 950, 0, 3.7]]]]) {
    const sc = await scenaPrzyRingu(k, w); sc.naped = utworzNapedSceny(sc); rozkazDoku(sc, 'miejsca', daneDoku(port, w.u)); const m = sc.dok.miejsca[0];
    for (const [d, b, z, psi, t] of M) for (const rezygnuje of [false, true]) {
      sc.reset(); const p = zDoku(m, d, b, {}); sc.gracz.ustawPoze(p.x, p.y, z, m.kat + psi * Math.PI / 180, 0, 0, 0); sc.krok(); const U = licznik(sc), d0 = przeswit(sc); assert.ok(rozkazDoku(sc, 'dok').ok); let naj = 1e9; const co = `${k} ${[d, b, z, psi].join('/')}`;
      for (let i = 0; i < (rezygnuje ? t : 110) * 60 && sc.dok.faza !== 'stoi'; i++) { sc.krok(); U.krok(); if (i % 12 === 0) naj = Math.min(naj, przeswit(sc)); }
      assert.ok(naj > Math.min(5, d0 - 3), `${co}: ${naj.toFixed(0)} m od ściany`); if (rezygnuje) { rozkazDoku(sc, 'dok'); assert.equal(sc.dok.faza, null); kroki(sc, 12 * 60, {}, U.krok); assert.ok(v(sc.gracz) < 8, `${co}: po rezygnacji wisi`); } else assert.equal(sc.dok.faza, 'stoi', co); assert.equal(U.n, 0, co); assert.ok(caly(sc.gracz), co);
    }
  }
});

const naTorze = async (k, ruch) => { const w = ring('Ziemia', { przerwa: true }), sc = await scenaPrzyRingu(k, w, { ruch }); sc.naped = utworzNapedSceny(sc); assert.ok(rozkazToru(sc, 'trasa', daneToru(w.o, w.uklad.srodekRingu, w.u, undefined, 0, true, { pod: 0, pol: 925 })).ok); return { w, sc }; };
test('stacja kolei: spod szyny i z kieszeni przy Bramie okręt wycofuje się przed jarzma i dopiero stamtąd wlatuje na oś', DLUGIE, async () => { for (const [k, przeslo, bok, z, kurs] of [['atlas', 157.98, 0, -950, 90], ['jacht-tn', 158.74, -450, -950, 90], ['jacht-tn', 158.36, -1400, 900, -90], ['atlas', 158.74, -450, -950, 0], ['jacht-tn', 159.13, 0, -950, -90]]) {
  const { w, sc } = await naTorze(k, false), T = sc.tor.T; rozkazToru(sc, 'gracz', { wojskowy: 1, reputacja: 100 }); const p = naRingu(w, przeslo * w.o.krok, bok, z); sc.gracz.ustawPoze(p.x, p.y, z, p.kurs + kurs * Math.PI / 180, 0, 0, 0); kroki(sc, 2); const U = licznik(sc); assert.ok(rozkazToru(sc, 'zamow').ok); Object.assign(sc.tor.st.kol, { wjezdza: () => true, gotowa: () => false });
  let naj = 1e9; const naMiejscu = () => Math.abs(sc.tor.gdzie.s - T.sStart) < 20 && Math.abs(sc.tor.gdzie.y) < 10; for (let i = 0; i < 120 * 60 && !(i > 600 && naMiejscu()); i++) { sc.krok(); U.krok(); if (i % 15 === 0) naj = Math.min(naj, przeswit(sc)); } assert.ok(naj > 4, `${k} ${przeslo}: ${naj.toFixed(0)} m od ściany`); assert.ok(sc.tor.prowadzi && naMiejscu(), `${k} ${przeslo}: ${JSON.stringify(sc.tor.gdzie)}`); rozkazToru(sc, 'rezygnuj'); kroki(sc, 5 * 60, {}, U.krok); assert.equal(U.n, 0, k); assert.ok(caly(sc.gracz), k);
} });

const powrot = async (k, ster) => { const { w, sc } = await naTorze(k, true), U = licznik(sc); rozkazToru(sc, 'start'); rozkazToru(sc, 'kierunek', 'prosto'); rozkazToru(sc, 'jedz'); let n = 0; while (sc.tor.trzyma && n++ < 200 * 60) sc.krok(); let st = 0, nad = 0; kroki(sc, 60 * 60, ster, () => { U.krok(); st += sc.ruchRingu.zdarzenia.length; for (const e of sc.tor.st?.kol.lista ?? []) if (!e.gracza && Math.abs(e.s - sc.tor.gdzie.s) < e.pol && Math.abs(e.y - sc.tor.gdzie.y) < 200) nad++; }); return { w, sc, U, st, nad }; };
test('powrót z obwodu: okręt przelatuje nad kolejką do wyrzutni i wraca na płaszczyznę gry', BEZ, async () => { const { w, sc, U, st, nad } = await powrot('atlas', { naprzod: true }), q = wRingu(w, sc.gracz.model.bodies[0].pos); assert.ok(nad > 60, 'minął statki kolejki'); assert.deepEqual([st, U.n], [0, 0]); assert.ok(caly(sc.gracz)); assert.ok(q.luk < 292000 && Math.abs(q.z) < 60, JSON.stringify(q)); });
test('powrót z obwodu pozostałymi okrętami gracza, z ciągiem i bez', DLUGIE, async () => { for (const k of ['supercapital-tn', 'supercapital-mars', 'jacht-tn']) for (const ster of [{ naprzod: true }, {}]) { const { sc, U, st } = await powrot(k, ster); assert.deepEqual([st, U.n], [0, 0], k); assert.ok(caly(sc.gracz), k); } });

test('ruch zderza się z każdym okrętem w kanale, także z dziewiątym na liście', BEZ, async () => {
  const w = ring(), wynik = async (ile) => { const sc = await scenaPrzyRingu('atlas', w, { ruch: true }); postaw(w, sc.gracz, { luk: LUK, z: 600 }); const dodaj = (luk, bok, z) => { const q = naRingu(w, luk, bok, z); return sc.dodajOkret('bellator', { x: q.x, y: q.y, z, kurs: q.kurs }); }; for (let i = 0; i < ile; i++) dodaj(LUK - 3000 + i * 900, 0, 500); const id = dodaj(LUK + 2500, -705, -1110); let zd = 0; kroki(sc, 20 * 60, {}, () => { zd += sc.ruchRingu.zdarzenia.filter((z) => z.okret === id).length; }); return [zd, sc.ruchRingu.U.stan.wszystkie]; };
  const [sam, ileSam] = await wynik(0), [dziewiaty, ileD] = await wynik(8); assert.ok(sam > 0 && dziewiaty > 0, `${sam} i ${dziewiaty}`); assert.deepEqual([ileSam, ileD], [2, 10]);
});

test('statki szlaków nad rampą toru i statki dworców nie przenikają budowli', () => {
  const w = ring('Ziemia', { przerwa: true }), p = budowa(w).ring.pole, K = w.o.krok, wy = { bok: 0, gora: 0, kurs: 0 }, R = utworzRuchRingu21({ orbita: w.o, montaz: w.uklad.droga.montaz }), najblizej = (t, s, bok, z, kurs) => { let d = 1e9; const c = Math.cos(kurs), n = Math.sin(kurs); for (const x of [-t.pol, 0, t.pol]) for (const b of [-t.szer, t.szer]) for (const h of [t.z0, t.z1]) d = Math.min(d, p.odstep(s + x * c - b * n, bok + x * n + b * c, z + h, null)); return d; };
  R.linie.forEach((L, l) => { const t = STATKI_RUCHU[l < 2 ? 2 : 0]; for (let s = 994 * K; s < 1014 * K; s += 60) { if (wPrzerwie21(w.o, s, t.pol) || !objazdWyrzutni21(w.o, s, L.bok, wy, L.z)) continue; assert.ok(najblizej(t, s, L.bok + wy.bok, L.z + wy.gora, wy.kurs) > 60, `szlak ${l}, przęsło ${(s / K).toFixed(2)}`); } assert.ok(objazdWyrzutni21(w.o, 990 * K, L.bok, wy, L.z) && wy.gora === 0); });
  let ile = 0; for (const d of dworce21(w.o)) for (const c of cumy21(d)) { ile++; const t = STATKI_RUCHU[c.rodzaj === 'liniowiec' ? 4 : c.rodzaj === 'jacht' ? 5 : 6]; for (let q = 0; q < 1100; q += 2) { statek21(c, q, wy); if (wy.jest && !wy.stoi && wy.z - c.z > 25) assert.ok(najblizej(t, wy.s, wy.bok, wy.z - t.z0, wy.kurs) > 0, `${d.id} ${c.rodzaj} ${c.nr}, ${q} s`); } } assert.ok(ile > 80);
});

test('pole tam, gdzie nie zgadzało się z obrazem: ujście Zapadliska, wysokie tarasy, końce hali C, stanowisko M03, końce dworców', () => {
  for (const planeta of ['Ziemia', 'Planeta 21']) {
    const w = ring(planeta), p = budowa(w).ring.pole, K = w.o.krok, d = (przeslo, bok, z) => p.odstep(przeslo * K, bok, z, null), zejdz = (przeslo, bok, z) => { for (let i = 0; i < 300; i++) { const q = d(przeslo, bok, z); if (q < .6) break; z -= Math.max(.5, .9 * q); } return z; };
    assert.ok(d(1011.1, -1650, -760) > 25 && d(1011.1, -1900, -700) > 60, 'otwarte ujście'); assert.ok(d(1011.45, -1750, -700) < 5, 'pasaż za bastionem');
    for (const [s, bok, z] of [[1006.54, -13001, 2781], [1011.46, -13151, 2459], [1018.22, -14818, 1570], [1009.45, -13004, 4069], [1015.84, -14622, 2980]]) assert.ok(d(s, bok, z) < 40, `taras z budynkami przy przęśle ${s}: ${d(s, bok, z).toFixed(0)}`); assert.ok(d(1008, -7000, 3400) > 300, 'nad miastem pusto');
    { const U = w.o.miastoB.uklad, zap = (x, g, h) => p.odstep(U.s0 + x, -2160 - g, h - 419, null); for (const [g, h] of [[-300, -900], [300, -600], [700, -600], [700, -300]]) assert.ok(zap(9900, g, h) > 150, `Zapadlisko jest puste: g ${g}, h ${h}, ${zap(9900, g, h).toFixed(0)}`); }
    // Pokład opada pod halę C na długości jednego wiersza siatki kadłuba, a nad dużą Ziemią wiersze stoją gęściej, więc wzorem jest sama siatka.
    const W = wierszeKorpusu21(w.o), S = korpusOrbity21(PRZEKROJ_KADLUBA21, 0, w.o, 0), siatka = (s) => { let i = 1; while (W[i] < s) i++; const z = (k) => S.punkty[3 * (k * S.profil.length + BRZEG_PROFILU) + 2]; return z(i - 1) + (z(i) - z(i - 1)) * (s - W[i - 1]) / (W[i] - W[i - 1]); };
    const przesla = [21.15, 21.45, 21.55, 21.65], pokladA = przesla.map((s) => zejdz(s, 3900, -700)); przesla.forEach((s, i) => assert.ok(Math.abs(pokladA[i] - siatka(s * K)) < 4, `pokład przy przęśle ${s}: ${pokladA[i].toFixed(1)} zamiast ${siatka(s * K).toFixed(1)}`)); assert.ok(pokladA[0] > -845 && pokladA[1] < pokladA[0] - 12 && pokladA[3] < pokladA[1] - 30, `pokład opada: ${pokladA.map(Math.round)}`);
    assert.ok(d(13.98, -1360, -1190) < -10 && d(13.95, -1290, -1190) < 45 && d(13.98, -1100, -1190) > 90, 'frachtowiec pod suwnicą'); assert.ok(d(14, -1650, -640) > 15 && d(14, -1600, -640) > 30, 'wnęka pod galerią M03');
    assert.ok(d(143.56, -1570, -1250) > 15, 'wnęka za skrajnym modułem dworca'); assert.ok(d(1006, -1950, -600) < -50, 'pod laguną nie ma komory');
  }
});
