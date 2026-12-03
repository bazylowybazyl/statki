// HUTA — KOCIOŁ: OBRAZ (wzorzec wyglądu). Jedna geometria i jeden materiał na stronę; każdy kocioł to siatka z własnym
// stanem w `userData.kociol` (numer, metal, lampy, żar, kamera w układzie kotła) — uniformy obiektu, ten sam pipeline.
// 1 rysunek na kocioł.
import * as THREE from 'three';
import { buildVesselExterior } from './bryla.js';
import { buildHousing } from './obudowa.js';
import { createVesselGlobals, createVesselMaterial, createVesselState } from './materialTSL.js';
import { stencilAtlas } from './napisy.js';
import { wytopNodes } from '../wytop/wspolneTSL.js';
import { KOMORA } from '../wytop/geometria.js';

let _geo = null;
let _seam = null;
let _shared = null;
const ATTRS = Object.freeze([['position', 'pos', 3], ['aN', 'nor', 3], ['aC', 'col', 3], ['aK', 'kk', 2], ['aU', 'uv', 3], ['aD', 'dec', 4]]);
const SPHERE = () => new THREE.Sphere(new THREE.Vector3(-400, -400, 0), 2400);
/** Geometria kotła (jedna na stronę). */
function sharedGeometry(bayInlet, bezNog = false) {
  if (_geo && _geo.bayInlet === bayInlet && _geo.bezNog === bezNog) return _geo;
  const B = buildVesselExterior({ bayInlet, bezNog });
  const g = new THREE.BufferGeometry();
  const n = B.n;
  for (const [name, key, size] of ATTRS) g.setAttribute(name, new THREE.BufferAttribute(B[key].slice(0, n * size), size));
  g.boundingSphere = SPHERE();
  _geo = { geometry: g, verts: n, shadowBoxes: B.shadowBoxes, bayInlet, bezNog, rails: B.rails };
  _seam = null;
  return _geo;
}

/**
 * (K2-W) POMOST BATERII BEZ PODWÓJNEJ BARIERKI: pomosty kotłów baterii stykają się (rozstaw = szerokość pomostu), więc na
 * szwie stały dwie barierki 10 j. od siebie. Geometria „ze szwem” to te same wierzchołki w innej kolejności — barierka
 * krawędzi z1 na początku, z0 na końcu, reszta jak w geometrii wspólnej — a kocioł rysuje przedział (`drawRange`) bez
 * barierek na krawędziach stykających się z sąsiadem. Atrybuty wspólne (jeden bufor GPU), ten sam układ atrybutów = ten sam
 * klucz programu i pipeline; 1 rysunek na kocioł jak dotąd. Szew = ciągły pomost z przejściem między kotłami (barierki
 * krawędzi x biegną przez szew jedną linią).
 */
function seamGeometry(bayInlet, bezNog = false) {
  const G = sharedGeometry(bayInlet, bezNog);
  if (_seam) return _seam;
  const src = G.geometry;
  const n = G.verts;
  const r1 = G.rails.find((r) => r.edge === 'z1');
  const r0 = G.rails.find((r) => r.edge === 'z0');
  const len1 = r1.end - r1.start;
  const len0 = r0.end - r0.start;
  // kolejność: [z1][wszystko poza z0 i z1, w kolejności geometrii wspólnej][z0]
  const order = [[r1.start, r1.end]];
  const cut = [r0, r1].sort((a, b) => a.start - b.start);
  let k = 0;
  for (const r of cut) { if (r.start > k) order.push([k, r.start]); k = r.end; }
  if (n > k) order.push([k, n]);
  order.push([r0.start, r0.end]);
  const attrs = {};
  for (const [name, , size] of ATTRS) {
    const a = src.getAttribute(name).array;
    const out = new Float32Array(n * size);
    let o = 0;
    for (const [s, e] of order) { out.set(a.subarray(s * size, e * size), o); o += (e - s) * size; }
    attrs[name] = new THREE.BufferAttribute(out, size);
  }
  _seam = { attrs, verts: n, len0, len1, views: new Map() };
  return _seam;
}
/** Widok geometrii ze szwem (atrybuty wspólne) bez barierek krawędzi `z0` / `z1`. */
function seamView(bayInlet, z0, z1, bezNog = false) {
  const S = seamGeometry(bayInlet, bezNog);
  const key = (z0 ? 1 : 0) | (z1 ? 2 : 0);
  let g = S.views.get(key);
  if (g) return g;
  g = new THREE.BufferGeometry();
  for (const [name] of ATTRS) g.setAttribute(name, S.attrs[name]);
  const start = z1 ? S.len1 : 0;
  const end = S.verts - (z0 ? S.len0 : 0);
  g.setDrawRange(start, end - start);
  g.boundingSphere = SPHERE();
  S.views.set(key, g);
  return g;
}
/** (O1) Geometrie obudowy według sąsiadów (z0, z1) i wariantu (1 — obudowa, 2 — z suwnicą); te same atrybuty co kocioł. */
const _housing = new Map();
function housingGeometry(z0, z1, mode) {
  const key = `${z0 ? 1 : 0}${z1 ? 1 : 0}${mode}`;
  let g = _housing.get(key);
  if (g) return g;
  const B = buildHousing({ szew: { z0, z1 }, suwnica: mode === 2 });
  g = new THREE.BufferGeometry();
  for (const [name, k, size] of ATTRS) g.setAttribute(name, new THREE.BufferAttribute(B[k].slice(0, B.n * size), size));
  g.boundingSphere = SPHERE();
  g.userData.info = B.info;
  _housing.set(key, g);
  return g;
}
/** Kotły według zestawu wartości linii (bateria): automatyczne wykrycie szwów pomostów. */
const _grupy = new WeakMap();
/** Szerokość pomostu wytopu w poprzek linii (rozstaw, przy którym pomosty kotłów się stykają). */
const DECK_W = KOMORA.deck.z1 - KOMORA.deck.z0;
/**
 * Wspólne zasoby kotłów: geometria, uniformy wspólne, materiał. Materiał buduje się raz dla danego bloku świateł linii
 * (`line.LU`) — wszystkie kotły baterii dostają ten sam; nowy montaż z innym obrazem linii (inna strona, ponowna budowa)
 * dostaje nowy graf, żeby światło pasma nie czytało bloku poprzedniego. Paleta żaru światła linii (`line.U` — zestaw
 * wartości LINII, `wytop/wspolneTSL.js`) idzie przez węzły modułu wytopu z `userData.wytop` siatki kotła.
 */
function shared(opts) {
  const lineLU = opts.line ? opts.line.LU : null;
  const bayInlet = opts.bayInlet !== false;
  const bezNog = !!opts.bezNog;
  if (_shared && _shared.lineLU === lineLU && _shared.bayInlet === bayInlet && _shared.bezNog === bezNog) return _shared;
  const geo = sharedGeometry(bayInlet, bezNog);
  const G = createVesselGlobals();
  const line = opts.line ? { U: wytopNodes(), LU: opts.line.LU } : null;
  const material = createVesselMaterial({ G, atlas: stencilAtlas(), shadowBoxes: geo.shadowBoxes, line });
  _shared = { geometry: geo.geometry, G, material, verts: geo.verts, shadowBoxes: geo.shadowBoxes, lineLU, bayInlet, bezNog };
  return _shared;
}

export class KociolObraz {
  /**
   * @param {object} o
   * @param {import('three').Object3D} o.root   grupa w układzie komory kotła
   * @param {number} [o.numer]                  numer pieca (cyfra jedności napisów „0N”)
   * @param {number} [o.metal]                  0 stal, 1 miedź, 2 glin (napis metalu)
   * @param {{ U: object, LU: object }} [o.line] żar linii (światło pod naczyniem): `U` — zestaw wartości linii
   *                                            (`createWytopValues`), `LU` — blok świateł linii; wspólne dla baterii
   * @param {number[]} [o.offset]               początek kotła w układzie linii [x, y, z]
   * @param {boolean} [o.bayInlet]              otwór taśmy rudy w czole skrzyni zatoki
   * @param {'auto' | false | { z0?: boolean, z1?: boolean }} [o.szew]  (K2-W) krawędzie pomostu stykające się z pomostem
   *                                            sąsiada — bez barierki. `'auto'` (domyślnie): sąsiad to kocioł tej samej
   *                                            linii (`line`) przesunięty o szerokość pomostu w z przy tym samym x; kocioł bez
   *                                            sąsiada (strony z jednym kotłem) — geometria wspólna jak dotąd; `false` — zawsze
   *                                            z barierkami
   * @param {0 | 1 | 2} [o.obudowa]              (O1, propozycja do oceny) obudowa kotła (`obudowa.js`): 0 — bez (obraz jak
   *                                            dotąd), 1 — obudowa, naczynie bez nóg, 2 — obudowa z suwnicą nad otworem.
   *                                            Druga siatka na kotle, ten sam materiał (ten sam pipeline)
   */
  constructor({ root, numer = 1, metal = 0, line = null, offset = [0, 0, 0], bayInlet = true, szew = 'auto', obudowa = 0 }) {
    const S = shared({ line, bayInlet, bezNog: obudowa > 0 });
    this.obudowa = obudowa | 0;
    this.bezNog = obudowa > 0;
    this.G = S.G;
    this.material = S.material;
    this.verts = S.verts;
    this.bayInlet = bayInlet;
    this.offset = [offset[0], offset[1], offset[2]];
    this.state = createVesselState();
    this.state.egz.set(numer % 10, metal, 0, (numer * 7.31) % 50);
    this.state.przes.set(offset[0], offset[1], offset[2]);
    this.mesh = new THREE.Mesh(S.geometry, S.material);
    this.mesh.name = `Kociol_${numer}`;
    this.mesh.frustumCulled = false;
    this.mesh.userData.kociol = this.state;
    // paleta żaru światła linii pod naczyniem: zestaw wartości LINII (węzły wytopu czytają `userData.wytop`)
    if (line && line.U && line.U.isWytopValues) this.mesh.userData.wytop = line.U;
    root.add(this.mesh);
    this.meshes = [this.mesh];
    /** (O1) obudowa — osobna siatka (geometria zależy od sąsiadów baterii: ściany cokołu na szwie się nie rysują) */
    this.housing = null;
    if (this.obudowa) {
      this.housing = new THREE.Mesh(housingGeometry(false, false, this.obudowa), S.material);
      this.housing.name = `Kociol_${numer}_obudowa`;
      this.housing.frustumCulled = false;
      this.housing.userData.kociol = this.state;
      if (this.mesh.userData.wytop) this.housing.userData.wytop = this.mesh.userData.wytop;
      root.add(this.housing);
      this.meshes.push(this.housing);
    }
    /** (K2-W) krawędzie pomostu na szwie z sąsiadem (bez barierki) */
    this.szew = { z0: false, z1: false };
    if (szew && typeof szew === 'object') this.setSeams(!!szew.z0, !!szew.z1);
    else if (szew === 'auto' && line && line.U) {
      let g = _grupy.get(line.U);
      if (!g) { g = []; _grupy.set(line.U, g); }
      for (const k of g) {
        if (Math.abs(k.offset[0] - this.offset[0]) > 1 || k.bayInlet !== bayInlet) continue;
        const d = this.offset[2] - k.offset[2];
        if (Math.abs(d - DECK_W) < 1) { k.setSeams(k.szew.z0, true); this.setSeams(true, this.szew.z1); }
        else if (Math.abs(d + DECK_W) < 1) { k.setSeams(true, k.szew.z1); this.setSeams(this.szew.z0, true); }
      }
      g.push(this);
    }
  }

  /**
   * (K2-W) Krawędzie pomostu bez barierki (szew z sąsiadem). Bez szwu — geometria wspólna (kolejność wierzchołków jak
   * dotąd); ze szwem — widok geometrii ze szwem. Wołać przed rozgrzewką (podmiana geometrii przed pierwszym rysunkiem).
   */
  setSeams(z0, z1) {
    this.szew.z0 = !!z0;
    this.szew.z1 = !!z1;
    this.mesh.geometry = z0 || z1 ? seamView(this.bayInlet, z0, z1, this.bezNog) : sharedGeometry(this.bayInlet, this.bezNog).geometry;
    if (this.housing) this.housing.geometry = housingGeometry(this.szew.z0, this.szew.z1, this.obudowa);
  }

  /** (K2-W, testy) Barierki pomostu rysowane przez ten kocioł: { edge, a, b } w układzie komory kotła. */
  drawnRails() {
    const G = sharedGeometry(this.bayInlet, this.bezNog);
    return G.rails.filter((r) => !(r.edge === 'z0' && this.szew.z0) && !(r.edge === 'z1' && this.szew.z1)).map((r) => ({ edge: r.edge, a: r.a, b: r.b, verts: r.end - r.start }));
  }

  setLayers(layer) { for (const m of this.meshes) m.layers.set(layer); }
  warmupMeshes() { return this.meshes.slice(); }
  setEgz(numer, metal) { this.state.egz.x = numer % 10; this.state.egz.y = metal; }

  /** Słońce i niebo (układ komory) — wspólne wszystkich kotłów. */
  setSun(dir, color, ambient) {
    this.G.sunDir.value.set(dir[0], dir[1], dir[2]).normalize();
    if (color) this.G.sunColor.value.set(color[0], color[1], color[2]);
    if (ambient) this.G.ambient.value.set(ambient[0], ambient[1], ambient[2]);
  }

  /**
   * Stan klatki. `cam` — kamera w układzie komory [x, y, z] (1:1), `pxK` — wysokość ekranu w px / 2 / tg(fov / 2),
   * `time` — czas [s]; `belt`, `heat`, `grav`, `zeroG` — kanały lamp 0…1; `light` — [r, g, b, moc] światła kuli,
   * `ballY`, `ballR` — wysokość i promień źródła, `wallHeat`, `throatHeat` — żar ścian leja i gardzieli 0…1.
   */
  frame(f) {
    const s = this.state;
    s.cam.set(f.cam[0], f.cam[1], f.cam[2]);
    s.stan.set(f.belt || 0, f.heat || 0, f.grav || 0, f.zeroG || 0);
    s.zar.set(f.light ? f.light[3] : 0, f.ballY || 0, f.wallHeat || 0, f.throatHeat || 0);
    if (f.light) s.swiatlo.set(f.light[0], f.light[1], f.light[2], f.ballR || 200);
    this.G.time.value = f.time || 0;
    if (f.pxK > 0) this.G.px.value = f.pxK;
  }
}
