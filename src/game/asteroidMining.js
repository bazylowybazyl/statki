// src/game/asteroidMining.js
//
// FIZYKA WYDOBYCIA SKAŁ: kopanie laserem drona, cięcie piłą, wysadzanie
// ładunkiem, rozpad na odłamy i ich zbieranie. Bez three i DOM-u — gra i demo
// (dema/asteroidy-webgpu) wołają ten sam moduł; render czyta z ciał siatki
// komórek (zapełnienie, ruda) i ich położenie.
//
// Model (prośba użytkownika 2026-09-27: „ciąć, wykopywać, dostać się do rdzenia,
// wysadzić rdzeń i łapać odłamki; skały inne niż stal — kruche jak lód albo
// mocne jak tytan; jedne potrzebują mniejszego ładunku, inne większego”):
//
//  • Skała do wydobycia to SIATKA KOMÓREK w jej własnym układzie (układ obiektu
//    skały z banku kształtów × promień, z rozciągnięciem — ten sam, w którym
//    materiał skał liczy vRockObjP). Komórka ma zapełnienie (0 … 1, gładki brzeg:
//    powierzchnia = poziom 0,5), udział rudy (skład warstw: skorupa → płaszcz →
//    rdzeń + żyły) i trzy wiązania do sąsiadów +x, +y, +z (bit = zerwane).
//  • Kopanie zdejmuje OBJĘTOŚĆ (j.³/s ∝ moc / twardość) z komórek w zasięgu
//    wiązki; zdjęta masa × udział rudy = urobek (tony rudy, reszta to skała
//    płonna). Z wierzchu mało rudy, w rdzeniu prawie czysta.
//  • Ładunek: strefa zmiażdżenia (pył, przepada) i strefa spękań o zasięgu
//    zależnym od energii, odporności i kruchości (asteroidMaterials.chargeReach).
//    Strefa, która nie sięga powierzchni = ładunek za słaby: w środku zostaje
//    pustka, skała słabnie (następny ładunek sięga dalej). Przebicie: strefa
//    dzieli się na bryły Voronoi (drobne przy ładunku i w kruchym materiale,
//    duże dalej i w twardym), wiązania między bryłami pękają, na brzegu strefy
//    tylko z szansą = kruchość (tytan zostaje z pękniętym kraterem, lód odpada).
//    Składowe spójne → nowe ciała (odłamy), małe → okruchy, najmniejsze → pył.
//    Odłamy lecą od ładunku (zasłonięte przez resztę skały — w stronę wylotu).
//  • Ruch: ciało sztywne 6DoF (środek masy, kwaternion układu skały, prędkości),
//    lekkie tłumienie; skały leżą pod płaszczyzną gry (wierzch ≤ layerTop).
//    Zderzenia odłamów: punkty powierzchni jednego ciała w polu zapełnienia
//    drugiego (po czasie `graceTime` od rozpadu).
//  • Zbieranie: wiązka ściągająca ciągnie odłamy i okruchy lżejsze niż jej
//    udźwig; złapane oddają rudę (tony surowca gry) i skałę płonną.
//  • RDZEŃ (2026-09-28): lita bryła innego materiału (asteroidMaterials:
//    CORE_MATERIAL) w polu `coreFill` siatki — udział rdzenia w komórce, 100%
//    rudy. Laser tnie go wolniej niż skałę (metal) albo szybciej (lód). Ładunek,
//    którego strefa spękań sięga rdzenia, odrywa go od skały: metal wylatuje
//    w 1–4 bryłach, kryształ i lód sypią się na odłamki; odłamy i okruchy
//    z rdzenia mają `core` (okruch) / coreMass (ciało) — render rysuje je jako
//    kawałki rdzenia, nie jak skały.
//  • PIORUN KULISTY (rdzeń skały energetycznej, cfg.ballLightning): odsłonięty
//    laserem, piłą albo ładunkiem ucieka z geody jako `balls[i]` z bezpiecznikiem
//    (wiercenie — długi, wybuch — krótki), błądzi z uskokami i wybucha (zdarzenie
//    'ball' / 'discharge', rozsadza najbliższą skałę). Łapie go tylko wiązka
//    z pułapką magnetyczną (pullBalls(…, trap = true)); zwykła wiązka go detonuje.
//  • RUMOWISKO (2026-10-12, asteroidMaterials: RUBBLE_CONFIG): duża skała słabego
//    materiału to GŁAZY w REGOLICIE — `boulder` (id głazu komórki, 0 = regolit),
//    słabe wiązania (bity 3–5 `bonds`: między głazami i w regolicie — trzymają
//    kupę razem, ale ładunek i wiązka je zrywają), porowatość (lżejsze ciało).
//    Ruda w kilku GŁAZACH RDZENIOWYCH (komórki rdzenia, lita ruda) i głazach
//    płaszcza, nie w jednym rdzeniu. Laser: regolit schodzi szybko. Ładunek:
//    strefa ROZRZUTU — głazy odpadają całe (pękają tylko tuż przy ładunku),
//    regolit wylatuje pyłem i żwirem, odłamy lecą wolno. Wiązka ściągająca
//    wyrywa odsłonięte głazy z kupy (`_pluck`). Monolit — bez zmian.
//
// UKŁAD: przestrzeń skał = układ sceny BEZ przesunięcia początku: X = x świata
// gry, Y = −y, Z = z (w górę, do kamery). Kwaterniony skał pola (qx..qw, oś
// obrotu, faza) działają w tym układzie tak jak w shaderze skał.
//
// API: `new AsteroidMining({ radiusAt })`, `activate(rock, { z, time })`,
// `raycast`, `laser`, `slice`, `detonate`, `tractor`, `pullBalls`, `step(dt)`,
// `probe`, `summary`; `bodies` / `pebbles` / `balls` do renderu (body.version
// rośnie przy zmianie siatki). Stałe i materiały: asteroidMaterials.js. Testy:
// tests/asteroidMining.test.mjs.

import { hash32, mulberry32 } from './asteroidBeltField.js';
import { ROCK_TYPES, ROCK_TYPE_INDEX, FAMILY, SHAPE_VARIANTS } from './asteroidRockKinds.js';
import {
  MINING_CONFIG, rockMaterial, coreMaterial, oreResourceOf, HIDDEN_CORE_TYPES, chargeForDepth, ballEnergyForVolume,
  RUBBLE_CONFIG, rubbleChance
} from './asteroidMaterials.js';

// ---------------------------------------------------------------------------
// Matematyka (kwaterniony [x, y, z, w])

export function quatMul(a, b, out = [0, 0, 0, 1]) {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3];
  const bx = b[0], by = b[1], bz = b[2], bw = b[3];
  out[0] = aw * bx + ax * bw + ay * bz - az * by;
  out[1] = aw * by - ax * bz + ay * bw + az * bx;
  out[2] = aw * bz + ax * by - ay * bx + az * bw;
  out[3] = aw * bw - ax * bx - ay * by - az * bz;
  return out;
}

/** v' = q v q* */
export function quatRotate(q, x, y, z, out) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  out[0] = x + qw * tx + (qy * tz - qz * ty);
  out[1] = y + qw * ty + (qz * tx - qx * tz);
  out[2] = z + qw * tz + (qx * ty - qy * tx);
  return out;
}

/** v' = q* v q */
export function quatRotateInv(q, x, y, z, out) {
  const qx = -q[0], qy = -q[1], qz = -q[2], qw = q[3];
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  out[0] = x + qw * tx + (qy * tz - qz * ty);
  out[1] = y + qw * ty + (qz * tx - qx * tz);
  out[2] = z + qw * tz + (qx * ty - qy * tx);
  return out;
}

// Math.hypot alokuje w V8 (~30–40 B na wywołanie) — w krokach symulacji sqrt.
function quatNormalize(q) {
  const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1;
  q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l;
  return q;
}

/** q += ½ (ω, 0) q dt — ω w układzie świata. */
function quatIntegrate(q, wx, wy, wz, dt) {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const h = 0.5 * dt;
  q[0] = qx + h * (wx * qw + wy * qz - wz * qy);
  q[1] = qy + h * (wy * qw + wz * qx - wx * qz);
  q[2] = qz + h * (wz * qw + wx * qy - wy * qx);
  q[3] = qw - h * (wx * qx + wy * qy + wz * qz);
  return quatNormalize(q);
}

function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function hash01(a, b = 0, c = 0, d = 0) {
  return hash32(a, b, c, d) / 4294967296;
}

// Szum wartości 3D (żyły rudy) — okresowy nie musi być, liczony raz przy budowie.
function vnoise3(x, y, z, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const h = (dx, dy, dz) => hash32(seed, ix + dx + 4096, iy + dy + 4096, iz + dz + 4096) / 4294967296;
  const a = h(0, 0, 0) + (h(1, 0, 0) - h(0, 0, 0)) * ux;
  const b = h(0, 1, 0) + (h(1, 1, 0) - h(0, 1, 0)) * ux;
  const c = h(0, 0, 1) + (h(1, 0, 1) - h(0, 0, 1)) * ux;
  const d = h(0, 1, 1) + (h(1, 1, 1) - h(0, 1, 1)) * ux;
  const e = a + (b - a) * uy;
  const f = c + (d - c) * uy;
  return e + (f - e) * uz;
}

// Kierunki próbkowania (Fibonacci) do obrysu skały i głębokości pod powierzchnią.
function fibonacciDirs(n) {
  const out = new Float64Array(n * 3);
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    const a = i * ga;
    out[i * 3] = Math.cos(a) * r;
    out[i * 3 + 1] = Math.sin(a) * r;
    out[i * 3 + 2] = z;
  }
  return out;
}
const DIRS_EXTENT = fibonacciDirs(1200);
const DIRS_DEPTH = fibonacciDirs(48);

// ---------------------------------------------------------------------------
// Urobek

/** Pusty licznik urobku: { ore: { [surowiec]: t }, waste: t, lost: t }. */
export function createYield() {
  return { ore: Object.create(null), waste: 0, lost: 0 };
}

function addYield(out, res, oreT, wasteT, lostT = 0) {
  if (!out) return;
  if (oreT > 0 && res) out.ore[res] = (out.ore[res] || 0) + oreT;
  else if (oreT > 0) wasteT += oreT;
  out.waste += wasteT;
  out.lost += lostT;
}

/** Suma rudy w urobku (wszystkie surowce) [t]. */
export function yieldOreTotal(y) {
  let s = 0;
  for (const k in y.ore) s += y.ore[k];
  return s;
}

// ---------------------------------------------------------------------------
// Ciało skały

let _bodyIds = 1000000;

export class RockBody {
  constructor(o) {
    this.id = o.id ?? _bodyIds++;
    this.sourceId = o.sourceId ?? 0;
    this.generation = o.generation ?? 0;
    this.parentId = o.parentId ?? 0;
    // Kotwica OBRAZU (tylko obraz, nie fizyka): z środka skały pola w chwili przejęcia (activate); odłamy dziedziczą po
    // rodzicu. Przy pochylonej kamerze obraz ciała jest przesunięty jak skała pasa o tym z (src/render/miningTilt.js) —
    // skała nie skacze przy przejęciu, a odłamy nie rozjeżdżają się w chwili cięcia. NaN — bez kotwicy (środek ciała).
    this.viewZ = Number.isFinite(o.viewZ) ? o.viewZ : NaN;
    // Wygląd (materiał skał): typ, kształt z banku, ziarno, rozciągnięcie, promień.
    this.type = o.type;
    this.typeId = ROCK_TYPES[o.type] || 'rock';
    this.material = o.material || rockMaterial(o.type);
    this.oreTypeId = o.oreTypeId ?? null;
    this.oreRes = oreResourceOf(this.oreTypeId);
    this.shape = o.shape ?? 0;
    this.seed = o.seed ?? 0;
    this.r = o.r;
    this.sx = o.sx ?? 1; this.sy = o.sy ?? 1; this.sz = o.sz ?? 1;
    this.sunT = o.sunT ?? 1;
    // Siatka (układ skały).
    this.cs = o.cs;
    this.nx = o.nx; this.ny = o.ny; this.nz = o.nz;
    this.gx = o.gx; this.gy = o.gy; this.gz = o.gz;
    const n = this.nx * this.ny * this.nz;
    this.fill = o.fill || new Float32Array(n);
    this.ore = o.ore || new Uint8Array(n);
    this.bonds = o.bonds || new Uint8Array(n);
    // Zapełnienie z chwili przejęcia skały (×255): render odróżnia wyciętą ścianę
    // (orig > fill) od pierwotnej powierzchni skały.
    this.orig = o.orig || new Uint8Array(n);
    // Rdzeń: udział materiału rdzenia w komórce (×255; powierzchnia rdzenia = 128) —
    // reszta komórki to skała. Materiał rdzenia (twardość, pękanie, rodzaj) i jego
    // opis w układzie skały (środek, promień, ruda) — do skanera i rozpadu.
    this.coreFill = o.coreFill || new Uint8Array(n);
    this.coreMaterial = o.coreMaterial || null;
    this.core = o.core || null;
    // Piorun kulisty uciekł z geody (rdzeń plazmy już pusty).
    this.coreReleased = !!o.coreReleased;
    // Ciało sztywne (przestrzeń skał): środek masy, prędkość, układ skały, obrót.
    this.p = [0, 0, 0];
    this.v = [0, 0, 0];
    this.q = o.q ? o.q.slice() : [0, 0, 0, 1];
    this.w = o.w ? o.w.slice() : [0, 0, 0];
    this.com = [0, 0, 0];
    this.mass = 0;
    this.oreMass = 0;
    this.coreMass = 0;
    this.inertia = new Float64Array(9);
    this.boundR = 0;
    this.solidCells = 0;
    // Rumowisko: id głazu komórki (0 = regolit; pamięć budowy — jak orig, kopanie jej
    // nie zmienia), opis głazów (wspólny dla odłamów: układ skały ten sam) i porowatość
    // makro (gęstość ciała × (1 − porowatość)). Monolit: null / 0.
    this.boulder = o.boulder || null;
    this.rubble = o.rubble || null;
    this.porosity = o.porosity ?? 0;
    this.cellMass = this.cs * this.cs * this.cs * this.material.density * (o.tonnesPerVolume ?? MINING_CONFIG.tonnesPerVolume) * (1 - this.porosity);
    // Stan.
    this.version = 1;
    this.massDirty = true;
    this.splitDirty = false;
    this.removedSinceCheck = 0;
    this.damage = o.damage ?? 0;
    this.age = 0;
    this.grace = 0;
    this.surfacePts = null;
    this.alive = true;
    this.anchored = !!o.anchored;
    // Uśpienie (MINING_CONFIG.sleep*): czas w spoczynku i stan.
    this.sleep = 0;
    this.asleep = false;
    this._lastSplitAt = -1e9;
    this._massAt = -1e9;
    // Ostatni punkt kopania (układ skały) i czas systemu — żar świeżego cięcia.
    this.hot = [0, 0, 0, -1e9];
    // Licznik urobku ostatniego kopania (drobinki odłupane laserem trafiają tam).
    this.digOut = null;
    this.dirtyBox = null;
    this._dirtyArr = null;
    this.userData = null;
  }

  index(i, j, k) { return i + this.nx * (j + this.ny * k); }

  /** Zapełnienie (trójliniowo) w punkcie układu skały; poza siatką 0. */
  // Zwarta forma (bajtkod < 460 B — V8 wkleja ją w raycast i gradient; większa zwracała
  // liczbę przez stertę przy każdej próbce marszu promienia lasera).
  sample(lx, ly, lz) {
    const cs = this.cs;
    const fx = (lx - this.gx) / cs, fy = (ly - this.gy) / cs, fz = (lz - this.gz) / cs;
    const i0 = Math.floor(fx), j0 = Math.floor(fy), k0 = Math.floor(fz);
    const nx = this.nx, ny = this.ny;
    if (i0 < 0 || j0 < 0 || k0 < 0 || i0 >= nx - 1 || j0 >= ny - 1 || k0 >= this.nz - 1) return 0;
    const tx = fx - i0, ty = fy - j0;
    const f = this.fill, sz = nx * ny;
    const b = i0 + nx * j0 + sz * k0, c = b + nx;
    const c0 = f[b] + (f[b + 1] - f[b]) * tx;
    const c1 = c0 + (f[c] + (f[c + 1] - f[c]) * tx - c0) * ty;
    const d0 = f[b + sz] + (f[b + sz + 1] - f[b + sz]) * tx;
    const d1 = d0 + (f[c + sz] + (f[c + sz + 1] - f[c + sz]) * tx - d0) * ty;
    return c1 + (d1 - c1) * (fz - k0);
  }

  /** Udział rudy (0 … 1) najbliższej komórki. */
  sampleOre(lx, ly, lz) {
    const i = Math.round((lx - this.gx) / this.cs);
    const j = Math.round((ly - this.gy) / this.cs);
    const k = Math.round((lz - this.gz) / this.cs);
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return 0;
    return this.ore[this.index(i, j, k)] / 255;
  }

  /** Udział rdzenia (0 … 1) najbliższej komórki. */
  sampleCore(lx, ly, lz) {
    const i = Math.round((lx - this.gx) / this.cs);
    const j = Math.round((ly - this.gy) / this.cs);
    const k = Math.round((lz - this.gz) / this.cs);
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return 0;
    return this.coreFill[this.index(i, j, k)] / 255;
  }

  /** Gradient zapełnienia (układ skały) — normalna powierzchni to −grad. */
  gradient(lx, ly, lz, out) {
    const h = this.cs * 0.5;
    out[0] = this.sample(lx + h, ly, lz) - this.sample(lx - h, ly, lz);
    out[1] = this.sample(lx, ly + h, lz) - this.sample(lx, ly - h, lz);
    out[2] = this.sample(lx, ly, lz + h) - this.sample(lx, ly, lz - h);
    return out;
  }

  /** Początek układu skały w przestrzeni (środek pierwotnej skały). */
  origin(out) {
    quatRotate(this.q, this.com[0], this.com[1], this.com[2], out);
    out[0] = this.p[0] - out[0];
    out[1] = this.p[1] - out[1];
    out[2] = this.p[2] - out[2];
    return out;
  }

  worldToLocal(x, y, z, out) {
    const o = this.origin(_t0);
    return quatRotateInv(this.q, x - o[0], y - o[1], z - o[2], out);
  }

  localToWorld(x, y, z, out) {
    const o = this.origin(_t0);
    quatRotate(this.q, x, y, z, out);
    out[0] += o[0]; out[1] += o[1]; out[2] += o[2];
    return out;
  }

  /** Masa, środek masy (układ skały — sam układ zostaje w miejscu), bezwładność, obrys. */
  recomputeMass() {
    // Jeden przegląd siatki: masa, ruda, momenty (względem środka siatki) i pudełko
    // pełnych komórek; najdalsza pełna komórka od środka masy — drugi przegląd tylko
    // w tym pudełku (gra woła to po kopaniu co massRecomputeInterval).
    const { nx, ny, nz, cs, fill, ore, coreFill } = this;
    let m = 0, mo = 0, mc = 0, sx = 0, sy = 0, sz = 0, solid = 0;
    let sxx = 0, syy = 0, szz = 0, sxy = 0, sxz = 0, syz = 0;
    let bi0 = nx, bj0 = ny, bk0 = nz, bi1 = -1, bj1 = -1, bk1 = -1;
    for (let k = 0, idx = 0; k < nz; k++) {
      const z = this.gz + k * cs;
      for (let j = 0; j < ny; j++) {
        const y = this.gy + j * cs;
        for (let i = 0; i < nx; i++, idx++) {
          const f = fill[idx];
          if (f <= 0) continue;
          const x = this.gx + i * cs;
          const fx = f * x, fy = f * y, fz = f * z;
          m += f; sx += fx; sy += fy; sz += fz;
          sxx += fx * x; syy += fy * y; szz += fz * z; sxy += fx * y; sxz += fx * z; syz += fy * z;
          mo += f * ore[idx];
          mc += f * coreFill[idx];
          if (f >= 0.5) {
            solid++;
            if (i < bi0) bi0 = i; if (i > bi1) bi1 = i;
            if (j < bj0) bj0 = j; if (j > bj1) bj1 = j;
            if (k < bk0) bk0 = k; if (k > bk1) bk1 = k;
          }
        }
      }
    }
    const old = _t1;
    this.origin(old);
    this.solidCells = solid;
    if (m <= 1e-9) {
      this.mass = 0; this.oreMass = 0; this.coreMass = 0; this.boundR = 0;
      this.massDirty = false;
      return;
    }
    const cx = sx / m, cy = sy / m, cz = sz / m;
    // Momenty względem środka masy (twierdzenie Steinera); + sześcian komórki.
    const cube = cs * cs / 6;
    const cxx = sxx - m * cx * cx, cyy = syy - m * cy * cy, czz = szz - m * cz * cz;
    const ixx = cyy + czz + m * cube, iyy = cxx + czz + m * cube, izz = cxx + cyy + m * cube;
    const ixy = -(sxy - m * cx * cy), ixz = -(sxz - m * cx * cz), iyz = -(syz - m * cy * cz);
    let r2 = 0;
    for (let k = bk0; k <= bk1; k++) {
      const z = this.gz + k * cs - cz;
      for (let j = bj0; j <= bj1; j++) {
        const y = this.gy + j * cs - cy;
        const row = nx * (j + ny * k);
        for (let i = bi0; i <= bi1; i++) {
          if (fill[row + i] < 0.5) continue;
          const x = this.gx + i * cs - cx;
          const d = x * x + y * y + z * z;
          if (d > r2) r2 = d;
        }
      }
    }
    const cm = this.cellMass;
    const I = this.inertia;
    I[0] = ixx * cm; I[1] = ixy * cm; I[2] = ixz * cm;
    I[3] = ixy * cm; I[4] = iyy * cm; I[5] = iyz * cm;
    I[6] = ixz * cm; I[7] = iyz * cm; I[8] = izz * cm;
    this.mass = m * cm;
    this.oreMass = (mo / 255) * cm;
    this.coreMass = (mc / 255) * cm;
    this.com[0] = cx; this.com[1] = cy; this.com[2] = cz;
    this.boundR = Math.sqrt(r2) + cs * 0.9;
    // Układ skały w miejscu: nowy środek masy = początek + R · com; prędkość punktu
    // ciała sztywnego w nowym środku.
    const rc = quatRotate(this.q, cx, cy, cz, _t2);
    const np0 = old[0] + rc[0], np1 = old[1] + rc[1], np2 = old[2] + rc[2];
    const dx = np0 - this.p[0], dy = np1 - this.p[1], dz = np2 - this.p[2];
    this.v[0] += this.w[1] * dz - this.w[2] * dy;
    this.v[1] += this.w[2] * dx - this.w[0] * dz;
    this.v[2] += this.w[0] * dy - this.w[1] * dx;
    this.p[0] = np0; this.p[1] = np1; this.p[2] = np2;
    this.massDirty = false;
    this.surfacePts = null;
  }

  /** Punkty powierzchni (układ skały) do zderzeń: pełne komórki z pustym sąsiadem, przerzedzone. */
  surfacePoints(max = 96) {
    if (this.surfacePts) return this.surfacePts;
    const { nx, ny, nz, fill } = this;
    const list = [];
    for (let k = 1; k < nz - 1; k++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const idx = i + nx * (j + ny * k);
          if (fill[idx] < 0.5) continue;
          if (fill[idx - 1] >= 0.5 && fill[idx + 1] >= 0.5 && fill[idx - nx] >= 0.5 && fill[idx + nx] >= 0.5
            && fill[idx - nx * ny] >= 0.5 && fill[idx + nx * ny] >= 0.5) continue;
          list.push(idx);
        }
      }
    }
    const step = Math.max(1, Math.ceil(list.length / max));
    const pts = [];
    for (let s = 0; s < list.length; s += step) {
      const idx = list[s];
      const i = idx % nx, j = Math.floor(idx / nx) % ny, k = Math.floor(idx / (nx * ny));
      pts.push(this.gx + i * this.cs, this.gy + j * this.cs, this.gz + k * this.cs);
    }
    this.surfacePts = new Float64Array(pts);
    return this.surfacePts;
  }

  _touch(i0, j0, k0, i1, j1, k1) {
    this.version++;
    this.massDirty = true;
    // Punkty powierzchni (zderzenia) odświeża recomputeMass — przegląd całej siatki
    // przy każdym kopnięciu lasera kosztował ~0,3 ms na krok przy styku dwóch ciał.
    // Zmiana siatki (kopanie, cięcie, wybuch) budzi ciało.
    this.asleep = false;
    this.sleep = 0;
    const b = this.dirtyBox;
    if (!b) {
      // Render zeruje dirtyBox po wysłaniu zmian — tablica wraca (bez nowej na kopnięcie).
      const a = this._dirtyArr || (this._dirtyArr = [0, 0, 0, 0, 0, 0]);
      a[0] = i0; a[1] = j0; a[2] = k0; a[3] = i1; a[4] = j1; a[5] = k1;
      this.dirtyBox = a;
    } else {
      if (i0 < b[0]) b[0] = i0; if (j0 < b[1]) b[1] = j0; if (k0 < b[2]) b[2] = k0;
      if (i1 > b[3]) b[3] = i1; if (j1 > b[4]) b[4] = j1; if (k1 > b[5]) b[5] = k1;
    }
  }
}

const _t0 = [0, 0, 0];
const _t1 = [0, 0, 0];
const _t2 = [0, 0, 0];
const _t3 = [0, 0, 0];
const _t4 = [0, 0, 0];
// Scratch kroku (zderzenia, trafienia) — gra woła step / raycast / tractor co krok fizyki.
const _n0 = [0, 0, 0];
const _g0 = [0, 0, 0];
const _one = [null];
const NO_EVENTS = Object.freeze([]);

// ---------------------------------------------------------------------------
// System wydobycia

export class AsteroidMining {
  /**
   * @param {object} o
   * @param {(shape:number, x:number, y:number, z:number) => number} o.radiusAt promień kształtu banku w kierunku (jednostkowym, układ obiektu)
   * @param {object} [o.config] nadpisania MINING_CONFIG
   * @param {number} [o.seed]
   */
  constructor({ radiusAt, config = null, seed = 1 } = {}) {
    this.radiusAt = radiusAt || (() => 1);
    this.cfg = { ...MINING_CONFIG, ...(config || {}) };
    // Rumowiska: config.rubble = false wyłącza (każda skała to monolit), obiekt nadpisuje RUBBLE_CONFIG.
    const rub = config ? config.rubble : undefined;
    this.rubbleCfg = rub === false ? { ...RUBBLE_CONFIG, enabled: false } : { ...RUBBLE_CONFIG, ...(rub || {}) };
    this._pluckClock = 0;
    this._plucked = false;
    this.seed = seed >>> 0;
    this.bodies = [];
    this.pebbles = [];
    // Pioruny kuliste na wolności (rdzenie skał energetycznych, cfg.ballLightning).
    this.balls = [];
    this.events = [];
    // Druga tablica zdarzeń (drainEvents zamienia je miejscami — bez tablicy na krok).
    this._drained = [];
    // Złapane przez wiązkę w ostatnim wywołaniu tractor() / pullBalls() (tablice wielokrotnego użytku).
    this._got = [];
    this._gotBalls = [];
    this._coreCells = [];
    this.time = 0;
    this._eventSeq = 1;
    // Id ciał i okruchów z licznika systemu (losowania zależą od id — determinizm).
    this._nextId = 1;
    this._scratchLabels = null;
    this._scratchRegion = null;
    this._queue = null;
    this.stats = {
      blasts: 0, splits: 0, collected: 0, bodies: 0, pebbles: 0, lastLabelMs: 0, lastBlastMs: 0, lastBuildMs: 0,
      balls: 0, ballsReleased: 0, ballsDischarged: 0, ballsCaptured: 0, rubble: 0, plucks: 0
    };
  }

  // -------------------------------------------------------------------------
  // Przejęcie skały pola

  /**
   * Buduje ciało z rekordu skały pola (AsteroidBeltField: x, y, r, shape, type,
   * seed, sx..sz, qx..qw, ax..az, spin, phase, id). z = z sceny środka skały
   * (warstwa gry: zOf), time = czas obrotu skały (ta sama faza co w shaderze).
   */
  activate(rock, { z = 0, time = 0, sunT = 1, anchored = false, rubble: forceRubble = undefined } = {}) {
    const t0 = nowMs();
    const cfg = this.cfg;
    const mat = rockMaterial(rock.type);
    const comp = mat.composition;
    const rng = mulberry32(hash32(this.seed, rock.id >>> 0, Math.floor(rock.id / 4294967296) >>> 0, 0x5A1));
    const r = rock.r;
    const s = [rock.sx ?? 1, rock.sy ?? 1, rock.sz ?? 1];
    const shape = rock.shape ?? 0;
    const radiusAt = this.radiusAt;
    // Obrys w układzie skały; najbliższa powierzchnia od środka (miejsce na rdzeń).
    const ext = [0, 0, 0];
    let minSurf = Infinity;
    for (let d = 0; d < DIRS_EXTENT.length; d += 3) {
      const dx = DIRS_EXTENT[d], dy = DIRS_EXTENT[d + 1], dz = DIRS_EXTENT[d + 2];
      const R = radiusAt(shape, dx, dy, dz) * r;
      const ax = Math.abs(dx * R * s[0]), ay = Math.abs(dy * R * s[1]), az = Math.abs(dz * R * s[2]);
      if (ax > ext[0]) ext[0] = ax; if (ay > ext[1]) ext[1] = ay; if (az > ext[2]) ext[2] = az;
      const surf = Math.sqrt(ax * ax + ay * ay + az * az);
      if (surf < minSurf) minSurf = surf;
    }
    const longest = 2 * Math.max(ext[0], ext[1], ext[2]);
    let cs = Math.max(cfg.minCellSize, longest / cfg.cellsAcross);
    for (let a = 0; a < 3; a++) cs = Math.max(cs, (2 * ext[a]) / (cfg.maxCellsPerAxis - 4));
    const dims = ext.map((e) => Math.min(cfg.maxCellsPerAxis, Math.ceil((2 * e) / cs) + 4));
    const [nx, ny, nz] = dims;
    const gx = -((nx - 1) / 2) * cs, gy = -((ny - 1) / 2) * cs, gz = -((nz - 1) / 2) * cs;
    const n = nx * ny * nz;
    const fill = new Float32Array(n);
    const ore = new Uint8Array(n);
    const orig = new Uint8Array(n);
    const coreFill = new Uint8Array(n);
    // Skład: skorupa ~10% rudy (skała pospolita z domieszką i żyłami), płaszcz
    // wzbogacony wokół rdzenia (do ~1,9 jego promienia), rdzeń = lita bryła czystej rudy.
    let oreTypeId = comp.coreType || (mat.id === 'rock' ? null : mat.id);
    let crust = comp.crust, mantle = comp.mantle, coreOre = comp.core, veins = comp.veins;
    let hasCore = mat.id !== 'rock';
    if (mat.id === 'rock' && comp.hiddenCore && rng() < comp.hiddenCore) {
      oreTypeId = HIDDEN_CORE_TYPES[Math.floor(rng() * HIDDEN_CORE_TYPES.length)];
      crust = 0; mantle = 0.08; coreOre = 1; veins = 0.08;
      hasCore = true;
    }
    // Skała energetyczna: w geodzie piorun kulisty (plazma, nie ruda) — gdy system go ma.
    const plasma = hasCore && !!comp.plasma && !!cfg.ballLightning;
    const meanR = r * Math.cbrt(s[0] * s[1] * s[2]);
    const cDir = [rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1];
    const cl = Math.hypot(cDir[0], cDir[1], cDir[2]) || 1;
    let cOff = rng() * 0.18 * meanR;
    // Rdzeń mniejszy albo większy (przedział typu), z garbami; cały w skale — skorupa
    // nad nim ≥ coreShell promienia (i ≥ 2,5 komórki), inaczej rdzeń maleje.
    let coreR = meanR * (comp.coreRadius[0] + rng() * (comp.coreRadius[1] - comp.coreRadius[0]));
    const lump = comp.coreLump ?? 0.2;
    const room = minSurf - Math.max(2.5 * cs, cfg.coreShell * meanR);
    if (cOff + coreR * (1 + lump) > room) {
      cOff = Math.min(cOff, Math.max(0, room * 0.25));
      coreR = Math.max(1.2 * cs, (room - cOff) / (1 + lump));
    }
    const core = hasCore ? {
      x: (cDir[0] / cl) * cOff, y: (cDir[1] / cl) * cOff, z: (cDir[2] / cl) * cOff,
      r: coreR,
      rMax: coreR * (1 + lump),
      mantle: coreR * 1.9,
      oreTypeId,
      kind: 'rock'
    } : null;
    const coreMat = hasCore ? coreMaterial(plasma ? 'plasma' : oreTypeId, mat.density) : null;
    if (core) core.kind = coreMat.kind;
    const coreOreK = plasma ? 0 : coreOre;
    const cx0 = core ? core.x : 0, cy0 = core ? core.y : 0, cz0 = core ? core.z : 0;
    const coreReach = core ? core.rMax + cs : -1;
    const mantleR = core ? core.mantle : 1;
    const coreSeed = hash32(rock.id >>> 0, 0xC0E, this.seed);
    const veinSeed = hash32(rock.id >>> 0, 0x7E1, this.seed);
    const veinScale = 1 / (0.33 * meanR);
    const invS = [1 / (r * s[0]), 1 / (r * s[1]), 1 / (r * s[2])];
    // Rumowisko (RUBBLE_CONFIG): ta sama bryła, ale wnętrze to głazy w regolicie, a ruda
    // rdzenia (ta sama objętość co rdzeń monolitu) leży w kilku głazach rdzeniowych.
    // Los z hasha id skały — osobny od ciągu rng monolitu (monolity budują się bez zmian);
    // rumowisko nie liczy w pętli niżej rdzenia ani żył (składa je _buildRubble).
    const rc = this.rubbleCfg;
    const isRubble = forceRubble !== undefined
      ? !!forceRubble && !plasma
      : rc.enabled && !plasma && hash01(rock.id >>> 0, Math.floor(rock.id / 4294967296) >>> 0, this.seed, 0x2B81) < rubbleChance(mat, 2 * meanR, rc, ROCK_TYPES[rock.type] || mat.id);
    for (let k = 0, idx = 0; k < nz; k++) {
      const pz = gz + k * cs;
      for (let j = 0; j < ny; j++) {
        const py = gy + j * cs;
        for (let i = 0; i < nx; i++, idx++) {
          const px = gx + i * cs;
          const ux = px * invS[0], uy = py * invS[1], uz = pz * invS[2];
          const L = Math.sqrt(ux * ux + uy * uy + uz * uz);
          let sd;
          if (L < 1e-9) sd = r;
          else {
            const dx = ux / L, dy = uy / L, dz = uz / L;
            const R = radiusAt(shape, dx, dy, dz);
            const perUnit = r * Math.sqrt(dx * dx * s[0] * s[0] + dy * dy * s[1] * s[1] + dz * dz * s[2] * s[2]);
            sd = (R - L) * perUnit;
          }
          const f = Math.min(1, Math.max(0, 0.5 + sd / cs));
          fill[idx] = f;
          orig[idx] = Math.round(f * 255);
          if (f <= 0 || isRubble) continue;
          const ddx = px - cx0, ddy = py - cy0, ddz = pz - cz0;
          const dc = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz);
          // Rdzeń: bryła z garbami (szum na kierunku od środka rdzenia), gładki brzeg jak fill.
          let cf = 0;
          if (dc < coreReach) {
            const inv = 1 / Math.max(dc, 1e-6);
            const nzs = vnoise3(ddx * inv * 1.9 + 17.3, ddy * inv * 1.9 + 5.1, ddz * inv * 1.9 + 9.7, coreSeed);
            cf = Math.min(1, Math.max(0, 0.5 + (coreR * (1 + lump * (2 * nzs - 1)) - dc) / cs));
          }
          coreFill[idx] = Math.round(cf * 255);
          // Skała dookoła: skorupa → płaszcz (wzbogacenie przy rdzeniu) + żyły; wietrzenie
          // tuż pod powierzchnią (rudy mniej).
          const tMantle = core ? 1 - smoothstep(coreR, mantleR * 1.1, dc) : 0;
          let o = crust + (mantle - crust) * tMantle;
          if (veins > 0) {
            const nv = vnoise3(px * veinScale, py * veinScale, pz * veinScale, veinSeed);
            const vein = 1 - smoothstep(0, 0.05, Math.abs(nv - 0.5));
            o += veins * vein * (0.35 + 0.65 * tMantle);
          }
          if (sd < 1.5 * cs) o *= 0.5 + 0.5 * Math.max(0, sd) / (1.5 * cs);
          o = Math.min(1, Math.max(0, o)) * (1 - cf) + coreOreK * cf;
          ore[idx] = Math.round(Math.min(1, Math.max(0, o)) * 255);
        }
      }
    }
    let rub = null;
    if (isRubble) {
      rub = this._buildRubble({
        nx, ny, nz, cs, gx, gy, gz, fill, ore, coreFill, meanR, crust, mantle,
        coreVol: hasCore ? 4.18879 * coreR * coreR * coreR : 0, hasCore,
        rng: mulberry32(hash32(this.seed, rock.id >>> 0, Math.floor(rock.id / 4294967296) >>> 0, 0x2B82))
      });
      // Za mało miejsca na głazy (nie zdarza się przy progach RUBBLE_CONFIG) — monolit.
      if (!rub) return this.activate(rock, { z, time, sunT, anchored, rubble: false });
    }
    const spinAng = (rock.phase ?? 0) + (rock.spin ?? 0) * time;
    const sa = Math.sin(spinAng * 0.5), ca = Math.cos(spinAng * 0.5);
    const ax = rock.ax ?? 0, ay = rock.ay ?? 0, az = rock.az ?? 1;
    const qSpin = [ax * sa, ay * sa, az * sa, ca];
    const q = quatNormalize(quatMul(qSpin, [rock.qx ?? 0, rock.qy ?? 0, rock.qz ?? 0, rock.qw ?? 1]));
    const spin = rock.spin ?? 0;
    const body = new RockBody({
      id: this._nextId++, sourceId: rock.id ?? 0, type: rock.type, material: mat, oreTypeId, shape, seed: rock.seed ?? 0,
      r, sx: s[0], sy: s[1], sz: s[2], sunT,
      cs, nx, ny, nz, gx, gy, gz, fill, ore, orig, coreFill, coreMaterial: coreMat,
      // Rumowisko nie ma jednego rdzenia (skaner pokazuje głazy rdzeniowe — rubble.list).
      core: rub ? null : core, q, w: [ax * spin, ay * spin, az * spin],
      bonds: rub ? rub.bonds : undefined, boulder: rub ? rub.boulder : null, rubble: rub ? rub.info : null,
      porosity: rub ? rub.info.porosity : 0,
      tonnesPerVolume: cfg.tonnesPerVolume, anchored
    });
    if (rub) this.stats.rubble++;
    // Układ skały zaczepiony w środku skały pola: p = początek + R · com po przeliczeniu masy.
    body.p[0] = rock.x; body.p[1] = -rock.y; body.p[2] = z;
    body.viewZ = z;   // obraz przy pochylonej kamerze: przesunięcie jak skała pasa (miningTilt.js)
    body.com[0] = 0; body.com[1] = 0; body.com[2] = 0;
    body.recomputeMass();
    this.bodies.push(body);
    this.stats.lastBuildMs = nowMs() - t0;
    this.stats.bodies = this.bodies.length;
    return body;
  }

  /**
   * Wnętrze rumowiska na siatce skały (fill gotowe): głazy (elipsoidy o rozkładzie
   * potęgowym rozmiarów, upakowane z lekkim nachodzeniem), regolit między nimi, ruda
   * per głaz (rdzeniowe — lita ruda w komórkach rdzenia, płaszcza, skorupy), słabe
   * wiązania między różnymi głazami i w regolicie. Nadpisuje ore / coreFill.
   * Zwraca { boulder, bonds, info } albo null (skała za mała na głazy — zostaje monolitem).
   */
  _buildRubble(o) {
    const rc = this.rubbleCfg;
    const { nx, ny, nz, cs, gx, gy, gz, fill, ore, coreFill, meanR, crust, mantle, coreVol, hasCore, rng } = o;
    const n = nx * ny * nz;
    const sxy = nx * ny;
    const cell3 = cs * cs * cs;
    let solidN = 0;
    for (let idx = 0; idx < n; idx++) if (fill[idx] >= 0.5) solidN++;
    const rMax = rc.boulderMax * meanR;
    const rMin = Math.max(rc.boulderMinCells * cs, rc.boulderMinFrac * meanR);
    if (solidN < 64 || rMax < rMin * 1.5) return null;
    const solid = new Int32Array(solidN);
    for (let idx = 0, s = 0; idx < n; idx++) if (fill[idx] >= 0.5) solid[s++] = idx;
    // Promienie (równoważne kuli): N(> r) ∝ r^−a w [rMin, rMax], od największego, do upakowania.
    const a = rc.sizeSlope;
    const span = 1 - Math.pow(rMin / rMax, a);
    const radii = [];
    const want = rc.packing * solidN * cell3;
    let vol = 0;
    while (vol < want && radii.length < rc.maxBoulders * 3) {
      const r = rMin * Math.pow(1 - rng() * span, -1 / a);
      radii.push(r);
      vol += 4.18879 * r * r * r;
    }
    radii.sort((p, q) => q - p);
    // Rozmieszczenie: rzutki w pełne komórki; środki w kubełkach o boku 2 · rMax (sąsiad
    // nachodzący leży najwyżej kubełek dalej) — płaska siatka kubełków nad pudłem siatki.
    const H = 2 * rMax;
    const hx = Math.ceil((nx * cs) / H) + 1, hy = Math.ceil((ny * cs) / H) + 1, hz = Math.ceil((nz * cs) / H) + 1;
    const buckets = new Array(hx * hy * hz);
    const B = [];   // [x, y, z, r, e1(3), e2(3), e3(3), a1, a2, a3, egg]
    let failRun = 0;
    for (let t = 0; t < radii.length && B.length < rc.maxBoulders && failRun < 40; t++) {
      const r = radii[t];
      let placed = false;
      for (let tr = 0; tr < rc.placeTries; tr++) {
        const idx = solid[Math.floor(rng() * solidN)];
        const px = gx + (idx % nx + rng() - 0.5) * cs;
        const py = gy + (((idx / nx) | 0) % ny + rng() - 0.5) * cs;
        const pz = gz + ((idx / sxy) | 0) * cs + (rng() - 0.5) * cs;
        const ci = Math.floor((px - gx) / H), cj = Math.floor((py - gy) / H), ck = Math.floor((pz - gz) / H);
        let ok = true;
        for (let di = -1; di <= 1 && ok; di++) {
          const ii = ci + di;
          if (ii < 0 || ii >= hx) continue;
          for (let dj = -1; dj <= 1 && ok; dj++) {
            const jj = cj + dj;
            if (jj < 0 || jj >= hy) continue;
            for (let dk = -1; dk <= 1 && ok; dk++) {
              const kk = ck + dk;
              if (kk < 0 || kk >= hz) continue;
              const list = buckets[ii + hx * (jj + hy * kk)];
              if (!list) continue;
              for (let q = 0; q < list.length; q++) {
                const b = B[list[q]];
                const ex = b[0] - px, ey = b[1] - py, ez = b[2] - pz;
                const lim = rc.overlap * (r + b[3]);
                if (ex * ex + ey * ey + ez * ez < lim * lim) { ok = false; break; }
              }
            }
          }
        }
        if (!ok) continue;
        // Elipsoida o losowej orientacji (osie 1 : 0,75–1 : 0,55–0,9, objętość kuli r).
        const u1 = rng(), u2 = rng(), u3 = rng();
        const s1 = Math.sqrt(1 - u1), s2 = Math.sqrt(u1);
        const qr = [s1 * Math.sin(6.2831853 * u2), s1 * Math.cos(6.2831853 * u2), s2 * Math.sin(6.2831853 * u3), s2 * Math.cos(6.2831853 * u3)];
        const e1 = quatRotate(qr, 1, 0, 0, [0, 0, 0]), e2 = quatRotate(qr, 0, 1, 0, [0, 0, 0]), e3 = quatRotate(qr, 0, 0, 1, [0, 0, 0]);
        let a1 = 1, a2 = 0.75 + 0.25 * rng(), a3 = 0.55 + 0.35 * rng();
        const norm = 1 / Math.cbrt(a1 * a2 * a3);
        a1 *= norm; a2 *= norm; a3 *= norm;
        const bk = ci + hx * (cj + hy * ck);
        if (buckets[bk]) buckets[bk].push(B.length); else buckets[bk] = [B.length];
        B.push([px, py, pz, r, e1[0], e1[1], e1[2], e2[0], e2[1], e2[2], e3[0], e3[1], e3[2], a1, a2, a3, (rng() - 0.5) * 2 * rc.boulderLump]);
        placed = true;
        break;
      }
      // Kupa pełna (kolejne głazy się nie mieszczą) — dalej już tylko regolit.
      failRun = placed ? 0 : failRun + 1;
    }
    const N = B.length;
    if (N < 2) return null;
    // Komórki: głaz o najmniejszej „odległości elipsoidalnej” q² < 1 (każdy głaz maluje
    // swoje pudełko — bez szukania sąsiadów per komórka); ziarno brzegu z hasha komórki.
    const boulder = new Uint8Array(n);
    const bestQ = new Float32Array(n).fill(1);
    const cells = new Int32Array(N + 1);
    for (let b = 0; b < N; b++) {
      const P = B[b];
      // Pudło z zapasem na długą oś (≤ 1,34), jajowatość i chropowatość brzegu (razem ~1,5 r).
      const ext = P[3] * 1.55;
      const i0 = Math.max(0, Math.floor((P[0] - ext - gx) / cs)), i1 = Math.min(nx - 1, Math.ceil((P[0] + ext - gx) / cs));
      const j0 = Math.max(0, Math.floor((P[1] - ext - gy) / cs)), j1 = Math.min(ny - 1, Math.ceil((P[1] + ext - gy) / cs));
      const k0 = Math.max(0, Math.floor((P[2] - ext - gz) / cs)), k1 = Math.min(nz - 1, Math.ceil((P[2] + ext - gz) / cs));
      const ir = 1 / P[3];
      const r1 = ir / P[13], r2 = ir / P[14], r3 = ir / P[15], egg = P[16];
      for (let k = k0; k <= k1; k++) {
        const dz = gz + k * cs - P[2];
        for (let j = j0; j <= j1; j++) {
          const dy = gy + j * cs - P[1];
          let idx = i0 + nx * (j + ny * k);
          for (let i = i0; i <= i1; i++, idx++) {
            if (fill[idx] <= 0) continue;
            const dx = gx + i * cs - P[0];
            const p1 = (dx * P[4] + dy * P[5] + dz * P[6]) * r1;
            const p2 = (dx * P[7] + dy * P[8] + dz * P[9]) * r2;
            const p3 = (dx * P[10] + dy * P[11] + dz * P[12]) * r3;
            let q2 = p1 * p1 + p2 * p2 + p3 * p3;
            // Jajowatość wzdłuż długiej osi i chropowatość brzegu (bez pierwiastka).
            q2 *= 1 - egg * p1 * 0.5;
            q2 *= 0.93 + 0.14 * (((Math.imul(idx, 0x9E3779B1) ^ Math.imul(b + 1, 0x85EBCA6B)) >>> 0) / 4294967296);
            if (q2 < bestQ[idx]) { bestQ[idx] = q2; boulder[idx] = b + 1; }
          }
        }
      }
    }
    for (let idx = 0; idx < n; idx++) if (fill[idx] >= 0.5) cells[boulder[idx]]++;
    // Ruda per głaz: rdzeniowe (lita ruda — objętość rdzenia monolitu), płaszcza
    // (mantleShare × tyle), reszta skorupa z rozrzutem; głębiej — częściej bogate.
    const grade = new Uint8Array(N + 1);
    const oreOf = new Float32Array(N + 1);
    const order = [];
    for (let b = 1; b <= N; b++) {
      if (!cells[b]) continue;
      const P = B[b - 1];
      const depth = Math.max(0, 1 - Math.sqrt(P[0] * P[0] + P[1] * P[1] + P[2] * P[2]) / meanR);
      order.push([b, rng() * (0.45 + depth)]);
      // Skorupa: 0,5–1,5 × udział skorupy, co siódmy głaz z żyłą (× 2,5).
      oreOf[b] = crust * (0.5 + rng()) * (rng() < 0.15 ? 2.5 : 1);
    }
    order.sort((p, q) => q[1] - p[1]);
    const pick = (target, gradeId, maxCount) => {
      let take = 0, count = 0;
      for (let t = 0; t < order.length && take < target && count < maxCount; t++) {
        const b = order[t][0];
        if (grade[b]) continue;
        const c = cells[b];
        if (count > 0 && take + c > target * 1.4) continue;
        grade[b] = gradeId; take += c; count++;
      }
      return count;
    };
    let coreCount = 0;
    if (hasCore && coreVol > 0) {
      const target = coreVol / cell3;
      coreCount = pick(target, 2, rc.coreBoulders[1]);
      // Rdzeń wielkości jednego głazu, a każdy głaz większy: najmniejszy z nich.
      if (!coreCount) {
        let best = 0;
        for (let t = 0; t < order.length; t++) { const b = order[t][0]; if (!best || cells[b] < cells[best]) best = b; }
        if (best) { grade[best] = 2; coreCount = 1; }
      }
      pick(target * rc.mantleShare, 1, 16);
    }
    const regOre = crust * rc.regolithOre;
    for (let idx = 0; idx < n; idx++) {
      if (fill[idx] <= 0) { ore[idx] = 0; coreFill[idx] = 0; continue; }
      const b = boulder[idx];
      const g = b ? grade[b] : 0;
      if (g === 2) { coreFill[idx] = 255; ore[idx] = 255; continue; }
      coreFill[idx] = 0;
      const o2 = !b ? regOre : g === 1 ? mantle : oreOf[b];
      ore[idx] = Math.round(Math.min(1, Math.max(0, o2)) * 255);
    }
    // Słabe wiązania (bity 3–5): między różnymi głazami i w regolicie.
    const bonds = new Uint8Array(n);
    for (let k = 0, idx = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++, idx++) {
          const b = boulder[idx];
          if (i + 1 < nx) { const c = boulder[idx + 1]; if (b === 0 || c !== b) bonds[idx] |= 8; }
          if (j + 1 < ny) { const c = boulder[idx + nx]; if (b === 0 || c !== b) bonds[idx] |= 16; }
          if (k + 1 < nz) { const c = boulder[idx + sxy]; if (b === 0 || c !== b) bonds[idx] |= 32; }
        }
      }
    }
    // Opis głazów (układ skały): x, y, z, promień równoważny, ranga (0 skorupa, 1 płaszcz, 2 rdzeń).
    const list = new Float32Array((N + 1) * 5);
    for (let b = 1; b <= N; b++) {
      const P = B[b - 1];
      list[b * 5] = P[0]; list[b * 5 + 1] = P[1]; list[b * 5 + 2] = P[2];
      list[b * 5 + 3] = Math.cbrt(cells[b] * cell3 / 4.18879);
      list[b * 5 + 4] = grade[b];
    }
    let regolith = 0;
    for (let idx = 0; idx < n; idx++) if (fill[idx] >= 0.5 && boulder[idx] === 0) regolith++;
    const porosity = rc.porosity[0] + rng() * (rc.porosity[1] - rc.porosity[0]);
    return {
      boulder, bonds,
      info: { porosity, count: N, list, coreBoulders: coreCount, regolithShare: regolith / solidN }
    };
  }

  /** Usuwa ciało bez urobku (np. skała wraca do pola). */
  release(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
    body.alive = false;
    this.stats.bodies = this.bodies.length;
  }

  // -------------------------------------------------------------------------
  // Zapytania

  /**
   * Promień (przestrzeń skał) w ciała: najbliższe trafienie powierzchni.
   * Zwraca { body, t, x, y, z, nx, ny, nz, ore } albo null.
   */
  raycast(ox, oy, oz, dx, dy, dz, maxDist = 1e6, only = null, out = null) {
    let best = null;
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    dx /= L; dy /= L; dz /= L;
    // `out` — obiekt trafienia wielokrotnego użytku (gra: wiązki dronów co krok fizyki).
    this._hitOut = out;
    let list = this.bodies;
    if (only) { _one[0] = only; list = _one; }
    for (let bi = 0; bi < list.length; bi++) {
      const b = list[bi];
      if (!b.alive || b.mass <= 0) continue;
      // Kula obrysu.
      const cx = b.p[0] - ox, cy = b.p[1] - oy, cz = b.p[2] - oz;
      const tc = cx * dx + cy * dy + cz * dz;
      const d2 = cx * cx + cy * cy + cz * cz - tc * tc;
      const R = b.boundR + b.cs * 2;
      if (d2 > R * R) continue;
      const th = Math.sqrt(R * R - d2);
      let t0 = Math.max(0, tc - th);
      const t1 = Math.min(maxDist, tc + th);
      if (t0 > t1) continue;
      const lo = b.worldToLocal(ox, oy, oz, _t3);
      const ld = quatRotateInv(b.q, dx, dy, dz, _t4);
      const lox = lo[0], loy = lo[1], loz = lo[2], ldx = ld[0], ldy = ld[1], ldz = ld[2];
      const step = b.cs * 0.4;
      // Marsz od wejścia w kulę obrysu (pierwsza próbka w t0 — start w środku skały = trafienie
      // w t0), potem bisekcja; próbkowanie w jednym miejscu pętli (V8 wkleja sample —
      // liczby zwracane z niewklejonego wywołania to obiekty na stercie, gra woła to co krok).
      let prevT = t0;
      let hitT = -1;
      for (let t = t0; t <= t1 || t === t0; t += step) {
        if (b.sample(lox + ldx * t, loy + ldy * t, loz + ldz * t) >= 0.5) {
          if (t === t0) { hitT = t0; break; }
          let a = prevT, c = t;
          for (let it = 0; it < 6; it++) {
            const m = (a + c) * 0.5;
            if (b.sample(lox + ldx * m, loy + ldy * m, loz + ldz * m) >= 0.5) c = m; else a = m;
          }
          hitT = c;
          break;
        }
        prevT = t;
      }
      if (hitT >= 0 && (!best || hitT < best.t)) best = this._hit(b, hitT, lox, loy, loz, ldx, ldy, ldz, ox, oy, oz, dx, dy, dz);
    }
    _one[0] = null;
    this._hitOut = null;
    return best;
  }

  _hit(b, t, lox, loy, loz, ldx, ldy, ldz, ox, oy, oz, dx, dy, dz) {
    const lx = lox + ldx * t, ly = loy + ldy * t, lz = loz + ldz * t;
    const g = b.gradient(lx, ly, lz, _g0);
    let gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]);
    if (gl < 1e-9) { g[0] = -ldx; g[1] = -ldy; g[2] = -ldz; gl = 1; }
    const nw = quatRotate(b.q, -g[0] / gl, -g[1] / gl, -g[2] / gl, _n0);
    const h = this._hitOut || {};
    h.body = b; h.t = t; h.x = ox + dx * t; h.y = oy + dy * t; h.z = oz + dz * t;
    h.nx = nw[0]; h.ny = nw[1]; h.nz = nw[2]; h.ore = b.sampleOre(lx, ly, lz); h.lx = lx; h.ly = ly; h.lz = lz;
    return h;
  }

  /**
   * Skład w punkcie (przestrzeń skał): udział rudy, strefa, głębokość pod
   * powierzchnią, odległość do rdzenia. Do skanera / HUD-u.
   */
  probe(body, x, y, z) {
    const l = body.worldToLocal(x, y, z, [0, 0, 0]);
    const c = body.core;
    const dc = c ? Math.hypot(l[0] - c.x, l[1] - c.y, l[2] - c.z) : Infinity;
    const inCore = body.sampleCore(l[0], l[1], l[2]) >= 0.5;
    let zone = inCore ? 'rdzeń' : !c ? 'skorupa' : dc < c.mantle ? 'płaszcz' : 'skorupa';
    if (body.boulder) {
      const b = this._boulderAt(body, l[0], l[1], l[2]);
      const g = b ? body.rubble.list[b * 5 + 4] : -1;
      zone = !b ? 'regolit' : g === 2 ? 'głaz rdzeniowy' : g === 1 ? 'głaz wzbogacony' : 'głaz';
    }
    return {
      ore: body.sampleOre(l[0], l[1], l[2]),
      zone,
      coreDistance: c ? Math.max(0, dc - c.r) : Infinity,
      depth: this._depthAt(body, l[0], l[1], l[2]).depth
    };
  }

  /** Podsumowanie ciała do HUD-u: masa, ruda, rdzeń (przestrzeń skał), materiał. */
  summary(body) {
    if (body.massDirty) body.recomputeMass();
    const c = body.core;
    let coreWorld = null;
    if (c) coreWorld = body.localToWorld(c.x, c.y, c.z, [0, 0, 0]);
    const cm = body.coreMaterial;
    return {
      id: body.id, type: body.typeId, oreType: body.oreTypeId, oreRes: body.oreRes,
      mass: body.mass, ore: body.oreMass, coreMass: body.coreMass, generation: body.generation,
      hardness: body.material.hardness, toughness: body.material.toughness, brittleness: body.material.brittleness,
      core: c ? {
        x: coreWorld[0], y: coreWorld[1], z: coreWorld[2], r: c.r, mantle: c.mantle,
        kind: cm ? cm.kind : null, oreType: c.oreTypeId, released: body.coreReleased,
        // Rdzeń w tym ciele (odłam bez rdzenia albo pusta geoda — false).
        present: body.coreMass > 1e-9 || (!!cm && cm.kind === 'plasma' && !body.coreReleased)
      } : null,
      damage: body.damage,
      rubble: body.rubble ? { porosity: body.porosity, boulders: body.rubble.count, coreBoulders: body.rubble.coreBoulders } : null
    };
  }

  /** Id głazu najbliższej komórki (układ skały); 0 = regolit albo monolit. */
  _boulderAt(body, lx, ly, lz) {
    if (!body.boulder) return 0;
    const i = Math.round((lx - body.gx) / body.cs);
    const j = Math.round((ly - body.gy) / body.cs);
    const k = Math.round((lz - body.gz) / body.cs);
    if (i < 0 || j < 0 || k < 0 || i >= body.nx || j >= body.ny || k >= body.nz) return 0;
    return body.boulder[body.index(i, j, k)];
  }

  /**
   * Głazy rdzeniowe i wzbogacone obecne w ciele (skaner): wypełnia `out` rekordami
   * { x, y, z (przestrzeń skał), r, grade, cells, mass, ore } — tylko te, których
   * ≥ 40% komórek zostało w tym ciele. Zwraca out.
   */
  oreBoulders(body, out = []) {
    out.length = 0;
    const R = body.rubble;
    if (!R || !body.boulder) return out;
    const N = R.count;
    if (!this._bcCount || this._bcCount.length < N + 1) {
      this._bcCount = new Int32Array(256);
      this._bcOre = new Float64Array(256);
      this._bcX = new Float64Array(256); this._bcY = new Float64Array(256); this._bcZ = new Float64Array(256);
    }
    const cnt = this._bcCount, oreS = this._bcOre, sx = this._bcX, sy = this._bcY, sz = this._bcZ;
    cnt.fill(0); oreS.fill(0); sx.fill(0); sy.fill(0); sz.fill(0);
    const { nx, ny, nz, cs, fill, ore, boulder } = body;
    for (let k = 0, idx = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++, idx++) {
          const b = boulder[idx];
          if (!b || fill[idx] < 0.5 || R.list[b * 5 + 4] < 1) continue;
          cnt[b]++; oreS[b] += fill[idx] * ore[idx];
          sx[b] += i; sy[b] += j; sz[b] += k;
        }
      }
    }
    const full = 4.18879 / (cs * cs * cs);
    for (let b = 1; b <= N; b++) {
      const c = cnt[b];
      if (!c) continue;
      const r0 = R.list[b * 5 + 3];
      if (c < 0.4 * r0 * r0 * r0 * full) continue;
      const lx = body.gx + (sx[b] / c) * cs, ly = body.gy + (sy[b] / c) * cs, lz = body.gz + (sz[b] / c) * cs;
      const w = body.localToWorld(lx, ly, lz, [0, 0, 0]);
      out.push({
        x: w[0], y: w[1], z: w[2], r: Math.cbrt(c / full), grade: R.list[b * 5 + 4], cells: c,
        mass: c * body.cellMass, ore: (oreS[b] / 255) * body.cellMass, id: b
      });
    }
    return out;
  }

  // Najmniejsza odległość do pustego miejsca (fill < 0,5) — kierunki Fibonacciego.
  _depthAt(b, lx, ly, lz) {
    if (b.sample(lx, ly, lz) < 0.5) return { depth: 0, vx: 0, vy: 0, vz: 1 };
    const maxD = b.boundR * 2 + b.cs * 4;
    const step = b.cs * 0.5;
    let best = maxD, bx = 0, by = 0, bz = 1;
    for (let d = 0; d < DIRS_DEPTH.length; d += 3) {
      const dx = DIRS_DEPTH[d], dy = DIRS_DEPTH[d + 1], dz = DIRS_DEPTH[d + 2];
      for (let t = step; t < best; t += step) {
        if (b.sample(lx + dx * t, ly + dy * t, lz + dz * t) < 0.5) {
          if (t < best) { best = t; bx = dx; by = dy; bz = dz; }
          break;
        }
      }
    }
    return { depth: best, vx: bx, vy: by, vz: bz };
  }

  // -------------------------------------------------------------------------
  // Kopanie i cięcie

  /**
   * Zdejmuje `volume` [j.³] z komórek w kuli (układ skały) o promieniu `radius`
   * (jądro (1 − d²/R²)²). Zwraca zdjętą objętość; urobek do `out`.
   */
  dig(body, lx, ly, lz, radius, volume, out = null) {
    const cs = body.cs;
    const { nx, ny, nz, fill, ore, coreFill } = body;
    // Rdzeń innej twardości niż skała: ta sama praca lasera zdejmuje z komórki rdzenia
    // (0,2 + twardość skały) / (0,2 + twardość rdzenia) tego, co ze skały (volume
    // liczy wołający dla skały). Plazmy się nie kopie — dotknięta ucieka z geody.
    const coreMat = body.coreMaterial;
    const plasma = coreMat !== null && coreMat.kind === 'plasma' && !body.coreReleased;
    const coreK = coreMat !== null ? (0.2 + body.material.hardness) / (0.2 + coreMat.hardness) - 1 : 0;
    // Rumowisko: luźny regolit schodzi regolithDig razy szybciej niż głaz.
    const bl = body.boulder;
    const regK = bl !== null ? this.rubbleCfg.regolithDig : 1;
    let touchedPlasma = false;
    const i0 = Math.max(0, Math.floor((lx - radius - body.gx) / cs));
    const i1 = Math.min(nx - 1, Math.ceil((lx + radius - body.gx) / cs));
    const j0 = Math.max(0, Math.floor((ly - radius - body.gy) / cs));
    const j1 = Math.min(ny - 1, Math.ceil((ly + radius - body.gy) / cs));
    const k0 = Math.max(0, Math.floor((lz - radius - body.gz) / cs));
    const k1 = Math.min(nz - 1, Math.ceil((lz + radius - body.gz) / cs));
    if (i0 > i1 || j0 > j1 || k0 > k1 || volume <= 0) return 0;
    const R2 = radius * radius;
    let sumW = 0;
    for (let k = k0; k <= k1; k++) {
      const dz = body.gz + k * cs - lz;
      for (let j = j0; j <= j1; j++) {
        const dy = body.gy + j * cs - ly;
        for (let i = i0; i <= i1; i++) {
          const dx = body.gx + i * cs - lx;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= R2) continue;
          const idx = i + nx * (j + ny * k);
          if (fill[idx] <= 0) continue;
          const u = 1 - d2 / R2;
          sumW += u * u * (0.55 + 0.9 * hash01(idx, body.id, 0xD16));
        }
      }
    }
    if (sumW <= 0) return 0;
    const perW = volume / (cs * cs * cs) / sumW;
    let removed = 0, oreT = 0, wasteT = 0, solidLost = 0;
    const cm = body.cellMass;
    for (let k = k0; k <= k1; k++) {
      const dz = body.gz + k * cs - lz;
      for (let j = j0; j <= j1; j++) {
        const dy = body.gy + j * cs - ly;
        for (let i = i0; i <= i1; i++) {
          const dx = body.gx + i * cs - lx;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= R2) continue;
          const idx = i + nx * (j + ny * k);
          const f = fill[idx];
          if (f <= 0) continue;
          // Nierówne wybieranie (ziarno skały): ściany otworu chropowate, nie gładki lej.
          const u = 1 - d2 / R2;
          let want = perW * u * u * (0.55 + 0.9 * hash01(idx, body.id, 0xD16));
          if (bl !== null && bl[idx] === 0) want *= regK;
          const c = coreFill[idx];
          if (c !== 0) {
            if (plasma) { if (c >= 128) touchedPlasma = true; continue; }
            want *= 1 + coreK * (c / 255);
          }
          const take = Math.min(f, want);
          if (take <= 0) continue;
          const nf = f - take;
          fill[idx] = nf < 1e-4 ? 0 : nf;
          if (f >= 0.5 && nf < 0.5) solidLost++;
          removed += take;
          const mass = take * cm;
          const o = ore[idx] / 255;
          oreT += mass * o;
          wasteT += mass * (1 - o);
        }
      }
    }
    if (removed > 0) {
      addYield(out, body.oreRes, oreT, wasteT);
      if (out) body.digOut = out;
      // Świeże cięcie (żar w renderze): punkt kopania w układzie skały i czas.
      body.hot[0] = lx; body.hot[1] = ly; body.hot[2] = lz; body.hot[3] = this.time;
      body._touch(i0, j0, k0, i1, j1, k1);
      body.removedSinceCheck += solidLost;
      if (body.removedSinceCheck >= this.cfg.splitCheckCells) body.splitDirty = true;
    }
    if (touchedPlasma) this._releaseBall(body, 'dig');
    return removed * cs * cs * cs;
  }

  /**
   * Laser drona: trafienie (przestrzeń skał) i kierunek wiązki; zdejmuje
   * objętość ∝ moc / twardość, punkt kopania wchodzi pod powierzchnię wzdłuż
   * wiązki, więc otwór pogłębia się w stronę, w którą świeci dron.
   */
  laser(body, hx, hy, hz, dx, dy, dz, power, dt, out = null, radius = this.cfg.laserRadius) {
    const cfg = this.cfg;
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const bite = radius * cfg.laserBite;
    const l = body.worldToLocal(hx + (dx / L) * bite, hy + (dy / L) * bite, hz + (dz / L) * bite, _t3);
    const vol = (power * cfg.digVolumeRate / (0.2 + body.material.hardness)) * dt;
    return this.dig(body, l[0], l[1], l[2], radius, vol, out);
  }

  /**
   * Piła (drut między dronami): wycina szczelinę `kerf` w płaszczyźnie
   * (punkt i normalna w przestrzeni skał), opcjonalnie tylko w pasie
   * [from, to] wzdłuż `sweep` (przesuw piły). Materiał szczeliny to pył
   * (przepada). Po przecięciu na wylot skała się rozpada (bez odrzutu,
   * połówki lekko się rozsuwają).
   */
  slice(body, px, py, pz, nx, ny, nz, kerf, sweep = null, out = null) {
    const cs = body.cs;
    const lp = body.worldToLocal(px, py, pz, [0, 0, 0]);
    const nl = quatRotateInv(body.q, nx, ny, nz, [0, 0, 0]);
    const nlen = Math.hypot(nl[0], nl[1], nl[2]) || 1;
    nl[0] /= nlen; nl[1] /= nlen; nl[2] /= nlen;
    let sl = null, from = -Infinity, to = Infinity;
    if (sweep) {
      sl = quatRotateInv(body.q, sweep.x, sweep.y, sweep.z, [0, 0, 0]);
      const sll = Math.hypot(sl[0], sl[1], sl[2]) || 1;
      sl[0] /= sll; sl[1] /= sll; sl[2] /= sll;
      from = sweep.from; to = sweep.to;
    }
    const half = Math.max(kerf, cs * 1.2) * 0.5;
    const { fill, ore, bonds, coreFill } = body;
    const cm = body.cellMass;
    const plasma = body.coreMaterial !== null && body.coreMaterial.kind === 'plasma' && !body.coreReleased;
    let touchedPlasma = false;
    let lost = 0;
    let oreLost = 0;
    let bi0 = Infinity, bj0 = Infinity, bk0 = Infinity, bi1 = -1, bj1 = -1, bk1 = -1;
    // Wiersz po wierszu (x): płaszczyzna i pas przesuwu to przedziały x — przegląd
    // tylko komórek przy szczelinie (piła woła slice co klatkę; cała siatka to ~200 tys.).
    const lim = half + cs;
    const nxC = body.nx;
    for (let k = 0; k < body.nz; k++) {
      const z = body.gz + k * cs - lp[2];
      for (let j = 0; j < body.ny; j++) {
        const y = body.gy + j * cs - lp[1];
        let iLo = 0, iHi = nxC - 1;
        const cN = y * nl[1] + z * nl[2];
        if (Math.abs(nl[0]) > 1e-6) {
          const a = (-lim - cN) / nl[0], c = (lim - cN) / nl[0];
          iLo = Math.max(iLo, Math.ceil((Math.min(a, c) + lp[0] - body.gx) / cs));
          iHi = Math.min(iHi, Math.floor((Math.max(a, c) + lp[0] - body.gx) / cs));
        } else if (Math.abs(cN) > lim) continue;
        if (sl) {
          const cS = y * sl[1] + z * sl[2];
          if (Math.abs(sl[0]) > 1e-6) {
            const a = (from - cS) / sl[0], c = (to - cS) / sl[0];
            iLo = Math.max(iLo, Math.ceil((Math.min(a, c) + lp[0] - body.gx) / cs) - 1);
            iHi = Math.min(iHi, Math.floor((Math.max(a, c) + lp[0] - body.gx) / cs) + 1);
          } else if (cS < from || cS > to) continue;
        }
        for (let i = iLo; i <= iHi; i++) {
          const idx = i + nxC * (j + body.ny * k);
          if (fill[idx] <= 0) continue;
          const x = body.gx + i * cs - lp[0];
          const dn = x * nl[0] + y * nl[1] + z * nl[2];
          if (Math.abs(dn) > half + cs) continue;
          if (sl) {
            const ds = x * sl[0] + y * sl[1] + z * sl[2];
            if (ds < from || ds > to) continue;
          }
          // Wiązania przecinające płaszczyznę (sąsiad +x/+y/+z po drugiej stronie).
          if (i + 1 < body.nx && Math.sign(dn) !== Math.sign(dn + cs * nl[0])) bonds[idx] |= 1;
          if (j + 1 < body.ny && Math.sign(dn) !== Math.sign(dn + cs * nl[1])) bonds[idx] |= 2;
          if (k + 1 < body.nz && Math.sign(dn) !== Math.sign(dn + cs * nl[2])) bonds[idx] |= 4;
          if (Math.abs(dn) <= half) {
            if (plasma && coreFill[idx] >= 128) touchedPlasma = true;
            const f = fill[idx];
            lost += f * cm;
            oreLost += f * cm * (ore[idx] / 255);
            fill[idx] = 0;
          }
          if (i < bi0) bi0 = i; if (j < bj0) bj0 = j; if (k < bk0) bk0 = k;
          if (i > bi1) bi1 = i; if (j > bj1) bj1 = j; if (k > bk1) bk1 = k;
        }
      }
    }
    if (bi1 < 0) return { lost: 0, bodies: [] };
    addYield(out, body.oreRes, 0, 0, lost);
    body._touch(bi0, bj0, bk0, bi1, bj1, bk1);
    // Piła przeszła przez geodę: piorun kulisty ucieka (zanim skała się rozpadnie).
    if (touchedPlasma) this._releaseBall(body, 'saw');
    const res = this._splitNow(body, (piece) => {
      // Połówki rozsuwają się wolno wzdłuż normalnej (od strony środka masy).
      const side = Math.sign((piece.p[0] - px) * nx + (piece.p[1] - py) * ny + (piece.p[2] - pz) * nz) || 1;
      const push = 6 + 30 * Math.min(1, 1000 / Math.max(1, piece.mass));
      piece.v[0] += nx * side * push; piece.v[1] += ny * side * push; piece.v[2] += nz * side * push;
      piece.asleep = false;
      piece.sleep = 0;
    });
    return { lost, oreLost, bodies: res.bodies, pebbles: res.pebbles };
  }

  // -------------------------------------------------------------------------
  // Ładunek

  /**
   * Detonacja ładunku energii `energy` w punkcie (przestrzeń skał) ciała.
   * Zwraca { outcome: 'contained' | 'breach', energy, rc, rf, depth, coupling,
   *          crushed, bodies, pebbles, dust, x, y, z }.
   */
  detonate(body, x, y, z, energy, out = null) {
    const t0 = nowMs();
    const cfg = this.cfg;
    const mm = body.material;
    const cm = body.coreMaterial;
    const cs = body.cs;
    const l = body.worldToLocal(x, y, z, [0, 0, 0]);
    const inside = body.sample(l[0], l[1], l[2]) >= 0.5;
    const dep = this._depthAt(body, l[0], l[1], l[2]);
    const coupling = inside
      ? Math.min(1, cfg.surfaceCoupling + (1 - cfg.surfaceCoupling) * dep.depth / (cfg.embedCells * cs))
      : cfg.surfaceCoupling;
    // Strefa spękań rośnie w SKALE (ładunek w otworze w rdzeniu też rozsadza skałę dookoła —
    // gracz, który dowiercił się do rdzenia, ma móc go wysadzić); zmiażdżenie każda komórka
    // liczy po swojemu (bryła metalu kruszy się mniej — coreMetalCrush), a rdzeń pęka po
    // swojemu (_coreRegions).
    const E = Math.max(0, energy) * coupling * mm.volatile;
    const rcRock = cfg.crushK * Math.cbrt(E / (0.2 + mm.hardness));
    const rcCore = cm !== null && cm.kind !== 'plasma'
      ? cfg.crushK * Math.cbrt(E / (0.2 + cm.hardness)) * (cm.kind === 'metal' ? cfg.coreMetalCrush : 1)
      : 0;
    const inCore = rcCore > 0 && body.sampleCore(l[0], l[1], l[2]) >= 0.5;
    const rc = inCore ? rcCore : rcRock;
    const rf = cfg.fractureK * Math.cbrt(E / (0.15 + mm.toughness)) * (0.6 + 1.2 * mm.brittleness) * Math.cbrt(1 + body.damage);
    const rng = mulberry32(hash32(this.seed, body.id, this._eventSeq++, 0xB1A5));
    const res = {
      outcome: 'contained', energy: E, rc, rf, depth: dep.depth, coupling,
      crushed: 0, lostCrush: 0, fines: 0, gravel: [], bodies: [], pebbles: [], dust: 0, x, y, z, body,
      coreChunks: 0, ball: null
    };
    this.stats.blasts++;
    if (body.boulder) return this._detonateRubble(body, l, dep, x, y, z, E, rcRock, rcCore, rf, rng, res, out, t0);
    // Piorun kulisty: geoda pęka, gdy strefa spękań sięga rdzenia (także przy ładunku za
    // słabym na skorupę) — plazma ucieka z krótkim bezpiecznikiem, ze zmiażdżenia prawie od razu.
    if (cm !== null && cm.kind === 'plasma' && !body.coreReleased && body.core) {
      const c = body.core;
      const dSurf = Math.max(0, Math.hypot(l[0] - c.x, l[1] - c.y, l[2] - c.z) - c.r);
      if (dSurf < rf) res.ball = this._releaseBall(body, dSurf < rc ? 'crush' : 'blast', x, y, z);
    }
    if (rf < dep.depth) {
      // Ładunek za słaby: skorupa trzyma, skała pęka w środku i słabnie (następny
      // sięga dalej). Rudy nie ubywa — gruz zostaje w skale.
      body.damage += cfg.containedDamage * (rf / Math.max(1, dep.depth));
      body.version++;
      this.events.push({ kind: 'blast', outcome: 'contained', x, y, z, energy: E, rc, rf, body });
      this.stats.lastBlastMs = nowMs() - t0;
      return res;
    }
    // 1) Strefa zmiażdżenia: drobnica przepada jako pył, reszta leci jako żwir — osobno
    //    skała i rdzeń (metal ze zmiażdżenia to śrut: prawie nic nie ginie).
    const crush = this._crush(body, l[0], l[1], l[2], rcRock, out, rcCore);
    res.crushed = crush.mass;
    const rockMass = Math.max(0, crush.mass - crush.coreMass);
    const rockOre = Math.max(0, crush.ore - crush.coreOre);
    const rockFines = rockMass * mm.fines;
    const coreFines = cm !== null ? crush.coreMass * cm.fines : 0;
    const fines = rockFines + coreFines;
    addYield(out, null, 0, 0, fines);
    res.fines = fines;
    const gravel = this._gravel(body, l, rcRock, rockMass - rockFines, rockOre * (1 - mm.fines), E, mm, rng, false);
    for (const g of gravel) this.pebbles.push(g);
    if (cm !== null && crush.coreMass > 1e-9) {
      const shot = this._gravel(body, l, Math.max(rcCore, cs), crush.coreMass - coreFines, crush.coreOre * (1 - cm.fines), E, cm, rng, true);
      for (const g of shot) { this.pebbles.push(g); gravel.push(g); }
    }
    res.gravel = gravel;
    // Żwir, który nie zmieścił się w puli okruchów, też przepada.
    let gravelMass = 0;
    for (const g of gravel) gravelMass += g.mass;
    const overflow = Math.max(0, crush.mass - fines - gravelMass);
    if (overflow > 1e-9) addYield(out, null, 0, 0, overflow);
    res.lostCrush = fines + overflow;
    res.outcome = 'breach';
    // 2) Bryły Voronoi w strefie spękań (skała) i części rdzenia, jeśli strefa go sięga.
    const seeds = this._fractureSeeds(body, l, rf, mm, rng);
    const region = this._assignRegions(body, l, rf, seeds, mm, rng);
    const coreBase = seeds.length + 1;
    res.coreChunks = cm !== null ? this._coreRegions(body, l, rf, E, region, coreBase, rng) : 0;
    // 3) Pęknięcia: między bryłami zawsze, na brzegu strefy z szansą = kruchość; rdzeń
    //    odpada od spękanej skały (od nienaruszonej z szansą coreEdgeBreak).
    this._breakBonds(body, region, mm, rng, coreBase, res.coreChunks);
    // 4) Rozpad z odrzutem od ładunku (zasłonięte odłamy — w stronę wylotu).
    const vent = quatRotate(body.q, dep.vx, dep.vy, dep.vz, [0, 0, 0]);
    const kick = (piece, isRemainder) => this._blastKick(piece, isRemainder, x, y, z, E, rc, rf, mm, vent, body, region, rng);
    const split = this._splitNow(body, kick, region);
    res.bodies = split.bodies;
    res.pebbles = split.pebbles;
    res.dust = split.dust;
    if (split.dust > 0) addYield(out, body.oreRes, 0, 0, split.dust);
    this.events.push({
      kind: 'blast', outcome: 'breach', x, y, z, energy: E, rc, rf, body,
      pieces: split.bodies.length + split.pebbles.length, coreChunks: res.coreChunks
    });
    this.stats.lastBlastMs = nowMs() - t0;
    return res;
  }

  /**
   * Ładunek w RUMOWISKU: strefa rozrzutu rs = reach × strefa spękań monolitu. Za słaby
   * (rs < głębokość) — kupa się zagęszcza (uszkodzenie jak w monolicie). Przebicie:
   * zmiażdżenie jak w monolicie; regolit w regolithBlow · rs wylatuje (pył + żwir);
   * głazy w boulderFracture × strefa spękań pękają (bryły Voronoi); każdy głaz, którego
   * ≥ detachShare komórek (albo środek) leży w rs, odpada CAŁY (słabe wiązania z resztą
   * pękają); odłamy lecą wolno (× blast). res.rf = rs, res.rubble = true.
   */
  _detonateRubble(body, l, dep, x, y, z, E, rcRock, rcCore, rf, rng, res, out, t0) {
    const cfg = this.cfg;
    const rc = this.rubbleCfg;
    const mm = body.material;
    const cm = body.coreMaterial;
    const cs = body.cs;
    const rs = rf * rc.reach;
    res.rf = rs;
    res.rubble = true;
    if (rs < dep.depth) {
      body.damage += cfg.containedDamage * (rs / Math.max(1, dep.depth));
      body.version++;
      this.events.push({ kind: 'blast', outcome: 'contained', x, y, z, energy: E, rc: res.rc, rf: rs, body, rubble: true });
      this.stats.lastBlastMs = nowMs() - t0;
      return res;
    }
    // 1) Zmiażdżenie i żwir — jak w monolicie (głazy rdzeniowe kruszą się materiałem rdzenia).
    const crush = this._crush(body, l[0], l[1], l[2], rcRock, out, rcCore);
    res.crushed = crush.mass;
    const rockMass = Math.max(0, crush.mass - crush.coreMass);
    const rockOre = Math.max(0, crush.ore - crush.coreOre);
    const rockFines = rockMass * mm.fines;
    const coreFines = cm !== null ? crush.coreMass * cm.fines : 0;
    let fines = rockFines + coreFines;
    const gravel = this._gravel(body, l, rcRock, rockMass - rockFines, rockOre * (1 - mm.fines), E, mm, rng, false);
    if (cm !== null && crush.coreMass > 1e-9) {
      const shot = this._gravel(body, l, Math.max(rcCore, cs), crush.coreMass - coreFines, crush.coreOre * (1 - cm.fines), E, cm, rng, true);
      for (const g of shot) gravel.push(g);
    }
    // 2) Regolit w strefie wydmuchu: luźny — wylatuje (pył przepada, reszta żwirem).
    const { nx, ny, nz, fill, ore, bonds, boulder } = body;
    const rb = rs * rc.regolithBlow;
    const rb2 = rb * rb, rs2 = rs * rs;
    const cmass = body.cellMass;
    let regMass = 0, regOre = 0;
    const N = body.rubble.count;
    const tot = this._rbTot || (this._rbTot = new Int32Array(256));
    const inz = this._rbIn || (this._rbIn = new Int32Array(256));
    tot.fill(0); inz.fill(0);
    let bi0 = nx, bj0 = ny, bk0 = nz, bi1 = -1, bj1 = -1, bk1 = -1;
    for (let k = 0, idx = 0; k < nz; k++) {
      const dz = body.gz + k * cs - l[2];
      for (let j = 0; j < ny; j++) {
        const dy = body.gy + j * cs - l[1];
        for (let i = 0; i < nx; i++, idx++) {
          const f = fill[idx];
          if (f <= 0) continue;
          const b = boulder[idx];
          const dx = body.gx + i * cs - l[0];
          const d2 = dx * dx + dy * dy + dz * dz;
          if (b === 0) {
            if (d2 < rb2) {
              const m = f * cmass;
              regMass += m; regOre += m * (ore[idx] / 255);
              fill[idx] = 0;
              if (i < bi0) bi0 = i; if (i > bi1) bi1 = i; if (j < bj0) bj0 = j; if (j > bj1) bj1 = j; if (k < bk0) bk0 = k; if (k > bk1) bk1 = k;
            }
            continue;
          }
          if (f < 0.5) continue;
          tot[b]++;
          if (d2 < rs2) inz[b]++;
        }
      }
    }
    if (bi1 >= 0) body._touch(bi0, bj0, bk0, bi1, bj1, bk1);
    const regFines = regMass * rc.regolithFines;
    fines += regFines;
    if (regMass - regFines > 1e-9) {
      const g2 = this._gravel(body, l, rb * 0.6, regMass - regFines, regOre * (1 - rc.regolithFines), E, mm, rng, false);
      for (const g of g2) gravel.push(g);
    }
    addYield(out, null, 0, 0, fines);
    res.fines = fines;
    for (const g of gravel) this.pebbles.push(g);
    res.gravel = gravel;
    let gravelMass = 0;
    for (const g of gravel) gravelMass += g.mass;
    const overflow = Math.max(0, crush.mass + regMass - fines - gravelMass);
    if (overflow > 1e-9) addYield(out, null, 0, 0, overflow);
    res.lostCrush = fines + overflow;
    res.outcome = 'breach';
    // 3) Głazy tuż przy ładunku pękają (bryły Voronoi jak w monolicie, mniejsza strefa).
    const rfB = rf * rc.boulderFracture;
    const seeds = this._fractureSeeds(body, l, rfB, mm, rng);
    const region = this._assignRegions(body, l, rfB, seeds, mm, rng);
    this._breakBonds(body, region, mm, rng, 0, 0);
    // 4) Rozrzut: głaz z większością komórek (albo środkiem) w strefie odpada cały.
    const detach = this._rbDetach || (this._rbDetach = new Uint8Array(256));
    detach.fill(0);
    const L = body.rubble.list;
    let detached = 0;
    for (let b = 1; b <= N; b++) {
      if (!tot[b]) continue;
      const ex = L[b * 5] - l[0], ey = L[b * 5 + 1] - l[1], ez = L[b * 5 + 2] - l[2];
      if (inz[b] >= rc.detachShare * tot[b] || (inz[b] > 0 && ex * ex + ey * ey + ez * ez < rs2)) { detach[b] = 1; detached++; }
    }
    const base = seeds.length + 1;
    const sxy = nx * ny;
    for (let k = 0, idx = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++, idx++) {
          if (fill[idx] < 0.5) continue;
          const b = boulder[idx];
          if (b && detach[b] && region[idx] === 0) region[idx] = base + b;
          const w = bonds[idx] >> 3;
          if (!w) continue;
          // Słabe wiązanie pęka, gdy któraś strona należy do odpadającego głazu.
          const da = b !== 0 && detach[b] === 1;
          if ((w & 1) && i + 1 < nx) { const c = boulder[idx + 1]; if (da || (c !== 0 && detach[c] === 1)) bonds[idx] |= 1; }
          if ((w & 2) && j + 1 < ny) { const c = boulder[idx + nx]; if (da || (c !== 0 && detach[c] === 1)) bonds[idx] |= 2; }
          if ((w & 4) && k + 1 < nz) { const c = boulder[idx + sxy]; if (da || (c !== 0 && detach[c] === 1)) bonds[idx] |= 4; }
        }
      }
    }
    // 5) Rozpad z odrzutem (wolniej niż monolit — energia idzie w zgniatanie porów).
    const vent = quatRotate(body.q, dep.vx, dep.vy, dep.vz, [0, 0, 0]);
    const kick = (piece, isRemainder) => this._blastKick(piece, isRemainder, x, y, z, E, res.rc, rs, mm, vent, body, region, rng, rc.blast, rc.blastFlatten);
    const split = this._splitNow(body, kick, region);
    res.bodies = split.bodies;
    res.pebbles = split.pebbles;
    res.dust = split.dust;
    res.boulders = detached;
    if (split.dust > 0) addYield(out, body.oreRes, 0, 0, split.dust);
    this.events.push({
      kind: 'blast', outcome: 'breach', x, y, z, energy: E, rc: res.rc, rf: rs, body, rubble: true,
      pieces: split.bodies.length + split.pebbles.length, coreChunks: 0, boulders: detached
    });
    this.stats.lastBlastMs = nowMs() - t0;
    return res;
  }

  // Zmiażdżenie: skała w promieniu rc, komórki rdzenia w promieniu rcCore (metal mniej).
  _crush(body, lx, ly, lz, rc, out, rcCore = rc) {
    const cs = body.cs;
    const { nx, ny, nz, fill, ore, coreFill } = body;
    const rMax = Math.max(rc, rcCore);
    const i0 = Math.max(0, Math.floor((lx - rMax - body.gx) / cs)), i1 = Math.min(nx - 1, Math.ceil((lx + rMax - body.gx) / cs));
    const j0 = Math.max(0, Math.floor((ly - rMax - body.gy) / cs)), j1 = Math.min(ny - 1, Math.ceil((ly + rMax - body.gy) / cs));
    const k0 = Math.max(0, Math.floor((lz - rMax - body.gz) / cs)), k1 = Math.min(nz - 1, Math.ceil((lz + rMax - body.gz) / cs));
    let lost = 0, oreT = 0, coreT = 0, coreOreT = 0;
    const cm = body.cellMass;
    const R2 = rMax * rMax;
    for (let k = k0; k <= k1; k++) {
      const dz = body.gz + k * cs - lz;
      for (let j = j0; j <= j1; j++) {
        const dy = body.gy + j * cs - ly;
        for (let i = i0; i <= i1; i++) {
          const dx = body.gx + i * cs - lx;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > R2) continue;
          const idx = i + nx * (j + ny * k);
          const f = fill[idx];
          if (f <= 0) continue;
          const R = coreFill[idx] >= 128 ? rcCore : rc;
          if (d2 > R * R) continue;
          // Gładki brzeg krateru: pełne zmiażdżenie w środku, zanik na ostatniej komórce.
          const edge = Math.min(1, (R - Math.sqrt(d2)) / cs);
          const take = f * Math.max(0.35, edge);
          fill[idx] = f - take < 0.02 ? 0 : f - take;
          const tm = take * cm;
          const o = ore[idx] / 255;
          lost += tm;
          oreT += tm * o;
          // Część rdzenia w komórce: cała ruda komórki ponad skałę jest w rdzeniu (rdzeń = 100%).
          const c = coreFill[idx] / 255;
          if (c > 0) { coreT += tm * c; coreOreT += tm * Math.min(c, o); }
        }
      }
    }
    if (lost > 0) body._touch(i0, j0, k0, i1, j1, k1);
    void out;
    return { mass: lost, ore: oreT, coreMass: coreT, coreOre: coreOreT };
  }

  // Żwir ze strefy zmiażdżenia: (1 − drobnica) masy w kilku okruchach lecących
  // od ładunku (ruda zmiażdżonego rdzenia da się jeszcze wyłapać). core = śrut
  // z rdzenia (bryłki metalu, odpryski kryształu) — okruchy z flagą `core`.
  _gravel(body, l, rc, massT, oreT, E, m, rng, core = false) {
    const cfg = this.cfg;
    const n = Math.max(2, Math.min(cfg.gravelMax, Math.round(2 + 2.5 * Math.log2(1 + massT / 3))));
    const out = [];
    const room = cfg.maxPebbles - this.pebbles.length;
    if (room <= 0 || massT <= 0) return out;
    const count = Math.min(n, room);
    const weights = [];
    let wsum = 0;
    for (let i = 0; i < count; i++) { const w = 0.3 + rng() * rng() * 2; weights.push(w); wsum += w; }
    const o = body.origin([0, 0, 0]);
    for (let i = 0; i < count; i++) {
      let dx = rng() * 2 - 1, dy = rng() * 2 - 1, dz = rng() * 2 - 1;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const rr = rc * (0.2 + 0.6 * rng());
      const lw = quatRotate(body.q, l[0] + dx * rr, l[1] + dy * rr, l[2] + dz * rr, [0, 0, 0]);
      const dw = quatRotate(body.q, dx, dy, dz, [0, 0, 0]);
      const mass = (massT * weights[i]) / wsum;
      const vol = mass / (body.material.density * cfg.tonnesPerVolume * (core ? 1 : 1 - body.porosity));
      const speed = Math.min(cfg.blastSpeedMax, cfg.blastSpeed * Math.pow(E, 0.45) * m.blast * (1.2 + 0.6 * rng()));
      const u1 = rng(), u2 = rng(), u3 = rng();
      const s1 = Math.sqrt(1 - u1), s2 = Math.sqrt(u1);
      const spin = (speed / (Math.cbrt(vol) + 40)) * cfg.blastSpin;
      out.push({
        id: this._nextId++, sourceId: body.sourceId, parentId: body.id,
        type: body.type, typeId: body.typeId, oreRes: body.oreRes, oreTypeId: body.oreTypeId,
        core, coreType: core ? coreTypeOf(body) : null,
        p: [o[0] + lw[0], o[1] + lw[1], o[2] + lw[2]],
        v: [body.v[0] + dw[0] * speed, body.v[1] + dw[1] * speed, body.v[2] + dw[2] * speed],
        q: [s1 * Math.sin(2 * Math.PI * u2), s1 * Math.cos(2 * Math.PI * u2), s2 * Math.sin(2 * Math.PI * u3), s2 * Math.cos(2 * Math.PI * u3)],
        w: [(rng() - 0.5) * spin, (rng() - 0.5) * spin, (rng() - 0.5) * spin],
        r: Math.cbrt((3 * vol) / (4 * Math.PI)),
        mass,
        oreMass: (oreT * weights[i]) / wsum,
        shape: Math.floor(rng() * 40),
        seed: rng(),
        grace: cfg.graceTime,
        age: 0,
        alive: true,
        gravel: true,
        sleep: 0,
        asleep: false
      });
    }
    return out;
  }

  // Ziarna brył: próbkowanie rzutkami o zmiennym odstępie (drobno przy ładunku
  // i w kruchym materiale, grubo dalej), tylko wewnątrz skały.
  _fractureSeeds(body, l, rf, m, rng) {
    const cs = body.cs;
    const cfg = this.cfg;
    const minS = cfg.minSeedCells * cs;
    // Rozmiar brył jak w modelu Kuza–Rama: rośnie z zasięgiem strefy, ale gdy
    // strefa jest większa niż skała, nadmiar energii na objętość rozdrabnia
    // (bryły ∝ nadmiar^−0,8) — większy ładunek na małej skale = drobnica.
    if (body.massDirty) body.recomputeMass();
    const ext = body.boundR + Math.hypot(l[0] - body.com[0], l[1] - body.com[1], l[2] - body.com[2]);
    const reach = Math.min(rf, ext);
    const excess = Math.max(1, rf / Math.max(1, ext));
    const s0 = Math.max(minS, (reach * (cfg.seedSpacing[0] - cfg.seedSpacing[1] * m.brittleness)) / Math.pow(excess, 0.8));
    const spacing = (d) => Math.max(minS, s0 * (cfg.seedNear + (1 - cfg.seedNear) * Math.min(1, d / reach)));
    // Oczekiwana liczba: ∫ 4πd² / s(d)³ po kuli zasięgu w skale — z grubsza, próbek 6× więcej.
    let expected = 0;
    for (let t = 0; t < 16; t++) {
      const d = ((t + 0.5) / 16) * reach;
      expected += (4 * Math.PI * d * d * (reach / 16)) / Math.pow(spacing(d), 3);
    }
    const tries = Math.min(12000, Math.max(64, Math.ceil(expected * 6)));
    const seeds = [];
    const cell = Math.max(s0, 2 * cs);
    const hash = new Map();
    const key = (a, b, c) => ((a + 512) * 1024 + (b + 512)) * 1024 + (c + 512);
    // Ziarna tylko w skale — rdzeń dzieli _coreRegions.
    const hasCore = body.coreMaterial !== null;
    for (let n = 0; n < tries && seeds.length < cfg.maxSeeds; n++) {
      const dx = (rng() * 2 - 1) * reach, dy = (rng() * 2 - 1) * reach, dz = (rng() * 2 - 1) * reach;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > reach) continue;
      const px = l[0] + dx, py = l[1] + dy, pz = l[2] + dz;
      if (body.sample(px, py, pz) < 0.5) continue;
      if (hasCore && body.sampleCore(px, py, pz) >= 0.5) continue;
      const sp = spacing(d) * 0.85;
      const ci = Math.floor(px / cell), cj = Math.floor(py / cell), ck = Math.floor(pz / cell);
      let ok = true;
      for (let a = -1; a <= 1 && ok; a++) {
        for (let b = -1; b <= 1 && ok; b++) {
          for (let c = -1; c <= 1 && ok; c++) {
            const list = hash.get(key(ci + a, cj + b, ck + c));
            if (!list) continue;
            for (const si of list) {
              const s = seeds[si];
              const ex = s[0] - px, ey = s[1] - py, ez = s[2] - pz;
              if (ex * ex + ey * ey + ez * ez < sp * sp) { ok = false; break; }
            }
          }
        }
      }
      if (!ok) continue;
      const k = key(ci, cj, ck);
      const list = hash.get(k);
      if (list) list.push(seeds.length); else hash.set(k, [seeds.length]);
      seeds.push([px, py, pz]);
    }
    if (!seeds.length) seeds.push([l[0], l[1], l[2]]);
    seeds.cell = cell;
    seeds.hash = hash;
    seeds.key = key;
    return seeds;
  }

  // Bryła (1..n) dla pełnych komórek strefy spękań; 0 = reszta skały.
  // Łupliwość (kryształ): odległość liczona z przewagą osi łupliwości — płytki.
  _assignRegions(body, l, rf, seeds, m, rng) {
    const n = body.nx * body.ny * body.nz;
    if (!this._scratchRegion || this._scratchRegion.length < n) this._scratchRegion = new Int32Array(n);
    const region = this._scratchRegion;
    region.fill(0, 0, n);
    const cs = body.cs;
    const { nx, ny, nz, fill, coreFill } = body;
    const hasCore = body.coreMaterial !== null;
    let cvx = rng() * 2 - 1, cvy = rng() * 2 - 1, cvz = rng() * 2 - 1;
    const cvl = Math.hypot(cvx, cvy, cvz) || 1;
    cvx /= cvl; cvy /= cvl; cvz /= cvl;
    const clv = m.cleavage * 3;
    const i0 = Math.max(0, Math.floor((l[0] - rf - body.gx) / cs)), i1 = Math.min(nx - 1, Math.ceil((l[0] + rf - body.gx) / cs));
    const j0 = Math.max(0, Math.floor((l[1] - rf - body.gy) / cs)), j1 = Math.min(ny - 1, Math.ceil((l[1] + rf - body.gy) / cs));
    const k0 = Math.max(0, Math.floor((l[2] - rf - body.gz) / cs)), k1 = Math.min(nz - 1, Math.ceil((l[2] + rf - body.gz) / cs));
    const { cell, hash, key } = seeds;
    const R2 = rf * rf;
    const jag = 0.22;
    for (let k = k0; k <= k1; k++) {
      const pz = body.gz + k * cs;
      for (let j = j0; j <= j1; j++) {
        const py = body.gy + j * cs;
        for (let i = i0; i <= i1; i++) {
          const idx = i + nx * (j + ny * k);
          if (fill[idx] < 0.5) continue;
          // Komórki rdzenia dzieli _coreRegions (poza zasięgiem rdzeń zostaje w całości).
          if (hasCore && coreFill[idx] >= 128) continue;
          const px = body.gx + i * cs;
          const ex = px - l[0], ey = py - l[1], ez = pz - l[2];
          if (ex * ex + ey * ey + ez * ez > R2) continue;
          const ci = Math.floor(px / cell), cj = Math.floor(py / cell), ck = Math.floor(pz / cell);
          let best = -1, bd = Infinity;
          for (let a = -1; a <= 1; a++) {
            for (let b = -1; b <= 1; b++) {
              for (let c = -1; c <= 1; c++) {
                const list = hash.get(key(ci + a, cj + b, ck + c));
                if (!list) continue;
                for (const si of list) {
                  const s = seeds[si];
                  const dx = s[0] - px, dy = s[1] - py, dz = s[2] - pz;
                  const dn = dx * cvx + dy * cvy + dz * cvz;
                  let d2 = dx * dx + dy * dy + dz * dz + clv * dn * dn;
                  d2 *= 1 + jag * (hash01(idx, si, 0x3F) - 0.5);
                  if (d2 < bd) { bd = d2; best = si; }
                }
              }
            }
          }
          if (best < 0) {
            // Ziarno dalej niż sąsiedztwo siatki — pełne wyszukiwanie (rzadkie).
            for (let si = 0; si < seeds.length; si++) {
              const s = seeds[si];
              const dx = s[0] - px, dy = s[1] - py, dz = s[2] - pz;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < bd) { bd = d2; best = si; }
            }
          }
          region[idx] = best + 1;
        }
      }
    }
    return region;
  }

  /**
   * Rdzeń w strefie spękań (odległość ładunku od powierzchni rdzenia < rf): komórki
   * rdzenia dostają regiony od `base`. Ciągliwy (metal) → 1 + log2(1 + E_rdzenia /
   * E_pęknięcia) brył (≤ coreMaxChunks; E_pęknięcia = ładunek, który spęka całą bryłę),
   * kruchy → odłamki (Voronoi w rdzeniu z łupliwością rdzenia, ≤ coreMaxShards).
   * Rdzeń poza zasięgiem zostaje w całości (region 0). Zwraca liczbę części.
   */
  _coreRegions(body, l, rf, E, region, base, rng) {
    const cm = body.coreMaterial;
    const c = body.core;
    if (!cm || !c || cm.kind === 'plasma') return 0;
    const cfg = this.cfg;
    const dSurf = Math.max(0, Math.hypot(l[0] - c.x, l[1] - c.y, l[2] - c.z) - c.r);
    if (dSurf >= rf) return 0;
    const shock = E * (1 - dSurf / rf) * (1 - dSurf / rf);
    const x = shock / Math.max(1e-6, chargeForDepth(cm, c.r, cfg));
    const want = cm.brittleness < 0.2
      ? Math.min(cfg.coreMaxChunks, 1 + Math.floor(Math.log2(1 + x)))
      : Math.max(2, Math.min(cfg.coreMaxShards, Math.round(3 + (cfg.coreMaxShards - 3) * cm.brittleness * Math.min(1, x))));
    // Komórki rdzenia w tym ciele (pudełko rdzenia w jego siatce).
    const { nx, ny, nz, cs, fill, coreFill } = body;
    const R = (c.rMax ?? c.r) + cs * 2;
    const i0 = Math.max(0, Math.floor((c.x - R - body.gx) / cs)), i1 = Math.min(nx - 1, Math.ceil((c.x + R - body.gx) / cs));
    const j0 = Math.max(0, Math.floor((c.y - R - body.gy) / cs)), j1 = Math.min(ny - 1, Math.ceil((c.y + R - body.gy) / cs));
    const k0 = Math.max(0, Math.floor((c.z - R - body.gz) / cs)), k1 = Math.min(nz - 1, Math.ceil((c.z + R - body.gz) / cs));
    const cells = this._coreCells;
    cells.length = 0;
    for (let k = k0; k <= k1; k++) {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const idx = i + nx * (j + ny * k);
          if (fill[idx] >= 0.5 && coreFill[idx] >= 128) cells.push(idx);
        }
      }
    }
    if (!cells.length) return 0;
    // Ziarna: losowe komórki rdzenia z odstępem (bryły mniej więcej równe).
    const n = Math.min(want, cells.length);
    const minD = 0.55 * Math.cbrt(cells.length / n) * cs;
    const sx = [], sy = [], sz = [];
    for (let t = 0; t < n * 40 && sx.length < n; t++) {
      const idx = cells[Math.floor(rng() * cells.length)];
      const px = body.gx + (idx % nx) * cs, py = body.gy + (Math.floor(idx / nx) % ny) * cs, pz = body.gz + Math.floor(idx / (nx * ny)) * cs;
      let ok = true;
      for (let s = 0; s < sx.length && ok; s++) {
        const dx = sx[s] - px, dy = sy[s] - py, dz = sz[s] - pz;
        if (dx * dx + dy * dy + dz * dz < minD * minD) ok = false;
      }
      if (ok) { sx.push(px); sy.push(py); sz.push(pz); }
    }
    // Łupliwość rdzenia (kryształ): odległość z przewagą osi łupliwości — płytki i igły.
    let cvx = rng() * 2 - 1, cvy = rng() * 2 - 1, cvz = rng() * 2 - 1;
    const cvl = Math.hypot(cvx, cvy, cvz) || 1;
    cvx /= cvl; cvy /= cvl; cvz /= cvl;
    const clv = cm.cleavage * 3;
    for (let q = 0; q < cells.length; q++) {
      const idx = cells[q];
      const px = body.gx + (idx % nx) * cs, py = body.gy + (Math.floor(idx / nx) % ny) * cs, pz = body.gz + Math.floor(idx / (nx * ny)) * cs;
      let best = 0, bd = Infinity;
      for (let s = 0; s < sx.length; s++) {
        const dx = sx[s] - px, dy = sy[s] - py, dz = sz[s] - pz;
        const dn = dx * cvx + dy * cvy + dz * cvz;
        const d2 = (dx * dx + dy * dy + dz * dz + clv * dn * dn) * (1 + 0.25 * (hash01(idx, s, 0xC0E5) - 0.5));
        if (d2 < bd) { bd = d2; best = s; }
      }
      region[idx] = base + best;
    }
    return sx.length;
  }

  _breakBonds(body, region, m, rng, coreBase = 0, coreParts = 0) {
    void rng;
    const { nx, ny, nz, fill, bonds, coreFill } = body;
    const hasCore = body.coreMaterial !== null;
    const pEdge = 0.2 + 0.8 * m.brittleness;
    const pCore = this.cfg.coreEdgeBreak;
    const sxy = nx * ny;
    // Odsłonięcie części rdzenia: ułamek sąsiadów-skały w strefie spękań. Bryła, którą
    // spękana skała otacza w większości, wypada z gniazda w całości (wiązania z resztą
    // skały też pękają — odrzut prowadzi ją ku wylotowi krateru); mniej odsłonięta
    // zostaje w skale (z nienaruszoną pęka z szansą coreEdgeBreak).
    let free = null;
    if (hasCore && coreParts > 0) {
      const cracked = this._coreCracked || (this._coreCracked = new Float64Array(64));
      const intact = this._coreIntact || (this._coreIntact = new Float64Array(64));
      cracked.fill(0); intact.fill(0);
      const cells = this._coreCells;
      for (let q = 0; q < cells.length; q++) {
        const idx = cells[q];
        const part = region[idx] - coreBase;
        if (part < 0 || part >= 64) continue;
        const i = idx % nx, j = ((idx / nx) | 0) % ny, k = (idx / sxy) | 0;
        for (let a = 0; a < 6; a++) {
          let nb = -1;
          if (a === 0) { if (i + 1 < nx) nb = idx + 1; }
          else if (a === 1) { if (i > 0) nb = idx - 1; }
          else if (a === 2) { if (j + 1 < ny) nb = idx + nx; }
          else if (a === 3) { if (j > 0) nb = idx - nx; }
          else if (a === 4) { if (k + 1 < nz) nb = idx + sxy; }
          else if (k > 0) nb = idx - sxy;
          if (nb < 0 || fill[nb] < 0.5 || coreFill[nb] >= 128) continue;
          if (region[nb] > 0) cracked[part]++; else intact[part]++;
        }
      }
      free = this._coreFree || (this._coreFree = new Uint8Array(64));
      for (let p = 0; p < 64; p++) free[p] = cracked[p] >= intact[p] ? 1 : 0;
    }
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const idx = i + nx * (j + ny * k);
          if (fill[idx] < 0.5) continue;
          const ra = region[idx];
          // +x, +y, +z
          for (let a = 0; a < 3; a++) {
            let nb;
            if (a === 0) { if (i + 1 >= nx) continue; nb = idx + 1; }
            else if (a === 1) { if (j + 1 >= ny) continue; nb = idx + nx; }
            else { if (k + 1 >= nz) continue; nb = idx + sxy; }
            if (fill[nb] < 0.5) continue;
            const rb = region[nb];
            if (ra === rb) continue;
            const ca = hasCore && coreFill[idx] >= 128;
            const cb = hasCore && coreFill[nb] >= 128;
            if (ca !== cb) {
              // Rdzeń–skała: rdzeń w strefie odpada od spękanej skały zawsze, od nienaruszonej
              // z szansą coreEdgeBreak; nienaruszony rdzeń przy spękanej skale — jak brzeg strefy.
              const rCore = ca ? ra : rb, rRock = ca ? rb : ra;
              const loose = free !== null && rCore >= coreBase && free[rCore - coreBase] === 1;
              const p = rCore > 0 ? (rRock > 0 || loose ? 1 : pCore) : pEdge;
              if (p >= 1 || hash01(idx, a, body.id, 0xC0ED) < p) bonds[idx] |= (1 << a);
            } else if (ra > 0 && rb > 0) bonds[idx] |= (1 << a);
            else if (hash01(idx, a, body.id, 0xED6E) < pEdge) bonds[idx] |= (1 << a);
          }
        }
      }
    }
  }

  _blastKick(piece, isRemainder, x, y, z, E, rc, rf, m, vent, parent, region, rng, scale = 1, flatten = 0) {
    const cfg = this.cfg;
    piece.asleep = false;
    piece.sleep = 0;
    let dx = piece.p[0] - x, dy = piece.p[1] - y, dz = piece.p[2] - z;
    let d = Math.hypot(dx, dy, dz);
    if (d < 1e-6) { dx = vent[0]; dy = vent[1]; dz = vent[2]; d = 1; }
    dx /= d; dy /= d; dz /= d;
    if (!isRemainder) {
      // Odłam za resztą skały (pełne komórki strefy 0 na drodze) leci w stronę wylotu.
      if (this._blocked(parent, piece.p, dx, dy, dz, region)) {
        dx += vent[0] * 1.6; dy += vent[1] * 1.6; dz += vent[2] * 1.6;
        const l = Math.hypot(dx, dy, dz) || 1;
        dx /= l; dy /= l; dz /= l;
      }
    }
    // Rozrzut kierunku.
    dx += (rng() - 0.5) * 0.4; dy += (rng() - 0.5) * 0.4; dz += (rng() - 0.5) * 0.4;
    const ll = Math.hypot(dx, dy, dz) || 1;
    dx /= ll; dy /= ll; dz /= ll;
    if (flatten > 0) {
      // Rumowisko: wyrzut z krateru stożkiem na boki — w płaszczyźnie gry, od ładunku (pionowy
      // ruch zjadał strop warstwy skał i kupa wyglądała na nietkniętą).
      let hx = piece.p[0] - x, hy = piece.p[1] - y;
      let hl = Math.sqrt(hx * hx + hy * hy);
      if (hl < 1e-6) { const a = rng() * 6.2831853; hx = Math.cos(a); hy = Math.sin(a); hl = 1; }
      dx = dx * (1 - flatten) + (hx / hl) * flatten;
      dy = dy * (1 - flatten) + (hy / hl) * flatten;
      dz *= 1 - flatten;
      const l2 = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= l2; dy /= l2; dz /= l2;
    }
    const near = Math.min(1.6, Math.max(0.3, rf / (d + rc)));
    const massK = Math.pow(Math.max(1, piece.mass) / 200, -0.12);
    // Kawałek rdzenia leci z rozrzutem materiału rdzenia (bryła metalu wolniej, odłamki kryształu szybciej).
    const blastK = parent.coreMaterial !== null && isCorePiece(piece) ? parent.coreMaterial.blast : m.blast;
    let speed = cfg.blastSpeed * Math.pow(E, 0.45) * blastK * near * massK;
    if (isRemainder) speed *= 0.12;
    speed = Math.min(cfg.blastSpeedMax, speed * scale);
    piece.v[0] += dx * speed; piece.v[1] += dy * speed; piece.v[2] += dz * speed;
    // Obrót wokół osi prostopadłej do kierunku lotu.
    let ax = rng() - 0.5, ay = rng() - 0.5, az = rng() - 0.5;
    const dp = ax * dx + ay * dy + az * dz;
    ax -= dp * dx; ay -= dp * dy; az -= dp * dz;
    const al = Math.hypot(ax, ay, az) || 1;
    const spin = (speed / ((piece.boundR || piece.r || 50) + 40)) * cfg.blastSpin * (0.3 + 0.7 * rng()) * (isRemainder ? 0.2 : 1);
    piece.w[0] += (ax / al) * spin; piece.w[1] += (ay / al) * spin; piece.w[2] += (az / al) * spin;
  }

  // Czy odcinek od środka odłamu wzdłuż kierunku przechodzi przez resztę skały (strefa 0)?
  _blocked(parent, p, dx, dy, dz, region) {
    if (!region) return false;
    const l = parent.worldToLocal(p[0], p[1], p[2], _t3);
    const ld = quatRotateInv(parent.q, dx, dy, dz, _t4);
    const cs = parent.cs;
    const { nx, ny, nz, fill } = parent;
    const maxT = parent.boundR * 2;
    for (let t = cs; t < maxT; t += cs * 0.75) {
      const i = Math.round((l[0] + ld[0] * t - parent.gx) / cs);
      const j = Math.round((l[1] + ld[1] * t - parent.gy) / cs);
      const k = Math.round((l[2] + ld[2] * t - parent.gz) / cs);
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return false;
      const idx = i + nx * (j + ny * k);
      if (fill[idx] >= 0.5 && region[idx] === 0) return true;
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // Spójność i rozpad

  _label(body) {
    const t0 = nowMs();
    const { nx, ny, nz, fill, bonds, coreFill } = body;
    const n = nx * ny * nz;
    if (!this._scratchLabels || this._scratchLabels.length < n) this._scratchLabels = new Int32Array(n);
    if (!this._queue || this._queue.length < n) this._queue = new Int32Array(n);
    const labels = this._scratchLabels;
    labels.fill(0, 0, n);
    const queue = this._queue;
    const comps = [];
    const sxy = nx * ny;
    let next = 1;
    for (let start = 0; start < n; start++) {
      if (fill[start] < 0.5 || labels[start]) continue;
      const label = next++;
      let head = 0, tail = 0;
      queue[tail++] = start;
      labels[start] = label;
      let count = 0, fillSum = 0, oreSum = 0, coreSum = 0;
      let i0 = nx, j0 = ny, k0 = nz, i1 = -1, j1 = -1, k1 = -1;
      let hasRemainder = false;
      while (head < tail) {
        const idx = queue[head++];
        const i = idx % nx, j = ((idx / nx) | 0) % ny, k = (idx / sxy) | 0;
        count++;
        fillSum += fill[idx];
        oreSum += fill[idx] * body.ore[idx];
        coreSum += fill[idx] * coreFill[idx];
        if (this._scratchRegion && this._regionActive && this._scratchRegion[idx] === 0) hasRemainder = true;
        if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; if (k < k0) k0 = k; if (k > k1) k1 = k;
        const b = bonds[idx];
        if (i + 1 < nx && !(b & 1)) { const q = idx + 1; if (!labels[q] && fill[q] >= 0.5) { labels[q] = label; queue[tail++] = q; } }
        if (i > 0 && !(bonds[idx - 1] & 1)) { const q = idx - 1; if (!labels[q] && fill[q] >= 0.5) { labels[q] = label; queue[tail++] = q; } }
        if (j + 1 < ny && !(b & 2)) { const q = idx + nx; if (!labels[q] && fill[q] >= 0.5) { labels[q] = label; queue[tail++] = q; } }
        if (j > 0 && !(bonds[idx - nx] & 2)) { const q = idx - nx; if (!labels[q] && fill[q] >= 0.5) { labels[q] = label; queue[tail++] = q; } }
        if (k + 1 < nz && !(b & 4)) { const q = idx + sxy; if (!labels[q] && fill[q] >= 0.5) { labels[q] = label; queue[tail++] = q; } }
        if (k > 0 && !(bonds[idx - sxy] & 4)) { const q = idx - sxy; if (!labels[q] && fill[q] >= 0.5) { labels[q] = label; queue[tail++] = q; } }
      }
      comps.push({ label, count, fillSum, oreSum, coreSum, i0, j0, k0, i1, j1, k1, hasRemainder });
    }
    // Komórki brzegu (0 < fill < 0,5): do składowej pełnego sąsiada (gładka powierzchnia).
    if (comps.length > 1) {
      for (let pass = 0; pass < 2; pass++) {
        for (let idx = 0; idx < n; idx++) {
          const f = fill[idx];
          if (f <= 0 || f >= 0.5 || labels[idx]) continue;
          const i = idx % nx, j = ((idx / nx) | 0) % ny, k = (idx / sxy) | 0;
          // Tylko sąsiedzi przypisani w POPRZEDNICH przejściach (> 0): jedna warstwa na przejście.
          let lab = 0;
          if (i + 1 < nx && labels[idx + 1] > 0) lab = labels[idx + 1];
          else if (i > 0 && labels[idx - 1] > 0) lab = labels[idx - 1];
          else if (j + 1 < ny && labels[idx + nx] > 0) lab = labels[idx + nx];
          else if (j > 0 && labels[idx - nx] > 0) lab = labels[idx - nx];
          else if (k + 1 < nz && labels[idx + sxy] > 0) lab = labels[idx + sxy];
          else if (k > 0 && labels[idx - sxy] > 0) lab = labels[idx - sxy];
          if (lab) {
            labels[idx] = -lab;
            const c = comps[lab - 1];
            c.fillSum += f;
            c.oreSum += f * body.ore[idx];
            c.coreSum += f * coreFill[idx];
          }
        }
        // Druga warstwa brzegu widzi pierwszą (znak ujemny = przypisana w tym przejściu).
        for (let idx = 0; idx < n; idx++) if (labels[idx] < 0) labels[idx] = -labels[idx];
      }
    }
    comps.sort((a, b) => b.fillSum - a.fillSum);
    this.stats.lastLabelMs = nowMs() - t0;
    return { labels, comps };
  }

  /**
   * Rozpad ciała na składowe spójne: największa zostaje w ciele, reszta →
   * odłamy (nowe ciała), okruchy albo pył. kick(piece, isRemainder) dokłada
   * prędkość (wybuch). Zwraca { bodies, pebbles, dust }.
   */
  _splitNow(body, kick = null, region = null, opts = null) {
    const cfg = this.cfg;
    const vaporizeBelow = opts?.vaporizeBelow ?? 0;
    const sink = opts?.sink ?? null;
    this._regionActive = !!region;
    const { labels, comps } = this._label(body);
    this._regionActive = false;
    body.removedSinceCheck = 0;
    body.splitDirty = false;
    const out = { bodies: [], pebbles: [], dust: 0 };
    if (comps.length === 0) {
      // Nic pełnego nie zostało (np. wszystko zmiażdżone): resztki brzegu to pył.
      let rest = 0;
      for (let i = 0; i < body.fill.length; i++) { rest += body.fill[i]; body.fill[i] = 0; }
      out.dust = rest * body.cellMass;
      body.recomputeMass();
      body.alive = false;
      this.bodies.splice(this.bodies.indexOf(body), 1);
      return out;
    }
    if (comps.length === 1) {
      if (kick && region) kick(body, comps[0].hasRemainder);
      return out;
    }
    const keep = comps[0];
    if (body.massDirty) body.recomputeMass();
    const parentV = body.v.slice();
    const parentW = body.w.slice();
    const parentCom = body.com.slice();
    for (let c = 1; c < comps.length; c++) {
      const comp = comps[c];
      if (comp.count < vaporizeBelow) {
        // Urobek (np. laser): ruda i skała płonna do licznika kopiącego.
        const m = comp.fillSum * body.cellMass;
        const o = (comp.oreSum / 255) * body.cellMass;
        addYield(sink, body.oreRes, o, m - o);
        out.collected = (out.collected || 0) + m;
        this._clearComponent(body, labels, comp);
        continue;
      }
      // Składowe od największej: bryły z siatką (limit na rozpad i w ogóle), reszta → okruchy.
      if (comp.count >= cfg.pebbleMaxCells && out.bodies.length < cfg.maxNewBodies
        && this.bodies.length + out.bodies.length < cfg.maxBodies) {
        const piece = this._extractBody(body, labels, comp, parentV, parentW, parentCom);
        out.bodies.push(piece);
      } else if (comp.fillSum >= cfg.dustFill && this.pebbles.length + out.pebbles.length < cfg.maxPebbles) {
        out.pebbles.push(this._extractPebble(body, labels, comp, parentV, parentW, parentCom));
      } else {
        out.dust += comp.fillSum * body.cellMass;
        this._clearComponent(body, labels, comp);
      }
    }
    body.recomputeMass();
    body._touch(keep.i0, keep.j0, keep.k0, keep.i1, keep.j1, keep.k1);
    body.version++;
    if (kick) {
      kick(body, keep.hasRemainder || !region);
      for (const b of out.bodies) kick(b, false);
      for (const p of out.pebbles) kick(p, false);
    }
    for (const b of out.bodies) { b.grace = cfg.graceTime; this.bodies.push(b); }
    for (const p of out.pebbles) { p.grace = cfg.graceTime; this.pebbles.push(p); }
    body.grace = cfg.graceTime;
    this.stats.splits++;
    this.stats.bodies = this.bodies.length;
    this.stats.pebbles = this.pebbles.length;
    if (out.bodies.length || out.pebbles.length) this.events.push({ kind: 'split', body, pieces: out.bodies.length + out.pebbles.length });
    return out;
  }

  _clearComponent(body, labels, comp) {
    const { nx, ny } = body;
    for (let k = comp.k0 - 1; k <= comp.k1 + 1; k++) {
      if (k < 0 || k >= body.nz) continue;
      for (let j = comp.j0 - 1; j <= comp.j1 + 1; j++) {
        if (j < 0 || j >= ny) continue;
        for (let i = comp.i0 - 1; i <= comp.i1 + 1; i++) {
          if (i < 0 || i >= nx) continue;
          const idx = i + nx * (j + ny * k);
          if (labels[idx] === comp.label) { body.fill[idx] = 0; body.ore[idx] = 0; body.bonds[idx] = 0; body.coreFill[idx] = 0; }
        }
      }
    }
  }

  _extractBody(parent, labels, comp, parentV, parentW, parentCom) {
    const m = 2;
    const i0 = Math.max(0, comp.i0 - m), j0 = Math.max(0, comp.j0 - m), k0 = Math.max(0, comp.k0 - m);
    const i1 = Math.min(parent.nx - 1, comp.i1 + m), j1 = Math.min(parent.ny - 1, comp.j1 + m), k1 = Math.min(parent.nz - 1, comp.k1 + m);
    const nx = i1 - i0 + 1, ny = j1 - j0 + 1, nz = k1 - k0 + 1;
    const n = nx * ny * nz;
    const fill = new Float32Array(n);
    const ore = new Uint8Array(n);
    const bonds = new Uint8Array(n);
    const orig = new Uint8Array(n);
    const coreFill = new Uint8Array(n);
    // Rumowisko: id głazów całego wycinka (pamięć budowy — render widzi, że ściana
    // odłamu to dawna granica głazu, nie świeży przełom).
    const boulder = parent.boulder ? new Uint8Array(n) : null;
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const src = (i + i0) + parent.nx * ((j + j0) + parent.ny * (k + k0));
          const dst = i + nx * (j + ny * k);
          // Pierwotne zapełnienie całego wycinka (też komórek innych odłamów):
          // powierzchnia pęknięcia to ściana „wycięta” (orig > fill), nie brzeg skały.
          orig[dst] = parent.orig[src];
          if (boulder) boulder[dst] = parent.boulder[src];
          if (labels[src] !== comp.label) continue;
          fill[dst] = parent.fill[src];
          ore[dst] = parent.ore[src];
          bonds[dst] = parent.bonds[src];
          coreFill[dst] = parent.coreFill[src];
          parent.fill[src] = 0; parent.ore[src] = 0; parent.bonds[src] = 0; parent.coreFill[src] = 0;
        }
      }
    }
    const piece = new RockBody({
      id: this._nextId++, sourceId: parent.sourceId, generation: parent.generation + 1, parentId: parent.id, viewZ: parent.viewZ,
      type: parent.type, material: parent.material, oreTypeId: parent.oreTypeId, shape: parent.shape, seed: parent.seed,
      r: parent.r, sx: parent.sx, sy: parent.sy, sz: parent.sz, sunT: parent.sunT,
      cs: parent.cs, nx, ny, nz,
      gx: parent.gx + i0 * parent.cs, gy: parent.gy + j0 * parent.cs, gz: parent.gz + k0 * parent.cs,
      fill, ore, bonds, orig, coreFill, coreMaterial: parent.coreMaterial, coreReleased: parent.coreReleased,
      core: parent.core, q: parent.q, w: parentW, damage: parent.damage,
      boulder, rubble: parent.rubble, porosity: parent.porosity,
      tonnesPerVolume: this.cfg.tonnesPerVolume
    });
    // Ten sam układ skały co rodzic: p = początek rodzica + R · com (po przeliczeniu).
    // Rodzic przelicza masę dopiero po wszystkich odłamach — początek z parentCom.
    quatRotate(parent.q, parentCom[0], parentCom[1], parentCom[2], _t2);
    const ox = parent.p[0] - _t2[0], oy = parent.p[1] - _t2[1], oz = parent.p[2] - _t2[2];
    piece.p[0] = ox; piece.p[1] = oy; piece.p[2] = oz;
    piece.com[0] = 0; piece.com[1] = 0; piece.com[2] = 0;
    piece.v[0] = parentV[0]; piece.v[1] = parentV[1]; piece.v[2] = parentV[2];
    piece.w[0] = 0; piece.w[1] = 0; piece.w[2] = 0;
    piece.recomputeMass();
    // Prędkość punktu rodzica (ruch + obrót wokół środka masy rodzica) w środku odłamu.
    const rx = piece.p[0] - parent.p[0], ry = piece.p[1] - parent.p[1], rz = piece.p[2] - parent.p[2];
    piece.v[0] = parentV[0] + parentW[1] * rz - parentW[2] * ry;
    piece.v[1] = parentV[1] + parentW[2] * rx - parentW[0] * rz;
    piece.v[2] = parentV[2] + parentW[0] * ry - parentW[1] * rx;
    piece.w[0] = parentW[0]; piece.w[1] = parentW[1]; piece.w[2] = parentW[2];
    return piece;
  }

  _extractPebble(parent, labels, comp, parentV, parentW, parentCom) {
    let m = 0, mo = 0, mc = 0, cx = 0, cy = 0, cz = 0, mb = 0;
    const cs = parent.cs;
    const { nx, ny } = parent;
    const bl = parent.boulder;
    for (let k = comp.k0 - 1; k <= comp.k1 + 1; k++) {
      if (k < 0 || k >= parent.nz) continue;
      for (let j = comp.j0 - 1; j <= comp.j1 + 1; j++) {
        if (j < 0 || j >= ny) continue;
        for (let i = comp.i0 - 1; i <= comp.i1 + 1; i++) {
          if (i < 0 || i >= nx) continue;
          const idx = i + nx * (j + ny * k);
          if (labels[idx] !== comp.label) continue;
          const f = parent.fill[idx];
          m += f; mo += f * parent.ore[idx] / 255; mc += f * parent.coreFill[idx] / 255;
          if (bl !== null && bl[idx] !== 0) mb += f;
          cx += f * (parent.gx + i * cs); cy += f * (parent.gy + j * cs); cz += f * (parent.gz + k * cs);
          parent.fill[idx] = 0; parent.ore[idx] = 0; parent.bonds[idx] = 0; parent.coreFill[idx] = 0;
        }
      }
    }
    // Okruch z rdzenia (w przewadze): kawałek bryły metalu / odłamek kryształu — render rysuje
    // go materiałem rdzenia, nie jak skałę.
    const core = parent.coreMaterial !== null && mc >= 0.5 * m;
    cx /= m; cy /= m; cz /= m;
    quatRotate(parent.q, parentCom[0], parentCom[1], parentCom[2], _t2);
    const ox = parent.p[0] - _t2[0], oy = parent.p[1] - _t2[1], oz = parent.p[2] - _t2[2];
    const wc = quatRotate(parent.q, cx, cy, cz, [0, 0, 0]);
    const px = ox + wc[0], py = oy + wc[1], pz = oz + wc[2];
    const rx = px - parent.p[0], ry = py - parent.p[1], rz = pz - parent.p[2];
    const vol = m * cs * cs * cs;
    const rng = mulberry32(hash32(parent.id, comp.label, 0x9EB));
    // Orientacja okruchu: dowolna (rysowany kształtem z banku).
    const u1 = rng(), u2 = rng(), u3 = rng();
    const s1 = Math.sqrt(1 - u1), s2 = Math.sqrt(u1);
    const peb = {
      id: this._nextId++, sourceId: parent.sourceId, parentId: parent.id,
      type: parent.type, typeId: parent.typeId, oreRes: parent.oreRes, oreTypeId: parent.oreTypeId,
      core, coreType: core ? coreTypeOf(parent) : null,
      p: [px, py, pz],
      v: [parentV[0] + parentW[1] * rz - parentW[2] * ry, parentV[1] + parentW[2] * rx - parentW[0] * rz, parentV[2] + parentW[0] * ry - parentW[1] * rx],
      q: [s1 * Math.sin(2 * Math.PI * u2), s1 * Math.cos(2 * Math.PI * u2), s2 * Math.sin(2 * Math.PI * u3), s2 * Math.cos(2 * Math.PI * u3)],
      w: [0, 0, 0],
      r: Math.cbrt((3 * vol) / (4 * Math.PI)),
      mass: m * parent.cellMass,
      oreMass: mo * parent.cellMass,
      // Głaz z rumowiska (w przewadze komórki głazu, nie regolit): obły, zwietrzały — render
      // rysuje go bryłą (gra: rodzina „bryła” banku; demo: rodzina okruchów BOULDER).
      shape: bl !== null && mb >= 0.6 * m
        ? FAMILY.potato * SHAPE_VARIANTS + Math.floor(rng() * SHAPE_VARIANTS)
        : Math.floor(rng() * 40),
      seed: rng(),
      boulder: bl !== null && mb >= 0.6 * m,
      grace: 0,
      age: 0,
      alive: true,
      gravel: false,
      sleep: 0,
      asleep: false
    };
    return peb;
  }

  // -------------------------------------------------------------------------
  // Ruch, zderzenia, zbieranie

  /** Krok symulacji: masa po kopaniu, rozpady po cięciu, ruch, zderzenia. */
  step(dt) {
    if (!(dt > 0)) return;
    const cfg = this.cfg;
    this.time += dt;
    // Kopia listy tylko przy rozpadzie do sprawdzenia (rozpad dopisuje i usuwa ciała);
    // sprawdzenie ciała najczęściej co splitCheckInterval (etykietowanie całej siatki).
    const every = cfg.splitCheckInterval || 0;
    let splitPending = false;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.splitDirty && this.time - b._lastSplitAt >= every) { splitPending = true; break; }
    }
    if (splitPending) {
      for (const b of this.bodies.slice()) {
        if (b.splitDirty && b.alive && this.time - b._lastSplitAt >= every) {
          b._lastSplitAt = this.time;
          if (b.massDirty) b.recomputeMass();
          // Drobinki odłupane laserem (mniejsze niż 3 okruchy) zbierają drony — do urobku kopania.
          this._splitNow(b, null, null, { vaporizeBelow: this.cfg.pebbleMaxCells * 3, sink: b.digOut || null });
        }
      }
    }
    const lin = Math.exp(-cfg.linearDamping * dt);
    const ang = Math.exp(-cfg.angularDamping * dt);
    // Skała zakotwiczona (platforma wydobywcza trzyma ją w miejscu): ruch i obrót gasną.
    const hold = Math.exp(-cfg.anchorDamping * dt);
    this._contactDamp = Math.exp(-(cfg.contactSpin || 0) * dt);
    const massEvery = cfg.massRecomputeInterval || 0;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.massDirty && this.time - b._massAt >= massEvery) { b.recomputeMass(); b._massAt = this.time; }
      b.age += dt;
      if (b.grace > 0) b.grace -= dt;
      if (b.asleep) continue;
      b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt;
      quatIntegrate(b.q, b.w[0], b.w[1], b.w[2], dt);
      const kl = b.anchored ? hold : (b.generation > 0 || b.age > 0.5 ? lin : 1);
      const ka = b.anchored ? hold : (b.generation > 0 ? ang : 1);
      b.v[0] *= kl; b.v[1] *= kl; b.v[2] *= kl;
      b.w[0] *= ka; b.w[1] *= ka; b.w[2] *= ka;
      this._layerBounds(b.p, b.v, b.boundR * 0.7);
      this._sleepCheck(b, dt);
    }
    for (let i = 0; i < this.pebbles.length; i++) {
      const p = this.pebbles[i];
      p.age += dt;
      if (p.grace > 0) p.grace -= dt;
      if (p.asleep) continue;
      p.p[0] += p.v[0] * dt; p.p[1] += p.v[1] * dt; p.p[2] += p.v[2] * dt;
      quatIntegrate(p.q, p.w[0], p.w[1], p.w[2], dt);
      p.v[0] *= lin; p.v[1] *= lin; p.v[2] *= lin;
      p.w[0] *= ang; p.w[1] *= ang; p.w[2] *= ang;
      this._layerBounds(p.p, p.v, p.r);
      this._sleepCheck(p, dt);
    }
    this._collide();
    // Pioruny kuliste na końcu kroku: wyładowanie może rozsadzić skałę (nowe ciała).
    this._stepBalls(dt);
  }

  // Spoczynek przez sleepTime → uśpienie (bez ruchu; zderzenia śpiących ze sobą pomijane).
  _sleepCheck(o, dt) {
    const cfg = this.cfg;
    const v2 = o.v[0] * o.v[0] + o.v[1] * o.v[1] + o.v[2] * o.v[2];
    const w2 = o.w[0] * o.w[0] + o.w[1] * o.w[1] + o.w[2] * o.w[2];
    if (v2 < cfg.sleepSpeed * cfg.sleepSpeed && w2 < cfg.sleepSpin * cfg.sleepSpin) {
      o.sleep += dt;
      if (o.sleep >= cfg.sleepTime) {
        o.asleep = true;
        o.v[0] = 0; o.v[1] = 0; o.v[2] = 0;
        o.w[0] = 0; o.w[1] = 0; o.w[2] = 0;
      }
    } else {
      o.sleep = 0;
    }
  }

  /** Budzi ciało albo okruch (kod gry, który sam rusza obiektem). */
  wake(o) {
    if (!o) return;
    o.asleep = false;
    o.sleep = 0;
  }

  _layerBounds(p, v, r) {
    const cfg = this.cfg;
    const top = p[2] + r;
    if (top > cfg.layerTop) {
      p[2] -= top - cfg.layerTop;
      if (v[2] > 0) v[2] = -v[2] * cfg.restitution;
    }
    if (p[2] - r < cfg.layerFloor) {
      p[2] = cfg.layerFloor + r;
      if (v[2] < 0) v[2] = -v[2] * cfg.restitution;
    }
  }

  _collide() {
    const cfg = this.cfg;
    const B = this.bodies;
    const P = this.pebbles;
    // Ciało–ciało: punkty powierzchni lżejszego w polu cięższego.
    for (let a = 0; a < B.length; a++) {
      const A = B[a];
      for (let c = a + 1; c < B.length; c++) {
        const C = B[c];
        if (A.grace > 0 || C.grace > 0) continue;
        if (A.asleep && C.asleep) continue;
        const dx = C.p[0] - A.p[0], dy = C.p[1] - A.p[1], dz = C.p[2] - A.p[2];
        const R = A.boundR + C.boundR;
        if (dx * dx + dy * dy + dz * dz > R * R) continue;
        if (A.mass < C.mass) this._bodyContact(A, C, cfg);
        else this._bodyContact(C, A, cfg);
      }
    }
    // Okruch–ciało: środek okruchu w polu ciała.
    for (let pi = 0; pi < P.length; pi++) {
      const p = P[pi];
      if (p.grace > 0) continue;
      for (let bi = 0; bi < B.length; bi++) {
        const b = B[bi];
        if (p.asleep && b.asleep) continue;
        const dx = p.p[0] - b.p[0], dy = p.p[1] - b.p[1], dz = p.p[2] - b.p[2];
        const R = b.boundR + p.r;
        if (dx * dx + dy * dy + dz * dz > R * R) continue;
        const l = b.worldToLocal(p.p[0], p.p[1], p.p[2], _t3);
        const f = b.sample(l[0], l[1], l[2]);
        if (f < 0.3) continue;
        const g = b.gradient(l[0], l[1], l[2], _t4);
        const gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]);
        if (gl < 1e-6) continue;
        const nw = quatRotate(b.q, -g[0] / gl, -g[1] / gl, -g[2] / gl, _n0);
        const depth = (f - 0.3) * b.cs + p.r * 0.3;
        this._resolve(p, b, nw, depth, cfg.restitution);
        this._contactSpin(p);
      }
    }
    // Okruch–okruch: kule. Zamiatanie wzdłuż x — okruchy posortowane po x przez
    // wstawianie w miejscu (między krokami lista jest prawie posortowana: O(n) zamiast
    // O(n²) par przy 500 okruchach po kilku wybuchach).
    let maxR = 0;
    for (let i = 0; i < P.length; i++) {
      const q = P[i];
      if (q.r > maxR) maxR = q.r;
      const x = q.p[0];
      let j = i - 1;
      while (j >= 0 && P[j].p[0] > x) { P[j + 1] = P[j]; j--; }
      P[j + 1] = q;
    }
    for (let a = 0; a < P.length; a++) {
      const A = P[a];
      if (A.grace > 0) continue;
      const reach = (A.r + maxR) * 0.85;
      const ax = A.p[0];
      for (let c = a + 1; c < P.length; c++) {
        const C = P[c];
        const dx = C.p[0] - ax;
        if (dx > reach) break;
        if (C.grace > 0 || (A.asleep && C.asleep)) continue;
        const dy = C.p[1] - A.p[1], dz = C.p[2] - A.p[2];
        const R = (A.r + C.r) * 0.85;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > R * R || d2 < 1e-9) continue;
        const d = Math.sqrt(d2);
        _n0[0] = dx / d; _n0[1] = dy / d; _n0[2] = dz / d;
        this._resolve(C, A, _n0, R - d, cfg.restitution);
        this._contactSpin(A);
        this._contactSpin(C);
      }
    }
  }

  _bodyContact(light, heavy, cfg) {
    const pts = light.surfacePoints();
    let nx = 0, ny = 0, nz = 0, depth = 0, hits = 0;
    const w = _t1;
    for (let s = 0; s < pts.length; s += 3) {
      light.localToWorld(pts[s], pts[s + 1], pts[s + 2], w);
      const l = heavy.worldToLocal(w[0], w[1], w[2], _t3);
      const f = heavy.sample(l[0], l[1], l[2]);
      if (f < 0.5) continue;
      const g = heavy.gradient(l[0], l[1], l[2], _t4);
      const gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]);
      if (gl < 1e-6) continue;
      const nwv = quatRotate(heavy.q, -g[0] / gl, -g[1] / gl, -g[2] / gl, _t2);
      nx += nwv[0]; ny += nwv[1]; nz += nwv[2];
      depth = Math.max(depth, (f - 0.5) * heavy.cs + heavy.cs * 0.25);
      hits++;
    }
    if (!hits) return;
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (nl < 1e-9) return;
    _n0[0] = nx / nl; _n0[1] = ny / nl; _n0[2] = nz / nl;
    this._resolve(light, heavy, _n0, depth, cfg.restitution);
    this._contactSpin(light);
    this._contactSpin(heavy);
  }

  // Tarcie w styku: obrót czuwającego obiektu gaśnie (contactSpin).
  _contactSpin(o) {
    if (o.asleep) return;
    const k = this._contactDamp ?? 1;
    o.w[0] *= k; o.w[1] *= k; o.w[2] *= k;
  }

  // Rozsunięcie i impuls wzdłuż normalnej n (od b do a). Śpiący obiekt przy spoczynkowym
  // styku działa jak nieruchomy (rozsuwa się tylko czuwający); budzi go dopiero uderzenie.
  _resolve(a, b, n, depth, e) {
    let ima = a.mass > 0 ? 1 / a.mass : 0;
    let imb = b.mass > 0 ? 1 / b.mass : 0;
    if (a.asleep || b.asleep) {
      const rv0 = (a.v[0] - b.v[0]) * n[0] + (a.v[1] - b.v[1]) * n[1] + (a.v[2] - b.v[2]) * n[2];
      if (rv0 < -2 * this.cfg.sleepSpeed) {
        a.asleep = false; a.sleep = 0;
        b.asleep = false; b.sleep = 0;
      } else {
        if (a.asleep) ima = 0;
        if (b.asleep) imb = 0;
      }
    }
    const sum = ima + imb;
    if (sum <= 0) return;
    const corr = Math.min(depth, 60) / sum;
    a.p[0] += n[0] * corr * ima; a.p[1] += n[1] * corr * ima; a.p[2] += n[2] * corr * ima;
    b.p[0] -= n[0] * corr * imb; b.p[1] -= n[1] * corr * imb; b.p[2] -= n[2] * corr * imb;
    const rv = (a.v[0] - b.v[0]) * n[0] + (a.v[1] - b.v[1]) * n[1] + (a.v[2] - b.v[2]) * n[2];
    if (rv >= 0) return;
    const j = (-(1 + e) * rv) / sum;
    a.v[0] += n[0] * j * ima; a.v[1] += n[1] * j * ima; a.v[2] += n[2] * j * ima;
    b.v[0] -= n[0] * j * imb; b.v[1] -= n[1] * j * imb; b.v[2] -= n[2] * j * imb;
  }

  /**
   * Wiązka ściągająca: ciała i okruchy w promieniu `radius` od punktu (przestrzeń
   * skał), nie cięższe niż `capacity` [t], lecą do punktu; bliżej niż `capture`
   * trafiają do ładowni. Zwraca listę złapanych { kind, ore, oreRes, waste }, urobek do `out`.
   */
  tractor(tx, ty, tz, radius, capacity, capture, dt, out = null, pull = 1, maxOre = Infinity, pluck = true) {
    // Tablica złapanych wielokrotnego użytku (ważna do następnego wywołania) — gra
    // woła wiązkę co krok fizyki; zdarzenie zbiórki dostaje kopię (rzadko).
    const got = this._got;
    got.length = 0;
    // Rumowisko w zasięgu: co pluckInterval wyrwij jeden odsłonięty głaz (pluck = false —
    // wołający nie ma budżetu ciężkiej operacji w tej klatce; spróbuje w następnej).
    this._plucked = false;
    const ri = this.rubbleCfg.pluckInterval;
    this._pluckClock = Math.min(ri, this._pluckClock + dt);
    // Nieudana próba (brak odsłoniętego głazu w udźwigu) — następna za pół odstępu: przegląd
    // siatki kupy (~1 ms) nie może iść co krok fizyki.
    if (pluck && this._pluckClock >= ri) this._pluckClock = this._pluck(tx, ty, tz, radius, capacity) ? 0 : ri * 0.5;
    const T = this._tr || (this._tr = { tx: 0, ty: 0, tz: 0, radius: 0, capacity: 0, capture: 0, want: 0, k: 0, pull: 1 });
    T.tx = tx; T.ty = ty; T.tz = tz; T.radius = radius; T.capacity = capacity; T.capture = capture;
    T.k = 1 - Math.exp(-2.2 * dt * pull);
    T.pull = pull;
    // maxOre — ile rudy [t] może jeszcze wejść (ładownia gry): odłam z większą rudą
    // nie jest łapany (czeka przy punkcie wiązki), skała płonna bez rudy — zawsze.
    let allowance = maxOre;
    for (let i = this.pebbles.length - 1; i >= 0; i--) {
      const p = this.pebbles[i];
      if (p.display) continue;
      if (this._pullOne(p, p.mass, p.r) && p.oreMass <= allowance + 1e-9) {
        allowance -= p.oreMass;
        this.pebbles.splice(i, 1);
        p.alive = false;
        const waste = p.mass - p.oreMass;
        addYield(out, p.oreRes, p.oreMass, waste);
        got.push({ kind: 'pebble', ore: p.oreMass, oreRes: p.oreRes, waste, x: p.p[0], y: p.p[1], z: p.p[2], core: !!p.core });
      }
    }
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      // Zakotwiczone rumowisko nie leci w całości (luźna kupa rozpadłaby się w wiązce) —
      // wiązka wyrywa z niego głazy (_pluck). Monolit — jak dotąd.
      if (b.anchored && b.boulder !== null) continue;
      if (b.massDirty) b.recomputeMass();
      if (this._pullOne(b, b.mass, b.boundR) && b.oreMass <= allowance + 1e-9) {
        allowance -= b.oreMass;
        this.bodies.splice(i, 1);
        b.alive = false;
        const waste = b.mass - b.oreMass;
        addYield(out, b.oreRes, b.oreMass, waste);
        got.push({ kind: 'body', ore: b.oreMass, oreRes: b.oreRes, waste, x: b.p[0], y: b.p[1], z: b.p[2], body: b, core: isCorePiece(b) });
      }
    }
    if (got.length) {
      this.stats.collected += got.length;
      this.stats.bodies = this.bodies.length;
      this.stats.pebbles = this.pebbles.length;
      this.events.push({ kind: 'collect', items: got.slice() });
    }
    return got;
  }

  /**
   * Wiązka wyrywa z najbliższego rumowiska w zasięgu jeden ODSŁONIĘTY głaz (≥ pluckExposure
   * komórek na powierzchni, ≥ pluckMinCells, lżejszy niż udźwig, nie cała kupa) — najbliższy
   * punktu wiązki, głaz rdzeniowy i wzbogacony z pierwszeństwem. Słabe wiązania głazu pękają,
   * głaz odpada (odłam albo okruch) z prędkością ku wiązce. Zwraca true, gdy wyrwał.
   */
  _pluck(tx, ty, tz, radius, capacity) {
    const rc = this.rubbleCfg;
    let body = null, bestD = Infinity;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (!b.alive || !b.boulder) continue;
      if (b.massDirty) b.recomputeMass();
      // Tylko kupa, której wiązka nie weźmie w całości (zakotwiczona albo za ciężka) — wyrwany
      // wcześniej głaz też ma pole `boulder`, a leży zwykle najbliżej wiązki.
      if (!b.anchored && b.mass <= capacity) continue;
      const dx = b.p[0] - tx, dy = b.p[1] - ty, dz = b.p[2] - tz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - b.boundR;
      if (d > radius || d >= bestD) continue;
      bestD = d; body = b;
    }
    if (!body) return false;
    const { nx, ny, nz, fill, boulder, bonds } = body;
    const sxy = nx * ny;
    const N = body.rubble.count;
    const tot = this._rbTot || (this._rbTot = new Int32Array(256));
    const exp = this._rbIn || (this._rbIn = new Int32Array(256));
    tot.fill(0); exp.fill(0);
    let solid = 0;
    for (let k = 0, idx = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++, idx++) {
          if (fill[idx] < 0.5) continue;
          solid++;
          const b = boulder[idx];
          if (!b) continue;
          tot[b]++;
          if (i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1
            || fill[idx - 1] < 0.5 || fill[idx + 1] < 0.5 || fill[idx - nx] < 0.5 || fill[idx + nx] < 0.5
            || fill[idx - sxy] < 0.5 || fill[idx + sxy] < 0.5) exp[b]++;
        }
      }
    }
    const L = body.rubble.list;
    let pick = 0, pickScore = Infinity;
    const w = _t1;
    for (let b = 1; b <= N; b++) {
      const c = tot[b];
      if (c < rc.pluckMinCells || exp[b] < rc.pluckExposure * c || c > 0.8 * solid) continue;
      if (c * body.cellMass > capacity) continue;
      body.localToWorld(L[b * 5], L[b * 5 + 1], L[b * 5 + 2], w);
      const dx = w[0] - tx, dy = w[1] - ty, dz = w[2] - tz;
      const g = L[b * 5 + 4];
      const score = Math.sqrt(dx * dx + dy * dy + dz * dz) * (g === 2 ? 0.4 : g === 1 ? 0.7 : 1);
      if (score < pickScore) { pickScore = score; pick = b; }
    }
    if (!pick) return false;
    // Słabe wiązania głazu z otoczeniem pękają (bit na komórce o mniejszym indeksie).
    for (let k = 0, idx = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++, idx++) {
          if (boulder[idx] !== pick) continue;
          if (i + 1 < nx && boulder[idx + 1] !== pick) bonds[idx] |= 1;
          if (i > 0 && boulder[idx - 1] !== pick) bonds[idx - 1] |= 1;
          if (j + 1 < ny && boulder[idx + nx] !== pick) bonds[idx] |= 2;
          if (j > 0 && boulder[idx - nx] !== pick) bonds[idx - nx] |= 2;
          if (k + 1 < nz && boulder[idx + sxy] !== pick) bonds[idx] |= 4;
          if (k > 0 && boulder[idx - sxy] !== pick) bonds[idx - sxy] |= 4;
        }
      }
    }
    const sp = rc.pluckSpeed;
    const split = this._splitNow(body, (piece, isRemainder) => {
      if (isRemainder) return;
      const dx = tx - piece.p[0], dy = ty - piece.p[1], dz = tz - piece.p[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      piece.v[0] += (dx / d) * sp; piece.v[1] += (dy / d) * sp; piece.v[2] += (dz / d) * sp;
    });
    if (!split.bodies.length && !split.pebbles.length) return false;
    this.stats.plucks++;
    this._plucked = true;
    const g = L[pick * 5 + 4];
    this.events.push({ kind: 'pluck', body, boulder: pick, grade: g, pieces: split.bodies.length + split.pebbles.length });
    return true;
  }

  // Wiązka na jednym obiekcie (parametry wywołania w this._tr): true = w zasięgu chwytu.
  _pullOne(o, mass, rr) {
    const T = this._tr;
    const dx = T.tx - o.p[0], dy = T.ty - o.p[1], dz = T.tz - o.p[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > T.radius + rr || mass > T.capacity) return false;
    if (d < T.capture + rr * 0.5) return true;
    const want = Math.min(900, 60 + d * 1.2) * T.pull;
    const k = T.k;
    o.asleep = false;
    o.sleep = 0;
    o.v[0] += ((dx / d) * want - o.v[0]) * k;
    o.v[1] += ((dy / d) * want - o.v[1]) * k;
    o.v[2] += ((dz / d) * want - o.v[2]) * k;
    if (o.w) { o.w[0] *= 1 - k * 0.5; o.w[1] *= 1 - k * 0.5; o.w[2] *= 1 - k * 0.5; }
    return false;
  }

  // -------------------------------------------------------------------------
  // Piorun kulisty (rdzeń skały energetycznej)

  /**
   * Plazma ucieka z geody ciała: komórki rdzenia stają się pustką (ściany geody to
   * powierzchnia wycięta — orig zostaje), w środku rdzenia powstaje piorun kulisty.
   * how: 'dig' | 'saw' (długi bezpiecznik), 'blast' | 'crush' (krótki; bx..bz =
   * punkt ładunku — piorun leci od niego). Zwraca piorun albo null.
   */
  _releaseBall(body, how, bx = NaN, by = 0, bz = 0) {
    const cm = body.coreMaterial;
    if (!cm || cm.kind !== 'plasma' || body.coreReleased) return null;
    body.coreReleased = true;
    const cfg = this.cfg;
    const { nx, ny, nz, cs, fill, coreFill } = body;
    const c = body.core;
    let i0 = 0, j0 = 0, k0 = 0, i1 = nx - 1, j1 = ny - 1, k1 = nz - 1;
    if (c) {
      const R = (c.rMax ?? c.r) + cs * 2;
      i0 = Math.max(0, Math.floor((c.x - R - body.gx) / cs)); i1 = Math.min(nx - 1, Math.ceil((c.x + R - body.gx) / cs));
      j0 = Math.max(0, Math.floor((c.y - R - body.gy) / cs)); j1 = Math.min(ny - 1, Math.ceil((c.y + R - body.gy) / cs));
      k0 = Math.max(0, Math.floor((c.z - R - body.gz) / cs)); k1 = Math.min(nz - 1, Math.ceil((c.z + R - body.gz) / cs));
    }
    let vol = 0, sx = 0, sy = 0, sz = 0;
    let bi0 = nx, bj0 = ny, bk0 = nz, bi1 = -1, bj1 = -1, bk1 = -1;
    for (let k = k0; k <= k1; k++) {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const idx = i + nx * (j + ny * k);
          const cf = coreFill[idx];
          if (cf === 0) continue;
          coreFill[idx] = 0;
          const f = fill[idx];
          const take = f * cf / 255;
          if (take <= 0) continue;
          fill[idx] = f - take < 1e-4 ? 0 : f - take;
          vol += take;
          sx += take * (body.gx + i * cs); sy += take * (body.gy + j * cs); sz += take * (body.gz + k * cs);
          if (i < bi0) bi0 = i; if (j < bj0) bj0 = j; if (k < bk0) bk0 = k;
          if (i > bi1) bi1 = i; if (j > bj1) bj1 = j; if (k > bk1) bk1 = k;
        }
      }
    }
    if (vol <= 0) return null;
    body._touch(bi0, bj0, bk0, bi1, bj1, bk1);
    body.version++;
    // Pusta geoda może rozdzielić cienką skorupę — sprawdzenie rozpadu w kroku.
    body.splitDirty = true;
    // Żar plazmy na ścianach geody (render: fiolet gasnący przez kilka sekund).
    body.plasmaHot = [sx / vol, sy / vol, sz / vol, this.time, c ? c.r : Math.cbrt(vol) * cs];
    const w = body.localToWorld(sx / vol, sy / vol, sz / vol, [0, 0, 0]);
    const volume = vol * cs * cs * cs;
    const energy = ballEnergyForVolume(volume, cfg);
    const r = Math.min(cfg.ballRadiusMax, Math.max(cfg.ballRadiusMin, Math.cbrt((3 * volume) / (4 * Math.PI)) * cfg.ballRadiusK));
    const rng = mulberry32(hash32(this.seed, body.id, this._eventSeq++, 0xBA11));
    const fuseR = how === 'crush' ? cfg.ballFuseCrush : how === 'blast' ? cfg.ballFuseBlast : cfg.ballFuseDig;
    const fuse = fuseR[0] + rng() * (fuseR[1] - fuseR[0]);
    // Prędkość punktu ciała (ruch + obrót) i wyrzut: od ładunku albo w górę z otworu.
    const rx = w[0] - body.p[0], ry = w[1] - body.p[1], rz = w[2] - body.p[2];
    const v = [
      body.v[0] + body.w[1] * rz - body.w[2] * ry,
      body.v[1] + body.w[2] * rx - body.w[0] * rz,
      body.v[2] + body.w[0] * ry - body.w[1] * rx
    ];
    if (Number.isFinite(bx)) {
      let dx = w[0] - bx, dy = w[1] - by, dz = w[2] - bz;
      const dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      const kick = 220 + 160 * rng();
      v[0] += dx * kick; v[1] += dy * kick; v[2] += Math.max(0, dz) * kick;
    }
    const ball = {
      id: this._nextId++, sourceId: body.sourceId, parentId: body.id,
      p: w, v, r, energy, fuse, fuse0: fuse, how,
      age: 0, lock: 0, held: false, trapped: false, drain: 1,
      home: [w[0], w[1]], wa: rng() * Math.PI * 2, dartT: 0.25 + rng() * 0.5, seq: 0,
      alive: true, display: false
    };
    this.stats.ballsReleased++;
    this.events.push({ kind: 'ball', outcome: 'release', ball, how, x: w[0], y: w[1], z: w[2], energy, r, body });
    if (this.balls.length >= cfg.maxBalls) {
      // Za dużo piorunów naraz: nowy wyładowuje się od razu.
      this.balls.push(ball);
      this._discharge(ball, 'free');
      return ball;
    }
    this.balls.push(ball);
    this.stats.balls = this.balls.length;
    return ball;
  }

  /**
   * Piorun kulisty na pokaz (galeria dema): wisi w miejscu, bez bezpiecznika.
   * Przestrzeń skał, energia w jednostkach ładunku.
   */
  addDisplayBall(x, y, z, energy, r = null) {
    const cfg = this.cfg;
    const rr = r ?? Math.min(cfg.ballRadiusMax, Math.max(cfg.ballRadiusMin, Math.cbrt(energy / cfg.ballEnergyPerVolume * 3 / (4 * Math.PI)) * cfg.ballRadiusK));
    const ball = {
      id: this._nextId++, sourceId: 0, parentId: 0,
      p: [x, y, z], v: [0, 0, 0], r: rr, energy, fuse: Infinity, fuse0: Infinity, how: 'display',
      age: 0, lock: 0, held: false, trapped: false, drain: 1,
      home: [x, y], wa: 0, dartT: 1, seq: 0, alive: true, display: true
    };
    this.balls.push(ball);
    this.stats.balls = this.balls.length;
    return ball;
  }

  // Ruch piorunów: błądzenie (kierunek kręci się gładko) z uskokami, powrót w okolice
  // miejsca uwolnienia, unoszenie nad skały pod płaszczyznę gry; bezpiecznik (drain
  // ustawia pullBalls w tym kroku). Losowania z id pioruna i numeru kroku (determinizm).
  _stepBalls(dt) {
    const B = this.balls;
    if (B.length === 0) return;
    const cfg = this.cfg;
    const kv = 1 - Math.exp(-1.6 * dt);
    const kz = 1 - Math.exp(-3 * dt);
    const sq = Math.sqrt(dt);
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i];
      if (!b.alive) { B.splice(i, 1); continue; }
      b.age += dt;
      b.seq++;
      if (b.display) { b.held = false; b.drain = 1; continue; }
      const calm = b.lock;
      const wild = b.held && !b.trapped ? 1.8 : 1;
      b.wa += (hash01(b.id, b.seq, 0x3A7) - 0.5) * 12 * sq;
      if (!b.held) {
        const drift = cfg.ballDrift * (1 - 0.85 * calm);
        const tvx = Math.cos(b.wa) * drift + (b.home[0] - b.p[0]) * cfg.ballHome;
        const tvy = Math.sin(b.wa) * drift + (b.home[1] - b.p[1]) * cfg.ballHome;
        b.v[0] += (tvx - b.v[0]) * kv;
        b.v[1] += (tvy - b.v[1]) * kv;
      }
      // Uskoki: nagły skok w bok (bez pułapki w wiązce — częściej i mocniej).
      b.dartT -= dt * wild;
      if (b.dartT <= 0) {
        const a = hash01(b.id, b.seq, 0xDA27) * Math.PI * 2;
        const sp = (cfg.ballDart[0] + (cfg.ballDart[1] - cfg.ballDart[0]) * hash01(b.id, b.seq, 0xDA28)) * (1 - 0.9 * calm) * wild;
        b.v[0] += Math.cos(a) * sp;
        b.v[1] += Math.sin(a) * sp;
        b.dartT = cfg.ballDartEvery[0] + (cfg.ballDartEvery[1] - cfg.ballDartEvery[0]) * hash01(b.id, b.seq, 0xDA29);
      }
      // Unosi się nad skały: środek tuż pod płaszczyzną gry.
      const zt = cfg.layerTop - b.r * 0.4;
      b.v[2] += ((zt - b.p[2]) * 2.5 - b.v[2]) * kz;
      b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt;
      if (b.p[2] > cfg.layerTop) { b.p[2] = cfg.layerTop; if (b.v[2] > 0) b.v[2] = 0; }
      b.fuse -= dt * b.drain;
      const held = b.held;
      b.held = false;
      b.trapped = false;
      b.drain = 1;
      if (b.fuse <= 0) this._discharge(b, held ? 'beam' : 'free');
    }
    this.stats.balls = B.length;
  }

  // Wyładowanie: zdarzenie (efekty i obrażenia liczy gra / demo), rozsadzenie najbliższej
  // skały w zasięgu (jak ładunek na jej powierzchni), bezpieczniki piorunów obok → prawie 0.
  _discharge(b, where) {
    if (!b.alive) return;
    b.alive = false;
    const i = this.balls.indexOf(b);
    if (i >= 0) this.balls.splice(i, 1);
    const cfg = this.cfg;
    let hit = null;
    if (cfg.ballDischargeBlast) {
      const reach = cfg.fractureK * 0.55 * Math.cbrt(Math.max(0.01, b.energy));
      let best = Infinity;
      for (const body of this.bodies) {
        if (!body.alive || body.mass <= 0) continue;
        const dx = body.p[0] - b.p[0], dy = body.p[1] - b.p[1], dz = body.p[2] - b.p[2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - body.boundR;
        if (d < reach && d < best) { best = d; hit = body; }
      }
    }
    this.stats.ballsDischarged++;
    this.stats.balls = this.balls.length;
    this.events.push({ kind: 'ball', outcome: 'discharge', ball: b, where, x: b.p[0], y: b.p[1], z: b.p[2], energy: b.energy, r: b.r, body: hit });
    for (const o of this.balls) {
      if (o.display) continue;
      const dx = o.p[0] - b.p[0], dy = o.p[1] - b.p[1], dz = o.p[2] - b.p[2];
      const R = 600 + 6 * b.r;
      if (dx * dx + dy * dy + dz * dz < R * R) o.fuse = Math.min(o.fuse, 0.2 + 0.25 * hash01(o.id, b.id, 0xC4A1));
    }
    if (hit) {
      const h = this.raycast(b.p[0], b.p[1], b.p[2], hit.p[0] - b.p[0], hit.p[1] - b.p[1], hit.p[2] - b.p[2], 1e6, hit);
      if (h) this.detonate(hit, h.x, h.y, h.z, b.energy);
    }
  }

  /**
   * Wiązka ściągająca na pioruny kuliste w promieniu `radius` od punktu (przestrzeń
   * skał). BEZ pułapki (trap = false) wiązka nie trzyma plazmy: piorun szarpie się,
   * bezpiecznik płynie ballBeamDrain razy szybciej, a doprowadzony do punktu wiązki
   * (bliżej niż `capture`) wybucha. Z PUŁAPKĄ MAGNETYCZNĄ chwyt rośnie ballTrapLock
   * na sekundę (piorun się uspokaja, bezpiecznik × ballTrapDrain), a przy pełnym
   * chwycie w zasięgu `capture` piorun trafia do pułapki — najwyżej `room` na wywołanie
   * (pełna pułapka: wisi przy statku). Zwraca złapane (tablica ważna do następnego wywołania).
   */
  pullBalls(tx, ty, tz, radius, capture, dt, trap = false, room = Infinity) {
    const got = this._gotBalls;
    got.length = 0;
    const B = this.balls;
    if (B.length === 0) return got;
    const cfg = this.cfg;
    const k = 1 - Math.exp(-2.2 * dt);
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i];
      if (!b.alive || b.display) continue;
      const dx = tx - b.p[0], dy = ty - b.p[1], dz = tz - b.p[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      if (d > radius + b.r) {
        b.lock = Math.max(0, b.lock - dt * 0.5);
        continue;
      }
      b.held = true;
      if (trap) {
        b.trapped = true;
        b.lock = Math.min(1, b.lock + dt * cfg.ballTrapLock);
        b.drain = cfg.ballTrapDrain;
        const want = Math.min(700, 60 + d * 1.2) * (0.25 + 0.75 * b.lock);
        const kk = k * (0.3 + 0.7 * b.lock);
        b.v[0] += ((dx / d) * want - b.v[0]) * kk;
        b.v[1] += ((dy / d) * want - b.v[1]) * kk;
        b.v[2] += ((dz / d) * want - b.v[2]) * kk;
        if (b.lock >= 1 && d < capture + b.r) {
          if (got.length < room) {
            b.alive = false;
            B.splice(i, 1);
            got.push(b);
            this.stats.ballsCaptured++;
            this.events.push({ kind: 'ball', outcome: 'capture', ball: b, x: b.p[0], y: b.p[1], z: b.p[2], energy: b.energy, r: b.r });
          } else {
            b.v[0] *= 0.5; b.v[1] *= 0.5; b.v[2] *= 0.5;
          }
        }
      } else {
        b.drain = cfg.ballBeamDrain;
        const want = Math.min(900, 60 + d * 1.2);
        b.v[0] += ((dx / d) * want - b.v[0]) * k;
        b.v[1] += ((dy / d) * want - b.v[1]) * k;
        b.v[2] += ((dz / d) * want - b.v[2]) * k;
        if (d < capture + b.r) this._discharge(b, 'beam');
      }
    }
    this.stats.balls = B.length;
    return got;
  }

  /**
   * Zdarzenia od ostatniego wywołania (wybuchy, rozpady, zbiórka) — dla efektów.
   * Zwrócona tablica jest ważna do NASTĘPNEGO wywołania (dwie tablice na zmianę —
   * gra drenuje co krok fizyki bez nowej tablicy na krok).
   */
  drainEvents() {
    const e = this.events;
    if (e.length === 0) return NO_EVENTS;
    const next = this._drained;
    next.length = 0;
    this.events = next;
    this._drained = e;
    return e;
  }
}

function nowMs() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

/** Ruda rdzenia ciała (ukryty rdzeń skały neutralnej ma inną niż typ skały). */
function coreTypeOf(body) {
  return body.core?.oreTypeId ?? body.oreTypeId ?? null;
}

/**
 * Kod komórki rumowiska do renderu (kanał A atlasu wydobycia, 0 … 255): 64 = regolit
 * albo szew między dwoma głazami (luźny żwir), 0 = wnętrze głazu i monolit. Komórki
 * (i, j, k) siatki ciała; czyta pamięć budowy `boulder`, więc ściana odsłoniętego głazu
 * (sąsiad — wykopany regolit) wychodzi w renderze jako zakurzona powierzchnia głazu.
 */
export function rubbleCellCode(body, idx, i, j, k) {
  const bl = body.boulder;
  if (bl === null) return 0;
  const b = bl[idx];
  if (b === 0) return 64;
  const nx = body.nx, sxy = nx * body.ny;
  let c;
  if (i > 0 && (c = bl[idx - 1]) !== 0 && c !== b) return 64;
  if (i < nx - 1 && (c = bl[idx + 1]) !== 0 && c !== b) return 64;
  if (j > 0 && (c = bl[idx - nx]) !== 0 && c !== b) return 64;
  if (j < body.ny - 1 && (c = bl[idx + nx]) !== 0 && c !== b) return 64;
  if (k > 0 && (c = bl[idx - sxy]) !== 0 && c !== b) return 64;
  if (k < body.nz - 1 && (c = bl[idx + sxy]) !== 0 && c !== b) return 64;
  return 0;
}

/** Kawałek rdzenia: okruch z flagą `core` albo ciało, którego masa to w przewadze rdzeń. */
export function isCorePiece(o) {
  if (!o) return false;
  if (o.core === true) return true;
  return o.coreMass !== undefined && o.mass > 0 && o.coreMass >= 0.5 * o.mass;
}

export { ROCK_TYPE_INDEX };
