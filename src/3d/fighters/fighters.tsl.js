// src/3d/fighters/fighters.tsl.js
//
// MYŚLIWCE 3D, etap E2 — bryły i materiał (reguła `mysliwce`, „OBRAZ 3D”). JEDNA PARTIA NA RODZAJ maszyny (Mesh +
// InstancedBufferGeometry z przeplecionym buforem instancji — pułapka 24: nie InstancedMesh; pułapka 42: bufor
// instancji podany wprost, `needsUpdate` na nim), osobna partia bomb. Wszystkie partie mają ten sam materiał (graf
// RAZ na moduł) i ten sam układ atrybutów — jeden pipeline.
//
// KONTRAKT GEOMETRII RODZAJU (podmiana na modele z Blendera — `registerFighterGeometry(rodzaj, budowa)` przed
// pierwszym użyciem modułu): budowa() → { position: Float32Array, normal: Float32Array, part: Float32Array, radius },
// siatka BEZ indeksu (trójkąty po kolei, obieg przeciwny do wskazówek patrząc z zewnątrz), układ lokalny maszyny:
// oś +X = nos, +Y = lewe skrzydło, +Z = góra, jednostki gry dla promienia `radius` (instancja skaluje przez
// promień encji / radius), środek obrysu z góry w (0, 0) — tam leżał środek sprite'a. `part` — numer części (barwa):
// FIGHTER_PART. Wieżyczka (część TURRET) obraca się wokół osi Z przez (0, 0) lokalne o kąt wieżyczki z rekordu.
// Opcjonalnie `tone: Float32Array` (na wierzchołek, 0…1, domyślnie 0,5): ton płyty — jasność × (1 + (ton − 0,5) ·
// FIGHTER_TONE_GAIN) w lakierze, panelach, grafitu, stali i miedzi (modele z Blendera: COLOR_0 eksportu); w części LAMPA — barwa
// lampy (FIGHTER_LAMP_TONE w fighterModels.js; 0,5 — dawna lampa w barwie dysz z emisją instancji). Część i ton idą
// jednym atrybutem `aPart` (vec2) — liczba buforów wierzchołków bez zmian. Modele z Blendera: fighterModels.js
// (`assets/fighters3d/<rodzaj>.bin`, konwersja `scripts/mysliwce-glb-gry.mjs`).
//
// Materiał: lakier jasny z akcentem barwy strony (IFF), grafit, szkło kabiny, dysze emisyjne HDR (0,3 + 4 · ciąg; bloom daje
// żar — bez billboardów i smug), lampa bomby; światło słońca gry (azymut Słońca, wysokość 30° — `CARGO_LIGHT.shadowDir`,
// ten sam co cienie kontenerów) BEZ maski słońca z ekranu (maska przypisuje pikselowi punkt na z = 0 — maszyna na
// wysokości dostałaby cień z innego miejsca); maskowanie — rozpad ditheringiem (nieprzezroczysty, zapis głębi).
import * as THREE from 'three/webgpu';
import {
  Discard, Fn, If, attribute, cos, cross, dot, float, fract, int, max, mix, normalize, pow, positionGeometry,
  screenCoordinate, select, sin, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { CARGO_LIGHT, cargoSurfaceCap } from '../cargo/cargoLight.tsl.js';
import { hexToLinear } from '../cargo/containers.tsl.js';
import { SHIP_GLB_PALETTES } from '../ships3d/ships/shipGlb.js';
import { SHIP3D_MAT } from '../ships3d/meshBuilder3D.js';
import { ZRODLA } from '../swiatloZrodel.js';

/** Liczby instancji na rekord: iPos (x, y, z, skala), iF (nos, emisja), iL (lewe skrzydło, strona), iS (maska, wieża, ziarno, —). */
export const FIGHTER_FLOATS = 16;
export const FIGHTER_RENDER_ORDER = 12.4;

/** Części bryły (atrybut `aPart`) → barwa w palecie. */
export const FIGHTER_PART = Object.freeze({
  HULL: 0, DARK: 1, ACCENT: 2, GLASS: 3, NOZZLE: 4, TURRET: 5, ORDNANCE: 6, LAMP: 7, PANEL: 8, STEEL: 9, COPPER: 10,
  // malowanie Marsa (maszyny okrętów Marsa — materiały `Mars • *` scen Blendera; barwy stałe, bez malowania piratów)
  MARS_JASNY: 11, MARS_SZARY: 12, MARS_PANCERZ: 13, MARS_TYTAN: 14, MARS_CIEMNY: 15, MARS_GRAFIT: 16, MARS_STAL: 17,
  MARS_WNETRZE: 18, MARS_CZERWIEN: 19
});

// Paleta (sRGB → liniowe): lakier, grafit, akcent (barwa z instancji), szkło, dysza (podstawa), wieżyczka, uzbrojenie, lampa, panel,
// stal i miedź (modele z Blendera: materiały `stal`, `miedz` — rury w rowach kadłuba).
export const FIGHTER_PAINT = Object.freeze(['#d3d8de', '#2e333a', '#ffffff', '#174656', '#3b3d40', '#59626c', '#d9d6cc', '#1d2024', '#a4adb6', '#a09c95', '#9a6444',
  // Mars (baseColorFactor materiałów `Mars • *` → sRGB): jasny, szary, pancerz, tytan, ciemny, grafit, stal, wnętrze, czerwień
  '#949596', '#888a8b', '#7e7f80', '#727373', '#616263', '#444445', '#4a4f55', '#272d36', '#853932']);
/** Siła tonu płyt (`aPart.y`): jasność × (1 + (ton − 0,5) · gain) w lakierze, panelach, grafitu, stali i miedzi. */
export const FIGHTER_TONE_GAIN = 0.3;
/** Lampy nawigacyjne modeli (liniowe, HDR — punkt nad progiem bloomu): czerwona, zielona, biała. */
const NAV_RGB = [[2.6, 0.2, 0.1], [0.25, 2.6, 0.55], [2.3, 2.2, 2.0], [0.94, 1.69, 2.6]];
/** Akcent strony: [wróg, swój] (barwy dawnych sprite'ów: #ff5555 / #55ccff). */
export const FIGHTER_ACCENT = Object.freeze(['#ff4a40', '#3cc0ff']);
/**
 * Malowanie piratów (decyzja użytkownika 2026-12-03: myśliwce pirackie w tym samym czerwonym co reszta piratów): barwy
 * z palety pirackiej okrętów z Blendera (`SHIP_GLB_PALETTES.pirate` — okręty TN pomalowane na czerwono): lakier =
 * pancerz (PAINT), panele = ciemny pancerz (PANEL) — jak u maszyn TN: jaśniejszy lakier, ciemniejsze panele.
 */
const PIRATE_SHIP = SHIP_GLB_PALETTES.pirate;
export const FIGHTER_PIRATE_PAINT = Object.freeze({ hull: PIRATE_SHIP[SHIP3D_MAT.PAINT].color, panel: PIRATE_SHIP[SHIP3D_MAT.PANEL].color });
/** Żar dysz i lampa bomby (liniowe, HDR mnoży emisja instancji): [wróg, swój]. */
const ENGINE_RGB = [[1.0, 0.5, 0.2], [0.45, 0.78, 1.0]];

const P = FIGHTER_PART;

// ─────────────────────────────────────────────────────────────────────────────
// Budowa brył zastępczych (low-poly, płaskie cieniowanie)
// ─────────────────────────────────────────────────────────────────────────────

class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.part = []; }

  /** Trójkąt a, b, c (tablice [x, y, z]) z normalną płaską skierowaną OD punktu wewnętrznego `ref`. */
  tri(a, b, c, part, ref) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (!(len > 1e-9)) return;
    nx /= len; ny /= len; nz /= len;
    const cx = (a[0] + b[0] + c[0]) / 3 - ref[0];
    const cy = (a[1] + b[1] + c[1]) / 3 - ref[1];
    const cz = (a[2] + b[2] + c[2]) / 3 - ref[2];
    let q0 = a, q1 = b, q2 = c;
    if (nx * cx + ny * cy + nz * cz < 0) { q1 = c; q2 = b; nx = -nx; ny = -ny; nz = -nz; }
    for (const q of [q0, q1, q2]) {
      this.p.push(q[0], q[1], q[2]);
      this.n.push(nx, ny, nz);
      this.part.push(part);
    }
  }

  /**
   * Bryła z przekrojów wzdłuż osi x: sections = [{ x, cy, cz, w, h }], przekrój — wielokąt `seg` boków (płaska góra),
   * część boków między przekrojem i a i+1: `parts(i)` albo liczba; dekle na końcach (pomijane przy zerowym przekroju).
   */
  loft(sections, seg, parts, capStart = null, capEnd = null) {
    const ring = (s) => {
      const out = [];
      for (let k = 0; k < seg; k++) {
        const t = (k + 0.5) / seg * Math.PI * 2;
        out.push([s.x, s.cy + Math.cos(t) * s.w * 0.5, s.cz + Math.sin(t) * s.h * 0.5]);
      }
      return out;
    };
    const rings = sections.map(ring);
    const partOf = typeof parts === 'function' ? parts : () => parts;
    for (let i = 0; i + 1 < sections.length; i++) {
      const A = rings[i], Bq = rings[i + 1], s0 = sections[i], s1 = sections[i + 1];
      const ref = [(s0.x + s1.x) * 0.5, (s0.cy + s1.cy) * 0.5, (s0.cz + s1.cz) * 0.5];
      const part = partOf(i);
      for (let k = 0; k < seg; k++) {
        const k1 = (k + 1) % seg;
        this.tri(A[k], A[k1], Bq[k1], part, ref);
        this.tri(A[k], Bq[k1], Bq[k], part, ref);
      }
    }
    const cap = (i, dir, part) => {
      const s = sections[i];
      if (part === null || s.w * s.h < 1e-4) return;
      const c = [s.x, s.cy, s.cz];
      const ref = [s.x - dir, s.cy, s.cz];
      const R = rings[i];
      for (let k = 0; k < seg; k++) this.tri(c, R[k], R[(k + 1) % seg], part, ref);
    };
    cap(0, -1, capStart);
    cap(sections.length - 1, 1, capEnd);
  }

  /**
   * Płyta: wypukły wielokąt `poly` [[a, b], …] wyciągnięty wzdłuż osi `axis` ('z': wielokąt w (x, y), 'y': w (x, z))
   * od `w0` do `w1`. Części: wierzch / spód `part`, ścianki `sidePart` (domyślnie ta sama).
   */
  slab(poly, w0, w1, part, axis = 'z', sidePart = part) {
    const P3 = (a, b, w) => (axis === 'z' ? [a, b, w] : [a, w, b]);
    let ca = 0, cb = 0;
    for (const [a, b] of poly) { ca += a; cb += b; }
    ca /= poly.length; cb /= poly.length;
    const wm = (w0 + w1) * 0.5;
    const top = poly.map(([a, b]) => P3(a, b, w1));
    const bot = poly.map(([a, b]) => P3(a, b, w0));
    const refTop = P3(ca, cb, w1 - 1);
    const refBot = P3(ca, cb, w0 + 1);
    const ctr = P3(ca, cb, wm);
    for (let k = 1; k + 1 < poly.length; k++) {
      this.tri(top[0], top[k], top[k + 1], part, refTop);
      this.tri(bot[0], bot[k], bot[k + 1], part, refBot);
    }
    for (let k = 0; k < poly.length; k++) {
      const k1 = (k + 1) % poly.length;
      this.tri(bot[k], bot[k1], top[k1], sidePart, ctr);
      this.tri(bot[k], top[k1], top[k], sidePart, ctr);
    }
  }

  /** Prostopadłościan o środku (x, y, z) i rozmiarach (sx, sy, sz). */
  box(x, y, z, sx, sy, sz, part) {
    const hx = sx * 0.5, hy = sy * 0.5;
    this.slab([[x - hx, y - hy], [x + hx, y - hy], [x + hx, y + hy], [x - hx, y + hy]], z - sz * 0.5, z + sz * 0.5, part);
  }

  /** Walec / stożek wzdłuż x: od x0 (promień r0) do x1 (r1), oś w (cy, cz). */
  cyl(x0, x1, r0, r1, cy, cz, seg, part, capStart = part, capEnd = part) {
    this.loft([{ x: x0, cy, cz, w: r0 * 2, h: r0 * 2 }, { x: x1, cy, cz, w: r1 * 2, h: r1 * 2 }], seg, part, capStart, capEnd);
  }

  /** Dysza: gondola (grafit) od xa do xb i żarzący się wylot (część NOZZLE) długości `nl` za nią. */
  engine(xa, xb, r, cy, cz, seg = 8, nl = 0.8) {
    this.loft([
      { x: xa, cy, cz, w: r * 1.9, h: r * 1.9 },
      { x: xa + (xb - xa) * 0.35, cy, cz, w: r * 2.15, h: r * 2.15 },
      { x: xb, cy, cz, w: r * 1.2, h: r * 1.2 }
    ], seg, P.DARK, null, P.DARK);
    this.loft([
      { x: xa - nl, cy, cz, w: r * 1.6, h: r * 1.6 },
      { x: xa, cy, cz, w: r * 1.9, h: r * 1.9 }
    ], seg, P.NOZZLE, P.NOZZLE, null);
  }

  finish(radius) {
    return {
      position: new Float32Array(this.p),
      normal: new Float32Array(this.n),
      part: new Float32Array(this.part),
      radius
    };
  }
}

/** Para skrzydeł / elementów lustrzanych: fn(s) dla s = +1 (lewe) i −1 (prawe). */
function both(fn) { fn(1); fn(-1); }

// Wymiary z dawnych sprite'ów (src/vfx/fighterSprite.js: szerokość 2,4 · promień · sx, rysunek zajmuje ~0,88 długości
// i ~0,79 szerokości kwadratu): myśliwiec r 12 — 25 × 23 j., przechwytujący 28 × 18, szturmowy (r 13) 27,5 × 27,
// bombowiec (r 16) 32 × 44, torpedowiec (r 15) 42 × 27, kanonierka (r 20) 50 × 50.

function buildFighter() {
  const g = new GeoBuilder();
  g.loft([
    { x: -11.2, cy: 0, cz: 0.2, w: 3.0, h: 2.2 },
    { x: -5, cy: 0, cz: 0.35, w: 4.8, h: 3.1 },
    { x: 3, cy: 0, cz: 0.45, w: 4.0, h: 3.0 },
    { x: 8.2, cy: 0, cz: 0.3, w: 2.4, h: 2.0 },
    { x: 12.7, cy: 0, cz: 0.1, w: 0.3, h: 0.3 }
  ], 8, (i) => (i === 3 ? P.PANEL : P.HULL), P.DARK, P.HULL);
  g.loft([
    { x: 1.4, cy: 0, cz: 1.55, w: 1.4, h: 0.5 },
    { x: 4.2, cy: 0, cz: 1.75, w: 2.0, h: 1.5 },
    { x: 7.2, cy: 0, cz: 1.3, w: 1.1, h: 0.5 }
  ], 6, P.GLASS, P.GLASS, P.GLASS);
  both((s) => {
    g.slab([[3, 1.8 * s], [-7.5, 11.2 * s], [-10.2, 11.2 * s], [-8.6, 1.8 * s]], -0.35, 0.35, P.HULL, 'z', P.PANEL);
    g.slab([[-7.1, 10.4 * s], [-7.5, 11.25 * s], [-10.2, 11.25 * s], [-9.8, 10.4 * s]], -0.45, 0.45, P.ACCENT);
    g.slab([[-2.6, 4.8 * s], [-4.2, 7.2 * s], [-5.4, 7.2 * s], [-3.8, 4.8 * s]], 0.0, 0.55, P.ACCENT);
    g.engine(-11.8, -1.0, 1.55, 3.0 * s, -0.1);
    g.box(7.2, 2.15 * s, -0.25, 5.0, 0.4, 0.4, P.DARK);
    g.slab([[-7.8, 1.1], [-11.2, 3.9], [-12.4, 3.9], [-11.9, 0.9]], 1.55 * s - 0.18, 1.55 * s + 0.18, P.HULL, 'y', P.PANEL);
  });
  return g.finish(12);
}

function buildInterceptor() {
  const g = new GeoBuilder();
  g.loft([
    { x: -12.6, cy: 0, cz: 0.1, w: 2.8, h: 2.2 },
    { x: -4, cy: 0, cz: 0.3, w: 3.6, h: 2.7 },
    { x: 4, cy: 0, cz: 0.35, w: 3.2, h: 2.5 },
    { x: 7.6, cy: 0, cz: 0.2, w: 2.8, h: 1.9 }
  ], 8, P.HULL, P.DARK, P.HULL);
  both((s) => {
    // rozwidlony dziób: dwa grotowe kły z akcentem strony na końcach
    g.loft([
      { x: 7.0, cy: 0.85 * s, cz: 0.2, w: 1.5, h: 1.5 },
      { x: 11.6, cy: 1.25 * s, cz: 0.15, w: 0.9, h: 0.9 },
      { x: 14.2, cy: 1.5 * s, cz: 0.1, w: 0.2, h: 0.2 }
    ], 6, (i) => (i === 1 ? P.ACCENT : P.HULL), P.HULL, P.ACCENT);
    g.slab([[1.6, 1.4 * s], [-9.6, 8.7 * s], [-11.8, 8.7 * s], [-11.2, 1.4 * s]], -0.3, 0.3, P.HULL, 'z', P.PANEL);
    g.slab([[-9.2, 8.1 * s], [-9.6, 8.75 * s], [-11.8, 8.75 * s], [-11.5, 8.1 * s]], -0.4, 0.4, P.ACCENT);
    g.slab([[6.4, 1.2 * s], [4.4, 3.9 * s], [3.4, 3.9 * s], [3.9, 1.2 * s]], -0.18, 0.18, P.PANEL);
    g.slab([[-8.6, 0.9], [-11.6, 3.6], [-12.8, 3.6], [-12.4, 0.8]], 1.1 * s - 0.15, 1.1 * s + 0.15, P.HULL, 'y', P.PANEL);
  });
  g.loft([
    { x: -1.4, cy: 0, cz: 1.35, w: 1.2, h: 0.5 },
    { x: 1.4, cy: 0, cz: 1.6, w: 1.7, h: 1.3 },
    { x: 4.0, cy: 0, cz: 1.1, w: 0.9, h: 0.4 }
  ], 6, P.GLASS, P.GLASS, P.GLASS);
  g.engine(-13.0, -6.0, 1.45, 0, 0.1);
  g.box(-2.0, 0, 1.55, 3.2, 1.0, 0.35, P.ACCENT);
  return g.finish(12);
}

function buildStrike() {
  const g = new GeoBuilder();
  g.loft([
    { x: -11.6, cy: 0, cz: 0.2, w: 3.4, h: 2.4 },
    { x: -5, cy: 0, cz: 0.35, w: 5.2, h: 3.3 },
    { x: 3, cy: 0, cz: 0.45, w: 4.4, h: 3.2 },
    { x: 8.4, cy: 0, cz: 0.3, w: 2.8, h: 2.2 },
    { x: 13.0, cy: 0, cz: 0.1, w: 0.4, h: 0.4 }
  ], 8, (i) => (i === 3 ? P.PANEL : P.HULL), P.DARK, P.HULL);
  g.loft([
    { x: 1.8, cy: 0, cz: 1.65, w: 1.5, h: 0.5 },
    { x: 4.6, cy: 0, cz: 1.9, w: 2.1, h: 1.5 },
    { x: 7.4, cy: 0, cz: 1.4, w: 1.2, h: 0.5 }
  ], 6, P.GLASS, P.GLASS, P.GLASS);
  both((s) => {
    g.slab([[2.6, 2.0 * s], [-4.4, 13.3 * s], [-8.0, 13.3 * s], [-8.8, 2.0 * s]], -0.4, 0.4, P.HULL, 'z', P.PANEL);
    g.slab([[-4.2, 12.6 * s], [-4.4, 13.35 * s], [-8.0, 13.35 * s], [-8.1, 12.6 * s]], -0.5, 0.5, P.ACCENT);
    // zasobniki rakiet pod skrzydłem (wystają przed krawędź natarcia — widać je z góry), białe głowice
    for (const py of [5.6, 9.2]) {
      g.cyl(-3.6, 4.6, 0.85, 0.85, py * s, -0.75, 8, P.DARK, P.DARK, null);
      g.cyl(4.6, 6.4, 0.85, 0.2, py * s, -0.75, 8, P.ORDNANCE, null, P.ORDNANCE);
    }
    g.engine(-12.2, -1.5, 1.6, 3.2 * s, -0.1);
    g.slab([[-8.0, 1.2], [-11.4, 4.0], [-12.6, 4.0], [-12.2, 1.0]], 1.7 * s - 0.18, 1.7 * s + 0.18, P.HULL, 'y', P.PANEL);
  });
  return g.finish(13);
}

function buildBomber() {
  const g = new GeoBuilder();
  // manta: gruby kadłub-skrzydło, szeroki płat, cztery dysze na krawędzi spływu
  g.loft([
    { x: -14.6, cy: 0, cz: 0.3, w: 8.0, h: 3.0 },
    { x: -6, cy: 0, cz: 0.5, w: 10.4, h: 4.4 },
    { x: 4, cy: 0, cz: 0.55, w: 8.4, h: 4.0 },
    { x: 11, cy: 0, cz: 0.4, w: 4.8, h: 2.8 },
    { x: 16.0, cy: 0, cz: 0.2, w: 1.0, h: 0.8 }
  ], 8, (i) => (i === 1 ? P.PANEL : P.HULL), P.DARK, P.HULL);
  g.loft([
    { x: 8.0, cy: 0, cz: 1.9, w: 2.0, h: 0.6 },
    { x: 10.4, cy: 0, cz: 2.0, w: 2.4, h: 1.2 },
    { x: 13.0, cy: 0, cz: 1.4, w: 1.2, h: 0.4 }
  ], 6, P.GLASS, P.GLASS, P.GLASS);
  // pasy strony na grzbiecie
  g.box(-1.6, 0, 1.6, 1.4, 8.6, 2.4, P.ACCENT);
  g.box(-4.4, 0, 1.6, 1.0, 9.4, 2.4, P.DARK);
  both((s) => {
    g.slab([[6.0, 4.0 * s], [-9.2, 21.8 * s], [-13.2, 21.8 * s], [-15.2, 4.0 * s]], -0.6, 0.6, P.HULL, 'z', P.PANEL);
    g.slab([[-8.9, 20.6 * s], [-9.2, 21.9 * s], [-13.2, 21.9 * s], [-13.4, 20.6 * s]], -0.7, 0.7, P.ACCENT);
    g.slab([[-1.6, 9.0 * s], [-4.2, 12.4 * s], [-6.2, 12.4 * s], [-4.6, 9.0 * s]], 0.0, 0.75, P.DARK);
    g.engine(-15.0, -7.2, 1.45, 2.4 * s, 0.1);
    g.engine(-15.0, -7.6, 1.3, 5.9 * s, 0.0);
  });
  return g.finish(16);
}

function buildTorpedo() {
  const g = new GeoBuilder();
  g.loft([
    { x: -19.4, cy: 0, cz: 0.3, w: 2.6, h: 2.4 },
    { x: -10, cy: 0, cz: 0.5, w: 3.2, h: 3.0 },
    { x: 6, cy: 0, cz: 0.55, w: 3.1, h: 2.9 },
    { x: 14, cy: 0, cz: 0.4, w: 2.4, h: 2.2 },
    { x: 21.0, cy: 0, cz: 0.2, w: 0.4, h: 0.4 }
  ], 8, (i) => (i === 1 ? P.PANEL : P.HULL), P.DARK, P.HULL);
  g.loft([
    { x: 8.4, cy: 0, cz: 1.7, w: 1.3, h: 0.5 },
    { x: 11.2, cy: 0, cz: 1.95, w: 1.8, h: 1.3 },
    { x: 14.0, cy: 0, cz: 1.4, w: 1.0, h: 0.4 }
  ], 6, P.GLASS, P.GLASS, P.GLASS);
  // torpeda pod kadłubem — szersza od kadłuba (wystaje na boki, widać ją z góry), jasna z ciemną głowicą
  g.loft([
    { x: -14.6, cy: 0, cz: -2.0, w: 1.6, h: 1.6 },
    { x: -12.4, cy: 0, cz: -2.0, w: 4.0, h: 4.0 },
    { x: 11.0, cy: 0, cz: -2.0, w: 4.0, h: 4.0 },
    { x: 13.2, cy: 0, cz: -2.0, w: 3.0, h: 3.0 },
    { x: 15.0, cy: 0, cz: -2.0, w: 0.8, h: 0.8 }
  ], 10, (i) => (i >= 2 ? P.DARK : P.ORDNANCE), P.DARK, P.DARK);
  g.box(-2.0, 0, -2.0, 1.0, 4.2, 4.2, P.ACCENT);
  both((s) => {
    g.slab([[4.0, 1.6 * s], [-5.0, 13.3 * s], [-8.4, 13.3 * s], [-9.0, 1.6 * s]], -0.35, 0.35, P.HULL, 'z', P.PANEL);
    g.slab([[-4.8, 12.6 * s], [-5.0, 13.35 * s], [-8.4, 13.35 * s], [-8.5, 12.6 * s]], -0.45, 0.45, P.ACCENT);
    g.slab([[-14.0, 1.2 * s], [-17.4, 6.4 * s], [-19.4, 6.4 * s], [-19.0, 1.2 * s]], -0.3, 0.3, P.HULL, 'z', P.PANEL);
  });
  g.slab([[-13.0, 1.4], [-17.8, 5.2], [-19.8, 5.2], [-19.0, 1.2]], -0.2, 0.2, P.HULL, 'y', P.PANEL);
  g.engine(-19.6, -12.0, 1.4, 0, 0.35);
  return g.finish(15);
}

function buildGunship() {
  const g = new GeoBuilder();
  // krępa bryła z płytami pancerza, krótkie skrzydła z dwiema dużymi gondolami, wieżyczka na grzbiecie (0, 0)
  g.loft([
    { x: -21.6, cy: 0, cz: 0.0, w: 12.0, h: 6.6 },
    { x: -10, cy: 0, cz: 0.2, w: 16.0, h: 8.6 },
    { x: 8, cy: 0, cz: 0.2, w: 14.0, h: 7.8 },
    { x: 18, cy: 0, cz: 0.0, w: 9.0, h: 5.8 },
    { x: 24.6, cy: 0, cz: -0.3, w: 3.0, h: 2.4 }
  ], 8, (i) => (i === 0 || i === 2 ? P.PANEL : P.HULL), P.DARK, P.HULL);
  g.loft([
    { x: 15.6, cy: 0, cz: 2.7, w: 3.0, h: 0.8 },
    { x: 18.6, cy: 0, cz: 2.8, w: 3.6, h: 1.8 },
    { x: 21.8, cy: 0, cz: 1.9, w: 1.8, h: 0.6 }
  ], 6, P.GLASS, P.GLASS, P.GLASS);
  // płyty pancerza na grzbiecie (ciemne) i pas strony
  g.box(-14.0, 0, 3.75, 5.0, 10.0, 1.0, P.DARK);
  g.box(10.4, 0, 3.6, 4.2, 9.0, 1.0, P.DARK);
  g.box(-8.2, 0, 4.1, 1.6, 11.6, 1.2, P.ACCENT);
  both((s) => {
    g.slab([[6.0, 7.0 * s], [-6.0, 23.8 * s], [-14.0, 23.8 * s], [-16.0, 7.0 * s]], -1.0, 1.0, P.HULL, 'z', P.PANEL);
    g.slab([[-5.6, 22.6 * s], [-6.0, 23.9 * s], [-14.0, 23.9 * s], [-14.2, 22.6 * s]], -1.1, 1.1, P.ACCENT);
    g.engine(-23.4, -6.0, 2.9, 10.0 * s, -0.4, 10, 1.2);
    g.box(13.0, 5.4 * s, -1.4, 6.0, 1.0, 1.0, P.DARK);
  });
  // wieżyczka (część TURRET, obrót wokół Z przez (0, 0)): kopuła i dwie lufy
  g.loft([
    { x: -4.2, cy: 0, cz: 4.6, w: 6.2, h: 1.6 },
    { x: -2.0, cy: 0, cz: 5.3, w: 8.4, h: 3.0 },
    { x: 2.0, cy: 0, cz: 5.3, w: 8.4, h: 3.0 },
    { x: 4.2, cy: 0, cz: 4.6, w: 6.2, h: 1.6 }
  ], 8, P.TURRET, P.TURRET, P.TURRET);
  both((s) => {
    g.box(8.4, 1.3 * s, 5.6, 9.0, 0.9, 0.9, P.TURRET);
  });
  return g.finish(20);
}

function buildBomb() {
  const g = new GeoBuilder();
  // ciemny opływowy korpus, jasne stateczniki krzyżem, lampka na nosie (emisja z instancji)
  g.loft([
    { x: -4.8, cy: 0, cz: 0, w: 1.6, h: 1.6 },
    { x: -2.8, cy: 0, cz: 0, w: 3.8, h: 3.8 },
    { x: 3.0, cy: 0, cz: 0, w: 4.0, h: 4.0 },
    { x: 5.2, cy: 0, cz: 0, w: 2.0, h: 2.0 }
  ], 8, P.DARK, P.DARK, null);
  g.cyl(5.2, 6.4, 1.0, 0.25, 0, 0, 8, P.LAMP, null, P.LAMP);
  g.slab([[-3.4, 0.6], [-5.6, 2.8], [-6.3, 2.8], [-6.0, 0.6]], -0.18, 0.18, P.ORDNANCE, 'z');
  g.slab([[-3.4, -0.6], [-5.6, -2.8], [-6.3, -2.8], [-6.0, -0.6]], -0.18, 0.18, P.ORDNANCE, 'z');
  g.slab([[-3.4, 0.6], [-5.6, 2.8], [-6.3, 2.8], [-6.0, 0.6]], -0.18, 0.18, P.ORDNANCE, 'y');
  g.slab([[-3.4, -0.6], [-5.6, -2.8], [-6.3, -2.8], [-6.0, -0.6]], -0.18, 0.18, P.ORDNANCE, 'y');
  return g.finish(5);
}

// Rakieta maszyny (Żądło, Grom — przebudowa uzbrojenia myśliwców 2026-12-03): smukły jasny korpus z czerwonym pasem
// głowicy (AKCENT strony), stożek nosa, cztery stateczniki krzyżem przy rufie, dysza (emisja z instancji — ciąg 1).
// Płomień i smuga to styl PSTYLE.MISSILE pocisków WeaponFx (głowa stylu na dyszy, `back` receptury = 4,5 j. przy r 4,5).
function buildMissile() {
  const g = new GeoBuilder();
  g.loft([
    { x: -4.6, cy: 0, cz: 0, w: 1.2, h: 1.2 },
    { x: -4.2, cy: 0, cz: 0, w: 1.7, h: 1.7 },
    { x: 2.2, cy: 0, cz: 0, w: 1.7, h: 1.7 },
    { x: 3.0, cy: 0, cz: 0, w: 1.7, h: 1.7 },
    { x: 4.3, cy: 0, cz: 0, w: 0.9, h: 0.9 },
    { x: 5.2, cy: 0, cz: 0, w: 0.15, h: 0.15 }
  ], 8, (i) => (i === 2 ? P.ACCENT : (i >= 3 ? P.PANEL : P.ORDNANCE)), P.NOZZLE, null);
  g.slab([[-2.6, 0.7], [-4.0, 2.1], [-4.6, 2.1], [-4.4, 0.7]], -0.14, 0.14, P.DARK, 'z');
  g.slab([[-2.6, -0.7], [-4.0, -2.1], [-4.6, -2.1], [-4.4, -0.7]], -0.14, 0.14, P.DARK, 'z');
  g.slab([[-2.6, 0.7], [-4.0, 2.1], [-4.6, 2.1], [-4.4, 0.7]], -0.14, 0.14, P.DARK, 'y');
  g.slab([[-2.6, -0.7], [-4.0, -2.1], [-4.6, -2.1], [-4.4, -0.7]], -0.14, 0.14, P.DARK, 'y');
  return g.finish(4.5);
}

/** Rejestr brył: rodzaje maszyn (kolejność = FIGHTER_KINDS bloku `fighters`), bomba i rakieta maszyny (ostatnie wpisy). */
const GEOMETRY_BUILDERS = [buildFighter, buildInterceptor, buildStrike, buildBomber, buildTorpedo, buildGunship, buildBomb, buildMissile,
  buildFighter, buildBomber];
/** Numer partii bomb w rejestrze brył. */
export const BOMB_GEOMETRY_INDEX = 6;
/** Numer partii rakiet maszyn w rejestrze brył. */
export const MISSILE_GEOMETRY_INDEX = 7;
/**
 * Rodzaje rejestru (nazwy jak doktryny; `bomb` — bomba lotnicza, `missile` — rakieta maszyny; `fighter-mars` i
 * `bomber-mars` — maszyny okrętów Marsa, bez modelu z pliku — bryły zastępcze myśliwca i bombowca).
 */
export const FIGHTER_GEOMETRY_KINDS = Object.freeze(['fighter', 'interceptor', 'strike', 'bomber', 'torpedo', 'gunship', 'bomb', 'missile',
  'fighter-mars', 'bomber-mars']);

/**
 * Podmiana bryły rodzaju (np. model z Blendera) — przed utworzeniem modułu obrazu. `build()` → { position, normal,
 * part, radius } wg kontraktu z nagłówka pliku.
 */
const _registered = new Set();
export function registerFighterGeometry(kind, build) {
  const i = FIGHTER_GEOMETRY_KINDS.indexOf(kind);
  if (i < 0 || typeof build !== 'function') return false;
  GEOMETRY_BUILDERS[i] = build;
  _registered.add(kind);
  return true;
}

/** Rodzaj ma bryłę zarejestrowaną z zewnątrz (model z pliku), nie zastępczą. */
export function fighterGeometryRegistered(kind) { return _registered.has(kind); }

/** Bryła rodzaju `i` (dane wg kontraktu). */
export function buildFighterGeometryData(i) {
  return GEOMETRY_BUILDERS[i]();
}

// ─────────────────────────────────────────────────────────────────────────────
// Materiał (graf raz na moduł)
// ─────────────────────────────────────────────────────────────────────────────

function keepRanges() {}
function liveBuffer(data, stride) {
  const buffer = new THREE.InstancedInterleavedBuffer(data, stride, 1);
  const range = { start: 0, count: data.length };
  buffer.updateRanges.length = 0;
  buffer.updateRanges.push(range);
  buffer.clearUpdateRanges = keepRanges;
  return { buffer, range };
}

function linearRow(hex) {
  const t = [0, 0, 0];
  hexToLinear(hex, t);
  return new THREE.Vector4(t[0], t[1], t[2], 1);
}

/**
 * Materiał partii maszyn i bomb (jeden na moduł — wspólny węzeł palety o stałej nazwie). `swiatlo(N)` — nowa gra: światło ze źródeł
 * (`swiatloProste` w `okretySzkielet/swiatloKadluba.js`), czyli cień planet i ringu, poświata planety, lampy ringu i błyski walki; bez niego
 * samo Słońce i stałe otoczenie. Wariant wybiera uniform przełącznika F2 „Światło tylko ze źródeł”.
 */
export function buildFighterMaterial({ swiatlo = null } = {}) {
  const rows = FIGHTER_PAINT.map(linearRow);
  const ACC = rows.length;                                                                  // akcent: 11, 12
  rows.push(linearRow(FIGHTER_ACCENT[0]), linearRow(FIGHTER_ACCENT[1]));
  rows.push(linearRow(FIGHTER_PIRATE_PAINT.hull), linearRow(FIGHTER_PIRATE_PAINT.panel));   // piraci: 13, 14
  const palette = uniformArray(rows, 'vec4').setName('fighterPaint');
  const m = new THREE.NodeMaterial();
  m.name = 'Mysliwce:bryla';
  m.lights = false;
  m.fog = false;
  m.transparent = false;
  m.depthWrite = true;
  m.depthTest = true;
  m.side = THREE.FrontSide;
  const vN = varyingProperty('vec3', 'vFtN');
  const vState = varyingProperty('vec4', 'vFtState');
  const vPart = varyingProperty('float', 'vFtPart');
  const vTone = varyingProperty('float', 'vFtTone');
  const vPaint = varyingProperty('float', 'vFtPaint');
  m.positionNode = Fn(() => {
    const iPos = attribute('iPos', 'vec4');
    const iF = attribute('iF', 'vec4');
    const iL = attribute('iL', 'vec4');
    const iS = attribute('iS', 'vec4');
    const aPart = attribute('aPart', 'vec2');
    const part = aPart.x;
    const n = attribute('normal', 'vec3');
    // wieżyczka: obrót wokół lokalnej osi Z (kąt z instancji, tylko część TURRET)
    const isTur = float(1.0).sub(part.sub(P.TURRET).abs().min(1.0)).toVar();
    const ang = iS.y.mul(isTur).toVar();
    const c = cos(ang).toVar();
    const s = sin(ang).toVar();
    const g = positionGeometry;
    const lp = vec3(g.x.mul(c).sub(g.y.mul(s)), g.x.mul(s).add(g.y.mul(c)), g.z).mul(iPos.w).toVar();
    const ln = vec3(n.x.mul(c).sub(n.y.mul(s)), n.x.mul(s).add(n.y.mul(c)), n.z).toVar();
    const f = iF.xyz.toVar();
    const l = iL.xyz.toVar();
    const u = cross(f, l).toVar();
    vN.assign(f.mul(ln.x).add(l.mul(ln.y)).add(u.mul(ln.z)));
    vState.assign(vec4(iF.w, iL.w, iS.x, fract(iS.z.mul(0.6180339))));
    vPart.assign(part);
    vTone.assign(aPart.y);
    vPaint.assign(iS.w);
    return iPos.xyz.add(f.mul(lp.x)).add(l.mul(lp.y)).add(u.mul(lp.z));
  })();
  const engF = vec3(...ENGINE_RGB[1]);
  const engH = vec3(...ENGINE_RGB[0]);
  m.fragmentNode = Fn(() => {
    // maskowanie: rozpad ditheringiem (szum IGN z piksela), widoczność z instancji
    const sc = screenCoordinate.xy;
    const ign = fract(float(52.9829189).mul(fract(dot(sc, vec2(0.06711056, 0.00583715)))));
    If(ign.greaterThan(vState.z), () => { Discard(); });
    const mi = int(vPart.add(0.5)).toVar();
    const side = vState.y.toVar();
    const albedo = palette.element(mi).rgb.toVar();
    If(mi.equal(P.ACCENT), () => {
      albedo.assign(mix(palette.element(ACC).rgb, palette.element(ACC + 1).rgb, side));
    }).ElseIf(mi.equal(P.HULL), () => {
      // malowanie piratów — wartość instancji (mix po atrybucie, ten sam graf i pipeline)
      albedo.assign(mix(albedo, palette.element(ACC + 2).rgb, vPaint).mul(float(0.94).add(vState.w.mul(0.1))));
    }).ElseIf(mi.equal(P.PANEL), () => {
      albedo.assign(mix(albedo, palette.element(ACC + 3).rgb, vPaint));
    });
    // ton płyt (modele z Blendera; bryły zastępcze mają 0,5 — × 1)
    If(mi.equal(P.HULL).or(mi.equal(P.PANEL)).or(mi.equal(P.DARK)).or(mi.equal(P.STEEL)).or(mi.equal(P.COPPER)).or(mi.greaterThanEqual(P.MARS_JASNY)), () => {
      albedo.mulAssign(vTone.sub(0.5).mul(FIGHTER_TONE_GAIN).add(1.0));
    });
    const specK = float(0.35).toVar();
    const specPow = float(20.0).toVar();
    If(mi.equal(P.GLASS), () => {
      specK.assign(2.0); specPow.assign(60.0);
    }).ElseIf(mi.equal(P.DARK).or(mi.equal(P.TURRET)).or(mi.equal(P.STEEL)).or(mi.equal(P.COPPER))
      .or(mi.equal(P.MARS_TYTAN)).or(mi.equal(P.MARS_GRAFIT)).or(mi.equal(P.MARS_STAL)), () => {
      specK.assign(0.7); specPow.assign(32.0);
    });
    const N = normalize(vN).toVar();
    const zeZrodel = swiatlo ? swiatlo(N) : null;
    const L = CARGO_LIGHT.shadowDir;
    const ndl = dot(N, L);
    // otoczenie półkulą (góra jaśniej — czytelna bryła z boku słońca), rozproszone i połysk bez maski słońca
    const amb = float(0.3).add(N.z.mul(0.12));
    const slonce = zeZrodel ? mix(vec3(1.0), zeZrodel.slonce, ZRODLA.nowe) : vec3(1.0);
    // reszta w skali kadłubów, gdzie pełne Słońce to .9 barwy, a tu 1,05
    const reszta = zeZrodel ? mix(vec3(amb), zeZrodel.reszta.mul(1.2), ZRODLA.nowe) : amb;
    const col = albedo.mul(slonce.mul(max(ndl, 0.0).mul(1.05)).add(reszta)).toVar();
    const H = normalize(L.add(vec3(0.0, 0.0, 1.0)));
    col.addAssign(slonce.mul(pow(max(dot(N, H), 0.0), specPow).mul(specK).mul(0.3).mul(select(ndl.greaterThan(0.0), float(1.0), float(0.0)))));
    const outCol = cargoSurfaceCap(max(col, vec3(0.0))).toVar();
    // dysze i lampa bomby: emisja HDR (luminancja > 1 przy ciągu — bloom daje żar)
    const eng = mix(engH, engF, side);
    const emit = vState.x;
    If(mi.equal(P.NOZZLE), () => {
      outCol.assign(outCol.mul(0.35).add(eng.mul(emit.mul(4.0).add(0.3))));
    }).ElseIf(mi.equal(P.LAMP), () => {
      // ton lampy: 0 — czerwona, 1 — zielona, ~0,75 — biała, ~0,31 — błękitna (lampy modeli, świecą stale); 0,5 — dawna lampa
      If(vTone.lessThan(0.25), () => {
        outCol.assign(vec3(...NAV_RGB[0]));
      }).ElseIf(vTone.greaterThan(0.875), () => {
        outCol.assign(vec3(...NAV_RGB[1]));
      }).ElseIf(vTone.greaterThan(0.625), () => {
        outCol.assign(vec3(...NAV_RGB[2]));
      }).ElseIf(vTone.lessThan(0.4), () => {
        outCol.assign(vec3(...NAV_RGB[3]));            // błękitna lampa Marsa (`Mars • lod`)
      }).Else(() => {
        outCol.addAssign(eng.mul(emit.mul(4.0)));
      });
    });
    return vec4(outCol, 1.0);
  })();
  return m;
}

/** Partia jednego rodzaju: jeden rysunek, instancja = poza (położenie, baza nos / lewe skrzydło), emisja, strona, maska. */
export class FighterBatch {
  constructor(scene, data, capacity, material, name) {
    this.capacity = capacity;
    this.radius = data.radius;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3));
    // część i ton (kontrakt: `tone` opcjonalny, 0,5 — obojętny) w jednym atrybucie vec2
    const nv = data.part.length;
    const pt = new Float32Array(nv * 2);
    for (let i = 0; i < nv; i++) { pt[i * 2] = data.part[i]; pt[i * 2 + 1] = data.tone ? data.tone[i] : 0.5; }
    geo.setAttribute('aPart', new THREE.BufferAttribute(pt, 2));
    this.triangles = data.position.length / 9;
    this.data = new Float32Array(capacity * FIGHTER_FLOATS);
    const { buffer, range } = liveBuffer(this.data, FIGHTER_FLOATS);
    this.buffer = buffer;
    this.range = range;
    geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
    geo.setAttribute('iF', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
    geo.setAttribute('iL', new THREE.InterleavedBufferAttribute(buffer, 4, 8));
    geo.setAttribute('iS', new THREE.InterleavedBufferAttribute(buffer, 4, 12));
    geo.instanceCount = 0;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.geometry = geo;
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = FIGHTER_RENDER_ORDER;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.count = 0;
  }

  begin() { this.count = 0; }

  /**
   * Instancja: środek (x, y, z) w scenie względem początku siatki, skala, nos (fx, fy, fz) i lewe skrzydło (lx, ly, lz)
   * — jednostkowe, prostopadłe; emisja (ciąg / lampa), strona 0 / 1, widoczność maskowania, kąt wieżyczki (scena), ziarno,
   * malowanie 0 / 1 (piraci).
   */
  push(x, y, z, scale, fx, fy, fz, lx, ly, lz, emit, side, cloak, turret, seed, paint = 0) {
    if (this.count >= this.capacity) return false;
    const o = this.count++ * FIGHTER_FLOATS;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = scale;
    d[o + 4] = fx; d[o + 5] = fy; d[o + 6] = fz; d[o + 7] = emit;
    d[o + 8] = lx; d[o + 9] = ly; d[o + 10] = lz; d[o + 11] = side;
    d[o + 12] = cloak; d[o + 13] = turret; d[o + 14] = seed; d[o + 15] = paint;
    return true;
  }

  commit() {
    const n = this.count;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n > 0) { this.range.count = n * FIGHTER_FLOATS; this.buffer.needsUpdate = true; }
  }
}
