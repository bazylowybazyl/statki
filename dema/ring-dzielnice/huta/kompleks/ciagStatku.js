// HUTA — BATERIA: CIĄG DYSZ STATKU RUDY Z RUCHU (czysty JS, bez three i DOM; test: tests/hutaBateriaMontaz.test.mjs).
//
// K1 (wada W2 krytyka: ciąg MAIN był stały przy każdym ruchu — także przy hamowaniu, cofaniu i obrocie w miejscu). Poza
// statku z modelu stanowiska (`SHIP_POSE`: kurs, przyspieszenia ax, az, α — plan S5 z masą, `ruda/stanowisko.js`) i masa
// (pusty 240 t, z ładunkiem 600 t) dają SIŁY, jakich ruch wymaga; dysze dają je w stosunku do swojej siły największej:
//   MAIN     — siła naprzód wzdłuż kadłuba: m · a∥ / ciąg (a∥ > 0 — przyspieszanie dziobem do przodu),
//   WSTECZNE — hamowanie i cofanie: m · (−a∥) / (ciąg · reverse),
//   BOCZNE   — ruch w poprzek: m · |a⊥| / (ciąg · reverse) (manewry statku rudy go nie mają — zostaje 0),
//   MANEWROWE (obrót) — moment I · |α| / moment dysz (I = m (L² + W²) / 12, jak w stanowisku).
// Na każdym kanale BEZWŁADNOŚĆ (rozruch `tauOn`, gaśnięcie `tauOff` — rząd 0,2–0,4 s) i BRAMKA z histerezą: kanał rusza
// dopiero przy sile ≥ `on` i gaśnie poniżej `off` (bez migania przy małych przyspieszeniach — końce ramp S5 mają a → 0).
// Statek przy pirsie (stan DOCK) i niewidoczny — wszystkie dysze zgaszone (zostają światła). Bez alokacji w kroku.
import { SHIP_POSE, SHIP_TUNE, TUNE as RUDA_TUNE } from '../ruda/stanowisko.js';

/** Kanały ciągu (indeksy w `out` / stanie). */
export const CIAG = Object.freeze({ main: 0, reverse: 1, side: 2, turn: 3, n: 4 });
/** Strojenie: stałe czasowe [s], progi bramki (udział siły największej), statek. */
export const CIAG_TUNE = Object.freeze({ tauOn: 0.25, tauOff: 0.35, on: 0.06, off: 0.025, floor: 0.004 });

const SHIP_DOCK = 2;
const SHIP_AWAY = 0;

/**
 * Stan ciągu jednego statku: Float64Array(2 · CIAG.n) — [0…n) poziomy wyjściowe 0…1, [n…2n) bramki (0 / 1).
 * `geo` — { length, width } kadłuba; `tune` — `SHIP_TUNE` stanowiska.
 */
export function createShipThrust(geo, tune = SHIP_TUNE, t = CIAG_TUNE) {
  const st = new Float64Array(2 * CIAG.n);
  const raw = new Float64Array(CIAG.n);
  const K = new Float64Array(8);
  K[0] = tune.thrust; K[1] = tune.thrust * tune.reverse; K[2] = tune.torque; K[3] = (geo.length * geo.length + geo.width * geo.width) / 12;
  K[4] = t.tauOn; K[5] = t.tauOff; K[6] = t.on; K[7] = t.off;
  const floor = t.floor;
  return {
    state: st,
    /** Ostatnie siły wymagane przez ruch (przed bramką i bezwładnością) — testy, panel. */
    raw,
    /**
     * Krok ciągu: `pose` (SHIP_POSE), `mass` [t], `io[0]` — dt [s] (tablica: bez liczby ułamkowej w argumencie). Wynik
     * w `state[0…CIAG.n)` (0…1). Zwraca `state`.
     */
    step(pose, mass, io) {
      const dt = io[0];
      const st2 = pose[SHIP_POSE.state];
      const off = pose[SHIP_POSE.visible] < 0.5 || st2 === SHIP_DOCK || st2 === SHIP_AWAY;
      const h = pose[SHIP_POSE.heading];
      const c = Math.cos(h);
      const s = Math.sin(h);
      const ax = pose[SHIP_POSE.ax];
      const az = pose[SHIP_POSE.az];
      const along = ax * c + az * s;
      const across = -ax * s + az * c;
      const al = pose[SHIP_POSE.alpha];
      raw[CIAG.main] = along > 0 ? mass * along / K[0] : 0;
      raw[CIAG.reverse] = along < 0 ? -mass * along / K[1] : 0;
      raw[CIAG.side] = mass * (across < 0 ? -across : across) / K[1];
      raw[CIAG.turn] = mass * K[3] * (al < 0 ? -al : al) / K[2];
      const kOn = dt > 0 ? 1 - Math.exp(-dt / K[4]) : 0;
      const kOff = dt > 0 ? 1 - Math.exp(-dt / K[5]) : 0;
      for (let k = 0; k < CIAG.n; k++) {
        let r = raw[k] > 1 ? 1 : raw[k];
        if (off) { r = 0; st[CIAG.n + k] = 0; }
        else if (st[CIAG.n + k] === 0) { if (r >= K[6]) st[CIAG.n + k] = 1; else r = 0; }
        else if (r < K[7]) { st[CIAG.n + k] = 0; r = 0; }
        const v = st[k];
        const nv = v + (r - v) * (r > v ? kOn : kOff);
        st[k] = nv < floor && r === 0 ? 0 : nv;
      }
      return st;
    },
    reset() { st.fill(0); raw.fill(0); }
  };
}

/** Masa statku rudy w pozie [t]: z ładunkiem w podejściu (stan 1), pusty w odjeździe. */
export function shipMass(pose, tune = SHIP_TUNE) {
  return tune.massEmpty + ((pose[SHIP_POSE.state] | 0) === 1 ? RUDA_TUNE.shipLoad : 0);
}
