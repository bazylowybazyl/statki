// dema/warp-kilwater-obraz/scena.js
//
// DEMO „WARP — KILWATER WG OBRAZÓW” (dema/warp-kilwater-obraz.html): skok warp Atlasa w rzucie izometrycznym gry, bez
// obrotu kadru, w pętli od otwarcia. Scena od zera: Core3D z kamerą ortho pochyloną 40° (K — z góry, roll zawsze 0),
// planety i niebo gry (planet3d.assets.js), Atlas z Blendera, automat skoku na funkcjach src/game/warpDrive.js (uklad.js),
// efekt kilwateru (kilwater.js). Opis: docs/DEMO-WARP-KILWATER-OBRAZ.md.
//
// Adres: ?test=1 — bez pętli rAF, klatki tylko z window.__kilwater (harness zrzutów). Warianty — przyciski panelu.

import { Core3D } from '../../src/3d/core3d.js';
import '../../src/3d/planet3d.assets.js';
import { SimClock } from '../../src/game/simClock.js';
import { SYSTEM_MAP_CONSTANTS } from '../../src/data/systemMap.js';
import { CAMERA_TILT_DEFAULT_DEG } from '../../src/render/viewRoll.js';
import {
  ATLAS, DEG, KADR, KURSY, NAPEDY, TRASY, WarpJump, approach, cameraCenter, cameraTarget, drawSpeed, flightZoom, frameAlong,
  lensFrameFor, streakLength, visualSpeed
} from './uklad.js';
import { KilwaterFx } from './kilwater.js';
import { loadAtlas, setAtlasEngine } from './atlas.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TEST = params.get('test') === '1';
const errEl = $('errors');
function reportError(text) {
  errEl.style.display = 'block';
  errEl.textContent += `${text}\n`;
  console.error(text);
}
window.addEventListener('error', (e) => reportError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => reportError(`Promise: ${e.reason?.stack || e.reason}`));

// ---------------------------------------------------------------------------
// Okno i Core3D
// ---------------------------------------------------------------------------
let W = innerWidth;
let H = innerHeight;
const glCanvas = $('webgl-layer');
glCanvas.width = W;
glCanvas.height = H;
Core3D.init(glCanvas);
Core3D.resize(W, H);
window.Core3D = Core3D;

// ---------------------------------------------------------------------------
// Świat: Słońce daleko na południe kadru (planety gry świecą poziomo, od strony Słońca w płaszczyźnie — przy kamerze
// pochylonej 40° Słońce „za kamerą” zostawia najmniejszy sierp nocy, ~28% tarczy u góry), trzy ciała trasy „nad
// planetą” (dane planet gry — obraz ciała w skoku: położenie i promień piszemy co klatkę do ich danych).
// ---------------------------------------------------------------------------
const START = { x: 4_200_000, y: 6_600_000 };
const SUN = {
  x: START.x, y: START.y + 3_000_000, r: SYSTEM_MAP_CONSTANTS.sunRadius,
  color: { core: '#ffe88a', mid: '#ffbe3b', rim: '#ff8c1a' },
  corona: { rays: 72, jitter: 0.35, length: 0.85, pulse: 0.22, haze: 2.8 },
  seed: 93731
};
window.SUN = SUN;
const FAR = -9e7;   // poza trasą: ciała daleko (culling)
// Dane planet gry. id inne niż nazwa ciała gry — bez księżyców Jowisza i bez gryzu Ziemi; nazwa wybiera mapy i wygląd.
// Promień startowy = prawdziwy promień gry (poświata limbu planet przy ringu liczy grubość atmosfery z niego przy
// budowie; obraz potem tylko skaluje grupę ciała).
const BODY_DATA = {
  olbrzym: { id: 'olbrzym', name: 'jupiter', x: FAR, y: FAR, r: 48000 / 4.5, ringWorldRadius: 48000 },
  czerwona: { id: 'czerwona', name: 'mars', x: FAR, y: FAR, r: 30000 / 4.5, ringWorldRadius: 30000 },
  mala: { id: 'mala', name: 'mercury', x: FAR, y: FAR, r: 12000 / 4.5 }
};
const RING_BODIES = new Set(['olbrzym', 'czerwona']);   // planety „przy ringu” gry: promień przez ringWorldRadius
const planetList = Object.values(BODY_DATA);
// Bez listy planet gry (RenderWorld.planets): z niej niebo gry wycina gwiazdy pod tarczami — maska liczona w kamerze
// tła nie pokrywa się z tarczą obrazu w rzucie ortho i dawała czarną obwódkę wokół olbrzyma. Tarcze ciał zasłaniają tło
// same (pass ciał po passie tła).
window.planets = [];

const S = {
  // start: przelot nad planetą, kurs ukośny jak obraz „lot”, napęd Mk I (warianty — przyciski panelu)
  route: 'nad',
  course: 'skos',
  drive: 'warp_mk1',
  tilt: CAMERA_TILT_DEFAULT_DEG * DEG,
  ahead: 1,                     // statek przed środkiem kadru (jak na obrazach); −1 — za środkiem
  zoom: 0, off: 0,
  last: -1, time: 0,
  syncPipes: 0, syncNames: [],
  frames: 0
};
const cam = { x: START.x, y: START.y, zoom: 0.3, tilt: S.tilt, roll: 0 };
window.camera = cam;
// lustro statku dla nieba gry (droga nieba, poza renderu) — świat obrazu, tempo rysowania
const shipMirror = { x: START.x, y: START.y, vx: 0, vy: 0, angle: 0, dead: false };
const shipPose = { x: START.x, y: START.y, angle: 0 };
window.ship = shipMirror;
window.__interpShipPose = shipPose;

let jump = null;
let atlas = null;
let fx = null;
const LOOK = {};
const _tgt = {};
const _c = {};
const FRAME = { x: 0, y: 0, z: 0, course: 0, look: LOOK, hull: null, reach: 10000, ppu: 0.2, tilt: S.tilt, time: 0 };

function tiltFit() {
  return Core3D.tiltPasses === true && cam.tilt > 0 ? Math.cos(cam.tilt) : 1;
}

/** Obrazy ciał trasy → dane planet gry (środek i promień obrazu), reszta daleko. */
function placeBodies() {
  const ux = Math.cos(jump.course), uy = Math.sin(jump.course);
  const nx = uy, ny = -ux;   // w lewo od kursu (osie gry)
  for (const d of planetList) { d.x = FAR; d.y = FAR; }
  for (const b of jump.bodies) {
    const d = BODY_DATA[b.def.id];
    if (!d) continue;
    const im = b.img;
    d.x = jump.dx + ux * im.s + nx * im.l;
    d.y = jump.dy + uy * im.s + ny * im.l;
    const r = Math.max(1, im.r);
    d.r = r / 4.5;                                   // maska gwiazd i planety tła: r · 4,5
    if (RING_BODIES.has(b.def.id)) d.ringWorldRadius = r / tiltFit();
  }
}

/** Pole strug: z największego kadru (lot) + długość strugi Mk III + przesunięcie warstw nad / pod płaszczyzną. */
function updateStreakField() {
  if (!fx) return;
  const zF = flightZoom(H);
  const c = Math.cos(CAMERA_TILT_DEFAULT_DEG * DEG);
  const hw = W / zF * 0.5, hh = H / (zF * c) * 0.5;
  const half = Math.sqrt(hw * hw + hh * hh) * (1 + KADR.offFlight) + 1400;
  fx.setStreakField(half + streakLength(visualSpeed(NAPEDY.warp_mk3.speed)), half);
}

// ---------------------------------------------------------------------------
// Klatka
// ---------------------------------------------------------------------------
const _fa = { halfPx: 1, m: 1 };
const _lf = { ahead: 1, behind: 1 };
function frame(nowMs, render = true) {
  window.__frameNowMs = nowMs;
  const dt = S.last < 0 ? 0 : Math.min(0.1, Math.max(0, (nowMs - S.last) / 1000));
  S.last = nowMs;
  S.time += dt;
  // obraz świata w kadrze lotu (stały dla kursu, okna i ustawienia kadru)
  jump.lensFrame = lensFrameFor(jump.course, S.tilt, W, H, S.ahead, ATLAS.length, _lf);
  jump.step(dt);
  jump.look(LOOK);
  // kamera: zoom i odsunięcie ku celom fazy, środek tak, by statek stał przed środkiem kadru wzdłuż kursu
  cameraTarget(jump, H, _tgt);
  S.zoom = S.zoom > 0 ? Math.exp(approach(Math.log(S.zoom), Math.log(_tgt.zoom), dt)) : _tgt.zoom;
  S.off = approach(S.off, _tgt.off, dt);
  cam.tilt = S.tilt;
  cam.zoom = S.zoom;
  frameAlong(jump.course, cam.tilt, W, H, _fa);
  cameraCenter(jump.dx, jump.dy, jump.course, S.off * _fa.halfPx, cam.zoom, cam.tilt, S.ahead, _c);
  cam.x = _c.x;
  cam.y = _c.y;
  // statek w świecie obrazu (niebo gry: poza i tempo rysowania)
  const dv = drawSpeed(jump.v);
  shipMirror.x = shipPose.x = jump.dx;
  shipMirror.y = shipPose.y = jump.dy;
  shipMirror.vx = Math.cos(jump.course) * dv;
  shipMirror.vy = Math.sin(jump.course) * dv;
  shipMirror.angle = shipPose.angle = jump.course;
  placeBodies();
  SimClock.advance(dt);
  SimClock.beginRender(1, 1 / 60, false);
  Core3D.syncCamera(cam);
  window.updatePlanets3D(dt, cam);
  // Atlas w pozie obrazu; ten sam rekord pozy idzie do efektu (krok Core3D.fx w tej klatce)
  atlas.mesh.position.set(jump.dx, -jump.dy, 0);
  atlas.mesh.rotation.set(0, 0, -jump.course);
  atlas.mesh.updateMatrixWorld(true);
  setAtlasEngine(atlas, LOOK.engine);
  const c = Math.cos(cam.tilt);
  FRAME.x = jump.dx;
  FRAME.y = jump.dy;
  FRAME.course = jump.course;
  FRAME.tilt = cam.tilt;
  FRAME.ppu = Core3D.viewZoom(cam);
  FRAME.time = S.time;
  // klin do brzegów kadru: przekątna kadru w płaszczyźnie + odsunięcie statku
  const fw = W / cam.zoom, fh = H / (cam.zoom * Math.max(0.2, c));
  FRAME.reach = Math.sqrt(fw * fw + fh * fh) * 0.75 + S.off * _fa.halfPx / (cam.zoom * _fa.m) + ATLAS.length;
  fx.frame = FRAME;
  S.frames++;
  if (render) Core3D.render();
  if (!TEST && (S.frames % 8) === 0) updateStatus();
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------
const FAZA_PL = { rejs: 'rejs', ladowanie: 'ładowanie', lot: 'lot', wyjscie: 'wyjście', po: 'po wyjściu' };
function updateStatus() {
  const v = jump.v;
  const vs = v >= 10000 ? `${(v / 1000).toFixed(0)} tys. j/s` : `${v.toFixed(0)} j/s`;
  $('status').textContent = `${FAZA_PL[jump.phase] || jump.phase} · ${vs} · ${NAPEDY[S.drive].short}`;
}

function setOn(groupId, attr, value) {
  for (const b of document.querySelectorAll(`#${groupId} button`)) b.classList.toggle('on', b.dataset[attr] === value);
}

const ACTIONS = {
  kurs(id) { S.course = id; jump.configure({ course: KURSY[id].angle }); setOn('kursy', 'k', id); },
  trasa(id) { S.route = id; jump.configure({ route: id }); setOn('trasy', 't', id); },
  naped(id) { S.drive = id; jump.configure({ drive: id }); setOn('napedy', 'n', id); },
  tilt(on) {
    S.tilt = on ? CAMERA_TILT_DEFAULT_DEG * DEG : 0;
    $('b-tilt').classList.toggle('on', on);
    $('b-top').classList.toggle('on', !on);
  },
  kadr(ahead) {
    S.ahead = ahead;
    $('b-ahead').classList.toggle('on', ahead > 0);
    $('b-behind').classList.toggle('on', ahead < 0);
  },
  warstwa(id) {
    if (id === 'swiat') {
      jump.lensOn = jump.lensOn === false;
      $('w-swiat').classList.toggle('on', jump.lensOn);
      return;
    }
    fx.layers[id] = !fx.layers[id];
    $(`w-${id}`).classList.toggle('on', fx.layers[id]);
  },
  skok() { jump.jumpNow(); }
};

function buildPanel() {
  const mk = (parent, label, fn, data) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (data) Object.assign(b.dataset, data);
    b.addEventListener('click', fn);
    $(parent).appendChild(b);
    return b;
  };
  for (const k of Object.values(KURSY)) mk('kursy', k.label, () => ACTIONS.kurs(k.id), { k: k.id });
  for (const t of Object.values(TRASY)) mk('trasy', t.label, () => ACTIONS.trasa(t.id), { t: t.id });
  for (const n of Object.values(NAPEDY)) mk('napedy', `${n.short} · ${n.speed / 1000} tys.`, () => ACTIONS.naped(n.id), { n: n.id });
  setOn('kursy', 'k', S.course);
  setOn('trasy', 't', S.route);
  setOn('napedy', 'n', S.drive);
  $('b-tilt').addEventListener('click', () => ACTIONS.tilt(true));
  $('b-top').addEventListener('click', () => ACTIONS.tilt(false));
  $('b-ahead').addEventListener('click', () => ACTIONS.kadr(1));
  $('b-behind').addEventListener('click', () => ACTIONS.kadr(-1));
  for (const id of ['arms', 'interior', 'bow', 'dist', 'streaks', 'swiat']) $(`w-${id}`).addEventListener('click', () => ACTIONS.warstwa(id));
  $('b-skok').addEventListener('click', () => ACTIONS.skok());
  $('b-panel').addEventListener('click', () => document.body.classList.toggle('clean'));
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'k') ACTIONS.tilt(S.tilt === 0);
    else if (k === ' ') { ACTIONS.skok(); e.preventDefault(); }
    else if (k === 'h') document.body.classList.toggle('clean');
    else if (k === '1') ACTIONS.kurs('gora');
    else if (k === '2') ACTIONS.kurs('prawo');
    else if (k === '3') ACTIONS.kurs('dol');
    else if (k === '4') ACTIONS.kurs('skos');
    else if (k === '5') ACTIONS.kurs('lewo');
  });
  window.addEventListener('resize', () => {
    W = innerWidth;
    H = innerHeight;
    glCanvas.width = W;
    glCanvas.height = H;
    Core3D.resize(W, H);
    updateStreakField();
  });
}

// Pipeline'y tworzone SYNCHRONICZNIE w zwykłym rysunku (nic ich nie rozgrzało) — po rozgrzewce ma być 0.
function hookPipelines() {
  const pu = Core3D.renderer?.backend?.pipelineUtils;
  if (!pu || pu.__kilwaterHook) return;
  pu.__kilwaterHook = true;
  const orig = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, promises) {
    if (!promises) {
      S.syncPipes++;
      if (S.syncNames.length < 16) S.syncNames.push(`${ro?.material?.name || ro?.material?.type} @ ${ro?.object?.name || ro?.object?.type}`);
    }
    return orig.call(this, ro, promises);
  };
}

function loop(now) {
  frame(now, true);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Harness (scripts w scratchpadzie sesji / CDP): klatki z zegarem ręcznym
// ---------------------------------------------------------------------------
let clockMs = 0;
const rafOnce = () => new Promise((ok) => requestAnimationFrame(() => ok()));
window.__kilwater = {
  ready: false, error: null, S,
  get jump() { return jump; },
  get fx() { return fx; },
  act(name, arg) { ACTIONS[name]?.(arg); return true; },
  /** n klatek po 1/fps s; rysuje tylko ostatnią (po klatce rAF — pass sceny raz na klatkę). */
  async runFrames(n = 1, fps = 60) {
    for (let i = 0; i < n - 1; i++) { clockMs += 1000 / fps; frame(clockMs, false); }
    await rafOnce();
    clockMs += 1000 / fps;
    frame(clockMs, true);
    await rafOnce();
    return true;
  },
  /** Klatki bez rysowania, aż warunek (napis — wyrażenie na `j` = stan skoku) albo limit [s]; potem jedna rysowana. */
  async until(expr, maxSeconds = 60, fps = 60) {
    const fn = new Function('j', `return (${expr});`);
    let t = 0;
    while (t < maxSeconds && !fn(jump)) { clockMs += 1000 / fps; frame(clockMs, false); t += 1 / fps; }
    await rafOnce();
    clockMs += 1000 / fps;
    frame(clockMs, true);
    await rafOnce();
    return { ok: fn(jump), t: +t.toFixed(3) };
  },
  /** Ta sama klatka jeszcze raz (dt = 0) — A/B warstw bez ruchu czasu. */
  async redraw() {
    await rafOnce();
    frame(S.last, true);
    await rafOnce();
    return true;
  },
  /** Przeniesienie statku (świat obrazu i prawdziwy) — wybór miejsca nieba gry przy strojeniu. */
  teleport(x, y) {
    jump.x = jump.dx = x;
    jump.y = jump.dy = y;
    jump.startCycle('rejs');
    return true;
  },
  /** Nowy cykl od rejsu z nastawami. */
  setup(o = {}) {
    if (o.tilt !== undefined) ACTIONS.tilt(!!o.tilt);
    if (o.ahead !== undefined) ACTIONS.kadr(o.ahead);
    if (o.kurs) { S.course = o.kurs; setOn('kursy', 'k', o.kurs); }
    if (o.trasa) { S.route = o.trasa; setOn('trasy', 't', o.trasa); }
    if (o.naped) { S.drive = o.naped; setOn('napedy', 'n', o.naped); }
    jump.configure({ course: KURSY[S.course].angle, route: S.route, drive: S.drive });
    S.zoom = 0;
    S.off = 0;
    return true;
  },
  stan() {
    const b = jump.bodies.map((q) => ({ id: q.def.id, s: Math.round(q.s), imgS: Math.round(q.img.s), imgL: Math.round(q.img.l), imgR: Math.round(q.img.r) }));
    return {
      faza: jump.phase, t: +jump.t.toFixed(3), v: Math.round(jump.v), s: Math.round(jump.s), beta: +jump.beta.toFixed(3),
      kickAge: +jump.kickAge.toFixed(3), eventAge: +jump.eventAge.toFixed(3), zoom: +cam.zoom.toFixed(4), tilt: +cam.tilt.toFixed(3),
      cialo: b, syncPipes: S.syncPipes, syncNames: S.syncNames.slice(), gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(2),
      look: { ...LOOK }
    };
  }
};

(async () => {
  try {
    if (!(await Core3D.ready)) {
      $('nogpu').style.display = 'flex';
      $('nogpu-detail').textContent = Core3D.gpuError || 'brak adaptera WebGPU';
      $('loading').style.display = 'none';
      window.__kilwater.error = 'webgpu';
      return;
    }
    // planety i niebo gry (stałe światła sceny — słońce z cieniem, otoczenie — przed pierwszą kompilacją)
    window.initPlanets3D(planetList, SUN);
    // Smugi cienia ciał (maska słońca) wyłączone: w skoku obrazy ciał nachodzą na siebie (mała planeta przed olbrzymem),
    // a smuga małej kładła się czarnym pasem na tarczy olbrzyma — w grze ciała się nie nakrywają. Materiały dostają
    // wtedy pełne słońce (uSunShadowOn = 0), bez przebudowy.
    Core3D.perfToggles.shadowShafts = false;
    Core3D._applyPassToggles?.();
    // Jasność tła gry jak w strefie pasa Kuipera (0,55 — najciemniejsza strefa gry, src/game/skyRegion.js): wzory mają
    // czarną przestrzeń z rzadkimi gwiazdami. Jasność dochodzi płynnie (stała czasowa strefy) — ustawiona przed pętlą.
    window.setSkyZone?.('kuiper_belt');
    window.updatePlanets3D(8, cam);      // jasność tła od razu u celu (bez ściemniania na oczach po otwarciu)
    atlas = await loadAtlas();
    const bb = atlas.bounds;
    FRAME.hull = { length: bb.max[0] - bb.min[0], sternX: bb.min[0], bowX: bb.max[0], width: bb.max[1] - bb.min[1], top: bb.max[2] };
    fx = new KilwaterFx();
    updateStreakField();
    jump = new WarpJump({ hullLength: ATLAS.length, route: S.route, drive: S.drive, course: KURSY[S.course].angle, x: START.x, y: START.y });
    if (!TEST) jump.jumpNow();          // pierwszy cykl od ładowania — skok widać od razu po otwarciu
    // rozgrzewka planet trasy (pojawiają się dopiero w skoku) — grupy ciał z planet3d.assets.js
    const groups = () => (window._entities || []).map((e) => e.group).filter(Boolean);
    Core3D.warmup.add({ name: 'kilwater: planety trasy', objects: groups, phase: 'loading' });
    // Pre-pass poświat planet (Core3D._renderPlanetHaloPrepass: scena z materiałem zastępczym na warstwie planet 3, potem
    // warstwa poświat 5 — oba do planetHaloTarget). Wpis Core3D kompiluje tylko to, co widać, a ciała trasy przed skokiem
    // stoją poza kadrem — bez tego pierwsza planeta z poświatą kompilowała maskę głębi w klatce. Ciała są widoczne na
    // czas rozgrzewki (niżej), następna klatka znowu je chowa.
    Core3D.warmup.add({ name: 'kilwater: pre-pass głębi poświat', objects: () => Core3D.scene, layer: 3, split: false, override: Core3D.haloDepthMaskMaterial, target: () => Core3D.planetHaloTarget, phase: 'loading' });
    Core3D.warmup.add({ name: 'kilwater: poświaty planet (cel pre-passu)', objects: () => Core3D.scene, layer: 5, split: false, target: () => Core3D.planetHaloTarget, phase: 'loading' });
    // Pamięć nieba gry (sky3D.js) wyłączona: jej potok zapisu nie trafiał w klucz wpisu rozgrzewki i kompilował się w
    // klatce, gdy niebo zwalniało po skoku; niebo rysowane wprost (ten sam obraz, trochę więcej pracy GPU).
    Core3D.skyCacheEnabled = false;
    buildPanel();
    frame(performance.now(), true);
    for (const g of groups()) g.visible = true;     // rozgrzewka pre-passu poświat (wyżej)
    await Core3D.warmup.flush?.({ timeoutMs: 12000 });
    hookPipelines();
    $('loading').style.display = 'none';
    window.__kilwater.ready = true;
    if (!TEST) requestAnimationFrame(loop);
    else clockMs = performance.now();
  } catch (err) {
    reportError(err.stack || String(err));
    window.__kilwater.error = String(err?.stack || err);
  }
})();
