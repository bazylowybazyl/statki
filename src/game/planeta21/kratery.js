// Małe kratery, których pomiar wysokości nie rozdziela (średnica od 20 m do 7 km). Każda oktawa to siatka
// sześciennych komórek w tym samym odbitym układzie co szum rzeźby, w komórce najwyżej jeden krater. Miejsce,
// promień, wiek i obecność biorą się z czterech bajtów tekstury szumu, więc ten sam krater widzą fizyka,
// kamera i siatka gruntu. Odpowiednik na karcie: `dema/planeta-seamless/krateryTSL.js` — zmiana tutaj to zmiana tam.
import { N, OSIE, SKALE, smooth } from './pole.js';

// [oktawa, udział komórek z kraterem przy pełnej sile]. Duże są rzadkie, małych przybywa.
export const OKTAWY_KRATEROW = [[1, 0.3], [2, 0.5], [3, 0.72], [4, 0.85], [5, 0.95], [6, 1], [7, 1]];
// Wał z rozrzuconym gruntem kończy się w tylu promieniach. Więcej nie zmieści się w ośmiu sąsiednich komórkach.
export const ZASIEG_KRATERU = 1.75;
// Najdrobniejszy szczegół krateru względem komórki: od tej długości zależy waga oktawy w siatce i w pikselu.
export const SZCZEGOL_KRATERU = 0.42;
export const PROMIEN_KRATERU = [0.17, 0.23];        // promień = a + b · los² (w komórkach)
export const MISA_KRATERU = [0.07, 0.29];           // głębokość misy względem promienia: stary, świeży
export const WAL_KRATERU = [0.012, 0.066];          // wysokość wału względem promienia: stary, świeży
export const GRZBIET_KRATERU = 0.14;                 // zaokrąglenie grzbietu wału (ostry grzbiet siatka tnie w ząbki)
const DNO = 0.4;                                    // zasypane dno starego krateru sięga do tylu promienia
export const ELIPSA_KRATERU = 0.24;                 // spłaszczenie wzdłuż losowego kierunku (tylko z `zatarcie`)

/** Ile kraterów niesie miejsce: 0 w zieleni, na wydmach i przy wodzie, najwięcej na starych, nierównych wyżynach. */
export function silaKraterow(mnoznik, susza, piasek, szorstkosc, brzeg) {
  return mnoznik * smooth(0.34, 0.91, susza) * (1 - piasek) * (0.38 + 0.62 * smooth(0.05, 0.36, szorstkosc))
    * smooth(0.05, 0.2, brzeg);
}

/** Profil krateru (wysokość w promieniach) w odległości `t` promieni od środka, `wiek` 0 — zatarty, 1 — świeży. */
export function profilKrateru(t, wiek) {
  const misa = MISA_KRATERU[0] + MISA_KRATERU[1] * wiek, wal = WAL_KRATERU[0] + WAL_KRATERU[1] * wiek;
  const g = Math.max(0, GRZBIET_KRATERU - Math.abs(t - 1)), grzbiet = 2 / GRZBIET_KRATERU * wal * g * g;
  if (t >= 1) {
    const s = Math.max(0, (ZASIEG_KRATERU - t) / (ZASIEG_KRATERU - 1));
    return wal * s * s * s - grzbiet;
  }
  const t2 = t * t, s = 1 - t2;
  const dno = 1 - smooth(DNO, 1, t);
  return wal * t2 * t2 - misa * (dno + (s * s - dno) * wiek) - grzbiet;
}

/**
 * Kratery jednej oktawy w punkcie `q` (x, y, z na kuli o promieniu R) przy sile `K`: wysokość w komórkach.
 * `zatarcie` > 0 to grunt bez wiatru i wody, bity od miliardów lat: kratery nie są zupełnie okrągłe, a im większa
 * liczba, tym mniej świeżych misek i więcej płytkich zagłębień (wiek = los do potęgi 2 · `zatarcie`).
 * `odmiana` przesuwa adres losów: drugi, niezależny zestaw kraterów tej samej wielkości.
 * `ksztalt` — inny profil tej samej bryły obrotowej (kopuły lawy, `lawa.js`).
 */
export function oktawaKraterow(data, R, i, K, q, zatarcie = 0, odmiana = 0, ksztalt = profilKrateru) {
  const l = SKALE[i], os = OSIE[i], t = 2 * (q.x * os[0] + q.y * os[1] + q.z * os[2]);
  const a = (q.x - t * os[0]) / l, b = (q.y - t * os[1]) / l, c = (q.z - t * os[2]) / l;
  // Pion w odbitym układzie to kierunek samego punktu.
  const ux = a * l / R, uy = b * l / R, uz = c * l / R;
  const ia = Math.floor(a - 0.5), ib = Math.floor(b - 0.5), ic = Math.floor(c - 0.5);
  let z = 0;
  for (let k = 0; k < 8; k++) {
    const ka = ia + (k & 1), kb = ib + (k >> 1 & 1), kc = ic + (k >> 2);
    const h = 4 * ((ka * 13 + odmiana & (N - 1)) + N * ((kb * 19 + odmiana & (N - 1)) + N * (kc * 23 + odmiana & (N - 1))));
    const r0 = data[h], r1 = data[h + 1], r2 = data[h + 2], r3 = data[h + 3];
    const prog = 0.9 * ((r0 * 5 + r1 * 11 + r2 * 17 + r3 * 29 & 255) / 255);
    if (K <= prog) continue;
    const dx = a - ka - 0.3 - 0.4 * r0 / 255, dy = b - kb - 0.3 - 0.4 * r1 / 255, dz = c - kc - 0.3 - 0.4 * r2 / 255;
    const pion = dx * ux + dy * uy + dz * uz;
    if (Math.abs(pion) >= 0.35) continue;
    const r = PROMIEN_KRATERU[0] + PROMIEN_KRATERU[1] * (r3 / 255) ** 2;
    let w2 = Math.max(0, dx * dx + dy * dy + dz * dz - pion * pion);
    if (zatarcie) {
      const vx = r1 / 127.5 - 1, vy = r2 / 127.5 - 1, vz = r0 / 127.5 - 1;
      w2 += ELIPSA_KRATERU * (dx * vx + dy * vy + dz * vz - pion * (ux * vx + uy * vy + uz * vz)) ** 2;
    }
    const w = Math.sqrt(w2) / r;
    if (w >= ZASIEG_KRATERU) continue;
    const los = (r0 * 7 + r1 * 13 + r2 * 3 + r3 * 19 & 255) / 255, wiek = los * los;
    z += smooth(prog, prog + 0.1, K) * (1 - smooth(0.2, 0.35, Math.abs(pion))) * r
      * ksztalt(w, zatarcie > 1 ? wiek ** zatarcie : wiek);
  }
  return z;
}

/**
 * Suma kraterów w punkcie (x, y, z na kuli o promieniu R) [m] → `out.kratery`. Zwraca część drobniejszą niż
 * `skala`, którą kamera wygładza razem z drobną rzeźbą.
 */
export function kratery(data, R, sila, skala, out) {
  let suma = 0, drobne = 0;
  for (let n = 0; n < OKTAWY_KRATEROW.length; n++) {
    const i = OKTAWY_KRATEROW[n][0], l = SKALE[i], z = oktawaKraterow(data, R, i, sila * OKTAWY_KRATEROW[n][1], out);
    suma += z * l;
    if (skala > 0) drobne += z * l * (1 - smooth(skala, 4 * skala, l * SZCZEGOL_KRATERU));
  }
  out.kratery = suma;
  return drobne;
}
