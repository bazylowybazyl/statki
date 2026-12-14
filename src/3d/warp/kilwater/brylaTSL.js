// src/3d/warp/kilwater/brylaTSL.js — BRYŁA KILWATERA: wolumetryczny kilwater skoku wokół prawdziwego toru (TSL).
//
// Prototyp wyglądu: Gemini, „Napęd Alcubierre'a 3D — wolumetryczny kilwater przestrzeni” (2026-12-14; user po ocenie
// lejka etapu 1: „nie podobają mi się te puste przestrzenie i widoczne ścięcia — może prawdziwy efekt 3D?”, po prototypie:
// „dawaj do gry”). Przekład 1:1 jego passa `VolumetricWake3DShader` (GLSL → TSL): marsz promienia przez objętość
// w krzywoliniowym układzie (s, u, v) wzdłuż toru — czapa spiętrzenia przed dziobem (paraboloida), eliptyczny stożek
// Kelvina za rufą (z góry klin V, z boku i zza rufy bryła), fale Kelvina w środku, warkocz za dyszami, żyłki z szumu 3D
// (ridged multifractal), pochłanianie Beera-Lamberta i refrakcja tła z gradientu potencjału poprzecznie do kamery
// (rozszczepienie ×0,84 / ×1 / ×1,18). Stałe, barwy i progi — z prototypu, bez strojenia.
// RÓŻNICE WOBEC PROTOTYPU (geometria gry, nie wygląd):
//   • oś bryły = prawdziwa historia toru (bufor `uSlad`: pierścienie po długości łuku za środkiem kadłuba, jak lejek —
//     lejekSlad.js), nie idealny okrąg orbity; układ (s, u, v) z rzutu na ramkę toru (dwa przybliżenia indeksu pierścienia);
//   • marsz tylko wewnątrz obrysu (rura z pierścieni o promieniu otoczki prototypu, ściany TYLNE — jedna warstwa na
//     promień): wejście szukane po polu odległości obrysu od kamery, wyjście = fragment ściany tylnej; prototyp liczył
//     cały ekran w sferze ograniczającej;
//   • jednostki: współrzędne prototypu (okręt 7,6 j. długości, środek kadłuba w s = +0,5) = świat / kP,
//     kP = długość kadłuba gry / 7,6;
//   • tło = kopia sceny pod passem gry (`Core3D.kilwaterBackdrop`, jak tafla) — kadłuby rysuje pass gry PO bryle (nie są
//     łamane ani przykrywane); bez czapy ładowania, fali i błysku kopu prototypu.
// WEJŚCIE I WYJŚCIE W 3D (user 2026-12-14 po bryle: „popraw wyjście z warp — żeby nie było płaskiej linii 2D, tylko 3D od
// środka statku, i wir też 3D poziomy”; płaskie zastąpione: zasysanie i korytarz kursu tafli, drobiny gracza — wir zbierania,
// nić zwiastuna, ślad wlotu, snop): w tej samej objętości, tym samym szumem żyłek i tą samą paletą — (1) WIR: lejek wokół
// kadłuba z osią POZIOMĄ wzdłuż kursu (szeroki wylot za rufą, szyjka przed dziobem), spiralne ramiona krążą i zaciskają się
// z ładowaniem, po kopie gaśnie; (2) WIĄZKA od środka kadłuba wzdłuż kursu — w ładowaniu rośnie do punktu skoku (4,5 L),
// przy wyjściu sięga miejsca zatrzymania (zwiastun przylotu) i kurczy się z dolotem. Kształty — `BRYLA.wir` / `BRYLA.wiazka`.
// Uniformy od zer (pułapka 46); funkcje z layoutem płaskie (szum — pułapka 35); zmienne z typem ze stałej (pułapka 40).

import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, Break, Discard, abs, atan, clamp, cos, cross, dot, exp, float, floor, fract, int, length, max, min, mix, normalize, select,
  positionGeometry, pow, screenCoordinate, screenUV, sign, sin, sqrt, step, uniform, uniformArray, varyingProperty, vec2, vec3,
  vec4, texture
} from 'three/tsl';
import { gs } from './kilwaterTSL.js';

const TAU = Math.PI * 2;

/** Strojenie bryły (geometria i marsz — nie wygląd; wygląd to stałe prototypu w shaderze). */
export const BRYLA = Object.freeze({
  pierscienie: 128,          // pierścieni obrysu wzdłuż toru
  wokol: 32,                 // odcinków wokół osi
  gestosc: 1.6,              // pierścienie gęściej przy statku (odległość ∝ t^gestosc)
  kroki: 48,                 // kroków marszu wewnątrz obrysu (prototyp: 68 w całej sferze ograniczającej)
  szukanie: 10,              // kroków szukania wejścia (pole odległości obrysu)
  dlugoscOkretu: 7.6,        // długość okrętu prototypu [j. prototypu]
  srodekKadluba: 0.5,        // środek kadłuba w s prototypu (dziób +4,3, rufa −3,3)
  czolo: 6.1,                // przód obrysu [s prototypu]: czapa 4,65 + grubość
  zapasOgona: 4.0,           // obrys za końcem śladu (miękkie gaśnięcie) [j. prototypu]
  zapasPromienia: 1.06,      // obrys szerszy od otoczki
  // stan prototypu (dynamika jak w nim): koniec śladu rośnie z prędkością okrętu prototypu (0,255 rad/s × 84) do 115° łuku
  narastanie: 0.255 * 84,    // [j. prototypu / s]
  ogon: 115 * Math.PI / 180 * 84,
  // wir ładowania (oś wzdłuż kursu) [j. prototypu, s od środka okrętu prototypu]: wylot za rufą → szyjka przed dziobem
  wir: Object.freeze({ wylot: -5.5, szyjka: 7.0, rWylot: 6.0, rSzyjka: 0.7, ramiona: 5, skret: 0.35, zacisk: 0.3 }),
  // wiązka od środka kadłuba [j. prototypu]
  wiazka: Object.freeze({ r: 0.32, halo: 2.6 }),
  punktSkoku: 4.5 * 7.6       // punkt skoku gry: 4,5 L przed środkiem kadłuba [j. prototypu]
});

/**
 * Rozchylenie ogona (user 2026-12-14: „węższy tył — wali za szeroko”): stożek prototypu rośnie liniowo z odległością
 * za rufą (szerokość ∝ sB), więc przy ogonie ~22 długości kadłuba wachlarz miał ~9 długości szerokości. Szerokość liczona
 * z g(sB) = sB / (1 + k · sB): przy rufie jak prototyp, dalej dąży do 1 / k [j. prototypu]. Klucze = przełącznik w grze
 * „Ogon bryły skoku” (`src/gra/naped/obrazSkoku.js`); `szeroki` (k = 0) — prototyp bez zmian.
 */
export const BRYLA_OGON = Object.freeze({ waski: 1 / 10, sredni: 1 / 24, szeroki: 0 });
export const BRYLA_OGON_DOMYSLNY = 'sredni';

/** g(sB) — „droga rozchylenia” za rufą [j. prototypu] przy zbiegu k (lustro shadera). */
export function rozchylOgona(sB, k = 0) {
  return sB / (1 + k * sB);
}

/** Promień lejka wiru w miejscu s [j. prototypu] przy zacisku c (0…1) — lustro shadera. */
export function promienWiru(s, c = 0) {
  const W = BRYLA.wir;
  const t = Math.min(1, Math.max(0, (s - W.wylot) / (W.szyjka - W.wylot)));
  return (W.rWylot + (W.rSzyjka - W.rWylot) * t) * (1 + W.zacisk * (1 - c));
}

/**
 * Promień obrysu w miejscu s [j. prototypu] (lustro CPU): otoczka prototypu (stożek ellipR < 1,85 i czapa dziobowa),
 * wir ładowania (`wir` > 0: lejek + 3 σ) i wiązka (`wiazkaDo` — koniec wiązki w s; promień z halo).
 */
export function promienObrysu(s, cieplo = 1, wir = 0, zacisk = 0, wiazkaDo = -1e9, zbieg = 0) {
  let r = promienOtoczki(s, cieplo, zbieg);
  const W = BRYLA.wir;
  if (wir > 0.002 && s > W.wylot - 2 && s < W.szyjka + 2.5) {
    const rf = promienWiru(s, zacisk);
    r = Math.max(r, (rf + 3 * (0.45 + 0.12 * rf)) * BRYLA.zapasPromienia);
  }
  if (s > BRYLA.srodekKadluba - 1 && s < wiazkaDo + 2.5) r = Math.max(r, BRYLA.wiazka.r * BRYLA.wiazka.halo * 2.2);
  return r;
}

/** Promień otoczki prototypu w miejscu s [j. prototypu] (lustro CPU): stożek ellipR < 1,85 (rozchylenie ze zbiegiem
 *  ogona `zbieg` — `BRYLA_OGON`) i czapa dziobowa. */
export function promienOtoczki(s, cieplo = 1, zbieg = 0) {
  const sB = 3.4 - s;
  let r = 0;
  if (sB > 0) r = 1.85 * (0.62 + rozchylOgona(sB, zbieg) * 0.212);
  // czapa: powierzchnia s = 4,65 − 0,25 r² (+ grubość ~1,4), rozlewa się do r ≈ 9,8 (exp(−0,048 r²) ≈ 0,01), gaśnie za −8,5
  if (cieplo > 0.01 && s > -8.5) {
    const rc = Math.sqrt(Math.max(0, (4.65 + 1.4 - s) / 0.25));
    r = Math.max(r, Math.min(rc, 9.8));
  }
  return r * BRYLA.zapasPromienia;
}

/** Uniformy bryły. Od zer (pułapka 46). */
export const UB = {
  // [0, N): środek pierścienia (xyz względem początku siatki, j. świata) + s prototypu; [N, 2N): styczna + promień obrysu [j. prot.]
  uSlad: uniformArray(Array.from({ length: BRYLA.pierscienie * 2 }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName('brylaSlad'),
  uCamL: uniform(new THREE.Vector3(0, 0, 0)),     // kamera względem początku siatki [j. świata]
  uCamRight: uniform(new THREE.Vector3(0, 0, 0)), // osie kamery w scenie (refrakcja w płaszczyźnie kamery)
  uCamUp: uniform(new THREE.Vector3(0, 0, 0)),
  uKP: uniform(0),                                // j. świata na j. prototypu
  uOdl0: uniform(0),                              // odległość pierwszego pierścienia za środkiem kadłuba [j. prot.]
  uOdl1: uniform(0),                              // … ostatniego
  // stan prototypu
  uTrailHeadBack: uniform(0),
  uTrailTailBack: uniform(0),
  uWarpFactor: uniform(0),
  uFlowPhase: uniform(0),
  uUserRefraction: uniform(0),
  uUserWake: uniform(0),
  // wejście i wyjście w 3D: wir ładowania (siła, zacisk, faza obrotu) i wiązka od środka kadłuba (siła, koniec w s prototypu)
  uWir: uniform(0),
  uWirZacisk: uniform(0),
  uWirFaza: uniform(0),
  uWiazka: uniform(0),
  uWiazkaDo: uniform(0),
  // zbieg ogona k (`BRYLA_OGON`): szerokość stożka z g(sB) = sB / (1 + k · sB); 0 — prototyp
  uOgonZbieg: uniform(0)
};

/** g(sB) w shaderze (wklejana): zmienna z typem ze stałej (pułapka 40). */
function rozchylOgonaTSL(sBehind) {
  const g = float(0.0).toVar();
  g.assign(sBehind.div(float(1.0).add(sBehind.mul(UB.uOgonZbieg))));
  return g;
}

// ---- szum prototypu: hash3 (wklejany), vnoise3 (layout, czysta), ridgedVeins3D (wklejany: faza przepływu z uniformu) ----
const hash3 = (p0) => {
  const p = fract(p0.mul(vec3(0.1031, 0.1030, 0.0973))).toVar();
  p.addAssign(dot(p, p.yxz.add(33.33)));
  return fract(p.x.add(p.y).mul(p.z));
};
const vnoise3 = Fn(([x]) => {
  const i = vec3(0.0).toVar();
  i.assign(floor(x));
  const f = vec3(0.0).toVar();
  f.assign(fract(x));
  f.assign(f.mul(f).mul(float(3.0).sub(f.mul(2.0))));
  const n000 = hash3(i);
  const n100 = hash3(i.add(vec3(1.0, 0.0, 0.0)));
  const n010 = hash3(i.add(vec3(0.0, 1.0, 0.0)));
  const n110 = hash3(i.add(vec3(1.0, 1.0, 0.0)));
  const n001 = hash3(i.add(vec3(0.0, 0.0, 1.0)));
  const n101 = hash3(i.add(vec3(1.0, 0.0, 1.0)));
  const n011 = hash3(i.add(vec3(0.0, 1.0, 1.0)));
  const n111 = hash3(i.add(vec3(1.0, 1.0, 1.0)));
  const nx00 = mix(n000, n100, f.x);
  const nx10 = mix(n010, n110, f.x);
  const nx01 = mix(n001, n101, f.x);
  const nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}).setLayout({ name: 'brylaSzum3', type: 'float', inputs: [{ name: 'x', type: 'vec3' }] });

// mat3 GLSL prototypu (kolumny): rot · p = c0 · p.x + c1 · p.y + c2 · p.z
const ROT_C0 = vec3(0.80, -0.48, 0.36), ROT_C1 = vec3(0.48, 0.85, 0.22), ROT_C2 = vec3(-0.36, 0.22, 0.91);
function ridgedVeins3D(p0) {
  const p = vec3(0.0).toVar();
  p.assign(p0);
  const sum = float(0.0).toVar();
  const F = UB.uFlowPhase;
  let amp = 0.56;
  for (let o = 0; o < 4; o++) {
    const n = float(0.0).toVar();
    n.assign(vnoise3(p));
    const ridge = float(0.0).toVar();
    ridge.assign(float(1.0).sub(abs(n.mul(2.0).sub(1.0))));
    sum.addAssign(ridge.mul(ridge).mul(ridge).mul(amp));
    if (o < 3) {
      p.assign(ROT_C0.mul(p.x).add(ROT_C1.mul(p.y)).add(ROT_C2.mul(p.z)).mul(2.12)
        .add(vec3(F.mul(0.14), F.mul(-0.19), F.mul(0.11))));
    }
    amp *= 0.5;
  }
  return sum;
}

/** Otoczka prototypu (evaluateWakeEnvelope): (s, u, v) → vec2(obwiednia, potencjał refrakcji). Wklejana. */
function obwiednia(suv) {
  const s = suv.x, u = suv.y, v = suv.z;
  const env = float(0.0).toVar();
  const refr = float(0.0).toVar();
  const tailLimit = UB.uTrailTailBack.add(4.0);
  If(s.lessThanEqual(7.5).and(s.greaterThanEqual(tailLimit.negate())), () => {
    // 1. czapa spiętrzenia przed dziobem
    If(s.greaterThan(-9.0).and(UB.uWarpFactor.greaterThan(0.01)), () => {
      const v138 = v.mul(1.38);
      const rBowSq = float(0.0).toVar();
      rBowSq.assign(u.mul(u).add(v138.mul(v138)));
      const dBow = s.sub(float(4.65).sub(rBowSq.mul(0.25)));
      const spread = exp(rBowSq.mul(-0.048)).mul(gs(-8.5, 1.5, s));
      const bowShell = float(0.0).toVar();
      bowShell.assign(exp(dBow.mul(dBow).div(-0.42)).mul(spread).mul(UB.uWarpFactor));
      env.addAssign(bowShell.mul(1.15));
      refr.addAssign(bowShell.mul(1.45));
    });
    // 2. eliptyczny stożek Kelvina za rufą
    const sBehind = float(0.0).toVar();
    sBehind.assign(float(3.4).sub(s));
    If(sBehind.greaterThan(0.0).and(UB.uTrailTailBack.greaterThan(UB.uTrailHeadBack.add(0.2))), () => {
      const H = UB.uTrailHeadBack;
      const headFade = gs(H, H.add(3.2).add(H.mul(0.15)), sBehind);
      const tailNorm = clamp(UB.uTrailTailBack.sub(sBehind).div(max(12.0, UB.uTrailTailBack.mul(0.58))), 0.0, 1.0);
      const tailFade = pow(gs(0.0, 1.0, tailNorm), 1.45);
      const alongMask = float(0.0).toVar();
      alongMask.assign(headFade.mul(tailFade));
      If(alongMask.greaterThan(0.001), () => {
        const rozB = rozchylOgonaTSL(sBehind);
        const nu = u.div(float(0.62).add(rozB.mul(0.212)));
        const nv = v.div(float(0.44).add(rozB.mul(0.118)));
        const ellipR = float(0.0).toVar();
        ellipR.assign(length(vec2(nu, nv)));
        If(ellipR.lessThan(1.85), () => {
          const shellSigma = float(0.20).add(float(0.09).div(float(1.0).add(sBehind.mul(0.045))));
          const om = ellipR.sub(1.0).div(shellSigma);
          const outerMantle = float(0.0).toVar();
          outerMantle.assign(exp(om.mul(om).negate()));
          const horizRatio = abs(nu).div(max(ellipR, 0.001));
          const wingAccent = float(0.74).add(horizRatio.mul(horizRatio).mul(0.42));
          const insideVolume = gs(1.18, 0.72, ellipR);
          const coreR2 = u.mul(u).add(v.mul(v));
          const slip = float(0.0).toVar();
          slip.assign(exp(coreR2.negate().div(float(0.75).add(rozB.mul(0.085)))).mul(exp(sBehind.mul(-0.014))));
          env.addAssign(alongMask.mul(outerMantle.mul(wingAccent).add(insideVolume.mul(0.58)).add(slip.mul(0.95))));
          const lensDome = gs(1.38, 0.15, ellipR);
          refr.addAssign(alongMask.mul(outerMantle.mul(0.95).add(lensDome.mul(0.85)).add(slip.mul(0.65))));
        });
      });
    });
  });
  const ww = wejscieWyjscie(suv, false);
  env.addAssign(ww.env);
  refr.addAssign(ww.refr);
  return vec2(env, refr);
}

/**
 * Wir ładowania i wiązka: (s, u, v) → { env (obwiednia), refr (potencjał refrakcji), dens (gęstość), vein (żyłki) }.
 * `zSzumem` — gęstość i żyłki (pełna próbka); bez — tylko obwiednia i potencjał (gradient refrakcji). Wklejana.
 */
function wejscieWyjscie(suv, zSzumem) {
  const s = suv.x, u = suv.y, v = suv.z;
  const env = float(0.0).toVar();
  const refr = float(0.0).toVar();
  const dens = float(0.0).toVar();
  const vein = float(0.0).toVar();
  const W = BRYLA.wir, B = BRYLA.wiazka;
  const r2 = float(0.0).toVar();
  r2.assign(u.mul(u).add(v.mul(v)));
  // (1) WIR: lejek wokół osi kursu — powłoka o promieniu rf(s), spiralne ramiona krążące z fazą
  If(UB.uWir.greaterThan(0.002).and(s.greaterThan(W.wylot - 2.0)).and(s.lessThan(W.szyjka + 2.5)), () => {
    const t = clamp(s.sub(W.wylot).div(W.szyjka - W.wylot), 0.0, 1.0);
    const rf = float(0.0).toVar();
    rf.assign(mix(float(W.rWylot), float(W.rSzyjka), t).mul(float(1.0).add(float(1.0).sub(UB.uWirZacisk).mul(W.zacisk))));
    const r = sqrt(r2);
    const sig = float(0.45).add(rf.mul(0.12));
    const dr = r.sub(rf).div(sig);
    const powloka = float(0.0).toVar();
    powloka.assign(exp(dr.mul(dr).negate()).mul(gs(W.wylot - 2.0, W.wylot, s)).mul(gs(W.szyjka + 2.5, W.szyjka, s)).mul(UB.uWir));
    // ramiona: kąt wokół osi skręcony wzdłuż s (spirala), obracany fazą; cos(N · kąt) przy całkowitym N — bez szwu na ±π
    const a = s.mul(W.skret).add(UB.uWirFaza);
    const ca = cos(a), sa = sin(a);
    const ur = u.mul(ca).sub(v.mul(sa)), vr = u.mul(sa).add(v.mul(ca));
    const kat = float(0.0).toVar();
    kat.assign(atan2Bezpieczny(vr, ur));
    const ram = float(0.0).toVar();
    ram.assign(pow(float(0.5).add(cos(kat.mul(W.ramiona)).mul(0.5)), 3.0));
    env.addAssign(powloka.mul(0.9));
    refr.addAssign(powloka.mul(1.1));
    if (zSzumem) {
      const zyl = float(0.0).toVar();
      zyl.assign(ridgedVeins3D(vec3(s.mul(0.5).sub(UB.uWirFaza.mul(0.6)), ur.mul(0.9), vr.mul(0.9))));
      dens.addAssign(powloka.mul(float(0.35).add(ram.mul(0.65))).mul(0.2));
      vein.addAssign(powloka.mul(float(0.25).add(ram.mul(float(0.7).add(zyl.mul(1.1))))));
    }
  });
  // (2) WIĄZKA: od środka kadłuba wzdłuż kursu do uWiazkaDo (rdzeń + halo), żyłki płyną do przodu
  If(UB.uWiazka.greaterThan(0.002).and(s.greaterThan(BRYLA.srodekKadluba - 1.0)).and(s.lessThan(UB.uWiazkaDo.add(2.5))), () => {
    const wzd = float(0.0).toVar();
    wzd.assign(gs(BRYLA.srodekKadluba - 1.0, BRYLA.srodekKadluba + 1.0, s).mul(gs(UB.uWiazkaDo.add(2.5), UB.uWiazkaDo.sub(1.5), s)).mul(UB.uWiazka));
    const rdzen = float(0.0).toVar();
    rdzen.assign(exp(r2.div(B.r * B.r).negate()).mul(wzd));
    const halo = exp(r2.div((B.r * B.halo) * (B.r * B.halo)).negate()).mul(wzd);
    env.addAssign(rdzen.add(halo.mul(0.4)));
    refr.addAssign(halo.mul(0.7));
    if (zSzumem) {
      const zyl = float(0.0).toVar();
      zyl.assign(ridgedVeins3D(vec3(s.mul(0.3).sub(UB.uFlowPhase.mul(1.6)), u.mul(1.6), v.mul(1.6))));
      dens.addAssign(rdzen.mul(0.5).add(halo.mul(0.06)));
      vein.addAssign(rdzen.mul(float(1.1).add(zyl.mul(0.8))).add(halo.mul(zyl).mul(0.45)));
    }
  });
  return { env, refr, dens, vein };
}

/** atan2 bez osobliwości w zerze (WGSL atan2(0, 0) — wynik nieokreślony). */
function atan2Bezpieczny(y, x) {
  return atan(y, select(abs(x).lessThan(1e-6).and(abs(y).lessThan(1e-6)), float(1e-6), x));
}

/** Gęstość i barwa (sampleVolumetricWake3D, bez ładowania i fali kopu): (s, u, v) → vec4(rgb, sigma). Wklejana. */
function probkaObjetosci(suv) {
  const s = suv.x, u = suv.y, v = suv.z;
  const density = float(0.0).toVar();
  const vein = float(0.0).toVar();
  const sBehind = float(0.0).toVar();
  sBehind.assign(max(0.0, float(3.4).sub(s)));
  const rozB = rozchylOgonaTSL(sBehind);
  const nu = u.div(float(0.62).add(rozB.mul(0.212)));
  const nv = v.div(float(0.44).add(rozB.mul(0.118)));
  const ellipR = float(0.0).toVar();
  ellipR.assign(length(vec2(nu, nv)));
  const F = UB.uFlowPhase;
  const veinCoord = vec3(0.0).toVar();
  veinCoord.assign(vec3(
    sBehind.mul(0.23).sub(F.mul(1.42)),
    u.mul(0.82).sub(sign(u).mul(rozB).mul(0.14)),
    v.mul(1.05).sub(sign(v).mul(rozB).mul(0.08))
  ));
  const veins = float(0.0).toVar();
  veins.assign(ridgedVeins3D(veinCoord));
  const fineVeins = float(0.0).toVar();
  fineVeins.assign(ridgedVeins3D(veinCoord.mul(2.18).add(vec3(4.1, -2.3, 1.7))));
  // A) czapa spiętrzenia
  If(s.greaterThan(-8.5).and(UB.uWarpFactor.greaterThan(0.01)), () => {
    const v138 = v.mul(1.38);
    const rBowSq = float(0.0).toVar();
    rBowSq.assign(u.mul(u).add(v138.mul(v138)));
    const dBow = float(0.0).toVar();
    dBow.assign(s.sub(float(4.65).sub(rBowSq.mul(0.25))));
    const spread = float(0.0).toVar();
    spread.assign(exp(rBowSq.mul(-0.048)).mul(gs(-8.5, 1.5, s)));
    const bowShell = exp(dBow.mul(dBow).div(-0.36)).mul(spread).mul(UB.uWarpFactor);
    const de = dBow.add(0.95);
    const bowEcho = exp(de.mul(de).div(-0.48)).mul(spread).mul(0.42).mul(UB.uWarpFactor);
    density.addAssign(bowShell.mul(0.36).add(bowEcho.mul(0.16)));
    vein.addAssign(bowShell.mul(float(0.95).add(fineVeins.mul(0.65))).add(bowEcho.mul(0.45)));
  });
  // B) bryła kilwateru za okrętem
  If(sBehind.greaterThan(0.0).and(ellipR.lessThan(1.80)), () => {
    const H = UB.uTrailHeadBack;
    const headFade = gs(H, H.add(3.2).add(H.mul(0.15)), sBehind);
    const tailNorm = clamp(UB.uTrailTailBack.sub(sBehind).div(max(12.0, UB.uTrailTailBack.mul(0.58))), 0.0, 1.0);
    const alongMask = float(0.0).toVar();
    alongMask.assign(headFade.mul(pow(gs(0.0, 1.0, tailNorm), 1.45)));
    const shellSigma = float(0.19).add(float(0.08).div(float(1.0).add(sBehind.mul(0.045))));
    const om = ellipR.sub(1.0).div(shellSigma);
    const outerMantle = float(0.0).toVar();
    outerMantle.assign(exp(om.mul(om).negate()));
    const horizRatio = abs(nu).div(max(ellipR, 0.001));
    const wingAccent = float(0.0).toVar();
    wingAccent.assign(float(0.74).add(horizRatio.mul(horizRatio).mul(0.44)));
    const insideMask = float(0.0).toVar();
    insideMask.assign(gs(1.12, 0.82, ellipR).mul(gs(0.04, 0.26, ellipR)));
    const kc = float(0.5).add(cos(float(1.0).sub(ellipR).mul(float(10.5).add(sBehind.mul(0.18)))
      .sub(sBehind.mul(0.46)).add(F.mul(1.2))).mul(0.5));
    const kelvin3D = float(0.0).toVar();
    kelvin3D.assign(pow(kc, 2.8).mul(insideMask));
    const coreR2 = u.mul(u).add(v.mul(v));
    const aftMask = gs(1.0, -3.4, s);
    const slip = float(0.0).toVar();
    slip.assign(exp(coreR2.negate().div(float(0.68).add(rozB.mul(0.075)))).mul(aftMask).mul(exp(sBehind.mul(-0.015))));
    const distAtten = float(1.0).div(float(1.0).add(sBehind.mul(0.022)));
    const pv = float(0.0).toVar();
    pv.assign(pow(veins, 1.35));
    const pf = float(0.0).toVar();
    pf.assign(pow(fineVeins, 1.45));
    const wakeStruct = outerMantle.mul(wingAccent).mul(float(0.48).add(pv.mul(1.05)))
      .add(kelvin3D.mul(float(0.34).add(pf.mul(0.88))))
      .add(slip.mul(float(0.42).add(fineVeins.mul(0.92))))
      .add(insideMask.mul(0.16).mul(veins));
    density.addAssign(alongMask.mul(distAtten).mul(wakeStruct).mul(0.165));
    vein.addAssign(alongMask.mul(
      outerMantle.mul(wingAccent).mul(float(0.55).add(pow(veins, 1.3).mul(1.28)))
        .add(kelvin3D.mul(float(0.38).add(pf.mul(0.96))))
        .add(slip.mul(float(0.62).add(fineVeins.mul(0.95))))
    ));
  });
  const ww = wejscieWyjscie(suv, true);
  density.addAssign(ww.dens);
  vein.addAssign(ww.vein);
  density.mulAssign(UB.uUserWake);
  const foam = vein.mul(UB.uUserWake);
  const col = vec3(0.06, 0.34, 0.88).mul(gs(0.05, 0.52, foam)).mul(0.90)
    .add(vec3(0.22, 0.76, 1.00).mul(gs(0.36, 1.08, foam)).mul(1.22))
    .add(vec3(0.95, 0.99, 1.00).mul(gs(0.86, 1.82, foam)).mul(1.55));
  return vec4(col, density);
}

/**
 * Geometria obrysu: wierzchołek = (pierścień i, krok wokół j, 0); pozycję liczy shader z bufora śladu. Koniec śladu
 * zamyka denko (środek: (N − 1, −1)) — ściany tylne muszą zamykać obrys, inaczej promień wychodzący końcem rury nie ma
 * fragmentu; przód zamyka się sam (promień czapy na czole = 0).
 */
export function geometriaBryly(N = BRYLA.pierscienie, M = BRYLA.wokol) {
  const nv = N * (M + 1) + 1;
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < N; i++) for (let j = 0; j <= M; j++) {
    const o = (i * (M + 1) + j) * 3;
    pos[o] = i; pos[o + 1] = j; pos[o + 2] = 0;
  }
  const c = N * (M + 1);
  pos[c * 3] = N - 1; pos[c * 3 + 1] = -1; pos[c * 3 + 2] = 0;
  const idx = new Uint32Array((N - 1) * M * 6 + M * 3);
  let k = 0;
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * (M + 1) + j, b = a + 1, cc = a + (M + 1), d = cc + 1;
    // (a, b, c) — normalna na zewnątrz (θ od prawej burty ku górze, i wstecz toru)
    idx[k++] = a; idx[k++] = b; idx[k++] = cc;
    idx[k++] = b; idx[k++] = d; idx[k++] = cc;
  }
  // denko na końcu śladu: (środek, j, j + 1) — normalna wstecz toru (na zewnątrz)
  const r0 = (N - 1) * (M + 1);
  for (let j = 0; j < M; j++) { idx[k++] = c; idx[k++] = r0 + j; idx[k++] = r0 + j + 1; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

/**
 * Materiał bryły (graf RAZ na wariant ścian). `side` — THREE.FrontSide (kamera POZA obrysem: marsz od fragmentu ściany
 * przedniej do wyjścia z obrysu — szukane krokami po polu odległości; ściana przednia przechodzi test głębi także wtedy,
 * gdy bliska kula planety leży w obrysie — tylne ściany chowały się za jej brzegiem i bryła urywała się prosto wzdłuż
 * limbu) albo THREE.BackSide (kamera W obrysie: marsz od kamery do fragmentu ściany tylnej). Sterownik pokazuje jedną
 * z dwóch siatek. `backdrop` — Core3D.kilwaterBackdrop.texture.
 */
export function createBrylaMaterial(backdrop, side = THREE.FrontSide, N = BRYLA.pierscienie, M = BRYLA.wokol) {
  const przod = side !== THREE.BackSide;
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = przod ? 'kilwater: bryła' : 'kilwater: bryła (wnętrze)';
  m.transparent = false;                 // lista nieprzezroczystych (jak tafla); kolor zastępuje piksel (tło z kopii)
  m.depthWrite = false;
  m.depthTest = true;                    // planeta bliżej kamery zasłania bryłę
  m.side = przod ? THREE.FrontSide : THREE.BackSide;
  m.lights = false;
  m.fog = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.ZeroFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.premultipliedAlpha = false;

  const vPos = varyingProperty('vec3', 'vBrylaPos');   // punkt ściany względem początku siatki [j. świata]
  const vIdx = varyingProperty('float', 'vBrylaIdx');  // indeks pierścienia (pierwsze przybliżenie układu)
  const S = UB.uSlad;
  m.positionNode = Fn(() => {
    const i = int(positionGeometry.x);
    const A = vec4(0.0).toVar();
    A.assign(S.element(i));
    const Tv = vec4(0.0).toVar();
    Tv.assign(S.element(i.add(N)));
    const Tg = vec3(0.0).toVar();
    Tg.assign(normalize(Tv.xyz));
    const rh0 = cross(Tg, vec3(0.0, 0.0, 1.0));
    const Rh = vec3(0.0).toVar();
    Rh.assign(rh0.div(max(length(rh0), 1e-6)));
    const Bv = vec3(0.0).toVar();
    Bv.assign(cross(Rh, Tg));
    const th = positionGeometry.y.mul(TAU / M);
    const rad = step(0.0, positionGeometry.y).mul(Tv.w).mul(UB.uKP);   // środek denka (y = −1) — promień 0
    const p = vec3(0.0).toVar();
    p.assign(A.xyz.add(Rh.mul(cos(th)).add(Bv.mul(sin(th))).mul(rad)));
    vPos.assign(p);
    vIdx.assign(positionGeometry.x);
    return p;
  })();

  // ramka toru w indeksie pierścienia fi (float): środek [j. prot.], styczna, s, promień obrysu
  const rama = (fi) => {
    const f = clamp(fi, 0.0, N - 1.0);
    const i0 = int(floor(f));
    const i1 = int(min(floor(f).add(1.0), N - 1.0));
    const fr = f.sub(floor(f));
    const a = vec4(0.0).toVar();
    a.assign(mix(S.element(i0), S.element(i1), fr));
    const t = vec4(0.0).toVar();
    t.assign(mix(S.element(i0.add(N)), S.element(i1.add(N)), fr));
    return { a, t };
  };
  // indeks pierścienia dla s prototypu: odl = s. kadłuba − s; t = (odl − odl0) / (odl1 − odl0); fi = t^(1/gęstość)·(N−1)
  const indeksDlaS = (s) => {
    const t = clamp(float(BRYLA.srodekKadluba).sub(s).sub(UB.uOdl0).div(max(UB.uOdl1.sub(UB.uOdl0), 1e-6)), 0.0, 1.0);
    return pow(t, 1.0 / BRYLA.gestosc).mul(N - 1);
  };
  /** Punkt P [j. prot., względem początku] → { suv, R (promień obrysu), Tg, Rh, Bv, fi }. Dwa przybliżenia indeksu. */
  const uklad = (P, fiStart) => {
    const r0 = rama(fiStart);
    const T0 = normalize(r0.t.xyz);
    const s0 = r0.a.w.add(dot(P.sub(r0.a.xyz.div(UB.uKP)), T0));
    const fi = float(0.0).toVar();
    fi.assign(indeksDlaS(s0));
    const r1 = rama(fi);
    const Tg = vec3(0.0).toVar();
    Tg.assign(normalize(r1.t.xyz));
    const rh0 = cross(Tg, vec3(0.0, 0.0, 1.0));
    const Rh = vec3(0.0).toVar();
    Rh.assign(rh0.div(max(length(rh0), 1e-6)));
    const Bv = vec3(0.0).toVar();
    Bv.assign(cross(Rh, Tg));
    const d = vec3(0.0).toVar();
    d.assign(P.sub(r1.a.xyz.div(UB.uKP)));
    const suv = vec3(0.0).toVar();
    suv.assign(vec3(r1.a.w.add(dot(d, Tg)), dot(d, Rh), dot(d, Bv)));
    return { suv, R: r1.t.w, Tg, Rh, Bv, fi };
  };

  const bg = texture(backdrop, vec2(0.0, 0.0));
  const bgAt = (q) => bg.sample(clamp(q, 0.001, 0.999)).level(0);
  m.colorNode = Fn(() => {
    const kP = max(UB.uKP, 1e-6);
    const cam = vec3(0.0).toVar();
    cam.assign(UB.uCamL.div(kP));
    const Pf = vec3(0.0).toVar();
    Pf.assign(vPos.div(kP));
    const toF = Pf.sub(cam);
    const tFrag = float(0.0).toVar();
    tFrag.assign(length(toF));
    const rd = vec3(0.0).toVar();
    rd.assign(toF.div(max(tFrag, 1e-6)));
    // granice obrysu wzdłuż osi [s prototypu]: przód i koniec
    const sPrzod = float(BRYLA.srodekKadluba).sub(UB.uOdl0);
    const sKoniec = float(BRYLA.srodekKadluba).sub(UB.uOdl1);
    // pole odległości obrysu (rura o promieniu R(s), zamknięta w [sKoniec, sPrzod]): > 0 poza, < 0 wewnątrz
    const t = float(0.0).toVar();
    const fi = float(0.0).toVar();
    fi.assign(vIdx);
    const tStart = float(0.0).toVar();
    const tExit = float(0.0).toVar();
    if (przod) {
      // 1. ściana przednia (kamera poza obrysem): wejście = fragment, wyjście — krokami po polu odległości do granicy
      tStart.assign(tFrag);
      t.assign(tFrag);
      Loop({ start: 0, end: BRYLA.szukanie * 2, type: 'int', condition: '<', name: 'bw' }, () => {
        const q = uklad(cam.add(rd.mul(t)), fi);
        fi.assign(q.fi);
        const d = float(0.0).toVar();
        d.assign(max(length(q.suv.yz).sub(q.R), max(sKoniec.sub(q.suv.x), q.suv.x.sub(sPrzod))));
        If(d.greaterThan(0.0).and(t.greaterThan(tFrag.add(q.R.mul(0.05)))), () => { Break(); });
        t.addAssign(max(d.negate(), q.R.mul(0.06).add(0.05)));
      });
      tExit.assign(t);
    } else {
      // 1. ściana tylna (kamera w obrysie albo przy nim): wejście — pole odległości od kamery, wyjście = fragment
      Loop({ start: 0, end: BRYLA.szukanie, type: 'int', condition: '<', name: 'bk' }, () => {
        const q = uklad(cam.add(rd.mul(t)), fi);
        fi.assign(q.fi);
        const d = float(0.0).toVar();
        d.assign(max(length(q.suv.yz).sub(q.R), max(sKoniec.sub(q.suv.x), q.suv.x.sub(sPrzod))));
        If(d.lessThan(q.R.mul(0.02).add(0.01)), () => { Break(); });
        t.addAssign(d);
        If(t.greaterThanEqual(tFrag), () => { Break(); });
      });
      tExit.assign(tFrag);
      tStart.assign(min(t, tFrag));
    }
    const span = tExit.sub(tStart);
    // 2. marsz Beera-Lamberta z gradientem refrakcji w płaszczyźnie kamery
    const STEPS = BRYLA.kroki;
    const dt = float(0.0).toVar();
    dt.assign(span.div(STEPS));
    const px = screenCoordinate.xy;
    const jitter = fract(fract(px.x.mul(0.06711056).add(px.y.mul(0.00583715))).mul(52.9829189));
    const tt = float(0.0).toVar();
    tt.assign(tStart.add(jitter.mul(dt)));
    const light = vec3(0.0).toVar();
    const trans = float(1.0).toVar();
    const grad = vec2(0.0).toVar();
    const eps = 0.42;
    fi.assign(vIdx);
    If(span.greaterThan(0.05), () => {
      Loop({ start: 0, end: STEPS, type: 'int', condition: '<', name: 'bm' }, () => {
        If(tt.greaterThanEqual(tExit).or(trans.lessThan(0.015)), () => { Break(); });
        const q = uklad(cam.add(rd.mul(tt)), fi);
        fi.assign(q.fi);
        const env = vec2(0.0).toVar();
        env.assign(obwiednia(q.suv));
        If(env.x.greaterThan(0.003), () => {
          const smp = vec4(0.0).toVar();
          smp.assign(probkaObjetosci(q.suv));
          If(smp.w.greaterThan(0.0004), () => {
            const a = float(1.0).sub(exp(smp.w.negate().mul(dt)));
            light.addAssign(smp.xyz.mul(trans).mul(a));
            trans.mulAssign(float(1.0).sub(a));
          });
          If(env.y.greaterThan(0.006).and(UB.uUserRefraction.greaterThan(0.01)), () => {
            const dR = vec3(dot(UB.uCamRight, q.Tg), dot(UB.uCamRight, q.Rh), dot(UB.uCamRight, q.Bv)).mul(eps);
            const dU = vec3(dot(UB.uCamUp, q.Tg), dot(UB.uCamUp, q.Rh), dot(UB.uCamUp, q.Bv)).mul(eps);
            const pR = obwiednia(q.suv.add(dR)).y;
            const pU = obwiednia(q.suv.add(dU)).y;
            grad.addAssign(vec2(pR.sub(env.y), pU.sub(env.y)).div(eps).mul(dt).mul(trans));
          });
        });
        tt.addAssign(dt);
      });
    });
    // 3. kompozycja z tłem: refrakcja z rozszczepieniem (UV prototypu y w górę → screenUV y w dół)
    const off = vec2(0.0).toVar();
    off.assign(vec2(grad.x, grad.y.negate()).mul(0.022).mul(UB.uUserRefraction));
    const offLen = float(0.0).toVar();
    offLen.assign(length(off));
    If(offLen.greaterThan(0.055), () => { off.assign(off.div(offLen).mul(0.055)); });
    const base = vec3(0.0).toVar();
    base.assign(bgAt(screenUV).rgb);
    If(offLen.greaterThan(0.00015), () => {
      base.assign(vec3(
        bgAt(screenUV.add(off.mul(0.84))).r,
        bgAt(screenUV.add(off)).g,
        bgAt(screenUV.add(off.mul(1.18))).b
      ));
      base.addAssign(vec3(0.05, 0.24, 0.58).mul(clamp(offLen.mul(6.5), 0.0, 0.28)).mul(float(1.0).sub(trans.mul(0.5))));
    });
    If(trans.greaterThan(0.9995).and(offLen.lessThanEqual(0.00015)).and(length(light).lessThan(1e-5)), () => { Discard(); });
    return vec4(base.mul(trans).add(light), 1.0);
  })();
  return m;
}

/**
 * Siatki bryły na wspólnej geometrii: { przod (kamera poza obrysem), wnetrze (ściany tylne — kamera w obrysie) }; warstwę,
 * początek i widoczność ustawia sterownik (jedna z dwóch naraz). Rysowane przed taflą w passie `kilwater`.
 */
export function createBrylaMeshes(backdrop) {
  const geo = geometriaBryly();
  const przod = new THREE.Mesh(geo, createBrylaMaterial(backdrop, THREE.FrontSide));
  przod.name = 'kilwater: bryła';
  przod.frustumCulled = false;
  przod.renderOrder = -2e6;              // przed taflą (−1e6): kop i błysk tafli kładą się na bryle
  const wnetrze = new THREE.Mesh(geo, createBrylaMaterial(backdrop, THREE.BackSide));
  wnetrze.name = 'kilwater: bryła (wnętrze)';
  wnetrze.frustumCulled = false;
  wnetrze.renderOrder = -2e6;
  return { przod, wnetrze };
}

/** Jedna siatka (ściany przednie) — zgodność narzędzi i testów. */
export function createBrylaMesh(backdrop) { return createBrylaMeshes(backdrop).przod; }
