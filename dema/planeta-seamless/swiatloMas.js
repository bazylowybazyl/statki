// Światło chmur, które planeta ustawia w profilu (`profil.chmury.rzezba`, `profil.chmury.noc`). Bez tych pól funkcje oddają null, a kod shadera się nie zmienia.
import * as TSL from 'three/tsl';
import { poleKlebow } from '../../src/3d/planetaReguly/obloki.js';

const { If, clamp, dot, float, length, max, mix, smoothstep, texture3D, vec3 } = TSL;

/**
 * Wielkie masy widziane z góry: wieże, bruzdy i jaśniejsze połacie zamiast równej bieli. To samo pole kłębów, które cieniuje chmury kuli (`obloki.js`), więc przy
 * zejściu rysunek zostaje. `pion` — kierunek punktu chmury, `piksel` [km]. Zwraca mnożnik światła o średniej poniżej 1.
 */
export function rzezbaMas(p, pion, piksel) {
  const sila = p.barwy?.rzezba;
  if (!sila) return null;
  const szum = q => texture3D(p.n, q, float(0)), pole = poleKlebow(TSL, szum), x = p.bezDryfu(pion).mul(p.R).toVar(), px = max(piksel, 0.02).toVar();
  const bok = p.slonce.sub(pion.mul(dot(pion, p.slonce))).toVar(), wBok = bok.div(max(length(bok), 0.05)).toVar(), krok = px.mul(0.8).add(2.4).toVar();
  const f = pole(x, px).toVar(), blisko = f.sub(pole(x.add(wBok.mul(krok)), px, 2)), dalej = f.sub(pole(x.add(wBok.mul(krok.mul(3.4))), px, 2)), polac = szum(x.div(1130).add(vec3(0.27, 0.71, 0.09)).add(f.mul(0.006))).rgb.sub(vec3(0.5125, 0.4809, 0.4804)).toVar();
  const s = clamp(dalej.mul(0.19).add(blisko.mul(0.15)).add(f.mul(0.1)).add(polac.x.mul(1.15)).add(polac.y.mul(1.05)).add(polac.z.mul(0.75)).add(0.58), 0.24, 1);
  return mix(1, s.mul(1.16), sila).toVar();
}

/** Łuna miasta na chmurze w kierunku `pion`: barwa razy siła, tylko nocą. `noc` 0…1, `spod` 0…1 — jak blisko podstawy chmury leży próbka. */
export function lunaChmury(p, pion, noc, spod) {
  const n = p.barwy?.noc;
  if (!n || !p.luna) return null;
  const w = vec3(0).toVar();
  If(noc.greaterThan(0.01), () => { w.assign(vec3(...n.luna).mul(p.luna(pion)).mul(noc).mul(mix(n.zWierzchu, 1, spod.isNode ? TSL.pow(max(spod, 0), 1.4) : spod ** 1.4))); });
  return w;
}
export const nocChmur = mu => float(1).sub(smoothstep(-0.21, -0.07, mu));
