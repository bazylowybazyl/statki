// ============================================================
// NOWA GRA — MATERIAŁY MAPY UKŁADU (TSL). Jeden graf na rodzaj (kula planety, powietrze, dysk pierścieni, księżyc), a każde ciało dostaje lekki
// materiał na tych samych węzłach: liczby i tekstury w `material.uniforms`. Słońce, ring, pas, skały i niebo są pojedyncze.
//
// Oko stoi w zerze sceny, więc `positionWorld` to promień widzenia. Kula siatki ma biegun w +Y i zwykłe `uv()`, tak jak planety gry: te same
// obiekty tekstur (dzień, noc i chmury w sRGB, brzeg przycięty). Jasności są dobrane do postu gry (bloom 0,38, ACES).
// AGENT: tekstura zastępcza osobna na każdy węzeł, bo three skleja wiązania po uuid tekstury z chwili budowy.
// ============================================================
import * as THREE from 'three/webgpu';
import { Fn, If, abs, atan, attribute, cameraProjectionMatrix, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, fwidth, length, max, min, mix, modelViewMatrix, modelWorldMatrix, normalGeometry, normalize, positionGeometry, positionWorld, pow, reflect, screenSize, sin, smoothstep, sqrt, step, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { EARTH_BITE } from '../../data/earthBite.js';
import { earthBiteFrame } from '../../game/earthBiteShape.js';
import { earthBiteCoords } from '../../3d/earthBite.tsl.js';
import { teksturaObiektu, teksturaZastepcza } from '../../3d/tsl/teksturaObiektu.js';
import { ZASIEG_POWIETRZA } from './rozstaw.js';

const wart = (klucz, zero, typ) => uniform(zero, typ).onObjectUpdate(({ material }) => material.uniforms[klucz].value);
const v3 = (k) => wart(k, new THREE.Vector3(), 'vec3'), v4 = (k) => wart(k, new THREE.Vector4(0, 0, 0, 0), 'vec4'), f1 = (k) => wart(k, 0, 'float');
const mapa = (klucz, uvn, r = 0, g = 0, b = 0) => teksturaObiektu(klucz, teksturaZastepcza(r, g, b, 0), uvn);
/** Od 1 (przy `b` i dalej) do 0 (przy `a`): WGSL nie przyjmuje smoothstep z odwróconymi krawędziami. */
const spad = (a, b, x) => smoothstep(b, a, x).oneMinus();
const hasz = (p) => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453));
const szum = Fn(([p]) => {
  const i = floor(p).toVar(), f = fract(p).toVar(), w = f.mul(f).mul(f.mul(-2).add(3)).toVar(), h = (x, y, z) => hasz(i.add(vec3(x, y, z)));
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), w.x), mix(h(0, 1, 0), h(1, 1, 0), w.x), w.y), mix(mix(h(0, 0, 1), h(1, 0, 1), w.x), mix(h(0, 1, 1), h(1, 1, 1), w.x), w.y), w.z);
}).setLayout({ name: 'mapaSzum', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
/** Normalna kuli w scenie (siatka ma promień 1). */
const normalna = () => normalize(varying(modelWorldMatrix.mul(vec4(positionGeometry, 0)).xyz, 'vMapaN'));

function material(nazwa, fragment, o = {}) {
  const m = new THREE.NodeMaterial(); m.name = `mapa: ${nazwa}`; m.fragmentNode = fragment; m.lights = m.fog = false; m.rulonBend = false; Object.assign(m, o); return m;
}
const PRZEZROCZYSTY = Object.freeze({ transparent: true, depthWrite: false, forceSinglePass: true }), SWIATLO = Object.freeze({ ...PRZEZROCZYSTY, blending: THREE.AdditiveBlending });

// ---- GRYZ ZIEMI: otwór liczony wprost w miejscu piksela. Promień wpada przez niego na wewnętrzną ścianę kuli o środku na powierzchni.
const RAMA = earthBiteFrame(EARTH_BITE), GRYZ_C = vec3(...RAMA.C), GRYZ_E = vec3(...RAMA.E), GRYZ_N = vec3(...RAMA.N);
/** Kreska przy całkowitych `x`: szerokość `w`, a gdy piksel jest większy (`p`), szersza i słabsza, żeby nie migotała. */
const kreska = (x, w, p) => { const s = max(p, w), d = abs(fract(x.add(0.5)).sub(0.5)); return spad(s, 0, d).mul(float(w).div(s)); };
/**
 * Misa zabudowana przez Terra Novę: tarasy, drogi w dół i drobne światła na granatowym metalu, z daleka ciemna. P — punkt kuli, D — promień widzenia,
 * L — Słońce (osie siatki), w — `earthBiteCoords`, piksel — jego bok na kuli.
 */
const wnetrzeGryzu = (P, D, L, w, piksel) => {
  const B = w.w, a = P.sub(GRYZ_C).toVar(), b = dot(a, D).toVar(), t = b.negate().add(sqrt(max(b.mul(b).sub(dot(a, a)).add(B.mul(B)), 0))), Q = P.add(D.mul(t)).toVar(), q = dot(Q, L).toVar();
  // słońce świeci tam, skąd widać je przez otwór
  const X = Q.add(L.mul(q.negate().add(sqrt(max(q.mul(q).add(1).sub(dot(Q, Q)), 0))))), g = Q.sub(GRYZ_C).div(B).toVar(), slonce = max(dot(g, L).negate(), 0).mul(spad(B.mul(1.04), B.mul(0.94), length(X.sub(GRYZ_C)))).toVar();
  const px = piksel.div(B).mul(1.5).toVar(), h = max(length(Q).oneMinus(), 0).div(B).toVar(), pietro = h.mul(8).toVar(), drog = floor(pietro).mul(-2).add(24), drogi = atan(dot(g, GRYZ_N), dot(g, GRYZ_E)).div(2 * Math.PI).mul(drog);
  const metal = mix(vec3(0.075, 0.1, 0.155), vec3(0.17, 0.11, 0.11), smoothstep(0.5, 0.72, szum(g.mul(5)))).mul(szum(g.mul(19)).mul(0.7).add(0.6)).mul(kreska(drogi, 0.07, px.mul(4)).mul(0.5).oneMinus()).add(vec3(0.11, 0.15, 0.2).mul(kreska(pietro, 0.09, px.mul(8))));
  const c = g.mul(30).toVar(), i = floor(c).toVar(), k = vec3(hasz(i), hasz(i.add(11.3)), hasz(i.add(27.1))).toVar(), r = max(px.mul(24), 0.16).toVar(), swiatlo = spad(r, r.mul(0.3), length(fract(c).sub(0.5).sub(k.sub(0.5).mul(0.5)))).mul(float(0.16).div(r).pow(2)).mul(step(0.6, hasz(i.add(43.7))));
  return metal.mul(slonce.mul(0.9).add(0.4)).mul(smoothstep(0, 0.4, h).mul(0.65).add(0.35)).add(mix(vec3(2.6, 1.35, 0.55), vec3(0.7, 1.9, 2.5), step(0.82, k.x)).mul(swiatlo).mul(k.y.mul(1.4).add(0.5)).mul(smoothstep(0.02, 0.12, h)));
};

const KULE = new Map();
/**
 * Powierzchnia planety bez mapy: te same kafle reguł co w grze (`src/3d/planetaReguly/`), czytane z kamery mapy. { dzien, noc, woda, N — normalna z rzeźbą }.
 * Miarą szczegółu jest piksel, liczony jak w `globZRegul.js`.
 */
function zKafli(kafle, R) {
  const dir = normalize(positionGeometry).toVar(), vx = dFdx(dir).toVar(), vy = dFdy(dir).toVar(), dx = length(vx).mul(R).toVar(), dy = length(vy).mul(R).toVar();
  const g = kafle.czytaj(dir, vx, vy, max(max(min(dx, dy), max(dx, dy).mul(0.45)), 1).toVar()), E = vec3(dir.z, 0, dir.x.negate()).div(max(length(dir.xz), 0.004)).toVar();
  return { dzien: g.barwa, noc: g.noc, woda: g.woda, N: normalize(modelWorldMatrix.mul(vec4(dir.sub(E.mul(g.nachylenie.x)).sub(cross(dir, E).mul(g.nachylenie.y)), 0)).xyz).toVar() };
}
/**
 * Kula planety. Klucze: uSlonce — kierunek ku Słońcu, uOs — biegun; uBarwa — barwa i kontrast mapy dnia; uSwiatlo — jasność, brzegi zmroku, gaz; uWagi — noc, woda,
 * chmury, barwa z mapy chmur; uChmury — barwa i krycie; uPowietrze — barwa i siła przy brzegu tarczy; uPierscien — oś i waga cienia, uZakres — od, dokąd [promienie]; uGryz.
 * `reguly` { kafle, R [m] } — planeta bez map: własny graf, bo czyta własne kafle. Reszta planet dzieli jeden.
 */
function grafKuli(reguly = null) {
  if (KULE.has(reguly?.kafle)) return KULE.get(reguly?.kafle);
  const L = v3('uSlonce'), os = v3('uOs'), barwa = v4('uBarwa'), sw = v4('uSwiatlo'), wagi = v4('uWagi'), kolChmur = v4('uChmury'), air = v4('uPowietrze'), pier = v4('uPierscien'), zakres = v4('uZakres'), gryz = f1('uGryz');
  const tDzien = mapa('tDzien', uv(), 110, 104, 98), tNoc = mapa('tNoc', uv()), tWoda = mapa('tWoda', uv()), tChmury = mapa('tChmury', uv()), tProfil = mapa('tProfil', vec2(0.5));
  const graf = Fn(() => {
    const N = normalna().toVar(), D = normalize(positionWorld).toVar(), q = uv().toVar(), ndl = dot(N, L).toVar(), ndv = max(dot(N, D).negate(), 0).toVar();
    const grunt = reguly ? zKafli(reguly.kafle, reguly.R) : { dzien: tDzien.rgb, noc: tNoc.rgb.mul(vec3(1.5, 1.12, 0.8)), woda: tWoda.r, N: null };
    const dzien = smoothstep(sw.y, sw.z, ndl).toVar(), s = max(grunt.N ? dot(grunt.N, L) : ndl, 0).mul(0.82).add(dzien.mul(0.18)).toVar(), wsch = normalize(cross(os, N).add(1e-5)).toVar();
    // chmura, która rzuca cień na to miejsce, stoi od niego w stronę Słońca
    const chm = vec3(tChmury.rgb).toVar(), cien = pow(tChmury.sample(q.add(vec2(dot(L, wsch).mul(0.0035), dot(L, cross(N, wsch)).mul(0.003)))).r, 1 / 2.2).toVar();
    const c = pow(grunt.dzien, vec3(barwa.w)).mul(barwa.rgb).mul(s).mul(sw.x).toVar();
    const odblask = max(dot(reflect(L.negate(), N), D.negate()), 0).toVar(); c.addAssign(vec3(1, 0.93, 0.8).mul(pow(odblask, 320).mul(0.6).add(pow(odblask, 36).mul(0.1))).mul(grunt.woda).mul(dzien).mul(wagi.y));
    c.mulAssign(cien.mul(0.42).mul(wagi.z).oneMinus());
    const krycie = smoothstep(0.1, 0.85, pow(chm.r, 1 / 2.2)).mul(wagi.z).mul(kolChmur.w);
    c.assign(mix(c, kolChmur.rgb.mul(mix(vec3(1), chm.div(max(chm.r, 0.02)), wagi.w)).mul(s), krycie));
    // cień pierścieni: skąd na dysku przychodzi światło tego miejsca
    const naDysk = dot(N, pier.xyz).negate().div(max(abs(dot(L, pier.xyz)), 1e-3).mul(mix(-1, 1, step(0, dot(L, pier.xyz))))).toVar(), r = length(N.add(L.mul(naDysk))).toVar();
    c.mulAssign(tProfil.sample(vec2(r.sub(zakres.x).div(max(zakres.y.sub(zakres.x), 1e-3)), 0.5)).a.mul(step(0, naDysk)).mul(step(zakres.x, r)).mul(step(r, zakres.y)).mul(0.72).mul(pier.w).oneMinus());
    c.mulAssign(mix(1, pow(ndv, 0.42).mul(0.72).add(0.28), sw.w));
    c.addAssign(grunt.noc.mul(spad(0.06, -0.14, ndl)).mul(3).mul(wagi.x));
    const P = normalize(positionGeometry).toVar(), piksel = float(0).toVar(); piksel.assign(fwidth(length(P.sub(GRYZ_C))));   // pochodna przed gałęzią
    If(gryz.greaterThan(0), () => {
      const w = earthBiteCoords(P, vec4(GRYZ_C, gryz), GRYZ_E).toVar(), e = w.x.div(w.w).toVar();
      c.mulAssign(smoothstep(0.98, 1.24, e.add(szum(vec3(cos(w.z), sin(w.z), 0).mul(17)).mul(0.1))).mul(0.62).add(0.38));      // okopcony brzeg
      If(w.x.lessThan(w.w.add(piksel)), () => {
        const lok = (v) => normalize(vec4(v, 0).mul(modelWorldMatrix).xyz).toVar();
        c.assign(mix(c, wnetrzeGryzu(P, lok(D), lok(L), w, piksel), spad(w.w.add(piksel), w.w.sub(piksel), w.x)));
      });
    });
    const brzeg = ndv.oneMinus().toVar(), zachod = spad(0.34, 0, abs(ndl.sub(0.02)));
    c.addAssign(air.rgb.mul(pow(brzeg, 3.1)).mul(dzien).mul(air.w.mul(0.62)));
    c.addAssign(vec3(1, 0.42, 0.16).mul(brzeg.mul(brzeg)).mul(zachod).mul(air.w.mul(0.16)));
    return vec4(max(c, 0), 1);
  })();
  KULE.set(reguly?.kafle, graf); return graf;
}
export const kluczeKuli = () => ({ uSlonce: { value: new THREE.Vector3(1, 0, 0) }, uOs: { value: new THREE.Vector3(0, 1, 0) }, uBarwa: { value: new THREE.Vector4(1, 1, 1, 1) }, uSwiatlo: { value: new THREE.Vector4(1, -0.015, 0.12, 0) }, uWagi: { value: new THREE.Vector4(0, 0, 0, 0) },
  uChmury: { value: new THREE.Vector4(0, 0, 0, 0) }, uPowietrze: { value: new THREE.Vector4(0, 0, 0, 0) }, uPierscien: { value: new THREE.Vector4(0, 0, 1, 0) }, uZakres: { value: new THREE.Vector4(0, 1, 0, 0) }, uGryz: { value: 0 },
  tDzien: { value: null }, tNoc: { value: null }, tWoda: { value: null }, tChmury: { value: null }, tProfil: { value: null } });
export const materialKuli = (nazwa, uniforms, reguly = null) => material(nazwa, grafKuli(reguly), { uniforms });

let POWIETRZE_G = null;
/** Powłoka powietrza za kulą: jasność z najmniejszej odległości promienia od planety. uSrodek — środek od oka i promień, uGaz — barwa i siła, uGruby — grubość [promienie]. */
export function materialPowietrza(nazwa, uniforms) {
  if (!POWIETRZE_G) {
    const L = v3('uSlonce'), S = v4('uSrodek'), gaz = v4('uGaz'), h = f1('uGruby');
    POWIETRZE_G = Fn(() => {
      const D = normalize(positionWorld).toVar(), t = dot(S.xyz, D).toVar(), Q = D.mul(max(t, 0)).sub(S.xyz).toVar(), l = length(Q).toVar(), e = l.div(S.w).toVar();
      // oko tuż nad planetą: promień, który od niej ucieka, nie idzie przez powietrze
      const g = exp(max(e.sub(1), 0).div(max(h, 1e-4)).mul(-1.9)).mul(smoothstep(0, 0.3, t.div(S.w)));
      const lit = smoothstep(-0.34, 0.42, dot(Q.div(max(l, 1e-6)), L)).toVar(), przod = pow(max(dot(D, L), 0), 9).mul(1.7);
      return vec4(mix(vec3(1, 0.5, 0.24), gaz.rgb, smoothstep(0.06, 0.5, lit)).mul(g).mul(lit.add(przod)).mul(spad(h.mul(3).add(1), h.mul(1.6).add(1), e)).mul(gaz.w.mul(1.35)), 1);
    })();
  }
  return material(`powietrze ${nazwa}`, POWIETRZE_G, { ...SWIATLO, side: THREE.BackSide, uniforms });
}
export const kluczePowietrza = (slonce) => ({ uSlonce: slonce, uSrodek: { value: new THREE.Vector4(0, 0, 0, 1) }, uGaz: { value: new THREE.Vector4(0, 0, 0, 0) }, uGruby: { value: 0.02 } });
export const PROMIEN_POWIETRZA = ZASIEG_POWIETRZA;

let DYSK = null;
/** Dysk pierścieni z profilu gry (barwa i krycie wzdłuż promienia). Od strony Słońca jasny, od ciemnej świeci tylko tym, co przepuszcza. */
export function materialDysku(nazwa, uniforms) {
  if (!DYSK) {
    const L = v3('uSlonce'), S = v4('uSrodek'), os = v3('uOs'), zakres = v4('uZakres'), profil = mapa('tProfil', vec2(0.5));
    DYSK = Fn(() => {
      const z = vec4(profil.sample(vec2(length(positionGeometry.xy).sub(zakres.x).div(zakres.y.sub(zakres.x)), 0.5))).toVar(), D = normalize(positionWorld).toVar(), mu = dot(D, os).toVar(), mu0 = dot(L, os).toVar();
      const p = positionWorld.sub(S.xyz).div(S.w).toVar(), wz = dot(p, L).toVar(), cien = step(wz, 0).mul(spad(1.015, 0.985, length(p.sub(L.mul(wz))))), jasna = step(mu.mul(mu0), 0);
      // promień pod ostrym kątem idzie przez grubszą warstwę
      const a = pow(max(z.a.oneMinus(), 1e-3), float(1).div(clamp(abs(mu).mul(1.6), 0.25, 1))).oneMinus().toVar();
      return vec4(z.rgb.mul(vec3(1.4, 1.24, 1.06)).mul(mix(z.a.oneMinus().mul(0.7).add(0.1), 1, jasna)).mul(zakres.z).mul(cien.mul(0.96).oneMinus()), a.mul(0.97));
    })();
  }
  return material(`pierścień ${nazwa}`, DYSK, { ...PRZEZROCZYSTY, side: THREE.DoubleSide, uniforms });
}
export const kluczeDysku = (slonce, profil) => ({ uSlonce: slonce, uSrodek: { value: new THREE.Vector4(0, 0, 0, 1) }, uOs: { value: new THREE.Vector3(0, 0, 1) }, uZakres: { value: new THREE.Vector4(0, 1, 1, 0) }, tProfil: { value: profil } });

let KSIEZYC = null;
/** Księżyc olbrzyma: mapa gry (uBarwa.w = 1) albo rysunek z szumu w swojej barwie. */
export function materialKsiezyca(nazwa, uniforms) {
  if (!KSIEZYC) {
    const L = v3('uSlonce'), barwa = v4('uBarwa'), t = mapa('tDzien', uv());
    KSIEZYC = Fn(() => {
      const g = positionGeometry, wlasna = barwa.rgb.mul(szum(g.mul(4)).mul(0.4).add(0.72)).mul(szum(g.mul(13)).mul(0.3).add(0.8));
      return vec4(mix(wlasna, t.rgb.mul(1.25), barwa.w).mul(max(dot(normalna(), L), 0).mul(1.35).add(0.004)), 1);
    })();
  }
  return material(`księżyc ${nazwa}`, KSIEZYC, { uniforms });
}
export const kluczeKsiezyca = (slonce, barwa) => ({ uSlonce: slonce, uBarwa: { value: new THREE.Vector4(...barwa, 0) }, tDzien: { value: null } });

/** Słońce: ziarna jasnego gazu, brzeg tarczy ciemniejszy. */
export const materialSlonca = () => material('Słońce', Fn(() => {
  const n = max(dot(normalna(), normalize(positionWorld)).negate(), 0), z = szum(positionGeometry.mul(26)).mul(0.5).add(szum(positionGeometry.mul(61)).mul(0.5));
  return vec4(mix(vec3(5.5, 2.1, 0.5), vec3(9, 6.6, 3.9), pow(n, 0.55)).mul(z.mul(0.5).add(0.72)), 1);
})());
/** Blask wokół Słońca na kwadracie; `rs` — promień tarczy w jego połowie boku. */
export const materialBlasku = (rs) => material('blask Słońca', Fn(() => {
  const r = length(uv().sub(0.5).mul(2)).toVar(), e = max(r.sub(rs), 0).toVar();
  return vec4(vec3(1, 0.74, 0.42).mul(exp(e.div(rs.mul(1.6).add(0.012)).negate()).mul(1.9)).add(vec3(1, 0.6, 0.3).mul(exp(e.mul(-9))).mul(0.42)).add(vec3(0.9, 0.55, 0.34).mul(exp(e.mul(-3.4))).mul(0.085)).mul(spad(1, 0.15, r)), 1);
})(), { ...SWIATLO });

/** Ring Terra Novy: zamieszkana obręcz, po nocnej stronie świecą okna i drogi. Z daleka drobny rysunek przechodzi w średnią, żeby nie migotał. */
export const materialRingu = (srodek, slonce) => material('ring Terra Novy', Fn(() => {
  const x = uv().x.mul(2600).toVar(), y = uv().y, drobne = smoothstep(0.35, 1.1, fwidth(x)).toVar(), h = mix(fract(sin(floor(x).mul(12.9898)).mul(43758.5453)), 0.5, drobne).toVar(), dz = max(dot(normalize(vec3(positionWorld.sub(srodek).xy, 0)), slonce), 0).toVar();
  // z bliska każdy odcinek dzieli się na drobne okna
  const p = vec2(uv().x.mul(2600 * 14), y.mul(16)).toVar(), male = step(0.5, fract(sin(dot(floor(p), vec2(12.9898, 78.233))).mul(43758.5453))).mul(spad(0.5, 0.3, abs(fract(p.x).sub(0.5)))).mul(spad(0.5, 0.25, abs(fract(p.y).sub(0.5)))).mul(3.2);
  const okna = mix(step(0.38, h).mul(spad(0.5, 0.1, abs(fract(x).sub(0.5)))), 0.36, drobne).mul(mix(male, 1, smoothstep(0.25, 0.9, fwidth(p.x)))).mul(spad(0.34, 0.2, abs(y.sub(0.5)))), linia = spad(0.07, 0, abs(y.sub(0.16))).add(spad(0.07, 0, abs(y.sub(0.84)))), noc = smoothstep(0, 0.45, dz).mul(-0.86).add(1);
  return vec4(vec3(0.62, 0.58, 0.5).mul(h.mul(0.3).add(0.72)).mul(dz.mul(0.92).add(0.03)).add(vec3(1.9, 1.35, 0.72).mul(okna).mul(h.mul(0.9).add(0.4)).mul(noc).mul(1.1)).add(vec3(0.5, 1.25, 1.5).mul(linia).mul(0.75).mul(noc)), 1);
})(), { side: THREE.DoubleSide });

/** Pas asteroid: punkty stałej wielkości na ekranie, zawsze na końcu głębi, więc każde ciało je zasłania. px — skala punktu, f — ogniskowa [px], alfa. */
export function materialPasa(px, f, alfa) {
  const a = attribute('miejsce', 'vec4'), widok = modelViewMatrix.mul(vec4(a.xyz, 1)), c = cameraProjectionMatrix.mul(widok), r = max(a.w.mul(0.62).mul(px), a.w.mul(150).div(widok.z.negate()).mul(f)).min(2.6), v = varying(a.w, 'vMapaPas');
  return material('pas asteroid', vec4(vec3(0.56, 0.43, 0.34).mul(v.mul(0.16).add(0.5)), clamp(v.mul(0.5).add(0.3), 0, 1).mul(alfa).mul(spad(1, 0.55, length(uv().sub(0.5).mul(2))))), { ...PRZEZROCZYSTY, vertexNode: vec4(c.xy.add(positionGeometry.xy.mul(r).mul(2).div(screenSize).mul(c.w)), c.w, c.w) });
}
/** Skały przy celu w pasie: instancje z miejscem i promieniem (`iMiejsce`) i obrotem (`iObrot`, kwaternion). */
export function materialSkal(slonce) {
  const m = attribute('iMiejsce', 'vec4'), q = attribute('iObrot', 'vec4'), obroc = (v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), n = varying(obroc(normalGeometry), 'vMapaSkala'), g = positionGeometry;
  return material('skały', vec4(mix(vec3(0.3, 0.25, 0.21), vec3(0.46, 0.4, 0.34), szum(g.mul(5))).mul(max(dot(normalize(n), slonce), 0).mul(1.25).add(0.01)).mul(szum(g.mul(17)).mul(0.5).add(0.72)), 1), { positionNode: obroc(g).mul(m.w).add(m.xyz) });
}

/** Niebo: dwie warstwy gwiazd i mgławica w odcieniu frakcji. Sześcian wokół oka, rysowany pierwszy i bez głębi. */
export function materialNieba(mgla) {
  const d = normalize(positionGeometry), c = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(positionGeometry, 1)));
  const warstwa = (F, prog, r, moc) => {
    const p = d.mul(F), i = floor(p), f = fract(p).sub(0.5), h = hasz(i), j = vec3(hasz(i.add(11.3)), hasz(i.add(27.1)), hasz(i.add(43.7))).sub(0.5).mul(0.62), b = spad(r, r * 0.2, length(f.sub(j))).mul(step(prog, h));
    return mix(vec3(1, 0.82, 0.64), vec3(0.7, 0.82, 1), hasz(i.add(5.5))).mul(b).mul(pow(max(h.sub(prog), 0).div(1 - prog), 3).mul(moc).add(moc * 0.08));
  };
  const w = dot(d, normalize(vec3(0.32, 0.5, 0.8))).div(0.2), pas = exp(w.mul(w).negate()), dym = szum(d.mul(3.2)).mul(0.55).add(szum(d.mul(8.3)).mul(0.3)).add(szum(d.mul(19)).mul(0.15));
  return material('niebo', vec4(warstwa(150, 0.93, 0.1, 2.4).add(warstwa(310, 0.88, 0.15, 0.75)).add(mgla.mul(pas).mul(pow(dym, 2.4)).mul(5)).add(vec3(0.0016, 0.0011, 0.0017)), 1), { side: THREE.BackSide, depthTest: false, depthWrite: false, vertexNode: vec4(c.xy, c.w, c.w) });
}
