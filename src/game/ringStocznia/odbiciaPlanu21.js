// Światło odbite miasta ringu 21 — rachunek procesora (moduł czysty: bez three i DOM). Kernele i odczyt w materiałach:
// `src/3d/ringStocznia/odbiciaRingu.js`, opis: reguła `ring-terra-nova-21`.
//   piramidaWysokosci — maksima wysokości planu: promień przeskakuje po nich puste kwadraty
//   tabelaTarasu      — dwa kąty wolnego nieba nad zawiniętym tarasem (mapa planu jest rozwinięta i nic o nim nie wie)
//   oknoSlonca        — które kolumny odbicia Słońca policzyć w tej klatce (okno 18,4 km wokół oka)
//   kolumnaSlonca     — Słońce w osiach obwodu dla kolumny o bezwzględnym numerze
//   daneOkaPlanu      — miejsce oka na obwodzie i odległość od miasta
//   tarczaPlanety     — Planeta 21 jako źródło światła: kąt i siła części tarczy, która wystaje nad miejski horyzont
import { PLAN_TN as P, krawedzTarasu21, przekrojMiasta21, zgiecie21 } from './dzielnice21.js';
import { WYSOKOSC_C21 } from './orbita21.js';

// Teksel mapy planu ma 9 m, teksel światła 18 m. Warstwy ścian stoją na wysokościach 5 · (2^l − 1) m, najniższa liczona
// jest metr nad gruntem.
export const G = Object.freeze({
  L: P.L, W: P.W, ZALOM: P.zalom, LUK: P.dlugoscLuku,
  KROK: P.L / 4096, MX: 4096, MY: 2048, POZIOMY: 7,
  T: P.L / 2048, NX: 2048, NY: 1024, WARSTW: 6, NOCY: 5, WYSOKOSCI: Object.freeze([1, 5, 15, 35, 75, 155]),
  OKNO: 1024, KOLUMN: 4, KOLUMN_WYPIEKU: 1, WIERSZY_GRUNTU: 4,
  AZYMUTOW: 8, PROMIENI_NIEBA: 32, PROMIENI_SLONCA: 16, W_GORE: 64, W_GORE_WARSTWY: 16,
  // Promienie leżą na dysku spiralą złotego kąta (ciąg R2 mylił się dwa razy bardziej). Faza ścian dzieli je dokładnie po
  // połowie między niebo a grunt przy 16 i 32 promieniach.
  ZLOTY: .6180339887, FAZA_SCIAN: .8, FAZA_W_GORE: .17,
  LIMIT: 32, SUFIT: 700,             // kroki marszu na promień, wysokość [m], nad którą nic już nie stoi
  COFNIJ: 27, WOLNO: 12, EPS: .03,   // szukanie ściany za tekselem, własny dom przed promieniem [m], waga azymutu bez ściany
  SCIANA: 7.2,                       // odczyt fasady: tyle metrów przed ścianą
  NIEBO_OD: -.55, NIEBO_ILE: 1.2, NOC_MAX: .3,   // zakresy zapisu 8-bitowego
  TARAS_T: 33, TARAS_F: 9
});

// Luminancje trafień: średnie klas zabudowy z planu, para = bryła do 150 m i wyższa. Grunt: (R + .16) · grunt — jaśniejszy
// wzór panoramy (`nawierzchnia21.js`), dobrany do średniej bliskiej zabudowy. Noc: kanał B razy jasność plam ulicy,
// `latarnia` to luminancja barwy klosza, `okna` — średnia jasność świecącej ściany powyżej metra. Wzory elewacji TN2 uśrednione po
// wszystkich domach planu dają .037 z okien i .010 ze stałego blasku pięter; wieże z Blendera świecą mocniej.
export const ALBEDO = Object.freeze({
  sciana: [.180, .238], dach: [.247, .408], WYSOKI: 150, zielen: .071, grunt: .795, gruntOd: .16,
  noc: [.72 * .79 * .564, .119 * .79 * .564], NOC_PROG: .058, latarnia: .66, okna: .05
});

const { PI, acos, atan2, floor, max, min, sqrt } = Math;
const mod = (a, b) => a - floor(a / b) * b;

/** Poziomy maksimów kanału A (kody wysokości) mapy rgba8. Korony parków nie zasłaniają: bez tego trawnik leżałby wewnątrz bryły. */
export function piramidaWysokosci(mapa, X = G.MX, Y = G.MY, poziomow = G.POZIOMY) {
  const kod = new Uint8Array(X * Y);
  for (let i = 0; i < kod.length; i++) {
    const a = mapa[4 * i + 3];
    kod[i] = a < 21 && mapa[4 * i + 1] > 89 ? 0 : a;
  }
  const poziomy = [{ data: kod, width: X, height: Y }];
  while (poziomy.length < poziomow) {
    const z = poziomy[poziomy.length - 1], w = z.width >> 1, h = z.height >> 1, d = z.data, c = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = 4 * w * y + 2 * x, a = d[o], b = d[o + 1], e = d[o + 2 * w], f = d[o + 2 * w + 1];
      const g = a > b ? a : b, k = e > f ? e : f;
      c[y * w + x] = g > k ? g : k;
    }
    poziomy.push({ data: c, width: w, height: h });
  }
  return poziomy;
}

/** Przekrój miasta o zgięciu f jako łamana [y, z]: grunt od kanału, potem ściana, okap i dach (profil `nad` w `nawierzchnia21.js`). */
export function przekrojTarasu(u, f, krok = P.W / 256) {
  // Zespół zerowy schodzi od pełnego zgięcia do zera, więc miejsce o zgięciu f znajduje połowienie.
  let a = 0, b = u.zespol / 2;
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (zgiecie21(u, m) > f) a = m; else b = m; }
  const k = krawedzTarasu21(u, a, {}), q = {}, p = [], t = [];
  for (let x = 0; x < P.W + krok / 2; x += krok) { przekrojMiasta21(q, f, x); p.push([q.y, q.z]); t.push(x); }
  const h = k.h, okap = k.okap, y = q.y, z = q.z;
  p.push([y, z + 188 * h], [y + .15 * okap, z + 372 * h], [y + .93 * okap, z + 372 * h], [y + 4 + okap, z + 440 * h],
    [y + 4 + okap, z + 803 * h], [y - 190 + .95 * okap, z + 844 * h]);
  while (t.length < p.length) t.push(P.W + 1);
  return { p, t };
}

/** Pary kątów (od +t ku normalnej gruntu, radiany), między którymi grunt w (t, f) widzi niebo. Wiersze f = j / 8, kolumny
 *  t = (i + .5) / 33 · W, czyli środki teksli. Miasto bez zgięcia dostaje pełne pół nieba. */
export function tabelaTarasu(u) {
  const { TARAS_T: nt, TARAS_F: nf } = G, tab = new Float32Array(2 * nt * nf), q = {};
  for (let j = 0; j < nf; j++) {
    const f = j / (nf - 1), prz = f > 0 ? przekrojTarasu(u, f) : null;
    for (let i = 0; i < nt; i++) {
      let a = 0, b = PI;
      if (prz) {
        const t = (i + .5) / nt * P.W;
        przekrojMiasta21(q, f, t);
        // Przekrój jest linią ciągłą, która wychodzi z punktu wzdłuż gruntu: każda strona zasłania jeden łuk od poziomu w górę.
        for (let n = 0; n < prz.p.length; n++) {
          const dy = prz.p[n][0] - q.y, dz = prz.p[n][1] - q.z;
          if (dy * dy + dz * dz < 400) continue;
          const kat = atan2(max(0, dy * q.s + dz * q.c), dz * q.s - dy * q.c);
          if (prz.t[n] > t) a = max(a, kat); else b = min(b, kat);
        }
      }
      tab[2 * (nt * j + i)] = min(a, b);
      tab[2 * (nt * j + i) + 1] = b;
    }
  }
  return tab;
}

/**
 * PLANETA NAD MIASTEM. Ring leży w płaszczyźnie równika planety, a normalna płaskiego miasta jest osią ringu (+z sceny), więc
 * środek tarczy stoi na horyzoncie w stronę +t i widać jej górną połowę, do 70° nad ulicą. Zgięcie tarasu odwraca normalną
 * od planety: na pionowej ścianie planeta jest za plecami, a przed tarasem jego ściana zasłania dolną część tarczy.
 *   alfa — promień kątowy tarczy, sila i kat — długość i kąt (od +t ku normalnej) wektora światła połowy tarczy nad
 *   horyzontem [ułamek jasności tarczy], polcien — cosinus fazy, przy którym widoczna czapa jest już cała w nocy.
 * Tarcza odcięta pod kątem d nad swoim środkiem: siła maleje do zera przy d = alfa prawie liniowo, a kąt dochodzi do alfa.
 */
export function tarczaPlanety(o) {
  const wys = o.wysokosc ?? WYSOKOSC_C21, s = (o.r - wys) / (o.r + (P.brzeg + P.brzeg - P.W) / 2), c = sqrt(1 - s * s), alfa = acos(c);
  const wPrzod = s * s / 2, wGore = (alfa - s * c) / PI;   // całka cosinusa po połowie stożka: ku środkowi tarczy i w górę
  return { alfa, sila: sqrt(wPrzod * wPrzod + wGore * wGore), kat: atan2(wGore, wPrzod), polcien: .36 * c };
}

/** Miejsce oka: x, y, z względem środka ringu [m, osie sceny] → s — łuk 0…obwód, odl — odległość od przekroju miasta. */
export function daneOkaPlanu(x, y, z, o, out) {
  const R = sqrt(x * x + y * y), bok = R - o.r;
  out.s = mod((o.kat - atan2(y, x)) * o.r, o.obwod);
  const dy = max(0, bok - P.brzeg, P.pancerz - bok), dz = max(0, P.poziom - z, z - SZCZYT);
  out.odl = sqrt(dy * dy + dz * dz);
  return out;
}
const SZCZYT = 9600;   // dach najwyższego tarasu z zabudową [m nad osią ringu]

/** Kolumna o numerze `cAbs` (liczonym po całym obwodzie, bez zawinięcia) → out: [kolumna planu, kolumna okna, zgięcie tarasu,
 *  zmiana zgięcia na metr, L·es, L·er, L·z, 0], es — kierunek +s, er — od środka ringu. L — kierunek do Słońca w osiach sceny. */
export function kolumnaSlonca(o, u, cAbs, L, out) {
  const s = (cAbs + .5) * G.T * u.skala, th = o.kat - s / o.r, c = Math.cos(th), d = Math.sin(th);
  out[0] = mod(cAbs, G.NX); out[1] = mod(cAbs, G.OKNO); out[2] = zgiecie21(u, s);
  out[3] = (zgiecie21(u, s + 9) - zgiecie21(u, s - 9)) / 18;
  out[4] = L.x * d - L.y * c; out[5] = L.x * c + L.y * d; out[6] = L.z; out[7] = 0;
  return out;
}
/**
 * Słońce w osiach planu (wzdłuż s, wzdłuż t, w górę) w tekselu kolumny `k` (`kolumnaSlonca`) — lustro początku kernela.
 * Tam, gdzie zgięcie się zmienia, ściana tarasu odchyla się także wzdłuż s (do 36°), tak jak osie `ramaMiasta21`: `g` to
 * przesunięcie gruntu wzdłuż normalnej na metr obwodu.
 */
export function sloncePlanu(k, t, out) {
  const m = max(0, t - P.zalom), d = min(m, P.dlugoscLuku), fi = d / P.dlugoscLuku * k[2] * PI / 2, c = Math.cos(fi), n = Math.sin(fi);
  const x = fi > 2e-3 ? Math.sin(fi / 2) / (fi / 2) : 1, g = (.5 * (d * x) ** 2 + (m - d) * P.dlugoscLuku) * (PI / 2 / P.dlugoscLuku) * k[3];
  const w = 1 / sqrt(1 + g * g), h = k[6] * c + k[5] * n;
  out[0] = (k[4] + g * h) * w; out[1] = k[6] * n - k[5] * c; out[2] = (h - g * k[4]) * w;
  return out;
}

const SKOK_SLONCA = Math.cos(.3 * PI / 180), CZAS_MOCY = .4;
const ZAPAS = 100, SKRAJ = 50, POSCIG = 64;   // kolumny: 1,8 km, 900 m i 1,2 km
const TEMPO = 240;   // najwięcej kolumn na sekundę
/**
 * Harmonogram okna. Kolumna policzona dla swojego miejsca na obwodzie jest ważna na stałe, więc praca to tylko kolumny
 * wchodzące do zakresu [A, B) wokół oka. Idą w całości: rozkaz kosztuje kartę i procesor prawie tyle samo przy jednej
 * i przy sześciu warstwach (pomiar w grze 2026-12-22), więc dzielenie kolumny na klatki tylko dokładało rozkazów. Tempo
 * rośnie z brakiem: od 60 kolumn na sekundę do 240 (4,3 km/s, także po skoku kamery). W szybszym locie okno i tak zostałoby
 * za okiem, więc nie liczy nic i gaśnie.
 *
 * `krok` zwraca liczbę kolumn do policzenia w tej klatce, ich numery stoją w `lista`. `moc` (0…1) wprowadza okno po
 * zebraniu 1,8 km z obu stron i gasi je, gdy lot wyprzedza rachunek. Oko tuż poza zakresem niczego nie zeruje: okno
 * zaczęte w locie ma kilka kolumn i przy 60 klatkach zostawałoby za okiem w każdej klatce.
 */
export function oknoSlonca(u) {
  const { OKNO, KOLUMN, T, NX } = G, obwod = u.powtorzenia * NX, pol = OKNO / 2;
  let pusty = true, lx = 0, ly = 0, lz = 0, zapas = 0, zaleglosc = 0, sPoprz = NaN;
  const w = {
    A: 0, B: 0, e: 0, moc: 0, resety: 0, lista: new Float64Array(KOLUMN),
    /** s — łuk oka [m], dt [s], L — kierunek do Słońca w osiach sceny (jednostkowy). */
    krok(s, dt, L) {
      const ds = (s - sPoprz) / (T * u.skala), droga = Math.abs(ds - obwod * Math.round(ds / obwod));
      // Lot za szybki dla rachunku: ponad `TEMPO` od razu, a przy małej liczbie klatek, gdy narasta zaległość — klatka liczy
      // najwyżej `KOLUMN`, przy 30 klatkach to połowa tempa. Jedna długa klatka okna nie gasi. Dłuższa droga to skok kamery.
      const lot = droga < POSCIG;
      zaleglosc = lot ? min(4 * KOLUMN, max(0, zaleglosc + droga - 1.1 * min(KOLUMN, TEMPO * dt))) : 0;
      const zaSzybko = lot && (droga > 1.1 * TEMPO * dt || zaleglosc > 3 * KOLUMN);
      let e = floor(s / (T * u.skala)), n = 0;
      sPoprz = s;
      if (!pusty) e += obwod * Math.round((w.e - e) / obwod);   // numer nieprzerwany przez szew ringu
      w.e = e;
      if (pusty || e < w.A - POSCIG || e >= w.B + POSCIG || L.x * lx + L.y * ly + L.z * lz < SKOK_SLONCA) {
        w.A = w.B = e; w.moc = 0; w.resety++; zapas = 0; pusty = false;
      }
      lx = L.x; ly = L.y; lz = L.z;
      zapas = min(KOLUMN, zapas + dt * min(TEMPO, 60 + 10 * max(0, pol - min(e - w.A, w.B - e))));
      const ile = zaSzybko ? 0 : floor(zapas + 1e-6);
      for (; n < ile; n++) {   // po krótszej stronie; teksele nowej kolumny należały do przeciwnego brzegu, więc ten odpada
        const l = e - w.A, p = w.B - e, wPrawo = l >= pol || (p <= l && p < pol);
        if (l >= pol && p >= pol) break;
        if (w.B - w.A >= OKNO) { if (wPrawo) w.A++; else w.B--; }
        w.lista[n] = wPrawo ? w.B++ : --w.A;
      }
      zapas = n < ile ? 0 : max(0, zapas - n);
      const bok = min(e - w.A, w.B - e);
      if (bok >= ZAPAS && !zaSzybko) w.moc = min(1, w.moc + dt / CZAS_MOCY);
      else if (bok < SKRAJ || zaSzybko) w.moc = max(0, w.moc - dt / CZAS_MOCY);
      return n;
    }
  };
  return w;
}
