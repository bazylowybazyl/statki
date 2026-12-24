// TOR SZYBKIEGO RUCHU: fala światła, wzór z `scripts/blender/tor21/koncepcje/trasa/fala.py`. Świecą NIERUCHOME cewki, a jasność
// każdej zależy tylko od odległości od platformy. Liczby (`opis.fala`) przychodzą z eksportu, tu jest sam wzór: dla karty i dla testu.
import { clamp, exp, float, fract, log, max, min, mix, pow, select, smoothstep, vec3 } from 'three/tsl';

/** Jasność cewki 0…1 w odległości `dx` od środka platformy (dodatnia = przed nią), `polowa` — pół długości platformy [m]. */
export function jasnoscFali(F, m, dx, polowa) {
  const u = Math.max(Math.abs(dx) - polowa * F.polowa, 0) / (dx > 0 ? m.przod : m.tyl), o = Math.min(1, Math.max(0, (F.koniec - u) / .9));
  return Math.exp(-Math.pow(u, F.zanik[0]) * F.zanik[1]) * o * o * (3 - 2 * o);
}
export function jasnoscFaliTSL(F, dx, polowa, tyl, przod) {
  const u = max(dx.abs().sub(polowa.mul(F.polowa)), 0).div(select(dx.greaterThan(0), przod, tyl)).toVar(), o = clamp(float(F.koniec).sub(u).div(.9), 0, 1).toVar();
  return exp(exp(log(max(u, 1e-5)).mul(F.zanik[0])).mul(-F.zanik[1])).mul(o.mul(o).mul(float(3).sub(o.mul(2))));
}
/** Barwa świecącej powierzchni: ciemna woda → cyjan → prawie biel pod samą platformą. */
export function barwaFaliTSL(F, f) {
  const b = pow(clamp(f.sub(.62).div(.38), 0, 1), 1.4).mul(.45).toVar();
  return mix(vec3(...F.barwa), vec3(...F.biel), b).mul(f);
}

/** Zasięg efektu pędu wzdłuż szyn [m]: ładowanie (od oka po dal przed platformą), ślad kopa i żar hamulców za nią. */
export const ZASIEG_PEDU = Object.freeze({ przod: 24000, tyl: 15000 });
/**
 * Ładowanie cewek i ślad kopa: pulsy z ostrym czołem biegną przed okręt w JEGO ramie, więc nie stają ani nie cofają się przy żadnej liczbie
 * klatek. `ped` = (ładunek, droga czoła [m], hamulec, pchnięcie), `dx` — odległość od środka platformy, dodatnia przed nią.
 */
export function ladowanieTSL(ped, dx) {
  const u = fract(ped.y.sub(dx).div(3200)), puls = smoothstep(0, .07, u).mul(exp(u.mul(-3.6))), przod = smoothstep(-5400, -3600, dx).mul(exp(max(dx, 0).div(-11000))).mul(smoothstep(ZASIEG_PEDU.przod * .7, ZASIEG_PEDU.przod - 1000, dx).oneMinus());
  const za = max(dx.negate(), 0), slad = exp(za.div(-4200)).mul(smoothstep(ZASIEG_PEDU.tyl * .6, ZASIEG_PEDU.tyl - 1000, za).oneMinus());
  return min(ped.x.mul(puls.mul(.85).add(.15)).mul(przod).add(ped.w.mul(slad).mul(.8)), 1);
}
/** Żar hamulców magnetycznych na cewkach: pod platformą najjaśniejszy, za nią stygnie. */
export function zarHamulcaTSL(ped, dx, polowa) {
  const za = max(dx.negate().sub(polowa), 0), przed = max(dx.sub(polowa), 0);
  return ped.z.mul(exp(za.div(-3600))).mul(exp(przed.div(-420))).mul(smoothstep(ZASIEG_PEDU.tyl * .6, ZASIEG_PEDU.tyl - 1000, za).oneMinus());
}
/** Barwa żaru: bursztyn, w najgorętszym miejscu prawie biały. */
export function barwaZaruTSL(z) { return mix(vec3(1.0, .20, .03), vec3(1.25, .78, .36), z.mul(z)).mul(z); }
