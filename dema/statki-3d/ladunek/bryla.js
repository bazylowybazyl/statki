// Generator statków 3D — ŁADUNEK RUDY: kształt bryłki (moduł czysty; three tylko do atrybutów — `geometriaBryly`).
//
// SKĄD: kopia generatora bryłek „fizycznej rudy” huty — `dema/ring-dzielnice/huta/ruda/obraz.js` (`rng`, `hullFaces`,
// `chunkShape`, `ANIS`, `chunkGeometry`; 2026-11-14). Tamten moduł nie eksportuje tych funkcji, a plików huty demo statków
// nie zmienia (należą do innych sesji) — stąd kopia co do wzoru: wypukły wielościan o płaskich ścianach (otoczka `ile`
// punktów na zniekształconej kuli, 2 · ile − 4 ściany), cztery kroje w jednym buforze z przeplotem (zwarty, płyta,
// słupek, klin — `position`, `aP1`, `aP2`, `aP3`; wybór bitami cech ziarna z `rudy.js`), największy promień 1.
// Różnica: domyślnie 8 punktów (12 ścian) — huta ma 11 z bliska / 6 z daleka; ziarna ładunku są w kadrze małe i jest ich
// do kilkunastu tysięcy w locie.
import * as THREE from 'three/webgpu';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ściany otoczki wypukłej (trójkąty, przeciwnie do wskazówek z zewnątrz) albo null, gdy punkty są zdegenerowane. */
export function hullFaces(p) {
  const n = p.length;
  const faces = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const ax = p[j][0] - p[i][0], ay = p[j][1] - p[i][1], az = p[j][2] - p[i][2];
        const bx = p[k][0] - p[i][0], by = p[k][1] - p[i][1], bz = p[k][2] - p[i][2];
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (nl < 1e-4) return null;
        let pos = 0, neg = 0;
        for (let m = 0; m < n; m++) {
          if (m === i || m === j || m === k) continue;
          const d = ((p[m][0] - p[i][0]) * nx + (p[m][1] - p[i][1]) * ny + (p[m][2] - p[i][2]) * nz) / nl;
          if (d > 0.012) pos++; else if (d < -0.012) neg++; else return null;
        }
        if (pos && neg) continue;
        faces.push(pos ? [i, k, j] : [i, j, k]);
      }
    }
  }
  return faces;
}

/** Bryłka: `count` punktów na zniekształconej kuli (osie `anis`) → Float32Array trójkątów (9 na ścianę), promień ≤ 1. */
export function chunkShape(seed, count, anis) {
  const rnd = rng(seed);
  const spread = count > 9 ? 0.72 : 0.62;
  for (let attempt = 0; attempt < 4000; attempt++) {
    const pts = [];
    let guard = 0;
    while (pts.length < count && guard++ < 400) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const d = [Math.cos(a) * s, u, Math.sin(a) * s];
      let ok = true;
      for (const q of pts) if (q.d[0] * d[0] + q.d[1] * d[1] + q.d[2] * d[2] > spread) { ok = false; break; }
      if (!ok) continue;
      const r = 0.74 + 0.26 * rnd();
      pts.push({ d, p: [d[0] * r * anis[0], d[1] * r * anis[1], d[2] * r * anis[2]] });
    }
    if (pts.length < count) continue;
    const p = pts.map((q) => q.p);
    const faces = hullFaces(p);
    if (!faces || faces.length !== 2 * count - 4) continue;
    const c = [0, 0, 0];
    for (const q of p) { c[0] += q[0] / count; c[1] += q[1] / count; c[2] += q[2] / count; }
    let rmax = 0;
    for (const q of p) { q[0] -= c[0]; q[1] -= c[1]; q[2] -= c[2]; rmax = Math.max(rmax, Math.hypot(q[0], q[1], q[2])); }
    const out = new Float32Array(faces.length * 9);
    let w = 0;
    for (const f of faces) for (const v of f) { out[w++] = p[v][0] / rmax; out[w++] = p[v][1] / rmax; out[w++] = p[v][2] / rmax; }
    return out;
  }
  throw new Error('ładunek rudy: nie udało się wylosować bryłki');
}

/** Cztery kroje jak w hucie: zwarty, płyta, słupek, klin. */
export const ANIS = Object.freeze([[1.0, 0.8, 0.92], [1.16, 0.5, 0.86], [0.8, 1.0, 0.68], [1.22, 0.64, 0.5]]);

/** Dane bryłki: { verts, data } — Float32Array z przeplotem (4 kroje × xyz na wierzchołek). Czyste (Node). */
export function daneBryly(count = 8, seed = 7331) {
  const shapes = ANIS.map((a, i) => chunkShape(seed + i * 977, count, a));
  const verts = shapes[0].length / 3;
  const data = new Float32Array(verts * 12);
  for (let v = 0; v < verts; v++) for (let s = 0; s < 4; s++) for (let k = 0; k < 3; k++) data[v * 12 + s * 3 + k] = shapes[s][v * 3 + k];
  return { verts, data };
}

/** Geometria instancji bryłki (atrybuty `position`, `aP1`, `aP2`, `aP3` z jednego bufora z przeplotem). */
export function geometriaBryly(count = 8, seed = 7331) {
  const { verts, data } = daneBryly(count, seed);
  const buf = new THREE.InterleavedBuffer(data, 12);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0));
  g.setAttribute('aP1', new THREE.InterleavedBufferAttribute(buf, 3, 3));
  g.setAttribute('aP2', new THREE.InterleavedBufferAttribute(buf, 3, 6));
  g.setAttribute('aP3', new THREE.InterleavedBufferAttribute(buf, 3, 9));
  g.instanceCount = 1;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  g.userData.wierzcholki = verts;
  return g;
}
