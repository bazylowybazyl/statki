// TRASA TORU SZYBKIEGO RUCHU na ringu Terra Novy (czyste: bez three, DOM i okna; liczy to i worker fizyki, i obraz).
// Wymiary i odcinki: docs/nowa-gra/KONTRAKT-tor-ringu-planety21.md. Lustro `scripts/blender/tor21/wspolne/trasa.py`
// i `koncepcje/trasa/odcinki.py`: ta sama oś, te same numery przęseł, więc modele z Blendera stają bez poprawek.
//
// Droga `s` [m] biegnie po osi kanału od R01 w kierunku lotu, przęsło n zajmuje [n, n + 1) · krok. Wysokość `z` liczy się od
// płaszczyzny gry (0 = oś kanału miasta). Położenia są względem ŚRODKA RINGU w osiach sceny, jak `punktOrbity21`: kąt maleje
// z drogą, więc planeta jest po prawej. Tor działa na każdej planecie: wszystko wynika z `orbita`.
//
// ROZJAZDY (`rozjazdy: true`): na Akwedukcie pas główny ma zwrotnicę. Prosto jest miasto B, w prawo OBWÓD (`obwod21.js`): łuk nad planetą i
// wielki pas powrotny do miasta A. Droga na obwodzie to `S_OBWODU` + metry od rozjazdu, więc każdy, kto zna tylko `s`, woła te same `poza`,
// `os`, `limit` i `krok`; miejsce na ringu daje `sRingu(s)`. Pierwszy argument `krok` niesie wybór kierowcy (`wybor`: 'zjazd' — do miasta,
// inaczej dalej obwodem) i pierwszeństwo (`priorytet`: false — jedzie tempem zwykłego ruchu).
//
// POWRÓT z miasta B (`powrotB21.js`, też tylko z rozjazdami) ma drogę `S_POWROTU` + metry od Korony. Na końcu łuku obwodu przechodzi ona sama na
// `S_OBWODU`, więc od tego miejsca obie jazdy są tą samą. Ile zostało do końca jazdy, mówi zawsze `doKonca(s)`.
import { rozwiniecie21 } from '../ringStocznia/dzielnice21.js';
import { LUKI, utworzObwod } from './obwod21.js';
import { utworzLacznice } from './lacznice21.js';
import { KANAL_PRZY_KORONIE, utworzPowrot } from './powrotB21.js';
// jedne drzwi dla obrazu: stałe łącznic, iglicy i ruchu bierze stąd
export { RAMIE_PRZESEL } from './lacznice21.js';
export { IGLICA, ZA_KONCEM } from './obwod21.js';
export { MOST_POWROTU } from './powrotB21.js';
export { POLA as POLA_RUCHU, USTEPOWANIE } from './ruch21.js';
import { PAS_GRACZA, PASY_RUCHU, utworzRuch21 } from './ruch21.js';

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

/** Początek drogi na obwodzie: dalej niż obwód każdego ringu, więc droga na ringu i na obwodzie nigdy się nie pomylą. */
export const S_OBWODU = 1e8;
/** Start na obwodzie (narzędzia i zrzuty): `NA_OBWODZIE` + kilometry od rozjazdu zamiast numeru przęsła. */
export const NA_OBWODZIE = 1e5;
export const naObwodzie = (s) => s >= S_OBWODU / 2 && s < 1.5 * S_OBWODU;
/** Droga powrotu z miasta B: `S_POWROTU` + metry od Korony (ujemne: platforma dojeżdża na wierzchołek) i start na niej dla narzędzi. */
export const S_POWROTU = 2e8, NA_POWROCIE = 2e5;
export const naPowrocie = (s) => s >= 1.5 * S_OBWODU;
/**
 * Jazda z miasta B [m/s, m/s²]: rampa tak wolno, żeby dziób nie nurkował szybciej niż ok. 18°/s, tunel, most za Klifem, potem kop do prędkości wyjścia z łuku
 * obwodu. Drugi kop, przy kotwicy 509, jest już wspólny.
 */
export const RUCH_POWROTU = Object.freeze({ rampa: 2800, naRampie: 500, tunel: 26000, rozped: 7200, most: 34000, wyjscie: 60000, kop: 22000 });
/**
 * Jazda z rozjazdami [m/s, m]: `rozjazd` — prędkość na zwrotnicy i w łuku, `hamulec` — droga hamowania przed nią, `zjazd` — na początku zjazdu do
 * miasta A i droga hamowania przed nim. Kopy: na wyjściu z łuku do 60, przy kotwicy 509 do 90 km/s.
 */
export const RUCH_OBWODU = Object.freeze({ rozjazd: 36000, hamulec: 130000, wyjscie: 60000, najszybciej: 90000, kotwica: 510, kop: 22000, zjazd: 30000, hamulecZjazdu: 140000, koniec: 500 });

/** Skrajnia pasa głównego względem osi lotu [m] i osie małych pasów, które biegną także pod miastami. Ruch na pasach: `ruch21.js`. */
export const SKRAJNIA_TORU = Object.freeze({ bok: 1000, dol: -450, gora: 700 });
export const PASY_TORU = Object.freeze({ wewnetrzny: PASY_RUCHU.wewnetrzny, zewnetrzny: PASY_RUCHU.zewnetrzny });
/** Rodzaje statków na małych platformach i na wielkim pasie powrotnym. */
export const STATKI_TORU = Object.freeze(['jacht', 'liniowiec', 'kurier', 'fregata', 'niszczyciel']);
export const STATKI_WIELKIE = Object.freeze(['atlas', 'frachtowiec', 'pancernik', 'aquila']);

const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Klapa w dnie kanału miasta A, którą z szybu wynurzają się platformy kolejki: przęsło i otwór [m od jego początku]. Drogę liczy `naped/kolejkaToru.js`. */
export const KLAPA_KOLEJKI = Object.freeze({ przeslo: 153, od: 1000, do: 2050 });

export const odcinekToru = (n) => ODCINKI_TORU.find((w) => n >= w[0] && n < w[1]) ?? null;
/** Moduł Blendera, z którego pochodzi otoczenie przęsła `n`; null poza trasą. */
export const modulToru = (n) => KOTWICE_TORU[n] ?? odcinekToru(n)?.[3] ?? null;

/**
 * Trasa na danym ringu. `orbita` — plan z `planOrbity21`; `start` — miejsce [przęsła], w którym czeka platforma; `rozjazdy` — zwrotnica,
 * obwód i dodatkowe pasy.
 */
export function utworzTrase21(orbita, { start = PRZESLO_STARTU, rozjazdy = false } = {}) {
  const o = orbita, K = o.krok, { zespol } = rozwiniecie21(o);
  const sA = PRZESLO_BRAMY * K, sB = PRZESLO_KLIFU * K, sRampy = PRZESLO_RAMPY * K, sKorony = ZESPOL_KORONY * zespol, sStart = start < NA_OBWODZIE ? start * K : !rozjazdy ? PRZESLO_STARTU * K : start < NA_POWROCIE / 1.2 ? S_OBWODU + (start - NA_OBWODZIE) * 1000 : S_POWROTU + (start - NA_POWROCIE) * 1000;      // bez rozjazdów obwodu nie ma
  const dlRampy = sKorony - sRampy, ruch = utworzRuch21(K, { nowe: rozjazdy });
  const O = rozjazdy ? utworzObwod(o, sA) : null, sRozjazdu = O ? O.s0 : Infinity, sKonca = O ? S_OBWODU + O.koniec : Infinity;

  const wysokosc = (s) => Z_TORU * (gladko((s - sA) / ZEJSCIE) - gladko((s - sRampy) / dlRampy)) + 0;      // + 0: bez zera ujemnego
  /**
   * Oś lotu na drodze `s`: wy.z — wysokość [m], wy.kat — pochylenie [rad], dodatnie = wznoszenie. Pochylenie to cięciwa pod
   * platformą, nie styczna: styczna wchodzi na rampę z prędkością obrotu 16°/s od razu, a długa platforma rozkłada to na 0,6 s.
   * Czytają je okręt, obraz platformy i kamera. Na Koronie zostaje z niej 1,3°, które wyrównują dysze okrętu (`naped/tor.js`).
   */
  function os(s, wy) {
    if (naObwodzie(s)) { O.poza(s - S_OBWODU, 0, 0, _os); wy.z = _os.z; wy.kat = _os.kat; return wy; }
    if (naPowrocie(s)) { const w = s - S_POWROTU; if (P.naMoscie(w)) { P.poza(w, 0, 0, _os); wy.z = _os.z; wy.kat = _os.kat; } else { os(P.naRing(w), wy); wy.kat = -wy.kat; } return wy; }
    wy.z = wysokosc(s);
    wy.kat = Math.atan((wysokosc(s + POL_PLATFORMY) - wysokosc(s - POL_PLATFORMY)) / (2 * POL_PLATFORMY));
    return wy;
  }

  const _os = { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 };

  /**
   * Poza rzeczy, która jedzie po torze: `bok` od osi (kosmos +), `nad` osią. pasBoczny — tor prosty na Z_TORU, bez zejścia i rampy.
   * wy: x, y, z (względem środka ringu, scena), kurs (yaw dzioba), kat (pochylenie) i przechyl (na prawą burtę, tylko na obwodzie).
   */
  function poza(s, bok, nad, wy, pasBoczny = false) {
    if (naObwodzie(s)) return O.poza(s - S_OBWODU, bok, nad, wy);
    if (naPowrocie(s)) return P.poza(s - S_POWROTU, bok, nad, wy);
    if (pasBoczny) { wy.z = Z_TORU; wy.kat = 0; } else os(s, wy);
    const a = o.kat - s / o.r, c = Math.cos(a), t = Math.sin(a), sk = Math.sin(wy.kat);
    // przód stycznej to (sin a, −cos a); „nad” idzie prostopadle do pochylonej osi
    wy.x = (o.r + bok) * c - nad * sk * t;
    wy.y = (o.r + bok) * t + nad * sk * c;
    wy.z += nad * Math.cos(wy.kat);
    wy.kurs = a - Math.PI / 2; wy.przechyl = 0;
    return wy;
  }
  /** Droga na ringu pod punktem `s`: na obwodzie rzut na oś ringu, poza nim to samo `s`. */
  const sRingu = (s) => (naObwodzie(s) ? O.naRing(s - S_OBWODU) : naPowrocie(s) ? P.naRing(s - S_POWROTU) : s);

  // ── Za Koroną ──
  const sPustych = sKorony + dlRampy, naSzynie = (s) => wysokosc(s) + Z_TORU * gladko((s - sKorony) / dlRampy);
  const P = O ? utworzPowrot(o, { sKorony, sPasa: O.sPowrotu, szyna: naSzynie, zPasow: Z_TORU }) : null, sPrzejscia = P ? S_POWROTU + P.koniec : Infinity;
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
  /** Poza pustej platformy `nad` osią szyny (układ jak w `poza`), także na końcu obwodu. */
  function pozaPustej(s, nad, wy) {
    if (naObwodzie(s)) return O.pozaPustej(s - S_OBWODU, nad, wy);
    if (naPowrocie(s)) return P.poza(s - S_POWROTU, 0, nad, wy);
    osPustej(s, wy);
    const a = o.kat - s / o.r, c = Math.cos(a), t = Math.sin(a), sk = Math.sin(wy.kat);
    wy.x = o.r * c - nad * sk * t; wy.y = o.r * t + nad * sk * c; wy.z += nad * Math.cos(wy.kat); wy.kurs = a - Math.PI / 2; wy.przechyl = 0;
    return wy;
  }

  const sHamulca = RUCH_TORU.do * K, zbiega = (v0, v1, x) => Math.sqrt(v1 * v1 + (v0 * v0 - v1 * v1) * Math.min(1, Math.max(0, x)));
  /** Największa prędkość dozwolona w punkcie `s`: hamowanie przed zwrotnicą i przed miastem, łuk obwodu, tunel, rampa i zjazd do miasta A. */
  function limit(s) {
    const R = RUCH_TORU, Q = RUCH_OBWODU, zb = (v0, v1, a, b) => zbiega(v0, v1, (b - s) / (b - a));
    if (naObwodzie(s)) {
      const u = s - S_OBWODU;
      if (u < uWyjscia) return Q.rozjazd;
      return u < O.uZjazdu ? Q.zjazd + (Q.najszybciej - Q.zjazd) * Math.min(1, (O.uZjazdu - u) / Q.hamulecZjazdu) : zbiega(Q.zjazd, Q.koniec, (O.koniec - u) / (O.koniec - O.uZjazdu));
    }
    if (naPowrocie(s)) { const w = s - S_POWROTU, V = RUCH_POWROTU; return w < dlRampy ? V.rampa : w < sKorony - sB ? V.tunel : w < P.wPasa ? V.most : Q.najszybciej; }
    if (s < sHamulca) {
      const v = R.tunel + (R.najszybciej - R.tunel) * Math.min(1, (sHamulca - s) / R.hamulec);
      return O ? Math.min(v, s < sRozjazdu ? Q.rozjazd + (R.najszybciej - Q.rozjazd) * Math.min(1, (sRozjazdu - s) / Q.hamulec) : Q.rozjazd) : v;
    }
    return s < sRampy ? zb(R.tunel, R.rampa, sRampy - R.hamowanie, sRampy) : zb(R.rampa, R.koniec, sRampy, sKorony);
  }

  // Etapy napędu z progami w metrach drogi: na trasie i na obwodzie (wyjście z łuku, potem kotwica 509 widziana od drugiej strony).
  const uWyjscia = O ? O.uProstuje + .8 * LUKI.przejscie : 0, etapyTrasy = RUCH_TORU.etapy.map((e) => ({ ...e, od: e.od * K }));
  const uKotwicy = () => { let a = O.uPowrotu, b = O.uZjazdu; while (b - a > 1) { const m = (a + b) / 2; if (O.naRing(m) > RUCH_OBWODU.kotwica * K) a = m; else b = m; } return S_OBWODU + a; };
  const etapyObwodu = O ? [{ od: S_OBWODU, v: RUCH_OBWODU.rozjazd, a: 7200, kop: false }, { od: S_OBWODU + uWyjscia, v: RUCH_OBWODU.wyjscie, a: RUCH_OBWODU.kop, kop: true }, { od: uKotwicy(), v: RUCH_OBWODU.najszybciej, a: RUCH_OBWODU.kop, kop: true }] : [];
  const V = RUCH_POWROTU, etapyPowrotu = P ? [{ od: 0, v: V.rampa, a: V.naRampie, kop: false }, { od: S_POWROTU + dlRampy, v: V.tunel, a: V.rozped, kop: false }, { od: S_POWROTU + sKorony - sB, v: V.most, a: V.rozped, kop: false }, { od: S_POWROTU + P.wPasa, v: V.wyjscie, a: V.kop, kop: true }] : [];
  const etapy = (s) => (naObwodzie(s) ? etapyObwodu : naPowrocie(s) ? etapyPowrotu : etapyTrasy);

  /** Prędkość po kroku `dt` samego napędu: pasmo etapu, w którym jest `v`, o ile platforma minęła jego kotwicę. */
  function napedz(s, v, dt) {
    const E = etapy(s);
    for (let i = 0, v0 = 0; i < E.length && s >= E[i].od; v0 = E[i++].v) {
      const e = E[i], q = (v - v0) / (e.v - v0);
      if (q < 1) return Math.min(e.v, v + e.a * (e.kop ? (.35 + .65 * Math.min(1, q / .08)) * (1 - .75 * q) : 1) * dt);
    }
    return v;
  }
  /** Droga do następnego kopa [m] i prędkość, od której on działa: wy.droga (Infinity, gdy żadnego już nie będzie), wy.v. */
  function nastepnyKop(s, wy) {
    const E = etapy(s);
    wy.droga = Infinity; wy.v = 0;
    for (let i = 1; i < E.length; i++) if (E[i].kop && s < E[i].od) { wy.droga = E[i].od - s; wy.v = E[i - 1].v; break; }
    return wy;
  }

  /** Gdzie kończy się jazda, na której jest `s`: Korona miasta B albo zjazd przed Bramą miasta A (tam kończy się też powrót). */
  const koniecJazdy = (s) => (naObwodzie(s) || naPowrocie(s) ? sKonca : sKorony);
  /** Ile drogi zostało do końca jazdy [m]; ujemne za nim. */
  const doKonca = (s) => (naPowrocie(s) ? sPrzejscia - s + O.koniec - O.uPowrotu : koniecJazdy(s) - s);
  /** Czy okręt puszczony tutaj na postoju znajdzie się w kanale miasta. */
  const wKanale = (s) => (naPowrocie(s) ? s < S_POWROTU + KANAL_PRZY_KORONIE : s <= sA || s >= koniecJazdy(s));
  /** Najszybciej, ile pozwala zwykły ruch, gdy gracz nie ma pierwszeństwa. */
  const zwyklyRuch = (s) => (s > PAS_GRACZA.od * K && s < PAS_GRACZA.do * K ? .97 * ruch.predkosc('wewnetrzny', s) : Infinity);

  /** Droga po kroku z `bylo` do `s`: za zwrotnicą przechodzi na obwód, chyba że kierowca wybrał 'zjazd', a powrót z miasta B na końcu łuku. Woła to każdy, kto przesuwa platformę, także hamowanie. */
  const naZwrotnicy = (bylo, s, wybor) => (naPowrocie(s) ? (s < sPrzejscia ? s : s - sPrzejscia + S_OBWODU + O.uPowrotu) : bylo <= sRozjazdu && s > sRozjazdu && wybor !== 'zjazd' ? s + S_OBWODU - sRozjazdu : s);

  /**
   * Krok jazdy: stan { s, v, wybor?, priorytet? } → nowa droga i prędkość (napęd etapu, potem limit). Na zwrotnicy droga przechodzi na obwód, chyba
   * że kierowca wybrał 'zjazd'. True, gdy platforma dojechała do końca.
   */
  function krok(stan, dt) {
    let v = Math.min(napedz(stan.s, stan.v, dt), limit(stan.s + stan.v * dt));
    if (stan.priorytet === false) v = Math.min(v, Math.max(zwyklyRuch(stan.s), stan.v - 9000 * dt));
    const bylo = stan.s; stan.s += (stan.v + v) / 2 * dt;
    stan.v = v;
    stan.s = naZwrotnicy(bylo, stan.s, stan.wybor);
    if (doKonca(stan.s) > 0) return false;
    stan.s = koniecJazdy(stan.s); stan.v = RUCH_TORU.koniec;
    return true;
  }

  /** Czas od startu do końca jazdy [s]; `wybor` — kierunek na zwrotnicy. */
  function czasPrzejazdu(dt = 1 / 60, wybor = 'zjazd', od = sStart) {
    const st = { s: od, v: 0, wybor };
    let t = 0;
    while (!krok(st, dt) && t < 600) t += dt;
    return t;
  }

  return Object.freeze({ o, start, sStart, sA, sB, sZejscia: sA + ZEJSCIE, sRampy, sKorony, sPustych, os, poza, osPustej, pozaPustej, limit, nastepnyKop, krok, naZwrotnicy, czasPrzejazdu, koniecJazdy, doKonca, wKanale, sRingu,
    ruch, obwod: O, powrot: P, lacznice: O ? utworzLacznice(K) : null, sRozjazdu, przeslo: (s) => Math.floor(sRingu(s) / K), srodek: (n) => (n + .5) * K });
}
