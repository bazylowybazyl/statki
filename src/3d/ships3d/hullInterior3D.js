// ============================================================
// WYPIECZONE WNĘTRZE OKRĘTU (2026-12-08, „wnętrze ran”, wariant „przekrój”): plik `assets/ships3d/<model>_wnetrze.bin`
// (skrypt scripts/statki-wnetrze-gry.mjs — format w jego nagłówku: 32 B nagłówka, potem RGBA8 nx·ny·nz, x najszybciej;
// kanały R pancerz, G kratownica, B systemy, A świecenie; róg siatki i oczko w j. modelu gry) → tekstura 3D na model,
// wspólna dla egzemplarzy i wraków (materiał ścian przekroju per model — hullSkin3D.js makeHullSectionMaterial,
// `material.uniforms.interiorVol`). Wczytanie razem z plikami GLB (strona i worker); model bez pliku — wariant „ciemne”.
// ============================================================
import * as THREE from 'three/webgpu';
import { SHIP_GLB_MODELS } from './ships/shipGlb.js';

/** Modele z wypieczonym wnętrzem (nazwa pliku GLB). Prototyp: Bellator (decyzja: najpierw ocena na jednym okręcie). */
export const SHIP_INTERIOR_FILES = Object.freeze(['pancernik-tn']);
export const INTERIOR_MAGIC = 'HFW1';
export const INTERIOR_HEADER = 32;

/** Bufor pliku → { nx, ny, nz, origin: [x, y, z], voxel, data: Uint8Array (RGBA) } albo wyjątek. */
export function parseInteriorVolume(buf) {
  const ab = buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const dv = new DataView(ab);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== INTERIOR_MAGIC) throw new Error(`wnętrze: zła magia ${magic}`);
  const nx = dv.getUint16(4, true), ny = dv.getUint16(6, true), nz = dv.getUint16(8, true), ch = dv.getUint16(10, true);
  if (ch !== 4) throw new Error(`wnętrze: ${ch} kanałów (oczekiwane 4)`);
  const origin = [dv.getFloat32(12, true), dv.getFloat32(16, true), dv.getFloat32(20, true)];
  const voxel = dv.getFloat32(24, true);
  const n = nx * ny * nz * 4;
  if (ab.byteLength < INTERIOR_HEADER + n) throw new Error('wnętrze: plik krótszy niż nagłówek');
  return { nx, ny, nz, origin, voxel, data: new Uint8Array(ab, INTERIOR_HEADER, n) };
}

/** Siatka wokseli ułożona `uklad` kadłuba gry ([skala, dx, dy] — jak placeShipGlbData) — róg i oczko przeskalowane. */
export function placeInteriorVolume(vol, uklad) {
  if (!vol || !uklad) return vol;
  const [sc, dx, dy] = uklad;
  return { ...vol, origin: [vol.origin[0] * sc + dx, vol.origin[1] * sc + dy, vol.origin[2] * sc], voxel: vol.voxel * sc };
}

/** Uniformy obiektu (`userData.vol` siatki ścian): róg siatki, odwrotność rozmiaru siatki w j. modelu. */
export function interiorVolumeRect(vol, out = { o: new THREE.Vector3(), inv: new THREE.Vector3(1, 1, 1) }) {
  out.o.set(vol.origin[0], vol.origin[1], vol.origin[2]);
  out.inv.set(1 / (vol.nx * vol.voxel), 1 / (vol.ny * vol.voxel), 1 / (vol.nz * vol.voxel));
  return out;
}

const _vol = new Map();      // id kadłuba → dane (ułożone)
const _tex = new Map();      // id kadłuba → Data3DTexture
let _loading = null;

/** Dane wnętrza kadłuba albo null. */
export function shipInteriorVolume(id) { return _vol.get(id) || null; }

/** Tekstura 3D wnętrza kadłuba (tworzona raz, wspólna) albo null. */
export function shipInteriorTexture(id) {
  let t = _tex.get(id);
  if (t) return t;
  const v = _vol.get(id);
  if (!v) return null;
  t = new THREE.Data3DTexture(v.data, v.nx, v.ny, v.nz);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  _tex.set(id, t);
  return t;
}

/** Rejestracja (testy, loader). */
export function registerShipInterior(id, vol) { if (vol) _vol.set(id, vol); }

export function shipInteriorUrl(file) {
  return new URL(`../../../assets/ships3d/${file}_wnetrze.bin`, import.meta.url).href;
}

async function fetchArrayBuffer(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
}

/** Wczytuje pliki wnętrz modeli z SHIP_INTERIOR_FILES (raz). Nie odrzuca: brak pliku — ostrzeżenie, wariant „ciemne”. */
export function loadShipInteriors({ fetchFn = fetchArrayBuffer, enabled = true } = {}) {
  if (_loading) return _loading;
  if (!enabled) { _loading = Promise.resolve({ files: [] }); return _loading; }
  const files = new Map();
  _loading = Promise.all(Object.entries(SHIP_GLB_MODELS).filter(([, m]) => SHIP_INTERIOR_FILES.includes(m.file)).map(async ([id, m]) => {
    try {
      let p = files.get(m.file);
      if (!p) { p = fetchFn(shipInteriorUrl(m.file)).then(parseInteriorVolume); files.set(m.file, p); }
      registerShipInterior(id, placeInteriorVolume(await p, m.uklad));
      return { id, ok: true };
    } catch (err) {
      console.warn(`[statki wnętrze] ${m.file}: ${err?.message || err} — wnętrze ran „ciemne”`);
      return { id, ok: false };
    }
  })).then((r) => ({ files: r }));
  return _loading;
}
