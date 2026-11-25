// src/game/zone/borderGuard.js
//
// STRAŻ GRANICZNA — blokada granicy układu zamiast miękkiej ściany (kierunek użytkownika 2026-11-25,
// docs/PLAN-mapa-gwiezdna.md § „Straż graniczna — blokada granicy zamiast ściany”; reguła `straz-graniczna`).
//
// Granica ma stan `open` albo `blockade` (parametry: układ, frakcja straży, siła). Przy blokadzie Atlas może lecieć
// przez okrąg (do zacisku krawędzi świata), ale wylot się nie wyzwala — egzekwuje to straż:
//   1. BOJE CZUJNIKOWE na okręgu granicy co stały kąt — liczone z kąta Atlasa (bez encji w całym układzie);
//   2. PATROLE krążące po orbicie tuż wewnątrz granicy — kąt z zegara straży (prędkość przelotu niszczyciela z
//      `driveModes.js`); po OSTRZEŻENIU 2 najbliższy patrol rusza ku Atlasowi (hipercruise Mk I);
//   3. FLOTA PRZECHWYTUJĄCA — fale z warpa przy Atlasie (wzywa klej; tu tylko decyzja i rozmiar fali).
// WYKRYCIE modelem czujników gry (`detectionRange` z `sensorDetection.js`): moc boi / patrolu × sygnatura Atlasa ×
// osłona (sygnaturę ze stanem — zasilanie, maskowanie, ciąg, napęd — liczy klej). Sam okrąg wykrywa zawsze (sieć boi
// na linii: `lineDetect`).
// ESKALACJA (automat): calm → warn1 → warn2 → intercept → standdown → calm; zawrócenie i odejście `recallDepth` w głąb
// = odwołanie na każdym etapie; utrata kontaktu w ostrzeżeniach = spokój. Rozstrzygnięcie w przechwyceniu: Atlas
// unieruchomiony przy flocie → `seized` (przejęcie robi klej), zniszczona flota → następna, silniejsza fala.
//
// Decyzje tylko z czasu gry (`dt` kroku) i wejść — bez `Math.random`. Zdarzenia: kolejka kodów `G.events` (bez
// alokacji; klej opróżnia `drainGuardEvents`). Stan NIE idzie do zapisu (po wczytaniu spokój).
// Moduł czysty (bez three i DOM): klej — blok „STRAŻ GRANICZNA” w index.html; testy `tests/borderGuard.test.mjs`.
// Współrzędne: względem gwiazdy układu (osie gry, y w dół); klej dodaje położenie gwiazdy.

import { CRUISE_BY_CLASS, HYPERCRUISE_ENGINES } from '../../data/driveModes.js';
import { detectionRange } from '../sensorDetection.js';

/** Strojenie straży (liczby startowe SPEC — do strojenia w grze; jedno miejsce). Odległości w j., czasy w s gry. */
export const BORDER_GUARD_TUNE = Object.freeze({
  /** Boja co tyle j. po okręgu granicy (w Układzie Słonecznym ~250 boi). */
  buoySpacing: 150000,
  /**
   * Moc czujników boi [j.] — × sygnatura Atlasa (klasa × stan) × osłona. Granica Układu Słonecznego leży w obrzeżu
   * pasa Kuipera (osłona 0,6): Atlas (1,3) w spokoju — ~300 km, z wyłączonym zasilaniem (× 0,3) — ~90 km, zamaskowany
   * — ~45 km; w otwartej przestrzeni ~500 km (ostrzeżenie i tak dopiero w pasie `warn1Belt`).
   */
  buoyStrength: 385000,
  /** Wzrok boi [j.] (identyfikacja — czujka; wykrycie straży liczy się z mocy). */
  buoyVision: 30000,
  /** Sieć boi na linii: Atlas bliżej okręgu niż tyle albo za nim — wykryty bez względu na sygnaturę. */
  lineDetect: 8000,
  /** Patrole: liczba, orbita `patrolInset` wewnątrz granicy, prędkość przelotu (driveModes — niszczyciel). */
  patrolCount: 6,
  patrolInset: 40000,
  patrolSpeed: CRUISE_BY_CLASS.destroyer.travelSpeed,
  /** Pościg patrolu po ostrzeżeniu 2 — hipercruise Mk I (driveModes); staje `chaseHold` od Atlasa. */
  chaseSpeed: HYPERCRUISE_ENGINES.hypercruise_mk1.vmax,
  chaseHold: 9000,
  /** Moc czujników patrolu [j.]. */
  patrolStrength: 120000,
  /** Pas ostrzeżenia 1 i 2 przed granicą [j.] (Atlas w ruchu ku granicy). */
  warn1Belt: 300000,
  warn2Belt: 120000,
  /** Czasy bez zawrócenia: ostrzeżenie 1 → 2, ostrzeżenie 2 → przechwycenie [s]. */
  warn1Sec: 20,
  warn2Sec: 15,
  /** „W ruchu ku granicy” — prędkość radialna powyżej tej [j/s]; zawrócenie — poniżej minus tej. */
  approachVr: 20,
  /** Odwołanie: zawrócony Atlas co najmniej tyle w głąb od granicy przez `recallHoldSec`. */
  recallDepth: 150000,
  recallHoldSec: 3,
  /** Utrata kontaktu w ostrzeżeniach (maskowanie, wyłączone zasilanie) przez tyle [s] → spokój. */
  lostSec: 10,
  /** Flota po odwołaniu odprowadza Atlas tyle [s], potem odlatuje warpem. */
  standdownSec: 25,
  /** Fala: czekanie na wezwania (przylot tunelem) przed oceną „flota zniszczona” [s]. */
  waveArmSec: 12,
  /** Rozmiar fali: base + grow × (fala − 1), × siła blokady, najwyżej max. */
  waveBase: 3,
  waveGrow: 2,
  waveMax: 9,
  /** Przejęcie: Atlas unieruchomiony (zasilanie / silniki wyłączone albo kadłub < `seizeHullFrac`) przez tyle [s]
   *  z okrętem straży bliżej niż `seizeRange`. */
  seizeHullFrac: 0.3,
  seizeRange: 15000,
  seizeHoldSec: 3,
  /** Kara przejęcia [CR]: base + wave × (fala − 1). */
  fineBase: 25000,
  fineWave: 10000
});

/** Stany automatu. */
export const GUARD_STATE = Object.freeze({
  CALM: 'calm', WARN1: 'warn1', WARN2: 'warn2', INTERCEPT: 'intercept', STANDDOWN: 'standdown', SEIZED: 'seized'
});

/** Zdarzenia (kolejka `G.events`). */
export const GUARD_EVT = Object.freeze({
  WARN1: 1,       // ostrzeżenie 1 (komunikat, alarm, „zawróć”)
  WARN2: 2,       // ostatnie ostrzeżenie, patrol rusza
  INTERCEPT: 3,   // przechwycenie — fala 1 (klej wzywa flotę)
  WAVE: 4,        // flota zniszczona — kolejna, silniejsza fala
  STANDDOWN: 5,   // zawrócenie w przechwyceniu — flota odprowadza
  CALM: 6,        // odwołanie / koniec odprowadzenia — spokój (klej: odlot floty warpem)
  LOST: 7,        // kontakt utracony w ostrzeżeniu — spokój
  SEIZE: 8,       // przejęcie (klej: zakrycie, port domowy, kara)
  REENGAGE: 9,    // zawrócił ku granicy w czasie odprowadzenia — przechwycenie od nowa (ta sama fala)
  LIFTED: 10,     // blokada zdjęta w trakcie eskalacji (klej: odlot floty)
  RESET: 11       // Atlas zniszczony albo stan wyczyszczony — spokój bez komunikatu
});

const TWO_PI = Math.PI * 2;
const EVENTS_CAP = 16;

/** Hasz napisu (FNV-1a) → u32 — przesunięcie faz patroli z id układu (bez Math.random). */
function hashStr(s) {
  let h = 0x811c9dc5;
  const t = String(s || '');
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** Różnica kątów zawinięta do (−π, π]. */
export function angleDiff(a, b) {
  let d = (a - b) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  else if (d <= -Math.PI) d += TWO_PI;
  return d;
}

/**
 * Nowa straż. `opts`: { systemId, faction (id frakcji straży), factionName (napis łączności), strength (siła ≥ 1),
 * tune }. Granica startuje otwarta (`setBlockade`).
 */
export function createBorderGuard(opts = {}) {
  const tune = opts.tune || BORDER_GUARD_TUNE;
  const n = Math.max(1, tune.patrolCount | 0);
  const G = {
    tune,
    blockade: false,
    reason: '',
    systemId: String(opts.systemId || ''),
    faction: String(opts.faction || ''),
    factionName: String(opts.factionName || 'STRAŻ GRANICZNA'),
    strength: Math.max(1, Number(opts.strength) || 1),
    state: GUARD_STATE.CALM,
    /** Zegar straży [s] (kąty patroli) i czas w bieżącym stanie. */
    clock: 0,
    t: 0,
    /** Licznik czasu „bez zawrócenia” w ostrzeżeniu, zawrócenia (odwołanie), bez kontaktu, unieruchomienia. */
    pushT: 0,
    recallT: 0,
    lostT: 0,
    seizeT: 0,
    wave: 0,
    waveT: 0,
    /** Ostatnia sonda: R, dist, depth (R − dist), vr, theta, sig, detected, detectR (zasięg boi wobec Atlasa). */
    R: 0, dist: 0, depth: 0, vr: 0, theta: 0, sig: 0, detected: false, detectR: 0, by: '',
    /** Boje: liczba na okręgu i krok kąta (od R — `layoutBuoys`). */
    buoyN: 0, buoyStep: 0, buoyR: 0,
    /** Patrole: faza startowa, kierunek (±1); położenie z zegara (`patrolAt`). */
    patrolN: n,
    patrolPhase: new Float64Array(n),
    patrolDir: new Int8Array(n),
    /** Pościg: indeks patrolu (−1 brak), tryb (1 — ku Atlasowi, 2 — powrót na orbitę), położenie. */
    chaseIdx: -1, chaseMode: 0, chaseX: 0, chaseY: 0,
    events: new Int8Array(EVENTS_CAP),
    nEv: 0,
    /** Ostatnie zdarzenie i czas (narzędzia, HUD). */
    lastEvt: 0
  };
  phasePatrols(G);
  return G;
}

function phasePatrols(G) {
  const h = hashStr(`straż:${G.systemId}`);
  const base = (h / 4294967296) * TWO_PI;
  for (let i = 0; i < G.patrolN; i++) {
    G.patrolPhase[i] = base + (TWO_PI * i) / G.patrolN;
    G.patrolDir[i] = (i & 1) ? -1 : 1;
  }
}

/** Włącza / zdejmuje blokadę. `p`: { reason, systemId, faction, factionName, strength }. Zdjęcie w trakcie → LIFTED. */
export function setBlockade(G, on, p = null) {
  const was = G.blockade;
  G.blockade = !!on;
  if (p) {
    if (p.reason != null) G.reason = String(p.reason);
    if (p.faction != null) G.faction = String(p.faction);
    if (p.factionName) G.factionName = String(p.factionName);
    if (Number(p.strength) > 0) G.strength = Math.max(1, Number(p.strength));
    if (p.systemId != null && String(p.systemId) !== G.systemId) { G.systemId = String(p.systemId); phasePatrols(G); }
  }
  if (was && !G.blockade && G.state !== GUARD_STATE.CALM) {
    const busy = G.state === GUARD_STATE.INTERCEPT || G.state === GUARD_STATE.STANDDOWN;
    toCalm(G);
    pushEvt(G, busy ? GUARD_EVT.LIFTED : GUARD_EVT.LOST);
  }
  return G;
}

/** Spokój bez komunikatu (śmierć Atlasa, przejęcie załatwione, nowa strona). */
export function resetBorderGuard(G) {
  const busy = G.state !== GUARD_STATE.CALM;
  toCalm(G);
  if (busy) pushEvt(G, GUARD_EVT.RESET);
  return G;
}

function toCalm(G) {
  G.state = GUARD_STATE.CALM;
  G.t = 0; G.pushT = 0; G.recallT = 0; G.lostT = 0; G.seizeT = 0; G.wave = 0; G.waveT = 0;
  if (G.chaseIdx >= 0) G.chaseMode = 2;
}

function enter(G, state, evt) {
  G.state = state;
  G.t = 0; G.pushT = 0; G.recallT = 0; G.lostT = 0; G.seizeT = 0;
  if (evt) pushEvt(G, evt);
}

function pushEvt(G, code) {
  if (G.nEv < EVENTS_CAP) G.events[G.nEv++] = code;
  G.lastEvt = code;
}

/** Zdarzenia od ostatniego opróżnienia: woła `fn(code)` po kolei i czyści kolejkę. */
export function drainGuardEvents(G, fn) {
  const n = G.nEv;
  G.nEv = 0;
  for (let i = 0; i < n; i++) fn(G.events[i]);
  return n;
}

/** Boje na okręgu promienia R (liczba i krok kąta) — przelicza przy zmianie R. */
export function layoutBuoys(G, R) {
  if (R === G.buoyR && G.buoyN > 0) return G.buoyN;
  const n = Math.max(8, Math.round((TWO_PI * Math.max(1, R)) / G.tune.buoySpacing));
  G.buoyN = n;
  G.buoyStep = TWO_PI / n;
  G.buoyR = R;
  return n;
}

/** Indeks boi najbliższej kątowi θ (0 … buoyN − 1). */
export function nearestBuoyIndex(G, theta) {
  const n = G.buoyN;
  if (!(n > 0)) return 0;
  let k = Math.round(theta / G.buoyStep) % n;
  if (k < 0) k += n;
  return k;
}

/** Położenie boi `k` (względem gwiazdy) → `out` { x, y, angle }. */
export function buoyAt(G, k, out) {
  const n = G.buoyN || 1;
  const kk = ((k % n) + n) % n;
  const a = kk * G.buoyStep;
  out.angle = a;
  out.x = Math.cos(a) * G.buoyR;
  out.y = Math.sin(a) * G.buoyR;
  return out;
}

/** Kąt patrolu `i` na orbicie teraz (zegar straży). */
export function patrolAngle(G, i, R = G.R) {
  const r = Math.max(1, R - G.tune.patrolInset);
  const w = G.tune.patrolSpeed / r;
  return G.patrolPhase[i] + G.patrolDir[i] * w * G.clock;
}

/**
 * Położenie patrolu `i` (względem gwiazdy) → `out` { x, y, angle, chasing }. Patrol w pościgu — miejsce pościgu.
 */
export function patrolAt(G, i, out, R = G.R) {
  const a = patrolAngle(G, i, R);
  const r = Math.max(1, R - G.tune.patrolInset);
  out.angle = a;
  if (i === G.chaseIdx && G.chaseMode > 0) {
    out.x = G.chaseX; out.y = G.chaseY; out.chasing = G.chaseMode === 1;
  } else {
    out.x = Math.cos(a) * r; out.y = Math.sin(a) * r; out.chasing = false;
  }
  return out;
}

const _p = { x: 0, y: 0, angle: 0, chasing: false };

/** Indeks patrolu najbliższego punktowi (x, y) względem gwiazdy. */
export function nearestPatrol(G, x, y) {
  let best = -1;
  let bd = Infinity;
  for (let i = 0; i < G.patrolN; i++) {
    patrolAt(G, i, _p);
    const d = (_p.x - x) ** 2 + (_p.y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

function stepChase(G, dt, px, py) {
  const i = G.chaseIdx;
  if (i < 0 || G.chaseMode === 0) return;
  let tx = px, ty = py, hold = G.tune.chaseHold;
  if (G.chaseMode === 2) {
    // powrót na orbitę: cel — bieżące miejsce na orbicie
    const r = Math.max(1, G.R - G.tune.patrolInset);
    const a = patrolAngle(G, i);
    tx = Math.cos(a) * r; ty = Math.sin(a) * r; hold = 0;
  }
  const dx = tx - G.chaseX;
  const dy = ty - G.chaseY;
  const d = Math.sqrt(dx * dx + dy * dy);
  const go = d - hold;
  if (go > 0) {
    const s = Math.min(go, G.tune.chaseSpeed * dt) / d;
    G.chaseX += dx * s; G.chaseY += dy * s;
  } else if (G.chaseMode === 2) {
    G.chaseIdx = -1; G.chaseMode = 0;
  }
}

function startChase(G, px, py) {
  if (G.chaseIdx >= 0 && G.chaseMode === 1) return;
  if (G.chaseIdx < 0) {
    const i = nearestPatrol(G, px, py);
    if (i < 0) return;
    patrolAt(G, i, _p);
    G.chaseIdx = i; G.chaseX = _p.x; G.chaseY = _p.y;
  }
  G.chaseMode = 1;
}

/** Rozmiar fali `wave` (1…) przy sile blokady. */
export function guardWaveSize(G, wave) {
  const T = G.tune;
  const n = Math.round((T.waveBase + T.waveGrow * Math.max(0, wave - 1)) * G.strength);
  return Math.max(1, Math.min(T.waveMax, n));
}

/** Kara przejęcia [CR] po fali `wave`. */
export function guardFine(G, wave = G.wave) {
  return Math.round(G.tune.fineBase + G.tune.fineWave * Math.max(0, wave - 1));
}

/**
 * Wykrycie Atlasa (położenie px, py względem gwiazdy, sygnatura `sig` = klasa × stan × osłona) — sieć boi, patrole,
 * pościg. Pisze G.detected, G.detectR (zasięg boi wobec Atlasa), G.by ('linia' | 'boja' | 'patrol' | '').
 */
function detect(G, px, py, sig) {
  const T = G.tune;
  G.detectR = detectionRange(T.buoyStrength, sig, 1);
  G.detected = false; G.by = '';
  if (G.dist >= G.R - T.lineDetect) { G.detected = true; G.by = 'linia'; return; }
  // najbliższa boja (kąt Atlasa zaokrąglony do kroku boi)
  buoyAt(G, nearestBuoyIndex(G, G.theta), _p);
  const bd2 = (_p.x - px) ** 2 + (_p.y - py) ** 2;
  if (bd2 <= G.detectR * G.detectR) { G.detected = true; G.by = 'boja'; return; }
  const pr = detectionRange(T.patrolStrength, sig, 1);
  const pr2 = pr * pr;
  for (let i = 0; i < G.patrolN; i++) {
    patrolAt(G, i, _p);
    if ((_p.x - px) ** 2 + (_p.y - py) ** 2 <= pr2) { G.detected = true; G.by = 'patrol'; return; }
  }
}

/**
 * Krok straży (czas gry `dt`). `inp`: { R (promień granicy), x, y, vx, vy (Atlas względem gwiazdy), sig (sygnatura ×
 * osłona; 0 — niewykrywalny poza linią), alive (Atlas żyje), immobilized (zasilanie / silniki wyłączone albo kadłub
 * poniżej progu), fleetAlive (okręty straży żywe + wezwania w drodze), fleetNear (odległość najbliższego okrętu
 * straży [j.], Infinity — brak) }. Zwraca stan (zdarzenia — `G.events`).
 */
export function stepBorderGuard(G, dt, inp) {
  const T = G.tune;
  const h = dt > 0 ? dt : 0;
  G.clock += h;
  G.t += h;
  const R = Number(inp.R) || 0;
  G.R = R;
  layoutBuoys(G, R);
  const px = Number(inp.x) || 0;
  const py = Number(inp.y) || 0;
  const d = Math.sqrt(px * px + py * py);
  G.dist = d;
  G.depth = R - d;
  G.theta = Math.atan2(py, px);
  G.vr = d > 1e-9 ? ((Number(inp.vx) || 0) * px + (Number(inp.vy) || 0) * py) / d : 0;
  G.sig = Math.max(0, Number(inp.sig) || 0);
  stepChase(G, h, px, py);
  if (!G.blockade) { G.detected = false; G.detectR = 0; G.by = ''; return G.state; }
  if (inp.alive === false) { if (G.state !== GUARD_STATE.CALM) resetBorderGuard(G); return G.state; }
  detect(G, px, py, G.sig);
  const approaching = G.vr > T.approachVr;
  const turned = G.vr < -T.approachVr;
  // odwołanie (zawrócenie i odejście w głąb) — wspólne dla ostrzeżeń i przechwycenia
  if (turned && G.depth >= T.recallDepth) G.recallT += h; else G.recallT = 0;
  const recalled = G.recallT >= T.recallHoldSec;

  switch (G.state) {
    case GUARD_STATE.CALM:
      if (G.detected && approaching && G.depth <= T.warn1Belt) {
        enter(G, GUARD_STATE.WARN1, GUARD_EVT.WARN1);
        // przelot w jednym kroku (hipercruise, pęd warpa) — kaskada niżej w tym samym kroku
        if (G.depth <= T.warn2Belt) { enter(G, GUARD_STATE.WARN2, GUARD_EVT.WARN2); startChase(G, px, py); }
        if (G.depth < 0) beginIntercept(G);
      } else if (G.depth < 0 && G.detected) {
        // za okręgiem bez ostrzeżeń (wczytanie, teleport, zawracanie za linią) — od razu ostatnie ostrzeżenie
        enter(G, GUARD_STATE.WARN2, GUARD_EVT.WARN2);
        startChase(G, px, py);
      }
      break;
    case GUARD_STATE.WARN1:
      if (recalled) { toCalm(G); pushEvt(G, GUARD_EVT.CALM); break; }
      if (!G.detected) { G.lostT += h; if (G.lostT >= T.lostSec) { toCalm(G); pushEvt(G, GUARD_EVT.LOST); } break; }
      G.lostT = 0;
      if (!turned) G.pushT += h;
      if ((approaching && G.depth <= T.warn2Belt) || G.depth < 0 || G.pushT >= T.warn1Sec) {
        enter(G, GUARD_STATE.WARN2, GUARD_EVT.WARN2);
        startChase(G, px, py);
        if (G.depth < 0) beginIntercept(G);
      }
      break;
    case GUARD_STATE.WARN2:
      if (recalled) { toCalm(G); pushEvt(G, GUARD_EVT.CALM); break; }
      if (!G.detected) { G.lostT += h; if (G.lostT >= T.lostSec) { toCalm(G); pushEvt(G, GUARD_EVT.LOST); } break; }
      G.lostT = 0;
      if (approaching) G.pushT += h;
      if (G.depth < 0 || G.pushT >= T.warn2Sec) beginIntercept(G);
      break;
    case GUARD_STATE.INTERCEPT: {
      G.waveT += h;
      const near = Number.isFinite(inp.fleetNear) ? inp.fleetNear : Infinity;
      if (inp.immobilized && near <= T.seizeRange) G.seizeT += h; else G.seizeT = 0;
      if (G.seizeT >= T.seizeHoldSec) { enter(G, GUARD_STATE.SEIZED, GUARD_EVT.SEIZE); break; }
      if (recalled) { enter(G, GUARD_STATE.STANDDOWN, GUARD_EVT.STANDDOWN); break; }
      if (G.waveT >= T.waveArmSec && !((inp.fleetAlive | 0) > 0)) {
        G.wave++;
        G.waveT = 0;
        pushEvt(G, GUARD_EVT.WAVE);
      }
      break;
    }
    case GUARD_STATE.STANDDOWN:
      if (approaching && (G.depth <= T.warn2Belt || G.depth < 0)) {
        enter(G, GUARD_STATE.INTERCEPT, GUARD_EVT.REENGAGE);
        G.waveT = 0;
        startChase(G, px, py);
        break;
      }
      if (G.t >= T.standdownSec) { toCalm(G); pushEvt(G, GUARD_EVT.CALM); }
      break;
    case GUARD_STATE.SEIZED:
      // klej załatwia przejęcie i woła `resetBorderGuard`
      break;
    default:
      break;
  }
  return G.state;
}

function beginIntercept(G) {
  const wave = G.wave;
  enter(G, GUARD_STATE.INTERCEPT, GUARD_EVT.INTERCEPT);
  G.wave = Math.max(1, wave);
  G.waveT = 0;
}

/** Teksty łączności (napisy HUD; `G.factionName` — nadawca). */
export function guardMessage(G, code) {
  const R = G.reason ? ` — ${G.reason}` : '';
  switch (code) {
    case GUARD_EVT.WARN1: return `GRANICA UKŁADU ZAMKNIĘTA${R}. ZAWRÓĆ — BLOKADA`;
    case GUARD_EVT.WARN2: return 'OSTATNIE OSTRZEŻENIE: ZAWRÓĆ ALBO ZOSTANIESZ PRZECHWYCONY';
    case GUARD_EVT.INTERCEPT: return `PRZECHWYCENIE: ${guardWaveSize(G, G.wave)} OKRĘTÓW WYCHODZI Z WARPA — WYŁĄCZ NAPĘD I PODDAJ SIĘ`;
    case GUARD_EVT.WAVE: return `FALA ${G.wave}: ${guardWaveSize(G, G.wave)} OKRĘTÓW Z WARPA — BLOKADY NIE PRZEBIJESZ`;
    case GUARD_EVT.STANDDOWN: return 'KURS POTWIERDZONY — ODPROWADZAMY CIĘ OD GRANICY';
    case GUARD_EVT.CALM: return 'KURS POTWIERDZONY — KONIEC ALARMU';
    case GUARD_EVT.LOST: return 'STRAŻ GRANICZNA: KONTAKT UTRACONY';
    case GUARD_EVT.SEIZE: return `OKRĘT PRZEJĘTY — ODHOLOWANIE DO PORTU, KARA ${guardFine(G)} CR`;
    case GUARD_EVT.REENGAGE: return 'ZMIANA KURSU KU GRANICY — PRZECHWYCENIE';
    case GUARD_EVT.LIFTED: return 'BLOKADA ZDJĘTA — FLOTA ODLATUJE';
    default: return '';
  }
}

/** Ton komunikatu HUD dla zdarzenia ('warn' | 'status'). */
export function guardMessageTone(code) {
  return code === GUARD_EVT.CALM || code === GUARD_EVT.LOST || code === GUARD_EVT.STANDDOWN || code === GUARD_EVT.LIFTED ? 'status' : 'warn';
}

/** Migawka stanu (narzędzia, `ZoneDev.guard()`). */
export function guardSnapshot(G) {
  return {
    blockade: G.blockade, reason: G.reason, state: G.state, t: +G.t.toFixed(2), clock: +G.clock.toFixed(1),
    R: Math.round(G.R), dist: Math.round(G.dist), depth: Math.round(G.depth), vr: Math.round(G.vr),
    theta: +G.theta.toFixed(4), sig: +G.sig.toFixed(3), detected: G.detected, by: G.by, detectR: Math.round(G.detectR),
    pushT: +G.pushT.toFixed(2), recallT: +G.recallT.toFixed(2), lostT: +G.lostT.toFixed(2), seizeT: +G.seizeT.toFixed(2),
    wave: G.wave, waveT: +G.waveT.toFixed(2), waveSize: G.wave > 0 ? guardWaveSize(G, G.wave) : 0,
    buoys: G.buoyN, patrols: G.patrolN, chase: G.chaseIdx >= 0 ? { i: G.chaseIdx, mode: G.chaseMode, x: Math.round(G.chaseX), y: Math.round(G.chaseY) } : null,
    faction: G.faction, factionName: G.factionName, strength: G.strength
  };
}
