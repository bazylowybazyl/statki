// Plan miasta — WYPEŁNIENIA MIĘDZY BUDYNKAMI (prośba użytkownika 2026-12-07: „fillery między budynkami — place,
// chodniki, trawa, place zabaw futurystyczne”). Ziemia między budynkami kwartałów z elementów pierzei (poziomy 1–2,
// `szablonKwartalu`) i stref zabudowanych łukami (`zabudujStrefeLukami`) dostaje nawierzchnie i propy:
//
//  - TRAWNIK pod całym oczkiem kwartału z elementów i pod strefą łuków poziomów 0–2; strefa poziomu 3–4 (wieże
//    w środku) — PŁYTY placu miejskiego. Budynki i chodniki leżą na nim, zostaje zieleń dziedzińców i szczelin,
//  - CHODNIK (fartuch z płyt) wokół każdego elementu pierzei: pod bryłą, `fartuch` m za tyłem i za szczytami, element
//    rzędu wewnętrznego — także przed frontem (front rzędu 0 stoi przy chodniku ulicy); wygięty jak budynek,
//  - MIEJSCA w największych wolnych kołach (odstęp `miejscaOdstep`): PLAC ZABAW (futurystyczny: miękka nawierzchnia
//    z obręczą świetlną, kopuła-geoda, wieża z kapsułą i rurą zjeżdżalni, huśtawka, piaskownica, bujaki-łaziki — propy
//    zestawu `dema/propy-miasta`), PLAC (kamień w pierścieniach, fontanna albo rzeźba świetlna, ławki na łuku,
//    latarnie) albo OGRÓD (altana ze stołem, donice, żywopłot, ogród pionowy) — rodzaj z haszu miejsca,
//  - ŚCIEŻKI z płyt od każdego miejsca do najbliższego chodnika budynku albo brzegu obszaru (ulica),
//  - DRZEWA na wolnej ziemi dalej niż `drzewa.odBudynku` m od budynków, co najmniej `drzewa.odstep` m od siebie.
//
// Wolna ziemia: raster obszaru (oczko kwartału co `h` m, strefa co `hStrefy` m) i dwie mapy odległości euklidesowej
// (`edt`, przekształcenie Felzenszwalba): do najbliższej stopki budynku (`dB`; element gięty — łańcuch `lancuchRzutu`)
// i do brzegu obszaru (`dO`). Kwartał z szablonu liczy się RAZ na szablon (poziom, odmiana) w układzie oczka i stawia
// przez obrót i przesunięcie oczka (rodzaj miejsca — z haszu położenia oczka, więc te same szablony nie są identyczne).
//
// Wynik: nawierzchnie w kawałkach gruntu (`Bufor` — `{ kawalki }` jak `gruntMiasta`, rodzaje `trawnik`, `sciezka`,
// `plac_zabaw`, `plac_kamien` z `przekroje.js`; wysokości `WYPELNIENIA.z` — nad płytą 0,15, kolejno co ≥ 1 cm, bez walki
// o głębię), propy { rodzina, wariant, x, y, z, kat, skala, ziarno } (węzeł zestawu `prop__<rodzina>[-<wariant>]`,
// +X propa = przód, `kat` — obrót wokół pionu) i miejsca { rodzaj, x, y, r }. Czysty JS (przeglądarka i Node), bez
// three, DOM i Math.random.

import { Bufor } from './grunt/bufor.js';
import { R } from './grunt/przekroje.js';
import { naWielokaty, naTrojkaty, ramkaKsztaltu } from './ksztalty.js';
import { lancuchRzutu, wygnijDoSwiata } from './giecieBudynkow.js';
import { KATALOG_STREF } from './zabudowaStrefy.js';
import { osiePlanu } from './zapytaniaPlanu.js';
import { LASY, gatunekObszaru, drzewoGatunku, krzewyZagajnikow } from './lasy.js';

const z = (o) => Object.freeze(o);

/** Nastawy [m]. */
export const WYPELNIENIA = z({
  h: 1,                          // raster oczka kwartału
  hStrefy: 2.5,                  // raster strefy łuków
  fartuch: 3,                    // chodnik za tyłem i szczytami (i przed frontem rzędu wewnętrznego) elementu pierzei
  krokLuku: 0.1,                 // kąt [rad] na odcinek wygiętego chodnika
  // wysokości nawierzchni nad płytą (0,15): kolejno, ≥ 1 cm odstępu (fartuchy sąsiadów na trzech poziomach)
  z: z({ trawnik: 0.17, rabata: 0.175, plac: 0.18, droga: 0.19, fartuch: 0.2, boisko: 0.225, zabawa: 0.235 }),
  zabawa: z({ minR: 7.5, maxR: 11, odBudynku: 2.5 }),
  plac: z({ minR: 14, maxR: 20, odBudynku: 3 }),
  ogrod: z({ maxR: 7 }),
  // BOISKO (prostokąt z liniami, barierki wzdłuż dłuższych boków, latarnie, ławki): wymiary [dł., szer.] od największego,
  // które mieści się w wolnym kole (pół przekątnej ≤ d − zapas); oś dłuższa wzdłuż najbliższej ściany
  boisko: z({ zapas: 1.6, rozmiary: z([z([26, 14]), z([20, 11]), z([16, 9])]) }),
  miejscaOdstep: 42,             // najmniejszy odstęp miejsc (środków) w jednym obszarze
  miejscNaStrefe: 9,
  miejscNaKwartal: 4,
  // KĄCIKI w resztkach wolnej ziemi (zagęszczenie, prośba użytkownika 2026-12-07 „mocniej zagęścić … napaćkać różnych
  // innych rzeczy”): mała płyta z zestawem propów (stolik, automaty, kiosk, lądowisko drona, ładowarka, recykling,
  // technika, tablica, ogródek, pomnik, mały plac zabaw, skwer z ławkami); promień z wolnej ziemi, odstęp, gęstość
  kacik: z({ minR: 2.3, maxR: 5, odstep: 11, naPole: 300 }),
  // MEBLE na chodnikach przy budynkach (za tyłem, przed frontem rzędu wewnętrznego): co `krok` m, `odSciany` od ściany
  meble: z({ krok: 8, odSciany: 2.2, odSzczytu: 2.5, przerwa: 0.25 }),
  // LUDZIE na ścieżkach: jedna osoba na `naSciezke` m
  ludzie: z({ naSciezke: 14 }),
  // RABATY kwiatowe na trawniku (koła rabat — wzór gruntu `rabata`: kwiaty w czterech motywach barw, nocą lekko
  // świecą): odstęp, gęstość, promień, część wokół drzew (drzewo w rabacie)
  //   (`przyDrodze` — tylko w tylu metrach od ścieżki albo obręczy miejsca; parki: rzadziej i tylko przy alejkach)
  rabaty: z({ odstep: 5, naPole: 110, rMin: 1.1, rMax: 2.1, wokolDrzew: 0.35, motywy: 4, przyDrodze: 0 }),
  // widok od kamery: miejsce z wolnym przedpolem w stronę kamery (pochylona 40°, północ u góry — kamera od południa)
  // wygrywa z ciaśniejszym — budynek przed miejscem zasłania je w kadrze; ocena = min(d, dMaks) + waga · przedpole
  // (nagroda do `maks` m — tyle ziemi za budynkiem ~26 m zasłania kamera pochylona 40°: 0,84 · wysokość)
  przedpole: z({ waga: 0.45, maks: 22, dMaks: 16 }),
  sciezka: z({ szer: 2.4, ile: 3, maksDl: 70, odstepKata: 1.2 }),
  drzewa: z({ odstep: 7, odBudynku: 4, odBrzegu: 4.2, naPole: 150, siatka: 3.5, odMiejsca: 2.5, odSciezki: 3 }),
  // PARKI planu (działki `park`): więcej miejsc (pole / `naMiejsce`, 2–6), pierwsze — plac, gęstsze drzewa
  //   (zagajniki: drzewa tylko tam, gdzie szum wartości w skali `kepy.skala` m przekracza próg — reszta to łąka)
  park: z({ h: 3, naMiejsce: 15000, sciezkaMaks: 140, drzewa: z({ naPole: 150, odstep: 7.5, odBrzegu: 4, kepy: z({ skala: 60, prog: 0.5 }) }),
    // z gatunkami drzew (`gatunki` — lasy): zagajniki gęstsze, krzewy na ich skraju (szum zagajnika tuż pod progiem)
    // i podszyt w środku; siatka kandydatów krzewów [m], prawdopodobieństwa, pień drzewa ≥ `odDrzewa` od krzewu
    las: z({ odstep: 6, naPole: 70, krzewy: z({ siatka: 3, skraj: 0.1, pSkraj: 0.45, podszyt: 0.06, pPodszyt: 0.1, odDrzewa: 1.6 }) }) }),
  // WYSPY ROND: pomnik (rzeźba świetlna w skali) na kamiennym kole i pierścienie drzew
  wyspa: z({ minPol: 14, odBrzegu: 4, odstepDrzew: 9 }),
  // nocne plamy światła miejsc (barwa liniowa × moc; materiał gruntu: plama okrągła wokół środka, promień ≈ r)
  noc: z({ zabawa: z([0.13, 0.15, 0.17]), plac: z([0.16, 0.13, 0.09]), ogrod: z([0.14, 0.11, 0.075]), boisko: z([0.12, 0.14, 0.17]), kacik: z([0.15, 0.12, 0.08]) })
});

/**
 * Rzut propów przy gruncie [x0, y0, x1, y1] w układzie propa (+X przód; z manifestu `propy-neon.json`, latarnie
 * i drzewa — sama stopa / pień z otoczeniem). Strona może podać katalog z manifestu (`katalogPropow`).
 */
export const RZUTY_PROPOW = z({
  kopula: z([-2.48, -2.6, 2.48, 2.6]), zjezdzalnia: z([-2.1, -2.02, 4.77, 2.02]), hustawka: z([-0.44, -2.5, 0.68, 2.5]),
  piaskownica: z([-2.1, -1.96, 2.1, 1.93]), bujak: z([-0.5, -0.26, 0.5, 0.26]), lawka: z([-0.35, -1, 0.27, 1]),
  latarnia_halo: z([-0.3, -0.35, 0.3, 0.35]), kosz: z([-0.31, -0.31, 0.31, 0.31]), fontanna: z([-3.5, -3.5, 3.5, 3.5]),
  rzezba: z([-1.2, -1.2, 1.2, 1.2]), altana: z([-2.1, -3.2, 2.5, 3.2]), stol: z([-1.33, -1.52, 1.33, 0.88]),
  donica: z([-1.1, -1.1, 1.34, 1.1]), zywoplot: z([-0.48, -2, 0.46, 2]), ogrod_pionowy: z([-0.62, -0.62, 0.62, 0.63]),
  czlowiek: z([-0.25, -0.27, 0.33, 0.27]), drzewo: z([-1.5, -1.5, 1.5, 1.5]),
  automat: z([-0.37, -0.6, 0.37, 0.6]), kiosk: z([-1.33, -1.85, 2.16, 1.85]), ladowisko: z([-4.44, -4.44, 4.44, 4.44]),
  dron: z([-0.96, -0.94, 0.96, 0.94]), stacja_ladowania: z([-1.05, -2.65, 1.35, 2.65]), robot: z([-0.46, -0.33, 0.46, 0.33]),
  sortownia: z([-0.78, -2.36, 0.72, 2.46]), wywietrznik: z([-1.12, -1.07, 1.12, 1.07]), maszt: z([-0.45, -0.45, 0.45, 0.45]),
  tablica: z([-0.2, -0.56, 0.2, 0.56]), lampa_niska: z([-0.1, -0.1, 0.1, 0.1]), slupek: z([-0.14, -0.12, 0.14, 0.12]),
  barierka: z([-0.04, -1, 0.04, 1]), hydrant: z([-0.2, -0.26, 0.22, 0.26]), latarnia: z([-0.35, -0.35, 0.35, 0.35])
});
/** Rodziny, których rzut liczy się stopą przy gruncie (ramię latarni, korona drzewa) — nie z manifestu. */
const RZUT_PRZY_GRUNCIE = new Set(['latarnia_halo', 'latarnia', 'maszt', 'drzewo']);

/**
 * Katalog rzutów z manifestu zestawu propów ({ propy: [{ rodzina, wariant, rzut: { min, max } }] }) — rzut wariantu
 * o najniższym numerze; rodziny spoza manifestu i stopy przy gruncie — z `RZUTY_PROPOW`.
 */
export function katalogPropow(manifest) {
  const out = { ...RZUTY_PROPOW };
  const wg = new Map();
  for (const p of manifest?.propy || []) {
    if (!p?.rodzina || !p.rzut?.min || !p.rzut?.max || RZUT_PRZY_GRUNCIE.has(p.rodzina)) continue;
    const w = wg.get(p.rodzina);
    if (w && (w.wariant || 0) <= (p.wariant || 0)) continue;
    wg.set(p.rodzina, p);
  }
  for (const [r, p] of wg) out[r] = z([p.rzut.min[0], p.rzut.min[1], p.rzut.max[0], p.rzut.max[1]]);
  return z(out);
}

// ------------------------------------------------------------------------------------------------ hasz

function h01(z0, a = 0, b = 0, c = 0) {
  let h = Math.imul((z0 | 0) ^ 0x9e3779b1, 0x85ebca77);
  h ^= Math.imul(a | 0, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f);
  h ^= Math.imul(b | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 13), 0x9e3779b1);
  h ^= Math.imul(c | 0, 0x85ebca77); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Szum wartości 2D (gładki, z haszu węzłów kratki) w punkcie (x, y) [komórki]: 0…1. */
function szumWart(z0, x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h01(z0, xi, yi), b = h01(z0, xi + 1, yi), c = h01(z0, xi, yi + 1), d = h01(z0, xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const r2 = (v) => Math.round(v * 100) / 100;
const r4 = (v) => Math.round(v * 1e4) / 1e4;

// ------------------------------------------------------------------------------------------------ raster

/**
 * Przekształcenie odległościowe (euklidesowe, dokładne — Felzenszwalb, Huttenlocher): `zajete` (Uint8Array W · H,
 * ≠ 0 — komórka zajęta) → odległość każdej komórki do najbliższej zajętej [komórki]; zajęta — 0, brak zajętych — 1e10.
 */
export function edt(zajete, W, H) {
  // float32 wystarcza: kwadraty odległości to liczby całkowite ≤ W² + H² (< 2^24 dla rastrów do ~2800 komórek boku)
  const INF = 1e20, N = Math.max(W, H);
  const f = new Float32Array(N), d = new Float32Array(N), v = new Int32Array(N), zz = new Float32Array(N + 1);
  const D = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) D[i] = zajete[i] ? 0 : INF;
  const przejscie = (n) => {
    let k = 0; v[0] = 0; zz[0] = -INF; zz[1] = INF;
    for (let q = 1; q < n; q++) {
      const fq = f[q] + q * q;
      let vk = v[k], s = (fq - (f[vk] + vk * vk)) / (2 * (q - vk));
      while (s <= zz[k]) { k--; vk = v[k]; s = (fq - (f[vk] + vk * vk)) / (2 * (q - vk)); }
      k++; v[k] = q; zz[k] = s; zz[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (zz[k + 1] < q) k++; const vk = v[k]; d[q] = (q - vk) * (q - vk) + f[vk]; }
  };
  for (let x = 0; x < W; x++) {
    let pusta = true;
    for (let y = 0, o = x; y < H; y++, o += W) { f[y] = D[o]; if (f[y] === 0) pusta = false; }
    if (pusta) continue;             // kolumna bez zajętych — zostaje INF (drugie przejście ją wypełni)
    przejscie(H);
    for (let y = 0, o = x; y < H; y++, o += W) D[o] = d[y];
  }
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) f[x] = D[o + x];
    przejscie(W);
    for (let x = 0; x < W; x++) D[o + x] = d[x] >= INF * 0.5 ? 1e10 : Math.sqrt(d[x]);
  }
  return D;
}

/**
 * Pierścienie [[x, y] …] (parzysto-nieparzyście): komórki o środku wewnątrz dostają w `maska` wartość `wart`. Przecięcia
 * krawędzi ze środkami wierszy zbierane krawędź po krawędzi (koszt ~ obwód / h + komórki, nie krawędzie × wiersze).
 */
function wypelnijPierscienie(r, maska, pierscienie, wart) {
  const wiersze = Array.from({ length: r.H }, () => []);
  for (const p of pierscienie) {
    for (let k = 0, n = p.length; k < n; k++) {
      const a = p[k], b = p[(k + 1) % n];
      if (a[1] === b[1]) continue;
      const ylo = Math.min(a[1], b[1]), yhi = Math.max(a[1], b[1]);
      // wiersze o środku yc w [ylo, yhi) — ta sama reguła co (a.y > yc) !== (b.y > yc)
      const j0 = Math.max(0, Math.ceil((ylo - r.y0) / r.h - 0.5)), j1 = Math.min(r.H - 1, Math.ceil((yhi - r.y0) / r.h - 0.5) - 1);
      for (let j = j0; j <= j1; j++) {
        const yc = r.y0 + (j + 0.5) * r.h;
        if ((a[1] > yc) === (b[1] > yc)) continue;
        wiersze[j].push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
  }
  for (let j = 0; j < r.H; j++) {
    const xs = wiersze[j];
    if (xs.length < 2) continue;
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - r.x0) / r.h - 0.5)), i1 = Math.min(r.W - 1, Math.floor((xs[k + 1] - r.x0) / r.h - 0.5));
      for (let i = i0; i <= i1; i++) maska[j * r.W + i] = wart;
    }
  }
}

/**
 * Czworokąt wypukły (cztery [x, y], kolejność dowolna) zajmuje w `maska` komórki o środku w czworokącie odsuniętym
 * na zewnątrz o `zapas` [m] (zapas ≈ pół przekątnej komórki: zajęta jest każda komórka, której dotyka budynek — mapa
 * odległości nie przeszacowuje odległości do ściany).
 */
function zajmijCzworokat(r, maska, q, zapas = 0) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of q) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  x0 -= zapas; y0 -= zapas; x1 += zapas; y1 += zapas;
  const dl = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4]; dl[k] = Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const i0 = Math.max(0, Math.floor((x0 - r.x0) / r.h)), i1 = Math.min(r.W - 1, Math.floor((x1 - r.x0) / r.h));
  const j0 = Math.max(0, Math.floor((y0 - r.y0) / r.h)), j1 = Math.min(r.H - 1, Math.floor((y1 - r.y0) / r.h));
  let pole = 0;
  for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4]; pole += a[0] * b[1] - b[0] * a[1]; }
  const zn = pole >= 0 ? 1 : -1;
  for (let j = j0; j <= j1; j++) {
    const yc = r.y0 + (j + 0.5) * r.h;
    for (let i = i0; i <= i1; i++) {
      const xc = r.x0 + (i + 0.5) * r.h;
      let w = true;
      for (let k = 0; k < 4 && w; k++) {
        const a = q[k], b = q[(k + 1) % 4];
        if (zn * ((b[0] - a[0]) * (yc - a[1]) - (b[1] - a[1]) * (xc - a[0])) < -zapas * dl[k] - 1e-9) w = false;
      }
      if (w) maska[j * r.W + i] = 1;
    }
  }
}

/**
 * Odległość [m] punktu do najbliższej stopki budynku (czworokąty wypukłe), w budynku 0. Dokładna: mapa `dB` ma kratkę
 * `h`, a zajęte komórki zapas ~0,7 · h, więc pas przy ścianie węższy niż ~1,2 · h jest w niej raz wolny, raz zajęty,
 * zależnie od położenia obszaru względem kratki.
 */
export function odlegloscOdStopek(stopki, x, y) {
  let naj = Infinity;
  for (const q of stopki) {
    // ramka czworokąta dalej niż dotychczasowy najbliższy: nie zmieni wyniku
    const [a, b, c, e] = q, rx = Math.max(Math.min(a[0], b[0], c[0], e[0]) - x, 0, x - Math.max(a[0], b[0], c[0], e[0])), ry = Math.max(Math.min(a[1], b[1], c[1], e[1]) - y, 0, y - Math.max(a[1], b[1], c[1], e[1]));
    if (rx * rx + ry * ry >= naj * naj) continue;
    let plus = false, minus = false;
    for (let k = 0; k < 4; k++) {
      const a = q[k], b = q[(k + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1], px = x - a[0], py = y - a[1];
      const il = ex * py - ey * px;
      if (il > 0) plus = true; else if (il < 0) minus = true;
      const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey || 1)));
      const dx = px - ex * t, dy = py - ey * t;
      naj = Math.min(naj, Math.sqrt(dx * dx + dy * dy));
    }
    if (!(plus && minus)) return 0;
  }
  return naj;
}

/**
 * Stopki budynku jako czworokąty wypukłe (świat albo układ oczka): element gięty — łańcuch `lancuchRzutu` (front
 * na y = yF, głębokość gl), reszta — prostokąt `dl` × `gl` w obrocie. b = { x, y, obrot, dl, gl, luk?: { kappa, yF,
 * xMin, xMax } }.
 */
export function stopkiBudynku(b, krok = 4) {
  if (b.luk) return lancuchRzutu({ x: b.x, y: b.y, obrot: b.obrot, kappa: b.luk.kappa, yF: b.luk.yF, xMin: b.luk.xMin, xMax: b.luk.xMax, gl: b.gl }, krok);
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot), hx = b.dl / 2, hy = b.gl / 2;
  return [[[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([u, v]) => [b.x + u * c - v * s, b.y + u * s + v * c])];
}

/**
 * Wolna ziemia obszaru: raster (obszar — `pierscienie` albo prostokąt `prost` = { dl, gl } wokół (0, 0)) z pasem
 * jednej komórki poza obszarem, budynki (`stopki` — czworokąty). Wynik: { x0, y0, h, W, H, dB, dO, d } — odległość
 * [m] środka komórki do stopki budynku (`dB`), do brzegu obszaru (`dO`) i mniejsza z nich (`d`); `stopki` — z wejścia
 * (dokładna odległość: `odlegloscOdStopek`).
 */
export function wolnaZiemia({ pierscienie = null, prost = null, stopki, h }) {
  let x0, y0, x1, y1;
  if (prost) { x0 = -prost.dl / 2; x1 = prost.dl / 2; y0 = -prost.gl / 2; y1 = prost.gl / 2; } else {
    x0 = Infinity; y0 = Infinity; x1 = -Infinity; y1 = -Infinity;
    for (const p of pierscienie) for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
  }
  x0 -= h; y0 -= h; x1 += h; y1 += h;
  const W = Math.max(1, Math.ceil((x1 - x0) / h)), H = Math.max(1, Math.ceil((y1 - y0) / h));
  const r = { x0, y0, h, W, H };
  const poza = new Uint8Array(W * H).fill(1);
  if (prost) {
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const xc = x0 + (i + 0.5) * h, yc = y0 + (j + 0.5) * h;
      if (Math.abs(xc) <= prost.dl / 2 && Math.abs(yc) <= prost.gl / 2) poza[j * W + i] = 0;
    }
  } else wypelnijPierscienie(r, poza, pierscienie, 0);
  const bud = new Uint8Array(W * H);
  for (const q of stopki) zajmijCzworokat(r, bud, q, h * 0.71);
  const dB = edt(bud, W, H), dO = edt(poza, W, H);
  const d = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { dB[i] *= h; dO[i] *= h; d[i] = Math.min(dB[i], dO[i]); }
  return { x0, y0, h, W, H, dB, dO, d, stopki };
}

/** Wartość mapy (`wz.d` / `dB` / `dO`) w punkcie (najbliższa komórka; poza rastrem — 0). */
export function probka(wz, mapa, x, y) {
  const i = Math.floor((x - wz.x0) / wz.h), j = Math.floor((y - wz.y0) / wz.h);
  if (i < 0 || j < 0 || i >= wz.W || j >= wz.H) return 0;
  return mapa[j * wz.W + i];
}

// ------------------------------------------------------------------------------------------------ miejsca, ścieżki, drzewa

/**
 * Przedpole koła (środek x, y, promień r) w stronę `kier` [kx, ky] (od miejsca do kamery na gruncie): wolna ziemia
 * od obręczy do pierwszego budynku [m], najwyżej `maks`; brzeg obszaru (ulica) — wolne do końca.
 */
export function przedpole(wz, x, y, r, kier, maks = WYPELNIENIA.przedpole.maks) {
  for (let t = 0; t <= maks; t += wz.h) {
    const px = x + kier[0] * (r + t), py = y + kier[1] * (r + t);
    if (probka(wz, wz.dO, px, py) <= 0.5) return maks;
    if (probka(wz, wz.dB, px, py) <= 0.5) return t;
  }
  return maks;
}

/**
 * Wolne koła na miejsca: do `ile` środków co najmniej `odstep` od siebie, promień wolnej ziemi ≥ `minR`. Bez `kamera`
 * — największe koła (maksima lokalne `d`, malejąco); z `kamera` [kx, ky] (kierunek od miejsca do kamery) — ocena
 * min(d, dMaks) + waga · przedpole (co druga komórka): miejsce, którego nie zasłania budynek od strony kamery, wygrywa
 * z większym, a zasłoniętym. Wynik: [{ x, y, d }] w układzie rastra.
 */
export function miejscaWolnego(wz, { ile = 1, minR = WYPELNIENIA.zabawa.minR, odstep = WYPELNIENIA.miejscaOdstep, kamera = null, P = WYPELNIENIA } = {}) {
  const { W, H, h, d } = wz;
  const kand = [];
  if (kamera) {
    const Q = P.przedpole;
    for (let j = 1; j < H - 1; j += 2) for (let i = 1; i < W - 1; i += 2) {
      const v = d[j * W + i];
      if (v < minR) continue;
      const x = wz.x0 + (i + 0.5) * h, y = wz.y0 + (j + 0.5) * h;
      // + 0,02 · d: przy remisie (otwarta ziemia, np. park) większe koło — miejsca od środka, nie pod brzegiem
      kand.push([Math.min(v, Q.dMaks) + Q.waga * przedpole(wz, x, y, v - P.zabawa.odBudynku, kamera, Q.maks) + 0.02 * v, i, j, v]);
    }
  } else {
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const v = d[j * W + i];
      if (v < minR) continue;
      let maks = true;
      for (let b = -1; b <= 1 && maks; b++) for (let a = -1; a <= 1; a++) if ((a || b) && d[(j + b) * W + i + a] > v) { maks = false; break; }
      if (maks) kand.push([v, i, j, v]);
    }
  }
  kand.sort((p, q) => q[0] - p[0] || p[2] - q[2] || p[1] - q[1]);
  const out = [];
  for (const [, i, j, v] of kand) {
    if (out.length >= ile) break;
    const x = wz.x0 + (i + 0.5) * h, y = wz.y0 + (j + 0.5) * h;
    if (out.some((m) => Math.hypot(m.x - x, m.y - y) < odstep)) continue;
    out.push({ x, y, d: v });
  }
  return out;
}

function odlOdcinka(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
  const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / L2)) : 0;
  return Math.hypot(px - x0 - t * dx, py - y0 - t * dy);
}

/**
 * Ścieżki z miejsca (koło x, y, r): promienie co 15° od obręczy w stronę najbliższego chodnika budynku (`dB` ≤ fartuch
 * + 0,3) albo brzegu obszaru (`dO` ≤ 0,5 — chodnik ulicy); najkrótsze, rozchylone o ≥ `odstepKata`, najwyżej `ile`,
 * bez przecięcia innych miejsc (`inne`). Wynik: [{ x0, y0, x1, y1 }].
 */
export function sciezkiMiejsca(wz, m, { inne = [], P = WYPELNIENIA } = {}) {
  const S = P.sciezka, kand = [];
  const n = 24, krok = wz.h * 0.5;
  for (let k = 0; k < n; k++) {
    const a = (2 * Math.PI * k) / n + 0.13, ux = Math.cos(a), uy = Math.sin(a);
    let koniec = -1;
    for (let t = m.r; t <= m.r + S.maksDl; t += krok) {
      const x = m.x + ux * t, y = m.y + uy * t;
      const dB = probka(wz, wz.dB, x, y), dO = probka(wz, wz.dO, x, y);
      if (dB <= P.fartuch + 0.3) { koniec = t; break; }
      if (dO <= 0.5) { koniec = t + 0.5; break; }
      if (dB < S.szer / 2 + 0.2) break;
    }
    if (koniec < m.r + 1) continue;
    const x0 = m.x + ux * m.r, y0 = m.y + uy * m.r, x1 = m.x + ux * koniec, y1 = m.y + uy * koniec;
    if (inne.some((q) => odlOdcinka(q.x, q.y, x0, y0, x1, y1) < q.r + S.szer / 2)) continue;
    kand.push({ a, L: koniec - m.r, x0, y0, x1, y1 });
  }
  kand.sort((p, q) => p.L - q.L || p.a - q.a);
  const out = [];
  for (const c of kand) {
    if (out.length >= S.ile) break;
    if (out.some((o) => { let da = Math.abs(o.a - c.a) % (2 * Math.PI); if (da > Math.PI) da = 2 * Math.PI - da; return da < S.odstepKata; })) continue;
    out.push(c);
  }
  return out.map((c) => ({ x0: r2(c.x0), y0: r2(c.y0), x1: r2(c.x1), y1: r2(c.y1) }));
}

/**
 * Drzewa na wolnej ziemi: siatka co `siatka` m z rozrzutem z haszu, `dB` ≥ odBudynku, `dO` ≥ odBrzegu, poza kołami
 * miejsc i pasami ścieżek, odstęp ≥ `odstep`, najwyżej wolne pole / `naPole`; z `kepy` — tylko w zagajnikach (szum
 * wartości ≥ próg); `wolnyPunkt(x, y)` — dodatkowy test (rejestr kącików i mebli). `dokladnie` — sieje też w pasach węższych niż cztery
 * kratki: gdzie kratka nie daje pewności, odległość do stopki liczy się dokładnie, a drzewo dostaje `korona`, największy promień
 * na to miejsce (osiedla z drogami). Wynik: [{ x, y, wariant, skala, ziarno, korona? }].
 */
export function drzewaWolnego(wz, { ziarno = 0, miejsca = [], sciezki = [], wolnyPunkt = null, P = WYPELNIENIA } = {}) {
  const D = P.drzewa, { W, H, h } = wz;
  // mapa odległości różni się od prawdziwej o ≤ 0,71 · h (komórki budynku z zapasem pół przekątnej) — pień ≥ odBudynku
  const pewne = D.odBudynku + 0.71 * h, prog = D.dokladnie ? Math.min(pewne, 0.99 * h) : pewne;
  const ok = (k) => wz.dB[k] >= prog && wz.dO[k] >= D.odBrzegu;
  let wolne = 0;
  for (let k = 0; k < W * H; k++) if (ok(k)) wolne++;
  const maks = Math.floor((wolne * h * h) / D.naPole);
  const S = Math.max(1, Math.ceil(D.siatka / h - 0.25));
  const kand = [];
  for (let j = 0; j < H; j += S) for (let i = 0; i < W; i += S) {
    const ii = Math.min(W - 1, i + Math.floor(h01(ziarno, 41, i, j) * S)), jj = Math.min(H - 1, j + Math.floor(h01(ziarno, 42, i, j) * S));
    if (!ok(jj * W + ii)) continue;
    kand.push([h01(ziarno, 43, ii, jj), ii, jj]);
  }
  kand.sort((p, q) => p[0] - q[0] || p[2] - q[2] || p[1] - q[1]);
  const out = [], kratka = new Map();
  for (const [, i, j] of kand) {
    if (out.length >= maks) break;
    const x = wz.x0 + (i + 0.5) * h, y = wz.y0 + (j + 0.5) * h;
    // od najtańszych: zagajnik, odstęp od drzew (kratka), koła miejsc, pasy ścieżek
    if (D.kepy && szumWart(ziarno + 91, x / D.kepy.skala, y / D.kepy.skala) < D.kepy.prog) continue;
    const cx = Math.floor(x / D.odstep), cy = Math.floor(y / D.odstep);
    let blisko = false;
    for (let b = -1; b <= 1 && !blisko; b++) for (let a = -1; a <= 1 && !blisko; a++) {
      for (const t of kratka.get((cx + a) * 65536 + (cy + b)) || []) if (Math.hypot(t.x - x, t.y - y) < D.odstep) { blisko = true; break; }
    }
    if (blisko) continue;
    if (miejsca.some((m) => Math.hypot(m.x - x, m.y - y) < m.r + D.odMiejsca)) continue;
    if (sciezki.some((s) => odlOdcinka(x, y, s.x0, s.y0, s.x1, s.y1) < P.sciezka.szer / 2 + D.odSciezki)) continue;
    if (wolnyPunkt && !wolnyPunkt(x, y)) continue;
    const ciasno = wz.dB[j * W + i] < pewne ? odlegloscOdStopek(wz.stopki, x, y) : Infinity;
    if (ciasno < D.odBudynku) continue;
    const t = { x: r2(x), y: r2(y), wariant: 1 + Math.floor(h01(ziarno, 44, i, j) * 3), skala: r4(0.88 + 0.27 * h01(ziarno, 45, i, j)), ziarno: r4(h01(ziarno, 46, i, j)) };
    if (ciasno < Infinity) t.korona = r2(ciasno + 0.8);
    out.push(t);
    const kk = cx * 65536 + cy;
    if (!kratka.has(kk)) kratka.set(kk, []);
    kratka.get(kk).push(t);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ zestawy propów

/**
 * Stawiacz propów miejsca: prop o rzucie z katalogu (`kat`) stawiany tak, by ŚRODEK jego rzutu wypadł w (px, py)
 * (kotwica przesunięta o obrócony środek rzutu; `kotwica: true` — (px, py) to sama kotwica, np. ławka na łuku wokół
 * fontanny), bez nachodzenia kół rzutów (+ `zapas`); `test: false` — bez sprawdzania (stół w altanie). `daj` zwraca
 * false, gdy miejsce zajęte.
 */
function stawiacz(kat, zz, ziarno) {
  const out = [], kola = [];
  const rzut = (rodzina) => kat?.[rodzina] || RZUTY_PROPOW[rodzina] || [-0.5, -0.5, 0.5, 0.5];
  const daj = (rodzina, wariant, px, py, k, { skala = 1, test = true, zapas = 0.5, kotwica = false } = {}) => {
    const q = rzut(rodzina);
    const cx = ((q[0] + q[2]) / 2) * skala, cy = ((q[1] + q[3]) / 2) * skala;
    const pr = (Math.hypot(q[2] - q[0], q[3] - q[1]) / 2) * skala;
    const c = Math.cos(k), s = Math.sin(k);
    const ax = kotwica ? px : px - (cx * c - cy * s), ay = kotwica ? py : py - (cx * s + cy * c);
    const sx = ax + cx * c - cy * s, sy = ay + cx * s + cy * c;
    if (test && kola.some((o) => Math.hypot(o[0] - sx, o[1] - sy) < o[2] + pr + zapas)) return false;
    out.push({ rodzina, wariant, x: r2(ax), y: r2(ay), z: zz, kat: r4(k), skala: r4(skala), ziarno: r4(h01(ziarno, out.length, 77)) });
    if (test) kola.push([sx, sy, pr]);
    return true;
  };
  const promien = (rodzina) => { const q = rzut(rodzina); return Math.hypot(q[2] - q[0], q[3] - q[1]) / 2; };
  return { out, daj, promien };
}

/**
 * FUTURYSTYCZNY PLAC ZABAW w kole (x, y, r) na nawierzchni na wysokości `zz`: urządzenie główne w środku (kopuła-geoda
 * do wspinania albo wieża z kapsułą i rurą zjeżdżalni), na pierścieniu huśtawki, piaskownica i bujaki-łaziki (koło
 * r ≥ 9 — siedem miejsc, mniejsze — pięć), na obrzeżu (za obręczą, na trawie) ławki przodem do środka, dwie latarnie
 * z pierścieniem światła, kosz; 2–3 osoby dla skali. Wynik — propy w układzie wejścia.
 */
export function propyPlacuZabaw(x, y, r, ziarno, kat = null, zz = WYPELNIENIA.z.zabawa) {
  const { out, daj, promien } = stawiacz(kat, zz, ziarno);
  const a0 = h01(ziarno, 1) * 2 * Math.PI;
  const glowne = r >= 8 && h01(ziarno, 2) < 0.5 ? 'zjezdzalnia' : 'kopula';
  if (r >= 5.5) daj(glowne, 0, x, y, a0, { zapas: 0.8 }); else daj('piaskownica', 0, x, y, a0);
  // pierścień: miejsca co 2π / n, każde urządzenie tak daleko od środka, jak się mieści (bez pustej połowy koła)
  const pier = r >= 9 ? ['hustawka', 'bujak', 'piaskownica', 'bujak', 'hustawka', 'bujak', 'bujak'] : ['hustawka', 'bujak', 'piaskownica', 'bujak', 'bujak'];
  const n = pier.length, rg = promien(glowne);
  for (let k = 0; k < n; k++) {
    const a = a0 + Math.PI / n + (2 * Math.PI * k) / n;
    const rodzina = pier[k], pr = promien(rodzina);
    const rr = Math.min(r - 0.45 - pr, Math.max(r * 0.62, rg + 1 + pr));
    if (rr < rg + 0.6 + pr) continue;
    // huśtawka stycznie do pierścienia, reszta przodem do środka
    daj(rodzina, 0, x + rr * Math.cos(a), y + rr * Math.sin(a), rodzina === 'hustawka' ? a + Math.PI / 2 : a + Math.PI);
  }
  // obrzeże: ławki do środka, latarnie z pierścieniem światła, kosz (za obręczą — na trawie, z = trawnik)
  const zt = WYPELNIENIA.z.trawnik;
  const nLawek = r >= 9 ? 3 : 2;
  for (let k = 0; k < nLawek; k++) {
    const a = a0 + (2 * Math.PI * (k + 0.5)) / nLawek;
    if (daj('lawka', 0, x + (r + 0.9) * Math.cos(a), y + (r + 0.9) * Math.sin(a), a + Math.PI, { zapas: 0.2 })) out[out.length - 1].z = zt;
  }
  for (let k = 0; k < 2; k++) {
    const a = a0 + Math.PI * k + 0.45;
    if (daj('latarnia_halo', 0, x + (r + 0.8) * Math.cos(a), y + (r + 0.8) * Math.sin(a), a + Math.PI, { zapas: 0.2 })) out[out.length - 1].z = zt;
  }
  if (daj('kosz', 0, x + (r + 0.8) * Math.cos(a0 - 0.55), y + (r + 0.8) * Math.sin(a0 - 0.55), a0, { zapas: 0.2 })) out[out.length - 1].z = zt;
  // ludzie (miara skali): 2–3 w kole, poza urządzeniami
  const nLudzi = 2 + Math.floor(h01(ziarno, 9) * 2);
  for (let k = 0, proby = 0; k < nLudzi && proby < 16; proby++) {
    const a = h01(ziarno, 10, proby) * 2 * Math.PI, rp = (0.35 + 0.55 * h01(ziarno, 11, proby)) * r;
    if (daj('czlowiek', 1 + Math.floor(h01(ziarno, 12, proby) * 4), x + rp * Math.cos(a), y + rp * Math.sin(a), h01(ziarno, 13, proby) * 2 * Math.PI, { zapas: 0.3 })) k++;
  }
  return out;
}

/**
 * PLAC w kole (x, y, r): fontanna (albo rzeźba świetlna) w środku, trzy ławki na łuku wokół niej (kotwica = środek
 * łuku), cztery latarnie z pierścieniem przy obrzeżu; od r = 12 donice i pierścień drzew w kratach z ławkami w połowie
 * promienia; 2–5 osób. Wynik — propy w układzie wejścia.
 */
export function propyPlacu(x, y, r, ziarno, kat = null, zz = WYPELNIENIA.z.plac) {
  const { out, daj } = stawiacz(kat, zz, ziarno);
  const a0 = h01(ziarno, 3) * 2 * Math.PI;
  const fontanna = r >= 9 && h01(ziarno, 4) < 0.7;
  daj(fontanna ? 'fontanna' : 'rzezba', 0, x, y, a0, { zapas: 0.2 });
  // ławki na łuku (kotwica = środek łuku): wariant 2 — siedzisko ~4–5,3 m od fontanny, 1 — ~1,8–3,3 m od rzeźby
  for (let k = 0; k < 3; k++) daj('lawka_luk', fontanna ? 2 : 1, x, y, a0 + Math.PI / 3 + (2 * Math.PI * k) / 3, { test: false, kotwica: true });
  const rl = Math.max(r - 1.3, fontanna ? 7.5 : 5);
  for (let k = 0; k < 4; k++) {
    const a = a0 + Math.PI / 4 + (Math.PI * k) / 2;
    daj('latarnia_halo', 0, x + rl * Math.cos(a), y + rl * Math.sin(a), a + Math.PI, { zapas: 0.2 });
  }
  if (r >= 12) for (let k = 0; k < 4; k++) {
    const a = a0 + (Math.PI * k) / 2;
    daj('donica', 1 + (k & 1), x + (rl - 0.6) * Math.cos(a), y + (rl - 0.6) * Math.sin(a), a + Math.PI, { zapas: 0.2 });
  }
  // duży plac: pierścień drzew w kratach (smukłe, wariant 3) w połowie promienia, ławki między nimi przodem do fontanny
  if (r >= 12) {
    const nd = r >= 16 ? 8 : 6, rp = r * 0.58;
    for (let k = 0; k < nd; k++) {
      const a = a0 + Math.PI / nd + (2 * Math.PI * k) / nd, a2 = a + Math.PI / nd;
      daj('drzewo', 3, x + rp * Math.cos(a), y + rp * Math.sin(a), a, { skala: 0.85, zapas: 0.2 });
      daj('lawka', 0, x + rp * Math.cos(a2), y + rp * Math.sin(a2), a2 + Math.PI, { zapas: 0.2 });
    }
  }
  const nLudzi = r >= 14 ? 3 + Math.floor(h01(ziarno, 24) * 3) : 2;
  for (let k = 0, proby = 0; k < nLudzi && proby < 16; proby++) {
    const a = h01(ziarno, 20, proby) * 2 * Math.PI, rp = (0.55 + 0.35 * h01(ziarno, 21, proby)) * r;
    if (daj('czlowiek', 1 + Math.floor(h01(ziarno, 22, proby) * 4), x + rp * Math.cos(a), y + rp * Math.sin(a), h01(ziarno, 23, proby) * 2 * Math.PI, { zapas: 0.3 })) k++;
  }
  return out;
}

/**
 * OGRÓD w kole (x, y, r): altana ze stołem w środku, donice, ławki i ogród pionowy na pierścieniu, dwa żywopłoty
 * styczne do obrzeża, latarnia. Wynik — propy w układzie wejścia.
 */
export function propyOgrodu(x, y, r, ziarno, kat = null, zz = WYPELNIENIA.z.droga) {
  const { out, daj } = stawiacz(kat, zz, ziarno);
  const a0 = h01(ziarno, 5) * 2 * Math.PI;
  daj('altana', 0, x, y, a0, { zapas: 0.4 });
  daj('stol', 0, x, y, a0, { test: false });
  const rr = Math.max(r - 1.6, 4.6);
  const pier = [['donica', 1], ['lawka', 0], ['ogrod_pionowy', 0], ['donica', 2], ['lawka', 0], ['donica', 1]];
  for (let k = 0; k < pier.length; k++) {
    const a = a0 + Math.PI / 6 + (Math.PI * k) / 3;
    const [rodzina, w] = pier[k];
    daj(rodzina, w, x + rr * Math.cos(a), y + rr * Math.sin(a), a + Math.PI, { zapas: 0.3 });
  }
  for (let k = 0; k < 2; k++) {
    const a = a0 + Math.PI * (k + 0.5);
    daj('zywoplot', 0, x + (r + 0.9) * Math.cos(a), y + (r + 0.9) * Math.sin(a), a, { zapas: 0.2 });
  }
  daj('latarnia_halo', 0, x + (r + 0.7) * Math.cos(a0 + 0.3), y + (r + 0.7) * Math.sin(a0 + 0.3), a0 + 0.3 + Math.PI, { zapas: 0.2 });
  for (const p of out) if (Math.hypot(p.x - x, p.y - y) > r) p.z = WYPELNIENIA.z.trawnik;
  return out;
}

// ------------------------------------------------------------------------------------------------ nawierzchnie

/** Koło (x, y, r) jako wachlarz w buforze: rodzaj, z, wzór (s, t) = przesunięcie od środka, p = promień, noc. */
function kolo(B, x, y, r, rodzaj, zz, noc = null, n = 48) {
  B.zacznij('grunt', x, y).pedzel(rodzaj, noc, r);
  const obw = [], uv = [];
  for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n, c = Math.cos(a), s = Math.sin(a); obw.push([x + r * c, y + r * s]); uv.push([r * c, r * s]); }
  B.wachlarz(x, y, zz, obw, true, [0, 0], uv);
}

/** Pas (ścieżka) od (x0, y0) do (x1, y1) o szerokości `szer`: wzór (s, t) = (wzdłuż od początku, w poprzek). */
function pas(B, x0, y0, x1, y1, szer, rodzaj, zz) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
  if (L < 0.5) return;
  const nx = (-dy / L) * szer / 2, ny = (dx / L) * szer / 2;
  B.zacznij('grunt', (x0 + x1) / 2, (y0 + y1) / 2).pedzel(rodzaj);
  B.quadPoziomy([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], zz, [0, L, L, 0], [szer / 2, szer / 2, -szer / 2, -szer / 2]);
}

/**
 * Chodnik (fartuch) elementu pierzei `p` (rekord pozycji z `luk`): wstęga od y = yF − przód do yF + gl + tył, wzdłuż
 * x ∈ [xMin − bok, xMax + bok], wygięta jak budynek (odcinki co `krokLuku` rad); wzór (s, t) = (długość wzdłuż frontu,
 * odsunięcie od frontu).
 */
function fartuch(B, p, przod, tyl, bok, zz, P) {
  const L = p.luk, gl = p.rzut?.[1] ?? 23;
  const b = { x: p.x, y: p.y, obrot: p.obrot, kappa: L.kappa || 0, yF: L.yF };
  const xa = L.xMin - bok, xb = L.xMax + bok;
  const n = Math.max(1, Math.ceil((Math.abs(b.kappa) * (xb - xa)) / P.krokLuku));
  const y0 = L.yF - przod, y1 = L.yF + gl + tyl;
  const A = [0, 0], C = [0, 0];
  B.zacznij('grunt', p.x, p.y).pedzel(R.sciezka);
  let pa = -1, pb = -1;
  for (let i = 0; i <= n; i++) {
    const x = xa + ((xb - xa) * i) / n;
    wygnijDoSwiata(x, y0, b, A);
    wygnijDoSwiata(x, y1, b, C);
    const ia = B.v(A[0], A[1], zz, 0, 0, 1, x - xa, y0 - L.yF), ib = B.v(C[0], C[1], zz, 0, 0, 1, x - xa, y1 - L.yF);
    if (pa >= 0) B.q(pa, ia, ib, pb);
    pa = ia; pb = ib;
  }
}

/** Trójkąty kształtu (pozycje xy płasko, indeksy) jako płyta rodzaju `rodzaj` na wysokości z; wzór (s, t) = (x − sx, y − sy). */
function plytaKsztaltu(B, tr, rodzaj, zz, sx = 0, sy = 0, p = 0) {
  const { pozycje: pz, indeksy: iz } = tr;
  if (!iz.length) return;
  B.zacznij('grunt', pz[0], pz[1]).pedzel(rodzaj, null, p);
  const v = new Int32Array(pz.length / 2);
  for (let q = 0; q < pz.length; q += 2) v[q / 2] = B.v(pz[q], pz[q + 1], zz, 0, 0, 1, pz[q] - sx, pz[q + 1] - sy);
  for (let q = 0; q < iz.length; q += 3) B.t(v[iz[q]], v[iz[q + 1]], v[iz[q + 2]]);
}

// ------------------------------------------------------------------------------------------------ rejestr zajętej ziemi

/**
 * Rejestr zajętej ziemi obszaru: koła i odcinki (ścieżki z półszerokością) w kratce `K` m (element większy od komórki —
 * we wszystkich, które dotyka; odcinek w zapytaniu sprawdzany raz — stempel).
 */
class Zajete {
  constructor(K = 8) { this.K = K; this.m = new Map(); this.s = new Map(); this.stempel = 0; }
  _klucz(i, j) { return (i + 32768) * 65536 + (j + 32768); }
  _wloz(mapa, x0, y0, x1, y1, e) {
    const K = this.K;
    for (let i = Math.floor(x0 / K); i <= Math.floor(x1 / K); i++) for (let j = Math.floor(y0 / K); j <= Math.floor(y1 / K); j++) {
      const k = this._klucz(i, j);
      let l = mapa.get(k);
      if (!l) { l = []; mapa.set(k, l); }
      l.push(e);
    }
  }
  kolo(x, y, r) { this._wloz(this.m, x - r, y - r, x + r, y + r, [x, y, r]); }
  odcinek(x0, y0, x1, y1, pol) { this._wloz(this.s, Math.min(x0, x1) - pol, Math.min(y0, y1) - pol, Math.max(x0, x1) + pol, Math.max(y0, y1) + pol, [x0, y0, x1, y1, pol, 0]); }
  /** Odcinki, które mogą leżeć bliżej niż r od (x, y) (bez powtórzeń). */
  odcinkiBlisko(x, y, r, out = []) {
    const K = this.K, st = ++this.stempel;
    out.length = 0;
    for (let i = Math.floor((x - r) / K); i <= Math.floor((x + r) / K); i++) for (let j = Math.floor((y - r) / K); j <= Math.floor((y + r) / K); j++) {
      for (const e of this.s.get(this._klucz(i, j)) || []) { if (e[5] === st) continue; e[5] = st; out.push(e); }
    }
    return out;
  }
  wolne(x, y, r) {
    const K = this.K;
    for (let i = Math.floor((x - r) / K); i <= Math.floor((x + r) / K); i++) for (let j = Math.floor((y - r) / K); j <= Math.floor((y + r) / K); j++) {
      for (const e of this.m.get(this._klucz(i, j)) || []) if (Math.hypot(e[0] - x, e[1] - y) < e[2] + r) return false;
    }
    for (const o of this.odcinkiBlisko(x, y, r + 3, this._bufor || (this._bufor = []))) if (odlOdcinka(x, y, o[0], o[1], o[2], o[3]) < o[4] + r) return false;
    return true;
  }
}

// ------------------------------------------------------------------------------------------------ boiska, kąciki, meble

/** Kąt osi dłuższej boiska w (x, y): wzdłuż najbliższej przeszkody (prostopadle do spadku mapy odległości). */
function katWzdluzSciany(wz, x, y) {
  const e = 2 * wz.h;
  const gx = probka(wz, wz.d, x + e, y) - probka(wz, wz.d, x - e, y), gy = probka(wz, wz.d, x, y + e) - probka(wz, wz.d, x, y - e);
  return Math.hypot(gx, gy) < 1e-6 ? 0 : Math.atan2(gy, gx) + Math.PI / 2;
}
/** Największe boisko [dł., szer.], które mieści się w wolnym kole o promieniu d (null — żadne). */
function rozmiarBoiska(d, P) {
  for (const [L, W] of P.boisko.rozmiary) if (Math.hypot(L / 2, W / 2) <= d - P.boisko.zapas) return [L, W];
  return null;
}

/**
 * BOISKO (L × W) w (x, y), oś dłuższa pod kątem A: barierki wzdłuż dłuższych boków z wejściem w połowie jednego,
 * latarnie z dwoma ramionami za liniami końcowymi, dwie ławki przy wejściu przodem do boiska, 4–6 graczy. Nawierzchnia
 * z liniami — rodzaj gruntu `boisko`. Wynik — propy w układzie wejścia.
 */
export function propyBoiska(x, y, L, W, A, ziarno, kat = null, zz = WYPELNIENIA.z.boisko) {
  const { out, daj } = stawiacz(kat, zz, ziarno);
  const c = Math.cos(A), s = Math.sin(A);
  const pt = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  const zt = WYPELNIENIA.z.trawnik;
  const naTrawie = () => { out[out.length - 1].z = zt; };
  for (const strona of [-1, 1]) {
    for (let u = -L / 2 + 1; u <= L / 2 - 1 + 1e-6; u += 2) {
      if (strona > 0 && Math.abs(u) < 1.6) continue;
      const [px, py] = pt(u, strona * (W / 2 + 0.55));
      if (daj('barierka', 1, px, py, A - Math.PI / 2, { test: false })) naTrawie();
    }
  }
  for (const strona of [-1, 1]) {
    const [px, py] = pt(strona * (L / 2 + 1.1), 0);
    if (daj('latarnia', 2, px, py, A + Math.PI / 2, { test: false })) naTrawie();
  }
  for (const u of [-3, 3]) {
    const [px, py] = pt(u, W / 2 + 1.6);
    if (daj('lawka', 0, px, py, A - Math.PI / 2, { test: false })) naTrawie();
  }
  const n = 4 + Math.floor(h01(ziarno, 61) * 3);
  for (let k = 0, proby = 0; k < n && proby < 20; proby++) {
    const [px, py] = pt((h01(ziarno, 62, proby) - 0.5) * (L - 3), (h01(ziarno, 63, proby) - 0.5) * (W - 2));
    if (daj('czlowiek', 1 + Math.floor(h01(ziarno, 64, proby) * 4), px, py, h01(ziarno, 65, proby) * 2 * Math.PI, { zapas: 0.6 })) k++;
  }
  return out;
}

/** Rodzaje kącików: [rodzaj, promień płyty (na miarę zestawu — bez pustych kół) [m], waga losowania]. */
export const KACIKI = z([
  z(['skwer', 2.8, 3]), z(['stolik', 2.7, 2]), z(['automaty', 2.4, 0.8]), z(['kiosk', 3.9, 1.2]), z(['dron', 5, 1]),
  z(['ladowarka', 3.4, 0.9]), z(['recykling', 3, 0.8]), z(['technika', 2.9, 0.6]), z(['info', 2.3, 0.9]),
  z(['ogrodek', 3.1, 2.5]), z(['pomnik', 3.2, 1.2]), z(['zabawa_mala', 4.2, 1.8])
]);
/** Kącik z haszu, z wagami (spośród tych, których płyta mieści się w promieniu R): [rodzaj, promień płyty] albo null. */
function rodzajKacika(R, hh) {
  let suma = 0;
  for (const k of KACIKI) if (k[1] <= R) suma += k[2];
  if (!suma) return null;
  let a = hh * suma;
  for (const k of KACIKI) { if (k[1] > R) continue; a -= k[2]; if (a < 0) return [k[0], k[1]]; }
  const ost = KACIKI.filter((k) => k[1] <= R).pop();
  return [ost[0], ost[1]];
}

/**
 * KĄCIK (x, y, r), przód w stronę a0: mały zestaw propów na płycie — skwer (dwie ławki naprzeciw, donica, niskie lampy,
 * kosz), stolik, automaty, kiosk ze stolikiem, lądowisko z dronem, ładowarka z robotem, recykling, technika (wywietrznik,
 * maszt, barierki), tablica, ogródek (donice, ogród pionowy), pomnik (rzeźba świetlna, lampy w kole), mały plac zabaw.
 * Wynik — propy w układzie wejścia.
 */
export function propyKacika(rodzaj, x, y, r, a0, ziarno, kat = null, zz = WYPELNIENIA.z.droga) {
  const { out, daj } = stawiacz(kat, zz, ziarno);
  const dx = Math.cos(a0), dy = Math.sin(a0), px = -dy, py = dx;
  const pt = (u, v) => [x + u * dx + v * px, y + u * dy + v * py];
  const P1 = (rodzina, wariant, u, v, k, o = {}) => { const [qx, qy] = pt(u, v); return daj(rodzina, wariant, qx, qy, k, { zapas: 0.15, ...o }); };
  const czlowiek = (u, v, k) => P1('czlowiek', 1 + Math.floor(h01(ziarno, 71, out.length) * 4), u, v, k, { zapas: 0.1 });
  switch (rodzaj) {
    case 'skwer':
      P1('lawka', 0, 1.25, 0, a0 + Math.PI); P1('lawka', 0, -1.25, 0, a0);
      P1('lampa_niska', 0, 0, r - 0.4, a0); P1('lampa_niska', 0, 0, -(r - 0.4), a0);
      if (r >= 3.4) P1('donica', 2, 0, r - 1.4, a0); P1('kosz', 0, 0.6, -(r - 1), a0);
      break;
    case 'stolik':
      P1('stol', 0, 0, 0, a0 + Math.PI / 2); P1('kosz', 0, 0, r - 0.5, a0); P1('lampa_niska', 0, r - 0.4, -1.2, a0);
      if (h01(ziarno, 72) < 0.6) czlowiek(-1.6, 0.4, a0);
      break;
    case 'automaty':
      P1('automat', 0, 0, 0.65, a0, { zapas: 0.05 }); P1('automat', 0, 0, -0.65, a0, { zapas: 0.05 });
      P1('kosz', 0, 0.3, 1.9, a0); P1('lampa_niska', 0, 1.2, -1.8, a0); czlowiek(1.4, 0.3, a0 + Math.PI);
      break;
    case 'kiosk':
      P1('kiosk', 0, -0.6, 0, a0); P1('lawka', 0, 2.2, -2, a0 + Math.PI); P1('kosz', 0, 2.3, 1.9, a0);
      czlowiek(2.1, 0.2, a0 + Math.PI); czlowiek(2.6, 1, a0 + 2.8);
      break;
    case 'dron': {
      const k = a0 - (a0 % (Math.PI / 2));
      if (P1('ladowisko', 0, 0, 0, k, { zapas: 0.1 })) { const [qx, qy] = pt(0.2, -0.1); daj('dron', 0, qx, qy, a0, { test: false }); out[out.length - 1].z = r4(zz + 0.22); }
      P1('robot', 0, r - 0.5, 1.5, a0);
      break;
    }
    case 'ladowarka':
      P1('stacja_ladowania', 0, -0.4, 0, a0); P1('robot', 0, 1.3, 0.8, a0 + Math.PI); P1('slupek', 0, 1.2, -(r - 0.4), a0); P1('slupek', 0, 1.2, r - 0.4, a0);
      break;
    case 'recykling':
      P1('sortownia', 0, -0.3, 0, a0); P1('kosz', 0, 1.3, 1.2, a0); P1('kosz', 0, 1.3, -1.2, a0); P1('lampa_niska', 0, 1.8, 0, a0);
      break;
    case 'technika':
      P1('wywietrznik', 0, 0, 0, a0); P1('maszt', 0, -(r - 0.6), 0.8, a0); P1('barierka', 1, 1.7, 0, a0, { test: false }); P1('skrzynka', 0, 0.3, -(r - 0.6), a0 + Math.PI / 2);
      break;
    case 'info':
      P1('tablica', 0, 0, 0, a0); P1('lampa_niska', 0, 0.4, 1.3, a0); P1('lampa_niska', 0, 0.4, -1.3, a0); P1('donica', 2, -1.4, 0, a0);
      break;
    case 'ogrodek':
      P1('donica', 1, 0.2, 1.3, a0); P1('donica', 2, 0.2, -1.3, a0); P1('ogrod_pionowy', 0, -1.4, 0, a0); P1('lawka', 0, 1.8, 0, a0 + Math.PI);
      break;
    case 'pomnik': {
      const sk = Math.max(0.7, Math.min(1.2, r / 3.2));
      P1('rzezba', 0, 0, 0, a0, { skala: r4(sk) });
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (Math.PI * k) / 2; P1('lampa_niska', 0, (r - 0.4) * Math.cos(a), (r - 0.4) * Math.sin(a), a0); }
      break;
    }
    case 'zabawa_mala':
      P1('piaskownica', 0, 0, 0, a0); P1('bujak', 0, 0.4, r - 0.8, a0 + Math.PI / 2); P1('bujak', 0, 0.4, -(r - 0.8), a0 - Math.PI / 2);
      if (P1('lawka', 0, r + 0.8, 0, a0 + Math.PI, { zapas: 0.1 })) out[out.length - 1].z = WYPELNIENIA.z.trawnik;
      czlowiek(-1.2, r - 1, a0);
      break;
    default: break;
  }
  return out;
}

/** Nawierzchnia kącika: płyta (kamień — pomnik, miękka — mały plac zabaw, płyty — reszta) z nocną plamą. */
function nawierzchniaKacika(B, rodzaj, x, y, r, P) {
  const noc = [P.noc.kacik[0], P.noc.kacik[1], P.noc.kacik[2], -r / 0.75];
  if (rodzaj === 'pomnik') kolo(B, x, y, r, R.plac_kamien, P.z.plac, noc, 24);
  else if (rodzaj === 'zabawa_mala') kolo(B, x, y, r, R.plac_zabaw, P.z.zabawa, [P.noc.zabawa[0], P.noc.zabawa[1], P.noc.zabawa[2], -r / 0.75], 24);
  else kolo(B, x, y, r, R.sciezka, P.z.droga, noc, 20);
}

/** Mebel chodnika (slot przy ścianie): rodzaj z wzoru i haszu; przód od budynku (`kat`). */
const MEBLE = z(['lampa_niska', 'lawka', 'kosz', 'lampa_niska', 'lawka', 'czlowiek', 'hydrant', 'lampa_niska', 'automat', 'lawka', 'slupek', 'czlowiek']);

// ------------------------------------------------------------------------------------------------ plan obszaru

/** Rodzaj miejsca z haszu: duże koło — plac, boisko, plac zabaw albo ogród; średnie — plac zabaw albo ogród. */
function rodzajMiejsca(d, hh, P, placeDozwolone, boisko = false) {
  if (placeDozwolone && d >= P.plac.minR && hh < 0.26) return 'plac';
  if (boisko && hh < 0.5) return 'boisko';
  return hh < 0.82 || d < P.zabawa.minR + 1 ? 'zabawa' : 'ogrod';
}
/** Promień nawierzchni miejsca z promienia wolnego koła. */
function promienMiejsca(rodzaj, d, P) {
  if (rodzaj === 'plac') return Math.min(d - P.plac.odBudynku, P.plac.maxR);
  if (rodzaj === 'ogrod') return Math.min(d - P.zabawa.odBudynku, P.ogrod.maxR);
  return Math.min(d - P.zabawa.odBudynku, P.zabawa.maxR);
}

/**
 * Plan wolnej ziemi obszaru (raster `wz`, układ rastra): miejsca (koło, kąt boiska, rozmiar boiska), ścieżki, MEBLE na
 * chodnikach budynków (`budynki` — elementy pierzei z `luk`, `gl`, `rola` w układzie rastra), KĄCIKI w resztkach wolnej
 * ziemi, drzewa i ludzie na ścieżkach. Rodzaje miejsc i kącików wybiera stawiający (`zastosujPlan`) — kwartał z
 * szablonu dla każdego oczka osobno, więc koło miejsca do ścieżek i rejestru ma promień NAJWIĘKSZEGO rodzaju (`rMaks`).
 */
function planObszaru(wz, { ziarno, ile, placeDozwolone, kamera, P, budynki = [], gatunki = null, odBudynkow = null }) {
  const Z = new Zajete(8);
  // promień wolnego koła z mapy odległości pomniejszony o błąd rastra (≤ 0,71 · h) — koło nie wchodzi w budynek
  const wolne = miejscaWolnego(wz, { ile, minR: P.zabawa.minR + 0.71 * wz.h, odstep: P.miejscaOdstep, kamera, P }).map((m) => ({ ...m, d: m.d - 0.71 * wz.h }));
  const miejsca = wolne.map((m) => {
    // rezerwacja koła = największy rodzaj, jaki może tu stanąć (boisko: pół przekątnej + latarnie za liniami)
    const boisko = rozmiarBoiska(m.d, P);
    const rMaks = Math.max(promienMiejsca('zabawa', m.d, P), placeDozwolone && m.d >= P.plac.minR ? promienMiejsca('plac', m.d, P) : 0, boisko ? Math.hypot(boisko[0] / 2 + 1.2, boisko[1] / 2 + 1) : 0);
    return { x: r2(m.x), y: r2(m.y), d: m.d, rMaks: r2(rMaks), kat: r4(katWzdluzSciany(wz, m.x, m.y)), boisko };
  });
  for (const m of miejsca) Z.kolo(m.x, m.y, m.rMaks + 1.2);
  const kola = miejsca.map((m) => ({ x: m.x, y: m.y, r: m.rMaks }));
  const sciezki = [];
  miejsca.forEach((m, k) => {
    for (const s of sciezkiMiejsca(wz, { x: m.x, y: m.y, r: m.rMaks }, { inne: kola.filter((_, q) => q !== k), P })) sciezki.push(s);
  });
  for (const s of sciezki) Z.odcinek(s.x0, s.y0, s.x1, s.y1, P.sciezka.szer / 2 + 0.3);
  // — MEBLE na chodnikach: sloty co `krok` m za tyłem (i przed frontem rzędu wewnętrznego), przodem od ściany
  const meble = [];
  const M = P.meble, A = [0, 0];
  for (const bud of budynki) {
    const L = bud.luk;
    const b = { x: bud.x, y: bud.y, obrot: bud.obrot, kappa: L.kappa || 0, yF: L.yF };
    const strony = bud.rola === 'wnetrze' ? [[L.yF + bud.gl + M.odSciany, Math.PI / 2], [L.yF - M.odSciany, -Math.PI / 2]] : [[L.yF + bud.gl + M.odSciany, Math.PI / 2]];
    const dl = L.xMax - L.xMin - 2 * M.odSzczytu;
    if (dl <= 0) continue;
    const n = Math.max(1, Math.floor(dl / M.krok) + 1);
    for (const [yy, da] of strony) {
      for (let k = 0; k < n; k++) {
        const x = L.xMin + M.odSzczytu + (n === 1 ? dl / 2 : (dl * k) / (n - 1));
        wygnijDoSwiata(x, yy, b, A);
        // slot stoi `odSciany` od własnej ściany — bliżej niż kratka rastra strefy: „zajęte” sprawdza dokładna odległość
        if (probka(wz, wz.dB, A[0], A[1]) < 1.1 && odlegloscOdStopek(wz.stopki, A[0], A[1]) < 1.1) continue;
        if (probka(wz, wz.dO, A[0], A[1]) < 0.8) continue;
        if (!Z.wolne(A[0], A[1], 1.0)) continue;
        Z.kolo(A[0], A[1], 1.0);
        meble.push({ x: r2(A[0]), y: r2(A[1]), kat: r4(bud.obrot + b.kappa * x + da) });
      }
    }
  }
  // — KĄCIKI: kandydaci co 2 m (z rozrzutem z haszu) w pasach PRZY CHODNIKACH — płyta dotyka chodnika budynku (środek
  //   2,3–5,5 m za fartuchem), ścieżki (2,3–5,5 m od jej brzegu) albo brzegu obszaru (ulica); wolny promień R ≥ najmniejsza
  //   płyta, poza rejestrem, odstęp ≥ `odstep`, najwyżej wolne pole / `naPole`. Przód kącika — w stronę chodnika.
  const K = P.kacik, kaciki = [];
  {
    // pasy przy ścieżkach w rastrze (1 — w pasie, kierunek do ścieżki w `kier`): koszt ~ pole pasów, nie komórki × ścieżki
    const polS = P.sciezka.szer / 2, { W: Wr, H: Hr, h: hr } = wz;
    const pasS = new Uint8Array(Wr * Hr), kier = new Float32Array(Wr * Hr);
    for (const sc of sciezki) {
      const dx = sc.x1 - sc.x0, dy = sc.y1 - sc.y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, m = polS + 5.5;
      const i0 = Math.max(0, Math.floor((Math.min(sc.x0, sc.x1) - m - wz.x0) / hr)), i1 = Math.min(Wr - 1, Math.floor((Math.max(sc.x0, sc.x1) + m - wz.x0) / hr));
      const j0 = Math.max(0, Math.floor((Math.min(sc.y0, sc.y1) - m - wz.y0) / hr)), j1 = Math.min(Hr - 1, Math.floor((Math.max(sc.y0, sc.y1) + m - wz.y0) / hr));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = wz.x0 + (i + 0.5) * hr, y = wz.y0 + (j + 0.5) * hr;
        const d = odlOdcinka(x, y, sc.x0, sc.y0, sc.x1, sc.y1);
        if (d < polS + 2.3 || d > polS + 5.5) continue;
        const k = j * Wr + i, str = (x - sc.x0) * nx + (y - sc.y0) * ny > 0 ? -1 : 1;
        pasS[k] = 1; kier[k] = Math.atan2(ny * str, nx * str);
      }
    }
    let pole = 0;
    for (let k = 0; k < Wr * Hr; k++) if (wz.dB[k] >= K.minR && wz.dO[k] >= K.minR) pole += hr * hr;
    const maks = Math.floor(pole / K.naPole);
    const pas = (d, d0) => d >= d0 + 2.3 && d <= d0 + 5.5;
    const kand = [], krokK = 3;
    // kandydaci co 3 m (z rozrzutem z haszu) — niezależnie od kroku rastra
    for (let y = wz.y0 + hr; y < wz.y0 + (Hr - 1) * hr; y += krokK) for (let x = wz.x0 + hr; x < wz.x0 + (Wr - 1) * hr; x += krokK) {
      const ii = Math.min(Wr - 2, Math.floor((x + h01(ziarno, 52, Math.round(x), Math.round(y)) * krokK - wz.x0) / hr));
      const jj = Math.min(Hr - 2, Math.floor((y + h01(ziarno, 53, Math.round(x), Math.round(y)) * krokK - wz.y0) / hr));
      const k = jj * Wr + ii;
      // płyta na trawniku: przy budynkach do krawędzi chodnika (fartuch), przy brzegu — 0,6 m od niego
      const R0 = Math.min(budynki.length ? wz.dB[k] - P.fartuch - 0.2 : wz.dB[k] - 0.5, wz.dO[k] - 0.6) - 0.71 * hr;
      if (R0 < K.minR) continue;
      let ku = null;                                   // kierunek do chodnika (przód kącika)
      if (pasS[k]) ku = kier[k];
      else if ((budynki.length && pas(wz.dB[k], P.fartuch)) || pas(wz.dO[k], 0)) ku = katWzdluzSciany(wz, wz.x0 + (ii + 0.5) * hr, wz.y0 + (jj + 0.5) * hr) - Math.PI / 2;
      if (ku === null) continue;
      kand.push([h01(ziarno, 51, ii, jj), ii, jj, R0, ku]);
    }
    kand.sort((p, q) => p[0] - q[0] || p[2] - q[2] || p[1] - q[1]);
    const KK = K.odstep, siatkaK = new Map(), kl = (a, b) => (a + 32768) * 65536 + (b + 32768);
    for (const [, i, j, R0, ku] of kand) {
      if (kaciki.length >= maks) break;
      const x = wz.x0 + (i + 0.5) * wz.h, y = wz.y0 + (j + 0.5) * wz.h;
      const R = Math.min(R0, K.maxR);
      const ci = Math.floor(x / KK), cj = Math.floor(y / KK);
      let zaBlisko = false;
      for (let a = -1; a <= 1 && !zaBlisko; a++) for (let b = -1; b <= 1 && !zaBlisko; b++) {
        for (const q of siatkaK.get(kl(ci + a, cj + b)) || []) if (Math.hypot(q.x - x, q.y - y) < KK) { zaBlisko = true; break; }
      }
      if (zaBlisko || !Z.wolne(x, y, R + 0.3)) continue;
      Z.kolo(x, y, R + 0.5);
      const q = { x: r2(x), y: r2(y), r: r2(R), kat: r4(ku) };
      kaciki.push(q);
      const kk = kl(ci, cj);
      if (!siatkaK.has(kk)) siatkaK.set(kk, []);
      siatkaK.get(kk).push(q);
    }
  }
  // — DRZEWA (poza rejestrem: pień ≥ 1,4 m od płyt kącików, mebli, ścieżek i kół miejsc)
  //   `odBudynkow(x, y)` (park z gatunkami — lasy): odległość do budowli obok parku (raster parku ich nie zna) — pień ≥ 4 m
  const drzewa = drzewaWolnego(wz, { ziarno, miejsca: kola, sciezki, wolnyPunkt: odBudynkow ? (x, y) => Z.wolne(x, y, 1.4) && odBudynkow(x, y) >= P.drzewa.odBudynku : (x, y) => Z.wolne(x, y, 1.4), P });
  // — KRZEWY I PODSZYT zagajników parku (tylko z gatunkami drzew — lasy; bez nich wynik jak dawniej)
  const KP = P.drzewa.kepy;
  const krzewy = gatunki && KP && P.park?.las ? krzewyZagajnikow(wz, {
    ziarno, drzewa, P: P.park.las.krzewy, prog: KP.prog, zagajnik: (x, y) => szumWart(ziarno + 91, x / KP.skala, y / KP.skala),
    wolnyPunkt: (x, y) => Z.wolne(x, y, 0.8) && !miejsca.some((m) => Math.hypot(m.x - x, m.y - y) < m.rMaks + 1) && (!odBudynkow || odBudynkow(x, y) >= 1.5)
  }) : [];
  // — RABATY kwiatowe: najpierw wokół części drzew (drzewo w rabacie), potem w wolnych miejscach trawnika (poza
  //   rejestrem, ≥ 0,6 m od pni, z dala od chodników i brzegu), odstęp ≥ `odstep`, najwyżej wolne pole / `naPole`
  const rabaty = [];
  if (P.rabaty) {
    const RB = P.rabaty, KD = 7, pnie = new Map(), kd = (a, b) => (a + 32768) * 65536 + (b + 32768);
    for (const t of drzewa) { const k = kd(Math.floor(t.x / KD), Math.floor(t.y / KD)); if (!pnie.has(k)) pnie.set(k, []); pnie.get(k).push(t); }
    const pienBlisko = (x, y, r, poza = null) => {
      const i0 = Math.floor(x / KD), j0 = Math.floor(y / KD);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of pnie.get(kd(i0 + a, j0 + b)) || []) if (t !== poza && Math.hypot(t.x - x, t.y - y) < r) return true;
      return false;
    };
    const rab = new Map();
    const blisko = (x, y) => {
      const i0 = Math.floor(x / RB.odstep), j0 = Math.floor(y / RB.odstep);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of rab.get(kd(i0 + a, j0 + b)) || []) if (Math.hypot(q.x - x, q.y - y) < RB.odstep) return true;
      return false;
    };
    const wolnaZiemiaRabaty = (x, y, r) => {
      const dB = probka(wz, wz.dB, x, y), dO = probka(wz, wz.dO, x, y);
      return dB - 0.71 * wz.h >= (budynki.length ? P.fartuch : 0) + r + 0.4 && dO - 0.71 * wz.h >= r + 0.8 && Z.wolne(x, y, r + 0.2);
    };
    const dodaj = (x, y, r, hh) => {
      const q = { x: r2(x), y: r2(y), r: r2(r), motyw: Math.floor(hh * RB.motywy) % RB.motywy };
      rabaty.push(q);
      const k = kd(Math.floor(x / RB.odstep), Math.floor(y / RB.odstep));
      if (!rab.has(k)) rab.set(k, []);
      rab.get(k).push(q);
    };
    let pole = 0;
    for (let k = 0; k < wz.W * wz.H; k++) if (wz.dB[k] >= (budynki.length ? P.fartuch : 0) + 1.5 && wz.dO[k] >= 1.5) pole += wz.h * wz.h;
    const maks = Math.floor(pole / RB.naPole);
    drzewa.forEach((t, k) => {
      if (rabaty.length >= maks || h01(ziarno, 121, k) >= RB.wokolDrzew) return;
      const r = RB.rMin + (RB.rMax - RB.rMin) * h01(ziarno, 122, k);
      if (blisko(t.x, t.y) || pienBlisko(t.x, t.y, r + 0.6, t) || !wolnaZiemiaRabaty(t.x, t.y, r)) return;
      dodaj(t.x, t.y, r, h01(ziarno, 123, k));
    });
    const kand = [], progB = (budynki.length ? P.fartuch : 0) + RB.rMin + 0.4 + 0.71 * wz.h, progO = RB.rMin + 0.8 + 0.71 * wz.h;
    for (let y = wz.y0 + wz.h; y < wz.y0 + (wz.H - 1) * wz.h; y += 2.5) for (let x = wz.x0 + wz.h; x < wz.x0 + (wz.W - 1) * wz.h; x += 2.5) {
      // od razu bez punktów poza trawnikiem (raster): kandydaci tylko z wolnej ziemi
      const k0 = Math.floor((y - wz.y0) / wz.h) * wz.W + Math.floor((x - wz.x0) / wz.h);
      if (wz.dB[k0] < progB || wz.dO[k0] < progO) continue;
      const xx = x + (h01(ziarno, 124, Math.round(x), Math.round(y)) - 0.5) * 2, yy = y + (h01(ziarno, 125, Math.round(x), Math.round(y)) - 0.5) * 2;
      kand.push([h01(ziarno, 126, Math.round(xx * 4), Math.round(yy * 4)), xx, yy]);
    }
    kand.sort((p, q) => p[0] - q[0] || p[2] - q[2] || p[1] - q[1]);
    const przyDrodze = (x, y) => {
      if (!RB.przyDrodze) return true;
      if (miejsca.some((m) => Math.hypot(m.x - x, m.y - y) - m.rMaks <= RB.przyDrodze)) return true;
      for (const o of Z.odcinkiBlisko(x, y, RB.przyDrodze + 2)) if (odlOdcinka(x, y, o[0], o[1], o[2], o[3]) <= o[4] + RB.przyDrodze) return true;
      return false;
    };
    for (const [hh, x, y] of kand) {
      if (rabaty.length >= maks) break;
      const r = RB.rMin + (RB.rMax - RB.rMin) * h01(ziarno, 127, Math.round(x * 4), Math.round(y * 4));
      if (blisko(x, y) || !przyDrodze(x, y) || pienBlisko(x, y, r + 0.6) || !wolnaZiemiaRabaty(x, y, r)) continue;
      dodaj(x, y, r, hh * 7.31 % 1);
    }
  }
  // — LUDZIE na ścieżkach: jedna osoba na `naSciezke` m, w poprzek ± 0,6 m, przodem wzdłuż ścieżki
  const ludzie = [];
  sciezki.forEach((s, q) => {
    const dx = s.x1 - s.x0, dy = s.y1 - s.y0, L = Math.hypot(dx, dy);
    const n = Math.floor(L / P.ludzie.naSciezke);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.25 + 0.5 * h01(ziarno, 81, q, k)) / n, w = (h01(ziarno, 82, q, k) - 0.5) * 1.2;
      ludzie.push({ x: r2(s.x0 + dx * t - (dy / L) * w), y: r2(s.y0 + dy * t + (dx / L) * w), kat: r4(Math.atan2(dy, dx) + (h01(ziarno, 83, q, k) < 0.5 ? 0 : Math.PI)), ziarno: r4(h01(ziarno, 84, q, k)) });
    }
  });
  return { miejsca, sciezki, meble, kaciki, drzewa, ludzie, krzewy, rabaty };
}

/** Propy miejsca (rodzaj, koło) w układzie wejścia. */
function propyMiejsca(m, ziarno, kat, P) {
  if (m.rodzaj === 'plac') return propyPlacu(m.x, m.y, m.r, ziarno, kat, P.z.plac);
  if (m.rodzaj === 'ogrod') return propyOgrodu(m.x, m.y, m.r, ziarno, kat, P.z.droga);
  return propyPlacuZabaw(m.x, m.y, m.r, ziarno, kat, P.z.zabawa);
}
/** Nawierzchnia miejsca w świecie (koło x, y, r) z nocną plamą światła o promieniu ≈ r. */
function nawierzchniaMiejsca(B, rodzaj, x, y, r, P) {
  const noc = (rgb) => [rgb[0], rgb[1], rgb[2], -r / 0.75];
  if (rodzaj === 'plac') kolo(B, x, y, r, R.plac_kamien, P.z.plac, noc(P.noc.plac));
  else if (rodzaj === 'ogrod') kolo(B, x, y, r, R.sciezka, P.z.droga, noc(P.noc.ogrod));
  else kolo(B, x, y, r, R.plac_zabaw, P.z.zabawa, noc(P.noc.zabawa));
}
/** Nawierzchnia boiska: prostokąt L × W pod kątem A, wzór (s, t) w układzie boiska, p = L + W / 100. */
function nawierzchniaBoiska(B, x, y, L, W, A, P) {
  const c = Math.cos(A), s = Math.sin(A);
  const pt = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  const rog = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]];
  B.zacznij('grunt', x, y).pedzel(R.boisko, [P.noc.boisko[0], P.noc.boisko[1], P.noc.boisko[2], -Math.hypot(L, W) / 2 / 0.75], Math.round(L) + W / 100);
  B.quadPoziomy(rog.map(([u, v]) => pt(u, v)), P.z.boisko, rog.map((q) => q[0]), rog.map((q) => q[1]));
}

// ------------------------------------------------------------------------------------------------ parki i wyspy rond

/**
 * Parki planu (działki `park`, `planMiasta`): czworokąty oczek działki z marginesem ulicy 13 m na brzegu bloku — jak
 * płyty warstwy gruntu (`gruntMiasta`, rodzaj `park`). Wynik: [{ nr, nazwa, czworokaty: [[[x, y] × 4] …] }].
 */
export function parkiPlanu(plan) {
  const out = [];
  if (!plan?.dzialki || !plan.siatka) return out;
  const osie = osiePlanu(plan);
  const [ux, uy] = plan.siatka.u, [vx, vy] = plan.siatka.v, [OU, OV] = plan.siatka.oczko;
  const blok = (i) => Math.round(i / 3), M = 13;
  const xy = (u, v) => [u * ux + v * vx, u * uy + v * vy];
  plan.dzialki.forEach((d, nr) => {
    if (d.rodzaj !== 'park' || !Number.isFinite(d.i0)) return;
    const czworokaty = [];
    for (let i = d.i0; i < d.i0 + (d.ni || 1); i++) for (let j = d.j0; j < d.j0 + (d.nj || 1); j++) {
      const mL = blok(i - 1) !== blok(i) ? M : 0, mR = blok(i + 1) !== blok(i) ? M : 0;
      const mD = blok(j - 1) !== blok(j) ? M : 0, mG = blok(j + 1) !== blok(j) ? M : 0;
      const cu = osie.u.m(i), cv = osie.v.m(j);
      const u0 = cu - OU / 2 + mL, u1 = cu + OU / 2 - mR, v0 = cv - OV / 2 + mD, v1 = cv + OV / 2 - mG;
      czworokaty.push([xy(u0, v0), xy(u1, v0), xy(u1, v1), xy(u0, v1)]);
    }
    out.push({ nr, nazwa: d.nazwa || `park ${nr}`, czworokaty });
  });
  return out;
}

// ------------------------------------------------------------------------------------------------ miasto

/** Rzut [dl, gl] budowli bez pola `rzut`: wieża kupionego generatora (`ccg`, katalog stref), dawny kwartał. */
function rzutDomyslny(p) {
  if (p.rodzaj === 'ccg') {
    const k = KATALOG_STREF.find((q) => q.klocek === `ccg-wieza-${String(p.odmiana).padStart(2, '0')}`);
    return k ? [k.dl, k.gl] : null;
  }
  if (p.rodzaj === 'kwartal') return [224, 154];
  return null;
}

/**
 * Odległość punktu do stopek budowli układu w ramce rastra `wz` (+ 30 m): (x, y) → [m] (0 w budynku). Park planu nie ma
 * budynków w rastrze, a oczko parku bywa przy oczku zabudowy bez ulicy między nimi (lasy: drzewa parku ≥ 4 m od ścian).
 */
function odlDoBudowli(uklad, wz, rzutPozycji) {
  const M = 30, x0 = wz.x0 - M, x1 = wz.x0 + wz.W * wz.h + M, y0 = wz.y0 - M, y1 = wz.y0 + wz.H * wz.h + M;
  const stopki = [];
  for (const p of uklad.pozycje || []) {
    if (p.x < x0 - 300 || p.x > x1 + 300 || p.y < y0 - 300 || p.y > y1 + 300) continue;
    const rz = p.rzut || rzutPozycji?.(p);
    if (!rz) continue;
    for (const q of stopkiBudynku({ x: p.x, y: p.y, obrot: p.obrot, dl: rz[0], gl: rz[1], luk: p.luk })) {
      let qx0 = Infinity, qy0 = Infinity, qx1 = -Infinity, qy1 = -Infinity;
      for (const [x, y] of q) { if (x < qx0) qx0 = x; if (x > qx1) qx1 = x; if (y < qy0) qy0 = y; if (y > qy1) qy1 = y; }
      if (qx1 < x0 || qx0 > x1 || qy1 < y0 || qy0 > y1) continue;
      stopki.push({ q, qx0, qy0, qx1, qy1 });
    }
  }
  return (x, y) => {
    let m = Infinity;
    for (const s of stopki) {
      if (x < s.qx0 - m || x > s.qx1 + m || y < s.qy0 - m || y > s.qy1 + m) continue;
      const q = s.q;
      let w = false;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) w = !w;
      if (w) return 0;
      for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; const d = odlOdcinka(x, y, a[0], a[1], b[0], b[1]); if (d < m) m = d; }
    }
    return m;
  };
}

/**
 * Wypełnienia całego układu (`ukladMiasta` / `ukladPlanszy` z polem `wypelnienia`):
 * { dane: { kawalki, liczby }, propy, miejsca, liczby }. Opcje: `katalog` (rzuty propów — `katalogPropow(manifest)`),
 * `ziarno`, `kamera` — kierunek na gruncie od miejsca do kamery (domyślnie [0, −1]: kamera pochylona z północą u góry,
 * jak gra; null — bez oceny przedpola), `plan` — plan miasta (`planMiasta`: parki i wyspy rond; bez planu — tylko
 * układ), `rzutPozycji(p)` → [dl, gl] (budowle bez `rzut`; domyślnie wieże `ccg` z katalogu stref), `gatunki` —
 * katalog drzew lasów (`katalogDrzew`, `src/game/cityPlan/lasy.js`): drzewa trawników, zagajników parków i wysp rond
 * jako { rodzina: 'las', gatunek, wariant, … } (gatunek dominujący obszaru, w parkach — skupiska, gęstsze zagajniki
 * z krzewami na skraju i podszytem); null — dawne `drzewo` 1–3 (wynik bit w bit jak bez lasów), `P` (nastawy).
 */
export function wypelnieniaMiasta(uklad, { katalog = null, ziarno = 0, kamera = [0, -1], plan = null, rzutPozycji = rzutDomyslny, gatunki = null, P = WYPELNIENIA } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const W = uklad.wypelnienia;
  const B = new Bufor(1000);
  const propy = [], miejsca = [];
  const liczby = { kwartaly: 0, szablony: 0, strefy: 0, parki: 0, wyspy: 0, fartuchy: 0, sciezki: 0, zabawy: 0, place: 0, ogrody: 0, boiska: 0, kaciki: 0, meble: 0, ludzie: 0, drzewa: 0, propy: 0, czasMs: 0 };
  const zlicz = (rodzaj) => { if (rodzaj === 'plac') liczby.place++; else if (rodzaj === 'ogrod') liczby.ogrody++; else liczby.zabawy++; };
  const teraz = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const czasy = {};
  let tc = teraz();
  const etap = (nazwa) => { const t = teraz(); czasy[nazwa] = Math.round(t - tc); tc = t; };
  const dodajPropy = (lista, x, y, ob) => {
    const c = Math.cos(ob), s = Math.sin(ob);
    for (const q of lista) {
      const p = { rodzina: q.rodzina, wariant: q.wariant, x: r2(x + q.x * c - q.y * s), y: r2(y + q.x * s + q.y * c), z: q.z, kat: r4(q.kat + ob), skala: q.skala ?? 1, ziarno: q.ziarno };
      if (q.gatunek) p.gatunek = q.gatunek;       // drzewo gatunku (lasy) — rodzina 'las'
      propy.push(p);
    }
  };
  /**
   * Drzewa wolnej ziemi jako propy. Bez gatunków — dawne `drzewo` 1–3. Z gatunkami (`gatunki` — katalog lasów): rodzina
   * 'las' z gatunkiem dominującym obszaru (hasz `zs`) albo — z `kepy` (zagajniki parku) — dominującym skupiska (oczko
   * kratki szumu zagajnika), domieszka innego gatunku, skala z przedziału wysokości gatunku.
   */
  const drzewaDoPropow = (lista, zz, zs = 0, kepy = null) => {
    if (!gatunki) return lista.map((t) => ({ rodzina: 'drzewo', wariant: t.wariant, x: t.x, y: t.y, z: zz, kat: r4(t.ziarno * 2 * Math.PI), skala: t.skala, ziarno: t.ziarno }));
    const dom = gatunekObszaru(gatunki, h01(zs, 97));
    return lista.map((t, k) => {
      let g = kepy ? gatunekObszaru(gatunki, h01(zs, 98, Math.round(t.x / kepy.skala), Math.round(t.y / kepy.skala))) : dom;
      if (h01(zs, 99, k) < LASY.miasto.domieszka) g = gatunekObszaru(gatunki, h01(zs, 100, k));
      const d = drzewoGatunku(gatunki, g, h01(zs, 101, k), h01(zs, 102, k), LASY, kepy ? Infinity : t.korona ?? LASY.miasto.koronaMaks);
      return { rodzina: 'las', gatunek: d.gatunek, wariant: d.wariant, x: t.x, y: t.y, z: zz, kat: r4(t.ziarno * 2 * Math.PI), skala: d.skala, ziarno: t.ziarno };
    });
  };
  /** Krzewy i podszyt zagajników (`krzewyZagajnikow`) jako propy 'las'. */
  const krzewyDoPropow = (lista, zz) => lista.map((t) => {
    const d = drzewoGatunku(gatunki, t.gatunek, t.hA, t.hB);
    return { rodzina: 'las', gatunek: d.gatunek, wariant: d.wariant, x: t.x, y: t.y, z: zz, kat: r4(t.ziarno * 2 * Math.PI), skala: d.skala, ziarno: t.ziarno };
  });

  /**
   * Plan obszaru w świecie: T = { x, y, ob } (układ planu → świat), `zs` — ziarno egzemplarza (rodzaje kącików
   * i mebli), `rodzajDla(m, k)` — rodzaj k-tego miejsca.
   */
  const zastosujPlan = (pl, T, zs, rodzajDla, kepyDrzew = null) => {
    const c = Math.cos(T.ob), s = Math.sin(T.ob);
    const doSw = (x, y) => [T.x + x * c - y * s, T.y + x * s + y * c];
    pl.miejsca.forEach((m, k) => {
      const rodzaj = rodzajDla(m, k);
      const [x, y] = doSw(m.x, m.y);
      if (rodzaj === 'boisko' && m.boisko) {
        const [L, Wb] = m.boisko;
        nawierzchniaBoiska(B, x, y, L, Wb, m.kat + T.ob, P);
        dodajPropy(propyBoiska(m.x, m.y, L, Wb, m.kat, zs + 17 * k, katalog, P.z.boisko), T.x, T.y, T.ob);
        miejsca.push({ rodzaj, x: r2(x), y: r2(y), r: r2(Math.hypot(L, Wb) / 2) });
        liczby.boiska++;
        return;
      }
      const r = promienMiejsca(rodzaj, m.d, P);
      nawierzchniaMiejsca(B, rodzaj, x, y, r, P);
      dodajPropy(propyMiejsca({ rodzaj, x: m.x, y: m.y, r }, zs + 17 * k, katalog, P), T.x, T.y, T.ob);
      miejsca.push({ rodzaj, x: r2(x), y: r2(y), r: r2(r) });
      zlicz(rodzaj);
    });
    for (const sc of pl.sciezki) {
      const [x0, y0] = doSw(sc.x0, sc.y0), [x1, y1] = doSw(sc.x1, sc.y1);
      pas(B, x0, y0, x1, y1, P.sciezka.szer, R.sciezka, P.z.droga);
      liczby.sciezki++;
    }
    pl.kaciki.forEach((q, k) => {
      const wyb = rodzajKacika(q.r, h01(zs, 91 + k, Math.round(q.x * 8), Math.round(q.y * 8)));
      if (!wyb) return;
      const [rodzaj, rp] = wyb;
      const [x, y] = doSw(q.x, q.y);
      nawierzchniaKacika(B, rodzaj, x, y, rp, P);
      const zz = rodzaj === 'pomnik' ? P.z.plac : rodzaj === 'zabawa_mala' ? P.z.zabawa : P.z.droga;
      dodajPropy(propyKacika(rodzaj, q.x, q.y, rp, q.kat, zs + 31 * k + 7, katalog, zz), T.x, T.y, T.ob);
      miejsca.push({ rodzaj: `kacik:${rodzaj}`, x: r2(x), y: r2(y), r: rp });
      liczby.kaciki++;
    });
    const off = Math.floor(h01(zs, 92) * MEBLE.length);
    const meble = [];
    pl.meble.forEach((q, k) => {
      if (h01(zs, 93, k) < P.meble.przerwa) return;          // przerwy — bez rytmu co krok
      const rodzina = MEBLE[(k + off) % MEBLE.length];
      const czl = rodzina === 'czlowiek';
      meble.push({ rodzina, wariant: czl ? 1 + Math.floor(h01(zs, 94, k) * 4) : 0, x: q.x, y: q.y, z: P.z.fartuch + 0.02, kat: czl ? q.kat + (h01(zs, 95, k) - 0.5) * 2.5 : q.kat, skala: 1, ziarno: r4(h01(zs, 96, k)) });
    });
    dodajPropy(meble, T.x, T.y, T.ob);
    liczby.meble += meble.length;
    dodajPropy(drzewaDoPropow(pl.drzewa, P.z.trawnik, zs, kepyDrzew), T.x, T.y, T.ob);
    liczby.drzewa += pl.drzewa.length;
    if (pl.krzewy?.length) { dodajPropy(krzewyDoPropow(pl.krzewy, P.z.trawnik), T.x, T.y, T.ob); liczby.krzewy = (liczby.krzewy || 0) + pl.krzewy.length; }
    dodajPropy(pl.ludzie.map((q) => ({ rodzina: 'czlowiek', wariant: 1 + Math.floor(q.ziarno * 4), x: q.x, y: q.y, z: P.z.droga, kat: q.kat, skala: 1, ziarno: q.ziarno })), T.x, T.y, T.ob);
    // rabaty kwiatowe (wzór gruntu `rabata`, p = promień + motyw / 100); motyw z haszu egzemplarza — oczka szablonu różne
    for (const [k, q] of (pl.rabaty || []).entries()) {
      const [x, y] = doSw(q.x, q.y);
      const motyw = (q.motyw + Math.floor(h01(zs, 131) * P.rabaty.motywy) + (h01(zs, 132, k) < 0.3 ? 1 : 0)) % P.rabaty.motywy;
      // strona z modelami mebli ulicy stawia prawdziwe kwiaty (`P.rabaty.model` — promień modelu [m]); bez nich zostaje wzór gruntu
      if (P.rabaty.model) { dodajPropy([{ rodzina: 'rabata', wariant: motyw + 1, x: q.x, y: q.y, z: P.z.trawnik, kat: 2 * Math.PI * h01(zs, 133, k), skala: q.r / P.rabaty.model, ziarno: h01(zs, 134, k) }], T.x, T.y, T.ob); continue; }
      B.zacznij('grunt', x, y).pedzel(R.rabata, null, Math.round(q.r * 10) / 10 + motyw / 100);
      const obw = [], uv = [];
      for (let a = 0; a < 16; a++) { const t = (2 * Math.PI * a) / 16; obw.push([x + q.r * Math.cos(t), y + q.r * Math.sin(t)]); uv.push([q.r * Math.cos(t), q.r * Math.sin(t)]); }
      B.wachlarz(x, y, P.z.rabata, obw, true, [0, 0], uv);
    }
    liczby.rabaty = (liczby.rabaty || 0) + (pl.rabaty?.length || 0);
    liczby.ludzie += pl.ludzie.length;
  };

  if (W) {
    // — KWARTAŁY Z ELEMENTÓW: plan raz na szablon i obrót oczka (kierunek kamery w układzie oczka), w każdym oczku obrót
    //   i przesunięcie; rodzaje miejsc, kącików i mebli — z haszu położenia oczka (te same szablony różnią się dziedzińcem)
    const planySzablonu = new Map();
    for (const kw of W.kwartaly || []) {
      const szablon = W.szablony?.[kw.szablon];
      if (!szablon || !kw.dl || !kw.gl) continue;
      const ob = ((kw.obrot % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const kluczPlanu = `${kw.szablon}|${Math.round(ob * 1000)}`;
      let pl = planySzablonu.get(kluczPlanu);
      if (!pl) {
        const stopki = [];
        for (const q of szablon) for (const st of stopkiBudynku({ x: q.x, y: q.y, obrot: q.obrot, dl: q.dl, gl: q.gl, luk: q.luk })) stopki.push(st);
        const wz = wolnaZiemia({ prost: { dl: kw.dl, gl: kw.gl }, stopki, h: P.h });
        const zs = Math.floor(h01(ziarno, 501, kw.poziom, Number(String(kw.szablon).split('|')[1]) || 0) * 1e6);
        // kierunek kamery w układzie oczka: R(−obrót) · kamera
        const c0 = Math.cos(kw.obrot), s0 = Math.sin(kw.obrot);
        const kam = kamera ? [kamera[0] * c0 + kamera[1] * s0, -kamera[0] * s0 + kamera[1] * c0] : null;
        const budynki = szablon.filter((q) => q.luk).map((q) => ({ x: q.x, y: q.y, obrot: q.obrot, luk: q.luk, gl: q.gl, rola: q.rola }));
        pl = planObszaru(wz, { ziarno: zs, ile: P.miejscNaKwartal, placeDozwolone: true, kamera: kam, P, budynki });
        planySzablonu.set(kluczPlanu, pl);
        liczby.szablony++;
      }
      // trawnik pod oczkiem (wzór w układzie oczka — pasy koszenia wzdłuż kwartału, p = 1); kwartał w strefie (plansza)
      // leży na trawniku strefy — bez drugiej warstwy (walka o głębię)
      if (kw.strefa === undefined) {
        const c = Math.cos(kw.obrot), s = Math.sin(kw.obrot), hx = kw.dl / 2, hy = kw.gl / 2;
        const rog = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
        B.zacznij('grunt', kw.x, kw.y).pedzel(R.trawnik, null, 1);
        B.quadPoziomy(rog.map(([u, v]) => [kw.x + u * c - v * s, kw.y + u * s + v * c]), P.z.trawnik, rog.map((q) => q[0]), rog.map((q) => q[1]));
      }
      const zk = Math.floor(h01(ziarno, 503, Math.round(kw.x), Math.round(kw.y)) * 1e6);
      zastosujPlan(pl, { x: kw.x, y: kw.y, ob: kw.obrot }, zk, (m, k) => rodzajMiejsca(m.d, h01(zk, 31, k), P, true, !!m.boisko));
      liczby.kwartaly++;
    }
    etap('kwartaly');

    // — STREFY ŁUKÓW: trawnik (poziomy 0–2) albo płyty placu miejskiego (3–4) pod strefą, raster z budynkami układu;
    //   kwartały z szablonów leżące w strefie (plansza) są w rastrze przeszkodą — ich ziemię wypełnia plan szablonu
    const poz = uklad.pozycje;
    const KOM = 300, kratka = new Map();
    for (let i = 0; i < poz.length; i++) {
      const k = Math.floor(poz[i].x / KOM) * 65536 + Math.floor(poz[i].y / KOM);
      if (!kratka.has(k)) kratka.set(k, []);
      kratka.get(k).push(i);
    }
    const kwStrefy = new Map();
    for (const kw of W.kwartaly || []) if (kw.strefa !== undefined) { if (!kwStrefy.has(kw.strefa)) kwStrefy.set(kw.strefa, []); kwStrefy.get(kw.strefa).push(kw); }
    const wKwartale = (lista, x, y) => lista.some((kw) => {
      const c = Math.cos(kw.obrot), s = Math.sin(kw.obrot), u = (x - kw.x) * c + (y - kw.y) * s, v = -(x - kw.x) * s + (y - kw.y) * c;
      return Math.abs(u) <= kw.dl / 2 + 0.5 && Math.abs(v) <= kw.gl / 2 + 0.5;
    });
    (W.strefy || []).forEach((st, nr) => {
      const lv = st.poziom || 0;
      let tr = null, pierscienie = null;
      try { tr = st.plyta || naTrojkaty(st.ksztalt, { tol: 0.05 }); pierscienie = naWielokaty(st.ksztalt, { tol: 0.05 }).map((q) => q.p); } catch { return; }
      if (!tr?.indeksy.length || !pierscienie.length) return;
      const rr = ramkaKsztaltu(st.ksztalt);
      const sx = (rr.x0 + rr.x1) / 2, sy = (rr.y0 + rr.y1) / 2;
      plytaKsztaltu(B, tr, R[st.nawierzchnia] ?? (lv >= 3 ? R.sciezka : R.trawnik), P.z.trawnik, sx, sy, 0);
      const kwS = kwStrefy.get(st.id) || [];
      // budowle w ramce strefy (+ 60 m): stopki do rastra; elementy pierzei strefy (poza kwartałami) — meble chodników
      const stopki = [], budynki = [];
      for (const kw of kwS) for (const q of stopkiBudynku({ x: kw.x, y: kw.y, obrot: kw.obrot, dl: kw.dl, gl: kw.gl })) stopki.push(q);
      const widziane = new Set();
      for (let a = Math.floor((rr.x0 - 60) / KOM); a <= Math.floor((rr.x1 + 60) / KOM); a++) {
        for (let b = Math.floor((rr.y0 - 60) / KOM); b <= Math.floor((rr.y1 + 60) / KOM); b++) {
          for (const i of kratka.get(a * 65536 + b) || []) {
            if (widziane.has(i)) continue;
            widziane.add(i);
            const p = poz[i];
            if (p.x < rr.x0 - 60 || p.x > rr.x1 + 60 || p.y < rr.y0 - 60 || p.y > rr.y1 + 60) continue;
            const rz = p.rzut || rzutPozycji?.(p);
            if (!rz) continue;
            for (const q of stopkiBudynku({ x: p.x, y: p.y, obrot: p.obrot, dl: rz[0], gl: rz[1], luk: p.luk })) stopki.push(q);
            if (p.luk && p.strefa === st.id && !wKwartale(kwS, p.x, p.y)) budynki.push({ x: p.x, y: p.y, obrot: p.obrot, luk: p.luk, gl: rz[1], rola: p.rola });
          }
        }
      }
      const wz = wolnaZiemia({ pierscienie, stopki, h: P.hStrefy });
      const zs = Math.floor(h01(ziarno, 601, Math.round(rr.x0), Math.round(rr.y0)) * 1e6) + nr;
      const pl = planObszaru(wz, { ziarno: zs, ile: P.miejscNaStrefe, placeDozwolone: true, kamera, P, budynki });
      zastosujPlan(pl, { x: 0, y: 0, ob: 0 }, zs, (m, k) => rodzajMiejsca(m.d, h01(zs, 31, k), P, true, !!m.boisko));
      liczby.strefy++;
    });
    etap('strefy');

    // — CHODNIKI wokół elementów pierzei (cały układ): za tyłem i szczytami, przed frontem tylko rząd wewnętrzny
    //   (front rzędu 0 stoi przy chodniku ulicy); sąsiednie fartuchy na trzech wysokościach (nachodzą na szczytach)
    let n = 0;
    for (const p of poz) {
      if (p.lz !== 'pierzeja' || !p.luk) continue;
      const przod = p.rola === 'wnetrze' ? P.fartuch : 0;
      fartuch(B, p, przod, P.fartuch, P.fartuch, P.z.fartuch + 0.01 * (n % 3), P);
      n++;
    }
    liczby.fartuchy = n;
    etap('fartuchy');
  }

  // — PARKI planu (grunt `park` warstwy gruntu zostaje): plac w środku, boiska, place zabaw i ogrody, kąciki, aleje do
  //   ulic, zagajniki; w parku nie ma budynków, więc ścieżki biegną od miejsc do brzegu działki (chodnik ulicy)
  //   (z gatunkami drzew — lasy: zagajniki gęstsze, gatunek dominujący skupiska, krzewy na skraju i podszyt)
  const PP = { ...P, drzewa: { ...P.drzewa, ...P.park.drzewa, ...(gatunki ? { odstep: P.park.las.odstep, naPole: P.park.las.naPole } : {}) }, sciezka: { ...P.sciezka, maksDl: P.park.sciezkaMaks }, rabaty: { ...P.rabaty, naPole: 650, wokolDrzew: 0.06, przyDrodze: 7 } };
  for (const park of parkiPlanu(plan)) {
    const wz = wolnaZiemia({ pierscienie: park.czworokaty, stopki: [], h: P.park.h });
    let pole = 0;
    for (const q of park.czworokaty) { let a = 0; for (let k = 0; k < 4; k++) a += q[k][0] * q[(k + 1) % 4][1] - q[(k + 1) % 4][0] * q[k][1]; pole += Math.abs(a) / 2; }
    const zs = Math.floor(h01(ziarno, 701, park.nr) * 1e6);
    const pl = planObszaru(wz, { ziarno: zs, ile: Math.max(2, Math.min(8, Math.round(pole / P.park.naMiejsce))), placeDozwolone: true, kamera, P: PP, gatunki, odBudynkow: gatunki ? odlDoBudowli(uklad, wz, rzutPozycji) : null });
    // pierwsze (najlepsze) miejsce — plac, dalej z haszu (bez drugiego placu)
    zastosujPlan(pl, { x: 0, y: 0, ob: 0 }, zs, (m, k) => (k === 0 && m.d >= P.plac.minR ? 'plac' : rodzajMiejsca(m.d, h01(zs, 33, k), P, false, !!m.boisko)), PP.drzewa.kepy);
    liczby.parki++;
  }

  // — WYSPY ROND (zieleń w pierścieniu ronda, na wysokości chodnika): pomnik — rzeźba świetlna w skali wyspy — na
  //   kamiennym kole i pierścienie drzew wzdłuż elipsy wyspy
  for (const [nr, r] of (plan?.ronda || []).entries()) {
    const A = r.a - r.pas / 2 - 0.5, Bp = r.b - r.pas / 2 - 0.5;
    if (A < P.wyspa.minPol || Bp < P.wyspa.minPol) continue;
    const c = Math.cos(r.obrot), s = Math.sin(r.obrot);
    const zw = 0.15;
    const rd = Math.min(9, 0.3 * Math.min(A, Bp));
    kolo(B, r.x, r.y, rd, R.plac_kamien, zw + 0.02, [P.noc.plac[0], P.noc.plac[1], P.noc.plac[2], -rd / 0.75]);
    const zs = Math.floor(h01(ziarno, 801, nr) * 1e6);
    propy.push({ rodzina: 'rzezba', wariant: 0, x: r2(r.x), y: r2(r.y), z: zw + 0.02, kat: r4(h01(zs, 1) * 2 * Math.PI), skala: r4(Math.max(1.2, Math.min(2.6, rd / 3))), ziarno: r4(h01(zs, 2)) });
    let nd = 0;
    for (const f of [0.55, 0.82]) {
      const a = (A - P.wyspa.odBrzegu) * f / 0.82, b = (Bp - P.wyspa.odBrzegu) * f / 0.82;
      if (Math.min(a, b) < rd + 4) continue;
      const obw = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
      const n = Math.max(6, Math.floor(obw / P.wyspa.odstepDrzew));
      for (let k = 0; k < n; k++) {
        const t = ((k + (f > 0.6 ? 0.5 : 0)) / n) * 2 * Math.PI;
        const lx = a * Math.cos(t), ly = b * Math.sin(t);
        const zt = r4(h01(zs, 10 + nd, k));
        if (gatunki) {
          // lasy: jeden gatunek na pierścień
          const d = drzewoGatunku(gatunki, gatunekObszaru(gatunki, h01(zs, 40, f > 0.6 ? 1 : 0)), h01(zs, 20, nd), h01(zs, 30, nd));
          propy.push({ rodzina: 'las', gatunek: d.gatunek, wariant: d.wariant, x: r2(r.x + lx * c - ly * s), y: r2(r.y + lx * s + ly * c), z: zw, kat: r4(zt * 2 * Math.PI), skala: d.skala, ziarno: zt });
        } else propy.push({ rodzina: 'drzewo', wariant: 1 + Math.floor(h01(zs, 20, nd) * 3), x: r2(r.x + lx * c - ly * s), y: r2(r.y + lx * s + ly * c), z: zw, kat: r4(zt * 2 * Math.PI), skala: r4(0.9 + 0.25 * h01(zs, 30, nd)), ziarno: zt });
        nd++;
      }
    }
    liczby.drzewa += nd;
    liczby.wyspy++;
  }
  etap('parki');
  const kawalki = B.wynik();
  etap('bufor');
  liczby.czasy = czasy;
  liczby.propy = propy.length;
  liczby.czasMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  return { dane: { wersja: 1, kawalek: 1000, kawalki, liczby: { trojkaty: B.trojkaty, kawalki: kawalki.length } }, propy, miejsca, liczby };
}
