// WPIĘCIE ŚWIATŁA ODBITEGO W MATERIAŁY MIASTA bez zmiany ich plików. Trzy podmiany, tylko na stronie tego dema i przed budową sceny:
//   światło otoczenia w modelu światła three (rozproszone z mapy nieba) ustępuje światłu z `swiatlo.js`,
//   połysk z mapy nieba gaśnie tam, gdzie nieba nie widać (jak „re-fit” w idTech 8: odbicie razy światło miejsca przez światło nieba),
//   ręczne rozjaśnienie ścian w materiale Terra Novy (`widokNieba` w `materialTn.js`) znika tam, gdzie działa nowe światło.
// AGENT: w grze zrób to jednym polem `widokNieba` i `aoNode`, jak `odbiorcy` w `dema/budowa-miasta/swiatloMiasta.js`, nie podmianą prototypu.
import * as THREE from 'three/webgpu';
import { If, cameraWorldMatrix, diffuseColor, dot, float, max, min, mix, normalWorld, positionView, step, vec3, vec4 } from 'three/tsl';
import { NIEBO } from '../propy-miasta/material.js';
import { ALFA_LISCIA } from './swiatlo.js';

export function wepnijSwiatlo(S) {
  // z pozycji widoku, nie z `positionWorld`: ta przy materiale z własnym `vertexNode` nie zna przesunięcia wierzchołka
  const miejsce = () => cameraWorldMatrix.mul(vec4(positionView, 1)).xyz;
  const P = THREE.PhysicalLightingModel.prototype, dawne = P.indirect;
  P.indirect = function swiatloOdbite(builder) {
    // Światło mapy nieba jest częścią `irradiance`, razem z lampami otoczenia; osobno (miara dla odbić) daje je `three/zgodnosc.js`.
    const c = builder.context, nieba = c.irradianceNieba ?? c.irradiance;
    if (nieba && c.irradiance && c.radiance) {
      const w = float(0).toVar(), E = vec3(0).toVar(), ile = float(1).toVar(), l = (v) => dot(v, vec3(0.2126, 0.7152, 0.0722));
      w.assign(S.waga);
      E.assign(S.odczyt(miejsce(), normalWorld).mul(Math.PI).mul(S.U.jasnosc));
      ile.assign(min(l(E).div(max(l(nieba), 1e-3)), 1.5));
      c.radiance.assign(c.radiance.mul(mix(float(1), ile, w)));
      c.irradiance.assign(mix(c.irradiance, E, w));
      if (nieba !== c.irradiance) nieba.assign(mix(nieba, E, w));      // haki kadłubów ważą niebo osobno
    }
    return dawne.call(this, builder);
  };
  // Drzewa, trawa i ludzie z daleka mają prosty model (Lambert) i własne światło nieba w emisji. Nowe światło biorą tylko w prawdziwą noc.
  const L = THREE.PhongLightingModel.prototype, dawneL = L.indirect;
  L.indirect = function swiatloOdbiteLisci(builder) {
    const c = builder.context;
    // znacznik liścia dla `prowadnicaObrazu`; tylko pełne piksele, bo na brzegu korony alfa decyduje o pokryciu
    if (!builder.renderer.getMRT()?.has('wlasne') && !builder.material.transparent) diffuseColor.a.addAssign(step(0.999, diffuseColor.a).mul(ALFA_LISCIA));
    if (c.irradiance) If(S.U.liscie.greaterThan(0.5), () => {
      const E = vec3(0).toVar();
      // z gotowego obrazu nie widać normalnej liścia, więc liść pyta sondy sam; z osobnego rysunku bierze to samo z bufora
      If(S.U.zapas.greaterThan(0.5), () => { E.assign(S.zSamychSond(miejsce(), normalWorld, 'lS')); }).Else(() => { E.assign(S.odczyt(miejsce(), normalWorld)); });
      c.irradiance.assign(mix(c.irradiance, E.mul(Math.PI).mul(S.U.jasnosc), S.waga));
    });
    return dawneL.call(this, builder);
  };
  // Nocna jasność drzew i małych rzeczy to stałe liczby w ich materiałach („żeby las nie był czarną plamą”). Mnoży je teraz `ksiezyc`.
  for (const k of ['zenit', 'horyzont', 'dol', 'otoczenieGora', 'otoczenieSciana', 'otoczenieDol']) NIEBO[k][1] = NIEBO[k][1].map((v) => S.U.ksiezyc.mul(v));
  // `U.widokNieba ?? 1` czyta obiekt, który powstaje w środku strony budowy; pole na wspólnym prototypie jest tam widoczne.
  Object.defineProperty(Object.prototype, 'widokNieba', { value: S.waga.oneMinus(), configurable: true, enumerable: false, writable: true });
}
