// CIENKIE LINIE ŚWIATŁA DWORCA: listwy lamp, turkusowe prowadnice torów, krawędzie peronów. Pas węższy od piksela rysowałby się w kropki i
// migotał w ruchu, więc wierzchołek poszerza go do piksela, a jasność spada o tyle samo: z daleka zostaje równa, spokojna linia.
// Siatka: normalna to kierunek od osi pasa do krawędzi, czwarta liczba to pół szerokości / 8 m.
import * as THREE from 'three/webgpu';
import { Fn, attribute, float, length, max, min, modelViewMatrix, positionGeometry, select, step, varyingProperty, vec3, vec4 } from 'three/tsl';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { NACHYLENIE, WNETRZE, maskaPoziomu, ustawEgzemplarz } from './material.js';

/** Najmniejsza szerokość pasa na ekranie [px] i największe poszerzenie. */
export const LINIA = Object.freeze({ px: 1.25, najwiecej: 60 });

export function materialLinii({ U, nazwa = 'Dworzec / linie światła' }) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), vK = varyingProperty('vec4', 'vDwLiK'), vI = varyingProperty('vec4', 'vDwLiI'); mat.name = nazwa; mat.map = mat.alphaMap = null; mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -8;
  mat.positionNode = Fn(() => {
    const t0 = attribute('dw0', 'vec4'), t1 = attribute('dw1', 'vec4'), t2 = attribute('dw2', 'vec4'), n4 = attribute('norm4', 'vec4'), wznios = t2.x.mul(step(NACHYLENIE * 8 - .5, t1.z)).mul(step(t1.z, WNETRZE * 8 - .5)).toVar(), W0 = ustawEgzemplarz(U, positionGeometry, n4.xyz, t0, t2, wznios);
    const odl = float(0).toVar(); odl.assign(length(modelViewMatrix.mul(vec4(W0.poz, 1)).xyz)); const pol = max(n4.w.mul(8), .02).toVar(), k = float(1).toVar(); k.assign(min(max(odl.mul(U.piksel).mul(LINIA.px / 2).div(pol), 1), LINIA.najwiecej));
    vK.assign(vec4(attribute('kolor', 'vec4').rgb.div(k), attribute('kolor', 'vec4').a)); vI.assign(t1); return W0.poz.add(W0.N.mul(pol.mul(k.sub(1))));
  })();
  mat.colorNode = Fn(() => { maskaPoziomu(length(pozycjaWzglOka()).toVar(), vI.x, vI.y); const kod = vK.a, moc = select(kod.lessThan(.77), float(.64), select(kod.lessThan(.98), float(1.89), float(2.94))); return vec4(max(vK.rgb.mul(moc).mul(vI.w), vec3(0)), 1); })();
  return mat;
}
