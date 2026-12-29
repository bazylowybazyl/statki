// LASY I DRZEWA GATUNKÓW — OBRAZ (strona złożonego miasta, `dema/miasto-razem.html`; plan: `src/game/cityPlan/lasy.js`,
// grunt pod lasem — `src/3d/miasto/gruntMiasta3D.js`, `pokrycie`). Modele z zestawu z Blendera `dema/propy-miasta/modele/
// drzewa-<styl>.glb` (umowa `drzewa-1`: węzły `drzewo__<gatunek>-<wariant>__lod<k>`, k = 0 model, 1 uproszczony,
// 2 bryła korony; COLOR_0: R ton, G id materiału palety drzew, B waga kołysania).
//
// Partie: na każdą pozycję katalogu (gatunek-wariant) JEDEN `InstancedInterleavedBuffer` (rekord 8 liczb: iA = (x, y,
// z, kąt), iB = (skala, odcień, ziarno, waga przerzedzenia)) i TRZY siatki LOD (`Mesh` + `InstancedBufferGeometry`,
// pułapka 24) na tym samym buforze — rysuje się poziom pasma zoomu, reszta ukryta. JEDEN lekki materiał TSL (graf raz):
// obrót wokół pionu, skala (× `uSkalaRzadka` dla drzew lasu przy przerzedzeniu), kołysanie × COLOR_0.B × `uWiatr`;
// barwa = paleta[id] × (1 + ton · k) × odcień egzemplarza (zieleń) × plamistość liści; światło nieba w emisji jak propy
// (`NIEBO`). Bez okien, lamp, wody i odbić.
//
// Źródła: (1) drzewa wypełnień (`rodzina: 'las'` — trawniki, parki, wyspy rond; zawsze w całości), (2) KOMÓRKI LASU
// (`drzewaKomorki`) liczone leniwie wokół kadru w budżecie czasu klatki (co najmniej jedna na klatkę, zegar po kroku),
// z pamięcią (limit liczby drzew). Rekordy komórki są gotowe (pogrupowane wg pozycji katalogu, w grupie po randze), więc
// przepisanie okna to kopiowanie `TypedArray.set` prefiksu rangi każdej grupy. OKNO — prostokąt widocznego gruntu
// + zapas (kamera ortograficzna, północ u góry, bez obrotu). Poziom szczegółu i przerzedzenie są globalne z zoomu
// [px/m] (`LASY_OBRAZ`).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  Fn, attribute, clamp, cos, dot, float, floor, fract, fwidth, int, max, mix, normalLocal, normalWorld, positionGeometry,
  positionWorld, round, sin, smoothstep, uniform, uniformArray, varying, vec2, vec3, vec4
} from 'three/tsl';
import { NIEBO } from '../propy-miasta/material.js';
import { drzewaKomorki, LASY } from '../../src/game/cityPlan/lasy.js';

/** Nastawy obrazu lasów (pasma zoomu [px/m] z histerezą, okno, budżet). */
export const LASY_OBRAZ = Object.freeze({
  lod0: 5.0,              // od tylu px/m — LOD0 (model); 5120 × 1440, 60% lasu: ~6,4 tys. drzew × ~400 tr. ≈ 2,6 mln
  lod1: 2.2,              // od tylu — LOD1 (~110 tr.); przy 2,2: ~33 tys. drzew ≈ 3,6 mln tr. (próg z budżetu 4 mln)
  histereza: 0.06,        // ± ułamek progu (bez migania pasma przy zoomie na granicy)
  rzadkoOd: 1.5,          // poniżej — przerzedzenie f = (zoom / 1,5)² przez prefiks rangi komórek
  skalaMaks: 1.8,         // korony przerzedzonego lasu × min(skalaMaks, 1 / √f)
  wylaczOd: 0.3,          // poniżej — drzewa wyłączone (zostaje barwa koron w gruncie)
  pikselMin: 3,           // pozycja od zoomu, przy którym ma ≥ tyle px (krzewy, podszyt)
  krokF: 4,               // f kwantowane w potęgach 2^(1/krokF) (przepisanie okna nie przy każdym ruchu kółka)
  zapasOkna: 0.35,        // zapas okna = ułamek większego półboku widocznego prostokąta…
  zapasMin: 260, zapasMaks: 1600,  // …w granicach [m]
  // RYSOWANY prostokąt (instancje) = widok + margines (ułamek większego półboku, ≥ `marginesMin` — drzewo 50 m na
  // południe od dołu kadru sięga koroną w kadr: wysokość × tg 40°); komórki zapasu okna są policzone, nie rysowane
  margines: 0.08, marginesMin: 55,
  budzetMs: 3,            // liczenie komórek w klatce [ms] (co najmniej jedna)
  przepiszCoMs: 150,      // nowe komórki poza widokiem — przepisanie okna najwyżej co tyle
  pamiecDrzew: 2500000,   // limit drzew w pamięci komórek (wypieranie najdalszych poza oknem)
  wiatr: 1.0,             // kołysanie (0 — bez); na LOD2 zawsze 0
  cienDaleki: true,       // LOD2 rzuca cień (A/B kosztu: `__drogi.lasy.cien(false)`)
  nocKorony: 2.4          // mnożnik światła nieba na drzewach nocą (księżyc)
});

const REKORD = 8;
const MAKS_MAT = 16;

/** Zestaw drzew stylu: { manifest, geometrie: Map(nazwa węzła → geometria w układzie Blendera, +Z góra) }. */
export async function wczytajZestawDrzew(styl = 'neon', uwaga = () => {}) {
  const baza = `/dema/propy-miasta/modele/drzewa-${styl}`;
  const odp = await fetch(`${baza}.json`);
  if (!odp.ok) throw new Error(`brak ${baza}.json (HTTP ${odp.status})`);
  const manifest = await odp.json();
  if (manifest.umowa !== 'drzewa-1') uwaga(`drzewa ${styl}: umowa ${manifest.umowa} (oczekiwana drzewa-1)`);
  const gltf = await new GLTFLoader().loadAsync(`${baza}.glb`);
  const geometrie = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    g.rotateX(Math.PI / 2);                       // glTF (+Y góra) → układ Blendera (+Z góra), jak propy
    if (!g.getAttribute('color')) uwaga(`drzewa ${styl}: ${o.name} bez COLOR_0`);
    const nazwa = o.name || o.parent?.name;
    geometrie.set(nazwa, g);
    // węzeł z siatką-dzieckiem: także nazwa rodzica (eksporter Blendera nazywa siatkę jak obiekt)
    if (o.parent?.name && !geometrie.has(o.parent.name)) geometrie.set(o.parent.name, g);
  });
  return { manifest, geometrie };
}

// ------------------------------------------------------------------------------------------------ materiał

const hasz31 = (p) => {
  const p3 = fract(p.mul(0.1031));
  const q = p3.add(dot(p3, p3.zyx.add(31.32)));
  return fract(q.x.add(q.y).mul(q.z));
};
function szum3(p) {
  const i = floor(p).toVar(), f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0)).toVar();
  const h = (x, y, z) => hasz31(i.add(vec3(x, y, z)));
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y),
    mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y), u.z);
}

/** Uniformy materiału drzew (paleta z manifestu — `wczytajPalete`). */
export function utworzUniformyDrzew() {
  const zera = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));
  return {
    uNoc: uniform(0), uCzas: uniform(0), uWiatr: uniform(0), uSkalaRzadka: uniform(1), uTonK: uniform(0.35),
    uPal: uniformArray(zera(MAKS_MAT), 'vec4').setName('drMatBarwa'),
    uPar: uniformArray(zera(MAKS_MAT), 'vec4').setName('drMatPar')
  };
}
/** Paleta drzew manifestu: barwa (rgb) + szorstkość (w), `zielen` (x drugiej tablicy), `tonK`. */
export function wczytajPalete(U, manifest) {
  const pb = U.uPal.array, pp = U.uPar.array;
  for (let i = 0; i < MAKS_MAT; i++) { pb[i].set(0.1, 0.16, 0.06, 0.88); pp[i].set(1, 0, 0, 0); }
  for (const m of manifest.materialy || []) {
    const i = m.id | 0;
    if (i < 0 || i >= MAKS_MAT || !Array.isArray(m.barwa)) continue;
    pb[i].set(m.barwa[0], m.barwa[1], m.barwa[2], Number.isFinite(m.szorstkosc) ? m.szorstkosc : 0.88);
    pp[i].set(m.zielen ? 1 : 0, 0, 0, 0);
  }
  if (Number.isFinite(manifest.tonK)) U.uTonK.value = manifest.tonK;
}

/** Materiał drzew (graf RAZ). */
export function utworzMaterialDrzew(U, pozycja = positionWorld) {
  const iA = attribute('iA', 'vec4');
  const iB = attribute('iB', 'vec4');
  const kol = attribute('color', 'vec4');
  // — wierzchołki: skala (× przerzedzenie), kołysanie (× waga COLOR_0.B, rośnie z wysokością), obrót, przesunięcie;
  //   pass cienia bierze ten sam `positionNode`
  const positionNode = Fn(() => {
    const c = cos(iA.w).toVar(), s = sin(iA.w).toVar();
    const sk = iB.x.mul(mix(float(1.0), U.uSkalaRzadka, iB.w)).toVar();
    const p = positionGeometry.mul(sk).toVar();
    const faza = U.uCzas.mul(1.6).add(iB.z.mul(6.2832)).toVar();
    const amp = kol.z.mul(U.uWiatr).mul(p.z.mul(0.018).add(0.03)).toVar();
    const wx = sin(faza).mul(amp), wy = sin(faza.mul(0.73).add(1.9)).mul(amp.mul(0.6));
    const n = attribute('normal', 'vec3');
    normalLocal.assign(vec3(n.x.mul(c).sub(n.y.mul(s)), n.x.mul(s).add(n.y.mul(c)), n.z));
    return vec3(p.x.mul(c).sub(p.y.mul(s)).add(iA.x).add(wx), p.x.mul(s).add(p.y.mul(c)).add(iA.y).add(wy), p.z.add(iA.z));
  })();
  const vB = varying(iB, 'vDrB').setInterpolation('flat');
  const idF = round(kol.y.mul(15.0)).toVar('drIdM');
  const id = int(idF);
  const ton = kol.x.mul(2.0).sub(1.0);
  // pochodne na początku (bez rozgałęzień): plamistość liści gaśnie, gdy piksel > ~0,4 m
  const pW = pozycja.toVar('drPozW');
  const wP = max(fwidth(pW.xy), vec2(1e-4)).toVar('drWP');
  const ww = max(wP.x, wP.y);
  const nW = normalWorld.normalize().toVar('drNorW');

  const barwa = Fn(() => {
    const mat = U.uPal.element(id).toVar();
    const ziel = U.uPar.element(id).x.toVar();
    const plam = szum3(pW.mul(0.85).add(vec3(vB.z.mul(37.0), 0.0, 0.0)));
    const plamy = mix(float(1.0), float(0.76).add(plam.mul(0.48)), float(1.0).sub(smoothstep(0.15, 0.45, ww)));
    const odc = mix(vec3(0.84, 1.0, 1.16), vec3(1.2, 1.07, 0.72), clamp(vB.y.mul(0.5).add(0.5), 0.0, 1.0));
    const jas = float(1.0).add(ton.mul(U.uTonK));
    return vec4(mat.rgb.mul(jas).mul(mix(vec3(1.0), odc.mul(plamy), ziel)), mat.w);
  })().toVar('drBarwa');

  // — światło nieba (te same stałe i wzór co propy — jasność zgodna z drzewami propów i trawnikiem obok)
  const emisja = Fn(() => {
    const N = (k) => mix(vec3(...NIEBO[k][0]), vec3(...NIEBO[k][1]), U.uNoc);
    const irr = mix(mix(N('otoczenieSciana'), N('otoczenieGora'), max(nW.z, 0.0)), N('otoczenieDol'), max(nW.z.negate(), 0.0));
    // noc: korony w świetle księżyca jaśniejsze niż sama łuna nieba (las i park nie są czarną plamą obok ulic)
    return barwa.rgb.mul(irr).mul(U.uNoc.mul(LASY_OBRAZ.nocKorony - 1).add(1.0));
  })();

  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'drzewa lasów (partia)';
  m.map = null;                  // pułapka 17: pass cienia
  m.positionNode = positionNode;
  m.colorNode = vec4(barwa.rgb, 1.0);
  m.roughnessNode = barwa.a;
  m.metalnessNode = float(0.0);
  m.emissiveNode = emisja;
  return m;
}

// ------------------------------------------------------------------------------------------------ partie i okno

const KL = (kx, ky) => (kx + 32768) * 65536 + (ky + 32768);
const ziarnoPoz = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };

/**
 * Lasy. `zestaw` — `wczytajZestawDrzew`, `katalog` — `katalogDrzew(manifest)`, `mapa` — `mapaLasow(plan)` (null — tylko
 * drzewa wypełnień), `drzewa` — propy wypełnień `rodzina: 'las'` ({ gatunek, wariant, x, y, z, kat, skala, ziarno }),
 * `zegar` — ms (budżet klatki; testy wstrzykują). `zastap(wpis)` → true: pozycję katalogu rysuje INNY moduł (strona
 * budowy: drzewa liściaste z kartek, `drzewaLiscie3D`) — jej rekordy okna liczą się jak zwykle, siatki się nie rysują,
 * a po każdym przepisaniu `poPrzepisaniu([{ wpis, rek, n }])` oddaje rekordy (8 liczb jak niżej). Bez `zastap` — jak
 * dawniej. Zwraca { grupa, U, material, N, ustawWidok, klatka, przygotuj, wymusInstancje, ustawNoc, czas, cien, stats }.
 */
export function utworzLasy({ zestaw, katalog, mapa = null, drzewa = [], uwaga = () => {}, N: N0 = LASY_OBRAZ, zegar = () => performance.now(), P = LASY, zastap = null, poPrzepisaniu = null, pozycja }) {
  const N = { ...N0 };            // nastawy w biegu (A/B: `__drogi.lasy.N`)
  const U = utworzUniformyDrzew();
  wczytajPalete(U, zestaw.manifest);
  const material = utworzMaterialDrzew(U, pozycja);
  const grupa = new THREE.Group();
  grupa.name = 'lasy';
  const nW = katalog.wpisy.length;
  let wzrosty = 0;               // wzrosty pojemności buforów instancji (licznik do stats)

  // — partie: pozycja katalogu → bufor instancji + trzy siatki LOD
  const partie = katalog.wpisy.map((w, i) => {
    const geo = [0, 1, 2].map((k) => zestaw.geometrie.get(w.lod?.[k]?.wezel || `drzewo__${w.nazwa}__lod${k}`) || null);
    if (!geo[0]) { uwaga(`lasy: w zestawie brak modelu ${w.nazwa}`); return null; }
    for (let k = 1; k < 3; k++) if (!geo[k]) geo[k] = geo[k - 1];
    const pa = { i, wpis: w, cap: 0, dane: null, bufor: null, iA: null, iB: null, n: 0, geo, siatki: [null, null, null], trojkaty: [], zastap: !!(zastap && zastap(w)) };
    for (let k = 0; k < 3; k++) pa.trojkaty.push((geo[k].index ? geo[k].index.count : geo[k].getAttribute('position').count) / 3);
    // od zoomu, przy którym model ma ≥ pikselMin px (rzut albo wysokość w pochylonym kadrze); drzewa — od `wylaczOd`
    pa.minZoom = Math.max(N.wylaczOd, N.pikselMin / Math.max(2 * w.rKorony, 0.64 * w.wysokosc, 0.5));
    pojemnosc(pa, 512);
    return pa;
  });

  /**
   * Bufor instancji o pojemności ≥ n: nowy bufor, nowe geometrie i NOWE siatki (ten sam materiał i układ atrybutów —
   * ten sam pipeline). AGENT: podmiana atrybutów na tej samej siatce w three r183 nie wystarcza — `setGeometry` obiektu
   * renderu nie zeruje `vertexBuffers` i rysunek wiąże stary (za mały) bufor (błąd walidacji „Instance range … requires
   * a larger buffer”). Starych geometrii nie zwalniamy (`dispose` usunąłby wspólne bufory pozycji modelu).
   */
  function pojemnosc(pa, n) {
    if (pa.cap >= n) return;
    let cap = Math.max(512, pa.cap);
    while (cap < n) cap *= 2;
    const dane = new Float32Array(cap * REKORD);
    if (pa.dane) dane.set(pa.dane.subarray(0, pa.n * REKORD));
    const bufor = new THREE.InstancedInterleavedBuffer(dane, REKORD, 1);
    const iA = new THREE.InterleavedBufferAttribute(bufor, 4, 0), iB = new THREE.InterleavedBufferAttribute(bufor, 4, 4);
    for (let k = 0; k < 3; k++) {
      const g = pa.geo[k], ig = new THREE.InstancedBufferGeometry();
      for (const a of ['position', 'normal', 'color']) if (g.getAttribute(a)) ig.setAttribute(a, g.getAttribute(a));
      if (g.index) ig.setIndex(g.index);
      ig.setAttribute('iA', iA); ig.setAttribute('iB', iB);
      const stara = pa.siatki[k];
      ig.instanceCount = stara ? stara.geometry.instanceCount : 0;
      const mesh = new THREE.Mesh(ig, material);
      mesh.name = `lasy: ${pa.wpis.nazwa} lod${k}`;
      mesh.frustumCulled = false;
      mesh.castShadow = stara ? stara.castShadow : k < 2 || N.cienDaleki;
      mesh.receiveShadow = true;
      mesh.visible = stara ? stara.visible : false;
      mesh.matrixAutoUpdate = false;
      if (stara) grupa.remove(stara);
      grupa.add(mesh);
      pa.siatki[k] = mesh;
    }
    Object.assign(pa, { cap, dane, bufor, iA, iB });
    wzrosty++;
  }

  /** Rekordy komórki z listy drzew (pogrupowane wg pozycji katalogu, w grupie po randze — lista już jest po randze). */
  function rekordyKomorki(kom, rzadka, zDomyslne = 0) {
    const n = kom.n, grupy = new Int32Array(nW * 2);
    for (let q = 0; q < n; q++) grupy[kom.wpis[q] * 2 + 1]++;
    let s = 0;
    for (let w = 0; w < nW; w++) { grupy[w * 2] = s; s += grupy[w * 2 + 1]; }
    const poz = new Int32Array(nW);
    const rek = new Float32Array(n * REKORD), rangi = new Float32Array(n);
    for (let q = 0; q < n; q++) {
      const w = kom.wpis[q], j = grupy[w * 2] + poz[w]++, o = j * REKORD;
      const x = kom.x[q], y = kom.y[q];
      rek[o] = x; rek[o + 1] = y; rek[o + 2] = kom.z ? kom.z[q] : zDomyslne; rek[o + 3] = kom.kat[q];
      rek[o + 4] = kom.skala[q]; rek[o + 5] = kom.odcien[q]; rek[o + 6] = ziarnoPoz(x, y); rek[o + 7] = rzadka;
      rangi[j] = kom.ranga[q];
    }
    return { rek, rangi, grupy, n };
  }

  // — drzewa wypełnień w komórkach tej samej kratki (zawsze w całości: ranga 0, bez przerzedzenia)
  const K = P.komorka;
  const miejskie = new Map();
  /** Drzewa wypełnień → komórki `miejskie` (od nowa); strona budowy woła to po każdej zmianie stref (`ustawMiejskie`). */
  function liczMiejskie(drzewa) {
    miejskie.clear();
    const wg = new Map();
    let brak = 0;
    for (const t of drzewa) {
      const g = katalog.wg[t.gatunek];
      if (!g) { brak++; continue; }
      const wpis = g.wpisy[Math.max(0, Math.min(g.wpisy.length - 1, (t.wariant | 0) - 1))];
      if (!partie[wpis]) continue;
      const k = KL(Math.floor(t.x / K), Math.floor(t.y / K));
      if (!wg.has(k)) wg.set(k, []);
      wg.get(k).push({ ...t, wpis });
    }
    if (brak) uwaga(`lasy: ${brak} drzew wypełnień spoza katalogu gatunków`);
    for (const [k, l] of wg) {
      const n = l.length, kom = { n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), wpis: new Uint8Array(n), skala: new Float32Array(n), kat: new Float32Array(n), odcien: new Float32Array(n), ranga: new Float32Array(n) };
      l.forEach((t, q) => { kom.x[q] = t.x; kom.y[q] = t.y; kom.z[q] = t.z || 0; kom.wpis[q] = t.wpis; kom.skala[q] = t.skala || 1; kom.kat[q] = t.kat || 0; kom.odcien[q] = (ziarnoPoz(t.ziarno * 977, t.x) - 0.5) * 1.6; });
      miejskie.set(k, rekordyKomorki(kom, 0));
    }
  }
  liczMiejskie(drzewa);
  let liczbaMiejskich = drzewa.length;

  // — komórki lasu (pamięć) i okno
  const komorki = new Map();      // klucz → { kx, ky, rangaMaks, rek, rangi, grupy, n }
  let drzewWPamieci = 0;
  const okno = { x0: NaN, y0: NaN, x1: NaN, y1: NaN, kx0: 0, ky0: 0, kx1: -1, ky1: -1, kolejka: [], wsk: 0, widok: null };
  const stan = { zoom: 0, lod: -1, f: 1, fq: 1, aktywne: false, brudne: true, przepisano: -1e9, przepisania: 0, msPrzepisania: 0, msKomorek: 0, komorekKlatki: 0, instancje: 0, trojkaty: 0, rysunki: 0 };

  const pasmoLod = (zoom, poprz) => {
    const h = N.histereza;
    const p0 = poprz === 0 ? N.lod0 * (1 - h) : N.lod0 * (1 + h);
    const p1 = poprz <= 1 && poprz >= 0 ? N.lod1 * (1 - h) : N.lod1 * (1 + h);
    return zoom >= p0 ? 0 : zoom >= p1 ? 1 : 2;
  };
  const kwantF = (f) => (f >= 1 ? 1 : Math.min(1, Math.pow(2, Math.ceil(Math.log2(f) * N.krokF) / N.krokF)));

  /** Okno komórek wokół prostokąta widoku; kolejka liczenia od środka widoku. */
  function ustawOkno(cx, cy, pw, ph) {
    const zap = Math.min(N.zapasMaks, Math.max(N.zapasMin, Math.max(pw, ph) * N.zapasOkna));
    okno.x0 = cx - pw - zap; okno.x1 = cx + pw + zap; okno.y0 = cy - ph - zap; okno.y1 = cy + ph + zap;
    okno.zapas = zap;
    if (mapa) {
      // tylko komórki na prostokącie mapy
      const mx0 = mapa.x0, my0 = mapa.y0, mx1 = mapa.x0 + mapa.W * mapa.krok, my1 = mapa.y0 + mapa.H * mapa.krok;
      okno.kx0 = Math.floor(Math.max(okno.x0, mx0) / K); okno.kx1 = Math.floor(Math.min(okno.x1, mx1 - 1e-3) / K);
      okno.ky0 = Math.floor(Math.max(okno.y0, my0) / K); okno.ky1 = Math.floor(Math.min(okno.y1, my1 - 1e-3) / K);
    } else { okno.kx0 = Math.floor(okno.x0 / K); okno.kx1 = Math.floor(okno.x1 / K); okno.ky0 = Math.floor(okno.y0 / K); okno.ky1 = Math.floor(okno.y1 / K); }
    const kol = [];
    for (let ky = okno.ky0; ky <= okno.ky1; ky++) for (let kx = okno.kx0; kx <= okno.kx1; kx++) {
      const dx = (kx + 0.5) * K - cx, dy = (ky + 0.5) * K - cy;
      const wid = Math.abs(dx) <= pw + K && Math.abs(dy) <= ph + K;
      kol.push([wid ? 0 : 1, dx * dx + dy * dy, kx, ky]);
    }
    kol.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    okno.kolejka = kol;
    okno.wsk = 0;
    okno.widok = { x0: cx - pw, x1: cx + pw, y0: cy - ph, y1: cy + ph };
    stan.brudne = true;
  }

  /** Komórka (kx, ky) z rangą co najmniej `rMin`: liczy, gdy brak albo za mało. Zwraca true, gdy liczyła. */
  function policz(kx, ky, rMin) {
    const k = KL(kx, ky);
    const c = komorki.get(k);
    if (c && c.rangaMaks >= rMin) return false;
    const rangaMaks = rMin >= 0.5 ? 1 : Math.min(1, rMin * 2);
    const kom = drzewaKomorki(mapa, katalog, kx, ky, { rangaMaks, P });
    const r = rekordyKomorki(kom, 1);
    if (c) drzewWPamieci -= c.n;
    komorki.set(k, { kx, ky, rangaMaks, ...r });
    drzewWPamieci += r.n;
    return true;
  }
  const wOknie = (c) => c.kx >= okno.kx0 && c.kx <= okno.kx1 && c.ky >= okno.ky0 && c.ky <= okno.ky1;
  /** Wypieranie: komórki poza oknem, najdalsze najpierw, aż pamięć ≤ limit. */
  function wypieraj() {
    if (drzewWPamieci <= N.pamiecDrzew) return;
    const cx = (okno.x0 + okno.x1) / 2, cy = (okno.y0 + okno.y1) / 2;
    const poza = [...komorki.entries()].filter(([, c]) => !wOknie(c)).map(([k, c]) => [((c.kx + 0.5) * K - cx) ** 2 + ((c.ky + 0.5) * K - cy) ** 2, k, c]).sort((a, b) => b[0] - a[0]);
    for (const [, k, c] of poza) { if (drzewWPamieci <= N.pamiecDrzew) break; komorki.delete(k); drzewWPamieci -= c.n; }
  }

  /**
   * Przepisanie buforów: komórki lasu (prefiks rangi f każdej grupy) i drzewa wypełnień przecinające RYSOWANY prostokąt —
   * komórka w całości w prostokącie: kopiowanie gotowych rekordów (`TypedArray.set`), komórka na brzegu: rekord po
   * rekordzie z testem położenia.
   */
  function przepisz() {
    const t0 = zegar();
    const fq = stan.fq, lod = stan.lod, akt = stan.aktywne, R = okno.rys;
    const zrodla = [];
    if (akt && R) {
      const kx0 = Math.max(okno.kx0, Math.floor(R.x0 / K)), kx1 = Math.min(okno.kx1, Math.floor(R.x1 / K));
      const ky0 = Math.max(okno.ky0, Math.floor(R.y0 / K)), ky1 = Math.min(okno.ky1, Math.floor(R.y1 / K));
      for (let ky = ky0; ky <= ky1; ky++) for (let kx = kx0; kx <= kx1; kx++) {
        const k = KL(kx, ky);
        const cala = kx * K >= R.x0 && (kx + 1) * K <= R.x1 && ky * K >= R.y0 && (ky + 1) * K <= R.y1;
        const c = mapa ? komorki.get(k) : null;
        if (c && c.n) zrodla.push([c, fq, cala]);
        const m = miejskie.get(k);
        if (m) zrodla.push([m, 2, cala]);
      }
    }
    const liczby = new Int32Array(nW);
    const prefiks = (c, w, f) => {
      const s = c.grupy[w * 2], n = c.grupy[w * 2 + 1];
      if (f >= 1) return n;
      let a = s, b = s + n;
      while (a < b) { const m = (a + b) >> 1; if (c.rangi[m] < f) a = m + 1; else b = m; }
      return a - s;
    };
    for (const [c, f] of zrodla) for (let w = 0; w < nW; w++) if (c.grupy[w * 2 + 1]) liczby[w] += prefiks(c, w, f);
    stan.instancje = 0; stan.trojkaty = 0; stan.rysunki = 0; stan.zastapione = 0;
    for (let w = 0; w < nW; w++) {
      const pa = partie[w];
      if (!pa) continue;
      const widac = akt && stan.zoom >= pa.minZoom;
      let n = widac ? liczby[w] : 0;            // górna granica (prefiksy całych komórek); po kopiowaniu — liczba wpisanych
      if (n > pa.cap) pojemnosc(pa, n);
      let off = 0;
      if (n) {
        const d = pa.dane;
        for (const [c, f, cala] of zrodla) {
          const cnt = c.grupy[w * 2 + 1] ? prefiks(c, w, f) : 0;
          if (!cnt) continue;
          const s = c.grupy[w * 2];
          if (cala) { d.set(c.rek.subarray(s * REKORD, (s + cnt) * REKORD), off * REKORD); off += cnt; continue; }
          const r = c.rek;
          for (let q = s; q < s + cnt; q++) {
            const o = q * REKORD, x = r[o], y = r[o + 1];
            if (x < R.x0 || x > R.x1 || y < R.y0 || y > R.y1) continue;
            d.set(r.subarray(o, o + REKORD), off * REKORD);
            off++;
          }
        }
        if (off && !pa.zastap) {
          pa.bufor.clearUpdateRanges();
          pa.bufor.addUpdateRange(0, off * REKORD);
          pa.bufor.needsUpdate = true;
        }
      }
      n = off;
      pa.n = n;
      for (let k = 0; k < 3; k++) {
        const m = pa.siatki[k], tak = n > 0 && k === lod && !pa.zastap;
        m.visible = tak;
        m.geometry.instanceCount = tak ? n : 0;
      }
      if (pa.zastap) stan.zastapione += n;
      else if (n) { stan.instancje += n; stan.trojkaty += n * pa.trojkaty[lod]; stan.rysunki++; }
    }
    stan.brudne = false;
    stan.przepisano = t0;
    stan.przepisania++;
    stan.msPrzepisania = zegar() - t0;
    if (poPrzepisaniu) poPrzepisaniu(partie.filter((p) => p && p.zastap).map((p) => ({ wpis: p.wpis, rek: p.dane, n: p.n })));
  }

  /**
   * Kadr: środek widocznego gruntu (cx, cy), półboki widocznego prostokąta pw (x), ph (y) [m], zoom [px/m]. Ustala
   * pasmo, przerzedzenie i okno (przeliczenie okna, gdy widok podchodzi pod brzeg okna na pół zapasu).
   */
  function ustawWidok(cx, cy, pw, ph, zoom) {
    stan.zoom = zoom;
    const lod = pasmoLod(zoom, stan.lod);
    const akt = zoom >= N.wylaczOd * (stan.aktywne ? 1 - N.histereza : 1 + N.histereza);
    const f = zoom >= N.rzadkoOd ? 1 : (zoom / N.rzadkoOd) ** 2;
    const fq = kwantF(f);
    if (lod !== stan.lod || akt !== stan.aktywne || fq !== stan.fq) {
      stan.lod = lod; stan.aktywne = akt; stan.f = f;
      if (fq > stan.fq) okno.wsk = 0;             // potrzeba dłuższego prefiksu — komórki do dopełnienia
      stan.fq = fq;
      stan.brudne = true;
      U.uSkalaRzadka.value = Math.min(N.skalaMaks, 1 / Math.sqrt(fq));
      U.uWiatr.value = lod < 2 ? N.wiatr : 0;
    }
    const g = Number.isFinite(okno.x0) ? okno.zapas * 0.5 : 0;
    if (!Number.isFinite(okno.x0) || cx - pw < okno.x0 + g || cx + pw > okno.x1 - g || cy - ph < okno.y0 + g || cy + ph > okno.y1 - g
      || (okno.x1 - okno.x0) > 2.6 * (pw + Math.min(N.zapasMaks, Math.max(N.zapasMin, Math.max(pw, ph) * N.zapasOkna)))) {
      ustawOkno(cx, cy, pw, ph);
    } else okno.widok = { x0: cx - pw, x1: cx + pw, y0: cy - ph, y1: cy + ph };
    // rysowany prostokąt: widok + margines; nowy, gdy widok zbliży się na pół marginesu do jego brzegu albo jest za duży
    const mR = Math.max(N.marginesMin, Math.max(pw, ph) * N.margines), Rr = okno.rys, pol = mR * 0.5;
    if (!Rr || cx - pw - pol < Rr.x0 || cx + pw + pol > Rr.x1 || cy - ph - pol < Rr.y0 || cy + ph + pol > Rr.y1 || (Rr.x1 - Rr.x0) > 2 * (pw + 2.5 * mR)) {
      okno.rys = { x0: cx - pw - mR, x1: cx + pw + mR, y0: cy - ph - mR, y1: cy + ph + mR };
      stan.brudne = true;
    }
  }

  /**
   * Klatka: komórki okna w budżecie `budzetMs` (co najmniej jedna, zegar po kroku), wypieranie, przepisanie okna
   * (od razu, gdy doszła komórka w widoku albo zmieniło się pasmo; komórki zapasu — najwyżej co `przepiszCoMs`).
   * Zwraca true po przepisaniu (strona odświeża mapę cienia).
   */
  function klatka() {
    const t0 = zegar();
    let n = 0, wWidoku = false;
    if (mapa && stan.aktywne) {
      const rMin = stan.fq;
      while (okno.wsk < okno.kolejka.length) {
        const [wid, , kx, ky] = okno.kolejka[okno.wsk];
        if (policz(kx, ky, rMin)) { n++; if (!wid) wWidoku = true; }
        okno.wsk++;
        if (n > 0 && zegar() - t0 >= N.budzetMs) break;
      }
      if (n) { stan.brudne = true; wypieraj(); }
    }
    stan.komorekKlatki = n;
    stan.msKomorek = zegar() - t0;
    if (stan.brudne && (wWidoku || n === 0 || zegar() - stan.przepisano >= N.przepiszCoMs || okno.wsk >= okno.kolejka.length)) { przepisz(); return true; }
    return false;
  }

  /** Pod kurtyną: okno i wszystkie jego komórki od razu, przepisanie. */
  function przygotuj(cx, cy, pw, ph, zoom) {
    ustawWidok(cx, cy, pw, ph, zoom);
    if (mapa && stan.aktywne) { for (const [, , kx, ky] of okno.kolejka) policz(kx, ky, stan.fq); okno.wsk = okno.kolejka.length; }
    przepisz();
  }

  /** Rozgrzewka: każda siatka (trzy LOD) widoczna z licznikiem ≥ 2 i z cieniem — pass sceny i cienia; zwraca przywrócenie. */
  function wymusInstancje() {
    const przywroc = [];
    for (const pa of partie) {
      if (!pa || pa.zastap) continue;
      for (const m of pa.siatki) {
        const c = m.geometry.instanceCount, v = m.visible, cs = m.castShadow;
        m.geometry.instanceCount = Math.max(2, c); m.visible = true; m.castShadow = true;
        przywroc.push(() => { m.geometry.instanceCount = c; m.visible = v; m.castShadow = cs; });
      }
    }
    return () => { for (const f of przywroc) f(); stan.brudne = true; przepisz(); };
  }

  /** Rzucanie cienia przez poziom daleki (LOD2). */
  function cien(v) {
    N.cienDaleki = !!v;
    for (const pa of partie) if (pa) pa.siatki[2].castShadow = N.cienDaleki;
    return N.cienDaleki;
  }

  function stats() {
    let gotowe = 0;
    for (const c of komorki.values()) if (wOknie(c) && c.rangaMaks >= stan.fq) gotowe++;
    const wszystkie = (okno.kx1 - okno.kx0 + 1) * (okno.ky1 - okno.ky0 + 1);
    return {
      pasmo: stan.aktywne ? `lod${stan.lod}` : 'wyłączone', zoom: +stan.zoom.toFixed(3), f: +stan.f.toFixed(4), fq: +stan.fq.toFixed(4),
      skalaRzadka: +U.uSkalaRzadka.value.toFixed(3), instancje: stan.instancje, trojkaty: Math.round(stan.trojkaty), rysunki: stan.rysunki,
      ...(zastap ? { zastapione: stan.zastapione || 0 } : {}),
      okno: { x0: Math.round(okno.x0), y0: Math.round(okno.y0), x1: Math.round(okno.x1), y1: Math.round(okno.y1), zapas: Math.round(okno.zapas || 0) },
      komorki: { gotowe: mapa ? gotowe : 0, wOknie: mapa ? wszystkie : 0, wKolejce: mapa ? okno.kolejka.length - okno.wsk : 0, wPamieci: komorki.size, drzewWPamieci, klatki: stan.komorekKlatki },
      miejskie: { komorek: miejskie.size, drzew: liczbaMiejskich },
      czasy: { komorkiMs: +stan.msKomorek.toFixed(2), przepisanieMs: +stan.msPrzepisania.toFixed(2), przepisania: stan.przepisania },
      pojemnosc: partie.reduce((s, p) => s + (p ? p.cap : 0), 0), wzrosty, partie: partie.filter(Boolean).length,
      cienDaleki: N.cienDaleki
    };
  }

  return {
    grupa, U, material, N, partie, ustawWidok, klatka, przygotuj, wymusInstancje, cien, stats,
    ustawNoc: (noc) => { U.uNoc.value = +noc; },   // true / false albo zmrok 0…1
    czas: (t) => { U.uCzas.value = t; },
    /** Wymuszenie przeliczenia (zmiana nastaw w biegu). */
    odswiez: () => { stan.lod = -1; stan.brudne = true; okno.x0 = NaN; },
    /**
     * STRONA BUDOWY (las wypierany przez budowę, 2026-12-09): drzewa wypełnień od nowa (strefy doszły / zniknęły) —
     * przepisanie okna w najbliższej klatce.
     */
    ustawMiejskie: (lista) => { liczMiejskie(lista); liczbaMiejskich = lista.length; stan.brudne = true; },
    /**
     * Komórki lasu `kx,ky` do policzenia od nowa (zmieniła się maska zabudowy mapy): stare rekordy zostają do chwili
     * przeliczenia (bez dziury w lesie), ranga −1 — `klatka` liczy je w budżecie (widoczne najpierw) i przepisuje okno.
     */
    uniewaznij: (klucze) => {
      let n = 0;
      for (const k of klucze) {
        const [kx, ky] = String(k).split(',').map(Number);
        const c = komorki.get(KL(kx, ky));
        if (!c) continue;
        c.rangaMaks = -1; n++;
      }
      if (n) { okno.wsk = 0; stan.brudne = true; }
      return n;
    }
  };
}
