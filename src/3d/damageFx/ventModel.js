// src/3d/damageFx/ventModel.js
//
// MODEL UPUSTU POWIETRZA z wyrwy w kadłubie — sam obraz, bez three i bez stanu gry.
//
// Ciśnienie p(t) w zamkniętej postaci od czasu od rozszczelnienia: efekt dostaje jedno zdarzenie (wyrwa: miejsce,
// normalna, wielkość, ziarno) i sam odtwarza cały przebieg — w workerze renderu z samego czasu narodzin, bez stanu
// przesyłanego co klatkę. p = 1 to pełny strumień przedziału; start bywa wyżej (wyrzut), dalsze skoki — puszczające
// grodzie.
//
// Fizyka (uproszczona, ale z właściwym kształtem): zbiornik opróżniany przez otwór do próżni ma wypływ ZDŁAWIONY aż do
// końca — prędkość strugi na wylocie prawie stała (dźwięk w gazie), maleje GĘSTOŚĆ. Ciśnienie spada wykładniczo
// (τ ~ objętość / pole otworu). Dlatego receptura bierze z p tempo emisji i jasność, a prędkość zostawia prawie stałą.
//   • wyrzut: pierwsze ~0,2 s — gwałtowne rozprężenie tego, co stało tuż za płytą (krótki, gęsty obłok);
//   • spadek wykładniczy z τ = czas / 3;
//   • grodzie: 0–2 skoki w trakcie (kolejny przedział dołącza — struga nagle tężeje i znów słabnie);
//   • trzepotanie: dwa niewspółmierne sinusy, mocniejsze przy niskim ciśnieniu;
//   • krztuszenie: pod koniec struga rwie się na pojedyncze sapnięcia.

const smooth01 = (x) => (x <= 0 ? 0 : (x >= 1 ? 1 : x * x * (3 - 2 * x)));

/** Najwięcej skoków ciśnienia (puszczających grodzi) w jednym upuście. */
export const VENT_SURGE_CAP = 2;

export function createVentProfile() {
  return {
    dur: 0, tau: 1, p0: 1,
    burst: 0, burstTau: 0.18,
    surges: 0,
    surgeT: new Float32Array(VENT_SURGE_CAP),
    surgeGain: new Float32Array(VENT_SURGE_CAP),
    surgeTau: new Float32Array(VENT_SURGE_CAP),
    w1: 0, f1: 0, w2: 0, f2: 0, w3: 0, f3: 0, w4: 0, f4: 0
  };
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ustawia przebieg upustu. seed — liczba całkowita (to samo ziarno = ten sam przebieg), duration — czas upustu [s],
 * power — wielkość przedziału (1 = zwykła wyrwa; większa częściej trafia w kolejne grodzie).
 */
export function setupVentProfile(P, seed, duration, power = 1) {
  const rnd = mulberry((seed >>> 0) ^ 0x51ED270B);
  const dur = Math.max(0.6, Number(duration) || 0);
  P.dur = dur;
  P.tau = dur / 3;
  P.p0 = 1;
  P.burst = 1.1 + 0.7 * rnd();
  P.burstTau = 0.14 + 0.08 * rnd();
  // grodzie: szansa rośnie z wielkością i czasem (krótki syk kajuty nie ma czego dołączyć)
  const want = dur < 2.5 ? 0 : (rnd() < 0.35 + 0.3 * Math.min(1, power) ? 1 : 0) + (dur > 5 && rnd() < 0.25 * power ? 1 : 0);
  P.surges = Math.min(VENT_SURGE_CAP, want);
  for (let k = 0; k < VENT_SURGE_CAP; k++) {
    const lo = k === 0 ? 0.22 : 0.5;
    P.surgeT[k] = dur * (lo + 0.24 * rnd());
    P.surgeGain[k] = 0.3 + 0.35 * rnd();
    P.surgeTau[k] = P.tau * (0.35 + 0.25 * rnd());
  }
  P.w1 = 9 + 5 * rnd(); P.f1 = 6.283 * rnd();
  P.w2 = 4.1 + 2.5 * rnd(); P.f2 = 6.283 * rnd();
  P.w3 = 13 + 6 * rnd(); P.f3 = 6.283 * rnd();
  P.w4 = 5.3 + 3 * rnd(); P.f4 = 6.283 * rnd();
  return P;
}

/** Ciśnienie w chwili t [s] od rozszczelnienia (0 = cisza). */
export function ventPressure(P, t) {
  if (!(t >= 0) || t > P.dur * 1.15) return 0;
  let p = P.p0 * Math.exp(-t / P.tau) + P.burst * Math.exp(-t / P.burstTau);
  for (let k = 0; k < P.surges; k++) {
    const dt = t - P.surgeT[k];
    if (dt > 0) p += P.surgeGain[k] * (1 - Math.exp(-dt / 0.07)) * Math.exp(-dt / P.surgeTau[k]);
  }
  const calm = p < 1 ? p : 1;
  // trzepotanie: słabe przy pełnym strumieniu, coraz mocniejsze, gdy ciśnienie siada
  let out = p * (1 + (0.06 + 0.22 * (1 - calm)) * Math.sin(P.w1 * t + P.f1) * Math.sin(P.w2 * t + P.f2));
  // krztuszenie: struga rwie się na sapnięcia
  const k = smooth01((0.17 - p) / 0.12);
  if (k > 0) {
    const g = smooth01((0.5 + 0.5 * Math.sin(P.w3 * t + P.f3) * Math.sin(P.w4 * t + P.f4) - 0.4) / 0.2);
    out *= 1 - k + k * g * 1.5;
  }
  out *= 1 - smooth01((t - P.dur) / (0.15 * P.dur));
  return out > 0 ? out : 0;
}

/** Siła samego wyrzutu (0–1): pierwsze ułamki sekundy — do gęstego obłoku startowego i szczątków. */
export function ventBurst(P, t) {
  if (!(t >= 0)) return 0;
  return Math.exp(-t / P.burstTau);
}

/** Skok ciśnienia zaczynający się w oknie (t0, t1] — indeks grodzi albo −1 (receptura dokłada szarpnięcie i szczątki). */
export function ventSurgeIn(P, t0, t1) {
  for (let k = 0; k < P.surges; k++) if (P.surgeT[k] > t0 && P.surgeT[k] <= t1) return k;
  return -1;
}

/** Upust skończony (emiter do zwolnienia). */
export function ventDone(P, t) {
  return t > P.dur * 1.15;
}
