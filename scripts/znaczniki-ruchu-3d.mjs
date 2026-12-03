// scripts/znaczniki-ruchu-3d.mjs
//
// ZNACZNIKI KADŁUBÓW RUCHU v2 NA MASKACH Z RZUTU MODELU (2026-12-03, ruch cywilny tylko w 3D). Sprite kadłuba ruchu to
// rzut modelu 3D z góry (scripts/kadluby-ruchu-3d.mjs → src/data/trafficHullLayouts.js, assets/ships/ruch/), więc miejsca
// dobrane na dawnych sprite'ach leżą obok kadłuba. Skrypt liczy je od nowa na nowej masce (alfa ≥ 40 jak hullBodies.js),
// tymi samymi regułami co strażniki (tests/trafficHullData.test.mjs, tests/freighterSideThrusters.test.mjs):
//   bridge  strefa mostka: poziom z pola kadłuba (SHIP_CLASSES), wymiar poziomu (BRIDGE_LEVELS) / skala, środek —
//           mostek modelu z raportu eksportu (TRAFFIC_HULL_LAYOUTS.bridge), przesunięty, gdy dysze lub gniazda za blisko;
//   side    cztery dysze SIDE w narożnikach: oś ~0,6 R od krawędzi alfy, wydech w pustkę, sponson na kadłubie, poza strefą
//           mostka i ładownią;
//   core    komora reaktora: najgłębsze miejsce rufowej połowy, r ≤ 1 komórka, obudowa (hr — moduł reaktora poziomu)
//           z dala od mostka, poziom = poziom mostka;
//   fuel    zbiornik paliwa obok komory (poza nią), na kadłubie;
//   hardpoints  gniazda okrętów (rajder, przemytnik, łowca, kuter): dawne miejsca ściśnięte w poprzek do szerokości
//           nowego kadłuba i przyciągnięte do kadłuba;
//   cargo   ładownia kadłubów z przeładunkiem (E12): obwiednia kontenerów modelu, siatka zatok z pozycji kontenerów.
// Wynik: src/data/trafficHullMarkers.js (czytają go hardpointEditorDefaults.js, shipBridge.js, reactorCores.js,
// fuelTanks.js, cargoBays.js, cargoContainers.js). Po nim: node scripts/rdzenie-auto-ruchu.mjs,
// node scripts/lampy-nawigacyjne.mjs --zapisz, node scripts/wieze-proxy-ruchu.mjs.
//
// Użycie: node scripts/znaczniki-ruchu-3d.mjs [--zrzuty]  (zrzuty znaczników do .tmp/ruch-3d/znaczniki/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng, encodePng } from './webgpu/png.mjs';
import { TRAFFIC_HULLS } from '../src/data/trafficHulls.js';
import { TRAFFIC_HULL_LAYOUTS } from '../src/data/trafficHullLayouts.js';
import { TRAFFIC_HULL_MODELS } from '../src/data/trafficHullModels.js';
import { TRAFFIC_HULL_OUTLINES } from '../src/data/trafficHullOutlines.js';
import { getHullRenderSize, getWeaponTierForHull } from '../src/data/ships.js';
import { SHIP_CLASSES } from '../src/data/shipClasses.js';
import { BRIDGE_LEVELS } from '../src/data/bridgeLevels.js';
import { SIDE_NOZZLE_MOUTH, SIDE_NOZZLE_RADIUS } from '../src/3d/sideNozzleFrame.js';
import { getEngineVfxScaleForHullId } from '../src/3d/engineVfxScale.js';
import { MODELE, sciezkaZrodla, czytajGlb, trojkatySceny } from './statki-glb-gry.mjs';
import { bridgeZoneMargin } from '../src/game/shipBridge.js';
import { CARGO_BAY_HULLS_BASE } from '../src/data/cargoBays.js';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CEL = path.join(KORZEN, 'src', 'data', 'trafficHullMarkers.js');
const ALPHA = 40;
const CELL = 15;                                        // komórka siatki belek [j.]
const HR = { 1: 5, 2: 8, 3: 14, 4: 18, 5: 24, 6: 30 };  // promień modułu reaktora poziomu [j.] (kreator)
// prom z modelu 3D ma 29 j. szerokości — strefa I × 0,8 (lampy mostka po bokach strefy), dron × 0,8
const SHRUNK = { inter_station_shuttle: 0.8, crew_shuttle: 0.8, repair_drone: 0.8 };
const ARMED = new Set(['smuggler', 'pirate_raider', 'bounty_hunter', 'police_cutter']);
const CARGO = new Set(['inter_station_shuttle', 'container_ship', 'long_haul_freighter', 'heavy_freighter']);
const r1 = (v) => Math.round(v * 10) / 10;

function maskOf(id) {
  const img = readPng(fileURLToPath(TRAFFIC_HULLS[id].sprite));
  const { width: W, height: H, data } = img;
  const solid = (x, y) => {
    const xi = Math.floor(W / 2 + x), yi = Math.floor(H / 2 + y);
    if (xi < 0 || yi < 0 || xi >= W || yi >= H) return false;
    return data[(yi * W + xi) * 4 + 3] >= ALPHA;
  };
  let n = 0, x0 = W, x1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] >= ALPHA) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; }
  const size = getHullRenderSize(id, W, H);
  return { img, W, H, solid, n, xMin: x0 - W / 2, xMax: x1 + 1 - W / 2, s: { x: size.w / W, y: size.h / H } };
}

// odległość do najbliższej pustki (promień pierścieni, krok 1 px) — do maxR
function clearance(M, x, y, maxR) {
  if (!M.solid(x, y)) return 0;
  for (let r = 1; r <= maxR; r++) {
    const n = Math.max(8, Math.ceil(2 * Math.PI * r / 2));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      if (!M.solid(x + Math.cos(a) * r, y + Math.sin(a) * r)) return r;
    }
  }
  return maxR;
}

function rectDist(z, x, y) {
  const dx = Math.max(0, Math.abs(x - z.x) - z.w / 2), dy = Math.max(0, Math.abs(y - z.y) - z.h / 2);
  return Math.hypot(dx, dy);
}

// ---------------------------------------------------------------- dysze SIDE (reguły freighterSideThrusters.test.mjs)
function sideOk(M, m, R, avoid) {
  const out = m.y > 0 ? 1 : -1;
  if (!M.solid(m.x, m.y)) return false;
  let inset = 0;
  while (M.solid(m.x, m.y + out * (inset + 1))) inset++;
  if (!(inset >= 0.2 * R.y && inset <= 1.2 * R.y)) return false;
  for (const dx of [-R.x, 0, R.x]) {
    for (let d = inset + 2; d <= (SIDE_NOZZLE_MOUTH + 1) * R.y; d++) if (M.solid(m.x + dx, m.y + out * d)) return false;
  }
  let n = 0, s = 0;
  for (let ax = -1.2 * R.x; ax <= 1.2 * R.x; ax += 2) for (let d = 0; d <= 1.5 * R.y; d += 2) { n++; if (M.solid(m.x + ax, m.y - out * d)) s++; }
  if (s / n < 0.9) return false;
  // płyta sponsonu (−1,5 R w głąb, +1,12 R na zewnątrz, ±1,2 R wzdłuż) poza strefami do ominięcia (mostek, ładownia)
  const a = m.y - out * 1.5 * R.y, b = m.y + out * 1.12 * R.y;
  const plate = { x0: m.x - 1.2 * R.x, x1: m.x + 1.2 * R.x, y0: Math.min(a, b), y1: Math.max(a, b) };
  for (const z of avoid) {
    if (plate.x1 > z.x - z.w / 2 - 3 && plate.x0 < z.x + z.w / 2 + 3 && plate.y1 > z.y - z.h / 2 - 3 && plate.y0 < z.y + z.h / 2 + 3) return false;
  }
  return true;
}

function placeSide(M, id, avoid, rearOnly = false) {
  const world = SIDE_NOZZLE_RADIUS * getEngineVfxScaleForHullId(id);
  const R = { x: world / M.s.x, y: world / M.s.y };
  const out = [];
  const L = M.xMax - M.xMin;
  const mid = (M.xMax + M.xMin) / 2;
  for (const [mount, front] of (rearOnly ? [['lower', false]] : [['upper', true], ['lower', false]])) {
    for (const left of [true, false]) {
      const o = left ? -1 : 1;
      let found = null;
      // przód: od 40% długości w stronę środka; rufa: od 40% ku środkowi
      for (let f = 0.46; f >= 0.02 && !found; f -= 0.002) {
        const x = Math.round(mid + (front ? 1 : -1) * f * L);
        // krawędź: najdalszy od osi piksel kadłuba w kolumnie (oś bywa pusta — przejście między rzędami kontenerów)
        let y = o * Math.floor(M.H / 2 - 1);
        while (y !== 0 && !M.solid(x, y)) y -= o;
        if (y === 0) continue;
        for (const k of [0.6, 0.45, 0.8, 0.3, 1.0, 0.25, 1.15]) {
          const m = { x, y: Math.round(y - o * k * R.y) };
          if (m.y === 0) continue;
          if (sideOk(M, m, R, avoid)) { found = m; break; }
        }
      }
      if (!found) throw new Error(`${id}: brak miejsca na dyszę SIDE ${mount}_${left ? 'left' : 'right'}`);
      out.push({ id: `side_${front ? 'front' : 'rear'}_${left ? 'left' : 'right'}`, x: found.x, y: found.y, mount: `${mount}_${left ? 'left' : 'right'}` });
    }
  }
  return out;
}

// ---------------------------------------------------------------- mostek, rdzeń, zbiornik
function levelOf(M) {
  const area = M.n * M.s.x * M.s.y;
  return SHIP_CLASSES.find((c) => area <= c.areaMax).level;
}

function zoneAt(M, id, level, x, y) {
  const lv = BRIDGE_LEVELS[level - 1];
  const k = SHRUNK[id] || 1;
  return { x: Math.round(x), y: Math.round(y), w: r1(lv.w / M.s.x * k), h: r1(lv.h / M.s.y * k), level };
}

function zoneFree(M, z, markers, margin) {
  if (!M.solid(z.x, z.y)) return false;
  if (Math.abs(z.x) + z.w / 2 > M.W / 2 || Math.abs(z.y) + z.h / 2 > M.H / 2) return false;
  // strefa w większości na kadłubie (komórki mostka)
  let n = 0, s = 0;
  for (let ax = -0.4; ax <= 0.4; ax += 0.2) for (let ay = -0.4; ay <= 0.4; ay += 0.2) { n++; if (M.solid(z.x + ax * z.w, z.y + ay * z.h)) s++; }
  if (s / n < (z.minSolid ?? 0.8)) return false;
  for (const m of markers) if (rectDist(z, m.x, m.y) < margin) return false;
  // miejsce na parę lamp mostka po bokach strefy (scripts/lampy-pokladowe.mjs: tuż za krawędzią strefy, na jej długości)
  if (z.lampRoom) {
    const Lp = M.xMax - M.xMin;
    const off = z.h / 2 + 0.02 * Lp, off2 = off + 0.03 * Lp; // lampa i jej promień na blasze (nie na krawędzi)
    const both = (x, d) => M.solid(x, z.y - d) && M.solid(x, z.y + d);
    if (![0, -0.35, 0.35, -0.7, 0.7].some((u) => both(z.x + u * z.w / 2, off) && both(z.x + u * z.w / 2, off2))) return false;
  }
  return true;
}

function placeBridge(M, id, level, hint, markers, margin) {
  const L = M.xMax - M.xMin;
  const tries = [];
  if (hint) tries.push(hint);
  for (let f = 0.35; f >= -0.1; f -= 0.01) tries.push([M.xMin + L / 2 + f * L, 0]);
  for (const [x, y] of tries) {
    const z = zoneAt(M, id, level, x, y);
    if (zoneFree(M, z, markers, margin)) return z;
  }
  throw new Error(`${id}: brak miejsca na strefę mostka`);
}

// Najgłębsze miejsce w pasie x (siatka co ~cellPx / 3): odległość do pustki; od rufy — pierwsze, które ma `enough`.
function deepest(M, xFrom, xTo, ok, enough, maxR) {
  const step = Math.max(2, Math.round(maxR / 4));
  let best = null;
  const dir = xTo > xFrom ? 1 : -1;
  for (let x = Math.round(xFrom); dir > 0 ? x <= xTo : x >= xTo; x += dir * step) {
    for (let y = -Math.floor(M.H / 2); y < M.H / 2; y += step) {
      if (!M.solid(x, y) || !ok(x, y)) continue;
      const c = clearance(M, x, y, Math.ceil(maxR));
      if (c >= enough) return { x, y: Math.round(y), c };
      if (!best || c > best.c) best = { x, y: Math.round(y), c };
    }
  }
  return best;
}

function placeCore(M, level, zone) {
  const L = M.xMax - M.xMin;
  const hr = r1(HR[level] / M.s.x);
  const cellPx = CELL / M.s.x;
  // komora w rufowej połowie (maszynownia), od rufy — pierwsze miejsce z pełną komórką wokół, obudowa z dala od mostka
  const small = (M.n * M.s.x * M.s.y) < 2500;
  // mały kadłub (dron): komora w rufowej trzeciej części, żeby przed nią zmieścił się zbiornik
  const best = small
    ? deepest(M, M.xMin + 0.18 * L, M.xMin + 0.4 * L, (x, y) => rectDist(zone, x, y) > hr * 1.25, cellPx * 0.6, cellPx)
    : deepest(M, M.xMin + 0.08 * L, M.xMin + 0.5 * L, (x, y) => rectDist(zone, x, y) > hr * 1.25, cellPx * 1.1, cellPx * 1.6);
  if (!best) throw new Error('brak miejsca na komorę reaktora');
  // mały kadłub (dron) — komora mniejsza, żeby obok zmieścił się zbiornik
  const r = r1(Math.max((small ? 0.55 : 0.6) * cellPx, Math.min(small ? 0.6 * cellPx : cellPx, best.c * 0.85)));
  return { x: best.x, y: best.y, r, hr, tier: `R${level}` };
}

function placeFuel(M, core, zone) {
  const cellPx = CELL / M.s.x;
  const L = M.xMax - M.xMin;
  // poza komorą reaktora (środek dalej niż oba promienie), poza mostkiem, najgłębiej w rufowych 2/3 kadłuba
  // środek zbiornika dalej od środka komory niż suma promieni (zbiornik poza komorą — tests/fuelTank.test.mjs)
  const rMax = Math.max(0.35 * cellPx, Math.min(cellPx, core.r) * 0.7);
  // + 0,6 komórki: komórki zbiornika i komory rozłączne (tests/fuelTank.test.mjs)
  const small = (M.n * M.s.x * M.s.y) < 2500;
  const ok = (x, y) => Math.hypot(x - core.x, y - core.y) > (core.r + rMax) * 1.05 + (small ? 0.2 : 0.6) * cellPx && rectDist(zone, x, y) > 2;
  const best = deepest(M, M.xMin + 0.05 * L, M.xMin + 0.7 * L, ok, cellPx * 0.9, cellPx * 1.3)
    || deepest(M, M.xMin + 0.02 * L, M.xMin + 0.98 * L, ok, cellPx * 0.3, cellPx * 1.3);
  if (!best) throw new Error('brak miejsca na zbiornik');
  const d = Math.hypot(best.x - core.x, best.y - core.y);
  const r = r1(Math.max(0.35 * cellPx, Math.min(cellPx, best.c * 0.85, (d - core.r) / 1.05 - 1)));
  if (d <= core.r + r) throw new Error('zbiornik w komorze reaktora');
  return { x: best.x, y: best.y, r };
}

// gniazda okrętu: dawne miejsca ściśnięte w poprzek (szerokość nowego / dawnego kadłuba), przyciągnięte do kadłuba
function placeHardpoints(M, id, list) {
  const o = TRAFFIC_HULL_OUTLINES[id];
  let yMin = 0, yMax = 0;
  for (let y = 0; y > -M.H / 2; y--) if (M.solid(0, y)) yMin = y;
  for (let y = 0; y < M.H / 2; y++) if (M.solid(0, y)) yMax = y;
  const newB = (yMax - yMin) * M.s.y;
  const k = Math.min(1, newB / o[1]);
  const cyOld = o[3] / M.s.y;
  return list.map((hp) => {
    let x = hp.x, y = Math.round((hp.y - cyOld) * k);
    if (!M.solid(x, y) || clearance(M, x, y, 6) < 4) {
      let best = null;
      for (let r = 1; r < 400 && !best; r++) {
        for (let a = 0; a < 32; a++) {
          const px = Math.round(x + Math.cos(a / 32 * Math.PI * 2) * r), py = Math.round(y + Math.sin(a / 32 * Math.PI * 2) * r);
          if (M.solid(px, py) && clearance(M, px, py, 6) >= 4) { best = [px, py]; break; }
        }
      }
      if (best) [x, y] = best;
    }
    return { id: hp.id, x, y };
  });
}

// ---------------------------------------------------------------- ładownia (kontenery modelu)
function cargoOf(id, M) {
  const L = TRAFFIC_HULL_LAYOUTS[id];
  const t = TRAFFIC_HULL_MODELS[id];
  const m = MODELE.find((q) => q.zrodlo === t.file);
  const u = m.uklad || {};
  const su = Number(u.skala) > 0 ? Number(u.skala) : 1, dux = Number(u.dx) || 0, duy = Number(u.dy) || 0;
  const [s, dx, dy] = L.uklad;
  const glb = czytajGlb(fs.readFileSync(sciezkaZrodla(m)));
  const { obiekty } = trojkatySceny(glb);
  const pxNaJ = TRAFFIC_HULLS[id].png[0] / getHullRenderSize(id, ...TRAFFIC_HULLS[id].png).w;
  const boxes = [];
  for (const [name, o] of obiekty) {
    if (!/^detal__kontener-/.test(name)) continue;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < o.tri.length; i += 3) {
      // glTF: X = x, Y = z, Z = −y → kadłub (j. gry) → px sprite'a (y w dół)
      const gx = (o.tri[i] * su + dux) * s + dx, gy = (-o.tri[i + 2] * su + duy) * s + dy;
      const px = gx * pxNaJ, py = -gy * pxNaJ;
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
      if (o.tri[i + 1] > z1) z1 = o.tri[i + 1];
    }
    boxes.push({ x0, x1, y0, y1, z1 });
  }
  if (!boxes.length) return null;
  // stosy: kontenery o tym samym (x, y) — piętra
  const stacks = [];
  for (const b of boxes) {
    const st = stacks.find((q) => Math.abs(q.x0 - b.x0) < 3 && Math.abs(q.y0 - b.y0) < 3);
    if (st) st.tiers++; else stacks.push({ ...b, tiers: 1 });
  }
  const cluster = (vals) => { const out = []; for (const v of vals.sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] > 3) out.push(v); return out; };
  const W = M.W, H = M.H;
  // kolumny: miejsca kontenerów w przęsłach (raport eksportu `przesla` — po dwa stosy na przęsło: dziobowy i rufowy;
  // model nie wypełnia wszystkich miejsc), bez raportu — stosy obecne w modelu
  const raport = (() => { const q = path.join(path.dirname(sciezkaZrodla(m)), 'raport.json'); return fs.existsSync(q) ? JSON.parse(fs.readFileSync(q, 'utf8')) : null; })();
  const kontL = raport?.ladunek?.kontener?.dlugosc;
  const toPx = (x) => ((x * su + dux) * s + dx) * pxNaJ;
  const xs = raport?.przesla && kontL
    ? raport.przesla.flatMap((q) => [toPx(q.x[0]), toPx(q.x[1] - kontL)]).sort((p1, p2) => p1 - p2).map((v) => Math.round(v + W / 2))
    : cluster(stacks.map((q) => q.x0)).map((v) => Math.round(v + W / 2));
  const ys = cluster(stacks.map((q) => q.y0)).map((v) => Math.round(v + H / 2));
  const med = (a) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)];
  const w = Math.round(med(stacks.map((q) => q.x1 - q.x0)));
  const h = Math.round(med(stacks.map((q) => q.y1 - q.y0)));
  const bx0 = Math.min(...stacks.map((q) => q.x0)), bx1 = Math.max(...stacks.map((q) => q.x1));
  const by0 = Math.min(...stacks.map((q) => q.y0)), by1 = Math.max(...stacks.map((q) => q.y1));
  // obwiednia alfy (px od lewego górnego rogu)
  let hx0 = W, hx1 = 0, hy0 = H, hy1 = 0;
  const d = M.img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] >= ALPHA) { if (x < hx0) hx0 = x; if (x > hx1) hx1 = x; if (y < hy0) hy0 = y; if (y > hy1) hy1 = y; }
  return {
    bay: { x: Math.round((bx0 + bx1) / 2), y: Math.round((by0 + by1) / 2), w: Math.round(bx1 - bx0), h: Math.round(by1 - by0) },
    grid: { x: xs, w, y: ys, h }, tiers: Math.max(...stacks.map((q) => q.tiers)),
    hull: { x0: hx0, y0: hy0, x1: hx1 + 1, y1: hy1 + 1 }, beamPx: hy1 + 1 - hy0
  };
}

// ---------------------------------------------------------------- przebieg
export async function markersFor(id, oldEntry) {
  const M = maskOf(id);
  const L = TRAFFIC_HULL_LAYOUTS[id];
  const level = levelOf(M);
  const pxNaJ = 1 / M.s.x;
  const main = (TRAFFIC_HULLS[id].main || []).map(([x, y]) => ({ x, y }));
  const cargo = CARGO.has(id) ? cargoOf(id, M) : null;
  // luk przeładunku tak, jak go ustawia cargoBays.js: wymiary luku z tabeli, środek na pokładzie ładunkowym modelu
  // wymiary dawnego luku (CARGO_BAY_HULLS_BASE), szerszy niż 90% kadłuba — węższy i dłuższy o to samo pole (jak cargoBays.js)
  let bayRect = null;
  if (cargo && CARGO_BAY_HULLS_BASE[id]) {
    const old = CARGO_BAY_HULLS_BASE[id].bays[0];
    bayRect = { x: cargo.bay.x, y: cargo.bay.y, w: old.w, h: old.h };
  }
  if (bayRect) {
    // środek luku: najbliżej środka kontenerów, gdzie luk leży w ≥ 92% na kadłubie (tests/cargoBays.test.mjs — 90%)
    const frac = (z) => { let n = 0, k = 0; for (let ax = -0.48; ax <= 0.48; ax += 0.04) for (let ay = -0.48; ay <= 0.48; ay += 0.04) { n++; if (M.solid(z.x + ax * z.w, z.y + ay * z.h)) k++; } return k / n; };
    // jak tests/cargoBays.test.mjs: co 3 px, alfa > 200, ≥ 97% na kadłubie; luk się nie mieści — mniejszy (skala ≥ 0,7)
    // maska kadłuba (pełny rzut — fizyka): rzut bez kontenerów jest ażurowy (kontenery stoją w otwartej kratownicy przęseł)
    const E = M.img;
    const opaque = (z) => {
      let n = 0, k = 0;
      for (let y = Math.ceil(z.y - z.h / 2 + M.H / 2); y < z.y + z.h / 2 + M.H / 2; y += 3) {
        for (let x = Math.ceil(z.x - z.w / 2 + M.W / 2); x < z.x + z.w / 2 + M.W / 2; x += 3) {
          n++;
          if (x >= 0 && y >= 0 && x < M.W && y < M.H && E.data[(y * M.W + x) * 4 + 3] > 200) k++;
        }
      }
      return n ? k / n : 0;
    };
    let best = null;
    // dawny luk nie mieści się w całości (prom: kwadrat 19 × 19 j. na pokładzie 23 × 12 j.) — luk z obwiedni kontenerów
    const fits = (r) => { for (let dx = -120; dx <= 120; dx += 4) for (let dy = -40; dy <= 40; dy += 4) if (opaque({ ...r, x: r.x + dx, y: r.y + dy }) >= 0.975) return true; return false; };
    // wymiary dawne, gdy się mieszczą (te same liczby przeładunku E12); potem węższy i dłuższy o to samo pole; potem obwiednia
    if (!fits(bayRect)) {
      let alt = null;
      for (let h = bayRect.h - 4; h >= bayRect.h * 0.6 && !alt; h -= 4) {
        const r = { ...bayRect, h, w: Math.round(bayRect.w * bayRect.h / h) };
        if (fits(r)) alt = r;
      }
      bayRect = alt || { x: cargo.bay.x, y: cargo.bay.y, w: cargo.bay.w, h: cargo.bay.h };
    }
    for (let sc = 1; sc >= 0.69 && !best; sc -= 0.02) {
      let bf = -1, bb = null;
      for (let dx = -120; dx <= 120; dx += 4) for (let dy = -40; dy <= 40; dy += 4) {
        const z = { x: bayRect.x + dx, y: bayRect.y + dy, w: Math.round(bayRect.w * sc), h: Math.round(bayRect.h * sc) };
        const f = opaque(z);
        if (f >= 0.975 && f - (Math.abs(dx) + Math.abs(dy)) * 1e-5 > bf) { bf = f - (Math.abs(dx) + Math.abs(dy)) * 1e-5; bb = z; }
      }
      best = bb;
    }
    if (best) { bayRect = best; cargo.bay.x = best.x; cargo.bay.y = best.y; cargo.bayW = best.w; cargo.bayH = best.h; }
    else console.warn(`  ${id}: luk przeładunku nie mieści się na kadłubie`);
  }
  const hint = L.bridge ? [L.bridge[0] * pxNaJ, -L.bridge[1] * pxNaJ] : null;
  const hardpoints = ARMED.has(id) && oldEntry?.hardpoints ? placeHardpoints(M, id, oldEntry.hardpoints) : null;
  const margin = ARMED.has(id) ? bridgeZoneMargin(Math.min(M.s.x, M.s.y), getWeaponTierForHull(id)) : 14;
  // mostek przy dyszach MAIN i gniazdach; potem dysze SIDE poza mostkiem i ładownią; sprawdzenie mostka z SIDE
  // kolejne miejsca strefy (mostek modelu, potem wzdłuż osi od dziobu); pierwsze, przy którym mieszczą się dysze SIDE
  const len = M.xMax - M.xMin;
  const tries = hint ? [hint] : [];
  for (let f = 0.42; f >= -0.42; f -= 0.01) tries.push([M.xMin + len / 2 + f * len, 0]);
  let bridge = null, side = null, sideNote = null;
  // Próby: sponsony poza mostkiem i ładownią (4 dysze) → (kadłub, którego ładownia zajmuje całą szerokość między
  // gondolami silników — prom) poza samym mostkiem → (kadłub mniejszy niż 4 sponsony — dron) 2 dysze rufowe.
  // strefa mostka najpierw cała na kadłubie (≥ 96% — lampy mostka i komórki strefy), potem w ≥ 80%
  const passes = [];
  for (const mode of ['cargo', 'bridge', 'rear']) for (const [minSolid, lampRoom] of [[0.96, true], [0.8, true], [0.96, false], [0.8, false]]) passes.push([mode, minSolid, lampRoom]);
  for (const [mode, minSolid, lampRoom] of passes) {
    for (const [x, y] of tries) {
      const z = { ...zoneAt(M, id, level, x, y), minSolid, lampRoom };
      if (!zoneFree(M, z, [...main, ...(hardpoints || [])], margin)) continue;
      try { side = placeSide(M, id, mode === 'cargo' && bayRect ? [z, bayRect] : [z], mode === 'rear'); } catch (e) { continue; }
      if (!zoneFree(M, z, [...main, ...side, ...(hardpoints || [])], margin)) continue;
      delete z.minSolid;
      delete z.lampRoom;
      bridge = z;
      sideNote = mode === 'cargo' || (mode === 'bridge' && !cargo) ? null : mode;
      break;
    }
    if (bridge) break;
  }
  if (!bridge) throw new Error('brak miejsca na mostek i dysze SIDE');
  if (sideNote) console.warn(`  ${id}: dysze SIDE — tryb ${sideNote === 'bridge' ? 'sponsony na skraju ładowni' : 'dwie dysze rufowe'}`);
  const core = placeCore(M, level, bridge);
  const fuel = placeFuel(M, core, bridge);
  return { id, level, bridge, side, core, fuel, hardpoints, cargo, M };
}

function zrodlo(rows) {
  const body = rows.map((r) => {
    const parts = [
      `bridge: ${r.bridge ? `Object.freeze(${JSON.stringify({ x: r.bridge.x, y: r.bridge.y, w: r.bridge.w, h: r.bridge.h, level: r.level })})` : 'null'}`,
      `side: Object.freeze(${JSON.stringify(r.side.map((m) => [m.id, m.x, m.y, m.mount]))})`,
      `core: ${r.core ? `Object.freeze(${JSON.stringify(r.core)})` : 'null'}`,
      `fuel: ${r.fuel ? `Object.freeze(${JSON.stringify(r.fuel)})` : 'null'}`
    ];
    if (r.hardpoints) parts.push(`hardpoints: Object.freeze(${JSON.stringify(Object.fromEntries(r.hardpoints.map((h) => [h.id, [h.x, h.y]])))})`);
    if (r.cargo) parts.push(`cargo: Object.freeze(${JSON.stringify({ bay: r.cargo.bay, bayW: r.cargo.bayW, bayH: r.cargo.bayH, grid: r.cargo.grid, tiers: r.cargo.tiers, hull: r.cargo.hull, beamPx: r.cargo.beamPx })})`);
    return `  ${r.id}: Object.freeze({\n    ${parts.join(',\n    ')}\n  })`;
  }).join(',\n');
  return `// src/data/trafficHullMarkers.js
//
// PLIK GENEROWANY — node scripts/znaczniki-ruchu-3d.mjs (nie edytuj ręcznie).
// Znaczniki kadłubów ruchu v2 na maskach z rzutu modelu 3D (sprite = rzut modelu, src/data/trafficHullLayouts.js), px
// PNG od środka płótna, y w dół = prawa burta. Czytają: hardpointEditorDefaults.js (side, hardpoints), shipBridge.js
// (bridge), reactorCores.js (core), fuelTanks.js (fuel), cargoBays.js i cargoContainers.js (cargo).
export const TRAFFIC_HULL_MARKERS = Object.freeze({
${body}
});
`;
}

function zrzut(r) {
  const { img, W, H } = r.M;
  const d = Buffer.from(img.data);
  const put = (x, y, c) => { const xi = Math.round(W / 2 + x), yi = Math.round(H / 2 + y); if (xi < 0 || yi < 0 || xi >= W || yi >= H) return; const o = (yi * W + xi) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
  const box = (z, c) => { for (let x = -z.w / 2; x <= z.w / 2; x++) { put(z.x + x, z.y - z.h / 2, c); put(z.x + x, z.y + z.h / 2, c); } for (let y = -z.h / 2; y <= z.h / 2; y++) { put(z.x - z.w / 2, z.y + y, c); put(z.x + z.w / 2, z.y + y, c); } };
  const dot = (x, y, rr, c) => { for (let a = 0; a < 64; a++) put(x + Math.cos(a / 64 * 6.283) * rr, y + Math.sin(a / 64 * 6.283) * rr, c); };
  if (r.bridge) box(r.bridge, [0, 255, 255]);
  for (const m of r.side) dot(m.x, m.y, 6, [255, 0, 255]);
  if (r.core) dot(r.core.x, r.core.y, r.core.r, [255, 60, 60]);
  if (r.fuel) dot(r.fuel.x, r.fuel.y, r.fuel.r, [255, 200, 0]);
  for (const [x, y] of TRAFFIC_HULLS[r.id].main) dot(x, y, 8, [0, 255, 0]);
  if (r.hardpoints) for (const h of r.hardpoints) dot(h.x, h.y, 10, [255, 128, 0]);
  if (r.cargo) box(r.cargo.bay, [80, 160, 255]);
  return encodePng({ width: W, height: H, data: d });
}

const glowny = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (glowny) {
  const { SHIP_EDITOR_DEFAULTS } = await import('../src/data/hardpointEditorDefaults.js');
  const rows = [];
  const bledy = [];
  for (const id of Object.keys(TRAFFIC_HULL_LAYOUTS)) {
    try {
      const r = await markersFor(id, SHIP_EDITOR_DEFAULTS.ships[id]);
      // holownik serwisowy: własny wpis edytora, bez mostka, rdzeń z automatu — tylko dysze SIDE na nowej masce
      if (id === 'service_tug') { r.bridge = null; r.core = null; r.fuel = null; }
      rows.push(r);
      if (r.bridge) console.log(`${id.padEnd(22)} poziom ${r.level}  mostek (${r.bridge.x}, ${r.bridge.y})  rdzeń x ${r.core.x} r ${r.core.r}  zbiornik x ${r.fuel.x}${r.cargo ? `  ładownia ${r.cargo.grid.x.length} × ${r.cargo.grid.y.length}` : ''}`);
      if (process.argv.includes('--zrzuty')) {
        fs.mkdirSync(path.join(KORZEN, '.tmp', 'ruch-3d', 'znaczniki'), { recursive: true });
        fs.writeFileSync(path.join(KORZEN, '.tmp', 'ruch-3d', 'znaczniki', `${id}.png`), zrzut(r));
      }
    } catch (e) { bledy.push(`${id}: ${e.message}`); }
  }
  if (bledy.length) { console.error(bledy.join('\n')); process.exitCode = 1; }
  fs.writeFileSync(CEL, zrodlo(rows));
  console.log(`zapisane: ${path.relative(KORZEN, CEL)} (${rows.length} kadłubów)`);
}
