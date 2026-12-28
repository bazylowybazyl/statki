// FALA NA TARCZY RINGU: samo załamanie obrazu (warstwa DIST), bez barwy i poświaty. Krąg leży w płaszczyźnie błony w miejscu przelotu: najpierw obejmuje
// kadłub, potem rozchodzi się i gaśnie. Jeden materiał na całą pulę, bez rysunków, gdy nic nie przelatuje.
import * as THREE from 'three/webgpu';
import { Fn, exp, float, length, max, modelViewMatrix, positionGeometry, sin, smoothstep, uniform, varyingProperty, vec2, vec4 } from 'three/tsl';
import { FX_DISTORT_LAYER } from '../fx/fxFrame.js';

/** `zasieg` — promień kręgu [m], `czas` [s], `px` — największe przesunięcie obrazu przy 1080 wierszach, `blisko` — odległość oka [m], od której fala słabnie. */
export const FALA_TARCZY = Object.freeze({ ile: 5, zasieg: 9000, czas: 3.4, bieg: 6200, dlugosc: 820, px: 20, blisko: 6500 });
const uObiektu = (klucz) => uniform(0).onObjectUpdate(({ object }) => object.userData[klucz]);

function material() {
  const uFront = uObiektu('front'), uSila = uObiektu('sila'), uKadlub = uObiektu('kadlub'), uStyk = uObiektu('styk'), vP = varyingProperty('vec2', 'vTarczaP'), vK = varyingProperty('vec2', 'vTarczaK'), m = new THREE.NodeMaterial(), F = FALA_TARCZY;
  Object.assign(m, { name: 'Tarcza ringu: fala (DIST)', transparent: true, depthWrite: false, depthTest: false, lights: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, premultipliedAlpha: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  m.positionNode = Fn(() => { vP.assign(positionGeometry.xy.mul(F.zasieg)); vK.assign(modelViewMatrix.mul(vec4(positionGeometry.xy, 0, 0)).xy); return positionGeometry; })();
  m.fragmentNode = Fn(() => {
    const r = length(vP).toVar(), za = uFront.sub(r).toVar(), grzbiety = sin(za.mul(2 * Math.PI / F.dlugosc)).mul(smoothstep(0, 260, za)).mul(exp(max(za, 0).mul(-1 / 1500))), q = r.sub(uKadlub).div(uKadlub.mul(.45).add(60)).toVar(), styk = exp(q.mul(q).negate()).mul(uStyk), brzeg = smoothstep(F.zasieg, F.zasieg * .72, r);
    const k = vec2(vK).toVar(); return vec4(k.div(max(length(k), 1e-4)).mul(grzbiety.add(styk)).mul(uSila).mul(brzeg), 0, 0).mul(float(1));
  })();
  return m;
}

export function utworzFaleTarczy() {
  const F = FALA_TARCZY, g = new THREE.RingGeometry(.004, 1, 72, 6), mat = material(), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), N = new THREE.Vector3(), siatki = [], fale = Array.from({ length: F.ile }, () => ({ wiek: 1e9, promien: 1 })); let nastepna = 0, czynne = 0;
  for (let i = 0; i < F.ile; i++) { const m = new THREE.Mesh(g, mat); m.name = 'Tarcza ringu: fala ' + (i + 1); m.layers.set(FX_DISTORT_LAYER); m.frustumCulled = true; m.matrixAutoUpdate = false; m.visible = false; m.userData = { front: 0, sila: 0, kadlub: 1, styk: 0 }; siatki.push(m); }
  return { siatki, get czynna() { return czynne > 0; },
    /** Przelot w (x, y, z) sceny, normalna błony (nx, ny, nz), promień kadłuba [m]. Najstarsza fala ustępuje. */
    start(x, y, z, nx, ny, nz, promien) {
      const i = nastepna, m = siatki[i]; nastepna = (i + 1) % F.ile; fale[i].wiek = 0; fale[i].promien = Math.max(90, promien * .38); N.set(nx, ny, nz).normalize(); X.set(0, 0, 1).cross(N); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Y.crossVectors(N, X);
      M.makeBasis(X.multiplyScalar(F.zasieg), Y.multiplyScalar(F.zasieg), N.multiplyScalar(F.zasieg)); M.setPosition(x, y, z); m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; m.updateMatrixWorld(true);
    },
    klatka(dt, oko, wiersze, gotowe) {
      czynne = 0; for (let i = 0; i < F.ile; i++) {
        const f = fale[i], m = siatki[i], u = m.userData; f.wiek += dt; const t = f.wiek; if (!(t < F.czas) || !gotowe) { m.visible = false; continue; } const e = m.matrixWorld.elements, dx = e[12] - oko.x, dy = e[13] - oko.y, dz = e[14] - oko.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), g = 1 - t / F.czas;
        u.kadlub = f.promien; u.front = f.promien + F.bieg * (1 - Math.exp(-t / 1.4)); u.styk = 1.5 * Math.exp(-t * 3.2); u.sila = F.px * wiersze / 1080 * g * g * Math.min(1, F.blisko / Math.max(1, d)); m.visible = u.sila > .15; if (m.visible) czynne++;
      }
      return czynne;
    },
    dispose() { g.dispose(); mat.dispose(); } };
}
