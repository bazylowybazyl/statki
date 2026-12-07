// dema/warp-kilwater-obraz/atlas.js
//
// Atlas z Blendera (assets/ships3d/atlas.glb — plik gry, LOD0) jako jedyny okręt dema: dane modelu z loadera gry
// (shipGlb.js: układ X dziób, Y = −y sprite'a, Z w górę; mapa wysokości do cienia własnego), materiał okrętu gry
// (shipMaterials3D.tsl.js, paleta `atlas`) z modelem światła modeli okrętów gry (shipLight3D.tsl.js — klucz słońca,
// cień własny z mapy wysokości, maska słońca, mapa otoczenia z nieba odbić gry). Bez kadłuba na belkach, wież, dysz
// SIDE i świateł pozycyjnych — demo pokazuje sam skok.

import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import { SHIP_GLB_PALETTES, parseShipGlb, shipGlbHull, shipGlbUrl } from '../../src/3d/ships3d/ships/shipGlb.js';
import { createShipMaterial } from '../../src/3d/ships3d/shipMaterials3D.tsl.js';
import {
  applyShipLighting, hullHeightTexture, hullSelfShadowNode, setShipSunSource, shipEnvColorNode
} from '../../src/3d/ships3d/shipLight3D.tsl.js';
import { applySunShadowToBuiltinMaterial } from '../../src/3d/sunShadowMask.js';

/** Siła mapy otoczenia modeli okrętów w grze (shipModels3DGame.js: SHIP3D_ENV_INTENSITY). */
const ENV_INTENSITY = 3.5;

/** Mapa otoczenia (PMREM) z nieba odbić gry — raz, przy gotowym urządzeniu (jak buildShipEnv w grze). */
function buildEnv(renderer) {
  const envScene = new THREE.Scene();
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  m.colorNode = shipEnvColorNode();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(envScene, 0.04, 0.1, 1000);
  pm.dispose();
  return rt.texture;
}

/**
 * Wczytuje model i buduje siatkę (urządzenie Core3D musi być gotowe). Zwraca { mesh, material, hull, bounds }.
 * Poza: mesh.position = (x, −y, 0) w osiach sceny, mesh.rotation.z = −kąt kursu.
 */
export async function loadAtlas() {
  const res = await fetch(shipGlbUrl('atlas'));
  if (!res.ok) throw new Error(`atlas.glb: HTTP ${res.status}`);
  const data = await parseShipGlb(await res.arrayBuffer());
  const hull = shipGlbHull('atlas', data, { label: 'Atlas' });
  const geometry = hull.builder.toGeometry(THREE);
  setShipSunSource(() => Core3D._sunShadowLight || null);
  const material = createShipMaterial({ palette: SHIP_GLB_PALETTES.atlas, shade: true, name: 'Atlas (demo kilwater)' });
  material.envMap = buildEnv(Core3D.renderer);
  material.envMapIntensity = ENV_INTENSITY;
  applySunShadowToBuiltinMaterial(material);
  applyShipLighting(material, { selfShadow: hullSelfShadowNode() });
  const h = hullHeightTexture(hull.heightMap);
  material.uniforms = {
    hullHeight: { value: h ? h.texture : null },
    hullHeightRect: { value: h ? h.rect : null },
    hullHeightInfo: { value: h ? h.info : null }
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Atlas (demo kilwater)';
  mesh.userData.hmScale = 1;          // cień własny: pozycja geometrii = układ modelu
  mesh.frustumCulled = false;
  Core3D.scene.add(mesh);
  Core3D.warmup.add({ name: 'kilwater: Atlas', objects: () => [mesh], phase: 'loading' });
  return { mesh, material, hull, bounds: data.bounds };
}

/** Żar dysz (E_ENGINE palety): 1 — spoczynek, ~2 — skok. */
export function setAtlasEngine(atlas, v) {
  const u = atlas?.material?.userData?.uniforms;
  if (u?.engine) u.engine.value = v;
}
