// Pył spod głowic, dym z kominów i para zakładów: kłęby jako obrócone do kamery kwadraty, wiek liczy shader z zegara. Źródła to
// punkty na bryłach (`DYMY`), więc pył jedzie z maszyną, a jego smuga zostaje na wietrze.
import { InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { Fn, attribute, cos, exp, float, floor, fract, instanceIndex, length, max, mix, normalize, positionGeometry, sin, smoothstep, sqrt, texture, uint, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { los } from '../miasto/planTSL.js';

/** Źródła na siatkę: [x, y, z, rozrzut, promień na końcu, wznoszenie m/s, życie s, kłębów, odcień 0 pył … 1 sadza, krycie]. Pozycje od przodu bryły. */
export const DYMY = {
  glowica: [[128, 0, 14, 108, 66, 4.2, 17, 30, 0, 0.62], [146, 0, 60, 90, 38, -2.5, 9, 14, 0.12, 0.5], [60, 116, 4, 30, 40, 1.6, 15, 7, 0, 0.32], [60, -116, 4, 30, 40, 1.6, 15, 7, 0, 0.32]],
  huta: [[-40, 46, 132, 3, 46, 8.5, 26, 11, 0.85, 0.55], [-62, 46, 126, 3, 40, 8, 24, 9, 0.8, 0.5]],
  rampa: [[-90, 0, 4, 70, 34, 1.5, 13, 8, 0.05, 0.28]],
  z_piec: [[-30, 20, 78, 4, 40, 7, 24, 9, 0.75, 0.5]], z_chlodnie: [[0, 0, 74, 14, 52, 6.5, 22, 10, 0.02, 0.42]], z_kruszarnia: [[40, 0, 10, 30, 36, 2, 14, 8, 0, 0.4]]
};
const LIMIT = 900;

export function utworzDym(B, szum, cien, u, pogoda) {
  const g = new InstancedBufferGeometry(), a1 = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4), a2 = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4), a3 = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4);
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('zr1', a1); g.setAttribute('zr2', a2); g.setAttribute('zr3', a3);
  g.instanceCount = 1;
  const wiatr = uniform(new Vector3(3.1, 1.7, 0)), lok = varyingProperty('vec3', 'vDlok'), st = varyingProperty('vec4', 'vDst'), uvD = varyingProperty('vec2', 'vDuv'), sw = varyingProperty('vec2', 'vDsw');
  const mat = new MeshBasicNodeMaterial({ toneMapped: false, transparent: true, depthWrite: false });
  mat.name = 'Ziemia — pył i dym maszyn';
  mat.positionNode = Fn(() => {
    // zr1: położenie na bryle, obiekt; zr2: rozrzut, promień, wznoszenie, życie; zr3: numer kłębu, odcień, krycie, ziarno.
    const z1 = attribute('zr1', 'vec4').toVar(), z2 = attribute('zr2', 'vec4').toVar(), z3 = attribute('zr3', 'vec4').toVar(), o = uint(z1.w.add(0.5)).mul(uint(4)).toVar();
    const czas = u.czas.div(z2.w).add(z3.x).toVar(), nr = floor(czas).toVar(), wiek = fract(czas).toVar(), h = i => los(nr, z3.w, i);
    const p = z1.xyz.add(vec3(h(1).sub(0.5).mul(16), h(2).sub(0.5).mul(z2.x.mul(2)), h(3).mul(6))).toVar();
    const t = wiek.mul(z2.w).toVar(), baza = B.obiekty.element(o).xyz.add(B.obiekty.element(o.add(uint(1))).xyz.mul(p.x)).add(B.obiekty.element(o.add(uint(2))).xyz.mul(p.y)).add(B.obiekty.element(o.add(uint(3))).xyz.mul(p.z)).toVar();
    // Wznoszenie słabnie, wiatr rozpędza kłąb.
    const c = baza.add(wiatr.mul(t).mul(wiek.mul(0.7).add(0.5))).add(vec3(0, 0, z2.z.mul(t).mul(float(1).sub(wiek.mul(0.35))))).toVar();
    const r = mix(z2.y.mul(0.2), z2.y, sqrt(wiek)).mul(h(4).mul(0.5).add(0.75)).toVar(), kat = h(5).mul(6.28).add(wiek.mul(h(6).sub(0.5)).mul(1.6)).toVar();
    const V = normalize(vec3(0, 0, u.wys).sub(c)).toVar(), X = normalize(vec3(V.y.negate(), V.x, 0.0001)).toVar(), Y = V.cross(X), q = positionGeometry.xy, s = sin(kat), k = cos(kat);
    uvD.assign(q);
    st.assign(vec4(smoothstep(0, 0.09, wiek).mul(smoothstep(1, 0.35, wiek)).mul(z3.z), z3.y, h(7), wiek));
    const w = c.add(X.mul(q.x.mul(k).sub(q.y.mul(s)).mul(r))).add(Y.mul(q.x.mul(s).add(q.y.mul(k)).mul(r))).toVar();
    // Słońce i mgła na cały kłąb liczą się w wierzchołku: w pikselu mnożyłyby się przez dziesiątki warstw.
    sw.assign(vec2(cien.probkuj(c, vec3(0, 0, 1)).mul(pogoda.cien(c)), exp(length(c.sub(vec3(0, 0, u.wys))).div(-24000)).oneMinus().mul(0.86)));
    lok.assign(w);
    return w;
  })();
  mat.colorNode = Fn(() => {
    const d = length(uvD).toVar(), n1 = texture(szum, uvD.mul(0.16).add(st.z.mul(13))).toVar(), n2 = texture(szum, uvD.mul(0.47).add(st.z.mul(7)).sub(st.w.mul(0.12))).toVar();
    const gest = smoothstep(1, 0.15, d.add(n1.r.sub(0.5).mul(0.9)).add(n2.b.sub(0.5).mul(0.45))).toVar();
    const barwa = mix(vec3(0.4, 0.33, 0.255), vec3(0.075, 0.07, 0.066), st.y).toVar();
    // Prosty kształt kuli: strona od Słońca jaśniejsza, spód w cieniu.
    const sl = sw.x, wyp = uvD.y.mul(0.25).add(n2.r.sub(0.5).mul(0.5)).add(0.62);
    const dzien = smoothstep(-0.14, 0.18, u.sun.z).mul(0.95).add(0.05), osw = vec3(0.2, 0.22, 0.26).add(vec3(1.17, 0.99, 0.77).mul(max(0, u.sun.z).mul(0.4).add(0.38)).mul(sl).mul(wyp).mul(1.1));
    return vec4(mix(barwa.mul(osw), vec3(0.42, 0.47, 0.55), sw.y).mul(dzien), gest.mul(st.x));
  })();
  const siatka = new Mesh(g, mat);
  siatka.name = mat.name; siatka.frustumCulled = false; siatka.renderOrder = 8;
  let n = 0;
  return { siatka, nowaKlatka() { n = 0; },
    zrodla(nazwa, obiekt, d) {
      const Z = DYMY[nazwa];
      if (!Z) return;
      Z.forEach((z, k) => {
        const ile = d > 5000 ? Math.ceil(z[7] / 3) : z[7];
        for (let i = 0; i < ile && n < LIMIT; i++, n++) {
          const o = n * 4;
          a1.array.set([z[0], z[1], z[2], obiekt], o); a2.array.set([z[3], z[4], z[5], z[6]], o); a3.array.set([i / ile, z[8], z[9] * (d > 5000 ? 1.5 : 1), k * 40 + i + obiekt * 101], o);
        }
      });
    },
    koniecKlatki() {
      siatka.visible = siatka.visible && n > 0; g.instanceCount = Math.max(1, n);
      for (const a of [a1, a2, a3]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, n * 4)); a.needsUpdate = true; }
    } };
}
