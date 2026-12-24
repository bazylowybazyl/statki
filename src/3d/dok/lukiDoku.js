// DOK OKRĘTU — ŁUKI I STYGNĄCE SPOINY: jeden rysunek kwadów w osiach portu. Pierwsze `ZYWE` miejsc to łuki palników tej klatki, reszta to pierścień śladów
// po spoinach: smuga na poszyciu, która z bieli przechodzi w czerwień i gaśnie.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cameraProjectionMatrix, clamp, cos, cross, dot, exp, float, fract, length, max, mix, modelViewMatrix, normalize, positionGeometry, sin, smoothstep, step, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { barwaZaru } from '../okretySzkielet/iskry.js';
import { zbierzZakres } from '../zakresyWysylki.js';

export const LUKI = Object.freeze({ zywe: 16, sladow: 768, zycie: 3.4 });
const F = 8;

export class LukiDoku {
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), n = LUKI.zywe + LUKI.sladow;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.dane = new Float32Array(n * F); for (let i = 0; i < n; i++) this.dane[i * F + 3] = -1e6;
    this.bufor = new THREE.InstancedInterleavedBuffer(this.dane, F);
    g.setAttribute('lukA', new THREE.InterleavedBufferAttribute(this.bufor, 4, 0)); g.setAttribute('lukB', new THREE.InterleavedBufferAttribute(this.bufor, 4, 4));
    g.instanceCount = n;
    this.czas = uniform(0); this.glowa = 0; this.ostatni = -1e6; this.ile = 0;
    this.siatka = new THREE.Mesh(g, this._material()); this.siatka.name = 'DokOkretu:luki'; this.siatka.frustumCulled = false; this.siatka.renderOrder = 6;
  }
  _material() {
    const m = new THREE.MeshBasicNodeMaterial(), vU = varyingProperty('vec2', 'vLukU'), vW = varyingProperty('vec4', 'vLukW');
    m.name = 'dok okrętu: łuki i spoiny'; m.lights = false; m.fog = false; m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.forceSinglePass = true; blendAddytywnePremul(m);
    // lukA: x, y, z, chwila (ślad) albo moc (łuk, < −1e5 = pusty); lukB: normalna i rozmiar — ujemny znaczy łuk palnika
    m.vertexNode = Fn(() => {
      const a = attribute('lukA', 'vec4').toVar(), b = attribute('lukB', 'vec4').toVar(), luk = step(b.w, 0).toVar(), r = abs(b.w).toVar(), wiek = this.czas.sub(a.w).toVar();
      const zyje = mix(step(0, wiek).mul(step(wiek, LUKI.zycie)), step(.001, a.w), luk).toVar(), n = normalize(b.xyz.add(vec3(0, 0, 1e-4))).toVar(), q = positionGeometry.xy;
      const u0 = normalize(cross(n, mix(vec3(0, 0, 1), vec3(0, 1, 0), step(.9, abs(n.z))))).toVar(), v0 = cross(n, u0).toVar(), kat = fract(a.x.mul(.317).add(a.y.mul(.173))).mul(6.2832), c = cos(kat), s = sin(kat);
      const slad = a.xyz.add(n.mul(1.1)).add(u0.mul(c).add(v0.mul(s)).mul(q.x.mul(r))).add(v0.mul(c).sub(u0.mul(s)).mul(q.y.mul(r).mul(.2)));
      // łuk patrzy w kamerę i wysuwa się ku niej, żeby nie chował się w poszyciu
      const oko = modelViewMatrix.mul(vec4(a.xyz.add(n.mul(2)), 1)).toVar(), blisko = normalize(oko.xyz).mul(-4), lukP = oko.xyz.add(blisko).add(vec3(q.mul(r), 0)), P = mix(modelViewMatrix.mul(vec4(slad, 1)).xyz, lukP, luk);
      vU.assign(q); vW.assign(vec4(wiek, a.w, luk, kat));
      return mix(vec4(2, 2, 2, 1), cameraProjectionMatrix.mul(vec4(P, 1)), zyje);
    })();
    m.colorNode = Fn(() => {
      const u = vU.toVar(), t = clamp(vW.x.div(LUKI.zycie), 0, 1).toVar(), chlod = t.oneMinus().mul(t.oneMinus()).toVar();
      const szew = smoothstep(1, .2, abs(u.y)).mul(smoothstep(1, .72, abs(u.x))).mul(sin(u.x.mul(17).add(vW.w.mul(9))).mul(.22).add(.78));
      const slad = barwaZaru(chlod.mul(3.3)).mul(szew).mul(.62);
      const d = length(u).toVar(), rdzen = exp(d.mul(d).mul(-90)).mul(46), aureola = exp(d.mul(-5.2)).mul(smoothstep(1, .55, d)).mul(2.1), krzyz = exp(abs(u.x).mul(-7)).mul(exp(abs(u.y).mul(-85))).add(exp(abs(u.y).mul(-9)).mul(exp(abs(u.x).mul(-85)))).mul(smoothstep(1, .3, d)).mul(4.2);
      const luk = vec3(.52, .78, 1).mul(aureola.add(krzyz)).add(vec3(.86, .95, 1).mul(rdzen)).mul(vW.y);
      return vec4(clamp(mix(slad, luk, vW.z), vec3(0), vec3(60)), 1);
    })();
    return m;
  }
  /** Czy jest co rysować: palnik się pali albo ślad jeszcze stygnie. */
  get zywe() { return this.ile > 0 || this.czas.value - this.ostatni < LUKI.zycie; }
  /** Ślad spoiny w punkcie o normalnej `n`, w osiach portu. */
  slad(x, y, z, nx, ny, nz, r) {
    const i = LUKI.zywe + this.glowa, o = i * F, d = this.dane; this.glowa = (this.glowa + 1) % LUKI.sladow;
    this.ostatni = this.czas.value; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = this.czas.value; d[o + 4] = nx; d[o + 5] = ny; d[o + 6] = nz; d[o + 7] = r;
    zbierzZakres(this.bufor, o, F);
  }
  /** Łuki palników tej klatki: [{ p, n, moc }]. */
  klatka(czas, luki) {
    if (czas < this.ostatni) this.czysc();      // zegar efektu zawija się co godzinę: stary ślad nie może ożyć
    this.czas.value = czas; const d = this.dane, bylo = this.ile; this.ile = Math.min(LUKI.zywe, luki.length);
    for (let i = 0; i < Math.max(bylo, this.ile); i++) { const o = i * F, L = i < this.ile ? luki[i] : null; if (L) { d[o] = L.p[0]; d[o + 1] = L.p[1]; d[o + 2] = L.p[2]; d[o + 4] = L.n[0]; d[o + 5] = L.n[1]; d[o + 6] = L.n[2]; d[o + 7] = -34; } d[o + 3] = L ? L.moc : -1e6; }
    zbierzZakres(this.bufor, 0, Math.max(bylo, this.ile) * F);
  }
  czysc() { this.ostatni = -1e6; for (let i = 0; i < this.dane.length; i += F) this.dane[i + 3] = -1e6; zbierzZakres(this.bufor, 0, this.dane.length); }
}
