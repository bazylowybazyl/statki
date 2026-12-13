// Jedno pole wysokości na sferze. Współrzędne mapy jak w planetGenPlace, metr jest jednostką
// wszystkich odległości. Próbnik CPU służy wyłącznie do prowadzenia kamery i wyboru punktów.
import { drainFlowDecode, drainFlowEncode, drainReceiver } from '../../src/3d/planetGen/planetGenDrainage.js';
import { decodeClimate, PLACE_M, PLACE_T } from '../../src/3d/planetGen/planetGenPlace.js';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const mix = (x, y, t) => x + (y - x) * t;
export const fract = x => x - Math.floor(x);
const hermite = t => t * t * (3 - 2 * t);
export const smooth = (a, b, x) => hermite(clamp((x - a) / (b - a), 0, 1));
export const SKALE = [8700, 3860, 1690, 752, 334, 147, 65, 29, 12.6, 5.5, 2.4, 1.05, 0.46, 0.2];
export const N = 64;
export const PROG = drainFlowEncode(110);
export const BRZEG = 0.055;

// Cztery narożniki jednej ściany komórki w RGBA. Dwa odczyty bez filtra na oktawę,
// interpolacja w f32 (przy 8-bitowych wagach sprzętowych kamera na ziemi widzi schody).
export function szum3D(seed) {
  const values = new Uint8Array(N ** 3), data = new Uint8Array(4 * N ** 3);
  let s = seed;
  for (let i = 0; i < values.length; i++) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    values[i] = s >>> 24;
  }
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = x + N * (y + N * z), dx = x === N - 1 ? 1 - N : 1, dy = y === N - 1 ? N - N * N : N;
    data[4 * i] = values[i];
    data[4 * i + 1] = values[i + dx];
    data[4 * i + 2] = values[i + dy];
    data[4 * i + 3] = values[i + dy + dx];
  }
  return data;
}

function warstwa(data, i, x, y) {
  return mix(mix(data[i], data[i + 1], x), mix(data[i + 2], data[i + 3], x), y);
}

export function szum(data, x, y, z) {
  const i = 4 * ((Math.floor(x) & (N - 1)) + N * (Math.floor(y) & (N - 1)));
  const k = Math.floor(z), u = hermite(fract(x)), v = hermite(fract(y));
  return mix(warstwa(data, i + 4 * N * N * (k & (N - 1)), u, v),
    warstwa(data, i + 4 * N * N * ((k + 1) & (N - 1)), u, v), hermite(fract(z))) / 255;
}

export function przygotujPole(d, R, seed) {
  const { width: w, height: h, heightM: m, data } = d;
  const mapa = new Float32Array(4 * w * h), rzeki = new Uint8Array(mapa.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = 4 * i;
    const dx = Math.abs(m[i + (x ? -1 : w - 1)] - m[i + (x === w - 1 ? 1 - w : 1)]);
    const dy = Math.abs(m[i - (y ? w : 0)] - m[i + (y === h - 1 ? 0 : w)]);
    mapa[j] = m[i];
    mapa[j + 1] = decodeClimate(d.temp[i], PLACE_T);
    mapa[j + 2] = decodeClimate(d.moist[i], PLACE_M);
    mapa[j + 3] = clamp(0.06 + smooth(180, 2400, m[i]) * 0.7 + Math.min(dx + dy, 3000) / 3700, 0.06, 1);
    if (data[j + 1] < PROG) continue;
    const to = drainReceiver(d, x, y);
    if (!to) continue;
    rzeki[j] = (to.x - x + 1 + w) % w;
    rzeki[j + 1] = to.y - y + 1;
    rzeki[j + 2] = Math.round(clamp(Math.sqrt(drainFlowDecode(data[j + 1])) * 0.46, 7, 29));
    rzeki[j + 3] = 119; // 0x77, oba końce bez skrętu
  }
  // Wszystkie południki spotykają się w jednym punkcie.
  for (const y of [0, h - 1]) for (let x = 1; x < w; x++) {
    const i = 4 * (y * w + x);
    for (let k = 0; k < 4; k++) mapa[i + k] = mapa[4 * y * w + k];
    rzeki[i + 2] = 0;
  }
  // Styczna do osi rzeki jest dwusieczną kierunków po obu stronach węzła.
  // W kanale A zapisujemy tangens połowy kąta skrętu na obu końcach (4 + 4 bity).
  // Przy zbiegu dopływów kierunek głównego koryta określa większy przepływ.
  const doplyw = new Uint8Array(w * h);
  for (let j = 0; j < rzeki.length; j += 4) {
    if (!rzeki[j + 2]) continue;
    const dx = rzeki[j] - 1, dy = rzeki[j + 1] - 1;
    const x = (j / 4) % w;
    const k = j + 4 * (dy * w + (x + dx + w) % w - x);
    if (!rzeki[k + 2]) continue;
    const ex = rzeki[k] - 1, ey = rzeki[k + 1] - 1;
    const iloczyn = Math.sqrt((dx * dx + dy * dy) * (ex * ex + ey * ey));
    const skret = Math.round(7 * clamp((dx * ey - dy * ex) / Math.max(0.01, iloczyn + dx * ex + dy * ey), -1, 1));
    rzeki[j + 3] = (rzeki[j + 3] & 15) + 16 * (7 + skret);
    if (doplyw[k / 4] < data[j + 1]) {
      doplyw[k / 4] = data[j + 1];
      rzeki[k + 3] = (rzeki[k + 3] & 240) + 7 - skret;
    }
  }
  return { w, h, R, mapa, rzeki, noise: szum3D(seed) };
}

function komorka(p, x, y) {
  return 4 * (clamp(y, 0, p.h - 1) * p.w + ((x % p.w) + p.w) % p.w);
}

// Odległość do brzegu w komórkach, ujemna w nurcie. Sieć wektorowa wychodzi z grafu
// spływu, także na szwie długości. Łagodne zakola znikają na końcach wspólnych odcinków.
export function doRzeki(p, x, y) {
  let d = 1;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const ix = Math.round(x) + a, iy = Math.round(y) + b, i = komorka(p, ix, iy);
    const width = p.rzeki[i + 2] * 0.001;
    if (!width) continue;
    const u = p.rzeki[i] - 1, v = p.rzeki[i + 1] - 1;
    const t = clamp(((x - ix) * u + (y - iy) * v) / (u * u + v * v), 0, 1);
    const kod = p.rzeki[i + 3];
    const luk = mix((kod & 15) - 7, 7 - (kod >> 4), t) / 7;
    const meander = (luk + Math.sin(t * TAU) * 0.2) * t * (1 - t);
    const dx = x - ix - t * u + v * meander, dy = y - iy - t * v - u * meander;
    d = Math.min(d, Math.sqrt(dx * dx + dy * dy) - width);
  }
  return d;
}

export function probka(p, lon, lat, out = {}) {
  const x = fract(lon / TAU) * p.w - 0.5, y = (lat / Math.PI + 0.5) * p.h - 0.5;
  const ix = Math.floor(x), iy = Math.floor(y);
  const a = komorka(p, ix, iy), b = komorka(p, ix + 1, iy);
  const c = komorka(p, ix, iy + 1), d = komorka(p, ix + 1, iy + 1);
  const m = p.mapa, fx = fract(x), fy = fract(y);
  for (let k = 0; k < 4; k++) {
    out[k] = mix(mix(m[a + k], m[b + k], fx), mix(m[c + k], m[d + k], fx), fy);
  }
  const r = Math.cos(lat) * p.R;
  out.x = -Math.cos(lon) * r;
  out.y = Math.sin(lat) * p.R;
  out.z = Math.sin(lon) * r;
  out.brt = doRzeki(p, x, y);
  let falowanie = 0;
  for (let i = 0; i < SKALE.length; i++) {
    const l = SKALE[i];
    const n = szum(p.noise, out.x / l, out.y / l, out.z / l);
    falowanie += (0.28 - Math.abs(2 * n - 1)) * (0.19 * l ** 0.94);
  }
  const bank = smooth(0, BRZEG, out.brt);
  const relief = falowanie * out[3] * smooth(-90, 430, out[0]);
  out.teren = out[0] + relief * (0.1 + 0.9 * bank) - 24 * (1 - bank);
  out.h = Math.max(0, out.teren);
  return out;
}

// Kąt odległości punktu od osi kamery. Jedna siatka rozciąga się od stóp po dalszą
// stronę horyzontu, z podziałką logarytmiczną i stałą topologią podczas całego lotu.
export function zasieg(R, wys) {
  return Math.min(R * 1.76, 1.24 * R * Math.acos(R / (R + wys)) + Math.sqrt(2 * R * 12000));
}
export function pierscienie(katy, pasy) {
  const pozycje = new Float32Array(3 * (1 + katy * pasy));
  const indeks = new Uint32Array(3 * katy * (2 * pasy - 1));
  let j = 0;
  for (let k = 0; k < pasy; k++) for (let i = 0; i < katy; i++) {
    const a = 1 + k * katy + i, b = 1 + k * katy + ((i + 1) % katy);
    pozycje[3 * a] = Math.cos(TAU * i / katy);
    pozycje[3 * a + 1] = Math.sin(TAU * i / katy);
    pozycje[3 * a + 2] = (k + 1) / pasy;
    if (k) {
      indeks[j++] = a - katy; indeks[j++] = a; indeks[j++] = b;
      indeks[j++] = a - katy; indeks[j++] = b; indeks[j++] = b - katy;
    } else {
      indeks[j++] = 0; indeks[j++] = a; indeks[j++] = b;
    }
  }
  return { pozycje, indeks };
}
