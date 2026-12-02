// Demo: PRÓBA TRELLIS.2 — czy bryły z generatora obraz → siatka 3D (TRELLIS.2 lokalnie w ComfyUI) da się postawić obok
// maszyn huty zbudowanych w kodzie. Jeden Core3D, kocioł z wzorca wyglądu (`ring-dzielnice/huta/kociol/` — tylko import)
// i trzy nieruchome bryły tła z GLB (`.tmp/trellis/gotowe/*.glb`, poza repo).
//   /dema/trellis-proba.html  (?shot=1 — bez panelu i pętli: klatki z API `window.__trellis`,
//                              ?dir=<katalog GLB względem roota> — domyślnie `.tmp/trellis/gotowe-c40`,
//                              ?zlozony=0 — bez separatora złożonego z części)
// WYSOKOŚCI w konwencji gry (reguła `huta`): nad płaszczyzną gry × 0,42, pod nią 1:1 — hak wierzchołków
// `installHeightHook` z `kompleks/wysokosci.js` (przed budową materiałów), mnożnik w `userData.hutaZ` grupy.
// ŚWIATŁO: kocioł liczy słońce i niebo analitycznie w układzie komory; bryły GLB dostają prosty materiał TSL z TYM SAMYM
// słońcem (kierunek, barwa, otoczenie) — bez świateł sceny (dodanie światła zmieniłoby klucz każdego materiału).
// Materiał budowany raz na bryłę (każda ma własne tekstury — do próby wystarcza; przy wdrożeniu: tekstury w atlasie
// albo `teksturaObiektu`, jeden graf).
import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import {
  cameraViewMatrix, clamp, dot, float, max, mix, normalize, normalMap, normalView, positionView, pow, texture, uniform, vec3, vec4
} from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Core3D } from '../src/3d/core3d.js';
import { drawHexShips3D, initHexShips3D, resizeHexShips3D, updateHexShips3D } from '../src/3d/hexShips3D.js';
import { SimClock } from '../src/game/simClock.js';
import { PORT_SPACE_LIGHT } from '../src/3d/portBuildings/portBuildings3D.js';
import { portHubMatrixElements, portModuleFrame } from '../src/3d/portBuildings/portModuleTraffic.js';
import { installHeightHook, mapZ, unmapZ } from './ring-dzielnice/huta/kompleks/wysokosci.js';
import { KociolObraz } from './ring-dzielnice/huta/kociol/obraz.js';

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot') === '1';
// bryły z TRELLIS w całości: wersje odchudzone w Comfy przed wypiekiem (40 tys. tr.)
const DIR = (params.get('dir') || '.tmp/trellis/gotowe-c40').replace(/^\/+|\/+$/g, '');
if (shotMode) document.body.classList.add('shot');
installHeightHook();
const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const HZ = 0.42;                 // konwencja gry: nad płaszczyzną × 0,42
const DECK_Y = 400;              // wierzch kotła w układzie komory (KOMORA.deckY)
const LIFT = 760;                // komora nad płaszczyzną gry (pierścień podpór y −360 = płaszczyzna gry)
const LAYER = 1;

const errors = [];
function reportError(text) {
  errors.push(String(text).slice(0, 2000));
  const el = $('errors');
  el.style.display = 'block';
  el.textContent = errors.join('\n\n');
  console.error(text);
}
addEventListener('error', (e) => reportError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
addEventListener('unhandledrejection', (e) => reportError(`Promise: ${e.reason?.stack || e.reason}`));

// ---------------------------------------------------------------------------
// Core3D jak w grze
const canvas2d = $('c');
const ctx2d = canvas2d.getContext('2d');
const glCanvas = $('webgl-layer');
let W = canvas2d.width = innerWidth;
let H = canvas2d.height = innerHeight;
glCanvas.width = W;
glCanvas.height = H;
initHexShips3D({ canvas: glCanvas });
addEventListener('resize', () => {
  W = canvas2d.width = innerWidth;
  H = canvas2d.height = innerHeight;
  resizeHexShips3D(W, H);
});

// Początek daleko od zera (precyzja float32 jak w grze) = środek komory kotła. Słońce jak w demie huty (31° nad pokładem).
const P0 = Object.freeze({ x: 7_080_000, y: 6_290_000 });
window.SUN = { x: P0.x - 1_000_000, y: P0.y - 640_000, r: 2600 };
const SUN_ELEVATION = 31;
function sunDirChamber() {
  const az = Math.atan2(-(window.SUN.y - P0.y), window.SUN.x - P0.x);
  const el = SUN_ELEVATION * DEG;
  return [Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az)];
}
const SUN_C = sunDirChamber();                                   // układ komory (y w górę)
const SUN_W = new THREE.Vector3(SUN_C[0], -SUN_C[2], SUN_C[1]);   // scena (z w górę): komora (x, y, z) → (x, −z, y)
const SUN_COLOR = [...PORT_SPACE_LIGHT.sunColor];
const AMBIENT = [0.1, 0.12, 0.165];

(function addStars() {
  const n = 2400;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let seed = 4127;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rnd() - 0.5) * 900000;
    pos[i * 3 + 1] = (rnd() - 0.5) * 620000;
    pos[i * 3 + 2] = -90000 - rnd() * 40000;
    const b = Math.pow(rnd(), 6) * 1.2 + 0.05;
    col[i * 3] = b; col[i * 3 + 1] = b * 0.95; col[i * 3 + 2] = b * 1.02;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  pts.frustumCulled = false;
  pts.position.set(P0.x, -P0.y, 0);
  pts.layers.set(LAYER);
  Core3D.scene.add(pts);
})();

// ---------------------------------------------------------------------------
// Płyta pod obiektami (płaszczyzna gry, z = 0): ciemny pokład, żeby bryły nie wisiały w próżni
const host = new THREE.Group();
host.name = 'Próba TRELLIS (gospodarz)';
host.position.set(P0.x, -P0.y, 0);
Core3D.scene.add(host);
const deckMat = new MeshBasicNodeMaterial();
{
  const N = normalView;
  const L = normalize(cameraViewMatrix.mul(vec4(SUN_W.x, SUN_W.y, SUN_W.z, 0.0)).xyz);
  deckMat.colorNode = vec3(0.075, 0.08, 0.088).mul(vec3(...SUN_COLOR).mul(max(dot(N, L), 0.0)).add(vec3(...AMBIENT).mul(2.0)));
}
const deck = new THREE.Mesh(new THREE.PlaneGeometry(9000, 7000), deckMat);
deck.name = 'Pokład próby';
deck.position.set(600, -400, -2);
deck.layers.set(LAYER);
host.add(deck);

// Kocioł (wzorzec wyglądu): grupa komory podniesiona o LIFT, w niej ramka huba (x → X, y → Z, z → −Y) i przesunięcie
// o −deckY (jak `wRoot` w `kompleks/montaz.js`)
const chamberHost = new THREE.Group();
chamberHost.name = 'Komora kotła';
chamberHost.position.set(0, 0, LIFT);
chamberHost.userData.hutaZ = HZ;
host.add(chamberHost);
const kRoot = new THREE.Group();
kRoot.matrixAutoUpdate = false;
kRoot.matrix.fromArray(portHubMatrixElements(portModuleFrame(0, 0, -Math.PI / 2))).multiply(new THREE.Matrix4().makeTranslation(0, -DECK_Y, 0));
chamberHost.add(kRoot);
const kociol = new KociolObraz({ root: kRoot, numer: 1, metal: 0, line: null });
kociol.setLayers(LAYER);
kociol.setSun(SUN_C, SUN_COLOR, AMBIENT);
// komory huty tu nie ma (to osobny moduł) — otwór kotła zasłania ciemna płyta 150 j. pod wierzchem
const mouthMat = new MeshBasicNodeMaterial();
mouthMat.colorNode = vec3(0.018, 0.016, 0.015);
const mouth = new THREE.Mesh(new THREE.CircleGeometry(600, 48), mouthMat);
mouth.name = 'Zaślepka otworu kotła';
mouth.rotation.x = -Math.PI / 2;
mouth.position.y = DECK_Y - 150;
mouth.layers.set(LAYER);
kRoot.add(mouth);
const kF = { cam: [0, 3000, 0], pxK: 1000, time: 0, belt: 0, heat: 0, grav: 0, zeroG: 0 };

// ---------------------------------------------------------------------------
// Bryły TRELLIS: wymiary 1:1 (rysunek × 0,42 nad płaszczyzną), miejsce w układzie gry względem środka kotła
// [x, y (gra, w dół)], obrót wokół pionu. Proporcje z obwiedni GLB (Blender, Z w górę).
const OBIEKTY = [
  { id: 'separator', file: 'separator.glb', len: 1300, at: [1500, -1450], rot: 0 },
  { id: 'hala', file: 'hala.glb', len: 2400, at: [2100, 1150], rot: 0 },
  { id: 'blok', file: 'blok.glb', len: 1250, at: [-1100, 1800], rot: 0 },
  // SEPARATOR ZŁOŻONY Z CZĘŚCI (sesja prowadząca): dwa gładkie zbiorniki z TRELLIS, rama, pomosty, barierki, rury
  // i oznaczenia z Blendera (`bl_zloz_separator.py`); ta sama długość rzutu co separator w całości (ten stoi dalej na północ),
  // przy kotle; front z napisami (−Y Blendera) patrzy na południe (+y gry)
  { id: 'separator_zlozony', file: 'separator_zlozony.glb', dir: '.tmp/trellis/gotowe', len: 1300, at: [1500, -650], rot: 0, opt: 'zlozony' }
];
const trellisRoot = new THREE.Group();
trellisRoot.name = 'Bryły TRELLIS';
trellisRoot.userData.hutaZ = HZ;
host.add(trellisRoot);
const U = { sunW: uniform(SUN_W.clone()), sunColor: uniform(new THREE.Vector3(...SUN_COLOR)), ambient: uniform(new THREE.Vector3(...AMBIENT)) };

/** Materiał bryły: tekstury z GLB (base color, ORM, normalne), słońce i niebo jak kocioł (analitycznie, widok). */
const _matCache = new Map();
function trellisMaterial(src) {
  // jeden graf na materiał GLB (GLTFLoader dzieli materiały między siatkami)
  if (_matCache.has(src)) return _matCache.get(src);
  const m = new MeshBasicNodeMaterial();
  _matCache.set(src, m);
  m.name = `trellis:${src.name || 'bryla'}`;
  // dwustronne z GLB: `normalView` three r183 odwraca się sam przy DoubleSide (`directionToFaceDirection`)
  m.side = src.side;
  const base = src.map ? texture(src.map).rgb : vec3(...src.color.toArray());
  const ao = src.aoMap ? texture(src.aoMap).r : float(1);
  const rough = src.roughnessMap ? texture(src.roughnessMap).g.mul(src.roughness) : float(src.roughness);
  const metal = src.metalnessMap ? texture(src.metalnessMap).b.mul(src.metalness) : float(src.metalness);
  const N = (src.normalMap ? normalMap(texture(src.normalMap)) : normalView).toVar('trN');
  const L = normalize(cameraViewMatrix.mul(vec4(U.sunW, 0.0)).xyz).toVar('trL');
  const V = normalize(positionView.negate()).toVar('trV');
  const ndl = max(dot(N, L), 0.0).toVar('trNdl');
  const sky = clamp(dot(N, normalize(cameraViewMatrix.mul(vec4(0.0, 0.0, 1.0, 0.0)).xyz)).mul(0.35).add(0.65), 0.3, 1.0);
  const diff = base.mul(float(1).sub(metal.mul(0.7)));
  const Hh = normalize(L.add(V));
  const shin = mix(float(96), float(6), clamp(rough, 0.0, 1.0));
  const f0 = mix(vec3(0.04), base, metal);
  const spec = f0.mul(pow(max(dot(N, Hh), 0.0), shin)).mul(ndl).mul(float(1).sub(rough).mul(0.8).add(0.2));
  const lit = diff.mul(U.sunColor.mul(ndl).add(U.ambient.mul(sky).mul(ao).mul(2.4))).add(spec.mul(U.sunColor));
  // farba w słońcu pod progiem poświaty (jak kocioł)
  m.colorNode = lit.min(vec3(0.86));
  return m;
}

const loaded = [];
const loader = new GLTFLoader();
async function loadAll() {
  for (const o of OBIEKTY) {
    if (o.opt && params.get(o.opt) === '0') continue;
    $('load').textContent = `Wczytuję ${o.file}…`;
    const t0 = performance.now();
    const gltf = await loader.loadAsync(`/${o.dir || DIR}/${o.file}`);
    const scene = gltf.scene;
    let tris = 0;
    const texSizes = new Set();
    const meshes = [];
    scene.traverse((n) => {
      if (!n.isMesh) return;
      tris += (n.geometry.index ? n.geometry.index.count : n.geometry.attributes.position.count) / 3;
      const src = n.material;
      for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap']) if (src[k]?.image) texSizes.add(`${k}:${src[k].image.width}`);
      n.material = trellisMaterial(src);
      n.layers.set(LAYER);
      n.frustumCulled = false;
      meshes.push(n);
    });
    // obwiednia (glTF Y w górę) → skala do długości `len`, podstawa na płaszczyźnie gry
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const k = o.len / Math.max(size.x, size.z);
    const wrap = new THREE.Group();
    wrap.name = `TRELLIS ${o.id}`;
    scene.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    const inner = new THREE.Group();
    inner.rotation.x = Math.PI / 2;                       // glTF Y → scena Z
    inner.scale.setScalar(k);
    inner.add(scene);
    wrap.add(inner);
    wrap.position.set(o.at[0], -o.at[1], 0);
    wrap.rotation.z = o.rot;
    trellisRoot.add(wrap);
    loaded.push({
      id: o.id, meshes, draws: meshes.length, materials: new Set(meshes.map((q) => q.material)).size, tris, tex: [...texSizes], ms: Math.round(performance.now() - t0),
      sizeTrue: [+(size.x * k).toFixed(0), +(size.z * k).toFixed(0), +(size.y * k).toFixed(0)],
      drawnH: +mapZ(size.y * k, HZ).toFixed(0)
    });
  }
}

// ---------------------------------------------------------------------------
// Kamery: G — kamera gry (fov 35, wysokość z zoomu), U — ukos (perspektywa jak `cineCamera` w demie huty)
const state = { mode: 'top', cam: { x: P0.x + 300, y: P0.y + 300, zoom: 0.74, roll: 0 } };
const cine = { az: 2.3, el: 0.55, dist: 5200, at: [300, 0, 300], persp: new THREE.PerspectiveCamera(42, 1, 5, 400000), target: new THREE.Vector3(), cam: null };
cine.persp.up.set(0, 0, 1);                               // scena: z w górę
function cineCamera() {
  const p = cine.persp;
  const ce = Math.cos(cine.el);
  cine.target.set(P0.x + cine.at[0], -(P0.y + cine.at[2]), mapZ(cine.at[1], HZ));
  p.aspect = W / Math.max(1, H);
  p.near = Math.max(5, cine.dist * 0.03);
  p.updateProjectionMatrix();
  p.position.set(cine.target.x + Math.cos(cine.az) * ce * cine.dist, cine.target.y - Math.sin(cine.az) * ce * cine.dist, cine.target.z + Math.sin(cine.el) * cine.dist);
  p.lookAt(cine.target);
  p.updateMatrixWorld();
  if (!cine.cam) cine.cam = { mode: 'free3d', position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 42, near: 5, far: 400000, zoom: 1 };
  cine.cam.near = p.near;
  cine.cam.position.copy(p.position);
  cine.cam.quaternion.copy(p.quaternion);
  cine.cam.x = p.position.x;
  cine.cam.y = -p.position.y;
  return cine.cam;
}

const cullInfo = { x: 0, y: 0, drawHalfW: 0, drawHalfH: 0, halfW: 0, halfH: 0 };
const lastInfo = { calls: 0, triangles: 0 };
function render(realDt) {
  const cam = state.mode === 'cine' ? cineCamera() : state.cam;
  const pxScale = Core3D.pxScale || 1;
  const fov = state.mode === 'cine' ? 42 : (Core3D.cameraPersp?.fov || 35);
  // kamera w układzie komory kotła (1:1): x = X − P0.x, z = y gry − P0.y, y = wysokość 1:1 − 360
  let cx, cz, camZ;
  if (state.mode === 'cine') {
    const p = cine.persp.position;
    cx = p.x - P0.x; cz = -(p.y + P0.y); camZ = p.z;
  } else {
    cx = cam.x - P0.x; cz = cam.y - P0.y;
    camZ = (H * 0.5) / Math.tan(fov * 0.5 * DEG) / cam.zoom;
  }
  kF.cam[0] = cx; kF.cam[1] = unmapZ(camZ, HZ) + DECK_Y - LIFT; kF.cam[2] = cz;
  kF.pxK = (H * pxScale * 0.5) / Math.tan(fov * 0.5 * DEG);
  kF.time += realDt;
  kociol.frame(kF);
  const zoom = state.mode === 'cine' ? 1 : cam.zoom;
  cullInfo.x = cam.x; cullInfo.y = cam.y;
  cullInfo.drawHalfW = W * 0.5 / zoom + 600; cullInfo.drawHalfH = H * 0.5 / zoom + 600;
  cullInfo.halfW = cullInfo.drawHalfW * 3; cullInfo.halfH = cullInfo.drawHalfH * 3;
  SimClock.advance(realDt);
  updateHexShips3D(cam, [], cullInfo);
  drawHexShips3D(ctx2d, W, H);
  const r = Core3D.lastFrameRenderInfo?.total || Core3D.renderer?.info?.render || null;
  lastInfo.calls = r ? r.calls || 0 : 0;
  lastInfo.triangles = r ? r.triangles || 0 : 0;
}

// ---------------------------------------------------------------------------
// Pipeline'y synchroniczne (rysunek bez rozgrzewki) — ma być 0 po starcie
const pipes = { list: [], atReady: 0 };
function hookPipelines() {
  const pu = Core3D.renderer?.backend?.pipelineUtils;
  if (!pu || pu.__trHook) return;
  pu.__trHook = true;
  const orig = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, promises) {
    if (pipes.list.length < 4096) pipes.list.push({ sync: !promises, name: `${ro?.material?.name || ro?.material?.type || '?'} @ ${ro?.object?.name || ro?.object?.type || '?'}` });
    return orig.call(this, ro, promises);
  };
}

// ---------------------------------------------------------------------------
// Sterowanie
const VIEW_ZOOMS = { Digit1: 0.74, Digit2: 1, Digit3: 3.2 };
addEventListener('keydown', (e) => {
  if (e.code === 'KeyG') state.mode = 'top';
  else if (e.code === 'KeyU') state.mode = 'cine';
  else if (VIEW_ZOOMS[e.code]) { state.mode = 'top'; state.cam.zoom = VIEW_ZOOMS[e.code]; }
});
let drag = null;
canvas2d.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas2d.setPointerCapture(e.pointerId); });
canvas2d.addEventListener('pointerup', () => { drag = null; });
canvas2d.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  if (state.mode === 'cine') { cine.az -= dx * 0.005; cine.el = Math.max(0.05, Math.min(1.5, cine.el + dy * 0.004)); }
  else { state.cam.x -= dx / state.cam.zoom; state.cam.y -= dy / state.cam.zoom; }
});
canvas2d.addEventListener('wheel', (e) => {
  e.preventDefault();
  const f = Math.exp(-e.deltaY * 0.0012);
  if (state.mode === 'cine') cine.dist = Math.max(600, Math.min(30000, cine.dist / f));
  else state.cam.zoom = Math.max(0.035, Math.min(3.2, state.cam.zoom * f));
}, { passive: false });

let lastMs = performance.now();
let hudAt = 0;
function loop(now) {
  const realDt = Math.min(0.1, Math.max(0, (now - lastMs) / 1000));
  lastMs = now;
  try { render(realDt); } catch (err) { reportError(err.stack || String(err)); return; }
  if (now - hudAt > 300) {
    hudAt = now;
    $('stats').textContent = `${state.mode === 'cine' ? 'ukos' : `kamera gry, zoom ${state.cam.zoom.toFixed(2)}`}\n` +
      loaded.map((o) => `${o.id}: ${o.tris.toLocaleString('pl')} tr., ${o.sizeTrue.join(' × ')} j. (rys. wys. ${o.drawnH})`).join('\n') +
      `\nrysunki ${lastInfo.calls}, trójkąty ${lastInfo.triangles.toLocaleString('pl')}\nGPU ${(Core3D.gpuFrameMs || 0).toFixed(2)} ms` +
      `\npipeline'y sync po starcie: ${pipes.list.slice(pipes.atReady).filter((p) => p.sync).length}`;
  }
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// API zrzutów
window.__trellis = {
  ready: false,
  camera(x, y, zoom) { state.mode = 'top'; state.cam.x = P0.x + x; state.cam.y = P0.y + y; state.cam.zoom = zoom; return true; },
  cine(az, el, dist, x, h, y) { state.mode = 'cine'; cine.az = az; cine.el = el; cine.dist = dist; cine.at = [x, h, y]; return true; },
  async renderFrames(n = 3) {
    for (let i = 0; i < n; i++) { render(1 / 60); await new Promise((ok) => requestAnimationFrame(ok)); }
    return true;
  },
  stats() {
    return {
      objects: loaded.map(({ meshes, ...o }) => o), calls: lastInfo.calls, triangles: lastInfo.triangles,
      gpuMs: Core3D.gpuFrameMs || 0, kociolVerts: kociol.verts,
      syncAfterReady: pipes.list.slice(pipes.atReady).filter((p) => p.sync).map((p) => p.name),
      syncAll: pipes.list.filter((p) => p.sync).length, errors
    };
  },
  get state() { return state; },
  get cineState() { return cine; }
};

// ---------------------------------------------------------------------------
// Start
try {
  if (!(await Core3D.ready)) throw new Error(`WebGPU: ${Core3D.gpuError || 'brak urządzenia — demo wymaga przeglądarki z WebGPU'}`);
  hookPipelines();
  await loadAll();
  host.updateMatrixWorld(true);
  $('load').textContent = 'Rozgrzewka…';
  await Core3D.warmup.now([...kociol.warmupMeshes(), deck, mouth, ...loaded.flatMap((o) => o.meshes)], { name: 'próba TRELLIS', layer: LAYER });
  for (let k = 0; k < 6; k++) { render(0); await new Promise((ok) => setTimeout(ok, 30)); }
  pipes.atReady = pipes.list.length;
  $('load').style.display = 'none';
  window.__trellis.ready = true;
  if (!shotMode) { lastMs = performance.now(); requestAnimationFrame(loop); }
} catch (err) {
  reportError(err.stack || String(err));
}
