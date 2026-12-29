// Kadry lądu ringu, wspólne dla gry (`ring-teren.mjs`) i podglądu na procesorze (`scripts/ring-teren/obraz.mjs`).
/** Kadr stoczni wojskowej: oko i cel w osiach projektu (`scripts/blender/stocznia_wojskowa/kadry.py`) [km]. */
const stocznia = (oko, cel, fov = 50) => ({ oko: [41324.7 + oko[0], oko[1], oko[2]], cel: [41324.7 + cel[0], cel[1], cel[2]], pion: [0, 0, 1], fov, klatki: 90 });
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
  brzeg: { s: 4976.5, d: 103.5, nad: 620, kurs: 24, kat: -9 },
  // Stocznia wojskowa: te same kamery co w renderach projektu (.tmp/stocznia-wojskowa), do porównania obok siebie; dalej pokład przystani, droga w wylot alei, zachodni pokład i całość z daleka.
  stoczniaStart: stocznia([-6.420, 6.190, .082], [-5.575, 6.212, -.024]), stoczniaBasen: stocznia([-5.62, 6.19, .20], [-2.9, 6.33, .02]), stoczniaNadBasenem: stocznia([-5.08, 6.32, .66], [-2.5, 6.44, 0], 56),
  stoczniaKosmos: stocznia([-9, 18.4, 3.6], [-.95, 6.9, -1.25], 52), stoczniaBrama: stocznia([3.75, 6.75, 1.22], [7.6, 3.75, -.28], 54), stoczniaDolot: stocznia([4.52, 5.18, .135], [5.9, 3.80, .06]),
  stoczniaPrzystan: stocznia([7.0, 1.3, .30], [8.5, 3.6, -.85]), stoczniaAleja: stocznia([6.55, 3.15, .16], [12.6, -2.9, -.5], 56), stoczniaZachod: stocznia([-14.2, 4.2, 1.3], [-7.5, 7.2, -.6], 54), stoczniaDal: stocznia([-30, 26, 14], [-1, 6.5, -.5], 40), stoczniaPochylnia: stocznia([-6.0, 7.6, -.62], [-4.8, 8.7, -1.08], 56)
};
