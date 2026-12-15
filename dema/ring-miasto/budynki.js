// Ring — miasto: OBRAZ ZABUDOWY city buildera na łuku habitatu ringu Ziemi (demo `dema/ring-miasto.html`, etap 1).
//
// Budowle Terra Novy (umowa `tn-1`, `dema/budynki-miasta/tn2/`, wczytanie z `dema/budowa-miasta/budowleTn.js`)
// stoją na podłodze habitatu, która w kamerze gry stoi PROSTOPADLE do płaszczyzny lotu (habitat na zewnątrz wstęgi).
// Wygląd budowli = węzły WSPÓLNEGO materiału Terra Novy (`materialTn` — okładzina, okna z lokalami, światła nocne, handel)
// bez zmian; ten moduł podmienia tylko:
//  - POZYCJĘ: rekord instancji (s względem środka wycinka, t podłogi, wysokość terenu, obrót) → punkt na łuku ringu w układzie
//    lokalnym ringu względem kotwicy wycinka (grupa w ringu, duży offset w macierzy — three składa ją w double); wierzchołek
//    liczy własny kąt na łuku, więc budynek idzie za krzywizną podłogi; „góra” budynku = promień habitatu;
//  - ŚWIATŁO jak w bryłach ringu, ale liczone na CPU raz na klatkę dla środka wycinka (`swiatloWycinka`): słońce ringu nad
//    horyzontem habitatu × cień Ziemi, noc okien wzorem okien brył ringu, otoczenie i mgiełka powietrza. Na GPU bez bloku
//    uniformów ringu (w three r183 to grupa OBIEKTU — każdy rysunek partii wysyłałby setki wektorów). Słońce: jedno światło
//    kierunkowe POZA sceną (`material.lightsNode`) — nie zmienia klucza żadnego innego materiału;
//  - POZIOMY SZCZEGÓŁU: model z bliska (`lod0`), daleki (`lod1`), bryła daleka (prostopadłościan z pasami okien, rozciągnięty
//    do rzutu); pod kwartałami płyty gruntu (asfalt, bruk, zieleń dziedzińców); przejście ditherem (IGN) w paśmie pikseli rzutu, a wyjście z kadru — budynek opada z rozmiarem w pikselach jak
//    budynki ringu (`buildingPixels`), a z odległością kamery od podłogi (`OKNO_RING_MIASTO`) cała zabudowa opada i łuk wraca
//    do dawnego miasta ringu — z daleka ring wygląda jak dziś.
// Partia = Mesh + InstancedBufferGeometry (pułapka 24) z rekordem 16 liczb w `InstancedInterleavedBuffer` (pułapka 42).
// Jeden graf materiału na wszystkie partie. Wybór instancji co klatkę na CPU bez alokacji (tablice stałe).
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cos, diffuseColor, exp, float, fract, length, mix, renderGroup, select, max, normalGeometry, normalLocal, normalize, positionGeometry, sin,
  smoothstep, step, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { lights } from 'three/tsl';
import { materialTn } from '../budowa-miasta/materialTn.js';
import { KAPPA_ZERO } from '../../src/game/cityPlan/giecieBudynkow.js';
import { wczytajBudowleTn } from '../budowa-miasta/budowleTn.js';
import { haloFragCoordGL, haloIGN } from '../../src/3d/haloRing/haloRingTSL.js';
import { haloQualityLod, HALO_QUALITY } from '../../src/3d/haloRing/haloRingConfig.js';

const REK = 20;
/** Progi poziomów szczegółu: piksele większego boku rzutu (blisko ↔ daleko ↔ bryła). */
export const LOD_RING_MIASTO = Object.freeze({ blisko: 300, bryla: 10, pasmo: 0.8 });
/**
 * OKNO ODLEGŁOŚCI (kamera ↔ podłoga habitatu [j.]): bliżej niż `od` — nowa zabudowa w pełni; między `od` a `do` opada
 * (wysokość → 0); dalej rysuje się dawne miasto ringu (hak `setCityHide` zdjęty, gdy nowa zabudowa opadła poniżej `oddaje`).
 * Kadr gry 40° na starcie (wysokość kadru 4800 j.) — kamera ~5 tys. j. od podłogi; kadr „z daleka” (16 tys. j.) — ~15 tys.
 */
export const OKNO_RING_MIASTO = Object.freeze({ od: 9000, do: 13000, oddaje: 0.5 });
/** Otoczenie habitatu (planetshine + niebo) × tyle — wypełnienie TN ma już światło nieba (`NIEBO`). */
export const SWIATLO_RING_MIASTO = Object.freeze({
  slonce: Math.PI,                             // natężenie światła kierunkowego × barwa słońca ringu (Lambert three = albedo / π)
  otoczenieNoc: [0.016, 0.02, 0.032],          // noc: poświata Ziemi i habitatu (× albedo)
  otoczenieDzien: [0.05, 0.06, 0.075],         // dzień: niebo habitatu ponad wypełnienie TN
  mglaDzien: [0.30, 0.38, 0.50], mglaNoc: [0.006, 0.008, 0.014],
  mglaZasieg: 70000, mglaMaks: 0.45
});


/**
 * Węzły materiału na ring (jeden graf). Bez bloku uniformów ringu: blok (setki wektorów) jest w grupie OBIEKTU three r183,
 * więc każdy rysunek partii wysyłałby go od nowa (~0,1 ms CPU na rysunek — pomiar 2026-12-14). Światło wycinka (słońce ringu,
 * cień Ziemi, noc, otoczenie, mgiełka powietrza) liczy CPU raz na klatkę (`swiatloWycinka`) — wycinek ma ~12° łuku.
 */
function materialNaRingu(K, mapaTerenu) {
  const iA = attribute('iRgA', 'vec4');     // s względem środka wycinka [j.], t podłogi, wysokość terenu, obrót
  const iC = attribute('iRgC', 'vec4');     // skala x, y, z (bryła daleka — rozciągnięcie), rodzaj 0 / 1 / 2 / 3 (grunt)
  const iD = attribute('iRgD', 'vec4');     // wysokość [j.], większy bok rzutu [j.], gięcie κ [1/m], yF [m]
  const vRel = varyingProperty('vec3', 'vRmRel');
  const vLod = varyingProperty('vec2', 'vRmLod');
  // punkt podłogi (s, t, h) względem kotwicy wycinka (kąt θC, promień R0, z = 0): bez odejmowania dużych liczb
  const punkt = (s, t, h) => {
    const d = s.div(K.R0).toVar();
    const roff = K.rB.add(K.tr.mul(t)).add(K.sig.mul(h)).toVar();
    const r = K.R0.add(roff);
    const s2 = sin(d.mul(0.5));
    const q = roff.sub(r.mul(s2).mul(s2).mul(2.0)).toVar();
    const w = r.mul(sin(d)).toVar();
    return vec3(K.cC.mul(q).sub(K.sC.mul(w)), K.sC.mul(q).add(K.cC.mul(w)), K.zB.add(K.tz.mul(t)));
  };
  // wysokość terenu ringu (mapa A, kanał x — jak wierzchołki terenu `haloRingTerrain.js`, bez detalu); woda → 0
  const teren = (s, t) => (mapaTerenu
    ? max(mapaTerenu.sample(vec2(fract(K.sAbs0.add(s).div(K.Lc)), t.div(K.Wf))).level(0.0).x, 0.0)
    : float(0.0));
  const positionNode = Fn(() => {
    const p = positionGeometry;
    // OCZKO stoi płasko na najwyższym punkcie terenu pod sobą (środek i cztery punkty przy bokach — jak podest): płyty gruntu
    // i budynki oczka na jednej wysokości, teren nie przebija płyt (`iRgO` rekordu — `zbuduj`)
    const iO = attribute('iRgO', 'vec4');     // środek oczka (s, t), pół-rozmiar (s, t) [j.]
    const hO = float(0.0).toVar();
    hO.assign(max(max(teren(iO.x, iO.y), max(teren(iO.x.add(iO.z), iO.y), teren(iO.x.sub(iO.z), iO.y))),
      max(teren(iO.x, iO.y.add(iO.w)), teren(iO.x, iO.y.sub(iO.w)))));
    const hA = float(0.0).toVar();
    hA.assign(hO.add(iA.z));
    const anc = vec3(0.0).toVar();
    anc.assign(punkt(iA.x, iA.y, hA));
    const dist = max(length(anc.sub(K.camRel)), 1.0).toVar();
    const jp = dist.mul(K.pixA).toVar();
    const pxH = iD.x.div(jp);
    const pxD = iD.y.div(jp);
    // budynek opada z rozmiarem w pikselach (jak budynki ringu) i ze wspólnym zanikiem miasta
    const kH = smoothstep(K.bldPx.x, K.bldPx.y, pxH).mul(K.fade).toVar();
    const zostaje = step(0.02, kH);
    vLod.assign(vec2(pxD, iC.w));
    // GIĘCIE pierzei po łuku (wzór `giecieBudynkow.js` / `materialTn` z `giecie`): κ = iD.z, yF = iD.w [m modelu]
    const kap0 = iD.z;
    const giety = step(1e-7, abs(kap0)).toVar();
    const kap = select(abs(kap0).lessThan(KAPPA_ZERO), select(kap0.lessThan(0.0), float(-KAPPA_ZERO), float(KAPPA_ZERO)), kap0).toVar();
    const ag = kap.mul(p.x).mul(giety).toVar();
    const sg = sin(ag).toVar(), cg = cos(ag).toVar(), hg = sin(ag.mul(0.5)).toVar();
    const dg = p.y.sub(iD.w);
    const pb = vec3(sg.div(kap).sub(sg.mul(dg)), iD.w.add(hg.mul(hg).mul(2.0).div(kap)).add(cg.mul(dg)), p.z);
    const pg = mix(p, pb, giety).toVar();
    const lp = pg.mul(iC.xyz).mul(vec3(zostaje, zostaje, zostaje.mul(kH))).toVar();
    const ca = cos(iA.w).toVar(), sa = sin(iA.w).toVar();
    const du = lp.x.mul(ca).sub(lp.y.mul(sa)).toVar();
    const dv = lp.x.mul(sa).add(lp.y.mul(ca)).toVar();
    const sV = iA.x.add(du).toVar();
    const tV = iA.y.add(dv).toVar();
    const P = vec3(0.0).toVar();
    P.assign(punkt(sV, tV, hA.add(lp.z)));
    // normalna: rzut obrócony w płaszczyźnie podłogi, baza podłogi w kącie wierzchołka (wzdłuż, w poprzek, ku powietrzu)
    const ng = normalGeometry;
    const nl = normalize(vec3(ng.x.mul(cg).sub(ng.y.mul(sg)), ng.x.mul(sg).add(ng.y.mul(cg)), ng.z).div(iC.xyz)).toVar();
    const nu = nl.x.mul(ca).sub(nl.y.mul(sa));
    const nv = nl.x.mul(sa).add(nl.y.mul(ca));
    const th = K.thC.add(sV.div(K.R0)).toVar();
    const er = vec3(cos(th), sin(th), 0.0).toVar();
    const et = vec3(sin(th).negate(), cos(th), 0.0);
    const ey = er.mul(K.tr).add(vec3(0.0, 0.0, K.tz));
    const ez = er.mul(K.tz).sub(vec3(0.0, 0.0, K.tr)).mul(K.sig);
    normalLocal.assign(normalize(et.mul(nu).add(ey.mul(nv)).add(ez.mul(nl.z))));
    vRel.assign(P.sub(K.camRel));
    return P;
  })();
  const src = materialTn({ uNoc: K.noc, uZasilanie: K.zasilanie }, { giecie: false });
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'ring-miasto: budowle tn-1 na łuku habitatu';
  m.positionNode = positionNode;
  m.colorNode = src.colorNode;
  m.roughnessNode = src.roughnessNode;
  m.metalnessNode = src.metalnessNode;
  m.emissiveNode = src.emissiveNode;
  m.setupLightingModel = src.setupLightingModel;
  m.fog = false;
  const wyjscieSrc = src.outputNode;
  m.outputNode = Fn(() => {
    const o = vec4(wyjscieSrc).toVar();
    // otoczenie habitatu (planetshine, noc) i mgiełka powietrza z odległości (jak powietrze ringu z daleka)
    const kol = o.rgb.add(diffuseColor.rgb.mul(K.otoczenieKol)).toVar();
    const mg = float(1.0).sub(exp(length(vRel).mul(K.mgla.w).negate())).mul(K.mglaMaks);
    return vec4(kol.mul(float(1.0).sub(mg)).add(K.mgla.xyz.mul(mg)), o.a);
  })();
  // poziom szczegółu: dither w paśmie (blisko ↔ daleko ↔ bryła) — rodzaj partii w rekordzie
  const ign = haloIGN(haloFragCoordGL());
  const a = smoothstep(K.lodPx.x.mul(K.lodPx.z), K.lodPx.x, vLod.x);
  const b = smoothstep(K.lodPx.y.mul(K.lodPx.z), K.lodPx.y, vLod.x);
  // rodzaj 3 — płyty gruntu (zawsze)
  const k0 = step(vLod.y, 0.5), k3 = step(2.5, vLod.y), k2 = step(1.5, vLod.y).sub(k3), k1 = float(1.0).sub(k0).sub(k2).sub(k3);
  const keep = k0.mul(step(ign, a)).add(k1.mul(step(a, ign)).mul(step(ign, b))).add(k2.mul(step(b, ign))).add(k3);
  m.maskNode = keep.greaterThan(0.5);
  return m;
}

/**
 * BRYŁA DALEKA (budynek mniejszy niż ~26 px rzutu): prostopadłościan 1 × 1 × 1 (środek rzutu w (0, 0), z od 0 do 1)
 * rozciągany rekordem do rzutu i wysokości budynku; ściany = `PASY` pasów okien (rola `okno`, rząd okien w pasie — `_par`
 * W, H, N, każdy pas osobnym lokalem: nocą pasy świecą jak piętra), dach z płyt. ~100 trójkątów zamiast 1–4 tys. bryły
 * zastępczej city buildera (okna w geometrii). Układ atrybutów jak `upakuj` (`budowleTn.js`) — ten sam pipeline.
 */
const PASY = 12;
function brylaDaleka() {
  const P = [], N = [], F = [], K = [], U1 = [], I = [];
  const OKL = [0.97 * 0.5, 0.92 * 0.5, 0.84 * 0.5], DACH = [1.1 * 0.25, 1.05 * 0.25, 0.98 * 0.25];
  let id = 1;
  const quad = (a, b, c, d, n, kol, rola, par, uvm) => {
    const v0 = P.length / 3;
    const uv1 = [[0, 0], [1, 0], [1, 1], [0, 1]];
    [a, b, c, d].forEach((p, k) => {
      P.push(...p); N.push(...n);
      F.push(uvm[k][0], uvm[k][1], rola, id, par[0], par[1], par[2]);
      K.push(...kol.map((x) => Math.round(Math.min(1, x) * 255)), 255);
      U1.push(Math.round(uv1[k][0] * 65535), Math.round(uv1[k][1] * 65535));
    });
    I.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
    id++;
  };
  const sc = [[[-0.5, -0.5], [0.5, -0.5], [0, -1]], [[0.5, -0.5], [0.5, 0.5], [1, 0]], [[0.5, 0.5], [-0.5, 0.5], [0, 1]], [[-0.5, 0.5], [-0.5, -0.5], [-1, 0]]];
  for (const [[x0, y0], [x1, y1], [nx, ny]] of sc) {
    for (let k = 0; k < PASY; k++) {
      const z0 = k / PASY, z1 = (k + 1) / PASY;
      quad([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1], [nx, ny, 0], OKL, 4, [24, 3.2, 8], [[0, z0 * 60], [24, z0 * 60], [24, z1 * 60], [0, z1 * 60]]);
    }
  }
  quad([-0.5, -0.5, 1], [0.5, -0.5, 1], [0.5, 0.5, 1], [-0.5, 0.5, 1], [0, 0, 1], DACH, 6, [0, 0, 0], [[0, 0], [60, 0], [60, 60], [0, 60]]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
  const ib = new THREE.InterleavedBuffer(new Float32Array(F), 7);
  geo.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 0));
  geo.setAttribute('_rola', new THREE.InterleavedBufferAttribute(ib, 2, 2));
  geo.setAttribute('_par', new THREE.InterleavedBufferAttribute(ib, 3, 4));
  geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(K), 4, true));
  geo.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(U1), 2, true));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(I), 1));
  return { geo, trojkaty: I.length / 3 };
}

/**
 * PŁYTA GRUNTU kwartału (kwadrat 1 × 1 na z = 0, rozciągany rekordem): rola `nawierzchnia` (płyty z fugą — asfalt ulicy
 * i bruk kwartału, barwa w COLOR_0) albo `zielen` (dziedziniec zabudowy obwodowej). Ten sam układ atrybutów.
 */
const GRUNT = Object.freeze({
  asfalt: { rola: 7, barwa: [0.055, 0.058, 0.064] },
  bruk: { rola: 7, barwa: [0.36, 0.355, 0.34] },
  zielen: { rola: 15, barwa: [0.13, 0.25, 0.08] }
});
function plytaGruntu(rodzaj) {
  const g = GRUNT[rodzaj];
  const kol = g.barwa.map((x) => Math.round(x * 0.5 * 255));
  // siatka N × N (płyta idzie za terenem w wierzchołkach); uv w metrach (płyty 1 m) dla kwadratu ~ boku kwartału
  const N = 8, M = 110;
  const P = [], Nn = [], F = [], K = [], U1 = [], I = [];
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const x = i / N, y = j / N;
      P.push(x - 0.5, y - 0.5, 0); Nn.push(0, 0, 1);
      F.push(x * M, y * M, g.rola, 1, 0, 0, 0);
      K.push(...kol, 255);
      U1.push(Math.round(x * 65535), Math.round(y * 65535));
    }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; I.push(a, a + 1, a + N + 2, a, a + N + 2, a + N + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Nn), 3));
  const ib = new THREE.InterleavedBuffer(new Float32Array(F), 7);
  geo.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 0));
  geo.setAttribute('_rola', new THREE.InterleavedBufferAttribute(ib, 2, 2));
  geo.setAttribute('_par', new THREE.InterleavedBufferAttribute(ib, 3, 4));
  geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(K), 4, true));
  geo.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(U1), 2, true));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(I), 1));
  return { geo, trojkaty: I.length / 3 };
}
const RODZAJE_GRUNTU = ['asfalt', 'bruk', 'zielen'];
/** Budynek stoi tyle nad gruntem wycinka (płyty gruntu niżej — bez walki głębi z chodnikami modeli). */
const NAD_GRUNTEM = 2.3;

/** Partia: siatka instancjonowana na geometrii modelu (atrybuty wspólne) i bufor rekordów. */
function partia(geoBaza, cap, material, nazwa) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = geoBaza.index;
  for (const [k, a] of Object.entries(geoBaza.attributes)) g.setAttribute(k, a);
  const data = new Float32Array(Math.max(2, cap) * REK);
  const buf = new THREE.InstancedInterleavedBuffer(data, REK);
  g.setAttribute('iRgA', new THREE.InterleavedBufferAttribute(buf, 4, 0));
  g.setAttribute('iBmB', new THREE.InterleavedBufferAttribute(buf, 4, 4));
  g.setAttribute('iRgC', new THREE.InterleavedBufferAttribute(buf, 4, 8));
  g.setAttribute('iRgD', new THREE.InterleavedBufferAttribute(buf, 4, 12));
  g.setAttribute('iRgO', new THREE.InterleavedBufferAttribute(buf, 4, 16));
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const mesh = new THREE.Mesh(g, material);
  mesh.name = nazwa;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, g, data, buf, cap: Math.max(2, cap), n: 0, nPop: -1, pop: new Int32Array(Math.max(2, cap)), sel: new Int32Array(Math.max(2, cap)), trojkaty: (geoBaza.index ? geoBaza.index.count : 0) / 3 };
}

/**
 * Miasto na ringu. `ring` — ring Ziemi (`createHaloRing`, po `ready`), `layout` — jego układ.
 * `wczytaj(nazwy)` → modele; `zbuduj(uklad, wycinek)` — partie i rekordy; `klatka(kamera, widok)` co klatkę po `ring.update`.
 */
export class MiastoRingu {
  constructor({ ring, Core3D, jakosc = 'high' }) {
    this.ring = ring;
    this.Core3D = Core3D;
    this.L = ring.layout;
    this.grupa = new THREE.Group();
    this.grupa.name = 'ring-miasto (zabudowa city buildera)';
    this.modele = new Map();
    this.wlaczone = true;
    const L = this.L;
    const lod = haloQualityLod(HALO_QUALITY[jakosc] || HALO_QUALITY.high);
    this.lodRing = lod;
    this.K = {
      R0: uniform(L.radii.floorMid), rB: uniform(L.radii.floorBottom - L.radii.floorMid),
      tr: uniform(L.floor?.tangent?.r ?? 0), tz: uniform(L.floor?.tangent?.z ?? 1), zB: uniform(L.z.botIn), sig: uniform(L.sigma),
      thC: uniform(0), cC: uniform(1), sC: uniform(0),
      camRel: uniform(new THREE.Vector3()), pixA: uniform(1 / 1400), bldPx: uniform(new THREE.Vector2(lod.buildingPixels[0], lod.buildingPixels[1])),
      fade: uniform(1), lodPx: uniform(new THREE.Vector3(LOD_RING_MIASTO.blisko, LOD_RING_MIASTO.bryla, LOD_RING_MIASTO.pasmo)),
      zasilanie: uniform(1), noc: uniform(0), otoczenieKol: uniform(new THREE.Vector3()),
      mgla: uniform(new THREE.Vector4(0, 0, 0, 0)), mglaMaks: uniform(SWIATLO_RING_MIASTO.mglaMaks)
    };
    this.K.sAbs0 = uniform(0); this.K.Lc = uniform(L.circumference); this.K.Wf = uniform(L.floor.length);
    // wartości wspólne dla wszystkich partii — grupa RENDERU (jedna wysyłka na render, nie na rysunek)
    for (const u of Object.values(this.K)) if (u && u.isNode && typeof u.setGroup === 'function') u.setGroup(renderGroup);
    // węzeł mapy terenu ringu (ten sam co w materiale terenu — po dopieczeniu pełnej mapy wskazuje nową teksturę)
    let mapa = null;
    ring.group.traverse((o) => { if (!mapa && o.isMesh && o.name === 'HaloTerrain') mapa = o.material?.uniforms?.uMapA || null; });
    this.mapaTerenu = mapa && mapa.isNode ? mapa : null;
    this.material = materialNaRingu(this.K, this.mapaTerenu);
    // słońce poza sceną (tylko lightsNode tego materiału)
    this.slonce = new THREE.DirectionalLight(0xffffff, SWIATLO_RING_MIASTO.slonce);
    this.slonce.castShadow = false;
    this.material.lightsNode = lights([this.slonce]);
    this.partie = [];
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._m = new THREE.Matrix4();
    this._frustum = new THREE.Frustum();
    this._camL = new THREE.Vector3();
    this.stat = { instancje: 0, widoczne: 0, rysunki: 0, trojkaty: 0, blisko: 0, daleko: 0, bryla: 0, wczytanieMs: 0, modele: 0, pamiecMB: 0 };
  }

  /** Wczytuje modele (po kilka naraz). `postep(i, n)`. */
  async wczytaj(nazwy, postep = () => {}) {
    const t0 = performance.now();
    let i = 0;
    const kolejka = [...nazwy];
    const robotnik = async () => {
      while (kolejka.length) {
        const n = kolejka.shift();
        const d = await wczytajBudowleTn(n);
        this.modele.set(n, d);
        postep(++i, nazwy.length);
      }
    };
    await Promise.all(Array.from({ length: 6 }, robotnik));
    this.stat.wczytanieMs = Math.round(performance.now() - t0);
    this.stat.modele = this.modele.size;
  }

  /**
   * Partie i rekordy z układu (`ukladRingMiasto`): `wycinek` = { theta (kąt środka, lokalny ringu), dl, vMin, vMax },
   * `wysokosc(s, t)` — teren podłogi pod budynkiem (mapa CPU ringu). Wołane ponownie (inna skala / ziarno) przepisuje rekordy.
   */
  zbuduj(uklad, wycinek, wysokosc = () => 0) {
    const L = this.L;
    const R0 = L.radii.floorMid;
    this.wycinek = wycinek;
    const th = wycinek.theta;
    this.K.thC.value = th; this.K.cC.value = Math.cos(th); this.K.sC.value = Math.sin(th);
    this.K.sAbs0.value = ((th * R0) % L.circumference + L.circumference) % L.circumference;
    this.grupa.position.set(R0 * Math.cos(th), R0 * Math.sin(th), 0);
    // rekordy i kotwice (f64, względem kotwicy wycinka)
    const B = uklad.budynki;
    const nb = B.length;
    // płyty gruntu: na kwartał asfalt (kwartał + pół ulicy z każdej strony) i bruk albo zieleń (sam kwartał)
    const grunt = [];
    for (const kw of uklad.kwartaly) {
      const dl = kw.dl ?? kw.bok, gl = kw.gl ?? kw.bok, ul = kw.ulica;
      // asfalt: oczko + pół ulicy z każdej strony; chodnik (bruk): oczko; dziedziniec mieszkaniowy: zieleń w środku oczka
      grunt.push({ kw, g: 0, u: kw.u, v: kw.v, dl: dl + ul + 0.5, gl: gl + ul + 0.5, z: 1.6 });
      grunt.push({ kw, g: 1, u: kw.u, v: kw.v, dl, gl, z: 1.9 });
      const w = 30 * (uklad.siatka.skala || 1);
      if (kw.dziedziniec && dl > 2 * w && gl > 2 * w) grunt.push({ kw, g: 2, u: kw.u, v: kw.v, dl: dl - 2 * w, gl: gl - 2 * w, z: 2.1 });
    }
    const n = nb + grunt.length;
    this.n = n;
    this.nb = nb;
    this.rek = new Float32Array(n * REK);
    this.kot = new Float64Array(n * 4);   // x, y, z kotwicy, promień do kadru
    this.wymiar = new Float32Array(n * 2);
    this.modelIdx = new Int32Array(n);
    const nazwyModeli = [...this.modele.keys()];
    const idxModelu = new Map(nazwyModeli.map((m, i) => [m, i]));
    const tR = L.floor?.tangent?.r ?? 0, tZ = L.floor?.tangent?.z ?? 1, rB = L.radii.floorBottom - R0;
    const sk = uklad.siatka.skala;
    for (let i = 0; i < n; i++) {
      const gr = i >= nb ? grunt[i - nb] : null;
      const b = gr ? { u: gr.u, v: gr.v, kat: 0, ziarno: (i * 0.618) % 1, dl: gr.dl, gl: gr.gl, h: 60 * sk } : B[i];
      const mi = gr ? -2 - gr.g : idxModelu.get(b.model);
      this.modelIdx[i] = mi ?? -1;
      // rekord: tylko podniesienie nad terenem (teren czyta shader z mapy ringu); kotwica CPU (kadr) — z mapy CPU
      const nad = this.mapaTerenu ? 0 : wysokosc(b.u, b.v);
      const h0 = nad + (gr ? gr.z : NAD_GRUNTEM);
      const hCpu = wysokosc(b.u, b.v) + (gr ? gr.z : NAD_GRUNTEM);
      const o = i * REK;
      const r = this.rek;
      r[o] = b.u; r[o + 1] = b.v; r[o + 2] = h0; r[o + 3] = b.kat;
      r[o + 4] = b.ziarno; r[o + 5] = 0; r[o + 6] = 0; r[o + 7] = 0;
      if (gr) { r[o + 8] = gr.dl; r[o + 9] = gr.gl; r[o + 10] = 1; r[o + 11] = 3; } else { r[o + 8] = sk; r[o + 9] = sk; r[o + 10] = sk; r[o + 11] = 0; }
      r[o + 12] = b.h; r[o + 13] = Math.max(b.dl, b.gl); r[o + 14] = b.luk ? b.luk.kappa : 0; r[o + 15] = b.luk ? b.luk.yF : 0;
      // oczko pod budynkiem / płytą: środek i pół-rozmiar (bez oczka — sam punkt budynku)
      const kw = gr ? gr.kw : uklad.kwartaly[b.kwartal];
      if (kw) { r[o + 16] = kw.u; r[o + 17] = kw.v; r[o + 18] = 0.45 * (kw.dl ?? kw.bok); r[o + 19] = 0.45 * (kw.gl ?? kw.bok); }
      else { r[o + 16] = b.u; r[o + 17] = b.v; r[o + 18] = 0; r[o + 19] = 0; }
      this.wymiar[i * 2] = b.dl; this.wymiar[i * 2 + 1] = b.gl;
      const d = b.u / R0, roff = rB + tR * b.v + hCpu, rr = R0 + roff;
      const q = roff - rr * 2 * Math.sin(d / 2) ** 2, w = rr * Math.sin(d);
      const k = this.kot;
      k[i * 4] = Math.cos(th) * q - Math.sin(th) * w;
      k[i * 4 + 1] = Math.sin(th) * q + Math.cos(th) * w;
      k[i * 4 + 2] = L.z.botIn + tZ * b.v;
      k[i * 4 + 3] = Math.hypot(b.dl, b.gl) * 0.5 + b.h;
    }
    // partie: model × (blisko, daleko), bryła daleka, płyty gruntu
    for (const p of this.partie) { this.grupa.remove(p.mesh); p.g.dispose(); }
    this.partie = [];
    const ile = new Int32Array(nazwyModeli.length);
    for (let i = 0; i < nb; i++) if (this.modelIdx[i] >= 0) ile[this.modelIdx[i]]++;
    this.pModel = nazwyModeli.map((nm, mi) => {
      const d = this.modele.get(nm);
      const p0 = partia(d.lod0.geo, ile[mi], this.material, `ring-miasto ${nm} (blisko)`);
      const p1 = partia(d.lod1.geo, ile[mi], this.material, `ring-miasto ${nm} (daleko)`);
      p0.rodzaj = 0; p1.rodzaj = 1;
      this.partie.push(p0, p1);
      return { p0, p1 };
    });
    // bryła daleka: jedna partia na wszystkie budynki (rozciągnięcie do rzutu i wysokości w rekordzie)
    if (!this.brylaD) this.brylaD = brylaDaleka();
    const p2 = partia(this.brylaD.geo, nb, this.material, 'ring-miasto bryły dalekie');
    p2.rodzaj = 2;
    this.pDaleka = p2;
    this.partie.push(p2);
    // płyty gruntu (asfalt, bruk, zieleń) — po partii na rodzaj
    if (!this.plyty) this.plyty = RODZAJE_GRUNTU.map((g) => plytaGruntu(g));
    this.pGrunt = RODZAJE_GRUNTU.map((g, j) => {
      const pg = partia(this.plyty[j].geo, grunt.filter((x) => x.g === j).length, this.material, `ring-miasto grunt: ${g}`);
      pg.rodzaj = 3;
      this.partie.push(pg);
      return pg;
    });
    for (const p of this.partie) this.grupa.add(p.mesh);
    this.stat.instancje = nb;
    this.stat.plyty = grunt.length;
  }

  /** Siatki do rozgrzewki (licznik instancji ≥ 2 — WARIANT_INSTANCJI). */
  siatki() { return this.partie.map((p) => p.mesh); }

  ustawWlaczone(v) {
    this.wlaczone = !!v;
    this.grupa.visible = this.wlaczone;
    if (!this.wlaczone) this._ukryjDawne(false);
  }

  // dawne budynki miasta ringu na łuku wycinka: schowane (true) albo rysowane jak w grze (false) — tylko przy zmianie
  _ukryjDawne(ukryj) {
    const w = this.wycinek;
    if (!w || this._dawneUkryte === ukryj) return;
    this._dawneUkryte = ukryj;
    const pol = (w.dl / 2 + 120) / this.L.radii.floorMid;
    this.ring.setCityHide(ukryj ? [{ theta0: w.theta - pol, theta1: w.theta + pol }] : null);
    this.stat.dawneUkryte = ukryj;
  }

  /**
   * ŚWIATŁO WYCINKA (CPU, raz na klatkę; wzory brył ringu w punkcie środka wycinka, 60 j. nad podłogą): słońce ringu ponad
   * horyzontem habitatu (podłoga i kadłub zasłaniają je od dołu) × cień planety (`haloPlanetTransmit` bez atmosfery), noc
   * okien jak okna brył ringu (`makeHaloPrimFragment`), otoczenie i mgiełka między dniem i nocą.
   */
  swiatloWycinka(u) {
    const L = this.L, w = this.wycinek, S = SWIATLO_RING_MIASTO;
    const th = w.theta;
    const P = L.floorPoint(th * L.radii.floorMid, L.floor.length * 0.5, 60, this._pw || (this._pw = {}));
    const Ls = u.uSunDir.value;
    const dUL = L.sigma * (Math.cos(th) * Ls.x + Math.sin(th) * Ls.y);
    const pl = u.uPlanet.value;
    const ox = pl.x - P.x, oy = pl.y - P.y, oz = pl.z - P.z;
    const tc = ox * Ls.x + oy * Ls.y + oz * Ls.z;
    let trans = 1;
    if (tc > 0) {
      const d = Math.sqrt(Math.max(0, ox * ox + oy * oy + oz * oz - tc * tc));
      const wd = Math.max(tc * (u.uSunAngular?.value || 0.005), 2);
      const x = Math.min(1, Math.max(0, (d - (pl.w - wd)) / (2 * wd)));
      trans = x * x * (3 - 2 * x);
    }
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const vis = trans * ss(-0.02, 0.08, dUL);
    const dayG = trans * ss(-0.02, 0.12, dUL);
    const noc = (1 - ss(0.02, 0.25, vis * Math.max(dUL + 0.2, 0))) * (1 - 0.9 * dayG);
    this.slonce.intensity = S.slonce * vis;
    this.K.noc.value = noc;
    const dz = 1 - noc;
    const on = S.otoczenieNoc, od = S.otoczenieDzien, mn = S.mglaNoc, md = S.mglaDzien;
    this.K.otoczenieKol.value.set(on[0] * noc + od[0] * dz, on[1] * noc + od[1] * dz, on[2] * noc + od[2] * dz);
    this.K.mgla.value.set(md[0] * dz + mn[0] * noc, md[1] * dz + mn[1] * noc, md[2] * dz + mn[2] * noc, 1 / S.mglaZasieg);
    this.stat.noc = +noc.toFixed(3);
    this.stat.slonce = +vis.toFixed(3);
  }

  /** Co klatkę PO `ring.update` (uCamLocal, słońce ringu). `kamera` — kamera three tej klatki, `vh` — wysokość bufora [px]. */
  klatka(kamera, vh) {
    if (!this.wlaczone || !this.n) { for (const p of this.partie) p.mesh.visible = false; this._ukryjDawne(false); return; }
    const ring = this.ring;
    const u = ring.uniforms;
    // warstwy jak miasto ringu (ring przełącza je przy soczewce / pochyleniu)
    if (!this._wzorWarstw || !this._wzorWarstw.parent) {
      this._wzorWarstw = null;
      ring.group.traverse((o) => { if (!this._wzorWarstw && o.isMesh && o.name === 'HaloCity_garden') this._wzorWarstw = o; });
    }
    if (this._wzorWarstw) { const maska = this._wzorWarstw.layers.mask; for (const p of this.partie) p.mesh.layers.mask = maska; }
    // kamera względem kotwicy (f64)
    const cl = u.uCamLocal.value;
    const C = this.grupa.position;
    const cx = cl.x - C.x, cy = cl.y - C.y, cz = cl.z - C.z;
    this.K.camRel.value.set(cx, cy, cz);
    const pe = kamera.projectionMatrix.elements[5];
    const pixA = pe > 0 ? 2 / (pe * vh) : 1 / 1400;
    this.K.pixA.value = pixA;
    // wspólny zanik miasta (odległość kamery od podłogi — jak HaloCity.update)
    const L = this.L;
    const f = L.worldToFloor(cl.x, cl.y, cl.z, this._fl || (this._fl = {}));
    const dz = Math.max(L.z.botIn - cl.z, 0, cl.z - L.z.topIn);
    const camFloor = Math.hypot(Math.abs(f.alt), dz);
    const OK = OKNO_RING_MIASTO;
    const tt = Math.min(1, Math.max(0, (camFloor - OK.od) / (OK.do - OK.od)));
    const fade = 1 - tt * tt * (3 - 2 * tt);
    this.K.fade.value = fade;
    this.stat.odlegloscPodlogi = Math.round(camFloor);
    // z daleka łuk wraca do dawnego miasta ringu (ten sam obraz co dziś); blisko — dawne budynki schowane
    this._ukryjDawne(fade >= OK.oddaje);
    if (fade <= 0.001) { for (const p of this.partie) p.mesh.visible = false; this.stat.widoczne = 0; this.stat.rysunki = 0; this.stat.trojkaty = 0; this.stat.zanik = 0; return; }
    // słońce: kierunek ringu (lokalny) → świat
    this.grupa.updateWorldMatrix(true, false);
    ring.group.getWorldQuaternion(this._q);
    const Ld = this._v.copy(u.uSunDir.value).applyQuaternion(this._q).normalize();
    this.grupa.getWorldPosition(this.slonce.target.position);
    this.slonce.position.copy(this.slonce.target.position).addScaledVector(Ld, 10000);
    this.slonce.updateMatrixWorld();
    this.slonce.target.updateMatrixWorld();
    const sc = u.uSunColor.value;
    this.slonce.color.setRGB(sc.x, sc.y, sc.z);
    this.swiatloWycinka(u);
    // bryła widzenia w układzie kotwicy
    this._m.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse).multiply(this.grupa.matrixWorld);
    this._frustum.setFromProjectionMatrix(this._m);
    // wybór instancji do partii
    const LP = LOD_RING_MIASTO;
    const p01 = LP.blisko, p12 = LP.bryla, pas = LP.pasmo;
    for (const p of this.partie) p.n = 0;
    const k = this.kot, r = this.rek;
    const bx = this.K.bldPx.value.x;
    let wid = 0;
    const sph = this._sph || (this._sph = new THREE.Sphere());
    for (let i = 0; i < this.n; i++) {
      const mi = this.modelIdx[i];
      if (mi === -1) continue;
      const dx = k[i * 4] - cx, dy = k[i * 4 + 1] - cy, dz2 = k[i * 4 + 2] - cz;
      const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz2 * dz2));
      const jp = dist * pixA;
      if ((r[i * REK + 12] / jp) * fade < bx * 0.95) continue;
      sph.center.set(k[i * 4], k[i * 4 + 1], k[i * 4 + 2]);
      sph.radius = k[i * 4 + 3];
      if (!this._frustum.intersectsSphere(sph)) continue;
      if (mi < -1) { const p = this.pGrunt[-2 - mi]; p.sel[p.n++] = i; continue; }
      wid++;
      const pxD = r[i * REK + 13] / jp;
      const pm = this.pModel[mi];
      if (pxD > p01 * pas * 0.97) { const p = pm.p0; p.sel[p.n++] = i; }
      if (pxD < p01 * 1.03 && pxD > p12 * pas * 0.97) { const p = pm.p1; p.sel[p.n++] = i; }
      if (pxD < p12 * 1.03) { const p = this.pDaleka; p.sel[p.n++] = i; }
    }
    // przepisanie rekordów partii (tylko zakres użyty)
    let rys = 0, tr = 0;
    this.stat.blisko = this.stat.daleko = this.stat.bryla = 0;
    for (const p of this.partie) {
      const d = p.data;
      // wybór bez zmian (ta sama lista) — bez przepisu i wysyłki
      let zmiana = p.n !== p.nPop;
      if (!zmiana) for (let j = 0; j < p.n; j++) if (p.sel[j] !== p.pop[j]) { zmiana = true; break; }
      if (zmiana) { p.pop.set(p.sel.subarray(0, p.n)); p.nPop = p.n; }
      for (let j = 0; zmiana && j < p.n; j++) {
        const i = p.sel[j], o = i * REK, q = j * REK;
        for (let c = 0; c < REK; c++) d[q + c] = r[o + c];
        d[q + 11] = p.rodzaj;
        if (p.rodzaj === 2) {
          // rzut bryły dalekiej trochę mniejszy niż model (cokoły, wnęki) — wysokość ~0,8 szczytu (iglice, maszty)
          d[q + 8] = this.wymiar[i * 2] * 0.94;
          d[q + 9] = this.wymiar[i * 2 + 1] * 0.94;
          d[q + 10] = r[o + 12] * 0.8;
        }
      }
      if (zmiana && p.n > 0) {
        p.buf.clearUpdateRanges();
        p.buf.addUpdateRange(0, p.n * REK);
        p.buf.needsUpdate = true;
      }
      p.g.instanceCount = p.n;
      p.mesh.visible = p.n > 0;
      if (p.n > 0) { rys++; tr += p.trojkaty * p.n; }
      if (p.rodzaj === 0) this.stat.blisko += p.n; else if (p.rodzaj === 1) this.stat.daleko += p.n; else if (p.rodzaj === 2) this.stat.bryla += p.n;
    }
    this.stat.widoczne = wid;
    this.stat.rysunki = rys;
    this.stat.trojkaty = tr;
    this.stat.zanik = +fade.toFixed(3);
  }
}
