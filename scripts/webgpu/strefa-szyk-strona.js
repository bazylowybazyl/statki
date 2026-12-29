// Strona robocza narzędzia `scripts/webgpu/strefa-szyk.mjs`: SAM obraz strefy (`ZoneImage` — ten sam moduł co gra) z
// postem jak gra, a JEDNA flota prowadzona scenariuszem (zakręt, ruszanie, hamowanie, postój) — serie klatek ruchu
// okrętów flot (src/render/zoneFleetMotion.js; reguła `strefa-obraz` § „Ruch okrętów flot”). Nie jest częścią gry ani demem.
//   ?szyk=stary|nowy  ?seed=<ziarno>
//   API: window.__szyk.begin({ kind, scenario, zoom, follow }) → { fleet, steps }; advance(s) — symulacja klatkami
//   1/60 s; draw() — rysunek ostatniej klatki; cost({ zoom, frames }) — cały sektor w ruchu: mediana CPU `update` [ms]
//   i GPU klatki [ms].
import * as THREE from 'three/webgpu';
import '../../src/3d/three/zgodnosc.js';
import { pass, vec3, vec4, max, nodeObject } from 'three/tsl';
import { ZoneImage } from '/src/3d/sector/zoneImage.js';
import { configureCloudNoiseTexture } from '/src/3d/sector/zoneClouds.js';
import { CLOUD_NOISE } from '/src/3d/sector/zoneCloudNoise.js';
import { zoneBakeUnits, ZONE_BAKE_DIR } from '/src/3d/sector/zoneBakeStamp.js';
import { generateSector, createFleets, CORE_FACTIONS, FLEET_KINDS } from '/src/game/sector/index.js';
import { SECTOR_SEED } from '/src/data/starSystems.js';
import { createZoneViewState } from '/src/render/zoneFrame.js';
import { zoneScreenUnit } from '/src/render/zoneScreen.js';
import { BloomGry } from '/src/3d/tsl/postGry.js';
import { BLOOM_DEFAULTS } from '/src/3d/bloomConfig.js';
import { acesGry, linearDoSrgb } from '/src/3d/tsl/kolorGry.js';

const Q = new URLSearchParams(location.search);
const api = { ready: false, error: null };
window.__szyk = api;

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

/** Scenariusze: prędkość i obrót floty z czasu [s] (k — rodzaj floty z FLEET_KINDS). */
const SCEN = {
  // przelot, potem najostrzejszy zakręt floty przez ~165°, potem prosto
  zakret: { T: 13, plan: (t, k, s) => ({ v: k.speed, w: t > 2 && t < 2 + 2.9 / k.turn ? k.turn : 0 }) },
  // postój 3 s, ruszanie z przyspieszeniem rodzaju do prędkości przelotowej
  ruszanie: { T: 10, plan: (t, k, s) => ({ v: t < 3 ? 0 : Math.min(k.speed, s.v + k.accel / 60), w: 0 }) },
  // przelot 2 s, hamowanie z przyspieszeniem rodzaju do zera (przy układzie), postój
  hamowanie: { T: 14, plan: (t, k, s) => ({ v: t < 2 ? k.speed : Math.max(0, s.v - k.accel / 60), w: 0 }) },
  // flota stojąca przy układzie — dryf okrętów
  postoj: { T: 24, plan: () => ({ v: 0, w: 0 }) },
  // SPOTKANIE (kontakt ≤ 0,35 ly): banda i konwój lecą naprzeciw, hamują 0,1 ly od siebie obok Atlasa; od 9 s czas
  // strefy STOI (rozmowa), od 12 s rusza dalej
  spotkanie: { T: 16, meet: true, plan: (t, k, s) => ({ v: t < 4 ? k.speed : Math.max(0, s.v - k.accel / 60), w: 0 }) }
};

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
  const image = new ZoneImage(renderer, sector, fleets, { szyk: Q.get('szyk') || '' });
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

  const F = fleets.fleets;
  const view = createZoneViewState(F.length, sector.systems.length);
  view.explore.fill(2);
  const unit = zoneScreenUnit(innerHeight);
  view.unit = unit;
  F.forEach((f, i) => {
    view.fleetFaction[i] = CORE_FACTIONS.indexOf(f.faction);
    view.fleetMode[i] = 1;
  });
  const S = { fi: 0, x: 0, y: 0, h: 0, v: 0, t: 0, t0: 0, scen: null, k: null, zoom: 190, follow: true, camX: 0, camY: 0, meet: null };
  let clock = 100;

  function frame(dt) {
    // spotkanie: zegar strefy stoi od 9 do 12 s scenariusza (rozmowa), klatki obrazu idą dalej
    const stand = S.meet && S.t >= 9 && S.t < 12;
    if (!stand) clock += dt;
    if (S.meet) {
      const M = S.meet;
      for (const f of M.fl) {
        const p = S.scen.plan(S.t, f.k, f);
        if (!stand) {
          f.v = p.v;
          f.x += Math.cos(f.h) * f.v * dt;
          f.y += Math.sin(f.h) * f.v * dt;
        }
        view.fleetX[f.i] = f.x; view.fleetY[f.i] = f.y; view.fleetHeading[f.i] = f.h; view.fleetSpeed[f.i] = stand ? 0 : f.v;
      }
      S.t += dt;
      view.time = clock;
      view.camX = S.camX; view.camY = S.camY;
      view.zoom = S.zoom * unit;
      const sh = view.ship;
      sh.visible = 1; sh.x = M.ax; sh.y = M.ay; sh.heading = -1.2; sh.speed = 0; sh.drive = 0; sh.burn = false;
      image.update(view, innerWidth, innerHeight, 1);
      return;
    }
    if (S.scen) {
      const p = S.scen.plan(S.t, S.k, S);
      S.v = p.v;
      S.h += p.w * dt;
      S.x += Math.cos(S.h) * S.v * dt;
      S.y += Math.sin(S.h) * S.v * dt;
      S.t += dt;
      view.fleetX[S.fi] = S.x;
      view.fleetY[S.fi] = S.y;
      view.fleetHeading[S.fi] = S.h;
      view.fleetSpeed[S.fi] = S.v;
    }
    view.time = clock;
    view.camX = S.follow ? S.x : S.camX;
    view.camY = S.follow ? S.y : S.camY;
    view.zoom = S.zoom * unit;
    view.ship.visible = 0;
    image.update(view, innerWidth, innerHeight, 1);
  }

  api.begin = ({ kind = 'patrol', scenario = 'zakret', zoom = 190, follow = true, nth = 0 } = {}) => {
    const idx = F.map((f, i) => i).filter((i) => F[i].kind === kind);
    S.fi = idx[Math.min(nth, idx.length - 1)];
    const f = F[S.fi];
    S.scen = SCEN[scenario];
    S.k = FLEET_KINDS[kind];
    S.x = f.x; S.y = f.y; S.h = -0.35; S.t = 0;
    S.v = scenario === 'ruszanie' || scenario === 'postoj' ? 0 : S.k.speed;
    S.zoom = zoom;
    S.follow = follow;
    // hamowanie: kamera stoi w punkcie zatrzymania (droga hamowania v² / 2a + 2 s przelotu)
    const stop = scenario === 'hamowanie' ? S.k.speed * 2 + (S.k.speed * S.k.speed) / (2 * S.k.accel) : 0;
    S.camX = f.x + Math.cos(S.h) * stop * 0.8;
    S.camY = f.y + Math.sin(S.h) * stop * 0.8;
    for (let i = 0; i < F.length; i++) view.fleetVisible[i] = i === S.fi ? 1 : 0;
    S.meet = null;
    if (S.scen.meet) {
      // banda (ten rodzaj) z lewej, konwój z prawej; spotkanie w punkcie floty A, Atlas 0,12 ly obok
      const ib = F.findIndex((g) => g.kind === 'trade');
      const cx = f.x;
      const cy = f.y;
      const kb = FLEET_KINDS.trade;
      const run = (k) => k.speed * 4 + (k.speed * k.speed) / (2 * k.accel);
      const A = { i: S.fi, k: S.k, x: cx - 0.05 - run(S.k), y: cy, h: 0, v: S.k.speed };
      const B = { i: ib, k: kb, x: cx + 0.05 + run(kb), y: cy + 0.02, h: Math.PI, v: kb.speed };
      S.meet = { fl: [A, B], ax: cx + 0.01, ay: cy + 0.12 };
      view.fleetVisible[ib] = 1;
      S.camX = cx; S.camY = cy + 0.04; S.follow = false;
      for (const g of S.meet.fl) { view.fleetX[g.i] = g.x; view.fleetY[g.i] = g.y; view.fleetHeading[g.i] = g.h; view.fleetSpeed[g.i] = g.v; }
      clock += 5;
      S.t = 0;
      frame(0);
      return { fleet: S.fi, ships: null, T: S.scen.T, szyk: image.fleets.szyk };
    }
    view.fleetX[S.fi] = S.x; view.fleetY[S.fi] = S.y; view.fleetHeading[S.fi] = S.h; view.fleetSpeed[S.fi] = S.v;
    // przerwa zegara: okręty stają na miejscach (wejście floty w kadr)
    clock += 5;
    frame(0);
    return { fleet: S.fi, ships: image.fleets.motion ? image.fleets.motion.rowStart[S.fi + 1] - image.fleets.motion.rowStart[S.fi] : null, T: S.scen.T, szyk: image.fleets.szyk };
  };
  api.advance = (sec) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) frame(1 / 60); return S.t; };
  api.draw = async () => {
    await new Promise((r) => requestAnimationFrame(r));
    pipeline.render();
    await renderer.backend.device.queue.onSubmittedWorkDone();
    return true;
  };
  /** Koszt: cały sektor widoczny, floty lecą swoimi kursami; mediana CPU `image.update` i GPU klatki z `frames`. */
  api.cost = async ({ zoom = 0, frames = 40 } = {}) => {
    S.scen = null;
    const B = sector.bounds;
    const fit = Math.min(innerWidth / (B.x1 - B.x0), innerHeight / (B.y1 - B.y0)) / unit;
    S.zoom = zoom || fit;
    S.follow = false;
    S.camX = (B.x0 + B.x1) / 2; S.camY = (B.y0 + B.y1) / 2;
    F.forEach((f, i) => {
      view.fleetVisible[i] = 1;
      view.fleetX[i] = f.x; view.fleetY[i] = f.y; view.fleetHeading[i] = (i * 2.4) % 6.283; view.fleetSpeed[i] = FLEET_KINDS[f.kind].speed;
    });
    const move = (dt) => F.forEach((f, i) => {
      view.fleetHeading[i] += 0.2 * dt;
      view.fleetX[i] += Math.cos(view.fleetHeading[i]) * view.fleetSpeed[i] * dt;
      view.fleetY[i] += Math.sin(view.fleetHeading[i]) * view.fleetSpeed[i] * dt;
    });
    const cpu = [];
    const gpu = [];
    for (let i = 0; i < frames + 6; i++) {
      move(1 / 60);
      const t0 = performance.now();
      frame(1 / 60);
      const c = performance.now() - t0;
      await new Promise((r) => requestAnimationFrame(r));
      pipeline.render();
      await renderer.backend.device.queue.onSubmittedWorkDone();
      await renderer.resolveTimestampsAsync(THREE.TimestampQuery.RENDER);
      const g = renderer.info.render.timestamp;
      if (i >= 6) { cpu.push(c); if (Number.isFinite(g) && g > 0) gpu.push(g); }
    }
    const med = (a) => { if (!a.length) return null; a.sort((x, y) => x - y); return a[a.length >> 1]; };
    return { zoom: S.zoom, cpuMs: med(cpu), gpuMs: med(gpu), n: cpu.length };
  };
  api.ready = true;
} catch (e) {
  api.error = String(e?.stack || e);
  console.error(e);
}
