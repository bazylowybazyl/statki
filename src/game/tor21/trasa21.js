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
//
// DROGA JEST LISTĄ ODCINKÓW: `s` = numer × 1e8 + metry w stronę jazdy (`nrDrogi`), a wszystko, o co pyta reszta gry, jest polem odcinka z tabeli `D`.
// 0 to ring, 1 obwód, 2 powrót z miasta B. Następne (kolej w mieście A) dokłada `siec21.js` przez opcję `siec`: ten plik ich nie zna.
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
export const naPowrocie = (s) => s >= 1.5 * S_OBWODU && s < 2.5 * S_OBWODU;
/** Numer odcinka drogi `s`. Metry odcinka mogą być ujemne albo sięgać za jego koniec, byle nie dalej niż pół pasma. */
export const PASMO_DROGI = S_OBWODU;
export const nrDrogi = (s) => (s >= PASMO_DROGI / 2 ? Math.floor(s / PASMO_DROGI + .5) : 0);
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
 * obwód i dodatkowe pasy; `siec` — funkcja z `siec21.js`, która dokłada odcinki kolei w mieście A (tylko z rozjazdami).
 *
 * ODCINEK DROGI: { nr, id, zwrot (+1 z rosnącą drogą ringu), koniec (droga, w której kończy się jazda), os(u, wy), poza(u, bok, nad, wy), pozaPustej(u, nad, wy),
 * naRing(u), limit(u, wyjscie), etapy, dalej(bylo, u, wybor, wyjscie) → droga po zwrotnicy, doKonca(u, wyjscie), wKanale(u), konczy: null | 'kanal' — czy tu puszcza
 * się okręt, pusta: { rodzaj: 'zjazd' | 'staje', znika } — co potem robi platforma }. Odcinki sieci mają też własny krok(stan, dt), strop(u), nazwa(u), wTunelu(u), bok(u) i blokuje. `u` to metry odcinka
 * (`s` − numer × 1e8). `skala(u)` — ile metrów `u` przypada na metr szyny: mają ją odcinki, których `u` liczy się po ringu, a szyna jest pochyła albo idzie w bok.
 */
export function utworzTrase21(orbita, { start = PRZESLO_STARTU, rozjazdy = false, siec = null } = {}) {
  const o = orbita, K = o.krok, { zespol } = rozwiniecie21(o);
  const sA = PRZESLO_BRAMY * K, sB = PRZESLO_KLIFU * K, sRampy = PRZESLO_RAMPY * K, sKorony = ZESPOL_KORONY * zespol, sStart = start < NA_OBWODZIE ? start * K : !rozjazdy ? PRZESLO_STARTU * K : start >= PASMO_DROGI / 2 ? start : start < NA_POWROCIE / 1.2 ? S_OBWODU + (start - NA_OBWODZIE) * 1000 : S_POWROTU + (start - NA_POWROCIE) * 1000;      // bez rozjazdów obwodu nie ma
  const dlRampy = sKorony - sRampy, ruch = utworzRuch21(K, { nowe: rozjazdy });
  const O = rozjazdy ? utworzObwod(o, sA) : null, sRozjazdu = O ? O.s0 : Infinity, sKonca = O ? S_OBWODU + O.koniec : Infinity;

  const wysokosc = (s) => Z_TORU * (gladko((s - sA) / ZEJSCIE) - gladko((s - sRampy) / dlRampy)) + 0;      // + 0: bez zera ujemnego
  /**
   * Oś lotu na drodze `s`: wy.z — wysokość [m], wy.kat — pochylenie [rad], dodatnie = wznoszenie. Pochylenie to cięciwa pod
   * platformą, nie styczna: styczna wchodzi na rampę z prędkością obrotu 16°/s od razu, a długa platforma rozkłada to na 0,6 s.
   * Czytają je okręt, obraz platformy i kamera. Na Koronie zostaje z niej 1,3°, które wyrównują dysze okrętu (`naped/tor.js`).
   */
  function os(s, wy) { const n = ktory(s); if (n === 0) return osRingu(s, wy); const q = D[n]; return q.os(s - q.s0, wy); }
  function osRingu(s, wy) {
    wy.z = wysokosc(s);
    wy.kat = Math.atan((wysokosc(s + POL_PLATFORMY) - wysokosc(s - POL_PLATFORMY)) / (2 * POL_PLATFORMY));
    return wy;
  }

  const _os = { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 };
  /** Tabela odcinków według numeru i odcinek drogi `s`. Droga spoza tabeli (1e12 — „koniec obwodu” w kamerze i narzędziach) to powrót, bez rozjazdów ring. */
  const D = [], ktory = (s) => { const n = nrDrogi(s); return D[n] ? n : D[2] ? 2 : 0; }, odcinek = (s) => D[ktory(s)];
  // AGENT: ring, obwód i powrót mają w gorących funkcjach (`poza`, `limit`, `doKonca`) własne gałęzie zamiast wywołania przez tabelę: funkcja wołana z ośmiu różnych pól nie
  // wchodzi w miejsce wywołania, a wtedy V8 pakuje każdą liczbę do osobnego pudełka (ok. 180 B na krok każdej platformy). Z tego samego powodu odcinki sieci mają własny `krok`,
  // a w kroku trzech dawnych dróg liczby idą między funkcjami przez tablicę `W`: [0] metry odcinka, [1] prędkość z napędu, [2] największa prędkość.
  const W = new Float64Array(3);

  /**
   * Poza rzeczy, która jedzie po torze: `bok` od osi (kosmos +), `nad` osią. pasBoczny — tor prosty na Z_TORU, bez zejścia i rampy.
   * wy: x, y, z (względem środka ringu, scena), kurs (yaw dzioba), kat (pochylenie) i przechyl (na prawą burtę, tylko na obwodzie). Na odcinkach z polem
   * `odKanalu` (szyny na pokładzie) `bok` rzeczy z pasem bocznym liczy się od osi kanału, tak jak w wierszach kolejki.
   */
  function poza(s, bok, nad, wy, pasBoczny = false) {
    const n = ktory(s);
    if (n === 0) return pozaRingu(s, bok, nad, wy, pasBoczny);
    if (n === 1) return O.poza(s - S_OBWODU, bok, nad, wy);
    if (n === 2) return P.poza(s - S_POWROTU, bok, nad, wy);
    const q = D[n]; return pasBoczny && q.odKanalu ? pozaRingu(q.naRing(s - q.s0), bok, nad, wy, true) : q.poza(s - q.s0, bok, nad, wy);
  }
  function pozaRingu(s, bok, nad, wy, pasBoczny = false) {
    if (pasBoczny) { wy.z = Z_TORU; wy.kat = 0; } else osRingu(s, wy);
    const a = o.kat - s / o.r, c = Math.cos(a), t = Math.sin(a), sk = Math.sin(wy.kat);
    // przód stycznej to (sin a, −cos a); „nad” idzie prostopadle do pochylonej osi
    wy.x = (o.r + bok) * c - nad * sk * t;
    wy.y = (o.r + bok) * t + nad * sk * c;
    wy.z += nad * Math.cos(wy.kat);
    wy.kurs = a - Math.PI / 2; wy.przechyl = 0;
    return wy;
  }
  /** Droga na ringu pod punktem `s`: na obwodzie rzut na oś ringu, poza nim to samo `s`. */
  const sRingu = (s) => { const n = ktory(s); if (n === 0) return s; const q = D[n]; return q.naRing(s - q.s0); };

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
  const pozaPustej = (s, nad, wy) => { const q = odcinek(s); return q.pozaPustej(s - q.s0, nad, wy); };
  function pozaPustejRingu(s, nad, wy) {
    osPustej(s, wy);
    const a = o.kat - s / o.r, c = Math.cos(a), t = Math.sin(a), sk = Math.sin(wy.kat);
    wy.x = o.r * c - nad * sk * t; wy.y = o.r * t + nad * sk * c; wy.z += nad * Math.cos(wy.kat); wy.kurs = a - Math.PI / 2; wy.przechyl = 0;
    return wy;
  }

  const sHamulca = RUCH_TORU.do * K, zbiega = (v0, v1, x) => Math.sqrt(v1 * v1 + (v0 * v0 - v1 * v1) * Math.min(1, Math.max(0, x)));
  /** Największa prędkość dozwolona w punkcie `s`: hamowanie przed zwrotnicą i przed miastem, łuk obwodu, tunel, rampa i zjazd do miasta A. `wyjscie` — kierunek na zwrotnicy za obwodem (sieć). */
  function limit(s, wyjscie) { const n = ktory(s), q = D[n]; if (n > 2) return q.limit(s - q.s0, wyjscie); W[0] = s - q.s0; pulap(n, wyjscie); return W[2]; }
  /** To samo dla trzech dawnych dróg: W[0] → W[2]. */
  function pulap(n, wyjscie) { if (n === 0) pulapRingu(); else if (n === 1) pulapObwodu(wyjscie); else pulapPowrotu(); }
  function pulapRingu() {
    const R = RUCH_TORU, Q = RUCH_OBWODU, s = W[0];
    if (s < sHamulca) {
      const v = R.tunel + (R.najszybciej - R.tunel) * Math.min(1, (sHamulca - s) / R.hamulec);
      W[2] = O ? Math.min(v, s < sRozjazdu ? Q.rozjazd + (R.najszybciej - Q.rozjazd) * Math.min(1, (sRozjazdu - s) / Q.hamulec) : Q.rozjazd) : v;
    } else W[2] = s < sRampy ? zbiega(R.tunel, R.rampa, (sRampy - s) / (sRampy - (sRampy - R.hamowanie))) : zbiega(R.rampa, R.koniec, (sKorony - s) / (sKorony - sRampy));
  }
  function pulapObwodu(wyjscie) {
    const Q = RUCH_OBWODU, u = W[0];
    if (u < uWyjscia) W[2] = Q.rozjazd;
    else if (port && wyjscie !== 'prosto' && u < port.u) W[2] = port.v + (Q.najszybciej - port.v) * Math.min(1, (port.u - u) / port.hamulec);
    else W[2] = u < O.uZjazdu ? Q.zjazd + (Q.najszybciej - Q.zjazd) * Math.min(1, (O.uZjazdu - u) / Q.hamulecZjazdu) : zbiega(Q.zjazd, Q.koniec, (O.koniec - u) / (O.koniec - O.uZjazdu));
  }
  function pulapPowrotu() { const V = RUCH_POWROTU, w = W[0]; W[2] = w < dlRampy ? V.rampa : w < sKorony - sB ? V.tunel : w < P.wPasa ? V.most : RUCH_OBWODU.najszybciej; }

  // Etapy napędu z progami w metrach drogi: na trasie i na obwodzie (wyjście z łuku, potem kotwica 509 widziana od drugiej strony).
  const uWyjscia = O ? O.uProstuje + .8 * LUKI.przejscie : 0, etapyTrasy = RUCH_TORU.etapy.map((e) => ({ ...e, od: e.od * K }));
  const uKotwicy = () => { let a = O.uPowrotu, b = O.uZjazdu; while (b - a > 1) { const m = (a + b) / 2; if (O.naRing(m) > RUCH_OBWODU.kotwica * K) a = m; else b = m; } return S_OBWODU + a; };
  const etapyObwodu = O ? [{ od: S_OBWODU, v: RUCH_OBWODU.rozjazd, a: 7200, kop: false }, { od: S_OBWODU + uWyjscia, v: RUCH_OBWODU.wyjscie, a: RUCH_OBWODU.kop, kop: true }, { od: uKotwicy(), v: RUCH_OBWODU.najszybciej, a: RUCH_OBWODU.kop, kop: true }] : [];
  const V = RUCH_POWROTU, etapyPowrotu = P ? [{ od: 0, v: V.rampa, a: V.naRampie, kop: false }, { od: S_POWROTU + dlRampy, v: V.tunel, a: V.rozped, kop: false }, { od: S_POWROTU + sKorony - sB, v: V.most, a: V.rozped, kop: false }, { od: S_POWROTU + P.wPasa, v: V.wyjscie, a: V.kop, kop: true }] : [];

  // ── Tabela odcinków ──
  const dalejRingu = (bylo, s, wybor) => {
    if (lad && wybor === 'lad' && bylo <= lad.zwrotnica && s > lad.zwrotnica) return lad.zjazd.s0 + (s - lad.zwrotnica);
    return bylo <= sRozjazdu && s > sRozjazdu && wybor !== 'zjazd' ? s + S_OBWODU - sRozjazdu : s;
  };
  const dalejObwodu = (bylo, u, wybor, wyjscie) => (port && wyjscie !== 'prosto' && bylo <= port.u && u > port.u ? port.wejdz(u) : u + S_OBWODU);
  const doKoncaObwodu = (u, wyjscie) => (port && wyjscie !== 'prosto' && u < port.u ? port.u - u + port.dl : sKonca - (u + S_OBWODU));
  const wez = (wy) => { wy.z = _os.z; wy.kat = _os.kat; return wy; };
  D[0] = { nr: 0, id: 'ring', zwrot: 1, s0: 0, koniec: sKorony, konczy: 'kanal', pusta: { rodzaj: 'zjazd', znika: Infinity }, os: osRingu, poza: pozaRingu, pozaPustej: pozaPustejRingu, naRing: (s) => s, limit, etapy: etapyTrasy,
    dalej: dalejRingu, doKonca: (s) => sKorony - s, wKanale: (s) => s <= sA || s >= sKorony };
  if (O) {
    D[1] = { nr: 1, id: 'obwod', zwrot: 1, s0: S_OBWODU, koniec: sKonca, konczy: 'kanal', pusta: { rodzaj: 'staje' }, os: (u, wy) => { O.poza(u, 0, 0, _os); return wez(wy); }, poza: O.poza, pozaPustej: O.pozaPustej, naRing: O.naRing, limit: (u, wyjscie) => limit(u + S_OBWODU, wyjscie), etapy: etapyObwodu,
      dalej: dalejObwodu, doKonca: doKoncaObwodu, wKanale: (u) => u + S_OBWODU >= sKonca };
    D[2] = { nr: 2, id: 'powrot', zwrot: -1, s0: S_POWROTU, koniec: sKonca, konczy: null, pusta: null, os: (w, wy) => { if (P.naMoscie(w)) { P.poza(w, 0, 0, _os); wez(wy); } else { osRingu(P.naRing(w), wy); wy.kat = -wy.kat; } return wy; },
      poza: P.poza, pozaPustej: (w, nad, wy) => P.poza(w, 0, nad, wy), naRing: P.naRing, limit: (w) => limit(w + S_POWROTU), etapy: etapyPowrotu,
      dalej: (bylo, w) => (w + S_POWROTU < sPrzejscia ? w + S_POWROTU : w + S_POWROTU - sPrzejscia + S_OBWODU + O.uPowrotu), doKonca: (w, wyjscie) => (port && wyjscie !== 'prosto' ? sPrzejscia - (w + S_POWROTU) + port.u - O.uPowrotu + port.dl : sPrzejscia - (w + S_POWROTU) + O.koniec - O.uPowrotu), wKanale: (w) => w + S_POWROTU < S_POWROTU + KANAL_PRZY_KORONIE };
  }
  // Kolej w mieście A: odcinki od 3 w górę i zjazd z pasa powrotnego do portu (`port`: { u, v, hamulec, dl, wejdz(u) } — miejsce na obwodzie, prędkość na moście, droga hamowania).
  const S = O && siec ? siec({ o, sA, sB, sKorony, dlRampy, sWlaczenia: sA + ZEJSCIE + POL_PLATFORMY, obwod: O, etapy: etapyTrasy, pozaRingu, os: osRingu }) : null, port = S?.port ?? null;
  const lad = S?.lad;
  if (S) for (const q of S.odcinki) D[q.nr] = q;

  /** Prędkość platformy `stan` po kroku `dt` samego napędu → W[1]: pasmo etapu, w którym jest `v`, o ile platforma minęła jego kotwicę. */
  function napedz(stan, dt) {
    const s = stan.s, v = stan.v, E = s < PASMO_DROGI / 2 ? etapyTrasy : naObwodzie(s) ? etapyObwodu : etapyPowrotu; W[1] = v;
    for (let i = 0, v0 = 0; i < E.length && s >= E[i].od; v0 = E[i++].v) {
      const e = E[i], q = (v - v0) / (e.v - v0);
      if (q < 1) { W[1] = Math.min(e.v, v + e.a * (e.kop ? (.35 + .65 * Math.min(1, q / .08)) * (1 - .75 * q) : 1) * dt); return; }
    }
  }
  /** Droga do następnego kopa [m] i prędkość, od której on działa: wy.droga (Infinity, gdy żadnego już nie będzie), wy.v. */
  function nastepnyKop(s, wy) {
    const q = odcinek(s), E = q.etapy; if (q.krok) s = q.naRing(s - q.s0);      // z sieci pierwszy kop jest dopiero na odkrytym torze, w tej samej drodze ringu
    wy.droga = Infinity; wy.v = 0;
    for (let i = 1; i < E.length; i++) if (E[i].kop && s < E[i].od) { wy.droga = E[i].od - s; wy.v = E[i - 1].v; break; }
    return wy;
  }

  /** Gdzie kończy się jazda, na której jest `s`: Korona miasta B albo zjazd przed Bramą miasta A (tam kończy się też powrót). */
  const koniecJazdy = (s) => odcinek(s).koniec;
  /** Ile drogi zostało do końca jazdy [m]; ujemne za nim. */
  function doKonca(s, wyjscie) { const n = ktory(s); if (n === 0) return sKorony - s; if (n === 1) return doKoncaObwodu(s - S_OBWODU, wyjscie); const q = D[n]; return q.doKonca(s - q.s0, wyjscie); }
  /** Czy okręt puszczony tutaj na postoju znajdzie się w kanale miasta. */
  const wKanale = (s) => { const q = odcinek(s); return q.wKanale(s - q.s0); };
  /** Najszybciej, ile pozwala zwykły ruch, gdy gracz nie ma pierwszeństwa. */
  const zwyklyRuch = (s) => (s > PAS_GRACZA.od * K && s < PAS_GRACZA.do * K ? .97 * ruch.predkosc('wewnetrzny', s) : Infinity);

  /** Droga po kroku z `bylo` do `s`: za zwrotnicą przechodzi na obwód, chyba że kierowca wybrał 'zjazd', a powrót z miasta B na końcu łuku. Woła to każdy, kto przesuwa platformę, także hamowanie. */
  function naZwrotnicy(bylo, s, wybor, wyjscie) { const n = ktory(s); if (n === 0) return dalejRingu(bylo, s, wybor); if (n === 1) return dalejObwodu(bylo - S_OBWODU, s - S_OBWODU, wybor, wyjscie); const q = D[n]; return q.dalej(bylo - q.s0, s - q.s0, wybor, wyjscie); }
  /** Droga po przejechaniu `d` metrów szyny z `s`, bez zwrotnic. */
  const przesun = (s, d) => { const q = odcinek(s); return q.skala ? s + d * q.skala(s - q.s0 + d / 2) : s + d; };

  /**
   * Krok jazdy: stan { s, v, wybor?, wyjscie?, priorytet? } → nowa droga i prędkość (napęd etapu, potem limit). Na zwrotnicy droga przechodzi na obwód, chyba
   * że kierowca wybrał 'zjazd', a z pasa powrotnego (sieć) do portu, chyba że `wyjscie` to 'prosto'. True, gdy platforma dojechała do końca.
   */
  function krok(stan, dt) { const n = ktory(stan.s); return n > 2 ? D[n].krok(stan, dt) : krokDawny(n, stan, dt); }
  function krokDawny(n, stan, dt) {
    const q = D[n], bylo = stan.s, wyjscie = stan.wyjscie; W[0] = bylo + stan.v * dt - q.s0; pulap(n, wyjscie); napedz(stan, dt);
    let v = Math.min(W[1], W[2]); if (n === 0 && stan.priorytet === false) v = Math.min(v, Math.max(zwyklyRuch(bylo), stan.v - 9000 * dt));
    // Zwalnia tylko ten, kto zjeżdża na ląd. Pozostali dostają zwykły kop przy kotwicy 239.
    const naLad = n === 0 && lad && stan.wybor === 'lad' && bylo <= lad.zwrotnica;
    if (naLad) v = Math.min(v, lad.zjazd.limit(W[0] - lad.zwrotnica));
    const s = bylo + (stan.v + v) / 2 * dt; stan.v = v; stan.s = s;
    if (naLad && s > lad.zwrotnica) { stan.s = dalejRingu(bylo, s, stan.wybor); return false; }
    // w środku drogi nic więcej się nie dzieje; zwrotnica i koniec jazdy idą zwykłymi funkcjami
    if (n === 0 ? (s <= sRozjazdu || bylo > sRozjazdu || stan.wybor === 'zjazd') && sKorony - s > 0 : n === 1 ? !port && sKonca - s > 0 || port && wSrodku(s, wyjscie) : s < sPrzejscia) return false;
    stan.s = naZwrotnicy(bylo, s, stan.wybor, wyjscie);
    if (doKonca(stan.s, wyjscie) > 0) return false;
    stan.s = koniecJazdy(stan.s); stan.v = RUCH_TORU.koniec;
    return true;
  }
  /** Na obwodzie z wyjściem do portu: czy platforma jest daleko od zwrotnicy i od końca. */
  const wSrodku = (s, wyjscie) => (wyjscie === 'prosto' ? sKonca - s > 0 : s - S_OBWODU < port.u);

  /** Czas od startu do końca jazdy [s]; `wybor` i `wyjscie` — kierunki na zwrotnicach. */
  function czasPrzejazdu(dt = 1 / 60, wybor = 'zjazd', od = sStart, wyjscie = 'port') {
    const st = { s: od, v: 0, wybor, wyjscie };
    let t = 0;
    // Na lądzie nie ma końca jazdy, na liście celów pokazujemy czas do wjazdu na tor główny.
    while (!krok(st, dt) && t < 600) {
      t += dt;
      if (lad && odcinek(st.s) === lad.glowny) break;
    }
    return t;
  }

  return Object.freeze({ o, start, sStart, sA, sB, sZejscia: sA + ZEJSCIE, sRampy, sKorony, sPustych, os, poza, osPustej, pozaPustej, limit, nastepnyKop, krok, naZwrotnicy, przesun, czasPrzejazdu, odcinek, siec: S, koniecJazdy, doKonca, wKanale, sRingu,
    ruch, obwod: O, powrot: P, lacznice: O ? utworzLacznice(K) : null, sRozjazdu, przeslo: (s) => Math.floor(sRingu(s) / K), srodek: (n) => (n + .5) * K });
}
