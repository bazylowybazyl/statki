// Gryz Ziemi w prawdziwej skali [m]. Kształt jak w `src/game/earthBiteShape.js` (kula β ze środkiem na powierzchni,
// płaty i łuki zębów), promień bazowy do wyboru, do tego rzeźba skały wspólna dla brzegu i ścian.
// Czysty moduł: kamera, fizyka i testy liczą tu to samo co `dema/ziemia-proba/gryzTSL.js` na GPU.
//
// Układ generatora planety (ten sam co `probka`): kierunek (długość wschodnia, szerokość) =
// (cos b · cos l, sin b, −cos b · sin l). Rama gryzu: C środek otworu, E wschód, N północ.
import { EARTH_BITE } from '../../data/earthBite.js';
import { earthBiteFrame, earthBiteRadius, earthBiteRimMax } from '../earthBiteShape.js';
import { OSIE, clamp, probka, smooth, stok } from './pole.js';

export const R_ZIEMI = 6371000;
export const RAMA_GRYZU = earthBiteFrame(EARTH_BITE);

/** Trzy wielkości do wyboru (promień bazowy w R). Dzisiejsza mała Ziemia ma 0,46. */
export const ROZMIARY_GRYZU = Object.freeze([
  Object.freeze({ id: 'maly', nazwa: 'Mały', b: 0.10 }),
  Object.freeze({ id: 'sredni', nazwa: 'Średni', b: 0.16 }),
  Object.freeze({ id: 'duzy', nazwa: 'Duży', b: 0.22 })
]);

/** Wymiary dla opisu [km]: głębokość, średnica otworu, pionowa ściana pod brzegiem, wcięcie w obrysie. */
export function wymiaryGryzu(b, R = R_ZIEMI) {
  const km = R / 1000;
  return { glebokosc: b * km, otwor: 2 * b * km, sciana: b * b * km, wciecie: b * b * km / 2 };
}

// Rzeźba ściany: przypory i żleby. Faza rośnie wolniej wzdłuż osi C, więc formy są 2,4× dłuższe w pionie.
export const SKALE_SCIANY = [71000, 31000, 13700, 6000, 2640, 1160, 510, 224, 98, 43, 19, 8.3];
export const AMPLITUDY_SCIANY = [9800, 5200, 2500, 1130, 480, 205, 88, 37, 15.5, 6.4, 2.7, 1.1];
export const SPLASZCZENIE = 0.58;       // część składowej wzdłuż C zdjęta z fazy
export const GRANIE_SCIANY = 5;         // tyle największych skal ma ostre przypory
export const OSTRZE = 0.05;
/** Grań przypory z szumu n; średnio ~0. */
export const przypora = n => 0.34 - Math.sqrt(n * n + OSTRZE * OSTRZE) * 1.9;

/** Wysunięcie skały ze ściany do wnętrza [m] w punkcie P = położenie względem C · R [m]. */
export function wysuniecie(noise, x, y, z, odstep = 0) {
  const C = RAMA_GRYZU.C, w = (x * C[0] + y * C[1] + z * C[2]) * SPLASZCZENIE;
  x -= w * C[0]; y -= w * C[1]; z -= w * C[2];
  let suma = 0;
  for (let i = 0; i < SKALE_SCIANY.length; i++) {
    const l = SKALE_SCIANY[i], waga = odstep ? smooth(3 * odstep, 6 * odstep, l) : 1;
    if (!waga) break;
    const os = OSIE[i], t = 2 * (x * os[0] + y * os[1] + z * os[2]);
    const n = stok(noise, (x - t * os[0]) / l, (y - t * os[1]) / l, (z - t * os[2]) / l);
    suma += waga * AMPLITUDY_SCIANY[i] * (i < GRANIE_SCIANY ? przypora(n) : n);
  }
  return suma;
}

/** Największa odległość brzegu od środka [m] (cięciwa) z zapasem na rzeźbę. */
export const zasiegGryzu = (b, R = R_ZIEMI) => earthBiteRimMax(EARTH_BITE, b) * R + 14000;

/**
 * Położenie względem gryzu dla punktu P [m] od środka planety: r — odległość od C·R, beta — promień ściany w tym
 * kierunku razem z rzeźbą. r < beta ⇒ punkt w dziurze.
 */
export function wGryzie(noise, b, x, y, z, out, R = R_ZIEMI, odstep = 0) {
  const { C, E, N } = RAMA_GRYZU;
  const vx = x - C[0] * R, vy = y - C[1] * R, vz = z - C[2] * R;
  const r = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
  const phi = Math.atan2(vx * N[0] + vy * N[1] + vz * N[2], vx * E[0] + vy * E[1] + vz * E[2]);
  const psi = Math.acos(clamp(-(vx * C[0] + vy * C[1] + vz * C[2]) / r, -1, 1));
  out.r = r; out.phi = phi; out.psi = psi;
  const baza = earthBiteRadius(phi, psi, EARTH_BITE, b) * R;
  out.beta = Math.abs(r - baza) > 40000 ? baza : baza - wysuniecie(noise, vx, vy, vz, odstep);
  return out;
}

const _g = {};
/**
 * `probka` z dziurą. Nad otworem `out.gryz` = 1, a `teren`, `h` i `gladka` to promień ściany lub dna pod kamerą
 * liczony od poziomu szczątkowych mórz (setki kilometrów poniżej zera).
 */
export function probkaZiemi(p, lon, lat, out = {}, skala = 0) {
  probka(p, lon, lat, out, skala);
  out.gryz = 0;
  out.odBrzegu = Infinity;
  if (!p.gryz) return out;
  const { C } = RAMA_GRYZU, R = p.R, b = p.gryz, zasieg = zasiegGryzu(b, R);
  const dx = out.x - C[0] * R, dy = out.y - C[1] * R, dz = out.z - C[2] * R;
  const s = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (s > zasieg) { out.odBrzegu = s - zasieg; return out; }
  const g = wGryzie(p.noise, b, out.x, out.y, out.z, _g, R);
  out.odBrzegu = g.r - g.beta;
  if (out.odBrzegu >= 0) return out;
  // Dolne przecięcie promienia od środka Ziemi ze ścianą: start z gładkiej kuli, dalej sieczne po r − β
  // (sama podstawiana β przy rzeźbie dna stoi w miejscu kilkaset metrów od skały).
  const ux = out.x / R, uy = out.y / R, uz = out.z / R;
  const mu = ux * C[0] + uy * C[1] + uz * C[2], sin2 = 1 - mu * mu;
  let beta = b * R, d = 0;
  const luz = x => { wGryzie(p.noise, b, ux * x, uy * x, uz * x, _g, R); return _g.r - _g.beta; };
  for (let i = 0; i < 3; i++) {
    d = mu * R - Math.sqrt(Math.max(0, beta * beta - sin2 * R * R));
    beta = wGryzie(p.noise, b, ux * d, uy * d, uz * d, _g, R).beta;
  }
  // Nawias: niżej skała (f > 0), wyżej pustka (f < 0).
  let lo = d - 6000, hi = d + 6000, fl = luz(lo), fh = luz(hi);
  // Pod stromą ścianą promień biegnie prawie wzdłuż skały i rzeźba przesuwa przecięcie o dziesiątki kilometrów.
  for (let krok = 12000; fl <= 0 && krok < 4e5; krok *= 2) { hi = lo; fh = fl; lo -= krok; fl = luz(lo); }
  for (let krok = 12000; fh >= 0 && hi < R && krok < 4e5; krok *= 2) { lo = hi; fl = fh; hi = Math.min(R, hi + krok); fh = luz(hi); }
  for (let i = 0; i < 24 && hi - lo > 0.5 && fl > 0 && fh < 0; i++) {
    const s2 = i % 3 === 2 ? (lo + hi) / 2 : lo + (hi - lo) * fl / (fl - fh), f = luz(s2);
    if (f > 0) { lo = s2; fl = f; } else { hi = s2; fh = f; }
    d = Math.abs(f) < 1 ? s2 : hi;
    if (Math.abs(f) < 1) break;
  }
  out.gryz = 1;
  out.teren = out.h = out.gladka = d - R;
  return out;
}
