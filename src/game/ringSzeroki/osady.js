// Kwartały małych miast. Pole ma około 10 × 10 km. Całkowita liczba pól po obwodzie
// pozwala adresować oba końce łuku z dokładnie tym samym przesunięciem jak w materiale.
import { POLA, SIEC } from './siatka.js';

const KOLUMNY = 4096, RZAD = 10000, ZASIEG = 25000;
const PROMIEN = 3, OKNO = 2 * PROMIEN + 1, MAKS = OKNO * OKNO * 24;
const BRYLA = [
  0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7,
  0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5,
  2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7
];

export function osadyLadu(lad) {
  const O = lad.obwod, W = lad.szerokosc, skalaDali = Math.min(W - lad.poczatek, O / SIEC.baza);
  const dane = {}, indeks = new Uint32Array(MAKS * BRYLA.length);
  for (const [pole, n] of Object.entries(POLA)) dane[pole] = new Float32Array(MAKS * 8 * n);
  for (let i = 0; i < MAKS; i++) for (let j = 0; j < BRYLA.length; j++) indeks[i * BRYLA.length + j] = 8 * i + BRYLA[j];
  const { position, lokalna, adresLadu, gleba } = dane;
  const q = { h: 0, woda: 0, las: 0 }, xyz = { x: 0, y: 0, z: 0 };
  let ziarno = 0, ile = 0, kolumna = -1, rzad = -1;
  function los() {
    ziarno ^= ziarno << 13;
    ziarno ^= ziarno >>> 17;
    ziarno ^= ziarno << 5;
    return (ziarno >>> 0) / 4294967296;
  }
  function zapisz(k, p, s, d, h, moc) {
    lad.punkt(p, d, h, xyz);
    for (let i = 0; i < 3; i++) {
      const t = i === 0 ? xyz.x : i === 1 ? xyz.y : xyz.z;
      const grubo = Math.round(t / SIEC.krok) * SIEC.krok;
      position[k * 3 + i] = grubo;
      lokalna[k * 3 + i] = t - grubo;
    }
    const b = k * 4;
    adresLadu[b] = s / O;
    adresLadu[b + 1] = (d - p.od) / (W - p.od);
    adresLadu[b + 3] = 3;
    gleba[b] = d;
    gleba[b + 1] = h;
    gleba[b + 2] = q.woda;
    gleba[b + 3] = moc;
  }

  function kwartal(s, d, cos, sin, wieza) {
    const a = wieza ? 65 : 28 + 24 * los(), b = wieza ? 90 : 43 + 34 * los();
    const wys = wieza ? 138 + 88 * los() : 38 + 60 * los(), moc = .24 + .76 * los();
    const h = lad.probka(lad.przekroj(s), d, q).h;
    if (q.woda >= -305) return;
    for (let i = 0; i < 4; i++) {
      // Styczna do łuku × kierunek w głąb wskazuje dach tylko po wewnętrznej stronie obręczy.
      const x = i === 1 || i === 2 ? a : -a, y = (i < 2) === (lad.kierunek < 0) ? -b : b;
      const luk = s + x * cos - y * sin, glab = d + x * sin + y * cos;
      const p = lad.przekroj(luk);
      if (glab <= p.zero || glab >= W) return;
      lad.probka(p, glab, q);
      // Tekstury w materiale przesuwają brzeg wody najwyżej o (470 + 112 + 19) / 2 m.
      if (q.woda >= -305 || q.las >= .80 || Math.abs(q.h - h) > 22) return;
      // Fundament pod gruntem, dach poziomy. Przekroje dzielą pamięć, więc zapisujemy oba końce od razu.
      zapisz(ile * 8 + i, p, luk, glab, q.h - 24, moc);
      zapisz(ile * 8 + i + 4, p, luk, glab, h + wys, moc);
    }
    ile++;
  }

  function osada(i, j) {
    const s = (i + .5 + .27 * Math.sin(i * 2.375 + j * 4.125)) * O / KOLUMNY;
    const d = (j + .5 + .27 * Math.sin(i * 4.0625 - j * 2.4375)) * RZAD;
    const p = lad.przekroj(s);
    if (d < p.zero + 2000 || d > W - 2000) return;
    lad.probka(p, d, q);
    if (q.woda >= -180 || q.las >= .70 || q.h - lad.z >= 450) return;
    // Położenie pola i wysokość z generatora świata ustalają plan niezależnie od kierunku lotu.
    ziarno = (Math.imul(i * 32 + j, 0x9e3779b1) ^ ((q.h - lad.z) * 1000 | 0)) || 1;
    const kat = 2 * Math.PI * los(), cos = Math.cos(kat), sin = Math.sin(kat);
    const nx = 3 + (los() * 4 | 0), ny = 3 + (los() * 2 | 0), start = ile;
    for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) {
      const rog = (x === 0 || x === nx - 1) && (y === 0 || y === ny - 1);
      if (los() < (rog ? .36 : .06)) continue;
      const a = (x - (nx - 1) / 2) * 160 + 14 * (los() - .5);
      const b = (y - (ny - 1) / 2) * 212 + 18 * (los() - .5);
      kwartal(s + a * cos - b * sin, d + a * sin + b * cos, cos, sin, x === (nx >> 1) && y === (ny >> 1) && los() < .67);
    }
    if (ile - start < 6) ile = start;
  }

  function ustaw(u, v, dal) {
    if (dal * skalaDali > ZASIEG) {
      if (kolumna === -2) return -1;
      kolumna = -2;
      return 0;
    }
    // Rozwinięcie V biegnie od lokalnej krawędzi (zmiennej nad portami), pole osad od stałego zera.
    const od = lad.przekroj(u * O).od;
    const i = Math.floor((u - Math.floor(u)) * KOLUMNY), j = Math.floor((od + v * (W - od)) / RZAD);
    if (kolumna === i && rzad === j) return -1;
    kolumna = i;
    rzad = j;
    ile = 0;
    for (let x = i - PROMIEN; x <= i + PROMIEN; x++) {
      const ix = x & (KOLUMNY - 1);
      for (let y = Math.max(0, j - PROMIEN); y <= j + PROMIEN && y * RZAD < W; y++) osada(ix, y);
    }
    return ile * BRYLA.length;
  }
  return { dane, indeks, ustaw };
}
