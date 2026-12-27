// src/3d/fx/lightGrid.js
//
// SIATKA ŚWIATEŁ GRY — jedna wersja scalona z trzech kopii w demach WebGPU
// (dema/asteroidy-webgpu/lights.js — stan z 2026-09-27, najpełniejszy;
// dema/bronie-webgpu/lightGrid.js; dema/rakiety-webgpu/lights.js). Dema zostają na
// swoich kopiach. Różnice kopii i wybór: docs/webgpu/FX-INFRA.md §1.
//
// Setki dynamicznych świateł (błyski luf, trafienia, żar, dysze rakiet, reflektory
// i lampy statków, pioruny) → pula na CPU → siatka komórek w płaszczyźnie XY wokół
// kamery (listy komórek z sum prefiksowych na CPU) → bufory storage na GPU. Tę samą
// siatkę czytają:
//   • materiały powierzchni przez własny `Lighting` three (GridLighting → GridLightsNode,
//     wzór: examples/jsm/tsl/lighting/TiledLightsNode.js) — każde światło komórki idzie
//     przez lightingModel.direct(), jak światło punktowe three;
//   • compute (dym, odłamki, ośrodek smug): `grid.loop(P, cb)` w kernelu.
//
// Dlaczego nie TiledLighting z r183: kafel 32 px mieści 8 świateł (dalsze giną — widać
// kafle), promień rzutu to distance / z bez ogniskowej, a compute nie ma piksela ekranu.
// Tu komórka w świecie ma listę bez limitu, test zasięgu jest w 3D.
//
// UKŁAD WSPÓŁRZĘDNYCH (precyzja, agents.md): świat gry leży przy 5–10 mln j., gdzie
// float32 ma krok 0,5–1 j. Siatka trzyma wszystko WZGLĘDEM POCZĄTKU przy kamerze:
//   lokalne = scena − początek,  scena = (x, −y świata gry, z),
// a różnicę liczy CPU w double (`addWorld`, `toLocalX/Y`). Początek jest w układzie
// SCENY — ten sam, który dają `sceneOriginNearCamera` (src/3d/sceneOrigin.js) i
// `FxPoolOrigin` (gpuPoolOrigin.js), więc pule GPU efektów i siatka mają jedną ramę.
// Materiały obiektów w bezwzględnej pozycji (kadłuby) dostają lokalny punkt z pozycji
// widoku (`localPosition()`: obrót kamery · positionView + (kamera − początek) liczone
// w double) — bez 0,5 j. szumu positionWorld przy 6 mln j.
//
// Światło = 4 × vec4 (LIGHT_FLOATS = 16):
//   L0 = pozycja (lokalna) + zasięg,
//   L1 = barwa × moc + rozpraszanie w ośrodku (pył / smugi reflektorów; 0..1),
//   L2 = oś reflektora (jednostkowa) + cos stożka zewn. (−2 = dookólne),
//   L3 = cos stożka wewn., rozbłysk lampy, mapa cienia (1..n, 0 = bez), właściciel
//        (materiał z `gridLightOwner` pomija światła swojego statku — własne lampy
//        kadłuba liczy jego shader, a własne czerwone lampy przepalały eskortę na różowo).
// Tłumienie jak dawne światła pola gry (fieldLights3D.js, usunięty w zadaniu 21): okno do zera na zasięgu
// × 1/(1 + 4x²); stożek z miękkim brzegiem smoothstep² (bez „łopat wiatraka”).
//
// Bufory (limit storage na etap — PLAN §3): DWA na materiał / kernel — światła (vec4)
// i indeks (uint: [start, liczba] dla każdej komórki, potem listy świateł komórek).
// Dema miały trzy (komórki i listy osobno).

import * as THREE from 'three/webgpu';
import {
  Fn, float, int, uint, vec3, vec4, uniform, attributeArray, Loop, If,
  floor, max, abs, length, smoothstep, dot, normalize,
  positionView, positionWorld, cameraViewMatrix, cameraWorldMatrix, renderGroup
} from 'three/tsl';
import {
  buildDeckLightWorldLamps, buildNavLightClusters, buildRoadLightWorldEmitters, entityDeckLightGain, entityOwnRoadLightCount,
  entityPowerLightGain, getEntityHullLengthWorld
} from '../../game/shipLightRuntime.js';
import { cloakLightGain } from '../../game/cloakLook.js';
import {
  beginHullMountBind, bindHullMount, createHullMountSet, mountHullOf, refreshHullMountSet
} from '../../game/hullMounts.js';

export const LIGHT_CAP = 1536;          // świateł na klatkę (demo asteroid: 1024 przy teście „~4 ms”)
export const GRID_NX = 64;              // komórki siatki w poprzek kadru
export const GRID_NY = 40;
export const ITEM_CAP = 1 << 18;        // wpisów „światło w komórce” na klatkę
export const LIGHT_FLOATS = 16;         // 4 × vec4 na światło
export const GRID_CELLS = GRID_NX * GRID_NY;
export const CELL_WORDS = GRID_CELLS * 2;   // [start, liczba] na komórkę na początku indeksu

/** Dookólne: cos stożka zewnętrznego ≤ −1,5. */
export const OMNI = -2;
// Drugi znacznik dookólny (< -1,5). Kadłub rozpoznaje nim źródła wewnątrz wyrwy.
export const OMNI_WYRWA = -3;

// Jeden zakres wysyłki na atrybut NA STAŁE (three czyści listę w clearUpdateRanges po wysyłce —
// tu wyłączone, więc klatka bez alokacji zmienia tylko `count`). Pierwsza wysyłka (tworzenie
// bufora) i tak kopiuje całą tablicę.
function keepUpdateRanges() {}
function permanentUpdateRange(attr) {
  const range = { start: 0, count: attr.array.length };
  attr.updateRanges.length = 0;
  attr.updateRanges.push(range);
  attr.clearUpdateRanges = keepUpdateRanges;
  return range;
}

// ---------------------------------------------------------------------------
// Profile świateł pola statków (reflektory, światło dookoła, lampy pozycyjne).
//
// Z dema asteroid WebGPU (stan 2026-09-27) — na bazie FIELD_SHIP_LIGHTS z dawnego
// fieldLights3D.js (moduł WebGL, usunięty w zadaniu 21), podkręcone pod światło wolumetryczne
// (prośby użytkownika 2026-09-27: „boczne lepsze niż w WebGL, bo tam ledwo
// świeciły”, reflektory dalekie „delikatnie poszerz”):
//   • spot  — reflektory dalekie (dziób): smuga w pyle z cieniem skał, stożek 36°;
//   • flood — reflektory otoczenia (rufa, burty): moc ×2,6, zasięg ×1,6, stożek 76°
//             z jasnością gasnącą od osi, pochylenie 10°, każdy z mapą cienia;
//   • omni  — światło dookoła kadłuba: w pyle prawie nic (szara mgła na kadr);
//   • nav   — czerwone lampy pozycyjne: czerwona poświata w pyle.
export const FIELD_SHIP_LIGHTS = Object.freeze({
  spot: Object.freeze({ rangeMul: 6.5, minRange: 2600, maxRange: 14000, coneDeg: 36, innerFrac: 0.45, intensity: 2.6, color: Object.freeze([1.0, 0.94, 0.84]), z: 140, tiltDeg: 5, beam: 1.0, scatter: 0.8, flare: 1 }),
  omni: Object.freeze({ rangeMul: 1.15, minRange: 700, maxRange: 2800, intensity: 0.5, color: Object.freeze([0.74, 0.84, 1.0]), z: 320, scatter: 0.06 }),
  flood: Object.freeze({ rangeMul: 0.9, minRange: 800, maxRange: 3400, coneDeg: 76, innerFrac: 0.0, intensity: 2.8, color: Object.freeze([0.9, 0.95, 1.0]), z: 70, tiltDeg: 10, beam: 0.8, flare: 0.45, scatter: 0.16 }),
  nav: Object.freeze({ intensity: 0.075, z: 40, rangeMul: 1.0, minRange: 320, scatter: 0.2 })
});

// Pod stropem olbrzyma (tunel, jaskinia): reflektory pochylone do dna, szersze
// światło dookoła (jak CAVE_SHIP_LIGHTS w demie WebGL).
export const CAVE_SHIP_LIGHTS = Object.freeze({
  spot: Object.freeze({ ...FIELD_SHIP_LIGHTS.spot, tiltDeg: 14 }),
  omni: Object.freeze({ ...FIELD_SHIP_LIGHTS.omni, rangeMul: 3.2, maxRange: 6500, intensity: 0.8, scatter: 0.04 }),
  flood: Object.freeze({ ...FIELD_SHIP_LIGHTS.flood, tiltDeg: 18 }),
  nav: FIELD_SHIP_LIGHTS.nav
});

// ---------------------------------------------------------------------------
// Siatka

/**
 * Siatka świateł: pula (CPU) + bufory storage (GPU) + pętla TSL po światłach komórki.
 *
 * Klatka: `begin(originX, originY)` → `add` / `addWorld` … → `build(x0, y0, x1, y1)`
 * (prostokąt LOKALNY kadru z zapasem) → render / compute czytają bufory.
 */
export class LightGrid {
  constructor({ name = 'fxGrid' } = {}) {
    this.name = name;
    // Bufory pisze tylko CPU → w compute też tylko do odczytu (`var<storage, read>`).
    this.lightNode = attributeArray(LIGHT_CAP * 4, 'vec4').setName(`${name}Lights`).toReadOnly();
    this.indexNode = attributeArray(CELL_WORDS + ITEM_CAP, 'uint').setName(`${name}Index`).toReadOnly();
    this.lights = this.lightNode.value.array;     // Float32Array (LIGHT_CAP × 16)
    this.index = this.indexNode.value.array;      // Uint32Array (komórki + listy)
    // Zakresy wysyłki na stałe (12-B): three czyści listę zakresów po każdej wysyłce, a ponowne
    // addUpdateRange alokowało obiekt i tablicę na klatkę — build() zmienia tylko `count`.
    this._lightRange = permanentUpdateRange(this.lightNode.value);
    this._indexRange = permanentUpdateRange(this.indexNode.value);
    this._counts = new Uint32Array(GRID_CELLS);
    this._x0 = new Int16Array(LIGHT_CAP);
    this._x1 = new Int16Array(LIGHT_CAP);
    this._y0 = new Int16Array(LIGHT_CAP);
    this._y1 = new Int16Array(LIGHT_CAP);
    // Uniformy siatki w grupie `render` (jeden wspólny bufor, odświeżany raz na
    // render() / compute()) — nie w buforze każdego obiektu osobno.
    // Prostokąt siatki (lokalny) i odwrotność komórki — do wyszukania komórki na GPU.
    this.rect = uniform(new THREE.Vector2()).setName(`${name}Rect`).setGroup(renderGroup);
    this.invCell = uniform(new THREE.Vector2(1, 1)).setName(`${name}InvCell`).setGroup(renderGroup);
    // Mnożnik wszystkich świateł siatki (przełącznik, panel).
    this.gain = uniform(1).setName(`${name}Gain`).setGroup(renderGroup);
    // Kamera passa względem początku siatki (double na CPU → mała liczba na GPU),
    // raz na wywołanie render() — dla `localPosition()` materiałów.
    this.camLocal = uniform(new THREE.Vector3()).setName(`${name}CamLocal`).setGroup(renderGroup)
      .onRenderUpdate(({ camera }) => {
        if (!camera) return;
        const e = camera.matrixWorld.elements;
        this.camLocal.value.set(e[12] - this.originX, e[13] - this.originY, e[14]);
      });
    // Mapy cienia reflektorów (np. ShadowAtlas dema asteroid, zadanie 21):
    // obiekt z `visibility(indeksNode, P) → float` — światło z L3.z > 0 gaśnie za skałą.
    // Ustaw PRZED budową materiałów i kerneli.
    this.shadows = null;
    // Początek siatki (scena, double) — zmienia go tylko begin().
    this.originX = 0;
    this.originY = 0;
    // Prostokąt odrzucania i budowy (lokalny); brak = bez odrzucania w add().
    this.hasBounds = false;
    this.bx0 = 0; this.by0 = 0; this.bx1 = 0; this.by1 = 0;
    this.count = 0;
    // numer klatki świateł (rośnie w begin) — znacznik „okręt ma już światła pola w tej klatce” (shipLightsAdded)
    this.serial = 0;
    this.itemsUsed = 0;
    this.dropped = 0;
    this.culled = 0;
    this.cellW = 1;
    this.cellH = 1;
    this.stats = { lights: 0, items: 0, maxPerCell: 0, dropped: 0, culled: 0 };
  }

  // --- CPU -----------------------------------------------------------------

  /**
   * Nowa klatka świateł. `originX/Y` — początek w układzie SCENY (x, −y świata gry),
   * np. z `FxPoolOrigin` albo `sceneOriginNearCamera`; bez argumentów zostaje poprzedni.
   * Kasuje prostokąt odrzucania (ustaw go ponownie przez `setBounds`).
   */
  begin(originX = this.originX, originY = this.originY) {
    this.originX = Number.isFinite(originX) ? originX : 0;
    this.originY = Number.isFinite(originY) ? originY : 0;
    // numer klatki świateł (znacznik „ten okręt ma już światła w tej klatce” — addShipLights / shipLightsAdded)
    this.serial = ((this.serial | 0) + 1) | 0;
    this.count = 0;
    this.culled = 0;
    this.hasBounds = false;
    return this;
  }

  /**
   * Prostokąt LOKALNY kadru (z zapasem): światła, których koło zasięgu go nie
   * dotyka, `add` odrzuca (nie zajmują puli); `build()` bez argumentów go używa.
   */
  setBounds(x0, y0, x1, y1) {
    this.bx0 = Math.min(x0, x1); this.bx1 = Math.max(x0, x1);
    this.by0 = Math.min(y0, y1); this.by1 = Math.max(y0, y1);
    this.hasBounds = true;
    return this;
  }

  /** Początek w układzie ŚWIATA gry (ox, oy) — dla kodu z dem: lokalne = (x − ox, −(y − oy)). */
  get worldOriginX() { return this.originX; }
  get worldOriginY() { return -this.originY; }

  /** Świat gry → lokalne siatki (double). */
  toLocalX(worldX) { return worldX - this.originX; }
  toLocalY(worldY) { return -worldY - this.originY; }

  // Gotowy rekord LIGHT_FLOATS (lokalny, z osią jednostkową). W pętli lamp V8
  // pakuje ułamki przekazane osobno do add() w obiekty na stercie.
  addPacked(p) {
    if (p.length !== LIGHT_FLOATS || !this._accept(p[0], p[1], p[2], p[3], p[4], p[5], p[6])) return -1;
    this.lights.set(p, this.count * LIGHT_FLOATS);
    return this.count++;
  }

  _accept(x, y, z, range, r, g, b) {
    if (!(range > 1) || !(r + g + b > 1e-5) || !Number.isFinite(range)) return false;
    if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) return false;
    if (this.hasBounds && (x + range < this.bx0 || x - range > this.bx1 || y + range < this.by0 || y - range > this.by1)) {
      this.culled++;
      return false;
    }
    return this.count < LIGHT_CAP;
  }

  /**
   * Dodaje światło we współrzędnych LOKALNYCH (scena − początek). Zwraca indeks albo
   * −1 (pula pełna, zerowa barwa / zasięg, poza prostokątem kadru).
   * cosOuter ≤ −1,5 = dookólne; oś (dx, dy, dz) nie musi być jednostkowa.
   */
  add(x, y, z, range, r, g, b, scatter = 0.5, dx = 0, dy = 0, dz = -1, cosOuter = OMNI, cosInner = 0, flare = 0, shadow = 0, owner = 0) {
    if (!this._accept(x, y, z, range, r, g, b)) return -1;
    let co = cosOuter;
    let ci = cosInner;
    let ax = 0;
    let ay = 0;
    let az = -1;
    if (co > -1.5) {
      const al = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (al > 1e-6) {
        ax = dx / al; ay = dy / al; az = dz / al;
        // smoothstep(e0, e1, x) z e0 ≥ e1 jest w WGSL nieokreślony (NaN w HalfFloat
        // rozlałby bloom na cały ekran) — stożek wewnętrzny zawsze węższy od zewnętrznego.
        if (!(co < 1)) co = 0.9999;
        if (!(ci > co + 1e-4)) ci = Math.min(1, co + 1e-4);
      } else {
        co = OMNI;
      }
    }
    const i = this.count++;
    const o = i * LIGHT_FLOATS;
    const L = this.lights;
    L[o] = x; L[o + 1] = y; L[o + 2] = z; L[o + 3] = range;
    L[o + 4] = r; L[o + 5] = g; L[o + 6] = b; L[o + 7] = scatter;
    L[o + 8] = ax; L[o + 9] = ay; L[o + 10] = az; L[o + 11] = co;
    L[o + 12] = ci; L[o + 13] = flare; L[o + 14] = shadow; L[o + 15] = owner;
    return i;
  }

  /** Jak `add`, ale pozycja w układzie ŚWIATA gry (x, y; z sceny) — różnica w double. */
  addWorld(worldX, worldY, z, range, r, g, b, scatter = 0.5, dx = 0, dy = 0, dz = -1, cosOuter = OMNI, cosInner = 0, flare = 0, shadow = 0, owner = 0) {
    return this.add(worldX - this.originX, -worldY - this.originY, z, range, r, g, b, scatter, dx, dy, dz, cosOuter, cosInner, flare, shadow, owner);
  }

  /**
   * Buduje listy komórek dla prostokąta LOKALNEGO [x0, x1] × [y0, y1] (bez argumentów —
   * prostokąt z `setBounds`) i oznacza użyte zakresy buforów do wysłania na GPU.
   */
  build(x0, y0, x1, y1) {
    if (x0 === undefined) {
      if (this.hasBounds) { x0 = this.bx0; y0 = this.by0; x1 = this.bx1; y1 = this.by1; }
      else { x0 = -1; y0 = -1; x1 = 1; y1 = 1; }
    }
    const nx = GRID_NX;
    const ny = GRID_NY;
    const cw = Math.max(1, (x1 - x0) / nx);
    const ch = Math.max(1, (y1 - y0) / ny);
    this.cellW = cw;
    this.cellH = ch;
    this.rect.value.set(x0, y0);
    this.invCell.value.set(1 / cw, 1 / ch);
    const counts = this._counts;
    counts.fill(0);
    const L = this.lights;
    const n = this.count;
    for (let i = 0; i < n; i++) {
      const o = i * LIGHT_FLOATS;
      const lx = L[o];
      const ly = L[o + 1];
      const range = L[o + 3];
      let bx0 = lx - range;
      let bx1 = lx + range;
      let by0 = ly - range;
      let by1 = ly + range;
      if (L[o + 11] > -1.5) {
        // Reflektor węższy niż półsfera: prostokąt wycinka koła — wierzchołek, końce łuku (oś w płaszczyźnie
        // obrócona o ±połowę kąta: cos / sin z cosinusa stożka, bez trig) i te kierunki osi układu, które leżą
        // w wycinku (tam łuk sięga pełnego promienia). Nadzbiór dawnych 9 próbek łuku (próbki leżą na łuku),
        // więc komórki świateł ⊇ dawnych — obraz bez zmian (klatka workera 2026-11-02: 9 × cos / sin na
        // reflektor na klatkę, 0,09 ms w bitwie).
        const ax = L[o + 8];
        const ay = L[o + 9];
        const al = Math.sqrt(ax * ax + ay * ay);
        const cosH = L[o + 11];
        if (al > 1e-4 && cosH > 0) {
          const bx = ax / al;
          const by = ay / al;
          const sinH = Math.sqrt(Math.max(0, 1 - cosH * cosH));
          const rr = range * 1.05;
          bx0 = bx1 = lx;
          by0 = by1 = ly;
          // końce łuku: kąt osi − połowa i + połowa
          let px = lx + (bx * cosH + by * sinH) * rr;
          let py = ly + (by * cosH - bx * sinH) * rr;
          if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py;
          px = lx + (bx * cosH - by * sinH) * rr;
          py = ly + (by * cosH + bx * sinH) * rr;
          if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py;
          // kierunek osi układu w wycinku ⟺ jego cosinus z osią reflektora ≥ cosinus połowy kąta
          if (bx >= cosH && lx + rr > bx1) bx1 = lx + rr;
          if (-bx >= cosH && lx - rr < bx0) bx0 = lx - rr;
          if (by >= cosH && ly + rr > by1) by1 = ly + rr;
          if (-by >= cosH && ly - rr < by0) by0 = ly - rr;
          const pad = range * 0.06;
          bx0 -= pad; bx1 += pad; by0 -= pad; by1 += pad;
        }
      }
      const cx0 = Math.max(0, Math.floor((bx0 - x0) / cw));
      const cx1 = Math.min(nx - 1, Math.floor((bx1 - x0) / cw));
      const cy0 = Math.max(0, Math.floor((by0 - y0) / ch));
      const cy1 = Math.min(ny - 1, Math.floor((by1 - y0) / ch));
      if (!(cx0 <= cx1 && cy0 <= cy1)) {
        // Poza prostokątem: jawny pusty zakres. Surowe granice światła daleko od kadru
        // (np. −40 000 komórek) przepełniały Int16Array w kopiach dem — zawinięty zakres
        // dawał setki tysięcy pustych iteracji na klatkę (a w scalonym indeksie
        // zapis poza komórkami).
        this._x0[i] = 1; this._x1[i] = 0; this._y0[i] = 1; this._y1[i] = 0;
        continue;
      }
      this._x0[i] = cx0; this._x1[i] = cx1; this._y0[i] = cy0; this._y1[i] = cy1;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) counts[cy * nx + cx]++;
      }
    }
    // Sumy prefiksowe: komórka c = [start (bezwzględny w indeksie), wpisane].
    const I = this.index;
    let total = 0;
    let maxPer = 0;
    for (let c = 0; c < GRID_CELLS; c++) {
      const k = Math.min(counts[c], Math.max(0, ITEM_CAP - total));
      I[c * 2] = CELL_WORDS + total;
      I[c * 2 + 1] = 0;
      if (counts[c] > maxPer) maxPer = counts[c];
      total += k;
    }
    let dropped = 0;
    for (let i = 0; i < n; i++) {
      const cx0 = this._x0[i];
      const cx1 = this._x1[i];
      const cy0 = this._y0[i];
      const cy1 = this._y1[i];
      if (cx0 > cx1 || cy0 > cy1) continue;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const c = cy * nx + cx;
          const filled = I[c * 2 + 1];
          const at = I[c * 2] + filled;
          if (at >= CELL_WORDS + ITEM_CAP || filled >= counts[c]) { dropped++; continue; }
          I[at] = i;
          I[c * 2 + 1] = filled + 1;
        }
      }
    }
    this.itemsUsed = total;
    this.dropped = dropped;
    this._lightRange.count = Math.max(1, n) * LIGHT_FLOATS;
    this.lightNode.value.needsUpdate = true;
    this._indexRange.count = CELL_WORDS + total;
    this.indexNode.value.needsUpdate = true;
    const s = this.stats;
    s.lights = n;
    s.items = total;
    s.maxPerCell = maxPer;
    s.dropped = dropped;
    s.culled = this.culled;
    return this;
  }

  /**
   * Lustro CPU pętli `loop` (bez map cienia): suma barwa × tłumienie × stożek świateł
   * komórki punktu LOKALNEGO (px, py, pz). Do testów i zapytań CPU (np. HUD). `out` =
   * { r, g, b, n } — n = liczba świateł, które dały wkład.
   */
  sampleCpu(px, py, pz, skipOwner = null, out = { r: 0, g: 0, b: 0, n: 0 }) {
    out.r = 0; out.g = 0; out.b = 0; out.n = 0;
    const rect = this.rect.value;
    const inv = this.invCell.value;
    const cx = Math.floor((px - rect.x) * inv.x);
    const cy = Math.floor((py - rect.y) * inv.y);
    if (cx < 0 || cy < 0 || cx >= GRID_NX || cy >= GRID_NY) return out;
    const c = cy * GRID_NX + cx;
    const I = this.index;
    const L = this.lights;
    const k = this.gain.value;
    for (let it = I[c * 2], end = I[c * 2] + I[c * 2 + 1]; it < end; it++) {
      const o = I[it] * LIGHT_FLOATS;
      const dx = L[o] - px;
      const dy = L[o + 1] - py;
      const dz = L[o + 2] - pz;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const x = dist / Math.max(L[o + 3], 1);
      if (!(x < 1)) continue;
      if (skipOwner !== null && skipOwner >= 0.5 && Math.abs(L[o + 15] - skipOwner) <= 0.5) continue;
      const win = 1 - x * x;
      let att = (win * win) / (x * x * 4 + 1);
      if (L[o + 11] > -1.5) {
        const inv = 1 / Math.max(dist, 1e-3);
        const cosA = -(dx * inv * L[o + 8] + dy * inv * L[o + 9] + dz * inv * L[o + 10]);
        const e0 = L[o + 11];
        const e1 = L[o + 12];
        const t = Math.max(0, Math.min(1, (cosA - e0) / (e1 - e0)));
        const cone = t * t * (3 - 2 * t);
        att *= cone * cone;
      }
      out.r += L[o + 4] * k * att;
      out.g += L[o + 5] * k * att;
      out.b += L[o + 6] * k * att;
      out.n++;
    }
    return out;
  }

  // --- TSL -----------------------------------------------------------------

  /**
   * TSL: pętla po światłach komórki punktu P (vec3, układ LOKALNY siatki). Dla każdego
   * światła w zasięgu woła cb({ poz, toL, att, col, scatter, dist, flare, owner, x, range }):
   *   poz — położenie światła (układ siatki), toL — wektor jednostkowy od P do światła, att — tłumienie × stożek × cień,
   *   col — barwa × moc × gain, scatter — rozpraszanie w ośrodku (L1.w),
   *   dist — odległość, flare — rozbłysk lampy (L3.y), owner — właściciel (L3.w),
   *   x — odległość / zasięg, range — zasięg (kadłuby skupiają zanik świateł efektów po swojemu —
   *   hullLighting.tsl.js).
   * skipOwner (węzeł float) pomija światła tego właściciela; właściciele to liczby
   * ≥ 1, wartość < 0,5 (0 = „bez właściciela”) niczego nie pomija — inaczej materiał
   * bez statku gasiłby wszystkie światła efektów (mają właściciela 0). Zmienna pętli
   * ma jawną nazwę (`gridItem`) — można zagnieżdżać w innych `Loop`.
   */
  loop(P, cb, skipOwner = null) {
    const idx = this.indexNode;
    const lights = this.lightNode;
    const c = floor(P.xy.sub(this.rect).mul(this.invCell)).toVar();
    If(c.x.greaterThanEqual(0.0).and(c.y.greaterThanEqual(0.0)).and(c.x.lessThan(GRID_NX)).and(c.y.lessThan(GRID_NY)), () => {
      const cell = uint(int(c.y).mul(GRID_NX).add(int(c.x))).mul(uint(2)).toVar();
      const start = idx.element(cell).toVar();
      const end = start.add(idx.element(cell.add(uint(1)))).toVar();
      Loop({ start, end, type: 'uint', condition: '<', name: 'gridItem' }, ({ gridItem }) => {
        const li = idx.element(gridItem).mul(uint(4)).toVar();
        const L0 = lights.element(li).toVar();
        const d = L0.xyz.sub(P).toVar();
        const dist = length(d).toVar();
        const x = dist.div(max(L0.w, 1.0)).toVar();
        const L3 = lights.element(li.add(uint(3))).toVar();
        const use = skipOwner
          ? x.lessThan(1.0).and(skipOwner.lessThan(0.5).or(abs(L3.w.sub(skipOwner)).greaterThan(0.5)))
          : x.lessThan(1.0);
        If(use, () => {
          const L1 = lights.element(li.add(uint(1))).toVar();
          const L2 = lights.element(li.add(uint(2))).toVar();
          const x2 = x.mul(x);
          const win = float(1.0).sub(x2);
          const att = win.mul(win).div(x2.mul(4.0).add(1.0)).toVar();
          const toL = d.div(max(dist, 1e-3)).toVar();
          If(L2.w.greaterThan(-1.5), () => {
            // Stożek z miękkim brzegiem (smoothstep²). Oś jest jednostkowa (add()),
            // stożek wewnętrzny zawsze węższy od zewnętrznego (brak NaN ze smoothstep).
            const cone = smoothstep(L2.w, L3.x, dot(toL.negate(), L2.xyz));
            att.mulAssign(cone.mul(cone));
          });
          if (this.shadows) {
            If(L3.z.greaterThan(0.5).and(att.greaterThan(1e-4)), () => {
              att.mulAssign(this.shadows.visibility(L3.z, P));
            });
          }
          cb({ poz: L0.xyz, toL, att, col: L1.xyz.mul(this.gain), scatter: L1.w, dist, flare: L3.y, owner: L3.w, cosOuter: L2.w, x, range: L0.w });
        });
      });
    });
  }

  /**
   * TSL: jak `loop`, ale dla punktów NAD SOBĄ — P i P + (0, 0, dz) dla każdego dz z `dzs` (węzły float). Ta sama komórka
   * siatki (xy bez zmian), więc JEDNA pętla po liście świateł komórki zamiast osobnej na punkt: odczyt indeksu i świateł
   * raz na światło, tłumienie, stożek i cień jak w `loop`, osobno dla każdego punktu. Woła cb({ att: [att_P, att_1, …],
   * col, scatter }) dla każdego światła w zasięgu KTÓREGOKOLWIEK punktu — att punktu poza zasięgiem = 0. Bez skipOwner.
   * Pył hal (gasFieldLayer.js): światło warstwy tylnej i dwie wysokości mgiełki snopów — w hali K-7 przy Ultra trzy
   * osobne pętle kosztowały ~1,5 ms GPU na klatkę (2026-11-15, docs/AUDYT-misja1-hala-baza-2026-11-15.md).
   */
  loopHeights(P, dzs, cb) {
    const idx = this.indexNode;
    const lights = this.lightNode;
    const c = floor(P.xy.sub(this.rect).mul(this.invCell)).toVar();
    If(c.x.greaterThanEqual(0.0).and(c.y.greaterThanEqual(0.0)).and(c.x.lessThan(GRID_NX)).and(c.y.lessThan(GRID_NY)), () => {
      const cell = uint(int(c.y).mul(GRID_NX).add(int(c.x))).mul(uint(2)).toVar();
      const start = idx.element(cell).toVar();
      const end = start.add(idx.element(cell.add(uint(1)))).toVar();
      const pts = [P, ...dzs.map((dz) => P.add(vec3(0.0, 0.0, dz)).toVar())];
      Loop({ start, end, type: 'uint', condition: '<', name: 'gridItemH' }, ({ gridItemH }) => {
        const li = idx.element(gridItemH).mul(uint(4)).toVar();
        const L0 = lights.element(li).toVar();
        const ds = [], dists = [], xs = [];
        for (const Pk of pts) {
          const d = L0.xyz.sub(Pk).toVar();
          const dist = length(d).toVar();
          ds.push(d); dists.push(dist); xs.push(dist.div(max(L0.w, 1.0)).toVar());
        }
        let any = xs[0].lessThan(1.0);
        for (let k = 1; k < xs.length; k++) any = any.or(xs[k].lessThan(1.0));
        If(any, () => {
          const L1 = lights.element(li.add(uint(1))).toVar();
          const L2 = lights.element(li.add(uint(2))).toVar();
          const L3 = lights.element(li.add(uint(3))).toVar();
          const atts = [];
          for (let k = 0; k < pts.length; k++) {
            const x = xs[k];
            const att = float(0.0).toVar();
            If(x.lessThan(1.0), () => {
              const x2 = x.mul(x);
              const win = float(1.0).sub(x2);
              att.assign(win.mul(win).div(x2.mul(4.0).add(1.0)));
              const toL = ds[k].div(max(dists[k], 1e-3)).toVar();
              If(L2.w.greaterThan(-1.5), () => {
                const cone = smoothstep(L2.w, L3.x, dot(toL.negate(), L2.xyz));
                att.mulAssign(cone.mul(cone));
              });
              if (this.shadows) {
                If(L3.z.greaterThan(0.5).and(att.greaterThan(1e-4)), () => {
                  att.mulAssign(this.shadows.visibility(L3.z, pts[k]));
                });
              }
            });
            atts.push(att);
          }
          cb({ att: atts, col: L1.xyz.mul(this.gain), scatter: L1.w });
        });
      });
    });
  }

  /**
   * TSL: punkt powierzchni w układzie LOKALNYM siatki dla materiałów.
   *   'view'  (domyślnie) — obrót kamery · positionView + (kamera − początek) liczone w
   *           double na CPU (`camLocal`): dokładne także przy 6–10 mln j.
   *           (`positionView` z `highPrecision` = modelViewMatrix z CPU w double);
   *   'world' — positionWorld − początek (float32 na GPU: ~0,5–1 j. szumu przy 6 mln j.;
   *           dla oświetlenia zwykle bez znaczenia, tańsze o jedno mnożenie macierzy).
   */
  localPosition(mode = 'view') {
    if (mode === 'world') {
      if (!this._originNode) {
        this._originNode = uniform(new THREE.Vector3()).setName(`${this.name}Origin`).setGroup(renderGroup)
          .onRenderUpdate(() => { this._originNode.value.set(this.originX, this.originY, 0); });
      }
      return positionWorld.sub(this._originNode);
    }
    return cameraWorldMatrix.mul(vec4(positionView, 0.0)).xyz.add(this.camLocal);
  }
}

// ---------------------------------------------------------------------------
// Oświetlenie materiałów

/**
 * Włącza siatkę świateł w materiale (tryb 'optIn' GridLighting). `owner` — węzeł
 * (np. `uniform(0).onObjectUpdate(({ object }) => object.userData.lightOwner || 0)`
 * — JEDEN wspólny dla materiałów wariantu, żeby dzieliły program) albo liczba ≥ 1:
 * światła z tym właścicielem materiał pomija (0 = bez właściciela, nic nie pomija).
 * Flaga jest zwykłym polem materiału, więc wchodzi do klucza programu
 * (RenderObject.getMaterialCacheKey) — materiał z siatką i bez niej nie dzielą programu.
 */
export function enableGridLights(material, owner = null) {
  material.gridLights = true;
  if (owner && owner.isNode) material.gridLightOwner = owner;
  else if (typeof owner === 'number' && owner >= 0.5) material.gridLightOwner = float(owner);
  return material;
}

/**
 * LightsNode sceny + siatka świateł. Tryb 'optIn' (gra): siatkę czytają tylko
 * materiały z `gridLights === true` — planety, tło, stacje, ring bez zmian (kod i obraz).
 * Tryb 'all' (jak dema): każdy oświetlany materiał poza `gridLights === false`.
 */
export class GridLightsNode extends THREE.LightsNode {
  static get type() { return 'FxGridLightsNode'; }

  constructor(grid, mode = 'optIn', positionMode = 'view') {
    super();
    // znacznik dla haków modelu światła (`input.lightNode` w direct()): światło z siatki, nie światło sceny —
    // maska słońca go nie gasi (sunShadowMask.js), modele okrętów ważą je cieniem (shipLight3D.tsl.js)
    this.isGridLightsNode = true;
    this.grid = grid;
    this.mode = mode;
    this.positionMode = positionMode;
  }

  get hasLights() {
    return this.mode === 'all' ? true : super.hasLights;
  }

  /** Czy materiał budowany w `builder` czyta siatkę. */
  usesGrid(material) {
    if (!material) return false;
    return this.mode === 'all' ? material.gridLights !== false : material.gridLights === true;
  }

  setupLights(builder, lightNodes) {
    const material = builder.material;
    if (!this.usesGrid(material)) {
      super.setupLights(builder, lightNodes);
      return;
    }
    const reflected = builder.context.reflectedLight;
    // Kolejność deklaracji przed pętlą (jak w TiledLightsNode): zmienne światła
    // bezpośredniego muszą istnieć poza zasięgiem pętli.
    reflected.directDiffuse.toStack();
    reflected.directSpecular.toStack();
    super.setupLights(builder, lightNodes);
    const grid = this.grid;
    // `lightOwner` — nazwa pola z dem (kadłuby dema asteroid / rakiet).
    const owner = material.gridLightOwner ?? material.lightOwner ?? null;
    const skip = owner && owner.isNode ? owner : (typeof owner === 'number' && owner >= 0.5 ? float(owner) : null);
    // `gridLightsGate` (węzeł float, opcjonalny): pętla tylko przy wartości > 0,5 — bramka w biegu bez przebudowy
    // (modele okrętów, shipLight3D.tsl.js — ?statkiSiatka=1).
    const gate = material.gridLightsGate && material.gridLightsGate.isNode ? material.gridLightsGate : null;
    Fn(() => {
      const body = () => {
        const P = grid.localPosition(this.positionMode).toVar();
        grid.loop(P, ({ toL, att, col, x, range, owner, cosOuter }) => {
          const Lv = normalize(cameraViewMatrix.mul(vec4(toL, 0.0)).xyz);
          // `gridLight` — składniki światła dla haków modelu (modele okrętów: skupiony zanik błysków, shipLight3D.tsl.js);
          // model bez haka czyta tylko lightColor
          builder.lightsNode.setupDirectLight(builder, this, { lightDirection: Lv, lightColor: col.mul(att), gridLight: { att, col, x, range, owner, cosOuter } });
        }, skip);
      };
      if (gate) If(gate.greaterThan(0.5), body);
      else body();
    }, 'void')();
  }
}

/**
 * System oświetlenia renderera: światła sceny (słońce itd.) + siatka świateł.
 * `renderer.lighting = new GridLighting(grid)` PRZED pierwszym renderem sceny.
 * Własna mapa scena → węzeł (bazowy `Lighting` trzyma ją w zmiennej modułu: węzeł
 * utworzony przez poprzedni system oświetlenia zostałby dla tej sceny na zawsze).
 */
export class GridLighting extends THREE.Lighting {
  constructor(grid, { mode = 'optIn', positionMode = 'view' } = {}) {
    super();
    this.grid = grid;
    this.mode = mode;
    this.positionMode = positionMode;
    this._nodes = new WeakMap();
  }

  createNode(lights = []) {
    return new GridLightsNode(this.grid, this.mode, this.positionMode).setLights(lights);
  }

  getNode(scene, camera) {
    if (scene.isQuadMesh) return super.getNode(scene, camera);
    let node = this._nodes.get(scene);
    if (node === undefined) {
      node = this.createNode();
      this._nodes.set(scene, node);
    }
    return node;
  }
}

// ---------------------------------------------------------------------------
// Światła pola statku (port FieldLights.addShip z dawnego fieldLights3D.js przez
// dema/asteroidy-webgpu/lights.js) — bez alokacji na wywołanie po stronie siatki.

// POZA ŚWIATEŁ (opts.pose — 2026-10-29, zgłoszenie „snopy front i pomocnicze drżą”): poza, w której rysuje się kadłub
// (gracz: poza renderu z interpolacji — RenderWorld.playerPose, jak hexShips3D.getInterpolatedRenderPose), zamiast
// pozy końca kroku fizyki z encji. Getterami w opcjach emiterów i grup lamp (shipLightRuntime: getPosition / getAngle —
// brak pozy = null / NaN, czyli poza encji), bez alokacji na wywołanie.
const _pose = { on: false, x: 0, y: 0, angle: 0 };
const _poseXY = { x: 0, y: 0 };
function poseGetPosition() {
  if (!_pose.on) return null;
  _poseXY.x = _pose.x;
  _poseXY.y = _pose.y;
  return _poseXY;
}
// Kąt sprite'a jak getEntityLightAngle kadłuba: kąt pozy + obrót sprite'a encji.
function poseGetAngle(entity) {
  return _pose.on ? _pose.angle + (Number(entity?.capitalProfile?.spriteRotation) || 0) : NaN;
}

// Okręty, którym ktoś dodał już światła pola w tej klatce siatki (pas asteroid — `_addShipLights`): drugi dodający
// (światła modeli poza pasem, shipModelLights3D.js) pyta `shipLightsAdded` i nie dubluje reflektorów ani lamp.
const _shipLit = new WeakMap();
/** Czy `addShipLights` szło już dla encji w bieżącej klatce siatki (od ostatniego `grid.begin`). */
export function shipLightsAdded(grid, entity) {
  return !!entity && _shipLit.get(entity) === (grid.serial | 0);
}

// Właściciel świateł WIDZIANYCH TYLKO PRZEZ MODELE okrętów (shipModelLights3D.js): skóra sprite'a kadłubów i proxy
// ruchu pomija go (`uGridOwner`) — własne lampy i reflektory innych okrętów liczy ich shader z payloadu, a światło
// z siatki dublowałoby je. Poza zakresem numerów pasa (AsteroidBelt._ownerOf liczy od 1).
export const MODEL_LIGHT_OWNER = 4000;

const _one = [null];
const _emitters = [];
const _decks = [];
const _deckOptions = { out: _decks, getPosition: poseGetPosition, getAngle: poseGetAngle };
const _clusters = [];
const _emitterOptions = { out: _emitters, maxEmitters: 12, getPosition: poseGetPosition, getAngle: poseGetAngle };
const _navOptions = { out: _clusters, time: 0, getPosition: poseGetPosition, getAngle: poseGetAngle };
const _far = [];
let _farCount = 0;
const _farInfo = { n: 0, x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, coneDeg: 36, range: 0, shadow: 0 };
const _axis = { ax: 0, ay: 0, az: 0 };
const NO_OPTS = Object.freeze({});

function spotAxis(dirX, dirY, tiltDeg, out) {
  const tilt = (tiltDeg ?? 0) * Math.PI / 180;
  const len = Math.hypot(dirX, dirY) || 1;
  out.ax = (dirX / len) * Math.cos(tilt);
  out.ay = -(dirY / len) * Math.cos(tilt);
  out.az = -Math.sin(tilt);
  return out;
}

function pushFar(x, y, dx, dy) {
  let f = _far[_farCount];
  if (!f) f = _far[_farCount] = { x: 0, y: 0, dx: 0, dy: 0, ax: 0, ay: 0, az: 0 };
  f.x = x; f.y = y; f.dx = dx; f.dy = dy;
  _farCount++;
}

// Zastępcza para reflektorów na dziobie (okręt bez własnych `road`) na kadłubie belkowym gaśnie z dziobem —
// komórka pod lampą martwa albo odcięta odłamem (hullMounts.js), jak lampy edytora. Wiązanie raz na encję
// i położenie pary (długość kadłuba), żywotność przy zmianie ciała. Zwraca maskę: bit 0 — lewa (s = −1), bit 1 — prawa.
const _bowPairs = new WeakMap();
function bowPairAlive(entity, along, side) {
  const hull = mountHullOf(entity);
  if (!hull) return 3;
  let rec = _bowPairs.get(entity);
  if (rec === undefined) {
    rec = { along: NaN, side: NaN, set: createHullMountSet() };
    _bowPairs.set(entity, rec);
  }
  const set = rec.set;
  if (rec.along !== along || rec.side !== side || set.lineage !== hull.dmgKey) {
    const rest = beginHullMountBind(set, hull, 2);
    const k = 1 / Math.max(1e-6, hull.scale);   // j. świata → px sprite'a
    set.cells[0] = bindHullMount(hull, along * k, -side * k, rest);
    set.cells[1] = bindHullMount(hull, along * k, side * k, rest);
    rec.along = along;
    rec.side = side;
  }
  refreshHullMountSet(set, hull, entity);
  return set.alive[0] | (set.alive[1] << 1);
}

// RAMA 3D (`opts.pose.rama` = { pos, R }, osie sceny, R wierszami; nowa gra): lampy układają się jak na płaszczyźnie gry, a rama
// przenosi je razem z kadłubem. Bez niej reflektory okrętu nad planetą świeciły w płaszczyźnie z = 0, tysiące kilometrów pod nim.
const _rama = { on: false, q: new Float64Array(9), cx: 0, cy: 0, z: 0 };
const _wRamie = { x: 0, y: 0, z: 0 };
function ustawRame(rama, angle, cx, cy) {
  const R = rama ? rama.R : null;
  _rama.on = !!R && Number.isFinite(rama.pos?.[2]);
  if (!_rama.on) return;
  const c = Math.cos(angle), s = Math.sin(angle), q = _rama.q;
  _rama.cx = cx; _rama.cy = cy; _rama.z = rama.pos[2];
  // Kurs zdjęty z ramy (kąt gry = −kurs w scenie), bo lampy leżą już w kursie okrętu.
  for (let i = 0; i < 9; i += 3) { q[i] = R[i] * c + R[i + 1] * s; q[i + 1] = R[i + 1] * c - R[i] * s; q[i + 2] = R[i + 2]; }
}
function naRamie(x, y, z) {
  const p = _wRamie;
  p.x = x; p.y = y; p.z = z;
  if (_rama.on) { obrocNaRame(x - _rama.cx, y - _rama.cy, z); p.x += _rama.cx; p.y += _rama.cy; p.z += _rama.z; }
  return p;
}
function obrocNaRame(x, y, z) {
  const p = _wRamie, q = _rama.q;
  p.x = x; p.y = y; p.z = z;
  if (_rama.on) { p.x = q[0] * x + q[1] * y + q[2] * z; p.y = q[3] * x + q[4] * y + q[5] * z; p.z = q[6] * x + q[7] * y + q[8] * z; }
  return p;
}

/**
 * Światła pola statku: reflektory dalekie (znaczniki `road` edytora), reflektory
 * otoczenia (`flood`, z obrysu: rufa i burty), światło dookoła, grupy czerwonych lamp
 * pozycyjnych (runtime gry `shipLightRuntime.js`).
 *
 * Wywołanie jak w demie: `addShipLights(grid, encja, długość, ox, oy, opts)` — ox, oy =
 * początek w układzie ŚWIATA gry (`grid.worldOriginX/Y`); albo krócej
 * `addShipLights(grid, encja, długość, opts)` — początek siatki.
 * opts: { floods, nav, strength, time, owner, profile (FIELD_/CAVE_SHIP_LIGHTS),
 *         shadows (atlas z `request(...)`), spotShadows, pose }.
 * `pose` { x, y, angle } (świat gry; kąt jak `entity.angle`, bez obrotu sprite'a) — poza, w której rysuje się kadłub
 * (gracz: poza renderu, RenderWorld.playerPose); brak / niepełna — poza encji (koniec kroku fizyki). `pose.rama` — rama 3D
 * okrętu: reflektory i lampy idą z kadłubem na jego wysokość i w jego przechyle. Światło dookoła zostaje w płaszczyźnie gry, bo to
 * sztuczne doświetlenie pyłu pasa: przy kadłubie rozjaśniałoby okręt w cieniu planety, a ten ma świecić tylko własnymi lampami.
 * Reflektory dalekie dzielą jedną mapę cienia (średnia poza pary na dziobie), każdy
 * reflektor otoczenia ma własną. Zwraca wspólny obiekt `far` (średnia pozycja i oś
 * reflektorów dalekich — kamera mapy cienia), nadpisywany przy kolejnym wywołaniu.
 */
export function addShipLights(grid, entity, hullLength, ox, oy, opts) {
  if (ox !== null && typeof ox === 'object') { opts = ox; ox = undefined; oy = undefined; }
  if (!Number.isFinite(ox)) ox = grid.worldOriginX;
  if (!Number.isFinite(oy)) oy = grid.worldOriginY;
  if (!opts) opts = NO_OPTS;
  if (entity && typeof entity === 'object') _shipLit.set(entity, grid.serial | 0);
  const prof = opts.profile || FIELD_SHIP_LIGHTS;
  const sp = prof.spot || FIELD_SHIP_LIGHTS.spot;
  const fl = prof.flood || FIELD_SHIP_LIGHTS.flood;
  const om = prof.omni || FIELD_SHIP_LIGHTS.omni;
  const nv = prof.nav || FIELD_SHIP_LIGHTS.nav;
  const atlas = opts.shadows || null;
  const owner = opts.owner || 0;
  const far = _farInfo;
  far.n = 0; far.x = 0; far.y = 0; far.z = sp.z; far.ax = 0; far.ay = 0; far.az = 0; far.shadow = 0;
  if (!entity) return far;
  // Maskowanie (src/game/cloakLook.js): światła okrętu gasną razem z kadłubem (ukryty — żadnych).
  const k = (opts.strength ?? 1) * cloakLightGain(entity);
  if (!(k > 0.002)) return far;
  const L = Math.max(100, hullLength || 600);
  const range = Math.min(sp.maxRange, Math.max(sp.minRange, L * sp.rangeMul));
  const pose = opts.pose;
  _pose.on = !!pose && Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.angle);
  if (_pose.on) { _pose.x = pose.x; _pose.y = pose.y; _pose.angle = pose.angle; }
  const angle = _pose.on ? _pose.angle : (Number(entity.angle) || 0);
  const fx = Math.cos(angle);
  const fy = Math.sin(angle);
  // NPC w grze całkują x/y (pos to lustro) — jak FieldLights.addShip.
  const ex = _pose.on ? _pose.x : (Number(entity.pos?.x ?? entity.x) || 0);
  const ey = _pose.on ? _pose.y : (Number(entity.pos?.y ?? entity.y) || 0);
  ustawRame(_pose.on ? pose.rama : null, angle, ex - ox, -(ey - oy));
  _one[0] = entity;
  _emitters.length = 0;
  buildRoadLightWorldEmitters(_one, _emitterOptions);
  // Reflektory wyłączone (`entity.roadLightsOff`, klawisz L gracza): bez dalekich
  // i otoczenia — światło dookoła i lampy pozycyjne zostają.
  const beamsOn = !entity.roadLightsOff;
  // Reflektory dalekie: ze znaczników `road` albo para na dziobie — tylko okrętom bez własnych (zgaszone przez
  // rozpad kadłuba albo agonię hulka nie wracają jako zastępcze; para gaśnie z dziobem).
  _farCount = 0;
  const a = _axis;
  // Moc dzielona przez liczbę reflektorów z układu (zastępcza para: 2), nie przez żywe.
  let farShare = 2;
  if (beamsOn) {
    for (let i = 0; i < _emitters.length; i++) {
      const em = _emitters[i];
      if (!em.flood) pushFar(em.x, em.y, em.dir.x, em.dir.y);
    }
    const own = entityOwnRoadLightCount(entity);
    if (own > 0) farShare = Math.max(_farCount, own);
    else if (!_farCount) {
      const side = L * 0.035;
      const pair = bowPairAlive(entity, L * 0.47, side);
      for (let s = -1; s <= 1; s += 2) {
        if (pair & (s < 0 ? 1 : 2)) pushFar(ex + fx * L * 0.47 - fy * side * s, ey + fy * L * 0.47 + fx * side * s, fx, fy);
      }
    } else farShare = _farCount;
  }
  if (beamsOn && _farCount > 0) {
    for (let i = 0; i < _farCount; i++) {
      const f = _far[i];
      spotAxis(f.dx, f.dy, sp.tiltDeg, a);
      const os = obrocNaRame(a.ax, a.ay, a.az);
      f.ax = os.x; f.ay = os.y; f.az = os.z;
      far.n++;
      far.x += f.x - ox; far.y += -(f.y - oy);
      far.ax += f.ax; far.ay += f.ay; far.az += f.az;
    }
    const sr = naRamie(far.x / far.n, far.y / far.n, sp.z);
    far.x = sr.x; far.y = sr.y; far.z = sr.z;
    const al = Math.hypot(far.ax, far.ay, far.az) || 1;
    far.ax /= al; far.ay /= al; far.az /= al;
    far.coneDeg = sp.coneDeg;
    far.range = range;
    if (atlas && opts.spotShadows !== false) far.shadow = atlas.request(true, far.x, far.y, far.z, far.ax, far.ay, far.az, sp.coneDeg, range);
    const half = Math.max(1, Math.min(170, sp.coneDeg)) * Math.PI / 360;
    const I = sp.intensity / Math.sqrt(farShare);
    for (let i = 0; i < _farCount; i++) {
      const f = _far[i], p = naRamie(f.x - ox, -(f.y - oy), sp.z);
      grid.add(
        p.x, p.y, p.z, range,
        sp.color[0] * I * k, sp.color[1] * I * k, sp.color[2] * I * k,
        sp.scatter ?? 1, f.ax, f.ay, f.az,
        Math.cos(half), Math.cos(half * (sp.innerFrac ?? 0.45)), sp.flare ?? 1, far.shadow, owner
      );
    }
  }
  // Reflektory otoczenia: rufa i burty (moc z lampy edytora, 1,5 = domyślna).
  if (beamsOn && opts.floods !== false) {
    const floodRange = Math.min(fl.maxRange, Math.max(fl.minRange, L * fl.rangeMul));
    const fh = Math.max(1, Math.min(170, fl.coneDeg)) * Math.PI / 360;
    for (let i = 0; i < _emitters.length; i++) {
      const em = _emitters[i];
      if (!em.flood) continue;
      spotAxis(em.dir.x, em.dir.y, fl.tiltDeg, a);
      const os = obrocNaRame(a.ax, a.ay, a.az), ax = os.x, ay = os.y, az = os.z;
      const p = naRamie(em.x - ox, -(em.y - oy), fl.z);
      const shadow = atlas && opts.spotShadows !== false ? atlas.request(false, p.x, p.y, p.z, ax, ay, az, fl.coneDeg, floodRange) : 0;
      const fI = fl.intensity * (Number(em.power) || 1.5) / 1.5;
      grid.add(
        p.x, p.y, p.z, floodRange,
        fl.color[0] * fI * k, fl.color[1] * fI * k, fl.color[2] * fI * k,
        fl.scatter ?? 0.5, ax, ay, az,
        Math.cos(fh), Math.cos(fh * (fl.innerFrac ?? 0.4)), fl.flare ?? 0.3, shadow, owner
      );
    }
  }
  const omRange = Math.min(om.maxRange, Math.max(om.minRange, L * om.rangeMul));
  // Światło dookoła oświetla też własny kadłub (bez niego w mroku pola kadłub gasł
  // całkiem) — dlatego bez właściciela; lampy i reflektory własnego kadłuba już nie.
  // światło dookoła okrętu gaśnie z zasilaniem (src/game/shipPower.js — kanał lamp)
  const kOm = k * entityPowerLightGain(entity, false);
  if (kOm > 0.002 && om.intensity > 0) grid.add(ex - ox, -(ey - oy), om.z, omRange, om.color[0] * om.intensity * kOm, om.color[1] * om.intensity * kOm, om.color[2] * om.intensity * kOm, om.scatter);
  if (opts.nav !== false) {
    _navOptions.time = opts.time || 0;
    buildNavLightClusters(_one, _navOptions);
    for (let i = 0; i < _clusters.length; i++) {
      const c = _clusters[i];
      // Lampa świeci tylko w błysku: poza nim bez światła w siatce.
      if (!(c.pulse > 0.004)) continue;
      const intensity = nv.intensity * c.power * c.pulse * k, p = naRamie(c.x - ox, -(c.y - oy), nv.z);
      grid.add(p.x, p.y, p.z, Math.max(nv.minRange, c.rangeWorld * nv.rangeMul),
        c.color.r * intensity, c.color.g * intensity, c.color.b * intensity, nv.scatter,
        0, 0, -1, OMNI, 0, 0, 0, owner);
    }
  }
  _one[0] = null;
  _pose.on = false;
  return far;
}

/** Długość kadłuba encji w świecie (jak światła pola pasa): obrys lamp, szerokość encji albo 2 × promień. */
export function shipLightsHullLength(entity) {
  return getEntityHullLengthWorld(entity) || Number(entity?.w) || (Number(entity?.radius) || 300) * 2;
}

// ---------------------------------------------------------------------------
// Lampy pokładowe okrętu w siatce (modele okrętów 3D)

/**
 * Wygląd lamp pokładowych w siatce świateł: zasięg światła = plama lampy na blasze (DECK_LIGHT_LOOK.spread × promień)
 * × rangeMul, lampa nad pokładem o lift × zasięg, moc w środku plamy `intensity` (barwa × moc: model PBR three dzieli
 * przez π — ~3 daje plamę o jasności pokładu w słońcu, pod progiem bloomu). Tryb bojowy: barwa → przygaszona czerwień
 * (te same liczby co DECK_BATTLE_RGB / DECK_BATTLE_GAIN shadera kadłuba — strażnik w tests/swiatloOkretow.test.mjs).
 */
export const DECK_GRID_LOOK = {
  rangeMul: 2.2, lift: 0.3, intensity: 3.0,
  // Zasięg światła najwyżej ten ułamek długości kadłuba (opts.hullLength): lampy małych kadłubów mają w tabeli plamy
  // 3–5 × większe względem kadłuba niż flagowiec i pancernik — bez limitu niszczyciel i fregata świeciły prawie całe.
  maxHullFrac: 0.08,
  color: [1.0, 0.82, 0.58], battleRgb: [1.0, 0.16, 0.08], battleGain: 0.55
};

/**
 * Lampy pokładowe okrętu jako światła siatki — dla MODELU 3D okrętu (skóra sprite'a liczy je sama w payloadzie kadłuba,
 * typ 4): małe dookólne światła tuż nad pokładem w miejscach lamp z tabeli kadłuba (SHIP_DECK_LIGHTS), bez rozproszenia
 * w ośrodku. Lampa gaśnie z komórką kadłuba pod sobą (blok lamp — mocowania), z zasilaniem (kanał lamp, fala rozruchu
 * od reaktora) i z maskowaniem. opts:
 *   pose     — poza renderu kadłuba ({ x, y, angle } — jak addShipLights; bez niej poza encji),
 *   heightAt(x, y) — wysokość pokładu modelu w punkcie świata gry (z sceny); bez niej 0,
 *   battle   — 0..1 tryb bojowy (barwa), strength — mnożnik mocy, owner — właściciel świateł,
 *   minRange — lampa o zasięgu mniejszym [j. świata] pominięta (plama poniżej piksela),
 *   hullLength — długość kadłuba [j. świata] do limitu zasięgu `look.maxHullFrac` (bez niej bez limitu),
 *   look     — DECK_GRID_LOOK.
 * Zwraca liczbę dodanych świateł. Bez alokacji po rozbiegu.
 */
export function addShipDeckLights(grid, entity, opts) {
  if (!entity) return 0;
  if (!opts) opts = NO_OPTS;
  const L = opts.look || DECK_GRID_LOOK;
  const k = (opts.strength ?? 1) * cloakLightGain(entity);
  if (!(k > 0.002)) return 0;
  const pose = opts.pose;
  _pose.on = !!pose && Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.angle);
  if (_pose.on) { _pose.x = pose.x; _pose.y = pose.y; _pose.angle = pose.angle; }
  buildDeckLightWorldLamps(entity, _deckOptions);
  _pose.on = false;
  const n = _decks.length;
  if (!n) return 0;
  const ox = grid.worldOriginX;
  const oy = grid.worldOriginY;
  const b = Math.min(1, Math.max(0, Number(opts.battle) || 0));
  const gB = 1 + (L.battleGain - 1) * b;
  const cr = (L.color[0] + (L.battleRgb[0] - L.color[0]) * b) * gB;
  const cg = (L.color[1] + (L.battleRgb[1] - L.color[1]) * b) * gB;
  const cb = (L.color[2] + (L.battleRgb[2] - L.color[2]) * b) * gB;
  const heightAt = typeof opts.heightAt === 'function' ? opts.heightAt : null;
  const minRange = Number(opts.minRange) || 0;
  const owner = opts.owner || 0;
  const hullLen = Number(opts.hullLength) || 0;
  const maxRange = hullLen > 0 && L.maxHullFrac > 0 ? hullLen * L.maxHullFrac : Infinity;
  let added = 0;
  for (let i = 0; i < n; i++) {
    const d = _decks[i];
    const range = Math.min(d.rangeWorld * L.rangeMul, maxRange);
    if (range < minRange) continue;
    const g = k * L.intensity * entityDeckLightGain(entity, d.d);
    if (!(g > 0.004)) continue;
    const z = (heightAt ? (Number(heightAt(d.x, d.y)) || 0) : 0) + range * L.lift;
    if (grid.add(d.x - ox, -(d.y - oy), z, range, cr * g, cg * g, cb * g, 0, 0, 0, -1, OMNI, 0, 0, 0, owner) >= 0) added++;
  }
  return added;
}
