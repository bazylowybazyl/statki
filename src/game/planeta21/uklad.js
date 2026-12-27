// Wspólne osie dla sterów, kamery i pomiaru gruntu. Metry, prędkości w m/s.
// Nad Doliną Nery pion wypada w +X sceny. Oś obrotu globu jest nachylona
// tak, żeby na tej długości południk wskazywał +Z sceny.
const L = 28.518 * Math.PI / 180, B = 20.4415 * Math.PI / 180;
const cb = Math.cos(B), sb = Math.sin(B);
export const ORBITA = 135000;
export const LOT_LOKALNY = ORBITA + 25000;
export const KRES = 310000;
// Planety Sol z lotem do gruntu: promień [m], przyspieszenie na poziomie
// morza [m/s²] i najwyższy szczyt z zapasem [m]. Resztę opisuje strona gry
// (`src/gra/planeta21/planetyLotu.js`). Ciało bez powietrza ma `powietrze: 0`
// i promień najniższego punktu, bo wysokości nie mogą schodzić pod zero.
// `tarcie` to udział ziemskiego tarcia stóp w dobiegu (z ciężaru), `poziom` to wysokość powierzchni odniesienia
// z pomiaru [m], od której panel liczy wysokość lotu, gdy nie ma poziomu morza.
// Olbrzym gazowy ma `gaz: true`, a R to poziom 1 bara (reguła `olbrzymy`). `szczyt` leży wtedy głęboko pod okrętem.
export const DNO_GAZU = 1e7;
export const CIALA_LOTU = {
  mars: { R: 3389500, g: 3.71, szczyt: 26000 },
  earth: { R: 6371000, g: 9.80665, szczyt: 15000 },
  mercury: { R: 2434000, g: 3.70, szczyt: 10500, powietrze: 0, tarcie: 0.38, poziom: 5400 },
  // Bez morza, ale z powietrzem (`powietrzeCial.js`): R najniższego punktu jak na Lunie, powierzchnia odniesienia 6051,8 km.
  venus: { R: 6048000, g: 8.87, szczyt: 15600, poziom: 3800 },
  luna: { R: 1728400, g: 1.62, szczyt: 20500, powietrze: 0, tarcie: 0.165, poziom: 9000 },
  jupiter: { R: 14157511, g: 24.79, szczyt: -DNO_GAZU, gaz: true },
  saturn: { R: 13320657, g: 10.44, szczyt: -DNO_GAZU, gaz: true },
  uranus: { R: 10097168, g: 8.87, szczyt: -DNO_GAZU, gaz: true },
  neptune: { R: 9997993, g: 11.15, szczyt: -DNO_GAZU, gaz: true }
};
/** Olbrzym bez powierzchni: R leży na 1 barze, pod nim wysokości są ujemne i nie ma na czym wylądować. */
export const bezGruntu = k => !!CIALA_LOTU[k.id]?.gaz;
export const R_MARSA = CIALA_LOTU.mars.R;

// Przyspieszenie na poziomie morza dla lotu, rozbitych płyt i wyporu.
export const grawitacja = k => CIALA_LOTU[k.id]?.g ?? 9.80665;
// Najwyższy grunt. Planeta 21 ma szczyty do 11 km.
export const szczyt = k => CIALA_LOTU[k.id]?.szczyt ?? 12000;
// Mnożnik gęstości powietrza: 0 oznacza próżnię, bez nośności, oporu i grzania.
export const gestoscPowietrza = k => CIALA_LOTU[k.id]?.powietrze ?? 1;
export const tarcieStop = k => CIALA_LOTU[k.id]?.tarcie ?? 1;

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

/** Udział horyzontu planety z samej wysokości: 1 do `LOT_LOKALNY`, 0 od `KRES`. */
export const horyzontZWysokosci = h => Math.max(0, Math.min(1, (KRES - h) / (KRES - LOT_LOKALNY)));

// Najkrótszy obrót pionu układu ku promieniowi planety. `t` to udział horyzontu planety (gracz: `okrety-szkielet/horyzont.js`,
// bo przy odlocie obraca się on w czasie), bez niego liczy się z wysokości. Ujemny udział w próbie ringu
// oznacza obrót ku osi walca. Na zewnętrznej stronie walca zPionu = 0, ale wysokość nadal liczy się nad kulą.
export function bazaLotu(x, y, z, R, m, t = NaN, zPionu = z) {
  const r = Math.sqrt(x*x + y*y + z*z), h = r - R;
  const poziom = Math.sqrt(x*x + y*y), a = poziom ? x/poziom : 1, b = poziom ? y/poziom : 0;
  if (Number.isNaN(t)) t = horyzontZWysokosci(h);
  const cel = t < 0 ? -Math.PI / 2 : Math.atan2(poziom, zPionu);
  // Na spodzie obręczy pion przechodzi przez −Z. Drugi łuk kończy się
  // w tej samej pozie przy t = −2 i +2, więc na szwie nie zmienia się kurs.
  const u = Math.abs(t) - 1;
  const kat = u > 0 ? cel + (Math.sign(t)*Math.PI - cel) * (u*u*(3 - 2*u)) : cel * (t*t*(3 - 2*Math.abs(t)));
  const s = Math.sin(kat), c = Math.cos(kat);
  m[0] = 1 - a*a*(1-c); m[1] = -a*b*(1-c); m[2] = -a*s;
  m[3] = m[1]; m[4] = 1 - b*b*(1-c); m[5] = -b*s;
  m[6] = a*s; m[7] = b*s; m[8] = c;
  return h;
}
