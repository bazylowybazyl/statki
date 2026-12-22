// Próba „Mars na silniku Planety 21” (dema/mars-proba.html): dane wysokości MOLA → siatka wejścia sceny planety.
//
//   node scripts/planety/mars-siatka21.mjs [--szer 2048] [--out .tmp/planety/mars-21]
//
// Wejście: `.tmp/planety-dane/mola/megt90n000fb.img` (NASA PDS, MOLA MEGDR 32 px/°, domena publiczna — skąd pobrać:
// `docs/PLANETY-GENERATOR.md` § Dane): 11520 × 5760 Int16 big-endian, metry względem areoidy, wiersz 0 = 90° N,
// kolumna 0 = 0° E.
// Wyjście (poza gitem): `siatka-<szer>.bin` = Int16 LE średnia wysokość komórki [m] (szer × szer/2), po niej Uint8
// szorstkość = min(255, 4 · √(odchylenie wysokości w komórce [m])); `meta.json`. Układ jak siatka spływu generatora
// planet: wiersz 0 = biegun S, kolumna 0 = 180° W (u = 0 map planet gry), więc ta sama długość i szerokość trafia
// w ten sam punkt kuli co dzisiejsze mapy Marsa.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const arg = (nazwa, domyslna) => {
  const i = process.argv.indexOf(`--${nazwa}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : domyslna;
};
const W = Number(arg('szer', 2048)), H = W / 2;
const out = resolve(arg('out', '.tmp/planety/mars-21'));
const zrodlo = resolve(arg('mola', '.tmp/planety-dane/mola/megt90n000fb.img'));
const SW = 11520, SH = 5760;

const surowe = readFileSync(zrodlo);
if (surowe.length !== SW * SH * 2) throw new Error(`Nieoczekiwany rozmiar pliku MOLA: ${surowe.length} B (${zrodlo})`);

const n = W * H;
const suma = new Float64Array(n), kwadraty = new Float64Array(n), ile = new Uint32Array(n);
const kx = W / SW, ky = H / SH;
for (let sy = 0; sy < SH; sy++) {
  const y = H - 1 - Math.min(H - 1, Math.floor(sy * ky));      // wiersz 0 wyjścia = biegun S
  for (let sx = 0; sx < SW; sx++) {
    const x = Math.floor(((sx + SW / 2) % SW) * kx);              // kolumna 0 wyjścia = 180° W
    const z = surowe.readInt16BE(2 * (sy * SW + sx));
    const i = y * W + x;
    suma[i] += z; kwadraty[i] += z * z; ile[i]++;
  }
}
const wynik = Buffer.alloc(3 * n);
let min = Infinity, max = -Infinity;
for (let i = 0; i < n; i++) {
  const srednia = suma[i] / ile[i];
  const odchylenie = Math.sqrt(Math.max(0, kwadraty[i] / ile[i] - srednia * srednia));
  wynik.writeInt16LE(Math.round(srednia), 2 * i);
  wynik[2 * n + i] = Math.min(255, Math.round(4 * Math.sqrt(odchylenie)));
  if (srednia < min) min = srednia;
  if (srednia > max) max = srednia;
}
mkdirSync(out, { recursive: true });
writeFileSync(join(out, `siatka-${W}.bin`), wynik);
writeFileSync(join(out, 'meta.json'), JSON.stringify({
  zrodlo: 'MOLA MEGDR 32 px/° (megt90n000fb.img)', szer: W, wys: H, plik: `siatka-${W}.bin`,
  uklad: 'wiersz 0 = biegun S, kolumna 0 = 180° W', wysokosc: 'Int16 LE [m] względem areoidy',
  szorstkosc: 'Uint8 = min(255, 4·√(odchylenie wysokości w komórce [m]))', minM: Math.round(min), maxM: Math.round(max)
}, null, 2));
console.log(`siatka ${W} × ${H} → ${join(out, `siatka-${W}.bin`)} (wysokość ${Math.round(min)}…${Math.round(max)} m)`);
