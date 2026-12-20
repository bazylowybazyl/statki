// Wspólne osie dla sterów, kamery i pomiaru gruntu. Metry, prędkości w m/s.
// Nad Doliną Nery pion wypada w +X sceny. Oś obrotu globu jest nachylona
// tak, żeby na tej długości południk wskazywał +Z sceny.
const L = 28.518 * Math.PI / 180, B = 20.4415 * Math.PI / 180;
const cb = Math.cos(B), sb = Math.sin(B);
export const ORBITA = 135000;
export const LOT_LOKALNY = ORBITA + 25000;
export const KRES = 310000;

export function geografia(x, y, z, out) {
  const d = Math.sqrt(x*x + y*y + z*z);
  out.lon = L + Math.atan2(y, cb*x - sb*z);
  out.lat = Math.asin(Math.max(-1, Math.min(1, (sb*x + cb*z) / (d || 1))));
  return d;
}

// Kolumny macierzy z lokalnych współrzędnych generatora na osie sceny.
export function osieGlobu(lon, lat, m) {
  const l = lon - L, c = Math.cos(l), s = Math.sin(l), a = Math.cos(lat), b = Math.sin(lat);
  m[0] = -cb*s; m[1] = c; m[2] = sb*s;
  m[3] = sb*a - cb*c*b; m[4] = -s*b; m[5] = cb*a + sb*c*b;
  m[6] = cb*c*a + sb*b; m[7] = s*a; m[8] = cb*b - sb*c*a;
}

// Najkrótszy obrót pionu układu ku promieniowi planety. W strefie
// przejściowej wracamy do sterowania w płaszczyźnie przestrzeni.
export function bazaLotu(x, y, z, R, m) {
  const r = Math.sqrt(x*x + y*y + z*z), h = r - R;
  const poziom = Math.sqrt(x*x + y*y), a = poziom ? x/poziom : 1, b = poziom ? y/poziom : 0;
  const t = Math.max(0, Math.min(1, (KRES - h) / (KRES - LOT_LOKALNY)));
  const kat = Math.atan2(poziom, z) * (t*t*(3 - 2*t)), s = Math.sin(kat), c = Math.cos(kat);
  m[0] = 1 - a*a*(1-c); m[1] = -a*b*(1-c); m[2] = -a*s;
  m[3] = m[1]; m[4] = 1 - b*b*(1-c); m[5] = -b*s;
  m[6] = a*s; m[7] = b*s; m[8] = c;
  return h;
}
