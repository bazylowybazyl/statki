// Ławka kafli planet z reguł (`src/3d/planetaReguly/kafleTSL.js`): ile karty kosztuje policzenie gruntu od zera na danej wysokości i ile jeden kafel w locie.
// Sam kernel, bez gry i bez rysowania. Uruchamia ją `scripts/webgpu/reguly-lawka.mjs`.
import * as THREE from 'three/webgpu';
import '../src/3d/tsl/pamiecTypow.js';
import { kafleKuli } from '../src/3d/planetaReguly/kafleTSL.js';
import { zestawRegolitu } from '../src/3d/regolitLot/zestawRegolitu.js';
import { zestawZiemi } from '../src/3d/ziemiaLot/zestawZiemi.js';
import { PROFIL_LUNY, PROFIL_MERKUREGO } from '../src/game/planeta21/profileRegolitu.js';
import { kierunekMiejsca } from '../src/3d/planetaReguly/siecObiektow.js';

const ZESTAWY = { ziemia: zestawZiemi, merkury: () => zestawRegolitu('merkury', PROFIL_MERKUREGO), luna: () => zestawRegolitu('luna', PROFIL_LUNY) };
const L = window.__lawka = { gotowe: false, blad: null };
try {
  const adapter = await navigator.gpu.requestAdapter(), chce = ['maxSampledTexturesPerShaderStage', 'maxStorageBufferBindingSize', 'maxBufferSize', 'maxTextureDimension2D', 'maxComputeInvocationsPerWorkgroup', 'maxComputeWorkgroupStorageSize'];
  const renderer = new THREE.WebGPURenderer({ trackTimestamp: true, requiredLimits: Object.fromEntries(chce.map(n => [n, adapter.limits[n]])) });
  await renderer.init(); renderer.setSize(64, 64);
  const bledy = L.bledy = []; renderer.backend.device.addEventListener('uncapturederror', e => bledy.push(e.error.message));
  const klatka = () => new Promise(requestAnimationFrame), planety = {};
  L.przygotuj = async nazwa => {
    const t0 = performance.now(), zestaw = ZESTAWY[nazwa](), t1 = performance.now(), tekstury = await zestaw.wczytaj(new URL('/', location.href).href), t2 = performance.now();
    let bajtow = 0; for (const t of tekstury) { renderer.initTexture(t); const { width, height, depth = 1 } = t.image; bajtow += width * height * depth * (t.isData3DTexture ? 4 : t.type === THREE.FloatType ? 16 : t.type === THREE.HalfFloatType ? (t.format === THREE.RedFormat ? 2 : 8) : t.format === THREE.RedFormat ? 1 : 4) * (t.generateMipmaps ? 4 / 3 : 1); }
    const kafle = kafleKuli(nazwa, zestaw, zestaw.dane.R); kafle.warm(renderer); await renderer.backend.device.queue.onSubmittedWorkDone(); const t3 = performance.now(); kafle.stan.dane = true; planety[nazwa] = { zestaw, kafle };
    return { graf: t1 - t0, dane: t2 - t1, kompilacja: t3 - t2, liczbyMB: bajtow / 1e6 };
  };
  /** Kadr od zera: kafle jednej wysokości, klatka po klatce, aż będzie komplet. Czas samego kernela ze znaczników karty. */
  L.kadr = async (nazwa, { lon, lat, wys, slonce = [lon + 40, lat / 2], szer = 2560, wysPx = 1440 }) => {
    const { zestaw, kafle } = planety[nazwa], R = zestaw.dane.R, c = new THREE.Vector3(...kierunekMiejsca(lon, lat)), kam = new THREE.PerspectiveCamera(50, szer / wysPx, 1, 1e9);
    zestaw.dane.slonce.value.set(...kierunekMiejsca(...slonce)); const oko = c.clone().multiplyScalar(R + wys); kam.position.copy(oko); kam.up.set(0, 1, 0); kam.lookAt(0, 0, 0); kam.updateMatrixWorld();
    kafle.cpu.wyczysc(); let kafli = 0, ms = 0, klatek = 0, najw = 0; const start = performance.now();
    for (let i = 0; i < 60; i++) {
      await klatka(); kafle.widok(oko, kam.quaternion, kam.projectionMatrix, wysPx); renderer.info.frame++; const n = kafle.krok(renderer, start + i * 16);
      const t = n ? await renderer.resolveTimestampsAsync(THREE.TimestampQuery.COMPUTE) : 0;
      if (n) { kafli += n; ms += t; klatek++; najw = Math.max(najw, t / n); } else if (i > 2) break;
    }
    return { kafli, ms, klatek, naKafel: ms / Math.max(1, kafli), najdrozszy: najw, mb: kafle.stan.mb };
  };
  L.gotowe = true; document.getElementById('stan').textContent = 'Gotowe';
} catch (e) { L.blad = String(e.stack || e); }
