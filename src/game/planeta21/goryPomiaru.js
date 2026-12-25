// Góry z pomiaru co 2 km: poprawka do siatki 4,9 km (`rzezbaPomiaru.js`) w rzadkich kaflach, tylko tam, gdzie rzeźba ją ma.
// Plik i układ kafli: `scripts/planety/ziemia-gory.py`. Ten sam wzór liczy karta (`src/3d/planetaReguly/teren.js`), więc zmiana tutaj oznacza zmianę tam.
export const GORY = { w: 20480, h: 10240, kafel: 40, bok: 44, tw: 512, th: 256 };

/** `bufor` — rozpakowany `earth_gory.bin`. Zwraca indeks kafli (RGBA8, tw × th) i atlas (jeden bajt na komórkę, `aw` × `ah`). */
export function rozpakujGory(bufor) {
  const [ile, wRzedzie, bok] = new Uint32Array(bufor, 0, 4), n = 4 * GORY.tw * GORY.th;
  if (bok !== GORY.bok || bufor.byteLength !== 16 + n + ile * bok * bok) throw new Error('Niepełne dane gór');
  const indeks = new Uint8Array(bufor.slice(16, 16 + n)), kafle = new Uint8Array(bufor, 16 + n), aw = wRzedzie * bok, ah = Math.ceil(ile / wRzedzie) * bok, atlas = new Uint8Array(aw * ah).fill(128);
  for (let k = 0; k < ile; k++) {
    const x = (k % wRzedzie) * bok, y = Math.floor(k / wRzedzie) * bok;
    for (let j = 0; j < bok; j++) atlas.set(kafle.subarray((k * bok + j) * bok, (k * bok + j + 1) * bok), (y + j) * aw + x);
  }
  return { indeks, atlas, aw, ah, wRzedzie, ile };
}

/** Poprawka wysokości [m] w punkcie siatki pola planety: `u`, `v` 0…1 od 180° W i bieguna południowego. */
export function wysokoscGor({ indeks, atlas, aw, wRzedzie }, u, v) {
  const { w, h, kafel, bok, tw, th } = GORY, X = u * w - 0.5, Y = v * h - 0.5, i = Math.floor(X), j = Math.floor(Y), tx = Math.floor(i / kafel), ty = Math.floor(j / kafel);
  if (ty < 0 || ty >= th) return 0;
  const k = 4 * (ty * tw + ((tx % tw) + tw) % tw), nr = indeks[k] + 256 * indeks[k + 1] - 1;
  if (nr < 0) return 0;
  const t = X - i, s = 1 - t, p = Y - j, r = 1 - p, W = [s * s * s / 6, 0, 0, t * t * t / 6], Z = [r * r * r / 6, 0, 0, p * p * p / 6];
  W[1] = (3 * t * t * t - 6 * t * t + 4) / 6; W[2] = 1 - W[0] - W[1] - W[3]; Z[1] = (3 * p * p * p - 6 * p * p + 4) / 6; Z[2] = 1 - Z[0] - Z[1] - Z[3];
  const x0 = (nr % wRzedzie) * bok + i - tx * kafel, y0 = Math.floor(nr / wRzedzie) * bok + j - ty * kafel;
  let suma = 0;
  for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) suma += Z[b] * W[a] * (atlas[(y0 + b) * aw + x0 + a] - 128);
  return suma * indeks[k + 2] * 0.5;
}
