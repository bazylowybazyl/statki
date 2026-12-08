// src/3d/sector/zoneView.js — STYK gra ↔ obraz strefy międzygwiezdnej (SPEC wdrożenia mapy gwiezdnej,
// docs/PLAN-mapa-gwiezdna.md § „Etapy i granice plików”; reguła `strefa-w-grze`). Pisze 1B, woła 1A z index.html.
//
// API strony (`ZoneView`):
//   init(sector, fleets)  — raz: rzeczy stałe (układy, mgławice, szlaki, skład flot), rozgrzewka i wypieki w tle;
//   setActive(on)         — scena strefy zamiast passów układu (oba tryby renderu);
//   createViewState()     — widok klatki: obiekt STAŁY z tablicami typowanymi (src/render/zoneFrame.js), gra
//                           wypełnia go co klatkę bez alokacji;
//   frame(view)           — klatka strefy: tryb off rysuje Core3D.renderZone (kopię na kanwę 2D — blit), tryb worker
//                           zapisuje widok do ZONE_PAGE, a obraz rysuje worker z bloku `zone` (lekka strona —
//                           SnapshotPacker.packZonePage);
//   setTransition(rec)    — stan przejścia co klatkę w KAŻDYM trybie (blok migawki, RenderWorld.zoneTransition);
//   blit(ctx, w, h)       — tryb off: obraz Core3D na kanwę 2D w tym samym zadaniu JS co frame (jak drawHexShips3D).
// Strona w trybie worker (Core3D bez urządzenia) trzyma tylko stan — nic nie buduje na GPU.
//
// Worker renderu: `createZoneWorkerView(Core3D)` — lustro bloku, sektor i floty z ziarna (generateSector /
// createFleets — te same funkcje co gra), ten sam obraz (ZoneImage) i ta sama ścieżka klatki (Core3D.renderZone).
import { Core3D } from '../core3d.js';
import { RenderWorld } from '../../render/renderWorld.js';
import * as THREE from 'three/webgpu';
import { ZoneImage, zoneLookFromSearch } from './zoneImage.js';
import { zoneBackdropFromSearch } from './zoneBackdrop.js';
import { zoneFormationFromSearch } from '../../render/zoneFleetMotion.js';
import { ZoneBakes } from './zoneBakes.js';
import { zoneBakeStamp, zoneBakeStampMatches, zoneCloudNoiseStampMatches, ZONE_BAKE_DIR } from './zoneBakeStamp.js';
import { configureCloudNoiseTexture } from './zoneClouds.js';
import { buildCloudNoise, CLOUD_NOISE } from './zoneCloudNoise.js';
import { createCanvas2D, loadImageBitmap } from '../canvas2d.js';
import { genPlanetsState } from '../planetGenGame.js';
import { generateSector, createFleets, SECTOR_VERSION } from '../../game/sector/index.js';
import { ZONE_PAGE, createZoneViewState, copyZoneTransition } from '../../render/zoneFrame.js';
import { createZoneMirror, applyZoneBlock } from '../../render/blocks/zoneBlock.js';
import { createZoneFxGame } from '../zoneFx/zoneFxGame.js';

/**
 * Obraz strefy na jednym Core3D (strona w trybie off albo worker): budowa obrazu po gotowym urządzeniu, wpis rozgrzewki
 * sceny strefy (faza 'loading' — NodeBuilder tła strefy ~55–100 ms CPU, w grze byłby przestojem; włączenie strefy przed
 * końcem kolejki → compileNow) i ŹRÓDŁO obrazów tła (tło galaktyki + 6 wariantów mgławic):
 *   'files' (domyślne, decyzja SPEC 2026-11-24) — gotowe pliki `public/assets/strefa/` (stempel zgodny z kodem —
 *     zoneBakeStamp.js), dekodowanie ImageBitmap poza wątkiem, wgranie kolejką Core3D w wolnej chwili; brak pliku albo
 *     stempel niezgodny → ostrzeżenie i 'later';
 *   'later' — wypiek NARAZ przy pierwszym włączeniu strefy (pod pełnym zakryciem przejścia — `hold` czeka na
 *     `ZoneView.whenReady()`);
 *   'loading' — wypiek NARAZ na ekranie ładowania (`Core3D.warmup.track`; A/B narzędzi — +3,6 s startu na stronie układu
 *     proceduralnego, pomiar 2026-11-24);
 *   'background' — wypiek w tle krok na klatkę (narzędzia; marsz objętości dokłada ~3–5 ms GPU do klatki).
 */
export function createZoneRenderer(core) {
  const R = {
    image: null,
    bakes: null,
    mode: 'files',
    texturesReady: false,
    noiseReady: false,
    active: false,
    warmEntry: null,
    warmedNow: false,
    warmDone: false,
    frames: 0,
    lastMs: 0,
    error: null,
    ensure(sector, fleets, opts = {}) {
      if (R.image || !core.gpuReady || !core.renderer) return R.image;
      // warianty do wyboru użytkownika: `?chmury=a | b | c` (gaz), `pianka` (dawny relief), `stare` (obraz sprzed chmur)
      const look = zoneLookFromSearch(RenderWorld.pageSearch);
      // tło strefy: `?tlo=a | b | c | stare` (warianty do wyboru użytkownika — `zoneBackdrop.js`)
      const img = new ZoneImage(core.renderer, sector, fleets, { look, backdrop: zoneBackdropFromSearch(RenderWorld.pageSearch), szyk: zoneFormationFromSearch(RenderWorld.pageSearch) });
      R.image = img;
      R.sector = sector;
      // Efekty przejść (etap 3, src/3d/zoneFx/zoneFxGame.js): nakładka nad sceną układu i nad sceną strefy na tym
      // samym Core3D; siatki strefy dochodzą do listy rozgrzewki obrazu (wpis niżej bierze `img.meshes` w chwili pracy).
      try {
        R.fx = createZoneFxGame(core);
        R.fx.attachZone(img);
      } catch (e) {
        R.fx = null;
        console.error('[strefa] efekty przejść:', e);
      }
      if (core.warmup) {
        R.warmEntry = core.warmup.add({
          name: 'strefa: obraz', objects: () => img.meshes, camera: img.camera, scene: img.scene, ortho: true,
          phase: 'loading'
        });
        Promise.resolve(R.warmEntry && R.warmEntry.promise).then(() => { R.warmDone = true; }, () => { R.warmDone = true; });
      } else R.warmDone = true;
      core.addFxStep({ name: 'strefa: wypieki', update: () => { if (R._bakeReady()) R.bakes.step(); } });
      // atlas sylwetek: po złożeniu (w tle) wgranie w wolnej chwili, potem kanwa źródłowa zwolniona
      img.fleets.loading.then(async () => {
        if (!img.fleets.loaded || typeof core.queueTextureUpload !== 'function') return;
        const tex = img.fleets.atlasTex;
        core.queueTextureUpload(tex);
        for (let k = 0; k < 2000 && core._textureUploadQueue && core._textureUploadQueue.includes(tex); k++) await new Promise((r) => setTimeout(r, 10));
        img.fleets.releaseAtlasSource();
      });
      const mode = opts.bake || 'files';
      if (mode === 'files') {
        const job = R._loadFiles(sector).catch((e) => {
          R.error = e;
          console.warn(`[strefa] obrazy tła strefy z plików niedostępne (${e && e.message || e}) — wypiek przy pierwszym włączeniu strefy`);
          R._startBakes('later');
        });
        if (core.warmup) core.warmup.track(job);
      } else R._startBakes(mode);
      // kafle szumu chmur: pliki ze stemplem, zapas — ten sam wzór liczony w grze (~0,5 s CPU, raz)
      if (img.look !== 'stare') {
        const noiseJob = R._loadCloudNoise(sector).catch((e) => {
          console.warn(`[strefa] kafle szumu chmur z plików niedostępne (${e && e.message || e}) — liczę w grze`);
          const N = buildCloudNoise();
          R._setCloudNoise([N.a, N.b, N.c], N.size);
        }).then(() => { R.noiseReady = true; });
        if (core.warmup) core.warmup.track(noiseJob);
      } else R.noiseReady = true;
      if (R.active) R._warmNow();
      return img;
    },

    /**
     * Pliki: stempel zgodny z kodem → 7 obrazów (ImageBitmap, dekodowanie poza wątkiem) → PIKSELE (kanwa 2D, odczyt
     * RGBA8) → DataTexture sRGB → wgranie OD RAZU (`writeTexture`; zwykle na ekranie ładowania — `ready` przed pierwszą
     * klatką gry; zgłoszenie 1A 2026-11-25: kolejka „w wolnej chwili” spóźniała gotowość za limit flush). Przy wgraniu przez
     * `copyExternalImageToTexture` z ImageBitmap proces GPU trzymał dodatkowo ~127 MB aż do najbliższego GC strony
     * (sonda rozbiórki 2026-11-25) — droga przez surowe piksele tego nie ma; tablice i kanwy oddane po wgraniu.
     */
    async _loadFiles(sector) {
      const code = zoneBakeStamp(sector.seed, Number(sector.version) || SECTOR_VERSION);
      const res = await fetch(`${ZONE_BAKE_DIR}stempel.json`);
      if (!res.ok) throw new Error(`stempel: HTTP ${res.status}`);
      const stamp = await res.json();
      if (!zoneBakeStampMatches(stamp, code)) throw new Error('stempel plików niezgodny z kodem (ziarno, wersja sektora albo nastawy wypieku)');
      const texs = await Promise.all(code.pliki.map(async (u, i) => {
        const bmp = await loadImageBitmap(`${ZONE_BAKE_DIR}${u.file}`);
        if (bmp.width !== u.width || bmp.height !== u.height) throw new Error(`${u.file}: rozmiar ${bmp.width}×${bmp.height}`);
        const cv = createCanvas2D(u.width, u.height);
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(bmp, 0, 0);
        const px = cx.getImageData(0, 0, u.width, u.height).data;
        if (typeof bmp.close === 'function') bmp.close();
        cv.width = 1;
        cv.height = 1;
        const t = new THREE.DataTexture(new Uint8Array(px.buffer, px.byteOffset, px.byteLength), u.width, u.height, THREE.RGBAFormat, THREE.UnsignedByteType);
        t.name = `strefa:${u.name}`;
        t.colorSpace = THREE.SRGBColorSpace;
        t.flipY = false;
        t.minFilter = THREE.LinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = false;
        if (i === 0) { t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.MirroredRepeatWrapping; }
        t.needsUpdate = true;
        return t;
      }));
      R.image.setTextures(texs[0], texs.slice(1));
      R.files = texs;
      R.mode = 'files';
      for (const t of texs) {
        try { core.renderer.initTexture(t); } catch (e) { console.warn('[strefa] wgranie tekstury tła — przy rysunku:', e); }
      }
      // piksele po wgraniu do odśmiecenia: w teksturze sam rozmiar (obraz się nie zmienia — three go nie czyta)
      for (const t of texs) t.image = { width: t.image.width, height: t.image.height, data: null };
      // AGENT: po wgraniu proces GPU trzyma jeszcze ~100 MB buforów pośrednich Dawn — oddaje je sam po ~20–40 s
      // (sonda rozbiórki na tau-ceti 2026-11-25: spadek ~104 MB przychodzi z czasem, niezależnie od tego, co strona
      // robi; wymuszanie zniszczeniem tekstury albo bufora nie działa pewnie, więc go tu nie ma). Stały koszt obrazu
      // strefy ~60 MB. Pomiar: `docs/PLAN-mapa-gwiezdna.md`, „POMIAR W GRZE”.
      R.texturesReady = true;
    },

    /** Kafle szumu chmur z plików (stempel `szum` zgodny z kodem) → piksele → tekstury z mipmapami, wgrane od razu. */
    async _loadCloudNoise(sector) {
      const code = zoneBakeStamp(sector.seed, Number(sector.version) || SECTOR_VERSION);
      const res = await fetch(`${ZONE_BAKE_DIR}stempel.json`);
      if (!res.ok) throw new Error(`stempel: HTTP ${res.status}`);
      if (!zoneCloudNoiseStampMatches(await res.json(), code)) throw new Error('stempel szumu niezgodny z kodem');
      const px = await Promise.all(CLOUD_NOISE.files.map(async (f) => {
        const bmp = await loadImageBitmap(`${ZONE_BAKE_DIR}${f}`);
        if (bmp.width !== CLOUD_NOISE.size || bmp.height !== CLOUD_NOISE.size) throw new Error(`${f}: rozmiar ${bmp.width}×${bmp.height}`);
        const cv = createCanvas2D(bmp.width, bmp.height);
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(bmp, 0, 0);
        const d = cx.getImageData(0, 0, bmp.width, bmp.height).data;
        if (typeof bmp.close === 'function') bmp.close();
        cv.width = 1;
        cv.height = 1;
        return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
      }));
      R._setCloudNoise(px, CLOUD_NOISE.size);
    },
    _setCloudNoise(px, size) {
      const texs = px.map((data, i) => {
        const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
        t.name = `strefa:chmury-szum-${i}`;
        return configureCloudNoiseTexture(t);
      });
      R.image.setCloudNoise(texs[0], texs[1], texs[2]);
      R.noise = texs;
      for (const t of texs) {
        try { core.renderer.initTexture(t); } catch (e) { console.warn('[strefa] wgranie kafla szumu — przy rysunku:', e); }
      }
    },

    /** Wypiekacz (zapasy i A/B): 'later' — przy włączeniu strefy, 'loading' — teraz pod kurtyną, 'background' — w tle. */
    _startBakes(mode) {
      const img = R.image;
      R.mode = mode;
      R.bakes = new ZoneBakes(core.renderer, R.sector, { coarse: mode !== 'background' });
      R.bakes.onDone = () => {
        img.setTextures(R.bakes.bgTexture, R.bakes.nebTargets.map((t) => t.texture));
        R.texturesReady = true;
      };
      if (mode === 'background' && core.warmup) {
        const proms = [];
        for (const s of R.bakes.compileList()) {
          proms.push(core.warmup.add({ name: `strefa: wypiek ${s.obj.material?.name || '?'}`, objects: s.obj, camera: s.cam, target: s.target, scene: null, split: false, phase: 'loading' }).promise);
        }
        Promise.all(proms).then(() => R.bakes.open(), () => R.bakes.open());
      } else if (mode === 'loading' && core.warmup) {
        core.warmup.track(R.bakes.finishNow().catch((e) => console.error('[strefa: wypieki]', e)));
      } else if (mode === 'later' && R.active) {
        R._bakeNow();
      }
    },
    _bakeNow() {
      if (!R.bakes || R.bakes.done || R._baking) return;
      R._baking = true;
      const job = R.bakes.finishNow().catch((e) => console.error('[strefa: wypieki]', e));
      if (core.warmup) core.warmup.track(job);
    },
    // Wypiek w tle (tylko 'background') rusza po rozgrzewce (bramka ZoneBakes.open), po całej kolejce rozgrzewki i po
    // wypieku planet generatora (układ proceduralny) — karta nie dostaje wypieku strefy obok pracy startu gry.
    _bakeReady() {
      const b = R.bakes;
      if (!b || b.done || !b.isOpen) return false;
      if (core.warmup && core.warmup.busy) return false;
      const gs = genPlanetsState();
      return !(gs && gs.stan === 'wypiek');
    },
    _warmNow() {
      const img = R.image;
      if (!img || R.warmedNow || !core.warmup) return;
      R.warmedNow = true;
      // włączenie strefy przed końcem kolejki rozgrzewki: budowy teraz, pipeline'y w tle (rysunek z pipeline'em
      // w budowie pomija osłona Core3D) — bez pipeline'ów synchronicznych
      Promise.resolve(core.warmup.compileNow(img.meshes, { camera: img.camera, scene: img.scene, ortho: true })).then(() => { R.warmDone = true; }, () => { R.warmDone = true; });
      if (R.fx) R.fx.warmNow(img);
    },
    setActive(on) {
      R.active = !!on;
      if (!R.active) return;
      R._warmNow();
      // wypiek niedokończony (zapas 'later', w tle — F5 w strefie): reszta NARAZ, pod zakryciem przejścia
      if (R.bakes && !R.bakes.done) R._bakeNow();
    },
    /** Klatka strefy: widok → obraz → Core3D.renderZone (tryb off — z `ZoneView.blit`, worker — z `renderZonePage`). */
    frame(view) {
      const img = R.image;
      if (!img || !core.gpuReady) return false;
      const t0 = performance.now();
      if (R._bakeReady()) R.bakes.step();
      const w = core._viewCssW();
      const h = core._viewCssH();
      img.update(view, w, h, core.pxScale || 1);
      // efekty przejść nad sceną strefy: uniformy nakładki z rekordu przejścia i widoku tej klatki; refrakcja — zaczep
      // Core3D.zoneDistortActive (siatka sceny strefy na warstwie DIST)
      core.zoneDistortActive = R.fx ? R.fx.zoneFrame(view, w, h, core.composerTarget ? core.composerTarget.width / Math.max(1, w) : 1) : false;
      core.renderZone(img.scene, img.camera);
      R.frames++;
      R.lastMs = performance.now() - t0;
      return true;
    },
    /** Gotowy: obraz zbudowany, obrazy tła na miejscu (pliki wgrane albo wypiek skończony), rozgrzewka sceny zakończona. */
    ready() {
      return !!(R.image && R.texturesReady && R.noiseReady && R.warmDone);
    },
    stats() {
      const img = R.image;
      return img ? {
        frames: R.frames, lastMs: +R.lastMs.toFixed(2), mode: R.mode, look: img.look, backdrop: img.backdrop, texturesReady: R.texturesReady, noiseReady: R.noiseReady, warmDone: R.warmDone,
        error: R.error ? String(R.error.message || R.error) : null,
        bakes: R.bakes ? { ...R.bakes.stats, passMs: undefined, done: R.bakes.done } : null,
        meshes: img.meshes.length, shipsLoaded: img.fleets.loaded
      } : null;
    }
  };
  return R;
}

/** Styk strony (woła 1A z index.html). */
export const ZoneView = {
  sector: null,
  fleets: null,
  /** Strona bez urządzenia (tryb worker) — sam stan dla bloku migawki. */
  proxy: false,
  zr: null,

  /**
   * Raz, przed `Core3D.warmup.flush()` ekranu ładowania (rozgrzewka sceny strefy i wczytanie obrazów tła idą pod kurtyną).
   * `opts.bake`: 'files' (domyślnie — gotowe pliki, zapas 'later'), 'later', 'loading', 'background' (createZoneRenderer).
   */
  init(sector, fleets, opts = {}) {
    if (!sector || !fleets) throw new Error('ZoneView.init: brak sektora albo flot');
    // raz na stronę — drugie wołanie (np. sterownik dev przy już wpiętej strefie) nic nie zmienia
    if (this.sector) return;
    const bake = opts.bake || 'files';
    // A/B narzędzi: `?strefaObraz=0` — bez obrazu strefy (bez rozgrzewki i wypieku; ziarno nie idzie do bloku — worker też
    // nic nie buduje); gra pokazuje wtedy nakładkę 2D jak bez modułu
    if (/[?&]strefaObraz=0\b/.test(String(RenderWorld.pageSearch || ''))) { this.disabled = true; return; }
    this.sector = sector;
    this.fleets = fleets;
    ZONE_PAGE.seed = sector.seed >>> 0;
    ZONE_PAGE.version = Number(sector.version) || SECTOR_VERSION;
    ZONE_PAGE.systems = sector.systems.length;
    ZONE_PAGE.fleets = fleets.fleets.length;
    if (Core3D.noDevice) { this.proxy = true; return; }
    this.zr = createZoneRenderer(Core3D);
    this.zr.setActive(ZONE_PAGE.active);
    if (Core3D.gpuReady) this.zr.ensure(sector, fleets, { bake });
    else Promise.resolve(Core3D.ready).then((ok) => { if (ok) this.zr.ensure(sector, fleets, { bake }); });
  },

  setActive(on) {
    ZONE_PAGE.active = !!on;
    if (this.zr) this.zr.setActive(on);
  },

  get active() { return ZONE_PAGE.active; },

  createViewState() {
    const nf = this.fleets ? this.fleets.fleets.length : 0;
    const ns = this.sector ? this.sector.systems.length : 0;
    return createZoneViewState(nf, ns, ZONE_PAGE.transition);
  },

  /**
   * Klatka strefy (gra woła w trybie strefy zamiast render() świata; w podglądzie mapy z układu — obok niego): zapis
   * widoku. Rysunek: tryb off — w `blit` (render Core3D i kopia na kanwę 2D w JEDNYM kroku, więc kolejność
   * frame → render() świata → blit nie gubi obrazu strefy), worker — z bloku `zone`.
   */
  frame(view) {
    ZONE_PAGE.view = view;
    if (view && view.transition && view.transition !== ZONE_PAGE.transition) copyZoneTransition(ZONE_PAGE.transition, view.transition);
    this._pendingView = view || null;
  },

  /** Stan przejścia gry (zoneTransitions.js) — co klatkę, w każdym trybie. */
  setTransition(rec) { copyZoneTransition(ZONE_PAGE.transition, rec); },
  get transition() { return ZONE_PAGE.transition; },

  /** Tryb off: obraz Core3D na kanwę 2D (w tym samym zadaniu JS co frame — po `await` kanwa WebGPU bywa pusta). */
  blit(ctx, w, h) {
    const src = Core3D.canvas;
    if (!ctx || !src || this.proxy || !this.zr) return false;
    const view = this._pendingView || ZONE_PAGE.view;
    if (!view || !this.zr.frame(view)) return false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    return true;
  },

  /**
   * Obraz strefy RYSUJE (klej liczy z tego `gpu`; false → obraz zastępczy nakładką 2D, jak bez modułu): false przy
   * `?strefaObraz=0`, przed `init`, bez obrazu na stronie w trybie off (urządzenie GPU niegotowe) i przy błędzie obrazu w
   * workerze (moduł się nie wczytał, sektor workera inny niż strony — RET_FLAG.ZONE_ERROR).
   */
  get usable() {
    if (this.disabled || !this.sector) return false;
    if (this.proxy) return !(typeof ZONE_PAGE.errorProbe === 'function' && ZONE_PAGE.errorProbe());
    return !!(this.zr && this.zr.image);
  },

  /** Obraz strefy gotowy (wypieki i rozgrzewka) — faza `hold` przejścia czeka na to, gdy strefa włącza się wcześnie. */
  get ready() {
    if (this.disabled) return true;
    if (this.proxy) return typeof ZONE_PAGE.readyProbe === 'function' ? !!ZONE_PAGE.readyProbe() : false;
    return !!(this.zr && this.zr.ready());
  },
  /** Obietnica gotowości (`timeoutMs` — limit awaryjny; false = minął). */
  whenReady(timeoutMs = 30000) {
    return new Promise((resolve) => {
      let waited = 0;
      const check = () => {
        if (this.ready) return resolve(true);
        if (waited >= timeoutMs) return resolve(false);
        waited += 50;
        setTimeout(check, 50);
      };
      check();
    });
  },

  /** Wypiekacz obrazów tła (zapasy i narzędzia) albo null — obrazy z plików. */
  get bakes() { return this.zr?.bakes || null; },
  stats() { return this.zr ? this.zr.stats() : { proxy: this.proxy, lightPages: ZONE_PAGE.lightPages }; },
  /** Obraz (narzędzia, A/B warstw: `ZoneView.image.mul`). */
  get image() { return this.zr?.image || null; }
};

/**
 * Worker renderu: lustro bloku `zone`, sektor z ziarna, obraz na Core3D workera. `page(blk)` → lustro tej strony
 * (null bez bloku); `render()` — klatka strefy z lustra.
 */
export function createZoneWorkerView(core) {
  const W = {
    mirror: createZoneMirror(),
    sector: null,
    fleets: null,
    zr: createZoneRenderer(core),
    error: null,
    /** `hint.bake` — źródło obrazów tła (domyślnie pliki; createZoneRenderer). */
    page(blk, hint = null) {
      if (!blk || !blk.f64) return null;
      const m = applyZoneBlock(blk, W.mirror);
      if (!W.sector && m.seed > 0 && !W.error) {
        try {
          const sector = generateSector({ seed: m.seed >>> 0 });
          const fleets = createFleets(sector);
          if (sector.systems.length !== m.systems || fleets.fleets.length !== m.fleets || (Number(sector.version) || SECTOR_VERSION) !== m.version) {
            throw new Error(`sektor workera inny niż strony (układy ${sector.systems.length}/${m.systems}, floty ${fleets.fleets.length}/${m.fleets}, wersja ${sector.version}/${m.version})`);
          }
          W.sector = sector;
          W.fleets = fleets;
        } catch (e) {
          W.error = e;
          console.error('[strefa: worker]', e);
        }
      }
      if (W.zr.active !== m.active) W.zr.setActive(m.active);
      if (W.sector && !W.zr.image) W.zr.ensure(W.sector, W.fleets, { bake: (hint && hint.bake) || 'files' });
      return m;
    },
    render() { return W.zr.frame(W.mirror.view); },
    ready() { return W.zr.ready(); },
    stats() { return { ...(W.zr.stats() || {}), active: W.mirror.active, seed: W.mirror.seed, error: W.error ? String(W.error.message || W.error) : null }; }
  };
  return W;
}
