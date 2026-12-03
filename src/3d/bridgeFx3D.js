// src/3d/bridgeFx3D.js
//
// Wygląd mostków (src/game/shipBridge.js, stan z shipBridgeBeams.js): okna
// nadbudówki i wyrzut atmosfery z wyrwy. Moduł nie tworzy renderera ani kanwy — podpina się do
// podanej sceny (w grze Core3D.scene), a cząstki wysypuje do wspólnego banku
// Fx3D (fxParticles3D.js), bez nowych pul.
//
// OKNA: jeden InstancedMesh (jedno wywołanie rysowania na wszystkie okręty),
// warstwa 2 (FG, bez maski cieni) jak światła pozycyjne — okna świecą też
// w cieniu planety. Rdzeń okna tuż nad progiem bloomu (0,9), poświata pod nim:
// świecą drobne punkty, nie sylwetka (zakaz obwódki: memory hull-lacquer).
// Z oddali okna gasną (długość okna na ekranie < ~1 px), żeby statek nie
// dostawał mglistej plamy. Materiał w TSL (port WebGPU, zadanie 15).
//
// WYRZUT ATMOSFERY: w próżni to strumień, nie kłąb — krótki błysk
// rozszczelnienia, wąski strumień wzdłuż tunelu ostrzału (plume), gaz
// rozlatujący się szybko i gasnący bez dymu, iskry i kryształki lodu.
// Siłę i czas daje oś BRIDGE_KILL_TIMELINE (sampleVentStrength).
//
// WARSTWA WEBGPU (2026-10-05, mostki na belkach — docs/PORT-mostki.md § 9): rozszczelnienie i błyski
// pomieszczeń świecą też w SIATCE ŚWIATEŁ Core3D (oświetlają kadłub i sąsiadów), wyrwa dostaje
// osmalenie na mapie ran kadłuba (HullDamageMap), a w agonii (przepięcia, gdy okna migają)
// po nadbudówce przeskakują łuki z puli ARC broni (WeaponFx) z iskrami puli gry (SparkSystem3D).
// Usługi podaje host: BridgeFx3D.attach(scena, { weaponFx }) — bez nich łuków nie ma (zostają
// cząstki banku Fx3D, światła i osmalenie).

import * as THREE from 'three/webgpu';
import {
  Fn, If, Discard,
  abs, attribute, clamp, exp, float, fwidth, length, max, min, positionGeometry, smoothstep, uniform, varying, vec2, vec4
} from 'three/tsl';
import { Fx3D, FX_PLANE_Z, coneDir, makeBasis, sp } from './fxParticles3D.js';
import { sceneOriginNearCamera } from './sceneOrigin.js';
import { uniformsAdapter } from './tsl/uniformy.js';
// Losowość warstwy efektów (zadanie 23): wizualia nie zużywają Math.random gry — przebieg rozgrywki nie zależy od obrazu.
import { fxRandom } from './fx/fxRandom.js';
import {
  BRIDGE_KILL_TIMELINE,
  bridgeHash01,
  bridgePngToWorld,
  bridgeWaveDelay,
  sampleVentStrength,
  sampleWindowLight
} from '../game/shipBridge.js';
import {
  beamLatticeToWorld,
  beamWindowNode,
  beamWindowWorld,
  bridgeBeamHull,
  bridgeCellNode,
  isBeamBridgeState
} from '../game/shipBridgeBeams.js';
import { HullBodies } from '../game/hullBodies.js';
import { ActiveCarrier, writeCarrier } from '../game/carrierVelocity.js';
import { SimClock, CLOCK_SIM } from '../game/simClock.js';
import { Core3D } from './core3d.js';
import { modelTopAt } from './modelHeight.js';
import { HullDamageMap } from './hullDamageMap.js';
import { SparkSystem3D } from './sparkSystem3D.js';
// Łuki i iskry przy ranach zasilanej części kadłuba (2026-11-11) — ta sama lista i opcje klatki, wołane na końcu update.
import { PowerArcsFx3D } from './powerArcsFx3D.js';

const WINDOW_Z = 12;               // FG: nad kadłubem, pod lampami pozycyjnymi (13)
const WINDOW_RENDER_ORDER = 51;    // lampy pozycyjne 52, bronie od 55
const WINDOW_CAP = 2048;
const MAX_ROOM_FLASHES_PER_FRAME = 6;

// Strojenie (window.__bridgeFxTune w demie). Pasma HDR zmierzone histogramem
// w demie — patrz docs/PORT-mostki.md.
export const BRIDGE_FX_TUNE = {
  coreGain: 1.8,     // rdzeń okna (liniowo × barwa × jasność)
  haloGain: 0.09,    // poświata na poszyciu — pod progiem bloomu
  haloScale: 1.6,    // zasięg poświaty w szerokościach szczeliny
  minPx: 0.6,        // długość okna na ekranie, przy której gaśnie
  fullPx: 1.8,       // ...i przy której świeci w pełni
  ventScale: 1.0,    // skala strumienia (mnożnik rozmiarów)
  ventGain: 1.0,     // jasność strumienia
  // Warstwa WebGPU (siatka świateł, łuki, mapa ran) — 0 wyłącza daną część.
  lightGain: 1.0,    // światła rozszczelnienia i pomieszczeń w siatce świateł Core3D
  arcRate: 7,        // łuków przepięć na s na mostek na początku agonii (gasną do arcEnd)
  arcEnd: 1.4,       // s — koniec przepięć (okna już gasną falą)
  scorch: 1.0        // osmalenie wyrwy na mapie ran kadłuba
};

// Barwy łuków przepięć (HDR, rdzeń nad progiem bloomu) — chłodna biel Terran / brudny pomarańcz piratów.
const ARC_COOL = [3.4, 3.9, 4.8];
const ARC_WARM = [4.8, 3.0, 1.6];
const SPARK_COOL = [2.6, 2.9, 3.6];
const TAU = Math.PI * 2;

// Szczelina okna (port WebGPU, zadanie 15: TSL, wzory 1:1 z dawnym GLSL).
// aParams: x — jasność, y — pół-długość, z — pół-szerokość, w — zasięg poświaty
// (j. świata). Pozycję instancji mnoży three (InstancedMesh; modelViewMatrix
// w double — renderer.highPrecision).
function windowFragment(U) {
  const aParams = attribute('aParams', 'vec4');
  const vParams = varying(aParams, 'vWinParams');
  const vColor = varying(attribute('aColor', 'vec3'), 'vWinColor');
  const vLocal = varying(positionGeometry.xy.mul(vec2(aParams.y.add(aParams.w).mul(2.0), aParams.z.add(aParams.w).mul(2.0))), 'vWinLocal');
  return Fn(() => {
    // Odległość ze znakiem od prostokąta szczeliny okna.
    const q = abs(vLocal).sub(vParams.yz).toVar();
    const d = length(max(q, 0.0)).add(min(max(q.x, q.y), 0.0)).toVar();
    const aa = max(fwidth(d), 1e-4).toVar();
    const core = float(1.0).sub(smoothstep(aa.negate(), aa, d)).toVar();
    const halo = exp(max(d, 0.0).negate().div(max(vParams.w.mul(0.4), 1e-3))).mul(float(1.0).sub(core)).toVar();
    const I = vParams.x;
    const col = vColor.mul(I).mul(core.mul(U.uCoreGain).add(halo.mul(U.uHaloGain)));
    const a = clamp(I.mul(core.add(halo.mul(0.5))), 0.0, 1.0).toVar();
    If(a.lessThan(0.002), () => {
      Discard();
    });
    return vec4(col, a);
  })();
}

// Zakres uploadu (WebGPU wysyła zakresy po zmianie wersji; atrybuty mają
// domyślne użycie — DynamicDrawUsage = pełny upload przy każdym renderze).
function setAttrRange(attr, count) {
  attr.clearUpdateRanges();
  if (count > 0) attr.addUpdateRange(0, count);
}

function smooth01(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / ((e1 - e0) || 1e-6)));
  return t * t * (3 - 2 * t);
}

const _w = { x: 0, y: 0 };
const _w2 = { x: 0, y: 0 };
const _carrier = { x: 0, y: 0, vx: 0, vy: 0, clock: 0, t0: 0, z: 0 };
const _origin = { x: 0, y: 0 };
const _pos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _d = new THREE.Vector3();
const _v = new THREE.Vector3();

// Skala efektów względem Bellatora (długość renderu 624 j.).
function hullFxScale(entity) {
  const g = entity.beamHull;
  if (!g) return 1;
  const s = Math.max(Number(entity.visual?.spriteScaleX) || Number(entity.visual?.spriteScale) || 1, 0.0001);
  const len = Math.max(g.srcWidth, g.srcHeight) * s;
  return Math.sqrt(Math.max(0.2, len / 624));
}

export { hullFxScale as bridgeHullFxScale };

/**
 * Krótki błysk pomieszczenia (świat gry, Y w dół) — okno gaśnie, bo komórka
 * kadłuba pod nim zginęła. Wspólny dla szczelin okien i okien modelu 3D (bridge3D.js).
 * z — wysokość w scenie: z góry pasmo efektów (FX_PLANE_Z), w obrazie z wysokością (kamera pochylona, kamery 3D) okno
 * modelu na prawdziwej wysokości (bridge3D) albo pokład modelu okrętu (szczeliny) — bank rysuje bez testu głębi, więc
 * z ustawia tylko miejsce w kadrze.
 */
export function spawnBridgeRoomFlash(x, y, col, S, z = FX_PLANE_Z) {
  if (!Fx3D.ensure()) return;
  const o = sp();
  o.x = x; o.y = -y; o.z = z;
  o.life = 0.16; o.drag = 4;
  o.s0 = 3 * S; o.s1 = 12 * S;
  o.r0 = col[0] * 5; o.g0 = col[1] * 5; o.b0 = col[2] * 5;
  o.r1 = col[0] * 0.6; o.g1 = col[1] * 0.4; o.b1 = col[2] * 0.3; o.mix = 10;
  o.alpha = 0.9; o.fadeIn = 0.004; o.fadeOut = 2.0; o.grow = 0.4;
  Fx3D.glow.spawn(o);
  // Pomieszczenie rozświetla blachę wokół (siatka świateł Core3D).
  BridgeFx3D._light(x, y, col[0], col[1], col[2], 1.6, 46 * S, 0.18, 14 + (z - FX_PLANE_Z));
}

export const BridgeFx3D = {
  scene: null,
  mesh: null,
  geometry: null,
  material: null,
  params: null,
  colors: null,
  count: 0,
  weaponFx: null,
  stats: { windows: 0, vents: 0, flashes: 0, arcs: 0, lights: 0 },

  /**
   * Podpina moduł do sceny (w grze: Core3D.scene). Bez własnego renderera.
   * services.weaponFx — fasada WeaponFx (pula ARC łuków przepięć); bez niej łuków nie ma.
   */
  attach(scene, services = null) {
    if (services && services.weaponFx) this.weaponFx = services.weaponFx;
    // łuki przy ranach zasilanych okrętów (powerArcsFx3D.js) — ta sama pula ARC / SPARK broni
    PowerArcsFx3D.attach(services);
    if (this.scene === scene && this.mesh) return true;
    this.dispose();
    if (!scene) return false;
    this.scene = scene;
    this.geometry = new THREE.PlaneGeometry(1, 1);
    // Shader czyta tylko pozycję — bez normalnych i uv (mniej buforów wierzchołków).
    this.geometry.deleteAttribute('normal');
    this.geometry.deleteAttribute('uv');
    this.params = new Float32Array(WINDOW_CAP * 4);
    this.colors = new Float32Array(WINDOW_CAP * 3);
    const pAttr = new THREE.InstancedBufferAttribute(this.params, 4);
    const cAttr = new THREE.InstancedBufferAttribute(this.colors, 3);
    this.geometry.setAttribute('aParams', pAttr);
    this.geometry.setAttribute('aColor', cAttr);
    const U = uniformsAdapter({
      uCoreGain: uniform(BRIDGE_FX_TUNE.coreGain),
      uHaloGain: uniform(BRIDGE_FX_TUNE.haloGain)
    });
    const material = new THREE.NodeMaterial();
    material.name = 'bridgeWindowSlits';
    material.uniforms = U;
    material.lights = false;
    material.fog = false;
    material.transparent = true;
    material.blending = THREE.AdditiveBlending;
    material.depthWrite = false;
    material.depthTest = false;
    material.fragmentNode = windowFragment(U);
    this.material = material;
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, WINDOW_CAP);
    this.mesh.name = 'BRIDGE_WINDOWS';
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = WINDOW_RENDER_ORDER;
    this.mesh.layers.set(2);
    this.mesh.visible = false;
    scene.add(this.mesh);
    return true;
  },

  /**
   * Raz na klatkę renderu, po ruchu encji. opts:
   *   nowSec — czas symulacji (ta sama oś co commandLostAt / deadAt),
   *   dt     — krok tej klatki w czasie symulacji (emisja strumienia),
   *   zoom   — piksele ekranu na jednostkę świata (kamera gry),
   *   poseOf — (encja) => {x, y, angle} | null: poza renderu, gdy kadłub jest
   *            rysowany z interpolacją (gracz); null = poza fizyczna.
   *   camera — kamera gry tej klatki (początek układu instancji, jak w
   *            Bridge3D); bez niej Core3D.activeCam1.
   */
  update(entities, opts = {}) {
    if (!this.mesh) return;
    const now = Number(opts.nowSec) || 0;
    const dt = Math.max(0, Math.min(0.1, Number(opts.dt) || 0));
    const zoom = Math.max(1e-6, Number(opts.zoom) || 1);
    const poseOf = typeof opts.poseOf === 'function' ? opts.poseOf : null;
    const T = BRIDGE_FX_TUNE;
    this.material.uniforms.uCoreGain.value = T.coreGain;
    this.material.uniforms.uHaloGain.value = T.haloGain;
    // Szczeliny względem początku przy kamerze (sceneOrigin.js): duży kawałek
    // w mesh.position (modelViewMatrix w double), w instancjach małe liczby —
    // okna nie drgają względem kadłuba przy 5–10 mln j.
    const org = sceneOriginNearCamera(_origin, opts.camera || undefined);
    this.mesh.position.set(org.x, org.y, 0);
    const m = this.mesh.instanceMatrix.array;
    const P = this.params;
    const C = this.colors;
    let n = 0;
    let flashes = 0;
    let vents = 0;

    const visibility = typeof opts.visibility === 'function' ? opts.visibility : null;
    let arcs = 0;
    for (let e = 0; e < entities.length; e++) {
      const entity = entities[e];
      const st = entity?.bridgeState;
      if (!st || entity.hideHexVisual === true) continue;
      // Stan mostków kadłuba belkowego tej encji (ten sam ród; wrak bez stanu — nic).
      if (!isBeamBridgeState(st) || !st.backend.owns(entity, st)) continue;
      const pose = poseOf ? poseOf(entity) : null;
      const vis = visibility ? visibility(entity, true) : 1;

      // Wyrzut atmosfery — każdy mostek osobno, od chwili jego śmierci.
      for (let b = 0; b < st.bridges.length; b++) {
        const bridge = st.bridges[b];
        if (!bridge.dead || !bridge.vent) continue;
        const age = now - bridge.deadAt;
        if (age < 0 || age > BRIDGE_KILL_TIMELINE.ventEnd) continue;
        if (this._emitVent(entity, bridge, age, dt, pose)) vents++;
        // Przepięcia: łuki po nadbudówce, dopóki okna migają (tylko przy usługach WebGPU).
        if (dt > 0 && age < T.arcEnd && vis > 0.05) arcs += this._agonyArcs(entity, st, bridge, age, dt);
      }

      // Kadłub z modelem 3D mostka (bridge3D.js) ma okna na modelu — szczeliny
      // byłyby podwójnymi oknami. Wyrzut atmosfery (wyżej) zostaje tutaj.
      if (st.model3D === true) continue;
      const win = st.windows;
      if (!win || !win.count) continue;
      if (!win.lit) win.lit = new Uint8Array(win.count).fill(1);
      const sx = Math.max(Number(entity.visual?.spriteScaleX) || Number(entity.visual?.spriteScale) || 1, 0.0001);
      const fade = smooth01(T.minPx, T.fullPx, win.length * sx * zoom);
      const age = st.commandLost ? now - st.commandLostAt : -1;
      const baseAngle = pose ? pose.angle : (Number(entity.angle) || 0);
      const halfLen = win.length * 0.5 * sx;
      const halfWid = win.width * 0.5 * sx;
      const halo = win.width * sx * T.haloScale;

      const ns = bridgeBeamHull(entity)?.body.nodeStore;
      for (let i = 0; i < win.count; i++) {
        // Węzeł komórki pod oknem (−1 = wybita albo na innym ciele rodu).
        const node = beamWindowNode(entity, win, i);
        if (node < 0) {
          // Pomieszczenie wybite: krótki błysk w chwili śmierci komórki pod oknem.
          if (win.lit[i] && flashes < MAX_ROOM_FLASHES_PER_FRAME && fade > 0.05 && age < 0) {
            beamWindowWorld(entity, win, i, _w, pose);
            this._roomFlash(_w.x, _w.y, win.colorsLinear[win.bridge[i]], hullFxScale(entity), entity);
            flashes++;
          }
          win.lit[i] = 0;
          continue;
        }
        win.lit[i] = 1;
        if (fade <= 0.001 || n >= WINDOW_CAP) continue;
        const own = st.bridges[win.bridge[i]];
        let I;
        if (own && own.dead && !(age >= 0 && own.deadAt >= st.commandLostAt)) {
          // Ten mostek padł wcześniej, statek dowodzi z innego (Atlas): jego
          // okna gasną własną falą od jego wyrwy i już się nie zapalają —
          // także przy późniejszej utracie dowodzenia.
          const delay = own.vent ? bridgeWaveDelay(own.vent.x, own.vent.y, win.px[i], win.py[i], BRIDGE_KILL_TIMELINE.windowWaveSpeed) : 0;
          I = sampleWindowLight(now - own.deadAt, delay, win.seed[i]);
        } else if (age >= 0) {
          I = sampleWindowLight(age, win.delay[i], win.seed[i]);
        } else {
          // Spokojne, lekko nierówne oświetlenie; uszkodzona komórka mruga.
          const seed = win.seed[i];
          I = 0.82 + 0.18 * Math.sin(now * (0.7 + seed * 1.3) + seed * 40);
          const hpFrac = ns && ns.maxHp[node] > 0 ? ns.hp[node] / ns.maxHp[node] : 1;
          if (hpFrac < 0.55) {
            const slot = Math.floor(now * (9 + seed * 7));
            if (bridgeHash01(slot, i + 101) < 0.45 * (1 - hpFrac / 0.55) + 0.1) I *= 0.18;
          }
        }
        I *= fade * vis * (win.level ? win.level[i] : 1);
        if (I <= 0.003) continue;
        beamWindowWorld(entity, win, i, _w, pose);
        const rot = -(baseAngle + win.angle[i]);
        const c = Math.cos(rot);
        const sn = Math.sin(rot);
        const scaleX = 2 * (halfLen + halo);
        const scaleY = 2 * (halfWid + halo);
        const o = n * 16;
        m[o] = c * scaleX; m[o + 1] = sn * scaleX; m[o + 2] = 0; m[o + 3] = 0;
        m[o + 4] = -sn * scaleY; m[o + 5] = c * scaleY; m[o + 6] = 0; m[o + 7] = 0;
        m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = 1; m[o + 11] = 0;
        m[o + 12] = _w.x - org.x; m[o + 13] = -_w.y - org.y; m[o + 14] = WINDOW_Z; m[o + 15] = 1;
        const col = win.colorsLinear[win.bridge[i]] || win.colorsLinear[0];
        P[n * 4] = I; P[n * 4 + 1] = halfLen; P[n * 4 + 2] = halfWid; P[n * 4 + 3] = halo;
        C[n * 3] = col[0]; C[n * 3 + 1] = col[1]; C[n * 3 + 2] = col[2];
        n++;
      }
    }

    this.count = n;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n > 0) {
      setAttrRange(this.mesh.instanceMatrix, n * 16);
      this.mesh.instanceMatrix.needsUpdate = true;
      const pAttr = this.geometry.getAttribute('aParams');
      const cAttr = this.geometry.getAttribute('aColor');
      setAttrRange(pAttr, n * 4);
      setAttrRange(cAttr, n * 3);
      pAttr.needsUpdate = true;
      cAttr.needsUpdate = true;
    }
    this.stats.windows = n;
    this.stats.vents = vents;
    this.stats.flashes += flashes;
    this.stats.arcs += arcs;
    // Łuki i iskry przy ranach zasilanej części kadłuba (powerArcsFx3D.js): ta sama lista (strona — renderSeenCold,
    // worker — SEEN_COLD: mgła wojny i soczewka skoku już odsiane) i opcje (dt — 0 w pauzie, zoom, poza renderu,
    // maskowanie, `cull` — pudło kadru). Wołane stąd, żeby strona nie dokładała odwołań do renderu.
    PowerArcsFx3D.update(entities, opts);
  },

  // z: pokład modelu okrętu w punkcie okna (obraz z wysokością; z góry 0 — pasmo efektów jak dawniej)
  _roomFlash(x, y, col, S, entity = null) {
    spawnBridgeRoomFlash(x, y, col, S, FX_PLANE_Z + modelTopAt(entity, x, y));
  },

  // Światło efektu w siatce świateł Core3D (świat gry): krótki błysk. Bez Core3D.fx — nic.
  _light(x, y, r, g, b, power, range, life, z = 30) {
    const L = Core3D?.fx?.lights;
    const gain = BRIDGE_FX_TUNE.lightGain;
    if (!L || !(gain > 0)) return;
    if (L.flash(x, y, r, g, b, power * gain, range, life, 2, 0.35, z) >= 0) this.stats.lights++;
  },

  /**
   * Przepięcia w agonii: łuki z puli ARC broni po nadbudówce (od żywej komórki strefy do sąsiedniej
   * blachy), iskry z puli gry i błysk w siatce świateł. Tempo gaśnie do BRIDGE_FX_TUNE.arcEnd.
   * Zwraca liczbę łuków tej klatki.
   */
  _agonyArcs(entity, st, bridge, age, dt) {
    const T = BRIDGE_FX_TUNE;
    const W = this.weaponFx;
    if (!W || !(T.arcRate > 0)) return 0;
    if (!W.gpu && typeof W.ensure === 'function') W.ensure();
    const gpu = W.gpu;
    if (!gpu?.arc) return 0;
    const hull = bridgeBeamHull(entity);
    if (!hull || !bridge.total) return 0;
    const k = 1 - age / Math.max(0.05, T.arcEnd);
    bridge.fxArc = (bridge.fxArc || 0) + T.arcRate * k * k * dt * (0.6 + 0.4 * Math.min(1, bridge.total / 12));
    let made = 0;
    const cs = hull.body.cellSize;
    const col = st.hullKey && st.hullKey.startsWith('pirate') ? ARC_WARM : ARC_COOL;
    const def = bridge.def;
    while (bridge.fxArc >= 1 && made < 3) {
      bridge.fxArc -= 1;
      // Początek: losowa żywa komórka mostka, a gdy wyrwa zabrała całą strefę — blacha wokół niej
      // (punkt w strefie poszerzonej ×1,6, sonda kadłuba); koniec: blacha 1–3 komórek dalej.
      let found = false;
      for (let t = 0; t < 6 && !found; t++) {
        const c = Math.floor(fxRandom.next() * bridge.total);
        if (bridgeCellNode(hull, bridge.cellX[c], bridge.cellY[c]) < 0) continue;
        beamLatticeToWorld(hull, (bridge.cellX[c] + fxRandom.next()) * cs, (bridge.cellY[c] + fxRandom.next()) * cs, _w);
        found = true;
      }
      for (let t = 0; t < 8 && !found; t++) {
        const r = def.rot * Math.PI / 180;
        const u = (fxRandom.next() - 0.5) * def.w * 1.6;
        const v = (fxRandom.next() - 0.5) * def.h * 1.6;
        bridgePngToWorld(entity, def.x + u * Math.cos(r) - v * Math.sin(r), def.y + u * Math.sin(r) + v * Math.cos(r), _w);
        found = HullBodies.probe(entity, _w.x, _w.y);
      }
      if (!found) break;
      let tx = _w.x;
      let ty = _w.y;
      for (let t = 0; t < 6; t++) {
        const a = fxRandom.next() * TAU;
        const r = cs * (1 + fxRandom.next() * 2);
        const qx = _w.x + Math.cos(a) * r;
        const qy = _w.y + Math.sin(a) * r;
        if (HullBodies.probe(entity, qx, qy)) { tx = qx; ty = qy; break; }
      }
      const dx = tx - _w.x;
      const dy = ty - _w.y;
      const L = Math.sqrt(dx * dx + dy * dy);
      if (L < 1) continue;
      // łuk na pokładzie modelu okrętu (obraz z wysokością; z góry 0 — z 17 jak dawniej)
      const deck = modelTopAt(entity, _w.x, _w.y);
      ActiveCarrier.set(writeCarrier(entity, _w.x, _w.y, false, _carrier));
      try {
        gpu.arc.begin(0, 1).at(_w.x, -_w.y).dir(dx, -dy).speed(L, L).life(0.05, 0.13)
          .color(col[0], col[1], col[2]).x01(cs * 0.12, 1.3).z(17 + deck).emit();
        this._light(tx, ty, col[0] * 0.25, col[1] * 0.25, col[2] * 0.25, 1.2 * k + 0.4, cs * 4, 0.1, 18 + deck);
        for (let q = 0; q < 2; q++) {
          const a = fxRandom.next() * TAU;
          const sp = 160 + fxRandom.next() * 380;
          this._spark(entity, tx, ty, Math.cos(a) * sp, Math.sin(a) * sp, 0.12 + fxRandom.next() * 0.2, SPARK_COOL);
        }
      } finally {
        ActiveCarrier.clear();
      }
      made++;
    }
    return made;
  },

  // Iskra z puli gry (SparkSystem3D — zegar symulacji, nośnik = kadłub).
  _spark(entity, x, y, vx, vy, life, col) {
    const S = SparkSystem3D.stage?.();
    if (!S) return;
    const cvx = Number(entity.vx) || 0;
    const cvy = Number(entity.vy) || 0;
    // vx, vy — ruch własny iskry; prędkość kadłuba niesie nośnik (cvx, cvy).
    S.x = x; S.y = y; S.vx = vx; S.vy = vy; S.life = life; S.size = 0.25; S.drag = 2;
    S.r = col[0]; S.g = col[1]; S.b = col[2]; S.gain = 0.9;
    S.cvx = cvx; S.cvy = cvy; S.t0 = SimClock.sim; S.clock = CLOCK_SIM;
    SparkSystem3D.pushStaged();
  },

  // Jedna klatka strumienia z wyrwy mostka. Gaz idzie tunelem ostrzału od
  // wyrwy do wylotu na obrysie kadłuba — nad jasnym kadłubem addytywny opar
  // ginie, więc widoczna część strumienia i chmura rozprężenia są za wylotem.
  _emitVent(entity, bridge, age, dt, pose = null) {
    if (!Fx3D.ensure()) return false;
    const vent = bridge.vent;
    const strength = sampleVentStrength(age) * BRIDGE_FX_TUNE.ventGain;
    const S = hullFxScale(entity) * BRIDGE_FX_TUNE.ventScale;
    bridgePngToWorld(entity, vent.x, vent.y, _w, pose);
    const exitX = Number.isFinite(vent.exitX) ? vent.exitX : vent.x;
    const exitY = Number.isFinite(vent.exitY) ? vent.exitY : vent.y;
    bridgePngToWorld(entity, exitX, exitY, _w2, pose);
    // Kierunek: wyrwa → wylot (albo z PNG, gdy wylot leży w wyrwie).
    let dx = _w2.x - _w.x;
    let dy = _w2.y - _w.y;
    let tunnel = Math.hypot(dx, dy);
    if (tunnel < 1e-3) {
      bridgePngToWorld(entity, vent.x + vent.dirX * 10, vent.y + vent.dirY * 10, _w2, pose);
      dx = _w2.x - _w.x; dy = _w2.y - _w.y;
      tunnel = 0;
      _w2.x = _w.x; _w2.y = _w.y;
    }
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl; dy /= dl;
    _dir.set(dx, -dy, 0);
    const vx = Number(entity.vx) || 0;
    const vy = -(Number(entity.vy) || 0);
    // Wysokość strumienia: pokład modelu okrętu nad wyrwą mostka (kamera pochylona, kamery 3D — audyt efektów 2026-12-03;
    // pancernik ≥ 10 j., flagowiec ≥ 47 j. nad pasmem efektów). Z góry 0 — pasmo FX_PLANE_Z jak dawniej.
    const deck = modelTopAt(entity, _w.x, _w.y);
    const fz = FX_PLANE_Z + deck;

    // Pierwsza klatka: błysk rozszczelnienia w wyrwie, iskry z wylotu.
    if (!bridge.fxBurst) {
      bridge.fxBurst = true;
      // Siatka świateł: chłodny błysk rozszczelnienia w wyrwie i u wylotu tunelu.
      this._light(_w.x, _w.y, 0.72, 0.84, 1.0, 5.5, 240 * S, 0.32, 26 + deck);
      if (tunnel > 4) this._light(_w2.x, _w2.y, 0.6, 0.74, 1.0, 2.6, 300 * S, 0.55, 26 + deck);
      // Mapa ran: osmalona, rozciągnięta wzdłuż tunelu plama wokół wyrwy (żar gaśnie, osmalenie zostaje).
      if (BRIDGE_FX_TUNE.scorch > 0 && entity.beamHull && HullDamageMap?.enabled) {
        HullDamageMap.stampRecipe(entity, _w.x, _w.y, 22 * S, 0.45 * BRIDGE_FX_TUNE.scorch, 0.95 * BRIDGE_FX_TUNE.scorch, 0, 0, dx, dy, 1.7);
      }
      _pos.set(_w.x, -_w.y, fz);
      let o = sp();
      o.x = _pos.x; o.y = _pos.y; o.z = _pos.z;
      o.life = 0.12; o.drag = 6;
      o.s0 = 6 * S; o.s1 = 28 * S;
      o.r0 = 7.0; o.g0 = 7.4; o.b0 = 8.2;
      o.r1 = 0.8; o.g1 = 1.1; o.b1 = 1.6; o.mix = 14;
      o.alpha = 1; o.fadeIn = 0.003; o.fadeOut = 2.2; o.grow = 0.35;
      Fx3D.glow.spawn(o);
      _pos.set(_w2.x, -_w2.y, fz);
      o = sp();
      o.x = _pos.x; o.y = _pos.y; o.z = _pos.z;
      o.life = 0.4; o.drag = 4;
      o.s0 = 12 * S; o.s1 = 60 * S;
      o.r0 = 1.0; o.g0 = 1.3; o.b0 = 1.8;
      o.r1 = 0.06; o.g1 = 0.1; o.b1 = 0.18; o.mix = 6;
      o.alpha = 0.75; o.fadeIn = 0.01; o.fadeOut = 1.8; o.grow = 0.5;
      Fx3D.glow.spawn(o);
      makeBasis(_dir);
      for (let i = 0; i < 30; i++) {
        coneDir(_d, _dir, 0.5, 0.18);
        const v = (180 + fxRandom.next() * 480) * S;
        _v.set(_d.x * v + vx, _d.y * v + vy, _d.z * v);
        Fx3D.spark.spawn(_pos, _v, 0.35 + fxRandom.next() * 0.7, 0.9 + fxRandom.next() * 0.8, (4 + fxRandom.next() * 9) * S,
          [4.2, 2.8, 1.4], 0.35, 0.08);
      }
    }
    if (strength <= 0.01) return false;

    // Strumień w tunelu (od wyrwy do wylotu) + jęzor za wylotem.
    const g = 0.4 + 1.0 * strength;
    if (tunnel > 4) {
      _pos.set(_w.x, -_w.y, fz);
      Fx3D.plume.spawn(_pos, _dir, 0.08, tunnel * 0.9, tunnel, (3 + 4 * strength) * S, (4 + 6 * strength) * S,
        [0.45 * g, 0.62 * g, 0.9 * g], 0.6);
    }
    _pos.set(_w2.x, -_w2.y, fz);
    const jetLen = (60 + 170 * strength) * S;
    const jetW = (6 + 12 * strength) * S;
    Fx3D.plume.spawn(_pos, _dir, 0.09, jetLen * 0.55, jetLen, jetW * 0.6, jetW, [0.62 * g, 0.78 * g, 1.0 * g], 0.9);

    // Rozprężenie za wylotem: szybkie cząstki w wąskim stożku; bez dymu —
    // gasną zamiast się kłębić.
    makeBasis(_dir);
    const rate = 170 * strength;
    bridge.fxAcc = (bridge.fxAcc || 0) + rate * dt;
    let count = Math.floor(bridge.fxAcc);
    bridge.fxAcc -= count;
    if (count > 14) count = 14;
    for (let i = 0; i < count; i++) {
      coneDir(_d, _dir, 0.18 + 0.2 * (1 - strength), 0.2);
      const v = (340 + fxRandom.next() * 420) * S * (0.45 + 0.55 * strength);
      const o = sp();
      o.x = _pos.x + _d.x * fxRandom.next() * 10 * S;
      o.y = _pos.y + _d.y * fxRandom.next() * 10 * S;
      o.z = _pos.z;
      o.vx = _d.x * v + vx; o.vy = _d.y * v + vy; o.vz = 0;
      o.life = 0.5 + fxRandom.next() * 0.5; o.drag = 1.5;
      o.s0 = (5 + fxRandom.next() * 5) * S; o.s1 = (34 + fxRandom.next() * 40) * S;
      o.rot = fxRandom.next() * 6.283; o.vrot = (fxRandom.next() - 0.5) * 1.5;
      o.r0 = 0.7; o.g0 = 0.8; o.b0 = 0.95;
      o.r1 = 0.1; o.g1 = 0.13; o.b1 = 0.2; o.mix = 2.4;
      o.alpha = 0.36 + 0.34 * strength; o.fadeIn = 0.02; o.fadeOut = 1.35; o.grow = 0.55;
      Fx3D.vapor.spawn(o);
    }
    // Kryształki lodu — pojedyncze, szybko gasnące punkty w strumieniu.
    const glints = fxRandom.next() < strength ? 2 : (fxRandom.next() < strength ? 1 : 0);
    for (let i = 0; i < glints; i++) {
      coneDir(_d, _dir, 0.3, 0.2);
      const v = (280 + fxRandom.next() * 360) * S;
      const o = sp();
      o.x = _pos.x; o.y = _pos.y; o.z = _pos.z + 0.5;
      o.vx = _d.x * v + vx; o.vy = _d.y * v + vy; o.vz = 0;
      o.life = 0.25 + fxRandom.next() * 0.35; o.drag = 1.1;
      o.s0 = 1.3 * S; o.s1 = 0.6 * S;
      o.r0 = 2.2; o.g0 = 2.5; o.b0 = 3.0;
      o.r1 = 0.4; o.g1 = 0.5; o.b1 = 0.7; o.mix = 5;
      o.alpha = 0.9; o.fadeIn = 0.01; o.fadeOut = 1.5; o.grow = 1;
      Fx3D.glow.spawn(o);
    }
    return true;
  },

  dispose() {
    if (this.mesh && this.scene) this.scene.remove(this.mesh);
    this.geometry?.dispose?.();
    this.material?.dispose?.();
    this.mesh = null;
    this.geometry = null;
    this.material = null;
    this.params = null;
    this.colors = null;
    this.scene = null;
    this.count = 0;
  }
};

if (typeof window !== 'undefined') window.__bridgeFxTune = BRIDGE_FX_TUNE;
