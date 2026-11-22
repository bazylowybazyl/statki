// HUTA — KOMPLEKS, ETAP 5: SMUGA DYMU — kłęby gazu nad wylotami kominów (czysty JS, bez three i DOM; obraz:
// `smugaTSL.js`, testy: tests/hutaKompleks.test.mjs „kompleks/smuga”).
//
// Smuga to ciąg KŁĘBÓW (Lagrange): wylot komina co 1 / `rate` s oddaje kłąb z masą gazu wypuszczonego w tym czasie
// (`komin.js` — emisja kroku; bez gazu kłęby nie powstają). Kłąb zachowuje się jak gorący gaz w słabym stałym ciągu:
//   • WYPŁYW z prędkością wylotu (pionowo) — prędkość względem otoczenia maleje, gdy kłąb wciąga powietrze;
//   • WCIĄGANIE powietrza: dr/dt = α · |v − ciąg| + β (turbulencja otoczenia) — kłąb rośnie, objętość × q = (r1 / r)³;
//     pęd względny i nadwyżka temperatury dzielą się przez q (masa wciągniętego powietrza ma prędkość ciągu i T otoczenia);
//   • UNOSZENIE: a_y = g · θ / T_otoczenia (θ — nadwyżka temperatury); STYGNIĘCIE także przez promieniowanie (τ);
//   • ZNOSZENIE stałym ciągiem `WIATR` (od zakładu) i turbulencja kłębu (proces Ornsteina-Uhlenbecka, bez zapętlenia);
//   • RZEDNIĘCIE: grubość optyczna w środku τ = κ · m_opt / r² maleje, gdy kłąb rośnie; kłąb znika poniżej progu.
// PYŁ (komin stacji dmuchawy rudy): ten sam kłąb, prawie bez nadwyżki temperatury, z powolnym opadaniem.
// Barwa (w obrazie): dym procesu (`gasSmoke` metalu) i opary (`gasFume`) w udziale `dym` rekordów gazu — ten sam gaz co
// w komorze, ostudzony i rzadszy; żar tylko u wylotu, gdy gaz procesu ma > `glowT0` K (najgorętsze wyrzuty).
// Losowość: ziarno z generatora podanego z zewnątrz (`fxRandom` warstwy efektów albo ziarno testu) dla własnego strumienia
// mulberry32 w tablicy typowanej (krok bez liczb pakowanych na stercie), bez Math.random. Krok bez alokacji.
import { WIATR } from './komin.js';

/**
 * PARAMETRY:
 *   cap        kłębów razem (wszystkie wyloty)
 *   rate       kłębów na sekundę na wylot (przy emisji > 0)
 *   alpha, beta    wciąganie: współczynnik i turbulencja otoczenia [j./s]
 *   g, Tamb    unoszenie [j./s² przy θ = T_otoczenia], otoczenie [K]
 *   tauRad     stygnięcie przez promieniowanie [s]
 *   turbS, turbTau   turbulencja kłębu: odchylenie prędkości [j./s], czas korelacji [s]
 *   kGas, kDust     grubość optyczna: κ [j.² / t optycznej masy]; masa optyczna gazu = m · (dym + oparK · (1 − dym))
 *   oparK      udział oparów w masie optycznej (opary są rzadsze niż dym)
 *   tauMin, life   próg znikania i najdłuższe życie [s]
 *   dustSettle opadanie pyłu [j./s]
 *   dustTau, dustLife   (etap 7) pył wypada z kłębu (masa optyczna maleje e^(−t / dustTau)) i żyje najwyżej `dustLife` s —
 *              ciężkie drobiny cyklonu nie wiszą nad pirsem po zatrzymaniu ssawy (dawniej do `life` = 32 s)
 *   glowT0, glowT1   żar u wylotu: od / pełny przy temperaturze gazu procesu [K] (punkt Drapera ok. 800 K)
 */
export const SMUGA = Object.freeze({
  cap: 768, rate: 7, alpha: 0.14, beta: 7, g: 30, Tamb: 290, tauRad: 40,
  turbS: 14, turbTau: 3.5, kGas: 30000, kDust: 90000, oparK: 0.35, tauMin: 0.004, life: 32,
  dustSettle: 6, dustTau: 3, dustLife: 8, glowT0: 800, glowT1: 1000
});

/** Rekord kłębu (Float64, `PUFF_N` słów). */
export const PUFF = Object.freeze({
  x: 0, y: 1, z: 2, px: 3, py: 4, pz: 5, vx: 6, vy: 7, vz: 8, r: 9, m: 10, th: 11, th0: 12, ux: 13, uy: 14, uz: 15,
  age: 16, alive: 17, kind: 18, seed: 19, rot: 20, rotW: 21, glow: 22, dym: 23, em: 24, tau: 25
});
export const PUFF_N = 26;

/**
 * @param {object} o
 * @param {Array<{x:number,y:number,z:number,r:number,kind:number}>} o.emitters  wyloty: środek wylotu (układ kompleksu,
 *        y K-7), promień, rodzaj (0 gaz procesu, 1 pył)
 * @param {{ next(): number }} o.rng  generator 0…1
 */
export function createPlume({ emitters, rng, cap = SMUGA.cap }) {
  const S = SMUGA;
  const P = new Float64Array(cap * PUFF_N);
  const NE = emitters.length;
  const E = new Float64Array(NE * 8);       // 0 masa w kolejce [t], 1 czas od ostatniego kłębu [s], 2 Σ v·m, 3 Σ T·m, 4 Σ dym·m, 5 rodzi
  const st = { alive: 0, spawned: 0, head: 0 };
  const wx = WIATR.dx * WIATR.v;
  const wz = WIATR.dz * WIATR.v;
  // turbulencja: własny strumień mulberry32 z ziarnem z generatora `rng` (krok bez wywołań zwracających liczby
  // zmiennoprzecinkowe — V8 pakowałby je na stercie), trzy wartości ≈ N(0, 1) naraz do `G`
  const RS = new Int32Array(1);
  RS[0] = Math.floor(rng.next() * 4294967296) | 0;
  const G = new Float64Array(8);
  /** Siedem wartości równomiernych 0…1 do G[0…6] (narodziny kłębu). */
  function uni7() {
    for (let j = 0; j < 7; j++) {
      const s = (RS[0] = (RS[0] + 0x6D2B79F5) | 0);
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      G[j] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
  }
  function gauss3() {
    for (let j = 0; j < 3; j++) {
      let acc = 0;
      for (let k = 0; k < 3; k++) {
        const s = (RS[0] = (RS[0] + 0x6D2B79F5) | 0);
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        acc += ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      }
      G[j] = (acc - 1.5) * 2;
    }
  }

  /**
   * Wejście wylotu w kroku przez `inp` (tablica — bez liczb zmiennoprzecinkowych w argumentach): [0] masa gazu [t]
   * wypuszczona w kroku, [1] prędkość wylotu [j./s], [2] temperatura gazu procesu [K], [3] udział dymu; `feed(e)`.
   * Kłąb rodzi się co 1 / `rate` s z masą zebraną od poprzedniego (bez masy — nic).
   */
  const inp = new Float64Array(4);
  function feed(e) {
    const o = e * 8;
    const mass = inp[0];
    if (mass > 0) { E[o] += mass; E[o + 2] += inp[1] * mass; E[o + 3] += inp[2] * mass; E[o + 4] += inp[3] * mass; }
  }

  function spawn(e, h) {
    const o = e * 8;
    const m = E[o];
    const v = E[o + 2] / m;
    const T = E[o + 3] / m;
    const dym = E[o + 4] / m;
    E[o] = 0; E[o + 2] = 0; E[o + 3] = 0; E[o + 4] = 0;
    // wolny rekord (pierścień: najstarszy martwy albo nadpisanie najstarszego)
    let i = -1;
    for (let k = 0; k < cap; k++) {
      const j = (st.head + k) % cap;
      if (P[j * PUFF_N + PUFF.alive] === 0) { i = j; break; }
    }
    if (i < 0) i = st.head;
    st.head = (i + 1) % cap;
    const q = i * PUFF_N;
    const em = emitters[e];
    uni7();
    const a = G[0] * 6.2831853;
    const rr = Math.sqrt(G[1]) * em.r * 0.3;
    const lift = G[2] * v * h;
    P[q + PUFF.x] = em.x + Math.cos(a) * rr; P[q + PUFF.y] = em.y + lift; P[q + PUFF.z] = em.z + Math.sin(a) * rr;
    P[q + PUFF.px] = P[q + PUFF.x]; P[q + PUFF.py] = P[q + PUFF.y]; P[q + PUFF.pz] = P[q + PUFF.z];
    // wypływ pionowo z prędkością wylotu; ciąg działa na kłąb przez wciąganie (wylot jest w ciągu)
    P[q + PUFF.vx] = wx * 0.25; P[q + PUFF.vy] = v; P[q + PUFF.vz] = wz * 0.25;
    P[q + PUFF.r] = em.r;
    const dust = em.kind === 1;
    P[q + PUFF.m] = dust ? m * S.kDust : m * (dym + S.oparK * (1 - dym)) * S.kGas;
    const th = Math.max(0, T - S.Tamb);
    P[q + PUFF.th] = th; P[q + PUFF.th0] = th;
    P[q + PUFF.ux] = 0; P[q + PUFF.uy] = 0; P[q + PUFF.uz] = 0;
    P[q + PUFF.age] = 0; P[q + PUFF.alive] = 1; P[q + PUFF.kind] = em.kind;
    P[q + PUFF.seed] = G[3]; P[q + PUFF.rot] = G[4] * 6.2831853; P[q + PUFF.rotW] = (G[5] - 0.5) * 0.5;
    let g = (T - S.glowT0) / (S.glowT1 - S.glowT0);
    g = dust ? 0 : g <= 0 ? 0 : g >= 1 ? 1 : g;
    P[q + PUFF.glow] = g; P[q + PUFF.dym] = dym; P[q + PUFF.em] = e;
    P[q + PUFF.tau] = P[q + PUFF.m] / (em.r * em.r);
    st.spawned++;
  }

  /** Krok kłębów [s]: najpierw narodziny z kolejek wylotów, potem ruch wszystkich. */
  function step(h) {
    for (let e = 0; e < NE; e++) {
      const o = e * 8;
      E[o + 1] += h;
      if (E[o + 1] >= 1 / S.rate) {
        E[o + 1] -= 1 / S.rate;
        if (E[o] > 0) spawn(e, h);
      }
    }
    let alive = 0;
    const eRad = Math.exp(-h / S.tauRad);
    const eDust = Math.exp(-h / S.dustTau);
    const kT = h / S.turbTau;
    const sT = S.turbS * Math.sqrt(2 * kT);
    for (let i = 0; i < cap; i++) {
      const q = i * PUFF_N;
      if (P[q + PUFF.alive] === 0) continue;
      const dust = P[q + PUFF.kind] === 1;
      P[q + PUFF.px] = P[q + PUFF.x]; P[q + PUFF.py] = P[q + PUFF.y]; P[q + PUFF.pz] = P[q + PUFF.z];
      let rx = P[q + PUFF.vx] - wx;
      let ry = P[q + PUFF.vy];
      let rz = P[q + PUFF.vz] - wz;
      const s = Math.sqrt(rx * rx + ry * ry + rz * rz);
      const r0 = P[q + PUFF.r];
      const r1 = r0 + (S.alpha * s + S.beta) * h;
      const k = r0 / r1;
      const inv = k * k * k;                          // 1 / q
      rx *= inv; ry *= inv; rz *= inv;
      let th = P[q + PUFF.th] * inv * eRad;
      P[q + PUFF.th] = th;
      ry += (dust ? 0 : S.g * th / S.Tamb) * h;
      if (dust) { ry += (-S.dustSettle - ry) * Math.min(1, h / 1.5); P[q + PUFF.m] *= eDust; }
      P[q + PUFF.vx] = wx + rx; P[q + PUFF.vy] = ry; P[q + PUFF.vz] = wz + rz;
      P[q + PUFF.r] = r1;
      // turbulencja kłębu (O-U, z generatora — bez zapętlonej animacji)
      gauss3();
      P[q + PUFF.ux] += -P[q + PUFF.ux] * kT + sT * G[0];
      P[q + PUFF.uy] += -P[q + PUFF.uy] * kT + sT * 0.5 * G[1];
      P[q + PUFF.uz] += -P[q + PUFF.uz] * kT + sT * G[2];
      P[q + PUFF.x] += (P[q + PUFF.vx] + P[q + PUFF.ux]) * h;
      P[q + PUFF.y] += (P[q + PUFF.vy] + P[q + PUFF.uy]) * h;
      P[q + PUFF.z] += (P[q + PUFF.vz] + P[q + PUFF.uz]) * h;
      P[q + PUFF.age] += h;
      P[q + PUFF.rot] += P[q + PUFF.rotW] * h;
      const tau = P[q + PUFF.m] / (r1 * r1);
      P[q + PUFF.tau] = tau;
      if (tau < S.tauMin || P[q + PUFF.age] > (dust ? S.dustLife : S.life)) { P[q + PUFF.alive] = 0; continue; }
      alive++;
    }
    st.alive = alive;
  }

  /** Wszystkie kłęby znikają (np. nowy przebieg). */
  function clear() { for (let i = 0; i < cap; i++) P[i * PUFF_N + PUFF.alive] = 0; E.fill(0); st.alive = 0; }

  return { P, cap, emitters, st, inp, feed, step, clear };
}
