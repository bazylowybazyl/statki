// Ustawienie olbrzyma w świecie (moduł czysty): oś obrotu i faza doby. Olbrzym nie ma gruntu, więc jego mapę wolno obrócić wokół
// osi tak, żeby miejsce startu miało zadaną wysokość Słońca przy każdym ziarnie układu.
//
// UKŁAD MAPY (ten sam co siatka kuli i generator): y ku północnemu biegunowi, punkt mapy to
// (−cos dł · cos sz, sin sz, sin dł · cos sz), długość od 180° W. `bazaMapy` to 9 liczb: kolejne kolumny to osie x, y, z mapy
// w osiach sceny. Czytają ją kula, scena chmur, wiatr i miejsce startu, więc wszystko obraca się razem.
//
// Skąd oś: planeta z pierścieniami obraca się w ich płaszczyźnie (`pierscienie.js`), inne mają wpis w `osiePlanet.js`.
// Bez wpisu (Jowisz) zostaje oś układu lądowania z `uklad.js`.
import { geografia, osieGlobu } from '../planeta21/uklad.js';
import { osPlanety } from '../../data/osiePlanet.js';
import { PIERSCIENIE, maPierscienie } from '../../data/pierscienie.js';
import { bazaDysku } from '../pierscienie/uklad.js';

/** Północny biegun w scenie dla kierunku planeta → Słońce (`sx`, `sy` w scenie) albo null, gdy planeta nie ma wpisanej osi. */
export const osOlbrzyma = (id, sx, sy) => maPierscienie(id) ? bazaDysku(PIERSCIENIE[id], sx, sy).n : osPlanety(id, sx, sy);

/** Mapa → scena bez obrotu doby. */
function bezDoby(n) {
  if (!n) { const o = osieGlobu0; return [-o[6], -o[7], -o[8], o[3], o[4], o[5], o[0], o[1], o[2]]; }
  // Najkrótszy obrót (0, 1, 0) → n, ten sam co `setFromUnitVectors` w `osPierscieni` i `bazaOsi`.
  const [x, y, z] = n, s = 1 / (1 + y);
  return [1 - x * x * s, -x, -x * z * s, x, y, z, -x * z * s, -z, 1 - z * z * s];
}
const osieGlobu0 = new Float64Array(9);
osieGlobu(0, 0, osieGlobu0);

/** Długość [rad], o którą trzeba obrócić mapę, żeby punkt `lon`, `lat` miał Słońce `wys` [rad] nad horyzontem. */
function dobaDoSlonca(B, d, lon, lat, wys, strona) {
  const [x, y, z] = [0, 3, 6].map(i => B[i] * d[0] + B[i + 1] * d[1] + B[i + 2] * d[2]);
  const c = (Math.sin(wys) - Math.sin(lat) * y) / (Math.cos(lat) * Math.sqrt(Math.max(1e-12, 1 - y * y)));
  return Math.atan2(z, -x) - strona * Math.acos(Math.min(1, Math.max(-1, c))) - lon;
}

/**
 * `bazaMapy` ciała `k`, przy której punkt mapy `lon`, `lat` [rad] ma Słońce `wys` [rad] nad horyzontem. `strona` 1: Słońce na
 * wschodzie (rano), −1: na zachodzie. `k`, `SUN` w układzie gry (y w dół).
 */
export function ustawienieOlbrzyma(k, SUN, lon, lat, wys, strona = 1) {
  const dx = SUN.x - k.x, dy = k.y - SUN.y, r = Math.sqrt(dx * dx + dy * dy) || 1, d = [dx / r, dy / r, 0];
  const B = bezDoby(osOlbrzyma(k.id, d[0], d[1])), f = dobaDoSlonca(B, d, lon, lat, wys, strona), c = Math.cos(f), s = Math.sin(f), M = [];
  for (let i = 0; i < 3; i++) { M[i] = B[i] * c - B[6 + i] * s; M[3 + i] = B[3 + i]; M[6 + i] = B[i] * s + B[6 + i] * c; }
  return M;
}

/** Punkt mapy [rad] → kierunek od środka ciała w scenie. */
export function kierunekMapy(k, lon, lat, out = [0, 0, 0]) {
  const M = k.bazaMapy, x = -Math.cos(lon) * Math.cos(lat), y = Math.sin(lat), z = Math.sin(lon) * Math.cos(lat);
  for (let i = 0; i < 3; i++) out[i] = M[i] * x + M[3 + i] * y + M[6 + i] * z;
  return out;
}

/** Punkt mapy [rad] → [długość, szerokość] układu lądowania (`geografia`, `osieGlobu`), w którym liczy fizyka. */
export function mapaNaGeografie(k, lon, lat) {
  const d = kierunekMapy(k, lon, lat), g = {};
  geografia(d[0], d[1], d[2], g);
  return [g.lon, g.lat];
}
