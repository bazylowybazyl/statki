// RUCH NA TORZE SZYBKIEGO RUCHU (czyste: bez three, DOM i okna): pasy, sznury platform, prędkości i ustępowanie graczowi.
//
// Pas ma PRĘDKOŚĆ zależną od miejsca (tabela `v`): przy miastach i rozjazdach wolniej, w pustce szybciej. Statek nie ma stanu: jego chwila
// wjazdu na pas jest stała, a położenie to odwrócony czas przejazdu, więc przy zwalnianiu sznur sam się zagęszcza, nikt na nikogo nie wpada
// i każda strona liczy ten sam obraz z samego czasu gry.
//
// WIDAĆ GO W PĘDZIE dzięki trzem rzeczom: statki z lotem jadą prawie tak szybko jak gracz (mija je sekundami, nie ułamkiem), pod prąd jadą
// sznury z reflektorami (jeden statek to przy 90 km/s dwie klatki, sznur — pół sekundy), a przed miastami wszystko zwalnia.
import { Y_DOLNY, Y_MALY, Y_POWROTU, Z_DOLNY } from './obwod21.js';

const BRAMA = 160, KLIF = 858, WYRZUTNIA = 157, DO = 1040;      // krawędzie miast, początek szyn w kanale A i koniec szyn pod miastem B [przęsła]
/** Prędkości [przęsło, km/s]: między wierszami liniowo. Z lotem, z naprzeciwka, na pasie szybkim i na wielkim powrotnym. */
const V_Z_LOTEM = [[157, 15], [175, 17], [230, 25], [262, 45], [396, 46], [430, 40], [505, 42], [560, 62], [690, 60], [780, 33], [858, 22], [960, 21], [1040, 13]];
const V_POD_PRAD = [[157, 13], [185, 15], [240, 21], [300, 28], [740, 28], [830, 20], [858, 17], [1040, 13]];
const V_SZYBKI = [[160, 24], [235, 33], [275, 66], [396, 68], [430, 58], [505, 60], [565, 96], [700, 94], [800, 42], [858, 34]];
const V_WIELKI = [[160, 9], [200, 13], [260, 22], [740, 24], [830, 15], [858, 11]];

/**
 * Pasy: `y` — oś (planeta −), `z` — wysokość nad osią pasów, `zwrot` (+1 z lotem), odcinek [przęsła], prędkości, `rytm` — ile sekund trwa
 * jeden wzór, `sznury` — [chwila, ile statków, odstęp s] we wzorze, `sklad` — kolejne rodzaje. `ustepuje` — co który statek jedzie
 * pasem gracza i zjeżdża na swoje miejsce w tym pasie, gdy gracz się zbliża. Pasy z `nowy` istnieją tylko na trasie z rozjazdami.
 */
export const PASY_RUCHU = Object.freeze({
  wewnetrzny: Object.freeze({ y: -1550, z: 0, zwrot: 1, od: WYRZUTNIA, do: DO, v: V_Z_LOTEM, rytm: 9, ustepuje: 3, wielki: false, nowy: false,
    sznury: [[0, 3, .17], [1.25, 1, 0], [2.1, 4, .16], [3.7, 2, .2], [4.9, 5, .15], [6.4, 1, 0], [7.2, 3, .19]], sklad: ['jacht', 'liniowiec', 'jacht', 'kurier', 'fregata', 'jacht', 'liniowiec', 'niszczyciel', 'jacht', 'kurier'] }),
  zewnetrzny: Object.freeze({ y: 1550, z: 0, zwrot: -1, od: WYRZUTNIA, do: DO, v: V_POD_PRAD, rytm: 11, wielki: false, nowy: false,
    sznury: [[0, 6, .22], [2.6, 4, .24], [4.9, 7, .21], [7.7, 3, .26], [9.3, 5, .22]], sklad: ['liniowiec', 'jacht', 'jacht', 'fregata', 'liniowiec', 'jacht', 'kurier', 'niszczyciel'] }),
  maly: Object.freeze({ y: Y_MALY, z: 0, zwrot: -1, od: BRAMA, do: KLIF, v: V_POD_PRAD, rytm: 13, wielki: false, nowy: true,
    sznury: [[.4, 5, .24], [2.3, 8, .2], [5.2, 4, .25], [7.0, 7, .21], [9.6, 3, .3], [11.2, 6, .22]], sklad: ['jacht', 'kurier', 'jacht', 'liniowiec', 'jacht', 'niszczyciel', 'liniowiec', 'kurier', 'fregata'] }),
  dolny: Object.freeze({ y: Y_DOLNY, z: Z_DOLNY, zwrot: 1, od: BRAMA, do: KLIF, v: V_SZYBKI, rytm: 8, wielki: false, nowy: true,
    sznury: [[0, 4, .12], [1.4, 2, .14], [2.5, 6, .11], [4.4, 3, .13], [5.8, 5, .12]], sklad: ['kurier', 'kurier', 'jacht', 'fregata', 'kurier', 'jacht'] }),
  powrotny: Object.freeze({ y: Y_POWROTU, z: 0, zwrot: -1, od: BRAMA, do: KLIF, v: V_WIELKI, rytm: 17, wielki: true, nowy: true,
    sznury: [[0, 3, .42], [3.4, 2, .5], [6.1, 4, .4], [9.8, 1, 0], [11.6, 3, .45], [14.6, 2, .48]], sklad: ['atlas', 'frachtowiec', 'pancernik', 'frachtowiec', 'aquila', 'frachtowiec', 'atlas'] })
});
/** Ustępowanie [m]: skąd przed graczem statek zaczyna zjeżdżać, gdzie już stoi na swoim pasie, gdzie za graczem wraca; `unosi` — łuk nad szparą. */
export const USTEPOWANIE = Object.freeze({ zaczyna: 52000, wolny: 15000, wraca: 9000, wrocil: 34000, unosi: 95 });
/** Pas gracza jest dla cudzych platform prosty i płaski tylko tutaj [przęsła]: za zejściem z miasta A i przed rozjazdem. */
export const PAS_GRACZA = Object.freeze({ od: 196, do: 770, rampa: 22000 });

const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Ruch na danym ringu. `K` — długość przęsła [m], `nowe` — czy istnieją pasy dołożone razem z rozjazdami. */
export function utworzRuch21(K, { nowe = false } = {}) {
  const pasy = {};
  for (const [nazwa, P] of Object.entries(PASY_RUCHU)) {
    if (P.nowy && !nowe) continue;
    // czas przejazdu od początku pasa co przęsło; między węzłami kubicznie, z pochodną z tabeli prędkości
    const n = P.do - P.od, V = new Float64Array(n + 1), T = new Float64Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const p = P.od + i; let j = 0; while (j < P.v.length - 2 && p > P.v[j + 1][0]) j++;
      const [a, va] = P.v[j], [b, vb] = P.v[j + 1]; V[i] = 1000 * (va + (vb - va) * Math.min(1, Math.max(0, (p - a) / (b - a))));
    }
    for (let i = 1; i <= n; i++) T[i] = T[i - 1] + K * (1 / V[i - 1] + 1 / V[i]) / 2;
    const slot = []; let nr = 0;
    for (const [t, ile, co] of P.sznury) for (let k = 0; k < ile; k++, nr++) slot.push({ t: t + k * co, rodzaj: P.sklad[nr % P.sklad.length], ustepuje: !!P.ustepuje && nr % P.ustepuje === 1 });
    pasy[nazwa] = { ...P, nazwa, n, V, T, slot, s0: P.od * K, s1: P.do * K, calosc: T[n] };
  }

  /** Czas przejazdu od początku pasa do drogi `s`. */
  function czasDo(p, s) {
    const x = Math.min(p.n - 1e-9, Math.max(0, (s - p.s0) / K)), i = Math.floor(x), t = x - i, q = t * t, c = q * t;
    return p.T[i] * (2 * c - 3 * q + 1) + K / p.V[i] * (c - 2 * q + t) + p.T[i + 1] * (3 * q - 2 * c) + K / p.V[i + 1] * (c - q);
  }
  /** Odwrotność: droga po czasie `t` od początku pasa. */
  function drogaPo(p, t) {
    let a = 0, b = p.n; while (b - a > 1) { const m = (a + b) >> 1; if (p.T[m] <= t) a = m; else b = m; }
    const dt = p.T[b] - p.T[a], x = (t - p.T[a]) / dt, q = x * x, c = q * x;
    return p.s0 + K * (a * (2 * c - 3 * q + 1) + p.V[a] * dt / K * (c - 2 * q + x) + b * (3 * q - 2 * c) + p.V[b] * dt / K * (c - q));
  }
  /** Prędkość pasa w miejscu `s` [m/s], bez znaku. */
  function predkosc(nazwa, s) {
    const p = pasy[nazwa], x = Math.min(p.n - 1e-9, Math.max(0, (s - p.s0) / K)), i = Math.floor(x);
    return p.V[i] + (p.V[i + 1] - p.V[i]) * (x - i);
  }

  /**
   * Statki pasa `nazwa` w oknie drogi [a, b] w chwili `czas`. Każdy trafia do `zapis(s, rodzaj, numer, v, ustepuje)`; `numer` jest stały
   * przez cały przejazd statku. Zwraca ich liczbę.
   */
  function pojazdy(nazwa, czas, a, b, zapis) {
    const p = pasy[nazwa]; if (!p) return 0;
    a = Math.max(a, p.s0); b = Math.min(b, p.s1); if (b <= a) return 0;
    // czas od wjazdu na pas: z lotem liczony od początku, pod prąd od końca
    const t0 = p.zwrot > 0 ? czasDo(p, a) : p.calosc - czasDo(p, b), t1 = p.zwrot > 0 ? czasDo(p, b) : p.calosc - czasDo(p, a); let ile = 0;
    for (let i = 0; i < p.slot.length; i++) {
      const q = p.slot[i];
      for (let m = Math.ceil((czas - t1 - q.t) / p.rytm); ; m++) {
        const t = czas - q.t - m * p.rytm; if (t < t0) break;
        const s = p.zwrot > 0 ? drogaPo(p, t) : drogaPo(p, p.calosc - t); if (s < a || s > b) continue;
        zapis(s, q.rodzaj, i, predkosc(nazwa, s), q.ustepuje); ile++;
      }
    }
    return ile;
  }

  /**
   * Gdzie w bok jest statek, który jedzie pasem gracza: 0 — na jego szynie, 1 — zjechał na swój pas. `ds` — jego odległość przed graczem
   * [m], `priorytet` — czy gracz jedzie z pierwszeństwem. Poza prostą częścią pasa głównego statek zawsze jedzie swoim pasem.
   */
  function zjechal(s, ds, priorytet = true) {
    const U = USTEPOWANIE, G = PAS_GRACZA, x = s / K, poza = 1 - gladko((x - G.od) * K / G.rampa) * gladko((G.do - x) * K / G.rampa);
    if (!priorytet || !Number.isFinite(ds)) return poza;
    return Math.max(poza, ds >= 0 ? 1 - gladko((ds - U.wolny) / (U.zaczyna - U.wolny)) : 1 - gladko((-ds - U.wraca) / (U.wrocil - U.wraca)));
  }
  return Object.freeze({ pasy, pojazdy, predkosc, czasDo: (nazwa, s) => czasDo(pasy[nazwa], s), zjechal });
}
