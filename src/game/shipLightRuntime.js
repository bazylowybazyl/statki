import {
  LIGHT_DEFAULTS,
  LIGHT_KINDS,
  normalizeLightsBlock
} from '../ui/shipLightEditorModel.js';
import { navBlinkCode, navBlinkValue, navPhaseOf, navLightHullKeyOf } from '../data/shipNavLights.js';
// Lampy pokładowe (2026-11-11, stan zasilania okrętu): miejsca z tabeli kadłuba, klucz kadłuba z bloku lamp nawigacyjnych.
import { SHIP_DECK_LIGHTS } from '../data/shipDeckLights.js';
import { shipPowerLook } from './shipPower.js';

/** Billboardy lamp nawigacyjnych: od promienia kadłuba [px ekranu] zaczynają się, od drugiej wartości — pełne. */
export const NAV_SPRITE_FADE_PX = Object.freeze([10, 30]);

// Stan zasilania okrętu (src/game/shipPower.js): mnożnik świateł zewnętrznych (billboardy, rozlew lamp na sąsiadów,
// reflektory, siatka świateł) — `nav` dla lamp nawigacyjnych, inaczej kanał lamp i reflektorów; migotanie po trafieniu
// dużego kalibru (`__powerFlick` 0..1) przygasza. Encja bez stanu i bez migotania — 1.
const _pwrCh = {};
export function entityPowerLightGain(entity, nav = false) {
  const pw = entity?.shipPower;
  const f = Number(entity?.__powerFlick) || 0;
  if (!pw && !(f > 0)) return 1;
  let g = 1;
  if (pw) {
    shipPowerLook(pw.state, Number(pw.t) || 0, _pwrCh);
    g = nav ? _pwrCh.nav : _pwrCh.flood;
  }
  return f > 0 ? g * (1 - 0.75 * Math.min(1, f)) : g;
}
// Maskowanie (2026-10-04): lampy gasną z komórką kadłuba pod sobą, reflektory i rozlew lamp z resztą okrętu.
import { cloakLightGain, entityCloakVisAt } from './cloakLook.js';
// Rozpad kadłuba belkowego (2026-10-05): lampa gaśnie, gdy komórka pod nią nie jest już żywym węzłem ciała
// właściciela (odcięta z odłamem albo zestrzelona) — hullMounts.js.
import {
  beginHullMountBind,
  bindHullMount,
  createHullMountSet,
  mountHullOf,
  refreshHullMountSet
} from './hullMounts.js';

// Na kadłub: lampy z edytora (sześć nawigacyjnych + reflektory) i światła innych statków.
export const MAX_SHADER_SHIP_LIGHTS = 64;
export const MAX_EXTERNAL_ROAD_SHADER_LIGHTS = 8;
// Lampy pozycyjne innych statków w payloadzie kadłuba (rozlew błysku).
export const MAX_EXTERNAL_OMNI_SHADER_LIGHTS = 4;
// Sześć lamp na okręt: 170 okrętów w kadrze. 1024 — do tylu macierzy three trzyma instancje w buforze uniformów.
export const MAX_NAV_LIGHT_SPRITES = 1024;

// Zasłanianie lamp pozycyjnych (billboardy FG) obrazem NAD okrętem, który nie zna głębi — dla wszystkich okrętów
// (nadproże bramy hali K-7 nad okrętem w bramie — src/game/k7GateLintels.js): (x, y) świata gry → true = zasłonięta.
let _positionLightOcclusion = null;
export function setPositionLightOcclusion(fn) {
  _positionLightOcclusion = typeof fn === 'function' ? fn : null;
}

// Reflektory otoczenia generowane z obrysu lamp, gdy kadłub nie ma własnych
// (brak lamp `flood` i reflektorów `road` skierowanych w bok lub do tyłu).
// Progi w j. świata długości kadłuba: rufa od małych okrętów, jedna para burt
// dla średnich, dwie pary dla dużych (user 2026-09-26: „jeden reflektor na
// tyle, po dwa na każdy bok (na duże statki)”).
export const AUTO_FLOOD = Object.freeze({
  rearMinLen: 150,
  midMinLen: 250,
  pairMinLen: 600,
  pairAt: Object.freeze([0.3, 0.68]),   // położenie par wzdłuż kadłuba (od rufy)
  midAt: 0.5,
  inboard: 0.88,                        // lampa tuż wewnątrz obrysu lamp pozycyjnych
  // Zasięg stożka (px sprite'a) = ułamek długości: sięga kadłuba okrętu obok
  // w szyku (~1000 j. u Atlasa, jak światło pola). Na własnym pancerzu stożka
  // nie ma (hexShips3D) — tylko lampa.
  rangeFrac: 0.6
});

// Lampy pozycyjne jako światła na skałach i innych statkach (buildNavLightClusters): do `maxLamps` lamp każda świeci
// sama (światła nawigacyjne — sześć); kadłub z większą liczbą (lampy dołożone w edytorze) — grupy burta × połowa długości.
export const NAV_CLUSTER = Object.freeze({
  maxLamps: 6,
  reachWorld: 260,       // najmniejszy zasięg rozlewu [j. świata]
  reachPerLength: 0.3,   // zasięg rozlewu jako ułamek długości kadłuba (duży okręt sięga sąsiada w szyku)
  powerMul: 0.5          // moc błysku na cudzym kadłubie i skałach względem mocy lampy (jasny kadłub nie traci barwy)
});
const EPSILON = 1e-6;
const LIGHT_KIND_LIST = Object.values(LIGHT_KINDS);

// Podpis payloadu świateł jako liczba (FNV-1a 32-bit), nie `join('|')` —
// podpis liczy się dla każdej encji w każdej klatce, a string na ~300 części
// (Atlas: 22 lampy) był jednym z głównych kosztów „U hex”. Liczby mieszamy po
// bitach Float64 (bez alokacji), stringi po kodach znaków. Kolizje są pomijalne:
// podpis porównujemy tylko z poprzednim podpisem tej samej encji.
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const _hashF64 = new Float64Array(1);
const _hashU32 = new Uint32Array(_hashF64.buffer);

function hashMixNumber(hash, value) {
  _hashF64[0] = Number(value);
  hash = Math.imul(hash ^ _hashU32[0], FNV_PRIME);
  return Math.imul(hash ^ _hashU32[1], FNV_PRIME);
}

function hashMixString(hash, value) {
  const str = typeof value === 'string' ? value : String(value ?? '');
  hash = Math.imul(hash ^ str.length, FNV_PRIME);
  for (let i = 0; i < str.length; i++) hash = Math.imul(hash ^ str.charCodeAt(i), FNV_PRIME);
  return hash;
}

// Znacznik sekcji świateł zewnętrznych w podpisie (dawne 'external' w join).
const HASH_EXTERNAL_SECTION = 0x45585452;

// Literał GLSL z gwarantowaną kropką dziesiętną (1 -> "1.0000").
export function glslFloat(value, fallback = 0) {
  const num = Number(value);
  return (Number.isFinite(num) ? num : fallback).toFixed(4);
}

function round2(value) {
  const num = Number(value) || 0;
  const sign = num < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(num) * 100) / 100;
}

function clamp(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function clampLightLimit(value, fallback = MAX_SHADER_SHIP_LIGHTS) {
  const num = Number(value);
  const limit = Number.isFinite(num) ? num : fallback;
  return Math.max(0, Math.min(MAX_SHADER_SHIP_LIGHTS, Math.floor(limit)));
}

function normalizeDeg(value, fallback = 0) {
  let deg = Number.isFinite(Number(value)) ? Number(value) : Number(fallback) || 0;
  while (deg > 180) deg -= 360;
  while (deg < -180) deg += 360;
  return deg;
}

function expandHex(value, fallback = '#ffffff') {
  const raw = String(value || fallback || '#ffffff').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
  if (/^#[0-9a-f]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`;
  }
  return expandHex(fallback, '#ffffff');
}

export function hexToRgb01(value, fallback = '#ffffff') {
  const hex = expandHex(value, fallback);
  return {
    r: parseInt(hex.slice(1, 3), 16) / 255,
    g: parseInt(hex.slice(3, 5), 16) / 255,
    b: parseInt(hex.slice(5, 7), 16) / 255
  };
}

// Barwa lampy z napisu w gorących pętlach klatki (emitery reflektorów, sprite'y lamp): ten sam wynik co
// hexToRgb01, z pamięci po (napis, zapas) — parsowanie (trim, regex, slice, parseInt) i nowy obiekt szły co klatkę
// na każdą lampę w kadrze. Obiekt barwy wspólny — konsumenci (shader kadłuba, siatka świateł, billboardy)
// tylko go czytają.
const _rgbByFallback = new Map();
function cachedRgb01(value, fallback) {
  if (typeof value !== 'string') return hexToRgb01(value, fallback);
  let byValue = _rgbByFallback.get(fallback);
  if (byValue === undefined) { byValue = new Map(); _rgbByFallback.set(fallback, byValue); }
  let rgb = byValue.get(value);
  if (rgb === undefined) {
    if (byValue.size >= 4096) byValue.clear();
    rgb = hexToRgb01(value, fallback);
    byValue.set(value, rgb);
  }
  return rgb;
}

// ── Wyniki bez alokacji w gorących pętlach klatki (2026-11-02, klatka workera pod 240 Hz) ─────────────────────
// Pomocnicze pozycje, skale i kierunki zwracały nowy obiekt na każde wywołanie — po 3–4 na encję na klatkę w każdym
// z budowniczych (emitery, grupy lamp, billboardy, payload z indeksem), a rekordy emiterów, grup i billboardów oraz
// pakiety świateł zewnętrznych powstawały od nowa w każdej klatce (w bitwie ~9 tys. obiektów na klatkę). Teraz:
// wynik do `out` (bez `out` — nowy obiekt jak dotąd: API, własne lampy z pamięci per encja), scratche modułu osobne
// dla każdej roli (wywołania zagnieżdżone — packExternal… → worldToEntitySpritePixels — nie nadpisują sobie
// wyników), rekordy budowniczych z puli przypiętej do tablicy `out` (konsumenci czytają je w tej samej klatce),
// pakiety zewnętrzne z pierścienia PACK_RING (payload czytany od razu; dwa kolejne payloady nie dzielą obiektów —
// testy porównują je po wartościach).
const _hpScaleB = { x: 1, y: 1, uniform: 1 };   // skala hardpointów w budowniczych
const _spScaleB = { x: 1, y: 1, uniform: 1 };   // skala sprite'a w budowniczych
const _posB = { x: 0, y: 0 };                   // pozycja w budowniczych
const _localB = { x: 0, y: 0 };                 // lampa w px sprite'a (billboardy)
const _hpScaleL = { x: 1, y: 1, uniform: 1 };   // getEntityHullLengthWorld
const _spScaleL = { x: 1, y: 1, uniform: 1 };
const _hpScaleP = { x: 1, y: 1, uniform: 1 };   // buildShipLightShaderPayload (porównanie z pamięcią)
const _posR = { x: 0, y: 0 };                   // roadEmittersMayReach
const _spScaleR = { x: 1, y: 1, uniform: 1 };
const _posC = { x: 0, y: 0 };                   // buildCombinedShipLightShaderPayload
const _spScaleC = { x: 1, y: 1, uniform: 1 };
const _posT = { x: 0, y: 0 };                   // worldToEntitySpritePixels
const _spScaleT = { x: 1, y: 1, uniform: 1 };
const _spScaleD = { x: 1, y: 1, uniform: 1 };   // worldDirToEntitySpriteDir
const _spScaleX = { x: 1, y: 1, uniform: 1 };   // packExternal…ForTarget

export function getEntityLightScale(entity, out = { x: 1, y: 1, uniform: 1 }) {
  const scaleXRaw = Number(entity?.__hardpointScaleX);
  const scaleYRaw = Number(entity?.__hardpointScaleY);
  const uniformRaw = Number(entity?.__hardpointScale);
  const uniform = Number.isFinite(uniformRaw) && uniformRaw > 0 ? uniformRaw : 1;
  const scaleX = Number.isFinite(scaleXRaw) && scaleXRaw > 0 ? scaleXRaw : uniform;
  const scaleY = Number.isFinite(scaleYRaw) && scaleYRaw > 0 ? scaleYRaw : uniform;
  out.x = scaleX;
  out.y = scaleY;
  out.uniform = (scaleX + scaleY) * 0.5;
  return out;
}

function getEntityLightSource(entity) {
  return entity?.editorLights || entity?.visual?.lights || entity?.capitalProfile?.lights || entity?.profile?.lights;
}

// Znormalizowany blok lamp per obiekt źródłowy. getEntityLights leci 2–3 razy
// per encja per klatkę (emitery, billboardy, payload shadera), a normalizacja
// budowała blok, tablice i obiekt na każdy marker. Źródła (`editorLights`
// z npcHardpointRuntime / shipBridge / index.html) są podmieniane całościowo,
// nigdy edytowane w miejscu, więc nowe źródło = nowy klucz = nowa normalizacja.
// Wynik jest tylko do odczytu (wspólny dla wszystkich wywołań).
const normalizedLightsCache = new WeakMap();
// LAMPY POKŁADOWE (2026-11-11, prośba użytkownika: „mini lampy oświetlające kadłub, np. z mostka i innych
// elementów”): rodzaj `deck` bloku lamp — tylko w payloadzie shadera własnego kadłuba (typ 4: świeci w dół na blachę,
// jasność i barwa z kanałów zasilania — hexShips3D.js syncEntityPowerUniforms); bez billboardów, grup i siatki
// świateł. Miejsca: SHIP_DECK_LIGHTS (klucz edytora z lamp nawigacyjnych bloku), mocowania jak inne lampy.
export const DECK_KIND = 'deck';
export const DECK_LIGHT_LOOK = {
  color: '#ffe2b4',  // rejs: ciepła biel (tryb bojowy — czerwień w shaderze)
  power: 1.25,
  spread: 15         // zasięg plamy na blasze × promień lampy [px sprite'a]
};
const _deckMarkers = new Map();
function deckMarkersFor(key) {
  if (!key) return EMPTY_DECK;
  let list = _deckMarkers.get(key);
  if (list) return list;
  const row = SHIP_DECK_LIGHTS[key];
  list = Object.freeze(row ? row.p.map(([x, y, d, kind], i) => Object.freeze({
    id: `deck_${i}`, x, y, radius: row.r, d: Math.max(0, Math.min(1, Number(d) || 0)), deckKind: kind,
    // ziarno migotania 0..1 (deterministyczne — złoty podział)
    seed: (i * 0.6180339887) % 1
  })) : []);
  _deckMarkers.set(key, list);
  return list;
}
const EMPTY_DECK = Object.freeze([]);

const EMPTY_LIGHTS_BLOCK = Object.freeze({
  [LIGHT_KINDS.POSITION]: Object.freeze([]),
  [LIGHT_KINDS.ROAD]: Object.freeze([]),
  [LIGHT_KINDS.FLOOD]: Object.freeze([]),
  [DECK_KIND]: EMPTY_DECK,
  hullLenPx: 0
});

export function getEntityLights(entity) {
  // Lampy chwilowo zgaszone przez obraz (fregata zwiadu w luku Atlasa — src/3d/cargo/scoutBay3D.js).
  if (entity && entity.__lightsHidden === true) return EMPTY_LIGHTS_BLOCK;
  const source = getEntityLightSource(entity);
  if (!source || typeof source !== 'object') return EMPTY_LIGHTS_BLOCK;
  let block = normalizedLightsCache.get(source);
  if (block === undefined) {
    block = normalizeLightsBlock(source);
    // Reflektory otoczenia mają kadłuby w danych (SHIP_FLOOD_LIGHTS); generator z obrysu lamp tylko na życzenie źródła.
    addAutoFloodMarkers(block, source.autoFlood === true);
    // Lampy pokładowe kadłuba (po obrysie — nie zmieniają długości kadłuba i progów reflektorów).
    block[DECK_KIND] = deckMarkersFor(navLightHullKeyOf(source.position));
    normalizedLightsCache.set(source, block);
  }
  // Kadłub belkowy: bez lamp, których komórka nie jest już żywym węzłem ciała encji (liveLightsBlock).
  block = liveLightsBlock(entity, block);
  // Reflektory wyłączone (`entity.roadLightsOff`, klawisz L gracza): ten sam blok bez
  // lamp `road` i `flood` — pozycyjne i długość obrysu zostają. Wariant w cache per źródło.
  if (entity.roadLightsOff) {
    let dark = darkLightsCache.get(block);
    if (dark === undefined) {
      dark = {
        [LIGHT_KINDS.POSITION]: block[LIGHT_KINDS.POSITION],
        [LIGHT_KINDS.ROAD]: EMPTY_LIGHTS_BLOCK[LIGHT_KINDS.ROAD],
        [LIGHT_KINDS.FLOOD]: EMPTY_LIGHTS_BLOCK[LIGHT_KINDS.FLOOD],
        // lampy pokładowe to nie reflektory — L ich nie gasi
        [DECK_KIND]: block[DECK_KIND] || EMPTY_DECK,
        hullLenPx: block.hullLenPx
      };
      darkLightsCache.set(block, dark);
    }
    return dark;
  }
  return block;
}
const darkLightsCache = new WeakMap();

// Lampy na kadłubie belkowym (hullBodies.js) leżą w pikselach sprite'a właściciela. Po rozpadzie lampy odpadłej
// części zostawały na rodzicu w tym samym miejscu sprite'a: nad dryfującym wrakiem, potem w pustce — i dalej
// świeciły na skały i inne okręty. Każda lampa bloku (także automatyczne reflektory otoczenia) ma komórkę siatki
// belek (hullMounts.js); blok encji = lampy, których komórka jest żywym węzłem jej BIEŻĄCEGO ciała. Wiązanie
// raz na blok (agonia hulka podmienia źródło — nowy blok, nowe wiązanie po siatce spoczynkowej, więc zgaszona
// lampa nie wraca), żywotność tylko przy zmianie ciała; ten sam stan = ten sam obiekt bloku (cache payloadu
// kadłuba i grup lamp trzymają się tożsamości). Długość obrysu (`hullLenPx`, progi reflektorów) zostaje z bloku.
const liveLightsCache = new WeakMap();
const LIGHT_KIND_ORDER = [LIGHT_KINDS.POSITION, LIGHT_KINDS.ROAD, LIGHT_KINDS.FLOOD, DECK_KIND];

// Skale hardpointów jak getEntityLightScale, bez obiektu (getEntityLights idzie kilka razy na encję na klatkę).
function lightScaleX(entity) {
  const raw = Number(entity.__hardpointScaleX);
  if (Number.isFinite(raw) && raw > 0) return raw;
  const u = Number(entity.__hardpointScale);
  return Number.isFinite(u) && u > 0 ? u : 1;
}

function lightScaleY(entity) {
  const raw = Number(entity.__hardpointScaleY);
  if (Number.isFinite(raw) && raw > 0) return raw;
  const u = Number(entity.__hardpointScale);
  return Number.isFinite(u) && u > 0 ? u : 1;
}

function liveLightsBlock(entity, block) {
  const hull = mountHullOf(entity);
  if (!hull) return block;
  let rec = liveLightsCache.get(entity);
  if (rec === undefined) {
    rec = { block: null, hsx: 0, hsy: 0, set: createHullMountSet(), version: -1, filtered: block };
    liveLightsCache.set(entity, rec);
  }
  const set = rec.set;
  const hsx = lightScaleX(entity), hsy = lightScaleY(entity);
  if (rec.block !== block || set.lineage !== hull.dmgKey || rec.hsx !== hsx || rec.hsy !== hsy) {
    let n = 0;
    for (let k = 0; k < LIGHT_KIND_ORDER.length; k++) n += (block[LIGHT_KIND_ORDER[k]] || EMPTY_DECK).length;
    const rest = beginHullMountBind(set, hull, n);
    let at = 0;
    for (let k = 0; k < LIGHT_KIND_ORDER.length; k++) {
      const list = block[LIGHT_KIND_ORDER[k]] || EMPTY_DECK;
      for (let i = 0; i < list.length; i++) {
        set.cells[at++] = bindHullMount(hull, (Number(list[i].x) || 0) * hsx, (Number(list[i].y) || 0) * hsy, rest);
      }
    }
    rec.block = block;
    rec.hsx = hsx;
    rec.hsy = hsy;
  }
  refreshHullMountSet(set, hull, entity);
  if (rec.version !== set.version) {
    rec.version = set.version;
    rec.filtered = set.dead === 0 ? block : filterLightsBlock(block, set.alive);
  }
  return rec.filtered;
}

// Blok z samymi żywymi lampami (kolejność rodzajów jak przy wiązaniu). Markery wspólne z blokiem źródłowym.
function filterLightsBlock(block, alive) {
  const out = { hullLenPx: block.hullLenPx };
  let at = 0;
  for (let k = 0; k < LIGHT_KIND_ORDER.length; k++) {
    const kind = LIGHT_KIND_ORDER[k];
    const list = block[kind] || EMPTY_DECK;
    const kept = [];
    for (let i = 0; i < list.length; i++) if (alive[at++]) kept.push(list[i]);
    out[kind] = kept;
  }
  return out;
}

/**
 * Ile WŁASNYCH reflektorów dalekich ma okręt (znaczniki `road` w źródle lamp) — także zgaszonych: komórka
 * kadłuba pod lampą martwa albo odcięta odłamem (liveLightsBlock), agonia hulka (shipBridge.js: pierwotne lampy
 * w `bridgeState.navOriginal`). Światło pola (lightGrid.addShipLights) daje zastępczą parę na dziobie tylko
 * okrętom bez własnych (0) — zgaszone nie wracają jako zastępcze — i dzieli moc przez liczbę z układu, nie
 * przez żywe (lampa nie jaśnieje, gdy sąsiednia zgaśnie).
 */
export function entityOwnRoadLightCount(entity) {
  const source = getEntityLightSource(entity);
  const n = source && typeof source === 'object' && Array.isArray(source.road) ? source.road.length : 0;
  const orig = entity?.bridgeState?.navOriginal;
  const m = orig && Array.isArray(orig.road) ? orig.road.length : 0;
  return n > m ? n : m;
}

// Obrys kadłuba z lamp (px sprite'a, +X = dziób): pozycyjne leżą na krawędzi.
function lightsOutline(block) {
  const pts = [];
  for (const kind of [LIGHT_KINDS.POSITION, LIGHT_KINDS.ROAD, LIGHT_KINDS.FLOOD]) {
    const list = block[kind];
    if (Array.isArray(list)) for (const m of list) pts.push(m);
  }
  let xMin = Infinity;
  let xMax = -Infinity;
  for (const p of pts) {
    if (p.x < xMin) xMin = p.x;
    if (p.x > xMax) xMax = p.x;
  }
  return { pts, xMin, xMax, len: xMax - xMin };
}

/**
 * Reflektory otoczenia z obrysu lamp: rufa + burty (pary zależnie od długości
 * kadłuba, filtr per encja w floodLightAllowed). Tylko gdy kadłub nie ma
 * własnych: lamp `flood` ani reflektorów `road` w bok/do tyłu (|deg − 90| > 50).
 * Markery mają `auto: true` i progi długości. Blok znormalizowany
 * (normalizeLightsBlock); edytor pokazuje z tego podgląd i „wstaw domyślne”.
 * @returns {{ hullLenPx: number, markers: object[] }}
 */
export function computeAutoFloodMarkers(block) {
  const outline = lightsOutline(block);
  const hullLenPx = Number.isFinite(outline.len) && outline.len > 0 ? outline.len : 0;
  const out = [];
  const result = { hullLenPx, markers: out };
  if (block[LIGHT_KINDS.FLOOD].length) return result;
  for (const r of block[LIGHT_KINDS.ROAD]) {
    let d = Math.abs((Number(r.deg) || 0) - 90);
    if (d > 180) d = 360 - d;
    if (d > 50) return result;
  }
  const { pts, xMin, len } = outline;
  if (pts.length < 4 || !(len > 0)) return result;
  const edgeAt = (x0, side) => {
    let best = 0;
    let any = 0;
    for (const p of pts) {
      if (side * p.y <= len * 0.02) continue;
      any = Math.max(any, Math.abs(p.y));
      if (Math.abs(p.x - x0) <= len * 0.2 && Math.abs(p.y) > best) best = Math.abs(p.y);
    }
    return best > 0 ? best : (any > 0 ? any * 0.75 : len * 0.18);
  };
  let rearY = 0;
  let rearN = 0;
  for (const p of pts) {
    if (p.x <= xMin + len * 0.1) { rearY += p.y; rearN++; }
  }
  const d = LIGHT_DEFAULTS[LIGHT_KINDS.FLOOD];
  const make = (id, x, y, deg, minLen, maxLen = Infinity) => ({
    id, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, deg,
    color: d.color, power: d.power, radius: d.radius,
    range: Math.round(Math.max(50, Math.min(4000, len * AUTO_FLOOD.rangeFrac))),
    coneDeg: d.coneDeg, auto: true, minLen, maxLen
  });
  out.push(make('auto_flood_rear', xMin + len * 0.02, rearN ? rearY / rearN : 0, -90, AUTO_FLOOD.rearMinLen));
  const sides = (at, tag, minLen, maxLen) => {
    const x = xMin + len * at;
    out.push(make(`auto_flood_${tag}_l`, x, -edgeAt(x, -1) * AUTO_FLOOD.inboard, 0, minLen, maxLen));
    out.push(make(`auto_flood_${tag}_r`, x, edgeAt(x, 1) * AUTO_FLOOD.inboard, 180, minLen, maxLen));
  };
  sides(AUTO_FLOOD.midAt, 'mid', AUTO_FLOOD.midMinLen, AUTO_FLOOD.pairMinLen);
  AUTO_FLOOD.pairAt.forEach((at, i) => sides(at, `pair${i}`, AUTO_FLOOD.pairMinLen));
  return result;
}

// Blok z cache getEntityLights dostaje reflektory z obrysu i długość obrysu.
function addAutoFloodMarkers(block, allowAuto = true) {
  const { hullLenPx, markers } = computeAutoFloodMarkers(block);
  block.hullLenPx = hullLenPx;
  if (!allowAuto) return;
  for (const m of markers) block[LIGHT_KINDS.FLOOD].push(m);
}

/** Długość kadłuba w j. świata z obrysu lamp (skala hardpointu × skala sprite'a). */
export function getEntityHullLengthWorld(entity, block = getEntityLights(entity), options = {}) {
  const lenPx = Number(block?.hullLenPx) || 0;
  if (!(lenPx > 0)) return 0;
  return lenPx * getEntityLightScale(entity, _hpScaleL).x * getEntitySpriteScale(entity, options, _spScaleL).x;
}

/** Czy reflektor świeci na kadłubie tej długości (automatyczne mają progi rozmiaru). */
export function floodLightAllowed(marker, hullLenWorld) {
  if (!marker?.auto) return true;
  return hullLenWorld >= (Number(marker.minLen) || 0) && hullLenWorld < (Number.isFinite(marker.maxLen) ? marker.maxLen : Infinity);
}

// Tani test BEZ normalizacji: czy encja ma choć jeden marker lampy. Wraki,
// asteroidy i większość NPC nie mają żadnych, a pełny payload (normalizacja
// bloku + tablice + podpis-string) szedł dla nich co klatkę.
export function hasEntityLightSource(entity) {
  const source = getEntityLightSource(entity);
  if (!source || typeof source !== 'object') return false;
  for (let i = 0; i < LIGHT_KIND_LIST.length; i++) {
    const markers = source[LIGHT_KIND_LIST[i]];
    if (Array.isArray(markers) && markers.length > 0) return true;
  }
  return false;
}

function lightDirection(deg) {
  const rad = normalizeDeg(deg, 90) * Math.PI / 180;
  const x = Math.sin(rad);
  const y = -Math.cos(rad);
  return {
    x: Math.abs(x) < 1e-12 ? 0 : round2(x),
    y: Math.abs(y) < 1e-12 ? 0 : round2(y)
  };
}

// Kierunek lampy z kąta markera — pamięć po wartości kąta (obiekt wspólny, TYLKO do odczytu — emitery reflektorów).
const _lightDirCache = new Map();
function lightDirectionCached(deg) {
  if (typeof deg !== 'number') return lightDirection(deg);
  let d = _lightDirCache.get(deg);
  if (d === undefined) {
    d = Object.freeze(lightDirection(deg));
    if (_lightDirCache.size < 4096) _lightDirCache.set(deg, d);
  }
  return d;
}

// Identyfikatory emiterów bez markera z id (napis na klatkę na lampę)
const _roadIds = [];
const _navIds = [];
function roadLightId(i) { return _roadIds[i] || (_roadIds[i] = `road${i}`); }
function navLightId(i) { return _navIds[i] || (_navIds[i] = `nav${i}`); }

function directionalScale(dir, scale) {
  const sx = Number(scale?.x) || 1;
  const sy = Number(scale?.y) || 1;
  const dx = (Number(dir?.x) || 0) * sx;
  const dy = (Number(dir?.y) || 0) * sy;
  const len = Math.hypot(dx, dy);
  return Number.isFinite(len) && len > 0 ? len : (Number(scale?.uniform) || 1);
}

function getScaledLightLocal(marker, scale, out = { x: 0, y: 0 }) {
  const scaleX = Number(scale?.x) || 1;
  const scaleY = Number(scale?.y) || 1;
  out.x = (Number(marker?.x) || 0) * scaleX;
  out.y = (Number(marker?.y) || 0) * scaleY;
  return out;
}

/**
 * KIERUNKI REFLEKTORÓW bez zaokrąglenia (2026-10-29, zgłoszenie „snopy front i pomocnicze drżą”): `exact` — oś emitera
 * w świecie (siatka świateł pasa, kamera mapy cienia, światła zewnętrzne kadłubów) i kierunek światła zewnętrznego
 * w przestrzeni sprite'a celu to dokładne wektory jednostkowe. Dawniej składowe szły przez round2 (krok 0,01): przy
 * obrocie okrętu oś stała, a potem skakała o 0,3–0,8° (12–38 skoków/s przy 0,1–0,3 rad/s; 30 px smugi 5 km od lampy przy
 * zoomie 0,45). Pozycje zostają w round2 (0,01 j.). A/B: `exact = false` — dawne round2 (worker: `st.belt.lightDirTune`,
 * strona: `window.__asteroidBelt.lightDirTune`).
 */
export const SHIP_LIGHT_DIR_TUNE = { exact: true };

// Składowa wektora jednostkowego: szum rzędu 1e-16 (cos π/2) → 0, jak lightDirection — osie wychodzą dokładnie.
function unitComponent(v) {
  return Math.abs(v) < 1e-12 ? 0 : v;
}

function normalizeVec2(x, y, fallbackX = 1, fallbackY = 0, out = { x: 0, y: 0 }) {
  const xn = Number(x) || 0;
  const yn = Number(y) || 0;
  const len = Math.sqrt(xn * xn + yn * yn);
  if (!Number.isFinite(len) || len <= EPSILON) {
    out.x = fallbackX; out.y = fallbackY;
  } else if (SHIP_LIGHT_DIR_TUNE.exact) {
    out.x = unitComponent(x / len); out.y = unitComponent(y / len);
  } else {
    out.x = round2(x / len); out.y = round2(y / len);
  }
  return out;
}

function getEntityPosition(entity, options = {}, out = { x: 0, y: 0 }) {
  const custom = typeof options.getPosition === 'function' ? options.getPosition(entity) : null;
  const x = Number(custom?.x);
  const y = Number(custom?.y);
  if (Number.isFinite(x) && Number.isFinite(y)) { out.x = x; out.y = y; return out; }
  out.x = Number.isFinite(Number(entity?.pos?.x)) ? Number(entity.pos.x) : (Number(entity?.x) || 0);
  out.y = Number.isFinite(Number(entity?.pos?.y)) ? Number(entity.pos.y) : (Number(entity?.y) || 0);
  return out;
}

function getEntityAngle(entity, options = {}) {
  if (typeof options.getAngle === 'function') {
    const custom = Number(options.getAngle(entity));
    if (Number.isFinite(custom)) return custom;
  }
  return (Number(entity?.angle) || 0) + (Number(entity?.capitalProfile?.spriteRotation) || 0);
}

function getEntitySpriteScale(entity, options = {}, out = { x: 1, y: 1, uniform: 1 }) {
  const customX = typeof options.getSpriteScaleX === 'function' ? Number(options.getSpriteScaleX(entity)) : NaN;
  const customY = typeof options.getSpriteScaleY === 'function' ? Number(options.getSpriteScaleY(entity)) : NaN;
  const uniformRaw = Number(entity?.visual?.spriteScale);
  const uniform = Number.isFinite(uniformRaw) && uniformRaw > 0 ? uniformRaw : 1;
  const scaleXRaw = Number(entity?.visual?.spriteScaleX);
  const scaleYRaw = Number(entity?.visual?.spriteScaleY);
  const x = Number.isFinite(customX) && customX > 0
    ? customX
    : (Number.isFinite(scaleXRaw) && scaleXRaw > 0 ? scaleXRaw : uniform);
  const y = Number.isFinite(customY) && customY > 0
    ? customY
    : (Number.isFinite(scaleYRaw) && scaleYRaw > 0 ? scaleYRaw : uniform);
  out.x = x;
  out.y = y;
  out.uniform = (x + y) * 0.5;
  return out;
}

function getEntityRadiusWorld(entity, grid, spriteScale, options = {}) {
  if (typeof options.getRadius === 'function') {
    const custom = Number(options.getRadius(entity));
    if (Number.isFinite(custom) && custom > 0) return custom;
  }
  const raw = Number(entity?.radius ?? entity?.r);
  if (Number.isFinite(raw) && raw > 0) return raw;
  const width = Math.max(1, Number(grid?.srcWidth) || 1) * (Number(spriteScale?.x) || 1);
  const height = Math.max(1, Number(grid?.srcHeight) || 1) * (Number(spriteScale?.y) || 1);
  return Math.max(16, Math.hypot(width, height) * 0.5);
}

function worldToEntitySpritePixels(worldX, worldY, entity, grid, options = {}, out = { x: 0, y: 0 }) {
  const pos = getEntityPosition(entity, options, _posT);
  const angle = getEntityAngle(entity, options);
  const spriteScale = getEntitySpriteScale(entity, options, _spScaleT);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = (Number(worldX) || 0) - pos.x;
  const dy = (Number(worldY) || 0) - pos.y;
  const localScaledX = dx * c + dy * s;
  const localScaledY = -dx * s + dy * c;
  const localX = localScaledX / Math.max(EPSILON, spriteScale.x);
  const localY = localScaledY / Math.max(EPSILON, spriteScale.y);
  const width = Math.max(1, Number(grid?.srcWidth) || 1);
  const height = Math.max(1, Number(grid?.srcHeight) || 1);
  const pivotX = Number(grid?.pivot?.x) || 0;
  const pivotY = Number(grid?.pivot?.y) || 0;
  out.x = round2(localX + width * 0.5 + pivotX);
  out.y = round2(localY + height * 0.5 + pivotY);
  return out;
}

function worldDirToEntitySpriteDir(dir, entity, options = {}, out = { x: 0, y: 0 }) {
  const angle = getEntityAngle(entity, options);
  const spriteScale = getEntitySpriteScale(entity, options, _spScaleD);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const worldX = Number(dir?.x) || 0;
  const worldY = Number(dir?.y) || 0;
  const localScaledX = worldX * c + worldY * s;
  const localScaledY = -worldX * s + worldY * c;
  return normalizeVec2(
    localScaledX / Math.max(EPSILON, spriteScale.x),
    localScaledY / Math.max(EPSILON, spriteScale.y),
    1,
    0,
    out
  );
}

function packLight(marker, kind, grid, scale, navPhase = 0) {
  const width = Math.max(1, Number(grid?.srcWidth) || 1);
  const height = Math.max(1, Number(grid?.srcHeight) || 1);
  const pivotX = Number(grid?.pivot?.x) || 0;
  const pivotY = Number(grid?.pivot?.y) || 0;
  const scaleUniform = Number(scale?.uniform) || 1;
  const local = getScaledLightLocal(marker, scale);
  const defaults = LIGHT_DEFAULTS[kind] || LIGHT_DEFAULTS[LIGHT_KINDS.ROAD];
  const directional = kind === LIGHT_KINDS.ROAD || kind === LIGHT_KINDS.FLOOD;
  const color = hexToRgb01(marker?.color, defaults.color);
  const dir = directional ? lightDirection(marker?.deg ?? defaults.deg) : { x: 0, y: -1 };
  const rangeScale = directional ? directionalScale(dir, scale) : scaleUniform;

  return {
    id: marker?.id || '',
    kind,
    pos: {
      x: round2(local.x + width * 0.5 + pivotX),
      y: round2(local.y + height * 0.5 + pivotY)
    },
    color,
    radiusPx: round2(clamp(marker?.radius, 1, 48, defaults.radius) * scaleUniform),
    power: round2(clamp(marker?.power, 0.05, 20, defaults.power)),
    dir,
    rangePx: round2(clamp(marker?.range, 50, 4000, defaults.range ?? 800) * rangeScale),
    coneDeg: round2(clamp(marker?.coneDeg, 8, 160, defaults.coneDeg ?? 40)),
    // Kod migania (lampa pozycyjna; reflektor świeci stale): ten sam, który dostaje billboard lampy.
    blink: kind === LIGHT_KINDS.POSITION ? navBlinkCode(marker?.blink || 0, navPhase + (marker?.lag || 0)) : -1
  };
}

// Własne lampy kadłuba w przestrzeni sprite'a zależą tylko od bloku lamp (stały
// per źródło — getEntityLights), skali hardpointu, długości kadłuba (progi
// reflektorów otoczenia), limitu i wymiarów siatki — nie od pozy. Pakowanie
// (obiekt + kolor + kierunek na lampę, do 64 lamp) szło w bitwie co klatkę dla
// każdego kadłuba. Cache per encja; wynik to świeży obiekt i świeża tablica,
// ale obiekty lamp są wspólne między wywołaniami — tylko do odczytu.
const ownPayloadCache = new WeakMap();

export function buildShipLightShaderPayload(entity, grid, maxLights = MAX_SHADER_SHIP_LIGHTS) {
  const lights = getEntityLights(entity);
  const scale = getEntityLightScale(entity, _hpScaleP);
  const limit = clampLightLimit(maxLights);
  const floods = Array.isArray(lights?.[LIGHT_KINDS.FLOOD]) ? lights[LIGHT_KINDS.FLOOD] : [];
  const hullLen = floods.length ? getEntityHullLengthWorld(entity, lights) : 0;
  // Wymiary siatki dokładnie w postaci, której używają packLight i podpis.
  const srcW = Number(grid?.srcWidth) || 1;
  const srcH = Number(grid?.srcHeight) || 1;
  const pivotX = Number(grid?.pivot?.x) || 0;
  const pivotY = Number(grid?.pivot?.y) || 0;
  const cacheable = entity !== null && typeof entity === 'object';
  const navPhase = navPhaseOf(entity);
  let cached = cacheable ? ownPayloadCache.get(entity) : undefined;
  if (cached === undefined || cached.block !== lights || cached.scaleX !== scale.x || cached.scaleY !== scale.y ||
      cached.limit !== limit || cached.hullLen !== hullLen || cached.srcW !== srcW || cached.srcH !== srcH ||
      cached.pivotX !== pivotX || cached.pivotY !== pivotY || cached.navPhase !== navPhase) {
    const own = packOwnShipLights(lights, scale, limit, hullLen, grid, navPhase);
    cached = {
      block: lights, scaleX: scale.x, scaleY: scale.y, limit, hullLen, srcW, srcH, pivotX, pivotY, navPhase,
      lights: own.lights, signature: own.signature
    };
    if (cacheable) ownPayloadCache.set(entity, cached);
  }
  return {
    count: cached.lights.length,
    // Własne lampy kadłuba (pierwsze w payloadzie; cudze dopisuje buildCombinedShipLightShaderPayload) — kanały
    // zasilania w shaderze mnożą tylko własne.
    ownCount: cached.lights.length,
    lights: cached.lights.slice(),
    signature: cached.signature
  };
}

// Lampa pokładowa w przestrzeni siatki kadłuba (jak packLight): pozycja, promień, moc, barwa rejsu, zasięg plamy,
// odległość od reaktora (fala rozruchu) i ziarno migotania.
function packDeckLight(marker, grid, scale) {
  const width = Math.max(1, Number(grid?.srcWidth) || 1);
  const height = Math.max(1, Number(grid?.srcHeight) || 1);
  const pivotX = Number(grid?.pivot?.x) || 0;
  const pivotY = Number(grid?.pivot?.y) || 0;
  const scaleUniform = Number(scale?.uniform) || 1;
  const local = getScaledLightLocal(marker, scale);
  const radiusPx = round2(Math.max(1, Number(marker.radius) || 4) * scaleUniform);
  return {
    id: marker.id,
    kind: DECK_KIND,
    pos: { x: round2(local.x + width * 0.5 + pivotX), y: round2(local.y + height * 0.5 + pivotY) },
    color: hexToRgb01(DECK_LIGHT_LOOK.color, DECK_LIGHT_LOOK.color),
    radiusPx,
    power: DECK_LIGHT_LOOK.power,
    dir: { x: 0, y: -1 },
    rangePx: round2(radiusPx * DECK_LIGHT_LOOK.spread),
    coneDeg: 0,
    d: marker.d,
    seed: marker.seed,
    blink: -1
  };
}

function packOwnShipLights(lights, scale, limit, hullLen, grid, navPhase) {
  const out = [];
  const pushKind = (kind) => {
    const markers = Array.isArray(lights?.[kind]) ? lights[kind] : [];
    for (let i = 0; i < markers.length && out.length < limit; i++) {
      if (kind === LIGHT_KINDS.FLOOD && !floodLightAllowed(markers[i], hullLen)) continue;
      out.push(packLight(markers[i], kind, grid, scale, navPhase));
    }
  };

  // Kierunkowe najpierw: przy nadmiarze lamp wypada kolejna lampa pozycyjna, a nie reflektor.
  pushKind(LIGHT_KINDS.ROAD);
  pushKind(LIGHT_KINDS.FLOOD);
  pushKind(LIGHT_KINDS.POSITION);
  // Lampy pokładowe na końcu: przy nadmiarze lamp wypadają pierwsze.
  const decks = lights?.[DECK_KIND] || EMPTY_DECK;
  for (let i = 0; i < decks.length && out.length < limit; i++) out.push(packDeckLight(decks[i], grid, scale));

  // Te same składniki co dawny podpis tekstowy, w tej samej kolejności.
  let hash = FNV_OFFSET_BASIS;
  hash = hashMixNumber(hash, Number(grid?.srcWidth) || 1);
  hash = hashMixNumber(hash, Number(grid?.srcHeight) || 1);
  hash = hashMixNumber(hash, Number(grid?.pivot?.x) || 0);
  hash = hashMixNumber(hash, Number(grid?.pivot?.y) || 0);
  hash = hashMixNumber(hash, scale.x);
  hash = hashMixNumber(hash, scale.y);
  for (let i = 0; i < out.length; i++) {
    const light = out[i];
    hash = hashMixString(hash, light.id);
    hash = hashMixString(hash, light.kind);
    hash = hashMixNumber(hash, light.pos.x);
    hash = hashMixNumber(hash, light.pos.y);
    hash = hashMixNumber(hash, light.color.r);
    hash = hashMixNumber(hash, light.color.g);
    hash = hashMixNumber(hash, light.color.b);
    hash = hashMixNumber(hash, light.radiusPx);
    hash = hashMixNumber(hash, light.power);
    hash = hashMixNumber(hash, light.dir.x);
    hash = hashMixNumber(hash, light.dir.y);
    hash = hashMixNumber(hash, light.rangePx);
    hash = hashMixNumber(hash, light.coneDeg);
    hash = hashMixNumber(hash, light.blink);
  }

  return {
    lights: out,
    signature: hash >>> 0
  };
}

// Ród kadłuba belkowego (hullBodies.js: `dmgKey` — kadłub, jego wrak i odłamy z rozpadu), 0 = brak.
// Lampy leżą w pikselach sprite'a WŁAŚCICIELA, więc po rozpadzie lampy odpadłej części stoją dokładnie
// na odłamie: jako światło „innego statku” zalewały go rozlewem z odległości 0 (różowa rufa Atlasa,
// biały klin reflektora). Przed rozpadem kadłub nie dostaje rozlewu własnych lamp — odłam rodu też nie.
function lightLineageOf(entity) {
  const key = entity?.beamHull?.dmgKey;
  return key > 0 ? key : 0;
}

// Rekordy budowniczych (emitery, grupy lamp, billboardy) z puli przypiętej do tablicy `out` — konsumenci
// (indeks świateł, siatka świateł, billboardy, payload) czytają je w tej samej klatce, a `out` buduje się od nowa
// co klatkę. Rekordy nieużyte od końca listy oddają właściciela (encja martwego okrętu nie wisi na puli).
const _recPools = new WeakMap();
function recordPool(out) {
  let pool = _recPools.get(out);
  if (pool === undefined) { pool = []; _recPools.set(out, pool); }
  return pool;
}
function releaseOwnersFrom(pool, from) {
  for (let i = from; i < pool.length && pool[i].owner !== null; i++) pool[i].owner = null;
}
function emitterRecord(pool, n) {
  let r = pool[n];
  if (r === undefined) {
    r = pool[n] = {
      owner: null, ownerId: '', lineage: 0, id: '', flood: false, x: 0, y: 0, dir: { x: 1, y: 0 }, color: null,
      radiusWorld: 0, power: 0, rangeWorld: 0, coneDeg: 0, _extOwner: undefined, _extName: undefined, _extId: '', _extIdHash: 0
    };
  }
  return r;
}
function clusterRecord(pool, n) {
  let r = pool[n];
  if (r === undefined) {
    r = pool[n] = {
      owner: null, ownerId: '', lineage: 0, id: '', x: 0, y: 0, color: null, power: 0, count: 0, spreadWorld: 0, rangeWorld: 0,
      pulse: 0, blink: -1, mean: 1, _extOwner: undefined, _extName: undefined, _extId: '', _extIdHash: 0
    };
  }
  return r;
}
function spriteRecord(pool, n) {
  let r = pool[n];
  if (r === undefined) r = pool[n] = { x: 0, y: 0, blink: 0, color: null, coreWorld: 0, haloWorld: 0, intensity: 0 };
  return r;
}

export function buildRoadLightWorldEmitters(entities, options = {}) {
  const out = Array.isArray(options.out) ? options.out : [];
  if (options.clear !== false) out.length = 0;
  const list = Array.isArray(entities) ? entities : [];
  const maxEmitters = Math.max(0, Math.floor(Number(options.maxEmitters) || 256));
  const pool = recordPool(out);

  // Reflektory otoczenia (flood) wchodzą jako emitery z `flood: true` — światło
  // pola i kadłuby innych statków traktują je jak krótki, szeroki reflektor.
  const withFloods = options.floods !== false;
  for (let entityIndex = 0; entityIndex < list.length && out.length < maxEmitters; entityIndex++) {
    const entity = list[entityIndex];
    if (!entity || entity.dead) continue;
    const lights = getEntityLights(entity);
    const roads = Array.isArray(lights?.road) ? lights.road : [];
    const floods = withFloods && Array.isArray(lights?.flood) ? lights.flood : EMPTY_LIGHTS_BLOCK.flood;
    if (!roads.length && !floods.length) continue;
    const cloakGain = cloakLightGain(entity) * entityPowerLightGain(entity, false);
    if (cloakGain <= 0.01) continue;

    const hardpointScale = getEntityLightScale(entity, _hpScaleB);
    const spriteScale = getEntitySpriteScale(entity, options, _spScaleB);
    const pos = getEntityPosition(entity, options, _posB);
    const angle = getEntityAngle(entity, options);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const hullLen = floods.length ? getEntityHullLengthWorld(entity, lights, options) : 0;
    const total = roads.length + floods.length;
    const lineage = lightLineageOf(entity);

    for (let i = 0; i < total && out.length < maxEmitters; i++) {
      const flood = i >= roads.length;
      const marker = flood ? floods[i - roads.length] : roads[i];
      if (flood && !floodLightAllowed(marker, hullLen)) continue;
      const defaults = LIGHT_DEFAULTS[flood ? LIGHT_KINDS.FLOOD : LIGHT_KINDS.ROAD];
      // (2026-10-17, klatka workera pod 240 Hz) te same liczby co getScaledLightLocal / lightDirection / normalizeVec2,
      // bez trzech obiektów pośrednich na lampę na klatkę; kierunek lokalny z pamięci po kącie markera
      const localX = (Number(marker?.x) || 0) * (Number(hardpointScale?.x) || 1);
      const localY = (Number(marker?.y) || 0) * (Number(hardpointScale?.y) || 1);
      const dirLocal = lightDirectionCached(marker?.deg ?? defaults.deg);
      let sdx = dirLocal.x * spriteScale.x;
      let sdy = dirLocal.y * spriteScale.y;
      const sdLen = Math.hypot(Number(sdx) || 0, Number(sdy) || 0);
      if (!Number.isFinite(sdLen) || sdLen <= EPSILON) { sdx = 1; sdy = 0; }
      else if (SHIP_LIGHT_DIR_TUNE.exact) { sdx = unitComponent(sdx / sdLen); sdy = unitComponent(sdy / sdLen); }
      else { sdx = round2(sdx / sdLen); sdy = round2(sdy / sdLen); }
      const rec = emitterRecord(pool, out.length);
      normalizeVec2(sdx * c - sdy * s, sdx * s + sdy * c, 1, 0, rec.dir);
      const scaledLocalX = localX * spriteScale.x;
      const scaledLocalY = localY * spriteScale.y;
      const spriteDirectionalScale = directionalScale(dirLocal, spriteScale);
      const rangePx = clamp(marker?.range, 50, 4000, defaults.range) * directionalScale(dirLocal, hardpointScale);
      const radiusPx = clamp(marker?.radius, 1, 48, defaults.radius) * (Number(hardpointScale?.uniform) || 1);

      rec.owner = entity;
      rec.ownerId = entity?.id || entity?.uid || entity?.name || `entity${entityIndex}`;
      rec.lineage = lineage;
      rec.id = marker?.id || roadLightId(i);
      rec.flood = flood;
      rec.x = round2(pos.x + scaledLocalX * c - scaledLocalY * s);
      rec.y = round2(pos.y + scaledLocalX * s + scaledLocalY * c);
      rec.color = cachedRgb01(marker?.color, defaults.color);
      rec.radiusWorld = round2(radiusPx * (Number(spriteScale?.uniform) || 1));
      rec.power = round2(clamp(marker?.power, 0.05, 20, defaults.power) * cloakGain);
      rec.rangeWorld = round2(rangePx * spriteDirectionalScale);
      rec.coneDeg = round2(clamp(marker?.coneDeg, 8, 160, defaults.coneDeg));
      out.push(rec);
    }
  }
  releaseOwnersFrom(pool, out.length);
  return out;
}

// Światła lamp pozycyjnych bloku (px sprite'a): do NAV_CLUSTER.maxLamps każda lampa osobno (czerwień z lewej burty, zieleń
// z prawej), przy większej liczbie grupy burta × połowa długości z rytmem pierwszej lampy. Cache w bloku (blok jest per
// źródło, tylko do odczytu).
function getNavGroups(block) {
  if (block.__navGroups) return block.__navGroups;
  const markers = Array.isArray(block?.[LIGHT_KINDS.POSITION]) ? block[LIGHT_KINDS.POSITION] : [];
  const groups = [];
  if (markers.length <= NAV_CLUSTER.maxLamps) {
    for (const m of markers) {
      groups.push({
        x: m.x, y: m.y, spreadPx: 0, count: 1, power: clamp(m.power, 0.05, 20, 0.8),
        color: hexToRgb01(m.color, '#ff2b2b'), blink: m.blink || 0, lag: m.lag || 0
      });
    }
  } else {
    let xMin = Infinity;
    let xMax = -Infinity;
    for (const m of markers) { if (m.x < xMin) xMin = m.x; if (m.x > xMax) xMax = m.x; }
    const xMid = (xMin + xMax) * 0.5;
    const buckets = [[], [], [], []];
    for (const m of markers) buckets[(m.y < 0 ? 0 : 2) + (m.x < xMid ? 0 : 1)].push(m);
    for (const b of buckets) {
      if (!b.length) continue;
      let cx = 0; let cy = 0; let power = 0; let r = 0; let g = 0; let bl = 0;
      for (const m of b) {
        cx += m.x; cy += m.y;
        const p = clamp(m.power, 0.05, 20, 0.8);
        const col = hexToRgb01(m.color, '#ff2b2b');
        power += p; r += col.r * p; g += col.g * p; bl += col.b * p;
      }
      cx /= b.length; cy /= b.length;
      let spread = 0;
      for (const m of b) spread = Math.max(spread, Math.hypot(m.x - cx, m.y - cy));
      groups.push({
        x: cx, y: cy, spreadPx: spread, count: b.length, power,
        color: { r: r / power, g: g / power, b: bl / power },
        blink: b[0].blink || 0, lag: b[0].lag || 0
      });
    }
  }
  Object.defineProperty(block, '__navGroups', { value: groups, enumerable: false });
  return groups;
}

/**
 * Lampy pozycyjne jako światła w świecie (rozlew błysku — czerwień z lewej burty, zieleń z prawej — na skały i inne
 * kadłuby). Między błyskami nie oświetlają. `pulse` = jasność błysku w chwili options.time (skały, gaz: siatka świateł
 * co klatkę); `blink` = kod migania — kadłuby liczą błysk w shaderze, więc podpis lamp nie zmienia się co klatkę.
 */
export function buildNavLightClusters(entities, options = {}) {
  const out = Array.isArray(options.out) ? options.out : [];
  if (options.clear !== false) out.length = 0;
  const list = Array.isArray(entities) ? entities : [];
  const maxClusters = Math.max(0, Math.floor(Number(options.maxClusters) || 256));
  const time = Number(options.time) || 0;
  const pool = recordPool(out);
  for (let entityIndex = 0; entityIndex < list.length && out.length < maxClusters; entityIndex++) {
    const entity = list[entityIndex];
    if (!entity || entity.dead) continue;
    const lights = getEntityLights(entity);
    if (!lights?.[LIGHT_KINDS.POSITION]?.length) continue;
    const cloakGain = cloakLightGain(entity) * entityPowerLightGain(entity, true);
    if (cloakGain <= 0.01) continue;
    const groups = getNavGroups(lights);
    const hardpointScale = getEntityLightScale(entity, _hpScaleB);
    const spriteScale = getEntitySpriteScale(entity, options, _spScaleB);
    const pos = getEntityPosition(entity, options, _posB);
    const angle = getEntityAngle(entity, options);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const worldScale = (Number(hardpointScale.uniform) || 1) * (Number(spriteScale.uniform) || 1);
    const lineage = lightLineageOf(entity);
    const navPhase = navPhaseOf(entity);
    const reach = Math.max(NAV_CLUSTER.reachWorld, (Number(lights.hullLenPx) || 0) * worldScale * NAV_CLUSTER.reachPerLength);
    for (let gi = 0; gi < groups.length && out.length < maxClusters; gi++) {
      const g = groups[gi];
      const lx = g.x * hardpointScale.x * spriteScale.x;
      const ly = g.y * hardpointScale.y * spriteScale.y;
      const rec = clusterRecord(pool, out.length);
      rec.owner = entity;
      rec.ownerId = entity?.id || entity?.uid || entity?.name || `entity${entityIndex}`;
      rec.lineage = lineage;
      rec.id = navLightId(gi);
      rec.x = pos.x + lx * c - ly * s;
      rec.y = pos.y + lx * s + ly * c;
      rec.color = g.color;
      rec.power = g.power * NAV_CLUSTER.powerMul * (cloakGain < 1 ? cloakGain : 1);
      rec.count = g.count;
      rec.spreadWorld = g.spreadPx * worldScale;
      rec.rangeWorld = g.spreadPx * worldScale + reach;
      rec.blink = navBlinkCode(g.blink, navPhase + g.lag);
      rec.pulse = navBlinkValue(time, rec.blink);
      rec.mean = 1;
      out.push(rec);
    }
  }
  releaseOwnersFrom(pool, out.length);
  return out;
}

// LAMPY POKŁADOWE W ŚWIECIE GRY (2026-12-03, modele okrętów w cieniu planety — „kadłub czarny, oświetlany tylko przez
// światła własne”): skóra sprite'a liczy lampy pokładowe sama (typ 4 payloadu własnego kadłuba), model 3D okrętu bierze
// je z siatki świateł (lightGrid.addShipDeckLights). Rekordy { x, y, radiusWorld, rangeWorld, d, seed, kind } w
// `options.out` (pula przypięta do tablicy — bez alokacji po rozbiegu), poza jak emitery reflektorów
// (options.getPosition / getAngle). Lampę zgaszonej komórki kadłuba odsiewa blok lamp (getEntityLights — mocowania).
function deckLampRecord(pool, n) {
  let r = pool[n];
  if (r === undefined) r = pool[n] = { owner: null, x: 0, y: 0, radiusWorld: 0, rangeWorld: 0, d: 0, seed: 0, kind: 0 };
  return r;
}
export function buildDeckLightWorldLamps(entity, options = {}) {
  const out = Array.isArray(options.out) ? options.out : [];
  out.length = 0;
  if (!entity || entity.dead) return out;
  const decks = getEntityLights(entity)[DECK_KIND] || EMPTY_DECK;
  if (!decks.length) return out;
  const pool = recordPool(out);
  const hp = getEntityLightScale(entity, _hpScaleB);
  const sp = getEntitySpriteScale(entity, options, _spScaleB);
  const pos = getEntityPosition(entity, options, _posB);
  const angle = getEntityAngle(entity, options);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const worldScale = (Number(hp.uniform) || 1) * (Number(sp.uniform) || 1);
  for (let i = 0; i < decks.length; i++) {
    const m = decks[i];
    const lx = m.x * hp.x * sp.x;
    const ly = m.y * hp.y * sp.y;
    const rec = deckLampRecord(pool, out.length);
    rec.x = pos.x + lx * c - ly * s;
    rec.y = pos.y + lx * s + ly * c;
    rec.radiusWorld = Math.max(1, Number(m.radius) || 4) * worldScale;
    rec.rangeWorld = rec.radiusWorld * DECK_LIGHT_LOOK.spread;
    rec.d = m.d;
    rec.seed = m.seed;
    rec.kind = m.deckKind;
    out.push(rec);
  }
  return out;
}

const _deckCh = {};
/**
 * Jasność lampy pokładowej z kanałów zasilania okrętu — jak typ 4 w shaderze kadłuba (hexShips3D.tsl.js), bez wzoru
 * migotania świetlówki: kanał lamp × fala od reaktora (`d` lampy 0..1, miękkość czoła `edge` = SHIP_POWER_TUNE.waveEdge)
 * × migotanie po trafieniu dużego kalibru. Encja bez stanu zasilania — 1.
 */
export function entityDeckLightGain(entity, d, edge = 0.12) {
  const pw = entity?.shipPower;
  const f = Number(entity?.__powerFlick) || 0;
  let g = 1;
  if (pw) {
    shipPowerLook(pw.state, Number(pw.t) || 0, _deckCh);
    const w = Math.min(1, Math.max(0, (_deckCh.front - (Number(d) || 0)) / Math.max(1e-3, edge) + 0.5));
    g = _deckCh.flood * w * w * (3 - 2 * w);
  }
  return f > 0 ? g * (1 - 0.75 * Math.min(1, f)) : g;
}

function smoothstep01(edge0, edge1, value) {
  const span = edge1 - edge0;
  if (!(span > 0)) return value >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (value - edge0) / span));
  return t * t * (3 - 2 * t);
}

// Światła pozycyjne jako sprite'y w koordach świata — źródło danych dla
// addytywnych billboardów blasku (shipLights3D, warstwa FG po shadow-passie).
// `blink` to ten sam kod migania co w slocie lampy na kadłubie: błysk billboardu
// i rozświetlenie blachy są tą samą chwilą.
export function buildPositionLightWorldSprites(entities, options = {}) {
  const out = Array.isArray(options.out) ? options.out : [];
  if (options.clear !== false) out.length = 0;
  const list = Array.isArray(entities) ? entities : [];
  const maxSprites = Math.max(0, Math.min(MAX_NAV_LIGHT_SPRITES, Math.floor(Number(options.maxSprites) || MAX_NAV_LIGHT_SPRITES)));
  const haloScale = Number(options.haloScale) > 0 ? Number(options.haloScale) : 16;
  const minHaloWorld = Math.max(0, Number(options.minHaloWorld) || 0);
  const zoom = Number(options.zoom);
  const hasZoom = Number.isFinite(zoom) && zoom > 0;
  const pool = recordPool(out);

  for (let entityIndex = 0; entityIndex < list.length && out.length < maxSprites; entityIndex++) {
    const entity = list[entityIndex];
    if (!entity || entity.dead) continue;
    const lights = getEntityLights(entity);
    const markers = Array.isArray(lights?.position) ? lights.position : [];
    if (!markers.length) continue;

    const grid = typeof options.getGrid === 'function' ? options.getGrid(entity) : entity?.beamHull;
    const hardpointScale = getEntityLightScale(entity, _hpScaleB);
    const spriteScale = getEntitySpriteScale(entity, options, _spScaleB);
    const pos = getEntityPosition(entity, options, _posB);
    const angle = getEntityAngle(entity, options);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const navPhase = navPhaseOf(entity);

    // Daleki zoom: lampy gasną, zanim statek zrobi się mały na ekranie (NAV_SPRITE_FADE_PX — promień kadłuba
    // w px), zamiast malować plamy porównywalne z kadłubem (zgłoszenie użytkownika 2026-11-11: przy oddaleniu lampy
    // „mocno się powiększają, są za duże”; halo skaluje się z kadłubem — shipLights3D.minHaloPx).
    let fade = 1;
    if (hasZoom) {
      const radiusWorld = getEntityRadiusWorld(entity, grid, spriteScale, options);
      const screenRadiusPx = radiusWorld * zoom;
      if (screenRadiusPx < NAV_SPRITE_FADE_PX[0]) continue;
      fade = smoothstep01(NAV_SPRITE_FADE_PX[0], NAV_SPRITE_FADE_PX[1], screenRadiusPx);
    }

    for (let i = 0; i < markers.length && out.length < maxSprites; i++) {
      const marker = markers[i];
      const local = getScaledLightLocal(marker, hardpointScale, _localB);
      const scaledLocalX = local.x * spriteScale.x;
      const scaledLocalY = local.y * spriteScale.y;
      const radiusPx = clamp(marker?.radius, 1, 48, 4) * (Number(hardpointScale?.uniform) || 1);
      const coreWorld = Math.max(0.25, radiusPx * (Number(spriteScale?.uniform) || 1));
      const haloWorld = Math.max(coreWorld * haloScale, minHaloWorld);
      const wx = pos.x + scaledLocalX * c - scaledLocalY * s;
      const wy = pos.y + scaledLocalX * s + scaledLocalY * c;
      // Maskowanie: lampa gaśnie razem z komórką kadłuba pod sobą (lustro wzoru z shadera).
      const cloakVis = entity.__cloakLook ? entityCloakVisAt(entity, wx, wy) : 1;
      if (cloakVis <= 0.01) continue;
      // Lampa zasłonięta obrazem nad okrętem (fregata zwiadu nad Atlasem — `__lightOcclude(x, y)` z gry; lampy są na FG).
      if (entity.__lightOcclude && entity.__lightOcclude(wx, wy)) continue;
      if (_positionLightOcclusion !== null && _positionLightOcclusion(wx, wy)) continue;

      const rec = spriteRecord(pool, out.length);
      rec.x = round2(wx);
      rec.y = round2(wy);
      rec.blink = navBlinkCode(marker?.blink || 0, navPhase + (marker?.lag || 0));
      rec.color = cachedRgb01(marker?.color, '#ff2b2b');
      rec.coreWorld = round2(coreWorld);
      rec.haloWorld = round2(haloWorld);
      rec.intensity = round2(clamp(marker?.power, 0.05, 20, 0.8) * fade * cloakVis * entityPowerLightGain(entity, true));
      out.push(rec);
    }
  }

  return out;
}

// Pudło zasięgu wszystkich emiterów drogowych klatki. Cel poza nim nie dostanie
// światła z żadnego emitera (roadEmitterAffectsTarget), więc payload świateł
// zewnętrznych można pominąć bez pętli po emiterach. Z testu stożka:
// |P − E| ≤ range·(1 + tan φ) + R·(2 + tan φ), φ = połowa kąta stożka, R = promień celu.
export function createRoadEmitterReach() {
  return { count: 0, minX: 0, maxX: 0, minY: 0, maxY: 0, tanMax: 0 };
}

export function computeRoadEmitterReach(emitters, out) {
  out.count = 0;
  out.minX = Infinity;
  out.maxX = -Infinity;
  out.minY = Infinity;
  out.maxY = -Infinity;
  out.tanMax = 0;
  const list = Array.isArray(emitters) ? emitters : [];
  for (let i = 0; i < list.length; i++) {
    const emitter = list[i];
    if (!emitter) continue;
    const range = Math.max(1, Number(emitter.rangeWorld) || 1);
    const tan = Math.tan(clamp(emitter.coneDeg, 8, 160, 40) * Math.PI / 360);
    const reach = range * (1 + tan);
    const x = Number(emitter.x) || 0;
    const y = Number(emitter.y) || 0;
    if (x - reach < out.minX) out.minX = x - reach;
    if (x + reach > out.maxX) out.maxX = x + reach;
    if (y - reach < out.minY) out.minY = y - reach;
    if (y + reach > out.maxY) out.maxY = y + reach;
    if (tan > out.tanMax) out.tanMax = tan;
    out.count++;
  }
  return out;
}

export function roadEmittersMayReach(reach, entity, grid, options = {}) {
  if (!reach || reach.count === 0) return false;
  const pos = getEntityPosition(entity, options, _posR);
  const radius = getEntityRadiusWorld(entity, grid, getEntitySpriteScale(entity, options, _spScaleR), options);
  const inflate = radius * (2 + reach.tanMax);
  return pos.x >= reach.minX - inflate && pos.x <= reach.maxX + inflate
    && pos.y >= reach.minY - inflate && pos.y <= reach.maxY + inflate;
}

// Testy „czy światło innego statku sięga kadłuba celu” dostają pozycję (tx, ty)
// i promień celu policzone RAZ na payload: pętle idą po wszystkich emiterach
// i grupach lamp dla każdego kadłuba w każdej klatce (O(kadłuby × światła)),
// a pozycja/skala/promień celu liczone per para były największym kosztem
// „U hex” w dużej bitwie. Zwracają kwadrat odległości (ranking najbliższych)
// albo −1, gdy światło nie sięga.

// Stożek reflektora vs koło celu.
function roadEmitterReachDistSq(emitter, tx, ty, targetRadius) {
  const dx = tx - (Number(emitter.x) || 0);
  const dy = ty - (Number(emitter.y) || 0);
  const dirX = Number(emitter.dir?.x) || 0;
  const dirY = Number(emitter.dir?.y) || 0;
  const along = dx * dirX + dy * dirY;
  const range = Math.max(1, Number(emitter.rangeWorld) || 1);
  if (along < -targetRadius || along > range + targetRadius) return -1;

  const distSq = dx * dx + dy * dy;
  const perpSq = Math.max(0, distSq - along * along);
  const halfRad = clamp(emitter.coneDeg, 8, 160, 40) * Math.PI / 360;
  const coneRadius = Math.max(0, along) * Math.tan(halfRad) + targetRadius;
  return perpSq <= coneRadius * coneRadius ? distSq : -1;
}

// Najbliższe światła celu bez sortowania wszystkich kandydatów (w bitwie setki
// na kadłub): bufor `limit` najmniejszych odległości, remis → wcześniejsze
// światło — to samo, co stabilny sort całej listy i pierwsze `limit`.
const NEAREST_CAPACITY = Math.max(MAX_EXTERNAL_OMNI_SHADER_LIGHTS, MAX_EXTERNAL_ROAD_SHADER_LIGHTS);
const _nearItems = new Array(NEAREST_CAPACITY).fill(null);
const _nearScores = new Float64Array(NEAREST_CAPACITY);

function insertNearest(count, limit, score, item) {
  if (count >= limit) {
    if (limit <= 0 || !(score < _nearScores[limit - 1])) return count;
    count = limit - 1; // najdalszy wypada
  }
  let i = count;
  while (i > 0 && _nearScores[i - 1] > score) {
    _nearScores[i] = _nearScores[i - 1];
    _nearItems[i] = _nearItems[i - 1];
    i--;
  }
  _nearScores[i] = score;
  _nearItems[i] = item;
  return count + 1;
}

// To samo co insertNearest dla kandydatów w DOWOLNEJ kolejności (indeks przestrzenny niżej): remis rozstrzyga
// indeks światła na liście — wynik = stabilny sort całej listy po odległości i pierwsze `limit`.
const _nearIdx = new Int32Array(NEAREST_CAPACITY);
function insertNearestIdx(count, limit, score, idx, item) {
  if (count >= limit) {
    if (limit <= 0) return count;
    const ws = _nearScores[limit - 1];
    if (!(score < ws || (score === ws && idx < _nearIdx[limit - 1]))) return count;
    count = limit - 1;
  }
  let i = count;
  while (i > 0 && (_nearScores[i - 1] > score || (_nearScores[i - 1] === score && _nearIdx[i - 1] > idx))) {
    _nearScores[i] = _nearScores[i - 1];
    _nearIdx[i] = _nearIdx[i - 1];
    _nearItems[i] = _nearItems[i - 1];
    i--;
  }
  _nearScores[i] = score;
  _nearIdx[i] = idx;
  _nearItems[i] = item;
  return count + 1;
}

// ── Indeks przestrzenny świateł zewnętrznych klatki (2026-10-07, koszt renderu w bitwie) ────────────
// buildCombinedShipLightShaderPayload sprawdzał KAŻDY reflektor i KAŻDĄ grupę lamp z kadru dla każdego
// kadłuba: 166 okrętów × ~1300 świateł ≈ 220 tys. testów na klatkę (~70% kosztu payloadu). Indeks: siatka
// komórek (CSR) nad pudłami zasięgu świateł; kadłub sprawdza tylko światła z komórek swojego pudła.
// Pudła jak computeRoadEmitterReach / roadEmittersMayReach: reflektor ±range·(1+tan φ), cel ±R·(2+tan φmax)
// (test stożka przepuszcza środek celu do range+R wzdłuż osi i along·tan φ+R w bok, więc |cel−reflektor| ≤
// range·(1+tan φ)+R·(2+tan φ)); grupa lamp ±range, cel ±R. Do tego 1 j. zapasu na zaokrąglenia — światło, które
// przechodzi test, ma komórkę wspólną z pudłem celu. Testy, ranking i pakowanie bez zmian (remisy po indeksie).
const LIGHT_INDEX_CELL = 1536;
const LIGHT_INDEX_MAX_CELLS = 96;
const LIGHT_INDEX_PAD = 1;

export function createExternalLightIndex() {
  return {
    valid: false, emitters: null, omni: null, emitterCount: -1, omniCount: -1,
    x0: 0, y0: 0, inv: 1, nx: 0, ny: 0, tanMax: 0,
    e: createLightCellList(), o: createLightCellList()
  };
}

function createLightCellList() {
  return {
    start: new Int32Array(2), items: new Int32Array(16), boxes: new Float64Array(16), seen: new Int32Array(16), stamp: 0
  };
}

function emitterReachBox(emitter, out, k) {
  const range = Math.max(1, Number(emitter.rangeWorld) || 1);
  const tan = Math.tan(clamp(emitter.coneDeg, 8, 160, 40) * Math.PI / 360);
  const reach = range * (1 + tan) + LIGHT_INDEX_PAD;
  const x = Number(emitter.x) || 0;
  const y = Number(emitter.y) || 0;
  out[k] = x - reach; out[k + 1] = y - reach; out[k + 2] = x + reach; out[k + 3] = y + reach;
}

function omniReachBox(light, out, k) {
  const reach = Math.max(1, Number(light.rangeWorld) || 1) + LIGHT_INDEX_PAD;
  const x = Number(light.x) || 0;
  const y = Number(light.y) || 0;
  out[k] = x - reach; out[k + 1] = y - reach; out[k + 2] = x + reach; out[k + 3] = y + reach;
}

function fillLightBoxes(cells, list, boxOf) {
  const n = list.length;
  if (cells.boxes.length < n * 4) cells.boxes = new Float64Array(Math.max(n * 4, cells.boxes.length * 2));
  if (cells.seen.length < n) { cells.seen = new Int32Array(Math.max(n, cells.seen.length * 2)); cells.stamp = 0; }
  const B = cells.boxes;
  for (let i = 0; i < n; i++) {
    const item = list[i];
    if (item) boxOf(item, B, i * 4);
    else { B[i * 4] = Infinity; B[i * 4 + 1] = Infinity; B[i * 4 + 2] = -Infinity; B[i * 4 + 3] = -Infinity; }
  }
}

function fillLightCells(index, cells, n) {
  const cellCount = index.nx * index.ny;
  if (cells.start.length < cellCount + 1) cells.start = new Int32Array(cellCount + 1);
  const start = cells.start;
  start.fill(0, 0, cellCount + 1);
  const B = cells.boxes;
  const { x0, y0, inv, nx, ny } = index;
  // przebieg 1: liczba wpisów w komórce, przebieg 2: wpisy (rosnąco po indeksie światła)
  let total = 0;
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    if (!(B[k] <= B[k + 2])) continue;
    const cx0 = Math.max(0, Math.floor((B[k] - x0) * inv));
    const cy0 = Math.max(0, Math.floor((B[k + 1] - y0) * inv));
    const cx1 = Math.min(nx - 1, Math.floor((B[k + 2] - x0) * inv));
    const cy1 = Math.min(ny - 1, Math.floor((B[k + 3] - y0) * inv));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { start[cy * nx + cx + 1]++; total++; }
  }
  for (let c = 0; c < cellCount; c++) start[c + 1] += start[c];
  if (cells.items.length < total) cells.items = new Int32Array(Math.max(total, cells.items.length * 2));
  const items = cells.items;
  // kursor zapisu = start komórki (przesunięty o jeden; po wypełnieniu start[c] wraca na początek komórki)
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    if (!(B[k] <= B[k + 2])) continue;
    const cx0 = Math.max(0, Math.floor((B[k] - x0) * inv));
    const cy0 = Math.max(0, Math.floor((B[k + 1] - y0) * inv));
    const cx1 = Math.min(nx - 1, Math.floor((B[k + 2] - x0) * inv));
    const cy1 = Math.min(ny - 1, Math.floor((B[k + 3] - y0) * inv));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) items[start[cy * nx + cx]++] = i;
  }
  for (let c = cellCount; c > 0; c--) start[c] = start[c - 1];
  start[0] = 0;
}

/**
 * Indeks świateł zewnętrznych tej klatki: reflektory (buildRoadLightWorldEmitters) i grupy lamp / światła
 * świata (buildNavLightClusters + dopisane). Ważny, dopóki listy (te same tablice, te same długości) się nie
 * zmienią — buildCombinedShipLightShaderPayload sprawdza to sam i bez ważnego indeksu przegląda listy w całości.
 */
export function buildExternalLightIndex(index, emitters, omni) {
  const E = Array.isArray(emitters) ? emitters : [];
  const O = Array.isArray(omni) ? omni : [];
  fillLightBoxes(index.e, E, emitterReachBox);
  fillLightBoxes(index.o, O, omniReachBox);
  let tanMax = 0;
  for (let i = 0; i < E.length; i++) {
    const e = E[i];
    if (!e) continue;
    const tan = Math.tan(clamp(e.coneDeg, 8, 160, 40) * Math.PI / 360);
    if (tan > tanMax) tanMax = tan;
  }
  index.tanMax = tanMax;
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const [cells, n] of [[index.e, E.length], [index.o, O.length]]) {
    const B = cells.boxes;
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      if (!(B[k] <= B[k + 2])) continue;
      if (B[k] < minX) minX = B[k];
      if (B[k + 1] < minY) minY = B[k + 1];
      if (B[k + 2] > maxX) maxX = B[k + 2];
      if (B[k + 3] > maxY) maxY = B[k + 3];
    }
  }
  index.emitters = E;
  index.omni = O;
  index.emitterCount = E.length;
  index.omniCount = O.length;
  if (!(minX <= maxX) || !Number.isFinite(minX + minY + maxX + maxY)) {
    // nic do indeksowania (albo pudło nieskończone) — przegląd całych list
    index.valid = false;
    return index;
  }
  const cell = Math.max(LIGHT_INDEX_CELL, (maxX - minX) / LIGHT_INDEX_MAX_CELLS, (maxY - minY) / LIGHT_INDEX_MAX_CELLS);
  index.x0 = minX;
  index.y0 = minY;
  index.inv = 1 / cell;
  index.nx = Math.max(1, Math.min(LIGHT_INDEX_MAX_CELLS, Math.floor((maxX - minX) / cell) + 1));
  index.ny = Math.max(1, Math.min(LIGHT_INDEX_MAX_CELLS, Math.floor((maxY - minY) / cell) + 1));
  fillLightCells(index, index.e, E.length);
  fillLightCells(index, index.o, O.length);
  index.valid = true;
  return index;
}

function externalIndexFor(options, emitters, omni) {
  const index = options?.externalIndex;
  if (!index || !index.valid) return null;
  if (index.emitters !== emitters || index.omni !== omni) return null;
  if (index.emitterCount !== emitters.length || index.omniCount !== omni.length) return null;
  return index;
}

function nextLightStamp(cells) {
  let stamp = cells.stamp + 1;
  if (stamp > 0x3fffffff) { cells.seen.fill(0); stamp = 1; }
  cells.stamp = stamp;
  return stamp;
}

// Najbliższe grupy lamp (koło zasięgu) z komórek pudła celu — wynik jak pętla po całej liście w buildCombined….
function nearestOmniIndexed(index, omni, entity, lineage, tx, ty, R, limit, mate = null) {
  const cells = index.o;
  const stamp = nextLightStamp(cells);
  const seen = cells.seen;
  const start = cells.start;
  const items = cells.items;
  const x0 = index.x0;
  const y0 = index.y0;
  const inv = index.inv;
  const nx = index.nx;
  const ny = index.ny;
  const cx0 = Math.max(0, Math.min(nx - 1, Math.floor((tx - R - x0) * inv)));
  const cx1 = Math.max(0, Math.min(nx - 1, Math.floor((tx + R - x0) * inv)));
  const cy0 = Math.max(0, Math.min(ny - 1, Math.floor((ty - R - y0) * inv)));
  const cy1 = Math.max(0, Math.min(ny - 1, Math.floor((ty + R - y0) * inv)));
  let near = 0;
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const c = cy * nx + cx;
      for (let k = start[c], end = start[c + 1]; k < end; k++) {
        const i = items[k];
        if (seen[i] === stamp) continue;
        seen[i] = stamp;
        const light = omni[i];
        if (!light || light.owner === entity || (mate !== null && light.owner === mate)
          || (lineage !== 0 && light.lineage === lineage) || !(light.power > 0)) continue;
        const distSq = omniLightReachDistSq(light, tx, ty, R);
        if (distSq >= 0) near = insertNearestIdx(near, limit, distSq, i, light);
      }
    }
  }
  return near;
}

// Reflektory (stożek) z komórek pudła celu; _emitterAny — czy któryś sięgnął celu (jak anyCandidate).
let _emitterAny = false;
function nearestEmittersIndexed(index, emitters, entity, lineage, tx, ty, R, keep, mate = null) {
  const cells = index.e;
  const Q = R * (2 + index.tanMax) + LIGHT_INDEX_PAD;
  const stamp = nextLightStamp(cells);
  const seen = cells.seen;
  const start = cells.start;
  const items = cells.items;
  const x0 = index.x0;
  const y0 = index.y0;
  const inv = index.inv;
  const nx = index.nx;
  const ny = index.ny;
  const cx0 = Math.max(0, Math.min(nx - 1, Math.floor((tx - Q - x0) * inv)));
  const cx1 = Math.max(0, Math.min(nx - 1, Math.floor((tx + Q - x0) * inv)));
  const cy0 = Math.max(0, Math.min(ny - 1, Math.floor((ty - Q - y0) * inv)));
  const cy1 = Math.max(0, Math.min(ny - 1, Math.floor((ty + Q - y0) * inv)));
  let near = 0;
  let any = false;
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const c = cy * nx + cx;
      for (let k = start[c], end = start[c + 1]; k < end; k++) {
        const i = items[k];
        if (seen[i] === stamp) continue;
        seen[i] = stamp;
        const emitter = emitters[i];
        if (!emitter || emitter.owner === entity || (mate !== null && emitter.owner === mate)
          || (lineage !== 0 && emitter.lineage === lineage)) continue;
        const distSq = roadEmitterReachDistSq(emitter, tx, ty, R);
        if (distSq < 0) continue;
        any = true;
        near = insertNearestIdx(near, keep, distSq, i, emitter);
      }
    }
  }
  _emitterAny = any;
  return near;
}

// Pakiety świateł zewnętrznych payloadu z pierścienia: payload czyta je od razu (writeShipLightSlot), a dwa kolejne
// payloady (≤ 12 pakietów każdy) nie dzielą obiektów — porównania po wartościach w testach zostają prawdziwe.
const PACK_RING = 64;
const _packRing = [];
let _packAt = 0;
function packSlot() {
  let o = _packRing[_packAt];
  if (o === undefined) {
    o = _packRing[_packAt] = {
      id: '', kind: '', external: true, pos: { x: 0, y: 0 }, color: null, radiusPx: 1, power: 0, dir: { x: 0, y: -1 },
      rangePx: 1, coneDeg: 160, blink: -1, _idHash: 0
    };
  }
  _packAt = (_packAt + 1) % PACK_RING;
  return o;
}

// Id światła zewnętrznego `external:<właściciel>:<lampa>` i jego hasz FNV z pamięci na rekordzie źródła (emiter,
// grupa lamp, światło świata) — napis i hasz po znakach szły na każdy pakiet każdego kadłuba na klatkę.
function externalIdOf(src, fallbackName) {
  const owner = src.ownerId || 'ship';
  const name = src.id || fallbackName;
  if (src._extOwner !== owner || src._extName !== name) {
    src._extOwner = owner;
    src._extName = name;
    src._extId = `external:${owner}:${name}`;
    src._extIdHash = hashMixString(FNV_OFFSET_BASIS, src._extId) >>> 0;
  }
  return src;
}

function packExternalRoadLightForTarget(emitter, entity, grid, options = {}) {
  const targetScale = getEntitySpriteScale(entity, options, _spScaleX);
  const targetUniform = targetScale.uniform;
  const o = packSlot();
  const dir = worldDirToEntitySpriteDir(emitter?.dir, entity, options, o.dir);
  const directionalTargetScale = directionalScale(dir, targetScale);
  const src = externalIdOf(emitter, 'road');
  o.id = src._extId;
  o._idHash = src._extIdHash;
  o.kind = emitter?.flood ? LIGHT_KINDS.FLOOD : LIGHT_KINDS.ROAD;
  o.blink = -1;
  worldToEntitySpritePixels(emitter?.x, emitter?.y, entity, grid, options, o.pos);
  o.color = emitter?.color || hexToRgb01('#ffffff');
  o.radiusPx = round2(Math.max(0.5, (Number(emitter?.radiusWorld) || 1) / Math.max(EPSILON, targetUniform)));
  o.power = round2(clamp(emitter?.power, 0.05, 20, 3));
  o.rangePx = round2(Math.max(1, (Number(emitter?.rangeWorld) || 1) / Math.max(EPSILON, directionalTargetScale)));
  o.coneDeg = round2(clamp(emitter?.coneDeg, 8, 160, 40));
  return o;
}

// Lampa pozycyjna innego statku vs kadłub celu (koło zasięgu vs koło celu).
function omniLightReachDistSq(light, tx, ty, targetRadius) {
  const reach = Math.max(1, Number(light.rangeWorld) || 1) + targetRadius;
  const dx = tx - (Number(light.x) || 0);
  const dy = ty - (Number(light.y) || 0);
  const distSq = dx * dx + dy * dy;
  return distSq <= reach * reach ? distSq : -1;
}

// Rozlew lampy w przestrzeni sprite'a celu: rodzaj 'omni' (typ 2 w shaderze kadłuba) — bez rdzenia lampy (lampa jest na
// innym kadłubie), tylko poświata; błysk liczy shader z kodu migania (`blink`, światła świata bez kodu świecą stale).
function packExternalOmniLightForTarget(light, entity, grid, options = {}) {
  const targetUniform = getEntitySpriteScale(entity, options, _spScaleX).uniform;
  const o = packSlot();
  const src = externalIdOf(light, 'nav');
  o.id = src._extId;
  o._idHash = src._extIdHash;
  o.kind = 'omni';
  worldToEntitySpritePixels(light?.x, light?.y, entity, grid, options, o.pos);
  o.color = light?.color || hexToRgb01('#ff2b2b');
  o.radiusPx = 1;
  o.power = round2(Math.max(0, (Number(light?.power) || 0) * (Number(light?.mean) || 1)));
  o.blink = Number.isFinite(light?.blink) ? light.blink : -1;
  o.dir.x = 0;
  o.dir.y = -1;
  o.rangePx = round2(Math.max(1, (Number(light?.rangeWorld) || 1) / Math.max(EPSILON, targetUniform)));
  o.coneDeg = 160;
  return o;
}

export function buildCombinedShipLightShaderPayload(entity, grid, externalRoadLights = [], options = {}) {
  const maxLights = clampLightLimit(options?.maxLights);
  const payload = buildShipLightShaderPayload(entity, grid, maxLights);
  const emitters = Array.isArray(externalRoadLights) ? externalRoadLights : [];
  const omni = Array.isArray(options?.externalOmniLights) ? options.externalOmniLights : [];
  if ((!emitters.length && !omni.length) || payload.count >= maxLights) return payload;

  // Cel raz na payload, nie per światło (patrz roadEmitterReachDistSq).
  const targetPos = getEntityPosition(entity, options, _posC);
  const tx = targetPos.x;
  const ty = targetPos.y;
  const targetRadius = getEntityRadiusWorld(entity, grid, getEntitySpriteScale(entity, options, _spScaleC), options);
  // Światła rodu celu (rodzic odłamu / wraku) to nie światła innego statku — patrz lightLineageOf.
  const lineage = lightLineageOf(entity);
  // Statek na pokładzie holownika i holownik (src/game/serviceTugGame.js) nie oświetlają się nawzajem: lampy leżą
  // tuż nad blachą drugiego kadłuba — czerwień lamp obrysu zalewała pokład i statek.
  const mate = entity?.__lightMate || null;
  // Indeks przestrzenny klatki (buildExternalLightIndex) — tylko dla tych samych list; bez niego cała lista.
  const index = externalIndexFor(options, emitters, omni);

  // Rozlew błysku lamp innych statków (przed reflektorami — to one
  // mają osobny, mały budżet MAX_EXTERNAL_OMNI_SHADER_LIGHTS).
  let hashOmni = null;
  if (omni.length) {
    const limit = Math.min(MAX_EXTERNAL_OMNI_SHADER_LIGHTS, maxLights - payload.count);
    let near = 0;
    if (index !== null) {
      near = nearestOmniIndexed(index, omni, entity, lineage, tx, ty, targetRadius, limit, mate);
    } else {
      for (let i = 0; i < omni.length; i++) {
        const light = omni[i];
        if (!light || light.owner === entity || (mate !== null && light.owner === mate)
          || (lineage !== 0 && light.lineage === lineage) || !(light.power > 0)) continue;
        const distSq = omniLightReachDistSq(light, tx, ty, targetRadius);
        if (distSq >= 0) near = insertNearest(near, limit, distSq, light);
      }
    }
    for (let i = 0; i < near; i++) {
      const light = packExternalOmniLightForTarget(_nearItems[i], entity, grid, options);
      _nearItems[i] = null;
      payload.lights.push(light);
      if (hashOmni === null) hashOmni = Math.imul((payload.signature | 0) ^ 0x4f4d4e49, FNV_PRIME);
      hashOmni = hashMixNumber(hashOmni, light._idHash);   // hasz id z pamięci rekordu źródła (externalIdOf)
      hashOmni = hashMixNumber(hashOmni, light.pos.x);
      hashOmni = hashMixNumber(hashOmni, light.pos.y);
      hashOmni = hashMixNumber(hashOmni, light.rangePx);
      hashOmni = hashMixNumber(hashOmni, light.power);
      hashOmni = hashMixNumber(hashOmni, light.blink);
    }
    if (hashOmni !== null) {
      payload.count = payload.lights.length;
      payload.signature = hashOmni >>> 0;
    }
  }
  if (!emitters.length || payload.count >= maxLights) return payload;

  const externalLimit = Math.max(0, Math.min(
    MAX_EXTERNAL_ROAD_SHADER_LIGHTS,
    Number(options?.maxExternalRoadLights) || MAX_EXTERNAL_ROAD_SHADER_LIGHTS,
    maxLights - payload.count
  ));
  // Pakujemy tylko światła, które wejdą do payloadu (dawniej każdego kandydata).
  const keep = Math.ceil(externalLimit);
  let near = 0;
  let anyCandidate = false;
  if (index !== null) {
    near = nearestEmittersIndexed(index, emitters, entity, lineage, tx, ty, targetRadius, keep, mate);
    anyCandidate = _emitterAny;
  } else {
    for (let i = 0; i < emitters.length; i++) {
      const emitter = emitters[i];
      if (!emitter || emitter.owner === entity || (mate !== null && emitter.owner === mate)
        || (lineage !== 0 && emitter.lineage === lineage)) continue;
      const distSq = roadEmitterReachDistSq(emitter, tx, ty, targetRadius);
      if (distSq < 0) continue;
      anyCandidate = true;
      near = insertNearest(near, keep, distSq, emitter);
    }
  }

  if (!anyCandidate) return payload;

  let hash = Math.imul((payload.signature | 0) ^ HASH_EXTERNAL_SECTION, FNV_PRIME);
  for (let i = 0; i < near; i++) {
    const light = packExternalRoadLightForTarget(_nearItems[i], entity, grid, options);
    _nearItems[i] = null;
    payload.lights.push(light);
    hash = hashMixNumber(hash, light._idHash);   // hasz id z pamięci rekordu źródła (externalIdOf)
    hash = hashMixNumber(hash, light.pos.x);
    hash = hashMixNumber(hash, light.pos.y);
    hash = hashMixNumber(hash, light.dir.x);
    hash = hashMixNumber(hash, light.dir.y);
    hash = hashMixNumber(hash, light.rangePx);
    hash = hashMixNumber(hash, light.radiusPx);
    hash = hashMixNumber(hash, light.power);
    hash = hashMixNumber(hash, light.coneDeg);
  }

  payload.count = payload.lights.length;
  payload.signature = hash >>> 0;
  return payload;
}
