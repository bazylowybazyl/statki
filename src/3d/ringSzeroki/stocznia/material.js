// MATERIAŁ STOCZNI WOJSKOWEJ: jeden na wszystkie strefy i poziomy, tworzywo wierzchołka mówi, co rysować (porcelanowy pancerz, granat, posadzka z szynami, ściana maszynowni, sterownia, lampy).
//
// ŚWIATŁO TYLKO Z PRAWDZIWYCH ŹRÓDEŁ. Lampy projektu, świecące taśmy i odbite od ścian Słońce są wypieczone w wierzchołkach (Cycles, `wypiek.py`), tak samo jak to, ile planety widzi każde miejsce.
// Słońce wprost liczy gra, a cień bierze z mapy wypieczonej wzdłuż jego promieni: stocznia i Słońce stoją wobec siebie nieruchomo. Światło bitwy idzie z siatki gry (`swiatloRingu`).
import * as THREE from 'three/webgpu';
import { Fn, If, abs, atan, attribute, clamp, cos, dFdx, dFdy, dot, exp2, float, floor, fract, int, ivec2, length, max, min, mix, modelViewMatrix, normalize, pow, renderGroup, select, sin, smoothstep, step, texture, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { sunVisibility } from '../../sunShadowMask.js';
import { cienCialUniforms, pozycjaWzglOka } from '../../slonce/cienCial.js';
import { swiatloPlanety } from '../../slonce/swiatloPlanety.js';
import { swiatloRingu } from '../../ringStocznia/swiatloRingu.js';
import { planetaWOdbiciu } from '../../tor21/materialToru.js';
import { TWORZYW } from './plik.js';

/** Rodzaje wzoru w palecie (kolejność jak w `gra.py`). */
export const WZOR = Object.freeze({ gladkie: 0, porcelana: 1, granat: 2, posadzka: 3, sciana: 4, sterownia: 5, pasy: 6, okret: 7 });
/** Natężenie Słońca na białej ścianie, to samo co w mieście wojskowym; przez nie mnoży się też wypieczone odbicie (`model.mjs`). */
export const SLONCE = Object.freeze([1.62, 1.55, 1.42]);
const zm = (w) => { const v = float(0).toVar(); v.assign(w); return v; }, zm2 = (w) => { const v = vec2(0).toVar(); v.assign(w); return v; }, zm3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; };
const los = (p) => fract(dot(p, vec2(.06711056, .00583715)).mul(52.9829189).add(dot(p, vec2(12.9898, 78.233)).sin().mul(43758.5453)));
/** Ile piksela leży w rowku co `okres` o szerokości `szer`, bez migotania z daleka. */
const rowek = (x, okres, szer, px) => { const d = float(.5).sub(abs(fract(x.div(okres)).sub(.5))).mul(okres), w = max(px, szer.mul(.5)); return smoothstep(szer.mul(.5).add(w), szer.mul(.5).sub(w).max(0), d).mul(min(szer.div(w), 1)); };

export function uniformyStoczni(slonce) {
  const w = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
  return { baza: w(new THREE.Vector2(1, 0), 'stoczniaBaza'), piksel: w(.0009, 'stoczniaPiksel'), slonce: w(new THREE.Vector3(...slonce), 'stoczniaSlonce'), cien: w(1, 'stoczniaCien'), lampy: w(1, 'stoczniaLampy') };
}
/** Mapa cienia → tekstura dwóch bajtów na teksel. */
export function teksturaCienia(C) { const t = new THREE.DataTexture(C.dane, C.szer, C.wys, THREE.RGFormat, THREE.UnsignedByteType); t.name = 'Stocznia wojskowa • cień Słońca'; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; }

export function materialStoczni({ paleta, cien, mapa, cienG, mapaG, U }) {
  const mat = new THREE.MeshBasicNodeMaterial(); mat.name = 'Stocznia wojskowa';
  const A = [], B = []; for (let i = 0; i < TWORZYW; i++) { const p = paleta[i]; A.push(p ? new THREE.Vector4(...(p.e ?? p.b), p.e && p.r !== WZOR.sterownia ? -1 : p.r) : new THREE.Vector4()); B.push(p ? new THREE.Vector4(p.c, p.m, p.p || 0, 0) : new THREE.Vector4()); }
  const tabA = uniformArray(A, 'vec4').setName('stoczniaBarwy'), tabB = uniformArray(B, 'vec4').setName('stoczniaTworzywa');
  const od = uniform(new THREE.Vector3()).onObjectUpdate(({ object }, self) => self.value.copy(object.userData.od)).setName('stoczniaOd'), krok = uniform(new THREE.Vector3()).onObjectUpdate(({ object }, self) => self.value.copy(object.userData.krok)).setName('stoczniaKrok'), luzPoziomu = uniform(0).onObjectUpdate(({ object }, self) => { self.value = object.userData.luz; }).setName('stoczniaLuz');
  const vL = varyingProperty('vec3', 'vStL'), vN = varyingProperty('vec3', 'vStN'), vA = varyingProperty('vec4', 'vStA'), vB = varyingProperty('vec3', 'vStB'), vE = varyingProperty('vec4', 'vStE');
  mat.positionNode = Fn(() => {
    const w = attribute('w', 'uvec4').toVar(), b16 = (x) => float(x.bitAnd(uint(0xffff))), p = vec3(b16(w.x), b16(w.x.shiftRight(uint(16))), b16(w.y)).mul(krok).add(od).toVar(), nr = int(w.y.shiftRight(uint(16)).bitAnd(uint(255))).toVar(), a = tabA.element(nr).toVar(), b = tabB.element(nr).toVar();
    const q = vec2(float(w.z.bitAnd(uint(4095))), float(w.z.shiftRight(uint(12)).bitAnd(uint(4095)))).div(4095).mul(2).sub(1).toVar(), z = float(1).sub(abs(q.x)).sub(abs(q.y)).toVar(), t = max(z.negate(), 0).toVar(), n = normalize(vec3(q.x.sub(select(q.x.greaterThanEqual(0), t, t.negate())), q.y.sub(select(q.y.greaterThanEqual(0), t, t.negate())), z)).toVar();
    const wykl = float(w.w.shiftRight(uint(24))).sub(128), lampy = vec3(float(w.w.bitAnd(uint(255))), float(w.w.shiftRight(uint(8)).bitAnd(uint(255))), float(w.w.shiftRight(uint(16)).bitAnd(uint(255)))).mul(exp2(wykl)).div(255).mul(select(w.w.equal(uint(0)), float(0), float(1)));
    // Świecący pasek nigdy nie jest węższy od piksela: rośnie w poprzek, a jego blask spada o tyle samo, więc z daleka jest cichą linią, a nie kropkami. Lekko wysuwa się ku oku, żeby nie migał z płytą pod sobą.
    const swieci = step(a.w, -.5).toVar(), W = modelViewMatrix.mul(vec4(p, 1)).xyz.toVar(), odl = length(W).toVar(), pol = exp2(float(w.z.shiftRight(uint(24))).div(23.2)).mul(.02).toVar(), k = clamp(odl.mul(U.piksel).mul(.62).div(pol), 1, 240).toVar();
    p.addAssign(n.mul(pol).mul(k.sub(1)).mul(swieci));
    vL.assign(p); vN.assign(n); vA.assign(vec4(mix(a.rgb, a.rgb.div(pow(k, float(.86))), swieci), a.w)); vB.assign(b.xyz); vE.assign(vec4(lampy, float(w.y.shiftRight(uint(24))).div(230)));
    const v = W.div(max(odl, 1)).negate(), oko = vec3(dot(modelViewMatrix.element(0).xyz, v), dot(modelViewMatrix.element(1).xyz, v), dot(modelViewMatrix.element(2).xyz, v));
    return p.add(oko.mul(odl.mul(2.5e-4).min(40)).mul(swieci));
  })();
  /**
   * Słońce wprost, 0…1: szesnaście próbek mapy z gładką wagą (sześcienny splajn), a każda wie, jaką część teksela zasłania, więc brzeg cienia jest miękki i idzie po krawędzi bryły, nie po schodkach mapy.
   * Część liczy się tylko obok próbek w słońcu: na styku dwóch zasłon w głębi cienia zapalałaby jasne kreski.
   * `s` — droga wzdłuż promieni, `luz` — o ile metrów powierzchnia może leżeć za tym, co zapisała mapa; lżejszy poziom ma ścianki do kilkudziesięciu metrów w głębi (`LUZ_CIENIA`).
   */
  const zMapy = (C, tex, luz, stromo) => Fn(([p, nl]) => {
    const L = vec3(C.L[0], C.L[1], 0), u = p.x.mul(L.y).sub(p.y.mul(L.x)), s = dot(p, L).add(nl.oneMinus().mul(stromo).add(luz).add(luzPoziomu)), x = u.sub(C.u[0]).div(C.u[1] - C.u[0]).mul(C.szer).sub(.5).toVar(), y = p.z.sub(C.z[0]).div(C.z[1] - C.z[0]).mul(C.wys).sub(.5).toVar(), i = floor(vec2(x, y)).toVar(), f = vec2(x, y).sub(i).toVar(), g = f.oneMinus().toVar();
    const prog = s.sub(C.s[0]).div(C.s[1] - C.s[0]).mul(8191).mul(8).toVar(), swiatlo = zm2(vec2(0));      // .x — waga próbek w słońcu, .y — waga odsłoniętych części próbek w cieniu
    const wagi = [g.mul(g).mul(g).div(6), f.mul(f).mul(f.sub(2)).mul(.5).add(2 / 3), g.mul(g).mul(g.sub(2)).mul(.5).add(2 / 3), f.mul(f).mul(f).div(6)].map((w) => w.toVar());
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) {
      const t = texture(tex).load(ivec2(clamp(int(i.x).add(dx - 1), 0, C.szer - 1), clamp(int(i.y).add(dy - 1), 0, C.wys - 1))), kod = t.x.mul(255).add(t.y.mul(65280)).add(.5).toVar(), cien = step(prog, floor(kod.div(8)).mul(8));
      swiatlo.addAssign(vec2(cien.oneMinus(), cien.mul(float(7).sub(floor(kod.mod(8))).div(8))).mul(wagi[dx].x.mul(wagi[dy].y)));
    }
    return min(swiatlo.x.add(swiatlo.y.mul(min(swiatlo.x.mul(8), 1))), 1);
  }), slonceZMapy = zMapy(cien, mapa, 11, 22), slonceWGniezdzie = zMapy(cienG, mapaG, 1.6, 4), [g0, g1] = [cienG.box.slice(0, 3), cienG.box.slice(3)];
  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = zm(length(P)), p = zm3(vL), dx = zm3(dFdx(p)), dy = zm3(dFdy(p)), px = zm(max(max(length(dx), length(dy)), .002)), kod = floor(vA.w.add(.5)).toVar(), wynik = zm3(vec3(0));
    If(vA.w.lessThan(-.5), () => { wynik.assign(vA.rgb.mul(U.lampy)); }).Else(() => {
      const n = zm3(normalize(vN)), jest = (k) => step(abs(kod.sub(k)), .5), a = abs(n), poziomo = zm(step(max(a.x, a.y), a.z)), N = zm3(vec3(n.x.mul(U.baza.x).sub(n.y.mul(U.baza.y)), n.x.mul(U.baza.y).add(n.y.mul(U.baza.x)), n.z)), V = P.div(odl).negate().toVar(), L = zm3(normalize(cienCialUniforms.slonce.xyz.sub(P)));
      // ── Rysunek: płyty w dwóch skalach, w układzie samej ściany ──
      // Kierunek wzdłuż ściany skacze co 1/16 obrotu: miejsce mierzy się kilometrami od środka stoczni, więc gładko obracany kierunek zamieniał wzór na łukach w szum.
      const obrot = zm(floor(atan(n.y, n.x).div(Math.PI / 8).add(.5)).mul(Math.PI / 8)), uv = zm2(mix(vec2(p.y.mul(cos(obrot)).sub(p.x.mul(sin(obrot))), p.z), p.xy, poziomo)), plyta = zm(max(vB.z, 1)), barwa = zm3(vA.rgb), szorst = zm(vB.x), metal = zm(vB.y), okna = zm3(vec3(0));
      const plyty = (sk) => { const w = plyta.mul(sk), h = w.mul(.46), rz = floor(uv.y.div(h)).toVar(), q = vec2(uv.x.add(los(vec2(rz, 7)).mul(w)), uv.y).toVar(), fuga = max(rowek(q.x, w, w.mul(.016), px), rowek(q.y, h, w.mul(.016), px)), widac = smoothstep(w.mul(.42), w.mul(.10), px); return vec2(los(vec2(floor(q.x.div(w)), rz)).sub(.5).mul(widac), fuga.mul(widac)); };
      If(vB.z.greaterThan(.5), () => {
        const D = plyty(float(1)).toVar(), M = plyty(float(.21)).toVar(), sila = mix(float(1), .7, jest(WZOR.porcelana)); barwa.mulAssign(D.x.mul(.34).mul(sila).add(M.x.mul(.18)).add(1).mul(float(1).sub(D.y.mul(.55).add(M.y.mul(.26))))); szorst.addAssign(D.x.mul(.16).add(M.x.mul(.10)));
        // posadzka robocza: szyny i żółte pasy co osiem płyt; ściana maszynowni: pionowe kanały i obejmy
        const szyny = rowek(uv.y, plyta.mul(3.7), plyta.mul(.09), px).mul(jest(WZOR.posadzka)); barwa.assign(mix(barwa, vec3(.42, .30, .12), szyny.mul(.5)));
        If(jest(WZOR.sciana).greaterThan(.5), () => { barwa.mulAssign(rowek(uv.x, plyta.mul(.5), plyta.mul(.09), px).mul(-.55).add(1)); const ob = rowek(uv.y, plyta.mul(1.3), plyta.mul(.035), px); barwa.assign(mix(barwa, vec3(.50, .34, .14), ob.mul(.8))); });
      });
      If(jest(WZOR.pasy).greaterThan(.5), () => { const s = fract(uv.x.add(uv.y).div(max(vB.z, .5))), w = px.div(max(vB.z, .5)); barwa.assign(mix(mix(vec3(.02, .022, .026), vA.rgb, smoothstep(float(.5).sub(w), float(.5).add(w), s)), vA.rgb.mul(.55), smoothstep(.3, .9, w))); });
      // sterownia: jedna ciągła szyba pod okapem, cienkie słupki, wnętrze raz jaśniejsze, raz przygaszone
      If(jest(WZOR.sterownia).greaterThan(.5), () => { const pole = max(vB.z, 4), sl = rowek(uv.x, pole, pole.mul(.07), px), ton = mix(los(vec2(floor(uv.x.div(pole.mul(3))), 3)), float(.5), smoothstep(pole.mul(.4), pole.mul(2.4), px)); okna.assign(vA.rgb.mul(ton.mul(.9).add(.35)).mul(sl.oneMinus())); barwa.assign(vec3(.03, .04, .055)); });
      // ── Światło ──
      const nl = zm(max(dot(N, L), 0)), S = zm(float(0)); If(nl.greaterThan(.002), () => { const w = p.sub(vec3(...g0)).mul(vec3(...g1).sub(p)); If(min(w.x, min(w.y, w.z)).greaterThan(0), () => { S.assign(slonceWGniezdzie(p, nl)); }).Else(() => { S.assign(slonceZMapy(p, nl)); }); S.assign(mix(float(1), S, U.cien)); }); const slonce = zm3(vec3(...SLONCE).mul(S).mul(sunVisibility()));
      const E = zm3(vE.rgb.mul(U.lampy).add(swiatloPlanety(P, mix(N, normalize(cienCialUniforms.poswiata.xyz.sub(P)), .55)).mul(vE.w)).add(swiatloRingu().walka(N, P)));
      const R = zm3(N.mul(dot(N, V).mul(2)).sub(V)), nv = zm(clamp(dot(N, V), 0, 1)), F = zm3(mix(vec3(.04), barwa, metal)), F5 = zm(pow(nv.oneMinus(), 5)), gl = zm(clamp(szorst.oneMinus(), 0, 1)), H = normalize(V.add(L)), nh = zm(max(dot(N, H), 0)), ostr = zm(exp2(gl.mul(8.5).add(1)));
      const otocz = zm3(planetaWOdbiciu(P, R, szorst.mul(.9)).mul(vE.w).add(vE.rgb.mul(U.lampy).mul(.55))), odbicie = zm3(F.add(max(vec3(gl), F).sub(F).mul(F5)));      // w połysku: planeta i oświetlone sąsiedztwo
      wynik.assign(barwa.mul(metal.mul(.88).oneMinus()).mul(E.add(slonce.mul(nl))).add(otocz.mul(odbicie).mul(gl.mul(.75).add(.25))).add(slonce.mul(nl).mul(odbicie).mul(pow(nh, ostr)).mul(ostr.add(8).div(26))).add(okna.mul(U.lampy)));
    });
    return vec4(max(wynik, vec3(0)), 1);
  })();
  return mat;
}
