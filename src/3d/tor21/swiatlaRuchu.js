// ŚWIATŁA RUCHU NA TORZE: reflektory, tylne lampy i bursztynowe błyski statków na platformach, jeden rysunek na wszystkie. Miejsca liczy
// `rozklad21.js` (`lampyStatku`). Lampa to krążek zwrócony do kamery z jasnym środkiem, poświatą i poziomą kreską. Na ekranie nie maleje poniżej
// kilku pikseli, a od pewnej odległości blednie zamiast znikać, więc sznur z naprzeciwka widać jako rząd białych świateł na długo przed
// mijanką, a statki z przodu jako czerwone punkty: jak nocą na autostradzie.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cameraProjectionMatrix, exp, float, length, max, min, modelViewMatrix, positionGeometry, select, smoothstep, varyingProperty, vec3, vec4 } from 'three/tsl';
import { zbierzZakres } from '../zakresyWysylki.js';

/** `pol` — pół krążka w promieniach lampy, `px` — najmniejszy promień lampy [ułamek wysokości kadru], `gasnie` — od jakiej odległości blednie [m]. */
export const LAMPY_RUCHU = Object.freeze({ pol: 9, px: .0013, gasnie: 52000, koniec: 95000, moc: 9, daleko: 3, duza: 20 });      // lampy prowadzące (promień ponad `duza`) widać `daleko` razy dalej

export function utworzSwiatlaRuchu(LAMPY) {
  const T = LAMPY_RUCHU, g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(LAMPY.d, 8, 1);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('lampaA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('lampaB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const mat = new THREE.MeshBasicNodeMaterial(); mat.name = 'Tor TN / światła ruchu';
  const vB = varyingProperty('vec4', 'vLampaB'), vU = varyingProperty('vec3', 'vLampaU');
  mat.vertexNode = Fn(() => {
    const A = attribute('lampaA', 'vec4'), B = attribute('lampaB', 'vec4'), sr = modelViewMatrix.mul(vec4(A.xyz, 1)).toVar(), d = max(sr.z.negate(), 1).toVar(), naEkran = d.mul(2).div(cameraProjectionMatrix.element(1).element(1)).toVar();
    // mała lampa z daleka: krążek ma stały rozmiar na ekranie, a jasność maleje wolniej niż jej pole, żeby sznur był widoczny
    const naj = naEkran.mul(T.px).toVar(), r = max(A.w, naj).toVar(), blednie = min(A.w.div(naj), 1).toVar(), zas = d.div(select(A.w.greaterThan(T.duza), float(T.daleko), float(1))), moc = B.w.mul(blednie.mul(.62).add(.38)).mul(smoothstep(T.gasnie, T.koniec, zas).oneMinus());
    vB.assign(vec4(B.rgb, moc)); vU.assign(vec3(positionGeometry.xy.mul(T.pol), smoothstep(7000, 1500, d)));
    sr.xy.addAssign(positionGeometry.xy.mul(r.mul(T.pol))); sr.z.addAssign(40);      // przed własną burtą
    return cameraProjectionMatrix.mul(sr);
  })();
  mat.colorNode = Fn(() => {
    const p = vU.xy, l = length(p).toVar(), jadro = exp(l.mul(l).mul(-1.15)), poswiata = float(.052).div(l.mul(l).mul(.35).add(1)).mul(smoothstep(T.pol, T.pol * .35, l)), kreska = exp(abs(p.y).mul(-3.4)).mul(exp(abs(p.x).mul(-.62))).mul(.20).mul(smoothstep(T.pol, T.pol * .5, abs(p.x)));
    const biel = vec3(1, 1, 1).mul(jadro.mul(.55)), k = vB.rgb.mul(jadro.add(poswiata).add(kreska)).add(biel.mul(vB.r.mul(.6).add(.2)));
    return vec4(k.mul(vB.w).mul(T.moc), 1);
  })();
  // dokłada światło, alfy celu nie rusza (znaczniki Słońca, reguła `slonce-gry`)
  Object.assign(mat, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor, premultipliedAlpha: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false, map: null, alphaMap: null });
  const siatka = new THREE.Mesh(g, mat); siatka.name = 'RingStocznia:tor:światła ruchu'; siatka.frustumCulled = false; siatka.matrixAutoUpdate = false; siatka.visible = false; siatka.renderOrder = 2;
  return { siatka,
    /** Klatka: początek grupy lamp w układzie rodzica; lampy są już w `LAMPY`. */
    klatka(x, y) { const n = LAMPY.ile; siatka.visible = n > 0; g.instanceCount = n; if (!n) return; siatka.position.set(x, y, 0); siatka.updateMatrix(); if (siatka.parent) siatka.updateMatrixWorld(); zbierzZakres(b, 0, n * 8); },
    dispose() { g.dispose(); mat.dispose(); } };
}
