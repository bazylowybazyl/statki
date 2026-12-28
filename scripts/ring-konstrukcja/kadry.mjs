// KAMERY PORÓWNAŃ z renderami projektu (`scripts/blender/ring_tn/kadry.py`): oko i cel w osiach ringu (droga, bok, z) [m]. Wspólne dla podglądu bez karty i zrzutów z gry.
import { rytmKonstrukcji } from '../../src/game/ringSzeroki/konstrukcja.js';
const R = rytmKonstrukcji(6721000), KL = (i) => R.s0 / 1000 + i * R.klamra / 1000, BR = 2060.03;
const norma = (v) => { const d = Math.hypot(...v); return v.map((x) => x / d); };
/** Kamera platformy: 3,7 km za okrętem, 1 km nad osią, lekko w dół. */
const za = (P, gora, cofniete, nad, schyl, eksp) => { const a = schyl * Math.PI / 180, f = [1, 0, 0], oko = P.map((v, i) => v - f[i] * cofniete + gora[i] * nad); return { oko, cel: oko.map((v, i) => v + 10 * (f[i] * Math.cos(a) - gora[i] * Math.sin(a))), pion: gora, eksp }; };
/** W kilometrach, jak w projekcie. */
export const KADRY = {
  c: { oko: [KL(-3) - 43, 15.5, -178], cel: [KL(-3) + 2, -9, -148], pion: [0, .8, .6], eksp: 1.05 },
  d: { oko: [BR - 21, -12, -183], cel: [BR + 1.8, .6, -154], pion: [0, -1, 0], eksp: 1.55 },
  e: za([KL(0) - 75, 16.8, -75], [0, 1, 0], 3.7, 1, 8.7, .78), f: za([KL(-26) - 128, -14.8, -75], [0, -1, 0], 3.7, .72, 3.6, 1.8),
  // zbliżenie na dwie sąsiednie arkady (render sciana-2)
  m: { oko: [KL(0) + 11 * R.krok / 1000 - 2.7, .5, -159.4], cel: [KL(0) + 11 * R.krok / 1000 + 1, -2.75, -150], pion: [0, -1, 0], eksp: 1.55 },
  // źródło tarczy (rendery tarcza-1 i tarcza-2)
  t1: { oko: [KL(1) + 21, -8.2, -163.2], cel: [KL(1) + 10.6, -5.6, -152], pion: [0, -1, 0], eksp: 2 }, t2: { oko: [KL(1) + 7.5, -37.6, -114.6], cel: [KL(1) + 4.75, -36.75, -118.9], pion: [0, -1, 0], eksp: 2.1 },
  // z nowego, niskiego toru głównego: klamra znad lądu
  n: { oko: [KL(-26) - 128, -8.4, -75], cel: [KL(-26) - 118, -9.1, -75], pion: [0, -1, 0], eksp: 1 },
  // otwarty tor między miastami portu: gzyms pleców i klamra nad torem
  o: { oko: [KL(-3) - 60, 26, 14], cel: [KL(-3), 2, -8], pion: [0, 0, 1], eksp: 1 },
  // dodatkowe: klamra z boku od kosmosu, plecy z góry, arkada z bliska, całość z 500 km
  k: { oko: [KL(-1) - 70, 60, -40], cel: [KL(-1), 0, -70], pion: [0, 1, .3], eksp: 1 }, p: { oko: [KL(1) - 60, 42, -120], cel: [KL(1) + 30, 4, -60], pion: [0, 1, .4], eksp: 1 }, w: { oko: [KL(-3) + 38, 6, -166], cel: [KL(-3) + 60, -4, -150], pion: [0, .5, .8], eksp: 1 }, a: { oko: [-130, 190, 300], cel: [365, -62, -50], pion: [0, 1, .42], eksp: 1.1 }, l: { oko: [KL(-3) - 160, -20, -60], cel: [KL(-3), -30, -75], pion: [0, -1, 0], eksp: 1.2 }
};
/** Punkt i kierunek z osi ringu [km] → scena [m]. `o` — orbita portu { r, kat }, `c` — środek Ziemi w scenie. */
export function wOsiachSceny(q, o, c, r = o.ladRingu?.r ?? 6721000) {
  const kat = o.ladRingu?.kat ?? o.kat, a = kat - q.oko[0] * 1000 / r, t = [Math.sin(a), -Math.cos(a), 0], b = [Math.cos(a), Math.sin(a), 0], wek = ([x, y, z]) => [0, 1, 2].map((i) => t[i] * x + b[i] * y + (i === 2 ? z : 0)), P0 = [c.x + r * b[0], c.y + r * b[1], 0], pkt = ([x, y, z]) => wek([(x - q.oko[0]) * 1000, y * 1000, z * 1000]).map((v, i) => v + P0[i]);
  return { oko: pkt(q.oko), cel: pkt(q.cel), pion: norma(wek(q.pion)) };
}
