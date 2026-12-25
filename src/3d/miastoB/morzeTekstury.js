// PALMA NOVA, MORZE: tekstury liczone na procesorze przy wczytaniu: mapy gruntu z rastra 12 m i trzy powtarzalne wzory (szum, fale, korony
// drzew). Wszystkie mają własne mipmapy, więc z sześciu kilometrów rysunek przechodzi w średnią i nic nie migocze.
import * as THREE from 'three/webgpu';

/** Własny ciąg liczb 0…1 z ziarna: wzory są zawsze te same. */
const ciag = (z) => { let a = z >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Kolejne poziomy przez średnią z czterech pikseli (kanały 8-bitowe albo połówkowe). */
export function mipmapy(dane, w, h, kan, poziomow = 20) {
  const wy = [{ data: dane, width: w, height: h }];
  while ((w > 1 || h > 1) && wy.length < poziomow) {
    const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1), a = wy[wy.length - 1].data, b = new a.constructor(w2 * h2 * kan);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const x0 = x * 2, x1 = Math.min(w - 1, x0 + 1), y0 = y * 2, y1 = Math.min(h - 1, y0 + 1); for (let k = 0; k < kan; k++) b[(y * w2 + x) * kan + k] = Math.round((a[(y0 * w + x0) * kan + k] + a[(y0 * w + x1) * kan + k] + a[(y1 * w + x0) * kan + k] + a[(y1 * w + x1) * kan + k]) / 4); }
    wy.push({ data: b, width: w2, height: h2 }); w = w2; h = h2;
  }
  return wy;
}
const FORMATY = { 1: THREE.RedFormat, 2: THREE.RGFormat, 4: THREE.RGBAFormat };
function tekstura(nazwa, poziomy, kan, typ, { powtarza = false, aniso = 1, gladko = true } = {}) {
  const t = new THREE.DataTexture(poziomy[0].data, poziomy[0].width, poziomy[0].height, FORMATY[kan], typ), zawijanie = powtarza ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  Object.assign(t, { name: 'Palma Nova • ' + nazwa, mipmaps: poziomy.length > 1 ? poziomy : [], generateMipmaps: false, wrapS: zawijanie, wrapT: zawijanie, magFilter: gladko ? THREE.LinearFilter : THREE.NearestFilter, minFilter: gladko ? poziomy.length > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter : THREE.NearestFilter, anisotropy: aniso, colorSpace: THREE.NoColorSpace, needsUpdate: true });
  return t;
}

/** Średnia z kwadratu (2r + 1)² oczek, dwa przebiegi. Szerokość plaży zmienia się w projekcie skokiem między strefami: tu przechodzi łagodnie. */
export function zmiekcz(T, nx, ny, r) {
  const a = new Float32Array(T.length), w = new Uint8Array(T.length), m = 1 / (2 * r + 1);
  for (let j = 0; j < ny; j++) { const o = j * nx; let s = 0; for (let i = -r; i <= r; i++) s += T[o + Math.min(nx - 1, Math.max(0, i))]; for (let i = 0; i < nx; i++) { a[o + i] = s * m; s += T[o + Math.min(nx - 1, i + r + 1)] - T[o + Math.max(0, i - r)]; } }
  for (let i = 0; i < nx; i++) { let s = 0; for (let j = -r; j <= r; j++) s += a[Math.min(ny - 1, Math.max(0, j)) * nx + i]; for (let j = 0; j < ny; j++) { w[j * nx + i] = s * m + .5; s += a[Math.min(ny - 1, j + r + 1) * nx + i] - a[Math.max(0, j - r) * nx + i]; } }
  return w;
}

// ── Mapy gruntu ──
/**
 * Kępy dżungli na atolach (0…255) dopisane do kanału wzgórz: raster zna tam sam piasek, a w projekcie środek pierścienia zarastają palmy. Kanał
 * steruje i barwą gruntu, i drzewami, więc shadery nic o atolach nie wiedzą. Brzeg kępy rwie szum, a na otwartym piasku stoją pojedyncze palmy. `atole` = [[[x, g], promień, połowa szerokości], …] z `uklad.json`.
 */
const los2 = (i, j) => { let t = Math.imul(i, 374761393) + Math.imul(j, 668265263); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
/** Szum wartości 0…1 w planie; okres w metrach. */
const szumPola = (x, g, okres) => { const u = x / okres, v = g / okres, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b); return (los2(i, j) * (1 - p) + los2(i + 1, j) * p) * (1 - q) + (los2(i, j + 1) * (1 - p) + los2(i + 1, j + 1) * p) * q; };
function kepyAtoli(G, { nx, ny, krok, x0, g0, brzeg }, atole) {
  (atole ?? []).forEach(([[ax, ag], r, sz], nr) => {
    const R = r + sz, i0 = Math.max(0, Math.floor((ax - R - x0) / krok)), i1 = Math.min(nx - 1, Math.ceil((ax + R - x0) / krok)), j0 = Math.max(0, Math.floor((ag - R - g0) / krok)), j1 = Math.min(ny - 1, Math.ceil((ag + R - g0) / krok));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + i * krok - ax, dg = g0 + j * krok - ag, d = Math.sqrt(dx * dx + dg * dg), k = j * nx + i, L = brzeg[k] * .1; if (d > R || L < 30) continue;
      const f = Math.atan2(dg, dx), fala = Math.sin(f * 5 + nr * 2.1) + .8 * Math.sin(f * 9 - nr * 1.3) + .5 * Math.sin(f * 17 + nr) + 2.6 * (szumPola(x0 + i * krok, g0 + j * krok, 62) - .5) + 1.7 * (szumPola(x0 + i * krok, g0 + j * krok, 25) - .5), brzegiem = 30 + 16 * (szumPola(x0 + i * krok, g0 + j * krok, 40) - .3);
      let w = Math.min(1, Math.max(0, (L - brzegiem) / 12)) * Math.min(1, Math.max(0, (fala + .62) / .3)); if (w < .3 && L > 34 && los2(i + nr * 977, j) < .045) w = .72;      // samotna palma, czasem dwie
      G[k * 4 + 2] = Math.max(G[k * 4 + 2], w * 255);
    }
  });
}
/**
 * `W` — warstwy z `odczytajMorze`. → { wysokosc: R16F (tylko wierzchołki), brzeg: R16F [m od wody], grunt: RGBA8 (normalna x, y w planie,
 * góry, ile nieba widać), plaza: RG8 (szerokość plaży / 255 m, plac) }.
 */
export function mapyGruntu(W, atole = null) {
  const { nx, ny, krok, grunt: H, brzeg, plac, gory, zaslona } = W, piasek = zmiekcz(W.piasek, W.nx, W.ny, 7), n = nx * ny, pol = THREE.DataUtils.toHalfFloat;
  const h = new Uint16Array(n), L = new Uint16Array(n), G = new Uint8Array(n * 4), P = new Uint8Array(n * 2);
  // Połówki z tablicy: te same decymetry wracają tysiące razy.
  const tab = new Uint16Array(65536); for (let v = -32768; v < 32768; v++) tab[v & 65535] = pol(v * .1);
  for (let j = 0, k = 0; j < ny; j++) {
    const g = j > 0 ? -nx : 0, d = j < ny - 1 ? nx : 0;
    for (let i = 0; i < nx; i++, k++) {
      h[k] = tab[H[k] & 65535]; L[k] = tab[brzeg[k] & 65535];
      const l = i > 0 ? -1 : 0, p = i < nx - 1 ? 1 : 0, sx = (H[k + p] - H[k + l]) * .1 / ((p - l) * krok || 1), sy = (H[k + d] - H[k + g]) * .1 / (((d - g) / nx) * krok || 1), dl = 1 / Math.sqrt(1 + sx * sx + sy * sy);
      G[k * 4] = 127.5 - sx * dl * 127; G[k * 4 + 1] = 127.5 - sy * dl * 127; G[k * 4 + 2] = gory[k]; G[k * 4 + 3] = zaslona[k]; P[k * 2] = piasek[k]; P[k * 2 + 1] = plac[k];
    }
  }
  kepyAtoli(G, W, atole);
  // Połówek nie wolno uśredniać jak liczb całkowitych: poziomy odległości od brzegu liczą się z decymetrów.
  const mipB = mipmapy(Int16Array.from(brzeg), nx, ny, 1, 7).map((q, i) => (i ? { ...q, data: Uint16Array.from(q.data, (v) => tab[v & 65535]) } : { ...q, data: L }));
  return {
    wysokosc: tekstura('wysokość gruntu', [{ data: h, width: nx, height: ny }], 1, THREE.HalfFloatType, { gladko: false }),
    brzeg: tekstura('odległość od brzegu', mipB, 1, THREE.HalfFloatType, { aniso: 4 }),
    grunt: tekstura('grunt', mipmapy(G, nx, ny, 4, 7), 4, THREE.UnsignedByteType, { aniso: 4 }),
    plaza: tekstura('plaże i place', mipmapy(P, nx, ny, 2, 7), 2, THREE.UnsignedByteType, { aniso: 4 })
  };
}

// ── Wzory ──
/** Szum gradientowy na torusie: `ile` komórek na bok, kolejne oktawy × 2. Średnia 0,5, odchylenie `rozrzut`. */
function szumTorusa(N, ile, oktaw, zanik, ziarno, rozrzut) {
  const w = new Float32Array(N * N), L = ciag(ziarno); let amp = 1;
  for (let o = 0; o < oktaw; o++, ile *= 2, amp *= zanik) {
    const gx = new Float32Array(ile * ile), gy = new Float32Array(ile * ile), s = ile / N; for (let i = 0; i < gx.length; i++) { const a = L() * 2 * Math.PI; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    for (let y = 0; y < N; y++) {
      const v = y * s, j = Math.floor(v), fy = v - j, wy = fy * fy * fy * (fy * (fy * 6 - 15) + 10), j0 = (j % ile) * ile, j1 = ((j + 1) % ile) * ile;
      for (let x = 0; x < N; x++) {
        const u = x * s, i = Math.floor(u), fx = u - i, wx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), i0 = i % ile, i1 = (i + 1) % ile;
        const a = gx[j0 + i0] * fx + gy[j0 + i0] * fy, b = gx[j0 + i1] * (fx - 1) + gy[j0 + i1] * fy, c = gx[j1 + i0] * fx + gy[j1 + i0] * (fy - 1), d = gx[j1 + i1] * (fx - 1) + gy[j1 + i1] * (fy - 1);
        w[y * N + x] += amp * ((a + (b - a) * wx) * (1 - wy) + (c + (d - c) * wx) * wy);
      }
    }
  }
  let m = 0, q = 0; for (const v of w) m += v; m /= w.length; for (const v of w) q += (v - m) ** 2; q = rozrzut / Math.sqrt(q / w.length); for (let i = 0; i < w.length; i++) w[i] = .5 + (w[i] - m) * q; return w;
}
/** Ile oczek podstawowych ma szum na boku tekstury: próbka przy `p / (okres · OCZEK)` ma ziarno wielkości `okres` metrów. */
export const OCZEK = 4;
/** Odchylenie szumu takie jak szum Blendera w projekcie: progi rafy, skały i kęp przechodzą stamtąd bez zmian. */
const ROZRZUT = .074;
function wzorSzumu(N = 256) {
  const a = szumTorusa(N, OCZEK, 5, .6, 11, ROZRZUT), b = szumTorusa(N, OCZEK, 5, .6, 29, ROZRZUT), c = szumTorusa(N, 16, 4, .55, 47, ROZRZUT), d = szumTorusa(N, OCZEK * 2, 5, .72, 83, ROZRZUT), t = new Uint8Array(N * N * 4), z = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < N * N; i++) { t[i * 4] = z(a[i]); t[i * 4 + 1] = z(b[i]); t[i * 4 + 2] = z(c[i]); t[i * 4 + 3] = z(d[i]); }
  return tekstura('szum', mipmapy(t, N, N, 4), 4, THREE.UnsignedByteType, { powtarza: true, aniso: 4 });
}
/** Nachylenia fal w odchyleniach standardowych: kanały r, g = .5 + s · .15; b = kwadrat nachylenia / 12 (z niego chropowatość z daleka); a = wysokość. */
export const SKALA_NACHYLENIA = .15, SKALA_KWADRATU = 12;
function wzorFal(N = 256) {
  const L = ciag(5), fale = [], sx = new Float32Array(N * N), sy = new Float32Array(N * N), hh = new Float32Array(N * N);
  while (fale.length < 54) { const a = (L() + L() - 1) * 1.45, k = 3 + 37 * L() ** 1.7, x = Math.round(k * Math.cos(a)), y = Math.round(k * Math.sin(a)); if (x || y) fale.push([x, y, L() * 2 * Math.PI, Math.hypot(x, y) ** -1.35]); }
  const si = new Float32Array(N), co = new Float32Array(N); for (let i = 0; i < N; i++) { si[i] = Math.sin(2 * Math.PI * i / N); co[i] = Math.cos(2 * Math.PI * i / N); }
  for (const [kx, ky, f, amp] of fale) { const cf = Math.cos(f), sf = Math.sin(f); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = (((kx * x + ky * y) % N) + N) % N, s = si[q] * cf + co[q] * sf, c = co[q] * cf - si[q] * sf, i = y * N + x; hh[i] += amp * s; sx[i] += amp * kx * c; sy[i] += amp * ky * c; } }
  const od = (a) => { let q = 0; for (const v of a) q += v * v; return Math.sqrt(q / a.length); }, d = Math.sqrt((od(sx) ** 2 + od(sy) ** 2) / 2), dh = od(hh), t = new Uint8Array(N * N * 4), z = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < N * N; i++) { const a = sx[i] / d, b = sy[i] / d; t[i * 4] = z(.5 + a * SKALA_NACHYLENIA); t[i * 4 + 1] = z(.5 + b * SKALA_NACHYLENIA); t[i * 4 + 2] = z((a * a + b * b) / SKALA_KWADRATU); t[i * 4 + 3] = z(.5 + hh[i] / dh * .16); }
  return tekstura('fale', mipmapy(t, N, N, 4), 4, THREE.UnsignedByteType, { powtarza: true, aniso: 4 });
}
/** Bok wzoru koron drzew [m]. */
export const BOK_KORON = 760;
/** Korony drzew z góry: r, g — normalna, b — światło (ciemne szczeliny między koronami), a — odcień drzewa. */
function wzorKoron(N = 512) {
  const L = ciag(17), h = new Float32Array(N * N).fill(-9), ton = new Float32Array(N * N), m = BOK_KORON / N;
  for (let i = 0; i < 5200; i++) {
    const r = (6.5 + 9.5 * L() ** 1.6) / m, cx = L() * N, cy = L() * N, w = (r * m) * (.75 + .5 * L()) + 5 * L(), t = L(), kat = L() * 7, R = Math.ceil(r * 1.2);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const dx = Math.floor(cx) + x + .5 - cx, dy = Math.floor(cy) + y + .5 - cy, d = Math.sqrt(dx * dx + dy * dy) / r, f = Math.atan2(dy, dx), e = d / (1 + .10 * Math.sin(5 * f + kat) + .06 * Math.sin(9 * f - kat)); if (e >= 1) continue;
      const k = ((Math.floor(cy) + y + N) % N) * N + (Math.floor(cx) + x + N) % N, z = w * Math.sqrt(1 - e * e) + .9 * Math.sin(dx * 1.9 + kat) * Math.sin(dy * 2.1 - kat); if (z > h[k]) { h[k] = z; ton[k] = t; }
    }
  }
  const t = new Uint8Array(N * N * 4), q = (x, y) => h[((y + N) % N) * N + (x + N) % N];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, sx = (Math.max(q(x + 1, y), 0) - Math.max(q(x - 1, y), 0)) / (2 * m), sy = (Math.max(q(x, y + 1), 0) - Math.max(q(x, y - 1), 0)) / (2 * m), d = 1 / Math.sqrt(1 + sx * sx + sy * sy);
    let o = 0; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3], [6, 6], [-6, 6], [6, -6], [-6, -6]]) o += Math.max(0, q(x + a, y + b) - h[i]) / (Math.hypot(a, b) * m); o = Math.exp(-o / 8 * 1.5);
    t[i * 4] = 127.5 - sx * d * 127; t[i * 4 + 1] = 127.5 - sy * d * 127; t[i * 4 + 2] = Math.min(255, 255 * o * (h[i] < 0 ? .3 : .55 + .45 * Math.min(1, h[i] / 15))); t[i * 4 + 3] = ton[i] * 255;
  }
  return tekstura('korony drzew', mipmapy(t, N, N, 4), 4, THREE.UnsignedByteType, { powtarza: true, aniso: 4 });
}
export function wzoryMorza() { return { szum: wzorSzumu(), fale: wzorFal(), korony: wzorKoron() }; }
