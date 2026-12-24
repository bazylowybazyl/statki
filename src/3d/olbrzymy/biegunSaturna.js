// RZEŹBA BIEGUNÓW SATURNA [km ponad wysokość z jasności mapy]: sześciokąt północny i oczy cyklonów na obu biegunach. Mapa ma tam tylko
// ciemny błękit, więc sama jasność dawała płaską równinę i z wnętrza chmur nie było widać ani boku sześciokąta, ani ściany oka.
// Wchodzi w wypiek okna samego Saturna (`rzezba` w `przeplywy.js`), wspólny marsz chmur się nie zmienia. Kształt i miejsca są
// te same co na mapie z orbity (`src/data/saturnAtmosphere.js`). Ściana oka ma 75 km, jak w pomiarach Cassini.
import { abs, cos, exp, float, max, mod, smoothstep } from 'three/tsl';
import { SATURN_ATMOSPHERE } from '../../data/saturnAtmosphere.js';
import { polygonMeanCpu, polygonShapeCpu } from '../gasGiantAtmosphere.tsl.js';
import { odw, zm } from './pomoc.tsl.js';

const { hexagon: H, poles: B } = SATURN_ATMOSPHERE, D = Math.PI / 180, SZESC = 90 - H.latC;
/** Uskok na boku sześciokąta, grzbiet nad nim, dno oka i ściana oka [km]. */
export const BIEGUN = Object.freeze({ wnetrze: -24, grzbiet: 9, oko: -26, sciana: 52, scianaPoludnia: 38 });

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Lustro na procesorze: `szer`, `u` w stopniach mapy (u = długość + 180). */
export function rzezbaBiegunaCpu(szer, u) {
  const t = 90 - Math.abs(szer), P = szer > 0 ? B.north : B.south, G = BIEGUN;
  if (t > SZESC + H.outer + 4) return 0;
  let ro = t, h = 0;
  if (szer > 0) {
    const w = ss(SZESC - H.inner, SZESC, t) * (1 - ss(SZESC, SZESC + H.outer, t));
    ro = t / (1 + (polygonShapeCpu(u * D, H.sides, H.phaseU * D) - 1) * w);
    h = G.wnetrze * (1 - ss(SZESC - 0.5, SZESC + 0.4, ro)) + G.grzbiet * Math.exp(-(((ro - SZESC - 0.9) / 0.8) ** 2));
  }
  return h + G.oko * (1 - ss(P.eye * 0.85, P.eyewall * 0.9, ro)) + (szer > 0 ? G.sciana : G.scianaPoludnia) * Math.exp(-(((ro - P.eyewall * 1.12) / (P.eyewall * 0.24)) ** 2));
}

/** Ten sam wzór w wypieku. `lat` [rad], `u` 0–1. */
export function rzezbaBieguna({ lat, u }) {
  const G = BIEGUN, t = zm('float', odw(abs(lat).div(Math.PI / 2)).mul(90)), polnoc = zm('float', lat.greaterThan(0).select(1, 0));
  const a = Math.PI / H.sides, ksztalt = float(Math.cos(a) / polygonMeanCpu(H.sides)).div(cos(mod(u.mul(2 * Math.PI).sub(H.phaseU * D).add(2 * Math.PI), 2 * a).sub(a)));
  const w = smoothstep(SZESC - H.inner, SZESC, t).mul(odw(smoothstep(SZESC, SZESC + H.outer, t))).mul(polnoc);
  const ro = zm('float', t.div(ksztalt.sub(1).mul(w).add(1))), q = zm('float', ro.sub(SZESC + 0.9).div(0.8));
  const bok = odw(smoothstep(SZESC - 0.5, SZESC + 0.4, ro)).mul(G.wnetrze).add(exp(q.mul(q).negate()).mul(G.grzbiet)).mul(polnoc);
  const oko = (P, sciana) => { const s = zm('float', ro.sub(P.eyewall * 1.12).div(P.eyewall * 0.24)); return odw(smoothstep(P.eye * 0.85, P.eyewall * 0.9, ro)).mul(G.oko).add(exp(max(s.mul(s), 0).negate()).mul(sciana)); };
  return bok.add(oko(B.north, G.sciana).mul(polnoc)).add(oko(B.south, G.scianaPoludnia).mul(odw(polnoc)));
}
