// Generator statków 3D — bryły (czysty moduł: bez three, bez DOM, działa w Node).
//
// Bryła = { sciany, wypukla }. Ściana = { w, n, lico, rola, nw? }:
//   w    — wielokąt 3D (punkty [x, y, z]) w obiegu PRZECIWNYM do zegara patrząc z zewnątrz,
//   n    — normalna jednostkowa na zewnątrz,
//   lico — rodzaj lica (LICO z kontraktu; trafia do `dane.w` wierzchołków),
//   rola — rola w budowie bryły ('gora', 'bok', 'dol', 'faza', 'ciecie', …) — po niej fazowanie znajduje krawędzie,
//   nw   — (tylko bryły obrotowe i rury) normalne per wierzchołek: gładko po obwodzie, twardo na krawędziach.
//
// Bryły WYPUKŁE (pryzmy, skrzynie, walce) można ciąć płaszczyznami (`tnij`) — przekrój jest domykany, więc wynik
// zostaje zamkniętą bryłą wypukłą. Faza krawędzi to PRAWDZIWA geometria: cięcie płaszczyzną przez krawędź
// (ściana z licem FAZA), nie sztuczka w shaderze — łapie światło i rzuca cień.
//
// ZAMKNIĘTOŚĆ: punkt przecięcia krawędzi z płaszczyzną liczy się zawsze od „mniejszego” końca krawędzi, więc dwie
// ściany dzielące krawędź dostają ten sam punkt BIT W BIT. Dzięki temu siatka po cięciach, fazach i podziale
// siatkowym nie ma szczelin ani styków w T (test: każda krawędź trójkąta ma parę w przeciwnym kierunku).

import { LICO } from '../kontrakt.js';
import { cosSin, prostokat, pole as pole2, linieObrysu } from './wielokat.js';

const EPS = 1e-7;            // tolerancja „punkt leży na płaszczyźnie” (j.)
const RAD = Math.PI / 180;

// ───────────────────────────────────────────── wektory

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) {
  const d = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
  return d > 0 ? [a[0] / d, a[1] / d, a[2] / d] : [0, 0, 0];
}
function rowne(p, q) { return p[0] === q[0] && p[1] === q[1] && p[2] === q[2]; }
function mniejszy(p, q) {
  return p[0] < q[0] || (p[0] === q[0] && (p[1] < q[1] || (p[1] === q[1] && p[2] < q[2])));
}

/** Punkt przecięcia krawędzi p–q (odległości ze znakiem dp, dq) — ten sam bit w bit dla (p, q) i (q, p). */
function punktCiecia(p, q, dp, dq) {
  if (mniejszy(q, p)) { const t = p; p = q; q = t; const u = dp; dp = dq; dq = u; }
  const t = dp / (dp - dq);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
}

/** Usuwa punkty powtórzone pod rząd (i ostatni równy pierwszemu). */
function bezPowtorzen(w) {
  const t = [];
  for (let i = 0; i < w.length; i++) {
    if (t.length && rowne(t[t.length - 1], w[i])) continue;
    t.push(w[i]);
  }
  while (t.length > 1 && rowne(t[0], t[t.length - 1])) t.pop();
  return t;
}

/** Normalna wielokąta 3D (metoda Newella), jednostkowa; wielokąt zdegenerowany → [0, 0, 0]. */
export function normalnaWielokata(w) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return norm([nx, ny, nz]);
}

/** Pole wielokąta 3D. */
export function poleWielokata(w) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return 0.5 * Math.sqrt(nx * nx + ny * ny + nz * nz);
}

/** Ściana z wielokąta 3D (normalna z obiegu punktów). */
export function sciana(w, lico = LICO.LICO, rola = '') {
  return { w, n: normalnaWielokata(w), lico, rola };
}

// ───────────────────────────────────────────── płaszczyzny

/** Płaszczyzna [nx, ny, nz, d] znormalizowana (n jednostkowe); wnętrze / „pod”: n·p ≤ d. */
export function plaszczyzna(nx, ny, nz, d) {
  const dl = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (!(dl > 0)) throw new Error('plaszczyzna: zerowa normalna');
  return [nx / dl, ny / dl, nz / dl, d / dl];
}

/** Płaszczyzna o normalnej n przez punkt p. */
export function plaszczyznaPrzez(n, p) {
  return plaszczyzna(n[0], n[1], n[2], n[0] * p[0] + n[1] * p[1] + n[2] * p[2]);
}

/** Płaszczyzna przez trzy punkty, z normalną zwróconą w górę (nz ≥ 0) — połać zadana wysokościami. */
export function plaszczyzna3(p0, p1, p2) {
  let n = cross([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]);
  if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
  return plaszczyznaPrzez(n, p0);
}

/**
 * Połać pochyła: płaszczyzna przez punkt (x, y, z), opadająca w kierunku (dx, dy) pod kątem `kat` (stopnie
 * od poziomu). W poprzek kierunku spadku jest pozioma.
 */
export function plaszczyznaSpadku(x, y, z, dx, dy, kat) {
  const dl = Math.sqrt(dx * dx + dy * dy);
  if (!(dl > 0)) throw new Error('plaszczyznaSpadku: zerowy kierunek');
  const t = Math.tan(kat * RAD);
  return plaszczyznaPrzez([(dx / dl) * t, (dy / dl) * t, 1], [x, y, z]);
}

/** Płaszczyzna ściany: [nx, ny, nz, d]. */
export function plaszczyznaSciany(s) {
  return [s.n[0], s.n[1], s.n[2], dot(s.n, s.w[0])];
}

// ───────────────────────────────────────────── cięcie bryły wypukłej

/**
 * Cięcie bryły WYPUKŁEJ płaszczyzną: zostaje część, gdzie n·p ≤ d; przekrój domknięty nową ścianą.
 * @param {{ sciany: object[], wypukla: boolean }} bryla
 * @param {number[]} pl  [nx, ny, nz, d] (normalizowana tutaj)
 * @param {number} [lico]  lico ściany przekroju
 * @param {string} [rola]  rola ściany przekroju
 * @returns bryła (pusta: `sciany.length === 0`, gdy nic nie zostało)
 */
export function tnij(bryla, pl, lico = LICO.BOK, rola = 'ciecie') {
  if (bryla.wypukla !== true) throw new Error('tnij: bryła nie jest wypukła');
  const P = plaszczyzna(pl[0], pl[1], pl[2], pl[3]);
  const nx = P[0], ny = P[1], nz = P[2], d = P[3];
  const sciany = [];
  const naPl = [];
  let wiekoJest = false;
  let ciete = false;
  for (let si = 0; si < bryla.sciany.length; si++) {
    const s = bryla.sciany[si];
    const w = s.w, n = w.length;
    const ds = new Array(n);
    let dod = 0, uj = 0;
    for (let i = 0; i < n; i++) {
      const p = w[i];
      let v = nx * p[0] + ny * p[1] + nz * p[2] - d;
      if (v > EPS) dod++; else if (v < -EPS) uj++; else v = 0;
      ds[i] = v;
    }
    if (dod === 0) {
      if (uj === 0) {                                   // ściana leży w płaszczyźnie cięcia
        if (s.n[0] * nx + s.n[1] * ny + s.n[2] * nz > 0) { sciany.push(s); wiekoJest = true; }
        continue;
      }
      sciany.push(s);
      for (let i = 0; i < n; i++) if (ds[i] === 0) naPl.push(w[i]);
      continue;
    }
    ciete = true;
    if (uj === 0) continue;                             // cała po stronie odciętej
    const wy = [];
    for (let i = 0; i < n; i++) {
      const a = w[i], b = w[(i + 1) % n];
      const da = ds[i], db = ds[(i + 1) % n];
      if (da <= 0) { wy.push(a); if (da === 0) naPl.push(a); }
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const p = punktCiecia(a, b, da, db);
        wy.push(p); naPl.push(p);
      }
    }
    const czyste = bezPowtorzen(wy);
    if (czyste.length >= 3 && poleWielokata(czyste) > 1e-12) {
      const t = { ...s, w: czyste };
      delete t.nw;                                      // cięta ściana walca: normalne per wierzchołek już nie pasują
      sciany.push(t);
    }
  }
  if (!ciete) return bryla;                             // płaszczyzna mija bryłę — bez zmian
  if (sciany.length < 3) return { sciany: [], wypukla: true };
  if (!wiekoJest) {
    const wieko = wiekoZPunktow(naPl, [nx, ny, nz]);
    if (wieko) sciany.push({ w: wieko, n: [nx, ny, nz], lico, rola });
  }
  if (sciany.length < 4) return { sciany: [], wypukla: true };
  return { sciany, wypukla: true };
}

/** Wielokąt przekroju z punktów na płaszczyźnie (wypukły → porządek kątowy wokół środka; obieg wokół n). */
function wiekoZPunktow(punkty, n) {
  const uni = [];
  const widziane = new Set();
  for (let i = 0; i < punkty.length; i++) {
    const p = punkty[i];
    const k = p[0] + ',' + p[1] + ',' + p[2];
    if (widziane.has(k)) continue;
    widziane.add(k); uni.push(p);
  }
  if (uni.length < 3) return null;
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < uni.length; i++) { cx += uni[i][0]; cy += uni[i][1]; cz += uni[i][2]; }
  cx /= uni.length; cy /= uni.length; cz /= uni.length;
  const [u, v] = bazaOsi(n);
  const zKatem = uni.map((p) => {
    const dx = p[0] - cx, dy = p[1] - cy, dz = p[2] - cz;
    return { p, k: Math.atan2(dx * v[0] + dy * v[1] + dz * v[2], dx * u[0] + dy * u[1] + dz * u[2]) };
  });
  zKatem.sort((a, b) => a.k - b.k || (mniejszy(a.p, b.p) ? -1 : 1));
  const w = zKatem.map((e) => e.p);
  return poleWielokata(w) > 1e-12 ? w : null;
}

/** Cięcie kilkoma płaszczyznami po kolei. */
export function tnijWiele(bryla, plaszczyzny, lico = LICO.BOK, rola = 'ciecie') {
  let b = bryla;
  for (let i = 0; i < plaszczyzny.length && b.sciany.length; i++) b = tnij(b, plaszczyzny[i], lico, rola);
  return b;
}

// ───────────────────────────────────────────── fazy krawędzi

function dzielaKrawedz(a, b) {
  const wa = a.w, wb = b.w;
  for (let i = 0; i < wa.length; i++) {
    const p = wa[i], q = wa[(i + 1) % wa.length];
    for (let j = 0; j < wb.length; j++) {
      if (rowne(wb[j], q) && rowne(wb[(j + 1) % wb.length], p)) return true;
    }
  }
  return false;
}

function wymiarFazy(f) {
  if (f == null) return null;
  if (typeof f === 'number') return f > 0 ? { szer: f, wys: f } : null;
  const szer = f.szer || 0, wys = f.wys == null ? szer : f.wys;
  return szer > 0 && wys > 0 ? { szer, wys } : null;
}

/**
 * Fazuje krawędzie bryły wypukłej między ścianami o roli `rolaA` (np. 'bok') i `rolaB` (np. 'gora').
 * Faza = cięcie płaszczyzną: odcina `szer` z lica B i `wys` z lica A (równe → 45° przy kącie prostym).
 * Płaszczyzny faz liczą się z bryły WEJŚCIOWEJ, więc wynik nie zależy od kolejności krawędzi, a krawędzie,
 * które przy fazowaniu znikają, znikają poprawnie.
 * @param {object} bryla
 * @param {{ rolaA: string, rolaB: string, faza: number | { szer: number, wys?: number } | ((a: object, b: object) => any),
 *           lico?: number, rola?: string }} o
 */
export function fazuj(bryla, o) {
  const lico = o.lico == null ? LICO.FAZA : o.lico;
  const rola = o.rola || 'faza';
  const ciecia = [];
  for (let i = 0; i < bryla.sciany.length; i++) {
    const A = bryla.sciany[i];
    if (A.rola !== o.rolaA) continue;
    for (let j = 0; j < bryla.sciany.length; j++) {
      const B = bryla.sciany[j];
      if (i === j || B.rola !== o.rolaB || !dzielaKrawedz(A, B)) continue;
      const f = wymiarFazy(typeof o.faza === 'function' ? o.faza(A, B) : o.faza);
      if (!f) continue;
      const a = A.n, b = B.n;
      const c = cross(a, b);
      const sin = Math.sqrt(dot(c, c));
      if (sin < 1e-6) continue;
      const ca = dot(a, A.w[0]), cb = dot(b, B.w[0]);
      // punkt na licu A odległy o `wys` od krawędzi i punkt na licu B odległy o `szer` wyznaczają płaszczyznę fazy
      ciecia.push(plaszczyzna(
        f.wys * a[0] + f.szer * b[0], f.wys * a[1] + f.szer * b[1], f.wys * a[2] + f.szer * b[2],
        f.wys * ca + f.szer * cb - f.wys * f.szer * sin,
      ));
    }
  }
  return tnijWiele(bryla, ciecia, lico, rola);
}

// ───────────────────────────────────────────── pryzmy

/**
 * Wielokąt podstawy pryzmy musi być WYPUKŁY, w obiegu przeciwnym do zegara, bez krawędzi zerowej długości.
 * Obieg odwrotny dawał bryłę wywróconą na lewą stronę (ujemna objętość, ściany tyłem do kamery), wielokąt wklęsły
 * z fazą — siatkę otwartą; oba bez błędu, widoczne dopiero jako czarna albo znikająca ściana na zrzucie.
 * Tolerancja wypukłości jest względna (wielokąty z przycięć i odsunięć mają szum rzędu 1e-12 pola).
 */
function sprawdzWielokatPryzmy(w2) {
  const n = w2.length;
  const p = pole2(w2);
  if (!Number.isFinite(p)) throw new Error('pryzma: wielokąt ma współrzędne nieskończone albo NaN');
  if (!(p > 0)) {
    throw new Error(p < 0
      ? 'pryzma: wielokąt w obiegu zgodnym z zegarem (bryła wyszłaby wywrócona) — oczekiwany obieg przeciwny (zorientuj)'
      : 'pryzma: wielokąt o zerowym polu');
  }
  for (let i = 0; i < n; i++) {
    const a = w2[i], b = w2[(i + 1) % n], c = w2[(i + 2) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1], fx = c[0] - b[0], fy = c[1] - b[1];
    const d2 = ex * ex + ey * ey;
    if (!(d2 > 1e-18)) throw new Error(`pryzma: krawędź ${i} wielokąta ma zerową długość (oczysc)`);
    if (ex * fy - ey * fx < -1e-9 * (1 + d2 + fx * fx + fy * fy)) {
      throw new Error(`pryzma: wielokąt wklęsły przy wierzchołku ${(i + 1) % n} — pryzma buduje tylko bryły wypukłe (podziel wielokąt na wypukłe części)`);
    }
  }
}

function pryzmaSurowa(w2, z0, z1, lica) {
  const n = w2.length;
  const dol = new Array(n), gora = new Array(n);
  for (let i = 0; i < n; i++) { dol[i] = [w2[i][0], w2[i][1], z0]; gora[i] = [w2[i][0], w2[i][1], z1]; }
  const sciany = [];
  sciany.push({ w: dol.slice().reverse(), n: [0, 0, -1], lico: lica.dol, rola: 'dol' });
  sciany.push({ w: gora.slice(), n: [0, 0, 1], lico: lica.gora, rola: 'gora' });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ex = w2[j][0] - w2[i][0], ey = w2[j][1] - w2[i][1];
    const dl = Math.sqrt(ex * ex + ey * ey);
    sciany.push({ w: [dol[i], dol[j], gora[j], gora[i]], n: [ey / dl + 0, -ex / dl + 0, 0], lico: lica.bok, rola: 'bok', kr: i });
  }
  return { sciany, wypukla: true };
}

/**
 * Pryzma z wielokąta wypukłego XY (obieg przeciwny do zegara) między z0 i z1, z fazami i spadkiem wierzchu.
 * @param {number[][]} w2   wielokąt XY
 * @param {number} z0       spód
 * @param {number} z1       wierzch (przy `gora` — najwyższy punkt; połacie tną w dół)
 * @param {object} [o]
 * @param {number | { szer: number, wys?: number } | Array} [o.fazaGora]  faza krawędzi górnych: liczba, { szer, wys }
 *        (szer — z wierzchu, wys — ze ściany) albo tablica per krawędź wielokąta (0 = bez fazy)
 * @param {number | { szer: number, wys?: number } | Array} [o.fazaDol]   faza krawędzi dolnych (tak samo)
 * @param {number[] | number[][]} [o.gora]  połać albo połacie pochyłe: płaszczyzny [nx, ny, nz, d]
 *        (`plaszczyznaSpadku`, `plaszczyzna3`) — wierzch przycięty każdą z nich; fazy idą także po ich krawędziach
 * @param {number[] | number[][]} [o.dol]   spód pochyły: płaszczyzny jak w `gora` (normalna w górę) — zostaje część
 *        NAD każdą z nich; z połacią równoległą daje płytę pochyłą o stałej grubości (z0 = poniżej najniższego punktu)
 * @param {{ gora?: number, bok?: number, dol?: number, faza?: number }} [o.lica]  rodzaje lic
 *        (domyślnie wierzch LICO, boki BOK, spód WNETRZE, fazy FAZA)
 */
export function pryzma(w2, z0, z1, o = {}) {
  if (!(w2.length >= 3)) throw new Error('pryzma: wielokąt ma mniej niż 3 punkty');
  if (!(z1 > z0)) throw new Error(`pryzma: z1 (${z1}) musi być nad z0 (${z0})`);
  sprawdzWielokatPryzmy(w2);
  const lica ={ gora: LICO.LICO, bok: LICO.BOK, dol: LICO.WNETRZE, faza: LICO.FAZA, ...(o.lica || {}) };
  let b = pryzmaSurowa(w2, z0, z1, lica);
  if (o.gora) {
    const polacie = typeof o.gora[0] === 'number' ? [o.gora] : o.gora;
    for (let i = 0; i < polacie.length; i++) b = tnij(b, polacie[i], lica.gora, 'gora');
  }
  if (o.dol) {
    const spody = typeof o.dol[0] === 'number' ? [o.dol] : o.dol;
    for (let i = 0; i < spody.length; i++) b = tnij(b, [-spody[i][0], -spody[i][1], -spody[i][2], -spody[i][3]], lica.dol, 'dol');
  }
  const perKrawedz = (f) => (Array.isArray(f) ? (A) => f[A.kr] : f);
  if (o.fazaGora) b = fazuj(b, { rolaA: 'bok', rolaB: 'gora', faza: perKrawedz(o.fazaGora), lico: lica.faza, rola: 'faza' });
  if (o.fazaDol) b = fazuj(b, { rolaA: 'bok', rolaB: 'dol', faza: perKrawedz(o.fazaDol), lico: lica.faza, rola: 'fazaDol' });
  return b;
}

/** Skrzynia osiowa (x0, y0, z0) → (x1, y1, z1); opcje jak `pryzma`. */
export function skrzynia(x0, y0, z0, x1, y1, z1, o) {
  return pryzma(prostokat(x0, y0, x1, y1), Math.min(z0, z1), Math.max(z0, z1), o);
}

/**
 * Klin: pryzma z wierzchem pochylonym wzdłuż odcinka a → b (wysokość zA w punkcie a, zB w punkcie b,
 * w poprzek odcinka poziomo). Opcje jak `pryzma` (fazy, lica).
 * @param {number[][]} w2  wielokąt XY
 * @param {number} z0      spód
 * @param {number[]} a     [x, y, z] — punkt i wysokość wierzchu
 * @param {number[]} b     [x, y, z]
 */
export function klin(w2, z0, a, b, o = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const dl = Math.sqrt(dx * dx + dy * dy);
  if (!(dl > 0)) throw new Error('klin: punkty a i b pokrywają się w rzucie');
  const pl = plaszczyznaPrzez([-(b[2] - a[2]) * dx / dl, -(b[2] - a[2]) * dy / dl, dl], a);
  let zMax = -Infinity;
  for (let i = 0; i < w2.length; i++) {
    const z = (pl[3] - pl[0] * w2[i][0] - pl[1] * w2[i][1]) / pl[2];
    if (z > zMax) zMax = z;
  }
  return pryzma(w2, z0, Math.max(zMax, z0 + 1e-3) + 1, { ...o, gora: o.gora ? [pl].concat(typeof o.gora[0] === 'number' ? [o.gora] : o.gora) : pl });
}

// ───────────────────────────────────────────── bryły obrotowe

/** Baza prostopadła do osi: [u, v], u × v = oś (deterministyczna; oś pionowa → u = +X). */
export function bazaOsi(os) {
  const d = norm(os);
  let u;
  if (Math.abs(d[2]) < 0.9999) u = norm(cross([0, 0, 1], d));
  else u = [1, 0, 0];
  const v = cross(d, u);
  return [u, norm(v)];
}

function pierscienPunktow(c, u, v, r, n, faza) {
  const t = new Array(n);
  for (let j = 0; j < n; j++) {
    const k = faza + (2 * Math.PI * j) / n;
    const co = Math.cos(k), si = Math.sin(k);
    t[j] = [c[0] + r * (co * u[0] + si * v[0]), c[1] + r * (co * u[1] + si * v[1]), c[2] + r * (co * u[2] + si * v[2])];
  }
  return t;
}

function kierunkiPromieni(u, v, n, faza) {
  const t = new Array(n);
  for (let j = 0; j < n; j++) {
    const k = faza + (2 * Math.PI * j) / n;
    const co = Math.cos(k), si = Math.sin(k);
    t[j] = [co * u[0] + si * v[0], co * u[1] + si * v[1], co * u[2] + si * v[2]];
  }
  return t;
}

function czworokat(a, b, c, d, na, nb, nc, nd, lico, rola, gladkie) {
  const pts = [a, b, c, d], nws = [na, nb, nc, nd];
  const w = [], nw = [];
  for (let i = 0; i < 4; i++) {
    if (w.length && rowne(w[w.length - 1], pts[i])) continue;
    w.push(pts[i]); nw.push(nws[i]);
  }
  if (w.length > 1 && rowne(w[0], w[w.length - 1])) { w.pop(); nw.pop(); }
  if (w.length < 3) return null;
  const n = normalnaWielokata(w);
  if (n[0] === 0 && n[1] === 0 && n[2] === 0) return null;
  const s = { w, n, lico, rola };
  if (gladkie) s.nw = nw;
  return s;
}

/**
 * Bryła obrotowa: profil [[s, r], …] wzdłuż osi od punktu `a` w kierunku `kier` (s — odległość po osi, rosnąco;
 * r — promień). n boków. Dwa pierścienie o tym samym s dają kołnierz (ściana prostopadła do osi).
 * @param {number[]} a
 * @param {number[]} kier
 * @param {number[][]} profil
 * @param {number} n
 * @param {object} [o]
 * @param {boolean} [o.denkoA]  denko na początku (domyślnie tak)
 * @param {boolean} [o.denkoB]  denko na końcu (domyślnie tak)
 * @param {boolean} [o.gladkie]  normalne gładko po obwodzie (domyślnie tak); false — płaskie boki n-kąta
 * @param {boolean} [o.gladkiProfil]  normalne gładko także wzdłuż profilu (beczka, kopuła)
 * @param {number} [o.lico]  lico boków (domyślnie BOK)
 * @param {number} [o.licoDenka]  lico denek (domyślnie LICO)
 * @param {number} [o.kat0]  kąt pierwszego boku (stopnie)
 */
export function obrotowa(a, kier, profil, n, o = {}) {
  if (!(n >= 3)) throw new Error('obrotowa: za mało boków');
  if (!(profil.length >= 2)) throw new Error('obrotowa: profil ma mniej niż 2 punkty');
  const d = norm(kier);
  const [u, v] = bazaOsi(d);
  const faza = (o.kat0 || 0) * RAD;
  const gladkie = o.gladkie !== false;
  const lico = o.lico == null ? LICO.BOK : o.lico;
  const licoDenka = o.licoDenka == null ? LICO.LICO : o.licoDenka;
  const m = profil.length;
  const pierscienie = new Array(m);
  for (let k = 0; k < m; k++) {
    const s = profil[k][0];
    pierscienie[k] = pierscienPunktow([a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s], u, v, Math.max(0, profil[k][1]), n, faza);
  }
  const prom = kierunkiPromieni(u, v, n, faza);
  // normalna pasa k (między pierścieniem k i k + 1) w układzie (promień, oś)
  const pasR = new Array(m - 1), pasO = new Array(m - 1);
  for (let k = 0; k < m - 1; k++) {
    const dl = profil[k + 1][0] - profil[k][0], dr = profil[k + 1][1] - profil[k][1];
    const len = Math.sqrt(dl * dl + dr * dr) || 1;
    pasR[k] = dl / len; pasO[k] = -dr / len;
  }
  const normalnaW = (k, pas, j) => {
    let cr = pasR[pas], co = pasO[pas];
    if (o.gladkiProfil) {
      const inny = k === pas ? pas - 1 : pas + 1;      // pas po drugiej stronie pierścienia k
      if (inny >= 0 && inny < m - 1) {
        cr += pasR[inny]; co += pasO[inny];
        const len = Math.sqrt(cr * cr + co * co) || 1;
        cr /= len; co /= len;
      }
    }
    const p = prom[j];
    return norm([p[0] * cr + d[0] * co, p[1] * cr + d[1] * co, p[2] * cr + d[2] * co]);
  };
  const sciany = [];
  for (let k = 0; k < m - 1; k++) {
    const A = pierscienie[k], B = pierscienie[k + 1];
    for (let j = 0; j < n; j++) {
      const j1 = (j + 1) % n;
      const s = czworokat(A[j], A[j1], B[j1], B[j],
        normalnaW(k, k, j), normalnaW(k, k, j1), normalnaW(k + 1, k, j1), normalnaW(k + 1, k, j), lico, 'bok', gladkie);
      if (s) sciany.push(s);
    }
  }
  if (o.denkoA !== false && profil[0][1] > 0) {
    sciany.push({ w: pierscienie[0].slice().reverse(), n: [-d[0], -d[1], -d[2]], lico: licoDenka, rola: 'dol' });
  }
  if (o.denkoB !== false && profil[m - 1][1] > 0) {
    sciany.push({ w: pierscienie[m - 1].slice(), n: [d[0], d[1], d[2]], lico: licoDenka, rola: 'gora' });
  }
  return { sciany, wypukla: m === 2 && o.denkoA !== false && o.denkoB !== false && profil[0][1] > 0 && profil[1][1] > 0 };
}

function osZPunktow(a, b) {
  const k = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const dl = Math.sqrt(dot(k, k));
  if (!(dl > 0)) throw new Error('bryła obrotowa: punkty osi pokrywają się');
  return { k, dl };
}

/** Walec n-kątny od punktu a do b, promień r. Opcje jak `obrotowa`. */
export function walec(a, b, r, n, o) {
  const { k, dl } = osZPunktow(a, b);
  return obrotowa(a, k, [[0, r], [dl, r]], n, o);
}

/** Stożek ścięty od a (promień rA) do b (promień rB). Opcje jak `obrotowa`. */
export function stozekSciety(a, b, rA, rB, n, o) {
  const { k, dl } = osZPunktow(a, b);
  return obrotowa(a, k, [[0, rA], [dl, rB]], n, o);
}

/**
 * Beczka od a (nasada) do b (wylot): najszersza (promień r) w `brzuch` długości, u nasady r · nasada,
 * przy wylocie r · wylot. Profil gładki (ćwiartki sinusoidy) — bryła wypukła, nie stożek i nie prosty walec.
 * @param {object} [o]  { nasada = 0.8, wylot = 0.85, brzuch = 0.4, segmenty = 6 } + opcje `obrotowa`
 */
export function beczka(a, b, r, n, o = {}) {
  const { k, dl } = osZPunktow(a, b);
  const nasada = o.nasada == null ? 0.8 : o.nasada;
  const wylot = o.wylot == null ? 0.85 : o.wylot;
  const brzuch = o.brzuch == null ? 0.4 : o.brzuch;
  const seg = Math.max(2, o.segmenty || 6);
  const segA = Math.max(1, Math.round(seg * brzuch)), segB = Math.max(1, seg - segA);
  const profil = [];
  for (let i = 0; i <= segA; i++) {
    const t = i / segA;
    profil.push([dl * brzuch * t, r * (nasada + (1 - nasada) * Math.sin((Math.PI / 2) * t))]);
  }
  for (let i = 1; i <= segB; i++) {
    const t = i / segB;
    profil.push([dl * (brzuch + (1 - brzuch) * t), r * (wylot + (1 - wylot) * Math.cos((Math.PI / 2) * t))]);
  }
  return obrotowa(a, k, profil, n, { gladkiProfil: true, ...o });
}

/**
 * Kopuła (czasza kuli) na podstawie o promieniu r, wysokość czaszy `wys` (≤ r), ze spłaszczonym wierzchem.
 * @param {number[]} srodek  środek podstawy
 * @param {object} [o]  { pierscienie = 4, plaski = 0.3 (promień płaskiego wierzchu / r; 0 = czubek),
 *                        os = [0, 0, 1], podstawa = true } + opcje `obrotowa`
 */
export function kopula(srodek, r, wys, n, o = {}) {
  const h = Math.min(Math.max(wys, 1e-3), r);
  const R = (r * r + h * h) / (2 * h);
  const zc = h - R;
  const m = Math.max(1, o.pierscienie || 4);
  const plaski = Math.min(0.95, Math.max(0, o.plaski == null ? 0.3 : o.plaski));
  const t0 = Math.asin(Math.min(1, r / R));
  const t1 = Math.asin((plaski * r) / R);
  const profil = [];
  for (let i = 0; i <= m; i++) {
    const t = t0 + ((t1 - t0) * i) / m;
    profil.push([zc + R * Math.cos(t), i === 0 ? r : R * Math.sin(t)]);
  }
  profil[0][0] = 0;
  return obrotowa(srodek, o.os || [0, 0, 1], profil, n, { gladkiProfil: true, licoDenka: LICO.LICO, ...o, denkoA: o.podstawa !== false, denkoB: plaski > 0 });
}

/**
 * Pierścień (tuleja): środek, oś, promień wewnętrzny i zewnętrzny, wysokość wzdłuż osi (symetrycznie wokół środka).
 * @param {object} [o]  { gladkie = true, bezWewn = false (bez ściany wewnętrznej — gdy siedzi na rurze), lico, licoCzola, kat0 }
 */
export function pierscien(srodek, os, rWewn, rZewn, wys, n, o = {}) {
  if (!(rZewn > rWewn && rWewn >= 0)) throw new Error('pierscien: promienie');
  const d = norm(os);
  const [u, v] = bazaOsi(d);
  const faza = (o.kat0 || 0) * RAD;
  const gladkie = o.gladkie !== false;
  const lico = o.lico == null ? LICO.BOK : o.lico;
  const licoCzola = o.licoCzola == null ? LICO.BOK : o.licoCzola;
  const h = wys / 2;
  const cA = [srodek[0] - d[0] * h, srodek[1] - d[1] * h, srodek[2] - d[2] * h];
  const cB = [srodek[0] + d[0] * h, srodek[1] + d[1] * h, srodek[2] + d[2] * h];
  const zA = pierscienPunktow(cA, u, v, rZewn, n, faza), zB = pierscienPunktow(cB, u, v, rZewn, n, faza);
  const wA = pierscienPunktow(cA, u, v, rWewn, n, faza), wB = pierscienPunktow(cB, u, v, rWewn, n, faza);
  const prom = kierunkiPromieni(u, v, n, faza);
  const nd = [-d[0], -d[1], -d[2]];
  const sciany = [];
  for (let j = 0; j < n; j++) {
    const j1 = (j + 1) % n;
    const pj = prom[j], pj1 = prom[j1];
    const s = czworokat(zA[j], zA[j1], zB[j1], zB[j], pj, pj1, pj1, pj, lico, 'bok', gladkie);
    if (s) sciany.push(s);
    if (rWewn > 0 && !o.bezWewn) {
      const mj = [-pj[0], -pj[1], -pj[2]], mj1 = [-pj1[0], -pj1[1], -pj1[2]];
      const t = czworokat(wA[j1], wA[j], wB[j], wB[j1], mj1, mj, mj, mj1, lico, 'wewn', gladkie);
      if (t) sciany.push(t);
    }
    if (rWewn > 0) {
      sciany.push({ w: [wB[j], zB[j], zB[j1], wB[j1]], n: d, lico: licoCzola, rola: 'gora' });
      sciany.push({ w: [wA[j1], zA[j1], zA[j], wA[j]], n: nd, lico: licoCzola, rola: 'dol' });
    }
  }
  if (!(rWewn > 0)) {
    sciany.push({ w: zB.slice(), n: d, lico: licoCzola, rola: 'gora' });
    sciany.push({ w: zA.slice().reverse(), n: nd, lico: licoCzola, rola: 'dol' });
  }
  return { sciany, wypukla: false };
}

// ───────────────────────────────────────────── rury

/**
 * Oś rury: łamana 3D z kolanami — w każdym wewnętrznym wierzchołku łuk o promieniu gięcia `rGiecia`
 * (kolano 45°, 90° albo dowolne), podzielony na odcinki co najwyżej `katSegmentu` stopni.
 * Promień gięcia, który nie mieści się na sąsiednich odcinkach, jest zmniejszany.
 * @returns {{ stacje: { p: number[], t: number[], s: number, luk: boolean }[], dlugosc: number }}
 *   stacje — przekroje osi: punkt, styczna jednostkowa, droga po osi, czy przekrój leży w kolanie
 */
export function osRury(punkty, rGiecia, katSegmentu = 22.5) {
  const P = [];
  for (let i = 0; i < punkty.length; i++) {
    const p = punkty[i];
    if (P.length) {
      const q = P[P.length - 1];
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-9) continue;
    }
    P.push([p[0], p[1], p[2]]);
  }
  if (P.length < 2) throw new Error('osRury: potrzeba co najmniej dwóch różnych punktów');
  const m = P.length - 1;
  const kier = new Array(m), dl = new Array(m);
  for (let i = 0; i < m; i++) {
    const k = [P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1], P[i + 1][2] - P[i][2]];
    dl[i] = Math.sqrt(dot(k, k));
    kier[i] = [k[0] / dl[i], k[1] / dl[i], k[2] / dl[i]];
  }
  const stacje = [];
  const dodaj = (p, t, luk) => {
    if (stacje.length) {
      const q = stacje[stacje.length - 1];
      const dx = p[0] - q.p[0], dy = p[1] - q.p[1], dz = p[2] - q.p[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) { if (luk) q.luk = true; return; }
      stacje.push({ p, t, s: q.s + d, luk });
    } else stacje.push({ p, t, s: 0, luk });
  };
  dodaj(P[0], kier[0], false);
  for (let i = 1; i < m; i++) {
    const d0 = kier[i - 1], d1 = kier[i];
    const c = Math.min(1, Math.max(-1, dot(d0, d1)));
    const alfa = Math.acos(c);
    if (alfa < 1e-6) continue;                                  // wierzchołek na prostej
    if (alfa > Math.PI - 1e-3) throw new Error('osRury: zawrócenie o 180° w jednym wierzchołku');
    const tg = Math.tan(alfa / 2);
    const miejsce = 0.999 * Math.min(i - 1 === 0 ? dl[0] : dl[i - 1] / 2, i === m - 1 ? dl[m - 1] : dl[i] / 2);
    let rg = rGiecia;
    if (rg * tg > miejsce) rg = miejsce / tg;
    const T = rg * tg;
    let nr = [d1[0] - d0[0] * c, d1[1] - d0[1] * c, d1[2] - d0[2] * c];   // ku środkowi skrętu
    nr = norm(nr);
    const A = [P[i][0] - d0[0] * T, P[i][1] - d0[1] * T, P[i][2] - d0[2] * T];
    const C = [A[0] + nr[0] * rg, A[1] + nr[1] * rg, A[2] + nr[2] * rg];
    const seg = Math.max(1, Math.ceil(alfa / (katSegmentu * RAD) - 1e-9));
    for (let k = 0; k <= seg; k++) {
      const b = (alfa * k) / seg;
      const cb = Math.cos(b), sb = Math.sin(b);
      const p = [C[0] + rg * (-nr[0] * cb + d0[0] * sb), C[1] + rg * (-nr[1] * cb + d0[1] * sb), C[2] + rg * (-nr[2] * cb + d0[2] * sb)];
      const t = k === seg ? d1 : norm([d0[0] * cb + nr[0] * sb, d0[1] * cb + nr[1] * sb, d0[2] * cb + nr[2] * sb]);
      dodaj(k === 0 ? A : p, k === 0 ? d0 : t, true);
    }
  }
  dodaj(P[m], kier[m - 1], false);
  return { stacje, dlugosc: stacje[stacje.length - 1].s };
}

/** Punkt i styczna osi rury w odległości `s` od początku: { p, t, luk }. */
export function punktNaOsi(os, s) {
  const st = os.stacje;
  if (s <= 0) return { p: st[0].p.slice(), t: st[0].t.slice(), luk: st[0].luk };
  for (let i = 1; i < st.length; i++) {
    if (s <= st[i].s) {
      const a = st[i - 1], b = st[i];
      const k = (s - a.s) / (b.s - a.s);
      return {
        p: [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, a.p[2] + (b.p[2] - a.p[2]) * k],
        t: norm([a.t[0] + (b.t[0] - a.t[0]) * k, a.t[1] + (b.t[1] - a.t[1]) * k, a.t[2] + (b.t[2] - a.t[2]) * k]),
        luk: a.luk && b.luk,
      };
    }
  }
  const z = st[st.length - 1];
  return { p: z.p.slice(), t: z.t.slice(), luk: z.luk };
}

/**
 * Rura po łamanej 3D: odcinki proste + kolana o promieniu gięcia (osi) `rGiecia`, przekrój n-kątny.
 * Przekroje jadą po osi bez skręcania (transport równoległy), więc boki rury nie wiją się na kolanach.
 * @param {number[][]} punkty  łamana [x, y, z]
 * @param {number} r           promień rury
 * @param {number} n           liczba boków
 * @param {object} [o]  { rGiecia = 3 r (≥ 1,05 r), katSegmentu = 22.5, denkoA = true, denkoB = true, gladkie = true,
 *                        lico = BOK, licoDenka = BOK }
 * @returns bryła z polami `os` (wynik `osRury`), `dlugosc`, `r`
 */
export function rura(punkty, r, n, o = {}) {
  if (!(n >= 3)) throw new Error('rura: za mało boków');
  const rg = Math.max(o.rGiecia == null ? 3 * r : o.rGiecia, 1.05 * r);
  const os = osRury(punkty, rg, o.katSegmentu || 22.5);
  const st = os.stacje;
  const gladkie = o.gladkie !== false;
  const lico = o.lico == null ? LICO.BOK : o.lico;
  const licoDenka = o.licoDenka == null ? LICO.BOK : o.licoDenka;
  let [u] = bazaOsi(st[0].t);
  const pierscienie = new Array(st.length), promienie = new Array(st.length);
  for (let i = 0; i < st.length; i++) {
    const t = st[i].t;
    if (i > 0) {
      const tp = st[i - 1].t;
      const os3 = cross(tp, t);
      const si = Math.sqrt(dot(os3, os3));
      if (si > 1e-12) {
        const k = [os3[0] / si, os3[1] / si, os3[2] / si];
        const c = dot(tp, t);
        const kxu = cross(k, u);
        const ku = dot(k, u) * (1 - c);
        u = [u[0] * c + kxu[0] * si + k[0] * ku, u[1] * c + kxu[1] * si + k[1] * ku, u[2] * c + kxu[2] * si + k[2] * ku];
      }
      const ut = dot(u, t);
      u = norm([u[0] - t[0] * ut, u[1] - t[1] * ut, u[2] - t[2] * ut]);
    }
    const v = cross(t, u);
    pierscienie[i] = pierscienPunktow(st[i].p, u, v, r, n, 0);
    promienie[i] = kierunkiPromieni(u, v, n, 0);
  }
  const sciany = [];
  for (let i = 0; i < st.length - 1; i++) {
    const A = pierscienie[i], B = pierscienie[i + 1], nA = promienie[i], nB = promienie[i + 1];
    for (let j = 0; j < n; j++) {
      const j1 = (j + 1) % n;
      const s = czworokat(A[j], A[j1], B[j1], B[j], nA[j], nA[j1], nB[j1], nB[j], lico, 'bok', gladkie);
      if (s) sciany.push(s);
    }
  }
  const t0 = st[0].t, t1 = st[st.length - 1].t;
  if (o.denkoA !== false) sciany.push({ w: pierscienie[0].slice().reverse(), n: [-t0[0], -t0[1], -t0[2]], lico: licoDenka, rola: 'dol' });
  if (o.denkoB !== false) sciany.push({ w: pierscienie[st.length - 1].slice(), n: [t1[0], t1[1], t1[2]], lico: licoDenka, rola: 'gora' });
  return { sciany, wypukla: false, os, dlugosc: os.dlugosc, r };
}

/**
 * Obejma rury: obrączka wokół osi (+ opcjonalna stopka do podłoża).
 * @param {number[]} srodek   punkt na osi rury
 * @param {number[]} os       kierunek osi rury
 * @param {number} rRury      promień rury
 * @param {number} n          liczba boków obrączki
 * @param {object} [o]  { grubosc = 0.22 rRury, szer = rRury (pół średnicy rury),
 *                        stopka: { kier: [dx, dy, dz] (ku podłożu), dl (od osi rury do podłoża), szer? } }
 * @returns {object[]} bryły (obrączka, ewentualnie stopka)
 */
export function obejma(srodek, os, rRury, n, o = {}) {
  const grub = o.grubosc == null ? 0.22 * rRury : o.grubosc;
  const szer = o.szer == null ? rRury : o.szer;
  const wynik = [pierscien(srodek, os, rRury * 0.9, rRury + grub, szer, n, { bezWewn: true, lico: LICO.BOK, licoCzola: LICO.FAZA })];
  if (o.stopka && o.stopka.dl > rRury) {
    const ez = norm(os);
    let ey = norm(o.stopka.kier);
    const yz = dot(ey, ez);
    ey = norm([ey[0] - ez[0] * yz, ey[1] - ez[1] * yz, ey[2] - ez[2] * yz]);
    const ex = cross(ey, ez);
    const sz = o.stopka.szer == null ? rRury * 1.3 : o.stopka.szer;
    wynik.push(transformuj(
      skrzynia(-sz / 2, rRury * 0.6, -szer * 0.35, sz / 2, o.stopka.dl, szer * 0.35, { lica: { gora: LICO.BOK, dol: LICO.BOK } }),
      { o: srodek, x: ex, y: ey, z: ez },
    ));
  }
  return wynik;
}

/**
 * Obejmy co `co` j. wzdłuż rury (tylko na odcinkach prostych, pierwsza w połowie odstępu).
 * @param {object} r  wynik `rura`
 * @returns {object[]} bryły
 */
export function obejmyNaRurze(r, co, n, o = {}) {
  const wynik = [];
  if (!(co > 0)) return wynik;
  for (let s = co / 2; s < r.dlugosc - co * 0.25; s += co) {
    const q = punktNaOsi(r.os, s);
    if (q.luk) continue;
    const czesci = obejma(q.p, q.t, r.r, n, o);
    for (let i = 0; i < czesci.length; i++) wynik.push(czesci[i]);
  }
  return wynik;
}

// ───────────────────────────────────────────── przekształcenia

function przeksztalc(bryla, fp, fn, odwroc) {
  const mapa = new Map();
  const punkt = (p) => {                                   // punkty wspólne zostają wspólne (ta sama tablica)
    let q = mapa.get(p);
    if (!q) { q = fp(p); mapa.set(p, q); }
    return q;
  };
  const sciany = bryla.sciany.map((s) => {
    let w = s.w.map(punkt);
    let nw = s.nw ? s.nw.map(fn) : undefined;
    if (odwroc) { w = w.reverse(); if (nw) nw = nw.reverse(); }
    const t = { ...s, w, n: fn(s.n) };
    if (nw) t.nw = nw;
    return t;
  });
  const wy = { ...bryla, sciany };
  if (bryla.os) {
    wy.os = { dlugosc: bryla.os.dlugosc, stacje: bryla.os.stacje.map((e) => ({ p: fp(e.p), t: fn(e.t), s: e.s, luk: e.luk })) };
  }
  return wy;
}

/** Przesunięcie bryły. */
export function przesunBryle(bryla, dx, dy, dz) {
  return przeksztalc(bryla, (p) => [p[0] + dx, p[1] + dy, p[2] + dz], (n) => [n[0], n[1], n[2]], false);
}

/** Obrót bryły wokół osi pionowej przez (cx, cy) o kąt w stopniach (przeciwnie do zegara). */
export function obrocBryleZ(bryla, stopnie, cx = 0, cy = 0) {
  const [c, s] = cosSin(stopnie);
  return przeksztalc(bryla,
    (p) => [cx + (p[0] - cx) * c - (p[1] - cy) * s, cy + (p[0] - cx) * s + (p[1] - cy) * c, p[2]],
    (n) => [n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2]], false);
}

/** Lustro burty (y → −y) z odwróceniem obiegu ścian — normalne dalej na zewnątrz. */
export function lustroYBryly(bryla) {
  const neg = (y) => (y === 0 ? 0 : -y);
  return przeksztalc(bryla, (p) => [p[0], neg(p[1]), p[2]], (n) => [n[0], neg(n[1]), n[2]], true);
}

/**
 * Wstawienie bryły w układ { o, x, y, z } (początek i trzy osie ortonormalne): p' = o + x·px + y·py + z·pz.
 * Układ lewoskrętny odwraca obieg ścian.
 */
export function transformuj(bryla, baza) {
  const { o, x, y, z } = baza;
  const lewy = dot(x, cross(y, z)) < 0;
  return przeksztalc(bryla,
    (p) => [o[0] + x[0] * p[0] + y[0] * p[1] + z[0] * p[2], o[1] + x[1] * p[0] + y[1] * p[1] + z[1] * p[2], o[2] + x[2] * p[0] + y[2] * p[1] + z[2] * p[2]],
    (n) => norm([x[0] * n[0] + y[0] * n[1] + z[0] * n[2], x[1] * n[0] + y[1] * n[1] + z[1] * n[2], x[2] * n[0] + y[2] * n[1] + z[2] * n[2]]),
    lewy);
}

// ───────────────────────────────────────────── pomiary

/** Objętość ze znakiem (dodatnia, gdy normalne patrzą na zewnątrz; sens tylko dla bryły zamkniętej). */
export function objetosc(bryla) {
  let v = 0;
  for (let si = 0; si < bryla.sciany.length; si++) {
    const w = bryla.sciany[si].w;
    const a = w[0];
    for (let i = 1; i < w.length - 1; i++) {
      const b = w[i], c = w[i + 1];
      v += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
  }
  return v / 6;
}

/** Pudło bryły: { min: [x, y, z], max: [x, y, z] }. */
export function pudloBryly(bryla) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let si = 0; si < bryla.sciany.length; si++) {
    const w = bryla.sciany[si].w;
    for (let i = 0; i < w.length; i++) {
      for (let k = 0; k < 3; k++) { if (w[i][k] < min[k]) min[k] = w[i][k]; if (w[i][k] > max[k]) max[k] = w[i][k]; }
    }
  }
  return { min, max };
}

/** Płaszczyzny bryły wypukłej bez powtórzeń: [nx, ny, nz, d][] (wnętrze: n·p ≤ d). */
export function plaszczyznyBryly(bryla) {
  const wy = [];
  for (let si = 0; si < bryla.sciany.length; si++) {
    const p = plaszczyznaSciany(bryla.sciany[si]).map((v) => v + 0);   // −0 → 0 (czyste dane semantyki)
    let jest = false;
    for (let i = 0; i < wy.length && !jest; i++) {
      const q = wy[i];
      jest = Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-9 && Math.abs(q[3] - p[3]) < 1e-7;
    }
    if (!jest) wy.push(p);
  }
  return wy;
}

/** Czy punkt leży w bryle wypukłej opisanej płaszczyznami (`plaszczyznyBryly`). */
export function wPlaszczyznach(plaszczyzny, x, y, z, eps = 1e-7) {
  for (let i = 0; i < plaszczyzny.length; i++) {
    const p = plaszczyzny[i];
    if (p[0] * x + p[1] * y + p[2] * z - p[3] > eps) return false;
  }
  return true;
}

// ───────────────────────────────────────────── podział siatkowy (pod AO w wierzchołkach)

function rozdzielOsiowo(w, os, c) {
  const n = w.length;
  let dod = 0, uj = 0;
  const ds = new Array(n);
  for (let i = 0; i < n; i++) {
    let v = w[i][os] - c;
    if (v > EPS) dod++; else if (v < -EPS) uj++; else v = 0;
    ds[i] = v;
  }
  if (dod === 0) return [w, null];
  if (uj === 0) return [null, w];
  const pod = [], nad = [];
  for (let i = 0; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    const da = ds[i], db = ds[(i + 1) % n];
    if (da <= 0) pod.push(a);
    if (da >= 0) nad.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const p = punktCiecia(a, b, da, db);
      p[os] = c;                                         // punkt leży DOKŁADNIE na linii siatki
      pod.push(p); nad.push(p);
    }
  }
  const A = bezPowtorzen(pod), B = bezPowtorzen(nad);
  return [A.length >= 3 ? A : null, B.length >= 3 ? B : null];
}

/**
 * Dzieli wielokąt 3D płaszczyzną osiową (os: 0 = x, 1 = y, 2 = z; współrzędna = c) na część „pod” i „nad”.
 * Punkt podziału leży dokładnie na płaszczyźnie i jest ten sam bit w bit dla obu ścian dzielących krawędź.
 * @returns {number[][][]}  jedna albo dwie części (wielokąt po jednej stronie wraca bez zmian)
 */
export function podzielOsiowo(w, os, c) {
  const [pod, nad] = rozdzielOsiowo(w, os, c);
  if (pod && nad) return [pod, nad];
  return [pod || nad || w];
}

/**
 * Dzieli wielokąt 3D wspólną siatką świata (płaszczyzny x, y, z = k · krok). Siatka jest GLOBALNA, więc dwie
 * ściany dzielące krawędź dostają na niej te same punkty — siatka zostaje zamknięta, bez styków w T.
 * Po co: AO jest wypiekane w wierzchołkach, a duża płyta z samymi narożnikami nie ma gdzie zapisać gradientu
 * (cały rów miałby jeden ton). Podział co ~12 j. daje AO punkty zaczepienia.
 * @param {number[][]} w     wielokąt 3D (wypukły)
 * @param {number} krok      oczko siatki (j.)
 * @returns {number[][][]}   lista wielokątów
 */
export function podzielSiatkowo(w, krok) {
  let lista = [w];
  if (!(krok > 0)) return lista;
  for (let os = 0; os < 3; os++) {
    const nowa = [];
    for (let li = 0; li < lista.length; li++) {
      let reszta = lista[li];
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < reszta.length; i++) { const v = reszta[i][os]; if (v < mn) mn = v; if (v > mx) mx = v; }
      const k0 = Math.floor(mn / krok) + 1, k1 = Math.ceil(mx / krok) - 1;
      for (let k = k0; k <= k1 && reszta; k++) {
        const c = k * krok;
        if (c - mn <= EPS || mx - c <= EPS) continue;
        const [pod, nad] = rozdzielOsiowo(reszta, os, c);
        if (pod && nad) { nowa.push(pod); reszta = nad; }
        else reszta = pod || nad;
      }
      if (reszta) nowa.push(reszta);
    }
    lista = nowa;
  }
  return lista;
}

// ───────────────────────────────────────────── rama płyty (pod odległość od krawędzi w wierzchołkach)

/** Przycięcie wielokąta 3D pionową półprzestrzenią a·x + b·y ≤ c ((a, b) jednostkowy); null — nic nie zostało. */
function przytnijPionowo(w, a, b, c) {
  const n = w.length;
  const ds = new Array(n);
  let dod = 0, uj = 0;
  for (let i = 0; i < n; i++) {
    let v = a * w[i][0] + b * w[i][1] - c;
    if (v > EPS) dod++; else if (v < -EPS) uj++; else v = 0;
    ds[i] = v;
  }
  if (dod === 0) return w;
  if (uj === 0) return null;
  const wy = [];
  for (let i = 0; i < n; i++) {
    const p = w[i], q = w[(i + 1) % n];
    const dp = ds[i], dq = ds[(i + 1) % n];
    if (dp <= 0) wy.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) wy.push(punktCiecia(p, q, dp, dq));
  }
  const t = bezPowtorzen(wy);
  return t.length >= 3 ? t : null;
}

/** Parametr 0…1 punktu p na odcinku a–b (ściśle w środku, z tolerancją) albo −1, gdy p na nim nie leży. */
function parametrNaOdcinku(a, b, p, tol) {
  const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
  const d2 = ex * ex + ey * ey + ez * ez;
  if (!(d2 > 0)) return -1;
  const t = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey + (p[2] - a[2]) * ez) / d2;
  if (!(t > 0 && t < 1)) return -1;
  const qx = a[0] + ex * t - p[0], qy = a[1] + ey * t - p[1], qz = a[2] + ez * t - p[2];
  return qx * qx + qy * qy + qz * qz <= tol * tol ? t : -1;
}

/**
 * Rama płyty: dzieli wierzch bryły (ściany o roli 'gora' zwrócone w górę) na pasy przy krawędziach OBRYSU płyty
 * i środek. Po co: odległość od krawędzi płyty jest zapisywana w wierzchołkach (`dane2.z`), a materiał rysuje z niej
 * obwódkę równoległą do krawędzi i brud przy brzegu. Odległość od brzegu wielokąta wypukłego to minimum funkcji
 * liniowych (odległości od prostych krawędzi) — interpolacja w trójkącie jest dokładna tylko tam, gdzie minimum daje
 * JEDNA krawędź. Podział: pas krawędzi i = { d_i ≤ rama i d_i ≤ d_j dla każdej j } (wielokąt wypukły, granice na
 * dwusiecznych naroży), środek = { d_j ≥ rama dla każdej j }. W każdym kawałku odległość jest liniowa (w środku
 * ≥ rama — tam materiał już z niej nie rysuje), więc obwódka ma ostre, dokładne naroża przy dowolnym dalszym
 * podziale siatkowym.
 *
 * Siatka zostaje ZAMKNIĘTA: punkty podziału sklejają się z wierzchołkami ściany (tolerancja 1e-6 j.), a punkt, który
 * wypada na krawędzi ściany (linia załamania połaci, fazy różnej szerokości), jest wstawiany także w sąsiednią ścianę.
 * Bryła z gładkimi normalnymi (`nw`) wraca bez zmian. Wynik służy do zapisu w siatce — nie do dalszych cięć.
 * @param {{ sciany: object[] }} bryla
 * @param {number[][]} obrys   wielokąt WYPUKŁY XY płyty (obieg przeciwny do zegara) — także gdy bryła to jej część
 * @param {number} rama        szerokość pasa przy krawędzi (j.)
 */
export function podzielRame(bryla, obrys, rama) {
  if (!bryla || !bryla.sciany || !(rama > 0) || !obrys || obrys.length < 3) return bryla;
  for (let i = 0; i < bryla.sciany.length; i++) if (bryla.sciany[i].nw) return bryla;
  const linie = linieObrysu(obrys);
  if (linie.length < 3) return bryla;
  const TOL = 1e-6;
  const sciany = bryla.sciany.map((s) => ({ ...s }));
  const wynik = [];
  let zmiana = false;
  for (let si = 0; si < sciany.length; si++) {
    const s = sciany[si];
    if (s.rola !== 'gora' || !(s.n[2] > 0.5)) { wynik.push(s); continue; }
    const brzeg = s.w;
    const pula = brzeg.slice();
    const kanon = (p) => {
      for (let i = 0; i < pula.length; i++) {
        const q = pula[i];
        if (Math.abs(p[0] - q[0]) <= TOL && Math.abs(p[1] - q[1]) <= TOL && Math.abs(p[2] - q[2]) <= TOL) return q;
      }
      pula.push(p);
      return p;
    };
    const kawalki = [];
    const dodaj = (w) => {
      if (!w) return;
      const t = bezPowtorzen(w.map(kanon));
      if (t.length >= 3 && poleWielokata(t) > 1e-9) kawalki.push(t);
    };
    // środek
    let w = brzeg;
    for (let j = 0; j < linie.length && w; j++) w = przytnijPionowo(w, linie[j][0], linie[j][1], linie[j][2] - rama);
    dodaj(w);
    // pasy krawędzi
    for (let i = 0; i < linie.length; i++) {
      const li = linie[i];
      w = przytnijPionowo(brzeg, -li[0], -li[1], rama - li[2]);
      for (let j = 0; j < linie.length && w; j++) {
        if (j === i) continue;
        const lj = linie[j];
        const ax = lj[0] - li[0], ay = lj[1] - li[1];
        const dl = Math.sqrt(ax * ax + ay * ay);
        if (dl < 1e-9) {                                       // krawędzie równoległe o tym samym zwrocie
          if (li[2] > lj[2] + 1e-9 || (Math.abs(li[2] - lj[2]) <= 1e-9 && j < i)) w = null;
          continue;
        }
        w = przytnijPionowo(w, ax / dl, ay / dl, (lj[2] - li[2]) / dl);
      }
      dodaj(w);
    }
    if (kawalki.length <= 1) { wynik.push(s); continue; }
    zmiana = true;
    // punkty podziału na krawędziach ściany → także do sąsiada dzielącego tę krawędź (bez styków w T)
    const uzyte = new Set();
    for (let k = 0; k < kawalki.length; k++) for (let i = 0; i < kawalki[k].length; i++) uzyte.add(kawalki[k][i]);
    const nB = brzeg.length;
    for (let k = 0; k < nB; k++) {
      const a = brzeg[k], b = brzeg[(k + 1) % nB];
      const nowe = [];
      for (let q = nB; q < pula.length; q++) {
        if (!uzyte.has(pula[q])) continue;
        const t = parametrNaOdcinku(a, b, pula[q], 4 * TOL);
        if (t >= 0) nowe.push({ p: pula[q], t });
      }
      if (!nowe.length) continue;
      nowe.sort((x, y) => y.t - x.t);                          // sąsiad obiega krawędź od b do a
      let wstawione = false;
      for (let ti = 0; ti < sciany.length && !wstawione; ti++) {
        if (ti === si) continue;
        const ww = sciany[ti].w;
        for (let m = 0; m < ww.length; m++) {
          if (!rowne(ww[m], b) || !rowne(ww[(m + 1) % ww.length], a)) continue;
          sciany[ti].w = ww.slice(0, m + 1).concat(nowe.map((e) => e.p), ww.slice(m + 1));
          wstawione = true;
          break;
        }
      }
    }
    for (let k = 0; k < kawalki.length; k++) wynik.push({ ...s, w: kawalki[k] });
  }
  return zmiana ? { sciany: wynik, wypukla: false } : bryla;
}

/** Łączy bryły w jedną listę ścian (wynik nie jest wypukły). */
export function zlacz(...bryly) {
  const sciany = [];
  for (let i = 0; i < bryly.length; i++) {
    const b = bryly[i];
    if (!b) continue;
    for (let j = 0; j < b.sciany.length; j++) sciany.push(b.sciany[j]);
  }
  return { sciany, wypukla: false };
}
