// HUTA — KOMPLEKS, RUNDA 3, ETAP 2 (HUTA NA RINGU): BRYŁY KOLIZJI W PŁASZCZYŹNIE LOTU (czyste liczby, bez three i DOM).
//
// Zasada dzielnic (`dema/ring-dzielnice/README.md`, reguła `dzielnice-ringu`): bryła obrazu, która stoi w płaszczyźnie lotu
// albo ją przecina (K-7 od ~40 do ~250), MUSI mieć wypukły wielokąt kolizji; nad korytarzem lotu (spód ≥ 400) — tylko
// zestaw FG; pod płaszczyzną (< 40) — bez kolizji. W kompleksie huty rysunek elementów (kocioł, pomost, estakada, komin)
// idzie warstwą BG, więc statek gracza nad nimi wyszedłby NA bryle ponad nią — wielokąt obejmuje też to, co stoi nad
// płaszczyzną lotu i jest z nią połączone (pomost kotła na kołnierzu, dźwigar estakady, trzon komina).
//
// Wszystko z tych samych stałych co bryły obrazu (`uklad.js`, `wytop/geometria.js`, `formowanie/geometria.js`,
// `komin.js`, obwiednia suwnic jak `widoki.js`); test zgodności obrysu obrazu i kolizji: `tests/hutaKompleks.test.mjs`
// („kompleks/kolizje”) — każda instancja budowli kompleksu, której wysokość wchodzi w pas lotu, leży w wielokątach.
// Układ: kompleks (x wzdłuż ringu od osi toru rudy, z = v, wysokości K-7). `complexSolids(dx, dz)` przesuwa do układu
// dzielnicy (`dzielnica.js`: x dzielnicy = x kompleksu + DX).
import { KOMORA } from '../wytop/geometria.js';
import { DOK_ZUZLA, NACZYNIE } from '../formowanie/geometria.js';
import { KOMPLEKS, MAGAZYN, POKLAD, STANOWISKO } from './uklad.js';
import { KOMIN } from './komin.js';

const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
const DEG = Math.PI / 180;

/** Pas płaszczyzny lotu (K-7) według kontraktu dzielnic: bryła z wysokością w [y0, y1] koliduje. */
export const PAS_LOTU = Object.freeze({ y0: 40, y1: 250 });

/**
 * Nastawy wielokątów: `margin` — zapas od obrysu obrazu [j.] (kocioł, komin, magazyny, stanowisko), `circle` — liczba boków
 * wielokąta opisanego na okręgu (zawiera okrąg: promień wierzchołków r / cos(π / n)), `pierShip` — zapas pirsu od strony
 * statku rudy (burta 40 j. od pirsu; pole stanowiska z luzem 30 j. musi zostać wolne).
 */
export const KOLIZJE = Object.freeze({ margin: 20, circle: 24, stackSides: 12, pierShip: 8 });

/** Wielokąt opisany na okręgu (cx, cz, r): n wierzchołków przeciwnie do ruchu wskazówek w (x, z). */
export function circlePoly(cx, cz, r, n = KOLIZJE.circle) {
  const R = r / Math.cos(Math.PI / n);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * (2 * Math.PI / n);
    out.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]);
  }
  return out;
}
/** Otoczka wypukła (łańcuch monotoniczny), bez punktów współliniowych. */
export function convexHull(points) {
  const p = points.map((q) => [q[0], q[1]]).sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 1e-9) lower.pop(); lower.push(q); }
  const upper = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 1e-9) upper.pop(); upper.push(q); }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}
const rectPts = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const grow = (r, m) => [r[0] - m, r[1] - m, r[2] + m, r[3] + m];
/** Wielokąt prostokąta [x0, z0, x1, z1] (bateria pieców — te same bryły co `complexSolids`). */
export const rectPoints = (r) => rectPts(r[0], r[1], r[2], r[3]);
/** Prostokąt powiększony o `m` z każdej strony. */
export const growRect = grow;

/**
 * KOCIOŁ Z POMOSTEM (plan): największy promień naczynia w pasie lotu i nad nim — kołnierz `NACZYNIE.flange.rOut`,
 * pierścień podpór `NACZYNIE.ring.r1` (w płaszczyźnie gry), głowice nóg `legs.rHead` — pomost wytopu `KOMORA.deck`
 * (prostokąt na kołnierzu: zatoka taśmy, okap przesypu, radiatory, kabina) i pion rury zbiorczej gazu
 * (`KOMORA.gaz.pipe`: azymut `az`, promień `r1`, schodzi po płaszczu przez płaszczyznę gry do hali) i pion rury żużla do
 * doku na pokładzie hali (`DOK_ZUZLA`: azymut `az`, pion na promieniu `r1` — `formowanie/otoczenie.js` slagChutePath).
 */
export function vesselOutline() {
  return vesselOutlineAt(XC, ZC);
}
/** (bateria pieców) Obrys kotła z pomostem jak `vesselOutline`, dla kotła o środku (x, z) w układzie kompleksu. */
export function vesselOutlineAt(x, z) {
  const r = Math.max(NACZYNIE.flange.rOut, NACZYNIE.ring.r1, NACZYNIE.legs.rHead);
  const P = KOMORA.gaz.pipe;
  const a = P.az * DEG;
  const D = KOMORA.deck;
  return {
    x, z, r,
    deck: [D.x0 + x, D.z0 + z, D.x1 + x, D.z1 + z],
    pipe: { x: x + Math.cos(a) * P.r1, z: z + Math.sin(a) * P.r1, r: P.rh },
    chute: { x: x + Math.cos(DOK_ZUZLA.az * DEG) * DOK_ZUZLA.r1, z: z + Math.sin(DOK_ZUZLA.az * DEG) * DOK_ZUZLA.r1, r: DOK_ZUZLA.pipeR }
  };
}
/** Wielokąt „kocioł z pomostem” (otoczka: okrąg naczynia, pomost, pion rury gazu, pion rury żużla) z zapasem `M`. */
export function vesselSolidPoints(V, M = KOLIZJE.margin) {
  const deck = grow(V.deck, M);
  return convexHull([
    ...circlePoly(V.x, V.z, V.r + M),
    ...rectPts(deck[0], deck[1], deck[2], deck[3]),
    ...circlePoly(V.pipe.x, V.pipe.z, V.pipe.r + M, 8),
    ...circlePoly(V.chute.x, V.chute.z, V.chute.r + M, 8)
  ]);
}
/** Wielokąt trzonu komina (pierścień przy płaszczyźnie gry `rBase` + 6) o środku (x, z) — wielokąt opisany. */
export function stackSolidPoints(x, z, rBase, M = KOLIZJE.margin) {
  return circlePoly(x, z, rBase + 6 + M, KOLIZJE.stackSides);
}

/** Obwiednia składu magazynu [x0, z0, x1, z1]: posadzka (`bayFloor`) i suwnice (dźwigary, nogi, wózki — jak `widoki.js`). */
export function bayEnvelope(B) {
  const S = MAGAZYN.suwnica;
  const ex = Math.max(S.legX, S.girderX + S.girderW / 2, S.trolleyX) + 4;
  return [
    Math.min(B.x0, B.cols[0] - ex), Math.min(B.rails[0] - 17, B.rails[0] - 38),
    Math.max(B.x1, B.cols[B.cols.length - 1] + ex), Math.max(B.rails[1] + 17, B.rails[1] + 38)
  ];
}

/**
 * Wypukłe bryły kolizji kompleksu w płaszczyźnie lotu (układ kompleksu przesunięty o `dx`, `dz`): { id, tag, points }.
 * Tag 'bar' — budowla (kontrakt dzielnic); `part` — nazwa części do opisu.
 */
export function complexSolids(dx = 0, dz = 0) {
  const M = KOLIZJE.margin;
  const V = vesselOutline();
  const out = [];
  const add = (id, part, points) => out.push({ id, tag: 'bar', part, points: points.map(([x, z]) => [x + dx, z + dz]) });
  // kocioł z pomostem i pionem rury gazu — jedna otoczka wypukła
  add('HUTA kocioł z pomostem', 'kociol', vesselSolidPoints(V, M));
  // estakada taśmy rudy: kozły (nogi ±100 j. od osi) i dźwigar — pas pokładu pod estakadą (`POKLAD` ±150 j.)
  for (const id of ['estakada-z', 'estakada-x']) {
    const r = POKLAD.pieces.find((p) => p.id === id).r;
    add(`HUTA ${id}`, 'estakada', rectPts(r[0], r[1], r[2], r[3]));
  }
  // stanowisko rudy (zasiek, nabrzeże, dmuchawa z cyklonem; pachołki na narożach platformy) i pirs (odbojnice od
  // strony statku: `pierShip` j. — burta frachtowca stoi 40 j. od pirsu, pole stanowiska z luzem 30 j. musi zostać wolne)
  {
    const r = grow([STANOWISKO.x0, STANOWISKO.z0, STANOWISKO.x1, STANOWISKO.z1], M);
    add('HUTA stanowisko rudy', 'stanowisko', rectPts(r[0], r[1], r[2], r[3]));
  }
  {
    const r = POKLAD.pieces.find((p) => p.id === 'pirs').r;
    add('HUTA pirs rudy', 'pirs', rectPts(r[0] - KOLIZJE.pierShip, r[1], r[2] + M, r[3] + M));
  }
  // komin: trzon (pierścień przy płaszczyźnie gry rBase + 6) — wielokąt opisany
  {
    const ST = KOMIN.stack;
    add('HUTA komin', 'komin', stackSolidPoints(ST.x, ST.z, ST.rBase, M));
  }
  // magazyny wyrobów K i R: posadzka z suwnicami (nogi, dźwigary) i wyroby na miejscach
  for (const B of [MAGAZYN.K, MAGAZYN.R]) {
    const r = grow(bayEnvelope(B), M);
    add(`HUTA magazyn ${B.id}`, `magazyn-${B.id}`, rectPts(r[0], r[1], r[2], r[3]));
  }
  return out;
}

/** Punkt w wielokącie wypukłym (dowolny obieg) z tolerancją `tol` [j.] na zewnątrz. */
export function inConvex(points, x, z, tol = 0) {
  const n = points.length;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const len = Math.sqrt(ex * ex + ez * ez) || 1;
    const c = (ex * (z - a[1]) - ez * (x - a[0])) / len;
    if (Math.abs(c) <= tol) continue;
    const s = c > 0 ? 1 : -1;
    if (sign === 0) sign = s; else if (s !== sign) return false;
  }
  return true;
}
