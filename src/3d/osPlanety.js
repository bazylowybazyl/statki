// Orientacja kuli planety z prawdziwą osią obrotu (`src/data/osiePlanet.js`): kula ma biegun północny w +Y obiektu.
import * as THREE from 'three/webgpu';
import { OSIE_PLANET, osPlanety } from '../data/osiePlanet.js';

const _Y = new THREE.Vector3(0, 1, 0);
const _os = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _a = [0, 0, 0];

export const daneOsi = (id) => OSIE_PLANET[id] ?? null;

/** Obrót: +Y obiektu → oś planety. Tej samej ramy używają pierścienie (leżą w płaszczyźnie XZ obiektu). */
export function bazaOsi(id, sx, sy, out) {
  return out.setFromUnitVectors(_Y, _os.fromArray(osPlanety(id, sx, sy, _a)));
}

/** Kwaternion kuli dla kąta doby: baza osi · obrót wokół własnego bieguna. Bez alokacji. */
export function kwaternionOsi(id, sx, sy, kat, out) {
  return bazaOsi(id, sx, sy, out).multiply(_q.setFromAxisAngle(_Y, kat));
}
