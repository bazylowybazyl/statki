// BRYŁY ZDERZEŃ KONSTRUKCJI (czyste, bez alokacji w kroku): odstęp punktu od dolnej ściany, pleców, żeber, przewodów, klamer, kolumn, rogów i bramy odnogi.
// Punkt w osiach ringu [m]: droga od R01, bok od osi kanału, z. Kształty z tych samych danych co obraz (`konstrukcja.js`), uproszczone do przekrojów.
// Arkada jest pełna: między jej żebrami jest niecałe 1,5 km, więc nie wpłynie tam żaden okręt.
import { BRZEG_GRODZI, WIERZCH_GRODZI, DOLNA_SCIANA, GRODZ_Z, otwartyTor, przerwaSciany, PASY, POLA_PLECOW, ARTERIE, KOLUMNA, LUK_NAD_KOLEJA, ODNOGA, PODPORY_Z, PRETY_BRAMY, ROGI, ROGI_PODPORY, bramaPrzesla, brzegScianyT, rytmKonstrukcji, wRytmie, zebroKolei } from './konstrukcja.js';
import { gesta, il, norm, styczne } from './konstrukcjaBufor.js';
import { GENERATOR } from './konstrukcjaGenerator.js';
import { FILAROW } from './konstrukcjaMaszyny.js';
import { petlaKlamry } from './konstrukcjaPetla.js';
import { rozporyKlamry } from './konstrukcjaSiatki.js';

/** Dalej niż tyle od konstrukcji pole oddaje tylko dolne oszacowanie odstępu [m]. */
export const DALEKO = 30000;
const KROK_W = 8;      // liczb na punkt wstęgi: z, bok, normalna (z, bok), oś w bok od środka, pół szerokości, od wewnątrz, na zewnątrz

/** Wstęga: łamana w płaszczyźnie (z, bok) z prostokątnym przekrojem. */
function wstega(P) { const t = new Float64Array(P.length * KROK_W); P.forEach((q, i) => t.set(q, i * KROK_W)); return t; }
const petla = () => { const G = petlaKlamry(), P = []; for (let i = 0; i < G.length; i += 6) P.push(G[i]); if (P[P.length - 1] !== G[G.length - 1]) P.push(G[G.length - 1]); return wstega(P.map((q) => [q.p[2] * 1e3, q.p[1] * 1e3, q.n[2], q.n[1], q.p[0] * 1e3, q.w * 500, 0, q.h * 1e3])); };
/** Róg po stronie `zn` osi `z0`: grubość odkłada się na zewnątrz szyny. */
function rog(os, z0, zn) { const g = gesta(os.map((q) => q.slice()), false, 6), C = g.map((q) => [0, q[1], z0 / 1e3 + zn * q[0]]), St = styczne(C), k = Math.floor(C.length * .6), znak = il([1, 0, 0], St[k])[2] * zn < 0 ? -1 : 1; return wstega(g.map((q, i) => { const n = norm(il([1, 0, 0], St[i])).map((v) => v * znak); return [C[i][2] * 1e3, q[1] * 1e3, n[2], n[1], 0, q[2] * 500, -160 * q[3], 960 * q[3]]; })); }
/** Pręty bramy jako łamane z promieniem: [z, bok, r] × punkty, końce części w `konce`. */
function prety() {
  const w = [], konce = [], kier = (f) => [-Math.cos(f), -Math.sin(f)], O = [ODNOGA.lad + ODNOGA.promien, ODNOGA.z], dod = (P) => { for (const q of P) w.push(q[1] * 1e3, q[0] * 1e3, q[2] * 1e3); konce.push(w.length / 3); };
  for (const [kat, [b, z], [nb, nz]] of PRETY_BRAMY) {
    const f = kat * Math.PI / 180, d = kier(f), P0 = [b - nb * .5, z - nz * .5], P1 = [b + nb * 3.4, z + nz * 3.4], P3 = [O[0] + d[0] * 8.3, O[1] + d[1] * 8.3], P2 = [P3[0] - d[0] * 3.4, P3[1] - d[1] * 3.4], n = 8, KR = 17 * Math.PI / 180;
    dod(Array.from({ length: n }, (_, i) => { const t = i / (n - 1), u = 1 - t; return [0, 1].map((k) => u ** 3 * P0[k] + 3 * t * u * u * P1[k] + 3 * t * t * u * P2[k] + t ** 3 * P3[k]).concat(.3 + .9 * (1 - t) ** 6); }));
    for (const zn of [-1, 1]) dod(Array.from({ length: 6 }, (_, i) => { const th = i / 5 * Math.PI / 2, g = kier(f + zn * KR / 2 * (1 - Math.cos(th))), R = 8.05 + (ODNOGA.promien - 1.02 - 8.05) * Math.sin(th); return [O[0] + g[0] * R, O[1] + g[1] * R, .24]; }));
  }
  return { p: Float64Array.from(w), konce: Int32Array.from(konce) };
}

/** `k` — { r } obręczy. `odstepT(Q)`: Q = Float64Array [droga, bok, z, wynik]. Dodatni w przestrzeni, ujemny w bryle. */
export function poleKonstrukcji(k) {
  const R = rytmKonstrukcji(k.r), K = R.krok, OS = ODNOGA.tor * 1000, pol = K / 2000, PETLA = petla(), ROG = [rog(ROGI, ODNOGA.tor * 1e3, 1), rog(ROGI, ODNOGA.tor * 1e3, -1)], LUK = [rog(LUK_NAD_KOLEJA, ODNOGA.tor * 1e3, 1), rog(LUK_NAD_KOLEJA, ODNOGA.tor * 1e3, -1)], PODP = [rog(ROGI_PODPORY, 0, 1), rog(ROGI_PODPORY, 0, -1)], PR = prety(), ROZ = Float64Array.from(rozporyKlamry().flatMap((q) => [q.p[2] * 1e3, q.p[1] * 1e3, q.p[0] * 1e3, q.gl * 1250])), POLA = POLA_PLECOW.map((q) => [...q].map((c) => '.bcd'.indexOf(c))), W = new Float64Array(5), S = Float64Array.of(4, -140.5, 5.15, -144.4, 4.95, -147.4, 4, -150, 2.6, -151.6, .75, -152.6, 0, -152.6, 0, -152.6, 0, -149.8, 0, -149, -7.35, -147.9, -6.35, -144.6), v = new Float64Array(6);
  // v: [x od żebra, bok, z, najmniejszy odstęp, w poprzek wstęgi, wzdłuż jej płaszczyzny].
  // AGENT: liczby między funkcjami idą tablicą `v`, a minimum pisze się w miejscu: V8 pakuje ułamki w argumentach funkcji, których nie włączył do wołającego.
  /** Wstęga `t` o osi poprzecznej `x`; `lustro` — druga po przeciwnej stronie środka (pasy klamry). Punkt: v[4] w poprzek, v[1] bok, v[5] z. */
  function doWstegi(t) {
    const b = v[1], z = v[5], n = t.length / KROK_W; let naj = Infinity, j = 0; for (let i = 0; i < n; i++) { const o = i * KROK_W, dz = z - t[o], db = b - t[o + 1], d = dz * dz + db * db; if (d < naj) { naj = d; j = i; } }
    const zapas = Math.sqrt(naj) - 9000; if (zapas > v[3]) return; let wyn = Infinity;
    for (let c = Math.max(0, j - 1); c <= Math.min(n - 2, j); c++) {
      const o = c * KROK_W, q = o + KROK_W, ez = t[q] - t[o], eb = t[q + 1] - t[o + 1], L2 = ez * ez + eb * eb || 1; let f = ((z - t[o]) * ez + (b - t[o + 1]) * eb) / L2; const za = f < 0 ? -f : f > 1 ? f - 1 : 0; f = f < 0 ? 0 : f > 1 ? 1 : f;
      const g = 1 - f, dz = z - (t[o] * g + t[q] * f), db = b - (t[o + 1] * g + t[q + 1] * f), h = dz * (t[o + 2] * g + t[q + 2] * f) + db * (t[o + 3] * g + t[q + 3] * f), od = t[o + 6] * g + t[q + 6] * f, po = t[o + 7] * g + t[q + 7] * f, x = v[4] < 0 ? -v[4] : v[4], os = t[o + 4] * g + t[q + 4] * f, a = Math.abs(x - os) - (t[o + 5] * g + t[q + 5] * f), p = Math.max(od - h, h - po), w = za * Math.sqrt(L2);
      const A = a > 0 ? a : 0, B = p > 0 ? p : 0, d = A || B || w ? Math.sqrt(A * A + B * B + w * w) : Math.max(a, p); if (d < wyn) wyn = d;
    }
    { const d_ = wyn; if (d_ < v[3]) v[3] = d_; }
  }
  /** Dolna ściana: wielokąt w (bok, z), który faluje wzdłuż ringu. */
  function doSciany(brama) {
    const x = v[0] / 1000, b = v[1] / 1000, z = v[2] / 1000; W[0] = x <= pol ? x : x - 2 * pol; W[1] = pol; W[2] = brama ? 1 : 0; brzegScianyT(W); const e = W[3], c = W[4], n = 24;
    // zmienna część wielokąta: krawędzie arkady i grzbiet; reszta wpisana na stałe w `S`
    S[12] = e - .2; S[14] = (e + c) / 2; S[16] = c; S[18] = c + .2;
    let d = Infinity, znak = 1; for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const ex = S[j] - S[i], ey = S[j + 1] - S[i + 1], wx = b - S[i], wy = z - S[i + 1], f = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey))), qx = wx - ex * f, qy = wy - ey * f; d = Math.min(d, qx * qx + qy * qy); const c1 = z >= S[i + 1], c2 = z < S[j + 1], c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) znak = -znak; }
    { const d_ = znak * Math.sqrt(d) * 1000; if (d_ < v[3]) v[3] = d_; }
  }
  /** Płaska grodź tam, gdzie ściany nie ma. Pod basenami doków jest niska, więc okręt może nad nią wpłynąć między pirsy. */
  function doGrodzi(wysoka) { const g = wysoka ? WIERZCH_GRODZI.przyKolumnie : WIERZCH_GRODZI.podDokami, db = Math.abs(v[1] - (4000 + g) / 2) - (4000 - g) / 2, dz = GRODZ_Z - v[2], A = db > 0 ? db : 0, B = dz > 0 ? dz : 0, d_ = A || B ? Math.sqrt(A * A + B * B) : Math.max(db, dz); if (d_ < v[3]) v[3] = d_; }
  /** Plecy z zatoką pod portem, polami, żebrami i przewodami. `i` — numer przęsła, `zebro` — czy na najbliższej osi stoi żebro. */
  function doPlecow(i, zebro) {
    const x = v[0] > K / 2 ? v[0] - K : v[0], b = v[1], z = v[2]; if (zebro && z < -141500 && z > -149500 && b > 3000) { const a = Math.abs(x); { const d_ = (b - 4950 - (a < 610 ? 1450 : Math.max(0, 1450 - (a - 610) * 1.8))) * (a < 610 ? 1 : .5); if (d_ < v[3]) v[3] = d_; } }
    if (z < -141500 || z > -4300 || b < -2000) return; let h = 4420, stok = 1; const otwarte = otwartyTor(i); if (otwarte && z > -9600) { const db = b - 4500, dz = z + 7150, A = db > 0 ? db : 0, B_ = dz > 0 ? dz : 0, d_ = A || B_ ? Math.sqrt(A * A + B_ * B_) : Math.max(db, dz); if (d_ < v[3]) v[3] = d_; return; } if (z > -21000 && !otwarte) { const f = Math.min(1, (z + 21000) / 15900), c = Math.sqrt(1 - f * f); h = 4000 + 6300 * (1 - c); stok = Math.max(.35, c); }
    for (let p = 0; p < PASY.length; p++) {
      const od = PASY[p][1] * 1000, do_ = PASY[p][0] * 1000; if (z < od || z > do_) continue; const m = v[0] - K / 2, sr = (od + do_) / 2, pas = (do_ - od) / 2, typ = POLA[p][wRytmie(i)], ax = m < 0 ? -m : m;
      if (typ === 1 && ax < 11000) h = 5750; else if (typ === 2 && ax < 12000) { const q = Math.min(1, ax / 10100); h = 4530 + 1750 * (1 - q * q * Math.sqrt(q)); stok = .9; }
      else if (typ === 3) { const q = (z - sr) / (5600 * pas / 9750), e = Math.sqrt(m * m / 84640000 + q * q); if (e < .955) { h = 1800; { const d_ = (.955 - e) * 5600 + Math.max(0, b - 4800); if (d_ < v[3]) v[3] = d_; } } else if (e < 1.15) h = 5250; }
    }
    { const d_ = (b - h) * stok; if (d_ < v[3]) v[3] = d_; }
    if (zebro) { const a = Math.abs(x), g = a < 610 ? 1700 : a < 850 ? 1700 - (a - 610) * 2.4 : a < 1370 ? 1120 - (a - 850) * 1.73 : Math.max(0, 220 - (a - 1370) * .46), cien = z > -20500 ? Math.max(.4, 1 - (z + 20500) / 15000) : 1; { const d_ = (b - Math.max(4000, z > -21000 ? h : 0) - g * cien) * (a < 610 ? 1 : .52) * stok; if (d_ < v[3]) v[3] = d_; } }
    for (let i = 0; i < ARTERIE.length; i++) { const dz = z - ARTERIE[i] * 1000; for (let j = -1; j < 2; j++) { const r = j ? 620 : 950, y = b - 4300 - r, q = dz - j * 2000; { const d_ = Math.sqrt(y * y + q * q) - r; if (d_ < v[3]) v[3] = d_; } } }
  }
  function doRozpor() { const x = v[4]; const a = x < 0 ? -x : x; for (let o = 0; o < ROZ.length; o += 4) { const dz = v[2] - ROZ[o], db = v[1] - ROZ[o + 1], dx = Math.max(0, a - ROZ[o + 2]); { const d_ = Math.sqrt(dz * dz + db * db + dx * dx) - ROZ[o + 3]; if (d_ < v[3]) v[3] = d_; } } }
  /** Siodło pod szyną między rogami: v[4] wzdłuż szyny, v[5] od jej osi. */
  function doSiodla() { const a = Math.abs(v[4]) - 600, p = Math.abs(v[5]) - 2720, b = Math.abs(v[1] - 15350) - 750, A = a > 0 ? a : 0, P = p > 0 ? p : 0, C = b > 0 ? b : 0; { const d_ = A || P || C ? Math.sqrt(A * A + P * P + C * C) : Math.max(a, p, b); if (d_ < v[3]) v[3] = d_; } }
  /** Generator tarczy: stos wystający z arkady i ramię do pasa klamry. v[4] — od jego osi, dodatnie od klamry. */
  function doGeneratora() {
    const x = v[4], b = v[1] - GENERATOR.b * 1000, z = v[2], dr = Math.sqrt(x * x + b * b) - 3150, dz = Math.abs(z + 151400) - 2500, A = dr > 0 ? dr : 0, B = dz > 0 ? dz : 0, d_ = A || B ? Math.sqrt(A * A + B * B) : Math.max(dr, dz); if (d_ < v[3]) v[3] = d_;
    const ex = -2950, eb = -250, ez = -1550, wx = x, wb = b, wz = z + 153600, f = Math.max(0, Math.min(1, (wx * ex + wb * eb + wz * ez) / (ex * ex + eb * eb + ez * ez))), px = wx - ex * f, pb = wb - eb * f, pz = wz - ez * f, r = Math.sqrt(px * px + pb * pb + pz * pz) - 900; if (r < v[3]) v[3] = r;
  }
  function doKolumny() { const x = v[4]; const dz = v[2] - KOLUMNA.z * 1000, dr = Math.sqrt(x * x + dz * dz) - 1180, sr = (KOLUMNA.korona + KOLUMNA.stopa) * 500, db = Math.abs(v[1] - sr) - (KOLUMNA.stopa - KOLUMNA.korona) * 500 - 850, A = dr > 0 ? dr : 0, B = db > 0 ? db : 0; { const d_ = A || B ? Math.sqrt(A * A + B * B) : Math.max(dr, db); if (d_ < v[3]) v[3] = d_; } }
  function doPretow() { const x = v[4]; const { p, konce } = PR, b = v[1], z = v[2]; let od = 0; for (let c = 0; c < konce.length; od = konce[c++]) for (let i = od; i < konce[c] - 1; i++) { const o = 3 * i, ez = p[o + 3] - p[o], eb = p[o + 4] - p[o + 1], wz = z - p[o], wb = b - p[o + 1], f = Math.max(0, Math.min(1, (wz * ez + wb * eb) / (ez * ez + eb * eb))), dz = wz - ez * f, db = wb - eb * f; { const d_ = Math.sqrt(dz * dz + db * db + x * x) - (p[o + 2] + (p[o + 5] - p[o + 2]) * f); if (d_ < v[3]) v[3] = d_; } } }

  function odstepT(Q) {
    const u = (Q[0] - R.s0) / K, i = Math.floor(u); v[0] = (u - i) * K; v[1] = Q[1]; v[2] = Q[2]; v[3] = DALEKO; const b = v[1], z = v[2];
    // klamry sięgają najdalej, więc poza ich pudłem nie ma nic
    const poza = Math.max(-54000 - b, b - 32000, z - 14000, -168000 - z); if (poza > 0) { Q[3] = Math.min(DALEKO, Math.max(poza, 1)); return; }
    const bez = !DOLNA_SCIANA || przerwaSciany(i), bezPrzed = !DOLNA_SCIANA || przerwaSciany(i - 1), bezZa = !DOLNA_SCIANA || przerwaSciany(i + 1);
    if (z < -138000 && b > -20000 && b < 14000) { if (bez) doGrodzi((!bezPrzed && v[0] < BRZEG_GRODZI.od) || (!bezZa && K - v[0] < BRZEG_GRODZI.do)); else doSciany(bramaPrzesla(i)); }
    if (!bez && z < -146000) { const k = wRytmie(i), GX = GENERATOR.filar * K / FILAROW; if (k === 0) { v[4] = v[0] - GX; doGeneratora(); } else if (k === 19) { v[4] = K - v[0] - GX; doGeneratora(); } }
    for (let j = 0; j < 2; j++) {
      const nr = i + j, x = v[0] - j * K, klamra = wRytmie(nr) === 0; if (j === 0) doPlecow(i, (v[0] > K / 2 ? wRytmie(i + 1) : wRytmie(i)) !== 0); v[4] = x; if (z < -146000 && !(j ? bez && bezZa : bez && bezPrzed)) doKolumny();
      if (klamra && Math.abs(x) < DALEKO) { v[4] = x; v[5] = z; doWstegi(PETLA); doRozpor(); }
      if (zebroKolei(nr) && b > 2000 && Math.abs(x) < 20000 && z > -115000 && z < -35000) { if (klamra) for (let s = -5400; s < 6000; s += 10800) { v[4] = x - s; v[5] = z - OS; doSiodla(); v[5] = z; doWstegi(ROG[0]); doWstegi(ROG[1]); doWstegi(LUK[0]); doWstegi(LUK[1]); } else { v[4] = x; v[5] = z - OS; doSiodla(); v[5] = z; doWstegi(ROG[0]); doWstegi(ROG[1]); } }
    }
    if (bramaPrzesla(i) && z < -90000) { const x = v[0] - K / 2; if (Math.abs(x) < 14000) { v[4] = x; if (z < -140000) doPretow(); if (b > 2000) for (let j = 0; j < PODPORY_Z.length; j++) { v[4] = z - PODPORY_Z[j] * 1000; v[5] = -x; doSiodla(); doWstegi(PODP[0]); doWstegi(PODP[1]); } } }
    Q[3] = v[3];
  }
  return { odstepT, rytm: R };
}
