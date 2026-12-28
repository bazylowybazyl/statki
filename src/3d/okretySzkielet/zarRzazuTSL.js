// STOPIONY METAL po cięciu gorącą wiązką: barwa żaru i stygnięcie (wspólne dla brzegu płyt i ściany w przekroju) oraz materiał ściany.
import * as THREE from 'three/webgpu';
import {
  Discard, Fn, If, abs, attribute, cameraViewMatrix, clamp, cross, dFdx, dFdy, dot, exp, float, fract, length, max, min, mix, modelViewMatrix, mx_noise_float, normalize,
  positionGeometry, positionView, pow, select, smoothstep, uniform, varying, vec3, vec4
} from 'three/tsl';
import { Core3D } from '../core3d.js';
import { swiatloBelek } from './swiatloKadluba.js';
import { widokWAtmosferze } from './atmosfera.js';

/** Strojenie na żywo (narzędzia): czas stygnięcia [s], moc żaru. */
export const RZAZ_WYGLAD = Object.freeze({ stygnie: uniform(16), moc: uniform(1) });

/** Temperatura metalu po `wiek` s od przejścia wiązki: 1,2 — płynny i biały (ułamek sekundy), potem długo pomarańczowy, 0 — zimny (po ~45 s). */
export const temperaturaRzazu = (wiek) => max(0, exp(wiek.div(0.7).negate()).mul(0.34).add(exp(wiek.div(RZAZ_WYGLAD.stygnie).negate()).mul(0.92)).sub(0.06));

/** Barwa żaru dla temperatury 0…1,2: ciemna czerwień, pomarańcz, biel. Ta sama paleta co ślady trafień. */
export function barwaZaru(T) {
  const c = mix(mix(vec3(0.62, 0.008, 0.001), vec3(4.6, 0.88, 0.055), smoothstep(0.24, 0.82, T)), vec3(9, 7.5, 5), smoothstep(0.86, 1.14, T));
  // moc rośnie z temperaturą aż do pomarańczu: stygnący metal ciemnieje płynnie, bez płaskiej czerwonej plamy
  return c.mul(smoothstep(0.02, 0.8, T)).mul(RZAZ_WYGLAD.moc);
}

/**
 * Brzeg blachy przy ranie: `r` = (odległość od brzegu [j.], wiek [s]) z `PulaSladow.rzaz`. → vec4: emisja, osmalenie 0…1.
 * Tuż po cięciu świeci wąska biała krawędź, potem ciepło wchodzi w głąb blachy i czerwienieje.
 */
export const stopionyBrzeg = (r, szum, drobiny) => Fn(() => {
  const w = vec4(0).toVar();
  If(r.x.lessThan(90), () => {
    const u = max(0, r.x.mul(szum.mul(0.7).add(1)).add(drobiny.mul(3.5))).toVar();
    const T = temperaturaRzazu(r.y).mul(exp(u.div(min(r.y, 6).mul(1.5).add(5.5)).negate())).mul(drobiny.mul(0.3).add(1)).toVar();
    w.assign(vec4(barwaZaru(T), smoothstep(8, 36, u).oneMinus().mul(0.82).mul(smoothstep(0, 0.25, r.y))));
  });
  return w;
})();

/** Materiał ściany: nierówny żużel ze smugami po wiązce i zgrubieniami tam, gdzie stopiły się pokłady i wręgi. Graf raz na świat obrazu. */
export function materialRzazu(czas, slonce) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'statkiSzkielet/ściana cięcia';
  m.side = THREE.DoubleSide;
  const a = varying(attribute('rzaz', 'vec4'), 'vRzaz'), p = varying(positionGeometry, 'vRzazP'), nG = varying(attribute('normal', 'vec3'), 'vRzazN');
  const uSlonce = uniform(slonce);
  m.colorNode = Fn(() => {
    const wiek = float(czas.sub(a.w)).toVar();
    Discard(wiek.lessThan(0));
    const grube = float(mx_noise_float(p.mul(0.043))).toVar(), drobne = float(mx_noise_float(p.mul(0.19).add(vec3(5.1, 2.7, 9.3)))).toVar();
    // smugi ciągnione przez wiązkę: gęste wzdłuż, długie w kierunku zamiatania
    const smugi = float(mx_noise_float(vec3(a.x.mul(0.3).add(grube), a.y.mul(0.03), 1.7))).toVar();
    // co ~24 j. pokład, co ~58 j. wręga: grubszy metal stopił się w wałek i dłużej trzyma ciepło
    const linia = (x, krok, pol) => smoothstep(0.6, pol, abs(fract(x.div(krok)).sub(0.5)).mul(krok)).oneMinus();
    const wal = max(linia(a.y.add(grube.mul(9)).add(drobne.mul(2.5)), 24, 4.6), linia(a.x.add(grube.mul(13)).add(drobne.mul(3)), 58, 5.6)).toVar();
    const rant = exp(a.z.div(8).negate()).toVar();
    const rysa = smoothstep(0.015, 0.13, abs(drobne.add(smugi.mul(0.45)))).oneMinus().toVar();
    const st = float(temperaturaRzazu(wiek)).toVar();
    // skorupa żużlu ciemnieje pierwsza, w rysach i wałkach metal zostaje gorący
    const T = st.mul(grube.mul(0.3).add(smugi.mul(0.24)).add(0.6).add(wal.mul(0.24)).add(rysa.mul(0.3)).add(rant.mul(0.36)))
      .sub(st.oneMinus().max(0).mul(max(wal.mul(0.7), max(rysa, rant)).oneMinus()).mul(0.5)).toVar();
    // normalna z wysokości powierzchni (gradient na ekranie, jak faza krawędzi płyt); w układzie kamery, bo świat leży przy 5–10 mln j.
    // z daleka drobna rzeźba gaśnie, inaczej mruga pojedynczymi pikselami
    const bliskosc = smoothstep(0.7, 2.6, length(dFdx(positionView))).oneMinus();
    const h = smugi.mul(1.3).add(wal.mul(2.2)).add(drobne.mul(0.7)).sub(rysa.mul(0.5)).mul(bliskosc).toVar();
    const n0 = normalize(modelViewMatrix.mul(vec4(nG, 0)).xyz).toVar();
    const dx = vec3(dFdx(positionView)).toVar(), dy = vec3(dFdy(positionView)).toVar(), r1 = cross(dy, n0).toVar(), r2 = cross(n0, dx).toVar();
    const det = float(dot(dx, r1)).toVar();
    const grad = r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(select(det.lessThan(0), -1, 1)).toVar();
    const nK = normalize(n0.mul(max(abs(det), 1e-9)).sub(grad.mul(0.8))).toVar(), n = normalize(vec4(nK, 0).mul(cameraViewMatrix).xyz).toVar();
    const S = swiatloBelek(n, Core3D.fx?.grid ?? null);
    const slonceK = cameraViewMatrix.mul(vec4(uSlonce, 0)).xyz, blask = pow(max(dot(nK, normalize(normalize(positionView.negate()).add(slonceK))), 1e-4), 24).mul(0.045);
    // zakrzepły metal: ciemny żużel, a gdzie był najgorętszy, niebieskawy nalot
    const metal = mix(vec3(0.021, 0.018, 0.017), vec3(0.027, 0.031, 0.042), clamp(wal.mul(0.7).add(grube.mul(0.5)), 0, 1)).mul(smugi.mul(0.35).add(1));
    const kolor = metal.mul(vec3(max(dot(n, uSlonce), 0).mul(1.6)).mul(S.slonce).add(S.otoczenie)).add(vec3(blask).mul(S.slonce));
    // duża powierzchnia: pełna moc żaru brzegu zalałaby ją bielą i zjadła rzeźbę metalu
    return vec4(kolor.add(barwaZaru(T).mul(0.4)), 1);
  })();
  return widokWAtmosferze(m);
}
