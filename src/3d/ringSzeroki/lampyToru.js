// LAMPY TORU GŁÓWNEGO: ciągła listwa po obu stronach szyny. To prawdziwe źródło: widać ją samą, a z tych samych miejsc i tej samej mocy świecą
// na siebie szyna, filary, grunt i woda pod mostem. W tunelu świecą linie rury (`tunel.js`).
// Listwa ma kilka metrów, więc z daleka rysuje się jako wstążka szeroka na piksel i odpowiednio słabsza: prowadzi wzrok po horyzont bez migotania.
import { BufferAttribute, CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, OneFactor, Sphere, Vector3, ZeroFactor } from 'three/webgpu';
import { Fn, abs, attribute, clamp, cross, dot, exp, float, length, max, min, mix, normalize, sin, smoothstep, sqrt, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { zbierzZakres } from '../zakresyWysylki.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { LICO } from '../../game/ringSzeroki/wymiary.js';
import { ILE_JEDN } from '../../game/ringSzeroki/mapa.js';
import { D_TORU, tunelToru, wysokoscToru } from '../../game/tor21/profilToru.js';

/** Miejsca listew względem osi szyny [m]: w poprzek (ku górnej krawędzi lądu dodatnio) i w górę. */
export const LISTWY = [[-472, -640], [547, -640]];
const BARWA = [1, .80, .55], SZER = 8, JASNOSC = 9, BLISKO = 2.6;
/** Rury tunelu, te same co w `tunel.js`: [w poprzek, wysokość, moc, ciepła]. */
export const LINIE_TUNELU_LADU = [[1130, 730, 1, 1], [-1130, 730, 1, 1], [1352, -880, .55, 0], [-1352, -880, .55, 0]];
const f = (v) => v.toVar();

/** Światło listew w punkcie `q` (w poprzek, w górę od osi szyny) na ściance o normalnej `n` w tych samych osiach. Linia bez końca: maleje z odległością. */
export function odListew(q, n) {
  const E = float(0).toVar();
  for (const [y, z] of LISTWY) { const v = f(vec2(y, z).sub(q)), r = f(max(length(v), 1)); E.addAssign(max(dot(n, v.div(r)).mul(.9).add(.1), 0).mul(118).div(r.add(120))); }
  return vec3(...BARWA).mul(E);
}
/** To samo od linii w rurze tunelu. */
export function odLiniiTunelu(q, n) {
  const E = vec3(0).toVar();
  for (const [y, z, moc, c] of LINIE_TUNELU_LADU) { const v = f(vec2(y, z).sub(q)), r = f(max(length(v), 1)); E.addAssign((c ? vec3(1, .76, .46) : vec3(.34, .92, 1)).mul(max(dot(n, v.div(r)).mul(.85).add(.15), 0)).mul(210 * moc).div(r.add(130))); }
  return E;
}
/** Smuga listew w wodzie: `q` jak wyżej, `R` — odbity promień (w poprzek, w górę, bez składowej wzdłuż toru), `sigma` — rozrzut nachyleń fal. */
export function smugaListew(q, R, sigma) {
  const E = float(0).toVar(), dl = f(max(length(R), .04)), k = f(R.div(dl)), s = f(sigma.mul(2).add(.012));
  for (const [y, z] of LISTWY) { const v = f(vec2(y, z).sub(q)), r = f(max(length(v), 1)), w = f(v.div(r)), mija = f(k.x.mul(w.y).sub(k.y.mul(w.x))); E.addAssign(exp(f(mija.div(s)).mul(mija.div(s)).negate()).mul(smoothstep(0, .3, dot(k, w))).mul(JASNOSC * SZER * .8).div(s.mul(r))); }
  return vec3(...BARWA).mul(min(E, 2.2));
}

const DL = 2048, DALEKO = 8;      // odcinek w jednostkach siatki; za 440 km ośmiokrotny
export function lampyToru(C, lad, U) {
  const JED = lad.jednostka, ILE = 900, g = new InstancedBufferGeometry(), dane = new InstancedBufferAttribute(new Float32Array(4 * ILE), 4), pxNaRad = uniform(1000), m = new MeshBasicNodeMaterial({ fog: false, toneMapped: false, side: DoubleSide,
    // Dodaje światło, niczego nie zasłania: daleka, słaba linia nie robi się ciemną kreską na jasnym lądzie. Alfa zostaje (reguła `slonce-gry`).
    transparent: true, depthWrite: false, forceSinglePass: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  const p = [], ix = []; LISTWY.forEach(([y, z], i) => { for (const x of [0, 1]) for (const b of [-1, 1]) p.push(x, y, z, b); ix.push(4 * i, 4 * i + 2, 4 * i + 3, 4 * i, 4 * i + 3, 4 * i + 1); });
  g.setAttribute('position', new BufferAttribute(new Float32Array(p.flatMap((v, i) => (i % 4 === 3 ? [] : [v]))), 3)); g.setAttribute('brzeg', new BufferAttribute(new Float32Array(p.filter((v, i) => i % 4 === 3)), 1)); g.setIndex(ix);
  g.setAttribute('odcinek', dane); g.boundingSphere = new Sphere(new Vector3(), 1); g.instanceCount = 0; m.name = 'Terra Nova: lampy toru';
  const vMoc = varyingProperty('float', 'vLampaMoc');
  m.positionNode = Fn(() => {
    const v = attribute('position', 'vec3'), a = attribute('odcinek', 'vec4'), dlug = f(a.y.abs());      // start [jednostki względem oka], długość, wysokość osi na początku i końcu
    const z = f(mix(a.z, a.w, v.x).add(v.z)), x = f(a.x.add(v.x.mul(dlug)).sub(U.reszta.x).mul(JED)), d = f(float(D_TORU / JED).sub(U.oko.y.toFloat()).sub(U.reszta.y).mul(JED).add(v.y));
    const kat = f(x.div(lad.r)), sp = f(sin(kat.mul(.5))), rho = f(float(lad.r + LICO).sub(z)), st = f(rho.mul(sin(kat))), gora = f(z.sub(U.wys).add(rho.mul(2).mul(sp.mul(sp))));
    const P = f(vec3(st.mul(U.baza.y).sub(gora.mul(U.baza.x)), st.mul(U.baza.x).negate().sub(gora.mul(U.baza.y)), d)), odl = f(max(length(P), 1));
    // Wstążka zwrócona do oka. Kierunek toru w tym miejscu obręczy to styczna do niej.
    const ck = f(sqrt(max(float(1).sub(sin(kat).mul(sin(kat))), 0)).mul(abs(kat).lessThan(Math.PI / 2).select(float(1), float(-1)))), T = f(vec3(U.baza.y.mul(ck).add(U.baza.x.mul(sin(kat)).negate()), U.baza.x.mul(ck).negate().sub(U.baza.y.mul(sin(kat))), 0));
    const bok = f(cross(T, P.div(odl))), pol = f(max(float(SZER / 2), odl.div(pxNaRad).mul(.75))); vMoc.assign(clamp(float(JASNOSC * SZER / 2).div(pol), 0, BLISKO));
    return P.add(bok.div(max(length(bok), 1e-3)).mul(pol).mul(attribute('brzeg', 'float')));
  })();
  m.fragmentNode = Fn(() => vec4(vec3(...BARWA).mul(vMoc), 0))();
  const mesh = new Mesh(g, m); mesh.name = m.name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 5;
  C.scene.add(mesh); C.warmup.add({ name: 'Lampy toru na ringu', objects: () => [mesh], phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
  let n = 0; const roznica = (d) => d - Math.round(d / ILE_JEDN) * ILE_JEDN;
  function odcinek(S, x0, dl) {
    const s0 = x0 * JED, s1 = (x0 + dl) * JED; if (n >= ILE || tunelToru((s0 + s1) / 2)) return;
    const o = 4 * n++; dane.array[o] = roznica(x0 - S.E0[0]); dane.array[o + 1] = dl; dane.array[o + 2] = wysokoscToru(s0); dane.array[o + 3] = wysokoscToru(s1);
  }
  function ustaw(S, kam) {
    n = 0; pxNaRad.value = kam.pxNaRad;
    if (S.wys < 900000) {
      const duzy = DL * DALEKO, sr = Math.floor(S.X / duzy), blisko = 22, daleko = 120;      // 440 km gęsto, potem 2500 km rzadziej
      for (let i = -daleko; i <= daleko; i++) { const x0 = (sr + i) * duzy; if (Math.abs(i) > blisko) odcinek(S, x0, duzy); else for (let k = 0; k < DALEKO; k++) odcinek(S, x0 + k * DL, DL); }
    }
    mesh.visible = n > 0; if (!n) return;
    g.instanceCount = n; zbierzZakres(dane, 0, 4 * n); mesh.position.copy(kam.oko); mesh.updateMatrix(); mesh.matrixWorldNeedsUpdate = true;
  }
  return { mesh, ustaw, stan: () => n };
}
