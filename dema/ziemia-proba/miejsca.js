// Miejsca pokazu. Długość wschodnia i szerokość w stopniach, wysokość nad terenem w metrach, kurs i odchylenie od
// pionu w stopniach (0 = prosto w dół). `kadr(b)` liczy miejsce od wielkości gryzu b (promień w R).
import { RAMA_GRYZU, R_ZIEMI } from '../../src/game/planeta21/ziemiaGryz.js';
import { earthBiteRimAngle } from '../../src/3d/earthBiteShape.js';
import { EARTH_BITE } from '../../src/data/earthBite.js';

const DEG = 180 / Math.PI;
/** Punkt w azymucie `phi` [rad od wschodu] w odległości `kat` [rad] od środka gryzu. */
export function odSrodka(phi, kat) {
  const { C, E, N } = RAMA_GRYZU, s = Math.sin(kat), c = Math.cos(kat);
  const v = [0, 1, 2].map(i => c * C[i] + s * (Math.cos(phi) * E[i] + Math.sin(phi) * N[i]));
  return { lon: Math.atan2(-v[2], v[0]) * DEG, lat: Math.asin(v[1]) * DEG };
}
const brzeg = (phi, odsun, reszta) => b => ({ ...odSrodka(phi, earthBiteRimAngle(phi, EARTH_BITE, b) + odsun / R_ZIEMI), ...reszta });
/** Środek gryzu dokładnie na horyzoncie kamery `wys` metrów nad gruntem, w azymucie `phi` od gryzu. */
const obrys = (phi, wys) => () => {
  const kat = Math.acos(R_ZIEMI / (R_ZIEMI + wys)), p = odSrodka(phi, kat), D = Math.PI / 180;
  const dl = (15 - p.lon) * D, a = p.lat * D, b = 10 * D;
  const kurs = Math.atan2(Math.sin(dl) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dl)) * DEG;
  return { ...p, wys, kurs, odchylenie: 90 - kat * DEG - 6 };
};

/** Kamera w punkcie `oko` patrzy na `cel`; oba jako [azymut °, promień, wysokość] w ramie z `terraNova/uklad.js`. */
const wGryzie = (oko, cel) => b => {
  const { C, E, N } = RAMA_GRYZU, k = b / EARTH_BITE.radiusR, kropka = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const punkt = ([phi, rho, y]) => { const c = Math.cos(phi / DEG) * rho * k, s = Math.sin(phi / DEG) * rho * k, h = 1 + (y - EARTH_BITE.radiusR) * k; return [0, 1, 2].map(i => c * E[i] + s * N[i] + h * C[i]); };
  const P = punkt(oko), Q = punkt(cel), r = Math.hypot(...P), d = Q.map((q, i) => q - P[i]), l = Math.hypot(...d);
  const lon = Math.atan2(-P[2], P[0]), lat = Math.asin(P[1] / r);
  const wsch = [-Math.sin(lon), 0, -Math.cos(lon)], pln = [-Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)];
  return { lon: lon * DEG, lat: lat * DEG, wys: (r - 1) * R_ZIEMI, kurs: Math.atan2(kropka(d, wsch), kropka(d, pln)) * DEG, odchylenie: Math.acos(-kropka(d, P) / (r * l)) * DEG };
};

export const MIEJSCA = Object.freeze([
  { id: 'glob', nazwa: 'Cała Ziemia', lon: 4, lat: 12, wys: 0, kurs: 0, odchylenie: 0, godzina: 9.5 },
  { id: 'obrys', nazwa: 'Gryz w obrysie', kadr: obrys(Math.PI, 1300000), godzina: 11 },
  { id: 'otwor', nazwa: 'Nad gryzem', kadr: b => ({ ...odSrodka(3.6, b * 2.1), wys: 4400000 * (b / 0.16) ** 0.6, kurs: 48, odchylenie: 24 * (b / 0.16) ** 0.3 }), godzina: 10 },
  { id: 'brzeg', nazwa: 'Brzeg gryzu', kadr: brzeg(2.75, 90000, { wys: 62000, kurs: 118, odchylenie: 71 }), godzina: 9 },
  { id: 'krawedz', nazwa: 'Na krawędzi', kadr: brzeg(2.75, 9000, { wys: 5200, kurs: 100, odchylenie: 74 }), godzina: 9 },
  { id: 'wnetrze', nazwa: 'W środku', kadr: b => ({ ...odSrodka(2.75, b * 0.55), wys: -250000 * (b / 0.16), kurs: 300, odchylenie: 78 }), godzina: 11 },
  { id: 'elektrownia', nazwa: 'Elektrownia', kadr: wGryzie([200, 0.262, 0.178], [20, 0.01, 0.072]), godzina: 11 },
  { id: 'taras', nazwa: 'Taras miasta', kadr: wGryzie([96, 0.30, 0.262], [124, 0.392, 0.228]), godzina: 12.5 },
  { id: 'odbiornik', nazwa: 'Odbiornik', kadr: wGryzie([215, 0.20, 0.60], [30, 0.0, 0.527]), godzina: 11 },
  { id: 'dno', nazwa: 'Dno Atlantyku', lon: -31.6, lat: 37.6, wys: 2600, kurs: 118, odchylenie: 80, godzina: 10.4 },
  { id: 'ruiny', nazwa: 'Ruiny i przemysł', lon: -74.02, lat: 40.7, wys: 420, kurs: 20, odchylenie: 80, godzina: 9.5 },
  { id: 'morze', nazwa: 'Szczątkowe morze', lon: -83.15, lat: 17.95, wys: 700, kurs: 330, odchylenie: 82, godzina: 11 },
  { id: 'solnisko', nazwa: 'Solnisko', lon: -11.9, lat: 38.1, wys: 420, kurs: 80, odchylenie: 80, godzina: 11 },
  { id: 'himalaje', nazwa: 'Himalaje', lon: 86.85, lat: 27.62, wys: 1500, kurs: 12, odchylenie: 84, godzina: 9.5 },
  { id: 'bahamy', nazwa: 'Dawne Bahamy', lon: -75.6, lat: 24.1, wys: 900, kurs: 15, odchylenie: 80, godzina: 10 }
]);
