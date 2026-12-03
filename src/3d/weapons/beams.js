// src/3d/weapons/beams.js
//
// Wiązki laserowe (port `dema/bronie-webgpu/beams.js`, zadanie 17) — JEDEN draw call na
// wszystkie wiązki w kadrze: kwad wzdłuż wiązki, kształt w shaderze.
//   CONT  — wiązka ciągła: białe jądro (stała szerokość w px), ciało w barwie broni płynące
//           szumem (plazma w kanale), pakiety energii biegnące do celu, rozbłysk przy soczewce.
//   PULSE — impuls: front biegnie od emitera do celu (~42 000 j/s), potem zwężenie i zgaśnięcie.
//   PD    — laser obrony punktowej: cienki, szybki impuls.
//   RAY   — promień śmierci (2026-10-19, src/game/deathRay.js): gruba wiązka HDR — biało-gorące jądro, ciało w barwie
//           broni płynące szumem, pierścienie energii biegnące do celu, szeroka poświata, rozbłysk czoła (gdy rośnie)
//           i soczewka emitera; świadomie ponad progiem bloomu całym ciałem (superbroń).
// Pasma HDR jak w grze: ponad progiem bloomu tylko cienkie jądro i krótkie rozbłyski, ciało
// ≤ ~1 (poza RAY). W grze końce wiązek liczy fasada (weaponFx.js) co klatkę — z nośnikiem strzelca,
// względem początku pul przy kamerze; bufor to lista wiązek TEJ klatki (zero alokacji). Wysokość wiązki
// nad płaszczyzną gry: BEAM_LAYER_Z + z (z z `addRgb`: początek — wylot lufy modelu, koniec — trafienie / obraz rakiety PD /
// promień w warstwach bitwy w głębi; z góry zwykłe wiązki 0). Kamera pochylona: oś wiązki to odcinek 3D (z0 → z1), szerokość
// prostopadła do niej i do promienia widoku (streakAcross — pozioma wiązka nie jest już o 23% węższa), wierzchołki
// przesunięte o tiltLayerShift(BEAM_LAYER_Z) — obraz na wysokości z0 … z1, głębia bez zmian. Z góry piksele jak dawniej.

import * as THREE from 'three/webgpu';
import {
  Fn, float, uint, vec2, vec3, vec4, uniform, attributeArray, instanceIndex, positionGeometry,
  varyingProperty, texture, If, mix, clamp, smoothstep, exp, sin, max, length, pow, modelViewMatrix
} from 'three/tsl';
import { additiveMaterial } from './gpuFx.js';
import { streakAcross, tiltLayerShift, billboard3DUniforms } from '../tsl/billboard3D.js';
import { liveRangeAttribute, markRange } from './liveRange.js';

export const BEAM = Object.freeze({ CONT: 0, PULSE: 1, PD: 2, RAY: 3 });
/** Z warstwy wiązek (kolejność głębi z dema): wierzchołek na BEAM_LAYER_Z + z obrazu. */
export const BEAM_LAYER_Z = 16;
/** Wiązek w jednym draw callu na klatkę (PD w bitwie: setki równocześnie). */
export const BEAM_MAX = 1024;
/** Prędkość frontu impulsu [j/s] (demo). */
export const PULSE_SPEED = 42000;
const FLOATS = 16;
const sq = (x) => x.mul(x);

export class BeamSystem {
  /**
   * @param {object} o
   * @param {THREE.Texture} o.noise
   * @param {import('../fx/gpuPoolOrigin.js').FxPoolOrigin} o.origin
   */
  constructor({ noise, origin, renderOrder = 52 }) {
    this.noise = noise;
    this.origin = origin;
    this.renderOrder = renderOrder;
    this.node = attributeArray(BEAM_MAX * 4, 'vec4').setName('wfxBeams');
    this.data = this.node.value.array;
    liveRangeAttribute(this.node.value);
    this.U = { zoom: uniform(1).setName('wfxBeamZoom') };
    this.count = 0;
    this.dropped = 0;
    this.mesh = null;
  }

  build(scene) {
    if (this.mesh) return this;
    const U = this.U;
    const Q = this.node;
    const noise = this.noise;
    const T = this.origin.timeFx;
    const vL = varyingProperty('vec4', 'vWfxBmL');   // wzdłuż, w poprzek, długość, szerokość
    const vA = varyingProperty('vec4', 'vWfxBmA');   // barwa ciała, moc
    const vB = varyingProperty('vec4', 'vWfxBmB');   // styl, ziarno, wiek, szer. jądra [j.]
    const vC = varyingProperty('vec2', 'vWfxBmC');   // RAY: rozbłysk czoła, soczewka emitera (inne style: nieczytane)
    const mat = additiveMaterial('wfxBeams');
    mat.positionNode = Fn(() => {
      const i = instanceIndex.mul(uint(4)).toVar();
      const A = Q.element(i).toVar();
      const B = Q.element(i.add(uint(1))).toVar();
      const C = Q.element(i.add(uint(2))).toVar();
      const D = Q.element(i.add(uint(3))).toVar();
      const ab = A.zw.sub(A.xy).toVar();
      const len = max(length(ab), 1e-3).toVar();
      const dir = ab.div(len);
      const perp = vec2(dir.y.negate(), dir.x);
      const W = B.w;
      const g = positionGeometry.xy;
      // Px na jednostkę: ortho — zoom kadru (dawny wzór, bit w bit); kamera perspektywy (kamery 3D, widok zza myśliwca) —
      // z głębokości końca wiązki, przy którym leży wierzchołek (głębia wzdłuż odcinka jest liniowa — próg 3 px i jądro
      // 1,2 px trzymają się w px na całej długości). Zoom gry w kamerze zza maszyny robił z wiązki pas szeroki na ~30 j.
      const BU = billboard3DUniforms;
      const v0 = modelViewMatrix.mul(vec4(A.xy, D.w.add(BEAM_LAYER_Z), 1.0)).z;
      const v1 = modelViewMatrix.mul(vec4(A.zw, B.z.add(BEAM_LAYER_Z), 1.0)).z;
      const pf = mix(BU.uFocalPx.div(v0.negate().max(1.0)), BU.uFocalPx.div(v1.negate().max(1.0)), g.x.add(0.5));
      const pxu = mix(U.zoom, pf, BU.uPersp).toVar();
      const halo = W.mul(2.4).add(float(3.0).div(pxu)).toVar();
      const along = mix(halo.negate(), len.add(halo), g.x.add(0.5));
      const across = g.y.mul(2.0).mul(halo);
      vL.assign(vec4(along, across, len, W));
      vA.assign(C);
      // jądro: ≥ 1,2 px, rośnie z szerokością wiązki
      vB.assign(vec4(D.x, D.y, D.z, max(W.mul(0.16), float(1.2).div(pxu))));
      vC.assign(B.xy);
      // Oś wiązki = odcinek 3D od (A.xy, z0 = D.w) do (A.zw, z1 = B.z): punkt `along` (droga w płaszczyźnie) leży na nim
      // — także poza końcami (zapas `halo`: przedłużenie wzdłuż osi 3D, ułamek ograniczony dla wiązek krótszych niż zapas).
      // Z góry z zmienia tylko głębię (bez testu głębi), xy jak dawniej.
      const dz = B.z.sub(D.w).toVar();
      const zz = mix(D.w, B.z, clamp(along.div(len), -0.5, 1.5));
      // szerokość: z góry prostopadła w płaszczyźnie (perp, dawny wynik), przy pochyleniu / w kamerach 3D — do osi 3D i widoku
      const l3 = max(length(vec3(ab, dz)), 1e-3);
      const acr = streakAcross(vec3(ab, dz).div(l3), perp);
      return vec3(A.xy.add(dir.mul(along)), zz.add(BEAM_LAYER_Z)).add(acr.mul(across)).add(tiltLayerShift(BEAM_LAYER_Z));
    })();
    // 1, gdy front jeszcze nie doszedł do celu
    const step1 = (front, len) => smoothstep(len.add(1.0), len.sub(1.0), front);
    mat.fragmentNode = Fn(() => {
      const along = vL.x;
      const across = vL.y;
      const len = vL.z;
      const W = max(vL.w, 1e-3);
      const style = vB.x;
      const seed = vB.y;
      const age = vB.z;
      const coreW = max(vB.w, 1e-3);
      const col = vA.xyz;
      const power = vA.w;
      const t = T;
      const inside = clamp(along, 0.0, len);
      const d = length(vec2(along.sub(inside), across)).toVar();
      // końce: miękkie wejście przy soczewce, domknięcie przy celu
      const endFade = smoothstep(0.0, W.mul(0.6), len.sub(along).add(W.mul(0.3)))
        .mul(smoothstep(W.negate().mul(0.8), W.mul(0.4), along));
      const out = vec3(0.0).toVar();
      If(style.lessThan(0.5), () => {
        // CONT: płynąca plazma, pakiety energii
        const flowU = along.div(W.mul(9.0)).sub(t.mul(3.2));
        const n1 = texture(noise, vec2(flowU, across.div(W).mul(0.35).add(seed))).r;
        const n2 = texture(noise, vec2(flowU.mul(2.3).sub(t.mul(1.7)), across.div(W).mul(0.7).sub(seed))).b;
        const flow = n1.mul(0.65).add(n2.mul(0.35));
        const core = exp(sq(d.div(coreW)).negate());
        const body = exp(sq(d.div(W.mul(0.5))).negate()).mul(flow.mul(0.8).add(0.45));
        const sheath = exp(sq(d.div(W.mul(1.25))).negate()).mul(0.22).mul(n2.mul(0.5).add(0.6));
        const packet = pow(sin(along.div(W.mul(5.0)).sub(t.mul(55.0))).mul(0.5).add(0.5), 10.0).mul(exp(sq(d.div(W.mul(0.35))).negate())).mul(0.55);
        const lens = exp(sq(length(vec2(along, across)).div(W.mul(1.4))).negate()).mul(1.6);
        out.assign(vec3(1.0, 1.0, 1.0).mul(core.mul(4.5)).add(col.mul(body.add(sheath).add(packet))).add(col.add(0.6).mul(lens)));
      }).ElseIf(style.lessThan(1.5), () => {
        // PULSE: front impulsu, potem zwężenie i zgaśnięcie
        const front = age.mul(PULSE_SPEED);
        const reached = smoothstep(front, front.sub(W.mul(6.0)), along);
        const head = exp(sq(along.sub(front).div(W.mul(2.0))).negate()).mul(step1(front, len));
        const n = texture(noise, vec2(along.div(W.mul(7.0)).sub(t.mul(5.0)), across.div(W).mul(0.4).add(seed))).r;
        const core = exp(sq(d.div(coreW)).negate());
        const body = exp(sq(d.div(W.mul(0.45))).negate()).mul(n.mul(0.6).add(0.6));
        const sheath = exp(sq(d.div(W.mul(1.1))).negate()).mul(0.2);
        out.assign(vec3(1.0).mul(core.mul(5.0)).add(col.mul(body.add(sheath))).mul(reached).add(col.add(0.8).mul(head.mul(2.0))));
      }).ElseIf(style.lessThan(2.5), () => {
        // PD: cienki impuls
        const core = exp(sq(d.div(coreW.mul(0.8))).negate());
        const body = exp(sq(d.div(W.mul(0.6))).negate()).mul(0.7);
        out.assign(vec3(1.0).mul(core.mul(4.0)).add(col.mul(body)));
      }).Else(() => {
        // RAY: promień śmierci — jądro, ciało z płynącą plazmą, pierścienie energii, poświata, czoło i soczewka
        const flowU = along.div(W.mul(6.0)).sub(t.mul(4.5));
        const n1 = texture(noise, vec2(flowU, across.div(W).mul(0.45).add(seed))).r;
        const n2 = texture(noise, vec2(flowU.mul(2.7).sub(t.mul(2.3)), across.div(W).mul(0.9).sub(seed))).g;
        const flow = n1.mul(0.6).add(n2.mul(0.4));
        // Pasma HDR (próg bloomu ~0,9): wąskie jądro wyraźnie ponad progiem (biel), środek ciała przy progu, ciało
        // i poświata pod nim — szeroka jasna wiązka bez zalewania kadru bloomem (pomiar: scripts/webgpu/promien-gra.mjs).
        const core = exp(sq(d.div(max(W.mul(0.16), coreW))).negate());
        const inner = exp(sq(d.div(W.mul(0.3))).negate());
        const body = exp(sq(d.div(W.mul(0.5))).negate()).mul(flow.mul(0.7).add(0.5));
        const sheath = exp(sq(d.div(W.mul(1.0))).negate()).mul(n2.mul(0.45).add(0.65));
        // pierścienie energii biegnące od emitera do celu (sin·0,5 + 0,5 ≥ 0 — bez ujemnej podstawy potęgi)
        const ring = pow(sin(along.div(W.mul(1.9)).sub(t.mul(42.0)).add(seed.mul(7.0))).mul(0.5).add(0.5), 8.0)
          .mul(exp(sq(d.div(W.mul(0.45))).negate()));
        // czoło (gdy wiązka rośnie) i soczewka emitera — plamy okrągłe, nie pas przez całą szerokość kwadu
        const head = exp(sq(len.sub(along).div(W.mul(0.9))).negate()).mul(exp(sq(across.div(W.mul(0.8))).negate())).mul(vC.x);
        const lens = exp(sq(length(vec2(along, across)).div(W.mul(1.1))).negate()).mul(vC.y);
        out.assign(vec3(1.0).mul(core.mul(3.0))
          .add(col.mul(0.55).add(0.25).mul(inner))
          .add(col.mul(body.mul(0.55).add(sheath.mul(0.07)).add(ring.mul(0.5))))
          .add(col.add(1.0).mul(head.mul(1.6).add(lens.mul(1.2)))));
      });
      const c = max(out.mul(power).mul(endFade), vec3(0.0)).toVar();
      return vec4(c, max(c.x, max(c.y, c.z)));
    })();
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = this.renderOrder;
    this.mesh.name = 'wfxBeams';
    this.mesh.count = 2;
    this.mesh.visible = false;
    if (scene) scene.add(this.mesh);
    return this;
  }

  begin() { this.count = 0; }

  /**
   * Wiązka na tę klatkę: końce w układzie LOKALNYM (scena − początek pul), styl, szerokość
   * [j.], barwa HDR (tablica [r, g, b] albo liczby przez addRgb), moc 0..1, ziarno, wiek [s].
   */
  add(x0, y0, x1, y1, style, width, col, power, seed = 0, age = 0) {
    return this.addRgb(x0, y0, x1, y1, style, width, col[0], col[1], col[2], power, seed, age);
  }

  /**
   * z / z1 — wysokość początku i końca nad płaszczyzną gry [j.] (16 + z, liniowo wzdłuż wiązki); head / lens — RAY:
   * rozbłysk czoła i soczewka emitera 0..1 (inne style ich nie czytają).
   */
  addRgb(x0, y0, x1, y1, style, width, r, g, b, power, seed = 0, age = 0, z = 0, head = 1, lens = 1, z1 = z) {
    if (this.count >= BEAM_MAX) { this.dropped++; return false; }
    const o = this.count++ * FLOATS;
    const D = this.data;
    D[o] = x0; D[o + 1] = y0; D[o + 2] = x1; D[o + 3] = y1;
    D[o + 4] = head; D[o + 5] = lens; D[o + 6] = z1; D[o + 7] = width;
    D[o + 8] = r; D[o + 9] = g; D[o + 10] = b; D[o + 11] = power;
    D[o + 12] = style; D[o + 13] = seed; D[o + 14] = age; D[o + 15] = z;
    return true;
  }

  commit(zoom, originX, originY) {
    this.U.zoom.value = Math.max(1e-4, zoom);
    const mesh = this.mesh;
    if (!mesh) return;
    const n = this.count;
    if (n === 1) {
      // druga instancja z zerową mocą (liczba instancji 1 ↔ > 1 zmienia klucz programu)
      const D = this.data;
      for (let k = FLOATS; k < FLOATS * 2; k++) D[k] = 0;
    }
    if (n > 0) markRange(this.node.value, 0, Math.max(2, n) * FLOATS);
    mesh.count = Math.max(2, n);
    mesh.visible = n > 0;
    if (n > 0) {
      mesh.position.set(originX, originY, 0);
      mesh.updateMatrixWorld(true);
    }
  }
}
