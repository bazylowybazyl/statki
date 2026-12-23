// Lawa na karcie: jęzory, fałdy tesser i kopuły tym samym wzorem co `src/game/planeta21/lawa.js` (fizyka i kamera),
// a tylko dla obrazu popękane płyty bazaltu, które mają najwyżej metr głębokości.
import { If, dot, float, floor, ivec3, max, min, mix, smoothstep, sqrt, step, texture3D, vec2, vec3 } from 'three/tsl';
import { GRAN_FALDY, KALDERA, NALESNIK, SZCZYT_FALDY, TARCZA } from '../../src/game/planeta21/lawa.js';
import { ZASIEG_KRATERU } from '../../src/game/planeta21/kratery.js';
import { N } from './pole.js';

/** Oktawa po sfałdowaniu: `n` wartość, `g` jej gradient (albo null). */
export function falda(n, udzial, g = null) {
  const s = sqrt(n.mul(n).add(GRAN_FALDY * GRAN_FALDY)).toVar();
  const wynik = n.add(float(SZCZYT_FALDY).sub(s).mul(2).sub(n).mul(udzial)).toVar();
  // Pochodna: (1 − f) − 2 f · n / s
  if (g) g.mulAssign(udzial.oneMinus().sub(udzial.mul(2).mul(n).div(s)));
  return wynik;
}

/** x: wysokość jęzorów [m], y: jej pochodna po polu, z: numer jęzora (0…liczba progów). `szer` poszerza czoło do piksela. */
export function jezory({ progi, wysokosc, czolo }, n, szer) {
  const w = max(szer, czolo).toVar(), z = vec3(0).toVar();
  for (let i = 0; i < progi.length; i++) {
    const t = n.sub(progi[i]).div(w).add(1).mul(0.5).clamp(0, 1).toVar(), s = t.mul(t).mul(float(3).sub(t.mul(2))).toVar();
    z.addAssign(vec3(s.sub(0.5).mul(wysokosc[i]), t.mul(t.oneMinus()).mul(3).div(w).mul(wysokosc[i]), s));
  }
  return z;
}

/** Kształt kopuły dla `krateryOktawy`: x wysokość, y pochodna po `t`, w promieniach. */
export function ksztaltKopuly(t, los) {
  const s = max(0, float(1).sub(t.div(ZASIEG_KRATERU))).toVar(), w = smoothstep(0.55, 0.62, los).toVar();
  const krok = (a, b) => {
    const u = t.sub(a).div(b - a).clamp(0, 1).toVar();
    return vec2(u.mul(u).mul(float(3).sub(u.mul(2))), u.mul(u.oneMinus()).mul(6 / (b - a)));
  };
  const krater = krok(0.05, 0.17).toVar(), brzeg = krok(0.78, 1.12).toVar();
  const tarcza = vec2(s.mul(s).mul(TARCZA).sub(krater.x.oneMinus().mul(KALDERA)), s.mul(-2 * TARCZA / ZASIEG_KRATERU).add(krater.y.mul(KALDERA)));
  return mix(tarcza, vec2(brzeg.x.oneMinus(), brzeg.y.negate()).mul(NALESNIK), w);
}

/**
 * Płyty zastygłej lawy: komórki Woronoja z ośmiu sąsiadów. `q` — faza oktawy w komórkach, `wezel` — początek adresu.
 * Zwraca { szczelina: odległość do granicy w komórkach, kier: kierunek od granicy, los: vec3 płyty, srodek i sasiad:
 * droga do środka płyty i do środka najbliższej sąsiedniej }.
 */
export function plyty(szum, q, wezel) {
  const c0 = floor(q.sub(0.5)).toVar(), d1 = float(9).toVar(), d2 = float(9).toVar();
  const o1 = vec3(0).toVar(), o2 = vec3(0).toVar(), los = vec3(0).toVar();
  for (let i = 0; i < 8; i++) {
    const c = c0.add(vec3(i & 1, i >> 1 & 1, i >> 2)).toVar();
    const r = texture3D(szum, ivec3(c.add(wezel)).mul(ivec3(29, 17, 41)).bitAnd(ivec3(N - 1))).setSampler(false).xyz.toVar();
    const d = c.add(0.5).add(r.sub(0.5).mul(0.7)).sub(q).toVar(), l = dot(d, d).toVar();
    const pierwszy = step(l, d1).toVar(), drugi = step(l, d2).mul(pierwszy.oneMinus()).toVar();
    d2.assign(mix(mix(d2, l, drugi), d1, pierwszy));
    o2.assign(mix(mix(o2, d, drugi), o1, pierwszy));
    d1.assign(min(d1, l));
    o1.assign(mix(o1, d, pierwszy));
    los.assign(mix(los, r, pierwszy));
  }
  const os = o2.sub(o1).toVar(), l = max(0.001, sqrt(dot(os, os))).toVar();
  return { szczelina: d2.sub(d1).div(l.mul(2)).toVar(), kier: os.div(l).toVar(), los, srodek: o1, sasiad: o2 };
}
