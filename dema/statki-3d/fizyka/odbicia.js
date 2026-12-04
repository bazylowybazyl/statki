// Generator statków 3D — fizyka okrętu: KAWAŁKI 3D ODBIJAJĄ SIĘ OD OKRĘTÓW (moduł czysty: bez three, bez DOM, bez
// silnika; działa w Node). Punkt 3 zadania „odłamki” (przełącznik strony „odbicia od okrętów”, opis przy ODLAMKI
// w `dema/statki-3d.js`).
//
// Kawałek 3D z tabeli brył złomu (`fizyka/zlom.js`, `ZlomOkretu.b`; tor w shaderze: środek + v · t + odrzut, obrót ω · t
// po rozchyleniu) przelatywał przez kadłuby — kolizji nie miał żadnych. Tu, RAZ NA KROK FIZYKI (strona: po krokach, przed
// obrazem), środek każdej żywej bryły (z zapasem `ZAPAS` × promień, najwyżej `ZAPAS_MAX` j.) w chwili obrazu `tZ` jest
// sprawdzany przeciw ŻYWYM KADŁUBOM wszystkich okrętów sceny (okręt i jego wraki): punkt w układzie okrętu ciała nr (poza
// OBRAZU ciała w tej chwili — kawałek i kadłub z tego samego zegara), komórka siatki pod nim należy do ciała nr, wysokość
// między dnem geometrii komórki (`zMin`) a mapą wysokości kadłuba (`MapaWysokosci.w`). Kawałek w kadłubie, który się do
// niego zbliża (prędkość względem ruchu ciała w tym punkcie — v + ω × r — ma składową ku wnętrzu), ODBIJA SIĘ: normalna
// = kierunek najkrótszego wyjścia (w górę ponad mapę, w dół pod dno, w bok do pierwszej komórki spoza ciała — marsz
// ±x / ±y w układzie okrętu, do `MARSZ` komórek), składowa normalna × −`SPREZYSTOSC`, styczna × (1 − `TARCIE`), obrót
// × `OBROT_ZOSTAJE` + kopnięcie wokół osi n × v_styczna. Bez kolizji kawałek–kawałek.
// PRZEPISANIE WIERSZA (tor w shaderze ciągły w położeniu i orientacji w chwili odbicia tb): t0 ← tb, v ← v po odbiciu,
// ω ← nowa, rozchylenie ← bieżąca orientacja (oś × kąt: obrót ω (tb − t0) po rozchyleniu), odrzut stały: k0 ← `K_STALE`
// (e^(−k (t + τ)) ≈ 0 — droga odrzutu = 1 / k od pierwszej klatki), v0 ← (położenie w tb − środek w pozie oderwania) · k —
// shader i `pozycjaBryly` dają w tb dokładnie dawne położenie. Środek bryły (punkt obrotu wierzchołków) i poza oderwania
// zostają — geometria kawałka nie przeskakuje. Zmienione wiersze → `zl.wersjaBryl` i zakres `zl._bZm0 … _bZm1` (strona
// wysyła na GPU tylko tabelę brył, bez przeliczania indeksów).
import { ODRZUT_TAU } from './zlom.js';

export const SPREZYSTOSC = 0.35;
export const TARCIE = 0.25;
export const OBROT_ZOSTAJE = 0.6;
/** Największe kopnięcie obrotu z odbicia [rad/s]. */
export const KOPNIECIE_MAX = 3;
/** Zapas punktu kawałka: × promień bryły (pełna wysokość komórek), najwyżej `ZAPAS_MAX` j. */
export const ZAPAS = 0.3, ZAPAS_MAX = 12;
/** Marsz po komórkach w poszukiwaniu wyjścia w bok [komórki]. */
export const MARSZ = 6;
/** Tempo odrzutu „stałego” [1/s]: droga odrzutu = (1 − e^(−k (t + τ))) / k = 1 / k już w klatce odbicia. */
export const K_STALE = 2000;

const _P = [0, 0, 0, 0];
const _Rb = new Float64Array(9), _Rt = new Float64Array(9), _Q = new Float64Array(9);

/** Macierz obrotu (wierszami) wokół osi o (nieznormalizowanej) o kąt `kat`. */
function obrotOs(ox, oy, oz, kat, m) {
  const l = Math.sqrt(ox * ox + oy * oy + oz * oz);
  if (!(l > 1e-9) || kat === 0) { m[0] = 1; m[1] = 0; m[2] = 0; m[3] = 0; m[4] = 1; m[5] = 0; m[6] = 0; m[7] = 0; m[8] = 1; return m; }
  const x = ox / l, y = oy / l, z = oz / l, c = Math.cos(kat), s = Math.sin(kat), C = 1 - c;
  m[0] = c + x * x * C; m[1] = x * y * C - z * s; m[2] = x * z * C + y * s;
  m[3] = y * x * C + z * s; m[4] = c + y * y * C; m[5] = y * z * C - x * s;
  m[6] = z * x * C - y * s; m[7] = z * y * C + x * s; m[8] = c + z * z * C;
  return m;
}
function mnoz(a, b, o) {
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return o;
}
/** Oś × kąt macierzy obrotu (wierszami) → out [x, y, z] (długość = kąt ∈ [0, π]). */
export function osKat(m, out) {
  const tr = m[0] + m[4] + m[8];
  const cs = Math.max(-1, Math.min(1, (tr - 1) / 2));
  const kat = Math.acos(cs);
  if (kat < 1e-7) { out[0] = 0; out[1] = 0; out[2] = 0; return out; }
  let x = m[7] - m[5], y = m[2] - m[6], z = m[3] - m[1];
  let l = Math.sqrt(x * x + y * y + z * z);
  if (l < 1e-6) {
    // kąt bliski π: oś z przekątnej (R + I) / 2 = o oᵀ
    x = Math.sqrt(Math.max(0, (m[0] + 1) / 2)); y = Math.sqrt(Math.max(0, (m[4] + 1) / 2)); z = Math.sqrt(Math.max(0, (m[8] + 1) / 2));
    if (x >= y && x >= z) { y = (m[1] + m[3]) / (4 * x); z = (m[2] + m[6]) / (4 * x); }
    else if (y >= z) { x = (m[1] + m[3]) / (4 * y); z = (m[5] + m[7]) / (4 * y); }
    else { x = (m[2] + m[6]) / (4 * z); y = (m[5] + m[7]) / (4 * z); }
    l = Math.sqrt(x * x + y * y + z * z) || 1;
  }
  out[0] = (x / l) * kat; out[1] = (y / l) * kat; out[2] = (z / l) * kat;
  return out;
}

/**
 * Orientacja bryły i w chwili `t` (jak shader: obrót ω · tt po rozchyleniu oś × kąt · (1 − e^(−k (tt + τ)))) → `Q`.
 */
export function orientacjaBryly(b, i, t, Q) {
  const tt = Math.max(0, t - b.t0[i]);
  const wl = Math.sqrt(b.wx[i] ** 2 + b.wy[i] ** 2 + b.wz[i] ** 2);
  obrotOs(b.wx[i], b.wy[i], b.wz[i], wl * tt, _Rb);
  const th = Math.sqrt(b.ox[i] ** 2 + b.oy[i] ** 2 + b.oz[i] ** 2);
  const kk = Math.max(b.k0[i], 1e-3);
  obrotOs(b.ox[i], b.oy[i], b.oz[i], th * (1 - Math.exp(-kk * (tt + ODRZUT_TAU))), _Rt);
  return mnoz(_Rb, _Rt, Q);
}

/**
 * KADŁUB DO TESTU (wspólne dla kawałków złomu i ziaren rudy — `dema/statki-3d/ladunek/`): koła ciał kadłuba `h`
 * w świecie (`h._kolo`: x, y, r² na ciało; r² < 0 — ciało pominięte) z pudła komórek ciała w pozie (`h.pozy` albo
 * `h.st.ciala`). Raz na krok przed testami. Bez alokacji po rozroście.
 */
export function przygotujKadlub(h) {
  const st = h.st, L = st.liczbaCial, P = h.pozy && h.pozy.liczbaCial === L ? h.pozy.ciala : st.ciala;
  if (!h._pud || h._pud.length < L * 4) { h._pud = new Float64Array(Math.max(16, L * 8)); h._kolo = new Float64Array(Math.max(12, L * 6)); }
  const pud = h._pud, kolo = h._kolo, nx = st.nx, cs = st.cs;
  for (let nr = 0; nr < L; nr++) { pud[nr * 4] = Infinity; pud[nr * 4 + 1] = Infinity; pud[nr * 4 + 2] = -Infinity; pud[nr * 4 + 3] = -Infinity; }
  for (let k = 0; k < st.cialo.length; k++) {
    const nr = st.cialo[k];
    if (nr < 0 || nr >= L) continue;
    const ix = k % nx, iy = (k - ix) / nx, o = nr * 4;
    if (ix < pud[o]) pud[o] = ix; if (iy < pud[o + 1]) pud[o + 1] = iy;
    if (ix > pud[o + 2]) pud[o + 2] = ix; if (iy > pud[o + 3]) pud[o + 3] = iy;
  }
  for (let nr = 0; nr < L; nr++) {
    const r = P[nr], o = nr * 4;
    if (!r || !r.zywe || !(pud[o + 2] >= pud[o]) || !(st.ciala[nr] && st.ciala[nr].zywe > 0)) { kolo[nr * 3 + 2] = -1; continue; }
    const x0 = st.X0 + pud[o] * cs, y0 = st.Y0 + pud[o + 1] * cs, x1 = st.X0 + (pud[o + 2] + 1) * cs, y1 = st.Y0 + (pud[o + 3] + 1) * cs;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, kz = Math.sqrt(r.c * r.c + r.s * r.s) || 1;
    const rr = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) / 2 * kz + ZAPAS_MAX;
    kolo[nr * 3] = r.c * cx - r.s * cy + r.tx; kolo[nr * 3 + 1] = r.s * cx + r.c * cy + r.ty; kolo[nr * 3 + 2] = rr * rr;
  }
}

/**
 * Punkt P (świat dema, [X, Y, Z, m] — m: zapas [j.]; w tablicy, nie w argumencie: liczba zmiennoprzecinkowa
 * w argumencie gorącego wywołania V8 pakuje na stercie) W ŻYWYM KADŁUBIE h (po `przygotujKadlub`)? Ciało nr, którego komórka
 * leży pod punktem, i wysokość między dnem geometrii komórki (`h.zMin`) a mapą wysokości (`h.mapa.w`) → poza ciała
 * (rekord z `x, y, vx, vy, w`) i normalna najkrótszego wyjścia w świecie w `n`; inaczej null. `licz` — liczniki
 * (testy, wKadlubie) albo null. Bez alokacji.
 */
export function kadlubPod(h, P0, n, licz = null) {
  const m = P0[3], st = h.st, P = h.pozy && h.pozy.liczbaCial === st.liczbaCial ? h.pozy.ciala : st.ciala;
  const nx = st.nx, ny = st.ny, cs = st.cs, kolo = h._kolo;
  const mp = h.mapa;
  if (mp && Number.isFinite(mp.zMax) && (P0[2] > mp.zMax + m || P0[2] < mp.zMin - m)) return null;
  for (let nr = 0; nr < st.liczbaCial; nr++) {
    const r2 = kolo[nr * 3 + 2];
    if (r2 < 0) continue;
    const ex = P0[0] - kolo[nr * 3], ey = P0[1] - kolo[nr * 3 + 1];
    if (ex * ex + ey * ey > r2) continue;
    const r = P[nr];
    if (licz) licz.testy++;
    const k2 = r.c * r.c + r.s * r.s, kz = Math.sqrt(k2) || 1;
    const dx = P0[0] - r.tx, dy = P0[1] - r.ty;
    const lx = (r.c * dx + r.s * dy) / k2, ly = (-r.s * dx + r.c * dy) / k2, lz = P0[2] / kz;
    const ix = Math.floor((lx - st.X0) / cs), iy = Math.floor((ly - st.Y0) / cs);
    if (ix < 0 || iy < 0 || ix >= nx || iy >= ny) continue;
    const k = ix + iy * nx;
    if (st.cialo[k] !== nr) continue;
    const mm = m / kz;
    const zg = mp ? mp.w(lx, ly) : -Infinity, zd = h.zMin ? h.zMin[k] : -Infinity;
    if (!(zg > -Infinity) || !(zd < Infinity) || lz > zg + mm || lz < zd - mm) continue;
    if (licz) licz.wKadlubie++;
    // normalna: najkrótsze wyjście (układ okrętu ciała nr)
    let best = zg + mm - lz, nX = 0, nY = 0, nZ = 1;
    const dol = lz - (zd - mm);
    if (dol < best) { best = dol; nZ = -1; }
    const fx = lx - (st.X0 + ix * cs), fy = ly - (st.Y0 + iy * cs);
    for (let d = 0; d < 4; d++) {
      const sx = d === 0 ? 1 : d === 1 ? -1 : 0, sy = d === 2 ? 1 : d === 3 ? -1 : 0;
      let q = 1;
      for (; q <= MARSZ; q++) {
        const jx = ix + sx * q, jy = iy + sy * q;
        if (jx < 0 || jy < 0 || jx >= nx || jy >= ny || st.cialo[jx + jy * nx] !== nr) break;
      }
      if (q > MARSZ) continue;
      // odległość do brzegu pierwszej komórki spoza ciała
      const dl = sx > 0 ? (q * cs - fx) : sx < 0 ? ((q - 1) * cs + fx) : sy > 0 ? (q * cs - fy) : ((q - 1) * cs + fy);
      if (dl + mm < best) { best = dl + mm; nX = sx; nY = sy; nZ = 0; }
    }
    // normalna w świecie (obrót pozy; skala tylko w długości)
    n[0] = (r.c * nX - r.s * nY) / kz; n[1] = (r.s * nX + r.c * nY) / kz; n[2] = nZ;
    return r;
  }
  return null;
}

/**
 * Odbicie prędkości v (świat, [vx, vy, vz] — w miejscu) od ciała o pozie r w punkcie P z normalną n: względem ruchu
 * ciała w punkcie (v + ω × r), składowa normalna × −`SPREZYSTOSC`, styczna × (1 − `TARCIE`). Zwraca składową normalną
 * prędkości względnej przed odbiciem (< 0 — odbicie było; ≥ 0 — bez zmian) i styczną po odbiciu w `t`.
 */
export function odbijPredkosc(v, r, P0, n, t) {
  const rx = P0[0] - (Number(r.x) || 0), ry = P0[1] - (Number(r.y) || 0), w = Number(r.w) || 0;
  const hx = (Number(r.vx) || 0) - w * ry, hy = (Number(r.vy) || 0) + w * rx;
  const ux = v[0] - hx, uy = v[1] - hy, uz = v[2];
  const vn = ux * n[0] + uy * n[1] + uz * n[2];
  if (!(vn < 0)) return vn;
  const ft = 1 - TARCIE;
  const tx = ux - vn * n[0], ty = uy - vn * n[1], tz = uz - vn * n[2];
  t[0] = tx * ft; t[1] = ty * ft; t[2] = tz * ft;
  v[0] = hx + t[0] - SPREZYSTOSC * vn * n[0]; v[1] = hy + t[1] - SPREZYSTOSC * vn * n[1]; v[2] = t[2] - SPREZYSTOSC * vn * n[2];
  return vn;
}

export class OdbiciaKawalkow {
  constructor() {
    /** Liczniki: testy (bryła × ciało), trafienia w kadłub, odbicia, czas ostatniego kroku [ms] i najdłuższy. */
    this.licz = { kroki: 0, bryly: 0, testy: 0, wKadlubie: 0, odbicia: 0, ms: 0, msMax: 0, msSuma: 0, krokMax: -1, odbiciaWMax: 0 };
    this._n = [0, 0, 0];
    this._o = [0, 0, 0];
  }

  /**
   * Krok testu: `zlomy` — lista ZlomOkretu (tabele brył), `kadluby` — lista { st (StanCiala), pozy ({ liczbaCial,
   * ciala } — pozy OBRAZU w chwili tZ; brak — `st.ciala`), mapa (MapaWysokosci), zMin (Float32Array na komórkę),
   * skala }. `tZ` — chwila obrazu [s]. Zwraca liczbę odbić. Bez alokacji.
   */
  krok(zlomy, kadluby, tZ) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const L = this.licz;
    let odbicia = 0;
    // koła ciał w świecie (pudło komórek ciała w układzie okrętu → środek i promień w pozie) — szybkie odrzucenie
    for (let h = 0; h < kadluby.length; h++) this._kola(kadluby[h]);
    for (let z = 0; z < zlomy.length; z++) {
      const zl = zlomy[z];
      if (!zl) continue;
      const b = zl.b;
      for (let i = 0; i < zl.M; i++) {
        if (!b.zywa[i]) continue;
        L.bryly++;
        zl.pozycjaBryly(i, tZ, _P);
        const m = Math.min(ZAPAS_MAX, ZAPAS * b.r[i]);
        // (wysokość poza zakresem geometrii kadłuba — mapa zMin … zMax modelu — odrzuca `kadlubPod` bez testu ciał)
        for (let h = 0; h < kadluby.length; h++) {
          if (this._sprawdz(zl, i, kadluby[h], m, tZ)) { odbicia++; break; }
        }
      }
    }
    L.odbicia += odbicia;
    L.kroki++;
    const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    L.ms = ms; L.msSuma += ms;
    // najdłuższy krok: numer i liczba odbić w nim (diagnostyka pojedynczych skoków — JIT pierwszego odbicia, GC)
    if (ms > L.msMax) { L.msMax = ms; L.krokMax = L.kroki; L.odbiciaWMax = odbicia; }
    return odbicia;
  }

  /** Koła ciał kadłuba h (`przygotujKadlub`). */
  _kola(h) { przygotujKadlub(h); }

  /** Bryła i (środek w `_P`) przeciw kadłubowi h: w kadłubie i zbliża się — odbicie. */
  _sprawdz(zl, i, h, m, tZ) {
    _P[3] = m;
    const r = kadlubPod(h, _P, this._n, this.licz);
    return r ? this._odbij(zl, i, r, this._n, tZ) : false;
  }

  /** Odbicie bryły i od ciała o pozie r (prędkość ciała r.vx, r.vy, obrót r.w wokół (r.x, r.y)) — przepisanie wiersza. */
  _odbij(zl, i, r, n, tb) {
    const b = zl.b;
    const tt = Math.max(0, tb - b.t0[i]);
    // prędkość kawałka w tb: v + v0 · e^(−k (tt + τ)) (pochodna drogi odrzutu)
    const e0 = b.k0[i] > 0 ? Math.exp(-b.k0[i] * (tt + ODRZUT_TAU)) : 0;
    const vx = b.vx[i] + b.v0x[i] * e0, vy = b.vy[i] + b.v0y[i] * e0, vz = b.vz[i] + b.v0z[i] * e0;
    // prędkość kadłuba w punkcie (świat): v + ω × r
    const rx = _P[0] - (Number(r.x) || 0), ry = _P[1] - (Number(r.y) || 0), w = Number(r.w) || 0;
    const hx = (Number(r.vx) || 0) - w * ry, hy = (Number(r.vy) || 0) + w * rx;
    const ux = vx - hx, uy = vy - hy, uz = vz;
    const vn = ux * n[0] + uy * n[1] + uz * n[2];
    if (!(vn < 0)) return false;                      // już wychodzi — bez zmian
    const tx = ux - vn * n[0], ty = uy - vn * n[1], tz = uz - vn * n[2];
    const ft = 1 - TARCIE;
    const nvx = hx + tx * ft - SPREZYSTOSC * vn * n[0], nvy = hy + ty * ft - SPREZYSTOSC * vn * n[1], nvz = tz * ft - SPREZYSTOSC * vn * n[2];
    // położenie i orientacja w tb (przed przepisaniem)
    const W0 = _P[0], W1 = _P[1], W2 = _P[2];
    orientacjaBryly(b, i, tb, _Q);
    const o = osKat(_Q, this._o);
    // środek w pozie oderwania (punkt obrotu wierzchołków) — bez ruchu: piv = poza (px, py) + (ptx, pty), pz · kz
    const kz = Math.sqrt(b.pc[i] * b.pc[i] + b.ps[i] * b.ps[i]) || 1;
    const pvx = b.pc[i] * b.px[i] - b.ps[i] * b.py[i] + b.ptx[i], pvy = b.ps[i] * b.px[i] + b.pc[i] * b.py[i] + b.pty[i], pvz = b.pz[i] * kz;
    // obrót: część zostaje + kopnięcie wokół n × v_styczna (∝ |vn| / R)
    const Rb = Math.max(b.r[i], 8);
    let kx = n[1] * tz - n[2] * ty, ky = n[2] * tx - n[0] * tz, kzz = n[0] * ty - n[1] * tx;
    const kl = Math.sqrt(kx * kx + ky * ky + kzz * kzz);
    const kick = Math.min(KOPNIECIE_MAX, (-vn * (1 + SPREZYSTOSC)) / Rb * 0.5);
    if (kl > 1e-6) { kx = (kx / kl) * kick; ky = (ky / kl) * kick; kzz = (kzz / kl) * kick; } else { kx = 0; ky = 0; kzz = 0; }
    b.wx[i] = b.wx[i] * OBROT_ZOSTAJE + kx; b.wy[i] = b.wy[i] * OBROT_ZOSTAJE + ky; b.wz[i] = b.wz[i] * OBROT_ZOSTAJE + kzz;
    b.ox[i] = o[0]; b.oy[i] = o[1]; b.oz[i] = o[2];
    b.vx[i] = nvx; b.vy[i] = nvy; b.vz[i] = nvz;
    b.k0[i] = K_STALE;
    b.v0x[i] = (W0 - pvx) * K_STALE; b.v0y[i] = (W1 - pvy) * K_STALE; b.v0z[i] = (W2 - pvz) * K_STALE;
    b.t0[i] = tb;
    // korekta drogi: (1 − e^(−k τ)) / k ≠ 1 / k dokładnie — v0 tak, by droga w tb dała dawne położenie
    const g = (1 - Math.exp(-K_STALE * ODRZUT_TAU)) / K_STALE;
    b.v0x[i] = (W0 - pvx) / g; b.v0y[i] = (W1 - pvy) / g; b.v0z[i] = (W2 - pvz) / g;
    zl.wersjaBryl = (zl.wersjaBryl | 0) + 1;
    if (!(zl._bZm0 <= i)) zl._bZm0 = i;
    if (!(zl._bZm1 >= i)) zl._bZm1 = i;
    return true;
  }
}
