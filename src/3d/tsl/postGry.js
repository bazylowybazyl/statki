// src/3d/tsl/postGry.js
//
// Post gry w TSL (port WebGPU, zadanie 02 — docs/webgpu/zadania/02-post-bloom-uber.md):
// bloom (algorytm BloomNode z three — od zadania 25b jak w demach WebGPU, bez ×3 dawnego passu WebGL) i
// „uber”: gorące powietrze (do 24 źródeł: dysze z maską z dema plazmy i źródła
// izotropowe — wybuchy, rakiety, tarcze), dyspersja dysz, ACES gry i LinearTosRGB
// (kolorGry.js). Port 1:1 dawnego UberPostShader z core3d.js (bez fal warpa —
// warp poza portem).
//
// Kolejność jak na WebGL (resolve → bloom → uber): bloom dokładał się addytywnie do
// kopii bufora sceny, a uber próbkował tę sumę z przesunięciem gorącego powietrza,
// potem ACES i sRGB. Tu bez celu pośredniego: scenę i teksturę bloomu próbkujemy
// TYM SAMYM przesuniętym UV i sumujemy (bez przesunięcia wynik jest identyczny, z
// przesunięciem różnica to interpolacja biliniowa gładkiego bloomu — pomijalna), a
// alfa dostaje max(rgb) bloomu jak przy dawnym blendzie (ONE, ONE).
//
// Zgodność BloomNode (three r183) z dawnym passem bloomu WebGL — ten sam algorytm:
// próg smoothstep(threshold, threshold + 0,01, luminancja) (bramkuje CAŁY teksel), 5 mipów
// połówkowych (Math.round), jądra 6…22 z tymi samymi współczynnikami, bloomFactors
// 1,0…0,2, lerp promienia, cele HalfFloat. Różnice (i co z nimi robimy):
//  1. kompozyt: dawny pass mnożył sumę mipów przez 3,0 („backwards compatibility with
//     previous alpha-based intensity”), BloomNode nie. Do zadania 25b gra mnożyła wyjście
//     węzła przez 3 (BLOOM_ZGODNOSC_WEBGL — obraz 1:1 z bazą WebGL). Od 25b (decyzja
//     użytkownika 2026-09-28: „do poziomu dem”) bloom gry = bloom dem WebGPU: scena + bloom
//     BEZ mnożnika, jak `acesGame(col + bloom(col, strength, radius, threshold))` w
//     dema/bronie-webgpu, rakiety-webgpu, asteroidy-webgpu i warp-webgpu (siła, promień i próg
//     z bloomConfig.js bez zmian — ~3 × strength energii teksela ponad progiem, dawniej ~9 ×);
//     efekty z dem wychodzą 1:1, bez kolan (dawne warp/bloomKnee.js i beltBloomKnee);
//  2. alfa: dawny kompozyt dawał max(rgb), BloomNode 3 × strength (stała) — alfę liczymy
//     z rgb sami;
//  3. rozmiar: BloomNode bierze bufor rysowania w KAŻDYM renderze (updateBefore) —
//     resolutionScale ≠ 1 przez nadpisane setSize (BloomGry);
//  4. aktualizacja raz na KLATKĘ rAF (NodeUpdateType.FRAME): drugi renderSingle
//     podzielonego ekranu dostałby bloom pierwszego widoku — BloomGry liczy go raz na
//     RENDER (jak dawny pass w każdym render()).
//
// Funkcje z `setLayout` są CZYSTE (bez uniformów z domknięcia — błąd r183, PLAN §3).
// WGSL nie przyjmuje smoothstep z odwróconymi krawędziami (stałe low ≥ high to błąd
// tworzenia shadera) — smoothstep(1, 0,15, t) z GLSL = 1 − smoothstep(0,15, 1, t).
//
// Zadanie 12-B (infrastruktura efektów, docs/webgpu/FX-INFRA.md §7–§8): „uber” próbkuje też
// ŹRÓDŁA ZNIEKSZTAŁCEŃ efektów (src/3d/fx/distortion.js — fala, implozja, gorące powietrze;
// przesunięcie z dyspersją ×0,82 / ×1 / ×1,22 jak dysze) i WARSTWĘ DIST (cel z przesunięciem
// w px w osiach sceny, aberracja ×1,12 / ×1 / ×0,88 jak demo broni) — tym samym przesuniętym UV
// dla sceny i bloomu, co gorące powietrze. Bez źródeł i bez warstwy obraz jest bit w bit jak
// wcześniej (przesunięcia są dokładnymi zerami). Siatka bezpieczeństwa HDR (`hdrBezpieczny`):
// NaN i ±Inf bufora sceny → 0 na wejściu bloomu i w odczytach „uber”.
import { StorageBufferAttribute, Vector2, Vector4, NodeUpdateType } from 'three/webgpu';
import BloomNode from 'three/addons/tsl/display/BloomNode.js';
import {
  Continue, Fn, If, Loop, abs, clamp, dot, exp, float, floatBitsToUint, floor, fract, int, length, max, min, mix, screenCoordinate,
  select, smoothstep, storage, texture, uint, uniform, uniformArray, uv, vec2, vec3, vec4
} from 'three/tsl';
import { uniformsAdapter, uniformNode } from './uniformy.js';
import { acesGry, agxGry, linearDoSrgb } from './kolorGry.js';
import { distortionOffset } from '../fx/distortion.js';
import { RULON, rulonInverse } from '../warp/rulon.js';
import { applyFogOfWar, createFogPostUniforms } from '../fog/fogOfWarPost.js';
import { CLOAK_SCREEN, applyCloakScreens, applyCloakView, cloakViewUniform } from '../cloak/cloakView.js';
import { barwaTarczyPoKrzywej, zastosujBlaskSlonca } from '../slonce/blaskSlonca.js';
import { zastosujPromienieWybuchu } from '../wybuchReaktora/promienie.tsl.js';

/** Ile źródeł gorącego powietrza przyjmuje uber w klatce (Core3D.pushHeatHazeWorld). */
export const MAX_HEAT_HAZE_SOURCES = 24;

// Obiektyw gry, wartości z kroku efektów bomb. Miejsce powidoku w UV ekranu, promień
// w wysokościach kadru. Zerowe natężenia omijają gałąź również w demach.
export const OPTYKA_DETONACJI = {
  kadr: uniform(new Vector4(0, 0, 0, 0)),    // x, y, promień, nadwyżka ekspozycji
  slad: uniform(new Vector4(0, 0, 0, 0))     // rgb powidoku, natężenie powidoku
};

// ── Kafle gorącego powietrza (2026-10-17, audyt renderu przy 5120 × 1440 — docs/AUDYT-render-worker-2026-10-17.md § 7.2)
// Pętla po ≤ 24 źródłach szła dla KAŻDEGO piksela, a w bitwie źródła to dysze ~4 px promienia (24 dysze — 0,16 % ekranu):
// 0,3–0,4 ms GPU postu samego przeglądu źródeł. CPU (Core3D._updatePostUniforms → heatHazeTileMask) zaznacza w kaflach
// 32 × 32 px bity źródeł, których obszar (stożek dyszy along ∈ [0,4; 7,2] R, |across| < 2,6 R; koło izotropowe R — te
// same warunki co w pętli) sięga kafla; „uber” czyta słowo swojego kafla i pomija źródła bez bitu (kafel bez źródeł — bez
// pętli). Obraz bit w bit: pominięte źródło dawało dokładne zero.
export const HEAT_TILE_PX = 32;
/** Pojemność bufora kafli (słowa u32): do ~11 500 × 11 500 px bufora; więcej — bez kafli (pełna maska w shaderze). */
export const HEAT_TILE_CAP = 1 << 17;

/**
 * LUSTRO warunków pętli źródeł: maski kafli (bit i = źródło i) dla bufora W × H px. `src` — xy środek (UV, v od dołu),
 * z promień (jednostki osi v), w siła (×4 na źródło), `dirs` — kierunek dyszy (×2; (0, 0) = izotropowe), `aspect` = uAspect,
 * `tiltCos` — cos pochylenia kamery (uHeatTilt.x: stożek i koło leżą na płaszczyźnie gry — pion ekranu = pion płaszczyzny
 * × cos; 1 — z góry). Zwraca liczbę kafli (tx · ty) albo 0 — za dużo kafli (bez kafli). Zapas 2 px na kafel.
 */
export function heatHazeTileMask(out, src, dirs, count, aspect, W, H, tiltCos = 1, tile = HEAT_TILE_PX) {
  const tx = Math.ceil(W / tile), ty = Math.ceil(H / tile);
  const n = tx * ty;
  if (!(n > 0) || n > out.length) return 0;
  out.fill(0, 0, n);
  const asp = aspect > 0 ? aspect : 1;
  const tk = tiltCos > 0 && tiltCos < 1 ? tiltCos : 1;
  for (let i = 0; i < count; i++) {
    const sx = src[i * 4], sy = src[i * 4 + 1], R = Math.max(0.0001, src[i * 4 + 2]);
    const dx = dirs[i * 2], dy = dirs[i * 2 + 1];
    let x0, x1, y0, y1;   // obwiednia w przestrzeni p = (uvGl − źródło) · (aspekt, 1)
    if (dx * dx + dy * dy > 0.25) {
      const L = Math.sqrt(dx * dx + dy * dy), ux = dx / L, uy = dy / L;
      const a0 = 0.4 * R / L, a1 = 7.2 * R / L, c = 2.6 * R / L;
      const ax0 = ux * a0, ay0 = uy * a0, ax1 = ux * a1, ay1 = uy * a1, cx = -uy * c, cy = ux * c;
      x0 = Math.min(ax0, ax1) - Math.abs(cx); x1 = Math.max(ax0, ax1) + Math.abs(cx);
      y0 = Math.min(ay0, ay1) - Math.abs(cy); y1 = Math.max(ay0, ay1) + Math.abs(cy);
    } else {
      x0 = -R; x1 = R; y0 = -R; y1 = R;
    }
    // płaszczyzna → ekran (kamera pochylona): pion × cos
    if (tk !== 1) { y0 *= tk; y1 *= tk; }
    // p → px bufora (x od lewej, y od GÓRY jak screenCoordinate), zapas 2 px
    const X0 = (sx + x0 / asp) * W - 2, X1 = (sx + x1 / asp) * W + 2;
    const Y0 = (1 - (sy + y1)) * H - 2, Y1 = (1 - (sy + y0)) * H + 2;
    if (!(X1 >= 0 && Y1 >= 0 && X0 < W && Y0 < H)) continue;
    const i0 = Math.max(0, Math.floor(X0 / tile)), i1 = Math.min(tx - 1, Math.floor(X1 / tile));
    const j0 = Math.max(0, Math.floor(Y0 / tile)), j1 = Math.min(ty - 1, Math.floor(Y1 / tile));
    const bit = (1 << i) >>> 0;
    for (let j = j0; j <= j1; j++) {
      const row = j * tx;
      for (let k = i0; k <= i1; k++) out[row + k] = (out[row + k] | bit) >>> 0;
    }
  }
  return n;
}

/** Najwięcej rozszczepienia barw (aberracji) warstwy DIST [px bufora] — ×0,12 przesunięcia, z sufitem. */
export const LAYER_ABER_MAX_PX = 2.5;

/**
 * BloomNode gry: rozmiar z bufora rysowania × resolutionScale (bloomConfig.js /
 * tuner), aktualizacja raz na render (podzielony ekran = dwa rendery w klatce),
 * haki pomiaru (kubełek 'bloom' w Core3D — bloom renderuje się w updateBefore, czyli
 * W ŚRODKU renderu postu).
 * Od zadania 23 gra liczy bloom BloomGryCompute (bloomCompute.js — ten sam algorytm w jednym
 * passie compute zamiast 12 renderów); BloomGry zostaje wzorcem parzystości
 * (scripts/webgpu/bloom-parzystosc.mjs: cele bit w bit) i testów zgodności z dawnym passem WebGL.
 */
export class BloomGry extends BloomNode {
  static get type() {
    return 'BloomGry';
  }

  constructor(inputNode, strength = 1, radius = 0, threshold = 0) {
    super(inputNode, strength, radius, threshold);
    /** Skala rozdzielczości bloomu (0,1…1) względem bufora rysowania. */
    this.resolutionScale = 1;
    /** Wołane przed i po passach bloomu (bez argumentów; przypięte raz, bez domknięć per klatka). */
    this.onRenderBegin = null;
    this.onRenderEnd = null;
    this.updateBeforeType = NodeUpdateType.RENDER;
  }

  setSize(width, height) {
    const s = Math.max(0.1, Math.min(1, Number(this.resolutionScale) || 1));
    // Rozmiary jak w kernelach gry (`rozmiaryBloomu`, zaokrąglane). BloomNode obcina w dół, więc mipy różniłyby się o piksel.
    let w = Math.round(Math.max(1, Math.floor(width * s)) / 2), h = Math.round(Math.max(1, Math.floor(height * s)) / 2);
    this._renderTargetBright.setSize(w, h);
    for (let i = 0; i < this._nMips; i++) {
      this._renderTargetsHorizontal[i].setSize(w, h);
      this._renderTargetsVertical[i].setSize(w, h);
      this._separableBlurMaterials[i].invSize.value.set(1 / w, 1 / h);
      w = Math.round(w / 2);
      h = Math.round(h / 2);
    }
  }

  updateBefore(frame) {
    if (this.onRenderBegin) this.onRenderBegin();
    const result = super.updateBefore(frame);
    if (this.onRenderEnd) this.onRenderEnd();
    return result;
  }
}

// ── Szum gorącego powietrza (hash12 / noise z UberPostShader) ────────────────
// Wejścia haszu są całkowite (floor), więc wynik nie zależy od kompilatora.
export const hazeHash12 = /*@__PURE__*/ Fn(([p]) => {
  const p3 = fract(p.xyx.mul(0.1031)).toVar();
  p3.addAssign(dot(p3, p3.yzx.add(33.33)));
  return fract(p3.x.add(p3.y).mul(p3.z));
}).setLayout({ name: 'hazeHash12', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });

export const hazeNoise = /*@__PURE__*/ Fn(([p]) => {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const a = hazeHash12(i).toVar();
  const b = hazeHash12(i.add(vec2(1.0, 0.0))).toVar();
  const c = hazeHash12(i.add(vec2(0.0, 1.0))).toVar();
  const d = hazeHash12(i.add(vec2(1.0, 1.0))).toVar();
  const u = f.mul(f).mul(vec2(3.0).sub(f.mul(2.0))).toVar();
  return mix(a, b, u.x).add(c.sub(a).mul(u.y).mul(float(1.0).sub(u.x))).add(d.sub(b).mul(u.x).mul(u.y));
}).setLayout({ name: 'hazeNoise', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });

// ── Siatka bezpieczeństwa HDR (zadanie 12-B, jak demo rakiet) ────────────────
// NaN i ±Inf (wykładnik same jedynki) → 0 per składowa; skończone wartości bez zmian (bit w
// bit — także ujemne). Test bitów zamiast x != x: WGSL pozwala kompilatorowi zakładać brak NaN
// i zwinąć porównanie, a min / max z NaN oddają drugi argument (demo zamieniało NaN w 60 000 —
// jasną plamę po bloomie). Czysta funkcja z layoutem (bez uniformów — PLAN §3).
export const hdrBezpieczny = /*@__PURE__*/ Fn(([c]) => {
  const bits = floatBitsToUint(c).toVar();
  const wykladnik = uint(0x7f800000);
  const skonczona = (b, v) => select(b.bitAnd(wykladnik).equal(wykladnik), float(0.0), v);
  return vec4(skonczona(bits.x, c.x), skonczona(bits.y, c.y), skonczona(bits.z, c.z), skonczona(bits.w, c.w));
}).setLayout({ name: 'hdrBezpieczny', type: 'vec4', inputs: [{ name: 'c', type: 'vec4' }] });

function heatTilesNode() {
  const attr = new StorageBufferAttribute(new Uint32Array(HEAT_TILE_CAP), 1);
  // Core3D pisze maski do .value.array (StorageBufferAttribute) i wysyła zakres użytych kafli
  return storage(attr, 'uint', HEAT_TILE_CAP).toReadOnly().setName('heatTiles');
}

/**
 * Uniformy postu w kształcie `material.uniforms` (adapter, uniformy.js): kod Core3D
 * ustawia `.value` jak na WebGL, bez przebudowy pipeline'u. uHeatOn zastępuje define
 * HEAT_HAZE (perfToggles.heatHaze), uSourceCount ogranicza pętlę (tablice zawsze po 24),
 * uDistLayerOn — warstwa DIST ma w tym renderze zawartość (12-B).
 * Bufory uniformów etapu: grupa obiektu + dwie tablice + blok mgły wojny = 4 (+ blok źródeł zniekształceń
 * = 5, + grupa renderu rulonu; limit 12). Mgła wojny (src/3d/fog/fogOfWarPost.js): uFogOn = 0 — gałąź pominięta.
 */
export function createPostUniforms() {
  return uniformsAdapter({
    uTime: uniform(0),
    uSourceCount: uniform(0, 'int'),
    uGlobalStrength: uniform(1.0),
    uAspect: uniform(1.0),
    uHeatOn: uniform(1.0),
    uDistLayerOn: uniform(0.0),
    // Warstwa NAKŁADKI (Core3D.overlayTarget — czujniki) ma w tym renderze zawartość.
    uOverlayLayerOn: uniform(0.0),
    // Przygaszenie obrazu od efektów (Supernowa, zadanie 19 — Core3D.fx.post.exposure): tylko
    // w gałęzi efektów (są źródła zniekształceń), przy 1 wynik bit w bit jak bez mnożenia.
    uFxExposure: uniform(1.0),
    // Krzywa tonów (próba A/B 2026-12-03, Core3D.setToneMapping / ?ton=agx): 0 — ACES gry, 1 — AgX z lookiem kontrastu
    // (kolorGry.js agxGry); x — tryb, y — ekspozycja przed AgX, z — kontrast lookiem. Przy 0 obraz bit w bit jak dawniej.
    uToneMap: uniform(new Vector4(0, 1.414, 1.4, 0)),
    // xy = środek (UV, v od dołu ekranu), z = promień w jednostkach osi v, w = siła
    uHeatSources: uniformArray(Array.from({ length: MAX_HEAT_HAZE_SOURCES }, () => new Vector4(2, 2, 0, 0)), 'vec4'),
    // kierunek wydechu dyszy w osiach kadru NA PŁASZCZYŹNIE gry (y w górę); (0, 0) = źródło izotropowe
    uHeatDirs: uniformArray(Array.from({ length: MAX_HEAT_HAZE_SOURCES }, () => new Vector2(0, 0)), 'vec2'),
    // Kamera pochylona (Core3D._updatePostUniforms — co render): x = cos, y = 1 / cos; z góry (1, 1). Stożek dyszy i koło
    // źródła leżą na płaszczyźnie gry: odstęp od źródła liczony w płaszczyźnie (pion ekranu × y), przesunięcie wraca
    // na ekran (pion × x). Wektor od zer (pułapka 46) — przed pierwszym renderem i tak ustawiony.
    uHeatTilt: uniform(new Vector2(0, 0)),
    // Kafle źródeł (heatHazeTileMask): x, y — kafle w poziomie / pionie, z — 1 = maski ważne (0 — pełna maska).
    uHeatTileGrid: uniform(new Vector4(0, 0, 0, 0)),
    uHeatTiles: heatTilesNode(),
    ...createFogPostUniforms(),
    // Wizjer maskowania gracza (src/3d/cloak/cloakView.js): wartość odświeżana co render, bez zgłoszenia — wyłączony.
    uCloakView: cloakViewUniform()
  });
}

/**
 * Węzeł wyjścia postu (RenderPipeline.outputNode, outputColorTransform = false):
 * scena (+ bloom 1:1, jak w demach WebGPU — zadanie 25b) próbkowana z przesunięciem gorącego
 * powietrza, ACES gry, LinearTosRGB. `bloomTexture` = bloomGry.getTextureNode() albo null (bloom
 * wyłączony — osobny RenderPipeline, bez kosztu passów bloomu).
 * `distortion` — blok źródeł zniekształceń efektów (`DistortionField.node`, fxFrame.js) albo null,
 * `distortionLayer` — tekstura warstwy DIST (Core3D.distortionTarget: RG, px w osiach sceny) albo
 * null; warstwa wymaga bloku (rozmiar celu z jego nagłówka) i uniformu uDistLayerOn.
 * `overlayLayer` — tekstura warstwy NAKŁADKI (Core3D.overlayTarget: premultiplied rgb + alfa pokrycia) albo null;
 * kładziona PO mgle wojny i rulonie (czujniki pokazują to, czego mgła nie odsłania), bez bloomu, przy uOverlayLayerOn.
 * `blask` — blask nowego Słońca (`src/3d/slonce/blaskSlonca.js`: uniformy i odczyt sondy zasłonięcia) albo null; siła 0 —
 * gałąź pominięta (inne strony i Słońce dawne: obraz jak bez niej).
 * @param {{ sceneTexture: any, bloomTexture?: any, uniforms: Record<string, any>, distortion?: any, distortionLayer?: any, overlayLayer?: any, blask?: any }} o
 */
export function createUberPost({ sceneTexture, bloomTexture = null, uniforms, distortion: fxBlock = null, distortionLayer = null, overlayLayer = null, blask = null }) {
  const uTime = uniformNode(uniforms.uTime);
  const uSourceCount = uniformNode(uniforms.uSourceCount);
  const uGlobalStrength = uniformNode(uniforms.uGlobalStrength);
  const uAspect = uniformNode(uniforms.uAspect);
  const uHeatOn = uniformNode(uniforms.uHeatOn);
  const uHeatSources = uniformNode(uniforms.uHeatSources);
  const uHeatDirs = uniformNode(uniforms.uHeatDirs);
  const uHeatTilt = uniforms.uHeatTilt ? uniformNode(uniforms.uHeatTilt) : null;
  const uHeatTileGrid = uniforms.uHeatTileGrid ? uniformNode(uniforms.uHeatTileGrid) : null;
  const uHeatTiles = uniforms.uHeatTiles && uHeatTileGrid ? uniformNode(uniforms.uHeatTiles) : null;
  const uDistLayerOn = uniforms.uDistLayerOn ? uniformNode(uniforms.uDistLayerOn) : null;
  const uOverlayLayerOn = uniforms.uOverlayLayerOn ? uniformNode(uniforms.uOverlayLayerOn) : null;
  const uFxExposure = uniforms.uFxExposure ? uniformNode(uniforms.uFxExposure) : null;
  const uToneMap = uniforms.uToneMap ? uniformNode(uniforms.uToneMap) : null;
  const uCloakView = uniforms.uCloakView ? uniformNode(uniforms.uCloakView) : null;
  // Mgła wojny — tylko z uniformami mgły (createPostUniforms); węzły po uniformNode.
  const fog = uniforms.uFogOn ? {} : null;
  if (fog) {
    for (const key of Object.keys(uniforms)) if (key.startsWith('uFog')) fog[key] = uniformNode(uniforms[key]);
  }

  // UV kwadu WebGPU ma v = 0 u GÓRY; źródła i przesunięcia liczymy jak w GLSL (v od dołu),
  // przesunięcie wraca do UV tekstury z odwróconą składową y.
  const toTextureUv = (offset) => vec2(offset.x, offset.y.negate());

  // Scena + bloom w punkcie (to, co dawny uber czytał z bufora po blendzie bloomu).
  // Poziom 0 jawnie (textureSampleLevel): odczyty leżą w gałęziach zależnych od piksela,
  // a cele renderu nie mają mipmap — wynik jak textureSample, bez wymogu jednolitego
  // przepływu (Firefox nie wyłącza derivative_uniformity). Odczyty = klony węzła bazowego
  // przez texture(baza, uv, poziom): jedno wiązanie tekstury na wszystkie odczyty. Baza
  // sceny ma jawne UV — węzeł z domyślnym UV mnożyłby każdy odczyt przez macierz
  // tekstury (osobny uniform mat3 na klon). Tekstura bloomu to PassTextureNode: jego
  // clone() gubi uvNode, więc .sample(uv).level(0) wróciłoby do domyślnego UV.
  const sceneBase = sceneTexture.isTextureNode === true ? sceneTexture : texture(sceneTexture, uv());
  const level0 = (base, uvNode) => texture(base, uvNode, float(0));
  // Odczyt sceny przez siatkę bezpieczeństwa (NaN / Inf → 0) — ten sam węzeł co wejście bloomu.
  const sampleScene = (uvNode) => {
    const scene = hdrBezpieczny(level0(sceneBase, uvNode));
    if (!bloomTexture) return scene;
    // Bloom 1:1 jak w demach (zadanie 25b; do 25b × 3 — BLOOM_ZGODNOSC_WEBGL), alfa + max(rgb) jak dawny blend.
    const b = level0(bloomTexture, uvNode).rgb.toVar();
    return vec4(scene.rgb.add(b), scene.a.add(max(b.r, max(b.g, b.b))));
  };
  // Warstwa DIST (baza z jawnym UV — bez macierzy tekstury), tylko z blokiem źródeł (rozmiar celu).
  const distLayerBase = (distortionLayer && fxBlock && uDistLayerOn)
    ? (distortionLayer.isTextureNode === true ? distortionLayer : texture(distortionLayer, uv()))
    : null;
  // Warstwa NAKŁADKI (baza z jawnym UV), tylko z uniformem włączenia.
  const overlayBase = (overlayLayer && uOverlayLayerOn)
    ? (overlayLayer.isTextureNode === true ? overlayLayer : texture(overlayLayer, uv()))
    : null;

  return Fn(() => {
    const uvTex = uv().toVar();
    const uvGl = vec2(uvTex.x, float(1.0).sub(uvTex.y)).toVar();
    const distortion = vec2(0.0).toVar();   // izotropowe (wybuchy, rakiety, tarcze)
    const nozzleHaze = vec2(0.0).toVar();   // dysze — z mikroskopijną dyspersją

    If(uHeatOn.greaterThan(0.5), () => {
      // Przestrzeń skorygowana aspektem: dystanse izotropowe na ekranie (promień
      // źródła jest w jednostkach osi v).
      const asp = vec2(uAspect, 1.0).toVar();
      // Kamera pochylona (uHeatTilt): odstęp od źródła w PŁASZCZYŹNIE gry (pion ekranu × 1 / cos) — koło i stożek dyszy
      // to elipsy jak rzeczy na płaszczyźnie; przesunięcie wraca na ekran (pion × cos). Z góry (1, 1) — bit w bit.
      const toPlane = uHeatTilt ? vec2(1.0, uHeatTilt.y).toVar() : null;
      const toScreen = uHeatTilt ? vec2(1.0, uHeatTilt.x).toVar() : null;
      // Maska kafla 32 × 32 px (heatHazeTileMask): bit i = źródło i może sięgać kafla; bez kafli — wszystkie źródła.
      const heatMask = uint(0xFFFFFFFF).toVar('heatMask');
      if (uHeatTiles) {
        If(uHeatTileGrid.z.greaterThan(0.5), () => {
          const tileXY = floor(screenCoordinate.xy.div(HEAT_TILE_PX));
          const tx = clamp(int(tileXY.x), int(0), int(uHeatTileGrid.x).sub(1));
          const ty = clamp(int(tileXY.y), int(0), int(uHeatTileGrid.y).sub(1));
          heatMask.assign(uHeatTiles.element(ty.mul(int(uHeatTileGrid.x)).add(tx)));
        });
      }

      If(heatMask.notEqual(uint(0)), () => {
        Loop(uSourceCount, ({ i }) => {
          If(heatMask.shiftRight(uint(i)).bitAnd(uint(1)).equal(uint(0)), () => { Continue(); });
          const src = uHeatSources.element(i).toVar();
          const radius = max(0.0001, src.z).toVar();
          const pScreen = uvGl.sub(src.xy).mul(asp);
          const p = (toPlane ? pScreen.mul(toPlane) : pScreen).toVar();
          const fi = float(i).toVar();

          // dir = kierunek wydechu w przestrzeni ekranu; (0,0) => źródło izotropowe.
          const dir = uHeatDirs.element(i).toVar();
          If(dot(dir, dir).greaterThan(0.25), () => {
            // DYSZA — maska zakłóceń z dema plazmy (dema/silniki): radius = promień wylotu.
            // Stożek 7R za dyszą (szerokość 1,25R → 2,6R), najsilniej tuż za wylotem,
            // zanik exp(−2,4 z / 10R) i gaśnięcie w drugiej połowie stożka; szum płynie
            // w dół strumienia; przesunięcie ~0,12 promienia dyszy na ekranie; szczyt
            // maski ~1R za wylotem (dysza siedzi na krawędzi kadłuba).
            const along = dot(p, dir).div(radius).toVar();
            If(along.lessThan(0.4).or(along.greaterThan(7.2)), () => { Continue(); });
            const across = dot(p, vec2(dir.y.negate(), dir.x)).div(radius).toVar();
            const halfW = mix(1.25, 2.6, clamp(along.div(7.0), 0.0, 1.0)).toVar();
            const aw = abs(across).div(halfW).toVar();
            If(aw.greaterThanEqual(1.0), () => { Continue(); });
            const mask = exp(along.negate().mul(0.24))
              .mul(float(1.0).sub(smoothstep(0.85, 1.25, halfW.div(1.8))))
              .mul(smoothstep(0.4, 1.6, along))
              .mul(float(1.0).sub(smoothstep(0.55, 1.0, aw))).toVar();
            const nc = vec2(across.mul(2.2).add(fi.mul(7.3)), along.mul(0.9).sub(uTime.mul(9.9))).toVar();
            const nx = hazeNoise(nc).mul(0.65).add(hazeNoise(nc.mul(2.03).add(vec2(7.1, 3.3))).mul(0.35));
            const ny = hazeNoise(nc.add(vec2(31.7, 11.9))).mul(0.65).add(hazeNoise(nc.mul(2.03).add(vec2(17.3, 3.9))).mul(0.35));
            const off = vec2(nx, ny).mul(2.0).sub(1.0).mul(mask.mul(src.w).mul(uGlobalStrength).mul(radius).mul(0.12));
            nozzleHaze.addAssign(toScreen ? off.div(asp).mul(toScreen) : off.div(asp));
            Continue();
          });

          const maxExt = radius.mul(3.4).toVar();
          If(abs(p.x).greaterThan(maxExt).or(abs(p.y).greaterThan(maxExt)), () => { Continue(); });
          const t = length(p).div(radius).toVar();
          If(t.greaterThanEqual(1.0), () => { Continue(); });

          // Źródło izotropowe: drobny szum adwektowany (dwie niezależne składowe).
          const k = float(3.0).div(radius);
          const nc = vec2(p.x.negate().mul(k).add(fi.mul(5.19)), p.y.mul(k).sub(uTime.mul(2.2))).toVar();
          const n1 = hazeNoise(nc).mul(0.65).add(hazeNoise(nc.mul(2.17).add(11.3)).mul(0.35));
          const n2 = hazeNoise(nc.mul(1.31).add(vec2(5.2, 8.7))).mul(0.65).add(hazeNoise(nc.mul(2.9).add(vec2(1.7, 9.2))).mul(0.35));
          const wob = vec2(n1, n2).sub(0.5).toVar();
          // smoothstep(1.0, 0.15, t) z GLSL (odwrócone krawędzie) = 1 − smoothstep(0.15, 1.0, t)
          const fall = float(1.0).sub(smoothstep(0.15, 1.0, t)).mul(smoothstep(0.0, 0.1, t));
          const ampl = src.w.mul(fall).mul(uGlobalStrength);
          const disp = vec2(wob.x.negate().mul(1.4), wob.y.mul(0.6)).mul(ampl.mul(0.0035));
          distortion.addAssign(toScreen ? disp.div(asp).mul(toScreen) : disp.div(asp));
        });
      });

      distortion.assign(clamp(distortion, vec2(-0.022), vec2(0.022)));
      nozzleHaze.assign(clamp(nozzleHaze, vec2(-0.012), vec2(0.012)));
    });

    // Dysze: mikroskopijna dyspersja (trzy odczyty); poza strefą dysz jeden odczyt.
    const sceneColor = vec4(0.0).toVar();
    const zDyszami = () => {
      If(dot(nozzleHaze, nozzleHaze).greaterThan(1.0e-12), () => {
        const base = uvTex.add(toTextureUv(distortion)).toVar();
        const nh = toTextureUv(nozzleHaze).toVar();
        const cr = sampleScene(base.add(nh.mul(0.82))).r;
        const cg = sampleScene(base.add(nh)).toVar();
        const cb = sampleScene(base.add(nh.mul(1.22))).b;
        sceneColor.assign(vec4(cr, cg.g, cb, cg.a));
      }).Else(() => {
        sceneColor.assign(sampleScene(uvTex.add(toTextureUv(distortion))));
      });
    };

    if (!fxBlock) {
      zDyszami();
    } else {
      // Źródła zniekształceń efektów (12-B) — tylko gdy w tym renderze są (licznik bloku) albo
      // warstwa DIST ma zawartość; inaczej dawna ścieżka co do instrukcji (obraz bit w bit jak
      // przed 12-B — kontrola A w scripts/webgpu/efekty-kontrola.mjs). fxOff.xy — całe przesunięcie
      // UV tekstury (y w dół), zw — jego część z dyspersją (×0,82 / ×1 / ×1,22 jak dysze). Warstwa
      // DIST: przesunięcie w px w osiach sceny (x w prawo, y w górę) — próbka z p − o w osiach sceny
      // w OBU osiach (demo broni odejmowało je od UV ekranu, co w osi y odwracało kierunek),
      // aberracja ×1,12 / ×1 / ×0,88 jak demo, najwyżej LAYER_ABER_MAX_PX (fale broni mają ją mniejszą — bez
      // zmian); rozmiar celu z nagłówka bloku. B / A warstwy — maskowanie (src/3d/cloak/cloakTSL.js): B > 0 maska
      // heksa-ekranu, A śnieg (cloakView.js — na ekranie zamiast aberracji stałe rozszczepienie R / B jak
      // w kineskopie, kanał leży setki px dalej), B < 0 refrakcja kadłuba bez ekranu — bez rozszczepienia (cienka
      // poświata brzegu w soczewce rozpadała się na tęczę).
      const layerOn = uDistLayerOn ? uDistLayerOn.greaterThan(0.5) : null;
      const fxOn = layerOn ? fxBlock.element(0).x.greaterThan(0.5).or(layerOn) : fxBlock.element(0).x.greaterThan(0.5);
      If(fxOn, () => {
        const fxOff = distortionOffset(fxBlock, uvTex).toVar();
        const layerOff = vec2(0.0).toVar();
        const layerAber = vec2(0.0).toVar();
        const cloakTv = vec2(0.0).toVar();
        if (distLayerBase) {
          If(layerOn, () => {
            const size = max(fxBlock.element(1).xy, vec2(1.0));
            const o = level0(distLayerBase, uvTex).toVar();
            layerOff.assign(vec2(o.x.negate(), o.y).div(size));
            cloakTv.assign(clamp(o.zw, vec2(0.0), vec2(1.0)));
            const tvK = clamp(cloakTv.x.add(cloakTv.y).mul(6.0), 0.0, 1.0);
            const cloakRefract = select(o.z.lessThan(-0.0002), float(0.0), float(1.0));
            const ab = layerOff.mul(0.12).toVar();
            ab.mulAssign(min(1.0, float(LAYER_ABER_MAX_PX).div(max(length(ab.mul(size)), 1e-6))));
            layerAber.assign(ab.mul(float(1.0).sub(tvK)).mul(cloakRefract).add(vec2(tvK.mul(CLOAK_SCREEN.splitPx).div(size.x), 0.0)));
          });
        }
        const base = uvTex.add(toTextureUv(distortion)).add(fxOff.xy.sub(fxOff.zw)).add(layerOff).toVar();
        const nh = toTextureUv(nozzleHaze).add(fxOff.zw).toVar();
        If(dot(nh, nh).add(dot(layerOff, layerOff)).greaterThan(1.0e-12), () => {
          const cr = sampleScene(base.add(nh.mul(0.82)).add(layerAber)).r;
          const cg = sampleScene(base.add(nh)).toVar();
          const cb = sampleScene(base.add(nh.mul(1.22)).sub(layerAber)).b;
          sceneColor.assign(vec4(cr, cg.g, cb, cg.a));
        }).Else(() => {
          sceneColor.assign(sampleScene(base));
        });
        // Przygaszenie od efektów (implozja Supernowej) — tylko przy źródłach; 1 = bez zmian.
        if (uFxExposure) sceneColor.rgb.mulAssign(uFxExposure);
        // Heksy-ekrany maskowania: luminofor, linie, śnieg (tylko piksele ekranów).
        if (distLayerBase) {
          If(cloakTv.x.add(cloakTv.y).greaterThan(1.0e-4), () => {
            applyCloakScreens(sceneColor, cloakTv, uvTex, max(fxBlock.element(1).xy, vec2(1.0)), uTime);
          });
        }
      }).Else(zDyszami);
    }

    // Rulon warpa (src/3d/warp/rulon.js — cała gra zgina się w wierzchołkach): przyciemnienie przy
    // horyzoncie walca i zanik za nim RAZ na piksel (odwrotność rulonu), zamiast w każdym materiale.
    // Odwrotność liczona raz: punkt płaski (xy, px od środka, y w górę) bierze też mgła wojny.
    const rulonOn = RULON.k.greaterThan(1e-7);
    const rulonInv = vec3(0.0, 0.0, 1.0).toVar();
    If(rulonOn, () => {
      const q = vec2(uv().x.sub(0.5).mul(RULON.viewHalf.x.mul(2.0)), float(0.5).sub(uv().y).mul(RULON.viewHalf.y.mul(2.0)));
      rulonInv.assign(rulonInverse(q));
    });
    // Mgła wojny (przed przyciemnieniem rulonu — mgła gnie się ze światem).
    if (fog) {
      const flatPx = select(rulonOn, rulonInv.xy,
        vec2(uvTex.x.sub(0.5).mul(fog.uFogBuf.x), float(0.5).sub(uvTex.y).mul(fog.uFogBuf.y)));
      applyFogOfWar(fog, sceneColor, uvTex, flatPx);
    }
    If(rulonOn, () => {
      sceneColor.rgb.mulAssign(rulonInv.z);
    });

    // Promienie wybuchu reaktora (nowa gra): cień sylwetek w jego świetle — przed blaskiem, który zdejmuje znaczniki z alfy.
    if (blask?.promienie) zastosujPromienieWybuchu(blask.promienie, sceneColor, uvTex, uAspect);
    // Blask nowego Słońca (nowa gra): poświata, gwiazda, promienie, smuga, odbicia, welon — × widoczność z sondy.
    const wTarczy = blask ? zastosujBlaskSlonca(blask, sceneColor, uvTex, uAspect) : null;

    // Optyka przed nakładką i krzywą tonów. Wspólny post dla ACES i AgX, bez kopii
    // poprzedniej klatki. Powidok to ślad najjaśniejszej części błysku na matrycy.
    const { kadr, slad } = OPTYKA_DETONACJI;
    If(kadr.w.add(slad.w).greaterThan(0.0001), () => {
      const xy = uvTex.sub(kadr.xy).mul(vec2(uAspect, 1)).div(max(kadr.z, 0.001));
      const d2 = dot(xy, xy).toVar();
      const plama = exp(d2.mul(-1.9)).add(exp(d2.mul(-0.3)).mul(0.2));
      sceneColor.rgb.mulAssign(kadr.w.add(1.0));
      sceneColor.rgb.addAssign(vec3(1.0, 0.977, 0.94).mul(kadr.w.mul(0.018)));
      sceneColor.rgb.addAssign(slad.rgb.mul(slad.w).mul(plama));
    });

    // Nakładka czujników (src/3d/czujniki/): premultiplied „over” po mgle wojny — rgb + scena × (1 − alfa).
    if (overlayBase) {
      If(uOverlayLayerOn.greaterThan(0.5), () => {
        const ov = hdrBezpieczny(level0(overlayBase, uvTex)).toVar();
        sceneColor.rgb.assign(sceneColor.rgb.mul(float(1.0).sub(clamp(ov.a, 0.0, 1.0))).add(max(ov.rgb, vec3(0.0))));
      });
    }

    // Wizjer maskowania gracza (na „szybie” — po rulonie, przed ACES); wyłączony = gałąź pominięta.
    if (uCloakView) applyCloakView(uCloakView, sceneColor, uvTex, uAspect);

    if (uToneMap) {
      const toned = vec3(0.0).toVar();
      If(uToneMap.x.greaterThan(0.5), () => {
        toned.assign(agxGry(sceneColor.rgb, uToneMap.y, uToneMap.z));
      }).Else(() => {
        toned.assign(acesGry(sceneColor.rgb));
      });
      // barwa tarczy Słońca po krzywej tonów (nowa gra; blaskSlonca.js) — wypalone piksele przy tarczy ku barwie Słońca
      if (blask) barwaTarczyPoKrzywej(blask, toned, wTarczy, sceneColor.rgb);
      return vec4(linearDoSrgb(toned), sceneColor.a);
    }
    if (blask) {
      const toned = acesGry(sceneColor.rgb).toVar();
      barwaTarczyPoKrzywej(blask, toned, wTarczy, sceneColor.rgb);
      return vec4(linearDoSrgb(toned), sceneColor.a);
    }
    return vec4(linearDoSrgb(acesGry(sceneColor.rgb)), sceneColor.a);
  })();
}
