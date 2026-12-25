// Buki gęstego lasu: z wypieku Blendera (`scripts/blender/las_buk.py -- galazki model`) składa poziomy szczegółu w grupach
// po 128 trójkątów i zapisuje je dla gry.
//   node scripts/las-grupy.mjs        → assets/las/buk.bin + assets/las/buk.json
// Kora: rury gałęzi na każdym poziomie cieńsze o boki i odcinki, a gałązki cieńsze niż próg znikają. Liście: `poziomyKartek`
// (`src/3d/odsiew/poziomy.js`). Format i odczyt: `dema/planeta-seamless/gestyLas.js`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { BEZ_RODZICA, grupyBryly, poziomyKartek } from '../src/3d/odsiew/poziomy.js';

const TMP = '.tmp/las21/buk/', WYJ = 'assets/las/';
const opis = JSON.parse(readFileSync(TMP + 'model.json', 'utf8'));
const tab = (plik, T) => { const b = readFileSync(TMP + plik); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

// Poziomy kory: [błąd w metrach, najcieńsza gałąź [m], co który bok zostaje]. Pierścień znika, gdy oś gałęzi odchyla się bez niego
// o mniej niż błąd, więc krzywa gałąź się nie prostuje.
const KORA = [[0, 0, 1], [0.022, 0.02, 2], [0.045, 0.045, 2], [0.085, 0.08, 3], [0.15, 0.13, 4], [0.27, 0.2, 4], [0.45, 0.25, 4], [0.65, 0.32, 4]];
const W = 10;      // liczb na wierzchołek kory z wypieku

/** Łańcuchy rur z listy trójkątów: { v0, boki, pierscieni, r }. Rura ma stały układ (`rury` w wypieku): (boki + 1) wierzchołków na pierścień. */
function rury(V, I) {
  const wynik = [];
  for (let t = 0; t < I.length / 3;) {
    const v0 = I[3 * t], boki = I[3 * t + 2] - v0 - 2;
    let ile = 0;
    while (t + ile < I.length / 3 && I[3 * (t + ile)] === v0 + Math.floor(ile / (2 * boki)) * (boki + 1) + Math.floor(ile / 2) % boki) ile++;
    const pierscieni = Math.round(ile / (2 * boki)) + 1;
    // Promień: połowa największej odległości wierzchołków drugiego pierścienia (pierwszy bywa rozwidleniem).
    const p = v0 + Math.min(1, pierscieni - 1) * (boki + 1), s = [0, 1, 2].map(k => { let a = 0; for (let b = 0; b < boki; b++) a += V[(p + b) * W + k]; return a / boki; });
    let r = 0;
    for (let b = 0; b < boki; b++) r = Math.max(r, Math.hypot(...s.map((c, k) => V[(p + b) * W + k] - c)));
    wynik.push({ v0, boki, pierscieni, r });
    t += ile;
  }
  return wynik;
}

/** Numery pierścieni, bez których oś odchyla się o więcej niż `blad` (Douglas–Peucker po środkach). */
function pierscienie(V, { v0, boki, pierscieni }, blad) {
  const os = Array.from({ length: pierscieni }, (_, p) => [0, 1, 2].map(k => { let a = 0; for (let b = 0; b < boki; b++) a += V[(v0 + p * (boki + 1) + b) * W + k]; return a / boki; }));
  const zostaje = new Set([0, pierscieni - 1]), dziel = (a, b) => {
    let naj = blad, gdzie = -1;
    for (let i = a + 1; i < b; i++) {
      const d = os[b].map((x, k) => x - os[a][k]), q = os[i].map((x, k) => x - os[a][k]), L2 = d.reduce((s, x) => s + x * x, 0) || 1;
      const t = Math.min(1, Math.max(0, d.reduce((s, x, k) => s + x * q[k], 0) / L2)), r = Math.hypot(...q.map((x, k) => x - t * d[k]));
      if (r > naj) { naj = r; gdzie = i; }
    }
    if (gdzie >= 0) { zostaje.add(gdzie); dziel(a, gdzie); dziel(gdzie, b); }
  };
  if (blad > 0) dziel(0, pierscieni - 1); else os.forEach((_, i) => zostaje.add(i));
  return [...zostaje].sort((a, b) => a - b);
}

/** Trójkąty jednego poziomu: rury grubsze niż próg, potrzebne pierścienie i co `coB` bok. */
function poziomKory(V, lista, blad, prog, coB) {
  const I = [];
  for (const rura of lista) {
    const { v0, boki, r } = rura;
    if (r < prog) continue;
    const P = pierscienie(V, rura, blad), krokow = P.length - 1, B = [], ile = Math.max(3, Math.round(boki / coB));
    for (let k = 0; k <= ile; k++) B.push(Math.round(k * boki / ile));
    for (let p = 0; p < krokow; p++) for (let b = 0; b < ile; b++) {
      const w = (pp, bb) => v0 + P[pp] * (boki + 1) + B[bb];
      I.push(w(p, b), w(p, b + 1), w(p + 1, b + 1), w(p, b), w(p + 1, b + 1), w(p + 1, b));
    }
  }
  return I;
}

const kartkiWyj = [], koraWyj = [], indeksWyj = [], grupyWyj = [], odmiany = [];
for (const o of opis.odmiany) {
  const K = tab(o.nazwa + '-kartki.bin', Float32Array), V = tab(o.nazwa + '-kora.bin', Float32Array), I = tab(o.nazwa + '-kora-indeks.bin', Uint32Array);
  const ile = K.length / 16, w = (n, od) => { const t = new Float32Array(ile * n); for (let i = 0; i < ile; i++) for (let k = 0; k < n; k++) t[n * i + k] = K[16 * i + od + k]; return t; };
  const we = { ile, srodek: w(3, 0), polBoku: w(1, 3), u: w(3, 4), v: w(3, 8), krycie: Float32Array.from({ length: ile }, (_, i) => opis.pokrycie[K[16 * i + 7]]) };
  const t0 = Date.now(), { kartki, grupy } = poziomyKartek(we);
  const kartek0 = kartkiWyj.length / 16, wierz0 = koraWyj.length / 12, moje = [];
  // Kartka: [środek, pół boku (ujemny — znika)], [oś u, kafel], [oś v, ciemność], [normalna, faza].
  for (const k of kartki) { const z = 16 * k.zrodlo; kartkiWyj.push(K[z], K[z + 1], K[z + 2], k.znika ? -k.polBoku : k.polBoku, ...K.subarray(z + 4, z + 16)); }
  for (const g of grupy) moje.push({ ...g, od: g.od + kartek0, lisc: 1 });
  // Kora: [położenie, uv.x], [normalna, uv.y], [ciemność, wiatr, 0, 0].
  for (let v = 0; v < V.length; v += W) koraWyj.push(V[v], V[v + 1], V[v + 2], V[v + 6], V[v + 3], V[v + 4], V[v + 5], V[v + 7], V[v + 8], V[v + 9], 0, 0);
  const lista = rury(V, I);
  KORA.forEach(([blad, prog, coB], p) => {
    const ix = poziomKory(V, lista, blad, prog, coB), od = indeksWyj.length / 3;
    for (const i of ix) indeksWyj.push(i + wierz0);
    for (const g of grupyBryly(V, W, ix, blad, KORA[p + 1]?.[0] ?? BEZ_RODZICA, od)) moje.push({ ...g, wzrost: 1, poziom: p, lisc: 0 });
  });
  // Malejący próg rodzica: grupy, które mogą się rysować przy danym błędzie, to początek listy.
  moje.sort((a, b) => b.rodzic - a.rodzic || a.blad - b.blad);
  const pierwsza = grupyWyj.length / 12;
  for (const g of moje) grupyWyj.push(...g.kula, g.od, g.ile, g.lisc, g.wzrost, g.blad, g.rodzic, 0, 0);
  const wys = Math.max(...kartki.map(k => K[16 * k.zrodlo + 2]));
  const naPoziom = [...new Set(moje.map(g => g.poziom))].sort((a, b) => a - b).map(p => [p, moje.filter(g => g.lisc && g.poziom === p).reduce((s, g) => s + g.ile, 0), moje.filter(g => !g.lisc && g.poziom === p).reduce((s, g) => s + g.ile, 0)]);
  console.log(o.nazwa, 'grup', moje.length, '| rur', lista.length, 'promienie', lista.map(r => r.r).sort((a, b) => b - a).slice(0, 9).map(r => r.toFixed(2)).join(' '), '| [poziom, kartki, trójkąty kory]:', naPoziom.map(x => x.join('/')).join(' '), '| wzrost', [...new Set(moje.filter(g => g.lisc).map(g => g.poziom))].map(p => { const x = moje.filter(g => g.lisc && g.poziom === p); return (x.reduce((s, g) => s + g.wzrost, 0) / x.length).toFixed(2); }).join(' '), '| progi', [...new Set(moje.filter(g => g.lisc).map(g => g.poziom))].map(p => { const x = moje.filter(g => g.lisc && g.poziom === p && g.rodzic < 1e8).map(g => g.rodzic); return x.length ? Math.min(...x).toFixed(2) + '–' + Math.max(...x).toFixed(2) : '-'; }).join(' '), '|', Date.now() - t0, 'ms');
  odmiany.push({ nazwa: o.nazwa, grupy: [pierwsza, moje.length], srodekKorony: o.srodekKorony, promienKorony: o.promienKorony, wysokosc: +wys.toFixed(2) });
}
mkdirSync(WYJ, { recursive: true });
const bufory = [Float32Array.from(grupyWyj), Float32Array.from(kartkiWyj), Float32Array.from(koraWyj), Uint32Array.from(indeksWyj)];
writeFileSync(WYJ + 'buk.bin', Buffer.concat(bufory.map(b => Buffer.from(b.buffer))));
const nazwy = ['grupy', 'kartki', 'kora', 'indeks'];
let bajt = 0;
writeFileSync(WYJ + 'buk.json', JSON.stringify({ umowa: 'las-1', zrodlo: 'Easy Tree (kształt), scripts/blender/las_buk.py i scripts/las-grupy.mjs', atlas: { rzad: 4, srednia: opis.srednia },
  obrazki: JSON.parse(readFileSync(TMP + 'obrazki.json', 'utf8')),
  bufory: Object.fromEntries(bufory.map((b, i) => { const w = [nazwy[i], [bajt, b.length]]; bajt += b.byteLength; return w; })), odmiany }, null, 1) + '\n');
console.log('razem', (bajt / 1e6).toFixed(2), 'MB, kartek', kartkiWyj.length / 16, 'grup', grupyWyj.length / 12, 'trójkątów kory', indeksWyj.length / 3);
