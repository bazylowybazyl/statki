// Faza doby olbrzyma (moduł czysty). Kula nie ma gruntu, więc jej mapę wolno obrócić względem Słońca: miejsce startu ma mieć
// zadaną wysokość Słońca przy każdym ziarnie układu. Obrót to różnica długości: geograficzna (fizyka, `geografia`) − z mapy.
import { geografia } from '../planeta21/uklad.js';

/**
 * Obrót mapy [rad], przy którym punkt mapy `lon`, `lat` [rad] ma Słońce `wys` [rad] nad horyzontem. `strona` 1: Słońce na wschodzie
 * (rano), −1: na zachodzie. `k`, `SUN` w układzie gry (y w dół).
 */
export function obrotDoSlonca(k, SUN, lon, lat, wys, strona = 1) {
  const s = {};
  geografia(SUN.x - k.x, k.y - SUN.y, 0, s);
  const c = (Math.sin(wys) - Math.sin(lat) * Math.sin(s.lat)) / (Math.cos(lat) * Math.cos(s.lat));
  return s.lon - strona * Math.acos(Math.min(1, Math.max(-1, c))) - lon;
}
