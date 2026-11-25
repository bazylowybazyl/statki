// src/3d/sector/zoneBakes.js — WYPIEKI STREFY: tło galaktyki 2560 × 1600 i sześć wariantów mgławic 1280 × 800
// (style `src/3d/skybake/`, nastawy jak w demie `dema/mapa-gwiezdna-obraz.js`).
//
// Dwa plany kroków (każdy krok czeka, aż GPU skończy poprzedni — `onSubmittedWorkDone`; materiał każdego passu
// kompiluje się ASYNCHRONICZNIE przed pierwszym rysunkiem — `compileAsyncNaCelu` na celu passu, zero pipeline'ów
// synchronicznych):
//   - NARAZ (domyślny — ekran ładowania, `finishNow` pod `Core3D.warmup.track`): passy w całości, marsz objętości
//     mgławicy w 8 pasach jak SkyBaker — ~0,3–0,6 s GPU razem (RTX), równolegle na całej karcie;
//   - W TLE (`open` — gdy obraz powstał już w grze): pasy z budżetu `BAKE_STEP_PX`, krok na klatkę. Marsz objętości
//     kosztuje ~3–5 ms GPU NA KROK niezależnie od wielkości pasa (długość marszu jednego wątku w środku masy, nie liczba
//     pikseli — pomiar 2026-11-24), więc w tle klatki gry tracą rytm przez ~5000 klatek: tylko zapas.
// `finishNow()` przełącza na plan NARAZ od początku bieżącej jednostki (tło albo wariant mgławicy). Cele istnieją od
// startu (WebGPU zeruje teksturę), więc materiały strefy budują się raz, a mgławice dochodzą po kolei bez przebudowy.
import * as THREE from 'three/webgpu';
import { float, ivec2, screenCoordinate, screenUV, texture, textureLoad, uint, uniform, vec3, vec4 } from 'three/tsl';
import { SkyBaker } from '../skybake/skyBaker.js';
import { createGalaktykaStyle } from '../skybake/styleGalaktyka.js';
import { createMglawicaStyle } from '../skybake/styleMglawica.js';
import { compileAsyncNaCelu } from '../rozgrzewka.js';
import { NEBULA_VARIANTS, NEBULA_BAKE_SIZE, BG_BAKE_SIZE, zoneBakeUnits } from './zoneBakeStamp.js';
import { skyHash } from '../skybake/skyBakeNoise.js';
import { srgbEncode } from '../skybake/skyGameColor.js';

export { NEBULA_VARIANTS, NEBULA_BAKE_SIZE, BG_BAKE_SIZE } from './zoneBakeStamp.js';

function makeCopyTarget(w, h) {
  const rt = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false });
  rt.texture.minFilter = THREE.LinearFilter;
  rt.texture.magFilter = THREE.LinearFilter;
  rt.texture.generateMipmaps = false;
  return rt;
}

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Krok wypieku = pas celu passu (czworokąt w NDC, jak pasy marszu SkyBakera): najwyżej tyle pikseli celu na krok —
 * nazwa passu stylu → budżet [px] (ciężkie passy marszu promienia — mniej). Strojenie: czas GPU kroku ≤ ~2 ms w klatce
 * gry (SPEC; pomiar `scripts/webgpu/strefa-obraz-gra.mjs` — koszt każdego kroku w klatce, zegar GPU co klatkę). Koszt
 * marszu objętości mgławicy jest NIERÓWNY: pas przez środek masy ~1,3–1,8 ms GPU na wiersz 1280 px (RTX, 2026-11-24),
 * brzeg ~0 — stąd jeden wiersz na krok (~800 kroków na wariant).
 */
export const BAKE_STEP_PX = Object.freeze({ default: 1 << 17, pola: 1 << 16, zasieg: 1 << 15, swiatlo1: 1 << 14, swiatlo2: 1 << 14, objetosc: 1280 });
/** Plan NARAZ (ekran ładowania): passy w całości, marsz objętości w 8 pasach (osobne zgłoszenia — jak SkyBaker). */
export const BAKE_STEP_PX_NARAZ = Object.freeze({ default: 1 << 24, objetosc: 1 << 17 });
const MAX_STRIPS = 1024;
/** Passy stylu z `sync: true` (SkyBaker czeka po nich na GPU) — plan NARAZ też. */
const SYNC_PASSES = new Set(['zasieg', 'swiatlo1', 'swiatlo2']);

function stripGeometry(i, n) {
  const y0 = -1 + 2 * i / n;
  const y1 = -1 + 2 * (i + 1) / n;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, y0, 0, 1, y0, 0, 1, y1, 0, -1, y1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export class ZoneBakes {
  constructor(renderer, sector, { coarse = true } = {}) {
    this.renderer = renderer;
    this.sector = sector;
    this.bgBaker = new SkyBaker(renderer, { width: BG_BAKE_SIZE.width, height: BG_BAKE_SIZE.height });
    this.bgStyle = createGalaktykaStyle();
    this.bgBaker.setStyle(this.bgStyle);
    const bgTex = this.bgBaker.texture;
    bgTex.wrapS = THREE.MirroredRepeatWrapping;
    bgTex.wrapT = THREE.MirroredRepeatWrapping;
    this.nebBaker = new SkyBaker(renderer, { width: NEBULA_BAKE_SIZE.width, height: NEBULA_BAKE_SIZE.height });
    this.nebStyle = createMglawicaStyle();
    this.nebBaker.setStyle(this.nebStyle);
    this.nebTargets = NEBULA_VARIANTS.map(() => makeCopyTarget(NEBULA_BAKE_SIZE.width, NEBULA_BAKE_SIZE.height));
    const copyMat = new THREE.NodeMaterial();
    copyMat.name = 'Strefa:kopia mglawicy';
    copyMat.fragmentNode = vec4(texture(this.nebBaker.texture, screenUV).rgb, 1.0);
    this._copyQuad = new THREE.QuadMesh(copyMat);
    this._stripCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    /** Postęp: tło gotowe, liczba gotowych mgławic, kroki, czasy [ms] (CPU kroków i ściana od startu). */
    this.stats = { bg: false, nebulae: 0, total: NEBULA_VARIANTS.length + 1, steps: 0, stepsTotal: 0, cpuMs: 0, maxStepMs: 0, t0: -1, doneMs: -1, compiles: 0 };
    this._compiled = new Set();
    this._stripGeos = new Map();
    this._stripMeshes = new Map();
    /** Zegar pomiaru kroków (narzędzia podmieniają — harness zamraża performance.now). */
    this.clock = nowMs;
    this.stats.passMs = {};
    this.coarse = !!coarse;
    this._steps = this._planSteps(this.coarse);
    this.stats.stepsTotal = this._steps.length;
    this._i = 0;
    this._busy = false;
    this._failed = false;
    /** Bramka pracy w tle: otwiera ją właściciel po rozgrzewce materiałów (compileList) — finishNow jej nie czeka. */
    this._open = false;
  }

  /** Otwarcie bramki pracy w tle (materiały wypiekacza rozgrzane). */
  open() { this._open = true; }
  get isOpen() { return this._open; }

  /** Obiekty do rozgrzewki: jeden wpis na materiał i cel ({ obj, cam, target }). */
  compileList() {
    const out = [];
    const seen = new Set();
    for (const s of this._steps) {
      if (!s.obj) continue;
      const key = `${s.obj.material.id}:${s.target.texture.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ obj: s.obj, cam: s.cam, target: s.target });
    }
    return out;
  }

  get bgTexture() { return this.bgBaker.texture; }
  nebulaTexture(i) { return this.nebTargets[i].texture; }
  get done() { return this._i >= this._steps.length; }

  /** Pasy passu: siatki (materiał passu, geometria pasa i z n) — raz na pass i liczbę pasów, wspólne dla wariantów. */
  _strips(material, n) {
    const key = `${material.id}:${n}`;
    let list = this._stripMeshes.get(key);
    if (list) return list;
    let geos = this._stripGeos.get(n);
    if (!geos) { geos = Array.from({ length: n }, (_, i) => stripGeometry(i, n)); this._stripGeos.set(n, geos); }
    list = geos.map((g) => { const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m; });
    this._stripMeshes.set(key, list);
    return list;
  }

  /** Kroki rysunku jednego passu (nazwa, materiał, cel) — pasy z budżetu planu (BAKE_STEP_PX / _NARAZ). */
  _passSteps(steps, name, material, target, table) {
    const px = target.width * target.height;
    const budget = table[name] || table.default;
    const n = Math.max(1, Math.min(MAX_STRIPS, Math.ceil(px / budget)));
    const cam = this._stripCamera;
    const wait = name === 'objetosc' || SYNC_PASSES.has(name);
    for (const mesh of this._strips(material, n)) steps.push({ name, obj: mesh, cam, target, wait, run: (r) => { r.render(mesh, cam); } });
  }

  /** Kroki wypieku (nastawy stylu, pasy passów, kopie wariantów, znaczniki postępu). */
  _planSteps(coarse) {
    const steps = [];
    const table = coarse ? BAKE_STEP_PX_NARAZ : BAKE_STEP_PX;
    const units = zoneBakeUnits(this.sector.seed);
    /** Początki jednostek (tło, warianty mgławic) — przełączenie planu wraca do początku bieżącej. */
    this._unitStart = [];
    const passSteps = (baker) => {
      for (const p of baker.passes) {
        if (p.borrowed) continue;
        this._passSteps(steps, p.name, p.material, p.target, table);
      }
      this._passSteps(steps, 'tekstura', baker._texQuad.material, baker.textureTarget, table);
    };
    // tło galaktyki: nastawa `gra`, bez gwiazd (gwiazdy rysuje obraz w rozdzielczości ekranu)
    const bg = this.bgStyle;
    const ub = units[0];
    this._unitStart.push(steps.length);
    steps.push({ apply: () => bg.apply(ub.params, ub.seed, this.bgBaker) });
    passSteps(this.bgBaker);
    steps.push({ mark: () => { this.stats.bg = true; } });
    const st = this.nebStyle;
    for (let i = 0; i < NEBULA_VARIANTS.length; i++) {
      const u = units[i + 1];
      this._unitStart.push(steps.length);
      steps.push({ apply: () => st.apply(u.params, u.seed, this.nebBaker) });
      passSteps(this.nebBaker);
      this._passSteps(steps, 'kopia', this._copyQuad.material, this.nebTargets[i], table);
      steps.push({ mark: () => { this.stats.nebulae++; } });
    }
    return steps;
  }

  /** Przełączenie na plan NARAZ (od początku bieżącej jednostki — tła albo wariantu mgławicy). Tylko poza krokiem. */
  useCoarse() {
    if (this.coarse || this._busy) return this.coarse;
    const doneUnits = (this.stats.bg ? 1 : 0) + this.stats.nebulae;
    this.coarse = true;
    this._steps = this._planSteps(true);
    this._i = doneUnits < this._unitStart.length ? this._unitStart[doneUnits] : this._steps.length;
    this.stats.stepsTotal = this._steps.length;
    return true;
  }

  _gpuIdle() {
    const q = this.renderer?.backend?.device?.queue;
    return q && q.onSubmittedWorkDone ? q.onSubmittedWorkDone() : Promise.resolve();
  }

  /**
   * Jeden krok (wołany raz na klatkę): kroki bez rysunku (nastawy, znaczniki) idą od razu, rysunek — najwyżej jeden,
   * po skończonej pracy GPU poprzedniego i po asynchronicznej kompilacji jego materiału. Zwraca true, gdy coś zrobił.
   */
  step(force = false, noWait = false) {
    if (this._busy || this._failed || this.done || (!this._open && !force)) return false;
    if (this.stats.t0 < 0) this.stats.t0 = nowMs();
    const r = this.renderer;
    while (this._i < this._steps.length) {
      const s = this._steps[this._i];
      if (s.apply) { s.apply(); this._i++; continue; }
      if (s.mark) { s.mark(); this._i++; continue; }
      // materiał tego passu jeszcze nie skompilowany na swoim celu → kompilacja w tle, rysunek w następnych klatkach
      const ck = s.obj ? `${s.obj.material.id}:${s.target.texture.id}` : '';
      if (s.obj && !this._compiled.has(ck)) {
        this._compiled.add(ck);
        this._busy = true;
        const prev = r.getRenderTarget();
        r.setRenderTarget(s.target);
        let p;
        try { p = compileAsyncNaCelu(r, s.obj, s.cam); } finally { r.setRenderTarget(prev); }
        this.stats.compiles++;
        Promise.resolve(p).then(() => { this._busy = false; }, (e) => { this._busy = false; console.error('[strefa: wypieki] kompilacja', e); });
        return true;
      }
      const t0 = nowMs();
      const tg = this.clock();
      const prev = r.getRenderTarget();
      const auto = r.autoClear;
      r.setRenderTarget(s.target);
      // pasy: cel bez czyszczenia między nimi (loadOp „load”, jak pasy marszu SkyBaker.bake)
      r.autoClear = false;
      try {
        s.run(r);
      } catch (e) {
        this._failed = true;
        console.error('[strefa: wypieki] krok', e);
      } finally {
        r.autoClear = auto;
        r.setRenderTarget(prev);
      }
      this._i++;
      this.stats.steps++;
      this.lastStep = s.name;
      const ms = nowMs() - t0;
      this.stats.cpuMs += ms;
      if (ms > this.stats.maxStepMs) this.stats.maxStepMs = ms;
      if (noWait && !this.done) return true;
      this._busy = true;
      const name = s.name;
      this._gpuIdle().then(() => {
        const g = this.clock() - tg;
        const pm = this.stats.passMs[name] || (this.stats.passMs[name] = { n: 0, sum: 0, max: 0 });
        pm.n++; pm.sum += g; if (g > pm.max) pm.max = g;
        this._busy = false;
        if (this.done && this.stats.doneMs < 0) this._finishMarks();
      });
      return true;
    }
    this._finishMarks();
    return false;
  }

  _finishMarks() {
    while (this._i < this._steps.length && (this._steps[this._i].mark || this._steps[this._i].apply)) {
      const s = this._steps[this._i++];
      (s.mark || s.apply)();
    }
    if (this.done && this.stats.doneMs < 0) {
      this.stats.doneMs = Math.round(nowMs() - this.stats.t0);
      this._releaseScratch();
      if (typeof this.onDone === 'function') this.onDone(this);
    }
  }

  /**
   * Po wypieku: cele pośrednie wypiekaczy (passy stylu, eksport, cały wypiekacz mgławic — warianty są w nebTargets) i
   * materiały pasów do zwolnienia — ~250 MB GPU (pomiar 2026-11-24: +340–375 MB z celami, szacunek samych tekstur
   * wyświetlanych ~86 MB). Zostaje tekstura tła (`bgBaker.textureTarget`) i sześć celów wariantów mgławic.
   */
  _releaseScratch() {
    if (this._released) return;
    this._released = true;
    const bg = this.bgBaker;
    for (const p of bg.passes) {
      if (p.borrowed) continue;
      p.material.dispose();
      p.target.dispose();
      for (const m of p.strips || []) m.geometry.dispose();
    }
    bg.passes = [];
    bg.exportTarget?.dispose();
    bg._expQuad?.material.dispose();
    bg._texQuad?.material.dispose();
    bg.exportTarget = null;
    this.nebBaker.dispose();
    this._copyQuad.material.dispose();
    for (const list of this._stripGeos.values()) for (const g of list) g.dispose();
    this._stripGeos.clear();
    this._stripMeshes.clear();
    this._steps.length = Math.min(this._steps.length, this._i);
  }

  /** Reszta wypieku od razu (strefa włączona przed końcem pracy w tle). Obietnica — po pracy GPU. */
  async finishNow() {
    while (this._busy) await new Promise((res) => setTimeout(res, 0));
    this.useCoarse();
    const t0 = this.clock();
    while (!this.done && !this._failed) {
      if (this._busy) { await new Promise((res) => setTimeout(res, 0)); continue; }
      const s = this._steps[this._i];
      // kompilacja i tak asynchroniczna — tu czekamy na nią od razu, bez kroku na klatkę; po rysunku czekanie na GPU
      // tylko po pasach marszu objętości i passach `sync` stylu (jak SkyBaker.bake), reszta idzie jednym ciągiem
      this.step(true, !!(s && !s.wait));
      if (s && s.obj && this._busy) await this._gpuIdle();
    }
    await this._gpuIdle();
    this.stats.narazMs = Math.round(this.clock() - t0);
    return this.stats;
  }

  /** Tekstura jednostki `i` (0 — tło, 1… — warianty mgławic) po wypieku. */
  unitTexture(i) { return i === 0 ? this.bgTexture : this.nebTargets[i - 1].texture; }

  /**
   * Piksele jednostki `i` do pliku (narzędzie `scripts/webgpu/strefa-wypiek.mjs`): wartość tekstury wypieku → sRGB 8 bit
   * z ditheringiem trójkątnym ±1 LSB (jak eksport SkyBakera), RGBA8, wiersz 0 = góra. Wołać po wypieku.
   */
  async exportPixels(i, ditherSeed = 1) {
    const r = this.renderer;
    const tex = this.unitTexture(i);
    const w = tex.image.width;
    const h = tex.image.height;
    if (!this._exp) {
      const salt = uniform(1, 'int');
      const ip = ivec2(screenCoordinate.xy);
      // odczyt teksela bez filtrowania; tekstura jednostki podmieniana wartością węzła
      const src = textureLoad(tex, ip);
      const ix = uint(ip.x);
      const iy = uint(ip.y);
      const su = uint(salt);
      const n = skyHash(ix, iy, su).add(skyHash(iy, ix, su.add(uint(7919)))).sub(1.0).div(255.0);
      const m = new THREE.NodeMaterial();
      m.name = 'Strefa:eksport';
      m.fragmentNode = vec4(srgbEncode(src.rgb).add(vec3(n)), float(1.0));
      m.depthTest = false;
      m.depthWrite = false;
      this._exp = { src, salt, quad: new THREE.QuadMesh(m), targets: new Map() };
    }
    const E = this._exp;
    E.src.value = tex;
    E.salt.value = ditherSeed | 0;
    const key = `${w}x${h}`;
    let rt = E.targets.get(key);
    if (!rt) {
      rt = new THREE.RenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false });
      E.targets.set(key, rt);
    }
    const prev = r.getRenderTarget();
    r.setRenderTarget(rt);
    await compileAsyncNaCelu(r, E.quad, E.quad.camera);
    E.quad.render(r);
    r.setRenderTarget(prev);
    const raw = await r.readRenderTargetPixelsAsync(rt, 0, 0, w, h);
    const stride = Math.ceil(w * 4 / 256) * 256;
    const out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) out.set(raw.subarray(y * stride, y * stride + w * 4), y * w * 4);
    for (let k = 3; k < out.length; k += 4) out[k] = 255;
    return { width: w, height: h, pixels: out };
  }

  dispose() {
    if (this._exp) {
      this._exp.quad.material.dispose();
      for (const t of this._exp.targets.values()) t.dispose();
    }
    if (!this._released) {
      this.nebBaker.dispose();
      this._copyQuad.material.dispose();
      for (const list of this._stripGeos.values()) for (const g of list) g.dispose();
    }
    this.bgBaker.textureTarget?.dispose();
    this.bgBaker.dispose();
    for (const t of this.nebTargets) t.dispose();
  }
}
