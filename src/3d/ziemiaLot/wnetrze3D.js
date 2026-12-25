// Wnętrze gryzu: jedna siatka od orbity po ścianę przed dziobem. Wierzchołki zagęszczają się przy punkcie najbliższym
// kamery, pozycje liczą się względem kamery (CPU w podwójnej precyzji), więc skała nie drży przy milionach metrów.
// Barwa, żar dna, pęknięcia i pole siłowe — z zatwierdzonego cieniowania dzisiejszej Ziemi (`earthBiteShade`).
import * as THREE from 'three/webgpu';
import { Discard, Fn, abs, atan, cos, dFdx, dFdy, dot, float, length, max, min, mix, normalize, positionGeometry,
  sin, smoothstep, varyingProperty, vec3, vec4 } from 'three/tsl';
import { EARTH_BITE_TSL, earthBiteCoords, earthBiteShade } from '../earthBite.tsl.js';
import { zabudowaNaSkale } from './terraNova/material.js';
import { KOLUMNY, WIERSZE, ZAPAS_SCIANY, asinh, betaM, odstepSciany, powietrzeGryzu, psiNaWysokosci, sinh, wysokoscBrzegu, wysuniecieTSL } from './ksztaltTSL.js';

function siatka() {
  const S = KOLUMNY + 1, poz = new Float32Array(S * (WIERSZE + 1) * 3);
  let v = 0;
  for (let i = 0; i <= WIERSZE; i++) for (let j = 0; j < S; j++) {
    poz[v++] = 2 * j / KOLUMNY - 1; poz[v++] = i / WIERSZE; poz[v++] = 0;
  }
  const idx = new Uint32Array(KOLUMNY * WIERSZE * 6);
  let k = 0;
  for (let i = 0; i < WIERSZE; i++) for (let j = 0; j < KOLUMNY; j++) {
    const a = i * S + j, b = a + 1, c = a + S, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(poz, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return geo;
}

export function wnetrzeGryzu(g) {
  const lok = varyingProperty('vec3', 'vGryzLok'), pos = varyingProperty('vec3', 'vGryzP');
  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  mat.name = 'Ziemia — wnętrze gryzu';
  mat.positionNode = Fn(() => {
    const s = g.siatka;
    const dPhi = s.z.mul(sinh(positionGeometry.x.mul(g.k))).toVar();
    const phi = s.x.add(dPhi).toVar();
    // Górny kres nieco ponad terenem. Rzeźba przesuwa ścianę w poziomie, resztę ucina fragment.
    const betaR = betaM(g, phi, float(1.55)).div(g.R).toVar();
    const psiGora = psiNaWysokosci(g, betaR, wysokoscBrzegu(g, phi).add(ZAPAS_SCIANY)).toVar();
    const a = asinh(s.y.div(s.w)).toVar(), b = asinh(psiGora.sub(s.y).div(s.w)).toVar();
    const dPsi = s.w.mul(sinh(mix(a.negate(), b, positionGeometry.y))).toVar();
    const psi = max(0, s.y.add(dPsi)).toVar();
    const beta = betaM(g, phi, psi).toVar();
    const u = vec3(sin(psi).mul(cos(phi)), sin(psi).mul(sin(phi)), cos(psi).negate()).toVar();
    const P0 = u.mul(beta).toVar();
    const odstep = odstepSciany(g, dPhi, psi, dPsi, a.add(b));
    const D = wysuniecieTSL(g, P0, odstep).w.toVar();
    // Różnica u − u0 z tożsamości, bez odejmowania dwóch dużych liczb.
    const pol = dPsi.mul(0.5), polF = dPhi.mul(0.5);
    const dS = cos(s.y.add(pol)).mul(sin(pol)).mul(2).toVar();
    const dC = sin(s.y.add(pol)).mul(sin(pol)).mul(-2);
    const s0 = sin(s.y), dcF = sin(s.x.add(polF)).mul(sin(polF)).mul(-2), dsF = cos(s.x.add(polF)).mul(sin(polF)).mul(2);
    const du = vec3(dS.mul(cos(phi)).add(s0.mul(dcF)), dS.mul(sin(phi)).add(s0.mul(dsF)), dC.negate());
    const wynik = u.mul(beta.sub(g.beta0)).add(du.mul(g.beta0)).add(g.stopa).sub(u.mul(D)).toVar();
    lok.assign(wynik);
    pos.assign(P0.sub(u.mul(D)));
    return wynik;
  })();
  mat.fragmentNode = Fn(() => {
    const P = vec3(pos).toVar();
    const piksel = max(length(dFdx(lok)), length(dFdy(lok))).toVar();
    // Wysokość nad poziomem mórz: |C·R + P| − R bez wielkich liczb.
    const wys = P.z.add(dot(P, P).div(2 * g.R)).toVar();
    const phi = atan(P.y, P.x).toVar();
    const nadBrzegiem = wys.sub(wysokoscBrzegu(g, phi)).toVar();
    Discard(nadBrzegiem.greaterThan(piksel.mul(1.5).add(35)));
    const C = g.osC, p = g.osE.mul(P.x).add(g.osN.mul(P.y)).add(C.mul(P.z)).div(g.R).add(C).toVar();
    const sun = g.osE.mul(g.slonce.x).add(g.osN.mul(g.slonce.y)).add(C.mul(g.slonce.z)).toVar();
    const bite = vec4(C, g.b), c = earthBiteCoords(p, bite, g.osE).toVar();
    const sh = earthBiteShade(p, sun, c, bite, g.osE, piksel.div(g.R));
    const rzezba = wysuniecieTSL(g, P, piksel.mul(0.42)).toVar();
    // Normalna gładkiej ściany z cieniowania, do niej spadek rzeźby.
    const n0 = vec3(dot(sh.normal, g.osE), dot(sh.normal, g.osN), dot(sh.normal, C)).toVar();
    const n = normalize(n0.sub(rzezba.xyz.sub(n0.mul(dot(n0, rzezba.xyz))))).toVar();
    const oko = normalize(lok).negate().toVar();
    const zaglebienie = smoothstep(-9000, 5200, rzezba.w);
    const albedo = sh.albedo.mul(mix(0.62, 1.32, zaglebienie)).toVar();
    // Świeża skorupa pod samym brzegiem: warstwy skał, sadza i osypisko.
    const slonceNad = dot(normalize(p), sun).toVar();
    const swiatlo = smoothstep(-0.05, 0.2, slonceNad).toVar();
    const barwaSlonca = mix(vec3(1.25, 0.62, 0.32), vec3(1.12, 1.03, 0.92), smoothstep(0, 0.4, slonceNad));
    const tn = zabudowaNaSkale(g, P, g.slonce);
    const prosto = max(0, dot(n, g.slonce)).mul(sh.shadow).mul(tn.cien.x).toVar();
    const barwa = albedo.mul(1.32).mul(barwaSlonca.mul(prosto).mul(swiatlo)
      .add(vec3(0.075, 0.08, 0.088).mul(swiatlo).mul(tn.cien.y).mul(mix(0.5, 1, zaglebienie)))
      .add(vec3(1, 0.56, 0.2).mul(tn.blask.mul(mix(0.35, 1.1, zaglebienie))))).toVar();
    const fr = float(1).sub(abs(dot(n, oko)));
    barwa.addAssign(vec3(...EARTH_BITE_TSL.field).mul(sh.field.mul(EARTH_BITE_TSL.fieldGain))
      .mul(fr.mul(fr).mul(0.65).add(0.35)).mul(float(1).sub(min(prosto.mul(2), 1).mul(0.85))));
    barwa.addAssign(sh.emit.mul(mix(1.15, 0.8, zaglebienie)));
    if (g.walka) barwa.addAssign(g.walka.siatka({ n, barwa: albedo, reszta: barwa }));
    return vec4(max(powietrzeGryzu(g, barwa, lok), vec3(0)), 1);
  })();
  const mesh = new THREE.Mesh(siatka(), mat);
  mesh.name = 'Ziemia — wnętrze gryzu';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
