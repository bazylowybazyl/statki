// PALMA NOVA: NABRZEŻE MARINY ZERO. Trzy kilometry placu między kanałem a jachtami: falista mozaika wzdłuż wody, za nią ogrody w zaokrąglonych
// polach, co czwarte z basenem. Ten sam układ pól czyta grunt (`grunt.js`, rysunek) i drzewa (`drzewaMorza.js`, co gdzie rośnie).
import { abs, clamp, float, floor, fract, length, max, min, mix, sin, step, vec2, vec3 } from 'three/tsl';
import { MARINA } from '../../game/miastoB/zycie.js';
import { gladko, los2, pas, trzy, z1, z2, z3 } from './morzeSwiatlo.js';

/** Pole ogrodu [m]: rozstaw, połowa boków, promień rogu; od jakiej odległości od wody zaczynają się ogrody. */
const ROZSTAW = [132, 94], POLOWA = [54, 36], ROG = 24, OD_WODY = 58;
/** Zapas placu za krańcami pomostów, jak `teren.plac` w projekcie. */
const ZAPAS = [300, 200], DO_G = 700;

/** 1 na placu mariny. `S.marina` = [x od, x do] z `uklad.json`. */
export const wMarinie = (S, X0, q) => z1(step(S.marina[0] - ZAPAS[0] - X0, q.x).mul(step(q.x, S.marina[1] + ZAPAS[1] - X0)).mul(step(q.y, DO_G)).mul(step(2, q.y)));
/**
 * Pole ogrodu w punkcie planu: `d` — metry od jego brzegu (ujemne w środku), `los` — los pola, `f` — miejsce względem środka. Rzędy falują wzdłuż
 * nabrzeża, co druga para pól jest jednym długim ogrodem, a dwie aleje na ukos (`MARINA.aleje`) i place przy pomostach tną je po swojemu, więc plac
 * nie układa się w kratę. Los poniżej 0,2 to basen, powyżej 0,86 pusty plac z rozetą.
 */
export function poleMariny(q, X0) {
  const y = q.y.add(sin(q.x.div(210)).mul(19)).add(sin(q.x.div(83)).mul(6)), rzad = z1(floor(y.div(ROZSTAW[1]))), u = z2(vec2(q.x.add(los2(vec2(rzad, 3.3)).mul(ROZSTAW[0] * 2)), y).div(vec2(...ROZSTAW)));
  const para = z1(floor(u.x.div(2))), razem = z1(step(los2(vec2(para, rzad.add(11))), .55)), k = z2(vec2(mix(floor(u.x), para.mul(2).add(.5), razem), rzad)), los = z1(los2(k.add(4.7))), los_b = z1(los2(k.yx.add(1.9))), f = z2(vec2(mix(fract(u.x).sub(.5), u.x.sub(para.mul(2)).sub(1), razem), fract(u.y).sub(.5)).mul(vec2(...ROZSTAW)));
  const pol = z2(vec2(POLOWA[0] - ROG, POLOWA[1] - ROG).mul(vec2(los_b.mul(.85).add(.30), los.mul(.75).add(.30))).add(vec2(razem.mul(ROZSTAW[0] * .5), 0))), e = z2(abs(f).sub(pol)), d = z1(length(max(e, 0)).add(min(max(e.x, e.y), 0)).sub(ROG).add(step(.86, los).mul(400)));
  for (const [x0, g0, x1, g1] of MARINA.aleje) { const l = Math.hypot(x1 - x0, g1 - g0); d.assign(max(d, float(MARINA.polAlei + 5).sub(abs(q.x.add(X0 - x0).mul(-(g1 - g0) / l).add(q.y.sub(g0).mul((x1 - x0) / l)))))); }
  for (const [x, g, r] of MARINA.place) d.assign(max(d, float(r).sub(length(q.sub(vec2(x - X0, g)))))); return { d, los, f };
}
/** Czy w tym miejscu rośnie drzewo ogrodu mariny (0 / 1), `los` 0…1 — los drzewa. */
export function drzewoMariny(q, L, los, X0) { const p = poleMariny(q, X0); return z1(step(p.d, -4).mul(step(OD_WODY + 6, L)).mul(step(.20, p.los)).mul(step(los, p.los.mul(.5).add(.35)))); }

/** Rysunek nabrzeża na barwie `kolor` (zmienna), tam gdzie leży plac mariny. */
export function ogrodyMariny({ S, X0, q, L, w, n2, n3, bruk, trawa, kolor }) {
  if (!S.marina) return;
  const jest = wMarinie(S, X0, q), p = poleMariny(q, X0), wP = max(w, .3), pokrycie = (d) => clamp(d.negate().div(wP).add(.5), 0, 1);
  // mozaika: kremowe i terakotowe fale płyną równolegle do brzegu; dalej niż piksel zostaje ich średnia
  const fala = L.add(sin(q.x.div(11)).mul(3.4)).add(sin(q.x.div(37)).mul(2.2)), wzor = pas(fala, 11, 5.2, w), waskie = pas(fala.add(5.5), 11, .7, w), moz = z3(mix(vec3(.66, .59, .47), vec3(.46, .245, .150), wzor)); moz.assign(mix(moz, vec3(.10, .30, .31), waskie.mul(.8))); moz.mulAssign(n3.mul(.16).add(.92));
  const plac = z3(bruk.mul(vec3(1, .97, .90))); plac.assign(mix(plac, moz, gladko(9, 11, L).mul(gladko(47, 45, L)))); plac.assign(mix(plac, vec3(.74, .70, .62), clamp(float(1.5).sub(abs(L.sub(48))).div(wP).add(.5), 0, 1)));
  // rozeta na pustym placu: kręgi terakoty i kremu wokół fontanny
  const rf = length(p.f), rozeta = z3(mix(plac, mix(vec3(.62, .55, .43), vec3(.46, .245, .150), pas(rf, 9, 4.2, w)), pokrycie(rf.sub(34)))); rozeta.assign(mix(rozeta, vec3(.06, .50, .56), pokrycie(rf.sub(7)))); plac.assign(mix(plac, rozeta, step(.86, p.los).mul(gladko(OD_WODY + 30, OD_WODY + 34, L))));
  // ogrody: krawężnik, rabata w kwiatach, trawnik albo basen z białym brzegiem
  const ogrody = z1(gladko(OD_WODY, OD_WODY + 3, L)), kwiaty = mix(mix(vec3(.62, .10, .13), vec3(.80, .42, .07), step(.5, fract(p.los.mul(7.7)))), vec3(.60, .24, .46), step(.78, fract(p.los.mul(3.1)))), pole = z3(mix(plac, vec3(.72, .68, .60), pokrycie(p.d))); pole.assign(mix(pole, mix(kwiaty, trzy([.05, .11, .025]), gladko(.42, .60, n3).mul(gladko(3, 1, w)).add(gladko(1, 3, w).mul(.45))), pokrycie(p.d.add(1.2)))); pole.assign(mix(pole, trawa.mul(1.18), pokrycie(p.d.add(4.6))));
  const basen = z1(step(p.los, .20)), o = length(p.f.div(vec2(27, 16))).sub(1).mul(20); pole.assign(mix(pole, mix(vec3(.74, .70, .62), vec3(.05, .50, .56).mul(n2.mul(.5).add(.75)), pokrycie(o.add(2.2))), pokrycie(o).mul(basen)));
  plac.assign(mix(plac, pole, ogrody)); kolor.assign(mix(kolor, plac, jest));
}
