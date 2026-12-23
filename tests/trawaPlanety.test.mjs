import test from 'node:test';
import assert from 'node:assert/strict';
import { PIETRA, oknoTrawy } from '../dema/planeta-seamless/trawa.js';
import { zegarSiania } from '../dema/planeta-seamless/roslinnosc.js';
import { PLACE_M, PLACE_T } from '../src/data/formatTerenu.js';
import { SKALE, odstepSiatki, probka, przygotujPole, wagaOktawy, zasieg } from '../src/game/planeta21/pole.js';

const R = 5675000, w = 32, h = 16;
const kod = (v, Z) => Math.round((v - Z.lo) / (Z.hi - Z.lo) * 255);
// Wilgotna, ciepła wyżyna 700 m: łąka i las, bez rzek.
const pole = () => przygotujPole({ width: w, height: h, data: new Uint8Array(w * h * 4), heightM: new Int16Array(w * h).fill(700),
  temp: new Uint8Array(w * h).fill(kod(0.8, PLACE_T)), moist: new Uint8Array(w * h).fill(kod(0.5, PLACE_M)) }, R, 21);
const p = pole(), LON = 1.2, LAT = 0.21;
const wolny = () => { const z = zegarSiania(() => 0); z.nowaKlatka(); return z; };
const tu = (lon, lat) => probka(p, lon, lat, {});
const kepy = (o, k) => { const a = o.korzenie.array, b = k * o.LIMIT * 12; return Array.from(a.slice(b, b + o.stan[k].n * 12)); };

test('oktawy z próbnika sumują się do rzeźby, a sama próbka się nie zmienia', () => {
  const bez = probka(p, LON, LAT, {}), z = probka(p, LON, LAT, { oktawy: new Float64Array(SKALE.length) });
  for (const k of ['h', 'teren', 'gladka', 'brt']) assert.equal(z[k], bez[k], k);
  const inne = probka(p, LON + 40 / R, LAT, { oktawy: new Float64Array(SKALE.length) });
  const suma = s => s.oktawy.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(inne.teren - z.teren - (suma(inne) - suma(z))) < 0.01, 'różnica wysokości to różnica oktaw');
  assert.ok(Math.abs(suma(z)) > 0.5, 'teren nie jest płaski');
});

test('każde piętro sieje komplet płatów, a płaty nie zależą od drogi kamery', () => {
  for (const pietro of PIETRA) {
    const a = oknoTrawy(p, pietro, wolny());
    assert.equal(a.ustaw(LON, LAT, 2, tu(LON, LAT)), true, pietro.nazwa);
    const ile = a.stan.reduce((s, q) => s + q.n, 0);
    assert.ok(ile > 0.2 * a.LIMIT * a.stan.length, `${pietro.nazwa}: ${ile} kęp`);
    for (const q of a.stan) assert.ok(q.n <= a.LIMIT);
    const zakresow = a.korzenie.updateRanges.length;
    // Lot o trzy płaty i powrót: te same kępy w tych samych miejscach.
    const przed = a.stan.map((q, k) => [q.i, q.j, kepy(a, k)]);
    const krok = 3.2 * pietro.zasieg / 4.48 / R / Math.cos(LAT);
    a.ustaw(LON + krok, LAT, 2, tu(LON + krok, LAT));
    a.ustaw(LON, LAT, 2, tu(LON, LAT));
    const po = new Map(a.stan.map((q, k) => [q.i + ',' + q.j, kepy(a, k)]));
    let wspolne = 0;
    for (const [i, j, dane] of przed) if (po.has(i + ',' + j)) { wspolne++; assert.deepEqual(po.get(i + ',' + j), dane); }
    assert.ok(wspolne > 80, pietro.nazwa);
    assert.ok(a.korzenie.updateRanges.length <= a.stan.length && zakresow <= a.stan.length, 'niewysłane zakresy nie rosną z każdym lotem');
  }
});

test('w szybkim locie z małym budżetem płaty powstają, a południk zerowy niczego nie zasiewa od nowa', () => {
  const pietro = PIETRA[0], krok = 5 / R / Math.cos(LAT);
  // Trzy kroki siewu na klatkę, 5 m na klatkę (1200 m/s przy 240 kl/s).
  let zostalo = 0;
  const zegar = { wolno: () => zostalo > 0, plat() { zostalo--; } }, a = oknoTrawy(p, pietro, zegar);
  let gotowych = 0;
  for (let k = 0; k < 400; k++) {
    zostalo = 6;
    const przed = a.stan.map(q => q.i + ',' + q.j).join(';');
    a.ustaw(LON + k * krok, LAT, 2, tu(LON + k * krok, LAT));
    if (a.stan.map(q => q.i + ',' + q.j).join(';') !== przed) gotowych++;
  }
  assert.ok(gotowych > 60, `${gotowych} płatów w 400 klatkach`);
  const b = oknoTrawy(p, pietro, wolny()), k2 = 2 / R / Math.cos(LAT), TAU = 2 * Math.PI;
  b.ustaw(TAU - 3 * k2, LAT, 2, tu(TAU - 3 * k2, LAT));
  const byly = new Map(b.stan.map((q, k) => [q.i + ',' + q.j, k]));
  for (const n of [-2, -1, 0, 1, 2]) { const lon = (TAU + n * k2) % TAU; b.ustaw(lon, LAT, 2, tu(lon, LAT)); }
  const przeniesione = b.stan.filter((q, k) => q.i >= 0 && byly.has(q.i + ',' + q.j) && byly.get(q.i + ',' + q.j) !== k).length;
  assert.equal(przeniesione, 0, 'płat zmienił miejsce w buforze');
});

test('kępa stoi na gruncie takim, jak rysuje go siatka z tej odległości', () => {
  // Wysokość siatki to suma oktaw z jej wagami. Kępa odejmuje to, czego siatka nie niesie, z czterech swoich skal.
  const s = { oktawy: new Float64Array(SKALE.length) }, wys = 12, start = 0.12 * wys, log = Math.log1p(zasieg(R, wys) / start);
  for (const { nazwa, oktawy, zasieg: koniec, wejscie, nasada } of PIETRA) {
    let bez = 0, zPoprawka = 0;
    for (let k = 0; k < 400; k++) {
      probka(p, LON + k * 13.7 / R, LAT + k * 7.3 / R, s);
      const d = (wejscie?.[0] ?? 5) + (koniec - (wejscie?.[0] ?? 5)) * (k / 400), odstep = odstepSiatki(d, start, log);
      let zgubione = 0, poprawka = 0;
      for (let i = 0; i < SKALE.length; i++) zgubione += s.oktawy[i] * (1 - wagaOktawy(SKALE[i], odstep));
      for (let q = 0; q < 4; q++) {
        let c = s.oktawy[oktawy[q]];
        if (q === 3) for (let i = oktawy[3] + 1; i < SKALE.length; i++) c += s.oktawy[i];
        poprawka += c * (1 - wagaOktawy(SKALE[oktawy[q]], odstep));
      }
      bez = Math.max(bez, Math.abs(zgubione)); zPoprawka = Math.max(zPoprawka, Math.abs(zgubione - poprawka));
    }
    // Mniej niż nasada pod gruntem, więc żadna kępa nie wisi w powietrzu.
    assert.ok(zPoprawka < 0.7 * nasada && zPoprawka < 0.3 * bez, `${nazwa}: rozjazd ${bez.toFixed(2)} m, po poprawce ${zPoprawka.toFixed(3)} m`);
  }
});

test('piętra zachodzą na siebie, więc między nimi nie ma pustego pasa', () => {
  for (let i = 1; i < PIETRA.length; i++) {
    const [a, b] = PIETRA[i].wejscie, [c, d] = PIETRA[i - 1].wyjscie;
    assert.ok(a < c && b < d, `${PIETRA[i].nazwa}: wchodzą ${a}–${b} m, poprzednie wychodzą ${c}–${d} m`);
  }
  assert.ok(PIETRA.at(-1).zasieg >= 3000);
});
