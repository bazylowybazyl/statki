// Jedno pole wysokości na sferze. Współrzędne mapy jak w planetGenPlace, metr jest jednostką
// wszystkich odległości. Próbnik CPU wyznacza grunt dla kamery, wyboru punktów i korzeni roślin.
import { drainFlowDecode, drainFlowEncode, drainReceiver } from '../../src/3d/planetGen/planetGenDrainage.js';
import { decodeClimate, PLACE_M, PLACE_T } from '../../src/3d/planetGen/planetGenPlace.js';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const mix = (x, y, t) => x + (y - x) * t;
export const fract = x => x - Math.floor(x);
const hermite = t => t * t * (3 - 2 * t);
export const smooth = (a, b, x) => hermite(clamp((x - a) / (b - a), 0, 1));
export const SKALE = [18500, 8700, 3860, 1690, 752, 334, 147, 65, 29, 12.6, 5.5, 2.4, 1.05, 0.46, 0.2];
// Wysokości w metrach. Duże formy budują łańcuchy, drobne dodają
// żebra na zboczach. Nachylenie najmniejszych form stopniowo maleje.
export const AMPLITUDY = [1910, 1390, 585, 227, 98, 41, 18, 8, 3.4, 1.37, 0.53, 0.21, 0.084, 0.032, 0.012];
// Odbicie w płaszczyźnie o normalnej n zmienia kierunek każdej
// kolejnej siatki szumu. Macierz jest ortogonalna i samoodwrotna.
export const OSIE = SKALE.map((_, i) => {
  const a = i * 2.39996323 + 0.8, z = (i * 0.61803399 % 1) * 1.6 - 0.8;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
});
export const UDZIAL_DETALU = SKALE.map(l => 1 - smooth(95, 2700, l));
export const DOLINA = 0.24;
// Grań tylko na górnym ramieniu profilu. Doliny i mniejsze żebra
// zachowują znak szumu, bez powtarzanych załamań w każdym przejściu zera.
export const GRANIE = 2, SZCZYT = 0.315, LUK = 0.03, PION = 1.27;
export const kierunek = i => i < PASMO && i % 2 === 0 ? -1 : 1;
export const grzbiet = n => PION * (SZCZYT + 0.027 - Math.sqrt((SZCZYT - n) ** 2 + LUK * LUK));
export const N = 64;
// Granie wyłącznie w dużych pasmach. Wszystkie skale to pole gradientowe
// na czworościanach. Skośny układ współrzędnych ma okres 6N w osiach
// świata (skala 1/2, skos 1/3), wspólny z atlasem i pozostałymi oktawami.
// Amplituda skuteczna znormalizowanej oktawy wynosi około 0,27.
export const PASMO = 4, OKRES = N * 6, WZMOCNIENIE = 76;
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

// Losowe kierunki z RGB trzech niezależnych węzłów. Nieparzyste mnożniki
// przestawiają adresy w obrębie N³, żeby sąsiednie węzły nie dzieliły kanału.
function wklad(data, i, j, k, x, y, z) {
  const t = 0.5 - x * x - y * y - z * z;
  if (t <= 0) return 0;
  const a = 4 * ((i * 13 & (N - 1)) + N * ((j * 19 & (N - 1)) + N * (k * 23 & (N - 1))));
  const g = x * (data[a] * (2 / 255) - 1) + y * (data[a + 1] * (2 / 255) - 1) + z * (data[a + 2] * (2 / 255) - 1);
  return t * t * t * t * g;
}

export function stok(data, x, y, z) {
  const skos = (x + y + z) / 6;
  const a = x * 0.5 + skos, b = y * 0.5 + skos, c = z * 0.5 + skos;
  const i = Math.floor(a), j = Math.floor(b), k = Math.floor(c);
  const fx = a - i, fy = b - j, fz = c - k, s = (fx + fy + fz) / 6;
  const u = fx - s, v = fy - s, w = fz - s;
  const xy = +(fx >= fy), yz = +(fy >= fz), zx = +(fz > fx);
  const ix = Math.min(xy, 1 - zx), iy = Math.min(yz, 1 - xy), iz = Math.min(zx, 1 - yz);
  const jx = Math.max(xy, 1 - zx), jy = Math.max(yz, 1 - xy), jz = Math.max(zx, 1 - yz);
  return WZMOCNIENIE * (wklad(data, i, j, k, u, v, w)
    + wklad(data, i + ix, j + iy, k + iz, u - ix + 1 / 6, v - iy + 1 / 6, w - iz + 1 / 6)
    + wklad(data, i + jx, j + jy, k + jz, u - jx + 1 / 3, v - jy + 1 / 3, w - jz + 1 / 3)
    + wklad(data, i + 1, j + 1, k + 1, u - 0.5, v - 0.5, w - 0.5));
}

export function przygotujPole(d, R, seed) {
  const { width: w, height: h, heightM: m, data } = d;
  const mapa = new Float32Array(4 * w * h), rzeki = new Uint8Array(mapa.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = 4 * i;
    const dx = Math.abs(m[i + (x ? -1 : w - 1)] - m[i + (x === w - 1 ? 1 - w : 1)]);
    const dy = Math.abs(m[i - (y ? w : 0)] - m[i + (y === h - 1 ? 0 : w)]);
    // Poziom morza, dna dolin i przedgórza zachowują wysokość z mapy spływu.
    mapa[j] = m[i] + Math.max(0, m[i] - 1250) * 0.35;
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

// `skala` > 0 (wysokość kamery nad gruntem): dodatkowo `out.gladka`, czyli grunt bez nierówności
// mniejszych niż ta wysokość. Kamera trzyma się jej, żeby nie jechać po każdym garbie.
export function probka(p, lon, lat, out = {}, skala = 0) {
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
  const bank = smooth(0, BRZEG, out.brt), dolina = smooth(0, DOLINA, out.brt);
  const skalisty = smooth(400, 2900, out[0]);
  const pasmo = (0.036 + 0.22 * out[3] + 0.82 * skalisty) * smooth(-60, 780, out[0]) * dolina;
  const grunt = (0.27 + 0.66 * out[3]) * smooth(-12, 72, out[0]) * bank;
  let falowanie = 0, drobne = 0;
  for (let i = 0; i < SKALE.length; i++) {
    const l = SKALE[i], os = OSIE[i];
    const t = 2 * (out.x * os[0] + out.y * os[1] + out.z * os[2]);
    const a = (out.x - t * os[0]) / l, b = (out.y - t * os[1]) / l, c = (out.z - t * os[2]) / l;
    const rzezba = kierunek(i) * stok(p.noise, a, b, c);
    const n = i < GRANIE ? grzbiet(rzezba) : rzezba;
    const f = n * AMPLITUDY[i] * mix(pasmo, grunt, UDZIAL_DETALU[i]);
    falowanie += f;
    if (skala > 0) drobne += f * (1 - smooth(skala, 4 * skala, l));
  }
  const wciecie = (1 - dolina) * Math.min(Math.max(0, out[0]) * 0.22, 38 + 275 * skalisty) + 12 * (1 - bank);
  out.teren = out[0] + falowanie - wciecie;
  out.h = Math.max(0, out.teren);
  out.gladka = Math.max(0, out.teren - drobne);
  return out;
}

// Siatka gruntu: KATY wycinków × PASY pierścieni. Odstęp pierścieni rośnie z odległością,
// więc oktawa rzeźby wchodzi do kształtu dopiero, gdy na jej komórkę przypada dość wierzchołków
// (PROBEK_MIN…PROBEK_PELNA). Drobniejsze oktawy niesie światło liczone w pikselu (planeta.js).
// Bez tego ślizgająca się pod kamerą siatka odtwarza przy każdym ruchu inny kształt.
export const KATY = 768, PASY = 640, PROBEK_MIN = 3, PROBEK_PELNA = 6;
// Grań (załamanie |2n − 1|) zaokrąglona na szerokość GRAN odstępów siatki.
export const GRAN = 1.2;
export function odstepSiatki(odleglosc, start, log) {
  return Math.max((odleglosc + start) * log / PASY, odleglosc * TAU / KATY);
}
export function wagaOktawy(l, odstep) {
  return smooth(PROBEK_MIN * odstep, PROBEK_PELNA * odstep, l);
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
