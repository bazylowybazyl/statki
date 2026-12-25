// WYPIEK POLA ŚWIATŁA RINGU 21: ile światła lamp, neonów, okien i szyldów dochodzi do punktu nad kanałem, w bramie i w doku, z której
// strony i ile nieba stamtąd widać. Promienie idą po prawdziwych trójkątach ringu (moduły gry, modele z Blendera), z dwoma odbiciami.
// Wynik czyta kadłub okrętu: `src/game/ringStocznia/poleSwiatla21.js` (układ siatki i bloków), `src/3d/ringStocznia/poleSwiatla21.js`.
//
//   node scripts/ring21-pole-swiatla.mjs                 pełny wypiek → assets/terra-nova/pole-swiatla-21.bin (kilka minut)
//   node scripts/ring21-pole-swiatla.mjs --bloki 6 --promieni 128 --out .tmp/pole.bin      próba wybranych bloków
//   --watkow N (domyślnie liczba rdzeni − 4)
//   --surowe plik.raw       zapisuje też wyniki przed zszyciem i pakowaniem (77 MB)
//   --zSurowych plik.raw    sam zapis z takiego pliku, bez promieni: po zmianie zszycia, wypełniania brył albo zapisu punktu
//
// Powtórz po każdej zmianie `orbita-21.glb`, `porty-c.glb`, układu przęseł, ekranów propagandy albo tabeli `emisja` niżej. Test `poleSwiatla21`
// porównuje sumy kontrolne modeli z nagłówkiem pliku i pada, gdy wypiek jest starszy od modeli.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { cpus } from 'node:os';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BAJTOW21, BLOKOW21, BLOKOW_BRAMY, POLE21, PUNKTOW21, ZWYKLE21, metryY, metryZ, sumaModelu21, wzorceBlokow21, zapiszPunkt21 } from '../src/game/ringStocznia/poleSwiatla21.js';

const TASMA = 16;                    // liczb na punkt (układ `zapiszPunkt21`) — 17. to waga punktu (poza bryłą)
const { NX, NY, NZ } = POLE21;

// ─── drzewo BVH na tablicach współdzielonych z wątkami ─────────────────────────────────────────────────────────────────────────
function budujDrzewo(pos, n) {
  const cx = new Float32Array(3 * n), lo = new Float32Array(3 * n), hi = new Float32Array(3 * n), KOSZY = 16;
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const a = pos[9 * i + k], b = pos[9 * i + 3 + k], c = pos[9 * i + 6 + k];
    lo[3 * i + k] = Math.min(a, b, c); hi[3 * i + k] = Math.max(a, b, c); cx[3 * i + k] = (lo[3 * i + k] + hi[3 * i + k]) / 2;
  }
  const idx = new Uint32Array(n).map((_, i) => i), box = new Float32Array(new SharedArrayBuffer(48 * n)), info = new Int32Array(new SharedArrayBuffer(16 * n)), stos = [[0, 0, n]];
  const licz = new Int32Array(KOSZY), B = new Float32Array(6 * KOSZY), R = new Float32Array(KOSZY), m = new Float32Array(6);
  const pole = () => { const p = m[3] - m[0], q = m[4] - m[1], r = m[5] - m[2]; return p < 0 ? 0 : p * q + q * r + r * p; };
  const dodaj = (j) => { for (let e = 0; e < 3; e++) { if (B[6 * j + e] < m[e]) m[e] = B[6 * j + e]; if (B[6 * j + 3 + e] > m[3 + e]) m[3 + e] = B[6 * j + 3 + e]; } };
  let wezlow = 1;
  while (stos.length) {
    const [q, a, b] = stos.pop(), c0 = [1e30, 1e30, 1e30], c1 = [-1e30, -1e30, -1e30], g = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30];
    for (let i = a; i < b; i++) for (let k = 0; k < 3; k++) {
      const t = 3 * idx[i] + k, v = cx[t];
      if (lo[t] < g[k]) g[k] = lo[t]; if (hi[t] > g[3 + k]) g[3 + k] = hi[t]; if (v < c0[k]) c0[k] = v; if (v > c1[k]) c1[k] = v;
    }
    box.set(g, 6 * q);
    if (b - a <= 4) { info[2 * q] = -(a + 1); info[2 * q + 1] = b - a; continue; }
    let naj = 1e38, os = -1, prog = 0;
    for (let k = 0; k < 3; k++) {
      const w = c1[k] - c0[k]; if (w < 1e-3) continue;
      const f = KOSZY / w * .9999;
      licz.fill(0); for (let j = 0; j < KOSZY; j++) B.set([1e30, 1e30, 1e30, -1e30, -1e30, -1e30], 6 * j);
      for (let i = a; i < b; i++) { const t = 3 * idx[i], j = ((cx[t + k] - c0[k]) * f) | 0; licz[j]++; for (let e = 0; e < 3; e++) { if (lo[t + e] < B[6 * j + e]) B[6 * j + e] = lo[t + e]; if (hi[t + e] > B[6 * j + 3 + e]) B[6 * j + 3 + e] = hi[t + e]; } }
      m.set([1e30, 1e30, 1e30, -1e30, -1e30, -1e30]); let c = 0;
      for (let j = KOSZY - 1; j > 0; j--) { dodaj(j); c += licz[j]; R[j] = c * pole(); }
      m.set([1e30, 1e30, 1e30, -1e30, -1e30, -1e30]); c = 0;
      for (let j = 0; j < KOSZY - 1; j++) { dodaj(j); c += licz[j]; const s = c * pole() + R[j + 1]; if (c > 0 && c < b - a && s < naj) { naj = s; os = k; prog = c0[k] + (j + 1) / f; } }
    }
    let sr = a;
    if (os >= 0) { let i = a, j = b - 1; while (i <= j) { if (cx[3 * idx[i] + os] < prog) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j] = t; j--; } } sr = i; }
    if (sr <= a || sr >= b) sr = (a + b) >> 1;
    const l = wezlow; wezlow += 2; info[2 * q] = l; info[2 * q + 1] = 0; stos.push([l, a, sr], [l + 1, sr, b]);
  }
  // trójkąty w kolejności drzewa: punkt i dwie krawędzie
  const P = new Float32Array(new SharedArrayBuffer(36 * n));
  for (let i = 0; i < n; i++) { const t = 9 * idx[i]; for (let k = 0; k < 3; k++) { P[9 * i + k] = pos[t + k]; P[9 * i + 3 + k] = pos[t + 3 + k] - pos[t + k]; P[9 * i + 6 + k] = pos[t + 6 + k] - pos[t + k]; } }
  return { P, box, info, idx };
}
/** Najbliższe trafienie promienia: `wy` = { t, i (trójkąt w kolejności drzewa, −1 brak) }. */
function strzelec({ P, box, info }) {
  const S = new Int32Array(128), SD = new Float64Array(128), wy = { t: 0, i: -1 };
  function odl(b, ox, oy, oz, ix, iy, iz, naj) {
    let a0 = (box[b] - ox) * ix, a1 = (box[b + 3] - ox) * ix; if (a0 > a1) { const z = a0; a0 = a1; a1 = z; }
    let b0 = (box[b + 1] - oy) * iy, b1 = (box[b + 4] - oy) * iy; if (b0 > b1) { const z = b0; b0 = b1; b1 = z; }
    let c0 = (box[b + 2] - oz) * iz, c1 = (box[b + 5] - oz) * iz; if (c0 > c1) { const z = c0; c0 = c1; c1 = z; }
    const n0 = Math.max(a0, b0, c0, 0), n1 = Math.min(a1, b1, c1, naj);
    return n0 <= n1 ? n0 : Infinity;
  }
  function traf(ox, oy, oz, dx, dy, dz, dal) {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    let sp = 0, q = 0, naj = dal, hit = -1;
    for (;;) {
      const v = info[2 * q];
      if (v < 0) {
        const a = -v - 1, b = a + info[2 * q + 1];
        for (let i = a; i < b; i++) {
          const t = 9 * i, ax = P[t + 3], ay = P[t + 4], az = P[t + 5], bx = P[t + 6], by = P[t + 7], bz = P[t + 8];
          const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz;
          if (det > -1e-9 && det < 1e-9) continue;
          const id = 1 / det, sx = ox - P[t], sy = oy - P[t + 1], sz = oz - P[t + 2], u = (sx * px + sy * py + sz * pz) * id;
          if (u < 0 || u > 1) continue;
          const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, w = (dx * qx + dy * qy + dz * qz) * id;
          if (w < 0 || u + w > 1) continue;
          const r = (bx * qx + by * qy + bz * qz) * id;
          if (r > .5 && r < naj) { naj = r; hit = i; }
        }
      } else {
        const d0 = odl(6 * v, ox, oy, oz, ix, iy, iz, naj), d1 = odl(6 * v + 6, ox, oy, oz, ix, iy, iz, naj), blizej = d0 <= d1 ? 0 : 1, da = blizej ? d0 : d1;
        if ((blizej ? d1 : d0) < Infinity) { if (da < Infinity) { S[sp] = v + 1 - blizej; SD[sp++] = da; } q = v + blizej; continue; }
      }
      do { if (!sp) { wy.t = naj; wy.i = hit; return hit >= 0; } q = S[--sp]; } while (SD[sp] >= naj);
    }
  }
  return { traf, wy };
}

// ─── lampy z wzorów materiałów ringu ───────────────────────────────────────────────────────────────────────────────────────────
// Ściany i posadzki ringu nie tylko mają świecące listwy: materiał rozjaśnia je wokół opraw wzorem (plamy lamp, pasy w bramach). To, co
// na ekranie jest jasne, ma też świecić na okręt, więc trafiona powierzchnia oddaje barwa × te same lampy. Bez Słońca i bez członów,
// które nie mają źródła. Zmiana wzoru w materiale = zmiana tutaj i nowy wypiek.
export const RODZAJ = Object.freeze({ BRAK: 0, PRZESLO: 1, BRAMA: 2, R01: 3, H02: 4, M03: 5, P04: 6, TRASA: 7 });
const { abs, cos, max, min, sin, sqrt } = Math;
const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, gas = (a, b, x) => 1 - ss(a, b, x), krok = (e, x) => (x >= e ? 1 : 0);
const prof = (x, y, w, h) => 1 / ((x / w) ** 2 + (y / h) ** 2 + 1), rytm = (x, k) => { const f = x / k + .5; return abs(f - Math.floor(f) - .5) * k; }, ulamek = (x) => x - Math.floor(x);
const dod = (out, r, g, b, k) => { out[0] += r * k; out[1] += g * k; out[2] += b * k; };
/** `src/3d/swiatloKanalu.js: oswietlenieTrasy`. `X` — metry wzdłuż ringu od środka przęsła, `kr` — długość przęsła. */
function lampyTrasy(out, X, bok, z, nz, kr, szer) {
  if (abs(z) > 4100 || abs(bok) > 6150) return;
  const t = .5 - .5 * cos(4 * Math.PI * X / kr), brzeg = abs(bok) - szer, pas = gas(-90, 215, brzeg), opr = t * t, sp = (x, y) => 1 / (x * x + y * y + 1);
  const wiazka = gas(50, 885, abs(brzeg)) * .89 * gas(580, 1360, z), zas = gas(2550, 4100, abs(z)) * gas(4900, 6150, abs(bok));
  dod(out, .117, .58, 1, sp(brzeg / 259, (z + 630) / 387) * opr * 1.34 * wiazka * zas);
  dod(out, 1, .474, .154, sp(brzeg / 420, (z + 1720) / 405) * t * 1.68 * wiazka * zas);
  dod(out, .43, .67, 1, opr * .45 * pas * (.67 + (.31 - .67) * gas(-2020, -1170, z)) * max(0, nz) * zas);
  dod(out, 1, .494, .17, ((sp((bok + 4660) / 540, (z - 95) / 490) + sp((bok + 3700) / 480, (z - 1690) / 340)) * .53 + sp((bok - 3850) / 1230, (z + 540) / 370) * .227) * (opr * .85 + .15) * zas);
}
/** `przesla21.js: lampyCzola`: listwy i oprawy na boku ringu od strony kosmosu. */
function lampyCzola(out, X, y, z, ny, nz) {
  if (y < 8000) return;
  const x = abs(X), od = (a, b, s) => 1 / ((a * a + b * b) / (s * s) + 1), fr = (v) => ulamek(v) - .5;
  const lico = ss(11300, 11900, y) * krok(z, -900) * (max(0, ny) * .75 + .25), t = min(.82, max(0, ((x - 60) * .561 + (z + 1980) * .951) / 1000));
  const dach = ss(8000, 8300, y) * gas(11500, 11800, y) * krok(-1000, z), rzad = fr((x - 180) / 540 + .5) * 540;
  const bok = lico && lico * (od(x - 60 - t * 561, z + 1980 - t * 951, 75) * .62 + od(x, z + 2100, 165) * 1.05 + od(x - 946, max(abs(z + 1650) - 150, 0), 80) * .4 + od(z + 1190, fr(X / 300) * 110, 95) * .42);
  dod(out, 1, .47, .17, bok + (dach && dach * (od(rzad, y - 10250, 130) + od(rzad, y - 10780, 110) * .7 + od(rzad, y - 8500, 90) * .5) * (max(0, nz) * .6 + .4) * .5));
}
/** `przesla21.js: materialTarasow`: p — metry modułu, ny i nz — normalna. */
function lampyPrzesla(out, x, y, z, brama, ny, nz) {
  if (brama) {
    const ax = abs(x), pas = ss(740, 955, ax) * gas(1810, 1930, ax), dol = ss(-625, -610, z) * gas(-577, 99, z), burta = ss(1750, 2130, ax);
    const wrota = max(ss(1440, 2210, y) * gas(5360, 5730, y), ss(7810, 8130, y) * gas(12200, 13100, y)), ryf = ulamek(y / 775 + .5) - .5;
    const osw = 1 / (((ax - 1550) * .00241) ** 2 + (ryf * 4.66) ** 2 + 1), naw = osw * 1.02 * dol * pas;       // impuls biegnie: średnia w czasie
    if (x <= 0) dod(out, .058, .593, .84, naw); else dod(out, 1, .373, .087, naw);
    dod(out, 1, .573, .242, (burta * .52 + .14 * osw) * wrota * (osw + .28));
  }
  const ly = -1754 + cos(x * Math.PI / 236.5) * 18 + sin(x * 3 * Math.PI / 473) * 6, ox = (ulamek((x + 920) / 59.125 + .5) - .5) * 59.125, oy = y - ly + 8.5;
  const park = krok(y, -1660) * ss(-464, -418, z) * 1.33 / ((ox * ox + oy * oy) * .016 + 1), podp = krok(-1683, y) * krok(y, -1090) * krok(z, -640);
  const nisza = ss(-1516, -1218, y) * .78 + .208, skraj = 1 + (nisza - 1) * podp;
  // pas krawędzi i wnęk świeci spod lamp co 118,25 m
  const pasL = ((ulamek(x / 118.25) - .5) * 118.25 / 31) ** 2, rytmL = brama ? .25 : 1.45 / (pasL + 1) + .1;
  if (!brama) lampyCzola(out, x, y, z, ny, nz);
  dod(out, 1, .474, .183, (gas(0, 360, abs(z + 768)) * .117 + gas(0, 202, abs(z + 1410)) * .109) * rytmL * skraj + park);
  dod(out, 1, .438, .119, podp / (1 + x * x * .000033 + (z + 1360) ** 2 * .000017) * 1.63);
  dod(out, .047, .479, .72, podp / ((x * .011) ** 2 + ((z + 775) * .008) ** 2 + 1) * .64);
  const nad = krok(1850, y) * krok(y, 7820) * krok(-867, z);
  dod(out, 1, .641, .312, nad / ((abs(abs(x) - 505) * .0057) ** 2 + ((ulamek(y / 836) - .5) * 2.4) ** 2 + 1) * .69);
  const pomost = krok(-1683, y) * krok(y, -1090) * krok(-640, z) * gas(-480, -360, z), lx = (ulamek(x / 118.25) - .5) * 118.25;
  dod(out, 1, .56, .25, pomost / ((lx * lx + (y + 1438) ** 2 + (z + 616) ** 2) * .0013 + 1) * .9);
}
/** `materialStoczniTN.js`: p — metry portu, `luk` — wzdłuż ringu od osi portu, `bok` — od osi kanału. */
function lampyR01(out, x, y, z, nz, luk, bok) {
  const loze = abs(abs(x) - 3110), strefa = ss(-490, 180, y) * gas(10400, 11000, y), ods = loze - 1233, zeb = rytm(y - 400, 1170), opr = rytm(y - 583, 694), dzw = abs(y - (x >= 0 ? 3810 : 6640));
  const gorne = prof(ods, zeb, 250, 169) * prof(z - 378, ods, 390, 622), dolne = prof(ods, opr, 239, 183) * prof(z + 492, ods, 169, 710), biale = prof(dzw, z + 465, 438, 1680) * gas(900, 1830, loze);
  const O = .9, F = .13, S = .84, g0 = krok(.7, nz);
  dod(out, 1, .438, .137, (gorne * 1.19 + dolne * 1.23 + biale * .33) * strefa * O);
  dod(out, .041, .61, .92, prof(ods, z + 268, 180, 128) * gas(0, 367, zeb) * strefa * O);
  const kanal = abs(bok), pasY = gas(-300, 0, y);
  dod(out, 1, .435, .169, (prof(kanal - 1230, z + 1140, 183, 144) * gas(0, 279, rytm(luk + 473, 946)) * 1.17 + prof(kanal - 1720, z + 523, 296, 178) * .43) * pasY * O);
  dod(out, .051, 1, 1.52, prof(kanal - 1233, z + 902, 128, 215) * gas(0, 177, rytm(luk, 946)) * pasY * O);
  const lico = ss(9850, 10740, y), lukB = abs(sqrt(abs(abs(x) - 3110) ** 2 + max(z - 345, 0) ** 2) - 1500);
  dod(out, 1, .398, .129, (lico * (prof(z + 1234, rytm(abs(x) - 803, 1280), 371, 284) * .49 + prof(rytm(x, 640), z + 924, 117, 226) * 1.43 + prof(abs(x) - 808, z - 1111, 127, 1280) * 1.07) + prof(lukB, y - 10215, 196, 216) * ss(-710, -125, z) * .59) * O);
  if (y < -1500) {
    const dziel = prof(bok + 1630, z + 244, 180, 228) * gas(9010, 9500, abs(luk)) * (gas(0, 172, rytm(luk, 280)) * .46 + .54), nad = gas(2250, 2560, abs(luk - 11950));
    const lampa = prof(kanal - 510, z - 1495, 245, 244) * (gas(0, 210, rytm(luk - 10190, 440)) * .74 + .26), rama = sqrt(max(kanal - 752, 0) ** 2 + max(z - 738, 0) ** 2);
    dod(out, 1, .51, .21, (dziel * .56 + (lampa + prof(rama - 930, abs(luk - 11950) - 2240, 198, 212) * 1.47 + prof(kanal - 1520, z - 104, 240, 552) * .7) * nad * .52) * O);
  }
  if (y < -3900) {
    const srodek = gas(1260, 1410, abs(luk)), boki = gas(2030, 2190, abs(abs(luk) - 7020)), tarasy = (srodek + boki) * ss(-5130, -4840, bok) * gas(-2140, -1910, bok), z1 = z + 171.5;
    dod(out, 1, .56, .236, (prof(bok + 3020, z1 - 21, 240, 76) * (gas(0, 142, rytm(luk, 280)) * .72 + .28) * 1.1 + prof(bok + 2140, z1 + 46, 147, 85) * .44 + prof(bok + 3950, z1 - 18, 750, 130) * gas(0, 285, rytm(luk, 560)) * .65) * tarasy * O);
  }
  const slup = prof(zeb, ods, 311, 480) * prof(z - 245, zeb, 1440, 470) * strefa, dolL = prof(opr, ods, 202, 602) * prof(z + 539, ods, 446, 1110) * strefa;
  dod(out, 1, .62, .31, (slup * .83 + dolL * .58 + prof(kanal - 1362, rytm(luk + 473, 946), 443, 264) * pasY * .49 + prof(lukB, y - 10215, 345, 652) * ss(-710, -125, z) * .85) * F);
  dod(out, .64, .83, 1, prof(dzw, z + 490, 370, 1540) * gas(1270, 1600, loze) * strefa * .39 * F);
  const jasny = prof(dzw, z + 750, 354, 372) * gas(1180, 1490, loze) * strefa * g0, gal = prof(zeb, z + 46, 222, 726) * prof(ods, zeb, 373, 290) * strefa;
  dod(out, .58, .78, 1, (jasny * .75 + gal * .28) * S);
}
/** `portyC.js: oswietlPodejscie`: x, y — metry portu. */
function lampyPodejscia(out, rodzaj, x, y, z) {
  const ax = abs(x), P = (a, b) => 1 / (a * a + b * b + 1), pas = rodzaj === RODZAJ.H02 ? 1870 : rodzaj === RODZAJ.M03 ? 1775 : 2060;
  dod(out, .43, .73, 1, P((y - 10605) / 430, (z + 1320) / 310) * .68);
  const tor = P((ax - pas) / 510, (z + 635) / 390) * (cos((y - 380) * 2 * Math.PI / 1500) * .27 + .73) * .86;
  if (rodzaj === RODZAJ.P04) dod(out, .08, .96, .75, tor); else dod(out, 1, .52, .15, tor);
  if (rodzaj !== RODZAJ.H02) return;
  dod(out, 1, .224, .046, P((ax - 4180) / 1680, (z - 580) / 355) * 1.38 + P((ax - 4180) / 1240, (z - 1760) / 235) * .73);
  dod(out, .7, .82, 1, P((ax - 5910) / 865, (y - 9360) / 840) * P((z - 1770) / 475, 0));
}

// ─── wątek: punkty bloku ───────────────────────────────────────────────────────────────────────────────────────────────────────
const DAL = 40000;
export function policzPunkty(D, wynik, od, po, promieni, ziarno) {
  const { traf, wy } = strzelec(D), { P, E, A, M, G } = D, lamp = [0, 0, 0];
  let z = ziarno | 0;
  const los = () => { z = Math.imul(z ^ (z >>> 15), 1 | z); z = z + Math.imul(z ^ (z >>> 7), 61 | z) ^ z; return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
  const n = [0, 0, 0], d2 = [0, 0, 0], zloty = Math.PI * (3 - Math.sqrt(5)), p = new Float64Array(TASMA);
  const normalna = (i, dx, dy, dz) => {
    const t = 9 * i, a = P[t + 4] * P[t + 8] - P[t + 5] * P[t + 7], b = P[t + 5] * P[t + 6] - P[t + 3] * P[t + 8], c = P[t + 3] * P[t + 7] - P[t + 4] * P[t + 6], l = Math.sqrt(a * a + b * b + c * c) || 1;
    n[0] = a / l; n[1] = b / l; n[2] = c / l;
    const przod = n[0] * dx + n[1] * dy + n[2] * dz < 0;
    if (!przod) { n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
    return przod;
  };
  // Jasność trafionego miejsca: świecenie powierzchni i barwa × lampy z wzoru jej materiału, w metrach jej modułu.
  const jasnosc = (h, x, y, zz) => {
    lamp[0] = lamp[1] = lamp[2] = 0;
    const g = G.subarray(6 * M[h], 6 * M[h] + 6), rodzaj = g[4];
    if (rodzaj) {
      const X = x - g[0], Y = y - g[1], lx = X * g[2] + Y * g[3], lY = Y * g[2] - X * g[3], bok = y + x * x / (2 * D.r);
      if (rodzaj === RODZAJ.R01) lampyR01(lamp, lx, lY, zz, n[2], D.s0 + x, bok);
      else {
        lampyTrasy(lamp, x, bok, zz, n[2], D.krok, D.szer);
        if (rodzaj <= RODZAJ.BRAMA) lampyPrzesla(lamp, lx, lY, zz - g[5], rodzaj === RODZAJ.BRAMA, n[1] * g[2] - n[0] * g[3], n[2]); else if (rodzaj <= RODZAJ.P04) lampyPodejscia(lamp, rodzaj, lx, lY, zz);
      }
    }
    for (let k = 0; k < 3; k++) lamp[k] = E[3 * h + k] + A[3 * h + k] * lamp[k];
  };
  for (let i = od; i < po; i++) {
    const ix = i % NX, iy = Math.floor(i / NX) % NY, iz = Math.floor(i / NX / NY);
    const ox = (ix / (NX - 1) - .5) * D.krok, oy = metryY(iy), oz = metryZ(iz);
    p.fill(0); let tyl = 0, trafien = 0;
    const obrot = los() * 2 * Math.PI, przes = los();
    for (let q = 0; q < promieni; q++) {
      const cz = 1 - 2 * (q + przes) / promieni, r = Math.sqrt(Math.max(0, 1 - cz * cz)), f = obrot + q * zloty, dx = r * Math.cos(f) || 1e-9, dy = r * Math.sin(f) || 1e-9, dz = cz || 1e-9;
      if (!traf(ox, oy, oz, dx, dy, dz, DAL)) { p[12]++; p[13] += dx; p[14] += dy; p[15] += dz; continue; }
      trafien++;
      let h = wy.i, t = wy.t;
      if (!normalna(h, dx, dy, dz)) { tyl++; continue; }       // od tyłu ściana się nie rysuje: czerń
      jasnosc(h, ox + dx * t, oy + dy * t, oz + dz * t);
      let L0 = lamp[0], L1 = lamp[1], L2 = lamp[2], w0 = 1, w1 = 1, w2 = 1, x = ox, y = oy, zz = oz, ux = dx, uy = dy, uz = dz;
      for (let odb = 0; odb < 2; odb++) {
        w0 *= A[3 * h]; w1 *= A[3 * h + 1]; w2 *= A[3 * h + 2];
        if (Math.max(w0, w1, w2) < .02) break;
        x += ux * t + n[0]; y += uy * t + n[1]; zz += uz * t + n[2];
        // kierunek z rozkładu cosinusowego: normalna + punkt na kuli
        const c = 1 - 2 * los(), s = Math.sqrt(1 - c * c), g = 2 * Math.PI * los();
        d2[0] = n[0] + s * Math.cos(g); d2[1] = n[1] + s * Math.sin(g); d2[2] = n[2] + c;
        const l = Math.sqrt(d2[0] ** 2 + d2[1] ** 2 + d2[2] ** 2) || 1;
        ux = d2[0] / l || 1e-9; uy = d2[1] / l || 1e-9; uz = d2[2] / l || 1e-9;
        if (!traf(x, y, zz, ux, uy, uz, DAL)) break;
        h = wy.i; t = wy.t;
        if (!normalna(h, ux, uy, uz)) break;
        jasnosc(h, x + ux * t, y + uy * t, zz + uz * t);
        L0 += w0 * lamp[0]; L1 += w1 * lamp[1]; L2 += w2 * lamp[2];
      }
      p[0] += L0; p[1] += L1; p[2] += L2;
      p[3] += L0 * dx; p[4] += L1 * dx; p[5] += L2 * dx; p[6] += L0 * dy; p[7] += L1 * dy; p[8] += L2 * dy; p[9] += L0 * dz; p[10] += L1 * dz; p[11] += L2 * dz;
    }
    const o = i * (TASMA + 1);
    for (let k = 0; k < TASMA; k++) wynik[o + k] = p[k] / promieni;
    // punkt w środku bryły widzi ściany od tyłu: nie liczy się, dostanie średnią sąsiadów
    wynik[o + TASMA] = trafien && tyl / trafien > .3 ? 0 : 1;
  }
}
if (!isMainThread) {
  let D = null;
  parentPort.on('message', (m) => {
    if (m.scena) { D = m.scena; return; }
    policzPunkty(D, m.wynik, m.od, m.po, m.promieni, 0x5eed + m.od * 7919 + m.blok * 104729);
    parentPort.postMessage(m.po - m.od);
  });
}

// ─── scena: trójkąty ringu wokół przęsła, z barwą i świeceniem ─────────────────────────────────────────────────────────────────
/**
 * Świecenie i barwa powierzchni [jasność na ekranie, liniowo] z COLOR_0: k = [r, g, b, kod]. Te same liczby co w materiałach ringu:
 * `przesla21.js`, `materialStoczniTN.js`, `portyC.js`, `klockiStoczni3D.js`, średnie okien i witryn z `technikaTN.js` i `biuraTN.js`.
 */
export function emisja(rodzaj, k, out) {
  const a = k[3];
  let m = 0, r = 0, g = 0, b = 0, alb = 1;
  if (rodzaj === 'przesla' || rodzaj === 'R01') {
    if (a > .55) {
      alb = 0;
      if (rodzaj === 'przesla') m = (a >= .77 ? 1.89 : .64) * (Math.abs(a - .7) < .02 ? 2.9 : 1) + (a >= .98 ? 1.05 : 0);
      // łuk spawalniczy (.913–.954) błyska rzadko: do pola wchodzi jak zwykła oprawa; światło biegnące (.954+) średnio 1,32
      else m = 1.05 * (a >= .954 ? 1.32 : a >= .875 ? 1.64 : a >= .77 ? 1.52 : a >= .66 ? .63 : .43);
    } else if (Math.abs(a - .26) < .012) { r = .2; g = .15; b = .1; alb = .1; }        // sterownia
    else if (Math.abs(a - .44) < .012) { r = .13; g = .08; b = .042; alb = .3; }       // witryny
    else if (a > .455 && a < .51) { r = .15; g = .085; b = .034; alb = .15; }           // galerie i kolebki ogrodów
    else if (Math.abs(a - .41) < .012) { r = .012; g = .0072; b = .0032; }             // oprawy ścian technicznych (średnia arkusza)
    else if (rodzaj === 'R01' && a > .29 && a < .385) { r = .09; g = .062; b = .036; alb = .1; }   // biura
  } else if (rodzaj === 'ekran') { m = 1; alb = 0; }                                 // k = gotowa średnia barwa treści (`barwyEkranow`)
  else if (rodzaj === 'porty') { m = 1.22 * a; alb = 1 - a; }
  else if (rodzaj === 'klocki') { m = a; alb = a > .001 ? 0 : 1; }
  else if (rodzaj === 'miasto') { r = .055; g = .034; b = .018; alb = .3; }            // grunt miasta nocą, średnia łuny okien i ulic
  out[0] = r + k[0] * m; out[1] = g + k[1] * m; out[2] = b + k[2] * m;
  out[3] = Math.min(.85, k[0] * alb); out[4] = Math.min(.85, k[1] * alb); out[5] = Math.min(.85, k[2] * alb);
}

export async function wczytajRing() {
  const korzen = new URL('../', import.meta.url), plik = (n) => readFileSync(new URL('assets/' + n + '.glb', korzen)), bufor = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  const T = await import('three/webgpu'), { uniform } = await import('three/tsl');
  const [{ wczytajPrzesla21 }, { wczytajPortyC, siatkiPortowC }, { BARWY_STOCZNI, STRIDE_STOCZNI, daneInstancji }, { ukladStoczni }, { punktOrbity21 }, { zbudujDuzyUklad }, { wejscieStoczni }] = await Promise.all([
    import('../src/3d/ringStocznia/przesla21.js'), import('../src/3d/ringStocznia/portyC.js'), import('../src/3d/ringStocznia/klockiStoczni3D.js'), import('../src/game/ringStocznia/ukladStoczni.js'),
    import('../src/game/ringStocznia/orbita21.js'), import('../src/gra/duzyUklad.js'), import('../src/gra/stocznia/stanStoczni.js')]);
  globalThis.fetch = async (u) => new Response(readFileSync(u));      // plan miasta wczytuje się jak w przeglądarce
  const uk = ukladStoczni(wejscieStoczni(zbudujDuzyUklad(0), [], 'C')), o = uk.droga.orbita, c = uk.srodekRingu, zero = uniform(new T.Vector3(0, 0, 1)), orbita = plik('terra-nova/orbita-21'), portyGlb = plik('porty-c');
  const P = await wczytajPrzesla21(uk, zero, bufor(orbita), bufor(plik('terra-nova/frachtowiec-m03/M03-pokaz')), (p, l) => bufor(plik('ships3d/' + p + '_lod' + l)));
  const porty = await wczytajPortyC(uk.punkty.porty, bufor(portyGlb)), siatkiP = siatkiPortowC(porty, uk.poczatek, zero, uk.droga.korpus, BARWY_STOCZNI);
  const klocki = daneInstancji(uk.bryly ?? [], [], uk.poczatek);
  const [{ GLTFLoader }, { UkladCiagow }, { RODZAJE_CIAGU }, { rozwiniecie21 }, { wczytajDzielnice21 }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('../src/game/propaganda/ukladCiagow.js'),
    import('../src/data/propagandaCiagi.js'), import('../src/game/ringStocznia/dzielnice21.js'), import('../src/3d/ringStocznia/daneDzielnic21.js')]);
  const { domy } = await wczytajDzielnice21(), glb = await new GLTFLoader().parseAsync(bufor(plik('propaganda/ciagi')), '');
  const ekrany = { uklad: new UkladCiagow({ orbita: o, plan: rozwiniecie21(o), domy }), barwy: await barwyEkranow(), lica: Object.fromEntries(Object.keys(RODZAJE_CIAGU).map((r) => [r, glb.scene.getObjectByName('Lico-' + r).geometry])) };
  return { T, uk, o, c, P, siatkiP, klocki, ekrany, stride: STRIDE_STOCZNI, punktOrbity21, sumy: [sumaModelu21(orbita), sumaModelu21(portyGlb)] };
}
/**
 * Średnia jasność obrazu ekranu na każdą treść (`src/3d/propaganda/materialyCiagow.js: obrazCiagu`, frakcja Terra Nova, jasność nocna .8): plansza
 * i litery z pól taśmy, panorama ze średniej pliku `panorama-chmury.webp`. Treść jedzie, a pole jest stałe, więc hasło nie miga na kadłubie.
 */
const PANORAMA = [.262, .232, .281];
async function barwyEkranow() {
  const [{ zlozTasmy }, { RZEDY_TASMY, TRESCI_CIAGOW }, { FRAKCJE_PROPAGANDY }] = await Promise.all([import('../src/3d/propaganda/tasma.js'), import('../src/data/propagandaCiagi.js'), import('../src/data/propaganda.js')]);
  const lin = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }), B = Object.fromEntries(Object.entries(FRAKCJE_PROPAGANDY.terra_nova.barwy).map(([k, h]) => [k, lin(h)]));
  const { dane, W, H } = zlozTasmy('terra_nova'), rzad = H / RZEDY_TASMY.length, mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  const tasma = (nr) => {
    const s = [0, 0, 0]; let n = 0;
    for (let i = nr * rzad * W; i < (nr + 1) * rzad * W; i += 7) {
      const p = 4 * i, por = dane[p + 2] / 255, pr = dane[p + 3] / 255;
      let c = mix(mix(B.noc, B.glebia, .29).map((v) => v * (1 + .95 * pr)), mix(B.papier, B.papierCien, .26).map((v) => v * (1 - .1 * pr)), por);
      if (dane[p] > 127) c = mix(B.kosc, B.tusz, por);
      if (dane[p + 1] > 127) c = B.akcent;
      for (let k = 0; k < 3; k++) s[k] += c[k];
      n++;
    }
    return mix(s.map((v) => v / n), B.akcent.map((v) => .85 * v), .05);       // z lamówką u góry i u dołu
  };
  return Object.values(TRESCI_CIAGOW).map((t) => {
    const nr = RZEDY_TASMY.indexOf(t.tasma), c = t.tryb === 'widok' ? PANORAMA : t.tlo === 'panorama' ? mix(mix(PANORAMA, B.glebia, .35), B.kosc, .1 * (t.pas[1] - t.pas[0])) : tasma(nr);
    return c.map((v) => v * (t.moc ?? 1) * .8 * .92);
  });
}
const MIASTO = /^(Domy|Bry|Ulice|Latar|Drzew|Traw|Wieza|Arkadia|Pierzeja|Skwer|Pawilon|Ogrod|Peron|Konsola|Kolej|Przystanek|Bulwar|Loggia|Korona)/;

export function trojkatyWokol(R, s0) {
  const { o, c, uk, P, siatkiP, klocki, ekrany, stride, punktOrbity21 } = R, W = 9000;
  uk.droga.pula.luk = s0;
  const p0 = punktOrbity21(c, o, s0), kat = o.kat - s0 / o.r, ca = Math.cos(kat), sa = Math.sin(kat);
  P.pozycja(p0.x, p0.y, 0, 1, true, { position: { x: p0.x + ca * 8000, y: p0.y + sa * 8000, z: 900 }, fov: 50, aspect: 16 / 9, przod: [-ca, -sa, 0] });
  const lok = (x, y, q, i) => { q[i] = (x - p0.x) * sa - (y - p0.y) * ca; q[i + 1] = (x - p0.x) * ca + (y - p0.y) * sa; };
  let pos = new Float32Array(9 << 18), kol = new Float32Array(7 << 18), n = 0;
  const moduly = [], modul = (x, y, a, rodzaj, z = 0) => { lok(x, y, q, 0); moduly.push(q[0], q[1], Math.cos(a - kat + Math.PI / 2), Math.sin(a - kat + Math.PI / 2), rodzaj, z); };
  const q = new Float64Array(9), k = [0, 0, 0, 0], e = new Float64Array(6), v = [0, 0, 0], stat = {};
  const wpisz = (rodzaj) => {
    if ((Math.abs(q[0]) > W && Math.abs(q[3]) > W && Math.abs(q[6]) > W) || Math.min(q[1], q[4], q[7]) > 21000 || Math.max(q[1], q[4], q[7]) < -17000) return;
    for (let i = 0; i < 9; i++) if (!Number.isFinite(q[i])) return;
    if (9 * n + 9 > pos.length) { const a = new Float32Array(2 * pos.length), b = new Float32Array(2 * kol.length); a.set(pos); b.set(kol); pos = a; kol = b; }
    emisja(rodzaj, k, e); pos.set(q, 9 * n); kol.set(e, 7 * n); kol[7 * n + 6] = moduly.length / 6 - 1; n++; stat[rodzaj] = (stat[rodzaj] ?? 0) + 1;
  };
  const siatka = (rodzaj, g, od, ile, ustaw, barwa = null) => {
    const A = g.attributes.position, C = g.attributes.color, I = g.index;
    for (let t = od; t < od + ile; t += 3) {
      k[0] = k[1] = k[2] = k[3] = 0;
      for (let j = 0; j < 3; j++) { const i = I ? I.getX(t + j) : t + j; ustaw(A.getX(i), A.getY(i), A.getZ(i), v); lok(v[0], v[1], q, 3 * j); q[3 * j + 2] = v[2]; if (C) { k[0] += C.getX(i) / 3; k[1] += C.getY(i) / 3; k[2] += C.getZ(i) / 3; k[3] = C.getW(i); } }
      if (barwa) { k[0] = barwa[0]; k[1] = barwa[1]; k[2] = barwa[2]; k[3] = 1; }
      wpisz(rodzaj);
    }
  };
  const bx = uk.poczatek.x, by = uk.poczatek.y;
  modul(p0.x, p0.y, 0, RODZAJ.BRAK);
  for (const m of P.siatki) {
    const g = m.geometry, nazwa = m.name.replace('RingStocznia:21:', ''), os = g.attributes.osadzenie;
    if (nazwa === 'Skorupa miasta') { modul(p0.x, p0.y, 0, RODZAJ.BRAK); siatka('miasto', g, g.drawRange.start, Math.min(g.drawRange.count, g.index.count), (x, y, z, w) => { w[0] = x + m.position.x + bx; w[1] = y + m.position.y + by; w[2] = z + m.position.z; }); continue; }
    if (!os || !g.isInstancedBufferGeometry || !g.instanceCount || MIASTO.test(nazwa) || /ruch|prom|fracht|tabor/i.test(nazwa) || g.attributes.color?.itemSize !== 4) continue;
    for (let i = 0; i < g.instanceCount; i++) {
      const X = os.getX(i) + m.position.x + bx, Y = os.getY(i) + m.position.y + by, Z = os.getZ(i), a = os.getW(i), cc = Math.cos(a), ss = Math.sin(a);
      lok(X, Y, q, 0); if (Math.abs(q[0]) > W + 16000) continue;
      modul(X, Y, a, /^(Portal|Odprawa|Przelot)/.test(nazwa) ? RODZAJ.BRAMA : RODZAJ.PRZESLO, Z);
      siatka('przesla', g, 0, g.index.count, (x, y, z, w) => { w[0] = x * cc - y * ss + X; w[1] = x * ss + y * cc + Y; w[2] = z + Z; });
    }
  }
  for (const m of siatkiP) {
    const id = m.name.split(':')[1], port = uk.punkty.porty.find((p) => p.id === id);
    modul(m.position.x + bx, m.position.y + by, port ? port.kurs : 0, port ? RODZAJ[id] : RODZAJ.TRASA);
    siatka(m.name.includes(':R01') ? 'R01' : 'porty', m.geometry, 0, m.geometry.index.count, (x, y, z, w) => { w[0] = x + m.position.x + bx; w[1] = y + m.position.y + by; w[2] = z; });
  }
  // ekrany propagandy: hasła, okna z chmurami, sztuczne niebo nad kanałem i w tunelu
  modul(p0.x, p0.y, 0, RODZAJ.BRAK);
  const E0 = ekrany.uklad; E0.ustaw(s0);
  for (const [rodzaj, L] of Object.entries(E0.listy)) for (let i = 0; i < L.n; i++) {
    const [ex, ey, ez, ea, , , tresc] = L.dane.subarray(8 * i, 8 * i + 8), cc = Math.cos(ea), ss1 = Math.sin(ea), X = c.x + E0.x0 + ex, Y = c.y + E0.y0 + ey, g = ekrany.lica[rodzaj];
    lok(X, Y, q, 0); if (Math.abs(q[0]) > W + 3000) continue;
    siatka('ekran', g, 0, g.index ? g.index.count : g.attributes.position.count, (x, y, z, w) => { w[0] = x * cc - y * ss1 + X; w[1] = x * ss1 + y * cc + Y; w[2] = z + ez; }, ekrany.barwy[tresc]);
  }
  modul(p0.x, p0.y, 0, RODZAJ.TRASA);
  const SCIANY = [[0, 1, 1], [0, -1, 1], [1, 1, 1], [1, -1, 1], [2, 1, 1], [2, -1, 1]];
  for (let i = 0; i < klocki.length; i += stride) {
    const [X, Y, Z, yaw, sx, sy, sz, em, r, g, b, , zw, pr, spad] = klocki.subarray(i, i + stride), cy = Math.cos(yaw), si = Math.sin(yaw);
    lok(X + bx, Y + by, q, 0); if (Math.abs(q[0]) > W + 20000) continue;
    const rog = (ux, uy, uz, j) => { const f = (uy + 1) / 2, xl = ux * sx * (1 + (zw - 1) * f) + pr * (f - .5), yl = uy * sy; lok(X + bx + xl * cy - yl * si, Y + by + xl * si + yl * cy, q, 3 * j); q[3 * j + 2] = Z + uz * sz + xl * spad; };
    for (const [oś, zn] of SCIANY) {
      const w = (u, t) => { const p = [0, 0, 0]; p[oś] = zn; p[(oś + 1) % 3] = u; p[(oś + 2) % 3] = t; return p; }, naroza = zn > 0 ? [w(-1, -1), w(1, -1), w(1, 1), w(-1, 1)] : [w(-1, 1), w(1, 1), w(1, -1), w(-1, -1)];
      for (const [a, bb, cc] of [[0, 1, 2], [0, 2, 3]]) { rog(...naroza[a], 0); rog(...naroza[bb], 1); rog(...naroza[cc], 2); k[0] = r; k[1] = g; k[2] = b; k[3] = em; wpisz('klocki'); }
    }
  }
  const D = budujDrzewo(pos.subarray(0, 9 * n), n), E = new Float32Array(new SharedArrayBuffer(12 * n)), A = new Float32Array(new SharedArrayBuffer(12 * n)), M = new Uint32Array(new SharedArrayBuffer(4 * n));
  for (let i = 0; i < n; i++) { const j = 7 * D.idx[i]; for (let k1 = 0; k1 < 3; k1++) { E[3 * i + k1] = kol[j + k1]; A[3 * i + k1] = kol[j + 3 + k1]; } M[i] = kol[j + 6]; }
  return { scena: { P: D.P, box: D.box, info: D.info, E, A, M, G: Float64Array.from(moduly), krok: o.krok, r: o.r, s0, szer: uk.droga.przekroj.polKanalu }, n, stat };
}

// ─── całość ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function wypiek({ out, promieni, watkow, tylko, surowe, zSurowych }) {
  const t0 = performance.now(), R = await wczytajRing(), W1 = TASMA + 1, wszystkie = new Float32Array(new SharedArrayBuffer(4 * W1 * PUNKTOW21 * BLOKOW21)), wzorce = wzorceBlokow21(R.o);
  if (wzorce.length !== BLOKOW21) throw new Error(`Bloków ${wzorce.length}, a siatka ma ${BLOKOW21}`);
  const przesla = new Int32Array(BLOKOW21).fill(1e6); for (const [b, k] of wzorce) przesla[b] = k;
  console.log(`wczytane w ${((performance.now() - t0) / 1000).toFixed(1)} s, bloków ${tylko?.length ?? BLOKOW21}, punktów ${PUNKTOW21} na blok, promieni ${promieni}, wątków ${watkow}`);
  if (zSurowych) wszystkie.set(new Float32Array(readFileSync(zSurowych).buffer.slice(0)));
  const watki = Array.from({ length: zSurowych ? 0 : watkow }, () => new Worker(fileURLToPath(import.meta.url)));
  for (const [blok, k] of zSurowych ? [] : wzorce) {
    if (tylko && !tylko.includes(blok)) continue;
    const t = performance.now(), S = trojkatyWokol(R, (k + .5) * R.o.krok), wynik = wszystkie.subarray(blok * W1 * PUNKTOW21, (blok + 1) * W1 * PUNKTOW21);
    let nast = 0; const porcja = 96, t1 = performance.now();
    await Promise.all(watki.map((w) => new Promise((ok, zle) => {
      const dalej = () => { if (nast >= PUNKTOW21) { w.off('message', dalej); w.off('error', zle); ok(); return; } const od = nast; nast = Math.min(PUNKTOW21, nast + porcja); w.postMessage({ wynik, od, po: nast, promieni, blok }); };
      w.on('message', dalej); w.on('error', zle); w.postMessage({ scena: S.scena }); dalej();
    })));
    console.log(`blok ${blok} (przęsło ${k}): ${S.n} trójkątów ${JSON.stringify(S.stat)}, scena ${((t1 - t) / 1000).toFixed(1)} s, promienie ${((performance.now() - t1) / 1000).toFixed(1)} s`);
  }
  for (const w of watki) w.terminate();
  if (surowe) writeFileSync(surowe, Buffer.from(wszystkie.buffer));
  zapelnijBryly(wszystkie);
  zszyj(wszystkie, przesla);
  const plik = new Uint8Array(POLE21.NAGLOWEK + BAJTOW21), dane = plik.subarray(POLE21.NAGLOWEK);
  new Uint32Array(plik.buffer, 0, 8).set([POLE21.MAGIA, POLE21.WERSJA, NX, NY, NZ, BLOKOW21, ...R.sumy]);
  for (let i = 0; i < PUNKTOW21 * BLOKOW21; i++) zapiszPunkt21(dane, i, wszystkie.subarray(W1 * i, W1 * i + TASMA));
  const gz = gzipSync(plik, { level: 9 });
  mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, gz);
  console.log(`${out}: ${(gz.length / 1e6).toFixed(1)} MB na dysku, ${(plik.length / 1e6).toFixed(1)} MB na karcie, razem ${((performance.now() - t0) / 60000).toFixed(1)} min`);
}

/** Punkty w środku brył dostają średnią sąsiadów spoza bryły (kolejne warstwy), żeby ściana nie wciągała czerni do środka hali. */
function zapelnijBryly(D) {
  const W1 = TASMA + 1, nowe = new Float32Array(TASMA);
  for (let b = 0; b < BLOKOW21; b++) for (let krok = 0; krok < 6; krok++) {
    const zmiany = [];
    for (let i = 0; i < PUNKTOW21; i++) {
      const o = W1 * (b * PUNKTOW21 + i); if (D[o + TASMA] > 0) continue;
      const x = i % NX, y = Math.floor(i / NX) % NY, z = Math.floor(i / NX / NY); let w = 0; nowe.fill(0);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const X = x + dx, Y = y + dy, Z = z + dz; if (X < 0 || Y < 0 || Z < 0 || X >= NX || Y >= NY || Z >= NZ) continue;
        const q = W1 * (b * PUNKTOW21 + (Z * NY + Y) * NX + X); if (!(D[q + TASMA] > 0)) continue;
        w++; for (let k = 0; k < TASMA; k++) nowe[k] += D[q + k];
      }
      if (w) zmiany.push([o, nowe.map((v) => v / w)]);
    }
    if (!zmiany.length) break;
    for (const [o, p] of zmiany) { D.set(p, o); D[o + TASMA] = 1; }
  }
}
/** Wspólne płaszczyzny na granicach: sąsiednie bloki własne biorą średnią swoich, wszystkie pozostałe jedną wspólną płaszczyznę. */
function zszyj(D, przesla) {
  const W1 = TASMA + 1, w = (b, x, j) => W1 * (b * PUNKTOW21 + j * NX + x), par = [], luzne = [], jest = (b) => D[W1 * b * PUNKTOW21 + TASMA] > 0 || D[W1 * (b * PUNKTOW21 + PUNKTOW21 - 1) + TASMA] > 0;
  for (let a = 0; a < BLOKOW21; a++) {
    if (!jest(a)) continue;
    const wlasny = a >= ZWYKLE21, dalej = wlasny ? przesla.findIndex((k, b) => b >= ZWYKLE21 && k === przesla[a] + 1 && (a >= ZWYKLE21 + BLOKOW_BRAMY) === (b >= ZWYKLE21 + BLOKOW_BRAMY)) : -1;
    const wstecz = wlasny ? przesla.findIndex((k, b) => b >= ZWYKLE21 && k === przesla[a] - 1 && (a >= ZWYKLE21 + BLOKOW_BRAMY) === (b >= ZWYKLE21 + BLOKOW_BRAMY)) : -1;
    if (dalej >= 0) par.push([a, dalej]); else luzne.push([a, NX - 1]);
    if (wstecz < 0) luzne.push([a, 0]);
  }
  for (let j = 0; j < NY * NZ; j++) for (let k = 0; k < TASMA; k++) {
    for (const [a, b] of par) { const s = (D[w(a, NX - 1, j) + k] + D[w(b, 0, j) + k]) / 2; D[w(a, NX - 1, j) + k] = D[w(b, 0, j) + k] = s; }
    let s = 0; for (const [b, x] of luzne) s += D[w(b, x, j) + k];
    for (const [b, x] of luzne) D[w(b, x, j) + k] = s / luzne.length;
  }
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
  await wypiek({ out: arg('out', fileURLToPath(new URL('../assets/terra-nova/pole-swiatla-21.bin', import.meta.url))), promieni: Number(arg('promieni', 640)),
    watkow: Number(arg('watkow', Math.max(1, cpus().length - 4))), tylko: arg('bloki', null)?.split(',').map(Number) ?? null, surowe: arg('surowe', null), zSurowych: arg('zSurowych', null) });
}
