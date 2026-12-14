// src/3d/damageFx/recipes.js
//
// RECEPTURY ZNISZCZEŃ KADŁUBA (obraz): co i ile wyrzuca wyrwa — paczki do puli gazu (gasJet.js) i do pul efektów
// broni (iskry, odłamki, błysk, refrakcja — src/3d/weapons/gpuFx.js), światła do siatki świateł gry.
// Punkty i kierunki zdarzeń w ŚWIECIE GRY (y w dół); paczki dostają układ sceny (x, −y). Nośnik (prędkość punktu
// kadłuba) ustawia fasada w ActiveCarrier przed wywołaniem. Losowanie tylko fxRandom.
//
// ctx: { jet — pula gazu (Pool), gpu — pule efektów broni (GpuFx), lights — FxLights, look — strojenie (DAMAGE_LOOK) }.

import { K } from '../weapons/gpuFx.js';
import { fxRandom } from '../fx/fxRandom.js';
import { JET } from './gasJet.js';
import { ventPressure, ventBurst, ventSurgeIn } from './ventModel.js';

/** Promień otworu, dla którego receptury mają skalę 1 [j.]. */
export const BREACH_REF_RADIUS = 40;

// Barwy (liniowe; ciała w paśmie barwy < 0,9 — bloom biorą tylko błysk, kryształki i iskry)
const MIST = [0.86, 0.92, 1.0];
const ICE = [0.80, 0.92, 1.18];
const STEEL = [0.40, 0.42, 0.47];
const FLASH0 = [2.6, 3.0, 3.6];
const FLASH1 = [0.5, 0.85, 1.6];
const FIRE0 = [3.0, 1.5, 0.5];
const FIRE1 = [0.85, 0.2, 0.03];
const SPARK = [2.8, 2.2, 1.5];
/** Światło wnętrza kadłuba: awaryjne (chłodne) i od pożaru (ciepłe) — mieszane wg `fire` wyrwy. */
const GLOW_COLD = [0.26, 0.38, 0.56];
const GLOW_FIRE = [1.25, 0.50, 0.14];

const glowR = (v) => GLOW_COLD[0] + (GLOW_FIRE[0] - GLOW_COLD[0]) * v.fire;
const glowG = (v) => GLOW_COLD[1] + (GLOW_FIRE[1] - GLOW_COLD[1]) * v.fire;
const glowB = (v) => GLOW_COLD[2] + (GLOW_FIRE[2] - GLOW_COLD[2]) * v.fire;

/**
 * GRA 3D (nowa gra, 2026-12-14): pionowa składowa kierunku paczek bieżącego emitera (normalna wyrwy na pokładzie / pod
 * dnem; fasada ustawia ją na czas receptury slotu z `lz / dz` i zeruje po niej). 0 — płaszczyzna gry, obraz dema bit w bit.
 */
export const KIERUNEK_PIONU = { z: 0 };

function E(pool, kind, n, x, y, dx, dy) {
  const b = pool.begin(kind, fxRandom.round(n)).at(x, -y).dir(dx, -dy);
  if (KIERUNEK_PIONU.z !== 0) b._b[10] = KIERUNEK_PIONU.z;
  return b;
}

/** Obłok wyrzutu (start, puszczająca gródź): szeroki, szybki, krótki; n — liczba porcji. */
function puff(ctx, v, n, seedOff, pre) {
  const R = v.radius; const look = ctx.look;
  E(ctx.jet, JET.MIST, n, v.x, v.y, v.nx, v.ny).z(22).cone(0.95, 0.3).speed(300, 1350).life(0.45, 1.0)
    .s0(0.55 * R, 0.95 * R).s1(5 * R, 9 * R).color(MIST[0], MIST[1], MIST[2]).color1(glowR(v) * look.glow, glowG(v) * look.glow, glowB(v) * look.glow)
    .alpha(0.28 * look.opacity, 0.5 * look.opacity).mix(3.0).grow(0.9).fade(0.02, 1.1).jitter(0.8 * R, 5).preAge(pre)
    .x01(0.7, v.seed + seedOff).x23(3 * R, 1.0).emit();
}

/** Szczątki wyssane strumieniem: zimny metal i drobnica z wnętrza. */
function suckedDebris(ctx, v, n, speedK) {
  const R = v.radius;
  E(ctx.gpu.debris, K.CHUNK, n * ctx.look.debris, v.x, v.y, v.nx, v.ny).cone(0.45, 0.18).speed(150 * speedK, 480 * speedK).life(3, 6).drag(0, 0)
    .jitter(0.5 * R, 0).s0(0.05 * R, 0.16 * R).s1(0.05 * R, 0.16 * R).color(0.02, 0.02, 0.03)
    .color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(7).x01(1.5, 0).emit();
}

/**
 * ROZSZCZELNIENIE — chwila zero: płyta poszycia idzie na zewnątrz. Zimny błysk, iskry rozdartego metalu wzdłuż
 * szczeliny, wyrwane płyty, krótki ogień w uciekającym tlenie, fala samej refrakcji.
 * v: { x, y, nx, ny (świat gry), radius, scale, seed, fire }.
 */
export function breachBlast(ctx, v) {
  const { gpu, lights, look } = ctx;
  const R = v.radius;
  const S = v.scale;
  const I = look.intensity;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  // błysk: jądro w paśmie bloomu, krótko — rozszczelnienie to nie eksplozja, bez gwiazd i krzyży
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(30).life(0.07, 0.07).drag(6, 6).s0(0.6 * R, 0.6 * R).s1((2.4 + 1.2 * I) * R, (2.4 + 1.2 * I) * R)
    .colors(FLASH0, FLASH1).mix(18).fade(0.004, 2.3).grow(0.4).emit();
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(30).offset(0.5 * R, 0.5 * R).life(0.22, 0.22).drag(4, 4).s0(1.2 * R, 1.2 * R).s1(5.5 * R, 5.5 * R)
    .color(0.42, 0.62, 1.0).color1(0.06, 0.12, 0.3).mix(8).alpha(0.55, 0.55).fade(0.01, 2.0).grow(0.5).emit();
  lights.flash(x, y, 0.72, 0.86, 1.0, 11 * I * S, 380 * S + 180, 0.16, 2, 0, 40);
  // ogień w uciekającym tlenie: zapala się i gaśnie — nie ma czym palić się dalej
  if (v.fire > 0.05) {
    E(gpu.add, K.FIRE, 6 * v.fire * S, x, y, nx, ny).z(24).cone(0.6, 0.18).speed(160, 520).life(0.14, 0.3).drag(3, 3)
      .jitter(0.5 * R, 0).s0(0.45 * R, 0.8 * R).s1(1.6 * R, 2.8 * R).colors(FIRE0, FIRE1).mix(7).alpha(0.7, 0.7)
      .fade(0.02, 1.6).grow(0.45).spin(1.5).emit();
    lights.flash(x, y, 1.0, 0.55, 0.22, 5 * v.fire * I * S, 300 * S + 120, 0.3, 1.6, 0.6, 40);
  }
  // iskry rozdartego poszycia: wzdłuż szczeliny (jitter), nie z jednego punktu
  E(gpu.spark, K.SPARK, 70 * I * S * look.sparks, x, y, nx, ny).cone(0.95, 0.18).speed(180, 950).life(0.3, 0.95).drag(0.25, 0.25)
    .jitter(0.9 * R, 0).colors(SPARK).x01(18, 0.32).x23(0.06, 1.3).emit();
  // wyrwane płyty: zimny metal z żarem na krawędzi rozdarcia, koziołkuje i błyska w słońcu
  E(gpu.debris, K.CHUNK, 3 * look.debris, x, y, nx, ny).cone(0.5, 0.18).speed(150, 420).life(3.5, 6.5).drag(0, 0)
    .jitter(0.6 * R, 0).s0(0.16 * R, 0.28 * R).s1(0.16 * R, 0.28 * R).color(0.5, 0.2, 0.06).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(3).x01(2.2, 0).emit();
  E(gpu.debris, K.CHUNK, 7 * look.debris, x, y, nx, ny).cone(0.75, 0.18).speed(180, 620).life(3, 6).drag(0, 0)
    .jitter(0.7 * R, 0).s0(0.07 * R, 0.2 * R).s1(0.07 * R, 0.2 * R).color(0.7, 0.3, 0.1).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(9).x01(2.0, 0).emit();
  // czoło rozprężenia: sama refrakcja, bez obrysu
  E(gpu.dist, K.SHOCK, 1, x, y, nx, ny).offset(0.6 * R, 0.6 * R).life(0.34, 0.34).s0(0.6 * R, 0.6 * R).s1(8 * R, 8 * R).alpha(0.8, 0.8).fade(0.01, 1.2).emit();
  // pierwsza porcja wyrzutu od razu (bez czekania na krok upustu)
  puff(ctx, v, 320 * Math.sqrt(S) * look.density, 0.37, 0.03);
}

/**
 * UPUST POWIETRZA — krok emitera (co klatkę efektów): igła u wylotu, struga mgły kondensacji z pasmami, kryształki
 * lodu, szczątki wysysane strumieniem, refrakcja gęstego gazu u wylotu, łuna wnętrza. v jak w breachBlast +
 * { age, prof, distAcc }. Zwraca ciśnienie tej klatki (0 = cisza).
 */
export function ventStep(ctx, v, dt) {
  const { jet, gpu, lights, look } = ctx;
  const t = v.age;
  const p = ventPressure(v.prof, t);
  if (p < 0.01) return 0;
  const pc = p < 1 ? p : 1;
  const R = v.radius;
  // wspólny budżet (ctx.budget ≤ 1 przy wielu upustach naraz): mniej porcji, a krycie częściowo to wyrównuje
  const budget = ctx.budget > 0 ? ctx.budget : 1;
  const rate = Math.sqrt(v.scale) * look.density * budget * dt;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  const gr = glowR(v) * look.glow; const gg = glowG(v) * look.glow; const gb = glowB(v) * look.glow;
  // wypływ zdławiony: prędkość prawie stała, z ciśnieniem spada gęstość; słaba struga szersza. Gęstość niesie głównie
  // KRYCIE porcji, nie ich liczba — tempo ma podłogę, inaczej rzadka struga rozpada się na pojedyncze kreski
  const vk = 0.74 + 0.26 * pc;
  const flow = 0.3 + 0.7 * pc + (p - pc);
  const ak = (p / flow) * (0.55 + 0.45 * pc) * look.opacity / Math.sqrt(budget);
  const spread = 0.5 + 0.26 * (1 - pc);

  // 1. igła: wąski, szybki, jasny rdzeń tuż za otworem (wylot, zanim struga się rozejdzie)
  E(jet, JET.MIST, 520 * flow * rate, x, y, nx, ny).z(23).cone(0.17, 0.2).speed(1050 * vk, 1500 * vk).life(0.32, 0.7)
    .s0(0.28 * R, 0.5 * R).s1(1.5 * R, 2.6 * R).color(MIST[0], MIST[1], MIST[2]).color1(gr, gg, gb)
    .alpha(0.5 * ak, 0.8 * ak).mix(4.5).grow(1.0).fade(0.02, 1.0)
    .jitter(0.35 * R, 3).preAge(dt).x01(look.bands * 0.55, v.seed + 0.13).x23(3 * R, 1.0).emit();

  // 2. struga mgły: gęsty rdzeń przy osi, rzadka spódnica, pasma z szumu emisji
  E(jet, JET.MIST, 1500 * flow * rate, x, y, nx, ny).z(22).cone(spread, 0.22).speed(520 * vk, 940 * vk).life(1.3, 2.4)
    .s0(0.35 * R, 0.6 * R).s1(3.2 * R, 5.6 * R).color(MIST[0], MIST[1], MIST[2]).color1(gr, gg, gb)
    .alpha(0.3 * ak, 0.55 * ak).mix(3.6).grow(1.0).fade(0.03, 0.75)
    .jitter(0.75 * R, 5).offset(0, 0.4 * R).preAge(dt).x01(look.bands, v.seed).x23(3 * R, 1.8).emit();

  // 3. wyrzut: pierwsze ułamki sekundy — szeroki, szybki obłok tego, co stało za płytą
  const b = ventBurst(v.prof, t);
  if (b > 0.03) puff(ctx, v, 2400 * b * rate, 0.37, dt);

  // 4. kryształki lodu: para zamarza od razu; ziarna lecą dalej niż mgła i migoczą w słońcu
  E(jet, JET.ICE, 900 * p * rate * look.ice, x, y, nx, ny).z(24).cone(spread * 0.92, 0.22).speed(560 * vk, 1080 * vk).life(2.0, 4.2)
    .s0(1.6, 4.4).s1(1.6, 4.4).color(ICE[0], ICE[1], ICE[2]).color1(gr * 0.5, gg * 0.5, gb * 0.5)
    .alpha(2.4, 6.5).grow(1.0).fade(0.015, 1.3).jitter(0.75 * R, 6).preAge(dt)
    .spin(fxRandom.range(7, 19)).x01(0.55, v.seed).x23(3 * R, 1.5).emit();

  // 5. szczątki wysysane strumieniem — póki ciśnienie ma siłę je unieść
  if (p > 0.3) suckedDebris(ctx, v, 3.2 * p * rate, 1);

  // 6. refrakcja: gęsty gaz u wylotu ugina tło (sama refrakcja)
  v.distAcc += dt;
  if (v.distAcc >= 0.08 && pc > 0.12) {
    v.distAcc = 0;
    E(gpu.dist, K.HEAT, 1, x, y, nx, ny).offset(0.8 * R, 0.8 * R).speed(240, 320).life(0.5, 0.7).s0(0.9 * R, 0.9 * R).s1(4.2 * R, 5.2 * R)
      .alpha(0.5 * pc * look.refraction, 0.5 * pc * look.refraction).fade(0.1, 1.4).grow(0.6).emit();
  }

  // 7. łuna wnętrza na poszyciu wokół wyrwy (siatka świateł): migocze z pożarem, gaśnie z ciśnieniem
  const fl = 0.75 + 0.25 * Math.sin(t * 23 + v.seed * 40) * Math.sin(t * 9.7 + v.seed * 13);
  lights.point(x, y, gr, gg, gb, (1.0 + 3.0 * v.fire) * (0.35 + 0.65 * pc) * fl, 5 * R + 140, 30);

  // 8. puszcza kolejna gródź: szarpnięcie — obłok i garść szczątków
  if (ventSurgeIn(v.prof, t - dt, t) >= 0) {
    puff(ctx, v, 220 * Math.sqrt(v.scale) * look.density, 0.71, 0.04);
    suckedDebris(ctx, v, 5, 1.25);
    lights.flash(x, y, gr, gg, gb, 6, 5 * R + 160, 0.25, 1.6, 0.5, 30);
  }
  return p;
}

// ---------------------------------------------------------------------------------------------------------------
// SILNIK — utrata kontencji dyszy MAIN

const MOLTEN = [3.0, 2.1, 1.1];
const smooth01 = (x) => (x <= 0 ? 0 : (x >= 1 ? 1 : x * x * (3 - 2 * x)));

/**
 * SILNIK — chwila zero: pole kontencji puszcza. Błysk w barwie silnika, fala samej refrakcji, pierwsza porcja lancy
 * plazmy dyszą, snop stopionego metalu wzdłuż osi i wieniec z rozerwanej osłony, rozżarzone odłamki dzwonu,
 * wyładowania. v: { x, y, nx, ny — wylot i kierunek wydechu (świat gry), radius — promień dyszy, scale, seed,
 * pal: { hot, cool, spark, light } }.
 */
export function engineBlast(ctx, v) {
  const { jet, gpu, lights, look } = ctx;
  const R = v.radius;
  const S = v.scale;
  const I = look.intensity;
  const pal = v.pal;
  const hot = pal.hot; const cool = pal.cool;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  // błysk: jądro w barwie silnika (HDR) i szersza łuna — bez gwiazd i krzyży
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(32).life(0.09, 0.09).drag(6, 6).s0(1.2 * R, 1.2 * R).s1((4.5 + 2 * I) * R, (4.5 + 2 * I) * R)
    .color(hot[0], hot[1], hot[2]).color1(cool[0] * 1.5, cool[1] * 1.5, cool[2] * 1.5).mix(16).fade(0.004, 2.2).grow(0.4).emit();
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(32).offset(1.5 * R, 1.5 * R).life(0.34, 0.34).drag(4, 4).s0(2.5 * R, 2.5 * R).s1(11 * R, 11 * R)
    .color(cool[0], cool[1], cool[2]).color1(cool[0] * 0.15, cool[1] * 0.15, cool[2] * 0.15).mix(6).alpha(0.5, 0.5).fade(0.01, 1.9).grow(0.5).emit();
  lights.flash(x, y, pal.light[0], pal.light[1], pal.light[2], 20 * I * S, 620 * S + 300, 0.26, 2, 0, 45);
  E(gpu.dist, K.SHOCK, 1, x, y, nx, ny).offset(R, R).life(0.4, 0.4).s0(R, R).s1(13 * R, 13 * R).alpha(1.0, 1.0).fade(0.01, 1.1).emit();
  // lanca: pierwsza porcja od razu (resztę daje krok emitera)
  E(jet, JET.PLASMA, 420 * look.density, x, y, nx, ny).z(26).cone(0.2, 0.2).speed(900, 3400).life(0.16, 0.4)
    .s0(0.5 * R, 0.9 * R).s1(2.4 * R, 3.6 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
    .alpha(0.6, 0.95).mix(5).grow(0.9).fade(0.02, 0.9).jitter(0.55 * R, 3).preAge(0.04).spin(5)
    .x01(look.bands, v.seed + 0.2).x23(1, 1.5).emit();
  // stopiony metal dyszy: snop wzdłuż osi i wieniec z rozerwanej osłony
  E(gpu.spark, K.SPARK, 130 * I * S * look.sparks, x, y, nx, ny).cone(0.45, 0.18).speed(300, 1600).life(0.5, 1.6).drag(0.15, 0.15)
    .jitter(0.7 * R, 0).colors(MOLTEN).x01(26, 0.34).x23(0.07, 1.6).emit();
  E(gpu.spark, K.SPARK, 70 * I * S * look.sparks, x, y, nx, ny).cone(1.7, 0.18).speed(150, 760).life(0.5, 1.4).drag(0.2, 0.2)
    .jitter(0.8 * R, 0).colors(MOLTEN).x01(18, 0.34).x23(0.07, 1.4).emit();
  // odłamki dzwonu dyszy: rozżarzone, stygną w locie
  E(gpu.debris, K.CHUNK, 9 * look.debris, x, y, nx, ny).cone(1.25, 0.18).speed(120, 560).life(3.5, 7).drag(0, 0)
    .jitter(0.8 * R, 0).s0(0.12 * R, 0.36 * R).s1(0.12 * R, 0.36 * R).color(2.4, 1.05, 0.35).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(7).x01(0.55, 0).emit();
  // wyładowania wokół dyszy
  E(gpu.arc, 0, 6, x, y, nx, ny).cone(1.9, 0.18).speed(1.6 * R, 4.5 * R).life(0.1, 0.3).color(pal.spark[0], pal.spark[1], pal.spark[2]).x01(0.5 * R, 1.5).emit();
}

/**
 * SILNIK — krok emitera (co klatkę efektów). Fazy płynnie przechodzą jedna w drugą:
 *   lanca (pierwsze ~0,4 s: przesterowany wyrzut dyszą) → wyciek (kilka sekund: struga z rozbitej dyszy, ciśnienie
 *   z modelu upustu — szarpie i krztusi się; oś strugi wędruje, dwa pęknięcia osłony plują na boki) → dopalanie
 *   (nawroty, wyładowania, stygnące smużki, żar na kadłubie). v jak w engineBlast + { age, prof, leak, dur,
 *   sideA[2], sidePh[2], distAcc, stampAcc, arcT, flareT, entity }. Zwraca moc tej klatki (0 = cisza).
 */
export function engineStep(ctx, v, dt) {
  const { jet, gpu, lights, look } = ctx;
  const t = v.age;
  const R = v.radius;
  const pal = v.pal;
  const hot = pal.hot; const cool = pal.cool;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  const rate = Math.sqrt(v.scale) * look.density * dt;
  let power = 0;

  // 1. lanca: przesterowany wyrzut dyszą
  const lance = Math.exp(-t / 0.15);
  if (lance > 0.02) {
    E(jet, JET.PLASMA, 5200 * lance * rate, x, y, nx, ny).z(26).cone(0.2, 0.2).speed(1300, 3400).life(0.16, 0.42)
      .s0(0.5 * R, 0.9 * R).s1(2.4 * R, 3.6 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
      .alpha(0.6, 0.95).mix(5).grow(0.9).fade(0.02, 0.9).jitter(0.55 * R, 3).preAge(dt).spin(5)
      .x01(look.bands, v.seed + 0.2).x23(1, 1.5).emit();
    power += 2 * lance;
  }

  // 2. wyciek: struga z rozbitej dyszy
  const p = ventPressure(v.prof, t);
  if (p > 0.01) {
    const pc = p < 1 ? p : 1;
    const flow = 0.3 + 0.7 * pc + (p - pc);
    const ak = (p / flow) * (0.55 + 0.45 * pc);
    // słaba struga jest wolniejsza i mniej włóknista (krótsze porcje) — inaczej końcówka wycieku jeży się promieniami
    const vk = 0.55 + 0.45 * pc;
    // oś wędruje: plazma bez pola kontencji bije raz w jedną, raz w drugą stronę
    const wob = 0.22 * Math.sin(t * 5.3 + v.seed * 31) * Math.sin(t * 2.1 + v.seed * 17);
    const cw = Math.cos(wob); const sw = Math.sin(wob);
    const ax = nx * cw - ny * sw; const ay = nx * sw + ny * cw;
    E(jet, JET.PLASMA, 1500 * flow * rate, x, y, ax, ay).z(26).cone(0.3 + 0.26 * (1 - pc), 0.2).speed(520 * vk, 1500 * vk).life(0.3, 0.75)
      .s0(0.4 * R, 0.7 * R).s1(2.2 * R, 3.6 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
      .alpha(0.5 * ak, 0.85 * ak).mix(2.2 + 1.8 * pc).grow(0.9).fade(0.03, 0.85).jitter(0.6 * R, 3).preAge(dt).spin(3.4)
      .x01(look.bands, v.seed).x23(0.75 + 0.25 * pc, 1.5).emit();
    // 3. pęknięcia osłony: dwa boczne wytryski, każdy rwie się po swojemu
    for (let k = 0; k < 2; k++) {
      const ph = v.sidePh[k];
      const gate = smooth01((0.5 + 0.5 * Math.sin(t * (6.1 + 2.3 * k) + ph) * Math.sin(t * (2.7 + 1.1 * k) + ph * 1.7) - 0.42) / 0.22);
      if (gate < 0.03) continue;
      const a = v.sideA[k];
      const ca = Math.cos(a); const sa = Math.sin(a);
      E(jet, JET.PLASMA, 650 * gate * flow * rate, x, y, nx * ca - ny * sa, nx * sa + ny * ca).z(26).cone(0.36, 0.2).speed(300 * vk, 820 * vk).life(0.15, 0.34)
        .s0(0.25 * R, 0.45 * R).s1(1.4 * R, 2.4 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
        .alpha(0.5 * ak, 0.8 * ak).mix(3.2).grow(0.9).fade(0.03, 0.9).jitter(0.3 * R, 2).preAge(dt).spin(5)
        .x01(look.bands, v.seed + 0.4 + 0.2 * k).x23(0.85, 1.3).emit();
    }
    // 4. krople stopionego metalu ze strugą
    E(gpu.spark, K.SPARK, 60 * p * dt * look.sparks, x, y, ax, ay).cone(0.6, 0.18).speed(200, 1000).life(0.4, 1.3).drag(0.15, 0.15)
      .jitter(0.6 * R, 0).colors(MOLTEN).x01(20, 0.34).x23(0.07, 1.4).emit();
    // 5. gorący gaz ugina tło
    v.distAcc += dt;
    if (v.distAcc >= 0.07) {
      v.distAcc = 0;
      E(gpu.dist, K.HEAT, 1, x, y, ax, ay).offset(R, R).speed(260, 380).life(0.45, 0.7).s0(1.2 * R, 1.2 * R).s1(4.5 * R, 6 * R)
        .alpha(0.75 * pc * look.refraction, 0.75 * pc * look.refraction).fade(0.1, 1.4).grow(0.6).emit();
    }
    power += p;
  }

  // 6. dopalanie po wycieku: stygnące smużki, nawroty, wyładowania
  const u2 = t <= v.leak ? 0 : Math.min(1, (t - v.leak) / Math.max(0.1, v.dur - v.leak));
  const ember = t <= v.leak ? 0.35 : 1 - u2;
  if (t > v.leak * 0.6 && ember > 0.02) {
    E(jet, JET.PLASMA, 110 * ember * rate, x, y, nx, ny).z(25).cone(0.95, 0.2).speed(50, 260).life(0.9, 1.9)
      .s0(0.5 * R, 0.9 * R).s1(2.8 * R, 4.6 * R).color(hot[0], hot[1], hot[2]).color1(cool[0] * 0.8, cool[1] * 0.8, cool[2] * 0.8)
      .alpha(0.16, 0.3).mix(2.2).grow(0.8).fade(0.12, 1.2).jitter(0.7 * R, 3).preAge(dt).spin(1.6)
      .x01(0.6, v.seed + 0.9).x23(0.42, 1.0).emit();
    E(gpu.spark, K.SPARK, 9 * ember * dt * look.sparks, x, y, nx, ny).cone(1.2, 0.18).speed(60, 420).life(0.5, 1.4).drag(0.2, 0.2)
      .jitter(0.6 * R, 0).colors(MOLTEN).x01(12, 0.34).x23(0.07, 1.3).emit();
    v.flareT -= dt;
    if (v.flareT <= 0) {
      v.flareT = fxRandom.range(0.45, 1.5) / (0.35 + 0.65 * ember);
      const a = fxRandom.range(-0.9, 0.9);
      const ca = Math.cos(a); const sa = Math.sin(a);
      const fx = nx * ca - ny * sa; const fy = nx * sa + ny * ca;
      E(jet, JET.PLASMA, 130 * look.density * (0.4 + 0.6 * ember), x, y, fx, fy).z(26).cone(0.4, 0.2).speed(220, 950).life(0.22, 0.5)
        .s0(0.35 * R, 0.6 * R).s1(2 * R, 3.2 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
        .alpha(0.45, 0.8).mix(4).grow(0.9).fade(0.03, 0.9).jitter(0.5 * R, 3).preAge(0.05).spin(4.2)
        .x01(look.bands, v.seed + 0.6).x23(0.9, 1.4).emit();
      E(gpu.spark, K.SPARK, 16 * look.sparks, x, y, fx, fy).cone(0.9, 0.18).speed(150, 760).life(0.4, 1.1).drag(0.2, 0.2)
        .jitter(0.5 * R, 0).colors(MOLTEN).x01(16, 0.34).x23(0.07, 1.4).emit();
      lights.flash(x, y, pal.light[0], pal.light[1], pal.light[2], 5 * (0.4 + 0.6 * ember), 4 * R + 260, 0.2, 1.8, 0.4, 40);
      power += 0.4 * ember;
    }
    v.arcT -= dt;
    if (v.arcT <= 0 && u2 < 0.8) {
      v.arcT = fxRandom.range(0.22, 0.9);
      E(gpu.arc, 0, 2, x, y, nx, ny).cone(2.2, 0.18).speed(1.2 * R, 3.6 * R).life(0.08, 0.22).color(pal.spark[0], pal.spark[1], pal.spark[2]).x01(0.4 * R, 1.3).emit();
    }
    power += 0.15 * ember;
  }

  // 7. światło na kadłubie (siatka świateł) i żar na mapie ran — wrak dyszy świeci, póki coś z niego bije
  const fl = 0.72 + 0.28 * Math.sin(t * 27 + v.seed * 40) * Math.sin(t * 11.3 + v.seed * 13);
  const lightP = (9 * lance + 4.5 * (p < 1.5 ? p : 1.5) + 0.9 * ember) * fl * look.glow;
  if (lightP > 0.05) lights.point(x, y, pal.light[0], pal.light[1], pal.light[2], lightP, 7 * R + 260, 40);
  v.stampAcc += dt;
  if (v.stampAcc >= 0.25 && ctx.stamp && (p > 0.05 || lance > 0.05)) {
    v.stampAcc = 0;
    ctx.stamp(v.entity, x - nx * R * 0.7, y - ny * R * 0.7, 1.4 * R, 0.7 + 1.5 * (p < 1 ? p : 1), 0.04);
  }
  return power;
}

// ---------------------------------------------------------------------------------------------------------------
// HARDPOINT — urwane stanowisko broni: wybuch, odpalająca się amunicja (albo ogniwa, albo rakiety), tlenie

/** Co siedzi w stanowisku — od tego zależy, jak „odpala” po zniszczeniu. */
export const HP_KIND = Object.freeze({
  KINETIC: 0,   // naboje (armaty, działka, CIWS, flak): seria wybuchów, smugowce na wszystkie strony, pochodnia z magazynu
  ENERGY: 1,    // ogniwa i kondensatory (plazma, wiązki, szyny): wyładowania, łuki, wyciek plazmy w barwie broni
  ROCKET: 2     // rakiety i torpedy: duże wybuchy głowic i rakiety, które zrywają się z wyrzutni bez celu
});
/** Najwięcej zaplanowanych wybuchów i zerwanych rakiet na jedno stanowisko. */
export const HP_POP_CAP = 16;
export const HP_ROCKET_CAP = 6;
/** Promień stanowiska, dla którego receptura ma skalę 1 [j.]. */
export const HP_REF_RADIUS = 32;

// Ogień prochowy / paliwo rakiet: biało-żółty rdzeń (HDR), ciało pomarańczowe, brzeg ciemnoczerwony
export const FIRE_HOT = [3.1, 2.25, 1.05];
export const FIRE_COOL = [0.95, 0.24, 0.035];
// Ogniwa broni energetycznej: biało-fioletowe jądro, fiolet
export const CELL_HOT = [2.9, 2.5, 3.7];
export const CELL_COOL = [0.42, 0.13, 1.25];
const SMOKE = [0.2, 0.19, 0.185];
const TRACER = [4.4, 3.6, 2.0];
const ION = [1.6, 1.5, 3.0];
const EMBER_GLOW = [1.1, 0.42, 0.1];

/**
 * HARDPOINT — chwila zero: stanowisko wyrwane z gniazda. Błysk, fala samej refrakcji, krótka kula ognia z włókien
 * (we wszystkie strony w płaszczyźnie gry), iskry dookoła, szczątki wieży (duże bryły i drobnica), ciemny dym.
 * v: { x, y, nx, ny — kierunek „na zewnątrz” (świat gry), radius, scale, seed, kind, pal: { hot, cool } }.
 */
export function hardpointBlast(ctx, v) {
  const { jet, gpu, lights, look } = ctx;
  const R = v.radius;
  const S = v.scale;
  const I = look.intensity;
  const hot = v.pal.hot; const cool = v.pal.cool;
  const energy = v.kind === HP_KIND.ENERGY;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(32).life(0.08, 0.08).drag(6, 6).s0(0.9 * R, 0.9 * R).s1((3.6 + 1.6 * I) * R, (3.6 + 1.6 * I) * R)
    .color(hot[0] * 1.1, hot[1] * 1.1, hot[2] * 1.1).color1(cool[0] * 1.6, cool[1] * 1.6, cool[2] * 1.6).mix(16).fade(0.004, 2.2).grow(0.4).emit();
  E(gpu.add, K.GLOW, 1, x, y, nx, ny).z(32).life(0.3, 0.3).drag(4, 4).s0(2 * R, 2 * R).s1(9 * R, 9 * R)
    .color(cool[0], cool[1], cool[2]).color1(cool[0] * 0.12, cool[1] * 0.12, cool[2] * 0.12).mix(6).alpha(0.5, 0.5).fade(0.01, 1.9).grow(0.5).emit();
  lights.flash(x, y, hot[0] * 0.32, hot[1] * 0.32, hot[2] * 0.32, 16 * I * S, 520 * S + 260, 0.24, 2, 0, 45);
  E(gpu.dist, K.SHOCK, 1, x, y, nx, ny).life(0.36, 0.36).s0(0.8 * R, 0.8 * R).s1(10 * R, 10 * R).alpha(0.9, 0.9).fade(0.01, 1.1).emit();
  // kula ognia z włókien: krótka i gęsta, porcje prawie okrągłe (długie włókna we wszystkie strony = gwiazda)
  E(jet, JET.PLASMA, 260 * look.density, x, y, nx, ny).z(26).cone(3.1, 0.25).speed(90, 640).life(0.22, 0.6)
    .s0(0.5 * R, 0.9 * R).s1(2.2 * R, 3.6 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
    .alpha(0.6, 0.95).mix(1.7).grow(0.8).fade(0.02, 1.0).jitter(0.5 * R, 3).preAge(0.03).spin(4.5)
    .x01(look.bands * 0.7, v.seed + 0.15).x23(1, 1.0).emit();
  // iskry rozerwanego stanowiska: dookoła
  E(gpu.spark, energy ? K.SPARK_ION : K.SPARK, 80 * I * S * look.sparks, x, y, nx, ny).cone(3.1, 0.18).speed(160, 900).life(0.35, 1.1).drag(0.2, 0.2)
    .jitter(0.6 * R, 0).colors(energy ? ION : MOLTEN).x01(18, 0.34).x23(0.07, 1.4).emit();
  // szczątki wieży: trzy duże bryły (obudowa, lufy) w stronę „na zewnątrz” i drobnica dookoła
  E(gpu.debris, K.CHUNK, 3 * look.debris, x, y, nx, ny).cone(1.3, 0.18).speed(90, 320).life(4, 7).drag(0, 0)
    .jitter(0.4 * R, 0).s0(0.34 * R, 0.6 * R).s1(0.34 * R, 0.6 * R).color(0.9, 0.38, 0.12).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(3).x01(1.2, 0).emit();
  E(gpu.debris, K.CHUNK, 8 * look.debris, x, y, nx, ny).cone(3.1, 0.18).speed(140, 620).life(3, 6).drag(0, 0)
    .jitter(0.5 * R, 0).s0(0.08 * R, 0.2 * R).s1(0.08 * R, 0.2 * R).color(1.4, 0.6, 0.2).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(9).x01(1.6, 0).emit();
  if (energy) {
    E(gpu.arc, 0, 8, x, y, nx, ny).cone(3.1, 0.18).speed(1.5 * R, 5 * R).life(0.1, 0.32).color(ION[0], ION[1], ION[2]).x01(0.5 * R, 1.5).emit();
  } else {
    // dym wybuchu: ciemne włókna — słońce je rozjaśnia, ogień podświetla od spodu
    E(jet, JET.MIST, 150 * look.density, x, y, nx, ny).z(21).cone(3.1, 0.25).speed(60, 380).life(1.0, 2.0)
      .s0(0.6 * R, 1.0 * R).s1(4 * R, 7 * R).color(SMOKE[0], SMOKE[1], SMOKE[2]).color1(EMBER_GLOW[0] * 4, EMBER_GLOW[1] * 4, EMBER_GLOW[2] * 4)
      .alpha(0.4, 0.7).mix(1.6).grow(0.8).fade(0.05, 0.8).jitter(0.6 * R, 4).preAge(0.03)
      .x01(0.6, v.seed + 0.5).x23(3 * R, 1.0).emit();
  }
}

/**
 * Pojedynczy „strzał” z płonącego stanowiska (wołany z kroku w zaplanowanej chwili): naboje — błysk i smugowce na
 * wszystkie strony; ogniwa — wyładowanie z łukami; rakiety — wybuch głowicy. pow — siła (≈ 0,4–2,2).
 */
function hardpointPop(ctx, v, pow) {
  const { jet, gpu, lights, look } = ctx;
  const R = v.radius;
  const hot = v.pal.hot; const cool = v.pal.cool;
  const a = fxRandom.range(0, 6.2832);
  const off = fxRandom.range(0, 0.55) * R;
  const dx = Math.cos(a); const dy = Math.sin(a);
  const x = v.x + dx * off; const y = v.y + dy * off;
  E(gpu.add, K.GLOW, 1, x, y, dx, dy).z(32).life(0.07, 0.07).drag(6, 6).s0(0.4 * R, 0.4 * R).s1((1.5 + 1.3 * pow) * R, (1.5 + 1.3 * pow) * R)
    .color(hot[0], hot[1], hot[2]).color1(cool[0] * 1.5, cool[1] * 1.5, cool[2] * 1.5).mix(16).fade(0.004, 2.2).grow(0.4).emit();
  lights.flash(x, y, hot[0] * 0.32, hot[1] * 0.32, hot[2] * 0.32, 6 * pow * look.intensity, 3 * R + 240, 0.15, 2, 0, 45);
  // kłąb ognia w stronę strzału
  E(jet, JET.PLASMA, 70 * pow * look.density, x, y, dx, dy).z(26).cone(1.3, 0.25).speed(110, 720).life(0.15, 0.42)
    .s0(0.3 * R, 0.55 * R).s1(1.5 * R, 2.6 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
    .alpha(0.55, 0.9).mix(2.0).grow(0.8).fade(0.02, 1.0).jitter(0.3 * R, 3).preAge(0.03).spin(5)
    .x01(look.bands * 0.7, v.seed + 0.25).x23(1, 1.0).emit();
  if (v.kind === HP_KIND.KINETIC) {
    // smugowce: naboje odpalają bez lufy — lecą, gdzie chcą; w próżni nic ich nie hamuje
    E(gpu.spark, K.SPARK, (3 + 5 * pow) * look.sparks, x, y, dx, dy).cone(3.1, 0.18).speed(2400, 4800).life(0.45, 0.9).drag(0, 0)
      .colors(TRACER).x01(120, 0.78).x23(0.5, 2.7).emit();
    E(gpu.spark, K.SPARK, 12 * pow * look.sparks, x, y, dx, dy).cone(1.5, 0.18).speed(150, 800).life(0.3, 0.9).drag(0.2, 0.2)
      .colors(MOLTEN).x01(16, 0.34).x23(0.07, 1.4).emit();
  } else if (v.kind === HP_KIND.ENERGY) {
    E(gpu.arc, 0, 3 + 3 * pow, x, y, dx, dy).cone(3.1, 0.18).speed(1.5 * R, 5.5 * R).life(0.08, 0.26).color(ION[0], ION[1], ION[2]).x01(0.5 * R, 1.5).emit();
    E(gpu.spark, K.SPARK_ION, 22 * pow * look.sparks, x, y, dx, dy).cone(3.1, 0.18).speed(200, 1000).life(0.3, 0.9).drag(0.2, 0.2)
      .colors(ION).x01(18, 1).x23(1, 1.4).emit();
    E(gpu.dist, K.SHOCK, 1, x, y, dx, dy).life(0.26, 0.26).s0(0.5 * R, 0.5 * R).s1(5 * R, 5 * R).alpha(0.6, 0.6).fade(0.01, 1.2).emit();
  } else {
    // głowica: większy wybuch, iskry, odłamki, fala refrakcji
    E(jet, JET.PLASMA, 150 * pow * look.density, x, y, dx, dy).z(26).cone(3.1, 0.25).speed(120, 760).life(0.2, 0.55)
      .s0(0.45 * R, 0.8 * R).s1(2.2 * R, 3.8 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
      .alpha(0.6, 0.95).mix(1.7).grow(0.8).fade(0.02, 1.0).jitter(0.4 * R, 3).preAge(0.03).spin(4.5)
      .x01(look.bands * 0.7, v.seed + 0.35).x23(1, 1.0).emit();
    E(gpu.spark, K.SPARK, 34 * pow * look.sparks, x, y, dx, dy).cone(3.1, 0.18).speed(200, 1100).life(0.35, 1.1).drag(0.2, 0.2)
      .colors(MOLTEN).x01(18, 0.34).x23(0.07, 1.4).emit();
    E(gpu.debris, K.CHUNK, 2 * look.debris, x, y, dx, dy).cone(3.1, 0.18).speed(160, 600).life(3, 6).drag(0, 0)
      .s0(0.08 * R, 0.2 * R).s1(0.08 * R, 0.2 * R).color(1.4, 0.6, 0.2).color1(STEEL[0], STEEL[1], STEEL[2]).alpha(1, 1).spin(9).x01(1.6, 0).emit();
    E(gpu.dist, K.SHOCK, 1, x, y, dx, dy).life(0.3, 0.3).s0(0.6 * R, 0.6 * R).s1(7 * R, 7 * R).alpha(0.8, 0.8).fade(0.01, 1.2).emit();
  }
  if (v.kind !== HP_KIND.ENERGY) {
    E(jet, JET.MIST, 30 * pow * look.density, x, y, dx, dy).z(21).cone(1.6, 0.25).speed(60, 320).life(0.9, 1.8)
      .s0(0.5 * R, 0.8 * R).s1(3.5 * R, 6 * R).color(SMOKE[0], SMOKE[1], SMOKE[2]).color1(EMBER_GLOW[0] * 4, EMBER_GLOW[1] * 4, EMBER_GLOW[2] * 4)
      .alpha(0.35, 0.6).mix(1.6).grow(0.8).fade(0.05, 0.8).jitter(0.4 * R, 4).preAge(0.03)
      .x01(0.6, v.seed + 0.55).x23(3 * R, 1.0).emit();
  }
}

/**
 * HARDPOINT — krok emitera (co klatkę efektów): zaplanowane „strzały” (v.pops), pochodnia z magazynu albo wyciek
 * ogniwa przez czas odpalania (v.cook), potem tlenie do v.dur. Ustawia v.launch = liczba rakiet do zerwania w tej
 * klatce (rakiety prowadzi fasada — lecą w świecie, bez nośnika kadłuba). v jak w hardpointBlast + { age, cook, dur,
 * pops, popPow, popN, popI, rocketT, rocketN, rocketI, kick, distAcc, stampAcc, arcT, launch, entity }.
 * Zwraca moc tej klatki (0 = cisza).
 */
export function hardpointStep(ctx, v, dt) {
  const { jet, gpu, lights, look } = ctx;
  const t = v.age;
  const R = v.radius;
  const hot = v.pal.hot; const cool = v.pal.cool;
  const kinetic = v.kind === HP_KIND.KINETIC;
  const energy = v.kind === HP_KIND.ENERGY;
  const x = v.x; const y = v.y; const nx = v.nx; const ny = v.ny;
  const rate = Math.sqrt(v.scale) * look.density * dt;
  let power = 0;

  // 1. zaplanowane „strzały”: amunicja, ogniwa, głowice
  while (v.popI < v.popN && t >= v.pops[v.popI]) {
    const pow = v.popPow[v.popI++];
    hardpointPop(ctx, v, pow);
    if (pow > v.kick) v.kick = pow;
  }
  v.kick *= Math.exp(-dt / 0.14);
  v.launch = 0;
  while (v.rocketI < v.rocketN && t >= v.rocketT[v.rocketI]) { v.rocketI++; v.launch++; }

  // 2. pochodnia z magazynu / wyciek ogniwa — przez czas odpalania, podbijana każdym „strzałem”
  const env = smooth01(t / 0.25) * (1 - smooth01((t - v.cook * 0.7) / (v.cook * 0.3)));
  // ogień z magazynu nie jest równą strugą: przygasa, dławi się i wybucha na nowo z każdym „strzałem”
  const flut = 0.62 + 0.38 * Math.sin(t * 19 + v.seed * 37) * Math.sin(t * 7.7 + v.seed * 11);
  const gate = smooth01((0.75 + 0.5 * Math.sin(t * 6.3 + v.seed * 29) * Math.sin(t * 2.9 + v.seed * 5)) / 0.3);
  const torch = env * flut * gate * (kinetic ? 1 : (energy ? 0.8 : 0.6)) + 0.75 * v.kick * (t < v.cook ? 1 : 0.5);
  if (torch > 0.03) {
    // oś pochodni miota się wokół kierunku „na zewnątrz”
    const wob = 0.75 * Math.sin(t * 4.3 + v.seed * 23) * Math.sin(t * 1.7 + v.seed * 7) + 0.2 * Math.sin(t * 11.3 + v.seed * 3);
    const cw = Math.cos(wob); const sw = Math.sin(wob);
    const ax = nx * cw - ny * sw; const ay = nx * sw + ny * cw;
    const tc = torch < 1.6 ? torch : 1.6;
    E(jet, JET.PLASMA, 1300 * tc * rate, x, y, ax, ay).z(26).cone(0.38, 0.2).speed(300, 1450).life(0.24, 0.55)
      .s0(0.32 * R, 0.56 * R).s1(1.9 * R, 3.2 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
      .alpha(0.5, 0.85).mix(3.6).grow(0.9).fade(0.03, 0.9).jitter(0.4 * R, 3).preAge(dt).spin(4)
      .x01(look.bands, v.seed).x23(1, 1.5).emit();
    if (energy) {
      v.arcT -= dt;
      if (v.arcT <= 0) {
        v.arcT = fxRandom.range(0.07, 0.24);
        E(gpu.arc, 0, 2, x, y, nx, ny).cone(3.1, 0.18).speed(1.4 * R, 4.6 * R).life(0.08, 0.22).color(ION[0], ION[1], ION[2]).x01(0.45 * R, 1.4).emit();
      }
      E(gpu.spark, K.SPARK_ION, 40 * tc * dt * look.sparks, x, y, ax, ay).cone(0.8, 0.18).speed(200, 900).life(0.3, 0.9).drag(0.2, 0.2)
        .colors(ION).x01(16, 1).x23(1, 1.3).emit();
    } else {
      // dym prochowy: ciemne włókna obok ognia
      E(jet, JET.MIST, 520 * tc * rate, x, y, ax, ay).z(21).cone(0.55, 0.22).speed(180, 620).life(1.1, 2.2)
        .s0(0.4 * R, 0.7 * R).s1(4 * R, 7 * R).color(SMOKE[0], SMOKE[1], SMOKE[2]).color1(EMBER_GLOW[0] * 4, EMBER_GLOW[1] * 4, EMBER_GLOW[2] * 4)
        .alpha(0.34, 0.6).mix(2.6).grow(0.9).fade(0.05, 0.8).jitter(0.5 * R, 4).preAge(dt)
        .x01(look.bands, v.seed + 0.5).x23(3 * R, 1.3).emit();
      E(gpu.spark, K.SPARK, 46 * tc * dt * look.sparks, x, y, ax, ay).cone(0.7, 0.18).speed(200, 950).life(0.35, 1.1).drag(0.2, 0.2)
        .jitter(0.4 * R, 0).colors(MOLTEN).x01(18, 0.34).x23(0.07, 1.4).emit();
    }
    v.distAcc += dt;
    if (v.distAcc >= 0.08) {
      v.distAcc = 0;
      E(gpu.dist, K.HEAT, 1, x, y, ax, ay).offset(0.8 * R, 0.8 * R).speed(220, 340).life(0.45, 0.7).s0(1.1 * R, 1.1 * R).s1(4 * R, 5.5 * R)
        .alpha(0.6 * (tc < 1 ? tc : 1) * look.refraction, 0.6 * (tc < 1 ? tc : 1) * look.refraction).fade(0.1, 1.4).grow(0.6).emit();
    }
    power += torch;
  }

  // 3. tlenie po odpalaniu: mały płomień, dym, żar — gaśnie do końca
  const u2 = t <= v.cook ? 0 : Math.min(1, (t - v.cook) / Math.max(0.1, v.dur - v.cook));
  const ember = t <= v.cook * 0.6 ? 0 : (t <= v.cook ? 0.5 : (1 - u2) * (1 - u2));
  if (ember > 0.02) {
    E(jet, JET.PLASMA, 260 * ember * rate, x, y, nx, ny).z(25).cone(0.85, 0.2).speed(60, 330).life(0.3, 0.75)
      .s0(0.3 * R, 0.55 * R).s1(1.4 * R, 2.4 * R).color(hot[0], hot[1], hot[2]).color1(cool[0], cool[1], cool[2])
      .alpha(0.4, 0.75).mix(2.0).grow(0.85).fade(0.05, 1.0).jitter(0.45 * R, 3).preAge(dt).spin(3.4)
      .x01(0.7, v.seed + 0.8).x23(0.8, 1.0).emit();
    if (!energy) {
      E(jet, JET.MIST, 190 * ember * rate, x, y, nx, ny).z(21).cone(0.8, 0.22).speed(50, 260).life(1.3, 2.6)
        .s0(0.45 * R, 0.8 * R).s1(3.5 * R, 6.5 * R).color(SMOKE[0], SMOKE[1], SMOKE[2]).color1(EMBER_GLOW[0] * 4, EMBER_GLOW[1] * 4, EMBER_GLOW[2] * 4)
        .alpha(0.3, 0.55).mix(1.8).grow(0.85).fade(0.08, 0.8).jitter(0.5 * R, 4).preAge(dt)
        .x01(0.6, v.seed + 0.6).x23(2.5 * R, 1.0).emit();
    } else {
      v.arcT -= dt;
      if (v.arcT <= 0 && u2 < 0.7) {
        v.arcT = fxRandom.range(0.3, 1.1);
        E(gpu.arc, 0, 2, x, y, nx, ny).cone(3.1, 0.18).speed(1.2 * R, 3.6 * R).life(0.08, 0.2).color(ION[0], ION[1], ION[2]).x01(0.4 * R, 1.3).emit();
      }
    }
    E(gpu.spark, energy ? K.SPARK_ION : K.SPARK, 10 * ember * dt * look.sparks, x, y, nx, ny).cone(1.3, 0.18).speed(60, 420).life(0.5, 1.4).drag(0.2, 0.2)
      .jitter(0.4 * R, 0).colors(energy ? ION : MOLTEN).x01(12, energy ? 1 : 0.34).x23(energy ? 1 : 0.07, 1.3).emit();
    power += 0.2 * ember;
  }

  // 4. światło na kadłubie i żar na mapie ran
  const fl = 0.7 + 0.3 * Math.sin(t * 29 + v.seed * 40) * Math.sin(t * 12.1 + v.seed * 13);
  const lightP = (4.5 * (torch < 1.6 ? torch : 1.6) + 1.2 * ember) * fl * look.glow;
  if (lightP > 0.05) lights.point(x, y, hot[0] * 0.32, hot[1] * 0.32, hot[2] * 0.32, lightP, 6 * R + 240, 40);
  v.stampAcc += dt;
  if (v.stampAcc >= 0.25 && ctx.stamp && (torch > 0.1 || ember > 0.15)) {
    v.stampAcc = 0;
    ctx.stamp(v.entity, x, y, 1.3 * R, 0.5 + 1.3 * (torch < 1 ? torch : 1) + 0.5 * ember, 0.05);
  }
  return power;
}

/**
 * Zerwana rakieta — krok (co klatkę efektów; pozycja i prędkość w ŚWIECIE GRY, bez nośnika kadłuba): płomień silnika,
 * smuga dymu, światło. r: { x, y, vx, vy, ang, age, life }. scale — skala stanowiska.
 */
export function rocketStep(ctx, r, scale, dt) {
  const { jet, lights, look } = ctx;
  const dx = Math.cos(r.ang); const dy = Math.sin(r.ang);
  // dopalanie: w ostatnich 0,2 s silnik gaśnie
  const k = r.life - r.age < 0.2 ? Math.max(0, (r.life - r.age) / 0.2) : 1;
  const S = 18 * scale;
  // Emisja po DRODZE klatki: rakieta robi w klatce kilkadziesiąt jednostek — paczka z jednego punktu leżałaby grudkami
  // co klatkę („łańcuszek”), więc klatka dzieli się na odcinki nie dłuższe niż porcja dymu.
  const sp = Math.sqrt(r.vx * r.vx + r.vy * r.vy);
  const n = Math.min(4, Math.max(1, Math.ceil(sp * dt / (0.7 * S))));
  const sub = dt / n;
  for (let i = 0; i < n; i++) {
    const back = sub * i;
    const px = r.x - r.vx * back; const py = r.y - r.vy * back;
    E(jet, JET.PLASMA, 420 * k * look.density * sub, px, py, -dx, -dy).z(27).cone(0.2, 0.2).speed(260, 620).life(0.14, 0.3)
      .s0(0.5 * S, 0.9 * S).s1(1.6 * S, 2.6 * S).color(FIRE_HOT[0], FIRE_HOT[1], FIRE_HOT[2]).color1(FIRE_COOL[0], FIRE_COOL[1], FIRE_COOL[2])
      .alpha(0.6, 0.95).mix(3.2).grow(0.9).fade(0.03, 1.0).preAge(sub).spin(7).vel(r.vx, -r.vy)
      .x01(0.5, 0.3).x23(1, 1.3).emit();
    // dym silnika rakiety: jasnoszary w słońcu, zostaje w miejscu emisji (tylko lekki pęd rakiety)
    E(jet, JET.MIST, 260 * k * look.density * sub, px, py, -dx, -dy).z(21).cone(0.5, 0.22).speed(20, 140).life(1.0, 1.9)
      .s0(0.7 * S, 1.1 * S).s1(3.5 * S, 6 * S).color(0.5, 0.49, 0.47).color1(EMBER_GLOW[0] * 2.5, EMBER_GLOW[1] * 2.5, EMBER_GLOW[2] * 2.5)
      .alpha(0.4, 0.65).mix(1.5).grow(0.8).fade(0.06, 0.8).preAge(sub).vel(r.vx * 0.12, -r.vy * 0.12)
      .x01(0.5, 0.7).x23(3 * S, 1.0).emit();
  }
  lights.point(r.x, r.y, 1.0, 0.62, 0.28, 2.6 * k * look.glow, 190 * scale + 140, 40);
}

/** Zerwana rakieta — koniec lotu z wybuchem głowicy (mały: to nie trafienie, tylko samolikwidacja bez celu). */
export function rocketPop(ctx, r, scale) {
  const { jet, gpu, lights, look } = ctx;
  const S = 14 * scale;
  E(gpu.add, K.GLOW, 1, r.x, r.y, 1, 0).z(32).life(0.08, 0.08).drag(6, 6).s0(1.2 * S, 1.2 * S).s1(6 * S, 6 * S)
    .colors(FIRE_HOT, FIRE_COOL).mix(16).fade(0.004, 2.2).grow(0.4).emit();
  lights.flash(r.x, r.y, 1.0, 0.7, 0.33, 7 * look.intensity, 260 * scale + 200, 0.18, 2, 0, 45);
  E(jet, JET.PLASMA, 130 * look.density, r.x, r.y, 1, 0).z(26).cone(3.1, 0.25).speed(80, 560).life(0.18, 0.45)
    .s0(1.2 * S, 2 * S).s1(5 * S, 8 * S).color(FIRE_HOT[0], FIRE_HOT[1], FIRE_HOT[2]).color1(FIRE_COOL[0], FIRE_COOL[1], FIRE_COOL[2])
    .alpha(0.6, 0.95).mix(1.7).grow(0.8).fade(0.02, 1.0).preAge(0.03).spin(4.5).vel(r.vx * 0.3, -r.vy * 0.3)
    .x01(0.6, 0.45).x23(1, 1.0).emit();
  E(gpu.spark, K.SPARK, 36 * look.sparks, r.x, r.y, 1, 0).cone(3.1, 0.18).speed(160, 900).life(0.3, 1.0).drag(0.2, 0.2)
    .colors(MOLTEN).x01(16, 0.34).x23(0.07, 1.4).vel(r.vx * 0.3, -r.vy * 0.3).emit();
  E(gpu.dist, K.SHOCK, 1, r.x, r.y, 1, 0).life(0.26, 0.26).s0(0.8 * S, 0.8 * S).s1(9 * S, 9 * S).alpha(0.6, 0.6).fade(0.01, 1.2).emit();
}
