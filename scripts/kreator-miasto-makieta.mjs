// MAKIETA „miasta z wieżowcami na grzbiecie” (temat 3 generatora kadłubów; propozycja: docs/PROPOZYCJA-kreator-miasto.md).
//
// Podkład: zrzuty prawdziwego kompozytora („dziś”, drednot z otwartym rowem osi i Colossus) z makiety tematu 1
// (scripts/kreator-plytka-makieta.mjs — te same kadry i kamery; domyślnie z worktree `kreator-plytka-f30b1a`, kopia
// w <out>/dzis/). Na nim: układ płytki (wariant A tematu 1, ten sam raster co w makiecie tematu 1) i ZABUDOWA
// z generatora `src/game/hullDesign/hullDesignCity.js` — raster CPU z wysokością pozorną [jd]: tarasy z fazą krawędzi,
// rzucany cień (światło z lewej-góry obrazu jak malowane światło kompozytora, HD_LOOK.paint.dir, wysokość słońca ~37°),
// AO kanionów, ton dachu z wysokością. Raster w gęstości kompozytora (`hullComposerTexPerUnit` — drednot 1,02 teks./j.),
// w zbliżeniach powiększony — makieta nie pokazuje detalu, którego kompozytor nie da.
//
//   node scripts/kreator-miasto-makieta.mjs [--out .tmp/kreator/miasto-makieta] [--dzis <katalog zrzutów dziś>]
//        [--tylko a,b,c,d,e | id kadru] [--rek A] [--pomiar]
//
// --pomiar — tylko czasy generatora (CPU, średnia z serii 40, minimum z 5 serii) i liczby brył → <out>/pomiar.json.

import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng, writePng } from './webgpu/png.mjs';
import { hullDesignPreset } from '../src/game/hullDesign/hullDesignPresets.js';
import { buildHullField, sampleHullField } from '../src/game/hullDesign/hullDesignGeometry.js';
import { buildHullBoard, hullBoardSample, HD_BOARD_KINDS as K } from '../src/game/hullDesign/hullDesignBoard.js';
import { buildHullCity, hullCitySample, hullCityTierSdf, HD_CITY_VARIANTS, HD_CITY_ROOFS as ROOF, HD_CITY_KINDS as CK, HD_CITY_SHAPES as CS } from '../src/game/hullDesign/hullDesignCity.js';
import { hullComposerTexPerUnit } from '../src/3d/hullDesign/hullComposer.js';

const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
const out = resolve(repo, String(opt.out || '.tmp/kreator/miasto-makieta'));
const dzisSrc = resolve(repo, String(opt.dzis || '../kreator-plytka-f30b1a/.tmp/kreator/plytka-makieta/dzis'));
const only = opt.tylko ? new Set(String(opt.tylko).split(',')) : null;
const REC = String(opt.rek || 'A');
mkdirSync(join(out, 'dzis'), { recursive: true });
const SW = 1600, SH = 900;

// ── PROJEKTY (jak w makiecie tematu 1) ───────────────────────────────────────────────────────────────────────────
function openTrench(d0) {
  const d = structuredClone(d0);
  d.shapes = d.shapes.filter((s) => !(s.kind === 'block' && (s.level ?? 1) >= 1 && s.y === 0 && s.x > -2700 && s.x < 2460));
  d.name += ' — otwarty rów (makieta)';
  return d;
}
const DESIGNS = {
  rowOtwarty: () => openTrench(hullDesignPreset('dreadnought')),
  colossus: () => hullDesignPreset('colossus'),
  citadella: () => hullDesignPreset('citadella'),
  bellator: () => hullDesignPreset('bellator')
};
const fields = {}, boards = {}, cities = {};
const fieldOf = (k) => (fields[k] ||= buildHullField(DESIGNS[k]()));
const boardOf = (k) => (boards[k] ||= buildHullBoard(fieldOf(k), { variant: 'A' }));
const cityOf = (k, v) => (cities[`${k}|${v}`] ||= buildHullCity(fieldOf(k), boardOf(k), { variant: v }));

// ── POMIAR ────────────────────────────────────────────────────────────────────────────────────────────────────────
if (opt.pomiar) {
  const res = {};
  for (const k of ['rowOtwarty', 'colossus', 'citadella', 'bellator']) {
    const f = fieldOf(k), bd = boardOf(k);
    res[k] = {};
    for (const v of Object.keys(HD_CITY_VARIANTS)) {
      let best = Infinity, c = null;
      // seria 40 przebiegów (krok zegara CPU w Windows ~15,6 ms), minimum z 5 serii
      for (let r = 0; r < 5; r++) {
        const c0 = process.cpuUsage();
        for (let q = 0; q < 40; q++) c = buildHullCity(f, bd, { variant: v });
        const c1 = process.cpuUsage(c0);
        best = Math.min(best, (c1.user + c1.system) / 1000 / 40);
      }
      res[k][v] = { cpuMinMs: Math.round(best * 10) / 10, ...c.stats, tabelaKB: Math.round(c.bldgs.reduce((a, b) => a + 2 + b.tiers.length, 0) * 16 / 1024) };
      console.log(k.padEnd(12), v, `${res[k][v].cpuMinMs} ms CPU`, JSON.stringify(c.stats));
    }
  }
  writeFileSync(join(out, 'pomiar.json'), JSON.stringify(res, null, 2));
  process.exit(0);
}

// ── KADRY ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const fitZoom = (k, m = 0.92) => { const im = fieldOf(k).image; return Math.min(SW * m / im.w, SH * m / im.h); };
const whole = (k) => { const im = fieldOf(k).image; return { x: im.cx, y: im.cy, zoom: fitZoom(k) }; };
const ROW3600 = () => ({ x: -400, y: -330, zoom: SW / 3600 });
const ROW1200 = () => ({ x: 650, y: -150, zoom: SW / 1200 });
const RDZEN = () => ({ x: -1150, y: -230, zoom: SW / 1200 });
const COLRUFA = () => ({ x: -330, y: 0, zoom: SW / 700 });
const KADRY = [
  { id: 'a1-drednot-caly', set: 'a', design: 'rowOtwarty', cam: () => whole('rowOtwarty'), variant: REC, pair: true, opis: 'drednot cały: góra płytka bez miasta, dół z miastem' },
  { id: 'b1-row-3600', set: 'b', design: 'rowOtwarty', cam: ROW3600, variant: REC, opis: 'rów od ostrza do rufy, 3 600 j.' },
  { id: 'b2-row-1200', set: 'b', design: 'rowOtwarty', cam: ROW1200, variant: REC, opis: 'zbliżenie rowu, 1 200 j.' },
  { id: 'b3-rdzen-plac', set: 'b', design: 'rowOtwarty', cam: RDZEN, variant: REC, opis: 'zbliżenie przy rdzeniu: plac, pierścień zabudowy, dominanta (1 200 j.)' },
  ...Object.keys(HD_CITY_VARIANTS).flatMap((v) => [
    { id: `c-${v}-row-3600`, set: 'c', design: 'rowOtwarty', cam: ROW3600, variant: v, opis: `wariant ${HD_CITY_VARIANTS[v].label}: rów 3 600 j.` },
    { id: `c-${v}-row-1200`, set: 'c', design: 'rowOtwarty', cam: ROW1200, variant: v, opis: `wariant ${HD_CITY_VARIANTS[v].label}: zbliżenie 1 200 j.` }
  ]),
  { id: 'd1-colossus', set: 'd', design: 'colossus', cam: () => whole('colossus'), variant: REC, pair: true, opis: 'Colossus cały: góra płytka, dół z regułą miasta' },
  { id: 'd2-colossus-rufa', set: 'd', design: 'colossus', cam: COLRUFA, variant: REC, pair: true, opis: 'Colossus z bliska (700 j.): góra płytka, dół z regułą miasta' },
  { id: 'e1-swiatla-1200', set: 'e', design: 'rowOtwarty', cam: ROW1200, variant: REC, glow: true, opis: 'słabe, rzadkie światła tarasów i masztów (1 200 j.)' },
  { id: 'e2-swiatla-3600', set: 'e', design: 'rowOtwarty', cam: ROW3600, variant: REC, glow: true, opis: 'jw., 3 600 j.' }
].filter((k) => !only || only.has(k.set) || only.has(k.id));

const shotName = (k) => `${k.design}_${k.cam().x.toFixed(0)}_${k.cam().y.toFixed(0)}_${k.cam().zoom.toFixed(4)}.png`;

// ── RASTER UKŁADU PŁYTKI (kopia rastra makiety tematu 1, wariant A) ──────────────────────────────────────────────
const COL = {
  floor: [27, 25, 24], bus: [94, 82, 64], trace: [80, 71, 57], via: [138, 126, 102],
  pod: [128, 130, 134], block: [104, 106, 111], blockChip: [64, 66, 70], module: [92, 95, 99], slat: [62, 64, 68],
  chip: [38, 39, 42], pin: [150, 140, 118], box: [112, 106, 98], cyl: [126, 118, 106], grate: [74, 74, 76], twin: [100, 101, 106], pad: [130, 118, 96]
};
const fract = (v) => v - Math.floor(v);
const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
function hashF(a, b) { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }
function sdCham(x, y, hw, hh, ch) {
  const ax = Math.abs(x), ay = Math.abs(y);
  const qx = ax - hw, qy = ay - hh;
  const box = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
  return Math.max(box, (ax + ay - (hw + hh - ch)) * Math.SQRT1_2);
}
function boardPoint(board, x, y, o) {
  const S = hullBoardSample(board, x, y, o.s || (o.s = {}));
  o.a = sat((S.dom - 0.3) / 0.4) * sat((S.D - 0.45) / 0.5);
  o.h = 0; o.c = COL.floor;
  if (o.a <= 0) return o;
  const Du = board.detail, V = board.variant;
  const gx = fract(x / (6 * Du)), gy = fract(S.y / (6 * Du));
  if (Math.min(gx, 1 - gx, gy, 1 - gy) < 0.04) o.h = -0.15;
  for (const r of board.rings) {
    if (S.T < r.t) break;
    if (Math.abs(S.D - r.r) < V.ringW * 0.5) { o.h = 0.45; o.c = COL.bus; }
  }
  if (Math.abs(S.E - V.gap * 0.5) < Math.min(V.traceW * 0.5, V.gap * 0.5 - 0.6) && S.D > V.gap * 0.5) { o.h = 0.3; o.c = COL.trace; }
  if (S.tr < V.traceW * 0.5) { o.h = 0.35; o.c = COL.trace; }
  if (S.id >= 0) {
    const e = board.elems[S.id];
    const lx = x - e.x, ly = S.y - e.y;
    const sd = sdCham(lx, ly, e.hw, e.hh, e.ch);
    if (sd < 0) {
      const u = lx / Du, v = ly / Du, sdj = sd / Du, hw = e.hw / Du, hh = e.hh / Du;
      const bev = sat(-sdj / 0.7);
      let h = 0, c = COL.box;
      switch (e.kind) {
        case K.pod: { h = 3.4; c = COL.pod; if (Math.abs(fract(u / 3) - 0.5) < 0.1 && sdj < -3) h -= 0.5; if (sdj > -2.6 && sdj < -1.8) h -= 0.7; if (Math.abs(v) < hh * 0.22 && sdj < -3) h += 0.7; break; }
        case K.block: {
          h = 2.6; c = COL.block;
          if (sdj > -3.2 && sdj < -2.4) h -= 0.7;
          if (sdj < -4.5) { const cu = (u + hw) / 8, cv = (v + hh) / 6; if (Math.abs(fract(cu) - 0.5) < 0.32 && Math.abs(fract(cv) - 0.5) < 0.27 && hashF(Math.floor(cu) + e.seed * 1e6, Math.floor(cv)) > 0.25) { h += 0.7; c = COL.blockChip; } }
          break;
        }
        case K.module: { h = 2.0; c = COL.module; if (sdj > -2.4 && sdj < -1.8) h -= 0.6; if (sdj < -3) { const along = hw >= hh ? u : v; if (Math.abs(fract(along / 1.6) - 0.5) < 0.2) { h -= 0.4; c = COL.slat; } } break; }
        case K.chip: {
          const longX = hw >= hh;
          const bw = longX ? hw - 0.4 : hw - 1.3, bh = longX ? hh - 1.3 : hh - 0.4;
          if (Math.abs(u) < bw && Math.abs(v) < bh) { h = 1.3; c = COL.chip; if (Math.hypot(u + bw - 1.2, v + bh - 1.2) < 0.5) h = 1.0; }
          else if (Math.abs(fract((longX ? u : v) / 1.5) - 0.5) < 0.22) { h = 0.5; c = COL.pin; } else { h = 0; c = COL.floor; }
          break;
        }
        case K.cyl: { const longX = hw >= hh; const t = (longX ? v : u) / (longX ? hh : hw); h = Math.sqrt(Math.max(0, 1 - t * t)) * Math.min(3, (longX ? hh : hw) * 0.8) + 0.3; c = COL.cyl; if (Math.abs(fract((longX ? u : v) / 1.8) - 0.5) > 0.38) h -= 0.3; break; }
        case K.grate: { c = COL.grate; h = sdj > -1 ? 1.0 : (Math.abs(fract((hw >= hh ? u : v) / 1.6) - 0.5) < 0.25 ? 0.8 : 0.15); break; }
        case K.twin: { const a = hw >= hh ? u : v; h = Math.abs(a) < 0.5 ? 0 : 1.4; c = COL.twin; break; }
        case K.via: { const rr = Math.hypot(u, v); if (rr > hw) { h = o.h; c = o.c; break; } h = rr < hw * 0.42 ? 0.1 : 0.55; c = COL.via; break; }
        case K.pad: { h = 0.6; c = COL.pad; if (Math.hypot(u, v) < Math.min(hw, hh) * 0.35) h = 0.25; break; }
        default: { h = 1.2; c = COL.box; if (sdj > -1.4 && sdj < -1.0) h -= 0.3; }
      }
      o.h = h * (0.35 + 0.65 * bev); o.c = c;
    }
  }
  return o;
}

// ── RASTER MIASTA ─────────────────────────────────────────────────────────────────────────────────────────────────
// Barwy dachów (sRGB, zastępcze — w kompozytorze z palety: płyta / nadbudówka / metal): ton rośnie z wysokością, więc
// niskie bryły zlewają się z ciemną płytką, wysokie zbliżają do jasnych płyt pancerza TN.
const ROOF_LO = [66, 68, 72], ROOF_HI = [200, 204, 210];
const MAST = [196, 198, 202], PADC = [150, 138, 104], VENT = [52, 54, 58], DOMC = [168, 172, 180];
const WARM = [255, 186, 112];
/** Punkt miasta: h [jd] (z detalem dachu), barwa, emisja; null — brak bryły. */
function cityPoint(city, x, y, o, glow) {
  const S = hullCitySample(city, x, y, o.cs || (o.cs = {}));
  if (S.h <= 0) return false;
  const Du = city.detail;
  const b = city.bldgs[S.b];
  const top = S.t === b.tiers.length - 1 || b.tiers[S.t].s === CS.mast;
  const tier = b.tiers[S.t];
  const u = S.u / Du, v = S.v / Du, sd = S.sd;
  let h = S.h;
  // faza krawędzi piętra: jasna od światła, ciemna od cienia — kierunek krawędzi z gradientu odległości rzutu
  // (w kompozytorze: ten sam Sobel na reliefie co malowane światło), attyka tarasu tuż za fazą
  const bev = 1.4;
  o.lit = 1;
  if (sd > -bev) {
    const e2 = 0.35 * Du;
    const gx = hullCityTierSdf(b, tier, S.u + e2, S.v) - hullCityTierSdf(b, tier, S.u - e2, S.v);
    let gy = hullCityTierSdf(b, tier, S.u, S.v + e2) - hullCityTierSdf(b, tier, S.u, S.v - e2);
    if (y > 0) gy = -gy;                                 // próbka miasta leży w (x, −|y|): burta y > 0 to lustro
    const ndl = -(gx * LXY[0] + gy * LXY[1]) / (Math.hypot(gx, gy) || 1);   // > 0: krawędź zwrócona ku światłu
    o.lit = 1 + 0.55 * ndl * (1 - sat(-sd / bev) * 0.5);
    h -= (1 + sd / bev) * 0.35;
  } else if (!top && sd > -bev - 0.9) { h += 0.35; o.lit = 1.08; }
  const tone = Math.pow(sat(S.h / 40), 0.85);
  let c = [0, 1, 2].map((q) => ROOF_LO[q] + (ROOF_HI[q] - ROOF_LO[q]) * (0.12 + 0.88 * tone));
  if (b.dom) c = c.map((q, i) => q * 0.6 + DOMC[i] * 0.4 * (0.6 + 0.4 * tone));
  // szwy płyt dachu co 6 jd
  const gx = fract(u / 6 + b.seed * 3), gy = fract(v / 6 + b.seed * 5);
  if (sd < -bev - 1 && Math.min(gx, 1 - gx, gy, 1 - gy) < 0.05) c = c.map((q) => q * 0.82);
  if (tier.s === CS.mast) { c = MAST; }
  else if (top && sd < -bev - 1.6) {
    if (b.roof === ROOF.plant) {
      // skrzynie wentylacji: siatka 5 jd, wcięcie od krawędzi
      const qx = fract(u / 5 + 0.5), qy = fract(v / 5 + 0.5);
      if (Math.abs(qx - 0.5) < 0.24 && Math.abs(qy - 0.5) < 0.3 && hashF(Math.floor(u / 5 + 0.5) + b.seed * 1e6, Math.floor(v / 5 + 0.5)) < 0.6) { h += 1.1; c = VENT; }
    } else if (b.roof === ROOF.pad) {
      const rr = Math.hypot(u, v), R = Math.max(2, -sd * 0.0 + Math.min(b.hw, b.hh) / Du * 0.42);
      if (Math.abs(rr - R) < 0.55 || (rr < R * 0.18)) { c = PADC; h += 0.1; }
    }
  }
  let e = 0;
  if (glow) {
    // rzadkie, słabe światła: kropki na attykach tarasów (1 na ~7 jd, 14%) i lampy masztów dominant
    if (!top && sd > -bev - 1.2 && sd < -bev + 0.1) {
      const t = Math.abs(u) > Math.abs(v) ? v : u;
      const cell = Math.floor(t / 7 + b.seed * 9), fx = fract(t / 7 + b.seed * 9);
      if (Math.abs(fx - 0.5) < 0.14 && hashF(cell + S.b * 131, S.t * 17) < 0.14) e = 0.9;
    }
    if (tier.s === CS.mast && sd < -0.5 && b.dom) e = 1.0;
  }
  o.h = h; o.c = c.map((q) => q * o.lit); o.e = e;
  return true;
}

/** Wysokość podkładu poza rowem [jd nad podłogą rowu] — odbiorca cienia na płytach. */
const LV_H = [0, 6.5, 11, 14];
function levelHeight(f, x, y) {
  for (let lv = 3; lv >= 0; lv--) if (sampleHullField(f, lv, x, y) < 0) return LV_H[lv];
  return -1e3;
}

// światło z lewej-góry obrazu (−x, −y świata) — HD_LOOK.paint.dir (−0,6; 0,8 w osi y w górę obrazu); słońce ~37°
const LXY = [-0.6, -0.8], TAN_EL = 0.75;
const LZ = TAN_EL / Math.hypot(1, TAN_EL), LH = 1 / Math.hypot(1, TAN_EL);
const L3 = [LXY[0] * LH, LXY[1] * LH, LZ];

function render(base, k, withCity) {
  const f = fieldOf(k.design), board = boardOf(k.design), city = cityOf(k.design, k.variant), cam = k.cam();
  const Du = board.detail;
  const tpu = hullComposerTexPerUnit(f.image.w, f.image.h);
  const r = cam.zoom >= tpu ? tpu : Math.min(tpu, cam.zoom * 2);
  // zapas na cień spoza kadru
  let hTop = 0;
  if (withCity) for (const b of city.bldgs) hTop = Math.max(hTop, b.tiers[b.tiers.length - 1].h);
  const padJ = (hTop / TAN_EL) * Du + 4;
  const wx0 = cam.x - SW / 2 / cam.zoom - padJ, wy0 = cam.y - SH / 2 / cam.zoom - padJ;
  const RW = Math.ceil((SW / cam.zoom + 2 * padJ) * r) + 2, RH = Math.ceil((SH / cam.zoom + 2 * padJ) * r) + 2;
  const N = RW * RH;
  const H = new Float32Array(N), A = new Float32Array(N), E = new Float32Array(N), C = new Uint8Array(N * 3), OCC = new Float32Array(N).fill(-1e3), REC_ = new Float32Array(N), BLD = new Uint8Array(N);
  const o = {};
  for (let j = 0; j < RH; j++) {
    for (let i = 0; i < RW; i++) {
      const x = wx0 + (i + 0.5) / r, y = wy0 + (j + 0.5) / r;
      const q = j * RW + i;
      boardPoint(board, x, y, o);
      let a = o.a, h = o.h, c = o.c, e = 0;
      if (withCity && cityPoint(city, x, y, o, !!k.glow)) { a = 1; h = o.h; c = o.c; e = o.e; OCC[q] = h; BLD[q] = 1; }
      H[q] = h; A[q] = a; E[q] = e; C[q * 3] = Math.min(255, c[0]); C[q * 3 + 1] = Math.min(255, c[1]); C[q * 3 + 2] = Math.min(255, c[2]);
      REC_[q] = a > 0.5 ? h : levelHeight(f, x, y);
    }
  }
  const texJd = 1 / (r * Du);                      // jd na teksel
  // cień rzucany: marsz ku światłu po rastrze, przeszkody — tylko bryły miasta
  const SHD = new Float32Array(N).fill(1);
  if (withCity && hTop > 0) {
    const steps = Math.ceil(hTop / TAN_EL / texJd) + 2;
    const sx = LXY[0], sy = LXY[1];
    for (let j = 0; j < RH; j++) {
      for (let i = 0; i < RW; i++) {
        const q = j * RW + i;
        const h0 = REC_[q];
        if (h0 < -100) continue;
        let occ = 0;
        for (let s = 1; s <= steps; s++) {
          const ii = Math.round(i + sx * s), jj = Math.round(j + sy * s);
          if (ii < 0 || jj < 0 || ii >= RW || jj >= RH) break;
          const t = s * texJd;
          const hq = OCC[jj * RW + ii];
          if (hq < -100) continue;
          const rise = hq - h0 - t * TAN_EL;
          if (rise > 0) occ = Math.max(occ, sat(rise / (0.8 + 0.06 * t)));
          if (h0 + t * TAN_EL > hTop) break;
        }
        SHD[q] = 1 - 0.62 * occ;
      }
    }
  }
  // AO kanionów: próbki wysokości w 8 kierunkach na 3 promieniach (jak AO kompozytora, HD_LOOK.ao — dłuższe promienie)
  const AO = new Float32Array(N).fill(1);
  if (withCity) {
    const RADS = [[3, 1.0], [8, 0.8], [18, 0.6]];
    for (let j = 0; j < RH; j++) {
      for (let i = 0; i < RW; i++) {
        const q = j * RW + i;
        if (A[q] <= 0) continue;
        let oc = 0;
        for (const [rad, wgt] of RADS) {
          const rp = rad / texJd;
          for (let d = 0; d < 8; d++) {
            const an = (d + (rad > 5 ? 0.5 : 0)) / 8 * Math.PI * 2;
            const ii = Math.round(i + Math.cos(an) * rp), jj = Math.round(j + Math.sin(an) * rp);
            if (ii < 0 || jj < 0 || ii >= RW || jj >= RH) continue;
            oc += sat((H[jj * RW + ii] - H[q] - 0.5) / rad * 0.9) * wgt;
          }
        }
        AO[q] = Math.max(0.35, 1 - oc / (8 * 2.4) * 1.6);
      }
    }
  }
  // cieniowanie: normalna z wysokości (stok ograniczony — ściana tarasu daje jasną / ciemną krawędź, nie biel), wnęki
  const shade = new Float32Array(N * 3);
  const sMax = 2.4;
  for (let j = 1; j < RH - 1; j++) {
    for (let i = 1; i < RW - 1; i++) {
      const q = j * RW + i;
      if (A[q] <= 0) continue;
      let sx = (H[q + 1] - H[q - 1]) / (2 * texJd), sy = (H[q + RW] - H[q - RW]) / (2 * texJd);
      sx = Math.max(-sMax, Math.min(sMax, sx)); sy = Math.max(-sMax, Math.min(sMax, sy));
      if (BLD[q]) { sx *= 0.25; sy *= 0.25; }            // krawędź bryły oświetla faza (o.lit), nie skok wysokości
      const nl = Math.hypot(sx, sy, 1);
      const lam = (-sx * L3[0] - sy * L3[1] + L3[2]) / nl / L3[2];
      const avg = (H[q + 1] + H[q - 1] + H[q + RW] + H[q - RW]) * 0.25;
      const cav = BLD[q] ? 1 : Math.max(0.55, 1 + Math.min(0, H[q] - avg) * 0.6);
      const k2 = Math.max(0.15, Math.min(1.45, 0.3 + 0.7 * lam)) * cav * AO[q] * SHD[q];
      for (let ch = 0; ch < 3; ch++) shade[q * 3 + ch] = C[q * 3 + ch] * k2 + E[q] * WARM[ch];
    }
  }
  const img = { width: SW, height: SH, data: new Uint8Array(base.data) };
  const SHC = [0.86, 0.9, 1.0];     // cień na płytach: chłodny (odbicie nieba jak malowane światło)
  for (let py = 0; py < SH; py++) {
    for (let px = 0; px < SW; px++) {
      const x = cam.x + (px + 0.5 - SW / 2) / cam.zoom, y = cam.y + (py + 0.5 - SH / 2) / cam.zoom;
      const fx = (x - wx0) * r - 0.5, fy = (y - wy0) * r - 0.5;
      const i = Math.floor(fx), j = Math.floor(fy);
      if (i < 1 || j < 1 || i + 1 >= RW - 1 || j + 1 >= RH - 1) continue;
      const tx = fx - i, ty = fy - j;
      let a = 0, sh = 0;
      const cc = [0, 0, 0];
      for (let qq = 0; qq < 4; qq++) {
        const q = (j + (qq >> 1)) * RW + i + (qq & 1);
        const wq = ((qq & 1) ? tx : 1 - tx) * ((qq >> 1) ? ty : 1 - ty);
        a += wq * A[q];
        sh += wq * SHD[q];
        for (let ch = 0; ch < 3; ch++) cc[ch] += wq * A[q] * shade[q * 3 + ch];
      }
      const po = (py * SW + px) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const bs = img.data[po + ch] * (sh < 1 ? sh * (sh + (1 - sh) * SHC[ch]) : 1);
        img.data[po + ch] = Math.max(0, Math.min(255, Math.round(bs * (1 - a) + cc[ch])));
      }
    }
  }
  return img;
}

function stack(a, b) {
  const G = 6, W = a.width, Hh = a.height + G + b.height;
  const data = new Uint8Array(W * Hh * 4);
  data.set(a.data, 0);
  for (let i = a.width * a.height * 4; i < a.width * (a.height + G) * 4; i += 4) { data[i] = 200; data[i + 1] = 160; data[i + 2] = 40; data[i + 3] = 255; }
  data.set(b.data, W * (a.height + G) * 4);
  return { width: W, height: Hh, data };
}

const raport = [];
for (const k of KADRY) {
  const t0 = performance.now();
  const nm = shotName(k);
  const local = join(out, 'dzis', nm);
  if (!existsSync(local)) {
    const src = join(dzisSrc, nm);
    if (!existsSync(src)) throw new Error(`brak zrzutu dziś: ${src} (uruchom scripts/kreator-plytka-makieta.mjs z tą kamerą)`);
    copyFileSync(src, local);
  }
  const base = readPng(local);
  const city = render(base, k, true);
  const file = join(out, `${k.id}.png`);
  writePng(file, k.pair ? stack(render(base, k, false), city) : city);
  const st = cityOf(k.design, k.variant).stats;
  raport.push({ kadr: k.id, plik: file, opis: k.opis, wariant: k.variant, bryly: st.bldgs, dominanty: st.dominants, hMaxJd: st.hMaxJd, ms: Math.round(performance.now() - t0) });
  console.log(k.id.padEnd(22), file, `${Math.round(performance.now() - t0)} ms`, JSON.stringify(st));
}
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2));
