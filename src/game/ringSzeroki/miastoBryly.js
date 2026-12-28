// BRYŁY MIASTA WOJSKOWEGO (czyste): wielkie wieże, bramy, hale, sekcje okrętów, pirsy i sprzęt doków. Te same przepisy co w scenach Blendera, które przyjął użytkownik
// (`scripts/blender/miasto_wojskowe/budowle.py`, `pirsy.py`), liczone przy starcie gry. Osie modelu: x, y w poziomie, z w górę [m]. `g` — 0 pełna, 1 oszczędna.
import { Bufor, TW, krzywa, obroc, prostokat, soczewka } from './miastoBufor.js';
import { losy } from './miastoGeometria.js';

const { PI, cos, sin, sqrt, max, min, round, exp, abs, sign, floor } = Math, W = TW;
const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1)), petla = (p, h) => [...p, p[0]].map((q) => [q[0], q[1], h]);

/** Trzon wieży: obrys `f(h)` co `skok` metrów, elewacja z miejscem (u, v). `skorupa` [od, do] — część obrysu zakryta gładką porcelaną z jasnymi krawędziami. */
function trzon(B, f, h0, h1, { g = 0, dach = true, skok = 110, skorupa = null, off = 0, m = W.FASADA } = {}) {
  const n = max(1, round((h1 - h0) / skok / (g ? 2.2 : 1))), H = lin(h0, h1, n + 1), O = H.map(f); (B.bryly ??= []).push({ H, O });      // z tych samych obrysów liczą się zderzenia
  for (let i = 0; i < n; i++) B.sciana(O[i], O[i + 1], H[i], H[i + 1], m, off);
  if (dach) B.pokrywa(O[n], h1, W.BETON);
  if (skorupa) {
    const N = O[0].length, a = round(skorupa[0] * N), b = round(skorupa[1] * N), kol = (o, h) => { const w = []; let u = off; for (let i = a; i <= b; i++) { const p = o[(i - 1 + N) % N], q = o[i % N], r = o[(i + 1) % N]; let x = r[1] - p[1], y = p[0] - r[0]; const l = sqrt(x * x + y * y) || 1; x /= l; y /= l; if (i > a) u += sqrt((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2); w.push([q[0] + x * 10, q[1] + y * 10, h, u, x, y]); } return w; }, K = H.map((h, i) => kol(O[i], h));
    B.siec(K.map((w) => w.map((q) => q.slice(0, 3))), W.SKORUPA, { uv: (i, j) => [K[i][j][3], H[i]] });
    for (const [j, zn] of [[0, 1], [b - a, -1]]) { const P = K.map((w) => [w[j], [w[j][0] - w[j][4] * 11, w[j][1] - w[j][5] * 11, w[j][2]]]); B.siec(P.map((q) => q.map((v) => v.slice(0, 3))), W.BIEL, { odwroc: zn > 0, ostro: true }); B.rura(K.map((w) => w[j].slice(0, 3)), 3.4 + (h1 - h0) / 1500, W.ZLOTO, 5); }
  }
}
const zebro = (B, P, r0, r1, g, m = W.BIEL) => { const n = g ? 10 : 18, q = P.length > 2 ? krzywa(P, n) : P; B.rura(q, lin(r0, r1, q.length), m, g ? 5 : 8); };
const linia = (B, P, r, m = W.ZLOTO) => B.rura(P, r, m, 5);

/** Wieża w osiach własnych: rodzaj z `wiezeMiasta`, wysokość i promień [m]. */
export function wiezaMiasta(rodzaj, h, r, g = 0, ziarno = 1) {
  const B = new Bufor(), los = losy(ziarno * 7919 + 13), hc = 126, f_ = 4 + h / 700, np = g ? 9 : 16, D = { g, off: los() * 5000 };
  if (rodzaj === 'brama') return brama(B, h, g);
  for (let i = 0; i < 3; i++) { const R = r * (1.62 - .22 * i), q = prostokat(R, R, R * .55, g ? 4 : 8); trzon(B, () => q, i * 42, (i + 1) * 42, { g, dach: false, off: D.off }); B.pokrywa(q, (i + 1) * 42, i < 2 ? W.OGROD : W.POSADZKA); linia(B, petla(q, (i + 1) * 42 + 1), 2.2, W.CIEPLA); }
  if (rodzaj === 'soczewka') {
    const skret = .25 + .25 * los(), a0 = r * 1.18, b0 = r * .50, sk = (t) => 1 - .30 * t ** 1.8, ciecie = (t) => max(a0 * sk(t) * min(1, max(-1, (1.10 - t) / .30)), -a0 * .55);
    trzon(B, (hh) => { const t = (hh - hc) / (h - hc); return obroc(soczewka(a0 * sk(t), b0 * sk(t), np).map((p) => [min(p[0], ciecie(t)), p[1]]), skret * t); }, hc, h * .97, { ...D, skorupa: [.52, .98] });
    const T = lin(0, 1, g ? 9 : 18), L = T.map((t) => [...obroc([[-(a0 * sk(t) + 9), 0]], skret * t)[0], hc + (h * 1.05 - hc) * t]), P = T.map((t) => [...obroc([[ciecie(t) + 9, 0]], skret * t)[0], hc + (h - hc) * t * .97]);
    zebro(B, L, r * .060, r * .016, g); zebro(B, P, r * .050, r * .016, g); linia(B, L.map((q) => [q[0] * 1.06, q[1] * 1.06, q[2]]), f_); linia(B, P.map((q) => [q[0] * 1.06, q[1] * 1.06, q[2]]), f_ * .8);
  } else if (rodzaj === 'wiazka') {
    const n = 6, wys = Array.from({ length: n }, () => .52 + .42 * los()).sort((a, b) => b - a), kol = [0, 3, 1, 5, 2, 4].map((i) => wys[i]), naj = wys[n - 1];
    for (let i = 0; i <= n; i++) {
      const k = i * 2 * PI / n + .3, R = r * (i === n ? .40 : .36), H = i === n ? h : h * kol[i], x = i === n ? 0 : cos(k) * r * .74, y = i === n ? 0 : sin(k) * r * .74, kr = g ? 3 : 5, s0 = i / n * .55 + .08;
      trzon(B, (hh) => { const q = R * (1 - .16 * max(0, (hh - H * .82) / (H * .18)) ** 2); return prostokat(q, q, q, kr, x, y); }, hc, H - 60, { ...D, skorupa: [s0, s0 + .34], off: D.off + i * 777 }); const q = R * .70; trzon(B, () => prostokat(q, q, q, kr, x, y), H - 60, H, { g, off: D.off }); linia(B, petla(prostokat(R * .86, R * .86, R * .86, kr, x, y), H - 55), f_);
    }
    for (const t of [.30, .52, .70]) { if (t * h > h * naj * 1.25 && t > .6) continue; const q = prostokat(r * 1.16, r * 1.16, r * 1.16, g ? 5 : 9), a = hc + t * h * .9; B.pas(q, [[-r * .34, a - 6], [0, a], [0, a + 18], [-r * .34, a + 18]], [W.CIEPLA, W.BIEL, W.OGROD]); linia(B, petla(q.map((v) => [v[0] * 1.01, v[1] * 1.01]), a + 18), f_); }
  } else if (rodzaj === 'korona') {
    [1, .84, .70].forEach((wy, i) => {
      const k = i * 2 * PI / 3 + .5, H = h * wy, cx = cos(k) * r * .60, cy = sin(k) * r * .60, a0 = r * .60, b0 = r * .27, sk = (t) => 1 + .10 * sin(PI * min(t * 1.1, 1)) - .34 * t ** 2.4, tnij = (t) => a0 * min(1, max(-.45, (1.08 - t) / .22)) * sk(t), na = (p, t) => obroc(p, k + PI / 2, cx * (1 - .16 * t), cy * (1 - .16 * t));
      trzon(B, (hh) => { const t = (hh - hc) / (H - hc); return na(soczewka(a0 * sk(t), b0 * sk(t), np).map((p) => [min(p[0], tnij(t)), p[1]]), t); }, hc, H * .975, { ...D, skorupa: [.03, .47], off: D.off + 900 * i });
      for (const [zn, top] of [[-1, 1.045], [1, .97]]) { const P = lin(0, 1, g ? 10 : 20).map((t) => [...na([[zn < 0 ? -(sk(t) * a0 + 10) : min(sk(t) * a0, tnij(t)) + 10, 0]], t)[0], hc + (H * top - hc) * t]); zebro(B, P, r * .050, r * .014, g); linia(B, P.map((q) => { const dx = q[0] - cx, dy = q[1] - cy, l = sqrt(dx * dx + dy * dy) || 1; return [q[0] + dx / l * r * .05, q[1] + dy / l * r * .05, q[2]]; }), f_ * 1.15); }
    });
    for (const t of [.30, .56]) { const q = prostokat(r * 1.02, r * 1.02, r * 1.02, g ? 5 : 10), a = h * t; B.pas(q, [[-r * .30, a - 8], [0, a], [0, a + 24], [-r * .30, a + 24]], [W.CIEPLA, W.BIEL, W.OGROD]); linia(B, petla(q.map((v) => [v[0] * 1.01, v[1] * 1.01]), a + 24), f_ * 1.2); }
    zebro(B, [[0, 0, hc], [0, 0, h * .60]], r * .09, r * .07, g); linia(B, [[0, 0, h * .60], [0, 0, h * .74]], 10, W.TURKUS);
  } else if (rodzaj === 'petla') {
    const a = r * 1.05, b = r * .40, zd = h * .80, ha = h * .16, hb = h * .74, sl = a * .30, kr = g ? 2 : 4, szer = (hh) => a * sqrt(max(.10, 1 - max(0, (hh - zd) / (h * 1.03 - zd)) ** 2)), cale = (hh) => prostokat(szer(hh), b, b * .55, kr);
    trzon(B, cale, hc, ha, D); for (const zn of [-1, 1]) trzon(B, (hh) => prostokat((szer(hh) - sl) / 2, b, b * .45, kr, zn * (szer(hh) + sl) / 2), ha, hb, { ...D, dach: false }); trzon(B, cale, hb, h, { ...D, skok: 60 }); B.pokrywa(cale(hb), hb, W.BIEL_C, true);
    const L = [[a + 6, 0, hc], [a + 6, 0, zd * .5], ...lin(zd, h, 8).map((z) => [szer(z) + 6, 0, z])]; for (const zn of [1, -1]) linia(B, L.map((q) => [q[0] * zn, q[1], q[2]]), f_); linia(B, [[-szer(h), 0, h + 8], [szer(h), 0, h + 8]], f_); for (const y of [-b - 2, b + 2]) linia(B, krzywa([[-sl, y, ha], [-sl, y, hb - sl], [0, y, hb + sl * .1], [sl, y, hb - sl], [sl, y, ha]], g ? 12 : 24), f_ * .8, W.CIEPLA);
  } else {
    const n = 9, H = lin(hc, h, n + 1); for (let i = 0; i < n; i++) { const s = 1.42 * (1 - (i / n) ** 1.25 * .80), q = obroc(prostokat(r * s, r * s * .72, r * .30, g ? 3 : 6), .05 * i, r * .10 * i / n, 0); trzon(B, () => q, H[i], H[i + 1], { ...D, dach: false }); B.pokrywa(q, H[i + 1], W.OGROD); linia(B, petla(q, H[i + 1] + 2), f_ * .7, W.CIEPLA); }
  }
  return B;
}

/** Wymiary bramy nad aleją [m]: połowa szerokości z zewnątrz i w świetle, połowa grubości, spód przęsła. Z nich liczą się też zderzenia. */
export const BRAMA = Object.freeze({ zew: 2060, wewn: 1600, pol: 230, strop: 520, luk: 620, barki: 900 });
export const swiatloBramy = (h, hh) => { const hi = h - BRAMA.strop, R = BRAMA.luk; return BRAMA.wewn - R + R * sqrt(max(0, 1 - max(0, (hh - (hi - R)) / R) ** 2)); };
export const obrysBramy = (h, hh) => { const ho = h - BRAMA.barki; return BRAMA.zew - (hh < ho ? 0 : (1 - sqrt(max(0, 1 - ((hh - ho) / (h * 1.012 - ho)) ** 2))) * 900); };
function brama(B, h, g) {
  const b = BRAMA.pol, hi = h - BRAMA.strop, R = BRAMA.luk, x0 = (q) => swiatloBramy(h, q), x1 = (q) => obrysBramy(h, q), kr = g ? 2 : 4;
  for (const zn of [-1, 1]) trzon(B, (q) => prostokat((x1(q) - x0(q)) / 2 * (1 + .30 * exp(-q / 160)), b * (1 + .45 * exp(-q / 160)), 90, kr, zn * (x1(q) + x0(q)) / 2), 0, hi, { g, dach: false, skok: 80 }); trzon(B, (q) => prostokat(x1(q), b, 90, kr), hi, h, { g, skok: 60 });
  const H = [...lin(60, hi - R, 5), ...lin(0, PI / 2, g ? 6 : 11).slice(1).map((f) => hi - R + R * sin(f))];
  for (const y of [-b - 5, b + 5]) { const L = H.map((q) => [-x0(q), y, q]), P = [...L, ...L.slice().reverse().map((q) => [-q[0], q[1], q[2]])], Z = lin(60, h, g ? 10 : 20).map((q) => [-(x1(q) + 4), y, q]), G = [...Z, ...Z.slice().reverse().map((q) => [-q[0], q[1], q[2]])]; linia(B, P, 11); linia(B, G.map((q) => [q[0] * 1.012, q[1] * 1.10, q[2] + 26]), 7); B.rura(G.map((q) => [q[0] * .992, q[1], q[2] * .992]), 32, W.BIEL, 6); B.rura(P.map((q) => [q[0] * 1.012, q[1], q[2] + 14]), 24, W.BIEL, 6); }
  const S = H.map((q) => [-x0(q), q]), P = [...S, ...S.slice().reverse().map((q) => [-q[0], q[1]])]; B.siec([P.map((q) => [q[0], -b, q[1] - 2]), P.map((q) => [q[0], b, q[1] - 2])], W.BIEL_C); for (const y of [-b * .55, 0, b * .55]) linia(B, P.map((q) => [q[0] * .997, y, q[1] - 8]), 5, W.CIEPLA);
  return B;
}

// ── Bryły robocze: front −Y, środek rzutu w zerze ──
const hala = (g) => {
  const B = new Bufor(), a = 205, b = 92, h = 70, k = g ? 9 : 17, t = lin(0, PI, k), luk = (s, o = 0) => t.map((f) => [-cos(f) * (b * s + o), max(0, sin(f)) ** .72 * (h * s + o)]), n = g ? 5 : 9, X = lin(-a, a, n + 1), q = luk(1), sr = (k - 1) / 2;
  for (let i = 0; i < n; i++) B.siec([q.map((v) => [X[i + 1] - 5, v[0], v[1]]), q.map((v) => [X[i] + 5, v[0], v[1]])], (j) => i % 2 === 0 && (j === sr || j === sr - 1) ? W.CIEPLA : i % 3 !== 1 ? W.GRANAT : W.BLACHA);
  for (const x of X) { const o = luk(1, 6.5); B.siec([o.map((v) => [x + 6, v[0], v[1]]), o.map((v) => [x - 6, v[0], v[1]])], W.BIEL); }
  const c = luk(.985); for (const zn of [-1, 1]) { const o = B.ile; c.forEach((v) => B.wierz(zn * (a - 4), v[0], v[1], zn, 0, 0, W.GRAFIT)); for (let i = 1; i + 1 < k; i++) if (zn > 0) B.idx.push(o, o + i + 1, o + i); else B.idx.push(o, o + i, o + i + 1); B.pudlo(zn * a - 6, zn * a + 6, -44, 44, 0, 46, W.BIEL); B.pudlo(zn * a - 7.5, zn * a + 7.5, -38, 38, 0, 40, W.BRAMA); B.pudlo(-a, a, zn * b - 12, zn * b + 12, 0, 16, W.BIEL_C); if (!g) for (let i = 0; i < 16; i++) { const x = -a + 18 + i * 26; B.pudlo(x - 8, x + 8, zn * (b + 12) - 1.5, zn * (b + 12) + 1.5, 1, 10, W.BRAMA); } B.pudlo(-a, a, zn * (b + 13) - 1.2, zn * (b + 13) + 1.2, 12.5, 14, W.CIEPLA); }
  if (!g) for (let i = 0; i < 6; i++) { const x = -a + 40 + i * 66; B.pudlo(x - 9, x + 9, -10, 10, h * .99, h + 9, W.STAL); } return B;
};
const sekcja = (g) => {
  const B = new Bufor(), L = 170, sz = 74, wy = 62, zc = 82, k = g ? 16 : 40, t = lin(0, 2 * PI, k + 1), los = losy(3), prz = (x, o = 0) => t.map((f) => [sign(cos(f)) * abs(cos(f)) ** .62 * (sz * (1 - .16 * (x / L) ** 2) + o), sign(sin(f)) * abs(sin(f)) ** .78 * (wy + o) + zc]), n = g ? 8 : 28, X = lin(-L, L, n + 1), p = (x, q) => q.map((v) => [x, v[0], v[1]]);
  for (const x of g ? [] : X) B.siec([p(x + 1.8, prz(x)), p(x - 1.8, prz(x)), p(x - 1.8, prz(x, -7)), p(x + 1.8, prz(x, -7)), p(x + 1.8, prz(x))], W.MINIA, { ostro: true });
  for (let i = 0; i < n; i++) { const q0 = p(X[i], prz(X[i], 1.5)), q1 = p(X[i + 1], prz(X[i + 1], 1.5)), m = []; for (let j = 0; j < k; j += 2) m.push(los() < (sin(t[j + 1]) < .25 ? .92 : .5) ? (los() < .72 ? W.KREDA : W.BLACHA) : g ? W.MINIA : -1); B.siec([q1, q0], (j) => m[j >> 1]); }
  for (const x of lin(-L * .85, L * .85, g ? 3 : 7)) { B.pudlo(x - 5, x + 5, -58, 58, 0, 26, W.GRAFIT); for (const y of [-64, 64]) B.pudlo(x - 6, x + 6, y - 8, y + 8, 0, 60, W.ZOLTY); }
  for (const gx of [-88, 74]) { for (const y of [-128, 128]) for (const d of [-15, 15]) B.bel([gx + d, y, 0], [gx + d * .4, y * .98, 172], 8, W.BIEL); B.pudlo(gx - 11, gx + 11, -146, 146, 170, 188, W.BIEL, true); const w = -60 + 120 * los(); B.pudlo(gx - 15, gx + 15, w - 14, w + 14, 158, 170, W.ZOLTY, true); if (!g) for (const y of lin(-110, 110, 8)) B.pudlo(gx - 3, gx + 3, y - 2.5, y + 2.5, 167, 169.6, W.ROBOCZA, true); B.pudlo(gx - 3, gx + 3, -149, -143, 188, 195, W.CZERWONA); }
  B.pudlo(-216, 216, -146, 146, 0, 2, W.POSADZKA); return B;
};
const kopiec = (g) => {
  const B = new Bufor(), a = g ? 7 : 13, b = g ? 5 : 9, X = lin(-74, 74, a), Y = lin(-40, 56, b), P = Y.map((y) => X.map((x) => [x, y, 22 * min(1, max(0, 1.25 * (1 - max(abs(x) / 74, abs(y - 8) / 48) ** 3)))])); B.siec(P, W.OGROD); B.pudlo(-52, 52, -46, -39, 0, 21, W.BETON); B.pudlo(-13, 13, -47.4, -45, 0, 12, W.GRAFIT); B.pudlo(-13, 13, -47.8, -46, 12.4, 14, W.CIEPLA); for (const x of [-60, 60]) B.pudlo(x - 3, x + 3, -56, -36, 0, 12, W.BETON); return B;
};
const SKRZYNIE = [W.CEGLA, W.KREDA, W.MIOD, W.PETROL];
const kontenery = (g) => {
  const B = new Bufor(), los = losy(8); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const n = Math.floor(los() * 3); for (let k = 0; k < n; k++) { const x = -84 + i * 56, y = -48 + j * 36, z = k * 28.6, m = los() > .3 ? SKRZYNIE[Math.floor(los() * 4)] : W.KREDA; B.pudlo(x - 26, x + 26, y - 15.4, y + 15.4, z + 1.2, z + 27, m); if (!g) for (const u of [-26, 26]) B.pudlo(x + u - 1.6, x + u + 1.6, y - 16.4, y + 16.4, z, z + 28.2, W.STAL); } }
  for (const x of [-112, 112]) { for (const y of [-70, 70]) B.bel([x, y, 0], [x, y * .96, 74], 6, W.ZOLTY); B.pudlo(x - 5, x + 5, -74, 74, 0, 4, W.STAL); } for (const y of [-66, 66]) B.pudlo(-116, 116, y - 4, y + 4, 72, 80, W.ZOLTY, true); B.pudlo(-22, -10, -72, 72, 80, 87, W.BIEL); B.pudlo(-24, -8, -14, 8, 70, 80, W.BIEL, true); if (!g) for (const y of [-50, 0, 50]) B.pudlo(-19, -13, y - 3, y + 3, 77, 80, W.ROBOCZA, true); return B;
};
// ── Plac i aleja ──
export const KOPULA_R = 296, KOPULA_H = 168;
/** Szklana kopuła dworca z żebrami i osiem zejść pod białymi daszkami. Zero na posadzce placu. */
const dworzecGlowny = (g) => {
  const B = new Bufor(), n = g ? 28 : 64, m = g ? 7 : 12, T = lin(0, PI / 2, m + 1), K = lin(0, 2 * PI, n + 1), L = T.map((f) => f * 236), kolo = (r, z) => K.map((f) => [cos(f) * r, sin(f) * r, z]); B.siec(T.map((t) => K.map((f) => [cos(f) * cos(t) * KOPULA_R, sin(f) * cos(t) * KOPULA_R, sin(t) * KOPULA_H])), W.KOPULA, { uv: (i, j) => [K[j] * KOPULA_R, L[i]] });
  for (const a of lin(0, PI, 13).slice(0, 12)) B.rura(lin(-PI / 2, PI / 2, g ? 11 : 25).map((x) => [sin(x) * 299 * cos(a), sin(x) * 299 * sin(a), cos(x) * 171]), 4.2, W.BIEL, g ? 4 : 6); for (const [z, r] of [[60, 280], [118, 214]]) B.rura(kolo(r, z), 3.6, W.BIEL, 4); B.rura(kolo(306, 6), 12, W.BIEL, 6); B.rura(kolo(322, 3), 2.4, W.ZLOTO, 4);
  for (let i = 0; i < 16; i += 2) { const a = i * PI / 8 + PI / 16, e = [cos(a), sin(a)], q = [-sin(a), cos(a)], P = (r, s, z) => [e[0] * r + q[0] * s, e[1] * r + q[1] * s, z], x = lin(-1, 1, g ? 5 : 11), luk = (d) => [1090, 1250].map((r) => x.map((s) => P(r, s * 58, 46 - 30 * s * s - d))); B.siec(luk(0), W.BIEL, { odwroc: true }); B.siec(luk(3), W.BIEL_C); for (const r of [1090, 1250]) B.rura(x.map((s) => P(r, s * 58, 45 - 30 * s * s)), 2.2, W.BIEL, 4); B.czw(P(1095, -54, 1.8), P(1245, -54, 1.8), P(1245, 54, 1.8), P(1095, 54, 1.8), W.BRAMA); for (const s of [-46, 46]) for (const r of [1105, 1235]) B.bel(P(r, s, 0), P(r, s, 24), 5, W.BIEL); }
  B.bryly = [{ H: lin(0, KOPULA_H, 6), O: lin(0, 1, 6).map((t) => { const r = max(4, KOPULA_R * sqrt(1 - t * t)); return lin(0, 2 * PI, 25).slice(0, 24).map((f) => [cos(f) * r, sin(f) * r]); }) }]; return B;
};
/** Znak toru przy alei: biała płetwa pochylona ku osi (+x), w krawędzi turkusowa linia, na czubku lampa. 330 m. */
export const PYLON_H = 330;
const pylon = (g) => {
  const B = new Bufor(), n = g ? 6 : 14, P = krzywa([[0, 0, 0], [6, 0, 110], [26, 0, 220], [72, 0, 330]], n), k = lin(1, .22, n), U = P.map((q, i) => { const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], l = sqrt((b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2); return [(b[2] - a[2]) / l, -(b[0] - a[0]) / l]; });
  B.siec(P.map((q, i) => [[-26, 0], [-10, -9], [18, -6], [26, 0], [18, 6], [-10, 9], [-26, 0]].map(([u, v]) => [q[0] + U[i][0] * u * k[i], v * k[i], q[2] + U[i][1] * u * k[i]])), W.BIEL, { ostro: true }); B.rura(P.map((q, i) => [q[0] + U[i][0] * 27.5 * k[i], 0, q[2] + U[i][1] * 27.5 * k[i]]), 3, W.TURKUS, 4); B.toczenie(0, 0, 0, [[44, 0], [40, 10], [0, 12]], W.BETON, g ? 8 : 16); B.pudlo(69, 81, -6, 6, 325, 335, W.ROBOCZA, true); return B;
};
const latarnia = () => { const B = new Bufor(); B.bel([0, 0, 0], [0, 0, 22], 1.2, W.BIEL); B.pudlo(-5, 5, -1.2, 1.2, 21.4, 22.8, W.BIEL); B.pudlo(-4.4, 4.4, -1, 1, 20.6, 21.4, W.ROBOCZA, true); return B; };
/** Wiadukt ma swoje filary w siatce stałej, tu są bryły dolnej krawędzi miasta. Odcinek 1200 m grodzi pod dokami: hangar małych jednostek między białymi wręgami, niżej maszynownia z rurą wirnika
 *  w obręczach magnesów, chłodnicami i rurociągami. Zero na dnie basenu przy krawędzi, ściana schodzi 4,5 km, przód ku −Y. */
export const GRODZ_L = 1200;
const grodz = (g) => {
  const B = new Bufor(), los = losy(14), L = GRODZ_L / 2, P = (x0, x1, y0, y1, z0, z1, m) => B.pudlo(x0, x1, y0, y1, z0, z1, m, true); P(-L, L, -46, 60, -44, 10, W.BIEL); P(-L, L, -48.5, -46, -27, -22, W.CIEPLA); P(-L, L, -30, 330, 10, 16, W.BETON); P(-L, L, 0, 60, -4500, -700, W.GRAFIT);
  const w = krzywa([[-L, -210, -60], [-L, -300, -420], [-L, -300, -1500], [-L, -190, -3000], [-L, 0, -4300]], g ? 9 : 22), n = w.map((q, i) => { const a = w[max(0, i - 1)], b = w[min(w.length - 1, i + 1)], l = sqrt((b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2); return [(b[2] - a[2]) / l, -(b[1] - a[1]) / l]; }); B.siec(w.map((q, i) => [[-58, 60], [-58, -60], [58, -60], [58, 60], [38, 90], [-38, 90], [-58, 60]].map(([u, v]) => [q[0] + u, q[1] + n[i][0] * v, q[2] + n[i][1] * v])), W.BIEL, { ostro: true }); B.rura(w.map((q, i) => [q[0], q[1] + n[i][0] * 96, q[2] + n[i][1] * 96]), 7, W.ZLOTO, 4); P(-L - 60, -L + 60, -260, 20, -70, -10, W.BIEL);
  const x0 = -500, x1 = 500, z0 = -520, z1 = -150; P(x0, x1, 230, 250, z0, z1, W.STAL); P(x0, x1, -60, 250, z1, z1 + 60, W.BIEL_C); P(x0, x1, -170, 250, z0 - 40, z0, W.BETON); P(x0, x1, -175, -170, z0 - 23, z0 - 17, W.CIEPLA); P(x0 - 30, x0, -60, 250, z0, z1 + 60, W.BIEL_C); P(x1, x1 + 30, -60, 250, z0, z1 + 60, W.BIEL_C); P(-L, L, 0, 60, z1 + 60, -44, W.GRAFIT); P(-L, L, 0, 60, -700, z0 - 40, W.GRAFIT);
  for (let x = -430; x <= 431; x += g ? 172 : 86) { P(x - 14, x + 14, 40, 47, z1 - 15, z1 - 11, W.ROBOCZA); if (g) continue; P(x - 5, x + 5, -30, 220, z1 - 12, z1, W.STAL); P(x - 9, x + 9, 214, 230, z0, z1, W.GRAFIT); P(x + 30, x + 56, 222, 230, z0 + 20, z0 + 60 + 90 * los(), W.GRANAT); } for (const y of [-20, 150]) P(x0, x1, y - 6, y + 6, z1 - 24, z1 - 12, W.ZOLTY); P(-160, -120, -26, 156, z1 - 44, z1 - 24, W.ZOLTY); B.bel([-140, 60, z1 - 44], [-140, 60, z0 + 150], 3, W.STAL); P(-166, -114, 40, 80, z0 + 122, z0 + 150, W.CEGLA); for (let i = 0; i < 4; i++) P(226 + i * 58, 274 + i * 58, 120, 200, z0, z0 + 28 * (1 + i % 2), [W.KREDA, W.MIOD, W.PETROL, W.CEGLA][i]);
  B.toczenie(0, -130, -1120, [[105, -L], [105, L]], W.STAL, g ? 10 : 20, 'x'); const k = lin(0, 2 * PI, g ? 13 : 29); for (const x of [-420, -120, 180, 480]) { B.toczenie(x, -130, -1120, [[118, -46], [172, -40], [178, 0], [172, 40], [118, 46]], W.BIEL, g ? 12 : 28, 'x'); B.rura(k.map((f) => [x, -130 + cos(f) * 182, -1120 + sin(f) * 182]), 7, W.TURKUS, 4); if (g) continue; P(x - 30, x + 30, -110, 0, -1330, -1250, W.GRAFIT); P(x - 22, x + 22, -90, 0, -980, -900, W.MIOD); }
  for (let i = 0; i < 12; i++) { const x = -520 + i * 92; P(x - 34, x + 34, -70, 0, -2080, -1560, W.GRANAT); if (!g) for (let d = 0; d < 6; d++) P(x - 34 + d * 13.6, x - 31 + d * 13.6, -84, -70, -2060, -1580, W.STAL); } P(-L, L, -96, 0, -1560, -1530, W.BIEL_C); P(-L, L, -96, 0, -2110, -2080, W.BIEL_C); P(-L, L, -99, -96, -1547, -1542, W.CIEPLA);
  for (const [z, r, m] of [[-760, 34, W.MIOD], [-815, 26, W.STAL], [-2240, 46, W.STAL], [-2330, 34, W.MIOD], [-2410, 28, W.GRAFIT]]) B.bel([-L, -70, z], [L, -70, z], r, m, g ? 4 : 8); for (const d of [-300, 60, 390]) B.bel([d, -50, -4400], [d, -50, -2400], 26, W.STAL); P(330, 470, -120, 0, -2700, -2600, W.BIEL); P(336, 464, -123, -118, -2680, -2650, W.BRAMA); return B;
};
/** Próg alei nad dolną krawędzią: biała belka ze złotą linią i dwa słupy z turkusową szczeliną. Zero na pokładzie grobli. */
const progAlei = () => { const B = new Bufor(), P = (...a) => B.pudlo(...a, true); P(-1760, 1760, -60, 20, -190, -4, W.BIEL); P(-1560, 1560, -67, -60, -35, -25, W.ZLOTO); P(-1660, 1660, -64, -60, -150, -60, W.GRAFIT); for (const s of [-1, 1]) { P(s * 1700 - 60, s * 1700 + 60, -70, 30, -200, 150, W.BIEL); P(s * 1700 - 9, s * 1700 + 9, -75, -70, -160, 130, W.TURKUS); } return B; };
/** Kolumna ciągników z kontenerami na drodze pirsu: przednie światła białe, tylne czerwone. */
const ciezarowki = () => { const B = new Bufor(), los = losy(19); for (let i = 0; i < 7; i++) { const y = -250 + i * 78 + (los() - .5) * 28, x = i % 2 ? 14 : -14, z = i % 2 ? 1 : -1; B.pudlo(x - 6, x + 6, y - 24, y + 24, 3, 17, SKRZYNIE[floor(los() * 4)]); B.pudlo(x - 5, x + 5, y + z * 26, y + z * 37, 2, 15, W.BIEL); B.pudlo(x - 4, x + 4, y + z * 37, y + z * 38.5, 4, 7, W.ROBOCZA); B.pudlo(x - 5, x + 5, y - z * 24, y - z * 25.5, 4, 7, W.CZERWONA); } return B; };

const kula = (B, x, y, z, R, n, g) => { const t = lin(-PI / 2, PI / 2, n + 1), sr = n / 2; B.toczenie(x, y, z, t.map((f) => [cos(f) * R, sin(f) * R]), Array.from({ length: n }, (_, i) => i === sr || i === sr - 1 ? W.GRANAT : W.KREDA), g ? 14 : 28); };
const zbiornik = (g) => {
  const B = new Bufor(), R = 84; kula(B, 0, 0, 90, R, g ? 8 : 16, g); const k = lin(0, 2 * PI, g ? 13 : 33); for (const [z, r, m] of [[90, R + 4, W.CIEPLA], [90 - R * .72, R * .74, W.BIEL], [90 + R * .72, R * .74, W.BIEL]]) B.rura(k.map((f) => [cos(f) * r, sin(f) * r, z]), 2.6, m, 4);
  for (let i = 0; i < (g ? 6 : 12); i++) { const f = i * PI / (g ? 3 : 6); B.bel([cos(f) * 92, sin(f) * 92, 0], [cos(f) * R * .92, sin(f) * R * .92, 58], 7, W.STAL); } for (const y of [-14, 0, 14]) B.bel([0, y, 8], [98, y, 8], 7, W.GRAFIT); B.bel([0, 0, 172], [0, 0, 184], 14, W.STAL); B.pudlo(-2.5, 2.5, -2.5, 2.5, 184, 189, W.CZERWONA); return B;
};
const koszary = (g) => {
  const B = new Bufor(), los = losy(5); for (const [x0, x1, y0, y1] of [[-103, 103, 18, 44], [-103, -76, -45, 20], [76, 103, -45, 20]]) { const q = prostokat((x1 - x0) / 2, (y1 - y0) / 2, 7, g ? 1 : 3, (x0 + x1) / 2, (y0 + y1) / 2); B.sciana(q, q, 0, 28, W.FASADA, los() * 900); B.pas(q, [[0, 28], [2.4, 28.6], [2.4, 30], [-2, 30]], W.BIEL); B.pokrywa(q, 28.4, W.BLACHA); B.pudlo((x0 + x1) / 2 - 8, (x0 + x1) / 2 + 8, (y0 + y1) / 2 - 5, (y0 + y1) / 2 + 5, 28, 34, W.STAL); }
  B.pudlo(-76, 76, -45, 18, 0, .8, W.POSADZKA); B.pudlo(-60, 60, -31, -30, .8, 1.6, W.CIEPLA); B.pudlo(-60, 60, -9, -8, .8, 1.6, W.CIEPLA); if (!g) B.bel([0, -20, 0], [0, -20, 34], 1.2, W.BIEL); return B;
};
const ladowisko = (g) => {
  const B = new Bufor(), q = prostokat(128, 128, 40, g ? 2 : 5); B.pas(q, [[0, 0], [0, 8], [-3, 9]], [W.BETON, W.BIEL]); B.pokrywa(q, 9, W.POSADZKA); const k = lin(0, 2 * PI, g ? 17 : 41); for (const [r, m] of [[96, W.TURKUS], [58, W.CIEPLA]]) B.rura(k.map((f) => [cos(f) * r, sin(f) * r, 9.6]), 1.6, m, 4); B.pudlo(98, 122, -40, 40, 9, 22, W.GRANAT); B.pudlo(97, 98, -36, 36, 15, 18, W.BRAMA); if (!g) for (const x of [-116, 116]) for (const y of [-116, 116]) { B.bel([x, y, 9], [x, y, 44], 2.4, W.BIEL); B.pudlo(x - 5, x + 5, y - 3, y + 3, 43, 46, W.ROBOCZA, true); } return B;
};

// ── Pirsy: odcinki po 620 m, oś y ku wylotowi, zero na pokładzie, w dół ściana do dna basenu ──
export const ODCINEK = 620, SPOD_PIRSU = -196; const O2 = ODCINEK / 2, D0 = SPOD_PIRSU;
export const POL_PIRSU = Object.freeze({ przeladunek: 475, okrety: 550, dworzec: 750 });
function korpus(B, a, g) {
  for (const zn of [-1, 1]) {
    const P = [[zn * a, -O2, D0], [zn * a, O2, D0], [zn * a, O2, -30], [zn * a, -O2, -30]], uv = [[0, 0], [ODCINEK, 0], [ODCINEK, 166], [0, 166]]; if (zn > 0) B.czw(...P, W.TECHNIKA, uv); else B.czw(P[1], P[0], P[3], P[2], W.TECHNIKA, [uv[1], uv[0], uv[3], uv[2]]);
    B.pudlo(zn * a, zn * (a + 14), -O2, O2, -30, 0, W.BIEL, true); B.pudlo(zn * (a + 14.6) - 1.4, zn * (a + 14.6) + 1.4, -O2, O2, -20, -15, W.CIEPLA); if (!g) for (const y of [-O2 + 40, -O2 + 195, 5, 160]) { B.pudlo(zn * a, zn * (a + 22), y, y + 26, D0, -30, W.BIEL_C); B.bel([zn * (a + 8), y + 60, D0], [zn * (a + 8), y + 60, -40], 13, W.STAL, 6); }
  }
  B.czw([-a, -O2, 0], [a, -O2, 0], [a, O2, 0], [-a, O2, 0], W.POSADZKA);
}
const poklad = (a) => (g) => {
  const B = new Bufor(); korpus(B, a, g); B.pudlo(-30, 30, -O2, O2, 0, .5, W.ASFALT); if (!g) for (let y = -O2 + 10; y < O2; y += 62) B.pudlo(-.7, .7, y, y + 28, .5, .8, W.KREDA);
  for (const x of [44, 56]) B.pudlo(x - 1, x + 1, -O2, O2, 0, 1.4, W.STAL); for (const zn of [-1, 1]) { for (const x of [a - 22, a - 128]) B.pudlo(zn * x - 2, zn * x + 2, -O2, O2, 0, 1.6, W.STAL); B.pudlo(zn * (a - 8) - 2, zn * (a - 8) + 2, -O2, O2, 0, .8, W.ZOLTY); if (!g) for (const y of [-O2 + 78, -O2 + 233, 78, 233]) { B.bel([zn * 34, y, 0], [zn * 34, y, 26], 1.6, W.BIEL); B.pudlo(zn * 34 - 7, zn * 34 + 7, y - 1.6, y + 1.6, 25, 27, W.ROBOCZA, true); } } return B;
};
const suwnica = (g) => {
  const B = new Bufor(); for (const [x, w] of [[-22, 13], [-128, 11]]) { for (const d of [-34, 34]) B.bel([x, d, 0], [x * .96, d * .7, 214], w, W.BIEL, g ? 4 : 6); B.bel([x, -34, 60], [x, 34, 60], 6, W.BIEL); B.pudlo(x - 9, x + 9, -46, 46, 0, 12, W.STAL); }
  B.pudlo(-170, 250, -13, 13, 214, 234, W.BIEL, true); B.pudlo(-168, 248, -14, 14, 218, 230, W.GRANAT); B.bel([-22, 0, 234], [-30, 0, 318], 11, W.BIEL); B.bel([-30, 0, 316], [236, 0, 236], 4, W.STAL); B.bel([-30, 0, 316], [-160, 0, 236], 4, W.STAL); B.pudlo(-160, -120, -18, 18, 234, 262, W.BIEL_C); B.pudlo(84, 124, -17, 17, 200, 214, W.ZOLTY, true); for (const d of [-8, 8]) B.bel([104, d, 200], [104, d, 128], 1.8, W.STAL); B.pudlo(78, 130, -15, 15, 102, 128, W.CEGLA, true); for (const x of [20, 70, 150, 220]) B.pudlo(x - 5, x + 5, -3.5, 3.5, 211, 214, W.ROBOCZA, true); B.pudlo(245, 253, -4, 4, 234, 241, W.CZERWONA); return B;
};
const zuraw = (g) => {
  const B = new Bufor(); B.toczenie(-75, 0, 0, [[34, 0], [30, 10], [17, 16], [15, 120], [24, 126], [24, 142], [0, 146]], [W.STAL, W.STAL, W.BIEL, W.BIEL, W.GRANAT, W.GRANAT], g ? 8 : 16); const a = [-90, 0, 142], c = [140, 54, 318], na = (t, dy) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + dy, a[2] + (c[2] - a[2]) * t]; for (const d of [-7, 7]) B.bel(na(0, d), na(1, d * .4), 6, W.ZOLTY); if (!g) for (const t of lin(.08, .92, 9)) B.bel(na(t, -7), na(t + .08, 7), 2.4, W.ZOLTY); B.bel([-90, 0, 146], [-140, -12, 214], 7, W.ZOLTY); B.bel([-140, -12, 214], c, 2.6, W.STAL); B.pudlo(-150, -112, -16, 10, 142, 170, W.GRAFIT, true); B.bel(c, [c[0], c[1], 148], 1.8, W.STAL); B.pudlo(c[0] - 26, c[0] + 26, c[1] - 16, c[1] + 16, 137, 142, W.KREDA, true); B.pudlo(c[0] - 4, c[0] + 4, c[1] - 4, c[1] + 4, 318, 325, W.CZERWONA); return B;
};
const ramie = (g) => {
  const B = new Bufor(), C = krzywa([[-60, 0, 0], [-44, 0, 96], [12, 0, 158], [96, 0, 172]], g ? 6 : 12), P = C.map((q, i) => { const a = C[max(0, i - 1)], b = C[min(C.length - 1, i + 1)], l = sqrt((b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2), nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l, s = 1 - .45 * i / (C.length - 1); return [[-24, -17], [24, -11], [24, 11], [-24, 17], [-24, -17]].map(([u, v]) => [q[0] + nx * u * s, v * s, q[2] + nz * u * s]); });
  B.siec(P, W.BIEL, { ostro: true }); B.pudlo(78, 116, -44, 44, 138, 172, W.GRANAT, true); B.pudlo(82, 112, -40, 40, 134, 138, W.TURKUS, true); B.pudlo(-100, -34, -42, 42, 0, 30, W.BIEL_C); B.rura(krzywa([[0, 0, -60], [60, 0, -150], [190, 0, -168]], g ? 4 : 8), 15, W.STAL, 6); B.pudlo(170, 214, -36, 36, -168, -150, W.GRAFIT); return B;
};
const most = () => { const B = new Bufor(); B.pudlo(-70, -34, -18, 18, 0, 74, W.BIEL); B.pudlo(-71, -33, -14, 14, 52, 62, W.BRAMA); B.bel([-40, 0, 58], [112, 0, 62], 15, W.BIEL, 6); B.pudlo(104, 122, -11, 11, 50, 74, W.GRANAT, true); B.pudlo(-34, 104, -1, 1, 66, 68, W.TURKUS); for (const [y, m] of [[-34, W.MIOD], [-44, W.STAL], [34, W.MIOD]]) B.rura(krzywa([[-90, y, 6], [-20, y, 16], [20, y, 70], [80, y * .8, 40], [124, y * .5, 48]], 9), 5.5, m, 5); return B; };
const plyty = (g) => {
  const B = new Bufor(), los = losy(17); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const n = 1 + Math.floor(los() * 4), x = -96 + i * 46, y = -36 + j * 50; for (let k = 0; k < n; k++) B.pudlo(x - 18, x + 18, y - 15, y + 15, 2 + k * 5, 5.4 + k * 5, [W.KREDA, W.MINIA, W.STAL][Math.floor(los() * 3)]); } if (!g) for (let i = 0; i < 4; i++) B.rura(lin(0, PI, 11).map((f) => [-80 + i * 24, 78 + cos(f) * 30, 4 + sin(f) * 44]), 3, W.MINIA, 4);
  for (const x of [-126, 126]) { for (const y of [-68, 116]) B.bel([x, y, 0], [x, y, 66], 5, W.ZOLTY); B.pudlo(x - 5, x + 5, -72, 120, 64, 72, W.ZOLTY, true); } B.pudlo(-130, 130, 6, 16, 72, 80, W.ZOLTY, true); B.pudlo(30, 52, 0, 22, 58, 72, W.GRAFIT, true); for (const x of [-60, 0, 60]) B.pudlo(x - 4, x + 4, 8, 14, 69, 72, W.ROBOCZA, true); return B;
};
const kule = (g) => { const B = new Bufor(), k = lin(0, 2 * PI, g ? 11 : 25); for (const y of [-74, 74]) { kula(B, 0, y, 66, 58, g ? 6 : 12, g); B.rura(k.map((f) => [cos(f) * 60, y + sin(f) * 60, 66]), 2.2, W.BIEL, 4); for (let i = 0; i < 8; i++) { const f = i * PI / 4; B.bel([cos(f) * 64, y + sin(f) * 64, 0], [cos(f) * 52, y + sin(f) * 52, 42], 6, W.STAL); } } for (const [x, m] of [[82, W.MIOD], [94, W.STAL]]) B.bel([x, -140, 8], [x, 140, 8], 8, m, 6); return B; };
const stanowisko = () => { const B = new Bufor(); for (const [a, b, c, d] of [[-118, -114, -240, 240], [-40, -36, -240, 240], [-118, -36, -240, -236], [-118, -36, 236, 240]]) B.pudlo(a, b, c, d, 0, 1, W.KREDA); for (let y = -225; y < 226; y += 50) B.pudlo(-5, 0, y - 4, y + 4, 1, 5, W.ZIELONA); return B; };
const pociag = () => { const B = new Bufor(), los = losy(23); B.pudlo(44, 56, 226, 282, 2, 20, W.GRANAT); B.pudlo(45, 55, 281, 283, 6, 10, W.ROBOCZA); for (let i = 0; i < 8; i++) { const y = -270 + i * 61; B.pudlo(45, 55, y - 28, y + 28, 2, 5, W.STAL); B.pudlo(44.5, 55.5, y - 26, y + 26, 5, 19, [...SKRZYNIE, W.KREDA][Math.floor(los() * 5)]); } return B; };
const dworzec = (g) => {
  const B = new Bufor(), a = 750; korpus(B, a, g); for (const zn of [-1, 1]) { const p = prostokat(120, O2 - 12, 60, g ? 2 : 5, zn * 540); B.sciana(p, p, 0, 56, W.FASADA); B.pas(p, [[0, 56], [6, 57], [6, 60], [-6, 60]], W.BIEL); B.pokrywa(p, 57, W.OGROD); const x = lin(-150, 150, g ? 5 : 11), z = x.map((q) => 74 + 26 * (q / 150) ** 2); B.siec([x.map((q, i) => [zn * 540 + q, -O2, z[i]]), x.map((q, i) => [zn * 540 + q, O2, z[i]])], W.BIEL); B.siec([x.map((q, i) => [zn * 540 + q, -O2, z[i] - 5]), x.map((q, i) => [zn * 540 + q, O2, z[i] - 5])], W.BIEL_C, { odwroc: true }); for (const q of [-150, 150]) B.pudlo(zn * 540 + q - 2.5, zn * 540 + q + 2.5, -O2, O2, 95, 100, W.TURKUS, true); for (const y of [-210, -70, 70, 210]) { B.bel([zn * 640, y, 34], [zn * 815, y, 40], 15, W.BIEL, 6); B.pudlo(zn * 812 - 9, zn * 812 + 9, y - 12, y + 12, 28, 52, W.GRANAT, true); B.pudlo(zn * 822 - 2, zn * 822 + 2, y - 9, y + 9, 33, 47, W.BRAMA); } }
  B.czw([-330, -O2 + 8, .6], [330, -O2 + 8, .6], [330, O2 - 8, .6], [-330, O2 - 8, .6], W.OGROD); B.pudlo(-34, 34, -O2, O2, 0, 1.8, W.BETON); for (const s of [-1, 1]) B.pudlo(s * 60, s * 120, -200, 200, .6, 2, W.WODA); return B;
};
const glowka = (g) => { const B = new Bufor(), n = g ? 14 : 32, k = lin(0, 2 * PI, n + 1); B.toczenie(0, 0, 0, [[150, D0], [150, -60], [190, -30], [190, 0], [0, 0]], [W.GRAFIT, W.BIEL, W.BIEL, W.POSADZKA], n); B.toczenie(0, 0, 0, [[62, 0], [44, 60], [36, 200], [66, 232], [72, 240]], W.BIEL, n); B.toczenie(0, 0, 0, [[72, 240], [76, 262]], W.BRAMA, n); B.toczenie(0, 0, 0, [[76, 262], [84, 266], [80, 278], [40, 292], [0, 296]], W.BIEL, n); B.bel([0, 0, 292], [0, 0, 392], 7, W.STAL); B.pudlo(-4, 4, -4, 4, 390, 398, W.CZERWONA); B.rura(k.map((f) => [cos(f) * 192, sin(f) * 192, -16]), 4, W.ZLOTO, 4); return B; };

/** Bryły po nazwie: nazwa → funkcja (g) → Bufor. */
export const BRYLY_MIASTA = Object.freeze({ 'mw-hala': hala, 'mw-sekcja': sekcja, 'mw-kopiec': kopiec, 'mw-kontenery': kontenery, 'mw-zbiornik': zbiornik, 'mw-koszary': koszary, 'mw-ladowisko': ladowisko,
  'pirs-przeladunek': poklad(POL_PIRSU.przeladunek), 'pirs-okrety': poklad(POL_PIRSU.okrety), 'pirs-dworzec': dworzec, 'pirs-glowka': glowka, 'd-suwnica': suwnica, 'd-zuraw': zuraw, 'd-ramie': ramie, 'd-most': most, 'd-plyty': plyty, 'd-kule': kule, 'd-stanowisko': stanowisko, 'd-pociag': pociag, 'd-ciezarowki': ciezarowki, grodz, 'prog-alei': progAlei, dworzec: dworzecGlowny, pylon, latarnia });
