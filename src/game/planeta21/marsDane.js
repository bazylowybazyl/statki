// Mars w Sol i demie. Dane wysokości MOLA → wejście sceny planety (`przygotujPole`).
// Czysty moduł (bez three i DOM) — liczy przeglądarka przy starcie gry, dema i test w Node.
//
// Scena Planety 21 dostaje jedną siatkę: wysokość [m] nad poziomem morza, temperaturę, wilgotność i drzewo rzek
// policzone z wysokości. Tu wysokość pochodzi z pomiarów (MOLA), a klimat z tych samych reguł co dzisiejsza mapa
// Marsa w grze (`scripts/planety/mars.py`: ocean na −3900 m, zieleń od brzegów i równika, małe czapy).
import { computeDrainage } from '../../3d/planetGen/planetGenDrainage.js';
import { PLACE_M, PLACE_T } from '../../data/formatTerenu.js';
import { dalej } from './dorzecza.js';
import { stok } from './pole.js';

import { R_MARSA } from './uklad.js';
export { R_MARSA };
export const POZIOM_MORZA = -3900;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// Krawędzie mogą być odwrócone (a > b) — wtedy funkcja maleje.
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const koduj = (v, R) => clamp(Math.round((v - R.lo) / (R.hi - R.lo) * 255), 0, 255);
// `przygotujPole` podnosi nadwyżkę ponad 1250 m o 35% (góry Planety 21). Mars ma mieć wysokości z pomiaru,
// więc na wejściu nadwyżkę zmniejszamy o tyle samo.
const PROG_GOR = 1250, WZROST_GOR = 1.35;

/** Odległość od wody [km] — dwa przebiegi „chamfer” z krokiem poziomym skróconym o cos szerokości, zawinięte w długości. */
export function odlegloscOdWody(woda, w, h) {
  const d = new Float32Array(w * h).fill(1e9);
  const pion = Math.PI * R_MARSA / h / 1000;
  for (let i = 0; i < d.length; i++) if (woda[i]) d[i] = 0;
  for (let przebieg = 0; przebieg < 2; przebieg++) {
    for (let y = 0; y < h; y++) {
      const poziom = pion * Math.max(0.02, Math.cos(Math.PI * ((y + 0.5) / h - 0.5))), skos = Math.hypot(pion, poziom);
      for (let k = 0; k < w + 8; k++) {
        const x = k % w, i = y * w + x, l = y * w + (x + w - 1) % w;
        let v = Math.min(d[i], d[l] + poziom);
        if (y) v = Math.min(v, d[i - w] + pion, d[l - w] + skos, d[(y - 1) * w + (x + 1) % w] + skos);
        d[i] = v;
      }
    }
    for (let y = h - 1; y >= 0; y--) {
      const poziom = pion * Math.max(0.02, Math.cos(Math.PI * ((y + 0.5) / h - 0.5))), skos = Math.hypot(pion, poziom);
      for (let k = w + 7; k >= 0; k--) {
        const x = k % w, i = y * w + x, p = y * w + (x + 1) % w;
        let v = Math.min(d[i], d[p] + poziom);
        if (y < h - 1) v = Math.min(v, d[i + w] + pion, d[p + w] + skos, d[(y + 1) * w + (x + w - 1) % w] + skos);
        d[i] = v;
      }
    }
  }
  return d;
}

/**
 * Siatka z `scripts/planety/mars-siatka21.mjs` → wejście `przygotujPole` (kształt `baked.drainage` generatora planet).
 * `extra` niesie dane do dopasowania pola: odchylenie wysokości w komórce [m] i wysokość MOLA.
 */
export function siatkaMarsa(bufor, w, h, { bezSnieguZWysokosci = true } = {}) {
  const n = w * h;
  if (bufor.byteLength !== 3 * n) throw new Error(`Siatka Marsa ma ${bufor.byteLength} B, oczekiwano ${3 * n}.`);
  const mola = new Int16Array(bufor, 0, n), szorst = new Uint8Array(bufor, 2 * n, n);
  const heightM = new Int16Array(n), km = new Float32Array(n), woda = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const z = mola[i] - POZIOM_MORZA;
    km[i] = z / 1000;
    woda[i] = z <= 0 ? 1 : 0;
    heightM[i] = Math.round(z > PROG_GOR ? PROG_GOR + (z - PROG_GOR) / WZROST_GOR : z);
  }
  const odWody = odlegloscOdWody(woda, w, h);
  const temp = new Uint8Array(n), moist = new Uint8Array(n), opad = new Float32Array(n), odchylenie = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const szer = Math.abs((y + 0.5) / h * 180 - 90);
    // Ciepło do ~56° szerokości, małe czapy od ~76° (scena z orbity bieli ląd dopiero poniżej ~−0,15). Wysokość
    // nie chłodzi: na dzisiejszej mapie wyżyny i wulkany są gołe, a scena z temperatury robi śnieg i skalne granie.
    const t = 0.8 - 1.15 * smooth(56, 88, szer), cieplo = smooth(58, 18, szer);
    for (let x = 0; x < w; x++) {
      const i = y * w + x, sd = (szorst[i] / 4) ** 2;
      odchylenie[i] = sd;
      // Jak w mars.py: wilgoć od wody, ciepło od równika, chłód z wysokości, mniej na stromym.
      const wilgoc = Math.exp(-odWody[i] / 650) * 0.75 + Math.exp(-odWody[i] / 120) * 0.35;
      const nisko = smooth(2500, -2500, mola[i]), rowno = smooth(420, 110, sd);
      const zielen = (wilgoc * 0.7 + cieplo * 0.35) * nisko * (0.55 + 0.45 * rowno) * cieplo;
      const m = woda[i] ? 0.6 : 0.07 + 0.83 * clamp((zielen - 0.3) / 0.5, 0, 1);
      // Materiał gruntu odejmuje od temperatury 0,00016 na metr „wypiętrzenia” (wysokość − wysokość z siatki);
      // przy prawdziwych wysokościach Marsa dawało to śnieg od ~6 km. Dopasowanie oddaje tę różnicę z góry.
      const wypietrzenie = bezSnieguZWysokosci ? Math.max(0, km[i] * 1000 - heightM[i]) : 0;
      temp[i] = koduj(t + 0.00016 * wypietrzenie, PLACE_T);
      moist[i] = koduj(m, PLACE_M);
      opad[i] = 0.04 + 1.3 * m;
    }
  }
  const splyw = computeDrainage(km, opad, w, h, { seed: 21 });
  return {
    width: w, height: h, data: splyw.data, stats: splyw.stats, uniforms: [w, h, 1, 21], heightM, temp, moist,
    extra: { odchylenie, mola }
  };
}

/**
 * Dopasowanie pola do Marsa PO `przygotujPole`, przed budową sceny (tekstury powstają z `p.mapa` i `p.suche`):
 * - susza z wilgotności na każdej wysokości (scena sama robi pustynie tylko w cieniu opadowym gór i poniżej 3,2 km —
 *   na Marsie prawie cały ląd leży wyżej i jest suchy),
 * - piasek na równinach, skała tam, gdzie pomiar ma stromizny (odchylenie wysokości w komórce),
 * - szorstkość rzeźby z pomiaru zamiast z samej wysokości.
 * Bez dopasowania scena bierze wyżyny Marsa za pasma górskie Planety 21.
 */
export function dopasujPole(p, extra) {
  const { w, h, R, mapa, suche, noise } = p;
  let sucheKomorki = 0, lad = 0;
  for (let y = 1; y < h - 1; y++) {
    const lat = Math.PI * ((y + 0.5) / h - 0.5), r = R * Math.cos(lat), py = R * Math.sin(lat);
    for (let x = 0; x < w; x++) {
      const i = y * w + x, j = 4 * i, z = mapa[j];
      const sd = extra.odchylenie[i];
      mapa[j + 3] = clamp(0.06 + smooth(40, 520, sd) * 0.9, 0.06, 1);
      if (z <= 0) continue;
      lad++;
      const t = mapa[j + 1], m = mapa[j + 2];
      const lon = TAU * (x + 0.5) / w, px = -r * Math.cos(lon), pz = r * Math.sin(lon);
      const prowincja = stok(noise, px / 390000, py / 390000, pz / 390000);
      const rejon = stok(noise, pz / 135000, px / 135000, py / 135000);
      const pole = stok(noise, px / 49000, pz / 49000, py / 49000);
      const susza = (1 - smooth(0.2, 0.42, m + 0.05 * rejon)) * smooth(0.22, 0.49, t);
      if (susza * 255 < suche[j]) continue;
      if (suche[j + 3] === 255) continue;                      // źródło oazy albo jezioro sceny zostaje
      sucheKomorki++;
      suche[j] = Math.round(susza * 255);
      // Wydmy leżą na dnie wielkich kraterów i niecek, poza nimi tylko w kilku ergach. Resztę lądu
      // przykrywa kamienisty regolit (kratery i kamienie z profilu planety).
      const y0 = Math.max(0, y - 4) * w, y1 = Math.min(h - 1, y + 4) * w, xz = (x + w - 4) % w, xw = (x + 4) % w;
      const niecka = (mapa[4 * (y0 + x)] + mapa[4 * (y1 + x)] + mapa[4 * (y * w + xz)] + mapa[4 * (y * w + xw)]
        + mapa[4 * (y0 + xz)] + mapa[4 * (y0 + xw)] + mapa[4 * (y1 + xz)] + mapa[4 * (y1 + xw)]) / 8 - z;
      const dno = smooth(260, 640, niecka) * smooth(-0.08, 0.2, pole + 0.4 * rejon);
      const erg = smooth(0.56, 0.72, prowincja + 0.55 * rejon + 0.3 * pole);
      suche[j + 1] = Math.round((1 - smooth(70, 210, sd)) * Math.max(dno, erg) * 255);
      suche[j + 2] = 0;
      suche[j + 3] = Math.round(smooth(-0.49, 0.52, prowincja + 0.56 * pole) * 254);
    }
  }
  return { lad, sucheKomorki };
}

/** Długość wschodnia [°] → długość siatki (kolumna 0 = 180° W). */
export const lonSiatki = (stopnie) => (stopnie + 180) * Math.PI / 180;

/**
 * Rzeki tylko tam, gdzie na dzisiejszym Marsie może płynąć woda: od wilgotnych źródeł w dół do morza albo jeziora.
 * Sieć spływu z wysokości obejmuje też suche wyżyny, wulkany i lód, a scena wycina w nich koryta z wodą.
 */
export function rzekiMarsa(p) {
  const { w, h, mapa, rzeki, jeziora } = p, zostaje = new Uint8Array(w * h);
  let bylo = 0, jest = 0;
  for (let i = 0; i < zostaje.length; i++) {
    const j = 4 * i;
    if (!rzeki[j + 2]) continue;
    bylo++;
    if (mapa[j + 2] < 0.4 || mapa[j + 1] < 0.36 || mapa[j] > 5200) continue;
    for (let k = i; rzeki[4 * k + 2] && !zostaje[k] && !jeziora[k]; k = dalej(p, k)) zostaje[k] = 1;
  }
  const doplyw = new Uint8Array(w * h);
  for (let i = 0; i < zostaje.length; i++) if (zostaje[i]) doplyw[dalej(p, i)] = 1;
  for (let i = 0; i < zostaje.length; i++) {
    const j = 4 * i;
    if (!zostaje[i]) { rzeki[j + 2] = 0; continue; }
    jest++;
    if (!doplyw[i]) rzeki[j + 3] |= 15;                        // początek odcinka staje się źródłem
  }
  return { rzekiBylo: bylo, rzekiJest: jest };
}
