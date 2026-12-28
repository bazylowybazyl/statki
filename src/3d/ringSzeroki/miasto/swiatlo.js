// ŚWIATŁO I MIEJSCE W MIEŚCIE WOJSKOWYM. Miasto leży na wewnętrznej stronie obręczy, więc Słońce nigdy nie pada na nie wprost: jasne jest od Ziemi w górze, od lamp ulic
// u stóp ścian i od własnych okien. Bez stałej jasności tła. Osie miasta: x wzdłuż obwodu, y w poprzek ringu, z w górę (ku Ziemi).
import * as THREE from 'three/webgpu';
import { abs, cos, dot, exp, float, length, max, min, normalize, renderGroup, sin, smoothstep, uniform, vec2, vec3, fract, floor, mix, clamp, step } from 'three/tsl';
import { sunVisibility } from '../../sunShadowMask.js';
import { cienCialUniforms } from '../../slonce/cienCial.js';
import { swiatloPlanety } from '../../slonce/swiatloPlanety.js';
import { swiatloRingu } from '../../ringStocznia/swiatloRingu.js';
import { LICO } from '../../../game/ringSzeroki/wymiary.js';

const wsp = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
export const f1 = (w) => { const v = float(0).toVar(); v.assign(w); return v; }, f2 = (w) => { const v = vec2(0).toVar(); v.assign(w); return v; }, f3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; };
/** `oko` w osiach miasta, `okoL` — oko, dla którego powstały listy domów, `progi` — [koniec modeli, koniec domów, 0], `piksel` — [rad], `stale` — ile pierwszych bloków stoi zawsze (stała grafu). */
export function uniformyMiasta() { return { oko: wsp(new THREE.Vector3(), 'miastoOko'), okoL: wsp(new THREE.Vector3(0, 0, 1e7), 'miastoOkoList'), progi: wsp(new THREE.Vector3(4000, 16000, 0), 'miastoProgi'), piksel: wsp(.0009, 'miastoPiksel'), czas: wsp(0, 'miastoCzas'), stale: 0, baza: wsp(new THREE.Vector2(1, 0), 'miastoBaza') }; }

/** Punkt miasta (x, y, z) → położenie względem początku siatek w scenie; normalna w osiach miasta → w scenie. Obręcz zawija miasto ku górze: przy skrajach o 295 m. */
export function naObreczy(U, r, p, n) {
  const t = f1(p.x.div(r)), st = f1(sin(t)), ct = f1(cos(t)), h = f1(sin(t.mul(.5))), rho = r + LICO, s = f1(st.mul(float(rho).sub(p.z))), g = f1(p.z.mul(ct).add(h.mul(h).mul(2 * rho))), c = U.baza.x, k = U.baza.y;
  const w = (a, b, z) => vec3(k.mul(a).sub(c.mul(b)), c.mul(a).negate().sub(k.mul(b)), z); return { poz: w(s, g, p.y), N: n && w(n.x.mul(ct).sub(n.z.mul(st)), n.x.mul(st).add(n.z.mul(ct)), n.y) };
}
export const los1 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
/** Udział pasa [0, w) w okresie, uśredniony po pikselu o szerokości `px`. */
export function pasCo(x, okres, w, px) { const s = f1(max(px, okres * .002).div(okres)), a = f1(x.div(okres)), d = w / okres, calka = (q) => floor(q).mul(d).add(clamp(fract(q), 0, d)); return clamp(calka(a.add(s.mul(.5))).sub(calka(a.sub(s.mul(.5)))).div(s), 0, 1); }

/** Ile piksela o szerokości `px` wokół `a` leży w pasie [od, do]. */
export const pasek = (a, od, do_, px) => clamp(min(a.add(px.mul(.5)), do_).sub(max(a.sub(px.mul(.5)), od)).div(px), 0, 1);
/** Jak `pasCo`, z okresem i szerokością liczonymi w grafie. */
export function pasCoN(x, okres, w, px) { const s = f1(max(px, okres.mul(.002)).div(okres)), a = f1(x.div(okres)), d = w.div(okres), calka = (q) => floor(q).mul(d).add(clamp(fract(q), 0, d)); return clamp(calka(a.add(s.mul(.5))).sub(calka(a.sub(s.mul(.5)))).div(s), 0, 1); }
/** Jaka część domów ustąpiła już klockom malowanym na dachu, 0…1 z odległością. Każdy dom ma własny próg, więc zabudowa rzednie po trochu i nie widać granicy. */
export const ustepuje = (odl, U) => smoothstep(U.progi.y.mul(.5), U.progi.y.mul(.98), odl);
/** Barwy lamp: ulice i doki chłodne, wnętrza ciepłe, biura prawie białe. */
export const ZIMNE = [.66, .85, 1], CIEPLE = [1, .74, .46], JASNE = [1, .96, .88];
/** Światło w punkcie. Słońce świeci spod lądu, więc dochodzi tylko do tego, co wystaje za dolną krawędź (`y` — miejsce w poprzek ringu). `wys` — metry nad najbliższą ulicą, `ulica` 0…1 — ile lamp świeci obok, `zakryte` 0…1 — ile nieba zasłaniają sąsiedzi. */
export function swiatloMiasta({ P, N, pion, wys, ulica, zakryte, y }) {
  const L = f3(normalize(cienCialUniforms.slonce.xyz.sub(P))), nad = f1(max(smoothstep(0, .05, dot(L, pion)), smoothstep(-146300, -146900, y))), nl = f1(max(dot(N, L), 0).mul(nad)), bok = f1(dot(N, pion).abs().oneMinus());
  const lampy = f1(exp(max(wys, 0).div(-46)).mul(bok.mul(.75).add(.25)).mul(.30).add(exp(max(wys, 0).div(-260)).mul(.035)).mul(ulica).add(max(dot(N, pion), 0).mul(ulica).mul(.085)));
  // Oświetlone ulice i dachy świecą w górę: ściana widzi pół takiego gruntu, spód łuku cały, a dach nic.
  const odUlic = f1(dot(N, pion).mul(-.5).add(.5).mul(exp(max(wys, 0).div(-2600))).mul(.12).mul(smoothstep(-149500, -145500, y)));
  const nieba = f1(dot(N, pion).mul(.5).add(.5)); return f3(swiatloPlanety(P, N).mul(zakryte.oneMinus()).mul(nieba.mul(.35).add(.65)).add(vec3(1.62, 1.55, 1.42).mul(nl.mul(sunVisibility()))).add(vec3(...ZIMNE).mul(lampy)).add(vec3(1, .97, .90).mul(odUlic)).add(swiatloRingu().walka(N, P)));
}
/** Cienkie powietrze nad lądem, jak w materiale lądu: dalekie dzielnice bledną tak samo jak grunt obok. `z` — wysokość punktu. */
export function wPowietrzu(kolor, { P, U, z, pion }) {
  const H = 7000, odl = f1(length(P)), dh = f1(U.oko.z.sub(z)), e1 = f1(exp(max(z, -500).div(-H))), e0 = f1(exp(clamp(U.oko.z, -500, 200000).div(-H)));
  const slup = f1(min(odl.mul(abs(dh).greaterThan(40).select(e1.sub(e0).mul(H).div(dh), e1)), e1.mul(H).div(max(abs(dot(P.div(max(odl, 1)), pion)), .004)))), mgla = f1(exp(max(slup, 0).div(-240000)).oneMinus());
  return mix(kolor, swiatloPlanety(P, pion).mul(.22), mgla);
}
export { smoothstep, step };
