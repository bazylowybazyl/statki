// City builder — LAS WOKÓŁ MIASTA GRACZA (strona budowy `dema/budowa-miasta.html`, przycisk „Las i wypełnienia”,
// 2026-12-09). Czysty JS (przeglądarka i Node), bez three, DOM i Math.random. Obraz drzew — `dema/budynki-miasta/lasy3D.js`
// (te same gatunki i komórki co las miasta złożonego, `src/game/cityPlan/lasy.js`).
//
//  - POKRYCIE TERENU W PUNKCIE — JEDNA wymienna funkcja `pokrycie(x, y, out)` → out = { las, laka, typ, wiek } (0…1):
//    dziś `pokrycieDomyslne` (plamy lasu z szumu fBm, polany, polana wokół cytadeli, drzewostan i wiek z szumu niskiej
//    częstotliwości); sesja planety poda później pokrycie z terenu planety (ten sam kształt funkcji).
//  - MAPA LASU (`mapaLasuBudowy`) — raster `krok` m z funkcji pokrycia w kształcie mapy `mapaLasow` (kanały las / laka /
//    typ / wiek, `obrys`, `brzeg`, `odcinki`, `kratka`), więc `drzewaKomorki` i `lasy3D.js` biorą ją bez zmian; dochodzi
//    pole `wolny(x, y)` — test pnia z MASKI ZABUDOWY (`wolnyPien` w `lasy.js` pyta o nie, gdy jest).
//  - MASKA ZABUDOWY (`MaskaZabudowy`): raster `krok` m (bit „zajęte”) z rzutu tego, co gracz postawił, z zapasem: drogi
//    w gruncie, mosty, pochylnie i wykopy zjazdów (`rodzajKrawedzi` 0 i 1; tunel w pełni pod ziemią nie wypiera — nad nim
//    las zostaje), strefy (kształt), cokół cytadeli. Las jest tylko obrazem: niczego nie blokuje. `ustaw(stan, strefy)`
//    liczy maskę od nowa i zwraca KOMÓRKI LASU (`LASY.komorka` m), w których coś się zmieniło — obraz liczy je na nowo
//    w budżecie klatki (cofnięcie polecenia = nowa maska: las wraca w tych samych miejscach — drzewa zależą tylko od mapy,
//    ziarna i komórki).
import { LASY } from '../cityPlan/lasy.js';
import { odlKsztaltu, ramkaKsztaltu } from '../cityPlan/ksztalty.js';
import { rodzajKrawedzi } from './poziomyDrog.js';
import { polSzerokosci } from './katalogBudowy.js';
import { ramkaBudowli, wBudowli } from './budowleBudowy.js';

const z = Object.freeze;

/**
 * Nastawy [m]: `R` — prostokąt mapy ±R (teren strony), `krok` — raster pokrycia, `maska` — raster maski zabudowy,
 * `zapas` — margines wypierania (drogi — od krawędzi jezdni, strefy — od obrysu, cytadela — od cokołu), `cytadela` —
 * polana wokół środka cytadeli (las od `od`, pełny od `od + skraj`), `plamy` / `polany` / `drzewostan` / `wiek` — szum.
 */
export const LAS_BUDOWY = z({
  R: 6000, krok: 20, maska: 4,
  zapas: z({ droga: 8, strefa: 5, cytadela: 30 }),
  cytadela: z({ od: 260, skraj: 160 }),
  plamy: z({ skala: 1400, oktawy: 4, prog: 0.42, miekkosc: 0.08 }),
  polany: z({ skala: 260, oktawy: 2, prog: 0.7, miekkosc: 0.06 }),
  drzewostan: z({ skala: 3400 }), wiek: z({ skala: 700, min: 0.35 }),
  progGestosci: 10
});

// — szum wartości (bez Math.random): hasz całkowitych współrzędnych, gładka interpolacja, fBm
function h01(z0, a = 0, b = 0) {
  let h = Math.imul((z0 | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h ^ (a | 0), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h ^ (b | 0), 0x27d4eb2f);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
function szum(z0, x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h01(z0, i, j), b = h01(z0, i + 1, j), c = h01(z0, i, j + 1), d = h01(z0, i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(z0, x, y, n) {
  let s = 0, a = 0.5, w = 0;
  for (let k = 0; k < n; k++) { s += a * szum(z0 + k * 131, x, y); w += a; x *= 2.03; y *= 2.03; a *= 0.5; }
  return s / w;
}
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/**
 * POKRYCIE DOMYŚLNE (z szumu i odległości od miasta): las w plamach fBm (próg `plamy.prog`), polany, polana wokół
 * cytadeli; łąka 0 (grunt strony zostaje swoją trawą); drzewostan i wiek z szumu. Zwraca funkcję (x, y, out) → out.
 */
export function pokrycieDomyslne({ ziarno = 417, cytadela = { x: 0, y: 0 }, P = LAS_BUDOWY } = {}) {
  const zs = Math.floor(h01(0x1a5b, ziarno | 0) * 1e6);
  const PL = P.plamy, PO = P.polany;
  return (x, y, out) => {
    const dc = Math.hypot(x - cytadela.x, y - cytadela.y);
    const rC = smooth(P.cytadela.od, P.cytadela.od + P.cytadela.skraj, dc);
    const plama = smooth(PL.prog, PL.prog + PL.miekkosc, fbm(zs + 101, x / PL.skala, y / PL.skala, PL.oktawy));
    const pol = smooth(PO.prog, PO.prog + PO.miekkosc, fbm(zs + 211, x / PO.skala, y / PO.skala, PO.oktawy));
    out.las = plama * (1 - pol) * rC;
    out.laka = 0;
    out.typ = smooth(0.3, 0.7, fbm(zs + 307, x / P.drzewostan.skala, y / P.drzewostan.skala, 2));
    out.wiek = (P.wiek.min + (1 - P.wiek.min) * smooth(0.25, 0.75, fbm(zs + 401, x / P.wiek.skala, y / P.wiek.skala, 2))) * (0.75 + 0.25 * smooth(0, 0.7, out.las));
    return out;
  };
}

/**
 * MAPA LASU w kształcie `mapaLasow` (dla `drzewaKomorki` i `lasy3D.js`) z funkcji pokrycia. `maska` — `MaskaZabudowy`
 * (pień w zajętej komórce maski — bez drzewa); `ziarno` — ziarno drzew.
 */
export function mapaLasuBudowy({ pokrycie, ziarno = 417, maska = null, P = LAS_BUDOWY }) {
  const h = P.krok, x0 = -P.R, y0 = -P.R, W = Math.ceil((2 * P.R) / h), H = W, N = W * H;
  // bez obrysu miasta, morza i odcinków przeszkód (zabudowę wypiera maska): `wolnyPien` przepuszcza wszystko poza maską
  const obrys = new Float64Array(64);
  const kratka = { x0, y0, G: 1, GW: 0, GH: 0, start: new Uint32Array(1), lista: new Uint32Array(0) };
  const mapa = {
    x0, y0, krok: h, W, H, las: new Uint8Array(N), laka: new Uint8Array(N), typ: new Uint8Array(N), wiek: new Uint8Array(N),
    ziarno: Math.floor(h01(0x2b3c, ziarno | 0) * 1e6), obrys,
    brzeg: { s: [0, 0], d: 0, morze: false }, odcinki: { n: 0, seg: new Float32Array(0), rodzaj: new Uint8Array(0) }, kratka,
    wolny: maska ? (x, y) => !maska.zajete(x, y) : null, liczby: null
  };
  wypelnijMape(mapa, pokrycie, P);
  return mapa;
}

/**
 * Kanały mapy od nowa z funkcji pokrycia (W MIEJSCU — te same tablice: obraz trzyma mapę i jej teksturę). Podmiana
 * pokrycia (np. z terenu planety): `wypelnijMape(mapa, nowa)`, potem przeliczenie komórek lasu i tekstury gruntu.
 */
export function wypelnijMape(mapa, pokrycie, P = LAS_BUDOWY) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { x0, y0, krok: h, W, H, las, laka, typ, wiek } = mapa;
  const o = { las: 0, laka: 0, typ: 0, wiek: 0 };
  const b8 = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  let nLas = 0;
  for (let j = 0; j < H; j++) {
    const y = y0 + (j + 0.5) * h;
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      o.las = 0; o.laka = 0; o.typ = 0.5; o.wiek = 0.5;
      pokrycie(x0 + (i + 0.5) * h, y, o);
      let g = b8(o.las);
      if (g < P.progGestosci) g = 0;
      las[k] = g; laka[k] = b8(o.laka); typ[k] = b8(o.typ); wiek[k] = b8(o.wiek);
      if (g) nLas++;
    }
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  mapa.liczby = { komorek: W * H, las: nLas, pokrycie: +(nLas / (W * H)).toFixed(4), czasMs: Math.round(t1 - t0) };
  return mapa;
}

/**
 * MASKA ZABUDOWY: raster `P.maska` m na prostokącie ±P.R (bajt na komórkę: 1 — zajęte). `ustaw(stan, ksztalty)` —
 * `stan` miasta (węzły, krawędzie, cytadela), `ksztalty` — kształty stref ([{ ksztalt }]); zwraca listę kluczy
 * komórek lasu `kx,ky` (bok `LASY.komorka`), w których maska się zmieniła, i liczby.
 */
export class MaskaZabudowy {
  constructor(P = LAS_BUDOWY, komorkaLasu = LASY.komorka) {
    this.P = P; this.h = P.maska; this.x0 = -P.R; this.y0 = -P.R;
    this.W = Math.ceil((2 * P.R) / this.h); this.H = this.W;
    this.m = new Uint8Array(this.W * this.H);
    this.nowa = new Uint8Array(this.W * this.H);
    this.K = komorkaLasu;
    // ramki zajętych komórek obu buforów [i0, j0, i1, j1] (pusta: i0 > i1) — czyszczenie i różnica tylko w ramkach
    // (miasto zajmuje ułamek rastra ±R: pełny przebieg 9 mln komórek kosztował ~20 ms na polecenie)
    this.bbM = [1, 1, 0, 0]; this.bbN = [1, 1, 0, 0];
    this.liczby = { zajete: 0, zmienione: 0, czasMs: 0 };
  }
  /** Czy punkt (x, y) leży w zajętej komórce maski. */
  zajete(x, y) {
    const i = Math.floor((x - this.x0) / this.h), j = Math.floor((y - this.y0) / this.h);
    if (i < 0 || j < 0 || i >= this.W || j >= this.H) return false;
    return this.m[j * this.W + i] === 1;
  }
  /** Udział zajętych komórek maski w kwadracie (x0, y0)–(x0 + s, y0 + s) — grunt pod lasem. */
  udzial(x0, y0, s) {
    const h = this.h, i0 = Math.max(0, Math.floor((x0 - this.x0) / h)), j0 = Math.max(0, Math.floor((y0 - this.y0) / h));
    const i1 = Math.min(this.W - 1, Math.floor((x0 + s - this.x0) / h - 1e-6)), j1 = Math.min(this.H - 1, Math.floor((y0 + s - this.y0) / h - 1e-6));
    let n = 0, t = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { t++; n += this.m[j * this.W + i]; }
    return t ? n / t : 0;
  }
  ustaw(stan, ksztalty = []) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const { h, x0, y0, W, H, P } = this, M = this.nowa;
    { const [a0, b0, a1, b1] = this.bbN; for (let j = b0; j <= b1; j++) M.fill(0, j * W + a0, j * W + a1 + 1); }
    const bb = [W, H, -1, -1];
    const zaznacz = (i, j) => { M[j * W + i] = 1; if (i < bb[0]) bb[0] = i; if (j < bb[1]) bb[1] = j; if (i > bb[2]) bb[2] = i; if (j > bb[3]) bb[3] = j; };
    const kol = (x) => Math.floor((x - x0) / h), wie = (y) => Math.floor((y - y0) / h);
    // — drogi (grunt, most, pochylnia, wykop; tunel pod ziemią — nie): odcinek z promieniem pół szerokości + zapas
    for (const k of stan.krawedzie || []) {
      const A = stan.wezly[k.a], B = stan.wezly[k.b];
      if (!A || !B || rodzajKrawedzi(stan.wezly, k) === 2) continue;
      const r = polSzerokosci(k.klasa) + P.zapas.droga;
      const i0 = Math.max(0, kol(Math.min(A.x, B.x) - r)), i1 = Math.min(W - 1, kol(Math.max(A.x, B.x) + r));
      const j0 = Math.max(0, wie(Math.min(A.y, B.y) - r)), j1 = Math.min(H - 1, wie(Math.max(A.y, B.y) + r));
      const ex = B.x - A.x, ey = B.y - A.y, l2 = ex * ex + ey * ey, r2 = r * r;
      for (let j = j0; j <= j1; j++) {
        const y = y0 + (j + 0.5) * h;
        for (let i = i0; i <= i1; i++) {
          const x = x0 + (i + 0.5) * h;
          const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - A.x) * ex + (y - A.y) * ey) / l2)) : 0;
          const qx = A.x + ex * t - x, qy = A.y + ey * t - y;
          if (qx * qx + qy * qy <= r2) zaznacz(i, j);
        }
      }
    }
    // — cytadela: cokół (kwadrat bok × bok, osie świata) z zapasem
    const c = stan.cytadela;
    if (c) {
      const pol = (c.bok || 280) / 2 + P.zapas.cytadela;
      for (let j = Math.max(0, wie(c.y - pol)); j <= Math.min(H - 1, wie(c.y + pol)); j++) for (let i = Math.max(0, kol(c.x - pol)); i <= Math.min(W - 1, kol(c.x + pol)); i++) zaznacz(i, j);
    }
    // — budowle osobne (`budowleBudowy.js`): działka z zapasem strefy
    for (const b of stan.budowle || []) {
      const zp = P.zapas.strefa, r = ramkaBudowli(b, zp);
      if (!Number.isFinite(r.x0)) continue;
      for (let j = Math.max(0, wie(r.y0)); j <= Math.min(H - 1, wie(r.y1)); j++) {
        const y = y0 + (j + 0.5) * h;
        for (let i = Math.max(0, kol(r.x0)); i <= Math.min(W - 1, kol(r.x1)); i++) if (wBudowli(b, x0 + (i + 0.5) * h, y, zp)) zaznacz(i, j);
      }
    }
    // — strefy: kształt z zapasem (odległość ze znakiem od obrysu)
    for (const s of ksztalty) {
      const K = s.ksztalt;
      if (!K) continue;
      let r;
      try { r = ramkaKsztaltu(K); } catch { continue; }
      const zp = P.zapas.strefa;
      for (let j = Math.max(0, wie(r.y0 - zp)); j <= Math.min(H - 1, wie(r.y1 + zp)); j++) {
        const y = y0 + (j + 0.5) * h;
        for (let i = Math.max(0, kol(r.x0 - zp)); i <= Math.min(W - 1, kol(r.x1 + zp)); i++) {
          if (M[j * W + i]) continue;
          if (odlKsztaltu(K, x0 + (i + 0.5) * h, y) <= zp) zaznacz(i, j);
        }
      }
    }
    // — różnica: komórki lasu, w których zmieniła się maska
    const zm = new Set();
    const KL = this.K, S = this.m, bM = this.bbM;
    let zaj = 0;
    const u0 = Math.min(bb[0], bM[0]), v0 = Math.min(bb[1], bM[1]), u1 = Math.max(bb[2], bM[2]), v1 = Math.max(bb[3], bM[3]);
    for (let j = v0; j <= v1; j++) {
      for (let i = u0, q = j * W + u0; i <= u1; i++, q++) {
        zaj += M[q];
        if (M[q] === S[q]) continue;
        zm.add(`${Math.floor((x0 + (i + 0.5) * h) / KL)},${Math.floor((y0 + (j + 0.5) * h) / KL)}`);
      }
    }
    this.m = M; this.nowa = S; this.bbN = bM; this.bbM = bb;
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.liczby = { zajete: zaj, zmienione: zm.size, czasMs: +(t1 - t0).toFixed(1) };
    return [...zm].sort();
  }
}

/**
 * Tekstura pokrycia gruntu (`ustawPokrycie` materiału gruntu: RGBA — las, łąka, drzewostan, wiek): z mapy, las × (1 −
 * udział maski w komórce rastra). `dane` — gotowa tablica do odświeżenia w miejscu (ta sama tekstura na karcie).
 */
export function danePokrycia(mapa, maska = null, dane = null, komorki = null, komorkaLasu = LASY.komorka) {
  const n = mapa.W * mapa.H;
  const d = dane || new Uint8Array(n * 4);
  // `komorki` (klucze `kx,ky` z `MaskaZabudowy.ustaw`) — tylko teksele tych komórek lasu (odświeżenie po poleceniu)
  const zakresy = komorki ? komorki.map((k) => {
    const [kx, ky] = String(k).split(',').map(Number);
    const i0 = Math.max(0, Math.floor((kx * komorkaLasu - mapa.x0) / mapa.krok)), j0 = Math.max(0, Math.floor((ky * komorkaLasu - mapa.y0) / mapa.krok));
    return [i0, j0, Math.min(mapa.W - 1, Math.ceil(((kx + 1) * komorkaLasu - mapa.x0) / mapa.krok)), Math.min(mapa.H - 1, Math.ceil(((ky + 1) * komorkaLasu - mapa.y0) / mapa.krok))];
  }) : [[0, 0, mapa.W - 1, mapa.H - 1]];
  for (const [i0, j0, i1, j1] of zakresy) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * mapa.W + i;
    let g = mapa.las[k];
    if (g && maska) g = Math.round(g * (1 - maska.udzial(mapa.x0 + i * mapa.krok, mapa.y0 + j * mapa.krok, mapa.krok)));
    d[4 * k] = g; d[4 * k + 1] = mapa.laka[k]; d[4 * k + 2] = mapa.typ[k]; d[4 * k + 3] = mapa.wiek[k];
  }
  return d;
}
