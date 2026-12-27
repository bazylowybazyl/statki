// Kadry lądu ringu, wspólne dla gry (`ring-teren.mjs`) i podglądu na procesorze (`scripts/ring-teren/obraz.mjs`).
/** s, d w km; nad — metry nad zerem lądu; kurs od kierunku jazdy ku dolnej krawędzi, kat w górę [°]. */
export const KADRY = {
  gory: { s: 4742, d: 37, nad: 5200, kurs: 62, kat: -5 },
  goryTor: { s: 4690, d: 75, nad: 8800, kurs: 42, kat: -9 },
  gory150: { s: 4600, d: 95, nad: 30000, kurs: 25, kat: -14 },
  rzeka: { s: 4702, d: 58, nad: 2600, kurs: 35, kat: -14 },
  jezioro: { s: 4806, d: 90, nad: 4200, kurs: -18, kat: -12 },
  morze: { s: 4908, d: 82, nad: 9800, kurs: 14, kat: -11 },
  most: { s: 4966, d: 69, nad: 7600, kurs: -24, kat: 2 },
  pola: { s: 4655, d: 88, nad: 5000, kurs: 20, kat: -26 },
  las: { s: 4640, d: 62, nad: 900, kurs: 30, kat: -12 },
  ziemia: { s: 1100, d: 75, nad: 5200, kurs: 10, kat: -12 },
  noc: { s: 12000, d: 70, nad: 5200, kurs: 12, kat: -14 },
  orbita: { s: 4300, d: 260, nad: 420000, kurs: 22, kat: -30 },
  nadLadem: { s: 5312, d: 72.5, nad: 9100, kurs: 5, kat: -30 },
  brzeg: { s: 4926, d: 60, nad: 260, kurs: -35, kat: -8 }
};
