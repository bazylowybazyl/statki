// Zastępcze pole ringu do testów zderzeń (umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md): suma prostopadłościanów w osiach ringu
// (łuk, bok, wysokość) z dokładną odległością ze znakiem. Pudło: { c: środek, h: połowy boków }.
const PEWNE = 400;

export function poleZPudel(pudla, { zbiorcze = true } = {}) {
  const n = pudla.length, B = new Float64Array(n * 6);
  pudla.forEach((p, i) => { for (let q = 0; q < 3; q++) { B[i * 6 + q] = p.c[q]; B[i * 6 + 3 + q] = p.h[q]; } });
  // punkt i wynik w tablicy, bo niewklejone wywołanie z ułamkami zostawia śmieci na stercie, a testy liczą alokacje rdzenia
  const N = new Float64Array(3), X = new Float64Array(4);
  function licz(zNormalna) {
    const x = X[0], y = X[1], z = X[2];
    let naj = PEWNE, k = -1;
    for (let i = 0; i < n * 6; i += 6) {
      const a = Math.abs(x - B[i]) - B[i + 3], b = Math.abs(y - B[i + 1]) - B[i + 4], c = Math.abs(z - B[i + 2]) - B[i + 5];
      const m = a > b ? (a > c ? a : c) : b > c ? b : c;
      if (m >= naj) continue;
      const p = a > 0 ? a : 0, q = b > 0 ? b : 0, r = c > 0 ? c : 0, d = m <= 0 ? m : Math.sqrt(p * p + q * q + r * r);
      if (d < naj) { naj = d; k = i; }
    }
    X[3] = naj < -PEWNE ? -PEWNE : naj;
    if (!zNormalna) return;
    N[0] = N[1] = 0; N[2] = 1;
    if (k < 0) return;
    const dx = x - B[k], dy = y - B[k + 1], dz = z - B[k + 2], a = Math.abs(dx) - B[k + 3], b = Math.abs(dy) - B[k + 4], c = Math.abs(dz) - B[k + 5];
    const p = a > 0 ? a : 0, q = b > 0 ? b : 0, r = c > 0 ? c : 0, l = Math.sqrt(p * p + q * q + r * r), sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, sz = dz < 0 ? -1 : 1;
    if (l > 1e-9) { N[0] = sx * p / l; N[1] = sy * q / l; N[2] = sz * r / l; } else { N[2] = 0; if (a >= b && a >= c) N[0] = sx; else if (b >= c) N[1] = sy; else N[2] = sz; }
  }
  const odleglosc = (x, y, z, zNormalna) => { X[0] = x; X[1] = y; X[2] = z; licz(zNormalna); return X[3]; };
  const pole = {
    blad: 0, pas: { bokOd: -23000, bokDo: 13000, zOd: -6500, zDo: 4500 }, pytan: 0,
    odstep(luk, bok, z, out) { pole.pytan++; const d = odleglosc(luk, bok, z, !!out); if (out) { out.n[0] = N[0]; out.n[1] = N[1]; out.n[2] = N[2]; out.rodzaj = 1; } return d; },
    wPoblizu(luk, bok, z) { return odleglosc(luk, bok, z, false) < PEWNE; }
  };
  if (zbiorcze) {
    pole.odstepy = (P, ile, D) => { pole.pytan += ile; for (let i = 0; i < ile; i++) { X[0] = P[i * 3]; X[1] = P[i * 3 + 1]; X[2] = P[i * 3 + 2]; licz(false); D[i] = X[3]; } };
    pole.odstepyN = (P, ile, D, W) => { pole.pytan += ile; for (let i = 0; i < ile; i++) { X[0] = P[i * 3]; X[1] = P[i * 3 + 1]; X[2] = P[i * 3 + 2]; licz(true); D[i] = X[3]; W[i * 3] = N[0]; W[i * 3 + 1] = N[1]; W[i * 3 + 2] = N[2]; } };
  }
  return pole;
}

/** To samo pole tak, jak daje je wypiek: raster co `oczko` m z wartościami co `krok` m, między oczkami liniowo, normalna z różnic. */
export function rastruj(pole, oczko = 16, krok = 1) {
  const w = (i, j, k) => Math.round(pole.odstep(i * oczko, j * oczko, k * oczko, null) / krok) * krok;
  const d = (x, y, z) => {
    x /= oczko; y /= oczko; z /= oczko;
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k;
    let s = 0;
    for (let q = 0; q < 8; q++) { const u = q & 1, v = q >> 1 & 1, t = q >> 2; s += w(i + u, j + v, k + t) * (u ? a : 1 - a) * (v ? b : 1 - b) * (t ? c : 1 - c); }
    return s;
  };
  return { blad: krok, pas: pole.pas, wPoblizu: pole.wPoblizu, odstep(x, y, z, out) {
    if (out) { const h = oczko / 2, n = out.n; n[0] = d(x + h, y, z) - d(x - h, y, z); n[1] = d(x, y + h, z) - d(x, y - h, z); n[2] = d(x, y, z + h) - d(x, y, z - h); const l = Math.hypot(...n) || 1; for (let q = 0; q < 3; q++) n[q] /= l; }
    return d(x, y, z);
  } };
}

/** Orbita jak przy Ziemi: promień osi kanału [m], kąt R01, środek ringu w układzie fizyki. */
export const ORBITA_TESTU = Object.freeze({ r: 6025000, kat: 0.7, x: -4e6, y: 1.5e6 });

/** Punkt osi ringu (łuk, bok, z) → układ fizyki { x, y, z, kurs } (kurs: przed siebie, wzdłuż rosnącego łuku). */
export function zRingu(luk, bok = 0, z = 0, O = ORBITA_TESTU) {
  const a = O.kat - luk / O.r, r = O.r + bok;
  return { x: O.x + r * Math.cos(a), y: O.y + r * Math.sin(a), z, kurs: a - Math.PI / 2, a };
}
/** Punkt układu fizyki → osie ringu. */
export function doRingu(p, O = ORBITA_TESTU) {
  const dx = p.x - O.x, dy = p.y - O.y; let a = O.kat - Math.atan2(dy, dx); a -= 2 * Math.PI * Math.floor(a / (2 * Math.PI) + 0.5);
  return { luk: a * O.r, bok: Math.hypot(dx, dy) - O.r, z: p.z };
}
/** Prędkość świata → [wzdłuż, w poprzek, w górę] w miejscu p. */
export function predkoscWRingu(p, v, O = ORBITA_TESTU) {
  const dx = p.x - O.x, dy = p.y - O.y, r = Math.hypot(dx, dy), c = dx / r, s = dy / r;
  return [s * v.x - c * v.y, c * v.x + s * v.y, v.z];
}

const pudlo = (l0, l1, b0, b1, z0, z1) => ({ c: [(l0 + l1) / 2, (b0 + b1) / 2, (z0 + z1) / 2], h: [(l1 - l0) / 2, (b1 - b0) / 2, (z1 - z0) / 2] });

/**
 * Kanał prostokątny jak w ringu: burty na ±1540, dno na −2540, brzegi po 130 m wyżej niż pokład (z 0 leci okręt). W burtach co 1892 m
 * wnęka 300 × 240 m. `brama` — ściana 20 m w poprzek kanału na łuku 6000, `slup` — słup 24 × 24 m na łuku 3000 przy bok 0.
 */
export function kanalTestowy({ brama = false, slup = false, naroznik = false, wneki = true, gruba = 900 } = {}) {
  const L = [], P = 1540, od = -12000, doo = 14000;
  for (const s of [-1, 1]) {
    const a = s > 0 ? P : -P - gruba, b = s > 0 ? P + gruba : -P;
    if (!wneki) { L.push(pudlo(od, doo, a, b, -2540, 600)); continue; }
    for (let l = od; l < doo; l += 1892) {
      L.push(pudlo(l, l + 1592, a, b, -2540, 600));                                                       // burta między wnękami
      L.push(s > 0 ? pudlo(l + 1592, l + 1892, P + 240, P + gruba, -2540, 600) : pudlo(l + 1592, l + 1892, -P - gruba, -P - 240, -2540, 600));   // tył wnęki
    }
  }
  L.push(pudlo(od, doo, -P - gruba, P + gruba, -3000, -2540));                                          // dno
  if (brama) L.push(pudlo(6000, 6020, -P - 100, P + 100, -2540, 1500));
  if (slup) L.push(pudlo(2988, 3012, -12, 12, -2540, 1200));
  if (naroznik) L.push(pudlo(4000, 6000, 200, P + 100, -2540, 900));                                    // występ: narożnik na (4000, 200)
  return L;
}
