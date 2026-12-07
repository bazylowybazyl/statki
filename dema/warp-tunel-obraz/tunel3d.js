// dema/warp-tunel-obraz/tunel3d.js
//
// Tunel w Core3D: siatki z tunelTSL.js w scenie (pass gry, warstwa 0), rozgrzewka w rejestrze Core3D.warmup, praca klatki
// w kroku Core3D.addFxStep (poza i uniformy z rekordu klatki strony, `updateMatrixWorld()` w kroku — Core3D liczy macierze
// sceny przed krokami efektów), światła tunelu na kadłubie przez siatkę świateł efektów, fala przylotu jako sama refrakcja
// (Core3D.fxDistortion().shock). Łuki nad statkiem: pierścień slotów na CPU (współrzędna tunelu, losowanie fxRandom).
//
// Rekord klatki (`setFrame`) pisze strona (scena.js) przed Core3D.render(): wszystko w pozie RENDERU statku (ta sama co
// model), czas z Core3D.frameNowMs().

import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { Core3D } from '../../src/3d/core3d.js';
import { fxRandom } from '../../src/3d/fx/fxRandom.js';
import {
  ARC_CAP, createTunelUniforms, createArcData, createTroughGeometry, createTroughMaterial, createVeilGeometry,
  createVeilMaterial, createArcGeometry, createArcMaterial, createFlashGeometry, createFlashMaterial
} from './tunelTSL.js';
import { osG } from './tunelOs.js';

/** Nowy rekord klatki (pola pisze strona co klatkę). */
export function createTunelFrame() {
  return {
    on: false,
    x: 0, y: 0, dirX: 1, dirY: 0, hullLen: 1700,
    time: 0,
    // kadr
    tilt: 0, jPerPx: 7, frameLen: 20000, halfAcross: 10000,
    // ruch
    flow: 0, bendPhase: 0, amp: 0, mode: 0, wP: 1, wS: 0, near: 1500, far: 10000,
    // okno
    winOpen: 0, winU: 0, winHalf: 1000, winSoft: 1000,
    // fazy
    presEdge: -1e7, presSoft: 1500, wallAlpha: 1, veilAlpha: 1,
    rimU: -1e7, rimW: 900, rimK: 0,
    tearOn: 0, tearFront: 1e7, tearAge: 0, tearSpeed: 30000,
    flashK: 0, flashR: 600, flashU: 900, flashZ: 120,
    shockOn: false, shockR: 0, shockW: 0, shockPx: 0,
    lightK: 0,
    flashEvent: false
  };
}

const ARC_SPACING = 10500;
const rnd = () => fxRandom.next();
/** Średnia wysokość koryta [j.] — przesunięcie w bok, żeby w kadrze pochylonej kamery koryto leżało symetrycznie wokół statku. */
const TROUGH_MID_Z = 520;

export class Tunel3D {
  constructor() {
    this.u = createTunelUniforms();
    this.arcs = createArcData();
    this.veilU = uniform(new THREE.Vector4(60000, 60000, -700, Math.tan(40 * Math.PI / 180)));
    this.group = new THREE.Group();
    this.group.name = 'Tunel (demo)';
    const mk = (geo, mat, order, name) => {
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      m.frustumCulled = false;
      m.renderOrder = order;
      m.layers.set(0);
      this.group.add(m);
      return m;
    };
    this.veil = mk(createVeilGeometry(), createVeilMaterial(this.u, this.veilU), -8, 'tunel: zasłona');
    this.trough = mk(createTroughGeometry(), createTroughMaterial(this.u), 2, 'tunel: koryto');
    this.arc = mk(createArcGeometry(), createArcMaterial(this.u, this.arcs), 6, 'tunel: łuki');
    this.flash = mk(createFlashGeometry(), createFlashMaterial(this.u), 9, 'tunel: błysk');
    this.meshes = [this.veil, this.trough, this.arc, this.flash];
    this.group.visible = false;
    this.fr = createTunelFrame();
    // łuki: współrzędna tunelu i parametry per slot (CPU)
    this.arcS = new Float64Array(ARC_CAP);
    this.arcP = new Float32Array(ARC_CAP * 8);
    this.arcSeeded = false;
    this.step = null;
    this.stats = { frames: 0, arcsVisible: 0 };
  }

  /** Do sceny Core3D, wpis rozgrzewki i krok efektów. */
  attach(scene = Core3D.scene) {
    scene.add(this.group);
    Core3D.warmup.add({ name: 'tunel wg obrazów (demo)', objects: () => this.meshes, phase: 'loading' });
    this.step = Core3D.addFxStep({
      name: 'tunel wg obrazów (demo)',
      spawn: (ctx) => this._spawn(ctx),
      update: (ctx) => this._update(ctx)
    });
    return this;
  }

  setFrame(fr) { this.fr = fr; }

  /** Nowy skok: łuki od nowa (losowanie fxRandom). */
  reseedArcs(phase) {
    for (let k = 0; k < ARC_CAP; k++) {
      this.arcS[k] = phase - 2.2 * ARC_SPACING * ARC_CAP * 0.5 + k * ARC_SPACING * (0.75 + 0.5 * fxRandom.next());
      this._arcParams(k);
    }
    this.arcSeeded = true;
  }

  _arcParams(k) {
    const p = this.arcP;
    const o = k * 8;
    const r = rnd;
    p[o] = 0.8 + 0.45 * r();                 // skala wysokości
    p[o + 1] = 0.75 + 0.55 * r();            // pochylenie wstecz (łuk wygięty w kadrze w każdym kierunku kursu)
    p[o + 2] = 0.22 + 0.5 * r();             // jasność
    const broken = r();
    p[o + 3] = broken < 0.18 ? 0.3 + 0.25 * r() : 0.02 + 0.1 * r();   // t0
    p[o + 4] = broken > 0.82 ? 0.45 + 0.25 * r() : 0.88 + 0.1 * r();  // t1
    p[o + 5] = 1.1 + 0.9 * r();              // szerokość [px]
    p[o + 6] = r();                          // ziarno
  }

  _spawn(ctx) {
    const fr = this.fr;
    if (!fr || !fr.on) return;
    const lights = ctx.lights;
    // światło tunelu na kadłubie: niebieska poświata z brzegów po obu burtach i spod dna
    if (fr.lightK > 0.01 && lights) {
      const lx = -fr.dirY;
      const ly = fr.dirX;
      const k = fr.lightK;
      const side = 2600;
      lights.point(fr.x + lx * side, fr.y + ly * side, 0.2, 0.45, 1.0, 2.4 * k, 6200, 700);
      lights.point(fr.x - lx * side, fr.y - ly * side, 0.2, 0.45, 1.0, 2.4 * k, 6200, 700);
      lights.point(fr.x - fr.dirX * fr.hullLen * 0.3, fr.y - fr.dirY * fr.hullLen * 0.3, 0.15, 0.35, 1.0, 1.4 * k, 3200, -380);
    }
    if (fr.flashEvent && lights) {
      const bx = fr.x + fr.dirX * fr.flashU;
      const by = fr.y + fr.dirY * fr.flashU;
      lights.flash(bx, by, 0.6, 0.8, 1.0, 16, 3600, 0.32, 2, 0, 220);
      fr.flashEvent = false;
    }
  }

  _update(ctx) {
    const fr = this.fr;
    this.stats.frames++;
    if (!fr || !fr.on) {
      if (this.group.visible) this.group.visible = false;
      return;
    }
    if (!this.group.visible) this.group.visible = true;
    const u = this.u;
    // poza: statek (render) — duży offset w position, dane względem niego
    this.group.position.set(fr.x, -fr.y, 0);
    this.group.updateMatrixWorld(true);
    const dsx = fr.dirX;
    const dsy = -fr.dirY;
    u.dir.value.set(dsx, dsy);
    const cosT = Math.cos(fr.tilt);
    const sinT = Math.sin(fr.tilt);
    // zasięg siatki: kadr wzdłuż kursu i w poprzek + zakręty + zapas na wysokość brzegów w kadrze
    u.len.value = fr.frameLen * 0.5 + 9000;
    u.outer.value = 7200;
    // przesunięcie w bok: punkt na średniej wysokości koryta leży w kadrze nad statkiem (tylko w poprzek kursu — fronty
    // i okno wzdłuż kursu bez zmian); z góry 0
    const latShift = -TROUGH_MID_Z * Math.tan(fr.tilt) * dsx;
    u.bend.value.set(fr.amp, fr.bendPhase, osG(fr.bendPhase), latShift);
    u.mode.value.set(fr.wP, fr.wS);
    u.straight.value.set(fr.near, fr.far);
    u.flow.value = fr.flow;
    u.time.value = fr.time;
    u.win.value.set(fr.winOpen, fr.winU, fr.winHalf, fr.winSoft);
    u.pres.value.set(fr.presEdge, fr.presSoft, fr.wallAlpha, fr.veilAlpha);
    u.rim.value.set(fr.rimU, fr.rimW, fr.rimK, 0);
    u.tear.value.set(fr.tearFront, fr.tearAge, fr.tearOn, fr.tearSpeed);
    u.view.value.set(cosT, sinT, fr.jPerPx, fr.hullLen * 0.5);
    u.flash.value.set(fr.flashK, fr.flashR, fr.flashU, fr.flashZ);
    // zasłona: kwad pod dnem, pokrywa kadr z zapasem na pochylenie
    const reach = fr.frameLen + fr.halfAcross * 2 + 30000;
    this.veilU.value.set(reach, reach, -700, Math.tan(fr.tilt));
    this.flash.visible = fr.flashK > 0.002;
    this._updateArcs(fr);
    // fala przylotu: sama refrakcja, jeden pierścień wokół statku
    if (fr.shockOn) {
      const d = Core3D.fxDistortion();
      if (d) d.shock(fr.x, fr.y, fr.shockR, fr.shockW, fr.shockPx, 0.3, 0);
    }
  }

  _updateArcs(fr) {
    if (!this.arcSeeded) this.reseedArcs(fr.bendPhase);
    const A = this.arcs.A.array;
    const B = this.arcs.B.array;
    const len = this.u.len.value;
    const phase = fr.bendPhase;
    let maxS = -Infinity;
    for (let k = 0; k < ARC_CAP; k++) if (this.arcS[k] > maxS) maxS = this.arcS[k];
    let vis = 0;
    for (let k = 0; k < ARC_CAP; k++) {
      let U = this.arcS[k] - phase;
      if (U < -len - 6000) {
        // za rufą poza siatką — nowy łuk przed dziobem
        maxS += ARC_SPACING * (0.7 + 0.6 * fxRandom.next());
        this.arcS[k] = maxS;
        this._arcParams(k);
        U = this.arcS[k] - phase;
      }
      const o = k * 8;
      const p = this.arcP;
      const inside = Math.abs(U) < len - 1500 ? 1 : 0;
      if (inside) vis++;
      A[k].set(U, p[o], p[o + 1], p[o + 2] * inside);
      B[k].set(p[o + 3], p[o + 4], p[o + 5], p[o + 6]);
    }
    this.stats.arcsVisible = vis;
  }
}
