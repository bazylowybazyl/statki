// Lakier okrętów Terra Novy. Barwa podkładu pochodzi z GLB. Metaliczne płatki
// zmieniają jego normalną, a gładka powłoka odbija światło ponad nimi.
import { Fn, If, cross, dFdx, dFdy, dot, floor, fract, hash, ivec3, max, mix, normalize, positionView, smoothstep, vec3, vec4 } from 'three/tsl';
import { FRAKCJE, frakcjaModelu } from '../swiatlaOkretow/frakcje.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';

const FARBY = new Set([
  'atlasPancerz', 'atlasPancerzJasny', 'atlasPancerzCiemny',
  'TN • kosc', 'TN • kosc_j', 'TN • kosc_c', 'TN • piora', 'TN • piora_c',
  'TN • popiel', 'TN • popiel_c', 'TN • pas'
]);

/** Flaga materiału w puli PBR, wspólna dla wszystkich poziomów detalu. */
export function farbaTN(klucz, nazwa) {
  return FARBY.has(nazwa) && Object.hasOwn(MODELE_SZKIELETU, klucz) && frakcjaModelu(klucz) === FRAKCJE.tn;
}

// Jedna drobinka o losowym położeniu i nachyleniu na komórkę w ramie spoczynkowej.
// Wektor nachylenia jest w tej samej ramie, więc także kierunek błysku obraca się
// z płytą. Ziarno liczone na liczbach całkowitych (także dla ujemnych współrzędnych).
function platki(spocz, pix, maska) {
  return Fn(() => {
    const wynik = vec4(0).toVar();
    const detal = maska.mul(smoothstep(0.16, 0.70, pix).oneMinus()).toVar();
    If(detal.greaterThan(0), () => {
      // Ustawienie siatki pod kątem do wszystkich osi kadłuba. Płaska burta
      // przecina różne warstwy drobinek, nawet gdy leży dokładnie w płaszczyźnie XY.
      const os = vec3(2, 3, 4);
      const p = spocz.sub(os.mul(dot(spocz, os).mul(2 / 29))).mul(1.48).toVar();
      const kom = ivec3(floor(p)).toVar();
      const ziarno = kom.x.mul(73856093).bitXor(kom.y.mul(19349663)).bitXor(kom.z.mul(83492791));
      const los = s => fract(vec3(1, 256, 65536).mul(hash(s))).sub(0.5);
      const d = fract(p).sub(0.5).sub(los(ziarno).mul(0.4)).toVar();
      const krycie = smoothstep(0.006, 0.09, dot(d, d)).oneMinus().mul(detal);
      wynik.assign(vec4(los(ziarno.add(17)), krycie));
    });
    return wynik;
  })().toVar('platkiTN');
}

/** Wspólny graf płyt. Wartość maski jest zerowa na metalu, we wnętrzu i na osmaleniu. */
export function lakierTN(m, spocz, pix, maska) {
  const platkiP0 = platki(spocz, pix, maska);
  const gladka = m.normalNode;
  m.clearcoatNormalNode = gladka;
  m.clearcoatNode = maska.mul(0.68);
  m.clearcoatRoughnessNode = mix(0.18, 0.29, smoothstep(0.65, 3.5, pix));
  m.metalnessNode = mix(m.metalnessNode, 1, platkiP0.w.mul(0.075));
  m.roughnessNode = mix(m.roughnessNode, 0.16, platkiP0.w.mul(0.65));
  m.normalNode = Fn(() => {
    // Gradient powierzchniowy w osiach widoku jak na fazie krawędzi. Pochodne
    // tylko z ciągłej pozycji, nigdy z haszu ani z pozycji kamery w świecie.
    const dx = dFdx(positionView), dy = dFdy(positionView);
    const sx = dot(dFdx(spocz), platkiP0.xyz), sy = dot(dFdy(spocz), platkiP0.xyz);
    const r1 = cross(dy, gladka).toVar(), r2 = cross(gladka, dx);
    const det = dot(dx, r1).toVar();
    const skret = r1.mul(sx).add(r2.mul(sy)).mul(det.sign()).div(max(det.abs(), 1e-8)).clamp(-1, 1);
    return normalize(gladka.add(skret.mul(platkiP0.w.mul(0.32))));
  })();
}
