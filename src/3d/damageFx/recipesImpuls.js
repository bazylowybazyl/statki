// src/3d/damageFx/recipesImpuls.js
//
// RECEPTURY ZNISZCZEŃ — STYL „IMPULS” (drugi język obrazu obok stylu „Gaz” z recipes.js).
//
// „Gaz” opowiada zniszczenie długimi strugami (mgła, ogień, plazma lecą sekundami). „Impuls” robi odwrotnie: krótkie,
// gwałtowne zdarzenie ze ŚWIATŁA, poświaty (haze), REFRAKCJI, iskier i łuków — większość energii w pierwszej sekundzie —
// a potem cisza, w której uszkodzenie widać NA kadłubie (żar rany, iskrzenie, drżenie gorąca), nie w przestrzeni:
//   • rozszczelnienie — „szklany strumień”: powietrze jest przezroczyste, widać je tylko jako refrakcję płynącą z prądem
//     i brokat kryształków lodu; na starcie wybuch szronu;
//   • silnik — „zapaść i przepięcie”: pole kontencji zapada się do punktu (implozja refrakcji, łuki zbiegają do dyszy),
//     potem błysk z dużą poświatą i falą refrakcji, a po kadłubie biegnie czoło wyładowań;
//   • hardpoint — „grad żaru”: biały błysk i deszcz stopionego metalu dookoła, potem seria ostrych błysków amunicji
//     (jak petardy) bez płomieni.
// Żadnych strug gazu: z puli gazu idą tylko kryształki lodu (punkty). Reszta to pule efektów broni (blask, opar,
// iskry, łuki, odłamki, fale refrakcji), siatka świateł i źródła zniekształceń klatki (ctx.distort() —
// Core3D.fxDistortion(): implozja, gorące powietrze z kierunkiem).
//
// ctx jak w recipes.js + distort() → pole zniekształceń tej klatki albo null. Punkty i kierunki w ŚWIECIE GRY.

import { K } from '../weapons/gpuFx.js';
import { fxRandom } from '../fx/fxRandom.js';
import { JET } from './gasJet.js';
import { ventPressure, ventSurgeIn } from './ventModel.js';
import { HP_KIND } from './recipes.js';

const ICE = [0.80, 0.92, 1.18];
const STEEL = [0.40, 0.42, 0.47];
const FLASH0 = [2.8, 3.2, 3.8];
const FLASH1 = [0.5, 0.85, 1.6];
const MOLTEN = [3.4, 2.5, 1.3];
const TRACER = [4.4, 3.6, 2.0];
const ION = [1.6, 1.5, 3.0];
const GLOW_COLD = [0.26, 0.38, 0.56];
const GLOW_FIRE = [1.25, 0.50, 0.14];

/** Czas zapaści pola kontencji przed błyskiem [s]. */
export const PULSE_COLLAPSE = 0.22;
/** Prędkość czoła wyładowań po kadłubie [j./s]. */
const SURGE_SPEED = 1900;

function E(pool, kind, n, x, y, dx, dy) {
  return pool.begin(kind, fxRandom.round(n)).at(x, -y).dir(dx, -dy);
}

// ---------------------------------------------------------------------------------------------------------------
// ROZSZCZELNIENIE — „szklany strumień”

/**
 * Chwila zero: płyta puszcza. Ostry zimny błysk, fala refrakcji, wybuch szronu — tysiące kryształków lodu rzuconych
 * wachlarzem, które potem dryfują i migoczą w słońcu — krótki obłok kondensacji, wyrwane płyty.
 */
export function breachPulse(ctx, v) {
  const { jet, gpu, lights, look } = ctx;
  const R = v.radius;
  const S = v.scale;
  const I = look.intensity;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(30).life(0.06, 0.06).drag(6, 6).s0(0.5 * R, 0.5 * R).s1((2.2 + I) * R, (2.2 + I) * R)
    .colors(FLASH0, FLASH1).mix(18).fade(0.004, 2.3).grow(0.4).emit();
  lights.flash(x, y, 0.72, 0.86, 1.0, 12 * I * S, 420 * S + 200, 0.16, 2, 0, 40);
  E(gpu.dist, K.SHOCK, 1, x, y, nx, ny).offset(0.6 * R, 0.6 * R).life(0.42, 0.42).s0(0.6 * R, 0.6 * R).s1(10 * R, 10 * R).alpha(1.0, 1.0).fade(0.01, 1.1).emit();
  // obłok kondensacji: miękki opar, który rzednie w ułamku sekundy (to nie struga — tylko „puff” rozprężenia)
  E(gpu.add, K.VAPOR, 9, x, y, nx, ny).z(24).cone(0.95, 0.2).speed(220, 760).life(0.35, 0.75).drag(2.6, 2.6)
    .s0(1.1 * R, 1.8 * R).s1(5 * R, 8 * R).color(0.34, 0.43, 0.6).color1(0.04, 0.07, 0.15).mix(3).alpha(0.3, 0.5).fade(0.03, 1.6).grow(0.45).spin(0.7).emit();
  // wybuch szronu: kryształki lodu wachlarzem
  E(jet, JET.ICE, 1800 * Math.sqrt(S) * look.density * look.ice, x, y, nx, ny).z(24).cone(1.15, 0.25).speed(240, 1500).life(2.4, 5.0)
    .s0(1.6, 4.6).s1(1.6, 4.6).color(ICE[0], ICE[1], ICE[2]).color1(glowC(v, 0) * 0.5, glowC(v, 1) * 0.5, glowC(v, 2) * 0.5)
    .alpha(2.6, 7.0).grow(1.0).fade(0.01, 1.3).jitter(0.8 * R, 6).preAge(0.04)
    .spin(fxRandom.range(7, 19)).x01(0.5, v.seed).x23(3 * R, 1.2).emit();
  E(gpu.spark, K.SPARK, 40 * I * S * look.sparks, x, y, nx, ny).cone(0.95, 0.18).speed(180, 950).life(0.3, 0.95).drag(0.25, 0.25)
    .jitter(0.9 * R, 0).colors(MOLTEN).x01(18, 0.32).x23(0.06, 1.3).emit();
  E(gpu.debris, K.CHUNK, 9 * look.debris, x, y, nx, ny).cone(0.7, 0.18).speed(170, 600).life(3, 6).drag(0, 0)
    .jitter(0.7 * R, 0).s0(0.07 * R, 0.24 * R).s1(0.07 * R, 0.24 * R).color(0.6, 0.26, 0.08).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(7).x01(2.0, 0).emit();
}

const glowC = (v, k) => GLOW_COLD[k] + (GLOW_FIRE[k] - GLOW_COLD[k]) * v.fire;

/**
 * Upust — krok emitera: powietrze przezroczyste. Strumień widać jako REFRAKCJĘ płynącą z prądem (gorące powietrze
 * z kierunkiem — wzór płynie od otworu) i brokat kryształków lodu, który w niej drży; szczątki; łuna wnętrza na
 * poszyciu. Zwraca ciśnienie tej klatki.
 */
export function ventPulseStep(ctx, v, dt) {
  const { jet, gpu, lights, look } = ctx;
  const t = v.age;
  const p = ventPressure(v.prof, t);
  if (p < 0.01) return 0;
  const pc = p < 1 ? p : 1;
  const R = v.radius;
  const budget = ctx.budget > 0 ? ctx.budget : 1;
  const rate = Math.sqrt(v.scale) * look.density * budget * dt;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  // 1. szklany strumień: źródło refrakcji tuż za otworem, wydłużone z prądem; siła z ciśnieniem
  const D = ctx.distort ? ctx.distort() : null;
  if (D) {
    const L = (3.2 + 2.2 * pc) * R;
    D.heat(x + nx * L, y + ny * L, (2.4 + 1.2 * pc) * R, (5 + 10 * pc) * look.refraction, nx, ny, 3.6, 0.25, v.seed * 97);
  }
  // 2. brokat lodu: wąski, gęsty strumień migoczących kryształków — to on niesie obraz strugi na czarnym tle
  //    (refrakcję widać tylko na tle kadłuba i gwiazd); tempo ma podłogę, żeby słaba struga nie rwała się
  const spread = 0.2 + 0.22 * (1 - pc);
  const vk = 0.74 + 0.26 * pc;
  E(jet, JET.ICE, 2600 * (0.22 + 0.78 * p) * rate * look.ice, x, y, nx, ny).z(24).cone(spread, 0.22).speed(520 * vk, 1250 * vk).life(1.6, 3.8)
    .s0(1.6, 4.4).s1(1.6, 4.4).color(ICE[0], ICE[1], ICE[2]).color1(glowC(v, 0) * 0.5, glowC(v, 1) * 0.5, glowC(v, 2) * 0.5)
    .alpha(2.2, 6.2).grow(1.0).fade(0.015, 1.3).jitter(0.6 * R, 6).preAge(dt)
    .spin(fxRandom.range(7, 19)).x01(0.6, v.seed).x23(3 * R, 1.6).emit();
  // 2b. tchnienia: powietrze nie leci równo — wypada porcjami (przedział po przedziale), coraz rzadziej i słabiej;
  //     każde to krótki obłok kondensacji, wachlarz szronu, mały pierścień refrakcji i zimny błysk na poszyciu
  v.distAcc -= dt;
  if (v.distAcc <= 0) {
    v.distAcc = (0.13 + 0.55 * (1 - pc)) * fxRandom.range(0.7, 1.4);
    const k = (0.4 + 0.6 * pc) * budget;
    E(gpu.add, K.VAPOR, 3, x, y, nx, ny).z(24).cone(0.5, 0.2).speed(260 * vk, 760 * vk).life(0.25, 0.55).drag(2.4, 2.4)
      .s0(0.8 * R, 1.3 * R).s1(3.2 * R, 5.2 * R).color(0.3, 0.38, 0.55).color1(0.04, 0.07, 0.15).mix(3).alpha(0.2 * k, 0.36 * k).fade(0.03, 1.6).grow(0.45).spin(0.7).emit();
    E(jet, JET.ICE, 260 * Math.sqrt(v.scale) * k * look.density * look.ice, x, y, nx, ny).z(24).cone(0.55, 0.25).speed(300, 1300).life(1.8, 4.0)
      .s0(1.6, 4.6).s1(1.6, 4.6).color(ICE[0], ICE[1], ICE[2]).color1(0, 0, 0)
      .alpha(2.6, 7.0).grow(1.0).fade(0.01, 1.3).jitter(0.7 * R, 6).preAge(0.02)
      .spin(fxRandom.range(7, 19)).x01(0.5, v.seed + 0.2).x23(3 * R, 1.2).emit();
    E(gpu.dist, K.SHOCK, 1, x, y, nx, ny).offset(0.6 * R, 0.6 * R).life(0.24, 0.24).s0(0.5 * R, 0.5 * R).s1(4.6 * R, 4.6 * R).alpha(0.45 * k, 0.45 * k).fade(0.01, 1.1).emit();
    lights.flash(x, y, 0.72, 0.86, 1.0, 2.6 * k, 3 * R + 160, 0.1, 2, 0, 40);
  }
  // 3. szczątki wysysane strumieniem
  if (p > 0.3) {
    E(gpu.debris, K.CHUNK, 3.2 * p * rate * look.debris, x, y, nx, ny).cone(0.4, 0.18).speed(150, 480).life(3, 6).drag(0, 0)
      .jitter(0.5 * R, 0).s0(0.05 * R, 0.16 * R).s1(0.05 * R, 0.16 * R).color(0.02, 0.02, 0.03)
      .color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(7).x01(1.5, 0).emit();
  }
  // 4. łuna wnętrza na poszyciu
  const fl = 0.75 + 0.25 * Math.sin(t * 23 + v.seed * 40) * Math.sin(t * 9.7 + v.seed * 13);
  lights.point(x, y, glowC(v, 0) * look.glow, glowC(v, 1) * look.glow, glowC(v, 2) * look.glow, (1.0 + 3.0 * v.fire) * (0.35 + 0.65 * pc) * fl, 5 * R + 140, 30);
  // 5. puszcza kolejna gródź: drugi wybuch szronu i obłok
  if (ventSurgeIn(v.prof, t - dt, t) >= 0) {
    E(gpu.add, K.VAPOR, 6, x, y, nx, ny).z(24).cone(0.9, 0.2).speed(220, 700).life(0.35, 0.7).drag(2.6, 2.6)
      .s0(1.1 * R, 1.7 * R).s1(4.5 * R, 7 * R).color(0.3, 0.38, 0.55).color1(0.04, 0.07, 0.15).mix(3).alpha(0.25, 0.42).fade(0.03, 1.6).grow(0.45).spin(0.7).emit();
    E(jet, JET.ICE, 700 * Math.sqrt(v.scale) * look.density * look.ice, x, y, nx, ny).z(24).cone(1.0, 0.25).speed(260, 1350).life(2.2, 4.6)
      .s0(1.6, 4.6).s1(1.6, 4.6).color(ICE[0], ICE[1], ICE[2]).color1(0, 0, 0)
      .alpha(2.6, 7.0).grow(1.0).fade(0.01, 1.3).jitter(0.8 * R, 6).preAge(0.04)
      .spin(fxRandom.range(7, 19)).x01(0.5, v.seed + 0.4).x23(3 * R, 1.2).emit();
    E(gpu.dist, K.SHOCK, 1, x, y, nx, ny).offset(0.6 * R, 0.6 * R).life(0.34, 0.34).s0(0.6 * R, 0.6 * R).s1(7 * R, 7 * R).alpha(0.7, 0.7).fade(0.01, 1.1).emit();
  }
  return p;
}

// ---------------------------------------------------------------------------------------------------------------
// SILNIK — „zapaść i przepięcie”

/** Chwila zero: pole kontencji zaczyna się zapadać — jądro plazmy kurczy się do punktu. */
export function enginePulseStart(ctx, v) {
  const { gpu, lights } = ctx;
  const R = v.radius;
  const hot = v.pal.hot;
  E(gpu.add, K.GLOW, 1, v.x, v.y, v.nx, v.ny).z(32).life(PULSE_COLLAPSE, PULSE_COLLAPSE).s0(3.4 * R, 3.4 * R).s1(0.7 * R, 0.7 * R)
    .color(hot[0] * 0.8, hot[1] * 0.8, hot[2] * 0.8).color1(hot[0] * 1.3, hot[1] * 1.3, hot[2] * 1.3).mix(5).alpha(0.9, 0.9).fade(0.15, 0.2).grow(1.2).emit();
  lights.flash(v.x, v.y, v.pal.light[0], v.pal.light[1], v.pal.light[2], 7, 5 * R + 300, PULSE_COLLAPSE + 0.04, 0.5, 0.5, 45);
}

/** Błysk po zapaści: jądro, duża poświata, fala refrakcji z echem, iskry jonowe dookoła, stopiony metal dyszą, odłamki. */
function enginePulseBurst(ctx, v) {
  const { gpu, lights, look } = ctx;
  const R = v.radius;
  const S = v.scale;
  const I = look.intensity;
  const hot = v.pal.hot; const cool = v.pal.cool;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(32).life(0.1, 0.1).drag(6, 6).s0(1.2 * R, 1.2 * R).s1((6 + 2 * I) * R, (6 + 2 * I) * R)
    .color(hot[0] * 1.3, hot[1] * 1.3, hot[2] * 1.3).color1(cool[0] * 1.6, cool[1] * 1.6, cool[2] * 1.6).mix(14).fade(0.004, 2.2).grow(0.4).emit();
  // poświata: duża, miękka, w barwie silnika — rośnie od środka i gaśnie (ciało pod progiem bloomu)
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(31).life(0.95, 0.95).s0(5 * R, 5 * R).s1(24 * R, 24 * R)
    .color(cool[0] * 0.9, cool[1] * 0.9, cool[2] * 0.9).color1(cool[0] * 0.08, cool[1] * 0.08, cool[2] * 0.08).mix(2.2).alpha(0.4, 0.4).fade(0.02, 1.5).grow(0.32).emit();
  E(gpu.add, K.VAPOR, 12, x, y, nx, ny).z(30).cone(3.1, 0.2).speed(320, 1150).life(0.5, 1.1).drag(2.3, 2.3)
    .s0(2 * R, 3.5 * R).s1(9 * R, 15 * R).color(cool[0] * 0.8, cool[1] * 0.8, cool[2] * 0.8).color1(cool[0] * 0.12, cool[1] * 0.12, cool[2] * 0.12)
    .mix(2.5).alpha(0.28, 0.48).fade(0.03, 1.5).grow(0.45).spin(0.6).emit();
  // fala refrakcji i wolniejsze echo (sama refrakcja)
  E(gpu.dist, K.SHOCK, 1, x, y, nx, ny).life(0.55, 0.55).s0(R, R).s1(30 * R, 30 * R).alpha(1.1, 1.1).fade(0.01, 1.0).emit();
  E(gpu.dist, K.SHOCK, 1, x, y, nx, ny).life(0.9, 0.9).s0(R, R).s1(24 * R, 24 * R).alpha(0.55, 0.55).fade(0.05, 1.0).emit();
  // iskry jonowe dookoła (poszarpany wybuch — bez równego pierścienia), stopiony metal dyszą, odłamki dzwonu
  E(gpu.spark, K.SPARK_ION, 240 * I * S * look.sparks, x, y, nx, ny).cone(3.1, 0.18).speed(220, 1500).life(0.4, 1.3).drag(0.15, 0.15)
    .jitter(0.6 * R, 0).colors(v.pal.spark).x01(22, 1).x23(1, 1.5).emit();
  E(gpu.spark, K.SPARK, 90 * I * S * look.sparks, x, y, nx, ny).cone(0.9, 0.18).speed(300, 1500).life(0.5, 1.6).drag(0.15, 0.15)
    .jitter(0.7 * R, 0).colors(MOLTEN).x01(26, 0.34).x23(0.07, 1.6).emit();
  E(gpu.debris, K.CHUNK, 9 * look.debris, x, y, nx, ny).cone(1.25, 0.18).speed(120, 560).life(3.5, 7).drag(0, 0)
    .jitter(0.8 * R, 0).s0(0.12 * R, 0.36 * R).s1(0.12 * R, 0.36 * R).color(2.4, 1.05, 0.35).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(7).x01(0.55, 0).emit();
  lights.flash(x, y, v.pal.light[0], v.pal.light[1], v.pal.light[2], 26 * I * S, 1100 * S + 400, 0.42, 2, 0, 45);
}

/**
 * Silnik — krok emitera: zapaść (implozja refrakcji, łuki zbiegają do dyszy) → błysk (raz) → przepięcie (czoło
 * wyładowań biegnie po kadłubie od dyszy ku dziobowi na v.reach, w pasie v.width) → martwa dysza iskrzy do v.dur.
 * v jak w recipes.js engineStep + { phase, reach, width }. Zwraca moc tej klatki.
 */
export function enginePulseStep(ctx, v, dt) {
  const { gpu, lights, look } = ctx;
  const t = v.age;
  const R = v.radius;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  const D = ctx.distort ? ctx.distort() : null;
  if (t < PULSE_COLLAPSE) {
    const u = t / PULSE_COLLAPSE;
    if (D) D.implode(x, y, (10 - 7 * u) * R, (9 + 20 * u) * look.refraction, 0.4);
    v.arcT -= dt;
    if (v.arcT <= 0) {
      v.arcT = 0.028;
      const a = fxRandom.range(0, 6.2832);
      const d = fxRandom.range(3, 7) * R * (1 - 0.5 * u);
      E(gpu.arc, 0, 2, x + Math.cos(a) * d, y + Math.sin(a) * d, -Math.cos(a), -Math.sin(a)).cone(0.25, 0.18).speed(d * 0.8, d)
        .life(0.05, 0.13).color(v.pal.spark[0], v.pal.spark[1], v.pal.spark[2]).x01(0.35 * R, 1.4).emit();
    }
    return 1 + u;
  }
  if (v.phase === 0) { v.phase = 1; enginePulseBurst(ctx, v); }
  const ts = t - PULSE_COLLAPSE;
  let power = 0;
  // przepięcie: czoło wyładowań biegnie po kadłubie (przeciwnie do wydechu)
  const surgeT = v.reach / SURGE_SPEED;
  if (ts < surgeT) {
    const k = 1 - ts / surgeT;
    const front = ts * SURGE_SPEED;
    // środek pasa na osi kadłuba (dysza bywa przy burcie — pas wokół jej osi wychodziłby za kadłub)
    const lat0 = Number.isFinite(v.lat) ? v.lat : 0;
    const fx0 = x - nx * front + ny * lat0; const fy0 = y - ny * front - nx * lat0;
    const n = fxRandom.round(190 * dt);
    for (let i = 0; i < n; i++) {
      const lat = fxRandom.range(-0.5, 0.5) * v.width;
      const a = fxRandom.range(0, 6.2832);
      const back = fxRandom.range(0, 0.12) * v.reach;
      E(gpu.arc, 0, 1, fx0 + nx * back - ny * lat, fy0 + ny * back + nx * lat, Math.cos(a), Math.sin(a)).z(20).speed(1.6 * R, 4.2 * R)
        .life(0.08, 0.22).color(v.pal.spark[0], v.pal.spark[1], v.pal.spark[2]).x01(0.4 * R, 2.0).emit();
    }
    E(gpu.spark, K.SPARK_ION, 70 * dt * look.sparks, fx0, fy0, -nx, -ny).cone(3.1, 0.18).speed(80, 520).life(0.2, 0.6).drag(0.3, 0.3)
      .jitter(0.4 * v.width, 0).colors(v.pal.spark).x01(14, 1).x23(1, 1.3).emit();
    lights.point(fx0, fy0, v.pal.light[0], v.pal.light[1], v.pal.light[2], (1.5 + 5 * k) * look.glow, 460, 40);
    power += 1.5 * k;
  }
  // martwa dysza: iskrzy coraz rzadziej, lekko drga gorącem, żar na mapie ran
  const ember = Math.max(0, 1 - ts / Math.max(0.1, v.dur - PULSE_COLLAPSE));
  if (ember > 0.02) {
    v.flareT -= dt;
    if (v.flareT <= 0) {
      v.flareT = fxRandom.range(0.15, 0.8) / (0.3 + 0.7 * ember);
      const a = fxRandom.range(0, 6.2832);
      E(gpu.arc, 0, 2, x, y, Math.cos(a), Math.sin(a)).cone(1.2, 0.18).speed(1.4 * R, 4.2 * R).life(0.07, 0.2)
        .color(v.pal.spark[0], v.pal.spark[1], v.pal.spark[2]).x01(0.4 * R, 1.3).emit();
      E(gpu.spark, K.SPARK_ION, 8 * look.sparks, x, y, nx, ny).cone(1.4, 0.18).speed(80, 520).life(0.3, 0.9).drag(0.2, 0.2)
        .colors(v.pal.spark).x01(14, 1).x23(1, 1.3).emit();
      lights.flash(x, y, v.pal.light[0], v.pal.light[1], v.pal.light[2], 3.5 * (0.4 + 0.6 * ember), 3 * R + 240, 0.14, 1.8, 0.4, 40);
    }
    if (D) D.heat(x + nx * R, y + ny * R, 2.4 * R, 4.5 * ember * look.refraction, 0, 0, 1, 0, v.seed * 71);
    const fl = 0.6 + 0.4 * Math.sin(t * 31 + v.seed * 40) * Math.sin(t * 13.3 + v.seed * 13);
    lights.point(x, y, v.pal.light[0], v.pal.light[1], v.pal.light[2], 1.1 * ember * fl * look.glow, 5 * R + 200, 40);
    v.stampAcc += dt;
    if (v.stampAcc >= 0.25 && ctx.stamp && ember > 0.45) {
      v.stampAcc = 0;
      ctx.stamp(v.entity, x - nx * R * 0.7, y - ny * R * 0.7, 1.4 * R, 0.5 + 1.6 * ember, 0.04);
    }
    power += 0.2 * ember;
  }
  return power;
}

// ---------------------------------------------------------------------------------------------------------------
// HARDPOINT — „grad żaru”

/**
 * Chwila zero: biały błysk, krótka ciepła poświata, fala refrakcji i DESZCZ STOPIONEGO METALU — setki żarzących się
 * kropel dookoła, które lecą długo i stygną do czerwieni (ogniwa: iskry jonowe i łuki); szczątki wieży.
 */
export function hardpointPulse(ctx, v) {
  const { gpu, lights, look } = ctx;
  const R = v.radius;
  const S = v.scale;
  const I = look.intensity;
  const hot = v.pal.hot; const cool = v.pal.cool;
  const energy = v.kind === HP_KIND.ENERGY;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(32).life(0.07, 0.07).drag(6, 6).s0(0.8 * R, 0.8 * R).s1((4.5 + 1.5 * I) * R, (4.5 + 1.5 * I) * R)
    .color(hot[0] * 1.3, hot[1] * 1.3, hot[2] * 1.3).color1(cool[0] * 1.6, cool[1] * 1.6, cool[2] * 1.6).mix(16).fade(0.004, 2.2).grow(0.4).emit();
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(31).life(0.6, 0.6).s0(2.5 * R, 2.5 * R).s1(12 * R, 12 * R)
    .color(cool[0] * 1.1, cool[1] * 1.1, cool[2] * 1.1).color1(cool[0] * 0.1, cool[1] * 0.1, cool[2] * 0.1).mix(3).alpha(0.42, 0.42).fade(0.02, 1.6).grow(0.35).emit();
  E(gpu.dist, K.SHOCK, 1, x, y, nx, ny).life(0.4, 0.4).s0(0.8 * R, 0.8 * R).s1(13 * R, 13 * R).alpha(1.0, 1.0).fade(0.01, 1.1).emit();
  lights.flash(x, y, hot[0] * 0.32, hot[1] * 0.32, hot[2] * 0.32, 20 * I * S, 620 * S + 300, 0.3, 2, 0, 45);
  if (energy) {
    E(gpu.spark, K.SPARK_ION, 420 * I * Math.sqrt(S) * look.sparks, x, y, nx, ny).cone(3.1, 0.18).speed(180, 1700).life(0.5, 1.8).drag(0.12, 0.12)
      .jitter(0.5 * R, 0).colors(ION).x01(26, 1).x23(1, 1.8).emit();
    E(gpu.arc, 0, 10, x, y, nx, ny).cone(3.1, 0.18).speed(1.5 * R, 6 * R).life(0.1, 0.34).color(ION[0], ION[1], ION[2]).x01(0.5 * R, 1.5).emit();
  } else {
    // dwie warstwy: grube krople (wolniejsze, żyją długo) i drobny, szybki pył żaru
    E(gpu.spark, K.SPARK, 340 * I * Math.sqrt(S) * look.sparks, x, y, nx, ny).cone(3.1, 0.18).speed(180, 1300).life(0.9, 2.8).drag(0.1, 0.1)
      .jitter(0.5 * R, 0).colors(MOLTEN).x01(30, 0.3).x23(0.05, 2.1).emit();
    E(gpu.spark, K.SPARK, 260 * I * Math.sqrt(S) * look.sparks, x, y, nx, ny).cone(3.1, 0.18).speed(500, 1900).life(0.4, 1.3).drag(0.14, 0.14)
      .jitter(0.5 * R, 0).colors(MOLTEN).x01(22, 0.34).x23(0.07, 1.3).emit();
  }
  E(gpu.debris, K.CHUNK, 3 * look.debris, x, y, nx, ny).cone(1.3, 0.18).speed(90, 320).life(4, 7).drag(0, 0)
    .jitter(0.4 * R, 0).s0(0.34 * R, 0.6 * R).s1(0.34 * R, 0.6 * R).color(1.6, 0.68, 0.2).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(3).x01(0.9, 0).emit();
  E(gpu.debris, K.CHUNK, 10 * look.debris, x, y, nx, ny).cone(3.1, 0.18).speed(140, 660).life(3, 6).drag(0, 0)
    .jitter(0.5 * R, 0).s0(0.08 * R, 0.2 * R).s1(0.08 * R, 0.2 * R).color(2.2, 0.95, 0.3).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(9).x01(1.1, 0).emit();
}

/** Jeden „strzał” serii: punktowy błysk, mała fala refrakcji, garść iskier; naboje — smugowce, ogniwa — łuki, głowice — większy. */
function hardpointPulsePop(ctx, v, pow) {
  const { gpu, lights, look } = ctx;
  const R = v.radius;
  const hot = v.pal.hot; const cool = v.pal.cool;
  const a = fxRandom.range(0, 6.2832);
  const off = fxRandom.range(0, 0.6) * R;
  const dx = Math.cos(a); const dy = Math.sin(a);
  const x = v.x + dx * off; const y = v.y + dy * off;
  const big = v.kind === HP_KIND.ROCKET ? 1.6 : 1;
  E(gpu.add, K.GLOW, 1, x, y, dx, dy).z(32).life(0.06, 0.06).drag(6, 6).s0(0.35 * R, 0.35 * R).s1((1.4 + 1.4 * pow) * big * R, (1.4 + 1.4 * pow) * big * R)
    .color(hot[0] * 1.3, hot[1] * 1.3, hot[2] * 1.3).color1(cool[0] * 1.6, cool[1] * 1.6, cool[2] * 1.6).mix(16).fade(0.004, 2.2).grow(0.4).emit();
  lights.flash(x, y, hot[0] * 0.32, hot[1] * 0.32, hot[2] * 0.32, 8 * pow * big * look.intensity, 3 * R + 280, 0.13, 2, 0, 45);
  E(gpu.dist, K.SHOCK, 1, x, y, dx, dy).life(0.2, 0.2).s0(0.4 * R, 0.4 * R).s1(4.5 * big * R, 4.5 * big * R).alpha(0.55, 0.55).fade(0.01, 1.2).emit();
  if (v.kind === HP_KIND.ENERGY) {
    E(gpu.arc, 0, 3 + 3 * pow, x, y, dx, dy).cone(3.1, 0.18).speed(1.5 * R, 5.5 * R).life(0.08, 0.26).color(ION[0], ION[1], ION[2]).x01(0.5 * R, 1.5).emit();
    E(gpu.spark, K.SPARK_ION, 40 * pow * look.sparks, x, y, dx, dy).cone(3.1, 0.18).speed(200, 1200).life(0.3, 1.0).drag(0.15, 0.15)
      .colors(ION).x01(20, 1).x23(1, 1.5).emit();
    return;
  }
  E(gpu.spark, K.SPARK, 36 * pow * big * look.sparks, x, y, dx, dy).cone(3.1, 0.18).speed(200, 1300).life(0.4, 1.3).drag(0.12, 0.12)
    .colors(MOLTEN).x01(22, 0.32).x23(0.06, 1.6).emit();
  if (v.kind === HP_KIND.KINETIC) {
    E(gpu.spark, K.SPARK, (3 + 5 * pow) * look.sparks, x, y, dx, dy).cone(3.1, 0.18).speed(2400, 4800).life(0.45, 0.9).drag(0, 0)
      .colors(TRACER).x01(120, 0.78).x23(0.5, 2.7).emit();
  } else {
    E(gpu.debris, K.CHUNK, 2 * look.debris, x, y, dx, dy).cone(3.1, 0.18).speed(160, 600).life(3, 6).drag(0, 0)
      .s0(0.08 * R, 0.2 * R).s1(0.08 * R, 0.2 * R).color(2.0, 0.85, 0.28).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(9).x01(1.1, 0).emit();
  }
}

/**
 * Hardpoint — krok emitera: seria ostrych błysków w zaplanowanych chwilach (v.pops — krótka, jak petardy), potem
 * cisza: żar na kadłubie, rzadkie iskry, drżenie gorąca nad raną. v.launch — rakiety do zerwania w tej klatce.
 */
export function hardpointPulseStep(ctx, v, dt) {
  const { gpu, lights, look } = ctx;
  const t = v.age;
  const R = v.radius;
  const hot = v.pal.hot;
  const energy = v.kind === HP_KIND.ENERGY;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  let power = 0;
  while (v.popI < v.popN && t >= v.pops[v.popI]) {
    const pow = v.popPow[v.popI++];
    hardpointPulsePop(ctx, v, pow);
    if (pow > v.kick) v.kick = pow;
  }
  v.kick *= Math.exp(-dt / 0.12);
  power += v.kick;
  v.launch = 0;
  while (v.rocketI < v.rocketN && t >= v.rocketT[v.rocketI]) { v.rocketI++; v.launch++; }
  // żar po zdarzeniu: gaśnie do końca
  const ember = Math.max(0, 1 - t / Math.max(0.1, v.dur));
  const hotK = ember * ember;
  E(gpu.spark, energy ? K.SPARK_ION : K.SPARK, (10 + 22 * (t < v.cook ? 1 : 0)) * hotK * dt * look.sparks, x, y, nx, ny).cone(1.5, 0.18).speed(50, 420).life(0.6, 1.8).drag(0.2, 0.2)
    .jitter(0.5 * R, 0).colors(energy ? ION : MOLTEN).x01(12, energy ? 1 : 0.32).x23(energy ? 1 : 0.06, 1.4).emit();
  if (energy) {
    v.arcT -= dt;
    if (v.arcT <= 0 && ember > 0.3) {
      v.arcT = fxRandom.range(0.1, 0.6) / (0.3 + 0.7 * ember);
      E(gpu.arc, 0, 2, x, y, nx, ny).cone(3.1, 0.18).speed(1.2 * R, 4.2 * R).life(0.08, 0.22).color(ION[0], ION[1], ION[2]).x01(0.4 * R, 1.3).emit();
    }
  }
  const D = ctx.distort ? ctx.distort() : null;
  if (D && hotK > 0.03) D.heat(x, y, 2.6 * R, 5 * hotK * look.refraction, 0, 0, 1, 0, v.seed * 53);
  const fl = 0.65 + 0.35 * Math.sin(t * 27 + v.seed * 40) * Math.sin(t * 11.7 + v.seed * 13);
  const lightP = (1.6 * hotK * fl + 3 * v.kick) * look.glow;
  if (lightP > 0.05) lights.point(x, y, hot[0] * 0.32, hot[1] * 0.32, hot[2] * 0.32, lightP, 6 * R + 240, 40);
  v.stampAcc += dt;
  if (v.stampAcc >= 0.25 && ctx.stamp && hotK > 0.2) {
    v.stampAcc = 0;
    ctx.stamp(v.entity, x, y, 1.3 * R, 0.5 + 1.8 * hotK, 0.05);
  }
  return power + 0.3 * hotK;
}

/** Zerwana rakieta w stylu „Impuls”: jasna głowa i ogon iskier (bez płomienia i dymu z gazu), światło. */
export function rocketPulseStep(ctx, r, scale, dt) {
  const { gpu, lights, look } = ctx;
  const dx = Math.cos(r.ang); const dy = Math.sin(r.ang);
  const k = r.life - r.age < 0.2 ? Math.max(0, (r.life - r.age) / 0.2) : 1;
  const S = 18 * scale;
  E(gpu.add, K.GLOW, 1, r.x, r.y, dx, dy).z(32).life(0.05, 0.05).s0(1.6 * S, 1.6 * S).s1(1.1 * S, 1.1 * S)
    .color(3.4 * k, 2.6 * k, 1.5 * k).color1(2.0 * k, 0.9 * k, 0.3 * k).mix(8).alpha(0.9, 0.9).fade(0.05, 0.6).grow(1).vel(r.vx, -r.vy).emit();
  // ogon iskier po drodze klatki (odcinki — bez grudek co klatkę)
  const sp = Math.sqrt(r.vx * r.vx + r.vy * r.vy);
  const n = Math.min(4, Math.max(1, Math.ceil(sp * dt / (1.2 * S))));
  const sub = dt / n;
  for (let i = 0; i < n; i++) {
    const back = sub * i;
    E(gpu.spark, K.SPARK, 260 * k * sub * look.sparks, r.x - r.vx * back, r.y - r.vy * back, -dx, -dy).cone(0.3, 0.18).speed(120, 520).life(0.25, 0.7).drag(0.3, 0.3)
      .colors(MOLTEN).x01(16, 0.32).x23(0.06, 1.5).vel(r.vx * 0.35, -r.vy * 0.35).emit();
  }
  lights.point(r.x, r.y, 1.0, 0.62, 0.28, 2.6 * k * look.glow, 190 * scale + 140, 40);
}

/** Koniec lotu zerwanej rakiety w stylu „Impuls”: punktowy błysk, wieniec iskier, fala refrakcji. */
export function rocketPulsePop(ctx, r, scale) {
  const { gpu, lights, look } = ctx;
  const S = 18 * scale;
  E(gpu.add, K.GLOW, 1, r.x, r.y, 1, 0).z(32).life(0.08, 0.08).drag(6, 6).s0(1.2 * S, 1.2 * S).s1(7 * S, 7 * S)
    .color(3.6, 2.7, 1.5).color1(1.6, 0.5, 0.1).mix(16).fade(0.004, 2.2).grow(0.4).emit();
  lights.flash(r.x, r.y, 1.0, 0.7, 0.33, 8 * look.intensity, 280 * scale + 220, 0.18, 2, 0, 45);
  E(gpu.spark, K.SPARK, 90 * look.sparks, r.x, r.y, 1, 0).cone(3.1, 0.18).speed(180, 1200).life(0.4, 1.4).drag(0.12, 0.12)
    .colors(MOLTEN).x01(22, 0.32).x23(0.06, 1.6).vel(r.vx * 0.3, -r.vy * 0.3).emit();
  E(gpu.dist, K.SHOCK, 1, r.x, r.y, 1, 0).life(0.28, 0.28).s0(0.8 * S, 0.8 * S).s1(10 * S, 10 * S).alpha(0.7, 0.7).fade(0.01, 1.2).emit();
}
