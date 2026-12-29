// WNĘTRZA ZA OKNAMI NOCĄ (uwaga użytkownika 2026-12-28: „witryny na parterze nocą świecą białą plamą bez wnętrza”).
// Okno mieszkania świeciło gładką plamą z jasnym górnym pasem, a przejście w arkadach jedną barwą. Tu promień wzroku trafia w pudło pokoju
// za szybą (jak witryna w `emisjaHandlu`): ściany, podłoga, lampa pod sufitem, obraz, regał i meble. Z daleka wzór gaśnie do średniej.
// Jasność trzyma się pod progiem bloomu (~0,9), świeci ponad niego tylko klosz lampy.
import { abs, clamp, dot, exp, float, floor, fract, length, max, min, mix, sin, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { hasz31 } from '../budynki-miasta/material.js';

const odw = (v) => float(1).sub(v);
/** Prostokąt o środku (x, y) i połowach (a, b) z miękkim brzegiem `m` metrów. */
const pole = (p, x, y, a, b, m) => odw(smoothstep(0, m, max(abs(p.x.sub(x)).sub(a), abs(p.y.sub(y)).sub(b))));

/**
 * Światło pokoju widziane przez szybę. `X`, `Y` — metry na szybie od lewej i od dołu, `W`, `H` — wymiary okna, `id`, `ziarno` — lokal i egzemplarz,
 * `sw` — barwa lampy, `rama` — { T, B, N, V } w układzie widoku, `pxM` — metry na piksel na szybie. Wołać w `If` tylko z gotowymi zmiennymi.
 */
export function wnetrzeOkna({ X, Y, W, H, id, ziarno, sw, rama, pxM }) {
  const los = (k) => hasz31(vec3(id.add(k * 3.7), ziarno.mul(53).add(k), 6.1)).toVar(), h1 = los(1), h2 = los(2), h3 = los(3), h4 = los(4);
  // niskie okno ma parapet: podłoga jest 0,9 m niżej; sufit 0,35 m nad oknem, ściany boczne 0,8 m dalej niż rama
  const dol = float(0.9).mul(odw(smoothstep(1.9, 2.3, H))).negate().sub(0.02).toVar(), gora = H.add(0.35).toVar(), D = h1.mul(1.8).add(3.2).toVar(), lewa = float(-0.8), prawa = W.add(0.8);
  const a = dot(rama.V, rama.T).toVar(), b = dot(rama.V, rama.B).toVar(), c = max(dot(rama.V, rama.N).negate(), 0.08).toVar();
  const tx = mix(lewa, prawa, step(0, a)).sub(X).div(a.add(step(0, a).sub(0.5).mul(2e-4))).toVar(), ty = mix(dol, gora, step(0, b)).sub(Y).div(b.add(step(0, b).sub(0.5).mul(2e-4))).toVar(), tz = D.div(c).toVar();
  const t = min(min(tx, ty), tz).toVar(), p = vec3(X.add(a.mul(t)), Y.add(b.mul(t)), c.mul(t)).toVar(), y = p.y.sub(dol).toVar();
  const tyl = step(tz, min(tx, ty)).toVar(), poziom = odw(tyl).mul(step(ty, tx)).toVar(), bok = odw(tyl).mul(odw(poziom)), ostro = odw(smoothstep(0.06, 0.25, pxM.mul(c.mul(t).mul(0.35).add(1)))).toVar(), m = pxM.mul(1.5).add(0.01);
  // lampa wisi w połowie pokoju; jasność ścian maleje od niej
  const L = vec3(W.mul(h2.mul(0.4).add(0.3)), gora.sub(0.55), D.mul(0.45)).toVar(), dl = length(p.sub(L)), swieci = float(1.25).div(dl.mul(dl).mul(0.55).add(1)).add(0.16);
  const farba = mix(mix(vec3(0.62, 0.55, 0.45), vec3(0.44, 0.50, 0.42), step(0.35, h3)), mix(vec3(0.58, 0.38, 0.28), vec3(0.42, 0.46, 0.52), step(0.82, h3)), step(0.62, h3)).toVar();
  // tylna ściana: drzwi do przedpokoju albo regał, obraz, listwa przy podłodze
  const s = vec2(p.x, y), drzwi = pole(s, W.mul(h4.mul(0.6).add(0.2)), 1.02, 0.45, 1.02, m).mul(step(h1, 0.5)), xr = W.mul(h4).toVar();
  const regal = pole(s, xr, 1.0, 0.75, 1.0, m).mul(step(0.5, h1)), ks = hasz31(vec3(floor(p.x.div(0.07)), floor(y.div(0.36)), id)), ksiazka = step(0.08, fract(y.div(0.36))).mul(step(fract(y.div(0.36)), ks.mul(0.3).add(0.55)));
  const obraz = pole(s, W.mul(fract(h4.add(0.5))), 1.55, h2.mul(0.25).add(0.3), 0.27, m);
  const sciana = farba.toVar(); sciana.mulAssign(odw(odw(smoothstep(0.08, 0.1, y)).mul(0.35)));
  sciana.assign(mix(sciana, mix(vec3(0.16, 0.10, 0.07), vec3(0.30).add(vec3(ks, fract(ks.mul(7)), fract(ks.mul(13))).mul(0.35)), ksiazka.mul(ostro).mul(0.8)), regal));
  sciana.assign(mix(sciana, vec3(0.10, 0.08, 0.07), drzwi)); sciana.assign(mix(sciana, mix(vec3(0.75, 0.72, 0.66), vec3(h2, h3, h4).mul(0.5).add(0.1), pole(s, W.mul(fract(h4.add(0.5))), 1.55, h2.mul(0.25).add(0.24), 0.21, m)), obraz));
  const deski = fract(p.x.div(0.14)), podloga = vec3(0.30, 0.19, 0.11).mul(hasz31(vec3(floor(p.x.div(0.14)), 2, id)).mul(0.35).mul(ostro).add(0.85)).mul(odw(odw(smoothstep(0.02, 0.06, deski)).mul(0.4).mul(ostro)));
  const kol = sciana.mul(tyl).add(farba.mul(0.85).mul(bok)).add(mix(podloga, vec3(0.62, 0.60, 0.56), step(0, b)).mul(poziom)).mul(swieci).toVar();
  // meble na płaszczyźnie w 0,62 głębokości: kanapa albo stół z krzesłami, roślina
  const tm = D.mul(0.62).div(c), q = vec2(X.add(a.mul(tm)), Y.add(b.mul(tm)).sub(dol)).toVar(), wSrodku = step(tm, t).mul(step(0, q.y)), xm = W.mul(h3.mul(0.5).add(0.25)).toVar();
  const kanapa = max(pole(q, xm, 0.24, 1.0, 0.22, m), pole(q, xm, 0.55, 0.92, 0.28, m)).mul(step(h2, 0.55)), stol = max(pole(q, xm, 0.74, 0.85, 0.03, m), max(pole(q, xm.sub(0.75), 0.36, 0.03, 0.36, m), pole(q, xm.add(0.75), 0.36, 0.03, 0.36, m))).mul(step(0.55, h2));
  const krzeslo = max(pole(q, xm.sub(0.35), 0.62, 0.2, 0.36, m), pole(q, xm.add(0.4), 0.62, 0.2, 0.36, m)).mul(step(0.55, h2)).mul(0.85), rq = q.sub(vec2(W.mul(h1).sub(0.1), 1.0)), roslina = odw(smoothstep(0.30, 0.42, length(rq).add(sin(rq.x.mul(31)).mul(sin(rq.y.mul(27))).mul(0.07)))).mul(step(0.4, h4));
  const mebel = max(max(kanapa, stol), max(krzeslo, roslina)).mul(wSrodku), mb = mix(mix(vec3(0.16, 0.18, 0.22), vec3(0.34, 0.16, 0.10), step(0.5, h4)), vec3(0.05, 0.10, 0.04), roslina);
  kol.assign(mix(kol, mb.mul(0.75), mebel));
  // klosz lampy: jedyna rzecz jaśniejsza niż próg bloomu; poświata wokół niego
  const tl = L.z.div(c), ql = vec2(X.add(a.mul(tl)), Y.add(b.mul(tl))).sub(L.xy), dk = length(ql.mul(vec2(1, 1.5))), jest = step(tl, t.add(0.02));
  kol.addAssign(vec3(1.7).mul(odw(smoothstep(0.13, float(0.15).add(m), dk))).mul(jest)); kol.addAssign(exp(dk.mul(-5)).mul(0.28).mul(jest)); kol.assign(mix(kol, vec3(0.05), pole(ql, 0, 0.42, 0.008, 0.3, pxM.add(0.004)).mul(jest).mul(ostro)));
  // z daleka średnia pokoju, ta sama we wszystkich oknach lokalu
  return mix(vec3(0.40).mul(h3.mul(0.35).add(0.8)), kol, ostro).mul(sw);
}

/**
 * Oświetlona ściana w głębi arkady i loggii: lampy w suficie co 1,6 m rzucają stożki, w dół ciemnieje. `t0` — metry na ścianie, `z` — wysokość
 * w budynku, `parter` — 1 w przejściu na parterze (dochodzą podziały okładziny i drzwi klatki). Zwraca mnożnik jasności (średnia ~0,45).
 */
export function swiatloWneki({ t0, z, parter, fw }) {
  const x = fract(t0.x.div(1.6)).sub(0.5).mul(1.6).toVar(), odSufitu = mix(fract(z.div(3.3)).mul(-3.3).add(3.3), max(float(4.1).sub(z), 0), parter).toVar(), blisko = odw(smoothstep(0.08, 0.5, fw)).toVar();
  const szer = odSufitu.mul(0.34).add(0.10), stozek = exp(x.div(szer).mul(x.div(szer)).negate()).mul(float(1.5).div(odSufitu.mul(1.15).add(1))), tlo = float(0.42).div(odSufitu.mul(0.32).add(1));
  const spoina = odw(smoothstep(0.006, fw.add(0.012), min(abs(fract(t0.x.div(0.8)).sub(0.5)).mul(-0.8).add(0.4), abs(fract(z.div(0.6)).sub(0.5)).mul(-0.6).add(0.3)))).mul(0.45).mul(blisko).mul(parter);
  const xd = fract(t0.x.div(6.4)).sub(0.5).mul(6.4), d = vec2(xd, z), otwor = pole(d, 0, 1.25, 0.95, 1.25, fw.add(0.01)), szyba = max(pole(d, -0.47, 1.25, 0.38, 1.08, fw.add(0.01)), pole(d, 0.47, 1.25, 0.38, 1.08, fw.add(0.01)));
  const drzwi = otwor.mul(parter).mul(blisko);
  return mix(mix(float(0.45), stozek.add(tlo), blisko).mul(odw(spoina)), mix(float(0.03), float(0.62).mul(z.mul(0.16).add(0.55)), szyba), drzwi);
}
