// src/3d/ships3d/shipLight3D.tsl.js
//
// ŚWIATŁO MODELI OKRĘTÓW „BLIŻEJ CYCLES” (2026-12-03, domyślnie wariant D — decyzja użytkownika; audyt:
// docs/AUDYT-swiatlo-okretow-3d-2026-12-03.md).
// Renderom Blendera (scena sesji modeli TN: słońce 8,5 W/m², ciepłe; słabe chłodne wypełnienie świata 0,07; jasne
// ciepłe „niebo” tylko w odbiciach; AgX High Contrast) brakuje w grze trzech rzeczy — wszystkie tu, tylko dla
// materiałów modeli okrętów (wspólne grafy kadłuba / skóry, partie wież, dysz SIDE i proxy ruchu), reszta sceny bez zmian:
//
//  1. PROPORCJA KLUCZ / WYPEŁNIENIE (`key`, `fill`, `spec`, `amb`): w grze słońce 1,45 i mapa otoczenia 3,5 dają
//     strony w słońcu i w cieniu w stosunku ~1,7 : 1 — kadłub wygląda płasko. Model światła materiału (hak
//     `setupLightingModel` na haku maski słońca) mnoży: światło SŁOŃCA gry (kierunkowe z mapą cienia —
//     planet3d.assets.js) × key, rozproszone z mapy otoczenia × fill, odbicia z mapy otoczenia × spec, światło
//     otoczenia sceny (AmbientLight) × amb. Uniformy w grupie renderu — strojenie bez przebudowy.
//  2. NIEBO ODBIĆ (`niebo`: 'gra' | 'blender'): mapa otoczenia PMREM materiałów okrętów (shipModels3DGame.js,
//     startShipEnv) z tego modułu — dawny ciemny gradient albo „świat” scen Blendera (promienie połysku: ciepłe
//     jasne ku górze, chłodne ciemne ku dołowi — `odb` w scena.py sesji pancernika).
//  3. CIEŃ WŁASNY (`self`): okręty nie rzucają cienia w mapie słońca (łapacz cienia w passie gry kładłby go na
//     ich pokłady), więc nadbudówki nie cieniują pokładu. Tu: marsz promienia ku słońcu po MAPIE WYSOKOŚCI modelu
//     z rzutu z góry (shipGlb.js `heightMap`, komórka = długość / 1024) w układzie modelu (pozycja spoczynku:
//     sztywna bryła — `position`, skóra FFD — `position` / skala kadłuba), tekstura R16F per model w
//     `material.uniforms.hullHeight`, kierunek słońca w układzie obiektu per obiekt. Mnoży tylko światło słońca.
//  4. ŚWIATŁA WŁASNE I EFEKTÓW (`grid`, `gridSun`): siatka świateł gry (Core3D.fx.grid — lampy pokładowe, nawigacyjne
//     i reflektory okrętów: shipModelLights3D.js; błyski luf, trafienia, wybuchy, dysze) na modelach —
//     `enableGridLights` z bramką `gridLightsGate` (src/3d/fx/lightGrid.js). Maska słońca tych świateł NIE gasi
//     (sunShadowMask.js pomija węzeł siatki); model mnoży je przez mix(1, gridSun, światło dnia): w głębokim cieniu
//     pełne, poza nim × gridSun (domyślnie 0 — obraz poza cieniem planety bez zmian, pętla po światłach komórki tylko
//     w głębokim cieniu).
//  5. CIEŃ PLANETY = CZERŃ (`umbra`, decyzja użytkownika 2026-12-03: „cień planety = czarno, hull powinien być czarny
//     i oświetlany tylko przez światła własne”): w GŁĘBOKIM cieniu gaśnie światło pośrednie — rozproszone i odbicia
//     z mapy otoczenia, AmbientLight — i chłodna poświata krawędzi sylwetki z emisji materiału (`shipRimNode` — udawane
//     światło nieba); zostaje `umbra` (0). „Światło dnia” = clamp(widoczność słońca / SHIP_UMBRA_KNEE, 0, 1): 0 w pełnym
//     cieniu tarczy planety albo w mroku pola pasa, 1 od widoczności 0,45 w górę — smuga kadłuba (maska × 0,55) i cień
//     skały NIE są głębokim cieniem, tam obraz zostaje jak przed zmianą (wypełnienie mix(1, k, vis) wariantu D).
//     Emisja paneli (E_*), żar ran, lampy i światła siatki zostają.
//
// Flagi adresu (A/B bez zmian w kodzie; strona i worker czytają RenderWorld.pageSearch):
//   domyślnie wariant D (proporcja Cycles, dawne niebo odbić, cień własny, słońce na modelach 35°) z czernią w cieniu
//   planety i światłami siatki w cieniu; ?statkiSwiatlo=0 — dawny wygląd w całości; ?statkiNiebo=1 — niebo odbić Blendera;
//   ?statkiCien=0|1 — cień własny; ?statkiUmbra=<0..1> — ile światła pośredniego zostaje w pełnym cieniu (1 = dawne
//   wypełnienie w cieniu planety); ?statkiSiatka=0 — bez świateł siatki na modelach, ?statkiSiatka=1 — światła siatki
//   także w słońcu. Konsola strony (tryb off): setShipModels3DLook({ key, fill, spec, amb, self, grid, gridSun, umbra }).
// Pipeline: kod wszystkich jest w grafie zawsze (bramki to uniformy) — jeden program na wariant grafu,
// rozgrzewany jak dawniej (wpisy „modele 3D statków i broni”, „modele 3D floty”).
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, attribute, cameraViewMatrix, cameraWorldMatrix, clamp, cos, dot, float, length, max, mix, normalize,
  positionLocal, renderGroup, select, sin, smoothstep, step, uniform, vec2, vec3, vec4, exp, pow
} from 'three/tsl';
import { RenderWorld } from '../../render/renderWorld.js';
import { teksturaObiektu } from '../tsl/teksturaObiektu.js';
import { enableGridLights, MODEL_LIGHT_OWNER } from '../fx/lightGrid.js';
import { sunVisibility } from '../sunShadowMask.js';
import { EFFECT_FLASH_RATIO, hullEffectAtt } from '../hullLighting.tsl.js';

// Warianty wyglądu: `gra` — dawny (bit w bit z obrazem sprzed prób), `cycles` — proporcja scen Blendera.
// elev — elewacja słońca NA MODELACH [rad] (0 = słońce gry, ~49°; sceny Blendera 33–38°), aoDir — część AO na świetle
// słońca (mikrocienie szczelin między płytami: przy mocnym słońcu AO tylko w świetle pośrednim znika z pokładu).
// umbra — część światła pośredniego w PEŁNYM cieniu planety (1 = dawne wypełnienie, 0 = czerń), grid — światła siatki
// na modelach (bramka), gridSun — ich siła w pełnym słońcu (0 = tylko w cieniu), gridGain — mnożnik świateł siatki
// na modelach.
// `demo` (2026-12-03, zgłoszenie użytkownika po zestawieniu gra kontra dema/statki-3d.html: „skąd różnica w kolorach
// kadłuba? w grze nie ma cieni?”) — światło dema na modelach gry (NASTAWY_SCENY, dema/statki-3d/obraz/scena.js): słońce
// 2,65 w barwie (1; 0,85; 0,66) — gra ma 1,45 × 0xffeedd, stąd key 1,83 i `SHIP_LIGHT_TINT.demo`; niebo otoczenia dema
// (jasna, lekko ciepła czasza od ~35° w górę, ciemny spód — `shipEnvColorNode('demo')`, radiancje już podzielone przez
// siłę mapy okrętów 3,5, więc fill = spec = 1); bez niebieskiego AmbientLight i fioletowego wypełnienia Core3D (amb, aux
// = 0 — farbowały cienie i dawały różowy odcień bieli). aux — mnożnik pozostałych świateł sceny (kierunkowe bez mapy
// cienia, punktowe).
export const SHIP_LIGHT_LOOKS = Object.freeze({
  gra: Object.freeze({ key: 1, fill: 1, spec: 1, amb: 1, aux: 1, self: 0, elev: 0, aoDir: 0, umbra: 1, grid: 0, gridSun: 0, gridGain: 1 }),
  cycles: Object.freeze({ key: 1.5, fill: 0.45, spec: 1.5, amb: 0.45, aux: 1, self: 1, elev: 0.61, aoDir: 0.6, umbra: 0, grid: 1, gridSun: 0, gridGain: 1 }),
  demo: Object.freeze({ key: 2.0, fill: 1, spec: 1, amb: 0, aux: 0, self: 1, elev: 0.593, aoDir: 0.6, umbra: 0, grid: 1, gridSun: 0, gridGain: 1 })
});
/** Barwa słońca na modelach względem słońca gry (mnożnik RGB): demo — słońce dema (1; 0,85; 0,66) / słońce gry 0xffeedd. */
export const SHIP_LIGHT_TINT = Object.freeze({ gra: Object.freeze([1, 1, 1]), cycles: Object.freeze([1, 1, 1]), demo: Object.freeze([1, 0.994, 0.913]) });

function flag(name) {
  try {
    const s = RenderWorld.pageSearch;
    if (!s) return null;
    return new URLSearchParams(s).get(name);
  } catch (e) { return null; }
}

// Stan startowy z adresu strony (worker: pageSearch z migawki init).
const _q = {
  swiatlo: flag('statkiSwiatlo'), niebo: flag('statkiNiebo'), cien: flag('statkiCien'), siatka: flag('statkiSiatka'),
  umbra: flag('statkiUmbra')
};
// Domyślnie wygląd „demo” (światło dema statki-3d — cel użytkownika 2026-12-03: „odtworzenie grafiki z dema w grze”);
// ?statkiSwiatlo=d — wariant D audytu („cycles”, domyślny do 2026-12-03), ?statkiSwiatlo=0 — dawny wygląd (mnożniki 1, bez
// cienia własnego, słońce gry).
const _lookName = _q.swiatlo === '0' ? 'gra' : _q.swiatlo === 'd' ? 'cycles' : 'demo';
export const SHIP_LIGHT_LOOK_START = _lookName;
const _start = { ...SHIP_LIGHT_LOOKS[_lookName] };
if (_q.cien === '1') _start.self = 1;
else if (_q.cien === '0') _start.self = 0;
// światła siatki na modelach: 0 — wcale, 1 — także w słońcu; bez flagi — wg wyglądu (cycles: tylko w cieniu)
if (_q.siatka === '0') { _start.grid = 0; _start.gridSun = 0; }
else if (_q.siatka === '1') { _start.grid = 1; _start.gridSun = 1; }
// cień planety: ile światła pośredniego zostaje w pełnym cieniu (0 = czerń, 1 = dawne wypełnienie)
if (_q.umbra !== null && _q.umbra !== '' && Number.isFinite(Number(_q.umbra))) _start.umbra = Math.min(1, Math.max(0, Number(_q.umbra)));

/** Niebo odbić mapy otoczenia okrętów: 'gra' (dawne) albo 'blender'. */
// Domyślnie dawne niebo: wariant D oceniony przez użytkownika miał dawną mapę otoczenia (przełączanie nieba w biegu w narzędziu
// nie działało). Niebo Blendera — tylko ?statkiNiebo=1 (próba, obrazu jeszcze nikt nie ocenił).
// Wygląd „demo” ma niebo dema ('demo'); ?statkiNiebo=0 — dawne niebo gry także w wyglądzie „demo”.
export const SHIP_ENV_SKY = _q.niebo === '1' ? 'blender' : _q.niebo === '0' ? 'gra' : _lookName === 'demo' ? 'demo' : 'gra';

const shared = (v) => uniform(v).setGroup(renderGroup);
/** Wspólne uniformy światła modeli (grupa renderu — jeden zapis na render dla wszystkich materiałów). */
export const shipLightUniforms = Object.freeze({
  key: shared(_start.key),
  fill: shared(_start.fill),
  spec: shared(_start.spec),
  amb: shared(_start.amb),
  aux: shared(_start.aux),
  tint: shared(new THREE.Vector3(...SHIP_LIGHT_TINT[_lookName])),
  self: shared(_start.self),
  grid: shared(_start.grid),
  gridSun: shared(_start.gridSun),
  gridGain: shared(_start.gridGain),
  umbra: shared(_start.umbra),
  elev: shared(_start.elev),
  aoDir: shared(_start.aoDir)
});
const LOOK_KEYS = ['key', 'fill', 'spec', 'amb', 'aux', 'self', 'grid', 'gridSun', 'gridGain', 'umbra', 'elev', 'aoDir'];

/** Strojenie (konsola / harness): wartości, które podano; zwraca stan. */
export function setShipLightLook(o = {}) {
  for (const k of LOOK_KEYS) {
    const v = o[k];
    if (Number.isFinite(v) && v >= 0) shipLightUniforms[k].value = v;
  }
  if (Array.isArray(o.tint) && o.tint.length === 3 && o.tint.every((v) => Number.isFinite(v) && v >= 0)) shipLightUniforms.tint.value.set(o.tint[0], o.tint[1], o.tint[2]);
  return shipLightLook();
}
export function shipLightLook() {
  const U = shipLightUniforms;
  return {
    key: U.key.value, fill: U.fill.value, spec: U.spec.value, amb: U.amb.value, aux: U.aux.value, tint: U.tint.value.toArray(), self: U.self.value, grid: U.grid.value,
    gridSun: U.gridSun.value, gridGain: U.gridGain.value, umbra: U.umbra.value, elev: U.elev.value, aoDir: U.aoDir.value,
    niebo: SHIP_ENV_SKY
  };
}

// ---------------------------------------------------------------------------
// Model światła
// ---------------------------------------------------------------------------
// Słońce gry: jedyne światło kierunkowe z mapą cienia (planet3d.assets.js — DirectSun). Inne światła (fioletowe
// wypełnienie Core3D, punktowe, siatka świateł efektów) bez zmian.
const isGameSun = (lightNode) => {
  const L = lightNode && lightNode.light;
  return !!(L && L.isDirectionalLight === true && L.castShadow === true);
};

// Kierunek słońca na modelach z elewacją `elev` (> 0): kierunek widoku → świat (z w górę), azymut bez zmian, z = sin(elev).
function sunDirElev(Lview) {
  const U = shipLightUniforms;
  const w = cameraWorldMatrix.mul(vec4(Lview, 0.0)).xyz;
  const h = max(length(w.xy), 1e-4);
  const we = vec3(w.xy.div(h).mul(cos(U.elev)), sin(U.elev));
  const v = normalize(cameraViewMatrix.mul(vec4(we, 0.0)).xyz);
  return select(U.elev.greaterThan(0.001), v, Lview);
}

/**
 * Widoczność słońca, od której cień NIE jest „głęboki”: smuga kadłuba w masce słońca ma siłę 0,55 (core3d.js
 * HULL_SHADOW_STRENGTH — widoczność 0,45), cień skał ~0,5. Głębszy daje tylko tarcza planety / księżyca i mrok pola
 * pasa — tam kadłub czernieje i świecą jego własne światła. Strażnik liczby: tests/swiatloOkretow.test.mjs.
 */
export const SHIP_UMBRA_KNEE = 0.45;

// „Światło dnia” piksela: 0 — pełny cień planety / mrok pola, 1 — słońce albo cień nie głębszy niż smuga kadłuba.
function dayLight(vis) {
  return clamp(vis.div(SHIP_UMBRA_KNEE), 0.0, 1.0);
}

// Światło pośrednie: w słońcu mnożnik wyglądu `k`, po stronie cienia 1 (wariant D: mix(1, k, vis) — bez zmian
// w smudze kadłuba), a w GŁĘBOKIM cieniu `umbra` — 0 = czerń (kadłub tylko we własnych światłach), 1 = dawna siła
// wypełnienia także w cieniu planety.
function fillGain(k, vis, day) {
  return mix(mix(shipLightUniforms.umbra, float(1.0), day), k, vis);
}

// Bramka pętli świateł siatki (węzeł float, > 0,5 = pętla): `grid` i — przy gridSun = 0 — tylko piksel w głębokim
// cieniu (poza nim światła siatki mają mnożnik 0, pętla nic by nie dołożyła). Własna próbka maski: bramkę czyta
// GridLightsNode przy budowie świateł, poza hakiem modelu.
function gridGateNode() {
  const U = shipLightUniforms;
  return U.grid.mul(select(U.gridSun.greaterThan(0.001).or(sunVisibility().lessThan(SHIP_UMBRA_KNEE - 0.001)), float(1.0), float(0.0)));
}

function wrapModel(model, selfShadow, aoNode, vis, day) {
  if (!model || model.__shipLight === true) return model;
  model.__shipLight = true;
  const U = shipLightUniforms;
  const direct = model.direct;
  if (typeof direct === 'function') {
    model.direct = function shipLightDirect(input, builder) {
      const ln = input.lightNode;
      if (isGameSun(ln)) {
        let c = input.lightColor.mul(U.key).mul(U.tint);
        if (selfShadow) c = c.mul(selfShadow);
        if (aoNode) c = c.mul(mix(float(1.0), aoNode, U.aoDir));
        input.lightColor = c;
        input.lightDirection = sunDirElev(input.lightDirection);
      } else if (ln && ln.isGridLightsNode === true) {
        // Światła siatki: w głębokim cieniu pełne, poza nim × gridSun. BŁYSKI efektów (lufy, trafienia, dysze przy ciągu —
        // moc / zasięg wysoka, jak na skórze sprite'a: hullEffectLightingPbr) mają zanik skupiony do jądra — kałuża
        // światła przy źródle zamiast białego kadłuba; światła własne modeli (lampy pokładowe, reflektory — właściciel
        // MODEL_LIGHT_OWNER) i światła pola zostają z zanikiem siatki.
        const g = input.gridLight;
        let c = input.lightColor;
        if (g && g.col && g.att && g.x && g.range && g.owner) {
          const peak = max(g.col.x, max(g.col.y, g.col.z));
          const flash = smoothstep(EFFECT_FLASH_RATIO[0], EFFECT_FLASH_RATIO[1], peak.div(max(g.range, 1.0)))
            .mul(step(g.owner, float(MODEL_LIGHT_OWNER - 0.5)));
          c = g.col.mul(mix(g.att, hullEffectAtt(g.att, g.x), flash));
        }
        // zmienna w ciele pętli: rozproszone i połysk modelu czytają tę samą wartość
        input.lightColor = c.mul(mix(float(1.0), U.gridSun, day)).mul(U.gridGain).toVar();
      } else if (ln && ln.light && (ln.light.isDirectionalLight === true || ln.light.isPointLight === true)) {
        // pozostałe światła sceny (fioletowe wypełnienie Core3D, światło rdzenia): × aux — w wyglądzie „demo” zgaszone
        input.lightColor = input.lightColor.mul(U.aux);
      }
      return direct.call(this, input, builder);
    };
  }
  const indD = model.indirectDiffuse;
  if (typeof indD === 'function') {
    model.indirectDiffuse = function shipLightIndirectDiffuse(builder) {
      const ctx = builder.context;
      const ir = ctx.irradiance, ib = ctx.irradianceNieba;      // ib — niebo z mapy otoczenia, część ir (three/zgodnosc.js)
      if (!ir || !ir.isNode) return indD.call(this, builder);
      ctx.irradiance = (ib ? ir.sub(ib) : ir).mul(fillGain(U.amb, vis, day));
      if (ib) ctx.irradiance = ctx.irradiance.add(ib.mul(fillGain(U.fill, vis, day)));
      try { return indD.call(this, builder); } finally { ctx.irradiance = ir; }
    };
  }
  const indS = model.indirectSpecular;
  if (typeof indS === 'function') {
    model.indirectSpecular = function shipLightIndirectSpecular(builder) {
      const ctx = builder.context;
      const r = ctx.radiance;
      if (!r || !r.isNode || !ctx.irradianceNieba) return indS.call(this, builder);
      ctx.radiance = r.mul(U.spec).mul(mix(U.umbra, float(1.0), day));
      try { return indS.call(this, builder); } finally { ctx.radiance = r; }
    };
  }
  return model;
}

/**
 * Światło modeli na materiale (po applySunShadowToBuiltinMaterial — hak maski słońca zostaje pod spodem).
 * selfShadow — węzeł float cienia własnego (hullSelfShadowNode) albo null (partie wież i dysz).
 */
export function applyShipLighting(mat, { selfShadow = null, grid = true } = {}) {
  if (!mat) return mat;
  if (grid) {
    enableGridLights(mat);
    mat.gridLightsGate = gridGateNode();
  }
  const prevSetup = Object.prototype.hasOwnProperty.call(mat, 'setupLightingModel') ? mat.setupLightingModel : null;
  const prevKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  const tag = selfShadow ? 'shipLight:self' : 'shipLight';
  // Poświata krawędzi sylwetki (createShipMaterial — `shipRimNode`, składnik emisji) to udawane światło nieba:
  // w głębokim cieniu gaśnie jak reszta światła pośredniego (emisja − krawędź × (1 − mix(umbra, 1, światło dnia));
  // poza nim odejmuje zero — obraz bez zmian). Emisja paneli, żar ran i dysz zostają.
  if (mat.shipRimNode && mat.shipRimNode.isNode && mat.emissiveNode && mat.emissiveNode.isNode && mat.__shipRimShaded !== true) {
    mat.__shipRimShaded = true;
    mat.emissiveNode = mat.emissiveNode.sub(mat.shipRimNode.mul(float(1.0).sub(mix(shipLightUniforms.umbra, float(1.0), dayLight(sunVisibility())))));
  }
  mat.setupLightingModel = function shipLightingModel(builder) {
    const model = prevSetup ? prevSetup.call(this, builder) : Object.getPrototypeOf(this).setupLightingModel.call(this, builder);
    const ao = this.aoNode && this.aoNode.isNode ? this.aoNode : null;
    // Widoczność słońca i światło dnia RAZ na piksel, przypisane tutaj (główny stos fragmentu, przed światłami):
    // czytają je pętla świateł siatki i światło pośrednie — zmienna przypisana w gałęzi nie miałaby wartości poza nią
    // (pułapka 39).
    const vis = float(1.0).toVar();
    vis.assign(sunVisibility());
    const day = float(1.0).toVar();
    day.assign(dayLight(vis));
    return wrapModel(model, selfShadow, ao, vis, day);
  };
  mat.customProgramCacheKey = function shipLightCacheKey() {
    const base = prevKey ? prevKey.call(this) : Object.getPrototypeOf(this).customProgramCacheKey.call(this);
    return `${base}|${tag}`;
  };
  mat.needsUpdate = true;
  return mat;
}

// ---------------------------------------------------------------------------
// Niebo odbić (mapa otoczenia PMREM okrętów)
// ---------------------------------------------------------------------------
/**
 * Węzeł barwy kuli otoczenia (MeshBasicNodeMaterial, BackSide; kierunek = normalize(positionLocal), z w górę).
 * 'gra' — dawny gradient z pasem mgławicy i ciepłą plamą; 'blender' — promienie połysku scen Blendera.
 */
export function shipEnvColorNode(sky = SHIP_ENV_SKY) {
  if (sky === 'demo') {
    // Niebo dema statki-3d (NASTAWY_SCENY: nieboZenit, nieboSpod, nieboHoryzont) bez łuny słońca (mapa gry nie obraca się
    // za słońcem): jasna, lekko ciepła czasza od ~35° w górę, horyzont i spód ciemne — pokład w cieniu trzyma 35–40%
    // pokładu w słońcu, ściana odwrócona ~19%. ÷ 3,5: siła mapy okrętów (envMapIntensity) mnoży rozproszone i odbicia.
    return Fn(() => {
      const d = normalize(positionLocal);
      const up = d.z.mul(0.5).add(0.5);
      const base = mix(vec3(0.022, 0.021, 0.02), vec3(0.55, 0.52, 0.475), smoothstep(0.55, 0.95, up));
      const spod = vec3(0.016, 0.016, 0.017).mul(smoothstep(0.1, 0.9, up.oneMinus()));
      return base.add(spod).div(3.5);
    })();
  }
  if (sky === 'blender') {
    return Fn(() => {
      const d = normalize(positionLocal);
      // Blender (scena.py): gor = mapRange(Incoming.z, 0,6 → 0, −0,9 → 1), Incoming = −kierunek promienia;
      // barwa mix((0,25; 0,30; 0,45), (1; 0,90; 0,78), gor) × (0,12 + 0,75 · gor).
      const g = clamp(d.z.add(0.6).div(1.5), 0.0, 1.0);
      const col = mix(vec3(0.25, 0.30, 0.45), vec3(1.0, 0.90, 0.78), g);
      // × 0,2: siła mapy okrętów (envMapIntensity 3,5) mnoży i rozproszone, i odbicia — wartości Blendera wprost dawały
      // ~5–10× jaśniejsze otoczenie niż dawne niebo (kadłub przepalony na biało, zwłaszcza w cieniu planety)
      return col.mul(g.mul(0.75).add(0.12)).mul(0.2);
    })();
  }
  return Fn(() => {
    const d = normalize(positionLocal);
    const up = d.z.mul(0.5).add(0.5);
    const base = mix(vec3(0.010, 0.012, 0.020), vec3(0.060, 0.070, 0.100), up);
    const band = exp(dot(d, normalize(vec3(0.25, 0.35, 0.9))).pow(2.0).mul(-6.0));
    const warm = pow(max(dot(d, normalize(vec3(0.6, -0.4, 0.55))), 0.0), 6.0);
    return base.add(vec3(0.020, 0.030, 0.060).mul(band)).add(vec3(0.45, 0.40, 0.32).mul(warm));
  })();
}

// ---------------------------------------------------------------------------
// Cień własny z mapy wysokości modelu
// ---------------------------------------------------------------------------
export const HULL_SELF_SHADOW = Object.freeze({
  steps: 20,        // próbek promienia
  cheapSteps: 8,    // próbek promienia w wariancie „tańszy cień z bliska” (opcja grafiki `selfShadow`)
  startCells: 2.5,  // pierwsza próbka [komórek mapy] — bez samocienia ściany, na której leży punkt
  normalCells: 0.75, // odsunięcie wzdłuż normalnej [komórek]
  soft: 0.03,       // półcień: szerokość ~ odległość · soft (słońce ~1,2° w scenach Blendera)
  reach: 1.15,      // zasięg promienia: do wysokości szczytu modelu × reach
  escapeCells: 1.0  // punkt „poza kolumną”, gdy mapa w nim ≤ z + escapeCells komórek
});
const EMPTY_H = -1000;

function halfTexture(data, W, H) {
  const t = new THREE.DataTexture(data, W, H, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
const HM_PLACEHOLDER = halfTexture(new Uint16Array([THREE.DataUtils.toHalfFloat(EMPTY_H)]), 1, 1);
HM_PLACEHOLDER.name = 'okręt 3D: mapa wysokości (zastępcza)';

/**
 * Tekstura mapy wysokości modelu (R16F, puste komórki −1000) i dane do uniformów materiału.
 * hm — { x0, y0, cell, W, H, top } (shipGlb.js buildHeightMap). null — model bez mapy.
 */
export function hullHeightTexture(hm) {
  if (!hm || !hm.top || !(hm.W > 0) || !(hm.H > 0)) return null;
  const n = hm.W * hm.H;
  const data = new Uint16Array(n);
  let zmax = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = hm.top[i];
    if (Number.isFinite(v)) { data[i] = THREE.DataUtils.toHalfFloat(v); if (v > zmax) zmax = v; }
    else data[i] = THREE.DataUtils.toHalfFloat(EMPTY_H);
  }
  const tex = halfTexture(data, hm.W, hm.H);
  tex.name = 'okręt 3D: mapa wysokości';
  // uv = (xy − (x0 − ½ komórki, y0 − ½ komórki)) · (1 / (W · komórka), 1 / (H · komórka)) — środek komórki i w x0 + i·komórka
  const rect = new THREE.Vector4(hm.x0 - 0.5 * hm.cell, hm.y0 - 0.5 * hm.cell, 1 / (hm.W * hm.cell), 1 / (hm.H * hm.cell));
  const info = new THREE.Vector4(Number.isFinite(zmax) ? zmax : 0, hm.cell, 1, 0);
  return { texture: tex, rect, info };
}

const _rect0 = new THREE.Vector4(0, 0, 1, 1);
const _info0 = new THREE.Vector4(0, 1, 0, 0);
const _sunW = new THREE.Vector3();
const _sunL = new THREE.Vector3();
const _inv = new THREE.Matrix4();
let _sunSource = null;
/** Źródło kierunku słońca: () => DirectionalLight | null (Core3D._sunShadowLight). */
export function setShipSunSource(fn) { _sunSource = typeof fn === 'function' ? fn : null; }

/** Kierunek DO słońca w układzie obiektu (jednostkowy). */
function sunDirLocal(object, out) {
  const L = _sunSource ? _sunSource() : null;
  if (!L || !object) return out.set(0, 0, 1);
  _sunW.copy(L.position);
  if (L.target) _sunW.sub(L.target.position);
  if (_sunW.lengthSq() < 1e-9) return out.set(0, 0, 1);
  _sunW.normalize();
  const e = shipLightUniforms.elev.value;
  if (e > 0.001) {
    const h = Math.sqrt(_sunW.x * _sunW.x + _sunW.y * _sunW.y) || 1;
    _sunW.set((_sunW.x / h) * Math.cos(e), (_sunW.y / h) * Math.cos(e), Math.sin(e));
  }
  _inv.copy(object.matrixWorld).invert();
  return out.copy(_sunW).transformDirection(_inv);
}

/**
 * Węzeł float: widoczność słońca z cienia własnego modelu (1 — słońce, 0 — cień). Per materiał (model):
 * `material.uniforms.hullHeight` (tekstura), `hullHeightRect`, `hullHeightInfo` (x — szczyt modelu, y — komórka,
 * z — 1 = mapa jest); per obiekt: `object.userData.hmScale` (pozycja geometrii → układ modelu; 0 — bez cienia).
 * Jeden graf na wariant materiału — wartości przez onObjectUpdate.
 */
export function hullSelfShadowNode() {
  const U = shipLightUniforms;
  const hm = teksturaObiektu('hullHeight', HM_PLACEHOLDER, vec2(0.5));
  const uRect = uniform(new THREE.Vector4(0, 0, 1, 1)).onObjectUpdate(({ material }) => material?.uniforms?.hullHeightRect?.value || _rect0);
  const uInfo = uniform(new THREE.Vector4()).onObjectUpdate(({ material }) => material?.uniforms?.hullHeightInfo?.value || _info0);
  const uScale = uniform(0).onObjectUpdate(({ object }) => Number(object?.userData?.hmScale) || 0);
  const uSun = uniform(new THREE.Vector3(0, 0, 1)).onObjectUpdate(({ object }) => sunDirLocal(object, _sunL));
  const S = HULL_SELF_SHADOW;
  // TAŃSZY CIEŃ Z BLISKA (2026-12-08, wariant opcji grafiki `selfShadow` — shipModels3DGame.js): obiekt z
  // `userData.selfSteps` < steps liczy promień z `cheapSteps` próbkami zamiast `steps` — ten sam graf i pipeline
  // (uniform per obiekt wybiera jedną z dwóch pętli o stałej długości gałęzią jednolitą PRZED pętlą; domyślna ścieżka to
  // dawna pętla bez zmian — pętla z gałęzią w każdym kroku kosztowała ~0,5 ms przy zoomie 3,2 w 6400 × 1800).
  const uCheap = uniform(0).onObjectUpdate(({ object }) => {
    const n = Number(object?.userData?.selfSteps);
    return n >= 1 && n < S.steps ? 1 : 0;
  });
  return Fn(() => {
    const vis = float(1.0).toVar();
    If(U.self.greaterThan(0.001).and(uInfo.z.greaterThan(0.5)).and(uScale.greaterThan(0.0)), () => {
      const N = normalize(attribute('normal', 'vec3'));
      const L = uSun;
      If(dot(N, L).greaterThan(0.0), () => {
        const cell = uInfo.y;
        const P = attribute('position', 'vec3').mul(uScale).add(N.mul(cell.mul(S.normalCells))).toVar();
        const sampleH = (xy) => {
          const uv = xy.sub(uRect.xy).mul(uRect.zw).toVar();
          const inside = uv.x.greaterThanEqual(0.0).and(uv.y.greaterThanEqual(0.0)).and(uv.x.lessThanEqual(1.0)).and(uv.y.lessThanEqual(1.0));
          return select(inside, hm.sample(uv).level(0).r, float(EMPTY_H));
        };
        // Mapa wysokości nie zna nawisów: punkt POD górą swojej kolumny (ściana pochylona na zewnątrz, ściana pod szerszym
        // dachem) zasłaniałaby własna kolumna — zasłonę liczy się dopiero od wyjścia promienia z kolumny (h < z promienia).
        const escaped = sampleH(P.xy).lessThanEqual(P.z.add(cell.mul(S.escapeCells))).toVar();
        const t0 = cell.mul(S.startCells);
        const tMax = max(uInfo.x.mul(S.reach).sub(P.z).div(max(L.z, 0.12)), t0.mul(2.0)).toVar();
        const occ = float(0.0).toVar();
        const march = (n) => Loop(n, ({ i }) => {
          const f = float(i).add(1.0).div(n);
          const t = mix(t0, tMax, f.mul(f)).toVar();
          const q = P.add(L.mul(t)).toVar();
          const h = sampleH(q.xy).toVar();
          const out = escaped.or(h.lessThan(q.z));
          occ.assign(max(occ, select(out, h.sub(q.z).div(t.mul(S.soft).add(cell.mul(0.5))), float(0.0))));
          escaped.assign(out);
        });
        If(uCheap.greaterThan(0.5), () => { march(S.cheapSteps); }).Else(() => { march(S.steps); });
        vis.assign(float(1.0).sub(smoothstep(0.0, 1.0, occ).mul(U.self)));
      });
    });
    return vis;
  })();
}
