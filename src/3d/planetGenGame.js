// src/3d/planetGenGame.js
//
// PLANETY Z GENERATORA W GRZE (układy proceduralne, 2026-11-24; reguła `uklady-gwiezdne`, kroki wpięcia:
// `docs/OPIS-generator-planet.md` § 6). Plik pośredni GRY: woła tylko publiczne API generatora (`src/3d/planetGen/`
// — tylko odczyt, wygląd dopracowuje osobna sesja; lepszy wygląd z generatora wchodzi do gry sam):
//   PlanetGenBaker (compile, bakeSystem, releaseScratch) → describePlanet → planetSurfaceUniforms / planetCloudUniforms /
//   planetHaloUniforms → createGenSolidSurfaceMaterial / createGenCloudMaterial / createGenGasSurfaceMaterial,
//   GenGasAtmosphere, createGenRingMesh.
//
// Przebieg: `DirectPlanet` planety z opisem (`data.gen` = { type, seed } — strona gry dopisuje go planetom układu
// spoza `handmade`) zgłasza się tu przy budowie (`requestGenPlanet`); przy gotowym urządzeniu GPU (Core3D.ready) JEDEN
// wypiek układu: kompilacja przejść rodzajów obecnych w układzie, `bakeSystem(opisy, { size: 1024 })` (decyzja
// użytkownika 2026-11-08: 1024 px wszystkie planety), zwolnienie pola roboczego, potem ciała (siatki na materiałach
// generatora) → rozgrzewka (`Core3D.warmup.now` — pipeline'y w tle, siatki widoczne dopiero po niej; tekstury per obiekt
// `renderer.initTexture`). Obietnica wypieku jest w `Core3D.warmup.track` — `flush()` ekranu ładowania na nią czeka.
// Działa tam, gdzie Core3D: w workerze renderu (tryb domyślny) albo na stronie (`?renderWorker=0`).
// Ziarno wyglądu = ziarno planety z sektora (`seed`) — ten sam układ zawsze tak samo.

import * as THREE from 'three/webgpu';
import { Core3D } from './core3d.js';
import { PlanetGenBaker } from './planetGen/planetGenBaker.js';
import { describePlanet } from './planetGen/planetGenSpec.js';
import { planetSurfaceUniforms, planetCloudUniforms, planetHaloUniforms } from './planetGen/planetGenBody.js';
import { createGenSolidSurfaceMaterial } from './planetGen/planetGenSurface.tsl.js';
import { createGenCloudMaterial } from './planetGen/planetGenClouds.tsl.js';
import { createGenGasSurfaceMaterial, GenGasAtmosphere } from './planetGen/planetGenGas.js';
import { createGenRingMesh } from './planetGen/planetGenRing.js';
import { isPlanetGenType } from './planetGen/planetGenTypes.js';
import { createPlanetAtmosphereMaterial } from './planet3d.assets.tsl.js';

/** Warstwa passa planet tła (Core3D: PLANET_RENDER_LAYER — `enablePlanet3D`). */
const PLANET_LAYER = 3;
/** Szerokość map planet przy wypieku układu (wysokość = połowa). */
export const GEN_GAME_MAP_SIZE = 1024;
/** Segmenty kul planet (jak planety gry: 128). */
const SEGMENTS = 128;
/**
 * Pochylenie olbrzyma z pierścieniami ku kamerze gry [°] — pierścienie są równikowe (płaszczyzna y = 0 kuli, cień na
 * tarczy w haku 'genGas'), a kamera gry patrzy na planetę wzdłuż −Z z biegunem N u góry: bez pochylenia byłyby widziane
 * krawędzią. Cała kula z pierścieniami obraca się wokół X (jak pierścień Saturna gry, −60°) o `RING_TILT_BASE`
 * + `tiltDeg` opisu × `RING_TILT_SPREAD` (różne planety — różne elipsy).
 */
const RING_TILT_BASE = -60;
const RING_TILT_SPREAD = 0.5;

/** Opis planety z danych gry (`data.gen`) dla generatora albo null (planeta ręczna — mapy z plików). */
export function genPlanetDesc(data) {
  const g = data && data.gen;
  if (!g || !isPlanetGenType(g.type)) return null;
  return { type: g.type, seed: Number(g.seed) >>> 0, r: Number(data.baseR) || Number(data.r) || undefined };
}

/**
 * Ciało planety z opisu i map wypieku: siatki na materiałach generatora z uniformami w kształcie `DirectPlanet.uniforms`.
 * Wynik: { spec, uniforms, cloudUniforms, mesh, clouds, atm, ring, tilt, gas (silnik atmosfery olbrzyma lub null),
 * bloom, visibleRadiusMul, gpuTextures(), meshes() }. `owner` — obiekt z `uniforms` / `isRingAnchored` / `group`
 * (silnik olbrzyma czyta promień z `group.scale.x` i tempo z `isRingAnchored`).
 */
export function buildGenPlanetBody(spec, baked, owner) {
  const maps = baked.maps;
  const U = planetSurfaceUniforms(spec, maps);
  const gasKind = spec.kind === 'gas';
  const tilt = new THREE.Group();
  tilt.name = 'GenPlanetTilt';
  let material;
  let gas = null;
  if (gasKind) {
    // mapa dnia BEZ podania (cel wypieku ma już RepeatWrapping; `needsUpdate` na celu renderu gubi próbnik —
    // reguła `generator-planet`, pułapki)
    gas = new GenGasAtmosphere(baked.gas, { uniforms: U, isRingAnchored: false, group: owner.group }, null);
    material = createGenGasSurfaceMaterial(U);
  } else {
    material = createGenSolidSurfaceMaterial(U);
  }
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, SEGMENTS, SEGMENTS), material);
  mesh.name = `GenPlanet:${spec.type}`;
  tilt.add(mesh);
  let clouds = null;
  let cloudUniforms = null;
  if (maps.clouds) {
    cloudUniforms = planetCloudUniforms(spec, maps, U);
    clouds = new THREE.Mesh(new THREE.SphereGeometry(1.005, SEGMENTS, SEGMENTS), createGenCloudMaterial(cloudUniforms));
    clouds.name = `GenClouds:${spec.type}`;
    tilt.add(clouds);
  }
  let ring = null;
  let visibleRadiusMul = 1;
  if (gasKind && spec.look.ring) {
    const rg = spec.look.ring;
    ring = createGenRingMesh(spec, U.sunPosition);
    ring.mesh.name = 'GenPlanetRing';
    tilt.add(ring.mesh);
    U.uGgRing.value.set(rg.inner, rg.outer, rg.opacity, 1);
    U.ringTexture.value = ring.texture;
    tilt.rotation.x = THREE.MathUtils.degToRad(RING_TILT_BASE + (Number(rg.tiltDeg) || 0) * RING_TILT_SPREAD);
    visibleRadiusMul = Math.max(visibleRadiusMul, Number(rg.outer) || 1);
  }
  let atm = null;
  if (spec.halo && (spec.halo.coef > 0.2 || spec.haze.strength > 0.05)) {
    const hu = planetHaloUniforms(spec, U);
    atm = new THREE.Mesh(new THREE.SphereGeometry(hu.size, 64, 64), createPlanetAtmosphereMaterial(hu.uniforms));
    atm.name = `GenPlanetHalo:${spec.type}`;
    visibleRadiusMul = Math.max(visibleRadiusMul, hu.size);
  }
  return {
    spec, uniforms: U, cloudUniforms, mesh, clouds, atm, ring, tilt, gas,
    bloom: Number(spec.surface?.bloom) || 0,
    visibleRadiusMul,
    /** Tekstury czytane węzłami PER OBIEKT spoza celów wypieku (profil pierścieni) — na GPU przed pierwszym rysunkiem. */
    gpuTextures() { return ring ? [ring.texture] : []; },
    meshes() { return [mesh, clouds, ring && ring.mesh, atm].filter(Boolean); }
  };
}

// ── Wypiek układu ────────────────────────────────────────────────────────────────────────────────────────────────
const _waiting = [];
let _started = false;
let _baker = null;
const _state = { stan: 'czeka', planety: 0, ms: 0, wypiekMs: 0, kompilacjaMs: 0, rodzaje: [], blad: null };
let _resolveReady = null;
/** Obietnica: planety z generatora gotowe (zbudowane i rozgrzane) — albo true od razu, gdy układ ich nie ma. */
export const genPlanetsReady = new Promise((resolve) => { _resolveReady = resolve; });

/** Stan wypieku (narzędzia, harness): stan 'czeka' | 'wypiek' | 'gotowe' | 'blad', czasy, liczba planet. */
export function genPlanetsState() { return _state; }

/**
 * `DirectPlanet` z opisem zgłasza się przy budowie; `ent._attachGen(body)` dostaje ciało po wypieku. Pierwsze
 * zgłoszenie odkłada start na koniec bieżącego zadania (wszystkie planety układu idą jednym wypiekiem).
 */
export function requestGenPlanet(ent) {
  _waiting.push(ent);
  if (_started) return;
  _started = true;
  Promise.resolve().then(() => {
    const ready = Core3D.ready && typeof Core3D.ready.then === 'function' ? Core3D.ready : Promise.resolve(!!Core3D.gpuReady);
    const run = ready.then((ok) => (ok ? bakeWaiting() : false));
    if (Core3D.warmup && typeof Core3D.warmup.track === 'function') Core3D.warmup.track(run);
    run.then((ok) => _resolveReady(!!ok), (err) => {
      _state.stan = 'blad';
      _state.blad = String(err && err.message || err);
      console.error('[planety generatora] wypiek układu', err);
      _resolveReady(false);
    });
  });
}

async function bakeWaiting() {
  const items = _waiting.splice(0);
  const list = [];
  for (const ent of items) {
    const desc = genPlanetDesc(ent.data);
    if (desc) list.push({ ent, spec: describePlanet(desc) });
  }
  if (!list.length || !Core3D.renderer) return true;
  const renderer = Core3D.renderer;
  const t0 = performance.now();
  _state.stan = 'wypiek';
  _state.planety = list.length;
  _state.rodzaje = [...new Set(list.map((it) => it.spec.type))];
  if (!_baker) _baker = new PlanetGenBaker(renderer);
  await _baker.compile(_state.rodzaje);
  _state.kompilacjaMs = Math.round(performance.now() - t0);
  const t1 = performance.now();
  const baked = await _baker.bakeSystem(list.map((it) => it.spec), { size: GEN_GAME_MAP_SIZE });
  _baker.releaseScratch();
  _state.wypiekMs = Math.round(performance.now() - t1);
  // rozbicie wypieku (planetGenBaker: próby — odczyt GPU, spływ wody — odczyt + drzewo rzek na CPU, GPU przejść)
  const m0 = baked[0] && baked[0].ms ? baked[0].ms : {};
  _state.proby = Math.round(Number(m0.probe) || 0);
  _state.splywMs = Math.round(Math.max(0, ...baked.map((b) => Number(b.ms && b.ms.drain) || 0)));
  _state.splywCpuMs = Math.round(baked.reduce((a, b) => a + (Number(b.ms && b.ms.drainCpu) || 0), 0));
  const groups = [];
  for (let i = 0; i < list.length; i++) {
    const { ent, spec } = list[i];
    const body = buildGenPlanetBody(spec, baked[i], ent);
    for (const t of body.gpuTextures()) renderer.initTexture(t);
    ent._attachGen(body, baked[i]);
    groups.push(...body.meshes());
  }
  // Pipeline'y w tle (rejestr rozgrzewki: kamera passa warstwy siatki, cel sceny); siatki pokazuje ciało po nich.
  const w = Core3D.warmup;
  if (w && typeof w.now === 'function') {
    try { await w.now(groups); } catch (err) { console.warn('[planety generatora] rozgrzewka', err); }
  }
  for (const { ent } of list) ent._showGen();
  // Pre-pass głębi halo (Core3D: cała warstwa planet z materiałem zastępczym `haloDepthMask`) — wpis Core3D rozgrzał go
  // dla ciał sprzed wypieku; nowe siatki dostają go teraz (budowa od razu, pipeline'y w tle — rysunek z pipeline'em
  // w budowie pomija osłona Core3D, więc nic nie kompiluje się synchronicznie w klatce).
  // Grupy planet poza kadrem są ukryte (culling DirectPlanet) — na czas budowy (synchronicznej w wywołaniu) widoczne.
  if (w && typeof w.compileNow === 'function' && Core3D.haloDepthMaskMaterial) {
    const was = list.map(({ ent }) => ent.group.visible);
    let job = null;
    try {
      for (const { ent } of list) ent.group.visible = true;
      job = w.compileNow(Core3D.scene, { name: 'planety generatora: pre-pass głębi halo', layer: PLANET_LAYER, visible: false, split: false, override: Core3D.haloDepthMaskMaterial });
    } catch (err) {
      console.warn('[planety generatora] rozgrzewka pre-passu halo', err);
    } finally {
      list.forEach(({ ent }, i) => { ent.group.visible = was[i]; });
    }
    if (job) await job.catch(() => false);
  }
  _state.stan = 'gotowe';
  _state.ms = Math.round(performance.now() - t0);
  console.info(`[planety generatora] ${list.length} planet (${_state.rodzaje.join(', ')}): kompilacja ${_state.kompilacjaMs} ms, wypiek ${_state.wypiekMs} ms`
    + ` (próby ${_state.proby} ms, spływ wody ${_state.splywMs} ms, z tego drzewo rzek CPU ${_state.splywCpuMs} ms), razem ${_state.ms} ms`);
  return true;
}
