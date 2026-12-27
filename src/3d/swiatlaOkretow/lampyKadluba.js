// Wariant F2. Ręczne pary na uskokach obu okrętów, mierzone na trójkątach P0 (Promienie).
// Wiersz: X, płyta i Y lewej burty, płyta i Y prawej, Z mocowania, kierunek na lewej burcie.
// Prawa odbija kierunek, ale dostaje własny punkt i własną płytę. Po eksporcie sprawdź mocowania
// w tests/swiatlaOprawy.test.mjs. Zmieniony model do tego czasu korzysta z lamp automatycznych.
const ATLAS = 1698256082, AQUILA = 1638980260;
const BIEL = [1, 0.96, 0.9], BURSZTYN = [1, 0.42, 0.12], PERLA = [1, 0.77, 0.51];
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

/** Raz na model. Wariant zajmuje tyle samo miejsc listy, co pierwotny zestaw. */
export function lampyKierunkowe(klucz, podpis, bazowe) {
  const ustaw = klucz === 'atlas' && podpis === ATLAS ? atlas : klucz === 'supercapital-tn' && podpis === AQUILA ? aquila : null;
  if (!ustaw) return bazowe;
  const lampy = [];
  ustaw(({ podstawa, wys, r, bok, gora, moc, sufit, barwa, gleb = -0.5 }, x, lewa, yl, prawa, yp, z, dx, dy, dz) => {
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz), ax = dx / dl, az = dz / dl;
    for (const s of [1, -1]) {
      const ay = s * dy / dl, y = s > 0 ? yl : yp, obj = s > 0 ? lewa : prawa;
      // Wspornik prostopadły do osi, nad pokładem albo na zewnątrz pionowej burty.
      const ny = s * podstawa, nz = podstawa === POKLAD ? 1 : 0;
      const k = ny * ay + nz * az, g = Math.sqrt(1 - k * k);
      const gx = -k * ax / g, gy = (ny - k * ay) / g, gz = (nz - k * az) / g;
      lampy.push({ obj, x: x + wys * gx, y: y + wys * gy, z: z + wys * gz, ax, ay, az, gx, gy, gz,
        nx: gx, ny: gy, nz: gz, wys, r, szklo: 1.25, bok, gora, tb: Math.tan(bok * Math.PI / 180), tg: Math.tan(gora * Math.PI / 180),
        gleb, klasa: podstawa === POKLAD ? 'poklad' : 'burta', moc, sufit, barwa, burta: s, wlasna: false });
    }
  });
  // Zachowaj światło uzupełniające w pozostałych częściach okrętu.
  for (const l of bazowe) {
    if (lampy.length >= bazowe.length) break;
    if (klucz === 'atlas' ? l.x > 0 || l.klasa === 'mostek' : l.x < 0 && l.klasa !== 'burta') lampy.push(l);
  }
  return lampy.length === bazowe.length ? lampy : bazowe;
}
