// dema/warp-kilwater-obraz/uklad.js
//
// DEMO „KILWATER WG OBRAZÓW” — część czysta (bez three, DOM i Core3D; testy: tests/warpKilwaterObraz.test.mjs).
// Opis dema i decyzje: docs/DEMO-WARP-KILWATER-OBRAZ.md.
//
// Tu żyją:
//  • TRASY skoku (ciała wzdłuż kursu w prawdziwych jednostkach gry) i kierunki kursu;
//  • OBRAZ ŚWIATA W SKOKU — ściśnięcie świata wzdłuż kursu: przy statku wierne pomniejszenie (κ), dalej przed dziobem
//    i za rufą ściśnięcie √ z malejącą wielkością. Obraz ciała zależy tylko od jego odległości wzdłuż kursu (s) —
//    bok (l) przechodzi przez stałą skalę, więc tor obrazu ciała to prosta równoległa do kursu (bez punktu zbiegu, bez
//    zawijania po bokach), dla każdego kierunku kursu. β (siła obrazu) przechodzi z prawdziwego świata (0) do
//    ściśniętego (1) średnią geometryczną — monotonicznie w s dla każdego β;
//  • AUTOMAT SKOKU na funkcjach gry (src/game/warpDrive.js): rejs → ładowanie → kop i lot (rozpęd jak w fizyce skoku gry,
//    zwolnienie przy ciałach warpFlybyFactor × warpSpeedFactor z podłogą) → wyjście (rampa createWarpExitRamp z pędem
//    warpExitMomentum) → po wyjściu → następny cykl. Wyjście to JEDNO zdarzenie: wszystkie akcenty w chwili początku
//    hamowania rampy (tBrake). Fazy wzoru (przepływ żyłek, strugi) całkowane tu, na CPU, z czasu klatki;
//  • KADR KAMERY: zwykły w rejsie i ładowaniu, dalszy w locie, statek odsunięty od środka kadru wzdłuż kursu.
//
// Układ: świat gry (x w prawo, y w dół), kąt kursu = atan2(dy, dx). „Świat obrazu” dema: statek w obrazie jedzie
// tempem rysowania (drawSpeed — w skoku najwyżej kilka tys. j/s, więc kamera, gwiazdy i niebo gry nie dostają prędkości
// warpa), a całą resztę stawia się względem niego. Prawdziwa droga skoku żyje w `s` (fizyka, zwolnienia, wyjście).

import { WARP_DRIVES } from '../../src/data/driveModes.js';
import { SHIP_FLIGHT_SPECS } from '../../src/data/shipFlightSpecs.js';
import {
  WARP_DEPARTURE_BASE, WARP_SLOW_FLOOR, createWarpExitRamp, sampleWarpExitRamp, warpExitMomentum, warpExitRampDistance,
  warpFlybyFactor, warpSpeedFactor
} from '../../src/game/warpDrive.js';

export const DEG = Math.PI / 180;
const clamp01 = (v) => (v <= 0 ? 0 : (v >= 1 ? 1 : v));
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const easeOut3 = (v) => { const t = 1 - clamp01(v); return 1 - t * t * t; };

/** Atlas z Blendera (assets/ships3d/atlas.glb: x −841…857, y ±297, z −117…260) i jego lot bojowy z tabeli gry. */
export const ATLAS = Object.freeze({
  length: 1698,
  width: 594,
  sternX: -841,
  bowX: 857,
  top: 260,
  combat: SHIP_FLIGHT_SPECS.atlas.maxSpeed,   // 507 j/s
  decel: SHIP_FLIGHT_SPECS.atlas.decel
});

/**
 * Kursy na ekranie (kąt w świecie gry, y w dół). Skos = jak obraz „lot”: w kamerze 40° statek leci w prawo i w górę pod
 * ~20° na ekranie (w płaszczyźnie −26°). W lewo — jak obraz „planeta”.
 */
export const KURSY = Object.freeze({
  gora: Object.freeze({ id: 'gora', label: '↑ W górę', angle: -90 * DEG }),
  prawo: Object.freeze({ id: 'prawo', label: '→ W prawo', angle: 0 }),
  dol: Object.freeze({ id: 'dol', label: '↓ W dół', angle: 90 * DEG }),
  skos: Object.freeze({ id: 'skos', label: '↗ Skos', angle: -26 * DEG }),
  lewo: Object.freeze({ id: 'lewo', label: '← W lewo', angle: 180 * DEG })
});

/**
 * TRASY (prawdziwe jednostki gry, względem punktu kopu): ciała { id, planet (mapy gry), along, lateral (w lewo od
 * kursu), r — prawdziwy promień ciała (zwolnienie skoku), reach } i `dist` — droga skoku do końca hamowania (gra: cel
 * skoku). Jowisz ma promień obrazu planety z ringiem gry (48 tys. j.), Mars — 30 tys. j.
 * „Lot w próżni”: bez ciał, droga = 6 s pełnej prędkości napędu.
 */
export const TRASY = Object.freeze({
  nad: Object.freeze({
    id: 'nad', label: 'Przelot nad planetą',
    bodies: Object.freeze([
      Object.freeze({ id: 'olbrzym', planet: 'jupiter', along: 320000, lateral: 0, r: 48000 }),
      Object.freeze({ id: 'czerwona', planet: 'mars', along: 840000, lateral: -2500, r: 30000 }),
      Object.freeze({ id: 'mala', planet: 'mercury', along: 1220000, lateral: -1500, r: 12000 })
    ]),
    dist: 600000
  }),
  proznia: Object.freeze({ id: 'proznia', label: 'Lot w próżni', bodies: Object.freeze([]), dist: 0, flightSeconds: 6 })
});

export const NAPEDY = WARP_DRIVES;

// ---------------------------------------------------------------------------
// Obraz świata w skoku
// ---------------------------------------------------------------------------

/**
 * Parametry obrazu: k — skala obrazu przy statku (obraz / świat; Jowisz 48 tys. j. → tarcza 4,3 tys. j., ~2,5 długości
 * Atlasa jak na obrazie „planeta”), przod / tyl — strefy wiernego pomniejszenia przed dziobem i za rufą [j. obrazu]
 * (za rufą dłuższa: mijana planeta zostaje ogromna, póki nie wyjdzie z kadru), scisk — b ściśnięcia √ dalej
 * [j. obrazu], maleje — skala zmniejszania tarcz dalej [j. obrazu], sizeExp — wykładnik, z którym wielkość wraca do
 * prawdziwej przy β < 1 (tarcze zostają małe, aż ciało wyjedzie z kadru).
 */
export const SOCZEWKA = Object.freeze({
  k: 0.09, przod: 1200, tyl: 4800, scisk: 7.9, sciskTyl: 400, maleje: 4000, malejeTyl: 2500, sizeExp: 0.25,
  // Kadr odniesienia (1920 × 1080, lot w poziomie): od środka statku do brzegu kadru przed dziobem i za rufą [j.].
  // Strefy przed / za skalują się zasięgiem bieżącego kadru wzdłuż kursu (φ) — przy kursie pionowym w 16:9 dalsze
  // ciała zostają w kadrze, na 5120 × 1440 rozkładają się szerzej.
  refAhead: 3240, refBehind: 5760
});

function mixGeo(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  if (!(a > 0) || !(b > 0)) return a + (b - a) * t;
  return Math.exp((1 - t) * Math.log(a) + t * Math.log(b));
}

/**
 * Odległość obrazu [j. obrazu] dla prawdziwej odległości |s| [j.] przy β = 1 i jej mnożnik wielkości (1 w strefie
 * wiernej, dalej maleje). behind — za rufą, phi — skala strefy (zasięg kadru / kadr odniesienia). C¹ na granicy
 * strefy: s' = φ · (s0 + 2b(√(1 + x/b) − 1)), x = (σ − φ·s0) / φ.
 */
export function compressAlong(a, behind, P = SOCZEWKA, out = {}, phi = 1) {
  const f0 = Math.max(0.2, Number(phi) || 1);
  const sigma = Math.max(0, a) * P.k;
  const s0 = (behind ? P.tyl : P.przod) * f0;
  if (sigma <= s0) {
    out.s = sigma;
    out.f = 1;
    return out;
  }
  const x = (sigma - s0) / f0;
  const b = behind ? P.sciskTyl : P.scisk;
  out.s = s0 + f0 * 2 * b * (Math.sqrt(1 + x / b) - 1);
  out.f = 1 / (1 + x / (behind ? P.malejeTyl : P.maleje));
  return out;
}

const _c = { s: 0, f: 1 };
/**
 * Obraz ciała: s, l — prawdziwe położenie względem statku wzdłuż kursu (+ przed dziobem) i w bok [j.], r — prawdziwy
 * promień [j.], beta — siła obrazu 0…1, phiA / phiB — skala stref przed dziobem i za rufą (kadr). out = { s, l, r }
 * w jednostkach świata obrazu (względem statku). Tor przy stałym l: l' nie zależy od s — prosta równoległa do kursu.
 */
export function bodyImage(s, l, r, beta, P = SOCZEWKA, out = {}, phiA = 1, phiB = 1) {
  const b = clamp01(Number(beta) || 0);
  const a = Math.abs(s);
  compressAlong(a, s < 0, P, _c, s < 0 ? phiB : phiA);
  const sgn = s < 0 ? -1 : 1;
  out.s = sgn * mixGeo(a, _c.s, b);
  out.l = l * Math.pow(P.k, b);
  const bs = Math.pow(b, P.sizeExp);
  out.r = mixGeo(Math.max(1e-6, r), Math.max(1e-6, r * P.k * _c.f), bs);
  return out;
}

// ---------------------------------------------------------------------------
// Wygląd zależny od prędkości (czyste liczby — efekt TSL czyta je z rekordu klatki)
// ---------------------------------------------------------------------------

/** Tempo obrazu [j. obrazu / s] dla prędkości v [j/s]: przepływ żyłek kilwateru i strug (√ ściśnięte — Mk III nie miga). */
export function visualSpeed(v) {
  const x = Math.max(0, Number(v) || 0) / 100000;
  return 9000 * Math.pow(x, 0.55);
}

/** Tempo statku w świecie obrazu [j/s]: do 600 j/s prawdziwe, wyżej nasycone do 3000 (kamera, gwiazdy, niebo gry). */
export function drawSpeed(v) {
  const s = Math.max(0, Number(v) || 0);
  if (s <= 600) return s;
  return 600 + 2400 * (1 - Math.exp(-(s - 600) / 20000));
}

/**
 * Tangens połowy kąta klina: 17° przy pełnej prędkości przelotowej, przy zwolnieniu (nad planetą, w wyjściu) węższy,
 * do 12° (oba wzory: pełna prędkość w próżni — szeroki klin, przelot nad olbrzymem — wąski).
 */
export function wakeTan(v, vc) {
  const f = Math.min(1, Math.max(0, (Number(v) || 0) / Math.max(1, Number(vc) || 1)));
  const a = (12 + 5 * Math.sqrt(f)) * DEG;
  return Math.tan(a);
}

/** Długość strug [j. obrazu] dla tempa obrazu (smuga ruchu ~0,11 s). */
export function streakLength(vis) {
  return Math.min(7000, 120 + 0.11 * Math.max(0, vis));
}

/** Okres zawijania faz [j. obrazu]: wielokrotność siatki szumu (256 komórek) — po zawinięciu wzór ten sam. */
export function wrapPhase(p, period) {
  const P = Math.max(1e-6, period);
  const r = p % P;
  return r < 0 ? r + P : r;
}

// ---------------------------------------------------------------------------
// Kształt kilwateru (wspólne liczby shadera TSL w kilwater.js i lustra CPU niżej — test gradientu refrakcji)
// ---------------------------------------------------------------------------

/**
 * Długości w L (długość kadłuba) albo w j. obrazu. Ramię klina: linia |l| = u · tg θ (u — za punktem początku klina),
 * szerokość pasma żyłek w(u) = w0 · L + kw · u. Refrakcja (warstwa DIST) — przesunięcia w j. płaszczyzny, każdy składnik
 * ma gradient ≤ ~0,2, razem ≪ 1 (bez fałd): grzbiet ramienia (armRefr · w · q·e^(−q²)), żyłki (veinRefr · komórka · szum),
 * soczewka wnętrza klina (lens · l · (1 − κ²)), rozciągnięcie wzdłuż kursu (stretch · u · (1 − κ²)), „czesanie” chmur
 * (comb · szum wąski w poprzek), łuk dziobowy (bowRefr · szerokość · G(Δρ / szerokość)).
 */
export const KILWATER = Object.freeze({
  w0: 0.04, kw: 0.065,
  // Żyłki ramienia: pęk linii φ = q · veinN + veinWarp · szum(wzdłuż, q) = liczba całkowita (linie nie zamykają się
  // w pętle, przy mocnym wygięciu splatają się), jasność losowana na linię, przerywana wzdłuż.
  veinN: 2.4, veinWarp: 2.0,
  interiorLat: 40,        // [j.] odstęp smug wnętrza w poprzek (cienkie linie wzdłuż kursu)
  armRefr: 0.2,
  veinRefr: 0.012,
  lens: 0.07,
  stretch: 0.022,
  comb: 55, combLat: 420, combAlong: 2,   // [j.], [j.], × VEIN_CELL
  bowR: 0.13, bowRSlow: 0.03, bowGap: 0.03, bowW: 0.05, bowRefr: 0.22, bowPushL: 1.6, bowWiden: 2.2,
  hullPad: 320            // [j.] margines elipsy kadłuba bez refrakcji
});

// Szum gradientowy 2D (lustro gnoise z kilwater.js): hasz Hoskinsa bez sinusa, okres 256 komórek w x.
function fract(v) { return v - Math.floor(v); }
function hash22(x, y, out) {
  let a = fract(x * 0.1031), b = fract(y * 0.1030), c = fract(x * 0.0973);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  out[0] = fract((a + b) * c);
  out[1] = fract((a + c) * b);
  return out;
}
const _h = [0, 0];
function wrap256(x) { return x - Math.floor(x / 256) * 256; }
/** Szum gradientowy (−0,7…0,7) — lustro CPU węzła gnoise. */
export function gnoiseCpu(px, py) {
  const ix = Math.floor(px), iy = Math.floor(py);
  const fx = px - ix, fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const x0 = wrap256(ix), x1 = wrap256(ix + 1);
  const g = (gx, gy, ox, oy) => { hash22(gx, gy, _h); return (_h[0] * 2 - 1) * (fx - ox) + (_h[1] * 2 - 1) * (fy - oy); };
  const a = g(x0, iy, 0, 0), b = g(x1, iy, 1, 0), c = g(x0, iy + 1, 0, 1), d = g(x1, iy + 1, 1, 1);
  const ab = a + (b - a) * ux, cd = c + (d - c) * ux;
  return ab + (cd - ab) * uy;
}

/**
 * Przesunięcie refrakcji w punkcie (X, Y) układu statku (X — wzdłuż kursu od środka, Y — w lewo) [j. płaszczyzny]:
 * lustro CPU fragmentu warstwy DIST (kilwater.js) bez maski kadłuba. lk — wygląd klatki (WarpJump.look) + pola efektu
 * (len — długość klina, time). Zwraca out.x, out.y.
 */
export function wakeOffsetCpu(X, Y, lk, out = {}, L = ATLAS.length, sternX = ATLAS.sternX, bowX = ATLAS.bowX) {
  const K = KILWATER;
  const uu = sternX - X - (lk.detach || 0);
  const av = Math.abs(Y);
  const side = Y >= 0 ? 1 : -1;
  const up = Math.max(uu, 0);
  const w = L * K.w0 + up * K.kw;
  const dArm = av - up * lk.tan;
  const q = dArm / w;
  const phiV = veinPhaseCpu(uu, q, side, lk.flow, lk.time || 0, L);
  const len = lk.len || 0;
  const inWake = (uu >= 0 ? 1 : 0) * (1 - smoothstepCpu(len * 0.82, len + 1, uu));
  const aStart = smoothstepCpu(0, L * 0.12, uu);
  const env = Math.exp(-q * q * 1.3);
  const armK = inWake * aStart * (lk.wake || 0);
  const G = q * Math.exp(-q * q);
  let oy = side * (K.armRefr * w * G + K.veinRefr * (w / K.veinN) * Math.sin(2 * Math.PI * phiV) * env) * armK;
  const h = Math.max(up * lk.tan, 1);
  const kap = Math.min(1, av / h);
  const par = (1 - kap * kap) * inWake * (lk.wake || 0);
  oy += -K.lens * Y * par;
  const nc = gnoiseCpu((uu - lk.flow) / (VEIN_CELL * K.combAlong), Y / K.combLat);
  // czesanie: amplituda ≤ 0,1 półszerokości klina (przy wierzchołku zanik w poprzek jest stromy — bez tego fałda)
  let ox = (-K.stretch * up + Math.min(K.comb, 0.1 * h) * nc) * par;
  // łuk dziobowy
  const push = lk.bowPush || 0;
  const sf = Math.min(1, Math.max(0, lk.speedFrac || 0));
  const R = L * (K.bowR + K.bowRSlow * (1 - sf)) * (1 + K.bowWiden * push);
  const apex = bowX + L * K.bowGap + push * L * K.bowPushL;
  const dx = X - (apex - R);
  const rho = Math.sqrt(dx * dx + Y * Y) || 1e-6;
  const phi = Math.atan2(av, dx);
  const angM = 1 - smoothstepCpu(0.9, 1.45, phi);
  const wb = L * K.bowW * (1 + 2 * push);
  const z = (rho - R) / wb;
  const gb = K.bowRefr * wb * z * Math.exp(-z * z) * angM * (lk.bowDist || 0);
  ox += gb * dx / rho;
  oy += gb * Y / rho;
  out.x = ox;
  out.y = oy;
  return out;
}

/** Faza pęku żyłek ramienia (lustro węzła w kilwater.js): linia, gdzie φ jest liczbą całkowitą. */
export function veinPhaseCpu(uu, q, side, flow, time, L = ATLAS.length) {
  const K = KILWATER;
  const xw = (uu - flow) / (VEIN_CELL * 0.5);
  const wq = gnoiseCpu(xw, q * 0.9 + side * 31 + time * 0.05) + 0.6 * gnoiseCpu(xw * 2 + 7.3, q * 1.7 + side * 11);
  // przy rufie pęk uporządkowany, dalej coraz bardziej skłębiony (wzór „lot”)
  const far = smoothstepCpu(0, 6 * L, uu);
  return q * K.veinN + wq * K.veinWarp * (0.55 + 0.75 * far) + side * 0.37;
}

function smoothstepCpu(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Automat skoku
// ---------------------------------------------------------------------------

/** Czasy faz [s]: rejs przed ładowaniem, ładowanie (gra: odlot okrętu referencyjnego), wysunięcie klina, po wyjściu. */
export const FAZY = Object.freeze({
  rejs: 1.2,
  ladowanie: WARP_DEPARTURE_BASE.charge,
  kop: 0.45,
  soczewka: 0.7,      // β 0 → 1 po kopie, 1 → 0 po zdarzeniu wyjścia
  odpiecie: 0.8,      // klin odpięty od rufy gaśnie w tyle
  fala: 0.55,         // łuk dziobowy wypchnięty w przód (sama refrakcja)
  po: 1.8,
  ruch: { entry: 0.9, lag: 6 }  // rozpęd skoku jak w fizyce gry (simulateWarpLeg: entry, lag)
});
/**
 * Komórka szumu żyłek wzdłuż klina [j. obrazu] i okres fazy przepływu: 1024 komórki. Szum w shaderze jest okresowy co
 * 256 komórek w osi przepływu, a skale wzdłuż mają mnożniki ¼, ½, 1, 2 — przesunięcie o okres to całkowita liczba
 * okresów szumu w każdej skali, więc zawinięcie fazy na CPU nie zmienia obrazu.
 */
export const VEIN_CELL = 900;
export const PHASE_PERIOD = 1024 * VEIN_CELL;
/** Strugi w trzech wysokościach: pod płaszczyzną (wolniej, ciemniej), w płaszczyźnie, nad statkiem (szybciej, jaśniej). */
export const STREAK_LAYER_SPEED = Object.freeze([0.55, 1, 1.6]);
const SUB_DT = 1 / 240;

/**
 * Stan skoku (pola publiczne, czytane co klatkę przez scenę i efekt). Położenia: x, y — prawdziwy świat skoku (fizyka),
 * dx, dy — świat obrazu (rysowanie).
 */
export class WarpJump {
  constructor(o = {}) {
    this.L = Number(o.hullLength) || ATLAS.length;
    this.combat = Number(o.combat) || ATLAS.combat;
    this.vEnd = warpExitMomentum({ maxSpeed: this.combat, decel: Number(o.decel) || ATLAS.decel }).vExit;
    this.route = TRASY[o.route] || TRASY.nad;
    this.drive = NAPEDY[o.drive] || NAPEDY.warp_mk1;
    this.course = Number.isFinite(o.course) ? o.course : 0;
    this.x = Number(o.x) || 0;
    this.y = Number(o.y) || 0;
    this.dx = this.x;
    this.dy = this.y;
    this.bodies = [];        // { def, x, y, r, reach, s, l, img: { s, l, r } }
    this.cycle = 0;
    this._ramp = null;
    this._rs = { speed: 0, phase: 'slow', tb: 0 };
    this.flow = 0;           // faza żyłek klinu [j. obrazu]
    this.streak = [0, 0, 0]; // fazy warstw strug [j. obrazu]
    this.detach = 0;         // klin odpięty od rufy po zdarzeniu wyjścia [j. obrazu]
    this.time = 0;
    this.startCycle('rejs');
  }

  get vc() { return this.drive.speed; }
  get ux() { return Math.cos(this.course); }
  get uy() { return Math.sin(this.course); }

  /** Nowy cykl od bieżącego miejsca: ciała trasy przed punktem kopu (prawdziwy świat), stan faz od zera. */
  startCycle(phase = 'rejs') {
    this.cycle++;
    this.phase = phase;
    this.t = 0;              // czas w fazie [s]
    this.v = this.combat;
    this.s = 0;              // droga od kopu [j.]
    this.kickAge = -1;
    this.exitAge = -1;
    this.eventAge = -1;
    this.prog = 0;
    this.beta = 0;
    this.betaAtEvent = 0;
    this.charge = 0;
    this.detach = 0;
    this._ramp = null;
    this.vPeak = this.combat;
    // Punkt kopu: tu, gdzie statek będzie po rejsie i ładowaniu (w ładowaniu leci dalej z prędkością bojową).
    const lead = phase === 'rejs' ? this.combat * (FAZY.rejs + FAZY.ladowanie) : (phase === 'ladowanie' ? this.combat * FAZY.ladowanie : 0);
    const kx = this.x + this.ux * lead;
    const ky = this.y + this.uy * lead;
    this.kickX = kx;
    this.kickY = ky;
    const nx = this.uy;      // „w lewo” od kursu w osiach gry (y w dół): (uy, −ux)
    const ny = -this.ux;
    this.bodies.length = 0;
    for (const d of this.route.bodies) {
      this.bodies.push({
        def: d, r: d.r, reach: d.reach || 0,
        x: kx + this.ux * d.along + nx * d.lateral,
        y: ky + this.uy * d.along + ny * d.lateral,
        s: 0, l: 0, img: { s: 0, l: 0, r: 0 }
      });
    }
    this.dist = this.route.dist > 0 ? this.route.dist : this.vc * (this.route.flightSeconds || 6);
    this._relBodies();
  }

  /** Zmiana kursu / trasy / napędu: nowy cykl od rejsu (kurs od razu — przycisk). */
  configure({ course, route, drive } = {}) {
    if (Number.isFinite(course)) this.course = course;
    if (route && TRASY[route]) this.route = TRASY[route];
    if (drive && NAPEDY[drive]) this.drive = NAPEDY[drive];
    this.startCycle('rejs');
  }

  /** „Skocz teraz”: z rejsu — ładowanie, z ładowania — kop, po wyjściu — nowy cykl od ładowania. */
  jumpNow() {
    if (this.phase === 'rejs') { this.phase = 'ladowanie'; this.t = 0; this._replaceKick(FAZY.ladowanie); }
    else if (this.phase === 'ladowanie') { this._kick(); }
    else if (this.phase === 'po') { this.startCycle('ladowanie'); }
  }

  _replaceKick(lead) {
    // Ciała trasy względem nowego punktu kopu (przesunięcie wzdłuż kursu o różnicę drogi — prawdziwe ciała daleko).
    const kx = this.x + this.ux * this.combat * lead;
    const ky = this.y + this.uy * this.combat * lead;
    const ddx = kx - this.kickX;
    const ddy = ky - this.kickY;
    for (const b of this.bodies) { b.x += ddx; b.y += ddy; }
    this.kickX = kx;
    this.kickY = ky;
  }

  _kick() {
    this.phase = 'lot';
    this.t = 0;
    this.kickAge = 0;
    this.prog = 0;
    this.v0 = this.v;
    this.s = 0;
    // ciała względem prawdziwego punktu kopu (rejs mógł skończyć się wcześniej — „skocz teraz”)
    const ddx = this.x - this.kickX;
    const ddy = this.y - this.kickY;
    for (const b of this.bodies) { b.x += ddx; b.y += ddy; }
    this.kickX = this.x;
    this.kickY = this.y;
  }

  /** Krok czasu klatki [s] (podkroki ≤ 1/240 s — wynik nie zależy od częstotliwości obrazu). */
  step(dt) {
    let left = Math.max(0, Math.min(0.1, Number(dt) || 0));
    while (left > 1e-9) {
      const h = Math.min(SUB_DT, left);
      this._sub(h);
      left -= h;
    }
    this._relBodies();
    return this;
  }

  _sub(h) {
    this.time += h;
    this.t += h;
    const ph = this.phase;
    if (ph === 'rejs') {
      this.v = this.combat;
      if (this.t >= FAZY.rejs) { this.phase = 'ladowanie'; this.t = 0; }
    } else if (ph === 'ladowanie') {
      this.v = this.combat;
      this.charge = clamp01(this.t / FAZY.ladowanie);
      if (this.t >= FAZY.ladowanie) this._kick();
    } else if (ph === 'lot') {
      this.kickAge += h;
      // Fizyka skoku gry (simulateWarpLeg): wejście smoothstep, gonienie prędkości, strefa × zwolnienie przy ciałach
      // z podłogą (warpSpeedFactor), wyjście, gdy do końca zostaje droga rampy wyjścia.
      this.prog = Math.min(1, this.prog + h / FAZY.ruch.entry);
      const ease = this.prog * this.prog * (3 - 2 * this.prog);
      const fb = warpFlybyFactor(this.x, this.y, this.ux, this.uy, this.bodies);
      const vmax = this.vc * warpSpeedFactor(1, fb, WARP_SLOW_FLOOR);
      const vs = Math.min(this.v0, vmax);
      const target = vs + (vmax - vs) * ease;
      this.v += (target - this.v) * Math.min(1, FAZY.ruch.lag * h);
      this.flyby = fb;
      this.beta = smooth(this.kickAge / FAZY.soczewka);
      if (this.v > this.vPeak) this.vPeak = this.v;
      if (this.dist - this.s <= warpExitRampDistance(this.v, this.L, this.vEnd)) {
        this.phase = 'wyjscie';
        this.t = 0;
        this.exitAge = 0;
        this._ramp = createWarpExitRamp({ v0: this.v, hullLength: this.L, dirX: this.ux, dirY: this.uy, vEnd: this.vEnd });
      }
    } else if (ph === 'wyjscie') {
      this.kickAge += h;
      this.exitAge += h;
      sampleWarpExitRamp(this._ramp, this.exitAge, this._rs);
      this.v = this._rs.speed;
      const tb = this.exitAge - this._ramp.tBrake;
      if (tb >= 0) {
        if (this.eventAge < 0) { this.eventAge = 0; this.betaAtEvent = this.beta; }
        else this.eventAge += h;
        this.beta = this.betaAtEvent * (1 - smooth(this.eventAge / FAZY.soczewka));
      } else {
        this.beta = smooth(this.kickAge / FAZY.soczewka);
      }
      if (this.exitAge >= this._ramp.tHalt) { this.phase = 'po'; this.t = 0; }
    } else if (ph === 'po') {
      if (this.eventAge >= 0) this.eventAge += h;
      this.beta = this.betaAtEvent * (1 - smooth(this.eventAge / FAZY.soczewka));
      // ślizg po wyjściu: nadmiar ponad prędkość bojową gaśnie (model lotu gry — tu wykładniczo)
      this.v = this.combat + (this.v - this.combat) * Math.exp(-h / 0.6);
      if (this.t >= FAZY.po) this.startCycle('rejs');
    }
    // ruch: prawdziwy świat (fizyka) i świat obrazu (rysowanie)
    const step = this.v * h;
    this.x += this.ux * step;
    this.y += this.uy * step;
    if (this.phase === 'lot' || this.phase === 'wyjscie') this.s += step;
    const ds = drawSpeed(this.v) * h;
    this.dx += this.ux * ds;
    this.dy += this.uy * ds;
    // fazy wzoru (CPU): żyłki płyną wzdłuż kursu tempem obrazu, odpięty klin odpływa tym samym tempem
    const vis = visualSpeed(this.v);
    this.flow = wrapPhase(this.flow + vis * h, PHASE_PERIOD);
    // strugi: fazy bez zawijania (double) — efekt bierze z nich ułamek okresu pola strug (okres zależy od kadru strony)
    this.streak[0] += vis * STREAK_LAYER_SPEED[0] * h;
    this.streak[1] += vis * STREAK_LAYER_SPEED[1] * h;
    this.streak[2] += vis * STREAK_LAYER_SPEED[2] * h;
    if (this.eventAge >= 0) this.detach += Math.max(visualSpeed(this.vPeak) * 0.5, vis) * h;
  }

  _relBodies() {
    // lensOn = false (przycisk „świat ściśnięty”): ciała w prawdziwym miejscu, fizyka bez zmian
    const beta = this.lensOn === false ? 0 : this.beta;
    const pa = this.lensFrame ? this.lensFrame.ahead / SOCZEWKA.refAhead : 1;
    const pb = this.lensFrame ? this.lensFrame.behind / SOCZEWKA.refBehind : 1;
    for (const b of this.bodies) {
      const ox = b.x - this.x;
      const oy = b.y - this.y;
      b.s = ox * this.ux + oy * this.uy;
      b.l = ox * this.uy - oy * this.ux;   // w lewo od kursu (osie gry, y w dół)
      bodyImage(b.s, b.l, b.r, beta, SOCZEWKA, b.img, pa, pb);
    }
  }

  /** Prędkość względem przelotowej napędu (0…1+). */
  get speedFrac() { return this.v / Math.max(1, this.vc); }

  /**
   * Wygląd klatki (liczby dla efektu TSL): siły warstw 0…1 i kształt; wszystko z czasu faz (jedno zdarzenie wyjścia).
   */
  look(out = {}) {
    const ph = this.phase;
    const inFlight = ph === 'lot' || ph === 'wyjscie';
    const ev = this.eventAge;
    const evOn = ev >= 0;
    const vis = visualSpeed(this.v);
    out.vis = vis;
    out.tan = wakeTan(this.v, this.vc);
    // klin: w ładowaniu tylko drżenie przy rufie, w kopie wysuwa się do brzegów kadru, po zdarzeniu odpięty gaśnie
    // (po zdarzeniu wyjścia klin zostaje pełnej długości — odpięty odpływa i gaśnie, także po końcu rampy)
    out.grow = inFlight || evOn ? easeOut3(this.kickAge / FAZY.kop) : 0;
    out.charge = ph === 'ladowanie' ? this.charge : (ph === 'lot' ? Math.max(0, 1 - this.kickAge / 0.3) : 0);
    // ładowanie: zaczątek klina przy rufie (krótkie ramiona, długość z ładowaniem — U.len w kilwater.js)
    out.wake = inFlight ? 1 : (ph === 'ladowanie' ? 0.45 * this.charge * this.charge : 0);
    if (evOn) out.wake = 1 - smooth(ev / FAZY.odpiecie);
    if (ph === 'po' || ph === 'rejs') out.wake = evOn ? 1 - smooth(ev / FAZY.odpiecie) : 0;
    out.detach = this.detach;
    // strugi: od kopu, gasną w chwili zdarzenia
    out.streaks = inFlight ? smooth(this.kickAge / 0.35) : 0;
    if (evOn) out.streaks = Math.max(0, 1 - ev / 0.25) * (inFlight ? smooth(this.kickAge / 0.35) : 1);
    out.streakLen = streakLength(vis);
    // łuk dziobowy: narasta w ładowaniu, w locie pełny, w zdarzeniu wypchnięty w przód (światło krótko, refrakcja dłużej)
    out.bow = ph === 'ladowanie' ? 0.35 * this.charge * this.charge : (inFlight ? 1 : 0);
    out.bowPush = evOn ? easeOut3(ev / FAZY.fala) : 0;
    out.bowLight = evOn ? Math.exp(-ev / 0.12) : out.bow;
    out.bowDist = evOn ? 1 - smooth(ev / FAZY.fala) : out.bow;
    if ((ph === 'po' || ph === 'rejs') && !evOn) { out.bowLight = 0; out.bowDist = 0; }
    out.flash = evOn ? Math.exp(-ev / 0.09) : 0;
    out.speedFrac = this.speedFrac;
    out.flow = this.flow;
    out.streak0 = this.streak[0];
    out.streak1 = this.streak[1];
    out.streak2 = this.streak[2];
    // żar dysz: ładowanie 1 → 2, lot 2,2, po zdarzeniu wyjścia stygnie przez 1,2 s
    if (ph === 'ladowanie') out.engine = 1 + this.charge;
    else if (inFlight && !evOn) out.engine = 2.2;
    else if (evOn) out.engine = 1 + Math.max(0, 1.2 - ev);
    else out.engine = 1;
    return out;
  }
}

// ---------------------------------------------------------------------------
// Kadr kamery
// ---------------------------------------------------------------------------

/**
 * Kadr: statek ~1/5 szerokości kadru 16:9 w locie (jak na obrazach; przy innym formacie ta sama wysokość), ×1,55
 * bliżej w rejsie i ładowaniu. Odsunięcie statku od środka kadru wzdłuż kursu (na ekranie) jako część drogi od środka
 * do brzegu kadru w kierunku kursu: 0,28 w locie (obrazy: 0,26–0,30), 0,08 w rejsie. `ahead` = +1 — statek przed
 * środkiem (kilwater ma miejsce, jak na obrazach), −1 — za środkiem.
 */
export const KADR = Object.freeze({ flightWidthL: 5, chargeMul: 1.55, offFlight: 0.28, offIdle: 0.08, tau: 0.55 });

/** Zoom lotu [px CSS / j.] dla wysokości okna. */
export function flightZoom(viewH, L = ATLAS.length) {
  return viewH / (KADR.flightWidthL * 9 / 16 * L);
}

/** Cel zoomu [px CSS / j.] i odsunięcia [× droga od środka do brzegu kadru wzdłuż kursu] w fazie. */
export function cameraTarget(jump, viewH, out = {}) {
  const zFlight = flightZoom(viewH, jump.L);
  const far = jump.phase === 'lot' || (jump.phase === 'wyjscie' && jump.eventAge < 0);
  out.zoom = far ? zFlight : zFlight * KADR.chargeMul;
  out.off = far ? KADR.offFlight : KADR.offIdle;
  return out;
}

/**
 * Droga od środka kadru do jego brzegu w kierunku kursu na ekranie [px] i skala ekranu kursu m (px na j. płaszczyzny
 * wzdłuż kursu = zoom · m; w rzucie pochylonym pion × cos).
 */
export function frameAlong(course, tilt, viewW, viewH, out = {}) {
  const c = Math.cos(tilt);
  const ex = Math.cos(course), ey = Math.sin(course) * c;
  const m = Math.sqrt(ex * ex + ey * ey) || 1;
  const sx = Math.abs(ex / m), sy = Math.abs(ey / m);
  out.halfPx = Math.min(sx > 1e-6 ? viewW * 0.5 / sx : Infinity, sy > 1e-6 ? viewH * 0.5 / sy : Infinity);
  out.m = m;
  return out;
}

const _fa = { halfPx: 0, m: 1 };
/**
 * Kadr obrazu świata (WarpJump.lensFrame): droga od środka statku do brzegu kadru LOTU przed dziobem i za rufą [j.]
 * — stała dla kursu, okna i ustawienia kadru (nie jedzie z animacją zoomu).
 */
export function lensFrameFor(course, tilt, viewW, viewH, ahead = 1, L = ATLAS.length, out = {}) {
  frameAlong(course, tilt, viewW, viewH, _fa);
  const z = flightZoom(viewH, L);
  const off = KADR.offFlight * _fa.halfPx * (ahead >= 0 ? 1 : -1);
  out.ahead = Math.max(200, (_fa.halfPx - off) / (z * _fa.m));
  out.behind = Math.max(200, (_fa.halfPx + off) / (z * _fa.m));
  return out;
}

/** Wygładzenie wartości ku celowi ze stałą czasową tau [s] (niezależne od klatki). */
export function approach(cur, target, dt, tau = KADR.tau) {
  if (!(dt > 0)) return cur;
  return target + (cur - target) * Math.exp(-dt / Math.max(1e-3, tau));
}

/**
 * Środek kamery (świat gry) tak, by statek (sx, sy) stał na ekranie o `offPx` px od środka wzdłuż kursu (kąt `course`)
 * — w rzucie pochylonym pion ekranu = y płaszczyzny × cos(tilt). ahead: +1 — statek przed środkiem, −1 — za środkiem.
 */
export function cameraCenter(sx, sy, course, offPx, zoom, tilt, ahead = 1, out = {}) {
  const c = Math.cos(tilt);
  let ex = Math.cos(course);
  let ey = Math.sin(course) * c;
  const n = Math.sqrt(ex * ex + ey * ey) || 1;
  ex /= n; ey /= n;
  const px = ex * offPx * ahead;
  const py = ey * offPx * ahead;
  out.x = sx - px / zoom;
  out.y = sy - py / (zoom * Math.max(1e-3, c));
  return out;
}

/** Punkt świata gry → piksel ekranu (px CSS, od lewego górnego rogu) w kamerze pochylonej bez obrotu (z = wysokość). */
export function worldToScreen(x, y, z, cam, viewW, viewH, out = {}) {
  const t = Number(cam.tilt) || 0;
  out.x = viewW * 0.5 + (x - cam.x) * cam.zoom;
  out.y = viewH * 0.5 + ((y - cam.y) * Math.cos(t) - z * Math.sin(t)) * cam.zoom;
  return out;
}
