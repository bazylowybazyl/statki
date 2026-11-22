// DZIELNICE RINGU — zestaw wspólny, DYM W DEMIE (klej obrazu: three / Core3D; model — `kit/dym.js`).
//
// Gospodarz dema (`dema/ring-dzielnica.js`) tworzy dym raz po złożeniu ringu (`createRingSmoke`), dokłada budowle kominów
// w `buildWorld` (`buildings(mk)`), rozgrzewa obraz przed `ready` (`prepare`) i co klatkę woła `frame(…)` PO
// `updateHexShips3D` (lista dysz `EngineFrame` tej klatki już zaczęta — dopisujemy dysze Atlasa), PRZED rysunkiem
// (`drawHexShips3D` → `Core3D.render` → krok „gaz przestrzeni”).
//   • warstwa dymu w płaszczyźnie gry: `SpaceGas` z gry (scena `smoke`), wejście pakuje `packSpaceGasFrame` z gry z polem
//     dymu ringu — jak gra pakuje gaz ringu Jowisza; zegar: własny licznik kroków 60 Hz z czasu klatki;
//   • kłęby nad kominami: `createChimneyPlumes` + partia `KlebyDymu` (`kit/dymKlebyTSL.js`; jeden rysunek, grupa „hub”
//     ramki gospodarza: x, wysokość sceny, z) — barwy i światło z wyglądu sceny dymu warstwy gazu (jeden dym);
//   • dysze MAIN i wsteczne Atlasa do `EngineFrame` — struga statku rozpycha dym (jak dysze okrętów w gazie pasa).
// A/B: `?dym=0` — bez dymu (kominy zostają), `?dymKleby=0` — bez kłębów, `?dymPole=0` — bez warstwy w płaszczyźnie gry.
import * as THREE from 'three';
import { SpaceGas } from '../../../src/3d/spaceGas/spaceGas.js';
import { EngineFrame } from '../../../src/3d/engineFrame.js';
import { WARIANT_INSTANCJI } from '../../../src/3d/rozgrzewka.js';
import { portHubMatrixElements } from '../../../src/3d/portBuildings/portModuleTraffic.js';
import { SPACE_GAS_IN, SPACE_GAS_SCENE, createSpaceGasInputState, packSpaceGasFrame } from '../../../src/game/spaceGasInput.js';
import { createSmokeGasLook } from '../../../src/3d/spaceGas/spaceGasBelt.js';
import { K7_ATLAS } from '../../../src/3d/haloRing/haloPortK7Layout.js';
import { KlebyDymu } from './dymKlebyTSL.js';
import { DYM_TUNE, DYM_VENT_TYPES, KOMINY, composeChimneys, createChimneyPlumes, createRingSmokeField } from './dym.js';
import { buildChimneyScene } from './dymBryly.js';

const DEG = Math.PI / 180;
// dysze Atlasa (jak `kit/atlas.js` NOZZLES): MAIN na rufie (wydech −x kadłuba), wsteczne na dziobie (+x)
const ATLAS_MAIN = [[-0.47, -0.2], [-0.47, -0.07], [-0.47, 0.07], [-0.47, 0.2]];
const ATLAS_RETRO = [[0.3, -0.24], [0.3, 0.24]];

/**
 * @param {object} o  Core3D, host (grupa gospodarza: scena = P0 + układ wspólny), FRAME (ramka gospodarza), P0, ring
 *   (`composeRing` — `solids` po wycięciach przejść), parts, params (adres), whole (całe złożenie), atlas (`createDemoAtlas`),
 *   sunDir (funkcja → wektor kierunku słońca budowli w świecie sceny — `uSunDirW`, albo null)
 */
export function createRingSmoke({ Core3D, host, FRAME, P0, ring, parts, params, whole, atlas, sunDir }) {
  const off = params.get('dym') === '0';
  const fieldOn = !off && params.get('dymPole') !== '0';
  const puffsOn = !off && params.get('dymKleby') !== '0';
  // huta na żywo ma własną smugę komina (kompleks) — kłęby H-1 tylko z bryłami bez symulacji
  const q = params.get('hutaZywa');
  const hutaLive = whole ? q === '1' : q !== '0';
  const { chimneys, index } = composeChimneys(parts, ring.solids, DYM_TUNE);
  const field = createRingSmokeField({ chimneys, index, parts, solids: ring.solids, P0, T: DYM_TUNE });
  const plume = createChimneyPlumes({ chimneys, skip: (c) => c.own && hutaLive, T: DYM_TUNE });
  const input = new Float64Array(SPACE_GAS_IN.size);
  const inState = createSpaceGasInputState();
  const st = {
    on: !off, fieldOn, puffsOn, ticks: 0, acc: 0, time: 0, active: false, vents: 0, puffs: 0, engines: 0,
    chimneys: chimneys.map((c) => ({ id: c.id, part: c.part, land: c.land ? Math.round(c.land.dist) : null }))
  };
  let smuga = null;
  let smRoot = null;
  const buildings = [];
  const atlasEnt = { id: 'atlas-dym' };
  const atlasRetroEnt = { id: 'atlas-dym-wsteczne' };
  const camHub = [0, 0, 0];
  const pack = {
    dt: 0, camX: 0, camY: 0, camNsX: NaN, camNsY: NaN, halfW: 1, halfH: 1, simTime: 0, renderTime: 0, physTick: 0, physHz: 60,
    focusOn: false, focusX: 0, focusY: 0, focusVX: 0, focusVY: 0, field, scene: SPACE_GAS_SCENE.smoke,
    anchorX: field.anchorX, anchorY: field.anchorY, sunX: 0, sunY: 0, windowCells: 256, cell: 64, iceTypes: DYM_VENT_TYPES,
    time: 0, enabled: true, blasts: null, bullets: null, giants: field.giants
  };

  /** Budowle kominów (w `buildWorld` gospodarza): `mk(scene, name, frame, part)`. */
  function addBuildings(mk, portModuleFrame) {
    for (const p of parts) {
      const list = (KOMINY[p.id] || []).filter((c) => !c.own);
      if (!list.length) continue;
      const frame = p.pbFrame || portModuleFrame(p.frame.x, p.frame.y, p.frame.angle);
      buildings.push(mk(buildChimneyScene(list), `Kominy: ${p.id}`, frame, p));
    }
  }

  // POKRYWA GŁĘBI BRYŁ (pass płaszczyzny gry): pass ortho Core3D czyści głębię, więc budowle z passu tła nie zasłaniają
  // warstwy dymu (warstwa 0) — brzeg dymu szedł schodkami rastra przeszkód (teksel 128 j.) po dachach albo dziurami obok
  // ścian. Wielokąty brył złożenia (te same co kolizje) jako siatka tylko do głębi na wysokości `CAP_Z` — tuż pod
  // wierzchem rzędów (K-7 250 → z ≈ 56), nad górną połową dymu (z 40): dym kończy się dokładnie na ścianie, a raster
  // (zwężony — teksel cały w bryle) chowa schodki pod pokrywą. Pod pokrywą w płaszczyźnie gry nic nie lata (bryła = kolizja).
  const CAP_Z = 54;
  let caps = null;
  function buildCaps() {
    let n = 0;
    for (const s of ring.solids) n += Math.max(0, s.points.length - 2);
    const pos = new Float32Array(n * 9);
    let o = 0;
    for (const s of ring.solids) {
      const p = s.points;
      for (let i = 1; i + 1 < p.length; i++) {
        for (const q of [p[0], p[i], p[i + 1]]) { pos[o++] = q[0]; pos[o++] = -q[1]; pos[o++] = CAP_Z; }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.computeBoundingSphere();
    const m = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
    m.name = 'Dym_pokrywaGlebi';
    m.colorWrite = false;
    m.depthWrite = true;
    m.depthTest = true;
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'Dym_pokrywaGlebi';
    mesh.renderOrder = -1000;
    mesh.frustumCulled = false;
    mesh.layers.set(0);
    host.add(mesh);
    return mesh;
  }

  /** Obraz (pole gazu, partia kłębów) i rozgrzewka — przed pierwszą klatką „ready”. */
  async function prepare() {
    if (fieldOn) {
      caps = buildCaps();
      caps.updateMatrixWorld(true);
      await Core3D.warmup.now([caps], { name: 'dym: pokrywa głębi brył' });
      SpaceGas.submit(input);       // pusta scena: budowa pola, map, warstw i pyłu
      const meshes = SpaceGas.warmupMeshes();
      if (meshes.length) await Core3D.warmup.now(meshes.filter((m) => !m.geometry?.isInstancedBufferGeometry), { name: 'dym: warstwy gazu' });
      const inst = meshes.filter((m) => m.geometry?.isInstancedBufferGeometry);
      if (inst.length) await Core3D.warmup.now(inst, { name: 'dym: pył gazu', variant: WARIANT_INSTANCJI });
    }
    if (puffsOn && plume.emitters.length) {
      smRoot = new THREE.Group();
      smRoot.name = 'Dym: kłęby kominów';
      smRoot.matrixAutoUpdate = false;
      smRoot.matrix.fromArray(portHubMatrixElements(FRAME));
      host.add(smRoot);
      smuga = new KlebyDymu({ root: smRoot, cap: plume.cap });
      smuga.setLayers(fgLayer);            // rozgrzewka w passie, w którym kłęby rysują (FG gospodarza)
      // JEDEN DYM: albedo trzech składników, słońce i otoczenie z wyglądu sceny dymu warstwy gazu (ten sam obiekt wyglądu,
      // który czyta gaz — strojenie na żywo przez `dym.gas.looks[3]` + `dym.syncLook()`)
      smuga.setLook(smokeLook());
      smRoot.updateMatrixWorld(true);
      await Core3D.warmup.now(smuga.warmupMeshes(), { name: 'dym: kłęby', variant: WARIANT_INSTANCJI });
    }
  }

  // wygląd sceny dymu: ten sam obiekt, który czyta warstwa gazu (bez pola — świeży wygląd domyślny)
  let lookFallback = null;
  function smokeLook() {
    const L = SpaceGas.looks && SpaceGas.looks[SPACE_GAS_SCENE.smoke];
    return L || lookFallback || (lookFallback = createSmokeGasLook());
  }
  /** Po zmianie wyglądu sceny dymu (`dym.gas.looks[3]`): gaz i kłęby. */
  function syncLook() {
    if (fieldOn && SpaceGas.scene && SpaceGas.scene.look === smokeLook()) SpaceGas.syncLook();
    if (smuga) smuga.setLook(smokeLook());
  }

  // kłęby nad dachami: warstwa FG gospodarza (po statkach — kłąb nad kominem przesłania to, co pod nim); kino — BG
  let fgLayer = 2;
  function setLayers(bg, fg) {
    fgLayer = fg;
    if (smuga) smuga.setLayers(fg);
  }

  // dysze Atlasa do listy klatki (scena: y w górę = −y gry)
  function pushAtlas() {
    const A = atlas;
    const pl = A.player;
    const gx = P0.x + pl.x, gy = P0.y + pl.z;
    const c = Math.cos(pl.angle), s = Math.sin(pl.angle);
    const W = K7_ATLAS.w, Hh = K7_ATLAS.h;
    const r = Math.max(24, Hh * 0.05);
    let n = 0;
    const ship = (ent, list, power, dir) => {
      if (!(power > 0.02)) return;
      EngineFrame.beginShip(ent, pl.vx, -pl.vz, true);
      for (const [u, v] of list) {
        const lx = u * W, ly = v * Hh;
        EngineFrame.nozzle(gx + lx * c - ly * s, -(gy + lx * s + ly * c), dir * c, -dir * s, r, power, 0);
      }
      if (EngineFrame.endShip() >= 0) n++;
    };
    ship(atlasEnt, ATLAS_MAIN, A.thrustMain, -1);
    ship(atlasRetroEnt, ATLAS_RETRO, A.thrustRetro, 1);
    st.engines = n;
  }

  let lastSerial = -1;
  /** Przełącznik panelu: dym wł. / wył. (kominy zostają). */
  function setVisible(v) {
    if (off) return;
    st.on = !!v;
    if (smuga) smuga.mesh.visible = st.on;
    if (caps) caps.visible = st.on;
    if (!st.on && fieldOn) { input[SPACE_GAS_IN.active] = 0; input[SPACE_GAS_IN.scene] = SPACE_GAS_SCENE.none; SpaceGas.submit(input); }
  }

  /**
   * Klatka: `view` — { mode: 'top' | 'cine', cam (świat gry: x, y, zoom), W, H, fov, cineTarget (układ wspólny x, z),
   * cineDist, cinePos (scena) }, `dt` — czas klatki [s], `follow` — kamera za Atlasem, `sun` — świat gry.
   */
  function frame({ view, dt, follow, sun }) {
    if (off || !st.on) return;
    const h = Math.min(0.1, Math.max(0, dt));
    st.time += h;
    // lista dysz tej klatki: gdy nikt jej dziś nie zaczął (brak okrętów w ruchu) — zaczynamy sami (bez starej klatki)
    if (EngineFrame.serial === lastSerial) EngineFrame.begin();
    if (fieldOn) pushAtlas();
    lastSerial = EngineFrame.serial;

    // --- warstwa dymu w płaszczyźnie gry
    if (fieldOn) {
      st.acc += h;
      const n = Math.floor(st.acc * 60 + 1e-9);
      st.acc -= n / 60;
      st.ticks += n;
      const top = view.mode !== 'cine';
      let cx, cy, hw, hh;
      if (top) {
        cx = view.cam.x; cy = view.cam.y;
        hw = (view.W * 0.5) / view.cam.zoom; hh = (view.H * 0.5) / view.cam.zoom;
      } else {
        cx = P0.x + view.cineTarget.x; cy = P0.y + view.cineTarget.z;
        hh = view.cineDist * Math.tan(21 * DEG); hw = hh * (view.W / Math.max(1, view.H));
      }
      const pl = atlas.player;
      pack.dt = h;
      pack.camX = cx; pack.camY = cy;
      pack.halfW = hw; pack.halfH = hh;
      // zegar jak w grze: krok pola = krok 60 Hz z licznika, obraz w chwili renderu między dwoma ostatnimi krokami
      // (ułamek = reszta czasu klatki) — przy 240 Hz dym nie skacze co 4 klatki
      pack.simTime = st.ticks / 60;
      pack.renderTime = (st.ticks - 1 + st.acc * 60) / 60;
      pack.physTick = st.ticks;
      pack.focusOn = !!(top && follow);
      pack.focusX = P0.x + pl.x; pack.focusY = P0.y + pl.z;
      pack.focusVX = pl.vx; pack.focusVY = pl.vz;
      pack.sunX = sun.x; pack.sunY = sun.y;
      pack.time = st.time;
      packSpaceGasFrame(input, inState, pack);
      SpaceGas.submit(input);
      st.active = input[SPACE_GAS_IN.active] > 0.5;
      st.vents = input[SPACE_GAS_IN.jets] | 0;
    }

    // --- kłęby nad kominami
    if (smuga) {
      let left = h;
      while (left > 1e-6) { const k = Math.min(left, 1 / 30); plume.step(k); left -= k; }
      // kamera w układzie „hub” do kolejności kłębów: x, wysokość sceny, z
      if (view.mode === 'cine' && view.cinePos) {
        camHub[0] = view.cinePos.x - P0.x; camHub[1] = view.cinePos.z; camHub[2] = -view.cinePos.y - P0.y;
      } else {
        camHub[0] = view.cam.x - P0.x; camHub[2] = view.cam.y - P0.y;
        camHub[1] = (view.H * 0.5) / Math.tan((view.fov || 35) * 0.5 * DEG) / view.cam.zoom;
      }
      const sd = sunDir && sunDir();
      if (sd) smuga.setSun(sd.x, sd.z, -sd.y);
      smuga.frame(plume, camHub);
      smRoot.updateMatrixWorld(true);
      st.puffs = plume.st.alive;
    }
  }

  function stats() {
    return {
      ...st, sources: SpaceGas.stats.sources, sceneOn: SpaceGas.stats.active, gasVents: SpaceGas.stats.vents,
      gasCpuMs: SpaceGas.stats.cpuMs, fieldVents: field.vents.length, buildings: buildings.length
    };
  }

  return {
    chimneys, field, plume, addBuildings, prepare, setLayers, setVisible, frame, stats, syncLook, tune: DYM_TUNE, gas: SpaceGas, input,
    get visible() { return !off && st.on; }, get smuga() { return smuga; }
  };
}
