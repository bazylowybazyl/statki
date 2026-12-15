// src/ai/fighterBrain.js — MÓZG MYŚLIWCA, część CZYSTA (bez window i DOM).
//
// AGENT (2026-12-15, myśliwce w nowej grze 3D): mózg ze starej gry (dawniej cały w src/ai/fighterAI.js) czyta świat
// WYŁĄCZNIE przez obiekt świata `SW` (ustawSwiatMozgu): siatka AI (queryAIGrid), strony (isEnemyUnit, getUnitKind),
// broń (MASTER_WEAPONS, spawnBulletAdapter), geometria celu (getFighterTargetGeom, fighterOverHull), bomby (FighterBombs),
// separacja, gracz (ship, getPlayerLockedTarget), wybór celu (aiPickBestTarget, scoreAiTarget, getLeadAim), rozkaz
// eskadr (SQUAD), lądowanie (landFighter), zegar taktów (__aiDecisionTickId / __aiDecisionHz), losowanie (random) i
// opcjonalnie wysokość odniesienia przelotu (altRef — nowa gra: wysokość nosiciela). Stara gra: src/ai/fighterAI.js
// podaje świat z `window` (decyzje i liczby bit w bit jak dawniej — tests/fighterFlat.test.mjs); nowa gra: rdzeń
// src/okrety-szkielet/mysliwce/swiatMozgu.js. Nowe wywołanie świata = nowe pole SW, nie `window`.
//
// Mózg myśliwca (przebudowa 2026-10-14 — audyt docs/AUDYT-mysliwce-2026-10-14.md; zgłoszenie użytkownika:
// „jak biją statek, wpadają w szał”, „za szybko manewrują”, role bombowiec / torpedowiec / kanonierka).
//
// Mózg (20 Hz) ustawia tylko ZAMIAR lotu (setFighterIntent, src/game/flight/fighterFlight.js). Pilot w każdym
// kroku fizyki skręca z ograniczonym przeciążeniem bocznym (łuki, promień v² / a), nos idzie za kursem.
// Dawniej mózg obracał wektor prędkości o 280–450°/s, a w nalocie na okręt zawracał za każdym razem, gdy
// zbliżył się do punktu po drugiej stronie celu — pomiar w grze: zawrotka co ~1,3 s, połowa czasu lotu bokiem.
//
// Stany (npc.state) — zależnie od DOKTRYNY eskadry (src/data/fighterSquadrons.js):
//   guard            — formacja przy liderze / powrót do nosiciela, gdy brak celu,
//   engage_formation — dolot do celu,
//   dogfight3D       — walka z myśliwcem: pościg z wyprzedzeniem, mijanka czołowa, przestrzelenie (pościg
//                      z opóźnieniem i dobieg), obrona (skręt w napastnika, uniki); bez losowych ucieczek,
//   strafe           — przelot nad okrętem: podejście z ogniem, DOBIEG za cel, szeroki nawrót, kolejny przelot
//                      z innej strony (myśliwiec, przechwytujący, szturmowy z salwą rakiet),
//   bomb_run         — bombowiec: punkt wejścia na osi kadłuba, prosty przelot NAD kadłubem, bomby spadają
//                      na pancerz pod maszyną (window.FighterBombs), dobieg, kolejny nalot z innej strony,
//   torp_run         — torpedowiec: podejście z burty celu, torpeda z ~3 km na punkt wyprzedzenia, odwrót,
//   orbit            — kanonierka: orbita wokół celu, wieżyczka bije bez przerwy,
//   rearm            — bez amunicji (bomby, torpedy): powrót do nosiciela i przezbrojenie,
//   rtb              — rozkaz POWRÓT (eskadry gracza): lądowanie w hangarze (window.landFighter).
//
// WYSOKOŚĆ (myśliwce 3D, etap E3, 2026-12-02 — okręty płaskie, myśliwce w 3D): każda gałąź mózgu podaje wysokość
// docelową (`wantAlt`), a koniec taktu (`commitAltitude`) wybiera maszynie najbliższą przeszkodę-kadłub (pilot
// sprawdza ją co krok — awaryjne wypchnięcie z pasa), trzyma PRZEŚWIT nad / pod pionowym pasem kadłuba
// (src/data/hullBands.js) i daje zamiar `setFighterAltitude`. Przelot ~300 j. nad płaszczyzną (eskadry na różnych
// wysokościach z ziarna), przelot nad okrętem z nurkowaniem i co któreś podejście od dołu, bombowiec nad zTop + zapas,
// torpedowiec schodzi do zrzutu, kanonierka na stałej wysokości, kocioł w 3D (pościg z prowadzeniem w pionie, mijanka
// z przesunięciem w pionie, unik wznoszeniem / nurkowaniem, dolot z góry), POWRÓT i przezbrojenie — zejście do z = 0
// obok nosiciela. BRAMKA OGNIA: działko strzela, gdy nos w 3D (kurs + pochylenie z vz) wskazuje cel — okręt to pas
// [zBot, zTop] i obrys, myśliwiec — kula. WYŁĄCZNIK `FIGHTER_AI_TUNE.flat` (`?mysliwcePlasko=1`): wszystkie wysokości
// 0, lot i decyzje bit w bit jak przed E3 (strażnik: tests/fighterFlat.test.mjs).

import { isCloakHidden } from '../game/cloak.js';
import {
  setFighterIntent, setFighterFace, setFighterAltitude, fighterFlightSpec, fighterTurnRadius,
  setFighterHullObstacle, clearFighterHullObstacle, FIGHTER_FLIGHT_TUNE
} from '../game/flight/fighterFlight.js';
import { getFighterSquadronDef, STRIKE_CRAFT_DOCTRINES } from '../data/fighterSquadrons.js';
import { hullBandOf } from '../data/hullBands.js';
import { bombFallTime, FIGHTER_BOMB_FALL_ACCEL } from '../game/fighterBombs.js';

/** Świat mózgu (pola — nagłówek pliku). Pusty świat = mózg bez otoczenia (jak dawniej bez `window`). */
const SWIAT_PUSTY = Object.freeze({ random: () => Math.random() });
let SW = SWIAT_PUSTY;
/** Podaje mózgowi świat (null — pusty). Jeden świat na wątek: stara gra (okno) albo rdzeń nowej gry (worker). */
export function ustawSwiatMozgu(swiat) { SW = swiat || SWIAT_PUSTY; }
/** Bieżący świat mózgu (testy, narzędzia). */
export function swiatMozgu() { return SW; }

const _leadScratch = { x: 0, y: 0 };
const _lead2Scratch = { x: 0, y: 0 };
const _velScratch = { x: 0, y: 0 };
const _normScratch = { x: 0, y: 0 };
const _geomScratch = { r: 50, halfLen: 50, halfWid: 50, axis: 0 };

const FIGHTER_LONG_SEARCH_RANGE = 16000;
const FIGHTER_GUARD_SEARCH_RANGE = 6000;
const FIGHTER_RETARGET_MIN = 1.6;
const FIGHTER_RETARGET_SPREAD = 0.8;
/** ESKORTA eskadr gracza: cel dalej niż tyle od Atlasa nie jest celem — eskadra wraca do szyku. */
const ESCORT_LEASH_FROM_SHIP = 8000;

// --- TRZYMANIE CELU ---------------------------------------------------------
// aiPickBestTarget jest zdominowany przez człon -dystans² (0.00016 * d²), więc
// w kotle "najbliższy wróg" zmieniał się przy każdym mijaniu i myśliwiec co
// ~2 s wykręcał na nowy cel. Cel zmieniamy dopiero gdy: zginął, urwał się ze
// smyczy, albo minął commitment I nowy kandydat jest wyraźnie lepszy.
const TARGET_COMMIT_TIME = 5.0;
// Histereza liczona na SKALI SCORINGU, nie na dystansie (myśliwce eskorty lecą
// tuż obok gracza — wersja dystansowa fiksowała chmarę na graczu).
const TARGET_SWITCH_MARGIN = 900;
const TARGET_LEASH_MUL = 1.4;      // ile SEARCH_RANGE zanim porzucimy pościg

/** Stożek działek w nosie [rad] — myśliwiec strzela, gdy cel jest przed nosem (pocisk i tak leci na wyprzedzenie). */
const GUN_CONE = 0.28;
/** Strojenie mózgu na żywo (stara gra: window.FighterAITune). */
export const FIGHTER_AI_TUNE = {
  /** Prędkość podejścia nad okręt (ułamek maks.) — wolniej = dłuższe okno ognia w przelocie. */
  strafeSpeed: 0.78,
  /** To samo w 3D (E4): nurkowanie z ogniem tylko, póki nos jest na pasie kadłuba — wolniejsze podejście = dłuższe okno ognia. */
  strafeSpeed3D: 0.66,
  /** Bombowiec nad kadłubem — prędkość i sufit skrętu (prosty, spokojny przelot). */
  bombSpeed: 0.78,
  bombRunTurnDeg: 45,
  /** Bomb na jeden przelot (reszta w kolejnym nalocie). */
  bombsPerPass: 3,
  /** Torpeda: zrzut z tej części zasięgu broni. */
  torpLaunchFrac: 0.62,
  /** Kanonierka: odległość od powierzchni kadłuba = ułamek zasięgu działka; prędkość orbity (ułamek maks.). */
  orbitGunFrac: 0.62,
  orbitSpeed: 0.72,
  /** Przezbrojenie przy nosicielu [s] i bez nosiciela (krążenie z dala) [s]. */
  rearmTime: 8,
  rearmTimeAlone: 22,
  // --- Myśliwce 3D (etap E3) ---
  /** GŁÓWNY WYŁĄCZNIK (`?mysliwcePlasko=1`): wszystkie wysokości 0, lot i decyzje jak przed E3. */
  flat: false,
  /** Wysokość przelotowa nad płaszczyzną gry [j.] (`?mysliwceAlt=` nadpisuje). */
  cruiseAlt: 300,
  /** Rozrzut wysokości eskadr (z ziarna eskadry) i pojedynczej maszyny [± j.] — tłum nie leci jedną taflą. */
  squadAltSpread: 45,
  craftAltJitter: 10,
  /** Mózg nie celuje bliżej sufitu pilota (FighterFlightTune.altCeil) niż o tyle [j.]. */
  altMargin: 40,
  /** PRZEŚWIT: nad zTop / pod zBot pasa kadłuba [j.], gdy maszyna leci nad obrysem albo do niego dolatuje. */
  hullClear: 60,
  /** Przelot nad okrętem: prześwit wyrównania nad / pod pasem w nurkowaniu [j.] (mniejszy niż hullClear — promień
   *  nosa po wyrównaniu ociera się o pancerz w dalszej części kadłuba, ogień trwa do końca przelotu). */
  strafeClear: 35,
  /** Wyprzedzenie prześwitu: czas [s] ponad czas wyjścia z pasa przy climbRate, i zapas [j.]. */
  hullLead: 0.3,
  hullMargin: 180,
  /** Przelot nad okrętem: kąt nurkowania [°], początek nurkowania [× zasięg działka przed punktem celowania — E4],
   *  najmniejsze zejście nurkowania [j.], co które podejście od dołu, wysokość podejścia od dołu [j. pod płaszczyzną]. */
  diveDeg: 15,
  diveLead: 1.3,
  diveMinDrop: 150,
  belowEvery: 3,
  underAlt: 280,
  /** Bombowiec: wysokość bombardowania nad zTop [j.]; zapas punktu upadku w głąb obrysu wzdłuż drogi bomby [j.] (E4). */
  bombClear: 90,
  bombInset: 35,
  /** Torpedowiec: wysokość zrzutu [j.] i tolerancja przy zrzucie [j.]. */
  torpDropAlt: 100,
  torpDropTol: 70,
  /** Kanonierka: orbita nad zTop [j.]. */
  orbitClear: 130,
  /** Kocioł: dolot do myśliwca z góry [j.], mijanka — przesunięcie w pionie [j.], unik pionowy [j.], przestrzelenie —
   *  wznoszenie nad cel [j.]. */
  climbAdv: 140,
  /** Kocioł: zakres wysokości walki myśliwców [± j.] — dolot z góry i uniki nie wyścigują się do sufitu. */
  dogAltMax: 420,
  mergeZ: 90,
  defendJinkZ: 200,
  yoyoZ: 140,
  /** POWRÓT: punkt podejścia za burtą wyrzutni [j.] (tam zejście do z = 0), lądowanie tylko przy |z| < landAlt [j.]. */
  landApproach: 500,
  landAlt: 20,
  /** Start z hangaru: wznoszenie dopiero tyle [j.] poza obrysem nosiciela (najdłużej `launchHoldMax` s). */
  launchClear: 150,
  launchHoldMax: 6,
  /** BRAMKA OGNIA 3D: działko strzela, gdy nos w 3D wskazuje cel (`false` — dawna bramka 2D, do pomiaru A/B);
   *  tolerancja pionowa [rad] na okręt — o ile promień nosa może minąć pas kadłuba (myśliwiec — stożek jak w poziomie). */
  fireGate: true,
  gunConeV: 0.05
};

const norm = (vX, vY, out = _normScratch) => {
  const L = Math.hypot(vX, vY);
  out.x = L ? vX / L : 0;
  out.y = L ? vY / L : 0;
  return out;
};

const wrapPi = (a) => {
  if (SW.wrapAngle) return SW.wrapAngle(a);
  let d = a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
};

const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
// Długość wektora bez Math.hypot (ten alokuje w pętli) — nowy kod 3D; dawne ścieżki (płasko bit w bit) — bez zmian.
const len2 = (x, y) => Math.sqrt(x * x + y * y);

// Deterministyczny ułamek z id i numeru (zamiast Math.random w decyzjach geometrii — powtarzalne przeloty).
function hashUnit(npc, salt) {
  let h = (_npcIdNum(npc.id) * 374761393 + salt * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 10000) / 10000;
}

// Safe numeric hash for npc.id (string IDs like 'pirate_0' would cause NaN in arithmetic)
const _npcIdNum = (id) => {
  if (typeof id === 'number') return id;
  if (!id) return 0;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = ((h << 5) - h + id.charCodeAt(i)) | 0;
  return Math.abs(h);
};

function targetX(t) {
  return (t && t.pos && t.pos.x !== undefined) ? t.pos.x : (t ? t.x : 0);
}
function targetY(t) {
  return (t && t.pos && t.pos.y !== undefined) ? t.pos.y : (t ? t.y : 0);
}
function targetVx(t) {
  const v = t ? (t.vx ?? t.vel?.x) : 0;
  return Number.isFinite(v) ? v : 0;
}
function targetVy(t) {
  const v = t ? (t.vy ?? t.vel?.y) : 0;
  return Number.isFinite(v) ? v : 0;
}
function distTo(npc, t) {
  if (!t) return Infinity;
  // Myśliwce 3D: odległość myśliwiec ↔ myśliwiec w 3D (okręt — w płaszczyźnie, jak dotąd).
  if (!FIGHTER_AI_TUNE.flat && isCraft(t)) {
    const dx = targetX(t) - npc.x;
    const dy = targetY(t) - npc.y;
    const dz = (Number(t.z) || 0) - (Number(npc.z) || 0);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  return Math.hypot(targetX(t) - npc.x, targetY(t) - npc.y);
}

/** Doktryna maszyny (z karty eskadry; bez karty — przechwytujący po typie, reszta myśliwiec). */
export function fighterDoctrineOf(npc) {
  if (npc.fighterDoctrine && npc.__docSq === npc.squadronId) return npc.fighterDoctrine;
  const d = npc.squadronId ? (getFighterSquadronDef(npc.squadronId).doctrine || 'fighter')
    : (npc.type === 'interceptor' ? 'interceptor' : 'fighter');
  npc.fighterDoctrine = d;
  npc.__docSq = npc.squadronId;
  return d;
}

/**
 * Geometria celu: promień obwiedni kadłuba, pół długości i szerokości, oś kadłuba (kurs dziobu).
 * Gra podaje prawdziwy obrys (window.getFighterTargetGeom — wymiary sprite'a kadłuba); bez niej — promień encji.
 */
function targetGeom(t) {
  const out = _geomScratch;
  const fn = SW.getFighterTargetGeom || null;
  if (fn && fn(t, out)) return out;
  const r = Math.max(20, Number(t?.radius) || 50);
  out.r = r; out.halfLen = r; out.halfWid = r * 0.6; out.axis = Number(t?.angle) || 0;
  return out;
}

// BOMBA 3D (E4): punkt upadku bomby zrzuconej teraz (prawdziwy spadek — bomba niesie prędkość bombowca względem celu,
// src/game/fighterBombs.js impactPoint); bez puli bomb — punkt pod maszyną.
const _bombImpact = { x: 0, y: 0, t: 0 };
function bombLandsOnHull(npc, target, def) {
  const fb = SW.FighterBombs || null;
  if (fb && typeof fb.impactPoint === 'function' && fb.impactPoint(npc, target, _bombImpact, def)) {
    const ix = _bombImpact.x;
    const iy = _bombImpact.y;
    if (!overHull(target, ix, iy)) return false;
    // Zapas wzdłuż drogi bomby (bombInset): punkt upadku co najmniej tyle w głąb obrysu od strony nadlotu i przed
    // drugim brzegiem — cel obraca się i przyspiesza w czasie spadku, a takt mózgu (20 Hz) łapie brzeg z opóźnieniem.
    const dx = ix - npc.x;
    const dy = iy - npc.y;
    const L = Math.sqrt(dx * dx + dy * dy);
    if (!(L > 1)) return true;
    const m = FIGHTER_AI_TUNE.bombInset / L;
    return overHull(target, ix - dx * m, iy - dy * m) && overHull(target, ix + dx * m, iy + dy * m);
  }
  return overHull(target, npc.x, npc.y);
}

/** Czy punkt leży nad kadłubem celu (bomba spadnie na pancerz). */
function overHull(t, x, y) {
  const fn = SW.fighterOverHull || null;
  if (fn) return !!fn(t, x, y);
  const r = Math.max(20, Number(t?.radius) || 50);
  const dx = x - targetX(t);
  const dy = y - targetY(t);
  return dx * dx + dy * dy <= r * r;
}

// --- OBWIEDNIA WALKI --------------------------------------------------------
// Dystanse i czasy z zasięgu działka, prędkości i promienia skrętu (karta lotu).
export function fighterEnvelope(npc) {
  const weapons = SW.MASTER_WEAPONS || {};
  const gunDef = weapons[npc.gun || 'fighter_cannon'];
  const gunRange = Math.max(400, gunDef?.baseRange || 1200);
  const speed = Math.max(150, npc.maxSpeed || 1200);
  const spec = fighterFlightSpec(npc);

  let env = npc.__fighterEnv;
  if (env && env.gunRange === gunRange && env.speed === speed && env.latAccel === spec.latAccel) return env;
  if (!env) env = npc.__fighterEnv = {};

  env.gunRange = gunRange;
  env.speed = speed;
  env.latAccel = spec.latAccel;
  env.gunSpeed = Number.isFinite(gunDef?.baseSpeed) ? gunDef.baseSpeed : 2000;

  // Kocioł zaczyna się tam, skąd realnie prowadzimy ogień; wyjście ~2x dalej,
  // żeby przelot przez cel nie wyrzucał od razu z powrotem do dolotu.
  env.dogfightEnter = gunRange * 1.7;
  env.dogfightExit = gunRange * 3.2;

  // Promień skrętu przy prędkości ataku i przy prędkości narożnej.
  env.turnR = fighterTurnRadius(spec, speed * 0.9);
  env.cornerR = fighterTurnRadius(spec, spec.cornerSpeed);
  // Przelot nad okrętem: dobieg za cel tak długi, żeby nawrót nie zaczynał się nad kadłubem (i nie dłuższy —
  // pomiar 2026-10-14: dobieg 1,3 promienia skrętu + 0,9 zasięgu trzymał rój średnio 2,7–2,9 km od celu).
  env.extend = gunRange * 0.55 + env.turnR * 0.9;
  env.strafeEnter = gunRange * 2.2 + env.turnR;
  env.strafeExit = env.extend + gunRange * 2.5 + env.turnR;
  env.ipDist = gunRange * 1.2 + env.turnR * 1.2;

  // Czas przelotu obwiedni — baza dla długości podfaz kotła.
  const cross = gunRange / speed;
  env.mergeT = Math.min(1.2, Math.max(0.35, cross * 1.1));
  env.overshootT = Math.min(1.4, Math.max(0.5, cross * 1.4));
  env.defendT = 2.2;
  env.minCore = Math.min(2.6, Math.max(1.0, cross * 2.2));
  return env;
}

// --- STEROWANIE -------------------------------------------------------------
// Zamiar lotu: wektor żądanej prędkości + sufit tempa skrętu [°/s]. Ruch liczy pilot (stepFighterFlight)
// w każdym kroku fizyki — mózg niczego nie całkuje. `dt` zostaje w podpisie dla zgodności wywołań.
export function steerFighter(npc, wantVx, wantVy, dt, turnDeg) {
  setFighterIntent(npc, wantVx, wantVy, turnDeg, NaN);
}

// --- KADENCJA DZIAŁKA -------------------------------------------------------
// Mózg myśliwca odpala się co ~50 ms, więc broń, która skończyła przeładowanie
// W TRAKCIE ticku, strzela dopiero w następnym. Przenosimy resztę — ale tylko
// z ostatniego ticku: broń gotowa dłużej (nie było do czego strzelać) liczy od zera.
// Najwyżej jeden strzał na tick mózgu.
export function nextGunCooldown(gunCD, cooldown, dt) {
  return gunCD > -dt ? gunCD + cooldown : cooldown;
}

// --- ZEGAR SYMULACJI --------------------------------------------------------
// Gra publikuje licznik ticków decyzji AI (20 Hz, stoi w pauzie); bez niego
// (testy) bierzemy czas życia mózgu samego myśliwca.
function aiSimTime(npc) {
  const w = SW;
  const tick = Number(w?.__aiDecisionTickId);
  const hz = Number(w?.__aiDecisionHz);
  if (Number.isFinite(tick) && hz > 0) return tick / hz;
  return npc.__aiClock || 0;
}

// Nos wzdłuż prędkości (pilot) — kasuje zamiar `face`.
function faceVelocity(npc) {
  setFighterFace(npc, NaN);
}

// Separacja wchodzi do WEKTORA ŻĄDANEGO (pilot skręca z nią jak z każdym zamiarem). Horyzont 0.5 s zamienia
// przyspieszenie na odchylenie kursu.
function addSeparation(npc, want) {
  const fn = SW.applySeparationForces || null;
  if (!fn) return want;
  const sep = fn(npc, 0, 0);
  if (!sep) return want;
  want.x += (sep.ax || 0) * 0.5;
  want.y += (sep.ay || 0) * 0.5;
  return want;
}

const _wantScratch = { x: 0, y: 0 };
function want(vx, vy) {
  _wantScratch.x = vx;
  _wantScratch.y = vy;
  return _wantScratch;
}

// Lot do punktu z prędkością `speed`, nos na `face` (NaN — wzdłuż prędkości).
function flyTo(npc, px, py, speed, turnDeg = Infinity, face = NaN, separate = true) {
  const dx = px - npc.x;
  const dy = py - npc.y;
  const len = Math.hypot(dx, dy) || 1;
  const w = want((dx / len) * speed, (dy / len) * speed);
  if (separate) addSeparation(npc, w);
  setFighterIntent(npc, w.x, w.y, turnDeg, face);
  return len;
}

// Lot kursem `ang` z prędkością `speed`.
function flyHeading(npc, ang, speed, turnDeg = Infinity, face = NaN, separate = true) {
  const w = want(Math.cos(ang) * speed, Math.sin(ang) * speed);
  if (separate) addSeparation(npc, w);
  setFighterIntent(npc, w.x, w.y, turnDeg, face);
}

// --- OGIEŃ ------------------------------------------------------------------
function noseOff(npc, x, y) {
  const myAngle = Number.isFinite(npc.angle) ? npc.angle : Math.atan2(npc.vy || 0, npc.vx || 0);
  return Math.abs(wrapPi(Math.atan2(y - npc.y, x - npc.x) - myAngle));
}

/**
 * Działko: strzał, gdy cel w zasięgu i w stożku `cone` od nosa (wieżyczka — cone ≥ π). Kierunek pocisku i tak
 * liczy fireWeaponCore (wyprzedzenie). Bez testu linii ognia: broń myśliwców ma IFF (src/game/friendlyFire.js —
 * pocisk przelatuje przez własne jednostki), a test po sojusznikach w gęstym przelocie eskadry blokował
 * większość strzałów (pomiar 2026-10-14).
 */
function tryFireGun(npc, target, dt, cone = GUN_CONE, extraRange = 0, hHalf = 0) {
  if (!target || target.dead) return false;
  if ((npc.gunCD || 0) > 0) return false;
  const MASTER_WEAPONS = SW.MASTER_WEAPONS || {};
  const gunDef = MASTER_WEAPONS[npc.gun || 'fighter_cannon'];
  if (!gunDef) return false;
  const tx = targetX(target);
  const ty = targetY(target);
  const dist = Math.hypot(tx - npc.x, ty - npc.y);
  const gunRange = (gunDef.baseRange || 400) * 0.95 + extraRange;
  const T = FIGHTER_AI_TUNE;
  if (cone < Math.PI && !T.flat && T.fireGate) {
    // BRAMKA OGNIA 3D: nos (kurs + pochylenie z vz) na celu — okręt: pas [zBot, zTop] i obrys, myśliwiec: kula.
    if (!noseOnTarget3D(npc, target, tx, ty, dist, cone, hHalf, gunRange)) return false;
  } else {
    if (dist >= gunRange) return false;
    if (cone < Math.PI && noseOff(npc, tx, ty) >= cone + hHalf) return false;
  }
  SW.spawnBulletAdapter?.(npc, target, gunDef, { type: gunDef.category });
  npc.gunCD = nextGunCooldown(npc.gunCD || 0, gunDef.cooldown || 0.2, dt);
  return true;
}

/**
 * BRAMKA OGNIA 3D (myśliwce 3D, E3 — pod broń 3D z E4: działka strzelają wzdłuż nosa). Nos maszyny w 3D: kurs `angle`
 * i pochylenie atan2(vz, |v_poziom|) (to samo, co rysuje obraz). Cel-okręt zajmuje pas [zBot, zTop] na odcinku
 * linii celowania ± jego głębokość wzdłuż tej linii (obrys), cel-myśliwiec — kulę o swoim promieniu. Błąd w poziomie:
 * odchyłka nosa ponad kątowy pół-rozmiar celu `hHalf`; w pionie: kąt, o który promień nosa mija pas / kulę. Strzał,
 * gdy (poziom / cone)² + (pion / tolerancja pionowa)² < 1 (okręt — gunConeV, myśliwiec — cone: stożek 3D) i cel
 * (najbliższy punkt pasa / kuli) w zasięgu. Bez alokacji.
 */
function noseOnTarget3D(npc, target, tx, ty, dh, cone, hHalf, gunRange) {
  const z = Number(npc.z) || 0;
  let zLo;
  let zHi;
  let depth;
  // Tolerancja pionowa: cel-myśliwiec — stożek 3D o tym samym kącie co w poziomie (pocisk leci na wyprzedzenie);
  // cel-okręt — wąsko (gunConeV): pas to już cała wysokość celu, poziomy nos nad pokładem nie strzela.
  let coneV = FIGHTER_AI_TUNE.gunConeV;
  if (isCraft(target)) {
    coneV = cone;
    const tz = Number(target.z) || 0;
    const r = Math.max(8, Number(target.radius) || 12);
    zLo = tz - r;
    zHi = tz + r;
    depth = r;
  } else {
    const band = hullBandOf(target._realEntity || target);
    zLo = band.zBot;
    zHi = band.zTop;
    const g = hullGeomOf(target);
    // Głębokość obrysu wzdłuż linii celowania (prostokąt półosi w układzie kadłuba).
    const los = Math.atan2(ty - npc.y, tx - npc.x);
    const d = los - g.axis;
    const cd = Math.cos(d);
    const sd = Math.sin(d);
    depth = g.halfLen * (cd < 0 ? -cd : cd) + g.halfWid * (sd < 0 ? -sd : sd);
  }
  // Zasięg do najbliższego punktu celu w pionie.
  const dzR = z > zHi ? z - zHi : (z < zLo ? zLo - z : 0);
  if (dh * dh + dzR * dzR >= gunRange * gunRange) return false;
  let hErr = noseOff(npc, tx, ty) - hHalf;
  if (hErr < 0) hErr = 0;
  if (hErr >= cone) return false;
  const vx = Number(npc.vx) || 0;
  const vy = Number(npc.vy) || 0;
  const vh = Math.sqrt(vx * vx + vy * vy);
  let tanP = (Number(npc.vz) || 0) / Math.max(vh, 1);
  if (tanP > 6) tanP = 6;
  else if (tanP < -6) tanP = -6;
  // Wysokość promienia nosa na odcinku [s0, s1] wokół celu.
  const s0 = Math.max(1, dh - depth);
  const s1 = dh + depth;
  const a0 = z + s0 * tanP;
  const a1 = z + s1 * tanP;
  const lo = a0 < a1 ? a0 : a1;
  const hi = a0 < a1 ? a1 : a0;
  let vErr = 0;
  if (hi < zLo) vErr = Math.atan2(zLo - hi, a0 < a1 ? s1 : s0);
  else if (lo > zHi) vErr = Math.atan2(lo - zHi, a0 < a1 ? s0 : s1);
  // Elipsa tolerancji: w poziomie dawny stożek (pocisk leci na wyprzedzenie), w pionie wąsko — cel to już cały pas.
  const kh = hErr / cone;
  const kv = vErr / coneV;
  return kh * kh + kv * kv < 1;
}

/**
 * Rakiety (lekkie Żądło — na myśliwce, ciężki Grom szturmowych — na okręty). Szansa na SEKUNDĘ, nie na klatkę.
 * Okno zasięgu z karty broni: od minRange (uzbrojenie) do ułamka zasięgu.
 */
function tryFireMissile(npc, target, dt) {
  if (!target || target.dead) return false;
  if (!(npc.mslAmmo > 0) || (npc.mslCD || 0) > 0) return false;
  const MASTER_WEAPONS = SW.MASTER_WEAPONS || {};
  const mslDef = MASTER_WEAPONS[npc.msl || 'missile_rack'];
  if (!mslDef || mslDef.category !== 'rocket') return false;
  // Lekka rakieta powietrze–powietrze (`lightMissile` — Żądło maszyn; dawniej Osa okrętów): okno salw jak dawniej.
  const isLightMsl = mslDef.lightMissile === true || mslDef.id === 'osa_micro_missile';
  const range = Number(mslDef.baseRange) || 3000;
  const tx = targetX(target);
  const ty = targetY(target);
  const dist = Math.hypot(tx - npc.x, ty - npc.y);
  const maxR = isLightMsl ? Math.min(2800, range * 0.7) : Math.min(3800, range * 0.62);
  const minR = isLightMsl ? 350 : 900;
  if (dist > maxR || dist < minR) return false;
  if (noseOff(npc, tx, ty) > (isLightMsl ? 0.85 : 0.45)) return false;
  const fireRate = isLightMsl ? 6.0 : 4.0;
  if (SW.random() >= fireRate * dt) return false;
  SW.spawnBulletAdapter?.(npc, target, mslDef, { type: 'rocket' });
  npc.mslAmmo--;
  npc.mslCD = isLightMsl ? (mslDef.cooldown || 1.0) : 2.2;
  return true;
}

// Wieżyczka samoobrony bombowca / torpedowca / kanonierki: najbliższy wrogi myśliwiec w zasięgu działka.
function tryDefensiveTurret(npc, dt) {
  if ((npc.gunCD || 0) > 0) return;
  const MASTER_WEAPONS = SW.MASTER_WEAPONS || {};
  const gunDef = MASTER_WEAPONS[npc.gun || 'fighter_cannon'];
  if (!gunDef) return;
  const threat = nearestEnemyFighter(npc, (gunDef.baseRange || 1200) * 0.9);
  if (threat) tryFireGun(npc, threat, dt, Math.PI + 1);
}

function nearestEnemyFighter(npc, range) {
  if (!SW.queryAIGrid) return null;
  const q = SW.queryAIGrid(npc.x, npc.y, range);
  const buf = q.buffer;
  const n = q.count;
  let best = null;
  let bestD = range * range;
  for (let i = 0; i < n; i++) {
    const o = buf[i];
    if (!o || o === npc || o.dead || !(o.fighter || o.type === 'fighter' || o.type === 'interceptor')) continue;
    if (SW.isEnemyUnit && !SW.isEnemyUnit(npc, o)) continue;
    if (isCloakHidden(o)) continue;
    const dx = o.x - npc.x;
    const dy = o.y - npc.y;
    let d = dx * dx + dy * dy;
    if (!FIGHTER_AI_TUNE.flat) { const dz = (Number(o.z) || 0) - (Number(npc.z) || 0); d += dz * dz; }   // 3D
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}

// Najgroźniejszy myśliwiec na naszym ogonie: w zasięgu swojego działka (+30%), za nami, nosem w nas.
function tailThreat(npc, range) {
  if (!SW.queryAIGrid) return null;
  if (!FIGHTER_AI_TUNE.flat) return tailThreat3D(npc, range);
  const q = SW.queryAIGrid(npc.x, npc.y, range);
  const buf = q.buffer;
  const n = q.count;
  const myHead = Math.atan2(npc.vy || 0, npc.vx || 0);
  let best = null;
  let bestD = range * range;
  for (let i = 0; i < n; i++) {
    const o = buf[i];
    if (!o || o === npc || o.dead || !(o.fighter || o.type === 'fighter' || o.type === 'interceptor')) continue;
    if (SW.isEnemyUnit && !SW.isEnemyUnit(npc, o)) continue;
    const dx = npc.x - o.x;
    const dy = npc.y - o.y;
    const d = dx * dx + dy * dy;
    if (d >= bestD) continue;
    // Za nami: kąt od naszego kursu do napastnika > 110°.
    const behind = Math.abs(wrapPi(Math.atan2(-dy, -dx) - myHead)) > 1.9;
    if (!behind) continue;
    // Nosem w nas (kurs napastnika ≤ 30° od linii do nas).
    const oHead = Number.isFinite(o.angle) ? o.angle : Math.atan2(o.vy || 0, o.vx || 0);
    if (Math.abs(wrapPi(Math.atan2(dy, dx) - oHead)) > 0.52) continue;
    bestD = d;
    best = o;
  }
  return best;
}

// To samo w 3D (myśliwce 3D, E3): za nami — kąt od wektora naszej prędkości do napastnika > 110°, nosem w nas — nos
// napastnika (kurs + pochylenie z vz) ≤ 30° od linii do nas; odległość w 3D.
const COS_BEHIND = Math.cos(1.9);
const COS_NOSE_ON = Math.cos(0.52);
function tailThreat3D(npc, range) {
  const q = SW.queryAIGrid(npc.x, npc.y, range);
  const buf = q.buffer;
  const n = q.count;
  const vx = Number(npc.vx) || 0;
  const vy = Number(npc.vy) || 0;
  const vz = Number(npc.vz) || 0;
  const vl = Math.sqrt(vx * vx + vy * vy + vz * vz);
  const mz = Number(npc.z) || 0;
  let best = null;
  let bestD = range * range;
  for (let i = 0; i < n; i++) {
    const o = buf[i];
    if (!o || o === npc || o.dead || !(o.fighter || o.type === 'fighter' || o.type === 'interceptor')) continue;
    if (SW.isEnemyUnit && !SW.isEnemyUnit(npc, o)) continue;
    const dx = npc.x - o.x;
    const dy = npc.y - o.y;
    const dz = mz - (Number(o.z) || 0);
    const d = dx * dx + dy * dy + dz * dz;
    if (d >= bestD || d < 1) continue;
    const dl = Math.sqrt(d);
    // Za nami: (o − my) · v < cos(110°) · |o − my| · |v| (bez prędkości — kurs nosa).
    if (vl > 1) {
      if (-(dx * vx + dy * vy + dz * vz) >= COS_BEHIND * dl * vl) continue;
    } else {
      const a = Number(npc.angle) || 0;
      if (-(dx * Math.cos(a) + dy * Math.sin(a)) >= COS_BEHIND * dl) continue;
    }
    // Nosem w nas: nos napastnika ku nam.
    const oa = Number.isFinite(o.angle) ? o.angle : Math.atan2(o.vy || 0, o.vx || 0);
    const ovx = Number(o.vx) || 0;
    const ovy = Number(o.vy) || 0;
    const ovh = Math.sqrt(ovx * ovx + ovy * ovy);
    const ovz = Number(o.vz) || 0;
    const ol = Math.sqrt(ovh * ovh + ovz * ovz) || 1;
    const ch = ovh / ol;
    if ((dx * Math.cos(oa) * ch + dy * Math.sin(oa) * ch + dz * (ovz / ol)) < COS_NOSE_ON * dl) continue;
    bestD = d;
    best = o;
  }
  return best;
}

// --- WYBÓR CELU -------------------------------------------------------------
function getEntityAssignedTarget(entity) {
  if (!entity || entity.dead) return null;
  if (entity.forceTarget && !entity.forceTarget.dead) return entity.forceTarget;
  if (entity.target && !entity.target.dead) return entity.target;
  // Gracz nie ma .target — jego "rozkaz" dla eskadry to cel zablokowany na HUD.
  if (entity === SW.ship && entity) {
    const locked = SW.getPlayerLockedTarget?.();
    if (locked && !locked.dead) return locked;
  }
  return null;
}

function getInheritedWingmanTarget(npc, rangeSq = Infinity) {
  let leader = null;
  if (npc.squad?.leader && npc.squad.leader !== npc && !npc.squad.leader.dead) {
    leader = npc.squad.leader;
  } else if (npc.supportData?.leader && npc.supportData.leader !== npc && !npc.supportData.leader.dead) {
    leader = npc.supportData.leader;
  }
  if (!leader) return null;

  const inherited = getEntityAssignedTarget(leader);
  if (!inherited) return null;
  if (SW.isEnemyUnit && !SW.isEnemyUnit(npc, inherited)) return null;
  // Bombowiec / torpedowiec / kanonierka nie biorą myśliwca z rozkazu lidera — ich robotą są okręty.
  if (STRIKE_CRAFT_DOCTRINES.has(fighterDoctrineOf(npc)) && SW.getUnitKind?.(inherited) === 'fighter') return null;

  const dx = targetX(inherited) - npc.x;
  const dy = targetY(inherited) - npc.y;
  if (dx * dx + dy * dy > rangeSq) return null;

  return inherited;
}

function pickScoredTarget(npc, searchRange) {
  if (SW.aiPickBestTarget) return SW.aiPickBestTarget(npc, searchRange);
  if (SW.aiPickTarget) {
    const t = SW.aiPickTarget(npc);
    if (t && distTo(npc, t) <= searchRange) return t;
  }
  return null;
}

// Zwraca cel po uwzględnieniu commitmentu i histerezy. Eksportowane, żeby dało
// się to przetestować bez pełnej pętli gry. Doktryny uderzeniowe (bombowiec,
// torpedowiec, kanonierka) widzą tylko okręty — scoreAiTarget daje myśliwcom -∞.
export function resolveFighterTarget(npc, current, searchRange, env) {
  const searchRangeSq = searchRange * searchRange;
  const inherited = getInheritedWingmanTarget(npc, searchRangeSq);
  const scored = pickScoredTarget(npc, searchRange);
  const strikeCraft = STRIKE_CRAFT_DOCTRINES.has(fighterDoctrineOf(npc));

  const isFighterTarget = (t) => !!t && SW.getUnitKind?.(t) === 'fighter';

  // SAMOOBRONA — twardy priorytet (nie dla bombowców i kanonierek: one się bronią wieżyczką, lecąc dalej).
  const defend = (!strikeCraft && scored && scored !== current && isFighterTarget(scored)
    && distTo(npc, scored) < env.dogfightEnter) ? scored : null;

  let best = defend;
  if (!best) {
    best = inherited || scored;
    // Rozkaz lidera to PREFERENCJA, nie dogmat.
    if (inherited && scored && scored !== inherited
      && SW.scoreAiTarget(npc, scored) > SW.scoreAiTarget(npc, inherited) + TARGET_SWITCH_MARGIN) {
      best = scored;
    }
  }

  // Przyjazny myśliwiec bez niczego w zasięgu szukania sięga dalej — ale
  // najwyżej na długość smyczy, żeby cel nie wypadł z niej w następnym ticku.
  if (!best && npc.friendly) {
    best = pickScoredTarget(npc, searchRange * TARGET_LEASH_MUL);
  }
  if (best && strikeCraft && isFighterTarget(best)) best = null;

  if (!best) return (current && strikeCraft && isFighterTarget(current)) ? null : current;
  if (best === current) {
    npc.targetCommitT = TARGET_COMMIT_TIME; // wciąż najlepszy — odnów zaangażowanie
    return current;
  }
  if (!current || current.dead) {
    npc.targetCommitT = TARGET_COMMIT_TIME;
    return best;
  }
  // Samoobrona przerywa commitment natychmiast.
  if (best === defend) {
    npc.targetCommitT = TARGET_COMMIT_TIME;
    return best;
  }
  if (SW.scoreAiTarget(npc, best) > SW.scoreAiTarget(npc, current) + TARGET_SWITCH_MARGIN) {
    npc.targetCommitT = TARGET_COMMIT_TIME;
    return best;
  }
  return current;
}

// --- ROZKAZ ESKADRY ----------------------------------------------------------
// Eskadry gracza: window.SQUAD.order ('escort' | 'attack' | 'return'), skrzydło wsparcia: SupportWing.order
// ('guard' | 'engage'), reszta (piraci, nosiciele NPC) — atak.
function squadOrderOf(npc) {
  if (npc.playerOwned && SW.SQUAD) {
    const o = SW.SQUAD.order;
    if (o === 'return') return 'return';
    if (o === 'attack') return 'attack';
    return 'escort';
  }
  if ((npc.isSupportWing || npc.supportData) && SW.SupportWing) {
    // NATARCIE narzucone stronie (scena „Wojna”: window.fleetStanceOverride) — myśliwce skrzydła atakują.
    if (SW.fleetStanceOverride?.('friendly')) return 'attack';
    return (SW.SupportWing.order === 'engage') ? 'attack' : 'escort';
  }
  return 'attack';
}

// Nosiciel maszyny (przezbrojenie, lądowanie): lider eskadry, który nie jest myśliwcem, nosiciel startu albo —
// dla skrzydła wsparcia — okręt, przy którym trzyma szyk (Atlas).
const isCraft = (u) => !!u && (u.fighter || u.type === 'fighter' || u.type === 'interceptor');
function carrierOf(npc) {
  const l = npc.squad?.leader;
  if (l && !l.dead && !l.destroyed && !isCraft(l)) return l;
  const c = npc.__carrierParent;
  if (c && !c.dead && !c.destroyed) return c;
  const s = npc.supportData?.leader;
  if (s && !s.dead && !s.destroyed && !isCraft(s)) return s;
  if (npc.playerOwned && SW.ship && !SW.ship.destroyed) return SW.ship;
  return null;
}

// --- WYSOKOŚĆ (myśliwce 3D, E3) ---------------------------------------------
// Takt mózgu: gałąź podaje wysokość docelową (wantAlt), commitAltitude dokłada prześwit kadłuba, sufit i daje zamiar.
let _altWant = NaN;
let _altClimb = Infinity;
let _altExempt = null;     // własny nosiciel przy starcie i lądowaniu — bez prześwitu i bez wypychania
let _altClear = NaN;       // prześwit tego taktu (NaN — hullClear; przelot nad okrętem — strafeClear)
// Wysokość odniesienia maszyny w tym takcie (nowa gra: nosiciel — SW.altRef; stara gra: 0 — płaszczyzna gry): poziom
// lądowania, startu i przezbrojenia, środek pasa kotła (dogAltMax), podejście od dołu (underAlt). Przelot (fighterBaseAlt)
// dokłada ją sam.
let _altRef = 0;
function wantAlt(z, climbMax = Infinity) {
  _altWant = z;
  _altClimb = climbMax;
}

function strHash(s) {
  let h = 0;
  if (typeof s !== 'string') return 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return h;
}

// Ziarno eskadry [0, 1): lider (eskadra NPC, nosiciel, Atlas), karta i numer eskadry — wszystkie maszyny eskadry
// lecą na jednej wysokości bazowej, różne eskadry — na różnych (tłum nie leci jedną taflą).
function squadSeedUnit(npc) {
  const L = npc.squad?.leader || npc.supportData?.leader || npc.__carrierParent || null;
  let h = (_npcIdNum(L?.id) * 374761393) ^ (strHash(npc.squadronId || npc.type) * 668265263)
    ^ (((npc.squadronIndex | 0) + 1) * 2246822519) ^ (((npc.supportData?.squadIndex | 0) + 1) * 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 10000) / 10000;
}

/** Wysokość przelotowa maszyny: pokrętło + rozrzut eskadry + drobny rozrzut maszyny [j.]. */
export function fighterBaseAlt(npc) {
  const T = FIGHTER_AI_TUNE;
  if (npc.__altSeedOn !== true) {
    npc.__altSq = squadSeedUnit(npc);
    npc.__altOwn = hashUnit(npc, 91);
    npc.__altSeedOn = true;
  }
  const alt = T.cruiseAlt + (npc.__altSq * 2 - 1) * T.squadAltSpread + (npc.__altOwn * 2 - 1) * T.craftAltJitter;
  // nowa gra: przelot względem wysokości odniesienia (nosiciel) — świat bez altRef (stara gra) bez zmian
  return SW.altRef ? alt + SW.altRef(npc) : alt;
}

// Geometria kadłuba (półosie, oś) raz na takt AI na kadłub — prześwit, przeszkoda, bramka ognia. Rekord w WeakMap
// (bez nowych pól na encjach okrętów); w testach bez zegara taktów — za każdym razem od nowa.
const _hullGeom = new WeakMap();
const _hullGeomOut = { r: 50, halfLen: 50, halfWid: 50, axis: 0 };
function hullGeomOf(t) {
  const tick = SW.__aiDecisionTickId;
  let rec = _hullGeom.get(t);
  if (!rec) {
    rec = { tick: NaN, r: 50, halfLen: 50, halfWid: 50, axis: 0, c: 1, s: 0 };
    _hullGeom.set(t, rec);
  }
  if (!(Number.isFinite(tick) && rec.tick === tick)) {
    const g = targetGeom(t);
    rec.r = g.r; rec.halfLen = g.halfLen; rec.halfWid = g.halfWid; rec.axis = g.axis;
    rec.c = Math.cos(g.axis); rec.s = Math.sin(g.axis);
    rec.tick = Number.isFinite(tick) ? tick : NaN;
  }
  const out = _hullGeomOut;
  out.r = rec.r; out.halfLen = rec.halfLen; out.halfWid = rec.halfWid; out.axis = rec.axis;
  out.c = rec.c; out.s = rec.s;
  return out;
}

/** Odległość punktu od prostokąta obrysu kadłuba (półosie w układzie kadłuba) [j.]; 0 — nad obrysem. */
function hullBoxDist(t, g, px, py) {
  const dx = px - targetX(t);
  const dy = py - targetY(t);
  let lx = dx * g.c + dy * g.s;
  let ly = -dx * g.s + dy * g.c;
  if (lx < 0) lx = -lx;
  if (ly < 0) ly = -ly;
  const ex = lx > g.halfLen ? lx - g.halfLen : 0;
  const ey = ly > g.halfWid ? ly - g.halfWid : 0;
  return Math.sqrt(ex * ex + ey * ey);
}

const isHullCandidate = (o) => !!o && !o.dead && !o.destroyed && !isCraft(o) && !o.isWreck
  && (o.isCapitalShip || o.beamHull || (o === SW.ship));

// Najbliższa przeszkoda-kadłub (okręt, gracz) — do pilota liczbami (awaryjne wypchnięcie) i do prześwitu mózgu.
const _ob = { on: false, d: Infinity, zBot: 0, zTop: 0 };
function considerHull(npc, o, exempt) {
  if (o === exempt || !isHullCandidate(o)) return;
  const g = hullGeomOf(o);
  const dx = targetX(o) - npc.x;
  const dy = targetY(o) - npc.y;
  const reach = g.halfLen + g.halfWid + _ob.d;
  if (dx * dx + dy * dy > reach * reach) return;
  const d = hullBoxDist(o, g, npc.x, npc.y);
  if (d >= _ob.d) return;
  const band = hullBandOf(o._realEntity || o);
  _ob.on = true;
  _ob.d = d;
  _ob.zBot = band.zBot;
  _ob.zTop = band.zTop;
  setFighterHullObstacle(npc, targetX(o), targetY(o), targetVx(o), targetVy(o), g.axis, g.halfLen, g.halfWid, band.zBot, band.zTop);
}

function updateHullObstacle(npc, exempt) {
  _ob.on = false;
  _ob.d = Infinity;
  const w = SW;
  const sp = Math.sqrt((npc.vx || 0) * (npc.vx || 0) + (npc.vy || 0) * (npc.vy || 0));
  // Zasięg szukania: największy kadłub (~1,5 km pół-długości) + droga w czasie wyprzedzenia prześwitu.
  const R = 1500 + sp * (FIGHTER_AI_TUNE.hullLead + 0.6) + FIGHTER_AI_TUNE.hullMargin;
  _ob.d = R;
  if (w && w.ship && !w.ship.destroyed) considerHull(npc, w.ship, exempt);
  if (npc.target) considerHull(npc, npc.target, exempt);
  if (w && w.queryAIGrid) {
    const q = w.queryAIGrid(npc.x, npc.y, R);
    const buf = q.buffer;
    for (let i = 0, n = q.count; i < n; i++) {
      const o = buf[i];
      if (!o || o === npc || o.fighter) continue;
      considerHull(npc, o, exempt);
    }
  } else if (w && Array.isArray(w.npcs)) {
    const list = w.npcs;
    for (let i = 0; i < list.length; i++) { const o = list[i]; if (o && o !== npc && !o.fighter) considerHull(npc, o, exempt); }
  }
  if (!_ob.on) clearFighterHullObstacle(npc);
}

// PRZEŚWIT: maszyna, która leci nad obrysem albo do niego dolatuje (zdąży wyjść z pasa przy climbRate z zapasem),
// zostaje po swojej stronie pasa — nad zTop + hullClear albo pod zBot − hullClear; przejście przez płaszczyznę
// tylko z dala od kadłuba.
function applyHullClearance(npc, want, spec) {
  if (!_ob.on) return want;
  const T = FIGHTER_AI_TUNE;
  const z = Number(npc.z) || 0;
  const clr = Number.isFinite(_altClear) ? _altClear : T.hullClear;
  const top = _ob.zTop + clr;
  const bot = _ob.zBot - clr;
  const above = z >= (_ob.zBot + _ob.zTop) * 0.5;
  const span = top - bot;
  let need = above ? Math.max(top - z, top - want) : Math.max(z - bot, want - bot);
  if (!(need > 0)) return want;
  if (need > span) need = span;
  const sp = Math.sqrt((npc.vx || 0) * (npc.vx || 0) + (npc.vy || 0) * (npc.vy || 0));
  const lead = sp * (need / Math.max(50, spec.climbRate) + T.hullLead) + T.hullMargin;
  if (_ob.d >= lead) return want;
  return above ? (want < top ? top : want) : (want > bot ? bot : want);
}

function commitAltitude(npc, dt, spec) {
  const T = FIGHTER_AI_TUNE;
  let want = Number.isFinite(_altWant) ? _altWant : fighterBaseAlt(npc);
  let climb = _altClimb;
  let exempt = _altExempt;
  // START Z HANGARU: w płaszczyźnie, dopóki maszyna nie wyjdzie poza obrys nosiciela (nosiciel bez prześwitu).
  const lf = npc.__launchFrom;
  if (lf) {
    npc.__launchT = (npc.__launchT || 0) + dt;
    if (lf.dead || lf.destroyed || npc.__launchT > T.launchHoldMax
      || hullBoxDist(lf, hullGeomOf(lf), npc.x, npc.y) > T.launchClear) {
      npc.__launchFrom = null;
    } else {
      want = _altRef;
      climb = Infinity;
      exempt = lf;
    }
  }
  updateHullObstacle(npc, exempt);
  want = applyHullClearance(npc, want, spec);
  const ceil = FIGHTER_FLIGHT_TUNE.altCeil - T.altMargin;
  if (want > ceil) want = ceil;
  else if (want < -ceil) want = -ceil;
  setFighterAltitude(npc, want, climb);
}

/**
 * Wysokość dla ścieżek spoza mózgu (szyk skrzydła wsparcia — supportGuardBehavior w index.html): przelotowa
 * + przesunięcie szyku `offZ`, z prześwitem kadłuba. Przy wyłączniku — jak mózg (zejście do płaszczyzny).
 */
export function holdFighterAltitude(npc, offZ = 0, dt = 0.05) {
  if (FIGHTER_AI_TUNE.flat) {
    if (npc.__flWz !== undefined && npc.__flWz !== 0) setFighterAltitude(npc, 0);
    clearFighterHullObstacle(npc);
    return;
  }
  _altRef = SW.altRef ? SW.altRef(npc) : 0;
  _altWant = fighterBaseAlt(npc) + (Number(offZ) || 0);
  _altClimb = Infinity;
  _altExempt = null;
  _altClear = NaN;
  commitAltitude(npc, dt, fighterFlightSpec(npc));
}

// --- PILOTOWANIE PRZEZ GRACZA (reguła `mysliwce`, „Pilotowanie przez gracza”) ------------------------------
/**
 * Takt maszyny za sterami gracza ZAMIAST mózgu: kursem, wysokością i ogniem rządzi gracz (src/game/fighterPilot.js),
 * tu zostaje tylko to, czego pilot potrzebuje od mózgu — najbliższa przeszkoda-kadłub do awaryjnego wypchnięcia.
 * Nosiciel jest zwolniony, dopóki maszyna po starcie z hangaru nie wyjdzie poza jego obrys (jak w commitAltitude).
 * Zwraca true, gdy maszyna jest jeszcze w obrysie nosiciela po starcie.
 */
export function runPilotedFighterTick(npc, dt) {
  if (FIGHTER_AI_TUNE.flat) {
    clearFighterHullObstacle(npc);
    return false;
  }
  const T = FIGHTER_AI_TUNE;
  let exempt = null;
  const lf = npc.__launchFrom;
  if (lf) {
    npc.__launchT = (npc.__launchT || 0) + dt;
    if (lf.dead || lf.destroyed || npc.__launchT > T.launchHoldMax
      || hullBoxDist(lf, hullGeomOf(lf), npc.x, npc.y) > T.launchClear) {
      npc.__launchFrom = null;
    } else {
      exempt = lf;
    }
  }
  updateHullObstacle(npc, exempt);
  return exempt !== null;
}

/**
 * Bramka ognia działka dla maszyny gracza — ta sama co mózgu (`tryFireGun`): nos na celu w 3D (okręt: pas kadłuba
 * i obrys, myśliwiec: kula w stożku `cone`), cel w zasięgu `gunRange`. Płasko — dawna bramka 2D. Bez alokacji.
 */
export function fighterNoseOnTarget(npc, target, gunRange, cone = GUN_CONE) {
  if (!target || target.dead) return false;
  const tx = targetX(target);
  const ty = targetY(target);
  const dx = tx - npc.x;
  const dy = ty - npc.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  let hHalf = 0;
  let range = gunRange;
  if (!isCraft(target)) {
    const g = hullGeomOf(target);
    hHalf = Math.atan2(g.halfWid + g.halfLen * 0.35, Math.max(dist, 1));
    range += g.r * 0.5;
  }
  if (FIGHTER_AI_TUNE.flat || !FIGHTER_AI_TUNE.fireGate) {
    return dist < range && noseOff(npc, tx, ty) < cone + hHalf;
  }
  return noseOnTarget3D(npc, target, tx, ty, dist, cone, hHalf, range);
}

// --- GŁÓWNY MÓZG ------------------------------------------------------------
export function runAdvancedFighterAI(npc, dt) {
  if (FIGHTER_AI_TUNE.flat) {
    // WYŁĄCZNIK: jak przed E3 przy pokrętle 0 — zejście do płaszczyzny po wyłączeniu w biegu, bez przeszkody.
    if (npc.__flWz !== undefined && npc.__flWz !== 0) setFighterAltitude(npc, 0);
    clearFighterHullObstacle(npc);
    runFighterBrain(npc, dt);
    return;
  }
  _altWant = NaN;
  _altClimb = Infinity;
  _altExempt = null;
  _altClear = NaN;
  _altRef = SW.altRef ? SW.altRef(npc) : 0;
  runFighterBrain(npc, dt);
  commitAltitude(npc, dt, fighterFlightSpec(npc));
}

function runFighterBrain(npc, dt) {
  const order = squadOrderOf(npc);
  const doctrine = fighterDoctrineOf(npc);
  const strikeCraft = STRIKE_CRAFT_DOCTRINES.has(doctrine);
  const SEARCH_RANGE = (order === 'attack' || npc.isPirate) ? FIGHTER_LONG_SEARCH_RANGE : FIGHTER_GUARD_SEARCH_RANGE;
  const env = fighterEnvelope(npc);
  const spec = fighterFlightSpec(npc);

  npc.__aiClock = (npc.__aiClock || 0) + dt;
  // Działko schodzi poniżej zera najwyżej o jeden tick — patrz nextGunCooldown.
  npc.gunCD = Math.max(-dt, (npc.gunCD || 0) - dt);
  npc.mslCD = Math.max(0, (npc.mslCD || 0) - dt);
  npc.__bombCd = Math.max(0, (npc.__bombCd || 0) - dt);
  npc.__defCd = Math.max(0, (npc.__defCd || 0) - dt);
  npc.targetCommitT = Math.max(0, (npc.targetCommitT || 0) - dt);
  npc.subT = (npc.subT || 0) + dt;

  // ROZKAZ POWRÓT (eskadry gracza): lądowanie w hangarze, cel nieistotny.
  if (order === 'return') {
    runReturnToBay(npc, dt, spec);
    return;
  }

  // PRZEZBROJENIE: bombowiec / torpedowiec bez amunicji wraca do nosiciela.
  if ((doctrine === 'bomber' || doctrine === 'torpedo') && !(npc.mslAmmo > 0)) {
    runRearm(npc, dt, spec);
    return;
  }
  if (npc.state === 'rearm') npc.state = 'guard';

  npc.retargetTimer = (npc.retargetTimer || 0) - dt;
  let target = (npc.forceTarget && !npc.forceTarget.dead) ? npc.forceTarget : npc.target;
  if (target && target.dead) target = null;
  if (target && strikeCraft && target !== npc.forceTarget && SW.getUnitKind?.(target) === 'fighter') {
    target = null;
    npc.target = null;
  }

  // Smycz: cel, który wyrwał się daleko poza zasięg szukania, przestaje nas
  // obowiązywać (forceTarget = rozkaz RTS, ten trzymamy bez względu na dystans).
  if (target && target !== npc.forceTarget && distTo(npc, target) > SEARCH_RANGE * TARGET_LEASH_MUL) {
    target = null;
    npc.target = null;
    npc.targetCommitT = 0;
  }
  // ESKORTA eskadr gracza: nie odlatuj daleko od Atlasa.
  if (target && target !== npc.forceTarget && order === 'escort' && npc.playerOwned && SW.ship?.pos) {
    const dx = targetX(target) - SW.ship.pos.x;
    const dy = targetY(target) - SW.ship.pos.y;
    if (dx * dx + dy * dy > ESCORT_LEASH_FROM_SHIP * ESCORT_LEASH_FROM_SHIP) {
      target = null;
      npc.target = null;
      npc.targetCommitT = 0;
    }
  }

  const pinnedByOrder = !!(npc.forceTarget && !npc.forceTarget.dead);
  if (npc.retargetTimer <= 0) {
    npc.retargetTimer = FIGHTER_RETARGET_MIN + SW.random() * FIGHTER_RETARGET_SPREAD;
    // Skan robimy tylko wtedy, gdy w ogóle wolno nam zmienić cel — commitment
    // oszczędza też O(n) przebieg po npcs[] w aiPickBestTarget.
    if (!pinnedByOrder && (!target || npc.targetCommitT <= 0)) {
      const next = resolveFighterTarget(npc, target, SEARCH_RANGE, env);
      if (next) {
        target = next;
        npc.target = next;
      } else if (!next && target && strikeCraft && SW.getUnitKind?.(target) === 'fighter') {
        target = null;
        npc.target = null;
      }
    }
  }

  const isSquadWingman = (npc.squad && npc.squad.leader && !npc.squad.leader.dead && npc.squad.leader !== npc);
  if (!target && !npc.friendly && !npc.guardStation && !isSquadWingman && !isCloakHidden(SW.ship)) {
    target = SW.ship;
    npc.target = target;
  }

  let tx = 0;
  let ty = 0;
  let distToTarget = Infinity;
  let targetKind = 'unknown';

  if (target) {
    tx = targetX(target);
    ty = targetY(target);
    distToTarget = distTo(npc, target);
    targetKind = SW.getUnitKind?.(target) || 'unknown';
  }

  // --- WYBÓR STANU ---
  if (target) {
    const prev = npc.state;
    if (targetKind === 'fighter' && !strikeCraft) {
      if (prev === 'dogfight3D') {
        if (distToTarget > env.dogfightExit) npc.state = 'engage_formation';
      } else if (distToTarget < env.dogfightEnter) {
        enterState(npc, 'dogfight3D', 'pursuit');
        npc.dogfightTime = 0;
      } else {
        npc.state = 'engage_formation';
      }
    } else {
      const g = targetGeom(target);
      if (doctrine === 'bomber') {
        if (prev === 'bomb_run') { if (distToTarget > g.r + env.strafeExit + 2500) npc.state = 'engage_formation'; }
        else if (distToTarget < g.r + env.ipDist + 3500) enterState(npc, 'bomb_run', 'setup');
        else npc.state = 'engage_formation';
      } else if (doctrine === 'torpedo') {
        const launch = torpedoLaunchRange(npc);
        if (prev === 'torp_run') { if (distToTarget > g.r + launch + 6000) npc.state = 'engage_formation'; }
        else if (distToTarget < g.r + launch + 3500) enterState(npc, 'torp_run', 'setup');
        else npc.state = 'engage_formation';
      } else if (doctrine === 'gunship') {
        if (prev === 'orbit') { if (distToTarget > g.r + env.gunRange + 5000) npc.state = 'engage_formation'; }
        else if (distToTarget < g.r + env.gunRange + 2500) enterState(npc, 'orbit', 'in');
        else npc.state = 'engage_formation';
      } else {
        if (prev === 'strafe') { if (distToTarget > g.r + env.strafeExit) npc.state = 'engage_formation'; }
        else if (distToTarget < g.r + env.strafeEnter) enterState(npc, 'strafe', 'in');
        else npc.state = 'engage_formation';
      }
    }
    if (npc.state !== 'dogfight3D') npc.dogfightTime = 0;
    else npc.dogfightTime = (npc.dogfightTime || 0) + dt;
  } else {
    npc.state = 'guard';
    npc.dogfightTime = 0;
  }

  // Wieżyczka samoobrony: maszyny uderzeniowe bronią się w każdym stanie.
  if (strikeCraft && doctrine !== 'gunship') tryDefensiveTurret(npc, dt);

  // === DOLOT ===
  if (npc.state === 'engage_formation' && target) {
    // Pościg z wyprzedzeniem (myśliwce) albo prosty dolot (maszyny uderzeniowe — oszczędzają energię na nalot).
    const aim = SW.getLeadAim(npc, target, env.gunSpeed, _leadScratch);
    flyTo(npc, aim.x, aim.y, spec.maxSpeed, Infinity, NaN, true);
    // Dolot do myśliwca z góry (przewaga wysokości), do okrętu — na wysokości przelotowej.
    if (targetKind === 'fighter') wantAlt(dogAlt((Number(target.z) || 0) + FIGHTER_AI_TUNE.climbAdv));
    if (!strikeCraft && distToTarget < env.gunRange * 1.1) tryFireGun(npc, target, dt);
    if (!strikeCraft) tryFireMissile(npc, target, dt);
    return;
  }

  if (npc.state === 'dogfight3D' && target) {
    runDogfight(npc, target, tx, ty, distToTarget, env, spec, dt);
    return;
  }
  if (npc.state === 'strafe' && target) {
    runStrafe(npc, target, tx, ty, distToTarget, env, spec, dt, doctrine);
    return;
  }
  if (npc.state === 'bomb_run' && target) {
    runBombRun(npc, target, tx, ty, distToTarget, env, spec, dt);
    return;
  }
  if (npc.state === 'torp_run' && target) {
    runTorpedoRun(npc, target, tx, ty, distToTarget, env, spec, dt);
    return;
  }
  if (npc.state === 'orbit' && target) {
    runOrbit(npc, target, tx, ty, distToTarget, env, spec, dt);
    return;
  }

  runGuard(npc, dt, spec);
}

function enterState(npc, state, sub) {
  if (npc.state === state) return;
  npc.state = state;
  npc.sub = sub;
  npc.subT = 0;
  npc.__runInit = false;
}

// === KOCIOŁ: myśliwiec na myśliwca ========================================
// Pościg z wyprzedzeniem i kontrolą zbliżania (nie przestrzelić celu), mijanka czołowa z przesunięciem w bok,
// przestrzelenie → pościg z opóźnieniem i dobieg, obrona przed myśliwcem na ogonie (ostry skręt w napastnika
// z unikami). Pilot ogranicza skręt przeciążeniem, więc walka wychodzi w łukach, a nie w zygzakach.
function runDogfight(npc, target, tx, ty, dist, env, spec, dt) {
  if (npc.sub !== 'defend' && npc.sub !== 'merge' && npc.sub !== 'overshoot') npc.sub = 'pursuit';
  const vx = npc.vx || 0;
  const vy = npc.vy || 0;
  const sp = Math.hypot(vx, vy);
  const myHead = sp > 50 ? Math.atan2(vy, vx) : (npc.angle || 0);
  const losAng = Math.atan2(ty - npc.y, tx - npc.x);
  const ata = Math.abs(wrapPi(losAng - myHead));               // cel od naszego nosa
  const tvx = targetVx(target);
  const tvy = targetVy(target);
  const tsp = Math.hypot(tvx, tvy);
  const tHead = tsp > 50 ? Math.atan2(tvy, tvx) : (Number(target.angle) || 0);
  const aspect = Math.abs(wrapPi(tHead - losAng));             // 0 — cel ucieka od nas (siedzimy mu na ogonie)
  const relVx = tvx - vx;
  const relVy = tvy - vy;
  const flat = FIGHTER_AI_TUNE.flat;
  const T = FIGHTER_AI_TUNE;
  let closing = -((tx - npc.x) * relVx + (ty - npc.y) * relVy) / Math.max(1, dist);
  const mz = Number(npc.z) || 0;
  const tz = Number(target.z) || 0;
  const tvz = Number(target.vz) || 0;
  if (!flat) {
    // Myśliwce 3D: zbliżanie w 3D (dist — odległość 3D).
    closing = -((tx - npc.x) * relVx + (ty - npc.y) * relVy + (tz - mz) * (tvz - (Number(npc.vz) || 0))) / Math.max(1, dist);
  }

  // Obrona: ktoś siedzi nam na ogonie.
  if (npc.sub !== 'defend' && npc.__defCd <= 0) {
    const threat = tailThreat(npc, env.gunRange * 1.3);
    if (threat) {
      npc.sub = 'defend';
      npc.subT = 0;
      npc.__threat = threat;
      // Skręt w stronę napastnika (zabiera mu kąt wyprzedzenia).
      const cross = vx * (threat.y - npc.y) - vy * (threat.x - npc.x);
      npc.__defSide = cross >= 0 ? 1 : -1;
      npc.__jinkAt = 0.5 + hashUnit(npc, 11) * 0.5;
      if (!flat) {
        // Unik w pionie: wznoszenie albo nurkowanie (strona z id), od napastnika — gdy jest nad nami, w dół; jeden
        // kierunek na cały unik (zmiana strony co 0,5–1 s tylko w poziomie — bez huśtawki w pionie).
        const up = (Number(threat.z) || 0) > mz + 40 ? -1 : ((Number(threat.z) || 0) < mz - 40 ? 1 : (hashUnit(npc, 13) < 0.5 ? 1 : -1));
        npc.__defZ = jinkAltitude(mz, up);
      }
    }
  }

  if (npc.sub === 'defend') {
    const threat = npc.__threat;
    const stillThreat = threat && !threat.dead && (flat
      ? Math.hypot(threat.x - npc.x, threat.y - npc.y) < env.gunRange * 1.5
      : distTo(npc, threat) < env.gunRange * 1.5);
    if (npc.subT >= npc.__jinkAt) {
      // Unik: zmiana strony skrętu co 0,5–1 s (napastnik musi przestawiać wyprzedzenie).
      npc.__defSide = -npc.__defSide;
      npc.__jinkAt = npc.subT + 0.55 + hashUnit(npc, Math.floor(npc.subT * 10)) * 0.5;
    }
    if (!flat && Number.isFinite(npc.__defZ)) wantAlt(npc.__defZ);
    const breakAng = myHead + npc.__defSide * (Math.PI * 0.55);
    flyHeading(npc, breakAng, Math.max(spec.cornerSpeed, sp * 0.85), Infinity, NaN, true);
    tryFireGun(npc, target, dt);
    if (!stillThreat || npc.subT > env.defendT) {
      npc.sub = 'pursuit';
      npc.subT = 0;
      npc.__defCd = 2.5;
      npc.__threat = null;
    }
    return;
  }

  // Mijanka czołowa: oba nosy na siebie — strzelaj i miń bokiem (bez taranu), potem pościg zawróci.
  if (npc.sub !== 'merge' && npc.sub !== 'overshoot' && aspect > 2.4 && ata < 0.55 && dist < env.gunRange * 2.2) {
    npc.sub = 'merge';
    npc.subT = 0;
    npc.__mergeSide = hashUnit(npc, 3) < 0.5 ? 1 : -1;
  }
  if (npc.sub === 'merge') {
    // 3D: mijanka z przesunięciem także w pionie (strona z id).
    if (!flat) wantAlt(dogAlt(tz + (hashUnit(npc, 5) < 0.5 ? 1 : -1) * T.mergeZ));
    const px = -Math.sin(losAng) * npc.__mergeSide;
    const py = Math.cos(losAng) * npc.__mergeSide;
    const off = Math.max(120, (npc.radius || 12) * 8);
    flyTo(npc, tx + px * off, ty + py * off, spec.maxSpeed, Infinity, losAng, false);
    tryFireGun(npc, target, dt);
    tryFireMissile(npc, target, dt);
    if (closing < 0 || dist < off * 1.2 || npc.subT > env.mergeT * 2) { npc.sub = 'pursuit'; npc.subT = 0; }
    return;
  }

  // Przestrzelenie: za blisko i za szybko, cel ucieka z nosa — pościg z opóźnieniem (celujemy za cel) i dobieg.
  if (npc.sub === 'pursuit' && dist < env.gunRange * 0.35 && closing > 400 && ata > 0.8) {
    npc.sub = 'overshoot';
    npc.subT = 0;
  }
  if (npc.sub === 'overshoot') {
    // 3D: przestrzelenie — wznoszenie nad cel (zamiana prędkości na wysokość, ciaśniejszy nawrót).
    if (!flat) wantAlt(dogAlt(tz + T.yoyoZ));
    const lag = 0.7;
    flyTo(npc, tx - tvx * lag, ty - tvy * lag, Math.max(spec.cornerSpeed * 1.1, sp), Infinity, NaN, true);
    tryFireGun(npc, target, dt);
    if (npc.subT > env.overshootT) { npc.sub = 'pursuit'; npc.subT = 0; }
    return;
  }

  // Pościg: z daleka czysty / z wyprzedzeniem na pełnej prędkości, z bliska kontrola zbliżania (celujemy
  // w punkt wyprzedzenia działka, prędkość = prędkość celu + mały zapas) — lufy zostają na celu.
  npc.sub = 'pursuit';
  const aim = SW.getLeadAim(npc, target, env.gunSpeed, _leadScratch);
  let speed = spec.maxSpeed;
  if (dist < env.gunRange * 1.4) {
    const along = (tvx * (tx - npc.x) + tvy * (ty - npc.y)) / Math.max(1, dist);   // ucieczka celu wzdłuż linii
    const wantClose = clamp((dist - env.gunRange * 0.45) * 1.2, -300, 700);
    speed = clamp(along + wantClose, spec.cornerSpeed * 0.75, spec.maxSpeed);
    // Cel z boku (duży kąt) — zwolnij do prędkości narożnej, żeby ciaśniej zakręcić.
    if (ata > 0.9) speed = Math.min(speed, spec.cornerSpeed * 1.05);
  }
  if (!flat) {
    // Pościg z prowadzeniem w pionie: wysokość celu + vz celu × czas lotu pocisku; tempo wznoszenia proporcjonalne
    // do nachylenia linii celowania (nos — pochylenie z vz — idzie za celem, nie skacze do climbRate).
    const dh = Math.max(150, len2(tx - npc.x, ty - npc.y));
    const tLead = Math.min(0.8, dist / Math.max(400, env.gunSpeed));
    const zLead = dogAlt(tz + tvz * tLead);
    const dzL = zLead - mz;
    wantAlt(zLead, Math.max(120, Math.max(sp, speed) * (dzL < 0 ? -dzL : dzL) / dh + (tvz < 0 ? -tvz : tvz)));
  }
  flyTo(npc, aim.x, aim.y, speed, Infinity, Math.atan2(aim.y - npc.y, aim.x - npc.x), true);
  tryFireGun(npc, target, dt);
  tryFireMissile(npc, target, dt);
}

// Wysokość uniku w kotle: o defendJinkZ w stronę `dir`, a przy suficie — w drugą.
function dogAlt(z) {
  const m = FIGHTER_AI_TUNE.dogAltMax;
  const hi = _altRef + m, lo = _altRef - m;
  return z > hi ? hi : (z < lo ? lo : z);
}
function jinkAltitude(z, dir) {
  const T = FIGHTER_AI_TUNE;
  const lim = T.dogAltMax;
  let w = z + dir * T.defendJinkZ;
  if (w > _altRef + lim || w < _altRef - lim) w = z - dir * T.defendJinkZ;
  return w;
}

// Przelot nad okrętem w 3D: co które podejście od DOŁU (numer przelotu + ziarno maszyny).
function strafeBelow(npc, pass) {
  const k = FIGHTER_AI_TUNE.belowEvery | 0;
  if (k <= 0) return false;
  return ((pass + Math.floor(hashUnit(npc, 53) * k)) % k) === 0;
}
// Wysokość podejścia przelotu: nurkowanie zaczyna się mniej więcej na zasięgu działka (ścieżka pod kątem diveDeg na
// pancerz w punkcie celowania), więc podejście jest o zasięg × tg(diveDeg) nad zTop (nie niżej niż przelotowa i
// prześwit + diveMinDrop); od dołu — lustrzanie pod zBot (nie płycej niż underAlt). W granicy sufitu.
function strafeApproachAlt(npc, band, below, env) {
  const T = FIGHTER_AI_TUNE;
  const lim = FIGHTER_FLIGHT_TUNE.altCeil - T.altMargin;
  // E4: nurkowanie zaczyna się diveLead × zasięgu działka przed punktem celowania — w zasięgu nos jest już w dół na pasie
  // (bramka ognia 3D), nie dopiero w trakcie przejścia z lotu poziomego.
  const glide = env.gunRange * T.diveLead * Math.tan(T.diveDeg * Math.PI / 180);
  let z;
  if (below) z = Math.min(_altRef - T.underAlt, band.zBot - T.hullClear - T.diveMinDrop, band.zBot - glide);
  else z = Math.max(fighterBaseAlt(npc), band.zTop + T.hullClear + T.diveMinDrop, band.zTop + glide);
  return z > lim ? lim : (z < -lim ? -lim : z);
}

// === PRZELOT NAD OKRĘTEM (myśliwiec, przechwytujący, szturmowy) ===========
// Cykl: podejście z ogniem na punkt kadłuba (każda maszyna w inną część kadłuba) → minięcie → DOBIEG prosto
// za cel (bez zawracania nad kadłubem) → szeroki nawrót obok celu → kolejne podejście, z innej strony.
// Dawny „nalot” zawracał, gdy maszyna zbliżyła się do punktu po drugiej stronie celu — w praktyce co 1,3 s.
function runStrafe(npc, target, tx, ty, dist, env, spec, dt, doctrine) {
  const g = targetGeom(target);
  if (!npc.__runInit || npc.__strTarget !== target) {
    npc.__runInit = true;
    npc.__strTarget = target;
    npc.sub = 'in';
    npc.subT = 0;
    npc.__strPass = (npc.__strPass || 0) + 1;
    // Każda maszyna celuje w inny punkt kadłuba (wzdłuż osi) — rój rozkłada się po długości okrętu.
    npc.__strOff = hashUnit(npc, 17 + npc.__strPass) * 2 - 1;
    // 3D: to podejście od dołu (pod pasem kadłuba, ogień w górę)?
    npc.__strBelow = !FIGHTER_AI_TUNE.flat && strafeBelow(npc, npc.__strPass);
  }
  const vx = npc.vx || 0;
  const vy = npc.vy || 0;
  const sp = Math.hypot(vx, vy);
  const myHead = sp > 50 ? Math.atan2(vy, vx) : (npc.angle || 0);
  const flat = FIGHTER_AI_TUNE.flat;
  const band = flat ? null : hullBandOf(target._realEntity || target);

  if (npc.sub === 'in') {
    const lead = SW.getLeadAim(npc, target, env.gunSpeed + sp * 0.5, _leadScratch);
    const ax = Math.cos(g.axis);
    const ay = Math.sin(g.axis);
    const off = g.halfLen * 0.6 * npc.__strOff;
    const aimX = lead.x + ax * off;
    const aimY = lead.y + ay * off;
    const aimAng = Math.atan2(aimY - npc.y, aimX - npc.x);
    flyTo(npc, aimX, aimY, spec.maxSpeed * (flat ? FIGHTER_AI_TUNE.strafeSpeed : FIGHTER_AI_TUNE.strafeSpeed3D), Infinity, aimAng, true);
    if (!flat) {
      // NURKOWANIE: ścieżka schodzenia pod kątem diveDeg na punkt celowania na kadłubie — wyrównanie tuż nad pasem
      // (zTop + prześwit) nad tym punktem; nos w dół, promień nosa trafia w pancerz; od dołu — lustrzanie (wznoszenie
      // pod pas, ogień w górę).
      const T = FIGHTER_AI_TUNE;
      const dEdge = Math.max(0, len2(aimX - npc.x, aimY - npc.y) - sp * 0.1);
      const tanD = Math.tan(T.diveDeg * Math.PI / 180);
      const app = strafeApproachAlt(npc, band, npc.__strBelow, env);
      // Ścieżka celuje w pancerz (zTop / zBot) w punkcie celowania; wyrównanie na prześwicie tuż przed nim.
      _altClear = T.strafeClear;
      if (npc.__strBelow) {
        const pull = band.zBot - T.strafeClear;
        wantAlt(Math.max(app, Math.min(pull, band.zBot - dEdge * tanD)));
      } else {
        const pull = band.zTop + T.strafeClear;
        wantAlt(Math.min(app, Math.max(pull, band.zTop + dEdge * tanD)));
      }
    }
    // Stożek ognia na okręt: nos na KADŁUBIE wystarcza (pocisk i tak leci na wyprzedzenie środka celu).
    tryFireGun(npc, target, dt, GUN_CONE, g.r * 0.5, Math.atan2(g.halfWid + g.halfLen * 0.35, Math.max(dist, 1)));
    if (doctrine === 'strike' || doctrine === 'fighter') tryFireMissile(npc, target, dt);
    // Minięcie: blisko kadłuba albo cel już za nami.
    const relVx = targetVx(target) - vx;
    const relVy = targetVy(target) - vy;
    const closing = -((tx - npc.x) * relVx + (ty - npc.y) * relVy) / Math.max(1, dist);
    // Przelot nad kadłubem do ~1/3 jego promienia (ogień do końca), potem dobieg.
    if (dist < g.r * 0.35 + 150 || (dist < g.r + env.gunRange && closing < 0) || npc.subT > 12) {
      npc.sub = 'out';
      npc.subT = 0;
      // Dobieg z lekkim odbiciem w bok (strona z id — rój rozchodzi się na boki, nie w jeden punkt).
      npc.__outAng = myHead + (hashUnit(npc, 29 + npc.__strPass) < 0.5 ? 1 : -1) * 0.18;
    }
    return;
  }

  if (npc.sub === 'out') {
    // 3D: wyjście za celem na wysokość następnego podejścia (górą; przed podejściem od dołu — pod pasem;
    // przez płaszczyznę dopiero z dala od kadłuba — prześwit w commitAltitude).
    if (!flat) wantAlt(strafeApproachAlt(npc, band, strafeBelow(npc, (npc.__strPass || 0) + 1), env));
    flyHeading(npc, npc.__outAng, spec.maxSpeed, Infinity, NaN, true);
    if ((dist > g.r + env.extend && npc.subT > 0.8) || npc.subT > 6) {
      npc.sub = 'turn';
      npc.subT = 0;
      // Nawrót w stronę, w którą bliżej do celu.
      const cross = vx * (ty - npc.y) - vy * (tx - npc.x);
      npc.__turnSide = cross >= 0 ? 1 : -1;
    }
    return;
  }

  // 'turn': lot na punkt OBOK celu po stronie nawrotu — szeroki łuk i kolejne podejście pod innym kątem.
  const losX = (tx - npc.x) / Math.max(1, dist);
  const losY = (ty - npc.y) / Math.max(1, dist);
  const px = -losY * npc.__turnSide;
  const py = losX * npc.__turnSide;
  const off = g.r + env.cornerR * 0.9;
  const speed = Math.min(spec.maxSpeed, spec.cornerSpeed * 1.15);
  if (!flat) wantAlt(strafeApproachAlt(npc, band, strafeBelow(npc, (npc.__strPass || 0) + 1), env));
  flyTo(npc, tx + px * off, ty + py * off, speed, Infinity, NaN, true);
  const headErr = Math.abs(wrapPi(Math.atan2(ty - npc.y, tx - npc.x) - myHead));
  if ((headErr < 0.6 && dist > g.r + env.gunRange * 0.8) || npc.subT > 7) {
    npc.__runInit = false;   // nowe podejście (nowy punkt kadłuba)
  }
}

// === BOMBOWIEC: nalot NAD kadłubem ========================================
// Punkt wejścia na osi kadłuba (wzdłuż — długa seria bomb, albo w poprzek), prosty spokojny przelot nad
// pancerzem; bomba spada, gdy maszyna jest NAD kadłubem (window.FighterBombs: zrzucona bomba jedzie z celem
// i wybucha na pancerzu po czasie spadania). Potem dobieg i kolejny nalot w poprzek poprzedniego.
function runBombRun(npc, target, tx, ty, dist, env, spec, dt) {
  const g = targetGeom(target);
  const T = FIGHTER_AI_TUNE;
  if (!npc.__runInit || npc.__bombTarget !== target) {
    npc.__runInit = true;
    npc.__bombTarget = target;
    npc.__bombRuns = (npc.__bombRuns || 0) + 1;
    // Nalot wzdłuż osi kadłuba (najdłuższa seria nad pancerzem; kierunek z tej strony, po której maszyna
    // jest po dobiegu — kolejne naloty na zmianę od dziobu i od rufy). W poprzek tylko co drugi nalot na
    // kadłub prawie kwadratowy. Pomiar 2026-10-14: piracki pancernik ma ~680 × 240 j., nalot w poprzek to
    // 0,17 s nad pancerzem.
    const square = g.halfWid > g.halfLen * 0.6;
    const along = !square || ((npc.__bombRuns + (hashUnit(npc, 5) < 0.3 ? 1 : 0)) % 2) === 1;
    const axis = g.axis + (along ? 0 : Math.PI / 2);
    let ax = Math.cos(axis);
    let ay = Math.sin(axis);
    // Nalot od strony, po której jesteśmy (bez okrążania celu do punktu wejścia).
    if ((npc.x - tx) * ax + (npc.y - ty) * ay > 0) { ax = -ax; ay = -ay; }
    npc.__runDx = ax;
    npc.__runDy = ay;
    npc.__runHalf = along ? g.halfLen : g.halfWid;
    npc.__bombsPass = 0;
    npc.__setupAway = undefined;
    npc.sub = 'setup';
    npc.subT = 0;
  }
  const ax = npc.__runDx;
  const ay = npc.__runDy;
  const half = npc.__runHalf;
  // 3D: stała wysokość bombardowania nad pasem kadłuba (zTop + bombClear) przez cały nalot (ustawienie na osi,
  // przelot, dobieg) — bez manewrów w pionie w pętlach ustawienia (wspólny budżet przeciążenia poszerzał je).
  const bombAlt = T.flat ? 0 : hullBandOf(target._realEntity || target).zTop + T.bombClear;
  // 3D (E4): bomba spada bombClear j. przez czas spadku i niesie prędkość bombowca — upada o tyle PRZED punktem zrzutu.
  // Nalot zaczyna się (i kończy) wcześniej o tę drogę; zrzut, gdy punkt UPADKU jest nad kadłubem (bombLandsOnHull).
  const lead = T.flat ? 0 : spec.maxSpeed * T.bombSpeed * bombFallTime(T.bombClear, 0, FIGHTER_BOMB_FALL_ACCEL);
  const sp = Math.hypot(npc.vx || 0, npc.vy || 0);
  const myHead = sp > 50 ? Math.atan2(npc.vy, npc.vx) : (npc.angle || 0);
  const runAng = Math.atan2(ay, ax);
  // Pozycja wzdłuż osi nalotu względem środka celu (ujemna — przed kadłubem).
  const along = (npc.x - tx) * ax + (npc.y - ty) * ay;

  if (npc.sub === 'setup') {
    // Punkt wejścia przed kadłubem na osi nalotu. Nalot zaczyna się dopiero z kursem WYRÓWNANYM na oś i przed
    // kadłubem — maszyna, która dolatuje do punktu tyłem (po dobiegu), robi za nim pętlę i wraca na oś.
    // (Dawny skrót „blisko punktu wejścia” wpuszczał ją w nalot przodem od celu: zawracała z sufitem skrętu
    // nalotu i mijała kadłub.)
    // Prowadzenie po LINII (pole kursu), nie do punktu — maszyna o promieniu skrętu ~1,2 km krążyła wokół
    // punktu wejścia bez końca. Za blisko kadłuba i bez wyrównania — odlot wzdłuż osi, aż jest miejsce
    // (punkt wejścia), potem zawrót i zbieganie na oś: kurs = oś nalotu − poprawka z odchyłki w bok.
    const lat = -(npc.x - tx) * ay + (npc.y - ty) * ax;   // > 0 — na lewo od osi nalotu
    const corr = Math.min(Math.PI / 2, Math.abs(lat) / Math.max(300, env.turnR * 1.1)) * Math.sign(lat);
    const aligned = Math.abs(wrapPi(myHead - runAng)) < 0.45;
    // Miejsce na zawrót (≈ promień) i zbieganie na oś (≈ 3 promienie) przed punktem wejścia.
    const room = half + env.ipDist + env.turnR + lead;
    if (npc.__setupAway === undefined) npc.__setupAway = !aligned && along > -room;
    if (npc.__setupAway && along < -(room + env.turnR)) npc.__setupAway = false;
    if (!npc.__setupAway && along > -half - 200 - lead && npc.subT > 0.5) {
      // Wejście minięte bez wyrównania — nowy nalot z tej strony, po której maszyna jest teraz.
      npc.__runInit = false;
      return;
    }
    if (!T.flat) wantAlt(bombAlt);
    const heading = npc.__setupAway ? runAng + Math.PI + corr : runAng - corr;
    // Zawrót z prędkością narożną (ciaśniejsza pętla — promień ~0,75 tego przy pełnej prędkości).
    const turning = Math.abs(wrapPi(heading - myHead)) > 0.7;
    flyHeading(npc, heading, turning ? spec.cornerSpeed : spec.maxSpeed, Infinity, NaN, true);
    if ((Math.abs(wrapPi(myHead - runAng)) < 0.3 && along < -half - 200 - lead && Math.abs(lat) < Math.max(g.halfWid, 200)) || npc.subT > 25) {
      npc.sub = 'in';
      npc.subT = 0;
      npc.__setupAway = undefined;
    }
    return;
  }

  if (npc.sub === 'in') {
    // Prosty przelot NAD osią kadłuba: kurs osi z poprawką na odchyłkę w bok, prędkość względem celu
    // (cel się rusza — maszyna przelatuje nad nim, nie nad miejscem, gdzie był).
    const lat = -(npc.x - tx) * ay + (npc.y - ty) * ax;
    const corr = clamp(lat / Math.max(250, half * 0.9), -0.5, 0.5);
    const h = runAng - corr;
    const runSpeed = spec.maxSpeed * T.bombSpeed;
    if (!T.flat) wantAlt(bombAlt);
    setFighterIntent(npc, Math.cos(h) * runSpeed + targetVx(target), Math.sin(h) * runSpeed + targetVy(target), T.bombRunTurnDeg, NaN);
    if (npc.__bombCd <= 0 && npc.mslAmmo > 0 && npc.__bombsPass < T.bombsPerPass) {
      const MASTER_WEAPONS = SW.MASTER_WEAPONS || {};
      const def = MASTER_WEAPONS[npc.msl || 'fighter_bomb'];
      if (def && (T.flat ? overHull(target, npc.x, npc.y) : bombLandsOnHull(npc, target, def))
        && SW.FighterBombs?.drop?.(npc, target, def)) {
        npc.mslAmmo--;
        npc.__bombsPass++;
        // 3D (E4): seria bomb gęściej — kolejne punkty upadku co ~1/3 drogi nad kadłubem (przy dawnym odstępie 0,25 s
        // druga bomba upadała już za kadłubem: okno zrzutu zaczyna się o drogę spadku wcześniej, a kończy na brzegu).
        npc.__bombCd = T.flat ? Math.max(0.12, Number(def.cooldown) || 0.25)
          : Math.max(0.05, Math.min(Number(def.cooldown) || 0.25, half / (T.bombsPerPass * runSpeed)));
      }
    }
    if (along > half + 250 - lead || npc.subT > 10) {
      npc.sub = 'out';
      npc.subT = 0;
    }
    return;
  }

  // 'out': dobieg prosto, potem nowy nalot (w poprzek poprzedniego).
  if (!T.flat) wantAlt(bombAlt);
  flyHeading(npc, runAng, spec.maxSpeed, Infinity, NaN, true);
  if ((dist > g.r + env.extend + 600 && npc.subT > 1.0) || npc.subT > 7) {
    npc.__runInit = false;
  }
}

// === TORPEDOWIEC ===========================================================
function torpedoLaunchRange(npc) {
  const MASTER_WEAPONS = SW.MASTER_WEAPONS || {};
  const def = MASTER_WEAPONS[npc.msl || 'aerial_torpedo'];
  return Math.max(1200, (Number(def?.baseRange) || 4500) * FIGHTER_AI_TUNE.torpLaunchFrac);
}

// Podejście z burty celu (największy obrys, torpeda nie przelatuje wzdłuż), torpeda na punkt wyprzedzenia,
// odwrót od celu, kolejne podejście albo przezbrojenie.
function runTorpedoRun(npc, target, tx, ty, dist, env, spec, dt) {
  const g = targetGeom(target);
  const launch = torpedoLaunchRange(npc);
  const MASTER_WEAPONS = SW.MASTER_WEAPONS || {};
  const def = MASTER_WEAPONS[npc.msl || 'aerial_torpedo'];
  const torpSpeed = Number(def?.baseSpeed) || 1250;
  if (!npc.__runInit || npc.__torpTarget !== target) {
    npc.__runInit = true;
    npc.__torpTarget = target;
    npc.sub = 'setup';
    npc.subT = 0;
    // Burta po naszej stronie celu.
    const nx = -Math.sin(g.axis);
    const ny = Math.cos(g.axis);
    const s = ((npc.x - tx) * nx + (npc.y - ty) * ny) >= 0 ? 1 : -1;
    npc.__beamX = nx * s;
    npc.__beamY = ny * s;
  }
  const sp = Math.hypot(npc.vx || 0, npc.vy || 0);
  const myHead = sp > 50 ? Math.atan2(npc.vy, npc.vx) : (npc.angle || 0);
  const T = FIGHTER_AI_TUNE;

  if (npc.sub === 'setup') {
    // 3D: dolot na wysokości przelotowej (commitAltitude — domyślna).
    const ipR = g.halfWid + launch + env.turnR * 0.6;
    const ipX = tx + npc.__beamX * ipR;
    const ipY = ty + npc.__beamY * ipR;
    const dIp = flyTo(npc, ipX, ipY, spec.maxSpeed, Infinity, NaN, true);
    const facing = Math.abs(wrapPi(Math.atan2(ty - npc.y, tx - npc.x) - myHead)) < 0.6;
    if (dIp < env.cornerR || (facing && dist > g.r + launch * 0.9 && dist < g.r + launch + env.turnR * 2.5) || npc.subT > 14) {
      npc.sub = 'in';
      npc.subT = 0;
    }
    return;
  }

  if (npc.sub === 'in') {
    const lead = SW.getLeadAim(npc, target, torpSpeed, _leadScratch);
    const leadAng = Math.atan2(lead.y - npc.y, lead.x - npc.x);
    flyTo(npc, lead.x, lead.y, spec.maxSpeed * 0.85, Infinity, leadAng, true);
    const off = noseOff(npc, lead.x, lead.y);
    // 3D: zejście nisko do zrzutu (torpeda sama zejdzie do pasa celu — E4); zrzut dopiero na wysokości zrzutu.
    let low = true;
    if (!T.flat) {
      wantAlt(T.torpDropAlt);
      const dz = (Number(npc.z) || 0) - T.torpDropAlt;
      low = (dz < 0 ? -dz : dz) < T.torpDropTol;
    }
    if (low && npc.mslAmmo > 0 && dist < g.r * 0.6 + launch && off < 0.14 && (npc.mslCD || 0) <= 0 && def) {
      SW.spawnBulletAdapter?.(npc, target, def, { type: def.category || 'torpedo' });
      npc.mslAmmo--;
      npc.mslCD = Math.max(0.6, Number(def.cooldown) || 1);
      npc.sub = 'break';
      npc.subT = 0;
      npc.__breakSide = hashUnit(npc, 41 + npc.mslAmmo) < 0.5 ? 1 : -1;
    } else if (dist < g.r + env.gunRange * 0.7 || npc.subT > 10) {
      // Za blisko bez rozwiązania — odwrót i nowe podejście.
      npc.sub = 'break';
      npc.subT = 0;
      npc.__breakSide = 1;
    }
    return;
  }

  // 'break': odwrót od celu po łuku w bok ze wznoszeniem (wysokość przelotowa), dobieg poza zasięg, nowe podejście.
  const awayX = (npc.x - tx) / Math.max(1, dist);
  const awayY = (npc.y - ty) / Math.max(1, dist);
  const bx = awayX * 0.6 - awayY * 0.8 * npc.__breakSide;
  const by = awayY * 0.6 + awayX * 0.8 * npc.__breakSide;
  flyHeading(npc, Math.atan2(by, bx), spec.maxSpeed, Infinity, NaN, true);
  if ((dist > g.r + launch + env.turnR && npc.subT > 1.2) || npc.subT > 8) {
    npc.__runInit = false;
  }
}

// === KANONIERKA: orbita wokół celu ========================================
// Krąg w stałej odległości od POWIERZCHNI kadłuba (ułamek zasięgu działka), stała strona obiegu, prędkość
// z marginesem przeciążenia; wieżyczka (npc.turretAngle — obraca ją pilot) bije w cel z wyprzedzeniem,
// rakiety Osa na myśliwce, które ją atakują.
function runOrbit(npc, target, tx, ty, dist, env, spec, dt) {
  const g = targetGeom(target);
  const T = FIGHTER_AI_TUNE;
  if (!npc.__runInit || npc.__orbTarget !== target) {
    npc.__runInit = true;
    npc.__orbTarget = target;
    if (!npc.__orbDir) npc.__orbDir = hashUnit(npc, 7) < 0.5 ? 1 : -1;
  }
  const extent = Math.max(g.halfWid, (g.halfLen + g.halfWid) * 0.5);
  // Kanonierka mocno uszkodzona trzyma się dalej.
  const hurt = (Number(npc.hp) || 0) < (Number(npc.maxHp) || 1) * 0.35 ? 1.35 : 1;
  const wantDist = extent + env.gunRange * T.orbitGunFrac * hurt;
  const rx = (npc.x - tx) / Math.max(1, dist);
  const ry = (npc.y - ty) / Math.max(1, dist);
  const tanX = -ry * npc.__orbDir;
  const tanY = rx * npc.__orbDir;
  // Prędkość orbity: przeciążenie dośrodkowe v²/R najwyżej połowa możliwości maszyny.
  const vOrb = Math.min(spec.maxSpeed * T.orbitSpeed, Math.sqrt(spec.latAccel * 0.5 * Math.max(300, wantDist)));
  const radialErr = wantDist - dist;   // > 0 — za blisko
  const radial = clamp(radialErr * 1.4, -vOrb * 0.9, vOrb * 0.9);
  const w = want(tanX * vOrb + rx * radial + targetVx(target), tanY * vOrb + ry * radial + targetVy(target));
  addSeparation(npc, w);
  setFighterIntent(npc, w.x, w.y, Infinity, NaN);
  // 3D: orbita na STAŁEJ wysokości nad pasem kadłuba (zTop + orbitClear).
  if (!T.flat) wantAlt(hullBandOf(target._realEntity || target).zTop + T.orbitClear);

  // Wieżyczka: wyprzedzenie z ruchu celu względem nas.
  _velScratch.x = npc.vx || 0;
  _velScratch.y = npc.vy || 0;
  const lead = SW.getLeadAim(npc, target, env.gunSpeed, _lead2Scratch, _velScratch);
  const aimAng = Math.atan2(lead.y - npc.y, lead.x - npc.x);
  npc.__turAim = aimAng;
  const turret = Number.isFinite(npc.turretAngle) ? npc.turretAngle : aimAng;
  if (Math.abs(wrapPi(aimAng - turret)) < 0.25 && dist - extent < env.gunRange * 0.95) {
    tryFireGun(npc, target, dt, Math.PI + 1, extent);
  }
  // Samoobrona rakietami.
  if (npc.mslAmmo > 0 && (npc.mslCD || 0) <= 0) {
    const threat = nearestEnemyFighter(npc, 2400);
    if (threat) tryFireMissile(npc, threat, dt);
  }
}

// === PRZEZBROJENIE =========================================================
// Bez nosiciela (wezwane skrzydło, rój piracki) — krążenie z dala od walki i przezbrojenie po czasie.
function runRearm(npc, dt, spec) {
  // Cel ZOSTAJE: warstwa skrzydła wsparcia (runSupportAI w index.html) woła mózg myśliwca tylko przy celu —
  // wyzerowany cel zostawiał wezwane torpedowce w szyku bez amunicji (pomiar 2026-10-14: 80% czasu „guard”).
  if (npc.state !== 'rearm') {
    npc.state = 'rearm';
    npc.subT = 0;
    npc.__rearmT = 0;
  }
  const def = npc.squadronId ? getFighterSquadronDef(npc.squadronId) : null;
  const carrier = carrierOf(npc);
  const T = FIGHTER_AI_TUNE;
  if (carrier) {
    const cx = targetX(carrier);
    const cy = targetY(carrier);
    // 3D: krąg przy nosicielu poza jego obrysem (z = 0 — obok kadłuba, nie nad nim); płasko — jak dawniej.
    const cr = T.flat ? Math.max(150, Number(carrier.radius) || 150) : Math.max(150, Number(carrier.radius) || 150, hullGeomOf(carrier).r);
    const d = Math.hypot(cx - npc.x, cy - npc.y);
    const near = cr + 900;
    if (!T.flat && d < near + 1500) wantAlt(_altRef);
    if (d > near) {
      flyTo(npc, cx, cy, Math.min(spec.maxSpeed, d * 1.2 + 300), Infinity, NaN, true);
    } else {
      // Przy nosicielu: lot razem z nim po łuku wokół (bez wchodzenia w kadłub).
      const rx = (npc.x - cx) / Math.max(1, d);
      const ry = (npc.y - cy) / Math.max(1, d);
      const v = Math.max(spec.cornerSpeed * 0.6, 500);
      const w = want(-ry * v + targetVx(carrier) + rx * (cr + 500 - d) * 0.8,
        rx * v + targetVy(carrier) + ry * (cr + 500 - d) * 0.8);
      addSeparation(npc, w);
      setFighterIntent(npc, w.x, w.y, Infinity, NaN);
      npc.__rearmT = (npc.__rearmT || 0) + dt;
    }
    if (npc.__rearmT >= T.rearmTime) finishRearm(npc, def);
    return;
  }
  // Bez nosiciela (rój piracki, wezwani bez lidera): krąg ~2,5 km od miejsca, w którym skończyła się
  // amunicja, i przezbrojenie po czasie. Dawniej lot prosto przed siebie — po 22 s maszyna była 30 km dalej.
  npc.__rearmT = (npc.__rearmT || 0) + dt;
  if (!Number.isFinite(npc.__rearmCx)) {
    const h = Math.atan2(npc.vy || 0, npc.vx || 1);
    npc.__rearmCx = npc.x + Math.cos(h) * 2500;
    npc.__rearmCy = npc.y + Math.sin(h) * 2500;
  }
  const dx = npc.x - npc.__rearmCx;
  const dy = npc.y - npc.__rearmCy;
  const d = Math.hypot(dx, dy) || 1;
  const v = spec.maxSpeed * 0.6;
  const radial = clamp((1200 - d) * 1.2, -v, v);
  setFighterIntent(npc, (-dy / d) * v + (dx / d) * radial, (dx / d) * v + (dy / d) * radial, Infinity, NaN);
  if (npc.__rearmT >= T.rearmTimeAlone) finishRearm(npc, def);
}

function finishRearm(npc, def) {
  npc.mslAmmo = Number(def?.missileAmmo) || npc.__mslAmmoMax || 0;
  npc.state = 'guard';
  npc.__rearmT = 0;
  npc.__rearmCx = NaN;
  npc.__rearmCy = NaN;
  npc.__runInit = false;
  // Od razu szukaj celu (zamiast czekać na zegar przeglądu).
  npc.retargetTimer = 0;
  npc.targetCommitT = 0;
}

// === POWRÓT DO HANGARU (rozkaz POWRÓT eskadr gracza) ======================
// Lot do wyrzutni, z której maszyna wystartowała (punkt tuż za burtą), dopasowanie prędkości do nosiciela,
// lądowanie (window.landFighter: maszyna znika w hangarze).
function runReturnToBay(npc, dt, spec) {
  npc.state = 'rtb';
  npc.target = null;
  const carrier = carrierOf(npc);
  if (!carrier) { runGuard(npc, dt, spec); return; }
  const cx = targetX(carrier);
  const cy = targetY(carrier);
  let bx = cx;
  let by = cy;
  const tube = npc.__tubeLocal;
  if (tube && Number.isFinite(tube.x) && Number.isFinite(tube.y)) {
    const a = Number(carrier.angle) || 0;
    const c = Math.cos(a);
    const s = Math.sin(a);
    bx = cx + tube.x * c - tube.y * s;
    by = cy + tube.x * s + tube.y * c;
  }
  const cvx = targetVx(carrier);
  const cvy = targetVy(carrier);
  if (!FIGHTER_AI_TUNE.flat && tube && Number.isFinite(tube.x) && Number.isFinite(tube.y)) {
    runReturnToBay3D(npc, spec, carrier, cx, cy, bx, by, cvx, cvy, tube);
    return;
  }
  const dx = bx - npc.x;
  const dy = by - npc.y;
  const d = Math.hypot(dx, dy);
  const approach = Math.min(spec.maxSpeed, d * 1.3 + 120);
  const w = want((dx / Math.max(1, d)) * approach + cvx, (dy / Math.max(1, d)) * approach + cvy);
  setFighterIntent(npc, w.x, w.y, Infinity, NaN);
  const rel = Math.hypot((npc.vx || 0) - cvx, (npc.vy || 0) - cvy);
  if (d < Math.max(70, (npc.radius || 12) * 4) + rel * 0.05) {
    if (FIGHTER_AI_TUNE.flat || Math.abs((Number(npc.z) || 0) - _altRef) < FIGHTER_AI_TUNE.landAlt) SW.landFighter?.(npc);
  }
}

// POWRÓT w 3D (fazy `__rtbPh`): 0 — dolot na wysokości przelotowej (nad kadłubem z prześwitem) do punktu podejścia
// `landApproach` j. za burtą wyrzutni; 1 — przy punkcie podejścia, już poza obrysem, zejście do z = 0 (krążenie z
// nosicielem); 2 — dolot w płaszczyźnie do wyrzutni i lądowanie (tylko przy |z| < landAlt). Nosiciel zwolniony
// z prześwitu i wypychania w fazach 1–2; maszyna, która w nich wejdzie nad kadłub, wraca do fazy 0.
function runReturnToBay3D(npc, spec, carrier, cx, cy, bx, by, cvx, cvy, tube) {
  const T = FIGHTER_AI_TUNE;
  const a = Number(carrier.angle) || 0;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const side = tube.y >= 0 ? 1 : -1;
  // Współrzędna boczna maszyny w układzie nosiciela (> |tube.y| — za burtą po stronie wyrzutni).
  const ly = (-(npc.x - cx) * s + (npc.y - cy) * c) * side;
  const px = bx - s * side * T.landApproach;
  const py = by + c * side * T.landApproach;
  let ph = npc.__rtbPh | 0;
  if (ph > 0 && ly < Math.abs(tube.y) - 120) ph = 0;            // nad kadłubem — od nowa, górą
  const dP = len2(px - npc.x, py - npc.y);
  if (ph === 0 && dP < 260 && ly > Math.abs(tube.y) + 150) ph = 1;
  const z = (Number(npc.z) || 0) - _altRef;     // nowa gra: wysokość względem nosiciela (stara gra: _altRef = 0)
  if (ph === 1 && (z < 0 ? -z : z) < T.landAlt) ph = 2;
  npc.__rtbPh = ph;
  const gx = ph === 2 ? bx : px;
  const gy = ph === 2 ? by : py;
  const dx = gx - npc.x;
  const dy = gy - npc.y;
  const d = len2(dx, dy);
  const approach = Math.min(spec.maxSpeed, d * (ph === 2 ? 1.0 : 1.3) + (ph === 2 ? 80 : 120));
  const w = want((dx / Math.max(1, d)) * approach + cvx, (dy / Math.max(1, d)) * approach + cvy);
  setFighterIntent(npc, w.x, w.y, Infinity, NaN);
  if (ph === 0) return;             // wysokość przelotowa (domyślna) do punktu podejścia
  wantAlt(_altRef);
  _altExempt = carrier;
  if (ph !== 2) return;
  const rel = len2((npc.vx || 0) - cvx, (npc.vy || 0) - cvy);
  if (d < Math.max(70, (npc.radius || 12) * 4) + rel * 0.05 && (z < 0 ? -z : z) < T.landAlt) {
    SW.landFighter?.(npc);
  }
}

// === BRAK CELU: FORMACJA / POWRÓT =========================================
function runGuard(npc, dt, spec) {
  let leader = null;
  if (npc.squad && npc.squad.leader && !npc.squad.leader.dead) {
    leader = npc.squad.leader;
  } else if (npc.supportData) {
    leader = npc.supportData.leader;
  }

  if (!leader && !npc.guardStation) {
    const home = npc.friendly ? SW.ship : null;

    // Friendly fighters return to player ship; enemies chase player ship
    const chaseTarget = home?.pos ? home : (!npc.friendly && SW.ship?.pos ? SW.ship : null);
    if (chaseTarget?.pos) {
      const dx = chaseTarget.pos.x - npc.x;
      const dy = chaseTarget.pos.y - npc.y;
      const len = Math.hypot(dx, dy) || 1;
      const wantSpeed = Math.min(spec.maxSpeed * (npc.friendly ? 0.75 : 1.0), len * 1.4);
      setFighterIntent(npc, (dx / len) * wantSpeed, (dy / len) * wantSpeed, Infinity, NaN);
    } else {
      const sp = Math.hypot(npc.vx || 0, npc.vy || 0);
      setFighterIntent(npc, (npc.vx || 0) * 0.995, (npc.vy || 0) * 0.995, Infinity, NaN);
      if (sp < 1) npc.__flOn = false;
    }
    return;
  }

  const isLeader = (leader === npc);
  let targetPosX = NaN;
  let targetPosY = NaN;

  if (isLeader && npc.isPirate && npc.guardStation) {
    const time = aiSimTime(npc);
    const radius = npc.guardOrbitRadius || 350;
    const speed = npc.guardOrbitSpeed || 0.3;
    const phase = npc.guardPhase || 0;
    const angle = phase + (time * speed);
    targetPosX = npc.guardStation.x + Math.cos(angle) * radius;
    targetPosY = npc.guardStation.y + Math.sin(angle) * radius;
    const tangentAngle = angle + (speed > 0 ? Math.PI / 2 : -Math.PI / 2);
    npc.desiredAngle = tangentAngle;
    setFighterFace(npc, tangentAngle);
  }
  else if (leader && !isLeader) {
    const offset = npc.formationOffset || { x: 0, y: 0 };
    // 3D: piętrowanie skrzydłowych (składowa z miejsca w szyku) nad wysokością eskadry.
    if (!FIGHTER_AI_TUNE.flat) wantAlt(fighterBaseAlt(npc) + (Number(offset.z) || 0));
    const la = leader.angle || 0;
    const c = Math.cos(la);
    const s = Math.sin(la);
    const lx = (leader.pos && leader.pos.x !== undefined) ? leader.pos.x : leader.x;
    const ly = (leader.pos && leader.pos.y !== undefined) ? leader.pos.y : leader.y;
    targetPosX = lx + (offset.x * c - offset.y * s);
    targetPosY = ly + (offset.x * s + offset.y * c);
  }
  else if (isLeader) {
    if (!SW.ship?.pos) return;
    const pdx = SW.ship.pos.x - npc.x;
    const pdy = SW.ship.pos.y - npc.y;
    const plen = Math.hypot(pdx, pdy) || 1;
    // Dawniej sztywne 150 u/s — przy skali świata (1 AU = 3000 u) lider
    // dolatywał do gracza szybciej pieszo.
    const wantSpeed = Math.min(spec.maxSpeed * 0.6, plen * 1.2);
    setFighterIntent(npc, (pdx / plen) * wantSpeed, (pdy / plen) * wantSpeed, Infinity, NaN);
    return;
  }

  if (Number.isFinite(targetPosX)) {
    const dx = targetPosX - npc.x;
    const dy = targetPosY - npc.y;
    const distToSpot = Math.hypot(dx, dy);
    const len = distToSpot || 1;
    const kp = isLeader ? 2.0 : 3.0;
    const currentMax = isLeader ? (spec.maxSpeed * 0.6) : spec.maxSpeed;
    // Lider porusza się — slot jedzie z nim (dopasowanie prędkości), z daleka dolot.
    const lvx = (!isLeader && leader) ? targetVx(leader) : 0;
    const lvy = (!isLeader && leader) ? targetVy(leader) : 0;
    let wantSpeed = Math.min(currentMax, distToSpot * kp);
    // nowa gra (SW.guardDeadZone): dolot do miejsca w szyku ZBIEŻNY — prędkość względem lidera najwyżej √(przeciążenie ·
    // odległość / 2) (promień skrętu < połowy odległości: łuk dochodzi do miejsca), w martwej strefie miejsca — tylko lot z
    // liderem. Dawny regulator przy stojącym nosicielu krążył wokół miejsca w odległości ~500 j. (prędkość ~1500 j/s, promień
    // skrętu większy niż odległość) — zawrotka co ~1,5 s. Stara gra — strefa 0, bez zmian.
    const dz0 = SW.guardDeadZone;
    if (dz0 > 0 && !isLeader) {
      if (distToSpot < dz0) wantSpeed = 0;
      else { const zb = Math.sqrt(spec.latAccel * distToSpot * 0.5); if (wantSpeed > zb) wantSpeed = zb; }
    }

    const w = addSeparation(npc, want((dx / len) * wantSpeed + lvx, (dy / len) * wantSpeed + lvy));
    let face = NaN;
    if (!(distToSpot > 60) && leader && !isLeader && Number.isFinite(leader.angle)) face = leader.angle;
    else if (isLeader && npc.guardStation) face = npc.desiredAngle;
    setFighterIntent(npc, w.x, w.y, Infinity, face);
  }
}
