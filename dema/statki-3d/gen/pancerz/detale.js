// Generator statków 3D — pancerz: DETALE płyty (czysty moduł: bez three, bez DOM, działa w Node).
//
// Rzeźba średnia i drobiazg: listwa-uchwyt, klapa, blok, wywietrznik, uchwyty, zamek krawędzi, osprzęt kieszeni,
// śruby, para lampek. Każdy budowniczy zwraca listę { b, m, lico?, emisja? } — bryły w UKŁADZIE LOKALNYM detalu:
//   x — wzdłuż detalu (długość `du`), y — w poprzek (`dv`), z — od powierzchni płyty w górę (0 = powierzchnia).
// Bryły zaczynają się tuż pod powierzchnią (−ZANURZENIE), żeby na styku nie było szczeliny; spodów nie mają
// (`bezSpodu`) — leżą na płycie. Wstawienie w płytę (także na połać) robi `plyta.js` przez `transformuj`.
//
// Skala: wymiary w j. dla L = 612; budowniczy dostaje mnożnik `s` (spec.L / 612).

import { LICO } from '../kontrakt.js';
import { prostokat, prostokatSciety, foremny } from '../geom/wielokat.js';
import { pryzma, skrzynia, walec } from '../geom/bryla.js';
import { KR, ramaObrysu } from './pola.js';

const ZANURZENIE = 0.25;

/** Bryła bez ścian spodu (detal leży na płycie — spodu nie widać, a cień rzucają ściany tylne). */
export function bezSpodu(b) {
  return { ...b, sciany: b.sciany.filter((s) => s.rola !== 'dol' && s.rola !== 'fazaDol'), wypukla: false };
}

function el(b, m, extra) {
  return { b: bezSpodu(b), m, ...(extra || {}) };
}

/** Śruba: niski graniastosłup sześciokątny. */
function sruba(x, y, z, r, h) {
  return pryzma(foremny(6, r, x, y, 15), z - 0.05, z + h, { fazaGora: Math.min(0.12, h * 0.4) });
}

/**
 * Listwa-uchwyt: długa niska belka ze ściętymi końcami na płaskiej podkładce (wzór: belka na górnej płycie skrzydła).
 * @param {number} du  długość
 * @param {number} dv  szerokość
 * @param {number} s   skala
 */
export function detalListwa(du, dv, s) {
  const h = 1.7 * s, c = dv * 0.36;
  return [
    el(pryzma(prostokatSciety(-du / 2, -dv / 2, du / 2, dv / 2, 0.6 * s), -ZANURZENIE, 0.4 * s, { fazaGora: 0.18 * s }), 'pancerz', { ton: -0.3 }),
    el(pryzma(prostokatSciety(-du / 2 + 1.0 * s, -dv / 2 + 0.9 * s, du / 2 - 1.0 * s, dv / 2 - 0.9 * s, { mp: c, pp: c, mm: 0.4 * s, pm: 0.4 * s }), 0.2 * s, h,
      { fazaGora: { szer: 0.6 * s, wys: 0.6 * s } }), 'pancerz', { ton: 0.25 }),
  ];
}

/**
 * Klapa serwisowa: niska rama, podniesione wieko z fazą, dwa zawiasy na jednym boku, wpuszczony uchwyt przy drugim,
 * śruby w narożach ramy (wzór: prostokątne klapy z ramą na zębie dziobu).
 */
export function detalKlapa(du, dv, s) {
  const lista = [];
  const hR = 0.6 * s, hW = 1.15 * s;
  lista.push(el(pryzma(prostokatSciety(-du / 2, -dv / 2, du / 2, dv / 2, 1.2 * s), -ZANURZENIE, hR, { fazaGora: 0.25 * s }), 'pancerz', { ton: -0.25 }));
  const m = 1.6 * s;
  lista.push(el(pryzma(prostokatSciety(-du / 2 + m, -dv / 2 + m, du / 2 - m, dv / 2 - m, 0.6 * s), hR - 0.1, hW, { fazaGora: 0.3 * s }), 'pancerz', { ton: 0.3 }));
  // zawiasy (bok +y): niskie nakładki na styku ramy i wieka
  for (const x of [-du * 0.27, du * 0.27]) {
    lista.push(el(skrzynia(x - 1.3 * s, dv / 2 - m - 0.9 * s, hR - 0.1, x + 1.3 * s, dv / 2 - m + 0.8 * s, hW + 0.3 * s, { fazaGora: 0.15 * s }), 'pancerz', { ton: -0.5 }));
  }
  // uchwyt (bok −y): ciemna szczelina we wieku z poprzeczką
  const yu = -dv / 2 + m + 1.5 * s;
  lista.push(el(skrzynia(-2.0 * s, yu - 0.55 * s, hW - 0.1, 2.0 * s, yu + 0.55 * s, hW + 0.04 * s, { lica: { gora: LICO.DNO } }), 'pancerzCiemny'));
  lista.push(el(skrzynia(-1.6 * s, yu - 0.16 * s, hW - 0.1, 1.6 * s, yu + 0.16 * s, hW + 0.32 * s), 'pancerz', { ton: 0.1 }));
  const sx = du / 2 - 0.8 * s, sy = dv / 2 - 0.8 * s;
  for (const [x, y] of [[-sx, -sy], [sx, -sy], [sx, sy], [-sx, sy]]) lista.push(el(sruba(x, y, hR, 0.36 * s, 0.24 * s), 'pancerzCiemny'));
  return lista;
}

/**
 * Blok osprzętu: skrzynia ze ściętymi narożami na stopie, płytka na wierzchu i — z `przystawka` — niższa skrzynka
 * przy boku +x (zajmuje dodatkowe ~4 j.). Wszystko w barwie pancerza: kształt robi światło, nie kolor.
 */
export function detalBlok(du, dv, h, s, przystawka = true) {
  const lista = [];
  lista.push(el(pryzma(prostokatSciety(-du / 2 - 0.7 * s, -dv / 2 - 0.7 * s, du / 2 + 0.7 * s, dv / 2 + 0.7 * s, 1.0 * s), -ZANURZENIE, 0.45 * s, { fazaGora: 0.18 * s }), 'pancerz', { ton: -0.3 }));
  lista.push(el(pryzma(prostokatSciety(-du / 2, -dv / 2, du / 2, dv / 2, 1.0 * s), 0.3 * s, h, { fazaGora: 0.5 * s }), 'pancerz', { ton: 0.15 }));
  lista.push(el(pryzma(prostokat(-du / 2 + 1.3 * s, -dv / 2 + 1.2 * s, du / 2 - 2.4 * s, dv / 2 - 1.2 * s), h - 0.1, h + 0.3 * s, { fazaGora: 0.12 * s }), 'pancerz', { ton: -0.45 }));
  if (!przystawka) return lista;
  const x0 = du / 2 + 0.5 * s;
  lista.push(el(pryzma(prostokatSciety(x0, -dv * 0.32, x0 + 3.2 * s, dv * 0.32, { pm: 0.8 * s, pp: 0.8 * s }), -ZANURZENIE, h * 0.55, { fazaGora: 0.3 * s }), 'pancerz', { ton: -0.1 }));
  lista.push(el(skrzynia(x0 + 0.9 * s, -dv * 0.14, h * 0.55 - 0.1, x0 + 2.3 * s, dv * 0.14, h * 0.55 + 0.25 * s), 'pancerzCiemny'));
  return lista;
}

/**
 * Wywietrznik: rama, ciemne dno i rząd lameli (wzór: rząd szczelin przy krawędzi skrzydła, nad lampkami).
 * Lamele biegną w poprzek (wzdłuż y), rozstaw wzdłuż x.
 */
export function detalWywietrznik(du, dv, s, lamele = 6) {
  const lista = [];
  const hR = 0.8 * s, szer = 1.0 * s;
  const obrys = prostokat(-du / 2, -dv / 2, du / 2, dv / 2);
  const { paski } = ramaObrysu(obrys, [1, 1, 1, 1], szer);
  for (const p of paski) {
    if (!p) continue;
    const fazy = p.f.map((f) => (f === KR.SZEW ? 0 : 0.22 * s));
    lista.push(el(pryzma(p.w, -ZANURZENIE, hR, { fazaGora: fazy }), 'pancerz', { ton: -0.1 }));
  }
  lista.push(el(skrzynia(-du / 2 + szer * 0.5, -dv / 2 + szer * 0.5, -ZANURZENIE, du / 2 - szer * 0.5, dv / 2 - szer * 0.5, 0.12 * s, { lica: { gora: LICO.DNO } }), 'stalCiemna'));
  const x0 = -du / 2 + szer, x1 = du / 2 - szer;
  const krok = (x1 - x0) / lamele;
  for (let i = 0; i < lamele; i++) {
    const x = x0 + krok * (i + 0.5);
    lista.push(el(skrzynia(x - krok * 0.28, -dv / 2 + szer * 0.8, 0.05, x + krok * 0.28, dv / 2 - szer * 0.8, hR * 0.8, { fazaGora: 0.12 * s }), 'pancerz', { ton: 0.1 }));
  }
  return lista;
}

/** Uchwyt: niski mostek w kształcie U (dwa słupki i poprzeczka) — drobiazg, ma dawać skalę, nie plamę. */
export function detalUchwyt(du, s) {
  const g = 0.5 * s, h = 1.0 * s;
  return [
    el(skrzynia(-du / 2, -g / 2, -ZANURZENIE, -du / 2 + g, g / 2, h), 'pancerzCiemny'),
    el(skrzynia(du / 2 - g, -g / 2, -ZANURZENIE, du / 2, g / 2, h), 'pancerzCiemny'),
    el(skrzynia(-du / 2, -g / 2, h - g * 0.8, du / 2, g / 2, h), 'pancerzCiemny'),
  ];
}

/**
 * Zamek krawędzi: niska klamra na ramie płyty z dwiema śrubami. Z `doKrawedzi` > 0 (odległość środka klamry od
 * krawędzi płyty, po stronie −y) klamra ma łapę zachodzącą na ścianę krawędzi — mały ząb w obrysie grubej krawędzi.
 */
export function detalZamek(du, dv, s, doKrawedzi = 0) {
  const h = 1.0 * s;
  const lapa = doKrawedzi > 0 ? [
    el(skrzynia(-du * 0.34, -doKrawedzi - 0.4 * s, -3.4 * s, du * 0.34, -dv / 2 + 0.3 * s, h * 0.8, { fazaGora: 0.25 * s }), 'pancerz', { ton: -0.15 }),
  ] : [];
  return [
    ...lapa,
    el(pryzma(prostokatSciety(-du / 2, -dv / 2, du / 2, dv / 2, 0.8 * s), -ZANURZENIE, h, { fazaGora: 0.3 * s }), 'pancerz', { ton: 0.2 }),
    el(sruba(-du * 0.28, 0, h, 0.42 * s, 0.26 * s), 'pancerzCiemny'),
    el(sruba(du * 0.28, 0, h, 0.42 * s, 0.26 * s), 'pancerzCiemny'),
  ];
}

/**
 * Ząb krawędzi: odcinek grubej krawędzi wysunięty poza lico ściany (wzór: krawędzie skrzydeł i zębów dziobu mają
 * wysunięte trapezowe odcinki ze szczelinami — obrys płyty nie jest jedną prostą). Układ lokalny jak para lampek:
 * x — wzdłuż krawędzi, y — na zewnątrz ściany (0 = ściana), z — w górę (0 = LICO płyty). Końce ścięte 45°,
 * wierzch stopień niżej niż lico, na czole rząd ciemnych szczelin.
 * @param {number} du  długość przy ścianie
 * @param {number} w   wysunięcie
 * @param {number} g   grubość płyty
 */
export function detalZabKrawedzi(du, w, g, s) {
  const zG = -1.5 * s, zD = -g + 0.8 * s;
  const lista = [];
  const obrys = [[-du / 2, -0.3], [du / 2, -0.3], [du / 2 - w, w], [-du / 2 + w, w]];
  lista.push({ b: pryzma(obrys, zD, zG, { fazaGora: [0, 0.7 * s, 0.7 * s, 0.7 * s], fazaDol: [0, 0.45 * s, 0.45 * s, 0.45 * s] }), m: 'pancerz', ton: -0.12, bezBrzegu: true });   // poza obrysem płyty: bez pasa brudu brzegu
  // szczeliny na czole (ciemne wpusty): rząd przy jednym końcu, reszta czoła gładka
  const wysS = (zG - zD) * 0.42, zc = (zG + zD) / 2 - 0.2 * s;
  const ile = 5, krok = 1.25 * s, x0 = -du / 2 + w + 2.2 * s;
  const lica = { bok: LICO.DNO, gora: LICO.DNO, dol: LICO.DNO };
  for (let i = 0; i < ile; i++) {
    const x = x0 + krok * i;
    if (x + 0.8 * s > du / 2 - w - 1.5 * s) break;
    lista.push({ b: skrzynia(x, w - 0.2 * s, zc - wysS / 2, x + 0.62 * s, w + 0.06 * s, zc + wysS / 2, { lica }), m: 'pancerzCiemny', ton: -0.4, bezBrzegu: true });
  }
  return lista;
}

/**
 * Osprzęt kieszeni (z = 0 to DNO kieszeni): skrzynka, leżący zbiorniczek, żółty uchwyt, wspornik.
 * @param {number} du      długość kieszeni
 * @param {number} dv      szerokość kieszeni
 * @param {number} gleb    głębokość kieszeni (osprzęt nie wystaje ponad płytę)
 * @param {number} wariant 0…2
 */
export function detalKieszeni(du, dv, gleb, s, wariant = 0) {
  const lista = [];
  const h = Math.min(gleb * 0.72, 1.9 * s);
  const mx = 1.4 * s, my = 1.3 * s;
  const x0 = -du / 2 + mx, x1 = du / 2 - mx, y0 = -dv / 2 + my, y1 = dv / 2 - my;
  if (wariant % 3 === 0) {
    lista.push(el(pryzma(prostokatSciety(x0, y0, x0 + (x1 - x0) * 0.4, y1, 0.5 * s), -0.05, h, { fazaGora: 0.3 * s }), 'stal'));
    const yz = (y0 + y1) / 2, r = Math.min(h * 0.5, (y1 - y0) * 0.3);
    lista.push(el(walec([x0 + (x1 - x0) * 0.5, yz, r + 0.1], [x1, yz, r + 0.1], r, 10), 'miedz'));
    lista.push(el(skrzynia(x0 + (x1 - x0) * 0.68, y0, -0.05, x0 + (x1 - x0) * 0.76, y1, r * 1.3), 'stalCiemna'));
  } else if (wariant % 3 === 1) {
    lista.push(el(pryzma(prostokatSciety(x0 + (x1 - x0) * 0.55, y0, x1, y1, 0.5 * s), -0.05, h, { fazaGora: 0.3 * s }), 'stal'));
    for (const t of [0.12, 0.3]) {
      const x = x0 + (x1 - x0) * t;
      lista.push(el(skrzynia(x, y0, -0.05, x + 1.1 * s, y1, h * 0.7, { fazaGora: 0.15 * s }), 'stalCiemna'));
    }
    lista.push(el(skrzynia(x0 + (x1 - x0) * 0.44, y0 + 0.3 * s, h * 0.5, x0 + (x1 - x0) * 0.5, y1 - 0.3 * s, h * 0.5 + 0.5 * s), 'zolty'));
  } else {
    const yz = (y0 + y1) / 2, r = Math.min(h * 0.42, (y1 - y0) * 0.22);
    for (const dy of [-1, 1]) lista.push(el(walec([x0, yz + dy * r * 1.25, r + 0.1], [x1, yz + dy * r * 1.25, r + 0.1], r, 8), dy < 0 ? 'stalCiemna' : 'miedz'));
    for (const t of [0.25, 0.75]) {
      const x = x0 + (x1 - x0) * t;
      lista.push(el(skrzynia(x - 0.5 * s, y0, -0.05, x + 0.5 * s, y1, r * 2.3 + 0.1), 'stal'));
    }
  }
  return lista;
}

/** Śruby w narożach prostokąta du × dv na wysokości z (nakładka, klapa). */
export function detalSruby(du, dv, z, s, r = 0.42) {
  const lista = [];
  const sx = du / 2, sy = dv / 2;
  for (const [x, y] of [[-sx, -sy], [sx, -sy], [sx, sy], [-sx, sy]]) lista.push(el(sruba(x, y, z, r * s, 0.26 * s), 'pancerzCiemny'));
  return lista;
}

/**
 * Para lampek na ŚCIANIE krawędzi płyty. Układ lokalny: x — wzdłuż krawędzi, y — na zewnątrz ściany (0 = ściana),
 * z — w górę (0 = środek lampek). Ciemna oprawka i dwie kreski emisji (każda 0,004 × 0,0015 L).
 * @param {string} material  klucz emisji z kontraktu
 */
export function detalLampki(s, material = 'lampaBiala') {
  const dl = 2.4 * s, wys = 0.9 * s, odstep = 1.3 * s;
  const lista = [];
  const pol = dl + odstep / 2 + 0.9 * s;
  lista.push({ b: skrzynia(-pol, -0.3, -wys / 2 - 0.7 * s, pol, 0.28 * s, wys / 2 + 0.7 * s, { lica: { bok: LICO.BOK, gora: LICO.BOK, dol: LICO.BOK } }), m: 'stalCiemna' });
  for (const k of [-1, 1]) {
    const x = k * (odstep / 2 + dl / 2);
    lista.push({ b: skrzynia(x - dl / 2, 0.2 * s, -wys / 2, x + dl / 2, 0.46 * s, wys / 2, { lica: { bok: LICO.LICO, gora: LICO.LICO, dol: LICO.LICO } }), m: material, emisja: true });
  }
  return lista;
}
