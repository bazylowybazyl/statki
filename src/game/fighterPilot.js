// src/game/fighterPilot.js
//
// PILOTOWANIE MYŚLIWCA PRZEZ GRACZA (prototyp, 2026-12-03; reguła `mysliwce`, „Pilotowanie przez gracza”).
// Gracz siada za sterami jednej maszyny ze swojej eskadry. Ten moduł zamienia WEJŚCIE gracza na ZAMIAR tego samego
// pilota co AI (src/game/flight/fighterFlight.js: setFighterIntent, setFighterAltitude, startFighterManeuver) —
// maszyna gracza ma te same granice fizyczne co maszyny AI (przeciążenie, narastanie skrętu, przyspieszenie, sufit
// wznoszenia i wysokości), prędkości nie pisze nic poza pilotem.
//
// STEROWANIE „NOS GONI KURSOR”: kamera patrzy zza maszyny wzdłuż wygładzonego kursu nosa, kursor na ekranie to
// wychylenie od środka kadru (w układzie kamery BEZ przechyłu kadru — kursor w bok na wysokości środka to skręt
// w poziomie). KURS: nos ma iść w kurs kamery + aimGain × wychylenie — kursor w środku kadru to lot prosto, kursor
// z boku — skręt tym mocniejszy, im dalej od środka (kamera idzie za kursem nosa, więc stałe wychylenie daje stały
// skręt). PION: kamera pochyla się tylko o część pochylenia nosa (pilotCamera: pitchK), a żądane pochylenie =
// pochylenie kamery + aimGainPitch × wychylenie — kursor na wysokości środka WYRÓWNUJE lot (pochylenie gaśnie do 0),
// kursor nad / pod środkiem daje stałe wznoszenie / nurkowanie, a celownik nosa staje na wysokości kursora.
// Pochylenie → prędkość pionowa V · sin (zamiar wysokości = sufit lotu po stronie znaku z sufitem |vz|; pilot sam
// wyhamowuje przed sufitem ±altCeil). Pad: gałka = wychylenie kursora. Ciąg: dźwignia 0…1 (W / S przesuwa i zostaje).
//
// Moduł CZYSTY: bez window, DOM i three; bez alokacji w kroku (stan w obiekcie z createFighterPilotState).
import {
  FIGHTER_FLIGHT_TUNE, FIGHTER_MANEUVER, fighterFlightSpec, setFighterAltitude, setFighterIntent, startFighterManeuver
} from './flight/fighterFlight.js';

/** Strojenie sterowania (gra: window.FighterPilotTune). */
export const FIGHTER_PILOT_TUNE = {
  /** Dźwignia ciągu: tempo zmiany [1/s] i dolna granica (maszyna nie staje w miejscu). */
  throttleRate: 1.5,
  throttleMin: 0.25,
  /** Kurs: wzmocnienie wychylenia kursora od środka kadru (nos wyprzedza kamerę o tyle × wychylenie). */
  aimGain: 1.4,
  /**
   * Pion: wzmocnienie wychylenia kursora. Przy 1 i kamerze pochylonej o połowę pochylenia nosa (pitchK 0,5)
   * pochylenie ustala się na 2 × wychylenie, a celownik nosa stoi na wysokości kursora.
   */
  aimGainPitch: 1.0,
  /** Martwa strefa odchylenia kursora od środka [rad] — łatwy lot prosto. */
  aimDead: 0.012,
  /** Sufit żądanego pochylenia nosa [rad] (tempo wznoszenia karty to zwykle 0,5 · maxSpeed — sin 30°). */
  pitchMax: 0.6,
  /** Pad: pełne wychylenie gałki = takie odchylenie kursora od środka [rad]. */
  padYaw: 0.7,
  padPitch: 0.42,
  /** Zapas od sufitu lotu ±altCeil [j.] (jak mózg AI). */
  ceilMargin: 40,
  /** Unik wciśnięty w czasie innego manewru czeka najwyżej tyle [s]. */
  dodgeBuffer: 0.22,
  /** Stożek działka wokół nosa [rad] — w nim strzał idzie na cel z wyprzedzeniem (ta sama bramka co mózg AI). */
  assistCone: 0.28
};

const TWO_PI = Math.PI * 2;
function wrap(a) {
  a %= TWO_PI;
  if (a > Math.PI) a -= TWO_PI;
  else if (a < -Math.PI) a += TWO_PI;
  return a;
}
const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));

/** Stan sterowania jednej maszyny gracza. */
export function createFighterPilotState() {
  return {
    /** Dźwignia ciągu 0…1 i wejście (−1 hamuj … +1 dodaj). */
    throttle: 0.8,
    throttleIn: 0,
    /** Żądany kierunek nosa: kurs [rad, układ gry] i pochylenie [rad]; NaN — trzymaj bieżący kurs. */
    aimYaw: NaN,
    aimPitch: 0,
    /** Beczka trzymana (−1 lewo, +1 prawo), unik — zbocze z buforem. */
    roll: 0,
    dodge: 0,
    dodgeT: 0,
    /** Lot płaski (`?mysliwcePlasko=1`): bez pionu. */
    flat: false
  };
}

/** Przejęcie sterów: dźwignia z bieżącej prędkości, nos jak leci. */
export function resetFighterPilot(st, craft, T = FIGHTER_PILOT_TUNE) {
  const spec = fighterFlightSpec(craft);
  const vx = Number(craft.vx) || 0;
  const vy = Number(craft.vy) || 0;
  const vz = Number(craft.vz) || 0;
  const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
  st.throttle = clamp(v / Math.max(1, spec.maxSpeed), Math.max(T.throttleMin, 0.6), 1);
  st.throttleIn = 0;
  st.aimYaw = NaN;
  st.aimPitch = 0;
  st.roll = 0;
  st.dodge = 0;
  st.dodgeT = 0;
  return st;
}

function applyAim(st, camYaw, camPitch, dYaw, dPitch, T) {
  const m = Math.sqrt(dYaw * dYaw + dPitch * dPitch);
  let k = 0;
  if (m > T.aimDead) k = (m - T.aimDead) / m;
  st.aimYaw = wrap(camYaw + dYaw * k * T.aimGain);
  st.aimPitch = st.flat ? 0 : clamp(camPitch + dPitch * k * T.aimGainPitch, -T.pitchMax, T.pitchMax);
}

/**
 * Cel nosa z położenia kursora na ekranie: (nx, ny) — wychylenie od środka kadru w jednostkach ogniskowej (px /
 * ogniskowa; nx w prawo, ny w GÓRĘ ekranu), camYaw / camPitch — kierunek patrzenia kamery [rad, układ gry].
 * Kursor liczy się w układzie kamery BEZ przechyłu kadru: wychylenie w bok na wysokości środka nie zmienia pochylenia.
 */
export function pilotAimFromScreen(st, nx, ny, camYaw, camPitch, T = FIGHTER_PILOT_TUNE) {
  const cp = Math.cos(camPitch);
  const sp = Math.sin(camPitch);
  // promień = przód + prawo · nx + góra · ny w układzie kamery obróconym o −camYaw (x' naprzód, y' w prawo, z w górę)
  const fx = cp - ny * sp;
  const fz = sp + ny * cp;
  const dYaw = Math.atan2(nx, fx);
  const rayPitch = Math.atan2(fz, Math.sqrt(fx * fx + nx * nx));
  applyAim(st, camYaw, camPitch, dYaw, rayPitch - camPitch, T);
}

/**
 * Cel nosa z promienia spod kursora: (rx, ry, rz) — kierunek promienia, (cx, cy, cz) — kierunek kamery, oba
 * jednostkowe w układzie GRY (x w prawo, y w dół ekranu, z w górę).
 */
export function pilotAimFromRay(st, rx, ry, rz, cx, cy, cz, T = FIGHTER_PILOT_TUNE) {
  const camYaw = Math.atan2(cy, cx);
  const camPitch = Math.asin(clamp(cz, -1, 1));
  const rayYaw = Math.atan2(ry, rx);
  const rayPitch = Math.asin(clamp(rz, -1, 1));
  applyAim(st, camYaw, camPitch, wrap(rayYaw - camYaw), rayPitch - camPitch, T);
}

/** Cel nosa z gałki pada: (sx, sy) ∈ [−1, 1] (sy > 0 — nos w górę) względem kierunku kamery. */
export function pilotAimFromStick(st, sx, sy, camYaw, camPitch, T = FIGHTER_PILOT_TUNE) {
  applyAim(st, camYaw, camPitch, sx * T.padYaw, sy * T.padPitch, T);
}

/**
 * Krok sterowania (krok fizyki, PRZED stepFighterFlight): dźwignia ciągu, zamiar lotu i wysokości, manewry.
 * Zwraca rodzaj manewru rozpoczętego w tym kroku (FIGHTER_MANEUVER) albo 0.
 */
export function stepFighterPilot(st, craft, dt, T = FIGHTER_PILOT_TUNE) {
  if (!(dt > 0)) return 0;
  const spec = fighterFlightSpec(craft);
  st.throttle = clamp(st.throttle + st.throttleIn * T.throttleRate * dt, T.throttleMin, 1);
  const V = st.throttle * spec.maxSpeed;
  let yaw = st.aimYaw;
  if (!(yaw === yaw)) {
    const vx = Number(craft.vx) || 0;
    const vy = Number(craft.vy) || 0;
    yaw = vx * vx + vy * vy > 1 ? Math.atan2(vy, vx) : (Number(craft.angle) || 0);
  }
  const pitch = st.flat ? 0 : st.aimPitch;
  const cp = Math.cos(pitch);
  setFighterIntent(craft, Math.cos(yaw) * V * cp, Math.sin(yaw) * V * cp, Infinity, NaN);
  if (st.flat) {
    setFighterAltitude(craft, 0);
  } else {
    // Żądana prędkość pionowa → zamiar „do sufitu po stronie znaku” z sufitem |vz| (0 — trzymaj wysokość).
    const vz = V * Math.sin(pitch);
    const avz = vz < 0 ? -vz : vz;
    const ceil = FIGHTER_FLIGHT_TUNE.altCeil - T.ceilMargin;
    setFighterAltitude(craft, vz >= 0 ? ceil : -ceil, avz < 1 ? 0 : avz);
  }
  // Manewry: unik (zbocze, krótki bufor), beczka (trzymana — kolejne obroty po przerwie pilota).
  let started = 0;
  if (st.dodge !== 0) {
    if (startFighterManeuver(craft, FIGHTER_MANEUVER.DODGE, st.dodge, !st.flat)) {
      started = FIGHTER_MANEUVER.DODGE;
      st.dodge = 0;
    } else {
      st.dodgeT -= dt;
      if (!(st.dodgeT > 0)) st.dodge = 0;
    }
  }
  if (started === 0 && st.roll !== 0 && startFighterManeuver(craft, FIGHTER_MANEUVER.ROLL, st.roll, !st.flat)) {
    started = FIGHTER_MANEUVER.ROLL;
  }
  return started;
}

/** Zgłoszenie uniku (zbocze klawisza): dir −1 lewo, +1 prawo. */
export function requestPilotDodge(st, dir, T = FIGHTER_PILOT_TUNE) {
  st.dodge = dir < 0 ? -1 : 1;
  st.dodgeT = T.dodgeBuffer;
}

/**
 * Kąt między kierunkiem jednostkowym (ux, uy, uz) a kierunkiem do punktu (dx, dy, dz) [rad] (0…π). Bez alokacji.
 */
export function angleToDir(ux, uy, uz, dx, dy, dz) {
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (!(d > 1e-9)) return 0;
  let c = (ux * dx + uy * dy + uz * dz) / d;
  if (c > 1) c = 1; else if (c < -1) c = -1;
  return Math.acos(c);
}
