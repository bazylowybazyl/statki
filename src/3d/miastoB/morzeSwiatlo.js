// PALMA NOVA, MORZE: wspólne pomocniki TSL gruntu, wody, wodospadów i podłóg: gładkie progi, pasy z wygładzeniem na piksel, światło dnia i nocy.
// Osie materiałów to RAMA MIASTA (X lot, Y kosmos, Z góra); `*S` — ten sam wektor w osiach sceny, których chcą światła gry.
import { abs, clamp, dot, exp, float, floor, fract, max, min, mix, sin, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { luminancjaWidocznosci, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { swiatloPlanety } from '../tor21/materialToru.js';
import { zostawZrodla } from '../swiatloZrodel.js';
import { doSceny } from './ramaB.js';

/** Światło dnia i nocy, te same miary co `WYGLAD` w `zestawMaterial.js`: biel prosto w Słońcu ma ok. 0,84. */
export const SWIATLO = Object.freeze({ slonce: .84, niebo: [.115, .150, .200], barwa: [1, .97, .925], nocNieba: [.0105, .0135, .0215], lampy: [1, .68, .38] });

export const los1 = (x) => fract(sin(x).mul(43758.5453)), los2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
/** Zmienna o typie ze stałej, przypisana w tym miejscu (pułapki 29 i 40: wartość przed gałęzią, bez wykładniczej budowy grafu). */
export const z1 = (w) => { const v = float(0).toVar(); v.assign(w); return v; }, z2 = (w) => { const v = vec2(0).toVar(); v.assign(w); return v; }, z3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; };
/** `smoothstep`, który przyjmuje też malejące progi (stałe odwrócone progi to w WGSL błąd). */
export const gladko = (a, b, x) => (typeof a === 'number' && typeof b === 'number' && a > b ? smoothstep(b, a, x).oneMinus() : smoothstep(a, b, x));
export const trzy = (a) => vec3(...a);
/** Udział pasa szerokości `szer` powtarzanego co `okres` (środek pasa w zerze) w pikselu o śladzie `w` metrów. Gdy okres jest mniejszy od piksela, zostaje średnia. */
export function pas(x, okres, szer, w) {
  const d = abs(fract(x.div(okres).add(.5)).sub(.5)).mul(okres), ostry = clamp(float(szer).mul(.5).sub(d).div(max(w, .02)).add(.5), 0, 1);
  return mix(ostry, float(szer).div(okres), smoothstep(.45, 1.1, w.div(okres)));
}
/** Koło o promieniu r w oczku siatki `okres` × `okres`, z wygładzeniem; `f` — miejsce w oczku −.5…5 (już w metrach). */
export const kolo = (f, r, w) => clamp(float(r).sub(f.length()).div(max(w, .02)).add(.5), 0, 1);
export const komorka = (p, okres) => floor(p.div(okres).add(.5)), wOczku = (p, okres) => fract(p.div(okres).add(.5)).sub(.5).mul(okres);

/** Widoczność Słońca policzona w wierzchołku: półcień planety ma kilometry, więc interpolacja po kaflu wystarcza. */
export const widocznosc = (relS) => vec3(widocznoscSlonca3D(relS));
export const dzienZ = (wid) => clamp(float(luminancjaWidocznosci(wid)), 0, 1);

/**
 * Natężenie światła na powierzchni o normalnej N (rama). `wid` — widoczność Słońca, `cien` 0…1 — cień miasta, `ao` — ile nieba widać,
 * `nl` — gotowy iloczyn ze Słońcem (np. liście, które łapią je z boku).
 */
export function natezenie({ W, N, NS, relS, wid, dzien, cien, ao, nl = null, planeta = true }) {
  const n = nl ?? max(dot(N, W.slonce), 0), gora = N.z.mul(.5).add(.5), E = z3(wid.mul(cien).mul(trzy(SWIATLO.barwa)).mul(n).mul(SWIATLO.slonce));
  // Te same udziały co `ZE_ZRODEL` w `zestawMaterial.js`: w próżni nieba nie ma, zostaje planeta i światło odbite od miasta.
  E.addAssign(trzy(SWIATLO.niebo).mul(zostawZrodla(.4)).mul(gora.mul(.75).add(.25)).mul(dzien).add(trzy(SWIATLO.nocNieba).mul(zostawZrodla(.15))).mul(ao));
  if (planeta) E.addAssign(swiatloPlanety(relS, NS).mul(zostawZrodla(.4)).mul(ao.mul(.8).add(.2)));
  return E;
}
export const doScenyN = (W, N) => doSceny(W, N);
/** Kręgi latarni co `o` metrów: jasno pod słupem, zanik do sąsiada; z daleka średnia. */
export function kregi(p, o, w) {
  const f = wOczku(p, o), r = f.length().div(o * .62), ostre = max(r.oneMinus(), 0);
  return mix(ostre.mul(ostre), float(.20), smoothstep(.35, 1, w.div(o)));
}
export { abs, exp, min, step };
