// src/3d/planet3d.assets.tsl.js
//
// Materiały tła i ciał niebieskich w TSL (port WebGPU, zadanie 05; docs/webgpu/PLAN.md §3).
// Odpowiednik dawnego GLSL z planet3d.assets.js: powierzchnia planety (dzień/noc, mapa
// normalnych Ziemi, mgiełka, analityczny pas cienia ringu, uPlanetBloom), chmury Ziemi,
// poświata planet tła i księżyców (powłoka BackSide), poświata limbu planet przy ringu
// (createRingAtmosphere — model atmosfery z tła menu), słońce (kula z szumem fbm), mgławica
// (NebulaSystem) i gwiazdy z paralaksą warstw (StarSystem). Obraz 1:1 z WebGL — te same wzory
// w tej samej kolejności działań; odstępstwa tylko tam, gdzie WGSL liczyłby inaczej niż
// baza (potęgi całkowite mnożeniem — pow z ujemną podstawą to NaN; podstawa potęgi z varyingu
// obcięta do ≥ 0 — MSAA ekstrapoluje varyingi poza trójkąt).
//
// GRAF NA RODZAJ, WARTOŚCI NA OBIEKT (jak kadłuby 04 i tarcze 14). Planety, księżyce i ich
// poświaty to kilkanaście obiektów o tym samym shaderze — w WebGL wspólny program z cache po
// źródle. Tu graf każdego rodzaju (powierzchnia, chmury, poświata, poświata limbu, słońce)
// powstaje RAZ, a każde ciało dostaje lekki PlanetBodyNodeMaterial z tymi samymi węzłami (jeden
// NodeBuilder na rodzaj). Wartości per ciało zostają w `material.uniforms` (obiekty `{ value }`
// jak w ShaderMaterial — kod aktualizacji w planet3d.assets.js, devTools i tło menu bez zmian),
// węzły czytają je przy rysowaniu obiektu (`uniform().onObjectUpdate`), tekstury przez
// PlanetObjectTextureNode (`texture().onObjectUpdate()` w r183 nie działa — PLAN §3).
// Mgławica i gwiazdy są pojedyncze: węzły `uniform()` / `texture()` za adapterem uniformów
// (src/3d/tsl/uniformy.js).
//
// GWIAZDY. WebGPU rysuje punkty zawsze po 1 px, więc dawne THREE.Points z gl_PointSize to
// kwadraty instancjonowane (InstancedBufferGeometry: kwadrat 4 wierzchołki + dane gwiazd
// w JEDNYM przeplecionym buforze instancji — limit 8 buforów wierzchołków, PLAN §3). Kwadrat
// = kwadrat punktu z GL: środek w pozycji gwiazdy, bok gl_PointSize obcięty do ≥ 1 px (WebGL /
// ANGLE: ALIASED_POINT_SIZE_RANGE 1…1024), gl_PointCoord z rogów (t w dół, jak w GL).
// Rozciąganie w skoku: od zadania 22 smugi warpa „Nurt” (src/3d/warp/stars.js — płaskie wzdłuż
// kursu, front wyjścia; dawne rozciąganie i „bicz” z WebGL usunięte). Zgięcie tła w warpie
// liczy materiał mgławicy (src/3d/warp/skyBend.js). Bez warpa oba materiały liczą to samo co
// przed 22 (gałęzie po jednolitych warunkach z uniformów).
//
// Zasady TSL portu (PLAN §3): funkcje z setLayout CZYSTE (tu tylko hasze i szum słońca);
// próbkowanie tekstur i pochodne poza gałęziami — wybór wyniku przez select(); discard na końcu.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, Discard,
  float, int, vec2, vec3, vec4, ivec3, uvec3, uniform, attribute, varying,
  positionLocal, positionGeometry, normalLocal, uv,
  modelWorldMatrix, modelWorldMatrixInverse, modelViewMatrix, modelViewProjection, cameraProjectionMatrix, cameraViewMatrix, cameraPosition, cameraWorldMatrix,
  transformNormalToView, screenCoordinate, screenSize, viewportSize,
  abs, atan, clamp, cos, sin, dot, exp, exp2, floor, fract, length, log2, max, min, mix, mod, normalize, pow,
  select, smoothstep, sqrt, step, distance, dFdx, dFdy, fwidth, texture, varyingProperty, uint, screenUV
} from 'three/tsl';
import { uniformNode } from './tsl/uniformy.js';
import { BLOOM_DEFAULTS } from './bloomConfig.js';
import { WARP_STARS } from './warp/stars.js';
import { STAR_PARALLAX_LAYERS, STAR_MID_SPHERE } from './starParallax.js';
import { WARP_SKY_BEND, warpSkyBendOffset } from './warp/skyBend.js';
import { RULON, rulonInverse } from './warp/rulon.js';
import { acesGry } from './tsl/kolorGry.js';
import { acesGryInv } from './skybake/skyGameColor.js';
import { skyStarField } from './skyStars.tsl.js';

// Siatka tekseli tła dla gwiazd ekranowych (rozmiar tekstury wypiekacza: płaszczyzna NebulaSystem 1,6 : 1).
const SKY_STAR_TEX = vec2(5120, 3200);
// ── Maska słońca: JEDNO miejsce dla planet, chmur, poświat, mgławicy i gwiazd ──
// Biblioteka TSL maski (zadanie 03, sunShadowMask.js): odczyt po screenUV, wspólne węzły uniformów
// w grupie renderu. Planety tła (perspektywa, z = −50 000) maski nie czytają (uSunShadowRecv = 0 —
// maska liczona w płaszczyźnie gry trafiałaby w nie obok), ciała przy ringu (pass ortho) — tak;
// mgławica i gwiazdy dostają długą smugę tła.
import { sunShaftBackdrop, sunVisibility } from './sunShadowMask.js';
import { alfaCiala } from './slonce/zaSloncem.tsl.js';
// cień ciał 3D (nowa gra): powierzchnia / powietrze ciała nie dostaje cienia od SIEBIE — `sunVisibility({ wlasnaKula })`
const POWIERZCHNIA_CIALA = Object.freeze({ wlasnaKula: 1.05 });
const POWIETRZE_CIALA = Object.freeze({ wlasnaKula: 1.8 });
// Wielki gryz Ziemi: wycięcie kuli i łata (ściany, dno, kołnierz) — uPitMode 1 / 2, earthBite.tsl.js.
import { earthBiteCoords, earthBiteEast, earthBiteShade, EARTH_BITE_TSL } from './earthBite.tsl.js';
// Żywa atmosfera Jowisza (rodzaj 'jupiter' = graf powierzchni z barwą dnia z przepływu, jupiterAtmosphere.tsl.js).
import { JUPITER_UNIFORM_KEYS, jupiterFlowDayColor } from './jupiterAtmosphere.tsl.js';
// Żywa atmosfera Saturna (rodzaj 'saturn' — ten sam silnik gazowych olbrzymów z czapami polarnymi, saturnAtmosphere*.js).
import { SATURN_UNIFORM_KEYS, saturnFlowDayColor } from './saturnAtmosphere.tsl.js';

export const STAR_PLANET_MASK_CAP = 12;

// Liczniki (testy, spis): `materials` — lekkie materiały per ciało, `builds` — budowy
// NodeBuildera (ma ich być tyle co rodzajów × kontekstów renderu, nie tyle co ciał).
export const PLANET_TSL_STATS = {
  materials: { surface: 0, jupiter: 0, saturn: 0, clouds: 0, atmosphere: 0, ringAtmosphere: 0, sun: 0, sunCorona: 0 },
  builds: { surface: 0, jupiter: 0, saturn: 0, clouds: 0, atmosphere: 0, ringAtmosphere: 0, sun: 0, sunCorona: 0 }
};

export const PLANET_MATERIAL_NAMES = Object.freeze({
  surface: 'PlanetSurface',
  jupiter: 'PlanetSurfaceJupiter',
  saturn: 'PlanetSurfaceSaturn',
  clouds: 'PlanetClouds',
  atmosphere: 'PlanetAtmosphere',
  ringAtmosphere: 'RingPlanetAtmosphere',
  sun: 'SunSurface',
  sunCorona: 'SunCorona',
  nebula: 'GameNebula',
  stars: 'GameStars'
});

// gl_FragCoord.xy z WebGL: wiersze od DOŁU celu (screenCoordinate w WebGPU liczy y od góry).
const fragCoordGL = () => vec2(screenCoordinate.x, screenSize.y.sub(screenCoordinate.y));

// ── Wartości per obiekt ─────────────────────────────────────────────────────────
// Węzeł wspólny dla wszystkich materiałów rodzaju, wartość z material.uniforms[klucz].value
// rysowanego obiektu. Typ: 'float' | 'vec2' | 'vec3' | 'vec4'.
function perObject(key, type) {
  const init = type === 'vec4' ? new THREE.Vector4()
    : (type === 'vec3' ? new THREE.Vector3() : (type === 'vec2' ? new THREE.Vector2() : 0));
  return uniform(init, type).onObjectUpdate(({ material }) => material.uniforms[key].value);
}

function perObjectUniforms(keys) {
  const U = {};
  for (const [key, type] of Object.entries(keys)) U[key] = perObject(key, type);
  return U;
}

// Tekstura per obiekt (mapy planety, chmury). `texture().onObjectUpdate()` w three r183 NIE działa:
// TextureNode.setup sam ustawia updateType (OBJECT tylko przy macierzy uv), a NodeBuilder zbiera
// węzły do aktualizacji po budowie — każde ciało próbkowałoby teksturę z chwili budowy. Stąd
// updateType na stałe OBJECT i własne update() (wzór HullObjectTextureNode, hexShips3D.tsl.js).
class PlanetObjectTextureNode extends THREE.TextureNode {
  static get type() {
    return 'PlanetObjectTextureNode';
  }

  get updateType() {
    return THREE.NodeUpdateType.OBJECT;
  }

  set updateType(_value) { /* stałe OBJECT — patrz wyżej */ }

  update(frame) {
    // Bez tekstury w materiale (np. mapa nocy planety bez nocy) — zastępcza.
    const value = frame.material?.uniforms?.[this.planetKey]?.value;
    this.value = (value && value.isTexture === true) ? value : this.planetFallback;
  }

  clone() {
    const node = super.clone();
    node.planetKey = this.planetKey;
    node.planetFallback = this.planetFallback;
    return node;
  }
}

function perObjectTexture(key, placeholder, uvNode) {
  const node = new PlanetObjectTextureNode(placeholder, uvNode);
  node.planetKey = key;
  node.planetFallback = placeholder;
  return node;
}

// Tekstury zastępcze. Filtr liniowy: TSL wybiera ścieżkę próbkowania z tekstury obecnej przy
// BUDOWIE (NEAREST = textureLoad). Osobny obiekt na każde wiązanie (TextureNode dzieli wiązanie
// po uuid tekstury). Wartość (0, 0, 0, 1) jak pusty sampler w WebGL.
function placeholderTexture(colorSpace) {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.colorSpace = colorSpace;
  t.needsUpdate = true;
  return t;
}
const PLACEHOLDER = {
  day: placeholderTexture(THREE.SRGBColorSpace),
  night: placeholderTexture(THREE.SRGBColorSpace),
  specular: placeholderTexture(THREE.NoColorSpace),
  normal: placeholderTexture(THREE.NoColorSpace),
  clouds: placeholderTexture(THREE.SRGBColorSpace)
};

// ── Hasze i szum (funkcje czyste) ──────────────────────────────────────────────
// hash12 (Dave Hoskins) — dither terminatora z gl_FragCoord.
const hash12 = /*@__PURE__*/ Fn(([p]) => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar();
  p3.addAssign(dot(p3, p3.yzx.add(33.33)));
  return fract(p3.x.add(p3.y).mul(p3.z));
}).setLayout({ name: 'planetHash12', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });

// Słońce: hasz CAŁKOWITY 3D (beltNoiseHashU, asteroids/rockNoise.js) — tańszy od sin-fract przy kilkunastu oktawach na
// kadrze pełnym słońca; wklejany (bez layoutu — pułapka 35: funkcja z layoutem wołająca inną z layoutem). i32 → u32 to
// w WGSL przepisanie bitów, więc ujemne węzły kraty działają.
const sunHashU = (c) => {
  const q = uvec3(c).mul(uvec3(1597334673, 3812015801, 2798796415)).toVar();
  const h = q.x.bitXor(q.y).bitXor(q.z).mul(uint(1597334673)).toVar();
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  h.assign(h.mul(uint(2246822519)));
  h.assign(h.bitXor(h.shiftRight(uint(13))));
  return h;
};

// Szum gradientowy 3D (gradient z haszu: trzy pola po 10 bitów), wygładzenie kwintyczne; wynik ~[−1, 1].
const sunGNoise = /*@__PURE__*/ Fn(([p]) => {
  const i = ivec3(floor(p)).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6.0).sub(15.0)).add(10.0)).toVar();
  const g = (x, y, z) => {
    const h = sunHashU(i.add(ivec3(x, y, z)));
    const gr = vec3(
      float(h.bitAnd(uint(1023))),
      float(h.shiftRight(uint(10)).bitAnd(uint(1023))),
      float(h.shiftRight(uint(20)).bitAnd(uint(1023)))
    ).mul(2.0 / 1023.0).sub(1.0);
    return dot(gr, f.sub(vec3(x, y, z)));
  };
  return mix(
    mix(mix(g(0, 0, 0), g(1, 0, 0), u.x), mix(g(0, 1, 0), g(1, 1, 0), u.x), u.y),
    mix(mix(g(0, 0, 1), g(1, 0, 1), u.x), mix(g(0, 1, 1), g(1, 1, 1), u.x), u.y),
    u.z
  ).mul(1.5);
}).setLayout({ name: 'sunGNoise', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });

// Wielka plazma słońca: n oktaw (wklejane — pułapka 35).
const sunPlasmaFbm = (p0, octaves) => {
  const f = float(0.0).toVar();
  const amp = float(0.5).toVar();
  const p = vec3(p0).toVar();
  Loop(octaves, () => {
    f.addAssign(amp.mul(sunGNoise(p)));
    p.mulAssign(2.02);
    amp.mulAssign(0.5);
  });
  return f;
};

// Komórki ziarnistości: Worley 3D (3 × 3 × 3 komórek kraty, punkt w komórce z haszu) → vec3(F1, F2, jasność komórki).
// Czysta funkcja z layoutem; hasz wklejany (pułapka 35).
const sunCells = /*@__PURE__*/ Fn(([p]) => {
  const ip = ivec3(floor(p)).toVar();
  const fp = fract(p).toVar();
  const f1 = float(9.0).toVar();
  const f2 = float(9.0).toVar();
  const r1 = float(0.5).toVar();
  Loop(
    { start: -1, end: 1, condition: '<=', name: 'cz' },
    { start: -1, end: 1, condition: '<=', name: 'cy' },
    { start: -1, end: 1, condition: '<=', name: 'cx' },
    ({ cx, cy, cz }) => {
      const c = ivec3(cx, cy, cz).toVar();
      const h = sunHashU(ip.add(c)).toVar();
      const o = vec3(
        float(h.bitAnd(uint(1023))),
        float(h.shiftRight(uint(10)).bitAnd(uint(1023))),
        float(h.shiftRight(uint(20)).bitAnd(uint(1023)))
      ).mul(0.8 / 1023.0).add(0.1);
      const d = vec3(c).add(o).sub(fp).toVar();
      const dd = dot(d, d).toVar();
      r1.assign(select(dd.lessThan(f1), float(h.mul(uint(747796405)).shiftRight(uint(24))).div(255.0), r1));
      f2.assign(min(f2, max(f1, dd)));
      f1.assign(min(f1, dd));
    }
  );
  return vec3(sqrt(f1), sqrt(f2), r1);
}).setLayout({ name: 'sunCells', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }] });

// ── Wspólne kawałki (wklejane — zależą od uniformów) ────────────────────────────
// Analityczny cień ringu na tarczy (pas od nawietrznej, słonecznej strony): promień do słońca
// w płaszczyźnie gry z punktu tarczy wychodzi z okręgu ringu po drodze rsT — im bliżej, tym
// głębiej. `lit` = oświetlenie punktu (terminator), mnoży zasięg cienia.
function applyRingShadow(color, worldPos, lit, U) {
  If(U.uRingShadowStrength.greaterThan(0.0005).and(U.uRingShadowRadius.greaterThan(1.0)), () => {
    const rsP = worldPos.xy.sub(U.uRingShadowCenter).toVar();
    const rsSun = U.sunPosition.xy.sub(worldPos.xy).toVar();
    const rsLen = length(rsSun).toVar();
    If(rsLen.greaterThan(1.0), () => {
      const rsD = rsSun.div(rsLen).toVar();
      const rsB = dot(rsP, rsD).toVar();
      const rsC = dot(rsP, rsP).sub(U.uRingShadowRadius.mul(U.uRingShadowRadius)).toVar();
      const rsDisc = rsB.mul(rsB).sub(rsC).toVar();
      If(rsC.lessThan(0.0).and(rsDisc.greaterThan(0.0)), () => {
        const rsT = rsB.negate().add(sqrt(rsDisc));
        const rsShade = float(1.0).sub(smoothstep(0.0, max(1.0, U.uRingShadowReach), rsT)).mul(U.uRingShadowStrength).mul(lit);
        color.mulAssign(float(1.0).sub(clamp(rsShade, 0.0, 0.95)));
      });
    });
  });
}

// ── Słońce przez atmosferę: pas zachodu (2026-10-06) ───────────────────────────
// Noc planet jest czarna i nieprzezroczysta (zasłania tło), świecą na niej tylko miasta; dawne
// światło otoczenia (uAmbient), szeroki terminator (uSunWrap) i nocna poświata dawały widoczną
// szaroniebieską noc. Pas zachodu nie jest doklejonym kolorem: promienie słońca idą przez
// atmosferę planety — masa powietrza rośnie ku horyzontowi (Rozenberg: ~40 przy słońcu na
// horyzoncie), więc światło przy terminatorze traci najpierw błękit (Ziemia: złoto → pomarańcz →
// czerwień, Mars z odwrotnym współczynnikiem — błękitny zachód). Współczynniki to uHazeBeta ×
// uHazeStrength planety (te same co mgiełka), planety bez mgiełki mają zwykły terminator.
// Dzień ponad ~30° nad horyzontem bez zmian (SUNSET.m0). Powietrze nad gruntem widzi słońce jeszcze
// za terminatorem gruntu (horyzont z wysokości, SUNSET.airDip) — zmierzchowa łuna za linią cienia.
// Łuna zachodu (glow*): powietrze w pasie wokół terminatora świeci barwą przepuszczonego światła
// (sama barwa T / max(T): od dnia złoto → pomarańcz → czerwień), najjaśniej tuż za terminatorem
// gruntu, gdzie grunt już ciemny; grubość optyczna z masy powietrza wzdłuż wzroku (glowDepth) —
// mocniej ku brzegowi tarczy.
export const SUNSET = Object.freeze({
  tau: 2.15, m0: 1.8, airDip: 0.06, cloudDip: 0.015,
  glow: 0.17, glowAt: 0.05, glowWidth: 0.09, glowDepth: 0.35
});

// Masa powietrza dla sinusa wysokości słońca (Rozenberg 1966); słońce pod horyzontem jak na nim.
function airmassOf(mu) {
  const m = max(mu, 0.0);
  return float(1.0).div(m.add(exp(m.mul(-11.0)).mul(0.025)));
}

// Przepuszczalność atmosfery dla promieni słońca (rgb) przy sinusie wysokości `mu`.
export function sunTransmittance(mu, U) {
  const k = U.uHazeBeta.mul(U.uHazeStrength.mul(SUNSET.tau));
  return exp(k.mul(max(airmassOf(mu).sub(SUNSET.m0), 0.0)).negate());
}

// Łuna zachodu (rgb, addytywnie): `muAir` = sinus wysokości słońca nad powietrzem punktu,
// `viewAirmass` = masa powietrza wzdłuż wzroku (z uHazeStrength), `lit` = maska cienia. Rzadka
// atmosfera (Mars, uHazeStrength 0,32) świeci słabiej — jasność × uHazeStrength.
export function sunsetGlow(muAir, viewAirmass, lit, U) {
  const t = sunTransmittance(muAir, U).toVar();
  const hue = t.div(max(max(t.r, max(t.g, t.b)), 1e-4));
  const d = muAir.sub(SUNSET.glowAt).div(SUNSET.glowWidth);
  const band = exp(d.mul(d).negate()).mul(smoothstep(-0.07, 0.03, muAir));
  const depth = float(1.0).sub(exp(viewAirmass.mul(-SUNSET.glowDepth)));
  return hue.mul(band.mul(depth).mul(lit).mul(U.uHazeStrength).mul(SUNSET.glow));
}

// ── Graf: powierzchnia planety (dawny EARTH_FRAGMENT) ───────────────────────────
const SURFACE_KEYS = {
  uPlanetBloom: 'float', sunPosition: 'vec3', hasNightTexture: 'float',
  uBrightness: 'float', uSpecular: 'float', uSunIntensity: 'float',
  uHazeStrength: 'float', uHazeColor: 'vec3', uHazeBeta: 'vec3',
  uRingShadowStrength: 'float', uRingShadowRadius: 'float', uRingShadowReach: 'float', uRingShadowCenter: 'vec2',
  uSunShadowRecv: 'float', uPitMode: 'float', uBite: 'vec4'
};

// `flow` (rodzaj 'jupiter'): barwa dnia z przepływu atmosfery zamiast próbki mapy — reszta grafu bez zmian.
function buildSurfaceGraph(flow = null) {
  const U = perObjectUniforms(flow ? { ...SURFACE_KEYS, ...flow.keys } : SURFACE_KEYS);
  // Pozycja z modelViewMatrix (highPrecision: składana w double na CPU, jak w WebGL) — Ziemia
  // i Mars leżą w passie ortho przy 5–10 mln j.; pozycja świata (float32) tylko do światła.
  const vNormal = varying(transformNormalToView(normalLocal), 'vPlanetNormal');
  const vWorldPosition = varying(modelWorldMatrix.mul(vec4(positionLocal, 1.0)).xyz, 'vPlanetWorld');
  const vViewPosition = varying(modelViewMatrix.mul(vec4(positionLocal, 1.0)).xyz.negate(), 'vPlanetView');
  const vUv = uv();
  const vLocal = varying(positionLocal, 'vPlanetLocal');
  const dayTex = perObjectTexture('dayTexture', PLACEHOLDER.day, vUv);
  const nightTex = perObjectTexture('nightTexture', PLACEHOLDER.night, vUv);
  const specTex = perObjectTexture('specularTexture', PLACEHOLDER.specular, vUv);
  const normalTex = perObjectTexture('normalTexture', PLACEHOLDER.normal, vUv);

  const fragmentNode = Fn(() => {
    const hasNight = U.hasNightTexture.greaterThan(0.5);
    const viewDir = normalize(vViewPosition).toVar();
    const sunViewPosition = cameraViewMatrix.mul(vec4(U.sunPosition, 1.0)).xyz;
    const lightDir = normalize(sunViewPosition.add(vViewPosition)).toVar();
    const halfVector = normalize(lightDir.add(viewDir)).toVar();

    // Mapa normalnych (tylko Ziemia, hasNightTexture) — pochodne i próbka poza gałęzią, wybór select().
    const rawN = normalTex.xyz.mul(2.0).sub(1.0);
    const mapN = vec3(rawN.xy.mul(0.8), rawN.z).toVar();
    const q0 = dFdx(vViewPosition.negate()).toVar();
    const q1 = dFdy(vViewPosition.negate()).toVar();
    const st0 = dFdx(vUv).toVar();
    const st1 = dFdy(vUv).toVar();
    const S = normalize(q0.mul(st1.y).sub(q1.mul(st0.y)));
    const T = normalize(q0.negate().mul(st1.x).add(q1.mul(st0.x)));
    const geoN = normalize(vNormal).toVar();
    const mappedNormal = normalize(S.mul(mapN.x).add(T.mul(mapN.y)).add(geoN.mul(mapN.z)));
    // Hak powierzchni rodzaju (tylko rodzaje dopisane `registerPlanetFlowKind` z `surface` — planety generatora):
    // własna normalna, cień terenu, barwa dnia, maska wody i świecenie. Bez haka graf (i WGSL) jak dawniej.
    const hook = flow?.surface ? flow.surface({ U, uv: vUv, local: vLocal, geoN, worldPos: vWorldPosition, dayTex, specTex, nightTex }) : null;
    const normal = (hook?.normal ? hook.normal : select(hasNight, mappedNormal, geoN)).toVar();

    // Gryz (tylko Ziemia): współrzędne gryzu fragmentu (earthBite.tsl.js); kula wycina obszar gryzu, na łacie
    // (ściany i dno) normalna, cień, barwa skał, żar i pole siłowe ze wzoru.
    const biteC = vec4(9.0, 0.0, 0.0, 0.0).toVar();
    const pitShadow = float(1.0).toVar();
    const pitAlbedo = vec3(0.0).toVar();
    const pitOwn = float(0.0).toVar();      // 1 — barwa i światła z gryzu (ściany, dno), nie z mapy
    const pitEmit = vec3(0.0).toVar();
    const pitField = float(0.0).toVar();
    // wysokość widoku dla mgiełki we wnętrzu gryzu: z punktu, w którym promień widzenia wchodzi do otworu (kula R)
    const biteMu = float(0.0).toVar();
    // masa powietrza we wnętrzu (× masa z punktu wejścia): atmosfera stoi nad otworem; kamera w gryzie — bez powietrza
    const pitAir = float(1.0).toVar();
    // rozmiar piksela w układzie obiektu — pochodne poza gałęziami (detal gryzu z daleka gaśnie do średniej)
    const pixL = length(fwidth(vLocal)).toVar();
    if (!hook?.bezGryzu) If(U.uPitMode.greaterThan(0.5), () => {
      const east = earthBiteEast(U.uBite.xyz).toVar();
      const pL = vec3(vLocal).toVar();
      If(U.uPitMode.lessThan(1.5), () => {
        biteC.assign(earthBiteCoords(normalize(pL), U.uBite, east));
      }).Else(() => {
        const sunW = normalize(U.sunPosition.sub(vWorldPosition));
        const sunObj = normalize(modelWorldMatrixInverse.mul(vec4(sunW, 0.0)).xyz).toVar();
        biteC.assign(earthBiteCoords(pL, U.uBite, east));
        const sh = earthBiteShade(pL, sunObj, biteC, U.uBite, east, pixL);
        normal.assign(normalize(mix(normal, transformNormalToView(sh.normal), sh.cav)));
        pitShadow.assign(mix(1.0, sh.shadow, sh.cav));
        pitAlbedo.assign(sh.albedo);
        pitOwn.assign(sh.cav);
        pitEmit.assign(sh.emit);
        pitField.assign(sh.field);
        // ku kamerze w układzie obiektu (długość = odległość do kamery)
        const toCam = modelWorldMatrixInverse.mul(cameraWorldMatrix.mul(vec4(vViewPosition, 0.0))).xyz.toVar();
        const vObj = normalize(toCam);
        const pv = dot(pL, vObj);
        const tq = pv.negate().add(sqrt(max(pv.mul(pv).sub(dot(pL, pL)).add(1.0), 0.0))).toVar();
        // ≥ 0,35: przez wcięcie na brzegu tarczy promień wychodzi stycznie — pełna masa powietrza dawała mleczną taflę
        biteMu.assign(clamp(dot(normalize(pL.add(vObj.mul(tq))), vObj), 0.35, 1.0));
        // kamera bliżej niż wyjście z kuli (w jamie — kadry szczegółów dema) — promień nie przechodzi przez atmosferę
        pitAir.assign(smoothstep(0.0, 0.01, length(toCam).sub(tq)).mul(EARTH_BITE_TSL.pitAir));
      });
    });

    const NdotL = dot(normal, lightDir).toVar();
    const sunL = (hook?.shadow ? max(0.0, NdotL).mul(pitShadow).mul(hook.shadow) : max(0.0, NdotL).mul(pitShadow)).toVar();
    // Wysokość słońca nad horyzontem w punkcie (normalna geometryczna — gładki pas zachodu).
    const geoMu = dot(geoN, lightDir).toVar();
    // Próbki w jednolitym przepływie (toVar): select() niżej rozwija się w if/else, a próbka
    // z pochodnymi w gałęzi zależnej od piksela dawałaby nieokreślony poziom mipmapy.
    const dayRgb = hook?.day ? hook.day : (flow?.color ? flow.color({ dayTex, uv: vUv, st0, st1, U }) : vec4(dayTex).rgb);
    const dayColor = vec4(mix(dayRgb, pitAlbedo, pitOwn), 1.0).toVar();
    const nightColor = (hook?.night ? vec4(hook.night, 1.0) : vec4(nightTex)).toVar();
    const specularMask = vec4(specTex).toVar().r;
    const waterMask = hook?.water ? hook.water : smoothstep(0.08, 0.82, specularMask);
    const NdotH = max(0.0, dot(normal, halfVector));
    const shininess = mix(16.0, 42.0, waterMask);
    // połysk wody tylko z mapy — ściany i dno gryzu go nie mają
    const specular = select(sunL.greaterThan(0.0), pow(NdotH, shininess).mul(waterMask).mul(U.uSpecular).mul(sunL), float(0.0))
      .mul(float(1.0).sub(pitOwn)).toVar();
    const sunVisP = mix(1.0, sunVisibility(POWIERZCHNIA_CIALA), U.uSunShadowRecv).toVar();
    if (hook?.sunVis) sunVisP.mulAssign(hook.sunVis);

    // Dzień: Lambert w świetle przefiltrowanym przez atmosferę, połysk wody tym samym światłem.
    const sunT = sunTransmittance(geoMu, U).toVar();
    const dayLit = dayColor.rgb.mul(U.uBrightness).mul(clamp(sunL.mul(U.uSunIntensity), 0.0, 1.2))
      .add(vec3(0.55, 0.62, 0.78).mul(specular)).mul(sunT).mul(sunVisP);
    // Gryz: światło nieba w cieniu ścian (bez niego ściany w cieniu byłyby czarne jak noc).
    const pitSky = dayColor.rgb.mul(U.uBrightness).mul(EARTH_BITE_TSL.skyFill).mul(float(1.0).sub(pitShadow))
      .mul(smoothstep(0.0, 0.25, geoMu)).mul(sunT).mul(sunVisP).mul(pitOwn);
    // Noc (Ziemia): same miasta — ląd w świetle księżyca z mapy nocy (luminancja ~0,005) i ocean
    // (~0,002) odcięte progiem. Zapalają się z zapadaniem zmroku i w cieniu ringu.
    const nightBase = nightColor.rgb;
    const cityBrightness = dot(nightBase, vec3(0.299, 0.587, 0.114));
    const cityGlow = nightBase.mul(cityBrightness.mul(cityBrightness)).mul(5.0);
    const cityOn = float(1.0).sub(smoothstep(-0.10, 0.06, geoMu).mul(sunVisP));
    const cities = nightBase.mul(0.55).mul(smoothstep(0.006, 0.025, cityBrightness)).add(cityGlow).mul(cityOn).mul(float(1.0).sub(pitOwn));
    const finalColor = dayLit.add(pitSky).add(cities).toVar();
    // Pole siłowe ścian gryzu (język tarcz) widać pod kątem i w cieniu.
    const fieldFr = float(1.0).sub(abs(dot(normal, viewDir)));
    finalColor.addAssign(vec3(...EARTH_BITE_TSL.field).mul(pitField.mul(EARTH_BITE_TSL.fieldGain))
      .mul(float(0.35).add(fieldFr.mul(fieldFr).mul(0.65))).mul(float(1.0).sub(min(sunL.mul(2.0), 1.0).mul(0.85))));

    // ekstynkcja mgiełki (żar gryzu dodawany niżej, po cieniu ringu, gaśnie tylko w niej)
    const airExt = vec3(1.0).toVar();
    If(U.uHazeStrength.greaterThan(0.0005), () => {
      // we wnętrzu gryzu (ściany, dno) promień wychodzi przez otwór — wysokość widoku z punktu wejścia (biteMu),
      // masa powietrza tylko nad otworem (pitAir)
      const mu = mix(clamp(dot(geoN, viewDir), 0.0, 1.0), biteMu, pitOwn);
      const airmass = U.uHazeStrength.div(mu.mul(0.95).add(0.05)).mul(mix(1.0, pitAir, pitOwn));
      const extinction = exp(airmass.negate().mul(U.uHazeBeta)).toVar();
      airExt.assign(extinction);
      // Mgiełka świeci światłem słońca, które do niej doszło: za dnia barwa mgiełki, przy terminatorze
      // złoto i czerwień, za nim łuna powietrza, które jeszcze widzi słońce.
      const muAir = geoMu.add(SUNSET.airDip).toVar();
      const airLit = smoothstep(-0.02, 0.06, muAir).mul(smoothstep(-0.06, 0.30, muAir)).mul(sunVisP);
      const hazeCol = U.uHazeColor.mul(sunTransmittance(muAir, U)).mul(airLit);
      // we wnętrzu gryzu welon bez zabarwienia (niebieskawy na ciemnej skale dawał liliowy połysk)
      const scat = hazeCol.mul(float(1.0).sub(extinction)).toVar();
      scat.assign(mix(scat, vec3(dot(scat, vec3(0.299, 0.587, 0.114))), pitOwn));
      finalColor.assign(finalColor.mul(extinction).add(scat));
      finalColor.addAssign(sunsetGlow(muAir, airmass, sunVisP, U));
    });

    // Dither pasa terminatora (bez pasm w ciemnych gradientach) i cień ringu po oświetlonej stronie.
    const dayAmount = smoothstep(-0.08, 0.20, geoMu).mul(sunVisP).toVar();
    const dither = hash12(fragCoordGL()).sub(0.5).div(1024.0);
    finalColor.addAssign(dither.mul(dayAmount.mul(float(1.0).sub(dayAmount)).mul(4.0)));
    finalColor.assign(max(finalColor, vec3(0.0)));

    applyRingShadow(finalColor, vWorldPosition, dayAmount, U);
    // Żar gryzu (płaszcz ~2 500 K na dnie) świeci tak samo w dzień i w nocy — po cieniu ringu, przez samą ekstynkcję.
    finalColor.addAssign(pitEmit.mul(airExt));
    // Świecenie z haka (ruiny planet generatora) — w dzień i w nocy, przez samą ekstynkcję mgiełki.
    if (hook?.emit) finalColor.addAssign(hook.emit.mul(airExt));

    const luminance = dot(finalColor, vec3(0.299, 0.587, 0.114));
    const bloomPush = smoothstep(0.85, 1.0, luminance).mul(U.uPlanetBloom);
    finalColor.addAssign(finalColor.mul(bloomPush));
    // Kula Ziemi bez obszaru gryzu — tam leży łata (bryła).
    if (!hook?.bezGryzu) Discard(U.uPitMode.greaterThan(0.5).and(U.uPitMode.lessThan(1.5)).and(biteC.x.lessThan(biteC.w.add(EARTH_BITE_TSL.cutPad))));
    return vec4(finalColor, alfaCiala());
  })();

  const textures = { dayTexture: dayTex, nightTexture: nightTex, specularTexture: specTex, normalTexture: normalTex };
  return { fragmentNode, uniforms: U, textures, state: {} };
}

// ── Graf: chmury Ziemi (dawny CLOUD_FRAGMENT) ──────────────────────────────────
const CLOUD_KEYS = {
  sunPosition: 'vec3', uOpacity: 'float', uHazeStrength: 'float', uHazeColor: 'vec3', uHazeBeta: 'vec3',
  uRingShadowStrength: 'float', uRingShadowRadius: 'float', uRingShadowReach: 'float', uRingShadowCenter: 'vec2',
  uSunShadowRecv: 'float', uPitMode: 'float', uBite: 'vec4'
};

// `flow.cloud` (rodzaje dopisane `registerPlanetCloudKind` — chmury planet generatora): hak wołany raz po masce,
// przed gałęziami, z { U, local, mask, lightDir, normal }; zwraca { mask (maska po detalu), shade (mnożnik barwy),
// opcjonalnie tintPatch + tintMix (barwa z wycinka mapy pod kamerą i jej waga) }.
function buildCloudGraph(flow = null) {
  const U = perObjectUniforms(flow ? { ...CLOUD_KEYS, ...flow.keys } : CLOUD_KEYS);
  const worldPos = modelWorldMatrix.mul(vec4(positionLocal, 1.0));
  const vNormal = varying(normalize(modelWorldMatrix.mul(vec4(normalLocal, 0.0)).xyz), 'vCloudNormal');
  const vWorldPosition = varying(worldPos.xyz, 'vCloudWorld');
  const cloudTex = perObjectTexture('cloudTexture', PLACEHOLDER.clouds, uv());
  const vCloudLocal = varying(positionLocal, 'vCloudLocal');

  const fragmentNode = Fn(() => {
    const texel = vec4(cloudTex).toVar();
    const mask = dot(texel.rgb, vec3(0.299, 0.587, 0.114)).toVar();
    const normal = normalize(vNormal).toVar();
    const lightDir = normalize(U.sunPosition.sub(vWorldPosition)).toVar();
    // Chmury leżą wyżej niż grunt: słońce świeci na nie chwilę dłużej (SUNSET.cloudDip), światłem
    // przefiltrowanym przez atmosferę — przy terminatorze złote i różowe (pas zachodu).
    // Chmury to bryły, nie płaszczyzna: przy niskim słońcu jasne zostają ich boki od słońca — oświetlenie
    // gaśnie dopiero tuż przy terminatorze (dawniej rampa do 0,22 — chmury pasa zachodu były bure).
    const hook = flow?.cloud ? flow.cloud({ U, local: vCloudLocal, mask, lightDir, normal }) : null;
    const maskA = hook?.mask ? hook.mask : mask;
    const geoMu = dot(normal, lightDir).toVar();
    const muSun = geoMu.add(SUNSET.cloudDip).toVar();
    const sunVisC = mix(1.0, sunVisibility(POWIERZCHNIA_CIALA), U.uSunShadowRecv).toVar();
    const lit = smoothstep(-0.02, 0.12, muSun).mul(sunVisC).toVar();
    const alpha = maskA.mul(U.uOpacity).mul(pow(lit, 1.35)).toVar();
    // Nad otworem gryzu chmur nie ma (żar, wznoszenie); uBite = środek gryzu w układzie TEJ kuli (chmury
    // obracają się szybciej niż grunt — przelicza go CPU co klatkę).
    If(U.uPitMode.greaterThan(0.5), () => {
      const bc = earthBiteCoords(normalize(vCloudLocal), U.uBite, earthBiteEast(U.uBite.xyz));
      alpha.mulAssign(smoothstep(bc.w.add(0.004), bc.w.add(0.05), bc.x));
    });
    // Barwa chmury z chromy tekstury (biel — chmury, brąz — pył i burze piaskowe Ziemi przyszłości);
    // jasność niesie maska, więc dawna biała mapa daje barwę (1, 1, 1).
    const tintMap = min(texel.rgb.div(max(mask, 1e-3)), vec3(1.6));
    // hak chmur z bliska (planetGenCloudsNear.tsl.js): barwa z wycinka mapy pod kamerą (`tintMix` — jego waga)
    const tint = hook?.tintPatch ? mix(tintMap, hook.tintPatch, hook.tintMix) : tintMap;
    const color = (hook?.shade ? sunTransmittance(muSun, U).mul(float(0.08).add(lit.mul(0.92))).mul(tint).mul(hook.shade)
      : sunTransmittance(muSun, U).mul(float(0.08).add(lit.mul(0.92))).mul(tint)).toVar();
    If(U.uHazeStrength.greaterThan(0.0005), () => {
      const viewDirW = normalize(cameraPosition.sub(vWorldPosition));
      const mu = clamp(dot(normal, viewDirW), 0.0, 1.0);
      const airmass = U.uHazeStrength.div(mu.mul(0.95).add(0.05));
      const extinction = exp(airmass.negate().mul(U.uHazeBeta)).toVar();
      const muAir = geoMu.add(SUNSET.airDip).toVar();
      const airLit = smoothstep(-0.02, 0.06, muAir).mul(smoothstep(-0.06, 0.30, muAir));
      const hazeCol = U.uHazeColor.mul(sunTransmittance(muAir, U)).mul(airLit);
      color.assign(color.mul(extinction).add(hazeCol.mul(float(1.0).sub(extinction))));
      // Ta sama łuna co na powierzchni — chmury w pasie zachodu jej nie zasłaniają.
      color.addAssign(sunsetGlow(muAir, airmass, sunVisC, U));
    });
    applyRingShadow(color, vWorldPosition, lit, U);
    Discard(maskA.lessThan(0.03).or(alpha.lessThan(0.01)));
    return vec4(color, alpha);
  })();

  return {
    fragmentNode,
    uniforms: U,
    textures: { cloudTexture: cloudTex },
    // Powłoka leży 0,005 R nad gruntem, a z tysięcy kilometrów jeden krok bufora głębi to setki kilometrów: obie kule mają
    // wtedy tę samą głębię i grunt przebijał przez chmury ciemnymi plamkami. Przesunięcie liczy się w krokach głębi, więc
    // działa z każdej odległości, a z bliska to centymetry. Tylko przód, bo z daleka tył kuli też jest o kilka kroków dalej.
    // Rodzaje z dem (`flow`) oglądają chmury także od spodu, więc zostają dwustronne.
    // Alfa celu bez zmian: niesie znacznik Słońca z kuli pod spodem (`zaSloncem.tsl.js`), a chmura na ciele za Słońcem robiłaby z niego zasłonę.
    state: { transparent: true, depthWrite: false, side: flow ? THREE.DoubleSide : THREE.FrontSide, blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 }
  };
}

// ── Graf: poświata planet tła i księżyców (dawny ATMOSPHERE_*) ─────────────────
const ATMOSPHERE_KEYS = {
  coef: 'float', power: 'float', glowColor: 'vec3', sunsetTint: 'vec3', uSunIntensity: 'float',
  sunPosition: 'vec3', uSunShadowRecv: 'float'
};

function buildAtmosphereGraph() {
  const U = perObjectUniforms(ATMOSPHERE_KEYS);
  const normalW = normalize(modelWorldMatrix.mul(vec4(normalLocal, 0.0)).xyz);
  const worldPos = modelWorldMatrix.mul(vec4(positionLocal, 1.0));
  const vNormalWorld = varying(normalW, 'vAtmNormal');
  const vWorldPosition = varying(worldPos.xyz, 'vAtmWorld');
  const viewDirV = normalize(cameraPosition.sub(worldPos.xyz));
  const facing = dot(normalW, viewDirV);
  const vRimMask = varying(clamp(facing.negate().sub(0.05), 0.0, 1.0), 'vAtmRim');

  const fragmentNode = Fn(() => {
    const nW = normalize(vNormalWorld).toVar();
    // Podstawa ≥ 0: varying z MSAA bywa ekstrapolowany poza trójkąt (pow → NaN).
    const radialFade = smoothstep(0.0, 1.0, pow(max(vRimMask, 0.0), max(0.35, U.power.mul(0.18))));
    const rim = radialFade.mul(clamp(U.coef, 0.0, 2.0));
    const lightDir = normalize(U.sunPosition.sub(vWorldPosition));
    const sunDot = dot(nW, lightDir).toVar();
    const dayFactor = smoothstep(-0.45, 0.25, sunDot);
    const sunsetFactor = smoothstep(-0.35, -0.05, sunDot).mul(float(1.0).sub(smoothstep(-0.05, 0.25, sunDot))).toVar();
    const baseColor = mix(U.glowColor, U.sunsetTint.mul(1.5), sunsetFactor.mul(0.8));
    const intensity = clamp(rim.mul(dayFactor.add(sunsetFactor.mul(0.3))), 0.0, 1.0);
    const alpha = intensity.mul(clamp(U.uSunIntensity, 0.2, 1.0)).mul(mix(1.0, sunVisibility(POWIETRZE_CIALA), U.uSunShadowRecv)).toVar();
    Discard(alpha.lessThanEqual(0.001));
    return vec4(baseColor, alpha);
  })();

  return {
    fragmentNode,
    uniforms: U,
    state: { transparent: true, side: THREE.BackSide, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending }
  };
}

// ── Graf: poświata limbu planet przy ringu (dawny RING_ATMOSPHERE_*) ───────────
// Płaski dysk w środku planety (pass ortho, promienie kamery równoległe): o poświacie decyduje
// odległość od środka tarczy ρ (w promieniach planety). Cięciwa przez powłokę R + H, gęstość
// e^(−h/Hs) — gaśnie do zera na brzegu powłoki (bez twardej krawędzi).
const RING_ATMOSPHERE_KEYS = {
  uSunDir: 'vec3', uRa: 'float', uHs: 'float', uDayColor: 'vec3', uSunsetColor: 'vec3', uGain: 'vec3',
  uSunShadowRecv: 'float', uPitMode: 'float', uBite: 'vec4', uBiteEast: 'vec3'
};

function buildRingAtmosphereGraph() {
  const U = perObjectUniforms(RING_ATMOSPHERE_KEYS);
  const vOff = varying(positionLocal.xy, 'vRingAtmOff');

  const fragmentNode = Fn(() => {
    const rho = length(vOff).toVar();
    // promień pionowy nad punktem limbu: cięciwa przez powłokę i najniższa wysokość
    const h = max(rho.sub(1.0), 0.0);
    const chord = float(2.0).mul(sqrt(max(U.uRa.mul(U.uRa).sub(rho.mul(rho)), 0.0)));
    const tau = chord.mul(exp(h.negate().div(U.uHs))).div(U.uRa.sub(1.0)).mul(0.9);
    const n = vec3(vOff.div(max(rho, 1e-4)), 0.0);
    const nl = dot(n, U.uSunDir).toVar();
    const dayF = smoothstep(-0.22, 0.25, nl);
    const sunsetF = smoothstep(-0.28, -0.02, nl).mul(float(1.0).sub(smoothstep(-0.02, 0.22, nl))).toVar();
    const col = mix(U.uDayColor, U.uSunsetColor, sunsetF).mul(dayF.add(sunsetF.mul(0.6)));
    const glow = col.mul(U.uGain).mul(float(1.0).sub(exp(tau.negate().mul(vec3(0.35, 0.62, 1.0))))).toVar();
    // cień ringu z maski słońca tylko do połowy: słońce gry leży w płaszczyźnie ringu, więc
    // pełna maska gasiłaby cały limb od strony słońca
    glow.mulAssign(mix(1.0, sunVisibility(POWIETRZE_CIALA), U.uSunShadowRecv.mul(0.5)));
    // Wcięcie gryzu w obrysie (Ziemia; uBite / uBiteEast w układzie dysku, z ku kamerze). Na tarczy (ρ < 1) dysk
    // zasłania kula, ale w otworze kuli nie ma — przez otwór (punkt kuli od kamery w gryzie) poświata prawie gaśnie,
    // a gdzie obie końcówki cięciwy promienia leżą w gryzie, promień nie trafia w skałę (przecięty brzeg tarczy).
    // Za limbem (ρ ≥ 1) poświata wisi nad punktem limbu pod promieniem — nad wyciętym gaśnie (wcięcie w obrysie).
    If(U.uPitMode.greaterThan(0.5), () => {
      const inDisc = rho.lessThan(1.0);
      const hz = sqrt(max(float(1.0).sub(rho.mul(rho)), 0.0));
      const limb = vOff.div(max(rho, 1e-4));
      const pf = select(inDisc, vec3(vOff, hz), vec3(limb, 0.0));
      const pb = select(inDisc, vec3(vOff, hz.negate()), vec3(limb, 0.0));
      const bf = earthBiteCoords(pf, U.uBite, U.uBiteEast);
      const bb = earthBiteCoords(pb, U.uBite, U.uBiteEast);
      const mf = bf.w.sub(bf.x);
      const through = smoothstep(-0.04, 0.008, min(mf, bb.w.sub(bb.x)));
      const intoHole = select(inDisc, smoothstep(-0.01, 0.02, mf).mul(0.97), float(0.0));
      // Promień widzenia przechodzi przez kulę gryzu (punkt promienia najbliższy jej środkowi — z = z środka, dokładne β):
      // dysk leży w płaszczyźnie środka planety i dodaje poświatę na tym, co za nim — przy gryzie przy limbie (Ziemia
      // obraca się wokół osi ringu, earthSpin.js) za nią leży ściana gryzu widziana przez wcięcie (granatowy nalot).
      // Gryz na tarczy (dawny kadr): ten punkt leży w otworze, a limb poza zasięgiem kuli gryzu — bez zmian.
      const bm = earthBiteCoords(vec3(vOff, U.uBite.z), U.uBite, U.uBiteEast);
      // wygaszanie miękkie już ~0,04 R przed kulą gryzu — na końcach wcięcia poświata wraca bez twardej krawędzi
      const pass = smoothstep(-0.04, 0.008, bm.w.sub(bm.x));
      glow.mulAssign(float(1.0).sub(max(max(through, intoHole), pass)));
    });
    const alpha = max(glow.r, max(glow.g, glow.b)).toVar();
    Discard(rho.greaterThanEqual(U.uRa).or(alpha.lessThanEqual(0.001)));
    return vec4(glow, alpha);
  })();

  // Blend ONE/ONE (kolor i alfa) jak dawne premultipliedAlpha + AdditiveBlending w WebGL; alfa
  // = max(rgb) (kanwa premultiplied). premultipliedAlpha = false: NodeMaterial z tą flagą mnożyłby
  // kolor przez alfę w shaderze, a ShaderMaterial tego nie robił.
  return {
    fragmentNode,
    uniforms: U,
    state: {
      transparent: true, depthWrite: false, depthTest: true, premultipliedAlpha: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor
    }
  };
}

// ── Graf: słońce (DirectSun — kula w płaszczyźnie gry, promień tarczy SUN.r) ───
// GIGANTYCZNE SŁOŃCE (2026-10-27, prośba użytkownika: „proporcjonalnie jest za małe”; 200 tys. j. —
// SYSTEM_MAP_CONSTANTS.sunRadius): kadr gry widzi z niego od całej tarczy (soczewka skoku) po wycinek brzegu przy
// najbliższym zoomie (1 px ≈ 1 / 600 000 promienia). Powierzchnia = WIELKA PLAZMA (dawny wzór słońca: fbm z odkształceniem
// dziedziny, 4 komórki na promień; odkształcenie liczone w WIERZCHOŁKACH — najdrobniejsza jego oktawa ma ≥ 6 wierzchołków
// siatki na okres) + MEZOGRANULACJA (oktawy szumu od 1/16 promienia do okresu ~40 px na ekranie — liczba z rozmiaru piksela
// na kuli) + GRANULACJA: komórki Worleya (jasny środek, ciemne szczeliny F2 − F1, jasność komórki) dwóch oktaw przenikanych
// tak, że komórka ma na ekranie ~grainPx w każdym zoomie (bez migotania i bez przeskoków przy zoomie) × POCIEMNIENIE
// BRZEGOWE I(μ) (brzeg czerwieńszy). Korona i płomienie nad brzegiem — osobny pierścień ('sunCorona').
// Barwy tarczy w uniformach (układy gwiezdne, 2026-11-24): `uSunDark` / `uSunMid` / `uSunHot` — plazma od chłodnej do
// gorącej, `uSunLimb` — barwa brzegu; wartości Słońca gry = `SUN_COLORS` (DirectSun ustawia je z barw gwiazdy układu —
// `src/3d/starLook.js`; bez nowego światła).
const SUN_KEYS = { uTime: 'float', uIsOcclusion: 'float', uSunLook: 'vec4', uSunDark: 'vec3', uSunMid: 'vec3', uSunHot: 'vec3', uSunLimb: 'vec3' };
/** Barwy Słońca gry (HDR, liniowe): plazma, brzeg tarczy, chromosfera i poświata korony — gwiazda G układu. */
export const SUN_COLORS = Object.freeze({
  dark: Object.freeze([0.45, 0.09, 0.02]),
  mid: Object.freeze([1.05, 0.38, 0.07]),
  hot: Object.freeze([1.55, 0.88, 0.25]),
  limb: Object.freeze([1.0, 0.6, 0.4]),
  chromo: Object.freeze([1.0, 0.38, 0.12]),
  glow: Object.freeze([1.0, 0.72, 0.42])
});
/** Wzmocnienie nadmiaru ponad próg bloomu na kuli słońca (zadanie 25b: bloom bez ×3 — korona wraca). */
export const SUN_BLOOM_NADMIAR = 3.0;
/**
 * Powierzchnia słońca (stałe grafu). Nastawy w biegu — `uSunLook` materiału: x jasność, y mezogranulacja, z granulacja,
 * w pociemnienie brzegu (1 — jak tu; DirectSun: SUN_LOOK).
 */
export const SUN_SURFACE = Object.freeze({
  plasmaFreq: 4,          // komórki wielkiej plazmy na promień
  plasmaRate: 0.004,      // [komórki/s] — przy 200 tys. j. promienia ~200 j./s
  detailF0: 16,           // pierwsza oktawa mezogranulacji [okresy na promień]
  detailLac: 2.4,         // kolejna oktawa × tyle
  detailOctaves: 9,       // najwyżej (16 · 2,4⁸ ≈ 18 tys. okresów na promień — ~11 j. przy 200 tys.)
  detailGain: 0.6,        // amplituda kolejnej oktawy
  detailAmp: 0.3,         // wkład mezogranulacji w „ciepło” plazmy
  detailRate: 0.03,       // [komórki/s] — dryf oktawy (kierunek obracany z numerem oktawy)
  detailMinPx: 40,        // [px] oktawa mezogranulacji o krótszym okresie znika (gaśnie od 2 × tyle)
  grainF0: 24,            // pierwsza oktawa granulacji [komórki na promień] — kolejne × 2
  grainOctaves: 16,       // najwyżej (komórka ~0,4 j. przy 200 tys.)
  grainPx: 22,            // [px] rozmiar komórki granulacji na ekranie (dwie oktawy: 22–44 px i 11–22 px)
  grainRate: 0.05,        // [komórki/s] — dryf komórek
  grainWarp: 0.22,        // [komórki] odkształcenie dziedziny komórek (faliste brzegi)
  laneWidth: 0.34,        // szerokość szczeliny F2 − F1 [komórki] (≥ ~1,5 px — z rozmiaru piksela)
  laneDepth: 0.28,        // przyciemnienie w szczelinie
  cellVar: 0.3,           // rozrzut jasności komórek
  grainLimb: Object.freeze([0.06, 0.4])   // μ: granulacja gaśnie ku brzegowi (skrót perspektywy — komórki w nitki)
});

function buildSunGraph() {
  const U = perObjectUniforms(SUN_KEYS);
  const S = SUN_SURFACE;
  const vLocalPos = varying(positionLocal, 'vSunLocal');
  const vNormal = varying(transformNormalToView(normalLocal), 'vSunNormal');
  // Odkształcenie dziedziny wielkiej plazmy (2 oktawy, okres ≥ 1/8 promienia) — w wierzchołkach, interpolowane.
  const pV = normalize(positionLocal).mul(S.plasmaFreq);
  const tV = U.uTime.mul(S.plasmaRate);
  const vWarp = varying(vec3(
    sunPlasmaFbm(pV.add(vec3(tV)), 2),
    sunPlasmaFbm(pV.add(vec3(tV.negate(), tV, 0.0)), 2),
    sunPlasmaFbm(pV.add(vec3(0.0, tV.negate(), tV)), 2)
  ), 'vSunWarp');

  const fragmentNode = Fn(() => {
    // Rozmiar piksela na kuli [promienie] — pochodne PRZED pętlami o długości zależnej od piksela (pułapka 15).
    const fp = max(length(fwidth(vLocalPos)), 1e-9).toVar();
    const dir = normalize(vLocalPos).toVar();
    const look = U.uSunLook;
    // Wielka plazma: fbm z odkształceniem dziedziny (dawne słońce), plasmaRate komórki/s.
    const t = U.uTime.mul(S.plasmaRate).toVar();
    const plasma = clamp(sunPlasmaFbm(dir.mul(S.plasmaFreq).add(vWarp.mul(2.0)).add(t), 3).add(0.5).mul(1.2), 0.0, 1.0).toVar();
    // Mezogranulacja: oktawy od detailF0 okresów na promień, tyle, ile ma okres ≥ detailMinPx px.
    const nOct = int(clamp(floor(log2(float(1.0 / S.detailMinPx).div(fp.mul(S.detailF0))).div(Math.log2(S.detailLac))).add(1.0),
      0.0, float(S.detailOctaves))).toVar();
    const detail = float(0.0).toVar();
    const freq = float(S.detailF0).toVar();
    const amp = float(1.0).toVar();
    const td = U.uTime.mul(S.detailRate).toVar();
    Loop({ start: int(0), end: nOct, type: 'int', condition: '<', name: 'sunOct' }, ({ sunOct }) => {
      const fo = float(sunOct).toVar();
      const px = freq.mul(fp);   // okresy oktawy na px
      const w = float(1.0).sub(smoothstep(0.5 / S.detailMinPx, 1.0 / S.detailMinPx, px));
      const drift = vec3(sin(fo.mul(2.39)), cos(fo.mul(2.39)), sin(fo.mul(1.31).add(0.7))).mul(td);
      const n = sunGNoise(dir.mul(freq).add(drift).add(vec3(fo.mul(17.13), fo.mul(-31.71), fo.mul(5.31))));
      detail.addAssign(n.mul(amp).mul(w));
      freq.mulAssign(S.detailLac);
      amp.mulAssign(S.detailGain);
    });
    // Granulacja: oktawa k ma komórkę grainPx px przy k = log2(1 / (grainPx · fp · grainF0)); k i k + 1 przenikane.
    // Z daleka (k < 3 — komórka większa niż ~1/200 promienia: cała tarcza w kadrze, soczewka) granulacja gaśnie.
    const gkRaw = log2(float(1.0 / S.grainPx).div(fp.mul(S.grainF0))).toVar();
    const grainOn = smoothstep(1.5, 3.0, gkRaw).toVar();
    const gk = clamp(gkRaw, 0.0, float(S.grainOctaves - 2)).toVar();
    const gi = floor(gk).toVar();
    const gt = smoothstep(0.0, 1.0, gk.sub(gi)).toVar();
    const grain = float(0.0).toVar();
    const tg = U.uTime.mul(S.grainRate).toVar();
    Loop({ start: int(0), end: int(2), type: 'int', condition: '<', name: 'sunGrain' }, ({ sunGrain }) => {
      const go = gi.add(float(sunGrain)).toVar();
      const gf = exp2(go).mul(S.grainF0).toVar();   // komórki na promień
      const cpx = gf.mul(fp);                         // komórki na px
      // tanie odkształcenie (sinusy o niewspółmiernych częstościach) — brzegi komórek faliste, nie proste wielokąty
      const gp = dir.mul(gf).add(vec3(tg, tg.mul(-0.6), tg.mul(0.8))).add(go.mul(13.7)).toVar();
      gp.addAssign(vec3(sin(gp.y.mul(1.7).add(gp.z)), sin(gp.z.mul(1.9).add(gp.x)), sin(gp.x.mul(1.5).add(gp.y))).mul(S.grainWarp));
      const c = sunCells(gp).toVar();
      // szczelina miękka (F2 − F1), jasny środek komórki (F1), jasność komórki z haszu
      const lane = smoothstep(0.0, max(float(S.laneWidth), cpx.mul(3.0)), c.y.sub(c.x));
      const core = float(1.0).sub(smoothstep(0.05, 0.9, c.x));
      const g = mix(float(1.0 - S.laneDepth), float(1.0), lane).mul(core.mul(0.3).add(0.82))
        .mul(c.z.sub(0.5).mul(S.cellVar).add(1.0));
      grain.addAssign(g.mul(select(sunGrain.equal(int(0)), float(1.0).sub(gt), gt)));
    });
    const heat = clamp(plasma.add(detail.mul(look.y).mul(S.detailAmp)), 0.0, 1.0).toVar();
    const finalColor = mix(U.uSunDark, U.uSunMid, smoothstep(0.0, 0.6, heat)).toVar();
    finalColor.assign(mix(finalColor, U.uSunHot, smoothstep(0.5, 1.0, heat)));
    const mu = clamp(normalize(vNormal).z, 0.0, 1.0).toVar();
    finalColor.mulAssign(mix(float(1.0), grain, look.z.mul(grainOn).mul(smoothstep(S.grainLimb[0], S.grainLimb[1], mu))));
    // Pociemnienie brzegowe I(μ) = 0,38 + 0,62 √μ (μ = cos kąta do kamery; ważone look.w), brzeg czerwieńszy.
    const sm = sqrt(mu).toVar();
    const limb = mix(float(1.0), sm.mul(0.62).add(0.38), look.w);
    finalColor.mulAssign(mix(U.uSunLimb, vec3(1.0), sm).mul(limb).mul(look.x));
    // Bloom: nadmiar luminancji ponad próg × SUN_BLOOM_NADMIAR (L' = p + 3·(L − p)), pod progiem bez zmian.
    const lum = dot(finalColor, vec3(0.2126, 0.7152, 0.0722)).toVar();
    const nadmiar = max(lum.sub(BLOOM_DEFAULTS.threshold), 0.0);
    finalColor.mulAssign(lum.add(nadmiar.mul(SUN_BLOOM_NADMIAR - 1)).div(max(lum, 1e-4)));
    // Dawna maska okluzji god rays (uIsOcclusion = 1: czysta biel) — nikt jej dziś nie włącza.
    return select(U.uIsOcclusion.equal(1.0), vec4(1.0), vec4(finalColor, 1.0));
  })();

  return { fragmentNode, uniforms: U, state: {} };
}

// ── Graf: korona słońca (płaski pierścień nad kulą, addytywnie) ────────────────
// Pierścień w płaszczyźnie gry (pass ring-planet, ortho) od SUN_CORONA.inner do .outer promienia (xy siatki w promieniach
// słońca): CHROMOSFERA — cienka jasna linia tuż nad brzegiem; PŁOMIENIE i spikule ZAKORZENIONE na brzegu — wysokość języka
// z szumu KIERUNKU (stała wzdłuż promienia), jasność gaśnie wykładniczo z wysokością przez wysokość języka, w środku smugi
// płynące w górę (oktawy gasną poniżej ~3 px okresu); KORONA ze smugami (streamery) — słaba poświata gasnąca do brzegu
// pierścienia. Na tarczę zachodzi tylko ~2 px (wygładzenie sylwetki). HDR ponad próg bloomu tylko tuż nad brzegiem.
// Mieszanie ONE/ONE jak poświata limbu (alfa = max(rgb)).
// `uCoronaChromo` — chromosfera i płomienie, `uCoronaGlow` — poświata korony (SUN_COLORS.chromo / .glow dla Słońca gry).
const SUN_CORONA_KEYS = { uTime: 'float', uCoronaLook: 'vec4', uCoronaChromo: 'vec3', uCoronaGlow: 'vec3' };
/** Pierścień korony [promienie słońca]; `uCoronaLook` materiału: x jasność, y zewnętrzny brzeg, z płomienie, w smugi. */
export const SUN_CORONA = Object.freeze({ inner: 0.99, outer: 1.6, flameH: 0.004 });

function buildSunCoronaGraph() {
  const U = perObjectUniforms(SUN_CORONA_KEYS);
  const vLocal = varying(positionLocal.xy, 'vCoronaLocal');

  const fragmentNode = Fn(() => {
    const look = U.uCoronaLook;
    const fp = max(length(fwidth(vLocal)), 1e-9).toVar();   // [promienie na px] — przed szumem
    const d = max(length(vLocal), 1e-4).toVar();
    const dir = vLocal.div(d).toVar();
    const h = max(d.sub(1.0), 0.0).toVar();   // wysokość nad brzegiem [promienie]
    const t = U.uTime;
    // Płomienie ZAKORZENIONE: wysokość języka H(kierunek) = flameH · (0,2 + 1,6 · obwiednia), obwiednia = oktawy dodatnich
    // części szumu kierunku od okresu 1/60 promienia wzdłuż brzegu co × 2,5 (LOD: oktawa o okresie < ~3 px znika — w każdym
    // zoomie poszarpana linia języków, bez grzebienia); jasność gaśnie wykładniczo z h / H.
    const nFl = int(clamp(floor(log2(float(1.0 / 3.0).div(fp.mul(60.0))).div(Math.log2(2.5))).add(1.0), 0.0, 9.0)).toVar();
    const env = float(0.0).toVar();
    const fq = float(60.0).toVar();
    const fa = float(1.0).toVar();
    Loop({ start: int(0), end: nFl, type: 'int', condition: '<', name: 'sunFlame' }, ({ sunFlame }) => {
      const fo = float(sunFlame);
      const wq = float(1.0).sub(smoothstep(1.0 / 6.0, 1.0 / 3.0, fq.mul(fp)));
      const n = sunGNoise(vec3(dir.mul(fq).add(fo.mul(7.7)), t.mul(0.02).add(fo.mul(3.1))));
      env.addAssign(max(n, 0.0).mul(fa).mul(wq));
      fq.mulAssign(2.5);
      fa.mulAssign(0.6);
    });
    // wyższy język — jaśniejszy; ogon ucięty (e^(−25 h)) — bez smug przez pół kadru
    const H = float(SUN_CORONA.flameH).mul(env.mul(2.2).add(0.2));
    const flame = exp(h.div(H).negate().sub(h.mul(25.0))).mul(env.mul(0.8).add(0.5)).mul(look.z).toVar();
    const chromo = exp(h.mul(-220.0)).mul(0.5);
    // korona: słaba poświata, smugi z szumu kierunku (stałe wzdłuż promienia)
    const st = sunGNoise(vec3(dir.mul(5.0), h.mul(0.6).sub(t.mul(0.002))));
    const corona = exp(h.mul(-18.0)).mul(0.1).add(exp(h.mul(-4.0)).mul(0.02))
      .mul(clamp(st.mul(0.6).mul(look.w).add(1.0), 0.3, 1.8));
    const inner = smoothstep(float(1.0).sub(fp.mul(2.0)), 1.0, d);
    const outer = float(1.0).sub(smoothstep(look.y.mul(0.55), look.y, d));
    const col = U.uCoronaChromo.mul(chromo.add(flame.mul(1.1))).add(U.uCoronaGlow.mul(corona))
      .mul(inner.mul(outer).mul(look.x)).toVar();
    return vec4(col, max(col.x, max(col.y, col.z)));
  })();

  return {
    fragmentNode,
    uniforms: U,
    state: {
      transparent: true, depthWrite: false, depthTest: true, premultipliedAlpha: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor
    }
  };
}

const BUILDERS = {
  surface: buildSurfaceGraph,
  jupiter: () => buildSurfaceGraph({ keys: JUPITER_UNIFORM_KEYS, color: jupiterFlowDayColor }),
  saturn: () => buildSurfaceGraph({ keys: SATURN_UNIFORM_KEYS, color: saturnFlowDayColor }),
  clouds: buildCloudGraph,
  atmosphere: buildAtmosphereGraph,
  ringAtmosphere: buildRingAtmosphereGraph,
  sun: buildSunGraph,
  sunCorona: buildSunCoronaGraph
};
const GRAPHS = {};
// Rodzaje dopisane z zewnątrz (registerPlanetFlowKind) — nazwy materiałów poza zamrożonym PLANET_MATERIAL_NAMES.
const EXTRA_MATERIAL_NAMES = {};

/**
 * Dopisuje rodzaj grafu POWIERZCHNI z barwą dnia z przepływu (jak 'jupiter' / 'saturn': graf 'surface' 1:1, tylko
 * próbka mapy dnia z `color`) — dla gazowych olbrzymów generatora planet (src/3d/planetGen/planetGenGas.js: jeden
 * graf 'genGas' dla wszystkich planet generatora, dane planety per obiekt). `surface` — hak powierzchni (planety
 * generatora z powierzchnią, src/3d/planetGen/planetGenSurface.tsl.js): wołany raz w Fn fragmentu, przed gałęziami,
 * z { U, uv, local, geoN, worldPos, dayTex, specTex, nightTex }; zwraca opcjonalne { normal (widok), shadow (mnożnik
 * słońca), sunVis (mnożnik słońca także dla mgiełki — cień pierścieni), day (barwa dnia), water (maska połysku),
 * night (światła miast zamiast mapy nocy), emit (świecenie po mgiełce) }. Rodzaje gry i ich WGSL bez zmian
 * (bez haka gałęzie JS nie budują nic nowego); graf budowany przy pierwszym materiale rodzaju. Drugie wywołanie z tym
 * samym rodzajem nic nie robi.
 */
export function registerPlanetFlowKind(kind, { keys, color = null, surface = null, name }) {
  if (BUILDERS[kind]) return;
  BUILDERS[kind] = () => buildSurfaceGraph({ keys, color, surface });
  EXTRA_MATERIAL_NAMES[kind] = name || `PlanetSurface_${kind}`;
  PLANET_TSL_STATS.materials[kind] = 0;
  PLANET_TSL_STATS.builds[kind] = 0;
}

/**
 * Dopisuje rodzaj grafu CHMUR z hakiem `cloud` (chmury planet generatora: detal ponad rozdzielczość mapy — erozja
 * brzegów i cieniowanie kłębów). Graf 'clouds' gry i jego WGSL bez zmian. Drugie wywołanie nic nie robi.
 */
export function registerPlanetCloudKind(kind, { keys, cloud, name }) {
  if (BUILDERS[kind]) return;
  BUILDERS[kind] = () => buildCloudGraph({ keys, cloud });
  EXTRA_MATERIAL_NAMES[kind] = name || `PlanetClouds_${kind}`;
  PLANET_TSL_STATS.materials[kind] = 0;
  PLANET_TSL_STATS.builds[kind] = 0;
}

/** Graf rodzaju ('surface' | 'jupiter' | 'saturn' | 'clouds' | 'atmosphere' | 'ringAtmosphere' | 'sun' | 'sunCorona') — budowany raz. */
export function getPlanetGraph(kind) {
  if (!BUILDERS[kind]) throw new Error(`planet3d.assets.tsl: nieznany rodzaj „${kind}”`);
  if (!GRAPHS[kind]) GRAPHS[kind] = BUILDERS[kind]();
  return GRAPHS[kind];
}

/** Klucze `material.uniforms` czytane przez graf rodzaju (testy, kontrakt z planet3d.assets.js). */
export const PLANET_GRAPH_KEYS = Object.freeze({
  surface: Object.freeze([...Object.keys(SURFACE_KEYS), 'dayTexture', 'nightTexture', 'specularTexture', 'normalTexture']),
  jupiter: Object.freeze([...Object.keys(SURFACE_KEYS), ...Object.keys(JUPITER_UNIFORM_KEYS), 'dayTexture', 'nightTexture', 'specularTexture', 'normalTexture']),
  saturn: Object.freeze([...Object.keys(SURFACE_KEYS), ...Object.keys(SATURN_UNIFORM_KEYS), 'dayTexture', 'nightTexture', 'specularTexture', 'normalTexture']),
  clouds: Object.freeze([...Object.keys(CLOUD_KEYS), 'cloudTexture']),
  atmosphere: Object.freeze(Object.keys(ATMOSPHERE_KEYS)),
  ringAtmosphere: Object.freeze(Object.keys(RING_ATMOSPHERE_KEYS)),
  sun: Object.freeze(Object.keys(SUN_KEYS)),
  sunCorona: Object.freeze(Object.keys(SUN_CORONA_KEYS))
});

/**
 * Lekki materiał ciała: węzły wspólne dla rodzaju, wartości w `uniforms` (obiekty `{ value }`
 * — jak w ShaderMaterial). Stan renderu jak dawny ShaderMaterial rodzaju.
 */
export class PlanetBodyNodeMaterial extends THREE.NodeMaterial {
  static get type() {
    return 'PlanetBodyNodeMaterial';
  }

  constructor(kind, uniforms) {
    super();
    const graph = getPlanetGraph(kind);
    this.isPlanetBodyNodeMaterial = true;
    this.planetKind = kind;
    this.name = PLANET_MATERIAL_NAMES[kind] ?? EXTRA_MATERIAL_NAMES[kind];
    this.uniforms = uniforms;
    this.lights = false;
    this.fog = false;
    // ShaderMaterial ma forceSinglePass = true — przezroczysty DoubleSide (chmury) w jednym
    // rysunku, jak w WebGL (NodeMaterial rysowałby tył i przód osobno).
    this.forceSinglePass = true;
    this.fragmentNode = graph.fragmentNode;
    Object.assign(this, graph.state);
    PLANET_TSL_STATS.materials[kind]++;
  }

  setup(builder) {
    // Wywoływane tylko przy budowie NodeBuildera (raz na klucz programu).
    PLANET_TSL_STATS.builds[this.planetKind]++;
    return super.setup(builder);
  }
}

export const createPlanetSurfaceMaterial = (uniforms) => new PlanetBodyNodeMaterial('surface', uniforms);
/**
 * Głębia ciała odsunięta od oka, obraz bez zmian. Glob o średnim promieniu gruntu nie zasłania wtedy dolin, które leżą pod jego
 * powierzchnią. Zwraca uniform: 0 — prawdziwa głębia, 1 — jak dwa razy dalej.
 */
export function odsunGlebie(material) {
  const ile = uniform(0);
  material.vertexNode = Fn(() => {
    const p = modelViewProjection.toVar();
    // Punkt przesunięty po promieniu widzenia różni się w rzucie tylko wyrazem stałym głębi.
    p.z.subAssign(cameraProjectionMatrix.element(3).z.mul(ile.mul(0.5)));
    return p;
  })();
  return ile;
}
/** Powierzchnia Jowisza z żywą atmosferą (uniformy planety + JUPITER_UNIFORM_KEYS — JupiterAtmosphere). */
export const createJupiterSurfaceMaterial = (uniforms) => new PlanetBodyNodeMaterial('jupiter', uniforms);
/** Powierzchnia Saturna z żywą atmosferą (uniformy planety + SATURN_UNIFORM_KEYS — SaturnAtmosphere). */
export const createSaturnSurfaceMaterial = (uniforms) => new PlanetBodyNodeMaterial('saturn', uniforms);
/** Rodzaj dopisany przez `registerPlanetFlowKind`. */
export const createPlanetKindMaterial = (kind, uniforms) => new PlanetBodyNodeMaterial(kind, uniforms);
export const createPlanetCloudMaterial = (uniforms) => new PlanetBodyNodeMaterial('clouds', uniforms);
export const createPlanetAtmosphereMaterial = (uniforms) => new PlanetBodyNodeMaterial('atmosphere', uniforms);
export const createRingAtmosphereMaterial = (uniforms) => new PlanetBodyNodeMaterial('ringAtmosphere', uniforms);
export const createSunMaterial = (uniforms) => new PlanetBodyNodeMaterial('sun', uniforms);
/** Korona słońca (pierścień nad kulą, ONE/ONE) — uniformy SUN_CORONA_KEYS. */
export const createSunCoronaMaterial = (uniforms) => new PlanetBodyNodeMaterial('sunCorona', uniforms);

// ── Mgławica (NebulaSystem, warstwa 1) ────────────────────────────────────────
/**
 * Materiał mgławicy na węzłach adaptera: `u.map` = texture(tex, uv()) (`.value` = tekstura —
 * tło menu ją pożycza), `u.warpFactor` = uniform (rozjaśnienie w skoku). Nieprzezroczysty,
 * bez testu i zapisu głębi (jak dawny ShaderMaterial).
 */
export function createNebulaMaterial(u, { cacheWrite = false } = {}) {
  const material = new THREE.NodeMaterial();
  material.name = PLANET_MATERIAL_NAMES.nebula;
  material.uniforms = u;
  material.lights = false;
  material.fog = false;
  material.depthWrite = false;
  material.depthTest = false;
  // Zgięcie tła warpa „Nurt” (skyBend.js): próbka mgławicy z piksela przesuniętego o `off`
  // [px celu] — mgławica to płaszczyzna, więc uv(p + off) = uv + J·off (pochodne uv w pikselu).
  // Tekstura z chwili budowy (NebulaSystem jej nie podmienia; tło menu tylko ją pożycza).
  // RULON (rulon.js, 2026-10-03): piksel ekranu cofany na płaską mgławicę odwrotnością walca —
  // próbka przesunięta o różnicę przez pochodne uv (dema/warp-webgpu/sky.js). Płaszczyzna z 4
  // wierzchołków — hak całej gry jej nie zgina (rulonBend = false), jasność horyzontu liczy post.
  // Gałąź po jednolitym warunku (RULON.k > 0) — bez skoku obraz jak dawniej.
  material.rulonBend = false;
  const nebulaTex = u.map.value;
  material.fragmentNode = Fn(() => {
    const base = uv();
    // Pochodne przed gałęziami (pułapki 15, 29); dFdy w TSL — oś y w górę (pułapka 26).
    const gx = vec2(0).toVar();
    const gy = vec2(0).toVar();
    gx.assign(dFdx(base));
    gy.assign(dFdy(base));
    const uvS = base.toVar();
    const head = WARP_SKY_BEND.element(0);
    If(head.x.add(head.y).greaterThan(0.5), () => {
      const off = warpSkyBendOffset(screenCoordinate.xy);
      uvS.addAssign(gx.mul(off.x).add(gy.mul(off.y)));
    });
    If(RULON.k.greaterThan(1e-7), () => {
      // Piksel [px, y w górę, od środka kadru]; screenCoordinate liczy y od góry.
      const q = vec2(screenCoordinate.x.sub(RULON.viewHalf.x), RULON.viewHalf.y.sub(screenCoordinate.y));
      const r = rulonInverse(q).toVar();
      const off = r.xy.sub(q);
      uvS.addAssign(gx.mul(off.x).add(gy.mul(off.y)));
    });
    // Obraz WYŚWIETLANY (liniowo): tekstura jest zapisana po odwróceniu ACES gry (wypiekacz nieba,
    // src/3d/skybake/skyGameColor.js) i niesie same gładkie warstwy. Gwiazdy w rozdzielczości ekranu
    // (skyStars.tsl.js — komórki w tekselach, profil w pikselach; teksele na piksel z pochodnych uv
    // policzonych przed gałęziami) dokładane po stronie ekranu, potem jasność wg strefy gry
    // (src/game/skyRegion.js, NebulaSystem.update) i powrót do wartości tekstury (acesGryInv obcina do bieli).
    const skyNode = () => {
      const tex = texture(nebulaTex, uvS).rgb;
      const smooth = acesGry(tex).toVar();
      const pxT = max(length(gx.mul(SKY_STAR_TEX)), length(gy.mul(SKY_STAR_TEX)));
      const stars = skyStarField(uvS.mul(SKY_STAR_TEX), pxT, smooth, uint(1));
      return smooth.add(stars);
    };
    // PAMIĘĆ NIEBA (2026-10-17, klatka pod 240 Hz przy 5120×1440: mgławica z gwiazdami liczonymi na piksel
    // kosztowała ~1 ms GPU w każdej klatce, choć niebo stoi prawie w miejscu — paralaksa 0,02): materiał zapisu
    // (`cacheWrite`) daje gładkie niebo z gwiazdami (przed jasnością strefy, rozjaśnieniem i smugą cienia) do celu
    // pamięci NebulaSystem — osobny materiał, bo cel nie może być w tym samym passie próbkowany (gałąź odczytu
    // wiązałaby go); materiał passa: `u.skyCacheMode` 2 — odczyt pamięci teksel w teksel (cel w rozmiarze bufora
    // sceny), 0 — liczone wprost (zgięcie warpa, rulon, kamery bez pamięci). Gałąź po uniformie — jeden pipeline passa.
    if (cacheWrite) return vec4(skyNode(), 1.0);
    const mode = u.skyCacheMode || null;
    const sum = vec3(0.0).toVar();
    if (mode && u.skyCache) {
      If(mode.greaterThan(1.5), () => {
        sum.assign(texture(u.skyCache.value, screenUV).level(0).rgb);
      }).Else(() => {
        sum.assign(skyNode());
      });
    } else {
      sum.assign(skyNode());
    }
    const k = u.brightness || float(1.0);
    const color = acesGryInv(sum.mul(k));
    const boost = float(1.0).add(u.warpFactor.mul(0.8));
    // Tło dostaje długą smugę cienia z maski Core3D (sunShaftBackdrop).
    return vec4(sunShaftBackdrop(color.mul(boost)), 1.0);
  })();
  return material;
}

// ── Gwiazdy (StarSystem, warstwa 1) ───────────────────────────────────────────
// Dane gwiazdy w przeplecionym buforze instancji: pozycja (xyz), rozmiar, jasność, barwa (rgb),
// paralaksa, mnożniki warstwy (rozmiar, jasność, rozciąganie w skoku).
export const STAR_INSTANCE_STRIDE = 12;
export const STAR_INSTANCE_LAYOUT = Object.freeze({
  starPos: Object.freeze([0, 3]),
  size: Object.freeze([3, 1]),
  brightness: Object.freeze([4, 1]),
  color: Object.freeze([5, 3]),
  parallaxFactor: Object.freeze([8, 1]),
  layerSizeMul: Object.freeze([9, 1]),
  layerBrightnessMul: Object.freeze([10, 1]),
  layerStretchMul: Object.freeze([11, 1])
});

/** Przeplata osobne tablice atrybutów gwiazd (klucze STAR_INSTANCE_LAYOUT) w jeden bufor. */
export function packStarInstances(arrays, count) {
  const data = new Float32Array(count * STAR_INSTANCE_STRIDE);
  for (const [name, [offset, size]] of Object.entries(STAR_INSTANCE_LAYOUT)) {
    const src = arrays[name];
    if (!src || src.length < count * size) throw new Error(`packStarInstances: brak danych „${name}”`);
    for (let i = 0; i < count; i++) {
      const o = i * STAR_INSTANCE_STRIDE + offset;
      for (let k = 0; k < size; k++) data[o + k] = src[i * size + k];
    }
  }
  return data;
}

/**
 * Geometria gwiazd: kwadrat (4 wierzchołki ±0,5, 2 trójkąty CCW) × `count` instancji; dane gwiazd
 * (osobne tablice jak dawne atrybuty THREE.Points — klucze STAR_INSTANCE_LAYOUT) przeplecione
 * w JEDEN bufor instancji: razem dwa bufory wierzchołków (limit 8, PLAN §3).
 */
export function createStarGeometry(arrays, count) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0
  ]), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const buffer = new THREE.InstancedInterleavedBuffer(packStarInstances(arrays, count), STAR_INSTANCE_STRIDE, 1);
  for (const [name, [offset, size]] of Object.entries(STAR_INSTANCE_LAYOUT)) {
    geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, offset));
  }
  geometry.instanceCount = count;
  return geometry;
}

/**
 * Materiał gwiazd (dawne STARS_VERTEX / STARS_FRAGMENT) na węzłach adaptera `u` (pointTexture,
 * time, cameraOffset, containerSize, perspectiveScale, globalBrightness, zoomComp, viewportSize,
 * baseSizeMul, planetMasks[STAR_PLANET_MASK_CAP]). Kwadrat punktu z GL: środek w pozycji gwiazdy,
 * bok gl_PointSize ≥ 1 px, gl_PointCoord z rogów.
 * Warp (zadanie 22, src/3d/warp/stars.js — WARP_STARS): przy `stretch` > 0 gwiazda to płaska smuga
 * wzdłuż kursu (głowa w miejscu gwiazdy, ogon do tyłu, długość stretch · stretchPx · mnożnik warstwy),
 * front wyjścia prostuje smugi od dziobu (dema/warp-webgpu/stars.js). Dawne rozciąganie z WebGL
 * (warpFactor, moveDir, bicz przy wyjściu — uniformy zostają w adapterze, shader ich nie czyta)
 * usunięte. Bez warpa gałąź punktów liczy to samo co przed 22.
 */
export function createStarMaterial(u) {
  const planetMasks = uniformNode(u.planetMasks);
  const aPos = attribute('starPos', 'vec3');
  const aSize = attribute('size', 'float');
  const aBrightness = attribute('brightness', 'float');
  const aColor = attribute('color', 'vec3');
  const aParallax = attribute('parallaxFactor', 'float');
  const aLayerSize = attribute('layerSizeMul', 'float');
  const aLayerBrightness = attribute('layerBrightnessMul', 'float');
  const aLayerStretch = attribute('layerStretchMul', 'float');

  // Wzór gwiazd przesunięty z paralaksą warstwy i zawinięty w kwadrat containerSize.
  // Oddalenie kamery nie zagęszcza gwiazd: wzór rozszerza się razem z kadrem
  // (starZoomCompensation w starParallax.js).
  const halfSize = u.containerSize.div(2.0);
  const layeredOffset = u.cameraOffset.mul(aParallax);
  // Niebo-sfera z nowym prawem tempa (skyScroll.js, 2026-10-27): gwiazdy mid (paralaksa 0,04–0,5) jadą DROGĄ NIEBA
  // (`cameraOffsetMid` — StarSystem: ruch kamery względem statku + droga nieba) z paralaksą przesuniętą na STAR_MID_SPHERE
  // (0,055–0,18 → 0,13–0,26; lustro CPU starMidSphereParallax) — W0: niebo < mid. Wybór maską 0 / 1 z uniformu
  // `midSphere` (iloczyny przez 0 / 1 i suma z zerem — dokładnie, bez gałęzi; pułapka 39), bez nowego pipeline'u.
  let starOffset = layeredOffset;
  if (u.midSphere && u.cameraOffsetMid) {
    const MID = STAR_PARALLAX_LAYERS[1];
    const k = (STAR_MID_SPHERE.parallaxMax - STAR_MID_SPHERE.parallaxMin) / (MID.parallaxMax - MID.parallaxMin);
    const pMid = aParallax.sub(MID.parallaxMin).mul(k).add(STAR_MID_SPHERE.parallaxMin);
    const mMid = step(0.5, u.midSphere).mul(step(0.04, aParallax)).mul(float(1.0).sub(step(0.5, aParallax)));
    starOffset = layeredOffset.mul(float(1.0).sub(mMid)).add(u.cameraOffsetMid.mul(pMid).mul(mMid));
  }
  const posX = mod(aPos.x.sub(starOffset.x).add(halfSize), u.containerSize).sub(halfSize);
  const posY = mod(aPos.y.sub(starOffset.y).add(halfSize), u.containerSize).sub(halfSize);
  const pos = vec3(vec2(posX, posY).mul(u.zoomComp), aPos.z);

  // Maska planet: gwiazda za tarczą planety znika (odległość w świecie, xy).
  const planetMask = Fn(() => {
    const worldPos = modelWorldMatrix.mul(vec4(pos, 1.0)).toVar();
    const m = float(1.0).toVar();
    Loop(STAR_PLANET_MASK_CAP, ({ i }) => {
      const pm = planetMasks.element(i);
      If(pm.z.greaterThan(0.0), () => {
        m.mulAssign(step(pm.z, distance(worldPos.xy, pm.xy)));
      });
    });
    return m;
  })();

  const finalSize = aSize.mul(u.baseSizeMul).mul(aLayerSize);
  const distFactor = u.perspectiveScale.div(1000.0);
  const pointSize = finalSize.mul(distFactor);

  // Warp „Nurt” (WARP_STARS, grupa renderu): jednolity warunek — bez warpa dawne punkty.
  const W = WARP_STARS;
  const warpOn = W.stretch.greaterThan(0.001);
  const vAlong = varyingProperty('float', 'vStarAlong');
  const vSide = varyingProperty('float', 'vStarSide');
  const vLen = varyingProperty('float', 'vStarLen');
  const vWidth = varyingProperty('float', 'vStarWidth');
  const vSt = varyingProperty('float', 'vStarSt');

  const vertexNode = Fn(() => {
    const mvPosition = modelViewMatrix.mul(vec4(pos, 1.0));
    const clipPosition = cameraProjectionMatrix.mul(mvPosition).toVar();
    const out = vec4(0.0).toVar();
    If(warpOn, () => {
      // Smuga PŁASKA w pikselach celu (y w górę): głowa w gwieździe, ogon wstecz kursu;
      // front wyjścia — gwiazdy przed nim (wzdłuż kursu od statku) wracają do punktów.
      const half = viewportSize.mul(0.5).toVar();
      const s0 = clipPosition.xy.div(clipPosition.w).mul(half).toVar();
      const sAlong = dot(s0.sub(W.shipPx), W.heading);
      const real = W.frontOn.mul(smoothstep(W.frontPx.sub(60.0), W.frontPx.add(60.0), sAlong));
      const st = W.stretch.mul(float(1.0).sub(real)).toVar();
      // Szerokość jak w demie (rozmiar × 0,62, ≥ 0,55 px; smuga grubieje z rozciągnięciem ×(1 + st/4));
      // bok punktu gry to ~1,6 × rozmiar dema — stąd 0,38.
      const w = max(pointSize.mul(0.38).mul(st.mul(0.25).add(1.0)), 0.55).toVar();
      const L = st.mul(W.stretchPx).mul(aLayerStretch).toVar();
      const dir = W.heading.negate();
      const perp = vec2(dir.y.negate(), dir.x);
      const g = positionGeometry.xy;
      const alongPx = g.x.add(0.5).mul(L.add(w.mul(2.0))).sub(w);
      const side = g.y.mul(2.0).mul(w);
      // Rulon warpa: kwad smugi zgina hak całej gry (rulon.js — wierzchołki w passach świata).
      const pix = s0.add(dir.mul(alongPx)).add(perp.mul(side));
      vAlong.assign(alongPx);
      vSide.assign(side);
      vLen.assign(L);
      vWidth.assign(w);
      vSt.assign(st);
      out.assign(vec4(pix.div(half).mul(clipPosition.w), clipPosition.zw));
    }).Else(() => {
      // Kwadrat punktu: bok gl_PointSize obcięty do ≥ 1 px jak w WebGL (ALIASED_POINT_SIZE_RANGE).
      const quadSize = max(pointSize, 1.0);
      const offset = positionGeometry.xy.mul(quadSize).mul(2.0).div(viewportSize).mul(clipPosition.w);
      out.assign(vec4(clipPosition.xy.add(offset), clipPosition.zw));
    });
    // Niebo-sfera (sky3D.js, DECYZJE-2 N3) zastępuje warstwę deep (paralaksa 0,010–0,028; mid od 0,055): jej gwiazdy
    // zwinięte poza bryłę obcinania (pułapka 16) — jednolity warunek z uniformu, bez nowego pipeline'u przy zmianie.
    if (u.hideDeep) {
      If(u.hideDeep.greaterThan(0.5).and(aParallax.lessThan(0.04)), () => {
        out.assign(vec4(2.0, 2.0, 2.0, 1.0));
      });
    }
    return out;
  })();

  const flat = (node, name) => varying(node, name).setInterpolation('flat', 'either');
  const vBrightness = flat(aBrightness.mul(aLayerBrightness), 'vStarBrightness');
  const vColor = flat(aColor, 'vStarColor');
  const vPlanetMask = flat(planetMask, 'vStarPlanetMask');
  // gl_PointCoord: (0, 0) w lewym GÓRNYM rogu punktu (GL), t rośnie w dół.
  const vPointCoord = varying(vec2(positionGeometry.x.add(0.5), float(0.5).sub(positionGeometry.y)), 'vStarPointCoord');

  const fragmentNode = Fn(() => {
    const out = vec4(0.0).toVar();
    const twinkle = float(0.82).add(float(0.18).mul(sin(u.time.mul(3.0).add(vBrightness.mul(10.0))))).toVar();
    If(warpOn, () => {
      // Profil smugi dema (dema/warp-webgpu/stars.js): gauss w poprzek, ogon gaśnie; energia
      // rozłożona na długość, barwa bieleje w skoku.
      const da = max(max(vAlong.negate(), vAlong.sub(vLen)), 0.0);
      const d2 = da.mul(da).add(vSide.mul(vSide)).div(max(vWidth.mul(vWidth), 1e-4));
      const prof = exp(d2.mul(-2.6));
      const taper = mix(float(1.0), float(0.08), clamp(vAlong.div(max(vLen, 1.0)), 0.0, 1.0));
      const tint = mix(vColor, vec3(0.72, 0.86, 1.0), clamp(vSt.mul(W.warpTint).mul(0.75), 0.0, 1.0));
      const energy = float(1.0).add(vSt.mul(0.9)).div(sqrt(float(1.0).add(vLen.div(max(vWidth.mul(3.0), 1.0)).mul(0.35))));
      const a = prof.mul(taper).mul(vBrightness).mul(u.globalBrightness).toVar();
      Discard(vPlanetMask.lessThan(0.5).or(a.lessThan(0.002)));
      out.assign(vec4(sunShaftBackdrop(tint).mul(twinkle).mul(energy), a));
    }).Else(() => {
      const rawUV = vPointCoord.sub(0.5).toVar();
      const distFromCenter = length(rawUV);
      const mask = float(1.0).sub(smoothstep(0.4, 0.5, distFromCenter)).toVar();
      const texUV = rawUV.add(0.5).toVar();
      const tex = u.pointTexture.sample(texUV).toVar();
      const finalColor = sunShaftBackdrop(vColor).toVar();
      const outside = texUV.x.lessThan(0.0).or(texUV.x.greaterThan(1.0)).or(texUV.y.lessThan(0.0)).or(texUV.y.greaterThan(1.0));
      Discard(mask.lessThan(0.01).or(vPlanetMask.lessThan(0.5)).or(outside).or(tex.a.lessThan(0.05)));
      out.assign(vec4(finalColor.mul(twinkle), tex.a.mul(vBrightness).mul(u.globalBrightness).mul(mask)));
    });
    return out;
  })();

  const material = new THREE.NodeMaterial();
  material.name = PLANET_MATERIAL_NAMES.stars;
  material.uniforms = u;
  material.lights = false;
  material.fog = false;
  // Nieprzezroczysty z mieszaniem addytywnym: gwiazdy na początku passa tła (renderOrder −1), POD bryłami tła (ring,
  // hale K-7, planetoida) — przezroczysty szedł po nich wszystkich i przebijał (pułapka 41, reguła `webgpu-tsl`).
  material.transparent = false;
  material.depthWrite = false;
  material.blending = THREE.AdditiveBlending;
  material.forceSinglePass = true;
  material.vertexNode = vertexNode;
  material.fragmentNode = fragmentNode;
  return material;
}
