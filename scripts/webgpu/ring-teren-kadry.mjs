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
  ziemia: { s: 41215, d: 95, nad: 6500, kurs: 24, kat: -13 },
  noc: { s: 12031, d: 71, nad: 4200, kurs: -14, kat: -17 },
  orbita: { s: 4300, d: 260, nad: 420000, kurs: 22, kat: -30 },
  miasto: { s: 4640.2, d: 85.4, nad: 1500, kurs: 0, kat: -24 },
  miastoNoc: { s: 3385.2, d: 88.2, nad: 1700, kurs: -4, kat: -16 },
  nadLadem: { s: 5312, d: 72.5, nad: 9100, kurs: 5, kat: -30 },
  blask: { s: 5078, d: 80, nad: 2600, kurs: 176, kat: -9 },      // przez morze pod Słońce
  ziemiaJezioro: { s: 36225, d: 34, nad: 5200, kurs: -8, kat: -22 },      // jezioro pod pełną Ziemią
  morzeNisko: { s: 5040, d: 71, nad: 130, kurs: 150, kat: -5 },
  brzeg: { s: 4976.5, d: 103.5, nad: 620, kurs: 24, kat: -9 }
};
