// dema/planeta-zblizenie.js
//
// DEMO PLANETY Z BLISKA (2026-11-09, prośba użytkownika: „piękne proceduralne planety … wulkany … brakuje mi grafiki
// na zbliżeniu”). Planeta wulkaniczna z generatora (src/3d/planetGen/) w widoku gry: kamera z góry na płaszczyznę gry,
// słońce w płaszczyźnie gry z boku, od całej tarczy do zbliżenia bojowego (px na jednostkę gry przy promieniu planety
// R_GAME). Pod kamerą piecze się WYCINEK mapy (planetGenPatch.js), materiał zbliżenia (planetGenSurfaceNear.tsl.js)
// dokłada żar płynącej lawy, a erupcja — pióropusz liczony marszem promienia z cieniem na gruncie
// (planetGenPlume.tsl.js). Własny WebGPURenderer i post jak w grze (bloom gry → ACES gry → sRGB), jak
// dema/generator-planet.js.
import * as THREE from 'three/webgpu';
import '../src/3d/three/zgodnosc.js';
import { max, nodeObject, pass, uniform, vec3, vec4 } from 'three/tsl';
import { BloomGry } from '../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { PlanetGenBaker } from '../src/3d/planetGen/planetGenBaker.js';
import { createGenNearBody } from '../src/3d/planetGen/planetGenNear.js';
import { freshSeed, mix32 } from '../src/3d/planetGen/planetGenRng.js';
import { rotateY } from '../src/3d/planetGen/planetGenStorms.js';
import { describePlace } from '../src/3d/planetGen/planetGenPlace.js';
import { planetCities, CITY_STYLES, CITY_STYLE_DEFAULT } from '../src/3d/planetGen/planetGenCities.js';
import { createSiege, siegeHit, siegeStatus, nextTarget } from '../src/3d/planetGen/planetGenSiege.js';
import { exportPlanet, loadPlanet } from '../src/3d/planetGen/planetGenFiles.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DEG = Math.PI / 180;
const errEl = $('err');
function showError(text) { errEl.style.display = 'block'; errEl.textContent += `${text}\n`; console.error(text); }
addEventListener('error', (e) => showError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
addEventListener('unhandledrejection', (e) => showError(`Promise: ${e.reason?.stack || e.reason}`));
if (params.get('test') === '1') document.body.classList.add('test');

/** Promień planety w jednostkach gry (planeta spoza ringów: promień bazowy 2 800 × 4,5 — planet3d.assets.js). */
const R_GAME = 12600;
const STYLES = [['popiol', 'popiół', 'wulkany'], ['lawa', 'lawa', 'morza lawy'], ['siarka', 'siarka', 'jak Io'], ['terran', 'terrańska', 'lądy i morza']];
const STYLE_SEED = { popiol: 2902783164, lawa: 4139236332, siarka: 1679835275, terran: 21 };
const typeOf = (style) => (style === 'terran' ? 'terran' : 'volcanic');

// ── Renderer i post jak w grze ─────────────────────────────────────────────────────────────────────────────────
const canvas = $('gpu');
const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, znacznikiCzasu: params.get('gpu') === '1' });
const DPR = Math.max(0.5, Math.min(2, Number(params.get('dpr')) || window.devicePixelRatio || 1));
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight, false);
renderer.setClearColor(0x000000, 1);
await renderer.init();
if (!renderer.backend?.isWebGPUBackend) showError('WebGPU niedostępne — demo wymaga przeglądarki z WebGPU.');
// Osłona jak Core3D._guardPendingPipelines (pipeline z compileAsync w cache, zanim GPU go odda).
const guardStats = { skipped: 0, names: [] };
{
  const backend = renderer.backend;
  const draw = backend.draw;
  backend.draw = function drawWhenPipelineReady(renderObject, info) {
    const data = this.get(renderObject.pipeline);
    if (data.pipeline === undefined && data.error !== true) {
      guardStats.skipped++;
      if (guardStats.names.length < 24) guardStats.names.push(`${renderObject.material?.name || '?'} @ ${performance.now().toFixed(0)} ms`);
      return undefined;
    }
    return draw.call(this, renderObject, info);
  };
}

const scene = new THREE.Scene();
// widok gry: kamera ortho z góry; widok orbitalny: kamera perspektywiczna krążąca wokół planety
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -50, 50);
cam.position.set(0, 0, 20);
const orb = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.02, 400);

// Gwiazdy tła (punkty 1 px, nieruchome; ziarno stałe): płaszczyzna za planetą dla widoku z góry, sfera dla orbitalnego.
const stars = {};
{
  const mk = (n, place) => {
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    let s = 12345;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) {
      pos.set(place(rnd), i * 3);
      const b = Math.pow(rnd(), 4) * 0.7 + 0.03;
      col.set([b, b * 0.97, b * 1.05], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, new THREE.PointsNodeMaterial({ vertexColors: true, sizeAttenuation: false, size: 1, depthWrite: false }));
    p.frustumCulled = false;
    scene.add(p);
    return p;
  };
  stars.top = mk(4000, (rnd) => [(rnd() * 2 - 1) * 4, (rnd() * 2 - 1) * 2.4, -30]);
  stars.orbit = mk(9000, (rnd) => {
    const z = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    return [r * Math.cos(a) * 150, z * 150, r * Math.sin(a) * 150];
  });
}

const uBloomOn = uniform(1);
const pipes = {};
const passes = {};
for (const [name, camera] of [['top', cam], ['orbit', orb]]) {
  const p = new THREE.RenderPipeline(renderer);
  const sp = pass(scene, camera, { samples: 4 });
  const col = sp.getTextureNode('output');
  const bloom = nodeObject(new BloomGry(col, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  p.outputNode = vec4(linearDoSrgb(acesGry(max(col.rgb.add(bloom.rgb.mul(uBloomOn)), vec3(0.0)))), 1.0);
  p.outputColorTransform = false;
  pipes[name] = p;
  passes[name] = sp;
}

// ── Stan ──────────────────────────────────────────────────────────────────────────────────────────────────────
const num = (k, d) => (params.has(k) && Number.isFinite(Number(params.get(k))) ? Number(params.get(k)) : d);
const ULTRA = params.has('ultra') ? params.get('ultra') !== '0' : innerWidth * DPR > 3000;
const pickNum = (key, allowed, def) => (allowed.includes(Number(params.get(key))) ? Number(params.get(key)) : def);
const S = {
  style: STYLE_SEED[params.get('styl')] ? params.get('styl') : 'terran',
  seed: params.has('ziarno') ? (Number(params.get('ziarno')) >>> 0) : null,
  // widok: 'orbit' — kamera perspektywiczna przy krawędzi tarczy, 'top' — widok gry (z góry, ortho)
  view: params.get('widok') === 'gora' ? 'top' : (params.get('widok') === 'orbita' ? 'orbit' : null),
  cx: 0, cy: 0, zoom: 0.05,           // widok z góry: środek kadru [R], px na jednostkę gry
  // widok orbitalny: azymut i wysokość kamery nad środkiem planety [rad], odległość [R], przesunięcie celu [R]
  orb: { az: num('az', 0.2), el: num('el', 0.5), dist: num('odl', 1.62), px: num('px', 0.52), py: num('py', 0.2) },
  pora: num('pora', 90), doba: num('doba', 0), lavaRate: 1,
  // pogoda: mnożnik czasu (0 — stoi; `?pogoda=off` — mapa chmur wypieczona raz, bez pogody)
  wx: num('pogoda', 1), wxOn: params.get('pogoda') !== 'off',
  patchOn: params.get('wycinki') !== '0', lavaOn: true, cloudsOn: false,
  // chmury jako bryła: przełącznik osobno dla widoku orbitalnego i widoku z góry; domyślnie w obu (`?bryla=0` —
  // płaska maska w obu)
  volOrbit: params.get('bryla') !== '0', volTop: params.get('bryla') !== '0', auroraOn: true, atmOn: true,
  // TRYB ULTRA (`?ultra=1|0`, domyślnie na szerokich ekranach): mapa planety 4096 × 2048 zamiast 2048 × 1024, siatka
  // rzek 4096 (dwa razy gęstsza sieć), okno pod kamerą 6144 × 3072. `?mapa=`, `?rzeki=`, `?wycinek=` — wprost.
  ultra: ULTRA,
  // roślinność planety terrańskiej: '' — z ziarna; zielona | czerwona | purpurowa | zlota | morska | oliwkowa
  veg: ['zielona', 'czerwona', 'purpurowa', 'zlota', 'morska', 'oliwkowa'].includes(params.get('ros')) ? params.get('ros') : '',
  // styl miast planety (`?miasto=ziemski|neon|monument`, lista w panelu) — w grze wynika z frakcji władającej planetą
  cityStyle: CITY_STYLES.includes(params.get('miasto')) ? params.get('miasto') : CITY_STYLE_DEFAULT,
  // PLANETA Z PLIKÓW (`?plik=nazwa` → /.tmp/planety/nazwa/ albo `?plik=ścieżka/od/korzenia`): gotowe mapy zamiast
  // wypieku — planety przygotowane (planetGenFiles.js; zapis: scripts/webgpu/planeta-wypal.mjs)
  file: params.get('plik') ? (params.get('plik').includes('/') ? `/${params.get('plik').replace(/^\/+|\/+$/g, '')}/` : `/.tmp/planety/${params.get('plik')}/`) : null,
  mapW: pickNum('mapa', [2048, 4096, 8192], ULTRA ? 4096 : 2048),
  drainW: pickNum('rzeki', [1024, 2048, 4096], ULTRA ? 4096 : 2048),
  patchW: pickNum('wycinek', [2048, 4096, 6144, 8192], ULTRA ? 6144 : (innerWidth * DPR > 3000 ? 4096 : 2048)),
  // OSTROŚĆ (domyślnie): okno pod kamerą w proporcji ekranu (1,3 × ekran w pikselach urządzenia), poziom okna
  // dobierany do piksela, okna w stosie (główne + zapas oktawę grubszy; trzy miejsca wypieku). `?okno=stare` — dawny dobór (okno 2:1 obejmujące cały kadr, poziom co oktawę) do porównań;
  // `?wycinek=` — jawna szerokość okna 2:1
  sharp: params.get('okno') !== 'stare',
  body: null, baked: null, spec: null, vents: [], ventIdx: 0, lavaStrength: 1,
  busy: 0, paused: false, frameNo: 0, gen: 0, volcanic: true,
  stats: { bakeMs: 0, fps: 0, gpuMs: null, frameMs: 0 }
};
const baker = new PlanetGenBaker(renderer);
const keys = new Set();

function seedForStyle(style, base) {
  if (style === 'terran') return base >>> 0;
  const want = { popiol: 'popiół', lawa: 'lawa', siarka: 'siarka' }[style];
  for (let i = 0; i < 400; i++) {
    const seed = mix32(base, i + 1);
    if (describePlanet({ type: 'volcanic', seed }).look.style === want) return seed;
  }
  return base;
}

// ── Wulkany: kandydaci z map planety (odczyt CPU raz po wypieku) ─────────────────────────────────────────────────
const h2f = (u) => { const e = (u >> 10) & 31; const m = u & 1023; const sg = u >> 15 ? -1 : 1; return e === 0 ? sg * m * 5.96e-8 : (e === 31 ? 0 : sg * Math.pow(2, e - 15) * (1 + m / 1024)); };
function uvDir(u, v) {
  const phi = 2 * Math.PI * u;
  const th = Math.PI * (1 - v);
  return new THREE.Vector3(-Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
}
async function findVents(baked) {
  const rm = baked.rt.mask;
  const rr = baked.rt.relief;
  const W = rm.width;
  const H = rm.height;
  const mp = await renderer.readRenderTargetPixelsAsync(rm, 0, 0, W, H);
  const rp = await renderer.readRenderTargetPixelsAsync(rr, 0, 0, W, H);
  const mRow = mp.length / H;
  const rRow = rp.length / H;
  const cell = 16;
  const out = [];
  for (let cy = Math.floor(H * 0.12 / cell); cy < Math.ceil(H * 0.88 / cell); cy++) {
    for (let cx = 0; cx < W / cell; cx++) {
      let best = -1; let bx = 0; let by = 0; let sum = 0; let bh = 0; let bl = 0;
      for (let y = cy * cell; y < (cy + 1) * cell; y++) {
        for (let x = cx * cell; x < (cx + 1) * cell; x++) {
          const L = mp[y * mRow + x * 4] / 255;
          sum += L;
          if (L < 0.3) continue;
          const h = h2f(rp[y * rRow + x * 4]);
          const sc = L * (0.55 + 0.45 * Math.min(1, Math.max(0, h / 4)));
          if (sc > best) { best = sc; bx = x; by = y; bh = h; bl = L; }
        }
      }
      const mean = sum / (cell * cell);
      // jezioro albo szczyt z lawą, nie środek morza lawy
      if (best > 0 && mean < 0.5) out.push({ score: best * (1.2 - mean), dir: uvDir((bx + 0.5) / W, (by + 0.5) / H), h: bh, lava: bl });
    }
  }
  out.sort((a, b) => b.score - a.score);
  const keep = [];
  for (const c of out) {
    if (keep.every((k) => k.dir.dot(c.dir) < Math.cos(0.07))) keep.push(c);
    if (keep.length >= 48) break;
  }
  return keep;
}

// Planeta z wodą: ciekawe miejsca = wybrzeże przy górach (pół komórki lądu, wysoki szczyt), bez czap polarnych.
async function findCoasts(baked) {
  const rr = baked.rt.relief;
  const W = rr.width;
  const H = rr.height;
  const rp = await renderer.readRenderTargetPixelsAsync(rr, 0, 0, W, H);
  const rRow = rp.length / H;
  const cell = 24;
  const out = [];
  for (let cy = Math.floor(H * 0.2 / cell); cy < Math.ceil(H * 0.8 / cell); cy++) {
    for (let cx = 0; cx < W / cell; cx++) {
      let land = 0; let top = 0; let bx = 0; let by = 0; let coast = 1e9;
      for (let y = cy * cell; y < (cy + 1) * cell; y += 2) {
        for (let x = cx * cell; x < (cx + 1) * cell; x += 2) {
          const h = h2f(rp[y * rRow + x * 4]);
          if (h > 0) land++;
          if (h > top) top = h;
          if (Math.abs(h) < coast) { coast = Math.abs(h); bx = x; by = y; }
        }
      }
      const frac = land / (cell * cell / 4);
      if (frac > 0.2 && frac < 0.8 && top > 0.6) out.push({ score: Math.min(top, 5) * (1 - Math.abs(frac - 0.5) * 1.6), dir: uvDir((bx + 0.5) / W, (by + 0.5) / H), h: top, lava: 0 });
    }
  }
  out.sort((a, b) => b.score - a.score);
  const keep = [];
  for (const c of out) {
    if (keep.every((k) => k.dir.dot(c.dir) < Math.cos(0.22))) keep.push(c);
    if (keep.length >= 32) break;
  }
  return keep;
}

// Chwila pogody na start: z kilku chwil (co 150 s pogody) ta, w której zachmurzenie w promieniu ~13° od bohatera
// jest najbliższe umiarkowanemu — mała mapa pogody (256 × 128) i odczyt CPU na chwilę. `?czas=` podaje chwilę wprost.
async function pickWeatherTime(body, baked, hero) {
  const w = body.weather;
  if (!w || !hero || params.has('czas')) return;
  const t = baker.createWeatherTarget(256, 'start');
  const cosR = Math.cos(0.22);
  let best = w.time; let score = Infinity;
  try {
    for (let k = 0; k < 8; k++) {
      const time = k * 150;
      baker.bakeWeather(baked, t, w.snapshot(time), 0, 1);
      const px = await renderer.readRenderTargetPixelsAsync(t, 0, 0, 256, 128);
      const row = px.length / 128;
      let sum = 0; let n = 0;
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 256; x++) {
          if (uvDir((x + 0.5) / 256, (y + 0.5) / 128).dot(hero) < cosR) continue;
          sum += Math.pow(px[y * row + x * 4] / 255, 2.2);
          n++;
        }
      }
      const sc = Math.abs(sum / Math.max(1, n) - 0.24);
      if (sc < score) { score = sc; best = time; }
    }
  } finally { t.dispose(); }
  w.time = best;
}

// ── Budowa planety ────────────────────────────────────────────────────────────────────────────────────────────
async function build(style = S.style, seed = null) {
  const gen = ++S.gen;
  S.busy++;
  $('load').style.display = '';
  try {
    if (S.body) { scene.remove(S.body.group); S.body.dispose(); S.baked.dispose(); S.body = null; }
    S.style = style;
    S.seed = seed ?? STYLE_SEED[style];
    // planeta z plików: opis i rodzaj z pliku, mapy wczytane zamiast wypieku
    let filed = null;
    if (S.file && seed == null) {
      const meta = await (await fetch(`${S.file}meta.json`)).json();
      await baker.compile([meta.spec.type]);
      S.paused = true;
      try { filed = await loadPlanet(baker, S.file); } finally { S.paused = false; }
      S.seed = filed.spec.seed;
    }
    const type = filed ? filed.spec.type : typeOf(style);
    const volcanic = type === 'volcanic';
    if (!filed) await baker.compile([type]);
    // roślinność wprost (`?ros=`, lista w panelu) — tylko planety z lasem
    // klimat wprost: `?wilg=0…1,1` (mało — pustynie), `?temp=−0,3…0,3` (cieplej / zimniej)
    const lookO = {};
    if (params.has('wilg')) lookO.wet = num('wilg', 0.7);
    if (params.has('temp')) lookO.temp = num('temp', 0);
    // `?prowincje=0` — bez prowincji roślinności i z dawną barwą kęp (porównania)
    const vegO = {
      ...(S.veg && type === 'terran' ? { vegetation: S.veg } : {}), ...(type === 'terran' && Object.keys(lookO).length ? { look: lookO } : {}),
      ...(params.get('prowincje') === '0' ? { provinces: false } : {})
    };
    const spec0 = describePlanet({ type, seed: S.seed, ...vegO });
    // wulkaniczna — noc bez lawy: żar daje materiał zbliżenia (w dzień i w nocy), mapa nocy zostaje dla świateł kolonii
    // bohater dema (domyślne ziarno planety z wodą): zachmurzenie ze środka zakresu generatora (0,26–0,48; z ziarna
    // wyszło najmniejsze) — bryły chmur widać od razu; planety z „Losuj” mają je z ziarna. `?chmury=0…1` — wprost.
    const cover = params.has('chmury') ? num('chmury', 0.33) : (S.seed === STYLE_SEED[style] ? 0.33 : null);
    const heroClouds = !volcanic && cover != null && spec0.clouds ? { ...spec0.clouds, cover } : null;
    const spec = filed ? filed.spec : (volcanic ? describePlanet({ type, seed: S.seed, night: { lava: 0 } })
      : (heroClouds ? describePlanet({ type, seed: S.seed, clouds: heroClouds, ...vegO }) : spec0));
    S.paused = true;
    let baked = filed;
    if (baked) S.paused = false;
    // (`?miasta=0` — planeta bez miast, do porównań)
    else { try { baked = (await baker.bakeSystem([spec], { size: S.mapW, mask: true, drainSize: S.drainW, cities: params.get('miasta') !== '0' ? { style: S.cityStyle } : false }))[0]; } finally { S.paused = false; } }
    const vents = volcanic ? await findVents(baked) : await findCoasts(baked);
    if (gen !== S.gen) { baked.dispose(); return; }
    // MIASTO BOHATER (planeta z wodą): stolica planety staje przy dotychczasowym miejscu startowym dema (ujście rzeki
    // albo wybrzeże w okolicy), a kadr startowy przenosi się na nią — miasto widać od razu. Mapy planety dostają
    // nową listę miast (`setCities`), okna pod kamerą pieką się już z nią.
    S.start = vents[Math.max(0, vents.findIndex((v) => Math.abs(v.dir.y) < Math.sin(35 * DEG)))]?.dir || null;
    S.cities = [];
    if (!volcanic && baked.drainage && params.get('miasta') !== '0') {
      // OBLĘŻENIE: cele obrony miast (baterie, generatory osłon, bazy, kapitol) i lista trafień — stan przy wyniku
      // wypieku, grafy rysują z niego budowle i ślady ostrzału
      const hero = !baked.fromFiles && S.start ? planetCities(baked, { hero: [S.start.x, S.start.y, S.start.z], style: S.cityStyle }) : null;
      baked.siege = createSiege(hero || baked.cities || [], baked.spec.rKm);
      if (hero) baker.setCities(baked, hero);
      S.cities = baked.cities || [];
      // miasta jako miejsca kadru: stolica pierwsza (bohater dema), reszta po wybrzeżach
      S.cities.forEach((c, k) => {
        const v = { score: 99 - k, dir: new THREE.Vector3(c.dir[0], c.dir[1], c.dir[2]), h: 0, lava: 0, city: k };
        if (k === 0) vents.unshift(v); else vents.push(v);
      });
    }
    S.cityIdx = 0;
    S.siege = baked.siege || null;
    S.shot = null;
    S.lavaStrength = volcanic ? 0.55 + 0.6 * spec0.night.lava : 0;
    S.volcanic = volcanic;
    setToggle('t-clouds', 'cloudsOn', !volcanic);
    $('b-erupt').style.display = volcanic ? '' : 'none';
    $('b-vent').textContent = volcanic ? 'Następny wulkan' : 'Następne wybrzeże';
    $('b-city').style.display = volcanic ? 'none' : '';
    $('b-fire').style.display = volcanic ? 'none' : '';
    if (S.view === null) S.view = 'orbit';
    const body = createGenNearBody(spec, baked, baker, {
      // (najgłębszy poziom okna: 11 — teksel ~4 m przy mapie 4096; w kadrze ~30 km ulice miasta są ostre)
      lava: S.lavaStrength, patch: { ...patchSize(), maxLevel: pickNum('poziom', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 11) },
      // strumienie regionu pod kamerą (`?strumienie=0` — bez; `?region=2048` — większa siatka)
      streams: params.get('strumienie') === '0' ? false : { size: pickNum('region', [512, 1024, 1536, 2048], 1024) },
      weather: { speed: S.wx, time: num('czas', 0), size: Number(params.get('mapaPogody')) === 2048 ? 2048 : 1024 }
    });
    scene.add(body.group);
    // rozgrzewka materiałów w obu widokach (typ kamery wchodzi do klucza pipeline'u); pióropusz i obie postaci
    // chmur widoczne na czas kompilacji
    body.plume.visible = true;
    if (body.clouds) body.clouds.visible = true;
    if (body.cloudVol) body.cloudVol.visible = true;
    const prev = renderer.getRenderTarget();
    try {
      const jobs = [];
      for (const [name, camera] of [['top', cam], ['orbit', orb]]) {
        renderer.setRenderTarget(passes[name].renderTarget);
        jobs.push(compileAsyncNaCelu(renderer, body.group, camera, scene));
      }
      renderer.setRenderTarget(prev);
      await Promise.all(jobs);
    } catch (e) { renderer.setRenderTarget(prev); console.warn('compileAsync', e); }
    body.plume.visible = false;
    if (gen !== S.gen) { scene.remove(body.group); body.dispose(); baked.dispose(); return; }
    // pogoda na start: chwila z umiarkowanym zachmurzeniem nad bohaterem (demo ma pokazać chmury od razu)
    await pickWeatherTime(body, baked, vents[Math.max(0, vents.findIndex((v) => Math.abs(v.dir.y) < Math.sin(35 * DEG)))]?.dir);
    if (gen !== S.gen) { scene.remove(body.group); body.dispose(); baked.dispose(); return; }
    S.body = body; S.baked = baked; S.spec = spec; S.vents = vents;
    S.stormIdx = -1;
    // burza przy bohaterze (demo ma pokazać chmury burzowe z piorunami od razu): pierwszy układ burzowy planety
    // przeniesiony ~0,13 rad od miejsca-bohatera; reszta zostaje tam, gdzie wyszła z ziarna
    if (body.storms.length && params.get('burza') !== '0') {
      const hero = vents[Math.max(0, vents.findIndex((v) => Math.abs(v.dir.y) < Math.sin(35 * DEG)))];
      if (hero) {
        const dC = rotateY([hero.dir.x, hero.dir.y, hero.dir.z], -(body.clouds ? body.clouds.rotation.y : 0));
        const list = body.storms.map((s) => ({ ...s, dir: s.dir.slice() }));
        list[0].dir = nearDir(dC, num('burzaOdl', 0.13), num('burzaKat', 0.5));
        body.setStorms(list);
      }
    }
    // bohater: miasto-stolica (planeta z miastami) albo najlepszy wulkan / wybrzeże w pasie ±35° szerokości
    S.ventIdx = S.cities.length ? 0 : Math.max(0, vents.findIndex((v) => Math.abs(v.dir.y) < Math.sin(35 * DEG)));
    for (const b of document.querySelectorAll('#styles button')) b.classList.toggle('on', b.dataset.s === style);
  } finally {
    S.busy--;
    if (!S.busy) $('load').style.display = 'none';
  }
}

// Ustawia planetę tak, żeby wulkan `i` leżał 22° za terminatorem po stronie dnia (niskie słońce, długie cienie),
// i kadr nad nim.
// (widok orbitalny: słońce wyżej — jaśniejszy ląd i wyraźne barwy, cienie chmur nadal długie)
function goVent(i, zoom = 0.45, sunDeg = S.view === 'orbit' ? (S.volcanic ? 26 : 34) : (S.volcanic ? 22 : 20)) {
  const v = S.vents[i];
  if (!v || !S.body) return;
  S.ventIdx = i;
  const lonObj = Math.atan2(v.dir.x, v.dir.z);
  const lonScene = (S.pora - 90 + sunDeg) * DEG;
  S.body.mesh.rotation.y = lonScene - lonObj;
  S.body.mesh.updateMatrixWorld(true);
  const p = v.dir.clone().applyQuaternion(S.body.mesh.quaternion);
  S.cx = p.x; S.cy = p.y;
  if (zoom) S.zoom = zoom;
}
// Kamera orbitalna względem miejsca-bohatera: punkt pod kamerą przesunięty od niego o (dAz, dEl) [rad]; `abs` —
// kąty wprost w układzie sceny (słońce w +X przy porze 90°). Domyślnie: bohater po lewej, krawędź tarczy w prawym
// górnym rogu, kamera patrzy ku słońcu (odblask na morzu, srebrne brzegi chmur).
const ORB_DEFAULT = [-0.25, -0.2, 1.5, 0.42, 0.27];
function orbitAt(dAz = ORB_DEFAULT[0], dEl = ORB_DEFAULT[1], dist = ORB_DEFAULT[2], px = ORB_DEFAULT[3], py = ORB_DEFAULT[4], abs = false) {
  let lon = 0; let lat = 0;
  const v = S.vents[S.ventIdx];
  if (!abs && v && S.body) {
    const p = v.dir.clone().applyQuaternion(S.body.mesh.quaternion);
    lon = Math.atan2(p.x, p.z);
    lat = Math.asin(Math.max(-1, Math.min(1, p.y)));
  }
  Object.assign(S.orb, { az: lon + dAz, el: Math.max(-1.5, Math.min(1.5, lat + dEl)), dist, px, py });
}
function viewAll() {
  S.cx = 0; S.cy = 0;
  S.zoom = Math.min(innerWidth, innerHeight) / (2.25 * R_GAME);
}
const _inv = new THREE.Quaternion();
const _c = new THREE.Vector3();
function nearestVent() {
  if (!S.body || !S.vents.length) return -1;
  const r2 = S.cx * S.cx + S.cy * S.cy;
  if (r2 >= 1) return -1;
  _c.set(S.cx, S.cy, Math.sqrt(1 - r2)).applyQuaternion(_inv.copy(S.body.mesh.quaternion).invert());
  let best = -1; let bd = -2;
  for (let i = 0; i < S.vents.length; i++) { const d = S.vents[i].dir.dot(_c); if (d > bd) { bd = d; best = i; } }
  return best;
}
function toggleEruption() {
  const b = S.body;
  if (!b || !S.volcanic) return;
  if (b.eruption.on && b.eruption.off < 0) { b.stopEruption(); return; }
  const i = nearestVent();
  if (i >= 0) b.erupt(S.vents[i].dir);
}

// ── Kierunki planety widoczne w kadrze (dla wycinka) ─────────────────────────────────────────────────────────────
const _o = new THREE.Vector3();
const _r = new THREE.Vector3();
function viewDirsOrbit() {
  const b = S.body;
  _inv.copy(b.mesh.quaternion).invert();
  _o.setFromMatrixPosition(orb.matrixWorld);
  const out = [];
  let miss = false;
  const NX = 10; const NY = 6;
  for (let j = 0; j <= NY; j++) {
    for (let i = 0; i <= NX; i++) {
      _r.set(i / NX * 2 - 1, j / NY * 2 - 1, 0.5).unproject(orb).sub(_o).normalize();
      const bq = _o.dot(_r);
      const disc = bq * bq - (_o.lengthSq() - 1);
      if (disc <= 0 || -bq - Math.sqrt(disc) <= 0) { miss = true; continue; }
      _c.copy(_o).addScaledVector(_r, -bq - Math.sqrt(disc)).normalize().applyQuaternion(_inv);
      out.push([_c.x, _c.y, _c.z]);
    }
  }
  if (miss) {
    // krawędź tarczy w kadrze: punkty okręgu horyzontu, które rzutują się w kadr
    const d = _o.length();
    const ch = _o.clone().multiplyScalar(1 / d);
    const e1 = new THREE.Vector3(0, 1, 0).cross(ch);
    if (e1.lengthSq() < 1e-6) e1.set(1, 0, 0);
    e1.normalize();
    const e2 = ch.clone().cross(e1);
    const ct = 1 / d;
    const st = Math.sqrt(Math.max(0, 1 - ct * ct));
    for (let k = 0; k < 96; k++) {
      const a = k / 96 * 2 * Math.PI;
      _c.copy(ch).multiplyScalar(ct).addScaledVector(e1, st * Math.cos(a)).addScaledVector(e2, st * Math.sin(a));
      _r.copy(_c).project(orb);
      if (Math.abs(_r.x) > 1 || Math.abs(_r.y) > 1 || _r.z > 1) continue;
      _c.applyQuaternion(_inv);
      out.push([_c.x, _c.y, _c.z]);
    }
  }
  return out;
}
// Rozmiar okna pod kamerą: 1,3 × ekran w pikselach urządzenia (zaokrąglony w górę do 64, najwyżej 8192 szerokości) —
// przy tekselu ≤ piksel okno obejmuje cały kadr widoku z góry z zapasem na przesuwanie (dalej sięga okno-zapas). Z `?wycinek=` albo
// `?okno=stare`: okno 2:1 o podanej szerokości.
function patchSize() {
  if (!S.sharp || params.has('wycinek')) return { width: S.patchW, height: S.patchW / 2 };
  const up = (v) => Math.ceil(v / 64) * 64;
  const k = Math.min(1.3, 8192 / (innerWidth * DPR));
  S.patchFor = [innerWidth * DPR, innerHeight * DPR];
  _lastFocus = null;
  return { width: up(innerWidth * DPR * k), height: up(innerHeight * DPR * k) };
}
// Punkt skupienia kadru i kąt jednego piksela urządzenia w tym punkcie [rad] — pod dobór okna do piksela. Widok
// z góry: środek kadru (rzut prostokątny: piksel = 1 / (zoom · R) na środku tarczy). Widok orbitalny: punkt gruntu
// pod środkiem ekranu, piksel = mniejszy z kątów do sąsiedniego piksela w poziomie i w pionie. Null — środek kadru
// nie trafia w planetę (okno jak dawniej: cały kadr).
const _f0 = new THREE.Vector3();
const _f1 = new THREE.Vector3();
function viewFocus() {
  const b = S.body;
  _inv.copy(b.mesh.quaternion).invert();
  if (S.view !== 'orbit') {
    const r2 = S.cx * S.cx + S.cy * S.cy;
    if (r2 >= 0.98) return null;
    _f0.set(S.cx, S.cy, Math.sqrt(1 - r2)).applyQuaternion(_inv);
    return { pixel: 1 / (S.zoom * R_GAME * DPR), focus: [_f0.x, _f0.y, _f0.z] };
  }
  _o.setFromMatrixPosition(orb.matrixWorld);
  const hit = (nx, ny, out) => {
    _r.set(nx, ny, 0.5).unproject(orb).sub(_o).normalize();
    const bq = _o.dot(_r);
    const disc = bq * bq - (_o.lengthSq() - 1);
    if (disc <= 0 || -bq - Math.sqrt(disc) <= 0) return false;
    out.copy(_o).addScaledVector(_r, -bq - Math.sqrt(disc)).normalize();
    return true;
  };
  if (!hit(0, 0, _f0)) return null;
  const W = innerWidth * DPR; const H = innerHeight * DPR;
  let px = Infinity;
  if (hit(2 / W, 0, _f1)) px = Math.min(px, _f0.angleTo(_f1));
  if (hit(0, 2 / H, _f1)) px = Math.min(px, _f0.angleTo(_f1));
  if (!(px < Infinity) || !(px > 0)) return null;
  _f0.applyQuaternion(_inv);
  return { pixel: px, focus: [_f0.x, _f0.y, _f0.z] };
}
// (środek kadru chwilowo poza planetą — zostaje ostatni punkt skupienia: bez przeskoku na okno „cały kadr”)
let _lastFocus = null;
function viewFocusStable() {
  const f = viewFocus();
  if (f) _lastFocus = f;
  return f || _lastFocus;
}
function viewDirs() {
  if (S.view === 'orbit') return viewDirsOrbit();
  const b = S.body;
  const hh = innerHeight / (2 * S.zoom * R_GAME);
  const hw = innerWidth / (2 * S.zoom * R_GAME);
  _inv.copy(b.mesh.quaternion).invert();
  const out = [];
  let miss = false;
  const NX = 8; const NY = 6;
  for (let j = 0; j <= NY; j++) {
    for (let i = 0; i <= NX; i++) {
      const x = S.cx + (i / NX * 2 - 1) * hw;
      const y = S.cy + (j / NY * 2 - 1) * hh;
      const r2 = x * x + y * y;
      if (r2 >= 0.9999) { miss = true; continue; }
      _c.set(x, y, Math.sqrt(1 - r2)).applyQuaternion(_inv);
      out.push([_c.x, _c.y, _c.z]);
    }
  }
  if (miss) {
    // brzeg tarczy w kadrze: punkty limbu w prostokącie kadru
    for (let k = 0; k < 96; k++) {
      const a = k / 96 * 2 * Math.PI;
      const x = Math.cos(a); const y = Math.sin(a);
      if (Math.abs(x - S.cx) > hw || Math.abs(y - S.cy) > hh) continue;
      _c.set(x, y, 0).applyQuaternion(_inv);
      out.push([_c.x, _c.y, _c.z]);
    }
  }
  return out;
}

// ── Panel ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const box = $('styles');
  for (const [id, name, hint] of STYLES) {
    const b = document.createElement('button');
    b.textContent = `${name} (${hint})`;
    b.dataset.s = id;
    b.onclick = () => rebuild(id, null);
    box.appendChild(b);
  }
  const slider = (id, out, get, set, fmt) => {
    const el = $(id);
    el.value = get();
    const o = $(out);
    const upd = () => { set(Number(el.value)); o.textContent = fmt(Number(el.value)); };
    el.oninput = upd;
    upd();
  };
  slider('s-pora', 'o-pora', () => S.pora, (v) => { S.pora = v; }, (v) => `${v}°`);
  slider('s-doba', 'o-doba', () => S.doba, (v) => { S.doba = v; }, (v) => v.toFixed(2));
  slider('s-lava', 'o-lava', () => S.lavaRate, (v) => { S.lavaRate = v; }, (v) => `×${v.toFixed(1)}`);
  slider('s-wx', 'o-wx', () => S.wx, (v) => { S.wx = v; }, (v) => (v > 0 ? `×${v.toFixed(1)}` : 'stoi'));
  const toggle = (id, key) => { $(id).onclick = () => setToggle(id, key, !S[key]); $(id).classList.toggle('on', S[key]); };
  toggle('t-patch', 'patchOn');
  toggle('t-lava', 'lavaOn');
  toggle('t-clouds', 'cloudsOn');
  toggle('t-aurora', 'auroraOn');
  toggle('t-atm', 'atmOn');
  $('t-vol').onclick = () => toggleVolume();
  $('b-view').onclick = () => setViewMode(S.view === 'orbit' ? 'top' : 'orbit');
  $('b-erupt').onclick = () => toggleEruption();
  $('b-vent').onclick = () => nextVent();
  $('b-all').onclick = () => viewAll();
  $('b-storm').onclick = () => nextStorm();
  $('b-city').onclick = () => goCity(S.vents[S.ventIdx] && S.vents[S.ventIdx].city === S.cityIdx ? S.cityIdx + 1 : S.cityIdx);
  $('b-fire').onclick = () => fireNext();
  $('b-los').onclick = () => rebuild(S.style, seedForStyle(S.style, freshSeed()));
  $('s-ros').value = S.veg;
  $('s-ros').onchange = () => { S.veg = $('s-ros').value; rebuild(S.style, S.seed); };
  $('s-miasto').value = S.cityStyle;
  $('s-miasto').onchange = () => { S.cityStyle = $('s-miasto').value; rebuild(S.style, S.seed); };
}
function setToggle(id, key, v) { S[key] = v; $(id).classList.toggle('on', v); }
function setViewMode(v) {
  const was = S.view;
  S.view = v;
  // zmiana widoku: słońce nad bohaterem jak w nowym widoku (orbita — wyżej)
  if (was && was !== v && S.body) goVent(S.ventIdx, S.zoom);
  $('b-view').textContent = v === 'orbit' ? 'Widok z góry (gra)' : 'Widok orbitalny';
  $('t-vol').classList.toggle('on', v === 'orbit' ? S.volOrbit : S.volTop);
}
function toggleVolume() {
  if (S.view === 'orbit') S.volOrbit = !S.volOrbit; else S.volTop = !S.volTop;
  $('t-vol').classList.toggle('on', S.view === 'orbit' ? S.volOrbit : S.volTop);
}
// kierunek odległy od `d` o kąt `rho` [rad] w stronę `phi` (0 — wschód, π / 2 — północ)
function nearDir(d, rho, phi) {
  let ex = d[2]; let ez = -d[0];
  const el = Math.hypot(ex, ez) || 1;
  ex /= el; ez /= el;
  const n = [d[1] * ez, d[2] * ex - d[0] * ez, -d[1] * ex];
  const cr = Math.cos(rho); const sr = Math.sin(rho); const cp = Math.cos(phi); const sp = Math.sin(phi);
  const p = [d[0] * cr + (ex * cp + n[0] * sp) * sr, d[1] * cr + n[1] * sp * sr, d[2] * cr + (ez * cp + n[2] * sp) * sr];
  const l = Math.hypot(p[0], p[1], p[2]) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
}
// Kadr na następną burzę: słońce nisko (błyski piorunów widać najlepiej o zmierzchu)
function nextStorm() {
  const st = S.body && S.body.storms;
  if (!st || !st.length || !S.vents.length) return;
  S.stormIdx = (S.stormIdx + 1) % st.length;
  const g = rotateY(st[S.stormIdx].dir, S.body.clouds ? S.body.clouds.rotation.y : 0);
  const v0 = S.vents[S.ventIdx] || S.vents[0];
  const v = { ...v0, dir: v0.dir.clone().set(g[0], g[1], g[2]).normalize(), storm: true };
  let at = S.vents.findIndex((x) => x.storm);
  if (at >= 0) S.vents[at] = v; else at = S.vents.push(v) - 1;
  goVent(at, Math.max(S.zoom, 0.3), 9);
  if (S.view === 'orbit') orbitAt(undefined, undefined, Math.min(S.orb.dist, 1.4));
}
// Kadr na miasto `i` z listy miast planety: widok z góry — miasto z polami wokół na wysokość kadru; widok orbitalny —
// niska orbita nad miastem (kadr ukośny jak na starcie)
function cityZoom(c) { return innerHeight / (2 * 2.6 * c.radius * R_GAME); }
function goCity(i = 0) {
  if (!S.cities || !S.cities.length || !S.body) return;
  S.cityIdx = ((i % S.cities.length) + S.cities.length) % S.cities.length;
  const at = S.vents.findIndex((v) => v.city === S.cityIdx);
  if (at < 0) return;
  goVent(at, cityZoom(S.cities[S.cityIdx]));
  if (S.view === 'orbit') startOrbit(CITY_ORBIT);
}
// Kamera orbitalna na start. Planeta bez miast: kadr domyślny (bohater po lewej, krawędź tarczy w rogu). Planeta
// z miastami: niska orbita (`dist` [R]), punkt pod kamerą na południowy zachód od miasta (~0,7 wysokości kamery), kamera patrzy
// ukośnie prosto na miasto (cel kadru = przecięcie promienia kamera → miasto z płaszczyzną przez środek planety).
const CITY_ORBIT = 1.025;
function startOrbit(dist) {
  const v = S.vents[S.ventIdx];
  if (!S.cities.length || !v || !S.body) { orbitAt(undefined, undefined, dist, num('px', ORB_DEFAULT[3]), num('py', ORB_DEFAULT[4])); return; }
  const k = (dist - 1) / 0.045;
  const dAz = -0.024 * k; const dEl = -0.018 * k;
  const lat = Math.asin(Math.max(-1, Math.min(1, v.dir.clone().applyQuaternion(S.body.mesh.quaternion).y)));
  const ang = Math.hypot(dAz * Math.cos(lat), dEl);
  const t = dist / (dist - Math.cos(ang));
  orbitAt(dAz, dEl, dist, num('px', -dAz * Math.cos(lat) * t), num('py', -dEl * t));
}
// OSTRZAŁ Z ORBITY: trafienie w punkt planety (`dir` w układzie planety). Pod stojącą osłoną — pochłonięte; inaczej
// krater, zgliszcza, zgaszone światła i szkody celom w zasięgu; okna pod kamerą pieką się od nowa.
function fireAt(dir) {
  if (!S.siege || !S.body || !dir) return null;
  const r = siegeHit(S.siege, dir);
  S.shot = { r, at: performance.now() };
  if (!r.absorbed) S.body.patches.refresh();
  updateStat();
  return r;
}
// strzał w następny cel obrony wybranego miasta (odsłonięte baterie, potem generatory osłon, potem reszta)
function fireNext() {
  const t = S.siege ? nextTarget(S.siege, S.cityIdx) : null;
  return t ? fireAt(t.dir) : null;
}
const TARGET_NAMES = { bateria: 'bateria', oslona: 'generator osłony', baza: 'baza', kapitol: 'kapitol' };
function siegeText() {
  if (!S.siege || !S.cities.length) return '';
  const st = siegeStatus(S.siege, S.cityIdx);
  let last = '';
  if (S.shot && performance.now() - S.shot.at < 6000) {
    const r = S.shot.r;
    last = r.absorbed ? ' · trafienie pochłonięte przez osłonę'
      : (r.destroyed.length ? ` · zniszczono: ${r.destroyed.map((i) => TARGET_NAMES[S.siege.targets[i].kind]).join(', ')}`
        : (r.damaged.length ? ` · uszkodzono: ${r.damaged.map((i) => TARGET_NAMES[S.siege.targets[i].kind]).join(', ')}` : (r.capitol ? ' · trafienie przy kapitolu' : ' · trafienie')));
  }
  return `obrona miasta: baterie ${st.batteries[0]}/${st.batteries[1]} · osłony ${st.shields[0]}/${st.shields[1]} · bazy ${st.bases[0]}/${st.bases[1]} · desant ${st.landingOpen ? 'OTWARTY' : 'zablokowany'}${last}`;
}
function nextVent() {
  if (!S.vents.length) return;
  goVent((S.ventIdx + 1) % S.vents.length, Math.max(S.zoom, 0.3));
  if (S.view === 'orbit') orbitAt(undefined, undefined, S.orb.dist);
}
async function rebuild(style, seed) {
  closePlace();   // mapa terenu należała do poprzedniej planety
  await build(style, seed);
  setViewMode(S.view || 'orbit');
  if (S.body) {
    goVent(S.ventIdx, S.cities.length ? cityZoom(S.cities[0]) : undefined);
    // kamera orbitalna nad bohaterem (planeta z miastami: niska orbita nad stolicą), chyba że adres podaje ją wprost (?az=&el=)
    if (!params.has('az') && !params.has('el')) startOrbit(num('odl', S.cities.length ? CITY_ORBIT : ORB_DEFAULT[2]));
    if (S.volcanic && params.get('erupcja') !== '0' && S.vents[S.ventIdx]) S.body.erupt(S.vents[S.ventIdx].dir);
  }
}

// ── Mysz i klawisze ───────────────────────────────────────────────────────────────────────────────────────────
let drag = null;
const mouse = { x: -1, y: -1 };
canvas.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, cx: S.cx, cy: S.cy, az: S.orb.az, el: S.orb.el, px: S.orb.px, py: S.orb.py, pan: e.button !== 0 || e.shiftKey };
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('drag');
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (S.view === 'orbit') {
    // lewy przycisk — obrót kamery wokół planety, prawy albo Shift — przesunięcie kadru
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (drag.pan) {
      const k = 2 * Math.tan(orb.fov * DEG / 2) * S.orb.dist / innerHeight;
      S.orb.px = drag.px - dx * k;
      S.orb.py = drag.py + dy * k;
    } else {
      // (z bliska obrót wolniejszy — proporcjonalny do wysokości kamery; od 1,06 R w górę jak dawniej)
      const k = Math.min(0.0045 * Math.min(1, S.orb.dist - 0.95), 0.012 * (S.orb.dist - 1));
      S.orb.az = drag.az - dx * k;
      S.orb.el = Math.max(-1.5, Math.min(1.5, drag.el + dy * k));
    }
    return;
  }
  const k = 1 / (S.zoom * R_GAME);
  S.cx = drag.cx - (e.clientX - drag.x) * k;
  S.cy = drag.cy + (e.clientY - drag.y) * k;
});
canvas.addEventListener('pointerup', () => { drag = null; canvas.classList.remove('drag'); });
// Granice zbliżenia kółkiem. Widok orbitalny: do 0,003 R nad gruntem (~17 km — piksel ~8 m, ulice miasta; dawna
// granica 1,06 R była wyżej niż kadr startowy na mieście i pierwszy ruch kółka od razu oddalał). Widok z góry: do
// 120 px na jednostkę (teksel najgłębszego okna ~1 px; dawne 3 px / j. kończyło się na plamie miasta).
const ORBIT_MIN = 1.003;
const TOP_ZOOM_MAX = 120;
// Zmiana odległości kamery orbitalnej z zachowaniem PUNKTU, na który patrzy środek kadru, i kąta spojrzenia: punkt
// pod kamerą zbliża się do tego punktu proporcjonalnie do wysokości (z bliska kadr nie odjeżdża od miasta i nie
// kładzie się na horyzont). Środek kadru poza planetą — sama odległość, jak dawniej.
const _zq = new THREE.Vector3();
const _zu = new THREE.Vector3();
const _zw = new THREE.Vector3();
const _zx = new THREE.Vector3();
const _zy = new THREE.Vector3();
function orbitZoom(dist) {
  const o = S.orb;
  placeOrbitCamera();
  _o.setFromMatrixPosition(orb.matrixWorld);
  _r.set(0, 0, 0.5).unproject(orb).sub(_o).normalize();
  const bq = _o.dot(_r);
  const disc = bq * bq - (_o.lengthSq() - 1);
  if (disc <= 0 || -bq - Math.sqrt(disc) <= 0) { o.dist = dist; return; }
  _zq.copy(_o).addScaledVector(_r, -bq - Math.sqrt(disc)).normalize();   // punkt gruntu w środku kadru
  _zu.copy(_o).normalize();                                              // punkt pod kamerą
  const a0 = Math.acos(Math.max(-1, Math.min(1, _zq.dot(_zu))));
  // kąt między punktem pod kamerą a punktem kadru rośnie z wysokością, ale punkt zostaje przed horyzontem
  const a1 = Math.min(a0 * (dist - 1) / Math.max(o.dist - 1, 1e-6), 0.8 * Math.acos(1 / dist));
  _zw.copy(_zu).addScaledVector(_zq, -_zq.dot(_zu));
  if (_zw.lengthSq() < 1e-12) { o.dist = dist; return; }                 // spojrzenie pionowo w dół
  _zw.normalize();
  _zu.copy(_zq).multiplyScalar(Math.cos(a1)).addScaledVector(_zw, Math.sin(a1));
  o.az = Math.atan2(_zu.x, _zu.z);
  o.el = Math.max(-1.5, Math.min(1.5, Math.asin(Math.max(-1, Math.min(1, _zu.y)))));
  o.dist = dist;
  // cel kadru: przecięcie promienia kamera → punkt z płaszczyzną przez środek planety, w osiach kamery patrzącej w środek
  _zu.set(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el));
  _zx.set(0, 1, 0).cross(_zu).normalize();
  _zy.copy(_zu).cross(_zx);
  const t = dist / Math.max(dist - _zq.dot(_zu), 1e-6);
  o.px = t * _zq.dot(_zx);
  o.py = t * _zq.dot(_zy);
}
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (S.view === 'orbit') {
    // odległość od powierzchni rośnie / maleje wykładniczo (przy samej planecie drobne kroki)
    orbitZoom(Math.max(ORBIT_MIN, Math.min(9, 1 + (S.orb.dist - 1) * Math.exp(e.deltaY * 0.0012))));
    return;
  }
  const zMin = Math.min(innerWidth, innerHeight) / (2.6 * R_GAME);
  const z1 = Math.max(zMin, Math.min(TOP_ZOOM_MAX, S.zoom * Math.exp(-e.deltaY * 0.0014)));
  // punkt pod kursorem zostaje pod kursorem
  const dx = (e.clientX - innerWidth / 2) / R_GAME;
  const dy = -(e.clientY - innerHeight / 2) / R_GAME;
  S.cx += dx * (1 / S.zoom - 1 / z1);
  S.cy += dy * (1 / S.zoom - 1 / z1);
  S.zoom = z1;
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (k === 'e') toggleEruption();
  if (k === 'v') nextVent();
  if (k === 'f' && mouse.x >= 0) fireAt(pickDir(mouse.x, mouse.y));
  if (k === 't') setToggle('t-patch', 'patchOn', !S.patchOn);
  if (k === 'l') setToggle('t-lava', 'lavaOn', !S.lavaOn);
  if (k === 'c') setToggle('t-clouds', 'cloudsOn', !S.cloudsOn);
  if (k === 'o') setViewMode(S.view === 'orbit' ? 'top' : 'orbit');
  if (k === 'b') toggleVolume();
  if (k === 'z') setToggle('t-aurora', 'auroraOn', !S.auroraOn);
  if (k === 'r') rebuild(S.style, seedForStyle(S.style, freshSeed()));
  if (k === 'h') document.body.classList.toggle('hide');
  if (k === 'home') viewAll();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

// ── Klatka ────────────────────────────────────────────────────────────────────────────────────────────────────
const sunDir = new THREE.Vector3();
let last = performance.now();
let fpsT = 0; let fpsN = 0;
function simulate(dt) {
  const b = S.body;
  if (!b) return false;
  b.patches.enabled = S.patchOn;
  b.setWeather(S.wxOn, S.wx);
  b.step(dt, { spin: S.doba * 0.02, cloudSpin: S.doba * 0.004, lavaRate: S.lavaRate });
  b.mesh.updateMatrixWorld(true);
  sunDir.set(Math.sin(S.pora * DEG), 0, Math.cos(S.pora * DEG));
  b.setSun(sunDir);
  b.setCamera(S.view === 'orbit' ? orb : cam);
  b.uniforms.uGnLava.value.x = S.lavaOn ? S.lavaStrength : 0;
  b.setCloudMode(S.cloudsOn ? ((S.view === 'orbit' ? S.volOrbit : S.volTop) ? 'volume' : 'flat') : 'off');
  if (b.aurora) b.aurora.visible = S.auroraOn;
  b.setAtmosphere(S.atmOn);
  const t0 = performance.now();
  const baked = b.updatePatches(viewDirs(), dt, false, S.sharp ? viewFocusStable() : null);
  if (baked) S.stats.bakeMs = performance.now() - t0;
  return baked;
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const W = innerWidth;
  const H = innerHeight;
  if (canvas.width !== Math.round(W * DPR) || canvas.height !== Math.round(H * DPR)) renderer.setSize(W, H, false);
  // okno pod kamerą ma rozmiar z ekranu — po trwałej zmianie rozmiaru karty (ponad 12%) planeta buduje się od nowa
  if (S.sharp && S.body && S.patchFor && !S.paused) {
    const off = Math.abs(W * DPR - S.patchFor[0]) / S.patchFor[0] > 0.12 || Math.abs(H * DPR - S.patchFor[1]) / S.patchFor[1] > 0.12;
    if (!off) S.resizeAt = 0;
    else if (!S.resizeAt) S.resizeAt = now;
    else if (now - S.resizeAt > 800) { S.resizeAt = 0; S.patchFor = null; rebuild(S.style, S.seed); }
  }
  // przesuw klawiszami: pół kadru na sekundę
  const hh = H / (2 * S.zoom * R_GAME);
  const hw = W / (2 * S.zoom * R_GAME);
  const mv = hh * 1.1 * dt * (keys.has('shift') ? 3 : 1);
  const orbit = S.view === 'orbit';
  if (orbit) {
    // klawisze w widoku orbitalnym przesuwają kadr (cel kamery)
    const pm = S.orb.dist * 0.5 * dt * (keys.has('shift') ? 3 : 1);
    if (keys.has('a') || keys.has('arrowleft')) S.orb.px -= pm;
    if (keys.has('d') || keys.has('arrowright')) S.orb.px += pm;
    if (keys.has('w') || keys.has('arrowup')) S.orb.py += pm;
    if (keys.has('s') || keys.has('arrowdown')) S.orb.py -= pm;
    S.cx = clampTop(S.cx, mv, false);
  } else {
    S.cx = clampTop(S.cx, mv, true);
  }
  cam.left = S.cx - hw; cam.right = S.cx + hw; cam.top = S.cy + hh; cam.bottom = S.cy - hh;
  cam.updateProjectionMatrix();
  placeOrbitCamera();
  stars.top.visible = !orbit;
  stars.orbit.visible = orbit;
  if (!S.paused) {
    simulate(dt);
    pipes[S.view === 'orbit' ? 'orbit' : 'top'].render();
    if (renderer.backend.trackTimestamp && (++S.frameNo % 30 === 0)) {
      renderer.resolveTimestampsAsync('render').then((ms) => { if (ms != null) S.stats.gpuMs = ms / 30; });
    }
  }
  fpsT += dt; fpsN++;
  if (fpsT > 0.5) { S.stats.fps = fpsN / fpsT; fpsT = 0; fpsN = 0; updateStat(); }
  requestAnimationFrame(frame);
}

// widok z góry: przesuw klawiszami (gdy `move`) i ograniczenie środka kadru do okolicy tarczy
function clampTop(cx, mv, move) {
  if (move) {
    if (keys.has('a') || keys.has('arrowleft')) S.cx -= mv;
    if (keys.has('d') || keys.has('arrowright')) S.cx += mv;
    if (keys.has('w') || keys.has('arrowup')) S.cy += mv;
    if (keys.has('s') || keys.has('arrowdown')) S.cy -= mv;
  }
  const rc = Math.hypot(S.cx, S.cy);
  if (rc > 1.15) { S.cx *= 1.15 / rc; S.cy *= 1.15 / rc; }
  return S.cx;
}
// kamera orbitalna: pozycja z azymutu, wysokości i odległości; patrzy na środek planety przesunięty w płaszczyźnie
// kadru o (px, py) — planeta schodzi z kadru w bok, krawędź tarczy przecina kadr
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _tgt = new THREE.Vector3();
function placeOrbitCamera() {
  const o = S.orb;
  const ce = Math.cos(o.el);
  orb.aspect = innerWidth / innerHeight;
  // bliska płaszczyzna z wysokości kamery: przy niskiej orbicie i ukośnym spojrzeniu stała 0,02 R cięła grunt
  // (czarny klin z boku kadru)
  orb.near = Math.min(0.02, Math.max(0.001, (o.dist - 1) * 0.2));
  orb.updateProjectionMatrix();
  orb.position.set(Math.sin(o.az) * ce * o.dist, Math.sin(o.el) * o.dist, Math.cos(o.az) * ce * o.dist);
  orb.up.set(0, 1, 0);
  orb.lookAt(0, 0, 0);
  orb.updateMatrixWorld();
  _right.setFromMatrixColumn(orb.matrixWorld, 0);
  _up.setFromMatrixColumn(orb.matrixWorld, 1);
  _tgt.set(0, 0, 0).addScaledVector(_right, o.px).addScaledVector(_up, o.py);
  orb.lookAt(_tgt);
  orb.updateMatrixWorld();
}

function updateStat() {
  const b = S.body;
  // podziałka: okrągła długość ~120 px
  const want = 120 / S.zoom;
  const p10 = Math.pow(10, Math.floor(Math.log10(want)));
  const len = [1, 2, 5, 10].map((m) => m * p10).reduce((a, c) => (Math.abs(c - want) < Math.abs(a - want) ? c : a));
  $('scale').querySelector('i').style.width = `${(len * S.zoom).toFixed(0)}px`;
  $('scale').querySelector('span').textContent = `${len.toLocaleString('pl')} j.`;
  if (!b) { $('stat').textContent = ''; return; }
  const P = b.patches;
  // (stos okien: teksel okna na wierzchu — tego, które rysuje środek kadru; `wide` — okno pod spodem)
  const topI = P.top >= 0 ? P.top : P.active;
  const act = topI >= 0 ? P.slots[topI].win : null;
  const wide = P.stack ? P.visible.map((i) => (i >= 0 && i !== topI ? P.slots[i].win : null)).find(Boolean) : null;
  const vf = viewFocus();
  const texPx = (act ? act.st : 2 * Math.PI / S.baked.size) / (vf ? vf.pixel : 1 / (R_GAME * S.zoom * DPR));
  const lines = [
    `${S.view === 'orbit' ? `widok orbitalny, ${(S.orb.dist - 1).toFixed(2)} R nad powierzchnią` : `1 px = ${(1 / S.zoom).toFixed(2)} j.`} · planeta R = ${R_GAME.toLocaleString('pl')} j. · ${b.spec.look.style || b.spec.name}, ziarno ${b.spec.seed}${b.spec.look.vegetation ? ` · roślinność: ${[b.spec.look.vegetation, ...((b.spec.look.provinces && b.spec.look.provinces.list) || []).map((p) => `${p.vegetation} ${Math.round(p.share * 100)}%`)].join(' + ')}` : ''}`,
    `${act ? `wycinek ${P.width} × ${P.height}, poziom ${Number(act.level.toFixed(2))}${wide ? ` (pod spodem ${Number(wide.level.toFixed(2))})` : ''}` : `mapa planety ${S.baked.size}${S.baked.fromFiles ? ' z plików' : ''}`} · teksel ${texPx.toFixed(2)} px · wypieków ${P.stats.bakes}, ostatni ${S.stats.bakeMs.toFixed(1)} ms`
      + ` · ${S.stats.fps.toFixed(0)} kl/s${S.stats.gpuMs != null ? ` · GPU ${S.stats.gpuMs.toFixed(2)} ms` : ''}`
  ];
  const sg = siegeText();
  if (sg) lines.push(sg);
  $('stat').textContent = lines.join('\n');
  $('b-erupt').textContent = b.eruption.on && b.eruption.off < 0 ? 'Zakończ erupcję' : 'Erupcja';
}

// ── Mapa terenu MIEJSCA (trzeci poziom szczegółowości): dwuklik na lądzie ────────────────────────────────────────
// Punkt pod kursorem → `describePlace` (planetGenPlace.js: rzeka, morze i klimat z danych planety) → ustawienia mapy →
// generator w workerze → obraz w panelu. To samo miejsce daje zawsze tę samą mapę.
const TER = { worker: null, job: 0, place: null, ready: false, stats: null, size: Number(params.get('teren')) === 2048 ? 2048 : 1024 };
const RIVER_NAMES = { meandry: 'rzeka nizinna', wielka: 'wielka rzeka', roztoki: 'rzeka roztokowa', delta: 'delta — ujście do morza' };
/** Kierunek planety (układ planety) pod punktem ekranu albo null (poza tarczą). */
function pickDir(px, py) {
  const b = S.body;
  if (!b) return null;
  _inv.copy(b.mesh.quaternion).invert();
  if (S.view === 'orbit') {
    _o.setFromMatrixPosition(orb.matrixWorld);
    _r.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1, 0.5).unproject(orb).sub(_o).normalize();
    const bq = _o.dot(_r);
    const disc = bq * bq - (_o.lengthSq() - 1);
    if (disc <= 0 || -bq - Math.sqrt(disc) <= 0) return null;
    _c.copy(_o).addScaledVector(_r, -bq - Math.sqrt(disc)).normalize().applyQuaternion(_inv);
  } else {
    const x = S.cx + (px - innerWidth / 2) / (S.zoom * R_GAME);
    const y = S.cy - (py - innerHeight / 2) / (S.zoom * R_GAME);
    const r2 = x * x + y * y;
    if (r2 >= 0.9999) return null;
    _c.set(x, y, Math.sqrt(1 - r2)).applyQuaternion(_inv);
  }
  return [_c.x, _c.y, _c.z];
}
function placeText(p) {
  const lat = `${Math.abs(p.latDeg).toFixed(0)}° ${p.latDeg >= 0 ? 'N' : 'S'}`;
  const river = p.river ? `${RIVER_NAMES[p.map.river]}, koryto ${p.map.riverWidthM} m` : 'bez większej rzeki';
  return `${p.biome}${p.supported ? '' : ' (ten biom nie ma jeszcze własnej mapy — pokazany las)'} · ${river} · ${p.map.extentKm} × ${p.map.extentKm} km · ${lat} · ${Math.max(0, p.heightM)} m n.p.m.`;
}
function closePlace() { $('teren').style.display = 'none'; TER.place = null; TER.ready = false; TER.job++; }
function openPlace(dir) {
  if (!S.baked || !dir) return null;
  const place = describePlace(S.baked, dir);
  TER.place = place;
  TER.ready = false;
  TER.job++;
  $('teren').style.display = 'block';
  if (!place.ok) {
    $('terenLoad').style.display = 'none';
    $('terenInfo').textContent = place.reason === 'morze' ? 'To otwarte morze — wskaż ląd.' : `Brak mapy terenu: ${place.reason}.`;
    return place;
  }
  $('terenInfo').textContent = placeText(place);
  $('terenLoad').style.display = 'flex';
  if (!TER.worker) {
    TER.worker = new Worker(new URL('./mapa-terenu.worker.js', import.meta.url), { type: 'module' });
    TER.worker.onmessage = (ev) => {
      const m = ev.data;
      if (m.id !== TER.job) return;
      $('terenLoad').style.display = 'none';
      if (m.error) { $('terenInfo').textContent = `Błąd mapy terenu: ${m.error}`; return; }
      const cv = $('terenC');
      cv.width = m.size;
      cv.height = m.size;
      cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.albedo), m.size, m.size), 0, 0);
      TER.ready = true;
      TER.stats = m.stats;
      $('terenInfo').textContent = `${placeText(TER.place)} · ${(m.stats.ms / 1000).toFixed(1)} s`;
    };
  }
  TER.worker.postMessage({ id: TER.job, opts: { ...place.map, size: TER.size } });
  return place;
}
canvas.addEventListener('dblclick', (e) => { openPlace(pickDir(e.clientX, e.clientY)); });
$('terenX').addEventListener('click', closePlace);

// ── Start ─────────────────────────────────────────────────────────────────────────────────────────────────────
window.__zbl = {
  S, baker, renderer, scene, cam, orb, R_GAME, setViewMode, uBloomOn, guardStats,
  ready: () => S.busy === 0 && !!S.body,
  build, rebuild, goVent, goCity, fireAt, fireNext, orbitAt, viewAll, toggleEruption, nearestVent, seedForStyle, viewDirs, viewFocus,
  /** Mapa terenu miejsca: `openPlace(kierunek planety)` / `pickDir(x, y ekranu)`; stan w `terrain` (place, ready, stats). */
  openPlace, closePlace, pickDir, terrain: TER,
  /** Zapis planety do plików (planetGenFiles.js): `exportPlanet(nazwa)` → lista { name, size }; dane kawałkami base64 przez `exportChunk`. */
  exportPlanet: async (name = '') => {
    const out = await exportPlanet(renderer, S.baked, { name });
    const bufs = new Map();
    for (const f of out.files) bufs.set(f.name, new Uint8Array(await f.blob.arrayBuffer()));
    window.__zblExport = bufs;
    return { meta: out.meta, files: out.files.map((f) => ({ name: f.name, size: f.blob.size })) };
  },
  exportChunk: (name, offset, len) => {
    const b = window.__zblExport.get(name).subarray(offset, offset + len);
    let str = '';
    for (let i = 0; i < b.length; i += 32768) str += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
    return btoa(str);
  },
  /** Kadr: środek [R], zoom [px / j.]. */
  setView(cx, cy, zoom) { S.cx = cx; S.cy = cy; if (zoom) S.zoom = zoom; },
  /** Przewija symulację (erupcja, lawa, przenikanie wycinków) o `sec` sekund bez rysowania. */
  advance(sec, step = 1 / 30) { placeOrbitCamera(); for (let t = 0; t < sec; t += step) simulate(step); },
  /**
   * Czas GPU klatki [ms] (mediana z `n` klatek; wymaga ?gpu=1): pętla dema wstrzymana, jedna klatka na takt rAF
   * (pass sceny rysuje raz na klatkę rAF — pułapka 44), znaczniki czasu odczytane po każdej.
   */
  async measureGpu(n = 40, pre = null) {
    if (!renderer.backend.trackTimestamp) return null;
    const raf = () => new Promise((r) => requestAnimationFrame(r));
    S.paused = true;
    await raf();
    await renderer.resolveTimestampsAsync('render');
    const out = [];
    for (let i = 0; i < n; i++) {
      await raf();
      placeOrbitCamera();
      simulate(0);
      if (pre) pre();     // nadpisania uniformów na czas pomiaru (krok symulacji ustawia je co klatkę)
      pipes[S.view === 'orbit' ? 'orbit' : 'top'].render();
      const ms = await renderer.resolveTimestampsAsync('render');
      if (ms != null) out.push(ms);
    }
    S.paused = false;
    out.sort((a, b) => a - b);
    return out.length ? out[out.length >> 1] : null;
  },
  /**
   * Czas GPU wypieku okna pod kamerą [ms] (wymaga ?gpu=1): okno na wierzchu pieczone jeszcze raz w całości do
   * osobnych celów, przejście po przejściu (pole, dzień, rzeźba, maski), mediana z `n` prób. Pętla dema wstrzymana.
   */
  async measureBake(n = 5) {
    const P = S.body && S.body.patches;
    const topI = P ? (P.top >= 0 ? P.top : P.active) : -1;
    if (!renderer.backend.trackTimestamp || topI < 0 || !P.slots[topI].win) return null;
    const win = P.slots[topI].win;
    const set = baker.createPatchTargets(P.width, P.height, 'pomiar');
    const done = () => renderer.backend.device.queue.onSubmittedWorkDone();
    const med = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
    const out = { field: [], day: [], relief: [], mask: [] };
    S.paused = true;
    try {
      await new Promise((r) => requestAnimationFrame(r));
      let tu = null;
      for (let i = 0; i < n + 1; i++) {
        for (const pass of ['field', 'day', 'relief', 'mask']) {
          await done();
          await renderer.resolveTimestampsAsync('render');
          tu = baker.bakePatchStep(S.baked, win, set, tu, { pass, band: 0, bands: 1 });
          await done();
          const ms = await renderer.resolveTimestampsAsync('render');
          if (i > 0 && ms != null) out[pass].push(ms);     // (pierwsza próba — rozgrzewka)
        }
      }
    } finally { set.dispose(); S.paused = false; }
    const r = { level: win.level, width: P.width, height: P.height };
    for (const k of Object.keys(out)) r[k] = out[k].length ? med(out[k]) : null;
    r.total = r.field + r.day + r.relief + r.mask;
    return r;
  },
  /** Mały obraz klatki (jasność, w × h) do porównań: rysuje klatkę bez kroku czasu i kopiuje ją w tym samym zadaniu. */
  async snapshot(w = 400, h = 225) {
    const raf = () => new Promise((r) => requestAnimationFrame(r));
    S.paused = true;
    await raf();
    await raf();
    placeOrbitCamera();
    simulate(0);
    pipes[S.view === 'orbit' ? 'orbit' : 'top'].render();
    const cv = new OffscreenCanvas(w, h);
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(canvas, 0, 0, w, h);
    const px = cx.getImageData(0, 0, w, h).data;
    S.paused = false;
    const out = new Array(w * h);
    for (let i = 0; i < w * h; i++) out[i] = Math.round(px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11);
    return out;
  }
};
requestAnimationFrame(frame);
await build(S.style, S.seed);
setViewMode(S.view || 'orbit');
if (S.body) {
  goVent(S.ventIdx, S.cities.length ? cityZoom(S.cities[0]) : undefined);
  // kamera orbitalna nad bohaterem (planeta z miastami: niska orbita nad stolicą), chyba że adres podaje ją wprost (?az=&el=)
  if (!params.has('az') && !params.has('el')) startOrbit(num('odl', S.cities.length ? CITY_ORBIT : ORB_DEFAULT[2]));
  if (params.has('x') || params.has('y') || params.has('zoom')) {
    S.cx = num('x', S.cx); S.cy = num('y', S.cy); S.zoom = num('zoom', S.zoom);
  }
  if (S.volcanic && params.get('erupcja') !== '0' && S.vents[S.ventIdx]) S.body.erupt(S.vents[S.ventIdx].dir);
}
updateStat();
