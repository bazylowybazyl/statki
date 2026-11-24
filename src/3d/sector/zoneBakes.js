// src/3d/sector/zoneBakes.js — WYPIEKI STREFY: tło galaktyki 2560 × 1600 i sześć wariantów mgławic 1280 × 800
// (style `src/3d/skybake/`, nastawy jak w demie `dema/mapa-gwiezdna-obraz.js`).
//
// Wypiek idzie W TLE, KROK NA KLATKĘ (pass wypiekacza albo jeden pas marszu promienia, kopia wariantu): każdy krok
// czeka, aż GPU skończy poprzedni (`onSubmittedWorkDone`) — karta nie dostaje dwóch ciężkich zadań naraz i klatka gry
// niesie najwyżej jeden kawałek wypieku. Materiał każdego passu kompiluje się ASYNCHRONICZNIE przed pierwszym
// rysunkiem (`compileAsyncNaCelu` na celu passu) — zero pipeline'ów synchronicznych w klatce gry. Cele istnieją od
// startu (WebGPU zeruje teksturę), więc materiały strefy budują się raz, a mgławice dochodzą po kolei bez przebudowy.
// `finishNow()` — reszta od razu (strefa włączona przed końcem wypieku, np. F5 w strefie — pod zakryciem przejścia
// albo kurtyną ładowania).
import * as THREE from 'three/webgpu';
import { screenUV, texture, vec4 } from 'three/tsl';
import { SkyBaker } from '../skybake/skyBaker.js';
import { createGalaktykaStyle } from '../skybake/styleGalaktyka.js';
import { createMglawicaStyle } from '../skybake/styleMglawica.js';
import { compileAsyncNaCelu } from '../rozgrzewka.js';
import { hashU32 } from '../../game/sector/index.js';

/** Warianty wypieku mgławic: nastawa stylu „mgławica”. */
export const NEBULA_VARIANTS = Object.freeze([
  { name: 'gra', preset: 'gra' },
  { name: 'kolorowa', preset: 'kolorowa' },
  { name: 'rozeta', preset: 'rozeta' },
  { name: 'filary', preset: 'filary' },
  { name: 'fiolet', preset: 'fiolet' },
  { name: 'pylowa', preset: 'pylowa' }
]);
export const NEBULA_BAKE_SIZE = Object.freeze({ width: 1280, height: 800 });
export const BG_BAKE_SIZE = Object.freeze({ width: 2560, height: 1600 });
/** Kompozycja duszka: masa główna w środku, wydłużona wzdłuż x (elipsa danych), bez mgiełki tła (brzegi czarne). */
const SPRITE_COMPOSITION = Object.freeze({ srodekX: 0, srodekY: 0, kat: 0, wydluzenie: 1.45, rozmiar: 0.3, masyRozmiar: 0.55, mgielka: 0, gwiazdy: 0 });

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
 * nazwa passu stylu → budżet [px] (ciężkie passy marszu promienia — mniej). Strojenie: czas GPU kroku ≤ ~2 ms przy
 * klatce gry 1080p (SPEC; pomiar `scripts/webgpu/strefa-obraz-gra.mjs`, `stats.passMs`).
 */
export const BAKE_STEP_PX = Object.freeze({ default: 1 << 17, pola: 1 << 16, zasieg: 1 << 15, swiatlo1: 1 << 14, swiatlo2: 1 << 14, objetosc: 1 << 12 });
const MAX_STRIPS = 512;

function stripGeometry(i, n) {
  const y0 = -1 + 2 * i / n;
  const y1 = -1 + 2 * (i + 1) / n;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, y0, 0, 1, y0, 0, 1, y1, 0, -1, y1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export class ZoneBakes {
  constructor(renderer, sector) {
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
    this._steps = this._planSteps();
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

  /** Kroki rysunku jednego passu (nazwa, materiał, cel) — pasy z budżetu BAKE_STEP_PX. */
  _passSteps(steps, name, material, target) {
    const px = target.width * target.height;
    const budget = BAKE_STEP_PX[name] || BAKE_STEP_PX.default;
    const n = Math.max(1, Math.min(MAX_STRIPS, Math.ceil(px / budget)));
    const cam = this._stripCamera;
    for (const mesh of this._strips(material, n)) steps.push({ name, obj: mesh, cam, target, run: (r) => { r.render(mesh, cam); } });
  }

  /** Kroki wypieku (nastawy stylu, pasy passów, kopie wariantów, znaczniki postępu). */
  _planSteps() {
    const steps = [];
    const seed = this.sector.seed;
    const passSteps = (baker) => {
      for (const p of baker.passes) {
        if (p.borrowed) continue;
        this._passSteps(steps, p.name, p.material, p.target);
      }
      this._passSteps(steps, 'tekstura', baker._texQuad.material, baker.textureTarget);
    };
    // tło galaktyki: nastawa `gra`, bez gwiazd (gwiazdy rysuje obraz w rozdzielczości ekranu)
    const bg = this.bgStyle;
    const bgSeed = (hashU32(seed, 'tło') % 9999) + 1;
    steps.push({ apply: () => bg.apply({ ...bg.defaults, ...(bg.presets.gra || {}), gwiazdy: 0 }, bgSeed, this.bgBaker) });
    passSteps(this.bgBaker);
    steps.push({ mark: () => { this.stats.bg = true; } });
    const st = this.nebStyle;
    for (let i = 0; i < NEBULA_VARIANTS.length; i++) {
      const v = NEBULA_VARIANTS[i];
      const vSeed = (hashU32(seed, 'mgławica-wypiek', i) % 9999) + 1;
      steps.push({ apply: () => st.apply({ ...st.defaults, ...(st.presets[v.preset] || {}), ...SPRITE_COMPOSITION }, vSeed, this.nebBaker) });
      passSteps(this.nebBaker);
      this._passSteps(steps, 'kopia', this._copyQuad.material, this.nebTargets[i]);
      steps.push({ mark: () => { this.stats.nebulae++; } });
    }
    return steps;
  }

  _gpuIdle() {
    const q = this.renderer?.backend?.device?.queue;
    return q && q.onSubmittedWorkDone ? q.onSubmittedWorkDone() : Promise.resolve();
  }

  /**
   * Jeden krok (wołany raz na klatkę): kroki bez rysunku (nastawy, znaczniki) idą od razu, rysunek — najwyżej jeden,
   * po skończonej pracy GPU poprzedniego i po asynchronicznej kompilacji jego materiału. Zwraca true, gdy coś zrobił.
   */
  step(force = false) {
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
      const ms = nowMs() - t0;
      this.stats.cpuMs += ms;
      if (ms > this.stats.maxStepMs) this.stats.maxStepMs = ms;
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
    if (this.done && this.stats.doneMs < 0) this.stats.doneMs = Math.round(nowMs() - this.stats.t0);
  }

  /** Reszta wypieku od razu (strefa włączona przed końcem pracy w tle). Obietnica — po pracy GPU. */
  async finishNow() {
    while (!this.done && !this._failed) {
      if (this._busy) { await new Promise((res) => setTimeout(res, 0)); continue; }
      const s = this._steps[this._i];
      // kompilacja i tak asynchroniczna — tu czekamy na nią od razu, bez kroku na klatkę
      this.step(true);
      if (s && s.obj && this._busy) await this._gpuIdle();
    }
    await this._gpuIdle();
    return this.stats;
  }

  dispose() {
    this.bgBaker.dispose();
    this.nebBaker.dispose();
    for (const t of this.nebTargets) t.dispose();
    this._copyQuad.material.dispose();
    for (const list of this._stripGeos.values()) for (const g of list) g.dispose();
  }
}
