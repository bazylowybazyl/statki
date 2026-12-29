// Ziarno marszu przez gaz silników: szum niebieski 64 × 64 (ten sam co w ogniu wejścia w atmosferę). Wzór IGN układał się z bliska
// w widoczną kratkę kropek. Tekstura powstaje raz (~0,1 s), przy pierwszym materiale gazu.
import * as THREE from 'three/webgpu';
import { ivec2, screenCoordinate, textureLoad } from 'three/tsl';
import { BOK_SZUMU, szumNiebieski } from '../ogienWejscia/szumNiebieski.js';

let tekstura = null;
/** Przesunięcie próbek 0…1 w tym pikselu. */
export function ziarnoPiksela() {
  if (!tekstura) {
    tekstura = new THREE.DataTexture(szumNiebieski(), BOK_SZUMU, BOK_SZUMU, THREE.RedFormat, THREE.UnsignedByteType);
    tekstura.name = 'ziarno gazu silników'; tekstura.needsUpdate = true;
  }
  return textureLoad(tekstura, ivec2(screenCoordinate.xy.mod(BOK_SZUMU))).r;
}
