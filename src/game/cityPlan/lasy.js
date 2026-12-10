// Plan miasta — LASY I GATUNKI DRZEW (strona złożonego miasta; obraz: `dema/budynki-miasta/lasy3D.js`, grunt pod lasem:
// `src/3d/miasto/gruntMiasta3D.js`). Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
//
//  - KATALOG DRZEW (`KATALOG_DRZEW`, `katalogDrzew(manifest)`): gatunki (dąb, brzoza, świerk, sosna, topola, krzew,
//    podszyt) z wariantami — pozycja katalogu = gatunek-wariant = model z zestawu `drzewa-<styl>.glb` (umowa `drzewa-1`).
//    Stała zapasowa ma wymiary z umowy (środek przedziałów), manifest nadpisuje je wymiarami modeli.
//  - MAPA POKRYCIA TERENU (`mapaLasow(plan)`): raster `krok` m na prostokącie terenu warstwy gruntu (±(R + 1600) — jak
//    domyślne okno terenu `gruntMiasta`), kanały Uint8: `las` (gęstość drzewostanu), `laka` (łąka zamiast pól: pas przy
//    obrysie, brzegi wody, pobocza dróg, polany, rąbek wokół lasu), `typ` (drzewostan: 0 bór … 128 mieszany … 255
//    liściasty, ciągły szum niskiej częstotliwości), `wiek` (wysokość drzewostanu). Las rośnie tylko ZA OBRYSEM miasta
//    (i poza oczkami planu wystającymi za obrys) z pasem łąki `odMiasta`, na lądzie (≥ `odWody` od morza i kanału), poza
//    korytarzami dróg i kolei. Kształt: szum fBm (próg z kwantyla — udział lasu w ziemi za obrysem `plamy.udzial`),
//    polany (dziury z szumu średniej skali), miękki skraj (gęstość rośnie od brzegu). Do mapy indeks odcinków
//    (drogi, kolej, kanał) do testu dokładnego pnia (`wolnyPien`).
//  - DRZEWA KOMÓRKI (`drzewaKomorki(mapa, katalog, kx, ky)`): komórka `komorka` m, kandydaci w siatce `siatka` ×
//    `siatka` z rozrzutem z haszu; wynik zależy tylko od mapy, ziarna i (kx, ky) — komórki liczy się leniwie, w dowolnej
//    kolejności. RANGA HIERARCHICZNA: punkt siatki o i, j podzielnych przez 2^L ma rangę w paśmie [4^−(L+1), 4^−L)
//    (najrzadszy poziom — [0, 4^−Lmax)), więc PREFIKS listy posortowanej po randze (ranga < f) to las równomiernie
//    przerzedzony do ułamka f — obraz przerzedza z oddali przez prefiks, bez liczenia na nowo. Krzewy i podszyt —
//    osobna, rzadsza siatka z własną rangą tego samego rodzaju.
//  - DRZEWA MIEJSKIE (`gatunekObszaru`, `drzewoGatunku`): gatunek dominujący obszaru i skala drzewa gatunku — czyta je
//    `wypelnieniaMiasta(…, { gatunki })` (trawniki kwartałów i stref, zagajniki parków, wyspy rond).

import { promienObrysuZ } from './siatkaMiasta.js';
import { uzycieW } from './zapytaniaPlanu.js';

const z = (o) => Object.freeze(o);

/** Nastawy [m] — wszystkie liczby strojenia lasu w jednym miejscu. */
export const LASY = z({
  // — mapa pokrycia
  krok: 20,                      // raster mapy
  zapasTerenu: 1600,             // prostokąt mapy ±(R + zapas) — jak okno terenu warstwy gruntu
  odMiasta: 40,                  // pas łąki między miastem (obrys i oczka planu za nim) a lasem
  skrajMiasta: 110,              // dalej od miasta gęstość lasu rośnie do pełnej na tej szerokości
  odWody: 15, skrajWody: 40,     // las ≥ 15 m od morza i kanału, pełny ~55 m dalej
  odDrogi: 12, skrajDrogi: 30,   // korytarz drogi: pół szerokości + 12 m; gęstość pełna 30 m dalej
  kolejSzer: 16,                 // szerokość pasa estakady kolei (do korytarza)
  lakaMiasta: 170,               // łąka zamiast pól przy obrysie (do tej odległości, gaśnie od 60%)
  lakaWody: 90,                  // łąka na brzegach wody
  lakaDrogi: 45,                 // łąka na poboczach dróg (od krawędzi korytarza)
  plamy: z({ skala: 1500, oktawy: 4, udzial: 0.58, miekkosc: 0.05, rabek: 0.06 }),  // fBm: plamy lasu; rąbek łąki wokół
  polany: z({ skala: 240, oktawy: 2, prog: 0.68, miekkosc: 0.06 }),                // dziury w lesie (szum średniej skali)
  drzewostan: z({ skala: 3400 }),                                                  // typ: bór ↔ liściasty
  wiek: z({ skala: 700, min: 0.35 }),                                              // wysokość drzewostanu
  postrzepienie: z({ skala: 70, sila: 0.25 }),                                     // drobny szum skraju (bez prostych linii)
  progGestosci: 10,              // las < tyle (0…255) — 0 (bez pojedynczych drzew w polu)
  // — drzewa komórki
  komorka: 192,                  // bok komórki [m] (32 × 32 kandydatów co 6 m)
  siatka: 32,                    // kandydatów na bok (potęga 2)
  rozrzut: 0.5,                  // rozrzut kandydata z węzła siatki [× odstęp] (0,5 = całe oczko: bez widocznych rzędów)
  rozrzutPoziomu: 2,             // punkt poziomu L rangi: rozrzut × min(2^L, tyle) — las przerzedzony też bez kratki
  gestosc: 0.92,                 // prawdopodobieństwo drzewa przy pełnej gęstości mapy
  zwarcie: 4.0,                  // korona większa — rzadziej: p × min(1, (zwarcie / rKorony)²) (zwarcie koron jak w lesie)
  skupiska: z({ skala: 95, sila: 1.4 }),   // gatunki w skupiskach (szum średniej skali, nie hasz na drzewo)
  skrajLasu: z({ od: 0.3, do: 0.85, nizsze: 0.35, brzozy: 2.2 }), // skraj (gęstość mapy od…do): niższe drzewa, brzozy
  krzewy: z({ siatka: 16, skraj: 0.75, podszyt: 0.4, polany: 0.5, runo: 0.07 }), // siatka 12 m; p krzewu na skraju, podszytu i runa (kłody, pniaki, głazy) w lesie
  // — drzewa miejskie (wypełnienia): wagi gatunku dominującego, udział drugiego gatunku, niższe niż w lesie
  //   `koronaMaks` — największy promień korony drzewa trawnika między budynkami (pień stoi ≥ 4 m od ściany)
  miasto: z({ wagi: z({ dab: 0.27, buk: 0.22, brzoza: 0.25, topola: 0.18, swierk: 0.08 }), domieszka: 0.22, wysokosc: 0.82, koronaMaks: 5.4 })
});

/**
 * Gatunki (umowa `drzewa-1`): grupa, liczba wariantów, przedziały wysokości i promienia korony [m]. Stała zapasowa —
 * testy w Node nie potrzebują pliku zestawu.
 */
export const GATUNKI = z([
  z({ nazwa: 'dab', grupa: 'lisciaste', warianty: 3, wysokosc: z([11, 16]), rKorony: z([4.0, 5.5]) }),
  z({ nazwa: 'brzoza', grupa: 'lisciaste', warianty: 3, wysokosc: z([12, 17]), rKorony: z([2.2, 3.0]) }),
  z({ nazwa: 'swierk', grupa: 'iglaste', warianty: 3, wysokosc: z([14, 22]), rKorony: z([2.6, 3.8]) }),
  z({ nazwa: 'sosna', grupa: 'iglaste', warianty: 3, wysokosc: z([16, 24]), rKorony: z([3.0, 4.5]) }),
  z({ nazwa: 'topola', grupa: 'smukle', warianty: 2, wysokosc: z([16, 24]), rKorony: z([1.5, 2.2]) }),
  z({ nazwa: 'krzew', grupa: 'krzew', warianty: 3, wysokosc: z([1.4, 2.8]), rKorony: z([1.0, 1.8]) }),
  z({ nazwa: 'podszyt', grupa: 'podszyt', warianty: 3, wysokosc: z([0.5, 1.6]), rKorony: z([0.5, 1.0]) }),
  // gatunki ze `skala` [min, max]: wysokość drzewa = wysokość MODELU wariantu × skala (warianty różnią się wielkością —
  // wspólny przedział wysokości gatunku zrównałby je): buk i suche drzewo z dodatku Easy Tree, runo leśne
  z({ nazwa: 'buk', grupa: 'lisciaste', warianty: 4, wysokosc: z([11, 18]), rKorony: z([3.6, 8.1]), skala: z([0.8, 1.15]) }),
  z({ nazwa: 'suche', grupa: 'martwe', warianty: 2, wysokosc: z([7, 9.5]), rKorony: z([2.5, 3.0]), skala: z([0.85, 1.3]) }),
  z({ nazwa: 'runo', grupa: 'runo', warianty: 4, wysokosc: z([0.6, 7.5]), rKorony: z([0.7, 2.0]), skala: z([0.8, 1.25]) })
]);
const DRZEWA_LASU = z(['dab', 'brzoza', 'swierk', 'sosna', 'topola', 'buk', 'suche']);
/** Skład drzewostanu: bór, mieszany, liściasty (udziały gatunków; `typ` mapy interpoluje między nimi). */
const SKLAD = z({
  bor: z({ swierk: 0.43, sosna: 0.45, brzoza: 0.1, dab: 0, topola: 0, buk: 0, suche: 0.02 }),
  mieszany: z({ swierk: 0.19, sosna: 0.17, brzoza: 0.21, dab: 0.17, topola: 0.08, buk: 0.165, suche: 0.015 }),
  lisciasty: z({ swierk: 0, sosna: 0, brzoza: 0.26, dab: 0.27, topola: 0.17, buk: 0.29, suche: 0.01 })
});

const sr = (p) => (p[0] + p[1]) / 2;

/**
 * Katalog pozycji (gatunek-wariant) — kolejność: gatunki jak w `GATUNKI`, warianty rosnąco. Pozycja: { nazwa, gatunek,
 * grupa, wariant, wysokosc, rKorony, zKorony, rPnia, rzut, lod } (wymiary MODELU, z manifestu albo środki przedziałów),
 * gatunek: { nazwa, grupa, warianty, wysokosc: [min, max], rKorony: [min, max], wpisy: [indeksy pozycji] }.
 */
function zbudujKatalog(gatunki, modele = null) {
  const wpisy = [], listaG = [];
  for (const g of gatunki) {
    const idx = [];
    for (let w = 1; w <= g.warianty; w++) {
      const m = modele?.get(`${g.nazwa}-${w}`) || null;
      const h = Number.isFinite(m?.wysokosc) && m.wysokosc > 0 ? m.wysokosc : sr(g.wysokosc);
      const rk = Number.isFinite(m?.rKorony) && m.rKorony > 0 ? m.rKorony : sr(g.rKorony);
      idx.push(wpisy.length);
      wpisy.push(z({
        nazwa: `${g.nazwa}-${w}`, gatunek: g.nazwa, grupa: g.grupa, wariant: w, wysokosc: h, rKorony: rk,
        zKorony: z(m?.zKorony ? [...m.zKorony] : [h * (g.grupa === 'iglaste' ? 0.15 : 0.35), h]),
        rPnia: Number.isFinite(m?.rPnia) ? m.rPnia : g.grupa === 'krzew' || g.grupa === 'podszyt' || g.grupa === 'runo' ? 0 : 0.15 + 0.02 * h,
        rzut: m?.rzut ? z({ ...m.rzut }) : null, lod: m?.lod ? z(m.lod.map((q) => z({ ...q }))) : null
      }));
    }
    listaG.push(z({ nazwa: g.nazwa, grupa: g.grupa, warianty: g.warianty, wysokosc: g.wysokosc, rKorony: g.rKorony, skala: g.skala || null, wpisy: z(idx) }));
  }
  const wg = {};
  for (const g of listaG) wg[g.nazwa] = g;
  return z({ wpisy: z(wpisy), gatunki: z(listaG), wg: z(wg) });
}

/** Katalog zapasowy (bez pliku zestawu). */
export const KATALOG_DRZEW = zbudujKatalog(GATUNKI);

/**
 * Katalog z manifestu zestawu (`umowa: 'drzewa-1'`): liczba wariantów gatunku z `gatunki` manifestu (gatunki spoza
 * tabeli `GATUNKI` pomija), wymiary pozycji z `drzewa` (model) — przedziały wysokości i korony gatunku zostają z tabeli
 * (skala drzewa = wysokość z przedziału / wysokość modelu). Bez manifestu — `KATALOG_DRZEW`.
 */
export function katalogDrzew(manifest) {
  if (!manifest || !Array.isArray(manifest.drzewa)) return KATALOG_DRZEW;
  const modele = new Map();
  for (const d of manifest.drzewa) if (d?.nazwa) modele.set(d.nazwa, d);
  const gat = GATUNKI.map((g) => {
    const mg = (manifest.gatunki || []).find((q) => q.nazwa === g.nazwa);
    let n = Number.isFinite(mg?.warianty) ? mg.warianty | 0 : 0;
    if (!n) while (modele.has(`${g.nazwa}-${n + 1}`)) n++;
    return { ...g, warianty: Math.max(1, n || g.warianty) };
  });
  return zbudujKatalog(gat, modele);
}

/** Indeks pozycji katalogu (gatunek, wariant 1…) albo −1. */
export function indeksWpisu(katalog, gatunek, wariant = 1) {
  const g = katalog.wg[gatunek];
  if (!g) return -1;
  return g.wpisy[Math.max(0, Math.min(g.wpisy.length - 1, (wariant | 0) - 1))];
}

// ------------------------------------------------------------------------------------------------ hasz i szum

function h01(z0, a = 0, b = 0, c = 0) {
  let h = Math.imul((z0 | 0) ^ 0x9e3779b1, 0x85ebca77);
  h ^= Math.imul(a | 0, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f);
  h ^= Math.imul(b | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 13), 0x9e3779b1);
  h ^= Math.imul(c | 0, 0x85ebca77);
  // domieszanie końcowe (fmix32): bez niego hasze różniące się tylko `c` są skorelowane (wybór gatunku i wariantu)
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Szum wartości 2D (gładki): 0…1. */
function szum(z0, x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h01(z0, xi, yi), b = h01(z0, xi + 1, yi), c = h01(z0, xi, yi + 1), d = h01(z0, xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
/** fBm z `n` oktaw (×2,03, waga ×0,5, przesunięcie oktaw), znormalizowany do 0…1. */
function fbm(z0, x, y, n) {
  let s = 0, w = 1, wsum = 0;
  for (let k = 0; k < n; k++) {
    s += w * szum(z0 + 17 * k, x + 31.7 * k, y - 11.3 * k);
    wsum += w; w *= 0.5; x *= 2.03; y *= 2.03;
  }
  return s / wsum;
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const r4 = (v) => Math.round(v * 1e4) / 1e4;

function odlOdcinka(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
  const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / L2)) : 0;
  const qx = px - x0 - t * dx, qy = py - y0 - t * dy;
  return Math.sqrt(qx * qx + qy * qy);
}

// ------------------------------------------------------------------------------------------------ mapa

/**
 * Odcinki przeszkód planu: drogi (pół szerokości + `odDrogi` — korytarz pnia), kolej (pas estakady), kanał (pół
 * szerokości + `odWody`). Wynik: { seg: Float64Array 6 × n (x0, y0, x1, y1, r — promień korytarza, pol — pół
 * szerokości bez zapasu), n, rodzaj: Uint8Array (0 droga, 1 kolej, 2 woda) }. Tylko odcinki, które sięgają za
 * 0,85 promienia obrysu (las rośnie za obrysem).
 */
function odcinkiPrzeszkod(plan, P) {
  const out = [], rodz = [];
  const zaObrysem = (x, y) => Math.sqrt(x * x + y * y) > 0.85 * promienObrysuZ(plan.obrys, x, y);
  const dodaj = (a, b, pol, zapas, rodzaj) => {
    if (!zaObrysem(a[0], a[1]) && !zaObrysem(b[0], b[1])) return;
    out.push(a[0], a[1], b[0], b[1], pol + zapas, pol);
    rodz.push(rodzaj);
  };
  const W = plan.drogi?.wezly || [];
  for (const e of plan.drogi?.krawedzie || []) {
    const A = W[e.a], B = W[e.b];
    if (!A || !B) continue;
    dodaj([A.x, A.y], [B.x, B.y], (e.szer || 26) / 2, P.odDrogi, 0);
  }
  for (const l of plan.kolej?.linie || []) {
    const p = l.punkty || [];
    for (let k = 1; k < p.length; k++) dodaj(p[k - 1], p[k], P.kolejSzer / 2, P.odDrogi, 1);
    if (l.zamknieta && p.length > 2) dodaj(p[p.length - 1], p[0], P.kolejSzer / 2, P.odDrogi, 1);
  }
  const rz = plan.rzeka;
  if (rz?.punkty?.length > 1) for (let k = 1; k < rz.punkty.length; k++) dodaj(rz.punkty[k - 1], rz.punkty[k], rz.szer / 2, P.odWody, 2);
  return { seg: Float64Array.from(out), n: rodz.length, rodzaj: Uint8Array.from(rodz) };
}

/** Indeks odcinków w kratce `G` m na prostokącie mapy (CSR): komórka zawiera odcinki, których pas (r) ją dotyka. */
function indeksOdcinkow(od, x0, y0, szer, wys, G) {
  const GW = Math.max(1, Math.ceil(szer / G)), GH = Math.max(1, Math.ceil(wys / G));
  const listy = new Map();
  for (let s = 0; s < od.n; s++) {
    const o = s * 6, r = od.seg[o + 4];
    const ax = Math.min(od.seg[o], od.seg[o + 2]) - r, bx = Math.max(od.seg[o], od.seg[o + 2]) + r;
    const ay = Math.min(od.seg[o + 1], od.seg[o + 3]) - r, by = Math.max(od.seg[o + 1], od.seg[o + 3]) + r;
    const i0 = Math.max(0, Math.floor((ax - x0) / G)), i1 = Math.min(GW - 1, Math.floor((bx - x0) / G));
    const j0 = Math.max(0, Math.floor((ay - y0) / G)), j1 = Math.min(GH - 1, Math.floor((by - y0) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      // komórka dalej od odcinka niż r + pół przekątnej — pomijam
      const cx = x0 + (i + 0.5) * G, cy = y0 + (j + 0.5) * G;
      if (odlOdcinka(cx, cy, od.seg[o], od.seg[o + 1], od.seg[o + 2], od.seg[o + 3]) > r + G * 0.7072) continue;
      const k = j * GW + i;
      let l = listy.get(k);
      if (!l) { l = []; listy.set(k, l); }
      l.push(s);
    }
  }
  const start = new Int32Array(GW * GH + 1);
  for (const [k, l] of listy) start[k + 1] = l.length;
  for (let k = 0; k < GW * GH; k++) start[k + 1] += start[k];
  const lista = new Int32Array(start[GW * GH]);
  const poz = start.slice(0, GW * GH);
  for (const [k, l] of [...listy].sort((a, b) => a[0] - b[0])) for (const s of l) lista[poz[k]++] = s;
  return { G, GW, GH, x0, y0, start, lista };
}

/**
 * Mapa pokrycia terenu. `plan` — `planMiasta` (obrys, brzeg, rzeka, drogi, kolej, oczka). Opcje: `ziarno` (szum
 * lasu; domyślnie z ziarna planu), `P` (nastawy). Wynik: { x0, y0, krok, W, H, las, laka, typ, wiek (Uint8Array W · H,
 * indeks j · W + i, środek komórki (x0 + (i + ½) krok, y0 + (j + ½) krok)), ziarno, obrys, brzeg { s, d, morze },
 * odcinki { seg, n, rodzaj }, kratka (indeks odcinków), prog (szumu plam), liczby }.
 */
export function mapaLasow(plan, { ziarno = null, P = LASY } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const zs = ziarno ?? Math.floor(h01(0x5a17, Math.round((plan.R || 0) * 7), plan.obrys?.length || 0, Math.round((plan.obrys?.[0] || 0) * 100)) * 1e6);
  // prostokąt jak KAWAŁKI terenu warstwy gruntu: okno ±(R + zapas) zaokrąglone na zewnątrz do pełnego kilometra (kawałek
  // 1 km) — inaczej na brzegu rastra las urywa się prostą linią, a teren biegnie jeszcze do końca kawałka
  const ext = plan.R + P.zapasTerenu, h = P.krok, KM = 1000;
  const x0 = Math.floor(-ext / KM) * KM, y0 = x0, x1 = (Math.floor(ext / KM) + 1) * KM;
  const W = Math.ceil((x1 - x0) / h), H = W, N = W * H;
  const obrys = plan.obrys;
  let rMin = Infinity, rMax = 0;
  for (const r of obrys) { if (r < rMin) rMin = r; if (r > rMax) rMax = r; }
  const morze = !!(plan.brzeg?.morze && plan.brzeg.s && Number.isFinite(plan.brzeg.d));
  const sx = morze ? plan.brzeg.s[0] : 0, sy = morze ? plan.brzeg.s[1] : 0, dB = morze ? plan.brzeg.d : 0;
  const PAS_OCZEK = 260;          // oczka planu wystają za obrys do ~175 m — dalej użycie tylko „poza”

  // — 1. miasto: obrys i oczka planu (nie „poza”, nie woda / brzeg) → odległość do miasta (fazowanie 3-4, ~8%)
  const INF = 1e9;
  const dM = new Float32Array(N);
  for (let j = 0; j < H; j++) {
    const y = y0 + (j + 0.5) * h;
    for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) * h, k = j * W + i;
      const r = Math.sqrt(x * x + y * y);
      if (r < 0.9 * rMin) { dM[k] = 0; continue; }
      if (r > rMax + PAS_OCZEK) { dM[k] = INF; continue; }
      const ro = promienObrysuZ(obrys, x, y);
      if (r <= ro) { dM[k] = 0; continue; }
      if (r > ro + PAS_OCZEK || !plan.oczka || !plan.siatka) { dM[k] = INF; continue; }
      const u = uzycieW(plan, x, y);
      dM[k] = u === 'poza' || u === 'woda' || u === 'brzeg' ? INF : 0;
    }
  }
  const a = h, b = h * Math.SQRT2;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    let v = dM[k];
    if (v === 0) continue;
    if (i > 0 && dM[k - 1] + a < v) v = dM[k - 1] + a;
    if (j > 0) {
      if (dM[k - W] + a < v) v = dM[k - W] + a;
      if (i > 0 && dM[k - W - 1] + b < v) v = dM[k - W - 1] + b;
      if (i < W - 1 && dM[k - W + 1] + b < v) v = dM[k - W + 1] + b;
    }
    dM[k] = v;
  }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
    const k = j * W + i;
    let v = dM[k];
    if (v === 0) continue;
    if (i < W - 1 && dM[k + 1] + a < v) v = dM[k + 1] + a;
    if (j < H - 1) {
      if (dM[k + W] + a < v) v = dM[k + W] + a;
      if (i < W - 1 && dM[k + W + 1] + b < v) v = dM[k + W + 1] + b;
      if (i > 0 && dM[k + W - 1] + b < v) v = dM[k + W - 1] + b;
    }
    dM[k] = v;
  }

  // — 2. woda (morze — dokładnie, kanał — z odcinków) i drogi: odległość od krawędzi (pas tylko blisko odcinka)
  const dW = new Float32Array(N), dD = new Float32Array(N).fill(INF);
  for (let j = 0; j < H; j++) {
    const y = y0 + (j + 0.5) * h;
    for (let i = 0; i < W; i++) dW[j * W + i] = morze ? dB - ((x0 + (i + 0.5) * h) * sx + y * sy) : INF;
  }
  const od = odcinkiPrzeszkod(plan, P);
  for (let s = 0; s < od.n; s++) {
    const o = s * 6, pol = od.seg[o + 5], woda = od.rodzaj[s] === 2;
    const zasieg = pol + (woda ? P.lakaWody : P.lakaDrogi + P.odDrogi) + 2 * h;
    const ax = od.seg[o], ay = od.seg[o + 1], bx = od.seg[o + 2], by = od.seg[o + 3];
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - zasieg - x0) / h)), i1 = Math.min(W - 1, Math.floor((Math.max(ax, bx) + zasieg - x0) / h));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by) - zasieg - y0) / h)), j1 = Math.min(H - 1, Math.floor((Math.max(ay, by) + zasieg - y0) / h));
    const T = woda ? dW : dD;
    for (let j = j0; j <= j1; j++) {
      const y = y0 + (j + 0.5) * h;
      for (let i = i0; i <= i1; i++) {
        const d = odlOdcinka(x0 + (i + 0.5) * h, y, ax, ay, bx, by) - pol;
        const k = j * W + i;
        if (d < T[k]) T[k] = d;
      }
    }
  }

  // — 3. szum plam lasu: próg z kwantyla na ziemi za obrysem, na której las może rosnąć (histogram 1024 przedziałów)
  const PL = P.plamy, PO = P.polany;
  const ok = (k) => dM[k] >= P.odMiasta && dW[k] >= P.odWody && dD[k] >= P.odDrogi;
  const n = new Float32Array(N);
  const hist = new Uint32Array(1024);
  let nOk = 0;
  for (let j = 0; j < H; j++) {
    const y = y0 + (j + 0.5) * h;
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (dM[k] === 0 || dW[k] < 0) continue;
      const x = x0 + (i + 0.5) * h;
      const v = fbm(zs + 101, x / PL.skala, y / PL.skala, PL.oktawy);
      n[k] = v;
      if (ok(k)) { hist[Math.min(1023, Math.floor(v * 1024))]++; nOk++; }
    }
  }
  let prog = 0.5;
  {
    const cel = nOk * (1 - PL.udzial);
    let s = 0;
    for (let q = 0; q < 1024; q++) { s += hist[q]; if (s >= cel) { prog = (q + 1) / 1024; break; } }
  }

  // — 4. kanały
  const las = new Uint8Array(N), laka = new Uint8Array(N), typ = new Uint8Array(N), wiek = new Uint8Array(N);
  let nLad = 0, nLas = 0;
  for (let j = 0; j < H; j++) {
    const y = y0 + (j + 0.5) * h;
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (dM[k] === 0 || dW[k] < 0) continue;            // miasto i woda — zera
      const x = x0 + (i + 0.5) * h;
      const v = n[k];
      const post = (fbm(zs + 151, x / P.postrzepienie.skala, y / P.postrzepienie.skala, 2) - 0.5) * P.postrzepienie.sila * PL.miekkosc * 4;
      const plama = smooth(prog, prog + PL.miekkosc, v + post);
      const pol = smooth(PO.prog, PO.prog + PO.miekkosc, fbm(zs + 211, x / PO.skala, y / PO.skala, PO.oktawy));
      const rM = smooth(P.odMiasta, P.odMiasta + P.skrajMiasta, dM[k]);
      const rW = smooth(P.odWody, P.odWody + P.skrajWody, dW[k]);
      const rD = smooth(P.odDrogi, P.odDrogi + P.skrajDrogi, dD[k]);
      let g = ok(k) ? plama * (1 - pol) * rM * rW * rD : 0;
      let gi = Math.round(g * 255);
      if (gi < P.progGestosci) gi = 0;
      las[k] = gi;
      // łąka: pas przy obrysie, brzegi wody, pobocza, polany w lesie i rąbek wokół plam lasu
      const lM = 1 - smooth(P.lakaMiasta * 0.6, P.lakaMiasta, dM[k]);
      const lW = 1 - smooth(P.lakaWody * 0.6, P.lakaWody, dW[k]);
      const lD = 1 - smooth(P.lakaDrogi * 0.5, P.lakaDrogi, dD[k] - P.odDrogi);
      const lP = pol * plama;
      const lR = smooth(prog - PL.rabek, prog, v + post);
      laka[k] = Math.round(Math.min(1, Math.max(lM, lW, lD, lP, lR)) * 255);
      // drzewostan (ciągły) i wiek (wysokość); skraj młodszy
      typ[k] = Math.round(smooth(0.3, 0.7, fbm(zs + 307, x / P.drzewostan.skala, y / P.drzewostan.skala, 2)) * 255);
      const w = P.wiek.min + (1 - P.wiek.min) * smooth(0.25, 0.75, fbm(zs + 401, x / P.wiek.skala, y / P.wiek.skala, 2));
      wiek[k] = Math.round(w * (0.75 + 0.25 * smooth(0, 0.7, g)) * 255);
      nLad++;
      if (gi > 0) nLas++;
    }
  }

  const kratka = indeksOdcinkow(od, x0, y0, W * h, H * h, 160);
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    x0, y0, krok: h, W, H, las, laka, typ, wiek, ziarno: zs, obrys: Float64Array.from(obrys),
    brzeg: { s: [sx, sy], d: dB, morze }, odcinki: od, kratka, prog,
    liczby: { komorek: N, lad: nLad, las: nLas, pokrycie: nLad ? +(nLas / nLad).toFixed(4) : 0, odcinki: od.n, czasMs: Math.round(t1 - t0) }
  };
}

/** Kanał mapy (las / laka / typ / wiek) w punkcie (x, y): dwuliniowo, 0…1 (poza rastrem — brzeg). */
export function probkaMapy(m, kanal, x, y) {
  const T = m[kanal];
  let fx = (x - m.x0) / m.krok - 0.5, fy = (y - m.y0) / m.krok - 0.5;
  if (fx < 0) fx = 0; else if (fx > m.W - 1) fx = m.W - 1;
  if (fy < 0) fy = 0; else if (fy > m.H - 1) fy = m.H - 1;
  const i = Math.min(m.W - 2, Math.floor(fx)), j = Math.min(m.H - 2, Math.floor(fy));
  const tx = fx - i, ty = fy - j, k = j * m.W + i;
  const a = T[k], b = T[k + 1], c = T[k + m.W], d = T[k + m.W + 1];
  return (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty) / 255;
}
/** Kanał mapy w komórce rastra zawierającej (x, y): 0…255 (poza rastrem — 0). */
export function komorkaMapy(m, kanal, x, y) {
  const i = Math.floor((x - m.x0) / m.krok), j = Math.floor((y - m.y0) / m.krok);
  if (i < 0 || j < 0 || i >= m.W || j >= m.H) return 0;
  return m[kanal][j * m.W + i];
}

/**
 * Test dokładny pnia w (x, y): za obrysem (o ≥ `odMiasta` / 2 dalej niż promień obrysu), na lądzie (morze ≥ `odWody`)
 * i poza korytarzami odcinków (drogi, kolej, kanał — odległość od osi ≥ r odcinka). `zapas` [m] — promień pnia.
 */
export function wolnyPien(m, x, y, zapas = 0, P = LASY) {
  // mapa z maską zabudowy (strona budowy, `src/game/cityBuilder/lasBudowy.js`: drogi, strefy, mosty, wykopy) — pień
  // w zajętej komórce maski odpada; mapy miasta złożonego pola `wolny` nie mają (wynik bez zmian)
  if (m.wolny && !m.wolny(x, y, zapas)) return false;
  if (Math.sqrt(x * x + y * y) < promienObrysuZ(m.obrys, x, y) + P.odMiasta * 0.5) return false;
  if (m.brzeg.morze && m.brzeg.d - (x * m.brzeg.s[0] + y * m.brzeg.s[1]) < P.odWody + zapas) return false;
  const K = m.kratka;
  const i = Math.floor((x - K.x0) / K.G), j = Math.floor((y - K.y0) / K.G);
  if (i < 0 || j < 0 || i >= K.GW || j >= K.GH) return true;
  const c = j * K.GW + i, seg = m.odcinki.seg;
  for (let q = K.start[c]; q < K.start[c + 1]; q++) {
    const o = K.lista[q] * 6;
    if (odlOdcinka(x, y, seg[o], seg[o + 1], seg[o + 2], seg[o + 3]) < seg[o + 4] + zapas) return false;
  }
  return true;
}

// ------------------------------------------------------------------------------------------------ drzewa komórki

/** Poziom punktu siatki (i, j): największe L ≤ Lmax, przy którym 2^L dzieli i oraz j. */
function poziom(i, j, Lmax) {
  let L = 0;
  while (L < Lmax && ((i >> L) & 1) === 0 && ((j >> L) & 1) === 0) L++;
  return L;
}
/** Ranga z poziomu L (pasmo [4^−(L+1), 4^−L); L = Lmax — [0, 4^−Lmax)) i haszu 0…1. */
function ranga(L, Lmax, hh) {
  const hi = Math.pow(4, -L), lo = L >= Lmax ? 0 : hi / 4;
  return lo + (hi - lo) * hh;
}

/** Wybór z wag (obiekt gatunek → waga) haszem 0…1; brak wag — null. */
function zWag(wagi, hh) {
  let s = 0;
  for (const k in wagi) s += wagi[k];
  if (s <= 0) return null;
  let t = hh * s;
  for (const k in wagi) { t -= wagi[k]; if (t < 0) return k; }
  for (const k in wagi) if (wagi[k] > 0) return k;
  return null;
}

// bufory robocze komórki (wynik kopiowany do tablic wyniku)
let _rob = null;
function robocze(n) {
  if (!_rob || _rob.n < n) {
    _rob = {
      n, x: new Float32Array(n), y: new Float32Array(n), wpis: new Uint8Array(n), skala: new Float32Array(n),
      kat: new Float32Array(n), odcien: new Float32Array(n), ranga: new Float32Array(n), ord: new Uint32Array(n)
    };
  }
  return _rob;
}

/**
 * Drzewa komórki (kx, ky) (róg komórki (kx · komorka, ky · komorka)): czysta funkcja mapy, katalogu, ziarna i (kx, ky).
 * Opcje: `ziarno` (domyślnie ziarno mapy), `rangaMaks` — tylko drzewa o randze < rangaMaks (= prefiks pełnego wyniku;
 * obraz z oddali nie liczy drzew, których nie narysuje), `P`. Wynik: { kx, ky, n, rangaMaks, x, y (Float32Array —
 * współrzędne ŚWIATA [m]; mm dokładności do ~16 km), wpis (Uint8Array — indeks pozycji katalogu), skala (wysokość
 * drzewa / wysokość modelu), kat [rad], odcien (−1…1), ranga (0…1) } — posortowane rosnąco po randze.
 */
export function drzewaKomorki(mapa, katalog, kx, ky, { ziarno = null, rangaMaks = 1, P = LASY } = {}) {
  const zs = (ziarno ?? mapa.ziarno) | 0;
  const K = P.komorka, n = P.siatka, d = K / n, Lmax = Math.round(Math.log2(n));
  const nk = P.krzewy.siatka, dk = K / nk, LmaxK = Math.round(Math.log2(nk));
  const cx = kx * K, cy = ky * K;
  const R = robocze(n * n + nk * nk);
  let m = 0;
  const kat = katalog;
  const S = P.skrajLasu;
  // komórka całkiem bez lasu (rogi i środek mapy z zapasem jednej komórki mapy) — szybkie wyjście
  {
    const i0 = Math.max(0, Math.floor((cx - mapa.x0) / mapa.krok) - 1), i1 = Math.min(mapa.W - 1, Math.floor((cx + K - mapa.x0) / mapa.krok) + 1);
    const j0 = Math.max(0, Math.floor((cy - mapa.y0) / mapa.krok) - 1), j1 = Math.min(mapa.H - 1, Math.floor((cy + K - mapa.y0) / mapa.krok) + 1);
    let jest = false;
    for (let j = j0; j <= j1 && !jest; j++) for (let i = i0; i <= i1; i++) if (mapa.las[j * mapa.W + i] > 0) { jest = true; break; }
    if (!jest || i0 > i1 || j0 > j1) return wynikKomorki(kx, ky, 0, rangaMaks, R);
  }
  const wagiGat = { swierk: 0, sosna: 0, brzoza: 0, dab: 0, topola: 0, buk: 0, suche: 0 };
  // — drzewa
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const L = poziom(i, j, Lmax);
    const rg = ranga(L, Lmax, h01(zs, kx * 64 + i, ky * 64 + j, 1));
    if (rg >= rangaMaks) continue;
    const rz = 2 * P.rozrzut * Math.min(1 << L, P.rozrzutPoziomu || 1);
    const px = cx + (i + 0.5 + (h01(zs, kx * 64 + i, ky * 64 + j, 2) - 0.5) * rz) * d;
    const py = cy + (j + 0.5 + (h01(zs, kx * 64 + i, ky * 64 + j, 3) - 0.5) * rz) * d;
    if (komorkaMapy(mapa, 'las', px, py) === 0) continue;
    const g = probkaMapy(mapa, 'las', px, py);
    if (h01(zs, kx * 64 + i, ky * 64 + j, 4) >= g * P.gestosc) continue;
    // drzewostan: bór ↔ mieszany ↔ liściasty, skupiska gatunków (szum średniej skali), skraj — więcej brzóz
    const t = probkaMapy(mapa, 'typ', px, py);
    const A = t < 0.5 ? SKLAD.bor : SKLAD.mieszany, B = t < 0.5 ? SKLAD.mieszany : SKLAD.lisciasty, f = t < 0.5 ? t * 2 : t * 2 - 1;
    const e = 1 - smooth(S.od, S.do, g);
    for (let q = 0; q < DRZEWA_LASU.length; q++) {
      const gat = DRZEWA_LASU[q];
      const s = szum(zs + 500 + q, px / P.skupiska.skala, py / P.skupiska.skala);
      const sk = 0.3 + P.skupiska.sila * s;
      wagiGat[gat] = (A[gat] * (1 - f) + B[gat] * f) * sk * sk * (gat === 'brzoza' ? 1 + S.brzozy * e : 1);
    }
    const gat = zWag(wagiGat, h01(zs, kx * 64 + i, ky * 64 + j, 5));
    const G = gat && kat.wg[gat];
    if (!G) continue;
    const wpis = G.wpisy[Math.floor(h01(zs, kx * 64 + i, ky * 64 + j, 6) * G.wpisy.length) % G.wpisy.length];
    const W = kat.wpisy[wpis];
    // wysokość: wiek drzewostanu × hasz, skraj niższy; korona większa — rzadziej (zwarcie)
    const wk = probkaMapy(mapa, 'wiek', px, py);
    const hh = h01(zs, kx * 64 + i, ky * 64 + j, 7);
    const tw = Math.min(1, wk * (0.7 + 0.6 * hh));
    const ht = (G.skala ? W.wysokosc * (G.skala[0] + (G.skala[1] - G.skala[0]) * tw) : G.wysokosc[0] + (G.wysokosc[1] - G.wysokosc[0]) * tw) * (1 - S.nizsze * e);
    const sk = ht / W.wysokosc;
    const rk = W.rKorony * sk;
    if (h01(zs, kx * 64 + i, ky * 64 + j, 8) >= Math.min(1, (P.zwarcie / rk) ** 2)) continue;
    if (!wolnyPien(mapa, px, py, W.rPnia * sk, P)) continue;
    R.x[m] = px; R.y[m] = py; R.wpis[m] = wpis; R.skala[m] = sk;
    R.kat[m] = h01(zs, kx * 64 + i, ky * 64 + j, 9) * Math.PI * 2;
    R.odcien[m] = (szum(zs + 601, px / 40, py / 40) - 0.5) * 1.2 + (h01(zs, kx * 64 + i, ky * 64 + j, 10) - 0.5) * 0.8;
    R.ranga[m] = rg;
    m++;
  }
  // — krzewy (skraj, polany) i podszyt (w lesie): rzadsza siatka, ta sama zasada rangi
  const KR = P.krzewy;
  const Gk = kat.wg.krzew, Gp = kat.wg.podszyt, Gr = kat.wg.runo;
  if (Gk || Gp || Gr) for (let j = 0; j < nk; j++) for (let i = 0; i < nk; i++) {
    const L = poziom(i, j, LmaxK);
    const hb = 4096 + kx * 32 + i, hc = 4096 + ky * 32 + j;
    const rg = ranga(L, LmaxK, h01(zs, hb, hc, 11));
    if (rg >= rangaMaks) continue;
    const px = cx + (i + 0.5 + (h01(zs, hb, hc, 12) - 0.5) * 2 * P.rozrzut) * dk;
    const py = cy + (j + 0.5 + (h01(zs, hb, hc, 13) - 0.5) * 2 * P.rozrzut) * dk;
    if (komorkaMapy(mapa, 'las', px, py) === 0) continue;
    const g = probkaMapy(mapa, 'las', px, py);
    const e = 1 - smooth(S.od, S.do, g);
    const pol = probkaMapy(mapa, 'laka', px, py);
    const pK = Gk ? Math.min(1, KR.skraj * e + KR.polany * pol * g) : 0;
    const pP = Gp ? KR.podszyt * g * (1 - e) : 0;
    const pR = Gr ? (KR.runo || 0) * g : 0;
    const hh = h01(zs, hb, hc, 14);
    const G = hh < pK ? Gk : hh < pK + pP ? Gp : hh < pK + pP + pR ? Gr : null;
    if (!G) continue;
    const wpis = G.wpisy[Math.floor(h01(zs, hb, hc, 15) * G.wpisy.length) % G.wpisy.length];
    const W = kat.wpisy[wpis];
    const th = h01(zs, hb, hc, 16);
    const ht = G.skala ? W.wysokosc * (G.skala[0] + (G.skala[1] - G.skala[0]) * th) : G.wysokosc[0] + (G.wysokosc[1] - G.wysokosc[0]) * th;
    if (!wolnyPien(mapa, px, py, 0, P)) continue;
    R.x[m] = px; R.y[m] = py; R.wpis[m] = wpis; R.skala[m] = ht / W.wysokosc;
    R.kat[m] = h01(zs, hb, hc, 17) * Math.PI * 2;
    R.odcien[m] = (h01(zs, hb, hc, 18) - 0.5) * 1.6;
    R.ranga[m] = rg;
    m++;
  }
  return wynikKomorki(kx, ky, m, rangaMaks, R);
}

function wynikKomorki(kx, ky, m, rangaMaks, R) {
  const ord = R.ord.subarray(0, m);
  for (let q = 0; q < m; q++) ord[q] = q;
  ord.sort((a, b) => R.ranga[a] - R.ranga[b] || a - b);
  const out = {
    kx, ky, n: m, rangaMaks,
    x: new Float32Array(m), y: new Float32Array(m), wpis: new Uint8Array(m), skala: new Float32Array(m),
    kat: new Float32Array(m), odcien: new Float32Array(m), ranga: new Float32Array(m)
  };
  for (let q = 0; q < m; q++) {
    const s = ord[q];
    out.x[q] = R.x[s]; out.y[q] = R.y[s]; out.wpis[q] = R.wpis[s]; out.skala[q] = R.skala[s];
    out.kat[q] = R.kat[s]; out.odcien[q] = R.odcien[s]; out.ranga[q] = R.ranga[s];
  }
  return out;
}

/** Liczba drzew komórki o randze < f (prefiks listy posortowanej po randze — wyszukiwanie binarne). */
export function prefiksRangi(kom, f) {
  let a = 0, b = kom.n;
  while (a < b) { const s = (a + b) >> 1; if (kom.ranga[s] < f) a = s + 1; else b = s; }
  return a;
}

// ------------------------------------------------------------------------------------------------ drzewa miejskie

/**
 * Krzewy i podszyt zagajników parku (wypełnienia z gatunkami): kandydaci co `P.siatka` m z rozrzutem z haszu na wolnej
 * ziemi rastra `wz` (`wolnaZiemia` — `dO` ≥ 1,5 m od brzegu, `dB` ≥ 2 m od budynku); `zagajnik(x, y)` — szum zagajnika
 * (ten sam, którym wypełnienia wybierają drzewa, próg `prog`): tuż pod progiem (skraj zagajnika, pas `P.skraj`) — krzew
 * z prawdopodobieństwem `pSkraj`, głęboko w zagajniku (szum ≥ prog + `P.podszyt`) — podszyt z `pPodszyt`; pień drzewa
 * ≥ `odDrzewa` m, `wolnyPunkt(x, y)` — test wołającego (miejsca, ścieżki, kąciki). Wynik: [{ x, y, gatunek, hA, hB,
 * ziarno }] (hA, hB — hasze wariantu i wysokości dla `drzewoGatunku`).
 */
export function krzewyZagajnikow(wz, { ziarno = 0, drzewa = [], P, prog, zagajnik, wolnyPunkt = null }) {
  const out = [];
  const G = 4, kratka = new Map(), kl = (a, b) => (a + 32768) * 65536 + (b + 32768);
  for (const t of drzewa) {
    const k = kl(Math.floor(t.x / G), Math.floor(t.y / G));
    if (!kratka.has(k)) kratka.set(k, []);
    kratka.get(k).push(t);
  }
  const blisko = (x, y) => {
    const a0 = Math.floor(x / G), b0 = Math.floor(y / G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const t of kratka.get(kl(a0 + a, b0 + b)) || []) if (Math.hypot(t.x - x, t.y - y) < P.odDrzewa) return true;
    }
    return false;
  };
  const S = P.siatka;
  for (let y = wz.y0 + wz.h; y < wz.y0 + (wz.H - 1) * wz.h; y += S) for (let x = wz.x0 + wz.h; x < wz.x0 + (wz.W - 1) * wz.h; x += S) {
    const xi = Math.round(x * 10), yi = Math.round(y * 10);
    const px = x + (h01(ziarno, 61, xi, yi) - 0.5) * S * 0.8, py = y + (h01(ziarno, 62, xi, yi) - 0.5) * S * 0.8;
    const i = Math.floor((px - wz.x0) / wz.h), j = Math.floor((py - wz.y0) / wz.h);
    if (i < 0 || j < 0 || i >= wz.W || j >= wz.H) continue;
    const k = j * wz.W + i;
    // komórka rastra dalej niż jej pół przekątnej (0,71 · h) od punktu — zapas, żeby krzew nie wyszedł za brzeg obszaru
    if (wz.dO[k] < 1.5 + 0.71 * wz.h || wz.dB[k] < 2 + 0.71 * wz.h) continue;
    const n = zagajnik(px, py), hh = h01(ziarno, 63, xi, yi);
    let gat = null;
    if (n >= prog - P.skraj && n < prog + 0.02) { if (hh < P.pSkraj) gat = 'krzew'; }
    else if (n >= prog + P.podszyt && hh < P.pPodszyt) gat = 'podszyt';
    if (!gat || blisko(px, py) || (wolnyPunkt && !wolnyPunkt(px, py))) continue;
    out.push({ x: Math.round(px * 100) / 100, y: Math.round(py * 100) / 100, gatunek: gat, hA: h01(ziarno, 64, xi, yi), hB: h01(ziarno, 65, xi, yi), ziarno: r4(h01(ziarno, 66, xi, yi)) });
  }
  return out;
}

/** Gatunek dominujący obszaru miejskiego (wagi `LASY.miasto.wagi`) z haszu 0…1. */
export function gatunekObszaru(katalog, hh, P = LASY) {
  const wagi = {};
  for (const k in P.miasto.wagi) if (katalog.wg[k]) wagi[k] = P.miasto.wagi[k];
  return zWag(wagi, hh) || katalog.gatunki[0].nazwa;
}

/**
 * Drzewo gatunku w mieście: wariant i skala (wysokość z przedziału gatunku × `miasto.wysokosc` — drzewa miejskie
 * niższe niż w lesie) z haszy hA, hB 0…1; `rKoronyMaks` [m] — największy promień korony w tym miejscu (wariant węższy
 * albo drzewo pomniejszone). Wynik: { gatunek, wariant, wpis, skala }.
 */
export function drzewoGatunku(katalog, gatunek, hA, hB, P = LASY, rKoronyMaks = Infinity) {
  const G = katalog.wg[gatunek] || katalog.gatunki[0];
  const mn = G.grupa === 'krzew' || G.grupa === 'podszyt' || G.grupa === 'runo' ? 1 : P.miasto.wysokosc;
  const skalaWpisu = (W) => (G.skala ? G.skala[0] + (G.skala[1] - G.skala[0]) * hB : (G.wysokosc[0] + (G.wysokosc[1] - G.wysokosc[0]) * hB) / W.wysokosc) * mn;
  let k = Math.floor(hA * G.wpisy.length) % G.wpisy.length;
  let W = katalog.wpisy[G.wpisy[k]], sk = skalaWpisu(W);
  if (W.rKorony * sk > rKoronyMaks) {
    // korona za szeroka na to miejsce: kolejne warianty gatunku, a gdy żaden się nie mieści — najwęższy, pomniejszony
    let naj = k, rNaj = W.rKorony * sk;
    for (let q = 1; q < G.wpisy.length; q++) {
      const kk = (k + q) % G.wpisy.length, Wq = katalog.wpisy[G.wpisy[kk]], r = Wq.rKorony * skalaWpisu(Wq);
      if (r < rNaj) { naj = kk; rNaj = r; }
      if (r <= rKoronyMaks) break;
    }
    k = naj; W = katalog.wpisy[G.wpisy[k]]; sk = skalaWpisu(W);
    if (W.rKorony * sk > rKoronyMaks) sk = Math.max(0.6 * sk, rKoronyMaks / W.rKorony);
  }
  return { gatunek: G.nazwa, wariant: W.wariant, wpis: G.wpisy[k], skala: r4(sk) };
}
