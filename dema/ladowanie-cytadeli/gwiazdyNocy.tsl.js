// Sfera nocnego nieba nad miastem: gładka treść z tekstury (Droga Mleczna, mgławice) i gwiazdy liczone w pikselach ekranu.
//
// Wzór gwiazd i układ nieba są z gry (`skySphere.tsl.js`, `skyStars.tsl.js`), tabele własne. W grze gwiazdy mają być spokojnym tłem za
// okrętami i z ziemi wyglądały jak równy szum. Tu DROBNE idą za jasnością nieba, więc prawie wszystkie leżą w Drodze Mlecznej, a JASNE
// są rozsiane wszędzie, ale jest ich kilkanaście w kadrze.
import * as THREE from 'three/webgpu';
import { Fn, dot, float, fwidth, length, max, mix, normalize, positionLocal, texture, uint, vec3, vec4 } from 'three/tsl';
import { acesGry } from '../../src/3d/tsl/kolorGry.js';
import { acesGryInv } from '../../src/3d/skybake/skyGameColor.js';
import { skyEquirectUv } from '../../src/3d/skySphere.tsl.js';
import { SKY_SPHERE_STARS, SKY_STARS_TUNE, skyStarFieldDir } from '../../src/3d/skyStars.tsl.js';

/** Siatki jak w grze, ale strumień rośnie dużo stromiej (`gamma`): większość gwiazd jest ledwie widoczna, a pojedyncze świecą. */
export const SIATKI = Object.freeze({ ...SKY_SPHERE_STARS, grids: Object.freeze([
  { fmin: 0.05, fmax: 0.5, gamma: 3.4 }, { fmin: 0.12, fmax: 1.6, gamma: 3.2 },
  { fmin: 0.5, fmax: 8, gamma: 3.4, prob: 0.3 }, { fmin: 5, fmax: 48, gamma: 2.6, prob: 0.22, sigma: 0.85, halo: 0.05, haloPx: 5 }
].map((q, i) => Object.freeze({ ...SKY_SPHERE_STARS.grids[i], ...q }))) });
/** Gęstość: `lumSky` … `lumCore` to jasność gładkiego nieba, od której i do której gwiazd przybywa. */
export const DROBNE = Object.freeze({ ...SKY_STARS_TUNE, densBg: 0.035, lumSky: 0.006, lumCore: 0.16, densMax: 1 });
export const JASNE = Object.freeze({ ...SKY_STARS_TUNE, densBg: 0.7, lumSky: 0.006, lumCore: 0.16, densMax: 1.1 });
/** Nasycenie barw gwiazd wobec gry. */
const BARWY = 1.8;

/** `U` — `createSkySphereUniforms`, `alfa` — znacznik pustki w alfie celu. */
export function materialNocnegoNieba(U, { alfa = 1 } = {}) {
  const m = new THREE.NodeMaterial();
  m.name = 'Miasto — nocne niebo';
  m.lights = m.fog = m.depthWrite = false;
  m.side = THREE.BackSide;
  m.fragmentNode = Fn(() => {
    const kier = normalize(positionLocal).toVar(), g = vec3(0).toVar();
    // Pochodne przed gałęziami.
    g.assign(fwidth(kier));
    const radPx = length(g).mul(0.7071).toVar(), d = normalize(U.worldMat.mul(kier)).toVar();
    const gladkie = acesGry(texture(U.equirect.value, skyEquirectUv(d)).level(0).rgb).toVar();
    const gwiazdy = skyStarFieldDir(d, radPx, gladkie, uint(1), { grids: [{ i: 0, near: 2 }, { i: 1, near: 2 }] }, DROBNE, SIATKI)
      .add(skyStarFieldDir(d, radPx, gladkie, uint(1), { grids: [{ i: 2, near: 3 }, { i: 3, near: 3 }] }, JASNE, SIATKI)).toVar();
    gwiazdy.assign(max(vec3(0), mix(vec3(dot(gwiazdy, vec3(0.2126, 0.7152, 0.0722))), gwiazdy, BARWY)));
    return vec4(acesGryInv(gladkie.add(gwiazdy.mul(U.starGain)).mul(U.brightness)), float(alfa));
  })();
  return m;
}
