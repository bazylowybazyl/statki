// Strona robocza narzędzia `scripts/webgpu/strefa-tlo.mjs`: SAM obraz strefy (`ZoneImage` — ten sam moduł co gra) na
// własnym WebGPURenderer, z postem jak gra (bloom gry → ACES gry → sRGB) — szybkie zrzuty WARIANTÓW TŁA strefy
// (`?tlo=a|b|c|stare`, reguła `strefa-obraz` § „Tło strefy”) bez startu całej gry, z okrętem gracza i flotami na mapie
// oraz pomiarem czasu GPU klatki (znaczniki czasu renderera). Nie jest częścią gry ani demem.
//   ?tlo=a|b|c|stare  ?look=a|b|c|pianka|stare  ?seed=<ziarno>
//   API: window.__tlo.shot({ x, y, zoom, t, frames, vx, vy, ship }) — `zoom` w JEDNOSTKACH EKRANU na ly (lot 190,
//   najbliżej 760), (vx, vy) — prędkość kamery [ly/s] (pył prędkości i smugi), `ship` — okręt gracza w środku kadru;
//   window.__tlo.gpu({ … kadr …, n }) — mediana czasu GPU klatki [ms] z n klatek.
import * as THREE from 'three/webgpu';
import '../../src/3d/three/zgodnosc.js';
import { pass, vec3, vec4, max, nodeObject } from 'three/tsl';
import { ZoneImage } from '/src/3d/sector/zoneImage.js';
import { configureCloudNoiseTexture } from '/src/3d/sector/zoneClouds.js';
import { CLOUD_NOISE } from '/src/3d/sector/zoneCloudNoise.js';
import { zoneBakeUnits, ZONE_BAKE_DIR } from '/src/3d/sector/zoneBakeStamp.js';
import { generateSector, createFleets, stormPosition, zoneAt, createZoneSample, CORE_FACTIONS } from '/src/game/sector/index.js';
import { SECTOR_SEED } from '/src/data/starSystems.js';
import { createZoneViewState } from '/src/render/zoneFrame.js';
import { zoneScreenUnit } from '/src/render/zoneScreen.js';
import { BloomGry } from '/src/3d/tsl/postGry.js';
import { BLOOM_DEFAULTS } from '/src/3d/bloomConfig.js';
import { acesGry, linearDoSrgb } from '/src/3d/tsl/kolorGry.js';

const Q = new URLSearchParams(location.search);
const api = { ready: false, error: null };
window.__tlo = api;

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
  const renderer = new THREE.WebGPURenderer({ antialias: false, znacznikiCzasu: true });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor(0x000000, 1);
  document.getElementById('root').appendChild(renderer.domElement);
  await renderer.init();
  const seed = Number(Q.get('seed')) || SECTOR_SEED;
  const sector = generateSector({ seed });
  const fleets = createFleets(sector);
  const t0 = performance.now();
  const image = new ZoneImage(renderer, sector, fleets, { look: Q.get('look') || '', backdrop: Q.get('tlo') || '' });
  const buildMs = performance.now() - t0;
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
  await image.fleets.loading;

  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(image.scene, image.camera, { samples: 4 });
  const col = scenePass.getTextureNode('output');
  const bloom = nodeObject(new BloomGry(col, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(max(col.rgb.add(bloom.rgb), vec3(0.0)))), 1.0);
  pipeline.outputColorTransform = false;

  const view = createZoneViewState(fleets.fleets.length, sector.systems.length);
  view.explore.fill(2);
  const unit = zoneScreenUnit(innerHeight);
  view.unit = unit;
  api.unit = unit;
  // floty na miejscach startowych (czytelność na tle): widoczne, barwa frakcji
  fleets.fleets.forEach((f, i) => {
    if (i >= view.fleetX.length) return;
    view.fleetX[i] = f.x;
    view.fleetY[i] = f.y;
    view.fleetHeading[i] = f.heading || 0;
    view.fleetSpeed[i] = Math.sqrt((f.vx || 0) ** 2 + (f.vy || 0) ** 2);
    view.fleetMode[i] = f.mode || 0;
    view.fleetVisible[i] = 1;
    view.fleetFaction[i] = CORE_FACTIONS.indexOf(f.faction);
  });
  const zs = createZoneSample();
  const sp = { x: 0, y: 0 };
  api.info = () => ({
    seed, unit, buildMs, look: image.look, backdrop: image.backdrop,
    bounds: sector.bounds,
    systems: sector.systems.map((s) => ({ x: s.x, y: s.y })),
    lanes: sector.lanes.map(([a, b]) => [a, b]),
    clouds: sector.clouds.map((n) => ({ id: n.id, x: n.x, y: n.y, r: n.r })),
    nebulae: sector.nebulae.map((n) => ({ id: n.id, kind: n.kind, x: n.x, y: n.y, rx: n.rx, ry: n.ry })),
    storms: sector.storms.map((s) => ({ id: s.id, r: s.r, ...stormPosition(sector, s, 0, sp) })),
    fleets: fleets.fleets.map((f) => ({ x: f.x, y: f.y }))
  });
  /**
   * Stan kadru: środek (x, y) [ly], zoom [jednostki ekranu / ly], czas strefy t [s]; `frames` klatek co 1/30 s z kamerą
   * jadącą (vx, vy) [ly/s] — ostatnia klatka w (x, y); `ship` — okręt gracza w środku kadru, dziobem wzdłuż ruchu.
   */
  function setup({ x = 0, y = 0, zoom = 190, t = 0, frames = 3, vx = 0, vy = 0, ship = false } = {}) {
    const sv = Math.sqrt(vx * vx + vy * vy);
    for (let i = 0; i < frames; i++) {
      const back = (frames - 1 - i) / 30;
      view.time = t + i / 30;
      view.camX = x - vx * back;
      view.camY = y - vy * back;
      view.zoom = zoom * unit;
      const s = view.ship;
      s.visible = ship ? 1 : 0;
      s.x = view.camX; s.y = view.camY; s.heading = sv > 0 ? Math.atan2(vy, vx) : -0.4; s.speed = sv; s.drive = sv > 0 ? 1 : 0; s.burn = false;
      zoneAt(sector, x, y, view.time, zs);
      view.nebula = zs.nebula;
      view.storm = zs.storm;
      image.update(view, innerWidth, innerHeight, 1);
    }
  }
  api.shot = async (v = {}) => {
    setup(v);
    await new Promise((r) => requestAnimationFrame(r));
    pipeline.render();
    await renderer.backend.device.queue.onSubmittedWorkDone();
    return { nebula: zs.nebula, storm: zs.storm };
  };
  /** Mediana czasu GPU klatki [ms] (pass sceny z MSAA 4 + bloom + wyjście) z `n` klatek kadru; null — brak znaczników. */
  api.gpu = async (v = {}) => {
    const n = v.n || 24;
    const out = [];
    setup(v);
    for (let i = 0; i < n + 4; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      pipeline.render();
      await renderer.backend.device.queue.onSubmittedWorkDone();
      await renderer.resolveTimestampsAsync(THREE.TimestampQuery.RENDER);
      const ms = renderer.info.render.timestamp;
      if (i >= 4 && Number.isFinite(ms) && ms > 0) out.push(ms);
    }
    if (!out.length) return null;
    out.sort((a, b) => a - b);
    return { med: out[out.length >> 1], min: out[0], max: out[out.length - 1], n: out.length };
  };
  api.renderer = renderer;
  await api.shot({ zoom: 30 });
  api.ready = true;
} catch (e) {
  api.error = String(e?.stack || e);
  console.error(e);
}
