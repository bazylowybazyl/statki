// src/3d/surfaceColor.js
//
// BARWA POWIERZCHNI CIAŁA pod pył uderzeń (2026-10-20, prośba użytkownika: „popraw KOLOR pyłu = upada na czerwone?
// czerwony pył, upada na szare (Merkury) szary pył itp.”). Ciało, w które uderzają bryły (dziś planetoida Hidalgo pod
// bazą piratów — pirateRock3D.js), daje ŹRÓDŁO BARWY: kopię swojej mapy koloru na CPU (zmniejszoną do SURFACE_MAP_W ×
// SURFACE_MAP_H, liniowe RGB — jak materiał po dekodowaniu sRGB) i obiekt sceny, którego układ lokalny to kula three
// (SphereGeometry). Obraz uderzeń (pirateRockImpactFx.js — RockImpactFx.setSurface) i kurz osady (pirateRockFx3D.js)
// pytają źródło o barwę w punkcie sceny i liczą z niej albedo pyłu, odłamków i gazu (surfaceDust) — same WARTOŚCI
// (rekordy cząstek, tint domeny gazu), bez nowych grafów i pipeline'ów. Inne ciało (planeta, księżyc — mapy w
// planetMaps.js, np. szary Merkury): createSphereSurfaceColor z jego siatką i mapą — obraz uderzeń bez zmian.
// Bez DOM i window: obraz przez canvas2d.js (OffscreenCanvas — działa w workerze renderu).
import * as THREE from 'three/webgpu';
import { createCanvas2D, loadImageBitmap } from './canvas2d.js';

/** Rozmiar kopii mapy na CPU (równoodległościowa 2:1; piksel na kuli r 32 km ≈ 0,8 km). */
export const SURFACE_MAP_W = 256;
export const SURFACE_MAP_H = 128;

/**
 * Barwy pyłu z barwy powierzchni (strojenie domyślne; ciało nadpisuje polami `look` swojego źródła). Jednostka — albedo
 * liniowe jak mapa koloru materiału. Drobny pył jest jaśniejszy i lekko mniej nasycony niż skała, z której pochodzi;
 * lodowe ciało — pył bielszy (ice).
 */
export const SURFACE_DUST_TUNE = {
  dust: 1.25,                   // pył, kłęby, pierścień: barwa odbarwiona o desat × dust
  desat: 0.12,
  chunk: 0.5,                   // odłamki skały w locie (ciemne bryłki na tle pyłu)
  // albedo gazu obłoku = pył z nasyceniem × gasSat (od luminancji), × gas: gaz świeci mocniejszym i neutralnym światłem
  // reżysera wybuchów (bez barwy słońca skały) — bez tego obłok czerwonej skały wychodził bladoróżowy (A/B 2026-10-20:
  // najjaśniejsze piksele obłoku 142, 113, 99 przy skale 96, 57, 39)
  gas: 0.66,
  gasSat: 1.8,
  ice: 0,                       // udział lodu w pyle (0..1)
  iceColor: [0.62, 0.66, 0.72],
  dustMax: 0.85
};

/**
 * Barwy uderzenia z barwy powierzchni S [r, g, b] (liniowe): out.dust — pył (cząstki, kłąb lądowania odłamka), out.chunk
 * — odłamki skały, out.gas — albedo gazu domeny (tint = gas / albedo sadzy gazu; szara skała — szary gaz). look — pola
 * SURFACE_DUST_TUNE ciała.
 * Bez alokacji (out z tablicami dust, chunk, gas).
 */
export function surfaceDust(S, look, out) {
  const T = SURFACE_DUST_TUNE;
  const k = look?.dust ?? T.dust, ds = look?.desat ?? T.desat, kc = look?.chunk ?? T.chunk, kg = look?.gas ?? T.gas;
  const gs = look?.gasSat ?? T.gasSat;
  const ice = Math.min(1, Math.max(0, look?.ice ?? T.ice));
  const ic = look?.iceColor || T.iceColor;
  const dmax = look?.dustMax ?? T.dustMax;
  const L = 0.2126 * S[0] + 0.7152 * S[1] + 0.0722 * S[2];
  for (let i = 0; i < 3; i++) {
    let d = (S[i] + (L - S[i]) * ds) * k;
    d += (ic[i] - d) * ice;
    d = Math.min(dmax, Math.max(0, d));
    out.dust[i] = d;
    out.chunk[i] = Math.min(dmax, Math.max(0, S[i] * kc));
  }
  const Ld = 0.2126 * out.dust[0] + 0.7152 * out.dust[1] + 0.0722 * out.dust[2];
  for (let i = 0; i < 3; i++) out.gas[i] = Math.max(0, Ld + (out.dust[i] - Ld) * gs) * kg;
  return out;
}

/** Nowy wynik surfaceDust (tablice na stałe — bez alokacji przy kolejnych wywołaniach). */
export function createSurfaceDustOut() {
  return { dust: [0, 0, 0], chunk: [0, 0, 0], gas: [0, 0, 0] };
}

let _srgbLut = null;
function srgbLut() {
  if (_srgbLut) return _srgbLut;
  _srgbLut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    _srgbLut[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  return _srgbLut;
}

/**
 * Mapa koloru na CPU: liniowe RGB (Float32Array w·h·3), wiersz 0 = GÓRA obrazu (v = 1 — tekstura z flipY, jak materiał).
 */
export class SurfaceColorMap {
  constructor(w, h, rgb) {
    this.w = w | 0;
    this.h = h | 0;
    this.rgb = rgb;
  }

  /** Z bajtów RGBA sRGB (getImageData) — dekodowanie sRGB → liniowe. */
  static fromRgba8(w, h, data) {
    const lut = srgbLut();
    const n = w * h;
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      rgb[i * 3] = lut[data[i * 4]];
      rgb[i * 3 + 1] = lut[data[i * 4 + 1]];
      rgb[i * 3 + 2] = lut[data[i * 4 + 2]];
    }
    return new SurfaceColorMap(w, h, rgb);
  }

  /** Dokłada wgt × barwę w (u, v) do out (dwuliniowo; u zawija się, v przycięte). */
  accum(u, v, wgt, out) {
    const W = this.w, H = this.h, A = this.rgb;
    let x = (u - Math.floor(u)) * W - 0.5;
    const y = Math.min(H - 1, Math.max(0, (1 - v) * H - 0.5));
    if (x < 0) x += W;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const x1 = (x0 + 1) % W, y1 = Math.min(H - 1, y0 + 1);
    const a = (y0 * W + x0) * 3, b = (y0 * W + x1) * 3, c = (y1 * W + x0) * 3, d = (y1 * W + x1) * 3;
    const w00 = (1 - fx) * (1 - fy) * wgt, w10 = fx * (1 - fy) * wgt, w01 = (1 - fx) * fy * wgt, w11 = fx * fy * wgt;
    out[0] += A[a] * w00 + A[b] * w10 + A[c] * w01 + A[d] * w11;
    out[1] += A[a + 1] * w00 + A[b + 1] * w10 + A[c + 1] * w01 + A[d + 1] * w11;
    out[2] += A[a + 2] * w00 + A[b + 2] * w10 + A[c + 2] * w01 + A[d + 2] * w11;
    return out;
  }
}

/** Zmniejszona kopia mapy z adresu (Promise<SurfaceColorMap>) — createImageBitmap ze zmianą rozmiaru, kanwa 2D. */
export function loadSurfaceColorMap(url, w = SURFACE_MAP_W, h = SURFACE_MAP_H) {
  return loadImageBitmap(url, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }).then((bmp) => {
    const cv = createCanvas2D(w, h);
    const ctx = cv && cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('surfaceColor: brak kanwy 2D');
    ctx.drawImage(bmp, 0, 0, w, h);
    if (typeof bmp.close === 'function') bmp.close();
    return SurfaceColorMap.fromRgba8(w, h, ctx.getImageData(0, 0, w, h).data);
  });
}

// pierścienie próbek średniej (ułamek promienia, liczba, waga jednej próbki): środek 0,2 + 4 × 0,1 + 8 × 0,05
const RINGS = [[0.5, 4, 0.1], [1, 8, 0.05]];
const _v = new THREE.Vector3();

/**
 * Źródło barwy KULI z mapą równoodległościową w konwencji SphereGeometry three (punkt lokalny d: θ = acos(d.y),
 * φ = atan2(d.z, −d.x), u = φ / 2π, v = 1 − θ / π): `object` — obiekt sceny, którego układ lokalny to kula (siatka
 * skały / planety: pozycja, obrót, skala = promień), mapa — SurfaceColorMap albo Promise (do wczytania źródło nie jest
 * gotowe: colorAt → false, obraz uderzeń bierze barwy domyślne), `look` — strojenie pyłu ciała (pola SURFACE_DUST_TUNE).
 */
export class SphereSurfaceColor {
  constructor({ object, map = null, look = null } = {}) {
    this.object = object || null;
    this.look = look;
    this.map = null;
    this._inv = new THREE.Matrix4();
    this._last = new Float64Array(16).fill(NaN);
    this._scale = 1;
    if (map && typeof map.then === 'function') {
      map.then((m) => { this.map = m || null; }, (err) => console.warn('[surfaceColor] mapa koloru:', err));
    } else this.map = map || null;
  }

  get ready() { return !!(this.map && this.object); }

  /**
   * Barwa powierzchni (liniowe RGB mapy) w punkcie sceny (x, y, z) — kierunek od środka kuli, średnia po kole promienia
   * r [j.] na powierzchni (13 próbek; r ≤ 0 — jedna). out[0..2]; false — źródło niegotowe.
   */
  colorAt(x, y, z, r, out) {
    if (!this.map || !this.object) return false;
    const o = this.object;
    o.updateWorldMatrix(true, false);
    const me = o.matrixWorld.elements;
    let same = true;
    for (let i = 0; i < 16; i++) if (me[i] !== this._last[i]) { same = false; break; }
    if (!same) {
      this._inv.copy(o.matrixWorld).invert();
      for (let i = 0; i < 16; i++) this._last[i] = me[i];
      this._scale = Math.sqrt(me[0] * me[0] + me[1] * me[1] + me[2] * me[2]) || 1;
    }
    _v.set(x, y, z).applyMatrix4(this._inv);
    const l = _v.length();
    if (!(l > 1e-9)) return false;
    const dx = _v.x / l, dy = _v.y / l, dz = _v.z / l;
    out[0] = 0; out[1] = 0; out[2] = 0;
    const ang = r > 0 ? Math.min(0.5, r / this._scale) : 0;
    if (!(ang > 0)) { this._tap(dx, dy, dz, 1, out); return true; }
    this._tap(dx, dy, dz, 0.2, out);
    // baza styczna w punkcie (oś o najmniejszej składowej)
    let ax = 0, ay = 0, az = 0;
    if (Math.abs(dx) < 0.6) ax = 1; else if (Math.abs(dy) < 0.6) ay = 1; else az = 1;
    let t1x = ay * dz - az * dy, t1y = az * dx - ax * dz, t1z = ax * dy - ay * dx;
    const tl = Math.sqrt(t1x * t1x + t1y * t1y + t1z * t1z) || 1;
    t1x /= tl; t1y /= tl; t1z /= tl;
    const t2x = dy * t1z - dz * t1y, t2y = dz * t1x - dx * t1z, t2z = dx * t1y - dy * t1x;
    for (let k = 0; k < RINGS.length; k++) {
      const [f, n, w] = RINGS[k];
      const a = ang * f;
      for (let j = 0; j < n; j++) {
        const th = (j + 0.5 * k) * (Math.PI * 2 / n);
        const c = Math.cos(th) * a, s = Math.sin(th) * a;
        this._tap(dx + t1x * c + t2x * s, dy + t1y * c + t2y * s, dz + t1z * c + t2z * s, w, out);
      }
    }
    return true;
  }

  _tap(x, y, z, w, out) {
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    const theta = Math.acos(Math.min(1, Math.max(-1, y / l)));
    let phi = Math.atan2(z / l, -x / l);
    if (phi < 0) phi += Math.PI * 2;
    this.map.accum(phi / (Math.PI * 2), 1 - theta / Math.PI, w, out);
  }
}

/**
 * Źródło barwy kuli z mapą z adresu (np. PLANET_MAPS.mercury.day, SMALL_BODY_MAPS.hidalgo.day) albo gotową mapą (`map`).
 * object — siatka kuli w scenie; look — strojenie pyłu ciała.
 */
export function createSphereSurfaceColor({ object, url = null, map = null, look = null, w = SURFACE_MAP_W, h = SURFACE_MAP_H } = {}) {
  return new SphereSurfaceColor({ object, look, map: map || (url ? loadSurfaceColorMap(url, w, h) : null) });
}
