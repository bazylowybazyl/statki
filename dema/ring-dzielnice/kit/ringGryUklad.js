// DZIELNICE RINGU — RING Z GRY w demie: dopasowanie (czysta matematyka, bez three i DOM).
//
// Demo dzielnic liczy w układzie łuku: s — długość wzdłuż ringu na promieniu R0 (s = 0 — oś wjazdu K-7 portu dema,
// +s w prawo na ekranie), v — odległość promieniowa od krawędzi ścian ringu. R0 = YARD_R0 = 43 752 = promień krawędzi
// ścian ringu Ziemi w grze (`createHaloRingLayout().radii.rim`). Ten moduł przekłada układ prawdziwego ringu Ziemi
// (kąty lokalne θ grupy ringu, three: x w prawo, y w górę, przed obrotem grupy) na s dema i odwrotnie, wybiera
// obrót grupy ringu (kompleks portu 0 — hala K-7 gracza — w osi wjazdu dema) i listuje stałe elementy ringu (hale K-7,
// zatoki, tranzyty), które wypadają pod łukiem dzielnic. Do tego TRANZYT i PŁYTA ringu w kolizjach dema (liczby obrazu
// i kolidera gry) oraz otwór w dachu nad tunelem tranzytu.
import { HALO_STATION_ANGLE, HALO_TRANSIT, haloPortSites } from '../../../src/3d/haloRing/haloRingConfig.js';
import { PORT_PAD_H } from '../../../src/3d/haloRing/haloRingRoofPlan.js';
import { HALO_COLLISION } from '../../../src/game/haloRingCollision.js';
import { haloRingLayoutFor } from '../../../src/game/haloRingPlanets.js';
import { YARD_R0, sector, yardPoint } from './uklad.js';

const TAU = Math.PI * 2;
const wrapPi = (a) => a - TAU * Math.round(a / TAU);

/** Układ ringu Ziemi z gry (ten sam, który budują obraz i kolizje: promień planety i ziarno z profilu). */
export function earthRingLayout() {
  return haloRingLayoutFor({ id: 'earth', name: 'Earth' });
}

/**
 * Obrót grupy ringu (three, wokół +Z): kompleks 0 (w grze kąt stacji Ziemi, three −π/4) w osi wjazdu dema — prosto
 * w dół ekranu (three −π/2). W grze ring Ziemi ma obrót 0 (port na π/4 gry, w prawo w dół od planety).
 */
export const RING_ROT = -Math.PI / 2 - HALO_STATION_ANGLE;

/** Środek ringu w świecie gry dema: początek układu P0 leży na krawędzi ścian, środek R0 nad nim (−y gry). */
export function ringCenter(P0, R0 = YARD_R0) {
  return { x: P0.x, y: P0.y - R0 };
}

/** Kąt lokalny ringu θ (three, przed obrotem grupy) → s dema (łuk na promieniu R0 od osi wjazdu). */
export function thetaToS(theta, rot = RING_ROT, R0 = YARD_R0) {
  return wrapPi(theta + rot + Math.PI / 2) * R0;
}

/** s dema → kąt lokalny ringu θ w [0, 2π). */
export function sToTheta(s, rot = RING_ROT, R0 = YARD_R0) {
  const a = s / R0 - Math.PI / 2 - rot;
  return ((a % TAU) + TAU) % TAU;
}

/** Przekrój ringu Ziemi wobec przekroju dema (v = r − R0): krawędź ścian, podłoga, kadłub, ściany w z. */
export function ringFit(layout = earthRingLayout(), R0 = YARD_R0) {
  const r = layout.radii;
  return {
    R0,
    rim: r.rim,
    gap: R0 - r.rim,                 // > 0 — szpara między krawędzią ścian a rzędem przy ringu, < 0 — zachodzenie
    vFloor: r.floorMid - R0,         // podłoga habitatu (płaszczyzna gry przecina ją w połowie wstęgi)
    vBack: r.back - R0,              // spód kadłuba ringu (strona planety)
    wallHeight: layout.wallHeight,   // ściany od podłogi do krawędzi
    wallZ: [layout.z.topIn, layout.z.roof],   // górna ściana: lico od habitatu … dach (dolna — lustrzanie)
    width: layout.width,
    planetRadius: layout.planetRadius
  };
}

/**
 * Stałe elementy ringu Ziemi w s dema: hale K-7 i zatoki czterech kompleksów portu (co 90°) i cztery tranzyty
 * (w połowie między kompleksami). `s` — środek, `s0…s1` — zasięg na promieniu R0 (szerokość z układu gry na podłodze).
 */
export function ringPortElements(layout = earthRingLayout(), rot = RING_ROT, R0 = YARD_R0) {
  const fm = layout.radii.floorMid;
  const out = [];
  // haloPortSites: hale K-7 i zatoki czterech kompleksów, potem cztery portale tranzytów (complex −1)
  const KIND = { k7: 'hala K-7', dock: 'zatoka', transit: 'tranzyt' };
  for (const site of haloPortSites(fm)) {
    const s = thetaToS(site.theta, rot, R0);
    const half = (site.halfS / fm) * R0;
    const id = site.kind === 'k7' ? `K-7 #${site.complex}` : site.kind === 'dock' ? `zatoka Z-0${site.index + 1}` : `tranzyt T-0${site.index + 1}`;
    out.push({ kind: KIND[site.kind] || site.kind, complex: site.complex, id, theta: site.theta, s, s0: s - half, s1: s + half });
  }
  return out.sort((a, b) => a.s - b.s);
}

/**
 * TRANZYT RINGU Z GRY w przekroju dema: v (od krawędzi ścian) i pół-szerokości w poprzek tunelu (j. świata na promieniu
 * R0 + v) — liczby obrazu (wyściółka i portale tranzytu, `haloRingRoofPlan.js`) i kolidera gry (`haloRingCollision.js`).
 */
export function ringTransitFit(layout = earthRingLayout(), R0 = YARD_R0) {
  const T = HALO_TRANSIT;
  const r = layout.radii;
  const frameR = r.floorMid + PORT_PAD_H;          // płyta portu nad podłogą — od niej liczy y wyściółka tranzytu
  const slab = frameR - r.back;
  return {
    clear: T.halfWidth,                             // światło tunelu (ściany wyściółki: halfWidth … halfWidth + wall)
    gap: T.halfWidth + T.wall,                      // przelot w płycie: wycięcie terenu i kadłuba = przelot kolidera gry
    frame: T.halfWidth + T.wall + T.frame,          // zewnętrzna krawędź słupów portalu
    gapS: ((T.halfWidth + T.wall) * R0) / r.floorMid,   // pół przelotu w s dema (kąt kolidera gry na floorMid × R0)
    vFloor: r.floorMid - R0,                        // podłoga habitatu (płaszczyzna gry przecina ją w połowie wstęgi)
    vBack: r.back - R0,                             // tył kadłuba (strona Ziemi)
    // portale na obu wylotach (słupy x ∈ [gap, frame], nadproże nad światłem): od habitatu y −60…150 nad płytą portu,
    // od Ziemi −płyta −150…+60
    portalHab: [frameR - 60 - R0, frameR + 150 - R0],
    portalEarth: [frameR - slab - 150 - R0, frameR - slab + 60 - R0]
  };
}

/**
 * PŁYTA RINGU Z GRY w kolizjach dema (2026-11-22; zgłoszenie użytkownika: „statek wlatuje w podłogę ringu, a nie
 * w dziurę — dziury mają złą lokalizację” — kolizje miały zastępczy pas v −1 500…0, czyli habitat, a płytę wolną).
 * Jak kolider gry (`HaloRingCollider._floor`): płyta od tyłu kadłuba − odstęp do podłogi + max(płyta portu, teren)
 * + odstęp, przelot tranzytu ±(halfWidth + wall) kątem na floorMid (krawędź płyty na promieniu), habitat nad podłogą
 * wolny. Dokłada słupy portali tranzytów (stoją w płaszczyźnie gry; kolider gry ich nie zna — w demie statek nie
 * przelatuje przez widoczną bryłę). Wielokąty wypukłe: kawałki łuku ≤ `piece` j., wierzch kawałka na najwyższym
 * terenie w nim (`heightAt(s)` — teren nad podłogą przy z = 0; null — płasko).
 * @param {object} o
 * @param {number[]} o.transits s tranzytów (dema)
 * @param {number} [o.sMin] [o.sMax] zakres łuku (domyślnie cały ring: ±π·R0)
 * @returns {{ id: string, tag: string, zone: string, part: null, points: number[][] }[]} zone 'SLAB' / 'PORTAL'
 */
export function ringSlabSolids({ fit = ringTransitFit(), transits = [], sMin = -Math.PI * YARD_R0, sMax = Math.PI * YARD_R0, heightAt = null, piece = 450 } = {}) {
  const C = HALO_COLLISION;
  const vLo = fit.vBack - C.clearance;
  const out = [];
  const spans = [];
  let a = sMin;
  for (const [g0, g1] of transits.map((s) => [s - fit.gapS, s + fit.gapS]).sort((p, q) => p[0] - q[0])) {
    if (g1 <= sMin || g0 >= sMax) continue;
    if (g0 > a) spans.push([a, g0]);
    a = Math.max(a, g1);
  }
  if (sMax > a) spans.push([a, sMax]);
  for (const [s0, s1] of spans) {
    const n = Math.max(1, Math.ceil((s1 - s0) / piece));
    for (let k = 0; k < n; k++) {
      const p0 = s0 + ((s1 - s0) * k) / n;
      const p1 = s0 + ((s1 - s0) * (k + 1)) / n;
      let h = 0;
      if (heightAt) {
        const m = Math.max(2, Math.ceil((p1 - p0) / 150) + 1);
        for (let j = 0; j < m; j++) h = Math.max(h, Number(heightAt(p0 + ((p1 - p0) * j) / (m - 1))) || 0);
      }
      out.push({ id: 'PŁYTA RINGU', tag: 'ring', zone: 'SLAB', part: null, points: sector(p0, p1, vLo, fit.vFloor + Math.max(C.padHeight, h) + C.clearance) });
    }
  }
  for (const sT of transits) {
    if (sT < sMin || sT > sMax) continue;
    const pt = (x, v) => yardPoint(sT + (x * YARD_R0) / (YARD_R0 + v), v);
    for (const [v0, v1] of [fit.portalHab, fit.portalEarth]) {
      for (const side of [-1, 1]) {
        const x0 = side * fit.gap;
        const x1 = side * fit.frame;
        out.push({ id: 'PORTAL TRANZYTU', tag: 'ring', zone: 'PORTAL', part: null, points: [pt(x0, v0), pt(x1, v0), pt(x1, v1), pt(x0, v1)] });
      }
    }
  }
  return out;
}

/**
 * Otwór w dachu ringu (górna ściana nad płaszczyzną gry) nad tunelem tranzytu — wycięcie `setCuts` (układ dema):
 * od portalu po stronie Ziemi do portalu po stronie habitatu, w poprzek do krawędzi przelotu z zapasem. Kształt
 * wycięcia gry to prostokąt zaokrąglony promieniem mniejszej półosi. Przy obu licach płyty ma odsłonić całe
 * światło tunelu. Miękki brzeg (HALO_FG.cutSoft) leży na zewnątrz.
 */
export function transitOpening(s, fit = ringTransitFit()) {
  const v0 = fit.portalEarth[0];
  const v1 = fit.portalHab[1];
  const v = (v0 + v1) / 2, b = (v1 - v0) / 2;
  // Maksymalny ubytek szerokości przy licach płyty liczymy po łuku narożnika o promieniu b.
  // Przy krótszej półosi a promień jest mniejszy, więc ubytek też jest mniejszy.
  const dv = Math.max(v - fit.vBack, fit.vFloor - v);
  const ubytek = b - Math.sqrt(b * b - dv * dv);
  const a = Math.max(fit.gap + 60, Math.ceil(fit.clear + ubytek));
  return { s, v, a, b };
}

/** Kompleksy portu ringu (hala + jej zatoki), których którykolwiek element zachodzi na łuk [a, b] dema. */
export function complexesInArc(elements, a, b) {
  const set = new Set();
  for (const e of elements) if (e.complex >= 0 && e.s1 > a && e.s0 < b) set.add(e.complex);
  return set;
}

/** Element pod łukiem dzielnic: nazwa dzielnicy (parts: [{ id, sMin, sMax }]) albo null. */
export function partAtS(parts, s) {
  for (const p of parts) if (s >= p.sMin && s <= p.sMax) return p;
  return null;
}
