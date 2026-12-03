// src/game/flight/fighterFlight.js
//
// PILOT MYŚLIWCA (2026-10-14, audyt docs/AUDYT-mysliwce-2026-10-14.md). Mózg (src/ai/fighterAI.js, 20 Hz)
// ustawia tylko ZAMIAR — wektor żądanej prędkości, sufit tempa skrętu, opcjonalnie kurs nosa — a ten moduł
// w KAŻDYM kroku fizyki zamienia go na ruch:
//   • kurs wektora prędkości skręca z ograniczonym PRZECIĄŻENIEM BOCZNYM: ω ≤ min(maxTurn, latAccel / v)
//     — promień skrętu v² / latAccel, szybki myśliwiec zakręca szerzej niż zwolniony (prędkość narożna),
//   • tempo skrętu narasta z ograniczonym przyspieszeniem kątowym (rollAccel) — łuk zaczyna się łagodnie,
//     bez załamań toru co tick mózgu,
//   • moduł prędkości dociąga przyspieszeniem / hamowaniem z karty eskadry,
//   • nos (npc.angle) idzie za wektorem prędkości; zamiar `face` może go odchylić najwyżej o slipMax
//     (celowanie w przelocie), obrót kadłuba ma własny sufit.
// Dawniej mózg co 50 ms obracał SAM wektor prędkości o 15–22° (280–450°/s przy 2800 j/s = przeciążenie
// boczne 7–22 tys. j/s² przy przyspieszeniu 2000), a kadłub obracał się do 690°/s osobno: tor był łamaną,
// myśliwiec połowę czasu leciał bokiem i zawracał co ~1,3 s (pomiar scripts/webgpu/mysliwce-zachowanie-gra.mjs).
//
// KANAŁ PIONOWY (myśliwce 3D, etap E1, 2026-12-02): myśliwiec ma wysokość `z` nad płaszczyzną gry i prędkość
// pionową `vz` (okręty zostają płaskie). Zamiar mózgu `setFighterAltitude` (wysokość docelowa, sufit |vz|), pilot
// dociąga `vz` do prędkości żądanej z przyspieszeniem `vertAccel` (profil hamowania — dojście bez przestrzelenia),
// sufit |vz| = `climbRate`; prędkość całkowita ≤ maxSpeed i wspólny budżet przeciążenia (skręt ze wznoszeniem
// jest szerszy). Pozycję `z` całkuje npcStep. BRAMKA: zamiar 0, z = 0 i vz = 0 (albo brak pól) — kod pionowy się
// nie wykonuje, lot poziomy jest bit w bit jak przed kanałem pionowym.
//
// SUFIT: wysokość docelowa i wypchnięcie najwyżej ±altCeil (600 j.) — pilot nie wyprowadzi maszyny dalej.
//
// PRZEŚWIT KADŁUBA (etap E3): myśliwiec nie rozbija się o kadłub (decyzja użytkownika). Mózg trzyma prześwit nad /
// pod pionowym pasem kadłuba (src/data/hullBands.js) i w swoim takcie zapamiętuje maszynie NAJBLIŻSZĄ przeszkodę-
// kadłub LICZBAMI (setFighterHullObstacle: środek, prędkość, oś, półosie obrysu, pas). Pilot w każdym kroku sprawdza
// tylko ją: maszyna w pasie nad obrysem (prostokąt w układzie kadłuba, środek przesuwany prędkością kadłuba od taktu
// mózgu) → AWARYJNE WYPCHNIĘCIE w pionie najkrótszą drogą (nad zTop albo pod zBot), bez zmiany toru w poziomie
// (wypchnięcie nie zabiera budżetu przeciążenia ani prędkości poziomej), bez obrażeń i odbić. Licznik `__flPushN`.
//
// Czysty moduł: bez window i DOM. Gra woła stepFighterFlight w npcStep (krok fizyki), mózg — setFighterIntent
// (i setFighterAltitude, setFighterHullObstacle).

import { getFighterSquadronDef } from '../../data/fighterSquadrons.js';

/** Strojenie na żywo (window.FighterFlightTune w index.html): mnożniki karty eskadry. */
export const FIGHTER_FLIGHT_TUNE = {
  latAccelMul: 1,
  maxTurnMul: 1,
  rollAccelMul: 1,
  speedMul: 1,
  /** Wzmocnienie regulatora kursu [1/s]: ω = błąd · gain (bez przestrzelenia przy małym błędzie). */
  headingGain: 6.5,
  /** Najmniejsza prędkość do przeciążenia bocznego — poniżej ω ogranicza sam maxTurn. */
  minTurnSpeed: 240,
  /** Odchyłka nosa od wektora prędkości dopuszczona zamiarem `face` [rad]. */
  slipMax: 0.3,
  /** Obrót kadłuba = maxTurn × ten mnożnik (dogania nos po zmianie zamiaru `face`). */
  spriteTurnMul: 1.7,
  /** Obrót wieżyczki kanonierki [rad/s]. */
  turretTurn: 4.5,
  /** Kanał pionowy: sufit |vz| = ten ułamek maxSpeed (karta bez `flight.climbRate`). */
  climbRateFrac: 0.5,
  /** Kanał pionowy: przyspieszenie pionowe = ten ułamek latAccel (karta bez `flight.vertAccel`). */
  vertAccelFrac: 0.8,
  /** Najmniejsza część przeciążenia bocznego, która zostaje na skręt przy pełnym przyspieszeniu pionowym. */
  latKeepFrac: 0.3,
  /** Domknięcie wysokości: |z − cel| i |vz| poniżej tych progów [j., j/s] → z = cel, vz = 0. */
  altSnap: 0.25,
  vzSnap: 1,
  /** Sufit wysokości [j.]: zamiar wysokości i wypchnięcie najwyżej ±altCeil (twardy zakres lotu myśliwców 3D). */
  altCeil: 600,
  /** Awaryjne wypchnięcie z pasa kadłuba: przyspieszenie pionowe = vertAccel × ten mnożnik, sufit |vz| = climbRate. */
  pushAccelMul: 1.6,
  /** Wypchnięcie kończy się tyle j. poza pasem (pas poszerzony o promień maszyny). */
  pushExit: 20
};

const DEG = Math.PI / 180;

const wrap = (a) => {
  a %= 2 * Math.PI;
  if (a > Math.PI) a -= 2 * Math.PI;
  else if (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));

/**
 * Karta lotu myśliwca: z karty eskadry (`npc.squadronId`), braki z pól encji. Wartości w j./s, j./s², rad/s.
 * Liczona raz na encję i zmianę strojenia (licznik `_tuneRev`).
 */
let _tuneRev = 1;
export function bumpFighterFlightTune() { _tuneRev++; }

export function fighterFlightSpec(npc) {
  let s = npc.__flSpec;
  if (s && s.rev === _tuneRev && s.sq === npc.squadronId && s.ms === npc.maxSpeed) return s;
  if (!s) {
    s = npc.__flSpec = {
      rev: 0, sq: null, ms: 0,
      maxSpeed: 0, accel: 0, decel: 0, latAccel: 0, maxTurn: 0, rollAccel: 0, spriteTurn: 0, cornerSpeed: 0,
      climbRate: 0, vertAccel: 0
    };
  }
  const def = npc.squadronId ? getFighterSquadronDef(npc.squadronId) : null;
  const T = FIGHTER_FLIGHT_TUNE;
  const maxSpeed = Math.max(150, (Number(npc.maxSpeed) || Number(def?.maxSpeed) || 1200) * T.speedMul);
  const accel = Math.max(60, Number(npc.accel) || Number(def?.accel) || maxSpeed * 0.75);
  const flight = def?.flight || null;
  s.rev = _tuneRev;
  s.sq = npc.squadronId;
  s.ms = npc.maxSpeed;
  s.maxSpeed = maxSpeed;
  s.accel = accel;
  s.decel = Math.max(accel, Number(flight?.decel) || accel * 1.35);
  s.latAccel = Math.max(200, (Number(flight?.latAccel) || accel * 3) * T.latAccelMul);
  s.maxTurn = Math.max(0.3, (Number(flight?.maxTurnDeg) || 150) * DEG * T.maxTurnMul);
  s.rollAccel = Math.max(0.5, (Number(flight?.rollAccel) || 8) * T.rollAccelMul);
  s.spriteTurn = s.maxTurn * T.spriteTurnMul;
  s.cornerSpeed = s.latAccel / s.maxTurn;
  // Kanał pionowy: sufit |vz| [j/s] i przyspieszenie pionowe [j/s²] — z karty (`flight.climbRate`, `flight.vertAccel`)
  // albo wyprowadzone z karty (ułamek maxSpeed i latAccel).
  s.climbRate = Math.min(maxSpeed, Math.max(50, Number(flight?.climbRate) || maxSpeed * T.climbRateFrac));
  s.vertAccel = Math.max(100, Number(flight?.vertAccel) || s.latAccel * T.vertAccelFrac);
  return s;
}

/** Promień skrętu przy prędkości v [j.] — do geometrii mózgu (dobieg, nawrót, orbita). */
export function fighterTurnRadius(spec, v) {
  const speed = Math.max(Number(v) || 0, 1);
  const omega = Math.min(spec.maxTurn, spec.latAccel / Math.max(speed, FIGHTER_FLIGHT_TUNE.minTurnSpeed));
  return speed / Math.max(1e-6, omega);
}

/**
 * Zamiar mózgu. `turnDeg` — sufit tempa skrętu z gałęzi mózgu [°/s] (Infinity: tylko karta); `face` — kurs nosa
 * (NaN: wzdłuż prędkości). Zamiar obowiązuje do następnego wywołania (pilot leci z nim także między tickami).
 */
export function setFighterIntent(npc, wantVx, wantVy, turnDeg = Infinity, face = NaN) {
  npc.__flOn = true;
  npc.__flWx = Number.isFinite(wantVx) ? wantVx : 0;
  npc.__flWy = Number.isFinite(wantVy) ? wantVy : 0;
  npc.__flTurn = (Number.isFinite(turnDeg) && turnDeg > 0) ? turnDeg * DEG : Infinity;
  npc.__flFace = face;
}

/**
 * Zamiar pionowy mózgu: wysokość docelowa `wantZ` nad płaszczyzną gry [j.] i sufit |vz| z gałęzi mózgu [j/s]
 * (Infinity: tylko karta). Obowiązuje do następnego wywołania. Zamiar 0 przy z = 0 i vz = 0 wyłącza kanał.
 */
export function setFighterAltitude(npc, wantZ, climbMax = Infinity) {
  npc.__flWz = Number.isFinite(wantZ) ? wantZ : 0;
  // Dwa zapisy zamiast wyrażenia warunkowego: wspólna wartość gałęzi (liczba albo globalne Infinity) pakowała liczbę
  // na stercie przy każdym wywołaniu ze zmiennym sufitem (krok sterowania gracza woła to co krok fizyki).
  if (Number.isFinite(climbMax) && climbMax >= 0) npc.__flVzMax = climbMax;
  else npc.__flVzMax = Infinity;
}

/**
 * Przeszkoda-kadłub do awaryjnego wypchnięcia (mózg, raz na takt): środek (x, y) i prędkość kadłuba [j/s], kurs osi
 * długiej [rad], półosie obrysu wzdłuż / w poprzek osi [j.] (pilot dokłada promień maszyny), pas [zBot, zTop].
 * Pilot przesuwa środek prędkością kadłuba o czas od wywołania. Bez alokacji (pola encji).
 */
export function setFighterHullObstacle(npc, x, y, vx, vy, axis, halfLen, halfWid, zBot, zTop) {
  npc.__obOn = true;
  npc.__obX = x;
  npc.__obY = y;
  npc.__obVx = Number.isFinite(vx) ? vx : 0;
  npc.__obVy = Number.isFinite(vy) ? vy : 0;
  npc.__obC = Math.cos(axis);
  npc.__obS = Math.sin(axis);
  npc.__obHL = halfLen;
  npc.__obHW = halfWid;
  npc.__obZb = zBot;
  npc.__obZt = zTop;
  npc.__obAge = 0;
}

/** Brak przeszkody-kadłuba w pobliżu (pilot nie sprawdza pasa). */
export function clearFighterHullObstacle(npc) {
  if (npc.__obOn) npc.__obOn = false;
}

/**
 * Awaryjne wypchnięcie z pasa kadłuba (krok pilota): zwraca kierunek wypchnięcia (+1 w górę, −1 w dół, 0 — brak).
 * Start: maszyna (z promieniem) w pasie nad obrysem przeszkody; koniec: poza pasem o `pushExit` albo poza obrysem.
 * Kierunek ustalony na starcie (najbliższe wyjście) trzyma się do końca — bez przerzucania w połowie.
 */
function hullPushDir(npc, dt) {
  if (!npc.__obOn) {
    if (npc.__flPushDir) npc.__flPushDir = 0;
    return 0;
  }
  const age = (npc.__obAge || 0) + dt;
  npc.__obAge = age;
  const r = Number(npc.radius) || 12;
  const dx = npc.x - (npc.__obX + npc.__obVx * age);
  const dy = npc.y - (npc.__obY + npc.__obVy * age);
  const c = npc.__obC;
  const s = npc.__obS;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  const inside = (lx < 0 ? -lx : lx) < npc.__obHL + r && (ly < 0 ? -ly : ly) < npc.__obHW + r;
  let z = npc.z;
  if (!Number.isFinite(z)) z = 0;
  const zb = npc.__obZb - r;
  const zt = npc.__obZt + r;
  let dir = npc.__flPushDir || 0;
  if (dir !== 0) {
    const out = dir > 0 ? z >= zt + FIGHTER_FLIGHT_TUNE.pushExit : z <= zb - FIGHTER_FLIGHT_TUNE.pushExit;
    if (!inside || out) dir = 0;
  } else if (inside && z > zb && z < zt) {
    dir = (zt - z) <= (z - zb) ? 1 : -1;
    npc.__flPushN = (npc.__flPushN || 0) + 1;
  }
  npc.__flPushDir = dir;
  return dir;
}

/** Kurs nosa na najbliższy krok (NaN — wzdłuż prędkości). */
export function setFighterFace(npc, face) {
  npc.__flFace = face;
}

/**
 * Profil hamowania w krokach dt: największa prędkość v, z której ciąg v, v − h, v − 2h, … (h = a·dt — najwięcej, ile
 * pilot zdejmie w kroku; ruch v·dt po kroku pilota) przejedzie najwyżej d. Droga hamowania z v = h·(m + f)
 * (m — całe kroki, f ∈ [0, 1)): D = h·dt·(m + 1)·(m / 2 + f); tu odwrotność. Kolejne kroki zjeżdżają po profilu
 * dokładnie o h, a ostatni ląduje w celu (dla małego dt → √(2·a·d)).
 */
// Wyniki pomocników pionu w tablicy (zwrot liczby z funkcji niewchłoniętej przez kompilator pakuje ją na stercie —
// pilot liczy się w każdym kroku każdego myśliwca): [0] — prędkość profilu hamowania, [1] — przyspieszenie pionowe.
const _vOut = new Float64Array(2);

function brakeSpeed(d, h, dt) {
  const u = d / (h * dt);
  let m = Math.floor((Math.sqrt(1 + 8 * u) - 1) * 0.5);
  if (m < 0) m = 0;
  if ((m + 1) * (m + 2) * 0.5 <= u) m++;            // poprawka zaokrągleń pierwiastka
  else if (m > 0 && m * (m + 1) * 0.5 > u) m--;
  const f = (u - m * (m + 1) * 0.5) / (m + 1);
  _vOut[0] = h * (m + f);
}

/**
 * Kanał pionowy jednego kroku: dociąga npc.vz do prędkości żądanej, użyte przyspieszenie pionowe [j/s²] — w _vOut[1].
 * Prędkość żądana = znak(dz) · min(climbRate, climbMax, v_ham(|dz|), |dz| / dt), v_ham — profil hamowania
 * z przyspieszeniem vertAccel (brakeSpeed): wysokość dochodzi do celu bez przestrzelenia i bez drgań.
 * Pozycji nie całkuje (npcStep: z += vz · dt); tylko domyka z do celu, gdy zostały ułamki jednostki.
 */
function stepFighterVertical(npc, spec, dt, push) {
  const T = FIGHTER_FLIGHT_TUNE;
  let z = npc.z;
  let vz = npc.vz;
  if (!Number.isFinite(z)) { z = 0; npc.z = 0; }
  if (!Number.isFinite(vz)) vz = 0;
  let wz = npc.__flWz;
  if (!Number.isFinite(wz)) wz = 0;
  let vertAccel = spec.vertAccel;
  if (push !== 0) {
    // Awaryjne wypchnięcie: cel poza pasem (najbliższe wyjście), bez sufitu mózgu, mocniejsze przyspieszenie.
    const r = Number(npc.radius) || 12;
    wz = push > 0 ? npc.__obZt + r + T.pushExit * 1.5 : npc.__obZb - r - T.pushExit * 1.5;
    vertAccel *= T.pushAccelMul;
  }
  const ceil = T.altCeil;
  if (wz > ceil) wz = ceil;
  else if (wz < -ceil) wz = -ceil;
  const dz = wz - z;
  const adz = dz < 0 ? -dz : dz;
  const avz = vz < 0 ? -vz : vz;
  if (adz <= T.altSnap && avz <= T.vzSnap) {
    // Domknięcie: cel osiągnięty — z na cel, vz = 0 (przy celu 0 bramka wyłącza kanał od następnego kroku).
    npc.z = wz;
    npc.vz = 0;
    _vOut[1] = avz / dt;
    return;
  }
  const h = vertAccel * dt;
  let cap = spec.climbRate;
  const vzMax = npc.__flVzMax;
  if (push === 0 && vzMax < cap) cap = vzMax;       // brak zamiaru (undefined) — porównanie false, sam climbRate
  brakeSpeed(adz, h, dt);
  const brake = _vOut[0];
  if (brake < cap) cap = brake;
  if (adz / dt < cap) cap = adz / dt;               // nie mijaj celu w tym kroku
  const nvz = clamp(dz > 0 ? cap : -cap, vz - h, vz + h);
  npc.vz = nvz;
  const dv = nvz - vz;
  _vOut[1] = (dv < 0 ? -dv : dv) / dt;
}

// ---------------------------------------------------------------- MANEWRY (pilotowanie przez gracza, 2026-12-03)
//
// Manewr to PRZESUNIĘCIE toru dokładane do lotu z zamiaru: pilot liczy zwykły krok na stanie bazowym (bez manewru),
// a manewr dopisuje do prędkości pochodną swojego przesunięcia p(t) — w poprzek kursu z chwili startu i w pionie.
// Przesunięcie jest funkcją czasu manewru, a prędkość kroku = (p(t + dt) − p(t)) / dt, więc tor na końcach kroków
// jest ten sam przy 60 i 120 Hz. Rodzaje:
//   • BECZKA — pętla wokół linii lotu: w bok o 2 · promień i z powrotem, w pionie w górę i w dół, obrót bryły o 360°;
//     wraca na linię lotu (zejście z linii ognia na czas manewru). Czas z karty (rollAccel), promień z przeciążenia.
//   • UNIK — szybkie przesunięcie w bok na stałe (profil gładki), kosztem prędkości (× dodgeSpeedKeep) i z przerwą.
// W czasie manewru na skręt zostaje `turnKeep` przeciążenia bocznego. Bez manewru (`__mvOn` nieustawione — każda
// maszyna AI) kod się nie wykonuje i lot jest bit w bit jak dawniej. Stan w polach encji `__mv*`, bez alokacji.

export const FIGHTER_MANEUVER = Object.freeze({ NONE: 0, ROLL: 1, DODGE: 2 });

/** Strojenie manewrów (gra: window.FighterManeuverTune). */
export const FIGHTER_MANEUVER_TUNE = {
  /** Beczka: czas = rollTurns / rollAccel karty [s], w granicach [rollTimeMin, rollTimeMax]. */
  rollTurns: 7.2,
  rollTimeMin: 0.75,
  rollTimeMax: 1.4,
  /** Beczka: promień pętli = rollG · latAccel / ω² (ω = 2π / czas) — szczyt przeciążenia manewru ~2,2 · rollG · latAccel. */
  rollG: 0.42,
  /** Beczka: wysokość pętli względem promienia (szczyt pionu = promień · rollHeight · 1,3). */
  rollHeight: 0.77,
  /** Przerwa między manewrami [s]. */
  gap: 0.12,
  /** Unik: czas [s] i przeciążenie boczne względem latAccel (droga = dodgeG · latAccel · czas² / 6). */
  dodgeTime: 0.3333,
  dodgeG: 1.2,
  /** Unik: prędkość pozioma × tyle na starcie; następny unik po tylu sekundach od startu poprzedniego. */
  dodgeSpeedKeep: 0.85,
  dodgeCooldown: 1.4,
  /** Unik: szczyt przechyłu bryły [rad]. */
  dodgeBank: 1.25,
  /** Część przeciążenia bocznego, która zostaje na skręt w czasie manewru. */
  turnKeep: 0.5
};

// Przesunięcie manewru w chwili t: [0] — w bok (wzdłuż osi bocznej ze startu), [1] — w pionie.
const _mvOut = new Float64Array(2);

function maneuverOffset(kind, dir, t, dur, amp, h) {
  const u = t >= dur ? 1 : (t > 0 ? t / dur : 0);
  if (kind === 1) {
    if (u >= 1) { _mvOut[0] = 0; _mvOut[1] = 0; return; }
    const x = 2 * Math.PI * u;
    const c1 = 1 - Math.cos(x);
    _mvOut[0] = dir * amp * c1;
    _mvOut[1] = amp * h * Math.sin(x) * c1;
  } else {
    _mvOut[0] = dir * amp * u * u * (3 - 2 * u);
    _mvOut[1] = 0;
  }
}

/**
 * Start manewru: `kind` — FIGHTER_MANEUVER.ROLL / DODGE, `dir` — +1 w prawo (kąt kursu rośnie), −1 w lewo,
 * `vertical` — beczka z ruchem w pionie (false: lot płaski, `?mysliwcePlasko=1`). Zwraca false, gdy maszyna nie ma
 * zamiaru, trwa manewr albo przerwa. Bez alokacji.
 */
export function startFighterManeuver(npc, kind, dir, vertical = true) {
  if (!npc.__flOn || npc.__mvK) return false;
  if (kind !== 1 && kind !== 2) return false;
  if (npc.__mvCd > 0) return false;
  if (kind === 2 && npc.__mvDcd > 0) return false;
  const spec = fighterFlightSpec(npc);
  const T = FIGHTER_MANEUVER_TUNE;
  const vx = Number(npc.vx) || 0;
  const vy = Number(npc.vy) || 0;
  const sp = Math.sqrt(vx * vx + vy * vy);
  let hx, hy;
  if (sp > 1) { hx = vx / sp; hy = vy / sp; }
  else { const a = Number(npc.angle) || 0; hx = Math.cos(a); hy = Math.sin(a); }
  let dur, amp, h = 0;
  if (kind === 1) {
    dur = clamp(T.rollTurns / spec.rollAccel, T.rollTimeMin, T.rollTimeMax);
    dur = Math.max(1, Math.round(dur * 30)) / 30;      // całe kroki przy 60 i 120 Hz
    const w = 2 * Math.PI / dur;
    amp = T.rollG * spec.latAccel / (w * w);
    h = vertical ? T.rollHeight : 0;
  } else {
    dur = Math.max(1, Math.round(T.dodgeTime * 30)) / 30;
    amp = T.dodgeG * spec.latAccel * dur * dur / 6;
    npc.vx = vx * T.dodgeSpeedKeep;
    npc.vy = vy * T.dodgeSpeedKeep;
    npc.__mvDcd = T.dodgeCooldown;
  }
  npc.__mvOn = true;
  npc.__mvK = kind;
  npc.__mvDir = dir < 0 ? -1 : 1;
  npc.__mvT = 0;
  npc.__mvTp = 0;
  npc.__mvDur = dur;
  npc.__mvAmp = amp;
  npc.__mvH = h;
  npc.__mvLx = -hy;                                    // oś boczna: w prawo od kursu lotu
  npc.__mvLy = hx;
  npc.__mvPl = 0;
  npc.__mvPz = 0;
  npc.__mvVx = 0;
  npc.__mvVy = 0;
  npc.__mvVz = 0;
  if (!(npc.__mvCd > 0)) npc.__mvCd = 0;
  if (!(npc.__mvDcd > 0)) npc.__mvDcd = 0;
  return true;
}

/** Przerwanie manewru (maszyna wraca pod mózg, ląduje): przesunięcie zostaje, prędkość manewru znika. */
export function cancelFighterManeuver(npc) {
  if (!npc.__mvK) return;
  npc.vx -= npc.__mvVx;
  npc.vy -= npc.__mvVy;
  if (npc.__mvVz !== 0) npc.vz -= npc.__mvVz;
  npc.__mvK = 0;
  npc.__mvVx = 0; npc.__mvVy = 0; npc.__mvVz = 0;
  npc.__mvPl = 0; npc.__mvPz = 0;
  npc.__mvT = 0; npc.__mvTp = 0;
}

/** Trwający manewr (FIGHTER_MANEUVER) albo 0. */
export function fighterManeuverKind(npc) {
  return npc.__mvK || 0;
}

/** Przerwa uniku: ułamek 0…1 pozostały do następnego uniku (0 — gotowy). */
export function fighterDodgeCooldown(npc) {
  const cd = npc.__mvDcd;
  if (!(cd > 0)) return 0;
  const k = cd / FIGHTER_MANEUVER_TUNE.dodgeCooldown;
  return k < 1 ? k : 1;
}

/**
 * Obrót bryły od manewru [rad] w chwili rysunku (`lerp` — α klatki między krokami fizyki; dodatni — lewe skrzydło
 * w górę, jak przechył w ramce obrazu): beczka — pełny obrót 0 → ±2π, unik — przechył w stronę uniku i z powrotem.
 */
export function fighterManeuverRoll(npc, lerp = 1) {
  const k = npc.__mvK;
  if (!k) return 0;
  const tp = npc.__mvTp;
  let u = (tp + (npc.__mvT - tp) * lerp) / npc.__mvDur;
  if (!(u > 0)) return 0;
  if (u >= 1) return 0;
  if (k === 1) {
    const s = 0.5 * u + 0.5 * u * u * (3 - 2 * u);     // łagodny start i koniec obrotu
    return npc.__mvDir * 2 * Math.PI * s;
  }
  return npc.__mvDir * FIGHTER_MANEUVER_TUNE.dodgeBank * Math.sin(Math.PI * u);
}

// Początek kroku z manewrem: przerwy i zdjęcie przesunięcia manewru — dalej pilot liczy na stanie bazowym.
function maneuverBegin(npc, dt) {
  if (npc.__mvCd > 0) npc.__mvCd -= dt;
  if (npc.__mvDcd > 0) npc.__mvDcd -= dt;
  const k = npc.__mvK;
  if (k === 0) return 0;
  npc.vx -= npc.__mvVx;
  npc.vy -= npc.__mvVy;
  if (npc.__mvVz !== 0 || npc.__mvPz !== 0) {
    npc.vz = (Number(npc.vz) || 0) - npc.__mvVz;
    npc.z = (Number(npc.z) || 0) - npc.__mvPz;
  }
  return k;
}

// Koniec kroku z manewrem: prędkość bazowa + pochodna przesunięcia w tym kroku; wysokość z powrotem z przesunięciem.
function maneuverEnd(npc, dt) {
  const dur = npc.__mvDur;
  const tPrev = npc.__mvT;
  const pz0 = npc.__mvPz;
  npc.__mvTp = tPrev;
  if (tPrev >= dur) {
    // Krok domykający: przesunięcie doszło do końca w poprzednim kroku, jego prędkość jest już zdjęta.
    if (pz0 !== 0) npc.z += pz0;
    npc.__mvK = 0;
    npc.__mvVx = 0; npc.__mvVy = 0; npc.__mvVz = 0;
    npc.__mvPl = 0; npc.__mvPz = 0;
    if (!(npc.__mvCd > FIGHTER_MANEUVER_TUNE.gap)) npc.__mvCd = FIGHTER_MANEUVER_TUNE.gap;
    return;
  }
  let t = tPrev + dt;
  if (t > dur - 1e-9) t = dur;
  maneuverOffset(npc.__mvK, npc.__mvDir, t, dur, npc.__mvAmp, npc.__mvH);
  const pl = _mvOut[0];
  let pz = _mvOut[1];
  let ovz = 0;
  if (pz !== 0 || pz0 !== 0) {
    // Sufit lotu obowiązuje także z przesunięciem manewru.
    const ceil = FIGHTER_FLIGHT_TUNE.altCeil;
    const z0 = Number(npc.z) || 0;
    const vz0 = Number(npc.vz) || 0;
    const zb = z0 + vz0 * dt;
    if (zb + pz > ceil) pz = zb < ceil ? ceil - zb : 0;
    else if (zb + pz < -ceil) pz = zb > -ceil ? -ceil - zb : 0;
    ovz = (pz - pz0) / dt;
    npc.vz = vz0 + ovz;
    npc.z = z0 + pz0;
  }
  const dl = (pl - npc.__mvPl) / dt;
  const ovx = npc.__mvLx * dl;
  const ovy = npc.__mvLy * dl;
  npc.vx += ovx;
  npc.vy += ovy;
  npc.__mvVx = ovx;
  npc.__mvVy = ovy;
  npc.__mvVz = ovz;
  npc.__mvPl = pl;
  npc.__mvPz = pz;
  npc.__mvT = t;
}

/**
 * Krok pilota. Zwraca false, gdy encja nie ma zamiaru (np. tuż po starcie z hangaru) — wtedy ruchem rządzi
 * dotychczasowa prędkość. Bez alokacji.
 */
export function stepFighterFlight(npc, dt) {
  if (!npc.__flOn || !(dt > 0)) return false;
  const spec = fighterFlightSpec(npc);
  const T = FIGHTER_FLIGHT_TUNE;
  // Kanał pionowy tylko, gdy jest zamiar ≠ 0 albo myśliwiec jest poza płaszczyzną / w ruchu pionowym (BRAMKA:
  // inaczej lot poziomy bit w bit jak przed kanałem — te same latAccel i maxSpeed, bez dodatkowych działań).
  let latAccel = spec.latAccel;
  let hCap = spec.maxSpeed;
  // Przeszkoda-kadłub tylko od mózgu w 3D (setFighterHullObstacle) — bez niej sprawdzenie pasa się nie wykonuje.
  // (Przed zdjęciem przesunięcia manewru: pas kadłuba sprawdza się na prawdziwej wysokości maszyny.)
  const push = (npc.__obOn || npc.__flPushDir) ? hullPushDir(npc, dt) : 0;
  // MANEWR (pilotowanie przez gracza): krok liczy się na stanie bazowym, przesunięcie manewru wraca na końcu.
  const mv = npc.__mvOn === true ? maneuverBegin(npc, dt) : 0;
  if (mv !== 0) latAccel *= FIGHTER_MANEUVER_TUNE.turnKeep;
  const zOn = npc.z;
  const vzOn = npc.vz;
  const wzOn = npc.__flWz;
  const vertOn = push !== 0 || (wzOn !== undefined && wzOn !== 0) || (zOn !== undefined && zOn !== 0) || (vzOn !== undefined && vzOn !== 0);
  let pushed = false;
  if (vertOn) {
    stepFighterVertical(npc, spec, dt, push);
    const az = _vOut[1];
    pushed = push !== 0;
    // Awaryjne wypchnięcie nie zmienia toru w poziomie (bez wspólnego budżetu przeciążenia i sufitu prędkości).
    if (!pushed) {
      // Wspólny budżet przeciążenia: na skręt zostaje √(latAccel² − a_z²), nie mniej niż latKeepFrac · latAccel.
      const keep = latAccel * T.latKeepFrac;
      const rest = latAccel * latAccel - az * az;
      latAccel = rest > keep * keep ? Math.sqrt(rest) : keep;
      // Wspólny sufit prędkości: |v_poziom|² + vz² ≤ maxSpeed².
      const vzNow = npc.vz;
      const r2 = hCap * hCap - vzNow * vzNow;
      hCap = r2 > 0 ? Math.sqrt(r2) : 0;
    }
  }
  let vx = Number(npc.vx) || 0;
  let vy = Number(npc.vy) || 0;
  let speed = Math.sqrt(vx * vx + vy * vy);
  const wx = npc.__flWx;
  const wy = npc.__flWy;
  let wantSpeed = Math.sqrt(wx * wx + wy * wy);
  if (wantSpeed > hCap) wantSpeed = hCap;

  let psi;
  if (speed > 1) psi = Math.atan2(vy, vx);
  else if (wantSpeed > 1e-6) psi = Math.atan2(wy, wx);   // z postoju prosto w żądaną stronę
  else psi = Number(npc.angle) || 0;

  let omega = 0;
  if (wantSpeed > 1e-6 && speed > 1) {
    const err = wrap(Math.atan2(wy, wx) - psi);
    const lim = Math.min(spec.maxTurn, npc.__flTurn, latAccel / Math.max(speed, T.minTurnSpeed));
    omega = clamp(err * T.headingGain, -lim, lim);
    // Przyspieszenie kątowe: skręt narasta / gaśnie łagodnie — łuk zamiast załamania.
    const prev = Number(npc.__flOmega) || 0;
    const dw = spec.rollAccel * dt;
    omega = clamp(omega, prev - dw, prev + dw);
    // Kanał pionowy: budżet przeciążenia może spaść w jednym kroku (hamowanie wznoszenia) — skręt z poprzedniego
    // kroku nie może go przekroczyć (bez kanału pionowego — dawny lot bit w bit).
    // Prędkość po kroku (sufit rośnie, gdy |vz| maleje) — najwyżej speed + accel · dt.
    if (vertOn) {
      const limV = Math.min(lim, latAccel / Math.max(speed + spec.accel * dt, T.minTurnSpeed));
      omega = clamp(omega, -limV, limV);
    }
    // Nie przekręć celu w tym kroku (mały błąd przy dużym poprzednim ω).
    if (Math.abs(omega * dt) > Math.abs(err) && Math.sign(omega) === Math.sign(err)) omega = err / dt;
    psi += omega * dt;
  }
  npc.__flOmega = omega;

  if (wantSpeed > speed) speed = Math.min(wantSpeed, speed + spec.accel * dt);
  else speed = Math.max(wantSpeed, speed - spec.decel * dt);
  if (vertOn && speed > hCap) speed = hCap;          // twardy sufit prędkości całkowitej (wznoszenie rośnie)

  const c = Math.cos(psi);
  const s = Math.sin(psi);
  npc.vx = c * speed;
  npc.vy = s * speed;

  // Nos: wzdłuż prędkości albo zamiar `face` w granicy poślizgu.
  let face = psi;
  if (Number.isFinite(npc.__flFace)) {
    face = speed > 60 ? psi + clamp(wrap(npc.__flFace - psi), -T.slipMax, T.slipMax) : npc.__flFace;
  }
  const ang = Number.isFinite(npc.angle) ? npc.angle : face;
  const da = wrap(face - ang);
  const maxRot = spec.spriteTurn * dt;
  const rot = clamp(da, -maxRot, maxRot);
  npc.angle = wrap(ang + rot);
  npc.angVel = rot / dt;
  npc.desiredAngle = npc.angle;

  // Wieżyczka (kanonierka): obrót do kursu `__turAim` z własnym sufitem.
  if (Number.isFinite(npc.__turAim)) {
    const cur = Number.isFinite(npc.turretAngle) ? npc.turretAngle : npc.angle;
    const dt2 = wrap(npc.__turAim - cur);
    const lim = T.turretTurn * dt;
    npc.turretAngle = wrap(cur + clamp(dt2, -lim, lim));
  }
  if (mv !== 0) maneuverEnd(npc, dt);
  return true;
}
