// ============================================================
// Skóra modelu 3D na kadłubie 2D (opcja „Statki 3D”, 2026-09-30): model okrętu (ships/ships3D.js) jedzie po
// polu przesunięć węzłów kadłuba ze sprite'a (silnik belek, kratownica jednej warstwy) i znika tam, gdzie
// zginął jego węzeł — wgniecenia, dziury, rozpad i wraki z rozgrywki 2D widać na bryle 3D na całej jej
// wysokości (fizyka bez zmian, model to tylko wygląd).
//
// POLE: jeden bufor storage vec4 na grę (FIELD_CAP komórek): per ciało SLOT = pudło komórek kratownicy
// (cmin, cdim) — kadłub cały, wrak tylko pudło swoich węzłów. Komórka: (dx, dy, dz, stan) w układzie
// ciała, stan ≥ 1 — żywy węzeł TEGO ciała (1 + kierunek i ugięcie uszkodzonej płyty okrętu), 0,5 — komórka, której w pierwotnej konstrukcji nie było,
// 0 — węzeł martwy albo w innym kawałku (wraku). Zapis tylko zmienionych komórek. Wysyłka ROZRZUTEM (2026-10-29,
// niżej): indeksy zmienionych komórek na liście, raz na klatkę krok Core3D.fx kopiuje ich wartości do małego bufora
// i kernel compute przepisuje je do pola — zmienione komórki odłamów leżą rozrzucone po całym slocie, a zakres
// lo..hi slotu wysyłał 20–40× więcej bajtów (upadek bazy piratów: 1–2 MB na krok); bez kroku (Node, testy, przed
// rozgrzewką) i przy przepełnieniu listy — zakresy (zakresyWysylki.js — wiele rozłącznych wycinków w jednej klatce).
// Lustro ciała w workerze bez nowej strony węzłów (body.nodesSeq) nie jest przeglądane — przegląd nic by nie zapisał.
//
// WIERZCHOŁEK (siatka w układzie CIAŁA — ta sama poza co skóra sprite'a w hexShips3D): pozycja =
// uOff + pozycja modelu (środek sprite'a = 0, skala sprite'a) + Σ w·d / Σ w (w — wagi rogów komórki
// żywych węzłów; bez żywych — przesunięcie kotwicy), uOff = latticeMin + anchorD (środek sprite'a w
// układzie ciała; wrak po rozpadzie — z przesuniętym latticeMin). aLat = położenie w komórkach kratownicy
// (z = 0: jedna warstwa, model w całej wysokości idzie za węzłem pod sobą), aOwn = najbliższa komórka
// pierwotnej konstrukcji (kotwica widoczności). Fragment znika (maskNode), gdy przeważają martwe rogi.
// Graf raz na model (tekstura pokładu), wartości per obiekt przez uniform().onObjectUpdate (slot, pudło,
// uOff) — każdy egzemplarz i każdy wrak na wspólnych węzłach.
// ============================================================
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, uniform, storage, vec2, vec3, vec4, float, int, floor, select, varyingProperty, max, mix, clamp,
  smoothstep, sin, cos, time, texture, fract, positionLocal, hash, attributeArray, instanceIndex, If, min, abs, normalize, dot,
  length, step, transformNormalToView, fwidth
} from 'three/tsl';
import { zbierzZakresy } from '../zakresyWysylki.js';
import { hullDamagePool, sampleHullDamage } from '../hullDamageMap.tsl.js';
import { fxNoise } from '../fx/noise.js';
import { szum3 } from './shipMaterials3D.tsl.js';
import { plateFoldAmount, plateFoldDirection } from '../../render/hullPlateFold.js';
import { teksturaObiektu3D, teksturaZastepcza3D, teksturaObiektu } from '../tsl/teksturaObiektu.js';

export const FIELD_CAP = 1 << 21; // komórek (vec4) — 32 MB GPU / CPU

const STATE_ALIVE = 1;
const STATE_NEVER = 0.5;
const STATE_GONE = 0;
/** Miękkość brzegu rany-kuli w pionie [j. ciała] (rana od broni: martwa komórka ze swoim zakresem wysokości). */
export const WOUND_Z_SOFT = 4;

let _attr = null;
let _node = null;
let _data = null;
// wolne przedziały [start, end) w komórkach (first-fit, scalane przy zwalnianiu)
const _free = [[0, FIELD_CAP]];

function ensureField() {
  if (_attr) return;
  _data = new Float32Array(FIELD_CAP * 4);
  _attr = new THREE.StorageBufferAttribute(_data, 4);
  _attr.name = 'hullSkin3DField';   // etykieta bufora GPU (sonda wysyłek workera)
  _node = storage(_attr, 'vec4', FIELD_CAP).toReadOnly().setName('hullSkin3DField');
}

// A/B (__worldSkinOptions.fieldScatter / fieldSkip, adres ?poleRozrzut=0 / ?polePomin=0): scatter = false — wysyłka
// zakresem lo..hi slotu (jak przed 2026-10-29), skip = false — lustro przeglądane w każdej klatce.
export const HULL_SKIN_FIELD_OPTIONS = { scatter: true, skip: true };
// Narastająco: scans / skips — przeglądy węzłów ciała i pominięte (lustro bez nowej strony węzłów), cells — zapisane
// komórki, scattered — komórki na liście rozrzutu, rangeCells — komórki wysłane zakresami z zapisu pola (bez kroku albo
// przy przepełnieniu), overflow — zapisy ciała z przepełnioną listą, flushes / flushCells — dispatche rozrzutu
// i przepisane komórki; dispatch — wątki ostatniego dispatchu.
export const HULL_SKIN_FIELD_STATS = { scans: 0, skips: 0, cells: 0, scattered: 0, rangeCells: 0, overflow: 0,
  flushes: 0, flushCells: 0, dispatch: 0 };

// ---------------------------------------------------------------------------
// Wysyłka rozrzutem: lista indeksów komórek zmienionych od ostatniego dispatchu (bez powtórzeń — znacznik `_pend`),
// wartości kopiowane z `_data` dopiero przy dispatchu (komórka zapisana dwa razy przed dispatchem idzie raz, ostatnią
// wartością; slot zwolniony i przydzielony od nowa — też bieżącą). Kolejność z zakresami (przydział slotu, zapis bez
// kroku) bez znaczenia: obie drogi niosą tę samą bieżącą wartość z `_data`.
// ---------------------------------------------------------------------------
const SCATTER_CAP = 1 << 16;   // komórek na dispatch (wartości 1 MB + indeksy 256 KB); upadek bazy: do ~10 tys. na krok
let _sc = null;

function ensureScatter() {
  if (_sc) return _sc;
  ensureField();
  const idx = attributeArray(SCATTER_CAP, 'uint').setName('hullSkin3DScatterIdx').toReadOnly();
  const val = attributeArray(SCATTER_CAP, 'vec4').setName('hullSkin3DScatterVal').toReadOnly();
  idx.value.name = 'hullSkin3DScatterIdx';
  val.value.name = 'hullSkin3DScatterVal';
  const field = storage(_attr, 'vec4', FIELD_CAP).setName('hullSkin3DFieldRW');
  const uCount = uniform(0, 'uint');
  const kernel = Fn(() => {
    const i = instanceIndex;
    If(i.lessThan(uCount), () => {
      field.element(idx.element(i)).assign(val.element(i));
    });
  })().compute(SCATTER_CAP);
  _sc = {
    idx, val, uCount, kernel,
    idxArr: idx.value.array, valArr: val.value.array,
    idxRange: permanentUpdateRange(idx.value), valRange: permanentUpdateRange(val.value),
    pend: new Uint8Array(FIELD_CAP), n: 0,
    live: false   // krok już przeszedł przez GPU (rozgrzewka albo klatka) — od tej chwili zapis idzie na listę
  };
  return _sc;
}

// Zakres wysyłki na stałe (jak mapa ran / siatka świateł: three czyści listę po wysyłce — tu nie), długość co dispatch.
function keepUpdateRanges() {}
function permanentUpdateRange(attr) {
  const range = { start: 0, count: attr.array.length };
  attr.updateRanges.length = 0;
  attr.updateRanges.push(range);
  attr.clearUpdateRanges = keepUpdateRanges;
  return range;
}

function scatterFlush(renderer) {
  const sc = _sc;
  if (!sc || !renderer) return;
  sc.live = true;
  const n = sc.n;
  if (!n) return;
  const I = sc.idxArr, V = sc.valArr, P = sc.pend, D = _data;
  for (let k = 0; k < n; k++) {
    const gi = I[k], o = gi * 4, q = k * 4;
    P[gi] = 0;
    V[q] = D[o]; V[q + 1] = D[o + 1]; V[q + 2] = D[o + 2]; V[q + 3] = D[o + 3];
  }
  sc.idxRange.count = n;
  sc.valRange.count = n * 4;
  sc.idx.value.needsUpdate = true;
  sc.val.value.needsUpdate = true;
  sc.uCount.value = n;
  // dispatch zaokrąglony w górę do potęgi dwójki (three przelicza siatkę grup przy każdej zmianie liczby); nadmiarowe
  // wątki wychodzą na warunku
  let d = 64;
  while (d < n) d *= 2;
  renderer.compute(sc.kernel, d);
  sc.n = 0;
  const FS = HULL_SKIN_FIELD_STATS;
  FS.flushes++;
  FS.flushCells += n;
  FS.dispatch = d;
}

/** Diagnostyka i testy: stan listy rozrzutu ({ idxArr, valArr, uCount, kernel, n, live }) albo null. */
export function hullSkinScatterState() { return _sc; }
// Narzędzia (gpu-baza-gra.mjs — w workerze): atrybut pola (odczyt bufora GPU i porównanie z kopią CPU), lista rozrzutu.
if (typeof window !== 'undefined') {
  window.__hullSkinFieldDiag = { attribute: () => _attr, scatter: () => _sc, stats: HULL_SKIN_FIELD_STATS, options: HULL_SKIN_FIELD_OPTIONS };
}

let _fxStep = null;
/**
 * Krok klatki efektów (Core3D.addFxStep) z wysyłką rozrzutem: rozgrzewka (ekran ładowania — pipeline kernela i bufory,
 * także pola) i dispatch listy raz na klatkę, przed passami. Rejestracja: prewarmHexShips3D (strona w trybie off
 * i worker renderu). Bez kroku pole idzie zakresami.
 */
export function hullSkinFieldFxStep() {
  if (_fxStep) return _fxStep;
  _fxStep = {
    name: 'pole skóry 3D (rozrzut)',
    update(ctx) { scatterFlush(ctx?.renderer); },
    warm(ctx) {
      const sc = ensureScatter();
      if (!ctx?.renderer) return;
      sc.uCount.value = 0;
      ctx.renderer.compute(sc.kernel, 64);
      sc.live = true;
    }
  };
  return _fxStep;
}

function allocCells(n) {
  for (let k = 0; k < _free.length; k++) {
    const f = _free[k];
    if (f[1] - f[0] >= n) {
      const start = f[0];
      f[0] += n;
      if (f[0] >= f[1]) _free.splice(k, 1);
      return start;
    }
  }
  return -1;
}

function freeCells(start, n) {
  if (!(n > 0) || start < 0) return;
  let k = 0;
  while (k < _free.length && _free[k][0] < start) k++;
  _free.splice(k, 0, [start, start + n]);
  // scal sąsiednie
  for (let i = Math.max(0, k - 1); i < _free.length - 1;) {
    if (_free[i][1] >= _free[i + 1][0]) { _free[i][1] = Math.max(_free[i][1], _free[i + 1][1]); _free.splice(i + 1, 1); }
    else i++;
  }
}

/**
 * Węzeł pola przesunięć (bufor storage vec4 na grę) — dla własnych grafów skóry FFD (budowle świata:
 * portBuildings3D.tsl.js, wariant „skin”). Komórka: (dx, dy, dz, stan) — stan 1 żywy, 0,5 nigdy, 0 martwy.
 */
export function hullSkinField() {
  ensureField();
  return _node;
}

export function hullSkinFieldStats() {
  let freeN = 0;
  for (const f of _free) freeN += f[1] - f[0];
  return { cap: FIELD_CAP, used: FIELD_CAP - freeN, blocks: _free.length };
}

// ---------------------------------------------------------------------------
// Geometria: atrybuty kratownicy dla (model, skala)
// ---------------------------------------------------------------------------

/**
 * Kratownica kadłuba 2D do skóry (z konstrukcji HullBodies.structureFor — wszystkie węzły pierwotne):
 * { cs, dims, occ (Uint8Array x·y — komórki z węzłem), ax, ay (środek sprite'a względem latticeMin) }.
 */
export function hullSkinLattice(structure, anchorDX, anchorDY) {
  const d = structure.dims, ns = structure.nodeStore;
  const occ = new Uint8Array(d.x * d.y);
  for (let i = 0; i < ns.count; i++) {
    if (ns.iz[i] !== 0) continue;
    occ[ns.ix[i] + ns.iy[i] * d.x] = 1;
  }
  return { cs: structure.cellSize, dims: { x: d.x, y: d.y, z: 1 }, occ, ax: anchorDX, ay: anchorDY };
}

/**
 * Kratownica BRYŁY 3D do skóry (konstrukcja z wokselizacji — wiele warstw): { cs, dims (x, y, z), occ (Uint8Array
 * x·y·z — komórki z węzłem), ax, ay, az (początek układu bryły względem latticeMin) }.
 */
export function hullSkinLattice3D(structure, anchorDX, anchorDY, anchorDZ) {
  const d = structure.dims, ns = structure.nodeStore;
  const sxy = d.x * d.y;
  const occ = new Uint8Array(sxy * d.z);
  for (let i = 0; i < ns.count; i++) occ[ns.ix[i] + ns.iy[i] * d.x + ns.iz[i] * sxy] = 1;
  return { cs: structure.cellSize, dims: { x: d.x, y: d.y, z: d.z }, occ, ax: anchorDX, ay: anchorDY, az: anchorDZ };
}

/**
 * Geometria skóry: kopia geometrii modelu (jednostki świata, środek sprite'a = 0) × skala `scale`,
 * trójkąty dzielone na połówki krawędzi, aż najdłuższa krawędź ≤ maxEdgeCells komórek (wgniecenia z FFD
 * potrzebują wierzchołków w komórkach), z atrybutami aLat (położenie w komórkach kratownicy `lattice`,
 * hullSkinLattice) i aOwn (najbliższa komórka pierwotnej konstrukcji). Bez indeksu (każdy trójkąt
 * osobno). Źródło bez zmian. Źródło z `aShade` (ton panelu, AO — modele okrętów) → skóra też (połówki krawędzi:
 * średnia).
 */
export function buildHullSkinGeometry(srcGeometry, lattice, scale = 1, maxEdgeCells = 2) {
  const src = srcGeometry.index ? srcGeometry.toNonIndexed() : srcGeometry;
  const P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv, M = src.attributes.aMat, SH = src.attributes.aShade;
  const cs = lattice.cs, d = lattice.dims, occ = lattice.occ;
  // aLat = (środek sprite'a + pozycja) / cs − ½ (środek komórki i = latticeMin + (i + ½)·cs); z = 0.
  const o = { x: -lattice.ax, y: -lattice.ay };
  const maxEdge2 = (maxEdgeCells * cs) ** 2;
  const pos = [], nrm = [], uvs = [], mat = [], shd = [];
  const pushV = (v) => { pos.push(v[0], v[1], v[2]); nrm.push(v[3], v[4], v[5]); uvs.push(v[6], v[7]); mat.push(v[8]); if (SH) shd.push(v[9], v[10]); };
  const mid = (a, b) => {
    const m = new Array(11);
    for (let k = 0; k < 8; k++) m[k] = (a[k] + b[k]) * 0.5;
    const l = Math.hypot(m[3], m[4], m[5]) || 1;
    m[3] /= l; m[4] /= l; m[5] /= l;
    m[8] = a[8];
    m[9] = (a[9] + b[9]) * 0.5; m[10] = (a[10] + b[10]) * 0.5;
    return m;
  };
  const e2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const emit = (a, b, c, depth) => {
    if (depth < 7 && (e2(a, b) > maxEdge2 || e2(b, c) > maxEdge2 || e2(c, a) > maxEdge2)) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      emit(a, ab, ca, depth + 1); emit(ab, b, bc, depth + 1); emit(ca, bc, c, depth + 1); emit(ab, bc, ca, depth + 1);
      return;
    }
    pushV(a); pushV(b); pushV(c);
  };
  const vert = (i) => [
    P.getX(i) * scale, P.getY(i) * scale, P.getZ(i) * scale,
    N ? N.getX(i) : 0, N ? N.getY(i) : 0, N ? N.getZ(i) : 1,
    U ? U.getX(i) : 0, U ? U.getY(i) : 0,
    M ? M.getX(i) : 0,
    SH ? SH.getX(i) : 0, SH ? SH.getY(i) : 1
  ];
  for (let i = 0; i + 2 < P.count; i += 3) emit(vert(i), vert(i + 1), vert(i + 2), 0);
  const n = pos.length / 3;
  const lat = new Float32Array(n * 3);
  const own = new Float32Array(n * 3);
  const dxy = d.x * d.y;
  for (let i = 0; i < n; i++) {
    const fx = (pos[i * 3] - o.x) / cs - 0.5;
    const fy = (pos[i * 3 + 1] - o.y) / cs - 0.5;
    const fz = 0; // jedna warstwa kratownicy: cała wysokość modelu nad węzłem
    lat[i * 3] = fx; lat[i * 3 + 1] = fy; lat[i * 3 + 2] = fz;
    // Kotwica: najbliższa zajęta komórka w oknie 3×3 wokół komórki wierzchołka (5×5 w razie braku).
    const cx = Math.round(fx), cy = Math.round(fy), cz = Math.round(fz);
    let found = false, bestD = Infinity, bx = cx, by = cy, bz = cz;
    for (let R = 1; R <= 2 && !found; R++) {
      for (let z = cz - R; z <= cz + R; z++) {
        if (z < 0 || z >= d.z) continue;
        for (let y = cy - R; y <= cy + R; y++) {
          if (y < 0 || y >= d.y) continue;
          for (let x = cx - R; x <= cx + R; x++) {
            if (x < 0 || x >= d.x) continue;
            if (!occ[x + y * d.x + z * dxy]) continue;
            const ddx = x - fx, ddy = y - fy, ddz = z - fz;
            const dd = ddx * ddx + ddy * ddy + ddz * ddz;
            if (dd < bestD) { bestD = dd; found = true; bx = x; by = y; bz = z; }
          }
        }
      }
    }
    own[i * 3] = bx; own[i * 3 + 1] = by; own[i * 3 + 2] = bz;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(mat), 1));
  g.setAttribute('aLat', new THREE.BufferAttribute(lat, 3));
  g.setAttribute('aOwn', new THREE.BufferAttribute(own, 3));
  if (SH) g.setAttribute('aShade', new THREE.BufferAttribute(new Float32Array(shd), 2));
  g.computeBoundingSphere();
  if (src !== srcGeometry) src.dispose();
  return g;
}

// ---------------------------------------------------------------------------
// Materiał: FFD + maska na wspólnym grafie (per obiekt: slot, pudło, uOff)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// GŁĘBIA ZGNIOTU I RAN (krok D, 2026-12-09; użytkownik: „przy miażdżeniu — górna i dolna część wyginała się do góry i do
// dołu … postrzępionych blach … przecięta puszka, ładunek wybuchowy, końcówka nadymana na zewnątrz, poszarpana”). Sam
// obraz — w przesunięciu wierzchołków skóry, bez nowych rysunków; siła per obiekt `userData.deform` (0 — wyłączone:
// opcja „Próba: głębia zgniotu” i tylko LOD0 / pełna geometria — dalsze poziomy mają za mało wierzchołków):
//   • WYBRZUSZENIE OD ŚCISKU: ujemna dywergencja pola przesunięć węzłów (rogi komórki wierzchołka, wszystkie żywe) —
//     blacha idzie w pionie od płaszczyzny gry: górna część w górę, dolna w dół (z × ścisk × `bulge`);
//   • PŁATKI PRZY BRZEGU RANY: pas do ~2 komórek od dziury (pole żywe − martwe z jądra namiotowego 4 × 4 komórek) obraca
//     się wokół zawiasu ku zewnątrz powierzchni (normalna spoczynku: pokład w górę, dno w dół, burty w bok) — jak koniec
//     rozerwanej puszki; kąt × siła zdarzenia (martwa komórka niesie ją w stanie: −siła — hullWoundHeights.js PETAL:
//     broń 1, zgniot 0,6, rzaz 0,15, komórka bez wpisu 0,4); rana-kula liczy się tylko w pobliżu swojego zakresu wysokości;
//   • POSTRZĘPIENIE: szum po położeniu i wysokości dzieli brzeg na płaty różnej długości z przerwami.
// Normalna wierzchołka obraca się razem z płatkiem (płat nie świeci jak płaski pokład). Ściany przekroju dostają to samo
// wybrzuszenie (jedzie z nimi górna i dolna krawędź). Znane ceny: cień własny (mapa wysokości z rzutu z góry) płatków nie
// widzi; ściana przekroju nie zawija się z płatkiem (krawędź płatka odsłania jej wierzch).
// ---------------------------------------------------------------------------
// Strojenie po pierwszych zrzutach (2026-12-09): płatki 1 + 1 komórka długości pod kątem 1,15 rad dawały kolce wystające daleko
// z kadłuba (duże trójkąty modelu rozciągnięte jednym wierzchołkiem) — krótsze i mniej odgięte.
// Po zrzutach taranu (2026-12-09: „wybrzuszenia prawie nie widać”): ścisk = −dywergencja + `dent` × wgniecenie węzłów
// (średnie przesunięcie żywych rogów w komórkach — zgniot zabija węzły, a sama dywergencja potrzebuje 4 żywych rogów);
// po zrzutach Yamato („długie ciemne kliny wzdłuż burty”): przesunięcie płatka ≤ `petalMax` komórki (duży trójkąt modelu
// z jednym wierzchołkiem w pasie rozciągał się w drzazgę).
export const WOUND_DEPTH_LOOK = Object.freeze({
  bulge: 1.1, bulgeMax: 0.7, dent: 0.9, petalAngle: 0.85, petalLen: 0.55, petalLenJag: 0.45, band: 0.85, petalMax: 0.4
});
let _deformNoise = null;
/**
 * Węzły odkształcenia kroku D w etapie wierzchołków (wołać w Fn positionNode): `cell(c)` — odczyt pola skóry, `lat` —
 * położenie w kratownicy, `pos` — pozycja spoczynku (j. ciała, z od płaszczyzny gry), `nrm` — normalna spoczynku, `uCs` —
 * komórka, `uDef` — siła (0 — nic). `petals` false — samo wybrzuszenie (ściany przekroju).
 * Zwraca { off: vec3 (przesunięcie), n: vec3 (normalna po obrocie płatka) }.
 */
export function woundDepthDeform(cell, lat, pos, nrm, uCs, uDef, { petals = true } = {}) {
  const L = WOUND_DEPTH_LOOK;
  if (!_deformNoise) _deformNoise = fxNoise.tile2D();
  const base = floor(lat.xy).toVar();
  const fr = lat.xy.sub(base).toVar();
  const z = pos.z;
  const G = float(0).toVar(), WS = float(0).toVar(), pet = float(0).toVar();
  const toward = vec2(0).toVar();
  const d00 = vec3(0).toVar(), d10 = vec3(0).toVar(), d01 = vec3(0).toVar(), d11 = vec3(0).toVar();
  const all4 = float(1).toVar();
  const dentS = float(0).toVar(), dentW = float(0).toVar();
  const lo = petals ? -1 : 0, hi = petals ? 2 : 1;
  for (let oy = lo; oy <= hi; oy++) {
    for (let ox = lo; ox <= hi; ox++) {
      const t = cell(vec3(base.x.add(ox), base.y.add(oy), 0));
      const isAlive = t.w.greaterThan(0.75).select(1.0, 0.0);
      const inner = ox >= 0 && ox <= 1 && oy >= 0 && oy <= 1;
      if (inner) {
        const dv = ox === 0 ? (oy === 0 ? d00 : d01) : (oy === 0 ? d10 : d11);
        dv.assign(t.xyz);
        all4.mulAssign(isAlive);
        // wgniecenie: przesunięcie żywego rogu w płaszczyźnie (komórki), waga dwuliniowa
        const wb = (ox ? fr.x : fr.x.oneMinus()).mul(oy ? fr.y : fr.y.oneMinus()).mul(isAlive);
        dentS.addAssign(length(t.xy).mul(wb));
        dentW.addAssign(wb);
      }
      if (!petals) continue;
      const dxc = float(ox).sub(fr.x), dyc = float(oy).sub(fr.y);
      const w = max(float(1).sub(abs(dxc).mul(0.5)), 0).mul(max(float(1).sub(abs(dyc).mul(0.5)), 0));
      const dead = t.w.lessThan(0.25).select(1.0, 0.0);
      const part = dead.mul(t.z.greaterThan(0.5).select(1.0, 0.0));
      // rana-kula: martwa tylko w pobliżu swojego zakresu wysokości (do komórki poza nim), dalej jak żywa
      const near = smoothstep(uCs.negate(), 0.0, min(z.sub(t.x), t.y.sub(z)));
      const deadE = dead.sub(part).add(part.mul(near));
      const aliveE = isAlive.add(part.mul(near.oneMinus()));
      G.addAssign(w.mul(aliveE.sub(deadE)));
      WS.addAssign(w.mul(aliveE.add(deadE)));
      toward.addAssign(vec2(dxc, dyc).mul(w.mul(deadE)));
      const sEv = select(t.w.lessThan(-0.01), t.w.negate(), float(0.4));
      pet.assign(max(pet, deadE.mul(sEv).mul(step(1e-4, w))));
    }
  }
  // wybrzuszenie: −dywergencja przesunięć (rogi komórki, wszystkie żywe) → pion od płaszczyzny gry
  const dudx = d10.x.sub(d00.x).mul(fr.y.oneMinus()).add(d11.x.sub(d01.x).mul(fr.y)).div(uCs);
  const dvdy = d01.y.sub(d00.y).mul(fr.x.oneMinus()).add(d11.y.sub(d10.y).mul(fr.x)).div(uCs);
  const dent = dentS.div(max(dentW, 1e-4)).div(uCs);
  const squeeze = clamp(dudx.add(dvdy).negate().mul(all4).add(dent.mul(L.dent)), 0.0, L.bulgeMax).mul(uDef);
  const off = vec3(0, 0, z.mul(squeeze).mul(L.bulge)).toVar();
  const n0 = normalize(nrm).toVar();
  const nOut = n0.toVar();
  if (petals) {
    const g = G.div(max(WS, 1e-4));
    const tl = length(toward);
    // pas brzegu: od krawędzi (g ≈ 0) do zawiasu (g = band); po stronie martwej wygasa (maska i tak tnie)
    const band = smoothstep(-0.4, 0.0, g).mul(float(1).sub(smoothstep(0.0, L.band, g))).mul(step(1e-4, tl));
    // kierunek ku dziurze w płaszczyźnie powierzchni (bez składowej wzdłuż normalnej)
    const u0 = vec3(toward.div(max(tl, 1e-4)), 0.0);
    const ut = u0.sub(n0.mul(dot(u0, n0))).toVar();
    const ul = length(ut);
    const u = ut.div(max(ul, 1e-4));
    // postrzępienie: płaty różnej długości z przerwami (szum po położeniu i wysokości, poziom 0 — etap wierzchołków)
    const uvN = lat.xy.mul(0.37).add(vec2(z.mul(0.017), z.mul(0.011)));
    const n1 = texture(_deformNoise, uvN).level(0).r;
    const n2 = texture(_deformNoise, uvN.mul(0.5).add(0.31)).level(0).g;
    const jag = smoothstep(0.32, 0.6, n1);
    const theta = pet.mul(jag).mul(band).mul(step(0.2, ul)).mul(uDef).mul(L.petalAngle).toVar();
    const sLen = float(1).sub(smoothstep(0.0, L.band, max(G.div(max(WS, 1e-4)), 0.0)))
      .mul(uCs).mul(n2.mul(L.petalLenJag).add(L.petalLen));
    const pOff = u.mul(cos(theta).sub(1.0)).add(n0.mul(sin(theta))).mul(sLen).toVar();
    const pl = length(pOff);
    off.addAssign(pOff.mul(min(float(1.0), uCs.mul(L.petalMax).div(max(pl, 1e-4)))));
    nOut.assign(normalize(n0.mul(cos(theta)).sub(u.mul(sin(theta)))));
  }
  return { off, n: nOut };
}

/**
 * Zamienia materiał okrętu (createShipMaterial) w skórę 3D: positionNode (FFD) i maskNode.
 * Obiekt (siatka) niesie w userData.skin3D: { offset, cmin: Vector3, cdim: Vector3, off: Vector3, cs, on }.
 */
export function makeHullSkinMaterial(mat, { interior = null, wounds = !!interior } = {}) {
  // WARIANT GRAFU (2026-12-09, wymaganie: okręt bez ran nie może kosztować więcej): `wounds` false — graf DAWNY bit w bit
  // (okręt bez zabitych komórek, budowle świata); true — rana-kula w masce, odkształcenie kroku D, normalna płatka
  // (shipModels3DGame.js wybiera wariant na okręt: skóra z ranami dopiero, gdy kadłub ma zabite komórki).
  const W = !!wounds;
  ensureField();
  const F = _node;
  const skinOf = (o) => o?.userData?.skin3D || null;
  const uOn = uniform(0).onObjectUpdate(({ object }) => (skinOf(object)?.on ? 1 : 0));
  const uOffset = uniform(0).onObjectUpdate(({ object }) => skinOf(object)?.offset || 0);
  const uCs = uniform(15).onObjectUpdate(({ object }) => skinOf(object)?.cs || 15);
  const uCmin = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => skinOf(object)?.cmin || _zero3);
  const uCdim = uniform(new THREE.Vector3(1, 1, 1)).onObjectUpdate(({ object }) => skinOf(object)?.cdim || _one3);
  const uOffV = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => skinOf(object)?.off || _zero3);
  // krok D (głębia zgniotu i ran): siła per obiekt (0 — wyłączone, dalekie poziomy szczegółów)
  const uDef = uniform(0).onObjectUpdate(({ object }) => Number(object?.userData?.deform) || 0);
  const vNrm = varyingProperty('vec3', 'vHullSkin3DNrm');
  // wnętrze: pozycja spoczynku po wsunięciu skorupy (j. ciała) — test zawierania w pełnym modelu we fragmencie
  const vInRest = varyingProperty('vec3', 'vHullInteriorRest');
  const vVis = varyingProperty('float', 'vHullSkin3DVis');
  const vLat = varyingProperty('vec3', 'vHullSkin3DLat');
  // wysokość punktu w spoczynku (z układu ciała = z modelu × skala) — rana od broni jako kula (zakres z martwej komórki)
  const vRestZ = varyingProperty('float', 'vHullSkin3DRestZ');
  const cell = (c) => {
    const l = c.sub(uCmin);
    const inside = l.x.greaterThanEqual(0).and(l.y.greaterThanEqual(0)).and(l.z.greaterThanEqual(0))
      .and(l.x.lessThan(uCdim.x)).and(l.y.lessThan(uCdim.y)).and(l.z.lessThan(uCdim.z));
    const idx = uOffset.add(l.x).add(l.y.mul(uCdim.x)).add(l.z.mul(uCdim.x).mul(uCdim.y));
    const safe = select(inside, idx, float(0));
    const v = F.element(int(safe));
    return select(inside, v, vec4(0, 0, 0, 0));
  };
  mat.positionNode = Fn(() => {
    const f = attribute('aLat', 'vec3');
    const own = attribute('aOwn', 'vec3');
    const base = floor(f).toVar();
    const fr = f.sub(base).toVar();
    const disp = vec3(0).toVar();
    const wsum = float(0).toVar();
    for (let k = 0; k < 8; k++) {
      const ox = k & 1, oy = (k >> 1) & 1, oz = (k >> 2) & 1;
      const t = cell(base.add(vec3(ox, oy, oz)));
      const wx = ox ? fr.x : fr.x.oneMinus();
      const wy = oy ? fr.y : fr.y.oneMinus();
      const wz = oz ? fr.z : fr.z.oneMinus();
      const w = wx.mul(wy).mul(wz).mul(t.w.greaterThan(0.75).select(1.0, 0.0));
      disp.addAssign(t.xyz.mul(w));
      wsum.addAssign(w);
    }
    const ownT = cell(own);
    // bez żywych rogów: przesunięcie własnej komórki, gdy żyje (martwa komórka niesie w xyz zakres rany — niżej)
    const d = W
      ? select(wsum.greaterThan(1e-4), disp.div(max(wsum, 1e-4)), select(ownT.w.greaterThan(0.75), ownT.xyz, vec3(0)))
      : select(wsum.greaterThan(1e-4), disp.div(max(wsum, 1e-4)), ownT.xyz);
    const on = uOn.greaterThan(0.5);
    vVis.assign(select(on, select(ownT.w.greaterThan(0.75), float(1), float(0)), float(1)));
    vLat.assign(f);
    if (W) vRestZ.assign(attribute('position', 'vec3').z);
    // Spoczynek = pozycja modelu (środek sprite'a) przesunięta do układu ciała.
    // wnętrze: skorupa (skóra najniższego poziomu) wsunięta do środka wzdłuż normalnych — uproszczona bryła bywa szersza
    // niż pełny model (2026-12-09: „fartuch” pod burtą, kropki przekroju na pancerzu)
    const pIn = interior ? attribute('position', 'vec3').sub(attribute('normal', 'vec3').mul(HULL_INTERIOR_LOOK.shrink)) : attribute('position', 'vec3');
    if (interior) vInRest.assign(pIn);
    const rest = uOffV.add(pIn);
    // Żywa płyta koduje kierunek (część całkowita) i ugięcie (ułamek).
    const packed = max(ownT.w.sub(1), 0).toVar();
    const fold = fract(packed);
    const side = floor(packed);
    const axis = vec2(side.equal(0).select(1, 0).sub(side.equal(2).select(1, 0)),
      side.equal(1).select(1, 0).sub(side.equal(3).select(1, 0))).toVar();
    const rel = clamp(f.xy.sub(own.xy), -0.5, 0.5);
    const tip = rel.dot(axis).add(0.5).mul(rel.dot(vec2(axis.y.negate(), axis.x)).mul(0.24).add(0.88)).mul(uCs);
    const curl = vec3(axis.mul(tip.mul(fold).mul(fold).mul(-0.72)), tip.mul(fold).mul(0.88));
    if (!W) return select(on, rest.add(d).add(curl), rest);
    // krok D: wybrzuszenie od ścisku, płatki brzegu ran, postrzępienie (uDef = 0 — przesunięcie 0, normalna spoczynku)
    const DF = woundDepthDeform(cell, f, attribute('position', 'vec3'), attribute('normal', 'vec3'), uCs, uDef.mul(select(on, 1.0, 0.0)));
    vNrm.assign(DF.n);
    return select(on, rest.add(d).add(curl).add(DF.off), rest);
  })();
  // normalna po obrocie płatka (tylko graf bez własnej normalnej — modele z Blendera; dawne modele z mapą pokładu zostają
  // przy swojej, płatki świecą u nich jak spoczynek)
  if (W && !mat.normalNode && !interior) mat.normalNode = transformNormalToView(vNrm);
  // Widoczność NA PIKSEL: 8 rogów komórki punktu powierzchni (współrzędna kratownicy interpolowana
  // z wierzchołków — w modelu afiniczna), waga żywych rogów kontra martwych (komórki spoza pierwotnej
  // konstrukcji się nie liczą); bez żadnego z nich — stan kotwicy wierzchołków. Dziura ma brzeg w połowie
  // między żywym a martwym węzłem, niezależnie od wielkości trójkątów modelu.
  const dmg = damageInputs(vLat);
  // Stan brzegu w punkcie: waga żywych − martwych rogów + szum poszarpania (≥ 0 — widać) i czy są rogi.
  // Graf dawny (okręt bez ran, budowle) — bez zakresu wysokości martwych komórek.
  const edgeStateOld = () => {
    const f = vLat;
    const base = floor(f).toVar();
    const fr = f.sub(base).toVar();
    const alive = float(0).toVar();
    const gone = float(0).toVar();
    const crease = float(0).toVar();
    for (let k = 0; k < 8; k++) {
      const ox = k & 1, oy = (k >> 1) & 1, oz = (k >> 2) & 1;
      const t = cell(base.add(vec3(ox, oy, oz)));
      const wx = ox ? fr.x : fr.x.oneMinus();
      const wy = oy ? fr.y : fr.y.oneMinus();
      const wz = oz ? fr.z : fr.z.oneMinus();
      const w = wx.mul(wy).mul(wz);
      alive.addAssign(w.mul(t.w.greaterThan(0.75).select(1.0, 0.0)));
      gone.addAssign(w.mul(t.w.lessThan(0.25).select(1.0, 0.0)));
      crease.addAssign(w.mul(fract(max(t.w.sub(1), 0))));
    }
    const any = alive.add(gone).greaterThan(1e-4);
    // Poszarpany brzeg dziury: ten sam szum co brzeg rany skóry sprite'a (± ~⅓ komórki).
    const edge = alive.sub(gone).add(dmg.edgeNoise().mul(2.0));
    return { any, edge, crease, pout: null };
  };
  const edgeStateWounds = () => {
    const f = vLat;
    const base = floor(f).toVar();
    const fr = f.sub(base).toVar();
    const alive = float(0).toVar();
    const full = float(0).toVar();
    const part = float(0).toVar();
    const loS = float(0).toVar();
    const hiS = float(0).toVar();
    const crease = float(0).toVar();
    const z = vRestZ;
    for (let k = 0; k < 8; k++) {
      const ox = k & 1, oy = (k >> 1) & 1, oz = (k >> 2) & 1;
      const t = cell(base.add(vec3(ox, oy, oz)));
      const wx = ox ? fr.x : fr.x.oneMinus();
      const wy = oy ? fr.y : fr.y.oneMinus();
      const wz = oz ? fr.z : fr.z.oneMinus();
      const w = wx.mul(wy).mul(wz);
      // RANA OD BRONI JAKO KULA (2026-12-08): martwa komórka z zakresem wysokości (x — dół, y — góra rany w z ciała,
      // z = 1 — zakres jest). Zakres ROGÓW interpolowany (waga dwuliniowa wśród rogów-ran) — jeden test wysokości na piksel:
      // osobny próg na róg dawał brzeg krateru w tarasach po komórkach (2026-12-09, zrzuty z gry).
      const dead = t.w.lessThan(0.25).select(1.0, 0.0);
      const isPart = dead.mul(t.z.greaterThan(0.5).select(1.0, 0.0));
      alive.addAssign(w.mul(t.w.greaterThan(0.75).select(1.0, 0.0)));
      full.addAssign(w.mul(dead.sub(isPart)));
      part.addAssign(w.mul(isPart));
      loS.addAssign(w.mul(isPart).mul(t.x));
      hiS.addAssign(w.mul(isPart).mul(t.y));
      crease.addAssign(w.mul(fract(max(t.w.sub(1), 0))));
    }
    const pw = max(part, 1e-4);
    const inside = smoothstep(-WOUND_Z_SOFT, WOUND_Z_SOFT, min(z.sub(loS.div(pw)), hiS.div(pw).sub(z)));
    const pout = part.mul(inside.oneMinus());
    const gone = full.add(part.mul(inside));
    const any = alive.add(full).add(part).greaterThan(1e-4);
    // Poszarpany brzeg dziury: ten sam szum co brzeg rany skóry sprite'a (± ~⅓ komórki).
    const edge = alive.add(pout).sub(gone).add(dmg.edgeNoise().mul(2.0));
    return { any, edge, crease, pout };
  };
  const edgeState = W ? edgeStateWounds : edgeStateOld;
  dmg.edgeState = edgeState;
  dmg.uOn = uOn;
  if (interior) interiorLook(mat, vLat, vRestZ, interior);
  // Otwarty luk ładowni (fregata zwiadu Atlasa): pryzmat w uv skóry (= uv sprite'a) wycięty na całej wysokości.
  const uBay = uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => object?.userData?.bayCut || _bayOff);
  // zawieranie wnętrza w pełnym modelu: tekstura per materiał (`material.uniforms.hullBox` — klon wnętrza na model),
  // prostokąt mapy i skala z obiektu (`userData.boxRect`, `boxK`); bez mapy — zastępcza „zawsze w środku”
  const uBoxRect = uniform(new THREE.Vector4(0, 0, 1, 1)).onObjectUpdate(({ object }) => object?.userData?.boxRect || _boxRect0);
  const uBoxK = uniform(1).onObjectUpdate(({ object }) => Number(object?.userData?.boxK) || 1);
  if (!_boxFallback) _boxFallback = hullContainTexture(null);
  const boxTex = interior ? teksturaObiektu('hullBox', _boxFallback.texture, vec2(0)) : null;
  mat.maskNode = Fn(() => {
    const { any, edge } = edgeState();
    const vis = select(any, edge.greaterThanEqual(0.0), vVis.greaterThan(0.5));
    const uvB = dmg.woundUv();
    const inBay = uBay.z.greaterThan(uBay.x).and(uvB.x.greaterThan(uBay.x)).and(uvB.x.lessThan(uBay.z))
      .and(uvB.y.greaterThan(uBay.y)).and(uvB.y.lessThan(uBay.w));
    const base = uOn.lessThan(0.5).or(vis).and(inBay.not());
    if (!interior) return base;
    // WNĘTRZE TYLKO PRZEZ DZIURĘ (2026-12-09): piksel tylnej ściany rysuje się tylko w objętości PEŁNEGO modelu — mapa
    // pokładu i dna z rzutu z góry (RG: góra, dół w j. modelu; poza obrysem góra < dół), z zapasem `contain` j.
    const q = vInRest.div(max(uBoxK, 1e-4));
    const hb = boxTex.sample(q.xy.sub(uBoxRect.xy).mul(uBoxRect.zw));
    const inside = q.z.lessThan(hb.r.sub(HULL_INTERIOR_LOOK.contain)).and(q.z.greaterThan(hb.g.add(HULL_INTERIOR_LOOK.contain)));
    return base.and(inside);
  })();
  applyHullSkinDamage(mat, vLat, dmg);
  mat.userData.hullSkin3D = true;
  return mat;
}

// ---------------------------------------------------------------------------
// WNĘTRZE RAN, wariant „ciemne” (2026-12-08; zgłoszenie użytkownika: przez dziurę widać kosmos i pustą skorupę z płytami
// na kilku poziomach): TYLNE ściany poszycia okrętu z ranami rysowane tym samym grafem skóry (FFD, maska dziury, mapa
// ran — osmalenie i żar przy świeżym brzegu) ciemnym materiałem bez światła i bez odbić nieba — przez dziurę widać
// osmaloną komorę: wewnętrzną stronę przeciwległej burty, pokładu i dna. Materiał nieoświetlany (MeshBasicNodeMaterial):
// tylne ściany zwykle przegrywają głębią z przodem, a głębia pisana w shaderze wyłącza wczesny test głębi — tani shader.
// Głębia warstwy z odsunięciem (applyModelSlabDepth `bias` — kopia tyłem płyty otwartej przegrywa z przodem). Lekki
// ciepły odcień przy zasilaniu (oświetlenie awaryjne wnętrz) — `interior.power` (węzeł 0..1). Siatka: shipModels3DGame.js
// (syncInterior — tylko kadłuby z zabitymi komórkami).
// ---------------------------------------------------------------------------
export const HULL_INTERIOR_LOOK = Object.freeze({ base: [0.030, 0.028, 0.026], lit: [0.060, 0.045, 0.032], deck: 24, shrink: 4, contain: 0.75 });
const _boxRect0 = new THREE.Vector4(0, 0, 1, 1);
let _boxFallback = null;
/**
 * Mapa zawierania pełnego modelu dla wnętrza ran: RG16F (R — pokład, G — dno w j. modelu z mapy wysokości rzutu z góry
 * `hm` — shipGlb.js heightMap { top, bot, W, H, x0, y0, cell }), poza obrysem R = −1000, G = 1000 (piksel odrzucony),
 * filtr najbliższy. Bez mapy (`hm` null) — 1 × 1 „zawsze w środku”. Zwraca { texture, rect: (x0 − ½ k, y0 − ½ k, 1 / (W·k),
 * 1 / (H·k)) }.
 */
export function hullContainTexture(hm) {
  const ok = hm && hm.top && hm.bot && hm.W > 0 && hm.H > 0;
  const W = ok ? hm.W : 1, H = ok ? hm.H : 1, n = W * H;
  const data = new Uint16Array(n * 2);
  for (let i = 0; i < n; i++) {
    const t = ok ? hm.top[i] : 1e4, b = ok ? hm.bot[i] : -1e4;
    const good = Number.isFinite(t) && Number.isFinite(b) && t > b;
    data[i * 2] = THREE.DataUtils.toHalfFloat(good ? t : -1000);
    data[i * 2 + 1] = THREE.DataUtils.toHalfFloat(good ? b : 1000);
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.name = ok ? 'okręt 3D: mapa zawierania wnętrza' : 'okręt 3D: mapa zawierania (zastępcza)';
  tex.needsUpdate = true;
  const rect = ok ? new THREE.Vector4(hm.x0 - 0.5 * hm.cell, hm.y0 - 0.5 * hm.cell, 1 / (hm.W * hm.cell), 1 / (hm.H * hm.cell)) : new THREE.Vector4(0, 0, 1, 1);
  return { texture: tex, rect };
}
function interiorLook(mat, vLat, vRestZ, o) {
  const L = HULL_INTERIOR_LOOK;
  const power = o && o.power && o.power.isNode ? o.power : float(0);
  // płyty wnętrza z haszu komórki i pokładu (bez tekstur) — jaśniejsza krawędź stropu co `deck` j.
  const plate = hash(floor(vLat.x.mul(0.5)).add(floor(vLat.y.mul(0.5)).mul(17.0)).add(floor(vRestZ.div(L.deck)).mul(31.0))).mul(0.5).add(0.75);
  const deck = smoothstep(0.88, 0.98, fract(vRestZ.div(L.deck))).mul(0.6).add(1.0);
  const tint = mix(vec3(L.base[0], L.base[1], L.base[2]), vec3(L.lit[0], L.lit[1], L.lit[2]), clamp(power, 0.0, 1.0));
  mat.colorNode = tint.mul(plate).mul(deck);
  mat.emissiveNode = null;
}

/**
 * Materiał wnętrza ran (tylne ściany poszycia): graf skóry na MeshBasicNodeMaterial, strona tylna, bez odbić nieba.
 * `power` — węzeł 0..1 (zasilanie okrętu: oświetlenie awaryjne wnętrz). Głębię warstwy dokłada wołający
 * (applyModelSlabDepth z odsunięciem).
 */
export function makeHullInteriorMaterial({ power = null } = {}) {
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.name = 'wnętrze ran okrętu 3D';
  mat.side = THREE.BackSide;
  return makeHullSkinMaterial(mat, { interior: { power } });
}

// ---------------------------------------------------------------------------
// Mapa ran (src/3d/hullDamageMap.js) na modelu: ten sam slot rodu i ten sam uv skóry sprite'a co skóra
// belek — uv z położenia w kratownicy (vLat, spoczynek: rana jedzie z odkształceniem) na CAŁEJ bryle
// (pokład i burty nad komórką). Osmalenie i lej → albedo, żar (skala ciała czarnego) i poświata jonowa →
// emisja; wzory i szum poszarpanego brzegu jak hullWoundSurface (hullDamageMap.tsl.js), bez przestrzelin
// małego kalibru (dziury robi maska węzłów). Model świeci głównie odbiciem mapy otoczenia (PBR — odbicie
// dielektryka nie zależy od koloru), więc osmalenie i lej gaszą też światło pośrednie (aoNode) i połysk
// (roughnessNode) — samo albedo prawie nie ciemniało. Per obiekt: userData.dmgSlot (base, w, h, on)
// i dmgWorld (w, h slotu w j. świata) z HullDamageMap.bind, userData.dmgUv (pitch / srcWidth, pitch /
// srcHeight, ny, 0).
// ---------------------------------------------------------------------------
const _slotOff = new THREE.Vector4(0, 1, 1, 0);
const _bayOff = new THREE.Vector4(0, 0, 0, 0);
const _uvOne = new THREE.Vector4(1, 1, 0, 0);
const _worldOne = new THREE.Vector2(1, 1);

// Wejścia mapy ran wspólne dla maski i koloru: uniformy obiektu, uv skóry, szum brzegu.
function damageInputs(vLat) {
  const uSlot = uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => object?.userData?.dmgSlot || _slotOff);
  const uUv = uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => object?.userData?.dmgUv || _uvOne);
  const uWorld = uniform(new THREE.Vector2()).onObjectUpdate(({ object }) => object?.userData?.dmgWorld || _worldOne);
  const noise = fxNoise.tile2D();
  // uv skóry (hullBodies.writeSpriteUv): u = cx·pitch/W, v = (ny − cy)·pitch/H, c = aLat + ½ (komórki od latticeMin)
  const woundUv = () => vec2(vLat.x.add(0.5).mul(uUv.x), uUv.z.sub(vLat.y.add(0.5)).mul(uUv.y));
  // szum poszarpanego brzegu dema (skale w j. świata kadłuba): { jag, nz, n2 }
  const edge = (uvW) => {
    const n1 = texture(noise, uvW.mul(uWorld.div(170.0))).r;
    const n2 = texture(noise, uvW.mul(uWorld.div(55.0))).b.toVar();
    const n3 = texture(noise, uvW.mul(uWorld.div(22.0))).g;
    const jag = n1.mul(0.65).add(n2.mul(0.35)).sub(0.5).toVar();
    const nz = jag.mul(0.62).add(n3.sub(0.5).mul(0.18)).toVar();
    return { jag, nz, n2 };
  };
  return { uSlot, uUv, uWorld, noise, woundUv, edge, edgeNoise: () => edge(woundUv()).nz };
}

// ---------------------------------------------------------------------------
// Ścianki przekroju w dziurach (kamery 3D — z góry stoją bokiem): pionowe prostokąty na krawędziach
// żywa ↔ zniszczona komórka kratownicy, od dna do pokładu modelu (geometria: shipModels3DGame.syncCutWalls).
// Ciemna blacha z liniami pokładów i wręgami, osmalenie i żar z tej samej mapy ran co skóra (uv skóry z aLat).
// ---------------------------------------------------------------------------
export function makeHullCutMaterial() {
  const mat = new THREE.MeshStandardNodeMaterial();
  mat.name = 'przekrój kadłuba 3D';
  const aLat = attribute('aLat', 'vec3');
  const dmg = damageInputs(aLat);
  const pool = hullDamagePool().ro;
  const wound = () => {
    const uvW = dmg.woundUv().toVar();
    const D = sampleHullDamage(pool, dmg.uSlot, uvW);
    const scorch = clamp(D.scorch.add(dmg.edge(uvW).jag.mul(0.35)), 0.0, 1.0).mul(dmg.uSlot.w).toVar();
    return { D, scorch };
  };
  // pokłady co 24 j. (jasna krawędź stropu) i wręgi co 2 komórki (aLat.x / y), płyty z haszu komórki
  const z = positionLocal.z;
  const deck = smoothstep(0.86, 0.97, fract(z.div(24.0)));
  const rib = smoothstep(0.9, 0.98, fract(aLat.x.add(aLat.y).mul(0.5)));
  const plate = hash(floor(aLat.x.add(aLat.y.mul(7.0))).add(floor(z.div(24.0)).mul(13.0))).mul(0.35).add(0.8);
  const base = vec3(0.075, 0.08, 0.09).mul(plate).add(vec3(0.16, 0.16, 0.17).mul(max(deck, rib.mul(0.6))));
  mat.colorNode = Fn(() => {
    const W = wound();
    return base.mul(mix(vec3(1.0), vec3(0.25, 0.2, 0.17), W.scorch));
  })();
  mat.emissiveNode = Fn(() => {
    const W = wound();
    const t = W.D.heat.mul(W.scorch.mul(0.8).add(0.6)).toVar();
    const heatCol = vec3(1.0, 0.18, 0.02).mul(smoothstep(0.02, 0.5, t).mul(1.3))
      .add(vec3(1.0, 0.5, 0.1).mul(smoothstep(0.35, 1.4, t).mul(2.4)))
      .add(vec3(1.0, 0.92, 0.78).mul(smoothstep(1.2, 3.2, t).mul(5.0)));
    return heatCol.mul(dmg.uSlot.w);
  })();
  mat.roughnessNode = float(0.82);
  mat.metalnessNode = float(0.55);
  return mat;
}

// ---------------------------------------------------------------------------
// ŚCIANY PRZEKROJU RAN (2026-12-08, „wnętrze ran” — warianty „ciemne” i „przekrój”; geometria: hullCutWalls.js, siatka:
// shipModels3DGame.js syncSectionWalls). Ściana stoi na konturze pola komórek (ten sam brzeg co maska skóry), jedzie po
// polu przesunięć węzłów jak skóra (FFD z rogów żywych — wgniecenia), a w wierzchołku przesuwa się wzdłuż normalnej:
//   • o szum poszarpania maski (2·szum / |∇f| komórki — `aCut.y`), więc górna krawędź ściany spotyka brzeg dziury w poszyciu;
//   • o poszarpanie zależne od wysokości (`aCut.x` — profil 0 przy powierzchni kadłuba, 1 w głębi): kratownica i systemy
//     wystają w dziurę dalej niż pancerz (HULL_SECTION_LOOK.jag).
// Cieniowanie: wariant „przekrój” — wypieczone wnętrze modelu (tekstura 3D per model w `material.uniforms.interiorVol`,
// skrypt scripts/statki-wnetrze-gry.mjs; kanały R pancerz, G kratownica, B systemy, A świecenie) w punkcie SPOCZYNKOWYM
// modelu (`userData.vol`: róg siatki, odwrotność rozmiaru, skala kadłuba, `on`); bez pliku wnętrza (albo wariant
// „ciemne”) — ciemna blacha z liniami pokładów jak dawne ścianki przekroju. Osmalenie i żar świeżej rany — mapa ran
// (uv skóry z położenia w kratownicy). Świecenie wnętrza (A) × `power` (zasilanie okrętu).
// ---------------------------------------------------------------------------
// Barwy przekroju (2026-12-09, po zrzutach z gry: brązowe systemy wyglądały jak karton — pas burty Bellatora jest w warstwie
// `systemy__`): systemy ciemny grafit z odcieniem miedzi, kratownica stal ciemna, pancerz jasna stal cięta; próg obecności
// szerszy (brzeg bloków wokseli 5 j. mniej schodkowy przy filtrze liniowym).
export const HULL_SECTION_LOOK = Object.freeze({
  armor: [0.40, 0.41, 0.43], frame: [0.17, 0.18, 0.20], systems: [0.115, 0.105, 0.095], void: [0.010, 0.0095, 0.009],
  glow: [1.0, 0.72, 0.42], glowGain: 2.6, jagBase: 0.08, jag: 0.42, edge: [0.22, 0.72]
});
let _volFallback = null;
export function makeHullSectionMaterial({ power = null } = {}) {
  ensureField();
  const F = _node;
  const L = HULL_SECTION_LOOK;
  const mat = new THREE.MeshStandardNodeMaterial();
  mat.name = 'przekrój ran okrętu 3D';
  const skinOf = (o) => o?.userData?.skin3D || null;
  const volOf = (o) => o?.userData?.vol || null;
  const uOn = uniform(0).onObjectUpdate(({ object }) => (skinOf(object)?.on ? 1 : 0));
  const uOffset = uniform(0).onObjectUpdate(({ object }) => skinOf(object)?.offset || 0);
  const uCs = uniform(15).onObjectUpdate(({ object }) => skinOf(object)?.cs || 15);
  const uCmin = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => skinOf(object)?.cmin || _zero3);
  const uCdim = uniform(new THREE.Vector3(1, 1, 1)).onObjectUpdate(({ object }) => skinOf(object)?.cdim || _one3);
  const uOffV = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => skinOf(object)?.off || _zero3);
  const uVolOn = uniform(0).onObjectUpdate(({ object }) => (volOf(object)?.on ? 1 : 0));
  const uVolO = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => volOf(object)?.o || _zero3);
  const uVolInv = uniform(new THREE.Vector3(1, 1, 1)).onObjectUpdate(({ object }) => volOf(object)?.inv || _one3);
  const uK = uniform(1).onObjectUpdate(({ object }) => volOf(object)?.k || 1);
  const uDef = uniform(0).onObjectUpdate(({ object }) => Number(object?.userData?.deform) || 0);
  const cell = (c) => {
    const l = c.sub(uCmin);
    const inside = l.x.greaterThanEqual(0).and(l.y.greaterThanEqual(0)).and(l.z.greaterThanEqual(0))
      .and(l.x.lessThan(uCdim.x)).and(l.y.lessThan(uCdim.y)).and(l.z.lessThan(uCdim.z));
    const idx = uOffset.add(l.x).add(l.y.mul(uCdim.x)).add(l.z.mul(uCdim.x).mul(uCdim.y));
    const v = F.element(int(select(inside, idx, float(0))));
    return select(inside, v, vec4(0, 0, 0, 0));
  };
  const vQ = varyingProperty('vec3', 'vHullCutQ');
  const vLatW = varyingProperty('vec3', 'vHullCutLat');
  const vProf = varyingProperty('float', 'vHullCutProf');
  const vKind = varyingProperty('float', 'vHullCutKind');
  const aLat = attribute('aLat', 'vec3');
  const aCut = attribute('aCut', 'vec4');
  // wejścia mapy ran na położeniu w kratownicy z wierzchołka (uv skóry, szum brzegu)
  const dmgV = damageInputs(aLat);
  const dmg = damageInputs(vLatW);
  mat.positionNode = Fn(() => {
    const base = floor(aLat).toVar();
    const fr = aLat.sub(base).toVar();
    const disp = vec3(0).toVar();
    const wsum = float(0).toVar();
    for (let k = 0; k < 4; k++) {
      const ox = k & 1, oy = (k >> 1) & 1;
      const t = cell(base.add(vec3(ox, oy, 0)));
      const w = (ox ? fr.x : fr.x.oneMinus()).mul(oy ? fr.y : fr.y.oneMinus()).mul(t.w.greaterThan(0.75).select(1.0, 0.0));
      disp.addAssign(t.xyz.mul(w));
      wsum.addAssign(w);
    }
    const d = select(wsum.greaterThan(1e-4), disp.div(max(wsum, 1e-4)), vec3(0));
    // szum poszarpania maski w wierzchołku (poziom 0 — etap wierzchołków) i poszarpanie zależne od wysokości
    const uvW = dmgV.woundUv().toVar();
    const n1 = texture(dmgV.noise, uvW.mul(dmgV.uWorld.div(170.0))).level(0).r;
    const n2 = texture(dmgV.noise, uvW.mul(dmgV.uWorld.div(55.0))).level(0).b;
    const n3 = texture(dmgV.noise, uvW.mul(dmgV.uWorld.div(22.0))).level(0).g;
    const nz = n1.mul(0.65).add(n2.mul(0.35)).sub(0.5).mul(0.62).add(n3.sub(0.5).mul(0.18));
    const pz = attribute('position', 'vec3').z;
    const nj = texture(dmgV.noise, uvW.mul(dmgV.uWorld.div(31.0)).add(vec2(pz.mul(0.021), pz.mul(0.013)))).level(0).r;
    const wall = aCut.y.greaterThan(0.01).select(1.0, 0.0);
    const shift = nz.mul(2.0).div(max(aCut.y, 0.5)).add(aCut.x.mul(nj.mul(L.jag).add(L.jagBase))).mul(wall).toVar();
    const nrm = attribute('normal', 'vec3');
    const off = vec3(nrm.x.mul(shift).mul(uCs), nrm.y.mul(shift).mul(uCs), 0.0);
    const rest = attribute('position', 'vec3').add(off);
    vQ.assign(rest.div(max(uK, 1e-4)));
    vLatW.assign(aLat.add(vec3(nrm.x.mul(shift), nrm.y.mul(shift), 0.0)));
    vProf.assign(aCut.x);
    vKind.assign(aCut.z);
    // krok D: to samo wybrzuszenie od ścisku co skóra (górna i dolna krawędź ściany jadą z poszyciem)
    const on = select(uOn.greaterThan(0.5), 1.0, 0.0);
    const DF = woundDepthDeform(cell, aLat, rest, attribute('normal', 'vec3'), uCs, uDef.mul(on), { petals: false });
    return uOffV.add(rest).add(d.mul(on)).add(DF.off);
  })();
  const pool = hullDamagePool().ro;
  // ŻAR I OSMALENIE PRZEKROJU (2026-12-09, zrzuty ostrzału po kraterze od pokładu: ściana pod raną świeciła płaskim
  // pomarańczowym prostokątem w pionowe pasy — mapa ran i szum brzegu zależą tylko od położenia w poziomie, więc na pionowej
  // ścianie dawały wzór stały w pionie). Nieregularność z szumu 3D w układzie SPOCZYNKOWYM modelu (`vQ`, jak brud pancerza),
  // żar tylko w pasie przy krawędzi rany (profil `vProf`: 0 przy powierzchni kadłuba, 1 na głębokości warstwy pancerza
  // ~12 j.), z zanikiem w dół i w głąb; reszta ściany ciemna (wypiek / grafit). Jasność bez białego członu (pod „białą plamą”).
  const noiseS = () => {
    const n1 = szum3(vQ.mul(0.22));                          // ~5 j.
    const n2 = szum3(vQ.mul(0.07).add(vec3(5.3, 1.7, 9.1))); // ~15 j.
    return { n1, n2 };
  };
  const wound = () => {
    const uvW = dmg.woundUv().toVar();
    const D = sampleHullDamage(pool, dmg.uSlot, uvW);
    const N = noiseS();
    const scorch = clamp(D.scorch.add(N.n2.mul(0.25)).add(N.n1.mul(0.12)), 0.0, 1.0).mul(dmg.uSlot.w).toVar();
    return { D, scorch, N };
  };
  if (!_volFallback) _volFallback = teksturaZastepcza3D();
  const volNode = teksturaObiektu3D('interiorVol', _volFallback, vQ.sub(uVolO).mul(uVolInv));
  const vol = () => volNode;
  // udział klas w punkcie. OSTRE GRANICE (2026-12-09, zrzuty: przekrój czytał się jak rozmyta plama): próg 0,5 kanału
  // z szerokością jednego piksela ekranu (pochodna — fwidth liczone bez gałęzi, pułapka 15) zamiast pasma progu na
  // liniowo filtrowanej próbce — granice pokładów i grodzi ostre przy każdym zbliżeniu, bez schodków po pikselach.
  const sharp = (x) => { const fw = max(fwidth(x), 0.002); return smoothstep(fw.negate().add(0.5), fw.add(0.5), x); };
  const classes = () => {
    const c = vol();
    const armor = sharp(c.r).mul(uVolOn);
    const frame = sharp(c.g).mul(uVolOn);
    const sys = sharp(c.b).mul(uVolOn);
    const glow = smoothstep(0.3, 0.75, c.a).mul(uVolOn);
    // linia cięcia: jasny brzeg metalu przy pustce (pół piksela po stronie metalu)
    const solidRaw = max(max(c.r, c.g), c.b);
    const fw = max(fwidth(solidRaw), 0.002);
    const rim = float(1.0).sub(smoothstep(0.0, fw.mul(2.5), abs(solidRaw.sub(0.5)))).mul(uVolOn);
    return { armor, frame, sys, glow, solid: max(max(armor, frame), sys), rim };
  };
  // dawny wygląd ścianki (wariant „ciemne” i model bez pliku wnętrza): blacha, pokłady co 24 j., wręgi co 2 komórki
  const zb = vQ.z.mul(uK);
  const darkLook = () => {
    const deck = smoothstep(0.86, 0.97, fract(zb.div(24.0)));
    const rib = smoothstep(0.9, 0.98, fract(vLatW.x.add(vLatW.y).mul(0.5)));
    const plate = hash(floor(vLatW.x.add(vLatW.y.mul(7.0))).add(floor(zb.div(24.0)).mul(13.0))).mul(0.35).add(0.8);
    return vec3(0.075, 0.08, 0.09).mul(plate).add(vec3(0.16, 0.16, 0.17).mul(max(deck, rib.mul(0.6))));
  };
  mat.colorNode = Fn(() => {
    const W = wound();
    const C = classes();
    const grain = hash(floor(vQ.mul(0.5)).dot(vec3(1.0, 57.0, 113.0))).mul(0.18).add(0.91);
    // drobny wzór ciętego metalu: szwy płyt pancerza co ~6 j. w pionie, żebra kratownicy co ~⅔ komórki wzdłuż ściany,
    // rury systemów (pierścienie co ~4 j.), w pustce głębia (ciemniej ku środkowi wysokości kadłuba)
    const along = vLatW.x.add(vLatW.y);
    const seam = smoothstep(0.9, 0.97, fract(vQ.z.mul(uK).div(6.0))).mul(0.35);
    const ribF = fract(along.mul(1.5));
    const rib = smoothstep(0.8, 0.9, ribF).sub(smoothstep(0.92, 0.99, ribF)).mul(0.5);
    const pipeP = vec2(fract(along.mul(3.7)), fract(vQ.z.mul(uK).div(4.0))).sub(0.5);
    const pipe = float(1.0).sub(smoothstep(0.24, 0.32, length(pipeP))).mul(smoothstep(0.12, 0.2, length(pipeP)));
    const sec = vec3(L.void[0], L.void[1], L.void[2]).mul(vProf.mul(-0.6).add(1.2)).toVar();
    sec.assign(mix(sec, vec3(L.systems[0], L.systems[1], L.systems[2]).mul(grain).add(vec3(0.16, 0.08, 0.04).mul(pipe)), C.sys));
    sec.assign(mix(sec, vec3(L.frame[0], L.frame[1], L.frame[2]).mul(grain).mul(rib.add(1.0)), C.frame));
    sec.assign(mix(sec, vec3(L.armor[0], L.armor[1], L.armor[2]).mul(grain).mul(float(1.0).sub(seam)), C.armor));
    sec.addAssign(vec3(0.22, 0.22, 0.23).mul(C.rim));
    const col = mix(darkLook(), sec, uVolOn);
    // przekrój to świeżo rozerwany metal: osmalenie mapy ran (rzaz tnie przez cały pas) słabiej niż na poszyciu — pełne
    // osmalenie zaciemniało cały przekrój po cięciu do jednolitej szarości (zrzuty 2026-12-09)
    return col.mul(mix(vec3(1.0), vec3(0.25, 0.2, 0.17), W.scorch.mul(mix(float(1.0), float(0.4), uVolOn))));
  })();
  mat.roughnessNode = Fn(() => {
    const C = classes();
    return mix(float(0.82), mix(float(0.95), float(0.5), C.solid), uVolOn);
  })();
  mat.metalnessNode = Fn(() => {
    const C = classes();
    return mix(float(0.55), mix(float(0.1), float(0.8), C.solid), uVolOn);
  })();
  mat.emissiveNode = Fn(() => {
    const W = wound();
    const C = classes();
    // żar świeżej rany tylko przy krawędzi (pas ~jednej komórki od powierzchni kadłuba, zanik w dół i w głąb), poszarpany
    // szumem 3D — bez wzoru stałego w pionie; reszta ściany ciemna
    const band = float(1.0).sub(smoothstep(0.0, 0.85, vProf.add(W.N.n1.mul(0.18)).add(W.N.n2.mul(0.22))));
    const t = W.D.heat.mul(band.mul(band)).mul(W.N.n1.mul(0.35).add(W.N.n2.mul(0.25)).add(0.85)).toVar();
    const heatCol = vec3(1.0, 0.16, 0.02).mul(smoothstep(0.05, 0.6, t).mul(1.1))
      .add(vec3(1.0, 0.42, 0.08).mul(smoothstep(0.5, 1.6, t).mul(1.1)));
    const on = power && power.isNode ? clamp(power, 0.0, 1.0) : float(1.0);
    const glow = vec3(L.glow[0], L.glow[1], L.glow[2]).mul(C.glow.mul(L.glowGain).mul(on));
    return heatCol.mul(dmg.uSlot.w).add(glow);
  })();
  void vKind;
  mat.userData.hullSection3D = true;
  return mat;
}

function applyHullSkinDamage(mat, vLat, dmg) {
  const { uSlot, woundUv, edge } = dmg;
  const pool = hullDamagePool().ro;
  const wound = () => {
    const uvW = woundUv().toVar();
    const D = sampleHullDamage(pool, uSlot, uvW);
    // poszarpany brzeg: szum dema w j. świata kadłuba (jak skóra sprite'a)
    const { jag, nz, n2 } = edge(uvW);
    const holeF = D.rim.add(nz).toVar();
    const lej = smoothstep(0.52, 0.6, holeF).toVar();
    const hole = lej.mul(D.crater).toVar();
    const rim = smoothstep(0.18, 0.5, holeF).mul(float(1.0).sub(lej)).toVar();
    const scorch = clamp(D.scorch.add(jag.mul(0.35)), 0.0, 1.0).mul(uSlot.w).toVar();
    // Rozdarcie brzegu (jak hullTearFray skóry sprite'a): ciemny pas ~⅓ komórki przy brzegu dziury,
    // niezależnie od mapy ran (dziury po zderzeniach i rozpadzie też).
    const es = dmg.edgeState();
    const tear = select(es.any.and(dmg.uOn.greaterThan(0.5)), smoothstep(0.75, 0.0, es.edge), float(0.0)).toVar();
    // poza zakresem rany-kuli (pancerz nad i pod kraterem) — osmalona blacha, nie dno leja
    return { D, lej, hole: es.pout ? hole.mul(uSlot.w).mul(es.pout.oneMinus()) : hole.mul(uSlot.w), rim, scorch, n2, tear, crease: es.crease.mul(dmg.uOn) };
  };
  const baseColor = mat.colorNode;
  const baseEmissive = mat.emissiveNode;
  const baseRough = mat.roughnessNode;
  const baseAo = mat.aoNode;
  mat.colorNode = Fn(() => {
    const W = wound();
    const burnt = mix(vec3(1.0), vec3(0.10, 0.085, 0.075), max(W.scorch, W.tear.mul(0.9)))
      .mul(float(1.0).sub(W.hole.mul(0.92)));
    return baseColor.mul(burnt).mul(W.crease.mul(-0.32).add(1));
  })();
  // światło pośrednie (mapa otoczenia) — osmalona blacha i lej go nie odbijają
  // (AO bryły modelu — aShade, createShipMaterial — mnoży się z ranami)
  mat.aoNode = Fn(() => {
    const W = wound();
    const a = float(1.0).sub(max(W.scorch, W.tear).mul(0.85)).mul(float(1.0).sub(W.hole.mul(0.95)));
    return baseAo ? a.mul(baseAo) : a;
  })();
  if (baseRough) {
    mat.roughnessNode = Fn(() => {
      const W = wound();
      return mix(baseRough, float(1.0), W.scorch.mul(0.8));
    })();
  }
  mat.emissiveNode = Fn(() => {
    const W = wound();
    const t = W.D.heat.mul(W.rim.mul(2.2).add(W.scorch.mul(0.6)).add(0.25)).mul(float(1.0).sub(W.lej)).toVar();
    const heatCol = vec3(1.0, 0.18, 0.02).mul(smoothstep(0.02, 0.5, t).mul(1.3))
      .add(vec3(1.0, 0.5, 0.1).mul(smoothstep(0.35, 1.4, t).mul(2.4)))
      .add(vec3(1.0, 0.92, 0.78).mul(smoothstep(1.2, 3.2, t).mul(7.0)));
    const flick = sin(time.mul(9.0).add(W.n2.mul(31.0))).mul(0.12).add(0.88);
    const ion = vec3(0.35, 1.25, 2.9).mul(W.D.ion.mul(0.9));
    const glow = heatCol.mul(flick).add(ion).mul(uSlot.w);
    return baseEmissive ? baseEmissive.add(glow) : glow;
  })();
}

const _zero3 = new THREE.Vector3();
const _one3 = new THREE.Vector3(1, 1, 1);
const _wz = new Float64Array(2);

// ---------------------------------------------------------------------------
// Slot ciała: przydział, zapis pola z węzłów, zwolnienie
// ---------------------------------------------------------------------------

/**
 * Stan skóry kadłuba (hull z HullBodies — statek albo wrak): slot pola i kopia ostatnio zapisanych
 * wartości. `occ` — komórki pierwotnej konstrukcji (hullSkinLattice). Zwraca skin3D (obiekt dla
 * userData siatki) albo null (brak miejsca w polu).
 */
export function ensureHullSkinSlot(hull, occ) {
  ensureField();
  const body = hull.body;
  let st = hull.__skin3D;
  if (st && st.body === body) return st;
  if (st) releaseHullSkinSlot(hull);
  // Pudło komórek: statek — cała pierwotna konstrukcja (`occ`; zniszczone węzły odrastają — HullBodies.regrowCell /
  // restoreHull — w każdej jej komórce, także poza pudłem żywych węzłów z chwili przydziału), wrak — tylko jego
  // kawałek pierwotnej kratownicy (żywe węzły ciała).
  const s = body.nodeStore;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  const sxy = body.dims.x * body.dims.y;
  if (!hull.isFragment && occ && occ.length === sxy) {
    const W = body.dims.x;
    for (let c = 0; c < occ.length; c++) {
      if (!occ[c]) continue;
      const ix = c % W, iy = (c - ix) / W;
      if (ix < x0) x0 = ix; if (ix > x1) x1 = ix;
      if (iy < y0) y0 = iy; if (iy > y1) y1 = iy;
    }
    if (x1 >= x0) { z0 = 0; z1 = 0; }
  } else if (!hull.isFragment && occ && body.dims.z > 1 && occ.length === sxy * body.dims.z) {
    // bryła 3D (hullSkinLattice3D): pudło całej pierwotnej konstrukcji
    const W = body.dims.x;
    for (let c = 0; c < occ.length; c++) {
      if (!occ[c]) continue;
      const iz = (c / sxy) | 0, rem = c - iz * sxy, iy = (rem / W) | 0, ix = rem - iy * W;
      if (ix < x0) x0 = ix; if (ix > x1) x1 = ix;
      if (iy < y0) y0 = iy; if (iy > y1) y1 = iy;
      if (iz < z0) z0 = iz; if (iz > z1) z1 = iz;
    }
  }
  if (!(x1 >= x0)) {
    for (let i = 0; i < s.count; i++) {
      if (!s.active[i]) continue;
      const ix = s.ix[i], iy = s.iy[i], iz = s.iz[i];
      if (ix < x0) x0 = ix; if (ix > x1) x1 = ix;
      if (iy < y0) y0 = iy; if (iy > y1) y1 = iy;
      if (iz < z0) z0 = iz; if (iz > z1) z1 = iz;
    }
  }
  if (!(x1 >= x0)) return null;
  // margines 1 komórki (rogi FFD przy brzegu kawałka)
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); z0 = Math.max(0, z0 - 1);
  x1 = Math.min(body.dims.x - 1, x1 + 1); y1 = Math.min(body.dims.y - 1, y1 + 1); z1 = Math.min(body.dims.z - 1, z1 + 1);
  const cdx = x1 - x0 + 1, cdy = y1 - y0 + 1, cdz = z1 - z0 + 1;
  const n = cdx * cdy * cdz;
  const offset = allocCells(n);
  if (offset < 0) return null;
  st = {
    body, offset, count: n,
    cmin: new THREE.Vector3(x0, y0, z0),
    cdim: new THREE.Vector3(cdx, cdy, cdz),
    off: new THREE.Vector3(),
    cs: body.cellSize,
    on: true,
    last: new Float32Array(n * 4).fill(-1e9),
    revision: -1,
    woundVer: -1,
    wroteFrame: -1,
    wroteSleep: false,
    // wejścia ostatniego przeglądu (lustro ciała: numer stanu węzłów, magazyn, latticeMin, komórka) — bez zmiany
    // przegląd nic by nie zapisał
    nodesSeq: -1, store: null, lmx: NaN, lmy: NaN, lmz: NaN, lcs: NaN
  };
  // Stan początkowy: komórki pierwotnej konstrukcji = GONE (inny kawałek), reszta = NEVER.
  const d = body.dims, dxy = d.x * d.y;
  for (let z = 0; z < cdz; z++) for (let y = 0; y < cdy; y++) for (let x = 0; x < cdx; x++) {
    const li = x + y * cdx + z * cdx * cdy;
    const gi = (x + x0) + (y + y0) * d.x + (z + z0) * dxy;
    const o = (offset + li) * 4;
    _data[o] = 0; _data[o + 1] = 0; _data[o + 2] = 0;
    _data[o + 3] = occ && occ[gi] ? STATE_GONE : STATE_NEVER;
  }
  zbierzZakresy(_attr, offset * 4, n * 4);
  hull.__skin3D = st;
  return st;
}

export function releaseHullSkinSlot(hull) {
  const st = hull?.__skin3D;
  if (!st) return;
  freeCells(st.offset, st.count);
  hull.__skin3D = null;
}

/**
 * Zapis pola z węzłów ciała (przesunięcie względem spoczynku w komórkach kratownicy, stan). Tylko komórki
 * zmienione od ostatniego zapisu; wysyłka rozrzutem (lista komórek, krok hullSkinFieldFxStep) albo zakresem.
 * uOff = latticeMin + anchorD (środek sprite'a w układzie ciała). Zwraca liczbę zapisanych komórek.
 */
export function writeHullSkinField(hull, wound = null) {
  const st = hull.__skin3D;
  if (!st) return 0;
  // RANA OD BRONI JAKO KULA (2026-12-08): `wound` = { ver, at(ix, iy, out) → bool } — martwy węzeł (wpis nieaktywny
  // w magazynie ciała), który leży w ranie od broni, dostaje zakres wysokości (out[0] dół, out[1] góra, z ciała) i znika
  // tylko w nim; nowa wersja rejestru ran (trafienie przyszło po śmierci węzła, zmiana opcji) — przegląd mimo braku zmian.
  const wver = wound ? wound.ver : -1;
  const woundChanged = st.woundVer !== wver;
  const body = hull.body, s = body.nodeStore, lm = body.latticeMin, cs = body.cellSize;
  // bryła 3D: początek jej układu w ciele także w z (latticeMin.z + anchorDZ); ciało płaskie — z = 0
  st.off.set(lm.x + hull.anchorDX, lm.y + hull.anchorDY, hull.solid3D ? lm.z + (hull.anchorDZ || 0) : 0);
  // Śpiące ciało bez zmian węzłów — pole aktualne.
  if (!woundChanged && body.isSleeping && st.revision === hull.revision && st.wroteSleep &&
      (body.nodesSeq === undefined ? !body.meshDirty : body.nodesSeq === st.nodesSeq)) return 0;
  st.woundVer = wver;
  st.revision = hull.revision;
  st.wroteSleep = !!body.isSleeping;
  const FS = HULL_SKIN_FIELD_STATS;
  // Lustro ciała (worker renderu) bez nowej strony węzłów od ostatniego przeglądu, z tym samym magazynem, latticeMin
  // i komórką: każda komórka porównałaby się z tym samym `last` co poprzednio — przegląd nic by nie zapisał. Worker
  // rysuje do 240 kl/s, a węzły zmienia krok gry (60 Hz). Ciała gry (tryb off, Node) numeru nie mają — przegląd zawsze.
  const seq = body.nodesSeq;
  if (!woundChanged && seq !== undefined && HULL_SKIN_FIELD_OPTIONS.skip && seq === st.nodesSeq && s === st.store
      && lm.x === st.lmx && lm.y === st.lmy && lm.z === st.lmz && cs === st.lcs) {
    FS.skips++;
    return 0;
  }
  st.nodesSeq = seq === undefined ? -1 : seq;
  st.store = s;
  st.lmx = lm.x; st.lmy = lm.y; st.lmz = lm.z; st.lcs = cs;
  FS.scans++;
  const sc = HULL_SKIN_FIELD_OPTIONS.scatter && _sc && _sc.live ? _sc : null;
  const pend = sc ? sc.pend : null, list = sc ? sc.idxArr : null;
  let n = sc ? sc.n : 0, overflow = false;
  const x0 = st.cmin.x, y0 = st.cmin.y, z0 = st.cmin.z;
  const cdx = st.cdim.x, cdy = st.cdim.y, cdz = st.cdim.z;
  const last = st.last;
  const shipPlates = !hull.world && !hull.solid3D && body.planar !== false;
  let lo = Infinity, hi = -1, wrote = 0;
  for (let i = 0; i < s.count; i++) {
    const lx = s.ix[i] - x0, ly = s.iy[i] - y0, lz = s.iz[i] - z0;
    if (lx < 0 || ly < 0 || lz < 0 || lx >= cdx || ly >= cdy || lz >= cdz) continue;
    const li = lx + ly * cdx + lz * cdx * cdy;
    const o4 = li * 4;
    let dx = 0, dy = 0, dz = 0, state = STATE_GONE;
    if (s.active[i]) {
      dx = s.x[i] - (lm.x + (s.ix[i] + 0.5) * cs);
      dy = s.y[i] - (lm.y + (s.iy[i] + 0.5) * cs);
      dz = s.z[i] - (lm.z + (s.iz[i] + 0.5) * cs);
      state = STATE_ALIVE;
      if (shipPlates) {
        const fold = Math.round(plateFoldAmount(body, i) * 127);
        if (fold) state += plateFoldDirection(s.ix[i], s.iy[i]) + fold / 128;
      }
    } else if (wound) {
      if (wound.at(s.ix[i], s.iy[i], _wz)) { dx = _wz[0]; dy = _wz[1]; dz = 1; }
      // krok D: siła płatków brzegu z rodzaju zdarzenia jako ujemny stan martwej komórki (< 0,25 — dalej martwa)
      if (wound.petal) state = -wound.petal(s.ix[i], s.iy[i]);
    }
    if (Math.abs(last[o4] - dx) < 0.02 && Math.abs(last[o4 + 1] - dy) < 0.02 && Math.abs(last[o4 + 2] - dz) < 0.02 && last[o4 + 3] === state) continue;
    last[o4] = dx; last[o4 + 1] = dy; last[o4 + 2] = dz; last[o4 + 3] = state;
    const gi = st.offset + li, o = gi * 4;
    _data[o] = dx; _data[o + 1] = dy; _data[o + 2] = dz; _data[o + 3] = state;
    if (li < lo) lo = li;
    if (li > hi) hi = li;
    wrote++;
    if (sc && !pend[gi]) {
      if (n < SCATTER_CAP) { pend[gi] = 1; list[n++] = gi; }
      else overflow = true;
    }
  }
  if (sc) sc.n = n;
  FS.cells += wrote;
  if (wrote > 0) {
    // bez kroku rozrzutu albo z przepełnioną listą — zakres lo..hi (komórki już na liście dostaną tę samą wartość)
    if (!sc || overflow) {
      zbierzZakresy(_attr, (st.offset + lo) * 4, (hi - lo + 1) * 4);
      FS.rangeCells += hi - lo + 1;
      if (overflow) FS.overflow++;
    } else {
      FS.scattered += wrote;
    }
  }
  return wrote;
}
