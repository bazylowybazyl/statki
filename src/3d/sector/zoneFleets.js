// src/3d/sector/zoneFleets.js — FLOTY NA MAPIE STREFY (port `dema/mapa-gwiezdna-floty.js`): jak w Starsectorze flota
// to kilka małych statków w szyku z ogonami silników w barwie frakcji.
//
//   • SYLWETKI — sprite'y kadłubów gry w jednym atlasie 2048 × 768 (komórki 512 × 256, kadr przycięty do alfy,
//     mipmapy), składany w tle z ImageBitmap na OffscreenCanvas (src/3d/canvas2d.js — działa w workerze renderu).
//     Skład floty z danych (`fleetComposition`); szyk i rozmiary ikon — tu (px CSS przy skali 1, skala z zoomu).
//     STRATY (`view.fleetLosses`, etap bitwy): rysuje się skład bez ostatnich `losses` okrętów.
//   • OGONY — wstęgi za każdym statkiem z HISTORII położeń floty: bufor storage `wiersze × (TRAIL.samples + 2)` vec4 —
//     kolumna 0: (widoczność, ciąg 0..1, nurt, liczba okrętów bez strat), 1: teraz (x, y, kurs, t), 2…: próbki co
//     `TRAIL.every` s (przesuwane na CPU). Shader składa punkt wstęgi = położenie floty w chwili próbki + przesunięcie
//     statku w szyku obrócone kursem z tej chwili (px → ly przez BIEŻĄCY zoom).
//   • POŚWIATA DYSZ — kwad addytywny za rufą, siła z ciągu (HDR → bloom).
// Wiersz gracza (Atlas) po flotach sektora. Losowość obrazu — brak (fazy z indeksów).
//
// RUCH OKRĘTÓW (domyślnie, słowa użytkownika 2026-12-01: „latają jako zbita kupa — da się zrobić, żeby były trochę
// bardziej »fizyczne«?”): każdy okręt floty to własne ciało względem punktu floty (`src/render/zoneFleetMotion.js` —
// bezwładność wg klasy, szyk wg rodzaju floty, odpychanie, dryf na postoju). Bufor storage OKRĘTÓW `(1 + samples) ×
// okręty` vec4 (ox, oy [u — px logiczne przy skali ikon 1], kurs, ciąg): przedział 0 — teraz, 1…samples — pierścień
// próbek (głowa `ringHead`, próbki razem z historią wiersza); punkt ogona = położenie floty w chwili próbki + przesunięcie
// okrętu z tej próbki × (skala ikon / zoom). Wysyłka: przedział „teraz” co klatkę, próbka — jej przedział (dwa rozłączne
// zakresy `zbierzZakresy`, nie jeden od zera do głowy — ten wysyłał średnio pół bufora co próbkę).
// `?szyk=stary` — dawny sztywny szyk `fleetFormation` (ten sam graf i bufor co przed zmianą).
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, clamp, cos, exp, float, int, max, min, mix, positionGeometry, sin, smoothstep, storage, texture,
  uniform, varyingProperty, vec2, vec3, vec4, length, abs, step
} from 'three/tsl';
import { acesGryInv } from '../skybake/skyGameColor.js';
import { createCanvas2D, loadImageBitmap } from '../canvas2d.js';
import { fleetComposition, hashU32, FLEET_KINDS, SECTOR_FLIGHT, CORE_FACTIONS } from '../../game/sector/index.js';
import { FACTIONS } from '../../data/factions.js';
import { zoneShipScale } from '../../render/zoneScreen.js';
import { FleetMotion, MAP_HULL_LEN, MOTION, formationMarkRadius } from '../../render/zoneFleetMotion.js';
import { zbierzZakresy, zbierzZakresyCaly } from '../zakresyWysylki.js';

/**
 * Sylwetki: klucz → plik sprite'a gry i długość ikony [px CSS przy skali 1 — zoom lotu 190 px/ly]. Małe jak na mapie
 * Starsectora (uwaga użytkownika 2026-11-08: „statki wciąż za duże”). Nowa klasa w FLEET_HULL_CLASSES → wpis tutaj
 * i długość w `MAP_HULL_LEN` (`src/render/zoneFleetMotion.js` — czysty moduł ruchu i nakładka liczą z niej szyk).
 * Adres DOSŁOWNIE `new URL('…', import.meta.url)` — Vite przepisuje przy budowie (paczka Electrona) tylko taki zapis;
 * opakowanie w funkcję liczyło adres względem chunku paczki → 404 i floty bez sylwetek (przegląd 1B).
 */
export const MAP_HULLS = Object.freeze({
  atlas: { src: new URL('../../../assets/capital_ship_rect_v1.png', import.meta.url).href, len: MAP_HULL_LEN['atlas'] },
  'terra:fregata': { src: new URL('../../assets/ships/terranfrigate.png', import.meta.url).href, len: MAP_HULL_LEN['terra:fregata'] },
  'terra:niszczyciel': { src: new URL('../../assets/ships/terrandestroyer.png', import.meta.url).href, len: MAP_HULL_LEN['terra:niszczyciel'] },
  'terra:pancernik': { src: new URL('../../assets/ships/terranbattleship.png', import.meta.url).href, len: MAP_HULL_LEN['terra:pancernik'] },
  'terra:lotniskowiec': { src: new URL('../../assets/ships/terrancarrier.png', import.meta.url).href, len: MAP_HULL_LEN['terra:lotniskowiec'] },
  'piraci:fregata': { src: new URL('../../assets/ships/piratefrigate.png', import.meta.url).href, len: MAP_HULL_LEN['piraci:fregata'] },
  'piraci:niszczyciel': { src: new URL('../../assets/ships/piratedestroyer.png', import.meta.url).href, len: MAP_HULL_LEN['piraci:niszczyciel'] },
  'piraci:pancernik': { src: new URL('../../assets/ships/piratebattleship.png', import.meta.url).href, len: MAP_HULL_LEN['piraci:pancernik'] },
  prom: { src: new URL('../../../assets/inter_station_shuttle.png', import.meta.url).href, len: MAP_HULL_LEN['prom'] },
  kontenerowiec: { src: new URL('../../../assets/container_ship.png', import.meta.url).href, len: MAP_HULL_LEN['kontenerowiec'] },
  frachtowiec: { src: new URL('../../../assets/long_haul_freighter.png', import.meta.url).href, len: MAP_HULL_LEN['frachtowiec'] },
  ciezki: { src: new URL('../../../assets/ships/heavy_freighter.png', import.meta.url).href, len: MAP_HULL_LEN['ciezki'] }
});
const HULL_KEYS = Object.keys(MAP_HULLS);
const ATLAS = Object.freeze({ cols: 4, rows: 3, cellW: 512, cellH: 256, pad: 10 });

/** Ogony: próbki historii, odstęp [s], życie [s], szerokość (× długość, najmniej `minHalfPx` px połowy), prędkość pełnego ogona [ly/s]. */
export const TRAIL = Object.freeze({ samples: 32, every: 0.075, life: 2.3, widthK: 0.13, minHalfPx: 1.4, fullSpeed: 0.07 });
/**
 * Wiersz bufora historii (vec4): 0 — info (widoczność, ciąg, nurt, okręty bez strat), 1 — teraz (x, y, kurs, t),
 * 2 … samples + 1 — próbki, samples + 2 — BARWA wiersza (liniowo; frakcja z widoku co klatkę — konwoje zmieniają ją z kursem).
 */
const STRIDE = TRAIL.samples + 3;
const COLOR_COL = TRAIL.samples + 2;

const PLAYER_COLOR = '#79dcff';
const PIRATE_COLOR = '#ff5a4a';

/** Skala ikon statków z przybliżenia (px LOGICZNE na ly) — `zoneShipScale` (src/render/zoneScreen.js): do lotu jak dawniej, wyżej prawie liniowo, bez sufitu. */
export function shipScaleFor(pxPerLy) {
  return zoneShipScale(pxPerLy);
}

function hexToLinear(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

const hash01 = (...p) => hashU32('szyk floty', ...p) / 4294967296;

/**
 * Szyk floty [px przy skali 1, osie gry: x wzdłuż kursu]: prowadzący z przodu, za nim rzędy — okręty klinem do 6 w
 * rzędzie, konwój kolumną po 3; co drugi rząd przesunięty, drobny rozrzut z hasza (`salt` — flota). Środek ciężkości
 * w punkcie floty. Zwraca przesunięcia i promień kółka floty.
 */
export function fleetFormation(kind, keys, salt = 0) {
  const n = keys.length;
  const lens = keys.map((k) => MAP_HULLS[k].len);
  const avg = lens.reduce((a, b) => a + b, 0) / n;
  const sx = avg * (kind === 'trade' ? 1.3 : 1.05);
  const sy = avg * (kind === 'trade' ? 1.0 : 0.92);
  const rows = [1];
  for (let left = n - 1, r = 1; left > 0; r++) {
    const w = Math.min(left, kind === 'trade' ? 3 : Math.min(6, r + 1));
    rows.push(w);
    left -= w;
  }
  const off = [];
  let x = 0;
  rows.forEach((w, r) => {
    if (r > 0) x -= r === 1 ? Math.max(sx, lens[0] * 0.5 + avg * 0.7) : sx;
    for (let k = 0; k < w; k++) {
      const jx = r ? (hash01(salt, r, k, 1) - 0.5) * 0.45 * sx : 0;
      const jy = r ? (hash01(salt, r, k, 2) - 0.5) * 0.35 * sy : 0;
      off.push([x + jx, (k - (w - 1) / 2) * sy + (r % 2 ? 0.25 * sy : 0) + jy]);
    }
  });
  const cx = off.reduce((a, o) => a + o[0], 0) / off.length;
  const cy = off.reduce((a, o) => a + o[1], 0) / off.length;
  for (const o of off) { o[0] -= cx; o[1] -= cy; }
  let radius = 0;
  off.forEach((o, i) => { radius = Math.max(radius, Math.sqrt(o[0] * o[0] + o[1] * o[1]) + lens[i] * 0.5); });
  return { off, radius: radius + 5 };
}

/** Klucze sylwetek składu floty (rodzina piraci / terra + klasa). */
export function fleetHullKeys(f) {
  const fam = f.kind === 'pirate' ? 'piraci' : 'terra';
  return fleetComposition(f).map((c) => (MAP_HULLS[`${fam}:${c}`] ? `${fam}:${c}` : c));
}

/** Kanwa do 1 × 1 (zwolnienie bufora od razu, bez czekania na odśmiecanie). */
function releaseCanvas(c) {
  if (!c) return;
  c.width = 1;
  c.height = 1;
}

function instancedQuad(n, attrs) {
  const base = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(base.index);
  geo.setAttribute('position', base.getAttribute('position'));
  for (const [name, attr] of attrs) geo.setAttribute(name, attr);
  geo.instanceCount = n;
  return geo;
}

export class ZoneFleets {
  /**
   * @param {THREE.Scene} scene — scena strefy
   * @param {object} sector
   * @param {object} fleets — stan z createFleets (kind, faction, skład); położenia co klatkę z `view`
   * @param {object} U — uniformy obrazu (pxPerLy, time)
   */
  constructor(scene, sector, fleets, U, opts = {}) {
    /** 'nowy' — ruch okrętów (domyślnie), 'stary' — dawny sztywny szyk (`?szyk=stary`). */
    this.szyk = opts.szyk === 'stary' ? 'stary' : 'nowy';
    this.scene = scene;
    this.sector = sector;
    this.list = fleets.fleets;
    this.U = U;
    this.shipScale = uniform(1);
    this.rows = this.list.length + 1;
    this.playerRow = this.list.length;
    this.hist = new Float32Array(this.rows * STRIDE * 4);
    this.histAttr = new THREE.StorageBufferAttribute(this.hist, 4);
    this.histNode = storage(this.histAttr, 'vec4', this.rows * STRIDE).toReadOnly().setName('strefaFlotyHistoria');
    this.vis = new Float32Array(this.rows);
    this._rowColorSet = new Uint8Array(this.rows);
    /** Frakcja wiersza z rekordu przy budowie (widok bez `fleetFaction` — dawny klej). */
    this._baseFaction = new Int16Array(this.rows).fill(-1);
    fleets.fleets.forEach((f, r) => { this._baseFaction[r] = CORE_FACTIONS.indexOf(f.faction); });
    this.sampleAcc = 0;
    this.loaded = false;
    this.cells = new Map();
    this.meshes = [];
    this._buildShipList();
    this._buildAtlas();
    if (this.szyk === 'stary') {
      this._buildTrails();
      this._buildShips();
    } else {
      this._buildMotion(fleets.fleets);
      this._buildTrailsV2();
      this._buildShipsV2();
    }
  }

  // ── skład i szyk ───────────────────────────────────────────────────────────────────────────────────
  _buildShipList() {
    const ships = [];
    /** Promień kółka floty [px przy skali 1] i barwa na wiersz (nakładka 2D strony — `rowCircle`). */
    this.rowRadius = new Float32Array(this.rows);
    this.rowCount = new Float32Array(this.rows);
    this.rowColor = [];
    this.list.forEach((f, r) => {
      const keys = fleetHullKeys(f);
      const { off, radius } = fleetFormation(f.kind, keys, r);
      const col = f.kind === 'pirate' ? PIRATE_COLOR : (FACTIONS[f.faction]?.color || '#9fb4d0');
      this.rowRadius[r] = radius;
      this.rowCount[r] = keys.length;
      this.rowColor[r] = col;
      // Dużo ogonów obok siebie sumuje się (mieszanie addytywne) — jasność na statek maleje z liczebnością.
      const boost = (f.kind === 'trade' ? 0.8 : 1.15) * Math.min(1, 2.6 / Math.sqrt(keys.length));
      keys.forEach((k, i) => ships.push({ row: r, idx: i, key: k, ox: off[i][0], oy: off[i][1], color: col, boost, phase: (r * 2.399 + i * 1.713) % 6.283 }));
    });
    this.atlasRadius = MAP_HULLS.atlas.len * 0.5 + 5;
    this.rowRadius[this.playerRow] = this.atlasRadius;
    this.rowCount[this.playerRow] = 1;
    this.rowColor[this.playerRow] = PLAYER_COLOR;
    ships.push({ row: this.playerRow, idx: 0, key: 'atlas', ox: 0, oy: 0, color: PLAYER_COLOR, boost: 1.3, phase: 0.4 });
    this.ships = ships;
    for (let r = 0; r < this.rows; r++) this._setRowColor(r, this.rowColor[r]);
  }

  // ── atlas sylwetek (składany w tle; do końca sylwetki są puste, ogony już są) ──────────────────────
  _buildAtlas() {
    const A = ATLAS;
    this.atlasCanvas = createCanvas2D(A.cols * A.cellW, A.rows * A.cellH);
    const tex = new THREE.CanvasTexture(this.atlasCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    this.atlasTex = tex;
    HULL_KEYS.forEach((k, i) => this.cells.set(k, { i, u0: 0, v0: 0, u1: 0, v1: 0, aspect: 0.4 }));
    // bez kanwy (Node — testy grafów) sylwetki zostają puste
    this.loading = !this.atlasCanvas ? Promise.resolve() : this._loadAtlas().catch((e) => console.error('[strefa: floty] atlas sylwetek', e));
  }

  async _loadAtlas() {
    const A = ATLAS;
    const ctx = this.atlasCanvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const W = this.atlasCanvas.width;
    const H = this.atlasCanvas.height;
    await Promise.all(HULL_KEYS.map(async (k) => {
      const img = await loadImageBitmap(MAP_HULLS[k].src);
      // Kadr: prostokąt alfy > 8 na pomniejszonej kopii.
      const sw = 320;
      const sh = Math.max(1, Math.round(img.height * sw / img.width));
      const c = createCanvas2D(sw, sh);
      const cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(img, 0, 0, sw, sh);
      const d = cx.getImageData(0, 0, sw, sh).data;
      let x0 = sw;
      let y0 = sh;
      let x1 = -1;
      let y1 = -1;
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          if (d[(y * sw + x) * 4 + 3] > 8) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = sw - 1; y1 = sh - 1; }
      const s = img.width / sw;
      const bx = x0 * s;
      const by = y0 * s;
      const bw = (x1 - x0 + 1) * s;
      const bh = (y1 - y0 + 1) * s;
      const cell = this.cells.get(k);
      const col = cell.i % A.cols;
      const row = Math.floor(cell.i / A.cols);
      const fw = A.cellW - A.pad * 2;
      const fh = A.cellH - A.pad * 2;
      const fit = Math.min(fw / bw, fh / bh);
      const dw = bw * fit;
      const dh = bh * fit;
      const dx = col * A.cellW + (A.cellW - dw) / 2;
      const dy = row * A.cellH + (A.cellH - dh) / 2;
      // Dwa kroki pomniejszenia (z 2–4 tys. px do ~500) — mniej aliasingu niż jeden skok.
      const mid = createCanvas2D(Math.max(1, Math.round(dw * 2)), Math.max(1, Math.round(dh * 2)));
      const mx = mid.getContext('2d');
      mx.imageSmoothingQuality = 'high';
      mx.drawImage(img, bx, by, bw, bh, 0, 0, mid.width, mid.height);
      ctx.drawImage(mid, dx, dy, dw, dh);
      if (typeof img.close === 'function') img.close();
      // kanwy pomocnicze od razu do 1 × 1: OffscreenCanvas 2D w workerze trzyma bufor w procesie GPU do odśmiecania
      // (pomiar 2026-11-25: ~85 MB śmieci po starcie gry, zanim zebrał je GC)
      releaseCanvas(c);
      releaseCanvas(mid);
      Object.assign(cell, { u0: dx / W, v0: dy / H, u1: (dx + dw) / W, v1: (dy + dh) / H, aspect: bh / bw });
    }));
    this.atlasTex.needsUpdate = true;
    // Prostokąty uv i proporcje do atrybutów instancji.
    this.ships.forEach((s, n) => {
      const c = this.cells.get(s.key);
      this.shipB[n * 4] = c.u0; this.shipB[n * 4 + 1] = c.v0; this.shipB[n * 4 + 2] = c.u1; this.shipB[n * 4 + 3] = c.v1;
      this.shipC[n * 4] = c.aspect;
    });
    this.shipBAttr.needsUpdate = true;
    this.shipCAttr.needsUpdate = true;
    this.loaded = true;
  }

  /** Barwa floty z frakcji (indeks CORE_FACTIONS, −1 — bez frakcji) i rodzaju: piraci czerwoni. */
  _fleetHex(f, factionIdx) {
    if (f.kind === 'pirate') return PIRATE_COLOR;
    const id = factionIdx >= 0 ? CORE_FACTIONS[factionIdx] : null;
    return (id && FACTIONS[id]?.color) || '#9fb4d0';
  }

  /** Barwa wiersza (kolumna COLOR_COL bufora i barwa kółka nakładki) — tylko przy zmianie frakcji. */
  _setRowColor(r, hex) {
    if (this.rowColor[r] === hex && this._rowColorSet[r]) return;
    this.rowColor[r] = hex;
    this._rowColorSet[r] = 1;
    const [cr, cg, cb] = hexToLinear(hex);
    const o = (r * STRIDE + COLOR_COL) * 4;
    this.hist[o] = cr; this.hist[o + 1] = cg; this.hist[o + 2] = cb; this.hist[o + 3] = 1;
  }

  // ── wspólne węzły: punkt statku w chwili próbki ─────────────────────────────────────────────────────
  /** Kołysanie w szyku [px przy skali 1] z czasu i fazy statku. */
  _wobble(t, ph) {
    return vec2(sin(t.mul(0.71).add(ph)), cos(t.mul(0.53).add(ph.mul(1.7)))).mul(1.6);
  }

  /** Położenie [ly, osie strefy] punktu statku (przesunięcie lokalne `loc` w px przy skali 1) w próbce `s`. */
  _shipPoint(s, loc) {
    const k = this.shipScale.div(this.U.pxPerLy);
    const l = loc.mul(k);
    const c = cos(s.z);
    const sn = sin(s.z);
    return vec2(s.x.add(l.x.mul(c)).sub(l.y.mul(sn)), s.y.add(l.x.mul(sn)).add(l.y.mul(c)));
  }

  // ── RUCH OKRĘTÓW (szyk 'nowy') ───────────────────────────────────────────────────────────────────────
  /** Model ruchu (czysty moduł), bufor storage okrętów i promienie kółek z luźniejszego szyku. */
  _buildMotion(list) {
    const rows = list.map((f) => {
      const keys = fleetHullKeys(f);
      const K = FLEET_KINDS[f.kind] || FLEET_KINDS.patrol;
      return { kind: f.kind, keys, seeds: keys.map((_, i) => hashU32('szyk ruch', f.id, i)), speed: K.speed, accel: K.accel, turn: K.turn };
    });
    this.motion = new FleetMotion(rows);
    for (let r = 0; r < list.length; r++) this.rowRadius[r] = formationMarkRadius(this.motion.radius[r]);
    /** Okręty: floty po kolei (jak `motion.rowStart`), Atlas ostatni. */
    this.shipCount = this.ships.length;
    this.atlasShip = this.shipCount - 1;
    this.shipHist = new Float32Array((TRAIL.samples + 1) * this.shipCount * 4);
    this.shipHistAttr = new THREE.StorageBufferAttribute(this.shipHist, 4);
    this.shipHistNode = storage(this.shipHistAttr, 'vec4', (TRAIL.samples + 1) * this.shipCount).toReadOnly().setName('strefaFlotyOkrety');
    this.ringHead = uniform(0);
    this._head = 0;
    const R = this.list.length;
    this._act = new Uint8Array(R);
    this._alive = new Int32Array(R);
    this._fullUpload = true;
  }

  /** Punkt [ly, osie strefy]: położenie wiersza `s` (x, y) + przesunięcie okrętu `loc` [u] × (skala ikon / zoom). */
  _shipPointV2(s, loc) {
    return s.xy.add(loc.mul(this.shipScale.div(this.U.pxPerLy)));
  }

  /** Obrót wektora `v` o kąt `a` (osie gry). */
  _rot(v, a) {
    const c = cos(a);
    const sn = sin(a);
    return vec2(v.x.mul(c).sub(v.y.mul(sn)), v.x.mul(sn).add(v.y.mul(c)));
  }

  /** Element bufora okrętów: okręt `ship` (int), próbka historii `idx` (0 — teraz, 1…samples — pierścień od głowy). */
  _shipSample(ship, idx) {
    const K = TRAIL.samples;
    const slot = int(this.ringHead).sub(idx).add(1 + K).mod(int(K)).add(1).mul(min(idx, int(1)));
    return this.shipHistNode.element(slot.mul(this.shipCount).add(ship));
  }

  _buildTrailsV2() {
    const K = TRAIL.samples;
    const n = this.ships.length * K;
    const tA = new Float32Array(n * 4);
    const tB = new Float32Array(n * 4);
    this.ships.forEach((s, si) => {
      const len = MAP_HULLS[s.key].len;
      for (let i = 0; i < K; i++) {
        const o = (si * K + i) * 4;
        tA[o] = s.row; tA[o + 1] = si; tA[o + 2] = 0; tA[o + 3] = len;
        tB[o] = i; tB[o + 1] = s.phase; tB[o + 2] = s.boost; tB[o + 3] = s.idx;
      }
    });
    const geo = instancedQuad(n, [
      ['tA', new THREE.InstancedBufferAttribute(tA, 4)],
      ['tB', new THREE.InstancedBufferAttribute(tB, 4)]
    ]);
    const H = this.histNode;
    const vAcross = varyingProperty('float', 'vOgQ');
    const vA = varyingProperty('float', 'vOgA');
    const vHot = varyingProperty('float', 'vOgH');
    const vC = varyingProperty('vec4', 'vOgC');
    const mat = new THREE.NodeMaterial();
    mat.name = 'Strefa:ogony';
    mat.side = THREE.DoubleSide;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.depthTest = false;
    mat.forceSinglePass = true;
    mat.blending = THREE.AdditiveBlending;
    mat.positionNode = Fn(() => {
      const a = attribute('tA', 'vec4');
      const b = attribute('tB', 'vec4');
      const q = positionGeometry.xy;
      const base0 = int(a.x).mul(STRIDE).toVar();
      const ship = int(a.y).toVar();
      const info = H.element(base0).toVar();
      const idx = int(b.x).add(int(q.x.mul(0.5).add(0.5))).toVar();
      const iP = max(idx.sub(1), int(0)).toVar();
      const iN = min(idx.add(1), int(K)).toVar();
      const s0 = H.element(base0.add(1).add(idx)).toVar();
      const sP = H.element(base0.add(1).add(iP)).toVar();
      const sN = H.element(base0.add(1).add(iN)).toVar();
      const g0 = this._shipSample(ship, idx).toVar();
      const gP = this._shipSample(ship, iP).toVar();
      const gN = this._shipSample(ship, iN).toVar();
      // rufa okrętu: jego przesunięcie od punktu floty z chwili próbki − pół długości wzdłuż JEGO kursu
      const rear = vec2(a.w.mul(-0.47), 0.0);
      const p0 = this._shipPointV2(s0, g0.xy.add(this._rot(rear, g0.z))).toVar();
      const pP = this._shipPointV2(sP, gP.xy.add(this._rot(rear, gP.z))).toVar();
      const pN = this._shipPointV2(sN, gN.xy.add(this._rot(rear, gN.z))).toVar();
      const tg = pN.sub(pP).toVar();
      const tl = length(tg);
      const nrm = vec2(tg.y.negate(), tg.x).div(max(tl, 1e-7)).toVar();
      const age = this.U.time.sub(s0.w);
      const fade = clamp(float(1.0).sub(age.div(TRAIL.life)), 0.0, 1.0).toVar();
      const dtS = max(s0.w.sub(sN.w), 1e-3);
      // prędkość WŁASNA okrętu (droga rufy między próbkami)
      const spd = length(p0.sub(pN)).div(dtS);
      const moving = smoothstep(TRAIL.fullSpeed * 0.12, TRAIL.fullSpeed, spd);
      const alive = step(b.w.add(0.5), info.w);
      const halfW = max(a.w.mul(TRAIL.widthK).mul(this.shipScale), TRAIL.minHalfPx).mul(fade.mul(0.65).add(0.35)).div(this.U.pxPerLy);
      const pos = p0.add(nrm.mul(q.y).mul(halfW));
      vAcross.assign(q.y);
      vA.assign(fade.mul(fade).mul(moving).mul(info.x).mul(info.z.mul(0.7).add(1.0)).mul(alive).mul(g0.w.mul(0.5).add(0.5)));
      vHot.assign(fade.mul(fade).mul(fade).mul(fade));
      vC.assign(vec4(H.element(base0.add(COLOR_COL)).rgb, b.z));
      return vec3(pos.x, pos.y.negate(), 0.0);
    })();
    mat.fragmentNode = Fn(() => {
      const x = abs(vAcross);
      const prof = exp(x.mul(x).mul(-2.6)).mul(float(1.0).sub(smoothstep(0.75, 1.0, x)));
      const core = exp(x.mul(x).mul(-14.0)).mul(vHot).mul(0.45);
      const rgb = vC.rgb.mul(prof).add(vec3(core)).mul(vC.w).mul(vA);
      return vec4(rgb, 1.0);
    })();
    this.trails = new THREE.Mesh(geo, mat);
    this.trails.frustumCulled = false;
    this.trails.renderOrder = -400;
    this.scene.add(this.trails);
    this.meshes.push(this.trails);
  }

  _buildShipsV2() {
    const n = this.ships.length;
    const sA = new Float32Array(n * 4);
    this.shipB = new Float32Array(n * 4);
    this.shipC = new Float32Array(n * 4);
    this.ships.forEach((s, i) => {
      sA[i * 4] = s.row; sA[i * 4 + 1] = i; sA[i * 4 + 2] = 0; sA[i * 4 + 3] = MAP_HULLS[s.key].len;
      this.shipC[i * 4] = 0.4; this.shipC[i * 4 + 1] = s.phase; this.shipC[i * 4 + 2] = s.boost; this.shipC[i * 4 + 3] = s.idx;
    });
    this.shipBAttr = new THREE.InstancedBufferAttribute(this.shipB, 4);
    this.shipCAttr = new THREE.InstancedBufferAttribute(this.shipC, 4);
    const geo = instancedQuad(n, [
      ['sA', new THREE.InstancedBufferAttribute(sA, 4)],
      ['sB', this.shipBAttr],
      ['sC', this.shipCAttr]
    ]);
    const H = this.histNode;
    const SH = this.shipHistNode;

    // Sylwetka: kwad długość × (długość · proporcja), obrócony WŁASNYM kursem okrętu.
    {
      const vUv = varyingProperty('vec2', 'vStUv');
      const vV = varyingProperty('float', 'vStV');
      const mat = new THREE.NodeMaterial();
      mat.name = 'Strefa:sylwetki';
      mat.transparent = true;
      mat.depthWrite = false;
      mat.depthTest = false;
      mat.forceSinglePass = true;
      mat.blending = THREE.NormalBlending;
      mat.positionNode = Fn(() => {
        const a = attribute('sA', 'vec4');
        const b = attribute('sB', 'vec4');
        const c = attribute('sC', 'vec4');
        const q = positionGeometry.xy;
        const base0 = int(a.x).mul(STRIDE).toVar();
        const info = H.element(base0).toVar();
        const live = H.element(base0.add(1)).toVar();
        const g = SH.element(int(a.y)).toVar();
        // y lokalny gry w dół: góra kwadu (q.y = +1, scena w górę) = −y gry.
        const corner = vec2(q.x.mul(a.w).mul(0.5), q.y.negate().mul(a.w).mul(c.x).mul(0.5));
        const p = this._shipPointV2(live, g.xy.add(this._rot(corner, g.z)));
        vUv.assign(vec2(mix(b.x, b.z, q.x.mul(0.5).add(0.5)), mix(b.y, b.w, float(0.5).sub(q.y.mul(0.5)))));
        vV.assign(info.x.mul(step(c.w.add(0.5), info.w)));
        return vec3(p.x, p.y.negate(), 0.0);
      })();
      mat.fragmentNode = Fn(() => {
        const t = texture(this.atlasTex, vUv);
        const rgb = acesGryInv(min(t.rgb.mul(1.1), vec3(0.82)));
        return vec4(rgb, t.a.mul(vV));
      })();
      this.shipMesh = new THREE.Mesh(geo, mat);
      this.shipMesh.frustumCulled = false;
      this.shipMesh.renderOrder = -380;
      this.scene.add(this.shipMesh);
      this.meshes.push(this.shipMesh);
    }

    // Poświata dysz: kwad za rufą, siła z WŁASNEGO ciągu okrętu (HDR → bloom).
    {
      const vQ = varyingProperty('vec2', 'vDyQ');
      const vI = varyingProperty('float', 'vDyI');
      const vCol = varyingProperty('vec3', 'vDyC');
      const mat = new THREE.NodeMaterial();
      mat.name = 'Strefa:dysze';
      mat.transparent = true;
      mat.depthWrite = false;
      mat.depthTest = false;
      mat.forceSinglePass = true;
      mat.blending = THREE.AdditiveBlending;
      mat.positionNode = Fn(() => {
        const a = attribute('sA', 'vec4');
        const c = attribute('sC', 'vec4');
        const q = positionGeometry.xy;
        const base0 = int(a.x).mul(STRIDE).toVar();
        const info = H.element(base0).toVar();
        const live = H.element(base0.add(1)).toVar();
        const g = SH.element(int(a.y)).toVar();
        const r = a.w.mul(g.w.mul(0.1).add(0.09)).mul(info.z.mul(0.35).add(1.0)).toVar();
        const loc = this._rot(vec2(a.w.mul(-0.5), 0.0), g.z).add(vec2(q.x, q.y.negate()).mul(r));
        const p = this._shipPointV2(live, g.xy.add(loc));
        vQ.assign(q);
        vI.assign(info.x.mul(g.w.mul(0.8).add(0.2)).mul(c.z).mul(step(c.w.add(0.5), info.w)));
        vCol.assign(H.element(base0.add(COLOR_COL)).rgb);
        return vec3(p.x, p.y.negate(), 0.0);
      })();
      mat.fragmentNode = Fn(() => {
        const r2 = vQ.x.mul(vQ.x).add(vQ.y.mul(vQ.y));
        const k = exp(r2.mul(-5.0)).mul(float(1.0).sub(smoothstep(0.6, 1.0, r2)));
        const hot = exp(r2.mul(-22.0));
        return vec4(vCol.mul(k).add(vec3(hot.mul(0.6))).mul(vI).mul(0.55), 1.0);
      })();
      this.glowMesh = new THREE.Mesh(geo, mat);
      this.glowMesh.frustumCulled = false;
      this.glowMesh.renderOrder = -390;
      this.scene.add(this.glowMesh);
      this.meshes.push(this.glowMesh);
    }
  }

  /** Zapis okrętu `i` do przedziału `slot` bufora okrętów. */
  _putShip(slot, i, ox, oy, hd, thr) {
    const o = (slot * this.shipCount + i) * 4;
    const b = this.shipHist;
    b[o] = ox; b[o + 1] = oy; b[o + 2] = hd; b[o + 3] = thr;
  }

  /**
   * Klatka ruchu: wiersze w kadrze (z zapasem na szyk i ogon) liczone modelem, zimne stają na miejscach przy wejściu;
   * przedział „teraz” bufora okrętów; wiersz, który stanął na miejscach, dostaje bieżące przesunięcia we WSZYSTKICH
   * próbkach (bez ogonów ze starego szyku).
   */
  _updateMotion(t, view, n, camX, camY, hw, hh) {
    const M = this.motion;
    const k = this.shipScale.value / Math.max(1e-6, this.U.pxPerLy.value);
    const act = this._act;
    const camOk = Number.isFinite(camX) && hw > 0;
    // mapa z daleka (`MOTION.simZoomMin`): ruchu nie widać — wiersze zimne, okręty zostają na ostatnich przesunięciach
    const sim = this.U.pxPerLy.value >= MOTION.simZoomMin;
    for (let r = 0; r < n; r++) {
      const m = M.radius[r] * k * 1.6 + 0.6;
      act[r] = sim && (!camOk || (Math.abs(view.fleetX[r] - camX) < hw + m && Math.abs(view.fleetY[r] - camY) < hh + m)) ? 1 : 0;
      this._alive[r] = this.hist[r * STRIDE * 4 + 3];
    }
    for (let r = n; r < act.length; r++) act[r] = 0;
    const sh = view.ship;
    M.setAtlas(Number(sh.x) || 0, Number(sh.y) || 0, sh.visible === 0 || sh.visible === false ? 0 : 1);
    M.update(t, view.fleetX, view.fleetY, view.fleetHeading, view.fleetSpeed, act, this._alive, n);
    let snap = false;
    for (let r = 0; r < n; r++) {
      if (!act[r]) continue;
      const i1 = M.rowStart[r + 1];
      for (let i = M.rowStart[r]; i < i1; i++) this._putShip(0, i, M.ox[i], M.oy[i], M.hd[i], M.thr[i]);
      if (M.snapped[r]) {
        snap = true;
        // próbki położenia wiersza też od nowa (martwe): skok krótszy niż próg `_writeRow` (1 ly — np. flota po nawrocie,
        // przewinięcie o chwilę) zostawiał ogony-kreski od starych miejsc do nowych
        const o = r * STRIDE * 4;
        const hb = this.hist;
        for (let c = 2; c < COLOR_COL; c++) {
          const p = o + c * 4;
          hb[p] = hb[o + 4]; hb[p + 1] = hb[o + 5]; hb[p + 2] = hb[o + 6]; hb[p + 3] = -1e6;
        }
        for (let sl = 1; sl <= TRAIL.samples; sl++) {
          for (let i = M.rowStart[r]; i < i1; i++) this._putShip(sl, i, M.ox[i], M.oy[i], M.hd[i], M.thr[i]);
        }
      }
    }
    const ship = view.ship;
    const thr = Math.min(1, (Number(ship.speed) || 0) / SECTOR_FLIGHT.cruise);
    this._putShip(0, this.atlasShip, 0, 0, Number(ship.heading) || 0, thr);
    if (snap || this._fullUpload) { zbierzZakresyCaly(this.shipHistAttr); this._fullUpload = false; } else zbierzZakresy(this.shipHistAttr, 0, this.shipCount * 4);
  }

  /** Próbka historii okrętów: głowa pierścienia o jeden, przedział głowy = „teraz”. */
  _sampleShips() {
    const K = TRAIL.samples;
    this._head = (this._head + 1) % K;
    this.ringHead.value = this._head;
    const S = this.shipCount * 4;
    const dst = (1 + this._head) * S;
    this.shipHist.copyWithin(dst, 0, S);
    zbierzZakresy(this.shipHistAttr, dst, S);
  }

  // ── ogony ──────────────────────────────────────────────────────────────────────────────────────────
  _buildTrails() {
    const K = TRAIL.samples;
    const n = this.ships.length * K;
    const tA = new Float32Array(n * 4);
    const tB = new Float32Array(n * 4);
    this.ships.forEach((s, si) => {
      const len = MAP_HULLS[s.key].len;
      for (let i = 0; i < K; i++) {
        const o = (si * K + i) * 4;
        tA[o] = s.row; tA[o + 1] = s.ox; tA[o + 2] = s.oy; tA[o + 3] = len;
        tB[o] = i; tB[o + 1] = s.phase; tB[o + 2] = s.boost; tB[o + 3] = s.idx;
      }
    });
    const geo = instancedQuad(n, [
      ['tA', new THREE.InstancedBufferAttribute(tA, 4)],
      ['tB', new THREE.InstancedBufferAttribute(tB, 4)]
    ]);
    const H = this.histNode;
    const vAcross = varyingProperty('float', 'vOgQ');
    const vA = varyingProperty('float', 'vOgA');
    const vHot = varyingProperty('float', 'vOgH');
    const vC = varyingProperty('vec4', 'vOgC');
    const mat = new THREE.NodeMaterial();
    mat.name = 'Strefa:ogony';
    // Wstęga (styczna, normalna) po odbiciu osi y do sceny bywa lustrzana — bez cullingu.
    mat.side = THREE.DoubleSide;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.depthTest = false;
    mat.forceSinglePass = true;
    mat.blending = THREE.AdditiveBlending;
    mat.positionNode = Fn(() => {
      const a = attribute('tA', 'vec4');
      const b = attribute('tB', 'vec4');
      const q = positionGeometry.xy;
      const base0 = int(a.x).mul(STRIDE).toVar();
      const info = H.element(base0).toVar();
      const idx = int(b.x).add(int(q.x.mul(0.5).add(0.5))).toVar();
      const iP = max(idx.sub(1), int(0)).toVar();
      const iN = min(idx.add(1), int(K)).toVar();
      const s0 = H.element(base0.add(1).add(idx)).toVar();
      const sP = H.element(base0.add(1).add(iP)).toVar();
      const sN = H.element(base0.add(1).add(iN)).toVar();
      // Rufa statku: przesunięcie w szyku + kołysanie z chwili próbki − pół długości wzdłuż kursu.
      const ofs = vec2(a.y, a.z);
      const rear = vec2(a.w.mul(0.47), 0.0);
      const p0 = this._shipPoint(s0, ofs.add(this._wobble(s0.w, b.y)).sub(rear)).toVar();
      const pP = this._shipPoint(sP, ofs.add(this._wobble(sP.w, b.y)).sub(rear));
      const pN = this._shipPoint(sN, ofs.add(this._wobble(sN.w, b.y)).sub(rear));
      const tg = pN.sub(pP).toVar();
      const tl = length(tg);
      const nrm = vec2(tg.y.negate(), tg.x).div(max(tl, 1e-7)).toVar();
      const age = this.U.time.sub(s0.w);
      const fade = clamp(float(1.0).sub(age.div(TRAIL.life)), 0.0, 1.0).toVar();
      const dtS = max(s0.w.sub(sN.w), 1e-3);
      const spd = length(s0.xy.sub(sN.xy)).div(dtS);
      const moving = smoothstep(TRAIL.fullSpeed * 0.12, TRAIL.fullSpeed, spd);
      // okręt poza składem bez strat (indeks ≥ liczba okrętów wiersza) — bez ogona
      const alive = step(b.w.add(0.5), info.w);
      const halfW = max(a.w.mul(TRAIL.widthK).mul(this.shipScale), TRAIL.minHalfPx).mul(fade.mul(0.65).add(0.35)).div(this.U.pxPerLy);
      const pos = p0.add(nrm.mul(q.y).mul(halfW));
      vAcross.assign(q.y);
      vA.assign(fade.mul(fade).mul(moving).mul(info.x).mul(info.z.mul(0.7).add(1.0)).mul(alive));
      vHot.assign(fade.mul(fade).mul(fade).mul(fade));
      vC.assign(vec4(H.element(base0.add(COLOR_COL)).rgb, b.z));
      return vec3(pos.x, pos.y.negate(), 0.0);
    })();
    mat.fragmentNode = Fn(() => {
      const x = abs(vAcross);
      const prof = exp(x.mul(x).mul(-2.6)).mul(float(1.0).sub(smoothstep(0.75, 1.0, x)));
      const core = exp(x.mul(x).mul(-14.0)).mul(vHot).mul(0.45);
      const rgb = vC.rgb.mul(prof).add(vec3(core)).mul(vC.w).mul(vA);
      return vec4(rgb, 1.0);
    })();
    this.trails = new THREE.Mesh(geo, mat);
    this.trails.frustumCulled = false;
    this.trails.renderOrder = -400;
    this.scene.add(this.trails);
    this.meshes.push(this.trails);
  }

  // ── sylwetki i dysze ───────────────────────────────────────────────────────────────────────────────
  _buildShips() {
    const n = this.ships.length;
    const sA = new Float32Array(n * 4);
    this.shipB = new Float32Array(n * 4);
    this.shipC = new Float32Array(n * 4);
    this.ships.forEach((s, i) => {
      sA[i * 4] = s.row; sA[i * 4 + 1] = s.ox; sA[i * 4 + 2] = s.oy; sA[i * 4 + 3] = MAP_HULLS[s.key].len;
      this.shipC[i * 4] = 0.4; this.shipC[i * 4 + 1] = s.phase; this.shipC[i * 4 + 2] = s.boost; this.shipC[i * 4 + 3] = s.idx;
    });
    this.shipBAttr = new THREE.InstancedBufferAttribute(this.shipB, 4);
    this.shipCAttr = new THREE.InstancedBufferAttribute(this.shipC, 4);
    const geo = instancedQuad(n, [
      ['sA', new THREE.InstancedBufferAttribute(sA, 4)],
      ['sB', this.shipBAttr],
      ['sC', this.shipCAttr]
    ]);
    const H = this.histNode;

    // Sylwetka: kwad długość × (długość · proporcja), obrócony kursem floty.
    {
      const vUv = varyingProperty('vec2', 'vStUv');
      const vV = varyingProperty('float', 'vStV');
      const mat = new THREE.NodeMaterial();
      mat.name = 'Strefa:sylwetki';
      mat.transparent = true;
      mat.depthWrite = false;
      mat.depthTest = false;
      mat.forceSinglePass = true;
      mat.blending = THREE.NormalBlending;
      mat.positionNode = Fn(() => {
        const a = attribute('sA', 'vec4');
        const b = attribute('sB', 'vec4');
        const c = attribute('sC', 'vec4');
        const q = positionGeometry.xy;
        const base0 = int(a.x).mul(STRIDE).toVar();
        const info = H.element(base0).toVar();
        const live = H.element(base0.add(1)).toVar();
        // y lokalny gry w dół: góra kwadu (q.y = +1, scena w górę) = −y gry.
        const loc = vec2(a.y, a.z).add(this._wobble(live.w, c.y)).add(vec2(q.x.mul(a.w).mul(0.5), q.y.negate().mul(a.w).mul(c.x).mul(0.5)));
        const p = this._shipPoint(live, loc);
        // Atlas: v = 0 u góry obrazu (flipY = false), nos w +u.
        vUv.assign(vec2(mix(b.x, b.z, q.x.mul(0.5).add(0.5)), mix(b.y, b.w, float(0.5).sub(q.y.mul(0.5)))));
        vV.assign(info.x.mul(step(c.w.add(0.5), info.w)));
        return vec3(p.x, p.y.negate(), 0.0);
      })();
      mat.fragmentNode = Fn(() => {
        const t = texture(this.atlasTex, vUv);
        const rgb = acesGryInv(min(t.rgb.mul(1.1), vec3(0.82)));
        return vec4(rgb, t.a.mul(vV));
      })();
      this.shipMesh = new THREE.Mesh(geo, mat);
      this.shipMesh.frustumCulled = false;
      this.shipMesh.renderOrder = -380;
      this.scene.add(this.shipMesh);
      this.meshes.push(this.shipMesh);
    }

    // Poświata dysz: kwad za rufą, siła z ciągu wiersza (HDR → bloom).
    {
      const vQ = varyingProperty('vec2', 'vDyQ');
      const vI = varyingProperty('float', 'vDyI');
      const vCol = varyingProperty('vec3', 'vDyC');
      const mat = new THREE.NodeMaterial();
      mat.name = 'Strefa:dysze';
      mat.transparent = true;
      mat.depthWrite = false;
      mat.depthTest = false;
      mat.forceSinglePass = true;
      mat.blending = THREE.AdditiveBlending;
      mat.positionNode = Fn(() => {
        const a = attribute('sA', 'vec4');
        const c = attribute('sC', 'vec4');
        const q = positionGeometry.xy;
        const base0 = int(a.x).mul(STRIDE).toVar();
        const info = H.element(base0).toVar();
        const live = H.element(base0.add(1)).toVar();
        const r = a.w.mul(info.y.mul(0.1).add(0.09)).mul(info.z.mul(0.35).add(1.0)).toVar();
        const loc = vec2(a.y, a.z).add(this._wobble(live.w, c.y)).add(vec2(a.w.mul(-0.5), 0.0)).add(vec2(q.x, q.y.negate()).mul(r));
        const p = this._shipPoint(live, loc);
        vQ.assign(q);
        vI.assign(info.x.mul(info.y.mul(0.8).add(0.2)).mul(c.z).mul(step(c.w.add(0.5), info.w)));
        vCol.assign(H.element(base0.add(COLOR_COL)).rgb);
        return vec3(p.x, p.y.negate(), 0.0);
      })();
      mat.fragmentNode = Fn(() => {
        const r2 = vQ.x.mul(vQ.x).add(vQ.y.mul(vQ.y));
        const k = exp(r2.mul(-5.0)).mul(float(1.0).sub(smoothstep(0.6, 1.0, r2)));
        const hot = exp(r2.mul(-22.0));
        return vec4(vCol.mul(k).add(vec3(hot.mul(0.6))).mul(vI).mul(0.55), 1.0);
      })();
      this.glowMesh = new THREE.Mesh(geo, mat);
      this.glowMesh.frustumCulled = false;
      this.glowMesh.renderOrder = -390;
      this.scene.add(this.glowMesh);
      this.meshes.push(this.glowMesh);
    }
  }

  // ── klatka ─────────────────────────────────────────────────────────────────────────────────────────
  _writeRow(r, x, y, hd, visT, thr, burn, alive, dt, t) {
    const h = this.hist;
    this.vis[r] += (visT - this.vis[r]) * (1 - Math.exp(-dt * 5));
    if (dt === 0) this.vis[r] = visT;
    const o = r * STRIDE * 4;
    h[o] = this.vis[r];
    h[o + 1] = thr;
    h[o + 2] = burn;
    h[o + 3] = alive;
    h[o + 4] = x;
    h[o + 5] = y;
    h[o + 6] = hd;
    h[o + 7] = t;
    // Przeskok (teleport, start, czas wstecz): wszystkie próbki w miejscu, martwe.
    const dx = x - h[o + 8];
    const dy = y - h[o + 9];
    if ((h[o + 11] === 0 && h[o + 8] === 0 && h[o + 9] === 0) || dx * dx + dy * dy > 1 || h[o + 11] > t) {
      for (let i = 2; i < COLOR_COL; i++) {
        const p = o + i * 4;
        h[p] = x; h[p + 1] = y; h[p + 2] = hd; h[p + 3] = -1e6;
      }
    }
  }

  /**
   * Wiersze z widoku klatki: floty (położenie teraz, kurs, prędkość, widoczność, straty) i statek gracza; próbka
   * historii co `TRAIL.every` s (przesunięcie kolumn).
   */
  update(dt, t, view, pxPerLy, camX, camY, halfW, halfH) {
    this.shipScale.value = shipScaleFor(pxPerLy);
    const motion = this.szyk === 'nowy';
    const L = this.list;
    const n = Math.min(L.length, view.fleetX ? view.fleetX.length : 0);
    for (let r = 0; r < n; r++) {
      const f = L[r];
      const sp = (Number(view.fleetSpeed[r]) || 0) / FLEET_KINDS[f.kind].speed;
      const losses = Math.max(0, Number(view.fleetLosses?.[r]) || 0);
      const fi = view.fleetFaction ? view.fleetFaction[r] : this._baseFaction[r];
      this._setRowColor(r, this._fleetHex(f, fi === fi ? fi : -1));
      this._writeRow(r, view.fleetX[r], view.fleetY[r], view.fleetHeading[r], view.fleetVisible[r] > 0 ? 1 : 0,
        Math.min(1, sp), 0, Math.max(0, this.rowCount[r] - losses), dt, t);
    }
    for (let r = n; r < L.length; r++) this._writeRow(r, 0, 0, 0, 0, 0, 0, 0, dt, t);
    if (motion) this._updateMotion(t, view, n, camX, camY, halfW, halfH);
    const ship = view.ship;
    const thr = Math.min(1, (Number(ship.speed) || 0) / SECTOR_FLIGHT.cruise);
    this._writeRow(this.playerRow, ship.x, ship.y, ship.heading, ship.visible === 0 || ship.visible === false ? 0 : 1, thr, ship.burn ? 1 : 0, 1, dt, t);
    this.sampleAcc += dt;
    if (this.sampleAcc >= TRAIL.every) {
      this.sampleAcc %= TRAIL.every;
      const h = this.hist;
      for (let r = 0; r < this.rows; r++) {
        const o = r * STRIDE * 4;
        h.copyWithin(o + 12, o + 8, o + COLOR_COL * 4 - 4);
        h[o + 8] = h[o + 4];
        h[o + 9] = h[o + 5];
        h[o + 10] = h[o + 6];
        h[o + 11] = h[o + 7];
      }
      if (motion) this._sampleShips();
    }
    this.histAttr.needsUpdate = true;
  }

  /**
   * Po wgraniu atlasu na GPU (właściciel — `Core3D.queueTextureUpload`): kanwa źródłowa do 1 × 1, w teksturze zostaje
   * sam rozmiar (three nie czyta obrazu po wgraniu — atlas się nie zmienia).
   */
  releaseAtlasSource() {
    const c = this.atlasCanvas;
    if (!c || !this.loaded) return;
    this.atlasTex.image = { width: c.width, height: c.height };
    releaseCanvas(c);
    this.atlasCanvas = null;
  }

  /** Położenie wiersza teraz [ly], widoczność i promień kółka [px CSS przy bieżącej skali] — dla nakładki 2D. */
  rowCircle(r, out) {
    const o = r * STRIDE * 4;
    out.x = this.hist[o + 4];
    out.y = this.hist[o + 5];
    out.vis = this.vis[r];
    out.radius = this.rowRadius[r] * this.shipScale.value;
    out.color = this.rowColor[r];
    return out;
  }

  dispose() {
    this.atlasTex.dispose();
  }
}
