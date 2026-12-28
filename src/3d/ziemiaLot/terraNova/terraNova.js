// Wnętrze gryzu w architekturze Terra Novy: siatka brył, siatka robotów i wiązka z elektrowni. Ten sam zestaw wejść co `utworzKorek`.
import * as THREE from 'three/webgpu';
import { BEAM_DEFAULTS, PlantBeam } from '../../earthBitePlantBeam.js';
import { createPlantUniformValues } from '../../earthBitePlantCommon.tsl.js';
import { hubHeight, PLANT_LAKE_GLOW, PLANT_LAYOUT, plantFrameMatrix, plantZ0 } from '../../earthBitePlantFrame.js';
import { earthBiteVector } from '../../earthBite3D.js';
import { earthBiteFrame } from '../../earthBiteShape.js';
import { EARTH_BITE } from '../../../data/earthBite.js';
import { zbudujTerraNova } from './bryly.js';
import { materialTN } from './material.js';
import { ruchRobotow, siatkaRobotow } from './roboty.js';
import { BETA } from './uklad.js';

/** Zegar efektów wraca do zera, zanim float32 w shaderze straci dokładność [s]. */
const OBIEG_CZASU = 4096;

export function utworzTerraNove(g, uniformyKuli) {
  // wymiary z elektrowni „KOREK” bez jej brył: import earthBitePlant.js wciągał na start gry 5,6 tys. linii
  const look = { ...PLANT_LAYOUT, ...BEAM_DEFAULTS, lakeGlow: PLANT_LAKE_GLOW }, rama = plantFrameMatrix(BETA);
  const uniformy = { sunPosition: uniformyKuli.sunPosition, uSunShadowRecv: { value: 0 }, uBite: { value: earthBiteVector() }, ...createPlantUniformValues() };
  uniformy.uPlantShape.value.set(plantZ0(BETA), look.lakeGlow, 0, look.corkTopH);
  uniformy.uPlantCork.value.set(look.corkR, look.corkTopH, look.apertureH, look.apertureR);
  uniformy.uPlantHub.value.set(hubHeight(look, BETA), look.hubRing, 0, 0);
  const promien = new PlantBeam(uniformy);
  promien.applyLook(look, BETA, rama);

  const bryly = new THREE.Mesh(new THREE.BufferGeometry(), materialTN(g));
  bryly.name = 'Ziemia — bryły Terra Novy';
  bryly.matrixAutoUpdate = false;
  bryly.matrix.copy(rama);
  // Roboty liczą położenie w shaderze wierzchołków, więc kula ograniczająca siatki nic by nie mówiła.
  const roboty = new THREE.Mesh(new THREE.BufferGeometry(), materialTN(g, () => ruchRobotow(g.tn.czas)));
  roboty.name = 'Ziemia — roboty gryzu';
  roboty.matrixAutoUpdate = false;
  roboty.matrix.copy(rama);
  roboty.frustumCulled = false;
  const obiekt = new THREE.Group();
  obiekt.name = 'Ziemia — wnętrze gryzu (Terra Nova)';
  obiekt.add(bryly, roboty, ...promien.frameMeshes);
  const [x, y, z] = earthBiteFrame(EARTH_BITE).C;
  let zbudowane = 0;
  /** Gryz o promieniu b: elektrownia zmniejsza się podobieństwem, tarasy i windy liczą się od nowa do jego ścian. */
  function ustawRozmiar(b) {
    const k = b / BETA;
    obiekt.scale.setScalar(k);
    obiekt.position.set(x * (1 - k), y * (1 - k), z * (1 - k));
    if (b === zbudowane) return;
    zbudowane = b;
    const B = zbudujTerraNova(b, look);
    for (const [siatka, geo] of [[bryly, B.geometria()], [roboty, siatkaRobotow(B.roboty)]]) { siatka.geometry.dispose(); siatka.geometry = geo; }
  }
  function krok(dt) {
    const t = g.tn.czas.value = (g.tn.czas.value + Math.max(0, Math.min(0.25, dt || 0))) % OBIEG_CZASU;
    uniformy.uPlantTime.value = t;
  }
  return { obiekt, bryly, roboty, promien, ustawRozmiar, krok };
}
