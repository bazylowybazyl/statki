/**
 * destruction3D.js — Silnik destrukcji obiektów 3D
 *
 * Architektura 3-tier:
 *   T1  GPU Shatter Shader   — każdy trójkąt leci od centroidu, 0ms CPU
 *   T2  Hierarchical Dismantle — sekcje pirackiej stacji odpadają kolejno
 *   T3  Implosion Vaporize   — LOD dla ringu / masowych destrukcji
 *
 * Inicjalizacja (np. w index.html lub core3D):
 *   import { Destruction3D } from './src/vfx/destruction3D.js';
 *   Destruction3D.init({ scene, getTime, reactorFactory, shockwaveManager });
 *
 * W pętli renderowania:
 *   Destruction3D.update(worldTime);
 *
 * Destrukcja obiektu:
 *   Destruction3D.shatter(stationMesh, { sparks: 600, flash: 1.0,
 *       onImpactStart: () => audio.play('boom') });
 *
 * Hierarchical (Tier 2):
 *   Destruction3D.dismantleSection(station, 'habitat_ring', { detachVelocity:[0,50,0] });
 *
 * Mass implosion (Tier 3):
 *   Destruction3D.implodeMass([b1, b2, b3], { staggerMs: 80 });
 *
 * Audio / event hooks:
 *   Destruction3D.on('shatterStart', ({ mesh, worldTime }) => { ... });
 */

import * as THREE from 'three';
import { bool, positionView, uniform } from 'three/tsl';
import { bakeShatterGeometry, bakeShatterMesh } from './shatterShaderBake.js';
import { createShatterMaterial, createImplodeMaterial } from './shatterMaterial.js';
import { DebrisManager } from './destructionDebrisManager.js';
import { PanelShardManager } from './panelShardManager.js';
import { Core3D } from '../3d/core3d.js';
// Losowość warstwy efektów (zadanie 23): wizualia nie zużywają Math.random gry — przebieg rozgrywki nie zależy od obrazu.
import { fxRandom } from '../3d/fx/fxRandom.js';
import { ModelHeight } from '../3d/modelHeight.js';
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const TMP_OUT = new THREE.Vector3();
const TMP_TANGENT = new THREE.Vector3();
const TMP_SIZE_BOX = new THREE.Box3();
const TMP_SIZE_SPHERE = new THREE.Sphere();
const TMP_WORLD_POS = new THREE.Vector3();
const TMP_WORLD_SCALE = new THREE.Vector3();
const TMP_WORLD_QUAT = new THREE.Quaternion();
const TMP_SHELL_DIR = new THREE.Vector3();
const TMP_SHELL_AXIS_A = new THREE.Vector3();
const TMP_SHELL_AXIS_B = new THREE.Vector3();
const TMP_SHELL_NORMAL_MATRIX = new THREE.Matrix3();
const TMP_SAMPLE_BOX = new THREE.Box3();
const TMP_SAMPLE_CENTER = new THREE.Vector3();
const TMP_SAMPLE_SIZE = new THREE.Vector3();

// Implozja (Tier 3): materiał TSL w shatterMaterial.js (createImplodeMaterial — dawny GLSL
// IMPLODE_VERT / IMPLODE_FRAG stąd, port WebGPU zadanie 16).

// ── Dismantle section fake-physics state ─────────────────────────────────────
class DismantleSection {
    constructor(mesh, vel, angVel, scene, opts) {
        this.mesh      = mesh;
        this.vel       = vel.clone();    // THREE.Vector3
        this.angVel    = angVel.clone(); // THREE.Euler or Vector3 for axis
        this.drag      = opts.drag ?? 0.985;          // per-frame drag
        this.angularDrag = opts.angularDrag ?? 0.986;
        this.launchRamp = Math.max(0.02, opts.launchRamp ?? 0.22);
        this.rotationDelay = Math.max(0, opts.rotationDelay ?? Math.min(0.72, (opts.delayedShatter ?? 1.0) * 0.55));
        this.maxRotationBeforeShatter = Math.max(0, opts.maxRotationBeforeShatter ?? 0.18);
        this.alive     = true;
        this.scene     = scene;
        this.opts      = opts;
        this.age       = 0;
        this.shatterAt = opts.delayedShatter ?? 1.0;
        this.shattered = false;
        this.preShatterBursts = Math.max(0, opts.preShatterBursts ?? 0);
        this.preShatterWindow = Math.min(this.shatterAt, opts.preShatterWindow ?? Math.max(0.22, this.shatterAt * 0.58));
        this._burstIndex = 0;
        this._rotTravel = new THREE.Vector3();
        this.preSplitFuse = Math.max(0, opts.preSplitFuse ?? ((opts.shellSplitEnabled === false) ? 0 : 0.18));
        this._pendingShellSplit = null;
        opts.onDetach?.();
    }

    update(dt) {
        if (!this.alive) return;
        this.age += dt;

        // Apply velocity + drag with a soft launch ramp to avoid first-frame jump.
        const launchT = Math.min(1.0, this.age / this.launchRamp);
        const launchEase = launchT * launchT * (3.0 - 2.0 * launchT);
        this.mesh.position.addScaledVector(this.vel, dt * launchEase);
        this.vel.multiplyScalar(Math.pow(this.drag, dt * 60));

        // Let the chunk drift first; only add a tiny capped tumble shortly before shatter.
        const rotSpan = Math.max(0.04, this.shatterAt - this.rotationDelay);
        const rotT = this.age <= this.rotationDelay ? 0.0 : Math.min(1.0, (this.age - this.rotationDelay) / rotSpan);
        const rotEase = rotT * rotT * (3.0 - 2.0 * rotT);
        const rotStepX = _clampSignedStep(this._rotTravel.x, this.angVel.x * dt * launchEase * rotEase, this.maxRotationBeforeShatter);
        const rotStepY = _clampSignedStep(this._rotTravel.y, this.angVel.y * dt * launchEase * rotEase, this.maxRotationBeforeShatter);
        const rotStepZ = _clampSignedStep(this._rotTravel.z, this.angVel.z * dt * launchEase * rotEase, this.maxRotationBeforeShatter);
        this.mesh.rotation.x += rotStepX;
        this.mesh.rotation.y += rotStepY;
        this.mesh.rotation.z += rotStepZ;
        this._rotTravel.x += rotStepX;
        this._rotTravel.y += rotStepY;
        this._rotTravel.z += rotStepZ;
        this.angVel.multiplyScalar(Math.pow(this.angularDrag, dt * 60));
        this.opts.onMotion?.(this.mesh, this.age, dt, this.vel, this.angVel);

        if (!this.shattered && this.preShatterBursts > 0) {
            const burstStart = Math.max(0.04, this.shatterAt - this.preShatterWindow);
            while (this._burstIndex < this.preShatterBursts) {
                const tNorm = (this._burstIndex + 1) / (this.preShatterBursts + 1);
                const burstTime = burstStart + this.preShatterWindow * tNorm;
                if (this.age < burstTime) break;
                _spawnDetachBurst(this.mesh, this.opts, this._burstIndex, this.preShatterBursts);
                _applyBurstImpulse(this.mesh, this.vel, this.angVel, this.opts, this._burstIndex, this.preShatterBursts);
                this._burstIndex++;
            }
        }

        if (!this.shattered && this._pendingShellSplit) {
            if (this.age < this._pendingShellSplit.executeAt) return;
            this.shattered = true;
            const breakupVel = this.vel.clone();
            const breakupAng = this.angVel.clone();
            this.vel.set(0, 0, 0);
            this.angVel.set(0, 0, 0);
            _triggerHierarchyBreakup(this.mesh, this.opts, _worldTime, breakupVel, breakupAng, this._pendingShellSplit.plan);
            return;
        }

        // Trigger shatter on self after delayedShatter seconds
        if (!this.shattered && this.age >= this.shatterAt) {
            const splitPlan = _prepareShellSplit(this.mesh, this.opts);
            if (splitPlan && this.preSplitFuse > 0.001) {
                _spawnShellSplitBursts(this.mesh, splitPlan.defs, this.opts, splitPlan.shellRadius);
                const stationSlowSplit = _isStationExplosionPreset(this.opts);
                _applyBurstImpulse(this.mesh, this.vel, this.angVel, {
                    ...this.opts,
                    preBurstImpulse: this.opts.splitBurstImpulse ?? (
                        stationSlowSplit
                            ? Math.max(this.opts.preBurstImpulse ?? 10, 12)
                            : Math.max(this.opts.preBurstImpulse ?? 18, 24)
                    ),
                    preBurstAngularKick: this.opts.splitBurstAngularKick ?? (
                        stationSlowSplit
                            ? Math.max(this.opts.preBurstAngularKick ?? 0.018, 0.026)
                            : Math.max(this.opts.preBurstAngularKick ?? 0.04, 0.055)
                    ),
                }, this.preShatterBursts, this.preShatterBursts + 1);
                splitPlan.burstSpawned = true;
                this._pendingShellSplit = {
                    plan: splitPlan,
                    executeAt: this.age + this.preSplitFuse,
                };
                return;
            }
            this.shattered = true;
            const breakupVel = this.vel.clone();
            const breakupAng = this.angVel.clone();
            // Stop physical motion — GPU shader handles all movement from here
            this.vel.set(0, 0, 0);
            this.angVel.set(0, 0, 0);
            _triggerHierarchyBreakup(this.mesh, this.opts, _worldTime, breakupVel, breakupAng, splitPlan);
        }
    }
}

// ── Module state ──────────────────────────────────────────────────────────────
let   _scene           = null;
let   _worldTime       = 0;
let   _reactorFactory  = null;       // createExplosionFactory(Core3D) — wybuchy WebGPU (src/3d/explosions/)
let   _shockwaveMgr    = null;       // Shockwave3DManager instance
let   _stationEffects  = null;       // station-only staged explosion effect manager

const _debrisMgr       = new DebrisManager();
let   _panelShardMgr   = null;
/** @type {Set<THREE.Mesh>} tracked shatter meshes — avoids full scene traverse */
const _shatterMeshes   = new Set();
/** @type {DismantleSection[]} */
const _dismantling     = [];
/** @type {Array<object>} */
const _rootFades       = [];
/** @type {Array<{time:number, fn:Function}>} */
const _pendingCallbacks = [];
/** @type {Map<string, Function[]>} */
const _listeners       = new Map();

// LOD guard: if too many explosions in short window → downgrade
let   _burstCount      = 0;
let   _burstWindowEnd  = 0;
const BURST_LIMIT      = 3;
const BURST_WINDOW     = 0.5;  // seconds

// ── DESTRUCTION_CONFIG ────────────────────────────────────────────────────────
export const DESTRUCTION_CONFIG = {
    // Tier 1 defaults
    duration:        1.8,
    debrisLifetime:  60.0,
    fragmentDrift:   950,
    spin:            4.0,
    shrink:          0.35,
    heatGlow:        1.0,
    gravity:         0,
    staggerWindow:   0.55,
    burstStrength:   0.65,
    debrisStyle:     'triangles',
    shardScale:      1.0,
    shardLifetime:   3.1,
    emissiveShardRatio: 0.16,
    // VFX defaults
    sparks:          600,
    flash:           1.0,
    shockwave:       true,
    // Tier 3 defaults
    implodeDuration: 1.2,
    // LOD distance threshold (Tier 3 above)
    lodDistance:     40000,
};

// ── Presets per target type ───────────────────────────────────────────────────
export const DESTRUCTION_PRESETS = {
    pirate: {
        fragmentDrift:  600,
        spin:           3.5,
        heatGlow:       1.4,
        staggerWindow:  0.40,
        burstStrength:  0.55,
        shardScale:     1.08,
        shardLifetime:  3.2,
        emissiveShardRatio: 0.12,
        flashColor:     new THREE.Color(1.0, 0.6, 0.2),
        sparks:         900,
    },
    civilian: {
        fragmentDrift:  900,
        spin:           5.0,
        heatGlow:       0.8,
        staggerWindow:  0.65,
        burstStrength:  0.78,
        shardScale:     1.0,
        shardLifetime:  3.0,
        emissiveShardRatio: 0.24,
        flashColor:     new THREE.Color(0.8, 0.9, 1.0),
        sparks:         500,
    },
    ring: {
        fragmentDrift:  500,
        spin:           2.5,
        gravity:        120,
        heatGlow:       0.6,
        staggerWindow:  0.75,
        burstStrength:  0.48,
        flashColor:     new THREE.Color(1.0, 0.8, 0.4),
        sparks:         250,
    },
};

// ── Rozgrzewka materiałów rozpadu (port WebGPU; od zadania 25a przez rejestr Core3D.warmup) ─────
// Rozpad to zdarzenie jednorazowe, ale pierwsze rysowanie nowego materiału w WebGPU to budowa
// NodeBuildera na CPU w klatce rozpadu (+ pipeline). Klucz programu = graf materiału + stan
// (przezroczystość, głębia, strona) + układ geometrii (nazwy atrybutów, indeks) + receiveShadow +
// kontekst renderu (cel passa) — więc rozgrzewamy raz na układ, przy wypieku bryły (prebake — szablon
// GLB stacji na ekranie ładowania, stations3D.js prepareStations3D), na trzymaczach poza sceną, bez
// Math.random gry. Trzymacze idą do rejestru rozgrzewki (src/3d/rozgrzewka.js): pass sceny (cel
// composerTarget, kamera passa z warstwą meshy, bez cullingu) i pass mapy cienia (`shadow: true` →
// Core3D.prewarmShadowPass — compileAsync w kontekście passa cienia gry); flush() ekranu ładowania czeka
// na pipeline'y, więc pierwszy rozpad w grze nie kompiluje nic. Trzymacze zostają na zawsze (NodeManager
// usuwa stan budowy, gdy ostatni obiekt przestaje go używać — jak trzymacze programów w WebGL).
// Rozgrzewane: rozpad na trójkąty (wspólny graf), implozja (wspólny graf), wygaszenie bryły (klony
// materiałów GLB z transparent / depthWrite = false — _beginRootFade), kawałki skorupy i pule odłamków
// paneli (PanelShardManager.prewarm).
const _warmHolders = [];
const _warmedKeys = new Set();

function _keepHolder(holder) {
    if (holder) _warmHolders.push(holder);
    return holder;
}

// Podpis układu geometrii jak w kluczu programu three (RenderObject.getGeometryCacheKey) + typy
// tablic (format bufora wierzchołków w pipeline).
function _geometryLayoutKey(geo) {
    let key = '';
    for (const name of Object.keys(geo.attributes).sort()) {
        const a = geo.attributes[name];
        const arr = a.isInterleavedBufferAttribute ? a.data.array : a.array;
        key += `${name}:${a.itemSize}:${a.normalized ? 'n' : ''}:${arr?.constructor?.name}:${a.isInterleavedBufferAttribute ? `${a.data.stride}/${a.offset}` : ''},`;
    }
    if (geo.index) key += 'index';
    return key;
}

// Geometria-trzymacz: ten sam układ (nazwy, rozmiary, typy, przeplot), 3 zerowe wierzchołki
// (trójkąt zdegenerowany) — klucz programu i format bufora jak w wypieczonej geometrii, bez
// wgrywania jej setek tysięcy wierzchołków.
function _layoutGeometry(src) {
    const g = new THREE.BufferGeometry();
    const interleaved = new Map();
    for (const name of Object.keys(src.attributes)) {
        const a = src.attributes[name];
        if (a.isInterleavedBufferAttribute) {
            let ib = interleaved.get(a.data);
            if (!ib) {
                ib = new THREE.InterleavedBuffer(new a.data.array.constructor(3 * a.data.stride), a.data.stride);
                interleaved.set(a.data, ib);
            }
            g.setAttribute(name, new THREE.InterleavedBufferAttribute(ib, a.itemSize, a.offset, a.normalized));
        } else {
            g.setAttribute(name, new THREE.BufferAttribute(new a.array.constructor(3 * a.itemSize), a.itemSize, a.normalized));
        }
    }
    if (src.index) g.setIndex(new THREE.BufferAttribute(new src.index.array.constructor(3), 1));
    return g;
}

// Pass sceny: wpis rejestru (warstwa = najniższa warstwa trzymacza, jak dawny Core3D.prewarmPass).
function _queueWarm(key, makeHolder) {
    if (_warmedKeys.has(key)) return;
    _warmedKeys.add(key);
    const reg = Core3D?.warmup;
    if (!reg || typeof reg.add !== 'function') return;
    reg.add({ name: `rozpad stacji: ${key.slice(0, key.indexOf('|'))}`, objects: () => _keepHolder(_makeHolderSafe(makeHolder)) });
}

function _makeHolderSafe(makeHolder) {
    try {
        return makeHolder() || null;
    } catch (err) {
        console.warn('[Destruction3D] rozgrzewka materiału rozpadu nie wyszła:', err?.message || err);
        return null;
    }
}

function _holderMesh(geometry, material, like) {
    const holder = new THREE.Mesh(geometry, material);
    holder.name = 'Destruction3D:warm';
    holder.layers.mask = like.layers.mask;
    holder.receiveShadow = like.receiveShadow;
    holder.castShadow = false;
    holder.frustumCulled = false;
    return holder;
}

// ── Cień słońca klonów materiałów (port WebGPU) ──
// Pass mapy cienia three r183 (Renderer._getShadowNodes) buduje węzły cienia PER OBIEKT materiału,
// który ma `map` (reference('map', …, material) — alfa mapy), więc każdy świeży klon materiału GLB
// (wygaszenie bryły, kawałki skorupy) = nowy klucz i budowa NodeBuildera cienia w klatce rozpadu
// (~0,5–2,5 ms na klon). Klon dzieli tekstury z oryginałem, więc dostaje węzły cienia oryginału
// (ta sama mapa — wynik identyczny, ten sam klucz). Pola prywatne three — bez nich zwykła budowa.
function _shadowNodeCache() {
    const r = Core3D?.renderer;
    if (!r || typeof r._getShadowNodes !== 'function' || !(r._cacheShadowNodes instanceof WeakMap)) return null;
    return r;
}

function _shareShadowNodes(clone, source) {
    if (!clone || !source || clone === source || (clone.map ?? null) !== (source.map ?? null)) return;
    const r = _shadowNodeCache();
    if (!r) return;
    try {
        const entry = r._getShadowNodes(source);
        r._cacheShadowNodes.set(clone, { ...entry, version: clone.version });
    } catch { /* bez współdzielenia — zwykła budowa cienia */ }
}

// Pass mapy cienia (zadanie 25a): wpis rejestru z `shadow: true` — Core3D.prewarmShadowPass kompiluje go w tle
// w kontekście passa cienia gry (dawniej tylko rysunkiem: 8 pipeline'ów synchronicznie i 18 budów w pierwszych
// klatkach każdej sesji). Zapas, gdy tej drogi nie ma (inne pola three, brak słońca z cieniem): trzymacz wchodzi
// do sceny na 2 klatki na warstwie 31 (tej warstwy nie rysuje żaden pass Core3D, mapa cienia FG — tak; kamera
// cienia słońca ma layers.enableAll), bez cullingu, w początku świata — poza stożkiem kamery cienia (rysunek bez
// pikseli, budowa i pipeline zostają). Najwyżej jeden trzymacz zapasu w scenie naraz (zadanie 23: ~9 ms na
// pipeline synchroniczny, wszystkie naraz — ~80 ms w jednej klatce).
const SHADOW_WARM_LAYER = 31;
const _shadowWarmPending = [];
const _shadowFallbackQueue = [];

function _queueShadowWarm(key, makeHolder) {
    if (_warmedKeys.has(key)) return;
    _warmedKeys.add(key);
    const reg = Core3D?.warmup;
    if (!reg || typeof reg.add !== 'function') return;
    reg.add({
        name: `rozpad stacji: ${key.slice(0, key.indexOf('|'))}`,
        shadow: true,
        objects: () => {
            const holder = _makeHolderSafe(makeHolder);
            if (!holder) return null;
            holder.castShadow = true;
            return _keepHolder(holder);
        },
        fallback: _queueShadowFallback
    });
}

function _queueShadowFallback(holder) {
    if (!holder || !_scene || _shadowFallbackQueue.includes(holder)) return;
    _shadowFallbackQueue.push(holder);
}

function _stepShadowWarm() {
    for (let i = _shadowWarmPending.length - 1; i >= 0; i--) {
        const h = _shadowWarmPending[i];
        if (--h.userData.__shadowWarmFrames > 0) continue;
        h.removeFromParent();          // bez dispose — stan budowy zostaje w cache
        _shadowWarmPending.splice(i, 1);
    }
    // Następny trzymacz zapasu dopiero po zdjęciu poprzedniego (sprawdzenie PRZED zdjęciem z kolejki).
    if (_shadowWarmPending.length === 0 && _shadowFallbackQueue.length && _scene) {
        const h = _shadowFallbackQueue.shift();
        h.layers.set(SHADOW_WARM_LAYER);
        h.castShadow = true;
        h.userData.__shadowWarmFrames = 2;
        _scene.add(h);
        _shadowWarmPending.push(h);
    }
}

// Podpis materiału dla trzymaczy passa sceny (zadanie 25a): pola, które three r183 bierze do klucza materiału obiektu
// renderu (RenderObject.getMaterialCacheKey — customProgramCacheKey, pola własne i gettery prototypów bez uuid / nazwy /
// wersji / opacity / userData, tekstury jako mapowanie + filtry + zawijanie, inne obiekty bez treści), liczby DOKŁADNIE
// (three bierze 0/1, ale mieszanie, strona czy funkcja głębi wchodzą do klucza pipeline'u). Ten sam podpis i układ geometrii
// = ten sam stan budowy i pipeline passa sceny — jeden trzymacz na grupę (strzałki stacji pirackiej: 64 materiały → 2).
// Pass cienia zostaje per materiał: węzły cienia materiału z mapą są jego własne (pułapka 19).
function _materialSignature(material) {
    let key = `${material.type}|${typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey() : ''}|`;
    const keys = Object.keys(material);
    for (let proto = Object.getPrototypeOf(material); proto; proto = Object.getPrototypeOf(proto)) {
        const descriptors = Object.getOwnPropertyDescriptors(proto);
        for (const k in descriptors) if (descriptors[k] && typeof descriptors[k].get === 'function') keys.push(k);
    }
    for (const property of keys) {
        if (/^(is[A-Z]|_)|^(visible|version|uuid|name|opacity|userData)$/.test(property)) continue;
        const value = material[property];
        let valueKey;
        if (value !== null && typeof value === 'object') {
            valueKey = value.isTexture ? `{${value.mapping},${value.magFilter},${value.minFilter},${value.wrapS},${value.wrapT},${value.wrapR}}` : '{}';
        } else {
            valueKey = String(value);
        }
        key += `${property}:${valueKey},`;
    }
    return key;
}

// Klon materiału jak w _beginRootFade (transparent, bez zapisu głębi).
function _fadeClone(src) {
    const fade = _cloneOwnedMaterial(src);
    fade.transparent = true;
    fade.depthWrite = false;
    _shareShadowNodes(fade, src);
    return fade;
}

// Klon materiału jak kawałek skorupy (_cloneShellHierarchy + _createShellClipContext).
function _shellPieceClone(src) {
    const piece = src.clone();
    const nodes = _getShellClipNodes();
    piece.maskNode = nodes.mask;
    piece.maskShadowNode = nodes.shadowMask;
    _shareShadowNodes(piece, src);
    return piece;
}

// Rozgrzewka dla wszystkich meshy bryły (po wypieku).
function _prewarmForRoot(rootObject) {
    if (typeof window === 'undefined') return;
    rootObject.traverse((child) => {
        if (!child.isMesh || !child.geometry || Array.isArray(child.material)) return;
        const base = `${child.layers.mask}|${child.receiveShadow ? 1 : 0}|`;
        const baked = child.geometry.__shatterBaked;
        // Trójkąty i implozja: pass FG i pass cienia (mesh rzuca cień nieprzesuniętą bryłą — jak
        // MeshDepthMaterial w WebGL; węzły cienia bez mapy — jeden klucz na układ geometrii).
        // Pass cienia tylko dla siatek, które rzucają cień (funkcja renderu obiektu cienia three pomija resztę).
        const casts = child.castShadow === true;
        if (baked) {
            const key = `${base}${_geometryLayoutKey(baked)}`;
            _queueWarm(`shatter|${key}`, () => _holderMesh(_layoutGeometry(baked), createShatterMaterial(), child));
            if (casts) _queueShadowWarm(`shatter-cien|${key}`, () => _holderMesh(_layoutGeometry(baked), createShatterMaterial(), child));
        }
        const implodeKey = `${base}${_geometryLayoutKey(child.geometry)}`;
        _queueWarm(`implode|${implodeKey}`, () => _holderMesh(_layoutGeometry(child.geometry), createImplodeMaterial(), child));
        if (casts) _queueShadowWarm(`implode-cien|${implodeKey}`, () => _holderMesh(_layoutGeometry(child.geometry), createImplodeMaterial(), child));
        const src = child.material;
        if (!src?.clone || src.isNodeMaterial) return;
        const mat = `${src.uuid}|${implodeKey}`;
        // pass sceny: jeden trzymacz na podpis materiału (ten sam stan budowy i pipeline), pass cienia — per materiał
        const sig = `${_materialSignature(src)}|${implodeKey}`;
        // Wygaszenie bryły: pass FG i pass cienia (klon przezroczysty — inny klucz cienia niż oryginał).
        _queueWarm(`fade|${sig}`, () => _holderMesh(_layoutGeometry(child.geometry), _fadeClone(src), child));
        if (casts) _queueShadowWarm(`fade-cien|${mat}`, () => _holderMesh(_layoutGeometry(child.geometry), _fadeClone(src), child));
        // Rozpad na trójkąty W MIEJSCU (_shatterSingle na żywej bryle, styl „triangles”): three r183 trzyma obiekt
        // renderu passa cienia po (obiekt, materiał zastępczy, kontekst) — po podmianie geometrii i materiału zostaje
        // STARY stan budowy (węzły cienia materiału GLB: alfa mapy), a pipeline dostaje nowy układ (wypiek) i
        // przezroczystość rozpadu. Ten sam pipeline daje klon przezroczysty materiału GLB na układzie wypieku.
        if (baked && casts) {
            const bakedKey = `${src.uuid}|${base}${_geometryLayoutKey(baked)}`;
            _queueShadowWarm(`trojkaty-cien|${bakedKey}`, () => _holderMesh(_layoutGeometry(baked), _fadeClone(src), child));
        }
        // Kawałki skorupy po odpadnięciu fragmentu (klony z maską cięcia): pass FG; cień = węzły oryginału.
        _queueWarm(`kawalek|${sig}`, () => {
            const holder = _holderMesh(_layoutGeometry(child.geometry), _shellPieceClone(src), child);
            holder.userData.__shellClip = null;
            return holder;
        });
    });
}

// ── Internal helpers ──────────────────────────────────────────────────────────

/** Schedule an audio callback to fire at worldTime + delayS */
function _scheduleCallback(delayS, fn) {
    _pendingCallbacks.push({ time: _worldTime + delayS, fn });
}

/** Apply shatter (T1) to a single THREE.Mesh */
function _shatterSingle(mesh, opts, worldTime) {
    if (!mesh.isMesh) return;

    // Bake geometry (cached after first call)
    const bakedGeo = bakeShatterGeometry(mesh.geometry);

    // Extract source material diffuse texture if available
    const srcMat = mesh.material;
    const map    = srcMat && !Array.isArray(srcMat) ? (srcMat.map ?? null) : null;
    const color  = srcMat && !Array.isArray(srcMat)
        ? (srcMat.color ?? new THREE.Color(0.55, 0.6, 0.65))
        : new THREE.Color(0.55, 0.6, 0.65);

    // Swap geometry and material
    mesh.__originalGeometry = mesh.geometry;
    mesh.__originalMaterial = mesh.material;
    mesh.geometry = bakedGeo;

    const shatterMat = createShatterMaterial({
        map,
        color,
        duration:       opts.duration      ?? DESTRUCTION_CONFIG.duration,
        debrisLifetime: opts.debrisLifetime ?? DESTRUCTION_CONFIG.debrisLifetime,
        fragmentDrift:  opts.fragmentDrift  ?? DESTRUCTION_CONFIG.fragmentDrift,
        spin:           opts.spin           ?? DESTRUCTION_CONFIG.spin,
        shrink:         opts.shrink         ?? DESTRUCTION_CONFIG.shrink,
        heatGlow:       opts.heatGlow       ?? DESTRUCTION_CONFIG.heatGlow,
        gravity:        opts.gravity        ?? DESTRUCTION_CONFIG.gravity,
        staggerWindow:  opts.staggerWindow  ?? DESTRUCTION_CONFIG.staggerWindow,
        burstStrength:  opts.burstStrength  ?? DESTRUCTION_CONFIG.burstStrength,
    });
    mesh.material = shatterMat;

    // Trigger!
    shatterMat.uniforms.uShatterTime.value = worldTime;
    shatterMat.uniforms.uTime.value        = worldTime;

    // Register for cleanup + uTime tracking
    const expiry = worldTime + (opts.debrisLifetime ?? DESTRUCTION_CONFIG.debrisLifetime) + 2;
    if (!opts.__skipCleanup) _debrisMgr.register(mesh, _scene, expiry);
    _shatterMeshes.add(mesh);

    const burstPulses = Math.max(0, opts.burstPulses ?? 0);
    if (burstPulses > 0) {
        const overlayPos = _meshOverlayPos(mesh);
        const burstSpacing = Math.max(0.04, opts.burstSpacing ?? 0.16);
        const burstSize = opts.burstSize ?? 14;
        for (let i = 0; i < burstPulses; i++) {
            _scheduleCallback(i * burstSpacing, () => {
                if (!_reactorFactory) return;
                const radius = 10 + i * 8;
                const angle = fxRandom.next() * Math.PI * 2;
                // Wybuch reaktora w scenie Core3D (zadanie 20) — fabryka sama go uruchamia.
                _reactorFactory({
                    x: overlayPos.x + Math.cos(angle) * radius,
                    y: overlayPos.y + Math.sin(angle) * radius,
                    z: _blastZ(overlayPos.worldPos.z),
                    size: burstSize * (1.0 + i * 0.22),
                    profile: 'fighter',
                });
            });
        }
    }
}

/** Build mesh world position */
function _meshWorldPos(mesh) {
    const p = new THREE.Vector3();
    mesh.getWorldPosition(p);
    return p;
}

function _meshOverlayPos(mesh) {
    const p = _meshWorldPos(mesh);
    return { x: p.x, y: -p.y, worldPos: p };
}

function _sampleObjectMeshWorldPoint(object3D, opts = {}) {
    if (!object3D) return null;
    let chosenCenter = null;
    let chosenSize = null;
    let totalWeight = 0;
    object3D.traverse(child => {
        if (!child.isMesh || !child.visible) return;
        TMP_SAMPLE_BOX.setFromObject(child);
        if (TMP_SAMPLE_BOX.isEmpty()) return;
        TMP_SAMPLE_BOX.getCenter(TMP_SAMPLE_CENTER);
        TMP_SAMPLE_BOX.getSize(TMP_SAMPLE_SIZE);
        const weight = Math.max(1, Math.min(12000, TMP_SAMPLE_SIZE.length()));
        totalWeight += weight;
        if (fxRandom.next() * totalWeight <= weight) {
            if (!chosenCenter) chosenCenter = new THREE.Vector3();
            if (!chosenSize) chosenSize = new THREE.Vector3();
            chosenCenter.copy(TMP_SAMPLE_CENTER);
            chosenSize.copy(TMP_SAMPLE_SIZE);
        }
    });
    if (!chosenCenter || !chosenSize) return null;
    const jitter = THREE.MathUtils.clamp(opts.burstMeshJitter ?? 0.14, 0, 0.35);
    return chosenCenter.clone().add(new THREE.Vector3(
        (fxRandom.next() - 0.5) * chosenSize.x * jitter,
        (fxRandom.next() - 0.5) * chosenSize.y * jitter,
        (fxRandom.next() - 0.5) * chosenSize.z * jitter
    ));
}

function _computeBurstWorldPos(object3D, opts = {}, phase = 0) {
    if (_isStationExplosionPreset(opts) && opts.burstInModel !== false) {
        const sampled = _sampleObjectMeshWorldPoint(object3D, opts);
        if (sampled) return sampled;
    }

    const center = _meshWorldPos(object3D);
    const radius = _estimateObjectWorldRadius(object3D);
    const crackOrigin = opts.breakupOrigin || opts.detachOrigin || opts.origin || null;

    if (crackOrigin) {
        TMP_OUT.subVectors(crackOrigin, center);
        TMP_OUT.z *= 0.18;
    } else {
        TMP_OUT.set(fxRandom.next() - 0.5, fxRandom.next() - 0.5, (fxRandom.next() - 0.5) * 0.18);
    }
    if (TMP_OUT.lengthSq() < 1e-4) {
        TMP_OUT.set(fxRandom.next() - 0.5, fxRandom.next() - 0.5, (fxRandom.next() - 0.5) * 0.18);
    }
    TMP_OUT.normalize();

    TMP_TANGENT.crossVectors(TMP_OUT, WORLD_UP);
    if (TMP_TANGENT.lengthSq() < 1e-4) TMP_TANGENT.set(1, 0, 0);
    TMP_TANGENT.normalize();

    const surfaceBias = THREE.MathUtils.clamp(Number(opts.burstSurfaceBias) || 0.42, 0.12, 0.9);
    const jitter = radius * (Number(opts.burstSurfaceJitter) || 0.14) * (0.45 + phase * 0.65) * (fxRandom.next() - 0.5);

    return center
        .addScaledVector(TMP_OUT, radius * surfaceBias)
        .addScaledVector(TMP_TANGENT, jitter);
}

function _isStationExplosionPreset(opts = {}) {
    return opts?.preset === 'civilian' || opts?.preset === 'pirate';
}

// Wysokość wybuchu z bryły 3D (kamera pochylona — audyt efektów 2026-12-03): punkt wybuchu leży na siatce stacji (z ≈ −100,
// stations3D.js), a fabryka wybuchów dawniej dostawała tylko (x, −y) — kula, błysk i światło stały na z = 0, w kadrze ~64 j.
// nad bryłą. Wysokość idzie tylko w obrazie z wysokością (kamera pochylona, kamery 3D); z góry 0 — obraz bit w bit.
function _blastZ(z) {
    return ModelHeight.active && Number.isFinite(z) ? z : 0;
}

function _vec3Clone(v, fallback = null) {
    if (v?.isVector3) return v.clone();
    if (Array.isArray(v)) return new THREE.Vector3(v[0] || 0, v[1] || 0, v[2] || 0);
    if (v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
        return new THREE.Vector3(v.x, v.y, v.z);
    }
    return fallback ? fallback.clone() : new THREE.Vector3();
}

function _spawnStationEffectAtWorldPos(worldPos, worldRadius, opts = {}, kind = 'breakup', phase = 0) {
    if (!_stationEffects || !_isStationExplosionPreset(opts) || opts.useStationEffects === false || !worldPos) return false;
    const pos = _vec3Clone(worldPos);

    if (kind === 'carrier') {
        _stationEffects.spawnChainReaction?.({
            center: pos,
            count: opts.chainBurstCount ?? Math.max(4, Math.min(8, 4 + Math.round(worldRadius / 260))),
            radius: opts.chainBurstRadius ?? THREE.MathUtils.clamp(worldRadius * 0.13, 45, 160),
            duration: opts.chainBurstDuration ?? THREE.MathUtils.clamp(1.4 + worldRadius * 0.0032, 1.7, 3.8),
            size: opts.chainBurstSize ?? THREE.MathUtils.clamp(0.65 + worldRadius * 0.0032, 0.85, 2.2),
        });
        return true;
    }

    if (kind === 'shellSplit' || kind === 'shellFinal') {
        const fallbackAxis = TMP_OUT.subVectors(pos, opts.detachOrigin || opts.origin || pos);
        if (fallbackAxis.lengthSq() < 1e-4) fallbackAxis.set(1, 0, 0);
        const axis = _vec3Clone(opts.cutAxis || opts.splitAxis, fallbackAxis).normalize();
        _stationEffects.spawnCutBlast?.({
            pos,
            cutAxis: axis,
            size: opts.cutBlastSize ?? THREE.MathUtils.clamp(0.72 + worldRadius * 0.0022, 0.85, 2.6),
        });
        return true;
    }

    if (kind === 'final') {
        _stationEffects.spawnFinalScatter?.({
            pos,
            modelRadius: opts.finalModelRadius ?? Math.max(260, worldRadius),
            size: opts.finalScatterSize ?? THREE.MathUtils.clamp(0.85 + worldRadius * 0.0012, 1.0, 3.0),
        });
        return true;
    }

    return false;
}

function _resolveBurstProfile(kind, worldRadius, opts = {}) {
    if (!_isStationExplosionPreset(opts)) {
        return (worldRadius > 72 || kind !== 'carrier') ? 'capital' : 'fighter';
    }
    if (kind === 'carrier') return opts.chainBurstProfile ?? 'chain';
    if (kind === 'shellSplit') return opts.cutBurstProfile ?? 'cut';
    if (kind === 'shellFinal') return opts.shellFinalBurstProfile ?? 'cut';
    return worldRadius > 72 ? (opts.cutBurstProfile ?? 'cut') : (opts.chainBurstProfile ?? 'chain');
}

function _spawnBurstAtWorldPos(worldPos, worldRadius, opts = {}, kind = 'breakup', phase = 0) {
    if (!worldPos) return;
    if (_spawnStationEffectAtWorldPos(worldPos, worldRadius, opts, kind, phase)) return;
    if (!_reactorFactory) return;
    const profile = _resolveBurstProfile(kind, worldRadius, opts);
    const baseSize =
        kind === 'shellFinal' ? 18 :
        kind === 'shellSplit' ? 22 :
        kind === 'carrier' ? 12 : 14;
    const sizeMul =
        kind === 'shellFinal' ? 1.35 :
        kind === 'shellSplit' ? 1.65 :
        kind === 'carrier' ? 0.95 : 1.0;
    _reactorFactory({
        x: worldPos.x,
        y: -worldPos.y,
        z: _blastZ(worldPos.z),
        size: (opts.breakupBurstSize ?? baseSize) * sizeMul * THREE.MathUtils.clamp(0.95 + worldRadius * 0.022, 1.0, 3.2) * (0.88 + phase * 0.24),
        profile,
    });
}

function _estimateObjectWorldRadius(object3D) {
    if (!object3D) return 1;
    TMP_SIZE_BOX.setFromObject(object3D);
    if (TMP_SIZE_BOX.isEmpty()) return 1;
    TMP_SIZE_BOX.getBoundingSphere(TMP_SIZE_SPHERE);
    return Math.max(1, TMP_SIZE_SPHERE.radius || 1);
}

function _clampSignedStep(current, step, limit) {
    if (limit <= 0 || step === 0) return 0;
    const next = current + step;
    if (next > limit) return limit - current;
    if (next < -limit) return -limit - current;
    return step;
}

function _detachWithCenteredPivot(object3D) {
    if (!_scene || !object3D) return object3D;
    object3D.updateWorldMatrix(true, true);
    const bbox = new THREE.Box3().setFromObject(object3D);
    const center = new THREE.Vector3();
    if (!bbox.isEmpty()) bbox.getCenter(center);
    else object3D.getWorldPosition(center);

    _scene.attach(object3D);

    const pivot = new THREE.Group();
    pivot.name = `${object3D.name || 'detached'}__pivot`;
    pivot.position.copy(center);
    _scene.add(pivot);

    object3D.position.sub(center);
    pivot.add(object3D);
    return pivot;
}

function _computePlanarDetachVelocity(centerPos, originPos, speed, planarBias = 0.12) {
    const outDir = new THREE.Vector3().subVectors(centerPos, originPos);
    outDir.z *= planarBias;
    if (outDir.lengthSq() < 1e-4) {
        outDir.set(fxRandom.next() - 0.5, fxRandom.next() - 0.5, (fxRandom.next() - 0.5) * planarBias);
    }
    outDir.normalize();
    return outDir.multiplyScalar(speed);
}

function _spawnDetachBurst(object3D, opts, burstIndex = 0, burstCount = 1) {
    if ((!_stationEffects || !_isStationExplosionPreset(opts)) && !_reactorFactory) return;
    const worldRadius = _estimateObjectWorldRadius(object3D);
    const phase = burstCount > 0 ? (burstIndex / Math.max(1, burstCount - 1)) : 0;
    const burstWorldPos = _computeBurstWorldPos(object3D, opts, phase);
    _spawnBurstAtWorldPos(
        burstWorldPos,
        worldRadius,
        { ...opts, breakupBurstSize: (opts.preBurstSize ?? 12) * (1.0 + phase * 0.35) * THREE.MathUtils.clamp(0.9 + worldRadius * 0.018, 1.0, 2.6) },
        'carrier',
        phase
    );
}

function _spawnBreakupBurst(object3D, opts = {}, kind = 'breakup') {
    if (!object3D) return;
    if ((!_stationEffects || !_isStationExplosionPreset(opts)) && !_reactorFactory) return;
    const worldRadius = _estimateObjectWorldRadius(object3D);
    const phase = kind === 'shellSplit' ? 0.75 : kind === 'shellFinal' ? 1.0 : 0.35;
    const burstWorldPos = _computeBurstWorldPos(object3D, opts, phase);
    _spawnBurstAtWorldPos(burstWorldPos, worldRadius, opts, kind, phase);
}

function _spawnShellSplitBursts(rootObject, defs, opts = {}, shellRadius = 1) {
    if (!defs?.length) return;
    if ((!_stationEffects || !_isStationExplosionPreset(opts)) && !_reactorFactory) return;
    const origin = _meshWorldPos(rootObject);
    const stationPreset = _isStationExplosionPreset(opts);
    const surfaceMul = THREE.MathUtils.clamp(Number(opts.shellSplitBurstSurfaceMul) || (stationPreset ? 0.07 : 0.26), 0.0, 0.55);
    const tangentMul = THREE.MathUtils.clamp(Number(opts.shellSplitBurstTangentMul) || (stationPreset ? 0.025 : 0.06), 0.0, 0.2);
    const sequential = opts.sequentialShellSplitBursts ?? _isStationExplosionPreset(opts);
    const spacingBase = opts.shellSplitBurstSpacing ?? THREE.MathUtils.clamp(0.72 + shellRadius * 0.0012, 0.78, 1.45);
    const delayBase = opts.shellSplitBurstInitialDelay ?? THREE.MathUtils.clamp(0.25 + shellRadius * 0.0005, 0.25, 0.65);

    for (let i = 0; i < defs.length; i++) {
        const phase = defs.length > 1 ? (i / (defs.length - 1)) : 0.5;
        TMP_SHELL_DIR.copy(defs[i].dir).applyQuaternion(rootObject.quaternion).normalize();
        const cutAxis = TMP_SHELL_DIR.clone();
        TMP_TANGENT.crossVectors(TMP_SHELL_DIR, WORLD_UP);
        if (TMP_TANGENT.lengthSq() < 1e-4) TMP_TANGENT.set(1, 0, 0);
        TMP_TANGENT.normalize();

        const burstWorldPos = origin.clone()
            .addScaledVector(TMP_SHELL_DIR, shellRadius * surfaceMul)
            .addScaledVector(TMP_TANGENT, shellRadius * tangentMul * (phase - 0.5));

        const spawn = () => _spawnBurstAtWorldPos(
            burstWorldPos,
            shellRadius,
            { ...opts, cutAxis, breakupBurstSize: (opts.breakupBurstSize ?? 20) * 0.72 },
            'shellSplit',
            phase
        );
        if (sequential) {
            const jitter = (fxRandom.next() - 0.5) * spacingBase * 0.28;
            _scheduleCallback(Math.max(0, delayBase + i * spacingBase + jitter), spawn);
        } else {
            spawn();
        }
    }
}

function _applyBurstImpulse(object3D, vel, angVel, opts, burstIndex = 0, burstCount = 1) {
    const phase = burstCount > 0 ? (burstIndex / Math.max(1, burstCount - 1)) : 0;
    const center = _meshWorldPos(object3D);
    const origin = opts.detachOrigin || opts.origin || center;

    TMP_OUT.subVectors(center, origin);
    TMP_OUT.z *= 0.18;
    if (TMP_OUT.lengthSq() < 1e-4) {
        TMP_OUT.set(fxRandom.next() - 0.5, fxRandom.next() - 0.5, (fxRandom.next() - 0.5) * 0.18);
    }
    TMP_OUT.normalize();

    TMP_TANGENT.crossVectors(TMP_OUT, WORLD_UP);
    if (TMP_TANGENT.lengthSq() < 1e-4) TMP_TANGENT.set(1, 0, 0);
    TMP_TANGENT.normalize();

    const kickBase = opts.preBurstImpulse ?? 18;
    const kick = kickBase * (0.78 + phase * 0.52);
    const tangentKick = kickBase * (0.08 + phase * 0.08) * (fxRandom.next() - 0.5);
    vel.addScaledVector(TMP_OUT, kick);
    vel.addScaledVector(TMP_TANGENT, tangentKick);
    vel.z += (fxRandom.next() - 0.5) * kickBase * 0.035;

    const angKick = (opts.preBurstAngularKick ?? 0.035) * (0.85 + phase * 0.55);
    angVel.x += (fxRandom.next() - 0.5) * angKick;
    angVel.y += (fxRandom.next() - 0.5) * angKick;
    angVel.z += (fxRandom.next() - 0.5) * angKick;

    const maxSpeed = opts.maxCarrierSpeed ?? 240;
    if (vel.length() > maxSpeed) vel.setLength(maxSpeed);
}

function _cloneShellHierarchy(rootObject) {
    const clone = rootObject.clone(true);
    const srcMeshes = [];
    const dstMeshes = [];

    rootObject.traverse(child => {
        if (child.isMesh) srcMeshes.push(child);
    });
    clone.traverse(child => {
        if (child.isMesh) dstMeshes.push(child);
    });

    const count = Math.min(srcMeshes.length, dstMeshes.length);
    for (let i = 0; i < count; i++) {
        const src = srcMeshes[i];
        const dst = dstMeshes[i];
        // Geometria i materiały kawałka to jego WŁASNE klony — zwalnia je DestructionDebrisManager
        // razem z odłamkami. Flaga zasobu szablonu GLB (__sharedTemplateAsset, stations3D.js) nie może
        // przejść na klon: BufferGeometry.copy dzieli userData ze źródłem (referencja), a
        // Material.copy kopiuje je razem z flagą — dawniej klony kawałków (cała bryła stacji na
        // kawałek) nigdy nie były zwalniane (zadanie 24 portu WebGPU).
        if (src.geometry) {
            const g = src.geometry.clone();
            g.userData = { ...src.geometry.userData };
            delete g.userData.__sharedTemplateAsset;
            if (src.geometry.boundingSphere) g.boundingSphere = src.geometry.boundingSphere.clone();
            if (src.geometry.boundingBox) g.boundingBox = src.geometry.boundingBox.clone();
            if (src.geometry.__shardSpawnData) g.__shardSpawnData = src.geometry.__shardSpawnData;
            if (src.geometry.__shatterBaked) g.__shatterBaked = src.geometry.__shatterBaked;
            dst.geometry = g;
        }
        if (Array.isArray(src.material)) {
            dst.material = src.material.map(_cloneOwnedMaterial);
            for (let m = 0; m < dst.material.length; m++) _shareShadowNodes(dst.material[m], src.material[m]);
        } else if (src.material?.clone) {
            dst.material = _cloneOwnedMaterial(src.material);
            _shareShadowNodes(dst.material, src.material);
        }
        dst.frustumCulled = false;
        dst.castShadow = src.castShadow;
        dst.receiveShadow = src.receiveShadow;
    }

    rootObject.updateWorldMatrix(true, true);
    rootObject.matrixWorld.decompose(TMP_WORLD_POS, TMP_WORLD_QUAT, TMP_WORLD_SCALE);
    clone.position.copy(TMP_WORLD_POS);
    clone.quaternion.copy(TMP_WORLD_QUAT);
    clone.scale.copy(TMP_WORLD_SCALE);
    clone.visible = true;
    clone.userData = { ...(rootObject.userData || {}) };
    return clone;
}

function _makePlane(normal, negate = false) {
    const n = negate ? normal.clone().multiplyScalar(-1) : normal.clone();
    return new THREE.Plane(n.normalize(), 0);
}

function _buildShellSplitDefs(count) {
    const pieceCount = Math.max(2, Math.min(4, count | 0));
    const baseAngle = fxRandom.next() * Math.PI * 2;
    TMP_SHELL_AXIS_A.set(Math.cos(baseAngle), Math.sin(baseAngle), (fxRandom.next() - 0.5) * 0.18).normalize();
    TMP_SHELL_AXIS_B.set(-TMP_SHELL_AXIS_A.y, TMP_SHELL_AXIS_A.x, (fxRandom.next() - 0.5) * 0.14).normalize();

    const aPos = TMP_SHELL_AXIS_A.clone();
    const aNeg = TMP_SHELL_AXIS_A.clone().multiplyScalar(-1);
    const bPos = TMP_SHELL_AXIS_B.clone();
    const bNeg = TMP_SHELL_AXIS_B.clone().multiplyScalar(-1);

    if (pieceCount === 2) {
        return [
            { dir: aPos.clone(), localPlanes: [_makePlane(aPos)] },
            { dir: aNeg.clone(), localPlanes: [_makePlane(aPos, true)] },
        ];
    }

    if (pieceCount === 3) {
        return [
            { dir: aPos.clone().addScaledVector(bPos, 0.35).normalize(), localPlanes: [_makePlane(aPos), _makePlane(bPos)] },
            { dir: aPos.clone().addScaledVector(bNeg, 0.35).normalize(), localPlanes: [_makePlane(aPos), _makePlane(bPos, true)] },
            { dir: aNeg.clone(), localPlanes: [_makePlane(aPos, true)] },
        ];
    }

    return [
        { dir: aPos.clone().add(bPos).normalize(), localPlanes: [_makePlane(aPos), _makePlane(bPos)] },
        { dir: aPos.clone().add(bNeg).normalize(), localPlanes: [_makePlane(aPos), _makePlane(bPos, true)] },
        { dir: aNeg.clone().add(bPos).normalize(), localPlanes: [_makePlane(aPos, true), _makePlane(bPos)] },
        { dir: aNeg.clone().add(bNeg).normalize(), localPlanes: [_makePlane(aPos, true), _makePlane(bPos, true)] },
    ];
}

function _computeAdaptiveShellPieceCount(rootObject, opts = {}) {
    if (Number.isFinite(opts.shellPieceCount)) {
        return Math.max(2, Math.min(6, opts.shellPieceCount | 0));
    }
    const radius = _estimateObjectWorldRadius(rootObject);
    if (radius >= 520) return 6;
    if (radius >= 340) return 5;
    if (radius >= 220) return 4;
    if (radius >= 120) return 3;
    return 2;
}

function _prepareShellSplit(rootObject, opts = {}) {
    if (!_scene || opts.shellSplitEnabled === false) return null;
    const shellRadius = _estimateObjectWorldRadius(rootObject);
    const pieceCount = _computeAdaptiveShellPieceCount(rootObject, opts);
    const defs = _buildShellSplitDefs(pieceCount);
    if (!defs.length) return null;
    return { shellRadius, pieceCount, defs };
}

// Cięcie kawałków skorupy (port WebGPU). W WebGL: renderer.localClippingEnabled + płaszczyzny
// świata na klonach materiałów (material.clippingPlanes, suma, clipShadows = false) — shader
// odrzucał fragment po złej stronie którejkolwiek płaszczyzny: dot(-pozycja widoku, n') > c'
// (płaszczyzna rzutowana do widoku). WebGPURenderer ignoruje material.clippingPlanes, a jego
// ClippingGroup w r183 bierze płaszczyzny do uniformArray grupy „render” z kontekstu obiektu,
// który ZBUDOWAŁ program — kawałki o tym samym kluczu materiału (klony jednego materiału, ta
// sama liczba płaszczyzn) cięły się płaszczyznami pierwszego kawałka. Tu to samo cięcie co w
// WebGL jako maska TSL (maskNode — odrzucenie na starcie fragmentu, jak clipping_planes_fragment):
// JEDEN wspólny węzeł dla wszystkich kawałków, płaszczyzny per obiekt (onObjectUpdate, grupa
// „object”) rzutowane co rysunek do widoku kamery passa (jak WebGLClipping, w double na CPU).
// Cień bez cięcia (maskShadowNode = prawda) — jak clipShadows = false.
const SHELL_CLIP_NEVER = new THREE.Vector4(0, 0, 0, 1);   // dot(p, 0) > 1 — nigdy nie tnie
const _clipPlaneScratch = new THREE.Plane();
const _clipNormalMatrix = new THREE.Matrix3();

function _shellClipViewPlane(object, camera, index) {
    const ctx = object?.userData?.__shellClip;
    const out = ctx?.viewPlanes?.[index];
    if (!out) return SHELL_CLIP_NEVER;
    const plane = ctx.worldPlanes[index];
    if (!plane || !camera) return out.copy(SHELL_CLIP_NEVER);
    _clipNormalMatrix.getNormalMatrix(camera.matrixWorldInverse);
    _clipPlaneScratch.copy(plane).applyMatrix4(camera.matrixWorldInverse, _clipNormalMatrix);
    const n = _clipPlaneScratch.normal;
    return out.set(-n.x, -n.y, -n.z, _clipPlaneScratch.constant);
}

let _shellClipNodes = null;
function _getShellClipNodes() {
    if (_shellClipNodes) return _shellClipNodes;
    const plane0 = uniform(new THREE.Vector4()).onObjectUpdate(({ object, camera }) => _shellClipViewPlane(object, camera, 0));
    const plane1 = uniform(new THREE.Vector4()).onObjectUpdate(({ object, camera }) => _shellClipViewPlane(object, camera, 1));
    // Zostaje, gdy fragment nie leży za żadną płaszczyzną (suma płaszczyzn, clipIntersection = false).
    const keep = positionView.dot(plane0.xyz).lessThanEqual(plane0.w)
        .and(positionView.dot(plane1.xyz).lessThanEqual(plane1.w));
    _shellClipNodes = { mask: keep, shadowMask: bool(true) };
    return _shellClipNodes;
}

function _createShellClipContext(rootObject, localPlanes) {
    const worldPlanes = localPlanes.map(p => p.clone());
    // Płaszczyzny widoku per kawałek (2 — tyle daje _buildShellSplitDefs), pisane w miejscu.
    const ctx = { localPlanes, worldPlanes, viewPlanes: [new THREE.Vector4(), new THREE.Vector4()] };
    const nodes = _getShellClipNodes();
    rootObject.traverse(child => {
        if (!child.isMesh) return;
        child.frustumCulled = false;
        child.userData.__shellClip = ctx;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
            if (!mat) continue;
            // Klon materiału kawałka (_cloneShellHierarchy) — wbudowany: NodeLibrary kopiuje
            // pola na materiał węzłowy (wzór applySunShadowToBuiltinMaterial, zadanie 03).
            mat.maskNode = nodes.mask;
            mat.maskShadowNode = nodes.shadowMask;
        }
    });
    return ctx;
}

function _updateShellClipContext(rootObject, clipCtx) {
    if (!rootObject || !clipCtx) return;
    rootObject.updateWorldMatrix(true, false);
    TMP_SHELL_NORMAL_MATRIX.getNormalMatrix(rootObject.matrixWorld);
    for (let i = 0; i < clipCtx.localPlanes.length; i++) {
        clipCtx.worldPlanes[i].copy(clipCtx.localPlanes[i]).applyMatrix4(rootObject.matrixWorld, TMP_SHELL_NORMAL_MATRIX);
    }
}

function _spawnShellSplit(rootObject, opts, worldTime, baseVelocity = null, baseAngular = null, splitPlan = null) {
    const plan = splitPlan || _prepareShellSplit(rootObject, opts);
    if (!plan) return false;
    const { shellRadius, pieceCount, defs } = plan;

    const origin = _meshWorldPos(rootObject);
    if (!plan.burstSpawned) {
        _spawnShellSplitBursts(rootObject, defs, opts, shellRadius);
    }
    let spawnedPieces = 0;
    for (let i = 0; i < defs.length; i++) {
        const def = defs[i];
        const pieceRoot = _cloneShellHierarchy(rootObject);
        pieceRoot.name = `${rootObject.name || 'shell'}__piece${i}`;
        pieceRoot.userData.destructionOwned = true;
        pieceRoot.userData.destructionPreset = opts.preset || rootObject.userData?.destructionPreset || 'default';
        _scene.add(pieceRoot);

        const clipCtx = _createShellClipContext(pieceRoot, def.localPlanes);
        _updateShellClipContext(pieceRoot, clipCtx);

        TMP_SHELL_DIR.copy(def.dir).applyQuaternion(pieceRoot.quaternion).normalize();
        const breakupOrigin = origin.clone().addScaledVector(TMP_SHELL_DIR, shellRadius * 0.18);
        const pieceVel = (baseVelocity ? baseVelocity.clone() : new THREE.Vector3())
            .multiplyScalar(0.88)
            .addScaledVector(TMP_SHELL_DIR, (opts.shellPieceKick ?? 42) * (0.92 + i * 0.08));
        pieceVel.z += (fxRandom.next() - 0.5) * (opts.shellPieceKick ?? 42) * 0.018;

        const pieceAng = (baseAngular ? baseAngular.clone() : new THREE.Vector3()).multiplyScalar(0.38);
        const shellSpin = opts.shellPieceSpin ?? 0.18;
        pieceAng.x += (fxRandom.next() - 0.5) * shellSpin;
        pieceAng.y += (fxRandom.next() - 0.5) * shellSpin;
        pieceAng.z += (fxRandom.next() - 0.5) * shellSpin;

        const pieceOpts = {
            ...opts,
            shellSplitEnabled: false,
            clipPlanes: clipCtx.worldPlanes,
            onMotion: () => _updateShellClipContext(pieceRoot, clipCtx),
            delayedShatter: opts.shellPieceShatterDelay ?? THREE.MathUtils.clamp(5.2 + shellRadius * 0.010, 5.8, 11.5),
            drag: opts.shellPieceDrag ?? 0.99855,
            angularDrag: opts.shellPieceAngularDrag ?? 0.9978,
            launchRamp: opts.shellPieceLaunchRamp ?? 0.14,
            rotationDelay: opts.shellPieceRotationDelay ?? THREE.MathUtils.clamp(2.4 + shellRadius * 0.0035, 2.6, 4.8),
            maxRotationBeforeShatter: opts.shellPieceMaxRotation ?? 0.16,
            preShatterBursts: opts.shellPieceBursts ?? Math.max(4, Math.min(7, 3 + Math.round(pieceCount * 0.75))),
            preShatterWindow: opts.shellPieceBurstWindow ?? THREE.MathUtils.clamp(3.0 + shellRadius * 0.0045, 3.4, 6.4),
            preBurstSize: opts.shellPieceBurstSize ?? 14,
            preBurstRadius: opts.shellPieceBurstRadius ?? 10,
            preBurstImpulse: opts.shellPieceBurstImpulse ?? 10,
            preBurstAngularKick: opts.shellPieceBurstAngularKick ?? 0.018,
            maxCarrierSpeed: opts.shellPieceMaxSpeed ?? 150,
            shardScale: (opts.shardScale ?? DESTRUCTION_CONFIG.shardScale) * 0.84,
            shardLifetime: opts.shellPieceShardLifetime ?? Math.max(7.5, (opts.shardLifetime ?? DESTRUCTION_CONFIG.shardLifetime) * 1.45),
            emissiveShardRatio: opts.shellPieceEmissiveShardRatio ?? opts.emissiveShardRatio ?? DESTRUCTION_CONFIG.emissiveShardRatio,
            shardDrag: opts.shellPieceShardDrag ?? 0.9972,
            shardAngularDrag: opts.shellPieceShardAngularDrag ?? 0.9961,
            shardFadeStartMul: opts.shellPieceShardFadeStartMul ?? 0.84,
            driftMul: opts.shellPieceDriftMul ?? 1.16,
            detachOrigin: origin.clone(),
            breakupOrigin,
            preset: opts.preset || rootObject.userData?.destructionPreset || 'default',
        };

        _dismantling.push(new DismantleSection(pieceRoot, pieceVel, pieceAng, _scene, pieceOpts));
        _spawnDetachBurst(pieceRoot, { ...opts, preBurstSize: pieceOpts.preBurstSize, preBurstRadius: pieceOpts.preBurstRadius }, i, defs.length);
        spawnedPieces++;
    }

    rootObject.visible = false;
    if (rootObject.parent) rootObject.parent.remove(rootObject);
    return spawnedPieces > 0;
}

function _applyShatterToHierarchy(rootObject, opts, worldTime) {
    let meshCount = 0;
    rootObject.traverse(child => {
        if (!child.isMesh) return;
        meshCount++;
        _shatterSingle(child, { ...opts, __skipCleanup: true }, worldTime);
    });
    if (meshCount > 0) {
        const expiry = worldTime + (opts.debrisLifetime ?? DESTRUCTION_CONFIG.debrisLifetime) + 2;
        _debrisMgr.register(rootObject, _scene, expiry);
    }
}

function _hasShardSpawnData(rootObject) {
    let found = false;
    rootObject.traverse(child => {
        if (found || !child.isMesh) return;
        const data = child.geometry?.__shardSpawnData;
        if (data?.count > 0) found = true;
    });
    return found;
}

function _shouldUsePanelHybrid(rootObject, opts) {
    return (opts.debrisStyle === 'panelHybrid') && !!_panelShardMgr && _hasShardSpawnData(rootObject);
}

function _markDestructionOwned(rootObject, opts) {
    if (!rootObject) return;
    rootObject.userData = rootObject.userData || {};
    rootObject.userData.destructionOwned = true;
    if (opts?.preset) rootObject.userData.destructionPreset = opts.preset;
}

function _buildFinalShatterOpts(rootMesh, opts = {}) {
    if (!_isStationExplosionPreset(opts)) return opts;
    const radius = _estimateObjectWorldRadius(rootMesh);
    const baseFragmentDrift = Number.isFinite(opts.fragmentDrift)
        ? opts.fragmentDrift
        : (DESTRUCTION_PRESETS[opts.preset]?.fragmentDrift ?? DESTRUCTION_CONFIG.fragmentDrift);
    const baseShardLifetime = Number.isFinite(opts.shardLifetime)
        ? opts.shardLifetime
        : (DESTRUCTION_PRESETS[opts.preset]?.shardLifetime ?? DESTRUCTION_CONFIG.shardLifetime);

    return {
        ...opts,
        finalExplosionProfile: opts.finalExplosionProfile ?? 'final',
        fragmentDrift: Math.max(baseFragmentDrift, radius * 1.8),
        driftMul: opts.driftMul ?? (opts.preset === 'pirate' ? 1.85 : 1.65),
        shardLifetime: Math.max(baseShardLifetime * 1.45, 4.6 + radius * 0.004),
        shardScale: opts.shardScale ?? (opts.preset === 'pirate' ? 1.12 : 1.06),
        emissiveShardRatio: opts.emissiveShardRatio ?? (opts.preset === 'pirate' ? 0.18 : 0.28),
        sparks: Math.max(opts.sparks ?? 0, opts.preset === 'pirate' ? 2600 : 2200),
        flash: Math.max(opts.flash ?? 0, 1.15),
        shockwave: opts.shockwave ?? true,
        shockwaveAxisScale: opts.shockwaveAxisScale ?? { x: 1.0, y: 1.0, z: 0.16 },
        finalSecondaryBursts: opts.finalSecondaryBursts ?? Math.max(3, Math.min(6, 2 + Math.round(radius / 180))),
        finalSecondaryBurstSpread: opts.finalSecondaryBurstSpread ?? THREE.MathUtils.clamp(radius * 0.34, 80, 220),
        finalSecondaryBurstSizeMul: opts.finalSecondaryBurstSizeMul ?? 0.22,
        shockwaveScale: opts.shockwaveScale ?? Math.max(1200, radius * 4.5),
        shockwaveLife: opts.shockwaveLife ?? 2.0,
        shockwaveColor: opts.shockwaveColor ?? 0x77f0ff,
        finalModelRadius: opts.finalModelRadius ?? radius,
        finalScatterSize: opts.finalScatterSize ?? THREE.MathUtils.clamp(0.95 + radius * 0.0012, 1.0, 2.8),
    };
}

function _registerRootCleanup(rootObject, worldTime, opts, extra = 0.8) {
    const expiry = worldTime + (opts.shardLifetime ?? opts.debrisLifetime ?? DESTRUCTION_CONFIG.shardLifetime) + extra;
    _debrisMgr.register(rootObject, _scene, expiry);
}

function _cloneOwnedMaterial(mat) {
    if (!mat?.clone) return mat;
    const copy = mat.clone();
    if (copy.userData) delete copy.userData.__sharedTemplateAsset;
    return copy;
}

function _beginRootFade(rootObject, worldTime, opts) {
    const duration = Math.max(0.08, Math.min(0.12, opts.flashFadeDuration ?? 0.10));
    const flashColor = (opts.flashColor instanceof THREE.Color ? opts.flashColor : new THREE.Color(opts.flashColor ?? 0xffffff)).clone();
    const entries = [];
    rootObject.traverse(child => {
        if (!child.isMesh) return;
        // Kopia przy zapisie: stacje ze SkeletonUtils.clone współdzielą materiały
        // z szablonem GLB. Wygaszanie ich na miejscu (opacity → 0, transparent,
        // depthWrite off, emisja) zostawiało krycie 0 WSZYSTKIM stacjom z tego
        // samego modelu — także tworzonym później. Niszczony obiekt dostaje
        // własne klony; flaga zasobu szablonu nie przechodzi na klon (klon ma
        // zostać zwolniony razem z odłamkami).
        const originals = child.material;
        child.material = Array.isArray(child.material)
            ? child.material.map(_cloneOwnedMaterial)
            : _cloneOwnedMaterial(child.material);
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        // Port WebGPU: klon rzuca cień węzłami oryginału (bez budowy cienia w klatce rozpadu).
        const srcMats = Array.isArray(originals) ? originals : [originals];
        for (let i = 0; i < mats.length; i++) _shareShadowNodes(mats[i], srcMats[i]);
        const snapshots = [];
        for (const mat of mats) {
            if (!mat) continue;
            snapshots.push({
                mat,
                opacity: Number.isFinite(mat.opacity) ? mat.opacity : 1,
                transparent: !!mat.transparent,
                depthWrite: mat.depthWrite !== false,
                emissive: mat.emissive?.clone?.() ?? null,
                emissiveIntensity: Number.isFinite(mat.emissiveIntensity) ? mat.emissiveIntensity : 1,
            });
            mat.transparent = true;
            mat.depthWrite = false;
        }
        if (snapshots.length) entries.push({ snapshots });
    });

    if (entries.length) {
        _rootFades.push({
            root: rootObject,
            start: worldTime,
            end: worldTime + duration,
            flashColor,
            entries,
        });
    } else {
        _scheduleCallback(duration, () => {
            if (rootObject) rootObject.visible = false;
        });
    }
}

function _spawnPanelHybrid(rootObject, opts, worldTime, baseVelocity = null, baseAngular = null) {
    if (!_panelShardMgr) return false;
    _markDestructionOwned(rootObject, opts);
    const spawned = _panelShardMgr.spawnFromObject(rootObject, {
        preset: opts.preset || rootObject.userData?.destructionPreset || 'default',
        fragmentDrift: opts.fragmentDrift ?? DESTRUCTION_CONFIG.fragmentDrift,
        shardScale: opts.shardScale ?? DESTRUCTION_CONFIG.shardScale,
        shardLifetime: opts.shardLifetime ?? DESTRUCTION_CONFIG.shardLifetime,
        emissiveShardRatio: opts.emissiveShardRatio ?? DESTRUCTION_CONFIG.emissiveShardRatio,
        clipPlanes: opts.clipPlanes,
        baseVelocity,
        baseAngular,
        origin: opts.breakupOrigin ?? opts.origin,
        driftMul: opts.driftMul,
        gravity: opts.gravity ?? 0,
    });
    if (spawned <= 0) return false;
    _registerRootCleanup(rootObject, worldTime, opts);
    return true;
}

function _triggerHierarchyBreakup(rootObject, opts, worldTime, baseVelocity = null, baseAngular = null, splitPlan = null) {
    if (_spawnShellSplit(rootObject, opts, worldTime, baseVelocity, baseAngular, splitPlan)) {
        return true;
    }
    if (_shouldUsePanelHybrid(rootObject, opts)) {
        _markDestructionOwned(rootObject, opts);
        if (_spawnPanelHybrid(rootObject, opts, worldTime, baseVelocity, baseAngular)) {
            _spawnBreakupBurst(rootObject, opts, opts.clipPlanes ? 'shellFinal' : 'carrier');
            if (opts.clipPlanes || opts.instantHideOnBreakup) {
                rootObject.visible = false;
                if (rootObject.parent) rootObject.parent.remove(rootObject);
            } else {
                _beginRootFade(rootObject, worldTime, opts);
            }
            return true;
        }
    }
    _applyShatterToHierarchy(rootObject, opts, worldTime);
    return false;
}

// ── Public API ────────────────────────────────────────────────────────────────
export const Destruction3D = {

    /**
     * Must be called once before using any other method.
     * @param {object} cfg
     * @param {THREE.Scene}  cfg.scene
     * @param {Function}     [cfg.reactorFactory]   createExplosionFactory(Core3D) — spawn({ x, y, size, profile }) uruchamia wybuch
     * @param {object}       [cfg.shockwaveManager] Shockwave3DManager instance
     * @param {object}       [cfg.stationEffects] station destruction effects manager
     */
    init({ scene, reactorFactory = null, shockwaveManager = null, stationEffects = null }) {
        _scene          = scene;
        _reactorFactory = reactorFactory;
        _shockwaveMgr   = shockwaveManager;
        _stationEffects = stationEffects;
        if (_panelShardMgr?.disposeAll) _panelShardMgr.disposeAll();
        _panelShardMgr  = scene ? new PanelShardManager(scene) : null;
    },

    /**
     * Pre-bake all meshes in a hierarchy (call after loading GLB models).
     * Amortises bake cost — no visible lag at destruction time.
     */
    prebake(rootObject3D) {
        bakeShatterMesh(rootObject3D);
        // Port WebGPU: programy rozpadu tej bryły (trójkąty, implozja, wygaszenie, kawałki — pass sceny
        // i pass mapy cienia) do rejestru rozgrzewki teraz, nie w klatce rozpadu (szablony stacji: na
        // ekranie ładowania — flush() czeka na pipeline'y).
        _prewarmForRoot(rootObject3D);
    },

    // ── Tier 1: GPU Shatter ────────────────────────────────────────────────

    /**
     * Shatter a mesh (or Group/Object3D with Mesh children).
     *
     * @param {THREE.Object3D} rootMesh
     * @param {object} opts
     * @param {number}   [opts.duration]
     * @param {number}   [opts.debrisLifetime]
     * @param {number}   [opts.fragmentDrift]
     * @param {number}   [opts.spin]
     * @param {number}   [opts.shrink]
     * @param {number}   [opts.heatGlow]
     * @param {number}   [opts.gravity]
     * @param {number}   [opts.flash]
     * @param {THREE.Color} [opts.flashColor]
     * @param {number}   [opts.sparks]
     * @param {boolean}  [opts.shockwave]
     * @param {string}   [opts.preset]     'pirate'|'civilian'|'ring'
     * @param {Function} [opts.onImpactStart]   t=0.0
     * @param {Function} [opts.onShatterPeak]   t=duration*0.30
     * @param {Function} [opts.onCollapseEnd]   t=duration
     * @param {Function} [opts.onSettle]        t=duration*1.5
     * @param {string}   [opts.mode]  'auto'|'shatter'|'implode'
     */
    shatter(rootMesh, opts = {}) {
        if (!_scene) { console.warn('Destruction3D: call init() first'); return; }

        // Merge preset
        const preset = opts.preset ? (DESTRUCTION_PRESETS[opts.preset] ?? {}) : {};
        opts = { ...preset, ...opts };
        opts = _buildFinalShatterOpts(rootMesh, opts);

        // LOD / burst guard
        const now = _worldTime;
        if (now > _burstWindowEnd) {
            _burstCount    = 0;
            _burstWindowEnd = now + BURST_WINDOW;
        }
        _burstCount++;

        const forceImplode = _burstCount > BURST_LIMIT || opts.mode === 'implode';
        if (forceImplode || opts.mode === 'implode') {
            this._implodeSingle(rootMesh, opts);
            return;
        }

        // --- T1 Shatter ---
        const worldPos = _meshWorldPos(rootMesh);
        _markDestructionOwned(rootMesh, opts);

        if (_shouldUsePanelHybrid(rootMesh, opts)) {
            if (_spawnPanelHybrid(rootMesh, opts, now)) {
                _beginRootFade(rootMesh, now, opts);
                this._spawnVFX(worldPos, opts);

                const dur = opts.duration ?? DESTRUCTION_CONFIG.duration;
                opts.onImpactStart?.();
                _scheduleCallback(dur * 0.30, () => opts.onShatterPeak?.());
                _scheduleCallback(dur,        () => opts.onCollapseEnd?.());
                _scheduleCallback(dur * 1.5,  () => opts.onSettle?.());

                this.emit('shatterStart', { mesh: rootMesh, worldTime: now });
                return;
            }
        }

        // Shatter every Mesh descendant under one cleanup root
        _applyShatterToHierarchy(rootMesh, opts, now);

        // VFX
        this._spawnVFX(worldPos, opts);

        // Audio callbacks
        const dur = opts.duration ?? DESTRUCTION_CONFIG.duration;
        opts.onImpactStart?.();
        _scheduleCallback(dur * 0.30, () => opts.onShatterPeak?.());
        _scheduleCallback(dur,        () => opts.onCollapseEnd?.());
        _scheduleCallback(dur * 1.5,  () => opts.onSettle?.());

        this.emit('shatterStart', { mesh: rootMesh, worldTime: now });
    },

    // ── Tier 2: Hierarchical Dismantle ────────────────────────────────────

    /**
     * Detach a named section of a station and throw it outward, then shatter.
     *
     * @param {THREE.Object3D} stationRoot
     * @param {string}         sectionName  Name of child object to detach
     * @param {object} opts
     * @param {number[]}  [opts.detachVelocity]   [vx, vy, vz] initial velocity
     * @param {number}    [opts.spin]              tumble rate rad/s
     * @param {number}    [opts.delayedShatter]    seconds until section shatters (default 1.0)
     * @param {Function}  [opts.onDetach]          fires immediately on detach
     * @param {Function}  [opts.onCollapseEnd]     fires when section shatters
     */
    dismantleSection(stationRoot, sectionName, opts = {}) {
        if (!_scene) { console.warn('Destruction3D: call init() first'); return; }

        // Find section by name in hierarchy
        let section = null;
        stationRoot.traverse(child => {
            if (!section && child.name === sectionName) section = child;
        });
        if (!section) {
            console.warn(`Destruction3D.dismantleSection: "${sectionName}" not found in`, stationRoot.name);
            return;
        }

        // Detach to centered pivot so rotation doesn't orbit around an off-center origin.
        const detachedRoot = _detachWithCenteredPivot(section);
        const sectionRadius = _estimateObjectWorldRadius(detachedRoot);

        const stationCenter = new THREE.Vector3();
        stationRoot.getWorldPosition(stationCenter);
        const detachedCenter = _meshWorldPos(detachedRoot);

        const baseSpeed = opts.velocity ?? 115;
        const vel = Array.isArray(opts.detachVelocity)
            ? new THREE.Vector3(opts.detachVelocity[0] ?? 0, opts.detachVelocity[1] ?? 0, opts.detachVelocity[2] ?? 0)
            : _computePlanarDetachVelocity(detachedCenter, stationCenter, baseSpeed, 0.10);
        vel.z += (fxRandom.next() - 0.5) * baseSpeed * 0.006;

        const spinRate = opts.spin ?? 0.12;
        const angVel = new THREE.Vector3(
            (fxRandom.next() - 0.5) * spinRate,
            (fxRandom.next() - 0.5) * spinRate,
            (fxRandom.next() - 0.5) * spinRate
        );

        const ds = new DismantleSection(detachedRoot, vel, angVel, _scene, {
            ...opts,
            debrisStyle: opts.debrisStyle ?? 'panelHybrid',
            preset: opts.preset ?? stationRoot.userData?.destructionPreset ?? 'default',
            shardScale: opts.shardScale ?? DESTRUCTION_CONFIG.shardScale,
            shardLifetime: opts.shardLifetime ?? DESTRUCTION_CONFIG.shardLifetime,
            emissiveShardRatio: opts.emissiveShardRatio ?? DESTRUCTION_CONFIG.emissiveShardRatio,
            delayedShatter: opts.delayedShatter ?? THREE.MathUtils.clamp(6.4 + sectionRadius * 0.006, 6.8, 10.5),
            drag: opts.drag ?? 0.99845,
            angularDrag: opts.angularDrag ?? 0.9977,
            launchRamp: opts.launchRamp ?? 0.24,
            rotationDelay: opts.rotationDelay ?? THREE.MathUtils.clamp(3.1 + sectionRadius * 0.0024, 3.2, 5.2),
            maxRotationBeforeShatter: opts.maxRotationBeforeShatter ?? 0.10,
            staggerWindow: opts.staggerWindow ?? 0.65,
            burstStrength: opts.burstStrength ?? 0.78,
            burstPulses: opts.burstPulses ?? 0,
            preShatterBursts: opts.preShatterBursts ?? Math.max(4, Math.min(7, 3 + Math.round(sectionRadius / 220))),
            preShatterWindow: opts.preShatterWindow ?? THREE.MathUtils.clamp(4.0 + sectionRadius * 0.0038, 4.4, 7.4),
            preBurstSize: opts.preBurstSize ?? 16,
            preBurstRadius: opts.preBurstRadius ?? 14,
            preBurstImpulse: opts.preBurstImpulse ?? 12,
            preBurstAngularKick: opts.preBurstAngularKick ?? 0.026,
            maxCarrierSpeed: opts.maxCarrierSpeed ?? 190,
            detachOrigin: opts.detachOrigin ?? stationCenter.clone(),
            shellSplitEnabled: opts.shellSplitEnabled ?? true,
            preSplitFuse: opts.preSplitFuse ?? THREE.MathUtils.clamp(2.8 + sectionRadius * 0.0032, 3.0, 6.0),
            shellSplitBurstSpacing: opts.shellSplitBurstSpacing ?? THREE.MathUtils.clamp(0.75 + sectionRadius * 0.0008, 0.8, 1.35),
            shellPieceKick: opts.shellPieceKick ?? 28,
            shellPieceShatterDelay: opts.shellPieceShatterDelay ?? THREE.MathUtils.clamp(5.4 + sectionRadius * 0.007, 5.8, 10.5),
            shellPieceBursts: opts.shellPieceBursts ?? 4,
            onCollapseEnd: () => opts.onCollapseEnd?.(),
        });
        _dismantling.push(ds);

        this.emit('dismantleSection', { section: detachedRoot, sectionName, worldTime: _worldTime });
    },

    // ── Progressive Damage Chunk Detachment ───────────────────────────────

    /**
     * Detach a random mesh chunk from a station at a damage threshold.
     * Prefers small/peripheral meshes so the main hull stays visible longest.
     * Chunk flies away under fake physics, then shatters via GPU shader.
     *
     * @param {THREE.Object3D} stationRoot  Station root object
     * @param {object} [opts]
     * @param {number} [opts.velocity=420]    Initial outward speed (world units/s)
     * @param {number} [opts.shatterDelay=0.65] Seconds of flight before chunk shatters
     */
    detachChunk(stationRoot, opts = {}) {
        if (!_scene || !stationRoot) return;

        // ── 1. Collect non-detached mesh descendants ──────────────────────
        const candidates = [];
        stationRoot.traverse(child => {
            if (!child.isMesh || child.__detached || !child.geometry) return;
            if (!child.geometry.boundingSphere) child.geometry.computeBoundingSphere();
            const r = child.geometry.boundingSphere?.radius ?? 1;
            candidates.push({ mesh: child, r });
        });
        if (!candidates.length) return;

        // ── 2. Prefer small/peripheral meshes (details, not hull) ─────────
        candidates.sort((a, b) => a.r - b.r);
        // Drop the single largest (main hull) from the pool unless it's the only option
        const pool = candidates.length > 1 ? candidates.slice(0, -1) : candidates;
        // Pick randomly from the smaller half so tiny detail pieces go first
        const halfLen = Math.max(1, Math.ceil(pool.length * 0.6));
        const pick    = pool[Math.floor(fxRandom.next() * halfLen)];
        const mesh    = pick.mesh;
        mesh.__detached = true;

        // ── 3. Capture world transform before detaching ───────────────────
        mesh.updateWorldMatrix(true, false);
        const worldPos   = new THREE.Vector3();
        const worldQuat  = new THREE.Quaternion();
        const worldScale = new THREE.Vector3();
        mesh.matrixWorld.decompose(worldPos, worldQuat, worldScale);

        mesh.removeFromParent();
        mesh.position.copy(worldPos);
        mesh.quaternion.copy(worldQuat);
        mesh.scale.copy(worldScale);
        _scene.add(mesh);
        const detachedRoot = _detachWithCenteredPivot(mesh);
        const detachedCenter = _meshWorldPos(detachedRoot);
        const chunkRadius = _estimateObjectWorldRadius(detachedRoot);

        // ── 4. Velocity: outward from station centre + upward bias ────────
        const stationCenter = new THREE.Vector3();
        stationRoot.getWorldPosition(stationCenter);
        const baseSpeed = (opts.velocity ?? 125) * (0.75 + fxRandom.next() * 0.35);
        const vel = _computePlanarDetachVelocity(detachedCenter, stationCenter, baseSpeed, 0.12);
        vel.z += (fxRandom.next() - 0.5) * baseSpeed * 0.008;

        const spinRate = 0.08 + fxRandom.next() * 0.10;
        const angVel = new THREE.Vector3(
            (fxRandom.next() - 0.5) * spinRate,
            (fxRandom.next() - 0.5) * spinRate,
            (fxRandom.next() - 0.5) * spinRate
        );

        const shatterDelay = opts.shatterDelay ?? THREE.MathUtils.clamp(6.2 + chunkRadius * 0.0075, 6.8, 12.0);

        // Normalize fragmentDrift so world-space displacement stays meaningfully
        // outside the source hull, even for large station chunks.
        // regardless of model geometry scale (worldScale already captured above).
        const modelScale = Math.max(0.001, worldScale.x);
        const targetWorldDrift = 460;
        const normalizedDrift  = targetWorldDrift / modelScale;

        // ── 5. Hand off to DismantleSection fake physics ──────────────────
        // After shatterDelay, the chunk shatters via GPU shader
        const ds = new DismantleSection(detachedRoot, vel, angVel, _scene, {
            debrisStyle: opts.debrisStyle ?? 'panelHybrid',
            preset: opts.preset ?? stationRoot.userData?.destructionPreset ?? 'default',
            delayedShatter: shatterDelay,
            // Chunk shatter opts — quicker, tighter than full station collapse
            duration:       opts.duration ?? 2.2,
            debrisLifetime: opts.debrisLifetime ?? 22,
            fragmentDrift:  normalizedDrift,
            spin:           5.0,
            heatGlow:       0.5,
            shrink:         0.55,
            staggerWindow:  opts.staggerWindow ?? 1.25,
            burstStrength:  0.95,
            burstPulses:    0,
            preShatterBursts: opts.preShatterBursts ?? Math.max(4, Math.min(7, 3 + Math.round(chunkRadius / 220))),
            preShatterWindow: opts.preShatterWindow ?? THREE.MathUtils.clamp(4.0 + chunkRadius * 0.0038, 4.4, 7.4),
            preBurstSize:   18,
            preBurstRadius: 14,
            preBurstImpulse: opts.preBurstImpulse ?? 12,
            preBurstAngularKick: opts.preBurstAngularKick ?? 0.026,
            shardScale:     opts.shardScale ?? 1.06,
            shardLifetime:  opts.shardLifetime ?? 8.5,
            emissiveShardRatio: opts.emissiveShardRatio ?? 0.18,
            drag:           opts.drag ?? 0.99845,
            angularDrag:    opts.angularDrag ?? 0.9977,
            launchRamp:     opts.launchRamp ?? 0.24,
            rotationDelay:  opts.rotationDelay ?? THREE.MathUtils.clamp(3.1 + chunkRadius * 0.0024, 3.2, 5.2),
            maxRotationBeforeShatter: opts.maxRotationBeforeShatter ?? 0.10,
            maxCarrierSpeed: opts.maxCarrierSpeed ?? 190,
            detachOrigin:   stationCenter.clone(),
            shellSplitEnabled: opts.shellSplitEnabled ?? true,
            preSplitFuse: opts.preSplitFuse ?? THREE.MathUtils.clamp(2.8 + chunkRadius * 0.0032, 3.0, 6.0),
            shellSplitBurstSpacing: opts.shellSplitBurstSpacing ?? THREE.MathUtils.clamp(0.75 + chunkRadius * 0.0008, 0.8, 1.35),
            shellPieceKick: opts.shellPieceKick ?? 28,
            shellPieceShatterDelay: opts.shellPieceShatterDelay ?? THREE.MathUtils.clamp(5.4 + chunkRadius * 0.007, 5.8, 10.5),
            shellPieceBursts: opts.shellPieceBursts ?? Math.max(4, Math.min(7, 3 + Math.round(chunkRadius / 260))),
            shellPieceBurstWindow: opts.shellPieceBurstWindow ?? THREE.MathUtils.clamp(3.0 + chunkRadius * 0.0045, 3.4, 6.4),
        });
        _dismantling.push(ds);

        // ── 6. Small spark burst at the breakaway point ───────────────────
        const burstWorldPos = _computeBurstWorldPos(detachedRoot, { ...opts, detachOrigin: stationCenter }, 0.3);
        _spawnBurstAtWorldPos(
            burstWorldPos,
            chunkRadius,
            {
                ...opts,
                preset: opts.preset ?? stationRoot.userData?.destructionPreset ?? 'default',
                chainBurstCount: opts.detachChainBurstCount ?? 4,
                chainBurstDuration: opts.detachChainBurstDuration ?? 1.35,
                chainBurstRadius: opts.detachChainBurstRadius ?? THREE.MathUtils.clamp(chunkRadius * 0.22, 70, 180),
                chainBurstSize: opts.detachChainBurstSize ?? THREE.MathUtils.clamp(0.55 + chunkRadius * 0.002, 0.7, 1.45),
                breakupBurstSize: opts.detachBurstSize ?? (18 + fxRandom.next() * 18),
            },
            'carrier',
            0.3
        );

        this.emit('chunkDetached', { mesh: detachedRoot, worldPos: detachedCenter, worldTime: _worldTime });
    },

    // ── Tier 3: Mass Implosion ─────────────────────────────────────────────

    /**
     * Implode multiple meshes with staggered timing (no debris, LOD).
     * @param {THREE.Object3D[]} meshes
     * @param {object} opts
     * @param {number}  [opts.staggerMs]       ms between each explosion (default 80)
     * @param {boolean} [opts.sharedShockwave] one big shockwave instead of N small ones
     */
    implodeMass(meshes, opts = {}) {
        if (!_scene) { console.warn('Destruction3D: call init() first'); return; }

        const staggerS = (opts.staggerMs ?? 80) / 1000;
        const center   = new THREE.Vector3();
        for (const m of meshes) center.add(_meshWorldPos(m));
        center.divideScalar(Math.max(1, meshes.length));

        meshes.forEach((mesh, idx) => {
            const delay = idx * staggerS;
            _scheduleCallback(delay, () => {
                this._implodeSingle(mesh, opts);
            });
        });

        if (opts.sharedShockwave !== false && _shockwaveMgr) {
            _shockwaveMgr.spawn(center.x, center.y, center.z, meshes.length * 800, 2.0, 0x55ffff);
        }

        this.emit('implodeMass', { count: meshes.length, worldTime: _worldTime });
    },

    // ── Update loop ────────────────────────────────────────────────────────

    /**
     * Call once per frame from the main render loop.
     * @param {number} worldTime   current world time in seconds
     * @param {number} dt          frame delta time in seconds
     */
    update(worldTime, dt = 0.016) {
        _worldTime = worldTime;
        if (_shadowWarmPending.length || _shadowFallbackQueue.length) _stepShadowWarm();

        // Update uTime on tracked shatter meshes (O(active) not O(all scene objects))
        for (const mesh of _shatterMeshes) {
            if (!mesh.parent) {
                _shatterMeshes.delete(mesh);  // already removed from scene
                continue;
            }
            if (mesh.material?.uniforms?.uTime) {
                mesh.material.uniforms.uTime.value = worldTime;
            }
        }

        // Debris cleanup
        _debrisMgr.update(worldTime);

        if (_panelShardMgr) {
            _panelShardMgr.update(dt);
        }
        if (_stationEffects?.update) {
            _stationEffects.update(dt);
        }

        // Dismantle fake physics
        for (let i = _dismantling.length - 1; i >= 0; i--) {
            const ds = _dismantling[i];
            ds.update(dt);
            if (ds.age > (ds.opts.delayedShatter ?? 0.8) + (ds.opts.debrisLifetime ?? 60) + 2) {
                _dismantling.splice(i, 1);
            }
        }

        // Pending callbacks
        for (let i = _pendingCallbacks.length - 1; i >= 0; i--) {
            const cb = _pendingCallbacks[i];
            if (worldTime >= cb.time) {
                cb.fn();
                _pendingCallbacks.splice(i, 1);
            }
        }

        for (let i = _rootFades.length - 1; i >= 0; i--) {
            const fade = _rootFades[i];
            if (!fade.root || !fade.root.parent) {
                _rootFades.splice(i, 1);
                continue;
            }
            const t = Math.max(0, Math.min(1, (worldTime - fade.start) / Math.max(0.001, fade.end - fade.start)));
            const inv = 1.0 - t;
            for (const entry of fade.entries) {
                for (const snap of entry.snapshots) {
                    const mat = snap.mat;
                    mat.opacity = snap.opacity * inv;
                    if (snap.emissive) {
                        mat.emissive.copy(snap.emissive).lerp(fade.flashColor, inv * 0.55);
                        mat.emissiveIntensity = snap.emissiveIntensity + inv * 1.3;
                    }
                }
            }
            if (t >= 1.0) {
                fade.root.visible = false;
                _rootFades.splice(i, 1);
            }
        }
    },

    // ── EventEmitter ──────────────────────────────────────────────────────

    /**
     * Subscribe to destruction events.
     * Events: 'shatterStart' | 'dismantleSection' | 'implodeMass' | 'collapseEnd'
     */
    on(event, fn) {
        if (!_listeners.has(event)) _listeners.set(event, []);
        _listeners.get(event).push(fn);
    },

    off(event, fn) {
        const arr = _listeners.get(event);
        if (!arr) return;
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
    },

    emit(event, data) {
        for (const fn of (_listeners.get(event) ?? [])) fn(data);
    },

    // ── Internal VFX helpers ───────────────────────────────────────────────

    _spawnVFX(worldPos, opts) {
        const flash  = opts.flash    ?? DESTRUCTION_CONFIG.flash;
        const sparks = opts.sparks   ?? DESTRUCTION_CONFIG.sparks;
        const doShock = opts.shockwave ?? DESTRUCTION_CONFIG.shockwave;
        const overlayY = -worldPos.y;
        const reactorProfile = opts.finalExplosionProfile
            ?? (_isStationExplosionPreset(opts) ? 'final' : 'capital');
        const shockwaveOpts = opts.shockwaveAxisScale
            ? { axisScale: opts.shockwaveAxisScale }
            : ((opts.preset === 'civilian' || opts.preset === 'pirate')
                ? { axisScale: { x: 1.0, y: 1.0, z: 0.16 } }
                : null);
        const stationFinalHandled = _spawnStationEffectAtWorldPos(
            worldPos,
            opts.finalModelRadius ?? opts.shockwaveScale ?? 600,
            opts,
            'final',
            1.0
        );

        // Sparks via reactorFactory
        if (!stationFinalHandled && _reactorFactory && sparks > 0) {
            const size = Math.sqrt(sparks) * 6;
            // Wybuch reaktora w scenie Core3D (zadanie 20): fabryka sama go uruchamia i prowadzi
            // (krok klatki efektów), dawniej efekt trzeba było oddać tickowi overlaya.
            _reactorFactory({
                x:       worldPos.x,
                y:       overlayY,
                z:       _blastZ(worldPos.z),
                size,
                profile: reactorProfile,
            });

            if (reactorProfile === 'final') {
                const secondaryBursts = Math.max(0, opts.finalSecondaryBursts ?? 0);
                const spread = Math.max(40, opts.finalSecondaryBurstSpread ?? 120);
                const burstSize = size * Math.max(0.08, opts.finalSecondaryBurstSizeMul ?? 0.22);
                for (let i = 0; i < secondaryBursts; i++) {
                    const angle = (Math.PI * 2 * i) / Math.max(1, secondaryBursts) + fxRandom.next() * 0.35;
                    const radius = spread * (0.72 + fxRandom.next() * 0.4);
                    _scheduleCallback(0.06 + i * 0.05, () => {
                        _reactorFactory({
                            x: worldPos.x + Math.cos(angle) * radius,
                            y: overlayY + Math.sin(angle) * radius,
                            z: _blastZ(worldPos.z),
                            size: burstSize * (0.9 + fxRandom.next() * 0.35),
                            profile: 'chain',
                        });
                    });
                }
            }
        }

        // Shockwave
        if (doShock && _shockwaveMgr) {
            _shockwaveMgr.spawn(
                worldPos.x,
                worldPos.y,
                worldPos.z,
                opts.shockwaveScale ?? 1200,
                opts.shockwaveLife ?? 1.8,
                opts.shockwaveColor ?? 0x55ffff,
                shockwaveOpts
            );
        }

        // Flash: inject into global PP uniform if available
        if (flash > 0 && typeof window !== 'undefined' && window.__ppFlash !== undefined) {
            window.__ppFlash = Math.max(window.__ppFlash ?? 0, flash);
        }
    },

    _implodeSingle(mesh, opts) {
        const worldPos = _meshWorldPos(mesh);
        const dur = opts.implodeDuration ?? DESTRUCTION_CONFIG.implodeDuration;
        _markDestructionOwned(mesh, opts);

        mesh.traverse(child => {
            if (!child.isMesh) return;
            const col = (child.material?.color) ?? new THREE.Color(0.6, 0.65, 0.7);
            child.__originalMaterial = child.material;
            // Materiał TSL na wspólnym grafie (shatterMaterial.js) — przezroczysty, bez zapisu głębi.
            child.material = createImplodeMaterial({ startTime: _worldTime, duration: dur, color: col });
            _shatterMeshes.add(child);   // track for uTime updates
        });

        const expiry = _worldTime + dur + 0.5;
        _debrisMgr.register(mesh, _scene, expiry);
        this._spawnVFX(worldPos, { ...opts, sparks: Math.min(opts.sparks ?? 250, 250) });

        this.emit('shatterStart', { mesh, worldTime: _worldTime });
    },

    /** Update all implode material uTime uniforms (called from main update). */
    _updateImplodeUniforms(worldTime) {
        // Handled in general traverse above
    },

    // ── Utilities ─────────────────────────────────────────────────────────

    /**
     * Mark a station mesh for destruction on death. Call once per station model load.
     * Pre-bakes geometry so no lag at actual destruction time.
     * @param {THREE.Object3D} rootMesh
     * @param {'pirate'|'civilian'|'ring'|'auto'} [tier]
     */
    markDestructible(rootMesh, tier = 'auto') {
        this.prebake(rootMesh);
        rootMesh.__destructionTier = tier;
    },

    /**
     * Dispose all active effects and clean up. Call on scene unload.
     */
    dispose() {
        _debrisMgr.disposeAll();
        if (_panelShardMgr?.disposeAll) _panelShardMgr.disposeAll();
        _stationEffects = null;
        _panelShardMgr = null;
        _shatterMeshes.clear();
        _dismantling.length     = 0;
        _rootFades.length       = 0;
        _pendingCallbacks.length = 0;
        _listeners.clear();
    },
};

// Eksport pomocników portu WebGPU do testów (bez GPU): cięcie kawałków skorupy, współdzielenie
// węzłów cienia klonów, rozgrzewka (klucze układu geometrii, trzymacze).
export const DESTRUCTION_TSL_INTERNALS = Object.freeze({
    shellClipViewPlane: _shellClipViewPlane,
    getShellClipNodes: _getShellClipNodes,
    createShellClipContext: _createShellClipContext,
    shareShadowNodes: _shareShadowNodes,
    geometryLayoutKey: _geometryLayoutKey,
    layoutGeometry: _layoutGeometry,
    fadeClone: _fadeClone,
    shellPieceClone: _shellPieceClone,
    cloneShellHierarchy: _cloneShellHierarchy,
    warmStats: () => ({ keys: _warmedKeys.size, holders: _warmHolders.length, shadowPending: _shadowWarmPending.length, shadowFallbackQueued: _shadowFallbackQueue.length }),
    queueShadowFallback: _queueShadowFallback,
    stepShadowWarm: _stepShadowWarm,
    materialSignature: _materialSignature,
});
