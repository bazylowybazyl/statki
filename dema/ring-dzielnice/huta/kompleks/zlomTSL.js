// HUTA — BATERIA, KOSZ ZŁOMU: PARTIA ŚCINKÓW (K2-W, wada W10 krytyka: stos z kamery gry czytał się jak jedna płaska
// czerwona płyta — arkusze stosu leżą w modelu jeden na drugim w tym samym miejscu, a warstwa drobnych była jednym płaskim
// prostopadłościanem). Jeden rysunek, jeden materiał (graf raz na moduł, wartości w atrybutach instancji), tylko TSL; bez
// pochodnych ekranu; rozgrzewka razem z partiami magazynu (`MagazynObraz.warmupInstanced`).
//
// ŚCINEK = płyta z ZAŁOMEM (dwie połówki wzdłuż długości, prawa obrócona wokół osi poprzecznej o kąt załomu), pochylona wokół
// osi poziomej w planie i obrócona wokół pionu. Rekord instancji (krok `ZLOM_STRIDE` f32):
//   iA = (środek x, y, z [układ ramki], obrót wokół pionu [rad]),
//   iB = (półdługość, półgrubość, półszerokość, pochylenie [rad]),
//   iC = (T̃ w skali metalu — jak arkusze, udział miedzi, udział glinu, ziarno 0…1),
//   iD = (kierunek osi pochylenia w planie [rad], załom [rad], zacienienie stosu 0…1, rodzaj: 0 ścinek, 1 drobne).
// Barwa: żar czystego metalu `cleanGlow` z T̃ (ta sama funkcja co arkusze, taśma i kręgi), odbicie `cleanMetal`; stygnący
// ścinek przechodzi od żaru do jasnej stali / miedzi / glinu jak arkusz w kasecie.
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, abs, attribute, cameraProjectionMatrix, clamp, cos, cross, dot, float, max, min, mix, modelViewMatrix, normalize, sign, sin,
  smoothstep, uniform, varyingProperty, vec3, vec4
} from 'three/tsl';
import { LUMA, noise3, wytopNodesOf } from '../wytop/wspolneTSL.js';
import { cleanGlow, cleanGlowGain, cleanLimb, cleanMetal } from '../formowanie/czystaStalTSL.js';

/** Krok rekordu instancji ścinka [f32]. */
export const ZLOM_STRIDE = 16;
/** Rozrzut jasności odbicia ścinków z ziarna (0 — jednakowe; 0,35 — od 0,65 do 1). STROJENIE. */
export const ZLOM_TON = 0.35;
/** Rodzaje (iD.w). */
export const ZLOM_RODZAJ = Object.freeze({ SCINEK: 0, DROBNE: 1 });

const F1 = (e) => { const v = float(0.0).toVar(); v.assign(e); return v; };
const V3 = (e) => { const v = vec3(0.0).toVar(); v.assign(e); return v; };

/**
 * Geometria ścinka: dwie połówki prostopadłościanu −1…0 i 0…1 wzdłuż x (atrybut `aH` — 0 lewa, 1 prawa: prawa obraca się
 * o załom), y — grubość, z — szerokość. Ściany zewnętrzne z nawinięciem przeciwnym do wskazówek zegara od zewnątrz.
 */
export function createScrapGeometry() {
  const pos = [];
  const nor = [];
  const half = [];
  const quad = (a, b, c, d, n, h) => {
    // nawinięcie: (b − a) × (c − a) zgodne z normalną zewnętrzną
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
    const cx = uy * vz - uz * vy; const cy = uz * vx - ux * vz; const cz = ux * vy - uy * vx;
    const ok = cx * n[0] + cy * n[1] + cz * n[2] > 0;
    const P = ok ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of P) { pos.push(...p); nor.push(...n); half.push(h); }
  };
  for (const [x0, x1, h] of [[-1, 0, 0], [0, 1, 1]]) {
    quad([x0, 1, -1], [x1, 1, -1], [x1, 1, 1], [x0, 1, 1], [0, 1, 0], h);
    quad([x0, -1, -1], [x1, -1, -1], [x1, -1, 1], [x0, -1, 1], [0, -1, 0], h);
    quad([x0, -1, 1], [x1, -1, 1], [x1, 1, 1], [x0, 1, 1], [0, 0, 1], h);
    quad([x0, -1, -1], [x1, -1, -1], [x1, 1, -1], [x0, 1, -1], [0, 0, -1], h);
    if (h === 0) quad([x0, -1, -1], [x0, 1, -1], [x0, 1, 1], [x0, -1, 1], [-1, 0, 0], h);
    else quad([x1, -1, -1], [x1, 1, -1], [x1, 1, 1], [x1, -1, 1], [1, 0, 0], h);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aH', new THREE.BufferAttribute(new Float32Array(half), 1));
  g.instanceCount = 0;
  return g;
}

/** Obrót wektora `v` wokół jednostkowej osi `k` o kąt (cos `c`, sin `s`) — Rodrigues. */
const rotAxis = (v, k, c, s) => v.mul(c).add(cross(k, v).mul(s)).add(k.mul(dot(k, v).mul(float(1.0).sub(c))));

let _fallbackLM = null;
const _cache = new WeakMap();
/**
 * Materiał partii ścinków (graf raz na `LM` — uniformy metalu linii: jasność żaru `look.x`; bez `LM` — wspólny zastępczy
 * z jasnością 1). Wartości per obiekt z węzłów wytopu (`userData.wytop` siatki: kamera, słońce, otoczenie, jasność sceny).
 */
export function scrapMaterial(LM = null) {
  if (!LM) {
    if (!_fallbackLM) _fallbackLM = { look: uniform(new THREE.Vector4(1, 0, 0, 0)) };
    LM = _fallbackLM;
  }
  let m = _cache.get(LM);
  if (m) return m;
  m = createScrapMaterial(LM);
  _cache.set(LM, m);
  return m;
}

function createScrapMaterial(LM) {
  const U = wytopNodesOf(null);
  const vP = varyingProperty('vec3', 'vZlP');
  const vN = varyingProperty('vec3', 'vZlN');
  const vC = varyingProperty('vec4', 'vZlC');      // T̃, udział miedzi, glinu, ziarno
  const vD = varyingProperty('vec4', 'vZlD');      // zacienienie, rodzaj, u wzdłuż −1…1, 0
  const vertex = Fn(() => {
    const p0 = attribute('position', 'vec3');
    const n0 = attribute('normal', 'vec3');
    const h = attribute('aH', 'float');
    const A = attribute('iA', 'vec4');
    const B = attribute('iB', 'vec4');
    const C = attribute('iC', 'vec4');
    const D = attribute('iD', 'vec4');
    // wymiary
    const q = V3(p0.mul(vec3(B.x, B.y, B.z)));
    const n = V3(n0);
    // załom: prawa połówka obrócona wokół osi z (przez środek płyty) o kąt D.y
    const cf = F1(cos(D.y.mul(h)));
    const sf = F1(sin(D.y.mul(h)));
    q.assign(vec3(q.x.mul(cf).sub(q.y.mul(sf)), q.x.mul(sf).add(q.y.mul(cf)), q.z));
    n.assign(vec3(n.x.mul(cf).sub(n.y.mul(sf)), n.x.mul(sf).add(n.y.mul(cf)), n.z));
    // pochylenie wokół osi poziomej w planie (kierunek D.x)
    const k = V3(vec3(cos(D.x), 0.0, sin(D.x)));
    const ct = F1(cos(B.w));
    const st = F1(sin(B.w));
    q.assign(rotAxis(q, k, ct, st));
    n.assign(rotAxis(n, k, ct, st));
    // obrót wokół pionu
    const cy = F1(cos(A.w));
    const sy = F1(sin(A.w));
    const P = V3(vec3(A.x.add(q.x.mul(cy)).sub(q.z.mul(sy)), A.y.add(q.y), A.z.add(q.x.mul(sy)).add(q.z.mul(cy))));
    vP.assign(P);
    vN.assign(vec3(n.x.mul(cy).sub(n.z.mul(sy)), n.y, n.x.mul(sy).add(n.z.mul(cy))));
    vC.assign(C);
    vD.assign(vec4(D.z, D.w, p0.x, 0.0));
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(P, 1.0)));
  })();
  const fragment = Fn(() => {
    const P = V3(vP);
    const N0 = V3(normalize(vN));
    const V = V3(normalize(U.cam.sub(P)));
    const N = V3(N0.mul(sign(dot(N0, V).add(1e-5))));
    const T = F1(vC.x);
    const xcu = F1(clamp(vC.y, 0.0, 1.0));
    const xal = F1(clamp(vC.z, 0.0, 1.0));
    const seed = F1(vC.w);
    const ao = F1(clamp(vD.x, 0.0, 1.0));
    // ziarno i smugi lica (w układzie ramki — ścinek nie ma własnego wzoru masy; szum przesunięty ziarnem kawałka)
    const gQ = V3(P.mul(0.09).add(vec3(seed.mul(37.0), seed.mul(11.0), 3.7)));
    const grain = F1(noise3(gQ).mul(0.6).add(noise3(gQ.mul(2.7)).mul(0.4)));
    const strk = F1(noise3(vec3(P.x.mul(0.02), P.z.mul(0.15), seed.mul(19.0))).sub(0.5));
    // brzeg cięcia (krawędzie ścinka) i pas przy krawędzi stygną szybciej (jak arkusz: −0,06 T̃ na samej krawędzi)
    const edgeW = F1(smoothstep(0.75, 1.0, abs(vD.z)));
    const Ts = F1(T.add(grain.sub(0.5).mul(0.01)).sub(edgeW.mul(0.04)));
    const mu = F1(clamp(dot(N, V), 0.0, 1.0));
    const glow = V3(cleanGlow(Ts, xcu, xal).mul(cleanGlowGain(U, LM)).mul(cleanLimb(mu)));
    const clean = cleanMetal(U, N, V, P, Ts, xcu, strk, grain, ao, vec3(0.0), float(0.5), xal);
    // stos: zacienienie z głębokości (ścinki w głębi stosu i drobne pod nimi dostają mniej światła i otoczenia);
    // (część 2, na żywo) odcień ścinka z ziarna — czyste ścinki jednej jasności zlewały się z kamery gry w jasną plamę
    const tone = F1(seed.mul(ZLOM_TON).add(1.0 - ZLOM_TON));
    const outc = V3(glow.add(clean.diffuse.mul(ao.mul(0.6).add(0.4)).mul(tone)).add(clean.spec.mul(ao).mul(tone)));
    const lum = F1(dot(outc, LUMA));
    outc.mulAssign(min(float(1.0), float(2.4).div(max(lum, 1e-3))));
    return vec4(max(outc, vec3(0.0)), 1.0);
  })();
  const m = new NodeMaterial();
  m.name = 'MagazynZlom';
  m.vertexNode = vertex;
  m.fragmentNode = fragment;
  m.side = THREE.FrontSide;
  m.fog = false;
  m.lights = false;
  m.toneMapped = false;
  return m;
}

// ---------------------------------------------------------------------------------------------------------------------
// UKŁAD ŚCINKÓW (czysty JS, bez alokacji): kawałek stosu z modelu (arkusz 640 × 200 × 9 j., 5 t) → ścinki o łącznej
// objętości kawałka. Ścinki leżą najpierw dokładnie w obrysie kawałka (chwila położenia na stos — ta sama sylwetka co
// opuszczany arkusz), potem w `ZLOM.osiadanie` s rozchodzą się do pozy spoczynku: przesunięcie, obrót wokół pionu,
// pochylenie, załom — z ziarna kawałka (`seq`), deterministycznie.

/**
 * STROJENIE ŚCINKÓW (wszystkie liczby obrazu w jednym miejscu): długość ścinka [j.] i największa liczba ścinków kawałka,
 * rozrzut długości (0 — równe), udział ścinków dzielonych w poprzek, przesunięcie w planie [j.], obrót wokół pionu [rad],
 * pochylenie [rad], załom [rad], czas osiadania [s]; DROBNE — liczba na tonę, największa, PÓŁwymiary [j.] (długość,
 * szerokość, grubość), warstwa (liczba drobnych na jedną warstwę dna — kolejne leżą wyżej).
 */
export const ZLOM = Object.freeze({
  dl: 120, maxNa: 7, rozrzut: 0.55, poprzek: 0.35, przesun: 70, obrot: 0.75, pochyl: 0.32, zalom: 0.5, osiadanie: 0.6,
  drobneNaT: 22, drobneMax: 132, drobneDl: Object.freeze([9, 22]), drobneSz: Object.freeze([6, 14]), drobneGr: Object.freeze([2, 3.5]), drobneWarstwa: 88
});
/** Najwięcej ścinków z jednego kawałka stosu (z dzieleniem w poprzek). */
export const ZLOM_NA_KAWALEK = 8;

/** Hasz całkowity → 0…1 (Math.imul; bez alokacji). */
export function hash01(a, b) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
