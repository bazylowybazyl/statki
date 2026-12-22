// Elektrownia „KOREK” w mniejszym gryzie: bryły dzisiejszej elektrowni (zaprojektowane do gryzu 0,46 R) pomniejszone
// podobieństwem względem środka otworu, więc dno, korek i czerpnie trafiają w te same miejsca ścian i dna.
import * as THREE from 'three/webgpu';
import { EarthBitePlant, createPlantLook } from '../earthBitePlant.js';
import { earthBiteVector } from '../earthBite3D.js';
import { EARTH_BITE } from '../../data/earthBite.js';
import { RAMA_GRYZU } from '../../game/planeta21/ziemiaGryz.js';

export function utworzKorek(uniformyKuli, { windy = false } = {}) {
  const uniformy = { sunPosition: uniformyKuli.sunPosition, uSunShadowRecv: { value: 0 }, uBite: { value: earthBiteVector() } };
  const elektrownia = new EarthBitePlant(uniformy, { look: createPlantLook() });
  const osadzenie = new THREE.Group();
  osadzenie.name = 'Ziemia — elektrownia KOREK';
  osadzenie.add(elektrownia.group);
  const [x, y, z] = RAMA_GRYZU.C;
  if (windy) elektrownia.attachRing(new THREE.Vector3(0, 1, 0));
  function ustawRozmiar(b) {
    const k = b / EARTH_BITE.radiusR;
    osadzenie.scale.setScalar(k);
    osadzenie.position.set(x * (1 - k), y * (1 - k), z * (1 - k));
  }
  return { obiekt: osadzenie, elektrownia, ustawRozmiar, krok: dt => elektrownia.update(dt) };
}
