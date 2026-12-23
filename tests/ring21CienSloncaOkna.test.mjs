// Cienie Słońca: harmonogram okien mapy (`src/game/slonce/oknaMapy.js`). Karta nie jest potrzebna: test prowadzi własną teksturę,
// w której każdy teksel pamięta, dla którego miejsca i kierunku został policzony, i czyta ją tak jak materiał i kernele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OKNA, PROMIENIE, krokiPromienia, mod, oknaMapy, ramaSlonca } from '../src/game/slonce/oknaMapy.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const { BOK: N, PAS, POZIOMY, ZAKRES_W } = OKNA, ILE = POZIOMY.length;
const jednostkowy = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const SLONCE = jednostkowy(.553, -.352, .756), START = [5.9e6, 1.1e6, -300], xyz = ([x, y, z]) => ({ x, y, z });

/** Lustro karty: na każdy blok 64 × 64 teksli warstwy — bezwzględny numer bloku, epoka osi i zabudowa, dla których go policzono. */
function karta(O) {
  const B = N / PAS, bloki = Array.from({ length: OKNA.WARSTW }, () => ({ u: new Float64Array(B * B).fill(NaN), v: new Float64Array(B * B).fill(NaN), os: new Array(B * B).fill(null), rew: new Int32Array(B * B) }));
  const osie = new Map();
  const epoka = (o) => { const k = o.osie.join(); if (!osie.has(k)) osie.set(k, k); return osie.get(k); };
  /** Czy teksele [u0, u1) × [v0, v1) okna `o` leżą na karcie. */
  const jest = (o, u0, u1, v0, v1) => {
    const e = epoka(o), T = bloki[o.warstwa];
    for (let b = Math.floor(v0 / PAS); b * PAS < v1; b++) for (let a = Math.floor(u0 / PAS); a * PAS < u1; a++) {
      const q = mod(b, B) * B + mod(a, B);
      if (T.u[q] !== a || T.v[q] !== b || T.os[q] !== e) return false;
      if (T.rew[q] !== K.rewizja) K.dawna = true;
    }
    return true;
  };
  /** `zDawnych` — kernel ostatniego kawałka przeczytał rzadszy poziom z zabudową sprzed zmiany; `przerwa` — pominięte zajęte klatki. */
  const K = {
    jest, rewizja: 0, dawna: false, zDawnych: false, przerwa: 0,
    /** Zapis kawałka; przedtem sprawdza, czy kernel ma co czytać w rzadszych poziomach. */
    wykonaj(z) {
      const o = z.okno, T = bloki[z.warstwa], e = epoka(o), f = POZIOMY[z.poziom];
      assert.ok(z.dl > 0 && z.dl % PAS === 0 && z.dl <= N && mod(z.a, PAS) === 0 && mod(z.b, PAS) === 0, `kawałek ${z.a} + ${z.dl}, ${z.b}`);
      assert.equal(z.warstwa, o.warstwa);
      K.dawna = false;
      for (let p = z.poziom + 1; p < ILE; p++) {
        const s = O.siega[z.poziom][p], R = O.stan[p].okno;
        if (!(s > 0)) continue;
        assert.ok(R, `poziom ${z.poziom} czyta zgaszony poziom ${p}`);
        // Rogi kawałka na wysokości oka i 8 km obok (najwyższy taras), przeliczone na osie czytanego poziomu.
        const A = o.osie, G = R.osie, m = POZIOMY[p];
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (let r = 0; r < 8; r++) {
          const a = (z.a + (r & 1 ? z.dl : 0)) * f - (z.os ? o.u : o.v), b = (z.b + (r & 2 ? PAS : 0)) * f - (z.os ? o.v : o.u), [u, v, w] = z.os ? [a, b, r & 4 ? 8000 : -1000] : [b, a, r & 4 ? 8000 : -1000];
          const P = [0, 1, 2].map((i) => A[i] * u + A[3 + i] * v + A[6 + i] * w), x = P[0] * G[0] + P[1] * G[1] + P[2] * G[2] + R.u, y = P[0] * G[3] + P[1] * G[4] + P[2] * G[5] + R.v;
          u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, y); v1 = Math.max(v1, y);
        }
        assert.ok(jest(R, Math.floor((u0 - s) / m), Math.ceil((u1 + s) / m), Math.floor((v0 - s) / m), Math.ceil((v1 + s) / m)), `kernel poziomu ${z.poziom} czyta poziom ${p} spoza policzonego okna`);
      }
      K.zDawnych = K.dawna;
      for (let k = 0; k < z.dl; k += PAS) {
        const a = Math.floor((z.a + k) / PAS), b = Math.floor(z.b / PAS), [u, v] = z.os ? [a, b] : [b, a], q = mod(v, B) * B + mod(u, B);
        T.u[q] = u; T.v[q] = v; T.os[q] = e; T.rew[q] = K.rewizja;
      }
    },
    /** Cały prostokąt okna leży na karcie; `rewizja` — i pochodzi z bieżącej zabudowy. */
    cale(o) { K.dawna = false; return jest(o, o.u0, o.u1, o.v0, o.v1); },
    /** To, co podaje materiałom `podajZakres`, leży na karcie razem z zapasem filtra i odsunięcia od ściany. */
    sprawdz(opis) {
      const warstwy = new Set();
      for (const s of O.stan) {
        if (!(s.moc > 0)) continue;
        const o = s.okno, [u0, u1, v0, v1] = s.zakres, zapas = 2.5;
        assert.ok(o && !warstwy.has(o.warstwa), opis + ': dwa poziomy w jednej warstwie'); warstwy.add(o.warstwa);
        if (!(u1 > u0 && v1 > v0)) continue;
        assert.ok(jest(o, (o.u + u0) / s.e - zapas, (o.u + u1) / s.e + zapas, (o.v + v0) / s.e - zapas, (o.v + v1) / s.e + zapas), `${opis}: poziom ${s.nr} czyta teksele z innego miejsca (zakres ${s.zakres.map(Math.round)})`);
      }
    }
  };
  return K;
}
/** Lot: klatki z `fps`, zajęte z prawdopodobieństwem `zajete`. */
function lot({ O, K, p, v, kat, fps, sekund, zajete = 0, L = () => SLONCE, w = {}, poKlatce = null }) {
  const W = { wolno: true, wysokosc: 100, x: 1500, y: 800, z: -300, naraz: false, ...w };
  let los = 7, kawalkow = 0, teksli = 0, wZajetych = 0;
  for (let k = 0; k < Math.round(sekund * fps); k++) {
    p[0] += v / fps * Math.cos(kat); p[1] += v / fps * Math.sin(kat);
    los = los * 16807 % 2147483647; W.wolno = typeof zajete === 'function' ? !zajete(k) : los / 2147483647 >= zajete;
    const zad = O.krok(xyz(p), xyz(L(k / fps)), 1 / fps, W);
    if (zad) {
      K.wykonaj(zad); kawalkow++; teksli += zad.dl;
      if (!W.wolno) { wZajetych++; assert.ok(K.przerwa >= 1 && (K.przerwa + 1) / fps > OKNA.CZEKAJ[0], `kawałek po ${K.przerwa} pominiętych zajętych klatkach przy ${fps} kl./s`); }
    }
    K.przerwa = W.wolno || zad ? 0 : K.przerwa + 1;
    K.sprawdz(`${v} m/s, klatka ${k}`);
    poKlatce?.(k, zad);
  }
  return { kawalkow, pasow: teksli / N, naKlatke: kawalkow / Math.round(sekund * fps), wZajetych };
}
/** Pełne okna pod kurtyną. */
function zbierz(O, K, p, L = SLONCE, w = {}) {
  const W = { wolno: true, wysokosc: 100, x: 1500, y: 800, z: -300, naraz: true, ...w };
  let n = 0;
  for (let z = O.krok(xyz(p), xyz(L), 0, W); z; z = O.krok(xyz(p), xyz(L), 0, W)) { K.wykonaj(z); n++; }
  K.sprawdz('po zebraniu');
  return n;
}
const nowe = (alfa) => { const O = oknaMapy({ alfa }); return { O, K: karta(O), p: [...START] }; };

test('Mapa Słońca: osie są prostopadłe, a kroki promienia mieszczą się w celu roboczym i sięgają najwyższych wież', () => {
  for (const L of [SLONCE, [0, 0, 1], jednostkowy(-1, .2, .15)]) {
    const o = ramaSlonca(...L, new Float64Array(9)), d = (i, j) => o[i] * o[j] + o[i + 1] * o[j + 1] + o[i + 2] * o[j + 2];
    for (const [i, j, w] of [[0, 0, 1], [3, 3, 1], [6, 6, 1], [0, 3, 0], [0, 6, 0], [3, 6, 0]]) assert.ok(Math.abs(d(i, j) - w) < 1e-12);
  }
  for (const alfa of [.0032, .117, .13]) for (let l = 0; l < ILE; l++) {
    const K = krokiPromienia(l, alfa);
    // cel ma 12 teksli zapasu, próbka jest rozrzucona o pół teksela
    for (const k of K) if (k.p === l) assert.ok(alfa * k.d / POZIOMY[l] <= OKNA.MARGINES - 1, `poziom ${l}, ${k.d} m`);
    // Odcinki kroków stykają się, osobno dla gruntu i dla brył, które omijają własną powierzchnię o `nad` czytanego poziomu.
    for (let i = 1; i < K.length; i++) {
      const [a, b] = [K[i - 1], K[i]];
      assert.ok(b.p >= a.p && b.d <= a.d + a.tau, `poziom ${l}, grunt: dziura ${a.d + a.tau}–${b.d} m`);
      assert.ok(b.d + b.nad <= a.d + a.nad + a.tau + a.dalej, `poziom ${l}, bryły: dziura ${a.d + a.nad + a.tau + a.dalej}–${b.d + b.nad} m`);
    }
    assert.ok(K.at(-1).d + K.at(-1).tau >= PROMIENIE.ZASIEG && K.at(-1).d + K.at(-1).tau < ZAKRES_W / 2);
  }
});

test('Mapa Słońca: zebranie pod kurtyną daje pełne okna i nie liczy niczego dwa razy', () => {
  for (const alfa of [.0032, .117]) {
    const { O, K, p } = nowe(alfa);
    assert.equal(zbierz(O, K, p), ILE * N / PAS);
    assert.ok(O.gotowe && O.stan.every((s) => s.moc === 1));
    for (const s of O.stan) for (const k of [0, 2]) assert.ok(s.zakres[k + 1] - s.zakres[k] > 1.8 * s.polowa, `poziom ${s.nr}: ${s.zakres}`);
    assert.equal(lot({ O, K, p, v: 0, kat: 0, fps: 240, sekund: 1 }).kawalkow, 0, 'praca przy stojącej kamerze');
  }
});

test('Mapa Słońca: lot w czterech kierunkach i po skosie — zakres zawsze policzony, brzeg okna nie skacze, tempo stałe', () => {
  const tempo = [];
  for (let k = 0; k < 8; k++) {
    const { O, K, p } = nowe(.117), przed = O.stan.map((s) => Float64Array.from(s.zakres));
    zbierz(O, K, p);
    O.stan.forEach((s, l) => przed[l].set(s.zakres));
    const r = lot({ O, K, p, v: 1000, kat: k * Math.PI / 4 + .1, fps: 240, sekund: 8, poKlatce: (kl) => {
      O.stan.forEach((s, l) => { if (s.moc === 1 && l > 0) for (let i = 0; i < 4; i++) assert.ok(Math.abs(s.zakres[i] - przed[l][i]) < .02 * s.polowa, `klatka ${kl}: brzeg poziomu ${l} skoczył o ${s.zakres[i] - przed[l][i]} m`); przed[l].set(s.zakres); });
    } });
    // poziom .5 m przy 1 km/s nie pracuje, reszta trzyma cały stały prostokąt
    assert.equal(O.stan[0].moc, 0);
    for (const s of O.stan.slice(1)) assert.ok(s.moc === 1 && Math.min(s.zakres[1] - s.zakres[0], s.zakres[3] - s.zakres[2]) > 1.97 * s.polowa, `kierunek ${k}, poziom ${s.nr}: ${s.zakres.map(Math.round)}`);
    tempo.push(r.pasow / 8);
  }
  assert.ok(Math.max(...tempo) < 24, `pasków na sekundę: ${tempo.map((x) => x.toFixed(1))}`);
});

test('Mapa Słońca: 60 klatek na sekundę z zajętymi klatkami i klatki stale zajęte nie zostawiają okna w tyle', () => {
  for (const [v, zajete] of [[300, .3], [1000, .3], [1000, 1], [3000, .5]]) for (const fps of [60, 240]) {
    const { O, K, p } = nowe(.117);
    zbierz(O, K, p);
    const r = lot({ O, K, p, v, kat: .7, fps, sekund: 6, zajete });
    for (const s of O.stan) if (s.wlaczony) assert.ok(s.moc === 1 && s.zakres[1] - s.zakres[0] > 1.7 * s.polowa, `${v} m/s, ${fps} kl./s, zajęte ${zajete}, poziom ${s.nr}: moc ${s.moc}, ${s.zakres.map(Math.round)}`);
    assert.ok(r.naKlatke <= 1);
  }
});

test('Mapa Słońca: przy 6 km/s zostaje sam najrzadszy poziom, a po zwolnieniu gęstsze wracają', () => {
  const { O, K, p } = nowe(.117);
  zbierz(O, K, p);
  const szybko = lot({ O, K, p, v: 6000, kat: 2.2, fps: 60, sekund: 6 });
  assert.deepEqual(O.stan.map((s) => s.moc), [0, 0, 0, 1]);
  assert.ok(O.stan[3].zakres[1] - O.stan[3].zakres[0] > 1.9 * O.stan[3].polowa && szybko.pasow / 6 < 16);
  lot({ O, K, p, v: 100, kat: 2.2, fps: 60, sekund: 5 });
  assert.deepEqual(O.stan.map((s) => s.moc), [1, 1, 1, 1]);
  assert.ok(O.gotowe);
});

test('Mapa Słońca: skok kamery gasi obce miejsca w tej samej klatce i zbiera najpierw najrzadszy poziom, od środka', () => {
  // przy 60 klatkach kawałek to cały pasek, więc świeże teksele są już w klatce skoku
  { const { O, K, p } = nowe(.117); zbierz(O, K, p); p[0] += 90000; lot({ O, K, p, v: 0, kat: 0, fps: 60, sekund: .1, poKlatce: () => assert.ok(O.stan.every((s) => s.moc === 0)) }); }
  const { O, K, p } = nowe(.117);
  zbierz(O, K, p);
  p[0] += 90000; p[1] -= 40000;
  const kolejnosc = [], srodek = [];
  let pelna = [0, 0, 0, 0];
  lot({ O, K, p, v: 0, kat: 0, fps: 240, sekund: 4, poKlatce: (k, z) => {
    if (k === 0) assert.ok(O.stan.every((s) => s.moc === 0), 'po skoku nic nie czyta starej mapy');
    if (z && !kolejnosc.includes(z.poziom)) { kolejnosc.push(z.poziom); srodek.push(Math.abs((z.b + PAS / 2) * POZIOMY[z.poziom] - z.okno.v - z.okno.sv) / POZIOMY[z.poziom]); }
    O.stan.forEach((s, l) => { if (!pelna[l] && s.moc === 1) pelna[l] = k / 240; });
  } });
  assert.deepEqual(kolejnosc, [3, 2, 1, 0]);
  assert.ok(srodek.every((x) => x <= PAS), `pierwszy pasek od środka: ${srodek}`);
  assert.ok(pelna[3] > 0 && pelna[3] < .8 && pelna.every((t) => t > 0 && t < 3), `pełna moc po [s]: ${pelna}`);
});

test('Mapa Słońca: mały obrót Słońca wymienia poziomy w tle bez przygaszania, duży gasi wszystko od razu', () => {
  const { O, K, p } = nowe(.117), obrot = (a) => jednostkowy(SLONCE[0] * Math.cos(a) - SLONCE[1] * Math.sin(a), SLONCE[0] * Math.sin(a) + SLONCE[1] * Math.cos(a), SLONCE[2]);
  zbierz(O, K, p);
  const stare = O.stan.map((s) => s.okno.osie.join());
  let wymian = 0;
  const bylo = stare.slice();
  lot({ O, K, p, v: 1000, kat: .4, fps: 240, sekund: 12, L: (t) => obrot(.0012 * t), poKlatce: () => O.stan.forEach((s, l) => {
    if (!s.okno || l === 0) return;
    assert.equal(s.moc, 1, 'poziom przygasł przy wymianie');
    const osie = s.okno.osie.join();
    if (osie !== bylo[l]) { bylo[l] = osie; wymian++; }
  }) });
  assert.ok(wymian >= 6, `wymian ${wymian}`);
  const L = obrot(.0012 * 12);
  for (const s of O.stan.slice(1)) assert.ok(Math.hypot(...[6, 7, 8].map((i) => s.okno.osie[i] - L[i - 6])) < 2 * OKNA.katNowejOsi[s.nr], `poziom ${s.nr} został przy starym kierunku`);
  // przełącznik „Światło Słońca”: 49° → 30°
  const niskie = jednostkowy(SLONCE[0], SLONCE[1], .378);
  lot({ O, K, p, v: 0, kat: 0, fps: 240, sekund: 4, L: () => niskie, poKlatce: (k) => { if (k === 0) assert.ok(O.stan.every((s) => s.moc === 0)); } });
  assert.ok(O.gotowe && O.stan.every((s) => s.moc === 1));
  // Zejście na ulicę w trakcie wymian: poziom .5 m dostaje swoją warstwę od razu, bo wymiana jest jedna naraz.
  { const Q = oknaMapy({ alfa: .1175 }), J = karta(Q), q = [...START]; let gesty = Infinity;
    zbierz(Q, J, q, SLONCE, { wysokosc: 400 });
    lot({ O: Q, K: J, p: q, v: 0, kat: 0, fps: 240, sekund: .05, w: { wysokosc: 400 }, L: () => obrot(.008) });
    lot({ O: Q, K: J, p: q, v: 0, kat: 0, fps: 240, sekund: 2, L: () => obrot(.008), poKlatce: (k) => { if (Q.stan[0].moc === 1) gesty = Math.min(gesty, k / 240); } });
    assert.ok(gesty < 1.2, `poziom .5 m po ${gesty} s`); }
  // Słońce przy horyzoncie: dawny cień, żadnej pracy
  assert.equal(lot({ O, K, p, v: 500, kat: 0, fps: 240, sekund: 1, L: () => jednostkowy(1, .3, .05) }).kawalkow, 0);
  assert.ok(O.stan.every((s) => s.moc === 0));
});

test('Mapa Słońca: obrót kamery przesuwa rzadkie okna ku widokowi, a zmiana zabudowy zbiera je od nowa bez przygaszenia', () => {
  const { O, K, p } = nowe(.117);
  zbierz(O, K, p, SLONCE, { x: 9000, y: 0, z: -2000 });
  const s = O.stan[3], przed = (s.zakres[0] + s.zakres[1]) / 2;
  lot({ O, K, p, v: 0, kat: 0, fps: 240, sekund: 4, w: { x: -9000, y: 0, z: -2000 } });
  const po = (s.zakres[0] + s.zakres[1]) / 2;
  assert.ok(Math.abs(po - przed) > .5 * s.polowa && O.gotowe, `środek okna ${przed} → ${po}`);
  // oko zostaje w oknie każdego poziomu
  for (const q of O.stan) assert.ok(q.zakres[0] < 0 && q.zakres[1] > 0 && q.zakres[2] < 0 && q.zakres[3] > 0);
  const okna = O.stan.map((q) => q.okno);
  O.uniewaznij();
  lot({ O, K, p, v: 0, kat: 0, fps: 240, sekund: 4, w: { x: -9000, y: 0, z: -2000 }, poKlatce: () => assert.ok(O.stan.every((q) => q.moc === 1)) });
  assert.ok(O.gotowe && O.stan.every((q, l) => q.okno !== okna[l]));
});

/** Klatki bez lustra karty: tylko harmonogram. Zwraca liczbę kawałków. */
function same(O, p, sekund, w = {}, L = SLONCE, fps = 240, poKlatce = null) {
  const W = { wolno: true, wysokosc: 100, x: 1500, y: 800, z: -300, naraz: false, ...w }, S = xyz(L);
  let n = 0;
  for (let k = 0; k < Math.round(sekund * fps); k++) { const z = O.krok(xyz(p), S, 1 / fps, W); if (z) n++; poKlatce?.(k, z); }
  return n;
}

test('Mapa Słońca: w każdą stronę, w którą patrzy kamera, wszystkie poziomy się zbierają, wymieniają po zmianie zabudowy i epoki', () => {
  // Rzadsze okno idzie za wzrokiem. Gdy odjeżdżało o całą połowę, w 16 kierunkach z 72 poziom .5 m nigdy nie powstawał, a jego
  // czekająca wymiana trzymała jedyną zapasową warstwę.
  for (const Lz of [.756, .5]) for (const pochyl of [0, -.25]) for (let st = 0; st < 360; st += 5) {
    const h = Math.sqrt(1 - Lz * Lz), L = [h * .8437, -h * .5368, Lz], a = st * Math.PI / 180, droga = pochyl ? 100 / -pochyl : 14000, c = Math.sqrt(1 - pochyl * pochyl);
    const O = oknaMapy({ alfa: .1175 }), p = [START[0] + st * 37, START[1], START[2]], w = { x: droga * c * Math.cos(a), y: droga * c * Math.sin(a), z: droga * pochyl }, opis = `elewacja ${Lz}, wzrok ${st}°, pochylony o ${pochyl}`;
    same(O, p, 3, { ...w, wysokosc: 400 }, L, 60); same(O, p, 3, w, L, 60);
    assert.ok(O.gotowe && O.stan.every((s) => s.moc === 1), `${opis}: po zejściu na ulicę ${O.stan.map((s) => s.moc)}`);
    if (st % 15) continue;
    const okna = O.stan.map((s) => s.okno);
    O.uniewaznij(); same(O, p, 5, w, L, 60);
    assert.ok(O.gotowe && O.stan.every((s, l) => s.okno !== okna[l] && !s.okno.stare), `${opis}: po zmianie zabudowy`);
    const L2 = jednostkowy(L[0] + .006, L[1], L[2]);
    same(O, p, 5, w, L2, 60);
    assert.ok(O.gotowe && O.stan.every((s) => Math.hypot(...[6, 7, 8].map((i) => s.okno.osie[i] - L2[i - 6])) <= OKNA.katNowejOsi[s.nr]), `${opis}: po obrocie Słońca`);
  }
});

test('Mapa Słońca: po zmianie zabudowy gęsty poziom nie liczy półcienia z dawnych rzadszych powierzchni', () => {
  for (const [v, skok, zejscie] of [[0, 0], [300, 0], [1000, 0], [0, 40000], [0, 0, true]]) {
    const { O, K, p } = nowe(.1175), kolejnosc = [], w = zejscie ? { wysokosc: 400 } : {};
    zbierz(O, K, p, SLONCE, w);
    O.uniewaznij(); K.rewizja = 1; p[0] += skok;
    if (zejscie) lot({ O, K, p, v, kat: .5, fps: 240, sekund: .05, w });   // poziom .5 m zakłada się, gdy rzadsze są jeszcze dawne
    let gesty = Infinity;
    lot({ O, K, p, v, kat: .5, fps: 240, sekund: 8, poKlatce: (k, z) => {
      if (O.stan[0].moc === 1) gesty = Math.min(gesty, k / 240);
      if (z && z.okno === O.stan[z.poziom].nowe && !kolejnosc.includes(z.poziom)) kolejnosc.push(z.poziom);
      // liczy się to, co zostaje: okno bez znacznika `stare` musi być w całości z nowej zabudowy i z nowych rzadszych poziomów
      if (z && !z.okno.stare) assert.ok(!K.zDawnych, `${v} m/s, skok ${skok}: poziom ${z.poziom} liczony z dawnych powierzchni`);
    } });
    if (zejscie) assert.ok(gesty < 1.2, `poziom .5 m po zejściu na ulicę czekał ${gesty} s na wymianę rzadszych`);
    if (!skok && !zejscie) assert.deepEqual(kolejnosc, O.stan.filter((s) => s.wlaczony).map((s) => s.nr).reverse(), 'wymiana od najrzadszego poziomu');
    for (const s of O.stan) if (s.wlaczony) assert.ok(!s.okno.stare && K.cale(s.okno) && !K.dawna, `${v} m/s, skok ${skok}: poziom ${s.nr} ma dawną zabudowę`);
  }
});

test('Mapa Słońca: wymiana, której rzadsze okno nie pokrywa, nie trzyma zapasowej warstwy bez końca', () => {
  const { O, K, p } = nowe(.1175);
  zbierz(O, K, p);
  // Okno 4,5 m odsunięte w bok od Słońca dalej, niż pozwala `naj`: poziom .5 m nie ma z czego liczyć.
  O.stan[2].naj = O.stan[2].polowa;
  const osie = O.stan[2].okno.osie, w = { x: 14000 * osie[0], y: 14000 * osie[1], z: 0 }, obrot = (a) => jednostkowy(SLONCE[0] + a, SLONCE[1], SLONCE[2]);
  same(O, p, 6, w);
  same(O, p, 1, w, obrot(.0014));   // próg przekracza tylko poziom .5 m i to on bierze zapasową warstwę
  assert.ok(O.stan[0].nowe && O.stan.slice(1).every((s) => !s.nowe));
  const L2 = obrot(.0052);          // teraz potrzebują jej wszystkie
  same(O, p, 20, w, L2);
  const katy = O.stan.map((s) => Math.hypot(...[6, 7, 8].map((i) => s.okno.osie[i] - L2[i - 6])));
  assert.ok(katy.slice(1).every((x, l) => x <= OKNA.katNowejOsi[l + 1]), `odchyłki osi ${katy}`);
});

test('Mapa Słońca: drżenie kamery nie zleca pracy, a jedna klatka z nagłą drogą nie gasi poziomów', () => {
  for (const A of [.05, .3, 1, 3]) {
    let los = 5; const rnd = () => (los = los * 16807 % 2147483647) / 2147483647;
    for (let q = 0; q < 60; q++) {
      const O = oknaMapy({ alfa: .1175 }), c = [START[0] + rnd() * 5000, START[1] + rnd() * 5000, START[2]], p = [...c];
      while (O.krok(xyz(p), xyz(SLONCE), 0, { wolno: true, wysokosc: 100, x: 0, y: 0, z: 0, naraz: true }));
      // pierwsze wychylenia mogą przesunąć okno raz; potem spokój
      const drgaj = (s, od) => { let n = 0; for (let k = 0; k < s * 240; k++) { const f = (od + k) / 240 * 2 * Math.PI; p[0] = c[0] + A * Math.sin(12 * f); p[1] = c[1] + A * Math.cos(9.3 * f); if (O.krok(xyz(p), xyz(SLONCE), 1 / 240, { wolno: true, wysokosc: 100, x: 0, y: 0, z: 0, naraz: false })) n++; } return n; };
      drgaj(.5, 0);
      assert.equal(drgaj(1.5, 120), 0, `wstrząs ${A} m, miejsce ${q}`);
    }
  }
  // najgorsze miejsce: oko dokładnie na granicy paska
  { const O = oknaMapy({ alfa: .1175 }), W = { wolno: true, wysokosc: 100, x: 0, y: 0, z: 0, naraz: true }, x = PAS * .5 * 1000 + 16;
    while (O.krok({ x, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 0, W));
    W.naraz = false; let n = 0; for (let k = 0; k < 480; k++) if (O.krok({ x: x + (k & 1 ? .2 : -.2), y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 1 / 240, W)) n++;
    assert.equal(n, 0, 'drganie na granicy paska'); }
  // przycięcie gry: droga z .3–1 s, a zegar efektów podaje .1; przestawienie kamery o kilkaset metrów
  for (const [opis, v, droga, dt] of [['przycięcie .2 s', 1000, 200, .1], ['przycięcie .3 s', 1000, 300, .1], ['przycięcie 1 s', 1000, 1000, .1], ['przestawienie o 300 m', 0, 300, 1 / 240], ['przestawienie o 1900 m', 0, 1900, 1 / 240]]) {
    const O = oknaMapy({ alfa: .1175 }), p = [...START], W = { wolno: true, wysokosc: 100, x: 1500, y: 800, z: -300, naraz: true };
    while (O.krok(xyz(p), xyz(SLONCE), 0, W));
    W.naraz = false;
    const lec = (s) => { for (let k = 0; k < s * 240; k++) { p[0] += v / 240; O.krok(xyz(p), xyz(SLONCE), 1 / 240, W); } };
    lec(2);
    const przed = O.predkosc;
    p[0] += droga; O.krok(xyz(p), xyz(SLONCE), dt, W); lec(.1);
    assert.ok(Math.abs(O.predkosc - przed) < 60, `${opis}: prędkość ${przed} → ${O.predkosc}`);
    if (droga <= 1000) assert.equal(O.stan[2].moc, 1, opis);
  }
  // prawdziwy szybki lot (hipercruise nad ringiem) gasi wszystko i nie zleca pracy
  const O = oknaMapy({ alfa: .1175 }), p = [...START];
  same(O, p, 2);
  const W = { wolno: true, wysokosc: 100, x: 0, y: 0, z: 0, naraz: false };
  let n = 0; for (let k = 0; k < 480; k++) { p[0] += 200000 / 240; if (O.krok(xyz(p), xyz(SLONCE), 1 / 240, W) && k > 48) n++; }
  assert.equal(n, 0, 'praca przy 200 km/s'); assert.ok(O.stan.every((s) => s.moc === 0));
});

test('Mapa Słońca: kawałek ustępuje zajętym klatkom przy każdym tempie, a okno i tak nadąża', () => {
  for (const fps of [60, 75, 120, 240]) {
    const { O, K, p } = nowe(.1175);
    zbierz(O, K, p);
    // co druga klatka zajęta: wolnych wystarcza na całą pracę
    const r = lot({ O, K, p, v: 1000, kat: .7, fps, sekund: 4, zajete: (k) => k % 2 === 1 });
    assert.equal(r.wZajetych, 0, `${fps} kl./s: kawałków w zajętych klatkach`);
    // przebudowa list miasta: 100 ms zajętych klatek co 2 s
    const blok = Math.round(.1 * fps), q = lot({ O, K, p, v: 1000, kat: .7, fps, sekund: 8, zajete: (k) => k % (2 * fps) < blok, poKlatce: () => { for (const s of O.stan.slice(1)) assert.ok(s.moc === 1 && Math.min(s.zakres[1] - s.zakres[0], s.zakres[3] - s.zakres[2]) > 1.97 * s.polowa, `${fps} kl./s, poziom ${s.nr}: ${s.zakres.map(Math.round)}`); } });
    assert.ok(q.wZajetych <= .25 * 4 * blok, `${fps} kl./s: ${q.wZajetych} kawałków w ${4 * blok} zajętych klatkach`);
  }
});

test('Mapa Słońca: po skoku w miejsce, gdzie miasto dopiero się buduje, mapa nie czeka na wolne klatki', () => {
  for (const fps of [60, 240]) {
    const { O, K, p } = nowe(.1175); let rzadki = Infinity, wszystkie = Infinity;
    zbierz(O, K, p); p[0] += 90000;
    lot({ O, K, p, v: 0, kat: 0, fps, sekund: 6, zajete: 1.1, poKlatce: (k) => { if (O.stan[3].moc === 1) rzadki = Math.min(rzadki, k / fps); if (O.stan.every((s) => s.moc === 1)) wszystkie = Math.min(wszystkie, k / fps); } });
    assert.ok(rzadki < 1.7 && wszystkie < 5.5, `${fps} kl./s, wszystkie klatki zajęte: najrzadszy poziom po ${rzadki} s, komplet po ${wszystkie} s`);
  }
});

test('Mapa Słońca: obrót Słońca i powrót oka w trakcie pierwszego paska nie zostawiają w oknie obcej treści', () => {
  const L = (a) => ({ x: .6546 * Math.cos(a), y: .6546 * Math.sin(a), z: .756 }), W = { wolno: true, wysokosc: 100, x: 0, y: 0, z: 0, naraz: false };
  // epoka zmienia się po pierwszym kawałku
  { const O = oknaMapy({ alfa: .1175 }), K = karta(O), oko = { x: 0, y: 0, z: 0 };
    K.wykonaj(O.krok(oko, L(0), 1 / 240, W));
    for (let k = 0; k < 900; k++) { const z = O.krok(oko, L(.008), 1 / 240, W); if (z) K.wykonaj(z); }
    for (const s of O.stan) assert.ok(K.cale(s.okno), `poziom ${s.nr}: treść z innej epoki`); }
  // Oko odjeżdża dalej niż kawałek i wraca, zanim pierwszy pasek poziomu się skończy (klatka bez pracy pośrodku).
  for (let l = 0; l < ILE; l++) {
    const O = oknaMapy({ alfa: .1175 }), K = karta(O), S = { x: 0, y: 0, z: 1 }, Q = { ...W };
    let obok = 0, bylo = false;
    for (let k = 0; k < 1500; k++) {
      Q.wolno = obok !== 1;
      const z = O.krok({ x: obok > 0 ? 832 * POZIOMY[l] : 0, y: 0, z: 0 }, S, 1 / 240, Q);
      obok--;
      if (!z) continue;
      K.wykonaj(z);
      if (z.poziom === l && !bylo) { bylo = true; obok = 2; }
    }
    for (const s of O.stan) assert.ok(K.cale(s.okno), `powrót w poziomie ${l}, poziom ${s.nr}: niepoliczony blok`);
  }
});

test('Mapa Słońca: przy Słońcu w zenicie obrót osi u, v nie wyprowadza kernela poza rzadsze okno', () => {
  // Przesunięcie Słońca o .0011 rad obraca tu osie u i v o 90°. Okno 4,5 m stoi dalej, niż pozwala `naj` (jak spóźnione w locie),
  // więc poziom .5 m w nowych osiach częściowo wystaje poza nie.
  for (let kat = 0; kat < 6.28; kat += .3) for (const daleko of [false, true]) {
    const O = oknaMapy({ alfa: .1175 }), K = karta(O), p = { x: 0, y: 0, z: 0 }, W = { wolno: true, wysokosc: 100, x: 14000 * Math.cos(kat), y: 14000 * Math.sin(kat), z: 0, naraz: true };
    if (daleko) O.stan[2].naj = O.stan[2].polowa;
    for (let z = O.krok(p, { x: 0, y: 0, z: 1 }, 0, W); z; z = O.krok(p, { x: 0, y: 0, z: 1 }, 0, W)) K.wykonaj(z);
    W.naraz = false;
    for (let k = 0; k < 1200; k++) { const a = Math.min(.0011, k * 1e-5), z = O.krok(p, { x: a, y: 0, z: Math.sqrt(1 - a * a) }, 1 / 240, W); if (z) K.wykonaj(z); }   // `wykonaj` sprawdza, co czyta kernel
    if (!daleko) assert.ok(O.gotowe);
  }
});

test('Mapa Słońca: kernel nie sięga poza rzadsze okna, gdy te są spóźnione', () => {
  // szybki lot przy 60 klatkach, zajęte klatki, kamera miota się na boki, a Słońce obraca się tak, że wymiany idą bez przerwy
  const { O, K, p } = nowe(.117), obrot = (a) => jednostkowy(SLONCE[0] * Math.cos(a) - SLONCE[1] * Math.sin(a), SLONCE[0] * Math.sin(a) + SLONCE[1] * Math.cos(a), SLONCE[2]);
  zbierz(O, K, p);
  let t0 = 0;
  for (let k = 0; k < 12; k++) {
    const r = lot({ O, K, p, v: 1500, kat: k * 1.9, fps: 60, sekund: 1.5, zajete: .4, L: (t) => obrot(.002 * (t0 + t)), w: { x: k & 1 ? 12000 : -12000, y: k & 2 ? 9000 : -9000, z: -500 } });
    t0 += 1.5; assert.ok(r.kawalkow > 30);
  }
});

test('Mapa Słońca: harmonogram nie alokuje w klatce', async () => {
  const { O, p } = nowe(.117), W = { wolno: true, wysokosc: 100, x: 1500, y: 800, z: -300, naraz: false }, n = 4000, oko = xyz(p), L = xyz(SLONCE);
  const krok = (i) => { oko.x += 3.1; oko.y += 2.2; W.wolno = i % 3 !== 0; O.krok(oko, L, 1 / 240, W); };
  for (let i = 0; i < 20000; i++) krok(i);
  const b = await untilSteady(() => allocatedBytes(krok, n), (x) => x < 24 * n, { warm: () => { for (let i = 0; i < 4000; i++) krok(i); } });
  assert.ok(b < 24 * n, `${(b / n).toFixed(1)} B na klatkę`);
});
