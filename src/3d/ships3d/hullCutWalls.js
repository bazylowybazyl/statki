// ============================================================
// ŚCIANY PRZEKROJU W RANACH OKRĘTU (2026-12-08, „wnętrze ran” — warianty ciemne i przekrój): geometria w CPU, bez three.
//
// Dawne ścianki (`syncCutWalls`, tylko kamery 3D) stały prostokątami na krawędziach komórek żywa ↔ zniszczona — brzeg
// schodkowy, a maska skóry tnie dziurę poszarpanym konturem pola komórek (hullSkin3D.js, `edgeState`): przy masce
// zostawały szczeliny, przez które było widać kosmos. Tu ściana idzie po KONTURZE tego samego pola:
//   • wartość węzła kratownicy: +1 żywy, −1 martwy (komórka pierwotnej konstrukcji bez żywego węzła — dziura, odłam),
//     0 — komórka, której w konstrukcji nie było (obrys kadłuba); pole w punkcie = interpolacja dwuliniowa rogów kwadratu
//     (jak waga żywych − martwych rogów maski);
//   • kontur f = 0 z gęstszej siatki (CUT_WALL_TUNE.sub podziałów na komórkę), tylko między punktami o ściśle przeciwnych
//     znakach (brzeg żywa ↔ martwa) — obrys kadłuba przy pustej komórce (f = 0) ściany nie dostaje;
//   • ściana pionowa od dna do pokładu modelu w tym miejscu (heightAt / bottomAt z mapy wysokości modelu), w wierszach
//     (CUT_WALL_TUNE.rows) — shader przesuwa wierzchołki wzdłuż normalnej o szum poszarpania maski (ten sam szum, ta sama
//     wartość pola: przesunięcie 2·szum / |∇f| komórki) i o poszarpanie zależne od wysokości (`aCut.x` — profil: 0 przy
//     powierzchni kadłuba — pancerz rozerwany dalej — do 1 w głębi, gdzie kratownica wystaje w dziurę);
//   • RANA OD BRONI JAKO KULA (wariant C): martwa komórka z zakresem wysokości (`range`: dół, góra w z ciała; NaN — cała
//     wysokość) — ściana tylko w zakresie rany; nad i pod kraterem — STROP i DNO krateru (poziome płaty nad częścią
//     kwadratu z f < 0, wysokość interpolowana z rogów-ran).
//
// Atrybuty (na wierzchołek): position (vec3 — układ ciała względem środka sprite'a, jak `position` skóry: x = (lat + ½)·cs
// − ax), normal (vec3 — do środka dziury; strop −z, dno +z), aLat (vec3 — położenie w komórkach kratownicy, z = 0),
// aCut (vec4 — x: profil wysokości 0..1, y: |∇f| [1/komórka] — 0 bez przesunięcia (płaty), z: rodzaj (0 ściana,
// 1 płat), w: 0).
// ============================================================

export const CUT_WALL_TUNE = Object.freeze({
  sub: 3,          // podziały komórki przy szukaniu konturu (odcinek ≤ ~0,47 komórki)
  rows: 6,         // wiersze ściany w pionie (poszarpanie zależne od wysokości)
  minHeight: 1,    // [j.] ściana niższa — pominięta
  armorDepth: 12,  // [j.] głębokość warstwy pancerza: profil rośnie od 0 przy powierzchni do 1 na tej głębokości
  outlineFade: 2   // profil gaśnie przy obrysie kadłuba (waga komórek spoza konstrukcji × outlineFade)
});

export const CUT_WALL_FLOATS = Object.freeze({ position: 3, normal: 3, aLat: 3, aCut: 4 });

/** Bufory wyniku (rosną przy przebudowie; między przebudowami te same tablice). */
export function createCutWallBuffers(cap = 0) {
  const b = { cap: 0, count: 0, position: null, normal: null, aLat: null, aCut: null, walls: 0, caps: 0 };
  growCutWallBuffers(b, Math.max(64, cap));
  return b;
}

function growCutWallBuffers(b, need) {
  if (need <= b.cap) return false;
  let cap = Math.max(64, b.cap);
  while (cap < need) cap *= 2;
  const move = (old, k) => { const a = new Float32Array(cap * k); if (old) a.set(old.subarray(0, b.count * k)); return a; };
  b.position = move(b.position, 3);
  b.normal = move(b.normal, 3);
  b.aLat = move(b.aLat, 3);
  b.aCut = move(b.aCut, 4);
  b.cap = cap;
  return true;
}

const _cross = new Float64Array(8);   // do 4 przecięć (x, y)
const _cx = new Float64Array(4), _cy = new Float64Array(4), _cf = new Float64Array(4);
const _px = new Float64Array(8), _py = new Float64Array(8);   // wielokąt płata (≤ 8 wierzchołków)
const _f = new Float64Array(16);

/**
 * Buduje ściany (i płaty ran-kul) w buforach `b`. Wejście:
 *   W, H — wymiary kratownicy; occ — Uint8Array W·H (komórka w pierwotnej konstrukcji); alive — Int32Array W·H (≥ 0 —
 *   żywy węzeł); range — Float32Array W·H·2 albo null (martwa komórka z raną-kulą: dół, góra w z ciała; NaN — cała
 *   wysokość); cs — komórka [j.]; ax, ay — środek sprite'a względem latticeMin [j.]; k — skala modelu (j. modelu → j.
 *   ciała); heightAt(mx, my), bottomAt(mx, my) — pokład i dno modelu w j. modelu (punkt w j. modelu).
 * Zwraca liczbę wierzchołków (b.count; trójkąty bez indeksu).
 */
export function buildCutWalls(inp, b) {
  const { W, H, occ, alive, range, cs, ax, ay, k, heightAt, bottomAt } = inp;
  const T = CUT_WALL_TUNE;
  const n = T.sub;
  const rows = T.rows;
  b.count = 0; b.walls = 0; b.caps = 0;
  const val = (x, y) => (occ[x + y * W] ? (alive[x + y * W] >= 0 ? 1 : -1) : 0);
  const partial = (c) => range && Number.isFinite(range[c * 2]) && Number.isFinite(range[c * 2 + 1]);
  const v = [0, 0, 0, 0];
  const cell = [0, 0, 0, 0];
  for (let j = 0; j + 1 < H; j++) {
    for (let i = 0; i + 1 < W; i++) {
      cell[0] = i + j * W; cell[1] = i + 1 + j * W; cell[2] = i + (j + 1) * W; cell[3] = i + 1 + (j + 1) * W;
      v[0] = val(i, j); v[1] = val(i + 1, j); v[2] = val(i, j + 1); v[3] = val(i + 1, j + 1);
      let pos = 0, neg = 0;
      for (let q = 0; q < 4; q++) { if (v[q] > 0) pos++; else if (v[q] < 0) neg++; }
      if (!neg) continue;
      // zakres wysokości ściany w tym kwadracie: rogi martwe pełne → cała wysokość; same rany-kule → suma zakresów
      let full = false, lo = Infinity, hi = -Infinity;
      for (let q = 0; q < 4; q++) {
        if (v[q] >= 0) continue;
        const c = cell[q];
        if (!partial(c)) { full = true; break; }
        if (range[c * 2] < lo) lo = range[c * 2];
        if (range[c * 2 + 1] > hi) hi = range[c * 2 + 1];
      }
      if (!full && !(hi > lo)) full = true;
      // wartości pola na siatce podziału kwadratu
      for (let bq = 0; bq <= n; bq++) {
        for (let aq = 0; aq <= n; aq++) {
          const x = aq / n, y = bq / n;
          _f[aq + bq * (n + 1)] = v[0] * (1 - x) * (1 - y) + v[1] * x * (1 - y) + v[2] * (1 - x) * y + v[3] * x * y;
        }
      }
      if (pos) {
        for (let bq = 0; bq < n; bq++) {
          for (let aq = 0; aq < n; aq++) {
            const f00 = _f[aq + bq * (n + 1)], f10 = _f[aq + 1 + bq * (n + 1)];
            const f01 = _f[aq + (bq + 1) * (n + 1)], f11 = _f[aq + 1 + (bq + 1) * (n + 1)];
            let m = 0;
            const x0 = aq / n, y0 = bq / n, s = 1 / n;
            // przecięcia krawędzi podkomórki (ściśle przeciwne znaki): dół, prawa, góra, lewa
            if (f00 * f10 < 0) { _cross[m++] = x0 + s * f00 / (f00 - f10); _cross[m++] = y0; }
            if (f10 * f11 < 0) { _cross[m++] = x0 + s; _cross[m++] = y0 + s * f10 / (f10 - f11); }
            if (f01 * f11 < 0) { _cross[m++] = x0 + s * f01 / (f01 - f11); _cross[m++] = y0 + s; }
            if (f00 * f01 < 0) { _cross[m++] = x0; _cross[m++] = y0 + s * f00 / (f00 - f01); }
            if (m === 4) {
              emitWall(b, inp, v, cell, i, j, _cross[0], _cross[1], _cross[2], _cross[3], full, lo, hi, rows);
            } else if (m === 8) {
              // siodło: środek po stronie rogu 00 → odcinki odcinają rogi 10 i 01, inaczej rogi 00 i 11
              const fc = (f00 + f10 + f01 + f11) * 0.25;
              if (fc * f00 > 0) {
                emitWall(b, inp, v, cell, i, j, _cross[0], _cross[1], _cross[2], _cross[3], full, lo, hi, rows);
                emitWall(b, inp, v, cell, i, j, _cross[4], _cross[5], _cross[6], _cross[7], full, lo, hi, rows);
              } else {
                emitWall(b, inp, v, cell, i, j, _cross[0], _cross[1], _cross[6], _cross[7], full, lo, hi, rows);
                emitWall(b, inp, v, cell, i, j, _cross[2], _cross[3], _cross[4], _cross[5], full, lo, hi, rows);
              }
            }
          }
        }
      }
      // STROP i DNO rany-kuli: część podkomórki po stronie martwej (f < 0), przycięta konturem jak ściany (wielokąt
      // z rogów f < 0 i przecięć krawędzi — bez schodków po podkomórkach), gdy wszystkie martwe rogi to rany-kule
      if (!full) {
        for (let bq = 0; bq < n; bq++) {
          for (let aq = 0; aq < n; aq++) {
            const f00 = _f[aq + bq * (n + 1)], f10 = _f[aq + 1 + bq * (n + 1)];
            const f01 = _f[aq + (bq + 1) * (n + 1)], f11 = _f[aq + 1 + (bq + 1) * (n + 1)];
            if (!(f00 < 0 || f10 < 0 || f01 < 0 || f11 < 0)) continue;
            const x0 = aq / n, y0 = bq / n, s1 = 1 / n;
            // obieg: (x0,y0) → (x0+s,y0) → (x0+s,y0+s) → (x0,y0+s)
            _cx[0] = x0; _cy[0] = y0; _cf[0] = f00;
            _cx[1] = x0 + s1; _cy[1] = y0; _cf[1] = f10;
            _cx[2] = x0 + s1; _cy[2] = y0 + s1; _cf[2] = f11;
            _cx[3] = x0; _cy[3] = y0 + s1; _cf[3] = f01;
            let m = 0;
            for (let q = 0; q < 4; q++) {
              const r = (q + 1) & 3;
              if (_cf[q] < 0) { _px[m] = _cx[q]; _py[m] = _cy[q]; m++; }
              if ((_cf[q] < 0) !== (_cf[r] < 0)) {
                const t = _cf[q] / (_cf[q] - _cf[r]);
                _px[m] = _cx[q] + (_cx[r] - _cx[q]) * t; _py[m] = _cy[q] + (_cy[r] - _cy[q]) * t; m++;
              }
            }
            if (m >= 3) emitCaps(b, inp, v, cell, i, j, m);
          }
        }
      }
    }
  }
  void cs; void ax; void ay; void k; void heightAt; void bottomAt;
  return b.count;
}

// punkt kratownicy (lx, ly) → j. modelu (mapa wysokości) i j. ciała względem środka sprite'a
function bodyX(inp, lx) { return (lx + 0.5) * inp.cs - inp.ax; }
function bodyY(inp, ly) { return (ly + 0.5) * inp.cs - inp.ay; }

// waga rogów spoza konstrukcji (obrys kadłuba) w punkcie kwadratu
function outlineWeight(v, x, y) {
  let w = 0;
  if (v[0] === 0) w += (1 - x) * (1 - y);
  if (v[1] === 0) w += x * (1 - y);
  if (v[2] === 0) w += (1 - x) * y;
  if (v[3] === 0) w += x * y;
  return w;
}

function profile(z, zb, zt, outW) {
  const T = CUT_WALL_TUNE;
  const d = Math.min(z - zb, zt - z) / T.armorDepth;
  const p = d <= 0 ? 0 : d >= 1 ? 1 : d * d * (3 - 2 * d);
  return p * Math.max(0, 1 - outW * T.outlineFade);
}

function put(b, px, py, pz, nx, ny, nz, lx, ly, prof, grad, kind) {
  const c = b.count;
  b.position[c * 3] = px; b.position[c * 3 + 1] = py; b.position[c * 3 + 2] = pz;
  b.normal[c * 3] = nx; b.normal[c * 3 + 1] = ny; b.normal[c * 3 + 2] = nz;
  b.aLat[c * 3] = lx; b.aLat[c * 3 + 1] = ly; b.aLat[c * 3 + 2] = 0;
  b.aCut[c * 4] = prof; b.aCut[c * 4 + 1] = grad; b.aCut[c * 4 + 2] = kind; b.aCut[c * 4 + 3] = 0;
  b.count = c + 1;
}

const _za = new Float64Array(2), _zb = new Float64Array(2);
function heightsAt(inp, lx, ly, out) {
  const mx = bodyX(inp, lx) / inp.k, my = bodyY(inp, ly) / inp.k;
  out[0] = inp.bottomAt(mx, my) * inp.k;
  out[1] = inp.heightAt(mx, my) * inp.k;
  return Number.isFinite(out[0]) && Number.isFinite(out[1]) && out[1] - out[0] >= CUT_WALL_TUNE.minHeight;
}

// Ściana na odcinku (x0, y0) → (x1, y1) w układzie kwadratu (i, j) [0..1].
function emitWall(b, inp, v, cell, i, j, x0, y0, x1, y1, full, lo, hi, rows) {
  const xm = (x0 + x1) * 0.5, ym = (y0 + y1) * 0.5;
  // gradient pola dwuliniowego (na komórkę) w środku odcinka — normalna do środka dziury (−∇f)
  const gx = (1 - ym) * (v[1] - v[0]) + ym * (v[3] - v[2]);
  const gy = (1 - xm) * (v[2] - v[0]) + xm * (v[3] - v[1]);
  const g = Math.sqrt(gx * gx + gy * gy);
  if (!(g > 1e-6)) return;
  const nx = -gx / g, ny = -gy / g;
  // kolejność: przód ściany (prawa ręka: odcinek × góra) zgodny z normalną
  const dx = x1 - x0, dy = y1 - y0;
  if (dy * nx - dx * ny < 0) { const tx = x0, ty = y0; x0 = x1; y0 = y1; x1 = tx; y1 = ty; }
  const lx0 = i + x0, ly0 = j + y0, lx1 = i + x1, ly1 = j + y1;
  if (!heightsAt(inp, lx0, ly0, _za) || !heightsAt(inp, lx1, ly1, _zb)) return;
  const z0a = full ? _za[0] : Math.max(_za[0], lo), z1a = full ? _za[1] : Math.min(_za[1], hi);
  const z0b = full ? _zb[0] : Math.max(_zb[0], lo), z1b = full ? _zb[1] : Math.min(_zb[1], hi);
  if (z1a - z0a < CUT_WALL_TUNE.minHeight && z1b - z0b < CUT_WALL_TUNE.minHeight) return;
  if (growCutWallBuffers(b, b.count + rows * 6)) { /* bufory urosły */ }
  const pxa = bodyX(inp, lx0), pya = bodyY(inp, ly0), pxb = bodyX(inp, lx1), pyb = bodyY(inp, ly1);
  const owa = outlineWeight(v, x0, y0), owb = outlineWeight(v, x1, y1);
  for (let r = 0; r < rows; r++) {
    const t0 = r / rows, t1 = (r + 1) / rows;
    const za0 = z0a + (z1a - z0a) * t0, za1 = z0a + (z1a - z0a) * t1;
    const zb0 = z0b + (z1b - z0b) * t0, zb1 = z0b + (z1b - z0b) * t1;
    const pa0 = profile(za0, _za[0], _za[1], owa), pa1 = profile(za1, _za[0], _za[1], owa);
    const pb0 = profile(zb0, _zb[0], _zb[1], owb), pb1 = profile(zb1, _zb[0], _zb[1], owb);
    // A dół, B dół, B góra | A dół, B góra, A góra
    put(b, pxa, pya, za0, nx, ny, 0, lx0, ly0, pa0, g, 0);
    put(b, pxb, pyb, zb0, nx, ny, 0, lx1, ly1, pb0, g, 0);
    put(b, pxb, pyb, zb1, nx, ny, 0, lx1, ly1, pb1, g, 0);
    put(b, pxa, pya, za0, nx, ny, 0, lx0, ly0, pa0, g, 0);
    put(b, pxb, pyb, zb1, nx, ny, 0, lx1, ly1, pb1, g, 0);
    put(b, pxa, pya, za1, nx, ny, 0, lx0, ly0, pa1, g, 0);
  }
  b.walls++;
}

// zakres rany-kuli w punkcie kwadratu: interpolacja z martwych rogów (waga dwuliniowa tylko wśród nich)
function woundAt(inp, v, cell, x, y, out) {
  const r = inp.range;
  let w = 0, lo = 0, hi = 0;
  const add = (q, wq) => {
    if (v[q] >= 0 || wq <= 0) return;
    const c = cell[q];
    lo += r[c * 2] * wq; hi += r[c * 2 + 1] * wq; w += wq;
  };
  add(0, (1 - x) * (1 - y)); add(1, x * (1 - y)); add(2, (1 - x) * y); add(3, x * y);
  if (!(w > 0)) return false;
  out[0] = lo / w; out[1] = hi / w;
  return true;
}

const _wa = new Float64Array(2);
const _pz = new Float64Array(16);   // na wierzchołek wielokąta: dół, góra płata
const _ph = new Float64Array(16);   // na wierzchołek: dno, pokład kadłuba
// Płaty stropu (−z) i dna (+z) krateru nad wielokątem (_px, _py — m wierzchołków w układzie kwadratu, obieg przeciwny do
// ruchu wskazówek patrząc z góry): wachlarz z wierzchołka 0; strop tylko, gdy rana nie sięga pokładu, dno — dna kadłuba.
function emitCaps(b, inp, v, cell, i, j, m) {
  let roof = true, floor = true;
  for (let q = 0; q < m; q++) {
    if (!woundAt(inp, v, cell, _px[q], _py[q], _wa) || !heightsAt(inp, i + _px[q], j + _py[q], _za)) return;
    // płat tylko nad obrysem modelu w tym punkcie (wysokość dokładna, nie z próbki 3 × 3): komórka brzegowa sięga poza
    // węższy dół kadłuba, a płat wystawał z burty schodkiem (zrzuty 2026-12-09)
    if (inp.exactTop) {
      const mx = bodyX(inp, i + _px[q]) / inp.k, my = bodyY(inp, j + _py[q]) / inp.k;
      const et = inp.exactTop(mx, my), eb = inp.exactBot(mx, my);
      if (!(Number.isFinite(et) && Number.isFinite(eb))) return;
      _za[0] = Math.max(_za[0], eb * inp.k); _za[1] = Math.min(_za[1], et * inp.k);
      if (!(_za[1] - _za[0] > CUT_WALL_TUNE.minHeight)) return;
    }
    _pz[q * 2] = Math.max(_za[0], _wa[0]); _pz[q * 2 + 1] = Math.min(_za[1], _wa[1]);
    _ph[q * 2] = _za[0]; _ph[q * 2 + 1] = _za[1];
    if (_wa[1] >= _za[1] - CUT_WALL_TUNE.minHeight) roof = false;
    if (_wa[0] <= _za[0] + CUT_WALL_TUNE.minHeight) floor = false;
  }
  growCutWallBuffers(b, b.count + (m - 2) * 6);
  const P = (q, z, nz) => {
    const lx = i + _px[q], ly = j + _py[q];
    put(b, bodyX(inp, lx), bodyY(inp, ly), z, 0, 0, nz, lx, ly, profile(z, _ph[q * 2], _ph[q * 2 + 1], outlineWeight(v, _px[q], _py[q])), 0, 1);
  };
  for (let q = 1; q + 1 < m; q++) {
    // strop: przód w dół (−z) — odwrócony obieg
    if (roof) { P(0, _pz[1], -1); P(q + 1, _pz[(q + 1) * 2 + 1], -1); P(q, _pz[q * 2 + 1], -1); }
    if (floor) { P(0, _pz[0], 1); P(q, _pz[q * 2], 1); P(q + 1, _pz[(q + 1) * 2], 1); }
  }
  if (roof) b.caps++;
  if (floor) b.caps++;
}
