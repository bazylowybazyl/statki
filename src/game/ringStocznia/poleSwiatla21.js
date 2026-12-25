// POLE ŚWIATŁA RINGU 21 (moduł czysty: bez three i DOM). Lampy, neony, okna i szyldy portu, bram i kanału wypieczone w siatkę
// punktów, z której okręt bierze światło z tej strony, z której naprawdę świeci: `scripts/ring21-pole-swiatla.mjs` puszcza
// promienie po trójkątach ringu, tu jest układ siatki, numer bloku dla przęsła i odczyt na procesorze. Karta czyta to samo
// z jednej tekstury 3D (`src/3d/ringStocznia/poleSwiatla21.js`): cztery części punktu stoją obok siebie wzdłuż x, a bloki jeden na drugim,
// bo osobne tekstury zjadałyby kadłubowi cztery z szesnastu próbników.
//
// PUNKT = średnia jasność z całej kuli `c` (rgb), jej kierunek `m` = średnia(jasność · kierunek) osobno dla każdej barwy
// i udział otwartego nieba `v` z kierunkiem `w`. Osie: x wzdłuż ringu (rosnący łuk), y na zewnątrz (bok od osi kanału), z w górę.
//   r = |m| / c (0 — zewsząd tak samo, 1 — z jednej strony), q = (1 + cos kąta do m) / 2, osobno dla każdej barwy
//   natężenie dla normalnej n [jasność, czyli natężenie / π] = c · (a + (1 − a)(k + 1) · q^k),  k = 1 + 2r,  a = (1 − r) / (1 + r)
//   jasność w kierunku d                                    = to samo z k = 1 + 7r², a = (1 − r) / (1 + 2r)
//   Zwykła suma c + 2 · m·n świeciła też z tyłu lampy i ucinała się na zerze: kadłub w bramie wychodził płaski.
//   niebo nad powierzchnią n                                = v + 2 · w·n          (0…1)
//
// BLOK = jedno przęsło (1892 m). Porty, hala C i przęsła między nimi mają własne bloki, bramy wspólny komplet trzech, reszta
// ringu jeden z pięciu zwykłych. Płaszczyzny na granicach przęseł są wspólne, więc na styku bloków nie ma szwu.
import { poleBramy21 } from './bramy21.js';
import { zakladOrbity21 } from './orbita21.js';
import { sektorWPrzerwie21 } from '../tor21/przerwa21.js';

/** Węzły podziału: [metry, numer punktu]. Kanał i wnętrze bram gęściej, przestrzeń nad portem rzadziej. */
const OS_Y = [[-3200, 0], [-1400, 8], [1400, 24], [16400, 82]], OS_Z = [[-2700, 0], [-700, 7], [1700, 23], [5000, 30]];
export const POLE21 = Object.freeze({
  NX: 7, NY: OS_Y[3][1] + 1, NZ: OS_Z[3][1] + 1, OS_Y: Object.freeze(OS_Y), OS_Z: Object.freeze(OS_Z),
  ZAKRES: 4,              // największa średnia jasność punktu, zapis pierwiastkiem w 8 bitach
  // [m] na skraju siatki światło lamp gaśnie, niebo się otwiera. Ku kosmosowi ostatni punkt świeci dalej, przygasając z kwadratem odległości: `kosmos` — po tylu
  // metrach za skrajem zostaje ćwierć, `koniec` — bok, od którego nie ma nic. Okręt przed bramą dostaje tak światło jej czoła.
  GRANICA: Object.freeze({ miasto: 700, kosmos: 2200, koniec: 34000, gora: 900, dol: 500 }),
  MAGIA: 0x4c4f5021, WERSJA: 2, NAGLOWEK: 32
});
// Przęsła z własnym blokiem [od, do): H02 z hutą przy bramie G0001, R01 z tunelem aż po M03, hala C, port P04.
const WLASNE = [[-22, -11], [-5, 19], [21, 31], [34, 44]];
export const ZWYKLE21 = 5, BLOKOW_BRAMY = 3;
const WLASNYCH = WLASNE.reduce((n, [a, b]) => n + b - a, 0);
/** Kolejność bloków: 5 zwykłych (chłodnie A / B / C, wolna i zajęta pochylnia), 3 bramy (Odprawa, Portal, Przelot), potem własne. */
export const BLOKOW21 = ZWYKLE21 + BLOKOW_BRAMY + WLASNYCH;

const zawin = (k, n) => k - n * Math.floor(k / n + .5);
/** Numer bloku przęsła `k` (dowolne okrążenie) albo −1: odkryty tor, kanału tam nie ma. */
export function blokPola21(o, k) {
  const i = zawin(k, o.liczba);
  if (sektorWPrzerwie21(o, i)) return -1;
  let nr = ZWYKLE21 + BLOKOW_BRAMY;
  for (const [a, b] of WLASNE) { if (i >= a && i < b) return nr + i - a; nr += b - a; }
  const g = poleBramy21(o, i);
  if (g > 0) return ZWYKLE21 + 1;
  if (g < 0) return poleBramy21(o, i + 1) > 0 ? ZWYKLE21 : ZWYKLE21 + 2;
  const zaklad = zakladOrbity21(o, i);
  if (zaklad) return 2 + zaklad;
  const j = i - o.liczba * Math.floor(i / o.liczba);
  return (j + Math.floor(j / 4)) % 3;      // ta sama odmiana chłodni co `odmiana21(…, 3, 4)` w `przesla21.js`
}
/** Przęsła, z których powstają bloki (wypiek i testy): lista [blok, przęsło]. */
export function wzorceBlokow21(o) {
  const out = [], jest = new Set(), dodaj = (k) => { const b = blokPola21(o, k); if (b >= 0 && !jest.has(b)) { jest.add(b); out.push([b, k]); } };
  for (const [a, b] of WLASNE) for (let i = a; i < b; i++) dodaj(i);
  // brama G0001 stoi między H02 i R01, gdzie zaczyna się gra; zwykłe przęsła z dala od portów, ze zwykłymi sąsiadami
  for (let i = -11; i < -8; i++) dodaj(i);
  for (let i = 60; i < 150 && out.length < BLOKOW21; i++) if (!poleBramy21(o, i - 1) && !poleBramy21(o, i + 1)) dodaj(i);
  for (let i = 60; i < o.liczba && out.length < BLOKOW21; i++) dodaj(i);
  return out.sort((a, b) => a[0] - b[0]);
}

const naNumer = (W, x) => {
  let n = 0;
  for (let i = 0; i < 3; i++) n += Math.min(1, Math.max(0, (x - W[i][0]) / (W[i + 1][0] - W[i][0]))) * (W[i + 1][1] - W[i][1]);
  return n;
};
const naMetry = (W, n) => { let i = 0; while (i < 2 && n > W[i + 1][1]) i++; return W[i][0] + (n - W[i][1]) / (W[i + 1][1] - W[i][1]) * (W[i + 1][0] - W[i][0]); };
export const numerY = (bok) => naNumer(OS_Y, bok), numerZ = (z) => naNumer(OS_Z, z);
export const metryY = (n) => naMetry(OS_Y, n), metryZ = (n) => naMetry(OS_Z, n);
export const PUNKTOW21 = POLE21.NX * POLE21.NY * POLE21.NZ;
/** Długość danych bez nagłówka: cztery piksele RGBA8 na punkt, w teksturze [4 · NX, NY, NZ · BLOKOW21]. */
export const BAJTOW21 = 4 * 4 * PUNKTOW21 * BLOKOW21;
/** Pierwszy bajt części `t` (0 jasność i niebo, 1…3 kierunki x, y, z) punktu `i` (numer po x, y, z i blokach). */
const bajtCzesci = (i, t) => { const x = i % POLE21.NX; return 4 * (4 * (i - x) + t * POLE21.NX + x); };

/** Zapis punktu: `p` = [c rgb, mx rgb, my rgb, mz rgb, v, wx, wy, wz] → cztery piksele punktu `i`.
 *  Kierunki idą co cztery stopnie zapisu: błąd natężenia do 3%, a plik jest o jedną trzecią mniejszy, bo szum promieni się nie pakuje. */
export function zapiszPunkt21(dane, i, p) {
  const a0 = bajtCzesci(i, 0), b = (x) => Math.round(255 * Math.min(1, Math.max(0, x))), k4 = (x) => Math.min(255, 4 * Math.round(b(x) / 4));
  for (let k = 0; k < 3; k++) dane[a0 + k] = b(Math.sqrt(Math.max(0, p[k]) / POLE21.ZAKRES));
  dane[a0 + 3] = b(p[12]);
  for (let a = 0; a < 3; a++) {
    const o = bajtCzesci(i, a + 1);
    for (let k = 0; k < 3; k++) dane[o + k] = k4(.5 + .5 * (p[k] > 1e-6 ? p[3 + 3 * a + k] / p[k] : 0));
    dane[o + 3] = k4(.5 + 2 * p[13 + a]);
  }
}

/** Sprawdza plik wypieku (rozpakowany) → same dane. */
export function sprawdzPole21(bajty) {
  const n = new Uint32Array(bajty.buffer.slice(bajty.byteOffset, bajty.byteOffset + POLE21.NAGLOWEK));
  if (n[0] !== POLE21.MAGIA || n[1] !== POLE21.WERSJA || n[2] !== POLE21.NX || n[3] !== POLE21.NY || n[4] !== POLE21.NZ || n[5] !== BLOKOW21 ||
    bajty.length !== POLE21.NAGLOWEK + BAJTOW21) throw new Error('Pole światła ringu: niezgodny wypiek');
  return { dane: bajty.subarray(POLE21.NAGLOWEK), modele: [n[6], n[7]] };
}
/** Suma kontrolna modelu (FNV-1a co 61. bajt i długość): nowy model w pliku = nowy wypiek. Test porównuje ją z nagłówkiem. */
export function sumaModelu21(bajty) {
  let h = 0x811c9dc5 ^ bajty.length;
  for (let i = 0; i < bajty.length; i += 61) h = Math.imul(h ^ bajty[i], 0x01000193);
  return h >>> 0;
}

const _s = new Float64Array(16);
/** Ile zostaje ze światła lamp na skraju siatki (1 w środku). */
export function zasiegPola21(bok, z) {
  const G = POLE21.GRANICA, g = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
  const daleko = 1 + Math.max(0, bok - OS_Y[3][0]) / G.kosmos;
  return g((bok - OS_Y[0][0]) / G.miasto) * g((G.koniec - bok) / 8000) / (daleko * daleko) * g((OS_Z[3][0] - z) / G.gora) * g((z - OS_Z[0][0]) / G.dol);
}
/**
 * Lustro karty: punkt na ringu (`przeslo` — łuk / krok z ułamkiem, bok, z) → `out` jak w `zapiszPunkt21` (16 liczb), z lampami
 * gasnącymi na skraju siatki. Zwraca false, gdy ringu tam nie ma.
 */
export function probkaPola21(dane, o, przeslo, bok, z, out) {
  const { NX, NY, NZ, ZAKRES } = POLE21, k = Math.floor(przeslo), blok = blokPola21(o, k), zas = zasiegPola21(bok, z);
  out.fill(0); out[12] = 1;
  if (blok < 0 || !(zas > 0)) return false;
  const x = (przeslo - k) * (NX - 1), y = numerY(bok), h = numerZ(z);
  const x0 = Math.min(NX - 2, Math.floor(x)), y0 = Math.min(NY - 2, Math.floor(y)), z0 = Math.min(NZ - 2, Math.floor(h));
  _s.fill(0);
  for (let q = 0; q < 8; q++) {
    const a = q & 1, b = q >> 1 & 1, c = q >> 2, w = (a ? x - x0 : 1 - x + x0) * (b ? y - y0 : 1 - y + y0) * (c ? h - z0 : 1 - h + z0);
    if (!w) continue;
    const i = ((blok * NZ + z0 + c) * NY + y0 + b) * NX + x0 + a;
    for (let t = 0; t < 4; t++) for (let j = 0, d = bajtCzesci(i, t); j < 4; j++) _s[4 * t + j] += w * dane[d + j] / 255;
  }
  for (let j = 0; j < 3; j++) {
    out[j] = _s[j] * _s[j] * ZAKRES * zas;
    for (let a = 0; a < 3; a++) out[3 + 3 * a + j] = (_s[4 * (a + 1) + j] * 2 - 1) * out[j];
  }
  out[12] = 1 + (_s[3] - 1) * zas;
  for (let a = 0; a < 3; a++) out[13 + a] = (_s[4 * (a + 1) + 3] - .5) * .5 * zas;
  return true;
}
function zJednejStrony(p, nx, ny, nz, rgb, odbicie) {
  for (let i = 0; i < 3; i++) {
    const c = p[i], x = p[3 + i], y = p[6 + i], z = p[9 + i], dl = Math.sqrt(x * x + y * y + z * z + 1e-12), r = Math.min(1, dl / Math.max(c, 1e-6));
    const q = Math.min(1, Math.max(1e-4, (x * nx + y * ny + z * nz) / dl * .5 + .5)), k = 1 + (odbicie ? 7 * r * r : 2 * r), a = (1 - r) / (1 + (odbicie ? 2 : 1) * r);
    rgb[i] = c * (a + (1 - a) * (k + 1) * Math.pow(q, k));
  }
  return rgb;
}
/** Natężenie / π dla normalnej (nx, ny, nz w osiach pola) z próbki `p` → `rgb`. */
export const natezeniePola21 = (p, nx, ny, nz, rgb = [0, 0, 0]) => zJednejStrony(p, nx, ny, nz, rgb, false);
/** Jasność widziana w kierunku (dx, dy, dz) → `rgb`. */
export const jasnoscPola21 = (p, dx, dy, dz, rgb = [0, 0, 0]) => zJednejStrony(p, dx, dy, dz, rgb, true);
export const nieboPola21 = (p, nx, ny, nz) => Math.min(1, Math.max(0, p[12] + 2 * (p[13] * nx + p[14] * ny + p[15] * nz)));
