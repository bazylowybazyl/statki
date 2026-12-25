// ŚWIATŁO PLANETY na powierzchniach ringu: tarcza w dzień oświetla to, co na nią patrzy. Wspólne dla portu, toru, dworca i miasta rozrywki.
import { clamp, dot, length, max, normalize, vec3 } from 'three/tsl';
import { cienCialUniforms } from './cienCial.js';

/** Światło planety na powierzchni o normalnej N: planeta zajmuje prawie pół nieba, więc zawija się daleko za bok. */
export function swiatloPlanety(P, N) {
  const C = cienCialUniforms, doB = C.poswiata.xyz.sub(P).toVar(), d = max(length(doB), 1).toVar(), Lp = doB.div(d).toVar(), s = clamp(C.poswiata.w.div(d), 0, 1), s2 = s.mul(s).toVar();
  const nS = normalize(C.slonce.xyz.sub(C.poswiata.xyz).add(vec3(0, 0, 1e-3))), faza = clamp(dot(nS, Lp.negate()).mul(.72).add(.26), 0, 1), w = s2.mul(.9);
  return C.poswiataBarwa.mul(1 / Math.PI).mul(faza).mul(s2).mul(max(dot(N, Lp).add(w), 0).div(w.add(1)));
}
