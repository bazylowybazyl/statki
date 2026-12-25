// ============================================================
// ŚWIATŁA OKRĘTÓW — OBUDOWY LAMP na kadłubie: światło ma wychodzić z czegoś, co widać. Żaden model nie ma reflektora na dziobie,
// więc gra dostawia małe obudowy w tym samym miejscu i z tą samą osią, z których świeci snop (rekord lampy).
//
// Dwie bryły, po jednym rysunku na wszystkie okręty: REFLEKTOR (bęben z daszkiem w widełkach na nodze; bęben idzie za osią, noga stoi) i niska
// SKRZYNKA z szybą dla podświetlenia i lamp nawigacyjnych. Wymiary w promieniach szkła. Materiał to stal z tym samym światłem co kadłub
// (Słońce z cieniem planet, siatka świateł), szkło żarzy się pod progiem poświaty; oślepia dopiero soczewka (`soczewki.js`).
// ============================================================
import * as THREE from 'three/webgpu';
import { Fn, attribute, cross, float, instanceIndex, int, mix, normalGeometry, normalLocal, normalize, positionGeometry, select, step, storage, varying, vec3, vec4 } from 'three/tsl';
import { zastosujSwiatloKadluba } from '../okretySzkielet/swiatloKadluba.js';
import { zmienna } from './maski.js';
import { KROK_REKORDU, POLE, RODZAJ } from './styk.js';

export const MAX_OBUDOW = 512, VEC4_OBUDOWY = 5;
/** Części: bęben i jego szkło (rama osi), widełki (rama nogi, obrót za osią w poziomie), noga (rozciąga się do blachy). */
const CZ = { BEBEN: 0, WIDELKI: 1, NOGA: 2 };
const STAL = [0.115, 0.122, 0.13], SZYBA = [0.045, 0.05, 0.055];
/** Jasność szkła w pełni rozgrzanego (próg poświaty to ok. 0,9). */
const ZAR_SZKLA = 0.8;

// ------------------------------------------------------------------------------------------ geometria (promień szkła = 1, oś +x, góra +z)
class Bryla {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  czworokat(a, b, c, d, cz, szklo = 0) {
    // normalna z przekątnych: działa też, gdy dwa rogi się schodzą (denko, szkło)
    const u = c.map((v, k) => v - a[k]), w = d.map((v, k) => v - b[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1, o = this.p.length / 3;
    for (const q of [a, b, c, d]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(cz, szklo); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  pudlo(x0, x1, y0, y1, z0, z1, cz) {
    this.czworokat([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], cz); this.czworokat([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], cz);
    this.czworokat([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], cz); this.czworokat([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], cz);
    this.czworokat([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], cz); this.czworokat([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], cz);
  }
  /** Pierścień bębna od (x0, r0) do (x1, r1), kąty `od`…`po` [w podziałach]. */
  pierscien(x0, r0, x1, r1, N, od = 0, po = N, naZewnatrz = true, szklo = 0) {
    const P = (x, r, i) => { const f = (i / N) * 2 * Math.PI; return [x, r * Math.cos(f), r * Math.sin(f)]; };
    for (let i = od; i < po; i++) {
      const [a, b, c, d] = [P(x0, r0, i), P(x1, r1, i), P(x1, r1, i + 1), P(x0, r0, i + 1)];
      if (naZewnatrz) this.czworokat(a, d, c, b, CZ.BEBEN, szklo); else this.czworokat(a, b, c, d, CZ.BEBEN, szklo);
    }
  }
  geometria() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('czesc', new THREE.Float32BufferAttribute(this.c, 2));
    g.setIndex(this.i);
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    return g;
  }
}
const SPOD_WIDELEK = -1.42;
/** Spód reflektora i skrzynki [promienie szkła pod jego środkiem]: stąd noga idzie do blachy. */
const SPOD = [SPOD_WIDELEK - 0.16, -0.8];

export function geometriaReflektora() {
  const B = new Bryla(), N = 12;
  B.pierscien(-1.35, 1.14, 0.16, 1.14, N);                 // bęben
  B.pierscien(-2.0, 0.62, -1.35, 1.14, N);                 // tył zwężony
  B.pierscien(-2.0, 0.0, -2.0, 0.62, N);                   // denko
  B.pierscien(0.0, 1.0, 0.16, 1.14, N, 0, N, false);       // kołnierz przed szkłem, od środka
  B.pierscien(0.0, 0.0, 0.0, 1.0, N, 0, N, false, 1);      // szkło
  B.pierscien(0.16, 1.14, 0.72, 1.2, N, 1, 5); B.pierscien(0.16, 1.1, 0.72, 1.16, N, 1, 5, false);   // daszek
  for (const s of [1, -1]) { const a = 1.16 * s, b = 1.36 * s; B.pudlo(-0.95, -0.4, Math.min(a, b), Math.max(a, b), SPOD_WIDELEK, 0.22, CZ.WIDELKI); }
  B.pudlo(-1.1, -0.25, -1.36, 1.36, SPOD_WIDELEK - 0.16, SPOD_WIDELEK, CZ.WIDELKI);
  B.pudlo(-0.95, -0.4, -0.28, 0.28, 0, 1, CZ.NOGA);        // z: 0 — blacha, 1 — spód widełek
  return B.geometria();
}
export function geometriaSkrzynki() {
  const B = new Bryla();
  B.pudlo(-1.5, -0.02, -1.35, 1.35, -0.8, 0.8, CZ.BEBEN);
  B.pudlo(-0.02, 0.35, -1.35, 1.35, 0.62, 0.8, CZ.BEBEN);   // okapnik nad szybą
  B.czworokat([0, -1.15, -0.62], [0, 1.15, -0.62], [0, 1.15, 0.62], [0, -1.15, 0.62], CZ.BEBEN, 1);
  B.pudlo(-1.1, -0.5, -0.4, 0.4, 0, 1, CZ.NOGA);
  return B.geometria();
}

// ------------------------------------------------------------------------------------------ rysunek
export class Oprawy3D {
  constructor(swiat, rodzic) {
    this.dane = new THREE.StorageBufferAttribute(new Float32Array(2 * MAX_OBUDOW * VEC4_OBUDOWY * 4), 4);
    this.dane.name = 'swiatlaOkretow: obudowy';
    // dwa zakresy: reflektory od początku, skrzynki od połowy
    this.zakresy = [{ start: 0, count: 4 }, { start: MAX_OBUDOW * VEC4_OBUDOWY * 4, count: 4 }];
    this.dane.updateRanges.push(...this.zakresy);
    this.dane.clearUpdateRanges = () => {};
    this.wezel = storage(this.dane, 'vec4', 2 * MAX_OBUDOW * VEC4_OBUDOWY).toReadOnly().setName('swiatlaOkretowObudowy');
    this.siatki = [geometriaReflektora(), geometriaSkrzynki()].map((g, k) => {
      const s = new THREE.Mesh(g, this._material(k, swiat));
      s.name = k ? 'światła okrętów: skrzynki lamp' : 'światła okrętów: reflektory';
      s.frustumCulled = false; s.castShadow = false; s.receiveShadow = true; s.visible = false;
      rodzic.add(s);
      return s;
    });
    this.n = [0, 0];
  }

  // Wpis: o0 = (szkło względem początku siatki, promień), o1 = (oś, żar), o2 = (góra bębna, blacha pod szkłem [promienie]),
  //       o3 = (barwa, 0), o4 = (góra nogi, 0)
  _material(k, swiat) {
    const m = new THREE.MeshStandardNodeMaterial(), S = this.wezel, spod = SPOD[k];
    m.name = k ? 'światła okrętów: skrzynka lampy' : 'światła okrętów: reflektor';
    const nr = () => int(instanceIndex).add(k * MAX_OBUDOW).mul(VEC4_OBUDOWY);
    m.positionNode = Fn(() => {
      const i = zmienna(int, nr()), a = zmienna(vec4, S.element(i)), b = zmienna(vec4, S.element(i.add(1))), c = zmienna(vec4, S.element(i.add(2))), g = zmienna(vec4, S.element(i.add(4))), cz = attribute('czesc', 'vec2').x;
      // rama bębna: oś, bok, góra; rama nogi: ta sama „w bok”, a w górę pion nogi
      const X = b.xyz, Z = c.xyz, Y = zmienna(vec3, cross(Z, X)), stoi = zmienna(float, step(0.5, cz));
      const bok = zmienna(vec3, normalize(cross(g.xyz, X).add(Y.mul(1e-3)))), pion = zmienna(vec3, mix(Z, g.xyz, stoi)), wzdluz = zmienna(vec3, mix(X, cross(bok, g.xyz), stoi)), lewo = zmienna(vec3, mix(Y, bok, stoi));
      const p = zmienna(vec3, positionGeometry), z = select(cz.greaterThan(1.5), mix(c.w, float(spod), p.z), p.z);
      const n = normalGeometry;
      normalLocal.assign(normalize(wzdluz.mul(n.x).add(lewo.mul(n.y)).add(pion.mul(n.z))));
      return a.xyz.add(wzdluz.mul(p.x).add(lewo.mul(p.y)).add(pion.mul(z)).mul(a.w));
    })();
    const szklo = varying(attribute('czesc', 'vec2').y, 'vObudSzklo').setInterpolation('flat');
    const barwa = varying(Fn(() => { const i = zmienna(int, nr()); return vec4(S.element(i.add(3)).xyz, S.element(i.add(1)).w); })(), 'vObudBarwa').setInterpolation('flat');
    m.colorNode = vec4(mix(vec3(...STAL), vec3(...SZYBA), szklo), 1);
    m.roughnessNode = mix(float(0.52), float(0.12), szklo);
    m.metalnessNode = mix(float(0.65), float(0), szklo);
    m.emissiveNode = barwa.xyz.mul(barwa.w).mul(szklo).mul(ZAR_SZKLA);
    const env = swiat?.envMapNowy ?? null;
    if (env) { m.envMap = env; m.envMapIntensity = 1; m.envMapRotation = swiat.obrotOtoczenia; }
    return zastosujSwiatloKadluba(m, { tag: 'oprawy' });
  }

  /** Obudowy z rekordów; początek siatki `x, y, z` (SCENA) blisko gracza. */
  ustaw(rekordy, obrazy, x, y, z) {
    const D = rekordy.dane, A = this.dane.array, n = this.n;
    n[0] = n[1] = 0;
    for (let i = 0; i < rekordy.n; i++) {
      const o = i * KROK_REKORDU;
      if (!(D[o + POLE.BRYLA] > 0) || !(D[o + POLE.SZKLO] > 0)) continue;
      const rodz = D[o + POLE.RODZAJ], k = rodz === RODZAJ.PODSWIETLENIE || rodz === RODZAJ.NAWIGACYJNA ? 1 : 0;
      if (n[k] >= MAX_OBUDOW) continue;
      const b = (k * MAX_OBUDOW + n[k]++) * VEC4_OBUDOWY * 4, sz = D[o + POLE.SZKLO];
      A[b] = D[o + POLE.X] - x; A[b + 1] = D[o + POLE.Y] - y; A[b + 2] = D[o + POLE.Z] - z; A[b + 3] = sz;
      A[b + 4] = D[o + POLE.AX]; A[b + 5] = D[o + POLE.AY]; A[b + 6] = D[o + POLE.AZ]; A[b + 7] = D[o + POLE.ZAR];
      A[b + 8] = D[o + POLE.GX]; A[b + 9] = D[o + POLE.GY]; A[b + 10] = D[o + POLE.GZ]; A[b + 11] = Math.min(SPOD[k] - 0.05, -D[o + POLE.WYS] / sz);
      A[b + 12] = D[o + POLE.CR]; A[b + 13] = D[o + POLE.CG]; A[b + 14] = D[o + POLE.CB]; A[b + 15] = 0;
      // reflektor za myszą kiwa bębnem, a noga stoi prosto na pokładzie swojego okrętu
      const m = rodz === RODZAJ.SZUKACZ && D[o + POLE.OKRET] >= 0 ? obrazy[D[o + POLE.OKRET]]?.partie.grupa.matrixWorld.elements : null;
      A[b + 16] = m ? m[8] : D[o + POLE.GX]; A[b + 17] = m ? m[9] : D[o + POLE.GY]; A[b + 18] = m ? m[10] : D[o + POLE.GZ]; A[b + 19] = 0;
    }
    for (let k = 0; k < 2; k++) {
      const s = this.siatki[k];
      s.geometry.instanceCount = n[k];
      s.visible = n[k] > 0;
      if (!n[k]) { this.zakresy[k].count = 4; continue; }
      this.zakresy[k].count = n[k] * VEC4_OBUDOWY * 4;
      s.position.set(x, y, z);
      s.updateMatrixWorld(true);
    }
    if (n[0] + n[1]) this.dane.needsUpdate = true;
    return n[0] + n[1];
  }

  zgas() { for (const s of this.siatki) { s.visible = false; s.geometry.instanceCount = 0; } this.n[0] = this.n[1] = 0; }
  pamiec() { return this.dane.array.byteLength; }
}
