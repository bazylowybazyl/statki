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
//
// (bateria trzech pieców, etap 7a) OPCJE BATERII — domyślnie wyłączone; `createWarehouse()` bez nich liczy bit w bit jak
// przed etapem (test haszy `tests/hutaMagazynBateria.test.mjs`):
//   `layout`  — układ składów (domyślnie `MAGAZYN` jednego kotła; bateria — `MAGAZYN_BATERII` z `ukladBaterii.js`). Z polem
//               `trackPath` (TOR KASETY baterii: łamana od końca toru WYJAZD) kaseta jedzie po WĘZŁACH: koniec toru → zakręt
//               → zakręt → węzeł podnośnika E → węzeł podnośnika W; w każdym węźle postój (zmiana kierunku bez obrotu —
//               pole przesuwa ciało w każdą stronę, jak przesuw poprzeczny na podnośnik), odcinek = plan S5 od spoczynku
//               do spoczynku; węzeł przyjmuje jedną kasetę (rezerwacja przy starcie odcinka), węzeł podnośnika jest zajęty
//               do końca przesuwu poprzecznego — kolejne kasety czekają w węzłach (bufor), linia nie czeka;
//   `metale`  — TRZY METALE: wyrób niesie metal główny (0 stal, 1 miedź, 2 glin) i udział (`MG.metal`, `MG.udzial` — ze
//               składu arkuszy kasety / kręgu), skład ma STREFY metali (`layout.K.strefy`, `.R.strefy`: metal, towar,
//               pierścienie miejsc połów); miejsce wyrobu — w strefie jego metalu, w połowie z większą liczbą wolnych
//               miejsc strefy; „najstarszy pierwszy” i ZAMÓWIENIA osobno na strefę (= towar składu; osobny strumień
//               losowań na towar); strefa w połowie pełna — przelew prosto na wydawanie; wyrób NIETYPOWY (metal bez
//               strefy w swoim składzie, np. mała kaseta arkuszy miedzi) — prosto na wydawanie jako towar swojego metalu
//               (`MG_F.NIETYP`); niepełna kaseta stoi w swojej strefie jak pełna, z własną masą; stygnięcie ze swojego
//               metalu (emisyjność i pojemność cieplna z `METAL_FIZ` — jak element);
//   `kosz`    — KOSZ ZŁOMU (`KOSZ_ZLOMU` z `ukladBaterii.js`): kawałki z tunelu PRZETOP łapie pole kosza (hamowanie S5 do
//               prędkości 0), opuszcza na stos; drobne (szczelina cięcia) wprost do kosza; nad progiem kosz jedzie na
//               ODBIÓR (dwa odcinki S5), postój, wychodzi z księgi jako towar `scrap`, pusty wraca; w czasie wymiany pole
//               trzyma nadlatujące kawałki w powietrzu. Wymaga dzielenia z kontem `licz` (`LICZ.przetop`).
import { UNITS_PER_TON } from '../wytop/komora.js';
import { METAL_FIZ, PASMO, metalShare } from '../formowanie/linia.js';
import { ARK, ARK_CAP, ARK_N, ARK_ST, LICZ, MV, MV_N } from '../dzielenie/model.js';
import { KAS, KAS_CAP, KAS_N, KAS_ST } from '../dzielenie/stojak.js';
import { KR, KR_CAP, KR_N, KR_ST } from '../dzielenie/zwijanie.js';
import { CHWYT, KASETA, PASS_Y, slotZ } from '../dzielenie/geometria.js';
import { COIL_LEN, ZWIJ, coilAngle, coilLenAt } from '../dzielenie/zwijanieGeom.js';
import { KOMPLEKS, MAGAZYN } from './uklad.js';
import { evalBrake, evalRamp, planBrake, planLine, planRamp } from './ruchMasy.js';

const UT = UNITS_PER_TON;
const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
const YK = KOMPLEKS.YK;
const KRAD = PASMO.Kr;
const TREF = PASMO.Tref;
const ENV4 = (PASMO.Tenv / TREF) ** 4;
const MS = METAL_FIZ[0];
const MC = METAL_FIZ[1];
// (etap 7a) glin — różnice glin − stal jako stałe modułu (jak `dzielenie/model.js`; odczyt pól w gorącej funkcji alokuje)
const MA = METAL_FIZ[2];
const A_ES = MA.es - MS.es;
const A_CV1 = MA.cv - 1;
/** Emisyjność utlenionego lica i pojemność cieplna (÷ stal) metalu m — dla stosu kosza i raportu. */
const ES_M = Float64Array.of(MS.es, MC.es, MA.es);
const TAU = Math.PI * 2;
const C = ZWIJ.coil;
/** Ściana arkusza zwrócona do sąsiada w kasecie (jak `dzielenie/model.js`). */
export const SHIELD = 0.12;
const NS = KASETA.n;
const SW_ = MAGAZYN.suwnica;
/** (etap 7b) Drobne w koszu złomu: wysokość warstwy na dnie [j./t] (luźny metal ok. 2 × objętość blachy na dnie
 *  680 × 280 j.) — model i obraz. */
export const KOSZ_DROBNE_H = 2.35;
/** (etap 7a) Najdłuższy odcinek toru kasety baterii między węzłami [j.] — dłuższe dzieli węzeł pośredni. */
export const TRACK_SEG = 1600;
/** (etap 7b) Postój kasety w węźle toru przed zmianą kierunku (zakręt, przesuw poprzeczny na podnośnik) [s]. */
export const TRACK_DWELL = 0.8;
/** (etap 7b) Postój kosza złomu między odcinkami drogi na odbiór i z powrotem [s]. */
export const KOSZ_DWELL = 1.2;

/** Rekord wyrobu (`view.p`, krok `MG_N`): położenie — środek spodu (x, z kompleksu, y K-7). */
export const MG = Object.freeze({
  st: 0, typ: 1, units: 2, id: 3, born: 4, x: 5, y: 6, z: 7, vx: 8, vy: 9, vz: 10, ax: 11, ay: 12, az: 13,
  px: 14, py: 15, pz: 16, loc: 17, line: 18, t0: 19, x0: 20, y0: 21, z0: 22, ex: 23, ez: 24, P: 25,
  // (etap 7a, opcja `metale`) metal główny wyrobu (0 stal, 1 miedź, 2 glin) i jego udział; bez opcji — 0
  metal: 30, udzial: 31,
  tW: 32, Tavg: 33, flag: 34, nxt: 35, half: 36, mass: 37, n: 38, Tin: 39
});
export const MG_N = 40;
export const MG_CAP = 48;
export const MG_ST = Object.freeze({ WOLNY: 0, TOR: 1, PRZESUW: 2, BUFOR: 3, PODNOSNIK: 4, WEJSCIE: 5, SUWNICA: 6, MIEJSCE: 7, WYDANIE: 8 });
export const MG_ST_NAMES = Object.freeze(['wolny', 'koniec toru', 'przesuw', 'bufor', 'podnośnik', 'na podnośniku', 'suwnica', 'miejsce', 'wydawanie']);
/** Bity `flag`: wydanie z marszu, zapas startowy, zarezerwowany przez suwnicę; (etap 7a) wyrób nietypowy dla składu
 *  (metal bez strefy — prosto na wydawanie jako towar swojego metalu). */
export const MG_F = Object.freeze({ PRZELEW: 1, ZAPAS: 2, REZ: 4, NIETYP: 8 });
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
 * (etap 7a) ZAPAS STARTOWY BATERII (opcja `metale`): na strefę 3 wyroby swojego metalu, wiek [s] po kolei (najstarszy
 * pierwszy, osobno na strefę 0 / 1), T przy wjeździe [K] na metal — z modelu baterii (q 1,0: kaseta stali ok. 890 K, glinu
 * ok. 610 K, mała kaseta miedzi ok. 790 K; krąg stali ok. 955 K, miedzi ok. 887 K).
 */
export const ZAPAS_B = Object.freeze({
  ages: Object.freeze([Object.freeze([250, 170, 90]), Object.freeze([220, 140, 60])]),
  tKas: Object.freeze([890, 787, 609]), tKr: Object.freeze([957, 887, 640])
});

/**
 * (etap 7a) STRUMIENIE ZAMÓWIEŃ (`view.ls`, krok `LS_N` na strumień = strefę składu = towar): zamówione, wydane z zamówień,
 * przelew (wydanie z marszu), czeka; zapas strefy [szt., jedn.] i pojemność. Bez opcji `metale` — dwa strumienie (kasety, kręgi).
 */
export const LS = Object.freeze({ zam: 0, wyd: 1, przelew: 2, czeka: 3, n: 4, u: 5, cap: 6, max: 7, min: 8, bay: 9, metal: 10 });
export const LS_N = 12;
/**
 * (etap 7a) KONTA NA METAL (`view.lm`, krok `LM_N` na metal 0 stal, 1 miedź, 2 glin) [jedn. i szt.]: tor (koniec toru,
 * przesuwy, węzły toru), podnośnik, suwnica, miejsca, stół wydawania, wydane (= towar metalu), wejście (przyjęte + zapas
 * startowy); bilans metalu: wejście − (tor + pod + sw + mag + is + wyd) = 0 po każdym kroku (`audit().metale`).
 */
export const LM = Object.freeze({ tor: 0, nTor: 1, pod: 2, nPod: 3, sw: 4, nSw: 5, mag: 6, nMag: 7, is: 8, nIs: 9, wyd: 10, nWyd: 11, wej: 12, nWej: 13, nietyp: 14 });
export const LM_N = 16;
/**
 * (etap 7a) KAWAŁEK ZŁOMU W POLU KOSZA (`view.kz`, krok `KZ_N`): wymiary, środek (x, z kompleksu) i spód (y K-7), ruch,
 * plan hamowania [v0, T, D] (`PB`) i opuszczania (S5, `PL`), T [K], skład, pęd (konto konstrukcji), numer cięcia, rodzaj.
 */
export const KZ = Object.freeze({
  st: 0, units: 1, len: 2, w: 3, t: 4, x: 5, y: 6, z: 7, vx: 8, vy: 9, ax: 10, ay: 11, t0: 12, x0: 13, y0: 14, PB: 15,
  PL: 18, T: 23, cu: 24, al: 25, px: 26, py: 27, seq: 28, kind: 29, yT: 30, born: 31
});
export const KZ_N = 32;
export const KZ_CAP = 8;
export const KZ_ST = Object.freeze({ WOLNY: 0, HAMUJE: 1, TRZYMA: 2, OPUSZCZA: 3 });
export const KZ_ST_NAMES = Object.freeze(['wolny', 'pole hamuje', 'pole trzyma', 'opuszcza na stos']);
/**
 * (etap 7a) ARKUSZ NA STOSIE W KOSZU (`view.kb`, krok `KB_N`; pierwsze `KB_CAP` kawałków — reszta tylko w kontach kosza):
 * wymiary, środek względem środka kosza (dx, dz), spód nad dnem kosza (y), obrót w planie, T [K], skład, numer, rodzaj.
 */
export const KB = Object.freeze({ st: 0, units: 1, len: 2, w: 3, t: 4, dx: 5, dz: 6, y: 7, yaw: 8, T: 9, cu: 10, al: 11, seq: 12, kind: 13, born: 14 });
export const KB_N = 16;
export const KB_CAP = 24;
/**
 * (etap 7a) KOSZ (`view.ko`, krok `KO_N`): stan, środek (x, z) i spód (y) kosza, ruch, plan S5 bieżącego odcinka, zawartość
 * [jedn.], kawałki, wysokość stosu nad dnem, drobne [jedn.] i ich T, masa [t], pęd, wymiany, chwila postoju, drobne
 * trzymane w polu, wywiezione [jedn., szt.], wejście [jedn.], najwięcej w koszu, T ostatniego wywozu (średnia masowa),
 * odcinek ruchu (0 / 1; 2 — postój między odcinkami, etap 7b), masa w polu [jedn.], najwięcej trzymanych naraz, kroki ponad pojemnością (test: 0), ujemne drobne
 * (test: 0), stan konta PRZETOP dzielenia przy starcie i w poprzednim kroku, kawałki przyjęte, największe hamowanie
 * [j./s²], zarezerwowany wierzch stosu [j.], średnia masowa T zawartości [K].
 */
export const KO = Object.freeze({
  st: 0, x: 1, z: 2, y: 3, vx: 4, vz: 5, ax: 6, az: 7, t0: 8, P: 9, sx: 14, sz: 15, ex: 16, ez: 17, units: 18, n: 19,
  fill: 20, fines: 21, Tf: 22, mass: 23, px: 24, pz: 25, nWym: 26, tW: 27, held: 28, wydU: 29, wydN: 30, inU: 31,
  maxU: 32, Twyd: 33, seg: 34, lotU: 35, nHeldMax: 36, overflow: 37, negFines: 38, base: 39, prev: 40, nIn: 41,
  aBrake: 42, fillRes: 43, Tavg: 44,
  // (etap 7b) chwila końca pierwszego odcinka drogi kosza (postój przed drugim; `seg` 2 — postój)
  tStop: 45
});
export const KO_N = 48;
export const KO_ST = Object.freeze({ STOI: 0, DO_ODBIORU: 1, ODBIOR: 2, POWROT: 3 });
export const KO_ST_NAMES = Object.freeze(['stoi (łapie)', 'jedzie na odbiór', 'odbiór (postój)', 'pusty wraca']);
/** Indeks towaru wydawania wyrobu metalu m (0 `steel`, 1 `copper_wire`, 2 `aluminum`) i złomu (3 `scrap`). */
export const TOWARY = Object.freeze(['steel', 'copper_wire', 'aluminum', 'scrap']);

/**
 * STYGNIĘCIE ARKUSZY KASETY (kopia `coolBody` elementu dzielenia: 4 węzły, promieniowanie z obu dużych ścian i brzegów,
 * ściana zwrócona do zajętego sąsiedniego slotu osłonięta `SHIELD`): `n` rekordów `SH_N` od `base` w `S` (posortowane po
 * slocie), krok `IO[0]` [s]; wynik — średnia T [K] w `IO[0]`. (etap 7a) `A` — udział glinu arkusza j w `A[abase + j]`
 * (emisyjność i pojemność cieplna jak `metal()` elementu; bez `A` — glin 0, wynik bit w bit jak przed etapem). Bez alokacji.
 */
export function coolSheetsRec(S, base, n, IO, A = null, abase = 0) {
  const h = IO[0];
  let s = 0;
  for (let j = 0; j < n; j++) {
    const o = base + j * SH_N;
    const cu = S[o + ARK.cu];
    const al = A !== null ? A[abase + j] : 0;
    const es = MS.es + (MC.es - MS.es) * cu + A_ES * al;
    const t = 0.5 * (S[o + ARK.tB] + S[o + ARK.tF]);
    const Lb = Math.max(1, S[o + ARK.len]);
    const Wb = Math.max(1, 0.5 * (S[o + ARK.wB] + S[o + ARK.wF]));
    const edge = 2 * (Lb + Wb) / (Lb * Wb);
    const slot = S[o + ARK.slot];
    const fa = slot > 0 && j > 0 ? SHIELD : 1;
    const fb = slot < NS - 1 && j < n - 1 ? SHIELD : 1;
    const k = KRAD * es * (edge + (fa + fb) / t) * h / (1 + A_CV1 * al);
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
 * zwojami przez przerwę pola): rekord `KR_N` od `o` w `R`, krok `IO[0]` [s]; średnia T w `R[o + KR.Tavg]`. (etap 7a)
 * udział glinu kręgu w `IO[1]` (gdy `IO` ma ≥ 2 pola; jak `coolCoil` elementu — emisyjność i ÷ pojemność). Bez alokacji.
 */
export function coolCoilRec(R, o, IO) {
  const h = IO[0];
  const al = IO.length > 1 ? IO[1] : 0;
  const Th = R[o + KR.Th];
  const nb = Math.min(C.bins, Math.max(1, Math.ceil(Th / TAU - 1e-9)));
  const cu = R[o + KR.cu];
  const e = MS.es + (MC.es - MS.es) * cu + A_ES * al;
  const eEff = 1 / (2 / e - 1);
  const eEdge = 2 / (C.y1 - C.y0);
  const eFace = 1 / C.t;
  const k = KRAD * h / (1 + A_CV1 * al);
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
 * @param {object} [o.layout]     (etap 7a) układ składów (domyślnie `MAGAZYN`; bateria — `MAGAZYN_BATERII`)
 * @param {boolean} [o.metale]    (etap 7a) trzy metale: strefy z `layout.K/R.strefy`, zamówienia na towar
 * @param {object} [o.kosz]       (etap 7a) kosz złomu (`KOSZ_ZLOMU`) — złom z PRZETOPU do kosza i wywóz
 */
export function createWarehouse({ metal = 0, seed = 23, zapas = true, zamowienia = true, layout = MAGAZYN, metale = false, kosz = null } = {}) {
  const LAY = layout;
  if (metale && !(LAY.K.strefy && LAY.R.strefy)) throw new Error('magazyn: opcja `metale` wymaga stref w układzie (layout.K/R.strefy)');
  const P = new Float64Array(MG_CAP * MG_N);
  const SH = new Float64Array(MG_CAP * NS * SH_N);
  const CR = new Float64Array(MG_CAP * KR_N);
  // (etap 7a) udział glinu arkuszy kasety i kręgu (opcja `metale`; bez niej zera — ciepło bit w bit jak przed etapem)
  const SHA = new Float64Array(MG_CAP * NS);
  const CRA = new Float64Array(MG_CAP);
  const SWR = new Float64Array(SW_CAP * SW_N);
  const LFR = new Float64Array(LF_CAP * LF_N);
  const L = new Float64Array(ML_N);
  const PD = new Float64Array(3);                 // pęd konstrukcji (reakcje napędów) [t·j./s]
  const PDI = new Float64Array(3);                // (etap 7a) pęd wniesiony (kawałki złomu wpadające z tunelu PRZETOP)
  const SC = new Float64Array(8);                 // brudnopis: położenie, ruch
  const RE = new Float64Array(4);                 // wynik `evalRamp`
  const RN = new Float64Array(1);                 // wynik losowania
  // --- (etap 7a) STREFY i STRUMIENIE ZAMÓWIEŃ: strumień = strefa składu (towar); bez `metale` — po jednej strefie na
  // skład (cały skład, każdy metal), strumień = rodzaj wyrobu (0 kasety, 1 kręgi) — jak przed etapem
  const BAYS = [LAY.K, LAY.R];
  const NZB = metale ? Math.max(LAY.K.strefy.length, LAY.R.strefy.length) : 1;
  const sb = []; const sz = [];
  const STREAM = new Int8Array(2 * NZB).fill(-1); // [skład · NZB + strefa] → strumień
  const ZM = new Int8Array(2 * 3).fill(-1);       // [skład · 3 + metal] → strefa (−1 — metal bez strefy: wyrób nietypowy)
  for (let b = 0; b < 2; b++) {
    const zs = metale ? BAYS[b].strefy : [null];
    zs.forEach((Z, z) => { STREAM[b * NZB + z] = sb.length; sb.push(b); sz.push(z); if (Z) ZM[b * 3 + Z.metal] = z; });
    if (!metale) for (let m = 0; m < 3; m++) ZM[b * 3 + m] = 0;
  }
  const NSR = sb.length;
  const SB = Int8Array.from(sb);
  const SZ = Int8Array.from(sz);
  // (runda 2, etap 4) strumienie losowań: 0 — zapas startowy i zamówienia kaset, 1 — zamówienia kręgów (zmiana nastaw
  // jednego wyrobu nie przestawia zamówień drugiego); (etap 7a) z `metale` — po strumieniu na towar + strumień kosza
  const rs = new Uint32Array(Math.max(2, NSR + 1));
  rs[0] = (seed >>> 0) ^ 0x2545F491;
  rs[1] = ((seed >>> 0) ^ 0x9E3779B9) >>> 0;
  for (let q = 2; q < rs.length; q++) rs[q] = ((seed >>> 0) ^ (0x85EBCA6B + Math.imul(q, 0x27D4EB2F))) >>> 0;
  const RS_KOSZ = rs.length - 1;
  // zamówienia: [strumień] następne zamówienie [s], oczekujące, tempo produkcji [1/s] (wygładzone)
  const ORD = new Float64Array(3 * NSR);
  const ORD_P = NSR;
  const ORD_R = 2 * NSR;
  const ORDS = Float64Array.from(SB, (b) => ORD_START[b]);
  const ORDW = Float64Array.from(SB, (b) => ORD_SLOW[b]);
  // (etap 7b, `metale`) chwila ostatniego zamówienia strumienia i losowa część odstępu do następnego (−1 — pierwsze zamówienie:
  // termin stały `ORD[s]`)
  const ORDT = new Float64Array(NSR);
  const ORDB = new Float64Array(NSR).fill(-1);
  // (etap 7a) konta strumieni (towarów) i metali — `LS`, `LM`
  const LSA = new Float64Array(NSR * LS_N);
  for (let s = 0; s < NSR; s++) { LSA[s * LS_N + LS.bay] = SB[s]; LSA[s * LS_N + LS.metal] = metale ? BAYS[SB[s]].strefy[SZ[s]].metal : -1; LSA[s * LS_N + LS.min] = Infinity; }
  const LMA = new Float64Array(3 * LM_N);
  // tor kaset po pokładzie: wyrób na przesuwie wzdłuż toru (−1 — wolny), wyroby na przesuwach poprzecznych w węzłach
  // podnośników W / E (tor zajęty do ich końca — przesuw do dalszego węzła przejeżdżałby przez nie)
  const XS = Int32Array.of(-1);
  const LAT = Int32Array.of(-1, -1);
  const PREF = Int32Array.of(0);                  // połowa kaset na zmianę przy remisie
  const KAS_RATE0 = 1 / 32;

  // --- MIEJSCA, STANOWISKA, PODNOŚNIKI, SUWNICE (budowa raz) ---
  const plX = []; const plZ = []; const plBay = []; const plHalf = []; const plZone = [];
  // [skład][połowa][strefa] → indeksy miejsc w kolejności pierścienia
  const ring = [0, 1].map(() => [0, 1].map(() => Array.from({ length: NZB }, () => [])));
  BAYS.forEach((B, b) => {
    if (!metale) B.place.forEach((list, h) => list.forEach(([c, r]) => { ring[b][h][0].push(plX.length); plX.push(B.cols[c]); plZ.push(B.rows[r]); plBay.push(b); plHalf.push(h); plZone.push(0); }));
    else B.strefy.forEach((Z, z) => Z.place.forEach((list, h) => list.forEach(([c, r]) => { ring[b][h][z].push(plX.length); plX.push(B.cols[c]); plZ.push(B.rows[r]); plBay.push(b); plHalf.push(h); plZone.push(z); })));
  });
  const NPL = plX.length;
  const PLX = Float64Array.from(plX);
  const PLZ = Float64Array.from(plZ);
  const PLB = Int8Array.from(plBay);
  const PLH = Int8Array.from(plHalf);
  const PLS = Int8Array.from(plZone);
  const POC = new Int32Array(NPL).fill(-1);
  const PRS = new Int32Array(NPL).fill(-1);
  const RING = ring.map((byBay) => byBay.map((byHalf) => byHalf.map((list) => Int32Array.from(list))));
  const HEAD = new Int32Array(4 * NZB);           // głowa pierścienia [(skład · 2 + połowa) · NZB + strefa]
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
  const FLOOR = LAY.floorY + LAY.stand;
  // (runda 2, etap 4) stoły wydawania: na starcie szyby zamknięte, stół na dole
  const ST_ = LAY.stol;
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
  // (etap 7a) TOR KASETY BATERII (`layout.trackPath`): węzły toru — koniec toru WYJAZD, zakręty łamanej, węzły podnośników
  // na ostatnim odcinku (dalej za końcem łamanej — w kolejności drogi)
  const LK = LAY.K;
  const LR = LAY.R;
  const TRK = !!LAY.trackPath;
  let NN = 0;
  let NDX = null; let NDZ = null;
  const JN = Int32Array.of(-1, -1);               // węzeł podnośnika połowy W / E
  if (TRK) {
    // odcinki dłuższe niż `TRACK_SEG` dzielone węzłem pośrednim (bufor): przepustowość toru = najdłuższy odcinek, nie cała
    // droga (z 2 340 j. bez podziału tor nadążał do kasety co ok. 12 s; rachunek w raporcie etapu 7a)
    const pts = [];
    const tp = LAY.trackPath;
    for (let k = 0; k < tp.length; k++) {
      if (k > 0) {
        const dx = tp[k][0] - tp[k - 1][0]; const dz = tp[k][1] - tp[k - 1][1];
        const n = Math.ceil(Math.sqrt(dx * dx + dz * dz) / TRACK_SEG);
        for (let j = 1; j < n; j++) pts.push([tp[k - 1][0] + dx * j / n, tp[k - 1][1] + dz * j / n]);
      }
      pts.push([tp[k][0], tp[k][1]]);
    }
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    const ux = Math.sign(last[0] - prev[0]); const uz = Math.sign(last[1] - prev[1]);
    const jz = LK.rows[LK.track];
    const lifts = LK.lifts.map(([c], h) => ({ h, x: LK.cols[c], z: jz }));
    for (const J of lifts.sort((a, b) => ((a.x - last[0]) * ux + (a.z - last[1]) * uz) - ((b.x - last[0]) * ux + (b.z - last[1]) * uz))) {
      const k = pts.findIndex((p) => Math.abs(p[0] - J.x) < 1e-6 && Math.abs(p[1] - J.z) < 1e-6);
      if (k >= 0) JN[J.h] = k; else { JN[J.h] = pts.length; pts.push([J.x, J.z]); }
    }
    NN = pts.length;
    NDX = Float64Array.from(pts, (p) => p[0]);
    NDZ = Float64Array.from(pts, (p) => p[1]);
  }
  const NOCC = new Int32Array(Math.max(1, NN)).fill(-1);   // węzeł toru → wyrób (stoi albo jedzie do niego)
  const JFIRST = TRK ? Math.min(JN[0], JN[1]) : -1;
  // końce torów (pokład): 0 — kasety, 1 / 2 — sanie Z1 / Z2
  const T0X = Float64Array.of(TRK ? NDX[0] : LK.t0[0][0], LR.t0[0][0], LR.t0[1][0]);
  const T0Z = Float64Array.of(TRK ? NDZ[0] : LK.t0[0][1], LR.t0[0][1], LR.t0[1][1]);
  const T0Y = Float64Array.of(TRK ? LAY.trackY : LK.deckY, LR.deckY, LR.deckY);
  // węzły toru kaset (pokład): x kolumny podnośnika połowy, z wiersza toru
  const JX = Float64Array.of(LK.cols[LK.lifts[0][0]], LK.cols[LK.lifts[1][0]]);
  const JZ = LK.rows[LK.track];
  // suwnice: 0 / 1 — skład K W / E, 2 / 3 — skład R W / E; wysokości głowicy (spód) — chwyt i przenoszenie
  const YE = Float64Array.of(FLOOR + LK.h + SW_.gap, FLOOR + LR.h + SW_.gap);
  const YC = Float64Array.of(YE[0] + LK.h + SW_.clear, YE[1] + LR.h + SW_.clear);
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
  /** Wolne miejsce strefy z (domyślnie jedyna — cały skład) połowy h składu b od głowy pierścienia (−1 — pełna). */
  function ringFree(b, h, z = 0) {
    const R = RING[b][h][z];
    const n = R.length;
    const hd = HEAD[(b * 2 + h) * NZB + z];
    for (let k = 0; k < n; k++) { const q = R[(hd + k) % n]; if (POC[q] < 0 && PRS[q] < 0) return q; }
    return -1;
  }
  function ringCount(b, h, z = 0) { const R = RING[b][h][z]; let n = 0; for (let k = 0; k < R.length; k++) if (POC[R[k]] < 0 && PRS[R[k]] < 0) n++; return n; }
  /** (etap 7a) Strefa wyrobu i w jego składzie (−1 — metal bez strefy: wyrób nietypowy); bez `metale` — 0. */
  function zoneOf(i) {
    if (!metale) return 0;
    const o = i * MG_N;
    return ZM[P[o + MG.typ] * 3 + P[o + MG.metal]];
  }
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
    const z = PLS[q];
    const R = RING[b][h][z];
    for (let k = 0; k < R.length; k++) if (R[k] === q) { HEAD[(b * 2 + h) * NZB + z] = (k + 1) % R.length; break; }
  }
  function stock(typ) {
    let n = 0;
    for (let i = 0; i < MG_CAP; i++) { const o = i * MG_N; if (P[o + MG.st] === MG_ST.MIEJSCE && P[o + MG.typ] === typ) n++; }
    return n;
  }
  /** (etap 7a) Zapas strefy z składu b [szt.] (miejsca); bez `metale` — `stock(b)`. */
  function stockZ(b, z) {
    if (!metale) return stock(b);
    let n = 0;
    for (let i = 0; i < MG_CAP; i++) { const o = i * MG_N; if (P[o + MG.st] === MG_ST.MIEJSCE && P[o + MG.typ] === b && zoneOf(i) === z) n++; }
    return n;
  }
  const capZ = (b, z) => RING[b][0][z].length + RING[b][1][z].length;
  /** (etap 7a) Wyroby strefy z w drodze do połowy h składu b (przesuwy, węzły toru, podnośnik — jeszcze nieodłożone). */
  function enrouteZ(b, h, z) {
    let n = 0;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      const st = P[o + MG.st];
      if ((st === MG_ST.PRZESUW || st === MG_ST.BUFOR || st === MG_ST.PODNOSNIK || st === MG_ST.WEJSCIE) && P[o + MG.typ] === b && P[o + MG.half] === h && zoneOf(i) === z) n++;
    }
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
  const capOf = (b) => { let n = 0; for (let z = 0; z < NZB; z++) n += RING[b][0][z].length + RING[b][1][z].length; return n; };

  // --- CIEPŁO (kopie wzorów elementu — `coolSheetsRec`, `coolCoilRec`) ---
  // (etap 7a) HT[1] — udział glinu kręgu; arkusze — `SHA` (bez `metale` zera: bit w bit jak przed etapem)
  const HT = new Float64Array(2);
  function coolSheets(i, h) {
    HT[0] = h;
    coolSheetsRec(SH, i * NS * SH_N, P[i * MG_N + MG.n], HT, SHA, i * NS);
    P[i * MG_N + MG.Tavg] = HT[0];
  }
  function coolCoil(i, h) {
    HT[0] = h;
    HT[1] = CRA[i];
    coolCoilRec(CR, i * KR_N, HT);
    P[i * MG_N + MG.Tavg] = CR[i * KR_N + KR.Tavg];
  }
  /** (etap 7a) Metal wyrobu i ze składu (cu, al) → `MG.metal`, `MG.udzial`; strumień zamówień jego strefy (−1 — nietypowy). */
  const SH2 = new Float64Array(2);
  function setMetal(i, cu, al) {
    metalShare(cu, al, SH2);
    P[i * MG_N + MG.metal] = SH2[0];
    P[i * MG_N + MG.udzial] = SH2[1];
    const z = zoneOf(i);
    if (z < 0) { P[i * MG_N + MG.flag] = P[i * MG_N + MG.flag] | MG_F.NIETYP; return -1; }
    return STREAM[P[i * MG_N + MG.typ] * NZB + z];
  }

  // --- WEJŚCIE Z DZIELENIA (kopie rekordów z ostatniego kroku przed wydaniem za bramę — jak `odbior.js`) ---
  const prevKas = new Float64Array(KAS_CAP);
  const prevKr = new Float64Array(KR_CAP);
  const stageKas = new Float64Array(KAS_CAP * NS * SH_N);
  const stageKasN = new Int32Array(KAS_CAP);
  const stageKasU = new Float64Array(KAS_CAP);
  const stageKr = new Float64Array(KR_CAP * KR_N);
  // (etap 7a, `metale`) udział glinu: arkusze kasety (po slocie), krąg
  const stageKasA = new Float64Array(KAS_CAP * NS);
  const stageKrA = new Float64Array(KR_CAP);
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
          if (metale) {
            // skład kasety: średnia arkuszy ważona masą (jak `kasetaSklad` dzielenia)
            let u = 0; let cu = 0; let al = 0;
            for (let j = 0; j < n; j++) {
              const w = SH[(i * NS + j) * SH_N + ARK.units];
              SHA[i * NS + j] = stageKasA[c * NS + j];
              u += w; cu += SH[(i * NS + j) * SH_N + ARK.cu] * w; al += SHA[i * NS + j] * w;
            }
            for (let j = n; j < NS; j++) SHA[i * NS + j] = 0;
            const s = setMetal(i, u > 0 ? cu / u : 0, u > 0 ? al / u : 0);
            arrivedMetal(i);
            coolSheets(i, 0);
            P[i * MG_N + MG.Tin] = P[i * MG_N + MG.Tavg];
            if (s >= 0) tick(s);
          } else {
            coolSheets(i, 0);
            P[i * MG_N + MG.Tin] = P[i * MG_N + MG.Tavg];
            tick(0);
          }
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
          if (metale) stageKasA[c * NS + n] = V.bodiesAl[i];
          n++;
        }
        // arkusze po slocie (kolejność dla osłony sąsiadów)
        for (let a = 1; a < n; a++) for (let j = a; j > 0 && stageKas[(c * NS + j) * SH_N + ARK.slot] < stageKas[(c * NS + j - 1) * SH_N + ARK.slot]; j--) {
          const qa = (c * NS + j) * SH_N; const qb = qa - SH_N;
          for (let k = 0; k < SH_N; k++) { const t = stageKas[qa + k]; stageKas[qa + k] = stageKas[qb + k]; stageKas[qb + k] = t; }
          if (metale) { const t = stageKasA[c * NS + j]; stageKasA[c * NS + j] = stageKasA[c * NS + j - 1]; stageKasA[c * NS + j - 1] = t; }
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
          if (metale) {
            CRA[i] = stageKrA[c];
            const s = setMetal(i, CR[i * KR_N + KR.cu], CRA[i]);
            arrivedMetal(i);
            coolCoil(i, 0);
            P[i * MG_N + MG.Tin] = P[i * MG_N + MG.Tavg];
            if (s >= 0) tick(s);
          } else {
            coolCoil(i, 0);
            P[i * MG_N + MG.Tin] = P[i * MG_N + MG.Tavg];
            tick(1);
          }
        }
      }
      prevKr[c] = st;
      if (st === KR_ST.WYJAZD) {
        for (let k = 0; k < KR_N; k++) stageKr[q + k] = KRS[q + k];
        if (metale) stageKrA[c] = divider.coiler.view.krAl[c];
      }
    }
  }
  /** Tempo produkcji strumienia s (wygładzone, τ `RATE_TAU`): przyjście (bez `metale`: s = rodzaj wyrobu). */
  function tick(s) { ORD[ORD_R + s] += 1 / RATE_TAU; }
  /** (etap 7a) Wejście metalu wyrobu (przyjęty z dzielenia albo zapas startowy) — konto metalu. */
  function arrivedMetal(i) {
    const m = P[i * MG_N + MG.metal];
    LMA[m * LM_N + LM.wej] += P[i * MG_N + MG.units];
    LMA[m * LM_N + LM.nWej]++;
  }
  const RATE_TAU = 300;
  const RATE_K = Math.exp(-KOMPLEKS.DT / RATE_TAU);

  // --- ZAMÓWIENIA (zastępcze wydawanie): „ciężarówka” po 2–4 wyroby; odstęp = liczba · T_prod · U · (1,5 − fill) —
  // średnio w tempie produkcji, rzadziej przy pustym magazynie, częściej przy pełnym (zapas rośnie i maleje wyraźnie)
  // (etap 7a) strumień = strefa składu (towar): tempo z przyjść SWOJEGO metalu, napełnienie SWOJEJ strefy, osobne losowania
  function orders() {
    for (let s = 0; s < NSR; s++) {
      ORD[ORD_R + s] *= RATE_K;
      if (!zamowienia) continue;
      // (etap 7b, prawdziwy strumień baterii) termin następnego zamówienia z BIEŻĄCEGO tempa i napełnienia strefy: metal
      // przychodzi partiami (1/3 obrotu), więc termin wylosowany przy starym tempie (przed partią) wypadał po kilkuset sekundach
      // — strefa miedzi stała pełna, a kręgi szły przelewem (10 z 14 w 900 s); teraz ta sama losowa część odstępu
      // (n · (0,5 + los) · nastawa składu) mnoży się przez tempo i napełnienie z chwili sprawdzania
      if (metale && ORDB[s] >= 0) {
        const fill0 = stockZ(SB[s], SZ[s]) / capZ(SB[s], SZ[s]);
        ORD[s] = ORDT[s] + ORDB[s] * (1.5 - fill0) / Math.max(ORD[ORD_R + s], 1 / 120);
      }
      if (L[ML.time] < ORD[s]) continue;
      rnd(s);
      const n = 2 + Math.floor(RN[0] * 3);
      ORD[ORD_P + s] += n;
      L[ML.zamK + SB[s]] += n;
      LSA[s * LS_N + LS.zam] += n;
      const fill = stockZ(SB[s], SZ[s]) / capZ(SB[s], SZ[s]);
      const Tp = 1 / Math.max(ORD[ORD_R + s], 1 / 120);
      rnd(s);
      if (metale) { ORDT[s] = L[ML.time]; ORDB[s] = n * (0.5 + RN[0]) * ORDW[s]; }
      ORD[s] = L[ML.time] + n * Tp * (0.5 + RN[0]) * (1.5 - fill) * ORDW[s];
    }
    if (!metale) { L[ML.czekaK] = ORD[ORD_P]; L[ML.czekaR] = ORD[ORD_P + 1]; } else {
      let a = 0; let b = 0;
      for (let s = 0; s < NSR; s++) { if (SB[s] === 0) a += ORD[ORD_P + s]; else b += ORD[ORD_P + s]; LSA[s * LS_N + LS.czeka] = ORD[ORD_P + s]; }
      L[ML.czekaK] = a; L[ML.czekaR] = b;
    }
  }

  // --- PRZESUWY I PODNOŚNIKI ---
  /** Przesuw wyrobu i (pokład) do (x, z) — plan, początek; `nxt`: 10 + k — węzeł toru podnośnika kaset k (potem przesuw
   *  poprzeczny), 2 + k — podnośnik k. */
  function startSlide(i, x, z, nxt) {
    const o = i * MG_N;
    const dx = x - P[o + MG.x];
    const dz = z - P[o + MG.z];
    const D = Math.sqrt(dx * dx + dz * dz);
    const Lm = LAY.przesuw.lim;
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
    const Lm = LAY.podnosnik.lim;
    const D = LFR[o + LF.yUp] - LFR[o + LF.yDown];
    planRamp(D, Lm[0], Lm[1], Lm[2], PL7);
    for (let q = 0; q < 5; q++) LFR[o + LF.P + q] = PL7[q];
    LFR[o + LF.t0] = L[ML.time];
    LFR[o + LF.y0] = up ? LFR[o + LF.yDown] : LFR[o + LF.yUp];
    LFR[o + LF.dy] = up ? 1 : -1;
    LFR[o + LF.st] = up ? LF_ST.JEDZIE : LF_ST.WRACA;
  }

  /**
   * (etap 7a) TOR KASETY BATERII — węzły po kolei: koniec toru (0) → zakręt → zakręt → węzeł podnośnika E → węzeł
   * podnośnika W. Kaseta rusza do następnego węzła, gdy ten jest wolny (rezerwacja przy starcie, zwolnienie poprzedniego);
   * w węźle swojej połowy — przesuw poprzeczny na podnośnik, gdy podnośnik na dole i wolny (węzeł zajęty do końca
   * przesuwu). Połowa wybierana przed wjazdem na pierwszy węzeł podnośnika: więcej wolnych miejsc strefy metalu kasety
   * (z kasetami w drodze), przy remisie na zmianę, zajęty podnośnik — druga połowa, gdy ma wolne miejsce strefy. Węzły
   * od najdalszego — kaseta z przodu zwalnia węzeł tej samej chwili, w której następna do niego rusza.
   */
  function chooseHalf(i) {
    const z = zoneOf(i);
    let pref;
    let alt = true;
    if (z >= 0) {
      const fw = ringCount(0, 0, z) - enrouteZ(0, 0, z);
      const fe = ringCount(0, 1, z) - enrouteZ(0, 1, z);
      pref = fw > fe ? 0 : fe > fw ? 1 : PREF[0];
      alt = (pref === 0 ? fe : fw) > 0;
    } else pref = PREF[0];
    if (alt && !liftFree(pref) && LAT[pref] < 0 && liftFree(1 - pref)) pref = 1 - pref;
    P[i * MG_N + MG.half] = pref;
    PREF[0] = 1 - pref;
  }
  /**
   * (etap 7b) POSTÓJ NA ZAKRĘCIE: kaseta stoi w węźle `TRACK_DWELL` s, zanim pole ruszy ją w nowym kierunku (kierunek
   * odcinka wychodzącego (dx, dz) różny od przyjazdu `MG.ex / ez`); na prostej (węzeł pośredni) rusza od razu. Bez postoju
   * (jeden krok spoczynku) kaseta 46 t zmieniała kierunek „w miejscu” — z kamery gry wyglądało to jak odbicie.
   */
  function dwellOk(o, dx, dz) {
    const D = Math.sqrt(dx * dx + dz * dz);
    if (D <= 0) return true;
    if ((dx * P[o + MG.ex] + dz * P[o + MG.ez]) / D > 0.7) return true;
    return L[ML.time] - (P[o + MG.t0] + P[o + MG.P + 3]) >= TRACK_DWELL - 1e-9;
  }
  function trackStep() {
    for (let k = NN - 1; k >= 0; k--) {
      let i = -1;
      if (k === 0) {
        for (let j = 0; j < MG_CAP; j++) { const o = j * MG_N; if (P[o + MG.st] === MG_ST.TOR && P[o + MG.loc] === 0 && (i < 0 || P[o + MG.id] < P[i * MG_N + MG.id])) i = j; }
        if (i < 0) continue;
      } else {
        i = NOCC[k];
        if (i < 0 || P[i * MG_N + MG.st] !== MG_ST.BUFOR) continue;
      }
      const o = i * MG_N;
      const h = P[o + MG.half];
      if (h >= 0 && k === JN[h]) {
        if (liftFree(h) && LAT[h] < 0 && dwellOk(o, LFR[h * LF_N + LF.x] - NDX[k], LFR[h * LF_N + LF.z] - NDZ[k])) {
          LFR[h * LF_N + LF.st] = LF_ST.LADUJE; LFR[h * LF_N + LF.prod] = i;
          LAT[h] = i;
          startSlide(i, LFR[h * LF_N + LF.x], LFR[h * LF_N + LF.z], 2 + h);
        }
        continue;
      }
      if (k + 1 >= NN) continue;
      if (NOCC[k + 1] >= 0) continue;
      if (k > 0 && !dwellOk(o, NDX[k + 1] - NDX[k], NDZ[k + 1] - NDZ[k])) continue;
      if (h < 0 && k + 1 === JFIRST) chooseHalf(i);
      NOCC[k + 1] = i;
      if (k > 0) NOCC[k] = -1;
      startSlide(i, NDX[k + 1], NDZ[k + 1], 20 + k + 1);
    }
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
        if (nxt >= 20) {
          // (etap 7a) tor kasety baterii: postój w węźle (zarezerwowanym przy starcie odcinka)
          move(i, MG_ST.BUFOR);
          P[o + MG.loc] = nxt - 20;
        } else if (nxt >= 10) {
          // węzeł toru: od razu (ze spoczynku) przesuw poprzeczny na podnośnik połowy; tor zajęty do końca tego przesuwu
          const k = nxt - 10;
          XS[0] = -1; LAT[k] = i;
          startSlide(i, LFR[k * LF_N + LF.x], LFR[k * LF_N + LF.z], 2 + k);
        } else {
          const k = nxt - 2;
          if (k < 2) {
            LAT[k] = -1;
            // (etap 7a) węzeł podnośnika wolny dopiero po przesuwie poprzecznym (przejazd dalej przechodziłby przez kasetę)
            if (TRK && NOCC[JN[k]] === i) NOCC[JN[k]] = -1;
          }
          move(i, MG_ST.PODNOSNIK);
          P[o + MG.loc] = k;
          liftPlan(k, true);
        }
      }
    }
    // kasety: koniec toru → węzeł podnośnika połowy (przesuw po pokładzie wolny; podnośnik połowy na dole i wolny; droga
    // do węzła nie przechodzi przez przesuw poprzeczny w bliższym węźle). Połowa: więcej wolnych miejsc (z wyrobami w
    // drodze), przy remisie na zmianę; gdy jej podnośnik zajęty — druga połowa (linia nie czeka na magazyn)
    if (TRK) trackStep();
    else if (XS[0] < 0) {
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
        // (etap 7a) strefa metalu wyrobu w tej połowie; wyrób nietypowy (bez strefy) — prosto na wydawanie
        const z = zoneOf(i);
        const q = z >= 0 ? ringFree(b, side, z) : -1;
        if (q >= 0) {
          PRS[q] = i;
          assign(k, SW_JOB.ODLOZ, i, K_LIFT, k, K_PLACE, q);
          return true;
        }
        if (issueFree(k)) {
          IRS[k] = i;
          P[i * MG_N + MG.flag] = P[i * MG_N + MG.flag] | MG_F.PRZELEW;
          if (z >= 0) {
            const s = STREAM[b * NZB + z];
            if (ORD[ORD_P + s] > 0) ORD[ORD_P + s]--;
            if (metale) LSA[s * LS_N + LS.przelew]++;
          }
          assign(k, SW_JOB.PRZELEW, i, K_LIFT, k, K_ISSUE, k);
          return true;
        }
      }
    }
    // wyrób już jedzie na podnośnik albo podnośnikiem — wydania nie zaczyna (odłożenie ma pierwszeństwo: kaseta nie
    // czeka na górze podnośnika, aż suwnica skończy wydawanie)
    const lst = LFR[lo + LF.st];
    if (lst === LF_ST.LADUJE || lst === LF_ST.JEDZIE) return false;
    // (etap 7a) zamówienia na strefę (towar): w każdej strefie z zamówieniami — n najstarszych jej metalu, najstarszy w swojej
    // połowie; z kilku stref — najstarszy (bez `metale` jedna strefa: jak przed etapem)
    let best = -1;
    let bestS = -1;
    for (let z = 0; z < NZB; z++) {
      const s = STREAM[b * NZB + z];
      if (s < 0) continue;
      const n = ORD[ORD_P + s];
      if (!(n > 0 && issueFree(k))) continue;
      // n najstarszych (bez zarezerwowanych) — wybór przez n przejść (n małe)
      let m = 0;
      for (let pass = 0; pass < n && pass < MG_CAP; pass++) {
        let old = -1;
        for (let i = 0; i < MG_CAP; i++) {
          const po = i * MG_N;
          if (P[po + MG.st] !== MG_ST.MIEJSCE || P[po + MG.typ] !== b || (P[po + MG.flag] & MG_F.REZ)) continue;
          if (NZB > 1 && zoneOf(i) !== z) continue;
          let used = false;
          for (let j = 0; j < m; j++) if (OLD[j] === i) used = true;
          if (used) continue;
          if (old < 0 || P[po + MG.born] < P[old * MG_N + MG.born]) old = i;
        }
        if (old < 0) break;
        OLD[m++] = old;
        if (PLH[P[old * MG_N + MG.loc]] === side) {
          if (best < 0 || P[old * MG_N + MG.born] < P[best * MG_N + MG.born]) { best = old; bestS = s; }
          break;
        }
      }
    }
    if (best >= 0) {
      IRS[k] = best;
      ORD[ORD_P + bestS]--;
      if (metale) LSA[bestS * LS_N + LS.wyd]++;
      assign(k, SW_JOB.WYDAJ, best, K_PLACE, P[best * MG_N + MG.loc], K_ISSUE, k);
      return true;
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
        if (i >= 0 && t - P[i * MG_N + MG.tW] >= LAY.wydanie) stationPlan(s, ISR[o + IS.yUp] - ISR[o + IS.yDown], ST_.lim, IS_ST.OPUSZCZA);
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
            if (metale) {
              // (etap 7a) wydane jako towar metalu wyrobu (konto metalu = konto towaru)
              const m = P[po + MG.metal];
              LMA[m * LM_N + LM.wyd] += u; LMA[m * LM_N + LM.nWyd]++;
              if (P[po + MG.flag] & MG_F.NIETYP) LMA[m * LM_N + LM.nietyp]++;
            }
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

  // --- (etap 7a) KOSZ ZŁOMU (opcja `kosz`) ---
  // Wejście: przyrost konta `LICZ.przetop` dzielenia w kroku = kawałki, które w tym kroku skończyły lot w tunelu PRZETOP
  // (ciało w stanie PRZETOP w poprzednim kroku — kopia jego rekordu), + DROBNE (metal szczeliny cięcia z rynny, masa
  // z przepełnionej puli ciał). Kawałek: pole kosza łapie go na wylocie z jego prędkością i hamuje planem S5 do spoczynku
  // czołem `luz` przed ścianą (prędkość względna 0, przyspieszenie ciągłe), potem opuszcza płasko na stos (S5); w czasie
  // wymiany kosza trzyma go w powietrzu na wysokości lotu. Stos: arkusze jeden na drugim co (t + szczelina), drobne —
  // warstwa na dnie. Wymiana: zawartość ≥ próg i nic nie opada → kosz jedzie na ODBIÓR (+z, potem −x; S5 z postojem),
  // postój `wydanie` s, wychodzi z księgi jako `scrap` (styk transportu: ciężarówka z hakiem na windzie Z), pusty kosz
  // wraca (−x… odwrotnie) i łapie dalej; trzymane kawałki opadają.
  const KOSZ_ON = !!kosz;
  const KZR = new Float64Array(KZ_CAP * KZ_N);
  const KBR = new Float64Array(KB_CAP * KB_N);
  const KOR = new Float64Array(KO_N);
  const ZS_N = 12;
  const ZSEQ = 0; const ZU = 1; const ZLEN = 2; const ZW = 3; const ZT = 4; const ZX = 5; const ZVX = 6; const ZTK = 7; const ZCU = 8; const ZAL = 9; const ZKIND = 10; const ZON = 11;
  const ZST = new Float64Array(ARK_CAP * ZS_N);
  const PB = new Float64Array(3);
  const KG = new Float64Array(24);                // geometria kosza (stałe)
  const KG_CX = 0; const KG_CZ = 1; const KG_Y0 = 2; const KG_FLOOR = 3; const KG_IX1 = 4; const KG_OX = 5; const KG_OZ = 6;
  const KG_WYLOT = 7; const KG_LOTY = 8; const KG_LX = 9; const KG_LZ = 10; const KG_MASA = 11; const KG_PROG = 12; const KG_CAP = 13;
  const KG_WYD = 14; const KG_AMAX = 15; const KG_LUZ = 16; const KG_GAP = 17; const KG_IX0 = 18;
  const KLIM = new Float64Array(3);
  const PLIM = new Float64Array(3);
  /** Drobne (szczelina cięcia): wysokość warstwy [j./t] (luźny metal ok. 2 × objętość blachy na dnie 680 × 280 j.) i T przy wpadnięciu [K]. */
  const FINES_H = KOSZ_DROBNE_H;
  const FINES_T = 900;
  if (KOSZ_ON) {
    const K = kosz;
    KG[KG_CX] = (K.x0 + K.x1) / 2; KG[KG_CZ] = (K.z0 + K.z1) / 2; KG[KG_Y0] = K.y0; KG[KG_FLOOR] = K.y0 + K.floor;
    KG[KG_IX0] = K.x0 + K.wall; KG[KG_IX1] = K.x1 - K.wall;
    KG[KG_OX] = (K.odbior.x0 + K.odbior.x1) / 2; KG[KG_OZ] = (K.odbior.z0 + K.odbior.z1) / 2;
    KG[KG_WYLOT] = K.wylotX; KG[KG_LOTY] = K.lotY; KG[KG_LX] = K.linia.x; KG[KG_LZ] = K.linia.z;
    KG[KG_MASA] = K.masa; KG[KG_PROG] = K.prog * UT; KG[KG_CAP] = K.pojemnosc * UT; KG[KG_WYD] = K.wydanie;
    KG[KG_AMAX] = K.pole.aMax; KG[KG_LUZ] = K.pole.luz; KG[KG_GAP] = K.pole.szczelina;
    for (let q = 0; q < 3; q++) { KLIM[q] = K.lim[q]; PLIM[q] = K.pole.lim[q]; }
    KOR[KO.st] = KO_ST.STOI; KOR[KO.x] = KG[KG_CX]; KOR[KO.z] = KG[KG_CZ]; KOR[KO.y] = K.y0; KOR[KO.mass] = K.masa;
    KOR[KO.base] = -1;
  }
  /** Kawałek skończył lot w tunelu (kopia `ZST` od q) — pole go łapie. */
  function koszCatch(q, dt) {
    let k = -1;
    for (let j = 0; j < KZ_CAP; j++) if (KZR[j * KZ_N + KZ.st] === KZ_ST.WOLNY) { k = j; break; }
    const u = ZST[q + ZU];
    KOR[KO.nIn]++;
    if (k < 0) {
      // (pole pełne — nie zdarza się: ≤ 3 kawałki na zmianę metalu) masa wprost do kosza
      KOR[KO.units] += u; KOR[KO.overflow]++;
      return;
    }
    const o = k * KZ_N;
    const len = ZST[q + ZLEN];
    // czoło: lot jeszcze jeden krok za tył z kopii; nie przed końcem tunelu (ciało zwolnione = czoło za `PRZETOP.x1`)
    let front = ZST[q + ZX] + ZST[q + ZVX] * dt + len + KG[KG_LX];
    if (front < KG[KG_WYLOT]) front = KG[KG_WYLOT];
    const v0 = ZST[q + ZVX] > 1 ? ZST[q + ZVX] : 1;
    let D = KG[KG_IX1] - KG[KG_LUZ] - front;
    if (D < 20) D = 20;
    planBrake(D, v0, PB);
    const a = 1.875 * v0 / PB[1];
    if (a > KOR[KO.aBrake]) KOR[KO.aBrake] = a;
    KZR[o + KZ.st] = KZ_ST.HAMUJE; KZR[o + KZ.units] = u; KZR[o + KZ.len] = len; KZR[o + KZ.w] = ZST[q + ZW]; KZR[o + KZ.t] = ZST[q + ZT];
    KZR[o + KZ.x] = front - len / 2; KZR[o + KZ.x0] = KZR[o + KZ.x]; KZR[o + KZ.z] = KG[KG_CZ];
    KZR[o + KZ.y] = KG[KG_LOTY] - ZST[q + ZT] / 2; KZR[o + KZ.y0] = KZR[o + KZ.y];
    KZR[o + KZ.vx] = v0; KZR[o + KZ.vy] = 0; KZR[o + KZ.ax] = 0; KZR[o + KZ.ay] = 0;
    KZR[o + KZ.t0] = L[ML.time];
    for (let j = 0; j < 3; j++) KZR[o + KZ.PB + j] = PB[j];
    KZR[o + KZ.T] = ZST[q + ZTK]; KZR[o + KZ.cu] = ZST[q + ZCU]; KZR[o + KZ.al] = ZST[q + ZAL];
    KZR[o + KZ.seq] = ZST[q + ZSEQ]; KZR[o + KZ.kind] = ZST[q + ZKIND]; KZR[o + KZ.born] = L[ML.time];
    // pęd wniesiony z tunelu (dzielenie go wynosi — `PED.ox`)
    const m = u / UT;
    KZR[o + KZ.px] = m * v0; KZR[o + KZ.py] = 0;
    PDI[0] += m * v0;
    KOR[KO.lotU] += u;
  }
  /** Początek opuszczania kawałka k na stos (kosz stoi): cel — wierzch stosu (rezerwacja). */
  function koszLower(k) {
    const o = k * KZ_N;
    const yT = KG[KG_FLOOR] + KOR[KO.fillRes] + (KOR[KO.fines] / UT) * FINES_H;
    KOR[KO.fillRes] += KZR[o + KZ.t] + KG[KG_GAP];
    KZR[o + KZ.yT] = yT;
    KZR[o + KZ.y0] = KZR[o + KZ.y];
    planRamp(KZR[o + KZ.y] - yT, PLIM[0], PLIM[1], PLIM[2], PL7);
    for (let q = 0; q < 5; q++) KZR[o + KZ.PL + q] = PL7[q];
    KZR[o + KZ.t0] = L[ML.time];
    KZR[o + KZ.st] = KZ_ST.OPUSZCZA;
  }
  /** Kawałek k na stosie (rekord stosu, konta). */
  function koszPile(k) {
    const o = k * KZ_N;
    const u = KZR[o + KZ.units];
    let r = -1;
    for (let j = 0; j < KB_CAP; j++) if (KBR[j * KB_N + KB.st] === 0) { r = j; break; }
    if (r >= 0) {
      const b = r * KB_N;
      KBR[b + KB.st] = 1; KBR[b + KB.units] = u; KBR[b + KB.len] = KZR[o + KZ.len]; KBR[b + KB.w] = KZR[o + KZ.w]; KBR[b + KB.t] = KZR[o + KZ.t];
      KBR[b + KB.dx] = KZR[o + KZ.x] - KOR[KO.x]; KBR[b + KB.dz] = KZR[o + KZ.z] - KOR[KO.z]; KBR[b + KB.y] = KZR[o + KZ.yT] - KG[KG_FLOOR];
      KBR[b + KB.yaw] = 0; KBR[b + KB.T] = KZR[o + KZ.T]; KBR[b + KB.cu] = KZR[o + KZ.cu]; KBR[b + KB.al] = KZR[o + KZ.al];
      KBR[b + KB.seq] = KZR[o + KZ.seq]; KBR[b + KB.kind] = KZR[o + KZ.kind]; KBR[b + KB.born] = L[ML.time];
    }
    KOR[KO.units] += u; KOR[KO.n]++;
    KOR[KO.lotU] -= u;
    const top = KZR[o + KZ.yT] - KG[KG_FLOOR] + KZR[o + KZ.t];
    if (top > KOR[KO.fill]) KOR[KO.fill] = top;
    // ostatnia zmiana pędu kawałka (spoczynek) — konto konstrukcji
    PD[0] += KZR[o + KZ.px]; PD[1] += KZR[o + KZ.py];
    KZR[o + KZ.px] = 0; KZR[o + KZ.py] = 0;
    KZR[o + KZ.st] = KZ_ST.WOLNY;
  }
  /** Ruch kosza: odcinek seg planu (0 / 1) od (sx, sz) w kierunku (ex, ez). */
  function koszSeg(dx, dz) {
    const D = Math.sqrt(dx * dx + dz * dz);
    planRamp(D, KLIM[0], KLIM[1], KLIM[2], PL7);
    for (let q = 0; q < 5; q++) KOR[KO.P + q] = PL7[q];
    KOR[KO.sx] = KOR[KO.x]; KOR[KO.sz] = KOR[KO.z];
    KOR[KO.ex] = D > 0 ? dx / D : 0; KOR[KO.ez] = D > 0 ? dz / D : 0;
    KOR[KO.t0] = L[ML.time];
  }
  function koszStep(divider, dt) {
    const t = L[ML.time];
    const LZ = divider.view.licz;
    if (KOR[KO.base] < 0) { KOR[KO.base] = LZ[LICZ.przetop]; KOR[KO.prev] = LZ[LICZ.przetop]; }
    const d = LZ[LICZ.przetop] - KOR[KO.prev];
    KOR[KO.prev] = LZ[LICZ.przetop];
    KOR[KO.inU] += d;
    // kawałki, które skończyły lot w tym kroku (ciało w PRZETOP w poprzednim kroku, teraz nie albo inne cięcie)
    const B = divider.view.bodies;
    const BA = divider.view.bodiesAl;
    let landed = 0;
    for (let i = 0; i < ARK_CAP; i++) {
      const b = i * ARK_N;
      const q = i * ZS_N;
      const st = B[b + ARK.st];
      if (ZST[q + ZON] === 1 && (st !== ARK_ST.PRZETOP || B[b + ARK.seq] !== ZST[q + ZSEQ])) {
        ZST[q + ZON] = 0;
        landed += ZST[q + ZU];
        koszCatch(q, dt);
      }
      if (st === ARK_ST.PRZETOP) {
        ZST[q + ZON] = 1; ZST[q + ZSEQ] = B[b + ARK.seq]; ZST[q + ZU] = B[b + ARK.units]; ZST[q + ZLEN] = B[b + ARK.len];
        ZST[q + ZW] = 0.5 * (B[b + ARK.wB] + B[b + ARK.wF]); ZST[q + ZT] = 0.5 * (B[b + ARK.tB] + B[b + ARK.tF]);
        ZST[q + ZX] = B[b + ARK.x]; ZST[q + ZVX] = B[b + ARK.vx];
        ZST[q + ZTK] = 0.25 * (B[b + ARK.T0] + B[b + ARK.T1] + B[b + ARK.T2] + B[b + ARK.T3]);
        ZST[q + ZCU] = B[b + ARK.cu]; ZST[q + ZAL] = BA ? BA[i] : 0; ZST[q + ZKIND] = B[b + ARK.kind];
      }
    }
    // drobne: reszta przyrostu konta
    const f = d - landed;
    if (f < -1e-6) KOR[KO.negFines]++;
    if (f > 0) {
      if (KOR[KO.st] === KO_ST.STOI) {
        KOR[KO.Tf] = KOR[KO.fines] + f > 0 ? (KOR[KO.Tf] * KOR[KO.fines] + FINES_T * f) / (KOR[KO.fines] + f) : FINES_T;
        KOR[KO.fines] += f; KOR[KO.units] += f;
      } else { KOR[KO.held] += f; KOR[KO.lotU] += f; }
    }
    // pole: hamowanie, trzymanie, opuszczanie
    let lowering = 0;
    let held = 0;
    for (let k = 0; k < KZ_CAP; k++) {
      const o = k * KZ_N;
      const st = KZR[o + KZ.st];
      if (st === KZ_ST.WOLNY) continue;
      if (st === KZ_ST.HAMUJE) {
        for (let j = 0; j < 3; j++) PB[j] = KZR[o + KZ.PB + j];
        evalBrake(PB, t - KZR[o + KZ.t0], RE);
        KZR[o + KZ.x] = KZR[o + KZ.x0] + RE[0]; KZR[o + KZ.vx] = RE[1]; KZR[o + KZ.ax] = RE[2];
        if (t - KZR[o + KZ.t0] >= PB[1]) {
          KZR[o + KZ.vx] = 0; KZR[o + KZ.ax] = 0;
          if (KOR[KO.st] === KO_ST.STOI) koszLower(k); else KZR[o + KZ.st] = KZ_ST.TRZYMA;
        }
      } else if (st === KZ_ST.TRZYMA) {
        if (KOR[KO.st] === KO_ST.STOI) koszLower(k);
      } else {
        for (let q = 0; q < 5; q++) PL7[q] = KZR[o + KZ.PL + q];
        evalRamp(PL7, t - KZR[o + KZ.t0], RE);
        KZR[o + KZ.y] = KZR[o + KZ.y0] - RE[0]; KZR[o + KZ.vy] = -RE[1]; KZR[o + KZ.ay] = -RE[2];
        if (t - KZR[o + KZ.t0] >= PL7[3]) { KZR[o + KZ.y] = KZR[o + KZ.yT]; KZR[o + KZ.vy] = 0; KZR[o + KZ.ay] = 0; koszPile(k); continue; }
      }
      if (KZR[o + KZ.st] === KZ_ST.OPUSZCZA) lowering++;
      if (KZR[o + KZ.st] === KZ_ST.TRZYMA) held++;
    }
    if (held > KOR[KO.nHeldMax]) KOR[KO.nHeldMax] = held;
    // kosz: wymiana
    const kst = KOR[KO.st];
    if (kst === KO_ST.STOI) {
      if (KOR[KO.units] >= KG[KG_PROG] && lowering === 0) {
        KOR[KO.st] = KO_ST.DO_ODBIORU; KOR[KO.seg] = 0;
        koszSeg(0, KG[KG_OZ] - KOR[KO.z]);
      }
    } else if (kst === KO_ST.ODBIOR) {
      if (t - KOR[KO.tW] >= KG[KG_WYD]) {
        // wywóz: zawartość wychodzi z księgi (towar `scrap`), pusty kosz na naczepie → wraca
        let Tm = 0; let um = 0;
        for (let j = 0; j < KB_CAP; j++) { const b = j * KB_N; if (KBR[b + KB.st] === 0) continue; Tm += KBR[b + KB.T] * KBR[b + KB.units]; um += KBR[b + KB.units]; KBR[b + KB.st] = 0; }
        Tm += KOR[KO.Tf] * KOR[KO.fines]; um += KOR[KO.fines];
        KOR[KO.Twyd] = um > 0 ? Tm / um : 0;
        KOR[KO.wydU] += KOR[KO.units]; KOR[KO.wydN] += KOR[KO.n]; KOR[KO.nWym]++;
        KOR[KO.units] = 0; KOR[KO.n] = 0; KOR[KO.fill] = 0; KOR[KO.fillRes] = 0; KOR[KO.fines] = 0; KOR[KO.Tf] = 0;
        KOR[KO.mass] = KG[KG_MASA];
        KOR[KO.st] = KO_ST.POWROT; KOR[KO.seg] = 0;
        koszSeg(KG[KG_CX] - KOR[KO.x], 0);
      }
    }
    if (KOR[KO.st] === KO_ST.DO_ODBIORU || KOR[KO.st] === KO_ST.POWROT) {
      for (let q = 0; q < 5; q++) PL7[q] = KOR[KO.P + q];
      evalRamp(PL7, t - KOR[KO.t0], RE);
      KOR[KO.x] = KOR[KO.sx] + KOR[KO.ex] * RE[0]; KOR[KO.z] = KOR[KO.sz] + KOR[KO.ez] * RE[0];
      KOR[KO.vx] = KOR[KO.ex] * RE[1]; KOR[KO.vz] = KOR[KO.ez] * RE[1]; KOR[KO.ax] = KOR[KO.ex] * RE[2]; KOR[KO.az] = KOR[KO.ez] * RE[2];
      if (t - KOR[KO.t0] >= PL7[3]) {
        KOR[KO.vx] = 0; KOR[KO.vz] = 0; KOR[KO.ax] = 0; KOR[KO.az] = 0;
        const out = KOR[KO.st] === KO_ST.DO_ODBIORU;
        // (etap 7b) między odcinkami postój `KOSZ_DWELL` s (pole zmienia kierunek ciągu — jak kaseta na zakręcie toru)
        if (KOR[KO.seg] === 0) { KOR[KO.seg] = 2; KOR[KO.tStop] = t; }
        if (KOR[KO.seg] === 2) {
          if (t - KOR[KO.tStop] >= KOSZ_DWELL - 1e-9) {
            KOR[KO.seg] = 1;
            if (out) koszSeg(KG[KG_OX] - KOR[KO.x], 0); else koszSeg(0, KG[KG_CZ] - KOR[KO.z]);
          }
        } else if (out) { KOR[KO.st] = KO_ST.ODBIOR; KOR[KO.tW] = t; }
        else {
          KOR[KO.st] = KO_ST.STOI; KOR[KO.x] = KG[KG_CX]; KOR[KO.z] = KG[KG_CZ];
          // drobne trzymane w polu na dno pustego kosza
          if (KOR[KO.held] > 0) { KOR[KO.fines] += KOR[KO.held]; KOR[KO.units] += KOR[KO.held]; KOR[KO.lotU] -= KOR[KO.held]; KOR[KO.Tf] = FINES_T; KOR[KO.held] = 0; }
        }
      }
    }
    KOR[KO.mass] = KG[KG_MASA] + KOR[KO.units] / UT;
    if (KOR[KO.units] > KOR[KO.maxU]) KOR[KO.maxU] = KOR[KO.units];
    if (KOR[KO.units] > KG[KG_CAP]) KOR[KO.overflow]++;
  }
  /** Pęd kawałków w polu i kosza z zawartością → konto konstrukcji. */
  function koszMomentum() {
    for (let k = 0; k < KZ_CAP; k++) {
      const o = k * KZ_N;
      if (KZR[o + KZ.st] === KZ_ST.WOLNY) continue;
      const m = KZR[o + KZ.units] / UT;
      const px = m * KZR[o + KZ.vx]; const py = m * KZR[o + KZ.vy];
      PD[0] -= px - KZR[o + KZ.px]; PD[1] -= py - KZR[o + KZ.py];
      KZR[o + KZ.px] = px; KZR[o + KZ.py] = py;
    }
    const M = KOR[KO.mass];
    const px = M * KOR[KO.vx]; const pz = M * KOR[KO.vz];
    PD[0] -= px - KOR[KO.px]; PD[2] -= pz - KOR[KO.pz];
    KOR[KO.px] = px; KOR[KO.pz] = pz;
  }
  /**
   * Stygnięcie w koszu (wzór arkusza elementu — jeden węzeł na kawałek): kawałek w polu — oba lica i brzegi; na stosie —
   * brzegi, lico górne tylko kawałek na wierzchu, reszta lic osłonięta (`SHIELD`); drobne — warstwa (lico górne). Skład
   * kawałka (cu, al): emisyjność i pojemność cieplna jak element.
   */
  function koszHeat(h) {
    for (let k = 0; k < KZ_CAP; k++) {
      const o = k * KZ_N;
      if (KZR[o + KZ.st] === KZ_ST.WOLNY) continue;
      const Lb = KZR[o + KZ.len]; const Wb = KZR[o + KZ.w]; const tb = KZR[o + KZ.t];
      const al = KZR[o + KZ.al];
      const es = MS.es + (MC.es - MS.es) * KZR[o + KZ.cu] + A_ES * al;
      const e = 2 * (Lb + Wb) / (Lb * Wb) + 2 / tb;
      const T = KZR[o + KZ.T]; const tr = T / TREF;
      KZR[o + KZ.T] = T - KRAD * es * e * h / (1 + A_CV1 * al) * (tr * tr * tr * tr - ENV4);
    }
    let topY = -1;
    for (let j = 0; j < KB_CAP; j++) { const b = j * KB_N; if (KBR[b + KB.st] !== 0 && KBR[b + KB.y] > topY) topY = KBR[b + KB.y]; }
    for (let j = 0; j < KB_CAP; j++) {
      const b = j * KB_N;
      if (KBR[b + KB.st] === 0) continue;
      const Lb = KBR[b + KB.len]; const Wb = KBR[b + KB.w]; const tb = KBR[b + KB.t];
      const al = KBR[b + KB.al];
      const es = MS.es + (MC.es - MS.es) * KBR[b + KB.cu] + A_ES * al;
      const fTop = KBR[b + KB.y] >= topY ? 1 : SHIELD;
      const e = 2 * (Lb + Wb) / (Lb * Wb) + (fTop + SHIELD) / tb;
      const T = KBR[b + KB.T]; const tr = T / TREF;
      KBR[b + KB.T] = T - KRAD * es * e * h / (1 + A_CV1 * al) * (tr * tr * tr * tr - ENV4);
    }
    if (KOR[KO.fines] > 0) {
      const th = Math.max(5, (KOR[KO.fines] / UT) * FINES_H);
      const T = KOR[KO.Tf]; const tr = T / TREF;
      KOR[KO.Tf] = T - KRAD * MS.es * (SHIELD / th) * h * (tr * tr * tr * tr - ENV4);
    }
    // średnia masowa T zawartości (obraz)
    let Tm = 0; let um = 0;
    for (let j = 0; j < KB_CAP; j++) { const b = j * KB_N; if (KBR[b + KB.st] === 0) continue; Tm += KBR[b + KB.T] * KBR[b + KB.units]; um += KBR[b + KB.units]; }
    Tm += KOR[KO.Tf] * KOR[KO.fines]; um += KOR[KO.fines];
    KOR[KO.Tavg] = um > 0 ? Tm / um : 0;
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
      const py = LAY.podnosnik.mass * LFR[o + LF.vy];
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
    if (KOSZ_ON) koszMomentum();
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
    if (KOSZ_ON && divider) koszStep(divider, dt);
    momentum();
    heat(dt);
    if (KOSZ_ON) koszHeat(dt);
    const sK = stock(0);
    const sR = stock(1);
    if (sK > L[ML.maxK]) L[ML.maxK] = sK;
    if (sR > L[ML.maxR]) L[ML.maxR] = sR;
    if (metale) metalAccounts();
  }

  /** (etap 7a) Konta metali (stan puli: tor, podnośnik, suwnica, miejsca, stół) i zapas stref (strumieni). */
  function metalAccounts() {
    for (let m = 0; m < 3; m++) for (let f = LM.tor; f <= LM.nIs; f++) LMA[m * LM_N + f] = 0;
    for (let s = 0; s < NSR; s++) { LSA[s * LS_N + LS.n] = 0; LSA[s * LS_N + LS.u] = 0; }
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      const st = P[o + MG.st];
      if (st === MG_ST.WOLNY) continue;
      const m = P[o + MG.metal];
      const u = P[o + MG.units];
      const f = st === MG_ST.TOR || st === MG_ST.PRZESUW || st === MG_ST.BUFOR ? LM.tor
        : st === MG_ST.PODNOSNIK || st === MG_ST.WEJSCIE ? LM.pod : st === MG_ST.SUWNICA ? LM.sw : st === MG_ST.MIEJSCE ? LM.mag : LM.is;
      LMA[m * LM_N + f] += u; LMA[m * LM_N + f + 1]++;
      if (st === MG_ST.MIEJSCE) {
        const z = zoneOf(i);
        if (z >= 0) { const s = STREAM[P[o + MG.typ] * NZB + z]; LSA[s * LS_N + LS.n]++; LSA[s * LS_N + LS.u] += u; }
      }
    }
    for (let s = 0; s < NSR; s++) {
      const q = s * LS_N;
      LSA[q + LS.cap] = capZ(SB[s], SZ[s]);
      if (LSA[q + LS.n] > LSA[q + LS.max]) LSA[q + LS.max] = LSA[q + LS.n];
      if (LSA[q + LS.n] < LSA[q + LS.min]) LSA[q + LS.min] = LSA[q + LS.n];
    }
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
  /**
   * (etap 7a) ZAPAS STARTOWY BATERII: na strefę 3 wyroby jej metalu (wiek z `ZAPAS_B.ages[strefa]`, na zmianę w połowach;
   * połowa bez wolnego miejsca strefy — druga), T przy wjeździe z `ZAPAS_B` na metal; stygnięcie wiekiem tym samym wzorem.
   */
  function prefillB() {
    for (let b = 0; b < 2; b++) {
      const typ = b;
      BAYS[b].strefy.forEach((Z, z) => {
        const ages = ZAPAS_B.ages[z];
        const m = Z.metal;
        const cu = m === 1 ? 1 : 0;
        const al = m === 2 ? 1 : 0;
        for (let a = 0; a < ages.length; a++) {
          let q = ringFree(b, a & 1, z);
          if (q < 0) q = ringFree(b, 1 - (a & 1), z);
          if (q < 0) continue;
          const units = typ === 0 ? Math.round(NS * 5.01 * UT) : Math.round(40.1 * UT);
          const i = newProduct(typ, units, -ages[a], -1);
          if (i < 0) continue;
          const o = i * MG_N;
          P[o + MG.flag] = MG_F.ZAPAS;
          P[o + MG.metal] = m; P[o + MG.udzial] = 1;
          const T0 = typ === 0 ? ZAPAS_B.tKas[m] : ZAPAS_B.tKr[m];
          if (typ === 0) {
            P[o + MG.n] = NS;
            for (let j = 0; j < NS; j++) {
              const s = (i * NS + j) * SH_N;
              for (let k = 0; k < SH_N; k++) SH[s + k] = 0;
              rnd();
              SH[s + ARK.st] = ARK_ST.KASETA; SH[s + ARK.units] = units / NS; SH[s + ARK.len] = 640; SH[s + ARK.wB] = 200; SH[s + ARK.wF] = 200;
              SH[s + ARK.tB] = 9; SH[s + ARK.tF] = 9; SH[s + ARK.cu] = cu; SH[s + ARK.xi] = 0;
              SH[s + ARK.m0F] = Math.floor(RN[0] * 4e6); SH[s + ARK.dens] = (units / NS) / 640;
              SH[s + ARK.tcB] = -1; SH[s + ARK.tcF] = -1; SH[s + ARK.th] = Math.PI / 2; SH[s + ARK.slot] = j; SH[s + ARK.kas] = -1;
              for (let n = 0; n < 4; n++) SH[s + ARK.T0 + n] = T0;
              SH[s + ARK.x] = CHWYT.xStop - (KASETA.x0 + KASETA.x1) / 2;
              SH[s + ARK.z] = slotZ(j) - (KASETA.z0 + KASETA.z1) / 2;
              SH[s + ARK.y] = PASS_Y + CHWYT.rise.h - KASETA.y0;
              SH[s + ARK_N] = 100; SH[s + ARK_N + 1] = -1;
              SHA[i * NS + j] = al;
            }
            for (let s = 0; s < ages[a] * 60; s++) coolSheets(i, KOMPLEKS.DT);
            coolSheets(i, 0);
          } else {
            const c = i * KR_N;
            for (let k = 0; k < KR_N; k++) CR[c + k] = 0;
            rnd();
            CR[c + KR.st] = KR_ST.WYJAZD; CR[c + KR.L] = COIL_LEN; CR[c + KR.units] = units; CR[c + KR.Th] = coilAngle(COIL_LEN);
            CR[c + KR.cu] = cu; CR[c + KR.xi] = 0; CR[c + KR.phi] = RN[0] * TAU; CR[c + KR.m0End] = Math.floor(RN[0] * 4e6);
            CR[c + KR.dens] = units / COIL_LEN; CR[c + KR.tHead] = -1; CR[c + KR.tTail] = 0;
            for (let n = 0; n < C.bins; n++) CR[c + KR.T0 + n] = T0;
            CRA[i] = al;
            for (let s = 0; s < ages[a] * 60; s++) coolCoil(i, KOMPLEKS.DT);
            coolCoil(i, 0);
          }
          P[o + MG.Tin] = T0;
          setRest(i, PLX[q], FLOOR, PLZ[q]);
          POC[q] = i; takePlace(q);
          P[o + MG.loc] = q; P[o + MG.half] = PLH[q];
          move(i, MG_ST.MIEJSCE);
          L[ML.zapas] += units;
          arrivedMetal(i);
        }
      });
    }
  }
  if (zapas) { if (metale) prefillB(); else prefill(); }
  // zamówienia: tempo startowe (wyrób co ok. 32 s na rodzaj), pierwsze po `ORD_START` … +30 s (magazyn powstaje z linią
  // w rozbiegu — na pierwszej klatce strony zapas startowy jeszcze stoi)
  // (runda 2, etap 4 — wada krytyka „kręgi wydawane za gorące, skład R w połowie pusty”) kręgi: pierwsze zamówienie po
  // ok. 150 s, odstępy ×1,3 przy tym samym sprzężeniu od napełnienia (równowaga przy ok. 10 / 14) — zapas R większy
  // i starszy, wydawane kręgi stygną do jasnej stali (model ciepła bez zmian); (etap 7a) strumień = strefa (towar) —
  // nastawy składu, tempo startowe co ok. 32 s · liczba stref składu
  for (let s = 0; s < NSR; s++) { ORD[ORD_R + s] = metale ? KAS_RATE0 / BAYS[SB[s]].strefy.length : KAS_RATE0; rnd(s); ORD[s] = ORDS[s] + 30 * RN[0]; }
  if (metale) metalAccounts();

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
    const out = {
      mismatch: Math.abs(tor - L[ML.tor]) + Math.abs(pod - L[ML.pod]) + Math.abs(mag - L[ML.mag]),
      balance: L[ML.zapas] + L[ML.przyjete] - (L[ML.tor] + L[ML.pod] + L[ML.mag] + L[ML.wydK] + L[ML.wydR]),
      ped: sum, pedCial: ped
    };
    if (metale) {
      // (etap 7a) bilans każdego metalu: wejście − (tor + podnośnik + suwnica + miejsca + stół + wydane)
      out.metale = [0, 1, 2].map((m) => {
        const q = m * LM_N;
        return LMA[q + LM.wej] - (LMA[q + LM.tor] + LMA[q + LM.pod] + LMA[q + LM.sw] + LMA[q + LM.mag] + LMA[q + LM.is] + LMA[q + LM.wyd]);
      });
    }
    if (KOSZ_ON) {
      // (etap 7a) kosz: wejście (przyrost konta PRZETOP dzielenia) − (pole + kosz + wywiezione); pęd wniesiony odjęty
      let lot = KOR[KO.held];
      for (let k = 0; k < KZ_CAP; k++) {
        const o = k * KZ_N;
        if (KZR[o + KZ.st] === KZ_ST.WOLNY) continue;
        lot += KZR[o + KZ.units];
        sum[0] += KZR[o + KZ.px]; sum[1] += KZR[o + KZ.py];
      }
      sum[0] += KOR[KO.px] - PDI[0]; sum[1] -= PDI[1]; sum[2] += KOR[KO.pz] - PDI[2];
      out.kosz = {
        balance: KOR[KO.inU] - (lot + KOR[KO.units] + KOR[KO.wydU]),
        mismatch: Math.abs(lot - KOR[KO.lotU]),
        wej: KOR[KO.inU], pole: lot, kosz: KOR[KO.units], wywiezione: KOR[KO.wydU]
      };
    }
    return out;
  }

  /**
   * (bateria K1) Konta `audit()` bez alokacji i bez pędu (księga baterii co krok): o[0] — niezgodność, o[1] — bilans,
   * o[2…4] — bilans metali (`metale`), o[5] — bilans kosza, o[6] — niezgodność kosza, o[7] — wejście kosza, o[8] — pole
   * kosza (w locie i trzymane), o[9] — w koszu, o[10] — wywiezione (z `kosz`). Te same wzory co `audit()`.
   */
  function auditInto(o) {
    let tor = 0; let pod = 0; let mag = 0;
    for (let i = 0; i < MG_CAP; i++) {
      const q = i * MG_N;
      const a = ACC[P[q + MG.st]];
      if (a === 0) tor += P[q + MG.units]; else if (a === 1) pod += P[q + MG.units]; else if (a === 2) mag += P[q + MG.units];
    }
    o[0] = Math.abs(tor - L[ML.tor]) + Math.abs(pod - L[ML.pod]) + Math.abs(mag - L[ML.mag]);
    o[1] = L[ML.zapas] + L[ML.przyjete] - (L[ML.tor] + L[ML.pod] + L[ML.mag] + L[ML.wydK] + L[ML.wydR]);
    for (let m = 0; m < 3; m++) {
      const q = m * LM_N;
      o[2 + m] = metale ? LMA[q + LM.wej] - (LMA[q + LM.tor] + LMA[q + LM.pod] + LMA[q + LM.sw] + LMA[q + LM.mag] + LMA[q + LM.is] + LMA[q + LM.wyd]) : 0;
    }
    if (KOSZ_ON) {
      let lot = KOR[KO.held];
      for (let k = 0; k < KZ_CAP; k++) {
        const q = k * KZ_N;
        if (KZR[q + KZ.st] === KZ_ST.WOLNY) continue;
        lot += KZR[q + KZ.units];
      }
      o[5] = KOR[KO.inU] - (lot + KOR[KO.units] + KOR[KO.wydU]);
      o[6] = Math.abs(lot - KOR[KO.lotU]);
      o[7] = KOR[KO.inU]; o[8] = lot; o[9] = KOR[KO.units]; o[10] = KOR[KO.wydU];
    } else { o[5] = 0; o[6] = 0; o[7] = 0; o[8] = 0; o[9] = 0; o[10] = 0; }
    return o;
  }

  return {
    view: {
      p: P, sh: SH, cr: CR, sw: SWR, lf: LFR, is: ISR, l: L, pd: PD, poc: POC, ioc: IOC, plx: PLX, plz: PLZ, plb: PLB, plh: PLH, isx: ISX, isz: ISZ, ord: ORD, lat: LAT, xs: XS,
      // (etap 7a) strefa miejsca, udział glinu arkuszy kasety (`MG_CAP · KASETA.n`) i kręgu, konta strumieni i metali, tor
      // kasety (węzły x / z, zajętość, węzły podnośników W / E), kosz (pole, stos, kosz), pęd wniesiony
      pls: PLS, sha: SHA, cra: CRA, ls: LSA, lm: LMA, ndx: NDX, ndz: NDZ, nocc: NOCC, jn: JN, kz: KZR, kb: KBR, ko: KOR, pdi: PDI
    },
    step, audit, auditInto,
    /** (etap 7a) Opcje: trzy metale, tor kasety po węzłach, kosz złomu; strumienie (strefy = towary): skład, strefa, towar. */
    metale, track: TRK, kosz: KOSZ_ON,
    streams: Array.from({ length: NSR }, (_, s) => Object.freeze({ bay: SB[s], strefa: SZ[s], metal: metale ? BAYS[SB[s]].strefy[SZ[s]].metal : -1, towar: metale ? BAYS[SB[s]].strefy[SZ[s]].towar : (SB[s] === 0 ? 'kasety' : 'kregi') })),
    /** (etap 7a) Zapas strefy z składu b [szt.] i jej pojemność. */
    stockZone: stockZ, capacityZone: capZ,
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
