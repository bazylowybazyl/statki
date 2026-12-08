// src/game/warpKilwaterCamera.js — STAŁY KADR SKOKU GRACZA JAK W DEMIE (nowy warp „kilwater”; decyzja użytkownika
// 2026-12-08: „Stały kadr jak w demie”). Czysty moduł strony gry (bez three, DOM i `window`).
//
// Demo `dema/warp-kilwater-gemini` (scena.js: updatePose) ma przez cały skok JEDEN kadr: 96 j. wzoru na szerokość okna
// (j. wzoru = długość kadłuba / 5,035 — Atlas ~5% szerokości) i środek kadru w początku układu wzoru: statek leży
// (camLagAlong + 0,4625) j. wzoru przed środkiem wzdłuż kursu, `camLagAlong` z automatu faz (kop wyrzuca statek do przodu,
// hamowanie cofa). Gra miała w skoku kamerę riga: kadr ładowania (bliżej), po kopie kadr lotu (~8% WYSOKOŚCI kadru),
// przy przylocie kadr K1 do brzegu celu — przy 5120 × 1440 statek 2,5–4,5 × mniejszy niż w demie.
//
// Tu: waga kadru dema `w` (0 — kamera gry, 1 — kadr dema): w ładowaniu rośnie (pełna po `rampIn` ułamka ładowania), w locie,
// na rampie wyjścia, w ślizgu i w hamowaniu automatu (osiadanie) — 1, potem gaśnie w `rampOut` s do zoomu i kadru gracza
// (smoothstep); przerwane ładowanie — też gaśnie. Zoom kadru dema i przesunięcie środka kadru od statku podaje
// `kilwaterCameraFrame`; index.html miesza je z kamerą riga wagą `w` (updateCameraWarpKick — człon log(zoom), render —
// środek kadru). Fazy automatu ze stanu skoku GRY (warp: ładowanie, kop — `kickSim`, rampa wyjścia — wiek, ślizg) — ten
// sam automat co obraz (src/render/kilwaterAutomat.js), więc tafla kilwatera (początek wzoru = ten sam punkt) stoi
// w środku kadru jak w demie.

import { PHASE, createGeminiState, enterPhase, updateSimulation } from '../render/kilwaterAutomat.js';

export const KILWATER_CAMERA = Object.freeze({
  viewWidth: 96,                    // kadr dema [j. wzoru na szerokość okna] (scena.js: VIEW_WIDTH_BASE)
  shipLen: 2.98 + 2.055,            // okręt wzoru: szpica dziobu + rufa [j. wzoru]
  hullAhead: 2.98 - (2.98 + 2.055) * 0.5,   // środek kadłuba przed środkiem okrętu wzoru [j. wzoru]
  rampIn: 0.6,                      // pełny kadr dema przy 60% ładowania
  rampOut: 1.5                      // [s] powrót do kamery gracza po skoku
});

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

export function createKilwaterCamera() {
  const st = { G: createGeminiState(), u: 0, w: 0, lag: 0, dirX: 1, dirY: 0, tBrake: 1.15, active: false };
  const G = st.G;
  G.realTravel = true;
  G.cruiseEnd = null;
  G.autoCourse = false;
  G.game = { chargeTime: 0.8, onExit: () => st.tBrake, speedFrac: () => 0.02 };
  return st;
}

/**
 * Krok kadru skoku (czas gry dt — pauza stoi). warp — GameState.warp (state, charge, chargeTime, dir, kickSim, exitRamp,
 * exitSlide), simNow — SimClock.sim, angle — kąt statku (kurs bez warp.dir). Zwraca st (w, lag, dirX, dirY).
 */
export function stepKilwaterCamera(st, warp, simNow, dt, angle = 0) {
  const G = st.G;
  const d = Math.max(0, Math.min(0.05, Number(dt) || 0));
  const w = warp || {};
  const ramp = w.exitRamp || null;
  const slide = !!(w.exitSlide && w.exitSlide.active);
  const ct = Number(w.chargeTime) > 0 ? Number(w.chargeTime) : 0.8;
  G.game.chargeTime = ct;
  let busy = false;
  if (w.state === 'charging') {
    if (G.phase !== PHASE.CHARGE) enterPhase(G, PHASE.CHARGE);
    G.phaseDuration = ct;
    const c = clamp01((Number(w.charge) || 0) / ct);
    G.phaseTime = Math.min(c * ct, ct * 0.9999) - d;
    st.u = Math.max(st.u, clamp01(c / KILWATER_CAMERA.rampIn));
  } else if (w.state === 'active') {
    if (G.phase !== PHASE.BURST && G.phase !== PHASE.CRUISE) enterPhase(G, PHASE.BURST);
    const kick = Number(w.kickSim);
    if (G.phase === PHASE.BURST && Number.isFinite(kick) && Number.isFinite(simNow)) G.phaseTime = Math.max(0, simNow - kick) - d;
    busy = true;
  } else if (ramp) {
    const age = Math.max(0, Number(ramp.age) || 0);
    const tb = Number(ramp.tBrake) || 0;
    st.tBrake = tb;
    if (age < tb) {
      if (G.phase !== PHASE.EXIT) enterPhase(G, PHASE.EXIT);
      G.phaseDuration = Math.max(0.05, tb);
      G.phaseTime = age - d;
    } else {
      if (G.phase !== PHASE.BRAKE) enterPhase(G, PHASE.BRAKE);
      G.phaseTime = Math.max(0, age - tb) - d;
    }
    busy = true;
  } else {
    if (G.phase === PHASE.CHARGE || G.phase === PHASE.BURST || G.phase === PHASE.CRUISE || G.phase === PHASE.EXIT) enterPhase(G, PHASE.DRIFT);
    if (G.phase === PHASE.DRIFT) G.phaseTime = 0;
    busy = slide || G.phase === PHASE.BRAKE;
  }
  updateSimulation(G, d);
  if (busy) st.u = 1;
  else if (w.state !== 'charging') st.u = Math.max(0, st.u - d / KILWATER_CAMERA.rampOut);
  const u = clamp01(st.u);
  st.w = u * u * (3 - 2 * u);
  st.lag = G.camLagAlong;
  // kurs: skok i rampa — kurs skoku gry, poza nim — dziób
  const dx = Number(w.dir?.x) || 0, dy = Number(w.dir?.y) || 0;
  const dl = Math.sqrt(dx * dx + dy * dy);
  if ((w.state === 'active' || ramp) && dl > 1e-9) { st.dirX = dx / dl; st.dirY = dy / dl; }
  else { st.dirX = Math.cos(angle); st.dirY = Math.sin(angle); }
  st.active = st.w > 0;
  return st;
}

/**
 * Kadr dema: zoom [px CSS / j.] dla szerokości okna viewW i długości kadłuba hullLen, oraz przesunięcie środka kadru od
 * środka kadłuba w świecie (out.offX / offY — środek kadru = statek − kurs · (camLagAlong + 0,4625) · k).
 */
export function kilwaterCameraFrame(st, viewW, hullLen, out = {}) {
  const k = Math.max(1, Number(hullLen) || 1) / KILWATER_CAMERA.shipLen;
  out.zoom = Math.max(1e-6, (Number(viewW) || 1) / (KILWATER_CAMERA.viewWidth * k));
  const back = (st.lag + KILWATER_CAMERA.hullAhead) * k;
  out.offX = -st.dirX * back;
  out.offY = -st.dirY * back;
  return out;
}
