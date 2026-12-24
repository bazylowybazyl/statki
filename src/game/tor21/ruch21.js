// RUCH NA TORZE SZYBKIEGO RUCHU (czyste: bez three, DOM i okna): pasy, sznury platform, prędkości i ustępowanie graczowi.
//
// Pas ma PRĘDKOŚĆ zależną od miejsca (tabela `v`): przy miastach i rozjazdach wolniej, w pustce szybciej. Statek nie ma stanu: jego chwila
// wjazdu na pas jest stała, a położenie to odwrócony czas przejazdu, więc przy zwalnianiu sznur sam się zagęszcza, nikt na nikogo nie wpada
// i każda strona liczy ten sam obraz z samego czasu gry.
//
// WIDAĆ GO W PĘDZIE dzięki trzem rzeczom: statki z lotem jadą tuż obok gracza, 3–8 km/s wolniej (przez sekundy widać sylwetkę, nie błysk), pod prąd jadą
// sznury z reflektorami (jeden statek to przy 90 km/s dwie klatki, sznur — pół sekundy), a przed miastami wszystko zwalnia.
import { Y_DOLNY, Y_MALY, Y_POWROTU, Z_DOLNY } from './obwod21.js';

/** Kurtyny światła w portalach nowych pasów [przęsła]: szyny kończą się na nich, a statek znika całą długością za nimi (`powrot.zasieg_szyn`). */
export const KURTYNY = Object.freeze([161.6173, 856.3827]);
const BRAMA = 160, KLIF = 858, WYRZUTNIA = 157, DO = 1040;      // krawędzie miast, początek szyn w kanale A i koniec szyn pod miastem B [przęsła]
/** Prędkości [przęsło, km/s]: między wierszami liniowo. Z lotem, z naprzeciwka, na pasie szybkim i na wielkim powrotnym. */
const V_Z_LOTEM = [[157, 15], [175, 20], [230, 27], [262, 50], [280, 56], [396, 56.5], [505, 56], [545, 80], [570, 83], [690, 82], [780, 45], [800, 33], [858, 22], [960, 21], [1040, 13]];
const V_POD_PRAD = [[157, 13], [185, 15], [240, 21], [300, 28], [740, 28], [830, 20], [858, 17], [1040, 13]];
const V_SZYBKI = [[160, 24], [235, 33], [275, 66], [396, 68], [430, 58], [505, 60], [565, 96], [700, 94], [800, 42], [858, 34]];
const V_WIELKI = [[160, 9], [200, 13], [260, 22], [740, 24], [830, 15], [858, 11]];

/**
 * Pasy: `y` — oś (planeta −), `z` — wysokość nad osią pasów, `zwrot` (+1 z lotem), odcinek [przęsła], prędkości, `rytm` — ile sekund trwa
 * jeden wzór, `sznury` — [chwila, ile statków, odstęp s] we wzorze, `sklad` — kolejne rodzaje. `ustepuje` — co który statek jedzie
 * pasem gracza i zjeżdża na swoje miejsce w tym pasie, gdy gracz się zbliża; `zjezdza` — co który jedzie łącznicami przez dworce (`lacznice21.js`). Pasy z `nowy` istnieją tylko na trasie z rozjazdami.
 */
export const PASY_RUCHU = Object.freeze({
  wewnetrzny: Object.freeze({ y: -1550, z: 0, zwrot: 1, od: WYRZUTNIA, do: DO, v: V_Z_LOTEM, rytm: 9, ustepuje: 3, wielki: false, nowy: false,
    sznury: [[0, 6, .09], [1.25, 2, .11], [2.1, 8, .085], [3.7, 4, .1], [4.9, 9, .085], [6.4, 3, .1], [7.2, 6, .09]], sklad: ['jacht', 'liniowiec', 'jacht', 'kurier', 'fregata', 'jacht', 'liniowiec', 'niszczyciel', 'jacht', 'kurier'] }),
  zewnetrzny: Object.freeze({ y: 1550, z: 0, zwrot: -1, od: WYRZUTNIA, do: DO, v: V_POD_PRAD, rytm: 11, wielki: false, nowy: false,
    sznury: [[0, 12, .09], [2.2, 6, .1], [4.1, 14, .085], [6.6, 7, .1], [8.6, 10, .09]], sklad: ['liniowiec', 'jacht', 'jacht', 'fregata', 'liniowiec', 'jacht', 'kurier', 'niszczyciel'] }),
  maly: Object.freeze({ y: Y_MALY, z: 0, zwrot: -1, od: BRAMA, do: KLIF, v: V_POD_PRAD, rytm: 13, wielki: false, nowy: true,
    sznury: [[.4, 10, .1], [2.3, 16, .085], [5.2, 8, .1], [7.0, 14, .09], [9.6, 6, .12], [11.2, 12, .09]], sklad: ['jacht', 'kurier', 'jacht', 'liniowiec', 'jacht', 'niszczyciel', 'liniowiec', 'kurier', 'fregata'] }),
  dolny: Object.freeze({ y: Y_DOLNY, z: Z_DOLNY, zwrot: 1, od: BRAMA, do: KLIF, v: V_SZYBKI, rytm: 8, zjezdza: 3, wielki: false, nowy: true,
    sznury: [[0, 8, .06], [1.4, 4, .07], [2.5, 10, .055], [4.4, 6, .06], [5.8, 8, .06]], sklad: ['kurier', 'kurier', 'jacht', 'fregata', 'kurier', 'jacht'] }),
  powrotny: Object.freeze({ y: Y_POWROTU, z: 0, zwrot: -1, od: BRAMA, do: KLIF, v: V_WIELKI, rytm: 17, wielki: true, nowy: true,
    sznury: [[0, 5, .31], [3.4, 3, .34], [6.1, 6, .3], [9.8, 2, .33], [11.6, 5, .31], [14.6, 4, .33]], sklad: ['atlas', 'frachtowiec', 'pancernik', 'frachtowiec', 'aquila', 'frachtowiec', 'atlas'] })
});
/**
 * Ruch sprzed rozjazdów (przełącznik wyłączony): dwa pasy, stałe tempo, 16 i 8 statków na 240 km. Rozrzut w miejscu statku losuje ten sam wzór co kiedyś.
 */
const LOS_STATKU = Object.freeze([0, 0, 0, 1, 1, 2, 2, 3, 0, 4, 1, 0, 2, 0, 1, 3]), RODZAJE = Object.freeze(['jacht', 'liniowiec', 'kurier', 'fregata', 'niszczyciel']);
const los = (a) => { a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d); a = Math.imul(a ^ (a >>> 12), 0x297a2d39); return ((a ^ (a >>> 15)) >>> 0) / 4294967296; };
function dawnyPas(P, v, ile) {
  const co = 240 / ile; return Object.freeze({ ...P, v: [[P.od, v], [P.do, v]], rytm: 240 / v, ustepuje: 0, sklad: Array.from({ length: ile }, (_, i) => RODZAJE[LOS_STATKU[(i * 7 + (P.zwrot > 0 ? 0 : 5)) % 16]]),
    sznury: Array.from({ length: ile }, (_, i) => [(i * co + (los(i * 2 + (P.zwrot > 0 ? 1 : 0) + 101) - .5) * (co - 4.2) + co / 2) / v, 1, 0]) });
}
const PASY_DAWNE = Object.freeze({ wewnetrzny: dawnyPas(PASY_RUCHU.wewnetrzny, 25.5, 16), zewnetrzny: dawnyPas(PASY_RUCHU.zewnetrzny, 28, 8) });

/** Ustępowanie [m]: skąd przed graczem statek zaczyna zjeżdżać, gdzie już stoi na swoim pasie, gdzie za graczem wraca; `unosi` — łuk nad szparą. */
export const USTEPOWANIE = Object.freeze({ zaczyna: 52000, wolny: 15000, wraca: 9000, wrocil: 34000, unosi: 95 });
/** Zwykły ruch na pasie gracza [przęsła]: do 239 stoi i rusza tam kolejka platform z miasta A, a za 770 zaczyna się rozjazd. */
export const PAS_GRACZA = Object.freeze({ od: 240, do: 770, rampa: 22000 });

/** Liczb na statek w wyniku i najwięcej statków jednego pasa naraz. */
export const POLA = 3, NAJWIECEJ = 400;

const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Ruch na danym ringu. `K` — długość przęsła [m], `nowe` — czy istnieją pasy dołożone razem z rozjazdami. */
export function utworzRuch21(K, { nowe = false } = {}) {
  const pasy = {};
  for (const [nazwa, P] of Object.entries(nowe ? PASY_RUCHU : PASY_DAWNE)) {
    // czas przejazdu od początku pasa co przęsło; między węzłami kubicznie, z pochodną z tabeli prędkości
    const n = P.do - P.od, V = new Float64Array(n + 1), T = new Float64Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const p = P.od + i; let j = 0; while (j < P.v.length - 2 && p > P.v[j + 1][0]) j++;
      const [a, va] = P.v[j], [b, vb] = P.v[j + 1]; V[i] = 1000 * (va + (vb - va) * Math.min(1, Math.max(0, (p - a) / (b - a))));
    }
    for (let i = 1; i <= n; i++) T[i] = T[i - 1] + K * (1 / V[i - 1] + 1 / V[i]) / 2;
    const slot = []; let nr = 0;
    for (const [t, ile, co] of P.sznury) for (let k = 0; k < ile; k++, nr++) slot.push({ t: t + k * co, rodzaj: P.sklad[nr % P.sklad.length], ustepuje: !!P.ustepuje && nr % P.ustepuje === 1, zjezdza: !!P.zjezdza && nr % P.zjezdza === 0 });
    pasy[nazwa] = { ...P, nazwa, n, V, T, slot, s0: P.od * K, s1: P.do * K, widacOd: P.nowy ? KURTYNY[0] * K - (P.wielki ? 1000 : 380) : P.od * K, widacDo: P.nowy ? KURTYNY[1] * K + (P.wielki ? 1000 : 380) : P.do * K, calosc: T[n] };
  }

  /** Czas przejazdu od początku pasa do drogi `s`. */
  function czasDo(p, s) {
    const x = Math.min(p.n - 1e-9, Math.max(0, (s - p.s0) / K)), i = Math.floor(x), t = x - i, q = t * t, c = q * t;
    return p.T[i] * (2 * c - 3 * q + 1) + K / p.V[i] * (c - 2 * q + t) + p.T[i + 1] * (3 * q - 2 * c) + K / p.V[i + 1] * (c - q);
  }
  /** Prędkość pasa w miejscu `s` [m/s], bez znaku. */
  function predkosc(nazwa, s) {
    const p = pasy[nazwa], x = Math.min(p.n - 1e-9, Math.max(0, (s - p.s0) / K)), i = Math.floor(x);
    return p.V[i] + (p.V[i + 1] - p.V[i]) * (x - i);
  }

  /**
   * Gorąca pętla obrazu: liczby wchodzą i wychodzą przez tablice, bo argument ułamkowy zwykłego wywołania to za każdym razem obiekt na stercie.
   * `WE` = [czas, od, do, `odKiedy`: statki, które wjechały na pas wcześniej, nie istnieją], `WY` — po POLA liczb na statek: droga, prędkość, numer we wzorze.
   */
  const WE = Float64Array.of(0, 0, 0, -Infinity), WY = new Float64Array(POLA * NAJWIECEJ), R = new Float64Array(2);
  function czasZ(p) {      // R[0] = droga → R[1] = czas od początku pasa
    const x = Math.min(p.n - 1e-9, Math.max(0, (R[0] - p.s0) / K)), i = Math.floor(x), t = x - i, q = t * t, c = q * t;
    R[1] = p.T[i] * (2 * c - 3 * q + 1) + K / p.V[i] * (c - 2 * q + t) + p.T[i + 1] * (3 * q - 2 * c) + K / p.V[i + 1] * (c - q);
  }
  function drogaZ(p) {     // R[1] = czas od początku pasa → R[0] = droga
    const t = R[1]; let a = 0, b = p.n; while (b - a > 1) { const m = (a + b) >> 1; if (p.T[m] <= t) a = m; else b = m; }
    const dt = p.T[b] - p.T[a], x = (t - p.T[a]) / dt, q = x * x, c = q * x;
    R[0] = p.s0 + K * (a * (2 * c - 3 * q + 1) + p.V[a] * dt / K * (c - 2 * q + x) + b * (3 * q - 2 * c) + p.V[b] * dt / K * (c - q));
  }
  /** Statki pasa `p` (z `pasy`) dla `WE`; wynik w `WY`, zwraca ich liczbę. Numer statku jest stały przez cały jego przejazd. */
  function zbierz(p) {
    const czas = WE[0], a = Math.max(WE[1], p.widacOd), b = Math.min(WE[2], p.widacDo); if (b <= a) return 0;
    // czas od wjazdu na pas: z lotem liczony od początku, pod prąd od końca
    R[0] = a; czasZ(p); const ta = R[1]; R[0] = b; czasZ(p); const tb = R[1], t0 = p.zwrot > 0 ? ta : p.calosc - tb, t1 = p.zwrot > 0 ? tb : p.calosc - ta; let ile = 0;
    for (let i = 0; i < p.slot.length; i++) {
      const poczatek = p.slot[i].t;
      for (let m = Math.ceil((czas - t1 - poczatek) / p.rytm); ile < NAJWIECEJ; m++) {
        const t = czas - poczatek - m * p.rytm; if (t < t0) break; if (czas - t < WE[3]) continue;
        R[1] = p.zwrot > 0 ? t : p.calosc - t; drogaZ(p); const s = R[0]; if (s < a || s > b) continue;
        const x = Math.min(p.n - 1e-9, Math.max(0, (s - p.s0) / K)), k = Math.floor(x), o = ile++ * POLA; WY[o] = s; WY[o + 1] = p.V[k] + (p.V[k + 1] - p.V[k]) * (x - k); WY[o + 2] = i;
      }
    }
    return ile;
  }
  /** To samo dla testów i narzędzi: `zapis(s, rodzaj, numer, v, ustepuje)`. */
  function pojazdy(nazwa, czas, a, b, zapis) {
    const p = pasy[nazwa]; if (!p) return 0; WE[0] = czas; WE[1] = a; WE[2] = b; WE[3] = -Infinity; const ile = zbierz(p);
    for (let i = 0; i < ile; i++) { const q = p.slot[WY[i * POLA + 2]]; zapis(WY[i * POLA], q.rodzaj, WY[i * POLA + 2], WY[i * POLA + 1], q.ustepuje); }
    return ile;
  }

  /**
   * Gdzie w bok jest statek, który jedzie pasem gracza: 0 — na jego szynie, 1 — zjechał na swój pas. ZJ[0] — jego droga, ZJ[1] — odległość przed
   * graczem [m] (NaN: gracza na pasie nie ma), wynik w ZJ[2]. Bez pierwszeństwa nikt nie ustępuje. Poza prostą częścią pasa głównego statek
   * zawsze jedzie swoim pasem.
   */
  const ZJ = new Float64Array(3);
  function ustap(priorytet) {
    const U = USTEPOWANIE, G = PAS_GRACZA, x = ZJ[0] / K, ds = ZJ[1], poza = 1 - gladko((x - G.od) * K / G.rampa) * gladko((G.do - x) * K / G.rampa);
    if (!priorytet || !(ds > -1e9 && ds < 1e9)) ZJ[2] = poza;
    else ZJ[2] = Math.max(poza, ds >= 0 ? 1 - gladko((ds - U.wolny) / (U.zaczyna - U.wolny)) : 1 - gladko((-ds - U.wraca) / (U.wrocil - U.wraca)));
  }
  const zjechal = (s, ds, priorytet = true) => { ZJ[0] = s; ZJ[1] = ds; ustap(priorytet); return ZJ[2]; };
  return Object.freeze({ pasy, lista: Object.values(pasy), WE, WY, ZJ, zbierz, ustap, pojazdy, predkosc, czasDo: (nazwa, s) => czasDo(pasy[nazwa], s), zjechal });
}
