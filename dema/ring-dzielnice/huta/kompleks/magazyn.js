// HUTA — KOMPLEKS, RUNDA 2, ETAP 2: MAGAZYN WYROBÓW — MODEL (czysty JS, bez three i DOM; krok bez alokacji; testy:
// tests/hutaKompleks.test.mjs „kompleks/magazyn”).
//
// Słowa użytkownika: „i nie zrobiłeś magazynu na coile i kasety. Od razu jadą do transportu, a pewnie powinny stać na
// magazynie i magazyn wydaje.” SPEC kompleksu § 8, projekt z rachunkiem `.tmp/huta/kompleks/runda2/PROJEKT-magazyn.md`.
// Zastępuje place odbioru z etapu 7 (`odbior.js` — zostaje modułem dla testów i A/B). Układ: `uklad.js` MAGAZYN.
//
// DROGA WYROBU (każdy ruch — ciało z masą, od spoczynku do spoczynku, plan analityczny `ruchMasy.js`):
//   KASETA  koniec toru WYJAZD (pokład) → PRZESUW w +x pod strefę środkową → BUFOR → przesuw poprzeczny na PODNOŚNIK A / B
//           → w górę na posadzkę składu K → SUWNICA odkłada na miejsce → na zamówienie ta sama suwnica przenosi na
//           stanowisko WYDAWANIA → po `MAGAZYN.wydanie` s wyrób wychodzi z księgi (transport — inna sesja).
//   KRĄG    koniec toru sań Z1 / Z2 → PRZESUW w +z na PODNOŚNIK linii → w górę → suwnica → miejsce → wydawanie.
// SUWNICE: dwie na skład (W, E) na jednym torze; każda ma swoją połowę ze swoim podnośnikiem, stanowiskiem wydawania
// i miejscami (połowy rozłączne — suwnice się nie mijają).
// Pusta głowica jedzie na wysokości chwytu (szczelina nad wierzchami wyrobów), z wyrobem — spodem `clear` nad wierzchami.
// Kolejność zadań: ODŁOŻENIE z podnośnika ma pierwszeństwo (linia nigdy nie czeka na magazyn), potem WYDANIE.
// (runda 2, etap 4) STANOWISKO WYDAWANIA to SZYB ze STOŁEM i dwiema KLAPAMI (`IS`, `issue()`): rezerwacja przez suwnicę
// otwiera szyb (klapy w dół, stół w górę); suwnica opuszcza wyrób dopiero na stół w górze (faza CZEKA); po postoju
// `MAGAZYN.wydanie` s stół opuszcza wyrób pod posadzkę, klapy zamykają szyb i w chwili zamknięcia wyrób wychodzi z księgi
// (styk dla transportu: „wyrób na dole stołu wydawania”). Nic nie znika skokiem z kadru.
// MIEJSCA: w połowie pierścień (wąż wzdłuż rzędów) — wyrób na następne wolne miejsce od głowy pierścienia, więc wiek rośnie
// wzdłuż rzędów (gradient żaru); połowa z większą liczbą wolnych miejsc dostaje wyrób pierwsza; miejsca wspólne — gdy
// połowa pełna. WYDAWANIE: zamówienia osobno na każdy wyrób, w nierównych odstępach (średnio w tempie produkcji, szybciej
// przy pełnym magazynie); wydaje się NAJSTARSZY wyrób. PEŁNY MAGAZYN: wyrób z podnośnika idzie od razu na wydawanie
// („z marszu”, licznik); gdy i to zajęte — czeka na podnośniku (bufory przed nim stają po kolei); koniec toru zajęty
// drugi raz to awaria (licznik — test: 0).
// CIEPŁO: ten sam model co kaseta i krąg w elemencie (`dzielenie/model.js` coolBody — arkusz 4 węzły, ściany do sąsiadów
// osłonięte `SHIELD`; `dzielenie/zwijanie.js` coolCoil — 12 przedziałów zwojów z wymianą przez przerwę pola).
// KSIĘGA [jedn. 1/1 536 t]: konta `tor` (koniec toru, przesuwy, bufor), `podnosnik`, `magazyn` (suwnice, miejsca,
// wydawanie), wyjście `wydane`; zapas startowy — WEJŚCIE. Styk: wydane przez dzielenie + zapas startowy = tor + podnośnik +
// magazyn + wydane. PĘD: każda zmiana pędu wyrobu, platformy, mostu, wózka i głowicy — na konto konstrukcji.
// AGENT: wzory ciepła są kopią wzorów elementu (`coolBody`, `coolCoil`) — zmiana tam = zmiana tutaj (test porównuje).
import { UNITS_PER_TON } from '../wytop/komora.js';
import { METAL_FIZ, PASMO } from '../formowanie/linia.js';
import { ARK, ARK_CAP, ARK_N, ARK_ST, MV, MV_N } from '../dzielenie/model.js';
import { KAS, KAS_CAP, KAS_N, KAS_ST } from '../dzielenie/stojak.js';
import { KR, KR_CAP, KR_N, KR_ST } from '../dzielenie/zwijanie.js';
import { CHWYT, KASETA, PASS_Y, slotZ } from '../dzielenie/geometria.js';
import { COIL_LEN, ZWIJ, coilAngle, coilLenAt } from '../dzielenie/zwijanieGeom.js';
import { KOMPLEKS, MAGAZYN } from './uklad.js';
import { evalRamp, planLine, planRamp } from './ruchMasy.js';

const UT = UNITS_PER_TON;
const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
const YK = KOMPLEKS.YK;
const KRAD = PASMO.Kr;
const TREF = PASMO.Tref;
const ENV4 = (PASMO.Tenv / TREF) ** 4;
const MS = METAL_FIZ[0];
const MC = METAL_FIZ[1];
const TAU = Math.PI * 2;
const C = ZWIJ.coil;
/** Ściana arkusza zwrócona do sąsiada w kasecie (jak `dzielenie/model.js`). */
export const SHIELD = 0.12;
const NS = KASETA.n;
const SW_ = MAGAZYN.suwnica;

/** Rekord wyrobu (`view.p`, krok `MG_N`): położenie — środek spodu (x, z kompleksu, y K-7). */
export const MG = Object.freeze({
  st: 0, typ: 1, units: 2, id: 3, born: 4, x: 5, y: 6, z: 7, vx: 8, vy: 9, vz: 10, ax: 11, ay: 12, az: 13,
  px: 14, py: 15, pz: 16, loc: 17, line: 18, t0: 19, x0: 20, y0: 21, z0: 22, ex: 23, ez: 24, P: 25,
  tW: 32, Tavg: 33, flag: 34, nxt: 35, half: 36, mass: 37, n: 38, Tin: 39
});
export const MG_N = 40;
export const MG_CAP = 48;
export const MG_ST = Object.freeze({ WOLNY: 0, TOR: 1, PRZESUW: 2, BUFOR: 3, PODNOSNIK: 4, WEJSCIE: 5, SUWNICA: 6, MIEJSCE: 7, WYDANIE: 8 });
export const MG_ST_NAMES = Object.freeze(['wolny', 'koniec toru', 'przesuw', 'bufor', 'podnośnik', 'na podnośniku', 'suwnica', 'miejsce', 'wydawanie']);
/** Bity `flag`: wydanie z marszu, zapas startowy, zarezerwowany przez suwnicę. */
export const MG_F = Object.freeze({ PRZELEW: 1, ZAPAS: 2, REZ: 4 });
/** Konto księgi stanu (−1 — brak): 0 tor, 1 podnośnik, 2 magazyn. */
const ACC = Int8Array.of(-1, 0, 0, 0, 1, 1, 2, 2, 2);

/** Suwnica (`view.sw`, krok `SW_N`): most w x, wózek w z, głowica — spód głowicy y (K-7). */
export const SW = Object.freeze({
  bay: 0, side: 1, x: 2, z: 3, y: 4, vx: 5, vz: 6, vy: 7, ax: 8, az: 9, ay: 10, ph: 11, t0: 12, P: 13,
  sx: 20, sz: 21, sy: 22, job: 23, prod: 24, sk: 25, si: 26, dk: 27, di: 28, mx: 29, pX: 30, pZ: 31, pY: 32,
  field: 33, busy: 34, wait: 35, homeX: 36, jobs: 37, tx: 38, tz: 39, ty: 40, nxt: 41, jx: 42, jz: 43, jy: 44, mvT: 45
});
export const SW_N = 48;
export const SW_CAP = 4;
export const SW_PH = Object.freeze({ WOLNA: 0, DOJAZD: 1, CZEKA: 2, CHWYT: 3, PODNOSI: 4, JAZDA: 5, OPUSZCZA: 6, PUSZCZA: 7, POWROT: 8 });
export const SW_PH_NAMES = Object.freeze(['wolna', 'dojazd', 'czeka na stół', 'chwyt', 'podnosi', 'jazda', 'opuszcza', 'puszcza', 'powrót']);
export const SW_JOB = Object.freeze({ BRAK: 0, ODLOZ: 1, WYDAJ: 2, PRZELEW: 3 });
/** Rodzaje miejsc źródła i celu zadania. */
const K_LIFT = 1;
const K_PLACE = 2;
const K_ISSUE = 3;

/** Podnośnik (`view.lf`, krok `LF_N`): y — wierzch platformy (K-7). */
export const LF = Object.freeze({ bay: 0, x: 1, z: 2, y: 3, vy: 4, ay: 5, st: 6, t0: 7, y0: 8, dy: 9, prod: 10, py: 11, yDown: 12, yUp: 13, P: 14, ups: 21 });
export const LF_N = 24;
export const LF_CAP = 4;
export const LF_ST = Object.freeze({ DOL: 0, LADUJE: 1, JEDZIE: 2, GORA: 3, WRACA: 4 });
export const LF_ST_NAMES = Object.freeze(['na dole', 'ładuje', 'w górę', 'na górze', 'w dół']);

/**
 * (runda 2, etap 4) STÓŁ WYDAWANIA z klapami (`view.is`, krok `IS_N`; indeks = numer suwnicy): y — wierzch stołu (K-7),
 * a — kąt klap od poziomu (0 zamknięte, π/2 otwarte — wiszą w szybie), `P` — plan S5 bieżącego ruchu, `pyT` / `pyL` —
 * pęd stołu i klap w pionie (konto konstrukcji), `wL` — szerokość liścia (połowa otworu w z).
 */
export const IS = Object.freeze({ st: 0, t0: 1, y: 2, vy: 3, ay: 4, a: 5, va: 6, aa: 7, P: 8, pyT: 14, pyL: 15, yUp: 16, yDown: 17, wL: 18, x: 19, z: 20, bay: 21, n: 22 });
export const IS_N = 24;
export const IS_ST = Object.freeze({ ZAMKNIETY: 0, OTWIERA: 1, PODNOSI: 2, GOTOWY: 3, OPUSZCZA: 4, ZAMYKA: 5 });
export const IS_ST_NAMES = Object.freeze(['zamknięty', 'klapy w dół', 'stół w górę', 'gotowy', 'stół w dół', 'klapy zamykają']);

/** Kopia arkusza kasety (`view.sh`, krok `SH_N` — rekord ciała `ARK_N` + półszerokość ruchu + numer ciała): x, y, z
 *  liczone względem środka spodu kasety w układzie komory. */
export const SH_N = ARK_N + 2;
/** Liczniki (`view.l`). */
export const ML = Object.freeze({
  tor: 0, pod: 1, mag: 2, wydK: 3, wydR: 4, zapas: 5, przyjete: 6, nTor: 7, nPod: 8, nMag: 9, nWydK: 10, nWydR: 11,
  przelew: 12, awaria: 13, nextId: 14, zamK: 15, zamR: 16, czekaK: 17, czekaR: 18, odlozen: 19, wydan: 20, time: 21,
  maxK: 22, maxR: 23
});
export const ML_N = 28;

/** Zamówienia: pierwsze po [s] (+ 0…30 s), mnożnik odstępów — kasety, kręgi (runda 2, etap 4). */
const ORD_START = Float64Array.of(60, 150);
const ORD_SLOW = Float64Array.of(1, 1.3);

/** Zapas startowy: wiek [s] po kolei (najstarszy pierwszy) — po 5 kaset i 5 kręgów; T przy wjeździe do magazynu [K]. */
export const ZAPAS = Object.freeze({ ages: Object.freeze([270, 210, 150, 90, 30]), tKas: Object.freeze([910, 760]), tKr: Object.freeze([970, 820]) });

/**
 * STYGNIĘCIE ARKUSZY KASETY (kopia `coolBody` elementu dzielenia: 4 węzły, promieniowanie z obu dużych ścian i brzegów,
 * ściana zwrócona do zajętego sąsiedniego slotu osłonięta `SHIELD`): `n` rekordów `SH_N` od `base` w `S` (posortowane po
 * slocie), krok `IO[0]` [s]; wynik — średnia T [K] w `IO[0]`. Bez alokacji.
 */
export function coolSheetsRec(S, base, n, IO) {
  const h = IO[0];
  let s = 0;
  for (let j = 0; j < n; j++) {
    const o = base + j * SH_N;
    const cu = S[o + ARK.cu];
    const es = MS.es + (MC.es - MS.es) * cu;
    const t = 0.5 * (S[o + ARK.tB] + S[o + ARK.tF]);
    const Lb = Math.max(1, S[o + ARK.len]);
    const Wb = Math.max(1, 0.5 * (S[o + ARK.wB] + S[o + ARK.wF]));
    const edge = 2 * (Lb + Wb) / (Lb * Wb);
    const slot = S[o + ARK.slot];
    const fa = slot > 0 && j > 0 ? SHIELD : 1;
    const fb = slot < NS - 1 && j < n - 1 ? SHIELD : 1;
    const k = KRAD * es * (edge + (fa + fb) / t) * h;
    for (let q = 0; q < 4; q++) {
      const T = S[o + ARK.T0 + q];
      const tr = T / TREF;
      S[o + ARK.T0 + q] = T - k * (tr * tr * tr * tr - ENV4);
      s += S[o + ARK.T0 + q];
    }
  }
  IO[0] = n > 0 ? s / (4 * n) : 0;
}

/**
 * STYGNIĘCIE KRĘGU (kopia `coolCoil` elementu zwijania: przedziały zwojów, brzegi, lico zewnętrzne, otwór, wymiana między
 * zwojami przez przerwę pola): rekord `KR_N` od `o` w `R`, krok `IO[0]` [s]; średnia T w `R[o + KR.Tavg]`. Bez alokacji.
 */
export function coolCoilRec(R, o, IO) {
  const h = IO[0];
  const Th = R[o + KR.Th];
  const nb = Math.min(C.bins, Math.max(1, Math.ceil(Th / TAU - 1e-9)));
  const cu = R[o + KR.cu];
  const e = MS.es + (MC.es - MS.es) * cu;
  const eEff = 1 / (2 / e - 1);
  const eEdge = 2 / (C.y1 - C.y0);
  const eFace = 1 / C.t;
  const k = KRAD * h;
  let prevT4 = -1;
  for (let b = 0; b < nb; b++) {
    const Tb = R[o + KR.T0 + b];
    const tr = Tb / TREF;
    const T4 = tr * tr * tr * tr;
    let dq = e * eEdge * (T4 - ENV4);
    if (b === nb - 1) dq += e * eFace * (T4 - ENV4);
    if (b === 0) dq += 0.25 * e * eFace * (T4 - ENV4);
    if (b > 0) dq += eEff * eFace * (T4 - prevT4);
    if (b < nb - 1) { const tn = R[o + KR.T0 + b + 1] / TREF; dq += eEff * eFace * (T4 - tn * tn * tn * tn); }
    prevT4 = T4;
    R[o + KR.T0 + b] = Tb - k * dq;
  }
  let s = 0; let m = 0;
  for (let b = 0; b < nb; b++) {
    const w = Math.max(0, Math.min(R[o + KR.L], coilLenAt(TAU * (b + 1))) - coilLenAt(TAU * b));
    s += R[o + KR.T0 + b] * w; m += w;
  }
  R[o + KR.Tavg] = m > 0 ? s / m : 0;
}

/**
 * @param {object} [o]
 * @param {number} [o.metal]      0 stal, 1 miedź (zapas startowy)
 * @param {number} [o.seed]       ziarno zamówień
 * @param {boolean} [o.zapas]     zapas startowy (po 5 kaset i kręgów)
 * @param {boolean} [o.zamowienia] false — bez zamówień (test pełnego magazynu: wydanie z marszu)
 */
export function createWarehouse({ metal = 0, seed = 23, zapas = true, zamowienia = true } = {}) {
  const P = new Float64Array(MG_CAP * MG_N);
  const SH = new Float64Array(MG_CAP * NS * SH_N);
  const CR = new Float64Array(MG_CAP * KR_N);
  const SWR = new Float64Array(SW_CAP * SW_N);
  const LFR = new Float64Array(LF_CAP * LF_N);
  const L = new Float64Array(ML_N);
  const PD = new Float64Array(3);                 // pęd konstrukcji (reakcje napędów) [t·j./s]
  const SC = new Float64Array(8);                 // brudnopis: położenie, ruch
  const RE = new Float64Array(4);                 // wynik `evalRamp`
  const RN = new Float64Array(1);                 // wynik losowania
  // (runda 2, etap 4) strumienie losowań: 0 — zapas startowy i zamówienia kaset, 1 — zamówienia kręgów (zmiana nastaw
  // jednego wyrobu nie przestawia zamówień drugiego)
  const rs = new Uint32Array(2);
  rs[0] = (seed >>> 0) ^ 0x2545F491;
  rs[1] = ((seed >>> 0) ^ 0x9E3779B9) >>> 0;
  // zamówienia: [typ] następne zamówienie [s], oczekujące, tempo produkcji [1/s] (wygładzone)
  const ORD = new Float64Array(6);
  // tor kaset po pokładzie: wyrób na przesuwie wzdłuż toru (−1 — wolny), wyroby na przesuwach poprzecznych w węzłach
  // podnośników W / E (tor zajęty do ich końca — przesuw do dalszego węzła przejeżdżałby przez nie)
  const XS = Int32Array.of(-1);
  const LAT = Int32Array.of(-1, -1);
  const PREF = Int32Array.of(0);                  // połowa kaset na zmianę przy remisie
  const KAS_RATE0 = 1 / 32;

  // --- MIEJSCA, STANOWISKA, PODNOŚNIKI, SUWNICE (budowa raz) ---
  const BAYS = [MAGAZYN.K, MAGAZYN.R];
  const plX = []; const plZ = []; const plBay = []; const plHalf = [];
  const ring = [[[], []], [[], []]];              // [skład][połowa] → indeksy miejsc w kolejności pierścienia
  BAYS.forEach((B, b) => {
    B.place.forEach((list, h) => list.forEach(([c, r]) => { ring[b][h].push(plX.length); plX.push(B.cols[c]); plZ.push(B.rows[r]); plBay.push(b); plHalf.push(h); }));
  });
  const NPL = plX.length;
  const PLX = Float64Array.from(plX);
  const PLZ = Float64Array.from(plZ);
  const PLB = Int8Array.from(plBay);
  const PLH = Int8Array.from(plHalf);
  const POC = new Int32Array(NPL).fill(-1);
  const PRS = new Int32Array(NPL).fill(-1);
  const RING = ring.map((byBay) => byBay.map((list) => Int32Array.from(list)));
  const HEAD = new Int32Array(4);                 // głowa pierścienia [skład · 2 + połowa]
  const isX = []; const isZ = []; const isBay = [];
  BAYS.forEach((B, b) => B.issue.forEach(([c, r]) => { isX.push(B.cols[c]); isZ.push(B.rows[r]); isBay.push(b); }));
  const NIS = isX.length;
  const ISX = Float64Array.from(isX);
  const ISZ = Float64Array.from(isZ);
  const ISB = Int8Array.from(isBay);
  const IOC = new Int32Array(NIS).fill(-1);
  const IRS = new Int32Array(NIS).fill(-1);
  // stanowiska wydawania i podnośniki: indeks = skład · 2 + połowa = numer suwnicy (0 / 1 — kasety W / E, 2 / 3 — kręgi
  // W (linia Z1) / E (linia Z2))
  const FLOOR = MAGAZYN.floorY + MAGAZYN.stand;
  // (runda 2, etap 4) stoły wydawania: na starcie szyby zamknięte, stół na dole
  const ST_ = MAGAZYN.stol;
  const ISR = new Float64Array(NIS * IS_N);
  for (let s = 0; s < NIS; s++) {
    const o = s * IS_N;
    const B = BAYS[ISB[s]];
    ISR[o + IS.st] = IS_ST.ZAMKNIETY; ISR[o + IS.yUp] = FLOOR; ISR[o + IS.yDown] = FLOOR - ST_.drop; ISR[o + IS.y] = FLOOR - ST_.drop;
    ISR[o + IS.wL] = B.hz + 25; ISR[o + IS.x] = ISX[s]; ISR[o + IS.z] = ISZ[s]; ISR[o + IS.bay] = ISB[s];
  }
  {
    let k = 0;
    BAYS.forEach((B, b) => B.lifts.forEach(([c, r]) => {
      const o = k * LF_N;
      LFR[o + LF.bay] = b; LFR[o + LF.x] = B.cols[c]; LFR[o + LF.z] = B.rows[r];
      LFR[o + LF.yDown] = B.deckY; LFR[o + LF.yUp] = FLOOR; LFR[o + LF.y] = B.deckY; LFR[o + LF.prod] = -1;
      k++;
    }));
  }
  // końce torów (pokład): 0 — kasety, 1 / 2 — sanie Z1 / Z2
  const T0X = Float64Array.of(MAGAZYN.K.t0[0][0], MAGAZYN.R.t0[0][0], MAGAZYN.R.t0[1][0]);
  const T0Z = Float64Array.of(MAGAZYN.K.t0[0][1], MAGAZYN.R.t0[0][1], MAGAZYN.R.t0[1][1]);
  const T0Y = Float64Array.of(MAGAZYN.K.deckY, MAGAZYN.R.deckY, MAGAZYN.R.deckY);
  // węzły toru kaset (pokład): x kolumny podnośnika połowy, z wiersza toru
  const JX = Float64Array.of(MAGAZYN.K.cols[MAGAZYN.K.lifts[0][0]], MAGAZYN.K.cols[MAGAZYN.K.lifts[1][0]]);
  const JZ = MAGAZYN.K.rows[MAGAZYN.K.track];
  // suwnice: 0 / 1 — skład K W / E, 2 / 3 — skład R W / E; wysokości głowicy (spód) — chwyt i przenoszenie
  const YE = Float64Array.of(FLOOR + MAGAZYN.K.h + SW_.gap, FLOOR + MAGAZYN.R.h + SW_.gap);
  const YC = Float64Array.of(YE[0] + MAGAZYN.K.h + SW_.clear, YE[1] + MAGAZYN.R.h + SW_.clear);
  for (let k = 0; k < SW_CAP; k++) {
    const o = k * SW_N;
    const b = k >> 1;
    const B = BAYS[b];
    SWR[o + SW.bay] = b; SWR[o + SW.side] = k & 1;
    // spoczynek startowy: nad kolumną podnośnika swojej połowy
    SWR[o + SW.homeX] = B.cols[B.lifts[k & 1][0]];
    SWR[o + SW.x] = SWR[o + SW.homeX];
    SWR[o + SW.z] = 0.5 * (B.rows[0] + B.rows[B.rows.length - 1]);
    SWR[o + SW.y] = YE[b];
    SWR[o + SW.prod] = -1;
  }
  const MB = SW_.mBridge + SW_.mTrolley + SW_.mHead;
  const MT = SW_.mTrolley + SW_.mHead;

  // --- POMOCNICZE (bez alokacji) ---
  function rnd(q = 0) {
    let t = (rs[q] = (rs[q] + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    RN[0] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function freeProduct() { for (let i = 0; i < MG_CAP; i++) if (P[i * MG_N + MG.st] === MG_ST.WOLNY) return i; return -1; }
  /** Zmiana stanu wyrobu i razem konta księgi (każda masa ma jednego właściciela). */
  function move(i, st) {
    const o = i * MG_N;
    const u = P[o + MG.units];
    const a = ACC[P[o + MG.st]];
    if (a >= 0) { L[ML.tor + a] -= u; L[ML.nTor + a]--; }
    P[o + MG.st] = st;
    const b = ACC[st];
    if (b >= 0) { L[ML.tor + b] += u; L[ML.nTor + b]++; }
  }
  function setRest(i, x, y, z) {
    const o = i * MG_N;
    P[o + MG.x] = x; P[o + MG.y] = y; P[o + MG.z] = z;
    P[o + MG.vx] = 0; P[o + MG.vy] = 0; P[o + MG.vz] = 0; P[o + MG.ax] = 0; P[o + MG.ay] = 0; P[o + MG.az] = 0;
  }
  /** Wolne miejsce połowy h składu b od głowy pierścienia (−1 — połowa pełna). */
  function ringFree(b, h) {
    const R = RING[b][h];
    const n = R.length;
    const hd = HEAD[b * 2 + h];
    for (let k = 0; k < n; k++) { const q = R[(hd + k) % n]; if (POC[q] < 0 && PRS[q] < 0) return q; }
    return -1;
  }
  function ringCount(b, h) { const R = RING[b][h]; let n = 0; for (let k = 0; k < R.length; k++) if (POC[R[k]] < 0 && PRS[R[k]] < 0) n++; return n; }
  /**
   * Stanowisko wydawania s wolne do rezerwacji: bez rezerwacji, a szyb zamknięty albo poprzedni wyrób już zjeżdża pod
   * posadzkę (suwnica jedzie po następny; szyb otworzy się zaraz po zamknięciu, suwnica czeka nad nim na stół w górze).
   */
  const issueFree = (s) => {
    if (IRS[s] >= 0) return false;
    const st = ISR[s * IS_N + IS.st];
    return st === IS_ST.ZAMKNIETY || st === IS_ST.OPUSZCZA || st === IS_ST.ZAMYKA;
  };
  /** Zajęcie miejsca q (głowa pierścienia przechodzi za nie). */
  function takePlace(q) {
    const b = PLB[q];
    const h = PLH[q];
    const R = RING[b][h];
    for (let k = 0; k < R.length; k++) if (R[k] === q) { HEAD[b * 2 + h] = (k + 1) % R.length; break; }
  }
  function stock(typ) {
    let n = 0;
    for (let i = 0; i < MG_CAP; i++) { const o = i * MG_N; if (P[o + MG.st] === MG_ST.MIEJSCE && P[o + MG.typ] === typ) n++; }
    return n;
  }
  /** Wyroby w drodze do połowy h składu b (przesuwy, podnośnik — jeszcze nieodłożone, bez wydania z marszu). */
  function enroute(b, h) {
    let n = 0;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      const st = P[o + MG.st];
      if ((st === MG_ST.PRZESUW || st === MG_ST.PODNOSNIK || st === MG_ST.WEJSCIE) && P[o + MG.typ] === b && P[o + MG.half] === h) n++;
    }
    return n;
  }
  const capOf = (b) => RING[b][0].length + RING[b][1].length;

  // --- CIEPŁO (kopie wzorów elementu — `coolSheetsRec`, `coolCoilRec`) ---
  const HT = new Float64Array(1);
  function coolSheets(i, h) {
    HT[0] = h;
    coolSheetsRec(SH, i * NS * SH_N, P[i * MG_N + MG.n], HT);
    P[i * MG_N + MG.Tavg] = HT[0];
  }
  function coolCoil(i, h) {
    HT[0] = h;
    coolCoilRec(CR, i * KR_N, HT);
    P[i * MG_N + MG.Tavg] = CR[i * KR_N + KR.Tavg];
  }

  // --- WEJŚCIE Z DZIELENIA (kopie rekordów z ostatniego kroku przed wydaniem za bramę — jak `odbior.js`) ---
  const prevKas = new Float64Array(KAS_CAP);
  const prevKr = new Float64Array(KR_CAP);
  const stageKas = new Float64Array(KAS_CAP * NS * SH_N);
  const stageKasN = new Int32Array(KAS_CAP);
  const stageKasU = new Float64Array(KAS_CAP);
  const stageKr = new Float64Array(KR_CAP * KR_N);
  // środek spodu kasety na końcu toru WYJAZD (układ komory) — odniesienie kopii arkuszy
  const KREF_X = (KASETA.x0 + KASETA.x1) / 2 + KASETA.exit.dx;
  const KREF_Z = (KASETA.z0 + KASETA.z1) / 2 + KASETA.out.dz;
  const KREF_Y = KASETA.y0;

  function newProduct(typ, units, born, t0) {
    const i = freeProduct();
    if (i < 0) return -1;
    const o = i * MG_N;
    for (let k = 0; k < MG_N; k++) P[o + k] = 0;
    P[o + MG.typ] = typ; P[o + MG.units] = units; P[o + MG.id] = L[ML.nextId]++; P[o + MG.born] = born;
    P[o + MG.mass] = (typ === 0 ? KASETA.mass : 0) + units / UT;
    P[o + MG.line] = -1; P[o + MG.loc] = -1; P[o + MG.half] = -1;
    if (t0 >= 0) {
      setRest(i, T0X[t0], T0Y[t0], T0Z[t0]);
      // koniec toru zajęty drugi raz — awaria (wyrób czeka w kolejce końca toru)
      for (let j = 0; j < MG_CAP; j++) if (j !== i && P[j * MG_N + MG.st] === MG_ST.TOR && P[j * MG_N + MG.loc] === t0) { L[ML.awaria]++; break; }
      P[o + MG.st] = MG_ST.WOLNY;
      P[o + MG.loc] = t0;
      move(i, MG_ST.TOR);
      L[ML.przyjete] += units;
    }
    return i;
  }

  /** Wyroby wydane przez dzielenie w tym kroku → koniec toru (kaseta) / koniec toru sań (krąg). */
  function arrivals(divider) {
    const V = divider.view;
    const KS = V.kas;
    const KRS = divider.coiler.view.kr;
    for (let c = 0; c < KAS_CAP; c++) {
      const st = KS[c * KAS_N + KAS.st];
      if (prevKas[c] === KAS_ST.WYJAZD && st !== KAS_ST.WYJAZD) {
        const i = newProduct(0, stageKasU[c], L[ML.time], 0);
        if (i >= 0) {
          const n = stageKasN[c];
          P[i * MG_N + MG.n] = n;
          for (let k = 0; k < n * SH_N; k++) SH[i * NS * SH_N + k] = stageKas[c * NS * SH_N + k];
          coolSheets(i, 0);
          P[i * MG_N + MG.Tin] = P[i * MG_N + MG.Tavg];
          tick(0);
        }
      }
      prevKas[c] = st;
      if (st === KAS_ST.WYJAZD) {
        stageKasU[c] = KS[c * KAS_N + KAS.units];
        const B = V.bodies;
        const MVR = V.mov;
        let n = 0;
        for (let i = 0; i < ARK_CAP && n < NS; i++) {
          const b = i * ARK_N;
          if (B[b + ARK.st] !== ARK_ST.WYJAZD || B[b + ARK.kas] !== c) continue;
          const q = (c * NS + n) * SH_N;
          for (let k = 0; k < ARK_N; k++) stageKas[q + k] = B[b + k];
          // położenie względem środka spodu kasety (kaseta na końcu toru: dx = `exit.dx` — tam kopia jest brana)
          const dx = KS[c * KAS_N + KAS.dx];
          const dz = KS[c * KAS_N + KAS.dz];
          stageKas[q + ARK.x] = B[b + ARK.x] - ((KASETA.x0 + KASETA.x1) / 2 + dx);
          stageKas[q + ARK.z] = B[b + ARK.z] - ((KASETA.z0 + KASETA.z1) / 2 + dz);
          stageKas[q + ARK.y] = B[b + ARK.y] - KASETA.y0;
          stageKas[q + ARK_N] = MVR[i * MV_N + MV.hw];
          stageKas[q + ARK_N + 1] = i;
          n++;
        }
        // arkusze po slocie (kolejność dla osłony sąsiadów)
        for (let a = 1; a < n; a++) for (let j = a; j > 0 && stageKas[(c * NS + j) * SH_N + ARK.slot] < stageKas[(c * NS + j - 1) * SH_N + ARK.slot]; j--) {
          const qa = (c * NS + j) * SH_N; const qb = qa - SH_N;
          for (let k = 0; k < SH_N; k++) { const t = stageKas[qa + k]; stageKas[qa + k] = stageKas[qb + k]; stageKas[qb + k] = t; }
        }
        stageKasN[c] = n;
      }
    }
    for (let c = 0; c < KR_CAP; c++) {
      const q = c * KR_N;
      const st = KRS[q + KR.st];
      if (prevKr[c] === KR_ST.WYJAZD && st !== KR_ST.WYJAZD) {
        const line = stageKr[q + KR.zw] | 0;
        const i = newProduct(1, stageKr[q + KR.units], L[ML.time], 1 + line);
        if (i >= 0) {
          P[i * MG_N + MG.line] = line;
          for (let k = 0; k < KR_N; k++) CR[i * KR_N + k] = stageKr[q + k];
          coolCoil(i, 0);
          P[i * MG_N + MG.Tin] = P[i * MG_N + MG.Tavg];
          tick(1);
        }
      }
      prevKr[c] = st;
      if (st === KR_ST.WYJAZD) for (let k = 0; k < KR_N; k++) stageKr[q + k] = KRS[q + k];
    }
  }
  /** Tempo produkcji wyrobu typ (wygładzone, τ `RATE_TAU`): przyjście. */
  function tick(typ) { ORD[4 + typ] += 1 / RATE_TAU; }
  const RATE_TAU = 300;
  const RATE_K = Math.exp(-KOMPLEKS.DT / RATE_TAU);

  // --- ZAMÓWIENIA (zastępcze wydawanie): „ciężarówka” po 2–4 wyroby; odstęp = liczba · T_prod · U · (1,5 − fill) —
  // średnio w tempie produkcji, rzadziej przy pustym magazynie, częściej przy pełnym (zapas rośnie i maleje wyraźnie)
  function orders() {
    for (let typ = 0; typ < 2; typ++) {
      ORD[4 + typ] *= RATE_K;
      if (!zamowienia || L[ML.time] < ORD[typ]) continue;
      rnd(typ);
      const n = 2 + Math.floor(RN[0] * 3);
      ORD[2 + typ] += n;
      L[ML.zamK + typ] += n;
      const fill = stock(typ) / capOf(typ);
      const Tp = 1 / Math.max(ORD[4 + typ], 1 / 120);
      rnd(typ);
      ORD[typ] = L[ML.time] + n * Tp * (0.5 + RN[0]) * (1.5 - fill) * ORD_SLOW[typ];
    }
    L[ML.czekaK] = ORD[2]; L[ML.czekaR] = ORD[3];
  }

  // --- PRZESUWY I PODNOŚNIKI ---
  /** Przesuw wyrobu i (pokład) do (x, z) — plan, początek; `nxt`: 10 + k — węzeł toru podnośnika kaset k (potem przesuw
   *  poprzeczny), 2 + k — podnośnik k. */
  function startSlide(i, x, z, nxt) {
    const o = i * MG_N;
    const dx = x - P[o + MG.x];
    const dz = z - P[o + MG.z];
    const D = Math.sqrt(dx * dx + dz * dz);
    const Lm = MAGAZYN.przesuw.lim;
    planRamp(D, Lm[0], Lm[1], Lm[2], PSL);
    for (let k = 0; k < 5; k++) P[o + MG.P + k] = PSL[k];
    P[o + MG.t0] = L[ML.time]; P[o + MG.x0] = P[o + MG.x]; P[o + MG.z0] = P[o + MG.z]; P[o + MG.y0] = P[o + MG.y];
    P[o + MG.ex] = D > 0 ? dx / D : 0; P[o + MG.ez] = D > 0 ? dz / D : 0;
    P[o + MG.nxt] = nxt;
    move(i, MG_ST.PRZESUW);
  }
  const PSL = new Float64Array(8);
  const PL7 = new Float64Array(8);
  function liftFree(k) { const o = k * LF_N; return LFR[o + LF.st] === LF_ST.DOL && LFR[o + LF.prod] < 0; }
  function liftPlan(k, up) {
    const o = k * LF_N;
    const Lm = MAGAZYN.podnosnik.lim;
    const D = LFR[o + LF.yUp] - LFR[o + LF.yDown];
    planRamp(D, Lm[0], Lm[1], Lm[2], PL7);
    for (let q = 0; q < 5; q++) LFR[o + LF.P + q] = PL7[q];
    LFR[o + LF.t0] = L[ML.time];
    LFR[o + LF.y0] = up ? LFR[o + LF.yDown] : LFR[o + LF.yUp];
    LFR[o + LF.dy] = up ? 1 : -1;
    LFR[o + LF.st] = up ? LF_ST.JEDZIE : LF_ST.WRACA;
  }

  function conveyors() {
    const t = L[ML.time];
    // ruch wyrobów na przesuwach
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (P[o + MG.st] !== MG_ST.PRZESUW) continue;
      for (let k = 0; k < 5; k++) PSL[k] = P[o + MG.P + k];
      evalRamp(PSL, t - P[o + MG.t0], RE);
      const ex = P[o + MG.ex]; const ez = P[o + MG.ez];
      P[o + MG.x] = P[o + MG.x0] + ex * RE[0]; P[o + MG.z] = P[o + MG.z0] + ez * RE[0];
      P[o + MG.vx] = ex * RE[1]; P[o + MG.vz] = ez * RE[1]; P[o + MG.ax] = ex * RE[2]; P[o + MG.az] = ez * RE[2];
      if (t - P[o + MG.t0] >= PSL[3]) {
        const nxt = P[o + MG.nxt];
        setRest(i, P[o + MG.x], P[o + MG.y], P[o + MG.z]);
        if (nxt >= 10) {
          // węzeł toru: od razu (ze spoczynku) przesuw poprzeczny na podnośnik połowy; tor zajęty do końca tego przesuwu
          const k = nxt - 10;
          XS[0] = -1; LAT[k] = i;
          startSlide(i, LFR[k * LF_N + LF.x], LFR[k * LF_N + LF.z], 2 + k);
        } else {
          const k = nxt - 2;
          if (k < 2) LAT[k] = -1;
          move(i, MG_ST.PODNOSNIK);
          P[o + MG.loc] = k;
          liftPlan(k, true);
        }
      }
    }
    // kasety: koniec toru → węzeł podnośnika połowy (przesuw po pokładzie wolny; podnośnik połowy na dole i wolny; droga
    // do węzła nie przechodzi przez przesuw poprzeczny w bliższym węźle). Połowa: więcej wolnych miejsc (z wyrobami w
    // drodze), przy remisie na zmianę; gdy jej podnośnik zajęty — druga połowa (linia nie czeka na magazyn)
    if (XS[0] < 0) {
      let best = -1;
      for (let i = 0; i < MG_CAP; i++) { const o = i * MG_N; if (P[o + MG.st] === MG_ST.TOR && P[o + MG.loc] === 0 && (best < 0 || P[o + MG.id] < P[best * MG_N + MG.id])) best = i; }
      if (best >= 0) {
        const fw = ringCount(0, 0) - enroute(0, 0);
        const fe = ringCount(0, 1) - enroute(0, 1);
        const pref = fw > fe ? 0 : fe > fw ? 1 : PREF[0];
        let k = -1;
        for (let n = 0; n < 2 && k < 0; n++) {
          const c = n === 0 ? pref : 1 - pref;
          if (!liftFree(c)) continue;
          let clear = true;
          for (let j = 0; j < 2; j++) if (LAT[j] >= 0 && JX[j] <= JX[c] + 1e-6) clear = false;
          if (clear) k = c;
        }
        if (k >= 0) {
          XS[0] = best;
          PREF[0] = 1 - k;
          LFR[k * LF_N + LF.st] = LF_ST.LADUJE; LFR[k * LF_N + LF.prod] = best;
          P[best * MG_N + MG.half] = k;
          startSlide(best, JX[k], JZ, 10 + k);
        }
      }
    }
    // kręgi: koniec toru sań linii → podnośnik linii
    for (let line = 0; line < 2; line++) {
      const k = 2 + line;
      if (!liftFree(k)) continue;
      let best = -1;
      for (let i = 0; i < MG_CAP; i++) { const o = i * MG_N; if (P[o + MG.st] === MG_ST.TOR && P[o + MG.loc] === 1 + line && (best < 0 || P[o + MG.id] < P[best * MG_N + MG.id])) best = i; }
      if (best < 0) continue;
      LFR[k * LF_N + LF.st] = LF_ST.LADUJE; LFR[k * LF_N + LF.prod] = best;
      P[best * MG_N + MG.half] = line;
      startSlide(best, LFR[k * LF_N + LF.x], LFR[k * LF_N + LF.z], 2 + k);
    }
    // podnośniki
    for (let k = 0; k < LF_CAP; k++) {
      const o = k * LF_N;
      const st = LFR[o + LF.st];
      if (st !== LF_ST.JEDZIE && st !== LF_ST.WRACA) { LFR[o + LF.vy] = 0; LFR[o + LF.ay] = 0; continue; }
      for (let q = 0; q < 5; q++) PL7[q] = LFR[o + LF.P + q];
      evalRamp(PL7, t - LFR[o + LF.t0], RE);
      const s = LFR[o + LF.dy];
      LFR[o + LF.y] = LFR[o + LF.y0] + s * RE[0]; LFR[o + LF.vy] = s * RE[1]; LFR[o + LF.ay] = s * RE[2];
      const i = LFR[o + LF.prod];
      if (i >= 0 && st === LF_ST.JEDZIE) { const po = i * MG_N; P[po + MG.y] = LFR[o + LF.y]; P[po + MG.vy] = LFR[o + LF.vy]; P[po + MG.ay] = LFR[o + LF.ay]; }
      if (t - LFR[o + LF.t0] >= PL7[3]) {
        LFR[o + LF.vy] = 0; LFR[o + LF.ay] = 0;
        if (st === LF_ST.JEDZIE) {
          LFR[o + LF.y] = LFR[o + LF.yUp]; LFR[o + LF.st] = LF_ST.GORA; LFR[o + LF.ups]++;
          if (i >= 0) { setRest(i, P[i * MG_N + MG.x], LFR[o + LF.yUp], P[i * MG_N + MG.z]); move(i, MG_ST.WEJSCIE); }
        } else { LFR[o + LF.y] = LFR[o + LF.yDown]; LFR[o + LF.st] = LF_ST.DOL; LFR[o + LF.prod] = -1; }
      }
    }
  }

  // --- SUWNICE (każda w swojej połowie: swój podnośnik k, swoje stanowisko wydawania k — bez strefy wspólnej) ---
  /** Położenie miejsca rodzaju `kind` i indeksu `idx` → SC[0] = x, SC[1] = z. */
  function posOf(kind, idx) {
    if (kind === K_LIFT) { SC[0] = LFR[idx * LF_N + LF.x]; SC[1] = LFR[idx * LF_N + LF.z]; }
    else if (kind === K_PLACE) { SC[0] = PLX[idx]; SC[1] = PLZ[idx]; }
    else { SC[0] = ISX[idx]; SC[1] = ISZ[idx]; }
  }
  function phase(k, ph) { const o = k * SW_N; SWR[o + SW.ph] = ph; SWR[o + SW.t0] = L[ML.time]; }
  /** Ruch po prostej do (tx, tz) albo pionowo do ty (`vert`); plan od bieżącego stanu (spoczynek). */
  function startMove(k, ph, vert) {
    const o = k * SW_N;
    SWR[o + SW.sx] = SWR[o + SW.x]; SWR[o + SW.sz] = SWR[o + SW.z]; SWR[o + SW.sy] = SWR[o + SW.y];
    if (vert) {
      const H = SW_.hoist;
      planRamp(Math.abs(SWR[o + SW.ty] - SWR[o + SW.y]), H[0], H[1], H[2], PL7);
      PL7[5] = 0; PL7[6] = 0;
    } else planLine(SWR[o + SW.tx] - SWR[o + SW.x], SWR[o + SW.tz] - SWR[o + SW.z], SW_.lim, PL7);
    for (let q = 0; q < 7; q++) SWR[o + SW.P + q] = PL7[q];
    SWR[o + SW.mvT] = PL7[3];
    phase(k, ph);
  }
  /** Zadanie: źródło (rodzaj, indeks), cel, wyrób → dojazd pusto do źródła. */
  function assign(k, job, i, sk, si, dk, di) {
    const o = k * SW_N;
    SWR[o + SW.job] = job; SWR[o + SW.prod] = i; SWR[o + SW.sk] = sk; SWR[o + SW.si] = si; SWR[o + SW.dk] = dk; SWR[o + SW.di] = di;
    SWR[o + SW.jobs]++;
    P[i * MG_N + MG.flag] = P[i * MG_N + MG.flag] | MG_F.REZ;
    posOf(sk, si);
    SWR[o + SW.tx] = SC[0]; SWR[o + SW.tz] = SC[1];
    startMove(k, SW_PH.DOJAZD, false);
  }
  /**
   * Wolna suwnica k szuka pracy: (1) ODŁOŻENIE wyrobu z górnego położenia swojego podnośnika na następne wolne miejsce
   * pierścienia swojej połowy (pierwszeństwo — linia nie czeka); połowa pełna — WYDANIE Z MARSZU na swoje stanowisko;
   * (2) WYDANIE: gdy czeka n zamówień, wśród n najstarszych wyrobów rodzaju (cały skład) najstarszy w swojej połowie —
   * na swoje stanowisko (dwie suwnice wydają naraz, kolejność wyjścia = kolejność wieku z dokładnością do równoległych zadań).
   */
  const OLD = new Int32Array(MG_CAP);
  function dispatch(k) {
    const b = k >> 1;
    const side = k & 1;
    const lo = k * LF_N;
    if (LFR[lo + LF.st] === LF_ST.GORA) {
      const i = LFR[lo + LF.prod];
      if (i >= 0 && !(P[i * MG_N + MG.flag] & MG_F.REZ)) {
        const q = ringFree(b, side);
        if (q >= 0) {
          PRS[q] = i;
          assign(k, SW_JOB.ODLOZ, i, K_LIFT, k, K_PLACE, q);
          return true;
        }
        if (issueFree(k)) {
          IRS[k] = i;
          P[i * MG_N + MG.flag] = P[i * MG_N + MG.flag] | MG_F.PRZELEW;
          if (ORD[2 + b] > 0) ORD[2 + b]--;
          assign(k, SW_JOB.PRZELEW, i, K_LIFT, k, K_ISSUE, k);
          return true;
        }
      }
    }
    // wyrób już jedzie na podnośnik albo podnośnikiem — wydania nie zaczyna (odłożenie ma pierwszeństwo: kaseta nie
    // czeka na górze podnośnika, aż suwnica skończy wydawanie)
    const lst = LFR[lo + LF.st];
    if (lst === LF_ST.LADUJE || lst === LF_ST.JEDZIE) return false;
    const n = ORD[2 + b];
    if (n > 0 && issueFree(k)) {
      // n najstarszych (bez zarezerwowanych) — wybór przez n przejść (n małe)
      let m = 0;
      for (let pass = 0; pass < n && pass < MG_CAP; pass++) {
        let old = -1;
        for (let i = 0; i < MG_CAP; i++) {
          const po = i * MG_N;
          if (P[po + MG.st] !== MG_ST.MIEJSCE || P[po + MG.typ] !== b || (P[po + MG.flag] & MG_F.REZ)) continue;
          let used = false;
          for (let j = 0; j < m; j++) if (OLD[j] === i) used = true;
          if (used) continue;
          if (old < 0 || P[po + MG.born] < P[old * MG_N + MG.born]) old = i;
        }
        if (old < 0) break;
        OLD[m++] = old;
        if (PLH[P[old * MG_N + MG.loc]] === side) {
          IRS[k] = old;
          ORD[2 + b]--;
          assign(k, SW_JOB.WYDAJ, old, K_PLACE, P[old * MG_N + MG.loc], K_ISSUE, k);
          return true;
        }
      }
    }
    return false;
  }
  /** Wyrób trzymany przez suwnicę k jedzie z głowicą. */
  function carry(k) {
    const o = k * SW_N;
    const i = SWR[o + SW.prod];
    if (i < 0 || P[i * MG_N + MG.st] !== MG_ST.SUWNICA) return;
    const po = i * MG_N;
    const b = k >> 1;
    P[po + MG.x] = SWR[o + SW.x]; P[po + MG.z] = SWR[o + SW.z]; P[po + MG.y] = SWR[o + SW.y] - SW_.gap - BAYS[b].h;
    P[po + MG.vx] = SWR[o + SW.vx]; P[po + MG.vz] = SWR[o + SW.vz]; P[po + MG.vy] = SWR[o + SW.vy];
    P[po + MG.ax] = SWR[o + SW.ax]; P[po + MG.az] = SWR[o + SW.az]; P[po + MG.ay] = SWR[o + SW.ay];
  }
  function cranes() {
    const t = L[ML.time];
    const h = KOMPLEKS.DT;
    for (let k = 0; k < SW_CAP; k++) {
      const o = k * SW_N;
      const b = k >> 1;
      let ph = SWR[o + SW.ph];
      // ruch w toku (jazda, podnoszenie, opuszczanie, powrót)
      if (ph === SW_PH.DOJAZD || ph === SW_PH.JAZDA || ph === SW_PH.POWROT || ph === SW_PH.PODNOSI || ph === SW_PH.OPUSZCZA) {
        for (let q = 0; q < 7; q++) PL7[q] = SWR[o + SW.P + q];
        const tau = t - SWR[o + SW.t0];
        evalRamp(PL7, tau, RE);
        if (ph === SW_PH.PODNOSI || ph === SW_PH.OPUSZCZA) {
          const s = ph === SW_PH.PODNOSI ? 1 : -1;
          SWR[o + SW.y] = SWR[o + SW.sy] + s * RE[0]; SWR[o + SW.vy] = s * RE[1]; SWR[o + SW.ay] = s * RE[2];
          SWR[o + SW.vx] = 0; SWR[o + SW.vz] = 0; SWR[o + SW.ax] = 0; SWR[o + SW.az] = 0;
        } else {
          const ca = PL7[5]; const cb = PL7[6];
          SWR[o + SW.x] = SWR[o + SW.sx] + ca * RE[0]; SWR[o + SW.z] = SWR[o + SW.sz] + cb * RE[0];
          SWR[o + SW.vx] = ca * RE[1]; SWR[o + SW.vz] = cb * RE[1]; SWR[o + SW.ax] = ca * RE[2]; SWR[o + SW.az] = cb * RE[2];
          SWR[o + SW.vy] = 0; SWR[o + SW.ay] = 0;
        }
        carry(k);
        if (tau < PL7[3]) { SWR[o + SW.busy] += h; continue; }
        // koniec ruchu: spoczynek dokładnie w celu
        SWR[o + SW.vx] = 0; SWR[o + SW.vz] = 0; SWR[o + SW.vy] = 0; SWR[o + SW.ax] = 0; SWR[o + SW.az] = 0; SWR[o + SW.ay] = 0;
        if (ph === SW_PH.PODNOSI || ph === SW_PH.OPUSZCZA) SWR[o + SW.y] = SWR[o + SW.ty];
        else { SWR[o + SW.x] = SWR[o + SW.tx]; SWR[o + SW.z] = SWR[o + SW.tz]; }
        carry(k);
        if (ph === SW_PH.DOJAZD) { phase(k, SW_PH.CHWYT); }
        else if (ph === SW_PH.PODNOSI) {
          posOf(SWR[o + SW.dk], SWR[o + SW.di]);
          SWR[o + SW.tx] = SC[0]; SWR[o + SW.tz] = SC[1];
          startMove(k, SW_PH.JAZDA, false);
        } else if (ph === SW_PH.JAZDA) {
          // (runda 2, etap 4) nad stanowiskiem wydawania opuszcza dopiero na stół w górze (klapy otwarte)
          if (SWR[o + SW.dk] === K_ISSUE && ISR[SWR[o + SW.di] * IS_N + IS.st] !== IS_ST.GOTOWY) phase(k, SW_PH.CZEKA);
          else { SWR[o + SW.ty] = YE[b]; startMove(k, SW_PH.OPUSZCZA, true); }
        }
        else if (ph === SW_PH.OPUSZCZA) { phase(k, SW_PH.PUSZCZA); }
        else if (ph === SW_PH.POWROT) { phase(k, SW_PH.WOLNA); }
        ph = SWR[o + SW.ph];
      }
      if (ph === SW_PH.CZEKA) {
        SWR[o + SW.busy] += h;
        SWR[o + SW.wait] += h;
        if (ISR[SWR[o + SW.di] * IS_N + IS.st] !== IS_ST.GOTOWY) continue;
        SWR[o + SW.ty] = YE[b];
        startMove(k, SW_PH.OPUSZCZA, true);
        continue;
      }
      if (ph === SW_PH.CHWYT) {
        // pole głowicy zamyka się (wyrób i głowica w spoczynku — prędkość względna 0)
        SWR[o + SW.field] = Math.min(1, (t - SWR[o + SW.t0]) / SW_.grip);
        SWR[o + SW.busy] += h;
        if (t - SWR[o + SW.t0] < SW_.grip) continue;
        const i = SWR[o + SW.prod];
        const sk = SWR[o + SW.sk];
        const si = SWR[o + SW.si];
        if (sk === K_LIFT) { liftPlan(si, false); LFR[si * LF_N + LF.prod] = -1; LFR[si * LF_N + LF.st] = LF_ST.WRACA; }
        else if (sk === K_PLACE) { POC[si] = -1; }
        move(i, MG_ST.SUWNICA);
        P[i * MG_N + MG.loc] = k;
        SWR[o + SW.ty] = YC[b];
        startMove(k, SW_PH.PODNOSI, true);
        continue;
      }
      if (ph === SW_PH.PUSZCZA) {
        SWR[o + SW.field] = Math.max(0, 1 - (t - SWR[o + SW.t0]) / SW_.release);
        SWR[o + SW.busy] += h;
        if (t - SWR[o + SW.t0] < SW_.release) continue;
        const i = SWR[o + SW.prod];
        const dk = SWR[o + SW.dk];
        const di = SWR[o + SW.di];
        const po = i * MG_N;
        P[po + MG.flag] = P[po + MG.flag] & ~MG_F.REZ;
        setRest(i, P[po + MG.x], FLOOR, P[po + MG.z]);
        if (dk === K_PLACE) { POC[di] = i; PRS[di] = -1; takePlace(di); P[po + MG.loc] = di; move(i, MG_ST.MIEJSCE); L[ML.odlozen]++; }
        else { IOC[di] = i; IRS[di] = -1; P[po + MG.loc] = di; P[po + MG.tW] = t; move(i, MG_ST.WYDANIE); }
        SWR[o + SW.prod] = -1; SWR[o + SW.job] = SW_JOB.BRAK; SWR[o + SW.field] = 0;
        phase(k, SW_PH.WOLNA);
        ph = SW_PH.WOLNA;
      }
      // wolna: nowe zadanie od razu; bez zadania czeka nad podnośnikiem swojej połowy (najczęstsze źródło następnego)
      if (ph === SW_PH.WOLNA && !dispatch(k) && Math.abs(SWR[o + SW.x] - SWR[o + SW.homeX]) > 1 && L[ML.time] - SWR[o + SW.t0] > 2) {
        SWR[o + SW.tx] = SWR[o + SW.homeX]; SWR[o + SW.tz] = LFR[k * LF_N + LF.z];
        startMove(k, SW_PH.POWROT, false);
      }
    }
  }

  // --- WYDAWANIE (runda 2, etap 4): STÓŁ W SZYBIE Z KLAPAMI. Postój wyrobu na stole w górze → stół opuszcza wyrób pod
  // posadzkę → klapy zamykają szyb → w chwili zamknięcia wyrób wychodzi z księgi (pod klapami; transport — inna sesja).
  // Rezerwacja stanowiska przez suwnicę otwiera szyb (klapy w dół, stół w górę). Każdy ruch — plan S5 od spoczynku do
  // spoczynku; pęd stołu (z wyrobem) i klap — na konto konstrukcji.
  function stationPlan(s, D, lim, st) {
    const o = s * IS_N;
    planRamp(D, lim[0], lim[1], lim[2], PL7);
    for (let q = 0; q < 5; q++) ISR[o + IS.P + q] = PL7[q];
    ISR[o + IS.t0] = L[ML.time];
    ISR[o + IS.st] = st;
  }
  function issue() {
    const t = L[ML.time];
    for (let s = 0; s < NIS; s++) {
      const o = s * IS_N;
      const st = ISR[o + IS.st];
      const i = IOC[s];
      if (st === IS_ST.ZAMKNIETY) {
        if (IRS[s] >= 0) stationPlan(s, Math.PI / 2, ST_.leafLim, IS_ST.OTWIERA);
        continue;
      }
      if (st === IS_ST.GOTOWY) {
        if (i >= 0 && t - P[i * MG_N + MG.tW] >= MAGAZYN.wydanie) stationPlan(s, ISR[o + IS.yUp] - ISR[o + IS.yDown], ST_.lim, IS_ST.OPUSZCZA);
        continue;
      }
      // ruch w toku: klapy (OTWIERA, ZAMYKA) albo stół (PODNOSI, OPUSZCZA)
      for (let q = 0; q < 5; q++) PL7[q] = ISR[o + IS.P + q];
      const tau = t - ISR[o + IS.t0];
      evalRamp(PL7, tau, RE);
      const done = tau >= PL7[3];
      if (st === IS_ST.OTWIERA || st === IS_ST.ZAMYKA) {
        const sg = st === IS_ST.OTWIERA ? 1 : -1;
        ISR[o + IS.a] = st === IS_ST.OTWIERA ? RE[0] : Math.PI / 2 - RE[0];
        ISR[o + IS.va] = sg * RE[1]; ISR[o + IS.aa] = sg * RE[2];
        if (!done) continue;
        ISR[o + IS.va] = 0; ISR[o + IS.aa] = 0;
        if (st === IS_ST.OTWIERA) { ISR[o + IS.a] = Math.PI / 2; stationPlan(s, ISR[o + IS.yUp] - ISR[o + IS.yDown], ST_.lim, IS_ST.PODNOSI); }
        else {
          ISR[o + IS.a] = 0;
          ISR[o + IS.st] = IS_ST.ZAMKNIETY;
          // szyb zamknięty: wyrób pod klapami wychodzi z księgi (w spoczynku — pęd 0)
          if (i >= 0) {
            const po = i * MG_N;
            const typ = P[po + MG.typ];
            const u = P[po + MG.units];
            move(i, MG_ST.WOLNY);
            if (P[po + MG.flag] & MG_F.PRZELEW) L[ML.przelew]++;
            L[ML.wydK + typ] += u; L[ML.nWydK + typ]++;
            L[ML.wydan]++;
            IOC[s] = -1;
          }
        }
        continue;
      }
      const sg = st === IS_ST.PODNOSI ? 1 : -1;
      const y0 = st === IS_ST.PODNOSI ? ISR[o + IS.yDown] : ISR[o + IS.yUp];
      ISR[o + IS.y] = y0 + sg * RE[0]; ISR[o + IS.vy] = sg * RE[1]; ISR[o + IS.ay] = sg * RE[2];
      if (done) {
        ISR[o + IS.vy] = 0; ISR[o + IS.ay] = 0;
        if (st === IS_ST.PODNOSI) { ISR[o + IS.y] = ISR[o + IS.yUp]; ISR[o + IS.st] = IS_ST.GOTOWY; }
        else { ISR[o + IS.y] = ISR[o + IS.yDown]; ISR[o + IS.n]++; stationPlan(s, Math.PI / 2, ST_.leafLim, IS_ST.ZAMYKA); }
      }
      if (i >= 0 && st === IS_ST.OPUSZCZA) {
        const po = i * MG_N;
        P[po + MG.y] = ISR[o + IS.y]; P[po + MG.vy] = ISR[o + IS.vy]; P[po + MG.ay] = ISR[o + IS.ay];
      }
    }
  }

  // --- PĘD (zmiana pędu → konto konstrukcji) ---
  function momentum() {
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (P[o + MG.st] === MG_ST.WOLNY) continue;
      const m = P[o + MG.mass];
      const px = m * P[o + MG.vx]; const py = m * P[o + MG.vy]; const pz = m * P[o + MG.vz];
      PD[0] -= px - P[o + MG.px]; PD[1] -= py - P[o + MG.py]; PD[2] -= pz - P[o + MG.pz];
      P[o + MG.px] = px; P[o + MG.py] = py; P[o + MG.pz] = pz;
    }
    for (let k = 0; k < SW_CAP; k++) {
      const o = k * SW_N;
      const px = MB * SWR[o + SW.vx]; const pz = MT * SWR[o + SW.vz]; const py = SW_.mHead * SWR[o + SW.vy];
      PD[0] -= px - SWR[o + SW.pX]; PD[1] -= py - SWR[o + SW.pY]; PD[2] -= pz - SWR[o + SW.pZ];
      SWR[o + SW.pX] = px; SWR[o + SW.pY] = py; SWR[o + SW.pZ] = pz;
    }
    for (let k = 0; k < LF_CAP; k++) {
      const o = k * LF_N;
      const py = MAGAZYN.podnosnik.mass * LFR[o + LF.vy];
      PD[1] -= py - LFR[o + LF.py];
      LFR[o + LF.py] = py;
    }
    // stoły wydawania i klapy (środek masy liścia: pół szerokości od zawiasu; w z pędy dwóch liści się znoszą)
    for (let s = 0; s < NIS; s++) {
      const o = s * IS_N;
      const pyT = ST_.mass * ISR[o + IS.vy];
      PD[1] -= pyT - ISR[o + IS.pyT];
      ISR[o + IS.pyT] = pyT;
      const pyL = -2 * ST_.leafMass * 0.5 * ISR[o + IS.wL] * Math.cos(ISR[o + IS.a]) * ISR[o + IS.va];
      PD[1] -= pyL - ISR[o + IS.pyL];
      ISR[o + IS.pyL] = pyL;
    }
  }

  function heat(h) {
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (P[o + MG.st] === MG_ST.WOLNY) continue;
      if (P[o + MG.typ] === 0) coolSheets(i, h); else coolCoil(i, h);
    }
  }

  /**
   * Krok po kroku dzielenia (`divider` — `createDivider`, `dt` = `KOMPLEKS.DT`): wejście wyrobów, zamówienia, przesuwy
   * i podnośniki, suwnice, wydawanie, pęd, ciepło.
   */
  function step(divider, dt) {
    L[ML.time] += dt;
    if (divider) arrivals(divider);
    orders();
    conveyors();
    cranes();
    issue();
    momentum();
    heat(dt);
    const sK = stock(0);
    const sR = stock(1);
    if (sK > L[ML.maxK]) L[ML.maxK] = sK;
    if (sR > L[ML.maxR]) L[ML.maxR] = sR;
  }

  // --- ZAPAS STARTOWY ---
  function prefill() {
    const ages = ZAPAS.ages;
    for (let typ = 0; typ < 2; typ++) {
      const b = typ;
      for (let a = 0; a < ages.length; a++) {
        const side = a & 1;
        const q = ringFree(b, side);
        if (q < 0) continue;
        const units = typ === 0 ? Math.round(NS * 5.01 * UT) : Math.round(40.1 * UT);
        const i = newProduct(typ, units, -ages[a], -1);
        if (i < 0) continue;
        const o = i * MG_N;
        P[o + MG.flag] = MG_F.ZAPAS;
        if (typ === 0) {
          P[o + MG.n] = NS;
          for (let j = 0; j < NS; j++) {
            const s = (i * NS + j) * SH_N;
            for (let k = 0; k < SH_N; k++) SH[s + k] = 0;
            rnd();
            SH[s + ARK.st] = ARK_ST.KASETA; SH[s + ARK.units] = units / NS; SH[s + ARK.len] = 640; SH[s + ARK.wB] = 200; SH[s + ARK.wF] = 200;
            SH[s + ARK.tB] = 9; SH[s + ARK.tF] = 9; SH[s + ARK.cu] = metal; SH[s + ARK.xi] = 0;
            SH[s + ARK.m0F] = Math.floor(RN[0] * 4e6); SH[s + ARK.dens] = (units / NS) / 640;
            SH[s + ARK.tcB] = -1; SH[s + ARK.tcF] = -1; SH[s + ARK.th] = Math.PI / 2; SH[s + ARK.slot] = j; SH[s + ARK.kas] = -1;
            for (let n = 0; n < 4; n++) SH[s + ARK.T0 + n] = ZAPAS.tKas[metal];
            SH[s + ARK.x] = CHWYT.xStop - (KASETA.x0 + KASETA.x1) / 2;
            SH[s + ARK.z] = slotZ(j) - (KASETA.z0 + KASETA.z1) / 2;
            SH[s + ARK.y] = PASS_Y + CHWYT.rise.h - KASETA.y0;
            SH[s + ARK_N] = 100; SH[s + ARK_N + 1] = -1;
          }
          for (let s = 0; s < ages[a] * 60; s++) coolSheets(i, KOMPLEKS.DT);
          coolSheets(i, 0);
        } else {
          const c = i * KR_N;
          for (let k = 0; k < KR_N; k++) CR[c + k] = 0;
          rnd();
          CR[c + KR.st] = KR_ST.WYJAZD; CR[c + KR.L] = COIL_LEN; CR[c + KR.units] = units; CR[c + KR.Th] = coilAngle(COIL_LEN);
          CR[c + KR.cu] = metal; CR[c + KR.xi] = 0; CR[c + KR.phi] = RN[0] * TAU; CR[c + KR.m0End] = Math.floor(RN[0] * 4e6);
          CR[c + KR.dens] = units / COIL_LEN; CR[c + KR.tHead] = -1; CR[c + KR.tTail] = 0;
          for (let n = 0; n < C.bins; n++) CR[c + KR.T0 + n] = ZAPAS.tKr[metal];
          for (let s = 0; s < ages[a] * 60; s++) coolCoil(i, KOMPLEKS.DT);
          coolCoil(i, 0);
        }
        P[o + MG.Tin] = typ === 0 ? ZAPAS.tKas[metal] : ZAPAS.tKr[metal];
        setRest(i, PLX[q], FLOOR, PLZ[q]);
        POC[q] = i; takePlace(q);
        P[o + MG.loc] = q; P[o + MG.half] = PLH[q];
        move(i, MG_ST.MIEJSCE);
        L[ML.zapas] += units;
      }
    }
  }
  if (zapas) prefill();
  // zamówienia: tempo startowe (wyrób co ok. 32 s na rodzaj), pierwsze po `ORD_START` … +30 s (magazyn powstaje z linią
  // w rozbiegu — na pierwszej klatce strony zapas startowy jeszcze stoi)
  // (runda 2, etap 4 — wada krytyka „kręgi wydawane za gorące, skład R w połowie pusty”) kręgi: pierwsze zamówienie po
  // ok. 150 s, odstępy ×1,3 przy tym samym sprzężeniu od napełnienia (równowaga przy ok. 10 / 14) — zapas R większy
  // i starszy, wydawane kręgi stygną do jasnej stali (model ciepła bez zmian)
  for (let typ = 0; typ < 2; typ++) { ORD[4 + typ] = KAS_RATE0; rnd(typ); ORD[typ] = ORD_START[typ] + 30 * RN[0]; }

  /** Sumy kont z puli (zgodność liczników — test). */
  function audit() {
    let tor = 0; let pod = 0; let mag = 0;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      const a = ACC[P[o + MG.st]];
      if (a === 0) tor += P[o + MG.units]; else if (a === 1) pod += P[o + MG.units]; else if (a === 2) mag += P[o + MG.units];
    }
    let ped = 0;
    for (let i = 0; i < MG_CAP; i++) { const o = i * MG_N; if (P[o + MG.st] !== MG_ST.WOLNY) ped += Math.abs(P[o + MG.px]) + Math.abs(P[o + MG.py]) + Math.abs(P[o + MG.pz]); }
    // suma pędów ciał i urządzeń + konstrukcja = 0 (wejście i wyjście w spoczynku)
    const sum = [PD[0], PD[1], PD[2]];
    for (let i = 0; i < MG_CAP; i++) { const o = i * MG_N; if (P[o + MG.st] !== MG_ST.WOLNY) { sum[0] += P[o + MG.px]; sum[1] += P[o + MG.py]; sum[2] += P[o + MG.pz]; } }
    for (let k = 0; k < SW_CAP; k++) { const o = k * SW_N; sum[0] += SWR[o + SW.pX]; sum[1] += SWR[o + SW.pY]; sum[2] += SWR[o + SW.pZ]; }
    for (let k = 0; k < LF_CAP; k++) sum[1] += LFR[k * LF_N + LF.py];
    for (let s = 0; s < NIS; s++) sum[1] += ISR[s * IS_N + IS.pyT] + ISR[s * IS_N + IS.pyL];
    return {
      mismatch: Math.abs(tor - L[ML.tor]) + Math.abs(pod - L[ML.pod]) + Math.abs(mag - L[ML.mag]),
      balance: L[ML.zapas] + L[ML.przyjete] - (L[ML.tor] + L[ML.pod] + L[ML.mag] + L[ML.wydK] + L[ML.wydR]),
      ped: sum, pedCial: ped
    };
  }

  return {
    view: { p: P, sh: SH, cr: CR, sw: SWR, lf: LFR, is: ISR, l: L, pd: PD, poc: POC, ioc: IOC, plx: PLX, plz: PLZ, plb: PLB, plh: PLH, isx: ISX, isz: ISZ, ord: ORD, lat: LAT, xs: XS },
    step, audit,
    /** Wyroby w magazynie (konta tor + podnośnik + magazyn) [jedn.]. */
    get held() { return L[ML.tor] + L[ML.pod] + L[ML.mag]; },
    /** Wydane (wyjście) — kasety, kręgi [jedn.]. */
    get pickedK() { return L[ML.wydK]; },
    get pickedR() { return L[ML.wydR]; },
    /** Zapas startowy (WEJŚCIE) [jedn.]. */
    get prefill() { return L[ML.zapas]; },
    get time() { return L[ML.time]; },
    /** Wyroby na miejscach (zapas) danego rodzaju [szt.] i pojemność. */
    stock, capacity: capOf,
    /** Liczba miejsc, stanowisk wydawania. */
    places: NPL, stations: NIS,
    /** Wysokości głowicy: chwyt i przenoszenie (skład b). */
    heads: { YE, YC }, floor: FLOOR
  };
}
