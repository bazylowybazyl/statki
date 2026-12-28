// Planety, słońce, mgławica i gwiazdy (warstwy 1 / 3 / 5 / 6). Materiały w TSL:
// planet3d.assets.tsl.js (port WebGPU, zadanie 05) — tu tylko obiekty, strojenie i aktualizacja.
import * as THREE from 'three/webgpu';
import { createCanvas2D, loadTexture, zwolnijPoWyslaniu } from './canvas2d.js';
import { RenderWorld } from '../render/renderWorld.js';
import { Fn, renderGroup, texture, uniform, uniformArray, uv, vec2 } from 'three/tsl';
import { Core3D } from './core3d.js';
import {
    STAR_PARALLAX_LAYERS,
    computeStarParallaxFactor,
    pickStarParallaxLayer,
    starZoomCompensation,
    advanceStarCamera,
    advanceStarCameraMid,
    starClockDt
} from './starParallax.js';
import { resolveRingPlanetWorldRadius } from './ringScale.js';
import { computeHaloRingLayout } from './haloRing/haloRingLayout.js';
import { applySunShadowToBuiltinMaterial } from './sunShadowMask.js';
import { pozycjaWzglOka, widocznoscSlonca3D } from './slonce/cienCial.js';
import { uniformsAdapter } from './tsl/uniformy.js';
import { WARP_STAR_CAMERA } from './warp/stars.js';
import { createSky3D, getSky3D, SKY3D_TUNE, SkySphere } from './sky3D.js';
import {
    WARP_WORLD_LENS, WARP_LENS_SHARED, WARP_LENS_EXTRA, newLensBody, warpLensAnchorSlot, writeLensAnchor, clearWarpLensAnchors,
    lensImageToWorld
} from './warp/worldLens.js';
import { cameraRoll, cameraTilt, cameraTiltFromSearch } from './viewRoll.js';
import { rulonActive, rulonForwardCpu, rulonBoostCpu } from './warp/rulon.js';
import { warpSkyBendCount } from './warp/skyBend.js';
import { resizeRenderTarget } from './renderTargetResize.js';
import { skyRegionBrightness, stepSkyRegion } from '../game/skyRegion.js';
import { createEarthBiteMesh, earthBiteUniforms, earthBiteVector, earthBiteCenterIn } from './earthBite3D.js';
import { EARTH_SPIN, earthSpinAxis, earthSpinBase, earthSpinQuaternion } from './earthSpin.js';
import { PLANET_MAPS, MOON_MAPS, SMALL_BODY_MAPS } from './planetMaps.js';
import { MOON_TUNE, JUPITER_MOONS_TUNE, moonGameNode, moonStartAngle, moonOrbitRadius, moonBodyRadius, moonTuneFor, moonOrbits, moonOrbitSpeed, moonPlaceInto } from './moonOrbit.js';
import { createMoonSurfaceMaterial, setMoonSunDirection, setMoonSunLight } from './moonSurface.tsl.js';
import { SMALL_BODY_SEGMENTS, displaceSmallBodyGeometry, loadSmallBodyShape } from './smallBodyShape.js';
import {
    STAR_PLANET_MASK_CAP,
    createStarGeometry,
    createStarMaterial,
    createNebulaMaterial,
    createPlanetSurfaceMaterial,
    createPlanetCloudMaterial,
    createPlanetAtmosphereMaterial,
    createRingAtmosphereMaterial,
    createSunMaterial,
    createSunCoronaMaterial,
    SUN_CORONA,
    createJupiterSurfaceMaterial,
    createSaturnSurfaceMaterial,
    odsunGlebie
} from './planet3d.assets.tsl.js';
import { JupiterAtmosphere } from './jupiterAtmosphere.js';
import { SaturnAtmosphere } from './saturnAtmosphere.js';
import { AtmosferaNeptuna } from './neptunAtmosfera.js';
import { createLodowyMaterial } from './lodowyOlbrzym.tsl.js';
import { UranAtmosfera } from './uranAtmosfera.js';
import { chmuryWenus } from './wenusLot/chmuryWenus.js';
import { chmuryMarsa } from './marsLot/chmuryMarsa.js';
import { materialZRegul } from './planetaReguly/globZRegul.js';
import { mapyPlanet, krokMapPlanet, startMapPlanet } from './mapyPlanet.js';
import { daneOsi, kwaternionOsi } from './osPlanety.js';
import { osPierscieni, materialZCieniemPierscieni, wpiszCienPierscieni, RYSUJ_POWLOKE } from './pierscienie/planetaZPierscieniami.js';
import { nowyWpis, siatkiPrzyCiele, ulozGlebie, wpiszGlebie, zGlebiaCiala } from './glebiaCial.js';
import { starSunColors } from './starLook.js';
import { AtmosferaPlanety } from './atmosferaPlanet.js';
import { atmosferaPlanetyDane } from '../data/atmosferyPlanet.js';
import { SlonceNowe } from './slonce/slonceNowe.js';
import { przesuniecieSwiatla, RAMIE_SWIATLA, swiatloKadru, SWIATLO_SLONCA } from '../data/kierunekSwiatlaSlonca.js';
const _przesSwiatla = [0, 0, 0];

if (!RenderWorld.dev) window.Dev = {};
const PLANET_SIZE_MULTIPLIER = 4.5;

// Kamery 3D (src/game/game3D.js — sam widok, 2026-09-30): planety zostają na swoich miejscach (tło z paralaksą
// pod płaszczyzną, planety ringów w płaszczyźnie), a kadr liczy się kulą w stożku kamery perspektywy —
// kamera pościgowa patrzy do horyzontu, prostokąt widoku z góry chowałby widoczne planety. Płaska mgławica
// i gwiazdy tła w kamerze 3D ustępują sferze nieba (sky3D.js).
const _bodyFrustum = new THREE.Frustum();
const _bodyFrustumMatrix = new THREE.Matrix4();
const _bodySphere = new THREE.Sphere();
let _bodyFrustumFrame = -1;

function isSphereInFreeCamera(x, y, z, r) {
    const cam = Core3D.cameraPersp;
    if (!cam) return true;
    const frame = Core3D.renderer?.info?.frame ?? 0;
    if (frame !== _bodyFrustumFrame) {
        _bodyFrustumFrame = frame;
        cam.updateMatrixWorld(true);
        _bodyFrustumMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        _bodyFrustum.setFromProjectionMatrix(_bodyFrustumMatrix);
    }
    _bodySphere.center.set(x, y, z);
    _bodySphere.radius = r;
    return _bodyFrustum.intersectsSphere(_bodySphere);
}
// Planety z ringiem „Halo” (src/game/haloRingPlanets.js): rysowane w passie
// ortho przy ringu, w promieniu świata z ringScale.js. Jowisz od Z6 (2026-09-26).
const RING_PLANET_NAMES = new Set(['earth', 'mars', 'jupiter']);
const RING_PLANET_VISUAL_Z = 0;
// The old tuning expanded the atmosphere shell to 121% of the planet radius.
// At ring scale its transparent sphere edge became a visible dotted arc.
const HALO_DEFAULTS = Object.freeze({ sizeMul: 0.985, coefMul: 1.08, coefAdd: 0.12, powerMul: 1.0, powerAdd: 1.5, sunMul: 1.0 });
const MOON_HALO_DEFAULTS = Object.freeze({ size: 1.075, coef: 0.52, power: 9.5, sunMul: 0.62 });
const SUN_SHADOW_TUNE = Object.freeze({ color: 0xffeedd, intensity: 1.45, mapSize: 4096, near: 1, far: 10000, lightHeight: 120000, offsetMin: 70000, frustumMul: 1.45, frustumPad: 560, frustumMin: 2800, frustumMax: 22000, bias: -0.0003, normalBias: 0.08 });
// Księżyce z bryłą (Luna, księżyce Jowisza): strojenie i MIEJSCE — src/3d/moonOrbit.js (węzły gry SYSTEM_MAP_MOONS,
// bez Math.random — etap W nowego warpa, 2026-10-25; czyste funkcje sprawdza tests/warpWorkerMirror.test.mjs).
const SATURN_VISUAL_RING = Object.freeze({
    innerRadius: 1.22,
    outerRadius: 1.77,
    thickness: 0.01,
    tiltDeg: -60,
    opacity: 1.0,
    wallOpacity: 0.46,
    faceEmissiveIntensity: 0.45,
    wallEmissiveIntensity: 0.24,
    uvRepeatX: 1.0,
    uvOffsetX: 0.0,
    uvRotate: 0.0,
    texture: 'assets/planety/solar/saturn/rings_alpha.png'
});
// SOCZEWKA ŚWIATA w skoku gracza (src/3d/warp/worldLens.js — demo „Nurt”, user 2026-10-07: „planety
// fajnie się zachowują: Mars rozlewany, rozciągany, finalna planeta pokazywana, a potem wlatuje”).
// Sterownik warpa (warpNurt.js) pisze WARP_WORLD_LENS, tu planety i księżyce stają w kadrze skoku:
// środek i promień z soczewki (px od środka kadru), pozycja grupy w głębokości passa ciała (płaszczyzna
// gry — 1 / zoom, tło z = −50 000 — perspektywa), obrót przelotu na bryle (płaski dysk poświaty limbu
// zostaje twarzą do kamery), słońce obrócone razem z bryłą. Rulon gnie siatki sam (hak w materiałach);
// tu tylko powiększenie w lejku (rulonBoostCpu) i kadr po rulonie. Planeta z ringiem „Halo” zostaje na
// swoim miejscu, póki jej prawdziwy ring (z portem K-7) jest w kadrze — bramka `gate`.
// Jedna soczewka gry (worldLens.js: WARP_LENS_SHARED) — punkty flot i wraków mapuje po niej hexShips3D (mapPoint).
const _warpLens = WARP_LENS_SHARED;
const _lensList = [];
const _lensQ = new THREE.Quaternion();
const _lensQa = new THREE.Quaternion();
const _lensAxis = new THREE.Vector3();
const _lensYAxis = new THREE.Vector3(0, 1, 0);
const _lensEuler = new THREE.Euler();
const _lensSun = new THREE.Vector3();
const _lensRul = { x: 0, y: 0, g: 1, vis: 1 };
const _tiltInvQ = new THREE.Quaternion();
const LENS_RING_EXTENT = 8000;   // [j.] port K-7 (doki 2 500 j. za ringiem, hale) poza obwiednią ringu
const LENS_GATE_RAMP = 0.3;      // × krótszy bok kadru: od tylu px poza kadrem ring nie trzyma planety
const LENS_GATE_OPEN = 0.15;     // [s] stała czasu otwierania bramki (planeta wjeżdża w soczewkę)
const TAU = Math.PI * 2;

function lensSmooth01(x) {
    const t = x < 0 ? 0 : (x > 1 ? 1 : x);
    return t * t * (3 - 2 * t);
}

/**
 * Wynik soczewki → kadr po rulonie: { size (po powiększeniu w lejku), off (poza kadrem) }.
 * reachMul — zasięg poświaty w promieniach ciała.
 */
const _lensFit = { size: 0, off: true };
function lensFitView(o, reachMul) {
    const L = WARP_WORLD_LENS;
    const vx = o.x;
    const vy = -o.y;
    let size = o.size;
    let cx = vx;
    let cy = vy;
    let reach = size * reachMul;
    if (rulonActive()) {
        size *= rulonBoostCpu(vx, vy);
        rulonForwardCpu(vx, vy, _lensRul);
        cx = _lensRul.x;
        cy = _lensRul.y;
        // zapas: lejek rozciąga bryłę wzdłuż kursu (demo: × max(1, g) × 2,5)
        reach = size * reachMul * Math.max(1, _lensRul.g) * 2.5;
    }
    _lensFit.size = size;
    _lensFit.off = !(size > 0.4) || Math.abs(cx) - reach * 1.2 > L.W * 0.5 || Math.abs(cy) - reach * 1.2 > L.H * 0.5;
    return _lensFit;
}

// Obrót tarczy celu „pod kadr” (demo: PlanetSet.orient — tylko wygląd): punkt (lat, lon) [°] staje przy
// krawędzi tarczy zwróconej do statku (n — scena, y w górę), `inset` [°] ku kamerze, biegun pochylony do
// kamery. W orientacji gry (biegun na górze tarczy) obrót przelotu pokazuje przy krawędzi kadru szary biegun
// (Jowisz bez pasów); demo ustawia celowi pasy równikowe przed dziobem.
const LENS_TARGET_FACE = Object.freeze({ lat: -14, lon: 40, inset: 16 });
const _loN = new THREE.Vector3();
const _loZ = new THREE.Vector3(0, 0, 1);
const _loD = new THREE.Vector3();
const _loT = new THREE.Vector3();
const _loP = new THREE.Vector3();
const _loE = new THREE.Vector3();
const _loEast = new THREE.Vector3();
const _loX = new THREE.Vector3();
const _loZ0 = new THREE.Vector3();
const _loM = new THREE.Matrix4();
const _lensQo = new THREE.Quaternion();
const _lensQb = new THREE.Quaternion();
function lensFaceQuat(nx, ny, face, out) {
    const rad = Math.PI / 180;
    const nl = Math.sqrt(nx * nx + ny * ny) || 1;
    _loN.set(nx / nl, ny / nl, 0);
    const inset = face.inset * rad;
    const lat = face.lat * rad;
    const lon = face.lon * rad;
    _loD.copy(_loN).multiplyScalar(Math.cos(inset)).addScaledVector(_loZ, Math.sin(inset));
    _loT.copy(_loZ).addScaledVector(_loD, -_loD.dot(_loZ)).normalize();
    _loP.copy(_loD).multiplyScalar(Math.sin(lat)).addScaledVector(_loT, Math.cos(lat)).normalize();
    _loE.copy(_loD).addScaledVector(_loP, -_loD.dot(_loP)).normalize();
    _loEast.crossVectors(_loP, _loE);
    // lokalny równik kuli three: dł. λ ↔ (cos λ, 0, −sin λ); oś y = biegun
    _loX.copy(_loE).multiplyScalar(Math.cos(lon)).addScaledVector(_loEast, -Math.sin(lon));
    _loZ0.crossVectors(_loX, _loP);
    return out.setFromRotationMatrix(_loM.makeBasis(_loX, _loP, _loZ0));
}

// Tarcza (px od środka kadru, y w dół) w kadrze PO RULONIE — wejście ciał w soczewkę (worldLens.js:
// WORLD_LENS_ENTRY): ciało nie może wskoczyć do kadru przejściem β; za horyzontem walca — niewidoczna.
const _lensVis = { x: 0, y: 0, g: 1, vis: 1 };
function lensDiscVisible(x, y, r, W, H) {
    let cx = x;
    let cy = -y;
    let reach = r;
    if (rulonActive()) {
        rulonForwardCpu(x, -y, _lensVis);
        if (!(_lensVis.vis > 0.02)) return false;
        cx = _lensVis.x;
        cy = _lensVis.y;
        reach = r * Math.max(1, _lensVis.g);
    }
    const ex = Math.max(0, Math.abs(cx) - W * 0.5);
    const ey = Math.max(0, Math.abs(cy) - H * 0.5);
    return ex * ex + ey * ey < reach * reach;
}

/** Kierunek słońca z prawdziwego środka ciała (scena, y w górę), obrócony przelotem → _lensSun; zwraca odległość. */
function lensSunDir(bx, by, q) {
    const sun = RenderWorld.sun;
    if (!sun) { _lensSun.set(1, 0, 0); return 1; }
    const sx = sun.x - bx;
    const sy = -(sun.y - by);
    const d = Math.sqrt(sx * sx + sy * sy) || 1;
    _lensSun.set(sx / d, sy / d, 0);
    if (q) _lensSun.applyQuaternion(q);
    return d;
}

function enablePlanetLayer(object3d) {
    if (!object3d) return;
    if (typeof Core3D.enablePlanet3D === 'function') Core3D.enablePlanet3D(object3d);
    else Core3D.enableBackground3D(object3d);
}

function enablePlanetHaloLayer(object3d) {
    if (!object3d) return;
    if (typeof Core3D.enablePlanetHalo3D === 'function') Core3D.enablePlanetHalo3D(object3d);
    else enablePlanetLayer(object3d);
}

function enableRingPlanetLayer(object3d) {
    if (!object3d) return;
    if (typeof Core3D.enableRingPlanet3D === 'function') Core3D.enableRingPlanet3D(object3d);
    else enablePlanetLayer(object3d);
}

// Planety/księżyce NIE trafiają do maski okluzji shaftów — screen-space maska
// nie obejmuje okluderów poza kadrem (cień planety znikał przy przybliżeniu,
// a piksel na tarczy samplował własny dysk = przyciemniona dzienna strona).
// Zamiast tego każde ciało zgłasza się co klatkę jako analityczny dysk:
// Core3D.pushShaftDiscWorld(x, y, r) w update().

function remapRingPolarUV(geometry, innerRadius, outerRadius) {
    if (!geometry?.attributes?.position || !geometry?.attributes?.uv) return;
    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const radialSpan = Math.max(0.0001, outerRadius - innerRadius);

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const radius = Math.sqrt(x * x + y * y);
        const angle = Math.atan2(y, x);

        // POPRAWKA: 'u' to promień (dystans od środka, lewo-prawo tekstury),
        // a 'v' to kąt wokół pierścienia (góra-dół tekstury)
        const u = THREE.MathUtils.clamp((radius - innerRadius) / radialSpan, 0.0, 1.0);
        const v = (angle + Math.PI) / (Math.PI * 2.0);

        uv.setXY(i, u, v);
    }

    uv.needsUpdate = true;
}

// sunShadowRecv: poświata gaśnie w cieniu z maski Core3D — tylko ciała przy
// ringu (pass ortho, piksel = punkt świata), patrz uSunShadowRecv planety.
// Materiał: graf TSL wspólny dla wszystkich poświat (planet3d.assets.tsl.js),
// wartości per ciało w material.uniforms (obiekty { value }).
function createAtmosphereMaterial(glowColor, sunsetTint, coef, power, sunMul = 1, sunShadowRecv = false) {
    return createPlanetAtmosphereMaterial({
        coef: { value: coef },
        power: { value: power },
        glowColor: { value: glowColor },
        sunsetTint: { value: sunsetTint },
        uSunIntensity: { value: 1.1 * sunMul },
        sunPosition: { value: new THREE.Vector3(0, 0, -50000) },
        uSunShadowRecv: { value: sunShadowRecv ? 1.0 : 0.0 }
    });
}

// Poświata limbu planet przy ringu (Ziemia, Mars) — model atmosfery z tła menu
// (menuBackdrop3D.js: głębokość optyczna wzdłuż promienia przez powłokę
// o wysokości H, gęstość e^(−h/Hs)), przeliczony na kamerę gry: pass ortho
// patrzy pionowo w dół, więc promienie są równoległe, a o poświacie decyduje
// tylko odległość od środka tarczy ρ. Płaski dysk w środku planety (z = 0):
// wewnątrz tarczy przegrywa test głębi z kulą planety, zostaje pierścień za
// limbem, który sam gaśnie do zera na brzegu powłoki (bez twardej krawędzi,
// na której stara powłoka 1,21 R dawała kropkowany łuk). Dawna powłoka
// 1,034 R z maską Fresnela dawała tu ~1% jasności — poświaty nie było widać.
// Shader: buildRingAtmosphereGraph w planet3d.assets.tsl.js.
const RING_ATMOSPHERE_TUNE = Object.freeze({
    earth: Object.freeze({ height: 1250, day: [0.26, 0.5, 1.0], sunset: [1.0, 0.38, 0.12], gain: 0.95 }),
    mars: Object.freeze({ height: 700, day: [0.85, 0.5, 0.3], sunset: [0.35, 0.55, 1.0], gain: 0.55 }),
    // Jowisz: gruba, jasna atmosfera (beż z bursztynem, zachód pomarańczowy)
    jupiter: Object.freeze({ height: 2400, day: [0.72, 0.64, 0.52], sunset: [1.0, 0.55, 0.25], gain: 0.75 })
});

// key: 'earth' | 'mars', planetRadius: promień planety w świecie gry.
// Siatka w jednostkach promienia planety (grupa ma skalę R): dysk o promieniu
// uRa = 1 + H/R. Blend ONE/ONE z alfą = max(rgb) (kanwa premultiplied).
function createRingAtmosphere(key, planetRadius) {
    const tune = RING_ATMOSPHERE_TUNE[key] || RING_ATMOSPHERE_TUNE.earth;
    const R = Math.max(1, Number(planetRadius) || 1);
    const ra = 1 + tune.height / R;
    const material = createRingAtmosphereMaterial({
        uSunDir: { value: new THREE.Vector3(1, 0, 0) },
        uRa: { value: ra },
        uHs: { value: tune.height * 0.22 / R },
        uDayColor: { value: new THREE.Vector3(...tune.day) },
        uSunsetColor: { value: new THREE.Vector3(...tune.sunset) },
        uGain: { value: new THREE.Vector3(1.02, 0.985, 0.933).multiplyScalar(tune.gain) },
        uSunShadowRecv: { value: 1.0 },
        // wcięcie gryzu w tarczy (tylko Ziemia — DirectPlanet._orient włącza i podaje środek w układzie dysku)
        uPitMode: { value: 0.0 }, uBite: { value: new THREE.Vector4() }, uBiteEast: { value: new THREE.Vector3(1, 0, 0) }
    });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(ra, 256), material);
    mesh.name = 'RingPlanetAtmosphere';
    return { mesh, radiusMul: ra };
}

// Pamięć nieba: przesunięcie obrazu płaszczyzny mgławicy [px bufora], od którego niebo liczy się od nowa — gwiazdy
// mają profil σ ≈ 0,5–0,75 px; ćwierć piksela przez kilka klatek (wstrząs kamery, dryf paralaksy) jest niewidoczne.
const SKY_CACHE_PX = 0.25;
// Niebo-sfera (sky3D.js): poza i prędkość okrętu z encji gry albo lustra (x / y albo pos; vx / vy albo vel).
function skyShipPose(e) {
    if (!e || e.dead) return null;
    if (Number.isFinite(e.x) && Number.isFinite(e.y)) return e;
    if (e.pos && Number.isFinite(e.pos.x) && Number.isFinite(e.pos.y)) return e.pos;
    return null;
}
function skyShipSpeed(e) {
    if (!e) return 0;
    const vx = Number(Number.isFinite(e.vx) ? e.vx : e.vel?.x) || 0;
    const vy = Number(Number.isFinite(e.vy) ? e.vy : e.vel?.y) || 0;
    return Math.sqrt(vx * vx + vy * vy);
}
const _skyP2 = { cam: null, x: 0, y: 0, v: 0 };
const NebulaSystem = {
    mesh: null, uniforms: null, parallaxFactor: 0.98, baseScale: 800000, aspectRatio: 1.6,
    // Jasność wg strefy gry (src/game/skyRegion.js): cel z index.html (window.setSkyZone), dojście płynne.
    region: 1, regionTarget: 1,
    init: function () {
        if (!Core3D.isInitialized) return;
        // Tło z wypiekacza nieba (src/3d/skybake/, styl „galaktyka”, nastawa „gra”, ziarno 1 — 2026-10-06;
        // dawne nebula.png było cudzą grafiką). Tekstura zapisana po odwróceniu ACES gry (skyGameColor.js).
        const tex = zwolnijPoWyslaniu(loadTexture('assets/nebula.webp'));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
        // Węzły za adapterem: uniforms.map.value = tekstura (tło menu ją pożycza),
        // uniforms.warpFactor.value jak dawniej. Tło dostaje smugę cienia (sunShaftBackdrop).
        // Pamięć nieba (createNebulaMaterial: skyCacheMode / skyCache): gładkie niebo z gwiazdami w rozdzielczości
        // bufora sceny, liczone od nowa dopiero, gdy obraz płaszczyzny przesunie się na ekranie (skyCacheHook).
        this.cacheTarget = new THREE.RenderTarget(1, 1, {
            format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
            generateMipmaps: false, depthBuffer: false, stencilBuffer: false, samples: 0
        });
        this.cacheTarget.texture.name = 'Nebula:pamiecNieba';
        this.uniforms = uniformsAdapter({ map: texture(tex, uv()), warpFactor: uniform(0.0), brightness: uniform(1.0),
            skyCacheMode: uniform(0.0), skyCache: texture(this.cacheTarget.texture, vec2(0.5)) });
        const mat = createNebulaMaterial(this.uniforms);
        // materiał zapisu pamięci — ten sam węzeł nieba, bez wiązania celu pamięci (podmieniany na czas renderu do celu)
        this.cacheWriteMaterial = createNebulaMaterial(this.uniforms, { cacheWrite: true });
        this.cacheWriteMaterial.name = 'GameNebula:zapisPamieci';
        this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(this.baseScale, this.baseScale / this.aspectRatio), mat);
        this.mesh.position.z = -150000; this.mesh.renderOrder = -999;
        
        this.mesh.name = 'Nebula'; // <--- WAŻNE DLA UKRYWANIA MASKI OKLUZJI

        Core3D.scene.add(this.mesh);
        Core3D.enableBackground3D(this.mesh);
        Core3D.addPassHook('bg', (camera) => this.skyCacheHook(camera));
        // Niebo-sfera (sky3D.js: SkySphere, DECYZJE-2 N1–N3): `?niebo=sfera` — sfera w nieskończoności obracana z drogi statku
        // zamiast tej płaszczyzny (płaszczyzna zostaje w scenie schowana — tło menu pożycza jej teksturę).
        SkySphere.init(Core3D, RenderWorld.pageSearch);
        Core3D.skyCacheStats = this.cacheStats;   // narzędzia (licznik przeliczeń / odczytów pamięci nieba)
        // pipeline zapisu pamięci (cel HalfFloat bez MSAA i głębi, siatka jako korzeń renderu) — rozgrzany z góry; pamięć
        // działa dopiero z gotowym pipeline'em (skyCacheHook — do tego czasu niebo wprost)
        if (Core3D.warmup) Core3D.warmup.add({ name: 'mgławica: pamięć nieba', objects: () => (this.mesh ? [this.mesh] : []),
            layer: 1, target: () => this.cacheTarget, scene: null, phase: 'loading',
            variant: { apply: (m) => { const prev = m.material; m.material = this.cacheWriteMaterial; return () => { m.material = prev; }; } } })
            .promise.then(() => { this.cacheWriteReady = true; });
        else this.cacheWriteReady = true;
    },
    // ── Pamięć nieba (2026-10-17) ──
    // Niebo (tekstura + gwiazdy na piksel) zależy tylko od położenia płaszczyzny mgławicy na ekranie (paralaksa 0,02 —
    // przy 500 j/s i zoomie 0,45 ~0,02 px na klatkę przy 240 Hz), od rozmiaru bufora i tekstury. Przelicza się, gdy dwa
    // punkty płaszczyzny przesuną się na ekranie o więcej niż SKY_CACHE_PX albo zmieni się rozmiar / tekstura; zgięcie
    // warpa i rulon (przesunięcia na piksel) — liczone wprost. Jasność strefy, rozjaśnienie i smuga cienia — w passie
    // tła na pamięci (tanie). A/B: Core3D.skyCacheEnabled = false. Liczniki: NebulaSystem.cacheStats.
    cacheTarget: null, cacheWriteMaterial: null, cacheWriteReady: false, cacheValid: false, cacheTexVersion: -1,
    cacheP0: new THREE.Vector2(), cacheP1: new THREE.Vector2(),
    cacheStats: { renders: 0, reused: 0, direct: 0 },
    _skyV: new THREE.Vector4(), _skyQ0: new THREE.Vector2(), _skyQ1: new THREE.Vector2(),
    _skyProject(camera, lx, ly, W, H, out) {
        const v = this._skyV.set(lx, ly, 0, 1).applyMatrix4(this.mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
        const w = Math.abs(v.w) > 1e-12 ? v.w : 1e-12;
        return out.set((v.x / w * 0.5 + 0.5) * W, (v.y / w * 0.5 + 0.5) * H);
    },
    skyCacheHook(camera) {
        const u = this.uniforms, rt = this.cacheTarget, renderer = Core3D.renderer;
        if (!u || !rt || !this.mesh || !renderer) return;
        const st = this.cacheStats;
        // Bez gotowego pipeline'u zapisu (wpis rozgrzewki „mgławica: pamięć nieba”) — niebo wprost, ten sam obraz: pierwszy
        // zapis nie kompiluje się w klatce, gdy kolejka rozgrzewki nie zdążyła przed nią (klatka zero workera).
        if (Core3D.skyCacheEnabled === false || !this.cacheWriteReady || !this.mesh.visible || warpSkyBendCount() > 0 || rulonActive()) {
            u.skyCacheMode.value = 0; this.cacheValid = false; st.direct++; return;
        }
        const ct = Core3D.composerTarget;
        const W = ct ? ct.width : 0, H = ct ? ct.height : 0;
        if (!(W > 0 && H > 0)) { u.skyCacheMode.value = 0; st.direct++; return; }
        if (rt.width !== W || rt.height !== H) { resizeRenderTarget(rt, W, H, renderer); this.cacheValid = false; }
        // Płaszczyzna mgławicy jest równoległa do ekranu: obraz = skala na osi + przesunięcie (q = a·P + b). Ruch
        // obrazu mierzony w ROGACH ekranu: piksel x pamięci pokazuje punkt płaszczyzny (x − b₀)/a₀, który w tej klatce
        // leży w a·(x − b₀)/a₀ + b (punkty płaszczyzny poza ekranem przesadzałyby drobną zmianę zoomu).
        const D = this.baseScale * 0.05;
        const q0 = this._skyProject(camera, 0, 0, W, H, this._skyQ0);
        const q1 = this._skyProject(camera, D, D, W, H, this._skyQ1);
        const texVer = u.map.value ? u.map.value.version : -1;
        const tol = SKY_CACHE_PX;
        let moved = !this.cacheValid;
        if (!moved) {
            const p0 = this.cacheP0, p1 = this.cacheP1;
            const kx = (p1.x - p0.x) !== 0 ? (q1.x - q0.x) / (p1.x - p0.x) : NaN;
            const ky = (p1.y - p0.y) !== 0 ? (q1.y - q0.y) / (p1.y - p0.y) : NaN;
            if (!(Number.isFinite(kx) && Number.isFinite(ky))) moved = true;
            else {
                for (let c = 0; c < 4 && !moved; c++) {
                    const x = (c & 1) ? W : 0, y = (c & 2) ? H : 0;
                    if (Math.abs(kx * (x - p0.x) + q0.x - x) > tol || Math.abs(ky * (y - p0.y) + q0.y - y) > tol) moved = true;
                }
            }
        }
        if (!this.cacheValid || moved || texVer !== this.cacheTexVersion) {
            const prev = renderer.getRenderTarget();
            const mat = this.mesh.material;
            this.mesh.material = this.cacheWriteMaterial;
            renderer.setRenderTarget(rt);
            renderer.render(this.mesh, camera);
            renderer.setRenderTarget(prev);
            this.mesh.material = mat;
            this.cacheP0.copy(q0); this.cacheP1.copy(q1);
            this.cacheTexVersion = texVer;
            this.cacheValid = true;
            st.renders++;
        } else st.reused++;
        u.skyCacheMode.value = 2;
    },
    update: function (dt, gameCamera) {
        if (!this.uniforms || !gameCamera || !this.mesh) return;
        this.region = stepSkyRegion(this.region, this.regionTarget, dt);
        this.uniforms.brightness.value = this.region;
        // Kamery 3D: niebo-sfera mnoży teksturę wprost (przybliżenie tej samej jasności).
        const sky = getSky3D();
        if (sky) sky.u.nebula.value = SKY3D_TUNE.nebulaGain * this.region;
        const flat = !Core3D.isFreePerspectiveCamera(gameCamera);
        if (SkySphere.active) {
            // Sfera nieba zamiast płaszczyzny: obrót z drogi statku (poza renderu gracza — RenderWorld.playerPose, jak warp
            // „Nurt”; bez niej encja), prędkość do cięcia przy teleporcie. Przy sterach fregaty zwiadu kamera prowadzi
            // fregatę — niebo jedzie z JEJ drogi (RenderWorld.cameraLead, waga przejazdu kamery). Podzielony ekran: gracz 2
            // z własnym niebem (droga RenderWorld.player2Ship, kamera RenderWorld.camera2).
            if (this.mesh.visible) this.mesh.visible = false;
            const ship = RenderWorld.ship;
            const ip = ship && !ship.dead ? RenderWorld.playerPose : null;
            const pose = (ip && Number.isFinite(ip.x) && Number.isFinite(ip.y)) ? ip : skyShipPose(ship);
            let p2 = null;
            const cam2 = RenderWorld.splitScreenMode ? RenderWorld.camera2 : null;
            const ship2 = cam2 ? RenderWorld.player2Ship : null;
            const pose2 = ship2 && !ship2.destroyed ? skyShipPose(ship2) : null;
            if (pose2) {
                p2 = _skyP2;
                p2.cam = cam2; p2.x = pose2.x; p2.y = pose2.y; p2.v = skyShipSpeed(ship2);
            } else _skyP2.cam = null;
            SkySphere.update(dt, gameCamera, pose, skyShipSpeed(ship), this.region, flat, RenderWorld.cameraLead || null, p2,
                RenderWorld.frameClock);
            return;
        }
        if (this.mesh.visible !== flat) this.mesh.visible = flat;
        if (!flat) return;
        const cx = typeof gameCamera.x === 'number' ? gameCamera.x : 0;
        const cy = typeof gameCamera.y === 'number' ? gameCamera.y : 0;
        const sunX = (RenderWorld.sun && RenderWorld.sun.x) || 0;
        const sunY = (RenderWorld.sun && RenderWorld.sun.y) || 0;
        this.mesh.position.x = sunX + (cx - sunX) * this.parallaxFactor;
        this.mesh.position.y = (-sunY) + ((-cy) - (-sunY)) * this.parallaxFactor;
        // Warp (zadanie 22): mgławica bez dawnego rozjaśniania w skoku (uniform warpFactor = 0) —
        // w warpie „Nurt” zgina ją soczewka bańki i szczelin (src/3d/warp/skyBend.js).
    }
};

const StarSystem = {
    mesh: null, uniforms: null, count: 26000, worldScale: 220000, layerZ: -250,
    starCam: { x: 0, y: 0, lx: NaN, ly: NaN },
    // Niebo-sfera z nowym prawem tempa (SkySphere.midSphere): kamera warstwy mid na drodze nieba (advanceStarCameraMid)
    starCamMid: { x: 0, y: 0, lx: NaN, ly: NaN },
    _skyUpdatesSeen: -1,
    _clock: { clockLast: 0, clockHas: false },   // zegar stron do sufitu kroku kamery gwiazd (starClockDt)
    init: function () {
        if (!Core3D.isInitialized) return;
        const positions = new Float32Array(this.count * 3); const sizes = new Float32Array(this.count);
        const brights = new Float32Array(this.count); const colors = new Float32Array(this.count * 3);
        const parallaxFactors = new Float32Array(this.count); const layerSizeMuls = new Float32Array(this.count);
        const layerBrightnessMuls = new Float32Array(this.count); const layerStretchMuls = new Float32Array(this.count);
        const tempColor = new THREE.Color();
        for (let i = 0; i < this.count; i++) {
            const layer = pickStarParallaxLayer(Math.random());
            positions[i * 3] = (Math.random() - 0.5) * this.worldScale; positions[i * 3 + 1] = (Math.random() - 0.5) * this.worldScale; positions[i * 3 + 2] = 0;
            sizes[i] = 0.75 + Math.pow(Math.random(), 3.0) * 3.2; brights[i] = 0.34 + Math.random() * 0.56;
            parallaxFactors[i] = computeStarParallaxFactor(layer, Math.random());
            layerSizeMuls[i] = layer.sizeMul;
            layerBrightnessMuls[i] = layer.brightnessMul;
            layerStretchMuls[i] = layer.stretchMul;
            const r = Math.random();
            if (r > 0.82) tempColor.setHex(0x8fb7ff); else if (r > 0.58) tempColor.setHex(0xdbe8ff); else if (r > 0.22) tempColor.setHex(0xffffff); else tempColor.setHex(0xb8d4ff);
            colors[i * 3] = tempColor.r; colors[i * 3 + 1] = tempColor.g; colors[i * 3 + 2] = tempColor.b;
        }
        // WebGPU rysuje punkty po 1 px: gwiazda = kwadrat instancjonowany (kwadrat punktu z GL),
        // atrybuty gwiazd przeplecione w jednym buforze instancji (createStarGeometry).
        const geo = createStarGeometry({
            starPos: positions, size: sizes, brightness: brights, color: colors, parallaxFactor: parallaxFactors,
            layerSizeMul: layerSizeMuls, layerBrightnessMul: layerBrightnessMuls, layerStretchMul: layerStretchMuls
        }, this.count);
        // Węzły za adapterem (src/3d/tsl/uniformy.js): update() pisze .value jak dawniej,
        // planetMasks.value = tablica Vector4 (set w miejscu, pakowana co render).
        this.uniforms = uniformsAdapter({
            pointTexture: texture(this.createStarTexture(), vec2(0.0)), time: uniform(0), cameraOffset: uniform(new THREE.Vector2(0, 0)),
            containerSize: uniform(this.worldScale), perspectiveScale: uniform(800.0), globalBrightness: uniform(1.0),
            warpFactor: uniform(0.0), moveDir: uniform(new THREE.Vector2(0, 1)), stretchStrength: uniform(20.0),
            zoomComp: uniform(1.0),
            exitWhipFactor: uniform(0.0), exitWhipStrength: uniform(1.75),
            viewportSize: uniform(new THREE.Vector2(RenderWorld.viewWidth || 1, RenderWorld.viewHeight || 1)),
            thinningStrength: uniform(38.0), baseSizeMul: uniform(1.65),
            // Niebo-sfera (sky3D.js) zastępuje warstwę deep: jej gwiazdy zwinięte w wierzchołku (DECYZJE-2 N3)
            hideDeep: uniform(SkySphere.active ? 1.0 : 0.0),
            // Nowe prawo tempa nieba (skyScroll.js, `?nieboTempo` ≠ stare): warstwa mid na drodze nieba z paralaksą
            // STAR_MID_SPHERE (W0: niebo < mid) — przesunięcie wzoru `cameraOffsetMid` (advanceStarCameraMid)
            midSphere: uniform(SkySphere.midSphere ? 1.0 : 0.0),
            cameraOffsetMid: uniform(new THREE.Vector2(0, 0)),
            planetMasks: uniformArray(Array.from({ length: STAR_PLANET_MASK_CAP }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4')
        });
        const mat = createStarMaterial(this.uniforms);
        this.mesh = new THREE.Mesh(geo, mat); this.mesh.name = 'GameStars'; this.mesh.renderOrder = -1; this.mesh.frustumCulled = false;
        Core3D.scene.add(this.mesh); Core3D.enableBackground3D(this.mesh);
    },
    createStarTexture: function () {
        const canvas = createCanvas2D(64, 64); const ctx = canvas.getContext('2d');
        const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); grad.addColorStop(0, 'rgba(255, 255, 255, 1)'); grad.addColorStop(0.3, 'rgba(200, 230, 255, 0.7)'); grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(canvas);
    },
    update: function (dt, gameCamera, ship) {
        if (!this.uniforms || !gameCamera) return;
        // Jeden świat 3D (nowa gra): GameStars to płaskie warstwy przesuwane paralaksą z ruchu kamery (deep / mid / speed,
        // starParallax.js) — udawana nieskończoność z gry 2D. Niebo nowej gry leży w nieskończoności (SkySphere._updateFixed),
        // więc warstwy są wyłączone w każdej kamerze (w perspektywie i tak schowane).
        const flat = !Core3D.isFreePerspectiveCamera(gameCamera) && !jedenSwiatOn();
        if (this.mesh && this.mesh.visible !== flat) this.mesh.visible = flat;
        if (!flat) return;
        const cx = typeof gameCamera.x === 'number' ? gameCamera.x : 0; const cy = typeof gameCamera.y === 'number' ? gameCamera.y : 0;
        this.uniforms.time.value += dt;
        if (this.mesh) this.mesh.position.set(cx, -cy, this.layerZ);
        // Kamera gwiazd: ruch kamery gry podzielony przez kompensację zoomu (przy
        // oddaleniu wzór rośnie z kadrem zamiast gęstnieć). Warp „Nurt” (warpNurt.js)
        // zgłasza w tej klatce limit prędkości wzoru (WARP_STAR_CAMERA.speedCap) — przy
        // prędkości warpa paralaksa to szum.
        const zoomComp = starZoomCompensation(gameCamera.zoom);
        this.uniforms.zoomComp.value = zoomComp;
        const speedCap = Number(WARP_STAR_CAMERA.speedCap) || 0;
        // sufit kroku z przyrostu zegara stron (worker pomija strony — dt jednej strony zwalniał warstwę speed N razy)
        const stepDt = starClockDt(this._clock, RenderWorld.frameClock, dt);
        const maxStep = speedCap > 0 ? speedCap * stepDt : 0;
        advanceStarCamera(this.starCam, cx, cy, zoomComp, maxStep);
        this.uniforms.cameraOffset.value.set(this.starCam.x, -this.starCam.y);
        if (SkySphere.midSphere) {
            // Warstwa mid na drodze nieba (W0): ruch kamery względem okrętu prowadzącego + droga nieba tej klatki
            // (SkySphere.update liczy ją wcześniej w tej samej klatce — NebulaSystem.update przed StarSystem.update).
            // Droga nieba liczona raz na klatkę nieba — bez nowej klatki nieba (licznik `updates`) nie dokładamy jej drugi raz.
            const sk = SkySphere.scroll;
            const fresh = SkySphere.updates !== this._skyUpdatesSeen;
            this._skyUpdatesSeen = SkySphere.updates;
            advanceStarCameraMid(this.starCamMid, cx, cy, zoomComp, maxStep,
                fresh ? sk.dispX : 0, fresh ? sk.dispY : 0, fresh ? sk.driveX : 0, fresh ? sk.driveY : 0, SkySphere.midMul);
            this.uniforms.cameraOffsetMid.value.set(this.starCamMid.x, -this.starCamMid.y);
        }
        this.uniforms.viewportSize.value.set(Core3D.width || RenderWorld.viewWidth || 1, Core3D.height || RenderWorld.viewHeight || 1);
        const planetMasks = this.uniforms.planetMasks?.value;
        if (Array.isArray(planetMasks) && planetMasks.length && RenderWorld.planets) {
            for (let i = 0; i < STAR_PLANET_MASK_CAP; i++) if (planetMasks[i]) planetMasks[i].set(0, 0, 0, 0);
            let writeIdx = 0;
            for (let i = 0; i < RenderWorld.planets.length && writeIdx < STAR_PLANET_MASK_CAP; i++) {
                const planet = RenderWorld.planets[i];
                if (planet?.x && planet?.y && planet?.r > 0) {
                    const key = String(planet.id || planet.name || '').toLowerCase();
                    const visualRadius = RING_PLANET_NAMES.has(key)
                        ? resolveRingPlanetWorldRadius(planet)
                        : planet.r * PLANET_SIZE_MULTIPLIER;
                    planetMasks[writeIdx++].set(planet.x, -planet.y, visualRadius * 1.06, 0);
                }
            }
        }
        // Warp (zadanie 22): smugi i front wyjścia liczy warp „Nurt” (src/3d/warp/stars.js —
        // WARP_STARS, pisze je warpNurt.js). Dawne rozciąganie z WebGL (warpFactor, moveDir,
        // bicz przy wyjściu, przygaszanie gwiazd w skoku) usunięte — uniformy zostają w
        // adapterze (narzędzia je znajdują), materiał ich nie czyta.
    }
};

const _planetCullCenter = new THREE.Vector3();
const _planetCullEdgeX = new THREE.Vector3();
const _planetCullEdgeY = new THREE.Vector3();
// Soczewka świata (worldLens.js) liczy w osiach EKRANU: obraz → świat w głębokości ciała — lensImageToWorld (worldLens.js,
// czysta funkcja z testem; j. świata na px w `k`). Jeden obiekt wyniku (bez alokacji).
const _lensWorld = { x: 0, y: 0, k: 1 };
// HAK OBRAZU CIAŁA (2026-12-04 — dema warpa w rzucie izometrycznym: dema/warp-iso/scena.js, soczewka osiowa
// src/3d/warp/axialLens.js; gra go nie ustawia): położenie i wielkość OBRAZU planety, księżyca i słońca podaje strona.
// `BODY_IMAGE.fn(kind, id, x, y, r, out)` — kind 'planet' | 'moon' | 'sun', (x, y) prawdziwy środek [świat gry], r — promień
// rysowanej kuli [j.]; zwraca true i pisze out.x, out.y (środek obrazu w płaszczyźnie gry), out.k (promień obrazu /
// prawdziwy, > 0) i out.shadow (siła smugi cienia ciała w masce słońca, 0..1) — ciało rysuje się wtedy w obrazie (culling,
// smuga cienia i pas cienia ringu za obrazem; kierunek do słońca prawdziwy). null (gra) — ciało w prawdziwym miejscu,
// liczby bez zmian.
export const BODY_IMAGE = { fn: null };
const _bodyImg = { x: 0, y: 0, k: 1, shadow: 1 };
// POCHYLONA KAMERA (prototyp `?izo=` — Core3D.tiltPasses, src/render/viewRoll.js): planety, księżyce, małe ciała
// i słońce rysuje kamera gry (ortho ze ścięciem), więc sylwetka kuli stoi w miejscu z rozgrywki (studnia, radar, cel
// warpa), gdy środek kuli na wysokości zc leży przesunięty o −zc·tg(tilt) w stronę „góry kadru” (oś ekranu
// w płaszczyźnie, z obrotem kadru); zc = 0 — bez przesunięcia. Passy ciał czyszczą głębię przed passem gry, więc
// wysokość decyduje tylko o rzucie — kula nie zasłania okrętów. Bez paralaksy: planeta ma jedną wielkość (promień
// jak w rozgrywce: r · PLANET_SIZE_MULTIPLIER) i jedzie z planszą.
function tiltBodiesOn(cam) {
    return Core3D.tiltPasses === true && !Core3D.isFreePerspectiveCamera(cam);
}
// JEDEN ŚWIAT 3D (nowa gra `gra.html`, `Core3D.jedenSwiat`; decyzja użytkownika 2026-12-13 „na rzucie izometrycznym musi być
// tak samo, bez sztuczek”): każde ciało (planety, księżyce, małe ciała, Słońce) ma środek kuli w płaszczyźnie gry (z = 0)
// i prawdziwy promień rysowanej kuli w OBU kamerach (pochylonej i 3D) — bez `ringPlanetTiltFit`, bez przesunięć
// `tiltBodyPlace`, bez planet tła pod płaszczyzną; przesłanianie robi wspólna głębia Core3D. Inne strony — bez zmian.
function jedenSwiatOn() {
    return Core3D.jedenSwiat === true;
}
// Mgiełka grafu powierzchni przy powłoce atmosfery (jeden świat): część rozpraszania nad tarczą liczy powłoka —
// pełna barwa + powłoka = mgiełka policzona dwa razy (wyblakły ląd); liczba z dema planeta-zblizenie (HAZE_WITH_SHELL).
const ATM_HAZE_Z_POWLOKA = 0.6;
// PLANETA Z RINGIEM PRZY POCHYLENIU (zgłoszenie usera 2026-12-03: „planeta z ringiem rozjeżdża się, jak polecisz na drugą
// stronę”): kula o promieniu R ma na ekranie koło R, a ring (~1,1 R) — elipsę o półosi pionowej 1,1 R · cos tilt
// (0,84 R przy 40°): dalsza połowa ringu i statki tuż za nią leżały NA czaszy planety, która wystawała ponad ring
// (w prawdziwym 3D ring i statki byłyby za kulą). Tarcza planety z ringiem przy pochyleniu = R · cos tilt — cała
// w elipsie własnego równika, więc wszystko z płaszczyzny gry poza kołem R jest na ekranie poza tarczą (planeta pod
// płaszczyzną gry, ring wokół niej z każdej strony). Rozgrywka (studnia, kolizje, radar) — bez zmian. Bez pochylenia
// (K, `?izo=0`), w kamerach 3D i w podzielonym ekranie — 1.
function ringPlanetTiltFit(cam) {
    if (jedenSwiatOn() || !tiltBodiesOn(cam)) return 1;
    const t = cameraTilt(cam);
    return t > 0 ? Math.cos(t) : 1;
}
// Ta sama skala przed pierwszą klatką (budowa elektrowni KOREK na ekranie ładowania): pochylenie z adresu strony.
function ringPlanetTiltFitDefault() {
    if (Core3D.tiltPasses !== true || jedenSwiatOn()) return 1;
    const t = cameraTiltFromSearch(RenderWorld.pageSearch);
    return t > 0 ? Math.cos(t) : 1;
}
const _tiltPlace = { x: 0, y: 0, z: 0 };
function tiltBodyPlace(gameX, gameY, zc, cam, out = _tiltPlace) {
    const t = cameraTilt(cam);
    const k = t ? -zc * Math.tan(t) : 0;
    const r = cameraRoll(cam);
    out.x = gameX + k * Math.sin(r);
    out.y = -gameY + k * Math.cos(r);
    out.z = zc;
    return out;
}
// Kwaternion „twarzą do kamery” dla płaskiej tarczy w płaszczyźnie XY (korona słońca, poświata ringu): obrót o tilt
// wokół osi „prawo kadru” (cos roll, −sin roll, 0) — normalna (0, 0, 1) przechodzi w kierunek do kamery.
const _tiltAxis = new THREE.Vector3();
const _sunToCam = new THREE.Vector3();
function tiltFaceQuat(cam, out) {
    const r = cameraRoll(cam);
    _tiltAxis.set(Math.cos(r), -Math.sin(r), 0);
    return out.setFromAxisAngle(_tiltAxis, cameraTilt(cam));
}
// Wysokość środka kuli o promieniu R przy pochyleniu: widoczna półkula (od z − R·sin tilt do z + R) w zakresie głębi
// kamery ortho (z ∈ (−250 000, 150 000) — Core3D.syncCamera); małe ciała mieszczą się przy zc = 0.
function tiltBodyCenterZ(R, cam) {
    if (jedenSwiatOn()) return 0;
    const lo = -245000 + R * Math.sin(cameraTilt(cam));
    const hi = 145000 - R;
    if (lo <= 0 && hi >= 0) return 0;
    return lo <= hi ? (lo + hi) * 0.5 : hi;
}
function isCircleVisibleInGameCamera(x, y, radius, cam, viewportWidth, viewportHeight) {
    if (!cam) return false;
    const zoom = Math.max(0.0001, Number(cam.zoom) || 1);
    const halfVpX = Math.max(1, Number(viewportWidth) || 1) * 0.5 / zoom + radius;
    // pochylona kamera: kadr sięga w płaszczyźnie gry 1 / cos dalej w pionie, a sylwetka kuli ma na ekranie pełny promień
    const halfVpY = (Math.max(1, Number(viewportHeight) || 1) * 0.5 / zoom + radius) / Math.cos(cameraTilt(cam));
    let dx = x - (Number(cam.x) || 0);
    let dy = y - (Number(cam.y) || 0);
    // Obrócony kadr (cam.roll — viewRoll.js): przesunięcie w osiach ekranu.
    const roll = cameraRoll(cam);
    if (roll) {
        const c = Math.cos(roll);
        const s = Math.sin(roll);
        const rx = c * dx + s * dy;
        dy = -s * dx + c * dy;
        dx = rx;
    }
    return Math.abs(dx) <= halfVpX && Math.abs(dy) <= halfVpY;
}
// Czy kula (księżyc, słońce) MOŻE być w kadrze — wyłącznie dla flag warstw
// w Core3D (pomijanie pustych passów planet i halo), niczego nie chowa.
// Zachowawczo: szeroki margines, a w split-screenie zawsze true (kamera persp
// po syncCamera to kamera P2, patrz culling planet niżej).
const BODY_ACTIVITY_NDC_PAD = 0.25;
function isBodyLikelyOnScreen(gameX, gameY, visualZ, worldRadius, anchoredToRing, cam) {
    if (!cam) return true;
    if (Core3D.isFreePerspectiveCamera(cam)) return isSphereInFreeCamera(gameX, -gameY, visualZ, Math.max(1, Number(worldRadius) || 1) * 1.25);
    if (RenderWorld.splitScreenMode && Core3D.activeCam2) return true;
    const r = Math.max(1, Number(worldRadius) || 1);
    if (anchoredToRing || tiltBodiesOn(cam)) {
        const zoom = Math.max(0.0001, Number(cam.zoom) || 1);
        return isCircleVisibleInGameCamera(gameX, gameY, r * 1.25 + 160 / zoom, cam,
            RenderWorld.viewWidth || 1920, RenderWorld.viewHeight || 1080);
    }
    const camera = Core3D.cameraPersp;
    if (!camera) return true;
    _planetCullCenter.set(gameX, -gameY, visualZ).project(camera);
    _planetCullEdgeX.set(gameX + r, -gameY, visualZ).project(camera);
    _planetCullEdgeY.set(gameX, -gameY + r, visualZ).project(camera);
    let ndcRadiusX = Math.max(0.001, Math.abs(_planetCullEdgeX.x - _planetCullCenter.x));
    let ndcRadiusY = Math.max(0.001, Math.abs(_planetCullEdgeY.y - _planetCullCenter.y));
    if (cameraRoll(cam)) {
        // Obrócony kadr (viewRoll.js): oś świata nie jest osią ekranu — promień w NDC z długości odcinków.
        const ra = Math.hypot(_planetCullEdgeX.x - _planetCullCenter.x, _planetCullEdgeX.y - _planetCullCenter.y);
        const rb = Math.hypot(_planetCullEdgeY.x - _planetCullCenter.x, _planetCullEdgeY.y - _planetCullCenter.y);
        ndcRadiusX = ndcRadiusY = Math.max(0.001, ra, rb);
    }
    const pad = BODY_ACTIVITY_NDC_PAD;
    return !(
        _planetCullCenter.x < (-1 - ndcRadiusX - pad) ||
        _planetCullCenter.x > (1 + ndcRadiusX + pad) ||
        _planetCullCenter.y < (-1 - ndcRadiusY - pad) ||
        _planetCullCenter.y > (1 + ndcRadiusY + pad)
    );
}

// Osiem tekstur planet ma 8192×4096. Wgrywały się przy pierwszym pojawieniu
// planety w kadrze: synchroniczne dekodowanie JPEG + upload + mipmapy w jednej
// klatce (Ziemia: pięć naraz). Teraz dekodowanie idzie poza wątkiem gry
// (img.decode()) zaraz po pobraniu, a upload — w wolnej chwili z kolejki Core3D.
function prewarmLoadedTexture(texture) {
    const img = texture?.image;
    const decoding = (img && typeof img.decode === 'function') ? img.decode() : null;
    if (decoding) decoding.catch(() => {}).then(() => Core3D.queueTextureUpload(texture));
    else Core3D.queueTextureUpload(texture);
}
// `mapy` — ciało w `mapyPlanet` (nowa gra): daleka planeta ma małą mapę, a zdekodowany obraz znika po wysłaniu na kartę. Inne strony
// (dema, menu) wczytują pełne mapy jak dotąd.
function loadTex(path, mapy = null) { const tex = mapy ? mapyPlanet.mapa(mapy, path) : loadTexture(path, prewarmLoadedTexture); tex.anisotropy = Core3D.getMaxAnisotropy(); return tex; }
const mapyCiala = (id, polozenie) => jedenSwiatOn() ? mapyPlanet.dodajCialo(id, polozenie) : null;


// Elektrownia „KOREK” (earthBitePlant.js) wczytywana na żądanie: null, póki żadna Ziemia nie ma łaty gryzu.
let elektrownia = null, _elektrowniaKod = null;
const wczytajElektrownie = () => (_elektrowniaKod ??= import('./earthBitePlant.js').then((m) => (elektrownia = m)));

class DirectPlanet {
    constructor(data) {
        this.data = data; this.name = (data?.name || data?.id || 'earth').toLowerCase();
        this.isRingAnchored = RING_PLANET_NAMES.has(this.name);
        this._visibilityCulled = false;
        this.mesh = null; this.clouds = null; this.cloudUniforms = null; this.atmosphere = null; this.saturnRing = null;
        this.pit = null;
        this._atmGry = null;
        this.plant = null;
        this.group = new THREE.Group(); this.group.position.z = -50000; this.basePlanetBloom = 0.0; this.visibleRadiusMul = 1.0;
        this.uniforms = {
            uPlanetBloom: { value: 0.0 }, dayTexture: { value: null }, nightTexture: { value: null }, specularTexture: { value: null },
            normalTexture: { value: null }, sunPosition: { value: new THREE.Vector3(0, 0, -50000) }, hasNightTexture: { value: 0.0 },
            uBrightness: { value: 1.2 }, uSpecular: { value: 1.2 }, uSunIntensity: { value: 1.0 },
            uHazeStrength: { value: 0.0 }, uHazeColor: { value: new THREE.Vector3(0.55, 0.72, 1.0) }, uHazeBeta: { value: new THREE.Vector3(0.05, 0.10, 0.22) },
            uRingShadowStrength: { value: 0.0 }, uRingShadowRadius: { value: 0.0 }, uRingShadowReach: { value: 1.0 }, uRingShadowCenter: { value: new THREE.Vector2(0, 0) },
            // Maska cieni (sunShadowMask.js) tylko dla ciał przy ringu: leżą w
            // płaszczyźnie gry (pass ortho), więc piksel = ich punkt świata.
            // Planety tła siedzą na z = −50 000 w perspektywie — maska liczona
            // w płaszczyźnie gry trafiałaby w nie obok (własna smuga na tarczy).
            uSunShadowRecv: { value: this.isRingAnchored ? 1.0 : 0.0 },
            // Wielki gryz (tylko Ziemia): 1 = kula z wycięciem, łata ma 2 (earthBite3D.js);
            // uBite = środek gryzu w układzie obiektu kuli + promień bazowy.
            uPitMode: { value: 0.0 }, uBite: { value: earthBiteVector() }
        };
        // Analityczny cień ringu na tarczy planety (dzienny łuk od nawietrznej,
        // czyli słonecznej, strony) — parametry ustawia init() dla ciał na ringu.
        this._ringShadowRadius = 0;
        this._ringShadowReach = 1;
        this._ringShadowStrength = 0.55;
        // Obroty bryły w polach (soczewka świata składa z nimi obrót przelotu): doba, chmury, pierścień Saturna.
        this._spinY = 0;
        this._cloudSpinY = 0;
        this._ringSpinZ = 0;
        this._ringTilt = 0;
        // Ziemia: doba wokół OSI RINGU (earthSpin.js — ring w jej układzie równikowy, windy elektrowni do ringu na stałe);
        // reszta planet — wokół osi Y sceny.
        this._spinAxis = this.name === 'earth' ? earthSpinAxis() : null;
        this._spinBase = this._spinAxis ? earthSpinBase() : null;
        // Prawdziwa oś obrotu względem Słońca (src/data/osiePlanet.js — Uran, Neptun).
        this._os = daneOsi(this.name);
        // Pierścienie w skali dużego układu (reguła `pierscienie`): leżą w równiku, więc planeta obraca się wokół ich osi.
        if (this.data.pierscienie) { this._spinAxis = new THREE.Vector3(0, 1, 0); this._spinBase = osPierscieni(this.data.pierscienie); }
        // Soczewka świata w skoku gracza (rekord worldLens.js) i obwiednia ringu „Halo” (bramka soczewki).
        // rodzaj 'planet' — kropka minDot w soczewce (worldLens.js: M5); rExt — ring „Halo” / pierścień Saturna (_lensPrepare)
        this.lensBody = newLensBody(this.name, 'planet');
        // Kotwica soczewki (worldLens.js: WARP_LENS_ANCHORS, klucz = id planety) — ring „Halo”, stacja, dok portu.
        this._anchor = warpLensAnchorSlot(this.data?.id || this.name);
        this._lensed = false;
        this._ringOuter = 0;
        // Ustawienie tarczy celu soczewki (lensFaceQuat): bieżące w skoku (_lensFaceNow, wchodzi z β) i własna orientacja
        // planety po przylocie (_lensFace — zostaje, aż planeta znów będzie celem). null — orientacja gry.
        this._lensFace = null;
        this._lensFaceNow = null;
        this._lensWasTarget = false;
        this.init();
    }
    // Pozwala ręcznie dostroić pas cienia ringu (promień/zasięg w jednostkach
    // świata, strength 0..1). Wołane też z devtoolsów przy tuningu.
    setRingShadowParams(radius, reach, strength) {
        if (Number.isFinite(Number(radius))) this._ringShadowRadius = Math.max(0, Number(radius));
        if (Number.isFinite(Number(reach))) this._ringShadowReach = Math.max(1, Number(reach));
        if (Number.isFinite(Number(strength))) this._ringShadowStrength = Math.max(0, Math.min(1, Number(strength)));
    }
    // Pas cienia ringu na tarczy tylko razem ze smugą ringu w masce: shafty włączone i ring już rzuca
    // cień (haloRingGame.js zgłasza okrąg od podpięcia brył) — przed zbudowaniem ringu tarcza nie ma
    // pasa od ringu, którego nie widać.
    _ringCastsShadow() {
        if (this.data.ladowanie) return false;
        if (!(Core3D?.perfToggles && Core3D.perfToggles.shadowShafts !== false)) return false;
        if (typeof Core3D.hasShaftRingOccluder !== 'function') return true;
        if (!this._ringOccluderKey) this._ringOccluderKey = `halo:${this.name}`;
        return Core3D.hasShaftRingOccluder(this._ringOccluderKey);
    }
    init() {
        if (!Core3D.isInitialized) return;
        // Planeta z opisu generatora (układ proceduralny — `data.gen`): mapy z wypieku układu, materiały generatora
        // (planetGenGame.js); siatki dochodzą po wypieku (_attachGen), do tego czasu grupa jest pusta.
        if (this.data?.gen) { this._initGen(); return; }
        const geometry = new THREE.SphereGeometry(1, 128, 128); const name = this.name;
        if (name !== 'earth') { this.uniforms.uSpecular.value = 0.0; this.uniforms.uSunIntensity.value = 1.1; this.uniforms.uBrightness.value = 1.0; }
        if (name === 'jupiter') { this.uniforms.uSunIntensity.value = 0.92; this.uniforms.uBrightness.value = 0.92; }
        else if (name === 'saturn') { this.uniforms.uSunIntensity.value = 0.95; this.uniforms.uBrightness.value = 0.94; }
        else if (name === 'neptune') { this.uniforms.uSunIntensity.value = 1.0; this.uniforms.uBrightness.value = 0.96; }
        else if (name === 'uranus') { this.uniforms.uSunIntensity.value = 1.0; this.uniforms.uBrightness.value = 0.96; }
        else if (name === 'mars') { this.uniforms.uSunIntensity.value = 1.04; this.uniforms.uBrightness.value = 0.95; }
        else if (name === 'mercury') { this.uniforms.uSunIntensity.value = 1.04; this.uniforms.uBrightness.value = 0.95; }
        else if (name === 'venus') { this.uniforms.uSunIntensity.value = 0.98; this.uniforms.uBrightness.value = 0.93; }
        const maps = PLANET_MAPS[this.data.ladowanie?.mapy] || PLANET_MAPS[name] || null;
        this.uniforms.uSpecular.value = maps?.specular ?? PLANET_MAPS[name]?.specular ?? this.uniforms.uSpecular.value;
        if (this.data.ladowanie?.jasnosc) this.uniforms.uBrightness.value *= this.data.ladowanie.jasnosc;

        if (name === 'earth') this.basePlanetBloom = 0.78; else if (name === 'mars') this.basePlanetBloom = 0.4; else if (name === 'jupiter') this.basePlanetBloom = 0.05; else this.basePlanetBloom = 0.2;

        const R = this.data.ladowanie?.R ?? (this.isRingAnchored ? resolveRingPlanetWorldRadius(this.data) : (this.data.r || 100) * PLANET_SIZE_MULTIPLIER);
        const mapy = mapyCiala(String(this.data.id || name), (o) => { o.x = this.data.x; o.y = -this.data.y; o.z = RING_PLANET_VISUAL_Z; o.R = R; });
        // Planeta z reguł nie ma żadnej mapy: materiał liczy barwę z liczb (`src/3d/planetaReguly/`).
        const zRegul = maps?.reguly ? materialZRegul(maps.reguly, this.uniforms) : null;
        const dayTex = zRegul ? new THREE.Texture() : loadTex(maps?.day || `assets/planety/solar/${name}/${name}_color.jpg`, mapy); dayTex.colorSpace = THREE.SRGBColorSpace; this.uniforms.dayTexture.value = dayTex;
        if (maps?.night) {
            const nightTex = loadTex(maps.night, mapy); nightTex.colorSpace = THREE.SRGBColorSpace; this.uniforms.nightTexture.value = nightTex;
            this.uniforms.specularTexture.value = maps.spec ? loadTex(maps.spec, mapy) : new THREE.Texture();
            this.uniforms.normalTexture.value = loadTex(maps.normal, mapy);
            this.uniforms.hasNightTexture.value = 1.0;
        } else {
            const empty = new THREE.Texture(); if (zRegul) this.uniforms.nightTexture.value = empty; this.uniforms.specularTexture.value = empty; this.uniforms.normalTexture.value = empty; this.uniforms.hasNightTexture.value = 0.0;
        }

        // Graf TSL wspólny dla wszystkich planet (planet3d.assets.tsl.js), wartości i tekstury
        // per planeta w this.uniforms — window.EARTH.uniforms (tło menu) bez zmian.
        // Jowisz: żywa atmosfera (jupiterAtmosphere.js — pasy z wiatrem strefowym, turbulencja, wiry, GRS).
        if (name === 'jupiter') this.jupiterAtm = new JupiterAtmosphere(this, dayTex);
        // Saturn: żywa atmosfera (saturnAtmosphere.js — pasy, wiry, sześciokąt i wiry polarne) tylko na mapie z generatora
        // (scripts/planety/saturn.py: obiekty w położeniach z src/data/saturnAtmosphere.js); `?planety=stare` — sama mapa.
        if (name === 'saturn' && maps?.atmosphere) this.saturnAtm = new SaturnAtmosphere(this, dayTex);
        // Neptun: żywa atmosfera z osobną warstwą wysokich chmur (lodowyOlbrzym.js), tylko na mapach z generatora.
        if (name === 'neptune' && maps?.wysokieChmury) this.lodowaAtm = new AtmosferaNeptuna(this, dayTex, loadTex(maps.wysokieChmury, mapy));
        // Uran: żywa atmosfera na mapie z generatora (scripts/planety/uran.py, src/data/uranAtmosfera.js).
        if (name === 'uranus' && maps?.atmosphere) this.lodowaAtm = new UranAtmosfera(this, dayTex, maps.wysokieChmury ? loadTex(maps.wysokieChmury, mapy) : null);
        if (this.lodowaAtm && this.data.pierscienie) wpiszCienPierscieni(this.data.pierscienie, this.uniforms);
        const material = zRegul ?? (this.lodowaAtm ? createLodowyMaterial(this.uniforms) : this.jupiterAtm ? createJupiterSurfaceMaterial(this.uniforms)
            : (this.data.pierscienie ? materialZCieniemPierscieni(this.data.pierscienie, this.uniforms, !!this.saturnAtm)
                : (this.saturnAtm ? createSaturnSurfaceMaterial(this.uniforms) : createPlanetSurfaceMaterial(this.uniforms))));
        this.mesh = new THREE.Mesh(geometry, material); this.group.add(this.mesh);
        // Kula z reguł czeka na chmury i dziurę gryzu (`ziemiaLot.wepnij`), inaczej duży shader kompilowałby się dwa razy.
        if (zRegul) this.mesh.visible = false;
        // Glob o średnim promieniu gruntu sięga ponad doliny terenu, w który przechodzi (`globusLadowania`).
        if (this.data.ladowanie?.glob) this.zaTerenem = odsunGlebie(material);
        if (maps?.pit) {
            // Wielki gryz: kula bez obszaru gryzu, w nim łata (ściany, dno, kołnierz) — ten sam graf i mapy.
            this.uniforms.uPitMode.value = 1.0;
            this.pit = createEarthBiteMesh(createPlanetSurfaceMaterial(earthBiteUniforms(this.uniforms, 2)));
            this.mesh.add(this.pit);
            // Elektrownia „KOREK” w gryzie (earthBitePlant.js): bryły (~0,5 s CPU) buduje rozgrzewka ekranu ładowania —
            // menu (Ziemia z gry nie jest w jego kadrze) nie czeka; bez rejestru rozgrzewki — przy pierwszej klatce.
            // Kod elektrowni (8,5 tys. linii) dopiero tutaj: Ziemia nowej gry jest z reguł i nie ma tej łaty.
            if (this._spinAxis) {
                const kod = wczytajElektrownie().then(() => {
                    Core3D.warmup?.add({ name: 'elektrownia KOREK (gryz Ziemi)', objects: () => this._ensurePlant()?.warmupMeshes() ?? [], layer: 6, phase: 'loading' });
                });
                Core3D.warmup?.track(kod);
            }
        }
        if (name === 'saturn' && !this.data.pierscienie) {
            const tilt = THREE.MathUtils.degToRad(SATURN_VISUAL_RING.tiltDeg);
            const ringTex = loadTex(SATURN_VISUAL_RING.texture);
            ringTex.colorSpace = THREE.SRGBColorSpace;

            // POPRAWKA: Zamiana wrapowania pod nowe UV
            ringTex.wrapS = THREE.ClampToEdgeWrapping; // Oś U (promień) nie może się zapętlać
            ringTex.wrapT = THREE.RepeatWrapping; // Oś V (obwód) zapętla się dookoła

            ringTex.center.set(0.5, 0.5);
            ringTex.repeat.set(1.0, 1.0); // Reset powtórzeń, niepotrzebne przy nowym mapowaniu
            ringTex.offset.x = 0.0;
            ringTex.rotation = 0.0;

            const maxAnisotropy = Number(Core3D.getMaxAnisotropy?.()) || 1;
            ringTex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));

            // POPRAWKA: Zwiększenie segmentów promieniowych na 64 (zapobiega rozciąganiu kanciastych UV)
            const ringFaceGeometry = new THREE.RingGeometry(SATURN_VISUAL_RING.innerRadius, SATURN_VISUAL_RING.outerRadius, 128, 64);
            remapRingPolarUV(ringFaceGeometry, SATURN_VISUAL_RING.innerRadius, SATURN_VISUAL_RING.outerRadius);

            const ringFaceMaterial = new THREE.MeshStandardMaterial({
                map: ringTex,

                color: 0xffffff, // Czysty biały zachowuje oryginalne kolory png
                emissive: 0x000000, // Pierścienie nie świecą w cieniu
                roughness: 0.9,
                metalness: 0.0,
                transparent: true,
                opacity: SATURN_VISUAL_RING.opacity,
                side: THREE.DoubleSide, // Widać z obu stron
                depthWrite: false,
                alphaTest: 0.01 // Pomaga ukryć totalnie niewidzialne piksele
            });

            const ringGroup = new THREE.Group();

            // POPRAWKA: Rysujemy tylko jedną płaszczyznę! Z DoubleSide i depthWrite: false
            // rysowanie grubości to gwarantowane glitche graficzne (Z-Fighting).
            const topFace = new THREE.Mesh(ringFaceGeometry, ringFaceMaterial);
            ringGroup.add(topFace);

            ringGroup.rotation.x = tilt;
            this._ringTilt = tilt;
            this.saturnRing = ringGroup;
            this.group.add(this.saturnRing);
        }

        const wypiek = maps?.reguly === 'wenus' ? chmuryWenus(this.data.ladowanie.wyglad === 'przerwy')
            : maps?.reguly === 'mars' ? chmuryMarsa() : null;
        if (maps?.clouds || wypiek) {
            const cloudTex = wypiek?.tekstura ?? loadTex(maps.clouds, mapy);
            if (wypiek) Core3D.addFxStep({ name: this.data.ladowanie.nazwa + ' — chmury globu', warm: ({ renderer }) => wypiek.warm(renderer) });
            else cloudTex.colorSpace = THREE.SRGBColorSpace;
            this.cloudUniforms = { cloudTexture: { value: cloudTex }, sunPosition: { value: new THREE.Vector3(0, 0, -50000) }, uOpacity: { value: maps.cloudOpacity ?? 0.62 }, uHazeStrength: this.uniforms.uHazeStrength, uHazeColor: this.uniforms.uHazeColor, uHazeBeta: this.uniforms.uHazeBeta, uRingShadowStrength: this.uniforms.uRingShadowStrength, uRingShadowRadius: this.uniforms.uRingShadowRadius, uRingShadowReach: this.uniforms.uRingShadowReach, uRingShadowCenter: this.uniforms.uRingShadowCenter, uSunShadowRecv: this.uniforms.uSunShadowRecv,
                // gryz: chmury nad otworem wycięte (środek gryzu w układzie chmur — _orient)
                uPitMode: { value: this.pit ? 1.0 : 0.0 }, uBite: { value: earthBiteVector() } };
            // Przezroczyste DoubleSide w jednym rysunku (jak ShaderMaterial), blend normalny.
            const cloudMat = createPlanetCloudMaterial(this.cloudUniforms);
            this.clouds = new THREE.Mesh(new THREE.SphereGeometry(1.005, 128, 128), cloudMat); this.group.add(this.clouds);
        }

        let atmColor = new THREE.Vector3(0.3, 0.6, 1.0); let sunsetTint = new THREE.Vector3(1.2, 0.4, 0.1); let atmPower = 8.0; let atmCoef = 0.470; let atmSize = 1.10;
        if (name === 'mercury') { atmColor.set(0.6, 0.6, 0.6); sunsetTint.set(0.8, 0.7, 0.6); atmPower = 10.0; }
        if (name === 'venus') { atmColor.set(0.9, 0.7, 0.2); sunsetTint.set(1.2, 0.5, 0.1); atmPower = 6.0; }
        if (name === 'mars') { atmColor.set(0.8, 0.4, 0.2); sunsetTint.set(0.2, 0.5, 1.5); atmPower = 9.0; }
        if (name === 'jupiter') { atmColor.set(0.65, 0.6, 0.5); sunsetTint.set(1.0, 0.6, 0.3); atmPower = 5.0; }
        if (name === 'saturn') { atmColor.set(0.8, 0.7, 0.5); sunsetTint.set(1.0, 0.5, 0.2); atmPower = 5.0; }
        if (name === 'uranus') { atmColor.set(0.4, 0.7, 0.8); sunsetTint.set(0.8, 0.8, 1.0); atmPower = 4.0; }
        if (name === 'neptune') { atmColor.set(0.2, 0.3, 0.9); sunsetTint.set(0.7, 0.2, 1.2); atmPower = 4.0; }
        if (name === 'earth') { atmSize = 1.05; atmPower = 9.0; }

        let hazeStrength = 0.0; const hazeColor = new THREE.Vector3(0.55, 0.72, 1.0); const hazeBeta = new THREE.Vector3(0.05, 0.10, 0.22);
        if (name === 'earth') hazeStrength = 1.0;
        if (name === 'venus') { hazeStrength = 0.85; hazeColor.set(1.0, 0.82, 0.5); hazeBeta.set(0.07, 0.11, 0.16); }
        if (name === 'mars') { hazeStrength = 0.32; hazeColor.set(0.9, 0.62, 0.42); hazeBeta.set(0.14, 0.10, 0.07); }
        if (maps?.haze) { hazeStrength = maps.haze.strength; hazeColor.fromArray(maps.haze.color); hazeBeta.fromArray(maps.haze.beta); }
        this.uniforms.uHazeStrength.value = hazeStrength;
        this.uniforms.uHazeColor.value.copy(hazeColor);
        this.uniforms.uHazeBeta.value.copy(hazeBeta);

        atmSize *= HALO_DEFAULTS.sizeMul; atmCoef = atmCoef * HALO_DEFAULTS.coefMul + HALO_DEFAULTS.coefAdd; atmPower = atmPower * HALO_DEFAULTS.powerMul + HALO_DEFAULTS.powerAdd;
        // JEDEN ŚWIAT (nowa gra): atmosfera jako bryła w scenie — powłoka z rozpraszaniem z dema planeta-zblizenie
        // (atmosferaPlanet.js); dawnej poświaty (dysk limbu, powłoka halo pre-passa) w tym trybie nie ma. Powłoka liczy
        // rozpraszanie nad tarczą, więc barwa mgiełki grafu powierzchni idzie ×0,6 — jak w demie (`setAtmosphere`).
        const atmDane = jedenSwiatOn() ? atmosferaPlanetyDane(this.data) : null;
        if (jedenSwiatOn()) {
            this.atmosphere = null;
            if (atmDane) {
                this._atmGry = new AtmosferaPlanety(atmDane, { u: this.uniforms.uHazeColor, mnoznik: ATM_HAZE_Z_POWLOKA });
                atmSize = this._atmGry.promien;
            } else atmSize = 1;
        } else if (this.isRingAnchored) {
            // Ziemia i Mars (pass ortho): poświata limbu z modelu atmosfery, jak w tle menu.
            const ringAtm = createRingAtmosphere(name, resolveRingPlanetWorldRadius(this.data));
            this.atmosphere = ringAtm.mesh;
            atmSize = ringAtm.radiusMul;
        } else {
            const atmMat = createAtmosphereMaterial(atmColor, sunsetTint, atmCoef, atmPower, HALO_DEFAULTS.sunMul, this.isRingAnchored);
            this.atmosphere = new THREE.Mesh(new THREE.SphereGeometry(atmSize, 64, 64), atmMat);
        }
        if (this.atmosphere) this.group.add(this.atmosphere);
        this.visibleRadiusMul = Math.max(1.0, atmSize, name === 'saturn' && !this.data.pierscienie ? SATURN_VISUAL_RING.outerRadius : 1.0);

        Core3D.scene.add(this.group);
        if (this.isRingAnchored) {
            // The atmosphere stays with the body in the same orthographic pass.
            // This avoids a perspective halo drifting away from the anchored ring.
            enableRingPlanetLayer(this.group);
            // Pas cienia ringu: środek obwiedni ringu „Halo” (ta sama co
            // dawnego ringu, 41 202–43 752 dla Ziemi) — analityczny pas w
            // shaderze działa zawsze, także przy ringu poza kadrem.
            const ringLayout = computeHaloRingLayout(this.data);
            this._ringShadowRadius = (ringLayout.innerRadius + ringLayout.outerRadius) * 0.5;
            // Łuk przy słonecznym brzegu tarczy: przerwa ring → planeta + 18% promienia planety. Dawne
            // 1,15 × promień ringu sięgało dalej niż cała tarcza — przyciemniało słoneczną połowę i planeta
            // wyglądała na oświetloną od terminatora (2026-10-08, A/B z jednolitą teksturą).
            const bodyR = resolveRingPlanetWorldRadius(this.data);
            this._ringShadowReach = Math.max(0, this._ringShadowRadius - bodyR) + 0.18 * bodyR;
            this._ringOuter = Number(ringLayout.outerRadius) || 0;
        } else {
            enablePlanetLayer(this.group);
            enablePlanetHaloLayer(this.atmosphere);
        }
        // powłoka jednego świata — po warstwach grupy: zostaje na warstwie 0 (pass gry, po okrętach, wspólna głębia)
        if (this._atmGry) this.group.add(...this._atmGry.siatki);
        // Powłoka powietrza między częścią dysku za planetą a częścią przed nią.
        if (this._atmGry && this.data.pierscienie) for (const m of this._atmGry.siatki) m.renderOrder = RYSUJ_POWLOKE;
        if (name === 'earth') window.EARTH = this;
    }
    // ── Planeta z opisu generatora (planetGenGame.js) ──
    _initGen() {
        this._gen = null;
        this.basePlanetBloom = 0.2;
        Core3D.scene.add(this.group);
        enablePlanetLayer(this.group);
        // Generator (21 plików) tylko dla układów proceduralnych; rozgrzewka czeka na jego wczytanie i na wypiek.
        const kod = import('./planetGenGame.js').then(({ requestGenPlanet }) => requestGenPlanet(this));
        Core3D.warmup?.track(kod);
        kod.catch((e) => console.error('[planety generatora] wczytanie', e));
    }
    // Ciało po wypieku: uniformy w kształcie DirectPlanet (te same ścieżki update / soczewki / doby), siatki ukryte do
    // końca rozgrzewki (_showGen). Olbrzym z pierścieniami: kula i pierścienie w grupie pochylonej ku kamerze.
    _attachGen(body) {
        this._gen = body;
        this.uniforms = body.uniforms;
        this.cloudUniforms = body.cloudUniforms;
        this.mesh = body.mesh;
        this.clouds = body.clouds;
        this.atmosphere = body.atm;
        this.genGas = body.gas;
        this.basePlanetBloom = body.bloom;
        this._genRingOuter = body.ring ? Number(body.spec.look.ring.outer) || 0 : 0;
        this.visibleRadiusMul = Math.max(1.0, body.visibleRadiusMul);
        for (const m of body.meshes()) m.visible = false;
        this.group.add(body.tilt);
        if (body.atm) this.group.add(body.atm);
        enablePlanetLayer(body.tilt);
        if (body.atm) enablePlanetHaloLayer(body.atm);
    }
    _showGen() {
        if (!this._gen) return;
        for (const m of this._gen.meshes()) m.visible = true;
    }
    update(dt, cam, lensOn = false) {
        if (!this.group || !cam) return;

        // Off-screen skip: if planet center is far outside camera viewport,
        // hide the entire group and skip uniform/position/rotation updates.
        // Saves dozens of draw calls + uniform uploads × ~8 planets × every frame.
        const anchoredToRing = this.isRingAnchored;
        // pochylona kamera (`?izo=` — tiltBodyPlace): planeta tła w płaszczyźnie gry, kamerą gry, bez paralaksy
        const tiltBodies = tiltBodiesOn(cam);
        const visualZ = anchoredToRing || tiltBodies || jedenSwiatOn() ? RING_PLANET_VISUAL_Z : -50000;
        this.group.position.set(this.data.x, -this.data.y, visualZ);
        const scale = this.data.ladowanie?.R ?? (anchoredToRing
            ? resolveRingPlanetWorldRadius(this.data)
            : (this.data.r || 100) * PLANET_SIZE_MULTIPLIER);
        // planeta z ringiem przy pochyleniu: tarcza w elipsie ringu (ringPlanetTiltFit); elektrownia KOREK — liny do ringu
        const tiltFit = anchoredToRing ? ringPlanetTiltFit(cam) : 1;
        // Hak obrazu ciała (BODY_IMAGE — dema warpa; promień rysowanej kuli): położenie i wielkość z obrazu (wiersze
        // `if (img)` nadpisują wynik zwykłej ścieżki); bez haka — prawdziwe miejsce, liczby bez zmian.
        const img = BODY_IMAGE.fn !== null && !lensOn
            && BODY_IMAGE.fn('planet', String(this.data.id || this.name), Number(this.data.x) || 0, Number(this.data.y) || 0, scale * tiltFit, _bodyImg) === true;
        const bodyX = img ? _bodyImg.x : this.data.x;
        const bodyY = img ? _bodyImg.y : this.data.y;
        const imgK = img ? Math.max(1e-6, _bodyImg.k) : 1;
        if (img) this.group.position.set(bodyX, -bodyY, visualZ);
        this._tiltFit = tiltFit;
        if (this.plant) this._fitPlant(tiltFit);
        const visScale = scale * tiltFit;
        this.group.scale.set(visScale, visScale, visScale);
        if (img) this.group.scale.multiplyScalar(imgK);
        // Glob o średnim promieniu gruntu sięga ponad doliny. Cień (niżej) rzuca tylko kula R, inaczej okręt w dolinie stałby w nocy.
        if (this.data.ladowanie?.glob) this.group.scale.multiplyScalar(this.data.ladowanie.glob / this.data.ladowanie.R);
        // Zgłoszenie tarczy PRZED cullingiem — analityczny cień w shaderze
        // shaftów musi działać także, gdy planeta jest poza kadrem. Z głębokością:
        // tarcza planety tła (perspektywa) idzie w masce tam, gdzie planetę widać.
        // W soczewce warpa tarczę zgłasza _lensPlace (ciało stoi gdzie indziej).
        if (!lensOn && !img && typeof Core3D.pushShaftDiscWorld === 'function') Core3D.pushShaftDiscWorld(this.data.x, this.data.y, visScale, 1, visualZ);
        if (img && typeof Core3D.pushShaftDiscWorld === 'function') Core3D.pushShaftDiscWorld(bodyX, bodyY, visScale * imgK, _bodyImg.shadow, visualZ);
        // Skok gracza: kadr i rozstawienie robi soczewka świata (applyWarpWorldLens) po wszystkich ciałach.
        if (lensOn) { this._lensPrepare(dt, scale, visualZ); return; }
        if (this._lensed) this._lensRestore();
        // (kotwica soczewki — ring „Halo”, stacje, doki na prawdziwym miejscu: clearWarpLensAnchors w updatePlanets3D)
        let offScreen = false;
        const renderCamera = anchoredToRing ? Core3D.cameraOrtho : Core3D.cameraPersp;
        if (Core3D.isFreePerspectiveCamera(cam)) {
            offScreen = !isSphereInFreeCamera(this.group.position.x, this.group.position.y, this.group.position.z,
                scale * Math.max(1.0, this.visibleRadiusMul || 1.0) * 1.05);
        } else if (anchoredToRing || tiltBodies) {
            // Culling uses the same world-space circle as the orthographic pass.
            // Test both viewports in split-screen; Core3D's shared camera ends a
            // frame on player two, so projecting against it alone can hide a
            // planet that is still visible to player one.
            const worldCullRadius = scale * Math.max(1.0, this.visibleRadiusMul || 1.0);
            const splitScreen = !!(RenderWorld.splitScreenMode && Core3D.activeCam2);
            const viewportWidth = (RenderWorld.viewWidth || 1920) / (splitScreen ? 2 : 1);
            const viewportHeight = RenderWorld.viewHeight || 1080;
            // A visible planet gets a larger keep-alive margin than a hidden
            // one needs to re-enter. This hysteresis absorbs camera shake and
            // prevents Earth from alternating visible/hidden at screen edges.
            const cullMarginPx = this._visibilityCulled ? 24 : 72;
            const primaryCullRadius = worldCullRadius + cullMarginPx /
                Math.max(0.0001, Number(cam.zoom) || 1);
            const visiblePrimary = isCircleVisibleInGameCamera(
                Number(bodyX) || 0,
                Number(bodyY) || 0,
                primaryCullRadius,
                cam,
                viewportWidth,
                viewportHeight
            );
            let visibleSecondary = false;
            if (splitScreen) {
                const secondaryCullRadius = worldCullRadius + cullMarginPx /
                    Math.max(0.0001, Number(Core3D.activeCam2.zoom) || 1);
                visibleSecondary = isCircleVisibleInGameCamera(
                    Number(bodyX) || 0,
                    Number(bodyY) || 0,
                    secondaryCullRadius,
                    Core3D.activeCam2,
                    viewportWidth,
                    viewportHeight
                );
            }
            offScreen = !visiblePrimary && !visibleSecondary;
        } else if (renderCamera) {
            const worldCullRadius = scale * Math.max(1.0, this.visibleRadiusMul || 1.0);
            _planetCullCenter.set(this.group.position.x, this.group.position.y, this.group.position.z).project(renderCamera);
            _planetCullEdgeX.set(this.group.position.x + worldCullRadius, this.group.position.y, this.group.position.z).project(renderCamera);
            _planetCullEdgeY.set(this.group.position.x, this.group.position.y + worldCullRadius, this.group.position.z).project(renderCamera);
            const ndcRadiusX = Math.max(0.001, Math.abs(_planetCullEdgeX.x - _planetCullCenter.x));
            const ndcRadiusY = Math.max(0.001, Math.abs(_planetCullEdgeY.y - _planetCullCenter.y));
            const ndcPad = this._visibilityCulled ? 0.025 : 0.08;
            offScreen =
                _planetCullCenter.x < (-1 - ndcRadiusX - ndcPad) ||
                _planetCullCenter.x > (1 + ndcRadiusX + ndcPad) ||
                _planetCullCenter.y < (-1 - ndcRadiusY - ndcPad) ||
                _planetCullCenter.y > (1 + ndcRadiusY + ndcPad);
        } else {
            const camZoom = cam.zoom || 1;
            const cullMarginPx = this._visibilityCulled ? 24 : 72;
            const planetRadius = scale * Math.max(1.0, this.visibleRadiusMul || 1.0) +
                cullMarginPx / Math.max(0.0001, Number(camZoom) || 1);
            const halfVpX = (RenderWorld.viewWidth || 1920) * 0.5 / camZoom + planetRadius;
            const halfVpY = (RenderWorld.viewHeight || 1080) * 0.5 / camZoom + planetRadius;
            const dx = bodyX - (cam.x || 0);
            const dy = bodyY - (cam.y || 0);
            offScreen = Math.abs(dx) > halfVpX || Math.abs(dy) > halfVpY;
        }
        this._visibilityCulled = offScreen;
        if (offScreen) {
            if (this.group.visible) this.group.visible = false;
            return;
        }
        if (!this.group.visible) this.group.visible = true;
        // Ta sama decyzja co chowanie grupy: planeta w kadrze = jej passy mają pracę.
        // (jeden świat: bez poświaty pre-passa halo — atmosferę rysuje powłoka w passie gry)
        if (typeof Core3D.markPlanetLayersActive === 'function') Core3D.markPlanetLayersActive(anchoredToRing, !jedenSwiatOn());

        this.uniforms.uPlanetBloom.value = this.basePlanetBloom * ((RenderWorld.devVFX && RenderWorld.devVFX.planetBloomMultiplier !== undefined) ? RenderWorld.devVFX.planetBloomMultiplier : 1.0);
        if (RenderWorld.sun) {
            const sunZ = this.group.position.z;
            this.uniforms.sunPosition.value.set(RenderWorld.sun.x, -RenderWorld.sun.y, sunZ);
            if (this.cloudUniforms) this.cloudUniforms.sunPosition.value.set(RenderWorld.sun.x, -RenderWorld.sun.y, sunZ);
            const atmU = this.atmosphere?.material?.uniforms;
            if (atmU?.uSunDir) {
                // poświata limbu (createRingAtmosphere): kierunek planeta → Słońce, w płaszczyźnie
                const dx = RenderWorld.sun.x - this.data.x;
                const dy = -(RenderWorld.sun.y - this.data.y);
                const len = Math.hypot(dx, dy) || 1;
                atmU.uSunDir.value.set(dx / len, dy / len, 0);
            } else if (atmU?.sunPosition) {
                atmU.sunPosition.value.set(RenderWorld.sun.x, -RenderWorld.sun.y, sunZ);
            }
            // powłoka atmosfery jednego świata: kierunek planeta → Słońce (środek Słońca w płaszczyźnie gry)
            if (this._atmGry) this._atmGry.ustawSlonce(RenderWorld.sun.x - this.data.x, -(RenderWorld.sun.y - this.data.y), -visualZ);
            if (img) {
                // obraz ciała (BODY_IMAGE): słońce przesunięte razem z obrazem — kierunek do słońca prawdziwy
                const sunX = RenderWorld.sun.x + (bodyX - this.data.x);
                const sunY = RenderWorld.sun.y + (bodyY - this.data.y);
                this.uniforms.sunPosition.value.set(sunX, -sunY, sunZ);
                if (this.cloudUniforms) this.cloudUniforms.sunPosition.value.set(sunX, -sunY, sunZ);
                if (!atmU?.uSunDir && atmU?.sunPosition) atmU.sunPosition.value.set(sunX, -sunY, sunZ);
            }
        }
        if (this.isRingAnchored && this._ringShadowRadius > 0) {
            // Cień ringu gaśnie razem z wyłączeniem shadow shafts (opcja Off) i do podpięcia brył ringu.
            this.uniforms.uRingShadowStrength.value = this._ringCastsShadow() ? this._ringShadowStrength : 0.0;
            this.uniforms.uRingShadowRadius.value = this._ringShadowRadius;
            this.uniforms.uRingShadowReach.value = this._ringShadowReach;
            this.uniforms.uRingShadowCenter.value.set(Number(this.data.x) || 0, -(Number(this.data.y) || 0));
            if (img) {
                // obraz ciała (BODY_IMAGE): pas cienia ringu w skali i miejscu obrazu
                this.uniforms.uRingShadowRadius.value = this._ringShadowRadius * imgK;
                this.uniforms.uRingShadowReach.value = this._ringShadowReach * imgK;
                this.uniforms.uRingShadowCenter.value.set(Number(bodyX) || 0, -(Number(bodyY) || 0));
            }
        }
        this._spin(dt);
        // Po przylocie skokiem — ustawienie tarczy z soczewki (_lensFace), inaczej orientacja gry.
        this._orient(null, this._lensFace);
        // Pochylona kamera: płaska poświata limbu planety z ringiem (createRingAtmosphere) twarzą do kamery, kierunek
        // słońca w układzie tarczy.
        const atmU = this.isRingAnchored ? this.atmosphere?.material?.uniforms : null;
        if (atmU?.uSunDir) {
            if (tiltBodies && cameraTilt(cam) && RenderWorld.sun) {
                tiltFaceQuat(cam, this.atmosphere.quaternion);
                _tiltInvQ.copy(this.atmosphere.quaternion).invert();
                atmU.uSunDir.value.applyQuaternion(_tiltInvQ);
                this._tiltFaced = true;
            } else if (this._tiltFaced) {
                this.atmosphere.quaternion.identity();
                this._tiltFaced = false;
            }
        }
    }
    _spin(dt) {
        // Lodowy olbrzym z bliska zwalnia razem ze swoją atmosferą (`tempoZOdleglosci`), inaczej chmury uciekałyby spod okrętu.
        const d = Math.max(0, Number(dt) || 0) * (this.lodowaAtm?.pace ?? 1);
        this._spinY = (this._spinY + (this._os?.doba ?? (this._spinAxis ? EARTH_SPIN.rate : 0.02)) * d) % TAU;
        this._cloudSpinY = (this._cloudSpinY + (this._spinAxis ? EARTH_SPIN.cloudRate : 0.027) * d) % TAU;
        this._ringSpinZ = (this._ringSpinZ + 0.00035 * d) % TAU;
        if (this.plant) this.plant.update(d);
        else if (this.pit && this._spinAxis && !Core3D.warmup) this._ensurePlant();
        // Atmosfera Jowisza w czasie GRY (SimClock — w pauzie stoi; dt tu to czas klatki).
        if (this.jupiterAtm) this.jupiterAtm.step();
        if (this.saturnAtm) this.saturnAtm.step();
        if (this.lodowaAtm) this.lodowaAtm.step();
        // Planeta z generatora: atmosfera olbrzyma (ten sam silnik, czas gry), pulsowanie ruin — czas klatki obrazu.
        if (this.genGas) this.genGas.step();
        if (this._gen) this.uniforms.uGsMisc.value.x = (Core3D.frameNowMs() * 0.001) % 4096;
    }
    // Obroty bryły (doba, chmury, pierścień); q — obrót przelotu soczewki nałożony na nie (albo null),
    // base — obrót tarczy celu „pod kadr” (między przelotem a dobą; albo null).
    _orient(q, base = null) {
        const turn = q || base;
        if (this.mesh) {
            if (turn) {
                this._spinQuat(this._spinY, _lensQa);
                this.mesh.quaternion.identity();
                if (q) this.mesh.quaternion.copy(q);
                if (base) this.mesh.quaternion.multiply(base);
                this.mesh.quaternion.multiply(_lensQa);
            } else if (this._spinAxis || this._os) this._spinQuat(this._spinY, this.mesh.quaternion);
            else this.mesh.rotation.set(0, this._spinY, 0);
        }
        if (this.clouds) {
            if (turn) {
                this._spinQuat(this._cloudSpinY, _lensQa);
                this.clouds.quaternion.identity();
                if (q) this.clouds.quaternion.copy(q);
                if (base) this.clouds.quaternion.multiply(base);
                this.clouds.quaternion.multiply(_lensQa);
            } else if (this._spinAxis) this._spinQuat(this._cloudSpinY, this.clouds.quaternion);
            else this.clouds.rotation.set(0, this._cloudSpinY, 0);
            // Chmury obracają się szybciej niż grunt: środek gryzu w układzie chmur.
            if (this.pit) earthBiteCenterIn(this.mesh, this.clouds, this.cloudUniforms.uBite.value);
        }
        if (this.pit && this.atmosphere?.material?.uniforms?.uBite) {
            const au = this.atmosphere.material.uniforms;
            au.uPitMode.value = 1.0;
            earthBiteCenterIn(this.mesh, this.atmosphere, au.uBite.value, au.uBiteEast.value);
        }
        if (this.saturnRing) {
            if (q) {
                _lensEuler.set(this._ringTilt, 0, this._ringSpinZ);
                _lensQa.setFromEuler(_lensEuler);
                this.saturnRing.quaternion.copy(q).multiply(_lensQa);
            } else this.saturnRing.rotation.set(this._ringTilt, 0, this._ringSpinZ);
        }
    }
    // Kąt doby i chmur z zewnątrz — tło menu przy cięciu na grę (menuBackdrop3D.js stop()): to ta sama Ziemia (doba wokół
    // osi ringu, ta sama baza), więc gryz i lądy nie przeskakują w przenikaniu ostatniej klatki lotu intro.
    setSpin(spin, cloudSpin = spin) {
        if (!this._spinAxis || !Number.isFinite(spin)) return;
        const c = Number.isFinite(cloudSpin) ? cloudSpin : spin;
        this._spinY = ((spin % TAU) + TAU) % TAU;
        this._cloudSpinY = ((c % TAU) + TAU) % TAU;
    }
    // Elektrownia „KOREK” na dnie gryzu: dziecko kuli (doba, soczewka), uniformy słońca / gryzu / maski słońca dzielone
    // z kulą. Ring „Halo” w układzie Ziemi jest równikowy (earthSpin.js), więc przekaźnik odbiornik → ring i liny wind
    // są stałe (attachRing). Warstwa passa ring-planet jak reszta bryły (grupa dostała ją w init przed elektrownią).
    _ensurePlant() {
        if (this.plant || !this.pit || !this._spinAxis || !this.mesh || !elektrownia) return this.plant;
        const { EarthBitePlant, createPlantLook, PLANT_DEFAULTS } = elektrownia;
        // ring w jednostkach kuli: przy pochyleniu kula jest mniejsza (ringPlanetTiltFit), a ring nie — liny wind
        // i przekaźnik sięgają ringu z promieniem ringInnerR / skala (_fitPlant przebudowuje przy zmianie pochylenia)
        const fit = this._tiltFit > 0 ? this._tiltFit : ringPlanetTiltFitDefault();
        this.plant = new EarthBitePlant(this.uniforms, { look: createPlantLook({ ringInnerR: PLANT_DEFAULTS.ringInnerR / fit }) });
        this.plant._tiltFit = fit;
        this.plant.attachRing(this._spinAxis);
        this.mesh.add(this.plant.group);
        if (this.isRingAnchored) enableRingPlanetLayer(this.plant.group);
        else enablePlanetLayer(this.plant.group);
        return this.plant;
    }
    // Elektrownia KOREK przy innej tarczy (pochylenie ↔ z góry, klawisz K): wewnętrzna krawędź ringu w jednostkach kuli
    // = ringInnerR / skala — przebudowa brył (applyLook, ~0,5 s CPU; tylko przy przełączeniu) i przekaźnika.
    _fitPlant(fit) {
        const plant = this.plant;
        if (!plant || !(fit > 0) || Math.abs((plant._tiltFit || 1) - fit) < 1e-6) return;
        plant._tiltFit = fit;
        plant.look.ringInnerR = elektrownia.PLANT_DEFAULTS.ringInnerR / fit;
        plant.applyLook();
        if (this._spinAxis) plant.attachRing(this._spinAxis);
    }
    // Obrót doby o kąt `angle` (oś Y sceny albo — Ziemia — oś ringu, earthSpin.js) do kwaternionu `out`.
    _spinQuat(angle, out) {
        if (this._spinAxis) return earthSpinQuaternion(angle, this._spinAxis, this._spinBase, out);
        const sun = RenderWorld.sun;
        if (this._os && sun) return kwaternionOsi(this.name, sun.x - this.data.x, this.data.y - sun.y, angle, out);
        return out.setFromAxisAngle(_lensYAxis, angle);
    }
    // Soczewka: rekord ciała w tej klatce (prawdziwy środek, promień kuli, skala prawdziwego widoku, bramka ringu).
    _lensPrepare(dt, scale, visualZ) {
        this._spin(dt);
        const L = WARP_WORLD_LENS;
        const b = this.lensBody;
        b.x = Number(this.data.x) || 0;
        b.y = Number(this.data.y) || 0;
        b.r = scale;
        // Promień z ringiem „Halo” (obwiednia ringu) albo z pierścieniem Saturna (ring jedzie w kotwicy skalą obrazu planety):
        // cięciwa kursu przy przelocie nad ciałem (worldLens.js: warpLensChordAlong — tarcza z ringiem pod statkiem) i kieszeń
        // kadłuba ciała blisko statku na starcie (worldLens.js: pocket).
        b.rExt = this.isRingAnchored ? Math.max(scale, this._ringOuter || 0)
            : (this.saturnRing ? scale * SATURN_VISUAL_RING.outerRadius : (this._genRingOuter ? scale * this._genRingOuter : 0));
        b.z = visualZ;
        b.flat = this.isRingAnchored ? L.zoom : L.focal / Math.max(1, L.camZ - visualZ);
        let gate = 1;
        if (this.isRingAnchored && this._ringOuter > 0) {
            // Prawdziwy ring (z portem K-7) w kadrze albo tuż za nim — planeta zostaje przy nim (inaczej
            // odjechałaby z ringu): soczewka bierze ją dopiero, gdy ring wyjdzie z kadru.
            const hw = L.W * 0.5 / L.zoom;
            const hh = L.H * 0.5 / L.zoom;
            const ex = Math.max(0, Math.abs(b.x - L.camX) - hw);
            const ey = Math.max(0, Math.abs(b.y - L.camY) - hh);
            const gapPx = (Math.sqrt(ex * ex + ey * ey) - (this._ringOuter + LENS_RING_EXTENT)) * L.zoom;
            gate = lensSmooth01(gapPx / Math.max(1, LENS_GATE_RAMP * Math.min(L.W, L.H)));
        }
        // Ring decyduje tylko o WEJŚCIU w soczewkę (planeta startu stoi przy swoim ringu, póki ring jest w kadrze).
        // Bramka raz otwarta w tym skoku zostaje otwarta (user 2026-10-19: „mijane planety dziwnie skaczą, planeta
        // docelowa pokazuje się, znika i znowu wskakuje”): dawniej ring wchodzący w kadr przy przelocie (Mars) i przy
        // dolocie (cel) w 2–3 klatkach wyrywał planetę z soczewki na prawdziwe miejsce — setki tysięcy jednostek
        // w bok, przy zoomie 0,3 skok o ~20 tys. px. Ciało w soczewce wraca na prawdziwe miejsce z β (wyjście).
        if (b.gateOpenSession === _warpLens.session) gate = 1;
        // Ring wchodzi w kadr (przed otwarciem) — planeta wraca od razu; ring wychodzi (statek w skoku mija go
        // w ~0,05 s) — planeta wjeżdża w soczewkę płynnie (zza kadru, bez szarpnięcia).
        if (!this._lensed || gate <= b.gate) b.gate = gate;
        else b.gate += (gate - b.gate) * (1 - Math.exp(-Math.max(0, Number(dt) || 0) / LENS_GATE_OPEN));
        if (b.gate >= 0.999) { b.gate = 1; b.gateOpenSession = _warpLens.session; }
        b.ready = true;
    }
    // Soczewka: wynik (b.out) → kadr po rulonie, grupa w głębokości passa ciała, obrót przelotu, słońce, cienie.
    _lensPlace() {
        const L = WARP_WORLD_LENS;
        const b = this.lensBody;
        const o = b.out;
        const anchored = this.isRingAnchored;
        const fit = lensFitView(o, Math.max(1, this.visibleRadiusMul || 1));
        this._lensed = true;
        this._visibilityCulled = fit.off;
        // j. świata na px w głębokości ciała (płaszczyzna gry: 1 / zoom; tło: perspektywa kamery passa).
        const lw = lensImageToWorld(L, o.x, o.y, b.z, anchored, _lensWorld);
        const k = lw.k;
        const lwx = lw.x;
        const lwy = lw.y;
        // Maska słońca i cień ringu czytają płaszczyznę gry pod pikselem — w soczewce to nie punkt ciała.
        const real = 1 - o.beta;
        // Tarcza w smugach słońca idzie za ciałem w kadrze skoku i gaśnie z β jak maska i pas ringu
        // (dawniej zostawała w prawdziwym miejscu — przy wejściu w soczewkę i wylocie z niej smuga stała
        // obok planety); kierunek smugi z prawdziwego środka. Także poza kadrem — smuga sięga dalej.
        if (real > 1e-3 && typeof Core3D.pushShaftDiscWorld === 'function') {
            Core3D.pushShaftDiscWorld(lwx, lwy, Math.max(1e-3, fit.size * k), real, b.z, b.x, b.y);
        }
        const turned = o.angle > 1e-5;
        if (turned) { _lensAxis.set(o.ax, o.ay, 0); _lensQ.setFromAxisAngle(_lensAxis, o.angle); }
        // Kotwica soczewki planety (worldLens.js: WARP_LENS_ANCHORS — writeLensAnchor): ring „Halo” jedzie z nią
        // (haloRingGame.js: środek obrazu, skala obrazu do prawdziwego promienia kuli, obrót przelotu, udział prawdziwego
        // widoku), stacje (stations3D.js) i doki portu (portDocks3D.js) — ta sama skala w płaszczyźnie gry.
        const an = writeLensAnchor(this._anchor, L, b, fit.size, !fit.off);
        an.turned = anchored && turned;
        if (an.turned) { if (!an.q) an.q = new THREE.Quaternion(); an.q.copy(_lensQ); }
        if (fit.off) {
            if (this.group.visible) this.group.visible = false;
            return;
        }
        if (!this.group.visible) this.group.visible = true;
        if (typeof Core3D.markPlanetLayersActive === 'function') Core3D.markPlanetLayersActive(anchored, true);
        this.group.position.set(lwx, -lwy, b.z);
        // × tarcza przy pochyleniu (ringPlanetTiltFit — ta sama co poza soczewką; ring jedzie z kotwicą bez niej)
        const s = Math.max(1e-3, fit.size * k) * (anchored ? (this._tiltFit || 1) : 1);
        this.group.scale.set(s, s, s);
        // Obrót przelotu na bryle (poświata limbu — płaski dysk — zostaje twarzą do kamery; cel go nie ma — worldLens.js).
        // Cel: tarcza obrócona pasami do statku (demo) — wchodzi z β (cel wlatuje do kadru zza krawędzi), przy przylocie
        // (L.exitAge ≥ 0) zostaje zamrożona i po skoku jest własną orientacją planety (_lensFace) — user 2026-10-19: „przy
        // wejściu planeta się obraca, a powinna być taka sama, jak mi się pokazała”. Dawniej wracała z β do orientacji gry.
        // (obrót przelotu `turned` / _lensQ — wyżej, wspólny z ringiem)
        let base = this._lensFace;
        // (planeta z pierścieniami — bez obrotu tarczy: cień pierścieni na tarczy liczy się w płaszczyźnie równika kuli)
        if (o.isTarget && !this.saturnRing && !this._genRingOuter && !this._os) {
            if (!this._lensFaceNow) this._lensFaceNow = new THREE.Quaternion();
            if (!(L.exitAge >= 0) || !this._lensWasTarget) {
                lensFaceQuat(L.shipX - b.x, b.y - L.shipY, LENS_TARGET_FACE, _lensQo);
                if (this._lensFace) this._lensFaceNow.copy(this._lensFace); else this._lensFaceNow.identity();
                this._lensFaceNow.slerp(_lensQo, o.beta);
            }
            this._lensWasTarget = true;
            base = this._lensFaceNow;
        }
        this._orient(turned ? _lensQ : null, base);
        // Słońce obraca się razem z bryłą (demo: słońce w układzie ciała — terminator jedzie z przelotem).
        const sd = lensSunDir(b.x, b.y, turned ? _lensQ : null);
        const gp = this.group.position;
        this.uniforms.sunPosition.value.set(gp.x + _lensSun.x * sd, gp.y + _lensSun.y * sd, gp.z + _lensSun.z * sd);
        if (this.cloudUniforms) this.cloudUniforms.sunPosition.value.copy(this.uniforms.sunPosition.value);
        const atmU = this.atmosphere?.material?.uniforms;
        // powłoka jednego świata: słońce obrócone razem z bryłą (jak powierzchnia)
        if (this._atmGry) this._atmGry.ustawSlonce(_lensSun.x, _lensSun.y, _lensSun.z);
        if (atmU?.uSunDir) {
            const l = Math.sqrt(_lensSun.x * _lensSun.x + _lensSun.y * _lensSun.y) || 1;
            atmU.uSunDir.value.set(_lensSun.x / l, _lensSun.y / l, 0);
        } else if (atmU?.sunPosition) {
            atmU.sunPosition.value.copy(this.uniforms.sunPosition.value);
        }
        this.uniforms.uSunShadowRecv.value = anchored ? real : 0;
        if (anchored && atmU?.uSunShadowRecv) atmU.uSunShadowRecv.value = real;
        if (anchored && this._ringShadowRadius > 0) {
            this.uniforms.uRingShadowStrength.value = (this._ringCastsShadow() ? this._ringShadowStrength : 0.0) * real;
            this.uniforms.uRingShadowRadius.value = this._ringShadowRadius;
            this.uniforms.uRingShadowReach.value = this._ringShadowReach;
            this.uniforms.uRingShadowCenter.value.set(b.x, -b.y);
        }
        this.uniforms.uPlanetBloom.value = this.basePlanetBloom * ((RenderWorld.devVFX && RenderWorld.devVFX.planetBloomMultiplier !== undefined) ? RenderWorld.devVFX.planetBloomMultiplier : 1.0);
    }
    _lensRestore() {
        this._lensed = false;
        this.uniforms.uSunShadowRecv.value = this.isRingAnchored ? 1.0 : 0.0;
        const atmU = this.atmosphere?.material?.uniforms;
        if (this.isRingAnchored && atmU?.uSunShadowRecv) atmU.uSunShadowRecv.value = 1.0;
        // Cel tego skoku: jego ustawienie tarczy zostaje własną orientacją planety (bez obrotu przy końcu soczewki).
        if (this._lensWasTarget && this._lensFaceNow) {
            if (!this._lensFace) this._lensFace = new THREE.Quaternion();
            this._lensFace.copy(this._lensFaceNow);
        }
        this._lensWasTarget = false;
        this._orient(null, this._lensFace);
    }
    dispose() { if (this.group && this.group.parent) this.group.parent.remove(this.group); }
}

const _moonPlace = { x: 0, y: 0 };
class DirectMoon {
    constructor(parentData, tune = MOON_TUNE) {
        this.parentData = parentData || null;
        this.tune = tune || MOON_TUNE;
        const parentKey = String(parentData?.id || parentData?.name || '').toLowerCase();
        this.isRingAnchored = RING_PLANET_NAMES.has(parentKey);
        this.group = new THREE.Group();
        this.group.position.z = this.isRingAnchored || jedenSwiatOn()
            ? RING_PLANET_VISUAL_Z
            : (Number(this.tune?.z ?? MOON_TUNE.z) || MOON_TUNE.z);
        this.mesh = null;
        this.halo = null;
        const spinPeriodSec = Math.max(1, Number(this.tune?.spinPeriodSec) || MOON_TUNE.spinPeriodSec);
        this.spinSpeed = (Math.PI * 2) / spinPeriodSec;
        // Węzeł gry (systemMap) — kąt i promień orbity; bez wpisu: faza strojenia albo 0 (deterministycznie) — moonOrbit.js.
        this.gameNode = moonGameNode(this.tune);
        this.orbitAngle = moonStartAngle(this.tune, this.gameNode);
        // A/B: dawny obieg (`?ksiezyce=orbita`) — od kąta węzła, całkowany z dt klatki (adres strony — też w workerze).
        this.orbits = moonOrbits(this.gameNode, RenderWorld.pageSearch);
        this._spinAngle = 0;
        // Soczewka świata w skoku gracza (worldLens.js): rekord ciała; `parent` = rekord planety (initPlanets3D).
        this.lensBody = newLensBody(this.tune?.id || 'moon', 'moon');
        // Kotwica soczewki (klucz = węzeł gry księżyca: 'luna', 'io', 'ganimedes'… — id portu ruchu v2 i doku E14).
        this._anchor = warpLensAnchorSlot(this.tune?.mapId || this.tune?.id || 'moon');
        this._lensed = false;
        this.init();
    }
    init() {
        if (!Core3D.isInitialized) return;
        const geometry = new THREE.SphereGeometry(1, 96, 96);
        // Mapy z MOON_MAPS (planetMaps.js): z generatora — dzień, noc (światła wg roli księżyca w ekonomii)
        // i normalne → materiał moonSurface.tsl.js; `?planety=stare` — dawny MeshStandardMaterial (mapa
        // i wypukłości, bez nocy).
        const maps = MOON_MAPS[String(this.tune?.id || 'moon')] || MOON_MAPS.moon;
        // Promień bryły ustawia dopiero `update`, do tego czasu mapy są pełne.
        const mapy = mapyCiala(String(this.tune?.id || 'moon'), (o) => { const p = this.group.position, s = this.mesh?.scale.x ?? 1; o.x = p.x; o.y = p.y; o.z = p.z; o.R = s === 1 ? 0 : s; });
        const colorTex = maps.day ? loadTex(maps.day, mapy) : null;
        if (colorTex) colorTex.colorSpace = THREE.SRGBColorSpace;
        let material;
        if (maps.night) {
            const nightTex = loadTex(maps.night, mapy);
            nightTex.colorSpace = THREE.SRGBColorSpace;
            const normalTex = maps.normal ? loadTex(maps.normal, mapy) : null;
            // Księżyc przy ringu wchodzi co orbitę w cień planety — maska Core3D gasi mu światło
            // bezpośrednie (zaćmienie), otoczenie zostaje, światła nocne się zapalają. Słońcu gry
            // (DirectSun — powstaje przed księżycami) materiał podmienia kierunek na płaszczyznę gry.
            setMoonSunLight(Core3D._sunShadowLight);
            material = createMoonSurfaceMaterial({ map: colorTex, nightMap: nightTex, normalMap: normalTex,
                normalScale: Number(maps.normalScale) || 1, sunMask: this.isRingAnchored });
        } else {
            const bumpTex = maps.bump ? loadTex(maps.bump, mapy) : null;
            material = new THREE.MeshStandardMaterial({
                map: colorTex || null,
                bumpMap: bumpTex || null,
                bumpScale: Number(maps.bumpScale) || 0.07,
                roughness: 0.98,
                metalness: 0.0,
                color: 0xffffff
            });
            if (this.isRingAnchored) applySunShadowToBuiltinMaterial(material, 'direct');
        }
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        this.group.add(this.mesh);

        const haloColor = new THREE.Color(Number(this.tune?.haloColor) || 0x9ebbe0);
        const glowColor = new THREE.Vector3(haloColor.r, haloColor.g, haloColor.b);
        const sunsetTint = glowColor.clone().multiplyScalar(0.72);
        const haloMaterial = createAtmosphereMaterial(
            glowColor,
            sunsetTint,
            MOON_HALO_DEFAULTS.coef,
            MOON_HALO_DEFAULTS.power,
            MOON_HALO_DEFAULTS.sunMul,
            this.isRingAnchored
        );
        this.halo = new THREE.Mesh(
            new THREE.SphereGeometry(MOON_HALO_DEFAULTS.size, 48, 48),
            haloMaterial
        );
        this.halo.name = `MoonHalo:${String(this.tune?.id || 'moon')}`;
        this.group.add(this.halo);

        Core3D.scene.add(this.group);
        if (this.isRingAnchored) enableRingPlanetLayer(this.group);
        else {
            enablePlanetLayer(this.group);
            enablePlanetHaloLayer(this.halo);
        }
    }
    update(dt, cam, lensOn = false) {
        if (!this.group || !this.parentData) return;
        const parentX = Number(this.parentData.x);
        const parentY = Number(this.parentData.y);
        if (!Number.isFinite(parentX) || !Number.isFinite(parentY)) {
            // Bez pozycji nie wiemy, gdzie jest — zachowawczo pass zostaje.
            if (typeof Core3D.markPlanetLayersActive === 'function') Core3D.markPlanetLayersActive(this.isRingAnchored, true);
            return;
        }

        const parentR = this.isRingAnchored
            ? resolveRingPlanetWorldRadius(this.parentData)
            : Math.max(100, Number(this.parentData.r) || 2800);
        // Miejsce = węzeł gry (moonOrbit.js; strojenie tylko odsuwa — Io spod ringu Jowisza), obieg tylko bez węzła / A/B.
        const orbitRadius = moonOrbitRadius(this.tune, this.gameNode, parentR);
        if (this.orbits) {
            this.orbitAngle = (this.orbitAngle + moonOrbitSpeed(this.tune) * Math.max(0, Number(dt) || 0)) % (Math.PI * 2);
        }
        const place = moonPlaceInto(_moonPlace, parentX, parentY, this.orbitAngle, orbitRadius);
        const mx = place.x;
        const my = place.y;
        // Hak obrazu ciała (BODY_IMAGE — dema warpa): środek (ix, iy) i wielkość obrazu (mk) — wiersze `if (img)` nadpisują
        // wynik zwykłej ścieżki; kierunek do słońca z prawdziwego środka (mx, my). Bez haka liczby bez zmian.
        let ix = mx;
        let iy = my;
        let mk = 1;
        const img = BODY_IMAGE.fn !== null && !lensOn && !!this.mesh
            && BODY_IMAGE.fn('moon', String(this.tune?.id || 'moon'), mx, my, moonBodyRadius(this.tune, parentR, this.isRingAnchored), _bodyImg) === true;
        const imgShadow = img ? _bodyImg.shadow : 1;
        if (img) {
            ix = _bodyImg.x;
            iy = _bodyImg.y;
            mk = Math.max(1e-6, _bodyImg.k);
        }
        // pochylona kamera (`?izo=` — tiltBodyPlace): księżyc tła w płaszczyźnie gry, kamerą gry
        const z = this.isRingAnchored || tiltBodiesOn(cam) || jedenSwiatOn()
            ? RING_PLANET_VISUAL_Z
            : (Number(this.tune?.z ?? MOON_TUNE.z) || MOON_TUNE.z);
        this.group.position.set(mx, -my, z);
        if (img) this.group.position.set(ix, -iy, z);

        if (this.mesh) {
            // Słońce księżyca w płaszczyźnie gry, jak planet (moonSurface.tsl.js: dzień i zmrok świateł nocnych
            // z kierunku Słońce − środek, z = 0) — ciemna połowa przechodzi prosto w smugę cienia za ciałem.
            if (RenderWorld.sun) setMoonSunDirection(this.mesh.material, RenderWorld.sun.x - mx, -(RenderWorld.sun.y - my), 0);
            // promień bryły (src/data/moonBodies.js — ten sam liczy gra: zwolnienie skoku przy mijanym księżycu)
            const scale = moonBodyRadius(this.tune, parentR, this.isRingAnchored);
            this.mesh.scale.set(scale, scale, scale);
            if (img) this.mesh.scale.multiplyScalar(mk);
            // Z głębokością (księżyc tła — tam, gdzie go widać); w soczewce tarczę zgłasza _lensPlace.
            if (!lensOn && !img && typeof Core3D.pushShaftDiscWorld === 'function') Core3D.pushShaftDiscWorld(mx, my, scale, 1, z);
            if (img && typeof Core3D.pushShaftDiscWorld === 'function') Core3D.pushShaftDiscWorld(ix, iy, scale * mk, imgShadow, z);
            this._spinAngle = (this._spinAngle + this.spinSpeed * Math.max(0, Number(dt) || 0)) % TAU;
            // Skok gracza: kadr i rozstawienie robi soczewka świata (applyWarpWorldLens).
            if (lensOn) { this._lensPrepare(mx, my, z, scale); return; }
            if (this._lensed) this._lensRestore();
            this.mesh.rotation.set(0, this._spinAngle, 0);
            if (this.halo) {
                this.halo.scale.set(scale, scale, scale);
                if (img) this.halo.scale.multiplyScalar(mk);
                if (RenderWorld.sun) {
                    this.halo.material.uniforms.sunPosition.value.set(RenderWorld.sun.x, -RenderWorld.sun.y, z);
                    // obraz ciała (BODY_IMAGE): słońce przesunięte razem z obrazem — kierunek prawdziwy
                    if (img) this.halo.material.uniforms.sunPosition.value.set(RenderWorld.sun.x + (ix - mx), -(RenderWorld.sun.y + (iy - my)), z);
                }
            }
            // Księżyc nie ma własnego cullingu (frustum robi three), więc flagę
            // warstw liczymy osobno — z promieniem poświaty i szerokim marginesem.
            if (typeof Core3D.markPlanetLayersActive === 'function'
                && isBodyLikelyOnScreen(ix, iy, z, scale * mk * MOON_HALO_DEFAULTS.size, this.isRingAnchored, cam)) {
                Core3D.markPlanetLayersActive(this.isRingAnchored, true);
            }
        } else if (typeof Core3D.markPlanetLayersActive === 'function') {
            Core3D.markPlanetLayersActive(this.isRingAnchored, true);
        }
    }
    _lensPrepare(mx, my, z, scale) {
        const L = WARP_WORLD_LENS;
        const b = this.lensBody;
        b.x = mx;
        b.y = my;
        b.r = scale;
        b.z = z;
        b.flat = this.isRingAnchored ? L.zoom : L.focal / Math.max(1, L.camZ - z);
        b.gate = 1;
        b.ready = true;
    }
    _lensPlace() {
        const L = WARP_WORLD_LENS;
        const b = this.lensBody;
        const o = b.out;
        const fit = lensFitView(o, MOON_HALO_DEFAULTS.size);
        this._lensed = true;
        writeLensAnchor(this._anchor, L, b, fit.size, !fit.off);
        // Księżyc w soczewce stoi przy statku w płaszczyźnie gry — nie rzuca cienia (mapa cienia słońca).
        if (this.mesh) this.mesh.castShadow = false;
        const lw = lensImageToWorld(L, o.x, o.y, b.z, this.isRingAnchored, _lensWorld);
        const k = lw.k;
        const lwx = lw.x;
        const lwy = lw.y;
        // Tarcza w smugach słońca za ciałem w kadrze skoku, gaśnie z β (jak planety — DirectPlanet._lensPlace).
        const real = 1 - o.beta;
        if (this.mesh && real > 1e-3 && typeof Core3D.pushShaftDiscWorld === 'function') {
            Core3D.pushShaftDiscWorld(lwx, lwy, Math.max(1e-3, fit.size * k), real, b.z, b.x, b.y);
        }
        if (fit.off || !this.mesh) {
            if (this.group.visible) this.group.visible = false;
            return;
        }
        if (!this.group.visible) this.group.visible = true;
        if (typeof Core3D.markPlanetLayersActive === 'function') Core3D.markPlanetLayersActive(this.isRingAnchored, true);
        this.group.position.set(lwx, -lwy, b.z);
        const s = Math.max(1e-3, fit.size * k);
        this.mesh.scale.set(s, s, s);
        if (this.halo) this.halo.scale.set(s, s, s);
        const turned = o.angle > 1e-5;
        if (turned) {
            _lensAxis.set(o.ax, o.ay, 0);
            _lensQ.setFromAxisAngle(_lensAxis, o.angle);
            _lensQa.setFromAxisAngle(_lensYAxis, this._spinAngle);
            this.mesh.quaternion.copy(_lensQ).multiply(_lensQa);
        } else {
            this.mesh.rotation.set(0, this._spinAngle, 0);
        }
        const sd = lensSunDir(b.x, b.y, turned ? _lensQ : null);
        if (this.halo?.material?.uniforms?.sunPosition) {
            const gp = this.group.position;
            this.halo.material.uniforms.sunPosition.value.set(gp.x + _lensSun.x * sd, gp.y + _lensSun.y * sd, gp.z + _lensSun.z * sd);
        }
        // Słońce powierzchni obrócone z bryłą, jak poświata (moonSurface.tsl.js).
        setMoonSunDirection(this.mesh.material, _lensSun.x, _lensSun.y, _lensSun.z);
    }
    _lensRestore() {
        this._lensed = false;
        if (this.mesh) this.mesh.castShadow = true;
        if (!this.group.visible) this.group.visible = true;
    }
    dispose() {
        if (this.group && this.group.parent) this.group.parent.remove(this.group);
    }
}

// MAŁE CIAŁA (src/data/smallBodies.js: Ceres, Westa, Pallas, Hygiea, Psyche, Pluton, Charon — 2026-10-12, plan
// docs/PLAN-pas-realizm.md, strumień C). Ciało stoi w PŁASZCZYŹNIE GRY (pass ring-planet, warstwa 6, kamera ortho —
// bez paralaksy: stacja Unii Pasa obok tarczy jest w prawdziwym miejscu), środek POD płaszczyzną (szczyt bryły
// `SMALL_BODY_TOP_Z`): w kamerach 3D okręty przelatują nad bryłą, nie przez nią. Materiał księżyców (moonSurface.tsl.js:
// słońce w płaszczyźnie gry, maska słońca, noc czarna ze światłami mapy nocy) — wariant z maską jak księżyce przy
// ringach, więc ten sam program co Luna; Psyche tylko inne wartości metalness / roughness (uniformy materiału).
// Kształt: siatka kuli przesunięta na CPU wg mapy promienia (SMALL_BODY_MAPS[id].shape: d = r / R − 1, 16 bitów RG)
// raz po wczytaniu — układ atrybutów jak kula, pipeline wspólny. Bez mapy kształtu — kula ze skalą osi (`axes`).
const SMALL_BODY_TOP_Z = -400;      // [j.] szczyt bryły pod płaszczyzną gry (kadłuby gry: z ≈ −10…15)
// Doba w grze: pierwiastek z prawdziwej (Ceres 9 h → ~81 s, Psyche 4,2 h → ~55 s, Pluton 6,4 doby → ~330 s)
function smallBodySpinPeriodSec(hours) {
    const h = Math.max(0.5, Number(hours) || 9);
    return Math.max(45, Math.min(600, 60 * Math.sqrt(h / 5)));
}
// Pluton: cienka niebieska mgiełka (warstwy zamglenia z New Horizons) — poświata jak księżyce, słabsza.
const SMALL_BODY_HALO = Object.freeze({ pluto: Object.freeze({ color: 0x7aa6ff, size: 1.035, coef: 0.42, power: 11.0, sunMul: 0.55 }) });
const _smallEuler = new THREE.Euler();
const _smallQ = new THREE.Quaternion();

class DirectSmallBody {
    /**
     * data — obiekt ciała w grze (x, y, r = promień średni w j. świata, angle, def = wpis smallBodies.js);
     * w soczewce warpa `data` porównuje się z celem skoku (WARP_WORLD_LENS.target).
     */
    constructor(data) {
        this.data = data;
        this.def = data?.def || {};
        this.id = String(this.def.id || data?.id || 'ceres');
        this.group = new THREE.Group();
        this.mesh = null;
        this.halo = null;
        this.spinSpeed = TAU / smallBodySpinPeriodSec(this.def.rotationHours);
        // Pluton: obrót wsteczny (nachylenie 120° = 60° z odwróconą dobą)
        if (this.id === 'pluto' || this.id === 'charon') this.spinSpeed = -this.spinSpeed;
        this.tilt = THREE.MathUtils.degToRad(Number(this.def.obliquityDeg) || 0);
        this._spinAngle = (Number(this.def.angle) || 0) * 3.1;
        this._extent = 1;          // promień obwiedni / promień średni (po kształcie)
        this._inner = 1;           // najmniejszy promień bryły / promień średni (tarcza w masce słońca)
        this.lensBody = newLensBody(this.id, 'small');
        // Kotwica soczewki (klucz = id ciała: stacja Unii i dok portu przy Ceres / Weście jadą z obrazem ciała).
        this._anchor = warpLensAnchorSlot(this.id);
        this._lensed = false;
        this.init();
    }
    init() {
        if (!Core3D.isInitialized) return;
        const maps = SMALL_BODY_MAPS[this.id] || SMALL_BODY_MAPS.ceres;
        const colorTex = loadTex(maps.day);
        colorTex.colorSpace = THREE.SRGBColorSpace;
        const nightTex = loadTex(maps.night);
        nightTex.colorSpace = THREE.SRGBColorSpace;
        const normalTex = maps.normal ? loadTex(maps.normal) : null;
        setMoonSunLight(Core3D._sunShadowLight);
        const material = createMoonSurfaceMaterial({ map: colorTex, nightMap: nightTex, normalMap: normalTex,
            normalScale: Number(maps.normalScale) || 1, sunMask: true, roughness: Number(maps.roughness) || 0.98 });
        if (Number.isFinite(maps.metalness)) material.metalness = maps.metalness;
        material.name = `${material.name}:${this.id}`;
        const geometry = new THREE.SphereGeometry(1, SMALL_BODY_SEGMENTS.w, SMALL_BODY_SEGMENTS.h);
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.name = `SmallBody:${this.id}`;
        // Cień bryły na okrętach daje maska słońca (smuga z pushShaftDiscWorld) — do mapy cienia ciało nie wchodzi
        // (warstwa 6). Cienia okrętów i stacji NA ciele nie ma (receiveShadow false): bryła leży głęboko pod
        // płaszczyzną gry, więc ukośne światło mapy cienia kładło czarną plamę stacji kilka kilometrów obok niej.
        this.mesh.castShadow = false;
        this.mesh.receiveShadow = false;
        this.group.add(this.mesh);
        const axes = Array.isArray(this.def.axes) ? this.def.axes : [1, 1, 1];
        if (maps.shape && maps.shapeRange) {
            this._axes = [1, 1, 1];
            this._extent = Math.max(1, 1 + maps.shapeRange[1]);
            this._inner = Math.max(0.5, 1 + maps.shapeRange[0]);
            loadSmallBodyShape(maps.shape, maps.shapeRange).then((shape) => {
                if (!this.mesh) return;
                this._extent = displaceSmallBodyGeometry(this.mesh.geometry, shape);
                let lo = Infinity;
                for (let i = 0; i < shape.d.length; i++) if (shape.d[i] < lo) lo = shape.d[i];
                this._inner = Math.max(0.5, 1 + lo);
            }).catch((err) => console.warn(`[małe ciała] ${this.id}: mapa kształtu`, err));
        } else {
            this._axes = axes;
            this._extent = Math.max(axes[0], axes[1], axes[2]);
            this._inner = Math.min(axes[0], axes[1], axes[2]);
        }
        const halo = SMALL_BODY_HALO[this.id];
        if (halo) {
            const c = new THREE.Color(halo.color);
            const glow = new THREE.Vector3(c.r, c.g, c.b);
            this.halo = new THREE.Mesh(new THREE.SphereGeometry(halo.size, 48, 48),
                createAtmosphereMaterial(glow, glow.clone().multiplyScalar(0.72), halo.coef, halo.power, halo.sunMul, true));
            this.halo.name = `SmallBodyHalo:${this.id}`;
            this.group.add(this.halo);
        }
        Core3D.scene.add(this.group);
        enableRingPlanetLayer(this.group);
    }
    _place(x, y, scale) {
        const r = scale;
        this.group.position.set(x, -y, SMALL_BODY_TOP_Z - r * this._extent);
        this.mesh.scale.set(r * this._axes[0], r * this._axes[1], r * this._axes[2]);
        if (this.halo) this.halo.scale.set(r, r, r);
    }
    _orient(extraQ = null) {
        _smallEuler.set(this.tilt, this._spinAngle, 0, 'XYZ');
        _smallQ.setFromEuler(_smallEuler);
        if (extraQ) this.mesh.quaternion.copy(extraQ).multiply(_smallQ);
        else this.mesh.quaternion.copy(_smallQ);
    }
    update(dt, cam, lensOn = false) {
        if (!this.group || !this.mesh || !this.data) return;
        const x = Number(this.data.x);
        const y = Number(this.data.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const scale = Math.max(100, Number(this.data.r) || 1000);
        // Słońce powierzchni w płaszczyźnie gry (moonSurface.tsl.js) — kierunek Słońce − środek, z = 0.
        if (RenderWorld.sun) setMoonSunDirection(this.mesh.material, RenderWorld.sun.x - x, -(RenderWorld.sun.y - y), 0);
        // Tarcza w masce słońca (smuga cienia za ciałem, cień na okrętach) — płaszczyzna gry (ortho, z = 0). Promień =
        // NAJMNIEJSZY promień bryły: tarcza większa od sylwetki (spłaszczenie, wcięcia Westy) zostawiała jasny sierp
        // tła między nocnym brzegiem a smugą.
        if (!lensOn && typeof Core3D.pushShaftDiscWorld === 'function') Core3D.pushShaftDiscWorld(x, y, scale * this._inner, 1, 0);
        this._spinAngle = (this._spinAngle + this.spinSpeed * Math.max(0, Number(dt) || 0)) % TAU;
        if (lensOn) { this._lensPrepare(x, y, scale); return; }
        if (this._lensed) this._lensRestore();
        this._place(x, y, scale);
        // pochylona kamera (`?izo=` — tiltBodyPlace): środek w płaszczyźnie gry — sylwetka w miejscu z rozgrywki
        if (tiltBodiesOn(cam) || jedenSwiatOn()) this.group.position.z = 0;
        this._orient();
        if (this.halo && RenderWorld.sun) this.halo.material.uniforms.sunPosition.value.set(RenderWorld.sun.x, -RenderWorld.sun.y, this.group.position.z);
        if (typeof Core3D.markPlanetLayersActive === 'function'
            && isBodyLikelyOnScreen(x, y, 0, scale * this._extent * 1.1, true, cam)) {
            Core3D.markPlanetLayersActive(true, true);
        }
    }
    _lensPrepare(x, y, scale) {
        const L = WARP_WORLD_LENS;
        const b = this.lensBody;
        b.x = x;
        b.y = y;
        b.r = scale * this._extent;
        b.z = 0;
        b.flat = L.zoom;
        b.gate = 1;
        b.ready = true;
    }
    _lensPlace() {
        const L = WARP_WORLD_LENS;
        const b = this.lensBody;
        const o = b.out;
        const fit = lensFitView(o, 1.1);
        this._lensed = true;
        writeLensAnchor(this._anchor, L, b, fit.size, !fit.off);
        const lw = lensImageToWorld(L, o.x, o.y, 0, true, _lensWorld);
        const k = lw.k;
        const lwx = lw.x;
        const lwy = lw.y;
        const real = 1 - o.beta;
        if (real > 1e-3 && typeof Core3D.pushShaftDiscWorld === 'function') {
            Core3D.pushShaftDiscWorld(lwx, lwy, Math.max(1e-3, fit.size * k * this._inner / this._extent), real, 0, b.x, b.y);
        }
        if (fit.off) {
            if (this.group.visible) this.group.visible = false;
            return;
        }
        if (!this.group.visible) this.group.visible = true;
        if (typeof Core3D.markPlanetLayersActive === 'function') Core3D.markPlanetLayersActive(true, true);
        const s = Math.max(1e-3, fit.size * k) / Math.max(1e-3, this._extent);
        this._place(lwx, lwy, s);
        const turned = o.angle > 1e-5;
        if (turned) {
            _lensAxis.set(o.ax, o.ay, 0);
            _lensQ.setFromAxisAngle(_lensAxis, o.angle);
            this._orient(_lensQ);
        } else {
            this._orient();
        }
        const sd = lensSunDir(b.x, b.y, turned ? _lensQ : null);
        if (this.halo?.material?.uniforms?.sunPosition) {
            const gp = this.group.position;
            this.halo.material.uniforms.sunPosition.value.set(gp.x + _lensSun.x * sd, gp.y + _lensSun.y * sd, gp.z + _lensSun.z * sd);
        }
        setMoonSunDirection(this.mesh.material, _lensSun.x, _lensSun.y, _lensSun.z);
    }
    _lensRestore() {
        this._lensed = false;
        if (!this.group.visible) this.group.visible = true;
    }
    dispose() {
        if (this.group && this.group.parent) this.group.parent.remove(this.group);
    }
}

// Rozgrzewka (ekran ładowania): bryły i poświata Plutona w passie ring-planet (warstwa 6) — pierwsza klatka przy
// ciele nie kompiluje nic (rejestr Core3D.warmup, src/3d/rozgrzewka.js).
let _smallBodiesWarmRegistered = false;
function registerSmallBodiesWarmup() {
    if (_smallBodiesWarmRegistered || !Core3D.warmup) return;
    _smallBodiesWarmRegistered = true;
    Core3D.warmup.add({
        name: 'małe ciała (Ceres, Westa, Pallas, Hygiea, Psyche, Pluton, Charon)',
        objects: () => (window._entities || []).filter((e) => e instanceof DirectSmallBody && e.group).map((e) => e.group),
        layer: 6,
        phase: 'loading'
    });
}

// SŁOŃCE. GIGANTYCZNE (2026-10-27, prośba użytkownika: „proporcjonalnie jest za małe”): kula w PŁASZCZYŹNIE GRY jak ciała
// przy ringu i małe ciała — pass ring-planet (warstwa 6, ortho, bez paralaksy), promień tarczy = SUN.r
// (SYSTEM_MAP_CONSTANTS.sunRadius: 200 tys. j. ≈ 5 × Ziemia z ringiem, 4 × Jowisz; dawniej kula r3D 399 × 6 w tle
// z = −60 000 — mniejsza od Merkurego), szczyt pod płaszczyzną gry (SUN_TOP_Z), bieguny siatki na osi kamery — sylwetka z
// góry = równik siatki (SUN_SEGMENTS.w odcinków: przy zoomie 1 strzałka łuku < 4 px, kąt załamania 0,7°). Korona
// i płomienie — płaski pierścień nad kulą (graf 'sunCorona', ONE/ONE). Rozgrywka: studnia = tarcza × sunWellMul
// (index.html: sunWellRadius); kolizji z tarczą nie ma (jak planety). Światło, maska słońca i smugi — z PRAWDZIWEGO
// środka (kierunek oświetlenia gry), jak dawniej.
// SOCZEWKA ŚWIATA (DECYZJE M5): rekord rodzaju 'sun' w płaszczyźnie gry (z = 0, skala prawdziwego widoku = zoom — jak małe
// ciała), sizeBoost 1 (worldLens.js: sunBoost — słońce jest już ogromne).
const SUN_TOP_Z = -400;            // [j.] szczyt kuli pod płaszczyzną gry (jak małe ciała)
const SUN_MIN_CENTER_Z = -245000;  // [j.] kamera ortho (z = 150 000, far 400 000) widzi z ≥ −250 000 — równik kuli przed tym
const SUN_SEGMENTS = Object.freeze({ w: 512, h: 160 });
const SUN_SPIN = 3e-5;             // [rad/s] obrót tarczy wokół osi kamery (brzeg 200 tys. j. → 6 j./s)
// Nastawy obrazu (uniformy materiałów — DevTools / harness w biegu): powierzchnia (SUN_SURFACE w grafie) i korona.
const SUN_LOOK = Object.freeze({ brightness: 1.0, detail: 1.0, lanes: 1.0, limb: 1.0 });
const SUN_CORONA_LOOK = Object.freeze({ brightness: 1.0, flames: 1.0, streamers: 1.0 });

function sunDiscRadius(data) {
    return Math.max(1000, Number(data?.r) || 0);
}

// Three dodaje do colorNode lokalną mapę cienia tylko u jej odbiorców.
// Zaćmienie liczymy również na zwykłych materiałach bez receiveShadow.
// Własne haki setupLightingModel (kadłub i maska Słońca) już je uwzględniają.
function barwaSloncaGry(light) {
    const rgb = uniform(new THREE.Color()).setGroup(renderGroup).onRenderUpdate(() => {
        rgb.value.copy(light.color).multiplyScalar(light.intensity);
    });
    return Fn(({ material }) => {
        if (Object.hasOwn(material, 'setupLightingModel')) return rgb;
        return rgb.mul(widocznoscSlonca3D(pozycjaWzglOka()));
    })();
}

class DirectSun {
    constructor(data) {
        this.data = data; this.group = new THREE.Group();
        this.ambientLight = null;
        const L = SUN_LOOK;
        const C = SUN_CORONA_LOOK;
        // Barwy tarczy z gwiazdy układu (SUN.color = star.color wpisu rejestru; Słońce gry — barwy grafu bez zmian).
        const K = starSunColors(data?.color);
        this.uniforms = { uTime: { value: 0.0 }, uIsOcclusion: { value: 0 },
            uSunLook: { value: new THREE.Vector4(L.brightness, L.detail, L.lanes, L.limb) },
            uSunDark: { value: new THREE.Vector3(...K.dark) }, uSunMid: { value: new THREE.Vector3(...K.mid) },
            uSunHot: { value: new THREE.Vector3(...K.hot) }, uSunLimb: { value: new THREE.Vector3(...K.limb) } };
        // ten sam zegar co kula (obiekt { value } wspólny)
        this.coronaUniforms = { uTime: this.uniforms.uTime,
            uCoronaLook: { value: new THREE.Vector4(C.brightness, SUN_CORONA.outer, C.flames, C.streamers) },
            uCoronaChromo: { value: new THREE.Vector3(...K.chromo) }, uCoronaGlow: { value: new THREE.Vector3(...K.glow) } };
        this.mesh = null;
        this.corona = null;
        this.lensBody = newLensBody('sun', 'sun');
        this._lensed = false;
        // Nowe Słońce (nowa gra — jeden świat; src/3d/slonce/): tarcza i korona wzorca Worldsmith + blask w poście.
        // Wariant „dawne” / „nowe” — przełącznik w grze (slonceWybory.js). Bez flagi nie powstaje.
        this.nowe = null;
        this.init();
    }
    init() {
        if (!Core3D.isInitialized) return;
        // Kula: plazma wielu skal (HDR — bloom), graf w planet3d.assets.tsl.js. Bieguny na osi kamery (±Z).
        const geometry = new THREE.SphereGeometry(1, SUN_SEGMENTS.w, SUN_SEGMENTS.h);
        geometry.rotateX(Math.PI / 2);
        this.mesh = new THREE.Mesh(geometry, createSunMaterial(this.uniforms));
        this.mesh.name = 'SunMesh';
        this.corona = new THREE.Mesh(new THREE.RingGeometry(SUN_CORONA.inner, SUN_CORONA.outer, SUN_SEGMENTS.w, 6),
            createSunCoronaMaterial(this.coronaUniforms));
        this.corona.name = 'SunCorona';
        this.group.add(this.mesh, this.corona);
        Core3D.scene.add(this.group); enableRingPlanetLayer(this.group);
        if (jedenSwiatOn()) this.nowe = new SlonceNowe(enableRingPlanetLayer, [this.mesh, this.corona]);

        this.sunLight = new THREE.DirectionalLight(SUN_SHADOW_TUNE.color, SUN_SHADOW_TUNE.intensity);
        if (Core3D.nowaGra3D) this.sunLight.colorNode = barwaSloncaGry(this.sunLight);
        this.sunLight.castShadow = true; this.sunLight.shadow.camera.layers.enableAll(); this.sunLight.layers.enableAll();
        this.sunLight.shadow.mapSize.width = SUN_SHADOW_TUNE.mapSize; this.sunLight.shadow.mapSize.height = SUN_SHADOW_TUNE.mapSize;
        this.sunLight.shadow.bias = SUN_SHADOW_TUNE.bias; this.sunLight.shadow.normalBias = SUN_SHADOW_TUNE.normalBias;
        this.sunLight.shadow.camera.near = SUN_SHADOW_TUNE.near; this.sunLight.shadow.camera.far = SUN_SHADOW_TUNE.far;
        this.sunTarget = new THREE.Object3D(); Core3D.scene.add(this.sunTarget); this.sunLight.target = this.sunTarget;
        Core3D.scene.add(this.sunLight);
        // Mapa cienia per światło (WebGPU): Core3D odświeża ją raz na klatkę.
        Core3D.setSunShadowLight?.(this.sunLight);
        this.ambientLight = new THREE.AmbientLight(0xffffff, Core3D.nowaGra3D ? 0 : 0.02); this.ambientLight.layers.enableAll(); Core3D.scene.add(this.ambientLight);
    }
    update(dt, cam, lensOn = false) {
        if (!cam || !this.mesh) return;
        this.uniforms.uTime.value += dt;
        const gx = Number(this.data.x) || 0;
        const gy = Number(this.data.y) || 0;
        const x = gx; const y = -gy;
        if (this.sunLight) {
            const targetX = (typeof cam.x === 'number') ? cam.x : x; const targetY = (typeof cam.y === 'number') ? -cam.y : y;
            // Mapa cienia podąża za celem również w pionie. Na wysokościach większych od jej
            // półrozpiętości trzymanie celu na z=0 usuwało samocień całego okrętu.
            const targetZ = Core3D.nowaGra3D ? cam.cel?.[2] ?? 0 : 0;
            const o = Core3D.nowaGra3D ? swiatloKadru(this.data, cam, _przesSwiatla)
                : przesuniecieSwiatla(x - targetX, y - targetY, _przesSwiatla);
            this.sunLight.position.set(targetX + o[0], targetY + o[1], targetZ + o[2]);
            if (this.sunTarget) { this.sunTarget.position.set(targetX, targetY, targetZ); this.sunTarget.updateMatrixWorld(); }
            if (SWIATLO_SLONCA.przezPowietrze !== this._przezPowietrze) {
                this._przezPowietrze = SWIATLO_SLONCA.przezPowietrze;
                this.sunLight.intensity = SUN_SHADOW_TUNE.intensity * this._przezPowietrze;
            }
        }
        const R = sunDiscRadius(this.data);
        this.mesh.rotation.z -= SUN_SPIN * dt;
        if (lensOn) {
            this._lensPrepare(gx, gy, R);
        } else {
            if (this._lensed) this._lensRestore();
            // Hak obrazu ciała (BODY_IMAGE — dema warpa): kula i korona w obrazie; światło słońca z prawdziwego środka.
            let ix = gx, iy = gy, iR = R;
            if (BODY_IMAGE.fn !== null && BODY_IMAGE.fn('sun', 'sun', gx, gy, R, _bodyImg) === true) {
                ix = _bodyImg.x;
                iy = _bodyImg.y;
                iR = R * Math.max(1e-6, _bodyImg.k);
            }
            if (tiltBodiesOn(cam) && cameraTilt(cam)) this._placeTilt(ix, iy, iR, cam);
            else if (jedenSwiatOn() && Core3D.isFreePerspectiveCamera(cam)) this._placeFree3D(ix, iy, iR);
            else this._place(ix, iy, iR);
            // Pass ring-planet ma pracę, gdy tarcza albo korona jest w kadrze. W soczewce — _lensPlace.
            if (typeof Core3D.markPlanetLayersActive === 'function'
                && isBodyLikelyOnScreen(ix, iy, 0, iR * SUN_CORONA.outer, true, cam)) {
                Core3D.markPlanetLayersActive(true, true);
            }
        }
        // Nowe Słońce (jeden świat, kamera perspektywy, wariant „nowe”; poza soczewką): w miejscu i rozmiarze dawnej kuli
        // (_placeFree3D), dawna kula i korona ukryte.
        if (this.nowe) {
            const on = !lensOn && SlonceNowe.wlaczone() && jedenSwiatOn() && Core3D.isFreePerspectiveCamera(cam);
            this.mesh.visible = !on;
            this.corona.visible = !on;
            const g = this.group.position;
            this.nowe.update(dt, g.x, g.y, g.z, this.mesh.scale.x, this.mesh.rotation.z, on);
        }

        if (this.sunLight && this.sunLight.castShadow) {
            const zoom = Math.max(0.0001, Number(cam.zoom) || 1);
            let halfSpan = Math.max((RenderWorld.viewWidth * 0.5) / zoom, (RenderWorld.viewHeight * 0.5) / zoom) * SUN_SHADOW_TUNE.frustumMul + SUN_SHADOW_TUNE.frustumPad;
            // zbliżenie ponad 3 px/j. ma tylko mały okręt gracza (`ustawZblizenie`): tam mapa zagęszcza się do ludzi na pokładzie
            const najmniej = SUN_SHADOW_TUNE.frustumMin * Math.min(1, (3 / zoom) ** 1.5);
            halfSpan = Math.round(Math.max(najmniej, Math.min(SUN_SHADOW_TUNE.frustumMax, halfSpan)) / 8) * 8;
            const texelSize = (halfSpan * 2) / this.sunLight.shadow.mapSize.width;
            if (texelSize > 0) {
                const snappedTargetX = Math.round(this.sunTarget.position.x / texelSize) * texelSize;
                const snappedTargetY = Math.round(this.sunTarget.position.y / texelSize) * texelSize;
                this.sunLight.position.x += snappedTargetX - this.sunTarget.position.x;
                this.sunLight.position.y += snappedTargetY - this.sunTarget.position.y;
                this.sunTarget.position.x = snappedTargetX; this.sunTarget.position.y = snappedTargetY;
                this.sunTarget.updateMatrixWorld();
            }
            const shadowCam = this.sunLight.shadow.camera;
            // Dla światła w płaszczyźnie domyślna oś Y może leżeć dokładnie wzdłuż promieni.
            if (Core3D.nowaGra3D) {
                if (Math.abs(this.sunLight.position.z - this.sunTarget.position.z) < 0.95 * RAMIE_SWIATLA) shadowCam.up.set(0, 0, 1);
                else shadowCam.up.set(0, 1, 0);
            }
            shadowCam.left = -halfSpan; shadowCam.right = halfSpan; shadowCam.top = halfSpan; shadowCam.bottom = -halfSpan;
            shadowCam.updateProjectionMatrix(); this.sunLight.shadow.needsUpdate = true;
        }
    }
    // Kula o promieniu s ze środkiem (x, y) gry: szczyt pod płaszczyzną (SUN_TOP_Z), równik przed dalekim brzegiem kamery
    // ortho (SUN_MIN_CENTER_Z — obraz w soczewce większy od ~245 tys. j. wystaje szczytem ponad płaszczyznę: pass
    // ring-planet rysuje się pod passem gry, więc niczego nie zasłania), korona tuż nad szczytem kuli.
    _place(x, y, s) {
        const zc = Math.max(SUN_TOP_Z - s, SUN_MIN_CENTER_Z);
        this.group.position.set(x, -y, zc);
        this.mesh.scale.set(s, s, s);
        this.corona.scale.set(s, s, 1);
        this.corona.position.z = s + 100;
        if (this._tiltFaced) {
            this.corona.position.x = 0;
            this.corona.position.y = 0;
            this.corona.quaternion.identity();
            this._tiltFaced = false;
        }
    }
    // Jeden świat, kamera 3D: środek kuli w płaszczyźnie gry, korona twarzą do kamery perspektywy przed kulą (jak `_placeTilt`).
    _placeFree3D(x, y, s) {
        this.group.position.set(x, -y, 0);
        this.mesh.scale.set(s, s, s);
        this.corona.scale.set(s, s, 1);
        const cp = Core3D.cameraPersp;
        this.corona.quaternion.copy(cp.quaternion);
        _sunToCam.set(cp.position.x - x, cp.position.y + y, cp.position.z);
        const l = _sunToCam.length() || 1, d = s + 100;
        this.corona.position.set(_sunToCam.x / l * d, _sunToCam.y / l * d, _sunToCam.z / l * d);
        this._tiltFaced = true;
    }
    // Pochylona kamera (`?izo=` — tiltBodyPlace): kula na wysokości, przy której widoczna półkula mieści się w głębi
    // kamery ortho (tiltBodyCenterZ), przesunięta tak, że sylwetka stoi w miejscu z rozgrywki; korona twarzą do kamery,
    // przed kulą wzdłuż promienia (ten sam środek na ekranie).
    _placeTilt(x, y, s, cam) {
        const p = tiltBodyPlace(x, y, tiltBodyCenterZ(s, cam), cam);
        this.group.position.set(p.x, p.y, p.z);
        this.mesh.scale.set(s, s, s);
        this.corona.scale.set(s, s, 1);
        tiltFaceQuat(cam, this.corona.quaternion);
        const r = cameraRoll(cam), st = Math.sin(cameraTilt(cam)), ct = Math.cos(cameraTilt(cam)), d = s + 100;
        this.corona.position.set(-st * Math.sin(r) * d, -st * Math.cos(r) * d, ct * d);
        this._tiltFaced = true;
    }
    // Soczewka: rekord słońca (prawdziwy środek, promień tarczy, płaszczyzna gry — skala prawdziwego widoku = zoom).
    _lensPrepare(x, y, R) {
        const L = WARP_WORLD_LENS;
        const b = this.lensBody;
        b.x = x;
        b.y = y;
        b.r = R;
        b.z = 0;
        b.flat = L.zoom;
        b.gate = 1;
        b.ready = !!this.mesh;
    }
    // Soczewka: kula w kadrze skoku (jak małe ciała — j. świata na px w płaszczyźnie gry), z koroną.
    _lensPlace() {
        const L = WARP_WORLD_LENS;
        const b = this.lensBody;
        const o = b.out;
        const fit = lensFitView(o, SUN_CORONA.outer);
        this._lensed = true;
        if (!this.mesh) return;
        if (fit.off) {
            if (this.group.visible) this.group.visible = false;
            return;
        }
        if (!this.group.visible) this.group.visible = true;
        if (typeof Core3D.markPlanetLayersActive === 'function') Core3D.markPlanetLayersActive(true, true);
        const lw = lensImageToWorld(L, o.x, o.y, 0, true, _lensWorld);
        const k = lw.k;
        this._place(lw.x, lw.y, Math.max(1e-3, fit.size * k));
    }
    _lensRestore() {
        this._lensed = false;
        if (!this.group.visible) this.group.visible = true;
    }
    dispose() {
        if (this.group && this.group.parent) this.group.parent.remove(this.group);
        if (this.nowe) { this.nowe.dispose(); this.nowe = null; }
        if (this.sunLight && this.sunLight.parent) this.sunLight.parent.remove(this.sunLight);
        if (this.sunLight && Core3D._sunShadowLight === this.sunLight) Core3D.setSunShadowLight?.(null);
        if (this.sunTarget && this.sunTarget.parent) this.sunTarget.parent.remove(this.sunTarget);
        if (this.ambientLight && this.ambientLight.parent) this.ambientLight.parent.remove(this.ambientLight);
    }
}

const _entities = [];

// Kto kogo zasłania z daleka (`glebiaCial.js`): Słońce, planety i księżyce nowej gry. Materiały dostają głębię ciała przed rozgrzewką.
const _glebiaCial = [], _przodOka = [0, 0, 0];
function przygotujGlebieCial() {
    _glebiaCial.length = 0;
    if (!jedenSwiatOn()) return;
    for (const e of _entities) {
        if (!(e instanceof DirectSun || e instanceof DirectPlanet || e instanceof DirectMoon) || !e.mesh) continue;
        const siatki = [e.mesh, e.pit, e.clouds, e.halo, e.corona, e.nowe?.tarcza, e.nowe?.korona, ...(e._atmGry?.siatki ?? [])].filter(Boolean);
        for (const s of siatki) zGlebiaCiala(s.material);
        const w = nowyWpis(siatki);
        w.cialo = e; w.pierscienie = e.data?.pierscienie ?? null;
        _glebiaCial.push(w);
    }
}
function kolejnoscCial(cam) {
    const n = _glebiaCial.length;
    if (!n || !Core3D.isFreePerspectiveCamera(cam)) return;
    for (const w of _glebiaCial) {
        const e = w.cialo, p = e.group.position, planeta = e instanceof DirectPlanet;
        w.x = p.x; w.y = p.y; w.z = p.z; w.R = planeta ? e.group.scale.x : e.mesh.scale.x;
        w.zasieg = w.R * (planeta ? e.visibleRadiusMul : e instanceof DirectSun ? SUN_CORONA.outer : MOON_HALO_DEFAULTS.size);
        if (!w.pierscienie) continue;
        w.zasieg = Math.max(w.zasieg, w.pierscienie.dokad);
        // dysk powstaje w module pierścieni, po starcie świata
        const dysk = w.maDysk ? null : siatkiPrzyCiele(e.data.id);
        if (dysk) { w.siatki.push(...dysk); w.maDysk = true; }
    }
    const q = cam.quaternion, o = cam.position;
    _przodOka[0] = -2 * (q.x * q.z + q.w * q.y); _przodOka[1] = -2 * (q.y * q.z - q.w * q.x); _przodOka[2] = 2 * (q.x * q.x + q.y * q.y) - 1;
    ulozGlebie(_glebiaCial, n, o.x, o.y, o.z, _przodOka, cam.near, cam.far);
    wpiszGlebie(_glebiaCial, n);
}

// Model orbitalny zachowuje materiały Sol. Po aktualizacji ciał, przed
// obliczeniem macierzy, osadzamy mapy na tych samych osiach co fizyka.
export function globusLadowania(k, orientacja) {
    const e = _entities.find(c => c.data?.ladowanie === k);
    if (!e?.mesh) throw new Error('Brak modelu orbitalnego ' + k.nazwa);
    return {
        cialo: e, dzien: e.uniforms.dayTexture.value, noc: e.uniforms.nightTexture.value,
        chmury: e.cloudUniforms?.cloudTexture.value ?? null,
        // Obrót chmur względem gruntu: wspólny wiatr z chmurami silnika (`ziemiaLot.js`).
        obrotChmur: new THREE.Quaternion(),
        ustaw(waga) {
            if (!e.group.visible) return;
            if (waga <= 0) { e.group.visible = false; return; }
            if (e.zaTerenem) e.zaTerenem.value = Number(waga < 1);
            e.mesh.quaternion.copy(orientacja);
            e.clouds?.quaternion.copy(orientacja).multiply(this.obrotChmur);
            // Powłoka jest addytywna w późniejszym passie gry. Jej światło
            // ustawSlonce odnawia co klatkę przed tym wywołaniem.
            if (e._atmGry) e._atmGry.uniforms.uShSun.value.w *= waga;
        }
    };
}

window.initPlanets3D = function (planetList, sunData, options = null) {
    if (!Core3D.isInitialized) Core3D.init();
    for (const ent of _entities) if (ent && typeof ent.dispose === 'function') ent.dispose();
    _entities.length = 0;
    mapyPlanet.wyczysc();
    NebulaSystem.init(); StarSystem.init();
    createSky3D(Core3D.scene, NebulaSystem.uniforms?.map?.value || null);
    if (!Core3D.__sky3DWarm) {
      Core3D.__sky3DWarm = true;
      Core3D.warmup?.add({ name: 'kamery 3D: niebo', objects: () => getSky3D()?.mesh || null, layer: 1, phase: 'loading' });
    }
    if (sunData) _entities.push(new DirectSun(sunData));
    let earthData = null;
    let jupiterData = null;
    let earthEnt = null;
    let jupiterEnt = null;
    if (Array.isArray(planetList)) {
        planetList.forEach(pData => {
            const ent = new DirectPlanet(pData);
            _entities.push(ent);
            const id = String(pData?.id || pData?.name || '').toLowerCase();
            if (id === 'earth') { earthData = pData; earthEnt = ent; }
            if (id === 'jupiter') { jupiterData = pData; jupiterEnt = ent; }
        });
    }
    // Księżyce celu skoku krążą w soczewce wokół jego obrazu (worldLens.js: rekord rodzica).
    // Ziemia w skali lotu: dzisiejsza orbita Księżyca leży w środku kuli. Luna w skali lotu jest osobnym ciałem układu.
    if (earthData && !earthData.ladowanie && !planetList.some(p => p.id === 'luna')) {
        const moon = new DirectMoon(earthData);
        moon.lensBody.parent = earthEnt?.lensBody || null;
        _entities.push(moon);
    }
    if (jupiterData) {
        for (let i = 0; i < JUPITER_MOONS_TUNE.length; i++) {
            const moon = new DirectMoon(jupiterData, moonTuneFor(jupiterData, JUPITER_MOONS_TUNE[i]));
            moon.lensBody.parent = jupiterEnt?.lensBody || null;
            _entities.push(moon);
        }
    }
    // Małe ciała (src/data/smallBodies.js — obiekty gry z index.html, blok „MAŁE CIAŁA”): Charon krąży w soczewce
    // wokół obrazu Plutona.
    const smallList = Array.isArray(options?.smallBodies) ? options.smallBodies : [];
    if (smallList.length) {
        const byId = new Map();
        for (const data of smallList) {
            const ent = new DirectSmallBody(data);
            byId.set(ent.id, ent);
            _entities.push(ent);
        }
        for (const ent of byId.values()) {
            const parentId = ent.def?.parentId;
            if (parentId && byId.has(parentId)) ent.lensBody.parent = byId.get(parentId).lensBody;
        }
        registerSmallBodiesWarmup();
    }
    // Kamera z miejsca startu: dalekie ciała od razu dostają mniejsze mapy.
    if (jedenSwiatOn() && RenderWorld.camera) startMapPlanet(Number(RenderWorld.camera.x) || 0, -(Number(RenderWorld.camera.y) || 0));
    _warpLens.reset();
    window._entities = _entities;
    przygotujGlebieCial();
    return Core3D.scene;
};

/** Strefa gry gracza 1 (id z detectZones w index.html) → docelowa jasność tła (src/game/skyRegion.js). */
window.setSkyZone = function (zoneId) { NebulaSystem.regionTarget = skyRegionBrightness(zoneId); };
// Wygładzona jasność strefy (to samo, co mnoży tło) — otoczenie dymu wybuchów (src/3d/explosions/explosionFx.js).
window.getSkyRegion = function () { return NebulaSystem.region; };

window.updatePlanets3D = function (dt, cam) {
    if (!Core3D.isInitialized || !cam) return;
    if (typeof Core3D.beginShaftDiscFrame === 'function') Core3D.beginShaftDiscFrame();
    // Flagi warstw planet/halo/ring-planet: każde ciało w kadrze zapala swoje
    // (Core3D pomija potem puste passy — patrz layerActivity).
    if (typeof Core3D.beginPlanetLayerFrame === 'function') Core3D.beginPlanetLayerFrame();
    NebulaSystem.update(dt, cam); StarSystem.update(dt, cam, RenderWorld.ship);
    // Skok gracza: planety i księżyce w soczewce świata (warpNurt.js pisze WARP_WORLD_LENS przed tym krokiem).
    const lensOn = WARP_WORLD_LENS.active === true;
    // Zasięg rzeczy przypiętych (kotwica: reach — stacje, doki; piszą ich moduły po planetach) → decyzja wejścia ciała.
    for (let i = 0; i < _entities.length; i++) {
        const ent = _entities[i];
        if (ent._anchor && ent.lensBody) { ent.lensBody.attachR = ent._anchor.reach; ent._anchor.reach = 0; }
    }
    if (window._entities) window._entities.forEach(ent => { if (ent.update) ent.update(dt, cam, lensOn); });
    krokMapPlanet();
    if (lensOn) applyWarpWorldLens();
    else {
        _warpLens.reset();
        clearWarpLensAnchors();
        for (let i = 0; i < WARP_LENS_EXTRA.length; i++) WARP_LENS_EXTRA[i].alive = false;
        kolejnoscCial(cam);
    }
};

// Soczewka świata: rekordy wszystkich ciał tej klatki → jeden przebieg (cel pierwszy, jego księżyce wokół
// jego obrazu) → rozstawienie na scenie.
function applyWarpWorldLens() {
    const L = WARP_WORLD_LENS;
    // Kotwice od nowa (ciało bez rekordu w tej klatce — rzeczy przypięte na prawdziwym miejscu).
    clearWarpLensAnchors();
    let n = 0;
    let target = null;
    let origin = null;
    for (const ent of _entities) {
        const b = ent.lensBody;
        if (!b || !b.ready) continue;
        _lensList[n++] = b;
        if (L.target && ent.data === L.target) target = b;
        if (L.originBody && ent.data === L.originBody) origin = b;
    }
    // Rekordy dodatkowe (worldLens.js: WARP_LENS_EXTRA — komety, olbrzymy, Hidalgo, doki bez ciała): miejsce z modułu
    // obiektu (poprzednia klatka), skala prawdziwego widoku z kadru tej klatki.
    const nBodies = n;
    for (let i = 0; i < WARP_LENS_EXTRA.length; i++) {
        const b = WARP_LENS_EXTRA[i];
        if (!b.alive) continue;
        b.flat = b.plane ? L.zoom : L.focal / Math.max(1, L.camZ - b.z);
        b.gate = 1;
        b.ready = true;
        _lensList[n++] = b;
    }
    // Ciało startu skoku (warp.originBody — sterownik: originBody) → rekord soczewki (A/B originMove, worldLens.js).
    L.origin = origin;
    _warpLens.update(_lensList, n, L, target, lensDiscVisible);
    for (const ent of _entities) {
        const b = ent.lensBody;
        if (!b || !b.ready) continue;
        ent._lensPlace();
        b.ready = false;
    }
    // Kotwice rekordów dodatkowych (klucz rekordu) — moduły obiektów rozstawiają je same (po planetach).
    for (let i = nBodies; i < n; i++) {
        const b = _lensList[i];
        const fit = lensFitView(b.out, 1);
        writeLensAnchor(b.anchor || warpLensAnchorSlot(b.id), L, b, fit.size, !fit.off);
        b.ready = false;
        b.alive = false;
    }
}
window.__warpWorldLens = { state: WARP_WORLD_LENS, lens: _warpLens, bodies: () => _entities.filter((e) => e.lensBody).map((e) => ({ id: e.lensBody.id, x: Math.round(e.lensBody.out.x), y: Math.round(e.lensBody.out.y), size: +e.lensBody.out.size.toFixed(1), beta: +e.lensBody.out.beta.toFixed(3), gate: +e.lensBody.gate.toFixed(3), entry: e.lensBody.entry, visible: !!e.group?.visible, target: e.lensBody.out.isTarget })) };
window.drawPlanets3D = function (ctx, cam) { };
window.worldToScreen = function (x, y, cam) {
    if (!cam) return { x: 0, y: 0 };
    return { x: (x - cam.x) * cam.zoom + RenderWorld.viewWidth / 2, y: (y - cam.y) * cam.zoom + RenderWorld.viewHeight / 2 };
};
