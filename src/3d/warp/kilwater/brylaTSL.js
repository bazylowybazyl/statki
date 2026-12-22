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
//   • obrys to wypukła rura z pierścieni (ściany TYLNE — jedna warstwa na promień, także z kamerą w środku) i służy tylko
//     do pokrycia pikseli: wierzchołki nie są obcinane bliską płaszczyzną kamery (w skoku leży ~1 tys. j. od oka i wycinała
//     efekt z kadru), promień idzie od oka do ściany tylnej krokiem dobranym do treści (`krokMarszu`: pusta przestrzeń
//     długim skokiem, cienka powłoka drobno), a nie równym podziałem cięciwy; prototyp liczył cały ekran w sferze;
//   • zasłanianie: głębia fragmentu = pierwsza widoczna gęstość na promieniu (rzecz przed nią zasłania bryłę, rzecz za nią
//     jej nie ucina), a kule planet kończą marsz na swojej powierzchni (`uKule`);
//   • szum żyłek: ten sam wzór, ale węzły siatki z małej tekstury 3D zamiast haszy (`szum3`), a prawa i lewa strona śladu
//     przenikają się przy osi (prototyp miał tam prosty szew);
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
// ŁADOWANIE (user 2026-12-22 o wirze i wiązce w ładowaniu: „jest slabym efektem - cos sie rkeci bez sensu do przodu
// wydluza”): domyślnie „naciąg” (`naciag.js`) — bryła rysuje wgniecenie tła, obłok i światło przy burtach (`poleNaciagu`)
// oraz czapę i początek śladu lotu, komety rysuje `nitkiTSL.js`; wir z wiązką w ładowaniu zostały pod przełącznikiem gry.
// Uniformy od zer (pułapka 46); zmienne z typem ze stałej (pułapka 40).

import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, Break, Discard, abs, atan, cameraProjectionMatrix, clamp, cos, cross, depth, dot, exp, float, floor, fract, int, length, max,
  min, mix, modelViewMatrix, normalize, select, positionGeometry, pow, screenCoordinate, screenUV, sin, sqrt, step, uniform, uniformArray,
  varyingProperty, vec2, vec3, vec4, texture, texture3D
} from 'three/tsl';
import { gs } from './kilwaterTSL.js';

const TAU = Math.PI * 2;

/** Strojenie bryły (geometria i marsz — nie wygląd; wygląd to stałe prototypu w shaderze). */
export const BRYLA = Object.freeze({
  pierscienie: 128,          // pierścieni obrysu wzdłuż toru
  wokol: 32,                 // odcinków wokół osi
  gestosc: 1.6,              // pierścienie gęściej przy statku (odległość ∝ t^gestosc)
  kroki: 72,                 // najwyżej kroków marszu od oka do ściany tylnej (krok dobiera `krokMarszu`; zwykle 25–45)
  krokOgona: 0.09,           // krok w śladzie [części promienia jego przekroju]
  krokCzapy: 0.18,           // krok w powłoce czapy [j. prototypu]
  krokZylek: 1.0,            // krok wzdłuż toru (żyłki) [j. prototypu]
  kul: 4,                    // kul ciał niebieskich, które mogą zasłonić bryłę (najbliższe okrętowi)
  bliskaSciany: 0.02,        // własna bliska płaszczyzna obrysu [j. prototypu od oka]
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
  // kadłub w j. prototypu (kapsuła zwężona ku dziobowi) — ładowanie „naciąg” liczy odległość od burt
  kadlub: Object.freeze({ rufa: -2.2, dziob: 3.9, rRufa: 1.25, rDziob: 0.36, splaszczenie: 1.9 }),
  zasiegWgniecenia: 4.5,     // refrakcja ładowania sięga tyle od burt [j. prototypu]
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
export function promienObrysu(s, cieplo = 1, wir = 0, zacisk = 0, wiazkaDo = -1e9, zbieg = 0, naciag = 0) {
  let r = promienOtoczki(s, cieplo, zbieg);
  if (naciag > 0) r = Math.max(r, promienNaciagu(s, naciag) * BRYLA.zapasPromienia);
  const W = BRYLA.wir;
  if (wir > 0.002 && s > W.wylot - 2 && s < W.szyjka + 2.5) {
    const rf = promienWiru(s, zacisk);
    r = Math.max(r, (rf + 3 * (0.45 + 0.12 * rf)) * BRYLA.zapasPromienia);
  }
  if (s > BRYLA.srodekKadluba - 1 && s < wiazkaDo + 2.5) r = Math.max(r, BRYLA.wiazka.r * BRYLA.wiazka.halo * 2.2);
  return r;
}

/** Promień powłoki w odległości D od burt w miejscu x (kapsuła zwężona ku dziobowi — `BRYLA.kadlub`, lustro `odKadluba`). */
export function promienNaciagu(x, D) {
  const K = BRYLA.kadlub, xa = Math.min(K.dziob, Math.max(K.rufa, x));
  const r = D + K.rRufa + (K.rDziob - K.rRufa) * (xa - K.rufa) / (K.dziob - K.rufa);
  return Math.sqrt(Math.max(0, r * r - (x - xa) * (x - xa)));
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
  uOgonZbieg: uniform(0),
  uGora: uniform(new THREE.Vector3(0, 0, 0)),     // góra okrętu w scenie — przekrój bryły przechyla się z kadłubem
  uFi0: uniform(0),                               // pierścień najbliższy oku (pierwsze przybliżenie układu na promieniu)
  uCzapaR: uniform(0),                            // zasięg czapy od osi [j. prot.]: w ładowaniu rośnie od dziobu, w locie pełny
  uKule: uniformArray(Array.from({ length: BRYLA.kul }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName('brylaKule'),
  // ładowanie „naciąg”: siła, dwie powłoki ściągane na kadłub (odległość od burt [j. prot.], siła), płaszcz przy burtach,
  // faza napływu komet
  uLad: uniform(0),
  uLadPowloki: uniform(new THREE.Vector4(0, 0, 0, 0)),   // (D1, A1, D2, A2)
  uLadPlaszcz: uniform(0),
  uLadFaza: uniform(0),
  uLadZwez: uniform(0),                           // pochylenie dalekich końców nitek do przodu (rośnie z napięciem)
  uLadZasieg: uniform(5),                         // dokąd od burt sięgają nitki
  uProsty: uniform(0)                             // 1 — oś bryły prosta: układ (s, u, v) z jednej ramki, bez szukania pierścienia
};

/** Ramka poprzeczna toru: { Rh — prawa burta, Bv — góra } dla stycznej Tg (góra okrętu `uGora`). Wklejana. */
export function poprzek(Tg) {
  const rh0 = cross(Tg, UB.uGora);
  const Rh = vec3(0.0).toVar();
  Rh.assign(rh0.div(max(length(rh0), 1e-6)));
  const Bv = vec3(0.0).toVar();
  Bv.assign(cross(Rh, Tg));
  return { Rh, Bv };
}

/** Barwa światła bryły i nitek z gęstości żyłek (prototyp): głęboki błękit → cyjan → biel (HDR). Wklejana. */
export const barwaPiany = (foam) => vec3(0.06, 0.34, 0.88).mul(gs(0.05, 0.52, foam)).mul(0.90)
  .add(vec3(0.22, 0.76, 1.00).mul(gs(0.36, 1.08, foam)).mul(1.22))
  .add(vec3(0.95, 0.99, 1.00).mul(gs(0.86, 1.82, foam)).mul(1.55));

/** g(sB) w shaderze (wklejana): zmienna z typem ze stałej (pułapka 40). */
function rozchylOgonaTSL(sBehind) {
  const g = float(0.0).toVar();
  g.assign(sBehind.div(float(1.0).add(sBehind.mul(UB.uOgonZbieg))));
  return g;
}

// ---- szum prototypu: siatka wartości losowych (tekstura) → szum3 → grzbiety ridgedVeins3D (wklejane) ----
/** Bok siatki szumu; siatka się powtarza, ślad skoku ma ~40 oczek najgrubszej oktawy. */
const SIATKA_SZUMU = 64;
/** Wartości losowe w węzłach siatki (0…255), powtarzalne z ziarna. */
export function daneSiatkiSzumu(n = SIATKA_SZUMU, ziarno = 0x4b57) {
  const d = new Uint8Array(n * n * n);
  let a = ziarno >>> 0;
  for (let i = 0; i < d.length; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    d[i] = (t ^ (t >>> 14)) >>> 24;
  }
  return d;
}
let _siatkaSzumu = null;
function siatkaSzumu() {
  if (_siatkaSzumu) return _siatkaSzumu;
  const t = new THREE.Data3DTexture(daneSiatkiSzumu(), SIATKA_SZUMU, SIATKA_SZUMU, SIATKA_SZUMU);
  t.name = 'warp:kilwater:szum';
  t.format = THREE.RedFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  _siatkaSzumu = t;
  return t;
}
/**
 * Szum wartości prototypu (`vnoise3`): wygładzony ułamek idzie we współrzędną, osiem węzłów miesza filtr tekstury — jeden
 * odczyt zamiast ośmiu haszy (szum był ponad połową kosztu bryły).
 */
const szum3 = (p) => {
  const f = fract(p);
  return texture3D(siatkaSzumu(), floor(p).add(f.mul(f).mul(float(3.0).sub(f.mul(2.0)))).add(0.5).div(SIATKA_SZUMU)).level(0).x;
};

// mat3 GLSL prototypu (kolumny): rot · p = c0 · p.x + c1 · p.y + c2 · p.z
const ROT_C0 = vec3(0.80, -0.48, 0.36), ROT_C1 = vec3(0.48, 0.85, 0.22), ROT_C2 = vec3(-0.36, 0.22, 0.91);
/** Średnia `ridgedVeins3D`: cztery oktawy (0,56 + 0,28 + 0,14 + 0,07) × średni sześcian grzbietu 0,427. */
const SREDNIE_ZYLKI = 0.448;
function ridgedVeins3D(p0) {
  const p = vec3(0.0).toVar();
  p.assign(p0);
  const sum = float(0.0).toVar();
  const F = UB.uFlowPhase;
  let amp = 0.56;
  for (let o = 0; o < 4; o++) {
    const ridge = float(0.0).toVar();
    ridge.assign(float(1.0).sub(abs(szum3(p).mul(2.0).sub(1.0))));
    sum.addAssign(ridge.mul(ridge).mul(ridge).mul(amp));
    if (o < 3) {
      p.assign(ROT_C0.mul(p.x).add(ROT_C1.mul(p.y)).add(ROT_C2.mul(p.z)).mul(2.12)
        .add(vec3(F.mul(0.14), F.mul(-0.19), F.mul(0.11))));
    }
    amp *= 0.5;
  }
  return sum;
}

/** Zasięg czapy od osi: w ładowaniu skrapla się od dziobu na boki (`uCzapaR` rośnie), w locie bez wpływu. */
const zasiegCzapy = (r2) => gs(UB.uCzapaR.add(1.1), UB.uCzapaR.sub(0.9), sqrt(r2.add(1e-4)));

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
      const spread = exp(rBowSq.mul(-0.048)).mul(gs(-8.5, 1.5, s)).mul(zasiegCzapy(rBowSq));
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

const powlokaNaciagu = (D, D0) => {
  const n = D.sub(D0).div(float(0.22).add(D0.mul(0.26)));
  return exp(n.mul(n).negate());
};

/** Zmienne naciągu w punkcie — liczone RAZ na próbkę, czyta je krok marszu, obwiednia, refrakcja i gęstość. */
export const zmienneNaciagu = () => ({
  x: float(0.0).toVar(),        // miejsce wzdłuż kadłuba
  r: float(0.0).toVar(),        // odległość od osi kapsuły kadłuba
  D: float(0.0).toVar(),        // odległość od burt, przy burtach i w kadłubie 0
  fala: float(0.0).toVar(),     // dwie fale jasności ściągane na burty
  plaszcz: float(0.0).toVar(),
  pole: float(0.0).toVar()      // dokąd sięgają nitki
});
/** Odległość od burt i pola ładowania w (s, u, v). Kadłub = kapsuła zwężona ku dziobowi (`BRYLA.kadlub`). Wklejana. */
export function poleNaciagu(n, suv) {
  const K = BRYLA.kadlub;
  n.x.assign(suv.x);
  const xa = float(0.0).toVar();
  xa.assign(clamp(n.x, K.rufa, K.dziob));
  const dx = n.x.sub(xa), v2 = suv.z.mul(K.splaszczenie);
  n.r.assign(sqrt(dx.mul(dx).add(suv.y.mul(suv.y)).add(v2.mul(v2)).add(1e-6)));
  n.D.assign(max(n.r.sub(mix(float(K.rRufa), float(K.rDziob), xa.sub(K.rufa).div(K.dziob - K.rufa))), 0.0));
  const P = UB.uLadPowloki, D = n.D;
  n.fala.assign(powlokaNaciagu(D, P.x).mul(P.y).add(powlokaNaciagu(D, P.z).mul(P.w)));
  // płaszcz: za rufą świeci ślad lotu, nie on
  n.plaszcz.assign(exp(D.mul(D).div(UB.uLadPlaszcz.mul(-0.20).sub(0.06))).mul(UB.uLadPlaszcz).mul(gs(-3.6, -1.2, n.x)));
  n.pole.assign(exp(D.mul(-0.46)).mul(gs(UB.uLadZasieg, UB.uLadZasieg.mul(0.25), D)));
}
/** Gradient potencjału refrakcji ładowania (wgniecenie wokół kadłuba) w układzie (s, u, v) — wzór, bez różnic. Wklejana. */
function gradientNaciagu(n, suv) {
  const K = BRYLA.kadlub;
  const dp = n.D.div(-3.0).mul(exp(n.D.mul(n.D).div(-6.0))).mul(float(0.9).add(n.fala.mul(0.5))).mul(UB.uLad);
  return vec3(n.x.sub(clamp(n.x, K.rufa, K.dziob)), suv.y, suv.z.mul(K.splaszczenie * K.splaszczenie)).mul(dp.div(n.r));
}
/** atan2 bez osobliwości w zerze (WGSL atan2(0, 0) — wynik nieokreślony). */
function atan2Bezpieczny(y, x) {
  return atan(y, select(abs(x).lessThan(1e-6).and(abs(y).lessThan(1e-6)), float(1e-6), x));
}

/** Gęstość i barwa (sampleVolumetricWake3D, bez ładowania i fali kopu): (s, u, v) → vec4(rgb, sigma). Wklejana. */
function probkaObjetosci(suv, nac) {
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
  // prototyp rozsuwa żyłki skokiem sign(u) / sign(v) — zza rufy widać go jako prosty szew przez środek ogona; tu obie strony
  // przenikają się w pasie przy osi (w poprzek), a w pionie przesunięcie rośnie płynnie
  const sZylek = sBehind.mul(0.23).sub(F.mul(1.42));
  const vZylek = float(0.0).toVar();
  vZylek.assign(v.mul(1.05).sub(clamp(v.div(rozB.mul(0.16).add(0.1)), -1.0, 1.0).mul(rozB).mul(0.08)));
  const prawa = float(0.0).toVar();
  prawa.assign(clamp(u.div(rozB.mul(0.14).add(0.24)).add(0.5), 0.0, 1.0));
  const v138 = v.mul(1.38);
  const rBowSq = float(0.0).toVar();
  rBowSq.assign(u.mul(u).add(v138.mul(v138)));
  const dBow = float(0.0).toVar();
  dBow.assign(s.sub(float(4.65).sub(rBowSq.mul(0.25))));
  // żyłki (osiem szumów) tylko tam, gdzie je widać: przy powłoce czapy i w śladzie
  const wCzapie = s.greaterThan(-8.5).and(UB.uWarpFactor.greaterThan(0.01)).and(abs(dBow.add(0.4)).lessThan(2.2))
    .and(rBowSq.lessThan(UB.uCzapaR.add(1.1).mul(UB.uCzapaR.add(1.1))));
  const wSladzie = sBehind.greaterThan(UB.uTrailHeadBack).and(ellipR.lessThan(1.80)).and(sBehind.lessThan(UB.uTrailTailBack));
  const veins = float(0.0).toVar();
  const fineVeins = float(0.0).toVar();
  If(wCzapie.or(wSladzie), () => {
    const strona = (bok, waga) => If(waga.greaterThan(0.01), () => {
      const c = vec3(0.0).toVar();
      c.assign(vec3(sZylek, u.mul(0.82).sub(rozB.mul(0.14 * bok)), vZylek));
      veins.addAssign(ridgedVeins3D(c).mul(waga));
      fineVeins.addAssign(ridgedVeins3D(c.mul(2.18).add(vec3(4.1, -2.3, 1.7))).mul(waga));
    });
    const lewa = float(1.0).sub(prawa);
    strona(1.0, prawa);
    strona(-1.0, lewa);
    // średnia dwóch wzorów ma mniejszy kontrast — wraca do kontrastu jednego (SREDNIE_ZYLKI — średnia ridgedVeins3D)
    const kontrast = float(1.0).div(sqrt(prawa.mul(prawa).add(lewa.mul(lewa))));
    veins.assign(max(veins.sub(SREDNIE_ZYLKI).mul(kontrast).add(SREDNIE_ZYLKI), 0.0));
    fineVeins.assign(max(fineVeins.sub(SREDNIE_ZYLKI).mul(kontrast).add(SREDNIE_ZYLKI), 0.0));
  });
  // A) czapa spiętrzenia
  If(wCzapie, () => {
    const spread = float(0.0).toVar();
    spread.assign(exp(rBowSq.mul(-0.048)).mul(gs(-8.5, 1.5, s)).mul(zasiegCzapy(rBowSq)));
    const bowShell = exp(dBow.mul(dBow).div(-0.36)).mul(spread).mul(UB.uWarpFactor);
    const de = dBow.add(0.95);
    const bowEcho = exp(de.mul(de).div(-0.48)).mul(spread).mul(0.42).mul(UB.uWarpFactor);
    density.addAssign(bowShell.mul(0.36).add(bowEcho.mul(0.16)));
    vein.addAssign(bowShell.mul(float(0.95).add(fineVeins.mul(0.65))).add(bowEcho.mul(0.45)));
  });
  // B) bryła kilwateru za okrętem
  If(wSladzie, () => {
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
  // ŁADOWANIE „NACIĄG”: obłok przy kadłubie i płaszcz na burtach; komety na nitkach rysuje nitkiTSL.js
  If(UB.uLad.greaterThan(0.002), () => {
    const mgla = float(0.0).toVar();
    mgla.assign(nac.pole.mul(exp(nac.D.mul(-0.55))).mul(gs(-3.0, 1.5, nac.x)));   // obłok przy dziobie i burtach, nie za rufą
    density.addAssign(mgla.mul(0.05).add(nac.plaszcz.mul(0.45)).mul(UB.uLad));
    vein.addAssign(mgla.mul(0.34).add(nac.plaszcz.mul(1.15)).mul(UB.uLad));
  });
  density.mulAssign(UB.uUserWake);
  const foam = float(0.0).toVar();
  foam.assign(vein.mul(UB.uUserWake));
  return vec4(barwaPiany(foam), density);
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
 * Krok marszu w punkcie (s, u, v) przy kierunku (ds, du, dv) → vec2(odległość do najbliższej treści, krok próbkowania).
 * Odległości są dolnym oszacowaniem, więc skok przez pustkę nie przeskoczy powłoki; krok próbkowania wynika z tego, jak
 * szybko promień przecina cienkie elementy (powłoka czapy, płaszcz stożka, żyłki wzdłuż osi). Wklejana.
 */
function krokMarszu(suv, kier, nac) {
  const s = suv.x, u = suv.y, v = suv.z;
  const ds = kier.x, du = kier.y, dv = kier.z;
  const odl = float(1e5).toVar();
  const krok = float(0.0).toVar();
  krok.assign(float(BRYLA.krokZylek).div(abs(ds).add(0.35)));              // żyłki: ~4 j. wzdłuż osi, drobne ~2 j.
  // czapa: f = s − 4,65 + 0,25 r²  (r z v · 1,38), treść przy |f| < 1,5, r < 10, s > −9
  If(UB.uWarpFactor.greaterThan(0.01), () => {
    const v2 = v.mul(1.9044);
    const r2 = u.mul(u).add(v.mul(v2)).toVar();
    const f = s.sub(4.65).add(r2.mul(0.25)).toVar();
    const g2 = u.mul(u).add(v2.mul(v2)).mul(0.25).add(1.0).toVar();
    const h = max(abs(f).sub(1.5), 0.0);
    const doCzapy = h.mul(2.0).div(sqrt(g2).add(sqrt(g2.add(h))));
    const pozaZasiegiem = max(sqrt(r2).sub(min(UB.uCzapaR.add(1.1), 10.0)).mul(0.72), float(-9.0).sub(s));
    odl.assign(min(odl, max(doCzapy, max(pozaZasiegiem, 0.0))));
    const tempo = abs(ds.add(u.mul(du).add(v2.mul(dv)).mul(0.5)));
    krok.assign(min(krok, float(BRYLA.krokCzapy).add(max(abs(f).sub(0.8), 0.0).mul(0.6)).div(max(tempo, 0.35))));
  });
  // stożek za rufą: treść przy ellipR < 1,85 i sB między początkiem a końcem śladu
  If(UB.uTrailTailBack.greaterThan(UB.uTrailHeadBack.add(0.2)), () => {
    const sB = float(3.4).sub(s).toVar();
    const roz = rozchylOgonaTSL(max(sB, 0.0));
    const wu = float(0.62).add(roz.mul(0.212)).toVar();
    const wv = float(0.44).add(roz.mul(0.118)).toVar();
    const eR = length(vec2(u.div(wu), v.div(wv))).toVar();
    const doStozka = max(eR.sub(1.85).mul(wv).mul(0.9), max(UB.uTrailHeadBack.sub(sB), sB.sub(UB.uTrailTailBack)));
    odl.assign(min(odl, max(doStozka, 0.0)));
    If(eR.lessThan(2.0), () => {
      const tempo = length(vec2(du.div(wu), dv.div(wv))).add(abs(ds).mul(eR).mul(0.21).div(wu));
      krok.assign(min(krok, float(BRYLA.krokOgona).div(max(tempo, 0.02))));
    });
  });
  If(UB.uWiazka.greaterThan(0.002), () => {
    const r = length(vec2(u, v)).toVar();
    odl.assign(min(odl, max(max(r.sub(1.9), max(float(BRYLA.srodekKadluba - 1.0).sub(s), s.sub(UB.uWiazkaDo.add(2.5)))), 0.0)));
    If(r.lessThan(2.2), () => { krok.assign(min(krok, float(0.13).div(max(length(vec2(du, dv)), 0.1)))); });
  });
  If(UB.uLad.greaterThan(0.002), () => {
    odl.assign(min(odl, max(nac.D.sub(BRYLA.zasiegWgniecenia).mul(0.8), 0.0)));
    krok.assign(min(krok, nac.D.mul(0.30).add(0.16)));           // płaszcz przy burtach drobno, obłok i wgniecenie grubo
  });
  If(UB.uWir.greaterThan(0.002), () => {
    const r = length(vec2(u, v));
    odl.assign(min(odl, max(max(r.sub(11.5), max(float(BRYLA.wir.wylot - 2.0).sub(s), s.sub(BRYLA.wir.szyjka + 2.5))), 0.0)));
    krok.assign(min(krok, float(0.35)));
  });
  return vec2(odl, krok);
}

/**
 * Materiał bryły (graf RAZ): jedna siatka dla kamery poza obrysem i w obrysie. Ściany TYLNE wypukłego obrysu wyznaczają
 * piksele i koniec marszu; promień idzie od oka. Wierzchołki mają własną bliską płaszczyznę (`BRYLA.bliskaSciany`) — kamera
 * skoku stawia swoją w 10% odległości od okrętu i obcinała ściany bliższe oku. Głębię fragmentu pisze shader: pierwsza
 * widoczna gęstość na promieniu. `backdrop` — Core3D.kilwaterBackdrop.texture.
 */
export function createBrylaMaterial(backdrop, N = BRYLA.pierscienie, M = BRYLA.wokol) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'kilwater: bryła';
  m.transparent = false;                 // lista nieprzezroczystych (jak tafla); kolor zastępuje piksel (tło z kopii)
  m.depthWrite = false;
  m.depthTest = true;                    // rzecz bliżej oka niż pierwsza widoczna gęstość zasłania bryłę
  m.side = THREE.BackSide;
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
  const S = UB.uSlad;
  m.vertexNode = Fn(() => {
    const i = int(positionGeometry.x);
    const A = vec4(0.0).toVar();
    A.assign(S.element(i));
    const Tv = vec4(0.0).toVar();
    Tv.assign(S.element(i.add(N)));
    const Tg = vec3(0.0).toVar();
    Tg.assign(normalize(Tv.xyz));
    const { Rh, Bv } = poprzek(Tg);
    const th = positionGeometry.y.mul(TAU / M);
    const rad = step(0.0, positionGeometry.y).mul(Tv.w).mul(UB.uKP);   // środek denka (y = −1) — promień 0
    const p = vec3(0.0).toVar();
    p.assign(A.xyz.add(Rh.mul(cos(th)).add(Bv.mul(sin(th))).mul(rad)));
    vPos.assign(p);
    const c = vec4(0.0).toVar();
    c.assign(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(p, 1.0))));
    return vec4(c.x, c.y, c.w.sub(UB.uKP.mul(BRYLA.bliskaSciany)), c.w);
  })();

  // ramka toru w indeksie pierścienia fi (float): środek [j. prot.], styczna, s
  const rama = (fi) => {
    const f = clamp(fi, 0.0, N - 1.0);
    const i0 = int(floor(f));
    const i1 = int(min(floor(f).add(1.0), N - 1.0));
    const fr = f.sub(floor(f));
    const a = vec4(0.0).toVar();
    a.assign(mix(S.element(i0), S.element(i1), fr));
    const t = vec3(0.0).toVar();
    t.assign(mix(S.element(i0.add(N)).xyz, S.element(i1.add(N)).xyz, fr));
    return { a, t };
  };
  // indeks pierścienia dla s prototypu: odl = s. kadłuba − s; t = (odl − odl0) / (odl1 − odl0); fi = t^(1/gęstość)·(N−1)
  const indeksDlaS = (s) => {
    const t = clamp(float(BRYLA.srodekKadluba).sub(s).sub(UB.uOdl0).div(max(UB.uOdl1.sub(UB.uOdl0), 1e-6)), 0.0, 1.0);
    return pow(t, 1.0 / BRYLA.gestosc).mul(N - 1);
  };
  /** Punkt P [j. prot., względem początku] → { suv, Tg, Rh, Bv, fi }. Dwa przybliżenia indeksu. */
  const uklad = (P, fiStart) => {
    const r0 = rama(fiStart);
    const T0 = normalize(r0.t);
    const s0 = r0.a.w.add(dot(P.sub(r0.a.xyz.div(UB.uKP)), T0));
    const fi = float(0.0).toVar();
    fi.assign(indeksDlaS(s0));
    const r1 = rama(fi);
    const Tg = vec3(0.0).toVar();
    Tg.assign(normalize(r1.t));
    const { Rh, Bv } = poprzek(Tg);
    const d = vec3(0.0).toVar();
    d.assign(P.sub(r1.a.xyz.div(UB.uKP)));
    const suv = vec3(0.0).toVar();
    suv.assign(vec3(r1.a.w.add(dot(d, Tg)), dot(d, Rh), dot(d, Bv)));
    return { suv, Tg, Rh, Bv, fi };
  };

  const bg = texture(backdrop, vec2(0.0, 0.0));
  const bgAt = (q) => bg.sample(clamp(q, 0.001, 0.999)).level(0);
  m.colorNode = Fn(() => {
    const kP = max(UB.uKP, 1e-6);
    const cam = vec3(0.0).toVar();
    cam.assign(UB.uCamL.div(kP));
    const doSciany = vPos.div(kP).sub(cam);
    const tKon = float(0.0).toVar();
    tKon.assign(length(doSciany));
    const rd = vec3(0.0).toVar();
    rd.assign(doSciany.div(max(tKon, 1e-6)));
    // kule ciał niebieskich kończą promień na powierzchni (oko poza kulą); przy powierzchni treść gaśnie miękko
    const tKula = float(1e6).toVar();
    for (let k = 0; k < BRYLA.kul; k++) {
      const kula = vec4(0.0).toVar();
      kula.assign(UB.uKule.element(int(k)));
      const oc = cam.sub(kula.xyz).toVar();
      const b = dot(oc, rd).toVar();
      const c = dot(oc, oc).sub(kula.w.mul(kula.w)).toVar();
      const wyr = b.mul(b).sub(c).toVar();
      If(kula.w.greaterThan(0.0).and(c.greaterThan(0.0)).and(wyr.greaterThan(0.0)).and(b.lessThan(0.0)), () => {
        tKula.assign(min(tKula, b.negate().sub(sqrt(wyr))));
      });
    }
    tKon.assign(min(tKon, tKula));
    // marsz Beera-Lamberta od oka z gradientem refrakcji w płaszczyźnie kamery
    const px = screenCoordinate.xy;
    const jitter = float(0.0).toVar();
    jitter.assign(fract(fract(px.x.mul(0.06711056).add(px.y.mul(0.00583715))).mul(52.9829189)));
    const t = float(0.0).toVar();
    const tRef = float(-1.0).toVar();                    // pierwsza widoczna gęstość (głębia fragmentu)
    const nr = float(0.0).toVar();
    const krokPop = float(0.0).toVar();
    const fi = float(0.0).toVar();
    fi.assign(UB.uFi0);
    // układ (s, u, v) próbki; przy prostej osi (każdy skok gry) z ramki czoła, liczonej raz na promień
    const suv = vec3(0.0).toVar();
    const Tg = vec3(0.0).toVar(), Rh = vec3(0.0).toVar(), Bv = vec3(0.0).toVar(), kier = vec3(0.0).toVar();
    const A0 = vec4(0.0).toVar();
    A0.assign(S.element(int(0)));
    Tg.assign(normalize(S.element(int(N)).xyz));
    const r0 = poprzek(Tg);
    Rh.assign(r0.Rh);
    Bv.assign(r0.Bv);
    kier.assign(vec3(dot(rd, Tg), dot(rd, Rh), dot(rd, Bv)));
    const suv0 = vec3(0.0).toVar();
    const d0 = cam.sub(A0.xyz.div(kP)).toVar();
    suv0.assign(vec3(A0.w.add(dot(d0, Tg)), dot(d0, Rh), dot(d0, Bv)));
    const nac = zmienneNaciagu();
    const light = vec3(0.0).toVar();
    const trans = float(1.0).toVar();
    const grad = vec2(0.0).toVar();
    const eps = 0.42;
    Loop({ start: 0, end: BRYLA.kroki, type: 'int', condition: '<', name: 'bm' }, () => {
      If(t.greaterThanEqual(tKon).or(trans.lessThan(0.015)), () => { Break(); });
      If(UB.uProsty.greaterThan(0.5), () => {
        suv.assign(suv0.add(kier.mul(t)));
      }).Else(() => {
        const q = uklad(cam.add(rd.mul(t)), fi);
        fi.assign(q.fi);
        suv.assign(q.suv);
        Tg.assign(q.Tg);
        Rh.assign(q.Rh);
        Bv.assign(q.Bv);
        kier.assign(vec3(dot(rd, Tg), dot(rd, Rh), dot(rd, Bv)));
      });
      If(UB.uLad.greaterThan(0.002), () => { poleNaciagu(nac, suv); });
      const kr = vec2(0.0).toVar();
      kr.assign(krokMarszu(suv, kier, nac));
      // reszta promienia zawsze mieści się w zapasie kroków; po skoku przez pustkę start próbek rozsiany (bez słojów)
      const krok = float(0.0).toVar();
      krok.assign(max(kr.y, tKon.sub(t).div(max(float(BRYLA.kroki).sub(nr), 1.0))));
      nr.addAssign(1.0);
      If(kr.x.greaterThan(0.02), () => {
        // pustka: skok na sam brzeg treści (próbka tuż przed nim szła dalej długim krokiem pustki i przeskakiwała brzeg)
        t.addAssign(kr.x.add(jitter.mul(0.2)).add(0.05));
        krokPop.assign(0.0);
      }).Else(() => {
        // waga próbki = średnia kroku przed nią i po niej (krok zmienia się po drodze): sama długość następnego kroku dawała
        // na cienkich elementach wzór splotu z rozrzutu startu
        const waga = float(0.0).toVar();
        waga.assign(select(krokPop.greaterThan(0.0), krokPop.add(krok).mul(0.5), krok));
        krokPop.assign(krok);
        const env = vec2(0.0).toVar();
        env.assign(obwiednia(suv));
        const envLad = nac.plaszcz.add(nac.pole.mul(0.8)).mul(UB.uLad).toVar();
        // miękko przy samym oku i przy powierzchni kuli
        const zanik = float(0.0).toVar();
        zanik.assign(gs(0.0, 1.6, t).mul(gs(0.0, 1.2, tKula.sub(t))));
        If(env.x.add(envLad).greaterThan(0.003), () => {
          If(tRef.lessThan(0.0).and(env.x.add(envLad).mul(zanik).greaterThan(0.05)), () => { tRef.assign(t); });
          const smp = vec4(0.0).toVar();
          smp.assign(probkaObjetosci(suv, nac));
          If(smp.w.greaterThan(0.0004), () => {
            const a = float(1.0).sub(exp(smp.w.negate().mul(waga).mul(zanik)));
            light.addAssign(smp.xyz.mul(trans).mul(a));
            trans.mulAssign(float(1.0).sub(a));
          });
        });
        // refrakcja: za gęstą bryłą nie ma czego łamać
        If(trans.greaterThan(0.08), () => {
          If(env.y.greaterThan(0.006), () => {
            const dR = vec3(dot(UB.uCamRight, Tg), dot(UB.uCamRight, Rh), dot(UB.uCamRight, Bv)).mul(eps);
            const dU = vec3(dot(UB.uCamUp, Tg), dot(UB.uCamUp, Rh), dot(UB.uCamUp, Bv)).mul(eps);
            const pR = obwiednia(suv.add(dR)).y;
            const pU = obwiednia(suv.add(dU)).y;
            grad.addAssign(vec2(pR.sub(env.y), pU.sub(env.y)).div(eps).mul(waga).mul(trans).mul(zanik));
          });
          If(UB.uLad.greaterThan(0.002), () => {
            const g = gradientNaciagu(nac, suv);
            const gw = Tg.mul(g.x).add(Rh.mul(g.y)).add(Bv.mul(g.z)).toVar();
            grad.addAssign(vec2(dot(UB.uCamRight, gw), dot(UB.uCamUp, gw)).mul(waga).mul(trans).mul(zanik));
          });
        });
        t.addAssign(krok);
      });
    });
    // kompozycja z tłem: refrakcja z rozszczepieniem (UV prototypu y w górę → screenUV y w dół)
    const off = vec2(0.0).toVar();
    off.assign(vec2(grad.x, grad.y.negate()).mul(0.022).mul(UB.uUserRefraction));
    const offLen = float(0.0).toVar();
    offLen.assign(length(off));
    If(offLen.greaterThan(0.055), () => { off.assign(off.div(offLen).mul(0.055)); });
    const base = vec3(0.0).toVar();
    base.assign(bgAt(screenUV).rgb);
    If(offLen.greaterThan(0.00015), () => {
      // rozszczepienie prototypu (×0,84 / ×1 / ×1,18), najwyżej ~4 px — przy pełnym przesunięciu jasna smuga pod śladem
      // rozpadała się na osobne linie: czerwoną, zieloną i niebieską
      const rozsz = off.mul(min(float(0.17), float(0.0022).div(max(offLen, 1e-6))));
      base.assign(vec3(
        bgAt(screenUV.add(off).sub(rozsz)).r,
        bgAt(screenUV.add(off)).g,
        bgAt(screenUV.add(off).add(rozsz)).b
      ));
      base.addAssign(vec3(0.05, 0.24, 0.58).mul(clamp(offLen.mul(6.5), 0.0, 0.28)).mul(float(1.0).sub(trans.mul(0.5)))
        .mul(float(1.0).sub(gs(0.0, 0.12, UB.uLad).mul(0.92))));   // w ładowaniu bez zabarwienia tła
    });
    If(trans.greaterThan(0.9995).and(offLen.lessThanEqual(0.00015)).and(length(light).lessThan(1e-5)), () => { Discard(); });
    // głębia pierwszej widocznej gęstości: odległość wzdłuż osi widoku (przód = góra × prawo kamery) przez macierz rzutu
    const vz = max(select(tRef.greaterThanEqual(0.0), tRef, tKon).mul(kP).mul(dot(rd, cross(UB.uCamUp, UB.uCamRight))), 1e-3);
    depth.assign(clamp(cameraProjectionMatrix.element(int(3)).z.div(vz).sub(cameraProjectionMatrix.element(int(2)).z), 0.0, 1.0)).toStack();
    return vec4(base.mul(trans).add(light), 1.0);
  })();
  return m;
}

/** Siatka bryły (jedna — kamera poza obrysem i w nim); warstwę, początek i widoczność ustawia sterownik (`lejek.js`). */
export function createBrylaMesh(backdrop) {
  const mesh = new THREE.Mesh(geometriaBryly(), createBrylaMaterial(backdrop));
  mesh.name = 'kilwater: bryła';
  mesh.frustumCulled = false;
  mesh.renderOrder = -2e6;               // przed taflą (−1e6)
  return mesh;
}
