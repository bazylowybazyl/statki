// ============================================================
// Modele 3D proxy statków ruchu v2 W PARTIACH (2026-12-03, zgłoszenie użytkownika: w hali K-7 na starcie kampanii
// okręty Terra Novy stały sprite'ami — „statki ruchu muszą mieć modele”). Wzór: partia dysz SIDE (thrusterBatch3D.js)
// i wież (turretBatch3D.js):
//  • partia = (model, poziom szczegółów): geometria to TE SAME atrybuty co bryła sztywna modelu NPC tego poziomu
//    (position, normal, uv, aMat, indeks — z modelAssets(id).lodGeo, bufory GPU wspólne), Mesh + InstancedBufferGeometry
//    (nie InstancedMesh — jego uuid wchodzi do klucza programu) i JEDEN przepleciony bufor instancji (4 + 1 ≤ 8 buforów);
//  • JEDEN materiał (graf TSL raz na grę) dla wszystkich modeli i poziomów — materiał okrętów (shipMaterials3D.tsl.js)
//    z paletami modeli (lista SHARED_PALETTES shipModels3DGame.js, indeks z rekordu — biel TN / czerwień piratów), poza
//    modelu w etapie wierzchołków (ProxyModelBatchNodeMaterial.setupPosition — jak InstanceNode three), warstwa głębi
//    z rekordu (modelSlabDepth.js); mapę otoczenia i maskę słońca dokłada shipModels3DGame.js (jak modelom NPC).
//    Ten sam układ atrybutów w każdej partii = ten sam pipeline: rozgrzewka jednym trzymaczem.
// Pozycje rekordów względem początku przy kamerze (sceneOriginNearCamera — świat leży przy 5–10 mln j., float32),
// siatka partii stoi w tym początku (three składa modelViewMatrix w double). Wysyłka zakresem (zakresyWysylki.js),
// bez DynamicDrawUsage, bez alokacji na klatkę.
// ============================================================
import * as THREE from 'three/webgpu';
import { Fn, attribute, varying, vec3, float, positionLocal, normalLocal } from 'three/tsl';
import { createShipMaterial } from './shipMaterials3D.tsl.js';
import { applyModelSlabDepth } from './modelSlabDepth.js';
import { zbierzZakres } from '../zakresyWysylki.js';

/**
 * Rekord proxy w buforze instancji (liczby float32):
 *   iPmPos  [0..3]   x, y (środek sprite'a względem początku partii, układ sceny: x, −y świata gry), z (0), k — skala
 *                    modelu (j. świata / j. modelu)
 *   iPmRot  [4..7]   cos θ, sin θ (θ = −kąt — obrót kadłuba w scenie, jak skóra sprite'a), indeks palety, ładunek
 *                    schowany (1 — pusty przebieg: wierzchołki z atrybutem geometrii aCargo = 1 — kontenery i pokrywy
 *                    ładowni, shipGlb.js — zapadają się w punkt, trójkąty bez pola nie rysują się)
 *   iPmSlab [8..11]  warstwa głębi (modelSlabDepth.js): zb, zt (z świata bryły), lo, hi
 */
export const PROXY_MODEL_INST_STRIDE = 12;
export const PROXY_MODEL_INST_ATTRS = Object.freeze([
  Object.freeze({ name: 'iPmPos', offset: 0 }),
  Object.freeze({ name: 'iPmRot', offset: 4 }),
  Object.freeze({ name: 'iPmSlab', offset: 8 })
]);

/** Rekord proxy z pól obiektu `t` (bez wywołań z liczbami double — gorąca pętla klatki). */
export function writeProxyModelInstance(data, o, t) {
  data[o] = t.x; data[o + 1] = t.y; data[o + 2] = 0; data[o + 3] = t.k;
  data[o + 4] = t.cos; data[o + 5] = t.sin; data[o + 6] = t.palette; data[o + 7] = t.hideCargo ? 1 : 0;
  data[o + 8] = t.zb; data[o + 9] = t.zt; data[o + 10] = t.lo; data[o + 11] = t.hi;
}

/** Pusty obiekt pól rekordu (writeProxyModelInstance). */
export function proxyModelInstanceScratch() {
  return { x: 0, y: 0, k: 1, cos: 1, sin: 0, palette: 0, hideCargo: false, zb: 0, zt: 1, lo: 0, hi: 1 };
}

/** Lustro pozy wierzchołka (testy): lokalny (x, y, z) modelu → układ partii. */
export function proxyModelVertexCpu(t, x, y, z, cargo = 0) {
  const k = t.k * (1 - cargo * (t.hideCargo ? 1 : 0));
  const lx = x * k, ly = y * k;
  return [lx * t.cos - ly * t.sin + t.x, lx * t.sin + ly * t.cos + t.y, z * k];
}

// ---------------------------------------------------------------------------
// Materiał (graf TSL raz na grę)
// ---------------------------------------------------------------------------
let _graph = null;

function proxyModelGraph() {
  if (_graph) return _graph;
  const iPos = attribute('iPmPos', 'vec4');
  const iRot = attribute('iPmRot', 'vec4');
  const c = iRot.x, s = iRot.y;
  const rotZ = (v) => vec3(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)), v.z);
  // ładunek schowany (pusty przebieg): wierzchołek kontenera / pokrywy (aCargo = 1) w środku instancji — mnożenie, nie
  // select (pułapka 39 reguły webgpu-tsl)
  const keep = float(1).sub(attribute('aCargo', 'float').mul(iRot.w));
  const position = Fn(() => rotZ(positionLocal.toVar()).mul(iPos.w.mul(keep)).add(iPos.xyz))();
  const normal = Fn(() => rotZ(normalLocal.toVar()))();
  // Stałe na instancję (flat — bez interpolacji): paleta, warstwa głębi.
  const rot = varying(iRot, 'vPmRot').setInterpolation('flat');
  const slab = varying(attribute('iPmSlab', 'vec4'), 'vPmSlab').setInterpolation('flat');
  _graph = { position, normal, rot, slab };
  return _graph;
}

/** Materiał partii proxy: materiał okrętów (shipMaterials3D.tsl.js) z pozą modelu z rekordu instancji. */
export class ProxyModelBatchNodeMaterial extends THREE.MeshStandardNodeMaterial {
  static get type() {
    return 'ProxyModelBatchNodeMaterial';
  }

  // Jak InstanceNode three: pozycja i normalna w układzie partii przed resztą etapu wierzchołków.
  setupPosition(builder) {
    const g = proxyModelGraph();
    positionLocal.assign(g.position);
    if (builder.hasGeometryAttribute('normal')) normalLocal.assign(g.normal);
    return positionLocal;
  }
}

/**
 * Materiał partii (bez mapy otoczenia i maski słońca — dokłada je gra, shipModels3DGame.js). `palettes` — lista palet
 * wspólnego grafu modeli (ta sama co modele NPC: indeks palety w rekordzie = indeks na tej liście).
 */
export function createProxyModelMaterial(palettes) {
  const g = proxyModelGraph();
  // shade: true — ton paneli i AO z atrybutu `aShade` modeli z Blendera, jak wspólne grafy modeli NPC (sesja materiału
  // modeli, 2026-12-03; opcja bez skutku, dopóki createShipMaterial jej nie zna). AGENT: gdy wspólne grafy dostaną
  // strojenie globalne (setShipModels3DLook: tone / dirt / ao), materiał partii proxy musi być na liście strojonych.
  const mat = createShipMaterial({
    name: 'okręt 3D (partia proxy ruchu)', materialClass: ProxyModelBatchNodeMaterial,
    palettes, paletteIndex: g.rot.z, shade: true
  });
  applyModelSlabDepth(mat, g.slab);
  return mat;
}

// ---------------------------------------------------------------------------
// Partia (model × poziom)
// ---------------------------------------------------------------------------
const START_CAPACITY = 16;

/**
 * InstancedBufferGeometry na atrybutach geometrii modelu `src` z buforem instancji na `capacity` proxy. Wszystkie
 * atrybuty modelu (position, normal, uv, aMat i nowe, np. `aShade` — ton i AO), więc układ = układ bryły NPC.
 */
export function createProxyModelGeometry(src, capacity) {
  const g = new THREE.InstancedBufferGeometry();
  for (const name of Object.keys(src.attributes)) g.setAttribute(name, src.attributes[name]);
  if (src.index) g.setIndex(src.index);
  const data = new Float32Array(Math.max(1, capacity) * PROXY_MODEL_INST_STRIDE);
  const buffer = new THREE.InstancedInterleavedBuffer(data, PROXY_MODEL_INST_STRIDE, 1);
  for (const { name, offset } of PROXY_MODEL_INST_ATTRS) g.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, offset));
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); // instancje w całym kadrze (frustumCulled = false)
  return { geometry: g, data, buffer };
}

/** Partia jednego modelu i poziomu: begin → push(rekord) × proxy → end, raz na klatkę renderu. */
export class ProxyModelBatch {
  constructor(scene, material, src, name) {
    this.src = src;
    this.count = 0;
    this.capacity = 0;
    this.data = null;
    this.buffer = null;
    this.orgX = 0;
    this.orgY = 0;
    this.draws = 0;
    this.idle = 0;
    this.mesh = new THREE.Mesh(undefined, material);
    this.mesh.name = name || 'proxy ruchu 3D';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.layers.set(0);
    this._alloc(START_CAPACITY);
    this.scene = scene;
    scene.add(this.mesh);
  }

  _alloc(capacity) {
    const old = this.mesh.geometry;
    const { geometry, data, buffer } = createProxyModelGeometry(this.src, capacity);
    if (this.data && this.count > 0) data.set(this.data.subarray(0, this.count * PROXY_MODEL_INST_STRIDE));
    this.mesh.geometry = geometry;
    this.data = data;
    this.buffer = buffer;
    this.capacity = capacity;
    // stara geometria: zwalnia bufor instancji (atrybuty modelu są wspólne z bryłą NPC — three zwalnia je dopiero, gdy
    // nikt ich nie używa)
    if (old && old.isBufferGeometry) old.dispose();
  }

  /** Początek klatki: licznik na zero, początek partii (układ sceny: x, −y świata gry). */
  begin(orgX, orgY) {
    this.orgX = orgX;
    this.orgY = orgY;
    this.count = 0;
  }

  /** Rekord następnego proxy z pól `t` (writeProxyModelInstance); pojemność rośnie ×2. */
  push(t) {
    if (this.count >= this.capacity) this._alloc(this.capacity * 2);
    writeProxyModelInstance(this.data, (this.count++) * PROXY_MODEL_INST_STRIDE, t);
  }

  /** Koniec klatki: liczba instancji, widoczność, początek i wysyłka zapisanego zakresu. */
  end() {
    const n = this.count;
    this.mesh.geometry.instanceCount = n;
    if (n > 0) {
      this.mesh.position.set(this.orgX, this.orgY, 0);
      this.mesh.updateMatrixWorld();
      zbierzZakres(this.buffer, 0, n * PROXY_MODEL_INST_STRIDE);
      this.idle = 0;
    } else {
      this.idle++;
    }
    if (this.mesh.visible !== n > 0) this.mesh.visible = n > 0;
    this.draws = n > 0 ? 1 : 0;
  }
}

/** Siatka rozgrzewki: układ atrybutów partii (jedna instancja), materiał partii, stan jak siatka partii. */
export function proxyModelWarmHolder(material, src) {
  const { geometry } = createProxyModelGeometry(src, 1);
  geometry.instanceCount = 1;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}
