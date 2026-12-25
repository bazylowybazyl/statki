// Ziemia „zajechana” w prawdziwej skali. Plik `earth_lot.bin` (`scripts/planety/ziemia-lot.py`, wysokości ETOPO 2022)
// → wejście sceny planety (`przygotujPole`) i dopasowanie pola. Czysty moduł, wzór: `marsDane.js`.
//
// Poziom zero to lustro szczątkowych mórz, 4800 m poniżej dawnego. Dawne wybrzeża leżą więc na 4,8 km, szelf
// tuż pod nimi, równiny głębinowe na 0–1 km, grzbiety śródoceaniczne na 2–3 km, a Himalaje sięgają 11 km.
import { computeDrainage } from '../../3d/planetGen/planetGenDrainage.js';
import { PLACE_M, PLACE_T } from '../../data/formatTerenu.js';
import { stok } from './pole.js';
import { R_ZIEMI } from './ziemiaGryz.js';

export { R_ZIEMI };
export const OPAD_MORZA = 4800;               // o tyle opadło lustro [m]
export const SZER = 2048, WYS = 1024, BAJTOW = 7;
export const POGORZE = 105;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const koduj = (v, R) => clamp(Math.round((v - R.lo) / (R.hi - R.lo) * 255), 0, 255);
// Odwrotność podniesienia gór w `przygotujPole`, jak na Marsie: w grze mają stać wysokości z pomiaru.
const PROG_GOR = 1250, WZROST_GOR = 1.35;

export function warstwyZiemi(bufor) {
  const n = SZER * WYS;
  if (bufor.byteLength !== BAJTOW * n) throw new Error(`Dane Ziemi mają ${bufor.byteLength} B, oczekiwano ${BAJTOW * n}.`);
  const bajty = k => new Uint8Array(bufor, k * n, n);
  return { wysokosc: new Int16Array(bufor, 0, n), odchylenie: bajty(2), lod: bajty(3), sol: bajty(4), dawne: bajty(5), zabudowa: bajty(6) };
}

export function siatkaZiemi(bufor) {
  const w = SZER, h = WYS, n = w * h, dane = warstwyZiemi(bufor);
  const heightM = new Int16Array(n), km = new Float32Array(n), temp = new Uint8Array(n), moist = new Uint8Array(n);
  const opad = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // Silnik uznaje grunt poniżej 110 m za mokry brzeg. Równiny tuż nad lustrem podnosimy o tyle, żeby były suche.
    const z = dane.wysokosc[i] + (dane.wysokosc[i] > 0 ? POGORZE * smooth(0, 30, dane.wysokosc[i]) : 0);
    km[i] = z / 1000;
    heightM[i] = Math.round(z > PROG_GOR ? PROG_GOR + (z - PROG_GOR) / WZROST_GOR : z);
    // Martwy klimat: sucho wszędzie, ciepło poza lądolodami. Materiał chłodzi wypiętrzone góry
    // o 0,00016 na metr, więc oddajemy mu tę różnicę z góry (inaczej śnieg od dawnego poziomu morza).
    const lod = dane.lod[i] / 255;
    // Poza lądolodami o śniegu decyduje dawna granica wiecznego śniegu: 5,4 km w tropikach, niżej ku biegunom.
    // Pod nią kilometr z okładem gołej skały (materiał liczy ten sam spadek dla lokalnej rzeźby).
    const szer = Math.abs((Math.floor(i / w) + 0.5) / h - 0.5) * 180;
    const granica = OPAD_MORZA + 5400 * (1 - 0.86 * smooth(26, 72, szer));
    const t = Math.min(0.74 - 1.02 * smooth(0.25, 0.8, lod), Math.max(-0.2, 0.06 + 0.00016 * (granica - z)));
    temp[i] = koduj(t + 0.00016 * Math.max(0, z - heightM[i]), PLACE_T);
    moist[i] = koduj(0.05 + 0.45 * lod, PLACE_M);
    opad[i] = 0.004 + 0.05 * lod;
  }
  const splyw = computeDrainage(km, opad, w, h, { seed: 21 });
  return { width: w, height: h, data: splyw.data, stats: splyw.stats, uniforms: [w, h, 1, 21], heightM, temp, moist, extra: dane };
}

/** Susza, piasek, sól i szorstkość z pomiaru, po `przygotujPole`, przed budową sceny. */
export function dopasujZiemie(p, dane) {
  const { w, h, R, mapa, suche, noise } = p;
  const licznik = { lad: 0, sol: 0, piasek: 0 };
  for (let y = 0; y < h; y++) {
    const lat = Math.PI * ((y + 0.5) / h - 0.5), r = R * Math.cos(lat), py = R * Math.sin(lat);
    const zwrotnik = smooth(0.09, 0.24, Math.abs(lat)) * (1 - smooth(0.5, 0.68, Math.abs(lat)));
    for (let x = 0; x < w; x++) {
      const i = y * w + x, j = 4 * i, z = mapa[j], sd = (dane.odchylenie[i] / 4) ** 2;
      // Szorstkość steruje wysokością grani. Powyżej 1 wchodzą prawdziwe łańcuchy (Himalaje, Andy, grzbiety dna).
      mapa[j + 3] = 0.04 + 0.66 * smooth(25, 230, sd) + 2 * smooth(230, 860, sd) + 1.5 * smooth(480, 950, sd);
      suche[j] = suche[j + 1] = suche[j + 2] = suche[j + 3] = 0;
      const lod = dane.lod[i] / 255;
      if (z <= 0 || lod > 0.6) continue;
      licznik.lad++;
      const lon = TAU * (x + 0.5) / w, px = -r * Math.cos(lon), pz = r * Math.sin(lon);
      const prowincja = stok(noise, px / 390000, py / 390000, pz / 390000);
      const rejon = stok(noise, pz / 135000, px / 135000, py / 135000);
      const plama = stok(noise, px / 49000, pz / 49000, py / 49000);
      const plasko = 1 - smooth(45, 210, sd), dno = dane.dawne[i] > 0;
      // Ląd: wydmy w dawnych pasach pustyń. Dno: rozwiany muł w obniżeniach, rzadziej.
      // Stoliwa i kaniony trzymają się skalnych prowincji. Równiny lądów i dna są tylko suche.
      const skala = smooth(110, 260, sd) * (1 - smooth(300, 560, sd)) * (dno ? 0.55 : 0.9) + (dno ? 0 : 0.75 * smooth(0.16, 0.42, rejon)) * (1 - smooth(8, 50, dane.zabudowa[i]));
      const zapas = dno ? 0.18 + 0.75 * rejon + 0.4 * prowincja : 0.1 + 0.62 * zwrotnik + 0.7 * prowincja - 0.5 * rejon;
      const piasek = plasko * clamp(zapas + 0.35 * plama, 0, 1);
      const sol = plasko * clamp(dane.sol[i] / 255 * 1.35 + (dno ? 0.62 * smooth(-0.25, 0.5, plama + rejon) * (1 - smooth(900, 2600, z)) + 0.8 * (1 - smooth(POGORZE + 25, POGORZE + 170, z)) : 0), 0, 1);
      // Wysokie łańcuchy to goła skała, bez pokrywy pustyni, która zaokrągla im granie i barwi je na piaskowo.
      // Wysokie wyżyny (Tybet, Altiplano) też: pole stoliw silnika wyglądało tam z 26 km jak dołki.
      const goly = Math.max(0.78 * smooth(260, 560, sd), 0.68 * smooth(OPAD_MORZA + 2300, OPAD_MORZA + 3500, z));
      suche[j] = Math.round(255 * (0.56 + 0.44 * clamp(skala + 0.8 * piasek + sol, 0, 1)) * (1 - 0.5 * lod) * (1 - goly));
      suche[j + 1] = Math.round(255 * smooth(0.09, 0.82, piasek) * (1 - sol));
      suche[j + 2] = Math.round(255 * sol);
      suche[j + 3] = Math.round(254 * smooth(-0.49, 0.52, prowincja + 0.56 * plama));
      if (sol > 0.5) licznik.sol++;
      if (piasek > 0.5) licznik.piasek++;
    }
  }
  return licznik;
}

/** Długość wschodnia [°] → długość siatki [rad] (kolumna 0 = 180° W). */
export const lonSiatki = stopnie => (stopnie + 180) * Math.PI / 180;

/** Cechy siatki `earth_lot.bin` w czterech bajtach: szorstkość, lód, ruiny miast, głębokość mórz co 6000 / 255 m. */
export function cechyZiemi({ wysokosc, odchylenie, lod, zabudowa }) {
  const w = 2048, h = 1024, dane = new Uint8Array(4 * w * h);
  for (let i = 0; i < w * h; i++) {
    dane[4 * i] = odchylenie[i]; dane[4 * i + 1] = lod[i]; dane[4 * i + 2] = zabudowa[i] < 128 ? 2 * zabudowa[i] : 0;
    dane[4 * i + 3] = Math.min(255, Math.max(0, -wysokosc[i]) / 6000 * 255);
  }
  return { dane, w, h };
}
