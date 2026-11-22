// HUTA — element 4 (dzielenie): BRYŁY STAŁE I RUCHOME w siatce otoczenia formowania (czysty JS, rejestrator `Budowniczy`;
// ten sam materiał co hala — `../formowanie/otoczenieTSL.js`). Jawna MAKIETA w jakości pozostałych urządzeń linii (tura
// modelu osobno): pudła ze szwami, żółć maszyn, ciemna stal, lica emiterów pola.
//
//   SZYNY i WÓZKI NOŻA   (runda 8, zasada G — bez zmian) dwie szyny pod poziomem taśmy po obu stronach osi; dwa żółte wózki
//                        (jedna grupa ruchoma — znacznik `DZ_MARK.car` w `aM.z`, przesunięcie w x z krzywki: `OU.dz.x`)
//   RYNNA POD NOŻEM      (runda 9: tylko krótka — krople szczeliny i iskry) koryto x 3480…3610 pod osią
//   LISTWY WYRZUTU       (poprawki: obie strony, tuż przy krawędziach pasa) po 20 odcinków emitera (kanał `DZ_KANAL.wyrzut`
//                        + odcinek w części ułamkowej), świecą w wyrzucie na kawałku pod arkuszem; +z wisi na dwóch słupach,
//                        −z stoi na żebrze łoża wózków
//   WÓZKI CHWYTU         (poprawki, `WOZEK`) łoże z czterema torami po stronie −z (x 3762…4750) i cztery wózki — grupy ruchu
//                        `DZ_MARK.ruch0 + WZ_RUCH + k` (przesunięcie w x z modelu, jasność lica pola z siły chwytu)
//   GRZEBIEŃ             6 linii emiterów pola wzdłuż x (z −131…−251) i ramy końcowe (słupki trzymają płyty za końce)
//   POMOST KASET         płyta pod buforem pustej, załadunkiem i odbiorem; tor dowozu pustych do krawędzi −z pokładu
//   KASETY               6 grup ruchomych (`DZ_MARK.ruch0` + k, przesunięcie i jasność pola slotów z `OU.ruch[k]`):
//                        dno z liniami pola slotów, słupki narożne, belki końcowe i dalsza — strona ku grzebieniowi otwarta
//   ŚCIANA CZOŁOWA       brama WYJAZD KASET (−z) z tunelem, otwór PRZETOP w osi z tunelem; strona +z pełna (zwijarki)
//   KURTYNA BRZEGÓW      (§ 7) próg pola wzdłuż krawędzi pokładu strefy (z −1250, z +1150) — jak próg x 3138 (kanał 19)
//   BRAMY KRĘGÓW         (styk etapu 2) ciemne ramy na krawędzi +z pokładu
//   NAPISY               „KASETY”, „WYJAZD KASET ▸”
import { HALA, HALA_EXT } from '../formowanie/geometria.js';
import { paintText } from '../formowanie/walcowniaBryly.js';
import { ODZG, ODZ_KANAL } from '../formowanie/odzgorzanie.js';
import { CHWYT, DZIEL, KASETA, PASS_Y, PRZETOP, STOJAK, WOZEK, slotZ } from './geometria.js';
import { MANDREL_READY_X, TWIST_FRAMES, ZWIJ, sAtTwistX, frameAt } from './zwijanieGeom.js';
import { SLED_OUT } from './zwijanie.js';

/** Znaczniki grup ruchomych w `aM.z` (shader otoczenia): wózki noża; pierwsza grupa RUCHU (kasety 0…5; 6…15 — etap 2). */
export const DZ_MARK = Object.freeze({ car: 20, ruch0: 23, ruchN: 20 });
/** (runda 9, poprawki) grupy ruchu wózków chwytu: `DZ_MARK.ruch0 + WZ_RUCH + k` (k = 0…3). */
export const WZ_RUCH = 16;
/**
 * Kanały pola dzielenia w `OU.pole` (12 × vec4 — kanały 32–47):
 *   32 ostrze (wózki noża, bez zmian), 33 listwa wyrzutu, 34 listwa przechyłu (obie liczone w shaderze z dwóch ciał na
 *   listwie: 36–39 i 40–43 = x tyłu, długość, siła chwytu, siła wyrzutu [/ `F_REF`]), 35 grzebień (siła marszu),
 *   44 lampa bramy WYJAZD KASET, 45 szyny pola pomostu kaset (emitery w grupie ruchu kasety biorą jasność z `OU.ruch[k].w`),
 *   46–47 — STYK etapu 2 (skrętarka, zwijarki; dziś 0).
 */
export const DZ_KANAL = Object.freeze({
  ostrze: 32, wyrzut: 33, listwa: 34, grzebien: 35, slotA: 36, slotB: 40, brama: 44, kaseta: 45, skretarka: 46, zwijarki: 47,
  // (runda 9, etap „Zwijarka”; `OU.pole` 12 → 16 × vec4) ramy C skrętarki 48…59 (siła skrętu na ramie), prowadnica łuku i
  // biegu 60, palce pola zwijarek Z1 / Z2 61 / 62, bramy kręgów 63
  skret0: 48, prowadnica: 60, zwijarka0: 61, bramaKregow: 63
});
/** (runda 9, etap „Zwijarka”) grupy ruchu (`DZ_MARK.ruch0` + k): wózki głowic na belkach, ramiona głowic (z trzpieniem),
 *  wózki kręgów, sanie odbioru — po jednej na zwijarkę (Z1, Z2). */
export const ZW_MARK = Object.freeze({ carriage: Object.freeze([6, 7]), arm: Object.freeze([8, 9]), cart: Object.freeze([10, 11]), sled: Object.freeze([12, 13]) });
/** Odcinków listwy przechyłu / wyrzutu (kodowane w części ułamkowej parametru: kanał + (i + 0,5) / 64). */
export const LISTWA_SEG = Math.round((CHWYT.rail.x1 - CHWYT.rail.x0) / CHWYT.rail.seg);
export const WYRZUT_SEG = Math.round((CHWYT.kickRail.x1 - CHWYT.kickRail.x0) / CHWYT.kickRail.seg);
/** Siła odniesienia jasności pola listew [t·j./s²] (wyrzut arkusza 5 t: ok. 2 000). */
export const F_REF = 2000;

const STEEL = [0.14, 0.145, 0.158];
const DARK = [0.045, 0.047, 0.052];
const FRAME = [0.105, 0.108, 0.118];
const HOUSING = [0.085, 0.088, 0.098];
const YELLOW = [0.5, 0.33, 0.04];
const CYAN = [0.2, 0.9, 1.0];
const CYAN_DIM = [0.12, 0.55, 0.62];
const WARM = [1.0, 0.72, 0.42];
const PIT = [0.05, 0.048, 0.047];
const STAL = 8;
const FARBA = 0;
const POLE = 29;
const PASY = 27;
const DECK_Y = HALA.deckY;

/** Słup osiowy od pokładu hali do wysokości y. */
function post(B, x, y, z, hx, hz, y0 = DECK_Y) { B.abox(x, (y + y0) / 2, z, hx, (y - y0) / 2, hz); }

/** Szyny i wózki noża (wózki zbudowane w spoczynku krzywki `X_HOME`; jadą w shaderze). Runda 8 — bez zmian. */
function knife(B) {
  const R = DZIEL.rails;
  const C = DZIEL.car;
  const X = DZIEL.X_HOME;
  for (const sd of [-1, 1]) {
    const zc = sd * (R.z0 + R.z1) / 2;
    B.paint(...FRAME, STAL);
    B.abox((R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, zc, (R.x1 - R.x0) / 2, (R.y1 - R.y0) / 2, (R.z1 - R.z0) / 2);
    B.paint(...DARK, STAL);
    B.abox((R.x0 + R.x1) / 2, R.y1 + 0.6, zc, (R.x1 - R.x0) / 2 - 4, 0.6, 3);
    B.paint(...STEEL, STAL);
    for (let x = R.x0 + 30; x < R.x1; x += 100) post(B, x, R.y0, zc, 7, 9);
    B.paint(...YELLOW, FARBA);
    B.abox(R.x0 + 5, R.y1 + 6, zc, 5, 6, 12);
    B.abox(R.x1 - 5, R.y1 + 6, zc, 5, 6, 12);
  }
  B.move(0, 0, DZ_MARK.car);
  for (const sd of [-1, 1]) {
    const z0 = C.z0;
    const z1 = C.z1;
    const zc = sd * (z0 + z1) / 2;
    B.paint(...DARK, STAL);
    B.abox(X, (R.y1 + C.y0) / 2, sd * (R.z0 + R.z1) / 2, C.hx - 4, (C.y0 - R.y1) / 2, 16);
    B.paint(...YELLOW, FARBA);
    B.abox(X, (C.y0 + C.y1) / 2 - 4, sd * (z0 + 2 + z1) / 2, C.hx, (C.y1 - C.y0) / 2 - 4, (z1 - z0 - 2) / 2);
    B.paint(...HOUSING, STAL);
    B.abox(X, C.y1 - 2, zc + sd * 6, C.hx - 6, 2, (z1 - z0) / 2 - 10);
    B.paint(...YELLOW, PASY, 0);
    B.abox(X - C.hx - 0.4, (C.y0 + C.y1) / 2 - 4, zc, 0.4, (C.y1 - C.y0) / 2 - 10, (z1 - z0) / 2 - 6);
    B.abox(X + C.hx + 0.4, (C.y0 + C.y1) / 2 - 4, zc, 0.4, (C.y1 - C.y0) / 2 - 10, (z1 - z0) / 2 - 6);
    B.paint(...HOUSING, STAL);
    B.abox(X, (C.fy0 + C.fy1) / 2, sd * (C.z0 + 8), C.hx - 8, (C.fy1 - C.fy0) / 2 + 4, 6);
    B.paint(...CYAN, POLE, DZ_KANAL.ostrze);
    B.abox(X, (C.fy0 + C.fy1) / 2, sd * (C.z0 + 1), C.hx - 12, (C.fy1 - C.fy0) / 2, 1);
    B.abox(X + C.hx - 12, C.y1 + 0.5, zc, 5, 0.5, 5);
  }
  B.move(0, 0, 0);
}

/** Krótka rynna pod nożem (krople szczeliny, iskry): dno, ściany, krawędzie, czoło i koniec. */
function kerfChute(B) {
  const H = DZIEL.kerf;
  const t = 4;
  const yMid = (H.yFloor + H.yTop) / 2;
  const yHalf = (H.yTop - H.yFloor) / 2;
  const xm = (H.x0 + H.x1) / 2;
  const hx = (H.x1 - H.x0) / 2;
  B.paint(...PIT, STAL);
  B.abox(xm, H.yFloor - 3, 0, hx, 3, H.hz + t);
  for (const sd of [-1, 1]) B.abox(xm, yMid, sd * (H.hz + t / 2), hx, yHalf, t / 2);
  B.abox(H.x0 - t / 2, yMid, 0, t / 2, yHalf, H.hz + t);
  B.abox(H.x1 - t / 2, yMid, 0, t / 2, yHalf, H.hz + t);
  B.paint(...HOUSING, STAL);
  for (const sd of [-1, 1]) B.abox(xm, H.yTop - 4, sd * (H.hz + t + 2.5), hx, 3, 2.5);
  B.paint(...STEEL, STAL);
  for (const sd of [-1, 1]) post(B, xm, H.yFloor - 6, sd * (H.hz - 12), 6, 6);
}

/** Listwa (belka emiterów pola z odcinkami): obudowa, lico wierzchu z odcinkami, lico od strony pasa. */
function rail(B, R, ch, nSeg, sd) {
  const zc = (R.z0 + R.z1) / 2;
  const hz = (R.z1 - R.z0) / 2;
  // (obudowa i lica nie wychodzą ku pasmu poza krawędź listwy |z| = 110 — nad pasmem nic)
  B.paint(...HOUSING, STAL);
  B.abox((R.x0 + R.x1) / 2, R.y0 - 4, zc + sd * 0.5, (R.x1 - R.x0) / 2, 4, hz + 0.5);
  B.paint(...DARK, STAL);
  B.abox((R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2 - 0.5, zc, (R.x1 - R.x0) / 2, (R.y1 - R.y0) / 2 - 0.5, hz);
  for (let i = 0; i < nSeg; i++) {
    const x0 = R.x0 + R.seg * i;
    B.paint(...CYAN, POLE, ch + (i + 0.5) / 64);
    // wierzch odcinka (krawędź arkusza leży nad nim) i lico ku pasmu
    B.abox(x0 + R.seg / 2, R.y1 - 0.4, zc, R.seg / 2 - 0.6, 0.4, hz - 0.5);
    B.abox(x0 + R.seg / 2, (R.y0 + R.y1) / 2, sd > 0 ? R.z0 + 0.3 : R.z1 - 0.3, R.seg / 2 - 0.6, (R.y1 - R.y0) / 2 - 0.8, 0.3);
  }
  // szwy między odcinkami (ciemne) widać z kamery gry jako podział listwy
  B.paint(...YELLOW, FARBA);
  B.abox(R.x0 - 2, (R.y0 + R.y1) / 2 - 2, zc, 2, (R.y1 - R.y0) / 2 + 2, hz);
  B.abox(R.x1 + 2, (R.y0 + R.y1) / 2 - 2, zc, 2, (R.y1 - R.y0) / 2 + 2, hz);
}

/**
 * Listwy wyrzutu (−z na żebrze łoża wózków, +z wisi na dwóch słupach na końcach), (poprawki) łoże torów i WÓZKI CHWYTU
 * (zbudowane na postoju `WOZEK.park`; jadą w shaderze — grupy ruchu).
 */
function rails(B) {
  const R = CHWYT.rail;
  rail(B, R, DZ_KANAL.wyrzut, LISTWA_SEG, -1);
  const Wz = WOZEK;
  const Bd = Wz.bed;
  const xBed1 = CHWYT.xStop + Wz.off + Wz.len / 2 + 30;
  // (runda 9, dopracowanie) WSPORNIK listwy −z: słup od pokładu i belka pod listwą tylko przy jej początku (przed postojem
  // wózków) — dalej pod listwą przejeżdżają ramiona chwytaków do krawędzi arkusza
  const Bk = CHWYT.bracket;
  B.paint(...STEEL, STAL);
  post(B, (Bk.x0 + Bk.x1) / 2, R.y0 - 8, (CHWYT.ribZ[0] + CHWYT.ribZ[1]) / 2, (Bk.x1 - Bk.x0) / 2, (CHWYT.ribZ[1] - CHWYT.ribZ[0]) / 2);
  B.paint(...YELLOW, PASY, 0);
  B.abox((Bk.x0 + Bk.x1) / 2, R.y0 - 8.4, (CHWYT.ribZ[0] + CHWYT.ribZ[1]) / 2 - 3, (Bk.x1 - Bk.x0) / 2, 0.4, 3);
  // łoże torów (płyta na słupach, nisko pod ramionami) i cztery tory (ciemne listwy), czoła łoża w żółci; wózki chwytu
  // (korpus, słup, ramię, szczęka) rysuje partia `chwytakTSL.js` z modelu
  B.paint(...FRAME, STAL);
  B.abox((Bd.x0 + xBed1) / 2, (Bd.y0 + Bd.y1) / 2, (Bd.z0 + Bd.z1) / 2, (xBed1 - Bd.x0) / 2, (Bd.y1 - Bd.y0) / 2, (Bd.z1 - Bd.z0) / 2);
  B.paint(...STEEL, STAL);
  for (let x = Bd.x0 + 30; x < xBed1; x += 190) post(B, x, Bd.y0, (Bd.z0 + Bd.z1) / 2, 6, 14);
  B.paint(...DARK, STAL);
  for (const z of Wz.z) B.abox((Bd.x0 + xBed1) / 2, Bd.y1 + 0.5, z, (xBed1 - Bd.x0) / 2 - 4, 0.5, 2.2);
  B.paint(...YELLOW, PASY, 0);
  for (const x of [Bd.x0 + 3, xBed1 - 3]) B.abox(x, Bd.y1 + 1, (Bd.z0 + Bd.z1) / 2, 3, 1, (Bd.z1 - Bd.z0) / 2);
  const K = CHWYT.kickRail;
  rail(B, K, DZ_KANAL.wyrzut, WYRZUT_SEG, 1);
  B.paint(...STEEL, STAL);
  for (const x of CHWYT.hangX) {
    post(B, x, K.y1 + 6, CHWYT.hangZ, 4, 6);
    B.abox(x, K.y1 + 3, (CHWYT.hangZ + K.z1) / 2, 4, 3, (CHWYT.hangZ - K.z1) / 2 + 2);
  }
  B.paint(...YELLOW, PASY, 0);
  for (const x of CHWYT.hangX) B.abox(x, K.y1 + 6.4, CHWYT.hangZ, 5, 0.4, 7);
}

/** Grzebień: linie emiterów pola (z −131 … −251) i ramy końcowe z licem pola od strony płyt. */
function comb(B) {
  const S = STOJAK;
  const Lx = S.line;
  const F = S.frame;
  B.paint(...CYAN, POLE, DZ_KANAL.grzebien);
  for (let k = 1; k <= S.buf; k++) {
    const z = S.zIn - S.pitch * k - 4.5;
    B.abox((Lx.x0 + Lx.x1) / 2, Lx.y - 0.8, z, (Lx.x1 - Lx.x0) / 2, 0.8, Lx.hw);
  }
  B.paint(...DARK, STAL);
  for (let k = 1; k <= S.buf; k++) {
    const z = S.zIn - S.pitch * k - 4.5;
    B.abox((Lx.x0 + Lx.x1) / 2, Lx.y - 3.2, z, (Lx.x1 - Lx.x0) / 2, 1.6, Lx.hw + 1.4);
  }
  for (const [x0, x1, inner] of [[F.xa0, F.xa1, F.xa1], [F.xb0, F.xb1, F.xb0]]) {
    const xm = (x0 + x1) / 2;
    const hx = (x1 - x0) / 2;
    B.paint(...YELLOW, FARBA);
    // (runda 9, dopracowanie) rama A (od strony noża) stoi tylko na słupie zewnętrznym — pod nią przejeżdżają tory
    // chwytaków (z −192…−143); belki ramy są nad ramionami
    for (const z of [F.z0 + 5, F.z1 - 5]) if (!(x0 === F.xa0 && z > F.z0 + 5)) post(B, xm, F.yTop, z, hx, 5);
    B.abox(xm, F.yTop - 4, (F.z0 + F.z1) / 2, hx, 4, (F.z1 - F.z0) / 2);
    B.paint(...HOUSING, STAL);
    B.abox(xm, Lx.y - 4, (F.z0 + F.z1) / 2, hx, 4, (F.z1 - F.z0) / 2);
    // lico pola końca (trzyma płyty za końce): wąskie listwy emitera na wewnętrznej stronie ramy na wysokości płyt
    B.paint(...CYAN, POLE, DZ_KANAL.grzebien);
    const sx = inner === x1 ? 0.3 : -0.3;
    for (const yy of [Lx.y + 30, Lx.y + 170]) B.abox(inner + sx, yy, (F.z0 + F.z1) / 2, 0.3, 1.2, (F.z1 - F.z0) / 2 - 8);
  }
  B.paint(...YELLOW, PASY, 1);
  B.abox(F.xa0 - 6, DECK_Y + 0.6, (F.z0 + F.z1) / 2, 4, 0.6, (F.z1 - F.z0) / 2);
}

/** Pomost kaset (bufor pustej, załadunek, odbiór), szyny pola pod kasetami, tor dowozu pustych. */
function deckOfCassettes(B) {
  const K = KASETA;
  const D = K.deck;
  const top = D.y;
  const plate = (x0, x1, z0, z1) => {
    B.paint(...FRAME, STAL);
    B.abox((x0 + x1) / 2, top - 5, (z0 + z1) / 2, (x1 - x0) / 2, 5, (z1 - z0) / 2);
    B.paint(...STEEL, STAL);
    for (let x = x0 + 40; x < x1; x += 230) for (const z of [z0 + 20, z1 - 20]) post(B, x, top - 10, z, 8, 8);
  };
  plate(D.x0, K.x0, K.z0 + 2, K.z1 - 2);                     // bufor pustej
  plate(K.x0, D.x1, D.zb0, K.z1 - 2);                        // załadunek i odbiór
  // szyny pola pod kasetą (wzdłuż ruchu): bufor → załadunek (x), załadunek → odbiór (z)
  B.paint(...CYAN_DIM, POLE, DZ_KANAL.kaseta);
  for (const z of [K.z0 + 12, K.z1 - 12]) B.abox((D.x0 + D.x1) / 2, top + 0.4, z, (D.x1 - D.x0) / 2 - 6, 0.4, 2);
  for (const x of [K.x0 + 30, K.x1 - 30]) B.abox(x, top + 0.4, (D.zb0 + K.z0) / 2, 2, 0.4, (K.z0 - D.zb0) / 2 - 4);
  // tor dowozu pustych: od krawędzi −z pokładu do bufora (dwie belki na słupach)
  const zE = HALA.deck.z0;
  B.paint(...FRAME, STAL);
  for (const x of [D.x0 + 20, K.x0 - 25]) {
    B.abox(x, top - 5, (zE + K.z0) / 2, 12, 5, (K.z0 - zE) / 2);
    for (let z = zE + 60; z < K.z0; z += 200) post(B, x, top - 10, z, 6, 6);
  }
  B.paint(...CYAN_DIM, POLE, DZ_KANAL.kaseta);
  for (const x of [D.x0 + 20, K.x0 - 25]) B.abox(x, top + 0.4, (zE + K.z0) / 2, 2, 0.4, (K.z0 - zE) / 2 - 4);
  B.paint(...YELLOW, PASY, 0);
  B.abox((K.x0 + D.x1) / 2, top + 0.5, D.zb0 - 6, (D.x1 - K.x0) / 2, 0.5, 5);
}

/** Kaseta k (grupa ruchoma, zbudowana w miejscu załadunku). */
function cassette(B, k) {
  const K = KASETA;
  B.move(0, 0, DZ_MARK.ruch0 + k);
  // dno z liniami pola slotów (8)
  B.paint(...HOUSING, STAL);
  B.abox((K.x0 + K.x1) / 2, (K.y0 + K.yD) / 2, (K.z0 + K.z1) / 2, (K.x1 - K.x0) / 2, (K.yD - K.y0) / 2, (K.z1 - K.z0) / 2);
  B.paint(...DARK, STAL);
  B.abox((K.x0 + K.x1) / 2, K.yD + 0.2, (K.z0 + K.z1) / 2, (K.x1 - K.x0) / 2 - 22, 0.2, (K.z1 - K.z0) / 2 - 4);
  B.paint(...CYAN, POLE, DZ_KANAL.kaseta);
  for (let s = 0; s < K.n; s++) B.abox((CHWYT.xStop + CHWYT.xStop + 640) / 2, K.yD + 0.6, slotZ(s) - 4.5, 318, 0.4, 1.4);
  // słupki narożne, belki końcowe (wierzch i dół), belka dalsza (strona ku grzebieniowi otwarta)
  B.paint(...YELLOW, FARBA);
  for (const x of [K.x0 + 10, K.x1 - 10]) for (const z of [K.z0 + 5, K.z1 - 5]) B.abox(x, (K.yD + K.y1) / 2, z, 10, (K.y1 - K.yD) / 2, 5);
  for (const x of [K.x0 + 10, K.x1 - 10]) B.abox(x, K.y1 - 5, (K.z0 + K.z1) / 2, 10, 5, (K.z1 - K.z0) / 2);
  B.paint(...FRAME, STAL);
  B.abox((K.x0 + K.x1) / 2, K.y1 - 4, K.z0 + 3, (K.x1 - K.x0) / 2 - 20, 4, 3);
  B.abox((K.x0 + K.x1) / 2, K.yD + 8, K.z0 + 3, (K.x1 - K.x0) / 2 - 20, 4, 3);
  // lico pola końców (od strony płyt): wąskie listwy emitera na wysokości dolnej i górnej części płyt
  B.paint(...CYAN, POLE, DZ_KANAL.kaseta);
  for (const x of [K.x0 + 20.3, K.x1 - 20.3]) for (const yy of [K.yD + 30, K.yD + 170]) B.abox(x, yy, (K.z0 + K.z1) / 2, 0.3, 1.2, (K.z1 - K.z0) / 2 - 12);
  // pasy na belkach końcowych (wierzch — kaseta z kamery gry ma żółto-czarne końce)
  B.paint(...YELLOW, PASY, 0);
  for (const x of [K.x0 + 10, K.x1 - 10]) B.abox(x, K.y1 + 0.4, (K.z0 + K.z1) / 2, 9, 0.4, (K.z1 - K.z0) / 2 - 2);
  B.move(0, 0, 0);
}

/** Ściana czołowa: brama WYJAZD KASET (−z) z tunelem, otwór PRZETOP w osi z tunelem, reszta pełna. */
function wall(B, exitOpen = false) {
  const Wl = DZIEL.wall;
  const E = DZIEL.exit;
  const D = HALA.deck;
  const xm = (Wl.x0 + Wl.x1) / 2;
  const hx = (Wl.x1 - Wl.x0) / 2;
  const yt = Wl.yTop;
  const PZ = PRZETOP;
  B.paint(...HOUSING, STAL);
  // pełne pasy ściany: [z0, −exit.z1], [exit.z0, −hz], [hz, z1] — otwór bramy z E.z0…E.z1 (ujemne), otwór przetopu |z| ≤ hz
  const zs = [D.z0, E.z0, E.z1, -PZ.hz, PZ.hz, D.z1];
  for (let k = 0; k < zs.length; k += 2) post(B, xm, yt, (zs[k] + zs[k + 1]) / 2, hx, (zs[k + 1] - zs[k]) / 2);
  // pod i nad bramą kaset (nadproże do yL)
  post(B, xm, E.y0, (E.z0 + E.z1) / 2, hx, (E.z1 - E.z0) / 2);
  B.abox(xm, (E.y1 + E.yL) / 2, (E.z0 + E.z1) / 2 , hx, (E.yL - E.y1) / 2, (E.z1 - E.z0) / 2 + 20);
  // pod i nad otworem przetopu
  post(B, xm, PZ.y0, 0, hx, PZ.hz);
  B.abox(xm, (PZ.y1 + yt) / 2, 0, hx, (yt - PZ.y1) / 2, PZ.hz);
  // obramowania (żółte) i lampa bramy (kanał bramy)
  B.paint(...YELLOW, PASY, 0);
  B.abox(Wl.x0 - 0.5, E.y1 + 4, (E.z0 + E.z1) / 2, 0.5, 4, (E.z1 - E.z0) / 2 + 6);
  for (const z of [E.z0 - 4, E.z1 + 4]) B.abox(Wl.x0 - 0.5, (E.y0 + E.y1) / 2, z, 0.5, (E.y1 - E.y0) / 2, 4);
  B.abox(Wl.x0 - 0.5, PZ.y1 + 4, 0, 0.5, 4, PZ.hz + 6);
  for (const z of [-PZ.hz - 4, PZ.hz + 4]) B.abox(Wl.x0 - 0.5, (PZ.y0 + PZ.y1) / 2, z, 0.5, (PZ.y1 - PZ.y0) / 2, 4);
  B.paint(...WARM, POLE, DZ_KANAL.brama);
  B.abox(Wl.x0 - 3, E.y1 + 14, (E.z0 + E.z1) / 2, 3, 3, (E.z1 - E.z0) / 2 - 20);
  B.abox(xm, E.yL + 1, (E.z0 + E.z1) / 2, 6, 1, (E.z1 - E.z0) / 2 - 30);
  // TUNEL WYJAZDU KASET za ścianą (dach, ściany, dno, czoło) — kaseta znika w nim
  B.paint(...DARK, STAL);
  {
    const x0 = Wl.x1;
    const x1 = Wl.x1 + KASETA.exit.dx;
    const zc = (E.z0 + E.z1) / 2;
    const hz = (E.z1 - E.z0) / 2;
    // (kompleks huty, `exitOpen`) bez dachu i czoła: otwarty tor wyjazdu — kaseta widoczna z góry aż do placu odbioru
    if (!exitOpen) B.abox((x0 + x1) / 2, E.y1 + 6, zc, (x1 - x0) / 2, 6, hz + 10);
    B.abox((x0 + x1) / 2, E.y0 - 6, zc, (x1 - x0) / 2, 6, hz + 10);
    for (const e of [-1, 1]) B.abox((x0 + x1) / 2, (E.y0 + E.y1) / 2, zc + e * (hz + 5), (x1 - x0) / 2, (E.y1 - E.y0) / 2 + 6, 5);
    if (!exitOpen) {
      B.abox(x1 + 5, (E.y0 + E.y1) / 2, zc, 5, (E.y1 - E.y0) / 2 + 12, hz + 10);
      B.paint(...YELLOW, PASY, 0);
      B.abox((x0 + x1) / 2, E.y1 + 12.5, zc, (x1 - x0) / 2, 0.5, 8);
    }
  }
  // TUNEL PRZETOPU za ścianą (dach — odpad znika pod nim; dno, ściany, czoło)
  B.paint(...DARK, STAL);
  {
    const x0 = Wl.x1;
    const x1 = PZ.x1;
    const hz = PZ.hz + 10;
    B.abox((x0 + x1) / 2, PZ.y1 + 6, 0, (x1 - x0) / 2, 6, hz + 6);
    B.abox((x0 + x1) / 2, PZ.y0 - 6, 0, (x1 - x0) / 2, 6, hz + 6);
    for (const e of [-1, 1]) B.abox((x0 + x1) / 2, (PZ.y0 + PZ.y1) / 2, e * (hz + 3), (x1 - x0) / 2, (PZ.y1 - PZ.y0) / 2 + 6, 3);
    B.abox(x1 + 5, (PZ.y0 + PZ.y1) / 2, 0, 5, (PZ.y1 - PZ.y0) / 2 + 12, hz + 6);
    B.paint(...YELLOW, PASY, 1);
    B.abox((x0 + x1) / 2, PZ.y1 + 12.5, 0, (x1 - x0) / 2, 0.5, 8);
  }
  // pasy na koronie ściany
  B.paint(...YELLOW, PASY, 1);
  B.abox(xm, yt + 0.5, (D.z0 + D.z1) / 2, hx - 4, 0.5, (D.z1 - D.z0) / 2 - 20);
}

/** Kurtyna osłony wzdłuż brzegów pokładu strefy (z0 / z1 pokładu) — próg pola jak na x 3138 (kanał stacji). */
function edgeCurtain(B) {
  const D = HALA.deck;
  const x0 = ODZG.xc;
  const x1 = DZIEL.wall.x0;
  for (const [z, s] of [[D.z0 + 8, 1], [D.z1 - 8, -1]]) {
    B.paint(...FRAME, STAL);
    B.abox((x0 + x1) / 2, DECK_Y + 3.5, z, (x1 - x0) / 2, 3.5, 3);
    B.paint(...CYAN_DIM, POLE, ODZ_KANAL);
    B.abox((x0 + x1) / 2, DECK_Y + 7.4, z, (x1 - x0) / 2 - 2, 0.4, 1.6);
    B.paint(...YELLOW, PASY, 1);
    B.abox((x0 + x1) / 2, DECK_Y + 0.6, z + s * 8, (x1 - x0) / 2, 0.6, 4);
    B.paint(...HOUSING, STAL);
    // słupy kurtyny (po stronie +z tylko przed strefą zwijarek — x < 4400)
    for (let x = x0 + 200; x < (s < 0 ? 4400 : x1); x += 400) post(B, x, DECK_Y + 60, z, 6, 6);
  }
}

/** Wymiary brył zwijarek (wspólne z testami kolizji). */
export const ZW_BRYLY = Object.freeze({
  // belka głowicy (stała): x0…x1, spód / wierzch y, półszerokość; z belki Z1 / Z2 (poza kręgiem — wysięgnik w z do osi)
  beam: Object.freeze({ x0: 4360, x1: 4700, y0: -790, y1: -770, hz: 18, z: Object.freeze([440, 1160]) }),
  // ramię głowicy (nad wierzchem kręgu i piastą), półszerokość; piasta (obraca się z trzpieniem — partia kręgów)
  arm: Object.freeze({ y0: -1046, y1: -1034, hx: 18, hub: Object.freeze({ r: 50, y0: -1068, y1: -1056 }) }),
  // wózek kręgu: talerz (wierzch, grubość, półbok), korpus; szyny wzdłuż x na z ± `railZ`
  cart: Object.freeze({ plateY: -1274, plateH: 6, hp: 60, hx: 70, hz: 50, railZ: 40 }),
  // sanie: płozy z siodłem na z ± `armZ`, półdługość w x; szyny wzdłuż z na x ± `railX`
  sled: Object.freeze({ armZ: 100, hz: 14, hx: 130, top: -1278, railX: 100 }),
  // ramy C skrętarki: belka dolna (wierzch), słup +z (z0…z1), wierzch słupa (przy wózkach noża niższy)
  frame: Object.freeze({ hx: 6, yBar: -1286, z0: 150, z1: 162, yTop: -1070, yTopLow: -1125, xLow: 3760, zBar0: -120 }),
  // prowadnica łuku i biegu: odstęp od osi taśmy na zewnątrz zgięcia / od strony ściany, grubość, wysokość
  guide: Object.freeze({ off: 22, w: 14, y0: -1282, y1: -1160 }),
  // tunel wyjazdu kręgów za krawędzią pokładu (dach nad wierzchem kręgu — krąg znika pod nim)
  tunnel: Object.freeze({ len: SLED_OUT + 60, roof: -1036, hx: 160 })
});

/**
 * (runda 9, etap „Zwijarka”) SKRĘTARKA (ramy C), PROWADNICA, ZWIJARKI Z1 / Z2 (belka, wózek głowicy, ramię z obudową silnika),
 * WÓZKI KRĘGÓW (talerz), SANIE ODBIORU (płozy z siodłem pola), SZYNY, BRAMY KRĘGÓW z tunelem, napisy. Ruchome — grupy
 * `ZW_MARK` (przesunięcia z modelu: `zwijanieObraz.js`); trzpienie, piasty i kręgi rysuje partia `kregTSL.js`.
 */
function coiler(B, exitOpen = false) {
  const Bz = ZW_BRYLY;
  const D = HALA.deck;
  // --- SKRĘTARKA: ramy C otwarte ku −z i ku górze (emitery pod taśmą i na słupie po +z) ---
  TWIST_FRAMES.forEach((x, i) => {
    const Fr = Bz.frame;
    const top = x < Fr.xLow ? Fr.yTopLow : Fr.yTop;
    B.paint(...HOUSING, STAL);
    B.abox(x, Fr.yBar - 5, (Fr.zBar0 + Fr.z1) / 2, Fr.hx, 5, (Fr.z1 - Fr.zBar0) / 2);
    post(B, x, top, (Fr.z0 + Fr.z1) / 2, Fr.hx, (Fr.z1 - Fr.z0) / 2);
    B.paint(...STEEL, STAL);
    post(B, x, Fr.yBar - 10, Fr.zBar0 + 10, Fr.hx - 1, 8);
    // lica emiterów: wierzch belki dolnej pod taśmą i lico słupa ku taśmie (kanał 48 + i — siła skrętu na ramie)
    B.paint(...CYAN, POLE, DZ_KANAL.skret0 + i);
    B.abox(x, Fr.yBar + 0.4, (Fr.zBar0 + Fr.z0) / 2 + 8, Fr.hx - 1.5, 0.4, (Fr.z0 - Fr.zBar0) / 2 - 12);
    B.abox(x, (Fr.yBar + top) / 2, Fr.z0 - 0.4, Fr.hx - 1.5, (top - Fr.yBar) / 2 - 6, 0.4);
    B.paint(...YELLOW, PASY, 0);
    B.abox(x, top + 0.4, (Fr.z0 + Fr.z1) / 2, Fr.hx, 0.4, (Fr.z1 - Fr.z0) / 2);
  });
  // --- PROWADNICA łuku (zewnętrzna strona zgięcia) i biegu (od strony ściany) ---
  {
    const G = Bz.guide;
    const R = ZWIJ.arc.R + G.off;
    const n = 12;
    const ym = (G.y0 + G.y1) / 2;
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + (Math.PI / 2) * k / n;
      const a1 = -Math.PI / 2 + (Math.PI / 2) * (k + 1) / n;
      const r1 = R + G.w / 2;
      B.paint(...HOUSING, STAL);
      B.beam(ZWIJ.arc.cx + r1 * Math.cos(a0), ym, ZWIJ.arc.cz + r1 * Math.sin(a0), ZWIJ.arc.cx + r1 * Math.cos(a1), ym, ZWIJ.arc.cz + r1 * Math.sin(a1), G.w, G.y1 - G.y0);
      B.paint(...CYAN_DIM, POLE, DZ_KANAL.prowadnica);
      const rr = R - 0.3;
      for (const yy of [G.y0 + 14, G.y1 - 14]) B.beam(ZWIJ.arc.cx + rr * Math.cos(a0), yy, ZWIJ.arc.cz + rr * Math.sin(a0), ZWIJ.arc.cx + rr * Math.cos(a1), yy, ZWIJ.arc.cz + rr * Math.sin(a1), 0.6, 3);
    }
    const xg = ZWIJ.run + G.off;
    const z0 = ZWIJ.arc.cz;
    const z1 = D.z1 - 60;
    B.paint(...HOUSING, STAL);
    B.abox(xg + G.w / 2, ym, (z0 + z1) / 2, G.w / 2, (G.y1 - G.y0) / 2, (z1 - z0) / 2);
    B.paint(...CYAN_DIM, POLE, DZ_KANAL.prowadnica);
    for (const yy of [G.y0 + 14, G.y1 - 14]) B.abox(xg + 0.3, yy, (z0 + z1) / 2, 0.3, 1.5, (z1 - z0) / 2 - 4);
    B.paint(...STEEL, STAL);
    for (let z = z0 + 40; z < z1; z += 160) post(B, xg + G.w / 2, G.y0, z, G.w / 2, 6);
    B.paint(...YELLOW, PASY, 1);
    B.abox(xg + G.w / 2, G.y1 + 0.4, (z0 + z1) / 2, G.w / 2, 0.4, (z1 - z0) / 2);
  }
  // --- ZWIJARKI ---
  ZWIJ.Z.forEach((Zk, k) => {
    const zT = Zk.zT;
    const zb = Bz.beam.z[k];
    const X = MANDREL_READY_X;
    // belka głowicy (stała) z podporą przy końcu, mocowana w ścianie
    B.paint(...FRAME, STAL);
    B.abox((Bz.beam.x0 + Bz.beam.x1) / 2, (Bz.beam.y0 + Bz.beam.y1) / 2, zb, (Bz.beam.x1 - Bz.beam.x0) / 2, (Bz.beam.y1 - Bz.beam.y0) / 2, Bz.beam.hz);
    B.paint(...STEEL, STAL);
    post(B, Bz.beam.x0 + 12, Bz.beam.y0, zb, 10, 10);
    // (poprawki: ściana czołowa odsunięta o `HALA_EXT` — drugi koniec belki na słupie)
    post(B, Bz.beam.x1 - 12, Bz.beam.y0, zb, 12, 12);
    B.paint(...YELLOW, PASY, 1);
    B.abox((Bz.beam.x0 + Bz.beam.x1) / 2, Bz.beam.y1 + 0.4, zb, (Bz.beam.x1 - Bz.beam.x0) / 2, 0.4, Bz.beam.hz - 3);
    // szyny wózka kręgu (wzdłuż x) i sań (wzdłuż z, do tunelu za krawędzią pokładu)
    B.paint(...FRAME, STAL);
    for (const sz of [-1, 1]) B.abox((Zk.rail[0] + Zk.rail[1]) / 2, DECK_Y + 2, zT + sz * Bz.cart.railZ, (Zk.rail[1] - Zk.rail[0]) / 2, 2, 4);
    const zs1 = D.z1 + Bz.tunnel.len;
    for (const sx of [-1, 1]) B.abox(Zk.xStand + sx * Bz.sled.railX, DECK_Y + 2, (zT - 160 + zs1) / 2, 4, 2, (zs1 - zT + 160) / 2);
    // WÓZEK GŁOWICY (grupa: x razem z trzpieniem)
    B.move(0, 0, DZ_MARK.ruch0 + ZW_MARK.carriage[k]);
    B.paint(...YELLOW, FARBA);
    B.abox(X, Bz.beam.y0 - 12, zb, 30, 12, Bz.beam.hz + 6);
    B.paint(...HOUSING, STAL);
    B.abox(X, Bz.beam.y0 - 25, zb, 22, 2, Bz.beam.hz + 2);
    B.move(0, 0, 0);
    // RAMIĘ GŁOWICY (grupa: x i podniesienie) — wysięgnik w z od belki do osi trzpienia, siłownik do wózka, obudowa silnika
    B.move(0, 0, DZ_MARK.ruch0 + ZW_MARK.arm[k]);
    const A = Bz.arm;
    const zA = Math.min(zb, zT);
    const zB = Math.max(zb, zT);
    B.paint(...YELLOW, FARBA);
    B.abox(X, (A.y0 + A.y1) / 2, (zA + zB) / 2, A.hx, (A.y1 - A.y0) / 2, (zB - zA) / 2 + 14);
    B.paint(...YELLOW, PASY, 0);
    B.abox(X, A.y1 + 0.4, (zA + zB) / 2, A.hx - 3, 0.4, (zB - zA) / 2);
    B.paint(...STEEL, STAL);
    B.abox(X, (A.y1 + Bz.beam.y0 - 27) / 2, zb, 9, (Bz.beam.y0 - 27 - A.y1) / 2, 9);
    B.paint(...HOUSING, STAL);
    B.abox(X, (A.hub.y1 + A.y0) / 2 + 2, zT, 18, (A.y0 - A.hub.y1) / 2 + 2, 18);
    // palce pola nad piastą (świecą przy chwycie czoła i pierwszym zwoju)
    B.paint(...CYAN, POLE, DZ_KANAL.zwijarka0 + k);
    for (const sx of [-1, 1]) B.abox(X + sx * 19, A.hub.y1 + 6, zT, 0.4, 5, 14);
    for (const sz of [-1, 1]) B.abox(X, A.hub.y1 + 6, zT + sz * 19, 14, 5, 0.4);
    B.move(0, 0, 0);
    // WÓZEK KRĘGU (grupa: x, opuszczenie talerza): korpus nisko nad szynami, talerz pod trzpieniem
    B.move(0, 0, DZ_MARK.ruch0 + ZW_MARK.cart[k]);
    const Cc = Bz.cart;
    const yb0 = DECK_Y + 4;
    const yb1 = Cc.plateY - Cc.plateH;
    B.paint(...YELLOW, FARBA);
    B.abox(X, (yb0 + yb1) / 2, zT, Cc.hx, (yb1 - yb0) / 2, Cc.hz);
    B.paint(...HOUSING, STAL);
    B.abox(X, Cc.plateY - Cc.plateH / 2, zT, Cc.hp, Cc.plateH / 2, Cc.hp);
    B.paint(...DARK, STAL);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.abox(X + sx * (Cc.hx - 14), DECK_Y + 6, zT + sz * Cc.railZ, 10, 4, 6);
    B.paint(...YELLOW, PASY, 1);
    for (const sx of [-1, 1]) B.abox(X + sx * (Cc.hx - 4), yb1 + 0.4, zT, 4, 0.4, Cc.hz - 2);
    B.move(0, 0, 0);
    // SANIE ODBIORU (grupa: z): dwie płozy z siodłem pola po bokach talerza (wózek przejeżdża między nimi)
    B.move(0, 0, DZ_MARK.ruch0 + ZW_MARK.sled[k]);
    const S = Bz.sled;
    for (const sz of [-1, 1]) {
      const zc = zT + sz * S.armZ;
      B.paint(...FRAME, STAL);
      B.abox(Zk.xStand, (yb0 + S.top) / 2 - 3, zc, S.hx, (S.top - yb0) / 2 - 3, S.hz);
      B.paint(...YELLOW, FARBA);
      for (const sx of [-1, 1]) B.abox(Zk.xStand + sx * (S.hx - 8), S.top - 3, zc, 8, 3, S.hz + 2);
      B.paint(...CYAN, POLE, DZ_KANAL.kaseta);
      B.abox(Zk.xStand, S.top - 0.4, zc, S.hx - 18, 0.4, S.hz - 4);
    }
    B.move(0, 0, 0);
  });
  // --- BRAMY KRĘGÓW na krawędzi +z pokładu z tunelem wyjazdu ---
  {
    const z = D.z1;
    const Tn = Bz.tunnel;
    ZWIJ.Z.forEach((Zk) => {
      const x0 = Zk.xStand - Tn.hx;
      const x1 = Zk.xStand + Tn.hx;
      B.paint(...DARK, STAL);
      for (const x of [x0 - 8, x1 + 8]) post(B, x, Tn.roof + 6, z, 8, 8);
      // (kompleks huty, `exitOpen`) bez dachu i czoła: krąg widoczny z góry aż do placu odbioru
      if (!exitOpen) B.abox((x0 + x1) / 2, Tn.roof + 3, z + Tn.len / 2, (x1 - x0) / 2 + 16, 3, Tn.len / 2);
      for (const x of [x0 - 5, x1 + 5]) B.abox(x, (DECK_Y + Tn.roof) / 2, z + Tn.len / 2, 5, (Tn.roof - DECK_Y) / 2, Tn.len / 2);
      if (!exitOpen) B.abox((x0 + x1) / 2, (DECK_Y + Tn.roof) / 2, z + Tn.len + 5, (x1 - x0) / 2 + 10, (Tn.roof - DECK_Y) / 2, 5);
      B.paint(...YELLOW, PASY, 0);
      B.abox((x0 + x1) / 2, Tn.roof + 6.4, z + 6, (x1 - x0) / 2 + 12, 0.4, 6);
      B.paint(...WARM, POLE, DZ_KANAL.bramaKregow);
      B.abox((x0 + x1) / 2, Tn.roof - 2, z - 3, (x1 - x0) / 2 - 20, 2, 2);
    });
  }
  // napisy
  B.paint(0.55, 0.42, 0.08, FARBA);
  paintText(B, 'KREGI', 3720, DECK_Y, 320, 7);
  const w = paintText(B, 'WYJAZD KREGOW', 3420, DECK_Y, 1060, 5);
  paintText(B, 'v', 3420 + w + 15, DECK_Y, 1060, 5);
}

/**
 * Prostopadłościany brył stałych zwijarek [x0, x1, y0, y1, z0, z1] (testy kolizji z drogą taśmy, kręgów i sań): ramy
 * skrętarki, prowadnica biegu, belki głowic. Ruchome (wózki, sanie, ramiona) — testy liczą z modelu.
 */
export function coilerBoxes() {
  const Bz = ZW_BRYLY;
  const out = [];
  TWIST_FRAMES.forEach((x, i) => {
    const Fr = Bz.frame;
    out.push({ id: `ramaDol${i}`, b: [x - Fr.hx, x + Fr.hx, Fr.yBar - 10, Fr.yBar + 0.8, Fr.zBar0, Fr.z1] });
    out.push({ id: `ramaSlup${i}`, b: [x - Fr.hx, x + Fr.hx, HALA.deckY, (x < Fr.xLow ? Fr.yTopLow : Fr.yTop) + 0.8, Fr.z0 - 0.8, Fr.z1] });
  });
  const G = Bz.guide;
  out.push({ id: 'prowadnicaBiegu', b: [ZWIJ.run + G.off, ZWIJ.run + G.off + G.w, G.y0, G.y1 + 0.8, ZWIJ.arc.cz, HALA.deck.z1 - 60] });
  Bz.beam.z.forEach((z, k) => out.push({ id: `belka${k}`, b: [Bz.beam.x0, Bz.beam.x1, Bz.beam.y0 - 2, Bz.beam.y1 + 0.8, z - Bz.beam.hz, z + Bz.beam.hz] }));
  return out;
}
void sAtTwistX; void frameAt;

/** Napisy: „KASETY” przy torze dowozu, „WYJAZD KASET ▸” przy odbiorze. */
function labels(B) {
  B.paint(0.55, 0.42, 0.08, FARBA);
  const px = 7;
  paintText(B, 'KASETY', 3440, DECK_Y, -1000, px);
  const pw = 5;
  const w = paintText(B, 'WYJAZD KASET', 4040 + HALA_EXT, DECK_Y, -800, pw);
  paintText(B, '>', 4040 + HALA_EXT + w + 3 * pw, DECK_Y, -800, pw);
}

/** Wszystkie bryły dzielenia (wołane z `buildFormingStatic`); `zwijarka: false` — bez brył zwijarek (test wolnych obszarów
 *  etapu 1). */
export function buildDivider(B, { zwijarka = true, exitOpen = false } = {}) {
  B.move(0, 0, 0);
  knife(B);
  kerfChute(B);
  rails(B);
  comb(B);
  deckOfCassettes(B);
  for (let k = 0; k < 6; k++) cassette(B, k);
  wall(B, exitOpen);
  edgeCurtain(B);
  if (zwijarka) coiler(B, exitOpen);
  labels(B);
  B.move(0, 0, 0);
  void PASS_Y;
}

/**
 * (runda 9, dopracowanie) Przeszkody stałe na drodze CHWYTAKÓW [x0, x1, y0, y1, z0, z1] (test nieprzenikania): bryły stałe
 * dzielenia bez objętości torów wózków, linie emiterów grzebienia (z obudowami), wierzch noża przy postoju.
 */
export function gripperObstacles() {
  const S = STOJAK;
  const Lx = S.line;
  const out = dividerBoxes().filter((q) => !q.id.startsWith('torWozka'));
  for (let k = 1; k <= S.buf; k++) {
    const z = S.zIn - S.pitch * k - 4.5;
    out.push({ id: `liniaGrzebienia${k}`, b: [Lx.x0, Lx.x1, Lx.y - 4.8, Lx.y, z - Lx.hw - 1.4, z + Lx.hw + 1.4] });
  }
  const R = DZIEL.rails;
  out.push({ id: 'szynaNozaMinus', b: [R.x0, R.x1, R.y0, R.y1 + 1.2, -R.z1, -R.z0] });
  return out;
}

/** Prostopadłościany brył stałych dzielenia [x0, x1, y0, y1, z0, z1] (testy kolizji: listwy, grzebień, pomost, ściana). */
export function dividerBoxes() {
  const R = CHWYT.rail;
  const K = CHWYT.kickRail;
  const F = STOJAK.frame;
  const E = DZIEL.exit;
  const PZ = PRZETOP;
  const Wl = DZIEL.wall;
  return [
    { id: 'listwaWyrzutuMinus', b: [R.x0 - 4, R.x1 + 4, R.y0 - 8, R.y1, R.z0 - 2, R.z1 + 1] },
    // (runda 9, dopracowanie) wspornik listwy −z przy jej początku (słup do pokładu) zamiast żebra na łożu
    { id: 'wspornikListwy', b: [CHWYT.bracket.x0, CHWYT.bracket.x1, HALA.deckY, R.y0 - 8, CHWYT.ribZ[0], CHWYT.ribZ[1]] },
    { id: 'listwaWyrzutu', b: [K.x0 - 4, K.x1 + 4, K.y0 - 8, K.y1, K.z0 - 1, K.z1 + 2] },
    { id: 'lozeWozkow', b: [WOZEK.bed.x0, CHWYT.xStop + WOZEK.off + WOZEK.len / 2 + 30, WOZEK.bed.y0, WOZEK.bed.y1 + 1, WOZEK.bed.z0, WOZEK.bed.z1] },
    // wózki chwytu (tory — cała droga od postoju do spoczynku arkusza; przestrzeń korpusu nad torem)
    ...WOZEK.z.map((z, k) => ({ id: `torWozka${k}`, b: [WOZEK.park - WOZEK.len / 2, CHWYT.xStop + WOZEK.off + WOZEK.len / 2, WOZEK.bed.y1, WOZEK.y1, z - WOZEK.hw, z + WOZEK.hw] })),
    // rama A: słup zewnętrzny i belki (dolna — obudowa linii na wysokości płyt, górna); rama B — cała
    { id: 'ramaGrzebieniaA', b: [F.xa0, F.xa1, HALA.deckY, F.yTop, F.z0, F.z0 + 10] },
    { id: 'ramaGrzebieniaAbelka', b: [F.xa0, F.xa1, STOJAK.line.y - 8, STOJAK.line.y, F.z0, F.z1] },
    { id: 'ramaGrzebieniaAgora', b: [F.xa0, F.xa1, F.yTop - 8, F.yTop, F.z0, F.z1] },
    { id: 'ramaGrzebieniaB', b: [F.xb0, F.xb1, HALA.deckY, F.yTop, F.z0, F.z1] },
    { id: 'scianaDol', b: [Wl.x0, Wl.x1, HALA.deckY, PZ.y0, -PZ.hz, PZ.hz] },
    { id: 'scianaGora', b: [Wl.x0, Wl.x1, PZ.y1, Wl.yTop, -PZ.hz, PZ.hz] },
    { id: 'scianaPlus', b: [Wl.x0, Wl.x1, HALA.deckY, Wl.yTop, PZ.hz, HALA.deck.z1] },
    { id: 'scianaMinus', b: [Wl.x0, Wl.x1, HALA.deckY, Wl.yTop, E.z1, -PZ.hz] },
    { id: 'scianaKraniec', b: [Wl.x0, Wl.x1, HALA.deckY, Wl.yTop, HALA.deck.z0, E.z0] },
    { id: 'pomost', b: [KASETA.deck.x0, KASETA.deck.x1, KASETA.deck.y - 10, KASETA.deck.y, KASETA.deck.zb0, KASETA.z1 - 2] }
  ];
}
