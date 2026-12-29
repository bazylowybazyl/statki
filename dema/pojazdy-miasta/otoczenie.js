// dema/pojazdy-miasta/otoczenie.js
//
// POJAZDY MIASTA — tło próbnej ulicy: zastępcze budynki Terra Novy (jasny kamień, ciemne szkło, złote linie), drzewa
// w pasie zieleni, latarnie, sygnalizatory i lądowisko. Tylko tło dla pojazdów, nie zabudowa miasta.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, float, floor, fract, fwidth, max, min, mix, normalLocal, positionGeometry, smoothstep, step, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { losowe } from './dane.js';

const hasz = (p) => { const q = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar(), w = q.add(q.dot(q.yzx.add(33.33))); return fract(w.x.add(w.y).mul(w.z)); };

/** Pudła budynków: rekord 12 liczb — środek podstawy, kurs, wymiary, rodzaj (0 korpus, 1 cokół, 2 gzyms, 3 dach techniczny), odcień, ziarno, wysokość startu wzoru. */
export function budynki(kwartaly, h, ziarno = 3) {
  const los = losowe(ziarno), out = [], daj = (x, y, z, k, dx, dy, dz, r, o, s, z0 = 0) => out.push(x, y, z, k, dx, dy, dz, r, o, s, z0, 0);
  for (const q of kwartaly) {
    const boki = [[q.x0, q.x1, q.y0, 1, 0], [q.x0, q.x1, q.y1, -1, 0], [q.y0 + 26, q.y1 - 26, q.x0, 1, 1], [q.y0 + 26, q.y1 - 26, q.x1, -1, 1]], plac = q.plac;
    boki.forEach(([a, b, c, zn, pion], nb) => {
      let u = a + 1.5; while (u < b - 10) {
        const dl = Math.min(b - 1.5 - u, 15 + los() * 17), gl = 13 + los() * 5; if (dl < 9) break; const pi = 3 + Math.floor(los() ** 1.6 * 7), H = 4.4 + pi * 3.4, m = u + dl / 2, x = pion ? c + zn * (gl / 2 + 1.5) : m, y = pion ? m : c + zn * (gl / 2 + 1.5), wx = pion ? gl : dl, wy = pion ? dl : gl; u += dl + (los() < 0.16 ? 8 : 0.4);
        if (plac && x > plac.x - 40 && x < plac.x + 40 && y > plac.y - 34 && y < plac.y + 34) continue;
        const z = Math.min(h(x - wx / 2, y - wy / 2), h(x + wx / 2, y - wy / 2), h(x - wx / 2, y + wy / 2), h(x + wx / 2, y + wy / 2)) - 0.4, zg = h(x, y) + 0.15, o = los(), s = los();
        daj(x, y, z, 0, wx - 0.9, wy - 0.9, zg + 4.4 - z, 1, o, s, zg - z); daj(x, y, zg + 4.4, 0, wx, wy, H - 4.4, 0, o, s); daj(x, y, zg + H, 0, wx + 0.5, wy + 0.5, 0.55, 2, o, s);
        if (los() < 0.55) daj(x + (los() - 0.5) * 3, y + (los() - 0.5) * 3, zg + H + 0.5, 0, wx * 0.62, wy * 0.6, 3.4, 0, o, s), daj(x, y, zg + H + 3.9, 0, wx * 0.62 + 1, wy * 0.6 + 1, 0.35, 2, o, s); else daj(x + 2, y - 1, zg + H + 0.5, 0, 4, 3, 1.5, 3, o, s);
      }
    });
  }
  return Float32Array.from(out);
}

export function utworzBudynki(dane, uNoc) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 1, 1); b.translate(0, 0, 0.5); g.setAttribute('position', b.attributes.position); g.setAttribute('normal', b.attributes.normal); g.setIndex(b.index);
  const bu = new THREE.InstancedInterleavedBuffer(dane, 12, 1); ['iA', 'iB', 'iC'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(bu, 4, i * 4))); g.instanceCount = dane.length / 12; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'), vU = varyingProperty('vec4', 'vBuU'), vN = varyingProperty('vec3', 'vBuN'), vI = varyingProperty('vec4', 'vBuI');
  const m = new THREE.MeshStandardNodeMaterial(); m.name = 'budynki tła'; m.map = null;
  m.positionNode = Fn(() => { const p = positionGeometry.mul(iB.xyz).toVar(), n = normalLocal.toVar(); vN.assign(n); vU.assign(vec4(mix(p.x, p.y, abs(n.x)).add(mix(iB.x, iB.y, abs(n.x)).mul(0.5)), p.z.sub(iC.z), mix(iB.x, iB.y, abs(n.x)), iB.z)); vI.assign(vec4(iB.w, iC.x, iC.y, 0)); return p.add(iA.xyz); })();
  // okna: przęsła 3,4 m, piętra 3,4 m; wzór drobniejszy niż piksel przechodzi w średnią
  const wz = Fn(() => {
    const kor = step(vI.x, 0.5), cok = step(0.5, vI.x).mul(step(vI.x, 1.5)), bok = float(1).sub(step(0.5, abs(vN.z))), P = vec2(max(vU.z.div(max(floor(vU.z.div(3.2)), 1.0)), 1.0), 3.4), q = vec2(vU.x, vU.y).div(P).toVar(), f = fract(q).toVar(), w = max(fwidth(q), vec2(1e-4)).toVar();
    const pas = (a, c, d, x) => smoothstep(a.sub(d), a.add(d), x).mul(float(1).sub(smoothstep(c.sub(d), c.add(d), x)));
    const ok = pas(float(0.15), float(0.85), w.x, f.x).mul(pas(float(0.24), float(0.86), w.y, f.y)).mul(kor).add(pas(float(0.06), float(0.94), w.x, f.x).mul(step(0.35, vU.y)).mul(float(1).sub(smoothstep(3.3, 3.4, vU.y))).mul(cok)).mul(bok);
    const kom = floor(q), h = hasz(kom.add(floor(vI.z.mul(997).add(0.5)).mul(0.37))), zl = pas(float(0.90), float(0.955), w.y, f.y).mul(kor).mul(bok).mul(step(0.5, fract(floor(q.y).mul(0.5)))); return vec4(ok, h, zl, cok);
  })().toVar();
  m.colorNode = Fn(() => { const kam = mix(vec3(0.46, 0.43, 0.38), vec3(0.60, 0.585, 0.555), vI.y), gz = step(1.5, vI.x).mul(step(vI.x, 2.5)), te = step(2.5, vI.x); const c = mix(mix(mix(kam, vec3(0.66, 0.65, 0.62), gz), vec3(0.09, 0.10, 0.11), te), vec3(0.075, 0.08, 0.088), wz.w).toVar(); c.assign(mix(c, vec3(0.50, 0.33, 0.13), wz.z)); c.assign(mix(c, mix(vec3(0.020, 0.032, 0.042), vec3(0.05, 0.075, 0.09), wz.y), wz.x)); return c; })();
  m.roughnessNode = mix(mix(float(0.78), float(0.35), wz.z), float(0.08), wz.x); m.metalnessNode = wz.z.mul(0.8);
  m.emissiveNode = Fn(() => { const cie = mix(vec3(1.0, 0.72, 0.42), vec3(0.62, 0.80, 1.0), step(0.82, fract(wz.y.mul(7.3)))); return cie.mul(wz.x).mul(mix(step(0.62, wz.y).mul(0.75), float(0.95), wz.w)).mul(wz.y.mul(0.6).add(0.4)).mul(uNoc); })();
  const s = new THREE.Mesh(g, m); s.name = 'budynki tła'; s.frustumCulled = false; s.castShadow = s.receiveShadow = true; return s;
}

/** Bryły powtarzane: siatka z barwą wierzchołka (`kolor`: rgb + świecenie nocą) i listą (x, y, z, kurs, skala). */
export function utworzPowtarzane(geo, lista, uNoc, nazwa, cien = true) {
  const g = new THREE.InstancedBufferGeometry(); for (const n of ['position', 'normal', 'kolor']) g.setAttribute(n, geo.attributes[n]); if (geo.index) g.setIndex(geo.index);
  const d = new Float32Array(Math.max(1, lista.length) * 8); lista.forEach((q, i) => d.set([q[0], q[1], q[2], q[3] ?? 0, q[4] ?? 1, q[5] ?? 0, q[6] ?? 0, q[7] ?? 0], i * 8)); const bu = new THREE.InstancedInterleavedBuffer(d, 8, 1); g.setAttribute('iP', new THREE.InterleavedBufferAttribute(bu, 4, 0)); g.setAttribute('iQ', new THREE.InterleavedBufferAttribute(bu, 4, 4)); g.instanceCount = lista.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const iP = attribute('iP', 'vec4'), iQ = attribute('iQ', 'vec4'), K = attribute('kolor', 'vec4'), vK = varyingProperty('vec4', 'vPwK'), vS = varyingProperty('vec3', 'vPwS'), m = new THREE.MeshStandardNodeMaterial({ roughness: 0.75 }); m.name = nazwa; m.map = null;
  const obr = (p) => { const c = iP.w.cos(), s = iP.w.sin(); return vec3(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)), p.z); };
  // kod świecenia > 1: sygnalizator, 2 + numer barwy; zapala go pole iQ.y (0 czerwone, 1 zielone)
  m.positionNode = Fn(() => { const syg = step(1.5, K.w), jC = syg.mul(step(K.w, 2.5)), jZ = step(2.5, K.w); vK.assign(vec4(K.xyz.mul(iQ.z.mul(0.25).add(1)), mix(K.w, float(0), syg))); vS.assign(vec3(6.0, 0.18, 0.08).mul(jC).mul(float(1).sub(iQ.y)).add(vec3(0.10, 5.0, 2.0).mul(jZ).mul(iQ.y))); normalLocal.assign(obr(normalLocal)); return obr(positionGeometry.mul(iQ.x)).add(iP.xyz); })();
  m.colorNode = vK.xyz; m.emissiveNode = vK.xyz.mul(vK.w).mul(uNoc).mul(9.0).add(vS); const s = new THREE.Mesh(g, m); s.name = nazwa; s.frustumCulled = false; s.castShadow = cien; s.receiveShadow = true; s.userData.dane = d; s.userData.bufor = bu; return s;
}

class Lepka { constructor() { this.p = []; this.n = []; this.k = []; } dodaj(geo, barwa, swiec = 0, m = null) { const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); g.computeVertexNormals(); const a = g.attributes.position.array, b = g.attributes.normal.array; for (let i = 0; i < a.length; i += 3) { this.p.push(a[i], a[i + 1], a[i + 2]); this.n.push(b[i], b[i + 1], b[i + 2]); this.k.push(...barwa, swiec); } return this; } gotowe() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('kolor', new THREE.Float32BufferAttribute(this.k, 4)); return g; } }
const prz = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), pudlo = (dx, dy, dz) => new THREE.BoxGeometry(dx, dy, dz), wal = (r0, r1, h, n = 8) => { const g = new THREE.CylinderGeometry(r1, r0, h, n); g.rotateX(Math.PI / 2); return g; };

export function geoDrzewa(ziarno = 5) {
  const los = losowe(ziarno), L = new Lepka(); L.dodaj(wal(0.16, 0.10, 3.2, 6), [0.075, 0.055, 0.038], 0, prz(0, 0, 1.6));
  for (let i = 0; i < 9; i++) { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, r = 1.1 + los() * 0.55, a = i * 2.4, d = i ? 0.95 : 0; for (let k = 0; k < p.count; k++) { const h = 1 + Math.sin(p.getX(k) * 7 + i) * 0.05 + Math.cos(p.getY(k) * 8 - i) * 0.05 + Math.sin(p.getZ(k) * 6) * 0.05; p.setXYZ(k, p.getX(k) * r * h, p.getY(k) * r * h, p.getZ(k) * r * 0.82 * h); } const j = 0.85 + los() * 0.35; L.dodaj(g, [0.055 * j, 0.125 * j, 0.040 * j], 0, prz(Math.cos(a) * d, Math.sin(a) * d, 3.5 + los() * 1.7)); }
  return L.gotowe();
}
/** Latarnia: smukły słup z listwą światła nad jezdnią (+X od słupa). */
export function geoLatarni() { const L = new Lepka(), g = [0.10, 0.11, 0.12]; L.dodaj(wal(0.10, 0.065, 8.4), g, 0, prz(0, 0, 4.2)).dodaj(wal(0.15, 0.13, 0.9), [0.42, 0.29, 0.12], 0, prz(0, 0, 0.45)); L.dodaj(pudlo(3.0, 0.12, 0.10), g, 0, prz(1.45, 0, 8.4)).dodaj(pudlo(1.9, 0.20, 0.05), [1.0, 0.80, 0.55], 1, prz(1.9, 0, 8.33)); return L.gotowe(); }
export function geoSygnalu() { const L = new Lepka(), g = [0.075, 0.08, 0.088]; L.dodaj(wal(0.09, 0.07, 5.8), g, 0, prz(0, 0, 2.9)).dodaj(pudlo(0.10, 5.2, 0.10), g, 0, prz(0, 2.5, 5.75)); for (const y of [0, 4.7]) { L.dodaj(pudlo(0.24, 0.40, 1.05), [0.03, 0.032, 0.036], 0, prz(0, y, y ? 5.6 : 3.1)); for (const [dz, kod, b] of [[0.26, 2, [0.35, 0.02, 0.01]], [-0.26, 3, [0.01, 0.25, 0.12]]]) L.dodaj(pudlo(0.05, 0.25, 0.25), b, kod, prz(-0.14, y, (y ? 5.6 : 3.1) + dz)); } return L.gotowe(); }
/** Lądowisko: płyta z pierścieniem, literą i światłami brzegowymi. */
export function geoLadowiska() {
  const L = new Lepka(); L.dodaj(wal(7.4, 7.2, 0.22, 48), [0.36, 0.355, 0.34], 0, prz(0, 0, 0.08)); const pier = (a, b, z, k, s) => { const g = new THREE.RingGeometry(a, b, 48); L.dodaj(g, k, s, prz(0, 0, z)); };
  pier(6.3, 6.6, 0.2, [0.62, 0.44, 0.17], 0); pier(4.3, 4.5, 0.2, [0.72, 0.72, 0.70], 0.03); pier(0, 4.3, 0.196, [0.055, 0.062, 0.07], 0); for (const x of [-1.1, 1.1]) L.dodaj(pudlo(3.2, 0.42, 0.012), [0.72, 0.72, 0.70], 0.03, prz(0, x, 0.2)); L.dodaj(pudlo(0.42, 2.2, 0.012), [0.72, 0.72, 0.70], 0.03, prz(0, 0, 0.2));
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; L.dodaj(wal(0.11, 0.09, 0.10, 6), [0.20, 0.62, 1.0], 0.8, prz(Math.cos(a) * 6.95, Math.sin(a) * 6.95, 0.24)); } return L.gotowe();
}
