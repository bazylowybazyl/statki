// PALMA NOVA, GRANICA Z DAWNYM MIASTEM (czyste). Raster w rozwinięciu tarasu (x, t): gdzie grunt albo woda Palma Nova leży nad dawną
// płytą, tam dawne miasto znika. Osiedla (okrągłe forum z pierścieniami ulic) i pałace przy bulwarze nie są cięte: przecięte zostaje całe
// albo całe znika.
// Brzeg nie jest linią: zatoki ogrodów (`zatokaOgrodow`) wchodzą między dawne domy na 30–430 m, a przed pałacem grunt zostawia tylko jego własny obrys.
// Budynek, ulica i drzewo pytają (przez `wyciecia21.js`) z promieniem swojego obrysu, więc przecięty budynek znika w całości.
import { przekrojMiasta21, zgiecie21, PLAN_TN } from '../ringStocznia/dzielnice21.js';

export const OCZKO = 24;
// Raster zaczyna się na linii tarasu: przed nią rządzą przęsła i pasaż (`wyciecia21.js`).
const X_OD = -5400, X_DO = 42600, T_OD = 0, ZAPAS_ZAPADU = -60, ZAPAS_LEJA = 30;
/** Osiedle zostaje, gdy granica zabiera mu najwyżej taką część, a grunt miasta leży tam najwyżej tyle metrów nad płytą. */
const ZOSTAJE = Object.freeze([[.15, 90], [.5, 40]]);

/** Zatoki ogrodów na obu bokach miasta: jak daleko [m] zieleń wchodzi w dawne ulice w miejscu `t` od kanału. `bok` −1 — początek miasta, 1 — koniec. */
export function zatokaOgrodow(t, bok) {
  const f = bok < 0 ? 0 : 2.4, n = .5 + .27 * Math.sin(t / 393 + f) + .16 * Math.sin(t / 171 + 2.1 * f + 1) + .07 * Math.sin(t / 77 + f * 3), k = Math.min(1, Math.max(0, (n - .24) / .62)), wejscie = Math.min(1, Math.max(0, (t - 180) / 700)), koniec = Math.min(1, Math.max(0, (8650 - t) / 900));
  return (30 + 370 * k * k * (3 - 2 * k) + 26 * Math.sin(t / 41 + f)) * wejscie * koniec;
}
const BOK_OD = 1500, BOK_DO = 35500;

/** Zaokrągla brzeg na bokach miasta: średnia z kwadratu 9 × 9 oczek, dwa razy, i próg w połowie. Klinów i rogów nie zostaje. */
function wygladz(maska, nx, ny) {
  const jDo = Math.min(ny, Math.ceil(8700 / OCZKO)), r = 4;
  for (const [a, b] of [[0, Math.round((BOK_OD - X_OD) / OCZKO)], [Math.round((BOK_DO - X_OD) / OCZKO), nx]]) {
    const w = b - a, T = new Float32Array(w * jDo), S = new Float32Array(w * jDo); for (let j = 0; j < jDo; j++) for (let i = 0; i < w; i++) T[j * w + i] = maska[j * nx + a + i];
    for (let k = 0; k < 2; k++) {
      for (let j = 0; j < jDo; j++) for (let i = 0; i < w; i++) { let s = 0; for (let q = -r; q <= r; q++) s += T[j * w + Math.min(w - 1, Math.max(0, i + q))]; S[j * w + i] = s / (2 * r + 1); }
      for (let j = 0; j < jDo; j++) for (let i = 0; i < w; i++) { let s = 0; for (let q = -r; q <= r; q++) s += S[Math.min(jDo - 1, Math.max(0, j + q)) * w + i]; T[j * w + i] = s / (2 * r + 1); }
    }
    for (let j = 0; j < jDo; j++) for (let i = 0; i < w; i++) maska[j * nx + a + i] = T[j * w + i] > .5 ? 1 : 0;
  }
}

/** Obrys trzech modeli pałaców („Arkadia”) przy ziemi: na każde 100 m długości od −900 do 900 najniższe i najwyższe y modelu [m], oś y ku kanałowi. */
const PALACE = Object.freeze([
  [-302, 56, -328, 194, -290, 228, -261, 326, -238, 366, -202, 356, -188, 360, -169, 370, -164, 376, -164, 378, -170, 369, -191, 358, -208, 371, -254, 363, -283, 325, -325, 197, -379, 155, -361, 0],
  [3, 375, -135, 386, -182, 312, -265, 263, -299, 175, -328, 139, -365, 111, -374, 114, -377, 138, -369, 145, -359, 105, -348, 125, -319, 147, -301, 191, -279, 235, -219, 275, -179, 339, -42, 329],
  [109, 308, -33, 320, -101, 271, -209, 236, -249, 185, -280, 169, -315, 159, -320, 203, -317, 230, -307, 252, -269, 214, -243, 250, -176, 273, -137, 297, -95, 346, 0, 372, 51, 398, 173, 368]
]), PODJAZD = 16;
/** Metry od obrysu pałacu (przybliżone, ujemne w środku); `dx` wzdłuż ringu, `dt` ku planecie od jego środka. */
export function odPalacu(typ, kat, dx, dt) {
  const P = PALACE[typ] ?? PALACE[0], c = Math.cos(kat), s = Math.sin(kat), x = dx * c - dt * s, y = -(dt * c + dx * s), u = Math.min(16.999, Math.max(0, (x + 850) / 100)), i = u | 0, f = u - i, lo = P[i * 2] * (1 - f) + P[i * 2 + 2] * f, hi = P[i * 2 + 1] * (1 - f) + P[i * 2 + 3] * f;
  return Math.max(lo - y, y - hi, Math.abs(x) - 852);
}

/** Odległość każdego oczka od najbliższego zajętego [oczka] (Felzenszwalb: dokładna, dwa przebiegi po osiach). */
function odlegloscOdMaski(maska, nx, ny) {
  const D = 1e9, w = new Float32Array(nx * ny), n = Math.max(nx, ny), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < w.length; i++) w[i] = maska[i] ? 0 : D;
  const przebieg = (od, krok, ile) => {
    for (let q = 0; q < ile; q++) f[q] = w[od + q * krok];
    let k = 0; v[0] = 0; z[0] = -D * D; z[1] = D * D;
    for (let q = 1; q < ile; q++) {
      let s;
      do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k >= 0);
      v[++k] = q; z[k] = s; z[k + 1] = D * D;
    }
    k = 0;
    for (let q = 0; q < ile; q++) { while (z[k + 1] < q) k++; const d = q - v[k]; w[od + q * krok] = d * d + f[v[k]]; }
  };
  for (let i = 0; i < nx; i++) przebieg(i, nx, ny);
  for (let j = 0; j < ny; j++) przebieg(j * nx, 1, nx);
  for (let i = 0; i < w.length; i++) w[i] = Math.sqrt(w[i]);
  return w;
}

/** `U` — układ z `utworzUkladB`, `u` — `rozwiniecie21(orbita)`, `osiedla` — `osiedla.json`. */
export function utworzGranice({ U, u, osiedla }) {
  const nx = Math.round((X_DO - X_OD) / OCZKO) + 1, ny = Math.round((PLAN_TN.W - T_OD) / OCZKO) + 1, maska = new Uint8Array(nx * ny), nad = new Float32Array(nx * ny), p = { y: 0, z: 0, c: 1, s: 0 };
  const W = U.woda;
  const L = U.dane.lej, M = U.mapy, Z = U.dane.zapadlisko, rL = L.r + ZAPAS_LEJA;
  for (let i = 0; i < nx; i++) {
    const x = X_OD + i * OCZKO, f = zgiecie21(u, U.s0 + x), lej = Math.abs(x - L.s[0]) < rL, dol = Math.abs(x - Z.x) < Z.a - ZAPAS_ZAPADU, mi = Math.round((x - M.x0) / M.krok), wRastrze = mi >= 0 && mi < M.nx;
    for (let j = 0; j < ny; j++) {
      const t = T_OD + j * OCZKO, k = j * nx + i;
      let g = t, h = 0;
      if (t > PLAN_TN.zalom && f > 0) { przekrojMiasta21(p, f, t); g = PLAN_TN.brzeg - p.y; h = p.z - PLAN_TN.poziom; }
      const mj = Math.round((g - M.g0) / M.krok), m = wRastrze && mj >= 0 && mj < M.ny ? mj * M.nx + mi : -1;
      nad[k] = m < 0 ? -1e4 : M.grunt[m] * .1 - h;
      maska[k] = (m >= 0 && nad[k] > 1 && M.woda[m] & 16) || (dol && g < Z.g + Z.b - ZAPAS_ZAPADU && W.zapad(x, g) > ZAPAS_ZAPADU) || (lej && (x - L.s[0]) ** 2 + (g - L.s[1]) ** 2 < rL * rL) ? 1 : 0;
    }
  }
  // odległość od samego gruntu projektu, jeszcze bez zatok: z niej rosną zatoki i od niej zaczynają się aleje
  const rdzen = odlegloscOdMaski(maska, nx, ny), rdzenWGlab = odlegloscOdMaski(maska.map((v) => 1 - v), nx, ny);
  for (let i = 0; i < rdzen.length; i++) if (maska[i]) rdzen[i] = 1 - rdzenWGlab[i];
  for (let i = 0; i < nx; i++) {
    const x = X_OD + i * OCZKO; if (x > BOK_OD && x < BOK_DO) continue;
    for (let j = 0; j * OCZKO + T_OD < 8700 && j < ny; j++) { const k = j * nx + i; if (!maska[k] && rdzen[k] * OCZKO < zatokaOgrodow(T_OD + j * OCZKO, x < 0 ? -1 : 1)) { maska[k] = 1; nad[k] = Math.max(nad[k], 27); } }
  }
  wygladz(maska, nx, ny);
  const zmiany = [], palace = [];
  for (const o of osiedlaWZasiegu(U, u, osiedla)) {
    let razem = 0, zajete = 0, wysoko = -1e9; const lista = []; if (o.prostokat) palace.push(o);
    const i0 = Math.max(0, Math.floor((o.x - o.a - X_OD) / OCZKO)), i1 = Math.min(nx - 1, Math.ceil((o.x + o.a - X_OD) / OCZKO)), j0 = Math.max(0, Math.floor((o.t - o.b - T_OD) / OCZKO)), j1 = Math.min(ny - 1, Math.ceil((o.t + o.b - T_OD) / OCZKO));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const a = (X_OD + i * OCZKO - o.x) / o.a, b = (T_OD + j * OCZKO - o.t) / o.b;
      if (o.prostokat ? odPalacu(o.typ, o.obrot, a * o.a, b * o.b) > PODJAZD : a * a + b * b > 1) continue;
      const k = j * nx + i; lista.push(k); razem++;
      if (maska[k]) { zajete++; wysoko = Math.max(wysoko, nad[k]); }
    }
    if (!zajete || zajete === razem) continue;
    const zostaje = ZOSTAJE.some(([czesc, prog]) => zajete < razem * czesc && wysoko < prog); o.zostaje = zostaje;
    for (const k of lista) maska[k] = zostaje ? 0 : 1;
    zmiany.push({ x: Math.round(o.x), t: Math.round(o.t), a: Math.round(o.a), b: Math.round(o.b), udzial: +(zajete / razem).toFixed(2), nad: Math.round(wysoko), zostaje, ...(o.prostokat && { palac: true, typ: o.typ, obrot: o.obrot }) });
  }
  // Ze znakiem: dodatnie na zewnątrz, ujemne w środku. Ujemny promień pyta wtedy, czy cała komórka planu leży w głębi.
  const od = odlegloscOdMaski(maska, nx, ny), wGlab = odlegloscOdMaski(maska.map((v) => 1 - v), nx, ny);
  for (let i = 0; i < od.length; i++) if (maska[i]) od[i] = 1 - wGlab[i];

  /** Metry od obszaru, z którego dawne miasto znika; ujemne w środku. */
  const odleglosc = (x, t) => czytaj(od, x, t), odlegloscRdzenia = (x, t) => czytaj(rdzen, x, t);
  function czytaj(od, x, t) {
    const a = (x - X_OD) / OCZKO, b = (t - T_OD) / OCZKO;
    if (a < 0 || a > nx - 1 || b > ny - 1) return 1e6;
    const v = b < 0 ? 0 : b, i = Math.min(a | 0, nx - 2), j = Math.min(v | 0, ny - 2), c = a - i, d = v - j, k = j * nx + i;
    return ((od[k] * (1 - c) + od[k + 1] * c) * (1 - d) + (od[k + nx] * (1 - c) + od[k + nx + 1] * c) * d) * OCZKO;
  }
  /** Czy rzecz o promieniu `r` ze środkiem w (x, t) znika. Pół oczka zapasu: raster jest punktowy. */
  const usuwa = (x, t, r) => odleglosc(x, t) < r + OCZKO / 2;
  /** To samo dla pałacu (1800 × 960 m wzdłuż ringu): okrąg o jego połowie długości zabierałby go daleko od granicy. O przeciętym rozstrzygnęło już `ZOSTAJE`. */
  const usuwaPalac = (x, t) => { const p = palace.find((q) => Math.abs(q.x - x) < 60 && Math.abs(q.t - t) < 60); if (p?.zostaje) return false; for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) if (odleglosc(x + i * 440, t + j * 460) < OCZKO / 2) return true; return false; };
  /** Czy miejsce planu Palma Nova leży w jej granicach (na płaskiej części tarasu t = g; na ścianie grunt przecina płytę). */
  const nalezy = (x, g) => { const i = Math.round((x - X_OD) / OCZKO), j = Math.round((Math.max(g, 0) - T_OD) / OCZKO); return i >= 0 && i < nx && j < ny && (g > PLAN_TN.zalom ? W.wObszarze(x, g) : maska[j * nx + i] === 1); };
  return { usuwa, usuwaPalac, nalezy, odleglosc, odlegloscRdzenia, zmiany, maska, nx, ny, oczko: OCZKO, x0: X_OD, t0: T_OD };
}
/** Osiedla i pałace ze wszystkich powtórzeń planu, które sięgają zasięgu rastra. */
function osiedlaWZasiegu(U, u, dane) {
  const wy = [], k0 = Math.floor((U.s0 + X_OD) / u.okres) - 1, k1 = Math.ceil((U.s0 + X_DO) / u.okres) + 1;
  for (let k = k0; k <= k1; k++) for (const prostokat of [false, true]) for (const [s, t, a, b, typ = 0, obrot = 0] of (prostokat ? dane.palace : dane.osiedla) ?? []) { const x = k * u.okres + s * u.skala - U.s0; if (x + a > X_OD && x - a < X_DO) wy.push({ x, t, a, b, prostokat, typ, obrot }); }
  return wy;
}
