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
import { ZoneImage } from './zoneImage.js';
import { genPlanetsState } from '../planetGenGame.js';
import { generateSector, createFleets, SECTOR_VERSION } from '../../game/sector/index.js';
import { ZONE_PAGE, createZoneViewState, copyZoneTransition } from '../../render/zoneFrame.js';
import { createZoneMirror, applyZoneBlock } from '../../render/blocks/zoneBlock.js';

/**
 * Obraz strefy na jednym Core3D (strona w trybie off albo worker): budowa obrazu po gotowym urządzeniu, wpis
 * rozgrzewki (faza 'loading' — ekran ładowania: NodeBuilder tła strefy ~75–100 ms CPU, w grze byłby przestojem;
 * włączenie strefy przed końcem kolejki → compileNow), krok wypieku raz na klatkę (krok Core3D.fx w klatkach gry,
 * w klatkach strefy — wprost).
 */
export function createZoneRenderer(core) {
  const R = {
    image: null,
    active: false,
    warmEntry: null,
    warmedNow: false,
    frames: 0,
    lastMs: 0,
    /**
     * Obraz strefy na gotowym urządzeniu. `opts.loading` (domyślnie true): wypiek NARAZ na ekranie ładowania —
     * `Core3D.warmup.track` (flush ekranu ładowania czeka na niego); false — obraz powstaje w grze: wypiek w tle krok na
     * klatkę (zapas — marsz objętości mgławicy dokłada ~3–5 ms GPU do klatki; zoneBakes.js).
     */
    ensure(sector, fleets, opts = {}) {
      if (R.image || !core.gpuReady || !core.renderer) return R.image;
      const loading = opts.loading !== false;
      const img = new ZoneImage(core.renderer, sector, fleets, { bakeCoarse: loading });
      R.bakeMode = loading ? 'naraz' : 'w tle';
      R.image = img;
      if (core.warmup) {
        R.warmEntry = core.warmup.add({
          name: 'strefa: obraz', objects: () => img.meshes, camera: img.camera, scene: img.scene, ortho: true,
          phase: 'loading'
        });
        // materiały wypiekacza (10–40 ms NodeBuildera każdy) — też na ekranie ładowania, każdy na celu swojego passu;
        // wypiek w tle rusza dopiero po nich (bramka ZoneBakes.open)
        const proms = [];
        for (const s of img.bakes.compileList()) {
          proms.push(core.warmup.add({ name: `strefa: wypiek ${s.obj.material?.name || '?'}`, objects: s.obj, camera: s.cam, target: s.target, scene: null, split: false, phase: 'loading' }).promise);
        }
        const ready = Promise.all(proms).catch(() => false);
        if (loading) core.warmup.track(ready.then(() => img.bakes.finishNow()).catch((e) => console.error('[strefa: wypieki]', e)));
        else ready.then(() => img.bakes.open());
      } else img.bakes.open();
      core.addFxStep({ name: 'strefa: wypieki', update: () => { if (R._bakeReady()) img.bakes.step(); } });
      if (R.active) R._warmNow();
      return img;
    },
    // Wypiek w tle rusza po rozgrzewce strefy (bramka ZoneBakes.open), po całej kolejce rozgrzewki (także `after`) i po
    // wypieku planet generatora (układ proceduralny) — karta nie dostaje wypieku strefy obok pracy startu gry.
    _bakeReady() {
      const img = R.image;
      if (!img || img.bakes.done || !img.bakes.isOpen) return false;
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
      core.warmup.compileNow(img.meshes, { camera: img.camera, scene: img.scene, ortho: true });
      // wypiek niedokończony (strefa przed końcem pracy w tle — F5 w strefie): reszta od razu, pod zakryciem
      if (!img.bakes.done) core.warmup.track(img.bakes.finishNow());
    },
    setActive(on) {
      R.active = !!on;
      if (R.active) R._warmNow();
    },
    /** Klatka strefy: widok → obraz → Core3D.renderZone. */
    frame(view) {
      const img = R.image;
      if (!img || !core.gpuReady) return false;
      const t0 = performance.now();
      if (R._bakeReady()) img.bakes.step();
      const w = core._viewCssW();
      const h = core._viewCssH();
      img.update(view, w, h, core.pxScale || 1);
      core.renderZone(img.scene, img.camera);
      R.frames++;
      R.lastMs = performance.now() - t0;
      return true;
    },
    stats() {
      const img = R.image;
      return img ? { frames: R.frames, lastMs: +R.lastMs.toFixed(2), bakeMode: R.bakeMode, bakes: { ...img.bakes.stats, passMs: undefined, done: img.bakes.done }, meshes: img.meshes.length, shipsLoaded: img.fleets.loaded } : null;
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
   * Raz, przed `Core3D.warmup.flush()` ekranu ładowania (rozgrzewka i wypiek strefy idą pod kurtyną ładowania).
   * `opts.bake`: 'loading' (domyślnie) albo 'background' — init w trakcie gry (wypiek w tle, zapas).
   */
  init(sector, fleets, opts = {}) {
    if (!sector || !fleets) throw new Error('ZoneView.init: brak sektora albo flot');
    const loading = opts.bake !== 'background';
    this.sector = sector;
    this.fleets = fleets;
    ZONE_PAGE.seed = sector.seed >>> 0;
    ZONE_PAGE.version = Number(sector.version) || SECTOR_VERSION;
    ZONE_PAGE.systems = sector.systems.length;
    ZONE_PAGE.fleets = fleets.fleets.length;
    if (Core3D.noDevice) { this.proxy = true; return; }
    this.zr = createZoneRenderer(Core3D);
    this.zr.setActive(ZONE_PAGE.active);
    if (Core3D.gpuReady) this.zr.ensure(sector, fleets, { loading });
    else Promise.resolve(Core3D.ready).then((ok) => { if (ok) this.zr.ensure(sector, fleets, { loading }); });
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

  /** Klatka strefy (gra woła w trybie strefy zamiast render() świata). Zwraca true, gdy obraz narysowano na stronie. */
  frame(view) {
    ZONE_PAGE.view = view;
    if (view && view.transition && view.transition !== ZONE_PAGE.transition) copyZoneTransition(ZONE_PAGE.transition, view.transition);
    if (this.proxy || !this.zr) return false;
    return this.zr.frame(view);
  },

  /** Stan przejścia gry (zoneTransitions.js) — co klatkę, w każdym trybie. */
  setTransition(rec) { copyZoneTransition(ZONE_PAGE.transition, rec); },
  get transition() { return ZONE_PAGE.transition; },

  /** Tryb off: obraz Core3D na kanwę 2D (w tym samym zadaniu JS co frame — po `await` kanwa WebGPU bywa pusta). */
  blit(ctx, w, h) {
    const src = Core3D.canvas;
    if (!ctx || !src || this.proxy) return false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    return true;
  },

  /** Wypieki gotowe (tryb off; worker — `stats()` z narzędzi workera). */
  get baked() { return !!this.zr?.image?.baked; },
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
    /** `hint.loading` — strona pod kurtyną ładowania (klatka zero workera): wypiek naraz, inaczej w tle. */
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
      if (W.sector && !W.zr.image) W.zr.ensure(W.sector, W.fleets, { loading: !!(hint && hint.loading) });
      return m;
    },
    render() { return W.zr.frame(W.mirror.view); },
    stats() { return { ...(W.zr.stats() || {}), active: W.mirror.active, seed: W.mirror.seed, error: W.error ? String(W.error.message || W.error) : null }; }
  };
  return W;
}
