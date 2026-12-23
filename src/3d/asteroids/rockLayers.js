// src/3d/asteroids/rockLayers.js
//
// Warstwa renderu skał jednego pasma pola — port dema/asteroidy-webgpu/rockLayers.js
// (zadanie 21; tam port dawnego rockLayer3D.js). Logika bez zmian: komórki pola
// ładowane z budżetem czasu (najbliższe środka kadru najpierw, z marginesem), GPU
// dostaje tylko skały W KADRZE rozdzielone na koszyki LOD według rozmiaru każdej
// skały na ekranie (jeden mesh na poziom LOD, jeden draw call na koszyk).
//
// Początek jest WSPÓLNY dla całego pola (Core3D.fx.origin — ten sam co siatki
// świateł i pul GPU): setOrigin() przepisuje dane wczytanych skał (świat gry −
// początek, double na CPU). Instancja ma dodatkowo transmitancję słońca (iStretch.w).
// Zmiany względem dema: siatki na warstwie passa Core3D (`layer`: 0 gra, 1 tło) pod
// grupą pola (`parent` stoi na początku pola), stały zakres wysyłki buforów (bez
// alokacji na klatkę).

import * as THREE from 'three/webgpu';
import { ROCK_LODS, pickRockLod } from './rockBank.js';
import { permanentUpdateRange, markLiveRange } from './tslCommon.js';
import { moonStateAt } from '../../game/asteroidRotation.js';
import { poleObjetosci } from '../../game/beltVolume.js';

const FLOATS = 20;               // iPos 4, iRot 4, iSpin 4, iShape 4, iStretch 4
const LOD_CAPACITY = [24576, 12288, 4096, 2048, 512, 128];
const CULL_MARGIN = 0.12;
const REBUILD_MOVE = 0.05;
// POLE 3D (nowa gra — `f.v3` z asteroidBelt.js, tryb pola src/game/beltVolume.js): odsiew bryłą widoku kamery perspektywy,
// rozmiar skały na ekranie z głębi wzdłuż osi kamery (ten sam wzór co shader — rockMaterial.js `L.view3D`). Przebudowa
// koszyków, gdy oko przesunie się o V3_REBUILD_MOVE odległości od celu albo oś obróci o więcej niż V3_REBUILD_DOT.
// Zapas bryły (V3_CULL_MARGIN: tg półkątów × 1,2 — ~4° przy fov 50°) większy niż próg obrotu (2°): przebudowa nie co klatkę
// przy obrocie wolnej kamery, a skała przy brzegu kadru nie wyskakuje (zrzut obrotu — scena pas3d).
const V3_REBUILD_MOVE = 0.07;
const V3_REBUILD_DOT = Math.cos(2 * Math.PI / 180);
export const V3_CULL_MARGIN = 1.2;

/**
 * Rozmiar skały na ekranie [px promienia] w bryle widoku kamery 3D albo −1 poza nią (pole 3D). Czysta funkcja.
 * @param {object} v widok (asteroidBelt.js `_v3`): ex, ey, ez (oko LOKALNIE — względem początku warstwy), fx…, rx…, ux…
 *   (osie kamery), tH, tV (tg półkątów × (1 + margines)), kH, kV (√(1 + tg²)), focal [px]
 */
export function rockPx3D(v, x, y, z, r) {
  const px = x - v.ex, py = y - v.ey, pz = z - v.ez;
  const rr = r * 1.5;
  const dep = px * v.fx + py * v.fy + pz * v.fz;
  if (dep < -rr) return -1;
  const sx = px * v.rx + py * v.ry + pz * v.rz;
  if ((sx < 0 ? -sx : sx) - dep * v.tH > rr * v.kH) return -1;
  const sy = px * v.ux + py * v.uy + pz * v.uz;
  if ((sy < 0 ? -sy : sy) - dep * v.tV > rr * v.kV) return -1;
  return r * v.focal / (dep > 1 ? dep : 1);
}

function cellKey(cx, cy) {
  return (cx + 1048576) * 2097152 + (cy + 1048576);
}

export const ROCK_INSTANCE_FLOATS = FLOATS;

// KOLEJKA KOSZYKÓW LOD (2026-10-29, pole asteroid przy 5120 × 1440 — sonda w scripts/webgpu/gpu-pas-gra.mjs): koszyk
// skał NAJWIĘKSZYCH na ekranie rysuje się pierwszy (renderOrder koszyka = bazowy warstwy + (ostatni LOD − LOD) · step).
// Skały są nieprzezroczyste z zapisem głębi (tło: kolejka przezroczysta bez mieszania), a koszt to fragmenty: duże skały
// najpierw wypełniają głębię i test głębi odrzuca zasłonięte fragmenty mniejszych (dawniej LOD 0 — najmniejsze — szły
// pierwsze i duże przykrywały już policzone). Obraz ten sam (kolejność nieprzezroczystych z testem głębi). Zysk zależy
// od nakładania się skał (pomiar: docs/AUDYT-wydajnosc-baza-gpu-2026-10-28.md § 9). step < 0,1 — odstęp baz warstw tła
// (asteroidBelt.js BELT_RENDER_ORDER). A/B: ROCK_LOD_ORDER.bigFirst = false + RockLayer.applyOrder()
// (asteroidBelt.setRockOrder) — DAWNA KOLEJKA w całości: każdy koszyk dostaje renderOrder warstwy sprzed 2026-10-29
// (`renderOrderOld` — skały tła 2, skały gry 1), bez odstępów koszyków i pasm.
export const ROCK_LOD_ORDER = { bigFirst: true, step: 0.01 };

/**
 * renderOrder koszyka LOD `lod` (z `count` koszyków) przy bazowym `base` warstwy; dawna kolejka (cfg.bigFirst = false) —
 * `oldBase` (renderOrder warstwy sprzed 2026-10-29, domyślnie `base`).
 */
export function rockBucketOrder(base, lod, count, cfg = ROCK_LOD_ORDER, oldBase = base) {
  return cfg.bigFirst ? base + (count - 1 - lod) * cfg.step : oldBase;
}

export class LodBuckets {
  constructor({ bank, material, renderOrder, renderOrderOld, name, capacities = LOD_CAPACITY, maxLod = LOD_CAPACITY.length - 1, layer = 0 }) {
    this.material = material;
    this.renderOrder = renderOrder ?? 0;
    // dawna kolejka (A/B ROCK_LOD_ORDER.bigFirst = false): renderOrder warstwy sprzed 2026-10-29
    this.renderOrderOld = renderOrderOld ?? this.renderOrder;
    this.group = new THREE.Group();
    this.group.name = name;
    this.baseGeoms = bank.ensureGeometries();
    this.dropped = 0;
    this.lods = this.baseGeoms.map((base, i) => {
      const capacity = i > maxLod ? 1 : (capacities[i] ?? 64);
      const data = new Float32Array(capacity * FLOATS);
      const buffer = new THREE.InstancedInterleavedBuffer(data, FLOATS, 1);
      const range = permanentUpdateRange(buffer);
      const ig = new THREE.InstancedBufferGeometry();
      ig.setIndex(base.index);
      ig.setAttribute('position', base.getAttribute('position'));
      ig.setAttribute('aMip', base.getAttribute('aMip'));
      ig.setAttribute('iPos', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
      ig.setAttribute('iRot', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
      ig.setAttribute('iSpin', new THREE.InterleavedBufferAttribute(buffer, 4, 8));
      ig.setAttribute('iShape', new THREE.InterleavedBufferAttribute(buffer, 4, 12));
      ig.setAttribute('iStretch', new THREE.InterleavedBufferAttribute(buffer, 4, 16));
      ig.instanceCount = 0;
      ig.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
      const mesh = new THREE.Mesh(ig, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = rockBucketOrder(this.renderOrder, i, this.baseGeoms.length, ROCK_LOD_ORDER, this.renderOrderOld);
      mesh.visible = false;
      mesh.name = `${name}_lod${i}`;
      mesh.layers.set(layer);
      this.group.add(mesh);
      return { index: i, capacity, count: 0, data, buffer, range, geo: ig, mesh };
    });
    this._result = { drawn: 0, tris: 0 };
  }

  /** Kolejka koszyków wg ROCK_LOD_ORDER (A/B w biegu — renderOrder nie wchodzi do klucza pipeline'u). */
  applyOrder() {
    for (const L of this.lods) L.mesh.renderOrder = rockBucketOrder(this.renderOrder, L.index, this.lods.length, ROCK_LOD_ORDER, this.renderOrderOld);
  }

  begin() {
    for (const L of this.lods) L.count = 0;
    this.dropped = 0;
  }

  slot(lod) {
    const L = this.lods[lod];
    if (L.count >= L.capacity) { this.dropped++; return -1; }
    return (L.count++) * FLOATS;
  }

  commit() {
    let drawn = 0;
    let tris = 0;
    for (const L of this.lods) {
      L.geo.instanceCount = L.count;
      L.mesh.visible = L.count > 0;
      if (L.count) markLiveRange(L.buffer, L.range, L.count * FLOATS);
      drawn += L.count;
      tris += L.count * 8 * ROCK_LODS[L.index].n * ROCK_LODS[L.index].n;
    }
    const res = this._result;
    res.drawn = drawn;
    res.tris = tris;
    return res;
  }

  /** Wszystkie koszyki puste i ukryte (pole poza kadrem). */
  clear() {
    for (const L of this.lods) {
      L.count = 0;
      L.geo.instanceCount = 0;
      L.mesh.visible = false;
    }
  }
}

/**
 * Próg WCZYTANIA skał warstwy [px] przy zaniku pola (fadeMinPx — próg rysowania z asteroidBelt.js; baseMinPx — próg
 * warstwy): połowa progu zaniku zaokrąglona W DÓŁ do potęgi 2, nie mniej niż próg warstwy. Zawsze ≤ progu rysowania, więc
 * każda widoczna skała jest wczytana; oktawa jest w pamięci, zanim jej skały przekroczą próg rysowania (przy powrocie
 * pola próg maleje ~18% na klatkę — ≥ 3 klatki zapasu), a próg zmienia się skokami (przebudowa koszyków co krok).
 */
export function fadeLoadPx(fadeMinPx, baseMinPx) {
  const fm = Number(fadeMinPx);
  if (!(fm > baseMinPx * 2)) return baseMinPx;
  const q = Math.pow(2, Math.floor(Math.log2(fm * 0.5)));
  return q > baseMinPx ? q : baseMinPx;
}

export class RockLayer {
  /**
   * @param {object} o
   * @param {THREE.Object3D} o.parent grupa pola (stoi na początku pola)
   * @param {number} [o.layer] warstwa passa Core3D (0 = gra / ortho, 1 = tło / persp.)
   * @param {import('./rockBank.js').RockShapeBankGPU} o.bank
   * @param {THREE.NodeMaterial} o.material RockNodeMaterial
   * @param {import('../../game/asteroidBeltField.js').AsteroidBeltField} o.field
   * @param {number} o.bandIndex
   * @param {boolean} [o.perspective] pasmo w kamerze perspektywicznej (tło)
   * @param {(rock) => number} [o.zOf] z sceny instancji (domyślnie −rock.z)
   * @param {(x:number, y:number) => number} o.sunT transmitancja słońca w punkcie świata
   */
  constructor(o) {
    this.scene = o.parent;
    this.bank = o.bank;
    this.material = o.material;
    this.field = o.field;
    this.bandIndex = o.bandIndex;
    this.band = this.field.bands[this.bandIndex];
    this.perspective = !!o.perspective;
    this.zOf = o.zOf || ((rock) => -rock.z);
    this.sunT = o.sunT || (() => 1);
    // Słońce skały z wysokością (pole 3D — asteroidBelt.js: skała nad / pod gęstą warstwą łapie więcej słońca); bez —
    // dawne `sunT(x, y)`.
    this.sunTz = o.sunTz || null;
    this.minPx = o.minPx ?? 0.6;
    this.minPx3D = o.minPx3D ?? 0;
    // Pole 3D: pasmo tła poza warstwą lotu (środek, głębia — beltVolume.js) — okno `f.v3.tlo`, inaczej `f.v3.lot`.
    this.v3Tlo = !!o.v3Tlo;
    this.maxLod = Math.min(ROCK_LODS.length - 1, o.maxLod ?? ROCK_LODS.length - 1);
    this.fadeZoom = o.fadeZoom || null;
    this.marginFrac = o.marginFrac ?? 0.3;
    // Minerały (minerals.js): dopisywane przy kompaktowaniu dla skał w kadrze.
    this.minerals = o.minerals || null;
    // Skały przejęte przez wydobycie (asteroidMining.js — rysuje je minedRocks.js):
    // id rekordów pola pomijane przy kompaktowaniu.
    this.hidden = new Set();
    this.enabled = true;
    this.origin = { x: 0, y: 0 };
    this.stats = { instances: 0, drawn: 0, tris: 0, cells: 0, pending: 0, lods: [], moons: 0 };
    this._missing = [];
    this._order = [];
    // Porównanie kolejki komórek raz na warstwę (bez domknięcia przy każdej zmianie kadru).
    this._byDistance = (a, b) => this._missing[a + 2] - this._missing[b + 2];
    this._version = 0;
    // Wersja wyrw pola (AsteroidBeltField.setHoles) — komórki w prostokątach zmian wczytuje się od nowa.
    this._holeVersion = this.field.holeVersion || 0;
    this._built = { x: NaN, y: NaN, zoom: NaN, version: -1, minPx: NaN };
    // ostatni prostokąt warstwy (świat gry) — `odswiezSlonce`
    this._kadr = [NaN, NaN, NaN, NaN];
    this.buckets = new LodBuckets({
      bank: this.bank, material: this.material, renderOrder: o.renderOrder ?? 0, renderOrderOld: o.renderOrderOld,
      name: `AsteroidBelt:rocks_${this.band.id}`, maxLod: this.maxLod, layer: o.layer ?? 0
    });
    this.group = this.buckets.group;
    // KSIĘŻYCE par (asteroidRotation.js, D2 2026-10-12): skały z `moon` wczytanych komórek; księżyc
    // to zwykła instancja skały (ten sam materiał i siatki), ale krąży — osobne koszyki LOD
    // przepisywane co klatkę z orbity (moonStateAt, czas pasa = zegar shadera skał). Obrót
    // synchroniczny: oś = normalna orbity, tempo = tempo orbity, faza = faza orbity.
    // skała z księżycem → z jej środka (liczone RAZ przy wczytaniu — w polu 3D `zOf` to hasz i szum, a księżyce idą co klatkę)
    this._moonRocks = new Map();
    this._moonState = { x: 0, y: 0, ox: 0, oy: 0, oz: 0, theta: 0 };
    this.moonBuckets = new LodBuckets({
      bank: this.bank, material: this.material, renderOrder: o.renderOrder ?? 0, renderOrderOld: o.renderOrderOld,
      name: `AsteroidBelt:moons_${this.band.id}`, capacities: [1024, 512, 256, 128, 64, 32], maxLod: this.maxLod, layer: o.layer ?? 0
    });
    this.group.add(this.moonBuckets.group);
    this.octaves = this.band.octaves.map((oct) => this._createOctave(oct, o.capacity ?? 4096));
    this.scene.add(this.group);
  }

  _createOctave(oct, capacity) {
    return {
      oct, capacity,
      data: new Float32Array(capacity * FLOATS),
      count: 0,
      slotRock: new Array(capacity),
      slotCell: new Int32Array(capacity),
      slotPos: new Int32Array(capacity),
      cells: new Map(),
      cellsById: new Map(),
      nextCellId: 1,
      active: false,
      range: null,
      pending: 0
    };
  }

  _grow(o) {
    const capacity = o.capacity * 2;
    const data = new Float32Array(capacity * FLOATS);
    data.set(o.data);
    const slotCell = new Int32Array(capacity);
    slotCell.set(o.slotCell);
    const slotPos = new Int32Array(capacity);
    slotPos.set(o.slotPos);
    o.slotRock.length = capacity;
    o.data = data;
    o.slotCell = slotCell;
    o.slotPos = slotPos;
    o.capacity = capacity;
  }

  setVisible(v) {
    this.enabled = !!v;
    this.group.visible = this.enabled;
    this.minerals?.setVisible(this.enabled);
  }

  /** Kolejka koszyków LOD skał i księżyców wg ROCK_LOD_ORDER (A/B w biegu). */
  applyOrder() {
    this.buckets.applyOrder();
    this.moonBuckets.applyOrder();
  }

  /** Skała pola (id rekordu) znika z warstwy / wraca. */
  hide(id) {
    if (!this.hidden.has(id)) { this.hidden.add(id); this._version++; }
  }

  unhide(id) {
    if (this.hidden.delete(id)) this._version++;
  }

  /** Nowy lokalny początek sceny (świat gry, double): przepisanie danych. */
  setOrigin(x, y) {
    this.origin.x = x;
    this.origin.y = y;
    // Dawna droga (dywan, dema): pełne przepisanie slotów — przeskok początku odświeża też z i słońce (skały wczytane przed
    // cieniem pól dostają nową transmitancję), jak w `main`.
    if (!poleObjetosci()) {
      for (const o of this.octaves) {
        for (let s = 0; s < o.count; s++) this._writeSlot(o, s, o.slotRock[s]);
      }
      this._version++;
      return;
    }
    // Pole 3D: tylko x / y względem początku — z i słońce skały liczone raz przy wczytaniu (_writeSlot), przeskok początku
    // co ~20 tys. j. lotu nie przelicza ich dla wszystkich wczytanych skał (~125 ns na skałę).
    for (const o of this.octaves) {
      const d = o.data;
      for (let s = 0; s < o.count; s++) {
        const rock = o.slotRock[s];
        const b = s * FLOATS;
        d[b] = rock.x - this.origin.x;
        d[b + 1] = -(rock.y - this.origin.y);
      }
    }
    this._version++;
  }

  /** Zmiana trybu pola (beltVolume.js): wszystkie komórki od nowa (inne z i wyłączenia — pole czyści cache). */
  reloadAll() {
    for (const o of this.octaves) if (o.cells.size || o.count) this._unloadAll(o);
    this._version++;
  }

  /**
   * @param {object} f cam {x,y,zoom} (świat gry), viewW, viewH [px], focalPx, time, budgetMs, fadeMinPx (zanik pola
   *   przy skoku gracza — asteroidBelt.js WARP_FADE: próg pikseli całego pola; 0 — bez)
   */
  update(f) {
    if (!this.enabled) return;
    const zoom = Math.max(1e-5, f.cam.zoom || 1);
    const camZ = f.focalPx / zoom;
    // pole 3D: własny próg pikseli warstwy (drobnica tła gęsta — bez progu wyższego niż z góry wczytywanie komórek gruzu
    // w zasięgu ~d · ogniskowa / próg rośnie z kwadratem)
    // Próg pola 3D skalowany wysokością bufora (`f.v3.pxSkala` = wys. / 900): ten sam próg KĄTOWY w każdej rozdzielczości —
    // przy 5120 × 1440 próg w pikselach bufora sięgał 1,6× dalej (gruz: ~2,6× więcej komórek, kolejka 8–10 tys. w przelocie).
    const min3D = f.v3 ? this.minPx3D * (f.v3.pxSkala || 1) : 0;
    let minPx = min3D > this.minPx ? min3D : this.minPx;
    // wygaszanie pasm tła przy oddaleniu widoku z góry — w polu 3D (f.v3) nie: skała gaśnie progiem pikseli z głębi
    if (this.fadeZoom && !f.v3) {
      const [full, gone] = this.fadeZoom;
      const t = Math.min(1, Math.max(0, (full - zoom) / Math.max(1e-6, full - gone)));
      minPx += t * t * (3 - 2 * t) * 60;
    }
    // Zanik pola (asteroidBelt.js WARP_FADE): shader dostaje próg zaniku co klatkę (skała poniżej maleje do zera,
    // smoothstep(minPx, 2 · minPx)), a wczytywanie oktaw i koszyki — próg WCZYTANIA (fadeLoadPx: o połowę niżej,
    // w krokach × 2): oktawa wczytuje się, zanim jej największe skały zaczną rosnąć, a koszyki przebudowują się
    // przy zmianie kroku, nie w każdej klatce zaniku.
    const drawPx = f.fadeMinPx > minPx ? f.fadeMinPx : minPx;
    const loadPx = fadeLoadPx(f.fadeMinPx, minPx);
    minPx = loadPx;
    this.effectiveMinPx = drawPx;
    const L = this.material.L;
    // Pole 3D (f.v3): oko lokalnie względem początku warstwy (scena: X = x gry, Y = −y gry) — odsiew i LOD bryłą widoku.
    const v3 = f.v3 || null;
    if (v3) {
      v3.ex = v3.eyeX - this.origin.x;
      v3.ey = v3.eyeY + this.origin.y;
    }
    L.pxScale.value = this.perspective || v3 ? f.focalPx : zoom;
    L.camZ.value = this.perspective && !v3 ? camZ : 0;
    L.minPx.value = drawPx;
    if (L.view3D) L.view3D.value = v3 ? 1 : 0;
    if (L.hazeNear && v3) {
      L.hazeNear.value = v3.hazeNear;
      // oko i oś kamery GRY (lokalnie) — rozmiar skały na ekranie także w passach map cienia (inna kamera rysunku)
      L.eye3D.value.set(v3.ex, v3.ey, v3.ez);
      L.fwd3D.value.set(v3.fx, v3.fy, v3.fz);
    }

    const band = this.band;
    const spreadFar = this.perspective && !v3 ? (camZ + band.zFar) / camZ : 1;
    const halfW = (f.viewW * 0.5 / zoom) * spreadFar;
    const halfH = (f.viewH * 0.5 / zoom) * spreadFar;
    const marginW = halfW * this.marginFrac;
    const marginH = halfH * this.marginFrac;
    // Prostokąt warstwy (świat gry): kadr z marginesem; pole 3D — okno warstwy lotu albo tła z asteroidBelt.js (+8%).
    const box = v3 ? (this.v3Tlo ? v3.tlo : v3.lot) : null;
    const bmx = box ? (box.x1 - box.x0) * 0.08 : 0, bmy = box ? (box.y1 - box.y0) * 0.08 : 0;
    const bx0 = box ? box.x0 - bmx : f.cam.x - halfW - marginW;
    const by0 = box ? box.y0 - bmy : f.cam.y - halfH - marginH;
    const bx1 = box ? box.x1 + bmx : f.cam.x + halfW + marginW;
    const by1 = box ? box.y1 + bmy : f.cam.y + halfH + marginH;
    if ((this.field.holeVersion || 0) !== this._holeVersion) {
      this._reloadHoles(bx0, by0, bx1, by1);
    }
    // prostokąt warstwy (świat gry) dla `odswiezSlonce` — okna cienia pól liczone w tle (asteroidBelt.js)
    const kb = this._kadr; kb[0] = bx0; kb[1] = by0; kb[2] = bx1; kb[3] = by1;
    const pxPerUnitNear = this.perspective ? f.focalPx / (camZ + band.zNear) : zoom;
    const budgetEnd = performance.now() + (f.budgetMs ?? 3);
    let pending = 0;
    let loaded = 0;
    let instances = 0;
    let cells = 0;
    const touches = this.field.rectTouchesBelt(bx0, by0, bx1, by1);
    for (const o of this.octaves) {
      const pad = o.oct.d1 * 0.5;
      let wx0 = bx0 - pad, wx1 = bx1 + pad;
      let wy0 = by0 - pad, wy1 = by1 + pad;
      let wanted;
      if (v3) {
        // Pole 3D: oktawa sięga tylko tam, gdzie jej największa skała ma ≥ minPx — kwadrat wokół rzutu oka na płaszczyznę
        // (odległość w poziomie ≤ odległości od oka), przecięty z oknem pola; oko dalej od warstwy niż ten zasięg — nic.
        const dLoad = o.oct.d1 * 0.5 * f.focalPx / minPx;
        if (v3.gx - dLoad > wx0) wx0 = v3.gx - dLoad;
        if (v3.gx + dLoad < wx1) wx1 = v3.gx + dLoad;
        if (v3.gy - dLoad > wy0) wy0 = v3.gy - dLoad;
        if (v3.gy + dLoad < wy1) wy1 = v3.gy + dLoad;
        wanted = touches && wx0 < wx1 && wy0 < wy1 && v3.slabDist < dLoad;
      } else {
        const rPxMax = o.oct.d1 * 0.5 * pxPerUnitNear;
        wanted = touches && rPxMax >= minPx;
      }
      if (!wanted) {
        if (o.cells.size) this._unloadAll(o);
        o.active = false;
        continue;
      }
      o.active = true;
      const cs = o.oct.cell;
      const cx0 = Math.floor(wx0 / cs);
      const cx1 = Math.floor(wx1 / cs);
      const cy0 = Math.floor(wy0 / cs);
      const cy1 = Math.floor(wy1 / cs);
      const r = o.range;
      const rangeChanged = !r || r[0] !== cx0 || r[1] !== cx1 || r[2] !== cy0 || r[3] !== cy1;
      if (rangeChanged || o.pending > 0) {
        if (!o.range) o.range = [0, 0, 0, 0];
        o.range[0] = cx0; o.range[1] = cx1; o.range[2] = cy0; o.range[3] = cy1;
        for (const cell of o.cells.values()) {
          if (cell.cx < cx0 - 1 || cell.cx > cx1 + 1 || cell.cy < cy0 - 1 || cell.cy > cy1 + 1) this._unloadCell(o, cell);
        }
        const missing = this._missing;
        missing.length = 0;
        for (let cy = cy0; cy <= cy1; cy++) {
          for (let cx = cx0; cx <= cx1; cx++) {
            if (!o.cells.has(cellKey(cx, cy))) {
              // kolejka: najbliższe środka kadru (pole 3D — rzutu oka) najpierw
              const dx = (cx + 0.5) * cs - (v3 ? v3.gx : f.cam.x);
              const dy = (cy + 0.5) * cs - (v3 ? v3.gy : f.cam.y);
              missing.push(cx, cy, dx * dx + dy * dy);
            }
          }
        }
        o.pending = 0;
        if (missing.length) {
          const order = this._order;
          order.length = 0;
          for (let i = 0; i < missing.length; i += 3) order.push(i);
          order.sort(this._byDistance);
          for (let j = 0; j < order.length; j++) {
            const i = order[j];
            if (loaded > 0 && performance.now() > budgetEnd) { o.pending++; continue; }
            this._loadCell(o, missing[i], missing[i + 1]);
            loaded++;
          }
        }
        pending += o.pending;
      }
      instances += o.count;
      cells += o.cells.size;
    }
    this._compact(f, zoom, camZ, minPx);
    this._updateMoons(f, zoom, camZ, minPx);
    this.stats.instances = instances;
    this.stats.cells = cells;
    this.stats.pending = pending;
  }

  _compact(f, zoom, camZ, minPx) {
    const B = this._built;
    const viewWorldW = f.viewW / zoom;
    // pochylona kamera (`?izo=`): przesunięcie skały pasma gry o −z · (tiltKx, tiltKy) — sylwetka w miejscu z rozgrywki
    const tkx = this.perspective ? 0 : (f.cam.tiltKx || 0);
    const tky = this.perspective ? 0 : (f.cam.tiltKy || 0);
    const v3 = f.v3 || null;
    if (v3) {
      this._compact3D(f, v3, minPx);
      return;
    }
    if (B.v3) { B.v3 = false; B.version = -1; }   // wyjście z pola 3D — przebudowa dawną drogą
    if (B.version === this._version
      && Math.abs(f.cam.x - B.x) < viewWorldW * REBUILD_MOVE
      && Math.abs(f.cam.y - B.y) < viewWorldW * REBUILD_MOVE
      && Math.abs(zoom - B.zoom) < B.zoom * 0.03
      && minPx === B.minPx && tkx === (B.tkx || 0) && tky === (B.tky || 0)) return;
    B.x = f.cam.x; B.y = f.cam.y; B.zoom = zoom; B.version = this._version; B.minPx = minPx; B.tkx = tkx; B.tky = tky;
    const buckets = this.buckets;
    buckets.begin();
    const M = this.minerals;
    M?.begin();
    const cx = f.cam.x - this.origin.x;
    const cy = -(f.cam.y - this.origin.y);
    const baseHalfW = (f.viewW * 0.5 / zoom) * (1 + CULL_MARGIN + REBUILD_MOVE);
    const baseHalfH = (f.viewH * 0.5 / zoom) * (1 + CULL_MARGIN) + (f.viewW / zoom) * REBUILD_MOVE;
    const persp = this.perspective;
    const focal = f.focalPx;
    const maxLod = this.maxLod;
    const lods = buckets.lods;
    const hidden = this.hidden.size ? this.hidden : null;
    for (const o of this.octaves) {
      if (!o.active || !o.count) continue;
      const d = o.data;
      for (let s = 0; s < o.count; s++) {
        if (hidden && hidden.has(o.slotRock[s].id)) continue;
        const b = s * FLOATS;
        const r = d[b + 3];
        let pxPerUnit = zoom;
        let halfW = baseHalfW;
        let halfH = baseHalfH;
        if (persp) {
          const k = (camZ - d[b + 2]) / camZ;
          pxPerUnit = focal / (camZ - d[b + 2]);
          halfW *= k;
          halfH *= k;
        }
        const rr = r * 1.5;
        if (Math.abs(d[b] - cx) > halfW + rr || Math.abs(d[b + 1] - cy) > halfH + rr) continue;
        const rPx = r * pxPerUnit;
        if (rPx < minPx) continue;
        const lod = pickRockLod(rPx, maxLod);
        const dst = buckets.slot(lod);
        if (dst < 0) continue;
        const out = lods[lod].data;
        for (let i = 0; i < FLOATS; i++) out[dst + i] = d[b + i];
        if (tkx !== 0 || tky !== 0) { out[dst] -= tkx * d[b + 2]; out[dst + 1] -= tky * d[b + 2]; }
        if (M) M.appendRock(out, dst, rPx);
      }
    }
    M?.commit();
    const res = buckets.commit();
    this.stats.drawn = res.drawn;
    this.stats.tris = res.tris;
    const lodStats = this.stats.lods;
    for (let i = 0; i < lods.length; i++) lodStats[i] = lods[i].count;
  }

  // Pole 3D (f.v3): koszyki ze skał w bryle widoku kamery perspektywy (rockPx3D), LOD z głębi wzdłuż osi kamery.
  // Przebudowa przy zmianie danych, progu, ruchu oka > V3_REBUILD_MOVE · odległość od celu albo obrocie osi.
  _compact3D(f, v3, minPx) {
    const B = this._built;
    const ex = v3.ex, ey = v3.ey, ez = v3.ez;
    const mv = V3_REBUILD_MOVE * v3.dist;
    if (B.v3 && B.version === this._version && minPx === B.minPx
      && Math.abs(ex - B.ex) < mv && Math.abs(ey - B.ey) < mv && Math.abs(ez - B.ez) < mv
      && v3.fx * B.fx + v3.fy * B.fy + v3.fz * B.fz > V3_REBUILD_DOT) return;
    B.v3 = true; B.version = this._version; B.minPx = minPx;
    B.ex = ex; B.ey = ey; B.ez = ez; B.fx = v3.fx; B.fy = v3.fy; B.fz = v3.fz;
    // po wyjściu z trybu dawna droga przebuduje (inny klucz)
    B.x = NaN; B.zoom = NaN;
    const buckets = this.buckets;
    buckets.begin();
    const M = this.minerals;
    M?.begin();
    const maxLod = this.maxLod;
    const lods = buckets.lods;
    const hidden = this.hidden.size ? this.hidden : null;
    for (const o of this.octaves) {
      if (!o.active || !o.count) continue;
      const d = o.data;
      for (let s = 0; s < o.count; s++) {
        if (hidden && hidden.has(o.slotRock[s].id)) continue;
        const b = s * FLOATS;
        const rPx = rockPx3D(v3, d[b], d[b + 1], d[b + 2], d[b + 3]);
        if (rPx < minPx) continue;
        const lod = pickRockLod(rPx, maxLod);
        const dst = buckets.slot(lod);
        if (dst < 0) continue;
        const out = lods[lod].data;
        for (let i = 0; i < FLOATS; i++) out[dst + i] = d[b + i];
      }
    }
    // Minerały od skał NAJWIĘKSZYCH na ekranie (koszyki LOD od góry): pula (12 288) w polu 3D się zapełnia — o tym, które
    // skały zostają bez kryształów, decyduje rozmiar na ekranie, nie kolejność slotów (bez migania przy wczytywaniu).
    if (M) {
      for (let lod = lods.length - 1; lod >= 0; lod--) {
        const L = lods[lod];
        const out = L.data;
        for (let j = 0; j < L.count; j++) {
          const dst = j * FLOATS;
          M.appendRock(out, dst, rockPx3D(v3, out[dst], out[dst + 1], out[dst + 2], out[dst + 3]));
        }
      }
      M.commit();
    }
    const res = buckets.commit();
    this.stats.drawn = res.drawn;
    this.stats.tris = res.tris;
    const lodStats = this.stats.lods;
    for (let i = 0; i < lods.length; i++) lodStats[i] = lods[i].count;
  }

  // Księżyce w kadrze co klatkę (krążą): pozycja z orbity w czasie pasa, z = głębokość środka skały
  // + składowa orbity (pasmo gry — orbita pozioma: księżyc mniejszy, nie wystaje nad z = 0).
  _updateMoons(f, zoom, camZ, minPx) {
    const B = this.moonBuckets;
    if (!this._moonRocks.size) {
      if (this.stats.moons) B.clear();
      this.stats.moons = 0;
      return;
    }
    B.begin();
    const t = f.time || 0;
    const st = this._moonState;
    const hidden = this.hidden.size ? this.hidden : null;
    const cx = f.cam.x - this.origin.x;
    const cy = -(f.cam.y - this.origin.y);
    const baseHalfW = (f.viewW * 0.5 / zoom) * (1 + CULL_MARGIN);
    const baseHalfH = (f.viewH * 0.5 / zoom) * (1 + CULL_MARGIN);
    const persp = this.perspective;
    const focal = f.focalPx;
    const lods = B.lods;
    for (const [rock, zRock] of this._moonRocks) {
      const m = rock.moon;
      // Księżyc znika po SWOIM id: przejęcie pary to dwie operacje (gra: partner klatkę później) —
      // do przejęcia księżyc krąży dalej; kto chowa skały pola, chowa też ich księżyce.
      if (hidden && hidden.has(m.id)) continue;
      if (f.v3) {
        // pole 3D: odsiew po gospodarzu przed orbitą — cały układ (orbita + księżyc) poza bryłą albo księżyc < progu
        const R = m.dist + m.r;
        const pxR = rockPx3D(f.v3, rock.x - this.origin.x, -(rock.y - this.origin.y), zRock, R);
        if (pxR < 0 || pxR * (m.r / R) < minPx) continue;
      }
      moonStateAt(rock, t, st);
      const x = st.x - this.origin.x;
      const y = -(st.y - this.origin.y);
      const z = zRock + st.oz;
      let rPx;
      if (f.v3) {
        // pole 3D: bryła widoku kamery (jak skały — _compact3D)
        rPx = rockPx3D(f.v3, x, y, z, m.r);
      } else {
        let pxPerUnit = zoom;
        let halfW = baseHalfW;
        let halfH = baseHalfH;
        if (persp) {
          const k = (camZ - z) / camZ;
          pxPerUnit = focal / (camZ - z);
          halfW *= k;
          halfH *= k;
        }
        const rr = m.r * 1.5;
        if (Math.abs(x - cx) > halfW + rr || Math.abs(y - cy) > halfH + rr) continue;
        rPx = m.r * pxPerUnit;
      }
      if (rPx < minPx) continue;
      const lod = pickRockLod(rPx, this.maxLod);
      const b = B.slot(lod);
      if (b < 0) continue;
      const d = lods[lod].data;
      d[b] = x; d[b + 1] = y; d[b + 2] = z; d[b + 3] = m.r;
      // pochylona kamera (`?izo=`, _compact): przesunięcie o −z · tg(tilt) ku „górze kadru”
      if (!persp && (f.cam.tiltKx || f.cam.tiltKy)) { d[b] -= (f.cam.tiltKx || 0) * z; d[b + 1] -= (f.cam.tiltKy || 0) * z; }
      d[b + 4] = m.qx; d[b + 5] = m.qy; d[b + 6] = m.qz; d[b + 7] = m.qw;
      d[b + 8] = m.nx; d[b + 9] = m.ny; d[b + 10] = m.nz; d[b + 11] = m.w;
      d[b + 12] = m.shape; d[b + 13] = m.type; d[b + 14] = m.seed; d[b + 15] = m.phase;
      d[b + 16] = m.sx; d[b + 17] = m.sy; d[b + 18] = m.sz; d[b + 19] = this.sunTz ? this.sunTz(st.x, st.y, z) : this.sunT(st.x, st.y);
    }
    this.stats.moons = B.commit().drawn;
  }

  _writeSlot(o, s, rock) {
    const d = o.data;
    const b = s * FLOATS;
    d[b] = rock.x - this.origin.x;
    d[b + 1] = -(rock.y - this.origin.y);
    d[b + 2] = this.zOf(rock);
    d[b + 3] = rock.r;
    d[b + 4] = rock.qx; d[b + 5] = rock.qy; d[b + 6] = rock.qz; d[b + 7] = rock.qw;
    d[b + 8] = rock.ax; d[b + 9] = rock.ay; d[b + 10] = rock.az; d[b + 11] = rock.spin;
    d[b + 12] = rock.shape; d[b + 13] = rock.type; d[b + 14] = rock.seed; d[b + 15] = rock.phase;
    d[b + 16] = rock.sx; d[b + 17] = rock.sy; d[b + 18] = rock.sz; d[b + 19] = this.sunTz ? this.sunTz(rock.x, rock.y, d[b + 2]) : this.sunT(rock.x, rock.y);
  }

  _loadCell(o, cx, cy) {
    const key = cellKey(cx, cy);
    const rocks = this.field.cellRocks(this.bandIndex, o.oct.k, cx, cy);
    const cell = { id: o.nextCellId++, cx, cy, slots: [] };
    o.cells.set(key, cell);
    o.cellsById.set(cell.id, cell);
    for (let i = 0; i < rocks.length; i++) {
      if (o.count >= o.capacity) this._grow(o);
      const s = o.count++;
      o.slotRock[s] = rocks[i];
      o.slotCell[s] = cell.id;
      o.slotPos[s] = cell.slots.length;
      cell.slots.push(s);
      this._writeSlot(o, s, rocks[i]);
      if (rocks[i].moon) this._moonRocks.set(rocks[i], this.zOf(rocks[i]));
    }
    this._version++;
  }

  _unloadCell(o, cell) {
    const slots = cell.slots.sort((a, b) => b - a);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (o.slotRock[s].moon) this._moonRocks.delete(o.slotRock[s]);
      const last = o.count - 1;
      if (s !== last) {
        o.data.copyWithin(s * FLOATS, last * FLOATS, last * FLOATS + FLOATS);
        const ownerId = o.slotCell[last];
        const owner = o.cellsById.get(ownerId);
        const pos = o.slotPos[last];
        owner.slots[pos] = s;
        o.slotRock[s] = o.slotRock[last];
        o.slotCell[s] = ownerId;
        o.slotPos[s] = pos;
      }
      o.slotRock[last] = undefined;
      o.count = last;
    }
    o.cells.delete(cellKey(cell.cx, cell.cy));
    o.cellsById.delete(cell.id);
    this._version++;
  }

  /**
   * Wyrwy po wydobyciu (zmiany w całym pasie — w kadrze rzadko): wczytane komórki dotykające prostokątów zmian
   * pola (`holeDirty` nowszych niż ostatnio widziana wersja) wracają do kolejki — pole generuje je już
   * z wyrwą (ten sam podzbiór skał co w polu gry). Pominięte prostokąty (warstwa długo bez update) — wszystkie.
   * [x0, x1] × [y0, y1] — kadr warstwy (świat gry): słońce wczytanych skał od nowa tylko, gdy leży w wyrwie
   * albo w klinie jej cienia pól.
   */
  _reloadHoles(x0, y0, x1, y1) {
    const field = this.field;
    const dirty = field.holeDirty || [];
    const seen = this._holeVersion;
    const light = field.holesTouch(seen, x0, y0, x1, y1, true);
    this._holeVersion = field.holeVersion || 0;
    const all = !dirty.length || dirty[0].v > seen + 1;
    for (const o of this.octaves) {
      if (!o.cells.size) continue;
      const cs = o.oct.cell;
      let any = false;
      for (const cell of [...o.cells.values()]) {
        const cx0 = cell.cx * cs;
        const cy0 = cell.cy * cs;
        let hit = all;
        for (let i = 0; !hit && i < dirty.length; i++) {
          const d = dirty[i];
          if (d.v <= seen) continue;
          hit = !(cx0 > d.x1 || cx0 + cs < d.x0 || cy0 > d.y1 || cy0 + cs < d.y0);
        }
        if (hit) { this._unloadCell(o, cell); any = true; }
      }
      if (any) o.pending++;
      // Cień pól przeliczony w wyrwie i za nią (beltWorld.setHoles) — instancja niesie transmitancję z chwili
      // wczytania skały.
      if (light) for (let s = 0; s < o.count; s++) o.data[s * FLOATS + 19] = this.sunTz ? this.sunTz(o.slotRock[s].x, o.slotRock[s].y, o.data[s * FLOATS + 2]) : this.sunT(o.slotRock[s].x, o.slotRock[s].y);
    }
    if (light) this._version++;
  }

  /**
   * Cień pól policzony w tle (`FieldSunOcclusion.krokOdlozonych`, nowa gra — okna Kuipera po starcie): gdy kolumny
   * gotowe od wersji `seen` dotykają ostatniego prostokąta warstwy, słońce wczytanych skał od nowa (instancja niesie
   * transmitancję z chwili wczytania — jak światło przy wyrwie w `_reloadHoles`). Zwraca true, gdy odświeżyła.
   */
  odswiezSlonce(occ, seen) {
    const k = this._kadr;
    if (!(k[2] >= k[0]) || !occ.zmianySwiatla(seen, k[0], k[1], k[2], k[3])) return false;
    for (const o of this.octaves) {
      for (let s = 0; s < o.count; s++) {
        const r = o.slotRock[s];
        if (r) o.data[s * FLOATS + 19] = this.sunTz ? this.sunTz(r.x, r.y, o.data[s * FLOATS + 2]) : this.sunT(r.x, r.y);
      }
    }
    this._version++;
    return true;
  }

  _unloadAll(o) {
    o.cells.clear();
    o.cellsById.clear();
    for (let s = 0; s < o.count; s++) {
      if (o.slotRock[s].moon) this._moonRocks.delete(o.slotRock[s]);
      o.slotRock[s] = undefined;
    }
    o.count = 0;
    o.range = null;
    o.pending = 0;
    this._version++;
  }

  /** Wszystkie wczytane skały (rekordy pola, tylko do odczytu) — bez przejętych przez wydobycie. */
  forEachLoaded(cb) {
    const hidden = this.hidden.size ? this.hidden : null;
    for (const o of this.octaves) {
      if (!o.active) continue;
      for (let s = 0; s < o.count; s++) {
        if (hidden && hidden.has(o.slotRock[s].id)) continue;
        cb(o.slotRock[s], o.data, s * FLOATS);
      }
    }
  }

  /**
   * Księżyce par w kadrze tej klatki (rekordy instancji wpisane przez _updateMoons — pozycja z orbity):
   * cb(null, dane, przesunięcie), jak forEachLoaded bez rekordu pola. Atlas cieni reflektorów dokłada
   * je do rzucających cień (spotShadows.gather).
   */
  forEachMoon(cb) {
    for (const L of this.moonBuckets.lods) {
      for (let s = 0; s < L.count; s++) cb(null, L.data, s * FLOATS);
    }
  }

  /** Czy są wczytane skały (pole trzyma początek pul, dopóki coś jest w pamięci). */
  get hasLoaded() {
    for (const o of this.octaves) if (o.count > 0) return true;
    return false;
  }

  /** Pole poza kadrem: komórki wyładowane, koszyki i minerały puste. */
  clear() {
    for (const o of this.octaves) {
      if (o.count || o.cells.size) this._unloadAll(o);
      o.active = false;
    }
    this.buckets.clear();
    this.moonBuckets.clear();
    this._moonRocks.clear();
    this.minerals?.clear();
    this._built.version = -1;
    this.stats.instances = 0;
    this.stats.drawn = 0;
    this.stats.tris = 0;
    this.stats.cells = 0;
    this.stats.pending = 0;
    this.stats.moons = 0;
  }
}

/**
 * Skały podane wprost (galerie dema; w grze — skały z HP) na tej samej siatce
 * banku i tym samym materiale co warstwa. Rekordy jak z AsteroidBeltField
 * (x, y, z, r, q*, a*, spin, phase, shape, type, seed, s*); pozycje względem
 * wspólnego początku sceny — port RockSet3D z rockLayer3D.js.
 */
export class RockSet {
  constructor({ parent, layer = 0, bank, material, renderOrder = 1, perspective = false, zOf = null, name = 'rockSet', maxLod = ROCK_LODS.length - 1, minerals = null, sunT = null }) {
    this.scene = parent;
    this.minerals = minerals;
    this.material = material;
    this.perspective = perspective;
    this.zOf = zOf || ((rock) => -rock.z);
    this.sunT = sunT || (() => 1);
    this.maxLod = maxLod;
    this.origin = { x: 0, y: 0 };
    this.rocks = [];
    this.buckets = new LodBuckets({ bank, material, renderOrder, name, capacities: [512, 512, 256, 128, 64, 32], maxLod, layer });
    this.group = this.buckets.group;
    this.scene.add(this.group);
    this.enabled = true;
    this._dirty = true;
    this._lastPx = -1;
    this.stats = { drawn: 0, tris: 0 };
  }

  set(rocks) {
    this.rocks = rocks;
    this._dirty = true;
  }

  setOrigin(x, y) {
    this.origin.x = x;
    this.origin.y = y;
    this._dirty = true;
  }

  /** f: cam, viewW, viewH, focalPx (jak RockLayer.update). */
  update(f) {
    if (!this.enabled) return;
    const zoom = Math.max(1e-5, f.cam.zoom || 1);
    const camZ = f.focalPx / zoom;
    const L = this.material.L;
    L.pxScale.value = this.perspective ? f.focalPx : zoom;
    L.camZ.value = this.perspective ? camZ : 0;
    const px = this.perspective ? f.focalPx / camZ : zoom;
    // pochylona kamera (`?izo=`, RockLayer._compact): przesunięcie skały o −z · (tkx, tky)
    const tkx = this.perspective ? 0 : (f.cam.tiltKx || 0);
    const tky = this.perspective ? 0 : (f.cam.tiltKy || 0);
    if (!this._dirty && Math.abs(px - this._lastPx) <= this._lastPx * 0.15 && tkx === (this._tkx || 0) && tky === (this._tky || 0)) return;
    this._dirty = false;
    this._lastPx = px;
    this._tkx = tkx;
    this._tky = tky;
    const B = this.buckets;
    B.begin();
    const M = this.minerals;
    M?.begin();
    for (const rock of this.rocks) {
      if (rock.alive === false) continue;
      const pxPerUnit = this.perspective ? f.focalPx / (camZ + (rock.z || 0)) : zoom;
      const rPx = rock.r * pxPerUnit;
      const lod = pickRockLod(rPx, this.maxLod);
      const b = B.slot(lod);
      if (b < 0) continue;
      const d = B.lods[lod].data;
      d[b] = rock.x - this.origin.x;
      d[b + 1] = -(rock.y - this.origin.y);
      d[b + 2] = this.zOf(rock);
      d[b + 3] = rock.r;
      d[b + 4] = rock.qx; d[b + 5] = rock.qy; d[b + 6] = rock.qz; d[b + 7] = rock.qw;
      d[b + 8] = rock.ax; d[b + 9] = rock.ay; d[b + 10] = rock.az; d[b + 11] = rock.spin;
      d[b + 12] = rock.shape; d[b + 13] = rock.type; d[b + 14] = rock.seed; d[b + 15] = rock.phase;
      d[b + 16] = rock.sx; d[b + 17] = rock.sy; d[b + 18] = rock.sz; d[b + 19] = this.sunT(rock.x, rock.y);
      if (tkx !== 0 || tky !== 0) { d[b] -= tkx * d[b + 2]; d[b + 1] -= tky * d[b + 2]; }
      if (M) M.appendRock(d, b, rPx);
    }
    const res = B.commit();
    M?.commit();
    this.stats.drawn = res.drawn;
    this.stats.tris = res.tris;
  }

  setVisible(v) {
    this.enabled = !!v;
    this.group.visible = this.enabled;
    this.minerals?.setVisible(this.enabled);
  }
}
