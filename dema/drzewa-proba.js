// PRÓBA DRZEW Z KARTEK (2026-12-09): las jednego gatunku (buk, 3 odmiany) z kartek z teksturą liści i obrazków z daleka
// (`dema/budynki-miasta/drzewaLiscie3D.js`) obok dzisiejszych drzew lasu (`lasy3D.js`, buk z `drzewa-neon.glb`)
// w TYCH SAMYCH miejscach — przycisk „Drzewa”. Płat terenu z lasem (~8 tys. drzew, gęstość jak las strony budowy),
// polana z kępą i pojedynczymi drzewami na pierwszym planie; kamera swobodna 3D i rzut „jak w grze” (pochylony 40°).
// Scena i post jak na stronie budowy: słońce z cieniem, wypełnienie, otoczenie PMREM (`statki-3d/obraz/scena.js`),
// pass MSAA 4 → bloom gry → ACES gry → sRGB.
// Hak narzędzi: `window.__drzewa` — ready, error, runFrames(n), ustaw({ drzewa, pora, wiatr, kamera, kadr }), widok(v),
// stats(), gpuOdNowa(), cienCoKlatke(b). `?panel=0` — bez panelu, `?gpuCzas=1` — znaczniki czasu GPU.
import * as THREE from 'three/webgpu';
import '../src/3d/three/zgodnosc.js';
import {
  Fn, dot, float, floor, fract, max, mix, nodeObject, normalWorldGeometry, normalize, pass, positionWorld, screenCoordinate,
  smoothstep, uniform, vec2, vec3, vec4, fog, rangeFogFactor
} from 'three/tsl';
import { BloomGry, hdrBezpieczny } from '../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { utworzScene } from './statki-3d/obraz/scena.js';
import { wczytajZestawDrzew, utworzUniformyDrzew, wczytajPalete, utworzMaterialDrzew } from './budynki-miasta/lasy3D.js';
import { wczytajDrzewaLiscie, utworzDrzewaLiscie, pamiecTekstur } from './budynki-miasta/drzewaLiscie3D.js';

const $ = (id) => document.getElementById(id);
const P = new URLSearchParams(location.search);
const DEG = Math.PI / 180;
const NOC = Object.freeze({ ksiezycBarwa: [0.55, 0.68, 1.0], ksiezycMoc: 0.5, wypelnienieMoc: 0.014, otoczenieMoc: 0.1 });
const OBECNE = Object.freeze({ lod0: 5.0, lod1: 2.2 });      // progi dzisiejszego lasu (`LASY_OBRAZ`) — tu na egzemplarz
// odmiana próby → wariant dzisiejszego buka (pokrój najbliższy: 1 kulisty, 2 parasol, 3 szeroki)
const BUK_OBECNY = [3, 1, 2];
const S = { bledy: [], uwagi: [], pipelineSync: 0, pipelineSyncNazwy: [], pominiete: 0, odsloniete: false, klatki: 0, czekajacy: [], cienKlatki: 2, cienCoKlatke: false, drzewa: 'liscie', pora: 'dzien', wiatr: true, barwy: true, kamera: '3d' };
const hak = (window.__drzewa = { ready: false, error: null });
function zglos(t) {
  if (S.bledy.length < 40) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  const el = $('errors'); el.style.display = 'block';
  if (el.textContent.length < 6000) el.textContent += `${t}\n`;
  console.error(t);
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
const kurtyna = (t) => { $('kurtyna-tekst').textContent = t; };
if (P.get('panel') === '0') document.body.classList.add('czysto');

// ------------------------------------------------------------------------------------------------ rozmieszczenie

const hasz = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
function szum(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hasz(ix, iy), b = hasz(ix + 1, iy), c = hasz(ix, iy + 1), d = hasz(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => szum(x, y) * 0.6 + szum(x * 2.1 + 5.3, y * 2.1 + 1.7) * 0.3 + szum(x * 4.3 + 9.1, y * 4.3 + 3.3) * 0.1;
/** Las: płat 640 × 600 m na północ od polany (siatka 6,6 m z rozrzutem na całe oczko, polany z fBm), skraj nieregularny. */
const LAS = { x0: -320, x1: 320, y0: 40, y1: 640, krok: 6.6 };
function rozmiesc() {
  const L = [];
  const dodaj = (x, y, i, skala) => {
    const r = hasz(i * 0.731, 3.3);
    L.push({ x, y, z: 0, kat: hasz(x, y) * Math.PI * 2, skala: skala ?? 0.86 + 0.32 * hasz(i, 7.7), wariant: Math.floor(r * 3) % 3, odcien: (hasz(y, x * 1.3) - 0.5) * 1.6, ziarno: hasz(i * 1.7, 0.37) });
  };
  let i = 0;
  const nx = Math.floor((LAS.x1 - LAS.x0) / LAS.krok), ny = Math.floor((LAS.y1 - LAS.y0) / LAS.krok);
  for (let gy = 0; gy < ny; gy++) for (let gx = 0; gx < nx; gx++) {
    i++;
    const x = LAS.x0 + (gx + 0.05 + 0.9 * hasz(gx, gy)) * LAS.krok, y = LAS.y0 + (gy + 0.05 + 0.9 * hasz(gy + 0.5, gx)) * LAS.krok;
    // skraj: na pierwszych ~40 m las rzednie nieregularnie
    const skraj = (y - LAS.y0) / 40 + (fbm(x / 35, 2.7) - 0.5) * 1.4;
    if (skraj < hasz(x * 0.3, y * 0.7)) continue;
    if (fbm(x / 110 + 3.1, y / 110 + 1.9) < 0.3) continue;             // polany
    dodaj(x, y, i);
  }
  // pierwszy plan: kępa 6 drzew i trzy pojedyncze
  const kepa = [[30, -40], [41, -33], [24, -27], [37, -50], [49, -44], [18, -43]];
  kepa.forEach(([x, y], k) => dodaj(x + hasz(k, 1) * 2, y + hasz(k, 2) * 2, 100000 + k, 0.92 + 0.2 * hasz(k, 3)));
  [[-38, -58], [-82, -22], [80, -95]].forEach(([x, y], k) => dodaj(x, y, 100100 + k, 1.0 + 0.1 * k));
  // pojedyncze drzewo do zbliżenia: wariant 0, kąt stały
  L[L.length - 3].wariant = 0;
  return L;
}

// ------------------------------------------------------------------------------------------------ grunt i niebo

function utworzGrunt(uNoc) {
  const g = new THREE.PlaneGeometry(6000, 6000, 1, 1);
  const pw = positionWorld;
  const hz = (p) => { const q = fract(p.mul(vec2(0.1031, 0.1030))); const r = q.add(dot(q, q.yx.add(33.33))); return fract(r.x.add(r.y).mul(r.x)); };
  const sz = (p) => {
    const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3));
    return mix(mix(hz(i), hz(i.add(vec2(1, 0))), u.x), mix(hz(i.add(vec2(0, 1))), hz(i.add(vec2(1, 1))), u.x), u.y);
  };
  const kolor = Fn(() => {
    const p = pw.xy.toVar();
    const n = sz(p.div(9.0)).mul(0.5).add(sz(p.div(2.3)).mul(0.3)).add(sz(p.div(0.7)).mul(0.2)).toVar();
    const laka = mix(vec3(0.075, 0.105, 0.035), vec3(0.12, 0.14, 0.05), n);
    const sciolka = mix(vec3(0.055, 0.045, 0.028), vec3(0.085, 0.075, 0.04), n);
    // pod lasem ściółka (prostokąt lasu z miękkim skrajem)
    const wLesie = smoothstep(LAS.y0 - 6, LAS.y0 + 22, p.y).mul(smoothstep(LAS.x0 - 10, LAS.x0 + 8, p.x)).mul(smoothstep(-LAS.x1 - 10, -LAS.x1 + 8, p.x.negate()))
      .mul(smoothstep(-LAS.y1 - 10, -LAS.y1 + 8, p.y.negate()));
    return vec4(mix(laka, sciolka, wLesie), 1.0);
  })();
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'grunt próby';
  m.colorNode = kolor;
  m.roughnessNode = float(0.95);
  m.metalnessNode = float(0.0);
  void uNoc;
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'grunt';
  mesh.receiveShadow = true;
  return mesh;
}

/** Niebo trybu 3D (gradient z poświatą słońca) i mgła; tryb gry — tło stałe, bez mgły (uniform, bez nowego pipeline'u). */
function utworzNiebo(kierunekSlonca) {
  const U = {
    uTryb: uniform(1), uMgla: uniform(1), uMglaOd: uniform(900), uMglaDo: uniform(5000), uNoc: uniform(0),
    uSlonce: uniform(kierunekSlonca)
  };
  const d = normalize(normalWorldGeometry);
  const N = (dz, nc) => mix(vec3(...dz), vec3(...nc), U.uNoc);
  const zenit = N([0.085, 0.15, 0.32], [0.0016, 0.0022, 0.0045]), horyzont = N([0.36, 0.4, 0.44], [0.011, 0.012, 0.017]);
  const spod = N([0.3, 0.33, 0.34], [0.008, 0.009, 0.012]), sl = N([1.0, 0.86, 0.66], [0.5, 0.6, 0.9]);
  const gora = smoothstep(0.0, 0.6, d.z);
  const s = max(dot(d, U.uSlonce), 0.0), s2 = s.mul(s), s4 = s2.mul(s2), s8 = s4.mul(s4), s16 = s8.mul(s8), s64 = s16.mul(s16).mul(s16).mul(s16);
  const niebo = mix(horyzont, zenit, gora.mul(gora.oneMinus().mul(0.4).add(0.6))).add(sl.mul(s8.mul(0.08).add(s64.mul(0.35)).mul(smoothstep(-0.05, 0.1, d.z))));
  const ziemia = mix(horyzont, spod, smoothstep(0.0, 0.25, d.z.negate()));
  const tloGry = N([0.09, 0.092, 0.085], [0.006, 0.007, 0.009]);
  const backgroundNode = vec4(U.uTryb.greaterThan(0.5).select(mix(ziemia, niebo, smoothstep(-0.004, 0.004, d.z)), tloGry), 1.0);
  const fogNode = fog(horyzont, rangeFogFactor(U.uMglaOd, U.uMglaDo).mul(U.uMgla));
  return { U, backgroundNode, fogNode };
}

// ------------------------------------------------------------------------------------------------ dzisiejsze drzewa (do porównania)

/** Dzisiejszy materiał lasu (`lasy3D`) i trzy poziomy wariantu buka; poziom na egzemplarz (progi `OBECNE`). */
function utworzObecne(zestawO, drzewa, wysNowe) {
  const U = utworzUniformyDrzew();
  wczytajPalete(U, zestawO.manifest);
  const material = utworzMaterialDrzew(U);
  const grupa = new THREE.Group(); grupa.name = 'drzewa obecne';
  const wpisy = BUK_OBECNY.map((w) => zestawO.manifest.drzewa.find((d) => d.nazwa === `buk-${w}`));
  const n = drzewa.length;
  const partie = wpisy.map((w) => [0, 1, 2].map((k) => {
    const geo = zestawO.geometrie.get(`drzewo__${w.nazwa}__lod${k}`);
    const dane = new Float32Array(Math.max(2, n) * 8);
    const bufor = new THREE.InstancedInterleavedBuffer(dane, 8, 1);
    const ig = new THREE.InstancedBufferGeometry();
    for (const a of ['position', 'normal', 'color']) if (geo.getAttribute(a)) ig.setAttribute(a, geo.getAttribute(a));
    if (geo.index) ig.setIndex(geo.index);
    ig.setAttribute('iA', new THREE.InterleavedBufferAttribute(bufor, 4, 0)); ig.setAttribute('iB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
    ig.instanceCount = 0;
    const mesh = new THREE.Mesh(ig, material);
    mesh.name = `obecne: ${w.nazwa} lod${k}`; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    grupa.add(mesh);
    return { mesh, dane, bufor, n: 0, trojkaty: (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3 };
  }));
  // skala: ta sama wysokość drzewa co w próbie (wysokość odmiany próby × skala egzemplarza)
  const skalaObecna = drzewa.map((d) => (wysNowe[d.wariant] * d.skala) / wpisy[d.wariant].wysokosc);
  const frustum = new THREE.Frustum(), mPV = new THREE.Matrix4(), kula = new THREE.Sphere(), k = new THREE.Vector3();
  const stan = { lod: [0, 0, 0], trojkaty: 0, rysunki: 0 };
  function ustawWidok(kam, wysPx, zoom) {
    const orto = !!kam.isOrthographicCamera;
    kam.updateMatrixWorld();
    k.setFromMatrixPosition(kam.matrixWorld);
    const pxK = orto ? 1 : wysPx / (2 * Math.tan((kam.fov * Math.PI) / 360));
    mPV.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(mPV, THREE.WebGPUCoordinateSystem);
    for (const l of partie) for (const pa of l) pa.n = 0;
    stan.lod[0] = stan.lod[1] = stan.lod[2] = 0;
    for (let i = 0; i < n; i++) {
      const d = drzewa[i], sk = skalaObecna[i], v = d.wariant, h = wpisy[v].wysokosc * sk;
      kula.center.set(d.x, d.y, d.z + h * 0.55); kula.radius = h * 0.6 + 18;
      if (!frustum.intersectsSphere(kula)) continue;
      const cz = d.z + 8 * d.skala;
      const pxm = orto ? zoom : pxK / Math.max(0.5, Math.sqrt((d.x - k.x) ** 2 + (d.y - k.y) ** 2 + (cz - k.z) ** 2));
      const lod = pxm >= OBECNE.lod0 ? 0 : pxm >= OBECNE.lod1 ? 1 : 2;
      const pa = partie[v][lod], o = pa.n++ * 8, D = pa.dane;
      D[o] = d.x; D[o + 1] = d.y; D[o + 2] = d.z; D[o + 3] = d.kat; D[o + 4] = sk; D[o + 5] = d.odcien; D[o + 6] = d.ziarno; D[o + 7] = 0;
      stan.lod[lod]++;
    }
    stan.trojkaty = 0; stan.rysunki = 0;
    for (const l of partie) for (const pa of l) {
      pa.mesh.geometry.instanceCount = pa.n; pa.mesh.visible = pa.n > 0;
      if (pa.n) { pa.bufor.clearUpdateRanges(); pa.bufor.addUpdateRange(0, pa.n * 8); pa.bufor.needsUpdate = true; stan.trojkaty += pa.n * pa.trojkaty; stan.rysunki++; }
    }
  }
  function wymusInstancje() {
    const p = [];
    for (const l of partie) for (const pa of l) {
      const m = pa.mesh, c = m.geometry.instanceCount, vis = m.visible;
      if (pa.n < 2) { pa.dane.fill(0, 0, 16); pa.dane[4] = pa.dane[12] = 1; pa.bufor.needsUpdate = true; }
      m.geometry.instanceCount = Math.max(2, c); m.visible = true;
      p.push(() => { m.geometry.instanceCount = c; m.visible = vis; });
    }
    return () => { for (const f of p) f(); };
  }
  return {
    grupa, U, ustawWidok, wymusInstancje,
    czas: (t) => { U.uCzas.value = t; }, ustawNoc: (b) => { U.uNoc.value = b ? 1 : 0; }, ustawWiatr: (b) => { U.uWiatr.value = b ? 1 : 0; },
    stats: () => ({ lod0: stan.lod[0], lod1: stan.lod[1], lod2: stan.lod[2], trojkaty: Math.round(stan.trojkaty), rysunki: stan.rysunki })
  };
}

// ------------------------------------------------------------------------------------------------ strona

async function main() {
  if (!('gpu' in navigator)) { kurtyna('Demo wymaga przeglądarki z WebGPU.'); zglos('WebGPU niedostępne'); return; }
  const adapter = await navigator.gpu.requestAdapter().catch(() => null);
  if (!adapter) { kurtyna('Demo wymaga przeglądarki z WebGPU.'); zglos('Brak adaptera WebGPU'); return; }
  const GPU_CZAS = P.get('gpuCzas') === '1';
  const gpuR = new Float64Array(60);
  let gpuN = 0;
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, znacznikiCzasu: GPU_CZAS });
  const dpr = Math.min(2, Math.max(0.5, window.devicePixelRatio || 1));
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('root').appendChild(renderer.domElement);
  await renderer.init();
  if (renderer.backend.isWebGPUBackend !== true) { zglos('WebGPURenderer przełączył się na WebGL2'); return; }
  renderer.backend.device.addEventListener('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  {
    const be = renderer.backend, draw = be.draw;
    be.draw = function (ro, info) {
      const d = this.get(ro.pipeline);
      if (d.pipeline === undefined && d.error !== true) { S.pominiete++; return undefined; }
      return draw.call(this, ro, info);
    };
    const pu = be.pipelineUtils;
    if (pu && typeof pu.createRenderPipeline === 'function') {
      const orig = pu.createRenderPipeline;
      pu.createRenderPipeline = function (ro, obietnice) {
        if (!obietnice && S.odsloniete) { S.pipelineSync++; if (S.pipelineSyncNazwy.length < 12) S.pipelineSyncNazwy.push(`${ro?.material?.name} @ ${ro?.object?.name}`); }
        return orig.call(this, ro, obietnice);
      };
    }
  }

  // — scena: słońce z cieniem, wypełnienie, otoczenie PMREM (przed kompilacją)
  const scenaApi = utworzScene({ mapaCienia: 8192 });
  scenaApi.ustawDpr(dpr);
  scenaApi.ustawSlonce(140, 34);
  if (!scenaApi.zbudujOtoczenie(renderer)) for (const u of scenaApi.stan.uwagi) S.uwagi.push(u);
  const scena = scenaApi.scena, slonce = scenaApi.slonce;
  const niebo = utworzNiebo(scenaApi.kierunek);
  scena.backgroundNode = niebo.backgroundNode;
  scena.fogNode = niebo.fogNode;
  const dzien = { slonceBarwa: slonce.color.clone(), slonceMoc: slonce.intensity, wypelnienieMoc: scenaApi.wypelnienie.intensity, otoczenieMoc: scena.environmentIntensity };
  scena.add(utworzGrunt(niebo.U.uNoc));

  // — drzewa: próba i dzisiejsze w tych samych miejscach
  kurtyna('drzewa…');
  // tylko pomiar: ?las=0 — same drzewa pierwszego planu
  const drzewa = P.get('las') === '0' ? rozmiesc().filter((d) => d.y < 0) : rozmiesc();
  const zestawL = await wczytajDrzewaLiscie();
  // tylko pomiar (A/B materiału): ?a2c=0, ?mipK=, ?ostrosc=, ?zBoku=0
  const opcje = {};
  if (P.get('a2c') === '0') opcje.a2c = false;
  for (const k of ['mipK', 'ostrosc']) if (P.has(k) && Number.isFinite(+P.get(k))) opcje[k] = +P.get(k);
  if (P.get('zBoku') === '0') opcje.zBoku = false;
  if (P.get('dbgLod') === '1') opcje.dbgLod = true;
  if (P.get('dbgDither') === '0') opcje.dbgDither = false;
  if (P.get('dbgUv') === '1') opcje.dbgUv = true;
  if (P.get('glebia') === '0') opcje.glebia = false;
  if (P.get('cienWlasny') === '1') opcje.cienWlasny = true;   // dawny cień obrazków (ukośne paski) — A/B
  const nowe = utworzDrzewaLiscie({ zestaw: zestawL, drzewa, opcje });
  scena.add(nowe.grupa);
  const zestawO = await wczytajZestawDrzew('neon', (t) => S.uwagi.push(t));
  const obecne = utworzObecne(zestawO, drzewa, zestawL.manifest.odmiany.map((o) => o.wysokosc));
  scena.add(obecne.grupa);

  // — kamery: swobodna 3D (orbita wokół punktu) i rzut gry (ortho pochylony 40°, północ u góry)
  const k3 = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.3, 8000); k3.up.set(0, 0, 1);
  const kG = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 8000); kG.up.set(0, 0, 1);
  const W = { x: -38, y: -58, z: 7, kurs: 90 * DEG, el: 10, d: 34, gx: 0, gy: 300, zoom: 1.8 };
  let kam = k3;
  function ustawKamere() {
    const w = innerWidth, h = innerHeight;
    if (S.kamera === '3d') {
      W.el = Math.max(2, Math.min(88, W.el)); W.d = Math.max(4, Math.min(4000, W.d));
      const c = Math.cos(W.el * DEG) * W.d;
      k3.position.set(W.x - Math.cos(W.kurs) * c, W.y - Math.sin(W.kurs) * c, Math.max(1.2, W.z + Math.sin(W.el * DEG) * W.d));
      k3.lookAt(W.x, W.y, W.z);
      k3.aspect = w / h; k3.near = Math.max(0.3, Math.min(10, W.d * 0.02)); k3.far = 9000; k3.updateProjectionMatrix();
      kam = k3;
      niebo.U.uTryb.value = 1; niebo.U.uMgla.value = 1; niebo.U.uMglaOd.value = 700 + W.d; niebo.U.uMglaDo.value = 6000 + W.d * 2;
    } else {
      W.zoom = Math.max(0.3, Math.min(20, W.zoom));
      const ph = h / 2 / W.zoom, pw = w / 2 / W.zoom;
      kG.left = -pw; kG.right = pw; kG.top = ph; kG.bottom = -ph;
      const t = 40 * DEG;
      kG.position.set(W.gx, W.gy - Math.sin(t) * 2000, Math.cos(t) * 2000);
      kG.lookAt(W.gx, W.gy, 0);
      kG.near = 10; kG.far = 6000; kG.updateProjectionMatrix();
      kam = kG;
      niebo.U.uTryb.value = 0; niebo.U.uMgla.value = 0;
    }
    kam.updateMatrixWorld();
    scenePass.camera = kam;
    // cień: kula wokół punktu patrzenia (3D) albo widocznego gruntu (gra)
    const cx = S.kamera === '3d' ? W.x : W.gx, cy = S.kamera === '3d' ? W.y : W.gy;
    const R = S.kamera === '3d' ? Math.min(1100, 60 + W.d * 1.6) : Math.min(1400, Math.hypot(w, h) / 2 / W.zoom * 1.05 + 30);
    scenaApi.dopasujCien(20, R);
    const st = scenaApi.stan, kk = scenaApi.kierunek, wyp = scenaApi.wypelnienie;
    slonce.position.set(cx + kk.x * 2 * st.R, cy + kk.y * 2 * st.R, st.kulaZ + kk.z * 2 * st.R);
    slonce.target.position.set(cx, cy, st.kulaZ);
    wyp.position.x += cx - wyp.target.position.x; wyp.position.y += cy - wyp.target.position.y;
    wyp.target.position.set(cx, cy, st.kulaZ);
    for (const o of [slonce, slonce.target, wyp, wyp.target]) o.updateMatrixWorld();
    S.cienKlatki = Math.max(S.cienKlatki, 1);
    S.widokBrudny = true;
  }

  // — post: pass (MSAA 4, HDR) → bloom gry → ACES gry → sRGB (+ dither)
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scena, k3, { samples: 4 });
  const kolor = hdrBezpieczny(scenePass.getTextureNode('output'));
  const bloom = nodeObject(new BloomGry(kolor, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  const lin = max(kolor.rgb.add(bloom.rgb), vec3(0.0));
  const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(lin)).add(ign.sub(0.5).div(255.0)), 1.0);
  pipeline.outputColorTransform = false;

  function ustawPore(pora) {
    S.pora = pora === 'noc' ? 'noc' : 'dzien';
    const noc = S.pora === 'noc';
    slonce.color.copy(noc ? new THREE.Color().setRGB(...NOC.ksiezycBarwa) : dzien.slonceBarwa);
    slonce.intensity = noc ? NOC.ksiezycMoc : dzien.slonceMoc;
    scenaApi.wypelnienie.intensity = noc ? NOC.wypelnienieMoc : dzien.wypelnienieMoc;
    scena.environmentIntensity = noc ? NOC.otoczenieMoc : dzien.otoczenieMoc;
    niebo.U.uNoc.value = noc ? 1 : 0;
    nowe.ustawNoc(noc); obecne.ustawNoc(noc);
    nowe.ustawSlonce(scenaApi.kierunek, slonce.color, slonce.intensity);
    S.cienKlatki = Math.max(S.cienKlatki, 1);
    odswiezPanel();
  }
  function ustawDrzewa(d) {
    // 'brak' — tylko pomiar (koszt sceny bez drzew)
    S.drzewa = d === 'obecne' ? 'obecne' : d === 'brak' ? 'brak' : 'liscie';
    nowe.grupa.visible = S.drzewa === 'liscie';
    obecne.grupa.visible = S.drzewa === 'obecne';
    S.widokBrudny = true; S.cienKlatki = Math.max(S.cienKlatki, 1);
    odswiezPanel();
  }
  function ustawWiatr(b) { S.wiatr = !!b; nowe.ustawWiatr(S.wiatr); obecne.ustawWiatr(S.wiatr); odswiezPanel(); }
  /** Barwy koron drzew z teksturą liści (paleta `PALETA_KORON` / sama zieleń). */
  function ustawBarwy(b) { S.barwy = nowe.ustawBarwy(b); odswiezPanel(); }
  /** Kadry dowodów (te same dla obu wariantów drzew). */
  const KADRY = {
    drzewo: { kamera: '3d', x: -38, y: -58, z: 7.5, kurs: 75 * DEG, el: 8, d: 30 },
    kepa: { kamera: '3d', x: 33, y: -40, z: 7, kurs: 70 * DEG, el: 12, d: 62 },
    skraj: { kamera: '3d', x: 0, y: 60, z: 6, kurs: 90 * DEG, el: 14, d: 150 },
    przejscie: { kamera: '3d', x: 0, y: 250, z: 0, kurs: 90 * DEG, el: 16, d: 330 },
    'gra-blisko': { kamera: 'gra', gx: 20, gy: 180, zoom: 5 },
    'gra-kartki': { kamera: 'gra', gx: 30, gy: 120, zoom: 12 },
    'gra-daleko': { kamera: 'gra', gx: 0, gy: 300, zoom: 1.8 }
  };
  function widok(v) {
    if (v.kadr && KADRY[v.kadr]) v = { ...KADRY[v.kadr], ...v };
    if (v.kamera) S.kamera = v.kamera === 'gra' ? 'gra' : '3d';
    for (const k of ['x', 'y', 'z', 'kurs', 'el', 'd', 'gx', 'gy', 'zoom']) if (Number.isFinite(v[k])) W[k] = v[k];
    ustawKamere(); odswiezPanel();
  }

  // — panel
  function odswiezPanel() {
    for (const b of document.querySelectorAll('#g-drzewa button')) b.classList.toggle('wl', b.dataset.drzewa === S.drzewa);
    for (const b of document.querySelectorAll('#g-kamera button')) b.classList.toggle('wl', b.dataset.kamera === S.kamera);
    $('b-pora').textContent = S.pora === 'noc' ? 'Dzień' : 'Noc';
    $('b-wiatr').textContent = S.wiatr ? 'Wiatr: tak' : 'Wiatr: nie';
    $('b-wiatr').classList.toggle('wl', S.wiatr);
    $('b-barwy').textContent = `Korony: ${S.barwy ? 'różnokolorowe' : 'zielone'}`;
    $('b-barwy').classList.toggle('wl', S.barwy);
    $('pasek').textContent = S.kamera === '3d' ? 'lewy przycisk — obrót · prawy — przesunięcie · kółko — zbliżenie' : 'kółko — zbliżenie · prawy (lub lewy) przycisk — przesunięcie';
  }
  document.querySelectorAll('#g-drzewa button').forEach((b) => b.addEventListener('click', () => ustawDrzewa(b.dataset.drzewa)));
  document.querySelectorAll('#g-kamera button').forEach((b) => b.addEventListener('click', () => widok({ kamera: b.dataset.kamera })));
  document.querySelectorAll('#g-kadr button').forEach((b) => b.addEventListener('click', () => widok({ kadr: b.dataset.kadr })));
  $('b-pora').addEventListener('click', () => ustawPore(S.pora === 'noc' ? 'dzien' : 'noc'));
  $('b-wiatr').addEventListener('click', () => ustawWiatr(!S.wiatr));
  $('b-barwy').addEventListener('click', () => ustawBarwy(!S.barwy));

  // — mysz
  const cv = renderer.domElement;
  let ciag = null;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => { ciag = { x: e.clientX, y: e.clientY, b: e.button }; cv.setPointerCapture(e.pointerId); cv.classList.add('ciagnie'); });
  cv.addEventListener('pointerup', (e) => { ciag = null; cv.releasePointerCapture(e.pointerId); cv.classList.remove('ciagnie'); });
  cv.addEventListener('pointermove', (e) => {
    if (!ciag) return;
    const dx = e.clientX - ciag.x, dy = e.clientY - ciag.y;
    ciag.x = e.clientX; ciag.y = e.clientY;
    if (S.kamera === '3d') {
      if (ciag.b === 0) { W.kurs -= dx * 0.005; W.el += dy * 0.25; }
      else {
        const s = W.d * 0.0016, f0 = Math.cos(W.kurs), f1 = Math.sin(W.kurs);
        W.x += (-dx * f1 + dy * f0) * s; W.y += (dx * f0 + dy * f1) * s;
      }
    } else { W.gx -= dx / W.zoom; W.gy += dy / W.zoom / Math.cos(40 * DEG); }
    ustawKamere();
  });
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const f = Math.exp(Math.sign(e.deltaY) * 0.12);
    if (S.kamera === '3d') W.d *= f; else W.zoom /= f;
    ustawKamere();
  }, { passive: false });
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); ustawKamere(); });

  // — klatka
  const czekajKlatek = (n = 1) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), ok: () => ok(true) }));
  const T0 = performance.now();
  function klatka(t) {
    try {
      const czas = (t - T0) / 1000;
      if (S.widokBrudny) {
        const t0 = performance.now();
        if (S.drzewa === 'liscie') nowe.ustawWidok(kam, innerHeight * dpr, W.zoom * dpr);
        else if (S.drzewa === 'obecne') obecne.ustawWidok(kam, innerHeight * dpr, W.zoom * dpr);
        S.przypisanieMs = performance.now() - t0;
        S.widokBrudny = false;
      }
      nowe.czas(czas); obecne.czas(czas);
      if (S.cienCoKlatke || S.cienKlatki > 0) { if (S.cienKlatki > 0) S.cienKlatki--; slonce.shadow.needsUpdate = true; }
      const t1 = performance.now();
      pipeline.render();
      S.renderMs = performance.now() - t1;
      if (GPU_CZAS && !S.gpuCzyta) {
        S.gpuCzyta = true;
        renderer.resolveTimestampsAsync('render').then((r) => { if (Number.isFinite(r)) gpuR[gpuN++ % gpuR.length] = r; S.gpuCzyta = false; }, () => { S.gpuCzyta = false; });
      }
      S.klatki++;
      S.rysunki = renderer.info.render.drawCalls;
      S.trojkatyKlatki = renderer.info.render.triangles;
      for (let i = S.czekajacy.length - 1; i >= 0; i--) {
        if (--S.czekajacy[i].n > 0) continue;
        const ok = S.czekajacy[i].ok;
        S.czekajacy.splice(i, 1);
        renderer.backend.device.queue.onSubmittedWorkDone().then(ok, ok);
      }
      if (S.klatki % 15 === 0 && !document.body.classList.contains('czysto')) {
        const st = S.drzewa === 'liscie' ? nowe.stats() : S.drzewa === 'obecne' ? obecne.stats() : {};
        $('info').textContent = `${S.drzewa === 'liscie' ? 'z teksturą liści' : 'obecne'}: ${drzewa.length} drzew\n` +
          (S.drzewa === 'liscie' ? `kartki ${st.lod0} / ${st.lod1}, obrazki ${st.obrazki}` : `lod0 ${st.lod0} / lod1 ${st.lod1} / lod2 ${st.lod2}`) +
          `\ntrójkąty klatki ${(S.trojkatyKlatki / 1e6).toFixed(2)} mln, rysunki ${S.rysunki}\nCPU renderu ${S.renderMs.toFixed(2)} ms` +
          (GPU_CZAS && gpuN ? `, GPU ${gpuR[(gpuN - 1) % gpuR.length].toFixed(2)} ms` : '') + `\npipeline'y w klatce: ${S.pipelineSync}`;
      }
    } catch (e) { zglos(`Klatka: ${e?.stack || e}`); renderer.setAnimationLoop(null); }
  }

  // — rozgrzewka: wszystkie partie (obie wersje drzew, wszystkie poziomy) z licznikiem ≥ 2, obie kamery, pass cienia
  kurtyna('kompilacja shaderów…');
  ustawWiatr(true);
  ustawPore('dzien');
  scena.updateMatrixWorld(true);
  const przywroc = [nowe.wymusInstancje(), obecne.wymusInstancje()];
  nowe.grupa.visible = obecne.grupa.visible = true;
  ustawKamere();
  if (renderer.info.calls === 0) renderer.info.calls = 1;
  {
    const poprz = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(scenePass.renderTarget);
      S.kamera = 'gra'; ustawKamere(); await compileAsyncNaCelu(renderer, scena, kG);
      S.kamera = '3d'; ustawKamere(); await compileAsyncNaCelu(renderer, scena, k3);
    } finally { renderer.setRenderTarget(poprz); }
  }
  renderer.setAnimationLoop(klatka);
  // klatki z rysunkiem obu kamer i passem cienia (pipeline'y cienia — pod kurtyną)
  S.widokBrudny = false;
  S.kamera = 'gra'; ustawKamere(); S.widokBrudny = false; S.cienKlatki = 2; await czekajKlatek(3);
  S.kamera = '3d'; ustawKamere(); S.widokBrudny = false; S.cienKlatki = 2; await czekajKlatek(3);
  for (const f of przywroc) f();
  ustawDrzewa(P.get('drzewa') === 'obecne' ? 'obecne' : 'liscie');
  widok({ kadr: 'drzewo' });
  await czekajKlatek(3);
  S.odsloniete = true;
  $('kurtyna').classList.add('gotowe');

  hak.runFrames = (n = 1) => czekajKlatek(n);
  hak.gpuOdNowa = () => { gpuN = 0; return true; };
  hak.widok = (v) => { widok(v); return true; };
  hak.ustaw = (o = {}) => {
    if (o.drzewa) ustawDrzewa(o.drzewa);
    if (o.pora) ustawPore(o.pora);
    if (o.wiatr !== undefined) ustawWiatr(o.wiatr);
    if (o.barwy !== undefined) ustawBarwy(o.barwy);
    if (o.kamera || o.kadr) widok(o);
    return true;
  };
  hak.cienCoKlatke = (b) => { S.cienCoKlatke = !!b; return S.cienCoKlatke; };
  hak.czas = (sek) => { nowe.czas(sek); obecne.czas(sek); return true; };
  hak.stats = () => ({
    drzewa: S.drzewa, pora: S.pora, wiatr: S.wiatr, kamera: S.kamera, liczbaDrzew: drzewa.length,
    nowe: nowe.stats(), obecne: obecne.stats(), przypisanieMs: +(S.przypisanieMs || 0).toFixed(2),
    klatka: { numer: S.klatki, rysunki: S.rysunki, trojkaty: S.trojkatyKlatki, renderCpuMs: +(S.renderMs || 0).toFixed(2) },
    tekstury: { nowe: pamiecTekstur(zestawL.tekstury) },
    pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), pominiete: S.pominiete, uwagi: S.uwagi.slice(), bledy: S.bledy.slice(),
    okno: { szer: innerWidth, wys: innerHeight, dpr },
    gpu: GPU_CZAS ? (() => {
      const n = Math.min(gpuN, gpuR.length), a = Array.from(gpuR.subarray(0, n)).sort((x, y) => x - y);
      return { klatek: n, p50: n ? +a[Math.floor(n * 0.5)].toFixed(3) : null, p95: n ? +a[Math.min(n - 1, Math.floor(n * 0.95))].toFixed(3) : null };
    })() : null
  });
  hak.ready = true;
}

main().catch((e) => zglos(`main: ${e?.stack || e}`));
