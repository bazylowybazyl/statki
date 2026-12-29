import { PARY_FLOTY } from '../../data/lampyKadlubaFloty.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';

// Wariant F2. Pary na uskokach okrętów, mierzone na trójkątach P0 (Promienie).
// Wiersz: X, płyta i Y lewej burty, płyta i Y prawej, Z mocowania, kierunek na lewej burcie.
// Prawa odbija kierunek, ale dostaje własny punkt i własną płytę. Po eksporcie sprawdź mocowania
// w tests/swiatlaOprawy.test.mjs. Zmieniony model do tego czasu korzysta z lamp automatycznych.
const ATLAS = 1698256082, AQUILA = 1638980260;
const BIEL = [1, 0.96, 0.9], BURSZTYN = [1, 0.42, 0.12], PERLA = [1, 0.77, 0.51];
const LOD = [0.76, 0.9, 1];
const POKLAD = 0, BURTA = 1, WNEKA = -1;
// Półkąty wiązki w stopniach. Głębokość odcięcia za blachą z próby promieniami (probaSwiatla).
const NADBUDOWKA = { podstawa: POKLAD, wys: 4, r: 256, bok: 21, gora: 43, moc: 66, sufit: 15, barwa: BIEL, gleb: -17 };
const BOK = { podstawa: BURTA, wys: 12, r: 144, bok: 37, gora: 24, moc: 35, sufit: 8, barwa: BIEL };
const KANAL = { podstawa: WNEKA, wys: 7, r: 175, bok: 26, gora: 38, moc: 35, sufit: 12, barwa: BURSZTYN };
const RUFA = { podstawa: POKLAD, wys: 10, r: 162, bok: 34, gora: 30, moc: 35, sufit: 12, barwa: BURSZTYN };
const SKRZYDLO = { podstawa: POKLAD, wys: 14, r: 238, bok: 18, gora: 24, moc: 34, sufit: 9, barwa: PERLA };
const NAPIS = { podstawa: BURTA, wys: 14, r: 135, bok: 68, gora: 36, moc: 20, sufit: 4, barwa: PERLA };

// Pierwsze dwie pary widać już z daleka, sześć z pośredniej odległości.
function atlas(para) {
  const poklad = (...m) => para(NADBUDOWKA, ...m, 107, 0, 1, -0.67);
  const burta = (...m) => para(BOK, ...m, 0, -0.39, -1);
  const wneka = (...m) => para(KANAL, ...m, 32, -1, 0.19, -0.22);
  poklad(-335, 1117, 47.7, 1112, -47.51);
  poklad(-175, 1051, 46.27, 1050, -45.73);
  wneka(712, 1791, 15.87, 2080, -16.73);
  poklad(-418, 1173, 45.71, 1168, -44.69);
  poklad(-254, 1083, 46.27, 1072, -45.73);
  poklad(-102, 1008, 46.27, 1010, -45.73);
  burta(-355, 1548, 296.31, 1547, -295.78, 17);
  burta(-180, 1532, 296.31, 1531, -295.78, 17);
  burta(410, 2097, 192.55, 2096, -192.01, 20);
  burta(758, 1483, 125.41, 1484, -124.87, 28);
  wneka(902, 2074, 17.27, 2075, -16.73);
  para(RUFA, -546, 1277, 75.27, 1274, -74.73, 57.42, -0.35, 1, -0.4);
}

function aquila(para) {
  // Sześć ostrzy na skrzydło, nad najdłuższymi drugi rząd krótszych pokryw.
  const pioro = (x, o, y, p, v, z, dy, dz) => para(SKRZYDLO, x, o, y, p, v, z, 1, dy, dz);
  pioro(338, 642, 109.42, 643, -104.58, 97.07, 0.04, -0.44);
  pioro(329, 662, 194.42, 663, -189.58, 43.94, 0.12, -0.28);
  para(NAPIS, -342, 776, 211.86, 775, -207.05, 49, -0.2, 0.13, -1);
  para(NAPIS, -265, 988, 184.32, 987, -179.55, 49, -0.16, 0.26, -1);
  pioro(344, 662, 153.42, 663, -148.58, 66.5, 0.07, -0.32);
  pioro(298, 708, 231.42, 707, -226.58, 23.36, 0.13, -0.27);
  pioro(259, 194, 270.42, 195, -265.58, -1.8, 0.13, -0.23);
  pioro(248, 166, 304.42, 167, -299.58, -28.1, 0.17, -0.13);
  pioro(571, 544, 124.42, 545, -119.58, 62, 0.04, -0.14);
  pioro(535, 556, 179.42, 557, -174.58, 40.71, 0.07, -0.13);
  pioro(481, 578, 221.42, 577, -216.58, 22.22, 0.09, -0.12);
  pioro(422, 65, 257.42, 64, -252.58, 5.2, 0.12, -0.1);
}

// Uzupełnienie z tabeli, według numerów płyt. Mnożniki mocy zachowują ciemne przerwy między plamami.
// Atlas: żebra, śródokręcie, rufa, dziób, skraj pokładu. Aquila: mostek, ster, koniec napisu, nasada skrzydła, burta.
const TLO_ATLAS = new Map([[1100, 0.6], [1099, 0.6], [1008, 1], [1023, 1], [758, 1], [1547, 1],
  [592, 1], [591, 1], [1487, 1], [448, 1], [673, 0.65], [1531, 0.65]]);
const TLO_AQUILA = new Map([[1147, 1], [1148, 1], [454, 0.75], [455, 0.75], [747, 0.85], [748, 0.85],
  [110, 0.35], [111, 0.35], [1010, 0.65], [1012, 0.65], [1139, 1], [1137, 1]]);

// Na okrętach Marsa chłodne światło pokładu odcina się od bursztynowych burt.
// Pozostałe miejsca zajmują oprawy uzupełniające w kolejności z narzędzia doboru lamp.
function flota(klucz, dane, para) {
  const mars = MODELE_SZKIELETU[klucz].mars, cywil = klucz === 'jacht-tn' || klucz === 'frachtowiec';
  const profil = { podstawa: POKLAD, wys: dane.wys, r: dane.r, szklo: dane.szklo, bok: 20, gora: 28,
    moc: mars ? 32 : cywil ? 26 : 34, sufit: mars ? 11 : cywil ? 6 : 8, barwa: mars ? LOD : PERLA };
  for (const [x, lewa, yl, zl, prawa, yp, zp, dx, dy, dz, gleb] of dane.pary) {
    profil.gleb = gleb;
    para(profil, x, lewa, yl, prawa, yp, zl, dx, dy, dz, zp);
  }
}

/** Raz na model. Wariant zajmuje tyle samo miejsc listy, co pierwotny zestaw. */
export function lampyKierunkowe(klucz, podpis, bazowe) {
  const ustaw = klucz === 'atlas' && podpis === ATLAS ? atlas : klucz === 'supercapital-tn' && podpis === AQUILA ? aquila : null;
  const dane = PARY_FLOTY[klucz];
  if (!ustaw && (!dane || dane.podpis !== podpis)) return bazowe;
  const lampy = [];
  function para({ podstawa, wys, r, szklo = 1.25, bok, gora, moc, sufit, barwa, gleb = -0.5 }, x, lewa, yl, prawa, yp, z, dx, dy, dz, zp = z) {
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz), ax = dx / dl, az = dz / dl;
    for (const s of [1, -1]) {
      const ay = s * dy / dl, y = s > 0 ? yl : yp, obj = s > 0 ? lewa : prawa;
      // Wspornik prostopadły do osi, nad pokładem albo na zewnątrz pionowej burty.
      const ny = s * podstawa, nz = podstawa === POKLAD ? 1 : 0;
      const k = ny * ay + nz * az, g = Math.sqrt(1 - k * k);
      const gx = -k * ax / g, gy = (ny - k * ay) / g, gz = (nz - k * az) / g;
      lampy.push({ obj, x: x + wys * gx, y: y + wys * gy, z: (s > 0 ? z : zp) + wys * gz, ax, ay, az, gx, gy, gz,
        nx: gx, ny: gy, nz: gz, wys, r, szklo, bok, gora, tb: Math.tan(bok * Math.PI / 180), tg: Math.tan(gora * Math.PI / 180),
        gleb, klasa: podstawa === POKLAD ? 'poklad' : 'burta', moc, sufit, barwa, burta: s, wlasna: false });
    }
  }
  if (dane) {
    flota(klucz, dane, para);
    for (let i = 0; lampy.length < bazowe.length; i++) lampy.push(bazowe[i]);
    return lampy.length === bazowe.length ? lampy : bazowe;
  }
  ustaw(para);
  const tlo = ustaw === atlas ? TLO_ATLAS : TLO_AQUILA;
  for (const l of bazowe) {
    if (ustaw === atlas && l.klasa !== 'poklad') continue; // te same płyty niosą też lampy burtowe
    const skala = tlo.get(l.obj);
    if (skala) lampy.push(skala === 1 ? l : { ...l, moc: l.moc * skala });
  }
  return lampy.length === bazowe.length ? lampy : bazowe;
}
