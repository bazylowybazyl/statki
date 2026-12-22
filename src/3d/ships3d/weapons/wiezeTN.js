// Wieże supercapitala Terra Novy, w jednostkach okrętu (skala mocowania 1).
// Części (stopa, obudowa, lufa, wirnik) są w assets/weapons3d/tn*.glb, buduje je
// scripts/blender/supercapital_tn/wieze_gry.py. Tu jest układ (czop, lufy, wylot; te same liczby ma RODZINY_WIEZ
// rdzenia), farby i prosta bryła na wypadek braku pliku.
import { Color } from 'three';
import { SHIP3D_MAT as M, SHIP3D_MAT_COUNT, octPoly } from '../meshBuilder3D.js';

// Farby z materialy.py generatora: barwa liniowo, metaliczność, szorstkość (× 0,8 jak na płytach kadłuba); złoto i miedź
// z FARBY_GRY w eksport_gry.py.
const FARBY = {
  kosc: [0.575, 0.525, 0.430, 0, 0.30], kosc_j: [0.640, 0.590, 0.495, 0, 0.29], kosc_c: [0.500, 0.455, 0.370, 0, 0.34],
  popiel: [0.300, 0.290, 0.268, 0.15, 0.35], grafit: [0.052, 0.055, 0.062, 0.55, 0.34], grafit_j: [0.090, 0.094, 0.104, 0.55, 0.34],
  zloto: [0.76, 0.47, 0.16, 0.35, 0.27], miedz: [0.42, 0.19, 0.09, 0.5, 0.34], stal: [0.145, 0.145, 0.148, 0.8, 0.34],
  tytan: [0.250, 0.245, 0.235, 0.75, 0.34], dzialo: [0.105, 0.122, 0.145, 0.75, 0.30], dzialo_j: [0.215, 0.240, 0.272, 0.7, 0.30],
  szew: [0.012, 0.012, 0.014, 0.3, 0.58], szklo: [0.006, 0.012, 0.020, 0.3, 0.08],
  rdzen: [0.010, 0.020, 0.050, 0.2, 0.4, [0.06, 0.30, 1.0], 8]         // żar w wylotach luf
};
const barwa = (r, g, b) => new Color().setRGB(r, g, b);

/** Wpisy palety wież TN: dokładane do palety materiału wież zaraz za `SHIP3D_MAT` (`extraPalette`). */
export const PALETA_WIEZ_TN = Object.freeze(Object.values(FARBY).map(([r, g, b, metal, rough, e, power]) => Object.freeze({
  color: barwa(r, g, b), metal, rough, seams: 0, emissive: e ? barwa(...e) : 0, power: power || 0
})));

const SLOTY = Object.fromEntries(Object.keys(FARBY).map((n, i) => [`TN_${n.toUpperCase()}`, SHIP3D_MAT_COUNT + i]));
/** Materiał GLB (`tn_kosc` → `TN_KOSC`) → numer farby albo undefined. */
export const farbaWiezyTN = (klucz) => SLOTY[klucz];

// Bryła zapasowa ze zwykłej palety: obrys i osie jak w modelu.
function bryla({ R, H, L }, k, { wieniec, obrys, h, tuleja, r, wylot }) {
  const [x0, x1, y] = obrys;
  R.cylinder([0, 0, -2 * k], [0, 0, 2.4 * k], wieniec * k, wieniec * k, { mat: M.DARK, seg: 20 });
  H.prism(octPoly(x0 * k, -y * k, x1 * k, y * k, y * 0.45 * k), 2 * k, h * k, { mat: M.STEEL, capMat: M.PAINT, bevel: 1.2 * k });
  L.box(tuleja / 2 * k, 0, 0, tuleja * k, r * 2.6 * k, r * 2.6 * k, { mat: M.DARK, bevel: 0.4 * k });
  L.cylinder([0, 0, 0], [wylot * k, 0, 0], r * k, r * 0.8 * k, { mat: M.METAL, capMat: M.DARK, seg: 12 });
}

export const WIEZE_TN = {
  // trzylufowa wieża główna (w generatorze × 1,26)
  tnGlowna: (P) => {
    const k = 1.26;
    bryla(P, k, { wieniec: 21, obrys: [-42, 32, 24], h: 19, tuleja: 14, r: 2.75, wylot: 86 });
    return { trunnion: [27.72, 13.356], barrels: [[-12.096, 0], [0, 0], [12.096, 0]], muzzleX: 108.36, recoil: 9, powrot: 0.62, light: 'cyan', kind: 'ballistic', pitch: [-9, 50] };
  },
  tnBateria: (P) => {
    bryla(P, 1, { wieniec: 11.4, obrys: [-21, 16, 12], h: 10.5, tuleja: 8, r: 1.45, wylot: 45.5 });
    return { trunnion: [12, 6], barrels: [[-3.9, 0], [3.9, 0]], muzzleX: 45.5, recoil: 3.6, powrot: 0.34, light: 'cyan', kind: 'ballistic', pitch: [-8, 70] };
  },
  // sześć luf obrotowych
  tnDzialko: (P) => {
    bryla(P, 1, { wieniec: 6, obrys: [-6, 5, 5], h: 5, tuleja: 6, r: 1.7, wylot: 3.2 });
    P.S.cylinder([3.2, 0, 0], [14.1, 0, 0], 1.7, 1.5, { mat: M.METAL, capMat: M.DARK, seg: 6 });
    return { trunnion: [-0.6, 7], barrels: [[0, 0]], muzzleX: 14.1, recoil: 0.4, spin: true, light: 'mint', kind: 'ballistic', pitch: [-10, 85] };
  }
};
