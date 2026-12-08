// src/render/kilwaterAutomat.js — automat faz kilwatera skoku gracza (czysty: wspólny dla renderu — src/3d/warp/kilwater/
// kilwaterGracza.js — i strony gry — kadr skoku src/game/warpKilwaterCamera.js) (kopia `dema/warp-kilwater-gemini/gemini.js`
// bez zmian w liczbach; wdrożenie 2026-12-08, docs/WARP-KILWATER-wdrozenie.md). W grze fazy prowadzi stan skoku gry
// (kilwaterGracza.js: ładowanie, kop, lot, wyjście i hamowanie z WarpPlayerFx — ten sam zegar efektu co błyski i smugi
// warpa gry); automat liczy krzywe faz wzoru (napięcie ładowania, siła klina, fala doganiająca, wychylenie statku
// `camLagAlong`, droga strug i faza fal). Pętla automatyczna kursu i pochylenie kamery wzoru zostają jak w demie (gra ich
// nie używa: kurs = kurs skoku gry, kamera = kamera gry).
//
// Opis z dema:
//
// AUTOMAT FAZ SKOKU z prototypu Gemini („kilwater na tafli przestrzeni”, wzór: .tmp/warp-gemini/kilwater.html, sekcje 1
// i 10: PHASE, state, enterPhase, updateSimulation) przeniesiony 1:1 — te same fazy, czasy, krzywe i stałe, te same dwie
// poprawki wzoru (kilwater zero w dryfie i ładowaniu). Moduł czysty: bez three, bez DOM, bez Core3D; jednostki i osie
// wzoru (płaszczyzna XZ, jednostka wzoru — statek ~4,85 j., kadr 96 j.). Przeliczenie na świat gry robi scena.js.
//
// Z updateSimulation wzoru zostały tu tylko liczby stanu; obraz wzoru (gwiazdy tła, mgławica, planety, dysza okrętu,
// światło pod kadłubem, HUD) nie ma odpowiednika w etapie 1 — gwiazdy i niebo daje gra, statek to Atlas z gry. Droga
// warstw gwiazd wzoru (starFlowSpeed) jest liczona (pole `starFlow`) — scena prowadzi nią statek w świecie, żeby niebo gry
// płynęło. Współrzędna przelotu planet (`cruiseCoord`) liczy się jak we wzorze — dla etapu 2.

export const PHASE = Object.freeze({ DRIFT: 0, CHARGE: 1, BURST: 2, CRUISE: 3, BRAKE: 4, EXIT: 5 });
export const PHASE_NAMES = Object.freeze({
  [PHASE.DRIFT]: 'Manewr kursowy (dryf)',
  [PHASE.CHARGE]: 'Napinanie metryki',
  [PHASE.BURST]: 'Zryw',
  [PHASE.CRUISE]: 'Skok',
  [PHASE.BRAKE]: 'Hamowanie — przetoczenie fali',
  [PHASE.EXIT]: 'Wyjście — zwolnienie i wlot'
});
export const PHASE_KEYS = Object.freeze(['DRIFT', 'CHARGE', 'BURST', 'CRUISE', 'BRAKE', 'EXIT']);

// LOT PRZEZ PRAWDZIWY ŚWIAT (swiat.js, `state.realTravel`): lot trwa, aż scena zgłosi koniec odcinka (`state.cruiseEnd`
// — do celu zostaje droga zatrzymania); także w kopie (krótki skok).
// ETAP 3 — WEJŚCIE I WYJŚCIE Z GRY (state.game — sprzęg sceny z automatem skoku gry; null — automat wzoru bez zmian):
//   • ładowanie trwa tyle co ładowanie warpa gry (game.chargeTime — krzywe ładowania wzoru biegną po ułamku fazy),
//   • po locie faza EXIT (dodana, nie ze wzoru): zwolnienie i wlot rampy wyjścia gry (game.onExit() → czas do hamowania
//     rampy), prędkość z rampy; hamowanie wzoru (fala doganiająca) rusza w chwili hamowania rampy gry,
//   • w hamowaniu prędkość strug i przepływu z rampy i ślizgu gry (game.speedFrac()).

/** Kierunki pętli automatycznej wzoru [°]: 0 = północ ekranu, 90 = wschód. */
export const DEMO_HEADINGS_DEG = Object.freeze([42, 305, 160, 75, 235, 350, 120, 280]);

const DEG = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const normalizeAngleRad = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const shortestAngleDiff = (from, to) => normalizeAngleRad(to - from);

/** Nowy stan wzoru (wartości startowe jak `state` w kilwater.html). */
export function createGeminiState() {
  return {
    phase: PHASE.DRIFT,
    phaseTime: 0,
    phaseDuration: 2.1,
    heading: Math.PI * 0.25,
    targetHeading: Math.PI * 0.25,
    autoCourse: true,
    demoHeadingIndex: 0,
    warpSpeed: 0.0,
    wakeStrength: 0.0,
    chargeTension: 0.0,
    flashIntensity: 0.0,
    shockRingRadius: 0.0,
    shockRingAlpha: 0.0,
    shockOrigin: { x: 0, y: 0 },
    overtakeOffset: 0.0,
    overtakeStrength: 0.0,
    camLagAlong: 0.0,
    shipPitch: 0.0,
    shipBank: 0.0,
    cameraTiltDeg: 40,
    currentTiltRad: 40 * DEG,
    targetTiltRad: 40 * DEG,
    userRefractionScale: 1.0,
    userWakeScale: 1.0,
    timeScale: 1.0,
    streamDistance: 0.0,
    wakePhaseTime: 0.0,
    cruiseCoord: -1.35,
    jumpCount: 0,
    game: null,                // etap 3: sprzęg z automatem skoku gry (scena) albo null
    realTravel: false,         // lot przez prawdziwy świat (swiat.js): lot trwa do końca odcinka, nie 6,6 s
    cruiseEnd: null,           // () → true: koniec odcinka (zostaje droga zatrzymania) — koniec lotu i kopu
    chargeHold: false,         // podgląd ładowania w pętli (panel): ładowanie zaczyna się od nowa zamiast kopu
    onJump: null,              // etap 2: (nr skoku) → losowanie ciał skoku (randomizePlanetsForJump wzoru)
    pickHeading: null,         // etap 2: (nr skoku) → kurs [°] pętli automatycznej albo NaN
    // poza stanem wzoru: zegary, które wzór trzyma w uniformach (uTime tafli += dt) i wektory kursu tej klatki
    time: 0,
    pNorm: 0,
    angDiff: 0,
    starFlow: 0,               // prędkość warstw gwiazd wzoru tej klatki [j. wzoru/s] (starFlowSpeed)
    forward: { x: 0, y: -1 },  // płaszczyzna XZ wzoru: x = X, y = Z
    right: { x: 1, y: 0 },
    shipX: 0, shipZ: 0         // statek na tafli (wzór: forwardXZ · camLagAlong)
  };
}

/** enterPhase wzoru (bez losowania planet — etap 2). */
export function enterPhase(state, newPhase) {
  state.phase = newPhase;
  state.phaseTime = 0;
  if (newPhase === PHASE.DRIFT) {
    state.phaseDuration = 2.4;
    if (state.autoCourse) {
      state.demoHeadingIndex = (state.demoHeadingIndex + 1) % DEMO_HEADINGS_DEG.length;
      state.targetHeading = DEMO_HEADINGS_DEG[state.demoHeadingIndex] * DEG;
      // etap 2: kurs pętli automatycznej z trasy następnego skoku (hak sceny; bez haka — kierunki wzoru)
      if (typeof state.pickHeading === 'function') {
        const deg = state.pickHeading(state.jumpCount + 1);
        if (Number.isFinite(deg)) state.targetHeading = normalizeAngleRad(deg * DEG);
      }
    }
  } else if (newPhase === PHASE.CHARGE) {
    state.phaseDuration = state.game ? state.game.chargeTime : 1.65;
    state.jumpCount++;
    state.cruiseCoord = -1.38;
    if (typeof state.onJump === 'function') state.onJump(state.jumpCount);   // randomizePlanetsForJump wzoru
  } else if (newPhase === PHASE.BURST) {
    state.phaseDuration = 0.85;
    state.flashIntensity = 1.0;
    state.shockRingRadius = 1.2;
    state.shockRingAlpha = 1.0;
    state.shockOrigin.x = 0;
    state.shockOrigin.y = 0;
  } else if (newPhase === PHASE.CRUISE) {
    state.phaseDuration = state.realTravel ? 600 : 6.6;
  } else if (newPhase === PHASE.EXIT) {
    state.phaseDuration = Math.max(0.05, state.game ? state.game.onExit() : 1.15);
  } else if (newPhase === PHASE.BRAKE) {
    state.phaseDuration = 2.75;
    state.overtakeOffset = -1.5;
    state.overtakeStrength = Math.max(0.75, state.wakeStrength);
  }
}

/** updateSimulation wzoru: krok stanu o rawDt [s] (obcięty do 0,05 s i × tempo, jak we wzorze). */
export function updateSimulation(state, rawDt) {
  const dt = Math.min(rawDt, 0.05) * state.timeScale;
  state.phaseTime += dt;
  const pNorm = clamp(state.phaseTime / state.phaseDuration, 0, 1);
  state.pNorm = pNorm;

  // 1. Zwrot okrętu ku kursowi
  const turnRate = (state.phase === PHASE.DRIFT || state.phase === PHASE.CHARGE) ? 3.2 : 1.35;
  const angDiff = shortestAngleDiff(state.heading, state.targetHeading);
  state.angDiff = angDiff;
  const stepTurn = angDiff * (1.0 - Math.exp(-turnRate * dt));
  state.heading = normalizeAngleRad(state.heading + stepTurn);

  const fwd = state.forward, rgt = state.right;
  fwd.x = Math.sin(state.heading); fwd.y = -Math.cos(state.heading);
  rgt.x = Math.cos(state.heading); rgt.y = Math.sin(state.heading);

  // 2. Fazy
  if (state.phase === PHASE.DRIFT) {
    state.warpSpeed = lerp(state.warpSpeed, 0.02, 1.0 - Math.exp(-4.0 * dt));
    state.wakeStrength = lerp(state.wakeStrength, 0.0, 1.0 - Math.exp(-4.0 * dt));
    state.chargeTension = lerp(state.chargeTension, 0.0, 1.0 - Math.exp(-6.0 * dt));
    state.overtakeStrength = Math.max(0, state.overtakeStrength - dt * 0.8);
    state.camLagAlong = lerp(state.camLagAlong, 0.0, 1.0 - Math.exp(-3.5 * dt));
    state.shipPitch = lerp(state.shipPitch, 0.0, 1.0 - Math.exp(-5.0 * dt));
    if (pNorm >= 1.0) enterPhase(state, PHASE.CHARGE);
  } else if (state.phase === PHASE.CHARGE) {
    const easeCharge = Math.sin(pNorm * Math.PI * 0.5);
    state.chargeTension = Math.pow(easeCharge, 1.25);
    state.warpSpeed = lerp(0.02, 0.005, pNorm);
    state.wakeStrength = 0.0;
    state.camLagAlong = lerp(state.camLagAlong, -1.35 * easeCharge, 1.0 - Math.exp(-5.0 * dt));
    state.shipPitch = lerp(state.shipPitch, 0.035 * easeCharge, 1.0 - Math.exp(-5.0 * dt));
    if (pNorm >= 1.0) {
      if (state.chargeHold) state.phaseTime = 0;          // podgląd ładowania: od nowa, bez kopu (ten sam skok)
      else enterPhase(state, PHASE.BURST);
    }
  } else if (state.phase === PHASE.BURST) {
    state.chargeTension = Math.max(0.0, 1.0 - pNorm * 4.5);
    state.warpSpeed = lerp(0.15, 1.0, 1.0 - Math.pow(1.0 - pNorm, 3.0));
    state.wakeStrength = lerp(0.0, 1.0, 1.0 - Math.pow(1.0 - pNorm, 2.4));
    const burstKick = Math.sin(pNorm * Math.PI) * 3.8 + pNorm * 1.8;
    state.camLagAlong = lerp(state.camLagAlong, burstKick, 1.0 - Math.exp(-9.0 * dt));
    state.shipPitch = lerp(state.shipPitch, -0.045 * (1.0 - pNorm), 1.0 - Math.exp(-8.0 * dt));
    state.cruiseCoord += dt * 0.22;
    if (pNorm >= 1.0) enterPhase(state, PHASE.CRUISE);
    else if (typeof state.cruiseEnd === 'function' && state.cruiseEnd()) enterPhase(state, state.game ? PHASE.EXIT : PHASE.BRAKE);
  } else if (state.phase === PHASE.CRUISE) {
    state.warpSpeed = 1.0;
    state.wakeStrength = 1.0;
    state.chargeTension = 0.0;
    state.camLagAlong = lerp(state.camLagAlong, 1.65, 1.0 - Math.exp(-2.8 * dt));
    state.shipPitch = lerp(state.shipPitch, 0.0, 1.0 - Math.exp(-4.0 * dt));
    state.cruiseCoord = lerp(-1.18, 1.22, pNorm);
    if (pNorm >= 1.0 || (typeof state.cruiseEnd === 'function' && state.cruiseEnd())) enterPhase(state, state.game ? PHASE.EXIT : PHASE.BRAKE);
  } else if (state.phase === PHASE.EXIT) {
    // zwolnienie i wlot rampy gry: kilwater trwa (scena zwija go do osi), prędkość z rampy, statek jak w locie
    state.warpSpeed = state.game.speedFrac();
    state.wakeStrength = 1.0;
    state.chargeTension = 0.0;
    state.camLagAlong = lerp(state.camLagAlong, 1.65, 1.0 - Math.exp(-2.8 * dt));
    state.shipPitch = lerp(state.shipPitch, 0.0, 1.0 - Math.exp(-4.0 * dt));
    state.cruiseCoord += dt * (2.4 / 6.6) * state.warpSpeed;   // przelot ciał z prędkością rampy (lot: 2,4 / 6,6 na s)
    if (pNorm >= 1.0) enterPhase(state, PHASE.BRAKE);
  } else if (state.phase === PHASE.BRAKE) {
    const brakeDecel = Math.pow(Math.max(0.0, 1.0 - pNorm * 2.4), 2.2);
    state.warpSpeed = state.game ? state.game.speedFrac() : 0.02 + 0.98 * brakeDecel;
    state.wakeStrength = Math.pow(Math.max(0.0, 1.0 - pNorm * 2.8), 2.0);
    // zakończenie „Łagodna fala” (ksztalt.js: LAGODNA — scena ustawia): wolniej i najdalej overtakeCap; domyślnie (1, ∞) — wzór
    const waveVel = lerp(34.0, 11.0, pNorm) * (state.overtakeSpeedK ?? 1);
    state.overtakeOffset = Math.min(state.overtakeCap ?? Infinity, state.overtakeOffset + waveVel * dt);
    state.overtakeStrength = Math.sin(Math.min(1.0, pNorm * 4.5) * Math.PI * 0.5) * Math.pow(1.0 - pNorm, 1.35) * 1.28;
    const decelJolt = Math.sin(Math.min(1.0, pNorm * 2.2) * Math.PI);
    state.camLagAlong = lerp(state.camLagAlong, -2.2 * decelJolt, 1.0 - Math.exp(-7.5 * dt));
    state.shipPitch = lerp(state.shipPitch, 0.055 * decelJolt, 1.0 - Math.exp(-8.0 * dt));
    state.cruiseCoord += dt * 0.14 * (1.0 - pNorm);
    if (pNorm >= 1.0) enterPhase(state, PHASE.DRIFT);
  }

  // Błysk i pierścień uderzeniowy
  if (state.flashIntensity > 0.001) state.flashIntensity = Math.max(0.0, state.flashIntensity - dt * 2.8);
  if (state.shockRingAlpha > 0.001) {
    state.shockRingRadius += dt * 58.0;
    state.shockRingAlpha = Math.max(0.0, state.shockRingAlpha - dt * 0.72);
    const flowSpeedBg = 3.5 + state.warpSpeed * 42.0;
    state.shockOrigin.x += fwd.x * (-flowSpeedBg * 0.45 * dt);
    state.shockOrigin.y += fwd.y * (-flowSpeedBg * 0.45 * dt);
  }

  // 3. Statek na tafli, przechył
  state.shipX = fwd.x * state.camLagAlong;
  state.shipZ = fwd.y * state.camLagAlong;
  state.shipBank = lerp(state.shipBank, -clamp(angDiff * 0.35, -0.22, 0.22), 1.0 - Math.exp(-6.0 * dt));

  // 4. Droga warstw tła, strug i faza fal
  state.starFlow = 2.6 + Math.pow(state.warpSpeed, 1.35) * 46.0;
  const streakSpeed = 14.0 + state.warpSpeed * 145.0;
  state.streamDistance += streakSpeed * dt;
  state.wakePhaseTime += (2.2 + state.warpSpeed * 11.5) * dt;

  // 6. Pochylenie kamery (płynne 40° ↔ 0°)
  state.currentTiltRad = lerp(state.currentTiltRad, state.targetTiltRad, 1.0 - Math.exp(-5.5 * dt));

  // 7. Zegar tafli (uTime += dt)
  state.time += dt;
  return dt;
}

/** „Skocz teraz” wzoru (bez losowania planet). */
export function jumpNow(state) {
  if (state.phase === PHASE.CHARGE) enterPhase(state, PHASE.BURST);
  else if (state.phase === PHASE.CRUISE) {
    state.jumpCount++;
    state.cruiseCoord = -1.32;
    if (typeof state.onJump === 'function') state.onJump(state.jumpCount);
    enterPhase(state, PHASE.BURST);
  } else enterPhase(state, PHASE.CHARGE);
}

/** Kurs ręczny [°] (wyłącza pętlę automatyczną — setManualHeadingDeg wzoru). */
export function setManualHeadingDeg(state, deg) {
  state.autoCourse = false;
  state.targetHeading = deg * DEG;
}

/** Przełącznik pętli automatycznej kursu (btnAutoCourse wzoru). */
export function toggleAutoCourse(state) {
  state.autoCourse = !state.autoCourse;
  if (state.autoCourse) {
    state.demoHeadingIndex = (state.demoHeadingIndex + 1) % DEMO_HEADINGS_DEG.length;
    state.targetHeading = DEMO_HEADINGS_DEG[state.demoHeadingIndex] * DEG;
  }
}

/** Kamera 40° ↔ z góry (btnCameraTilt wzoru). Zwraca true przy pochylonej. */
export function toggleTilt(state) {
  if (state.cameraTiltDeg > 10) { state.cameraTiltDeg = 0; state.targetTiltRad = 0.0; }
  else { state.cameraTiltDeg = 40; state.targetTiltRad = 40 * DEG; }
  return state.cameraTiltDeg > 10;
}

/** Tempo 1,0 ↔ 0,28 (btnSlowmo wzoru). Zwraca bieżące tempo. */
export function toggleSlowmo(state) {
  state.timeScale = state.timeScale > 0.5 ? 0.28 : 1.0;
  return state.timeScale;
}
