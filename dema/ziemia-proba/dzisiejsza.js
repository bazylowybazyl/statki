// Dzisiejsza Ziemia z gry (mapy 8K, gryz 0,46 R, KOREK) powiększona do prawdziwego promienia, pod tą samą kamerą.
import { Group, Mesh, SphereGeometry, SRGBColorSpace, NoColorSpace, TextureLoader, Vector3 } from 'three/webgpu';
import { PLANET_MAPS } from '../../src/3d/planetMaps.js';
import { createPlanetCloudMaterial, createPlanetSurfaceMaterial } from '../../src/3d/planet3d.assets.tsl.js';
import { createEarthBiteMesh, earthBiteUniforms, earthBiteVector } from '../../src/3d/earthBite3D.js';
import { utworzKorek } from '../../src/3d/ziemiaLot/korek.js';
import { EARTH_BITE } from '../../src/data/earthBite.js';

export async function dzisiejszaZiemia(core, k, wzor, orientacja) {
  const m = PLANET_MAPS.earth, czytnik = new TextureLoader();
  const tekstura = async (sciezka, srgb) => {
    const t = await czytnik.loadAsync('/' + sciezka);
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.anisotropy = core.getMaxAnisotropy();
    return t;
  };
  const [dzien, noc, woda, normalne, obloki] = await Promise.all([
    tekstura(m.day, true), tekstura(m.night, true), tekstura(m.spec, false), tekstura(m.normal, false), tekstura(m.clouds, true)]);
  const w = wzor.uniforms;
  const U = { ...w, dayTexture: { value: dzien }, nightTexture: { value: noc }, specularTexture: { value: woda },
    normalTexture: { value: normalne }, uPitMode: { value: 1 }, uBite: { value: earthBiteVector() },
    uHazeColor: { value: new Vector3(...m.haze.color) } };
  const grupa = new Group();
  grupa.name = 'Dzisiejsza Ziemia';
  const kula = new Mesh(new SphereGeometry(1, 512, 256), createPlanetSurfaceMaterial(U));
  kula.add(createEarthBiteMesh(createPlanetSurfaceMaterial(earthBiteUniforms(U, 2))));
  const chmury = new Mesh(new SphereGeometry(1.0025, 384, 192), createPlanetCloudMaterial({ ...wzor.cloudUniforms,
    cloudTexture: { value: obloki }, uPitMode: { value: 1 }, uBite: { value: earthBiteVector() } }));
  const korek = utworzKorek(U);
  korek.ustawRozmiar(EARTH_BITE.radiusR);
  grupa.add(kula, chmury, korek.obiekt);
  grupa.position.set(k.x, -k.y, 0);
  grupa.quaternion.copy(orientacja);
  grupa.scale.setScalar(k.R);
  grupa.visible = false;
  core.enableRingPlanet3D(grupa);
  core.scene.add(grupa);
  await core.warmup.now(() => grupa, { name: grupa.name, layer: 6 });
  return { grupa, chmury, korek };
}
