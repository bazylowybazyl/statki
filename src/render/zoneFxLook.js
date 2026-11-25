// src/render/zoneFxLook.js
//
// Efekty przejść strefy międzygwiezdnej — OŚ CZASU (moduł czysty: bez three, DOM, `window` i losowości). Leży w
// warstwie szwu gra ↔ render: gra bierze stąd czasy faz i funkcję zakrycia (`src/game/zone/zoneFxSpecs.js`), obraz —
// rekord wyglądu (`src/3d/zoneFx/`, re-eksport `src/3d/zoneFx/zoneFxLook.js`).
//
// Efekt jest FUNKCJĄ stanu przejścia gry (docs/PLAN-mapa-gwiezdna.md § „Haki przejść (API)”) — pola PŁASKIE:
//
//   transition = { kind, phase, u, t, seed, cover, dirX, dirY, tintR, tintG, tintB, reload, p6, p7 }
//   kind:  'depart' | 'arrive' | 'intercept' | 'disengage' | 'mapOpen' | 'mapClose'   (albo indeks `ZONE_FX_KINDS`)
//   phase: 'charge' → 'out' → 'hold' → 'in' → 'settle'    (albo indeks `ZONE_FX_PHASES`; u = 0…1 w fazie, t = s od startu)
//   p6, p7: liczby efektu — p6 = indeks układu-kotwicy w sektorze (gwiazda wylotu / celu / mapy; −1 — brak),
//           p7 = indeks floty-kotwicy (banda w przechwyceniu; −1 — brak). Miejsce kotwicy na ekranie podaje widok.
//
// ZAKRYCIE LICZY GRA: wpis rejestru niesie czystą funkcję `cover(phase, u)` → 0…1 (`ZONE_FX_TIMING[kind].cover`,
// to samo co `zoneFxCoverAt`), automat gry wpisuje wynik do `transition.cover`, a obraz rysuje zgodnie z tą liczbą:
// `cover = 1` = kadr zakryty w całości (wtedy gra przełącza scenę).
//
// `zoneFxLook(transition, out)` wypełnia rekord WYGLĄDU (same liczby — bez alokacji): czoło błysku, smugi tunelu,
// blask gwiazdy, fala refrakcji, zerwanie, alarm, mnożnik zoomu i udział celu w kadrze kamery, krycie HUD-ów i mapy
// układu. Rekord czyta nakładka GPU (`zoneFxOverlay.js`), kamera strefy i HUD — ten sam stan daje ten sam obraz na
// stronie i w workerze renderu.
//
// Wpisy rejestru gry: `ZoneTransitionFx.register(kind, { durations, minHold, cover })` — `registerZoneFx(rejestr)`.

/** Zoom strefy [px CSS na ly]: lot, „z bardzo bliska” (wylot / przylot), kontakt z bandą, mapa przy gwieździe. */
export const ZONE_FX_ZOOM = Object.freeze({ flight: 190, close: 2000, contact: 420, map: 420, leave: 1100 });

/** Rodzaje i fazy — kolejność = indeksy w stanie renderu (blok migawki strefy). */
export const ZONE_FX_KINDS = Object.freeze(['depart', 'arrive', 'intercept', 'disengage', 'mapOpen', 'mapClose']);
export const ZONE_FX_PHASES = Object.freeze(['charge', 'out', 'hold', 'in', 'settle']);

/** Wpis rejestru: czasy faz [s], najkrótsze `hold`, funkcja zakrycia `cover(phase, u)` — strojone w demie. */
const entry = (kind, durations, minHold) => Object.freeze({
  durations: Object.freeze(durations), minHold, cover: (phase, u) => zoneFxCoverAt(kind, phase, u)
});
export const ZONE_FX_TIMING = Object.freeze({
  depart: entry('depart', { charge: 2.5, out: 2.0, in: 2.0, settle: 0.5 }, 0.1),
  arrive: entry('arrive', { charge: 1.0, out: 1.5, in: 2.5, settle: 0.5 }, 0.1),
  intercept: entry('intercept', { charge: 1.2, out: 1.3, in: 2.5, settle: 5.0 }, 0.1),
  disengage: entry('disengage', { charge: 2.5, out: 1.5, in: 1.5, settle: 0.5 }, 0.1),
  mapOpen: entry('mapOpen', { charge: 0, out: 0.3, in: 0.4, settle: 0 }, 0.05),
  mapClose: entry('mapClose', { charge: 0, out: 0.4, in: 0.3, settle: 0 }, 0.05)
});

/** Czoło błysku: miękkość brzegu (w jednostkach „kadr = 1”) i promień pełnego zakrycia. */
export const ZONE_FX_FRONT = Object.freeze({ soft: 0.4, full: 1.42 });
/** Prędkość przepływu smug [px CSS / s] — faza smug = t × prędkość (czysta funkcja czasu przejścia). */
export const ZONE_FX_STREAK_SPEED = 1500;
/** Barwa domyślna (biel-błękit skoku gracza), gdy `params.tint` nie ma. */
export const ZONE_FX_TINT = Object.freeze([0.62, 0.8, 1.0]);

/** Wpisy rejestru przejść gry (`ZoneTransitionFx.register(kind, { durations, minHold, cover })`). */
export function registerZoneFx(registry) {
  for (const kind of ZONE_FX_KINDS) registry.register(kind, ZONE_FX_TIMING[kind]);
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** smoothstep z krawędziami a < b. */
const sm = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const sq = (x) => x * x;

/** Rekord wyglądu — pola stałe, same liczby. */
export function newZoneFxLook() {
  return {
    /** 1 — trwa przejście (nakładka rysuje). */
    active: 0,
    /** ZAKRYCIE kadru 0…1 (najsłabiej zakryty piksel): liczba z gry (`transition.cover`), a bez niej — ta sama funkcja. */
    cover: 0,
    /** Czoło błysku: promień (0 — brak, `ZONE_FX_FRONT.full` — cały kadr), kotwica (0 — statek, 1 — cel: gwiazda albo
     *  punkt kontaktu), wydłużenie wzdłuż kursu, poszarpanie brzegu (zerwanie tunelu). */
    frontR: 0,
    frontAnchor: 0,
    frontStretch: 1,
    frontJag: 0,
    /** Równa kurtyna 0…1 (mapa układu ↔ mapa gwiezdna). */
    flat: 0,
    /** 0 — błysk (biel HDR w barwie `flashTint`), 1 — ciemna kurtyna. */
    tone: 0,
    /** Udział barwy `tint` w błysku (0 — biel-błękit skoku). */
    flashTint: 0,
    /** Blask przy statku tuż przed błyskiem (smuga światła wzdłuż kursu). */
    glow: 0,
    /** Smugi tunelu: siła, długość 0…1, faza przepływu [px CSS]. */
    streak: 0,
    streakLen: 0,
    streakPhase: 0,
    /** Blask gwiazdy układu 0…1 (promień podaje widok: ly × zoom). */
    star: 0,
    /** Fala refrakcji: promień [ułamek połowy przekątnej kadru], amplituda [px CSS], kotwica (0 — statek, 1 — cel). */
    ringR: 0,
    ringAmp: 0,
    ringAnchor: 0,
    /** Zerwanie tunelu: przesunięcie pasów obrazu w poprzek kursu [px CSS] (sama refrakcja). */
    shear: 0,
    /** Alarm 0…1 (winieta w barwie bandy). */
    alarm: 0,
    /** Kamera strefy: mnożnik zoomu lotu i udział celu (gwiazda układu, środek Atlas–banda) w punkcie kadru. */
    zoomMul: 1,
    focus: 0,
    /** Krycie HUD-u trybu, z którego wychodzimy, i trybu docelowego. */
    hudFrom: 1,
    hudTo: 0,
    /** Mapa układu (CIC) w P3: krycie i skala (kurczy się do punktu gwiazdy). */
    cic: 0,
    cicScale: 1,
    /** Rozruch napędu w `charge` 0…1 (żar dysz, drżenie) — wskazówka dla sceny, z której wychodzimy. */
    drive: 0,
    /** Barwa: gwiazda celu albo banda (liniowo 0…1). */
    tintR: ZONE_FX_TINT[0],
    tintG: ZONE_FX_TINT[1],
    tintB: ZONE_FX_TINT[2]
  };
}

function resetLook(o) {
  o.active = 0;
  o.cover = 0;
  o.frontR = 0;
  o.frontAnchor = 0;
  o.frontStretch = 1;
  o.frontJag = 0;
  o.flat = 0;
  o.tone = 0;
  o.flashTint = 0;
  o.glow = 0;
  o.streak = 0;
  o.streakLen = 0;
  o.streakPhase = 0;
  o.star = 0;
  o.ringR = 0;
  o.ringAmp = 0;
  o.ringAnchor = 0;
  o.shear = 0;
  o.alarm = 0;
  o.zoomMul = 1;
  o.focus = 0;
  o.hudFrom = 1;
  o.hudTo = 0;
  o.cic = 0;
  o.cicScale = 1;
  o.drive = 0;
  o.tintR = ZONE_FX_TINT[0];
  o.tintG = ZONE_FX_TINT[1];
  o.tintB = ZONE_FX_TINT[2];
  return o;
}

/**
 * Zakrycie piksela przez czoło błysku: `d` — odległość piksela od kotwicy w jednostkach kadru (0 — najbliższy piksel
 * kadru, 1 — najdalszy róg). Lustro CPU wzoru nakładki (`zoneFxOverlay.js`).
 */
export function zoneFxFrontCover(frontR, d) {
  if (!(frontR > 0)) return 0;
  return 1 - sm(frontR - ZONE_FX_FRONT.soft, frontR, d);
}

/** Zakrycie kadru (skalar): najdalszy piksel czoła albo równa kurtyna. */
function coverOf(o) {
  return Math.max(zoneFxFrontCover(o.frontR, 1), o.flat);
}

const FULL = ZONE_FX_FRONT.full;
const Z_CLOSE = ZONE_FX_ZOOM.close / ZONE_FX_ZOOM.flight;
const Z_CONTACT = ZONE_FX_ZOOM.contact / ZONE_FX_ZOOM.flight;
const Z_MAP = ZONE_FX_ZOOM.map / ZONE_FX_ZOOM.flight;
const Z_LEAVE = ZONE_FX_ZOOM.leave / ZONE_FX_ZOOM.flight;

// ── P1. Wylot (układ → strefa) ───────────────────────────────────────────────────────────────────────────────────
// charge / out: scena układu — skok gracza „jak w Gwiezdnych Wojnach” rysuje gra; efekt dokłada tylko blask przy
// dziobie i CZOŁO BŁYSKU na końcu `out`. in: strefa — biel spływa za rufę ku gwieździe układu, kamera odjeżdża
// z 2000 do 190 px/ly, blask gwiazdy maleje do znaku mapy, resztki smug tunelu gasną, fala refrakcji od statku.
function lookDepart(o, phase, u) {
  if (phase === 'charge') {
    o.drive = u;
    o.hudFrom = 1 - sm(0.0, 0.55, u);
  } else if (phase === 'out') {
    o.drive = 1;
    o.hudFrom = 0;
    o.glow = sq(sm(0.42, 0.86, u));
    // smugi pędu wzdłuż kursu rosną z rozpędem okrętu (w grze Atlas rusza w `out`, kamera odjeżdża)
    o.streak = 0.85 * sm(0.05, 0.6, u);
    o.streakLen = 0.15 + 0.85 * u;
    const x = clamp01((u - 0.7) / 0.3);
    o.frontR = FULL * x * x;
    o.frontStretch = 1 + 3.2 * (1 - x);
  } else if (phase === 'hold') {
    o.hudFrom = 0;
    o.frontR = FULL;
  } else if (phase === 'in') {
    o.hudFrom = 0;
    const x = sm(0.0, 0.5, u);
    o.frontR = FULL * (1 - x) * Math.sqrt(1 - x);
    o.frontAnchor = 1;
    o.frontStretch = 1.5;
    o.star = 1 - sm(0.6, 1.0, u);
    // Odjazd: wolny start pod bielą, najszybciej w środku fazy (wtedy kadr jest już odsłonięty), miękki koniec.
    o.zoomMul = Math.pow(Z_CLOSE, 1 - sm(0, 1, u));
    o.streak = 1 - sm(0.1, 0.6, u);
    o.streakLen = 1 - 0.75 * sm(0.0, 0.6, u);
    // Fala refrakcji od statku: rusza, gdy biel schodzi z kadru, i gaśnie przed końcem odjazdu.
    const r = clamp01((u - 0.1) / 0.75);
    o.ringR = 0.06 + 0.95 * (1 - sq(1 - r));
    o.ringAmp = 20 * (1 - r) * Math.sqrt(1 - r) * sm(0.1, 0.2, u);
  } else {
    o.hudFrom = 0;
    o.hudTo = sm(0.0, 1.0, u);
  }
}

// ── P2. Przylot (strefa → układ) ─────────────────────────────────────────────────────────────────────────────────
// charge / out: strefa — kurs na gwiazdę, kamera wjeżdża w gwiazdę (do 2000 px/ly), smugi tunelu rosną, błysk
// w barwie gwiazdy wylewa się z niej. in: układ — biel zbiega się w smugę wzdłuż kursu i znika; wyjście z warpa
// rysuje gra.
function lookArrive(o, phase, u) {
  if (phase === 'charge') {
    o.drive = u;
    o.hudFrom = 1 - sm(0.0, 0.7, u);
    o.zoomMul = 1 + 0.12 * sm(0, 1, u);
    o.focus = 0.22 * sm(0, 1, u);
    o.streak = 0.3 * u;
    o.streakLen = 0.25;
  } else if (phase === 'out') {
    o.drive = 1;
    o.hudFrom = 0;
    o.zoomMul = 1.12 * Math.pow(Z_CLOSE / 1.12, Math.pow(u, 2.2));
    o.focus = 0.22 + 0.78 * sm(0.0, 0.8, u);
    o.star = sm(0.0, 0.5, u);
    o.streak = 0.3 + 0.7 * sm(0.0, 0.6, u);
    o.streakLen = 0.25 + 0.75 * u;
    const x = clamp01((u - 0.72) / 0.28);
    o.frontR = FULL * x * x;
    o.frontAnchor = 1;
    o.flashTint = 0.4;
  } else if (phase === 'hold') {
    o.hudFrom = 0;
    o.frontR = FULL;
    o.flashTint = 0.4;
  } else if (phase === 'in') {
    o.hudFrom = 0;
    const x = sm(0.0, 0.3, u);
    o.frontR = FULL * (1 - x) * Math.sqrt(1 - x);
    o.frontStretch = 1 + 3.2 * x;
    o.flashTint = 0.4 * (1 - x);
  } else {
    o.hudFrom = 0;
    o.hudTo = sm(0.0, 1.0, u);
  }
}

// ── P4. Przechwycenie (strefa → bitwa) ───────────────────────────────────────────────────────────────────────────
// charge: alarm, kamera dojeżdża do Atlasa i bandy (420 px/ly). out: zerwanie tunelu — smugi wchodzą i łamią się
// (pasy obrazu przesunięte w poprzek kursu — refrakcja), fala od punktu kontaktu, poszarpany błysk w barwie bandy.
// in: bitwa — błysk zbiega do statku, resztki złamanych smug gasną. settle: sterowanie wraca od razu.
function lookIntercept(o, phase, u) {
  if (phase === 'charge') {
    o.alarm = sm(0.0, 0.12, u) * (0.62 + 0.38 * Math.cos(u * Math.PI * 4));
    o.zoomMul = Math.pow(Z_CONTACT, sm(0, 1, u));
    o.focus = sm(0, 1, u);
  } else if (phase === 'out') {
    o.alarm = 1 - 0.6 * u;
    o.hudFrom = 1 - sm(0.0, 0.3, u);
    o.zoomMul = Z_CONTACT * (1 + 0.3 * u * u);
    o.focus = 1;
    o.streak = sm(0.0, 0.22, u);
    o.streakLen = 0.55 + 0.3 * u;
    o.shear = 30 * sm(0.14, 0.7, u);
    const r = sm(0.25, 0.95, u);
    o.ringR = 0.03 + 0.95 * r;
    o.ringAmp = 22 * Math.sin(Math.PI * r);
    o.ringAnchor = 1;
    const x = clamp01((u - 0.58) / 0.42);
    o.frontR = FULL * x * x;
    o.frontAnchor = 1;
    o.frontJag = sm(0.0, 0.3, x);
    o.flashTint = 1;
  } else if (phase === 'hold') {
    o.hudFrom = 0;
    o.frontR = FULL;
    o.flashTint = 1;
  } else if (phase === 'in') {
    o.hudFrom = 0;
    const x = sm(0.0, 0.3, u);
    o.frontR = FULL * (1 - x) * Math.sqrt(1 - x);
    o.frontJag = 1 - x;
    o.flashTint = 1;
    const k = 1 - sm(0.05, 0.55, u);
    o.streak = 0.8 * k;
    o.streakLen = 0.6;
    o.shear = 20 * k;
  } else {
    o.hudFrom = 0;
    o.hudTo = sm(0.0, 0.12, u);
  }
}

// ── P5. Powrót z bitwy do strefy ─────────────────────────────────────────────────────────────────────────────────
// charge / out jak wylot (skok gracza rysuje gra); in: odjazd kamery nad miejsce bitwy — biel zbiega do statku,
// fala refrakcji, krótkie smugi; bez gwiazdy.
function lookDisengage(o, phase, u) {
  if (phase === 'charge') {
    o.drive = u;
    o.hudFrom = 1 - sm(0.0, 0.55, u);
  } else if (phase === 'out') {
    o.drive = 1;
    o.hudFrom = 0;
    o.glow = sq(sm(0.36, 0.84, u));
    o.streak = 0.85 * sm(0.05, 0.6, u);
    o.streakLen = 0.15 + 0.85 * u;
    const x = clamp01((u - 0.66) / 0.34);
    o.frontR = FULL * x * x;
    o.frontStretch = 1 + 3.2 * (1 - x);
  } else if (phase === 'hold') {
    o.hudFrom = 0;
    o.frontR = FULL;
  } else if (phase === 'in') {
    o.hudFrom = 0;
    const x = sm(0.0, 0.55, u);
    o.frontR = FULL * (1 - x) * Math.sqrt(1 - x);
    o.frontStretch = 1 + 1.6 * x;
    o.zoomMul = Math.pow(Z_LEAVE, 1 - sm(0, 1, u));
    o.streak = 1 - sm(0.1, 0.8, u);
    o.streakLen = 0.8 - 0.55 * sm(0.0, 0.8, u);
    const r = clamp01(u / 0.7);
    o.ringR = 0.04 + 1.0 * (1 - sq(1 - r));
    o.ringAmp = 16 * sq(1 - r) * sm(0.0, 0.1, u);
  } else {
    o.hudFrom = 0;
    o.hudTo = sm(0.0, 1.0, u);
  }
}

// ── P3. Mapa układu (CIC) ↔ mapa gwiezdna ────────────────────────────────────────────────────────────────────────
// Otwarcie: mapa układu kurczy się do punktu gwiazdy i gaśnie (ciemna kurtyna), mapa gwiezdna odjeżdża od gwiazdy
// układu (420 → 190 px/ly), blask gwiazdy maleje do znaku. Zamknięcie — odwrotnie.
const CIC_MIN_LOG = Math.log(0.03);
function lookMapOpen(o, phase, u) {
  o.tone = 1;
  o.focus = 1;
  if (phase === 'out') {
    o.cic = 1 - sm(0.35, 1.0, u);
    o.cicScale = Math.exp(CIC_MIN_LOG * sm(0, 1, u));
    o.flat = sm(0.4, 1.0, u);
    o.zoomMul = Z_MAP;
    o.hudFrom = 1 - sm(0.0, 0.5, u);
  } else if (phase === 'hold') {
    o.flat = 1;
    o.zoomMul = Z_MAP;
    o.cicScale = 0.03;
    o.hudFrom = 0;
  } else if (phase === 'in') {
    o.flat = 1 - sm(0.0, 0.4, u);
    o.zoomMul = Math.pow(Z_MAP, 1 - sm(0, 1, u));
    o.star = 1 - sm(0.3, 1.0, u);
    o.hudFrom = 0;
    o.hudTo = sm(0.5, 1.0, u);
    o.cicScale = 0.03;
  } else if (phase === 'settle') {
    o.hudFrom = 0;
    o.hudTo = 1;
    o.cicScale = 0.03;
  }
}

function lookMapClose(o, phase, u) {
  o.tone = 1;
  if (phase === 'out') {
    o.zoomMul = Math.pow(Z_MAP, sm(0, 1, u));
    o.focus = sm(0.0, 0.6, u);
    o.star = sm(0.1, 0.8, u);
    o.flat = sm(0.6, 1.0, u);
    o.hudFrom = 1 - sm(0.0, 0.5, u);
    o.cicScale = 0.03;
  } else if (phase === 'hold') {
    o.flat = 1;
    o.zoomMul = Z_MAP;
    o.focus = 1;
    o.cicScale = 0.03;
    o.hudFrom = 0;
  } else if (phase === 'in') {
    o.flat = 1 - sm(0.0, 0.6, u);
    o.cic = sm(0.0, 0.65, u);
    o.cicScale = Math.exp(CIC_MIN_LOG * (1 - sm(0, 1, u)));
    o.zoomMul = Z_MAP;
    o.focus = 1;
    o.hudFrom = 0;
    o.hudTo = sm(0.5, 1.0, u);
  } else if (phase === 'settle') {
    o.cic = 1;
    o.hudFrom = 0;
    o.hudTo = 1;
  }
}

const LOOKS = {
  depart: lookDepart,
  arrive: lookArrive,
  intercept: lookIntercept,
  disengage: lookDisengage,
  mapOpen: lookMapOpen,
  mapClose: lookMapClose
};

const kindName = (k) => (typeof k === 'number' ? ZONE_FX_KINDS[k] : k);
const phaseName = (p) => (typeof p === 'number' ? ZONE_FX_PHASES[p] : p);

/**
 * ZAKRYCIE jako czysta funkcja (rodzaj, faza, u) → 0…1 — wpis rejestru gry (`cover(phase, u)`), liczona przez automat
 * przejść na wątku gry. 1 = kadr zakryty w całości.
 */
const COVER_SCRATCH = newZoneFxLook();
export function zoneFxCoverAt(kind, phase, u) {
  const fn = LOOKS[kindName(kind)];
  if (!fn) return 0;
  const o = resetLook(COVER_SCRATCH);
  fn(o, phaseName(phase), clamp01(Number(u) || 0));
  return coverOf(o);
}

/**
 * Wygląd przejścia z jego stanu. `transition` = null albo nieznany rodzaj → rekord spoczynkowy (`active` 0).
 * Zakrycie: `transition.cover` z gry, gdy jest; przy `cover` ≥ 1 kadr jest zakryty w całości bez względu na `u`
 * (gra przełącza wtedy scenę).
 * @param {{ kind: string | number, phase: string | number, u: number, t: number, seed?: number, cover?: number,
 *   tintR?: number, tintG?: number, tintB?: number } | null} transition
 * @param {ReturnType<typeof newZoneFxLook>} out
 */
export function zoneFxLook(transition, out) {
  const o = resetLook(out);
  const fn = transition ? LOOKS[kindName(transition.kind)] : null;
  if (!fn) return o;
  o.active = 1;
  const u = clamp01(Number(transition.u) || 0);
  fn(o, phaseName(transition.phase), u);
  o.streakPhase = (Number(transition.t) || 0) * ZONE_FX_STREAK_SPEED;
  if (Number.isFinite(transition.tintR) && Number.isFinite(transition.tintG) && Number.isFinite(transition.tintB)) {
    o.tintR = clamp01(transition.tintR);
    o.tintG = clamp01(transition.tintG);
    o.tintB = clamp01(transition.tintB);
  }
  o.cover = coverOf(o);
  if (Number.isFinite(transition.cover)) {
    o.cover = clamp01(transition.cover);
    if (o.cover >= 1) {
      if (o.tone >= 0.5) o.flat = 1;
      else o.frontR = FULL;
    }
  }
  return o;
}

/** Zakrycie kadru dla stanu przejścia (bez rekordu wołającego). */
export function zoneFxCover(transition) {
  return transition ? zoneFxCoverAt(transition.kind, transition.phase, transition.u) : 0;
}
