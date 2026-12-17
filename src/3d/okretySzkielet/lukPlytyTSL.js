import { If, cos, cross, dot, float, max, min, normalize, sin, vec3, vec4 } from 'three/tsl';
import { LUK } from '../../okrety-szkielet/plyty/mocowania.js';
import { PROMIEN_WGNIOTU, SZEROKOSC } from '../../okrety-szkielet/plyty/luk.js';

// Odpowiednik zawin() w rdzeniu. Wspólne dla cienia, płyty przy kadłubie i odłamka.
export function lukPlytyTSL(P, o, v, n) {
  const j = o.add(LUK / 4).toVar();
  const punkt = vec4(P.element(j)).toVar();
  If(punkt.w.greaterThan(0), () => {
    const L = punkt.w;
    const kier = vec4(P.element(j.add(1))).toVar(), norm = vec4(P.element(j.add(2))).toVar();
    const F = kier.xyz, N = norm.xyz, M = vec3(cross(N, F)).toVar();
    const d = vec3(v.sub(punkt.xyz)).toVar();
    const f = float(dot(F, d)).toVar(), h = float(dot(N, d)).toVar(), m = float(dot(M, d)).toVar();
    const szer2 = float(L.mul(SZEROKOSC).pow2()).toVar();
    const prom2 = float(L.mul(PROMIEN_WGNIOTU).pow2()).toVar();
    const w = float(max(0, float(1).sub(m.mul(m).div(szer2)))).toVar();
    const g = float(max(0, float(1).sub(f.mul(f).add(m.mul(m)).div(prom2)))).toVar();
    const gleb = float(P.element(o.add(4)).w).toVar();
    const dent = float(gleb.negate().mul(g).mul(g)).toVar();
    const a = float(f.add(kier.w)).toVar(), kat = float(norm.w.mul(w).mul(w)).toVar();
    const grad = float(gleb.mul(4).mul(g).div(prom2)).toVar();
    const nn = float(dot(n, N)).toVar();
    const nf = float(dot(n, F).sub(nn.mul(grad).mul(f))).toVar();
    const nm = float(dot(n, M).sub(nn.mul(grad).mul(m))).toVar();
    v.addAssign(N.mul(dent));
    If(a.greaterThan(0).and(kat.greaterThan(1e-4)), () => {
      const t = float(min(a, L)).toVar(), r = float(L.div(kat)).toVar();
      const s = float(sin(t.div(r))).toVar(), c = float(cos(t.div(r))).toVar();
      const rh = float(r.sub(h).sub(dent)).toVar(), ogon = float(a.sub(t)).toVar();
      const u = float(s.mul(rh).sub(t).add(ogon.mul(c.sub(1)))).toVar();
      const z = float(float(1).sub(c).mul(rh).add(ogon.mul(s))).toVar();
      v.addAssign(F.mul(u).add(N.mul(z)));
      // Pochylenie w poprzek fałdu: pochodna łuku względem kąta × zmiana kąta.
      const dk = float(norm.w.mul(-4).mul(w).mul(m).div(szer2)).toVar();
      const skos = float(r.div(kat).mul(float(1).sub(c)).add(ogon.mul(t).div(L))).toVar();
      nm.subAssign(nn.mul(dk).mul(skos));
      n.assign(normalize(F.mul(nf.mul(c).sub(nn.mul(s))).add(N.mul(nf.mul(s).add(nn.mul(c)))).add(M.mul(nm))));
    }).Else(() => {
      n.assign(normalize(F.mul(nf).add(N.mul(nn)).add(M.mul(nm))));
    });
  });
}
