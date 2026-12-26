// Merkury w liczbach: krainy, młode kratery z promieniami i obiekty przemysłu. Bez map: położenia pochodzą z tabel (`src/data/merkuryPrzemysl.js`) i ze znanych nazw.
import { HUTY, LOD, ODKRYWKI, POLA, TRASY, WYCIAGI, WYRZUTNIE } from '../../data/merkuryPrzemysl.js';
import { tabelaMlodych } from '../planetaReguly/bezPowietrza.js';
import { SIATKI, kierunekMiejsca, lamana, losNr, polaSieci } from '../planetaReguly/siecObiektow.js';

export const R_MERKUREGO = 2434000;

/**
 * Krainy: [długość, szerokość, półoś wsch.-zach., półoś płn.-płd. [°], obrót [°], jasność −1…1, brąz 0…1]. Ciemne to materiał o niskim albedo (grafit wyrzucony
 * przez wielkie uderzenia), jasne to młodsza lawa i stare pokrywy wyrzutu.
 */
export const KRAINY = [
  [144, -46, 26, 13, 0, -0.95, 0], [65, -50, 16, 10, 0, -0.75, 0], [5, -52, 20, 10, 0, -0.75, 0], [-35, -50, 15, 9, 0, -0.6, 0], [-175, -58, 16, 9, 0, -0.55, 0], [-162, -17, 13, 13, 0, -0.65, 0], [-118, -28, 9, 8, 0, -0.6, 0],
  [98, -30, 10, 9, 0, -0.55, 0.1], [57, 26, 8, 7, 0, -0.6, 0], [0, 25, 9, 8, 0, -0.45, 0], [50, -2, 13, 13, 0, -0.45, 0], [-45, 47, 16, 7, 15, -0.45, 0], [133, 44, 15, 8, -20, -0.45, 0], [170, 72, 22, 8, 0, -0.35, 0.2], [-10, 12, 10, 8, 0, -0.35, 0],
  [160, -33, 10, 7, 0, -0.45, 0], [-140, 62, 18, 6, 0, -0.35, 0],
  [96, 25, 14, 10, 0, 0.4, 0.15], [166, 32, 17, 15, 0, 0.3, 0.25], [118, -12, 10, 10, 0, 0.45, 0], [-60, 62, 20, 9, 0, 0.35, 0], [60, 62, 40, 10, 0, 0.3, 0.2], [-20, 20, 9, 12, 0, 0.3, 0], [30, -14, 9, 7, 0, 0.35, 0], [86, -35, 10, 8, 0, 0.12, 0.45],
  [-120, -46, 16, 11, 0, 0.12, 0.5], [70, 8, 7, 14, 0, 0.3, 0.1], [-107, -12, 8, 7, 0, 0.3, 0], [120, -30, 9, 9, 0, 0.35, 0], [-90, 20, 9, 7, 0, 0.15, 0], [-165, 8, 8, 12, 0, 0.2, 0]
];

/** Młode kratery z promieniami (nazwy IAU), po kolei jak w `tabelaMlodych`. */
export const MLODE = [
  [16.8, 57.8, 47, 0.62, 24, 11, null],          // Hokusai: promienie sięgają pół planety
  [12.5, -33.9, 41, 0.85, 15, 13, null],         // Debussy
  [-31.3, -11.3, 31, 0.8, 9, 12, null],          // Kuiper
  [-170.5, -32.4, 37, 0.45, 9, 9, null],         // Bashō
  [-127.3, 37.1, 27, 0.6, 13, 9, null],          // Degas
  [123.8, 10.6, 12, 1, 26, 13, null],            // Xiao Zhao
  [95.5, 32.8, 14.5, 0.75, 17, 11, null],        // Fonteyn
  [175.5, 38.3, 20, 0.5, 12, 9, null],           // Balanchine
  [157, 30.4, 18.5, 0.62, 10, 10, null],         // Cunningham
  [114.2, 10.7, 62, 0.35, 3.6, 9, null],         // Eminescu
  [117.9, -26.5, 53, 0.42, 6, 10, null],         // Amaral
  [-36.5, 1.4, 10, 0.55, 12, 9, null],           // Dominici
  [-144.7, -71.6, 25, 0.55, 12, 11, null],       // Han Kan
  [-164.3, -4.3, 7.5, 0.6, 14, 9, null],         // Qi Baishi
  [-124.7, -0.2, 9, 0.6, 14, 9, 200],            // Mena: ukośne uderzenie, z jednej strony promieni brak
  [63.8, 36.8, 30, 0.8, 4.5, 12, null],          // jasne plamy na zachód od Rachmaninowa (dawny komin wulkaniczny)
  [-83, -9, 10, 0.55, 12, 9, null],              // Snorri
  [28, -11, 14, 0.4, 9, 9, null], [172, -30, 9, 0.4, 12, 9, null], [-173, 11, 8, 0.45, 10, 9, null], [-149, 4, 6, 0.55, 12, 9, null], [59, -17, 7, 0.45, 13, 9, null],
  [-14, 62, 9, 0.4, 13, 9, null], [171, -52, 8, 0.6, 13, 11, null], [41, 14, 8, 0.45, 9, 9, null], [-52, -45, 10, 0.35, 12, 9, null], [122, -9, 11, 0.5, 9, 9, null], [-2, 22, 9, 0.35, 12, 9, null]
];

export const RODZAJ = { odkrywka: 0, wielka: 1, pole: 2, lod: 3, huta: 4, zuzel: 5, farma: 6, wyciag: 7 };
const D = Math.PI / 180, obok = (lon, lat, km, a) => [lon + km * Math.cos(a) * 1000 / R_MERKUREGO / D / Math.max(0.2, Math.cos(lat * D)), lat + km * Math.sin(a) * 1000 / R_MERKUREGO / D];

/** Kierunek (od wschodu ku północy [rad]) magistrali wychodzącej z huty, mierzony ok. 60 km od niej. */
function kierunekDojazdu(lon, lat, trasy) {
  const c = kierunekMiejsca(lon, lat), cl = Math.hypot(c[0], c[2]), E = [c[2] / cl, 0, -c[0] / cl], N = [-c[1] * c[0] / cl, cl, -c[1] * c[2] / cl]; let naj = null;
  for (const [klasa, P] of trasy) if (klasa === 3) for (const Q of [P, P.slice().reverse()]) {
    if (Math.hypot(...Q[0].map((x, i) => x - c[i])) * R_MERKUREGO > 30000) continue;
    const p = Q.find(q => Math.hypot(...q.map((x, i) => x - c[i])) * R_MERKUREGO > 60000) ?? Q.at(-1), v = p.map((x, i) => x - c[i]);
    naj ??= Math.atan2(v[0] * N[0] + v[1] * N[1] + v[2] * N[2], v[0] * E[0] + v[2] * E[2]);
  }
  return naj ?? 0;
}

export function obiektyMerkurego(trasy = []) {
  const o = [], dodaj = (lon, lat, km, rodzaj, zasieg, dane, obrot) => o.push({ c: kierunekMiejsca(lon, lat), r: km * 1000, rodzaj: RODZAJ[rodzaj], zasieg, dane, obrot });
  ODKRYWKI.forEach(([lon, lat, r, wielka]) => dodaj(lon, lat, r, wielka ? 'wielka' : 'odkrywka', 3));
  POLA.forEach(([lon, lat, dl, szer, obrot, postep]) => dodaj(lon, lat, 0.5 * Math.hypot(dl, szer), 'pole', 1.15, [dl * 1000, szer * 1000, postep, 0], obrot));
  LOD.forEach(([lon, lat, r]) => dodaj(lon, lat, r, 'lod', 1.3));
  WYCIAGI.forEach(([lon, lat]) => dodaj(lon, lat, 60, 'wyciag', 1.1, undefined, 0));
  HUTY.forEach(([lon, lat], n) => {
    const los = i => losNr(n * 37 + i + 5000), b = 0.25 + 0.75 * los(0) ** 1.8, r = 24 + 52 * b, strona = los(1) * Math.PI * 2;
    // Zwały żużlu leżą po jednej stronie huty i pełzną od niej: oś obiektu wskazuje czoło jęzora.
    const jezykow = 3 + Math.floor(los(2) * 4);
    for (let k = 0; k < jezykow; k++) { const a = strona + (los(10 + k) - 0.5) * 2.1; dodaj(...obok(lon, lat, r * (1.0 + 0.55 * los(20 + k)), a), r * (0.2 + 0.26 * los(30 + k)), 'zuzel', 1.9, undefined, a + (los(40 + k) - 0.5) * 0.9); }
    const farm = 2 + Math.floor(los(3) * 3);
    for (let k = 0; k < farm; k++) { const a = strona + Math.PI + (los(50 + k) - 0.5) * 3.4, w = 14 + 26 * los(60 + k), h = 9 + 15 * los(70 + k); dodaj(...obok(lon, lat, r * (1.45 + 1.5 * los(80 + k)), a), Math.hypot(w, h), 'farma', 1.05, [w * 1000, h * 1000, 0, 0], (los(90 + k) - 0.5) * 0.24); }
    dodaj(lon, lat, r, 'huta', 1.35, [b, 0, 0, 0], kierunekDojazdu(lon, lat, trasy));
  });
  return o;
}

/** Wszystkie tablice przemysłu i kraterów. Liczone raz, w workerze. */
export function polaMerkurego() {
  const trasy = TRASY.map(([klasa, tekst]) => [klasa, lamana(tekst)]);
  // Wyrzutnie masy: prosty tor po wielkim kole od huty, klasa 4.
  WYRZUTNIE.forEach(([n, azymut, km]) => {
    const [lon, lat] = HUTY[n], c = kierunekMiejsca(lon, lat), cl = Math.hypot(c[0], c[2]), E = [c[2] / cl, 0, -c[0] / cl], N = [-c[1] * c[0] / cl, cl, -c[1] * c[2] / cl], a = azymut * D, v = [0, 1, 2].map(i => E[i] * Math.cos(a) + N[i] * Math.sin(a));
    const P = []; for (let i = 0, ile = Math.ceil(km / 40); i <= ile; i++) { const k = (40 + km * i / ile) * 1000 / R_MERKUREGO; P.push(c.map((x, j) => x * Math.cos(k) + v[j] * Math.sin(k))); }
    trasy.push([4, P]);
  });
  return { ...polaSieci({ R: R_MERKUREGO, siatki: SIATKI.merkury, trasy, obiekty: obiektyMerkurego(trasy), zasiegTrasy: 13000 }), mlode: tabelaMlodych(MLODE), krainy: poleKrain(KRAINY) };
}

/** Pole krain w × h × 4 bajty: jasność (128 = zwykła), brąz. Gładkie i małe, bo brzegi krain rwie szum reguł. */
export function poleKrain(lista, w = 512, h = 256) {
  const dane = new Uint8Array(4 * w * h), suma = new Float32Array(2 * w * h);
  for (const [lon, lat, rx, ry, kat, jasno, braz] of lista) {
    const c = Math.cos(kat * D), s = Math.sin(kat * D), cl0 = Math.max(0.3, Math.cos(lat * D));
    for (let y = 0; y < h; y++) {
      const b = (y + 0.5) / h * 180 - 90, dy = b - lat; if (Math.abs(dy) > 2.6 * Math.max(rx, ry)) continue;
      const cl = Math.max(0.05, Math.cos(b * D));
      for (let x = 0; x < w; x++) {
        const dx = (((x + 0.5) / w * 360 - 180 - lon + 540) % 360 - 180) * cl, p = (dx * c + dy * s) / (rx * cl0), q = (dy * c - dx * s) / ry, e = p * p + q * q; if (e > 7) continue;
        const waga = Math.exp(-0.9 * e ** 1.25); suma[2 * (y * w + x)] += jasno * waga; suma[2 * (y * w + x) + 1] += braz * waga;
      }
    }
  }
  for (let i = 0; i < w * h; i++) { dane[4 * i] = Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, suma[2 * i]))); dane[4 * i + 1] = Math.round(255 * Math.min(1, suma[2 * i + 1])); }
  return { dane, w, h };
}
