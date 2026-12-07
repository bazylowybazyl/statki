// src/3d/warp/wakeFx.js
//
// KILWATER NA TAFLI — efekt skoku warp w rzucie izometrycznym (demo „Kilwater”, 2026-12-04 — dema/warp-kilwater.html;
// NIEWPIĘTY w grę). Wszystko leży na PŁASZCZYŹNIE GRY w układzie świata (kurs w dowolną stronę ekranu, kadr się nie
// obraca); kamera pochylona ściska to sama (ortho ze ścięciem), przesunięcie DIST wraca na ekran × cos.
//
//   ŁADOWANIE — 3 elipsy (wydłużone wzdłuż kursu) zbiegają się do statku, po kolei: cienka linia lekkiej poświaty
//               i grzbiet refrakcji;
//   KOP       — błysk przy rufie i JEDNA fala (koło na płaszczyźnie) od statku;
//   LOT       — kilwater „V” za rufą aż do krawędzi kadru: ramiona = grzbiety refrakcji z cienką linią poświaty (materia
//               dla refrakcji — sama refrakcja na czarnym tle jest niewidoczna), kąt ramion maleje z prędkością; między
//               ramionami spokojny, wydłużony przepływ ku rufie; krótkie spiętrzenie (łuk) przed dziobem; kadłub czysty
//               (maska kadłuba w refrakcji, poświata pod kadłubem — test głębi);
//   WYJŚCIE   — przy hamowaniu wierzchołek V dogania statek, przetacza się przez niego do przodu (~1,5 długości kadłuba
//               przed dziób) i gaśnie w chwili zatrzymania — razem z błyskiem przy dziobie i małą falą (PRZYLOT = JEDNO
//               ZDARZENIE);
//   STRUGI    — delikatne smugi światła równoległe do kursu na trzech wysokościach: pod płaszczyzną (ciemne, wolniejsze),
//               na niej i rzadkie NAD statkiem (przechodzą przed kadłubem); tor ze wzoru (hasz instancji + faza), bez
//               symulacji — nic ich nie popycha.
//
// Zasady z efektów warpa gry (reguła `warp-efekty`): FAZY wzoru całkowane na CPU W OKRESACH wzoru (faza += prędkość obrazu
// / długość wzoru · dt, z limitem aliasingu — zmiana zoomu rozciąga wzór wokół statku zamiast go przewijać), nie czas ×
// prędkość w shaderze; gradient przesunięcia refrakcji ≪ 1 — amplituda każdego grzbietu ograniczona jego szerokością
// w px (≤ gMax · σ / e^½), więc przy każdym zoomie bez fałd (lustro CPU `wakeFieldCpu`, test); refrakcja gaśnie przy
// krawędzi kadru; czas z `Core3D.frameNowMs()`, statek w pozie renderu (tej samej co kadłub); warstwa DIST zgłaszana
// z kroku `Core3D.addFxStep`; losowość `fxRandom`; siatki w rozgrzewce. Pole jest analityczne (bez tekstury szumu),
// więc lustro CPU jest dokładne.

import * as THREE from 'three/webgpu';
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, uniform, attribute, positionGeometry, varyingProperty, screenUV,
  abs, max, min, exp, sqrt, sin, fract, smoothstep, clamp, step
} from 'three/tsl';
import { Core3D } from '../core3d.js';
import { FX_DISTORT_LAYER } from '../fx/fxFrame.js';
import { fxRandom } from '../fx/fxRandom.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';

const TAU = Math.PI * 2;
const DG_NORM = 1.6487212707; // e^½: x · exp(−x² / 2) · e^½ ma szczyt 1 przy x = 1 i nachylenie e^½ w zerze

/**
 * Strojenie (konsola: WakeFx.tune). Amplitudy refrakcji [px bufora przy wysokości 1080 — skaluje się z wysokością kadru;
 * górna granica — faktyczną ogranicza gradient], szerokości [× pół długości kadłuba hl / pół szerokości hw], poświata
 * [jasność liniowa HDR, próg bloomu ~0,9 — poświata pod progiem], czasy [s].
 */
export const WAKE_TUNE = {
  // ramiona V
  armAmp: 8, armCore: 0.05, armCoreGrow: 0.003, armReach: 1.25,
  thetaSlow: 26, thetaFast: 14,                // [°] pół-kąt ramion przy małej i pełnej prędkości
  apexFlight: -0.95, apexExit: 4.0,            // [hl] wierzchołek V w locie (tuż za rufą) i przy zatrzymaniu (przed dziobem)
  mistArmCore: 0.085, mistArmHalo: 0.012, armLam: 3.2, armMistFade: 0.45,
  // przepływ między ramionami
  flowAmp: 3, flowLamU: 40, flowLamV: 1.6, flowWiggle: 0.12, mistFlow: 0.025,
  // spiętrzenie przed dziobem (łuk elipsy: środek przy dziobie, promienie wzdłuż / w poprzek)
  bowAmp: 6, bowRu: 0.32, bowRv: 1.5, mistBow: 0.06,
  // elipsy ładowania, fala kopu i zatrzymania
  ringAmp: 9, ringCore: 0.12, mistRing: 0.03, chargeStagger: 0.2, chargeSpan: 0.6, chargeFrom: 8,
  kickTime: 0.8, kickSpeed: 14, brakeTime: 0.55, brakeSpeed: 8, kickWave: 1, brakeWave: 0.7,
  // błyski [HDR], czas zaniku [s], promienie wzdłuż / w poprzek kursu i środki (rufa, dziób) [hl] — błysk wydłużony
  // wzdłuż kursu i nie szerszy niż kadłub (okrągły obłok wokół statku czytał się jak mgła na kadłubie)
  kickFlash: 1.3, brakeFlash: 1.1, flashTau: 0.09, flashR: 0.6, flashRv: 0.32, kickFlashU: -1.0, brakeFlashU: 1.0,
  // gaśnięcie po zatrzymaniu [s], narost ramion po kopie [s]
  brakeFade: 0.2, armRise: 0.5,
  // najmniejszy gradient refrakcji, najmniejsze szerokości [px]: rdzeń poświaty, grzbiet refrakcji, długość wzoru;
  // krawędź kadru [ułamek UV], aliasing faz [okresy wzoru / s]
  gMax: 0.22, coreMinPx: 1.4, ringMinPx: 3, refrMinPx: 50, minLamPx: 170, edgeFade: 0.07, aliasK: 3,
  // strugi: liczby (pod / na / nad), jasność [HDR], długość [× hl], szerokość [px], tempo względem obrazu, wysokości [j.]
  streaksBelow: 90, streaksPlane: 70, streaksAbove: 9,
  streakBright: { below: 0.14, plane: 0.36, above: 0.7 },
  streakLen: 3.2, streakWidthPx: 1.25, streakSpeed: { below: 0.55, plane: 1, above: 1.6 }, streakMaxSpeed: 30000,
  streakZ: { below: -300, plane: -5, above: 250 },
  mistZ: -4,
  // barwy (liniowe)
  mistColor: [0.55, 0.78, 1.0], flashColor: [0.85, 0.93, 1.0], streakColor: [0.7, 0.88, 1.0],
  // HIPERCRUISE (fr.hyper): ten sam kilwater w małej skali — mnożniki elips rozruchu, fali, jasności i wielkości błysku,
  // strug, zasięgu ramion, poświaty i refrakcji
  hyperScale: { rings: 0.6, wave: 0.5, flash: 0.5, flashSize: 0.55, streaks: 0.45, reach: 0.4, mist: 0.75, refr: 0.6 }
};

const smooth01 = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * Obwiednia efektu z fazy skoku (czysta, testy). j: { mode: 'idle' | 'charge' | 'flight' | 'exit', charge01 (0..1),
 * kickAge [s] (lot: od kopu), exitAge [s] (wyjście: od początku rampy), tBrake [s] (chwila zatrzymania na rampie),
 * speedFrac (prędkość / przelotowa, 0..1) }. out: siły (0..1) i położenia elementów (wzdłuż kursu w hl).
 */
export function wakeEnvelope(j, out = {}, T = WAKE_TUNE) {
  const mode = j.mode || 'idle';
  if (!out.rings) out.rings = [{ t: 0, amp: 0 }, { t: 0, amp: 0 }, { t: 0, amp: 0 }];
  for (let i = 0; i < 3; i++) {
    const r = out.rings[i];
    const t = mode === 'charge' ? clamp01((clamp01(j.charge01) - i * T.chargeStagger) / T.chargeSpan) : 0;
    r.t = t;
    r.amp = mode === 'charge' ? Math.sin(Math.PI * t) : 0;
  }
  out.arms = 0; out.apex = T.apexFlight; out.theta = T.thetaFast; out.bow = 0; out.flow = 0;
  out.waveR = 0; out.waveAmp = 0;
  out.flash = 0; out.flashU = 0; out.streaks = 0;
  const sf = clamp01(Number(j.speedFrac) || 0);
  const theta = T.thetaSlow + (T.thetaFast - T.thetaSlow) * Math.sqrt(sf);
  if (mode === 'charge') {
    const c = clamp01(j.charge01);
    out.streaks = 0.3 * c * c;
  } else if (mode === 'flight') {
    const a = Math.max(0, Number(j.kickAge) || 0);
    const rise = smooth01(0.05, T.armRise, a);
    out.arms = rise;
    out.flow = rise;
    out.bow = rise * (0.5 + 0.5 * sf);
    out.theta = theta;
    out.streaks = Math.max(0.3, rise);
    if (a < T.kickTime) {
      const k = 1 - a / T.kickTime;
      out.waveR = 1.2 + T.kickSpeed * Math.pow(a, 0.8);
      out.waveAmp = T.kickWave * k * k;
    }
    out.flash = T.kickFlash * Math.exp(-a / T.flashTau);
    out.flashU = T.kickFlashU;
  } else if (mode === 'exit') {
    const age = Math.max(0, Number(j.exitAge) || 0);
    const tb = Math.max(0.05, Number(j.tBrake) || 1.15);
    out.theta = theta;
    if (age < tb) {
      const e = Math.pow(age / tb, 2.2);
      out.apex = T.apexFlight + (T.apexExit - T.apexFlight) * e;
      out.arms = 1;
      out.flow = 1 - e;
      out.bow = 1 - smooth01(0, 0.6, age / tb);
      out.streaks = 1;
    } else {
      const b = age - tb;
      const k = Math.exp(-b / T.brakeFade);
      out.apex = T.apexExit;
      out.arms = k;
      out.streaks = k;
      out.flash = T.brakeFlash * Math.exp(-b / T.flashTau);
      out.flashU = T.brakeFlashU;
      if (b < T.brakeTime) {
        const kk = 1 - b / T.brakeTime;
        out.waveR = 1.2 + T.brakeSpeed * Math.pow(b, 0.8);
        out.waveAmp = T.brakeWave * kk * kk;
      }
    }
  }
  return out;
}

/* ============================================================================
   POLE (TSL i lustro CPU) — u wzdłuż kursu od środka kadłuba (+ przed dziobem), v w poprzek [j. świata].
   Wynik: przesunięcie w px płaszczyzny (wzdłuż u, v), jasność poświaty i błysku.
   Grzbiet: rdzeń poświaty exp(−½ (d / σc)²) + otoczka (σ 4 σc), refrakcja e^½ · x · exp(−½ x²), x = d / σr,
   σr = max(3 σc, minR), amplituda ≤ gMax · σr [px] / e^½ — gradient przesunięcia ≤ gMax przy każdym zoomie.
   Uniformy (14 × vec4, jeden bufor grupy domyślnej):
     U0 (hl, hw, zpx, cosTilt)               U1 (apexU, tanθ, cosθ, sinθ)
     U2 (armAmp [px], armCore [j.], armCoreGrow, armLen)       U3 (fazaRamion [okresy], λramion, mistArmCore, mistArmHalo)
     U4 (flowAmp [px], fazaPrzepływu [okresy], λu, λv)          U5 (bowU, bowRu, bowRv, bowAmp [px])
     U6..U8 elipsy ładowania (A, B, minRing [j.] — tylko U6, siła)  U9 fala (R, falowanie przepływu, siła, zanik poświaty
     ramion [j.])  U10 błysk (u, promień wzdłuż kursu, jasność, mistFlow)
     U11 (mistBow, przepływ, gMax, minR [j.])  U12 (mistRing, ringAmp [px], coreMin [j.], ringCore [j.])
     U13 (promień błysku w poprzek kursu, —, —, —)
   ========================================================================== */
export const WAKE_U_COUNT = 14;

function dgCpu(x) { return x * Math.exp(-0.5 * x * x) * DG_NORM; }

const _rg = { core: 0, halo: 0, off: 0 };
/**
 * Grzbiet: d [j.] od linii, σc [j.], minR [j.], amplituda [px], px / j., gMax, promień krzywizny linii [j.] → rdzeń,
 * otoczka, przesunięcie [px]. Amplituda ≤ gMax · min(σr, ½ krzywizny) [px] / e^½ — mała elipsa (węższa niż grzbiet)
 * nie składa obrazu w fałdę przy środku.
 */
function ridgeCpu(d, sigC, minR, ampPx, zpx, gMax, curv = 1e12) {
  const rc = d / sigC;
  const rh = rc / 3;
  const sigR = Math.max(3 * sigC, minR);
  const amp = Math.min(ampPx, gMax * Math.min(sigR, 0.5 * curv) * zpx / DG_NORM);
  _rg.core = Math.exp(-0.5 * rc * rc);
  _rg.halo = Math.exp(-0.5 * rh * rh);
  _rg.off = amp * dgCpu(d / sigR);
  return _rg;
}

const _el = { d: 0, nu: 0, nv: 0 };
/** Odległość [j.] od elipsy (środek 0, półosie A wzdłuż u, B wzdłuż v) i jej normalna (gradient ρ). */
function ellipseCpu(u, v, A, B) {
  const pu = u / A, pv = v / B;
  const rho = Math.sqrt(pu * pu + pv * pv);
  const gu = pu / A, gv = pv / B;
  const gl = Math.max(Math.sqrt(gu * gu + gv * gv), 1e-9);
  _el.d = (rho - 1) * rho / gl;
  _el.nu = gu / gl;
  _el.nv = gv / gl;
  return _el;
}

/** Lustro CPU pola (te same wzory co shader `wakeField`). U — tablica 14 × [4]. out: ou, ov [px], mist, flash. */
export function wakeFieldCpu(u, v, U, out = { ou: 0, ov: 0, mist: 0, flash: 0 }) {
  const hl = U[0][0], hw = U[0][1], zpx = U[0][2];
  const apexU = U[1][0], tanT = U[1][1], cosT = U[1][2], sinT = U[1][3];
  const armAmp = U[2][0], armCore = U[2][1], armCoreGrow = U[2][2], armLen = U[2][3];
  const armPh = U[3][0], armLam = U[3][1], mArmCore = U[3][2], mArmHalo = U[3][3];
  const flowAmp = U[4][0], flowPh = U[4][1], flowLamU = U[4][2], flowLamV = U[4][3];
  const bowU = U[5][0], bowRu = U[5][1], bowRv = U[5][2], bowAmp = U[5][3];
  const waveR = U[9][0], wiggle = U[9][1], waveAmp = U[9][2], mistFadeL = U[9][3];
  const ringMin = U[6][2];
  const flashU = U[10][0], flashR = U[10][1], flashI = U[10][2], mFlow = U[10][3], flashRv = U[13][0];
  const mBow = U[11][0], flowGate = U[11][1], gMax = U[11][2], minR = U[11][3];
  const mRing = U[12][0], ringAmp = U[12][1], coreMin = U[12][2], ringCore = U[12][3];
  let ou = 0, ov = 0, mist = 0;
  const av = Math.abs(v);
  // ramiona V i przepływ między nimi (za wierzchołkiem)
  const du = apexU - u;
  if (du >= 0) {
    const sigC = Math.max(armCore + du * armCoreGrow, coreMin);
    const d = (av - du * tanT) * cosT;
    const fa = smooth01(0, 1.2 * hl, du) * (1 - smooth01(0.55 * armLen, armLen, du));
    const s = du / Math.max(cosT, 1e-3);
    const rip = 0.7 + 0.3 * Math.sin(TAU * (s / armLam - armPh));
    const rg = ridgeCpu(d, sigC, minR, armAmp, zpx, gMax);
    const sigR = Math.max(3 * sigC, minR);
    const m = fa * rip * rg.off;
    const sg = Math.max(-1, Math.min(1, v / sigR));
    ou += m * sinT;
    ov += m * sg * cosT;
    // poświata ramion: kreski płynące od wierzchołka, gasnące z odległością
    const bq = 0.5 + 0.5 * Math.sin(TAU * (s / armLam - armPh));
    const ripM = 0.12 + 0.88 * bq * bq * bq;
    const fadeM = Math.exp(-du / Math.max(1, mistFadeL));
    mist += fa * ripM * fadeM * (mArmCore * rg.core + mArmHalo * rg.halo);
    // przepływ: pasma wydłużone wzdłuż kursu, płyną ku rufie
    const inside = smooth01(0, 1, (du * tanT - av) / (1.5 * sigR)) * smooth01(0, 2 * hl, du) * (1 - smooth01(0.5 * armLen, armLen, du));
    const w = flowGate * inside;
    const sph = Math.sin(TAU * (v / flowLamV + wiggle * Math.sin(TAU * (u / flowLamU + flowPh))));
    const famp = Math.min(flowAmp, gMax * flowLamV * zpx / TAU);
    ov += famp * w * sph;
    const band = 0.5 + 0.5 * sph;
    const b2 = band * band;
    mist += mFlow * w * b2 * b2 * b2;
  }
  // spiętrzenie przed dziobem: poświata — przednia połowa elipsy wokół dzioba; refrakcja — grzbiet w poprzek kursu na
  // czole elipsy (przesunięcie wzdłuż kursu, w poprzek gaśnie szerzej niż grzbiet — bez krzywizny, bez fałd)
  {
    const el = ellipseCpu(u - bowU, v, bowRu, bowRv);
    const front = smooth01(-0.15 * bowRv, 0.25 * bowRv, u - bowU);
    const rg = ridgeCpu(el.d, Math.max(ringCore * 0.85, ringMin), minR, bowAmp, zpx, gMax);
    const sigR = Math.max(3 * Math.max(ringCore * 0.85, ringMin), minR);
    const wv = Math.max(bowRv, sigR);
    const lat = Math.exp(-0.5 * (v / wv) * (v / wv));
    ou += Math.min(bowAmp, gMax * sigR * zpx / DG_NORM) * dgCpu((u - bowU - bowRu) / sigR) * lat;
    mist += mBow * front * (rg.core + 0.15 * rg.halo);
  }
  // elipsy ładowania
  for (let i = 6; i <= 8; i++) {
    const E = U[i];
    const el = ellipseCpu(u, v, E[0], E[1]);
    const curv = Math.min(E[0], E[1]) * Math.min(E[0], E[1]) / Math.max(E[0], E[1]);
    const rg = ridgeCpu(el.d, Math.max(ringCore, ringMin), minR, ringAmp * E[3], zpx, gMax, curv);
    ou += rg.off * el.nu;
    ov += rg.off * el.nv;
    mist += mRing * E[3] * (rg.core + 0.15 * rg.halo);
  }
  // fala kopu / zatrzymania (koło na płaszczyźnie)
  {
    const el = ellipseCpu(u, v, waveR, waveR);
    const rg = ridgeCpu(el.d, Math.max(ringCore * 1.4, ringMin), minR, ringAmp * waveAmp, zpx, gMax, waveR);
    ou += rg.off * el.nu;
    ov += rg.off * el.nv;
    mist += mRing * waveAmp * (rg.core + 0.15 * rg.halo);
  }
  // maska kadłuba (kadłub czysty)
  const dh = Math.max(Math.abs(u) - hl, av - hw);
  const hm = smooth01(0, 0.6 * hw, dh);
  const fu = (u - flashU) / flashR;
  const fv = v / flashRv;
  out.ou = ou * hm;
  out.ov = ov * hm;
  out.mist = mist * hm;
  out.flash = flashI * Math.exp(-0.5 * (fu * fu + fv * fv));
  return out;
}

/** Długości wzoru [j.] i najmniejsze szerokości [j.] z dolnych granic w px (czysta). */
export function wakeWavelengths(hl, zpx, ampScale, T = WAKE_TUNE, out = { arm: 1, flowU: 1, flowV: 1, minR: 1, coreMin: 1, ringMin: 1 }) {
  const minLam = T.minLamPx * ampScale / zpx;
  out.arm = Math.max(T.armLam * hl, minLam);
  out.flowU = Math.max(T.flowLamU * hl, minLam);
  out.flowV = Math.max(T.flowLamV * hl, minLam);
  out.minR = T.refrMinPx * ampScale / zpx;
  out.coreMin = T.coreMinPx * ampScale / zpx;
  out.ringMin = T.ringMinPx * ampScale / zpx;
  return out;
}

const _lam = { arm: 1, flowU: 1, flowV: 1, minR: 1, coreMin: 1, ringMin: 1 };
/**
 * Wartości uniformów pola z obwiedni i kadru (czysta, testy — te same liczby idą do shadera). f: { hl, hw, zpx [px bufora
 * / j.], cosTilt, ampScale (wysokość kadru / 1080), armLen [j.], armPhase, flowPhase [okresy] }. U — tablica 14 × [4].
 */
export function wakeUniformValues(env, f, U, T = WAKE_TUNE) {
  const hl = f.hl, hw = f.hw, zpx = Math.max(1e-9, f.zpx), A = f.ampScale || 1;
  const lam = wakeWavelengths(hl, zpx, A, T, _lam);
  const th = env.theta * Math.PI / 180;
  U[0][0] = hl; U[0][1] = hw; U[0][2] = zpx; U[0][3] = f.cosTilt;
  U[1][0] = env.apex * hl; U[1][1] = Math.tan(th); U[1][2] = Math.cos(th); U[1][3] = Math.sin(th);
  U[2][0] = T.armAmp * A * env.arms; U[2][1] = T.armCore * hl; U[2][2] = T.armCoreGrow; U[2][3] = f.armLen;
  U[3][0] = f.armPhase; U[3][1] = lam.arm; U[3][2] = T.mistArmCore * env.arms; U[3][3] = T.mistArmHalo * env.arms;
  U[4][0] = T.flowAmp * A; U[4][1] = f.flowPhase; U[4][2] = lam.flowU; U[4][3] = lam.flowV;
  U[5][0] = hl * 0.9; U[5][1] = Math.max(T.bowRu * hl, hw * 0.6); U[5][2] = T.bowRv * hw; U[5][3] = T.bowAmp * A * env.bow;
  for (let i = 0; i < 3; i++) {
    const r = env.rings[i];
    const k = 1 - r.t;
    const a = hl * (1.15 + T.chargeFrom * k * k);
    U[6 + i][0] = a;
    U[6 + i][1] = Math.max(hw * 1.6, a * 0.5);
    U[6 + i][2] = lam.ringMin;
    U[6 + i][3] = r.amp;
  }
  // fala: promień > 0 także bez fali (dzielenie w shaderze) — siła 0 ją gasi
  U[9][0] = Math.max(env.waveR, 0.5) * hl; U[9][1] = T.flowWiggle; U[9][2] = env.waveAmp; U[9][3] = T.armMistFade * f.armLen;
  U[10][0] = env.flashU * hl; U[10][1] = T.flashR * hl; U[10][2] = env.flash; U[10][3] = T.mistFlow * env.flow;
  U[11][0] = T.mistBow * env.bow; U[11][1] = env.flow; U[11][2] = T.gMax; U[11][3] = lam.minR;
  U[12][0] = T.mistRing; U[12][1] = T.ringAmp * A; U[12][2] = lam.coreMin; U[12][3] = T.ringCore * hl;
  U[13][0] = T.flashRv * hl; U[13][1] = 0; U[13][2] = 0; U[13][3] = 0;
  return U;
}

export function newWakeUniformArray() {
  const U = [];
  for (let i = 0; i < WAKE_U_COUNT; i++) U.push([0, 0, 0, 0]);
  return U;
}

/* ============================================================================
   TSL
   ========================================================================== */
const UN = [];
for (let i = 0; i < WAKE_U_COUNT; i++) UN.push(uniform(new THREE.Vector4(0, 0, 0, 0)));
const uC = uniform(new THREE.Vector2(1, 0));        // kurs (osie gry, y w dół)
const uHalf = uniform(new THREE.Vector2(1, 1));     // pół kwadu [j.] (u, v)
const uEdge = uniform(0.07);                        // zanik refrakcji przy krawędzi kadru (ułamek UV)
const uMistColor = uniform(new THREE.Vector3(0.55, 0.78, 1.0));
const uFlashColor = uniform(new THREE.Vector3(0.85, 0.93, 1.0));

const sm01 = (a, b, x) => smoothstep(a, b, x);
const dg = (x) => x.mul(exp(x.mul(x).mul(-0.5))).mul(DG_NORM);

function ridgeTsl(d, sigC, minR, ampPx, zpx, gMax, curv = null) {
  const rc = d.div(sigC).toVar();
  const rh = rc.div(3.0);
  const sigR = max(sigC.mul(3.0), minR).toVar();
  const sigA = curv ? min(sigR, curv.mul(0.5)) : sigR;
  const amp = min(ampPx, gMax.mul(sigA).mul(zpx).div(DG_NORM));
  return {
    core: exp(rc.mul(rc).mul(-0.5)),
    halo: exp(rh.mul(rh).mul(-0.5)),
    off: amp.mul(dg(d.div(sigR))),
    sigR
  };
}

function ellipseTsl(u, v, A, B) {
  const pu = u.div(A);
  const pv = v.div(B);
  const rho = sqrt(pu.mul(pu).add(pv.mul(pv)));
  const gu = pu.div(A);
  const gv = pv.div(B);
  const gl = max(sqrt(gu.mul(gu).add(gv.mul(gv))), 1e-9).toVar();
  return { d: rho.sub(1.0).mul(rho).div(gl).toVar(), nu: gu.div(gl), nv: gv.div(gl) };
}

/** Pole w punkcie (u, v) [j.] → vec4(przesunięcie wzdłuż u, wzdłuż v [px płaszczyzny], poświata, błysk). Wklejana. */
const wakeField = Fn(([u, v]) => {
  const U0 = UN[0], U1 = UN[1], U2 = UN[2], U3 = UN[3], U4 = UN[4], U5 = UN[5];
  const U9 = UN[9], U10 = UN[10], U11 = UN[11], U12 = UN[12];
  const hl = U0.x, hw = U0.y, zpx = U0.z;
  const gMax = U11.z, minR = U11.w, coreMin = U12.z, ringCore = U12.w, ringMin = UN[6].z;
  const ou = float(0).toVar();
  const ov = float(0).toVar();
  const mist = float(0).toVar();
  const av = abs(v).toVar();
  // ramiona V i przepływ (za wierzchołkiem — maska `behind`; wzory jak w lustrze CPU)
  const du = U1.x.sub(u).toVar();
  const behind = step(0.0, du).toVar();
  const dup = max(du, 0.0);
  const sigC = max(U2.y.add(dup.mul(U2.z)), coreMin).toVar();
  const d = av.sub(du.mul(U1.y)).mul(U1.z).toVar();
  const fa = sm01(0.0, hl.mul(1.2), du).mul(float(1.0).sub(sm01(U2.w.mul(0.55), U2.w, du))).mul(behind).toVar();
  const s = du.div(max(U1.z, 1e-3));
  const rip = sin(s.div(U3.y).sub(U3.x).mul(TAU)).mul(0.3).add(0.7).toVar();
  const arm = ridgeTsl(d, sigC, minR, U2.x, zpx, gMax);
  const m = fa.mul(rip).mul(arm.off).toVar();
  const sg = clamp(v.div(arm.sigR), -1.0, 1.0);
  ou.addAssign(m.mul(U1.w));
  ov.addAssign(m.mul(sg).mul(U1.z));
  const bq = sin(s.div(U3.y).sub(U3.x).mul(TAU)).mul(0.5).add(0.5);
  const ripM = bq.mul(bq).mul(bq).mul(0.88).add(0.12);
  const fadeM = exp(du.div(max(U9.w, 1.0)).negate());
  mist.addAssign(fa.mul(ripM).mul(fadeM).mul(U3.z.mul(arm.core).add(U3.w.mul(arm.halo))));
  const inside = sm01(0.0, 1.0, du.mul(U1.y).sub(av).div(arm.sigR.mul(1.5)))
    .mul(sm01(0.0, hl.mul(2.0), du)).mul(float(1.0).sub(sm01(U2.w.mul(0.5), U2.w, du))).mul(behind);
  const w = U11.y.mul(inside).toVar();
  const sph = sin(v.div(U4.w).add(sin(u.div(U4.z).add(U4.y).mul(TAU)).mul(U9.y)).mul(TAU)).toVar();
  const famp = min(U4.x, gMax.mul(U4.w).mul(zpx).div(TAU));
  ov.addAssign(famp.mul(w).mul(sph));
  const band = sph.mul(0.5).add(0.5);
  const b2 = band.mul(band);
  mist.addAssign(U10.w.mul(w).mul(b2.mul(b2).mul(b2)));
  // spiętrzenie przed dziobem
  {
    const el = ellipseTsl(u.sub(U5.x), v, U5.y, U5.z);
    const front = sm01(U5.z.mul(-0.15), U5.z.mul(0.25), u.sub(U5.x));
    const rg = ridgeTsl(el.d, max(ringCore.mul(0.85), ringMin), minR, U5.w, zpx, gMax);
    const wv = max(U5.z, rg.sigR);
    const lv = v.div(wv);
    const lat = exp(lv.mul(lv).mul(-0.5));
    const ampB = min(U5.w, gMax.mul(rg.sigR).mul(zpx).div(DG_NORM));
    ou.addAssign(ampB.mul(dg(u.sub(U5.x).sub(U5.y).div(rg.sigR))).mul(lat));
    mist.addAssign(U11.x.mul(front).mul(rg.core.add(rg.halo.mul(0.15))));
  }
  // elipsy ładowania
  for (let i = 6; i <= 8; i++) {
    const E = UN[i];
    const el = ellipseTsl(u, v, E.x, E.y);
    const curv = min(E.x, E.y).mul(min(E.x, E.y)).div(max(E.x, E.y));
    const rg = ridgeTsl(el.d, max(ringCore, ringMin), minR, U12.y.mul(E.w), zpx, gMax, curv);
    ou.addAssign(rg.off.mul(el.nu));
    ov.addAssign(rg.off.mul(el.nv));
    mist.addAssign(U12.x.mul(E.w).mul(rg.core.add(rg.halo.mul(0.15))));
  }
  // fala kopu / zatrzymania
  {
    const el = ellipseTsl(u, v, U9.x, U9.x);
    const rg = ridgeTsl(el.d, max(ringCore.mul(1.4), ringMin), minR, U12.y.mul(U9.z), zpx, gMax, U9.x);
    ou.addAssign(rg.off.mul(el.nu));
    ov.addAssign(rg.off.mul(el.nv));
    mist.addAssign(U12.x.mul(U9.z).mul(rg.core.add(rg.halo.mul(0.15))));
  }
  // maska kadłuba
  const dh = max(abs(u).sub(hl), av.sub(hw));
  const hm = sm01(0.0, hw.mul(0.6), dh);
  const fu = u.sub(U10.x).div(U10.y);
  const fv = v.div(UN[13].x);
  const flash = U10.z.mul(exp(fu.mul(fu).add(fv.mul(fv)).mul(-0.5)));
  return vec4(ou.mul(hm), ov.mul(hm), mist.mul(hm), flash);
});

// Wspólny wierzchołek kwadu: (u, v) z położenia w kwadzie, pozycja lokalna sceny = u · c + v · n (osie gry → y sceny = −y).
function quadVertex(vUV) {
  return Fn(() => {
    const q = positionGeometry.xy.mul(2.0);
    const u = q.x.mul(uHalf.x);
    const v = q.y.mul(uHalf.y);
    vUV.assign(vec2(u, v));
    const gx = u.mul(uC.x).sub(v.mul(uC.y));
    const gy = u.mul(uC.y).add(v.mul(uC.x));
    return vec3(gx, gy.negate(), 0.0);
  })();
}

function makeDistMaterial() {
  const vUV = varyingProperty('vec2', 'vWakeUV');
  const m = new NodeMaterial();
  m.name = 'WarpWakeDist';
  m.positionNode = quadVertex(vUV);
  m.fragmentNode = Fn(() => {
    const f = wakeField(vUV.x, vUV.y);
    // px płaszczyzny (wzdłuż u, v) → osie gry (n = (−cy, cx)) → osie sceny (y w górę) → ekran (pion × cos pochylenia)
    const gx = f.x.mul(uC.x).sub(f.y.mul(uC.y));
    const gy = f.x.mul(uC.y).add(f.y.mul(uC.x));
    const e = min(min(screenUV.x, float(1.0).sub(screenUV.x)), min(screenUV.y, float(1.0).sub(screenUV.y)));
    const edge = sm01(0.0, uEdge, e);
    return vec4(vec2(gx, gy.negate().mul(UN[0].w)).mul(edge), 0.0, 0.0);
  })();
  m.transparent = true;
  m.depthTest = false;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.fog = false;
  m.lights = false;
  m.premultipliedAlpha = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}

function makeMistMaterial() {
  const vUV = varyingProperty('vec2', 'vWakeMistUV');
  const m = new NodeMaterial();
  m.name = 'WarpWakeMist';
  m.positionNode = quadVertex(vUV);
  m.fragmentNode = Fn(() => {
    const f = wakeField(vUV.x, vUV.y);
    const rgb = uMistColor.mul(f.z).add(uFlashColor.mul(f.w));
    return vec4(rgb, 1.0);
  })();
  m.transparent = true;
  m.depthTest = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.fog = false;
  m.lights = false;
  blendAddytywnePremul(m);
  return m;
}

/* ---------------------------------------------------------------- strugi ---- */
// Tor strugi: u = (fract(u0 − faza · tempo) − ½) · rozpiętość, v = v0 · zasięg — faza w ROZPIĘTOŚCIACH (zmiana zoomu
// rozciąga wzór wokół statku), tempo strugi skwantowane do 1/256, więc zawinięcie fazy co 256 nie przesuwa żadnej strugi.
export const STREAK_PHASE_WRAP = 256;
const uS = {
  phase: uniform(0),                                // faza wzdłuż kursu [rozpiętości]
  span: uniform(new THREE.Vector2(1, 1)),           // rozpiętość zawijania wzdłuż kursu [j.], zasięg w poprzek [j.]
  len: uniform(1),                                  // długość smugi [j.]
  width: uniform(1),                                // szerokość [j.] (z px)
  bright: uniform(new THREE.Vector3(0, 0, 0)),      // jasność warstw pod / na / nad (z obwiednią)
  z: uniform(new THREE.Vector3(-300, -5, 250)),
  color: uniform(new THREE.Vector3(0.7, 0.88, 1.0))
};

/** Położenie strugi wzdłuż kursu [j.] (lustro CPU wzoru wierzchołka). */
export function streakAlongCpu(u0, speed, phase, span) {
  const x = u0 - phase * speed;
  return (x - Math.floor(x) - 0.5) * span;
}

function makeStreakMaterial(top) {
  const A = attribute('iStrA', 'vec4');   // v (−1..1), u0 (0..1), tempo [rozpiętości na rozpiętość fazy], warstwa (0, 1, 2)
  const B = attribute('iStrB', 'vec4');   // długość ×, jasność ×, —, —
  const vQ = varyingProperty('vec4', top ? 'vStrTopQ' : 'vStrQ');
  const m = new NodeMaterial();
  m.name = top ? 'WarpWakeStreakTop' : 'WarpWakeStreak';
  m.positionNode = Fn(() => {
    const q = positionGeometry.xy.mul(2.0);   // x: −1 … 1 wzdłuż smugi (+ ku dziobowi), y: w poprzek
    const layer = A.w;
    const isB = float(1.0).sub(step(0.5, layer));
    const isA = step(1.5, layer);
    const isP = float(1.0).sub(isB).sub(isA);
    const span = uS.span.x;
    const f = fract(A.y.sub(uS.phase.mul(A.z))).sub(0.5);
    const u0 = f.mul(span);
    const len = uS.len.mul(B.x).mul(isB.mul(0.7).add(isP).add(isA.mul(1.3)));
    const u = u0.add(q.x.mul(len).mul(0.5));
    const v = A.x.mul(uS.span.y).add(q.y.mul(uS.width).mul(0.5));
    const z = uS.z.x.mul(isB).add(uS.z.y.mul(isP)).add(uS.z.z.mul(isA));
    const br = uS.bright.x.mul(isB).add(uS.bright.y.mul(isP)).add(uS.bright.z.mul(isA)).mul(B.y);
    // zanik przy końcach zawijania (bez wskoku)
    const fade = float(1.0).sub(sm01(0.36, 0.5, abs(f)));
    vQ.assign(vec4(q.x, q.y, br.mul(fade), 0.0));
    const gx = u.mul(uC.x).sub(v.mul(uC.y));
    const gy = u.mul(uC.y).add(v.mul(uC.x));
    return vec3(gx, gy.negate(), z);
  })();
  m.fragmentNode = Fn(() => {
    const along = max(float(1.0).sub(vQ.x.mul(vQ.x)), 0.0);   // 0 na końcach
    const head = sm01(-1.0, 0.6, vQ.x);                          // przód (ku dziobowi) jaśniejszy — smuga płynie ku rufie
    const across = exp(vQ.y.mul(vQ.y).mul(-3.0));
    const k = along.mul(head.mul(0.7).add(0.3)).mul(across).mul(vQ.z);
    return vec4(uS.color.mul(k), 1.0);
  })();
  m.transparent = true;
  m.depthTest = !top;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.fog = false;
  m.lights = false;
  blendAddytywnePremul(m);
  return m;
}

let _plane = null;
function planeGeo() {
  if (!_plane) _plane = new THREE.PlaneGeometry(1, 1);
  return _plane;
}

function streakGeometry(list) {
  const base = planeGeo();
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(base.index);
  g.setAttribute('position', base.getAttribute('position'));
  const n = Math.max(1, list.length);
  const arr = new Float32Array(n * 8);
  for (let i = 0; i < list.length; i++) arr.set(list[i], i * 8);
  const buf = new THREE.InstancedInterleavedBuffer(arr, 8, 1);
  g.setAttribute('iStrA', new THREE.InterleavedBufferAttribute(buf, 4, 0));
  g.setAttribute('iStrB', new THREE.InterleavedBufferAttribute(buf, 4, 4));
  g.instanceCount = list.length;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

/** Strugi warstwy (czyste — fxRandom): [v, u0, tempo (wielokrotność 1/256), warstwa, długość ×, jasność ×, 0, 0]. */
export function buildStreakList(n, layer, speedMul, rnd = fxRandom) {
  const out = [];
  for (let i = 0; i < n; i++) {
    // gęściej przy osi kursu (statek i kilwater), rzadziej przy krawędziach
    const r = rnd.next() * 2 - 1;
    const v = Math.sign(r) * Math.pow(Math.abs(r), 1.25);
    const speed = Math.max(1, Math.round(speedMul * (0.8 + 0.4 * rnd.next()) * STREAK_PHASE_WRAP)) / STREAK_PHASE_WRAP;
    out.push([v, rnd.next(), speed, layer, 0.6 + 0.8 * rnd.next(), 0.5 + 0.9 * rnd.next(), 0, 0]);
  }
  return out;
}

/* ============================================================================
   MODUŁ
   ========================================================================== */
const _env = wakeEnvelope({ mode: 'idle' });
const _U = newWakeUniformArray();
const _f = { hl: 1, hw: 1, zpx: 1, cosTilt: 1, ampScale: 1, armLen: 1, armPhase: 0, flowPhase: 0 };
const _lamNow = { arm: 1, flowU: 1, flowV: 1, minR: 1, coreMin: 1, ringMin: 1 };

export const WakeFx = {
  tune: WAKE_TUNE,
  /** Warstwy (panel dema): refrakcja, poświata, strugi, ładowanie, kop, kilwater w locie, spiętrzenie, wyjście. */
  layers: { dist: true, mist: true, streaks: true, charge: true, kick: true, flight: true, bow: true, exit: true },
  stats: { armed: false, dist: false, env: _env },
  _built: false,
  _frame: null,
  _meshes: null,
  _ph: { arm: 0, flow: 0, streak: 0, lastT: -1 },

  init() {
    if (this._built) return true;
    if (!Core3D.isInitialized || !Core3D.scene) return false;
    const T = this.tune;
    this.distMesh = new THREE.Mesh(planeGeo(), makeDistMaterial());
    this.distMesh.name = 'WarpWake DIST';
    this.distMesh.layers.set(FX_DISTORT_LAYER);
    this.mistMesh = new THREE.Mesh(planeGeo(), makeMistMaterial());
    this.mistMesh.name = 'WarpWake poświata';
    this.mistMesh.layers.set(0);
    this.mistMesh.renderOrder = 5;
    const low = buildStreakList(T.streaksBelow, 0, T.streakSpeed.below).concat(buildStreakList(T.streaksPlane, 1, T.streakSpeed.plane));
    const high = buildStreakList(T.streaksAbove, 2, T.streakSpeed.above);
    this.streakMesh = new THREE.Mesh(streakGeometry(low), makeStreakMaterial(false));
    this.streakMesh.name = 'WarpWake strugi';
    this.streakTopMesh = new THREE.Mesh(streakGeometry(high), makeStreakMaterial(true));
    this.streakTopMesh.name = 'WarpWake strugi nad statkiem';
    this.streakTopMesh.renderOrder = 40;
    this._meshes = [this.distMesh, this.mistMesh, this.streakMesh, this.streakTopMesh];
    for (const m of this._meshes) {
      m.frustumCulled = false;
      m.visible = false;
      Core3D.scene.add(m);
    }
    Core3D.warmup?.add({ name: 'warp kilwater: refrakcja (DIST)', objects: () => [this.distMesh], layer: FX_DISTORT_LAYER, phase: 'loading' });
    Core3D.warmup?.add({ name: 'warp kilwater: poświata', objects: () => [this.mistMesh], layer: 0, phase: 'loading' });
    Core3D.warmup?.add({ name: 'warp kilwater: strugi', objects: () => [this.streakMesh, this.streakTopMesh], layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
    this._step = Core3D.addFxStep({ name: 'warp: kilwater', update: () => this._commit() });
    this._built = true;
    return true;
  },

  /**
   * Klatka (strona dema, przed Core3D.render). fr: { x, y — statek w pozie renderu [świat gry], course (albo angle) — kurs [rad],
   * hullLen, hullWid [j.], jump — faza skoku (wakeEnvelope), imageSpeed — prędkość obrazu wzdłuż kursu [j/s] (fazy wzoru),
   * camX, camY, zoom [px CSS / j.], tilt [rad], viewW, viewH [px CSS] }. null — nic.
   */
  setFrame(fr) { this._frame = fr; },

  _hide() {
    for (const m of this._meshes) if (m.visible) m.visible = false;
    this.stats.dist = false;
  },

  _commit() {
    if (!this._built) return;
    const fr = this._frame;
    this._frame = null;
    const T = this.tune;
    const Lr = this.layers;
    const ph = this._ph;
    const nowS = Core3D.frameNowMs() * 0.001;
    const dt = ph.lastT >= 0 ? Math.max(0, Math.min(0.1, nowS - ph.lastT)) : 0;
    ph.lastT = nowS;
    const jm = fr && fr.jump ? fr.jump : null;
    const mode = jm ? jm.mode : 'idle';
    const env = wakeEnvelope(jm || { mode: 'idle' }, _env, T);
    // warstwy panelu
    if (!Lr.charge) for (let i = 0; i < 3; i++) env.rings[i].amp = 0;
    if (mode === 'flight' && !Lr.kick) { env.waveAmp = 0; env.flash = 0; }
    if (mode === 'flight' && !Lr.flight) { env.arms = 0; env.flow = 0; env.bow = 0; }
    if (mode === 'exit' && !Lr.exit) { env.arms = 0; env.flow = 0; env.bow = 0; env.waveAmp = 0; env.flash = 0; }
    if (!Lr.bow) env.bow = 0;
    const hs = fr && fr.hyper === true ? T.hyperScale : null;
    if (hs) {
      for (let i = 0; i < 3; i++) env.rings[i].amp *= hs.rings;
      env.waveAmp *= hs.wave;
      env.flash *= hs.flash;
      env.streaks *= hs.streaks;
    }
    let anyRing = false;
    for (let i = 0; i < 3; i++) if (env.rings[i].amp > 1e-3) anyRing = true;
    const anyField = anyRing || env.arms > 1e-3 || env.bow > 1e-3 || env.waveAmp > 1e-3 || env.flash > 1e-3;
    const streaksOn = Lr.streaks && env.streaks > 1e-3;
    this.stats.armed = !!fr && (anyField || streaksOn);
    if (!fr || !this.stats.armed) { this._hide(); return; }
    const pxs = Number(Core3D.pxScale) > 0 ? Number(Core3D.pxScale) : 1;
    const zpx = Math.max(1e-9, fr.zoom * pxs);
    const bufH = (fr.viewH || 1080) * pxs;
    const bufW = (fr.viewW || 1920) * pxs;
    const ampScale = bufH / 1080;
    const cosT = Math.cos(fr.tilt || 0);
    const hl = Math.max(40, fr.hullLen * 0.5);
    const hw = Math.max(20, fr.hullWid * 0.5);
    // kwad: kadr w płaszczyźnie (pion / cos) z zapasem, wokół statku (kamera bywa odsunięta od statku)
    const halfDiag = 0.5 * Math.sqrt(bufW * bufW + (bufH / cosT) * (bufH / cosT)) / zpx;
    const ox = fr.camX - fr.x, oy = fr.camY - fr.y;
    const half = (halfDiag + Math.sqrt(ox * ox + oy * oy)) * 1.04;
    // fazy wzoru W OKRESACH: prędkość obrazu / długość wzoru tej klatki, z limitem aliasingu
    const vImg = Math.max(0, Number(fr.imageSpeed) || 0);
    const lam = wakeWavelengths(hl, zpx, ampScale, T, _lamNow);
    ph.arm = (ph.arm + Math.min(0.6 * vImg / lam.arm, T.aliasK) * dt) % 1;
    ph.flow = (ph.flow + Math.min(vImg / lam.flowU, T.aliasK) * dt) % 1;
    const span = 2 * half;
    ph.streak = (ph.streak + Math.min(vImg, T.streakMaxSpeed) / span * dt) % STREAK_PHASE_WRAP;
    _f.hl = hl; _f.hw = hw; _f.zpx = zpx; _f.cosTilt = cosT; _f.ampScale = ampScale;
    _f.armLen = halfDiag * T.armReach * (hs ? hs.reach : 1); _f.armPhase = ph.arm; _f.flowPhase = ph.flow;
    wakeUniformValues(env, _f, _U, T);
    if (hs) {
      _U[10][1] *= hs.flashSize; _U[13][0] *= hs.flashSize;
      _U[2][0] *= hs.refr; _U[5][3] *= hs.refr; _U[12][1] *= hs.refr;
      _U[3][2] *= hs.mist; _U[3][3] *= hs.mist; _U[10][3] *= hs.mist; _U[11][0] *= hs.mist; _U[12][0] *= hs.mist;
    }
    if (!Lr.mist) { _U[3][2] = 0; _U[3][3] = 0; _U[10][3] = 0; _U[11][0] = 0; _U[12][0] = 0; }
    for (let i = 0; i < WAKE_U_COUNT; i++) UN[i].value.set(_U[i][0], _U[i][1], _U[i][2], _U[i][3]);
    const course = Number.isFinite(fr.course) ? fr.course : fr.angle;   // oś kilwateru = kurs skoku
    uC.value.set(Math.cos(course), Math.sin(course));
    uHalf.value.set(half, half);
    uEdge.value = T.edgeFade;
    uMistColor.value.set(T.mistColor[0], T.mistColor[1], T.mistColor[2]);
    uFlashColor.value.set(T.flashColor[0], T.flashColor[1], T.flashColor[2]);
    // strugi
    uS.phase.value = ph.streak;
    uS.span.value.set(span, half * 0.95);
    uS.len.value = T.streakLen * hl * (0.35 + 0.65 * clamp01(Number(jm?.speedFrac) || 0));
    uS.width.value = T.streakWidthPx * ampScale / zpx;
    const sb = streaksOn ? env.streaks : 0;
    uS.bright.value.set(T.streakBright.below * sb, T.streakBright.plane * sb, T.streakBright.above * sb);
    uS.z.value.set(T.streakZ.below, T.streakZ.plane, T.streakZ.above);
    uS.color.value.set(T.streakColor[0], T.streakColor[1], T.streakColor[2]);
    // pozycje: duży offset w mesh.position (double), dane względem statku
    for (const m of this._meshes) m.position.set(fr.x, -fr.y, 0);
    this.mistMesh.position.z = T.mistZ;
    const distOn = Lr.dist && anyField;
    this.distMesh.visible = distOn;
    this.mistMesh.visible = anyField && (Lr.mist || env.flash > 1e-3);
    this.streakMesh.visible = streaksOn;
    this.streakTopMesh.visible = streaksOn;
    // Core3D liczy macierze sceny PRZED krokami efektów — bez odświeżenia ta klatka rysowałaby z macierzą poprzedniej
    for (const m of this._meshes) m.updateMatrixWorld();
    this.stats.dist = distOn;
    if (distOn) Core3D.setDistortLayerActive(true);
  }
};

// Dla testów: graf materiałów (WGSL w Node).
export const WakeFxInternals = Object.freeze({ makeDistMaterial, makeMistMaterial, makeStreakMaterial });
