// Filary toru głównego i mosty drogowe lądu: bryły z kodu, jeden materiał. Porcelana Terra Novy, złote krawędzie, linie świateł.
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Sphere, Vector3 } from 'three/webgpu';
import { Fn, abs, attribute, clamp, cos, dot, float, fract, length, max, mix, normalize, sin, smoothstep, texture, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { sunVisibility, sunFill } from '../sunShadowMask.js';
import { cienCialUniforms, pozycjaWzglOka } from '../slonce/cienCial.js';
import { swiatloPlanety } from '../slonce/swiatloPlanety.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { LICO } from '../../game/ringSzeroki/wymiary.js';
import { ILE_JEDN } from '../../game/ringSzeroki/mapa.js';
import { WYS_KILA, odsuniecieNogi, wymiarNogi } from '../../game/ringSzeroki/podpory.js';
import { lf } from './terenTSL.js';

const RODZAJ = { porcelana: 0, zloto: 1, grafit: 2, lampa: 3 };

/** Zbiera siatkę: pozycja, normalna, rodzaj powierzchni. */
function bufor() {
  const p = [], n = [], r = [], ix = [];
  return {
    wierzch(x, y, z, a, b, c, k) { p.push(x, y, z); const l = Math.sqrt(a * a + b * b + c * c) || 1; n.push(a / l, b / l, c / l); r.push(k); return p.length / 3 - 1; },
    czworo(a, b, c, d) { ix.push(a, b, c, a, c, d); },
    geometria() { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setAttribute('rodzaj', new BufferAttribute(new Float32Array(r), 1)); g.setIndex(ix); g.boundingSphere = new Sphere(new Vector3(), 1); g.instanceCount = 0; return g; }
  };
}

// Przekrój nogi: zaokrąglony prostokąt ze złotą fazą i wąską wnęką ze światłem od czoła.
const PRZEKROJ = (() => {
  const out = [], bok = (x0, y0, x1, y1, k) => out.push([x0, y0, x1, y1, k]);
  const f = .80, w = .16, g = .90;
  bok(1, -f, 1, f, 0); bok(1, f, f, 1, 1); bok(f, 1, w, 1, 0); bok(w, 1, w * .7, g, 2); bok(w * .7, g, -w * .7, g, 3); bok(-w * .7, g, -w, 1, 2); bok(-w, 1, -f, 1, 0); bok(-f, 1, -1, f, 1);
  bok(-1, f, -1, -f, 0); bok(-1, -f, -f, -1, 1); bok(-f, -1, -w, -1, 0); bok(-w, -1, -w * .7, -g, 2); bok(-w * .7, -g, w * .7, -g, 3); bok(w * .7, -g, w, -1, 2); bok(w, -1, f, -1, 0); bok(f, -1, 1, -f, 1);
  return out;
})();

/** Noga wzdłuż łuku; z od 0 do 1 (wysokość nadaje wierzchołek), x i y w metrach. */
function filar() {
  const B = bufor(), N = 26;
  for (const zn of [-1, 1]) for (const [x0, y0, x1, y1, k] of PRZEKROJ) {
    const nx = y1 - y0, ny = -(x1 - x0); let pop = null;
    for (let i = 0; i <= N; i++) {
      const t = i / N, c = zn * odsuniecieNogi(t), a = wymiarNogi(t, 0), b = wymiarNogi(t, 1), poch = zn * (odsuniecieNogi(Math.min(1, t + .01)) - odsuniecieNogi(Math.max(0, t - .01))) / .02 / 8000;
      const u = [B.wierzch(c + x0 * a, y0 * b, t, nx, ny, -nx * poch, k), B.wierzch(c + x1 * a, y1 * b, t, nx, ny, -nx * poch, k)];
      if (pop) B.czworo(pop[0], pop[1], u[1], u[0]);
      pop = u;
    }
  }
  // Ściągi między nogami i głowica pod kilem.
  const belka = (t, gr, kn) => {
    const x = odsuniecieNogi(t), h = gr / 8000, b = wymiarNogi(t, 1) * kn;
    for (let e = 0; e < 16; e++) {
      const x0 = -x + 2 * x * e / 16, x1 = -x + 2 * x * (e + 1) / 16, luk = (q) => h * (.6 + .9 * (q / x) ** 2);
      const sc = [[-b, -1, b, -1, 0, 0, -1], [b, -1, b, 1, 0, 1, 0], [b, 1, -b, 1, 0, 0, 1], [-b, 1, -b, -1, 0, -1, 0]];
      for (const [y0, z0, y1, z1, , ny, nz] of sc) { const w = (xx, y, z) => B.wierzch(xx, y, t + z * luk(xx), 0, ny, nz, RODZAJ.porcelana); B.czworo(w(x0, y0, z0), w(x0, y1, z1), w(x1, y1, z1), w(x1, y0, z0)); }
      const w = (xx, y, z) => B.wierzch(xx, y, t + z, 0, Math.sign(y), 0, RODZAJ.lampa);
      for (const zn of [-1, 1]) B.czworo(w(x0, zn * (b + 2), -h * .10), w(x1, zn * (b + 2), -h * .10), w(x1, zn * (b + 2), h * .10), w(x0, zn * (b + 2), h * .10));
    }
  };
  belka(.30, 120, .62); belka(.62, 96, .62); belka(.985, 150, 1.5);
  // Keson u stopy każdej nogi: rodzaj +10, wierzchołek stawia go na lustrze wody.
  for (const zn of [-1, 1]) {
    const c = zn * odsuniecieNogi(0), pier = [[400, -260], [400, 26], [372, 44], [330, 44], [0, 44]], M = 40;
    for (let k = 0; k + 1 < pier.length; k++) for (let i = 0; i < M; i++) {
      const a0 = 2 * Math.PI * i / M, a1 = 2 * Math.PI * (i + 1) / M, [r0, z0] = pier[k], [r1, z1] = pier[k + 1], nz = r0 - r1, nr = z1 - z0, rk = 10 + (k === 1 ? RODZAJ.zloto : k === 3 ? RODZAJ.grafit : RODZAJ.porcelana);
      const w = (a, r, z) => B.wierzch(c + Math.cos(a) * r, Math.sin(a) * r * 1.25, z, Math.cos(a) * nr, Math.sin(a) * nr, nz, rk);
      B.czworo(w(a0, r0, z0), w(a1, r0, z0), w(a1, r1, z1), w(a0, r1, z1));
    }
  }
  return B.geometria();
}

/** Most drogowy: x od −½ do ½ (razy długość), y i z w metrach. Łukowy spód, pięć filarów, bariery ze światłem. */
function most() {
  const B = bufor(), n = 40, y = 19;
  const pas = (f, k) => { let pop = null; for (let i = 0; i <= n; i++) { const x = i / n - .5, [a, b, ny, nz] = f(x), u = [B.wierzch(x, a[0], a[1], 0, ny, nz, k), B.wierzch(x, b[0], b[1], 0, ny, nz, k)]; if (pop) B.czworo(pop[0], u[0], u[1], pop[1]); pop = u; } };
  const spod = (x) => -2.2 - 4.5 * (1 - Math.abs(Math.sin(Math.PI * 6 * (x + .5))) ** .8);
  pas(() => [[-y, 0], [y, 0], 0, 1], RODZAJ.grafit); pas((x) => [[y, spod(x)], [-y, spod(x)], 0, -1], RODZAJ.porcelana);
  for (const zn of [-1, 1]) { pas((x) => zn > 0 ? [[y, 0], [y, spod(x)], 1, 0] : [[-y, spod(x)], [-y, 0], -1, 0], RODZAJ.porcelana); pas(() => zn > 0 ? [[y, 1.5], [y, 0], 1, 0] : [[-y, 0], [-y, 1.5], -1, 0], RODZAJ.zloto); pas(() => zn > 0 ? [[y - .6, 1.2], [y, 1.5], -.4, 1] : [[-y, 1.5], [-y + .6, 1.2], .4, 1], RODZAJ.lampa); }
  for (let i = 0; i <= 6; i++) { const x = i / 6 - .5; for (const [nx, ny] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const g = .012, w = (a, b, z) => B.wierzch(x + a * g, b * y * .62, z, nx, ny, 0, RODZAJ.porcelana), [tx, ty] = [-ny, nx]; B.czworo(w(nx - tx, ny - ty, -60), w(nx + tx, ny + ty, -60), w(nx + tx, ny + ty, -3), w(nx - tx, ny - ty, -3)); } }
  return B.geometria();
}

function material(lad, U, blacha, tryb) {
  const m = new MeshBasicNodeMaterial({ fog: false, toneMapped: false }), JED = lad.jednostka;
  m.name = 'Terra Nova: ' + tryb + ' na lądzie';
  const vN = varyingProperty('vec3', 'vPodN'), vP = varyingProperty('vec4', 'vPodP'), vK = varyingProperty('float', 'vPodKat');
  m.positionNode = Fn(() => {
    const g = attribute('position', 'vec3'), a = attribute('pod1', 'vec4'), b = attribute('pod2', 'vec4'), r = attribute('rodzaj', 'float');
    // pod1: jednostki względem oka i dół, góra [m]; pod2: cos, sin, długość, lustro.
    const keson = r.greaterThan(9.5).select(float(1), float(0)), P = vec3(0).toVar();
    if (tryb === 'filary') P.assign(vec3(g.xy, mix(mix(a.z, a.w, g.z), max(b.w, a.z).add(g.z), keson)));
    else P.assign(vec3(g.x.mul(b.z), g.y, g.z.add(a.w)));
    const jest = tryb === 'filary' ? keson.mul(b.w.lessThan(-5000).select(float(1), float(0))).oneMinus() : float(1);
    const xy = P.xy.mul(jest), rel = a.xy.toVar();
    const x = lf(rel.x.sub(U.reszta.x).mul(JED).add(xy.x.mul(b.x)).sub(xy.y.mul(b.y))), d = lf(rel.y.sub(U.reszta.y).mul(JED).add(xy.x.mul(b.y)).add(xy.y.mul(b.x)));
    const kat = lf(x.div(lad.r)), sp = lf(sin(kat.mul(.5))), rho = lf(float(lad.r + LICO).sub(P.z)), st = lf(rho.mul(sin(kat))), gora = lf(P.z.sub(U.wys).add(rho.mul(2).mul(sp.mul(sp))));
    const n = attribute('normal', 'vec3'); vN.assign(vec3(n.x.mul(b.x).sub(n.y.mul(b.y)), n.x.mul(b.y).add(n.y.mul(b.x)), n.z));
    vP.assign(vec4(P, r.sub(keson.mul(10)))); vK.assign(kat);
    return vec3(st.mul(U.baza.y).sub(gora.mul(U.baza.x)), st.mul(U.baza.x).negate().sub(gora.mul(U.baza.y)), d);
  })();
  m.fragmentNode = Fn(() => {
    const rel = pozycjaWzglOka().toVar(), V = normalize(rel.negate()), ck = lf(cos(vK)), sk = lf(sin(vK));
    const pion = vec3(U.baza.x.mul(ck).add(U.baza.y.mul(sk)).negate(), U.baza.y.mul(ck).sub(U.baza.x.mul(sk)).negate(), 0).toVar(), wzdluz = vec3(pion.y.negate(), pion.x, 0);
    const N = normalize(wzdluz.mul(vN.x).add(vec3(0, 0, 1).mul(vN.y)).add(pion.mul(vN.z))).toVar(), L = normalize(cienCialUniforms.slonce.xyz.sub(rel)).toVar(), vis = lf(sunVisibility());
    const sp = lf(dot(L, pion)), wzn = lf(sp.div(max(length(L.sub(pion.mul(sp))), .05))), dzien = lf(vis.mul(smoothstep(-.012, .012, wzn.add(vP.z.div(90000)))));
    const bok = lf(abs(vN.x).greaterThan(abs(vN.y)).select(vP.y, vP.x)), k = lf(vP.w), je = (a) => smoothstep(.5, .3, abs(k.sub(a)));
    // Płyty okładziny co 120 × 260 m, sąsiednie pasy przesunięte o pół płyty.
    const uv = tryb === 'filary' ? vec2(bok.div(120), vP.z.div(260).add(bok.div(120).floor().mul(.5))) : vec2(vP.x.div(14), vP.z.div(3)), px = lf(max(uv.fwidth().x, uv.fwidth().y)), f = fract(uv).sub(.5).abs();
    const spoina = lf(smoothstep(px.mul(-1).add(.490), .498, max(f.x, f.y)).mul(smoothstep(.06, .012, px))), ton = texture(blacha, uv.mul(vec2(1 / 32, 1 / 16)).add(.013)).r;
    const kol = vec3(.262, .254, .238).mul(mix(1, ton.mul(.22).add(.88), smoothstep(.9, .2, px))).mul(spoina.mul(-.34).add(1)).toVar();
    kol.assign(mix(kol, vec3(.50, .34, .14), je(1))); kol.assign(mix(kol, vec3(.050, .056, .066), je(2)));
    const pada = lf(max(dot(N, L), 0).mul(dzien)), polysk = lf(clamp(dot(N, normalize(L.add(V))), 0, 1).pow(mix(48, 90, je(1))).mul(mix(.10, .55, je(1))).mul(dzien));
    const swiatlo = vec3(1, .96, .88).mul(pada.mul(1.48)).add(swiatloPlanety(rel, N)).add(vec3(.125, .168, .225).mul(sunFill(vis)).mul(dzien).mul(.75));
    const noc = lf(smoothstep(.01, .10, sp.max(0).mul(dzien)).oneMinus()), lampa = je(3).mul(tryb === 'filary' ? 1 : smoothstep(.25, .1, abs(fract(vP.x.div(28)).sub(.5))));
    return vec4(kol.mul(swiatlo).mul(je(3).oneMinus().mul(.9).add(.1)).add(vec3(1, .96, .88).mul(polysk)).add(vec3(1, .74, .42).mul(lampa).mul(noc.mul(1.9).add(.5))), 1);
  })();
  return m;
}

/** Partia brył stawianych co klatkę względem oka: najwyżej kilkaset miejsc, więc lista powstaje od nowa. */
function partia(C, nazwa, g, m, ile) {
  const p1 = new InstancedBufferAttribute(new Float32Array(4 * ile), 4), p2 = new InstancedBufferAttribute(new Float32Array(4 * ile), 4), mesh = new Mesh(g, m);
  g.setAttribute('pod1', p1); g.setAttribute('pod2', p2);
  mesh.name = nazwa; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 2;
  C.scene.add(mesh);
  return { mesh, g, p1, p2, n: 0, ile };
}
const wpisz = (q, x, d, dol, gora, c, s, dl, lustro) => { if (q.n >= q.ile) return; const k = 4 * q.n++, a = q.p1.array, b = q.p2.array; a[k] = x; a[k + 1] = d; a[k + 2] = dol; a[k + 3] = gora; b[k] = c; b[k + 1] = s; b[k + 2] = dl; b[k + 3] = lustro; };

/** `filary` — lista z `src/game/ringSzeroki/podpory.js`; mosty [X, D jednostki, kąt cos i sin, długość, pokład] podaje moduł domów. */
export function podporyLadu(C, lad, U, blacha, filary) {
  const F = partia(C, 'Terra Nova: filary toru', filar(), material(lad, U, blacha, 'filary'), filary.length), M = partia(C, 'Terra Nova: mosty', most(), material(lad, U, blacha, 'mosty'), 160), JED = lad.jednostka;
  C.warmup.add({ name: 'Filary i mosty ringu', objects: () => [F.mesh, M.mesh], phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
  const roznica = (d) => d - Math.round(d / ILE_JEDN) * ILE_JEDN;
  function ustaw(S, kam, mosty) {
    F.n = M.n = 0;
    for (let i = 0; i < filary.length; i++) { const q = filary[i], x = roznica(q.s / JED - S.E0[0]), y = q.d / JED - S.E0[1], z = S.wys / JED; if ((x * x + y * y + z * z) * JED * JED < 1.9e11 && S.wys > -4000) wpisz(F, x, q.d / JED - S.E0[1], q.grunt, WYS_KILA, 1, 0, 1, q.lustro); }
    if (S.odl < 30000) for (let i = 0; i < mosty.length; i += 6) { const x = roznica(mosty[i] - S.E0[0]), y = mosty[i + 1] - S.E0[1]; if ((x * x + y * y) * JED * JED < 9e8) wpisz(M, x, y, 0, mosty[i + 5], mosty[i + 2], mosty[i + 3], mosty[i + 4], 0); }
    for (const q of [F, M]) { q.mesh.visible = q.n > 0; if (!q.n) continue; q.g.instanceCount = q.n; zbierzZakres(q.p1, 0, 4 * q.n); zbierzZakres(q.p2, 0, 4 * q.n); q.mesh.position.copy(kam.oko); q.mesh.updateMatrix(); q.mesh.matrixWorldNeedsUpdate = true; }
  }
  return { ustaw, siatki: [F.mesh, M.mesh], stan: () => [F.n, M.n] };
}
