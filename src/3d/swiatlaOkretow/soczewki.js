// ============================================================
// ŚWIATŁA OKRĘTÓW — SOCZEWKA: to, co widać, patrząc na samą lampę. Z boku mały punkt, na wprost oślepia.
//
// Rdzeń to krążek szkła (z daleka punkt 0,7 px, który nie migocze), obwódka to blask w oku o rozmiarze ze światła, a nie z wielkości okrętu:
// najwyżej 26 px przy 1440 px wysokości, a patrząc prosto w wiązkę do siedmiu razy tyle. Jeden rysunek kwadratów do kamery, w tym samym `render()` co nakładka snopów, po niej.
//
// ZASŁONIĘCIE liczy wierzchołek z głębi sceny (dziewięć punktów w krążku), więc kadłub przygasza blask płynnie i niczego nie ucina.
// Kąt, moc i dym liczy procesor raz na lampę.
// ============================================================
import * as THREE from 'three/webgpu';
import { Fn, abs, clamp, dot, float, instanceIndex, int, ivec2, length, max, min, mix, positionGeometry, smoothstep, sqrt, step, storage, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { SIGMA_DOM } from './profil.js';
import { zmienna } from './maski.js';
import { SKALA_GLEBI } from './snopy.js';
import { KROK_REKORDU, MAX_KUL, POLE, RODZAJ } from './styk.js';

export const MAX_SOCZEWEK = 512, VEC4_SOCZEWKI = 3;
const WYS_WZORCOWA = 1440;
/** Rdzeń najmniejszy [px] i ile jasności zostaje najmniejszej lampie. */
const RDZEN_MIN = 0.7, JASNOSC_MIN = 0.25;
/** Obwódka [px przy 1440]: od, do; siła i sufit jasności; `oslepia` — o ile razy większa na osi wiązki. */
export const OBWODKA = { od: 2, do: 26, wzrost: 3.2, sila: 0.15, sufit: 0.9, oslepia: 6 };
/** Dym o gęstości 1 między lampą a okiem: grubość optyczna przez środek kłębu. */
const DYM = 1.5;
// punkty próby zasłonięcia w krążku: środek i dwa pierścienie
const PROBY = [[0, 0], [0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55], [0.75, 0.75], [-0.75, 0.75], [0.75, -0.75], [-0.75, -0.75]];

export class Soczewki {
  /** `snopy` — `Snopy` (głębia sceny w połowie rozdzielczości). */
  constructor(snopy) {
    this.snopy = snopy;
    this.dane = new THREE.StorageBufferAttribute(new Float32Array(MAX_SOCZEWEK * VEC4_SOCZEWKI * 4), 4);
    this.dane.name = 'swiatlaOkretow: soczewki';
    this.zakres = { start: 0, count: this.dane.array.length };
    this.dane.updateRanges.push(this.zakres);
    this.dane.clearUpdateRanges = () => {};
    this.wezel = storage(this.dane, 'vec4', MAX_SOCZEWEK * VEC4_SOCZEWKI).toReadOnly().setName('swiatlaOkretowSoczewki');
    this.U = { px: uniform(new THREE.Vector4(1, 1, 1, 0)), sufit: uniform(OBWODKA.sufit), sila: uniform(OBWODKA.sila) };     // px: połowa bufora [px], skala blasku wobec 1440
    this.siatka = new THREE.Mesh(kwadrat(), this._material());
    this.siatka.name = 'światła okrętów: soczewki'; this.siatka.frustumCulled = false; this.siatka.renderOrder = 1;
    this.n = 0;
    this._przepuszcza = new Float64Array(1);
  }

  // Wpis: l0 = (NDC x, y środka, odległość wzdłuż osi widoku, zapas zasłonięcia), l1 = (barwa × jasność, rdzeń [px]),
  //       l2 = (obwódka [px], kierunek spłaszczenia krążka (2), jego stosunek osi)
  _material() {
    const m = new THREE.NodeMaterial(), S = this.wezel, U = this.U;
    m.name = 'światła okrętów: soczewka';
    m.transparent = true; m.depthTest = m.depthWrite = false; m.lights = false; m.fog = false;
    m.side = THREE.DoubleSide; m.forceSinglePass = true;
    blendAddytywnePremul(m);
    const vP = varyingProperty('vec2', 'vSoczP'), vB = varyingProperty('vec4', 'vSoczB'), vK = varyingProperty('vec4', 'vSoczK');
    m.vertexNode = Fn(() => {
      const i = zmienna(int, int(instanceIndex).mul(VEC4_SOCZEWKI)), a = zmienna(vec4, S.element(i)), b = zmienna(vec4, S.element(i.add(1))), c = zmienna(vec4, S.element(i.add(2)));
      const sr = zmienna(vec2, vec2(a.x.mul(0.5).add(0.5), float(0.5).sub(a.y.mul(0.5))).mul(U.px.xy).mul(2)), ost = zmienna(ivec2, ivec2(U.px.xy.mul(2)).sub(1)), r = max(b.w, 1.5);
      const prog = zmienna(float, float(SKALA_GLEBI).div(max(a.z.sub(a.w), 0.05))), widac = float(0).toVar();
      for (const [x, y] of PROBY) widac.addAssign(step(this.snopy.glebiaPiksela(zmienna(ivec2, clamp(ivec2(sr.add(r.mul(vec2(x, y)))), ivec2(0), ost))), prog));
      widac.divAssign(PROBY.length);
      const obw = zmienna(float, c.x.mul(sqrt(widac))), R = zmienna(float, max(obw, b.w.add(1)).mul(step(0.01, widac)));
      vP.assign(positionGeometry.xy.mul(R));
      vB.assign(vec4(b.xyz.mul(widac), b.w));
      vK.assign(vec4(obw, c.yzw));
      return vec4(a.xy.add(positionGeometry.xy.mul(R).div(U.px.xy)), 0.5, 1);
    })();
    m.fragmentNode = Fn(() => {
      const p = zmienna(vec2, vP), a = vB.w, r2 = zmienna(float, dot(p, p)), e = vK.yz;
      // krążek szkła widziany z ukosa jest elipsą
      const wzdluz = dot(p, e).div(max(vK.w, 0.12)), wpoprzek = p.x.mul(e.y).sub(p.y.mul(e.x));
      const rdzen = float(1).sub(smoothstep(max(a.sub(0.6), 0), a.add(0.6), length(vec2(wzdluz, wpoprzek))));
      const s = max(a.mul(1.5), vK.x.mul(0.22)), s2 = zmienna(float, s.mul(s)), k = (q) => { const x = float(1).add(q.div(s2)); return float(1).div(x.mul(sqrt(x))); };
      const obw = max(k(r2).sub(k(vK.x.mul(vK.x))), 0).mul(step(r2, vK.x.mul(vK.x))).mul(U.sila);
      const L = zmienna(vec3, vB.xyz), blask = zmienna(vec3, min(L.mul(obw), vec3(U.sufit)));
      return vec4(min(L.mul(rdzen).add(blask), vec3(200)), 0);
    })();
    return m;
  }

  /** Lampy z rekordów na ten render. `P` = { wej, moc }. Zwraca liczbę soczewek w kadrze. */
  przygotuj(rekordy, P, kamera, W, H) {
    const D = rekordy.dane, e = kamera.matrixWorld.elements, p = kamera.projectionMatrix.elements, A = this.dane.array, O = P.wej.osrodek, near = kamera.near;
    const pxNa1 = p[5] * H * 0.5, sk = H / WYS_WZORCOWA, zapasX = 1 + 170 * sk / W, zapasY = 1 + 170 * sk / H;
    this.U.px.value.set(W / 2, H / 2, sk, 0);
    let n = 0;
    for (let i = 0; i < rekordy.n && n < MAX_SOCZEWEK; i++) {
      const o = i * KROK_REKORDU, S = D[o + POLE.S] * P.moc;
      if (!(S > 0)) continue;
      const x = D[o + POLE.X] - e[12], y = D[o + POLE.Y] - e[13], z = D[o + POLE.Z] - e[14], Z = -(x * e[8] + y * e[9] + z * e[10]);
      if (!(Z > near)) continue;
      const X = (x * e[0] + y * e[1] + z * e[2]) * p[0] / Z - p[8], Y = (x * e[4] + y * e[5] + z * e[6]) * p[5] / Z - p[9];
      if (!(X > -zapasX && X < zapasX && Y > -zapasY && Y < zapasY)) continue;
      const odl = Math.sqrt(x * x + y * y + z * z), szklo = D[o + POLE.SZKLO], zOsia = D[o + POLE.RODZAJ] !== RODZAJ.NAWIGACYJNA && D[o + POLE.TB] > 0;
      let L = S * D[o + POLE.BOKIEM], cos = 1, ex = 1, ey = 0, wprost = 0;
      if (zOsia) {
        const ax = D[o + POLE.AX], ay = D[o + POLE.AY], az = D[o + POLE.AZ];
        cos = -(x * ax + y * ay + z * az) / odl;
        const t = Math.min(1, Math.max(0, (cos + 0.1) / 0.25)), q = cos > 0.05 ? (1 / (cos * cos) - 1) / (D[o + POLE.TB] * D[o + POLE.TB]) : 1;
        // `profil(q)` wpisany w miejscu: ułamek zwracany z funkcji V8 pakuje do pamięci przy każdej lampie
        const sg = D[o + POLE.SIGMA] > 0 ? D[o + POLE.SIGMA] : SIGMA_DOM, rd = D[o + POLE.RDZEN], w = Math.max(0, 1 - q);
        wprost = w * w * (rd * Math.exp(-0.5 * q / (sg * sg)) + 1 - rd);
        L = S * (D[o + POLE.OSIOWO] * wprost + D[o + POLE.BOKIEM]) * t * t * (3 - 2 * t);
        ex = ax * e[0] + ay * e[1] + az * e[2]; ey = ax * e[4] + ay * e[5] + az * e[6];
        const l = Math.sqrt(ex * ex + ey * ey);
        if (l > 1e-4) { ex /= l; ey /= l; } else { ex = 1; ey = 0; }
      }
      this._przezDym(O, D, o, e);
      L *= this._przepuszcza[0];
      const naPx = szklo * pxNa1 / Z, jas = L * Math.min(1, Math.max(naPx * naPx / (RDZEN_MIN * RDZEN_MIN), JASNOSC_MIN));
      if (!(jas > 0.004)) continue;
      const a = Math.max(naPx, RDZEN_MIN), wiecej = 1 + OBWODKA.oslepia * wprost, b = n++ * VEC4_SOCZEWKI * 4;
      A[b] = X; A[b + 1] = Y; A[b + 2] = Z; A[b + 3] = 1.5 * szklo + 0.002 * Z;
      A[b + 4] = D[o + POLE.CR] * jas; A[b + 5] = D[o + POLE.CG] * jas; A[b + 6] = D[o + POLE.CB] * jas; A[b + 7] = a;
      A[b + 8] = Math.min(OBWODKA.do * wiecej, OBWODKA.od + OBWODKA.wzrost * wiecej * Math.pow(jas * a * a, 0.4)) * sk;
      A[b + 9] = ex; A[b + 10] = ey; A[b + 11] = Math.abs(cos);
    }
    this.n = n;
    this.siatka.geometry.instanceCount = n;
    this.siatka.visible = n > 0;
    if (n) { this.zakres.count = n * VEC4_SOCZEWKI * 4; this.dane.needsUpdate = true; }
    return n;
  }

  /** Ile światła przechodzi z lampy `o` do oka przez kłęby dymu i powietrze → `_przepuszcza[0]`. */
  _przezDym(O, D, o, e) {
    const n = Math.min(MAX_KUL, O.n | 0, O.kule.length), p = O.powietrze;
    this._przepuszcza[0] = 1;
    if (!n && !p) return;
    const x = D[o + POLE.X], y = D[o + POLE.Y], z = D[o + POLE.Z];
    let tau = 0, dx = e[12] - x, dy = e[13] - y, dz = e[14] - z;
    const odl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    dx /= odl; dy /= odl; dz /= odl;
    for (let i = 0; i < n; i++) {
      const k = O.kule[i], cx = k.x - x, cy = k.y - y, cz = k.z - z, w = cx * dx + cy * dy + cz * dz, d2 = cx * cx + cy * cy + cz * cz - w * w, r2 = k.r * k.r;
      if (!(d2 < r2) || !(k.gestosc > 0)) continue;
      // ∫ (h − t²)² dt po cięciwie w promieniach kłębu, obcięta do odcinka lampa → oko
      const h = 1 - Math.max(0, d2) / r2, pol = Math.sqrt(h), t0 = Math.max(-pol, -w / k.r), t1 = Math.min(pol, (odl - w) / k.r);
      if (t1 > t0) tau += DYM * k.gestosc * (15 / 16) * (h * h * (t1 - t0) - (2 * h / 3) * (t1 * t1 * t1 - t0 * t0 * t0) + (t1 ** 5 - t0 ** 5) / 5);
    }
    if (p && p.gestosc > 0) {
      const mx = x + dx * odl * 0.5 - p.x, my = y + dy * odl * 0.5 - p.y, mz = z + dz * odl * 0.5 - p.z;
      tau += Math.min(1, p.gestosc * Math.exp(-Math.max(-2 * p.h, Math.sqrt(mx * mx + my * my + mz * mz) - p.R) / p.h)) * odl / 6000;
    }
    this._przepuszcza[0] = Math.exp(-tau);
  }

  pamiec() { return this.dane.array.byteLength; }
}
function kwadrat() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}
