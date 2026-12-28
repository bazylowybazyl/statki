// PROPOZYCJA UKŁADU CAŁEGO RINGU jako rysunek (decyzja należy do użytkownika, gra tego nie czyta).
//   node scripts/ring-teren/propozycja.mjs && python scripts/ring-teren/propozycja.py   → .tmp/teren-ringu/uklad-ringu.png
import { mkdirSync, writeFileSync } from 'node:fs';
import { szum } from './uklad.mjs';
import { zapiszPng } from './png.mjs';
import { MIASTA_RINGU, udzialMiasta } from '../../src/game/ringSzeroki/miasta.js';

export const RZEDOW = 6, OBWOD = 42229.3, RZAD = OBWOD / RZEDOW, SZER = 2400, WYS = 168, W = 145.7;
const gl = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const fbm = (s, d, k, z, n = 5) => { let w = 0, a = .55; for (let i = 0; i < n; i++) { w += a * szum(s, d, k / 2 ** i, z + i); a *= .55; } return w; };
const wokol = (s, a) => { let x = s - a; x -= Math.round(x / OBWOD) * OBWOD; return x; };

/** Morza: [od, do, d od, d do]. Pasma: [od, do, d środka, pół szerokości, wysokość]. Góry poprzeczne: [km, pół szerokości, wysokość]. */
const WSPOLNE = { morza: [[4940, 5122, 20, 132]], pasma: [[4600, 4880, 14, 34, 1]] };
export const WARIANTY = {
  A: { krawedz: 1,
    morza: [...WSPOLNE.morza, [8900, 11300, 24, 140], [24150, 25350, 22, 122], [33600, 37400, 26, 141]],
    pasma: [...WSPOLNE.pasma, [12300, 13900, 16, 36, .95], [14300, 15600, 118, 30, .55], [18600, 20900, 18, 40, 1], [27200, 29000, 16, 34, .9], [27400, 28700, 126, 24, .8], [30200, 32200, 20, 36, .8], [38600, 40300, 15, 34, .9]],
    poprzeczne: [], jeziora: [[7000, 8600], [16200, 18200], [21400, 22900], [40600, 42000]], pola: [[2700, 4500], [5200, 6550], [22900, 24000], [25400, 27000], [37600, 38800]] },
  B: { krawedz: .35,
    morza: [...WSPOLNE.morza, [7600, 12400, -20, 170], [20400, 22600, -20, 118], [30600, 37800, -20, 170]],
    pasma: [...WSPOLNE.pasma, [14000, 16100, 74, 60, .62], [27000, 29400, 14, 34, .95], [27000, 29400, 132, 26, .95], [2700, 4300, 8, 20, .7]],
    poprzeczne: [[6900, 210, .95], [13300, 260, 1], [16900, 330, 1], [19900, 180, .9], [26300, 240, .9], [30000, 230, 1], [38500, 260, .95]], jeziora: [[17600, 19300], [23300, 24600], [39400, 41600]], pola: [[2700, 4500], [5200, 6600], [22900, 26000], [39000, 41900]],
    wyspy: [[8800, 9700], [10900, 11800], [32000, 33600], [35200, 36900]] }
};

function punkt(V, s, d, out) {
  const f1 = fbm(s, d, 190, 31), f2 = fbm(s, d, 60, 47), f3 = fbm(s, d, 26, 63, 4);
  // Suchy ląd musi zostać pod portem (km 0–1623), rondem i w obu przełęczach.
  const spokoj = Math.max(gl(1950, 1990, s) * (1 - gl(2560, 2620, s)), 0);
  let m = -40;
  for (const [a, b, c, e] of V.morza) { const x = Math.min(s - a, b - s) * .22 + f1 * 34 + f2 * 12, y = Math.min(d - c, e - d) * 1.6 + f2 * 18 + f3 * 7; m = Math.max(m, Math.min(x, y)); }
  if (V.wyspy) for (const [a, b] of V.wyspy) { const w = gl(a, a + 260, s) * (1 - gl(b - 260, b, s)); if (w > 0) m = Math.min(m, 26 + 60 * (1 - w) - 92 * w * Math.max(0, f2 + f1 * .5 - .05 + .10 * Math.sin(s / 61))); }
  let g = V.krawedz * (1 - gl(17 + f2 * 14, 31 + f2 * 14, d)) * (.72 + .5 * f1);
  for (const [a, b, c, w, h] of V.pasma) g = Math.max(g, h * gl(a - 50, a + 90, s + f1 * 60) * (1 - gl(b - 90, b + 50, s + f1 * 60)) * (1 - gl(w * .45, w, Math.abs(d - c) + f2 * 13)));
  for (const [a, w, h] of V.poprzeczne) { const x = Math.abs(wokol(s, a + (d - 73) * 1.6 + f1 * 130)); g = Math.max(g, h * (1 - gl(w * .4, w, x + f2 * 60)) * mix(1, .62, 1 - gl(6, 20, Math.abs(d - 75)))); }
  g = Math.max(g, .24 * (1 - gl(8, 20, 145.7 - d + f2 * 8)));
  g *= 1 - spokoj * (s < 2100 || s > 2420 ? 1 : gl(2100, 2140, s) * (1 - gl(2400, 2440, s)) < .5 ? 1 : 0);
  // Pod miastami równina: bez gór, mórz i jezior.
  const mi = udzialMiasta(s, OBWOD); g *= 1 - mi; m -= 60 * mi;
  let j = -1; for (const [a, b] of V.jeziora) if (s > a && s < b) j = Math.max(j, f2 + f1 * .35 - .33 - g - mi);
  let p = 0; for (const [a, b] of V.pola) p = Math.max(p, gl(a - 60, a + 120, s) * (1 - gl(b - 120, b + 60, s)));
  out.morze = m; out.g = g; out.jez = j; out.pole = p * (1 - gl(.12, .3, g)); out.f1 = f1; out.f2 = f2; out.f3 = f3;
  out.h = g * (.62 + .55 * Math.abs(szum(s, d, 15, 91)) + .35 * Math.abs(szum(s, d, 7, 92)));
  return out;
}

mkdirSync('.tmp/teren-ringu/uklad', { recursive: true });
for (const [nazwa, V] of Object.entries(WARIANTY)) {
  const b = new Uint8Array(3 * SZER * WYS * RZEDOW), q = {}, r = {};
  for (let k = 0; k < RZEDOW; k++) for (let x = 0; x < SZER; x++) for (let y = 0; y < WYS; y++) {
    const s = (k + x / SZER) * RZAD, d = (1 - (y + .5) / WYS) * W;
    punkt(V, s, d, q); punkt(V, s + 3, d + 1.1, r);
    let c;
    if (q.morze > 0) { const t = gl(0, 34, q.morze); c = [mix(74, 20, t), mix(150, 62, t), mix(172, 108, t)]; }
    else if (q.jez > 0) c = [38, 96, 140];
    else {
      const wil = q.f1 * .8 + q.f2 * .5, las = gl(-.02, .10, q.f2 * .8 + q.f3 * .5 - q.pole * .22 - .02);
      c = [mix(142, 118, wil + .5), mix(150, 146, wil + .5), mix(92, 78, wil + .5)];
      c = [0, 1, 2].map((i) => mix(c[i], [204, 184, 102][i], q.pole * .72 * (.75 + .5 * ((Math.floor(s / 13) + Math.floor(d / 7)) & 1))));
      c = [0, 1, 2].map((i) => mix(c[i], [64, 98, 58][i], las * .85));
      const sk = gl(.16, .34, q.h), sn = gl(.62, .80, q.h);
      c = [0, 1, 2].map((i) => mix(mix(c[i], [148, 128, 106][i], sk), [244, 247, 250][i], sn));
      const cien = 1 + Math.max(-.5, Math.min(.42, (q.h - r.h) * 4.2)); c = c.map((v) => v * cien);
    }
    const i = 3 * ((k * WYS + y) * SZER + x); for (let n = 0; n < 3; n++) b[i + n] = Math.max(0, Math.min(255, c[n]));
  }
  zapiszPng(`.tmp/teren-ringu/uklad/${nazwa}.png`, b, SZER, WYS * RZEDOW);
}
writeFileSync('.tmp/teren-ringu/uklad/miary.json', JSON.stringify({ RZEDOW, OBWOD, RZAD, SZER, WYS, W, MIASTA: MIASTA_RINGU }));
