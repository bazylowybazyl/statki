// Punkty widokowe ringu i prześwit oka: czy spis zgadza się z tym, co naprawdę stoi na ringu, i czy kamera, która pyta o prześwit, nie wejdzie w mur.
// Nad dużą Ziemią miasto stoi tylko na wyspach przy porcie i w Palma Nova, bez fali i Korony (`wyspy21.js`), a nad Planetą 21 dookoła całego ringu.
// Bez karty. Umowa: docs/nowa-gra/KONTRAKT-rezyser-kadru-ringu.md. Dane z modeli: scripts/kadr-ringu-dane.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Triangle, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import DANE from '../src/gra/stocznia/kadrRinguDane.json' with { type: 'json' };
import { policz } from '../scripts/kadr-ringu-dane.mjs';
import { lewaOrbity21 } from '../src/game/ringStocznia/lewa21.js';
import { bramaWPrzerwie21, lukBramy21, najblizszaBrama21, WLOT_21 } from '../src/game/ringStocznia/bramy21.js';
import { glebiaPlyty21, krawedzTarasu21, miejsceKorony21, PLAN_TN, przekrojMiasta21, rozwiniecie21, wPorcie21, zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { ustawPrzerwe21, wPrzerwie21 } from '../src/game/tor21/przerwa21.js';
import { utworzUkladB } from '../src/game/miastoB/uklad.js';
import { odczytajBryly } from '../src/game/miastoB/lot.js';
import { ustawMiastoB } from '../src/game/miastoB/wyciecia21.js';
import { dworce21, stanowiska21 } from '../src/game/dworzec21/miejsca21.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { zPodejsciamiMiasta } from '../src/gra/miastoB/stanMiasta.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { kolko, krokKamery, utworzKamere } from '../src/gra/kamera.js';
import { utworzPrzeswit, PRZESWIT_MAX } from '../src/gra/stocznia/przeswitOka.js';
import { CHARAKTERY, nowyWynik, utworzPunktyWidokowe } from '../src/gra/stocznia/punktyWidokowe.js';
import { bajtyBryl, daneMiasta } from './helpers/miastoB.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { otoczenie } from './helpers/skrajniaRingu21.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { WYDAJNOSC } from './helpers/wydajnosc.mjs';

const D = daneMiasta(true), bryly = odczytajBryly(bajtyBryl()), pamiec = new Map();
/** Układ ringu i spis: `planeta` 'ziemia' (duży układ) | 'p21' | 'mala' (dawna Ziemia, ring bez orbity). */
function ring({ planeta = 'ziemia', tor = true, miasto = true, dworce = true, rozjazdy = true } = {}) {
  const klucz = [planeta, tor, miasto, dworce, rozjazdy].join(); if (pamiec.has(klucz)) return pamiec.get(klucz);
  const mapa = planeta === 'ziemia' ? zbudujDuzyUklad() : zbudujUklad(); if (planeta === 'p21') dodajPlanete(mapa, 5675000, 'ring');
  const we = wejscieStoczni(mapa, [], 'C'), o = we.orbita; if (o && tor) ustawPrzerwe21(o);
  if (o && miasto) { const U = utworzUkladB({ orbita: o, ...D }); U.bryly = bryly; ustawMiastoB(o, U, { bastiony: true }); }
  const u = ukladStoczni(we), w = { u, o, V: utworzPunktyWidokowe(u, { dworce, rozjazdy }) }; w.P = w.V.przeswit; pamiec.set(klucz, w); return w;
}
const ile = (V, rodzaj) => V.miejsca.filter((m) => m.rodzaj === rodzaj).length;
const los = (z = 1) => () => { z = Math.imul(z ^ (z >>> 15), 1 | z); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };

test('Dane z modeli i planów są aktualne', async () => {
  const w = await policz({ tylkoPudla: true });
  for (const k of ['pudla', 'palma', 'zabudowa', 'wierzchToru']) assert.deepEqual(JSON.parse(JSON.stringify(w[k])), DANE[k], `${k}: puść node scripts/kadr-ringu-dane.mjs`);
});
test('Wolne miejsca przy modelach policzone z dzisiejszych plików', DLUGI, async () => { assert.deepEqual(JSON.parse(JSON.stringify(await policz())), DANE); });

test('W spisie jest to, co stoi: tor, miasto rozrywki i dworce włączone i wyłączone, obie planety', () => {
  for (const planeta of ['ziemia', 'p21']) for (const [tor, miasto, dworce, rozjazdy] of [[true, true, true, true], [false, true, true, false], [true, false, true, false], [false, false, false, false]]) {
    const { u, o, V } = ring({ planeta, tor, miasto, dworce, rozjazdy }), R = rozwiniecie21(o), opis = `${planeta} ${tor} ${miasto} ${dworce}`, m = (id) => V.id(id);
    // bramy G: każda stojąca raz, w swoim miejscu, żadna w przerwie na tor
    let bram = 0; for (let i = 0; i < o.wloty.ile; i++) if (!bramaWPrzerwie21(o, i)) bram++;
    assert.equal(ile(V, 'bramaG'), bram, opis); if (tor) assert.ok(bram < o.wloty.ile);
    for (const g of V.miejsca) if (g.rodzaj === 'bramaG') assert.ok(Math.abs(lukBramy21(o, najblizszaBrama21(o, g.luk)) - g.luk) < 1 && g.strona === 1);
    let koron = 0; for (let i = 0; i < R.zespoly; i++) if (miejsceKorony21(R, i * R.zespol) && !wPrzerwie21(o, i * R.zespol, 1290)) koron++;
    // lewa strona: jedna stacja PORT i zjazdy kolei tylko tam, gdzie jest tor; doków i parkingów w spisie nie ma
    assert.equal(ile(V, 'stacjaKolei'), tor ? 1 : 0, opis); assert.equal(ile(V, 'portalKolei'), lewaOrbity21(o).odcinki.length, opis); assert.ok(!tor || ile(V, 'portalKolei') > 3);
    assert.equal(ile(V, 'korona'), koron, opis); if (R.plaski) assert.ok(koron === 0 && !m('KORONA-0')); else {
      assert.ok(koron > 100); const kr = krawedzTarasu21(R, 0, {}), k0 = m('KORONA-0'); assert.ok(Math.abs(k0.bok + k0.sz / 2 - kr.przod) < 1 && k0.z1 > kr.dach);
    }
    // pałace: tylko najwyższy model, żaden w Palma Nova ani w przerwie
    for (const p of V.miejsca) if (p.rodzaj === 'palac') { assert.ok(p.wys > 680 && !wPrzerwie21(o, p.luk) && p.strona === -1); if (miasto) { const x = p.luk - o.miastoB.uklad.s0; assert.ok(!(x > 2000 && x < 34000), `pałac w Palma Nova ${x}`); } }
    if (R.plaski) { const P = V.miejsca.filter((p) => p.rodzaj === 'palac'); assert.ok(P.length >= 4 && P.every((p) => p.luk > -60000 && p.luk < 300000 && glebiaPlyty21(o, p.luk) > 1500), `pałace na wyspach: ${P.map((p) => Math.round(p.luk))}`); }
    else assert.ok(ile(V, 'palac') > 1.8 * R.powtorzenia * (tor ? .9 : 1));
    // dworce
    const dw = dworce21(o); assert.equal(ile(V, 'dworzec'), dworce ? 4 : 0); assert.equal(ile(V, 'dworzecMiejski'), dworce ? 2 : 0);
    if (dworce) for (const d of dw) { const q = m(d.id), s = (d.od + d.do) / 2; assert.ok(Math.abs(q.luk - s) < 1 && Math.abs(q.dl - d.dl) < 6, d.id); }
    if (dworce) { const c = dw.find((d) => d.id === 'TN-C'), h = m('TN-C-HALA'); for (const s of stanowiska21(c)) assert.ok(Math.abs(s.s - h.luk) < h.dl / 2 && s.bok < h.bok + h.sz / 2 + 600); }
    // porty i hala w miejscach z planu
    for (const id of ['R01', 'H02', 'M03', 'P04']) assert.ok(Math.abs(m(id).luk - o.porty[id]) < 1); assert.ok(Math.abs(m('hala-C').luk - o.hala) < 1); assert.equal(m('hala-C').pod, 'strop');
    // tor
    for (const id of ['BRAMA', 'KLIF', 'TUNEL-WLOT', 'RAMPA']) assert.equal(!!m(id), tor, `${opis} ${id}`); for (const id of ['ZWROTNICA', 'ZJAZD-A', 'LACZNICA-217']) assert.equal(!!m(id), tor && rozjazdy, `${opis} ${id}`);
    if (tor) { assert.ok(Math.abs(m('BRAMA').luk - o.przerwa.od * o.krok) < 1200 && Math.abs(m('KLIF').luk - o.przerwa.do * o.krok) < 3000); const q = u.droga.korpus.przerwa.rampy[0]; assert.ok(Math.abs(m('RAMPA').luk - (q.od + q.do) / 2) < 1 && m('KLIF').tor && !m('BRAMA').tor); }
    // Palma Nova
    for (const id of ['KOLO', 'ZAPADLISKO', 'ZAGIEL', 'WIR', 'WACHLARZ', 'GRZYWACZ', 'MANTA', 'WELON', 'GOLFSZTROM-1', 'PALMA']) assert.equal(!!m(id), miasto, `${opis} ${id}`);
    assert.ok(V.miejsca.every((q, i) => q.nr === i && Math.abs(q.luk) <= V.obwod / 2 + 1 && (!i || q.luk >= V.miejsca[i - 1].luk)), 'kolejność po łuku');
  }
  // mały ring dawnej Ziemi: porty, hala i tunel, bez reszty
  const { V } = ring({ planeta: 'mala', tor: false, miasto: false, dworce: false, rozjazdy: false }); assert.deepEqual(V.miejsca.map((m) => m.id).sort(), ['H02', 'M03', 'P04', 'R01', 'R01-tunel', 'hala-C'].sort());
});

test('Palma Nova: środek wpisany do spisu trafia w prawdziwą bryłę, obok niej jest pusto', () => {
  for (const planeta of ['ziemia', 'p21']) {
    const { V, P, o } = ring({ planeta }), U = o.miastoB.uklad;
    for (const id of ['WACHLARZ', 'ZAGIEL', 'WIR', 'MANTA']) { const m = V.id(id); let naj = 1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) naj = Math.min(naj, P.oka(m.luk + i * m.dl / 5, m.bok + j * m.sz / 5, m.z0 + m.wys * .3)); assert.ok(naj < 25, `${id}: w środku ${naj.toFixed(0)}`); assert.ok(P.oka(m.luk, m.bok, m.z1 + 500) > 300, `${id}: nad dachem`); }
    // Welon spada przed ścianą miasta na grzbiet wzgórz (nad Ziemią ściany nie ma: osobny test niżej), szczyty kolejki stoją nad wodą albo lądem miasta
    const w = V.id('WELON'), kr = krawedzTarasu21(rozwiniecie21(o), w.luk, {}); if (planeta === 'p21') assert.ok(w.bok > kr.y && w.bok < -11000 && w.z1 < kr.dach && w.z0 > 900, 'Welon przed ścianą miasta, poniżej dachu');
    for (let i = 1; i <= 7; i++) { const m = V.id('GOLFSZTROM-' + i), x = m.luk - U.s0, g = PLAN_TN.brzeg - m.bok; assert.ok(x > 0 && x < 37000 && g > 0 && g < 8000 && m.z1 - PLAN_TN.poziom > 800, `szczyt ${i}: ${x} ${g}`); }
    const k = V.id('KOLO'); assert.ok(k.pod === 'przez' && P.oka(k.luk, k.bok, 61) >= 0 && Math.abs(k.wys - 3830) < 2);
  }
});

/** Ile metrów od początku Welonu (na jego wysokości, do 4 km w głąb) jest do ściany albo dachu miasta, z którego spada. */
function odZrodlaWelonu(planeta) { const { V, P } = ring({ planeta }), w = V.id('WELON'); let naj = 1e9; for (let g = w.bok - 4000; g <= w.bok; g += 250) naj = Math.min(naj, P.oka(w.luk, g, w.z1)); return naj; }
for (const [planeta, opcje] of [['p21', {}], ['ziemia', { todo: 'nad dużą Ziemią miasto nie ma już ściany ani dachu, więc wodospad zaczyna się w powietrzu; co z nim zrobić, decyduje użytkownik' }]]) test(`Welon ma skąd spadać (${planeta})`, opcje, () => {
  const d = odZrodlaWelonu(planeta); assert.ok(d < 100, `przy początku wodospadu nie ma nic bliżej niż ${d.toFixed(0)} m`);
});

test('Co widać z kanału: krawędź leży pod płaszczyzną gry, z dna kanału zasłania miasto, a pałac Korony kryje się na dachu', () => {
  for (const planeta of ['ziemia', 'p21']) {
    const { V, P } = ring({ planeta }), p = V.miejsca.find((m) => m.rodzaj === 'palac'), z = (oko, m, h, a = 3000) => P.wolne([m.luk - a, 0, oko], [m.luk, m.bok + m.sz / 2 + 150, m.z0 + m.wys * h], 250) === 1;
    assert.ok(z(0, p, .5) && z(690, p, .3) && !z(-1500, p, .5) && !z(-2300, p, .9), 'pałac z dna kanału');
    assert.ok(p.widac === 1 && p.zDna > .8 && p.okoMin < -300, `${p.widac} ${p.zDna} ${p.okoMin}`);
    const k = V.id('KORONA-0'); if (planeta === 'ziemia') assert.equal(k, null); else assert.ok(k.widac > .8, 'nadwieszony taras widać'); if (k) assert.ok(k.palacKorony.okoMin === null || k.palacKorony.okoMin >= 2500, `pałac Korony ${k.palacKorony.okoMin}`);
    // krzywizna ringu: po cięciwie długiej na 250 km jeszcze widać się w kanale, na 340 km prosta wychodzi w ścianę od strony planety (1540² · 8 r)
    const s = 2.4e7, r = P.r; for (const [d, widac] of [[2e5, true], [3.4e5, false]]) assert.equal(P.wolne([s, 0, -560], [s + d, 0, -560], 200) === 1, widac, `${d / 1000} km, strzałka ${(d * d / 8 / r).toFixed(0)} m`);
    const tm = V.id('TN-M1'); assert.ok(tm.zDna < .5 && tm.ranga === 'tlo', 'dworzec w głębi miasta zasłania zabudowa');
  }
});

test('Pod czym się przelatuje: strop zmierzony, a nie wpisany', () => {
  for (const planeta of ['ziemia', 'p21']) {
  const { V } = ring({ planeta }), s = (id) => V.id(id).strop;
  assert.ok(s('BRAMA') >= 1450 && s('BRAMA') <= 1650, `Brama ${s('BRAMA')}`);                  // wymiary czoła: wolny prześwit do 1600 m
  assert.ok(s('R01-tunel') >= 1300 && s('R01-tunel') <= 1560, `tunel ${s('R01-tunel')}`); assert.ok(s('hala-C') >= 1100 && s('hala-C') <= 1560, `hala ${s('hala-C')}`);
  // Koło stoi obok kanału, nad kanałem nic z Korony, dworca ani Palma Nova nie wisi
  for (const id of ['KOLO', ...(planeta === 'p21' ? ['KORONA-0'] : []), 'TN-C', 'PN', 'WACHLARZ']) { const m = V.id(id); assert.equal(m.strop, null); assert.ok(V.przeswit.oka(m.luk, 0, 900) > 300, id); }
  }
});

test('Okna patrzenia: długie na co najmniej 4 s lotu, przed miejscem, najlepsze ujęcie w środku', () => {
  for (const planeta of ['ziemia', 'p21', 'mala']) for (const m of ring({ planeta }).V.miejsca) {
    const { od, do: koniec } = m.okno; assert.ok(od - koniec >= 2799, `${m.id} okno ${od}–${koniec}`); assert.ok(m.tor || od < 60000, `${m.id} od ${od}`);
    assert.ok(m.naj.od <= od + 1 && m.naj.od >= koniec - 1, `${m.id} ujęcie ${m.naj.od}`); assert.ok(m.naj.kat <= 62); assert.ok(m.widok > 0 && m.widokWstecz > 0 && Math.max(m.widok, m.widokWstecz) >= .98);
    assert.ok(m.dl > 0 && m.sz > 0 && m.wys > 0 && m.waga > 0 && m.waga <= 1 && ['perla', 'warto', 'tlo'].includes(m.ranga) && m.z1 > m.z0);
  }
  // „Wachlarz” i Koło patrzą na nadlatującego z rampy, a nie na lecącego z powrotem
  const { V } = ring(); assert.ok(V.id('WACHLARZ').widokWstecz < .7 && V.id('ZAGIEL').widokWstecz < .7); assert.equal(V.id('KOLO').ranga, 'perla'); assert.equal(V.miejsca.find((m) => m.rodzaj === 'palac').ranga, 'tlo');
});

test('Najbliższe miejsca: to samo co przegląd całego ringu, także przez szew kąta', () => {
  const { V } = ring(), wy = nowyWynik(), r = los(7), O = V.obwod, dl = (m, l, b, z) => { let d = Math.abs(m.luk - l); d = Math.min(d, O - d); return Math.hypot(Math.max(0, d - m.dl / 2), Math.max(0, Math.abs(b - m.bok) - m.sz / 2), Math.max(0, Math.abs(z - m.z) - m.wys / 2)); };
  for (let i = 0; i < 400; i++) {
    const l = i < 60 ? O / 2 + (r() - .5) * 60000 : i < 160 ? 1.9e6 + r() * 5e4 : (r() - .5) * O * 1.5, b = (r() - .5) * 8000, z = (r() - .3) * 3000, L = l - O * Math.round(l / O);
    V.najblizsze(l, b, z, wy); const wzor = V.miejsca.filter((m) => { const d = Math.abs(m.luk - L); return Math.min(d, O - d) <= 60000; }).map((m) => [dl(m, L, b, z), m.nr]).sort((a, c) => a[0] - c[0]).slice(0, 12);
    assert.equal(wy.ile, Math.min(12, wzor.length)); for (let k = 0; k < wy.ile; k++) assert.ok(Math.abs(wy.odl[k] - wzor[k][0]) < 1e-6 && Math.abs(dl(V.miejsca[wy.nr[k]], L, b, z) - wy.odl[k]) < 1e-6);
  }
  // szew: ten sam okręt opisany dwoma łukami
  const a = nowyWynik(), c = nowyWynik(); V.najblizsze(O / 2 - 5, 0, 0, a); V.najblizsze(-O / 2 - 5, 0, 0, c); assert.ok(a.ile > 0); assert.deepEqual([...a.nr], [...c.nr]);
});

for (const planeta of ['ziemia', 'p21']) test(`Lot kanałem (${planeta}): wagi miejsc rosną i gasną płynnie, w porcie i w Palma Nova zawsze jest na co patrzeć`, () => {
  const { V, o } = ring({ planeta }), wy = nowyWynik(), s0 = o.miastoB.uklad.s0, KROK = 700 / 60, byly = new Map(), jest = new Map();
  for (const [od, doKonca, zwrot] of [[s0 - 9000, s0 + 38000, 1], [s0 + 40000, s0 - 9000, -1], [-40000, 90000, 1], [V.obwod / 2 - 60000, V.obwod / 2 + 60000, 1]]) {
    let pusto = 0, dl = 0, najwieksza = 0, pelno = false; const widziane = new Set(); byly.clear();
    for (let s = od; (doKonca - s) * zwrot > 0; s += zwrot * KROK) {
      V.wOknie(s, zwrot, wy); jest.clear(); let kolej = true; for (let k = 0; k < wy.ile; k++) { jest.set(wy.nr[k], wy.waga[k]); widziane.add(wy.nr[k]); if ((k && wy.waga[k] > wy.waga[k - 1]) || V.miejsca[wy.nr[k]].tor) kolej = false; }
      assert.ok(kolej, 'malejąco i bez miejsc toru'); if (dl && !pelno && wy.ile < 12) for (const i of new Set([...jest.keys(), ...byly.keys()])) { const skok = Math.abs((jest.get(i) ?? 0) - (byly.get(i) ?? 0)); if (skok > .02) assert.fail(`${V.miejsca[i].id} skacze o ${skok.toFixed(3)}`); }
      byly.clear(); for (const [i, v] of jest) byly.set(i, v); pelno = wy.ile === 12; dl++; if (!wy.ile || wy.waga[0] < .2) pusto++; najwieksza = Math.max(najwieksza, wy.waga[0]);
      if (zwrot > 0 && s > s0 && s < s0 + 25000) assert.ok(wy.ile >= 2, `pusto przy x ${(s - s0).toFixed(0)}`);
    }
    // Po drugiej stronie ringu są tylko bramy, pałace i ściany miasta: kadr ma tam na co zerknąć, ale nic, po co warto się długo obracać.
    // Nad Ziemią nie ma tam nawet miasta: zostają same bramy, a między nimi kadr patrzy przed dziób.
    const daleko = od > 1e7, pustka = daleko && planeta === 'ziemia'; if (pustka) for (const i of widziane) assert.equal(V.miejsca[i].rodzaj, 'bramaG', V.miejsca[i].id);
    assert.ok(najwieksza > (daleko ? .3 : .6) && pusto / dl < (pustka ? .75 : .4), `od ${od}: największa waga ${najwieksza}, pusto ${pusto} z ${dl}`);
  }
  // na torze te same pytania dają tylko miejsca przy torze
  V.wOknie(V.id('KLIF').luk - 60000, 1, wy, true); assert.ok(wy.ile > 0 && V.miejsca[wy.nr[0]].id === 'KLIF');
  // długa budowla: cel sunie przed dziobem i nie wychodzi poza nią
  const c = new Float64Array(3), t = V.id('TN-C'); let bylo = t.luk - t.dl / 2; for (let s = t.luk - 12000; s < t.luk + 9000; s += 100) { V.cel(t.nr, s, 1, c); assert.ok(c[0] >= bylo - 1e-6 && c[0] - bylo < 101 && Math.abs(c[0] - t.luk) <= t.dl / 2 + 1); bylo = c[0]; }
  V.cel(V.id('KOLO').nr, s0, 1, c); assert.deepEqual([...c], [V.id('KOLO').luk, V.id('KOLO').bok, V.id('KOLO').z]);
});

test('Odcinki pokrywają cały ring bez dziur, a nazwa zgadza się z miejscem', () => {
  for (const opcje of [{}, { planeta: 'p21', tor: false, rozjazdy: false }, { miasto: false, dworce: false }, { planeta: 'mala', tor: false, miasto: false, dworce: false, rozjazdy: false }]) {
    const { V, o } = ring(opcje), O = V.odcinki; assert.equal(O[0].od, 0); assert.ok(Math.abs(O.at(-1).do - V.obwod) < 1e-6);
    O.forEach((q, i) => { assert.ok(q.do > q.od && CHARAKTERY[q.rodzaj] && (!i || (q.od === O[i - 1].do && q.rodzaj !== O[i - 1].rodzaj))); assert.equal(V.odcinek((q.od + q.do) / 2), i); assert.equal(V.odcinek((q.od + q.do) / 2 - V.obwod), i); });
    const gdzie = (l) => O[V.odcinek(l)].rodzaj; assert.equal(gdzie(12000), 'tunel'); assert.equal(gdzie(V.id('hala-C').luk), 'hala'); assert.equal(gdzie(3000), 'stocznia');
    if (o && opcje.dworce !== false) assert.equal(gdzie(148 * o.krok), 'dworzec'); if (o?.przerwa) { assert.equal(gdzie(300 * o.krok), 'struna'); assert.equal(gdzie(450 * o.krok), 'akcelerator'); assert.equal(gdzie(159 * o.krok), 'wyrzutnia'); }
    if (o?.miastoB) { const s = o.miastoB.uklad.s0; assert.equal(gdzie(s + 9900), 'zapadlisko'); assert.equal(gdzie(s + 2000), 'laguna'); assert.equal(gdzie(s + 16000), 'palma'); assert.equal(gdzie(s + 30000), 'brzeg'); }
    if (o) { const u = rozwiniecie21(o); for (const q of O) if (q.rodzaj === 'taras') assert.ok(zgiecie21(u, (q.od + q.do) / 2) > .55); }
  }
  // otwarcia widoku przed dziobem, w obie strony i przez szew
  const { V, o } = ring(), id = (l, z) => V.otwarcia[V.otwarcie(l, z)].id, s0 = o.miastoB.uklad.s0; assert.equal(id(11000, 1), 'TUNEL-R01'); assert.equal(id(11000, -1), 'TUNEL-R01'); assert.equal(id(50000, 1), 'HALA-C'); assert.equal(id(s0 - 3000, 1), 'LAGUNA'); assert.equal(id(s0 - 8000, 1), 'RAMPA'); assert.equal(id(-20000, 1), 'TUNEL-R01'); assert.equal(id(V.obwod - 20000, 1), 'TUNEL-R01');
});

// ── Prześwit oka ──
const loader = new GLTFLoader(), scena = async (n) => { const b = readFileSync(new URL('../assets/' + n, import.meta.url)); return (await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')).scene; };
function trojkaty(m, zmien, wy) { const p = m.geometry.attributes.position, ix = m.geometry.index, q = [0, 0, 0]; for (let i = 0; i < ix.count; i++) { const j = ix.getX(i); q[0] = p.getX(j) * 1000; q[1] = p.getY(j) * 1000; q[2] = p.getZ(j) * 1000; zmien(q); wy.push(q[0], q[1], q[2]); } }
const T_ = new Triangle(), c_ = new Vector3(), p_ = new Vector3();
/** Prawdziwa odległość od trójkątów, najwyżej PRZESWIT_MAX. */
function doTrojkatow(T, x, y, z) {
  let n = PRZESWIT_MAX; p_.set(x, y, z); const { min, max } = Math;
  for (let i = 0; i < T.length; i += 9) {
    if (min(T[i], T[i + 3], T[i + 6]) > x + n || max(T[i], T[i + 3], T[i + 6]) < x - n || min(T[i + 1], T[i + 4], T[i + 7]) > y + n || max(T[i + 1], T[i + 4], T[i + 7]) < y - n || min(T[i + 2], T[i + 5], T[i + 8]) > z + n || max(T[i + 2], T[i + 5], T[i + 8]) < z - n) continue;
    T_.a.set(T[i], T[i + 1], T[i + 2]); T_.b.set(T[i + 3], T[i + 4], T[i + 5]); T_.c.set(T[i + 6], T[i + 7], T[i + 8]); T_.closestPointToPoint(p_, c_); n = min(n, c_.distanceTo(p_));
  }
  return n;
}
/** `n` losowych miejsc: prześwit nigdy nie obiecuje więcej, niż jest (`zapas` m), i zwykle zaniża najwyżej o oczko. */
function porownaj(P, T, L, [x0, x1, y0, y1, z0, z1], n, opis, mediana = 90, zapas = 30) {
  const r = los(3), F = Float64Array.from(T), brak = []; let wolnych = 0;
  for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), z = z0 + r() * (z1 - z0), d = P.oka(L + x, y, z); if (d <= 0) continue; const e = doTrojkatow(F, x, y, z); wolnych++; brak.push(e - d); assert.ok(d <= e + zapas, `${opis}: przy ${[x, y, z].map(Math.round)} obiecuje ${d.toFixed(0)} m, jest ${e.toFixed(0)}`); }
  brak.sort((a, b) => a - b); assert.ok(wolnych > n * .6, `${opis}: wolnych ${wolnych} z ${n}`); assert.ok(brak[brak.length >> 1] < mediana, `${opis}: zaniża o ${brak[brak.length >> 1].toFixed(0)}`);
}

test('Prześwit wobec prawdziwych trójkątów: kanał z lewym pokładem, stacja PORT i zjazd, brama G, tunel i doki R01, huta', async () => {
  const { P, o, u } = ring(), lewa = lewaOrbity21(o), port = lewa.odcinki.find((q) => q.stacja), R = await scena('terra-nova/orbita-21.glb'), g = (n) => R.getObjectByName(n), k = o.krok, dodaj = (T, n, dx, obrot = 1) => trojkaty(g(n), (q) => { q[0] = q[0] * obrot + dx; q[1] *= obrot; }, T);
  // lewa strona z tych samych modeli i tego samego układu co obraz: dok, wolny pokład, hala stacji PORT i zjazd kolei
  for (const [co, i] of [['dok', 60], ['drugie miejsce', 63], ['stacja PORT', Math.floor((port.hala[0] + 200) / k)], ['zjazd', Math.floor(port.portal[0] / k)]]) {
    const T = []; for (const q of await otoczenie({ o, uklad: u, L: lewa }, i - 1, i + 2)) for (const v of q.t) T.push(v);
    porownaj(P, T, 0, [i * k, (i + 1) * k, -1500, 5600, -600, 1500], 120, `${co}, przęsło ${i}`);
  }
  const G = []; for (const n of ['Portal', 'Odprawa', 'Przelot']) dodaj(G, n, 0); porownaj(P, G, lukBramy21(o, 1), [-1900, 1900, 1500, 14900, -580, 1400], 80, 'brama G');
  const S = await scena('porty-c.glb'), Rw = Math.hypot(43752 + 5300, (8 * 1698 + 620) / 2), pr = (q) => { q[1] += 2060; }, luk = (q) => { const y = q[1] + Rw + 2060, d = Math.hypot(q[0], y); q[0] = Math.atan2(q[0], y) * Rw; q[1] = d - Rw; }, D01 = [];
  trojkaty(S.getObjectByName('R01'), pr, D01); trojkaty(S.getObjectByName('R01-Arc'), luk, D01); trojkaty(S.getObjectByName('R01-Tunel'), luk, D01); porownaj(P, D01, 0, [-9000, 15000, -1500, 1500, -600, 1500], 60, 'R01 kanał i tunel'); porownaj(P, D01, 0, [-9000, 9000, 1500, 8000, 200, 2500], 40, 'R01 doki');
  const H = []; trojkaty(S.getObjectByName('H02'), pr, H); porownaj(P, H, o.porty.H02, [-7000, 7000, -1500, 6000, -300, 2500], 40, 'H02');
});

/** Domy planu, na każdej planecie w okresach przy `luki`: pełno w środku domu, wolno tuż nad dachem. Zwraca, ile ich sprawdził. */
function domyWKadrze({ P, o }, luki) {
  const u = rozwiniecie21(o), b0 = readFileSync(new URL('../assets/terra-nova/miasto-21.bin', import.meta.url)), b = b0[0] === 0x1f ? gunzipSync(b0) : b0, n = b.readUInt32LE(12), d = new Float32Array(b.buffer.slice(b.byteOffset + 32, b.byteOffset + 32 + n * 32)), r = los(11), q = {};
  let sprawdzone = 0;
  for (const s0 of luki) {
    const k = Math.floor(s0 / u.okres);
    for (let i = 0; i < 400; i++) {
      const j = 8 * Math.floor(r() * d.length / 8); if (d[j + 3] < 0 || d[j + 1] > 17500) continue; const s = k * u.okres + d[j] * u.skala, f = zgiecie21(u, s); if (wPorcie21(o, s, d[j + 1], 100)) continue;
      przekrojMiasta21(q, f, d[j + 1], d[j + 6] * .5); assert.ok(P.oka(s, q.y, q.z) <= 1, `dom ${j / 8} (t ${d[j + 1].toFixed(0)}, zgięcie ${f.toFixed(2)}) ma w środku prześwit ${P.oka(s, q.y, q.z).toFixed(0)}`);
      przekrojMiasta21(q, f, d[j + 1], d[j + 6] + 60); assert.ok(P.oka(s, q.y, q.z) <= 70, `nad dachem ${P.oka(s, q.y, q.z).toFixed(0)}`); sprawdzone++;
    }
  }
  return sprawdzone;
}
test('Prześwit nad miastem: domy z planu na płaskim tarasie, na zagięciu i pod nawisem', () => {
  const R = ring({ planeta: 'p21' }), { P, o } = R, u = rozwiniecie21(o), sprawdzone = domyWKadrze(R, [22 * u.zespol + 73000, 14 * u.zespol, 14 * u.zespol + 17000]); assert.ok(sprawdzone > 600, `${sprawdzone} domów`);
  // pod nawisem Korony i nad dachem miasta
  const kr = krawedzTarasu21(u, 14 * u.zespol, {}), s = 14 * u.zespol, y = (kr.przod + kr.y) / 2; assert.ok(P.oka(s, y, kr.dach - 300) < 0, 'w stropie'); assert.ok(P.oka(s, y, kr.z - 700) > 300 && P.oka(s, y, kr.dach + 1500) > 500);
  assert.ok(P.oka(s, kr.y - 300, 4000) < 0, 'w ścianie miasta'); assert.ok(P.oka(s, -5000, PLAN_TN.poziom - 100) < 0, 'pod gruntem'); assert.ok(P.oka(s, 0, -3000) < 0 && P.oka(s, 0, -9000) > 500, 'w dnie kanału i pod ringiem');
});

test('Prześwit nad wyspami Ziemi: domy, płyta z krawędzią, kadłub pod nią, a za krawędzią, nad miastem i między wyspami wolno', () => {
  const R = ring(), { P, o } = R, r = los(17), B = PLAN_TN.brzeg, Z = PLAN_TN.poziom, sprawdzone = domyWKadrze(R, [-35000, 1000, 40000, 145000, 240000, 262000]); assert.ok(sprawdzone > 500, `${sprawdzone} domów`);
  let krawedzi = 0, luk = 0;
  for (let i = 0; i < 3000; i++) {
    const s = Math.round((-58000 + r() * 350000) / o.krok * 16) * o.krok / 16, g = glebiaPlyty21(o, s);      // na wierszach siatki płyty, między nimi krawędź biegnie po prostej
    if (g === 0) { if (Math.max(glebiaPlyty21(o, s - 900), glebiaPlyty21(o, s + 900)) > 0) continue; luk++; assert.equal(P.oka(s, B - 3000 - r() * 12000, 200), PRZESWIT_MAX, `między wyspami przy ${s.toFixed(0)}`); assert.ok(P.oka(s, B - 2500, -1200) < 0, 'pod pokładem między wyspami jest kadłub'); continue; }
    if (g < 5000) continue; krawedzi++;
    assert.ok(P.oka(s, B - g + 60, Z - 100) < 0 && P.oka(s, B - g - 90, Z - 100) > 0, `krawędź płyty przy ${s.toFixed(0)}`); assert.ok(P.oka(s, B - g - 90, Z - 100) <= 90.1);
    assert.ok(P.oka(s, B - g + 60, -2000) < 0, 'pod płytą jest kadłub'); assert.ok(P.oka(s, B - g / 2 - 2000, 1600) === PRZESWIT_MAX, 'nad miastem nie ma nawisu');
  }
  assert.ok(krawedzi > 800 && luk > 150, `${krawedzi} ${luk}`);
});

test('Prześwit w Palma Nova: grunt, woda, mury Zapadliska i budowle', () => {
  for (const planeta of ['ziemia', 'p21']) {
    const { P, o } = ring({ planeta }), U = o.miastoB.uklad, Z = U.dane.zapadlisko, r = los(5), oka = (x, g, h) => P.oka(U.droga(x), PLAN_TN.brzeg - g, PLAN_TN.poziom + h);
    for (let i = 0; i < 600; i++) { const x = -500 + r() * 37000, g = 100 + r() * 7000, h = U.woda.grunt(x, g); if (!U.woda.wObszarze(x, g)) continue; assert.ok(oka(x, g, h + 150) <= 185, `nad gruntem ${x.toFixed(0)}, ${g.toFixed(0)}`); if (U.promienZapadu(x, g) > 1.05) assert.ok(oka(x, g, h - 60) <= 0, 'pod gruntem'); }
    for (const [q, h] of [[.3, -2000], [.6, -1500], [.75, -900]]) { const g = Z.g + 200, x = Z.x + q * Z.a; assert.ok(oka(x, g, h) >= 0, `w Zapadlisku ${q}`); }
    assert.ok(oka(Z.x + .9 * Z.a, Z.g + 200, -1500) < 0, 'w murze Zapadliska'); assert.ok(oka(Z.x, Z.g + 600, 700) > 200 && oka(Z.x, -1500, -300) > 300, 'ujście jest otwarte od kanału');
    assert.ok(oka(-4000, 3000, 600) > 0 && P.oka(U.droga(3000), 0, 300) > 700);
  }
});

test('Dzisiejsza kamera ringu nigdzie nie stoi w murze', () => {
  for (const planeta of ['ziemia', 'mala']) {
    const { u, P, o } = ring(planeta === 'mala' ? { planeta, tor: false, miasto: false, dworce: false, rozjazdy: false } : { planeta }), S = u.srodekRingu; if (o) zPodejsciamiMiasta({ opcje: [] }, u);
    for (const [id, dl] of [['TUNEL', 19000], ['C01', 17000], ['C03', 17000], ['SLUZA', 9000], ['BRAMA', 17000], ['MAGISTRALA', 20000], ['PALMA', 30000], ['R01', 13000], ['H02', 13000], ['P04', 13000]]) for (const zoom of [0, 1e5]) {
      const p = u.punkty.podejscia[id]; if (!p) continue; const k = utworzKamere(), U = { X: p.x, Y: p.y }, poLuku = o && ['TUNEL', 'MAGISTRALA', 'PALMA'].includes(id); k.ring = utworzKadrRingu(u);
      modulStoczni.podejscie.call({ uklad: u }, { kam: k, u: U, przelaczniki: { wartosc: () => id }, F: { ustawGracza() {} } }); const we = { u: U, dt: 1 / 30, poza: [0, 0, p.z], v: [0, 0], R: new Float64Array(9) }, a0 = Math.atan2(p.y - S.y, p.x - S.x), r = Math.hypot(p.x - S.x, p.y - S.y);
      for (let i = 0; i * 700 / 30 < dl; i++) {
        if (i === 1 && zoom) kolko(k, zoom); const d = i * 700 / 30, a = a0 - d / r, kurs = p.kurs - (poLuku ? d / r : 0), x = poLuku ? S.x + r * Math.cos(a) : p.x + d * Math.cos(p.kurs), y = poLuku ? S.y + r * Math.sin(a) : p.y + d * Math.sin(p.kurs);
        we.R[0] = Math.cos(kurs); we.R[3] = Math.sin(kurs); we.poza[0] = x - U.X; we.poza[1] = y - U.Y; const e = krokKamery(k, we).position; if (i < 30) continue;
        const dx = e.x - S.x, dy = e.y - S.y, v = P.oka((P.kat - Math.atan2(dy, dx)) * P.r, Math.sqrt(dx * dx + dy * dy) - P.r, e.z); assert.ok(v > 100, `${planeta} ${id} po ${d.toFixed(0)} m: ${v.toFixed(0)}`);
      }
    }
  }
});

test('Tor: wzdłuż osi zawsze wolna skrajnia, a obok niej nie', () => {
  for (const planeta of ['ziemia', 'p21']) {
    const { P, u } = ring({ planeta }), T = P.trasa, w = {}, S = u.srodekRingu; assert.ok(T);
    for (let s = T.sStart; s < T.sKorony + 9000; s += 1777) { T.os(s, w); const d = P.oka(s, 0, w.z + 100); assert.ok(d >= 440, `oś toru, przęsło ${T.przeslo(s)}: ${d.toFixed(0)}`); }
    assert.ok(P.oka(5e5, 1500, -3600) <= 0 && P.oka(5e5, 0, -2200) < P.oka(5e5, 0, -500) + 1); const p = punktOrbity21(S, T.o, T.sA, 0, 0); assert.ok(Number.isFinite(p.x));
  }
});

test('Prześwit zmienia się gładko: najwyżej o tyle, o ile przesunie się oko', () => {
  const { P, o } = ring(), r = los(9), s0 = o.miastoB.uklad.s0;
  for (const [a, b] of [[-3e4, 6e4], [s0 - 2000, s0 + 30000], [2.7e5, 3.0e5]]) for (let i = 0; i < 400; i++) {
    const l = a + r() * (b - a), y = (r() - .5) * 2600, z = 100 + r() * 1200; let bylo = P.oka(l, y, z);
    for (let k = 1; k < 40; k++) { const d = P.oka(l + k * 12, y, z); if (d > 0 && bylo > 0) assert.ok(Math.abs(d - bylo) < 25, `skok ${(d - bylo).toFixed(0)} m przy ${(l + k * 12).toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)}`); bylo = d; }
  }
});

test('Zapytania w klatce nie tworzą obiektów: razem poniżej 100 B, same liczby argumentów', async () => {
  const { V, P, o } = ring(), wy = nowyWynik(), s0 = o.miastoB.uklad.s0, L = new Float64Array(64), Y = new Float64Array(64), c = new Float64Array(3); for (let i = 0; i < 64; i++) { L[i] = s0 - 2000 + i * 600.5; Y[i] = -1400 + i * 40.25; }
  const N = 2000, pytaj = (i) => { const k = i & 63; P.T[0] = L[k]; P.T[1] = Y[k]; P.T[2] = 700.5; P.licz(); V.najblizsze(L[k], Y[k], 100.5, wy); V.wOknie(L[k], 1, wy); if (wy.ile) V.cel(wy.nr[0], L[k], 1, c); V.odcinek(L[k]); V.otwarcie(L[k], 1); };
  for (let i = 0; i < 20000; i++) pytaj(i);
  // liczba podana funkcji i ułamek z niej wychodzący to w V8 kilkanaście bajtów na stercie; żaden obiekt ani tablica nie powstaje
  const naKlatke = await untilSteady(() => allocatedBytes(pytaj, N) / N, (v) => v < 100, { warm: () => { for (let i = 0; i < 5000; i++) pytaj(i); } }); assert.ok(naKlatke < 100, `${naKlatke.toFixed(0)} B na klatkę`);
});
test('Koszt: 40 pytań o prześwit i spis w klatce poniżej 0,1 ms', WYDAJNOSC, () => {
  const { V, P, o } = ring(), wy = nowyWynik(), s0 = o.miastoB.uklad.s0; const klatka = (i) => { const l = s0 + (i % 3000) * 12; for (let k = 0; k < 40; k++) { P.T[0] = l + k * 80; P.T[1] = -1300 + k * 65; P.T[2] = 200 + k * 25; P.licz(); } V.najblizsze(l, 0, 0, wy); V.wOknie(l, 1, wy); };
  for (let i = 0; i < 3000; i++) klatka(i); let naj = Infinity; for (let q = 0; q < 8; q++) { const t = performance.now(); for (let i = 0; i < 500; i++) klatka(i); naj = Math.min(naj, (performance.now() - t) / 500); } assert.ok(naj < .1, `${naj.toFixed(3)} ms`);
});
assert.ok(WLOT_21.gora === 1110);

test('Nowy brzeg: kamera nie wejdzie w basztę, kulę ani w skos, a nad wyciętym pokładem ma wolne', async () => {
  const { RODZAJ_KANALU, utworzKanal21 } = await import('../src/game/ringStocznia/bryly21/kanal21.js'), { odczytajDrzewa } = await import('../src/game/ringStocznia/bryly21/drzewo21.js'), { wiezeOrbity21 } = await import('../src/game/ringStocznia/wieze21.js');
  const F = odczytajDrzewa(new Uint8Array(gunzipSync(readFileSync('assets/terra-nova/bryly21/kanal21.bin'))));
  for (const planeta of ['ziemia', 'p21']) {
    const { V, P, o } = ring({ planeta }), K = o.krok, W = wiezeOrbity21(o), out = { n: [0, 0, 0], rodzaj: 0 }, liczySie = new Set([RODZAJ_KANALU.kadlub, RODZAJ_KANALU.mur, RODZAJ_KANALU.wiezaObrony]), pole = utworzKanal21({ orbita: o, bryly: F, dworce: true }), r = los(23); let blisko = 0, najgorzej = 0, gdzie = '';
    // przy każdej wieży i na każdym skosie: prześwit nigdy nie jest większy niż odległość do prawdziwego pola ścian (wypiek zaniża dalekie odległości do 0,78)
    const sprawdz = (l, y, z) => { const a = P.oka(l, y, z), d = pole.odstep(l, y, z, out); if (d < 390 && liczySie.has(out.rodzaj)) { blisko++; const e = a - (d > 0 ? d / .78 : d); if (a > 0 && e > najgorzej) { najgorzej = e; gdzie = `(${l.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)}): kamera ${a.toFixed(0)}, ściana ${d.toFixed(0)}`; } } };
    for (const w of W.wieze) if (w.rodzaj !== 'molo') for (let i = 0; i < 60; i++) sprawdz(w.s + 3200 * r() - 1600, w.bok + 3000 * r() - 1000, 900 - 2600 * r());
    for (const x of [-27.7, 5.3, 43.8, 46.4, 59.9, 71.5, 80.7, 110.6, 135.4]) for (let i = 0; i < 200; i++) sprawdz((x + r() - .5) * K, 5300 + 7000 * r(), 700 - 3200 * r());
    assert.ok(blisko > 1500 && najgorzej < 30, `${planeta}: ${gdzie}`);
    // w środku baszty i kuli jest pełno, nad kulą na murze przelot jest wolny, a w wyciętym miejscu wolno nawet pod dawnym pokładem
    const m = W.wieze.find((w) => w.id === 'M65'), g = W.wieze.find((w) => w.id === 'R72'); for (const w of [m, g]) { assert.ok(P.oka(w.s, w.bok, -1500) < 0 && P.oka(w.s, w.bok, W.kule[w.kule[0]].z) < 0); } assert.ok(P.oka(m.s, m.bok, 400) > 500 && P.oka(65.5 * K, 9000, -1500) === PRZESWIT_MAX && P.oka(20000 + 2 * K, 9000, -1500) < 0);
    // stacja PORT i jej zjazd widać dalej, a wieże w spisie to tylko te, które widać z kanału
    const N = V.miejsca.filter((q) => q.rodzaj === 'wiezaRogu'); assert.ok(N.length >= 12 && N.every((q) => q.widac >= .5 && q.strona === 1 && q.ranga === 'tlo')); assert.ok(V.id('WIEZA-R72') && V.id('WIEZA-R59'));
  }
});
