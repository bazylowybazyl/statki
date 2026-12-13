// Demo „okręt na szkielecie z płytami” — SZKIELET JAKO LINIE (widok „Szkielet” / „Oba”).
//
// Jedna siatka `LineSegments` (jeden rysunek): każda belka szkieletu to dwa odcinki od końców do środka (belka zerwana
// = dwa kikuty przy swoich węzłach, czerwone, po 35% długości SPOCZYNKOWEJ w stronę drugiego końca — końce bywają
// daleko od siebie po rozpadzie, a kikut z 35% bieżącej odległości rysował promieniste kreski 100–200 j., 12-09). Barwy klas
// (główna jasna, drugorzędna niebieska, trzeciorzędna ciemniejsza, łącznik zielonkawy, stężenie fiolet przygaszony),
// belka uplastyczniona: od żółci (0,5%) do pomarańczu (≥ 6% trwałego odkształcenia), zerwana — czerwień ponad progiem
// bloomu. Pozycje w ramie M (grupa wspólna z płytami). Bufory przepisywane tylko, gdy ciało się ruszyło.
import * as THREE from 'three/webgpu';
import { attribute, vec4 } from 'three/tsl';
import { K } from '../../../src/okrety-szkielet/fizyka/szkielet.js';

const BARWY = [
  [0.85, 0.9, 0.95],    // główna
  [0.35, 0.62, 1.0],    // drugorzędna
  [0.22, 0.42, 0.7],    // trzeciorzędna
  [0.45, 0.85, 0.55],   // łącznik
  [0.42, 0.32, 0.62]    // stężenie
];

/** Materiał linii szkieletu (barwa z atrybutu); nad = bez testu głębi (widok „Oba”). */
export function materialLinii(nad = false) {
  const mat = new THREE.LineBasicNodeMaterial();
  mat.name = nad ? 'statkiSzkielet/linie-nad' : 'statkiSzkielet/linie';
  mat.colorNode = vec4(attribute('color', 'vec3'), 1.0);
  mat.depthTest = !nad; mat.depthWrite = !nad;
  return mat;
}

export class LinieSzkieletu {
  /** @param material — wspólny materiał linii (wiele szkieletów na jednym materiale: bez nowych pipeline'ów) */
  constructor(sz, material = null) {
    this.sz = sz;
    const m = sz.a.length;
    this.dl0 = new Float32Array(m);
    for (let e = 0; e < m; e++) {
      const a = sz.a[e], b = sz.b[e];
      this.dl0[e] = Math.hypot(sz.pos[b * 3] - sz.pos[a * 3], sz.pos[b * 3 + 1] - sz.pos[a * 3 + 1], sz.pos[b * 3 + 2] - sz.pos[a * 3 + 2]);
    }
    this.pos = new Float32Array(m * 4 * 3);
    this.col = new Float32Array(m * 4 * 3);
    const g = new THREE.BufferGeometry();
    this.atrPos = new THREE.BufferAttribute(this.pos, 3);
    this.atrCol = new THREE.BufferAttribute(this.col, 3);
    g.setAttribute('position', this.atrPos);
    g.setAttribute('color', this.atrCol);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    const mat = material || materialLinii();
    this.material = mat;
    this.siatka = new THREE.LineSegments(g, mat);
    this.siatka.name = 'szkielet (linie)';
    this.siatka.frustumCulled = false;
    this.siatka.renderOrder = 5;
  }
  /** Nad płytami (widok „Oba”): bez testu głębi — materiał budowany raz, przełączany uniformem nie da się; tu drugi materiał. */
  /**
   * Przepisanie pozycji i barw. X — węzły w ramie M (NaN — brak), zerw / plast — stan belek szkieletu,
   * stezenia — czy rysować stężenia.
   */
  aktualizuj(X, zerw, plast, stezenia) {
    const sz = this.sz, P = this.pos, C = this.col, m = sz.a.length, nw = sz.niewid;
    for (let e = 0; e < m; e++) {
      const a = sz.a[e], b = sz.b[e], o = e * 12;
      const ax = X[a * 3], ay = X[a * 3 + 1], az = X[a * 3 + 2], bx = X[b * 3], by = X[b * 3 + 1], bz = X[b * 3 + 2];
      const kl = sz.klasa[e];
      // niewidoczne stężenia obiektów (rzadki szkielet) — nigdy
      const ukryj = (!stezenia && kl === K.stezenie) || (nw && nw[e]) || !(ax === ax) || !(bx === bx);
      if (ukryj) { P.fill(0, o, o + 12); C.fill(0, o, o + 12); continue; }
      let r, g, bb, t;
      if (zerw[e]) {
        r = 3.2; g = 0.25; bb = 0.12;
        const L = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay) + (bz - az) * (bz - az));
        t = L > 1e-6 ? Math.min(0.35, 0.35 * this.dl0[e] / L) : 0.35;
      }
      else {
        const pl = plast[e];
        t = 0.5;
        if (pl > 0.005) {
          const k = Math.min(1, (pl - 0.005) / 0.055);
          r = 2.2; g = 1.9 - 1.1 * k; bb = 0.25 * (1 - k);
        } else { const c = BARWY[kl]; r = c[0]; g = c[1]; bb = c[2]; }
      }
      const mx = ax + (bx - ax) * t, my = ay + (by - ay) * t, mz = az + (bz - az) * t;
      const nx = bx + (ax - bx) * t, ny = by + (ay - by) * t, nz = bz + (az - bz) * t;
      P[o] = ax; P[o + 1] = ay; P[o + 2] = az; P[o + 3] = mx; P[o + 4] = my; P[o + 5] = mz;
      P[o + 6] = bx; P[o + 7] = by; P[o + 8] = bz; P[o + 9] = nx; P[o + 10] = ny; P[o + 11] = nz;
      for (let q = 0; q < 4; q++) { C[o + q * 3] = r; C[o + q * 3 + 1] = g; C[o + q * 3 + 2] = bb; }
    }
    this.atrPos.needsUpdate = true; this.atrCol.needsUpdate = true;
  }
}
