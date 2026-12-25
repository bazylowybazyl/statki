// Terra Nova, R01. Oświetlenie wnętrz za przeszklonymi fasadami.
import * as THREE from 'three/webgpu';
import { abs, dot, float, length, max, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import skala from './skalaTN.json' with { type: 'json' };
import { wspolnaTekstura } from '../tsl/kopiaCpu.js';

const LOKALE = 128;

// RGB w świetle liniowym. Sprzętowe mipmapy uśredniają energię zapalonych
// okien, a następnie całych biur i pasm pięter, bez zmiany rozmiarów fasady.
let arkuszBiur = null;
/** Jeden arkusz na stronę, wspólny dla stoczni, miasta, toru i propagandy. */
export const mapaBiurTN = () => arkuszBiur ??= wspolnaTekstura(malujBiura());
function malujBiura() {
  const bok = LOKALE * 8, piksele = new Uint8Array(bok * bok * 4);
  let seed = 87233;
  const los = () => {
    seed = Math.imul(1664525, seed) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  };
  for (let y = 0; y < LOKALE; y += 4) {
    // Wynajęte pasma czterech kondygnacji, w nich grupy po osiem przęseł.
    const oblozenie = .21 + .63 * los();
    for (let x = 0; x < LOKALE; x += 8) {
      const czynne = los() < oblozenie;
      const barwa = los();
      const rgb = barwa > .94 ? [.5, .76, 1] : barwa > .73 ? [1, .69, .38] : [1, .43, .14];
      for (let j = y; j < y + 4; j++) {
        const pietro = los() < (czynne ? .84 : .14);
        for (let i = x; i < x + 8; i++) {
          const swiatlo = los() < (pietro ? .79 : .06) ? 118 + 94 * los() : 1 + 4 * los();
          const roleta = Math.floor(los() ** 3 * 6);
          const wewnatrz = los() > .36;
          for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) {
            const p = ((j * 8 + v) * bok + i * 8 + u) * 4;
            const oslona = v > 6 - roleta ? .18 : v === 6 ? 1.2 : v < 2 ? .26 : 1;
            const k = swiatlo * oslona * (wewnatrz && u === 3 ? .39 : 1);
            piksele[p] = k * rgb[0];
            piksele[p+1] = k * rgb[1];
            piksele[p+2] = k * rgb[2];
            piksele[p+3] = v > 0 && v < 7 && u !== 0 ? 255 : 0;
          }
        }
      }
    }
  }
  const tex = new THREE.DataTexture(piksele, bok, bok, THREE.RGBAFormat);
  tex.name = 'R01 • biura Terra Novy';
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Narożniki mają płaskie odcinki. Pozioma styczna mierzona na każdym
// odcinku zachowuje metry także na łukach i na bocznych ścianach.
export function biuraTN(p, n, v, F, wypelnienie, tex, dx, dy) {
  const t = vec2(n.y, n.x.negate()).div(max(.001, length(n.xy))).toVar();
  const rozmiar = vec2(skala.przeslo * LOKALE, skala.pietro * LOKALE);
  // Odległość płaszczyzny od początku portu przesuwa wzór sąsiednich biur
  // wzdłuż fasady, zachowując położenie stropów ustalone w Blenderze.
  const u = dot(t, p.xy).add(dot(n, p).mul(.73));
  const uv = vec2(u, p.z.sub(skala.zero)).div(rozmiar).toVar();
  const grad = d => vec2(dot(t, d.xy), d.z).div(rozmiar);
  const gx = grad(dx).toVar(), gy = grad(dy).toVar();
  const paralaksa = vec2(dot(t, v.xy), v.z).mul(.85).div(rozmiar);
  const mapa = texture(tex, vec2(0));
  const rama = mapa.sample(uv).grad(gx, gy).a;
  const wnetrze = mapa.sample(uv.add(paralaksa)).grad(gx, gy).rgb;
  const pion = float(1).sub(smoothstep(.35, .76, abs(n.z)));
  const rz = v.z.negate().add(n.z.mul(dot(v, n)).mul(2));
  const horyzont = smoothstep(-.24, .12, rz);
  const pas = float(1).sub(smoothstep(.03, .17, abs(rz.sub(.073)))).mul(smoothstep(.01, .36, F));
  const przeswit = vec3(.004, .012, .014).add(vec3(.006, .026, .032).mul(horyzont));
  const szklo = przeswit.add(vec3(.078, .158, .176).mul(F)).add(vec3(.057, .092, .127).mul(pas));
  return szklo.mul(wypelnienie).add(wnetrze.mul(rama).mul(pion));
}
