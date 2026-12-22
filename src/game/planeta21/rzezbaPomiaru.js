// Drobna warstwa pomiaru wysokości, 4 razy gęstsza niż pole planety (Mars: 8192 × 4096, oczko 2,6 km).
// W pliku są współczynniki sześciennej krzywej sklejanej, a nie wysokości w węzłach. Suma 4 × 4 sąsiadów
// daje dzięki temu powierzchnię o ciągłym nachyleniu i krzywiźnie. Ten sam wzór liczy wierzchołek gruntu
// na GPU (`dema/planeta-seamless/rzezbaTSL.js`), więc zmiana tutaj oznacza zmianę tam.
import { sharedTypedArray } from '../sharedTyped.js';

export const RAZY = 4;
// Przesunięcie, z którym wysokości co 8 m mieszczą się dokładnie w half float (tekstura na GPU).
export const BIAS = 6000;
// Głębiej niż tyle pod poziomem morza warstwa nie sięga. Dno oceanu jest w polu planety.
export const DNO_POMIARU = 120;
// Lustro jeziora opada o tyle na skraju jego komórek, więc sąsiednia sucha niecka zostaje sucha.
export const SPADEK_JEZIOR = 200;
// `jezioro` = 1 oznacza grunt o tyle wyżej niż lustro, −1 taką samą głębokość.
export const BRZEG_JEZIOR = 700;

const W = 2048, H = 1024;

// Młodsze bajty kodu od pozycji `od`, za nimi starsze (po w × h). Kod to druga różnica wysokości / 8 m:
// w poprzek wierszy i wzdłuż wiersza.
export function odkodujRzezbe(bufor, od, w, h) {
  const n = w * h, lo = new Uint8Array(bufor, od, n), hi = new Uint8Array(bufor, od + n, n);
  const wys = sharedTypedArray(Int16Array, n), kolumny = new Int32Array(w);
  for (let y = 0, i = 0; y < h; y++) {
    let suma = 0;
    for (let x = 0; x < w; x++, i++) {
      const kod = lo[i] | hi[i] << 8;
      kolumny[x] += kod & 1 ? -((kod + 1) >> 1) : kod >> 1;
      suma += kolumny[x];
      wys[i] = 8 * suma;
    }
  }
  return { wys, w, h };
}

// Plik po rozpakowaniu: lustra jezior (Uint16, W × H, 0 = brak), potem kod wysokości (RAZY·W × RAZY·H).
export function rozpakujRzezbe(bufor) {
  const w = RAZY * W, h = RAZY * H;
  if (bufor.byteLength !== 2 * W * H + 2 * w * h) throw new Error('Niepełne dane drobnej rzeźby');
  return { rzezba: odkodujRzezbe(bufor, 2 * W * H, w, h), lustra: new Uint16Array(bufor.slice(0, 2 * W * H)) };
}

// x, y w komórkach pola planety, środek komórki w liczbie całkowitej (jak w `probka`).
export function wysokoscRzezby({ wys, w, h }, x, y) {
  const X = RAZY * x + (RAZY - 1) / 2, Y = RAZY * y + (RAZY - 1) / 2;
  const i = Math.floor(X), j = Math.floor(Y), t = X - i, u = Y - j, s = 1 - t, v = 1 - u;
  const a = s * s * s / 6, d = t * t * t / 6, b = (3 * t * t * t - 6 * t * t + 4) / 6, c = 1 - a - b - d;
  const A = v * v * v / 6, D = u * u * u / 6, B = (3 * u * u * u - 6 * u * u + 4) / 6, C = 1 - A - B - D;
  const m = w - 1, i0 = (i - 1) & m, i1 = i & m, i2 = (i + 1) & m, i3 = (i + 2) & m;
  let suma = 0;
  for (let k = -1; k < 3; k++) {
    const r = Math.min(h - 1, Math.max(0, j + k)) * w;
    suma += (k < 0 ? A : k === 0 ? B : k === 1 ? C : D)
      * (a * wys[r + i0] + b * wys[r + i1] + c * wys[r + i2] + d * wys[r + i3]);
  }
  return suma;
}
