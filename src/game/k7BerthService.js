// src/game/k7BerthService.js
//
// AUTOMAT OBSŁUGI STANOWISK CAPITAL K-7 (2026-10-07) — gra swobodna, TYLKO OBRAZ I GAZ (sterowanie bez zmian:
// gracz nie jest przypinany, napęd zostaje jego; wyjątek — DOCIĄGANIE okrętu krótszego niż Atlas, niżej). Część
// CZYSTA: bez three, DOM i Core3D (testy node).
//
// Gdy statek gracza (Atlas albo kadłub, który mieści się na stanowisku) stoi na polu stanowiska capital dowolnej
// hali K-7 (pole `capture` z createK7Layout, prędkość < `settleSpeed`, kurs zgodny z kursem stanowiska albo
// odwrotny ±`angleTol`) przez `dwell` s, obsługa podpina się jak w automacie K-7 (K7_SERVICE_DOCK — wspólna
// sekwencja K7Docking / PortDocking / fabuły): zamki pola, ramiona paliwowe SCARA nad wlewy, złączki na wlewy, rygle
// (buch pary dookoła złączek), przepływ. Gdy statek ruszy (prędkość > `releaseSpeed` albo zjedzie z pola) — AWARYJNE
// ODPIĘCIE (K7_SERVICE_RELEASE): przepływ odcięty, krótki upust, rygle szybko (buch pary), złączki w górę, ramiona
// się składają, zamki od razu. Suwnic nie ma (2026-10-07).
//
// Pozy obsługi to STAN GRY w rejestrze kolidera (`collider.registry.halls[k].poses`: berthId → poza K-7) — z nich
// rysuje hala (HaloRingGame._portVisuals → hall.update) i biorą się źródła gazu (packHallDustFrame). Właściciel
// pozy: pole `owner` — K7_POSE_OWNER.story (fabuła: StoryGame._applyHallState) albo inny niepusty znacznik =
// CUDZA poza: automat jej nie dotyka i czeka, aż właściciel ją odda (owner = null). Wtedy statek musi najpierw
// zjechać z pola (`armed`) — inaczej po ODDOKUJ fabuły przewody podpięłyby się z powrotem; poza zostawiona przez
// właściciela niezwinięta (przerwana kampania) zwija się sekwencją odpięcia. Automat pisze `owner = 'auto'`, gdy
// obsługuje stanowisko, i null w spoczynku.
//
// REFLEKTORY PODEJŚCIA (decyzja użytkownika 2026-11-11): reflektor stanowiska (ściana tylna, snop wzdłuż stanowiska ku
// bramie) świeci przygaszony, póki stanowisko jest wolne, i rozjaśnia się sam, gdy statek gracza PODCHODZI: w pasie
// podejścia stanowiska (`layout.lanes` — od tyłu pola do fartucha za bramą G-01), dziobem albo rufą wzdłuż osi
// stanowiska, wolno i nie oddalając się ku bramie (`approachOn` — ścisły warunek włączenia, `approachOff` — luźny
// warunek trzymania: histereza, bez migotania na brzegu pasa). Pełną moc trzyma też postój, obsługa i stanowisko
// zajęte / zarezerwowane przez kogokolwiek (fabuła — `foreign`, ruch v2 — 'traffic'). Poziom 0…1 rośnie w `lightRise` s
// i gaśnie w `lightFall` s czasu KLATKI (`lightDt` — jak zegar migania soczewek: w pauzie i scenach fabuły światło
// dochodzi do celu, sam warunek stoi z grą); pole `approachLight` stanowiska w rejestrze hali (rec.berth) — obraz
// hali i światła pyłu hal mnożą moc reflektora przez k7ApproachSpotGain (haloPortK7Lights.js).
//
// DOCIĄGANIE ZAMKAMI POLA (prośba użytkownika 2026-12-04: krótszy okręt „też ma się dosuwać do słupków paliwowych”):
// okręt krótszy niż Atlas (Bellator) staje w doku tam, gdzie stawia go fabuła — koniec kadłuba przy końcu Atlasa od
// strony słupków (`k7BerthShift`, k7BerthFit.js), inaczej ramiona SCARA nie sięgają jego pancerza. Pole postoju takiego
// okrętu to pas od środka stanowiska do tego miejsca (± pole `capture`); po postoju zamki pola łapią kadłub (`tow`) i
// w krokach fizyki gracza (`applyK7BerthTow` — po całkowaniu, jak StoryGame.applyPlayerLock) dociągają go do miejsca
// i prostują kurs, potem idzie zwykłe podpięcie. Ręczne sterowanie gracza (ciąg, obrót) zrywa dociąganie — awaryjne
// odpięcie jak przy ruszeniu z doku. Atlas i dłuższe — jak dawniej (bez dociągania, pole przy środku stanowiska).
//
// Czas: dt gry (pauza i sceny fabuły = 0 — obsługa stoi jak symulacja). Zero alokacji na krok.
import {
  K7_SERVICE_DOCK, K7_SERVICE_KEYS, K7_SERVICE_RELEASE, k7AngleDelta, k7ServiceConnectPose, k7ServiceDisconnectPose
} from '../3d/haloRing/haloPortK7Layout.js';
import { gameToHall, gameVecToHall, hallToGameAffine } from './hallDustInput.js';
import { k7BerthShift, k7BerthShiftDir } from './k7BerthFit.js';

const DEG = Math.PI / 180;

/** Znaczniki właściciela pozy obsługi (pole `owner` pozy w rejestrze hali). */
export const K7_POSE_OWNER = Object.freeze({ story: 'story', auto: 'auto' });

/** Strojenie automatu (na żywo: window.K7ServiceTune). Prędkości [j/s], czasy [s], kąty [rad]. */
export const K7_SERVICE_TUNE = {
  enabled: true,
  dwell: 2,                 // postój na polu przed podpięciem
  settleSpeed: 25,          // postój: prędkość poniżej
  settleSpin: 0.07,         // postój: obrót poniżej [rad/s]
  angleTol: 12 * DEG,       // kurs: zgodny z kursem stanowiska albo odwrotny
  releaseSpeed: 45,         // obsługiwany statek: odpięcie powyżej
  leaveMargin: 80,          // obsługiwany statek: zapas pola [j.] (bez drgania na brzegu)
  leaveAngle: 8 * DEG,      // obsługiwany statek: zapas kursu
  minLength: 520,           // kadłub krótszy to nie okręt kapitałowy (klasa zbiorników `capital`, fuelTanks.js)
  // Dociąganie zamkami pola okrętu krótszego niż Atlas: prędkość [j/s] i przyspieszenie [j/s²] wzdłuż drogi, obrót
  // [rad/s] i jego przyspieszenie [rad/s²], tolerancja miejsca [j.] i kursu [rad] (bliżej — bez dociągania).
  tow: true,
  towSpeed: 80,
  towAccel: 30,
  towTurn: 8 * DEG,
  towTurnAccel: 6 * DEG,
  towTol: 4,
  towAngleTol: 0.5 * DEG,
  // Reflektory podejścia: włączenie (ścisłe) i trzymanie (luźne). across — zapas pasa w poprzek [j.], back / front —
  // zapas wzdłuż pasa za polem / za końcem pasa przed bramą [j.], angle — kurs względem osi stanowiska (zgodny albo
  // odwrotny), speed — prędkość [j/s], away — prędkość ku bramie (oddalanie) [j/s].
  approachLights: true,
  approachOn: { across: 0, back: 0, front: 0, angle: 25 * DEG, speed: 500, away: 60 },
  approachOff: { across: 250, back: 300, front: 600, angle: 40 * DEG, speed: 700, away: 180 },
  lightRise: 0.7,           // poziom reflektora 0 → 1 [s] (czas klatki)
  lightFall: 2.5            // 1 → 0 [s]
};

// Sekwencje obsługi: wspólne z K7Docking, PortDocking i fabułą (haloPortK7Layout.js).
export { K7_SERVICE_DOCK, K7_SERVICE_RELEASE };
const KEYS = K7_SERVICE_KEYS;

/** Stany automatu stanowiska. */
export const K7_SERVICE_STATE = Object.freeze({ idle: 0, settle: 1, dock: 2, docked: 3, release: 4, foreign: 5, tow: 6 });
export const K7_SERVICE_STATE_NAMES = Object.freeze(['idle', 'settle', 'dock', 'docked', 'release', 'foreign', 'tow']);
const ST = K7_SERVICE_STATE;

/** Lampka stanowiska z automatu: 0 wolne, 1 zarezerwowane (postój na polu), 2 zajęte (obsługa). */
export const K7_SERVICE_LAMP = Object.freeze({ free: 0, reserved: 1, occupied: 2 });

/** Warunek statku na polu: 0 brak, 1 „trzyma” (obsługiwany może zostać), 2 „stoi” (postój do podpięcia). */
const COND_NONE = 0;
const COND_STAY = 1;
const COND_SETTLE = 2;

/**
 * Stan automatu dla jednego ringu (rejestr kolidera: `registry.halls` — wszystkie hale K-7 kompleksów).
 * Pozy z rejestru (te same obiekty, które rysuje hala i czyta wejście pyłu).
 */
export function createK7BerthService(registry) {
  const halls = (registry?.halls || []).map((owner) => ({
    owner,
    berths: owner.layout.berths.filter((b) => b.size === 'CAPITAL').map((b) => {
      const ca = Math.cos(b.angle);
      const sa = Math.sin(b.angle);
      // Pas podejścia (layout.lanes): oś g = −oś stanowiska (od pola ku bramie), u — położenie wzdłuż g od środka pola.
      const lane = (owner.layout.lanes || []).find((v) => v.berthId === b.id) || null;
      let uMin = -b.length * 0.5;
      let uMax = b.length * 0.5;
      let laneHalf = b.width * 0.5;
      if (lane) {
        const u0 = -((lane.x - b.x) * ca + (lane.z0 - b.z) * sa);
        const u1 = -((lane.x - b.x) * ca + (lane.z1 - b.z) * sa);
        uMin = Math.min(u0, u1);
        uMax = Math.max(u0, u1);
        laneHalf = lane.width * 0.5;
      }
      return {
        id: b.id,
        berth: b,
        // pole w osiach stanowiska (jak PortDocking.eligibility: halfWidth wzdłuż x układu stanowiska)
        ca,
        sa,
        tolAlong: Math.abs(ca) > 0.5 ? b.capture.halfWidth : b.capture.halfLength,
        tolAcross: Math.abs(ca) > 0.5 ? b.capture.halfLength : b.capture.halfWidth,
        // pas podejścia w osiach stanowiska: oś pasa (wzdłuż osi stanowiska) przez (laneX0, b.z), zakres u, pół szerokości
        laneX0: lane ? lane.x : b.x,
        uMin,
        uMax,
        laneHalf,
        // miejsce okrętu krótszego niż Atlas: przesunięcie wzdłuż z huba ku słupkom (+1 / −1)
        shiftDir: k7BerthShiftDir(b),
        // dociąganie zamkami pola: statek, cel (x, z, kurs w hubie), prowadzona poza statku w hubie, prędkość drogi,
        // prędkość obrotu, koniec, zerwanie (ręczne sterowanie)
        towShip: null,
        towX: 0,
        towZ: 0,
        towA: 0,
        towHx: 0,
        towHz: 0,
        towHa: 0,
        towV: 0,
        towW: 0,
        towDone: false,
        towBroken: false,
        state: ST.idle,
        t: 0,
        armed: true,
        from: { clamp: 0, extension: 0, seat: 0, lock: 0, flow: 0, vent: 0 },
        lamp: K7_SERVICE_LAMP.free,
        approach: false,
        // poziom reflektora podejścia: NaN — przed pierwszym krokiem (pierwszy krok bierze cel od razu: tło menu i
        // ekran ładowania widzą pełną moc jak dawniej — `approachLight` niezapisane — a gra startuje w stanie stanowisk)
        light: NaN
      };
    })
  }));
  return {
    halls,
    aff: { p0x: 0, p0y: 0, ax: 1, ay: 0, bx: 0, by: 1 },
    stats: { settle: 0, dock: 0, docked: 0, release: 0, foreign: 0, approach: 0, tow: 0 }
  };
}

// Statki w układzie hali (bufor modułu: najwyżej MAX_SHIPS na krok).
const MAX_SHIPS = 4;
const _sx = new Float64Array(MAX_SHIPS);
const _sz = new Float64Array(MAX_SHIPS);
const _sa = new Float64Array(MAX_SHIPS);
const _sv = new Float64Array(MAX_SHIPS);
const _sw = new Float64Array(MAX_SHIPS);
const _sl = new Float64Array(MAX_SHIPS);
const _sb = new Float64Array(MAX_SHIPS);
const _svx = new Float64Array(MAX_SHIPS);
const _svz = new Float64Array(MAX_SHIPS);
const _ssh = new Float64Array(MAX_SHIPS);   // przesunięcie miejsca (okręt krótszy niż Atlas) [j.]
const _si = new Int32Array(MAX_SHIPS);      // indeks na liście `ships`
const _h = { x: 0, z: 0 };
const _d = { x: 0, z: 0 };

function num(v, d = 0) {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
}

/** Odchyłka kursu statku od osi stanowiska — zgodnego albo odwrotnego [rad, 0..π/2]. */
export function k7BerthHeadingError(shipHubAngle, berthAngle) {
  const d = Math.abs(k7AngleDelta(shipHubAngle, berthAngle));
  return Math.min(d, Math.PI - d);
}

// Warunek statku `i` na polu stanowiska. Pole: środek stanowiska ± capture, a okręt krótszy niż Atlas — pas od środka
// do jego miejsca przy słupkach (najbliższy punkt odcinka). `towing` — dociąganie zamkami pola: prędkość i obrót
// prowadzi automat, liczy się tylko pole i kurs z zapasem.
function shipCond(rec, i, T, serviced, towing = false) {
  const b = rec.berth;
  const len = _sl[i];
  if (!(len <= b.maxLength && _sb[i] <= b.maxBeam && len >= T.minLength)) return COND_NONE;
  const dx = _sx[i] - b.x;
  let dz = _sz[i] - b.z;
  const sh = _ssh[i];
  if (sh > 0) dz -= rec.shiftDir * Math.min(sh, Math.max(0, dz * rec.shiftDir));
  const along = Math.abs(dx * rec.ca + dz * rec.sa);
  const across = Math.abs(-dx * rec.sa + dz * rec.ca);
  const err = k7BerthHeadingError(_sa[i], b.angle);
  if (!towing && along <= rec.tolAlong && across <= rec.tolAcross && err <= T.angleTol
    && _sv[i] < T.settleSpeed && _sw[i] < T.settleSpin) return COND_SETTLE;
  if (!serviced) return COND_NONE;
  const m = T.leaveMargin;
  if (along <= rec.tolAlong + m && across <= rec.tolAcross + m && err <= T.angleTol + T.leaveAngle
    && (towing || _sv[i] <= T.releaseSpeed)) return COND_STAY;
  return COND_NONE;
}

// Dociąganie zamkami pola statku `i` (okręt krótszy niż Atlas) po postoju: cel — miejsce przy słupkach na osi
// stanowiska, kurs stanowiska albo odwrotny (bliższy). Zwraca false, gdy statek już tam stoi (od razu podpięcie).
function startTow(rec, i, ships, T) {
  const sh = _ssh[i];
  if (T.tow === false || !(sh > 0)) return false;
  const b = rec.berth;
  const tx = b.x;
  const tz = b.z + rec.shiftDir * sh;
  const ta = Math.abs(k7AngleDelta(_sa[i], b.angle)) <= Math.PI * 0.5 ? b.angle : b.angle + Math.PI;
  const dx = tx - _sx[i];
  const dz = tz - _sz[i];
  if (dx * dx + dz * dz <= T.towTol * T.towTol && Math.abs(k7AngleDelta(ta, _sa[i])) <= T.towAngleTol) return false;
  rec.towShip = ships[_si[i]];
  rec.towX = tx;
  rec.towZ = tz;
  rec.towA = ta;
  rec.towHx = _sx[i];
  rec.towHz = _sz[i];
  rec.towHa = _sa[i];
  rec.towV = 0;
  rec.towW = 0;
  rec.towDone = false;
  rec.towBroken = false;
  return true;
}

function endTow(rec) {
  rec.towShip = null;
  rec.towDone = false;
  rec.towBroken = false;
}

// Poza w czasie dociągania: same zamki pola (okno `clamp` podpinania), reszta jak w `from`.
function towPose(t, from, pose) {
  k7ServiceDockPose(Math.min(t, K7_SERVICE_DOCK.clamp[1]), from, pose);
  for (let k = 0; k < KEYS.length; k++) {
    const key = KEYS[k];
    if (key === 'clamp' || key === 'vent') continue;
    const f = Math.min(1, Math.max(0, num(from[key])));
    if (pose[key] !== f) pose[key] = f;
  }
}

/**
 * Statek `i` podchodzi do stanowiska `rec` (reflektor podejścia): mieści się na stanowisku, leży w pasie podejścia
 * (w poprzek ≤ pół pasa + across, wzdłuż od tyłu pola − back do końca pasa za bramą + front), kurs wzdłuż osi
 * stanowiska (zgodny albo odwrotny ± angle), prędkość ≤ speed i nie oddala się ku bramie szybciej niż away.
 * `L` — próg włączenia albo trzymania (K7_SERVICE_TUNE.approachOn / approachOff).
 */
function shipApproach(rec, i, T, L) {
  const b = rec.berth;
  const len = _sl[i];
  if (!(len <= b.maxLength && _sb[i] <= b.maxBeam && len >= T.minLength)) return false;
  const dx = _sx[i] - rec.laneX0;
  const dz = _sz[i] - b.z;
  const across = Math.abs(-dx * rec.sa + dz * rec.ca);
  if (across > rec.laneHalf + L.across) return false;
  const u = -(dx * rec.ca + dz * rec.sa);
  if (u < rec.uMin - L.back || u > rec.uMax + L.front) return false;
  if (k7BerthHeadingError(_sa[i], b.angle) > L.angle) return false;
  if (_sv[i] > L.speed) return false;
  // prędkość wzdłuż osi pasa ku bramie (g = −oś stanowiska): oddalanie się od stanowiska
  const away = -(_svx[i] * rec.ca + _svz[i] * rec.sa);
  return away <= L.away;
}

function isStowed(pose) {
  for (let k = 0; k < KEYS.length; k++) if (num(pose[KEYS[k]]) > 1e-4) return false;
  return true;
}

function capture(rec, pose) {
  for (let k = 0; k < KEYS.length; k++) rec.from[KEYS[k]] = Math.min(1, Math.max(0, num(pose[KEYS[k]])));
  rec.t = 0;
}

function stow(pose) {
  for (let k = 0; k < KEYS.length; k++) if (pose[KEYS[k]] !== 0) pose[KEYS[k]] = 0;
}

/** Poza podpinania w chwili t (od pozy `from` — także przerwanego odpięcia). */
export function k7ServiceDockPose(t, from, out) {
  return k7ServiceConnectPose(K7_SERVICE_DOCK, t, from, out);
}

/** Poza awaryjnego odpięcia w chwili t (od pozy `from`). Upust tylko z zaryglowanych przewodów. */
export function k7ServiceReleasePose(t, from, out) {
  return k7ServiceDisconnectPose(K7_SERVICE_RELEASE, t, from, out);
}

function setConnected(pose) {
  for (let k = 0; k < KEYS.length; k++) {
    const key = KEYS[k];
    const v = key === 'vent' ? 0 : 1;
    if (pose[key] !== v) pose[key] = v;
  }
}

// Poziom reflektora podejścia ku celowi (narasta w lightRise, gaśnie w lightFall [s]) → pole stanowiska w rejestrze.
function stepApproachLight(rec, lightDt, T) {
  const b = rec.berth;
  const target = T.approachLights === false ? 1
    : (rec.approach || (rec.state !== ST.idle) || b.occupied || b.reserved) ? 1 : 0;
  let v = rec.light;
  if (!(v === v)) v = target;
  else if (v < target) v = Math.min(target, v + lightDt / Math.max(1e-3, T.lightRise));
  else if (v > target) v = Math.max(target, v - lightDt / Math.max(1e-3, T.lightFall));
  rec.light = v;
  if (b.approachLight !== v) b.approachLight = v;
}

/**
 * Krok automatu jednego ringu. dt — czas gry [s] (0 = stoi), place — umieszczenie ringu w grze (kolider:
 * `collider.place`), ships — statki graczy (pos, vel, angle, angVel, w, h; null / martwe pomijane), count — ile
 * z listy, lightDt — czas klatki [s] dla poziomu reflektorów podejścia (domyślnie dt; pauza nie zatrzymuje światła).
 * Pisze pozy rejestru, `rec.lamp` i poziom reflektora podejścia stanowiska (`berth.approachLight`); zwraca svc.stats.
 */
export function stepK7BerthService(svc, dt, place, ships, count = ships ? ships.length : 0, T = K7_SERVICE_TUNE, lightDt = dt) {
  const step = dt > 0 ? dt : 0;
  const ldt = lightDt > 0 ? Math.min(0.25, lightDt) : 0;
  const st = svc.stats;
  st.settle = 0; st.dock = 0; st.docked = 0; st.release = 0; st.foreign = 0; st.approach = 0; st.tow = 0;
  const aff = svc.aff;
  const n0 = Math.min(MAX_SHIPS, count | 0);
  for (let hi = 0; hi < svc.halls.length; hi++) {
    const H = svc.halls[hi];
    const owner = H.owner;
    const poses = owner.poses;
    if (!poses) continue;
    // statki w układzie tej hali
    let n = 0;
    if (T.enabled && place && owner.frame) {
      hallToGameAffine(place, owner.frame, aff);
      for (let i = 0; i < n0; i++) {
        const s = ships[i];
        if (!s || s.dead || s.destroyed) continue;
        const px = num(s.pos ? s.pos.x : s.x, NaN);
        const py = num(s.pos ? s.pos.y : s.y, NaN);
        if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
        gameToHall(aff, px, py, _h);
        const a = num(s.angle);
        gameVecToHall(aff, Math.cos(a), Math.sin(a), _d);
        _sx[n] = _h.x;
        _sz[n] = _h.z;
        _sa[n] = Math.atan2(_d.z, _d.x);
        const vx = num(s.vel ? s.vel.x : s.vx);
        const vy = num(s.vel ? s.vel.y : s.vy);
        _sv[n] = Math.sqrt(vx * vx + vy * vy);
        gameVecToHall(aff, vx, vy, _d);
        _svx[n] = _d.x;
        _svz[n] = _d.z;
        _sw[n] = Math.abs(num(s.angVel));
        _sl[n] = num(s.w);
        _sb[n] = num(s.h);
        _ssh[n] = k7BerthShift(_sl[n]);
        _si[n] = i;
        n++;
      }
    }
    for (let bi = 0; bi < H.berths.length; bi++) {
      const rec = H.berths[bi];
      const pose = poses.get(rec.id);
      if (!pose) continue;
      // podejście (reflektor stanowiska) — niezależnie od właściciela pozy; histereza: włączenie ścisłe, trzymanie luźne
      let appr = false;
      const AL = rec.approach ? T.approachOff : T.approachOn;
      for (let i = 0; i < n && !appr; i++) appr = shipApproach(rec, i, T, AL);
      rec.approach = appr;
      if (appr) st.approach++;
      // cudza poza (fabuła): bez zapisu; po oddaniu statek musi najpierw zjechać z pola
      if (pose.owner && pose.owner !== K7_POSE_OWNER.auto) {
        rec.state = ST.foreign;
        rec.t = 0;
        rec.armed = false;
        endTow(rec);
        st.foreign++;
        stepApproachLight(rec, ldt, T);
        continue;
      }
      if (rec.state === ST.foreign) {
        rec.state = ST.idle;
        if (!isStowed(pose)) { capture(rec, pose); rec.state = ST.release; }
      }
      const towing = rec.state === ST.tow;
      const serviced = towing || rec.state === ST.dock || rec.state === ST.docked;
      let cond = COND_NONE;
      let ci = -1;
      for (let i = 0; i < n && cond < COND_SETTLE; i++) {
        // dociąganie: tylko statek, który zamki pola trzymają
        if (towing && ships[_si[i]] !== rec.towShip) continue;
        const c = shipCond(rec, i, T, serviced, towing);
        if (c > cond) { cond = c; ci = i; }
      }
      switch (rec.state) {
        case ST.idle:
          if (cond === COND_NONE) rec.armed = true;
          else if (cond === COND_SETTLE && rec.armed) { rec.state = ST.settle; rec.t = 0; }
          break;
        case ST.settle:
          if (cond !== COND_SETTLE) { rec.state = ST.idle; rec.t = 0; break; }
          rec.t += step;
          if (rec.t >= T.dwell) {
            capture(rec, pose);
            // okręt krótszy niż Atlas: zamki pola najpierw dociągają go do miejsca przy słupkach
            rec.state = ci >= 0 && startTow(rec, ci, ships, T) ? ST.tow : ST.dock;
          }
          break;
        case ST.tow:
          if (rec.towBroken || cond === COND_NONE) { endTow(rec); capture(rec, pose); rec.state = ST.release; rec.armed = true; break; }
          rec.t += step;
          towPose(rec.t, rec.from, pose);
          if (rec.towDone && rec.t >= K7_SERVICE_DOCK.clamp[1]) { endTow(rec); capture(rec, pose); rec.state = ST.dock; }
          break;
        case ST.dock:
          if (cond === COND_NONE) { capture(rec, pose); rec.state = ST.release; rec.armed = true; break; }
          rec.t += step;
          k7ServiceDockPose(rec.t, rec.from, pose);
          if (rec.t >= K7_SERVICE_DOCK.end) { rec.state = ST.docked; rec.t = 0; }
          break;
        case ST.docked:
          if (cond === COND_NONE) { capture(rec, pose); rec.state = ST.release; rec.armed = true; break; }
          setConnected(pose);
          break;
        default:
          break;
      }
      if (rec.state === ST.release) {
        rec.t += step;
        k7ServiceReleasePose(rec.t, rec.from, pose);
        if (rec.t >= K7_SERVICE_RELEASE.end) { rec.state = ST.idle; rec.t = 0; }
      }
      if (rec.state === ST.idle || rec.state === ST.settle) stow(pose);
      pose.owner = rec.state === ST.idle ? null : K7_POSE_OWNER.auto;
      rec.lamp = rec.state === ST.dock || rec.state === ST.docked || rec.state === ST.release || rec.state === ST.tow
        ? K7_SERVICE_LAMP.occupied
        : rec.state === ST.settle ? K7_SERVICE_LAMP.reserved : K7_SERVICE_LAMP.free;
      if (rec.state === ST.settle) st.settle++;
      else if (rec.state === ST.dock) st.dock++;
      else if (rec.state === ST.docked) st.docked++;
      else if (rec.state === ST.release) st.release++;
      else if (rec.state === ST.tow) st.tow++;
      stepApproachLight(rec, ldt, T);
    }
  }
  return st;
}

/**
 * DOCIĄGANIE ZAMKAMI POLA — krok fizyki gracza (index.html, physicsStep: po całkowaniu ruchu, po
 * StoryGame.applyPlayerLock). Stanowisko w stanie `tow` prowadzi pozę statku `ship` (pozycja, kurs, prędkość — jak
 * zamek fabuły) do miejsca przy słupkach: droga z rozbiegiem i hamowaniem (`towSpeed`, `towAccel`), kurs do osi
 * stanowiska (`towTurn`, `towTurnAccel`). `manual` — gracz steruje ręcznie: dociąganie się zrywa (automat w następnej
 * klatce — awaryjne odpięcie), statek leci dalej z prędkością dociągania. `place` — umieszczenie ringu (kolider).
 * Zwraca true, gdy prowadził pozę. Bez alokacji.
 */
export function applyK7BerthTow(svc, place, ship, dt, manual = false, T = K7_SERVICE_TUNE) {
  if (!svc || !place || !ship || !(dt > 0)) return false;
  for (let hi = 0; hi < svc.halls.length; hi++) {
    const H = svc.halls[hi];
    for (let bi = 0; bi < H.berths.length; bi++) {
      const rec = H.berths[bi];
      if (rec.state !== ST.tow || rec.towShip !== ship || rec.towDone || rec.towBroken) continue;
      if (manual || ship.dead || ship.destroyed || !ship.pos || !H.owner.frame) { rec.towBroken = true; return false; }
      const aff = svc.aff;
      hallToGameAffine(place, H.owner.frame, aff);
      // droga: prędkość z rozbiegiem, hamowanie przed celem (v² = 2·a·d)
      const dx = rec.towX - rec.towHx;
      const dz = rec.towZ - rec.towHz;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const a = Math.max(1e-3, T.towAccel);
      const v = Math.max(0, Math.min(T.towSpeed, rec.towV + a * dt, Math.sqrt(2 * a * dist) + 0.5));
      const ds = Math.min(dist, v * dt);
      let vx = 0, vz = 0;
      if (dist > 1e-9) {
        vx = dx / dist * ds;
        vz = dz / dist * ds;
        rec.towHx += vx;
        rec.towHz += vz;
        vx /= dt;
        vz /= dt;
      }
      rec.towV = ds / dt;
      // kurs: obrót z rozbiegiem i hamowaniem do osi stanowiska
      const err = k7AngleDelta(rec.towA, rec.towHa);
      const aw = Math.max(1e-4, T.towTurnAccel);
      const w = Math.min(T.towTurn, rec.towW + aw * dt, Math.sqrt(2 * aw * Math.abs(err)) + 0.002);
      const turn = Math.max(-w * dt, Math.min(w * dt, err));
      rec.towHa += turn;
      rec.towW = Math.abs(turn) / dt;
      const done = dist - ds < 0.05 && Math.abs(err - turn) < 1e-4;
      if (done) {
        rec.towHx = rec.towX;
        rec.towHz = rec.towZ;
        rec.towHa = rec.towA;
        rec.towDone = true;
        vx = 0;
        vz = 0;
      }
      // hub → gra: punkt p0 + a·x + b·z, wektory bez p0
      const gx = aff.p0x + aff.ax * rec.towHx + aff.bx * rec.towHz;
      const gy = aff.p0y + aff.ay * rec.towHx + aff.by * rec.towHz;
      const cx = Math.cos(rec.towHa);
      const sz = Math.sin(rec.towHa);
      ship.pos.x = gx;
      ship.pos.y = gy;
      ship.x = gx;
      ship.y = gy;
      ship.angle = Math.atan2(aff.ay * cx + aff.by * sz, aff.ax * cx + aff.bx * sz);
      ship.angVel = 0;
      if (ship.vel) {
        ship.vel.x = done ? 0 : aff.ax * vx + aff.bx * vz;
        ship.vel.y = done ? 0 : aff.ay * vx + aff.by * vz;
      }
      return true;
    }
  }
  return false;
}

/**
 * Lampki stanowisk hali `hallIndex` z automatu: `berths` — stanowiska RYSOWANEJ hali (hall.layout.berths, te same
 * obiekty co `hall.berthMap`). Pomija stanowiska cudzej pozy (fabuła ustawia swoje sama). Zwraca true, gdy coś
 * zmienił — wtedy hall.setBerthLamps().
 */
export function syncK7BerthLamps(svc, hallIndex, berths) {
  const H = svc.halls[hallIndex];
  if (!H || !berths) return false;
  let changed = false;
  for (let bi = 0; bi < H.berths.length; bi++) {
    const rec = H.berths[bi];
    if (rec.state === ST.foreign) continue;
    let b = null;
    for (let j = 0; j < berths.length; j++) if (berths[j].id === rec.id) { b = berths[j]; break; }
    if (!b) continue;
    const occ = rec.lamp === K7_SERVICE_LAMP.occupied ? 'player' : null;
    const res = rec.lamp >= K7_SERVICE_LAMP.reserved ? 'player' : null;
    // Wolny automat nie zdejmuje cudzych znaczników — statek ruchu v2 przy stanowisku ('traffic', E6) pisze gra
    // z bańki ruchu i ona go zdejmuje.
    if (rec.lamp === K7_SERVICE_LAMP.free && b.occupied !== 'player' && b.reserved !== 'player'
      && (b.occupied || b.reserved)) continue;
    if (b.occupied !== occ || b.reserved !== res) { b.occupied = occ; b.reserved = res; changed = true; }
  }
  return changed;
}

/**
 * Stan stanowiska (diagnostyka, skrypty gry): { state, t, armed, lamp, approach, light, tow } albo null; `tow` —
 * dociąganie zamkami pola: { x, z, angle, done } (cel w hubie) albo null.
 */
export function k7BerthServiceState(svc, hallIndex, berthId) {
  const rec = svc?.halls?.[hallIndex]?.berths?.find((r) => r.id === berthId);
  return rec ? {
    state: K7_SERVICE_STATE_NAMES[rec.state], t: rec.t, armed: rec.armed, lamp: rec.lamp, approach: rec.approach, light: rec.light,
    tow: rec.state === ST.tow ? { x: rec.towX, z: rec.towZ, angle: rec.towA, done: rec.towDone } : null
  } : null;
}
