// Stacje na lewym pokładzie, PORT i M1…M5: droga okrętu z kanału na platformę i z powrotem (`naped/dokowaniePokladu.js`) wobec tego, co stoi dookoła, szlaki statków między bramami G
// i skrajnia całej drogi. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 7.1 i 16. Cała jazda w scenie fizyki: `tor21PortScena.test.mjs`.
//
// W zwykłym zestawie przeszkody to pudła z wymiarów umowy. Z HULLFALL_TESTY_DLUGIE=1 te same przebiegi idą po prawdziwych trójkątach ringu i nowych modeli pokładu (ok. 80 s).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULY_LEWA } from '../src/game/ringStocznia/lewa21.js';
import { SZLAKI_BRAM_21, lukBramy21, najblizszaBrama21, odcinekBram21, pozycjaKursu21, pozycjaNaWlocie21 } from '../src/game/ringStocznia/bramy21.js';
import { DROGA_NA_POKLAD, lotNaPoklad, odlotZPokladu, zejscieNaPoklad } from '../src/okrety-szkielet/naped/dokowaniePokladu.js';
import { DOKOWANIE } from '../src/okrety-szkielet/naped/dokowanieToru.js';
import { OS, nowyRuch } from '../src/okrety-szkielet/naped/ruchOsi.js';
import { utworzStacje } from '../src/okrety-szkielet/naped/stacjeToru.js';
import { DLUGI, TESTY_DLUGIE } from './helpers/dlugie.mjs';
import { KADLUBY } from './helpers/scenaToru.mjs';
import { czescToru, otoczenie, pudlo, ringZKoleja, siatkaPrzeszkod, wSkrajni } from './helpers/skrajniaRingu21.mjs';

const DEG = Math.PI / 180, DT = 1 / 60, ZIEMIA = ringZKoleja('Ziemia'), STACJE = utworzStacje(ZIEMIA.T, { pol: 925, pod: 0 }).filter((q) => q.rodzaj === 'poklad');
const czekanie = (h) => h.nad + (h.nad < -100 ? DOKOWANIE.nadMaly : DOKOWANIE.nad);

/** Skąd gracz wzywa platformę: droga względem miejsca, bok (±1 — burtą 55 m od ściany kanału), wysokość, kurs [°]. */
const SKAD = [
  { co: 'tuż po wlocie bramą, dziobem ku miastu', s: -3890, y: 0, z: 0, psi: -90 }, { co: 'po skręcie ku stacji', s: -3890, y: 0, z: 0, psi: 0 }, { co: 'z krańca zasięgu', s: -5800, y: 0, z: 0, psi: 0 }, { co: 'naprzeciw miejsca', s: 0, y: 0, z: 0, psi: 0 },
  { co: 'nisko przy ścianie miasta', s: 500, y: -1, z: -1450, psi: 0 }, { co: 'nisko przy ścianie stacji', s: -1500, y: 1, z: -1200, psi: 0 }, { co: 'za stacją, tyłem', s: 4000, y: 300, z: 100, psi: 180 }, { co: 'wysoko nad kanałem', s: 1500, y: -500, z: 1400, psi: 30 },
  { co: 'nisko, tyłem, przy ścianie miasta', s: 1500, y: -1, z: -1400, psi: 180 }
];
/** Miejsce okrętu `h` względem stacji. Burta przy ścianie: 55 m od najwęższego miejsca na tej wysokości (`DROGA_NA_POKLAD` zostawia 50). */
function ustaw(h, w, slot, v) {
  const p = nowyRuch(), psi = w.psi * DEG, wasko = w.z + h.z0 < DROGA_NA_POKLAD.wasko ? 1101 : 1202, zajmuje = h.dlg * Math.abs(Math.sin(psi)) + h.pol * Math.abs(Math.cos(psi));
  // przez bramę wlatuje się w poprzek kanału najwyżej 150 m/s: szybciej uderza się w miasto bez niczyjej pomocy
  p[OS.s] = slot + w.s; p[OS.y] = Math.abs(w.y) === 1 ? w.y * (wasko - 55 - zajmuje) : w.y; p[OS.z] = w.z; p[OS.psi] = psi; p[OS.vs] = v * Math.cos(psi); p[OS.vy] = v * Math.sin(psi) * (Math.abs(w.psi) === 90 ? .3 : 1); return p;
}

/**
 * Dokowanie `h` na stacji `S` z miejsca `w` i rezygnacja z każdej fazy. `siatka` mówi, czego dotyka kadłub z zapasem 50 m. → { t (na platformie), odlot (najdłuższa rezygnacja) }.
 */
function dokuj(S, h, w, v, siatka, { rezygnacje = false } = {}) {
  const s0 = S.s0, zc = czekanie(h), p = ustaw(h, w, S.slot, v), stany = [], q = nowyRuch(); let t = 0, odlot = 0;
  const wolno = (p, faza) => { const na = { s: p[OS.s] - s0, y: p[OS.y], z: p[OS.z], psi: p[OS.psi] }, n = siatka.dotyka(h, na, 49.5); assert.equal(n, '', `${S.id}, ${w.co}, ${v} m/s, ${faza}: ${n} bliżej niż 50 m, km ${(na.s / 1e3).toFixed(2)}, bok ${na.y.toFixed(0)}, z ${na.z.toFixed(0)}, kurs ${(na.psi / DEG).toFixed(0)}°`); };
  for (let i = 0; ; i++) { const nad = lotNaPoklad(p, S, h, zc, DT); t += DT; if (i % 9 === 0) wolno(p, 'w locie'); if (i % 60 === 30) stany.push(p.slice()); if (nad) break; assert.ok(t < 60, `${S.id}, ${w.co}, ${v} m/s: okręt nie dolatuje`); }
  const od = { z: p[OS.z], vz: p[OS.vz] }, C = DOKOWANIE.opada; for (let c = DT, i = 0; c < C; c += DT, i++) { zejscieNaPoklad(p, S, od, h.nad, c / C, c, DT); t += DT; if (i % 12 === 0) wolno(p, 'w zejściu'); if (i % 80 === 40) stany.push(p.slice()); }
  assert.ok(Math.abs(p[OS.s] - S.slot) < .1 && Math.abs(p[OS.y] - S.bok) < .1 && Math.abs(p[OS.z] - h.nad) < .5 && Math.abs(p[OS.psi]) < 1e-3, 'okręt leży na platformie'); p[OS.vz] = p[OS.vs] = p[OS.vy] = 0; stany.push(p.slice());
  if (rezygnacje) for (const z of stany) {
    q.set(z); const stop = q[OS.s] + q[OS.vs] * Math.abs(q[OS.vs]) / (1.3 * DOKOWANIE.aS), y0 = z[OS.y]; let r = 0;
    for (let i = 0; ; i++) { const juz = odlotZPokladu(q, S, h, zc, stop, DT); r += DT; if (i % 12 === 0) wolno(q, `rezygnacja z boku ${y0.toFixed(0)}`); if (juz) break; assert.ok(r < 25, `${S.id}, ${w.co}: rezygnacja nie oddaje sterów, bok ${q[OS.y].toFixed(0)}, z ${q[OS.z].toFixed(0)}`); }
    wolno(q, 'oddane stery'); odlot = Math.max(odlot, r); assert.ok(q[OS.y] < DROGA_NA_POKLAD.oddaje + 31 && Math.abs(q[OS.vz]) < 50 && q[OS.vy] < 12, 'stery wracają nad kanałem, bez ruchu ku pokładowi');
  }
  return { t, odlot };
}

/** Miejsca wsiadania do sprawdzenia: początek i koniec odcinka. Mniejsza platforma staje bliżej początku, tak samo jak w `wezwanie`. */
const miejsca = (S, h) => { const w = {}, q = S.dane; return [q.od, q.slot1].map((s) => S.s0 + ZIEMIA.L.wezwanie(s, h.polowa, w).slot).filter((s, i, a) => i === 0 || s !== a[0]); };

/** Pudła z umowy: ściany kanału z przewężeniem na dole, bryły bram i portów, doki, keja i wszystko, co stoi na pokładzie. */
function pudlaUmowy(S, slot) {
  const { o, L } = ZIEMIA, K = o.krok, a = slot - S.s0 - 9000, b = a + 18000, w = [];
  for (const zn of [-1, 1]) for (const [y, z0, z1] of [[1202, -1100, -672], [1101, -2600, -1100]]) w.push(pudlo(zn < 0 ? 'ściana miasta' : 'ściana kanału', a, b, Math.min(zn * y, zn * 1400), Math.max(zn * y, zn * 1400), z0, z1));
  for (let k = Math.floor(a / K); k * K < b; k++) L.moduly(k, (id, s, odm, zw, bok, dl) => { const m = MODULY_LEWA[id]; if (!m.z || m.zestaw === 'tor' && id !== 'winda-statkow' || id === 'skraj') return; if (/^keja/.test(id)) { w.push(pudlo(id, s - dl / 2, s + dl / 2, 1326, 1660, -900, -560), pudlo(id, s - dl / 2, s + dl / 2, 1660, 1950, -900, -700)); } else w.push(pudlo(id, s - dl / 2, s + dl / 2, m.bok[0] + bok, m.bok[1] + bok, m.z[0], m.z[1])); });
  for (const nr of [najblizszaBrama21(o, slot - S.s0) - 1, najblizszaBrama21(o, slot - S.s0), najblizszaBrama21(o, slot - S.s0) + 1]) { let s = lukBramy21(o, nr); s -= o.obwod * Math.round((s - (slot - S.s0)) / o.obwod); w.push(pudlo('brama G', s - 2829, s + 2829, 1500, 9000, -900, 1000)); }
  w.push(pudlo('R01', -9460, 9460, 1540, 9000, -900, 1200), pudlo('P04', o.porty.P04 - 7400, o.porty.P04 + 7390, 1540, 9000, -900, 1200));
  return siatkaPrzeszkod(w, { od: a, dok: b });
}

// AGENT: komplet (każda stacja, każda prędkość, każda faza rezygnacji) liczy się ok. 40 s, więc idzie z długimi. W zwykłym zestawie PORT ma wszystkie miejsca, a M1…M5 po trzy.
for (const S of STACJE) test(`${S.id}: cztery kadłuby z dziewięciu miejsc i z trzema prędkościami dokują 50 m od wszystkiego, także po rezygnacji w każdej fazie`, () => {
  const port = S.id === 'PORT', siatki = new Map();
  for (const [nazwa, h] of Object.entries(KADLUBY)) for (const slot of miejsca(S, h)) {
    S.slot = slot; const klucz = Math.round((slot - S.s0) / 2000), siatka = siatki.get(klucz) ?? pudlaUmowy(S, slot); siatki.set(klucz, siatka); assert.ok(siatka.ile > 500);
    for (const w of SKAD) for (const v of [0, 250, 500]) {
      if (!TESTY_DLUGIE && !(port ? v === 0 || w.psi === 0 && v === 500 : v === 0 && (w === SKAD[0] || w === SKAD[2] || w === SKAD[4]))) continue;
      const { t, odlot } = dokuj(S, h, w, v, siatka, { rezygnacje: TESTY_DLUGIE ? v !== 250 : port && v === 0 && w.y === 0 });
      assert.ok(t <= 32, `${S.id}, ${nazwa}, ${w.co}: na platformie po ${t.toFixed(1)} s`); if (w.s === 0) assert.ok(t <= 16, `${nazwa} naprzeciw: ${t.toFixed(1)} s`); assert.ok(odlot < 17, `rezygnacja ${odlot.toFixed(1)} s`);
    }
  }
});

test('z kanału, w którym okręt może stać: losowe miejsca i kursy nisko przy ścianach, bez jednego otarcia', () => {
  let r = 20261225; const los = () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r / 4294967296; }, S = STACJE[0]; S.slot = S.s0 + S.dane.slot0; const siatka = pudlaUmowy(S, S.slot); let ile = 0;
  for (let i = 0; i < (TESTY_DLUGIE ? 800 : 120); i++) {
    const [, h] = Object.entries(KADLUBY)[i % 4], w = { co: `los ${i}`, s: -5000 + 9500 * los(), y: 0, z: -1450 + 1900 * los(), psi: 360 * los() - 180 }, a = w.psi * DEG, zajmuje = h.dlg * Math.abs(Math.sin(a)) + h.pol * Math.abs(Math.cos(a)), sciana = w.z + h.z0 < DROGA_NA_POKLAD.wasko ? 1101 : 1202;
    w.y = (2 * los() - 1) * Math.max(0, sciana - 60 - zajmuje); const p = ustaw(h, w, S.slot, 0); if (siatka.dotyka(h, { s: p[OS.s] - S.s0, y: p[OS.y], z: p[OS.z], psi: p[OS.psi] }, 49.5)) continue; ile++; dokuj(S, h, w, 0, siatka);
  }
  assert.ok(ile > 80, `${ile} prób`);
});

test('żaden statek ze szlaków bram G nie przechodzi przez kadłub: ani w drodze na platformę, ani przy rezygnacji', () => {
  const { o } = ZIEMIA; let prob = 0, blisko = 1e9;
  for (const S of [STACJE[0], STACJE[2]]) { S.slot = S.s0 + S.dane.slot0; const slot = S.dane.slot0, n0 = najblizszaBrama21(o, slot), Q = [], w = {};
    for (let i = n0 - 1; i <= n0 + 2; i++) SZLAKI_BRAM_21.forEach((pas, linia) => { const q = odcinekBram21({}, o, i, pas); if (!(slot < q.b - 9000 || slot > q.a + 9000)) Q.push([q, pas, linia ? 32 : 160]); });
    const statki = (czas, p, h) => { for (const [q, pas, pol] of Q) for (let nr = Math.floor((-20000 - czas * pas.v) / pas.rozstaw), k = Math.ceil((q.l + 20000 - czas * pas.v) / pas.rozstaw); nr <= k; nr++) {
      pozycjaNaWlocie21(w, q, pozycjaKursu21(q, nr, czas)); const s = p[OS.s] - S.s0; if (Math.abs(w.s - s) > h.dlg + pol + 20) continue; const dy = Math.abs(w.bok - p[OS.y]) - h.pol - 30, dz = Math.max(w.z - 25 - p[OS.z] - h.z1, p[OS.z] + h.z0 - w.z - 25), odl = Math.max(dy, dz); if (odl < blisko) blisko = odl; assert.ok(odl > 0, `${S.id}: statek ze szlaku bram w kadłubie, bok ${p[OS.y].toFixed(0)}, z ${p[OS.z].toFixed(0)}`); } };
    for (const h of Object.values(KADLUBY)) for (let c = 0; c < (TESTY_DLUGIE ? 200 : 14); c++) {
      const zc = czekanie(h), p = ustaw(h, SKAD[c % 4], S.slot, 0); let czas = 1000 + c * 7.31, t = 0; prob++; const stop = 1 + c % 13;
      while (!lotNaPoklad(p, S, h, zc, DT) && t < 60) { t += DT; if (Math.round(t * 60) % 6 === 0) statki(czas + t, p, h); if (c % 3 === 0 && t > stop && p[OS.y] > 200) break; }
      if (c % 3 === 0) { const s1 = p[OS.s] + p[OS.vs] * Math.abs(p[OS.vs]) / (1.3 * DOKOWANIE.aS); for (let r = 0; r < 25; r += DT) { if (odlotZPokladu(p, S, h, zc, s1, DT)) break; if (Math.round(r * 60) % 6 === 0) statki(czas + t + r, p, h); } }
    } }
  assert.ok(prob > 100 && blisko < 300, `prób ${prob}, najbliżej ${blisko.toFixed(0)} m`);
});

test('na prawdziwych trójkątach ringu: dokowanie i rezygnacje w PORCIE i na obu końcach M1…M5', DLUGI, async () => {
  for (const S of STACJE) { const K = ZIEMIA.o.krok, q = S.dane;
    for (const h of Object.values(KADLUBY)) for (const slot of miejsca(S, h)) {
      const s = slot - S.s0, klucz = Math.round(s / 2000), od = s - 8500, dok = s + 8500, siatka = (S.siatki ??= new Map()).get(klucz) ?? siatkaPrzeszkod(await otoczenie(ZIEMIA, Math.floor(od / K), Math.ceil(dok / K)), { od, dok }); S.siatki.set(klucz, siatka); assert.ok(siatka.ile > 50000, `${siatka.ile}`); S.slot = slot;
      for (const w of SKAD) for (const v of [0, 250, 500]) dokuj(S, h, w, v, siatka, { rezygnacje: v === 0 });
    } S.siatki = null; assert.ok(q.slot1 >= q.slot0); }
});

/** Oś odcinka `q` jako funkcja drogi na ringu. */
const osi = (q) => { const w = {}; return (s) => { const u = q.zRingu(s); q.os(u, w); return [q.bok(u), w.z]; }; };
const PLATFORMA = { b0: -550, b1: 550, d: -838, g: 650 }, SKRAJNIA = { b0: -1000, b1: 1000, d: -450, g: 700 }, TUNEL = { lewa: false, tor: true };
/** Owalne rury i otwory ścinają sam róg skrajni o 5–16 m. Nic tam nie dojeżdża: platforma Aquili ma ±440 m, a oko kamery jedzie nad osią. */
const W_OWALU = { b0: -980, b1: 980, d: -430, g: 680 };
/** Skrajnia odcinka `q` na drodze ringu od…dok, kawałkami po 12 przęseł. */
async function skrajnia(R, q, od, dok, pud, opcje) { const K = R.o.krok, wy = new Map(); for (let a = od; a < dok; a += 12 * K) { const b = Math.min(dok, a + 12 * K); for (const [n, m] of wSkrajni(await otoczenie(R, Math.floor(a / K) - 1, Math.ceil(b / K) + 1, opcje), a, b, osi(q), pud)) wy.set(n, m); } return [...wy].map(([n, m]) => `${n} ${m}`); }
for (const nazwa of ['Ziemia', 'Planeta 21']) {
  test(`${nazwa}, na prawdziwych trójkątach: nic nie wchodzi w drogę platformy na pokładzie i w wykopie, za portalem, na torze głównym ani na rampie portu`, DLUGI, async () => {
    const R = nazwa === 'Ziemia' ? ZIEMIA : ringZKoleja(nazwa), S = R.T.siec, wez = {};
    for (const q of S.stacje) { const d = q.dane, od = R.L.wezwanie(d.od, 153, wez).slot; assert.deepEqual(await skrajnia(R, q, Math.min(d.slot0 - 985, od - 153), d.wykop[1], PLATFORMA), [], `${q.id}, pokład i wykop`); assert.deepEqual(await skrajnia(R, q, d.portal[1], q.dl, SKRAJNIA, { lewa: false }), [], `${q.id}, od portalu do toru głównego`); }
    assert.deepEqual(await skrajnia(R, S.glowny, 71800, 150 * R.o.krok, SKRAJNIA, { lewa: false }), [], 'tor główny'); assert.deepEqual(await skrajnia(R, S.powrot, 24600, 72000, SKRAJNIA, { lewa: false }), [], 'rampa portu');
  });
  test(`${nazwa}, na prawdziwych trójkątach: droga przez komory M1…M5, tunel pod miastem, otwartą Bramę i między rozstawionymi widełkami zejścia jest wolna w obie strony`, DLUGI, async () => {
    const R = nazwa === 'Ziemia' ? ZIEMIA : ringZKoleja(nazwa), S = R.T.siec, K = R.o.krok;
    for (const q of S.stacje.slice(1)) assert.deepEqual(await skrajnia(R, q, q.dane.komora[0] * K - 100, q.dl, W_OWALU, TUNEL), [], `${q.id}: komora i włączenie`); assert.deepEqual(await skrajnia(R, S.glowny, 71800, S.glowny.dl, W_OWALU, TUNEL), [], 'tor główny'); assert.deepEqual(await skrajnia(R, S.powrot, 38000, 72000, W_OWALU, TUNEL), [], 'powrót przed stopą rampy');
  });
  // AGENT: czoło komory PORTU ma otwór na boku 4200, a droga jest tam już na 3984 (km 43,5); do tego ściana `tunel-tn-zamkniecie` sięga do boku 3060, a coś w `komora-niska-b` stoi na 4890.
  // Droga zostaje, bo późniejsze zejście z 4200 przekracza 19°/s, więc poprawia się modele. Gdy test zacznie przechodzić, `todo` znika.
  test(`${nazwa}, na prawdziwych trójkątach: komora PORTU jest wolna na drodze gracza`, { ...DLUGI, todo: 'modele: otwór i ściany komory PORTU pod drogę na boku 3984' }, async () => {
    const R = nazwa === 'Ziemia' ? ZIEMIA : ringZKoleja(nazwa), q = R.T.siec.stacje[0]; assert.deepEqual(await skrajnia(R, q, q.dane.komora[0] * R.o.krok - 100, q.dl, W_OWALU, TUNEL), []);
  });
}
test('rury mieszczą skrajnię w swojej ramie', DLUGI, async () => { for (const id of ['rura-a', 'rura-b', 'rura-port', 'rura-arkada']) assert.deepEqual([...wSkrajni([{ nazwa: id, t: await czescToru(id) }], -480, 480, () => [0, 0], W_OWALU)], [], id); });
