// src/game/hullDesign/hullDesignCity.js
//
// KREATOR KADŁUBÓW — MIASTO NA GRZBIECIE (temat 3 generatora; PROTOTYP DO MAKIETY, czysty: bez three i DOM; niewpięty —
// kompozytor miasta nie rysuje). Propozycja: docs/PROPOZYCJA-kreator-miasto.md, makieta: scripts/kreator-miasto-makieta.mjs,
// test: tests/hullDesignCity.test.mjs.
//
// Zabudowa STOI NA układzie płytki (src/game/hullDesign/hullDesignBoard.js — wynik `buildHullBoard`): działki to duże
// elementy układu (kręgosłup na osi, bloki i moduły kwartałów ≥ 24 jd; w wariancie „gęste miasto” także 12 jd), ulice to
// ulice płytki, szyny przy ścianach rowu zostają płaskie. Działka dzieli się na parcele (siatka wyrównana do boków działki,
// zaułek 3 jd), parcela dostaje BRYŁĘ: kilka pięter-tarasów zwężających się ku górze w jednym z rzutów — prostokąt
// z fazą, ośmiokąt, L (górne piętra tylko w dłuższym ramieniu), para wież z łącznikiem — i dach (maszt, lądowisko,
// skrzynie). Wysokość z PROFILU wariantu (odległość od ściany względem półszerokości rowu: r = D / (T / 2), 1 — oś
// rowu), mnożnik przy rdzeniach, PLACE wokół rdzeni i mostka (bez zabudowy, pierścień wokół — wyżej), poprzeczne ALEJE
// w stałym kroku (pas niskiej zabudowy), DOMINANTY w rytmie wzdłuż osi, a na końcu sufity:
//   – smukłość (wysokość ≤ k · krótszy bok parceli), szerokość rowu (≤ 0,2 T + 6 jd) — wąski rów i mały okręt schodzą
//     same do kilku niskich brył albo do zera;
//   – STOŻEK OSTRZAŁU: przy gnieździe broni zabudowa nie wyżej niż wieża (płyta + wieża), dalej rośnie o `fireSlope`
//     jd na jd odległości od brzegu wieży (+ luz `fireClear`) — linia strzału nad miastem ma nachylenie ≤ ~17°.
// Wysokości w jd (jednostkach detalu) nad podłogą rowu, „pozorne” — malowany cień i ton dachu liczą się z nich; relief
// mapy powierzchni (SURF.A, ±12 px obrazu) mieści ~16 jd drednota, więc kompozytor ściska je w górę zakresu
// (`hullCityReliefJd`). Wynik deterministyczny (hasz z ziarna i numerów elementów), tylko PÓŁ-kadłub (y ≤ 0; lustro
// z konstrukcji — próbka w (x, −|y|)), bryły na osi symetryczne.

import { pipeModuleSdf } from './hullDesignPipes.js';

/** Warianty ZASADY zabudowy (do wyboru przez użytkownika; różnią się zasadą, nie barwą). Wymiary w jd. */
export const HD_CITY_VARIANTS = Object.freeze({
  // A — KRĘGOSŁUP WIEŻ: wąski pas wysokich wież wzdłuż osi rowu, ku ścianom niskie cokoły i sama płytka
  A: Object.freeze({
    label: 'A · kręgosłup wież', profile: 'spine', hMax: 46, lots: [24, 32, 48], megaP: 0.45, minPlotJd: 22, domK: 1.5, domPitch: 560,
    slender: 1.35, avenue: 384, avenueW: 34, plazaPad: 34, ringBoost: 1.25, coreBoost: 0.45, coreReach: 140
  }),
  // B — ZIKKURAT: cały rów schodzi tarasami od osi ku ścianom (wysokość w stopniach co `step` jd), dominanty niższe
  B: Object.freeze({
    label: 'B · zikkurat (tarasy od osi)', profile: 'ziggurat', hMax: 32, step: 6, lots: [32, 48], megaP: 0.6, minPlotJd: 22, domK: 1.6,
    domPitch: 720, slender: 1.5, avenue: 384, avenueW: 30, plazaPad: 30, ringBoost: 1.15, coreBoost: 0.25, coreReach: 120
  }),
  // C — GĘSTE MIASTO: cały rów zabudowany (także drobne działki 12 jd), ulice płytki jako kaniony, wysokość losowa
  // z lekkim wzrostem ku osi
  C: Object.freeze({
    label: 'C · gęste miasto (ulice-kaniony)', profile: 'dense', hMax: 34, lots: [20, 28, 36], megaP: 0.3, minPlotJd: 10, domK: 1.7, domPitch: 480,
    slender: 1.6, avenue: 0, avenueW: 0, plazaPad: 24, ringBoost: 1.1, coreBoost: 0.3, coreReach: 120
  })
});

/** Strojenie wspólne (jd). */
export const HD_CITY_TUNE = Object.freeze({
  alley: 3,            // zaułek między parcelami jednej działki
  margin: 1.5,         // odstęp parceli od brzegu działki (cokół = element płytki widoczny dookoła)
  minH: 3,             // w wąskim rowie / na małym okręcie: niższa bryła — nie stawiamy
  minTower: 8,         // w szerokim rowie: niższa bryła — nie stawiamy (element płytki jest już niską zabudową)
  tierMin: 5,          // najniższe piętro tarasu
  bevel: 1.2,          // faza krawędzi piętra (jasna od światła, ciemna od cienia)
  turretTop: 11,       // wierzch wieży broni nad podłogą rowu (płyta 7,5 − rama 1 + wieża ~4,5)
  fireSlope: 0.3,      // wzrost sufitu na jd odległości od wieży (~17°)
  fireClear: 6,        // luz wokół wieży, w którym sufit = wierzch wieży
  tWidthK: 0.2, tWidthAdd: 6,   // sufit szerokości rowu: 0,2 · T + 6
  tMinTower: 48,       // T [jd] poniżej: tylko jedno niskie piętro (≤ lowCap)
  tMinAny: 26,         // T [jd] poniżej: bez zabudowy
  tMinTowerU: 150,     // to samo w j. świata — rów węższy niż ~150 j. (Colossus ~80, Bellator ~40) nie dostaje wież:
  tMinAnyU: 50,        // jd małego okrętu są drobne, a wieża musi mieć sens w skali okrętu
  lowCap: 6,
  maxBldgs: 65535      // numer bryły 16-bitowy w rastrze (jak elementy płytki)
});

/** Rzuty pięter (kod w tabeli brył). */
export const HD_CITY_SHAPES = Object.freeze({ rect: 0, oct: 1, ell: 2, leg: 3, twin: 4, twinBridge: 5, mast: 6, round: 7, quad: 8 });
/** Rodzaje brył. */
export const HD_CITY_KINDS = Object.freeze({ block: 1, tower: 2, ell: 3, twin: 4, dominant: 5, podium: 6, mega: 7 });
/** Dachy. */
export const HD_CITY_ROOFS = Object.freeze({ flat: 0, mast: 1, pad: 2, plant: 3 });

function hash3(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Prostokąt z fazą rogów `ch` (odległość ze znakiem). */
function sdCham(x, y, hw, hh, ch) {
  const ax = Math.abs(x), ay = Math.abs(y);
  const qx = ax - hw, qy = ay - hh;
  const box = Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2) + Math.min(Math.max(qx, qy), 0);
  if (ch <= 0) return box;
  return Math.max(box, (ax + ay - (hw + hh - ch)) * Math.SQRT1_2);
}
function sdBox(x, y, hw, hh) {
  const qx = Math.abs(x) - hw, qy = Math.abs(y) - hh;
  return Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2) + Math.min(Math.max(qx, qy), 0);
}

/**
 * Odległość ze znakiem [j.] od rzutu piętra `t` bryły `b` w punkcie lokalnym (u wzdłuż x, v wzdłuż y względem środka
 * parceli). Piętro: { s (rzut), i (wcięcie [j.]), h [jd], a?, b? (pół-wymiary bezwzględne [j.]) }.
 */
export function hullCityTierSdf(b, t, u, v) {
  const S = HD_CITY_SHAPES;
  const hw = (t.a ?? b.hw) - t.i, hh = (t.b ?? b.hh) - t.i;
  if (hw <= 0 || hh <= 0) return 1e9;
  const mn = Math.min(hw, hh);
  switch (t.s) {
    case S.oct: return sdCham(u, v, hw, hh, mn * 0.62);
    case S.round: return Math.sqrt(u * u + v * v) - mn;
    case S.mast: return sdBox(u, v, hw, hh);
    case S.quad: {
      // cztery wieże w narożach rzutu piętra (bok ~0,36 krótszego boku)
      const q = mn * 0.42;
      return sdCham(Math.abs(u) - (hw - q), Math.abs(v) - (hh - q), q, q, q * 0.3);
    }
    case S.ell: {
      // prostokąt bez ćwiartki naroża (sx, sy) — wcięcie w połowie boków
      const r = sdCham(u, v, hw, hh, mn * 0.12);
      const cx = b.sx * hw * 0.5, cy = b.sy * hh * 0.5;
      const cut = sdBox(u - (cx + b.sx * hw * 0.5), v - (cy + b.sy * hh * 0.5), hw * 0.5 + b.alley * 0.5, hh * 0.5 + b.alley * 0.5);
      return Math.max(r, -cut);
    }
    case S.leg: {
      // dłuższe ramię L (przeciwległe do wycięcia): pas wzdłuż dłuższego boku
      const long = b.hw >= b.hh;
      if (long) { const hy = hh * 0.5; return sdCham(u, v - (-b.sy) * (hh - hy), hw, hy, Math.min(hw, hy) * 0.15); }
      const hx = hw * 0.5;
      return sdCham(u - (-b.sx) * (hw - hx), v, hx, hh, Math.min(hx, hh) * 0.15);
    }
    case S.twin:
    case S.twinBridge: {
      // dwie wieże na końcach dłuższego boku; łącznik — pas w połowie krótszego boku (tylko twinBridge)
      const long = b.hw >= b.hh;
      const L = long ? hw : hh, W = long ? hh : hw;
      const pu = long ? u : v, pv = long ? v : u;
      const tw = L * 0.36;                          // pół-długość wieży
      const c = L - tw;
      let d = sdCham(Math.abs(pu) - c, pv, tw, W, Math.min(tw, W) * 0.3);
      if (t.s === S.twinBridge) d = Math.min(d, sdBox(pu, pv, c, W * 0.28));
      return d;
    }
    default: return sdCham(u, v, hw, hh, mn * 0.14);
  }
}

/**
 * Miasto z pola kadłuba i układu płytki. `opts`: { variant: 'A' | 'B' | 'C' | obiekt, seed, density (0–1, domyślnie 1:
 * udział działek zabudowanych), height (mnożnik wysokości, domyślnie 1) }.
 * Zwraca { variant, detail, grid (siatka układu płytki), id (Int32: bryła pod komórką, −1), bldgs [{ x, y, hw, hh [j.],
 * axis, kind, roof, seed, sx, sy, alley, H [jd], tiers [{ s, i [j.], h [jd], a?, b? }], plot (numer elementu płytki),
 * dom (dominanta) }], plazas [{ x, y, r [j.] }], fire [{ x, y, r [j.] }], stats }.
 */
export function buildHullCity(field, board, opts = {}) {
  const V = typeof opts.variant === 'object' && opts.variant ? opts.variant : HD_CITY_VARIANTS[opts.variant || 'A'];
  const TN = HD_CITY_TUNE;
  const design = field.expanded.design;
  const Du = board.detail;
  const seed = ((opts.seed ?? ((design.seed || 0) * 7919 + 0x3c17)) | 0);
  const density = opts.density ?? 1, hMul = opts.height ?? 1;
  const { x0, cell: c, w, h } = board.grid;
  const n = w * h;
  const ci = (x) => Math.floor((x - x0) / c);
  const rj = (y) => Math.floor(-y / c);
  const at = (arr, x, y) => { const i = ci(x), j = rj(y); return i >= 0 && j >= 0 && i < w && j < h ? arr[j * w + i] : 0; };
  const S = HD_CITY_SHAPES, K = HD_CITY_KINDS, R = HD_CITY_ROOFS;
  const stats = { plots: 0, lots: 0 };

  // ── MODUŁY: rdzenie i mostki → place; gniazda broni → stożki ostrzału ───────────────────────────────────────────
  const modules = field.expanded.modules;
  const plazas = [], fire = [], cores = [];
  for (const m of modules) {
    if (m.y > 1e-6 && modules.some((o) => o !== m && o.type === m.type && Math.abs(o.x - m.x) < 1e-6 && Math.abs(o.y + m.y) < 1e-6)) continue;
    const y = -Math.abs(m.y);
    const R0 = m.r || Math.hypot(m.w || 4, m.h || 4);
    const core = m.type === 'reactor' || ((m.type === 'grav_proj' || m.type === 'shield_gen') && (m.r || 0) >= 30);
    if (core) cores.push([m.x, y]);
    if (core || m.type === 'bridge') plazas.push({ x: m.x, y, r: R0 + V.plazaPad * Du, mod: R0 });
    if (m.type === 'mount' || m.type.startsWith('turret_')) fire.push({ x: m.x, y, r: (m.r || 10) * 1.22 });
  }
  const inPlaza = (x, y) => { for (const p of plazas) if (Math.hypot(x - p.x, y - p.y) < p.r) return true; return false; };
  /** Pierścień wokół placu: 1 tuż za placem, 0 dalej niż 1,6 r. */
  const plazaRing = (x, y) => {
    let k = 0;
    for (const p of plazas) { const d = Math.hypot(x - p.x, y - p.y); if (d >= p.r) k = Math.max(k, 1 - sat((d - p.r) / (p.r * 0.6))); }
    return k;
  };
  const coreNear = (x, y) => { let d = Infinity; for (const [mx, my] of cores) d = Math.min(d, Math.hypot(x - mx, y - my) / Du); return d; };
  /** Sufit stożka ostrzału [jd] nad prostokątem parceli. */
  const fireCap = (x, y, hw, hh) => {
    let cap = Infinity;
    for (const f of fire) {
      const d = Math.max(0, sdBox(f.x - x, f.y - y, hw, hh)) - f.r;
      cap = Math.min(cap, TN.turretTop + Math.max(0, d / Du - TN.fireClear) * TN.fireSlope);
    }
    return cap;
  };

  // ── DZIAŁKI: elementy płytki dość duże na bryłę ─────────────────────────────────────────────────────────────────
  const KB = { pod: 1, block: 2, module: 3, chip: 4, box: 5, cyl: 6, grate: 7, twin: 8 };
  const plots = [];
  for (let ei = 0; ei < board.elems.length; ei++) {
    const e = board.elems[ei];
    if (!(e.kind >= KB.pod && e.kind <= KB.twin)) continue;
    const minJd = 2 * Math.min(e.hw, e.hh) / Du;
    if (minJd < V.minPlotJd) continue;
    plots.push(ei);
  }
  stats.plots = plots.length * 2;

  // ── PARCELE i PROFIL ──────────────────────────────────────────────────────────────────────────────────────────
  const lots = [];
  const al = TN.alley * Du, mg = TN.margin * Du;
  for (const ei of plots) {
    const e = board.elems[ei];
    const ax = e.axis;
    const hw = e.hw - mg, hh = ax ? e.hh - mg * 0.5 : e.hh - mg;   // na osi działka [−hh, hh] (lustro)
    if (hw <= 2 * Du || hh <= 2 * Du) continue;
    const longX = hw >= hh;
    // tryb działki: MEGA — jedna bryła tarasowa na całą działkę (kręgosłup na osi zawsze, duże kwartały z prawd.
    // megaP), SIATKA — parcele o boku z listy wariantu (różne na różnych działkach → różna ziarnistość zabudowy)
    const minJd = 2 * Math.min(hw, hh) / Du;
    const hm = hash3(ei, 77, seed);
    if (ax || (minJd >= 40 && hm < V.megaP)) {
      lots.push({ ei, x: e.x, y: ax ? 0 : e.y, hw, hh, axis: ax, k: 0, mega: true, longX });
      continue;
    }
    const lotT = V.lots[Math.floor(hash3(ei, 78, seed) * V.lots.length)] * Du;
    const nx = Math.max(1, Math.round((2 * hw) / lotT)), ny = Math.max(1, Math.round((2 * hh) / lotT));
    const lw = (2 * hw - (nx - 1) * al) / nx, lh = (2 * hh - (ny - 1) * al) / ny;
    for (let a = 0; a < nx; a++) {
      for (let bq = 0; bq < ny; bq++) {
        const lx = e.x - hw + lw / 2 + a * (lw + al);
        const ly = e.y - hh + lh / 2 + bq * (lh + al);
        lots.push({ ei, x: lx, y: ly, hw: lw / 2, hh: lh / 2, axis: false, k: a * 16 + bq + 1, mega: false, longX: lw >= lh });
      }
    }
  }
  stats.lots = lots.length;

  // dominanty: rytm wzdłuż osi (zakotwiczony w pierwszym rdzeniu), w każdym oknie największa parcela przy osi rowu
  const domPitch = V.domPitch * Du;
  const anchor = cores.length ? cores.reduce((a, q) => Math.min(a, q[0]), Infinity) : 0;
  const domPick = new Map();
  for (let li = 0; li < lots.length; li++) {
    const L = lots[li];
    const r = rOf(L);
    if (r < 0.8 || inPlaza(L.x, L.y)) continue;
    const kx = Math.round((L.x - anchor - domPitch * 0.5) / domPitch);
    const xk = anchor + domPitch * 0.5 + kx * domPitch;
    if (Math.abs(L.x - xk) > domPitch * 0.3) continue;
    const score = Math.min(L.hw, L.hh) * 2 / Du + (L.axis ? 30 : 0) - Math.abs(L.x - xk) / Du * 0.08 + r * 10;
    const cur = domPick.get(kx);
    if (!cur || score > cur.score) domPick.set(kx, { li, score });
  }
  const isDom = new Set([...domPick.values()].map((q) => q.li));

  function rOf(L) {
    const D = at(board.D, L.x, L.axis ? -c * 0.5 : L.y), T = at(board.T, L.x, L.axis ? -c * 0.5 : L.y);
    return sat(D / Math.max(1, T * 0.5));
  }

  const bldgs = [];
  const id = new Int32Array(n).fill(-1);
  for (let li = 0; li < lots.length; li++) {
    if (bldgs.length >= TN.maxBldgs) break;
    const L = lots[li];
    const e = board.elems[L.ei];
    const hs = hash3(L.ei, L.k, seed);
    if (hs > density && !isDom.has(li)) continue;
    const yc = L.axis ? -c * 0.5 : L.y;
    const T = at(board.T, L.x, yc);
    if (T < TN.tMinAny || T * Du < TN.tMinAnyU) continue;
    if (inPlaza(L.x, L.y)) continue;
    const r = rOf(L);
    const h2 = hash3(L.ei, L.k, seed + 101);
    let H;
    if (V.profile === 'spine') {
      // pas przy osi rowu: wieże (0,6–1,0 · hMax), dalej średnia zabudowa 8–16 jd, przy ścianach sama płytka
      H = r > 0.42 ? V.hMax * (0.35 + 0.65 * sstep(0.42, 0.9, r)) * (0.6 + 0.4 * h2) : (r > 0.2 ? 8 + 8 * h2 * sstep(0.2, 0.42, r) : 0);
    } else if (V.profile === 'ziggurat') {
      H = V.step * Math.floor(r * (V.hMax / V.step) + 0.25 + (h2 - 0.5) * 0.3);
    } else {
      H = V.hMax * (0.25 + 0.75 * h2 * h2) * (0.55 + 0.45 * r);
    }
    // rdzenie i pierścień placu wyżej; aleje poprzeczne niżej
    H *= 1 + V.coreBoost * Math.exp(-coreNear(L.x, L.y) / V.coreReach);
    H *= 1 + (V.ringBoost - 1) * plazaRing(L.x, L.y);
    if (V.avenue > 0 && !L.axis) {                       // kręgosłup na osi biegnie nad aleją ciągiem
      const P = V.avenue * Du, xa = L.x - Math.round(L.x / P) * P;
      if (Math.abs(xa) < V.avenueW * Du) H = Math.min(H, 4);
    }
    const dom = isDom.has(li) && T >= TN.tMinTower && T * Du >= TN.tMinTowerU;
    if (dom) H = Math.max(H, V.hMax * V.domK);
    H *= hMul;
    // sufity: smukłość, szerokość rowu, stożek ostrzału
    const lowMode = T < TN.tMinTower || T * Du < TN.tMinTowerU;
    // dominanta na wydłużonej działce: rzut skrócony do ~1,3 : 1 (reszta działki zostaje płytką)
    if (dom && L.hw > L.hh * 1.3) L.hw = L.hh * 1.3;
    if (dom && L.hh > L.hw * 1.3) L.hh = L.hw * 1.3;
    const minSide = 2 * Math.min(L.hw, L.hh) / Du;
    const fCap = fireCap(L.x, L.y, L.hw, L.hh);
    H = Math.min(H, (dom ? 2.2 : V.slender) * minSide, TN.tWidthK * T + TN.tWidthAdd * (dom ? 2 : 1), fCap);
    if (lowMode) H = Math.min(H, TN.lowCap);
    // niska bryła zostaje płytką (element układu jest już „niską zabudową”); wyjątek — wąski rów / mały okręt
    if (H < (lowMode ? TN.minH : TN.minTower)) continue;

    // rzut i piętra
    const big = minSide >= 26;
    const h3 = hash3(L.ei, L.k, seed + 202);
    let kind, shape;
    if (dom) { kind = K.dominant; shape = S.oct; }
    else if (lowMode) { kind = K.podium; shape = S.rect; }
    else if (L.mega) { kind = K.mega; shape = S.rect; }
    else if (!big) { kind = K.block; shape = h3 < 0.7 ? S.rect : S.oct; }
    else if (h3 < 0.36) { kind = K.tower; shape = S.rect; }
    else if (h3 < 0.56) { kind = K.tower; shape = S.oct; }
    else if (h3 < 0.78 && !L.axis) { kind = K.ell; shape = S.ell; }
    else { kind = K.twin; shape = S.twin; }
    const nT = dom ? 6 : (L.mega ? Math.max(3, Math.min(6, Math.floor(H / 5))) : Math.max(1, Math.min(5, Math.floor(H / 7))));
    const mn = Math.min(L.hw, L.hh);
    const step = L.mega ? Math.max(3 * Du, Math.min(mn * 0.15, 7 * Du)) : Math.min(mn * (dom ? 0.13 : 0.16), (dom ? 6 : 4.5) * Du);
    const tiers = [];
    for (let t = 0; t < nT; t++) {
      // wysokości pięter: pierwszy cokół, dalej rosnąco z rozrzutem; ostatnie = H
      const f = nT === 1 ? 1 : (t + 1) / nT;
      const ht = t === nT - 1 ? H : Math.max(TN.tierMin * (t + 1) * 0.6, H * Math.pow(f, 1.25) * (0.92 + 0.12 * hash3(L.ei, L.k * 8 + t, seed + 303)));
      let s = shape;
      if (shape === S.ell && t >= Math.ceil(nT / 2)) s = S.leg;
      if (shape === S.twin) s = t === 0 ? S.rect : (t === 1 ? S.twinBridge : S.twin);
      if (dom && t === 0) s = S.rect;
      // mega: górne piętro to cztery wieże w narożach (wyżej), środek o piętro niżej
      if (L.mega && t === nT - 1 && minSide >= 36 && hash3(L.ei, 79, seed) < 0.7) { s = S.quad; tiers[t - 1].h = Math.min(tiers[t - 1].h, H * 0.72); }
      if (L.mega && t > 0) {
        // wydłużony blok zwęża się szybciej wzdłuż dłuższego boku (bok krótszy · 1, dłuższy · (L / W)^0,7)
        const kx = L.hw >= L.hh ? Math.min(3, Math.pow(L.hw / L.hh, 0.7)) : 1, ky = L.hh > L.hw ? Math.min(3, Math.pow(L.hh / L.hw, 0.7)) : 1;
        tiers.push({ s, i: 0, a: Math.max(L.hw * 0.25, L.hw - step * t * kx), b: Math.max(L.hh * 0.25, L.hh - step * t * ky), h: ht });
      } else tiers.push({ s, i: t === 0 ? 0 : step * t, h: ht });
    }
    // dach
    let roof = R.flat;
    const h4 = hash3(L.ei, L.k, seed + 404);
    if (dom) roof = R.mast;
    else if (kind === K.tower && H > 18) roof = h4 < 0.35 ? R.mast : (h4 < 0.6 ? R.pad : R.plant);
    else if (kind === K.mega) roof = R.plant;
    else if (H > 9) roof = h4 < 0.5 ? R.plant : R.flat;
    const mh = (dom ? 14 : 7) * Math.min(1, hMul);
    if (roof === R.mast && H + mh * (dom ? 1.45 : 1) > fCap) roof = dom ? R.plant : R.pad;   // maszt też pod stożkiem ostrzału
    if (roof === R.mast) {
      const top = tiers[tiers.length - 1];
      const ms = Math.max(1.4 * Du, Math.min(mn - top.i, 4 * Du) * (dom ? 0.55 : 0.4));
      tiers.push({ s: S.mast, i: 0, a: ms, b: ms, h: top.h + mh });
      if (dom) tiers.push({ s: S.mast, i: 0, a: ms * 0.45, b: ms * 0.45, h: top.h + mh * 1.45 });
    }
    const sx = h3 * 7 % 1 < 0.5 ? -1 : 1, sy = L.axis ? -1 : (L.y < e.y ? -1 : 1);
    const bi = bldgs.length;
    bldgs.push({ x: L.x, y: L.y, hw: L.hw, hh: L.hh, axis: L.axis, kind, roof, seed: hash3(L.ei, L.k, seed + 505), sx, sy: kind === K.ell ? sy : -1,
      alley: al, H, tiers, plot: L.ei, dom });
    // raster numeru bryły (pół-kadłub, pół komórki zapasu)
    const yb = L.axis ? 0 : L.y + L.hh;
    const i0 = Math.max(0, ci(L.x - L.hw - c * 0.5)), i1 = Math.min(w - 1, ci(L.x + L.hw + c * 0.5));
    const j0 = Math.max(0, rj(Math.min(-1e-9, yb + c * 0.5))), j1 = Math.min(h - 1, rj(L.y - L.hh - c * 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) id[j * w + i] = bi;
  }
  // statystyki (obie burty; bryły osi raz)
  const by = {};
  let tiersN = 0, hSum = 0, hMax = 0;
  for (const b of bldgs) {
    const nm = Object.keys(K).find((k) => K[k] === b.kind);
    const m = b.axis ? 1 : 2;
    by[nm] = (by[nm] || 0) + m;
    tiersN += b.tiers.length * m; hSum += b.H * m; hMax = Math.max(hMax, b.H);
  }
  stats.lots = lots.reduce((a, L) => a + (L.axis ? 1 : 2), 0);
  stats.plots = plots.reduce((a, ei) => a + (board.elems[ei].axis ? 1 : 2), 0);
  stats.bldgs = bldgs.reduce((a, b) => a + (b.axis ? 1 : 2), 0);
  stats.byKind = by;
  stats.tiers = tiersN;
  stats.dominants = bldgs.filter((b) => b.dom).length;
  stats.hMeanJd = stats.bldgs ? Math.round(hSum / stats.bldgs * 10) / 10 : 0;
  stats.hMaxJd = Math.round(hMax * 10) / 10;
  stats.plazas = plazas.length;
  return { variant: V, detail: Du, grid: board.grid, id, bldgs, plazas, fire, stats };
}

/**
 * Próbka miasta w punkcie (x, y) [j.] (burta y > 0 — lustro): h — wysokość [jd] nad podłogą rowu (0 — brak bryły),
 * b — numer bryły (−1), t — piętro, sd — odległość od krawędzi tego piętra [jd] (ujemna wewnątrz), kind, roof.
 */
export function hullCitySample(city, x, y, out = {}) {
  const { x0, cell: c, w, h } = city.grid;
  const ya = -Math.abs(y);
  const i = Math.floor((x - x0) / c), j = Math.floor(-ya / c);
  out.h = 0; out.b = -1; out.t = -1; out.sd = 1e9; out.kind = 0; out.roof = 0; out.u = 0; out.v = 0;
  if (i < 0 || j < 0 || i >= w || j >= h) return out;
  const bi = city.id[j * w + i];
  if (bi < 0) return out;
  const b = city.bldgs[bi];
  const u = x - b.x, v = ya - b.y;
  const Du = city.detail;
  for (let t = b.tiers.length - 1; t >= 0; t--) {
    const d = hullCityTierSdf(b, b.tiers[t], u, v);
    if (d < 0) {
      out.h = b.tiers[t].h; out.b = bi; out.t = t; out.sd = d / Du; out.kind = b.kind; out.roof = b.roof; out.u = u; out.v = v;
      return out;
    }
  }
  return out;
}

/**
 * Relief dla mapy powierzchni kompozytora [jd nad podłogą rowu]: SURF.A mieści ±12 px obrazu, czyli przy drednocie
 * ~16 jd ponad ramę — wysokość pozorna ściśnięta w górę zakresu (tarasy zostają rozróżnialne, kolejność wysokości ta
 * sama). `capJd` — sufit reliefu (np. 24 px / tekseli na jd − rama).
 */
export function hullCityReliefJd(hJd, capJd) {
  const knee = capJd * 0.45;
  if (hJd <= knee) return hJd;
  return knee + (capJd - knee) * (1 - Math.exp(-(hJd - knee) / (capJd - knee) * 0.9));
}
