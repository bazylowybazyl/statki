// Tekstury pierścieni: profil planety (RGBA16F: albedo liniowe + krycie, R8: udział pyłu) i wspólny szum ziarna.
import * as THREE from 'three/webgpu';
import { profilPlanety } from '../../game/pierscienie/uklad.js';
import { hasz } from '../../game/pierscienie/profil.js';
import { BOK_SZUMU, klebySzumu } from '../../game/pierscienie/szum.js';

const PROFILE = new Map();
/** { profil, pyl } planety; jeden egzemplarz na planetę (dysk i cień na kuli czytają tę samą teksturę). */
export function teksturyProfilu(id) {
  let t = PROFILE.get(id);
  if (t) return t;
  const p = profilPlanety(id), n = p.n, a = new Uint16Array(n * 4), b = new Uint8Array(n), H = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < n; i++) {
    a[i * 4] = H(p.barwa[i * 3]); a[i * 4 + 1] = H(p.barwa[i * 3 + 1]); a[i * 4 + 2] = H(p.barwa[i * 3 + 2]); a[i * 4 + 3] = H(p.krycie[i]);
    b[i] = Math.round(255 * (1 - p.bryly[i]));
  }
  const profil = new THREE.DataTexture(a, n, 1, THREE.RGBAFormat, THREE.HalfFloatType), pyl = new THREE.DataTexture(b, n, 1, THREE.RedFormat);
  profil.name = `Pierscienie:profil:${id}`; pyl.name = `Pierscienie:pyl:${id}`;
  for (const x of [profil, pyl]) {
    x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.generateMipmaps = true;
    x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; x.anisotropy = 1; x.needsUpdate = true;
  }
  PROFILE.set(id, t = { profil, pyl });
  return t;
}

const LUKI_N = 4096, LUKI = new Map();
/** Łuki pierścienia wzdłuż obwodu (R8, kąt 0…2π w osiach dysku), 1 = najmocniejszy łuk wiersza; brzegi miękkie, wnętrze w grudkach. */
export function teksturaLukow(w) {
  if (!w.luki.length) return null;
  let t = LUKI.get(w);
  if (t) return t;
  const naj = Math.max(...w.luki.map((l) => l[2])), d = new Uint8Array(LUKI_N);
  for (let i = 0; i < LUKI_N; i++) {
    const kat = (i + 0.5) / LUKI_N * 360;
    let s = 0;
    for (const [srodek, szer, sila] of w.luki) {
      const x = Math.abs(((kat - srodek + 540) % 360) - 180) / (szer / 2);
      if (x < 1.3) { const b = Math.min(1, (1.3 - x) / 0.5); s = Math.max(s, sila / naj * b * b * (3 - 2 * b) * (0.72 + 0.28 * hasz(w.ziarno, Math.floor(kat * 4)))); }
    }
    d[i] = Math.round(255 * s);
  }
  t = new THREE.DataTexture(d, LUKI_N, 1, THREE.RedFormat);
  t.name = 'Pierscienie:luki'; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  LUKI.set(w, t);
  return t;
}
export const silaLukow = (w) => w.luki.reduce((m, l) => Math.max(m, l[2]), 0);

let SZUM = null;
/** Szum 512² bez szwu: R — kłęby (6 oktaw, średnia 0,5), G — grudki: losowo rozrzucone krople różnej wielkości (bez siatki komórek). */
export function szumZiarna() {
  if (SZUM) return SZUM;
  const N = BOK_SZUMU, kan = [klebySzumu()];
  const g = new Float32Array(N * N);
  for (let q = 0; q < 5200; q++) {
    const x0 = hasz(501, q) * N, y0 = hasz(502, q) * N, r = 1.6 / Math.sqrt(0.012 + 0.988 * hasz(503, q)), w = 0.35 + 0.65 * hasz(504, q), R = Math.ceil(r * 2.2);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const X = Math.floor(x0) + x, Y = Math.floor(y0) + y, dx = X + 0.5 - x0, dy = Y + 0.5 - y0, e = w * Math.exp(-(dx * dx + dy * dy) / (r * r));
      const i = ((Y % N) + N) % N * N + ((X % N) + N) % N;
      if (e > g[i]) g[i] = e;
    }
  }
  kan.push(g);
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { for (let k = 0; k < 2; k++) d[i * 4 + k] = Math.max(0, Math.min(255, Math.round(kan[k][i] * 255))); d[i * 4 + 3] = 255; }
  SZUM = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  SZUM.name = 'Pierscienie:szum'; SZUM.wrapS = SZUM.wrapT = THREE.RepeatWrapping;
  SZUM.minFilter = THREE.LinearMipmapLinearFilter; SZUM.magFilter = THREE.LinearFilter; SZUM.generateMipmaps = true; SZUM.anisotropy = 4; SZUM.needsUpdate = true;
  return SZUM;
}
