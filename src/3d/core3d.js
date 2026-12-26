// src/3d/core3d.js
//
// Jedyny rdzeń renderu 3D gry: WebGPURenderer (three/webgpu) i TSL — port WebGPU,
// docs/webgpu/PLAN.md §2. Model klatki jak na WebGL: passy scen rysowane ręcznie
// po warstwach do JEDNEGO celu MSAA HalfFloat (composerTarget), czyszczona tylko
// głębia między passami, potem post jako węzły TSL w RenderPipeline
// (outputColorTransform = false — ACES i sRGB robi gra, kolorGry.js).
// Gra nie ma GLSL (strażnik tests/graBezGlsl.test.mjs); ShaderMaterial spoza gry (dema modułów
// poza portem, dodatki three) rysuje się magentowym zamiennikiem (src/3d/tsl/zamiennik.js —
// bezpiecznik w biegu). Tylko WebGPU: bez adaptera renderer nie powstaje,
// gra pokazuje komunikat (Core3D.ready → false, gpuUnsupported).
import * as THREE from 'three/webgpu';
import { requestIdle } from './harmonogram.js';
import { RenderWorld } from '../render/renderWorld.js';
import { cameraRoll, cameraTilt, cameraTiltFromSearch } from './viewRoll.js';
import { setModelSlabDepthPlane, orthoDepthPlane } from './ships3d/modelSlabDepth.js';
// Niepowtarzalne uuid węzłów TSL + strażnik kolizji (pułapka 38) — PRZED resztą zależności: węzły tworzone
// w modułach Core3D dostają już uuid z licznikiem (src/3d/tsl/uuidWezlow.js).
import { tslUuidStan } from './tsl/uuidWezlow.js';
import './tsl/pamiecTypow.js';
import {
  Continue, Fn, If, Loop, abs, cameraPosition, cameraWorldMatrix, clamp, dot, float, fract, getShadowMaterial, int, length, max,
  normalWorld, positionView, property, reference, renderGroup, screenCoordinate, screenSize, select, smoothstep, sqrt, texture, uniform,
  uniformArray, uv, vec2, vec4
} from 'three/tsl';
import { BLOOM_DEFAULTS, BLOOM_SILA_GRY } from './bloomConfig.js';
import {
  HULL_SDF_MAX_STEPS, HULL_SDF_OCCLUDER_FLOATS, HULL_SDF_SHAFT_CAP, HullShadowSdf, createHullSdfPlaceholderTexture, hullSdfShadow,
  hullShadowAabb
} from './hullShadowSdf.js';
import { SUN_SHADOW_MAP_PLACEHOLDER, cienCial3DWlaczony, discSunVisibilityCpu, sunShadowUniforms } from './sunShadowMask.js';
import { aktualizujCienCial } from './slonce/cienCial.js';
import { installPlaceholders } from './tsl/zamiennik.js';
import { uniformNode, uniformsAdapter } from './tsl/uniformy.js';
import { HEAT_TILE_PX, MAX_HEAT_HAZE_SOURCES, createPostUniforms, createUberPost, hdrBezpieczny, heatHazeTileMask } from './tsl/postGry.js';
import { utworzBlaskSlonca, zbudujSondeSlonca } from './slonce/blaskSlonca.js';
import { zbudujSmugiSlonca } from './slonce/smugiSlonca.js';
import { zbudujPromienieWybuchu } from './wybuchReaktora/promienie.tsl.js';
import { PROMIENIE_TUNE, rzutZrodla } from './wybuchReaktora/promienieProfil.js';
import { PRZESUNIECIE_WYBUCHU, SLONCE_STAN, SLONCE_TUNE, ksztaltSmug, rzutTarczy, silaBlasku, silaSmug } from './slonce/slonceWybory.js';
import { zbierzZakres } from './zakresyWysylki.js';
import { BloomGryCompute } from './tsl/bloomCompute.js';
import { resizeRenderTarget } from './renderTargetResize.js';
import { CZYSZCZENIE_AB, renderCzyszczac } from './czyszczenieWPassie.js';
import { FxFrame, FX_DISTORT_LAYER, FX_OVERLAY_LAYER } from './fx/fxFrame.js';
import { Rozgrzewka, compileAsyncNaCelu } from './rozgrzewka.js';
import { rozgrzejRysunekPosredni } from './rysunekPosredni.js';
import { zainstalujKluczSwiatel } from './tsl/kluczSwiatel.js';
import { syncSky3D } from './sky3D.js';
import { setBillboard3DCamera, setBillboard3DView, setTiltLayerShift } from './tsl/billboard3D.js';
import { installRulonGlobal, RULON, rulonActive, rulonInverse } from './warp/rulon.js';
import { createZegarGpuKlatki } from './zegarGpuKlatki.js';
import { packFogView } from './fog/fogOfWarView.js';
import { FOG_CACHE_MIN_ZOOM, FogNoiseCache } from './fog/fogOfWarPost.js';
import { ZBIERACZ, ZGLOSZENIE_POWOD, wyslijZgloszenia, zainstalujZbieranieZgloszen } from './zbieraczZgloszen.js';
import { lekkieModulyShaderow, obrazyPasami } from './pamiecKarty.js';
import { RozmycieRuchu } from './rozmycie/rozmycieRuchu.js';

// Rulon warpa zgina CAŁĄ grę (src/3d/warp/rulon.js): hak w każdym materiale węzłowym — zainstalowany
// przed budową pierwszego materiału. Passy świata włączają go uniformem RULON.pass (_runScenePass).
installRulonGlobal();

// Brama znaczników czasu GPU (_gpuTimerGate): tyle zapytań musi zostać w puli three
// (2 na pass), żeby zmieścić całą klatkę — dwa rendery podzielonego ekranu z modułami
// (pieczenie map ringu, SDF kadłubów) i z zapasem na passy kolejnych zadań.
const GPU_TIMER_FRAME_QUERIES = 512;
// Kolejny render w tej samej klatce rAF (dema i narzędzia renderują wiele razy na klatkę —
// mostki-demo, rdzen-demo, pomiary w pętli): miejsce na jeden pełny render (~25 passów sceny,
// bloomu i postu po 2 zapytania + rendery modułów). Zadanie 23: brama liczyła miejsce tylko raz
// na klatkę, więc seria renderów przepełniała pulę three („Maximum number of queries exceeded”).
const GPU_TIMER_RENDER_QUERIES = 128;
// Pula compute (renderer.compute: 2 zapytania na wywołanie) — klatka gry to dziś ~10–30 wywołań
// (efekty broni, rakiety, ośrodek warpa, pas asteroid, mapa ran, przesunięcia pul).
const GPU_TIMER_FRAME_COMPUTE_QUERIES = 256;
// Warstwa trzymaczy rozgrzewki passa cienia (destruction3D.js, SHADOW_WARM_LAYER: żaden pass Core3D
// jej nie rysuje) — w mapie cienia FG, żeby pipeline cienia kawałków stacji powstał przed rozpadem.
// Od zadania 25a tylko droga zapasowa: pass cienia kompiluje się w tle (prewarmShadowPass).
const SHADOW_WARM_LAYER = 31;
// Głębokość wywołania renderu (three r183 `Renderer._callDepth`), na której gra rysuje mapę cienia słońca:
// odświeżenie idzie z updateBefore węzła cienia odbiorcy W passie sceny (render passa = 0, mapa = 1).
// Kontekst renderu = stan załączników celu + ta głębokość, a jego id wchodzi do klucza NodeBuildera.
const SHADOW_PASS_CALL_DEPTH = 1;
// Przejście grafu sceny przy sprawdzaniu rzucających cień (passShadowNeeded) — stos bez alokacji na klatkę.
const _shadowScanStack = [];
const _shadowScanFrustum = new THREE.Frustum();
const _shadowScanMatrix = new THREE.Matrix4();

// Pełna wysyłka bufora uniformów bez zakresów (bufor tablicy uniformów — NodeUniformBuffer / uniformArray):
// three r183 woła ją przy KAŻDYM rysunku i dispatchu, który wiąże bufor grupy obiektu (Buffer.update() zawsze
// true), także z tą samą treścią — w bitwie m.in. podkroki tarcz (te same kernele 6–8 razy w jednej liście:
// ~28 zapisów i ~30 KB na klatkę). Bufor uniformów zapisuje tylko writeBuffer (shader nie może), więc po
// wysyłce GPU ma dokładnie tę treść: ta sama treść (bit w bit, porównanie z kopią ostatnio wysłanej) = bez
// zapisu, a stan GPU jest ten sam co po ponownej wysyłce. Nowy bufor GPU (przebudowa wiązania) albo inna
// tablica — zwykła wysyłka i nowa kopia. Licznik: uniformUploadStats.skippedFull / skippedBytes.
function uploadFullUnlessSame(utils, binding, orig, stats) {
  const array = binding.buffer;
  if (!ArrayBuffer.isView(array) || (array.byteOffset & 3) !== 0 || (array.byteLength & 3) !== 0) return orig.call(utils, binding);
  const data = utils.backend.get(binding);
  const gpu = data.buffer;
  let rec = data.__core3dShadow;
  if (rec !== undefined && rec.gpu === gpu && rec.src === array) {
    const a = rec.srcWords;
    const b = rec.words;
    const len = a.length;
    let i = 0;
    while (i < len && a[i] === b[i]) i++;
    if (i === len) {
      stats.skippedFull++;
      stats.skippedBytes += array.byteLength;
      return;
    }
    orig.call(utils, binding);
    b.set(a);
    return;
  }
  orig.call(utils, binding);
  const words = array.byteLength >> 2;
  rec = { gpu, src: array, srcWords: new Uint32Array(array.buffer, array.byteOffset, words), words: new Uint32Array(words) };
  rec.words.set(rec.srcWords);
  data.__core3dShadow = rec;
}

// klasa bazowa wiązań storage (`StorageBuffer` three): najniższy prototyp z getterem `attribute`
function prototypPola(b) {
  let p = Object.getPrototypeOf(b), wynik = p;
  for (; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) if (Object.getOwnPropertyDescriptor(p, 'attribute')) wynik = p;
  return wynik;
}

// pudło cienia kadłuba w masce słońca (hullShadowAabb) — bez alokacji w klatce
const _hullAabbScratch = new Float64Array(4);

// Czy mapa cienia passa (rzucający z warstw `mask`) wyjdzie niepusta albo czyta ją ktoś poza łapaczem —
// warunek jak Renderer._projectObject three r183 dla kamery cienia (widoczne gałęzie, warstwy, kadr cienia;
// rysują tylko siatki, linie, punkty i sprite'y — światło słońca też ma castShadow) i filtr passa cienia
// (castShadow). Zachowawczo: LOD (zmienia dzieci pod kamerą), odbiorca cienia inny niż łapacz, rzucający
// bez testu kadru — „potrzebna”.
function passShadowNeeded(scene, mask, catcher, frustum) {
  return passShadowScan(scene, mask, catcher, frustum) !== SHADOW_SCAN_NONE;
}

// To samo z rozróżnieniem (2026-10-17, klatka workera pod 240 Hz): SHADOW_SCAN_CASTERS — rzucający w kadrze cienia
// (albo zachowawczo: LOD, rzucający bez testu kadru) — mapa potrzebna; SHADOW_SCAN_RECEIVERS — w passie są tylko
// odbiorcy inni niż łapacz (partie wież, trzymacze modeli: receiveShadow) — mapa musi być PUSTA, a nie odświeżana
// co pass (pusta zostaje pusta); SHADOW_SCAN_NONE — nic. Dawniej sam odbiorca = „potrzebna”: w bitwie bez rzucających
// mapa renderowała się 2× na klatkę (~0,1 ms CPU workera).
const SHADOW_SCAN_NONE = 0;
const SHADOW_SCAN_RECEIVERS = 1;
const SHADOW_SCAN_CASTERS = 2;
function passShadowScan(scene, mask, catcher, frustum) {
  const stack = _shadowScanStack;
  let n = 0;
  let res = SHADOW_SCAN_NONE;
  stack[n++] = scene;
  while (n > 0) {
    const o = stack[--n];
    stack[n] = null;
    if (o.visible === false) continue;
    if ((o.layers.mask & mask) !== 0) {
      if (o.isLOD === true) { res = SHADOW_SCAN_CASTERS; break; }
      if (o.receiveShadow === true && o !== catcher) res = SHADOW_SCAN_RECEIVERS;
      if (o.castShadow === true && (o.isMesh || o.isLine || o.isPoints || o.isSprite)) {
        if (!o.frustumCulled) { res = SHADOW_SCAN_CASTERS; break; }
        if (o.isSprite ? frustum.intersectsSprite(o) : frustum.intersectsObject(o)) { res = SHADOW_SCAN_CASTERS; break; }
      }
    }
    const ch = o.children;
    for (let i = 0; i < ch.length; i++) stack[n++] = ch[i];
  }
  while (n > 0) stack[--n] = null;
  return res;
}
// Zastępcze flagi warstw dla wolnej kamery (lot nad miastem): renderuj wszystko poza
// ośrodkiem warpa (liczony wokół kamery gry w płaszczyźnie gry).
const LAYERS_ALL_ACTIVE = Object.freeze({ planets: true, halo: true, ringPlanets: true, ringTilt: false, shields: true, warp: false, kilwater: false });
// JEDEN ŚWIAT 3D (nowa gra, `Core3D.jedenSwiat`; decyzja użytkownika 2026-12-13 „jedna kamera 3D”): kamera perspektywy jest
// kamerą gry — pass kilwatera skoku gracza działa i w niej (zgłoszenie kroku `kilwater gracza` dalej decyduje o rysunku).
const LAYERS_ALL_ACTIVE_JEDEN_SWIAT = Object.freeze({ ...LAYERS_ALL_ACTIVE, kilwater: true });
// JEDEN ŚWIAT z tarczami 3D nowej gry (`src/gra/tarcze/obraz.js` zgłasza warstwę co klatkę): pass tarcz pomijany, gdy nic nie
// ma zawartości (tarcza w spoczynku niewidoczna, iskry wygasłe) — wariant z `shields: false` wybierany przez zgłoszenie
const LAYERS_JEDEN_SWIAT_BEZ_TARCZ = Object.freeze({ ...LAYERS_ALL_ACTIVE_JEDEN_SWIAT, shields: false });
const PLANET_RENDER_LAYER = 3;
const PLANET_HALO_RENDER_LAYER = 5;
const RING_PLANET_RENDER_LAYER = 6;
// Ring „Halo” przy pochylonej kamerze (haloRingGame.js — `tiltLayers`): pass ORTHO (jedna kamera świata — bez
// odchylenia perspektywy, które przesuwało wstęgę względem planety i statków z ruchem gracza) zaraz PO passie planety
// z ringiem, z czyszczeniem głębi — ring nad kulą planety. Ring liczy położenia względem oka SWOJEJ kamery (RTE,
// wysokość perspektywy z FOV i zoomu) — różnicę wysokości oka passa ortho dokłada `haloProjectRel` (uOrthoEyeDz).
// W passie tła ring szedł przed kulą, a przy pochyleniu elipsa ringu wchodzi w koło tarczy planety i kula ją
// zamalowywała (zgłoszenie usera 2026-12-03: „Ziemia zasłania ring”). Rysowany tylko po zgłoszeniu ringu w klatce
// (markRingTiltLayerActive).
export const RING_TILT_RENDER_LAYER = 12;
// Ośrodek warpa „Nurt” (src/3d/warp/medium.js): pass perspektywiczny po planetach, przed
// passem ortho — rysowany tylko, gdy sterownik warpa zgłosi aktywność (setWarpLayerActive).
export const WARP_MEDIUM_RENDER_LAYER = 8;
// Tło menu głównego (menuBackdrop3D.js): Ziemia z ringiem w kamerze kinowej.
// Rysuje ją tylko renderBackdrop — passy gry tej warstwy nie widzą.
export const MENU_BACKDROP_LAYER = 9;
// KILWATER skoku gracza (src/3d/warp/kilwater/ — tafla przestrzeni z refrakcją tła i strugi wzoru Gemini, 2026-12-08): pass
// `kilwater` (kamera ortho) zaraz przed passem gry — dolne strugi (KILWATER_UNDER_LAYER) z rozwiązaniem MSAA, kopia celu
// sceny do `kilwaterBackdrop` (tło pod taflą: niebo, planety, ringi, dolne strugi — bez okrętów i efektów passa gry),
// potem tafla (KILWATER_PLANE_LAYER) próbkująca kopię. Rysowany tylko po zgłoszeniu z kroku Core3D.fx
// (setKilwaterLayerActive — kasuje je start klatki efektów, jak DIST); kamery 3D — bez passa.
export const KILWATER_UNDER_LAYER = 13;
export const KILWATER_PLANE_LAYER = 14;
// Limity urządzenia brane z adaptera (PLAN §2, POSTEP § Limity): domyślne
// urządzenie WebGPU ma minimum ze specyfikacji — 8192 px tekstury (planety 8K,
// mapy ringu „Ultra” 16K), 16 tekstur i 16 varyingów na etap.
export const GPU_REQUIRED_LIMITS = Object.freeze([
  'maxTextureDimension2D', 'maxTextureArrayLayers', 'maxSampledTexturesPerShaderStage',
  'maxInterStageShaderVariables', 'maxVertexAttributes', 'maxStorageBuffersPerShaderStage',
  'maxStorageTexturesPerShaderStage', 'maxColorAttachmentBytesPerSample', 'maxBufferSize',
  'maxStorageBufferBindingSize', 'maxComputeInvocationsPerWorkgroup', 'maxComputeWorkgroupStorageSize',
  'maxComputeWorkgroupSizeX', 'maxComputeWorkgroupSizeY'
]);
// Tarcze: własna warstwa ortho (kamera ortho, bez czyszczenia głębi). Tarcza
// to emisja (blend addytywny), a nie powierzchnia oświetlana słońcem — maski
// cienia nie czyta i świeci w cieniu planety tak samo jak poza nim.
const SHIELD_RENDER_LAYER = 7;
// Warstwy rysowane kamerą ortho (reszta — perspektywą): świat gry, ring-planety,
// tarcze. Rozgrzewka passa (prewarmPass) bierze z tego kamerę dla warstwy.
const ORTHO_PASS_LAYERS = new Set([0, RING_PLANET_RENDER_LAYER, SHIELD_RENDER_LAYER, FX_DISTORT_LAYER, FX_OVERLAY_LAYER, KILWATER_UNDER_LAYER, KILWATER_PLANE_LAYER]);
// POCHYLENIE KAMERY (domyślne od 2026-12-02, `?izo=0` — z góry; src/render/viewRoll.js): wszystko, co ma miejsce w świecie gry, rysuje
// JEDNA kamera — FG (mostki, światła pozycyjne, stacje), planety i ich poświaty też idą kamerą ortho (ciała niebieskie
// jako kule w miejscu z rozgrywki — planet3d.assets.js, tiltBodyPlace). Perspektywa zostaje tłu (warstwa 1) i warpowi.
// Rozstrzygane RAZ przy init z adresu strony (worker: adres strony z RenderWorld.pageSearch) — warstwa passa i jej
// rozgrzewka mają ten sam typ kamery od pierwszej kompilacji.
const TILT_ORTHO_EXTRA_LAYERS = new Set([2, PLANET_RENDER_LAYER, PLANET_HALO_RENDER_LAYER, RING_TILT_RENDER_LAYER]);
export function tiltPassesFromSearch(search) {
  return cameraTiltFromSearch(search) > 0;
}
// Warstwy passów sceny gry w kolejności rozgrzewki (wpisy „start gry” rejestru, klatka zero — prewarmVisibleNow).
const GAME_PASS_LAYERS = Object.freeze([0, SHIELD_RENDER_LAYER, 2, 1, PLANET_RENDER_LAYER, PLANET_HALO_RENDER_LAYER, RING_PLANET_RENDER_LAYER]);
// Kamera perspektywy z góry (gałąź płaska syncCamera): wysokość nad płaszczyzną gry liczona z FOV tak, żeby
// z = 0 pokrywało się z kamerą ortho (ten sam kąt bierze tryb „z góry 3D” — topFov w camera3DRig.js).
// Kamery 3D (free3d) piszą w cameraPersp własne FOV, near i far, więc gałąź płaska ustawia te przy każdym
// wywołaniu — inaczej po powrocie do kamery klasycznej warstwy poza z = 0 (mgławica, planety tła, ring)
// zostawały w skali ostatniej kamery 3D.
const FLAT_PERSP_FOV = 35;
const FLAT_PERSP_NEAR = 100;
const FLAT_PERSP_FAR = 500000;
// Shadow shafts: WSZYSTKIE okludery są analityczne (dyski / pola odległości
// kadłubów / pierścienie w world-space, liczone per piksel w shaderze passa).
// Pass NIE mnoży już obrazu — pisze maskę widoczności słońca (sunShadowTarget,
// sunShadowMask.js), a materiały same gaszą nią człon słońca albo kładą smugę
// na tło. Okluzja screen-space (sylwetki renderowane do maski) odeszła dawno:
// nie obejmowała okluderów poza kadrem, gubiła małe kadłuby po downresie
// i kosztowała 4 dodatkowe przejścia sceny na viewport.
const SHAFT_DISC_CAP = 48;      // planety + księżyce + największe asteroidy
// Kadłuby: pole odległości sylwetki (hullShadowSdf.js), jeden wpis na statek.
const SHAFT_HULL_CAP = HULL_SDF_SHAFT_CAP;
// Ringi „Halo” (Ziemia, Mars, Jowisz): przy 2 trzeci zarejestrowany ring (zwykle Jowisz) nie rzucał
// smugi, a pas cienia ringu na jego tarczy był.
const SHAFT_RING_CAP = 3;
// Siła cienia kadłuba: planeta gasi scenę do czerni (umbra), statek ma tylko
// przygaszać — pełna siła robiła z każdego okrętu czarną kałużę na mgławicy.
const HULL_SHADOW_STRENGTH = 0.55;

// Poziomy jakości shadow shafts — po przejściu na pełną analitykę jedyne
// różnice to długość smug, budżet kadłubów-okluderów i liczba kroków marszu
// po SDF kadłuba (koszt = ALU i próbki w jednym fullscreen passie, zero
// rekompilacji, więc nawet Low wygląda poprawnie na każdym zoomie).
// discLenMul liczony w PROMIENIACH tarczy, capsuleLenMul w DŁUGOŚCIACH
// kadłuba, capsuleBudget w kadłubach (nazwy kluczy zostają — okluder statku
// to dziś pole odległości sylwetki, nie kapsuła). Poprzednie wartości
// (18 R / 10 kadłubów na medium) dawały smugi ciągnące się przez pół
// sektora — 400u fregata rzucała cień na 4000u.
export const SHADOW_SHAFTS_QUALITY = {
  off: { enabled: false, discLenMul: 3.5, capsuleLenMul: 2, capsuleBudget: 12, hullSteps: 16 },
  low: { enabled: true, discLenMul: 3.5, capsuleLenMul: 2, capsuleBudget: 12, hullSteps: 16 },
  medium: { enabled: true, discLenMul: 5, capsuleLenMul: 3, capsuleBudget: 24, hullSteps: 24 },
  high: { enabled: true, discLenMul: 7, capsuleLenMul: 4, capsuleBudget: 32, hullSteps: 32 }
};

export function resolveShadowShaftsQuality(level) {
  const key = String(level || '').toLowerCase();
  const norm = key === 'med' ? 'medium' : key;
  const cfg = SHADOW_SHAFTS_QUALITY[norm] || SHADOW_SHAFTS_QUALITY.medium;
  return { level: SHADOW_SHAFTS_QUALITY[norm] ? norm : 'medium', ...cfg };
}

// Pole przesłaniające zastępcze (1×1, T = 1 = pełne słońce), dopóki właściciel pola nie
// poda swojej tekstury: węzeł tekstury potrzebuje przy budowie tekstury tego samego rodzaju
// (2D, filtr liniowy); przy uFieldOccOn = 0 i tak nic jej nie czyta.
function createFieldOccPlaceholderTexture() {
  const t = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
  t.name = 'Core3D.sunOcclusionField:zastepcza';
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

// Wyjście passa = MASKA (sunShadowMask.js): R = cień powierzchni (tarcze + kadłuby
// + pole), G = smuga tła (R + ringi), B = mrok gęstego pola; 0 = pełne słońce.
// Port 1:1 dawnego fragmentu GLSL (te same wzory w tej samej kolejności), bez gałęzi
// podzielonego ekranu (split = dwa renderSingle, każdy liczy swoją maskę — zadanie 01).
function shadowShaftsMaskNode(u) {
  const uSunActive = uniformNode(u.uSunActive);
  const uShaftGain = uniformNode(u.uShaftGain);
  const uSunWorld = uniformNode(u.uSunWorld);
  const uCamCenter = uniformNode(u.uCamCenter);
  const uViewWorldSize = uniformNode(u.uViewWorldSize);
  const uViewRot = uniformNode(u.uViewRot);
  const uDiscLenMul = uniformNode(u.uDiscLenMul);
  const uDiscCount = uniformNode(u.uDiscCount);
  const uDiscs = uniformNode(u.uDiscs);
  const uDiscAxis = uniformNode(u.uDiscAxis);
  const uDiscB = u.uDiscB ? uniformNode(u.uDiscB) : null;
  const uRingCount = uniformNode(u.uRingCount);
  const uRings = uniformNode(u.uRings);
  const uFieldOcc = uniformNode(u.uFieldOcc);
  const uFieldOccOn = uniformNode(u.uFieldOccOn);
  const uFieldOccRect = uniformNode(u.uFieldOccRect);
  const hullUniforms = {
    uHullSdf: uniformNode(u.uHullSdf), uHullCount: uniformNode(u.uHullCount), uHullSteps: uniformNode(u.uHullSteps),
    uHullLenMul: uniformNode(u.uHullLenMul), uHullA: uniformNode(u.uHullA), uHullM: uniformNode(u.uHullM), uHullC: uniformNode(u.uHullC),
    uHullB: u.uHullB ? uniformNode(u.uHullB) : null
  };

  return Fn(() => {
    const out = vec4(0.0, 0.0, 0.0, 1.0).toVar('maskOut');
    If(uSunActive.notEqual(0), () => {
      // UV kwadu WebGPU ma v = 0 u GÓRY celu; świat liczymy jak GLSL z v od dołu —
      // wiersz 0 maski (góra) = największe y sceny, jak u materiałów czytających ją po
      // screenUV (też od góry). Orientację pilnuje scripts/webgpu/maska-slonca.mjs.
      const uvGl = vec2(uv().x, float(1.0).sub(uv().y)).toVar('maskUvGl');
      // Rulon warpa (rulon.js): materiały czytają maskę w ZGIĘTYM pikselu — świat piksela to płaski
      // punkt z odwrotności rulonu.
      If(RULON.k.greaterThan(1e-7), () => {
        const span = RULON.viewHalf.mul(2.0);
        uvGl.assign(rulonInverse(uvGl.sub(0.5).mul(span)).xy.div(span).add(0.5));
      });
      // Obrót kadru (cam.roll, viewRoll.js): przesunięcie piksela od środka w osiach ekranu → osie sceny,
      // uViewRot = (cos, −sin roll) — kamera three obrócona o −roll; bez obrotu (1, 0): wynik jak dawniej.
      const offV = uvGl.sub(0.5).mul(uViewWorldSize).toVar('maskOffV');
      const worldP = uCamCenter.add(vec2(
        offV.x.mul(uViewRot.x).sub(offV.y.mul(uViewRot.y)),
        offV.x.mul(uViewRot.y).add(offV.y.mul(uViewRot.x))
      )).toVar('maskWorldP');

      // Kierunek do słońca liczony PER PIKSEL (nie per kamera) — poprawna
      // paralaksa smug przy okluderach blisko słońca.
      const toSun = uSunWorld.sub(worldP).toVar();
      const sunDist = length(toSun).toVar();
      If(sunDist.greaterThanEqual(1.0), () => {
        const d = toSun.div(sunDist).toVar();
        const shadow = float(0.0).toVar('maskShadow');
        const insideDisc = float(0.0).toVar();

        // ── Dyski: planety, księżyce, największe asteroidy ───────────────
        // Wnętrze tarczy pomijane (along <= exitDist) — dzienna strona
        // planety zostaje przy własnym oświetleniu z jej shadera.
        // disc.w = siła cienia: planeta 1,0 (umbra), asteroida ~0,5 (skala
        // skały nie uzasadnia czarnej dziury w mgławicy).
        // Środek i promień tarczy = miejsce, gdzie ciało WIDAĆ w płaszczyźnie gry (ciała tła z perspektywy,
        // soczewka warpa), oś smugi z prawdziwego środka ciała — liczone na CPU (_resolveShaftDiscs).
        Loop({ start: int(0), end: uDiscCount, type: 'int', condition: '<', name: 'discIdx' }, ({ discIdx }) => {
          // Pudło tarczy i jej smugi w świecie (shaftDiscAabb — CPU): piksel poza nim nie leży ani w tarczy, ani w smudze.
          if (uDiscB) {
            const dB = uDiscB.element(discIdx);
            If(worldP.x.lessThan(dB.x).or(worldP.y.lessThan(dB.y)).or(worldP.x.greaterThan(dB.z)).or(worldP.y.greaterThan(dB.w)), () => { Continue(); });
          }
          const disc = uDiscs.element(discIdx).toVar();
          const discR = disc.z.toVar();
          If(discR.lessThanEqual(0.0), () => { Continue(); });
          const axis = uDiscAxis.element(discIdx).xy.toVar();
          If(dot(axis, axis).lessThan(0.5), () => { Continue(); });
          const rel = worldP.sub(disc.xy).toVar();
          If(dot(rel, rel).lessThan(discR.mul(discR)), () => { insideDisc.assign(1.0); });
          const along = dot(rel, axis).toVar();
          If(along.lessThanEqual(0.0), () => { Continue(); });
          const perp = abs(dot(rel, vec2(axis.y.negate(), axis.x))).toVar();
          const exitDist = sqrt(max(discR.mul(discR).sub(perp.mul(perp)), 0.0)).toVar();
          If(along.lessThanEqual(exitDist), () => { Continue(); });
          const fallT = clamp(along.sub(exitDist).div(max(discR.mul(uDiscLenMul), 1.0)), 0.0, 1.0).toVar();
          const fall = float(1.0).sub(smoothstep(0.55, 1.0, fallT));
          // Rozmycie rośnie po ZNORMALIZOWANEJ długości smugi, więc po jej
          // skróceniu musi rosnąć wolniej — inaczej stożek rozlewa się na boki
          // zamiast być smugą.
          const soft = discR.mul(fallT.mul(0.14).add(0.04)).toVar();
          const edge = float(1.0).sub(smoothstep(discR.sub(soft), discR.add(soft), perp));
          shadow.assign(max(shadow, edge.mul(fall).mul(max(disc.w, 0.0))));
        });

        // ── Kadłuby statków: pole odległości sylwetki ───────────────────
        // hullSdfShadow (hullShadowSdf.js) idzie po SDF kadłuba promieniem
        // do słońca, więc smuga zaczyna się na burcie i obejmuje kolce oraz
        // rozwidlenia. Piksele na WŁASNYM kadłubie są w kanale powierzchni
        // pomijane — łańcuch kapsuł pomijał tylko wnętrze tej samej kapsuły
        // i każda rzucała cień na kadłub pod sąsiednią.
        // Statek nie robi czarnej dziury jak planeta — smuga tylko przygasza.
        // x = powierzchnia (bez samocienia), y = tło: przez dziury w kadłubie widać tło
        // w cieniu aż do brzegu wyrwy (bez jasnej obwódki — opis w hullSdfShadow).
        const hullShadow = hullSdfShadow(hullUniforms, worldP, d, sunDist).mul(HULL_SHADOW_STRENGTH).toVar();
        const backdropShadow = max(shadow, hullShadow.y).toVar('maskBackdrop');
        shadow.assign(max(shadow, hullShadow.x));

        // ── Pole przesłaniające słońce (gęsty pas asteroid) ─────────────
        // Transmitancja wzdłuż promienia do słońca liczona na CPU; tu tylko
        // mnoży widoczność — kadłuby, odłamki i skały gry gasną w głębi pola.
        // Kanał B = mrok pola (1 − T): w nim gaśnie też otoczenie (sunFill),
        // bo w rdzeniu pola nie ma już pyłu oświetlonego słońcem. Tekstura
        // = DataTexture (v = 0 w pierwszym wierszu danych, y świata rośnie z v).
        // uFieldOccOn = SIŁA pola 0..1 (zanik pola przy skoku gracza — asteroidBelt.js WARP_FADE): T → 1 − (1 − T) · siła.
        const fieldDark = float(0.0).toVar();
        If(uFieldOccOn.greaterThan(0.001), () => {
          const fuv = worldP.sub(uFieldOccRect.xy).mul(uFieldOccRect.zw).toVar();
          If(fuv.x.greaterThanEqual(0.0).and(fuv.y.greaterThanEqual(0.0)).and(fuv.x.lessThanEqual(1.0)).and(fuv.y.lessThanEqual(1.0)), () => {
            const fieldT = float(1.0).sub(float(1.0).sub(texture(uFieldOcc, fuv, float(0)).r).mul(uFieldOccOn)).toVar();
            shadow.assign(float(1.0).sub(float(1.0).sub(shadow).mul(fieldT)));
            backdropShadow.assign(float(1.0).sub(float(1.0).sub(backdropShadow).mul(fieldT)));
            fieldDark.assign(float(1.0).sub(fieldT));
          });
        });

        // Cień POWIERZCHNI (kanał R) kończy się tutaj: tarcze + kadłuby + pole.
        const surfaceShadow = float(shadow).toVar();

        // ── Pierścienie (ring „Halo” wokół planety) — tylko smuga TŁA ─────
        // Okrąg to ściana 2D ze słońcem w płaszczyźnie gry. Ring liczy własne
        // słońce (zaćmienie + cień ścian, słońce 49°) i ten okrąg mu przeczy:
        // gasił wewnętrzną połowę ringu i statki między nim a planetą. Zostaje
        // tylko w kanale tła (G).
        // Piksele wewnątrz tarczy planety pomijamy: pas cienia ringu na
        // POWIERZCHNI rysuje analityczny term w shaderze planety (uRingShadow*)
        // — bez tego pas byłby liczony podwójnie.
        If(insideDisc.lessThan(0.5), () => {
          Loop({ start: int(0), end: uRingCount, type: 'int', condition: '<', name: 'ringIdx' }, ({ ringIdx }) => {
            // dwa vec4 na ring: (środek, promień, zasięg) i (siła, —) — siła < 1: ring w soczewce warpa
            const ring = uRings.element(ringIdx.mul(2)).toVar();
            const ringK = uRings.element(ringIdx.mul(2).add(1)).x.toVar();
            const ringR = ring.z.toVar();
            If(ringR.lessThanEqual(0.0), () => { Continue(); });
            const rel = worldP.sub(ring.xy).toVar();
            const b = dot(rel, d).toVar();
            const c2 = dot(rel, rel).sub(ringR.mul(ringR)).toVar();
            const discriminant = b.mul(b).sub(c2).toVar();
            If(discriminant.lessThanEqual(0.0), () => { Continue(); });
            const sq = sqrt(discriminant).toVar();
            // wewnątrz okręgu: wyjście w stronę słońca; na zewnątrz: wejście
            const tHit = select(c2.lessThan(0.0), b.negate().add(sq), b.negate().sub(sq)).toVar();
            If(tHit.lessThanEqual(0.0).or(tHit.greaterThanEqual(sunDist)), () => { Continue(); });
            const ringShade = float(1.0).sub(smoothstep(0.0, max(ring.w, 1.0), tHit)).mul(0.85).mul(ringK);
            backdropShadow.assign(max(backdropShadow, ringShade));
          });
        });

        const surfaceOut = clamp(surfaceShadow, 0.0, 1.0).mul(uShaftGain).toVar();
        const backdropOut = clamp(backdropShadow, 0.0, 1.0).mul(uShaftGain).toVar();
        // Maska ma 8 bitów: długi gradient smugi na mgławicy robiłby schodki.
        // Statyczny szum ±0,5/255 (bez czasu — nie pełza), tylko pod smugą,
        // żeby pełne słońce zostało dokładnym zerem. Piksel jak gl_FragCoord
        // WebGL (y od dołu celu) — ten sam wzór szumu co w bazie.
        const fragCoordGl = vec2(screenCoordinate.x, screenSize.y.sub(screenCoordinate.y));
        const dither = fract(float(52.9829189).mul(fract(dot(fragCoordGl, vec2(0.06711056, 0.00583715))))).sub(0.5).div(255.0).toVar();
        surfaceOut.assign(select(surfaceOut.greaterThan(0.0), clamp(surfaceOut.add(dither), 0.0, 1.0), float(0.0)));
        backdropOut.assign(select(backdropOut.greaterThan(0.0), clamp(backdropOut.add(dither), 0.0, 1.0), float(0.0)));
        out.assign(vec4(surfaceOut, backdropOut, clamp(fieldDark, 0.0, 1.0).mul(uShaftGain), 1.0));
      });
    });
    return out;
  })();
}

/**
 * Pudło (świat, osie sceny) tarczy i jej smugi w masce słońca — LUSTRO warunków pętli tarcz (shadowShaftsMaskNode):
 * piksel wnosi coś tylko w tarczy (|rel| < R — insideDisc) albo w smudze: along = rel · oś ∈ (0, R + max(R · lenMul, 1)),
 * |perp| < 1,18 R (krawędź R + miękkość ≤ 0,18 R). Oś nie musi być jednostkowa (along, perp skalują się z |oś|). Zapas
 * 2 j. + 0,1 % zasięgu (float32 świata przy 5–10 mln j.). Tarcza nieaktywna (R ≤ 0, |oś|² < 0,5) — pudło puste.
 * Bez tego każdy piksel maski przechodził pętlę po wszystkich tarczach (2026-10-17: 20 tarcz w bitwie przy pasie
 * asteroid — 0,25–0,29 ms GPU maski przy 5120 × 1440).
 */
export function shaftDiscAabb(out, o, x, y, R, ax, ay, lenMul) {
  const a2 = ax * ax + ay * ay;
  if (!(R > 0) || !(a2 >= 0.5)) { out[o] = 1e30; out[o + 1] = 1e30; out[o + 2] = -1e30; out[o + 3] = -1e30; return out; }
  const L = Math.sqrt(a2), ux = ax / L, uy = ay / L;
  const aMax = (R + Math.max(R * Math.max(lenMul, 0), 1)) / L, pMax = 1.18 * R / L;
  const ex = ux * aMax, ey = uy * aMax, px = Math.abs(-uy * pMax), py = Math.abs(ux * pMax);
  const pad = 2 + 1e-3 * (aMax + R);
  out[o] = Math.min(x - R, x + Math.min(0, ex) - px) - pad;
  out[o + 1] = Math.min(y - R, y + Math.min(0, ey) - py) - pad;
  out[o + 2] = Math.max(x + R, x + Math.max(0, ex) + px) + pad;
  out[o + 3] = Math.max(y + R, y + Math.max(0, ey) + py) + pad;
  return out;
}

// Pass maski widoczności słońca: QuadMesh + NodeMaterial do sunShadowTarget (RGBA8, bez
// MSAA i głębi, NoBlending — quad nadpisuje każdy teksel). Uniformy w kształcie
// `material.uniforms` (adapter uniformy.js) — _renderSunShadowMask ustawia `.value` jak na
// WebGL; tablice (dyski, kadłuby A/M/C, ringi) to uniformArray (`.value` → Vector4 gry,
// Vector4.set w miejscu, pakowane raz na render — jeden quad na render). Bufory uniformów
// etapu fragmentów: grupa obiektu + 6 tablic = 7 (limit 12).
export function createShadowShaftsPass() {
  const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));
  const uniforms = uniformsAdapter({
    uSunActive: uniform(0, 'int'),
    uShaftGain: uniform(1.0),
    uSunWorld: uniform(new THREE.Vector2(0, 0)),
    uCamCenter: uniform(new THREE.Vector2(0, 0)),
    uViewWorldSize: uniform(new THREE.Vector2(1, 1)),
    uViewRot: uniform(new THREE.Vector2(1, 0)),   // obrót kadru: (cos, −sin roll) — viewRoll.js
    uDiscLenMul: uniform(5.0),
    uDiscCount: uniform(0, 'int'),
    uDiscs: uniformArray(v4(SHAFT_DISC_CAP), 'vec4'),
    // uDiscAxis[i].xy: jednostkowa oś smugi tarczy i (od słońca), z prawdziwego środka ciała.
    uDiscAxis: uniformArray(v4(SHAFT_DISC_CAP), 'vec4'),
    // pudło tarczy i jej smugi w świecie (minX, minY, maxX, maxY — shaftDiscAabb): szybkie odrzucenie piksela
    uDiscB: uniformArray(v4(SHAFT_DISC_CAP), 'vec4'),
    uHullLenMul: uniform(3.0),
    uHullCount: uniform(0, 'int'),
    uHullSteps: uniform(24, 'int'),
    // Kadłuby: tablica warstw SDF (HullShadowSdf.texture — ustawiana w render(), do tego
    // czasu zastępcza tego samego rodzaju) i A/M/C na statek, układ jak w hullSdfShadow.
    uHullSdf: texture(createHullSdfPlaceholderTexture(), vec2(0.5)),
    uHullA: uniformArray(v4(SHAFT_HULL_CAP), 'vec4'),
    uHullM: uniformArray(v4(SHAFT_HULL_CAP), 'vec4'),
    uHullC: uniformArray(v4(SHAFT_HULL_CAP), 'vec4'),
    // pudło cienia kadłuba w świecie (minX, minY, maxX, maxY — hullShadowAabb): szybkie odrzucenie piksela
    uHullB: uniformArray(v4(SHAFT_HULL_CAP), 'vec4'),
    uRingCount: uniform(0, 'int'),
    // uRings[2i]: xy = środek (three-space), z = promień pasma, w = zasięg cienia; uRings[2i + 1].x = siła (1 — pełna,
    // mniej — ring w soczewce warpa gaśnie jak tarcza planety; ten sam bufor — limit 12 buforów uniformów na etap)
    uRings: uniformArray(v4(SHAFT_RING_CAP * 2), 'vec4'),
    // Pole przesłaniające słońce (gęste pola asteroid): tekstura transmitancji T (R8)
    // wokół kamery; xy = róg prostokąta (three-space), zw = 1 / rozmiar. Mnoży
    // widoczność w obu kanałach.
    uFieldOcc: texture(createFieldOccPlaceholderTexture(), vec2(0.5)),
    uFieldOccOn: uniform(0.0),
    uFieldOccRect: uniform(new THREE.Vector4(0, 0, 1, 1))
  });
  const material = new THREE.NodeMaterial();
  material.name = 'Core3D.sunShadowMask';
  material.uniforms = uniforms;
  material.fragmentNode = shadowShaftsMaskNode(uniforms);
  material.blending = THREE.NoBlending;
  material.transparent = false;
  material.depthTest = false;
  material.depthWrite = false;
  material.fog = false;
  material.lights = false;
  const quad = new THREE.QuadMesh(material);
  quad.name = 'Core3D.sunShadowMask';
  return {
    name: 'shadowShafts', bucket: 'shafts', enabled: true, quad, material,
    hullSdfPlaceholder: uniforms.uHullSdf.value, fieldOccPlaceholder: uniforms.uFieldOcc.value
  };
}

// Mapa cienia słońca PER PASS (zadanie 23) — semantyka WebGLShadowMap z bazy: mapa rysowana tuż przed
// passem, który ją czyta, z rzucającymi TYLKO z warstw kamery tego passa (Core3D: przed passem ortho —
// warstwa 0, przed FG — warstwa 2 i trzymacze rozgrzewki cienia, SHADOW_WARM_LAYER); pozostałe passy
// (planety, ring-planety) czytają ostatnią mapę, jak na WebGL. ShadowNode three r183 odświeża mapę
// najwyżej raz na klatkę rAF i rysuje wszystkie warstwy kamery cienia (gra: layers.enableAll) — łapacz
// cienia warstwy 0 (z = −2) dostawał cień obiektów FG (stacje, rozpad stacji: cień bryły-ducha nad
// planetą), a drugi widok podzielonego ekranu — mapę z kamery pierwszego. Tu odświeżenie tylko na
// żądanie Core3D (`shadow.needsUpdate` przed passem), warstwy z `passLayersMask`.
// Pozycja odbiorcy cienia względem kamery passa (świat − oko, małe liczby) — PassShadowNode z `precyzyjny`.
const _cienWzgl = /*@__PURE__*/ property('vec3', 'cienWzglKamery');
const _cienT = new THREE.Matrix4();

export class PassShadowNode extends THREE.ShadowNode {
  static get type() {
    return 'PassShadowNode';
  }

  // Barwę mapy cienia czyta tylko cień przepuszczający światło (`shadowMap.transmitted`), którego gra nie używa: jeden kanał zamiast czterech
  // to 16 MB zamiast 64 przy mapie 4096.
  setupRenderTarget(shadow, builder) {
    const r = super.setupRenderTarget(shadow, builder);
    if (builder.renderer.shadowMap.transmitted !== true) r.shadowMap.texture.format = THREE.RedFormat;
    return r;
  }

  /**
   * `precyzyjny` (nowa gra — `Core3D.jedenSwiat`): ODCZYT CIENIA W UKŁADZIE KAMERY. three liczy współrzędne cienia jako
   * `macierz cienia × positionWorld` we float32 — przy świecie skali ×10 (okręt ~65 mln j. od zera świata) krok float32
   * to 8 j., a iloczyn z przesunięciem macierzy gubi kilka j. głębi i położenia w mapie: płyty okrętu zacieniają się
   * same w łatach, które pełzają przy ruchu (zgłoszenie 2026-12-14; A/B — `docs/nowa-gra/CIEN-duze-liczby-2026-12-14.md`).
   * Tu: pozycja względem oka z `positionView` (modelViewMatrix złożona w double) obrócona do osi świata
   * (`cameraWorldMatrix × (p, 0)` — bez przesunięcia), macierz cienia × przesunięcie do oka złożona na CPU w double
   * (`macierzWzgl`). Obejmuje KAŻDEGO odbiorcę cienia Słońca (płyty, wieże, księżyce…) — graf raz, bez nowego
   * pipeline'u w biegu. Uniform `precyzja` (1 — odczyt precyzyjny, 0 — dawny) — A/B narzędzi w jednym przebiegu.
   * Bez flagi węzeł jest dokładnie dawnym (dema, stara ścieżka — bit w bit).
   */
  constructor(light, { precyzyjny = false } = {}) {
    super(light);
    /** Maska warstw rzucających dla następnego odświeżenia (0 = warstwy kamery cienia bez zmian). */
    this.passLayersMask = 0;
    this.precyzyjny = precyzyjny === true;
    this.precyzja = this.precyzyjny ? uniform(1) : null;
    this._macierzW = new THREE.Matrix4();
    this.macierzWzgl = this.precyzyjny
      ? uniform(new THREE.Matrix4()).setGroup(renderGroup).onRenderUpdate(({ camera }) => {
        const e = camera.matrixWorld.elements;
        _cienT.makeTranslation(e[12], e[13], e[14]);
        return this._macierzW.multiplyMatrices(this.shadow.matrix, _cienT);
      })
      : null;
  }

  // Wywoływane przy budowie KAŻDEGO odbiorcy (graf cienia `_node` jest wspólny) — wartość pozycji względnej per materiał.
  setupShadowPosition(builder) {
    super.setupShadowPosition(builder);
    if (!this.precyzyjny) return;
    const wlasna = builder.material.receivedShadowPositionNode || builder.context.shadowPositionWorld;
    _cienWzgl.assign(wlasna ? wlasna.sub(cameraPosition) : cameraWorldMatrix.mul(vec4(positionView, 0)).xyz);
  }

  setupShadowCoord(builder, shadowPosition) {
    if (this.precyzyjny) {
      const normalBias = reference('normalBias', 'float', this.shadow).setGroup(renderGroup);
      const p = this.macierzWzgl.mul(vec4(_cienWzgl.add(normalWorld.mul(normalBias)), 1));
      shadowPosition = select(this.precyzja.greaterThan(0.5), p, shadowPosition);
    }
    return super.setupShadowCoord(builder, shadowPosition);
  }

  updateBefore(frame) {
    const shadow = this.shadow;
    if (shadow.needsUpdate !== true) return;
    const layers = shadow.camera.layers;
    const saved = layers.mask;
    if (this.passLayersMask !== 0) layers.mask = this.passLayersMask;
    try {
      this.updateShadow(frame);
    } finally {
      layers.mask = saved;
    }
    // Pierwsze odświeżenie tworzy mapę (nowa wersja tekstury głębi) — needsUpdate zostaje na następny pass, jak w three.
    if (this.shadowMap && this.shadowMap.depthTexture.version === this._depthVersionCached) shadow.needsUpdate = false;
  }
}

const BLEND_ADD_ONE_ONE = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendEquationAlpha: THREE.AddEquation,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneFactor
};

// Pełnoekranowy quad (QuadMesh + materiał węzłowy) dokładany do bieżącego celu —
// halo planet w passach sceny. Backend WebGPU trzyma zawartość celu MSAA między
// render() (storeOp store, SPIKE 4b), więc quad z blendingiem pisze wprost do
// composerTarget; obejście z WebGL (inwalidacja renderbuffera po resolve) znika.
function makeFullscreenBlendPass(name, bucket, sourceTexture, blendConfig) {
  const material = new THREE.NodeMaterial();
  material.name = name;
  material.fragmentNode = texture(sourceTexture);
  material.depthTest = false;
  material.depthWrite = false;
  material.transparent = true;
  material.fog = false;
  material.lights = false;
  Object.assign(material, blendConfig);
  const quad = new THREE.QuadMesh(material);
  quad.name = name;
  return { name, bucket, enabled: true, quad, material };
}

// Pass sceny: jedna warstwa, kamera ortho albo perspektywa passów Core3D, do
// bieżącego celu (composerTarget). clearColor = czyści kolor i głębię (tło),
// clearDepth = sama głębia; tarcze bez czyszczenia — testują głębię passa ortho.
function makeScenePass(name, bucket, layer, isOrtho, clearColor, clearDepth = true) {
  return { name, bucket, layer, ortho: isOrtho, clearColor, clearDepth, enabled: true };
}

function recordRenderDbg(name, ms) {
  const fn = RenderWorld.config.debugRecord;
  if (typeof fn !== 'function') return;
  if (!Number.isFinite(ms) || ms < 0) return;
  fn(name, ms);
}

// Gotowość urządzenia: Core3D.ready rozwiązuje się raz — true (WebGPU gotowe)
// albo false (brak WebGPU: gra pokazuje komunikat, renderer nie powstaje).
let resolveGpuReady = null;
const gpuReadyPromise = new Promise((resolve) => { resolveGpuReady = resolve; });

const _bbRight = new THREE.Vector3();
const _bbUp = new THREE.Vector3();
const _bbFwd = new THREE.Vector3();
// Wysokość kamery ortho kamery z góry nad płaszczyzną gry (gałąź płaska syncCamera).
const ORTHO_CAM_Z = 150000;
// Far kamery ortho (konstrukcja; tryb jednego świata ustawia go z zakresu ciał w kadrze, inne strony — ta wartość).
const ORTHO_FAR = 400000;
// JEDEN ŚWIAT 3D (nowa gra `gra.html`, 2026-12-13, decyzja użytkownika: „na rzucie izometrycznym musi być tak samo, bez
// sztuczek”): kamera pochylona to prawdziwy rzut równoległy pod `tilt` (ścięcie `tiltProjection` = obraz kamery obróconej,
// głębia = z świata — monotoniczna wzdłuż promienia), więc wystarczy (1) ciała w prawdziwym miejscu (planet3d.assets.js,
// `Core3D.jedenSwiat`), (2) WSPÓLNA GŁĘBIA passów świata po tle (jak kamery 3D) i (3) wysokość oraz zakres głębi kamery
// z rozmiarów ciał w kadrze: gra podaje w kamerze `zMin` / `zMax` [j. świata] — najniżej / najwyżej położone rzeczy, które
// mogą być w kadrze (kula planety ±R). Głębia ortho jest liniowa: krok ≈ (zMax − zMin) / 2²⁴ (Ziemia: ~0,005 j.).
export const JEDEN_SWIAT_GLEBIA = Object.freeze({ zapas: 1000, zMinDomyslne: -25000, zMaxDomyslne: 25000 });
/** Wysokość oka i far kamery ortho jednego świata dla zakresu z [zMin, zMax] (near = 1). */
export function zakresKameryJedenSwiat(zMin, zMax, out = { camZ: 0, far: 0 }) {
  const lo = Number.isFinite(zMin) ? Math.min(zMin, -1) : JEDEN_SWIAT_GLEBIA.zMinDomyslne;
  const hi = Number.isFinite(zMax) ? Math.max(zMax, 1) : JEDEN_SWIAT_GLEBIA.zMaxDomyslne;
  out.camZ = hi + JEDEN_SWIAT_GLEBIA.zapas;
  out.far = out.camZ - lo + JEDEN_SWIAT_GLEBIA.zapas;
  return out;
}
const _jsZakres = { camZ: 0, far: 0 };
// NEAR KAMERY ORTHO W PASSACH GRY (2026-12-03, okręty z Blendera pod kamerą pochyloną — src/3d/ships3d/modelSlabDepth.js):
// bufor głębi jest zmiennoprzecinkowy, więc krok głębi w świecie rośnie z odległością od płaszczyzny near. Z near = 1
// (149 999 j. nad płaszczyzną gry) krok przy okrętach to ~0,012 j. i warstwa głębi kadłuba (5,1 j.) miała kilkaset
// stopni. Passy gry (`ortho`, `tarcze` — wspólna głębia) rysują więc z near przysuniętym do płaszczyzny gry na
// `viewHeights` wysokości kadru (nie bliżej niż `minHeight` j.): krok głębi maleje razem z pikselem (zoom 1,5: near
// 11,5 tys. j. nad płaszczyzną, krok ~0,0014 j.), a przy małym zoomie near wraca do 1 — obraz i zasięg jak dotąd.
// Rzecz passu gry wyższa niż to (ponad kilkanaście wysokości kadru nad płaszczyzną) byłaby przycięta — passy ciał
// niebieskich, ringu i FG zostają przy near = 1. A/B: `?statkiGlebia=0` (dawna głębia), `?statkiGlebia=wzor` (sam wzór
// głębi wprost, near = 1), `Core3D.gameDepthNear` / `slabDepthExact` w biegu.
const ORTHO_NEAR = 1;
export const ORTHO_GAME_NEAR = Object.freeze({ viewHeights: 12, minHeight: 6000 });
/** Near kamery ortho passów gry dla kadru o wysokości `viewHeight` [j. świata] (kamera na wysokości `camZ`). */
export function orthoGameNear(viewHeight, camZ = ORTHO_CAM_Z) {
  const vh = Number.isFinite(viewHeight) && viewHeight > 0 ? viewHeight : Infinity;
  const above = Math.min(camZ - ORTHO_NEAR, Math.max(ORTHO_GAME_NEAR.minHeight, ORTHO_GAME_NEAR.viewHeights * vh));
  return camZ - above;
}
/** `?statkiGlebia=0|wzor` → { near, exact } (domyślnie oba włączone). */
export function gameDepthFromSearch(search) {
  let v = null;
  try { v = new URLSearchParams(String(search || '')).get('statkiGlebia'); } catch (e) { v = null; }
  return { near: !(v === '0' || v === 'wzor'), exact: v !== '0' };
}
const _slabPlane = { d0: 0, dz: 0 };

// Core3D._fixVector4Uniforms. Dawna funkcja zostaje; różnica w samym `w` unieważnia pierwszą składową i wymusza zapis.
function fixUpdateVector4(group) {
  let proto = group;
  while (!Object.hasOwn(proto, 'updateVector4')) proto = Object.getPrototypeOf(proto);
  const update = proto.updateVector4;
  if (update.fixedW) return;
  proto.updateVector4 = function (uniform) {
    const a = this.values, i = uniform.offset, w = uniform.getValue().w;
    // Kopia w JS i bufor rozjeżdżają się w klonie wiązania po `compileAsync` (pułapka 46), stąd oba porównania.
    if (a[i + 3] !== w || this._getBufferForType(uniform.getType())[i + 3] !== Math.fround(w)) a[i] = NaN;
    return update.call(this, uniform);
  };
  proto.updateVector4.fixedW = true;
}
// POCHYLENIE KAMERY (cam.tilt, prototyp `?izo=` — src/render/viewRoll.js): ścięcie w przestrzeni widoku kamery z góry
//   y' = y·cos(tilt) + (z świata)·sin(tilt),   z świata = z widoku + wysokość kamery
// dołożone do macierzy rzutu (P' = P·S). W kamerze ortho daje dokładnie obraz kamery pochylonej o `tilt` (dema/
// statki-3d/obraz/kamera.js); z = 0 pokrywa się w ortho i perspektywie jak dziś. Głębia (wiersz z) i przestrzeń widoku
// (światło, ściskanie głębi modeli, kolejność przesłaniania wzdłuż promienia) zostają jak z góry. Frustum three
// liczy z macierzy, więc culling siatek idzie za ścięciem sam.
const _tiltShear = new THREE.Matrix4();
// Też kamera ortho ringu „Halo” przy pochyleniu (haloRingGame.js — to samo ścięcie, oko na wysokości kamery ringu).
export function tiltProjection(cam, tilt, camZ) {
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  _tiltShear.set(
    1, 0, 0, 0,
    0, c, s, s * camZ,
    0, 0, 1, 0,
    0, 0, 0, 1
  );
  cam.projectionMatrix.multiply(_tiltShear);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}
// Mgła wojny: widok renderu (packFogView) — pola przepisywane w miejscu.
const _fogView = { persp: false, refX: 0, refY: 0, zoom: 1, roll: 0, tilt: 0, bufW: 1, bufH: 1, camZ: 1, inv: new THREE.Matrix4() };
const _fogRot = new THREE.Matrix4();

export const Core3D = {
  activeCam1: { x: 0, y: 0, zoom: 1 },
  // Druga kamera podzielonego ekranu (window.camera2) — ustawia ją syncCamera;
  // passy jej nie czytają: split to dwa renderSingle + wycinki (drawHexShips3D).
  activeCam2: null,

  canvas: null, renderer: null, scene: null, cameraOrtho: null, cameraPersp: null,
  // Część synchroniczna init() (scena, kamery, cele) → isInitialized; urządzenie
  // WebGPU → gpuReady / ready (render, kompilacja, wgrywanie tekstur czekają).
  ready: gpuReadyPromise, gpuReady: false, gpuUnsupported: false, gpuError: null,
  shadowCatcher: null, shadowCatcherFg: null, shadowCatchersDebug: false,
  // false — bez płaszczyzn-łapaczy cienia (nowa gra 3D: okręty na prawdziwej wysokości; `_passSunShadowInner`)
  planeShadowCatcher: true,
  // true — JEDEN ŚWIAT 3D (nowa gra, `gra.html`): ciała w prawdziwym miejscu w obu kamerach, wspólna głębia passów świata
  // w kamerze pochylonej, zakres głębi z `zMin` / `zMax` kamery gry (JEDEN_SWIAT_GLEBIA). Inne strony — false (bez zmian).
  jedenSwiat: false,
  // Część dem korzysta ze wspólnej głębi. Tylko gra ustala też tryb 3D grafów
  // cienia ciał. F2 zmienia uniform cienia, pozostawiając ten tryb bez zmian.
  get nowaGra3D() { return this.jedenSwiat === true && cienCial3DWlaczony(); },
  _orthoCamZ: ORTHO_CAM_Z,
  composerTarget: null, _scenePasses: null, _post: null,
  planetHaloTarget: null, haloDepthMaskMaterial: null,

  renderPassBg: null, renderPassPlanets: null, planetHaloPass: null, renderPassRingPlanets: null, renderPassRingTilt: null, renderPassWarp: null, renderPassKilwater: null, renderPassOrtho: null, renderPassShields: null, renderPassFg: null,
  heatHazeSources: null, heatHazeDirs: null, heatHazeCount: 0, heatHazeMaxSources: MAX_HEAT_HAZE_SOURCES, _heatHazeWorldScratch: new THREE.Vector3(),
  // cos pochylenia kamery, na którą policzono źródła klatki (_pushHeatHazeForCamera → uHeatTilt, kafle); 1 — z góry
  heatHazeTiltCos: 1,
  // Mgła wojny (src/game/fogOfWar.js → src/3d/fog/): świat mgły (createFogWorld) ustawia gra raz na klatkę
  // (setFogOfWar); rzut na kamerę KAŻDEGO renderu w _updateFogUniforms (podzielony ekran — widok swój).
  fogOfWar: null,
  // shadowShaftsPass (QuadMesh + NodeMaterial, createShadowShaftsPass) pisze maskę
  // widoczności słońca do sunShadowTarget (RGBA8, rozmiar bufora sceny, bez MSAA) —
  // patrz sunShadowMask.js; materiały czytają ją po screenUV.
  shadowShaftsPass: null, sunShadowTarget: null,
  // Światło z mapą cienia (słońce gry, planet3d.assets.js): odświeżane raz na
  // klatkę na starcie render() — w WebGPU cień jest per światło (SPIKE 9).
  _sunShadowLight: null,
  // Scalone wysyłki buforów uniformów (_coalesceUniformUploads): bufory z ≥ 2 zakresami, oszczędzone zapisy.
  uniformUploadStats: { merged: 0, savedWrites: 0, skippedFull: 0, skippedBytes: 0 },
  // wysyłki bufora z przeplotem pominięte jako powtórka tej samej wersji (_dedupeInterleavedUploads)
  attributeUploadStats: { skipped: 0 },
  // Czyszczenie celu sceny w passie sceny (loadOp clear, _runScenePass) zamiast osobnych passów renderer.clear three
  // i rozwiązanie MSAA celu sceny tylko w ostatnim passie renderu (_skipIntermediateResolves) — 2026-10-29, pole asteroid
  // przy 5120 × 1440. A/B w biegu: Core3D.clearInPass / msaaResolveOnce = false (dawna ścieżka three).
  clearInPass: true,
  msaaResolveOnce: true,
  _resolveSkipTarget: null,
  resolveStats: { skipped: 0 },
  // Zgłoszenia kolejki GPU (src/3d/zbieraczZgloszen.js, 2026-10-17): three r183 robi queue.submit przy każdym
  // render / compute / clear (~20 na klatkę), a każde zgłoszenie w Chrome to osobne zadanie procesu GPU. Zbieracz
  // wysyła je razem na końcu klatki (wcześniej tylko przy konflikcie zapisu z odłożonymi poleceniami). Instalacja przy
  // urządzeniu (_initGpu) — `submitBatching = false` przed nią albo `?gpuSubmit=0` — bez instalacji (ścieżka three);
  // w biegu: `Core3D.submitBatching = false` — zgłoszenia od razu (A/B). Liczniki: `Core3D.submitStats`.
  _submitBatchingWanted: true,
  get submitBatching() { return ZBIERACZ.installed ? ZBIERACZ.enabled : this._submitBatchingWanted; },
  set submitBatching(v) {
    this._submitBatchingWanted = v !== false;
    if (ZBIERACZ.installed) {
      if (v === false) wyslijZgloszenia(ZGLOSZENIE_POWOD.WYLACZONE);
      ZBIERACZ.enabled = v !== false;
    }
  },
  get submitStats() { return ZBIERACZ.stats; },
  // Kolizje uuid w budowie TSL (src/3d/tsl/uuidWezlow.js): w grze ma być 0 — inaczej WGSL skażony cudzym węzłem.
  tslUuid: tslUuidStan,
  // Odświeżenia mapy cienia przed passami z łapaczem: wykonane / pominięte bez rzucających (_passSunShadow).
  shadowPassStats: { updated: 0, skipped: 0 },
  _shadowMapEmpty: false,
  // Analityczne okludery shaftów, zgłaszane co klatkę przez systemy gry:
  // dyski (planet3d.assets), kapsuły (hexShips3D),
  // pierścienie (ringi „Halo”, haloRingGame.js — Map po kluczu ringu, bez begin/reset).
  shaftDiscs: new Float32Array(SHAFT_DISC_CAP * 4), shaftDiscCount: 0,
  // Na dysk: głębokość ciała w scenie (z; 0 = płaszczyzna gry) i przesunięcie punktu, od którego liczy
  // się kierunek smugi (prawdziwy środek ciała), względem środka tarczy — pushShaftDiscWorld.
  shaftDiscSrc: new Float64Array(SHAFT_DISC_CAP * 3),
  // Tarcze w kadrze OSTATNIEJ maski (_resolveShaftDiscs): środek i promień tam, gdzie ciało widać
  // w płaszczyźnie gry, oś smugi (jednostkowa, od słońca); liczba −1 = jeszcze nie liczone.
  shaftDiscView: new Float64Array(SHAFT_DISC_CAP * 4), shaftDiscViewAxis: new Float64Array(SHAFT_DISC_CAP * 2),
  shaftDiscViewCount: -1,
  // Transmitancja słońca pola przesłaniającego na CPU ((x, y) świata gry → 0..1; pas asteroid) —
  // sunVisibilityAtWorld; null = bez pola.
  sunFieldCpu: null,
  sunOcclusionField: null,
  shaftHulls: new Float32Array(SHAFT_HULL_CAP * HULL_SDF_OCCLUDER_FLOATS), shaftHullCount: 0,
  shaftHullTexture: null,
  shaftRings: new Map(),
  // Czy na warstwach planet / halo / ring-planet / tarcz jest w tej klatce coś
  // widocznego. Pusty pass to i tak pełny obchód grafu sceny i osobny pass GPU
  // (rozwiązanie MSAA — tylko w ostatnim passie sceny, _skipIntermediateResolves).
  // Flagi ustawiają właściciele: planet3d.assets.js (tym samym cullingiem, którym
  // chowa planety) i shield3D.js — zachowawczo, w razie wątpliwości true. Ośrodek
  // warpa (warstwa 8) — odwrotnie: tylko gdy sterownik warpa zgłosi go w tej klatce.
  layerActivity: { planets: true, halo: true, ringPlanets: true, ringTilt: false, shields: true, warp: false },
  // Bloom: BloomGryCompute (algorytm BloomNode three = dawny pass WebGL, 12 kroków w jednym passie
  // compute — tsl/bloomCompute.js, zadanie 23) liczony w _renderPost przed „uber”; siła / promień /
  // próg to uniformy (_applyBloomPassConfig co klatkę z bloomConfig.js albo z konsoli: DevVFX.bloom),
  // rozmiar = bufor rysowania × resolutionScale w każdym renderze. Powstaje z urządzeniem (_createPost).
  bloomPass: null, bloomResolutionScale: BLOOM_DEFAULTS.resolutionScale, bloomBaseStrength: BLOOM_DEFAULTS.strength, bloomBaseThreshold: BLOOM_DEFAULTS.threshold,
  // Skala rozdzielczości bloomu z opcji grafiki (1 / 0,5), mnożona przez skalę strojenia w _getBloomConfig.
  bloomQualityScale: 1,
  // Post: dwa RenderPipeline zbudowane raz — z bloomem (_post) i bez (_postBezBloomu,
  // perfToggles.bloom = false: bez kosztu passów bloomu, bez przebudowy przy
  // przełączeniu). Wspólne uniformy „uber” (gorące powietrze, uHeatOn zamiast define).
  _postBezBloomu: null, _postUniforms: null,
  // BLASK NOWEGO SŁOŃCA (nowa gra, `jedenSwiat`; src/3d/slonce/): uniformy blasku „uber” i kernel sondy zasłonięcia
  // (_blask — z postem), stan Słońca tej klatki (slonceNowe — pisze go SlonceNowe w updatePlanets3D: { on, x, y, z
  // (środek w scenie), kat (promień kątowy rysowany), katPrawdziwy, rad [3] (radiancja środka w scenie), barwa [3] }),
  // sonda do wysłania w passie compute bloomu (_sondaDue), czas poprzedniej klatki (wygładzenie), liczniki.
  _blask: null, slonceNowe: null, _sondaDue: false, _sondaT: -1, _blaskOut: { blask: 0, welon: 0 }, _rzutTarczy: { x: 0, y: 0, R: 0, kraw: 0, katSrodka: 0, katBrzegu: 0 }, _extraKernels: [],
  // smugi Słońca (src/3d/slonce/smugiSlonca.js — kernele w passie compute bloomu, gdy _smugiDue)
  // promienie wybuchu reaktora (src/3d/wybuchReaktora/promienie.tsl.js): zgłoszenie klatki pisze moduł wybuchu (null — brak)
  promienieWybuchu: null, _promienieDue: false, promieniePodglad: 0, promienieStats: { klatki: 0, kernele: 0, jasne: 0, kraw: 0 }, _rzutPromieni: { x: 0, y: 0, l: 0, R: 0, kraw: 0 },
  _smugiDue: false, _smugiPoprz: false, smugiPodglad: false, _smugiOut: { jasne: 0, ciemne: 0 }, _smugiKsztalt: { kliny: 0 }, smugiStats: { klatki: 0, jasne: 0, ciemne: 0, kliny: 0 },
  slonceStats: { klatki: 0, sonda: 0, sila: 0, welon: 0, x: 0, y: 0, R: 0 },
  // ROZMYCIE RUCHU przy ogromnych prędkościach (nowa gra, `jedenSwiat`; src/3d/rozmycie/rozmycieRuchu.js — z postem):
  // zgłoszenie klatki pisze gra (src/gra/rozmycie/); bez ruchu ponad próg passy sceny idą jak bez niego.
  rozmycie: null, _pamiecZeSwiata: new WeakMap(),
  // Pomiar bloomu: haki wokół passu compute (kubełek 'bloom', przed renderem postu).
  _onBloomRenderBegin: null, _onBloomRenderEnd: null, _bloomT0: 0,
  _bloomInfoBefore: { calls: 0, triangles: 0, points: 0, lines: 0 },
  msaaSamples: 0,
  // Zegar GPU. Timery per pass mierzą czas CPU wokół pracy asynchronicznej, więc
  // gdy wąskim gardłem staje się karta, blokada wypada w losowym draw callu i
  // rozmazuje się po wszystkich passach — trzy razy w tej sesji wyglądało to jak
  // "wszystko nagle zwolniło 5x przy identycznej liczbie wywołań". To jest
  // jedyny pomiar, który rozstrzyga CPU vs GPU. WebGPU: znaczniki czasu
  // (trackTimestamp, cecha timestamp-query) rozwiązywane asynchronicznie —
  // najwyżej jedno zapytanie w locie na typ (render / compute), bez narastania
  // Promise (SPIKE 8). Wynik = ms GPU NA JEDNĄ KLATKĘ Core3D (render() — podzielony ekran: para
  // renderów — albo renderBackdrop()): średnia z pełnych klatek rozliczonych w ostatnim wyniku
  // (src/3d/zegarGpuKlatki.js — znacznik dostaje numer klatki Core3D przy przydziale, nie
  // renderer.info.frame: w workerze takt rAF three obejmował dziesiątki renderów — 2026-11-04).
  gpuFrameMs: 0,
  gpuComputeMs: 0,
  gpuFrameSamples: 0,
  gpuComputeSamples: 0,
  // Co którą klatkę Core3D mierzyć czas GPU (znaczniki czasu kosztują CPU na każdy pass — zadanie 23);
  // 1 = każda klatka (narzędzia pomiaru: koszt-klatki.mjs).
  gpuTimerSampleEvery: 4,
  _gpuTimerPending: { render: false, compute: false },
  // Numer klatki Core3D, dla której brama znaczników już rozstrzygnęła (zegar GPU: _gpuClock.fid).
  _gpuTimerGateFrame: -1,
  _gpuSplitHalf: 0,
  _gpuClock: null,
  // Numer BIEŻĄCEJ klatki Core3D zegara GPU (rośnie na końcu render()) i ms GPU jednej rozliczonej klatki
  // (−1 bez pełnej próbki, −2 nierozliczona — `zegarGpuKlatki.msKlatki`); nakładka wydajności nowej gry (P).
  get gpuFrameId() { return this._gpuClock ? this._gpuClock.fid : -1; },
  gpuFrameMsOf(fid) { return this._gpuClock ? this._gpuClock.msKlatki(fid) : -1; },
  _gpuTimestampFeature: false,
  _onGpuRenderTimestamp: null,
  _onGpuComputeTimestamp: null,
  _onGpuRenderTimestampError: null,
  _onGpuComputeTimestampError: null,
  perfToggles: { bloom: true, heatHaze: true, fxDistortion: true, shadowShafts: true, threeShadows: true, bgPass: true, planetPass: true, orthoPass: true, fgPass: true, fgBuildings: true, fgStations: true, fgWeapons: true, fgShadows: true, enginePointLights: false },
  shadowShaftsQuality: 'medium',
  _shaftCfg: resolveShadowShaftsQuality('medium'),
  _passTogglesDirty: true,
  pixelRatio: 1, width: 0, height: 0, isInitialized: false,
  // Opcje grafiki (src/game/graphicsQuality.js): skala rozdzielczości renderu 3D względem kanwy gry (px CSS;
  // null = dawne min(1,5; devicePixelRatio) — dema i narzędzia bez opcji) i próbki MSAA celu sceny (0 / 4) —
  // MSAA tylko przed init (zmiana próbek = nowy klucz KAŻDEGO pipeline'u, configureQuality).
  renderScale: null, msaaBoot: 4,
  // Hak przed utworzeniem urządzenia: (adapter) => void — dobór presetu przy pierwszym uruchomieniu (index.html).
  onAdapter: null, _msaaLocked: false,
  // RW-41c: strona trybu worker — init() bez urządzenia WebGPU (ustawia pierwszy moduł index.html przed init).
  noDevice: false,
  // px bufora rysowania na px kanwy gry (CSS): kamera ortho pokazuje kanwę / zoom j. świata, więc
  // px bufora na j. świata = zoom · pxScale (viewZoom). Ustawia resize.
  pxScale: 1,
  _clearColorScratch: new THREE.Color(),
  lastFramePerf: null,
  lastFrameRenderInfo: null,
  _renderInfoBefore: { calls: 0, triangles: 0, points: 0, lines: 0 },
  _renderInfoStart: { calls: 0, triangles: 0, points: 0, lines: 0 },
  _renderInfoFrame: -1,
  _renderInfoBucketNames: ['refraction', 'bg', 'planets', 'shafts', 'warp', 'ortho', 'fg', 'bloom', 'post', 'other'],
  // window.__rendererInfo — jeden obiekt na sesję (harness i PerfHUD go czytają).
  _rendererInfoOut: { calls: 0, triangles: 0, points: 0, lines: 0, passes: null },
  // Infrastruktura efektów GPU (zadanie 12-B, src/3d/fx/fxFrame.js, docs/webgpu/FX-INFRA.md): kroki
  // compute raz na klatkę przed passami (addFxStep), początek pul i zegar efektów (fx.origin, fx.time),
  // siatka świateł (fx.grid; renderer.lighting = GridLighting „optIn”), światła efektów (fx.lights),
  // źródła zniekształceń w „uber” (fxDistortion()) i warstwa DIST (FX_DISTORT_LAYER → distortionTarget),
  // warstwa NAKŁADKI (FX_OVERLAY_LAYER → overlayTarget; czujniki — po mgle wojny, bez bloomu).
  // fxStats — pomiar klatki (PerfHUD, harness). fxFrameKey — klucz klatki efektów z zewnątrz (worker: numer strony gry —
  // klatka efektów raz na stronę, nie raz na takt rAF workera; NaN — renderer.info.frame, tryb off / inline).
  fx: null, fxStats: null, fxNowMs: NaN, fxFrameKey: NaN, distortionTarget: null, overlayTarget: null, kilwaterBackdrop: null,

  _getBloomConfig() {
    const bloom = RenderWorld.devVFX?.bloom || null;
    const strength = Number.isFinite(Number(bloom?.strength)) ? Number(bloom.strength) : this.bloomBaseStrength;
    const radius = Number.isFinite(Number(bloom?.radius)) ? Number(bloom.radius) : BLOOM_DEFAULTS.radius;
    const threshold = Number.isFinite(Number(bloom?.threshold)) ? Number(bloom.threshold) : this.bloomBaseThreshold;
    // Skala strojenia (DevVFX.bloom z konsoli / bloomResolutionScale) × skala z opcji grafiki (bloomQualityScale:
    // „Połowa” = 0,5) — osobne pola, żeby opcja nie nadpisywała strojenia.
    const resolutionScale = (Number.isFinite(Number(bloom?.resolutionScale))
      ? Number(bloom.resolutionScale)
      : this.bloomResolutionScale) * (Number(this.bloomQualityScale) || 1);
    return {
      strength: Math.max(0, strength),
      radius: Math.max(0, radius),
      threshold: Math.max(0, threshold),
      resolutionScale: Math.max(0.1, Math.min(1, resolutionScale))
    };
  },

  _makeRenderInfoBucket() {
    // ms — bez czasu per pass nie da się odróżnić kosztu GPU (rysowanie) od
    // kosztu CPU (przejście po grafie sceny). Pass rysujący 2 obiekty i pass
    // rysujący 300 mają ten sam koszt trawersu, bo three chodzi po CAŁEJ scenie
    // w każdym passie i dopiero testuje warstwy.
    return { calls: 0, triangles: 0, points: 0, lines: 0, ms: 0 };
  },

  _ensureRenderInfoBuckets() {
    if (!this.lastFrameRenderInfo) {
      this.lastFrameRenderInfo = { total: this._makeRenderInfoBucket() };
      for (const name of this._renderInfoBucketNames) {
        this.lastFrameRenderInfo[name] = this._makeRenderInfoBucket();
      }
    }
    return this.lastFrameRenderInfo;
  },

  _zeroRenderInfoBucket(bucket) {
    if (!bucket) return;
    bucket.calls = 0;
    bucket.triangles = 0;
    bucket.points = 0;
    bucket.lines = 0;
    bucket.ms = 0;
  },

  // Na starcie render() / renderBackdrop(): kubełki na zero, stan liczników
  // renderera zapamiętany (suma = przyrost od tej chwili). Liczniki three zerujemy
  // RAZ na klatkę rAF (info.frame), nie na każdy render: podzielony ekran to dwa
  // renderSingle w klatce, a uid zapytań czasu GPU zawiera render.frameCalls —
  // reset w środku klatki dawał drugiej połówce te same uid (ms pierwszej ginęły).
  _beginRenderInfo() {
    const renderer = this.renderer;
    const frame = renderer.info.frame;
    if (frame !== this._renderInfoFrame) {
      renderer.info.reset();
      this._renderInfoFrame = frame;
    }
    this._resetRenderInfoBuckets();
    this._readRenderInfoInto(this._renderInfoStart);
  },

  _resetRenderInfoBuckets() {
    const info = this._ensureRenderInfoBuckets();
    this._zeroRenderInfoBucket(info.total);
    for (const name of this._renderInfoBucketNames) this._zeroRenderInfoBucket(info[name]);
  },

  // Liczniki renderera (info.autoReset = false, reset ręczny raz na klatkę —
  // _beginRenderInfo). WebGPU: draw calle = render.drawCalls — render.calls liczy
  // wywołania render() i reset() go nie zeruje (SPIKE 14). Pole `calls` kubełków
  // zostaje (harness i PerfHUD czytają window.__rendererInfo.calls).
  _readRenderInfoInto(target) {
    const src = this.renderer?.info?.render;
    target.calls = Number(src?.drawCalls) || 0;
    target.triangles = Number(src?.triangles) || 0;
    target.points = Number(src?.points) || 0;
    target.lines = Number(src?.lines) || 0;
    return target;
  },

  _addRenderInfoDelta(bucketName, elapsedMs = 0, before = this._renderInfoBefore) {
    const info = this._ensureRenderInfoBuckets();
    const safeBucketName = (bucketName === 'fg' || bucketName === 'bloom' || bucketName === 'refraction' || info[bucketName])
      ? bucketName
      : 'other';
    const bucket = info[safeBucketName] || info.other;
    const current = this.renderer?.info?.render;
    bucket.calls += Math.max(0, (Number(current?.drawCalls) || 0) - before.calls);
    bucket.triangles += Math.max(0, (Number(current?.triangles) || 0) - before.triangles);
    bucket.points += Math.max(0, (Number(current?.points) || 0) - before.points);
    bucket.lines += Math.max(0, (Number(current?.lines) || 0) - before.lines);
    bucket.ms += Math.max(0, Number(elapsedMs) || 0);
  },

  _finalizeRenderInfoBuckets() {
    const info = this._ensureRenderInfoBuckets();
    const total = this._readRenderInfoInto(info.total);
    const start = this._renderInfoStart;
    total.calls = Math.max(0, total.calls - start.calls);
    total.triangles = Math.max(0, total.triangles - start.triangles);
    total.points = Math.max(0, total.points - start.points);
    total.lines = Math.max(0, total.lines - start.lines);
    let knownCalls = 0;
    let knownTriangles = 0;
    let knownPoints = 0;
    let knownLines = 0;
    for (const name of this._renderInfoBucketNames) {
      if (name === 'other') continue;
      const bucket = info[name];
      knownCalls += bucket.calls;
      knownTriangles += bucket.triangles;
      knownPoints += bucket.points;
      knownLines += bucket.lines;
    }
    info.other.calls = Math.max(0, info.total.calls - knownCalls);
    info.other.triangles = Math.max(0, info.total.triangles - knownTriangles);
    info.other.points = Math.max(0, info.total.points - knownPoints);
    info.other.lines = Math.max(0, info.total.lines - knownLines);
  },

  // Strojenie bloomu na żywo: węzły strength / radius / threshold BloomNode to
  // uniformy (.value — bez przebudowy pipeline'u), skala rozdzielczości wchodzi przy
  // najbliższym renderze bloomu (BloomGryCompute._resize).
  _applyBloomPassConfig() {
    const bloom = this.bloomPass;
    if (!bloom) return;
    const cfg = this._getBloomConfig();
    // Podbicie bloomu od efektów tej klatki (błysk Supernowej — Core3D.fx.post, zadanie 19).
    bloom.strength.value = cfg.strength + (Number(this.fx?.post?.bloomBoost) || 0);
    bloom.radius.value = cfg.radius;
    bloom.threshold.value = cfg.threshold;
    bloom.resolutionScale = cfg.resolutionScale;
  },

  // Haki pomiaru bloomu (przypięte raz w init — bez domknięć per klatka).
  _bloomRenderBegin() {
    this._readRenderInfoInto(this._bloomInfoBefore);
    this._bloomT0 = performance.now();
  },

  _bloomRenderEnd() {
    this._addRenderInfoDelta('bloom', performance.now() - this._bloomT0, this._bloomInfoBefore);
  },

  // Część synchroniczna: scena, kamery, światła, cele renderu, passy — moduły
  // wołają Core3D.init() i od razu dokładają obiekty (hexShips3D, planety, ring),
  // więc isInitialized = true zaraz po niej. Urządzenie WebGPU powstaje w tle
  // (_initGpu): gpuReady / ready bramkują wszystko, co go potrzebuje — render,
  // renderBackdrop, kompilację (prewarmPass), wgrywanie tekstur.
  init(canvasElement) {
    if (this.isInitialized) return this;

    this.canvas = canvasElement || RenderWorld.layerCanvas;

    const dpr = Number(RenderWorld.devicePixelRatio ?? 1) || 1;
    this.pixelRatio = Math.min(1.0, Math.max(1, dpr));

    this.scene = new THREE.Scene();
    this.scene.background = null;
    // Jedna scena obsluguje 6 passow sceny + pre-pass halo + snapshot refrakcji,
    // czyli do 11 wywolan renderer.render(scene, ...) na klatke. Kazde z nich
    // robi scene.updateMatrixWorld(), a ten ZAWSZE schodzi do wszystkich dzieci
    // (takze niewidocznych) i dla kazdego wezla z matrixAutoUpdate=true robi
    // matrix.compose() + multiplyMatrices — nic sie nie cache'uje miedzy
    // przejsciami. Przy ~1000 wezlow (2 na cialo heksowe, pule asteroid, miasto
    // ringu) to byl caly rzad wielkosci pracy na darmo.
    // Aktualizujemy wiec macierze RECZNIE, raz na klatke, na gorze render().
    // Kto rusza transformem PO tym momencie (syncCamera -> shadowCatcher, pule
    // krokow efektow — np. rakiety, src/3d/rockets/), odswieza swoje wezly sam.
    this.scene.matrixWorldAutoUpdate = false;

    const sun = new THREE.DirectionalLight(0x8b79ff, 0.1);
    sun.position.set(30000, 20000, 45000);
    sun.layers.enableAll();
    this.scene.add(sun);
    const ambient = new THREE.AmbientLight(0x1b2c80, 0.5);
    ambient.layers.enableAll();
    this.scene.add(ambient);
    const coreLight = new THREE.PointLight(0x3366aa, 0.4, 120000);
    coreLight.position.set(0, 0, -2000);
    coreLight.layers.enableAll();
    this.scene.add(coreLight);
    this._swiatlaPomocnicze = [sun, ambient, coreLight];

    this.cameraOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, ORTHO_FAR);
    this.cameraPersp = new THREE.PerspectiveCamera(FLAT_PERSP_FOV, RenderWorld.viewWidth / RenderWorld.viewHeight, FLAT_PERSP_NEAR, FLAT_PERSP_FAR);

    const w0 = Math.max(1, RenderWorld.viewWidth | 0);
    const h0 = Math.max(1, RenderWorld.viewHeight | 0);

    const shadowGeo = new THREE.PlaneGeometry(500000, 500000);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.6, color: 0x000000, transparent: true, depthWrite: false, depthTest: false });
    this.shadowCatcher = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowCatcher.position.set(0, 0, -2);
    this.shadowCatcher.receiveShadow = true; this.shadowCatcher.renderOrder = 5; this.shadowCatcher.frustumCulled = false; this.shadowCatcher.layers.set(0);
    this.scene.add(this.shadowCatcher);

    const shadowMatFg = new THREE.ShadowMaterial({ opacity: 0.6, color: 0x000000, transparent: true, depthWrite: false, depthTest: false });
    this.shadowCatcherFg = new THREE.Mesh(shadowGeo, shadowMatFg);
    this.shadowCatcherFg.position.set(0, 0, -100);
    this.shadowCatcherFg.receiveShadow = true; this.shadowCatcherFg.renderOrder = 5; this.shadowCatcherFg.frustumCulled = false; this.shadowCatcherFg.layers.set(2);
    this.scene.add(this.shadowCatcherFg);

    // Bufor sceny: HalfFloat (HDR-first, próg bloomu ~0,9) + MSAA 4. Wszystkie
    // passy sceny piszą do niego; backend WebGPU trzyma MSAA między render()
    // (storeOp store), a rozwiązanie do .texture robi ostatni pass sceny renderu
    // (_skipIntermediateResolves).
    const rt = new THREE.RenderTarget(w0, h0, {
      format: THREE.RGBAFormat, type: THREE.HalfFloatType,
      depthBuffer: true, stencilBuffer: false, samples: this.msaaBoot > 0 ? 4 : 0
    });
    // Głębia celu sceny jako jawna tekstura (ten sam format co automat three — klucze pipeline'ów bez zmian): czyta ją
    // rozmycie ruchu (src/3d/rozmycie/) między passami. Rozmiar i próbki prowadzi three razem z celem.
    rt.depthTexture = new THREE.DepthTexture(w0, h0);
    rt.depthTexture.name = 'Core3D.composerTarget.glebia';
    this.composerTarget = rt;
    this.msaaSamples = Number(rt.samples) || 0;
    // Te same próbki co scena: przy samples=0 krawędź maski halo ząbkowała
    // inaczej niż wygładzona MSAA krawędź planety = przerywana obwódka na limbie.
    this.planetHaloTarget = new THREE.RenderTarget(w0, h0, {
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false,
      samples: rt.samples
    });
    // Fala uderzeniowa z refrakcją (shockwave3D.js, snapshot sceny w połowie rozdzielczości)
    // usunięta w zadaniu 19: fale, implozja i gorące powietrze idą przez zniekształcenia
    // efektów (src/3d/fx/distortion.js — sama refrakcja, bez świecącego obrysu).
    // Maska widoczności słońca (sunShadowMask.js): rozmiar bufora sceny, żeby
    // piksel materiału trafiał w teksel 1:1 — w połowie rozdzielczości brzeg
    // kadłuba po stronie cienia łapał ciemną obwódkę z sąsiedniego teksela.
    this.sunShadowTarget = new THREE.RenderTarget(w0, h0, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: false,
      stencilBuffer: false,
      samples: 0
    });
    // Materiały wiążą cel maski dopiero po pierwszym jej narysowaniu (_renderSunShadowMask) —
    // do tego czasu maska zastępcza i uSunShadowOn = 0.
    sunShadowUniforms.uSunShadowMap.value = SUN_SHADOW_MAP_PLACEHOLDER;
    sunShadowUniforms.uSunShadowOn.value = 0;
    // Efekty GPU (fxFrame.js): klatka efektów przeżywa ponowny init (kroki i pule zostają).
    // Warstwa DIST: przesunięcie w px (osie sceny) w RG HalfFloat, rozmiar bufora sceny; B / A — maska ekranu
    // i śnieg heksów-ekranów maskowania (src/3d/cloak/cloakTSL.js → cloakView.js; pule broni piszą zera).
    this.fx = this.fx || new FxFrame();
    this.fxStats = this.fx.stats;
    this.distortionTarget = new THREE.RenderTarget(w0, h0, {
      format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: false, depthBuffer: false, stencilBuffer: false, samples: 0
    });
    // Warstwa NAKŁADKI (czujniki: kontakty, czujka, granice wykrycia): premultiplied rgb + alfa pokrycia, rozmiar bufora
    // sceny; „uber” kładzie ją po mgle wojny (obraz czujników pokazuje to, czego mgła nie odsłania).
    this.overlayTarget = new THREE.RenderTarget(w0, h0, {
      format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: false, depthBuffer: false, stencilBuffer: false, samples: 0
    });
    // Tło pod taflą kilwatera (pass `kilwater` — _runKilwaterPass): kopia rozwiązanego celu sceny przed passem gry; format
    // celu sceny (copyTextureToTexture wymaga tego samego), rozmiar bufora sceny, bez MSAA i głębi.
    this.kilwaterBackdrop = new THREE.RenderTarget(w0, h0, {
      format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: false, depthBuffer: false, stencilBuffer: false, samples: 0
    });
    this.kilwaterBackdrop.texture.name = 'Core3D.kilwaterBackdrop';
    // Pre-pass halo: głębia planet bez koloru (overrideMaterial, SPIKE 12).
    this.haloDepthMaskMaterial = new THREE.MeshBasicNodeMaterial({ color: 0x000000 });
    this.haloDepthMaskMaterial.name = 'Core3D.haloDepthMask';
    this.haloDepthMaskMaterial.colorWrite = false;
    this.haloDepthMaskMaterial.depthWrite = true;
    this.haloDepthMaskMaterial.depthTest = true;

    // Passy sceny — wszystkie do JEDNEGO composerTarget (MSAA), w tej kolejności.
    //
    // Earth and Mars use an orthographic planet pass so their projected centre
    // and radius stay locked to the gameplay ring at every zoom level. The pass
    // still renders the real sphere/cloud/atmosphere meshes; only parallax is
    // removed. Later world/foreground passes clear depth and draw over the globe.
    //
    // Halo planet to quad blendowany addytywnie (nie pass czytający bufor
    // sceny) — patrz makeFullscreenBlendPass.
    //
    // Cieni słońca NIE MA w tym łańcuchu: pass maski liczy ją przed nim, a
    // materiały czytają ją same (sunShadowMask.js) — kadłub gasi tylko człon
    // słońca, tło dostaje smugę, emitery i ring nic. Dawniej był tu quad mnożący
    // gotowy obraz po warstwie 0: broń i dysze, które na niej siedzą, spadały
    // w umbrze pod próg bloomu, a ring dostawał drugi cień.
    //
    // Tarcze: własny pass zamiast warstwy FG, bo tarcza musi zostać w projekcji
    // ortho (kopuła/sfera w perspektywie rozjeżdżałaby się z kadłubem); bez
    // czyszczenia głębi — tarcza testuje głębię względem kadłubów zamiast kłaść
    // się na wszystkim.
    //
    // Warp „Nurt” (zadanie 22, src/3d/warp/): ośrodek (miliony drobin, compute) to pass
    // PERSPEKTYWICZNY warstwy 8 po planetach, przed ortho — pod płaszczyzną gry, addytywnie
    // (głębia = paralaksa), tylko gdy sterownik warpa zgłosi aktywność (setWarpLayerActive).
    // Zgięcie tła (bańka, szczeliny) liczy materiał mgławicy (skyBend.js) — zgina się tylko ona,
    // jak w demie; osobnego passa zgięcia i celu pośredniego nie ma. Fale warpa = źródła
    // zniekształceń „uber” (fxDistortion, zadanie 12). Szczeliny, błyski, smugi sylwetki —
    // warstwa 0 (ortho); odsłanianie, szew i żar — materiał kadłuba (hexShips3D.tsl.js).
    // Pochylona kamera (`?izo=`): planety i FG kamerą gry (TILT_ORTHO_EXTRA_LAYERS).
    this.tiltPasses = tiltPassesFromSearch(RenderWorld.pageSearch);
    // głębia passów gry: near przy płaszczyźnie gry i głębia modeli wprost (ORTHO_GAME_NEAR wyżej)
    { const gd = gameDepthFromSearch(RenderWorld.pageSearch); this.gameDepthNear = gd.near; this.slabDepthExact = gd.exact; }
    this.renderPassBg = makeScenePass('bg', 'bg', 1, false, true);
    this.renderPassPlanets = makeScenePass('planets', 'planets', PLANET_RENDER_LAYER, this.tiltPasses, false);
    this.planetHaloPass = makeFullscreenBlendPass('Core3D.planetHaloBlend', 'planets', this.planetHaloTarget.texture, BLEND_ADD_ONE_ONE);
    this.renderPassRingPlanets = makeScenePass('ringPlanets', 'planets', RING_PLANET_RENDER_LAYER, true, false);
    // Ring przy pochylonej kamerze: ortho (jedna kamera świata), bez czyszczenia koloru, z czyszczeniem głębi — nad kulą planety.
    this.renderPassRingTilt = makeScenePass('ringTilt', 'planets', RING_TILT_RENDER_LAYER, true, false);
    // Bez czyszczenia głębi: ośrodek jej nie testuje ani nie pisze (ortho i tak ją czyści).
    this.renderPassWarp = makeScenePass('warp', 'warp', WARP_MEDIUM_RENDER_LAYER, false, false, false);
    // Kilwater skoku gracza (KILWATER_*_LAYER): bez czyszczenia (głębię czyści pass gry), własny przebieg (_runKilwaterPass).
    this.renderPassKilwater = makeScenePass('kilwater', 'ortho', KILWATER_PLANE_LAYER, true, false, false);
    this.renderPassKilwater.kilwater = true;
    this.renderPassOrtho = makeScenePass('ortho', 'ortho', 0, true, false);
    this.renderPassShields = makeScenePass('shields', 'ortho', SHIELD_RENDER_LAYER, true, false, false);
    this.renderPassFg = makeScenePass('fg', 'fg', 2, this.tiltPasses, false);
    this._scenePasses = [
      this.renderPassBg,
      this.renderPassPlanets,
      this.planetHaloPass,
      this.renderPassRingPlanets,
      this.renderPassRingTilt,
      this.renderPassWarp,
      this.renderPassKilwater,
      this.renderPassOrtho,
      this.renderPassShields,
      this.renderPassFg
    ];

    this.heatHazeSources = new Float32Array(this.heatHazeMaxSources * 4);
    this.heatHazeDirs = new Float32Array(this.heatHazeMaxSources * 2);

    // Maska słońca: pass TSL do sunShadowTarget (graf budowany raz; urządzenia nie
    // potrzebuje — pipeline powstaje przy pierwszym renderze).
    this.shadowShaftsPass = createShadowShaftsPass();

    const bloomCfg = this._getBloomConfig();
    // Skala strojenia bez mnożnika z opcji grafiki (bloomQualityScale zostaje osobno).
    this.bloomResolutionScale = bloomCfg.resolutionScale / (Number(this.bloomQualityScale) || 1);

    // Handlery zegara GPU i pomiaru bloomu przypięte raz (bez domknięć per klatka).
    this._onGpuRenderTimestamp = (ms) => this._handleGpuTimestamp('render', ms);
    this._onGpuComputeTimestamp = (ms) => this._handleGpuTimestamp('compute', ms);
    this._onGpuRenderTimestampError = () => this._handleGpuTimestamp('render', NaN);
    this._onGpuComputeTimestampError = () => this._handleGpuTimestamp('compute', NaN);
    this._onBloomRenderBegin = () => this._bloomRenderBegin();
    this._onBloomRenderEnd = () => this._bloomRenderEnd();

    this._applyPassToggles();
    this.isInitialized = true;
    this.resize(RenderWorld.viewWidth, RenderWorld.viewHeight);

    if (this.renderer) {
      // Ponowny init po _disposeComposerChain: urządzenie zostaje, nowy post.
      this._post = this._createPost(this.renderer);
      return this;
    }
    // Strona w trybie renderu w workerze (RW-41c): scena bez urządzenia — GPU ma tylko worker (jedno urządzenie na
    // kartę). `ready` zostaje w toku (nic na stronie nie czeka na GPU), gotowość podaje worker (RET GPU_READY).
    if (this.noDevice) return this;
    this._initGpu().then(
      (ok) => resolveGpuReady?.(ok),
      (err) => { this._failGpu(err); resolveGpuReady?.(false); }
    );
    return this;
  },

  // Tylko WebGPU (decyzja użytkownika, PLAN §2 / §12 p. 2): przed utworzeniem
  // renderera adapter; bez niego renderer nie powstaje i gra pokazuje komunikat
  // „Gra wymaga przeglądarki z WebGPU” (index.html, Core3D.ready → false).
  // Zapasowego backendu WebGL2 three nie dopuszczamy (_getFallback = null,
  // po init() warunek backend.isWebGPUBackend).
  async _initGpu() {
    const gpu = (typeof navigator !== 'undefined') ? navigator.gpu : null;
    if (!gpu || typeof gpu.requestAdapter !== 'function') return this._failGpu('brak navigator.gpu');
    let adapter = null;
    try {
      // Te same opcje co WebGPUBackend.init — limity z tego adaptera są ważne dla jego urządzenia.
      adapter = await gpu.requestAdapter({ featureLevel: 'compatibility' });
    } catch (err) {
      adapter = null;
    }
    if (!adapter) return this._failGpu('brak adaptera');
    // Hak gry (pierwszy moduł index.html): dobór presetu grafiki przy pierwszym uruchomieniu z adaptera
    // (src/game/graphicsAutoPreset.js). Woła się PRZED utworzeniem urządzenia — MSAA presetu (configureQuality)
    // trafia jeszcze do celów sceny; po haku próbek już się nie zmienia.
    try { this.onAdapter?.(adapter); } catch (err) { console.warn('[Core3D] onAdapter:', err); }
    this._msaaLocked = true;
    const requiredLimits = {};
    for (const key of GPU_REQUIRED_LIMITS) {
      const value = adapter.limits?.[key];
      if (Number.isFinite(value)) requiredLimits[key] = value;
    }
    // Pamięć przeglądarki (pamiecKarty.js): pasy obrazów przed zbieraczem zgłoszeń, moduły shaderów zaraz po init(). `?pamiecKarty=0` — narzędzia A/B.
    const lekkaKarta = !/[?&]pamiecKarty=0(?:&|$)/.test(String(RenderWorld.pageSearch || ''));
    if (lekkaKarta) obrazyPasami();
    // Zbieranie zgłoszeń kolejki (zbieraczZgloszen.js) PRZED urządzeniem: każdy enkoder, grupa wiązań i widok tekstury
    // three ma numer śledzenia — obiekt sprzed instalacji liczyłby się zachowawczo jako konflikt z każdym zapisem.
    if (this._submitBatchingWanted !== false && !/[?&]gpuSubmit=0(?:&|$)/.test(String(RenderWorld.pageSearch || ''))) {
      zainstalujZbieranieZgloszen();
    }
    const renderer = new THREE.WebGPURenderer({
      canvas: this.canvas, alpha: true, antialias: false, trackTimestamp: true, requiredLimits,
      depth: this.jedenSwiat !== true      // na kanwę idzie sam quad obrazu końcowego, więc nowa gra nie zakłada jej głębi
    });
    // Bez zapasowego backendu: nieudane urządzenie = odrzucone init(), nie WebGL2.
    renderer._getFallback = null;
    // Siatka świateł jako system oświetlenia (tryb „optIn” — fxFrame.js) PRZED init():
    // three r183 łapie renderer.lighting w init() (RenderLists) — podmiana później nic nie zmienia.
    this.fx?.attach(renderer, this);
    // Liczniki per klatka zeruje render() — przy autoReset = true wewnętrzna pętla
    // renderera zerowałaby je co rAF (SPIKE 14).
    renderer.info.autoReset = false;
    try {
      await renderer.init();
    } catch (err) {
      return this._failGpu(`init urządzenia: ${err?.message || err}`);
    }
    if (renderer.backend?.isWebGPUBackend !== true) return this._failGpu('backend nie jest WebGPU');
    if (lekkaKarta) lekkieModulyShaderow(renderer.backend);
    this._configureRenderer(renderer);
    this.renderer = renderer;
    this._post = this._createPost(renderer);
    // Pieczenia SDF kadłubów wgrywają pojedyncze warstwy (uploadTextureLayer) zamiast całej tablicy.
    HullShadowSdf.layerUploader = (tex, layer) => this.uploadTextureLayer(tex, layer);
    this.gpuReady = true;
    this._passTogglesDirty = true;
    this._applyPassToggles();
    this._scheduleTextureUpload();
    // Rozgrzewka kroków efektów zarejestrowanych przed urządzeniem (puste dispatche, prewarmPass).
    this.fx?.warmAll();
    // Rejestr rozgrzewki pipeline'ów (src/3d/rozgrzewka.js, zadanie 11): wpisy modułów i passy Core3D w tle.
    this._registerPassWarmups();
    this.warmup.start();
    return true;
  },

  // Kamera i cel rozgrzewki dla warstwy passa (Core3D.warmup — src/3d/rozgrzewka.js), jak w prewarmPass:
  // typ kamery passa warstwy ('all' = perspektywa), cel composerTarget (warstwa DIST — distortionTarget, NAKŁADKA —
  // overlayTarget).
  warmupCamera(layer, ortho) {
    const isOrtho = typeof ortho === 'boolean' ? ortho : (layer !== 'all' && this.isOrthoLayer(layer));
    return this.getPassCamera(isOrtho);
  },
  // Czy warstwa passa rysuje się kamerą ortho (ORTHO_PASS_LAYERS; przy pochylonej kamerze `?izo=` także FG i planety).
  isOrthoLayer(layer) {
    return ORTHO_PASS_LAYERS.has(layer) || (this.tiltPasses === true && TILT_ORTHO_EXTRA_LAYERS.has(layer));
  },
  warmupTarget(layer) {
    if (layer === FX_DISTORT_LAYER && this.distortionTarget) return this.distortionTarget;
    if (layer === FX_OVERLAY_LAYER && this.overlayTarget) return this.overlayTarget;
    return this.composerTarget;
  },

  // Passy Core3D w rejestrze rozgrzewki (zadanie 11). W tle menu: to, co już widać w passach tła i planet (mgławica,
  // gwiazdy, planety, słońce, poświaty, ring-planety — przed pierwszą klatką gry culling niczego nie chowa), pre-pass
  // głębi halo (materiał zastępczy) i pełnoekranowe quady halo i maski słońca. Na ekranie ładowania (flush) — wszystkie
  // passy jeszcze raz (świat ortho, tarcze, FG). Tylko obiekty widoczne; rozgrzane wcześniej się nie powtarzają.
  _registerPassWarmups() {
    const w = this.warmup;
    if (!w || w._passWarmups) return;
    w._passWarmups = true;
    this._registerPostWarmups();
    const scene = () => this.scene;
    for (const layer of [1, PLANET_RENDER_LAYER, PLANET_HALO_RENDER_LAYER, RING_PLANET_RENDER_LAYER]) {
      w.add({ name: `Core3D: warstwa ${layer}`, objects: scene, layer, visible: false });
    }
    w.add({ name: 'Core3D: pre-pass głębi halo', objects: scene, layer: PLANET_RENDER_LAYER, visible: false, split: false, override: this.haloDepthMaskMaterial });
    w.add({ name: 'Core3D: quad halo planet', objects: () => this.planetHaloPass?.quad });
    w.add({ name: 'Core3D: quad maski słońca', objects: () => this.shadowShaftsPass?.quad, target: () => this.sunShadowTarget });
    for (const layer of GAME_PASS_LAYERS) {
      w.add({ name: `Core3D: warstwa ${layer} (start gry)`, objects: scene, layer, visible: false, phase: 'loading' });
    }
    // Gra 3D (free3d): wszystkie passy rysuje kamera perspektywy — typ kamery wchodzi do klucza pipeline'u, więc
    // warstwy passów ortho (świat, tarcze, FG) jeszcze raz w perspektywie.
    for (const layer of [0, SHIELD_RENDER_LAYER, 2]) {
      w.add({ name: `Core3D: warstwa ${layer} (gra 3D)`, objects: scene, layer, visible: false, ortho: false, phase: 'loading' });
    }
  },

  // Post (uber, bloom) przed pierwszą klatką — pilnie, zaraz przy urządzeniu, pod kurtyną menu (zadanie 11): quad
  // RenderPipeline z bloomem i bez, na kanwie. three r183 woła w compileAsync `updateBefore` węzłów materiału, więc
  // kompilacja „uber” RYSUJE też passy BloomNode (zagnieżdżony render — ich 7 pipeline'ów powstaje wtedy, synchronicznie,
  // ale jeszcze przed tłem menu). Nie wyłączać `updateBeforeType` bloomu na czas kompilacji: stan budowy zapamiętałby
  // graf bez bloomu. Bez tego post kompilował się w pierwszej klatce tła menu, a przy starcie gry przed nią —
  // w pierwszej klatce gry (8 pipeline'ów, ~0,2 s).
  _registerPostWarmups() {
    const w = this.warmup;
    const canvas = () => null;
    const postQuad = (key) => () => {
      const post = this[key];
      if (!post?._quadMesh) return null;
      if (typeof post._update === 'function') post._update();
      return post._quadMesh;
    };
    w.now(postQuad('_post'), { name: 'Core3D: post (uber, bloom)', target: canvas });
    w.now(postQuad('_postBezBloomu'), { name: 'Core3D: post bez bloomu', target: canvas });
    // Kernel, którym przeglądarka sprawdza rekordy rysunków pośrednich, powstaje przy pierwszym z nich (31 ms): tu, pod kurtyną.
    if (this.renderer) w.run('Core3D: pierwszy rysunek pośredni', () => rozgrzejRysunekPosredni(this.renderer));
    // Kernel pamięci szumu mgły wojny: pipeline compute powstaje synchronicznie przy pierwszym dispatchu — tu, pod
    // kurtyną menu (kratka 1 × 1 teksel; rozmiar do bufora przy pierwszym renderze z mgłą).
    const cache = this._fogCache;
    if (cache && this.renderer) w.run('Core3D: mgła wojny — pamięć szumu (compute)', () => cache.update(this.renderer, 1, 1));
    // Sonda zasłonięcia Słońca (compute): pusty dispatch (uSondaOn = 0 — przepisuje wartość) pod kurtyną.
    const sonda = this._blask?.kernel;
    if (sonda && this.renderer) w.run('Core3D: sonda Słońca (compute)', () => this.renderer.compute(sonda));
    // Smugi Słońca (3 kernele compute, maska biegunowa stałego rozmiaru): pusty przebieg (uSila.z = 0 — „uber” ich nie czyta).
    const smugi = this._blask?.smugi;
    if (smugi && this.renderer) w.run('Core3D: smugi Słońca (compute)', () => this.renderer.compute(smugi.przygotuj(1, 1)));
    // Promienie wybuchu reaktora (2 kernele, maska stałego rozmiaru): pusty przebieg — „uber” czyta je tylko w trakcie wybuchu.
    const promienie = this._blask?.promienie;
    if (promienie && this.renderer) w.run('Core3D: promienie wybuchu (compute)', () => this.renderer.compute(promienie.kernele));
    // Rozmycie ruchu: sześć kerneli (przebieg 1 × 1 px na prawdziwym celu sceny) i nakładka w celu sceny (MSAA, głębia).
    const rozmycie = this.rozmycie;
    if (rozmycie && this.renderer) {
      w.run('Core3D: rozmycie ruchu (compute)', () => { this.renderer.initRenderTarget(this.composerTarget); rozmycie.rozgrzej(this.renderer, this.cameraPersp); });
      w.add({ name: 'Core3D: rozmycie ruchu (nakładka)', objects: () => rozmycie.k.quad });
    }
  },

  _failGpu(reason) {
    this.gpuUnsupported = true;
    this.gpuReady = false;
    this.gpuError = String(reason?.message || reason || 'nieznany powód');
    if (typeof console !== 'undefined') console.warn(`[Core3D] Gra wymaga przeglądarki z WebGPU — ${this.gpuError}`);
    return false;
  },

  _configureRenderer(renderer) {
    // Precyzja (PLAN §4): modelViewMatrix składana na CPU w double — świat przy
    // 5–10 mln j. nie drga względem kadłubów. Wchodzi w program przy budowie
    // materiału, więc przed pierwszym renderem.
    renderer.highPrecision = true;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x000000, 0);
    renderer.info.autoReset = false;
    // Cecha timestamp-query (backend po init: trackTimestamp && hasFeature) — zapamiętana,
    // bo brama znaczników (_gpuTimerGate) przełącza flagę backendu na pojedyncze klatki.
    this._gpuTimestampFeature = renderer.backend?.trackTimestamp === true;
    installPlaceholders(renderer);
    this._guardPendingPipelines(renderer);
    this._fixVector4Uniforms(renderer);
    // Klucz węzła świateł pamiętany z podpisem świateł (zadanie 23): three liczył go od nowa przy każdym
    // render() (~10–15 µs; 12 passów bloomu, post, maska, passy sceny) — ten sam klucz, bez przeliczania.
    zainstalujKluczSwiatel();
    this._coalesceUniformUploads(renderer);
    this._dedupeInterleavedUploads(renderer);
    this._lekkieWiazaniaStorage(renderer);
    this._uniqueComputeListTimestamps(renderer);
    this._skipIntermediateResolves(renderer);
    this._installGpuFrameClock(renderer);
    renderer.setPixelRatio(this.pixelRatio);
    renderer.setSize(Math.max(1, this.width | 0), Math.max(1, this.height | 0), false);
  },

  // three r183 (WebGPUBindingUtils.updateBinding) wysyła KAŻDY zmieniony uniform bufora osobnym
  // queue.writeBuffer — zakres na uniform, bez scalania. Grupa „object” materiału węzłowego to kilka
  // zapisów na rysunek (macierze, czas, stan tarczy…): duża bitwa ~300 wywołań writeBuffer na klatkę,
  // ~2,5 µs każde (zadanie 23). Tu zakresy bufora scalone w JEDEN [najniższy, najwyższy) — bajty pomiędzy
  // są na GPU takie same jak w kopii CPU bufora (UniformsGroup pisze wartość do kopii CPU i dopisuje jej
  // zakres; bufor GPU powstaje wyzerowany jak kopia), więc stan GPU po zapisie jest bit w bit ten sam.
  // Bez zakresów (bufor tablicy uniformów — pełna wysyłka) i jeden zakres — ścieżka three.
  _coalesceUniformUploads(renderer) {
    const utils = renderer?.backend?.bindingUtils;
    if (!utils || typeof utils.updateBinding !== 'function' || utils.__core3dUniformCoalesce) return;
    const orig = utils.updateBinding;
    const stats = this.uniformUploadStats;
    utils.__core3dUniformCoalesce = true;
    utils.updateBinding = function (binding) {
      const ranges = binding.updateRanges;
      const n = ranges ? ranges.length : 0;
      // Tablica uniformów (uniformArray): pełna wysyłka tej samej treści — bez zapisu (uploadFullUnlessSame);
      // wysyłka zakresami (rzadka) unieważnia kopię porównawczą.
      if (binding.isNodeUniformBuffer === true) {
        if (n === 0) return uploadFullUnlessSame(this, binding, orig, stats);
        const d = this.backend.get(binding);
        if (d.__core3dShadow !== undefined) d.__core3dShadow = undefined;
      }
      const array = n > 1 ? binding.buffer : null;
      if (n < 2 || !ArrayBuffer.isView(array)) return orig.call(this, binding);
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < n; i++) {
        const r = ranges[i];
        if (r.start < lo) lo = r.start;
        const end = r.start + r.count;
        if (end > hi) hi = end;
      }
      const buffer = this.backend.get(binding).buffer;
      this.backend.device.queue.writeBuffer(buffer, lo * array.BYTES_PER_ELEMENT, array, lo, hi - lo);
      stats.merged++;
      stats.savedWrites += n - 1;
    };
  },

  // three r183 (Attributes.update) pilnuje wersji osobno dla KAŻDEGO atrybutu, a bufor z przeplotem
  // (InterleavedBuffer) ma jedną wersję i jeden bufor GPU: zmiana bufora = wysyłka tego samego zakresu raz NA
  // ATRYBUT (partia wież: 4 atrybuty → 4 × rekordy wszystkich wież co klatkę; bufor bez listy zakresów — 4 × cały
  // bufor). Tu druga i kolejna wysyłka tej samej wersji bufora pominięta — dane GPU już są (2026-10-17, klatka
  // workera pod 240 Hz). DynamicDrawUsage bez zmian (three wysyła go przy każdym renderze bez wersji).
  // A/B: Core3D.interleavedDedupe = false.
  _dedupeInterleavedUploads(renderer) {
    const backend = renderer?.backend;
    if (!backend || typeof backend.updateAttribute !== 'function' || backend.__core3dInterleavedDedupe) return;
    const orig = backend.updateAttribute;
    const stats = this.attributeUploadStats;
    const core = this;
    backend.__core3dInterleavedDedupe = true;
    backend.updateAttribute = function (attribute) {
      if (attribute && attribute.isInterleavedBufferAttribute === true && core.interleavedDedupe !== false) {
        const ib = attribute.data;
        if (ib && ib.usage !== THREE.DynamicDrawUsage) {
          const d = this.get(ib);
          if (d.__core3dSentVersion === ib.version) { stats.skipped++; return; }
          d.__core3dSentVersion = ib.version;
        }
      }
      return orig.call(this, attribute);
    };
  },

  // three r183: wiązanie bufora storage pamięta w `_buffer` tablicę, z jaką powstało, choć czyta zawsze `attribute.array`. Kopie
  // oddane przez `oddajKopieCpu` (dym rakiet, ośrodek warpa, pule broni) zostawały więc na stronie: ok. 100 MB. Pole staje się widokiem
  // na bieżącą tablicę. Klasa nie jest eksportowana: prototyp poprawia pierwsze wiązanie storage, które trafi na kartę.
  _lekkieWiazaniaStorage(renderer) {
    const utils = renderer?.backend?.bindingUtils;
    if (!utils || typeof utils.createBindGroup !== 'function' || utils.__core3dLekkieStorage) return;
    const orig = utils.createBindGroup;
    let jest = false;
    utils.__core3dLekkieStorage = true;
    utils.createBindGroup = function (group, layout) {
      for (const b of group.bindings) {
        if (b.isStorageBuffer !== true) continue;
        if (!jest) { jest = true; Object.defineProperty(prototypPola(b), '_buffer', { configurable: true, get() { return this.attribute?.array ?? null; }, set() {} }); }
        if (Object.hasOwn(b, '_buffer')) b._buffer = null;      // powstało przed łatą; `delete` zmieniłby kształt obiektu z gorącej pętli
      }
      return orig.call(this, group, layout);
    };
  },

  // ROZWIĄZANIE MSAA RAZ NA RENDER (2026-10-29, pole asteroid przy 5120 × 1440): three r183 kończy KAŻDY pass do celu
  // MSAA (render() i clear()) rozwiązaniem do .texture (resolveTarget w deskryptorze passa — _getRenderPassDescriptor),
  // a composerTarget.texture czyta dopiero post. Przy 5120 × 1440 RGBA16F × 4 próbki to do ~236 MB odczytu i 59 MB zapisu
  // na pass, bez znaczników czasu. Gdy render() ustawi `_resolveSkipTarget` (passy sceny przed ostatnim), deskryptor
  // passa do tego celu idzie bez resolveTarget: próbki zostają w celu MSAA (storeOp store), następny pass ładuje je
  // (loadOp load), rozwiązuje ostatni pass — obraz bit w bit ten sam. Inne cele i tryby (tło menu, pre-pass halo,
  // DIST, maska) bez zmian. Deskryptor three składa co pass na nowo (pamięć ma tylko widoki), więc zmiana nie zostaje
  // w pamięci three. A/B: Core3D.msaaResolveOnce = false. Liczniki: Core3D.resolveStats.skipped.
  _skipIntermediateResolves(renderer) {
    const backend = renderer?.backend;
    if (!backend || typeof backend._getRenderPassDescriptor !== 'function' || backend.__core3dResolveSkip) return;
    const orig = backend._getRenderPassDescriptor;
    const core = this;
    const stats = this.resolveStats;
    backend.__core3dResolveSkip = true;
    backend._getRenderPassDescriptor = function (renderContext, colorAttachmentsConfig) {
      const descriptor = orig.call(this, renderContext, colorAttachmentsConfig);
      const skip = core._resolveSkipTarget;
      if (skip !== null && renderContext && renderContext.renderTarget === skip && descriptor && descriptor.colorAttachments) {
        const list = descriptor.colorAttachments;
        for (let i = 0; i < list.length; i++) {
          if (list[i] && list[i].resolveTarget !== undefined) {
            list[i].resolveTarget = undefined;
            stats.skipped++;
          }
        }
      }
      return descriptor;
    };
  },

  // three r183 (Backend.updateTimeStampUID): uid znacznika czasu LISTY compute (renderer.compute([…]) — tablica)
  // dostaje prefiks renderu i id `undefined` („r:<nr renderu w klatce>:undefined:f<klatka>”: tablica nie ma
  // isComputeNode ani id), więc wszystkie listy między dwoma renderami mają TEN SAM uid, a pula znaczników trzyma
  // przesunięcia w mapie po uid — zostawał pomiar ostatniej listy, wcześniejsze znikały z gpuComputeMs (2026-10-18:
  // symulacja gazu wybuchów, żar i światło gazu — nigdy nie zmierzone; etykiety list w narzędziach mieszały się).
  // Tu lista dostaje własny uid: „c:<nr compute w klatce>:L<id listy>:f<klatka>” (format puli bez zmian).
  _uniqueComputeListTimestamps(renderer) {
    const backend = renderer?.backend;
    if (!backend || typeof backend.updateTimeStampUID !== 'function' || backend.__core3dComputeListUid) return;
    const orig = backend.updateTimeStampUID;
    const ids = new WeakMap();
    let next = 1;
    backend.__core3dComputeListUid = true;
    backend.updateTimeStampUID = function (ctx) {
      if (!Array.isArray(ctx)) return orig.call(this, ctx);
      let id = ids.get(ctx);
      if (id === undefined) { id = next++; ids.set(ctx, id); }
      const info = this.renderer.info;
      this.get(ctx).timestampUID = 'c:' + info.compute.frameCalls + ':L' + id + ':f' + info.frame;
    };
  },

  // Zegar GPU na klatkę Core3D (src/3d/zegarGpuKlatki.js): każdy przydział pary zapytań czasu (pass renderu,
  // wywołanie compute) dostaje numer bieżącej klatki Core3D — three r183 wiąże znaczniki z renderer.info.frame
  // (takt rAF pętli three), który w workerze renderu nie ma związku z renderami.
  // three r183: `UniformsGroup.updateVector4` porównuje czwartą składową z sąsiednim polem bufora (`offset + 4` zamiast `+ 3`),
  // więc zmiana samego `w` bywa pomijana i shader czyta starą wartość. To, czy się trafi, zależy od układu bufora materiału.
  // Klasa nie jest eksportowana: prototyp poprawia pierwsza grupa uniformów, którą zobaczą wiązania renderera.
  _fixVector4Uniforms(renderer) {
    const bindings = renderer?._bindings;
    if (!bindings || typeof bindings._update !== 'function') return;
    bindings._update = function (group, all) {
      for (const b of group.bindings) {
        if (typeof b.updateVector4 !== 'function') continue;
        delete this._update;
        fixUpdateVector4(b);
        break;
      }
      return Object.getPrototypeOf(this)._update.call(this, group, all);
    };
  },

  _installGpuFrameClock(renderer) {
    const backend = renderer?.backend;
    if (!this._gpuClock) this._gpuClock = createZegarGpuKlatki();
    if (!backend || typeof backend.initTimestampQuery !== 'function' || backend.__core3dGpuFrameClock) return;
    const clock = this._gpuClock;
    const orig = backend.initTimestampQuery;
    backend.__core3dGpuFrameClock = true;
    backend.initTimestampQuery = function (type, uid, descriptor) {
      orig.call(this, type, uid, descriptor);
      if (!this.trackTimestamp) return; // three nic nie przydzieliło (brama: klatka bez znaczników)
      const w = descriptor && descriptor.timestampWrites;
      clock.noteQuery(type, w ? w.beginningOfPassWriteIndex : null);
    };
  },

  // three r183: compileAsync wkłada do cache pipeline, którego obiekt GPU dopiero
  // powstaje (createRenderPipelineAsync). Zwykły render obiektu o tym samym kluczu
  // pipeline'u — a zamienniki i materiały wbudowane dzielą programy — woła wtedy
  // setPipeline(undefined) → TypeError i klatka pada (dym gry: rozgrzewka na ekranie
  // ładowania + render tła menu). Taki rysunek pomijamy, aż pipeline będzie gotowy
  // (klatka, dwie) — jak asynchroniczna kompilacja programu na WebGL. Bez alokacji:
  // backend.draw i tak pobiera te same dane pipeline'u.
  _guardPendingPipelines(renderer) {
    const backend = renderer?.backend;
    if (!backend || typeof backend.draw !== 'function' || backend.__core3dPendingPipelineGuard) return;
    const draw = backend.draw;
    backend.draw = function drawWhenPipelineReady(renderObject, info) {
      const pipelineData = this.get(renderObject.pipeline);
      if (pipelineData.pipeline === undefined && pipelineData.error !== true) return undefined;
      return draw.call(this, renderObject, info);
    };
    backend.__core3dPendingPipelineGuard = true;
    // three r183 połyka odrzucenie createRenderPipelineAsync (GPUPipelineError, np.
    // „Vertex buffer count (9) exceeds the maximum number of vertex buffers (8)”):
    // pusty catch, a błąd nie trafia do zakresu błędów walidacji — pipeline zostaje
    // „w budowie” na zawsze i osłona wyżej po cichu pomija rysunek (zadanie 04:
    // odłamki kadłubów znikały bez śladu). Błąd do konsoli (harness liczy go w
    // `bledy`), raz na etykietę pipeline'u; rysunek dalej pominięty.
    const device = backend.device;
    if (device && typeof device.createRenderPipelineAsync === 'function' && !device.__core3dPipelineErrorLog) {
      const createAsync = device.createRenderPipelineAsync.bind(device);
      const reported = new Set();
      device.createRenderPipelineAsync = (descriptor) => createAsync(descriptor).catch((err) => {
        const label = descriptor?.label || '?';
        if (!reported.has(label)) {
          reported.add(label);
          console.error(`[Core3D] pipeline „${label}” nie powstał: ${err?.message || err}`);
        }
        throw err;
      });
      device.__core3dPipelineErrorLog = true;
    }
  },

  // Post (tsl/postGry.js), kolejność jak dawny łańcuch WebGL resolve → bloom → uber:
  // bufor sceny (MSAA rozwiązane do .texture) → bloom (BloomGryCompute z bloomConfig.js) →
  // „uber”: gorące powietrze przesuwa odczyt sceny RAZEM z bloomem, dyspersja dysz,
  // ACES gry → LinearTosRGB → kanwa. Dwa RenderPipeline (z bloomem i bez) zbudowane
  // raz — perfToggles.bloom wybiera w _renderPost, bez przebudowy i bez kosztu
  // bloomu, gdy wyłączony. outputColorTransform = false: renderer ma NoToneMapping
  // i wyjście liniowe, transformacji three nie dokładamy (byłaby podwójna).
  _createPost(renderer) {
    // start.js ustawia tryb tuż po init(), przed ukończeniem init urządzenia.
    // Zerujemy wypełnienie przed rozgrzewką, zachowując stały zestaw świateł Three.
    if (this.nowaGra3D) {
      for (const lampa of this._swiatlaPomocnicze) lampa.intensity = 0;
      this.bloomBaseStrength = BLOOM_SILA_GRY;
    }
    const cfg = this._getBloomConfig();
    const sceneTexture = this.composerTarget.texture;
    // Siatka bezpieczeństwa (12-B): NaN / ±Inf bufora sceny → 0 przed bloomem (hdrBezpieczny w kernelu progu
    // bloomCompute.js) i w „uber” — pojedynczy NaN w HalfFloat rozlewał bloom na cały ekran.
    const bloom = new BloomGryCompute(sceneTexture, cfg.strength, cfg.radius, cfg.threshold);
    bloom.resolutionScale = cfg.resolutionScale;
    bloom.onRenderBegin = this._onBloomRenderBegin;
    bloom.onRenderEnd = this._onBloomRenderEnd;
    const uniforms = createPostUniforms();
    // Zniekształcenia efektów (fxFrame.js): blok źródeł i warstwa DIST — wspólne dla obu pipeline'ów.
    const distortion = this.fx ? this.fx.distortion.node : null;
    const distortionLayer = this.distortionTarget ? this.distortionTarget.texture : null;
    const overlayLayer = this.overlayTarget ? this.overlayTarget.texture : null;
    // Blask nowego Słońca (src/3d/slonce/blaskSlonca.js) TYLKO w nowej grze (jedenSwiat — start.js ustawia flagę zaraz po
    // init(), przed urządzeniem, a post powstaje z urządzeniem): uniformy wspólne dla obu pipeline'ów, sonda zasłonięcia —
    // kernel compute w passie bloomu (czyta scenę po rozwiązaniu MSAA). Bez flagi „uber” bez blasku (WGSL jak dotąd).
    const blask = this.jedenSwiat === true ? utworzBlaskSlonca() : null;
    if (blask) { zbudujSondeSlonca(blask, sceneTexture, hdrBezpieczny); zbudujSmugiSlonca(blask, sceneTexture, hdrBezpieczny); }
    if (blask) zbudujPromienieWybuchu(blask, sceneTexture, hdrBezpieczny);
    this._blask = blask;
    this.rozmycie = this.jedenSwiat === true ? new RozmycieRuchu({ scena: sceneTexture, glebia: this.composerTarget.depthTexture }) : null;
    const post = new THREE.RenderPipeline(renderer, createUberPost({ sceneTexture, bloomTexture: bloom.getTextureNode(), uniforms, distortion, distortionLayer, overlayLayer, blask }));
    post.outputColorTransform = false;
    const postBezBloomu = new THREE.RenderPipeline(renderer, createUberPost({ sceneTexture, bloomTexture: null, uniforms, distortion, distortionLayer, overlayLayer, blask }));
    postBezBloomu.outputColorTransform = false;
    this.bloomPass = bloom;
    this._postUniforms = uniforms;
    this._postBezBloomu = postBezBloomu;
    // Krzywa tonów (próba A/B 2026-12-03): ?ton=agx — AgX z lookiem kontrastu zamiast ACES gry (uniform, bez przebudowy).
    if (/[?&]ton=agx(?:&|$)/.test(String(RenderWorld.pageSearch || ''))) this.setToneMapping({ mode: 'agx' });
    // Pamięć szumu mgły wojny (fogOfWarPost.js — kernel compute co 4 × 4 px, „uber” czyta teksturę): ta sama
    // tekstura i uniformy co oba pipeline'y postu.
    this._fogCache = uniforms.uFogCache ? new FogNoiseCache(uniforms) : null;
    return post;
  },

  _disposeComposerChain() {
    try {
      try { this.planetHaloPass?.material?.dispose?.(); } catch { }
      try { this.shadowShaftsPass?.material?.dispose?.(); } catch { }
      try { this._post?.dispose?.(); } catch { }
      try { this._postBezBloomu?.dispose?.(); } catch { }
      try { this.bloomPass?.dispose?.(); } catch { }
      try { this._fogCache?.dispose?.(); } catch { }
      try { this._blask?.smugi?.dispose?.(); } catch { }
      try { this.rozmycie?.dispose?.(); } catch { }
      try { this._blask?.promienie?.dispose?.(); } catch { }
      try { this.sunShadowTarget?.dispose?.(); } catch { }
      try { this.distortionTarget?.dispose?.(); } catch { }
      try { this.overlayTarget?.dispose?.(); } catch { }
      try { this.kilwaterBackdrop?.dispose?.(); } catch { }
      try { this.composerTarget?.dispose?.(); } catch { }
      try { this.planetHaloTarget?.dispose?.(); } catch { }
      try { this.haloDepthMaskMaterial?.dispose?.(); } catch { }
    } catch { }
    this.isInitialized = false;
    this._post = null;
    this._postBezBloomu = null;
    this._postUniforms = null;
    this._fogCache = null;
    this.bloomPass = null;
    this.shadowShaftsPass = null;
    this.sunShadowTarget = null;
    this.distortionTarget = null;
    this.overlayTarget = null;
    this.kilwaterBackdrop = null;
    // Węzeł tekstury nie przyjmuje null — materiały wracają do maski zastępczej.
    sunShadowUniforms.uSunShadowMap.value = SUN_SHADOW_MAP_PLACEHOLDER;
    sunShadowUniforms.uSunShadowOn.value = 0;
  },

  // Reczna aktualizacja macierzy sceny. Wolana raz na klatke zamiast raz na
  // kazde renderer.render(scene, ...) — patrz komentarz przy
  // scene.matrixWorldAutoUpdate = false w init().
  _syncSceneMatrices() {
    if (this.scene) this.scene.updateMatrixWorld();
  },

  _applyPassToggles() {
    const t = this.perfToggles || {};
    if (this.renderPassBg) this.renderPassBg.enabled = t.bgPass !== false;
    if (this.renderPassPlanets) this.renderPassPlanets.enabled = t.planetPass !== false;
    if (this.planetHaloPass) this.planetHaloPass.enabled = t.planetPass !== false;
    if (this.renderPassRingPlanets) this.renderPassRingPlanets.enabled = t.planetPass !== false;
    if (this.renderPassOrtho) this.renderPassOrtho.enabled = t.orthoPass !== false;
    if (this.renderPassShields) this.renderPassShields.enabled = t.orthoPass !== false;
    if (this.renderPassFg) this.renderPassFg.enabled = t.fgPass !== false;
    if (this.shadowShaftsPass) this.shadowShaftsPass.enabled = t.shadowShafts !== false;
    // Post (ACES gry + sRGB) jest zawsze; bloom i gorące powietrze przełącza sam post
    // (_renderPost: pipeline z bloomem albo bez, uHeatOn) — bez przebudowy.
    // Mapa cienia: w WebGPU odświeżanie jest per światło (_requestSunShadowUpdate) —
    // globalnie tylko włącznik.
    if (this.renderer?.shadowMap) this.renderer.shadowMap.enabled = t.threeShadows !== false;
    if (this.shadowCatcher) this.shadowCatcher.visible = t.threeShadows !== false;
    if (this.shadowCatcherFg) this.shadowCatcherFg.visible = (t.fgShadows !== false) && (t.threeShadows !== false);
    // FG sub-toggles: only FORCE-HIDE when toggle is OFF. When the toggle
    // is ON, leave visibility alone so per-system distance culling (e.g.
    // PlanetaryRing.updateFromPlanet) can manage visibility per-frame.
    // (Previously this loop unconditionally set child.visible = fgB every
    // render, undoing all distance-gate hides.)
    if (this.scene) {
      const fgB = t.fgBuildings !== false;
      const fgS = t.fgStations !== false;
      const fgW = t.fgWeapons !== false;
      const engineLights = t.enginePointLights !== false;
      for (const child of this.scene.children) {
        const cat = child.userData?.fgCategory;
        if (cat === 'buildings') { if (!fgB) child.visible = false; }
        else if (cat === 'stations') { if (!fgS) child.visible = false; }
        else if (cat === 'weapons') { if (!fgW) child.visible = false; }
        child.traverse?.((node) => {
          if (!node?.userData?.enginePointLight) return;
          node.visible = engineLights;
          if (!engineLights && node.isLight) node.intensity = 0;
        });
      }
    }
  },

  setPerfToggles(next = {}) {
    if (!next || typeof next !== 'object') return this.getPerfStatus();
    const t = this.perfToggles || (this.perfToggles = {});
    if ('godRays' in next) t.shadowShafts = !!next.godRays;
    if ('shadows' in next) t.threeShadows = !!next.shadows;
    Object.assign(t, next);
    this._passTogglesDirty = true;
    // bloom / heatHaze czyta render() co klatkę (wybór pipeline'u postu, uniform
    // uHeatOn) — przełączenie nie przebudowuje pipeline'ów.
    this._applyPassToggles();
    return this.getPerfStatus();
  },

  setMsaaEnabled(enabled = true, samples = 4) {
    const targetSamples = enabled ? Math.max(0, Number(samples) || 4) : 0;
    if (this.msaaSamples === targetSamples) return this.getPerfStatus();

    this.msaaSamples = targetSamples;

    const applySamples = (rt) => {
      if (rt && rt.samples !== targetSamples) {
        rt.samples = targetSamples;
        rt.dispose();
      }
    };

    applySamples(this.composerTarget);
    // Halo musi śledzić próbki sceny — rozjazd daje przerywaną obwódkę na limbie.
    applySamples(this.planetHaloTarget);

    return this.getPerfStatus();
  },

  // Po przejściu shaftów na pełną analitykę poziom jakości nie wymaga
  // rekompilacji shadera ani resizingu targetów — parametry (długości smug,
  // budżet kapsuł) idą co klatkę jako uniformy z _shaftCfg.
  setShadowShaftsQuality(level = 'medium') {
    const cfg = resolveShadowShaftsQuality(level);
    this.shadowShaftsQuality = cfg.level;
    this._shaftCfg = cfg;
    const t = this.perfToggles || (this.perfToggles = {});
    t.shadowShafts = cfg.enabled;
    this._passTogglesDirty = true;
    return this.getPerfStatus();
  },
  getPerfStatus() {
    const t = this.perfToggles || {};
    return {
      isInitialized: !!this.isInitialized,
      bloom: t.bloom !== false,
      heatHaze: t.heatHaze !== false,
      shadowShafts: t.shadowShafts !== false,
      godRays: t.shadowShafts !== false,
      shadowShaftsQuality: this.shadowShaftsQuality || 'medium',
      threeShadows: t.threeShadows !== false,
      bgPass: t.bgPass !== false,
      planetPass: t.planetPass !== false,
      orthoPass: t.orthoPass !== false,
      fgPass: t.fgPass !== false,
      fgBuildings: t.fgBuildings !== false,
      fgStations: t.fgStations !== false,
      fgWeapons: t.fgWeapons !== false,
      fgShadows: t.fgShadows !== false,
      enginePointLights: t.enginePointLights !== false,
      msaaSamples: Number(this.msaaSamples) || 0
    };
  },
  enableBackground3D(object3d) { if (object3d) object3d.traverse((child) => { child.layers.set(1); }); },
  enablePlanet3D(object3d) { if (object3d) object3d.traverse((child) => { child.layers.set(PLANET_RENDER_LAYER); }); },
  enablePlanetHalo3D(object3d) { if (object3d) object3d.traverse((child) => { child.layers.set(PLANET_HALO_RENDER_LAYER); }); },
  enableRingPlanet3D(object3d) { if (object3d) object3d.traverse((child) => { child.layers.set(RING_PLANET_RENDER_LAYER); }); },
  /**
   * CIAŁO PO ŚWIECIE (nowa gra, kamera perspektywy ze wspólną głębią): siatki ciała z drogim gruntem (Ziemia z reguł) idą na koniec
   * nieprzezroczystych passa gry zamiast do passa planet, więc piksele za ringiem i okrętami odpadają na teście głębi. `wolno()` — czy
   * w tej klatce ciało rysuje się samo (bez terenu z bliska). Przy skoku zostaje w passie planet: kilwater bierze stamtąd tło.
   * Ten sam cel, kamera i światła, więc pipeline jest wspólny dla obu warstw. Grupa: `{ siatki, wolno, po }`.
   */
  cialaPoSwiecie: null,
  rysujPoSwiecie(siatki, wolno) {
    (this.cialaPoSwiecie || (this.cialaPoSwiecie = [])).push({ siatki, wolno, po: false });
  },
  _ulozCialaPoSwiecie(freePerspective) {
    const lista = this.cialaPoSwiecie;
    if (!lista) return;
    const mozna = !!freePerspective && this.jedenSwiat === true && this.fx?.kilwaterLayerActive !== true;
    for (let i = 0; i < lista.length; i++) {
      const c = lista[i], po = mozna && c.wolno() === true;
      if (po === c.po) continue;
      c.po = po;
      for (let j = 0; j < c.siatki.length; j++) c.siatki[j].layers.set(po ? 0 : RING_PLANET_RENDER_LAYER);
    }
  },
  enableForeground3D(object3d) { if (object3d) object3d.traverse((child) => { child.layers.set(2); }); },
  enableShield3D(object3d) { if (object3d) object3d.traverse((child) => { child.layers.set(SHIELD_RENDER_LAYER); }); },

  isFreePerspectiveCamera(cameraData = this.activeCam1) {
    return cameraData?.mode === 'free3d' && cameraData?.position && cameraData?.quaternion;
  },

  getPassCamera(isOrtho = false) {
    // Ring City flight is a real perspective view through the same shared
    // scene/composer. In that mode even legacy layer-0 world objects must use
    // the perspective camera; no extra renderer or parallel scene is created.
    if (this.isFreePerspectiveCamera()) return this.cameraPersp;
    return isOrtho ? this.cameraOrtho : this.cameraPersp;
  },

  // Rozmiar kanwy i celów. Renderer może jeszcze nie istnieć (urządzenie w
  // drodze) — wtedy _configureRenderer weźmie zapamiętany rozmiar.
  resize(w, h) {
    if (!this.isInitialized) return;
    const width = Math.max(1, w | 0);
    const height = Math.max(1, h | 0);
    this.pixelRatio = this._pixelRatioFor(width, height);
    this.width = width; this.height = height;
    if (this.renderer) {
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(width, height, false);
    }
    const bufW = Math.max(1, Math.floor(width * this.pixelRatio));
    const bufH = Math.max(1, Math.floor(height * this.pixelRatio));
    this.pxScale = bufH / height;
    const readyRenderer = this.gpuReady ? this.renderer : null;
    resizeRenderTarget(this.composerTarget, bufW, bufH, readyRenderer);
    // Nowa gra nie rysuje poświat planet do własnego celu (shader je wiąże, więc zostaje 1 × 1), a maska słońca i nakładka dostają pełny
    // rozmiar przy pierwszym rysunku (`_pelnyCel`). Przy 5120 × 1440 to 0,5 GB karty.
    for (const cel of [this.sunShadowTarget, this.overlayTarget, this.planetHaloTarget]) {
      const czeka = this.jedenSwiat === true && cel?.__rysowany !== true;
      resizeRenderTarget(cel, czeka ? 1 : bufW, czeka ? 1 : bufH, readyRenderer);
    }
    resizeRenderTarget(this.distortionTarget, bufW, bufH, readyRenderer);
    resizeRenderTarget(this.kilwaterBackdrop, bufW, bufH, readyRenderer);
    // Bloom sam bierze rozmiar bufora rysowania w każdym renderze (BloomNode.updateBefore);
    // tu tylko skala rozdzielczości.
    if (this.bloomPass) this.bloomPass.resolutionScale = this._getBloomConfig().resolutionScale;
  },

  /** Cel, który w nowej grze czeka na pierwszy rysunek z rozmiarem 1 × 1 (`resize`): teraz dostaje rozmiar bufora sceny. */
  _pelnyCel(cel) {
    if (cel.__rysowany === true) return;
    cel.__rysowany = true;
    if (this.jedenSwiat === true) resizeRenderTarget(cel, this.composerTarget.width, this.composerTarget.height, this.renderer);
  },

  // Px bufora rysowania na px kanwy gry: skala renderu z opcji grafiki albo (bez niej) dawne
  // min(1,5; devicePixelRatio). Kanwa 2D gry ma rozmiar okna w px CSS, a obraz 3D jest na nią
  // kopiowany (drawHexShips3D) — skala < 1 = render w niższej rozdzielczości, > 1 = nadpróbkowanie.
  _pixelRatioFor(width, height) {
    const s = Number(this.renderScale);
    let pr = (Number.isFinite(s) && s > 0)
      ? s
      : Math.min(1.5, Math.max(1, Number(RenderWorld.devicePixelRatio ?? 1) || 1));
    pr = Math.max(0.25, Math.min(2, pr));
    // Cel sceny nie większy niż limit tekstury urządzenia (zwykle 8192 px w osi).
    const maxDim = Number(this.renderer?.backend?.device?.limits?.maxTextureDimension2D) || 8192;
    return Math.min(pr, maxDim / Math.max(1, width), maxDim / Math.max(1, height));
  },

  // Kadr kamery z góry w px kanwy gry (CSS): kamera ortho pokazuje _viewCssW() / zoom j. świata —
  // tyle, ile nakładki 2D (HUD, wieżyczki kanwy, znaczniki). Przed pierwszym resize — rozmiar celu.
  _viewCssW() { return this.width > 0 ? this.width : (Number(this.composerTarget?.width) || 1); },
  _viewCssH() { return this.height > 0 ? this.height : (Number(this.composerTarget?.height) || 1); },

  // Px bufora rysowania (cel sceny, maska, DIST, bloom) na j. świata w kamerze z góry. Kod, który
  // liczy położenie w pikselach bufora z zoomu kamery gry, mnoży przez pxScale (= ta funkcja) —
  // przy skali renderu ≠ 1 sam zoom kamery gry rozjechałby się z obrazem 3D.
  viewZoom(cam) {
    return Math.max(0.0001, Number(cam?.zoom) || 1) * (this.pxScale || 1);
  },

  // Skala rozdzielczości renderu 3D (opcje grafiki): null = dawne min(1,5; DPR). Na żywo — tylko
  // rozmiar celów (resize), bez nowych pipeline'ów.
  setRenderScale(scale) {
    const s = Number(scale);
    this.renderScale = Number.isFinite(s) && s > 0 ? s : null;
    if (this.isInitialized && this.width > 0) this.resize(this.width, this.height);
    return this.pixelRatio;
  },

  // Ustawienia jakości z zapisu (src/game/graphicsQuality.js) — wołane PRZED init (pierwszy moduł
  // index.html): msaa (0 / 4) wchodzi w cel sceny przy init; później zmiana próbek to nowy klucz każdego
  // pipeline'u (rozgrzewka by się zmarnowała) — zostaje na następne uruchomienie. Wyjątek: do haka onAdapter
  // (dobór presetu przy pierwszym uruchomieniu) urządzenia jeszcze nie ma — próbki celów sceny można zmienić.
  // renderScale — kiedykolwiek.
  configureQuality({ renderScale, msaa } = {}) {
    if (msaa !== undefined && !this._msaaLocked) {
      this.msaaBoot = Number(msaa) > 0 ? 4 : 0;
      if (this.isInitialized) this.setMsaaEnabled(this.msaaBoot > 0, 4);
    }
    if (renderScale !== undefined) this.setRenderScale(renderScale);
    return { renderScale: this.renderScale, msaa: this.msaaBoot, pixelRatio: this.pixelRatio };
  },

  syncCamera(gameCamera, viewWidth, viewHeight, viewOffsetX = 0) {
    if (!this.isInitialized || !gameCamera) return;
    
    if (viewWidth === undefined) {
       this.activeCam1 = gameCamera;
       if (RenderWorld.camera2) {
           this.activeCam2 = RenderWorld.camera2;
       } else {
           this.activeCam2 = gameCamera;
       }
    }

    const w = viewWidth || this.width;
    const h = viewHeight || this.height;

    if (this.isFreePerspectiveCamera(gameCamera)) {
      const fov = Math.max(30, Math.min(90, Number(gameCamera.fov) || 58));
      this.cameraPersp.fov = fov;
      this.cameraPersp.aspect = w / Math.max(1, h);
      this.cameraPersp.near = Math.max(0.1, Number(gameCamera.near) || 0.5);
      this.cameraPersp.far = Math.max(this.cameraPersp.near + 1000, Number(gameCamera.far) || 500000);
      this.cameraPersp.position.copy(gameCamera.position);
      this.cameraPersp.quaternion.copy(gameCamera.quaternion);
      this.cameraPersp.updateProjectionMatrix();
      this.cameraPersp.updateMatrixWorld(true);
      // Kamery 3D gry (src/game/camera3DRig.js): płaszczyzny łapiące cień leżą pod światem gry
      // (z = −2 / −100) i w swobodnej kamerze byłyby widoczną „podłogą” z plamami cieni — schowane.
      // Niebo-sfera (sky3D.js) w oku kamery zamiast płaskiej mgławicy i gwiazd.
      if (viewOffsetX === 0) {
        if (this.shadowCatcher && this.shadowCatcher.visible) this.shadowCatcher.visible = false;
        if (this.shadowCatcherFg && this.shadowCatcherFg.visible) this.shadowCatcherFg.visible = false;
        syncSky3D(!this._skyCovered, this.cameraPersp.position, this.cameraPersp.far);
        // Kwady efektów (tsl/billboard3D.js) w płaszczyźnie kadru — osie kamery.
        const e = this.cameraPersp.matrixWorld.elements;
        _bbRight.set(e[0], e[1], e[2]);
        _bbUp.set(e[4], e[5], e[6]);
        _bbFwd.set(-e[8], -e[9], -e[10]);
        setBillboard3DCamera(true, _bbRight, _bbUp, _bbFwd);
        setTiltLayerShift(0, 0);
        // Progi szerokości efektów w px z odległości od oka (pociski, wiązki — tsl/billboard3D.js pxPerUnit).
        setBillboard3DView(true, this.cameraPersp.position, (h / 2) / Math.tan(fov * Math.PI / 360));
      }
      return;
    }
    // Pochylenie kamery (cam.tilt — tiltProjection): podzielony ekran bez pochylenia (druga kamera go nie niesie).
    const tilt = cameraTilt(gameCamera);
    if (viewOffsetX === 0) {
      syncSky3D(false);
      setBillboard3DView(false);
      if (tilt) {
        // Kwady efektów (tsl/billboard3D.js) twarzą do pochylonej kamery: prawo i „góra kadru” kamery obróconej
        // o −roll wokół Z, góra pochylona o tilt ku +Z, przód = kierunek promienia ścięcia (y'·const).
        const r = cameraRoll(gameCamera);
        const sr = Math.sin(r), cr = Math.cos(r), st = Math.sin(tilt), ct = Math.cos(tilt);
        _bbRight.set(cr, -sr, 0);
        _bbUp.set(ct * sr, ct * cr, st);
        _bbFwd.set(st * sr, st * cr, -ct);
        setBillboard3DCamera(true, _bbRight, _bbUp, _bbFwd);
        // z warstwy efektów → z obrazu (tsl/billboard3D.js tiltLayerShift): tk = −tg(tilt) · (sin roll, cos roll)
        const tg = st / ct;
        setTiltLayerShift(-tg * sr, -tg * cr, 1 / ct);
      } else {
        setBillboard3DCamera(false);
        setTiltLayerShift(0, 0);
      }
    }

    const zoom = Math.max(0.0001, gameCamera.zoom || 1);
    
    const halfW = (w / 2) / zoom;
    const halfH = (h / 2) / zoom;
    this.cameraOrtho.left = -halfW;
    this.cameraOrtho.right = halfW;
    this.cameraOrtho.top = halfH;
    this.cameraOrtho.bottom = -halfH;
    // near passów gry (ORTHO_GAME_NEAR): tu kamera wraca do szerokiego zakresu, przysuwa go _passDepthRange na czas passa
    this.cameraOrtho.near = ORTHO_NEAR;
    this._orthoGameNear = orthoGameNear(2 * halfH);
    this._orthoTiltNow = tilt;
    this.cameraOrtho.updateProjectionMatrix();

    // Po kamerze 3D (free3d) w cameraPersp zostają jej FOV, near i far — kamera z góry wraca do swoich.
    this.cameraPersp.fov = FLAT_PERSP_FOV;
    this.cameraPersp.near = FLAT_PERSP_NEAR;
    this.cameraPersp.far = FLAT_PERSP_FAR;
    this.cameraPersp.aspect = w / h;
    const fovRad = THREE.MathUtils.degToRad(this.cameraPersp.fov * 0.5);
    const targetZ = (h / 2) / Math.tan(fovRad) / zoom;
    this.cameraPersp.updateProjectionMatrix();

    // Wstrząs od strzałów (window.__weapon3dCameraShake) jest już w gameCamera:
    // render() w index.html dokłada go do `cam`. Dodawany TUTAJ ruszał tylko
    // sceny Three, a kanwa 2D (wieżyczki, myśliwce) stała — warstwy się rozjeżdżały.
    const camX = gameCamera.x;
    const camY = -gameCamera.y;
    // Obrót kadru (cam.roll — src/3d/viewRoll.js: ekran = R(−roll)·(świat − kamera)): kamery three obrócone
    // o −roll wokół osi widoku; bez obrotu (0) — dawne położenie i „góra” kamer.
    const roll = cameraRoll(gameCamera);
    if (viewOffsetX === 0) this.viewRoll = roll;

    // jeden świat: oko nad najwyższą rzeczą w kadrze, far pod najniższą (zakres z kamery gry); inne strony — dawne stałe
    let orthoZ = ORTHO_CAM_Z;
    if (this.jedenSwiat === true) {
      zakresKameryJedenSwiat(gameCamera.zMin, gameCamera.zMax, _jsZakres);
      orthoZ = _jsZakres.camZ;
      if (this.cameraOrtho.far !== _jsZakres.far) { this.cameraOrtho.far = _jsZakres.far; this.cameraOrtho.updateProjectionMatrix(); }
    } else if (this.cameraOrtho.far !== ORTHO_FAR) { this.cameraOrtho.far = ORTHO_FAR; this.cameraOrtho.updateProjectionMatrix(); }
    if (viewOffsetX === 0) this._orthoCamZ = orthoZ;
    this.cameraOrtho.position.set(camX, camY, orthoZ);
    this.cameraOrtho.rotation.z = -roll;
    this.cameraPersp.position.set(camX, camY, targetZ);
    this.cameraPersp.up.set(Math.sin(roll), Math.cos(roll), 0);
    this.cameraPersp.lookAt(camX, camY, 0);
    if (viewOffsetX === 0) this.viewTilt = tilt;
    if (tilt) {
      tiltProjection(this.cameraOrtho, tilt, orthoZ);
      tiltProjection(this.cameraPersp, tilt, targetZ);
    }

    if (viewOffsetX === 0) {
      // syncCamera leci WEWNATRZ kazdego passa, wiec te dwa wezly ruszaja sie
      // po recznym scene.updateMatrixWorld() z gory render(). Odswiezamy je tu
      // punktowo (2 wezly), zamiast przechodzic caly graf jeszcze raz.
      if (this.shadowCatcher) {
        this.shadowCatcher.position.set(camX, camY, -2);
        this.shadowCatcher.updateMatrixWorld();
      }
      if (this.shadowCatcherFg) {
        this.shadowCatcherFg.position.set(camX, camY, -100);
        this.shadowCatcherFg.updateMatrixWorld();
      }
    }
  },

  // Czy renderer mierzy czas GPU (cecha timestamp-query; PerfHUD pokazuje stan).
  // Zapamiętane przy starcie urządzenia — brama (_gpuTimerGate) wyłącza
  // backend.trackTimestamp na pojedyncze klatki.
  get gpuTimerSupported() {
    return this._gpuTimestampFeature === true;
  },

  // Zegar GPU — granica klatki Core3D (koniec render(); podzielony ekran: koniec DRUGIEGO renderu pary).
  // Licznik połówek zamiast renderer.info.frame: w workerze renderu takt rAF three nie ma związku z
  // renderami (render na wiadomość strony), więc „ta sama klatka rAF” obejmowała dziesiątki obrazów.
  _gpuTimerAfterRender() {
    if (!this.renderer) return;
    if (RenderWorld.splitScreenMode && this._gpuSplitHalf === 0) { this._gpuSplitHalf = 1; return; }
    this._gpuSplitHalf = 0;
    this._gpuTimerFrameEnd();
  },

  // Koniec klatki Core3D: nowy numer klatki zegara (src/3d/zegarGpuKlatki.js), zlecenia rozwiązania zapytań
  // (najwyżej jedno w locie na typ; rozliczają klatki zakończone przed zgłoszeniem) i brama znaczników NASTĘPNEJ
  // klatki od razu — rendery modułów do własnych celów przed jej render() (pieczenie map ringu, wypieki) są w niej.
  _gpuTimerFrameEnd() {
    const clock = this._gpuClock;
    if (!clock || !this.renderer) return;
    clock.frameEnd();
    const backend = this.renderer.backend;
    if (!backend || this._gpuTimestampFeature !== true) return;
    // Backend.resolveTimestampsAsync three nic nie robi przy trackTimestamp = false, pula compute przy własnej
    // fladze false też nie zabiera zapytań — zlecenie z flagami włączonymi, brama niżej rozstrzyga od nowa.
    backend.trackTimestamp = true;
    const compute = backend.timestampQueryPool?.compute;
    if (compute) compute.trackTimestamp = true;
    this._gpuTimerPollType('render');
    this._gpuTimerPollType('compute');
    this._gpuTimerFrameBegin();
  },

  // Wynik zlecenia: znaczniki z mapy `timestamps` puli three (uid → ms) rozliczone na klatki Core3D; gdy klatki
  // pełne doszły do rozliczenia — średnie ms GPU na klatkę do gpuFrameMs / gpuComputeMs i liczniki próbek
  // (odbiorca — rozdzielczość dynamiczna — bierze tylko NOWE wyniki). Wartość `ms` od three (suma ostatniego
  // info.frame paczki) nie jest używana. Pula three nigdy nie czyści `timestamps` — czyścimy po każdym wyniku.
  _handleGpuTimestamp(type, ms) {
    this._gpuTimerPending[type] = false;
    const pool = this.renderer?.backend?.timestampQueryPool?.[type];
    const clock = this._gpuClock;
    if (clock) {
      clock.onResult(type, pool ? pool.timestamps : null);
      this._publishGpuClock(clock);
    } else if (Number.isFinite(ms) && ms > 0) {
      if (type === 'render') { this.gpuFrameMs = ms; this.gpuFrameSamples++; }
      else { this.gpuComputeMs = ms; this.gpuComputeSamples++; }
    }
    pool?.timestamps?.clear?.();
  },

  _publishGpuClock(clock) {
    if (clock.renderN > 0) { this.gpuFrameMs = clock.renderMs; this.gpuFrameSamples++; }
    if (clock.computeN > 0) { this.gpuComputeMs = clock.computeMs; this.gpuComputeSamples++; }
  },

  // Brama znaczników czasu na początku klatki Core3D (decyzja zapada na końcu poprzedniej — _gpuTimerFrameEnd;
  // przy starcie render() tylko pierwsza klatka i narzędzia, które zerują _gpuTimerGateFrame). Pula three ma 2048
  // zapytań (2 na pass), a wynik zlecenia przychodzi po kilku–kilkudziesięciu klatkach (harness headless: ~70 klatek,
  // ~200 ms); klatka to dziś ~25 passów (sceny, post) + compute (bloom, efekty), więc pula się przepełniała — three
  // ostrzegało „Maximum number of queries exceeded”, a passy po przepełnieniu dostawały indeks null → pisały znaczniki
  // do slotów 0/1 (psuły pierwszy pomiar paczki). Gdy w puli brak miejsca na całą klatkę: bez wiszącego zlecenia —
  // nowe od razu (zeruje pulę synchronicznie), z wiszącym — ta klatka bez znaczników (backend.trackTimestamp = false:
  // initTimestampQuery nic nie dopisuje do passów), wynik zlecenia odblokowuje. Zmierzone klatki zostają pełne;
  // PerfHUD dostaje wynik rzadziej. Zadanie 23: znaczniki co N-tą klatkę (gpuTimerSampleEvery) — para zapytań na
  // pass kosztowała ~5 µs CPU na pass (~0,13 ms klatki przy Ziemi, 25 passów z bloomem), a wynik i tak przychodzi
  // z opóźnieniem. Pula compute ma własny znacznik puli — compute nie gasi znaczników renderu.
  _gpuTimerFrameBegin() {
    const backend = this.renderer?.backend;
    const clock = this._gpuClock;
    if (!backend || !clock || this._gpuTimestampFeature !== true) return;
    this._gpuTimerGateFrame = clock.fid;
    const every = Math.max(1, this.gpuTimerSampleEvery | 0);
    if (every > 1 && (clock.fid % every) !== 0) {
      backend.trackTimestamp = false;
      clock.setSampled(false);
      return;
    }
    backend.trackTimestamp = true;
    const pools = backend.timestampQueryPool;
    const pending = this._gpuTimerPending;
    const compute = pools?.compute;
    if (compute) {
      compute.trackTimestamp = true;
      if (compute.maxQueries - compute.currentQueryIndex < GPU_TIMER_FRAME_COMPUTE_QUERIES) {
        if (!pending.compute) this._gpuTimerPollType('compute');
        else { compute.trackTimestamp = false; clock.notePartial('compute'); }
      }
    }
    const pool = pools?.render;
    if (pool && pool.maxQueries > 0 && pool.maxQueries - pool.currentQueryIndex < GPU_TIMER_FRAME_QUERIES) {
      if (!pending.render) this._gpuTimerPollType('render');
      else { backend.trackTimestamp = false; clock.setSampled(false); return; }
    }
    clock.setSampled(true);
  },

  // Start render() / renderBackdrop(). Pierwszy render klatki bez rozstrzygniętej bramy — rozstrzyga ją; kolejny
  // render tej samej klatki (podzielony ekran) — miejsce w puli na jeden pełny render (zadanie 23: dema i narzędzia
  // renderują seriami); bez miejsca i ze zleceniem w locie reszta klatki bez znaczników (klatka niepełna).
  _gpuTimerGate() {
    const backend = this.renderer?.backend;
    const clock = this._gpuClock;
    if (!backend || !clock || this._gpuTimestampFeature !== true) return;
    if (this._gpuTimerGateFrame !== clock.fid) { this._gpuTimerFrameBegin(); return; }
    if (backend.trackTimestamp !== true) return; // ta klatka bez znaczników
    const pool = backend.timestampQueryPool?.render;
    if (!pool || !(pool.maxQueries > 0)) return;
    if (pool.maxQueries - pool.currentQueryIndex >= GPU_TIMER_RENDER_QUERIES) return;
    if (!this._gpuTimerPending.render) this._gpuTimerPollType('render');
    else { backend.trackTimestamp = false; clock.notePartial(); }
  },

  // Rozwiązanie zapytań obu pul (narzędzia) — przy włączonych znacznikach backendu.
  _gpuTimerPoll() {
    const backend = this.renderer?.backend;
    if (!backend || backend.trackTimestamp !== true) return;
    this._gpuTimerPollType('render');
    this._gpuTimerPollType('compute');
  },

  // Jedno zlecenie w locie na typ puli (render / compute); zlecenie zeruje pulę synchronicznie (three r183 kopiuje
  // mapę uid → przesunięcie w tym samym wywołaniu) — zegar robi migawkę tuż przed nim. Pusta pula: rozliczenie od
  // razu, bez zlecenia GPU i bez Promise (klatki bez znaczników też muszą dojść do rozliczenia).
  _gpuTimerPollType(type) {
    const renderer = this.renderer;
    const pool = renderer?.backend?.timestampQueryPool?.[type];
    const pending = this._gpuTimerPending;
    if (!pool || pending[type]) return;
    const clock = this._gpuClock;
    if (clock && pool.currentQueryIndex === 0) {
      clock.beforeResolve(type, pool);
      clock.onResult(type, null);
      this._publishGpuClock(clock);
      return;
    }
    pending[type] = true;
    if (clock) clock.beforeResolve(type, pool);
    renderer.resolveTimestampsAsync(type).then(
      type === 'render' ? this._onGpuRenderTimestamp : this._onGpuComputeTimestamp,
      type === 'render' ? this._onGpuRenderTimestampError : this._onGpuComputeTimestampError
    );
    if (clock) clock.afterResolveCall(type, pool);
  },

  // Słońce gry z mapą cienia (planet3d.assets.js, DirectSun) zgłasza się tu —
  // przed pierwszym renderem (węzeł cienia światła powstaje przy budowie pierwszego
  // odbiorcy). W WebGPU odświeżanie mapy jest per światło (renderer.shadowMap ma
  // tylko enabled / type): autoUpdate = false, własny węzeł cienia (PassShadowNode)
  // i odświeżenie przed passem ortho i FG z warstwami passa, jak na WebGL (zadanie 23).
  // Krzywa tonów postu (próba A/B 2026-12-03, docs/AUDYT-swiatlo-okretow-3d-2026-12-03.md): mode 'aces' (gra) | 'agx'
  // (AgX three z lookiem kontrastu Blendera — kolorGry.js agxGry), exposure — mnożnik przed AgX, contrast — look.
  setToneMapping({ mode, exposure, contrast } = {}) {
    const u = this._postUniforms?.uToneMap;
    if (!u) return null;
    const v = u.value;
    if (mode === 'agx' || mode === 'aces') v.x = mode === 'agx' ? 1 : 0;
    if (Number.isFinite(exposure) && exposure > 0) v.y = exposure;
    if (Number.isFinite(contrast) && contrast > 0) v.z = contrast;
    return { mode: v.x > 0.5 ? 'agx' : 'aces', exposure: v.y, contrast: v.z };
  },

  setSunShadowLight(light) {
    this._sunShadowLight = (light && light.isLight && light.shadow) ? light : null;
    if (!this._sunShadowLight) return;
    const shadow = this._sunShadowLight.shadow;
    shadow.autoUpdate = false;
    if (!(shadow.shadowNode instanceof PassShadowNode)) shadow.shadowNode = new PassShadowNode(this._sunShadowLight, { precyzyjny: this.jedenSwiat === true });
  },

  // Sam odczyt mapy cienia Słońca gry dla materiałów spoza świateł sceny (ring: cień okrętów na posadzkach). Treść odświeża się przed
  // passem gry, więc rysunki tego passa widzą bieżącą klatkę. null, dopóki mapy nie ma.
  cienSlonca() {
    const light = this._sunShadowLight, tekstura = light?.castShadow ? light.shadow?.shadowNode?.shadowMap?.depthTexture : null;
    if (!tekstura || this.perfToggles?.threeShadows === false) return null;
    const C = this._cienSlonca ??= { tekstura: null, swiatlo: null };
    C.tekstura = tekstura; C.swiatlo = light;
    return C;
  },

  // Mapa cienia przed passem sceny: rzucający z warstw `layersMask` (kamera passa), odbiorcy tego passa
  // czytają świeżą mapę; passy bez żądania — ostatnią (planety, ring-planety — jak na WebGL).
  _requestSunShadowUpdate(toggles, layersMask) {
    const light = this._sunShadowLight;
    if (!light || !light.castShadow || !light.shadow) return;
    light.shadow.autoUpdate = false;
    if (toggles.threeShadows === false) return;
    const node = light.shadow.shadowNode;
    if (node instanceof PassShadowNode) node.passLayersMask = layersMask | 0;
    light.shadow.needsUpdate = true;
  },

  // Mapa cienia przed passem z łapaczem (zadanie 23, duża bitwa): bez rzucających w kadrze cienia i bez
  // innych odbiorców na warstwach passa mapa wyszłaby pusta, a łapacz (ShadowMaterial: alfa = krycie ×
  // (1 − cień)) rysowałby alfę 0 — obraz bez zmian. Wtedy bez odświeżenia mapy (przejście sceny kamerą
  // cienia, pass głębi: ~75 µs) i bez rysunku łapacza (~25 µs). Mapę z końca klatki (FG) czytają później
  // planety — FG pomijamy tylko, gdy mapa jest już pusta (ostatnie odświeżenie bez rzucających).
  // Przełączniki wydajności cienia (threeShadows / fgShadows wyłączone) — dawny przepływ.
  _passSunShadow(t, mask, catcher, last) {
    this._passSunShadowInner(t, mask, catcher, last);
    // Rulon warpa: łapacz (płaszczyzna 500 tys. j. z 4 wierzchołków) zgięty w wierzchołkach kładłby cień
    // obok kadłubów — na czas rulonu schowany.
    if (catcher && catcher.visible && rulonActive()) catcher.visible = false;
  },

  _passSunShadowInner(t, mask, catcher, last) {
    const light = this._sunShadowLight;
    const shadow = light && light.castShadow ? light.shadow : null;
    // NOWA GRA 3D (krok 1, `src/gra/`): okręty na prawdziwej wysokości z — płaszczyzna-łapacz pod płaszczyzną gry
    // (z = −2 / −100) kładłaby ich cień na tło jak na podłogę. `planeShadowCatcher = false`: łapacz schowany, mapa cienia
    // odświeżana przed passem dla odbiorców (bryły rzucają cień na siebie nawzajem, jak w kamerach 3D).
    if (this.planeShadowCatcher === false) {
      if (catcher && catcher.visible) catcher.visible = false;
      this._requestSunShadowUpdate(t, mask);
      this._shadowMapEmpty = false;
      return;
    }
    if (!shadow || !catcher || t.threeShadows === false || t.fgShadows === false) {
      this._requestSunShadowUpdate(t, mask);
      this._shadowMapEmpty = false;
      return;
    }
    // Kadr kamery cienia jak w passie cienia three (ShadowNode.renderShadow → updateMatrices, frustum z
    // projekcji × odwrotności świata). Przed pierwszym renderem cienia (inny układ współrzędnych kamery) —
    // bez testu kadru (mapa „potrzebna”).
    shadow.updateMatrices(light);
    const cam = shadow.camera;
    let scan = SHADOW_SCAN_CASTERS;
    if (cam.coordinateSystem === this.renderer.coordinateSystem) {
      _shadowScanMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      _shadowScanFrustum.setFromProjectionMatrix(_shadowScanMatrix, cam.coordinateSystem, cam.reversedDepth);
      scan = this.shadowReceiverSkip === false && passShadowNeeded(this.scene, mask, catcher, _shadowScanFrustum)
        ? SHADOW_SCAN_CASTERS : passShadowScan(this.scene, mask, catcher, _shadowScanFrustum);
    }
    const need = scan === SHADOW_SCAN_CASTERS;
    // bez rzucających: odbiorcy (albo planety po FG) czytają mapę — wystarczy, że jest pusta (raz odświeżona bez nich)
    if (need || ((last || scan === SHADOW_SCAN_RECEIVERS) && this._shadowMapEmpty !== true)) {
      if (catcher.visible !== true) catcher.visible = true;
      this._requestSunShadowUpdate(t, mask);
      this._shadowMapEmpty = !need;
      this.shadowPassStats.updated++;
    } else {
      if (catcher.visible !== false) catcher.visible = false;
      this.shadowPassStats.skipped++;
    }
  },

  // Maska widoczności słońca (sunShadowMask.js): uniformy okluderów i jeden
  // quad do sunShadowTarget. Bez słońca, przy shaftach Off albo w wolnej kamerze
  // maska jest wyłączona uniformem — materiały dostają wtedy pełne słońce.
  // Materiały czytają maskę po screenUV (rozmiar aktualnego celu), więc snapshot
  // refrakcji w połowie rozdzielczości nie potrzebuje osobnego teksela.
  _renderSunShadowMask(active, sun, shaftCfg) {
    const pass = this.shadowShaftsPass;
    const target = this.sunShadowTarget;
    // Pole przesłaniające słońce to mechanika (ciemno w głębi pola), nie opcja
    // jakości: maska liczy się też przy wyłączonych smugach — wtedy bez tarcz,
    // kadłubów i ringów, sam term pola.
    const field = this.sunOcclusionField;
    const fieldK = field ? Math.min(1, field.strength ?? 1) : 0;
    const fieldOn = !!(field && field.texture && sun && fieldK > 0.001) && !this.isFreePerspectiveCamera();
    const raysOn = !!active && !!pass && pass.enabled !== false;
    if (!pass || !target || (!raysOn && !fieldOn)) {
      sunShadowUniforms.uSunShadowOn.value = 0;
      if (pass) pass.material.uniforms.uSunActive.value = 0;
      return false;
    }
    this._pelnyCel(target);
    const uShafts = pass.material.uniforms;
    uShafts.uFieldOccOn.value = fieldOn ? fieldK : 0;
    // Węzeł tekstury nie przyjmuje null — bez pola zastępcza (i tak nieczytana).
    uShafts.uFieldOcc.value = fieldOn ? field.texture : pass.fieldOccPlaceholder;
    if (fieldOn) {
      uShafts.uFieldOccRect.value.set(field.x0, field.y0, 1 / Math.max(1e-6, field.w), 1 / Math.max(1e-6, field.h));
    }
    const cam1 = this.activeCam1 || { x: 0, y: 0 };
    // px celu maski (= bufor sceny) na j. świata: zoom · pxScale (viewZoom).
    const zoom1 = this.viewZoom(cam1);
    const camX = Number(cam1.x) || 0;
    const camY = -(Number(cam1.y) || 0);
    // Kadr w świecie = kadr kamery ortho passów sceny: render() ustawia ją z rozmiaru celu sceny
    // (bufor rysowania, × pixelRatio), a cel maski ma ten sam rozmiar. Dawne this.width / zoom (px CSS)
    // przy devicePixelRatio > 1 dawało maskę w innej skali niż obraz 3D — cienie odjeżdżały od ciał
    // tym dalej, im dalej od środka kadru.
    const viewW = Number(target.width) || this.width;
    const viewH = Number(target.height) || this.height;
    uShafts.uSunActive.value = 1;
    uShafts.uShaftGain.value = 1;
    uShafts.uSunWorld.value.set(sun.x, -sun.y);
    uShafts.uCamCenter.value.set(camX, camY);
    // pochylenie kamery (cam.tilt): piksel ekranu sięga w płaszczyźnie gry 1 / cos dalej wzdłuż „góry kadru”
    uShafts.uViewWorldSize.value.set(viewW / zoom1, viewH / zoom1 / Math.cos(cameraTilt(cam1)));
    const roll1 = cameraRoll(cam1);
    uShafts.uViewRot.value.set(Math.cos(roll1), -Math.sin(roll1));
    uShafts.uDiscLenMul.value = Math.max(1, Number(shaftCfg.discLenMul) || 5);
    uShafts.uHullLenMul.value = Math.max(1, Number(shaftCfg.capsuleLenMul) || 3);
    uShafts.uHullSteps.value = Math.max(1, Math.min(HULL_SDF_MAX_STEPS, Number(shaftCfg.hullSteps) || 24));

    const discCount = raysOn ? this._resolveShaftDiscs(sun, camX, camY, zoom1, viewH) : 0;
    uShafts.uDiscCount.value = discCount;
    const discVals = uShafts.uDiscs.value;
    const axisVals = uShafts.uDiscAxis.value;
    const discB = uShafts.uDiscB ? uShafts.uDiscB.value : null;
    const view = this.shaftDiscView;
    const viewAxis = this.shaftDiscViewAxis;
    const discLenMul = uShafts.uDiscLenMul.value;
    const dbb = _hullAabbScratch;
    for (let i = 0; i < discCount; i++) {
      const base = i * 4;
      discVals[i].set(view[base], view[base + 1], view[base + 2], view[base + 3]);
      axisVals[i].set(viewAxis[i * 2], viewAxis[i * 2 + 1], 0, 0);
      if (discB) {
        // A/B: Core3D.shadowDiscAabb = false — pudła „wszędzie” (dawny koszt pętli tarcz)
        if (this.shadowDiscAabb === false) discB[i].set(-1e30, -1e30, 1e30, 1e30);
        else {
          shaftDiscAabb(dbb, 0, view[base], view[base + 1], view[base + 2], viewAxis[i * 2], viewAxis[i * 2 + 1], discLenMul);
          discB[i].set(dbb[0], dbb[1], dbb[2], dbb[3]);
        }
      }
    }

    // Kadłuby: hexShips3D zgłasza od największych i sam staje na budżecie
    // jakości (getShaftHullBudget), min() tylko na wszelki wypadek. Bez
    // tablicy warstw nie ma czego próbkować — pusta tablica czytałaby się
    // jako „wszędzie kadłub” i zaciemniała cały prostokąt statku.
    const hullCount = (raysOn && this.shaftHullTexture)
      ? Math.min(this.shaftHullCount | 0, Math.max(0, Number(shaftCfg.capsuleBudget) || SHAFT_HULL_CAP), SHAFT_HULL_CAP)
      : 0;
    uShafts.uHullCount.value = hullCount;
    uShafts.uHullSdf.value = this.shaftHullTexture || pass.hullSdfPlaceholder;
    const hulls = this.shaftHulls;
    const hullA = uShafts.uHullA.value;
    const hullM = uShafts.uHullM.value;
    const hullC = uShafts.uHullC.value;
    const hullB = uShafts.uHullB ? uShafts.uHullB.value : null;
    const sunW = uShafts.uSunWorld.value;
    const lenMul = Number(uShafts.uHullLenMul.value) || 1;
    const bb = _hullAabbScratch;
    for (let i = 0; i < hullCount; i++) {
      const base = i * HULL_SDF_OCCLUDER_FLOATS;
      hullA[i].set(hulls[base], hulls[base + 1], hulls[base + 2], hulls[base + 3]);
      hullM[i].set(hulls[base + 4], hulls[base + 5], hulls[base + 6], hulls[base + 7]);
      hullC[i].set(hulls[base + 8], hulls[base + 9], hulls[base + 10], hulls[base + 11]);
      if (hullB) {
        // A/B: Core3D.shadowHullAabb = false — pudła „wszędzie” (dawny koszt pętli)
        if (this.shadowHullAabb === false) hullB[i].set(-1e30, -1e30, 1e30, 1e30);
        else {
          hullShadowAabb(bb, 0, hulls, base, sunW.x, sunW.y, lenMul);
          hullB[i].set(bb[0], bb[1], bb[2], bb[3]);
        }
      }
    }

    let ringCount = 0;
    const ringVals = uShafts.uRings.value;
    for (const rec of this.shaftRings.values()) {
      if (!raysOn || ringCount >= SHAFT_RING_CAP) break;
      const ringK = Number.isFinite(rec.k) ? rec.k : 1;
      if (!(rec.r > 0) || !(ringK > 0.001)) continue;
      ringVals[ringCount * 2].set(rec.x, rec.y, rec.r, rec.reach);
      ringVals[ringCount * 2 + 1].set(ringK, 0, 0, 0);
      ringCount++;
    }
    uShafts.uRingCount.value = ringCount;

    // Quad do celu maski (NoBlending, każdy teksel nadpisany — bez czyszczenia);
    // kubełek 'shafts' w lastFrameRenderInfo (harness, PerfHUD).
    const renderer = this.renderer;
    const prevTarget = renderer.getRenderTarget();
    const before = this._renderInfoBefore;
    this._readRenderInfoInto(before);
    const t0 = performance.now();
    renderer.setRenderTarget(target);
    pass.quad.render(renderer);
    renderer.setRenderTarget(prevTarget);
    this._addRenderInfoDelta(pass.bucket, performance.now() - t0, before);
    sunShadowUniforms.uSunShadowMap.value = target.texture;
    sunShadowUniforms.uSunShadowOn.value = 1;
    return true;
  },

  // Jedna klatka: pre-pass halo, fale uderzeniowe, passy sceny do composerTarget,
  // post na kanwę. Kanwę kopiuje do #c drawHexShips3D W TYM SAMYM zadaniu JS
  // (po await kanwa WebGPU bywa już pusta — SPIKE 5). Przed gotowością
  // urządzenia nie robi nic (render() przed init() three rzuca / ostrzega).
  render() {
    if (!this.isInitialized || !this.gpuReady) return;
    const renderer = this.renderer;
    const dbgEnabled = typeof RenderWorld.config.debugRecord === 'function';
    const tRenderTotal0 = performance.now();
    this._gpuTimerGate();

    // Toggles zmieniają się tylko z panelu/presetu — aplikuj przy zmianie,
    // nie co klatkę (w środku jest m.in. traverse całej sceny po światłach).
    if (this._passTogglesDirty) {
      this._applyPassToggles();
      this._passTogglesDirty = false;
    }

    // JEDYNY obchod grafu na klatke (scene.matrixWorldAutoUpdate = false w init).
    // Cale ustawianie transformow konczy sie przed ta linia: updateHexShips3D,
    // updateShields3D, syncProjectiles, EngineVfxSystem i systemy planet/ringu
    // chodza wczesniej w render() z index.html.
    this._syncSceneMatrices();

    const t = this.perfToggles || {};
    const freePerspective = this.isFreePerspectiveCamera();
    // Maska cieni mapuje świat gry 2D na ekran — w wolnej kamerze 3D jej nie ma.
    const raysEnabled = t.shadowShafts !== false && !freePerspective;
    const shaftCfg = this._shaftCfg || resolveShadowShaftsQuality(this.shadowShaftsQuality);

    // Warstwy bez widocznej zawartości (flagi od właścicieli). Wolna kamera lotu
    // nad miastem widzi scenę inaczej niż culling planet — tam rysujemy wszystko.
    const layerActivity = freePerspective
      ? (this.jedenSwiat === true ? (this.layerActivity.shields === false ? LAYERS_JEDEN_SWIAT_BEZ_TARCZ : LAYERS_ALL_ACTIVE_JEDEN_SWIAT) : LAYERS_ALL_ACTIVE)
      : this.layerActivity;

    // Liczniki renderera zerujemy PRZED maską cieni, żeby jej quad trafił do
    // kubełka 'shafts' (pre-pass halo liczy się w 'other').
    this._beginRenderInfo();

    // Klatka efektów GPU (raz na klatkę rAF, przed passami): kroki compute, początek pul,
    // siatka świateł (fxFrame.js). Podzielony ekran: drugi renderSingle nic tu nie robi.
    this._runFxFrame(freePerspective);

    const prevAutoClear = renderer.autoClear;
    const prevClearAlpha = renderer.getClearAlpha();
    const prevClearColor = this._clearColorScratch;
    renderer.getClearColor(prevClearColor);
    // Czyszczenie tylko jawne (renderer.clear) — każdy render() dokłada do celu.
    renderer.autoClear = false;
    renderer.toneMapping = THREE.NoToneMapping;

    // Mapa cienia słońca: per pass (przed ortho i FG, warstwy passa) — w pętli passów niżej.

    // Maska widoczności słońca — PRZED pre-passem halo i passami sceny, bo
    // czytają ją materiały (kadłuby, tło, planety przy ringu, atmosfery).
    const sun = RenderWorld.sun;
    this._renderSunShadowMask(raysEnabled && !!sun, sun, shaftCfg);

    // Pre-pass halo tylko gdy planety są w ogóle renderowane — wcześniej te
    // 2 przejścia sceny wykonywały się ZAWSZE, nawet na ultrafast bez planet.
    // Ani gdy żadne ciało z poświatą nie jest w kadrze (bitwa w próżni): wtedy
    // pomijany jest też quad halo w _scenePasses, więc stary target nie wycieka.
    // Jeden świat (nowa gra): bez poświaty starej gry 2D — atmosferę rysuje powłoka planety w passie gry (atmosferaPlanet.js).
    if (t.planetPass !== false && layerActivity.halo !== false && this.jedenSwiat !== true && this.planetHaloTarget && this.planetHaloPass && this.haloDepthMaskMaterial) {
      this._renderPlanetHaloPrepass();
    }

    // Bloom: siła / promień / próg / skala z bloomConfig.js albo DevVFX.bloom (uniformy węzła).
    if (this.bloomPass && t.bloom !== false) this._applyBloomPassConfig();

    // Źródła gorącego powietrza: producenci (dysze, wybuchy, rakiety, tarcze)
    // tylko dorzucają, render zabiera wszystko, co uzbierało się od poprzedniej
    // klatki, do uniformów „uber” i kasuje licznik PRZY KONSUMPCJI (kasowanie u
    // producenta gubiło źródła z ticku overlaya, który leci już PO tym passie).
    // Mapowanie świat → ekran nie działa w wolnej kamerze 3D — tam bez zakłóceń.
    const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
    const heatEnabled = t.heatHaze !== false && !freePerspective;
    this._updatePostUniforms(heatEnabled, heatEnabled ? this.heatHazeCount : 0, nowSec);
    this.heatHazeCount = 0;

    const tComposer0 = performance.now();

    // Scena → composerTarget (MSAA; rozwiązanie do .texture w ostatnim passie sceny),
    // potem post bez MSAA na kanwę.
    // Kadr = kanwa gry (px CSS) / zoom — jak nakładki 2D; bufor ma pxScale px na px kanwy (opcje grafiki).
    this.syncCamera(this.activeCam1, this._viewCssW(), this._viewCssH());
    // Cień ciał niebieskich 3D (nowa gra — src/3d/slonce/cienCial.js): Słońce i kule względem oka kamery TEGO renderu.
    // (tylko strona z trybem cienia ciał — gra; dema z `jedenSwiat` bez niego)
    if (this.jedenSwiat === true && cienCial3DWlaczony()) aktualizujCienCial(this, sun, freePerspective ? this.cameraPersp : this.cameraOrtho);
    this._updateFogUniforms(freePerspective);
    this._updateSunGlare(freePerspective);
    this._updatePromienieWybuchu(freePerspective);
    this._ulozCialaPoSwiecie(freePerspective);
    renderer.setRenderTarget(this.composerTarget);
    // MSAA rozwiązuje tylko OSTATNI pass sceny tego renderu (_skipIntermediateResolves): composerTarget.texture czyta
    // dopiero post, a wcześniejsze passy trzymają próbki (storeOp store) dla następnych.
    const resolvePass = this._lastScenePass(layerActivity);
    // jeden świat w kamerze pochylonej: tło (perspektywa) czyści kolor i głębię, PIERWSZY pass świata po nim czyści głębię
    // (głębia tła jest z innej kamery), dalej wspólna głębia — kula planety zasłania okręt za nią, ring przed nią itd.
    const jedenSwiatOrtho = this.jedenSwiat === true && !freePerspective;
    // ROZMYCIE RUCHU: klatka z ruchem ponad próg rozdziela pass gry (i FG) na świat i to, co zostaje ostre
    const smugaRuchu = freePerspective && this.rozmycie !== null && this.renderPassOrtho.enabled !== false && RenderWorld.splitScreenMode !== true
      && this.rozmycie.czynne();
    let jsGlebiaCzysta = false;
    for (const pass of this._scenePasses) {
      if (!pass || pass.enabled === false) continue;
      // Pusty pass (planety poza kadrem, zero widocznych tarcz) = zero pracy.
      if (!this._scenePassHasContent(pass, layerActivity)) continue;
      // Zgięcie tła warpa (zadanie 22) nie ma tu passa: w demie gnie się tylko mgławica, a pass tła
      // gry niesie też gwiazdy i dolną część ringu — zgina ją materiał mgławicy (skyBend.js).
      // Mapa cienia słońca przed passami z odbiorcami (łapacze cienia warstw 0 i 2, stacje FG) — z
      // rzucającymi z warstw TEGO passa, jak WebGLShadowMap w bazie (PassShadowNode, zadanie 23).
      // Kamery 3D (free3d): jedna mapa cienia przed ortho z rzucającymi z warstw 0 i 2, bez
      // łapaczy (schowane w syncCamera) — bryły 3D rzucają cień na siebie nawzajem.
      if (freePerspective) {
        if (pass === this.renderPassOrtho) this._requestSunShadowUpdate(t, 1 | (1 << 2) | (1 << SHADOW_WARM_LAYER));
      } else if (pass === this.renderPassOrtho) this._passSunShadow(t, 1 << pass.layer, this.shadowCatcher, false);
      else if (pass === this.renderPassFg) this._passSunShadow(t, (1 << pass.layer) | (1 << SHADOW_WARM_LAYER), this.shadowCatcherFg, true);
      this._resolveSkipTarget = resolvePass !== null && pass !== resolvePass ? this.composerTarget : null;
      if (pass === this.renderPassFg) this._runPoSwiecie();
      if (pass === this.renderPassKilwater) this._runKilwaterPass(pass);
      else if (smugaRuchu && (pass === this.renderPassOrtho || pass === this.renderPassFg)) {
        if (pass === this.renderPassOrtho) this._runSwiatZRozmyciem(pass);
        else this._runOstre(pass);
      } else if (jedenSwiatOrtho) {
        const czysc = !jsGlebiaCzysta && !pass.quad && pass !== this.renderPassBg;
        if (czysc) jsGlebiaCzysta = true;
        this._runScenePass(pass, true, czysc);
      } else this._runScenePass(pass, freePerspective);
    }
    this._resolveSkipTarget = null;
    this._skyCovered = false;
    // Zniekształcenia efektów do „uber”: źródła rzutowane na kamerę tego renderu, warstwa DIST.
    // Kamera 3D: źródła analityczne zniekształceń (fale, gorące powietrze — rzut z góry) wyłączone; warstwa DIST siatek
    // (kierunki z modelViewMatrix — np. opływ hipercruise'u) w jednym świecie nowej gry działa i w perspektywie.
    this._renderFxDistortion(freePerspective || t.fxDistortion === false,
      (freePerspective && this.jedenSwiat !== true) || t.fxDistortion === false);
    // Nakładka czujników (po mgle wojny w „uber”): tylko widok gracza — bez kamer 3D i podzielonego ekranu.
    this._renderOverlayLayer(freePerspective || RenderWorld.splitScreenMode === true);
    renderer.setRenderTarget(null);
    this._renderPost();

    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    this._finalizeRenderInfoBuckets();
    const composerMs = performance.now() - tComposer0;
    const perf = this.lastFramePerf || (this.lastFramePerf = { renderTotalMs: 0, composerMs: 0 });
    perf.renderTotalMs = performance.now() - tRenderTotal0;
    perf.composerMs = composerMs;
    if (dbgEnabled) {
      recordRenderDbg('coreComposerRender', composerMs);
      recordRenderDbg('core3dRenderTotal', perf.renderTotalMs);
    }
    this._publishRendererInfo();
    this._gpuTimerAfterRender();
    // Polecenia klatki do kolejki GPU jednym zgłoszeniem (zbieraczZgloszen.js) — przed odczytem kanwy przez stronę /
    // worker (transferToImageBitmap, drawImage i tak wysyłają odłożone).
    wyslijZgloszenia(ZGLOSZENIE_POWOD.KADR);
  },

  // Pass sceny albo pełnoekranowy quad; pomiar draw calli i czasu CPU do
  // kubełka passa (nazwy kubełków czytają harness i PerfHUD).
  _runScenePass(pass, sharedDepth = false, clearDepthFirst = false) {
    const renderer = this.renderer;
    const before = this._renderInfoBefore;
    this._readRenderInfoInto(before);
    const t0 = performance.now();
    if (pass.quad) {
      pass.quad.render(renderer);
    } else {
      // Czyszczenie przed passem: kolor i głębia (tło) albo sama głębia — kamera z góry: każdy pass rysuje się na
      // poprzednich (tło → planety → świat → FG). Kamery 3D (sharedDepth): jedna kamera perspektywy dla wszystkich
      // passów, więc wspólna głębia daje prawdziwe przesłanianie (statek za planetą / ringiem, ring przed statkiem).
      const clearColor = pass.clearColor === true;
      const clearDepth = clearColor || (pass.clearDepth === true && !sharedDepth) || clearDepthFirst === true;
      if (clearColor) renderer.setClearColor(0x000000, 0.0);
      // CZYSZCZENIE W PASSIE SCENY (2026-10-29, pole asteroid przy 5120 × 1440): loadOp „clear” passa sceny (autoClear na
      // czas jednego render()) zamiast renderer.clear — three r183 robi z clear() OSOBNY pass z własnym zgłoszeniem
      // i rozwiązaniem MSAA całego celu, bez znaczników czasu (3 na klatkę: tło, ortho, FG). Ten sam obraz: ten sam kolor
      // czyszczenia i głębia 1, haki passa niżej nie rysują do celu sceny (piszą bufory albo własne cele). A/B:
      // Core3D.clearInPass = false (dawne passy czyszczenia).
      const inPass = clearDepth && this.clearInPass !== false;
      if (!inPass && clearColor) renderer.clear(true, true, true);
      else if (!inPass && clearDepth) renderer.clear(false, true, false);
      const camera = this.getPassCamera(pass.ortho);
      camera.layers.set(pass.layer);
      const tightDepth = this._passDepthRange(pass, camera);
      const hooks = this._passHooks ? this._passHooks[pass.name] : null;
      if (hooks) for (let i = 0; i < hooks.length; i++) hooks[i](camera, pass);
      // Rulon warpa: pass świata gnie się (hak w materiałach — rulon.js); post i cienie nie.
      RULON.pass.value = 1;
      // Czyszczenie w passie idzie z PIERWSZYM renderem do celu sceny: znaczkiem głębi (addPassDepthStamp) albo sceną.
      let clearNext = inPass;
      const stamps = !sharedDepth && this.depthStamps !== false && this._passStamps && this._stampCoverRuns() ? this._passStamps[pass.name] : null;
      if (stamps && stamps.length) {
        const ortho = this.getPassCamera(true);
        const mask = ortho.layers.mask;
        for (let i = 0; i < stamps.length; i++) {
          const s = stamps[i];
          if (!s || !s.scene || (typeof s.active === 'function' && s.active() !== true)) continue;
          ortho.layers.set(0);
          this._renderPassScene(renderer, s.scene, ortho, clearNext, clearColor);
          clearNext = false;
          this.stampStats.renders++;
        }
        ortho.layers.mask = mask;
      }
      this._renderPassScene(renderer, this.scene, camera, clearNext, clearColor);
      RULON.pass.value = 0;
      this._passDepthRestore(camera, tightDepth);
    }
    this._addRenderInfoDelta(pass.bucket, performance.now() - t0, before);
  },

  // PASS GRY Z ROZMYCIEM RUCHU (src/3d/rozmycie/, reguła `rozmycie-ruchu`; tylko klatka z ruchem ponad próg):
  //  (1) wszystko nieprzezroczyste warstw 0 i 2 oraz przezroczyste oznaczone jako świat (`userData.rozmycieZeSwiatem` na
  //      obiekcie albo grupie), z ROZWIĄZANIEM MSAA,
  //  (2) kernele rozmycia (obraz i głębia świata) i nakładka do celu sceny — alfa bez zmian (znaczniki Słońca),
  //  (3) reszta przezroczystych: strugi, broń, iskry, pył, powłoki atmosfer — ostre, z testem tej samej głębi.
  // Kolejność w obrębie list three bez zmian; tarcze (własny pass) i przezroczyste FG idą po nakładce jak zawsze.
  _runSwiatZRozmyciem(pass) {
    const renderer = this.renderer, before = this._renderInfoBefore;
    this._readRenderInfoInto(before);
    const t0 = performance.now();
    const camera = this.getPassCamera(pass.ortho), maska = camera.layers.mask, skip = this._resolveSkipTarget;
    const fg = this.renderPassFg.enabled !== false;
    this._passDepthRange(pass, camera);
    this._hakiPassa(pass, camera);
    if (fg) this._hakiPassa(this.renderPassFg, camera);
    const swiat = this._rysujSwiat || (this._rysujSwiat = (o, s, c, g, m, gr, l, cl, id) => {
      if (m.transparent !== true || this._zeSwiata(o)) renderer.renderObject(o, s, c, g, m, gr, l, cl, id);
    });
    camera.layers.set(pass.layer);
    if (fg) camera.layers.enable(this.renderPassFg.layer);
    RULON.pass.value = 1;
    renderer.setRenderObjectFunction(swiat);
    try {
      this._resolveSkipTarget = null;
      renderer.render(this.scene, camera);
    } finally {
      renderer.setRenderObjectFunction(null);
      RULON.pass.value = 0;
      camera.layers.mask = maska;
      this._resolveSkipTarget = skip;
    }
    this._addRenderInfoDelta(pass.bucket, performance.now() - t0, before);
    this._readRenderInfoInto(before);
    const t1 = performance.now();
    this.rozmycie.policz(renderer, camera, this.composerTarget.width, this.composerTarget.height);
    this._resolveSkipTarget = this.composerTarget;
    this.rozmycie.naloz(renderer);
    this._resolveSkipTarget = skip;
    this._addRenderInfoDelta('post', performance.now() - t1, before);
    this._runOstre(pass);
  },
  // Przezroczyste passa poza tymi ze świata (te są już pod rozmyciem).
  _runOstre(pass) {
    const renderer = this.renderer, before = this._renderInfoBefore;
    this._readRenderInfoInto(before);
    const t0 = performance.now();
    const camera = this.getPassCamera(pass.ortho), maska = camera.layers.mask;
    const ostre = this._rysujOstre || (this._rysujOstre = (o, s, c, g, m, gr, l, cl, id) => {
      if (!this._zeSwiata(o)) renderer.renderObject(o, s, c, g, m, gr, l, cl, id);
    });
    camera.layers.set(pass.layer);
    RULON.pass.value = 1;
    renderer.opaque = false;
    renderer.setRenderObjectFunction(ostre);
    try { renderer.render(this.scene, camera); } finally {
      renderer.setRenderObjectFunction(null);
      renderer.opaque = true;
      RULON.pass.value = 0;
      camera.layers.mask = maska;
    }
    this._addRenderInfoDelta(pass.bucket, performance.now() - t0, before);
  },
  _hakiPassa(pass, camera) {
    const hooks = this._passHooks ? this._passHooks[pass.name] : null;
    if (hooks) for (let i = 0; i < hooks.length; i++) hooks[i](camera, pass);
  },
  // Przezroczysta rzecz ze świata (smuży się z nim): znacznik na obiekcie albo przodku; pamięć na obiekt.
  _zeSwiata(o) {
    let v = this._pamiecZeSwiata.get(o);
    if (v === undefined) {
      v = false;
      for (let p = o; p; p = p.parent) if (p.userData?.rozmycieZeSwiatem === true) { v = true; break; }
      this._pamiecZeSwiata.set(o, v);
    }
    return v;
  },

  // PASS KILWATERA (src/3d/warp/kilwater/, 2026-12-08 — wdrożenie dema `dema/warp-kilwater-gemini`): tafla przestrzeni łamie
  // tło pod sobą (refrakcja z rozszczepieniem barw ×0,84 / ×1 / ×1,18 przesunięcia — do 6,5% kadru; warstwa DIST ma sufit
  // aberracji 2,5 px i próbkuje gotową scenę z kadłubami, więc ciągnęłaby kadłub w tło i przesuwała światło grzbietów).
  // Trzy kroki w celu sceny, kamerą ortho: (1) dolne strugi (KILWATER_UNDER_LAYER) Z ROZWIĄZANIEM MSAA — po nim
  // composerTarget.texture ma tło pod taflą (wcześniejsze passy trzymały próbki w celu MSAA — _skipIntermediateResolves);
  // (2) kopia rozwiązanego celu do `kilwaterBackdrop` (copyTextureToTexture — zgłoszenie odkłada zbieracz w kolejności
  // po passach, które je napisały); (3) tafla (KILWATER_PLANE_LAYER) próbkuje kopię, rozwiązanie jak każdego passa
  // (_resolveSkipTarget z pętli). Koszt tylko w klatkach ze zgłoszeniem (skok gracza): jedno rozwiązanie MSAA i jedna kopia
  // celu. Bez głębi (strugi i tafla jej nie testują ani nie piszą; pass gry czyści ją dalej sam).
  _runKilwaterPass(pass) {
    const renderer = this.renderer;
    const target = this.composerTarget;
    const backdrop = this.kilwaterBackdrop;
    const before = this._renderInfoBefore;
    this._readRenderInfoInto(before);
    const t0 = performance.now();
    const camera = this.getPassCamera(true);
    const prevMask = camera.layers.mask;
    const skip = this._resolveSkipTarget;
    const hooks = this._passHooks ? this._passHooks[pass.name] : null;
    if (hooks) for (let i = 0; i < hooks.length; i++) hooks[i](camera, pass);
    RULON.pass.value = 1;
    try {
      this._resolveSkipTarget = null;
      camera.layers.set(KILWATER_UNDER_LAYER);
      renderer.render(this.scene, camera);
      if (backdrop && target && backdrop.width === target.width && backdrop.height === target.height) {
        // tekstura tła powstaje przy pierwszym wiązaniu (rysunek tafli — po kopii) albo przy resize z gotowym GPU
        if (!renderer.backend.get(backdrop.texture).texture) renderer.initRenderTarget(backdrop);
        renderer.copyTextureToTexture(target.texture, backdrop.texture);
        this.kilwaterStats.copies++;
      }
      this._resolveSkipTarget = skip;
      camera.layers.set(KILWATER_PLANE_LAYER);
      renderer.render(this.scene, camera);
      this.kilwaterStats.passes++;
    } finally {
      RULON.pass.value = 0;
      this._resolveSkipTarget = skip;
      camera.layers.mask = prevMask;
    }
    this._addRenderInfoDelta(pass.bucket, performance.now() - t0, before);
  },
  kilwaterStats: { passes: 0, copies: 0 },

  // GŁĘBIA PASSA (ORTHO_GAME_NEAR; src/3d/ships3d/modelSlabDepth.js): passy gry z kamerą ortho (`ortho`, `tarcze` — tarcze
  // testują głębię passa ortho, więc ten sam zakres) rysują z near przysuniętym do płaszczyzny gry, a materiały warstwy
  // głębi modeli dostają głębię płaszczyzny z = 0 i jej przyrost na jednostkę z (liczone tu w double). Zmienia się tylko
  // wiersz z macierzy rzutu (ścięcie pochylenia go nie rusza) — kadr, promienie i culling w płaszczyźnie bez zmian.
  // Zwraca true, gdy near został przysunięty (do _passDepthRestore).
  _passDepthRange(pass, camera) {
    // jeden świat: wszystkie passy świata dzielą głębię — ten sam zakres (near = 1) w każdym passie
    if (camera !== this.cameraOrtho || camera.isOrthographicCamera !== true || this.jedenSwiat === true) {
      setModelSlabDepthPlane(0, 0, false);
      return false;
    }
    const game = pass === this.renderPassOrtho || pass === this.renderPassShields;
    const near = game && this.gameDepthNear !== false && Number.isFinite(this._orthoGameNear) ? this._orthoGameNear : ORTHO_NEAR;
    const tight = near !== camera.near;
    if (tight) this._setOrthoNear(camera, near);
    if (this.slabDepthExact !== false) {
      orthoDepthPlane(camera, _slabPlane);
      setModelSlabDepthPlane(_slabPlane.d0, _slabPlane.dz, true);
    } else setModelSlabDepthPlane(0, 0, false);
    return tight;
  },
  _passDepthRestore(camera, tight) {
    if (tight) this._setOrthoNear(camera, ORTHO_NEAR);
    setModelSlabDepthPlane(0, 0, false);
  },
  _setOrthoNear(camera, near) {
    camera.near = near;
    camera.updateProjectionMatrix();
    if (this._orthoTiltNow) tiltProjection(camera, this._orthoTiltNow, this._orthoCamZ);
  },

  // Render sceny passa do celu sceny; clear — z czyszczeniem w tym samym passie GPU (loadOp clear: kolor przy clearColor,
  // głębia zawsze) przez autoClear na czas jednego render() — stan renderera wraca także przy błędzie.
  _renderPassScene(renderer, scene, camera, clear, clearColor) {
    if (!clear) {
      renderer.render(scene, camera);
      return;
    }
    renderCzyszczac(renderer, scene, camera, clearColor, true, clearColor);
  },

  // ZNACZEK GŁĘBI PRZED PASSEM SCENY (2026-10-29, pole asteroid przy 5120 × 1440): obiekty rysowane tylko do GŁĘBI celu
  // sceny przed renderem passa `passName` (w tym samym celu, kamerą passa gry — ortho, warstwa 0 sceny znaczka), np.
  // skały pasa gry z głębią 0 przed passem tła (asteroidBelt.js _createPlayStamp): rzeczy passa z testem głębi (skały tła,
  // płaty mgły, zasłona) nie liczą fragmentów pod nimi. WARUNEK WŁAŚCICIELA: znaczek leży ŚCIŚLE wewnątrz pokrycia czegoś
  // nieprzezroczystego, co pass gry rysuje później z zapisem koloru (inaczej obraz się zmienia). stamp = { scene (własna
  // scena bez świateł, materiały colorWrite = false), active() → true, gdy rysować w tym renderze }; rozgrzewka:
  // Core3D.prewarmPass(scene, 0, { ortho: true }). Bez znaczków w kamerach 3D (wspólna głębia passów) i gdy pass gry nie
  // rysuje w tym renderze (_stampCoverRuns). Czyszczenie celu w passie idzie ze znaczkiem (pierwszy render passa). A/B:
  // Core3D.depthStamps = false. Licznik: Core3D.stampStats.
  _passStamps: null,
  depthStamps: true,
  stampStats: { renders: 0 },
  // Znaczek zasłania pass GRY (ortho — skała gry rysowana później z zapisem koloru). Pass gry wyłączony w tym renderze
  // (perfToggles.orthoPass = false → renderPassOrtho.enabled = false, _applyPassToggles na starcie render()) — bez
  // znaczków: inaczej pod niewidocznymi skałami gry w tle zostają czarne dziury (przegląd 2026-10-29).
  _stampCoverRuns() {
    const p = this.renderPassOrtho;
    return !!p && p.enabled !== false && this.perfToggles?.orthoPass !== false;
  },
  addPassDepthStamp(passName, stamp) {
    if (!stamp || !stamp.scene) return;
    const map = this._passStamps || (this._passStamps = {});
    const list = map[passName] || (map[passName] = []);
    if (!list.includes(stamp)) list.push(stamp);
  },
  removePassDepthStamp(passName, stamp) {
    const list = this._passStamps?.[passName];
    if (!list) return;
    const i = list.indexOf(stamp);
    if (i >= 0) list.splice(i, 1);
  },

  // Uniformy „uber” przed postem: źródła gorącego powietrza (≤ 24, dane z
  // pushHeatHazeWorld), uHeatOn = perfToggles.heatHaze (dawny define HEAT_HAZE),
  // zegar szumu, aspekt ekranu. nowSec niepodany = zegar bez zmian (tło menu).
  _updatePostUniforms(heatOn, sourceCount, nowSec) {
    const u = this._postUniforms;
    if (!u) return;
    const count = Math.max(0, Math.min(sourceCount | 0, this.heatHazeMaxSources | 0, MAX_HEAT_HAZE_SOURCES));
    u.uHeatOn.value = heatOn ? 1 : 0;
    u.uSourceCount.value = count;
    u.uGlobalStrength.value = 1.0;
    // Zawinięty zegar szumu: przy uTime·9,9 po godzinie gry hash tracił precyzję
    // float32 (kanciasty szum). Skok wzoru co 10 min jest niewidoczny.
    if (Number.isFinite(nowSec)) u.uTime.value = nowSec % 600;
    u.uAspect.value = this.width / Math.max(1, this.height);
    // Kamera pochylona: cos pochylenia kamery źródeł (x) i odwrotność (y) — stożek / koło na płaszczyźnie gry; bez źródeł
    // i z góry (1, 1) — mnożenie przez dokładne 1,0.
    const heatTiltCos = count > 0 && this.heatHazeTiltCos > 0 && this.heatHazeTiltCos < 1 ? this.heatHazeTiltCos : 1;
    if (u.uHeatTilt) u.uHeatTilt.value.set(heatTiltCos, 1 / heatTiltCos);
    // Mgła wojny: domyślnie wyłączona (tło menu); render() włącza ją po syncCamera (_updateFogUniforms).
    if (u.uFogOn) u.uFogOn.value = 0;
    // Blask Słońca: domyślnie wyłączony (tło menu, renderSingle); render() włącza go po syncCamera (_updateSunGlare).
    if (this._blask) { this._blask.uBlask.value.w = 0; this._blask.uBlaskKolor.value.w = 0; this._blask.uSondaOn.value = 0; this._blask.uBlaskTarcza.value = 0; }
    if (this._blask?.smugi) { this._blask.smugi.uSila.value.x = 0; this._blask.smugi.uSila.value.z = 0; }
    if (this._blask?.promienie) { this._blask.uPrzesWybuchu.value = 0; this._blask.promienie.uSila.value.z = 0; }
    this._sondaDue = false;
    this._smugiDue = false;
    this._promienieDue = false;
    if (count > 0 && this.heatHazeSources && this.heatHazeDirs) {
      const dst = u.uHeatSources.value;
      const dstDirs = u.uHeatDirs.value;
      const src = this.heatHazeSources;
      const srcDirs = this.heatHazeDirs;
      for (let i = 0; i < count; i++) {
        const base = i * 4;
        dst[i].set(src[base], src[base + 1], src[base + 2], src[base + 3]);
        dstDirs[i].set(srcDirs[i * 2], srcDirs[i * 2 + 1]);
      }
    }
    // Kafle źródeł (postGry.js — heatHazeTileMask): „uber” przegląda źródła tylko w kaflach 32 × 32 px, których źródło
    // może sięgać (dawniej ≤ 24 źródła dla każdego piksela). Wysyłka: zakres użytych kafli. A/B: Core3D.heatHazeTiles = false.
    const grid = u.uHeatTileGrid, tiles = u.uHeatTiles;
    if (grid && tiles) {
      let n = 0;
      const target = this.composerTarget;
      if (heatOn && count > 0 && this.heatHazeTiles !== false && target && this.heatHazeSources && this.heatHazeDirs) {
        const W = target.width, H = target.height;
        n = heatHazeTileMask(tiles.value.array, this.heatHazeSources, this.heatHazeDirs, count, u.uAspect.value, W, H, heatTiltCos);
        if (n > 0) {
          grid.value.set(Math.ceil(W / HEAT_TILE_PX), Math.ceil(H / HEAT_TILE_PX), 1, 0);
          zbierzZakres(tiles.value, 0, n);
        }
      }
      if (!(n > 0)) grid.value.z = 0;
    }
  },

  // BLASK NOWEGO SŁOŃCA do „uber” (po syncCamera — kamera TEGO renderu): tylko nowa gra (jedenSwiat, perspektywa),
  // Słońce nowe zgłoszone w tej klatce (slonceNowe.on). Rzut z KĄTÓW (`rzutTarczy`, slonceWybory.js): środek w pół
  // wysokości kadru (y w górę — jak p w „uber”), promień = odstęp do prawdziwego najbliższego brzegu (duża tarcza ze
  // środkiem daleko poza kadrem wchodzi brzegiem), wygaszenie z odstępu tego brzegu od kadru; siła z `silaBlasku`
  // (rozmiar kątowy, poziom z przełącznika); widoczność dokłada GPU (sonda w passie compute bloomu, wygładzenie τ).
  // Brzeg za płaszczyzną boczną kamery albo daleko za kadrem — blask 0 i bez sondy (sonda trzyma ostatnią wartość).
  _updateSunGlare(freePerspective) {
    const B = this._blask;
    const s = this.slonceNowe;
    if (!B || !s || s.on !== true || this.jedenSwiat !== true || !freePerspective || SLONCE_STAN.bezBlasku === true) return;
    const cp = this.cameraPersp;
    const e = cp.matrixWorld.elements;
    const vx = s.x - e[12], vy = s.y - e[13], vz = s.z - e[14];
    const przod = -(vx * e[8] + vy * e[9] + vz * e[10]);
    const st = this.slonceStats;
    st.klatki++;
    st.sila = 0; st.welon = 0;
    const th = Math.tan(cp.fov * Math.PI / 360);
    const aspekt = cp.aspect > 0 ? cp.aspect : this.width / Math.max(1, this.height);
    const r = rzutTarczy(vx * e[0] + vy * e[1] + vz * e[2], vx * e[4] + vy * e[5] + vz * e[6], przod, s.kat, th, aspekt, this._rzutTarczy);
    const x = r.x, y = r.y, R = r.R, kraw = r.kraw;
    st.x = x; st.y = y; st.R = R;
    if (!(kraw > 0)) return;
    const o = silaBlasku(s.katPrawdziwy, 1, SLONCE_STAN.blask, kraw, this._blaskOut);
    const b = s.barwa;
    B.uBlask.value.set(x, y, R, o.blask);
    B.uBlaskSkala.value = Math.tan(Math.min(1.45, s.kat)) / th;
    B.uBlaskKolor.value.set(b[0], b[1], b[2], o.welon);
    B.uBlaskTarcza.value = s.poKrzywej || 0;
    st.sila = o.blask; st.welon = o.welon;
    // sonda: środek i promień w UV tekstury sceny (v od góry), radiancja tarczy w scenie, wygładzenie klatki
    const teraz = this.frameNowMs();
    const dt = this._sondaT >= 0 ? Math.min(0.25, Math.max(0, (teraz - this._sondaT) / 1000)) : 1;
    this._sondaT = teraz;
    B.uSonda.value.set(x / aspekt * 0.5 + 0.5, 0.5 - y * 0.5, R / aspekt * 0.5, R * 0.5);
    B.uSondaRad.value.set(s.rad[0], s.rad[1], s.rad[2], 1 - Math.exp(-dt / SLONCE_TUNE.sondaTau));
    B.uSondaOn.value = 1;
    this._sondaDue = true;
    // SMUGI (smugiSlonca.js): kierunek do środka Słońca w osiach kamery (prawo, góra, przód), promień kątowy rysowanej
    // tarczy, kąt piksela sceny; siła z przełącznika, wygaszenia za kadrem i rozmiaru tarczy; kształt (zasięg snopów
    // i klinów) z promienia rzutu
    const S = B.smugi;
    if (!S) return;
    const so = silaSmug(SLONCE_STAN.smugi, R, kraw, this._smugiOut);
    if (!(so.jasne > 0 || so.ciemne > 0) || !this.composerTarget) return;
    const ks = ksztaltSmug(R, this._smugiKsztalt);
    // z = 1: w poprzednim renderze smugi nie szły — stan smug bez wygładzania (bez zjawy snopów po przełączeniu)
    S.uPar.value.set(th, aspekt, this._smugiPoprz ? 0 : 1, 2 * th / Math.max(1, this.composerTarget.height));
    S.uSila.value.set(so.jasne, so.ciemne, 1, Number(this.smugiPodglad) || 0);
    S.uKsztalt.value.set(0, ks.kliny, 0, 0);
    const ss = this.smugiStats;
    ss.klatki++; ss.jasne = so.jasne; ss.ciemne = so.ciemne; ss.kliny = ks.kliny;
    this._smugiDue = true;
  },

  // PROMIENIE WYBUCHU REAKTORA (po syncCamera): zgłoszenie modułu wybuchu (`promienieWybuchu`) rzutowane na kamerę tego
  // renderu. Zgłoszone = jego kwad przesuwa alfę w passie gry, więc czytelnicy znaczników Słońca muszą to odjąć — także
  // wtedy, gdy samych promieni nie widać (źródło za kadrem).
  _updatePromienieWybuchu(freePerspective) {
    const B = this._blask, S = B?.promienie, r = this.promienieWybuchu;
    if (!S || !r || r.on !== true || !freePerspective || !this.composerTarget) return;
    B.uPrzesWybuchu.value = PRZESUNIECIE_WYBUCHU;
    const cp = this.cameraPersp, e = cp.matrixWorld.elements;
    const vx = r.x - e[12], vy = r.y - e[13], vz = r.z - e[14];
    const aspekt = cp.aspect > 0 ? cp.aspect : this.width / Math.max(1, this.height);
    const q = rzutZrodla(vx * e[0] + vy * e[1] + vz * e[2], vx * e[4] + vy * e[5] + vz * e[6], -(vx * e[8] + vy * e[9] + vz * e[10]), r.L, r.R, Math.tan(cp.fov * Math.PI / 360), aspekt, this._rzutPromieni);
    const jasne = r.jasne * q.kraw, ciemne = r.ciemne * q.kraw, st = this.promienieStats;
    st.klatki++; st.jasne = jasne; st.kraw = q.kraw;
    if (!(jasne > 1e-3 || ciemne > 1e-3)) return;
    S.uZr.value.set(q.x, q.y, q.R, Math.max(0.5, Math.log(Math.max(1.6, PROMIENIE_TUNE.koniec * q.l / q.R))));
    S.uPar.value.set(aspekt, q.l, r.zasieg, 0);
    S.uSila.value.set(jasne, ciemne, 1, Number(this.promieniePodglad) || 0);
    S.uBarwa.value.set(r.barwa[0], r.barwa[1], r.barwa[2], Math.max(1e-3, r.ref));
    S.uZal.value.set(r.zal[0], r.zal[1], r.zal[2], r.zal[3]);
    S.uZal2.value.set(r.zal[4], 0, 0, 0);
    this._promienieDue = true;
  },


  /** Mgła wojny: świat mgły gry (createFogWorld z src/3d/fog/fogOfWarView.js) albo null — bez mgły. */
  setFogOfWar(world) {
    this.fogOfWar = world || null;
  },

  // Mgła wojny do „uber”: koła wzroku i sygnatury rzutowane na kamerę TEGO renderu (po syncCamera — kamera
  // z góry: środek kadru i zoom; kamery 3D: oko nad płaszczyzną gry i odwrotność rzutu bez przesunięcia).
  _updateFogUniforms(freePerspective) {
    const u = this._postUniforms;
    if (!u || !u.uFogOn) return;
    const cam = this.activeCam1;
    const world = this.fogOfWar;
    if (!world || !world.on || !cam || !this.composerTarget) {
      u.uFogOn.value = 0;
      if (u.uFogCacheOn) u.uFogCacheOn.value = 0;
      this._fogKernelDue = null;
      return;
    }
    const v = _fogView;
    v.bufW = this.composerTarget.width;
    v.bufH = this.composerTarget.height;
    if (freePerspective) {
      const cp = this.cameraPersp;
      v.persp = true;
      v.refX = cp.position.x;
      v.refY = -cp.position.y;
      v.zoom = 1;
      v.camZ = cp.position.z;
      _fogRot.copy(cp.matrixWorld).setPosition(0, 0, 0);
      v.inv.multiplyMatrices(_fogRot, cp.projectionMatrixInverse);
    } else {
      v.persp = false;
      v.refX = Number(cam.x) || 0;
      v.refY = Number(cam.y) || 0;
      v.zoom = this.viewZoom(cam);   // px bufora na j. świata
      v.roll = cameraRoll(cam);      // obrót kadru (viewRoll.js)
      v.tilt = cameraTilt(cam);      // pochylenie kamery (prototyp `?izo=`)
    }
    packFogView(u, world, v);
    // Pamięć szumu: kamera z góry bez rulonu (punkt świata piksela = px / zoom w prostym kadrze) i zoom, przy którym
    // oczko szumu ma dość tekseli; kamery 3D, rulon i bardzo daleki zoom — szum na piksel w „uber”. A/B:
    // Core3D.fogNoiseCache = false.
    const cache = this._fogCache;
    // Pochylona kamera (`?izo=`) — szum na piksel (pamięć liczy kratkę px / zoom bez pochylenia).
    const useCache = !!cache && u.uFogOn.value === 1 && !v.persp && !v.tilt && !rulonActive() && this.fogNoiseCache !== false &&
      v.zoom >= FOG_CACHE_MIN_ZOOM;
    if (u.uFogCacheOn) u.uFogCacheOn.value = useCache ? 1 : 0;
    // kernel idzie w passie compute bloomu tuż przed „uber” (_renderPost) — jedno zgłoszenie do kolejki mniej
    this._fogKernelDue = useCache ? cache.prepare(this.renderer, v.bufW, v.bufH) : null;
  },

  // Post na kanwę (bieżący cel = null): bloom (gdy włączony — jeden pass compute, bloomCompute.js,
  // kubełek 'bloom' przez haki) i „uber” (kubełek 'post').
  _renderPost() {
    const bezBloomu = this.perfToggles?.bloom === false && !!this._postBezBloomu;
    // Pamięć szumu mgły wojny tego renderu (_updateFogUniforms): w passie compute bloomu, bez bloomu — sama.
    const fogKernel = this._fogKernelDue || null;
    this._fogKernelDue = null;
    // Sonda zasłonięcia Słońca (_updateSunGlare) — w tym samym passie compute, po pamięci szumu.
    const extra = this._extraKernels;
    extra.length = 0;
    if (fogKernel) extra.push(fogKernel);
    if (this._sondaDue && this._blask?.kernel) { extra.push(this._blask.kernel); this.slonceStats.sonda++; }
    this._sondaDue = false;
    // Smugi Słońca (_updateSunGlare): maska biegunowa, suma narastająca, stan
    if (this._smugiDue && this._blask?.smugi && this.composerTarget) {
      const k = this._blask.smugi.przygotuj(this.composerTarget.width, this.composerTarget.height);
      for (let i = 0; i < k.length; i++) extra.push(k[i]);
    }
    // AGENT: podzielony ekran / drugi renderSingle w klatce — każdy render liczy stan smug (jak sonda) i miesza go
    // z poprzednim; przy dwóch widokach ze Słońcem stan jest wspólny (niskie ryzyko: gra nowa nie ma podzielonego ekranu).
    this._smugiPoprz = this._smugiDue && !!this._blask?.smugi;
    this._smugiDue = false;
    if (this._promienieDue) {
      const k = this._blask.promienie.kernele;
      for (let i = 0; i < k.length; i++) extra.push(k[i]);
      this.promienieStats.kernele += k.length;
      this._promienieDue = false;
    }
    if (!bezBloomu && this.bloomPass) this.bloomPass.render(this.renderer, extra);
    else if (extra.length) this.renderer.compute(extra);
    const before = this._renderInfoBefore;
    this._readRenderInfoInto(before);
    const post = bezBloomu ? this._postBezBloomu : this._post;
    const t0 = performance.now();
    post.render();
    this._addRenderInfoDelta('post', performance.now() - t0, before);
  },

  // Klatka efektów GPU (fxFrame.js) — raz na klatkę rAF, kamera gracza 1 (w podzielonym ekranie
  // siatka świateł obejmuje też kadr gracza 2: window.camera2). Pomiar w fxStats.
  _runFxFrame(freePerspective) {
    const fx = this.fx;
    if (!fx || !this.composerTarget) return;
    const split = !!RenderWorld.splitScreenMode;
    const cam2 = split && !freePerspective ? (RenderWorld.camera2 || null) : null;
    // Kadr siatki świateł w j. świata: kanwa (px CSS) / zoom.
    fx.frame(this.renderer, this.activeCam1, cam2, this._viewCssW(), this._viewCssH(), !!freePerspective, this.frameNowMs(), this.fxFrameKey);
  },

  // Zegar klatki efektów [ms] (Core3D.fx, WeaponFx z bankiem Fx3D, kadłuby, odłamki): `fxNowMs` z zewnątrz (worker —
  // znacznik rAF strony z migawki, HEAD.WALL), inaczej znacznik rAF pętli gry strony (RenderWorld.frameNowMs), poza
  // pętlą — performance.now() (pod harnessem wszystkie trzy to ten sam czas wirtualny). Odczyt performance.now() w
  // chwili rysowania szedł po fizyce strony: przy 240 Hz klatka z krokiem 60 Hz „trwała” dla efektów o czas kroku
  // dłużej, następna krócej — cząstki, błyski i dym szarpały co 4. klatkę, a kadłuby (czas z rAF) jechały płynnie.
  frameNowMs() {
    if (Number.isFinite(this.fxNowMs)) return this.fxNowMs;
    const t = RenderWorld.frameNowMs;
    return Number.isFinite(t) ? t : performance.now();
  },

  // Na każdy render: źródła zniekształceń rzutowane na kamerę tego renderu (blok „uber”) i warstwa
  // DIST (FX_DISTORT_LAYER, kamera ortho) do distortionTarget — tylko gdy właściciel zgłosił w tej
  // klatce zawartość (setDistortLayerActive), inaczej „uber” jej nie próbkuje (uDistLayerOn = 0).
  _renderFxDistortion(off, layerOff = off) {
    const fx = this.fx;
    const u = this._postUniforms;
    if (!fx || !u || !this.composerTarget) return;
    const w = this.composerTarget.width;
    const h = this.composerTarget.height;
    fx.commitDistortion(this.activeCam1, w, h, off, this.renderer?.info?.frame ?? 0, this.pxScale || 1);
    // Przygaszenie od efektów (implozja Supernowej, fx.post — gałąź efektów „uber”).
    if (u.uFxExposure) u.uFxExposure.value = off ? 1 : (Number(fx.post?.exposure) || 1);
    const target = this.distortionTarget;
    const layerOn = !layerOff && fx.distortLayerActive === true && !!target;
    fx.stats.distortLayer = layerOn;
    u.uDistLayerOn.value = layerOn ? 1 : 0;
    if (!layerOn) return;
    const renderer = this.renderer;
    const prevTarget = renderer.getRenderTarget();
    const before = this._renderInfoBefore;
    this._readRenderInfoInto(before);
    const t0 = performance.now();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0.0);
    // kolor czyszczony w passie warstwy (czyszczenieWPassie.js — bez osobnego passu clear z rozwiązaniem MSAA celu),
    // głębia jak dawniej bez czyszczenia; A/B: CZYSZCZENIE_AB.pomocnicze = false
    const inPass = CZYSZCZENIE_AB.pomocnicze !== false;
    if (!inPass) renderer.clear(true, false, false);
    const camera = this.getPassCamera(true);
    const prevMask = camera.layers.mask;
    camera.layers.set(FX_DISTORT_LAYER);
    RULON.pass.value = 1;
    if (inPass) renderCzyszczac(renderer, this.scene, camera, true, false, false);
    else renderer.render(this.scene, camera);
    RULON.pass.value = 0;
    camera.layers.mask = prevMask;
    renderer.setRenderTarget(prevTarget);
    this._addRenderInfoDelta('ortho', performance.now() - t0, before);
  },

  // Warstwa NAKŁADKI (FX_OVERLAY_LAYER, kamera ortho) do overlayTarget — tylko gdy właściciel zgłosił w tej klatce
  // zawartość (setOverlayLayerActive, z kroku Core3D.fx), inaczej „uber” jej nie czyta (uOverlayLayerOn = 0).
  // Cel czyszczony do (0, 0, 0, 0) w passie warstwy; materiały piszą premultiplied rgb i alfę pokrycia.
  _renderOverlayLayer(off) {
    const fx = this.fx;
    const u = this._postUniforms;
    if (!u || !u.uOverlayLayerOn) return;
    const target = this.overlayTarget;
    const layerOn = !off && !!fx && fx.overlayLayerActive === true && !!target;
    if (fx) fx.stats.overlayLayer = layerOn;
    u.uOverlayLayerOn.value = layerOn ? 1 : 0;
    if (!layerOn) return;
    this._pelnyCel(target);
    const renderer = this.renderer;
    const prevTarget = renderer.getRenderTarget();
    const before = this._renderInfoBefore;
    this._readRenderInfoInto(before);
    const t0 = performance.now();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0.0);
    const inPass = CZYSZCZENIE_AB.pomocnicze !== false;
    if (!inPass) renderer.clear(true, false, false);
    const camera = this.getPassCamera(true);
    const prevMask = camera.layers.mask;
    camera.layers.set(FX_OVERLAY_LAYER);
    if (inPass) renderCzyszczac(renderer, this.scene, camera, true, false, false);
    else renderer.render(this.scene, camera);
    camera.layers.mask = prevMask;
    renderer.setRenderTarget(prevTarget);
    this._addRenderInfoDelta('ortho', performance.now() - t0, before);
  },

  // Halo planet: głębia planet (warstwa 3, bez koloru) + poświaty (warstwa 5)
  // do planetHaloTarget; quad halo w passach sceny dokłada je addytywnie.
  _renderPlanetHaloPrepass() {
    const renderer = this.renderer;
    const scene = this.scene;
    // pochylona kamera (`?izo=`): planety i poświaty kamerą gry — jak ich passy
    const camera = this.tiltPasses ? this.cameraOrtho : this.cameraPersp;
    const target = this.planetHaloTarget;
    const prevOverrideMaterial = scene.overrideMaterial;
    const prevPerspLayerMask = camera.layers.mask;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0.0);
    renderer.clear(true, true, true);
    this.syncCamera(this.activeCam1, this._viewCssW(), this._viewCssH());

    scene.overrideMaterial = this.haloDepthMaskMaterial;
    camera.layers.set(PLANET_RENDER_LAYER);
    RULON.pass.value = 1;
    renderer.render(scene, camera);

    scene.overrideMaterial = prevOverrideMaterial;
    camera.layers.set(PLANET_HALO_RENDER_LAYER);
    renderer.render(scene, camera);
    RULON.pass.value = 0;

    camera.layers.mask = prevPerspLayerMask;
  },

  _publishRendererInfo() {
    if (typeof window === 'undefined') return;
    // Expose renderer info for perf debugging — read with window.__rendererInfo
    const info = this.lastFrameRenderInfo?.total;
    const out = this._rendererInfoOut;
    out.calls = info ? info.calls : 0;
    out.triangles = info ? info.triangles : 0;
    out.points = info ? info.points : 0;
    out.lines = info ? info.lines : 0;
    out.passes = this.lastFrameRenderInfo;
    window.__rendererInfo = out;
  },

  // Podzielony ekran NIE jest jednym renderem: drawHexShips3D woła renderSingle
  // dla każdej kamery i kopiuje wycinki (clear() w WebGPU ignoruje nożyczki —
  // SPIKE 13; dawna ścieżka „split w jednym renderze” usunięta w porcie).
  renderSingle(gameCamera = null) {
    if (!this.isInitialized) return;
    const dbgEnabled = typeof RenderWorld.config.debugRecord === 'function';
    const tCall0 = dbgEnabled ? performance.now() : 0;
    const prevCam1 = this.activeCam1;
    const prevCam2 = this.activeCam2;
    if (gameCamera) this.activeCam1 = gameCamera;
    this.activeCam2 = null;
    this.render();
    this.activeCam1 = prevCam1;
    this.activeCam2 = prevCam2;
    if (dbgEnabled) recordRenderDbg('coreRenderCall', performance.now() - tCall0);
  },

  // Tło menu głównego (menuBackdrop3D.js): ta sama scena, renderer i post co
  // gra (bloom z bloomConfig.js, ACES gry + sRGB), ale tylko warstwa
  // MENU_BACKDROP_LAYER i kamera kinowa tła. Bez passów gry, maski cieni,
  // refrakcji — przed startem gry nic ich nie zgłasza.
  renderBackdrop(camera) {
    if (!this.isInitialized || !this.gpuReady || !camera) return;
    const renderer = this.renderer;
    const tRenderTotal0 = performance.now();
    this._gpuTimerGate();
    if (this._passTogglesDirty) {
      this._applyPassToggles();
      this._passTogglesDirty = false;
    }
    this._syncSceneMatrices();
    this._beginRenderInfo();
    const prevAutoClear = renderer.autoClear;
    const prevClearAlpha = renderer.getClearAlpha();
    const prevClearColor = this._clearColorScratch;
    renderer.getClearColor(prevClearColor);
    const prevMask = camera.layers.mask;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = false;
    // tło menu: zwykłe rozwiązanie MSAA w każdym passie (pominięcie dotyczy tylko passów sceny render())
    this._resolveSkipTarget = null;
    renderer.setRenderTarget(this.composerTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);
    camera.layers.set(MENU_BACKDROP_LAYER);
    this._readRenderInfoInto(this._renderInfoBefore);
    renderer.render(this.scene, camera);
    this._addRenderInfoDelta('bg', performance.now() - tRenderTotal0);
    camera.layers.mask = prevMask;
    if (this.bloomPass && this.perfToggles.bloom !== false) this._applyBloomPassConfig();
    // Tło menu: bez zniekształceń efektów i bez źródeł gorącego powietrza (przed startem gry
    // nic ich nie zgłasza).
    this._renderOverlayLayer(true);
    this._renderFxDistortion(true);
    this._updatePostUniforms(false, 0);
    renderer.setRenderTarget(null);
    this._renderPost();
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    this._finalizeRenderInfoBuckets();
    const perf = this.lastFramePerf || (this.lastFramePerf = { renderTotalMs: 0, composerMs: 0 });
    perf.renderTotalMs = performance.now() - tRenderTotal0;
    perf.composerMs = 0;
    this._publishRendererInfo();
    // Tło menu: każdy render to klatka zegara GPU.
    this._gpuSplitHalf = 0;
    this._gpuTimerFrameEnd();
    wyslijZgloszenia(ZGLOSZENIE_POWOD.KADR);
  },

  // Warstwa DIST sceny strefy (efekty przejść): jak _renderFxDistortion, ale siatki sceny strefy i jej kamera.
  _renderZoneDistortion(scene, camera) {
    const u = this._postUniforms;
    const target = this.distortionTarget;
    if (!u || !u.uDistLayerOn || !target) return;
    const renderer = this.renderer;
    const prevTarget = renderer.getRenderTarget();
    const prevMask = camera.layers.mask;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0.0);
    camera.layers.set(FX_DISTORT_LAYER);
    renderCzyszczac(renderer, scene, camera, true, false, false);
    camera.layers.mask = prevMask;
    renderer.setRenderTarget(prevTarget);
    u.uDistLayerOn.value = 1;
  },

  // Scena STREFY MIĘDZYGWIEZDNEJ (src/3d/sector/zoneView.js, SPEC wdrożenia mapy gwiezdnej): WŁASNA scena strefy
  // (bez świateł gry — klucze materiałów gry bez zmian), ta sama kanwa i post co gra (jeden bloom, ACES gry + sRGB).
  // Wzór renderBackdrop: bez klatki Core3D.fx, maski słońca, passów gry, nakładki, DIST, gorącego powietrza i mgły
  // wojny; scena gry STOI (_syncSceneMatrices nie chodzi po zamrożonej scenie). Rulon gaszony na czas tej klatki
  // (uniform wspólny z passami świata — ustawia go warp, którego w strefie nie ma). Nieaktywna strefa = ta funkcja
  // nie jest wołana: klatka gry bez zmian.
  // EKRAN NOWEJ GRY na całym oknie (mapa układu, uzbrojenie — `ctx.scenaEkranu`, src/gra/start.js) rysuje się tą samą drogą, ale
  // gra pod nim biegnie dalej: `swiatBiegnie` puszcza macierze sceny i klatkę efektów, inaczej emisje broni czekałyby
  // w kolejkach i po zamknięciu ekranu wyszły naraz.
  renderZone(scene, camera, swiatBiegnie = false) {
    if (!this.isInitialized || !this.gpuReady || !scene || !camera) return;
    const renderer = this.renderer;
    const tRenderTotal0 = performance.now();
    this._gpuTimerGate();
    if (this._passTogglesDirty) {
      this._applyPassToggles();
      this._passTogglesDirty = false;
    }
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    if (swiatBiegnie) this._syncSceneMatrices();
    this._beginRenderInfo();
    if (swiatBiegnie) this._runFxFrame(this.isFreePerspectiveCamera());
    const prevAutoClear = renderer.autoClear;
    const prevClearAlpha = renderer.getClearAlpha();
    const prevClearColor = this._clearColorScratch;
    renderer.getClearColor(prevClearColor);
    const prevRulonK = RULON.k.value;
    RULON.k.value = 0;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = false;
    this._resolveSkipTarget = null;
    renderer.setRenderTarget(this.composerTarget);
    renderer.setClearColor(0x000000, 1);
    // czyszczenie w passie (jeden render z loadOp „clear” — bez osobnego passu clear z rozwiązaniem MSAA)
    this._readRenderInfoInto(this._renderInfoBefore);
    renderCzyszczac(renderer, scene, camera, true, true, true);
    this._addRenderInfoDelta('bg', performance.now() - tRenderTotal0);
    if (this.bloomPass && this.perfToggles.bloom !== false) this._applyBloomPassConfig();
    this._renderOverlayLayer(true);
    this._renderFxDistortion(true);
    // Efekty przejść strefy (src/3d/zoneFx/zoneFxGame.js): refrakcja nad sceną strefy — siatki TEJ sceny na warstwie
    // DIST do distortionTarget (źródła gry zgaszone wyżej; „uber” czyta samą warstwę). Flagę ustawia klatka strefy.
    if (this.zoneDistortActive === true) this._renderZoneDistortion(scene, camera);
    this._updatePostUniforms(false, 0);
    renderer.setRenderTarget(null);
    this._renderPost();
    RULON.k.value = prevRulonK;
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    this._finalizeRenderInfoBuckets();
    const perf = this.lastFramePerf || (this.lastFramePerf = { renderTotalMs: 0, composerMs: 0 });
    perf.renderTotalMs = performance.now() - tRenderTotal0;
    perf.composerMs = 0;
    this.zoneFrames = (this.zoneFrames | 0) + 1;
    this._publishRendererInfo();
    this._gpuSplitHalf = 0;
    this._gpuTimerFrameEnd();
    wyslijZgloszenia(ZGLOSZENIE_POWOD.KADR);
  },

  // Rozgrzewka pipeline'ów passa (PLAN §6): compileAsync odtwarza pass — kompiluje
  // dla BIEŻĄCEGO celu (format, MSAA), warstw kamery i frustum, pomija obiekty
  // niewidoczne. Tu: cel composerTarget, kamera passa z warstwą `layer`, obiekty
  // poddrzewa bez cullingu na czas projekcji (compileAsync projektuje
  // synchronicznie, gdy renderer jest gotowy — przełączniki widoczności wokół
  // wywołania działają). Nie blokuje: Promise<boolean>, błąd tylko do konsoli.
  // Przed gotowością urządzenia czeka na Core3D.ready (widoczność z tamtej chwili).
  // opts.camera — własna kamera (np. kinowa tła menu), opts.ortho — wymuszenie.
  prewarmPass(object3d, layer = 0, opts = {}) {
    if (!object3d) return Promise.resolve(false);
    if (!this.gpuReady) {
      if (this.gpuUnsupported) return Promise.resolve(false);
      return this.ready.then((ok) => (ok ? this.prewarmPass(object3d, layer, opts) : false));
    }
    const renderer = this.renderer;
    const isOrtho = typeof opts.ortho === 'boolean' ? opts.ortho : this.isOrthoLayer(layer);
    const camera = opts.camera || this.getPassCamera(isOrtho);
    const prevMask = camera.layers.mask;
    const prevTarget = renderer.getRenderTarget();
    const culled = [];
    object3d.traverse((o) => {
      if (o.frustumCulled) {
        o.frustumCulled = false;
        culled.push(o);
      }
    });
    camera.layers.set(layer);
    renderer.setRenderTarget(this.composerTarget);
    // Warstwa DIST rysuje do własnego celu (RG HalfFloat bez MSAA i głębi) — inny klucz pipeline'u
    // (głębia celu, nie renderera: compileAsyncNaCelu).
    if (layer === FX_DISTORT_LAYER && this.distortionTarget) renderer.setRenderTarget(this.distortionTarget);
    if (layer === FX_OVERLAY_LAYER && this.overlayTarget) renderer.setRenderTarget(this.overlayTarget);
    let promise;
    try {
      promise = compileAsyncNaCelu(renderer, object3d, camera, object3d.isScene ? null : this.scene);
    } catch (err) {
      promise = Promise.reject(err);
    } finally {
      for (let i = 0; i < culled.length; i++) culled[i].frustumCulled = true;
      camera.layers.mask = prevMask;
      renderer.setRenderTarget(prevTarget);
    }
    const done = promise.then(() => true, (err) => {
      console.warn('[Core3D] rozgrzewka passa nie wyszła:', err?.message || err);
      return false;
    });
    // flush() rejestru na ekranie ładowania czeka i na te pipeline'y (zadanie 11): pierwsza klatka gry
    // zapisująca do kolejki w trakcie ich kompilacji stawała na procesie GPU.
    return this.warmup ? this.warmup.track(done) : done;
  },

  // Klatka zero renderu w workerze (pierwsza strona gry, src/render/render.worker.js — tuż przed renderSingle): to,
  // co WIDAĆ w passach gry i rzuca cień, kompiluje się w tle przed rysunkiem (Core3D.warmup.compileNow — budowy
  // NodeBuildera teraz, pipeline'y w tle GPU); rysunek z pipeline'em w budowie pomija osłona (_guardPendingPipelines),
  // a klatka zero leży pod kurtyną ładowania. Bez tego klatka zero kompilowała synchronicznie wszystko, czego kolejka
  // rozgrzewki nie zdążyła (strona czeka na `prepare` workera z limitem, flush ma limit 4 s). Macierze i przełączniki
  // passów jak w render() — wyznacznik macierzy świata wchodzi do klucza pipeline'u (pułapka 37).
  prewarmVisibleNow() {
    const w = this.warmup;
    if (!this.gpuReady || !this.scene || !w || typeof w.compileNow !== 'function') return Promise.resolve(false);
    if (this._passTogglesDirty) {
      this._applyPassToggles();
      this._passTogglesDirty = false;
    }
    this._syncSceneMatrices();
    // Reszta kolejki rejestru od razu (bez wpisów 'after'): siatki odsłaniane dopiero w haku passa (pył kosmiczny, pył
    // hal K-7, maska słońca) są tu jeszcze ukryte, a ich wpis mógł czekać w kolejce — pierwsza klatka kompilowała je
    // synchronicznie (start pod obciążeniem, `start-sync-gra.mjs --stres 150`).
    if (typeof w.drainNow === 'function') w.drainNow();
    const ortho = this.isFreePerspectiveCamera() ? false : undefined;
    const jobs = [];
    for (const layer of GAME_PASS_LAYERS) {
      jobs.push(w.compileNow(this.scene, { name: `Core3D: klatka zero, warstwa ${layer}`, layer, visible: false, ortho }));
    }
    jobs.push(w.compileNow(this.scene, { name: 'Core3D: klatka zero, cień', visible: false, shadow: true }));
    return Promise.all(jobs).then((r) => r.some(Boolean));
  },

  // Pass mapy cienia słońca w tle (zadanie 25a; dawniej tylko rysunkiem — pułapka 20 w agents.md). Gra rysuje mapę
  // w passie sceny (PassShadowNode.updateShadow z updateBefore odbiorcy): renderer.render(scena, kamera cienia) do
  // celu mapy, materiał zastępczy ShadowPassMaterial z węzłami materiału obiektu (Renderer.renderObject — pozycja,
  // mapa, maska, strona cienia), tylko obiekty z castShadow. Tu ten sam układ w compileAsync: osobna scena z tym
  // samym materiałem zastępczym, siatki wstawione na czas wywołania (bez zmiany rodzica), kamera cienia ze
  // wszystkimi warstwami, cel mapy cienia. Kontekst renderu three r183 = załączniki celu + GŁĘBOKOŚĆ wywołania, a
  // jego id wchodzi do klucza NodeBuildera: compileAsync bierze głębokość 0, mapa cienia rysuje się na 1 — bez
  // poprawki pierwszy cień budowałby wszystko od nowa. Pierwsze `_renderContexts.get` wywołania dostaje więc
  // głębokość passa cienia (SHADOW_PASS_CALL_DEPTH). Promise<boolean>: false = bez słońca z cieniem, bez mapy
  // albo bez pól three (wołający może rozgrzać rysunkiem jak dawniej); flush() rejestru czeka na pipeline'y.
  prewarmShadowPass(object3d) {
    if (!object3d) return Promise.resolve(false);
    if (!this.gpuReady) {
      if (this.gpuUnsupported) return Promise.resolve(false);
      return this.ready.then((ok) => (ok ? this.prewarmShadowPass(object3d) : false));
    }
    const renderer = this.renderer;
    const light = this._sunShadowLight;
    const shadow = light && light.castShadow === true ? light.shadow : null;
    const node = shadow ? shadow.shadowNode : null;
    const contexts = renderer?._renderContexts;
    if (!(node instanceof PassShadowNode) || renderer.shadowMap?.enabled !== true || typeof contexts?.get !== 'function') {
      return Promise.resolve(false);
    }
    if (!node.shadowMap) this._ensureSunShadowMap();
    const target = node.shadowMap;
    if (!target) return Promise.resolve(false);
    const meshes = [];
    object3d.traverse((o) => {
      if (o.castShadow === true && (o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.material) meshes.push(o);
    });
    if (!meshes.length) return Promise.resolve(false);
    const scene = this._shadowWarmScene || (this._shadowWarmScene = new THREE.Scene());
    scene.name = 'Core3D:rozgrzewka cienia';
    scene.overrideMaterial = getShadowMaterial(light);
    const camera = shadow.camera;
    const prevMask = camera.layers.mask;
    const prevTarget = renderer.getRenderTarget();
    const prevMrt = typeof renderer.getMRT === 'function' ? renderer.getMRT() : null;
    const saved = new Array(meshes.length * 2);
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      saved[i * 2] = m.visible;
      saved[i * 2 + 1] = m.frustumCulled;
      m.visible = true;
      m.frustumCulled = false;
      scene.children.push(m);
    }
    camera.layers.enableAll();
    const get = contexts.get;
    const ownGet = Object.prototype.hasOwnProperty.call(contexts, 'get');
    const restoreGet = () => {
      if (ownGet) contexts.get = get;
      else delete contexts.get;
    };
    contexts.get = function (renderTarget, mrt) {
      restoreGet();
      return get.call(this, renderTarget, mrt, SHADOW_PASS_CALL_DEPTH);
    };
    let promise;
    try {
      if (prevMrt !== null && typeof renderer.setMRT === 'function') renderer.setMRT(null);
      renderer.setRenderTarget(target);
      promise = compileAsyncNaCelu(renderer, scene, camera);
    } catch (err) {
      promise = Promise.reject(err);
    } finally {
      restoreGet();
      renderer.setRenderTarget(prevTarget);
      if (prevMrt !== null && typeof renderer.setMRT === 'function') renderer.setMRT(prevMrt);
      camera.layers.mask = prevMask;
      scene.children.length = 0;
      scene.overrideMaterial = null;
      for (let i = 0; i < meshes.length; i++) {
        meshes[i].visible = saved[i * 2];
        meshes[i].frustumCulled = saved[i * 2 + 1];
      }
    }
    const done = promise.then(() => true, (err) => {
      console.warn('[Core3D] rozgrzewka passa cienia nie wyszła:', err?.message || err);
      return false;
    });
    return this.warmup ? this.warmup.track(done) : done;
  },

  // Mapa cienia słońca powstaje przy budowie pierwszego odbiorcy (ShadowNode.setupShadow). Gdy żaden jeszcze się
  // nie budował (np. łapacze schowane przez _passSunShadow przed rozgrzewką) — budowa łapacza FG (compileAsync).
  _ensureSunShadowMap() {
    const catcher = this.shadowCatcherFg || this.shadowCatcher;
    if (!catcher || !this.renderer) return;
    const visible = catcher.visible;
    catcher.visible = true;
    try {
      this.prewarmPass(catcher, catcher === this.shadowCatcherFg ? 2 : 0);
    } finally {
      catcher.visible = visible;
    }
  },

  // Jedna warstwa tablicy tekstur (DataArrayTexture) prosto na GPU — queue.writeTexture tej
  // warstwy. three r183 w WebGPU ignoruje texture.layerUpdates: needsUpdate wgrywa całą tablicę
  // (SDF kadłubów: 64 × 256² R8 = 4 MB, zmierzone ~3 ms CPU na każde pieczenie; jedna warstwa
  // to 64 KB). false = tablicy jeszcze nie ma na GPU albo czeka na pełne wgranie (needsUpdate
  // w toku) — wołający ustawia needsUpdate jak dotąd. Zapis idzie do kolejki urządzenia przed
  // najbliższym renderem (pieczenia lecą w updateHexShips3D, przed Core3D.render()).
  uploadTextureLayer(texture, layer) {
    const renderer = this.renderer;
    const backend = renderer?.backend;
    const queue = backend?.device?.queue;
    const image = texture?.image;
    const data = image?.data;
    if (!queue || !data || !texture.isDataArrayTexture || !(layer >= 0) || layer >= (image.depth | 0)) return false;
    const state = renderer._textures?.get?.(texture);
    const gpu = backend.get(texture);
    if (!state || state.initialized !== true || state.version !== texture.version || state.isDefaultTexture === true) return false;
    if (!gpu?.texture) return false;
    const texels = image.width * image.height;
    const bytesPerTexel = data.byteLength / (texels * image.depth);
    if (!(bytesPerTexel >= 1) || bytesPerTexel !== Math.floor(bytesPerTexel)) return false;
    queue.writeTexture(
      { texture: gpu.texture, mipLevel: 0, origin: { x: 0, y: 0, z: layer } },
      data,
      { offset: texels * bytesPerTexel * layer, bytesPerRow: image.width * bytesPerTexel, rowsPerImage: image.height },
      { width: image.width, height: image.height, depthOrArrayLayers: 1 }
    );
    return true;
  },

  // Maks. anizotropia próbkowania tekstur — także przed utworzeniem renderera
  // (tekstury planet i stacji powstają wcześniej niż urządzenie). Backend
  // WebGPU zwraca 16 (WebGL na tej karcie: też 16).
  getMaxAnisotropy() {
    const v = Number(this.renderer?.getMaxAnisotropy?.());
    return Number.isFinite(v) && v >= 1 ? v : 16;
  },

  beginShaftDiscFrame() { this.shaftDiscCount = 0; },

  // Widoczność słońca w punkcie świata gry z tarcz tej klatki (lustro CPU passa maski — bez kadłubów
  // i ringów; sunShadowMask.js, discSunVisibilityCpu) — diagnostyka narzędzi (oswietlenie-gra.mjs, zaplon-gra.mjs);
  // dawniej jasność wieżyczek kanwy 2D (do B3D, 2026-10-15).
  // 1 = pełne słońce; bez słońca, przy wyłączonych smugach albo w wolnej kamerze 3D — 1.
  sunVisibilityAtWorld(worldX, worldY) {
    const sun = RenderWorld.sun;
    if (!sun || !this.shaftDiscs || this.isFreePerspectiveCamera()) return 1;
    if (this.perfToggles && this.perfToggles.shadowShafts === false) return 1;
    const cfg = this._shaftCfg || resolveShadowShaftsQuality(this.shadowShaftsQuality);
    if (!cfg || cfg.enabled === false) return 1;
    // Tarcze w kadrze ostatniej maski (ciała tła tam, gdzie je widać — jak na GPU); przed pierwszą maską
    // tarcze świata.
    const viewed = this.shaftDiscViewCount >= 0;
    const count = viewed ? this.shaftDiscViewCount : Math.min(this.shaftDiscCount | 0, SHAFT_DISC_CAP);
    let vis = count > 0
      ? discSunVisibilityCpu(worldX, worldY, Number(sun.x) || 0, Number(sun.y) || 0, viewed ? this.shaftDiscView : this.shaftDiscs, count,
        Math.max(1, Number(cfg.discLenMul) || 5), viewed ? this.shaftDiscViewAxis : null)
      : 1;
    // Pole przesłaniające (pas asteroid): maska liczy 1 − (1 − cień) · T, czyli widoczność × T.
    const occ = this.sunOcclusionField;
    const occK = occ ? Math.min(1, occ.strength ?? 1) : 0;
    if (occK > 0.001 && typeof this.sunFieldCpu === 'function') {
      const T = this.sunFieldCpu(worldX, worldY);
      if (T >= 0 && T < 1) vis *= 1 - (1 - T) * occK;
    }
    return vis;
  },
  // Pole przesłaniające słońce (gęste pola asteroid): tekstura transmitancji
  // (R, 1 = pełne słońce) na prostokącie w układzie sceny (x, −y świata).
  // Maska cienia mnoży nią widoczność słońca — wszystko, co czyta
  // sunVisibility()/sunShaftBackdrop(), ciemnieje w głębi pola. Właściciel
  // (pas asteroid, src/3d/asteroids/asteroidBelt.js) ustawia co klatkę. strength 0..1 (domyślnie 1) — siła pola:
  // T → 1 − (1 − T) · siła (pas: zanik pola przy skoku gracza; 0 — jak bez pola).
  setSunOcclusionField(texture, x0, y0, w, h, strength = 1) {
    if (!texture) { this.sunOcclusionField = null; return; }
    const f = this.sunOcclusionField || (this.sunOcclusionField = { texture: null, x0: 0, y0: 0, w: 1, h: 1, strength: 1 });
    f.texture = texture; f.x0 = x0; f.y0 = y0; f.w = w; f.h = h;
    const k = Number(strength);
    f.strength = Number.isFinite(k) ? (k > 0 ? (k < 1 ? k : 1) : 0) : 1;
  },
  clearSunOcclusionField() { this.sunOcclusionField = null; },

  // Planety: updatePlanets3D kasuje flagi na starcie, a każde ciało widoczne
  // w kadrze zapala swoje warstwy (patrz layerActivity).
  beginPlanetLayerFrame() {
    const a = this.layerActivity;
    a.planets = false;
    a.halo = false;
    a.ringPlanets = false;
    a.ringTilt = false;
  },

  /** Ring „Halo” na warstwie pochylonej kamery (RING_TILT_RENDER_LAYER) ma w tej klatce obraz — pass ringTilt rusza. */
  markRingTiltLayerActive() { this.layerActivity.ringTilt = true; },

  markPlanetLayersActive(ringAnchored = false, withHalo = true) {
    const a = this.layerActivity;
    if (ringAnchored) {
      a.ringPlanets = true;
      return;
    }
    a.planets = true;
    if (withHalo) a.halo = true;
  },

  setShieldLayerActive(active) { this.layerActivity.shields = !!active; },

  /** Sfera nieba jest w tej klatce w całości za czymś nieprzezroczystym (dzienna atmosfera planety): nie rysujemy jej. */
  markSkyCovered() { this._skyCovered = true; },
  _skyCovered: false,

  // Ośrodek warpa „Nurt” (warstwa 8, src/3d/warp/warpNurt.js): właściciel zgłasza co klatkę, czy
  // ośrodek jest widoczny — bez zgłoszenia pass warpa nic nie kosztuje (zero draw calli).
  setWarpLayerActive(active) { this.layerActivity.warp = !!active; },

  // ── Efekty GPU (zadanie 12-B, src/3d/fx/fxFrame.js — opis kroku i kontekstu tam) ──
  // Krok { name, spawn?(ctx), lights?(ctx), update?(ctx), warm?(ctx) } raz na klatkę przed
  // passami scen; warm raz przy gotowym urządzeniu (puste dispatche, prewarmPass siatek).
  addFxStep(step) { return this.fx ? this.fx.addStep(step) : step; },

  // Głębia liniowa do całkowania chmur. Ten sam rzut i siatka co w passie
  // planety. Oddzielny cel bez MSAA, zanim zacznie się rysowanie świata.
  // Z innym typem i nazwą to samo służy za cel barwy gruntu w mniejszej rozdzielczości (`gruntWSkali.js`).
  glebiaPlanety({ typ = THREE.FloatType, nazwa = 'Planeta — droga do powierzchni i wysokość' } = {}) {
    const renderer = this.renderer, kamera = this.cameraPersp;
    const cel = new THREE.RenderTarget(1, 1, {
      type: typ, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter, generateMipmaps: false
    });
    cel.texture.name = nazwa;
    const scena = new THREE.Scene(), kolor = new THREE.Color();
    const wykonaj = kompilacja => {
      const poprzedni = renderer.getRenderTarget(), maska = kamera.layers.mask;
      const alfa = renderer.getClearAlpha();
      renderer.getClearColor(kolor);
      try {
        kamera.layers.set(0);
        renderer.setRenderTarget(cel);
        if (kompilacja) return compileAsyncNaCelu(renderer, scena, kamera);
        renderer.setClearColor(0, 0);
        renderCzyszczac(renderer, scena, kamera, true, true, false);
      } finally {
        renderer.setRenderTarget(poprzedni);
        renderer.setClearColor(kolor, alfa);
        kamera.layers.mask = maska;
      }
    };
    return {
      tekstura: cel.texture,
      warm: obiekt => {
        scena.add(obiekt);
        renderer.initRenderTarget(cel);
        return this.warmup.track(wykonaj(true));
      },
      // `szer` × `wys`: rysowany prostokąt od rogu celu `x` × `y` (mniejsza rozdzielczość chmur bez nowych tekstur).
      rysuj(obiekt, oryginal, x, y, szer = x, wys = y) {
        resizeRenderTarget(cel, x, y, renderer);
        cel.viewport.set(0, 0, szer, wys);
        // Cel bywa wspólny dla kilku planet gry, a rysuje się tylko ta, przy której jest gracz.
        for (const o of scena.children) o.visible = o === obiekt;
        obiekt.matrix.copy(oryginal.matrixWorld);
        obiekt.matrixWorld.copy(oryginal.matrixWorld);
        wykonaj(false);
      },
      /** Oddaje pamięć karty. Następne `rysuj` przywraca rozmiar. */
      zwolnij: () => resizeRenderTarget(cel, 1, 1, renderer)
    };
  },

  // KROKI PO ŚWIECIE (światła okrętów, src/3d/swiatlaOkretow/): fn(kamera) po świecie i tarczach, przed FG — rysuje do własnych
  // celów i dokłada do celu sceny (alfa bez zmian: niesie znaczniki Słońca). Głębia świata jest wtedy gotowa także przy rozmyciu
  // ruchu; haki passa FG idą tam PRZED światem. Krok sam oddaje cel, kolor czyszczenia i warstwy kamery albo zostawia je tej pętli.
  // Bez zgłoszeń nic się nie dzieje; przy wyłączonym passie FG kroki nie idą.
  _poSwiecie: null,
  addPoSwiecie(fn) {
    if (typeof fn !== 'function') return fn;
    const list = this._poSwiecie || (this._poSwiecie = []);
    if (!list.includes(fn)) list.push(fn);
    return fn;
  },
  removePoSwiecie(fn) {
    const i = this._poSwiecie ? this._poSwiecie.indexOf(fn) : -1;
    if (i >= 0) this._poSwiecie.splice(i, 1);
  },
  _runPoSwiecie() {
    const list = this._poSwiecie;
    if (!list || !list.length) return;
    const renderer = this.renderer, before = this._renderInfoBefore, kamera = this.getPassCamera(this.renderPassFg.ortho);
    this._readRenderInfoInto(before);
    const t0 = performance.now(), maska = kamera.layers.mask, cel = renderer.getRenderTarget(), skip = this._resolveSkipTarget;
    this._resolveSkipTarget = this.composerTarget;   // MSAA rozwiązuje dopiero ostatni pass sceny
    try { for (let i = 0; i < list.length; i++) list[i](kamera); } finally {
      renderer.setRenderTarget(cel);
      kamera.layers.mask = maska;
      this._resolveSkipTarget = skip;
    }
    this._addRenderInfoDelta('post', performance.now() - t0, before);
  },

  // Haki przed passem sceny (zadanie 23): fn(camera, pass) tuż przed renderer.render passa o tej nazwie
  // ('ortho', 'fg', …) — z kamerą TEGO passa (podzielony ekran: raz na widok). Wzór: zapis danych per
  // kadłub z macierzą model-widok (HullObjectStore, hexShips3D.tsl.js).
  _passHooks: null,
  addPassHook(passName, fn) {
    if (typeof fn !== 'function') return fn;
    const hooks = this._passHooks || (this._passHooks = {});
    const list = hooks[passName] || (hooks[passName] = []);
    if (!list.includes(fn)) list.push(fn);
    return fn;
  },
  removePassHook(passName, fn) {
    const list = this._passHooks?.[passName];
    const i = list ? list.indexOf(fn) : -1;
    if (i >= 0) list.splice(i, 1);
  },
  removeFxStep(step) { this.fx?.removeStep(step); },
  // Źródła zniekształceń tej klatki w świecie gry (shock / implode / heat — distortion.js);
  // dysze i tarcze zostają przy pushHeatHazeWorld.
  fxDistortion() { return this.fx ? this.fx.distortionSources() : null; },
  // Warstwa DIST (FX_DISTORT_LAYER): właściciel zgłasza co klatkę, czy ma widoczną zawartość.
  // Warstwa DIST: zgłoszenia właścicieli w klatce łączone przez OR (broń, rakiety, …) — FxFrame
  // kasuje flagę na starcie klatki efektów, właściciel zgłasza w swoim kroku (update).
  setDistortLayerActive(active) { if (this.fx && active) this.fx.distortLayerActive = true; },
  // Warstwa NAKŁADKI (FX_OVERLAY_LAYER — czujniki): zgłoszenie z kroku Core3D.fx, jak DIST (kasuje je start klatki efektów).
  setOverlayLayerActive(active) { if (this.fx && active) this.fx.overlayLayerActive = true; },
  // Pass KILWATERA (KILWATER_*_LAYER — tafla skoku gracza): zgłoszenie z kroku Core3D.fx, jak DIST (kasuje je start klatki efektów).
  setKilwaterLayerActive(active) { if (this.fx && active) this.fx.kilwaterLayerActive = true; },

  // Pass sceny bez widocznej zawartości pomijamy w całości.
  _scenePassHasContent(pass, activity) {
    if (pass === this.renderPassPlanets) return activity.planets !== false;
    if (pass === this.planetHaloPass) return activity.halo !== false && this.jedenSwiat !== true;
    if (pass === this.renderPassRingPlanets) return activity.ringPlanets !== false;
    if (pass === this.renderPassRingTilt) return activity.ringTilt === true;
    if (pass === this.renderPassShields) return activity.shields !== false;
    if (pass === this.renderPassWarp) return activity.warp === true;
    if (pass === this.renderPassKilwater) return activity.kilwater !== false && this.fx?.kilwaterLayerActive === true && !!this.kilwaterBackdrop;
    return true;
  },

  // Ostatni pass sceny, który ten render wykona (ten jeden rozwiązuje MSAA celu sceny — _skipIntermediateResolves),
  // albo null: rozwiązanie w każdym passie (cel bez MSAA, A/B Core3D.msaaResolveOnce = false).
  _lastScenePass(activity) {
    const target = this.composerTarget;
    if (this.msaaResolveOnce === false || !target || !(Number(target.samples) > 1)) return null;
    const list = this._scenePasses;
    if (!list) return null;
    for (let i = list.length - 1; i >= 0; i--) {
      const pass = list[i];
      if (pass && pass.enabled !== false && this._scenePassHasContent(pass, activity)) return pass;
    }
    return null;
  },

  // Dawne API soczewki warpa (setWarpLensWorld, clearWarpLens, setWarpViewWorld, clearWarpView,
  // suppressShadowShafts, pushWarpSpaceWorld, pushWarpWaveWorld, setWarpStarsObject — no-opy od
  // zadania 01) usunięte w zadaniu 22 razem z warpLens3D / warpWorldLens / warpFx3D /
  // warpLensPass. Warp „Nurt”: setWarpLayerActive (ośrodek), addFxStep (krok compute),
  // fxDistortion (fale), materiał mgławicy i gwiazd (skyBend.js, stars.js), materiał kadłuba.

  beginShaftHullFrame() { this.shaftHullCount = 0; },

  // Ile kadłubów przyjmie pass shaftów w tej klatce. hexShips3D staje na
  // tej liczbie — nie ma sensu piec sylwetek, których pass i tak nie weźmie
  // (ani żadnych, gdy shafty są wyłączone albo leci wolna kamera).
  getShaftHullBudget() {
    const t = this.perfToggles || {};
    if (t.shadowShafts === false || this.isFreePerspectiveCamera()) return 0;
    const cfg = this._shaftCfg || resolveShadowShaftsQuality(this.shadowShaftsQuality);
    if (cfg.enabled === false) return 0;
    return Math.max(0, Math.min(SHAFT_HULL_CAP, Number(cfg.capsuleBudget) || SHAFT_HULL_CAP));
  },

  // Kadłub jako okluder SDF: HULL_SDF_OCCLUDER_FLOATS liczb z
  // packHullShaftOccluder (hullShadowSdf.js), już w three-space. hexShips3D
  // zgłasza co klatkę od największych statków; false = rejestr pełny.
  pushShaftHullSdf(packed, offset = 0) {
    const i = this.shaftHullCount | 0;
    if (i >= SHAFT_HULL_CAP || !packed || !this.shaftHulls) return false;
    const base = i * HULL_SDF_OCCLUDER_FLOATS;
    for (let k = 0; k < HULL_SDF_OCCLUDER_FLOATS; k++) this.shaftHulls[base + k] = packed[offset + k];
    this.shaftHullCount = i + 1;
    return true;
  },

  // Tablica warstw SDF kadłubów (HullShadowSdf.texture) — przypisywana do
  // uniformu w render(), bo materiał passa trzyma klony uniformów.
  setShaftHullSdfTexture(texture) { this.shaftHullTexture = texture || null; },

  // Pierścień (ring city) jako analityczny okrąg-okluder. Rejestrowany po
  // kluczu ringu (bez begin/reset — ring aktualizuje swój wpis co klatkę,
  // a przy dispose go zdejmuje), więc cień działa też przy ukrytych
  // wizualiach ringu (dystansowy gate).
  // strength — siła cienia 0..1 (ring w soczewce warpa gaśnie z udziałem prawdziwego widoku, jak tarcza planety).
  setShaftRingOccluder(key, cx, cy, radius, reach, strength = 1) {
    if (!key || !(Number(radius) > 0)) return;
    let rec = this.shaftRings.get(key);
    if (!rec) { rec = { x: 0, y: 0, r: 0, reach: 1, k: 1 }; this.shaftRings.set(key, rec); }
    rec.x = Number(cx) || 0;
    rec.y = -(Number(cy) || 0);
    rec.r = Number(radius) || 0;
    rec.reach = Math.max(1, Number(reach) || 1);
    const k = Number(strength);
    rec.k = Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 1;
  },

  removeShaftRingOccluder(key) { if (key) this.shaftRings.delete(key); },

  // Czy ring o tym kluczu rzuca teraz cień w smugach (haloRingGame.js: od podpięcia brył ringu).
  hasShaftRingOccluder(key) { return !!key && this.shaftRings.has(key); },

  // Tarcza planety/księżyca (współrzędne GRY, y w dół) jako analityczny
  // okluder shaftów — zgłaszana co klatkę, także gdy ciało jest poza ekranem
  // (cień musi istnieć niezależnie od kadru i zoomu). strength < 1 dla ciał,
  // które mają tylko przygaszać scenę zamiast robić umbrę (asteroidy).
  // depth = z ciała w scenie: 0 — płaszczyzna gry (pass ortho), ciała tła (z = −50 000) rysuje pass
  // planet w perspektywie, więc maska rzutuje ich tarczę tam, gdzie je widać (_resolveShaftDiscs).
  // (axisX, axisY) — punkt gry, od którego liczy się kierunek smugi (prawdziwy środek ciała; inny niż
  // środek tarczy tylko w soczewce warpa, gdzie ciało stoi w kadrze skoku).
  pushShaftDiscWorld(worldX, worldY, radius, strength = 1, depth = 0, axisX = worldX, axisY = worldY) {
    const r = Number(radius) || 0;
    if (!(r > 0) || !this.shaftDiscs) return false;
    const i = this.shaftDiscCount | 0;
    if (i >= SHAFT_DISC_CAP) return false;
    const base = i * 4;
    const x = Number(worldX) || 0;
    const y = Number(worldY) || 0;
    this.shaftDiscs[base] = x;
    this.shaftDiscs[base + 1] = -y;
    this.shaftDiscs[base + 2] = r;
    const s = Number(strength);
    this.shaftDiscs[base + 3] = Number.isFinite(s) ? Math.max(0, Math.min(1, s)) : 1;
    const src = this.shaftDiscSrc;
    if (src) {
      const ax = Number(axisX);
      const ay = Number(axisY);
      src[i * 3] = Number(depth) || 0;
      src[i * 3 + 1] = Number.isFinite(ax) ? ax - x : 0;
      src[i * 3 + 2] = Number.isFinite(ay) ? -(ay - y) : 0;
    }
    this.shaftDiscCount = i + 1;
    return true;
  },

  // Tarcze tej klatki → kadr maski (shaftDiscView / shaftDiscViewAxis, wspólne z lustrem CPU
  // sunVisibilityAtWorld); zwraca ich liczbę. Ciało tła (depth < 0) rysuje pass planet kamerą
  // perspektywy z wysokości Zc = (h / 2) / tg(fov / 2) / zoom (syncCamera): widać je w płaszczyźnie
  // gry w punkcie kamera + (środek − kamera) · k i z promieniem r · k, k = Zc / (Zc − z). Maska stawiała
  // tarczę w PRAWDZIWYM miejscu — smuga Saturna czy Wenus była szersza od tarczy (k ≈ 0,7 przy całej
  // planecie w kadrze, 0,03 przy zoomie 1) i jechała względem niej z każdym ruchem i zoomem kamery.
  // Oś smugi: od słońca przez prawdziwy środek ciała (ciało i słońce w tej samej głębokości —
  // rzut perspektywy nie zmienia kierunku, terminator ciała jest do niej prostopadły).
  _resolveShaftDiscs(sun, camX, camY, zoom, viewH) {
    const count = Math.min(this.shaftDiscCount | 0, SHAFT_DISC_CAP);
    const discs = this.shaftDiscs;
    const src = this.shaftDiscSrc;
    const view = this.shaftDiscView;
    const axis = this.shaftDiscViewAxis;
    const camZ = (Math.max(1, Number(viewH) || 1) * 0.5) / Math.tan(THREE.MathUtils.degToRad(FLAT_PERSP_FOV * 0.5)) / Math.max(1e-6, zoom);
    const sx = Number(sun.x) || 0;
    const sy = -(Number(sun.y) || 0);
    for (let i = 0; i < count; i++) {
      const b = i * 4;
      let x = discs[b];
      let y = discs[b + 1];
      let r = discs[b + 2];
      const depth = src ? src[i * 3] : 0;
      let ax = x + (src ? src[i * 3 + 1] : 0) - sx;
      let ay = y + (src ? src[i * 3 + 2] : 0) - sy;
      const al = Math.sqrt(ax * ax + ay * ay);
      if (al >= 1) { ax /= al; ay /= al; } else { ax = 0; ay = 0; }
      if (depth < 0) {
        const k = camZ / (camZ - depth);
        x = camX + (x - camX) * k;
        y = camY + (y - camY) * k;
        r *= k;
      }
      view[b] = x;
      view[b + 1] = y;
      view[b + 2] = r;
      view[b + 3] = discs[b + 3];
      axis[i * 2] = ax;
      axis[i * 2 + 1] = ay;
    }
    this.shaftDiscViewCount = count;
    return count;
  },

  // Wgrywanie tekstur w tle: po jednej w wolnej chwili (requestIdleCallback),
  // zamiast przy pierwszym renderze obiektu w kadrze. Planety 8192×4096 dawały
  // w tej klatce upload 128 MB + mipmapy (Ziemia: pięć takich naraz). Jeśli
  // obiekt wejdzie w kadr wcześniej, three wgra teksturę samo, jak dotąd —
  // initTexture na wgranej teksturze tylko ją wiąże. initTexture wymaga gotowego
  // urządzenia: kolejka czeka na Core3D.ready (tekstury planet zgłaszają się,
  // zanim urządzenie powstanie).
  _textureUploadQueue: [],
  _textureUploadScheduled: false,
  _textureUploadWaiting: false,
  queueTextureUpload(texture) {
    if (!texture || texture.isRenderTargetTexture) return;
    if (this._textureUploadQueue.includes(texture)) return;
    this._textureUploadQueue.push(texture);
    // Zwolniona przed uploadem = wypada z kolejki (initTexture wgrałoby ją
    // ponownie i zostawiło w VRAM bez właściciela).
    texture.addEventListener('dispose', this._onQueuedTextureDispose);
    this._scheduleTextureUpload();
  },
  _onQueuedTextureDispose(event) {
    const texture = event.target;
    texture.removeEventListener('dispose', Core3D._onQueuedTextureDispose);
    const queue = Core3D._textureUploadQueue;
    const idx = queue.indexOf(texture);
    if (idx >= 0) queue.splice(idx, 1);
  },
  _scheduleTextureUpload() {
    if (this._textureUploadScheduled || this._textureUploadQueue.length === 0) return;
    if (!this.gpuReady) {
      if (this._textureUploadWaiting || this.gpuUnsupported) return;
      this._textureUploadWaiting = true;
      this.ready.then((ok) => {
        this._textureUploadWaiting = false;
        if (ok) this._scheduleTextureUpload();
      });
      return;
    }
    this._textureUploadScheduled = true;
    const run = () => this._pumpTextureUpload();
    requestIdle(run, { timeout: 2000 }, () => setTimeout(run, 100));
  },
  _pumpTextureUpload() {
    this._textureUploadScheduled = false;
    const texture = this._textureUploadQueue.shift();
    if (texture) {
      texture.removeEventListener('dispose', this._onQueuedTextureDispose);
      const image = texture.image;
      if (this.renderer && image && image.complete !== false) {
        try {
          this.renderer.initTexture(texture);
        } catch (err) {
          console.warn('[Core3D] Wstępny upload tekstury nie wyszedł — wgra się przy renderze:', err);
        }
      }
    }
    this._scheduleTextureUpload();
  },

  // Zostawione dla zgodności — licznik kasuje teraz pass w render(). Wołanie
  // tego z kodu producenta kasuje cudze źródła z tej klatki.
  beginHeatHazeFrame() { this.heatHazeCount = 0; },
  
  pushHeatHazeWorld(worldX, worldY, worldZ = -4, radiusWorld = 80, strength = 1.0, dirWorldX = 0, dirWorldY = 0) {
    if (!this.isInitialized || !this.heatHazeSources || !this.cameraOrtho) return false;
    if ((this.perfToggles?.heatHaze) === false) return false;
    // Bufor źródeł pełny: nic już nie trafi do passu. Dysze wołają to dla każdej
    // dyszy co klatkę, więc wychodzimy przed jakimkolwiek liczeniem.
    if ((this.heatHazeCount | 0) >= (this.heatHazeMaxSources | 0)) return false;

    // Kierunek wydechu w przestrzeni sceny; (0,0) => zrodlo izotropowe (eksplozje).
    let dirX = Number(dirWorldX) || 0;
    let dirY = Number(dirWorldY) || 0;
    const dirLen = Math.sqrt(dirX * dirX + dirY * dirY);
    if (dirLen > 0.0001) { dirX /= dirLen; dirY /= dirLen; } else { dirX = 0; dirY = 0; }

    // Źródło w UV całego kadru kamery gry. Podzielony ekran to dwa renderSingle
    // pełnego kadru (drawHexShips3D wycina środek każdego) — dawna gałąź „pół
    // ekranu na kamerę” z jednego renderu wkładała źródła w złe miejsce; zostaje
    // kamera gracza 1 (drugi widok gorącego powietrza nie dostaje — jak dotąd).
    this._pushHeatHazeForCamera(this.activeCam1, worldX, worldY, radiusWorld, strength, dirX, dirY, worldZ);

    return true;
  },

  // Metoda zamiast domknięcia tworzonego przy każdym pushHeatHazeWorld.
  // Kamera pochylona (cam.tilt — viewRoll.js): źródło na wysokości worldZ leży w kadrze v·cos + z·sin (osie sceny, y
  // w górę), kierunek dyszy zostaje w osiach kadru NA PŁASZCZYŹNIE, a stożek / koło ściska w pionie × cos „uber”
  // (uHeatTilt — cos pochylenia tej kamery: heatHazeTiltCos). Z góry dawne liczby.
  _pushHeatHazeForCamera(camData, worldX, worldY, radiusWorld, strength, dirX, dirY, worldZ = 0) {
    const zoom = Math.max(0.0001, camData.zoom || 1);
    const camW = this.width;
    const camH = this.height;
    const halfW = camW / 2 / zoom;
    const halfH = camH / 2 / zoom;

    const left = camData.x - halfW;
    const bottom = -(camData.y) - halfH;

    const worldW = halfW * 2;
    const worldH = halfH * 2;

    let u = (worldX - left) / worldW;
    let v = (worldY - bottom) / worldH;
    // Obrócony kadr (cam.roll — viewRoll.js; kamera three obrócona o −roll): przesunięcie i kierunek w osiach
    // widoku = R(roll)·(osie sceny).
    const roll = cameraRoll(camData);
    if (roll) {
      const c = Math.cos(roll);
      const s = Math.sin(roll);
      const ox = worldX - camData.x;
      const oy = worldY + camData.y;
      u = 0.5 + (c * ox - s * oy) / worldW;
      v = 0.5 + (s * ox + c * oy) / worldH;
      const rdx = c * dirX - s * dirY;
      dirY = s * dirX + c * dirY;
      dirX = rdx;
    }
    const tilt = cameraTilt(camData);
    if (tilt) {
      const ct = Math.cos(tilt);
      const ox = worldX - camData.x;
      const oy = worldY + camData.y;
      const vv = roll ? Math.sin(roll) * ox + Math.cos(roll) * oy : oy;   // v w osiach kadru na płaszczyźnie (y w górę)
      v = 0.5 + (vv * ct + (Number(worldZ) || 0) * Math.sin(tilt)) / worldH;
      this.heatHazeTiltCos = ct;
    } else {
      this.heatHazeTiltCos = 1;
    }
    // Promien w jednostkach osi v: shader koryguje os u przez uAspect,
    // wiec mapowanie swiat->ekran jest izotropowe.
    const rUv = radiusWorld / worldH;
    // Źródło o promieniu poniżej ~1,5 px nie zniekształca niczego widocznego,
    // a zajmuje jeden z 24 slotów (daleki zoom, mała jednostka).
    if (rUv * camH < 1.5) return;

    // Dysza (kierunek != 0): rUv = promień WYLOTU, a przesunięcie w shaderze
    // jest ~0,12 promienia na ekranie — samo skaluje się z zoomem, więc bez
    // dodatkowego mnożnika. Poniżej ~3 px promienia drganie < 0,3 px: nie
    // zajmujemy slotu. Izotropowe źródła jak dawniej.
    const isNozzle = dirX !== 0 || dirY !== 0;
    if (isNozzle && rUv * camH < 3) return;
    const zoomNow = Math.max(0.0001, camW / worldW);
    const ampZoomScale = Math.max(0.22, Math.min(1.0, zoomNow));
    const amp = isNozzle ? strength : strength * ampZoomScale;

    // Stożek dyszy sięga 7,2 R w dół wydechu (2,6 R w bok), źródło izotropowe
    // ~3,4 promienia — cullujemy z zapasem.
    const reach = rUv * (isNozzle ? 7.4 : 3.4);
    if (u < -reach || u > 1.0 + reach || v < -reach || v > 1.0 + reach) return;
    const maxSources = this.heatHazeMaxSources | 0;
    if (this.heatHazeCount >= maxSources) return;
    const outBase = this.heatHazeCount * 4;
    this.heatHazeSources[outBase + 0] = u;
    this.heatHazeSources[outBase + 1] = v;
    this.heatHazeSources[outBase + 2] = rUv;
    this.heatHazeSources[outBase + 3] = amp;
    if (this.heatHazeDirs) {
      const dirBase = this.heatHazeCount * 2;
      this.heatHazeDirs[dirBase + 0] = dirX;
      this.heatHazeDirs[dirBase + 1] = dirY;
    }
    this.heatHazeCount++;
  },

  pushGodRayWorld() { },
  setShadowCatchersDebug(enabled = true) { },
  toggleShadowCatchersDebug() { }
};

// Rejestr rozgrzewki pipeline'ów (zadanie 11): moduły zgłaszają się przy imporcie — `Core3D.warmup.add({...})`
// (src/3d/rozgrzewka.js, agents.md § Rozgrzewka); praca rusza przy gotowym urządzeniu (_initGpu).
Core3D.warmup = new Rozgrzewka(Core3D);
