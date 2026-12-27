// DOMY OSAD: modele Terra Novy (te same co w mieście na ringu) na kwartałach z `osady.js`. Trzy poziomy szczegółu, po jednym
// rysunku. Miejsce domu to dwie liczby; wysokość gruntu, brzeg rzeki i cień gór wierzchołek czyta z okien lądu,
// więc dom stoi zawsze na tym gruncie, który widać, a w wodzie nie powstaje.
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Sphere, StorageBufferAttribute, Vector3 } from 'three/webgpu';
import { Fn, attribute, clamp, cos, dot, float, floor, fract, int, ivec2, length, max, mix, normalize, sin, smoothstep, storage, texture, textureLoad, uint, varyingProperty, vec3, vec4 } from 'three/tsl';
import katalog from '../haloRing/terraNova/katalog.json' with { type: 'json' };
import { odpakujTN, POCZATKI, TROJKATY } from '../haloRing/terraNova/modele.js';
import { fasada } from '../haloRing/terraNova/elewacja.js';
import { sunVisibility, sunFill } from '../sunShadowMask.js';
import { cienCialUniforms, pozycjaWzglOka } from '../slonce/cienCial.js';
import { swiatloPlanety } from '../slonce/swiatloPlanety.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { KOLUMN, KRATKA, RZEDOW, domyOsady, mostyKratki } from '../../game/ringSzeroki/osady.js';
import { ILE_JEDN } from '../../game/ringSzeroki/mapa.js';
import { LICO } from '../../game/ringSzeroki/wymiary.js';
import { BOK } from '../../game/ringSzeroki/okna.js';
import { lf, li } from './terenTSL.js';

/** Zasięg domów [m] i pojemność list od dalekich modeli. */
const ZASIEG = 40000, POJEMNOSC = [14000, 3000, 420], W_KLATCE = 3;
const RODZINY = { wieza: ['dw', 'hw', 'wp', 'zg'], blok: ['hg', 'os', 'kw'], pierzeja: ['pz', 'hz'], dom: ['sz', 'hs'] };
const NUMERY = Object.fromEntries(Object.entries(RODZINY).map(([k, typy]) => [k, katalog.flatMap((m, i) => typy.includes(m.typ) && m.dl < 105 && !(k === 'blok' && m.gl > 80) ? [i] : [])]));
const NA_DOM = 6;

function materialDomu(lad, wypiek, U, tn2) {
  if (!tn2.biblioteka) { const d = new StorageBufferAttribute(tn2.dane, 4); tn2.biblioteka = storage(d, 'vec4', d.count).toReadOnly().setName('budynki21'); }
  const { T, rozklad } = wypiek, JED = lad.jednostka, m = new MeshBasicNodeMaterial({ fog: false, toneMapped: false });
  m.name = 'Terra Nova: domy na lądzie';
  const P = varyingProperty('vec3', 'vDomP'), n = varyingProperty('vec3', 'vDomN'), uv = varyingProperty('vec2', 'vDomUV'), aux = varyingProperty('vec4', 'vDomAux'), os = varyingProperty('vec4', 'vDomOs');
  m.positionNode = Fn(() => {
    const g = attribute('position', 'vec3'), a = attribute('dom1', 'vec4'), b = attribute('dom2', 'vec4');
    const rel = a.xy.add(U.przesuniecie).toVar();      // jednostki względem całkowitego położenia oka
    // Okno lądu jak w pikselu gruntu, najwyżej poziom 7: domy i tak kończą się wcześniej.
    const l = li(int(clamp(max(max(rel.x.abs(), rel.y.abs()).div(440).max(1).log2().ceil(), U.lMin), 2, 7))), sk = lf(float(int(1).shiftLeft(uint(l)))), w = rozklad.element(l).x;
    const X = lf(rel.x.div(sk)), D = lf(rel.y.div(sk)), ox = li(U.oko.x.bitAnd(int(BOK * 128 - 1))), oy = li(U.oko.y);
    const tx = lf(float(ox).div(sk).add(X)), ty = lf(float(oy).div(sk).add(D)), i = li(int(floor(tx))), j = li(int(floor(ty))), fx = lf(tx.sub(floor(tx))), fy = lf(ty.sub(floor(ty)));
    const at = (p, q) => ivec2(i.add(int(p)).bitAnd(int(BOK - 1)), j.add(int(q)).bitAnd(int(BOK - 1))), h_ = (p, q) => textureLoad(T.wys, at(p, q)).depth(w).r;
    const h = lf(mix(mix(h_(0, 0), h_(1, 0), fx), mix(h_(0, 1), h_(1, 1), fx), fy)), woda = lf(textureLoad(T.ksztalt, at(0, 0)).depth(w).r.sub(.5).mul(8 * JED).mul(sk));
    const model = floor(a.w), v = tn2.biblioteka.element(int(g.x.add(model.mul(g.y)))).toVar(), f = odpakujTN(v.w);
    const jest = lf(woda.lessThan(max(-34, sk.mul(-3.9 * JED))).select(float(1), float(0)));
    P.assign(v.xyz.mul(jest)); n.assign(f.normalna); uv.assign(f.uv); aux.assign(vec4(model, b.z, floor(b.w), fract(b.w).mul(1024)));
    const x = lf(rel.x.sub(U.reszta.x).mul(JED).add(P.x.mul(b.x)).sub(P.y.mul(b.y))), d = lf(rel.y.sub(U.reszta.y).mul(JED).add(P.x.mul(b.y)).add(P.y.mul(b.x)));
    const kat = lf(x.div(lad.r)), sp = lf(sin(kat.mul(.5))), hv = lf(h.add(P.z).sub(1.2)), rho = lf(float(lad.r + LICO).sub(hv)), st = lf(rho.mul(sin(kat))), gora = lf(hv.sub(U.wys).add(rho.mul(2).mul(sp.mul(sp))));
    os.assign(vec4(b.xy, textureLoad(T.spadek, at(0, 0)).depth(w).z, kat));
    return vec3(st.mul(U.baza.y).sub(gora.mul(U.baza.x)), st.mul(U.baza.x).negate().sub(gora.mul(U.baza.y)), d);
  })();
  m.fragmentNode = Fn(() => {
    const rel = pozycjaWzglOka().toVar(), V = normalize(rel.negate()).toVar(), ck = lf(cos(os.w)), sk = lf(sin(os.w));
    const pion = vec3(U.baza.x.mul(ck).add(U.baza.y.mul(sk)).negate(), U.baza.y.mul(ck).sub(U.baza.x.mul(sk)).negate(), 0).toVar(), wzdluz = vec3(pion.y.negate(), pion.x, 0).toVar();
    const ex = wzdluz.mul(os.x).add(vec3(0, 0, 1).mul(os.y)).toVar(), ey = wzdluz.mul(os.y.negate()).add(vec3(0, 0, 1).mul(os.x)).toVar();
    const N = normalize(ex.mul(n.x).add(ey.mul(n.y)).add(pion.mul(n.z))).toVar(), L = normalize(cienCialUniforms.slonce.xyz.sub(rel)).toVar(), vis = lf(sunVisibility());
    const sp = lf(dot(L, pion)), wzn = lf(sp.div(max(length(L.sub(pion.mul(sp))), .05))), cien = lf(smoothstep(os.z.sub(.02), os.z.add(.012), wzn.add(P.z.mul(.0004))));
    const dzien = lf(vis.mul(smoothstep(-.012, .012, wzn))), pada = lf(max(dot(N, L), 0).mul(dzien).mul(cien)), noc = lf(smoothstep(.02, .20, sp.max(0).mul(dzien).mul(cien).add(pada.mul(.25))).oneMinus());
    const f = fasada(P, n, texture(tn2.atlas, uv).toVar(), aux, noc, V, N, pion, pada.max(dzien.mul(.2)), L, vis.mul(cien), float(.6), float(.6), vis.mul(cien));
    const swiatlo = vec3(1, .96, .88).mul(pada.mul(1.48)).add(swiatloPlanety(rel, N)).add(vec3(.125, .168, .225).mul(sunFill(vis)).mul(dzien).mul(N.dot(pion).mul(.3).add(.6)));
    // Światło ulicy na dolnych piętrach.
    const ulica = vec3(1, .60, .27).mul(clamp(P.z.div(-11), -9, 0).exp()).mul(n.z.abs().oneMinus()).mul(noc).mul(.30);
    // Odcień tynku na dom: Słońce stoi nisko i białe ściany świeciłyby jak lampy.
    const ton = mix(vec3(.40, .41, .43), vec3(.70, .60, .50), fract(aux.w.mul(.021)));
    return vec4(f.albedo.mul(ton).mul(swiatlo.add(ulica)).add(f.emisja.mul(vec3(1.17, .943, .69)).mul(.8)), 1);
  })();
  return m;
}

export function domyLadu(C, lad, wypiek, U, tabela, tn2) {
  const m = materialDomu(lad, wypiek, U, tn2), pamiec = new Map(), JED = lad.jednostka, bok = KRATKA * JED;
  const listy = TROJKATY.map((t, lod) => {
    const n = t * 3, a = new Float32Array(3 * n), g = new InstancedBufferGeometry();
    for (let i = 0; i < n; i++) { a[3 * i] = POCZATKI[lod] + i; a[3 * i + 1] = n; a[3 * i + 2] = lod; }
    g.setAttribute('position', new BufferAttribute(a, 3));
    const d1 = new InstancedBufferAttribute(new Float32Array(4 * POJEMNOSC[lod]), 4), d2 = new InstancedBufferAttribute(new Float32Array(4 * POJEMNOSC[lod]), 4);
    g.setAttribute('dom1', d1); g.setAttribute('dom2', d2); g.instanceCount = 0; g.boundingSphere = new Sphere(new Vector3(), 1);
    const mesh = new Mesh(g, m); mesh.name = 'Terra Nova: domy na lądzie ' + lod; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 2;
    C.scene.add(mesh);
    return { mesh, g, d1, d2, n: 0 };
  });
  C.warmup.add({ name: 'Domy na lądzie ringu', objects: () => listy.map((q) => q.mesh), phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });

  function kratka(i, j) {
    const klucz = j * KOLUMN + i, jest = pamiec.get(klucz);
    if (jest !== undefined) return jest;
    const out = [];
    domyOsady(tabela, i, j, (x, y, kat, rodzina, los) => {
      const nr = NUMERY[rodzina], k = nr[Math.min(nr.length - 1, Math.floor(los * nr.length))];
      out.push(x / JED, y / JED, Math.cos(kat), Math.sin(kat), k, Math.min(.999, los * 7919 % 1));
    });
    const mosty = []; mostyKratki(tabela, lad, i, j, (...m) => mosty.push(...m));
    const T = { mosty, n: out.length / NA_DOM, d: new Float32Array(out), r: tabela[klucz * 8 + 2], x: tabela[klucz * 8], y: tabela[klucz * 8 + 1] };
    if (pamiec.size > 400) pamiec.delete(pamiec.keys().next().value);
    pamiec.set(klucz, T);
    return T;
  }

  const mosty = [], ost = { X: NaN, D: NaN, p: [0, 0, 0], braki: false }, E = [0, 0];
  /** S — stan okien klatki, `kam`: przod, polowa [rad], pxNaRad. */
  function ustaw(S, kam) {
    U.przesuniecie.value.set(roznica(E[0] - S.E0[0]), E[1] - S.E0[1]);
    const daleko = S.odl > ZASIEG;
    if (daleko) { for (const q of listy) q.mesh.visible = false; ost.X = NaN; mosty.length = 0; return; }
    const dx = roznica(S.X - ost.X), ruch = !(dx * dx + (S.D - ost.D) ** 2 < 60 * 60), obrot = ost.p[0] * kam.przod[0] + ost.p[1] * kam.przod[1] + ost.p[2] * kam.przod[2] < .9994;
    if (ruch || obrot || ost.braki) przebuduj(S, kam);
    for (const q of listy) if (q.n) { q.mesh.visible = true; q.mesh.position.copy(kam.oko); q.mesh.updateMatrix(); q.mesh.matrixWorldNeedsUpdate = true; } else q.mesh.visible = false;
  }
  const roznica = (d) => d - Math.round(d / ILE_JEDN) * ILE_JEDN;

  function przebuduj(S, kam) {
    E[0] = S.E0[0]; E[1] = S.E0[1]; U.przesuniecie.value.set(0, 0);
    ost.X = S.X; ost.D = S.D; for (let k = 0; k < 3; k++) ost.p[k] = kam.przod[k];
    for (const q of listy) q.n = 0;
    mosty.length = 0;
    const ca = Math.cos(S.kat), sa = Math.sin(S.kat), F = kam.przod, fs = F[0] * sa - F[1] * ca, fd = F[2], fh = -(F[0] * ca + F[1] * sa), cp = Math.cos(kam.polowa), sp = Math.sin(kam.polowa);
    const zas = Math.ceil(ZASIEG / bok), ci = Math.floor(S.X / KRATKA), cj = Math.floor(S.D / KRATKA), wys = S.wys - 120;
    // Wielkość na ekranie decyduje o modelu: metr elewacji ma 3 i 0,42 piksela, najmniejszy dom kończy się poniżej 1,4 piksela.
    const b2 = kam.pxNaRad / 3, b1 = kam.pxNaRad / .42, ko = kam.pxNaRad / 1.4; let nowe = 0; ost.braki = false;
    for (let j = Math.max(0, cj - zas); j <= Math.min(RZEDOW - 1, cj + zas); j++) for (let i = ci - zas; i <= ci + zas; i++) {
      const ii = ((i % KOLUMN) + KOLUMN) % KOLUMN, o = (j * KOLUMN + ii) * 8, r = tabela[o + 2]; if (!r) continue;
      const x0 = i * KRATKA + tabela[o] - S.E0[0], y0 = j * KRATKA + tabela[o + 1] - S.E0[1], X = x0 * JED, Y = y0 * JED, H = X * X / (2 * lad.r) - wys, d2 = X * X + Y * Y + H * H, d = Math.sqrt(d2);
      if (d - r > Math.min(ZASIEG, ko * 60)) continue;
      const wz = X * fs + Y * fd + H * fh; if (d > r && Math.sqrt(Math.max(0, d2 - wz * wz)) * cp - wz * sp > r * 1.3 + 60) continue;
      if (!pamiec.has(j * KOLUMN + ii) && nowe >= W_KLATCE) { ost.braki = true; continue; }
      if (!pamiec.has(j * KOLUMN + ii)) nowe++;
      const T = kratka(ii, j), D = T.d;
      for (let k = 0; k < T.mosty.length; k++) mosty.push(T.mosty[k]);
      for (let k = 0; k < D.length; k += NA_DOM) {
        const x = x0 + D[k], y = y0 + D[k + 1], xm = x * JED, ym = y * JED, e = Math.sqrt(xm * xm + ym * ym + H * H), mod = katalog[D[k + 4]];
        if (e > ko * mod.h || e > ZASIEG) continue;
        let q = listy[e < b2 ? 2 : e < b1 ? 1 : 0]; if (q.n >= q.d1.count) q = listy[0]; if (q.n >= q.d1.count) continue;
        const a = q.d1.array, b = q.d2.array, w = 4 * q.n++;
        a[w] = x; a[w + 1] = y; a[w + 3] = D[k + 4]; b[w] = D[k + 2]; b[w + 1] = D[k + 3]; b[w + 2] = mod.h; b[w + 3] = D[k + 5];
      }
    }
    for (const q of listy) { q.g.instanceCount = q.n; zbierzZakres(q.d1, 0, 4 * q.n); zbierzZakres(q.d2, 0, 4 * q.n); }
  }
  return { ustaw, listy, mosty, stan: () => listy.map((q) => q.n) };
}
