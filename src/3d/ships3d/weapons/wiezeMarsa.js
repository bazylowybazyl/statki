// Wieże Marsa w jednostkach generatora scripts/blender/mars/artyleria.py.
// Płaszczyzna z=0 to wierzch stałego cokołu w GLB. R — wieniec obrotnicy,
// H — korpus, L — jedna lufa od czopu wzdłuż X. LOD1 zachowuje osie i obrys.
import { Color } from 'three';
import { SHIP3D_MAT as M, SHIP3D_MAT_COUNT, octPoly } from '../meshBuilder3D.js';
import { PALETA_WIEZ_TN } from './wiezeTN.js';

function wieniec(R, r, h, lod) {
  R.cylinder([0, 0, 0], [0, 0, h], r, r * 0.9,
    { mat: M.METAL, capMat: M.DARK, seg: lod ? 8 : 24, flat: true, capA: false });
  if (lod) return;
  R.cylinder([0, 0, h * 0.25], [0, 0, h * 0.55], r, r * 0.97,
    { mat: M.DARK, seg: 24, flat: true, capA: false, capB: false });
  for (let i = 0; i < 12; i++) {
    R.push().rotateZ(i * Math.PI / 6);
    R.box(r * 0.955, 0, h * 0.39, r * 0.1, r * 0.09, h * 0.61, { mat: M.STEEL });
    R.pop();
  }
}

function pancerz(H, x, y, z, dx, dy, h, c, faza) {
  H.box(x, y, z + h / 2, dx, dy, h, {
    mat: M.STEEL, capMat: M.PAINT, bevelMat: M.BRIGHT, corner: c,
    slope: faza / 3, bevel: [faza * 0.7, faza], bevelBottom: [faza / 2, faza / 2]
  });
}

// Boczne tarcze czopów. Lustro H odbija cały zespół na drugą stronę jarzma.
function czop(H, x, y, z, r, swiatlo) {
  const tarcza = (y0, y1, skala, mat, seg = 16) => H.cylinder(
    [x, y + r * y0, z], [x, y + r * y1, z], r * skala, r * skala, { mat, seg, flat: true, capA: false });
  tarcza(-0.75, 0, 1, M.DARK);
  tarcza(0, 0.13, 0.81, M.METAL);
  tarcza(0.13, 0.17, 0.6, M.PANEL);
  tarcza(0.17, 0.22, 0.35, M.BRIGHT, 8);
  tarcza(0.22, 0.24, 0.18, swiatlo, 8);
}

function kratka(H, x, y, z, dx, dy, n) {
  H.box(x, y, z, dx, dy, 0.65, { mat: M.DARK, bottom: false });
  for (let i = 1; i <= n; i++) {
    H.box(x - dx / 2 + i * dx / (n + 1), y, z + 0.45, dx / (n * 3), dy * 0.9, 0.5,
      { mat: M.METAL, bottom: false });
  }
}

// Optyka z osłoniętą soczewką. Ciemna obwódka oddziela emiter od metalu.
function soczewka(L, koniec, r, mat, lod) {
  const seg = lod ? 6 : 16;
  L.tubeX(koniec - r * 1.4, koniec - r * 0.12, 0, 0, r, r * 0.89,
    { mat: M.METAL, capMat: M.DARK, flat: true, seg });
  L.tubeX(koniec - r * 0.12, koniec, 0, 0, r * 0.64, r * 0.55, { mat, seg, capA: false });
  if (!lod) L.tubeX(koniec - r, koniec - r * 0.81, 0, 0, r, r, { mat, seg });
}

function marsValkyrie({ R, H, L }, lod) {
  wieniec(R, 39, 13, lod);
  if (lod) {
    H.box(-2, 0, 21, 76, 79, 17, { mat: M.STEEL, corner: 12 });
    H.box(-5, 0, 34, 63, 30, 11, { mat: M.PAINT, bevel: 3, corner: 6 });
    L.box(10, 0, 0, 22, 11, 12, { mat: M.DARK });
    L.mirrorY(() => L.box(45, 2.45, 0, 52, 2.8, 6, { mat: M.METAL }));
  } else {
    H.box(0, 0, 15, 73, 71, 6, { mat: M.DARK, corner: 14 });
    pancerz(H, -4, 0, 17, 67, 33, 14, 8, 3);
    pancerz(H, -6, 0, 30, 62, 31, 9, 7, 3);
    H.box(-6, 0, 39.4, 51, 22, 1.5, { mat: M.STEEL, corner: 4, bevel: 0.5 });
    H.box(-15, 0, 40.3, 17, 17, 1, { mat: M.PANEL, corner: 3 });
    H.box(-15, 0, 40.9, 15, 15, 0.8, { mat: M.PAINT, corner: 3 });
    kratka(H, 8, 0, 40.2, 14, 14, 5);
    H.mirrorY(() => {
      H.box(-1, 31.5, 19, 76, 16, 8, { mat: M.DARK, corner: 5 });
      pancerz(H, -2, 32, 22, 75, 15, 10, 5, 2.5);
      H.box(-8, 20, 23, 64, 12, 13, { mat: M.DARK, corner: 3 });
      H.cylinder([27, 13, 23], [27, 28, 23], 8, 8, { seg: 16, mat: M.METAL });
      czop(H, 24, 39, 23, 6, M.E_MAGENTA);
      for (const x of [-29, 17]) H.box(x, 32, 32.4, 10, 8, 1.3, { mat: M.STEEL, corner: 2, bevel: 0.4 });
      kratka(H, -6, 32, 32, 21, 7, 7);
      H.box(-8, 39.4, 20, 27, 1.8, 3.2, { mat: M.METAL });
      H.box(-11, 40.4, 20, 8, 0.45, 1.25, { mat: M.E_MAGENTA });
      for (const z of [20, 23, 26]) H.box(-40, 20, z, 1.6, 9, 1.2, { mat: M.STEEL });
    });
    // Rozdzielone szyny i otwarta szczelina wylotowa, cewki tylko na zamku.
    L.alongX(-4, 21, octPoly(-5.7, -6, 5.7, 6, 2), { mat: M.DARK, bevel: 1.1 });
    for (const x of [6, 11, 16]) L.alongX(x, x + 2.7, octPoly(-6, -6.5, 6, 6.5, 2.4), { mat: M.STEEL });
    L.mirrorY(() => {
      L.push().translate(0, 2.7, 0);
      L.alongX(18, 71, octPoly(-1.6, -3.2, 1.6, 3.2, 0.75), { mat: M.METAL, bevel: 0.65 });
      L.box(43, -1.6, 0, 44, 0.32, 1.3, { mat: M.E_MAGENTA });
      L.box(40, 0, 3.22, 18, 0.72, 0.22, { mat: M.E_MAGENTA, bottom: false });
      L.box(42, 1.65, 0, 39, 0.85, 2.8, { mat: M.PANEL, bevel: 0.15 });
      L.alongX(63, 70, octPoly(-1.7, -3.75, 2.25, 3.75, 1), { mat: M.STEEL, bevel: 0.5 });
      L.pop();
    });
  }
  return { trunnion: [27, 23], barrels: [[-20, 0], [20, 0]], muzzleX: 71, pitch: [-5, 50],
    recoil: 7, powrot: 0.56, kind: 'rail', light: 'magenta' };
}

function marsPhobos({ R, H, L }, lod) {
  wieniec(R, 32, 13, lod);
  if (lod) {
    H.box(-2, 0, 24, 57, 55, 23, { mat: M.STEEL, bevel: 4, corner: 10 });
    L.box(19, 0, 0, 42, 7, 8, { mat: M.METAL });
  } else {
    H.box(-2, 0, 15, 58, 53, 6, { mat: M.DARK, corner: 10 });
    pancerz(H, -4, 0, 17, 50, 49, 17, 9, 5);
    H.box(-6, 0, 34.6, 39, 38, 2, { mat: M.STEEL, corner: 6, bevel: 0.6 });
    pancerz(H, -15, 0, 35, 15, 23, 2, 3, 0.65);
    kratka(H, 4, 0, 35.6, 9, 6, 3);
    H.mirrorY(() => {
      czop(H, -2, 27, 22, 14, M.E_RED);
      H.box(13, 11, 27, 21, 17, 16, { mat: M.DARK, corner: 4, bevel: 1 });
      H.box(9, 11, 35.5, 17, 10, 2, { mat: M.METAL, corner: 2 });
      for (const x of [5, 12]) H.box(x, 11, 36.6, 2, 9, 0.8, { mat: M.BRIGHT });
    });
    L.alongX(-5, 15, octPoly(-6.3, -6.3, 6.3, 6.3, 2.4), { mat: M.METAL, bevel: 1 });
    L.tubeX(12, 41, 0, 0, 4, 3.25, { mat: M.DARK, seg: 12 });
    for (const x of [16, 21, 26, 31]) L.tubeX(x, x + 2, 0, 0, 4.7, 4.4, { mat: M.STEEL, seg: 12, flat: true });
    L.mirrorY(() => {
      L.box(26, 4.1, 0, 28, 1.6, 5, { mat: M.STEEL, bevel: 0.45 });
      L.box(26, 4.92, 0, 20, 0.32, 1.25, { mat: M.E_RED });
    });
  }
  soczewka(L, 46, 4.9, M.E_RED, lod);
  return { trunnion: [20, 28], barrels: [[-11, 0], [11, 0]], muzzleX: 46, pitch: [-9, 70],
    recoil: 0, kind: 'energy', light: 'red' };
}

function marsFlak({ R, H, L }, lod) {
  wieniec(R, 15, 6, lod);
  if (lod) {
    H.box(-3, 0, 13, 27, 26, 16, { mat: M.STEEL, bevel: 2, corner: 5 });
    L.tubeX(0, 47, 0, 0, 2.7, 1.3, { seg: 6, mat: M.METAL });
  } else {
    H.box(-2, 0, 8, 28, 24, 6, { mat: M.DARK, corner: 6 });
    pancerz(H, -6, 0, 10, 22, 24, 11, 5, 3);
    H.cylinder([3, -12, 14], [3, 12, 14], 7.5, 7.5, { mat: M.METAL, seg: 16 });
    H.box(-7, 0, 21.3, 11, 14, 1.4, { mat: M.STEEL, corner: 2, bevel: 0.3 });
    kratka(H, -7, 0, 22, 7, 9, 4);
    H.mirrorY(() => {
      czop(H, 3, 13, 14, 5.2, M.E_AMBER);
      H.box(-7, 11, 15, 10, 4, 7, { mat: M.PANEL, bevel: 0.5, corner: 1 });
      H.box(-7, 13, 16, 5, 0.45, 1, { mat: M.E_AMBER });
    });
    L.tubeX(0, 14, 0, 0, 3.1, 2.4, { mat: M.DARK, seg: 12, flat: true });
    L.tubeX(12, 46, 0, 0, 1.6, 1.12, { mat: M.METAL, seg: 10 });
    L.tubeX(13, 16, 0, 0, 2.6, 2.25, { mat: M.BRIGHT, seg: 12 });
    L.tubeX(42, 47, 0, 0, 1.65, 1.45, { mat: M.STEEL, capMat: M.DARK, seg: 10 });
    for (const x of [43, 44.5]) L.box(x, 0, 0, 0.62, 3.32, 1.2, { mat: M.DARK });
  }
  return { trunnion: [3, 14], barrels: [[-5, 0], [5, 0]], muzzleX: 47, pitch: [-10, 85],
    recoil: 3, powrot: 0.17, light: 'amber' };
}

function marsPd({ R, H, L }, lod) {
  wieniec(R, 13, 5, lod);
  H.box(-2, 0, 8, 20, 22, 7, { mat: M.DARK, corner: 5 });
  if (lod) {
    H.box(-5, 0, 15, 12, 19, 11, { mat: M.STEEL, corner: 2, bevel: 1.4 });
    L.alongX(-3, 13, octPoly(-5, -5, 5, 5, 2), { mat: M.STEEL });
  } else {
    pancerz(H, -6, 0, 9, 14, 19, 12, 3, 1.6);
    H.mirrorY(() => {
      pancerz(H, 3, 8, 9, 14, 5.2, 10, 2, 1);
      czop(H, 5, 10.4, 13, 4.8, M.E_RED);
    });
    H.box(-6, 0, 21, 7, 11, 2, { mat: M.PANEL, corner: 1.5, bevel: 0.6 });
    H.box(-2.45, 0, 21, 0.4, 7, 0.85, { mat: M.E_RED });
    L.alongX(-4, 13, octPoly(-5, -5, 5, 5, 2), { mat: M.STEEL, bevel: 1 });
    L.tubeX(6, 15, 0, 0, 5.3, 4.9, { mat: M.DARK, seg: 12, flat: true });
    for (const x of [7, 10, 13]) L.tubeX(x, x + 1, 0, 0, 5.4, 5.4, { mat: M.METAL, seg: 12 });
  }
  soczewka(L, 20, 5.05, M.E_RED, lod);
  return { trunnion: [5, 13], barrels: [[0, 0]], muzzleX: 20, pitch: [-10, 85],
    recoil: 0, kind: 'beam', light: 'red' };
}

function marsHydra({ R, H, L }, lod) {
  wieniec(R, 19, 5, lod);
  H.box(0, 0, 6, 35, 41, 5, { mat: M.DARK, corner: 5 });
  H.mirrorY(() => {
    H.box(0, 19.25, 14, 18, 4, 17, { mat: M.STEEL, corner: lod ? 0 : 1.8 });
    if (!lod) czop(H, 2, 21, 19, 6.5, M.E_AMBER);
  });
  if (lod) {
    L.alongX(-7, 21, octPoly(-7.6, -7.6, 7.6, 7.6, 2.4), { mat: M.STEEL });
    L.box(6, 0, 7.7, 6, 1, 0.35, { mat: M.E_AMBER, bottom: false });
    L.tubeX(21, 24, 0, 0, 7.3, 7.1, { mat: M.METAL, capMat: M.DARK, seg: 8, flat: true, capA: false });
  } else {
    // Tył kasety w obrysie kołyski nawet przy podniesieniu do 80°.
    L.alongX(-7, 21, octPoly(-7.6, -7.6, 7.6, 7.6, 2.4), { mat: M.STEEL, bevel: 0.8, bevelBottom: 1.2 });
    for (const x of [-5, 13]) L.alongX(x, x + 2.5, octPoly(-8, -8, 8, 8, 2.6), { mat: M.PANEL });
    L.box(5, 0, 7.9, 12, 9, 0.9, { mat: M.PAINT, corner: 1 });
    L.box(6, 0, 8.4, 6, 1, 0.35, { mat: M.E_AMBER });
    L.tubeX(20, 23.8, 0, 0, 7.3, 7.1, { mat: M.METAL, capMat: M.DARK, seg: 16, flat: true });
    L.tubeX(23.8, 24, 0, 0, 4.4, 3.8, { mat: M.PANEL, capMat: M.METAL, seg: 16, capA: false });
  }
  return { trunnion: [2, 19], barrels: [[-9, 0], [9, 0]], muzzleX: 24, pitch: [0, 80],
    recoil: 0, launcher: true, kind: 'missile', light: 'amber' };
}

export const WIEZE_MARSA = Object.freeze({ marsPhobos, marsValkyrie, marsHydra, marsFlak, marsPd });

// Czterolufowa Valkyrie superkapitału „Olimp”, w jednostkach okrętu. Części są w assets/weapons3d/marsValkyrie4[_lod1].glb
// (scripts/blender/olimp_mars/wieza_gry.py), tu jest układ i prosta bryła na wypadek braku pliku. Wieża siedzi w studni pokładu.
function marsValkyrie4({ R, H, L }) {
  wieniec(R, 88, 6, 1);
  H.box(-4, 0, 24, 200, 160, 30, { mat: M.STEEL, corner: 28, bevel: 8 });
  L.tubeX(0, 270, 0, 0, 12, 9, { mat: M.METAL, seg: 10 });
  return { trunnion: [58, 21], barrels: [[-45, 0], [-15, 0], [15, 0], [45, 0]], muzzleX: 270, pitch: [-5, 45],
    recoil: 24, powrot: 0.9, kind: 'rail', light: 'magenta' };
}
export const WIEZE_OLIMPA = Object.freeze({ marsValkyrie4 });

// Farby płyt „Olimpa” (`scripts/blender/olimp_mars/ol_farby.py`): barwa liniowo, metaliczność, szorstkość (× 0,8 jak na płytach
// kadłuba). Wielka wieża ma kolor pokładu; w stali małych wieżyczek była niebieskawa i w drobną cegiełkę (użytkownik 2026-12-27).
const FARBY_OLIMPA = {
  szary: [0.248, 0.253, 0.259, 0.38, 0.39], jasny: [0.294, 0.300, 0.307, 0.38, 0.39], pancerz: [0.208, 0.212, 0.217, 0.38, 0.39],
  ciemny: [0.119, 0.121, 0.124, 0.38, 0.39], grafit: [0.057, 0.058, 0.059, 0.38, 0.39], szew: [0.008, 0.011, 0.016, 0.32, 0.54],
  stal: [0.069, 0.078, 0.091, 0.65, 0.34], tytan: [0.169, 0.171, 0.172, 0.68, 0.34], led: [0.02, 0.004, 0.003, 0.1, 0.3, [1, 0.012, 0.003], 4]
};
const barwa = (r, g, b) => new Color().setRGB(r, g, b);
/** Wpisy palety materiału wież, zaraz za farbami Terra Novy (`extraPalette`). */
export const PALETA_WIEZ_OLIMPA = Object.freeze(Object.values(FARBY_OLIMPA).map(([r, g, b, metal, rough, e, power]) => Object.freeze({
  color: barwa(r, g, b), metal, rough, seams: 0, emissive: e ? barwa(...e) : 0, power: power || 0
})));
const SLOTY_OLIMPA = Object.fromEntries(Object.keys(FARBY_OLIMPA).map((n, i) => [`OL_${n.toUpperCase()}`, SHIP3D_MAT_COUNT + PALETA_WIEZ_TN.length + i]));
/** Materiał GLB (`OL_SZARY`) → numer farby albo undefined. */
export const farbaWiezyOlimpa = (klucz) => SLOTY_OLIMPA[klucz];
const F = Object.fromEntries(Object.keys(FARBY_OLIMPA).map((n, i) => [n, PALETA_WIEZ_OLIMPA[i]]));
/**
 * Małe wieżyczki w farbie kadłuba: druga paleta materiału wież (`palettes`), dla okrętu z `farbaWiez: 'kadlub'` w rejestrze modeli.
 * Bryły są wspólne dla całej floty Marsa, a na „Olimpie” stoi ich ponad sto sześćdziesiąt i w ciemnej stali odcinały się od pokładu.
 */
export const WIEZYCZKI_W_FARBIE_KADLUBA = Object.freeze({
  [M.STEEL]: F.szary, [M.PAINT]: F.pancerz, [M.PANEL]: F.ciemny, [M.DARK]: F.grafit, [M.METAL]: F.stal, [M.BRIGHT]: F.jasny
});
