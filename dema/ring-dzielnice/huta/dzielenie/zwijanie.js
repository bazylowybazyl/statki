// HUTA — element 4 (dzielenie), runda 9, etap „Zwijarka”: MODEL ZWIJAREK, KRĘGÓW, WÓZKÓW I SAŃ (czysty JS, bez three i DOM;
// krok bez alokacji). Projekt: `.tmp/huta/formowanie/PROJEKT-chwyt-zwijanie.md` § 4–5 (oś kręgu pionowa, dwie zwijarki
// na zmianę). Geometria: `zwijanieGeom.js`.
//
// Liczy się W PODKROKU LINII (1/240 s) razem z dzieleniem (`model.js` woła `windLine` przed nożem i `step` po ciałach):
//   GOTOWA    trzpień styczny do biegu taśmy, talerz wózka pod nim; trzpień kręci się z prędkością obwodową taśmy, gdy
//             zwijarka czeka na czoło (uzbrojona) albo gdy taśma przebiega obok do drugiej zwijarki (TOCZENIE — rola
//             prowadząca); przyspieszenie kątowe ograniczone (serwo z rampą — ω ciągła)
//   ZWIJA     czoło dochodzi do stycznej → pole szczeliny trzpienia chwyta je (prędkość względna ≈ 0); co podkrok część
//             pasma za styczną przechodzi do kręgu (`line.windAt`): krąg rośnie z DROGI taśmy (spirala: r = √(rc0² +
//             L·p/π)), trzpień z wózkiem jedzie w −x (styczna zostaje w biegu), ω = v / r maleje z promieniem; moment
//             napędu z bilansu momentu pędu: dL/dt = τ + ṁ·v·r − T·r
//   OGON      nóż odcina taśmę po `COIL_LEN` drogi od czoła kręgu (`model.js`, jeden obieg krzywki); ogon (kawałek od
//             noża do stycznej) dowija się z ODSKOKIEM (+Δv obwodowo w τ — odstęp od nowego czoła), naciąg = siła
//             rozpędzająca wolny ogon
//   HAMUJE    po ostatnim zwoju trzpień odsuwa się od biegu (nowe czoło mija krąg z luzem), ω → 0 S5 w `T.brake`
//   PODNOSI   głowica wyciąga trzpień z otworu kręgu (krąg stoi na talerzu wózka)
//   ZJAZD     wózek wiezie krąg (40 t) w −x do stojaka odbioru (S5 z masą), głowica wraca nad miejsce gotowości
//   ODKLADA   talerz opada — krąg siada na saniach odbioru (siodło pola), kaptur pola zamyka się nad nim
//   POWROT    wózek wraca pusty, talerz w górę, trzpień opada w otwór talerza → GOTOWA
// SANIE ODBIORU: postój w odbiorze (`T.pick`), wyjazd w +z przez bramę kręgów na krawędzi pokładu (konto
// `odebraneKregi`, pęd wyniesiony), powrót pustych.
// STYGNIĘCIE KRĘGU: zwoje w `coil.bins` przedziałach (numer zwoju); każdy traci ciepło brzegami (wierzch i spód kręgu),
// zwój zewnętrzny także licem zewnętrznym, wewnętrzny — otworem (widzi trzpień); sąsiednie zwoje wymieniają ciepło
// promieniowaniem przez przerwę pola (ε_eff = 1 / (2/ε − 1)) — zwoje wewnętrzne zostają gorętsze.
// BILANS [jedn.]: `zwoj` = kręgi na trzpieniach + ogony w drodze do nich, `kregi` = kręgi na wózkach i saniach,
// `odebraneKregi` — za bramą (konta w `LICZ` dzielenia; audyt `model.js`). Pęd: masa nawinięta wnosi pęd taśmy, który
// od razu przejmuje konstrukcja (styczna stoi); pęd kręgów, wózków i sań — konto konstrukcji, za bramą — wyniesiony.
import { UNITS_PER_TON } from '../wytop/komora.js';
import { LIN_STAN, METAL_FIZ, PASMO, PL, WND, WND_N, metalShare } from '../formowanie/linia.js';
import { DZIEL, S5, S5d, S5dd } from './geometria.js';
import {
  COIL_LEN, MANDREL_READY_X, RC0, S_TAN, ZWIJ, coilAngle, coilLenAt, coilRadius
} from './zwijanieGeom.js';

const UT = UNITS_PER_TON;
const TAU = Math.PI * 2;
const C = ZWIJ.coil;
const T = ZWIJ.T;
const KR_ = PASMO.Kr;
const TREF = PASMO.Tref;
const ENV4 = (PASMO.Tenv / TREF) ** 4;
const MS = METAL_FIZ[0];
const MC = METAL_FIZ[1];
const MA = METAL_FIZ[2];
// (bateria, etap 1) różnice glin − stal jako stałe modułu (bez odczytu pól zamrożonego wiersza w gorących funkcjach)
const A_ES = MA.es - MS.es; const A_CV1 = MA.cv - 1; const A_T0 = MA.T0 - MS.T0; const A_T1 = MA.T1 - MS.T1; const A_TSOL = MA.Tsol - MS.Tsol;

/** Stany zwijarki. */
export const ZW_ST = Object.freeze({ GOTOWA: 0, ZWIJA: 1, OGON: 2, HAMUJE: 3, PODNOSI: 4, ZJAZD: 5, ODKLADA: 6, POWROT: 7, OPUSZCZA: 8 });
export const ZW_ST_NAMES = Object.freeze(['gotowa', 'zwija', 'ogon', 'hamuje', 'podnosi', 'zjazd', 'odkłada', 'powrót', 'opuszcza']);
/** Rekord zwijarki (`view.zw`, krok `ZW_N`). */
export const ZW = Object.freeze({
  st: 0, t: 1, phi: 2, om: 3, al: 4, x: 5, vx: 6, ax: 7, hy: 8, vhy: 9, ahy: 10, cx: 11, cvx: 12, cax: 13, plate: 14,
  coil: 15, torque: 16, tens: 17, I: 18, Lang: 19, armed: 20, grabDv: 21, rollDv: 22, x0: 23, D: 24, Tph: 25,
  cx0: 26, cD: 27, tailU: 28, tailL: 29, tailS: 30, tailV: 31, tailV0: 32, tailT0: 33, tailT1: 34, tailCu: 35, tailXi: 36,
  tailTc: 37, tailDT: 38, tailLen0: 39, tailM0: 40, momK: 41, momIn: 42, power: 43, field: 44, passing: 45, hx0: 46, slip: 47,
  tailTs: 48, rollMax: 49, cycles: 50, omTarget: 51, tAdv: 52, phiOffLast: 53, vGrab: 54, vf: 55,
  // (runda 9, dopracowanie — wada C2) prędkość i przyspieszenie trzpienia w x na końcu ogona (początek odsunięcia)
  rv0: 56, ra0: 57
});
export const ZW_N = 58;
/** Stany kręgu. */
export const KR_ST = Object.freeze({ WOLNY: 0, TRZPIEN: 1, WOZEK: 2, SANIE: 3, WYJAZD: 4 });
export const KR_ST_NAMES = Object.freeze(['wolny', 'na trzpieniu', 'na wózku', 'na saniach', 'wyjazd']);
/** Rekord kręgu (`view.kr`, krok `KR_N`): położenie środka (x, z) i spodu (y), ruch, obrót, nawinięta długość, masa, kąt Θ,
 *  promień osi przy końcu, wzór (współrzędna masy końca, gęstość), metal, ξ, T świeżej taśmy, brzegi cięcia (czoło i
 *  koniec), kaptur pola, temperatury zwojów (`T0` + k). */
export const KR = Object.freeze({
  st: 0, zw: 1, x: 2, z: 3, y: 4, vx: 5, vz: 6, ax: 7, az: 8, phi: 9, om: 10, L: 11, units: 12, Th: 13, rc: 14,
  m0End: 15, dens: 16, cu: 17, xi: 18, Tin: 19, tHead: 20, dTHead: 21, tTail: 22, dTTail: 23, hood: 24, tSt: 25, flag: 26,
  id: 27, Tpick: 28, px: 29, pz: 30, done: 31, tBorn: 32, Tavg: 33, phiOff: 34, T0: 35
});
export const KR_N = 35 + C.bins;
export const KR_CAP = 6;
/** Sanie odbioru (`view.san`, krok `SAN_N`). */
export const SAN_ST = Object.freeze({ CZEKA: 0, TRZYMA: 1, WYJAZD: 2, POWROT: 3 });
export const SAN = Object.freeze({ st: 0, dz: 1, vz: 2, az: 3, t: 4, coil: 5, D: 6, pz: 7 });
export const SAN_N = 8;
/** Najdalsza droga sań (za bramą kręgów, pod dachem tunelu wyjazdu). */
export const SLED_OUT = 300;

/** Czasy przejazdu wózka Z1 / Z2 do stojaka (i z powrotem) [s]. */
export const CART_T = Object.freeze([3.0, 2.4]);

/** Promień zewnętrzny kręgu (oś + półgrubość) przy nawiniętym L. */
export function coilOuter(L) { return coilRadius(L) + C.t / 2; }

/**
 * Zwijarki. `acc` = { L (konta `LICZ`), PD (pęd), LICZ, PED }, `chwyt` — false: zwijarka nie chwyta czoła (A/B).
 */
export function createCoiler({ acc, chwyt = true }) {
  const { L, PD, LICZ, PED } = acc;
  const ZS = new Float64Array(2 * ZW_N);
  const KS = new Float64Array(KR_CAP * KR_N);
  const SS = new Float64Array(2 * SAN_N);
  const WO = new Float64Array(WND_N);
  // (bateria, etap 1) UDZIAŁ GLINU kręgów i ogonów zwijarek (osobne tablice: rekordy i hasz bez zmian — w haszu tylko ≠ 0)
  const KA = new Float64Array(KR_CAP);
  const ZA = new Float64Array(2);
  const KC = new Float64Array(2);           // skład ostatniego odebranego kręgu
  const KC2 = new Float64Array(2);
  const SUMS = new Float64Array(2);         // (K1) wynik `sums()` (bez alokacji: `sumsInto`)
  // [0] chwyt włączony, [1] numer kręgu, [2] kręgów zwiniętych, [3] ostatni krąg: masa [t], [4] długość, [5] Ø, [6] T przy
  // odbiorze, [7] czas zwijania [s], [8] zwojów, [9] chwila odbioru, [10] niepełnych
  const CF = Float64Array.of(chwyt ? 1 : 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, 0);
  let line = null;
  // WEJŚCIE KROKU i brudnopisy (liczby przez tablice typowane — wywołania z liczbami zmiennoprzecinkowymi w argumentach
  // i wynikach pakują je w V8 na stercie): IN = [h, czas, trasa, zwijarka celu, prędkość taśmy, czoło pasma na drodze]
  const IN = new Float64Array(8);
  const AV = new Float64Array(8);           // advance: dl, du, T, v, m0 końca, miedź, ξ, glin
  const SA = new Float64Array(4);           // s5: x0, D, t, T
  const SP = new Float64Array(2);           // spin: cel ω
  const IO = new Float64Array(2);           // inertia → [0]
  for (let k = 0; k < 2; k++) {
    const o = k * ZW_N;
    ZS[o + ZW.x] = MANDREL_READY_X; ZS[o + ZW.cx] = MANDREL_READY_X; ZS[o + ZW.coil] = -1;
    ZS[o + ZW.I] = 0.5 * C.mandrel * C.r0 * C.r0;
  }
  for (let k = 0; k < 2; k++) SS[k * SAN_N + SAN.coil] = -1;

  function freeCoil() { for (let c = 0; c < KR_CAP; c++) if (KS[c * KR_N + KR.st] === KR_ST.WOLNY) return c; return -1; }

  /** Moment bezwładności kręgu c (zwoje jako pierścienie o promieniu osi) [t·j²]. */
  function inertia(c) {
    const o = c * KR_N;
    const Th = KS[o + KR.Th];
    const u = KS[o + KR.units];
    IO[0] = 0;
    if (u <= 0) return;
    // masa rozłożona równo wzdłuż długości: I = ∫ ρ(λ)² dm = (m / L) ∫ ρ² dλ, dλ = ρ dΘ → (m / L) ∫ ρ³ dΘ
    const Lc = Math.max(1e-6, KS[o + KR.L]);
    const p = C.p;
    const r1 = RC0 + p * Th / TAU;
    const I3 = (r1 * r1 * r1 * r1 - RC0 * RC0 * RC0 * RC0) * TAU / (4 * p);
    IO[0] = (u / UT) / Lc * I3;
  }

  /** Dodanie masy du [jedn.] o temperaturze Tn do zwoju przy kącie Θ (mieszanie entalpii). */
  function addMass(c) {
    const du = AV[1];
    const Tn = AV[2];
    const Th = KS[c * KR_N + KR.Th] - 1e-9;
    if (du <= 0) return;
    const o = c * KR_N;
    let b = Math.floor(Th / TAU);
    b = b < 0 ? 0 : b >= C.bins ? C.bins - 1 : b;
    // masa przedziału z długości (przybliżenie: masa rozłożona równo)
    const Lb0 = coilLenAt(TAU * b);
    const Lb1 = Math.min(KS[o + KR.L], coilLenAt(TAU * (b + 1)));
    const lenB = Math.max(1e-6, Lb1 - Lb0);
    const dens = KS[o + KR.units] / Math.max(1e-6, KS[o + KR.L]);
    const mb = Math.max(0, lenB * dens - du);
    const Tb = KS[o + KR.T0 + b];
    KS[o + KR.T0 + b] = mb > 0 && Tb > 0 ? (Tb * mb + Tn * du) / (mb + du) : Tn;
  }

  /** Stygnięcie zwojów kręgu c przez h (promieniowanie: brzegi, lico zewnętrzne, otwór; wymiana między zwojami). */
  function coolCoil(c) {
    const h = IN[0];
    const o = c * KR_N;
    const Th = KS[o + KR.Th];
    const nb = Math.min(C.bins, Math.max(1, Math.ceil(Th / TAU - 1e-9)));
    const cu = KS[o + KR.cu];
    const e = MS.es + (MC.es - MS.es) * cu + A_ES * KA[c];
    const eEff = 1 / (2 / e - 1);
    const t = C.t;
    const H = C.y1 - C.y0;
    const eEdge = 2 / H;
    const eFace = 1 / t;
    // (bateria, etap 1) ÷ pojemność cieplna mieszanki (glin 0,49)
    const k = KR_ * h / (1 + A_CV1 * KA[c]);
    // strata (brzegi, lico zewnętrzne, otwór) i wymiana między sąsiednimi zwojami (lico w lico przez przerwę pola) — jawnie,
    // od wewnątrz (stała czasowa ≫ h); zwój b liczy wymianę z b − 1 z T⁴ sprzed jego zmiany
    let prevT4 = -1;
    for (let b = 0; b < nb; b++) {
      const Tb = KS[o + KR.T0 + b];
      const tr = Tb / TREF;
      const T4 = tr * tr * tr * tr;
      let dq = e * eEdge * (T4 - ENV4);
      if (b === nb - 1) dq += e * eFace * (T4 - ENV4);
      if (b === 0) dq += 0.25 * e * eFace * (T4 - ENV4);
      if (b > 0) dq += eEff * eFace * (T4 - prevT4);
      if (b < nb - 1) { const tn = KS[o + KR.T0 + b + 1] / TREF; dq += eEff * eFace * (T4 - tn * tn * tn * tn); }
      prevT4 = T4;
      KS[o + KR.T0 + b] = Tb - k * dq;
    }
    let s = 0; let m = 0;
    for (let b = 0; b < nb; b++) {
      const w = Math.max(0, Math.min(KS[o + KR.L], coilLenAt(TAU * (b + 1))) - coilLenAt(TAU * b));
      s += KS[o + KR.T0 + b] * w; m += w;
    }
    KS[o + KR.Tavg] = m > 0 ? s / m : 0;
  }

  /** Ruch S5: położenie x0 + D·S5(t / T) → [x, v, a] w `out` (od indeksu q). */
  function s5(o, q) {
    const x0 = SA[0]; const D = SA[1]; const t = SA[2]; const Tm = SA[3];
    const u = Tm > 0 ? t / Tm : 1;
    ZS[o + q] = x0 + D * S5(u);
    ZS[o + q + 1] = Tm > 0 ? D * S5d(u) / Tm : 0;
    ZS[o + q + 2] = Tm > 0 ? D * S5dd(u) / (Tm * Tm) : 0;
  }

  /**
   * (runda 9, dopracowanie — wada C2) Odsunięcie trzpienia w chwili t od końca ogona: pięciomian od (x0, v0, a0) do
   * (x0 − `ZWIJ.head.retract`, 0, 0) w `T.retract` → x, vₓ, aₓ rekordu (bez alokacji).
   */
  function retractAt(o, t) {
    const Tm = T.retract;
    const x0 = ZS[o + ZW.x0]; const v0 = ZS[o + ZW.rv0]; const a0 = ZS[o + ZW.ra0];
    const D = -ZWIJ.head.retract;
    const T2 = Tm * Tm; const T3 = T2 * Tm;
    const c3 = (20 * D - 12 * v0 * Tm - 3 * a0 * T2) / (2 * T3);
    const c4 = (-30 * D + 16 * v0 * Tm + 3 * a0 * T2) / (2 * T3 * Tm);
    const c5 = (12 * D - 6 * v0 * Tm - a0 * T2) / (2 * T3 * T2);
    const c2 = 0.5 * a0;
    ZS[o + ZW.x] = x0 + t * (v0 + t * (c2 + t * (c3 + t * (c4 + t * c5))));
    ZS[o + ZW.vx] = v0 + t * (2 * c2 + t * (3 * c3 + t * (4 * c4 + t * 5 * c5)));
    ZS[o + ZW.ax] = 2 * c2 + t * (6 * c3 + t * (12 * c4 + t * 20 * c5));
  }

  /** Serwo prędkości kątowej trzpienia do celu z ograniczonym przyspieszeniem i zrywem (ω ciągła, α ciągłe). */
  function spin(o) {
    const target = SP[0];
    const h = IN[0];
    const om = ZS[o + ZW.om];
    const AL = 9;                // rad/s² — trzpień z płaszczem pola (6 t) rozpędza się do 5,6 rad/s w ok. 0,9 s
    const J = 60;                // rad/s³
    // sprzężenie w przód: przyspieszenie celu (prędkość taśmy zmienia się z regulatorem linii) — chwyt bez poślizgu
    const ff = ZS[o + ZW.omTarget] !== 0 || target !== 0 ? (target - ZS[o + ZW.omTarget]) / h : 0;
    ZS[o + ZW.omTarget] = target;
    let want = (target - om) * 8 + (Math.abs(ff) < AL ? ff : 0);
    want = want > AL ? AL : want < -AL ? -AL : want;
    let al = ZS[o + ZW.al];
    const d = want - al;
    al += d > J * h ? J * h : d < -J * h ? -J * h : d;
    ZS[o + ZW.al] = al;
    ZS[o + ZW.om] = om + al * h;
    ZS[o + ZW.phi] += ZS[o + ZW.om] * h;
    // moment pędu pustego trzpienia (rozpędzanie przed chwytem, toczenie) — moment napędu z jego zmiany
    const I = 0.5 * C.mandrel * C.r0 * C.r0;
    const Lang = I * ZS[o + ZW.om];
    ZS[o + ZW.torque] = (Lang - ZS[o + ZW.Lang]) / h;
    ZS[o + ZW.momK] -= ZS[o + ZW.torque] * h;
    ZS[o + ZW.Lang] = Lang; ZS[o + ZW.I] = I;
    ZS[o + ZW.power] = ZS[o + ZW.torque] * ZS[o + ZW.om];
  }

  /** Zmiana stanu zwijarki k (czas fazy od zera). */
  function phase(k, st) { const o = k * ZW_N; ZS[o + ZW.st] = st; ZS[o + ZW.t] = 0; }

  // --- NAWIJANIE PASMA LINII (przed nożem w podkroku dzielenia) ---------------------------------------------------
  /**
   * `route` — trasa najstarszego pasma (1 — do zwijarek), `target` — zwijarka, do której idzie czoło. Chwyta czoło, gdy
   * dojdzie do stycznej, i nawija część za styczną. Zwraca jednostki nawinięte w tym podkroku.
   */
  function windLine() {
    const time = IN[1];
    const route = IN[2];
    const target = IN[3];
    if (!line || route !== 1 || target < 0) return 0;
    const o = target * ZW_N;
    const sT = S_TAN[target];
    const LS = line.view;
    const ring = LS.ring;
    if (ring[1] === 0) return 0;
    const SL = LS.slices;
    const o0 = line.sliceOffset(0);
    const xF = SL[o0 + PL.s];
    const uF = SL[o0 + PL.u];
    const st = ZS[o + ZW.st];
    if (st === ZW_ST.GOTOWA && xF >= sT && ZS[o + ZW.armed] > 0 && CF[0] > 0) {
      // CHWYT CZOŁA: pole szczeliny trzpienia zamyka się na czole (prędkość obwodowa trzpienia = prędkość taśmy)
      const c = freeCoil();
      if (c < 0) return 0;
      const q = c * KR_N;
      for (let j = 0; j < KR_N; j++) KS[q + j] = 0;
      KA[c] = 0;
      KS[q + KR.st] = KR_ST.TRZPIEN;
      KS[q + KR.zw] = target;
      KS[q + KR.id] = ++CF[1];
      KS[q + KR.x] = ZS[o + ZW.x];
      KS[q + KR.z] = ZWIJ.Z[target].zT;
      KS[q + KR.y] = C.y0;
      KS[q + KR.phi] = ZS[o + ZW.phi];
      KS[q + KR.om] = ZS[o + ZW.om];
      KS[q + KR.rc] = RC0;
      KS[q + KR.tBorn] = time;
      // brzeg czoła: cięty (nóż przy zmianie programu albo koniec poprzedniego kręgu) — żar z wieku
      const LSt = line.stan;
      KS[q + KR.tHead] = LSt[LIN_STAN.cutFront] > 0 ? LSt[LIN_STAN.cutT] : -1;
      KS[q + KR.dTHead] = LSt[LIN_STAN.cutFront] > 0 ? LSt[LIN_STAN.cutDT0] : 0;
      ZS[o + ZW.coil] = c;
      // (prędkość taśmy wygładzona — czoło skacze o kilka j./s z podkroku na podkrok)
      ZS[o + ZW.grabDv] = Math.abs(ZS[o + ZW.om] * RC0 - ZS[o + ZW.vGrab]);
      ZS[o + ZW.armed] = 0;
      // obraz: kąt kręgu liczony od fazy trzpienia w chwili chwytu (szczelina na stycznej — PLL serwa, reszta < 0,1 rad)
      KS[q + KR.phiOff] = ZS[o + ZW.phi];
      ZS[o + ZW.phiOffLast] = KS[q + KR.phiOff];
      phase(target, ZW_ST.ZWIJA);
    }
    if (ZS[o + ZW.st] !== ZW_ST.ZWIJA) return 0;
    line.windAt(sT, WO);
    const du = WO[WND.units];
    const dl = WO[WND.len];
    const c = ZS[o + ZW.coil];
    if (c < 0) return 0;
    const q = c * KR_N;
    if (KS[q + KR.units] === 0 && du > 0) { KS[q + KR.cu] = WO[WND.cu]; KA[c] = WO[WND.al]; KS[q + KR.xi] = WO[WND.xi]; KS[q + KR.dens] = du / Math.max(1e-6, dl); }
    // prędkość taśmy na stycznej do ω: wygładzona (τ 0,05 s) z drogi nawiniętej w podkroku — czoło przy końcu pasma skacze
    // o ±20 j./s z podkroku na podkrok; krąg o dziesiątkach ton tego nie przenosi (obrót obrazu i tak z kąta spirali)
    if (ZS[o + ZW.t] <= IN[0] * 1.5) ZS[o + ZW.vf] = ZS[o + ZW.vGrab] > 0 ? ZS[o + ZW.vGrab] : WO[WND.u];
    else if (dl > 0 && WO[WND.tail] === 0) ZS[o + ZW.vf] += (dl / IN[0] - ZS[o + ZW.vf]) * (1 - Math.exp(-IN[0] / 0.05));
    AV[0] = dl; AV[1] = du; AV[2] = WO[WND.T]; AV[3] = ZS[o + ZW.vf]; AV[4] = WO[WND.m0]; AV[5] = WO[WND.cu]; AV[6] = WO[WND.xi]; AV[7] = WO[WND.al];
    advance(target, c);
    L[LICZ.zwoj] += du;
    // pęd taśmy wchodzącej w krąg (+z na stycznej) przejmuje od razu konstrukcja
    const p = du / UT * WO[WND.u];
    PD[PED.wz] += p; PD[PED.kz] += p;
    ZS[o + ZW.tAdv] = time;
    if (WO[WND.tail] > 0) {
      // pasmo skończyło się na stycznej (dobieg w programie KRĘGI): krąg niepełny — dalej jak po ostatnim zwoju
      KS[q + KR.flag] = 1; CF[10]++;
      KS[q + KR.tTail] = -1;
      finishWinding(target);
    }
    return du;
  }

  /** Przyrost nawinięcia: długość dl, masa du (T, metal), ω z przyrostu kąta; moment z bilansu. */
  function advance(k, c) {
    const dl = AV[0]; const du = AV[1]; const Tn = AV[2]; const v = AV[3]; const m0End = AV[4]; const cu = AV[5]; const xi = AV[6]; const al = AV[7];
    const h = IN[0];
    const o = k * ZW_N;
    const q = c * KR_N;
    const L0 = KS[q + KR.L];
    const Th0 = KS[q + KR.Th];
    const L1 = L0 + Math.max(0, dl);
    const Th1 = coilAngle(L1);
    const rc = coilRadius(L1);
    const unitsPrev = KS[q + KR.units];
    KS[q + KR.L] = L1;
    KS[q + KR.Th] = Th1;
    KS[q + KR.rc] = rc;
    KS[q + KR.units] = unitsPrev + du;
    if (du > 0) {
      const w = unitsPrev / (unitsPrev + du);
      KS[q + KR.cu] = KS[q + KR.cu] * w + cu * (1 - w);
      if (al !== 0 || KA[c] !== 0) KA[c] = KA[c] * w + al * (1 - w);
      KS[q + KR.xi] = KS[q + KR.xi] * w + xi * (1 - w);
    }
    KS[q + KR.m0End] = m0End;
    KS[q + KR.Tin] = Tn > 0 ? Tn : KS[q + KR.Tin];
    if (du > 0) addMass(c);
    // OBRÓT: kąt trzpienia przyrasta o przyrost kąta spirali (brak poślizgu wzoru na styku taśma–krąg); prędkość kątowa
    // z prędkości taśmy na stycznej: ω = v / r (podkrok chwytu i ostatni podkrok ogona nawijają tylko część drogi v·h —
    // ω z przyrostu kąta miałaby wtedy skok). `slip` — |ω − ΔΘ/h|·r / v na pełnych podkrokach (zgodność obu miar)
    const dTh = Th1 - Th0;
    const omPrev = ZS[o + ZW.om];
    ZS[o + ZW.phi] += dTh;
    ZS[o + ZW.om] = v > 0 ? v / rc : dTh / h;
    ZS[o + ZW.al] = (ZS[o + ZW.om] - omPrev) / h;
    KS[q + KR.phi] = ZS[o + ZW.phi];
    KS[q + KR.om] = ZS[o + ZW.om];
    // trzpień i wózek: styczna w biegu (środek x = bieg − r)
    const x1 = ZWIJ.run - rc;
    const vx = (x1 - ZS[o + ZW.x]) / h;
    ZS[o + ZW.ax] = (vx - ZS[o + ZW.vx]) / h;
    ZS[o + ZW.vx] = vx;
    ZS[o + ZW.x] = x1;
    // (runda 9, dopracowanie — wada C2) stan ruchu trzpienia z ostatniego PEŁNEGO podkroku nawijania (ostatni podkrok ogona
    // nawija tylko część drogi v·h — jego różnica położeń nie jest prędkością trzpienia): początek odsunięcia
    if (dl >= 0.98 * v * h && v > 0) { ZS[o + ZW.rv0] = vx; ZS[o + ZW.ra0] = ZS[o + ZW.ax]; }
    ZS[o + ZW.cx] = x1; ZS[o + ZW.cvx] = vx; ZS[o + ZW.cax] = ZS[o + ZW.ax];
    KS[q + KR.x] = x1; KS[q + KR.vx] = vx; KS[q + KR.ax] = ZS[o + ZW.ax];
    // MOMENT PĘDU: L = I ω; dL/dt = τ_silnika + ṁ v r − T r (naciąg T, strumień momentu wchodzącej taśmy)
    inertia(c);
    const I = IO[0] + 0.5 * C.mandrel * C.r0 * C.r0;
    const Lang = I * ZS[o + ZW.om];
    const inflow = (du / UT) * v * rc / h - ZS[o + ZW.tens] * rc;
    ZS[o + ZW.torque] = (Lang - ZS[o + ZW.Lang]) / h - inflow;
    ZS[o + ZW.momK] -= ZS[o + ZW.torque] * h;
    ZS[o + ZW.momIn] += inflow * h;
    ZS[o + ZW.I] = I;
    ZS[o + ZW.Lang] = Lang;
    ZS[o + ZW.power] = ZS[o + ZW.torque] * ZS[o + ZW.om];
    ZS[o + ZW.slip] = v > 0 && dl >= 0.98 * v * h ? Math.abs(ZS[o + ZW.om] - dTh / h) * rc / v : 0;
  }

  /** Koniec zwijania (ostatni zwój): odsunięcie i hamowanie. */
  function finishWinding(k, frac = 1) {
    const time = IN[1];
    const o = k * ZW_N;
    ZS[o + ZW.x0] = ZS[o + ZW.x];
    const fr = frac < 0 ? 0 : frac > 1 ? 1 : frac;
    // (runda 9, dopracowanie — wada C2) odsunięcie startuje ze STANU trzpienia na końcu ogona (x, vₓ, aₓ — trzpień szedł
    // za rosnącym promieniem kręgu — `ZW.rv0`, `ZW.ra0` z ostatniego pełnego podkroku w `advance`), bez załamania prędkości
    ZS[o + ZW.tens] = 0;
    ZS[o + ZW.hx0] = ZS[o + ZW.om];        // ω na początku hamowania
    const c = ZS[o + ZW.coil];
    if (c >= 0) { KS[c * KR_N + KR.done] = time; CF[2]++; }
    phase(k, ZW_ST.HAMUJE);
    // koniec taśmy wypadł w środku podkroku (nawinięto ułamek `fr` drogi v·h): reszta podkroku to już odsunięcie
    if (fr < 1) {
      ZS[o + ZW.t] = (1 - fr) * IN[0];
      retractAt(o, ZS[o + ZW.t]);
      ZS[o + ZW.cx] = ZS[o + ZW.x]; ZS[o + ZW.cvx] = ZS[o + ZW.vx]; ZS[o + ZW.cax] = ZS[o + ZW.ax];
      if (c >= 0) { const q = c * KR_N; KS[q + KR.x] = ZS[o + ZW.x]; KS[q + KR.vx] = ZS[o + ZW.vx]; KS[q + KR.ax] = ZS[o + ZW.ax]; }
    }
  }

  /**
   * Ogon kręgu po cięciu nożem (`model.js` w programie KRĘGI): kawałek od noża do stycznej (`KAW` linii w `OUT`) przechodzi
   * do zwijarki k (konto `zwoj`), dowija się z odskokiem. `KAW` — indeksy rekordu kawałka.
   */
  function takeTail(k, OUT, KAW, vCut, time) {
    const o = k * ZW_N;
    const units = OUT[KAW.units];
    L[LICZ.zwoj] += units;
    ZS[o + ZW.tailU] = units;
    ZS[o + ZW.tailL] = OUT[KAW.len];
    ZS[o + ZW.tailLen0] = OUT[KAW.len];
    ZS[o + ZW.tailS] = OUT[KAW.xB];
    ZS[o + ZW.tailV0] = vCut;
    ZS[o + ZW.tailV] = vCut;
    ZS[o + ZW.tailT0] = OUT[KAW.T0];
    ZS[o + ZW.tailT1] = OUT[KAW.T3];
    ZS[o + ZW.tailTs] = 0.5 * (OUT[KAW.T0] + OUT[KAW.T3]);
    ZS[o + ZW.tailCu] = OUT[KAW.cu];
    ZA[k] = OUT[KAW.al];
    ZS[o + ZW.tailXi] = OUT[KAW.xi];
    ZS[o + ZW.tailM0] = OUT[KAW.m0F];
    ZS[o + ZW.tailTc] = time;
    ZS[o + ZW.tailDT] = Math.max(0, MS.Tsol + (MC.Tsol - MS.Tsol) * OUT[KAW.cu] + A_TSOL * OUT[KAW.al] - OUT[KAW.T3]);
    // pęd ogona (+x przy nożu) przejmuje konstrukcja (ogon prowadzi pole skrętarki — droga stała)
    const p = units / UT * vCut;
    PD[PED.wx] += p; PD[PED.kx] += p;
    if (ZS[o + ZW.st] === ZW_ST.ZWIJA) phase(k, ZW_ST.OGON);
  }

  // --- KROK (po ciałach dzielenia) ----------------------------------------------------------------------------------
  /**
   * `route`, `target` — jak w `windLine`; `vLine` — prędkość taśmy przy nożu (serwo trzpieni), `sFront` — czoło pasma
   * linii na drodze (toczenie: taśma przebiega obok zwijarki).
   */
  function step() {
    const h = IN[0]; const time = IN[1]; const route = IN[2]; const target = IN[3]; const vLine = IN[4]; const sFront = IN[5];
    for (let k = 0; k < 2; k++) {
      const o = k * ZW_N;
      ZS[o + ZW.t] += h;
      const t = ZS[o + ZW.t];
      const st = ZS[o + ZW.st];
      const c = ZS[o + ZW.coil];
      const q = c >= 0 ? c * KR_N : -1;
      // taśma przebiega obok trzpienia (do drugiej zwijarki): pasmo linii trasą zwijarek sięga dalej niż styczna k
      const passing = route === 1 && sFront > S_TAN[k] + 2 && target !== k;
      ZS[o + ZW.passing] = passing ? 1 : 0;
      ZS[o + ZW.field] = 0;
      if (st === ZW_ST.GOTOWA || st === ZW_ST.OPUSZCZA || st === ZW_ST.POWROT) {
        // serwo obrotu: prędkość obwodowa taśmy przy czekaniu na czoło i przy toczeniu, inaczej stoi
        let want = (ZS[o + ZW.armed] > 0 || passing) && vLine > 1 ? vLine / RC0 : 0;
        ZS[o + ZW.vGrab] = vLine;
        // PLL: szczelina trzpienia ma minąć styczną razem z czołem (faza sprzęgnięta z drogą czoła) — korekta prędkości
        // tylko daleko przed przyjazdem (> 1,2 s), potem sama prędkość obwodowa taśmy (chwyt bez poślizgu)
        if (ZS[o + ZW.armed] > 0 && st === ZW_ST.GOTOWA && vLine > 1 && route === 1 && target === k && sFront > -1e8) {
          const ta = (S_TAN[k] - sFront) / vLine;
          if (ta > 1.2) {
            const pp = ZS[o + ZW.phi] + want * ta;
            const e = pp - TAU * Math.round(pp / TAU);
            let dw = -e / (ta - 1.0);
            dw = dw > 2 ? 2 : dw < -2 ? -2 : dw;
            want += dw;
          }
        }
        SP[0] = want;
        spin(o);
        if (passing && st === ZW_ST.GOTOWA) { const dv = Math.abs(ZS[o + ZW.om] * RC0 - vLine) / Math.max(1, vLine); if (dv > ZS[o + ZW.rollMax] && t > 1.5) ZS[o + ZW.rollMax] = dv; }
        ZS[o + ZW.field] = ZS[o + ZW.armed] > 0 ? 0.6 : 0;
      }
      if (st === ZW_ST.ZWIJA) {
        ZS[o + ZW.tens] = ZWIJ.tension;
        ZS[o + ZW.field] = Math.max(0, 1 - KS[q + KR.L] / 300);   // palce pola prowadzą pierwszy zwój
      } else if (st === ZW_ST.OGON && ZS[o + ZW.tAdv] !== time) {
        // ODSKOK: obwodowo +Δv w τ (S5) — ogon odjeżdża od nowego czoła; naciąg = siła rozpędzająca wolny ogon
        const tp = time - ZS[o + ZW.tailTc];
        const u = Math.min(1, tp / T.kick);
        const v = ZS[o + ZW.tailV0] + T.kickDv * S5(u);
        const aT = T.kickDv * S5d(u) / T.kick;
        ZS[o + ZW.tailV] = v;
        ZS[o + ZW.tens] = ZS[o + ZW.tailU] / UT * aT;
        let dl = v * h;
        const Lr = ZS[o + ZW.tailL];
        let du;
        if (dl >= Lr - 1e-9) { dl = Lr; du = ZS[o + ZW.tailU]; } else du = Math.floor(ZS[o + ZW.tailU] * dl / Lr);
        // T w miejscu nawijania: węzły ogona (przód → tył) wzdłuż długości
        const f = 1 - (Lr - dl) / Math.max(1e-6, ZS[o + ZW.tailLen0]);
        const Tn = ZS[o + ZW.tailT0] + (ZS[o + ZW.tailT1] - ZS[o + ZW.tailT0]) * f;
        AV[0] = dl; AV[1] = du; AV[2] = Tn; AV[3] = v; AV[4] = KS[q + KR.m0End] + du; AV[5] = ZS[o + ZW.tailCu]; AV[6] = ZS[o + ZW.tailXi]; AV[7] = ZA[k];
        advance(k, c);
        ZS[o + ZW.tailU] -= du;
        ZS[o + ZW.tailL] = Lr - dl;
        ZS[o + ZW.tailS] += dl;
        // ogon w drodze stygnie jak taśma (oba lica)
        const kk = KR_ * (MS.es + (MC.es - MS.es) * ZS[o + ZW.tailCu] + A_ES * ZA[k]) * (2 / C.t) * h / (1 + A_CV1 * ZA[k]);
        { const tq = ZS[o + ZW.tailT0] / TREF; ZS[o + ZW.tailT0] -= kk * (tq * tq * tq * tq - ENV4); }
        { const tq = ZS[o + ZW.tailT1] / TREF; ZS[o + ZW.tailT1] -= kk * (tq * tq * tq * tq - ENV4); }
        if (ZS[o + ZW.tailL] <= 1e-6) {
          KS[q + KR.tTail] = ZS[o + ZW.tailTc];
          KS[q + KR.dTTail] = ZS[o + ZW.tailDT];
          finishWinding(k, v > 0 ? dl / (v * h) : 1);
        }
      } else if (st === ZW_ST.HAMUJE) {
        // HAMOWANIE ω → 0 (S5) i odsunięcie trzpienia od biegu (nowe czoło mija krąg z luzem)
        const u = Math.min(1, t / T.brake);
        const om0 = ZS[o + ZW.hx0];
        const omPrev = ZS[o + ZW.om];
        ZS[o + ZW.om] = om0 * (1 - S5(u));
        ZS[o + ZW.al] = -om0 * S5d(u) / T.brake;
        ZS[o + ZW.phi] += 0.5 * (omPrev + ZS[o + ZW.om]) * h;
        // odsunięcie: pięciomian od (x0, vₓ, aₓ) z końca ogona do (x0 − odsunięcie, 0, 0) w `T.retract`
        retractAt(o, Math.min(t, T.retract));
        ZS[o + ZW.cx] = ZS[o + ZW.x]; ZS[o + ZW.cvx] = ZS[o + ZW.vx]; ZS[o + ZW.cax] = ZS[o + ZW.ax];
        inertia(c);
    const I = IO[0] + 0.5 * C.mandrel * C.r0 * C.r0;
        const Lang = I * ZS[o + ZW.om];
        ZS[o + ZW.torque] = (Lang - ZS[o + ZW.Lang]) / h;
        ZS[o + ZW.momK] -= ZS[o + ZW.torque] * h;
        ZS[o + ZW.Lang] = Lang; ZS[o + ZW.I] = I;
        ZS[o + ZW.power] = ZS[o + ZW.torque] * ZS[o + ZW.om];
        if (u >= 1 && t >= T.retract) {
          ZS[o + ZW.om] = 0; ZS[o + ZW.al] = 0; ZS[o + ZW.torque] = 0; ZS[o + ZW.power] = 0;
          // krąg schodzi z napędu: jego obrót staje (moment pędu 0 — nic nie przechodzi do konstrukcji)
          ZS[o + ZW.Lang] = 0;
          ZS[o + ZW.vx] = 0; ZS[o + ZW.ax] = 0; ZS[o + ZW.cvx] = 0; ZS[o + ZW.cax] = 0;
          phase(k, ZW_ST.PODNOSI);
        }
      } else if (st === ZW_ST.PODNOSI) {
        SA[0] = 0; SA[1] = ZWIJ.head.lift; SA[2] = Math.min(t, T.lift); SA[3] = T.lift; s5(o, ZW.hy);
        if (t >= T.lift) {
          ZS[o + ZW.vhy] = 0; ZS[o + ZW.ahy] = 0;
          ZS[o + ZW.cx0] = ZS[o + ZW.cx]; ZS[o + ZW.cD] = ZWIJ.Z[k].xStand - ZS[o + ZW.cx];
          ZS[o + ZW.x0] = ZS[o + ZW.x];
          ZS[o + ZW.Lang] = 0; ZS[o + ZW.I] = 0.5 * C.mandrel * C.r0 * C.r0;
          if (q >= 0) KS[q + KR.st] = KR_ST.WOZEK;
          L[LICZ.zwoj] -= q >= 0 ? KS[q + KR.units] : 0;
          L[LICZ.kregi] += q >= 0 ? KS[q + KR.units] : 0;
          phase(k, ZW_ST.ZJAZD);
        }
      } else if (st === ZW_ST.ZJAZD) {
        // wózek z kręgiem do stojaka (S5 z masą), głowica (podniesiona) wraca nad miejsce gotowości
        SA[0] = ZS[o + ZW.cx0]; SA[1] = ZS[o + ZW.cD]; SA[2] = Math.min(t, CART_T[k]); SA[3] = CART_T[k]; s5(o, ZW.cx);
        SA[0] = ZS[o + ZW.x0]; SA[1] = MANDREL_READY_X - ZS[o + ZW.x0]; SA[2] = Math.min(t, T.slide); SA[3] = T.slide; s5(o, ZW.x);
        if (t >= CART_T[k] && SS[k * SAN_N + SAN.st] === SAN_ST.CZEKA) {
          ZS[o + ZW.cvx] = 0; ZS[o + ZW.cax] = 0; ZS[o + ZW.vx] = 0; ZS[o + ZW.ax] = 0;
          phase(k, ZW_ST.ODKLADA);
        } else if (t >= CART_T[k]) { ZS[o + ZW.cvx] = 0; ZS[o + ZW.cax] = 0; ZS[o + ZW.t] = CART_T[k]; }
      } else if (st === ZW_ST.ODKLADA) {
        const u = Math.min(1, t / T.plate);
        ZS[o + ZW.plate] = -10 * S5(u);
        if (u >= 1) {
          // krąg siada na saniach odbioru (siodło pola), kaptur pola zamyka się
          const s = k * SAN_N;
          SS[s + SAN.st] = SAN_ST.TRZYMA; SS[s + SAN.t] = 0; SS[s + SAN.coil] = c;
          if (q >= 0) { KS[q + KR.st] = KR_ST.SANIE; KS[q + KR.tSt] = time; KS[q + KR.vx] = 0; KS[q + KR.ax] = 0; }
          ZS[o + ZW.coil] = -1;
          ZS[o + ZW.cx0] = ZS[o + ZW.cx]; ZS[o + ZW.cD] = MANDREL_READY_X - ZS[o + ZW.cx];
          phase(k, ZW_ST.POWROT);
        }
      } else if (st === ZW_ST.POWROT) {
        SA[0] = ZS[o + ZW.cx0]; SA[1] = ZS[o + ZW.cD]; SA[2] = Math.min(t, CART_T[k]); SA[3] = CART_T[k]; s5(o, ZW.cx);
        const u = Math.max(0, Math.min(1, (t - CART_T[k]) / T.plate));
        ZS[o + ZW.plate] = -10 * (1 - S5(u));
        if (t >= CART_T[k] + T.plate) { ZS[o + ZW.cvx] = 0; ZS[o + ZW.cax] = 0; ZS[o + ZW.plate] = 0; phase(k, ZW_ST.OPUSZCZA); }
      } else if (st === ZW_ST.OPUSZCZA) {
        SA[0] = ZWIJ.head.lift; SA[1] = -ZWIJ.head.lift; SA[2] = Math.min(t, T.lift); SA[3] = T.lift; s5(o, ZW.hy);
        if (t >= T.lift) { ZS[o + ZW.hy] = 0; ZS[o + ZW.vhy] = 0; ZS[o + ZW.ahy] = 0; ZS[o + ZW.cycles]++; phase(k, ZW_ST.GOTOWA); }
      }
      // krąg na trzpieniu / wózku jedzie z nimi
      if (q >= 0 && (KS[q + KR.st] === KR_ST.TRZPIEN || KS[q + KR.st] === KR_ST.WOZEK)) {
        KS[q + KR.x] = ZS[o + ZW.cx]; KS[q + KR.vx] = ZS[o + ZW.cvx]; KS[q + KR.ax] = ZS[o + ZW.cax];
        KS[q + KR.phi] = ZS[o + ZW.phi]; KS[q + KR.om] = KS[q + KR.st] === KR_ST.TRZPIEN ? ZS[o + ZW.om] : 0;
      }
    }
    // --- SANIE ODBIORU ---
    for (let k = 0; k < 2; k++) {
      const s = k * SAN_N;
      SS[s + SAN.t] += h;
      const t = SS[s + SAN.t];
      const st = SS[s + SAN.st];
      const c = SS[s + SAN.coil];
      const q = c >= 0 ? c * KR_N : -1;
      if (st === SAN_ST.TRZYMA) {
        if (q >= 0) KS[q + KR.hood] = Math.min(1, t / T.hood);
        if (t >= T.hood + T.pick) {
          SS[s + SAN.st] = SAN_ST.WYJAZD; SS[s + SAN.t] = 0;
          SS[s + SAN.D] = ZWIJ.zEnd + SLED_OUT - ZWIJ.Z[k].zT;
          if (q >= 0) { KS[q + KR.st] = KR_ST.WYJAZD; KS[q + KR.Tpick] = KS[q + KR.Tavg]; }
        }
      } else if (st === SAN_ST.WYJAZD) {
        const Tm = T.sled;
        const u = Math.min(1, t / Tm);
        const D = SS[s + SAN.D];
        SS[s + SAN.dz] = D * S5(u); SS[s + SAN.vz] = D * S5d(u) / Tm; SS[s + SAN.az] = D * S5dd(u) / (Tm * Tm);
        if (u >= 1) {
          if (q >= 0) {
            // krąg za bramą: konto odebranych, pęd wyniesiony
            const u0 = KS[q + KR.units];
            L[LICZ.kregi] -= u0; L[LICZ.odebraneKregi] += u0;
            PD[PED.ox] += KS[q + KR.px]; PD[PED.oz] += KS[q + KR.pz];
            KC[0] = KS[q + KR.cu]; KC[1] = KA[c];
            CF[3] = u0 / UT; CF[4] = KS[q + KR.L]; CF[5] = 2 * coilOuter(KS[q + KR.L]); CF[6] = KS[q + KR.Tpick];
            CF[7] = KS[q + KR.done] - KS[q + KR.tBorn]; CF[8] = KS[q + KR.Th] / TAU; CF[9] = time;
            KS[q + KR.st] = KR_ST.WOLNY; KS[q + KR.px] = 0; KS[q + KR.pz] = 0;
          }
          SS[s + SAN.coil] = -1; SS[s + SAN.st] = SAN_ST.POWROT; SS[s + SAN.t] = 0;
        }
      } else if (st === SAN_ST.POWROT) {
        const Tm = T.sledBack;
        const u = Math.min(1, t / Tm);
        const D = ZWIJ.zEnd + SLED_OUT - ZWIJ.Z[k].zT;
        SS[s + SAN.dz] = D * (1 - S5(u)); SS[s + SAN.vz] = -D * S5d(u) / Tm; SS[s + SAN.az] = -D * S5dd(u) / (Tm * Tm);
        if (u >= 1) { SS[s + SAN.st] = SAN_ST.CZEKA; SS[s + SAN.dz] = 0; SS[s + SAN.vz] = 0; SS[s + SAN.az] = 0; }
      }
      if (q >= 0 && (KS[q + KR.st] === KR_ST.SANIE || KS[q + KR.st] === KR_ST.WYJAZD)) {
        KS[q + KR.x] = ZWIJ.Z[k].xStand;
        KS[q + KR.z] = ZWIJ.Z[k].zT + SS[s + SAN.dz]; KS[q + KR.vz] = SS[s + SAN.vz]; KS[q + KR.az] = SS[s + SAN.az];
      }
    }
    // --- STYGNIĘCIE KRĘGÓW, PĘD (kręgi, wózki, sanie → konstrukcja) ---
    for (let c = 0; c < KR_CAP; c++) {
      const q = c * KR_N;
      if (KS[q + KR.st] === KR_ST.WOLNY) continue;
      coolCoil(c);
      const m = KS[q + KR.units] / UT;
      const px = m * KS[q + KR.vx];
      const pz = m * KS[q + KR.vz];
      PD[PED.kx] -= px - KS[q + KR.px]; PD[PED.kz] -= pz - KS[q + KR.pz];
      KS[q + KR.px] = px; KS[q + KR.pz] = pz;
    }
    for (let k = 0; k < 2; k++) {
      const o = k * ZW_N;
      const px = ZWIJ.cartMass * ZS[o + ZW.cvx];
      PD[PED.kx] -= px - CART_P[k];
      CART_P[k] = px;
      const s = k * SAN_N;
      const pz = ZWIJ.sledMass * SS[s + SAN.vz];
      PD[PED.kz] -= pz - SS[s + SAN.pz];
      SS[s + SAN.pz] = pz;
    }
  }
  const CART_P = new Float64Array(2);

  /** Czas trwania fazy p zwijarki k [s] (bez alokacji). */
  function phaseT(k, p) {
    if (p === ZW_ST.HAMUJE) return T.brake;
    if (p === ZW_ST.PODNOSI || p === ZW_ST.OPUSZCZA) return T.lift;
    if (p === ZW_ST.ZJAZD) return CART_T[k];
    if (p === ZW_ST.ODKLADA) return T.plate;
    if (p === ZW_ST.POWROT) return CART_T[k] + T.plate;
    return 0;
  }

  /**
   * Czas do gotowości zwijarki k [s] (Infinity — zajęta zwijaniem): suma pozostałych faz (czasy stałe; ogon z długości).
   */
  function readyIn(k) {
    const o = k * ZW_N;
    const st = ZS[o + ZW.st];
    const t = ZS[o + ZW.t];
    const tail = ZS[o + ZW.tailL] / Math.max(1, ZS[o + ZW.tailV]);
    if (st === ZW_ST.GOTOWA) return 0;
    if (st === ZW_ST.ZWIJA) return Infinity;
    let r = st === ZW_ST.OGON ? tail : Math.max(0, phaseT(k, st) - t);
    for (let p = Math.max(st, ZW_ST.OGON) + 1; p <= ZW_ST.OPUSZCZA; p++) r += phaseT(k, p);
    return r;
  }

  return {
    bind(ln) { line = ln; },
    windLine, takeTail, step, readyIn,
    /** Wejście kroku (`model.js` wypełnia przed `windLine` / `step`): [h, czas, trasa, zwijarka celu, v taśmy, czoło]. */
    inp: IN,
    /** Uzbrojenie chwytu czoła na zwijarce k (czoło jedzie do niej) — trzpień rozpędza się do prędkości taśmy. */
    arm(k) { ZS[k * ZW_N + ZW.armed] = 1; },
    disarm(k) { ZS[k * ZW_N + ZW.armed] = 0; },
    /** Zwijarka k zwija (pasmo linii albo ogon). */
    busy(k) { const st = ZS[k * ZW_N + ZW.st]; return st === ZW_ST.ZWIJA || st === ZW_ST.OGON; },
    setGrab(on) { CF[0] = on ? 1 : 0; },
    /** Konta kontrolne (audyt `model.js`): masa na trzpieniach i w ogonach, na wózkach i saniach. */
    sums() { const o = this.sumsInto(SUMS); return { zw: o[0], kr: o[1] }; },
    /** (bateria K1) `sums()` bez alokacji: o[0] — trzpienie i ogony, o[1] — wózki i sanie. */
    sumsInto(o) {
      let zw = 0; let kr = 0;
      for (let c = 0; c < KR_CAP; c++) {
        const q = c * KR_N;
        const st = KS[q + KR.st];
        if (st === KR_ST.TRZPIEN) zw += KS[q + KR.units];
        else if (st !== KR_ST.WOLNY) kr += KS[q + KR.units];
      }
      for (let k = 0; k < 2; k++) zw += ZS[k * ZW_N + ZW.tailU];
      o[0] = zw; o[1] = kr;
      return o;
    },
    /** Pęd kręgów, wózków i sań (do audytu pędu). */
    momentum(out) {
      out[0] = 0; out[1] = 0;
      for (let c = 0; c < KR_CAP; c++) { const q = c * KR_N; if (KS[q + KR.st] !== KR_ST.WOLNY) { out[0] += KS[q + KR.px]; out[1] += KS[q + KR.pz]; } }
      for (let k = 0; k < 2; k++) { out[0] += CART_P[k]; out[1] += SS[k * SAN_N + SAN.pz]; }
      return out;
    },
    /** Wyrób: ostatni krąg odebrany. */
    product() {
      // (bateria, etap 1) `sklad` — skład i metal główny ostatniego odebranego kręgu (magazyn trzech metali — etap 7)
      metalShare(KC[0], KC[1], KC2);
      return { kregow: CF[2], niepelnych: CF[10], masaT: CF[3], dlugosc: CF[4], srednica: CF[5], Todbior: CF[6], zwijanieS: CF[7], zwojow: CF[8], czas: CF[9], sklad: { cu: KC[0], al: KC[1], metal: KC2[0], udzial: KC2[1] } };
    },
    hashInto(mix) {
      for (let i = 0; i < ZS.length; i++) mix(ZS[i]); for (let i = 0; i < KS.length; i++) mix(KS[i]); for (let i = 0; i < SS.length; i++) mix(SS[i]);
      // (bateria, etap 1) glin kręgów i ogonów — tylko ≠ 0 (stare wejście: ten sam hasz)
      for (let i = 0; i < KR_CAP; i++) if (KA[i] !== 0) mix(KA[i] + 1000 + i);
      for (let i = 0; i < 2; i++) if (ZA[i] !== 0) mix(ZA[i] + 2000 + i);
    },
    view: { zw: ZS, kr: KS, san: SS, cfg: CF, krAl: KA, zwAl: ZA }
  };
}

/** Długość kręgu (nóż: jeden obieg na krąg). */
export { COIL_LEN };
/** T̃ metalu (paleta żaru) z T [K] i udziału miedzi. */
export function heatT(Tk, cu, al = 0) {
  const T0 = MS.T0 + (MC.T0 - MS.T0) * cu + A_T0 * al;
  const T1 = MS.T1 + (MC.T1 - MS.T1) * cu + A_T1 * al;
  return (Tk - T0) / (T1 - T0);
}
void DZIEL;
