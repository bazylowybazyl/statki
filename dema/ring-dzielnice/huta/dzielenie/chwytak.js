// HUTA — element 4 (dzielenie), runda 9, poprawki: WÓZKI CHWYTU ARKUSZY (czysty JS, bez alokacji w kroku).
//
// SPEC § 12.1 A–B: „tniemy i »wyrzucamy« — robot / chwytaczka z polem siłowym łapie arkusze i układa”; pęd arkusza ma gdzieś
// iść, urządzenie ma masę, rozpędza się i hamuje w skończonym czasie. Każdy wózek (`WOZEK`, masa 2 t) jeździ po własnym
// torze wzdłuż x po stronie −z pasa:
//   POSTÓJ   na `park` (środek wózka), bez ruchu;
//   ROZPĘD   przed cięciem (z przewidywanej chwili cięcia — krzywka noża jest sprzęgnięta z drogą taśmy, więc chwila cięcia
//            jest znana z wyprzedzeniem) S-profil piątego stopnia od spoczynku do stanu (x arkusza + `off`, v arkusza, a = 0)
//            dokładnie w chwili chwytu; przy cięciu plan liczony od nowa z bieżącego stanu wózka do dokładnego celu;
//   NIESIE   od chwytu: pole wózka trzyma krawędź −z (prędkość względna 0 — wózek jedzie z prędkością arkusza); wózek
//            hamuje RAZEM z arkuszem (siła napędu = (m_ark + m_w) · a), unosi go i zaczyna przechył; w spoczynku oddaje
//            arkusz grzebieniowi (prędkość względna 0) — grzebień kończy przechył i marsz;
//   POWRÓT   S-profil do `park` (|v| ≤ `vRet`, |a| ≤ `aRet`);
//   STOP     przerwany rozpęd (kawałek okazał się odpadem / cięcia nie było): S-profil do spoczynku, potem POWRÓT.
// Pęd wózka (m · v) i jego zmiana idą na konto konstrukcji (reakcja napędu w torze) — model woła `momentum`.
import { WOZEK } from './geometria.js';
import { planQuintic } from './lot.js';

/** Rekord wózka (`view.woz`, krok `WZ_N`). */
export const WZ = Object.freeze({
  st: 0, x: 1, v: 2, a: 3, t0: 4, T: 5, c0: 6, c1: 7, c2: 8, c3: 9, c4: 10, c5: 11,
  // ciało niesione (−1 — brak), numer cięcia, na które wózek ruszył, chwila chwytu [s], pęd [t·j./s], siła pola wygładzona i
  // surowa [t·j./s²], cykle, |a| największe w rozpędzie / powrocie (raport)
  body: 12, seq: 13, tg: 14, px: 15, F: 16, Fr: 17, cycles: 18, aMax: 19, jam: 20,
  // chwila, dla której x, v, a są policzone (plan od nowa startuje z tego stanu i tej chwili — bez zgubienia podkroku)
  te: 21,
  // (runda 9, dopracowanie) RAMIĘ I SZCZĘKA: stan ramienia (`WZ_RAM`), wysunięcie e (0 schowane … 1 przy krawędzi) i
  // podniesienie szczęki l (0 opuszczona … 1 pod narożnikiem) — położenie, prędkość, przyspieszenie; plany pięciomianowe
  // (początek, czas, 6 współczynników) obu osi; cel krawędzi (z krawędzi −z, y spodu ciała); wyniki: przód ramienia z,
  // wierzch szczęki y [j.]
  ram: 24, e: 25, ev: 26, ea: 27, l: 28, lv: 29, la: 30,
  eT0: 31, eT: 32, ec0: 33, lT0: 39, lT: 40, lc0: 41,
  ze: 47, yb: 48, zf: 49, yj: 50, zfv: 51, zfa: 52, yjv: 53, yja: 54
});
export const WZ_N = 56;
/** (runda 9, dopracowanie) Stany ramienia chwytaka. */
export const WZ_RAM = Object.freeze({ SCHOWANE: 0, WYSUWA: 1, PODNOSI: 2, GOTOWE: 3, CHOWA: 4 });
export const WZ_RAM_NAMES = Object.freeze(['schowane', 'wysuwa', 'podnosi', 'gotowe', 'chowa']);
export const WZ_ST = Object.freeze({ POSTOJ: 0, ROZPED: 1, NIESIE: 2, POWROT: 3, STOP: 4 });
export const WZ_ST_NAMES = Object.freeze(['postój', 'rozpęd', 'niesie', 'powrót', 'stop']);
/** Stała czasowa wygładzenia jasności pola (siła → obraz) [s]: narastanie hamowania (rampa 0,25 s) daje zmianę jasności
 *  pasa najwyżej ok. 5 % szczytu na klatkę 1/30 s, bez błysku (pole cewek wózka narasta i zanika z bezwładnością — jak
 *  prąd w cewce o stałej L/R ok. 0,5 s); po oddaniu arkusza pas wygasa w miejscu oddania. */
export const WZ_TAU_F = 0.5;
/** Największe przyspieszenie rozpędu pustego wózka [j./s²] (plan poza tą granicą — wózek nie rusza, arkusz bez chwytu). */
export const WZ_A_ACC = 1200;

const CQ = new Float64Array(7);

/**
 * Współczynniki pięciomianu od (x0, v0, a0) do (x1, v1, 0) w czasie T → W[o + c0…c5].
 */
function quintic(W, o, x0, v0, a0, x1, v1, T) {
  const D = x1 - x0;
  const T2 = T * T;
  const T3 = T2 * T;
  W[o + WZ.c0] = x0; W[o + WZ.c1] = v0; W[o + WZ.c2] = 0.5 * a0;
  W[o + WZ.c3] = (20 * D - (8 * v1 + 12 * v0) * T - 3 * a0 * T2) / (2 * T3);
  W[o + WZ.c4] = (-30 * D + (14 * v1 + 16 * v0) * T + 3 * a0 * T2) / (2 * T3 * T);
  W[o + WZ.c5] = (12 * D - 6 * (v1 + v0) * T - a0 * T2) / (2 * T3 * T2);
  W[o + WZ.T] = T;
}
/** (runda 9, dopracowanie) Pięciomian osi ramienia (od (p0, v0, a0) do (p1, 0, 0) w czasie T) → W[o + c…c + 5], czas. */
function quinticAxis(W, o, c, tT, p0, v0, a0, p1, T) {
  const D = p1 - p0;
  const T2 = T * T;
  const T3 = T2 * T;
  W[o + c] = p0; W[o + c + 1] = v0; W[o + c + 2] = 0.5 * a0;
  W[o + c + 3] = (20 * D - 12 * v0 * T - 3 * a0 * T2) / (2 * T3);
  W[o + c + 4] = (-30 * D + 16 * v0 * T + 3 * a0 * T2) / (2 * T3 * T);
  W[o + c + 5] = (12 * D - 6 * v0 * T - a0 * T2) / (2 * T3 * T2);
  W[o + tT] = T;
}
/** Stan osi ramienia w chwili τ od początku planu (po końcu — stoi) → W[o + p], W[o + p + 1], W[o + p + 2]. */
function evalAxis(W, o, c, tT, p, tau) {
  const T = W[o + tT];
  const t = tau < 0 ? 0 : tau > T ? T : tau;
  const c1 = W[o + c + 1]; const c2 = W[o + c + 2]; const c3 = W[o + c + 3]; const c4 = W[o + c + 4]; const c5 = W[o + c + 5];
  W[o + p] = W[o + c] + t * (c1 + t * (c2 + t * (c3 + t * (c4 + t * c5))));
  W[o + p + 1] = tau >= T ? 0 : c1 + t * (2 * c2 + t * (3 * c3 + t * (4 * c4 + t * 5 * c5)));
  W[o + p + 2] = tau >= T ? 0 : 2 * c2 + t * (6 * c3 + t * (12 * c4 + t * 20 * c5));
}
/** S5 (0…1) bez alokacji. */
const s5 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (6 * u - 15) + 10));

/**
 * (runda 9, dopracowanie) BRYŁY CHWYTAKA k z rekordu (układ komory): korpus, słup, ramię, szczęka — [x0, x1, y0, y1, z0, z1]
 * do `out[0…23]` (4 prostopadłościany). Ten sam opis rysuje obraz (`chwytakTSL.js`) i sprawdza test nieprzenikania.
 * `out[24]` (jeśli jest) — ułamek kroku w sekundach: x wózka = x + v · out[24] (obraz między podkrokami). Bez alokacji
 * (liczby zmiennoprzecinkowe nie idą przez argumenty — V8 pakuje je na stercie).
 */
export function gripperBoxes(W, k, out) {
  const o = k * WZ_N;
  const xc = W[o + WZ.x] + (out.length > 24 ? W[o + WZ.v] * out[24] : 0);
  const z = WOZEK.z[k];
  const A = WOZEK.arm;
  const J = WOZEK.jaw;
  const ya0 = A.y[k];
  const zf = W[o + WZ.zf];
  const hl = 0.5 * WOZEK.len;
  out[0] = xc - hl; out[1] = xc + hl; out[2] = WOZEK.y0; out[3] = WOZEK.y1; out[4] = z - WOZEK.hw; out[5] = z + WOZEK.hw;
  out[6] = xc - WOZEK.mast.hx; out[7] = xc + WOZEK.mast.hx; out[8] = WOZEK.y1; out[9] = ya0; out[10] = z - WOZEK.hw; out[11] = z + WOZEK.hw;
  out[12] = xc - A.hx; out[13] = xc + A.hx; out[14] = ya0; out[15] = ya0 + A.t; out[16] = z - A.back; out[17] = zf;
  out[18] = xc - J.hx; out[19] = xc + J.hx; out[20] = ya0; out[21] = W[o + WZ.yj]; out[22] = zf - J.d; out[23] = zf;
  return out;
}

/** Stan pięciomianu w chwili τ (do T; dalej ruch jednostajny z prędkością końcową) → x, v, a rekordu. */
function evalPlan(W, o, tau) {
  const T = W[o + WZ.T];
  const t = tau < 0 ? 0 : tau > T ? T : tau;
  const c1 = W[o + WZ.c1]; const c2 = W[o + WZ.c2]; const c3 = W[o + WZ.c3]; const c4 = W[o + WZ.c4]; const c5 = W[o + WZ.c5];
  const x = W[o + WZ.c0] + t * (c1 + t * (c2 + t * (c3 + t * (c4 + t * c5))));
  const v = c1 + t * (2 * c2 + t * (3 * c3 + t * (4 * c4 + t * 5 * c5)));
  const a = 2 * c2 + t * (6 * c3 + t * (12 * c4 + t * 20 * c5));
  const over = tau > T ? tau - T : 0;
  W[o + WZ.x] = x + v * over; W[o + WZ.v] = v; W[o + WZ.a] = tau > T ? 0 : a;
  W[o + WZ.te] = W[o + WZ.t0] + tau;
}
/** Największe |a| i najmniejsze v pięciomianu (24 próbki) — sprawdzenie planu rozpędu (bez cofania, w granicy). */
function planOk(W, o, aLim) {
  const T = W[o + WZ.T];
  let am = 0;
  for (let i = 0; i <= 24; i++) {
    const t = T * i / 24;
    const v = W[o + WZ.c1] + t * (2 * W[o + WZ.c2] + t * (3 * W[o + WZ.c3] + t * (4 * W[o + WZ.c4] + t * 5 * W[o + WZ.c5])));
    const a = 2 * W[o + WZ.c2] + t * (6 * W[o + WZ.c3] + t * (12 * W[o + WZ.c4] + t * 20 * W[o + WZ.c5]));
    if (v < -1e-6) return -1;
    if (Math.abs(a) > am) am = Math.abs(a);
  }
  return am <= aLim ? am : -1;
}

/** (runda 9, dopracowanie) Przód schowanego ramienia toru k [z] i wierzch opuszczonej szczęki [y]. */
export const armRetZ = (k) => WOZEK.z[k] + WOZEK.arm.ret;
export const jawDropY = (k) => WOZEK.arm.y[k] + WOZEK.arm.t + WOZEK.jaw.drop;
/** Stała pościgu celu krawędzi przed chwytem [1/s] (krytycznie tłumiony: cel nominalny → krawędź ciała bez skoku). */
const ZE_OM = 10;
/** Szerokość gładkiego minimum wierzchu szczęki przy granicy (listwa, linie grzebienia) [j.]. */
const SMIN = 6;

export function createCarriages() {
  const N = WOZEK.n;
  const W = new Float64Array(N * WZ_N);
  for (let k = 0; k < N; k++) {
    const o = k * WZ_N; W[o + WZ.x] = WOZEK.park; W[o + WZ.body] = -1; W[o + WZ.seq] = -1;
    W[o + WZ.ze] = -100; W[o + WZ.yb] = -1064.5; W[o + WZ.zf] = armRetZ(k); W[o + WZ.yj] = jawDropY(k);
  }
  // (runda 9, dopracowanie) cel ramienia na podkrok: z krawędzi, y spodu, tryb (0 — nominalny / pościg, 1 — dokładnie z
  // ciałem trzymanym, 2 — stoi), prędkość celu z [j./s]
  const TG = new Float64Array(N * 4);
  const ZEV = new Float64Array(N);
  const ARM_T = new Float64Array(1);
  const NX = Int32Array.of(0);           // następny wózek w kolejce (na zmianę)
  // wejście wywołań (liczby zmiennoprzecinkowe przez tablicę — argumenty i wyniki zmiennoprzecinkowe V8 pakuje na stercie):
  // [0] czas, [1] za ile chwyt (od teraz) [s], [2] cel środka wózka x, [3] prędkość arkusza, [4] siła pola (carry), [5] krok h;
  // wyjście [0] — zmiana pędu wózków w `momentum`
  const IN = new Float64Array(8);
  const OUT = new Float64Array(2);

  /** (runda 9, dopracowanie) CHOWANIE ramienia z bieżącego stanu: opuszczenie szczęki i cofnięcie ramienia naraz. */
  function startRetract(o, time) {
    if (W[o + WZ.ram] === WZ_RAM.SCHOWANE || W[o + WZ.ram] === WZ_RAM.CHOWA) return;
    const P = WOZEK.plan;
    const k = o / WZ_N;
    // plany w jednostkach położenia (przód ramienia z, wierzch szczęki y) od stanu chwili oddania — ramię szło dotąd za
    // krawędzią (marsz grzebienia, uniesienie): położenie, prędkość i przyspieszenie przechodzą bez skoku
    quinticAxis(W, o, WZ.ec0, WZ.eT, W[o + WZ.zf], W[o + WZ.zfv], W[o + WZ.zfa], armRetZ(k), P.tRet);
    quinticAxis(W, o, WZ.lc0, WZ.lT, W[o + WZ.yj], W[o + WZ.yjv], W[o + WZ.yja], jawDropY(k), P.tDrop);
    // (plan od chwili, dla której policzono stan ramienia — oddanie przychodzi w podkroku przed krokiem ramienia)
    const t0 = ARM_T[0] > 0 && ARM_T[0] <= time ? ARM_T[0] : time;
    W[o + WZ.eT0] = t0; W[o + WZ.lT0] = t0;
    W[o + WZ.ram] = WZ_RAM.CHOWA;
  }

  /** Plan powrotu do postoju ze stanu wózka (v ≥ 0 — najpierw hamuje, potem wraca; pięciomian bez warunku „bez cofania”). */
  function planReturn(o, time) {
    startRetract(o, time);
    const x = W[o + WZ.x]; const v = W[o + WZ.v]; const a = W[o + WZ.a];
    if (v > 1e-6 || Math.abs(a) > 1e-6) {
      // STOP: do spoczynku na drodze v·T/2
      const T = Math.max(0.3, 1.875 * v / WOZEK.aRet);
      quintic(W, o, x, v, a, x + 0.5 * v * T, 0, T);
      W[o + WZ.st] = WZ_ST.STOP;
    } else {
      planQuintic(x, 0, 0, WOZEK.park, WOZEK.vRet, WOZEK.aRet, CQ);
      for (let i = 0; i < 6; i++) W[o + WZ.c0 + i] = CQ[i];
      W[o + WZ.T] = CQ[6];
      W[o + WZ.st] = WZ_ST.POWROT;
    }
    W[o + WZ.t0] = W[o + WZ.te];
  }

  return {
    W, N,
    /**
     * Rozpęd na najbliższe cięcie `seq`: jeśli żaden wózek nie jedzie jeszcze na to cięcie, a do chwytu zostało tyle czasu,
     * ile trwa S-profil od postoju (`tAhead` — od teraz do chwytu, `xt`, `vt` — cel środka wózka i prędkość arkusza),
     * rusza następny wózek w postoju (kolejno). Zwraca numer wózka albo −1.
     */
    IN, OUT,
    launch(seq) {
      const time = IN[0]; const tAhead = IN[1]; const xt = IN[2]; const vt = IN[3];
      for (let k = 0; k < N; k++) {
        const o = k * WZ_N;
        if (W[o + WZ.seq] !== seq || (W[o + WZ.st] !== WZ_ST.ROZPED && W[o + WZ.st] !== WZ_ST.NIESIE)) continue;
        // wózek już jedzie na to cięcie: plan od bieżącego stanu do celu z bieżącego przewidywania (taśma zwalnia /
        // przyspiesza — chwila cięcia się przesuwa); przyspieszenie ciągłe, plan bez cofania i w granicy — inaczej stary
        if (W[o + WZ.st] === WZ_ST.ROZPED && W[o + WZ.body] < 0 && tAhead > 0.15) {
          const tau = time - W[o + WZ.t0];
          if (tau < W[o + WZ.T]) {
            for (let q = 0; q < 6; q++) CQ[q] = W[o + WZ.c0 + q];
            CQ[6] = W[o + WZ.T];
            const T0 = W[o + WZ.t0];
            const te = W[o + WZ.te];
            quintic(W, o, W[o + WZ.x], W[o + WZ.v], W[o + WZ.a], xt, vt, tAhead + time - te);
            if (planOk(W, o, WZ_A_ACC) < 0) { for (let q = 0; q < 6; q++) W[o + WZ.c0 + q] = CQ[q]; W[o + WZ.T] = CQ[6]; W[o + WZ.t0] = T0; }
            else { W[o + WZ.t0] = te; W[o + WZ.tg] = time + tAhead; }
          }
        }
        return k;
      }
      // wózek w postoju — od następnego w kolejce
      let kk = -1;
      for (let j = 0; j < N; j++) { const k = (NX[0] + j) % N; if (W[k * WZ_N + WZ.st] === WZ_ST.POSTOJ) { kk = k; break; } }
      if (kk < 0) return -1;
      const o = kk * WZ_N;
      const need = 2 * (xt - W[o + WZ.x]) / Math.max(1, vt);
      if (tAhead > need + WOZEK.lead) return -1;          // jeszcze za wcześnie
      if (tAhead < 0.2) return -1;
      quintic(W, o, W[o + WZ.x], 0, 0, xt, vt, tAhead);
      const am = planOk(W, o, WZ_A_ACC);
      if (am < 0) { W[o + WZ.c0] = W[o + WZ.x]; for (let i = 1; i < 6; i++) W[o + WZ.c0 + i] = 0; return -1; }
      W[o + WZ.st] = WZ_ST.ROZPED; W[o + WZ.t0] = time; W[o + WZ.te] = time; W[o + WZ.seq] = seq; W[o + WZ.tg] = time + tAhead; W[o + WZ.body] = -1;
      if (am > W[o + WZ.aMax]) W[o + WZ.aMax] = am;
      NX[0] = (kk + 1) % N;
      return kk;
    },
    /**
     * Cięcie `seq` się stało: wózek jadący na nie dostaje plan od bieżącego stanu do dokładnego celu (chwyt za `tAhead`) i
     * ciało `body` (−1 — kawałek bez chwytu: odpad → wózek staje i wraca). Zwraca numer wózka albo −1.
     */
    bind(seq, body) {
      const time = IN[0]; const tAhead = IN[1]; const xt = IN[2]; const vt = IN[3];
      for (let k = 0; k < N; k++) {
        const o = k * WZ_N;
        if (W[o + WZ.st] !== WZ_ST.ROZPED || W[o + WZ.seq] !== seq) continue;
        if (body < 0) { planReturn(o, time); W[o + WZ.seq] = -1; return -1; }
        const te = W[o + WZ.te];
        quintic(W, o, W[o + WZ.x], W[o + WZ.v], W[o + WZ.a], xt, vt, Math.max(0.05, tAhead) + time - te);
        if (planOk(W, o, WZ_A_ACC * 1.25) < 0) { planReturn(o, te); W[o + WZ.seq] = -1; return -1; }
        W[o + WZ.t0] = te; W[o + WZ.tg] = time + tAhead; W[o + WZ.body] = body;
        return k;
      }
      return -1;
    },
    /** Wózki jadące na cięcie, które się nie stało (krzywka stanęła, pasmo się skończyło): stop i powrót. */
    abandon(seqDone) {
      const time = IN[0];
      for (let k = 0; k < N; k++) {
        const o = k * WZ_N;
        if (W[o + WZ.st] === WZ_ST.ROZPED && W[o + WZ.body] < 0 && W[o + WZ.seq] <= seqDone) { planReturn(o, time); W[o + WZ.seq] = -1; }
      }
    },
    /**
     * Krok wózków bez ciała (rozpęd, powrót, stop); niesiony wózek ustawia model (`carry`). `time` — czas modelu.
     */
    step() {
      const time = IN[0];
      for (let k = 0; k < N; k++) {
        const o = k * WZ_N;
        const st = W[o + WZ.st];
        if (st === WZ_ST.POSTOJ || st === WZ_ST.NIESIE) continue;
        const tau = time - W[o + WZ.t0];
        evalPlan(W, o, tau);
        if (st === WZ_ST.ROZPED) {
          // rozpęd bez chwytu (cięcie nie przyszło na czas) — po chwili przewidzianego chwytu stop i powrót
          if (W[o + WZ.body] < 0 && time > W[o + WZ.tg] + 0.05) { planReturn(o, time); W[o + WZ.seq] = -1; }
          // (po końcu planu wózek jedzie obok arkusza z jego prędkością — NIESIE ustawia model w chwili chwytu)
        } else if (st === WZ_ST.STOP && tau >= W[o + WZ.T]) {
          W[o + WZ.v] = 0; W[o + WZ.a] = 0; planReturn(o, time);
        } else if (st === WZ_ST.POWROT) {
          const a = Math.abs(W[o + WZ.a]);
          if (a > W[o + WZ.aMax]) W[o + WZ.aMax] = a;
          if (tau >= W[o + WZ.T]) { W[o + WZ.st] = WZ_ST.POSTOJ; W[o + WZ.x] = WOZEK.park; W[o + WZ.v] = 0; W[o + WZ.a] = 0; W[o + WZ.cycles]++; }
        }
      }
    },
    /** Wózek k niesie ciało: położenie i ruch z ciała (środek = tył + `off`), surowa siła pola na arkuszu. */
    carry(k) {
      const o = k * WZ_N;
      W[o + WZ.x] = IN[2] + WOZEK.off; W[o + WZ.v] = IN[3]; W[o + WZ.a] = IN[1]; W[o + WZ.Fr] = IN[4]; W[o + WZ.te] = IN[0];
    },
    /** Oddanie arkusza grzebieniowi (spoczynek w x): powrót. */
    release(k) {
      const time = IN[0];
      const o = k * WZ_N;
      W[o + WZ.body] = -1; W[o + WZ.seq] = -1; W[o + WZ.Fr] = 0; W[o + WZ.v] = 0; W[o + WZ.a] = 0; W[o + WZ.te] = time;
      W[o + WZ.st] = WZ_ST.NIESIE;
      planReturn(o, time);
    },
    /** Siła pola wygładzona (obraz — bez skoków), pęd wózka → zmiana do konta konstrukcji (zwraca Δp_x). */
    momentum() {
      const kf = 1 - Math.exp(-IN[5] / WZ_TAU_F);
      let dp = 0;
      for (let k = 0; k < N; k++) {
        const o = k * WZ_N;
        if (W[o + WZ.st] !== WZ_ST.NIESIE) W[o + WZ.Fr] = 0;
        W[o + WZ.F] += (W[o + WZ.Fr] - W[o + WZ.F]) * kf;
        const p = WOZEK.mass * W[o + WZ.v];
        dp += p - W[o + WZ.px];
        W[o + WZ.px] = p;
      }
      OUT[0] = dp;
    },
    /** (runda 9, dopracowanie) Cel ramienia wózka k na ten podkrok: krawędź −z (z), spód ciała (y), tryb (0 — pościg,
     *  1 — dokładnie z ciałem trzymanym, 2 — stoi). */
    target(k, ze, yb, mode) { const q = k * 4; TG[q] = ze; TG[q + 1] = yb; TG[q + 2] = mode; },
    /**
     * (runda 9, dopracowanie) RAMIĘ I SZCZĘKA wszystkich wózków po ruchu ciał w podkroku (`IN[0]` — czas, `IN[5]` — krok):
     * stany i plany pięciomianowe (chwile faz z modelu: przewidywana chwila chwytu `tg`, chwyt, oddanie), cel krawędzi,
     * przód ramienia z i wierzch szczęki y. Bez alokacji.
     */
    arm() {
      const time = IN[0];
      const h = IN[5];
      const P = WOZEK.plan;
      const J = WOZEK.jaw;
      const RC = WOZEK.railClr;
      for (let k = 0; k < N; k++) {
        const o = k * WZ_N;
        const st = W[o + WZ.st];
        // cel krawędzi: z ciałem trzymanym dokładnie; przed chwytem pościg krytycznie tłumiony (krawędź ciała po cięciu
        // różni się od nominalnej o ułamek szerokości taśmy); po oddaniu — stoi
        const q = k * 4;
        const mode = TG[q + 2];
        if (mode === 1) {
          ZEV[k] = h > 0 ? (TG[q] - W[o + WZ.ze]) / h : 0;
          W[o + WZ.ze] = TG[q]; W[o + WZ.yb] = TG[q + 1];
        } else if (mode === 0 && W[o + WZ.ram] === WZ_RAM.SCHOWANE) {
          // ramię schowane (e = 0 — położenie nie zależy od celu): cel przejmowany od razu
          W[o + WZ.ze] = TG[q]; W[o + WZ.yb] = TG[q + 1]; ZEV[k] = 0;
        } else if (mode === 0) {
          const ac = ZE_OM * ZE_OM * (TG[q] - W[o + WZ.ze]) - 2 * ZE_OM * ZEV[k];
          ZEV[k] += ac * h;
          W[o + WZ.ze] += ZEV[k] * h;
          W[o + WZ.yb] += (TG[q + 1] - W[o + WZ.yb]) * (1 - Math.exp(-ZE_OM * h));
        } else ZEV[k] = 0;
        // automat ramienia
        let ram = W[o + WZ.ram];
        if (ram === WZ_RAM.SCHOWANE && ((st === WZ_ST.ROZPED && W[o + WZ.tg] - time <= P.lead) || st === WZ_ST.NIESIE)) {
          quinticAxis(W, o, WZ.ec0, WZ.eT, W[o + WZ.e], W[o + WZ.ev], W[o + WZ.ea], 1, P.tExt);
          W[o + WZ.eT0] = time;
          ram = W[o + WZ.ram] = WZ_RAM.WYSUWA;
        }
        if (ram === WZ_RAM.WYSUWA) {
          evalAxis(W, o, WZ.ec0, WZ.eT, WZ.e, time - W[o + WZ.eT0]);
          if (time - W[o + WZ.eT0] >= W[o + WZ.eT]) {
            quinticAxis(W, o, WZ.lc0, WZ.lT, W[o + WZ.l], W[o + WZ.lv], W[o + WZ.la], 1, P.tLift);
            W[o + WZ.lT0] = time;
            ram = W[o + WZ.ram] = WZ_RAM.PODNOSI;
          }
        } else if (ram === WZ_RAM.PODNOSI) {
          evalAxis(W, o, WZ.lc0, WZ.lT, WZ.l, time - W[o + WZ.lT0]);
          if (time - W[o + WZ.lT0] >= W[o + WZ.lT]) ram = W[o + WZ.ram] = WZ_RAM.GOTOWE;
        } else if (ram === WZ_RAM.CHOWA) {
          // plany w jednostkach położenia (przód ramienia, wierzch szczęki) — wynik wprost, bez celu krawędzi
          evalAxis(W, o, WZ.ec0, WZ.eT, WZ.e, time - W[o + WZ.eT0]);
          evalAxis(W, o, WZ.lc0, WZ.lT, WZ.l, time - W[o + WZ.lT0]);
          const zf = W[o + WZ.e];
          const yj = W[o + WZ.l];
          if (h > 0) {
            const zv = (zf - W[o + WZ.zf]) / h;
            const yv = (yj - W[o + WZ.yj]) / h;
            W[o + WZ.zfa] = (zv - W[o + WZ.zfv]) / h; W[o + WZ.yja] = (yv - W[o + WZ.yjv]) / h;
            W[o + WZ.zfv] = zv; W[o + WZ.yjv] = yv;
          }
          W[o + WZ.zf] = zf; W[o + WZ.yj] = yj;
          if (time - W[o + WZ.eT0] >= W[o + WZ.eT] && time - W[o + WZ.lT0] >= W[o + WZ.lT]) {
            W[o + WZ.e] = 0; W[o + WZ.l] = 0; W[o + WZ.ev] = 0; W[o + WZ.lv] = 0; W[o + WZ.ea] = 0; W[o + WZ.la] = 0;
            W[o + WZ.ram] = WZ_RAM.SCHOWANE;
          }
          continue;
        }
        // położenia: przód ramienia (od schowanego do krawędzi − szczelina pola), wierzch szczęki (od opuszczonej pod
        // narożnik − szczelina); przy listwie wyrzutu −z szczęka nie wychodzi nad spód jej obudowy
        const zr = armRetZ(k);
        const zx = W[o + WZ.ze] - J.gapZ;
        const zf = zr + W[o + WZ.e] * (zx - zr);
        const yd = jawDropY(k);
        const yu = W[o + WZ.yb] - J.gapY;
        const xc = W[o + WZ.x];
        // (granica przy listwie wyrzutu przechodzi w granicę pod liniami grzebienia łagodnie po drodze wózka — szczęka
        // podnosi się pod narożnik z ograniczoną prędkością, gdy wózek minie listwę)
        const cap = RC.capY + (J.yMax - RC.capY) * s5((xc - RC.x0) / (RC.x1 - RC.x0));
        // gładkie minimum (C1, szerokość `SMIN` j.) — szczęka dochodzi do granicy bez skoku prędkości
        const ya = yd + W[o + WZ.l] * (yu - yd);
        const dd = SMIN - Math.abs(ya - cap);
        let yj = (ya < cap ? ya : cap) - (dd > 0 ? dd * dd / (4 * SMIN) : 0);
        if (yj < yd) yj = yd;
        if (h > 0) {
          const zv = (zf - W[o + WZ.zf]) / h;
          const yv = (yj - W[o + WZ.yj]) / h;
          W[o + WZ.zfa] = (zv - W[o + WZ.zfv]) / h; W[o + WZ.yja] = (yv - W[o + WZ.yjv]) / h;
          W[o + WZ.zfv] = zv; W[o + WZ.yjv] = yv;
        }
        W[o + WZ.zf] = zf; W[o + WZ.yj] = yj;
      }
      ARM_T[0] = time;
    },
    /** Liczba wózków w postoju. */
    idle() { let n = 0; for (let k = 0; k < N; k++) if (W[k * WZ_N + WZ.st] === WZ_ST.POSTOJ) n++; return n; },
    /** Pęd wózków (Σ m v). */
    pSum() { let s = 0; for (let k = 0; k < N; k++) s += W[k * WZ_N + WZ.px]; return s; }
    /** (carry: x tyłu, v, a do IN[2], IN[3], IN[1]) */
  };
}
