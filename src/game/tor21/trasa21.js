// TRASA TORU SZYBKIEGO RUCHU na ringu Terra Novy (czyste: bez three, DOM i okna; liczy to i worker fizyki, i obraz).
// Wymiary i odcinki: docs/nowa-gra/KONTRAKT-tor-ringu-planety21.md. Lustro `scripts/blender/tor21/wspolne/trasa.py`
// i `koncepcje/trasa/odcinki.py`: ta sama oś, te same numery przęseł, więc modele z Blendera stają bez poprawek.
//
// Droga `s` [m] biegnie po osi kanału od R01 w kierunku lotu, przęsło n zajmuje [n, n + 1) · krok. Wysokość `z` liczy się od
// płaszczyzny gry (0 = oś kanału miasta). Położenia są względem ŚRODKA RINGU w osiach sceny, jak `punktOrbity21`: kąt maleje
// z drogą, więc planeta jest po prawej. Tor działa na każdej planecie: wszystko wynika z `orbita`.
import { rozwiniecie21 } from '../ringStocznia/dzielnice21.js';

export const Z_TORU = -3600;
/** (pierwsze przęsło, przęsło za ostatnim, otoczenie, moduł Blendera, pod miastem). */
export const ODCINKI_TORU = Object.freeze([
  [160, 239, 'grzbiet', 'o_grzbiet', false], [239, 398, 'struna', 'o_struna', false], [398, 509, 'akcelerator', 'o_akcelerator', false],
  [509, 747, 'struna', 'o_struna', false], [747, 858, 'akwedukt', 'o_akwedukt', false], [858, 973, 'struna', 't_struna', true],
  [973, 997, 'akwedukt', 't_akwedukt', true], [997, 1040, 'akwedukt', 't_akwedukt', true]
]);
/** Przęsła graniczne z kotwicą albo bramą (972) i moduł, który je buduje. */
export const KOTWICE_TORU = Object.freeze({ 239: 'kotwice', 397: 'kotwice', 509: 'kotwice', 746: 'kotwice', 972: 't_struna' });
export const PRZESLO_RAMPY = 997;
/** Krawędzie miast przy torze i początek szyn w kanale miasta A [przęsła]. */
export const PRZESLO_BRAMY = 160, PRZESLO_KLIFU = 858, PRZESLO_WYRZUTNI = 157;
/** Platforma czeka w wyrzutni 2900 m przed Bramą (`OKRET_START` w `trasa.py`): między drugą a trzecią parą jarzm. */
export const PRZESLO_STARTU = 158.4672;
/** Korona zespołu 13: nad nią kończy się rampa. */
const ZESPOL_KORONY = 13, ZEJSCIE = 60000;
/** Pół rozstawu płaszczek pod platformą Atlasa [m]: tyle przed i za środkiem opiera się ona na szynie. */
export const POL_PLATFORMY = 800;

/**
 * Ruch platformy [m/s, m/s², m]. Etapy: od którego przęsła wolno jechać do prędkości `v`. Pierwszy to jarzma wyrzutni w kanale
 * (okręt mija Bramę przy ok. 4 km/s), drugi — równy rozpęd na zejściu, dwa
 * następne to kopy przy kotwicach (239 i 509): `pchniecie` szczytu, które słabnie do końca etapu, razem ok. 2,6 s. Pasmo kopa zależy
 * od prędkości, więc po S i W okręt dostaje oba kopy jeszcze raz tam, gdzie akurat jest. Hamowanie przed miastem kończy się na
 * przęśle `do` i maleje razem z prędkością (droga `hamulec`), a `hamowanie` to droga hamowania w tunelu.
 */
export const RUCH_TORU = Object.freeze({
  etapy: Object.freeze([
    Object.freeze({ od: 0, v: 4000, a: 2700, kop: false }),
    Object.freeze({ od: PRZESLO_BRAMY, v: 30000, a: 7200, kop: false }),
    Object.freeze({ od: 239, v: 60000, a: 22000, kop: true }),
    Object.freeze({ od: 509, v: 90000, a: 22000, kop: true })
  ]),
  najszybciej: 90000, tunel: 26000, do: 851, hamulec: 150000, rampa: 2500, koniec: 500, hamowanie: 89000
});

/** Skrajnia pasa głównego względem osi lotu [m] i pasy boczne: oś Y (planeta −, kosmos +), zwrot, prędkość [m/s]. */
export const SKRAJNIA_TORU = Object.freeze({ bok: 1000, dol: -450, gora: 700 });
export const PASY_TORU = Object.freeze({
  wewnetrzny: Object.freeze({ y: -1550, zwrot: 1, v: 25500, okres: 240000, sloty: 16 }),
  zewnetrzny: Object.freeze({ y: 1550, zwrot: -1, v: 28000, okres: 240000, sloty: 8 })
});
/** Rodzaje statków na platformach i ich udział w ruchu. */
export const STATKI_TORU = Object.freeze(['jacht', 'liniowiec', 'kurier', 'fregata', 'niszczyciel']);
const LOS_STATKU = Object.freeze([0, 0, 0, 1, 1, 2, 2, 3, 0, 4, 1, 0, 2, 0, 1, 3]);

const los = (a) => { a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d); a = Math.imul(a ^ (a >>> 12), 0x297a2d39); return ((a ^ (a >>> 15)) >>> 0) / 4294967296; };
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Klapa w dnie kanału miasta A, którą z szybu wynurzają się platformy kolejki: przęsło i otwór [m od jego początku]. Drogę liczy `naped/kolejkaToru.js`. */
export const KLAPA_KOLEJKI = Object.freeze({ przeslo: 153, od: 1000, do: 2050 });

export const odcinekToru = (n) => ODCINKI_TORU.find((w) => n >= w[0] && n < w[1]) ?? null;
/** Moduł Blendera, z którego pochodzi otoczenie przęsła `n`; null poza trasą. */
export const modulToru = (n) => KOTWICE_TORU[n] ?? odcinekToru(n)?.[3] ?? null;

/**
 * Trasa na danym ringu. `orbita` — plan z `planOrbity21`; `start` — miejsce [przęsła], w którym czeka platforma.
 */
export function utworzTrase21(orbita, { start = PRZESLO_STARTU } = {}) {
  const o = orbita, K = o.krok, { zespol } = rozwiniecie21(o);
  const sA = PRZESLO_BRAMY * K, sB = PRZESLO_KLIFU * K, sRampy = PRZESLO_RAMPY * K, sKorony = ZESPOL_KORONY * zespol, sStart = start * K;
  const dlRampy = sKorony - sRampy;

  const wysokosc = (s) => Z_TORU * (gladko((s - sA) / ZEJSCIE) - gladko((s - sRampy) / dlRampy)) + 0;      // + 0: bez zera ujemnego
  /**
   * Oś lotu na drodze `s`: wy.z — wysokość [m], wy.kat — pochylenie [rad], dodatnie = wznoszenie. Pochylenie to cięciwa pod
   * platformą, nie styczna: styczna wchodzi na rampę z prędkością obrotu 16°/s od razu, a długa platforma rozkłada to na 0,6 s.
   * Czytają je okręt, obraz platformy i kamera. Na Koronie zostaje z niej 1,3°, które wyrównują dysze okrętu (`naped/tor.js`).
   */
  function os(s, wy) {
    wy.z = wysokosc(s);
    wy.kat = Math.atan((wysokosc(s + POL_PLATFORMY) - wysokosc(s - POL_PLATFORMY)) / (2 * POL_PLATFORMY));
    return wy;
  }

  /**
   * Poza rzeczy, która jedzie po torze: `bok` od osi (kosmos +), `nad` osią. pasBoczny — tor prosty na Z_TORU, bez zejścia i rampy.
   * wy: x, y, z (względem środka ringu, scena), kurs (yaw dzioba) i kat (pochylenie).
   */
  function poza(s, bok, nad, wy, pasBoczny = false) {
    if (pasBoczny) { wy.z = Z_TORU; wy.kat = 0; } else os(s, wy);
    const a = o.kat - s / o.r, c = Math.cos(a), t = Math.sin(a), sk = Math.sin(wy.kat);
    // przód stycznej to (sin a, −cos a); „nad” idzie prostopadle do pochylonej osi
    wy.x = (o.r + bok) * c - nad * sk * t;
    wy.y = (o.r + bok) * t + nad * sk * c;
    wy.z += nad * Math.cos(wy.kat);
    wy.kurs = a - Math.PI / 2;
    return wy;
  }

  // ── Za Koroną ──
  const sPustych = sKorony + dlRampy, naSzynie = (s) => wysokosc(s) + Z_TORU * gladko((s - sKorony) / dlRampy);
  /**
   * Szyna za Koroną: rampa odbita względem Korony, z powrotem pod dno kanału, na Z_TORU w `sPustych`. Odjeżdża nią pusta platforma. Okręt i kamera
   * czytają `os`, bo za Koroną lecą już poziomo. Przód cięciwy schodzi na opadającą szynę stopniowo, więc przy puszczeniu platforma nie zmienia pochylenia.
   */
  function osPustej(s, wy) {
    const w = gladko((s - sKorony) / POL_PLATFORMY), przod = s + POL_PLATFORMY;
    wy.z = naSzynie(s);
    wy.kat = Math.atan((wysokosc(przod) * (1 - w) + naSzynie(przod) * w - naSzynie(s - POL_PLATFORMY)) / (2 * POL_PLATFORMY));
    return wy;
  }
  /** Poza pustej platformy `nad` osią szyny (układ jak w `poza`). */
  function pozaPustej(s, nad, wy) {
    osPustej(s, wy);
    const a = o.kat - s / o.r, c = Math.cos(a), t = Math.sin(a), sk = Math.sin(wy.kat);
    wy.x = o.r * c - nad * sk * t; wy.y = o.r * t + nad * sk * c; wy.z += nad * Math.cos(wy.kat); wy.kurs = a - Math.PI / 2;
    return wy;
  }

  const sHamulca = RUCH_TORU.do * K;
  /** Największa prędkość dozwolona w punkcie `s`: hamowanie przed miastem, w tunelu i na rampie. */
  function limit(s) {
    const R = RUCH_TORU, zb = (v0, v1, a, b) => Math.sqrt(v1 * v1 + (v0 * v0 - v1 * v1) * Math.min(1, Math.max(0, (b - s) / (b - a))));
    if (s < sHamulca) return R.tunel + (R.najszybciej - R.tunel) * Math.min(1, (sHamulca - s) / R.hamulec);
    return s < sRampy ? zb(R.tunel, R.rampa, sRampy - R.hamowanie, sRampy) : zb(R.rampa, R.koniec, sRampy, sKorony);
  }

  /** Prędkość po kroku `dt` samego napędu: pasmo etapu, w którym jest `v`, o ile platforma minęła jego kotwicę. */
  function napedz(s, v, dt) {
    const E = RUCH_TORU.etapy;
    for (let i = 0, v0 = 0; i < E.length && s >= E[i].od * K; v0 = E[i++].v) {
      const e = E[i], q = (v - v0) / (e.v - v0);
      if (q < 1) return Math.min(e.v, v + e.a * (e.kop ? (.35 + .65 * Math.min(1, q / .08)) * (1 - .75 * q) : 1) * dt);
    }
    return v;
  }
  /** Droga do następnego kopa [m] i prędkość, od której on działa: wy.droga (Infinity, gdy żadnego już nie będzie), wy.v. */
  function nastepnyKop(s, wy) {
    const E = RUCH_TORU.etapy;
    wy.droga = Infinity; wy.v = 0;
    for (let i = 1; i < E.length; i++) if (E[i].kop && s < E[i].od * K) { wy.droga = E[i].od * K - s; wy.v = E[i - 1].v; break; }
    return wy;
  }

  /** Krok jazdy: stan { s, v } → nowa droga i prędkość (napęd etapu, potem limit). True, gdy platforma dojechała do Korony. */
  function krok(stan, dt) {
    const v = Math.min(napedz(stan.s, stan.v, dt), limit(stan.s + stan.v * dt));
    stan.s += (stan.v + v) / 2 * dt;
    stan.v = v;
    if (stan.s < sKorony) return false;
    stan.s = sKorony; stan.v = RUCH_TORU.koniec;
    return true;
  }

  /** Czas od startu do Korony [s]. */
  function czasPrzejazdu(dt = 1 / 60) {
    const st = { s: sStart, v: 0 };
    let t = 0;
    while (!krok(st, dt) && t < 600) t += dt;
    return t;
  }

  /**
   * Statki na pasie bocznym w oknie [s0, s1] w chwili `czas` [s]. Wzór powtarza się co `okres` drogi i jedzie razem, a każdy
   * statek kołysze się o ±900 m, więc odstępy żyją, ale nikt na nikogo nie wpada. `zapis(s, rodzaj, ziarno)`; zwraca liczbę.
   */
  function pojazdy(pas, czas, s0, s1, zapis) {
    const P = PASY_TORU[pas], ruch = P.zwrot * P.v * czas, co = P.okres / P.sloty;
    let n = 0;
    for (let i = Math.ceil((s0 - 900 - ruch) / co - 1); ; i++) {
      const slot = i - P.sloty * Math.floor(i / P.sloty), z = slot * 2 + (P.zwrot > 0 ? 1 : 0) + 101;
      const s = i * co + (los(z) - .5) * (co - 4200) + 900 * Math.sin(czas * (.11 + .1 * los(z + 57)) + 6.28 * los(z + 91)) + ruch;
      if (i * co + ruch > s1 + co) break;
      if (s < s0 || s > s1) continue;
      zapis(s, STATKI_TORU[LOS_STATKU[(slot * 7 + (P.zwrot > 0 ? 0 : 5)) % LOS_STATKU.length]], z); n++;
    }
    return n;
  }

  return Object.freeze({ o, start, sStart, sA, sB, sZejscia: sA + ZEJSCIE, sRampy, sKorony, sPustych, os, poza, osPustej, pozaPustej, limit, nastepnyKop, krok, czasPrzejazdu, pojazdy,
    przeslo: (s) => Math.floor(s / K), srodek: (n) => (n + .5) * K });
}
