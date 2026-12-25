// MIASTO B · ruch parku „Wielka Rafa” i gondoli Koła Fortuny. Czysty moduł: bez three i DOM, bez stanu — położenie jest funkcją czasu.
// Dane: assets/terra-nova/miasto-b/park-tory.json (scripts/blender/tor21/miasto-b/kolo/dane_ruchu.py), zgodne z park.py projektu.
//
//   const park = utworzPark(dane);  const wy = nowaPoza();
//   for (let i = 0; i < park.ile('sztorm_wagon'); i++) park.poza('sztorm_wagon', i, t, wy);
//
// wy: x, g, h — zero modelu w planie miasta; osie modelu w planie (x, g, h): x* = +X (kierunek jazdy), y* = +Y, z* = +Z; skala;
// widac = false, gdy ten egzemplarz jest teraz schowany (gondole: w domu zdawczym kabina mieszkalna ustępuje towarowej).
// Plan jest lewoskrętny: w osiach ringu (X lot, Y kosmos, Z góra) druga współrzędna KAŻDEGO wektora zmienia znak, a zestaw gry ma siatki już odbite
// w Y, więc kolumna osi Y modelu też zmienia znak (`naMacierz`).

const TAU = Math.PI * 2, G = 9.81;
const reszta = (a, b) => ((a % b) + b) % b;

export function nowaPoza() {
  return { x: 0, g: 0, h: 0, xx: 1, xg: 0, xh: 0, yx: 0, yg: 1, yh: 0, zx: 0, zg: 0, zh: 1, skala: 1, widac: true };
}

/** Macierz 4 × 4 kolumnami w osiach (X, −g, h) dla siatek zestawu odbitych w Y; (dx, dg, dh) odejmowane od położenia przed zapisem. */
export function naMacierz(wy, m, o = 0, dx = 0, dg = 0, dh = 0) {
  const s = wy.widac ? wy.skala : 0;
  m[o] = wy.xx * s; m[o + 1] = -wy.xg * s; m[o + 2] = wy.xh * s; m[o + 3] = 0;
  m[o + 4] = -wy.yx * s; m[o + 5] = wy.yg * s; m[o + 6] = -wy.yh * s; m[o + 7] = 0;
  m[o + 8] = wy.zx * s; m[o + 9] = -wy.zg * s; m[o + 10] = wy.zh * s; m[o + 11] = 0;
  m[o + 12] = wy.x - dx; m[o + 13] = -(wy.g - dg); m[o + 14] = wy.h - dh; m[o + 15] = 1;
  return m;
}

/**
 * Egzemplarz zestawu: miejsce, kwaternion i skala w tablicy D od `o` (układ `ustawEgzemplarze`: 0–2 miejsce, 4–7 kwaternion, 8–10 skala).
 * `ramka` = uklad.rama(wy.x, wy.g, wy.h): miejsce w ramie miasta i obrót `kat` osi X. Bez alokacji.
 */
export function naEgzemplarz(wy, ramka, D, o = 0) {
  const c = Math.cos(ramka.kat), s = Math.sin(ramka.kat);
  // kolumny obrotu: osie modelu odbite z planu do ramy (druga współrzędna, a dla osi Y cały wektor), potem obrót ramy
  const ax = wy.xx, ay = -wy.xg, az = wy.xh, bx = -wy.yx, by = wy.yg, bz = -wy.yh, cx = wy.zx, cy = -wy.zg, cz = wy.zh;
  const m00 = c * ax - s * ay, m10 = s * ax + c * ay, m01 = c * bx - s * by, m11 = s * bx + c * by, m02 = c * cx - s * cy, m12 = s * cx + c * cy;
  let x, y, z, w; const t = m00 + m11 + cz;
  if (t > 0) { const q = Math.sqrt(t + 1) * 2; w = q / 4; x = (bz - m12) / q; y = (m02 - az) / q; z = (m10 - m01) / q; }
  else if (m00 > m11 && m00 > cz) { const q = Math.sqrt(1 + m00 - m11 - cz) * 2; w = (bz - m12) / q; x = q / 4; y = (m01 + m10) / q; z = (m02 + az) / q; }
  else if (m11 > cz) { const q = Math.sqrt(1 + m11 - m00 - cz) * 2; w = (m02 - az) / q; x = (m01 + m10) / q; y = q / 4; z = (m12 + bz) / q; }
  else { const q = Math.sqrt(1 + cz - m00 - m11) * 2; w = (m10 - m01) / q; x = (m02 + az) / q; y = (m12 + bz) / q; z = q / 4; }
  const k = wy.widac ? wy.skala : 0;
  D[o] = ramka.x; D[o + 1] = ramka.y; D[o + 2] = ramka.z; D[o + 4] = x; D[o + 5] = y; D[o + 6] = z; D[o + 7] = w; D[o + 8] = k; D[o + 9] = k; D[o + 10] = k;
  return D;
}

/** Wysokość pierścienia „Liliowca”: 40 s w górę, 6 s ciszy, swobodny spadek, hamowanie, postój. */
export function wysokoscLiliowca(L, t) {
  const c = reszta(t + L.faza, L.okres);
  if (c < L.wjazd) { const q = c / L.wjazd; return L.dol + (L.start - L.dol) * q * q * q * (q * (q * 6 - 15) + 10); }
  const q = c - L.wjazd - L.cisza;
  if (q < 0) return L.start;
  const ts = Math.sqrt(2 * (L.start - L.hamulec) / G);
  if (q < ts) return L.start - 0.5 * G * q * q;
  const v = G * ts, a = v * v / (2 * (L.hamulec - L.dol)), z = ts + v / a - q;
  return z > 0 ? L.dol + 0.5 * a * z * z : L.dol;
}

/** Wychylenie „Kołyski” [rad]. */
export function katKolyski(K, t) { return K.wychyl * Math.sin(TAU * t / K.okres); }

function przygotujTor(D, zamkniety) {
  const p = Float64Array.from(D.p), u = Float64Array.from(D.u || []), n = p.length / 3;
  return { p, u, n, zamkniety, dl: D.dl, t: D.t ? Float64Array.from(D.t) : null, czas: D.czas };
}

/** Udział indeksu dla rosnącej tablicy: szukanie połówkowe, bez alokacji. */
function miejsceW(T, v) {
  let a = 0, b = T.length - 1;
  if (v <= T[0]) return 0;
  if (v >= T[b]) return b;
  while (b - a > 1) { const s = (a + b) >> 1; if (T[s] <= v) a = s; else b = s; }
  return a + (v - T[a]) / (T[b] - T[a]);
}

/** Położenie w próbkach dla `zToru` (liczba w argumencie byłaby w pętli klatki nowym obiektem). */
const J = new Float64Array(1);
/** Miejsce i osie na torze dla położenia `J[0]` w próbkach. Bez wektora góry (rynna) góra jest prostopadła do toru i najbliższa pionu. */
function zToru(T, wy) {
  const { p, u, n } = T, j = J[0]; let i = Math.floor(j), f = j - i, k, a, b;
  if (T.zamkniety) { i = reszta(i, n); k = (i + 1) % n; a = (i + n - 1) % n; b = (i + 2) % n; } else { if (i > n - 2) { i = n - 2; f = 1; } if (i < 0) { i = 0; f = 0; } k = i + 1; a = i > 0 ? i - 1 : i; b = i < n - 2 ? i + 2 : k; }
  i *= 3; k *= 3; a *= 3; b *= 3; const w = 1 - f;
  wy.x = p[i] * w + p[k] * f; wy.g = p[i + 1] * w + p[k + 1] * f; wy.h = p[i + 2] * w + p[k + 2] * f;
  let tx = (p[k] - p[a]) * w + (p[b] - p[i]) * f, tg = (p[k + 1] - p[a + 1]) * w + (p[b + 1] - p[i + 1]) * f, th = (p[k + 2] - p[a + 2]) * w + (p[b + 2] - p[i + 2]) * f;
  let l = 1 / Math.sqrt(tx * tx + tg * tg + th * th); tx *= l; tg *= l; th *= l;
  let ux = 0, ug = 0, uh = 1;
  if (u.length) { ux = u[i] * w + u[k] * f; ug = u[i + 1] * w + u[k + 1] * f; uh = u[i + 2] * w + u[k + 2] * f; }
  let yx = ug * th - uh * tg, yg = uh * tx - ux * th, yh = ux * tg - ug * tx; l = 1 / Math.sqrt(yx * yx + yg * yg + yh * yh); yx *= l; yg *= l; yh *= l;
  wy.xx = tx; wy.xg = tg; wy.xh = th; wy.yx = yx; wy.yg = yg; wy.yh = yh;
  wy.zx = tg * yh - th * yg; wy.zg = th * yx - tx * yh; wy.zh = tx * yg - tg * yx; wy.skala = 1; wy.widac = true;
  return wy;
}

function obrocony(wy, x, g, h, a, s = 1) {
  const c = Math.cos(a), q = Math.sin(a);
  wy.x = x; wy.g = g; wy.h = h; wy.xx = c; wy.xg = q; wy.xh = 0; wy.yx = -q; wy.yg = c; wy.yh = 0; wy.zx = 0; wy.zg = 0; wy.zh = 1; wy.skala = s; wy.widac = true;
  return wy;
}

export function utworzPark(dane) {
  const tory = { sztorm: przygotujTor(dane.sztorm, true), ryba: przygotujTor(dane.ryba, true), harpun: przygotujTor(dane.harpun, false), bystrze: przygotujTor(dane.bystrze, false) };
  const droga = Float64Array.from(dane.harpun.droga), S = dane.sklady, GO = dane.gondole, LI = dane.liliowiec, UK = dane.ukwial, KO = dane.kolyska, KD = [Math.cos(KO.kurs), Math.sin(KO.kurs)], VX = -Math.sin(GO.os), VG = Math.cos(GO.os), czasRynny = tory.bystrze.t[tory.bystrze.n - 1];

  // chwila i droga chodzą między funkcjami przez tę tablicę: liczba w argumencie byłaby w pętli klatki nowym obiektem
  const C = new Float64Array(2);
  /** Droga środka składu `i` na torze [m]. */
  function drogaSkladu(k, i, t) { C[0] = t; droga_(k, i); return C[1]; }
  function droga_(k, i) {
    const t = C[0];
    if (k === 'harpun') { const c = reszta(t + dane.harpun.faza, dane.harpun.czas) / dane.harpun.krok, j = Math.min(Math.floor(c), droga.length - 2); C[1] = droga[j] + (droga[j + 1] - droga[j]) * Math.min(1, c - j); return; }
    const T = tory[k], c = reszta(t + i * T.czas / S[k].ile, T.czas); const n = T.n;
    C[1] = (c >= T.t[n - 1] ? n - 1 + (c - T.t[n - 1]) / (T.czas - T.t[n - 1]) : miejsceW(T.t, c)) * T.dl / n;
  }

  function wagon(k, sklad, nr, wy) {
    droga_(k, sklad); const D = S[k], T = tory[k], s = C[1] + ((D.wag - 1) / 2 - nr) * (D.dl + D.przerwa) * D.k;
    J[0] = T.zamkniety ? reszta(s, T.dl) / T.dl * T.n : Math.max(0, Math.min(1, s / T.dl)) * (T.n - 1); return zToru(T, wy);
  }

  /** Gondola `nr` (0 … 31). Mieszkalna i towarowa jadą w tych samych miejscach; widać jedną z nich. */
  function gondola(nr, t, wy, towar = false) { C[0] = t; return gondola_(nr, wy, towar); }
  function gondola_(nr, wy, towar) {
    const t = C[0], f = GO.faza + TAU * (nr / GO.ile + reszta(t, GO.okres) / GO.okres), v = GO.promien * Math.cos(f);
    obrocony(wy, GO.x + v * VX, GO.g + v * VG, GO.h + GO.promien * Math.sin(f), GO.os + Math.PI / 2);
    wy.widac = (wy.h <= GO.zmiana) === towar; return wy;
  }

  const IDY = {
    sztorm_dziob: (i, wy) => wagon('sztorm', i, 0, wy), sztorm_wagon: (i, wy) => wagon('sztorm', Math.floor(i / (S.sztorm.wag - 1)), 1 + i % (S.sztorm.wag - 1), wy),
    ryba_dziob: (i, wy) => wagon('ryba', i, 0, wy), ryba_wagon: (i, wy) => wagon('ryba', Math.floor(i / (S.ryba.wag - 1)), 1 + i % (S.ryba.wag - 1), wy),
    harpun_dziob: (i, wy) => wagon('harpun', 0, 0, wy), harpun_wagon: (i, wy) => wagon('harpun', 0, 1 + i, wy),
    lodz_bystrza: (i, wy) => { J[0] = miejsceW(tory.bystrze.t, reszta(C[0] + i * czasRynny / S.lodz.ile, czasRynny)); return zToru(tory.bystrze, wy); },
    liliowiec_pierscien: (i, wy) => obrocony(wy, LI.x, LI.g, wysokoscLiliowca(LI, C[0]), 0),
    ukwial_korona: (i, wy) => obrocony(wy, UK.x, UK.g, UK.h, UK.omega * C[0]),
    talerz_muszle: (i, wy) => { const p = dane.perly[i]; return obrocony(wy, p.x, p.g, dane.plac, p.omega * C[0], p.skala); },
    kolyska_lupina: (i, wy) => { const a = katKolyski(KO, C[0]), c = Math.cos(a), s = Math.sin(a); obrocony(wy, KO.x, KO.g, KO.os, KO.kurs); wy.xx = KD[0] * c; wy.xg = KD[1] * c; wy.xh = s; wy.zx = -KD[0] * s; wy.zg = -KD[1] * s; wy.zh = c; return wy; },
    gondola: (i, wy) => gondola_(i, wy, false), gondola_towar: (i, wy) => gondola_(i, wy, true)
  };
  const ILE = { ...dane.idy, gondola: GO.ile, gondola_towar: GO.ile };
  return {
    idy: Object.keys(ILE), ma: id => id in ILE, ile: id => ILE[id] ?? 0,
    poza(id, nr, t, wy) { C[0] = t; return IDY[id](nr, wy); },
    /** Dla pętli klatki: `chwila(t)` raz, potem `pozaTeraz` dla każdej rzeczy. */
    chwila(t) { C[0] = t; }, pozaTeraz(id, nr, wy) { return IDY[id](nr, wy); },
    gondola, drogaSkladu
  };
}
