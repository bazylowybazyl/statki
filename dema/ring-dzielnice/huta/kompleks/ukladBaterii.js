// HUTA — BATERIA TRZECH PIECÓW: UKŁAD (czyste liczby, bez three i DOM; testy: tests/hutaBateria.test.mjs).
//
// Etap U budowy baterii (`.tmp/huta/bateria/RAMY.md`, `STAN.md`; projekt `.tmp/huta/kompleks/bateria/PROJEKT-bateria.md`).
// Układ odniesienia jak `kompleks/uklad.js`: x wzdłuż ringu, z = v (w przestrzeń), y = K-7 (płaszczyzna gry 116). Jeden
// kocioł (`uklad.js`) zostaje bez zmian — ten moduł go nie dotyka, tylko z niego bierze stałe.
//
// RAMKI. RAMKA LINII (`LINIA_B`: dawne XC / ZC jednego kotła) — początek układu linii, rękawa, walcowni, dzielenia
// i hali (wszystko liczy dalej we własnym układzie, przesunięte o (XL, ZL)). RAMKI KOMÓR (`KOTLY`) — środek każdego
// kotła; wnętrze komory liczy w swoim układzie jak dziś. Kotły stoją w rzędzie W POPRZEK linii (wzdłuż z), wszystkie
// cofnięte o 250 j. od początku ramki linii (x −250 w układzie linii), rozstaw 1 800 j. (decyzja D-3 sesji prowadzącej;
// sprawdzenie na geometrii — test „bateria/kotły”: pomosty `KOMORA.deck` stykają się bez przenikania, cała bryła kotła
// z wyposażeniem pomostu, nogami, stopami, zastrzałami, pionem gazu i rurą żużla mieści się w pasie |z| ≤ 900 swojego
// kotła). Zatoki taśm wszystkich kotłów od zachodu (−x), jak dziś.
//
// DROGA METALU: rura pola z gardzieli każdego kotła (kołnierz pod dyszą jak dziś, kolano R 90 w poziom na wysokości
// `SPUST.y`) do KOLEKTORA tuż przed dzisiejszym kolanem wylewki (walczak wzdłuż x 600…735, z 0), dalej dzisiejsza
// warga, zawór, struga i rękaw bez zmian. Rura K-S biegnie prosto w +x (dzisiejsza droga wydłużona o 250 j.), rury
// kotłów bocznych wychodzą spod naczynia w strefie wolnej od nóg i zastrzałów (kierunek 15° od osi x ku linii —
// między nogą 50° / 310° a pionem rury żużla 37,5°), za obrysem nóg łukiem R 200 skręcają w oś x 670 i dochodzą do
// boku kolektora. Każda gałąź ma zawór przy kolektorze. Prześwity liczone na geometrii brył (`przeswityRury`).
//
// STRONA RUDY: trzy stanowiska bez obrotu w rzędzie wzdłuż x (S-A → K-N glin, S-B → K-S stal, S-C → K-P miedź) co
// 2 100 j. (platformy 2 020 j., szpara 80 j.), nabrzeże v 9 950, pirsy do v 11 950, statek przy pirsie dziobem do
// ringu. PAS DOKOWY wzdłuż ringu v 12 990 ± 360: statek jedzie pasem, na wprost swojego pirsu obraca się o 90° w
// miejscu (okrąg obrysu 1 800 × 720: r 969) i dochodzi do nabrzeża (1 960 j.). Taśmy: od muru zasieku łamaną z łukami
// R 220 do wlotu zatoki swojego kotła (opcja `tail.via` geometrii stanowiska — domyślnie wyłączona), bez skrzyżowań:
// S-A najdalej na północ (prosto L), S-B i S-C zawracają (północ, wschód, południe, wschód) zagnieżdżone.
//
// ZAKŁAD: hala z linią jak dziś (pokład 940 j. pod płaszczyzną gry), płyty pokładu tylko pod tym, co stoi; skład K przy
// rzędzie zewnętrznym (wydawanie od strony rzędu), tor kasety od końca WYJAZD na wschód za tunel i na północ do składu;
// skład R na południe od hali jak dziś względem linii; trzy kominy w rzędzie ze skrzyniami filtrów i wentylatorami,
// wspólny separator (walczak rozdzielacza) i trzy zbiorniki oparu na płycie między kotłem K-P a składem R; rury
// zbiorcze gazu z pionów trzech kotłów biegną pod pokładem do separatora.
import { KOMORA, filletPath, pathSample } from '../wytop/geometria.js';
import { DOK_ZUZLA, DROGA, HALA, NACZYNIE, POMOST, SPUST, legAt, slagDockFrame } from '../formowanie/geometria.js';
import { PRZETOP } from '../dzielenie/geometria.js';
import { createStationGeometry } from '../ruda/geometria.js';
import { GRAIN } from '../ruda/rudy.js';
import { TUNE as RUDA_TUNE } from '../ruda/stanowisko.js';
import { HALA_K, KOMPLEKS, MAGAZYN, ODBIOR, PRZETOP_K, drawZ } from './uklad.js';
import { KOMIN, STACK_ABOVE, WIATR } from './komin.js';
import { H_SCENY, PANEL_PX, TOP_ROLL, frameTop, projectTop } from './widoki.js';
import { KOLIZJE, bayEnvelope, circlePoly, convexHull, growRect, rectPoints, stackSolidPoints, vesselOutlineAt, vesselSolidPoints } from './kolizje.js';

const DEG = Math.PI / 180;
const YK = KOMPLEKS.YK;
const LIFT = KOMPLEKS.LIFT;

// ---------------------------------------------------------------------------
// RAMKI
const XL = 6090;
/**
 * ZL: pomost K-N (`KOMORA.deck.z0` −900 od środka kotła) 50 j. za licem rzędu zewnętrznego (v 6 300) — ZL − 1 800 − 900
 * = 6 350. Bliżej rzędu nie wolno (pomost w rzędzie), dalej — wszystko rośnie w stronę autostrady (taśma S-A dłuższa,
 * skład R i kominy bliżej v 14 000).
 */
const ZL = 9050;
/** Rozstaw kotłów w poprzek linii [j.] (D-3) i cofnięcie rzędu kotłów od początku ramki linii [j.]. */
export const ROZSTAW = 1800;
export const COFNIECIE = 250;
/** Przesunięcie ramki linii baterii względem ramki linii jednego kotła (`uklad.js` XC, ZC) — dla stałych linii. */
const SX = XL - KOMPLEKS.XC;
const SZ = ZL - KOMPLEKS.ZC;
export const LINIA_B = Object.freeze({ x: XL, z: ZL, sx: SX, sz: SZ });

/**
 * KOTŁY w kolejności od ringu: numer pieca (D-4), metal (napis atlasu — `METAL_NAMES`: 0 STAL, 1 MIEDŹ, 2 GLIN), położenie
 * w ramce linii (dx, dz) i w kompleksie (x, z).
 */
export const KOTLY = Object.freeze([
  ['K-N', 1, 'GLIN', 2, -ROZSTAW],
  ['K-S', 2, 'STAL', 0, 0],
  ['K-P', 3, 'MIEDŹ', 1, ROZSTAW]
].map(([id, numer, metal, metalIdx, dz], i) => Object.freeze({ id, i, numer, metal, metalIdx, dx: -COFNIECIE, dz, x: XL - COFNIECIE, z: ZL + dz })));

/** Hala z linią w układzie kompleksu (pokład hali — element formowania, jak dziś, przesunięty z ramką linii). */
export const HALA_B = Object.freeze({
  x0: HALA.deck.x0 + XL, x1: HALA.deck.x1 + XL, z0: HALA.deck.z0 + ZL, z1: HALA.deck.z1 + ZL, deckY: HALA_K.deckY, thick: HALA_K.thick
});
const DECK = HALA_B.deckY;
const DECK_BOT = DECK - HALA_B.thick;
/** Wysokość komory (yk) → K-7 (jak `chamberYToK7`). */
const k7 = (yk) => yk - YK;

// ---------------------------------------------------------------------------
// DROGA METALU (układ LINII: x, y komory, z; wysokości komory — jak `SPUST`)
const PY = SPUST.y;
const PY0 = SPUST.y0;
/** KOLEKTOR: walczak wzdłuż x (oś na wysokości rury), końce `x0` / `x1`, promień `r`; gałęzie boczne wchodzą w bok na `x`. */
export const KOLEKTOR = Object.freeze({ x0: 600, x1: 735, x: 670, r: 100, y: PY, rOut: SPUST.rOut });
/** Kąt wyjścia rury spod kotła [°] od osi +x (kotły boczne — ku linii), promień łuku za obrysem nóg [j.]. */
export const RURY_WYJSCIE = Object.freeze({ az: Object.freeze([15, 0, -15]), bend: 200 });
/** Droga rury K-S w ramce linii od wargi dyszy (s = 0) — do wyznaczenia drogi od kolektora do wargi wylewki. */
const sAtX = (x) => { const D = DROGA; let i = 0; while (i < D.n - 1 && D.x[i] < x) i++; return i; };
const S_KOL_WARGA = DROGA.sLip - sAtX(KOLEKTOR.x);
/** Masa pełnej rury na jednostkę długości [t / j.] (dzisiejsza: 49,8 t na drodze od gardzieli do wargi). */
export const RURA_T_NA_J = 49.8 / DROGA.sLip;

function branch(K) {
  const a = RURY_WYJSCIE.az[K.i] * DEG;
  const kx = K.dx;
  const kz = K.dz;
  let pts;
  let radii;
  if (K.dz === 0) {
    pts = [[kx, PY0, 0], [kx, PY, 0], [SPUST.xBend, PY, 0], [SPUST.lip[0], SPUST.lip[1], 0]];
    radii = [0, SPUST.elbowR, SPUST.spoutBendR, 0];
  } else {
    const t = (KOLEKTOR.x - kx) / Math.cos(a);
    const P1 = [KOLEKTOR.x, PY, kz + Math.sin(a) * t];
    pts = [[kx, PY0, kz], [kx, PY, kz], P1, [KOLEKTOR.x, PY, Math.sign(kz) * KOLEKTOR.r]];
    radii = [0, SPUST.elbowR, RURY_WYJSCIE.bend, 0];
  }
  const path = filletPath(pts, radii);
  // droga metalu od wargi dyszy do wargi wylewki: K-S — cała ścieżka; boczne — do boku kolektora, przez kolektor do osi
  // i dalej dzisiejszą drogą od x kolektora do wargi
  const L = K.dz === 0 ? path.len : path.len + KOLEKTOR.r + S_KOL_WARGA;
  return { id: K.id, kociol: K.i, pts, radii, path, L };
}

/** Zawory gałęzi przy kolektorze (układ linii): środek na osi rury i kierunek osi. */
export const ZAWORY = Object.freeze([
  Object.freeze({ id: 'K-N', x: KOLEKTOR.x, z: -(KOLEKTOR.r + 110), dir: Object.freeze([0, 0, 1]) }),
  Object.freeze({ id: 'K-S', x: 450, z: 0, dir: Object.freeze([1, 0, 0]) }),
  Object.freeze({ id: 'K-P', x: KOLEKTOR.x, z: KOLEKTOR.r + 110, dir: Object.freeze([0, 0, 1]) })
]);
const ZAWOR_HALF = 34;

// --- przeszkody przy rurach (układ linii, wysokości komory): nogi, zastrzały, słupy pomostu, piony gazu i rury żużla,
// doki żużla, kołnierze pod dyszami
const LEG_Y0 = NACZYNIE.ring.y - NACZYNIE.ring.h / 2;
const LEG_YF = HALA.deckY + 12;
const BRACE_YT = -560;
const BRACE_YB = HALA.deckY + 90;
const GAS = KOMORA.gaz.pipe;
const GAS_XZ = [Math.cos(GAS.az * DEG) * GAS.r1, Math.sin(GAS.az * DEG) * GAS.r1];
/** Dno biegu rury gazu pod pokładem (oś) — jak kanał komina (`KOMIN.duct.y`), w wysokości komory. */
const GAS_UNDER_YK = KOMIN.duct.y + YK;
/** Droga rury żużla w układzie kotła (kopia wzoru `formowanie/otoczenie.js` slagChutePath — moduł czysty). */
function chutePath() {
  const D = DOK_ZUZLA;
  const c = Math.cos(D.az * DEG); const s = Math.sin(D.az * DEG);
  const P = (r, y) => [c * r, y, s * r];
  const ySlant = D.exitY - (D.r1 - 610) * Math.tan(60 * DEG);
  const top = HALA.deckY + D.h;
  const yKnee = top + 40 + (D.r - D.r1) * Math.tan(58 * DEG);
  return filletPath([P(NACZYNIE.profile[2][0] - 20, D.exitY), P(610, D.exitY), P(D.r1, ySlant), P(D.r1, yKnee), P(D.r, top + 40), P(D.r, top - 20)], [0, 30, 60, 60, 40, 0]);
}
const CHUTE = chutePath();
/** Obrys skrzyni doku żużla w planie (układ kotła) i wierzch (lampy narożne). */
function dockPoly() {
  const F = slagDockFrame();
  const hl = DOK_ZUZLA.len / 2; const hw = DOK_ZUZLA.wid / 2;
  return { pts: [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([u, v]) => [F.x + F.c * u - F.s * v, F.z + F.s * u + F.c * v]), top: HALA.deckY + DOK_ZUZLA.h + 7 };
}
const DOCK = dockPoly();

function segDist3(p, a, b) {
  const abx = b[0] - a[0]; const aby = b[1] - a[1]; const abz = b[2] - a[2];
  const l2 = abx * abx + aby * aby + abz * abz;
  let t = l2 > 0 ? ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby + (p[2] - a[2]) * abz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const dx = p[0] - a[0] - abx * t; const dy = p[1] - a[1] - aby * t; const dz = p[2] - a[2] - abz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
function segDist2(px, pz, ax, az, bx, bz) {
  const abx = bx - ax; const abz = bz - az;
  const l2 = abx * abx + abz * abz;
  let t = l2 > 0 ? ((px - ax) * abx + (pz - az) * abz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const dx = px - ax - abx * t; const dz = pz - az - abz * t;
  return Math.sqrt(dx * dx + dz * dz);
}
function inPoly2(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]; const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const polyDist2 = (poly, x, z) => {
  if (inPoly2(poly, x, z)) return 0;
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) { const a = poly[i]; const b = poly[(i + 1) % poly.length]; d = Math.min(d, segDist2(x, z, a[0], a[1], b[0], b[1])); }
  return d;
};

/** Przeszkody przy drodze metalu (układ linii): odcinki 3D z promieniem, doki (wielokąt + wierzch). */
function obstacles() {
  const segs = [];
  const docks = [];
  for (const K of KOTLY) {
    const o = (p) => [p[0] + K.dx, p[1], p[2] + K.dz];
    for (let k = 0; k < 4; k++) {
      const a = legAt(k, LEG_Y0); const b = legAt(k, LEG_YF);
      // noga skrzynkowa: pół przekątnej największego przekroju (stopa w1) — zachowawczo
      segs.push({ kind: 'noga', kociol: K.id, a: o([a[0], LEG_Y0, a[1]]), b: o([b[0], LEG_YF, b[1]]), r: NACZYNIE.legs.w1 * Math.SQRT1_2 });
    }
    for (const [a0, a1] of NACZYNIE.legs.braces) {
      const i0 = NACZYNIE.legs.az.indexOf(a0); const i1 = NACZYNIE.legs.az.indexOf(a1);
      const pA = (y) => { const q = legAt(i0, y); return o([q[0], y, q[1]]); };
      const pB = (y) => { const q = legAt(i1, y); return o([q[0], y, q[1]]); };
      segs.push({ kind: 'zastrzał', kociol: K.id, a: pA(BRACE_YT), b: pB(BRACE_YB), r: 13 }, { kind: 'zastrzał', kociol: K.id, a: pA(BRACE_YB), b: pB(BRACE_YT), r: 13 }, { kind: 'zastrzał', kociol: K.id, a: pA(BRACE_YB), b: pB(BRACE_YB), r: 15 });
    }
    for (const [x, z] of POMOST.cols) segs.push({ kind: 'słup pomostu', kociol: K.id, a: o([x, HALA.deckY, z]), b: o([x, NACZYNIE.flange.y0, z]), r: POMOST.colW * Math.SQRT1_2 });
    segs.push({ kind: 'pion gazu', kociol: K.id, a: o([GAS_XZ[0], GAS.y, GAS_XZ[1]]), b: o([GAS_XZ[0], GAS_UNDER_YK, GAS_XZ[1]]), r: GAS.r + 3.2 });
    const q = new Float64Array(6);
    let prev = null;
    for (let s = 0; s <= CHUTE.len + 1e-6; s += Math.min(10, CHUTE.len - s || 10)) {
      pathSample(CHUTE, s, q);
      const p = o([q[0], q[1], q[2]]);
      if (prev) segs.push({ kind: 'rura żużla', kociol: K.id, a: prev, b: p, r: DOK_ZUZLA.pipeR + 3.5 });
      prev = p;
      if (s >= CHUTE.len) break;
    }
    docks.push({ kociol: K.id, pts: DOCK.pts.map(([x, z]) => [x + K.dx, z + K.dz]), top: DOCK.top });
    // kołnierz rury pod dyszą (pierścień r 104 na y0 + 6 … y0 − 10) — przeszkoda dla rur cudzych kotłów
    segs.push({ kind: 'kołnierz dyszy', kociol: K.id, a: [K.dx, PY0 + 6, K.dz], b: [K.dx, PY0 - 10, K.dz], r: 104, own: true });
  }
  return { segs, docks };
}
const OBST = obstacles();

/**
 * PRZEŚWITY rury gałęzi (oś próbkowana co 4 j.): dla każdego rodzaju przeszkody najmniejsza szczelina [j.] = odległość
 * osi rury od osi przeszkody − promień płaszcza rury (`SPUST.rOut`) − promień przeszkody; dok żużla: w planie albo
 * (gdy rura idzie nad nim) w pionie od spodu rury do wierzchu skrzyni z lampami. Pomija przeszkody własnego kotła na
 * odcinku pionowym pod dyszą (kołnierz, z którego rura wychodzi).
 */
export function przeswityRury(b) {
  const q = new Float64Array(6);
  const R = SPUST.rOut;
  const out = {};
  const put = (k, v, kto) => { if (!out[k] || v < out[k].gap) out[k] = { gap: +v.toFixed(1), kociol: kto }; };
  const own = KOTLY[b.kociol].id;
  for (let s = 0; s <= b.path.len; s += 4) {
    pathSample(b.path, s, q);
    const p = [q[0], q[1], q[2]];
    for (const o of OBST.segs) {
      if (o.own && o.kociol === own) continue;
      put(o.kind, segDist3(p, o.a, o.b) - R - o.r, o.kociol);
    }
    for (const d of OBST.docks) {
      // skrzynia stoi na pokładzie pod rurą: odstęp spodu rury od wierzchu skrzyni (pionowo) i boku (w planie)
      const dp = polyDist2(d.pts, p[0], p[2]);
      const vgap = (p[1] - R) - d.top;
      put('dok żużla', vgap > 0 ? Math.hypot(Math.max(0, dp - R), vgap) : dp - R, d.kociol);
    }
  }
  return out;
}

/**
 * Podpory rur gałęzi z pokładu (układ linii [x, z]): K-S — dzisiejsze słupy rury spustowej (x 300, 560); boczne — co
 * ≤ 560 j. drogi od wyjścia spod obrysu nóg do kolektora, w miejscach wolnych (plan): ≥ 70 j. od doków, rur żużla, pionów
 * gazu, stóp nóg i zaworów.
 */
function supportsOf(b) {
  if (KOTLY[b.kociol].dz === 0) return SPUST.cols.map((x) => Object.freeze([x, 0]));
  const q = new Float64Array(6);
  const K = KOTLY[b.kociol];
  const clear = (x, z) => {
    for (const d of OBST.docks) if (polyDist2(d.pts, x, z) < 70) return false;
    for (const o of OBST.segs) {
      if (o.kind === 'zastrzał' || o.kind === 'kołnierz dyszy') continue;
      if (o.b[1] > PY - 100 && o.a[1] > PY - 100 && o.kind === 'rura żużla') continue;
      if (segDist2(x, z, o.a[0], o.a[2], o.b[0], o.b[2]) < o.r + 70) return false;
    }
    for (const V of ZAWORY) if (Math.hypot(x - V.x, z - V.z) < ZAWOR_HALF + 70) return false;
    if (Math.hypot(x - KOLEKTOR.x, z) < KOLEKTOR.r + 80) return false;
    return true;
  };
  const out = [];
  let last = -Infinity;
  for (let s = 0; s <= b.path.len; s += 10) {
    pathSample(b.path, s, q);
    if (Math.hypot(q[0] - K.dx, q[2] - K.dz) < NACZYNIE.legs.rFoot + 120) continue;
    if (s - last < 560 && out.length) continue;
    if (!clear(q[0], q[2])) continue;
    out.push(Object.freeze([+q[0].toFixed(1), +q[2].toFixed(1)]));
    last = s;
  }
  return out;
}

/** Długość widoczna z góry: droga poza kołnierzem i pierścieniem podpór własnego kotła (r 650) [j.]. */
function visibleLength(b) {
  const q = new Float64Array(6);
  const K = KOTLY[b.kociol];
  let n = 0;
  for (let s = 0; s < b.path.len; s += 2) { pathSample(b.path, s, q); if (Math.hypot(q[0] - K.dx, q[2] - K.dz) > NACZYNIE.ring.r1) n += 2; }
  return n + (K.dz === 0 ? 0 : KOLEKTOR.r + S_KOL_WARGA);
}

/**
 * RURY GAŁĘZI: droga (punkty, promienie łuków, `filletPath`), długość od wargi dyszy do wargi wylewki `L` [j.], masa pełnej
 * rury [t] (ta sama na jednostkę co dziś), czas czoła i ogona spływu z modelu projektu (czoło 600 j./s, ogon 3,5 s · L /
 * dzisiejsza droga), długość widoczna z kamery gry, podpory, zawór, prześwity.
 */
export const RURY = Object.freeze(KOTLY.map((K) => {
  const b = branch(K);
  return Object.freeze({
    ...b, masa: +(b.L * RURA_T_NA_J).toFixed(1), czolo: +(b.L / 600).toFixed(2), ogon: +(3.5 * b.L / DROGA.sLip).toFixed(2),
    widoczna: Math.round(visibleLength(b)), podpory: Object.freeze(supportsOf(b)), zawor: ZAWORY[K.i], przeswity: Object.freeze(przeswityRury(b))
  });
}));
/** Najmniejszy wymagany prześwit rury od każdej bryły [j.] (luz ponad promienie). */
export const LUZ_RURY = 20;

// ---------------------------------------------------------------------------
// STRONA RUDY
export const NABRZEZE = 9950;
const Z0_ST = NABRZEZE - 5150;               // Z0 geometrii stanowiska (nabrzeże = Z0 + 5 150)
const PIRS_Z1 = NABRZEZE + 2000;
/** Statek rudy: obrys (długość × szerokość) i promień okręgu obrotu w miejscu. */
const SHIP_L = 1800;
const SHIP_W = 720;
export const STATEK = Object.freeze({ length: SHIP_L, width: SHIP_W, rObrotu: Math.hypot(SHIP_L / 2, SHIP_W / 2), heading: -Math.PI / 2 });
/** PAS DOKOWY wzdłuż ringu (v), od zachodniej granicy dzielnicy do pirsu S-C. */
export const PAS = Object.freeze({ v: 12990, half: SHIP_W / 2, x0: 5260 - 8200, autostrada: 14000 });
/** Stanowiska rudy: oś toru (x), krok 2 100 j. */
const ST_X = [-1640, 460, 2560];
/** Koniec taśmy rudy przy kotle (wlot zatoki — jak `KOMPLEKS.tail`, względem kotła). */
const BELT0 = KOMORA.belt.pts[0];
const tailOf = (K) => ({ crest: KOMPLEKS.tail.crest, x: K.x + BELT0[0] + PRZ_OVERLAP, y: KOMPLEKS.tail.y, z: K.z + BELT0[2] });
const PRZ_OVERLAP = KOMPLEKS.tail.x - KOMPLEKS.XC - BELT0[0];
/**
 * TAŚMY (układ kompleksu): punkty załamań w planie za grzbietem (`via`; S-A bez — kształt L geometrii). S-B i S-C
 * zawracają na północ od zasieków: poziomy S-B na v 7 700, S-C na 7 954, piony na x 4 060 i 3 806 — co 254 j. (pas
 * pokładu ±127 j. pod kozłami styka się z sąsiednim bez nakładania); łuk S-C za grzbietem ma pełny promień 220 (odcinek
 * grzbiet → zakręt ≥ 2 · 220).
 */
export const TASMY_VIA = Object.freeze([
  null,
  Object.freeze([[-700, 7700], ['xb', 7700], ['xb', 'tz']]),
  Object.freeze([[-700, 7954], ['xc', 7954], ['xc', 'tz']])
]);
const VIA_X = { xb: 4060, xc: 3806 };
/** Pas pokładu pod estakadą: ±`half` od osi taśmy (stopy kozłów ±100 j., stopa 48 j.). */
export const ESTAKADA_PAS = 127;

function stationOf(i) {
  const K = KOTLY[i];
  const dx = ST_X[i];
  const tl = tailOf(K);
  const via = TASMY_VIA[i] ? TASMY_VIA[i].map(([x, z]) => [(typeof x === 'string' ? VIA_X[x] : x) - (typeof x === 'string' ? dx : 0), z === 'tz' ? tl.z : z]) : null;
  const tail = { crest: tl.crest, x: tl.x - dx, y: tl.y, z: tl.z, ...(via ? { via } : {}) };
  const geo = createStationGeometry({ Z0: Z0_ST, tail });
  const id = ['S-A', 'S-B', 'S-C'][i];
  const platform = Object.freeze([dx - 1010, NABRZEZE - 1500, dx + 1010, NABRZEZE]);
  const pier = Object.freeze([dx + geo.pier.x0, geo.pier.z0, dx + geo.pier.x1, geo.pier.z1]);
  const berth = Object.freeze([dx - SHIP_W / 2, geo.berthZ - SHIP_L / 2, dx + SHIP_W / 2, geo.berthZ + SHIP_L / 2]);
  return Object.freeze({
    id, i, kociol: K.id, metal: K.metal, dx, Z0: Z0_ST, geo, tail: Object.freeze(tail), platform, pier, berth,
    zasiek: Object.freeze([dx + geo.bunker.x0, geo.bunker.z0, dx + geo.bunker.x1, geo.bunker.z1]),
    obrot: Object.freeze({ x: dx, z: PAS.v, r: STATEK.rObrotu }),
    /** droga statku: pas (kurs 0, z zachodu) → obrót o −90° w miejscu nad osią pirsu → dojście dziobem do nabrzeża */
    droga: Object.freeze({ pas: Object.freeze([PAS.x0, PAS.v]), obrot: Object.freeze([dx, PAS.v]), stoisko: Object.freeze([dx, geo.berthZ]), dojscie: PAS.v - geo.berthZ })
  });
}
export const STANOWISKA = Object.freeze([0, 1, 2].map(stationOf));

/** Tor taśmy stanowiska w kompleksie: punkt (s, bok, wysokość) → [x, y, z] (x + dx). */
export function beltPointK(st, s, out = [0, 0, 0]) { st.geo.belt.track.point(s, 0, 0, out); out[0] += st.dx; return out; }

/**
 * TAŚMY: długość całkowita (od zasuw), komórki pierścienia (6 j.), największe pochylenie [°], promienie łuków w planie,
 * czas jazdy ziarna przy `beltSpeed` stanowiska, łamana osi w planie od grzbietu do końca (do pasów pokładu i testu
 * skrzyżowań).
 */
export const TASMY = Object.freeze(STANOWISKA.map((st) => {
  const tr = st.geo.belt.track;
  const L = tr.length;
  // pochylenie: całość (pochylnia w zasieku 14,4° — stanowisko bez zmian) i przedłużenie za grzbietem (≤ 12°)
  let slope = 0;
  let slopeTail = 0;
  const p = [0, 0, 0]; const q = [0, 0, 0];
  const sCrest = st.geo.belt.tail.sCrest;
  for (let s = 0; s + 4 <= L; s += 4) {
    tr.point(s, 0, 0, p); tr.point(s + 4, 0, 0, q);
    const h = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (h > 1e-6) {
      const a = Math.abs(Math.atan2(q[1] - p[1], h)) / DEG;
      slope = Math.max(slope, a);
      if (s >= sCrest) slopeTail = Math.max(slopeTail, a);
    }
  }
  const crest = st.geo.belt.tail.crest;
  const corners = [[crest[0] + st.dx, crest[2]], ...(st.tail.via ? st.tail.via.map(([x, z]) => [x + st.dx, z]) : [[-700 + st.dx, st.tail.z]]), [st.tail.x + st.dx, st.tail.z]];
  return Object.freeze({
    id: `${st.id} → ${st.kociol}`, stanowisko: st.id, kociol: st.kociol, dlugosc: L, komorek: Math.ceil(L / GRAIN.cell),
    pochylenie: slope, pochylenieZaGrzbietem: slopeTail, promienie: tr.corners.map((c) => +c.r.toFixed(1)), jazda: L / RUDA_TUNE.beltSpeed, plan: Object.freeze(corners.map(Object.freeze))
  });
}));
/** Pierścień taśmy stanowiska w baterii (opcja `beltCells`). */
export const BELT_CELLS = 1536;

// ---------------------------------------------------------------------------
// PRZESYPY (okap nad końcem taśmy rudy i ogonem taśmy komory — jak `PRZESYP.hood`, przy każdym kotle)
export const PRZESYPY = Object.freeze(KOTLY.map((K) => Object.freeze({
  kociol: K.id,
  hood: Object.freeze({ x0: K.x + KOMORA.bay.x0 + 4, x1: K.x + BELT0[0] + PRZ_OVERLAP + 52, z0: K.z + BELT0[2] - 76, z1: K.z + BELT0[2] + 76, roof: 156 - YK, skirt: 62 - YK, back: 88 - YK }),
  bayZ0: K.z + KOMORA.bay.z0, bayZ1: K.z + KOMORA.bay.z1
})));

// ---------------------------------------------------------------------------
// GAZ: piony kotłów → rura zbiorcza pod pokładem → SEPARATOR (walczak) → zbiorniki oparu / kanały do kominów
const SEP_Z = 10330;
/** Rura zbiorcza gazu pod pokładem: piony na (x, z) kotłów, bieg na osi `y` (K-7, jak kanał komina), zakręt na `zTurn`. */
export const GAZ_B = Object.freeze({
  piony: Object.freeze(KOTLY.map((K) => Object.freeze([K.x + GAS_XZ[0], K.z + GAS_XZ[1]]))),
  y: KOMIN.duct.y, r: 20, zTurn: SEP_Z, hangerStep: 300
});
/** SEPARATOR: walczak rozdzielacza wzdłuż x (oś na `y` K-7, promień `r`) na siodłach; wlot rury zbiorczej od zachodu. */
export const SEPARATOR_B = Object.freeze({ x0: 7000, x1: 8180, z: SEP_Z, y: DECK + 72, r: 52, saddles: Object.freeze([7080, 7440, 7800, 8100]) });
/**
 * ZBIORNIKI OPARU (3 × 40 t): walce leżące wzdłuż x na wschód od separatora (jak zbiorniki komory: r 48, dennice 22,
 * rozstaw osi 115 j.), rozdzielacz oparu wzdłuż z na `xm` od wschodniej dennicy walczaka.
 */
export const ZBIORNIKI_B = Object.freeze({ zs: Object.freeze([10250, 10365, 10480]), xm: SEPARATOR_B.x1 + 60, x0: SEPARATOR_B.x1 + 120, x1: SEPARATOR_B.x1 + 360, r: 48, head: 22, y: DECK + 64 });
/** KOMINY: trzy jednostki (filtr, wentylator, komin) w rzędzie — wyloty dymu z separatora na x jednostek. */
const KOMIN_X = [7150, 7600, 8050];
function stackUnit(k) {
  const x = KOMIN_X[k];
  const ST = KOMIN.stack;
  return Object.freeze({
    id: KOTLY[k].id,
    sep: Object.freeze({ x, y: SEPARATOR_B.y, z: SEP_Z, r: 16 }),
    duct: Object.freeze({ r: 20, y: KOMIN.duct.y, zDrop: SEP_Z + 130, zRise: SEP_Z + 290, hangerStep: 300 }),
    filter: Object.freeze({ x0: x - 130, x1: x + 130, z0: SEP_Z + 230, z1: SEP_Z + 470, h: 150 }),
    fan: Object.freeze({ x: x + 200, z: SEP_Z + 350, y: DECK + 95, r: 62, len: 70 }),
    stack: Object.freeze({ x: x + 370, z: 11250, base: DECK, top: ST.top, rBase: ST.rBase, rTop: ST.rTop, mouthR: ST.mouthR, plinth: ST.plinth })
  });
}
export const KOMINY_B = Object.freeze([0, 1, 2].map(stackUnit));
/** Wyloty kominów [x, y K-7, z]. */
export const KOMINY_WYLOT = Object.freeze(KOMINY_B.map((U) => Object.freeze([U.stack.x, U.stack.top + 4, U.stack.z])));
/** Płyta stacji separatora i kominów [x0, z0, x1, z1]. */
export const PLYTA_KOMINOW = Object.freeze([6850, HALA_B.z1, 8700, 11400]);
/** Smugi: tor z wylotu z ciągiem `WIATR` do autostrady (v 14 000) i półszerokość pasa kłębów [j.]. */
export const SMUGI = Object.freeze(KOMINY_WYLOT.map((w) => {
  const t = (PAS.autostrada - w[2]) / WIATR.dz;
  return Object.freeze({ a: Object.freeze([w[0], w[2]]), b: Object.freeze([w[0] + WIATR.dx * t, PAS.autostrada]), half: 220 });
}));

// ---------------------------------------------------------------------------
// MAGAZYN WYROBÓW: SKŁAD K (kasety) przy rzędzie zewnętrznym, SKŁAD R (kręgi) na południe od hali jak dziś
const shiftXZ = (p) => Object.freeze([p[0] + SX, p[1] + SZ]);
/** Koniec toru WYJAZD kaset (środek kasety) — dzisiejszy, przesunięty z ramką linii. */
const KAS_T0 = shiftXZ(MAGAZYN.K.t0[0]);
/** Tunel kaset za ścianą czołową hali — koniec (x) — tor kasety wychodzi z tunelu na jego osi. */
const KAS_TUNNEL_X1 = ODBIOR.PK.tunnel.x1 + SX;
const K_X0 = 7700;
const K_ROWS = [6560, 6840, 7120, 7400];
/** Węzeł toru kasety: wyjazd z tunelu w +x, skręt na północ za tunelem, skręt na zachód na wierszu toru składu K. */
const K_TRACK_X = Math.ceil((KAS_TUNNEL_X1 + MAGAZYN.K.hx + 40) / 10) * 10;
export const MAG_K = Object.freeze({
  ...MAGAZYN.K,
  cols: Object.freeze([K_X0, K_X0 + 760, K_X0 + 1520, K_X0 + 2280, K_X0 + 3040]),
  rows: Object.freeze(K_ROWS.slice()),
  rails: Object.freeze([K_ROWS[0] - 160, K_ROWS[3] + 160]),
  x0: K_X0 - 345 - 30, x1: K_X0 + 3040 + 345 + 75,
  /** wejście toru pod posadzkę od wschodu (węzeł skrętu na wierszu toru) */
  t0: Object.freeze([Object.freeze([K_TRACK_X, K_ROWS[1]])]),
  // (etap 7a, D-10) WYDAWANIE połowy W na kolumnie 2 (wiersz 0): kolumna 0 nie ma dojazdu ciężarówki (pas wiersza 0
  // zamyka podnośnik W w kolumnie 1). MIEJSCA: tor kasety wchodzi od wschodu wierszem 1 pod posadzką do węzła podnośnika
  // W (kolumna 1), więc szczelina toru leży pod kolumnami 1–4 wiersza 1 — miejsca [4, 1] (nad szczeliną) i [2, 0] (dziś
  // stanowisko K-W) przechodzą na [0, 0] (dawne K-W) i [0, 1] (na zachód od szczeliny). Pierścienie połów — strefy metali
  // (`STREFY_B`, etap 7a): W — glin [2,2] [1,2] [0,2] [0,1] [0,0], stal [2,3] [1,3] [0,3]; E — glin [3,0], stal [4,2]
  // [4,3] [3,3]. Pojemność bez zmian (12).
  issue: Object.freeze([Object.freeze([2, 0]), Object.freeze([4, 0])]),
  place: Object.freeze([
    Object.freeze([[2, 2], [1, 2], [0, 2], [0, 1], [0, 0], [2, 3], [1, 3], [0, 3]].map(Object.freeze)),
    Object.freeze([[3, 0], [4, 2], [4, 3], [3, 3]].map(Object.freeze))
  ])
});
/**
 * TOR KASETY (nowy odcinek przesuwu po pokładzie — sama geometria): koniec toru WYJAZD → w +x wzdłuż osi tunelu za jego
 * koniec → na północ wzdłuż wschodniego końca hali → na zachód wierszem toru pod posadzką składu do węzłów podnośników.
 */
export const TOR_KASETY = Object.freeze({
  pts: Object.freeze([KAS_T0, Object.freeze([K_TRACK_X, KAS_T0[1]]), Object.freeze([K_TRACK_X, K_ROWS[1]]), Object.freeze([MAG_K.cols[MAG_K.lifts[1][0]], K_ROWS[1]])]),
  y: MAGAZYN.K.deckY
});
export const MAG_R = Object.freeze({
  ...MAGAZYN.R,
  cols: Object.freeze(MAGAZYN.R.cols.map((x) => x + SX)),
  rows: Object.freeze(MAGAZYN.R.rows.map((z) => z + SZ)),
  rails: Object.freeze(MAGAZYN.R.rails.map((z) => z + SZ)),
  x0: MAGAZYN.R.x0 + SX, x1: MAGAZYN.R.x1 + SX,
  t0: Object.freeze(MAGAZYN.R.t0.map(shiftXZ)), t0z: MAGAZYN.R.t0z + SZ,
  // wydawanie: połowa W przy krawędzi południowej (narożnik połowy od wschodu), połowa E na wschodniej krawędzi składu
  // (dojazd ciężarówek pod posadzką od wschodu, wierszem południowym)
  issue: Object.freeze([Object.freeze([2, 2]), Object.freeze([5, 2])]),
  place: Object.freeze([
    MAGAZYN.R.place[0],
    Object.freeze([[4, 0], [5, 0], [5, 1], [4, 1], [3, 1], [4, 2], [3, 2]].map(Object.freeze))
  ])
});
export const MAGAZYN_B = Object.freeze({ ...MAGAZYN, K: MAG_K, R: MAG_R });

/** Tunele za ścianą czołową hali (kasety, przetop) — dzisiejsze, przesunięte z ramką linii. */
const shiftT = (T) => Object.freeze({ ...T, x0: T.x0 + SX, x1: T.x1 + SX, z0: T.z0 + SZ, z1: T.z1 + SZ });
export const TUNELE_B = Object.freeze([['kasety', shiftT(ODBIOR.PK.tunnel)], ['przetop', shiftT(PRZETOP_K.tunnel)]].map(Object.freeze));

// ---------------------------------------------------------------------------
// PŁYTY POKŁADU (wierzch na poziomie pokładu hali) — tylko pod tym, co stoi; prostokąty bez nakładania (test)
const KN = KOTLY[0];
const KP = KOTLY[2];
const PLATE_X0 = KN.x + KOMORA.deck.x0 - 10;                       // pod słupami pomostów i skrzyniami zatok
const PLATE_X1 = PLYTA_KOMINOW[0];                                  // do płyty stacji kominów
function beltStrips() {
  const out = [];
  const h = ESTAKADA_PAS;
  for (const T of TASMY) {
    const st = STANOWISKA.find((s) => s.id === T.stanowisko);
    const P = T.plan;
    // od lica platformy stanowiska (z0) do pierwszego zakrętu, potem kolejne odcinki; odcinki w z obejmują narożniki,
    // odcinki w x kończą się przy nich; ostatni — do płyty kotłów (PLATE_X0)
    for (let k = 0; k + 1 < P.length; k++) {
      const a = P[k]; const b = P[k + 1];
      const vertical = Math.abs(a[0] - b[0]) < 1;
      let r;
      if (vertical && k === 0) r = [a[0] - h, b[1] - h, a[0] + h, st.platform[1]];          // od lica platformy na północ
      else if (vertical) r = [a[0] - h, Math.min(a[1], b[1]) - h, a[0] + h, Math.max(a[1], b[1]) + h];
      else {
        const last = k + 2 === P.length;
        const xa = Math.min(a[0], b[0]); const xb = Math.max(a[0], b[0]);
        r = [xa + h, a[1] - h, last ? PLATE_X0 : xb - h, a[1] + h];
      }
      out.push({ id: `estakada ${T.stanowisko} ${k}`, r: Object.freeze(r.map((v) => +v.toFixed(1))) });
    }
  }
  // NAROŻA: łuk R 220 ścina narożnik łamanej, a stopy kozłów po wewnętrznej stronie łuku (120 ± 24 j. od środka łuku)
  // wychodzą poza pasy ±127 — kwadrat po wewnętrznej stronie każdego zakrętu (130 j.), przycięty do płyt już
  // wyznaczonych (stopa stoi wtedy na płycie sąsiedniej taśmy — test: każdy narożnik stopy na płycie)
  const S = 130;
  for (const T of TASMY) {
    const P = T.plan;
    for (let k = 1; k + 1 < P.length; k++) {
      const di = [Math.sign(P[k][0] - P[k - 1][0]), Math.sign(P[k][1] - P[k - 1][1])];
      const dout = [Math.sign(P[k + 1][0] - P[k][0]), Math.sign(P[k + 1][1] - P[k][1])];
      const sx = dout[0] - di[0];
      const sz = dout[1] - di[1];
      const xa = P[k][0] + sx * h; const xb = P[k][0] + sx * (h + S);
      const za = P[k][1] + sz * h; const zb = P[k][1] + sz * (h + S);
      let r = [Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb)];
      for (const o of out) {
        const q = o.r;
        if (Math.min(r[2], q[2]) - Math.max(r[0], q[0]) <= 0 || Math.min(r[3], q[3]) - Math.max(r[1], q[1]) <= 0) continue;
        // przycięcie od strony płyty, która wchodzi w kwadrat (zostaje większa część)
        const cand = [[q[2], r[1], r[2], r[3]], [r[0], r[1], q[0], r[3]], [r[0], q[3], r[2], r[3]], [r[0], r[1], r[2], q[1]]]
          .filter((c) => c[2] - c[0] > 1 && c[3] - c[1] > 1)
          .sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
        r = cand.length ? cand[0] : null;
        if (!r) break;
      }
      if (r && r[2] - r[0] >= 30 && r[3] - r[1] >= 30) out.push({ id: `estakada ${T.stanowisko} naroże ${k}`, r: Object.freeze(r.map((v) => +v.toFixed(1))) });
    }
  }
  return out;
}
const PRZETOP_APRON = Object.freeze([HALA_B.x1, PRZETOP_K.apron[1] + SZ, PRZETOP_K.apron[2] + SX, PRZETOP_K.apron[3] + SZ]);
const TRK_HX = MAGAZYN.K.hx + 60;
const TRK_HZ = MAGAZYN.K.hz + 60;
const TUNNELS_X1 = Math.max(PRZETOP_APRON[2], KAS_TUNNEL_X1 + 30);
/** Pas pod tunelami: od północnej ściany tunelu kaset (słupki 8 j. od ściany, stopy 20 j.) do płyty przetopu. */
const TOR_Z0 = Math.min(ODBIOR.PK.tunnel.z0 + SZ - 40, KAS_T0[1] - TRK_HZ);
const EAST_X1 = K_TRACK_X + TRK_HX;
export const POKLAD_B = Object.freeze([
  // kotły: płyta pod K-N z jego pionem gazu, dokiem żużla i podporami rury; pas pod pomostem K-S (zachodnia krawędź
  // hali); płyta pod K-P
  { id: 'kotły-N', r: [PLATE_X0, KN.z + KOMORA.deck.z0, PLATE_X1, HALA_B.z0] },
  { id: 'kotły-W', r: [PLATE_X0, HALA_B.z0, HALA_B.x0, HALA_B.z1] },
  { id: 'kotły-S', r: [PLATE_X0, HALA_B.z1, PLATE_X1, KP.z + KOMORA.deck.z1] },
  ...STANOWISKA.map((s) => ({ id: `stanowisko ${s.id}`, r: s.platform })),
  ...STANOWISKA.map((s) => ({ id: `pirs ${s.id}`, r: [s.pier[0] - 10, NABRZEZE, s.pier[2] + 10, PIRS_Z1] })),
  ...beltStrips(),
  { id: 'kominy', r: PLYTA_KOMINOW },
  { id: 'magazyn-R', r: [MAG_R.x0, HALA_B.z1, MAG_R.x1, MAG_R.rails[1] + 40] },
  { id: 'magazyn-K', r: [MAG_K.x0 - 40, MAG_K.rails[0] - 43, MAG_K.x1 + 40, MAG_K.rails[1] + 43] },
  // wschodni koniec hali: tunele kaset i przetopu na słupkach; TOR KASETY — pasy pod przesuwem (kaseta 690 × 210 j.:
  // w biegu wzdłuż x ±(hz + 60), w biegu wzdłuż z ±(hx + 60)) — wzdłuż osi tunelu za jego koniec, na północ, na zachód
  // do posadzki składu K
  { id: 'wschod-tunele', r: [HALA_B.x1, TOR_Z0, TUNNELS_X1, PRZETOP_APRON[3]] },
  { id: 'tor-kasety-x', r: [TUNNELS_X1, KAS_T0[1] - TRK_HZ, K_TRACK_X + TRK_HX, KAS_T0[1] + TRK_HZ] },
  { id: 'tor-kasety-z', r: [K_TRACK_X - TRK_HX, K_ROWS[1] - TRK_HZ, K_TRACK_X + TRK_HX, KAS_T0[1] - TRK_HZ] },
  { id: 'tor-kasety-w', r: [MAG_K.x1 + 40, K_ROWS[1] - TRK_HZ, K_TRACK_X - TRK_HX, K_ROWS[1] + TRK_HZ] }
].map((p) => Object.freeze({ id: p.id, r: Object.freeze(p.r.map((v) => +(+v).toFixed(1))) })));

// ---------------------------------------------------------------------------
// OBRYS, DZIELNICA, STATKI
/** Przesunięcie x dzielnicy huty: x dzielnicy = x kompleksu − 5 260; granica |s| ≤ 8 200. */
export const DZIELNICA_B = Object.freeze({ dx: -5260, sHalf: 8200, x0: 5260 - 8200, x1: 5260 + 8200, z0: 6300, z1: 14000 });
const allRects = () => [...POKLAD_B.map((p) => p.r), [HALA_B.x0, HALA_B.z0, HALA_B.x1, HALA_B.z1], ...STANOWISKA.map((s) => s.berth)];
/** Obrys zakładu [x0, z0, x1, z1] (bryły, statki przy pirsach) i z pasem dokowym (okręgi obrotu). */
export const OBRYS_B = Object.freeze((() => {
  const R = allRects();
  return [Math.min(...R.map((r) => r[0])), Math.min(...R.map((r) => r[1])), Math.max(...R.map((r) => r[2])), Math.max(...R.map((r) => r[3]))];
})());
export const OBRYS_PAS = Object.freeze([Math.min(OBRYS_B[0], PAS.x0), OBRYS_B[1], OBRYS_B[2], PAS.v + STATEK.rObrotu]);

/**
 * STATKI na podglądzie układu (pozy stałe, kurs gry: 0 — +x, −π/2 — ku ringowi): przy pirsie S-A, w obrocie na pasie na
 * wprost S-B (45°), na pasie w drodze do S-C (czeka na zachód od okręgu obrotu S-B — mija go po obrocie).
 */
export const STATKI_PODGLAD = Object.freeze([
  Object.freeze({ id: 'rudowiec-A', x: STANOWISKA[0].dx, z: STANOWISKA[0].geo.berthZ, heading: -Math.PI / 2, stan: 'przy pirsie S-A' }),
  Object.freeze({ id: 'rudowiec-B', x: STANOWISKA[1].dx, z: PAS.v, heading: -Math.PI / 4, stan: 'obrót na wprost S-B (45°)' }),
  Object.freeze({ id: 'rudowiec-C', x: STANOWISKA[1].dx - STATEK.rObrotu - 60 - SHIP_L / 2, z: PAS.v, heading: 0, stan: 'pas — w drodze do S-C' })
]);
/** Wielokąt obrysu statku (prostokąt length × width) w pozie (x, z, kurs). */
export function shipPoly(x, z, heading, L = SHIP_L, W = SHIP_W) {
  const c = Math.cos(heading); const s = Math.sin(heading);
  return [[L / 2, W / 2], [-L / 2, W / 2], [-L / 2, -W / 2], [L / 2, -W / 2]].map(([u, v]) => [x + c * u - s * v, z + s * u + c * v]);
}

// ---------------------------------------------------------------------------
// BRYŁY KOLIZJI (płaszczyzna lotu) — te same stałe co obraz; układ kompleksu przesunięty o (dx, dz)
export function batterySolids(dx = 0, dz = 0) {
  const M = KOLIZJE.margin;
  const out = [];
  const add = (id, part, points) => out.push({ id, tag: 'bar', part, points: points.map(([x, z]) => [x + dx, z + dz]) });
  for (const K of KOTLY) add(`HUTA kocioł ${K.id} z pomostem`, 'kociol', vesselSolidPoints(vesselOutlineAt(K.x, K.z), M));
  for (const p of POKLAD_B) if (p.id.startsWith('estakada')) add(`HUTA ${p.id}`, 'estakada', rectPoints(p.r));
  for (const s of STANOWISKA) {
    add(`HUTA stanowisko rudy ${s.id}`, 'stanowisko', rectPoints(growRect(s.platform, M)));
    add(`HUTA pirs rudy ${s.id}`, 'pirs', rectPoints([s.pier[0] - 10 - KOLIZJE.pierShip, NABRZEZE, s.pier[2] + 10 + M, PIRS_Z1 + M]));
  }
  for (const U of KOMINY_B) add(`HUTA komin ${U.id}`, 'komin', stackSolidPoints(U.stack.x, U.stack.z, U.stack.rBase, M));
  for (const B of [MAG_K, MAG_R]) add(`HUTA magazyn ${B.id}`, `magazyn-${B.id}`, rectPoints(growRect(bayEnvelope(B), M)));
  return out;
}

// ---------------------------------------------------------------------------
// KADRY kamery gry (pionowo z góry) — bryły kadru [x0, z0, x1, z1, h0, h1] (wysokości rysunku) jak w `widoki.js`
const V = (x0, z0, x1, z1, h0, h1 = h0) => Object.freeze([x0, z0, x1, z1, h0, h1]);
const HD = H_SCENY.poklad;
const HF = H_SCENY.kolnierz;
const FL = NACZYNIE.flange.rOut;
const SUW = (B) => {
  const S = MAGAZYN.suwnica;
  const ex = Math.max(S.legX, S.girderX + S.girderW / 2, S.trolleyX) + 4;
  return [B.cols[0] - ex, B.rails[0] - 38, B.cols[B.cols.length - 1] + ex, B.rails[1] + 38];
};
const SKLAD = (B) => [B.x0, B.rails[0] - 17, B.x1, B.rails[1] + 17];
const VOL_KOTLY = KOTLY.flatMap((K) => [V(K.x - FL - 20, K.z - FL - 20, K.x + FL + 20, K.z + FL + 20, HD, HF), V(K.x + KOMORA.deck.x0, K.z + KOMORA.deck.z0, K.x + KOMORA.deck.x1, K.z + KOMORA.deck.z1, HF)]);
const VOL_KOMINY = KOMINY_B.map((U) => V(U.stack.x - 120, U.stack.z - 120, U.stack.x + 120, U.stack.z + 120, HD, drawZ(U.stack.top + 4 - 116)));
const VOL_MAG = [MAG_K, MAG_R].flatMap((B) => [V(...SKLAD(B), H_SCENY.magazyn0), V(...SUW(B), H_SCENY.magazyn0, H_SCENY.magazyn1)]);
const VOL_ST = STANOWISKA.map((s) => V(s.platform[0], s.platform[1], s.platform[2], PIRS_Z1, H_SCENY.stanowisko0, H_SCENY.stanowisko1));
const VOL_PAS = V(PAS.x0, PAS.v - STATEK.rObrotu, STANOWISKA[2].dx + STATEK.rObrotu, PAS.v + STATEK.rObrotu, 0);
const VOL_PLYTY = POKLAD_B.map((p) => V(p.r[0], p.r[1], p.r[2], p.r[3], HD));
const VOL_HALA = V(HALA_B.x0, HALA_B.z0, HALA_B.x1, HALA_B.z1, HD, HD + 240);

/**
 * KADRY z góry: `top` (prostokąt kompleksu), `roll`, `vol` (bryły kadru — perspektywa na wysokościach rysunku).
 *   1 całość (zakład z pasem dokowym), 2 strona rudy z pasem dokowym, 3 rząd kotłów z kolektorem i początkiem linii
 *   (obrót −90°: rząd kotłów poziomo), X magazyny (obrót −90°).
 */
export const KADRY_B = Object.freeze([
  { key: '1', name: 'Całość baterii', top: OBRYS_PAS, vol: [...VOL_PLYTY, VOL_HALA, ...VOL_KOTLY, ...VOL_KOMINY, ...VOL_MAG, ...VOL_ST, VOL_PAS], roll: 0 },
  { key: '2', name: 'Strona rudy i pas dokowy', top: [PAS.x0, 8300, 4400, PAS.v + STATEK.rObrotu], vol: [...VOL_ST, VOL_PAS, ...VOL_PLYTY.filter((v) => v[2] <= 4400 && v[1] >= 8300)], roll: 0 },
  { key: '3', name: 'Rząd kotłów, kolektor, początek linii', top: [PLATE_X0, KN.z + KOMORA.deck.z0, XL + 2560, KP.z + KOMORA.deck.z1], vol: [...VOL_KOTLY, V(PLATE_X0, KN.z + KOMORA.deck.z0, XL + 2560, KP.z + KOMORA.deck.z1, HD)], roll: TOP_ROLL },
  { key: 'X', name: 'Magazyny (składy K i R)', top: [MAG_K.x0 - 60, MAG_K.rails[0] - 80, EAST_X1 + 40, MAG_R.rails[1] + 80], vol: [...VOL_MAG, V(HALA_B.x1 - 900, HALA_B.z0, EAST_X1, HALA_B.z1, HD, HD + 240)], roll: TOP_ROLL }
].map((v) => Object.freeze({ ...v, top: Object.freeze(v.top.slice()), vol: Object.freeze(v.vol.slice()) })));
/**
 * KINO z ukosa (punkt w układzie kompleksu, y — K-7; az — skąd patrzy kamera: 0 od +x, π/2 od +z; el — nad poziomem):
 *   C od przestrzeni na rząd kotłów, V od wschodu wzdłuż linii, N z góry-ukosa na całość, K zbliżenie kotła K-N z gałęzią
 *   rury, kolektorem i dokiem żużla (od strony ringu, z góry-ukosa — od przestrzeni zasłaniałyby kominy).
 */
export const KINO_B = Object.freeze([
  { key: 'C', name: 'Od przestrzeni na rząd kotłów', at: [XL - 100, -300, ZL + 200], az: 1.25, el: 0.36, dist: 6200 },
  { key: 'V', name: 'Od wschodu wzdłuż linii', at: [XL + 900, -400, ZL], az: 0.1, el: 0.3, dist: 6800 },
  { key: 'N', name: 'Z góry-ukosa na całość', at: [(OBRYS_B[0] + OBRYS_B[2]) / 2 - 600, -200, (OBRYS_B[1] + OBRYS_PAS[3]) / 2], az: 2.2, el: 0.8, dist: 10500 },
  { key: 'K', name: 'Kocioł K-N z gałęzią rury i kolektorem (od ringu)', at: [XL + 300, -500, ZL - 900], az: -1.75, el: 0.42, dist: 3400 }
].map((v) => Object.freeze({ ...v, at: Object.freeze(v.at.slice()) })));

/**
 * Wypełnienie kadru treścią: część szerokości i wysokości ekranu zajęta przez rzut obrysu zakładu (płaszczyzna gry)
 * w kadrze `key` przy W × H (bez panelu).
 */
export function fillOf(key, W, H, rect = OBRYS_B) {
  const v = KADRY_B.find((q) => q.key === key);
  const cam = frameTop(v.top, v.roll, W, H, 0, undefined, v.vol);
  const pp = [0, 0];
  let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
  for (const x of [rect[0], rect[2]]) for (const z of [rect[1], rect[3]]) { projectTop(cam, x, 0, z, W, H, pp); a0 = Math.min(a0, pp[0]); a1 = Math.max(a1, pp[0]); b0 = Math.min(b0, pp[1]); b1 = Math.max(b1, pp[1]); }
  return { cols: Math.min(1, (Math.min(W, a1) - Math.max(0, a0)) / W), rows: Math.min(1, (Math.min(H, b1) - Math.max(0, b0)) / H), cam };
}

/** Liczby układu w jednym obiekcie (API strony `__bateria.layout`, raport). */
export const UKLAD_BATERII = Object.freeze({
  LINIA_B, KOTLY, ROZSTAW, COFNIECIE, KOLEKTOR, ZAWORY, RURY, HALA_B, NABRZEZE, PAS, STATEK, STANOWISKA, TASMY, BELT_CELLS,
  PRZESYPY, GAZ_B, SEPARATOR_B, ZBIORNIKI_B, KOMINY_B, KOMINY_WYLOT, PLYTA_KOMINOW, SMUGI, MAG_K, MAG_R, TOR_KASETY,
  TUNELE_B, POKLAD_B, OBRYS_B, OBRYS_PAS, DZIELNICA_B, STATKI_PODGLAD, KADRY_B, KINO_B, STACK_ABOVE, LIFT
});

// ---------------------------------------------------------------------------
// (etap 5a) STANOWISKA RUDY NA ŻYWO — ruda stanowiska i pełny opis egzemplarza dla workera rudy (nowe eksporty; liczby
// układu powyżej bez zmian)
/** Ruda stanowiska (id z `ruda/rudy.js`; „inny metal = inny kolor i inny zsyp”): S-A boksyt → glin, S-B żelazo → stal, S-C miedź. */
export const RUDA_STANOWISK = Object.freeze(['glin', 'zelazo', 'miedz']);
/** Ziarno losowości stanowiska (każde stanowisko inne — inne pryzmy ładunku, inny kopiec). */
export const ZIARNO_STANOWISK = Object.freeze([7, 11, 13]);
/**
 * Pas dokowy w układzie stanowiska i (x od osi toru stanowiska, z = v): oś pasa, pół szerokości, granica wjazdu i odjazdu
 * (zachodnia granica dzielnicy — pas kończy się przy S-C, więc statek odjeżdża tą samą stroną), oś obrotu nad osią toru.
 */
export function shipPathB(i, { dolot = true } = {}) {
  const dx = STANOWISKA[i].dx;
  const p = { laneZ: PAS.v, laneHalf: PAS.half, entryX: PAS.x0 - dx, exitX: PAS.x0 - dx, turnX: 0 };
  if (dolot) p.farX = DOLOT_X - dx;
  return p;
}
/**
 * (K1, wada W1 krytyka: statek pojawiał się i znikał skokiem w środku kadru) DOLOT / ODLOT statku rudy: środek kadłuba
 * startuje i kończy manewr w x = `DOLOT_X` (układ kompleksu) na osi pasa — poza kadrami 1 i 2 (kamera gry z góry, z panelem
 * i bez) przy 32:9 (5 120 × 1 440, 3 440 × 1 440) i 16:9 (2 560 × 1 440, 1 920 × 1 080), z zapasem na pół kadłuba i
 * `DOLOT_ZAPAS`. Odcinek poza dzielnicą to strona węzła autostrady (D-5) — statek leci nim ze stałą prędkością pasa.
 */
export const DOLOT_ZAPAS = 300;
export const DOLOT_EKRANY = Object.freeze([[5120, 1440], [3440, 1440], [2560, 1440], [1920, 1080]]);
/** Lewa krawędź widzianego obszaru kadru `key` na płaszczyźnie gry (x kompleksu) przy W × H i panelu `panel` px. */
export function kadrLewaX(key, W, H, panel = 0) {
  const v = KADRY_B.find((q) => q.key === key);
  const cam = frameTop(v.top, v.roll, W, H, panel, undefined, v.vol);
  return cam.x - (Math.max(W, 640) / 2) / cam.zoom;
}
export const DOLOT_X = Math.floor(Math.min(...['1', '2'].flatMap((k) => DOLOT_EKRANY.flatMap(([W, H]) => [0, PANEL_PX].map((pn) => kadrLewaX(k, W, H, pn))))) - SHIP_L / 2 - DOLOT_ZAPAS);
/**
 * Opis egzemplarza stanowiska i (pole `station` wiadomości `init` workera rudy, `ruda.worker.js` `stationOptionsFrom`):
 * ruda, ziarno, Z0 geometrii, tor taśmy z `tail.via`, pierścień `BELT_CELLS`, pas dokowy ze zgodą sterownika baterii,
 * przesunięcie w kompleksie `dx` (dla strony). `o` nadpisuje pola (np. `laneGrant: 'auto'`, `fast`).
 */
export function stationInitB(i, o = {}) {
  const st = STANOWISKA[i];
  const tail = { crest: st.tail.crest, x: st.tail.x, y: st.tail.y, z: st.tail.z, ...(st.tail.via ? { via: st.tail.via.map((p) => [p[0], p[1]]) } : {}) };
  return {
    ore: RUDA_STANOWISK[i], seed: ZIARNO_STANOWISK[i], dx: st.dx, Z0: st.Z0, tail, beltCells: BELT_CELLS,
    shipPath: shipPathB(i), laneGrant: 'external',
    outlet: true, autoFurnace: false, autoShips: true, fast: true, beltTrueHeight: false,
    ...o
  };
}

// --- etap 2+3 (model baterii: gałęzie rur, sterownik, gaz) — nowe eksporty; liczby układu powyżej bez zmian
/**
 * KOLEJNOŚĆ ZRZUTÓW (projekt § 4): K-S stal → K-P miedź → K-N glin → … (indeksy `KOTLY`).
 */
export const KOLEJNOSC = Object.freeze([1, 2, 0]);
/**
 * Zgoda na zrzut (`tap`) → pierwszy metal na wardze wylewki [s], na kocioł (`KOTLY`): odsuw maszynerii, wyświetlacz,
 * spadek kuli, zetknięcie, otwarcie gardzieli, czoło spływu w gałęzi. Pomiar: `.tmp/huta/bateria/etap23/pomiar-galezie.mjs`
 * (komora `auto: false` z pełnym wsadem z taśmy + linia z gałęziami). Sterownik zaczyna od tych liczb i nadpisuje je
 * pomiarem z każdego zrzutu (`bateria.js`).
 */
const ZGODA_WARGA = [12.83, 10.15, 12.83];
/**
 * GAŁĘZIE RUR dla modelu linii (`createFormingLine({ branches })`), w kolejności `KOTLY`: długość drogi od wargi dyszy
 * kotła do wargi wylewki `L` [j.], masa pełnej gałęzi `M` [t] (przekrój dzisiejszej rury — ta sama masa na jednostkę),
 * zawór gałęzi na drodze `sValve` [j.] (K-S: x 450 w układzie linii; boczne: oś zaworu na z ±(r + 110) przy kolektorze),
 * wejście do KOLEKTORA `sKol` [j.] (K-S: x 600 — czoło walczaka; boczne — bok walczaka, koniec łuku gałęzi), zgoda →
 * metal na wardze `zgodaWarga` [s] — WYNIK POMIARU na prawdziwej komorze i linii z gałęziami (skrypt
 * `.tmp/huta/bateria/etap23/pomiar-galezie.mjs`; test „bateria/gałęzie — czas zgoda → warga” mierzy go ponownie).
 */
export const GALEZIE = Object.freeze(RURY.map((R) => {
  const q = new Float64Array(6);
  const K = KOTLY[R.kociol];
  let sValve = R.path.len;
  let sKol = R.path.len;
  if (K.dz === 0) {
    for (let s = 0; s <= R.path.len; s += 0.5) { pathSample(R.path, s, q); if (q[0] >= ZAWORY[K.i].x) { sValve = s; break; } }
    for (let s = 0; s <= R.path.len; s += 0.5) { pathSample(R.path, s, q); if (q[0] >= KOLEKTOR.x0) { sKol = s; break; } }
  } else {
    const zv = Math.abs(ZAWORY[K.i].z);
    for (let s = R.path.len; s >= 0; s -= 0.5) { pathSample(R.path, s, q); if (Math.abs(q[2]) >= zv) { sValve = s; break; } }
    sKol = R.path.len;
  }
  return Object.freeze({ id: R.id, kociol: R.kociol, L: R.L, M: R.L * RURA_T_NA_J, sValve, sKol, zgodaWarga: ZGODA_WARGA[R.kociol] });
}));
/**
 * ZAMÓWIENIE → PIERWSZE ZIARNO NA KOŃCU TAŚMY [s], na stanowisko (`STANOWISKA`, czyli kocioł `KOTLY` o tym samym
 * indeksie): otwarcie zasuw (ok. 0,36 s do 90 %) + droga od najdalszej zasuwy do końca taśmy / prędkość taśmy — nastawa
 * wyprzedzenia zamówienia wsadu z DŁUGOŚCI TAŚMY (etap 5a: 28,0 / 24,9 / 22,4 s).
 */
export const JAZDA_ZIARNA = Object.freeze(STANOWISKA.map((st) => 0.36 + (st.geo.belt.length - Math.max(...st.geo.belt.gateS)) / RUDA_TUNE.beltSpeed));
/**
 * DROGA GAZU kotła i do jego komina [j.] (układ kompleksu): `zbiorcza` — od końca rury gazu komory (pion przy kotle)
 * w dół pod pokład, rurą zbiorczą wzdłuż z do osi separatora i wzdłuż x do jego wlotu (przed rozdziałem); `kanal` —
 * walczakiem separatora do wylotu dymu jednostki komina, kanałem pod pokładem do skrzyni filtra (jak `KOMIN_KANAL_LEN`).
 */
export const DROGI_GAZU = Object.freeze(KOTLY.map((K, i) => {
  const [px, pz] = GAZ_B.piony[i];
  const U = KOMINY_B[i];
  const drop = GAS.y - GAS_UNDER_YK;
  const zbiorcza = drop + Math.abs(pz - SEPARATOR_B.z) + Math.abs(px - SEPARATOR_B.x0);
  const kanal = (U.sep.x - SEPARATOR_B.x0) + (U.duct.zDrop - SEPARATOR_B.z) + (SEPARATOR_B.y - U.duct.y) + (U.duct.zRise - U.duct.zDrop) + (DECK + 40 - U.duct.y);
  return Object.freeze({ kociol: K.id, zbiorcza, kanal });
}));

// --- etap 7a (magazyn trzech metali i kosz złomu — model) — nowe eksporty; liczby układu powyżej bez zmian (poza MAG_K: D-10)
/** Towar wydawania wyrobu z metalem głównym m (0 stal, 1 miedź, 2 glin) — id z `src/data/resources.js`. */
export const TOWARY_METALI = Object.freeze(['steel', 'copper_wire', 'aluminum']);
const zone = (metal, nazwa, place) => Object.freeze({ metal, towar: TOWARY_METALI[metal], nazwa, place: Object.freeze(place.map((h) => Object.freeze(h.map(Object.freeze)))) });
/**
 * STREFY METALI w składach (projekt § 4: programy wyrobów — K: glin i stal w kasetach, R: miedź i stal w kręgach). Strefa:
 * metal, towar, pierścienie miejsc [połowa W, połowa E] (kolejność węża — wiek rośnie wzdłuż rzędu, gradient żaru).
 * Strefa ma miejsca w OBU połowach (dwie suwnice i dwa podnośniki dzielą pracę każdego metalu). Z góry: skład K — GLIN
 * w polu północno-zachodnim (kolumna 0 i wiersz 2 połowy W, [3, 0]), STAL — rząd południowy z [4, 2]; skład R — STAL
 * w pasie północnym przy podnośnikach (wiersz 0 i środek wiersza 1), MIEDŹ — pas południowy (skraje wiersza 1, wiersz 2).
 * Pojemność stref z rachunku partii: partia ok. 230 t = 5–6 wyrobów (+ niepełny) przychodzi w ok. 90 s, więc strefa
 * musi pomieścić partię: K 6 / 6, R stal 6 / miedź 8 (kręgi na zmianę Z1 / Z2 — po 3 na połowę).
 */
export const STREFY_B = Object.freeze({
  K: Object.freeze([
    zone(2, 'GLIN', [[[2, 2], [1, 2], [0, 2], [0, 1], [0, 0]], [[3, 0]]]),
    zone(0, 'STAL', [[[2, 3], [1, 3], [0, 3]], [[4, 2], [4, 3], [3, 3]]])
  ]),
  R: Object.freeze([
    zone(0, 'STAL', [[[1, 0], [0, 0], [2, 1]], [[4, 0], [5, 0], [3, 1]]]),
    zone(1, 'MIEDŹ', [[[0, 1], [1, 1], [1, 2], [0, 2]], [[5, 1], [4, 1], [4, 2], [3, 2]]])
  ])
});
/**
 * PASY STREF NA POSADZCE (dane dla obrazu): prostokąty [x0, z0, x1, z1] pod miejscami strefy — w każdym wierszu ciągły
 * pas przez sąsiednie kolumny tej samej strefy, 24 j. poza obrysem miejsca (obrys rysuje `magazynBryly.js` 12 j. poza
 * wyrobem). Pasy różnych stref ani wierszy nie nachodzą na siebie (test).
 */
export const PASY_STREF = Object.freeze((() => {
  const out = [];
  for (const [id, B] of [['K', MAG_K], ['R', MAG_R]]) {
    STREFY_B[id].forEach((S, zi) => {
      const cells = S.place.flat();
      for (let r = 0; r < B.rows.length; r++) {
        const cs = cells.filter((q) => q[1] === r).map((q) => q[0]).sort((a, b) => a - b);
        for (let k = 0; k < cs.length;) {
          let e = k;
          while (e + 1 < cs.length && cs[e + 1] === cs[e] + 1) e++;
          const m = 24;
          out.push(Object.freeze({ bay: id, strefa: zi, metal: S.metal, nazwa: S.nazwa, r: Object.freeze([B.cols[cs[k]] - B.hx - m, B.rows[r] - B.hz - m, B.cols[cs[e]] + B.hx + m, B.rows[r] + B.hz + m]) }));
          k = e + 1;
        }
      }
    });
  }
  return out;
})());
/**
 * UKŁAD MAGAZYNU BATERII dla modelu (`createWarehouse({ layout: MAGAZYN_BATERII, metale: true, kosz: KOSZ_ZLOMU })`):
 * składy z D-10 i strefami metali, TOR KASETY (`trackPath` — łamana od końca toru WYJAZD przez dwa zakręty do węzła
 * podnośnika E; węzeł W leży dalej na tym samym wierszu), wysokość toru.
 */
export const MAGAZYN_BATERII = Object.freeze({
  ...MAGAZYN_B,
  K: Object.freeze({ ...MAG_K, strefy: STREFY_B.K }),
  R: Object.freeze({ ...MAG_R, strefy: STREFY_B.R }),
  trackPath: TOR_KASETY.pts,
  trackY: TOR_KASETY.y
});
/**
 * KOSZ ZŁOMU MIESZANEGO (D-11; miejsce z raportu 4b-a: pokład przy wylocie tunelu PRZETOP, zatoka `scrap`, winda Z).
 * Odpad (metal mieszany przy zmianie metalu, zimne czoło i ogon, arkusz bez wózka chwytu) leci z tunelu w osi linii jako
 * arkusz 640 × 200 × 9 j. — kosz musi przyjąć cały arkusz, a arkusz musi wyjść z tunelu, zanim opadnie, więc kosz stoi
 * W OSI za wylotem i ma 720 j. długości (w 4b-a: 380 j. — arkusz by się nie zmieścił). POLE KOSZA łapie kawałek tuż za
 * wylotem (prędkość względna 0 na końcu hamowania, a ≤ ok. 250 j./s² przy 1,0 Q), opuszcza go na stos (płasko), a przy
 * WYMIANIE kosza trzyma nadlatujące kawałki w powietrzu.
 *   x0…x1, z0…z1 — obrys kosza na STANOWISKU ŁAPANIA (pokład, wierzch K-7 y0 + h = −654: 18 j. pod dnem tunelu),
 *   wall / floor — ściany i dno [j.]; `wylotX` — koniec lotu kawałka w tunelu (czoło, układ kompleksu), `lotY` — środek
 *   arkusza w locie (K-7), `linia` — ramka linii (x, z kompleksu = x, z dzielenia + ramka);
 *   ODBIÓR — stanowisko wymiany przy windzie Z (ciężarówka z hakiem zjeżdża windą do pokładu i wciąga kosz wzdłuż x):
 *   kosz jedzie z łapania w +z o `dz`, potem w −x o `dx` (dwa odcinki z postojem — słupki tunelu przetopu stoją przy
 *   x ≤ 11 828, z ≤ 9 186; po skosie kosz by je zahaczył); lico windy Z jak w 4b-a (x 12 270 — 20 j. za koszem);
 *   masa pustego kosza [t], POJEMNOŚĆ [t] (stos płaskich arkuszy co 12 j. — 12 arkuszy w 150 j. głębi to ok. 60 t),
 *   PRÓG wymiany [t] (rachunek: złom ok. 27 t na obrót baterii — 3 zmiany × ok. 10,7 t + drobne cięć; próg 25 t + najwyżej
 *   jedna zmiana w toku 15 t + drobne < pojemność), postój na odbiorze `wydanie` [s], granice przesuwu kosza [v, a, j],
 *   pole: granica hamowania [j./s²], opuszczanie [v, a, j], luz czoła przed ścianą [j.].
 */
const PRZ_T = TUNELE_B.find((t) => t[0] === 'przetop')[1];
const KOSZ_LEN = 720;
const KOSZ_W = 320;
const KOSZ_Z = (PRZ_T.z0 + PRZ_T.z1) / 2;
const KOSZ_X0 = PRZ_T.x1 + 10;
const ODB_X1 = PRZ_T.x1 + 390;                                       // lico windy Z − 20 (4b-a)
const ODB_DZ = KOSZ_W + 80;
export const KOSZ_ZLOMU = Object.freeze({
  x0: KOSZ_X0, x1: KOSZ_X0 + KOSZ_LEN, z0: KOSZ_Z - KOSZ_W / 2, z1: KOSZ_Z + KOSZ_W / 2,
  y0: DECK, h: 170, wall: 20, floor: 20,
  wylotX: PRZETOP.x1 + XL, lotY: k7(HALA.passY), linia: Object.freeze({ x: XL, z: ZL }),
  odbior: Object.freeze({ x0: ODB_X1 - KOSZ_LEN, x1: ODB_X1, z0: KOSZ_Z - KOSZ_W / 2 + ODB_DZ, z1: KOSZ_Z + KOSZ_W / 2 + ODB_DZ, dz: ODB_DZ, dx: ODB_X1 - (KOSZ_X0 + KOSZ_LEN) }),
  masa: 6, pojemnosc: 50, prog: 25, wydanie: 8,
  lim: Object.freeze([60, 30, 120]),
  pole: Object.freeze({ aMax: 600, lim: Object.freeze([120, 200, 900]), luz: 15, szczelina: 3 })
});
/**
 * PŁYTY POKŁADU pod koszem (dołożyć do `POKLAD_B` przy montażu — D-11): łapanie (na wschód od płyty `wschod-tunele`, która
 * niesie zachodni koniec kosza) i pas odbioru z drogą kosza; bez nakładania z `POKLAD_B` (test).
 */
export const PLYTY_KOSZA = Object.freeze([
  Object.freeze({ id: 'kosz-lapanie', r: Object.freeze([TUNNELS_X1, KOSZ_ZLOMU.z0 - 20, KOSZ_ZLOMU.x1 + 20, PRZETOP_APRON[3]]) }),
  Object.freeze({ id: 'kosz-odbior', r: Object.freeze([KOSZ_ZLOMU.odbior.x0 - 20, PRZETOP_APRON[3], KOSZ_ZLOMU.x1 + 20, KOSZ_ZLOMU.odbior.z1 + 20]) })
]);

// ---------------------------------------------------------------------------
// (K2-W, wada W9 krytyka) RAMKI WIDOKÓW WTYCZKI DZIELNICY (`huta/wtyczkaBaterii.js`). Gospodarz (`frameBox` w
// `dema/ring-dzielnica.js`) dopasowuje kadr do prostokąta ramki z marginesem 1,08 przy mniejszym z dwóch przybliżeń (okno
// / szerokość ramki, okno / wysokość ramki) i stawia kamerę w środku ramki — przy 32:9 (5 120 × 1 440) kadr ogranicza
// WYSOKOŚĆ ramki, a jej ŚRODEK ustala, co widać po bokach. Ramka = obrys objętości treści [x0, z0, x1, z1, h0, h1] (układ
// kompleksu, wysokości rysunku — te same, z których liczą kadry strony baterii) + margines; `srodekX` — ramka poszerzona
// symetrycznie wokół podanego x (kadr 32:9 wyśrodkowany na zakładzie zamiast na treści). Rachunek rzutu (perspektywa kamery
// z góry na wysokościach rysunku, 32:9 i 16:9, z panelem gospodarza i bez) w teście `ringDzielnicaHuta`.
/** Taśmy rudy od grzbietu do kotła: pas ±`ESTAKADA_PAS` wokół łamanej planu, wysokość do końca taśmy przy kotle. */
const VOL_TASMY = TASMY.flatMap((T) => T.plan.slice(1).map((b, i) => {
  const a = T.plan[i];
  return V(Math.min(a[0], b[0]) - ESTAKADA_PAS, Math.min(a[1], b[1]) - ESTAKADA_PAS, Math.max(a[0], b[0]) + ESTAKADA_PAS, Math.max(a[1], b[1]) + ESTAKADA_PAS, 0, drawZ(KOMPLEKS.tail.y - KOMPLEKS.planeY));
}));
/** Zasieki (mur zasieku na wysokości stanowiska). */
const VOL_ZASIEKI = STANOWISKA.map((s) => V(s.zasiek[0], s.zasiek[1], s.zasiek[2], s.zasiek[3], H_SCENY.stanowisko0, H_SCENY.stanowisko1));
/** Pas dokowy od granicy dzielnicy do okręgu obrotu S-C (statek: wysokość kadłuba proxy ok. 120 j.). */
const VOL_PAS_STATKI = V(PAS.x0, PAS.v - STATEK.rObrotu, STANOWISKA[2].dx + STATEK.rObrotu, PAS.v + STATEK.rObrotu, 0, 120);
/** Objętości treści widoków dzielnicy (układ kompleksu). */
export const OBJETOSCI_B = Object.freeze({
  kotly: VOL_KOTLY, kominy: VOL_KOMINY, magazyny: VOL_MAG, stanowiska: VOL_ST, zasieki: VOL_ZASIEKI, tasmy: Object.freeze(VOL_TASMY),
  pas: Object.freeze([VOL_PAS_STATKI]), plyty: VOL_PLYTY, hala: Object.freeze([VOL_HALA])
});
/** Środek zakładu z pasem dokowym w x (układ kompleksu). */
export const SRODEK_ZAKLADU_X = (OBRYS_PAS[0] + OBRYS_PAS[2]) / 2;
/** Ramka widoku [x0, z0, x1, z1] (układ kompleksu): obrys objętości `vol` + `margin`; `srodekX` — poszerzona symetrycznie wokół x. */
export function ramkaWidoku(vol, { margin = 200, srodekX = null } = {}) {
  let x0 = Infinity; let z0 = Infinity; let x1 = -Infinity; let z1 = -Infinity;
  for (const v of vol) { x0 = Math.min(x0, v[0]); z0 = Math.min(z0, v[1]); x1 = Math.max(x1, v[2]); z1 = Math.max(z1, v[3]); }
  x0 -= margin; z0 -= margin; x1 += margin; z1 += margin;
  if (srodekX !== null) {
    const h = Math.max(srodekX - x0, x1 - srodekX);
    x0 = srodekX - h; x1 = srodekX + h;
  }
  return [x0, z0, x1, z1];
}
