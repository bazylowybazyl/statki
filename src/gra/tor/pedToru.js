// EFEKT PĘDU NA TORZE (moduł czysty): z migawki toru (`fiz.torStan`) liczy raz na klatkę jeden stan, z którego biorą kamera, obraz toru,
// światła, pył i rozmycie. Wszystko narasta i gaśnie; nic nie zależy od liczby klatek na sekundę.
//
//   ped      0…1  sama prędkość: przy 30 km/s prawie nic, przy 60 ok. połowy, przy 90 pełnia
//   ladunek  0…1  przed kopem: cewki ładują się falą, która biegnie przed okręt
//   pchniecie 0…1 kop; hamulec 0…1 — mocne hamowanie magnetyczne
//   kopWiek  [s] od początku ostatniego kopa: fala refrakcji i zapłon toru
export const PRZELACZNIK_PEDU = Object.freeze({
  id: 'pedToru', nazwa: 'Efekt pędu na torze', krotko: 'pęd toru',
  opis: 'Tor szybkiego ruchu: ładowanie cewek przed kopem, szarpnięcie kamery, smugi pyłu wzdłuż szyn, światło na kadłubie i żar hamulców.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'wylaczony', etykieta: 'wyłączony' }),
    Object.freeze({ wartosc: 'umiarkowany', etykieta: 'umiarkowany' }),
    Object.freeze({ wartosc: 'mocny', etykieta: 'mocny' })
  ]),
  domyslna: 'mocny', tryb: 'naZywo'
});
export const SILA_PEDU = Object.freeze({ wylaczony: 0, umiarkowany: .5, mocny: 1 });

export const PED_TORU = Object.freeze({
  od: 20000, pelny: 90000,         // [m/s] zakres pędu
  ladowanie: 1.8,                  // [s] przed kopem
  kop: 9000, kopPelny: 17000,      // [m/s²] od jakiego przyspieszenia to kop i przy jakim jest pełny
  hamuje: 6000, hamujePelny: 26000,
  fov: [9, 12, -6],                // [°] dokładane do pola widzenia: pęd, kop, hamowanie (na hamowaniu kadr się zwęża)
  cofniecie: [-280, 760, -420],    // [m] oko za swoim miejscem: w biegu podchodzi, przy kopie zostaje, przy hamowaniu dogania okręt
  drzenie: [5, 13, 11],            // [m] pęd, kop, hamowanie
  sprezyna: 6.5                    // [1/s] kamery
});

/** Zawijanie dróg efektu [m]: wspólna wielokrotność pudła smug, odstępu pulsów i świateł, więc zawinięcia nie widać. */
const OKRES = 26880000;
const T0 = PED_TORU, przytnij = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), gladko = (t) => { t = przytnij(t); return t * t * (3 - 2 * t); };
const goni = (x, cel, dt, wzrost, spadek) => cel + (x - cel) * Math.exp(-dt / (cel > x ? wzrost : spadek));

/** Stan efektu. `kadr` bierze kamera (`kadrPedu` w kadrToru.js): `fov` [°] i `cofniecie`, `bok`, `gora` [m]. */
export function utworzPed() {
  return { sila: 1, ped: 0, ladunek: 0, pchniecie: 0, hamulec: 0, kopWiek: 1e3, kopy: 0, czas: 0, v: 0, s: 0,
    bieg: 0, faza: 0, swiatlo: 0, kadr: { fov: 0, cofniecie: 0, bok: 0, gora: 0, vFov: 0, vCof: 0 }, _k: { droga: 0, v: 0 }, _kopnal: false };
}

/**
 * Krok raz na klatkę. `st` — migawka toru albo null, `wolna` — wolna kamera (Alt): jej kadr efekt zostawia w spokoju.
 * `bieg` [m] to droga przebyta przez tor pod okrętem (smugi), `faza` [m] — czoło fali ładowania przed okrętem, `swiatlo` [m] — miejsce
 * świateł przesuwających się po kadłubie: ich tempo ma sufit, bo prawdziwe (47 na sekundę) byłoby migotaniem.
 */
export function krokPedu(P, st, trasa, dt, wolna = false) {
  if (!(dt > 0)) return P;
  const jedzie = !!st?.trzyma && st.v > 0, v = jedzie ? st.v : 0, a = jedzie ? st.a || 0 : 0, k = P._k;
  P.czas += dt; P.v = v; if (st?.trzyma) P.s = st.s;      // droga z migawki: po niej kamera poznaje obwód
  P.ped = goni(P.ped, jedzie ? gladko((v - T0.od) / (T0.pelny - T0.od)) : 0, dt, .12, .25);
  let lad = 0;
  if (jedzie && !st.hamuje) {
    trasa.nastepnyKop(st.s, k);
    if (v > .8 * k.v) lad = gladko(1 - k.droga / v / T0.ladowanie);
  }
  P.ladunek = goni(P.ladunek, lad, dt, .1, .22);
  const pch = gladko((a - T0.kop) / (T0.kopPelny - T0.kop));
  P.pchniecie = goni(P.pchniecie, pch, dt, .07, .45);
  P.hamulec = goni(P.hamulec, gladko((-a - T0.hamuje) / (T0.hamujePelny - T0.hamuje)), dt, .14, .4);
  P.kopWiek += dt;
  if (pch > .3 && !P._kopnal) { P._kopnal = true; P.kopWiek = 0; P.kopy++; } else if (pch < .01) P._kopnal = false;
  P.bieg = (P.bieg + v * dt) % OKRES;
  P.faza = (P.faza + (8000 + 6000 * P.ladunek) * dt) % OKRES;
  P.swiatlo = (P.swiatlo + Math.min(v, 2300 + 1500 * P.pchniecie) * dt) % OKRES;

  // Kamera: sprężyna krytyczna, więc kop ciągnie ją za sobą, zamiast przestawiać.
  const q = P.kadr, w = wolna ? 0 : P.sila, F = T0.fov, C = T0.cofniecie, D = T0.drzenie, om = T0.sprezyna;
  const fov = w * (F[0] * P.ped + F[1] * P.pchniecie + F[2] * P.hamulec), cof = w * (C[0] * P.ped + C[1] * P.pchniecie + C[2] * P.hamulec);
  const e = Math.exp(-om * dt); let x = q.fov - fov, u = (q.vFov + om * x) * dt; q.vFov = (q.vFov - om * u) * e; q.fov = fov + (x + u) * e;
  x = q.cofniecie - cof; u = (q.vCof + om * x) * dt; q.vCof = (q.vCof - om * u) * e; q.cofniecie = cof + (x + u) * e;
  const A = w * (D[0] * P.ped * P.ped + D[1] * P.pchniecie + D[2] * P.hamulec), t = P.czas;
  q.bok = A * (.5 * Math.sin(t * 41.3) + .3 * Math.sin(t * 67.9 + 1.3) + .35 * Math.sin(t * 11.7 + .4));
  q.gora = A * (.5 * Math.sin(t * 47.1 + 2.1) + .3 * Math.sin(t * 73.3 + .7) + .3 * Math.sin(t * 13.9 + 1.9)) * .8;
  return P;
}

/**
 * Ile razy dłuższa ma być migawka rozmycia. Przęsła powtarzają się co `krok` metrów, więc gdy klatka przejeżdża ich trzecią część
 * i więcej, zdają się stać albo cofać. Migawka rośnie wtedy do całego przęsła i rytm znika w ciągłej smudze. Przy 144–240 kl./s
 * klatka jest krótsza i prawie nic się nie zmienia. `bazowa` — droga w zwykłej migawce [m] z siłą wybraną w F2.
 */
export function migawkaToru(v, klatka, krok, bazowa, ped = 0) {
  if (!(v > 0 && bazowa > 0)) return 1;
  const w = gladko((v * klatka / krok - .28) / .24), droga = Math.max(bazowa * (1 + .35 * ped), krok * w);
  return Math.min(4, Math.max(1, droga / bazowa));
}
