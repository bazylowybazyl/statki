// Planeta z pierścieniami: oś obrotu w osi dysku i cień dysku na kuli. Woła `DirectPlanet` (planet3d.assets.js) tylko przy
// `data.pierscienie`, więc pozostałe planety i Saturn w dawnym układzie mają swoje grafy bez zmian.
import * as THREE from 'three/webgpu';
import { modelWorldMatrixInverse, normalize, vec4 } from 'three/tsl';
import { createPlanetKindMaterial, registerPlanetFlowKind } from '../planet3d.assets.tsl.js';
import { SATURN_UNIFORM_KEYS, saturnFlowDayColor } from '../saturnAtmosphere.tsl.js';
import { KLUCZE_CIENIA, hakCieniaPierscieni, uniformyCienia } from './dysk.tsl.js';
import { teksturyProfilu } from './tekstury.js';
export { RYSUJ_POWLOKE } from './kolejnosc.js';

/** Obrót bazowy kuli: biegun +Y siatki → północ dysku. */
export function osPierscieni(P) {
  return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(P.n[0], P.n[1], P.n[2]));
}

/** Siła cienia: 1 = tyle światła, ile przepuszcza profil. */
export const SILA_CIENIA = 0.96;
/**
 * Rodzaj grafu z cieniem pierścieni. `keys`, `color` — jak w `registerPlanetFlowKind` (własna żywa atmosfera planety)
 * albo null (sama mapa).
 */
export function rodzajZCieniem(nazwa, keys, color) {
  const cien = hakCieniaPierscieni();
  registerPlanetFlowKind(nazwa, { keys: { ...keys, ...KLUCZE_CIENIA }, color, name: `PlanetSurface_${nazwa}`,
    surface: (we) => cien({ ...we, sunLocal: normalize(modelWorldMatrixInverse.mul(vec4(we.U.sunPosition.sub(we.worldPos), 0.0)).xyz) }) });
  return nazwa;
}
/** Uniformy cienia dla planety `P`; graf lodowych olbrzymów ma hak cienia na stałe i bierze tylko je. */
export function wpiszCienPierscieni(P, uniforms) {
  const c = uniformyCienia(), zas = P.R;
  c.uPierscien.value.set(P.od / zas, P.dokad / zas, 7000000 / P.odlSlonca, SILA_CIENIA);
  c.pierscienTexture.value = teksturyProfilu(P.id).profil;
  Object.assign(uniforms, c);
}
export function materialZCieniemPierscieni(P, uniforms, atmosferaSaturna) {
  wpiszCienPierscieni(P, uniforms);
  const rodzaj = atmosferaSaturna ? rodzajZCieniem('saturnPierscienie', SATURN_UNIFORM_KEYS, saturnFlowDayColor) : rodzajZCieniem('mapaPierscienie', {}, null);
  return createPlanetKindMaterial(rodzaj, uniforms);
}
