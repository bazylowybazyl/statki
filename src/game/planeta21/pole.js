// Jedno pole wysokości na sferze. Współrzędne mapy jak w planetGenPlace, metr jest jednostką
// wszystkich odległości. Próbnik CPU wyznacza grunt dla kamery, wyboru punktów i korzeni roślin.
import { dalej, dorzecza, fazaZakola, zakole, skret, STREFA } from './dorzecza.js';
export { PROG } from './dorzecza.js';
import { decodeClimate, PLACE_M, PLACE_T } from '../../data/formatTerenu.js';
import { BRZEG_JEZIOR, DNO_POMIARU, SPADEK_JEZIOR, wysokoscRzezby } from './rzezbaPomiaru.js';
import { wysokoscGor } from './goryPomiaru.js';
import { kratery, silaKraterow } from './kratery.js';
import { probkaRegolitu } from './regolit.js';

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

// Wiatr z zachodu. Pamięć ostatnich wysokich pasm maleje z drogą
// powietrza, nad oceanem znacznie szybciej. Drugi obrót domyka południk.
function sucheKrainy({ w, h, R, mapa, noise, rzeki }, doplyw) {
  const cien = new Float32Array(w * h), suche = new Uint8Array(mapa.length);
  for (let y = 1; y < h - 1; y++) {
    const krok = TAU * R / w * Math.cos(Math.PI * ((y + 0.5) / h - 0.5));
    const lad = Math.exp(-krok / 940000), morze = Math.exp(-krok / 94000);
    let gora = 0;
    for (let x = 0; x < 2 * w; x++) {
      const i = y * w + x % w, z = mapa[4 * i];
      gora = Math.max(z, gora * (z > 0 ? lad : morze));
      cien[i] = smooth(180, 2360, gora - z);
    }
  }
  // Zmiana kierunku wiatru w obrębie pasa. Rozmycie w poprzek
  // równoleżnika usuwa smugi za pojedynczym szczytem.
  const zasieg = Math.min(20, Math.ceil(175000 * h / (Math.PI * R)));
  for (let y = 1; y < h - 1; y++) {
    const lat = Math.PI * ((y + 0.5) / h - 0.5), r = R * Math.cos(lat), py = R * Math.sin(lat);
    for (let x = 0; x < w; x++) {
      const i = y * w + x, j = 4 * i, z = mapa[j], t = mapa[j + 1], m = mapa[j + 2];
      if (z <= 0 || z >= 3200 || m >= 0.61 || t <= 0.22) continue;
      let osloniete = 0;
      for (let k = -zasieg; k <= zasieg; k++)
        osloniete += cien[i + clamp(k, -y, h - 1 - y) * w] * (zasieg + 1 - Math.abs(k));
      osloniete /= (zasieg + 1) ** 2;
      const lon = TAU * (x + 0.5) / w, px = -r * Math.cos(lon), pz = r * Math.sin(lon);
      const prowincja = stok(noise, px / 390000, py / 390000, pz / 390000);
      const rejon = stok(noise, pz / 135000, px / 135000, py / 135000);
      const pole = stok(noise, px / 49000, pz / 49000, py / 49000);
      const deficyt = m - osloniete * 0.147 * (1 - smooth(0.403, 0.506, m))
        + 0.069 * prowincja + 0.056 * rejon + 0.033 * pole;
      const susza = (1 - smooth(0.268, 0.462, deficyt)) * smooth(0.22, 0.49, t)
        * (1 - smooth(1470, 3200, z));
      if (!susza) continue;
      // W obniżeniach odkłada się piasek. Skraje wyżyn pozostają skaliste.
      const osad = 0.55 + prowincja * 0.59 - rejon * 0.85 + pole * 0.46 - 0.32 * smooth(980, 1950, z);
      const zachod = mapa[j + 4 * (x === 0 ? w - 1 : -1)], wschod = mapa[j + 4 * (x === w - 1 ? 1 - w : 1)];
      const niecka = (mapa[j - 4 * w] + mapa[j + 4 * w] + zachod + wschod) * 0.25 - z;
      const dno = rejon + pole * 0.62 + clamp(niecka / 330, -0.3, 0.25);
      suche[j] = Math.round(susza * 255);
      suche[j + 1] = Math.round(smooth(0.09, 0.82, osad) * 255);
      suche[j + 2] = Math.round(smooth(0.37, 0.85, dno) * (1 - smooth(1130, 1550, z)) * 255);
      // 255 w kanale odcienia oznacza źródło w piaszczystej niecce.
      // Omijamy koryta i ujścia bez własnego odcinka odpływu.
      const zrodlo = susza > 0.88 && osad > 0.71 && niecka > 0 && z > 120 && z < 1500
        && !rzeki[j + 2] && !doplyw[i] && stok(noise, px / 24100, py / 24100, pz / 24100) > 0.385;
      suche[j + 3] = zrodlo ? 255 : Math.round(smooth(-0.49, 0.52, prowincja + 0.56 * pole) * 254);
    }
  }
  return suche;
}

// Południowy lądolód ma łagodne wnętrze, poprzeczne pasmo wychodni
// i wąski półwysep. Wypiętrzamy tylko zimne dno, poza siecią spływu.
function kontynent(mapa, j, x, y, z, R, szum) {
  const u = x / R, v = z / R;
  const szelf = stok(szum, x / 593000, y / 593000, z / 593000);
  const zalew = stok(szum, x / 209000, z / 209000, y / 209000);
  const skala = stok(szum, z / 73100, y / 73100, x / 73100);
  const d = 0.284 - Math.sqrt(((u + 0.012) * 0.94) ** 2 + ((v - 0.019) * 1.15) ** 2);
  const polwysep = 0.038 - Math.sqrt(((u - 0.273) * 0.23) ** 2 + (v + 0.099 + 0.04 * Math.sin(u * 15)) ** 2);
  const brzeg = Math.max(d + szelf * 0.127, polwysep) + zalew * 0.036 + skala * 0.018;
  if (brzeg <= -0.058) return;
  const gran = 1 - smooth(0, 0.053, Math.abs(u - v * 0.61 - 0.029 + szelf * 0.067 + zalew * 0.021));
  const zeby = smooth(0.01, 0.11, brzeg) * (1 - smooth(0.1, 0.21, brzeg)) * smooth(-0.15, 0.32, zalew + skala);
  const masyw = Math.max(gran, zeby) * smooth(0, 0.044, brzeg);
  const wysokosc = 92 + smooth(0, 0.24, brzeg) * (1860 + 500 * szelf)
    + masyw * (1690 + 1430 * skala + zalew * 660);
  const h = mix(-120, wysokosc, smooth(-0.005, 0.005, brzeg));
  const grunt = mix(mapa[j], h, smooth(-0.058, -0.002, brzeg));
  if (grunt <= mapa[j]) return;
  mapa[j] = grunt;
  mapa[j + 1] -= Math.max(0, grunt) * 0.00013;
  mapa[j + 3] = 0.047 + masyw * 0.95;
}

// Odchyłka temperatury wygina granicę zamarzania na obu półkulach.
function chlodneKrainy({ w, h, R, mapa, noise: szum, rzeki, suche }, doplyw) {
  for (let y = 0; y < h - 1; y++) {
    const lat = ((y + 0.5) / h - 0.5) * Math.PI, sin = Math.sin(lat), r = R * Math.cos(lat);
    const pas = smooth(0.65, 0.86, Math.abs(sin)) * (1 - smooth(0.968, 1, Math.abs(sin)));
    if (!pas) continue;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, j = 4 * i;
      const lon = TAU * (x + 0.5) / w, a = -r * Math.cos(lon), b = R * sin, c = r * Math.sin(lon);
      if (sin < -0.87 && mapa[j] < 0 && mapa[j + 1] < 0 && !rzeki[j + 2] && !doplyw[i]) {
        kontynent(mapa, j, y ? a : 0, y ? b : -R, y ? c : 0, R, szum);
      }
      if (!y) continue;
      const z = mapa[j];
      const prad = stok(szum, a / 690000, c / 690000, b / 690000);
      const zatoka = stok(szum, b / 231000, a / 231000, c / 231000);
      const dryf = stok(szum, c / 75000, b / 75000, a / 75000);
      mapa[j + 1] += pas * (0.154 * prad + 0.084 * zatoka + 0.042 * dryf);
      // W chłodnych, wilgotnych zagłębieniach wykorzystujemy ten sam znacznik
      // jeziora i poziom lustra co dla oazy. Kanał suszy pozostaje zerem.
      if (mapa[j + 1] < 0.025 || mapa[j + 1] > 0.235 || mapa[j + 2] < 0.52 ||
          z < 40 || z > 710 || rzeki[j + 2] || doplyw[i] || suche[j] || dryf < 0.08) continue;
      const lewo = j + (x ? -4 : 4 * (w - 1)), prawo = j + (x + 1 < w ? 4 : -4 * (w - 1));
      const prog = Math.min(mapa[lewo], mapa[prawo], mapa[j - 4 * w], mapa[j + 4 * w]);
      if (prog >= z - 24 && stok(szum, a / 12700, b / 12700, c / 12700) > 0.18) suche[j + 3] = 255;
    }
  }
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
  }
  const poziomy = dorzecza(d, mapa, rzeki);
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
  const p = { w, h, R, mapa, rzeki, poziomy, noise: szum3D(seed) };
  p.suche = sucheKrainy(p, doplyw);
  chlodneKrainy(p, doplyw);
  return p;
}

function komorka(p, x, y) {
  return 4 * (clamp(y, 0, p.h - 1) * p.w + ((x % p.w) + p.w) % p.w);
}

// Siew kamieni. W zwykłym korycie bank, piarg, dolina i waga lądu
// wynoszą zero. Przy braku lodu, oazy i jeziora wysokość jest więc
// dokładnie lustrem D8. Pozostałe punkty wymagają pełnej próbki.
export function lustroKoryta(p, lon, lat, s) {
  if (p.jeziora || Math.abs(Math.sin(lat)) >= 0.67) return false;
  const x = fract(lon / TAU) * p.w - 0.5, y = (lat / Math.PI + 0.5) * p.h - 0.5;
  if (p.suche[komorka(p, Math.round(x), Math.round(y)) + 3] === 255) return false;
  const r = Math.cos(lat) * p.R;
  s.x = -Math.cos(lon) * r; s.y = Math.sin(lat) * p.R; s.z = Math.sin(lon) * r;
  const d = doRzeki(p, x, y, s);
  if (d > 0 || s.spadek <= 0) return false;
  s.rzeka = s.brt = d;
  s.teren = s.lustro;
  s.h = Math.max(0, s.lustro);
  s.jezioro = 1;
  s.lodowiec = s.tundra = s.snieg = 0;
  return true;
}

// Górne ograniczenie suszy przed pełnym próbkowaniem dla dwóch
// pustynnych partii. Interpolacja nie przekroczy maksimum narożników.
export function mozeBycSucho(p, lon, lat) {
  if (p.profil?.regolit) return true;
  const i = Math.floor(fract(lon / TAU) * p.w - 0.5);
  const j = Math.floor((lat / Math.PI + 0.5) * p.h - 0.5);
  const q = p.suche;
  return Math.max(q[komorka(p, i, j)], q[komorka(p, i + 1, j)],
    q[komorka(p, i, j + 1)], q[komorka(p, i + 1, j + 1)]) > 0.25 * 255;
}

// Czy przy tym miejscu może rosnąć trawa, las albo krzewinka. Fałsz tylko tam, gdzie okoliczne komórki nie mają
// wilgoci, wody, stromych ścian ani chłodu, więc `zasiej` i tak odrzuciłby każdą roślinę. Bez progów kanionu
// w profilu (Planeta 21) kępy trawy mogą stać na każdej pustyni i odpowiedź brzmi zawsze tak.
export function mozeBycZielono(p, lon, lat) {
  if (p.profil?.regolit) return false;
  const progi = p.profil?.kaniony;
  if (!progi || Math.abs(Math.sin(lat)) > 0.65) return true;
  // Największy płat ma mniej niż 0,06 komórki od środka do brzegu. Rzekę szuka się o komórkę dalej, jak w `doRzeki`.
  const X = fract(lon / TAU) * p.w - 0.5, Y = (lat / Math.PI + 0.5) * p.h - 0.5, z = 0.1;
  for (let y = Math.floor(Y - z); y <= Math.floor(Y + z) + 1; y++) for (let x = Math.floor(X - z); x <= Math.floor(X + z) + 1; x++) {
    const k = komorka(p, x, y);
    if (p.mapa[k + 2] > 0.17 || p.mapa[k + 3] > progi[0] || p.jeziora?.[k / 4] || p.suche[k + 3] === 255) return true;
  }
  for (let y = Math.round(Y - z) - 1; y <= Math.round(Y + z) + 1; y++) for (let x = Math.round(X - z) - 1; x <= Math.round(X + z) + 1; x++) {
    if (p.rzeki[komorka(p, x, y) + 2]) return true;
  }
  return false;
}

// Odległość do brzegu w komórkach, ujemna w nurcie. Sieć wektorowa wychodzi z grafu
// spływu, także na szwie długości. Łagodne zakola znikają na końcach wspólnych odcinków.
export function doRzeki(p, x, y, s) {
  let d = 1, odcinek = -1, postep = 0, szer = 0;
  if (s) s.lustro = s.spadek = s.nurtE = s.nurtN = s.zrodlo = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const ix = Math.round(x) + a, iy = Math.round(y) + b, i = komorka(p, ix, iy);
    const width = p.rzeki[i + 2];
    if (!width) continue;
    const u = p.rzeki[i] - 1, v = p.rzeki[i + 1] - 1;
    const t = clamp(((x - ix) * u + (y - iy) * v) / (u * u + v * v), 0, 1);
    const meander = zakole(p.rzeki[i + 3], t, fazaZakola(i / 4, p.w));
    const dx = x - ix - t * u + v * meander, dy = y - iy - t * v - u * meander;
    const koniec = p.rzeki[4 * dalej(p, i / 4) + 2] || width;
    const oczko = (p.rzeki[i + 3] & 15) === 15 ? 3.3 * (1 - smooth(0.001, 0.009, t)) : 0;
    const promien = mix(width, koniec, smooth(0, 1, t)) + oczko;
    const brzeg = Math.sqrt(dx * dx + dy * dy) - promien * 0.001;
    if (brzeg <= d) { d = brzeg; odcinek = i; postep = t; szer = promien; }
  }
  // Opcjonalny wynik do siewu na brzegu, w tych samych jednostkach co v.nurt.w.
  if (s?.promienNurtu !== undefined) s.promienNurtu = szer * 0.001;
  if (d < STREFA) {
    if (!s) {
      const lon = (x + 0.5) * TAU / p.w, lat = ((y + 0.5) / p.h - 0.5) * Math.PI;
      const r = Math.cos(lat) * p.R;
      s = { x: -Math.cos(lon) * r, y: Math.sin(lat) * p.R, z: Math.sin(lon) * r };
    }
    const i = odcinek / 4, j = dalej(p, i), t = postep;
    const u = p.rzeki[odcinek] - 1, v = p.rzeki[odcinek + 1] - 1;
    const k = skret(p.rzeki[odcinek + 3], t, fazaZakola(i, p.w));
    const e = (u - v * k) * Math.cos(Math.PI * ((y + 0.5) / p.h - 0.5)), n = v + u * k;
    const dl = Math.sqrt(e * e + n * n);
    s.nurtE = e / dl;
    s.nurtN = n / dl;
    s.zrodlo = (p.rzeki[odcinek + 3] & 15) === 15 ? 1 - smooth(0.006, 0.022, t) : 0;
    s.spadek = (1 - s.zrodlo) * (p.poziomy[i] - p.poziomy[j]) / (dl * Math.PI * p.R / p.h);
    s.lustro = mix(p.poziomy[i], p.poziomy[j], t * (1 - s.zrodlo));
    // Rozszerzenia koryta nie przesuwają osi, z której płynie woda.
    const waga = 1 - smooth(0.012, 0.047, d);
    for (let l = 6; l <= 8 && waga; l += 2) {
      const a = OSIE[l], skala = SKALE[l], r = 2 * (s.x * a[0] + s.y * a[1] + s.z * a[2]);
      const plama = szum(p.noise, (s.x - r * a[0]) / skala, (s.y - r * a[1]) / skala, (s.z - r * a[2]) / skala);
      d += (plama - 0.5) * waga * (l === 6 ? Math.min(0.00087 * szer, 0.004) : Math.min(0.00046 * szer, 0.00095));
    }
  }
  return d;
}

// Pole wiatru w przestrzeni planety. Każda rodzina wydm ma odrobinę
// inny kierunek. Faza na GPU jest liczona względem stóp kamery w double.
export const WYDMY = [
  { i: 2, os: [0.73, 0.21, 0.65], okres: 1920, wysokosc: 165 },
  { i: 4, os: [0.58, -0.67, 0.49], okres: 351, wysokosc: 19 },
  { i: 6, os: [0.47, 0.45, 0.76], okres: 67, wysokosc: 2.4 }
];
// Poprzeczne grzbiety według Directed Desert (IDNN Productions, MIT,
// public/licencje/directed-desert.txt). Podłoże zachowuje skalę planety.
// Proporcja H/L i szerokość zsypu ustalają maksymalny spadek samego
// profilu na 1,5 H / (L · zsyp), czyli około tan(33°).
export const POPRZECZNE = [
  WYDMY[0],
  { i: 4, os: [0.59, 0.28, 0.76], okres: 480, wysokosc: 46, zsyp: 0.22, ugiecie: 5.4 },
  { i: 6, os: [0.47, 0.49, 0.737], okres: 40, wysokosc: 3.8, zsyp: 0.22, ugiecie: 8.1 }
];
export const wydmyPola = p => p.profil?.pustynia ? POPRZECZNE : WYDMY;

export function wydmaPoprzeczna(w, faza, duze, male) {
  const f = fract((faza + w.ugiecie * duze + 1.65 * male) / TAU);
  const t = Math.min(f / w.zsyp, (1 - f) / (1 - w.zsyp));
  const piasek = smooth(-0.25, 0.26, duze + 0.62 * male);
  return (1 - t * t * (3 - 2 * t)) * (0.18 + 0.82 * piasek);
}
export const ZMARSZCZKI = { os: [0.66, 0.32, 0.68], okres: 0.31 };
export const fazaWiatru = (s, w) => TAU * fract((s.x * w.os[0] + s.y * w.os[1] + s.z * w.os[2]) / w.okres);

// Lustro reliefu z pustyniaTSL.js. Rozciągnięta dowietrzna, stromy
// stok za granią. Dwa różne pola uginają i rozrywają linię grzbietu.
export function wydma(faza, duze, male) {
  const a = faza + 9.2 * duze + 2.5 * male;
  const kat = a + 0.46 * (1 - Math.cos(a));
  const profil = 1.06 - Math.sqrt(0.0036 + 0.5 * (1 - Math.cos(kat)));
  return profil * (0.025 + 0.975 * smooth(-0.26, 0.245, duze + 0.68 * male));
}

// Ta sama erozja poszerza dolinę i zatoki jezior. Jednostką jest
// komórka mapy spływu. Wąski pas przy nurcie pozostaje nienaruszony.
function erozja(p, s) {
  let e = 0;
  for (let i = 3; i <= 6; i++) {
    const os = OSIE[i], t = 2 * (s.x * os[0] + s.y * os[1] + s.z * os[2]), l = SKALE[i];
    e += WAGI_EROZJI[i - 3] * stok(p.noise, (s.x - t * os[0]) / l, (s.y - t * os[1]) / l, (s.z - t * os[2]) / l);
  }
  return e;
}
export const WAGI_EROZJI = [0.038, 0.019, 0.008, 0.003];

// Ostańce z odporną ławicą piaskowca. Od szerokiego stożka u podnóża
// przez półki i urwisko po czapę. Te same progi i oktawy w TSL.
export const ZEBRA = [0.49, 1, 0.385, 0.208, 0.087, 0.034];
export const LAWICE = [
  [0.085, 0.52, 124], [0.308, 0.373, 14], [0.414, 0.454, 19],
  [0.475, 0.553, 190], [0.562, 0.60, 21], [0.724, 0.768, 51]
];
export function wysokoscStoliwa(pole) {
  let z = 0;
  for (let i = 0; i < LAWICE.length; i++) {
    const prog = LAWICE[i];
    z += prog[2] * smooth(prog[0], prog[1], pole);
  }
  return z;
}

// Nierówna krawędź paku, bryły lodu i łagodniejsze garby pokrywy.
// Każda skala wykorzystuje już pobraną oktawę ZANIM złożymy z niej grań.
export const PAK = [0.087, 0.057, 0.043, 0.031, 0.019, 0.012, 0.008];
export const BRYLA = [0.41, 1, 0.56, 0.30, 0.13];
export const ZASPA = [2.4, 1.3, 0.68, 0.39, 0.18, 0.09, 0.035];
export const ZBOCZE = [0.45, 0.71, 0.82, 0.43, 0.26, 0.139, 0.069, 0.027, 0.011];

// Lustro polarneTSL.js. Wysokość skały pod morzem, wierzch paku
// i poziom wody są rozłączne. Do lądowania służy najwyższy z trzech.
function terenPolarny(s, pas, sinLat, pak, bryla, zaspa, zbocze, skala, drobne, zGraniami = true) {
  const t = s[1], z = s[0], koryto = s.rzeka;
  const wybrzeze = pas * (1 - smooth(230, 630, z)) * smooth(-140, 50, z) * (1 - smooth(0.18, 0.31, t));
  const bok = koryto * (1 + 0.52 * clamp(zbocze, -0.91, 1.28));
  const wnetrze = 1 - smooth(0.065, 0.133, bok);
  s.fiord = wybrzeze * wnetrze;
  const niecka = pas * smooth(275, 840, z) * (1 - smooth(-0.066, 0.081, t));
  s.lodowiec = niecka * (1 - smooth(0.029, 0.137, bok));
  const prog = (wybrzeze + niecka) * (1 - wnetrze) * (1 - smooth(0.141, 0.44, koryto));
  const sciana = prog * (265 + smooth(-0.51, 0.71, zbocze) * 655 + zbocze * 157);
  s.teren += sciana - (Math.max(0, z) + 115) * s.fiord + s.lodowiec * (126 + 24 * zbocze + 4 * zaspa);
  const wysokie = zGraniami ? smooth(460, 1810, z) * smooth(0.16, 0.75, s[3]) * smooth(0.08, 0.19, koryto) : 0;
  const krawedz = 0.085 - 0.61 * zbocze - 0.102 * bryla;
  const gran = pas * Math.max(prog * 0.48, wysokie) * 417
    * (0.32 - Math.sqrt(krawedz * krawedz + 0.0004) + 0.174 * bryla);
  s.teren += gran;
  if (skala) drobne += gran * (1 - smooth(skala, 4 * skala, SKALE[4]));
  const temperatura = t - (s.teren - z + Math.max(0, z - 1250) * (0.35 / 1.35)) * 0.00016;
  const lad = pas * smooth(0, 15, s.teren);
  const wilgoc = (s[2] - 0.58) * 0.086;
  s.snieg = lad * (1 - smooth(-0.061, 0.061, temperatura - wilgoc));
  s.tundra = (lad - s.snieg) * (1 - smooth(0.206, 0.334, temperatura)) * (1 - s.lodowiec);
  const brzeg = pas * (1 - smooth(-12, 0, s.teren));
  const mroz = -t + pak - smooth(0.88, 0.94, -sinLat) * 0.205;
  const szelf = brzeg * smooth(-0.07, 0.023, mroz) * (1 - smooth(0.106, 0.24, mroz));
  s.kra = brzeg * smooth(0.057, 0.11, mroz);
  s.goraLodowa = szelf * (smooth(0.435, 0.581, bryla) * 11 + smooth(0.573, 0.655, bryla) * 59
    + smooth(0.651, 0.99, bryla) * 22);
  const pokrywa = s.kra * Math.max(0.28, 2.4 + zaspa);
  s.h = Math.max(s.teren, pokrywa + s.goraLodowa);
  s.gladka = skala ? Math.max(s.teren - drobne, mix(pokrywa, s.kra * 2.4, smooth(2, 80, skala))
    + s.goraLodowa * (1 - smooth(65, 334, skala))) : s.h;
}

export function krajobrazPolarny(s) {
  if (s.goraLodowa > 5) return 'Góra lodowa';
  if (s.kra > 0.5) return s[1] < -0.19 ? 'Czapa polarna' : 'Pak lodowy';
  if (s.fiord > 0.52 && s.teren <= 0) return 'Fiord';
  if (s.lodowiec > 0.48) return 'Lodowiec';
  if (s.jezioro < 0 && s.susza === 0) return 'Jezioro polodowcowe';
  if (s.snieg > 0.54) return s.y < 0 && s[1] < -0.19 ? 'Lądolód' : 'Pokrywa śnieżna';
  if (s.tundra > 0.34 && s.brt >= 0) return 'Tundra';
  return '';
}

// `skala` > 0 (wysokość kamery nad gruntem): dodatkowo `out.gladka`, czyli grunt bez nierówności
// mniejszych niż ta wysokość. Kamera trzyma się jej, żeby nie jechać po każdym garbie.
// Oktawy 2–8 [m] przy poziomie morza. Na płaskim szelfie Marsa same warstwice pomiaru dają gładkie „bąble”.
export const LINIA_BRZEGU = [8, 6, 4.2, 2.9, 1.9, 1.2, 0.7];

export function probka(p, lon, lat, out = {}, skala = 0) {
  if (p.profil?.regolit) return probkaRegolitu(p, lon, lat, out, skala);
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
  out.rzeka = out.brt = doRzeki(p, x, y, out);
  const pomiar = p.rzezba, amplitudy = p.amplitudy ?? AMPLITUDY;
  if (pomiar) {
    // Pomiar gęstszy niż pole. Przy rzece zostaje pole, bo z niego pochodzą poziomy koryt.
    const z = wysokoscRzezby(pomiar, x, y) + (p.gory ? wysokoscGor(p.gory, (x + 0.5) / p.w, (y + 0.5) / p.h) : 0);
    out[0] = mix(out[0], z + Math.min(0, out[0] + DNO_POMIARU) * smooth(-DNO_POMIARU / 2, -DNO_POMIARU, z),
      smooth(STREFA, 0.75, out.rzeka));
  }
  const bank = smooth(0, BRZEG, out.brt), dolina = smooth(0, DOLINA, out.brt);
  const skalisty = smooth(400, 2900, out[0]);
  const q = p.suche;
  const punkt = (fy < 0.5 ? (fx < 0.5 ? a : b) : (fx < 0.5 ? c : d));
  out.jezioro = 1;
  out.susza = out.piasek = out.skalna = out.sol = out.oaza = out.kanion = 0;
  if ((q[a] | q[b] | q[c] | q[d]) || q[punkt + 3] === 255) {
    for (let k = 0; k < 3; k++) {
      const v = mix(mix(q[a + k], q[b + k], fx), mix(q[c + k], q[d + k], fx), fy) / 255;
      if (k === 0) out.susza = v * smooth(10, 110, out[0]);
      if (k === 1) out.piasek = v;
      if (k === 2) out.sol = v;
    }
    const suchy = smooth(0.34, 0.91, out.susza);
    const zrodlo = q[punkt + 3] === 255;
    const e = zrodlo || (suchy > 0 && out.brt < 0.15) ? erozja(p, out) : 0;
    out.sol = smooth(0.51, 0.87, out.sol) * suchy * dolina;
    out.piasek = smooth(0.13, 0.90, out.piasek) * suchy * dolina * (1 - out.sol);
    // Na suchym wybrzeżu wiatr gromadzi piasek także poniżej pasa
    // dużych wydm. Stoki mierzei wygasają przy wodzie oraz w dolinach.
    if (p.profil?.pustynia && out[0] < 160) {
      const lacha = smooth(0.025, 0.19, out.susza) * (1 - smooth(52, 160, out[0]));
      out.piasek = Math.max(out.piasek, 0.62 * lacha * dolina * (1 - out.sol));
    }
    out.skalna = suchy * (1 - out.sol) - out.piasek;
    if (p.profil?.pustynia) out.skalna = Math.max(0, out.skalna);
    out.kanion = out.skalna * smooth(0.018, 0.058, out.brt + e * smooth(0.009, 0.035, out.brt));
    const progi = p.profil?.kaniony;
    if (progi) out.kanion *= progi[2] * smooth(progi[0], progi[1], out[3]);
    if (zrodlo) {
      const dx = (fx - Math.round(fx)) * 1.32, dy = (fy - Math.round(fy)) * 0.77;
      out.jezioro = Math.min(1, Math.sqrt(dx * dx + dy * dy) - 0.037 - e * 0.87);
      out.brt = Math.min(out.brt, out.jezioro);
    }
    out.oaza = out.susza * (1 - smooth(0.006, 0.038, out.brt));
  }
  // Lustro przecina zmierzoną nieckę, więc brzeg jeziora idzie po jej warstwicy.
  let jez = 0;
  if (pomiar) {
    const j = p.jeziora, A = j[a / 4], B = j[b / 4], C = j[c / 4], D = j[d / 4], L = Math.max(A, B, C, D);
    if (L) {
      const pokrycie = mix(mix(Math.min(A, 1), Math.min(B, 1), fx), mix(Math.min(C, 1), Math.min(D, 1), fx), fy);
      jez = L - SPADEK_JEZIOR * (1 - smooth(0, 0.25, pokrycie));
      out.jezioro = clamp((out[0] - jez) / BRZEG_JEZIOR, -1, 1);
      out.brt = Math.min(out.rzeka, out.jezioro);
      out.oaza = out.susza * (1 - smooth(0.006, 0.038, out.brt));
    }
  }
  let gladkie = 1 - 0.92 * out.piasek - 0.99 * out.sol;
  const sucheRowniny = p.profil?.rowniny;
  if (sucheRowniny) gladkie *= 1 - sucheRowniny * smooth(0.34, 0.91, out.susza) * (1 - smooth(0.06, 0.42, out[3]));
  const kopula = smooth(0.91, 0.961, -out.y / p.R) * (1 - smooth(0.06, 0.78, out[3]));
  // Pomiar zawiera już całe masywy. Dodatkowe granie zależą od
  // jego lokalnej zmienności, także na wysokich płaskowyżach.
  const granie = p.graniePomiaru ? skalisty * (0.16 + 0.44 * out[3]) : skalisty;
  const pasmo = (0.036 + 0.22 * out[3] + 0.82 * granie) * smooth(-60, 780, out[0])
    * dolina * gladkie * (1 - kopula * 0.96);
  const piarg = mix(bank, smooth(0, 0.006, out.rzeka), skalisty);
  const grunt = (0.27 + 0.66 * out[3]) * smooth(-12, 72, out[0]) * piarg * gladkie;
  // Mnożnik z profilu planety jak przy `silaStolu` w planeta.js.
  const skalaStolu = smooth(0.26, 0.90, out.kanion) * smooth(0.05, 0.21, out.brt) * (p.profil?.stoliwa ?? 1);
  const pas = smooth(0.67, 0.836, Math.abs(out.y / p.R));
  let pak = 0, bryla = 0, zaspa = 0, zbocze = 0;
  // Siew trawy (`trawa.js`): `oktawy` zbiera wysokość każdej skali, `ileOktaw` pomija najdrobniejsze.
  const oktawy = out.oktawy, ile = out.ileOktaw ?? SKALE.length;
  let falowanie = 0, drobne = 0, duze = 0, masyw = 0, zebra = 0, szczeliny = 0;
  const linia = p.profil?.brzegi ? p.profil.brzegi * smooth(-70, -12, out[0]) * (1 - smooth(30, 120, out[0])) * bank : 0;
  for (let i = 0; i < ile; i++) {
    const l = SKALE[i], os = OSIE[i];
    const t = 2 * (out.x * os[0] + out.y * os[1] + out.z * os[2]);
    const a = (out.x - t * os[0]) / l, b = (out.y - t * os[1]) / l, c = (out.z - t * os[2]) / l;
    const rzezba = kierunek(i) * stok(p.noise, a, b, c);
    if (pas) {
      if (i < ZBOCZE.length) zbocze += ZBOCZE[i] * rzezba;
      if (i < PAK.length) pak += PAK[i] * rzezba;
      if (i >= 4 && i <= 8) bryla += BRYLA[i - 4] * rzezba;
      if (i >= 4 && i <= 10) zaspa += ZASPA[i - 4] * rzezba;
    }
    const n = i < GRANIE ? grzbiet(rzezba) : rzezba;
    const f = n * amplitudy[i] * mix(pasmo, grunt, UDZIAL_DETALU[i]);
    falowanie += f;
    if (oktawy) oktawy[i] = f;
    if (skala > 0) drobne += f * (1 - smooth(skala, 4 * skala, l));
    if (linia && i >= 2 && i <= 8) {
      const s = n * LINIA_BRZEGU[i - 2] * linia;
      falowanie += s;
      if (oktawy) oktawy[i] += s;
      if (skala > 0) drobne += s * (1 - smooth(skala, 4 * skala, l));
    }
    if (i === 0) masyw = rzezba;
    if (i >= 3 && i <= 8 && skalaStolu) {
      if (i <= 5) zebra += n * ZEBRA[i - 3];
      else szczeliny += n * ZEBRA[i - 3];
    }
    if (i >= 2 && i <= 7 && (out.piasek || out.kanion)) {
      if (i % 2 === 0) { duze = i === 2 ? n + 1.21 * masyw : n; continue; }
      const w = wydmyPola(p)[(i - 3) / 2];
      const sila = p.profil?.pustynia && i < 7 ? 0.12 + 0.88 * smooth(52, 160, out[0]) : 1;
      const piach = out.piasek ? (w.zsyp ? wydmaPoprzeczna(w, fazaWiatru(out, w), duze, n)
        : wydma(fazaWiatru(out, w), duze, n)) * w.wysokosc * out.piasek * sila : 0;
      falowanie += piach;
      if (skala > 0) drobne += piach * (1 - smooth(skala, 4 * skala, w.okres));
      if (i === 3 && out.kanion) {
        const warstwa = duze + n * 0.49;
        const stol = out.kanion * (212 + 156 * smooth(-0.25, 0.22, warstwa) + 210 * smooth(0.29, 0.50, warstwa));
        falowanie += stol;
        if (skala > 0) drobne += stol * (1 - smooth(skala, 4 * skala, w.okres));
      }
    }
  }
  const wciecie = (1 - dolina) * Math.min(Math.max(0, out[0]) * 0.22, 38 + 275 * skalisty) + 12 * (1 - bank);
  // Spękania przecinają pionową ścianę. Podnóże niesie tylko duże
  // skale, żeby w dalekiej siatce nie zapadało się pod głazami.
  out.stoliwo = skalaStolu ? skalaStolu * wysokoscStoliwa(zebra + szczeliny * smooth(0.31, 0.46, zebra)) : 0;
  falowanie += out.stoliwo;
  if (skala > 0) drobne += out.stoliwo * (1 - smooth(skala, 4 * skala, SKALE[4]));
  if (p.profil?.kratery) {
    const sila = silaKraterow(p.profil.kratery, out.susza, out.piasek, out[3], out.brt);
    out.kratery = 0;
    if (sila > 0) {
      drobne += kratery(p.noise, p.R, sila, skala, out);
      falowanie += out.kratery;
    }
  }
  let poziom = m[punkt] - 12, glebokosc = 0;
  if (p.jeziora && !pomiar) {
    // Jak w grunt() wierzchołków. Poziom dotyczy całego akwenu, tylko
    // pokrycie jest interpolowane. Na brzegu gładko wraca rzeźba lądu.
    const j = p.jeziora, A = j[a/4], B = j[b/4], C = j[c/4], D = j[d/4];
    if (A || B || C || D) {
      const brzeg = 0.5 - mix(mix(Math.min(A,1), Math.min(B,1), fx), mix(Math.min(C,1), Math.min(D,1), fx), fy);
      if (brzeg < out.jezioro) {
        poziom = Math.max(A, B, C, D);
        glebokosc = smooth(0, 0.25, -brzeg) * clamp(poziom - out[0] + 60, 60, 650);
        out.jezioro = brzeg;
        out.brt = Math.min(out.brt, brzeg);
      }
    }
  }
  // Pod lustrem i przy brzegu zostaje ułamek drobnej rzeźby, żeby linia wody nie była gładka.
  const poza = jez ? mix(0.15, 1, smooth(0.002, 0.107, out.jezioro)) : smooth(0.002, 0.107, out.jezioro);
  if (oktawy) for (let i = 0; i < ile; i++) oktawy[i] *= poza;
  const odRzeki = smooth(0, STREFA, out.rzeka);
  const skarpa = (3.2 + 55 * skalisty) * smooth(0, 0.0034 + 0.009 * skalisty, out.rzeka);
  const dno = mix(out.lustro + skarpa, out[0] - wciecie, odRzeki);
  out.teren = pomiar ? dno + falowanie * poza : mix(poziom, dno + falowanie, poza);
  out.h = Math.max(0, out.teren);
  out.gladka = Math.max(0, out.teren - drobne * poza);
  // Obraz i podwozie czytają h (lustro), wypór i wrak potrzebują dna.
  out.teren -= glebokosc;
  if (jez) {
    out.jezioro = clamp((out.teren - jez) / BRZEG_JEZIOR, -1, 1);
    out.brt = Math.min(out.rzeka, out.jezioro);
  }
  out.snieg = out.tundra = out.fiord = out.lodowiec = out.kra = out.goraLodowa = 0;
  if (pas) terenPolarny(out, pas, out.y / p.R, pak, bryla, zaspa, zbocze, skala, drobne * poza, !pomiar);
  if (jez) {
    out.h = Math.max(out.h, jez);
    out.gladka = Math.max(out.gladka, jez);
  }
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
