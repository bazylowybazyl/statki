// Strona robocza narzędzia `scripts/webgpu/strefa-chmury.mjs`: SAM obraz strefy (`ZoneImage` — ten sam moduł co gra)
// na własnym WebGPURenderer, z postem jak gra (bloom gry → ACES gry → sRGB; wzór dema mapy gwiezdnej) — szybkie zrzuty
// wyglądu chmur bez startu całej gry. Nie jest częścią gry ani demem; wynik końcowy sprawdza `strefa-obraz-gra.mjs`.
//   ?look=mieszane|a|b|c|pianka|stare  ?tlo=a|b|c|stare  ?seed=<ziarno>   API: window.__chmury.shot({ x, y, zoom, t, frames }) — `zoom` w JEDNOSTKACH
//   EKRANU na ly (jednostka = wysokość okna / 720, `src/render/zoneScreen.js`: lot 190, najbliżej 760)
import * as THREE from 'three/webgpu';
import '../../src/3d/three/zgodnosc.js';
import { pass, vec3, vec4, max, nodeObject } from 'three/tsl';
import { ZoneImage } from '/src/3d/sector/zoneImage.js';
import { configureCloudNoiseTexture } from '/src/3d/sector/zoneClouds.js';
import { CLOUD_NOISE } from '/src/3d/sector/zoneCloudNoise.js';
import { zoneBakeUnits, ZONE_BAKE_DIR } from '/src/3d/sector/zoneBakeStamp.js';
import { generateSector, createFleets, stormPosition, zoneAt, createZoneSample } from '/src/game/sector/index.js';
import { SECTOR_SEED } from '/src/data/starSystems.js';
import { createZoneViewState } from '/src/render/zoneFrame.js';
import { zoneScreenUnit } from '/src/render/zoneScreen.js';
import { BloomGry } from '/src/3d/tsl/postGry.js';
import { BLOOM_DEFAULTS } from '/src/3d/bloomConfig.js';
import { acesGry, linearDoSrgb } from '/src/3d/tsl/kolorGry.js';

const Q = new URLSearchParams(location.search);
const api = { ready: false, error: null };
window.__chmury = api;

async function pixels(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const cv = new OffscreenCanvas(bmp.width, bmp.height);
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0);
  const px = cx.getImageData(0, 0, bmp.width, bmp.height).data;
  return { width: bmp.width, height: bmp.height, data: new Uint8Array(px.buffer, px.byteOffset, px.byteLength) };
}

try {
  const renderer = new THREE.WebGPURenderer({ antialias: false });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor(0x000000, 1);
  document.getElementById('root').appendChild(renderer.domElement);
  await renderer.init();
  const seed = Number(Q.get('seed')) || SECTOR_SEED;
  const sector = generateSector({ seed });
  const fleets = createFleets(sector);
  const image = new ZoneImage(renderer, sector, fleets, { look: Q.get('look') || '', backdrop: Q.get('tlo') || '' });
  // obrazy tła i mgławic z plików gry
  const units = zoneBakeUnits(seed);
  const texs = await Promise.all(units.map(async (u, i) => {
    const p = await pixels(`/public/${ZONE_BAKE_DIR}${u.file}`);
    const t = new THREE.DataTexture(p.data, p.width, p.height, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    if (i === 0) { t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.MirroredRepeatWrapping; }
    t.needsUpdate = true;
    return t;
  }));
  image.setTextures(texs[0], texs.slice(1));
  const noise = await Promise.all(CLOUD_NOISE.files.map(async (f) => {
    const p = await pixels(`/public/${ZONE_BAKE_DIR}${f}`);
    return configureCloudNoiseTexture(new THREE.DataTexture(p.data, p.width, p.height, THREE.RGBAFormat, THREE.UnsignedByteType));
  }));
  image.setCloudNoise(noise[0], noise[1], noise[2]);

  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(image.scene, image.camera, { samples: 4 });
  const col = scenePass.getTextureNode('output');
  const bloom = nodeObject(new BloomGry(col, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(max(col.rgb.add(bloom.rgb), vec3(0.0)))), 1.0);
  pipeline.outputColorTransform = false;

  const view = createZoneViewState(fleets.fleets.length, sector.systems.length);
  view.explore.fill(2);
  view.ship.visible = 0;
  const unit = zoneScreenUnit(innerHeight);
  view.unit = unit;
  api.unit = unit;
  const zs = createZoneSample();
  const sp = { x: 0, y: 0 };
  api.sector = sector;
  api.image = image;
  api.info = () => ({
    seed,
    unit,
    bounds: sector.bounds,
    clouds: sector.clouds.map((n) => ({
      id: n.id, size: n.size, look: n.look, region: n.region, x: n.x, y: n.y, r: n.r, rx: n.rx, ry: n.ry, angle: n.angle, lobes: [...n.lobes], storms: n.storms,
      between: n.between.map((id) => { const q = sector.byId.get(id); return { id, x: q.x, y: q.y }; })
    })),
    nebulae: sector.nebulae.map((n) => ({ id: n.id, kind: n.kind, x: n.x, y: n.y, rx: n.rx, ry: n.ry })),
    storms: sector.storms.map((s) => ({ id: s.id, cloud: s.cloud, r: s.r, ...stormPosition(sector, s, 0, sp) }))
  });
  /** Kadr: środek (x, y) [ly], zoom [jednostki ekranu / ly], czas strefy t [s]; `frames` klatek co 1/30 s (rysunek ostatniej). */
  api.shot = async ({ x = 0, y = 0, zoom = 190, t = 0, frames = 3 } = {}) => {
    for (let i = 0; i < frames; i++) {
      view.time = t + i / 30;
      view.camX = x;
      view.camY = y;
      view.zoom = zoom * unit;
      zoneAt(sector, x, y, view.time, zs);
      view.nebula = zs.nebula;
      view.storm = zs.storm;
      image.update(view, innerWidth, innerHeight, 1);
    }
    await new Promise((r) => requestAnimationFrame(r));
    pipeline.render();
    await renderer.backend.device.queue.onSubmittedWorkDone();
    return { nebula: zs.nebula, storm: zs.storm };
  };
  api.renderer = renderer;
  await api.shot({ zoom: 30 });
  api.ready = true;
} catch (e) {
  api.error = String(e?.stack || e);
  console.error(e);
}
