// Żadna droga w grze nie jest zatkana polem kolizji miasta, toru, dworców i Palma Nova: obrysy okrętów z manifestu toru prowadzone po osiach dróg na obu
// planetach. Kanał, bramy G i doki sprawdza część kanału. Pole samo w sobie: `kolizje21Pole.test.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { odczytajZabudowe21, utworzZabudowe21 } from '../src/game/ringStocznia/bryly21/zabudowa21.js';
import { rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { S_OBWODU, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { cumy21, statek21 } from '../src/game/dworzec21/bryly21.js';
import { dworce21 } from '../src/game/dworzec21/miejsca21.js';
import { ukladRingu } from '../scripts/ring21-bryly/uklady.mjs';
import { STATKI21, obrys, odstepObrysu, plikPola21 } from './helpers/przeloty21.mjs';

const pliki = {}; for (const n of ['miasto', 'tor', 'dworce', 'rozrywka']) pliki[n] = plikPola21(n + '21.bin'); const dane = odczytajZabudowe21(pliki);
const S = Object.fromEntries(Object.entries(STATKI21).map(([k, v]) => [k, obrys(v, k === 'jacht' ? 35 : 85)])), DOL_JACHTU = STATKI21.jacht.lo[2];
const PLANETY = ['Ziemia', 'Planeta 21'].map((nazwa) => { const U = ukladRingu(nazwa, { przerwa: true, miastoB: true, dworce: true }), o = U.droga.orbita, trasa = utworzTrase21(o, { rozjazdy: true }), L = dworce21(o); return { nazwa, o, L, trasa, u: rozwiniecie21(o), B: o.miastoB.uklad, pole: utworzZabudowe21({ orbita: o, montaz: U.droga.montaz, dane, dworce: L, trasa }) }; });
/** Najciaśniejsze miejsce drogi: { d, q, gdzie }. */
function lot(pole, statek, droga) { let naj = { d: 1e9 }; const wy = {}; for (const q of droga) { const d = odstepObrysu(pole, S[statek], q, wy); if (d < naj.d) naj = { d, q, gdzie: wy.gdzie }; } return naj; }
const prosto = function* (od, do_, krok, reszta) { for (let s = od; s < do_; s += krok) yield { s, bok: 0, z: 0, ...reszta }; }, opis = (n) => `${n.d.toFixed(0)} m przy ${JSON.stringify(n.q)}, ściana ${n.gdzie}`;

test('tor: każdy okręt przejeżdża z wyrzutni przez Bramę, zejście, tunel i rampę aż do Korony, a przy opuszczonej iglicy (tak leży na starcie) nic nie stoi mu na drodze', () => {
  for (const { nazwa, pole, trasa, o } of PLANETY) {
    const w = {}, K = o.krok;      // na długim odkrytym torze przęsła się powtarzają: krok nie jest ich wielokrotnością
    for (const [n, krok] of [['atlas', 1100], ['aquila', 1300], ['pancernik', 1500], ['frachtowiec', 1700], ['jacht', 1300]]) { const q = lot(pole, n, (function* () { for (let s = trasa.sStart - 4000; s < trasa.sKorony; s += s > 168 * K && s < 850 * K ? 3.1 * krok : krok) { trasa.os(s, w); yield { s, bok: 0, z: w.z, kat: w.kat }; } })()); assert.ok(q.d > 60, `${nazwa}, ${n}: ${opis(q)}`); }
  }
});

test('wyjazdy: z rampy w kanał miasta B i z obwodu pod Bramę miasta A, także małym okrętem niżej', () => {
  for (const { nazwa, pole, trasa, o } of PLANETY) {
    for (const n of ['atlas', 'aquila']) for (const [co, od, do_] of [['miasto B', trasa.sKorony, trasa.sKorony + 25000], ['miasto A', trasa.obwod.sKonca - 3000, 168 * o.krok]]) { const q = lot(pole, n, prosto(od, do_, 300, {})); assert.ok(q.d > 150, `${nazwa}, ${n}, ${co}: ${opis(q)}`); }
    // jacht schodzi z platformy ok. 320 m pod płaszczyzną gry i wraca do niej
    const q = lot(pole, 'jacht', (function* () { for (let s = trasa.sKorony; s < trasa.sKorony + 12000; s += 200) yield { s, bok: 0, z: -200 * Math.max(0, 1 - (s - trasa.sKorony) / 6000) }; })()); assert.ok(q.d > 50, `${nazwa}, jacht: ${opis(q)}`);
  }
});

/** Czy da się przelecieć od `od` do `do_` na stałej wysokości, zbaczając między pasami co `pas` metrów najwyżej o jeden pas na krok. */
function przejscie(pole, statek, { od, do_, krok, pasy, pas, bok0, z, zapas }) {
  let front = new Set(Array.from({ length: pasy }, (_, i) => i)), wolnych = 0, razem = 0;
  for (let s = od; s < do_; s += krok) { const nowy = new Set(); for (let i = 0; i < pasy; i++) { razem++; if (odstepObrysu(pole, S[statek], { s, bok: bok0 - i * pas, z }) <= zapas) continue; wolnych++; if (front.has(i) || front.has(i - 1) || front.has(i + 1)) nowy.add(i); } front = nowy; if (!front.size) return { ok: false, s, wolnych: wolnych / razem }; }
  return { ok: true, wolnych: wolnych / razem };
}
test('miasto A: Atlas przelatuje nad domami w płaszczyźnie gry, a jacht nad dachami między wieżami', () => {
  for (const { nazwa, pole, o } of PLANETY) {
    const K = o.krok, a = przejscie(pole, 'atlas', { od: 60 * K, do_: 85 * K, krok: 420, pasy: 14, pas: 300, bok0: -3600, z: 0, zapas: 15 }); assert.ok(a.ok && a.wolnych > .75, `${nazwa}, Atlas: ${JSON.stringify(a)}`);
    const j = przejscie(pole, 'jacht', { od: 60 * K, do_: 70 * K, krok: 180, pasy: 14, pas: 120, bok0: -3600, z: -419 + 215 - DOL_JACHTU, zapas: 8 }); assert.ok(j.ok && j.wolnych > .85, `${nazwa}, jacht: ${JSON.stringify(j)}`);
  }
});

test('dach tarasu: jacht leci nad bulwarem i wzdłuż jego krawędzi, a w szczyt Korony uderza; nad Ziemią fali nie ma i zatrzymuje go wieża na wyspie', () => {
  for (const { nazwa, pole, u } of PLANETY) {
    if (u.plaski) {
      for (const bok of [-10066, -12087, -13950]) for (const z of [2000, 7500, 9207]) { const q = lot(pole, 'jacht', prosto(2 * u.zespol - 4000, 2 * u.zespol + 4000, 400, { bok, z })); assert.ok(q.d >= 400, `${nazwa}: ${opis(q)}`); }
      const q = lot(pole, 'jacht', prosto(-27400, -25600, 110, { bok: -8500, z: 100 })); assert.ok(q.d < -10, `${nazwa}: wieża ma zatrzymać okręt, a jest ${opis(q)}`); continue;
    }
    const s0 = 2 * u.zespol, nad = lot(pole, 'jacht', prosto(s0 - 4000, s0 + 4000, 110, { bok: -10921, z: 9207 })), obok = lot(pole, 'jacht', prosto(s0 - 4000, s0 + 4000, 110, { bok: -10066, z: 8687 })), w = lot(pole, 'jacht', prosto(s0 - 1300, s0 + 1300, 110, { bok: -12087, z: 9000 }));
    assert.ok(nad.d > 40, `${nazwa}: ${opis(nad)}`); assert.ok(obok.d > 100, `${nazwa}: ${opis(obok)}`); assert.ok(w.d < -10, `${nazwa}: Korona ma zatrzymać okręt, a jest ${opis(w)}`);
  }
});

test('Palma Nova: Atlas leci nad laguną, jacht nisko nad wodą, a do Zapadliska wlatuje z kanału aż pod Koło', () => {
  for (const { nazwa, pole, B } of PLANETY) {
    const L = (x, g, h) => ({ s: B.s0 + x, bok: -2160 - g, z: h - 419 }), rzad = function* (x0, x1, krok, g, h) { for (let x = x0; x < x1; x += krok) yield L(x, g, h); };
    const a = lot(pole, 'atlas', rzad(1300, 9000, 250, 2000, 520)); assert.ok(a.d > 20, `${nazwa}, Atlas: ${opis(a)}`); const j = lot(pole, 'jacht', rzad(1300, 6500, 120, 2900, 320)); assert.ok(j.d > 60, `${nazwa}, jacht: ${opis(j)}`);
    const z = lot(pole, 'atlas', (function* () { for (let g = -2160; g <= 400; g += 80) yield { ...L(9000, g, -1400), skos: -Math.PI / 2 }; })()); assert.ok(z.d > 20, `${nazwa}, Zapadlisko: ${opis(z)}`);
    // siada na wodzie: spód 6 m pod lustrem niczego nie dotyka
    const w = lot(pole, 'jacht', [L(1500, 2700, B.woda.poziom(1500, 2700) - 6 - DOL_JACHTU)]); assert.ok(w.d > 10, `${nazwa}, na wodzie: ${opis(w)}`);
  }
});

// Tylko budowle dworca. Z warsztatami i zbiornikami sąsiednich przęseł (część kanału) część torów lotu się przecina, tak samo jak w obrazie: patrz umowa.
test('dworce: statki podchodzą do mola i odlatują, nie dotykając budowli dworca', () => {
  const { pole, L } = PLANETY[0], w = {}; let ile = 0, najblizej = 1e9;
  for (const d of L) for (const c of cumy21(d).filter((q, i) => i % 7 === 0 && S[q.rodzaj])) {
    const lo = STATKI21[c.rodzaj].lo[2]; for (let t = 0; t < 1100; t += 1.5) { statek21(c, t, w); if (!w.jest || w.stoi || w.z - c.z < 12) continue; const e = odstepObrysu(pole, S[c.rodzaj], { s: w.s, bok: w.bok, z: w.z - lo, skos: w.kurs }); assert.ok(e > 0, `${d.id}, ${c.rodzaj} ${c.nr}: ${e.toFixed(1)} m w chwili ${t}`); if (e < najblizej) najblizej = e; } ile++;
  }
  assert.ok(ile > 8 && najblizej < 80, `${ile} stanowisk, najbliżej ${najblizej}`);
});

test('peron i hala dworca są puste w środku, a ściany łukowe zatrzymują okręt', () => {
  for (const { nazwa, pole, L } of PLANETY) {
    const d = L.find((q) => q.id === 'TN-C'), s = d.pola[3].s; assert.ok(pole.odstep(s, 1960, -560, null) > 40, `${nazwa}: hala`); assert.ok(pole.odstep(s, 0, -1200, null) > 390, `${nazwa}: kanał`); assert.ok(pole.odstep(d.wieze[2], -1300, -1000, null) < -5 && pole.odstep(d.wieze[2], 1300, -1000, null) < -5, `${nazwa}: wieże zegarowe`);
    const q = lot(pole, 'atlas', prosto(d.od - 1500, d.do + 1500, 350, { bok: 0, z: -900 })); assert.ok(q.d > 300, `${nazwa}: ${opis(q)}`); const w = lot(pole, 'atlas', prosto(d.od + 900, d.do - 900, 350, { bok: -1150, z: -900 })); assert.ok(w.d < -20, `${nazwa}: okręt przy ścianie ma jej dotknąć: ${opis(w)}`);
  }
});
