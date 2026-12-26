// Luna w liczbach: krainy, młode kratery z promieniami i bazy Terra Novy. Bez map: położenia baz z tabeli (`src/data/lunaBazy.js`), morza z pomiaru (`luna_cechy.bin`).
import { BAZY, PLACOWKI, TRASY } from '../../data/lunaBazy.js';
import { tabelaMlodych } from '../planetaReguly/bezPowietrza.js';
import { SIATKI, kierunekMiejsca, lamana, losNr, polaSieci } from '../planetaReguly/siecObiektow.js';
import { poleKrain } from './daneMerkurego.js';

export const R_LUNY = 1728400;

/** Krainy: [długość, szerokość, półosie [°], obrót [°], jasność −1…1, ciepły odcień 0…1]. Na morzach jasność i odcień rozróżniają wylewy: tytanowe są ciemne i chłodne. */
export const KRAINY = [
  [-168, -52, 30, 17, 0, -0.6, 0.5], [98, -45, 19, 14, 0, -0.5, 0.35], [165, -36, 12, 9, 0, -0.4, 0.3], [30, 8, 14, 10, 0, -0.6, 0], [-57, 12, 16, 17, 0, -0.55, 0], [-45, -6, 12, 10, 0, -0.4, 0], [-66, 40, 14, 9, 0, -0.25, 0.5],
  [-15, 40, 15, 9, 0, 0.05, 0.7], [-22, 24, 12, 7, 0, 0, 0.2], [18, 28, 9, 8, 0, 0.05, 0.75], [0, 57, 44, 7, 0, 0.6, 0.6], [-5, 9, 9, 6, 0, -0.75, 0], [6, 12, 8, 6, 0, -0.55, 0], [-16, -20, 13, 11, 0, 0.12, 0.35], [-38, -24, 8, 8, 0, -0.25, 0.1],
  [35, -15, 8, 7, 0, 0.3, 0.2], [51, -5, 11, 14, 0, -0.1, 0.25], [59, 17, 9, 7, 0, 0, 0.3], [87, 8, 10, 14, 0, -0.35, 0.15], [-93, -20, 8, 8, 0, -0.35, 0.2], [148, 27, 6, 6, 0, -0.45, 0.1], [129, -20.5, 3.5, 3.5, 0, -0.6, 0],
  [-150, 32, 38, 18, 0, 0.35, 0], [140, 12, 28, 22, 0, 0.2, 0], [-120, 2, 26, 18, 0, 0.22, 0], [108, 45, 18, 14, 0, 0.35, 0], [-90, 52, 30, 10, 0, -0.1, 0.35], [20, -30, 26, 14, 0, -0.05, 0.1], [0, -66, 60, 12, 0, 0.2, 0], [70, -20, 9, 12, 0, 0.1, 0.1], [40, 40, 14, 9, 0, -0.1, 0.3]
];

/** Młode kratery z promieniami (nazwy IAU), po kolei jak w `tabelaMlodych`. */
export const MLODE = [
  [-11.3, -43.3, 43, 1, 34, 12, null],           // Tycho
  [-20.1, 9.6, 46, 0.85, 13, 14, null],          // Kopernik
  [-38, 8.1, 15.5, 0.9, 20, 11, null],          // Kepler
  [-47.5, 23.7, 20, 1, 9, 10, null],             // Arystarch
  [102.9, 35.9, 11, 1, 95, 12, null],            // Giordano Bruno
  [-163.3, 22.1, 35.5, 0.95, 19, 10, null],      // Jackson
  [46.8, 16.1, 14, 0.95, 18, 10, 215],           // Proclus: strefa bez promieni od strony Morza Spokoju
  [61, -8.9, 66, 0.5, 4.5, 12, null],            // Langrenus
  [52, -32, 9, 1, 44, 11, null],                 // Stevinus A
  [-63.7, -24.5, 9.5, 1, 32, 11, null],          // Byrgius A
  [50.3, 61.8, 16, 0.85, 26, 10, null],          // Tales
  [-10.1, 73.4, 26, 0.8, 19, 11, null],          // Anaksagoras
  [-113.8, 18.4, 32, 0.75, 14, 9, null],         // Ohm
  [-165.1, -10.4, 24.5, 0.95, 14, 11, null],     // Crookes
  [123.1, -5, 15, 1, 20, 11, null],              // Necho
  [-77.7, 8.1, 21.5, 0.85, 14, 10, null],        // Głuszko
  [57, -19.9, 16, 0.7, 17, 10, null],            // Petavius B
  [83.8, 64.6, 43, 0.65, 9, 10, null],           // Hayn
  [1.2, 33.9, 27.5, 0.42, 5, 11, null],          // Aristillus
  [-8.6, -4.5, 12, 0.8, 14, 9, null],            // Lalande
  [-29.5, -7.4, 6, 0.9, 9, 9, null], [16, 16.3, 13.5, 0.6, 10, 9, null], [9.1, 14.5, 19, 0.42, 6, 10, null], [17.3, 2.8, 9, 0.85, 8, 9, null], [32.7, -0.4, 4, 1, 12, 9, null], [46.9, -2, 6.5, 0.75, 17, 9, 90],
  [-136.8, -26.6, 19, 0.8, 11, 10, null], [-100.5, 3.5, 6, 1, 24, 11, null], [149.9, 40.9, 15, 0.8, 13, 9, null], [-105.2, 21.8, 44, 0.4, 5, 10, null], [143.2, -44.5, 8.5, 0.95, 18, 9, null], [175, 15.5, 9, 0.95, 16, 10, null], [26.4, -11.4, 50, 0.28, 3, 11, null], [-5, -37, 10, 0.4, 14, 9, null]
];

export const RODZAJ = { depot: 0, garnizon: 1, ladowisko: 2, stocznia: 3, dok: 4, placowka: 5 };
const D = Math.PI / 180, obok = (lon, lat, x, y) => [lon + x * 1000 / R_LUNY / D / Math.max(0.2, Math.cos(lat * D)), lat + y * 1000 / R_LUNY / D];

export function obiektyLuny() {
  const o = [], dodaj = (lon, lat, km, rodzaj, zasieg, dane, obrot) => o.push({ c: kierunekMiejsca(lon, lat), r: km * 1000, rodzaj: RODZAJ[rodzaj], zasieg, dane, obrot });
  PLACOWKI.forEach(([lon, lat]) => dodaj(lon, lat, 5.5, 'placowka', 1.3));
  BAZY.forEach(([lon, lat, rodzaj], n) => {
    const los = i => losNr(n * 29 + i + 7000);
    if (rodzaj === 'depot') { dodaj(lon, lat, 11 + 6 * los(1), 'depot', 1.25); dodaj(...obok(lon, lat, (los(2) - 0.5) * 50, (los(3) > 0.5 ? 1 : -1) * 32), 10, 'ladowisko', 1.2); }
    else if (rodzaj === 'garnizon') { dodaj(lon, lat, 17, 'garnizon', 1.3); dodaj(...obok(lon, lat, (los(2) - 0.5) * 30, 33), 8, 'ladowisko', 1.2); }
    else if (rodzaj === 'ladowisko') dodaj(lon, lat, 17, 'ladowisko', 1.2);
    else if (rodzaj === 'port') { dodaj(lon, lat, 27, 'ladowisko', 1.2); dodaj(...obok(lon, lat, 50, -42), 9, 'depot', 1.25); }
    else {
      // Aneks stoczni: pięć suchych doków o różnych długościach, prawie równoległych, a na południu hale. W większości doków stoi kadłub.
      const th = 24 * D; dodaj(lon, lat, 74, 'stocznia', 1.15, undefined, th);
      let v = -40;
      for (let k = 0; k < 5; k++) {
        const dl = 32 + 34 * los(10 + k), sz = 8.5 + 4.5 * los(20 + k), u = (los(30 + k) - 0.5) * 24, a = th + (los(40 + k) - 0.5) * 0.12;
        dodaj(...obok(lon, lat, u * Math.cos(th) - v * Math.sin(th), u * Math.sin(th) + v * Math.cos(th)), Math.hypot(dl, sz) / 2 + 2, 'dok', 1.1, [dl * 1000, sz * 1000, k === 2 ? 0 : 0.5 + 0.35 * los(50 + k), los(60 + k) > 0.5 ? 1 : -1], a); v += sz + 8 + 6 * los(70 + k);
      }
    }
  });
  return o;
}

/** Wszystkie tablice baz i kraterów. Liczone raz, w workerze. */
export function polaLuny() {
  return { ...polaSieci({ R: R_LUNY, siatki: SIATKI.luna, trasy: TRASY.map(([klasa, tekst]) => [klasa, lamana(tekst)]), obiekty: obiektyLuny(), zasiegTrasy: 8000 }), mlode: tabelaMlodych(MLODE), krainy: poleKrain(KRAINY) };
}
