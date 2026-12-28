// Sąsiedztwo modułów do wypieku i kontroli: kawałek ringu z prawdziwymi miejscami brył, w kilometrach, bez krzywizny (na 60 km to 70 m).
import { modulyPrzesla } from '../../src/game/ringSzeroki/konstrukcjaUklad.js';

/** Numer żebra, przy którym stoi wzór danego otoczenia. */
const WZORY = { zwykle: 26, klamra: 40, kolej: 3, wrota: 0, brama: 10, otwarte: -45 };      // wokół „zwykłego” stoją wszystkie cztery odmiany arkad
/** Egzemplarze modułów konstrukcji (bez wież z zestawu gry) wokół żebra wzorcowego, `ile` przęseł w obie strony. */
export function sasiedztwo(krok, rodzaj, ile = 2) {
  const w = []; for (let i = -ile; i <= ile; i++) for (const m of modulyPrzesla(WZORY[rodzaj] + i, krok * 1000)) if (!m.modul.startsWith('tn:')) w.push({ id: m.modul, x: i * krok + m.x / 1000, b: m.b / 1000, z: m.z / 1000, sz: m.sz, lustro: m.lustro, q: m.q, kreci: m.obrot !== 0 });
  return w;
}
/** Miejsce modułu → funkcja punktu i kierunku (km). */
export function przeksztalcenie(e, kat = 0) {
  const [a, b, c, w] = e.q, ck = Math.cos(kat), sk = Math.sin(kat), ob = (x, y, z) => { const X = x * ck - y * sk, Y = x * sk + y * ck, tx = 2 * (b * z - c * Y), ty = 2 * (c * X - a * z), tz = 2 * (a * Y - b * X); return [X + w * tx + b * tz - c * ty, Y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
  return { p: (x, y, z) => { const v = ob(x * e.lustro, y, z * e.sz); return [v[0] + e.x, v[1] + e.b, v[2] + e.z]; }, n: (x, y, z) => { const v = ob(x * e.lustro, y, z / e.sz), d = Math.hypot(...v) || 1; return v.map((q) => q / d); }, odwrocone: e.lustro < 0 };
}
