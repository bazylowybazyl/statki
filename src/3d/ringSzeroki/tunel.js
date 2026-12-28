// TUNELE TORU GŁÓWNEGO: rura z czterema ciągłymi liniami światła i portale. Przy 90 km/s na klatkę przypada półtora kilometra, więc nic, co się
// powtarza wzdłuż toru, nie może mocno odróżniać się od reszty: światło jest ciągłe, a żebra gasną z drogą przejechaną na klatkę.
import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Sphere, Vector3 } from 'three/webgpu';
import { Fn, abs, attribute, clamp, dot, float, fract, max, mix, normalize, sin, smoothstep, texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { zbierzZakres } from '../zakresyWysylki.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { LICO } from '../../game/ringSzeroki/wymiary.js';
import { ILE_JEDN } from '../../game/ringSzeroki/mapa.js';
import { D_TORU, TUNELE_LADU, TUNEL_LADU as T_, tunelToru, wysokoscToru } from '../../game/tor21/profilToru.js';
import { lf } from './terenTSL.js';

/** Przekrój wewnętrzny względem osi szyny: proste ściany do +150 m, nad nimi eliptyczny strop. k = 0…1 od dołu jednej ściany do dołu drugiej. */
const LUK = 150, SZCZYT = T_.strop - LUK;
export function obrysTunelu(k) {
  const sc = LUK - T_.dno, p = .24;
  if (k < p) return [T_.pol, T_.dno + sc * k / p]; if (k > 1 - p) return [-T_.pol, T_.dno + sc * (1 - k) / p];
  const f = Math.PI * (k - p) / (1 - 2 * p); return [T_.pol * Math.cos(f), LUK + SZCZYT * Math.sin(f)];
}
/** Linie światła: [w poprzek, wysokość, moc, ciepła 1 / turkusowa 0]. */
const LINIE = [[1130, 730, 1, 1], [-1130, 730, 1, 1], [1352, -880, .55, 0], [-1352, -880, .55, 0]];
const DL = 2048;      // długość odcinka w jednostkach siatki, dzieli obwód

function rura() {
  const n = 44, p = [], ix = [], w = [];
  const pas = (a, b, na, nb) => { const o = p.length / 3; for (const [q, m] of [[a, na], [b, nb]]) for (const x of [0, 1]) { p.push(x, q[0], q[1]); w.push(m[0], m[1]); } ix.push(o, o + 1, o + 3, o, o + 3, o + 2); };
  const norm = (k) => { const a = obrysTunelu(Math.max(0, k - .002)), b = obrysTunelu(Math.min(1, k + .002)), y = b[1] - a[1], z = a[0] - b[0], l = Math.hypot(y, z) || 1; return [-y / l, -z / l]; };
  for (let i = 0; i < n; i++) pas(obrysTunelu(i / n), obrysTunelu((i + 1) / n), norm(i / n), norm((i + 1) / n));
  pas([-T_.pol, T_.dno], [T_.pol, T_.dno], [0, 1], [0, 1]);
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('scianka', new BufferAttribute(new Float32Array(w), 2)); g.setIndex(ix); g.boundingSphere = new Sphere(new Vector3(), 1); g.instanceCount = 0;
  return g;
}

export function tunelLadu(C, lad, U, blacha) {
  const JED = lad.jednostka, ILE = 200, g = rura(), dane = new InstancedBufferAttribute(new Float32Array(4 * ILE), 4), naKlatke = uniform(0), m = new MeshBasicNodeMaterial({ fog: false, toneMapped: false, side: DoubleSide });
  g.setAttribute('odcinek', dane); m.name = 'Terra Nova: tunel toru';
  const vP = varyingProperty('vec3', 'vTunP'), vN = varyingProperty('vec2', 'vTunN');
  m.positionNode = Fn(() => {
    const p = attribute('position', 'vec3'), a = attribute('odcinek', 'vec4');      // start [jednostki względem oka], w poprzek, wysokość osi na początku i końcu
    const os = lf(mix(a.z, a.w, p.x)), z = lf(os.add(p.z)), x = lf(a.x.add(p.x.mul(DL)).sub(U.reszta.x).mul(JED)), d = lf(a.y.sub(U.reszta.y).mul(JED).add(p.y));
    const kat = lf(x.div(lad.r)), sp = lf(sin(kat.mul(.5))), rho = lf(float(lad.r + LICO).sub(z)), st = lf(rho.mul(sin(kat))), gora = lf(z.sub(U.wys).add(rho.mul(2).mul(sp.mul(sp))));
    vP.assign(vec3(p.x.mul(DL * JED), p.y, p.z)); vN.assign(attribute('scianka', 'vec2'));
    return vec3(st.mul(U.baza.y).sub(gora.mul(U.baza.x)), st.mul(U.baza.x).negate().sub(gora.mul(U.baza.y)), d);
  })();
  m.fragmentNode = Fn(() => {
    const p = vP.yz.toVar(), n = normalize(vN).toVar(), swiatlo = vec3(0).toVar(), blask = vec3(0).toVar(), podloga = lf(smoothstep(.7, .95, n.y));
    const px = lf(max(p.fwidth().x, p.fwidth().y)), barwa = (c) => (c ? vec3(1, .76, .46) : vec3(.34, .92, 1));
    for (const [y, z, moc, c] of LINIE) {
      const do_ = vec2(y, z).sub(p).toVar(), r = lf(max(do_.length(), 1));
      // Ciągła linia świeci jak nieskończona rura: natężenie maleje z odległością, nie z jej kwadratem.
      swiatlo.addAssign(barwa(c).mul(max(dot(n, do_.div(r)), 0).mul(.85).add(.15)).mul(210 * moc).div(r.add(130)));
      blask.addAssign(barwa(c).mul(moc).mul(smoothstep(px.add(15), max(px.negate().add(13), 2), r).mul(3.2).add(smoothstep(190, 0, r).pow(3).mul(.30))));
      // Odbicie linii w gładkiej posadzce.
      blask.addAssign(barwa(c).mul(podloga).mul(smoothstep(330, 0, abs(p.x.sub(y))).pow(2)).mul(.09 * moc));
    }
    const rytm = lf(fract(vP.x.div(DL * JED / 4)).sub(.5).abs().mul(2)), ostro = lf(smoothstep(380, 90, naKlatke)), zebro = lf(smoothstep(.90, .93, rytm).mul(ostro)), spoina = lf(smoothstep(.985, .998, fract(vP.x.div(DL * JED / 16)).sub(.5).abs().mul(2)).mul(ostro).mul(.5));
    const ton = texture(blacha, vec2(vP.x.div(5200), p.y.sub(p.x).div(2600))).r, okladzina = mix(vec3(.155, .150, .142), vec3(.058, .062, .070), podloga).mul(mix(1, ton.mul(.5).add(.76), ostro)).mul(spoina.oneMinus());
    const kolor = mix(okladzina, vec3(.42, .405, .375), zebro);
    return vec4(kolor.mul(clamp(swiatlo, 0, 3)).add(blask), 1);
  })();
  const mesh = new Mesh(g, m); mesh.name = m.name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 1;
  C.scene.add(mesh); C.warmup.add({ name: 'Tunele toru na ringu', objects: () => [mesh], phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
  let n = 0, popX = NaN; const roznica = (d) => d - Math.round(d / ILE_JEDN) * ILE_JEDN;
  function ustaw(S, kam) {
    n = 0; const s = S.X * JED, os = wysokoscToru(s), wRurze = tunelToru(s, 2000) !== null && Math.abs(S.D * JED - D_TORU) < T_.pol && S.wys < os + T_.strop && S.wys > os + T_.dno;
    // Z zewnątrz przez portal widać początek rury. W środku krzywizna obręczy chowa ją po stu kilkudziesięciu kilometrach.
    const zasieg = wRurze ? 178000 : 52000; naKlatke.value = Math.abs(roznica(S.X - (popX === popX ? popX : S.X))) * JED; popX = S.X;
    if (S.wys < 60000) for (let i = 0; i < TUNELE_LADU.length; i++) {
      const [a, b] = TUNELE_LADU[i], sr = roznica(a / JED - S.X) * JED; if (sr > zasieg || sr + b - a < -zasieg) continue;
      const od = Math.max(0, -zasieg - sr), do_ = Math.min(b - a, zasieg - sr), krok = DL * JED;
      for (let k = Math.floor(od / krok); k * krok < do_ && n < ILE; k++) {
        const s0 = Math.min(a + k * krok, b - krok), o = 4 * n++; dane.array[o] = roznica(s0 / JED - S.E0[0]); dane.array[o + 1] = D_TORU / JED - S.E0[1]; dane.array[o + 2] = wysokoscToru(s0); dane.array[o + 3] = wysokoscToru(s0 + krok);
      }
    }
    mesh.visible = n > 0; if (!n) return;
    g.instanceCount = n; zbierzZakres(dane, 0, 4 * n); mesh.position.copy(kam.oko); mesh.updateMatrix(); mesh.matrixWorldNeedsUpdate = true;
  }
  return { mesh, ustaw, stan: () => n };
}

/** Portal: kołnierz wokół rury i trzy wolno stojące łuki przed nim, coraz niższe, w kształcie płatków. +X na zewnątrz tunelu, wysokości od osi szyny. */
export function portalTunelu(B) {
  const POR = 0, ZLO = 1, LAM = 3, n = 56, pkt = (k, gr) => { const [y, z] = obrysTunelu(k), l = Math.hypot(y / T_.pol, Math.max(0, z - LUK) / SZCZYT) || 1; return [y + gr * y / T_.pol / l, z + (z > LUK ? gr * (z - LUK) / SZCZYT / l : 0)]; };
  const pierscien = (x0, g0, x1, g1, rk, nx, ng) => { for (let i = 0; i < n; i++) { const w = (k, x, g) => { const [y, z] = pkt(k, g), [y1, z1] = pkt(k, g + 1); return B.wierzch(x, y, z, nx, (y1 - y) * ng, (z1 - z) * ng, rk, k * 5600, x + g); }; B.czworo(w(i / n, x0, g0), w((i + 1) / n, x0, g0), w((i + 1) / n, x1, g1), w(i / n, x1, g1)); } };
  // Kołnierz: wnętrze rozszerza się na zewnątrz, czoło, wierzch i złota krawędź ze światłem.
  pierscien(-260, 4, 520, 120, POR, -.2, -1); pierscien(520, 120, 548, 150, ZLO, .7, -.7); pierscien(548, 150, 548, 190, LAM, 1, 0); pierscien(548, 190, 540, 470, POR, 1, 0); pierscien(540, 470, 505, 505, ZLO, .7, .7); pierscien(505, 505, -900, 560, POR, 0, 1);
  // Łuki: przekrój soczewki, który zwęża się ku górze.
  for (const [x, g, gr, sz] of [[1250, 210, 150, 190], [2150, 200, 120, 150], [3200, 190, 95, 118]]) for (let j = 0; j < 12; j++) {
    const a0 = 2 * Math.PI * (j - .5) / 12, a1 = 2 * Math.PI * (j + .5) / 12, rk = j === 0 ? ZLO : j === 6 ? LAM : POR;
    for (let i = 0; i < n; i++) { const w = (k, f) => { const cien = .62 + .38 * Math.abs(2 * k - 1), [y, z] = pkt(k, g + Math.cos(f) * gr * cien), [y1, z1] = pkt(k, g + 60 + Math.cos(f) * gr * cien); return B.wierzch(x + Math.sin(f) * sz * cien, y, z, Math.sin(f) * 60, (y1 - y) * Math.cos(f), (z1 - z) * Math.cos(f), rk, k * 5600, f * 90); }; B.czworo(w(i / n, a0), w((i + 1) / n, a0), w((i + 1) / n, a1), w(i / n, a1)); }
  }
  return B.geometria();
}
