// src/3d/planetGen/planetGenBaker.js
//
// WYPIEKACZ MAP PLANETY NA GPU: opis z ziarna (planetGenSpec.js) → tekstury o tych samych rolach co `PLANET_MAPS`
// gry (dzień sRGB, noc sRGB, połysk, chmury sRGB) i mapa RZEŹBY (RGBA16F: wysokość, nachylenie, szorstkość — czyta ją
// materiał powierzchni generatora planetGenSurface.tsl.js), a dla olbrzymów — mapa dnia dla wspólnego silnika żywej
// atmosfery (planetGenGas.js). Bez nowego renderera: dostaje WebGPURenderer gry (Core3D.renderer) albo dema.
//
// Przebieg na planetę: (1) PRÓBA — pole wysokości w 192 × 96 → odczyt CPU → kwantyle ważone polem powierzchni
// (poziom morza z udziału oceanu, progi rodzaju); (2) POLE w pełnej rozdzielczości (RGBA32F, cel wspólny dla planet —
// `releaseScratch()` po układzie); (3) DZIEŃ, RZEŹBA (pełna), POŁYSK, NOC (połowa), CHMURY (pełna) — każde
// tylko gdy potrzebne (plannedMaps), cele z mipmapami. Grafy RAZ na rodzaj × przejście (bakeGraph); pipeline'y
// rozgrzewa `compile(rodzaje)` (compileAsyncNaCelu na celach tych samych formatów — pułapka 30).
//
// Pamięć: mapy planety należą do wyniku (`maps.dispose()`), cel pola i próby — do wypiekacza.
import * as THREE from 'three/webgpu';
import { compileAsyncNaCelu } from '../rozgrzewka.js';
import { resizeRenderTarget } from '../renderTargetResize.js';
import { describePlanet, plannedMaps, plannedBytes } from './planetGenSpec.js';
import { PLANET_GEN_TYPE } from './planetGenTypes.js';
import {
  buildReliefGraph, buildSpecGraph, buildNightGraph, buildCloudGraph, buildMaskGraph, buildCopyGraph, buildHeightCopyGraph,
  setBakeUniforms, drainTexture, CLOUD_CYCLONES
} from './planetGenBake.tsl.js';
import { computeDrainage } from './planetGenDrainage.js';
import { PLACE_T, PLACE_M, encodeClimate } from './planetGenPlace.js';
import { SOLID_TYPES } from './planetGenSolid.tsl.js';
import { GAS_BAKE, gasBakeUniforms } from './planetGenGasBake.tsl.js';
import { rngFor } from './planetGenRng.js';
import { cycloneAt } from './planetGenWeather.js';
import { planetCities } from './planetGenCities.js';
import { cityUniforms } from './planetGenCity.tsl.js';

export const PROBE_W = 192;
export const PROBE_H = 96;
const DEG = Math.PI / 180;

function makeTarget(w, h, { srgb = false, red = false, rg = false, float32 = false, half = false, mips = true, name = '', clamp = false } = {}) {
  const rt = new THREE.RenderTarget(w, h, {
    type: float32 ? THREE.FloatType : (half ? THREE.HalfFloatType : THREE.UnsignedByteType),
    format: red ? THREE.RedFormat : (rg ? THREE.RGFormat : THREE.RGBAFormat),
    depthBuffer: false, stencilBuffer: false,
    generateMipmaps: mips,
    minFilter: float32 ? THREE.NearestFilter : (mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter),
    magFilter: float32 ? THREE.NearestFilter : THREE.LinearFilter
  });
  const t = rt.texture;
  t.name = name;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = (float32 || clamp) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = mips;
  t.anisotropy = mips ? 8 : 1;
  return rt;
}

/** Kwantyle ważone (wagi = cos φ wiersza). `qs` — tablica ułamków. */
export function weightedQuantiles(values, weights, qs) {
  const n = values.length;
  const idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  idx.sort((a, b) => values[a] - values[b]);
  let total = 0;
  for (let i = 0; i < n; i++) total += weights[i];
  const out = new Array(qs.length);
  const order = qs.map((q, k) => [q, k]).sort((a, b) => a[0] - b[0]);
  let acc = 0;
  let j = 0;
  for (const [q, k] of order) {
    const target = q * total;
    while (j < n - 1 && acc + weights[idx[j]] < target) { acc += weights[idx[j]]; j++; }
    out[k] = values[idx[j]];
  }
  return out;
}

/** Okno przesunięte (`patchSlideSteps`): pasek sięga tyle tekseli w treść skopiowaną; pole — dodatkowo o tyle (sąsiedztwo operatorów). */
export const PATCH_SLIDE_EDGE = 4;
export const PATCH_SLIDE_FIELD = 8;

export class PlanetGenBaker {
  constructor(renderer) {
    this.renderer = renderer;
    this.quad = new THREE.QuadMesh();
    this.field = makeTarget(64, 32, { float32: true, mips: false, name: 'planetGenField' });
    this._probes = [];
    this._graphs = new Map();
    this._compiled = new Set();
    this.stats = { bakes: 0, compiles: 0, lastMs: 0 };
  }

  /** Graf przejścia (budowany raz): 'field:<rodzaj>', 'day:<rodzaj>', 'relief', 'spec', 'night', 'clouds', 'gas'. */
  graph(key) {
    let g = this._graphs.get(key);
    if (g) return g;
    const F = this.field.texture;
    const [pass, type] = key.split(':');
    if (pass === 'field') g = SOLID_TYPES[type].field();
    else if (pass === 'day') g = SOLID_TYPES[type].color(F);
    else if (pass === 'drain') g = SOLID_TYPES[type].drain(F);
    else if (pass === 'relief') g = buildReliefGraph(F);
    else if (pass === 'spec') g = buildSpecGraph(F);
    else if (pass === 'night') g = buildNightGraph(F);
    else if (pass === 'clouds') g = buildCloudGraph();
    else if (pass === 'mask') g = buildMaskGraph(F);
    else if (pass === 'gas') g = GAS_BAKE.build();
    else if (pass === 'copy8') g = buildCopyGraph();
    else if (pass === 'copyH') g = buildHeightCopyGraph();
    else throw new Error(`planetGen: nieznane przejście „${key}”`);
    this._graphs.set(key, g);
    return g;
  }

  /** Przejścia potrzebne rodzajowi: [klucz grafu, format celu]. */
  passesFor(type) {
    if (PLANET_GEN_TYPE[type].kind === 'gas') return [['gas', 'srgb']];
    const passes = [[`field:${type}`, 'float'], [`day:${type}`, 'srgb'], ['relief', 'half'], ['spec', 'red'], ['night', 'srgb'], ['clouds', 'srgb'], ['mask', 'rgba']];
    // rodzaje z rzekami: wejście spływu wody (wysokość i opad do odczytu CPU — planetGenDrainage.js)
    if (SOLID_TYPES[type].drain) passes.push([`drain:${type}`, 'float']);
    return passes;
  }

  // Tekstura spływu planety w grafie pola rodzaju (graf jest jeden na rodzaj — tekstura podstawiana przed rysunkiem).
  // Zwraca wartość `uDr`: bez spływu gałąź rzek jest wyłączona, a jej uniformy skończone (rozmiar 1 × 1).
  _bindDrain(type, drainage) {
    const g = this.graph(`field:${type}`);
    if (!g.drain || !drainage) return [1, 1, 0, 0];
    g.drain.value = drainage.texture;
    return drainage.uniforms;
  }

  // STRUMIENIE REGIONU (planetGenRegion.js): uniformy i tekstura siatki regionu dla okna `win` — tylko gdy region
  // jest policzony i leży w układzie tej samej ściany co okno; inaczej gałąź wyłączona, uniformy skończone.
  _regionU(type, base, win) {
    const g = this.graph(`field:${type}`);
    const rg = base.region;
    if (!g.drain2 || !rg || !rg.texture || rg.axes !== win.frame) return { uDr2: [1, 1, 0, 0], uRg: [0, 0, 1, 0], uRg2: [0, 0, 0, 0] };
    g.drain2.value = rg.texture;
    return { uDr2: [rg.size, rg.size, 1, rg.seed], uRg: [rg.a0, rg.b0, rg.cell, rg.carve], uRg2: [rg.ox, rg.oy, 0, 0] };
  }

  /**
   * Pole planety w oknie REGIONU (`region`: { axes, a0, b0, cell, size }) do odczytu CPU — wysokość z wyciętymi
   * dolinami rzek planety (x) i woda słodka (y > 0); bez strumieni regionu. Zwraca obietnicę tablicy RGBA (float).
   */
  readRegionField(base, region) {
    const r = this.renderer;
    const spec = base.spec;
    const N = region.size;
    const texKm = spec.rKm * region.cell;
    const t = SOLID_TYPES[spec.type].uniformsFor(spec, { size: Math.round(2 * Math.PI / region.cell), rKm: spec.rKm, texKm });
    if (!this._regionRt || this._regionRt.width !== N) {
      if (this._regionRt) this._regionRt.dispose();
      this._regionRt = makeTarget(N, N, { float32: true, mips: false, name: 'planetGenRegionIn' });
    }
    const prev = r.getRenderTarget();
    try {
      this._draw(`field:${spec.type}`, this._regionRt, {
        uSeed: [...spec.seedOffset, spec.seedInt], uRes: [N, N, 1 / N, 1 / N], uGeo: [spec.rKm, texKm, 0, 0],
        uWin: [region.a0, region.b0, region.cell, 1], uFrX: region.axes.x, uFrY: region.axes.y, uFrZ: region.axes.z,
        uLevels: [t.water ? 0 : -1e3, t.landTop || 3, t.water ? 1 : 0, 0], uQ: base.levels.uQ, uQ2: base.levels.uQ2,
        uOct: [t.octaves.x, t.octaves.y, t.octaves.z, t.octaves.w], ...t.field, uDr: this._bindDrain(spec.type, base.drainage)
      });
    } finally {
      r.setRenderTarget(prev);
    }
    return r.readRenderTargetPixelsAsync(this._regionRt, 0, 0, N, N);
  }

  /** Rozgrzewka pipeline'ów przejść dla rodzajów (w tle; obietnica — gotowe). */
  async compile(types) {
    const r = this.renderer;
    const dummies = {
      float: this.field, srgb: makeTarget(4, 2, { srgb: true, mips: false }), half: makeTarget(4, 2, { half: true, mips: false }),
      red: makeTarget(4, 2, { red: true, mips: false }), rgba: makeTarget(4, 2, { mips: false }),
      rg32: makeTarget(4, 2, { rg: true, float32: true, mips: false })
    };
    const prev = r.getRenderTarget();
    const jobs = [];
    const keys = new Set();
    for (const t of types) for (const [k, fmt] of this.passesFor(t)) if (!this._compiled.has(`${k}|${fmt}`)) keys.add(`${k}|${fmt}`);
    if (!keys.size) return;
    // AGENT (three r183, pułapka 45 w regule webgpu-tsl): compileAsync liczy węzły pod tymczasowym numerem renderu
    // „poprzedni + 1” (poza renderem = 1), a zwykły render bierze numer z licznika `info.calls` — PIERWSZY render
    // w życiu renderera też ma 1. Kompilacja przed pierwszym renderem zostawia więc węzły odświeżane „raz na
    // render” i grupę uniformów „render” oznaczone jako aktualne i pierwszy rysunek idzie ze stanem z kompilacji:
    // wypiek próby rysował pusty cel, kwantyle wychodziły 1 i planeta z wodą była samym oceanem (strona bez klatek
    // rAF przed wypiekiem — karta w tle, harness). Licznik podbity przed kompilacją usuwa zbieżność numerów.
    if (r.info && r.info.calls === 0) r.info.calls = 1;
    try {
      for (const kf of keys) {
        const [k, fmt] = kf.split('|');
        this.quad.material = this.graph(k).material;
        r.setRenderTarget(dummies[fmt]);
        jobs.push(compileAsyncNaCelu(r, this.quad, this.quad.camera));
        this._compiled.add(kf);
        this.stats.compiles++;
      }
    } finally {
      r.setRenderTarget(prev);
    }
    await Promise.all(jobs);
    for (const k of ['srgb', 'half', 'red', 'rgba', 'rg32']) dummies[k].dispose();
  }

  // Uniform `uRel` grafu rzeźby + mapa dnia tego samego celu (alfa na lądzie = wysokość koron — rodzaje z `canopyKm`).
  _reliefU(spec, dayTexture, canopy = true) {
    this.graph('relief').day.value = dayTexture;
    const r = spec.relief.rough;
    return [r[0], r[1], r[2], canopy ? (SOLID_TYPES[spec.type].canopyKm || 0) : 0];
  }

  // Uniformy miast planety (planetGenCity.tsl.js) — zapamiętane przy wyniku wypieku, odświeżane po zmianie listy.
  // `baked.siege` — stan oblężenia (planetGenSiege.js: cele i trafienia); zmiana = wyższe `siege.rev`.
  _cityU(baked) {
    const list = baked.cities || null;
    const sg = baked.siege || null;
    const rev = sg ? sg.rev : -1;
    if (baked._cityFor !== list || baked._siegeFor !== sg || baked._siegeRev !== rev) {
      baked._cityFor = list; baked._siegeFor = sg; baked._siegeRev = rev;
      baked._cityUni = cityUniforms(list, sg);
    }
    return baked._cityUni;
  }

  /**
   * Zmiana listy MIAST planety po wypieku (np. miasto bohater dema przy miejscu startowym: `planetCities(baked,
   * { hero })`): mapy planety zależne od miast (dzień, rzeźba, maski) pieczone od nowa w tych samych celach; okna
   * pod kamerą odświeża wołający (`patches.refresh()`). Wołać, gdy żadne okno nie jest w trakcie wypieku (wspólny
   * cel pola). Planeta z plików: lista zmienia się tylko dla okien (mapy z pliku zostają) — zwraca false.
   */
  setCities(baked, cities) {
    baked.cities = cities || [];
    const spec = baked.spec;
    if (spec.kind === 'gas' || baked.fromFiles || !baked.rt || !baked.rt.day || !baked.rt.relief) return false;
    const r = this.renderer;
    const W = baked.size;
    const H = W / 2;
    const texKm = 2 * Math.PI * spec.rKm / W;
    const tu = SOLID_TYPES[spec.type].uniformsFor(spec, { size: W, rKm: spec.rKm, texKm });
    const common = {
      uSeed: [...spec.seedOffset, spec.seedInt], uRes: [W, H, 1 / W, 1 / H], uGeo: [spec.rKm, texKm, 0, 0],
      uWin: [0, 0, 1e-3, 0], uFrX: [1, 0, 0], uFrY: [0, 1, 0], uFrZ: [0, 0, 1],
      uLevels: [tu.water ? 0 : -1e3, tu.landTop || 3, tu.water ? 1 : 0, 0], uQ: baked.levels.uQ, uQ2: baked.levels.uQ2,
      uOct: [tu.octaves.x, tu.octaves.y, tu.octaves.z, tu.octaves.w]
    };
    const prev = r.getRenderTarget();
    try {
      this._ensureField(W, H);
      this._draw(`field:${spec.type}`, this.field, { ...common, ...tu.field, uDr: this._bindDrain(spec.type, baked.drainage), ...this._cityU(baked) });
      this._draw(`day:${spec.type}`, baked.rt.day, { ...common, ...tu.color, ...this._cityU(baked) });
      this._draw('relief', baked.rt.relief, { ...common, uRel: this._reliefU(spec, baked.rt.day.texture) });
      if (baked.rt.mask) this._draw('mask', baked.rt.mask, { ...common, ...this._cityU(baked) });
    } finally {
      r.setRenderTarget(prev);
    }
    return true;
  }

  _draw(graphKey, target, values) {
    const g = this.graph(graphKey);
    setBakeUniforms(g.U, values);
    this.quad.material = g.material;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  _ensureField(w, h) {
    resizeRenderTarget(this.field, w, h, this.renderer);
  }

  _probeTarget(i) {
    while (this._probes.length <= i) this._probes.push(makeTarget(PROBE_W, PROBE_H, { float32: true, mips: false, name: `planetGenProbe${this._probes.length}` }));
    return this._probes[i];
  }

  /** Wypiek jednej planety (bakeSystem z jedną planetą). */
  async bake(specOrDesc, opts = {}) {
    return (await this.bakeSystem([specOrDesc], opts))[0];
  }

  /**
   * Wypiek map UKŁADU (lista opisów albo { type, seed, … }): (1) próby pól wszystkich planet z powierzchnią naraz
   * i JEDEN odczyt (opóźnienie odczytu GPU → CPU płaci się raz na układ, nie na planetę), (2) wszystkie przejścia
   * pełnej rozdzielczości bez czekania, (3) jedno czekanie na koniec pracy GPU. `size` — szerokość map (wysokość
   * size / 2), `sizes` — per planeta. Czas GPU (`gpuMs` wyniku całego układu) — ze znaczników czasu, gdy renderer
   * ma `trackTimestamp` (liczy wszystkie przejścia renderu od poprzedniego odczytu — rysunki klatek w tym czasie też).
   * Wynik: tablica { spec, size, maps: { day, relief?, spec?, night?, clouds?, mask? }, levels, gas?, bytes, ms,
   * dispose() }. `mask: true` — dodatkowo mapa masek pola (lawa, osady — materiał zbliżenia, buildMaskGraph).
   * Planety z rzekami (terran, ocean) dostają `drainage` — drzewo rzek ze spływu wody ({ texture, width, height,
   * data, stats, uniforms }; dane jak w planetGenDrainage.js — także dla gry: ujścia, biegi rzek); siatka spływu
   * ma szerokość mapy planety, najwyżej `drainSize`. `drainage: false` — bez rzek. W `drainage` zostają też dane
   * MIEJSC dla mapy terenu (planetGenPlace.js): `heightM` (Int16, metry), `temp` i `moist` (klimat w 8 bitach).
   * MIASTA (planetGenCities.js): planeta z rzekami dostaje `cities` — listę miejsc z ziarna i danych spływu; grafy
   * dnia i masek rysują w nich zabudowę i światła (mapa planety i okna pod kamerą). `cities: false` — bez miast,
   * obiekt — opcje `planetCities` (np. `{ hero }`). Zmiana listy po wypieku: `setCities`.
   */
  async bakeSystem(list, { size = 2048, sizes = null, mask = false, drainage = true, drainSize = 2048, cities = true } = {}) {
    const r = this.renderer;
    const t0 = performance.now();
    const timed = !!r.backend?.trackTimestamp;
    if (timed) await r.resolveTimestampsAsync('render');
    const items = list.map((d, i) => {
      const spec = d.look ? d : describePlanet(d);
      const W = (sizes && sizes[i]) || size;
      const texKm = 2 * Math.PI * spec.rKm / W;
      const ctx = { size: W, rKm: spec.rKm, texKm };
      const out = { spec, size: W, maps: {}, targets: [], rt: {}, levels: null, gas: null, bytes: plannedBytes(spec, W), ms: {} };
      out.dispose = () => {
        for (const t of out.targets) t.dispose();
        out.targets.length = 0;
        if (out.gas) out.gas.dispose();
        if (out.drainage) { out.drainage.texture.dispose(); out.drainage = null; }
      };
      const tu = spec.kind === 'gas' ? null : SOLID_TYPES[spec.type].uniformsFor(spec, ctx);
      return { spec, W, H: W / 2, texKm, ctx, out, tu };
    });
    const common = (it, w, h, extra = {}) => ({
      uSeed: [...it.spec.seedOffset, it.spec.seedInt], uRes: [w, h, 1 / w, 1 / h], uGeo: [it.spec.rKm, it.texKm, 0, 0],
      // cała mapa: gałąź wycinka wyłączona (w = 0), jej uniformy skończone i niezdegenerowane
      uWin: [0, 0, 1e-3, 0], uFrX: [1, 0, 0], uFrY: [0, 1, 0], uFrZ: [0, 0, 1], ...extra
    });
    const prev = r.getRenderTarget();
    try {
      // (1) próby (kanał w pola) — wszystkie naraz, jeden odczyt
      const solids = items.filter((it) => it.tu);
      const reads = solids.map((it, k) => {
        const oct = [it.tu.octaves.x, it.tu.octaves.y, it.tu.octaves.z, it.tu.octaves.w];
        it.oct = oct;
        const rt = this._probeTarget(k);
        this._draw(`field:${it.spec.type}`, rt, { ...common(it, PROBE_W, PROBE_H), uOct: oct, uLevels: [0, 1, 0, 0], ...it.tu.field, uDr: [1, 1, 0, 0] });
        return r.readRenderTargetPixelsAsync(rt, 0, 0, PROBE_W, PROBE_H);
      });
      const pixels = await Promise.all(reads);
      const tProbe = performance.now() - t0;
      const ws = new Float32Array(PROBE_W * PROBE_H);
      for (let y = 0; y < PROBE_H; y++) ws.fill(Math.cos(((y + 0.5) / PROBE_H - 0.5) * Math.PI), y * PROBE_W, (y + 1) * PROBE_W);
      const vs = new Float32Array(PROBE_W * PROBE_H);
      solids.forEach((it, k) => {
        const px = pixels[k];
        for (let i = 0; i < vs.length; i++) vs[i] = px[i * 4 + 3];
        const pq = it.tu.probeQ.map((q) => Math.min(0.999, Math.max(1e-4, q)));
        const qs = weightedQuantiles(vs, ws, [...pq, 0.01, 0.99, 0, 1]);
        it.uQ = qs.slice(0, 4);
        it.uQ2 = qs.slice(4, 8);
        it.out.levels = { uQ: it.uQ, uQ2: it.uQ2, sea: it.tu.water ? 0 : null };
        it.out.ms.probe = tProbe;
      });
      // (1b) SPŁYW WODY (planety z rzekami): pole bez rzek w rozdzielczości siatki spływu → wysokość, opad i klimat (RGBA32F)
      // → jeden odczyt na układ → drzewo rzek na CPU (planetGenDrainage.js) → tekstura dla grafu pola
      const wet = drainage ? solids.filter((it) => it.tu.drainage && SOLID_TYPES[it.spec.type].drain) : [];
      if (wet.length) {
        const tDrain = performance.now();
        const drainReads = wet.map((it) => {
          const DW = Math.min(it.W, drainSize);
          const DH = DW / 2;
          const texKm = 2 * Math.PI * it.spec.rKm / DW;
          const tuD = DW === it.W ? it.tu : SOLID_TYPES[it.spec.type].uniformsFor(it.spec, { size: DW, rKm: it.spec.rKm, texKm });
          const base = {
            ...common(it, DW, DH), uGeo: [it.spec.rKm, texKm, 0, 0], uLevels: [0, tuD.landTop || 3, 1, 0], uQ: it.uQ, uQ2: it.uQ2,
            uOct: [tuD.octaves.x, tuD.octaves.y, tuD.octaves.z, tuD.octaves.w]
          };
          this._ensureField(DW, DH);
          this._draw(`field:${it.spec.type}`, this.field, { ...base, ...tuD.field, uDr: [1, 1, 0, 0] });
          const rt = makeTarget(DW, DH, { float32: true, mips: false, name: 'planetGenDrainIn' });
          this._draw(`drain:${it.spec.type}`, rt, { ...base, ...tuD.color });
          it.drain = { W: DW, H: DH };
          return r.readRenderTargetPixelsAsync(rt, 0, 0, DW, DH).then((px) => { rt.dispose(); return px; });
        });
        const drainPx = await Promise.all(drainReads);
        wet.forEach((it, k) => {
          const { W: DW, H: DH } = it.drain;
          const px = drainPx[k];
          const n = DW * DH;
          const hh = new Float32Array(n);
          const rain = new Float32Array(n);
          // dane miejsc dla mapy terenu: wysokość [m] i klimat (temperatura, wilgotność — te same co w barwach lądu)
          const heightM = new Int16Array(n);
          const temp = new Uint8Array(n);
          const moist = new Uint8Array(n);
          for (let i = 0; i < n; i++) {
            const h = px[i * 4];
            hh[i] = h;
            rain[i] = px[i * 4 + 1];
            heightM[i] = Math.max(-32000, Math.min(32000, Math.round(h * 1000)));
            temp[i] = encodeClimate(px[i * 4 + 2], PLACE_T);
            moist[i] = encodeClimate(px[i * 4 + 3], PLACE_M);
          }
          const d = computeDrainage(hh, rain, DW, DH, { seed: it.spec.seedInt | 0 });
          const texture = drainTexture(d.data, DW, DH);
          r.initTexture(texture);
          it.out.drainage = {
            texture, width: DW, height: DH, data: d.data, stats: d.stats, uniforms: [DW, DH, 1, it.spec.seedInt % 65521], heightM, temp, moist
          };
          it.out.cities = cities ? planetCities(it.out, typeof cities === 'object' ? cities : {}) : [];
          it.out.bytes += n * 8;
          it.out.ms.drain = performance.now() - tDrain;
          it.out.ms.drainCpu = d.stats.ms;
        });
      }
      // (2) przejścia pełnej rozdzielczości
      for (const it of items) {
        const { spec, W, H, out } = it;
        const name = (m) => `planetGen:${spec.type}:${spec.seed}:${m}`;
        if (spec.kind === 'gas') {
          const day = makeTarget(W, H, { srgb: true, name: name('day') });
          out.targets.push(day);
          const gv = gasBakeUniforms(spec, it.ctx);
          gv.arrays(this.graph('gas'));
          this._draw('gas', day, { ...common(it, W, H), ...gv.values });
          out.maps.day = day.texture;
          out.rt.day = day;
          out.gas = gv.engine;
          // tekstura profilu wiatru na GPU od razu (węzeł tekstury per obiekt jej nie wgrywa — pusty sampler w grupie)
          r.initTexture(gv.engine.windTexture());
          continue;
        }
        const tu = it.tu;
        const plan = plannedMaps(spec);
        const levels = { uLevels: [tu.water ? 0 : -1e3, tu.landTop || 3, tu.water ? 1 : 0, 0], uQ: it.uQ, uQ2: it.uQ2, uOct: it.oct };
        this._ensureField(W, H);
        this._draw(`field:${spec.type}`, this.field, { ...common(it, W, H), ...levels, ...tu.field, uDr: this._bindDrain(spec.type, out.drainage), ...this._cityU(out) });
        const day = makeTarget(W, H, { srgb: true, name: name('day') });
        out.targets.push(day);
        this._draw(`day:${spec.type}`, day, { ...common(it, W, H), ...levels, ...tu.color, ...this._cityU(out) });
        out.maps.day = day.texture;
        out.rt.day = day;
        const relief = makeTarget(W, H, { half: true, name: name('relief') });
        out.targets.push(relief);
        this._draw('relief', relief, { ...common(it, W, H), ...levels, uRel: this._reliefU(spec, day.texture) });
        out.maps.relief = relief.texture;
        out.rt.relief = relief;
        if (plan.spec) {
          const t = makeTarget(W / 2, H / 2, { red: true, name: name('spec') });
          out.targets.push(t);
          this._draw('spec', t, { ...common(it, W / 2, H / 2), ...levels, uSpec: tu.spec || [0, 0, 0, 0] });
          out.maps.spec = t.texture;
          out.rt.spec = t;
        }
        if (plan.night) {
          const t = makeTarget(W / 2, H / 2, { srgb: true, name: name('night') });
          out.targets.push(t);
          this._draw('night', t, { ...common(it, W / 2, H / 2), ...levels, ...nightUniforms(spec, tu) });
          out.maps.night = t.texture;
          out.rt.night = t;
        }
        if (plan.clouds) {
          const t = makeTarget(W, H, { srgb: true, name: name('clouds') });
          out.targets.push(t);
          this._draw('clouds', t, { ...common(it, W, H), ...levels, ...cloudUniforms(spec, it.ctx) });
          out.maps.clouds = t.texture;
          out.rt.clouds = t;
        }
        if (mask) {
          const t = makeTarget(W, H, { name: name('mask') });
          out.targets.push(t);
          this._draw('mask', t, { ...common(it, W, H), ...levels, ...this._cityU(out) });
          out.maps.mask = t.texture;
          out.rt.mask = t;
          out.bytes += Math.round(W * H * 4 * 4 / 3);
        }
      }
    } finally {
      r.setRenderTarget(prev);
    }
    const device = r.backend?.device;
    if (device?.queue?.onSubmittedWorkDone) await device.queue.onSubmittedWorkDone();
    const total = performance.now() - t0;
    const gpuMs = timed ? await r.resolveTimestampsAsync('render') : null;
    this.stats.bakes += items.length;
    this.stats.lastMs = total;
    this.stats.lastGpuMs = gpuMs;
    for (const it of items) { it.out.ms.total = total; it.out.ms.system = items.length; it.out.ms.gpu = gpuMs; }
    return items.map((it) => it.out);
  }

  /**
   * PLANETA Z PLIKÓW (planetGenFiles.js): wynik o tym samym kształcie co `bakeSystem`, złożony z map wczytanych
   * z dysku — bez próby, pola i liczenia spływu. `pack`: { spec, size, levels, maps (opis z meta.json), images
   * { day, dayA?, night, clouds, spec, mask… } (tekstury z bajtami jak w celu wypieku), height (Float32Array, km,
   * size × size / 2), drainage { width, height, data, heightM, temp, moist, uniforms, stats } albo null }.
   * Mapy idą do celów tych samych rodzajów co po wypieku (te same próbniki i mipmapy); mapę rzeźby liczy z wysokości
   * ten sam graf co w wypieku. Okna pod kamerą piecze dalej wypiekacz (poziomy i siatka spływu są w wyniku).
   * Pierwsze wywołanie tworzy pipeline'y dwóch przejść przepisania synchronicznie — wołać na ekranie ładowania.
   */
  importPlanet(pack) {
    const r = this.renderer;
    const { spec, size: W, levels } = pack;
    const H = W / 2;
    const texKm = 2 * Math.PI * spec.rKm / W;
    // (miasta: lista zapisana przy wypaleniu plików — mapy z pliku mają je już narysowane; plik sprzed miast — bez)
    const out = { spec, size: W, maps: {}, targets: [], rt: {}, levels, gas: null, bytes: plannedBytes(spec, W), ms: {}, fromFiles: true, cities: pack.cities || [] };
    out.dispose = () => {
      for (const t of out.targets) t.dispose();
      out.targets.length = 0;
      if (out.drainage) { out.drainage.texture.dispose(); out.drainage = null; }
    };
    const name = (m) => `planetGen:${spec.type}:${spec.seed}:${m}`;
    const prev = r.getRenderTarget();
    try {
      if (pack.drainage) {
        const texture = drainTexture(pack.drainage.data, pack.drainage.width, pack.drainage.height);
        r.initTexture(texture);
        out.drainage = { ...pack.drainage, texture };
      }
      const g8 = this.graph('copy8');
      const copy = (key, opts) => {
        const src = pack.images[key];
        const m = pack.maps[key];
        if (!src || !m) return;
        const alpha = pack.images[`${key}A`] || null;
        g8.srcA.value = src;
        g8.srcB.value = alpha || src;
        const t = makeTarget(m.w, m.h, { ...opts, name: name(key) });
        out.targets.push(t);
        this._draw('copy8', t, { uCopy: [alpha ? 1 : 0, opts.srgb ? 1 : 0, 0, 0] });
        out.maps[key] = t.texture;
        out.rt[key] = t;
      };
      copy('day', { srgb: true });
      // rzeźba: wysokość do kanału x celu pola, potem graf rzeźby jak w wypieku (nachylenia, szorstkość)
      const tu = SOLID_TYPES[spec.type].uniformsFor(spec, { size: W, rKm: spec.rKm, texKm });
      const hTex = new THREE.DataTexture(pack.height, W, H, THREE.RedFormat, THREE.FloatType);
      hTex.minFilter = THREE.NearestFilter;
      hTex.magFilter = THREE.NearestFilter;
      hTex.generateMipmaps = false;
      hTex.colorSpace = THREE.NoColorSpace;
      hTex.needsUpdate = true;
      this._ensureField(W, H);
      this.graph('copyH').src.value = hTex;
      this._draw('copyH', this.field, { uCopy: [0, 0, 0, 0] });
      const relief = makeTarget(W, H, { half: true, name: name('relief') });
      out.targets.push(relief);
      this._draw('relief', relief, {
        uSeed: [...spec.seedOffset, spec.seedInt], uRes: [W, H, 1 / W, 1 / H], uGeo: [spec.rKm, texKm, 0, 0],
        uWin: [0, 0, 1e-3, 0], uFrX: [1, 0, 0], uFrY: [0, 1, 0], uFrZ: [0, 0, 1],
        // (wysokość z pliku ma już w sobie korony — bez dodatku: w = 0)
        uLevels: [tu.water ? 0 : -1e3, tu.landTop || 3, tu.water ? 1 : 0, 0], uQ: levels.uQ, uQ2: levels.uQ2,
        uRel: this._reliefU(spec, out.rt.day.texture, false)
      });
      out.maps.relief = relief.texture;
      out.rt.relief = relief;
      hTex.dispose();
      copy('spec', { red: true });
      copy('night', { srgb: true });
      copy('clouds', { srgb: true });
      copy('mask', {});
    } finally {
      r.setRenderTarget(prev);
    }
    this.stats.imports = (this.stats.imports || 0) + 1;
    return out;
  }

  /**
   * Cele WYCINKA pod kamerą (planetGenPatch.js): dzień sRGB, rzeźba RGBA16F, maski RGBA8 — z mipmapami, bez
   * zawijania. Wynik: { day, relief, mask, width, height, bytes, dispose() }.
   */
  createPatchTargets(width, height, tag = '') {
    const day = makeTarget(width, height, { srgb: true, clamp: true, name: `planetGenPatch:${tag}:day` });
    const relief = makeTarget(width, height, { half: true, clamp: true, name: `planetGenPatch:${tag}:relief` });
    const mask = makeTarget(width, height, { clamp: true, name: `planetGenPatch:${tag}:mask` });
    const set = {
      day, relief, mask, width, height, bytes: Math.round(width * height * (4 + 8 + 4) * 4 / 3),
      dispose() { day.dispose(); relief.dispose(); mask.dispose(); }
    };
    // cele na GPU od razu (węzły tekstur per obiekt nie wgrywają pustych — pusty próbnik w grupie wiązań)
    const r = this.renderer;
    const prev = r.getRenderTarget();
    for (const t of [day, relief, mask]) { r.setRenderTarget(t); r.clear(); }
    r.setRenderTarget(prev);
    return set;
  }

  /**
   * Wypiek WYCINKA mapy planety do celów `set` (createPatchTargets) — synchronicznie, bez odczytów: POLE (cel pola
   * wypiekacza w rozmiarze wycinka — nie wołaj `releaseScratch` między wycinkami), DZIEŃ, RZEŹBA, MASKI. `base` —
   * wynik `bakeSystem` tej planety (progi z próby całej planety — te same morza i kwantyle), `win` — okno:
   * { frame: { x, y, z } (osie układu wycinka), a0, b0 (kąt lewej górnej krawędzi [rad]), st (kąt teksela [rad]) }.
   * `tu` — `uniformsFor` rodzaju dla rozdzielczości wycinka (liczby oktaw, kratery; pamięć po poziomie u wołającego).
   */
  bakePatch(base, win, set, tu = null) {
    const r = this.renderer;
    const spec = base.spec;
    if (spec.kind === 'gas') throw new Error('planetGen: wycinek tylko dla planet z powierzchnią');
    const W = set.width;
    const H = set.height;
    const texKm = spec.rKm * win.st;
    const ctx = { size: Math.round(2 * Math.PI / win.st), rKm: spec.rKm, texKm };
    const t = tu || SOLID_TYPES[spec.type].uniformsFor(spec, ctx);
    const common = {
      uSeed: [...spec.seedOffset, spec.seedInt], uRes: [W, H, 1 / W, 1 / H], uGeo: [spec.rKm, texKm, 0, 0],
      uWin: [win.a0, win.b0, win.st, 1], uFrX: win.frame.x, uFrY: win.frame.y, uFrZ: win.frame.z,
      uLevels: [t.water ? 0 : -1e3, t.landTop || 3, t.water ? 1 : 0, 0], uQ: base.levels.uQ, uQ2: base.levels.uQ2,
      uOct: [t.octaves.x, t.octaves.y, t.octaves.z, t.octaves.w]
    };
    const prev = r.getRenderTarget();
    try {
      this._ensureField(W, H);
      this._draw(`field:${spec.type}`, this.field, { ...common, ...t.field, uDr: this._bindDrain(spec.type, base.drainage), ...this._regionU(spec.type, base, win), ...this._cityU(base) });
      this._draw(`day:${spec.type}`, set.day, { ...common, ...t.color, ...this._cityU(base) });
      this._draw('relief', set.relief, { ...common, uRel: this._reliefU(spec, set.day.texture) });
      this._draw('mask', set.mask, { ...common, ...this._cityU(base) });
    } finally {
      r.setRenderTarget(prev);
    }
    this.stats.patches = (this.stats.patches || 0) + 1;
    return t;
  }

  /**
   * Kroki wypieku wycinka W PASACH (planetGenPatch.js piecze krok na klatkę): [{ pass, band, bands }]. Pas = poziomy
   * pasek celu (nożyce); `mpPerStep` — ile megapikseli pola na krok (pole ~1 ms GPU na megapiksel, dzień ~0,7).
   * Kolejność przejść jak w `bakePatch`: całe POLE przed DNIEM, RZEŹBĄ i MASKAMI (czytają sąsiednie teksele pola).
   */
  patchSteps(set, kind = 'surface', mpPerStep = 2.2) {
    const B = Math.max(1, Math.ceil(set.width * set.height / 1e6 / mpPerStep));
    const steps = [];
    const add = (pass, n) => { for (let i = 0; i < n; i++) steps.push({ pass, band: i, bands: n }); };
    if (kind === 'clouds') { add('clouds', Math.max(1, Math.ceil(B * 0.8))); return steps; }
    // (pole z rzekami ze spływu: ~1,4 ms GPU na megapiksel — więcej pasów, krok zostaje przy ~2–3 ms)
    add('field', Math.max(1, Math.ceil(set.width * set.height / 1e6 / (mpPerStep / 1.4))));
    add('day', Math.max(1, Math.ceil(B * 0.7)));
    add('relief', Math.max(1, Math.ceil(B / 3)));
    add('mask', Math.max(1, Math.ceil(B / 4)));
    return steps;
  }

  /**
   * Kroki wypieku okna PRZESUNIĘTEGO o (dx, dy) tekseli względem okna już upieczonego w innych celach (ten sam układ
   * i teksel; + = ku rosnącym kolumnom / wierszom celu): treść wspólna KOPIOWANA (krok `copy` — wołający dopisuje
   * `from`: cele starego okna), wypiek tylko odsłoniętych pasków. Siatka okien jest stała, więc teksele wspólne są te
   * same — przesuwanie kadru kosztuje pasek, nie całe okno. Paski sięgają SLIDE_EDGE tekseli w treść skopiowaną
   * (teksele dawnego brzegu okna liczyły nachylenia z sąsiadów przyciętych do okna), pole — dodatkowo o sąsiedztwo.
   * Kroki: [{ pass: 'copy', dx, dy }, { pass, rect: [x, y, w, h], last }…].
   */
  patchSlideSteps(set, dx, dy, mpPerStep = 2.2) {
    const W = set.width;
    const H = set.height;
    const E = PATCH_SLIDE_EDGE;
    const clip = (x, y, w, h) => {
      const x0 = Math.max(0, x); const y0 = Math.max(0, y);
      return [x0, y0, Math.min(W, x + w) - x0, Math.min(H, y + h) - y0];
    };
    // odsłonięte prostokąty nowego okna (y od góry celu)
    const strips = [];
    if (dx > 0) strips.push([W - dx - E, 0, dx + E, H]); else if (dx < 0) strips.push([0, 0, -dx + E, H]);
    if (dy > 0) strips.push([0, H - dy - E, W, dy + E]); else if (dy < 0) strips.push([0, 0, W, -dy + E]);
    const steps = [{ pass: 'copy', dx, dy }];
    const add = (pass, grow, mp) => {
      const list = [];
      for (const s of strips) {
        const [x, y, w, h] = clip(s[0] - grow, s[1] - grow, s[2] + 2 * grow, s[3] + 2 * grow);
        if (w <= 0 || h <= 0) continue;
        // prostokąt w poziomych kawałkach po ~mp megapikseli
        const n = Math.max(1, Math.ceil(w * h / 1e6 / mp));
        for (let i = 0; i < n; i++) {
          const y0 = y + Math.round(h * i / n);
          list.push({ pass, rect: [x, y0, w, y + Math.round(h * (i + 1) / n) - y0], last: false });
        }
      }
      if (list.length) list[list.length - 1].last = true;
      steps.push(...list);
    };
    add('field', PATCH_SLIDE_FIELD, mpPerStep / 1.4);
    add('day', 0, mpPerStep / 0.7);
    add('relief', 0, mpPerStep * 3);
    add('mask', 0, mpPerStep * 4);
    return steps;
  }

  // Kopia wspólnej części okna z celów `from` do `set` z przesunięciem (dx, dy) — bez mipmap (robi je ostatni pasek).
  _copyPatch(from, set, dx, dy) {
    const W = set.width;
    const H = set.height;
    const sx = Math.max(0, dx); const sy = Math.max(0, dy);
    const w = W - Math.abs(dx); const h = H - Math.abs(dy);
    if (w <= 0 || h <= 0) return;
    const region = new THREE.Box2(new THREE.Vector2(sx, sy), new THREE.Vector2(sx + w, sy + h));
    const at = new THREE.Vector2(Math.max(0, -dx), Math.max(0, -dy));
    for (const k of ['day', 'relief', 'mask']) {
      const dst = set[k].texture;
      const mips = dst.generateMipmaps;
      dst.generateMipmaps = false;
      try { this.renderer.copyTextureToTexture(from[k].texture, dst, region, at); } finally { dst.generateMipmaps = mips; }
    }
  }

  // Rysunek prostokąta przejścia do celu (nożyce, bez czyszczenia); mipmapy tylko przy `mips`.
  _drawRect(graphKey, target, values, rect, mips) {
    const g = this.graph(graphKey);
    setBakeUniforms(g.U, values);
    this.quad.material = g.material;
    const r = this.renderer;
    const tex = target.texture;
    const gm = tex.generateMipmaps;
    const auto = r.autoClear;
    const st = r.getScissorTest();
    target.scissor.set(rect[0], rect[1], rect[2], rect[3]);
    if (!mips) tex.generateMipmaps = false;
    r.autoClear = false;
    r.setScissorTest(true);
    try {
      r.setRenderTarget(target);
      this.quad.render(r);
    } finally {
      r.setScissorTest(st);
      r.autoClear = auto;
      tex.generateMipmaps = gm;
      target.scissor.set(0, 0, target.width, target.height);
    }
  }

  // Rysunek jednego pasa przejścia do celu: nożyce na pas, bez czyszczenia celu (czyszczenie w WebGPU nie zna nożyc —
  // starłoby pasy już wypieczone), mipmapy dopiero po ostatnim pasie.
  _drawBand(graphKey, target, values, band, bands) {
    const g = this.graph(graphKey);
    setBakeUniforms(g.U, values);
    this.quad.material = g.material;
    const r = this.renderer;
    const y0 = Math.round(target.height * band / bands);
    const y1 = Math.round(target.height * (band + 1) / bands);
    const tex = target.texture;
    const mips = tex.generateMipmaps;
    const auto = r.autoClear;
    // AGENT: prostokąt nożyc bierze się z CELU (renderTarget.scissor), ale włącza je flaga RENDERERA
    // (setScissorTest) — sama flaga celu nic nie robi i każdy „pas” rysował cały cel (wypiek ×4 droższy, obraz ten sam)
    const st = r.getScissorTest();
    target.scissor.set(0, y0, target.width, y1 - y0);
    if (band < bands - 1) tex.generateMipmaps = false;
    r.autoClear = bands === 1;
    r.setScissorTest(bands > 1);
    try {
      r.setRenderTarget(target);
      this.quad.render(r);
    } finally {
      r.setScissorTest(st);
      r.autoClear = auto;
      tex.generateMipmaps = mips;
      target.scissor.set(0, 0, target.width, target.height);
    }
  }

  /**
   * Jeden krok wypieku wycinka (`step` z `patchSteps`) — jak `bakePatch` / `bakeCloudPatch`, ale jeden pas jednego
   * przejścia. Zwraca `tu` (uniformsFor rodzaju dla rozdzielczości okna — podaj je w kolejnych krokach). `wx` — stan
   * pogody zamrożony na cały wypiek okna chmur (pasy jednego okna muszą mieć tę samą chwilę).
   */
  bakePatchStep(base, win, set, tu, step, wx = null) {
    const r = this.renderer;
    const spec = base.spec;
    const W = set.width;
    const H = set.height;
    const texKm = spec.rKm * win.st;
    const ctx = { size: Math.round(2 * Math.PI / win.st), rKm: spec.rKm, texKm };
    const frame = {
      uSeed: [...spec.seedOffset, spec.seedInt], uRes: [W, H, 1 / W, 1 / H], uGeo: [spec.rKm, texKm, 0, 0],
      uWin: [win.a0, win.b0, win.st, 1], uFrX: win.frame.x, uFrY: win.frame.y, uFrZ: win.frame.z
    };
    const prev = r.getRenderTarget();
    try {
      if (step.pass === 'clouds') {
        this._drawBand('clouds', set.clouds, { ...frame, ...cloudUniforms(spec, ctx, wx) }, step.band, step.bands);
        return null;
      }
      if (step.pass === 'copy') {
        this._copyPatch(step.from, set, step.dx, step.dy);
        return tu;
      }
      const t = tu || SOLID_TYPES[spec.type].uniformsFor(spec, ctx);
      const common = {
        ...frame, uLevels: [t.water ? 0 : -1e3, t.landTop || 3, t.water ? 1 : 0, 0], uQ: base.levels.uQ, uQ2: base.levels.uQ2,
        uOct: [t.octaves.x, t.octaves.y, t.octaves.z, t.octaves.w]
      };
      // pas całego celu (`band`) albo prostokąt paska okna przesuniętego (`rect`)
      const draw = (key, target, values) => (step.rect ? this._drawRect(key, target, values, step.rect, step.last) : this._drawBand(key, target, values, step.band, step.bands));
      if (step.pass === 'field') {
        this._ensureField(W, H);
        draw(`field:${spec.type}`, this.field, { ...common, ...t.field, uDr: this._bindDrain(spec.type, base.drainage), ...this._regionU(spec.type, base, win), ...this._cityU(base) });
      } else if (step.pass === 'day') draw(`day:${spec.type}`, set.day, { ...common, ...t.color, ...this._cityU(base) });
      else if (step.pass === 'relief') draw('relief', set.relief, { ...common, uRel: this._reliefU(spec, set.day.texture) });
      else draw('mask', set.mask, { ...common, ...this._cityU(base) });
      if ((step.rect ? step.last : step.band === step.bands - 1) && step.pass === 'mask') this.stats.patches = (this.stats.patches || 0) + 1;
      return t;
    } finally {
      r.setRenderTarget(prev);
    }
  }

  /** Cel WYCINKA MAPY CHMUR pod kamerą (sRGB z mipmapami, bez zawijania). Wynik: { clouds, width, height, bytes, dispose() }. */
  createCloudPatchTarget(width, height, tag = '') {
    const clouds = makeTarget(width, height, { srgb: true, clamp: true, name: `planetGenPatch:${tag}:clouds` });
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(clouds);
    r.clear();
    r.setRenderTarget(prev);
    return { clouds, width, height, bytes: Math.round(width * height * 4 * 4 / 3), dispose() { clouds.dispose(); } };
  }

  /** Wypiek WYCINKA mapy chmur do `set.clouds` (okno `win` jak w `bakePatch`, w układzie kuli chmur). */
  bakeCloudPatch(base, win, set, wx = null) {
    const r = this.renderer;
    const spec = base.spec;
    const W = set.width;
    const H = set.height;
    const texKm = spec.rKm * win.st;
    const ctx = { size: Math.round(2 * Math.PI / win.st), rKm: spec.rKm, texKm };
    const prev = r.getRenderTarget();
    try {
      this._draw('clouds', set.clouds, {
        uSeed: [...spec.seedOffset, spec.seedInt], uRes: [W, H, 1 / W, 1 / H], uGeo: [spec.rKm, texKm, 0, 0],
        uWin: [win.a0, win.b0, win.st, 1], uFrX: win.frame.x, uFrY: win.frame.y, uFrZ: win.frame.z,
        ...cloudUniforms(spec, ctx, wx)
      });
    } finally {
      r.setRenderTarget(prev);
    }
    this.stats.patches = (this.stats.patches || 0) + 1;
    return null;
  }

  /** Cel MAPY POGODY (mapa chmur planety przeliczana w biegu — planetGenWeather.js): sRGB z mipmapami, jak mapa chmur. */
  createWeatherTarget(size, tag = '') {
    const t = makeTarget(size, size / 2, { srgb: true, name: `planetGenWeather:${tag}` });
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(t);
    r.clear();
    r.setRenderTarget(prev);
    return t;
  }

  /**
   * Jeden pas (`band` z `bands`) mapy chmur planety w chwili pogody `wx` do celu `target` — ten sam graf co mapa
   * wypieczona raz, z czasem. Mipmapy po ostatnim pasie.
   */
  bakeWeather(base, target, wx, band = 0, bands = 1) {
    const r = this.renderer;
    const spec = base.spec;
    const W = target.width;
    const H = target.height;
    const texKm = 2 * Math.PI * spec.rKm / W;
    const prev = r.getRenderTarget();
    try {
      this._drawBand('clouds', target, {
        uSeed: [...spec.seedOffset, spec.seedInt], uRes: [W, H, 1 / W, 1 / H], uGeo: [spec.rKm, texKm, 0, 0],
        uWin: [0, 0, 1e-3, 0], uFrX: [1, 0, 0], uFrY: [0, 1, 0], uFrZ: [0, 0, 1],
        ...cloudUniforms(spec, { size: W, rKm: spec.rKm, texKm }, wx)
      }, band, bands);
    } finally {
      r.setRenderTarget(prev);
    }
  }

  /** Zwalnia cel pola (wspólny dla planet — po wypieku układu). */
  releaseScratch() {
    resizeRenderTarget(this.field, 64, 32, this.renderer);
  }

  dispose() {
    this.field.dispose();
    for (const p of this._probes) p.dispose();
    for (const g of this._graphs.values()) g.material.dispose();
    this._graphs.clear();
  }
}

// ── Uniformy wspólnych przejść z opisu ───────────────────────────────────────────────────────────────────────────
function nightUniforms(spec, tu) {
  const n = spec.night;
  const civ = tu.civ || {};
  return {
    uCiv: [n.cities, civ.landOnly ?? 1, civ.latDeg ?? 50, civ.sea ?? 0],
    uCiv2: [civ.habW ?? 0, civ.freq ?? 26, civ.gain ?? 1, 0],
    uLava: [n.lava, 0, 0, 0],
    uLavaCol: tu.lavaColor || [1.0, 0.42, 0.08]
  };
}

// `wx` — stan pogody ({ time, wind, spin, humidity } z PlanetGenWeather.snapshot) albo null: mapa nieruchoma.
function cloudUniforms(spec, ctx, wx = null) {
  const c = spec.clouds;
  const rng = rngFor(spec.seed, `${spec.type}:cyklony`);
  const out = {
    uCloud: [c.cover, c.stretch, Math.min(CLOUD_CYCLONES, c.cyclones), c.style],
    uCloud2: [c.sizeMul * Math.sqrt(6371 / spec.rKm) ** 0.35, c.style === 0 ? 0.15 : 0.2, spec.look.bands ?? 0.6, (spec.look.swirl ?? 0.5) * 0.9],
    uTint: c.tint,
    uTint2: c.tint2 || c.tint,
    // (sufit 13: mapy planety ≤ 4096 px mają ≤ 8 oktaw — więcej liczą tylko wycinki pod kamerą)
    uOct: [0, 0, 0, Math.max(3, Math.min(13, Math.floor(Math.log2(ctx.size / 64)) + 2))]
  };
  for (let i = 0; i < CLOUD_CYCLONES; i++) {
    const hemi = rng.next() < 0.5 ? 1 : -1;
    // co trzeci tropikalny (12–28°, mały z okiem), reszta pozatropikalne (35–62°, duże, luźne — fronty)
    const tropical = i % 3 === 2;
    const d = tropical ? rng.dirInLat(12 * hemi, 28 * hemi) : rng.dirInLat(35 * hemi, 62 * hemi);
    const rad = tropical ? rng.range(0.05, 0.09) : rng.range(0.16, 0.28);
    if (wx) {
      // pogoda: oś przeniesiona wiatrem, kąt obrotu własnego i kąt przeniesienia (z fazą stałą cyklonu)
      const cy = cycloneAt(d, rad, wx.time, wx);
      out[`uCyc${i}`] = [...cy.axis, rad];
      out[`uCycS${i}`] = [cy.spin, cy.theta + i * 1.7, 0, 0];
    } else out[`uCyc${i}`] = [...d, rad];
  }
  if (wx) out.uWx = [wx.time, wx.wind, wx.humidity, 1];
  return out;
}

export { DEG };
