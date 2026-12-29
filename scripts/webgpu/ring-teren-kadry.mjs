// Kadry lądu ringu, wspólne dla gry (`ring-teren.mjs`) i podglądu na procesorze (`scripts/ring-teren/obraz.mjs`).
/** s, d w km; nad — metry nad zerem lądu; kurs od kierunku jazdy ku dolnej krawędzi, kat w górę [°]. */
export const KADRY = {
  gory: { s: 4742, d: 37, nad: 5200, kurs: 62, kat: -5 },
  goryTor: { s: 4690, d: 75, nad: 8800, kurs: 42, kat: -9 },
  gory150: { s: 4600, d: 95, nad: 30000, kurs: 25, kat: -14 },
  rzeka: { s: 4757, d: 22, nad: 1500, kurs: -25, kat: -10 },
  jezioro: { s: 4806, d: 90, nad: 4200, kurs: -18, kat: -12 },
  morze: { s: 4908, d: 82, nad: 9800, kurs: 14, kat: -11 },
  most: { s: 4966, d: 69, nad: 7600, kurs: -24, kat: 2 },
  pola: { s: 4655, d: 88, nad: 5000, kurs: 20, kat: -26 },
  las: { s: 4643.4, d: 85.6, nad: 1000, kurs: 4, kat: -14 },
  // Miasto wojskowe (środek km 41329, d = 75): plac i centrum z góry, aleja, plac, doki, strona towaru, strona ludzi.
  // Te same kamery co w obrazach, które przyjął użytkownik (`scripts/blender/miasto_wojskowe/render.py`): do porównania jeden obok drugiego.
  obrazAleja: { s: 41331.15, d: 98.6, nad: 640, kurs: 94.48, kat: .87, fov: 48 },
  obrazPlac: { s: 41327.5, d: 72.45, nad: 1050, kurs: -62.06, kat: 2.64, fov: 64 },
  obrazDoki: { s: 41313.7, d: -6.3, nad: 3900, kurs: -73.54, kat: -7.93, fov: 52 },
  obrazPrzeladunek: { s: 41298.7, d: -5.3, nad: 2500, kurs: -67.67, kat: -7.06, fov: 50 },
  miastoGranica: { s: 41344, d: 34, nad: 1100, kurs: -62, kat: -2, fov: 50 },      // nisko nad domami: przejście w klocki malowane na dachach
  obrazLot: { s: 41241, d: 71.2, nad: 12500, kurs: -2.02, kat: -6.93, fov: 54 },
  miastoGora: { s: 41329, d: 75, nad: 75000, kurs: 0, kat: -89 },
  miastoWysoko: { s: 41329, d: 34, nad: 42000, kurs: -90, kat: -50 },
  miastoAleja: { s: 41326.9, d: 47, nad: 1000, kurs: -90, kat: -1 },
  miastoPlac: { s: 41327.6, d: 66.5, nad: 1500, kurs: -80, kat: 6 },
  miastoDoki: { s: 41301, d: 8.6, nad: 2000, kurs: -24, kat: -10 },
  miastoStartDoki: { s: 41309, d: 15.7, nad: 2100, kurs: 0, kat: -14 },
  miastoOkret: { s: 41312.2, d: 7.4, nad: 900, kurs: -40, kat: -12 },
  miastoSciana: { s: 41327.2, d: 52, nad: 520, kurs: -140, kat: 2 },
  // Próbna dzielnica z city buildera (`src/gra/dzielnicaProbna/`): ulice leżą 209 m nad zerem lądu, x 1,54…4,63 km od osi alei, d 84,5…87,65 km.
  dzAleja: { s: 41329.35, d: 81.9, nad: 560, kurs: -58, kat: -5, fov: 50 },
  dzPrzelot: { s: 41329.2, d: 84.6, nad: 640, kurs: -28, kat: -12, fov: 50 },
  dzPlac: { s: 41329.1, d: 77.6, nad: 1250, kurs: -74, kat: -4, fov: 50 },
  dzNadUlica: { s: 41330.55, d: 86.906, nad: 509, kurs: 4, kat: -20, fov: 50 },
  dzNadDomami: { s: 41333.9, d: 85.6, nad: 509, kurs: -140, kat: -18, fov: 50 },
  dzUlica: { s: 41331.15, d: 86.906, nad: 239, kurs: 3, kat: -1, fov: 60 },
  dzOsiedle: { s: 41332.95, d: 86.542, nad: 239, kurs: 178, kat: -2, fov: 60 },
  dzChodnik: { s: 41332.42, d: 86.2, nad: 221, kurs: 88, kat: 2, fov: 60 },
  dzBiura: { s: 41330.62, d: 86.62, nad: 299, kurs: -34, kat: 6, fov: 60 },
  // To samo miejsce nad aleją z trzech wysokości nad ulicą: czy dzielnica czyta się jako miasto, czy jako drobnica.
  dzH300: { s: 41329.2, d: 86.906, nad: 509, kurs: 0, kat: -3, fov: 50 },
  dzH1000: { s: 41329.2, d: 86.906, nad: 1209, kurs: 0, kat: -16, fov: 50 },
  dzH3000: { s: 41329.2, d: 86.906, nad: 3209, kurs: 0, kat: -42, fov: 50 },
  // Ta sama kamera przesunięta o 30 cm w bok: różnica obu zdjęć to mruganie drobnych okien, a nie ruch.
  dzMruga: { s: 41329.2, d: 86.906, nad: 1209, kurs: 0, kat: -16, fov: 50 },
  dzMrugaB: { s: 41329.2, d: 86.9063, nad: 1209, kurs: 0, kat: -16, fov: 50 },
  dzMrugaN: { s: 41330.4, d: 86.906, nad: 509, kurs: 0, kat: -8, fov: 50 },
  dzMrugaNB: { s: 41330.4, d: 86.9063, nad: 509, kurs: 0, kat: -8, fov: 50 },
  // Kwartał na tarasach (x −3500…−1480, z −64930…−62350, tarasy 140, 280, 420, 560 i dach 630 m nad ulicą, która leży na 202 m).
  trAleja: { s: 41329.3, d: 85.3, nad: 640, kurs: -157, kat: -5, fov: 50 },
  trOba: { s: 41329, d: 83.6, nad: 1900, kurs: -90, kat: -22, fov: 60 },
  trH300: { s: 41329.2, d: 86.5, nad: 509, kurs: 180, kat: -3, fov: 50 },
  trH1000: { s: 41329.2, d: 86.5, nad: 1209, kurs: 180, kat: -14, fov: 50 },
  trH3000: { s: 41329.2, d: 86.5, nad: 3209, kurs: 180, kat: -42, fov: 50 },
  trTaras: { s: 41327.45, d: 86.9, nad: 620, kurs: -115, kat: -18, fov: 55, near: 4 },
  trUlica: { s: 41327.279, d: 86.0, nad: 496, kurs: -91, kat: -2, fov: 60, near: 4 },
  trKrawedz: { s: 41327.331, d: 86.1, nad: 489, kurs: -72, kat: -3, fov: 60, near: 4 },
  trPion: { s: 41327.55, d: 86.54, nad: 385, kurs: 176, kat: 1, fov: 55, near: 4 },
  trDach: { s: 41326.485, d: 85.93, nad: 856, kurs: -90, kat: 3, fov: 60, near: 4 },
  trZachod: { s: 41325.2, d: 86.35, nad: 330, kurs: 8, kat: 4, fov: 55, near: 4 },
  dzWysoko: { s: 41330.2, d: 84.2, nad: 3200, kurs: -42, kat: -48, fov: 50 },
  dzDaleko: { s: 41329, d: 79, nad: 9000, kurs: -60, kat: -42, fov: 50 },
  miastoTowar: { s: 41286, d: 116, nad: 3200, kurs: 24, kat: -14 },
  miastoLudzie: { s: 41372, d: 92, nad: 2600, kurs: 152, kat: -12 },
  ziemia: { s: 41215, d: 95, nad: 6500, kurs: 24, kat: -13 },
  noc: { s: 12031, d: 71, nad: 4200, kurs: -14, kat: -17 },
  orbita: { s: 4300, d: 260, nad: 420000, kurs: 22, kat: -30 },
  miasto: { s: 4640.2, d: 85.4, nad: 1500, kurs: 0, kat: -24 },
  miastoNoc: { s: 3385.2, d: 88.2, nad: 1700, kurs: -4, kat: -16 },
  nadLadem: { s: 5312, d: 72.5, nad: 9100, kurs: 5, kat: -30 },
  blask: { s: 5078, d: 80, nad: 2600, kurs: 176, kat: -9 },      // przez morze pod Słońce
  ziemiaJezioro: { s: 36225, d: 34, nad: 5200, kurs: -8, kat: -22 },      // jezioro pod pełną Ziemią
  morzeNisko: { s: 5040, d: 71, nad: 130, kurs: 150, kat: -5 },
  // Tor główny po swoim profilu: niska estakada, most, portal w górach z obu stron, wnętrze tunelu, rondo i jeziora obok niego.
  estakada: { s: 4300, d: 69.5, nad: 1500, kurs: -28, kat: -3 },
  mostMorze: { s: 4957, d: 69, nad: 1500, kurs: -26, kat: 3 },
  mostZiemia: { s: 31400, d: 68, nad: 2100, kurs: -24, kat: -3 },
  portal: { s: 38402, d: 72.4, nad: 2300, kurs: -13, kat: 2 },
  portalZGory: { s: 38393, d: 66, nad: 5200, kurs: -26, kat: -9 },
  rondo: { s: 1950, d: 84, nad: 9500, kurs: 14, kat: -12 },
  krainy: { s: 37300, d: 75, nad: 70000, kurs: 0, kat: -16 },
  krawedz: { s: 4448, d: 15, nad: 2600, kurs: 38, kat: -4 },      // taras przy dolnej ścianie
  klamra: { s: 4250, d: 96, nad: 16000, kurs: 20, kat: 9 },
  brzeg: { s: 4976.5, d: 103.5, nad: 620, kurs: 24, kat: -9 }
};
