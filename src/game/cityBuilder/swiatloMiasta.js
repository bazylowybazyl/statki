// ŚWIATŁO MIASTA, RACHUNEK: uproszczony model zabudowy (wysokości co 2 m), lista źródeł światła i kolejka bloków do policzenia.
// Czysty moduł: bez three, DOM i losowania. Światło liczy karta (`dema/budowa-miasta/swiatloMiasta.js`), a `swiatloMiastaPromien.js`
// liczy to samo na procesorze dla testów i podglądu.
//
// Miasto dzieli się na BLOKI 64 m. Blok istnieje tylko tam, gdzie dociera jakieś światło albo stoi budynek, i ma stałe miejsce (slot)
// w buforach karty. Zmiana budynku brudzi bloki w zasięgu światła i nic więcej, więc stojące miasto niczego nie liczy.
//   źródło (12 liczb): x, y, z, rozmiar² | nx, ny, nz, zasięg | r, g, b, odmiana — pozycja [m miasta], z nad gruntem,
//                      r g b to natężenie: E / π = I · cos · cos / (d² + rozmiar²). `odmiana` 1: barwa szyldu z haszu egzemplarza,
//                      2: głównie okna (gasną razem z mieszkańcami, `swiatloOkien`).
import { odegnijPunkt, wygnijKierunek, wygnijPunkt } from '../cityPlan/giecieBudynkow.js';
import { PRZEKROJE, SWIATLA, krawedzJezdni } from '../cityPlan/grunt/przekroje.js';
import { TUNEL } from './tunelePlanety.js';

const z = Object.freeze;
export const SIATKA = z({
  OCZKO: 2, KRATEK: 32, BLOK: 64, BLOKOW: 192, X0: -6144,
  SOND: 9, WARSTW: 8, GRUNT: 33,          // sondy co 8 m i punkty gruntu co 2 m; brzeg wspólny z sąsiadem
  SLOTOW: 3072, ZASIEG: 60,               // zasięg najsilniejszego źródła [m], mniej niż bok bloku
  PORCJA: 32, PIETRA: 1365,               // źródeł na wątek karty; wartości wysokości w bloku razem z piętrami maksimów
  NA_METR: 16
});
const { OCZKO, KRATEK, BLOK, BLOKOW, X0, SLOTOW, ZASIEG, PIETRA, NA_METR } = SIATKA;
/** Wysokości warstw sond [m nad gruntem]: gęsto przy ulicy, rzadko u góry. */
export const WYSOKOSCI = z(Array.from({ length: SIATKA.WARSTW }, (_, k) => (k ? 3 * (2 ** (k / 1.25) - 1) : 0.6)));
export const warstwa = (h) => Math.max(0, Math.min(SIATKA.WARSTW - 1, 1.25 * Math.log2(Math.max(0, h) / 3 + 1)));

/** Strojenie. Neon na ekranie ma jasność 3, prawdziwa rurka świeci setki razy mocniej, więc źródła mają mnożnik. */
export const MOC = z({ zrodla: 4, okna: 0.6, latarnie: 2.1, lampy: 2.1, prog: 0.011, wysokoscLatarni: 8, naModel: 64, lampNaModel: 12 });

// ------------------------------------------------------------------------------------------------ źródła z modelu
const PALETA = [[0, 0.62, 1], [1, 0.02, 0.45], [1, 0.16, 0.06], [1, 0.42, 0.04]];
const EKRAN = [0, 1, 2].map((k) => PALETA.reduce((s, b) => s + b[k], 0) / 4);
const WITRYNY = [[0.95, 0.56, 0.32], [1, 0.52, 0.2], [0.85, 0.12, 0.65], [1, 0.93, 0.8]];
const ogr = (v, a, b) => Math.max(a, Math.min(b, v));
/**
 * Średnia jasność nocą powierzchni roli tn-1 (lustro wzorów `materialTn.js`, uśrednione po wzorze i po lokalach): barwa × moc do `out`.
 * `szer` — mniejszy wymiar ściany [m]. Zwraca rodzaj: 0 nie świeci, 1 reklama i lampa, 2 okno, 3 szyld o barwie z haszu.
 */
export function jasnoscRoli(rola, wewn, kol, par, szer, out) {
  const daj = (r, g, b, m, rodzaj) => { out[0] = r * m; out[1] = g * m; out[2] = b * m; return rodzaj; };
  const W = Math.max(par[0], 0.05), H = Math.max(par[1], 0.05), k = [kol[0] * 2, kol[1] * 2, kol[2] * 2];
  switch (rola) {
    case 1: return daj(k[0] * 3, k[1] * 2.1, k[2] * 1.25, par[0] >= 1.5 ? 0.55 : par[0] >= 0.5 ? 0.3 : 0, 2);
    case 3: return daj(1, 0.66, 0.26, 1.5 * ogr(0.35 / Math.max(szer, 0.01), 0.1, 1), 1);
    case 4: return daj(1, 0.73, 0.47, 0.34 * ogr(2.4 / W, 0.45, 1), 2);
    case 5: return daj(1, 0.9, 0.75, 0.2, 2);
    case 11: return daj(k[0], k[1], k[2], par[0] * 5, 1);
    case 13: return daj(1, 0.8, 0.52, 0.5, 2);
    case 14: return daj(1, 0.8, 0.55, 0.42 * ogr(2.5 / Math.sqrt(W * H), 0.3, 1), 2);
    case 16: {      // rodzaj pola w par[2] (`POLE` w `stadionTn.js`): 4 i 5 to widownia, 10 żarówki kasyna, 11 bębny automatu, reszta ekrany
      const pole = Math.round(par[2]);
      if (pole === 4 || pole === 5) return 0;
      return pole === 10 ? daj(1, 0.54, 0.17, 0.3, 1) : pole === 11 ? daj(0.55, 0.22, 0.12, 0.35, 1) : daj(...EKRAN, 0.8, 1);
    }
    case 17: { if (par[2] < 1.5) return daj(1, 1, 1, 0.75, 3); const m = Math.max(k[0], k[1], k[2], 0.05); return daj(k[0] / m, k[1] / m, k[2] / m, 1.05, 1); }
    case 18: case 19: case 20: case 21: return daj(...PALETA[rola - 18], 2.4 * (par[1] < 0.01 ? 1 : par[1]) * ogr(0.12 / Math.max(szer, 0.001), 0.4, 1), 1);
    case 22: return daj(...WITRYNY[ogr(Math.round(par[2]), 0, 3)], 0.55, 1);
    case 23: return daj(1, 0.74, 0.46, 0.9 * ogr(2.4 / W, 0.5, 1), 2);
    case 24: return daj(1, 0.3, 0.06, 2.6 * Math.max(par[0], 0.5), 1);
    case 28: return daj(1, 0.58, 0.27, 0.5 * ogr(2.5 / Math.sqrt((W / Math.max(par[2], 1)) * H), 0.45, 1), 2);
    default: return wewn && rola !== 1 ? daj(k[0], k[1] * 0.74, k[2] * 0.44, 0.27, 2) : 0;
  }
}
const NIE_ZASLANIA = new Set([9, 15, 18, 19, 20, 21, 25, 29, 30]);   // meble, zieleń, rurki neonów, para, farba na ziemi

/**
 * Uproszczony model budynku z trójkątów (układ modelu, Z w górę): { x0, y0, w, h, wys, barwa, zrodla }.
 * `bryla` i `swiatlo` — { pos, idx, nor?, rola(v), wewn(v), kol(v, out), par(v, out) }: bryłę liczymy z postaci dalekiej (mniej
 * trójkątów), światła z bliskiej, bo tylko ona ma rurki neonów. `gotowe` — źródła policzone wcześniej (modele z teksturami).
 */
export function modelSwiatla({ bryla, swiatlo = null, gotowe = null, barwa = [0.42, 0.42, 0.41] }) {
  const rzut = rzutModelu(bryla);
  return { ...rzut, barwa: swiatlo ? barwaScian(swiatlo) ?? barwa : barwa, zrodla: gotowe ? Float32Array.from(gotowe) : swiatlo ? zrodlaModelu({ ...swiatlo, zakopane: (x, y, h) => wBryle(rzut, x, y, h) }) : new Float32Array(0) };
}
/** Ile metrów przed źródłem promień cienia się kończy: dalej jest już jego własna ściana. */
export const PRZED_ZRODLEM = 3;
/**
 * Źródło w środku bryły, np. lampy pasażu pod szklanym dachem galerii: do 4 m dookoła dach jest wyżej o więcej niż `PRZED_ZRODLEM`,
 * więc każdy promień cienia kończy się jeszcze w bryle i niczego tu nie oświetli. Zabierałoby tylko miejsce szyldom od ulicy
 * (`MOC.naModel`). Lampa wpuszczona płytko (lądowisko, murawa) świeci w górę i zostaje.
 */
function wBryle({ x0, y0, w, h, wys }, x, y, z) {
  for (const r of [0, 2, 4]) for (let a = 0; a < (r ? 8 : 1); a++) {
    const i = Math.floor(x + r * Math.cos(a * Math.PI / 4)) - x0, j = Math.floor(y + r * Math.sin(a * Math.PI / 4)) - y0;
    if (i < 0 || j < 0 || i >= w || j >= h || wys[j * w + i] <= z + PRZED_ZRODLEM) return false;
  }
  return true;
}

/** Wysokość zabudowy w oczkach 1 m. Cienki daszek albo szyld wiszący nad chodnikiem nie robi ściany do ziemi. */
function rzutModelu({ pos, idx, rola = null }) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < idx.length; k++) { const v = idx[k] * 3; x0 = Math.min(x0, pos[v]); x1 = Math.max(x1, pos[v]); y0 = Math.min(y0, pos[v + 1]); y1 = Math.max(y1, pos[v + 1]); }
  if (!(x1 > x0)) return { x0: 0, y0: 0, w: 0, h: 0, wys: new Float32Array(0) };
  x0 = Math.floor(x0); y0 = Math.floor(y0);
  const w = Math.ceil(x1) - x0, h = Math.ceil(y1) - y0, pierwszy = new Int32Array(w * h).fill(-1), nast = [], Z = [];
  for (let k = 0; k < idx.length; k += 3) {
    if (rola && NIE_ZASLANIA.has(rola(idx[k]))) continue;
    const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3;
    const ax = pos[a] - x0, ay = pos[a + 1] - y0, bx = pos[b] - x0, by = pos[b + 1] - y0, cx = pos[c] - x0, cy = pos[c + 1] - y0;
    const D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(D) < 1e-4) continue;
    const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), i1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), j1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = i + 0.5, py = j + 0.5, u = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / D, v = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / D;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const zz = pos[a + 2] + u * (pos[b + 2] - pos[a + 2]) + v * (pos[c + 2] - pos[a + 2]), o = j * w + i;
      nast.push(pierwszy[o]); Z.push(D > 0 ? zz : -zz - 1e4); pierwszy[o] = Z.length - 1;      // spód: ujemny z przesunięciem
    }
  }
  const wys = new Float32Array(w * h), lista = [];
  for (let o = 0; o < wys.length; o++) {
    lista.length = 0;
    for (let k = pierwszy[o]; k >= 0; k = nast[k]) lista.push(Z[k] < -5e3 ? { z: -(Z[k] + 1e4), gora: false } : { z: Z[k], gora: true });
    if (!lista.length) continue;
    lista.sort((p, q) => p.z - q.z || (p.gora ? 1 : -1));
    let szczyt = 0, spod = null, wisi = -1;
    for (const q of lista) {
      if (!q.gora) { spod ??= q.z; continue; }
      // oczko na wspólnej krawędzi dwóch trójkątów dostaje tę samą płytę dwa razy
      if (spod === null ? q.z - wisi > 0.05 : spod < szczyt + 2.5 || q.z - spod > 4) szczyt = Math.max(szczyt, q.z); else wisi = q.z;
      spod = null;
    }
    wys[o] = szczyt < 1.2 ? 0 : szczyt;       // płyta chodnika i niski murek nie zasłaniają
  }
  return { x0, y0, w, h, wys };
}

function barwaScian({ pos, idx, rola, kol }) {
  const s = [0, 0, 0], c = [0, 0, 0]; let pole = 0;
  for (let k = 0; k < idx.length; k += 3) {
    const r = rola(idx[k]); if (r > 2 && r !== 6) continue;
    const a = idx[k] * 3, b = idx[k + 1] * 3, d = idx[k + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[d] - pos[a], vy = pos[d + 1] - pos[a + 1], vz = pos[d + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, A = Math.sqrt(nx * nx + ny * ny);
    kol(idx[k], c); pole += A; for (let q = 0; q < 3; q++) s[q] += A * c[q] * 2;
  }
  // okna zajmują ok. jednej trzeciej ściany i są ciemne
  return pole > 0 ? s.map((v) => ogr(v / pole * 0.72, 0.05, 0.7)) : null;
}

/** Trójkąty świecące zebrane w źródła: jedno na kawałek ściany 10 × 7 m (wyżej większy) i jej kierunek. */
export function zrodlaModelu({ pos, idx, rola, wewn, kol, par, jasnosc = null, zakopane = null }) {
  const grupy = new Map(), L = [0, 0, 0], c = [0, 0, 0], p = [0, 0, 0];
  for (let k = 0; k < idx.length; k += 3) {
    const v = idx[k], a = v * 3, b = idx[k + 1] * 3, d = idx[k + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[d] - pos[a], vy = pos[d + 1] - pos[a + 1], vz = pos[d + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const dl = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (dl < 1e-6) continue;
    nx /= dl; ny /= dl; nz /= dl;
    const A = dl / 2; let rodzaj;
    if (jasnosc) rodzaj = jasnosc(k, L);
    else {
      const wx = ux - vx, wy = uy - vy, wz = uz - vz, naj = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz));
      kol(v, c); par(v, p); rodzaj = jasnoscRoli(rola(v), wewn(v), c, p, dl / naj, L);
    }
    if (!rodzaj) continue;
    const m = A * (rodzaj === 2 ? MOC.okna : MOC.zrodla), I = m * (0.3 * L[0] + 0.6 * L[1] + 0.1 * L[2] + 0.05 * (L[0] + L[2]));
    if (I <= 0) continue;
    const x = (pos[a] + pos[b] + pos[d]) / 3, y = (pos[a + 1] + pos[b + 1] + pos[d + 1]) / 3, h = Math.max(0.3, (pos[a + 2] + pos[b + 2] + pos[d + 2]) / 3);
    const bok = h > 30 ? 20 : 10, pion = h > 30 ? 16 : 7, kier = nz > 0.7 ? 8 : nz < -0.7 ? 9 : (Math.round(Math.atan2(ny, nx) / (Math.PI / 4)) + 8) % 8;
    const klucz = `${Math.floor(x / bok)},${Math.floor(y / bok)},${h > 30 ? 99 : 0}${Math.floor(h / pion)},${kier},${rodzaj === 3 ? 1 : 0}`;
    let g = grupy.get(klucz);
    if (!g) grupy.set(klucz, g = { I: 0, x: 0, y: 0, z: 0, q: 0, nx: 0, ny: 0, nz: 0, r: 0, g: 0, b: 0, okna: 0, odmiana: rodzaj === 3 ? 1 : 0 });
    if (rodzaj === 2) g.okna += I;
    g.I += I; g.x += I * x; g.y += I * y; g.z += I * h; g.q += I * (x * x + y * y + h * h); g.nx += I * nx; g.ny += I * ny; g.nz += I * nz;
    g.r += m * L[0]; g.g += m * L[1]; g.b += m * L[2];
  }
  // Kula latarni rozpada się na kierunki, a każdy kawałek z osobna jest za słaby. Słabe kawałki z jednego miejsca składają się w lampę w dół.
  const lampy = new Map();
  for (const [k, g] of grupy) {
    if (zasieg(g.r / Math.PI, g.g / Math.PI, g.b / Math.PI)) continue;
    grupy.delete(k); const m = k.split(',').slice(0, 3).join(), s = lampy.get(m);
    if (s) { for (const q of ['I', 'x', 'y', 'z', 'q', 'nx', 'ny', 'nz', 'r', 'g', 'b', 'okna']) s[q] += g[q]; } else lampy.set(m, { ...g, odmiana: 0 });
  }
  for (const [k, g] of lampy) {
    const x = g.x / g.I, y = g.y / g.I, h = g.z / g.I; if (g.q / g.I - x * x - y * y - h * h > 4) continue;      // ponad 2 m rozrzutu: to nie jedna lampa
    if (Math.sqrt(g.nx * g.nx + g.ny * g.ny + g.nz * g.nz) < 0.45 * g.I) { g.nx = g.ny = 0; g.nz = -g.I; for (const q of ['r', 'g', 'b']) g[q] *= 0.6; }      // świeci dookoła: w dół idzie nieco ponad połowa
    if (h < 8) g.lampa = true;
    grupy.set('lampa,' + k, g);
  }
  const niskie = new Set();
  const lista = [...grupy.values()].map((g) => {
    const x = g.x / g.I, y = g.y / g.I, h = g.z / g.I, n = Math.sqrt(g.nx * g.nx + g.ny * g.ny + g.nz * g.nz) || 1, r2 = Math.max(1, g.q / g.I - x * x - y * y - h * h);
    const nx = g.nx / n, ny = g.ny / n, nz = g.nz / n;
    const q = [x + nx * 0.8, y + ny * 0.8, Math.max(0.4, h + nz * 0.8), r2, nx, ny, nz, zasieg(g.r / Math.PI, g.g / Math.PI, g.b / Math.PI), g.r / Math.PI, g.g / Math.PI, g.b / Math.PI, g.odmiana || (g.okna > 0.5 * g.I ? 2 : 0)];
    if (g.lampa) niskie.add(q);
    return q;
  }).filter((q) => q[7] > 0 && !zakopane?.(q[0], q[1], q[2])).sort((p1, p2) => waga(p2) - waga(p1) || p1[0] - p2[0] || p1[1] - p2[1]);
  // lampy placu przed budynkiem przegrywałyby zasięgiem z każdym neonem, a to one świecą na ludzi: mają zapewnione miejsca
  const lampyPlacu = lista.filter((q) => niskie.has(q)).slice(0, MOC.lampNaModel);
  return Float32Array.from([...lista.filter((q) => !lampyPlacu.includes(q)).slice(0, MOC.naModel - lampyPlacu.length), ...lampyPlacu].flat());
}
/**
 * Kto zostaje, gdy źródeł jest więcej niż `MOC.naModel`: zasięg, a powyżej 20 m coraz mniej, bo stamtąd światło nie dochodzi do ulicy. Płaszczyzna
 * na dachu świecąca w niebo nie oświetla niczego. Bez tego linie na kopule kasyna wypychały latarnie z jego placu.
 */
const waga = (q) => q[7] - Math.max(0, q[2] - 20) * (q[6] > 0.7 ? 2 : 0.5);
/**
 * Mnożnik światła okien domu, w którym zajęty jest `udzial` mieszkań (undefined — nie wiadomo, zostaje średnia z `materialTn.js`, 55%). Skok co
 * ósmą część: każda zmiana to nowe liczenie bloków dookoła, a jednego okna więcej na ulicy nie widać.
 */
export const swiatloOkien = (udzial) => (udzial === undefined ? undefined : udzial > 0 ? Math.max(1, Math.round(udzial * 8)) / 8 / 0.55 : 0);
/** Zasięg źródła [m]: tam, gdzie daje już mniej niż `MOC.prog`. Zero, gdy nie sięga nawet na chodnik. */
export function zasieg(r, g, b) {
  const d = Math.sqrt(Math.max(r, g, b) / MOC.prog);
  return d < 7 ? 0 : Math.min(ZASIEG, d);
}

// ------------------------------------------------------------------------------------------------ latarnie
/**
 * Latarnie dróg stanu: ciągi krawędzi między skrzyżowaniami → { klucz, zrodla }. Odstęp i barwa jak malowane plamy gruntu. Otwarty
 * wykop należy do drogi: latarnie idą w nim tym samym rytmem aż do portalu, dalej świeci samo wnętrze tunelu. `teren` — { punkt, baza }
 * planety, bez niego grunt jest równy.
 */
export function latarnieDrog(stan, teren = null) {
  const { wezly, krawedzie } = stan, zW = wezly.map(() => []), byly = new Uint8Array(krawedzie.length), out = [];
  krawedzie.forEach((e, i) => { zW[e.a].push(i); zW[e.b].push(i); });
  const przelot = (w, e) => zW[w].length === 2 && krawedzie[zW[w][0]].klasa === krawedzie[zW[w][1]].klasa ? zW[w][0] === e ? zW[w][1] : zW[w][0] : -1;
  const drugi = (e, w) => (krawedzie[e].a === w ? krawedzie[e].b : krawedzie[e].a);
  const ciag = (e0, w0) => {
    const pts = [w0]; let e = e0, w = w0;
    while (e >= 0 && !byly[e]) { byly[e] = 1; w = drugi(e, w); pts.push(w); e = przelot(w, e); }
    return pts;
  };
  const dodaj = (e, w) => { if (!byly[e]) { const pts = ciag(e, w); const q = zrodlaCiagu(pts.map((i) => wezly[i]), krawedzie[e].klasa, teren); if (q.zrodla.length) out.push(q); } };
  krawedzie.forEach((e, i) => { if (przelot(e.a, i) < 0) dodaj(i, e.a); else if (przelot(e.b, i) < 0) dodaj(i, e.b); });
  krawedzie.forEach((e, i) => dodaj(i, e.a));      // pętle bez skrzyżowania
  return out;
}
/**
 * Klosze lamp stojących jako propy (przód propa to +X): `p` [m], `kier`, `moc` względem latarni ulicznej, `barwa`. Klucz `rodzina-wariant` albo sama
 * `rodzina`. Osiedla, place i parki mają lampy tylko tutaj, `latarnieDrog` zna same drogi główne. Liczby z modeli `tn-bo-ulica.json`, pilnuje ich test.
 * Prop z polem `klasa` (klasa drogi ze `SWIATLA`) to latarnia drogi głównej.
 */
const ramie = (z, s = 1) => ({ p: [1.86 * s, 0, z], kier: [0.07 * s, 0, -0.998], moc: 1 });
export const KLOSZE = Object.freeze({
  latarnia: [ramie(7.86)], 'latarnia-2': [ramie(7.63), ramie(7.63, -1)],
  latarnia_halo: [{ p: [0, 0, 3.6], kier: [0, 0, -1], moc: 0.3 }],
  lampa_niska: [{ p: [0, 0, 0.77], kier: [0, 0, -1], moc: 0.16 }], wiata: [{ p: [0.1, 0, 2.52], kier: [0, 0, -1], moc: 0.3 }]
});
const KRATKA_PROPOW = 64;
/** Lampy z listy propów { rodzina, wariant, x, y, z nad gruntem, kat, skala } → { klucz, zrodla } po polach 64 m, żeby zmiana jednej strefy nie ruszała reszty. */
export function latarniePropow(propy, klosze = KLOSZE) {
  const pola = new Map();
  for (const q of propy) for (const K of klosze[`${q.rodzina}-${q.wariant}`] ?? klosze[q.rodzina] ?? []) {
    // `klasa` drogi głównej: barwa i moc jak w `latarnieDrog`, tylko z prawdziwego miejsca klosza
    const D = SWIATLA[q.klasa], B = D ?? (q.rodzina === 'latarnia' && q.wariant === 2 ? SWIATLA.przemysl : SWIATLA.ulica), b = K.barwa ?? B, I = B[3] * (D ? MOC.latarnie : MOC.lampy) * MOC.wysokoscLatarni ** 2 * K.moc, zas = zasieg(I * b[0], I * b[1], I * b[2]); if (!zas) continue;
    const c = Math.cos(q.kat || 0), s = Math.sin(q.kat || 0), k = q.skala || 1, n = K.kier, x = q.x + (K.p[0] * c - K.p[1] * s) * k, y = q.y + (K.p[0] * s + K.p[1] * c) * k, i = `${Math.floor(x / KRATKA_PROPOW)},${Math.floor(y / KRATKA_PROPOW)}`;
    if (!pola.has(i)) pola.set(i, []);
    pola.get(i).push([x, y, (q.z || 0) + K.p[2] * k, 1.5, n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2], zas, I * b[0], I * b[1], I * b[2], 0]);
  }
  return [...pola].map(([i, L]) => { L.sort((a, b) => a[0] - b[0] || a[1] - b[1]); return { klucz: `lampy|${i}|${L.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)},${q[2].toFixed(1)},${q[8].toFixed(1)}`).join(';')}`, zrodla: Float32Array.from(L.flat()) }; });
}
function zrodlaCiagu(w, klasa, teren) {
  const P = PRZEKROJE[klasa] ?? PRZEKROJE.ulica, B = SWIATLA[klasa] ?? SWIATLA.ulica, S = P.latarnie, t = krawedzJezdni(P) + 0.4, h = MOC.wysokoscLatarni;
  const I = B[3] * MOC.latarnie * h * h, q = [], klucz = `latarnie|${klasa}|${w.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z || 0}`).join(';')}`;
  const baza = (p) => (teren ? teren.baza(p.x, p.y) : 0);
  let doNast = S / 2;
  for (let i = 0; i + 1 < w.length; i++) {
    const a = w[i], b = w[i + 1], dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy); if (L < 1e-6) continue;
    for (; doNast <= L; doNast += S) {
      const u = doNast / L, z0 = (a.z || 0) + ((b.z || 0) - (a.z || 0)) * u, x = a.x + dx * u, y = a.y + dy * u;
      // pod stropem tunelu (warunek portalu z `przekrojTunelu`) latarni nie ma
      if (Math.min(a.z || 0, b.z || 0) < -0.01) { const A = baza(a), jezdnia = A + (baza(b) - A) * u + z0; if ((teren ? teren.punkt(x, y).z : 0) - jezdnia >= TUNEL.skrajnia + TUNEL.strop) continue; }
      for (const s of [-1, 1]) q.push(x - (dy / L) * t * s, y + (dx / L) * t * s, Math.max(0, z0) + h, 1.5, 0, 0, -1, 42, I * B[0], I * B[1], I * B[2], 0);
    }
    doNast -= L;
  }
  return { klucz, zrodla: Float32Array.from(q) };
}

// ------------------------------------------------------------------------------------------------ miasto w blokach
const f32 = Math.fround, ulamek = (v) => f32(v - Math.floor(v));
/** `hasz31` materiałów na procesorze, w pojedynczej precyzji. */
export function hasz31(x, y, zz) {
  const a = ulamek(f32(x * 0.1031)), b = ulamek(f32(y * 0.1031)), c = ulamek(f32(zz * 0.1031));
  const d = a * f32(c + 31.32) + b * f32(b + 31.32) + c * f32(a + 31.32);
  return ulamek(f32(f32(a + d + b + d) * f32(c + d)));
}
const barwaZCyklu = (t) => { const q = (t - Math.floor(t)) * 4, i = Math.floor(q) % 4, f = q - Math.floor(q); return [0, 1, 2].map((k) => PALETA[i][k] * (1 - f) + PALETA[(i + 1) % 4][k] * f); };
const do565 = ([r, g, b]) => (Math.round(ogr(r, 0, 1) * 31) << 11) | (Math.round(ogr(g, 0, 1) * 63) << 5) | Math.round(ogr(b, 0, 1) * 31);
const nrBloku = (v) => Math.floor((v - X0) / BLOK);
/** Przesunięcie piętra `l` w wysokościach bloku: 0, 1024, 1280, 1344, 1360, 1364. */
export const pietro = (l) => (4096 - (4096 >> (2 * l))) / 3;

export class SwiatloMiasta {
  /** `slotow` — ile bloków mieści pole (domyślnie `SIATKA.SLOTOW`); mniejsze miasto bierze mniej pamięci karty. */
  constructor(slotow = SLOTOW) {
    /** Tabela bloków: slot + 1 albo 0. */
    this.tabela = new Uint32Array(BLOKOW * BLOKOW);
    this.wysokosci = new Uint32Array(slotow * PIETRA);
    this.bloki = new Map();            // nr → { nr, i, j, slot, rzeczy: Set, bryly: brudne wysokości }
    this.rzeczy = new Map();           // klucz → budynek, ciąg latarń albo sama bryła
    this.wolne = Array.from({ length: slotow }, (_, k) => slotow - 1 - k);
    /** Bloki do policzenia: nr → ile razy jeszcze. Dwa razy, bo odbicie bierze światło sąsiadów. */
    this.kolejka = new Map();
    this.porzadek = null; this.uzyc = 0;      // kolejka ułożona od oka, żeby nie sortować jej co klatkę
    this.bryly = new Set();            // bloki, którym trzeba przepisać wysokości
    this.doWyslania = new Set();       // sloty ze zmienionymi wysokościami
    this.zmianaTabeli = false;
    this.brakMiejsca = 0;
  }

  /** `r` — { x, y, obrot, kappa, yF, ziarno, model, okna? — z `swiatloOkien` } albo { zrodla } (gotowe, w metrach miasta). Ten sam klucz zastępuje rzecz. */
  postaw(klucz, r) {
    if (this.rzeczy.has(klucz)) this.zdejmij(klucz);
    const q = { klucz, ...r, ramka: null, zrodla: r.zrodla ?? null, bloki: [] };
    if (r.model) { q.cos = Math.cos(r.obrot || 0); q.sin = Math.sin(r.obrot || 0); q.kappa = r.kappa || 0; q.yF = r.yF || 0; q.ramka = ramkaBudynku(q); q.zrodla = zrodlaWSwiecie(q); }
    let [x0, y0, x1, y1] = q.ramka ? [q.ramka[0] - ZASIEG, q.ramka[1] - ZASIEG, q.ramka[2] + ZASIEG, q.ramka[3] + ZASIEG] : [Infinity, Infinity, -Infinity, -Infinity];
    for (let o = 0; o < q.zrodla.length; o += 12) { const R = q.zrodla[o + 7]; x0 = Math.min(x0, q.zrodla[o] - R); y0 = Math.min(y0, q.zrodla[o + 1] - R); x1 = Math.max(x1, q.zrodla[o] + R); y1 = Math.max(y1, q.zrodla[o + 1] + R); }
    if (!(x1 >= x0)) return;
    this.rzeczy.set(klucz, q);
    for (let j = Math.max(0, nrBloku(y0)); j <= Math.min(BLOKOW - 1, nrBloku(y1)); j++) for (let i = Math.max(0, nrBloku(x0)); i <= Math.min(BLOKOW - 1, nrBloku(x1)); i++) {
      if (!q.ramka && !this.siega(q, i, j)) continue;
      const b = this.blok(i, j); if (!b) continue;
      b.rzeczy.add(q); q.bloki.push(b.nr); this.zabrudz(b, q);
    }
  }
  siega(q, i, j) { for (let o = 0; o < q.zrodla.length; o += 12) if (odBloku(q.zrodla, o, i, j) < q.zrodla[o + 7]) return true; return false; }
  zdejmij(klucz) {
    const q = this.rzeczy.get(klucz); if (!q) return;
    this.rzeczy.delete(klucz);
    for (const nr of q.bloki) {
      const b = this.bloki.get(nr); b.rzeczy.delete(q); this.zabrudz(b, q);
      if (b.rzeczy.size) continue;
      this.bloki.delete(nr); this.kolejka.delete(nr); this.bryly.delete(b); this.doWyslania.delete(b.slot); this.wolne.push(b.slot); this.tabela[nr] = 0; this.zmianaTabeli = true;
    }
  }
  blok(i, j) {
    const nr = j * BLOKOW + i; let b = this.bloki.get(nr);
    if (b) return b;
    if (!this.wolne.length) { this.brakMiejsca++; return null; }
    b = { nr, i, j, slot: this.wolne.pop(), rzeczy: new Set(), gotowy: false };
    this.bryly.add(b);
    this.bloki.set(nr, b); this.tabela[nr] = b.slot + 1; this.zmianaTabeli = true;
    return b;
  }
  zabrudz(b, q) {
    this.kolejka.set(b.nr, 2); this.porzadek = null;
    if (q.ramka && nrBloku(q.ramka[0]) <= b.i && nrBloku(q.ramka[2]) >= b.i && nrBloku(q.ramka[1]) <= b.j && nrBloku(q.ramka[3]) >= b.j) this.bryly.add(b);
  }
  /** Wszystko od nowa (zmiana kierunku Słońca). */
  odNowa(razy = 1) { this.porzadek = null; for (const nr of this.bloki.keys()) this.kolejka.set(nr, Math.max(razy, this.kolejka.get(nr) ?? 0)); }

  /** Wysokości zmienionych bloków, najwyżej `ile` naraz. Światło czeka, aż zostanie zero, bo promień wchodzi też do sąsiadów. */
  odswiezBryly(ile = Infinity) {
    for (const b of this.bryly) { if (ile-- <= 0) break; this.bryly.delete(b); this.wpiszBryly(b); }
    return this.bryly.size;
  }
  wpiszBryly(b) {
    const H = this.wysokosci, o = b.slot * PIETRA, bx = X0 + b.i * BLOK, by = X0 + b.j * BLOK, p = [0, 0];
    H.fill(0, o, o + PIETRA);
    for (const q of b.rzeczy) {
      if (!q.ramka) continue;
      const i0 = Math.max(0, Math.floor((q.ramka[0] - bx) / OCZKO)), i1 = Math.min(KRATEK - 1, Math.floor((q.ramka[2] - bx) / OCZKO));
      const j0 = Math.max(0, Math.floor((q.ramka[1] - by) / OCZKO)), j1 = Math.min(KRATEK - 1, Math.floor((q.ramka[3] - by) / OCZKO));
      const { model: M } = q, barwa = do565(M.barwa) * 65536;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const X = bx + (i + 0.5) * OCZKO - q.x, Y = by + (j + 0.5) * OCZKO - q.y;
        odegnijPunkt(X * q.cos + Y * q.sin, -X * q.sin + Y * q.cos, q.kappa, q.yF, p);
        const a = Math.floor(p[0]) - M.x0, c = Math.floor(p[1]) - M.y0;
        if (a < 0 || c < 0 || a >= M.w || c >= M.h) continue;
        const h = Math.min(65535, Math.round(M.wys[c * M.w + a] * NA_METR)), k = o + j * KRATEK + i;
        if (h > (H[k] & 65535)) H[k] = barwa + h;
      }
    }
    for (let l = 1, bok = KRATEK / 2; l <= 5; l++, bok /= 2) {
      const od = o + pietro(l - 1), d = o + pietro(l), s = bok * 2;
      for (let j = 0; j < bok; j++) for (let i = 0; i < bok; i++) { const k = od + 2 * j * s + 2 * i; H[d + j * bok + i] = Math.max(H[k] & 65535, H[k + 1] & 65535, H[k + s] & 65535, H[k + s + 1] & 65535); }
    }
    this.doWyslania.add(b.slot);
  }

  /** Najbliższe oka bloki z kolejki, najwyżej `ile`, dopóki `zmiesci(liczba źródeł)`. Najpierw te, które czekają na pierwszy przebieg. */
  wez(ile, x, y, zmiesci = () => true) {
    if (!this.porzadek || !this.porzadek.length || ++this.uzyc > 60) {
      this.uzyc = 0;
      this.porzadek = [...this.kolejka].map(([nr, razy]) => { const b = this.bloki.get(nr), dx = X0 + (b.i + 0.5) * BLOK - x, dy = X0 + (b.j + 0.5) * BLOK - y; return [(razy > 1 ? 0 : 1e9) + dx * dx + dy * dy, b]; })
        .sort((p, q) => q[0] - p[0] || q[1].nr - p[1].nr);
    }
    const out = [], P = this.porzadek;
    while (out.length < ile && P.length) {
      const b = P[P.length - 1][1], zrodla = this.zrodlaBloku(b);
      if (!zmiesci(zrodla.length / 12)) break;
      P.pop();
      out.push({ blok: b, zrodla });
      const zostalo = this.kolejka.get(b.nr) - 1;
      if (zostalo > 0) this.kolejka.set(b.nr, zostalo); else this.kolejka.delete(b.nr);
    }
    return out;
  }
  /** Źródła, które sięgają bloku, w metrach miasta. */
  zrodlaBloku(b) {
    const out = [];
    for (const q of b.rzeczy) for (let o = 0; o < q.zrodla.length; o += 12) if (odBloku(q.zrodla, o, b.i, b.j) < q.zrodla[o + 7]) for (let k = 0; k < 12; k++) out.push(q.zrodla[o + k]);
    return out;
  }
  /** Wysokość zabudowy w punkcie [m]. */
  wysokosc(x, y) {
    const i = Math.floor((x - X0) / OCZKO), j = Math.floor((y - X0) / OCZKO), n = BLOKOW * KRATEK;
    if (i < 0 || j < 0 || i >= n || j >= n) return 0;
    const s = this.tabela[(j >> 5) * BLOKOW + (i >> 5)];
    return s ? (this.wysokosci[(s - 1) * PIETRA + (j & 31) * KRATEK + (i & 31)] & 65535) / NA_METR : 0;
  }
}

/**
 * ODBITE SŁOŃCE W CIĄGU DOBY. Słońce sunie, więc jego odbicie od ścian liczy się obiegami: gdy kierunek odejdzie o `kat` stopni, całe
 * miasto dostaje nowy, porcjami od bloków najbliższych oka. Następny obieg rusza dopiero po skończeniu poprzedniego: przewijanie nieba
 * nie robi zaległości, tylko większy krok. Neony i widoczność nieba nie zależą od Słońca i obieg ich nie rusza.
 */
export class ObiegSlonca {
  constructor({ kat = 3, reszta = 0.4 } = {}) {
    this.cosKat = Math.cos(kat * Math.PI / 180); this.cosReszta = Math.cos(reszta * Math.PI / 180); this.kat = kat;
    this.kier = [0, 0, 1]; this.przed = null; this.lista = []; this.stoi = 0; this.zaleglosc = 0; this.naSekunde = 0; this.obiegow = 0;
  }
  /** Kierunek bez obiegu: nic jeszcze nie jest policzone. */
  odRazu(k) { for (let i = 0; i < 3; i++) this.kier[i] = k[i]; }
  /** `k` — kierunek do Słońca, `swieci` — czy odbicie widać, `bloki` — do policzenia, oko (x, y). Zwraca true, gdy rusza nowy obieg. */
  krok(k, dt, swieci, bloki, x, y) {
    const p = this.przed ?? k, cosR = p[0] * k[0] + p[1] * k[1] + p[2] * k[2];
    const predkosc = dt > 0 ? Math.acos(Math.min(1, cosR)) * 180 / Math.PI / dt : 0;
    this.przed = [k[0], k[1], k[2]]; this.stoi = predkosc < 1e-3 ? this.stoi + dt : 0;
    if (this.lista.length || !swieci || k[2] < 0.02) return false;
    const c = this.kier[0] * k[0] + this.kier[1] * k[1] + this.kier[2] * k[2];
    if (c > this.cosKat && !(this.stoi > 0.5 && c < this.cosReszta)) return false;
    this.odRazu(k);
    for (const b of bloki) if (b.gotowy) { const dx = X0 + (b.i + 0.5) * BLOK - x, dy = X0 + (b.j + 0.5) * BLOK - y; this.lista.push([dx * dx + dy * dy, b]); }
    this.lista.sort((a, b) => b[0] - a[0]);
    // koniec obiegu trochę przed następnym krokiem, ale nie wolniej niż w 10 s i nie szybciej niż w sekundę
    this.naSekunde = this.lista.length / Math.max(1, Math.min(10, predkosc > 0 ? 0.7 * this.kat / predkosc : 2));
    this.zaleglosc = 0; this.obiegow++;
    return true;
  }
  /** Bloki na tę klatkę, najwyżej `maks`. `stan(b)`: 1 liczyć, 0 odłożyć na koniec, −1 pominąć (znikł albo i tak czeka na pełne liczenie). */
  wez(dt, maks, stan) {
    const out = [], L = this.lista; if (!L.length) return out;
    this.zaleglosc = Math.min(maks, this.zaleglosc + this.naSekunde * dt);
    const odlozone = [];
    while (out.length < Math.floor(this.zaleglosc) && L.length) { const e = L.pop(), s = stan(e[1]); if (s > 0) out.push(e[1]); else if (s === 0) odlozone.push(e); }
    this.zaleglosc -= out.length;
    if (odlozone.length) L.unshift(...odlozone);
    return out;
  }
}

const odBloku = (Z, o, i, j) => {
  const x = X0 + i * BLOK, y = X0 + j * BLOK, dx = Math.max(x - Z[o], 0, Z[o] - x - BLOK), dy = Math.max(y - Z[o + 1], 0, Z[o + 1] - y - BLOK);
  return Math.sqrt(dx * dx + dy * dy);
};
function ramkaBudynku(q) {
  const M = q.model, r = [Infinity, Infinity, -Infinity, -Infinity], p = [0, 0], n = q.kappa ? 8 : 1;
  if (!M.w) return null;
  for (let a = 0; a <= n; a++) for (const y of [M.y0, M.y0 + M.h]) {
    wygnijPunkt(M.x0 + (M.w * a) / n, y, q.kappa, q.yF, p);
    const X = q.x + p[0] * q.cos - p[1] * q.sin, Y = q.y + p[0] * q.sin + p[1] * q.cos;
    r[0] = Math.min(r[0], X); r[1] = Math.min(r[1], Y); r[2] = Math.max(r[2], X); r[3] = Math.max(r[3], Y);
  }
  return r;
}
function zrodlaWSwiecie(q) {
  const Z = Float32Array.from(q.model.zrodla), p = [0, 0];
  for (let o = 0; o < Z.length; o += 12) {
    const x = Z[o], y = Z[o + 1];
    wygnijKierunek(Z[o + 4], Z[o + 5], q.kappa, x, p); const nx = p[0], ny = p[1];
    wygnijPunkt(x, y, q.kappa, q.yF, p);
    Z[o] = q.x + p[0] * q.cos - p[1] * q.sin; Z[o + 1] = q.y + p[0] * q.sin + p[1] * q.cos;
    Z[o + 4] = nx * q.cos - ny * q.sin; Z[o + 5] = nx * q.sin + ny * q.cos;
    // Sąsiednie szyldy modelu wpadają w jedno źródło, więc barwa jest przybliżona: z haszu miejsca i ziarna egzemplarza.
    if (q.okna !== undefined) {
      const s = Z[o + 11] === 2 ? q.okna : q.okna > 0 ? 1 : 0;
      for (let k = 8; k < 11; k++) Z[o + k] *= s;
      Z[o + 7] = s === 1 ? Z[o + 7] : zasieg(Z[o + 8], Z[o + 9], Z[o + 10]);
    }
    if (Z[o + 11] === 1) { const b = barwaZCyklu(hasz31(Math.round(x), (q.ziarno || 0) * 19, 6.1)); Z[o + 8] *= b[0]; Z[o + 9] *= b[1]; Z[o + 10] *= b[2]; }
  }
  return Z;
}
