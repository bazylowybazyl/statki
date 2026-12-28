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
import { FILARY, KORONA, KORONA_NISKA, PLATKI, PLATKI_NISKIE, promienTrzonu, punktPlatka, zlobienie } from '../../game/ringSzeroki/podpory.js';
import { TUNELE_LADU, wysokoscToru } from '../../game/tor21/profilToru.js';
import { portalTunelu, tunelLadu } from './tunel.js';
import { lampyToru, odLiniiTunelu, odListew } from './lampyToru.js';
import { lf } from './terenTSL.js';

const RODZAJ = { porcelana: 0, zloto: 1, grafit: 2, lampa: 3 };
/** Dziesiątka przy rodzaju mówi, od czego liczy się wysokość: 0 — trzon od gruntu do obręczy, 10 — stopa od lustra wody, 20 — kwiat od kila. */
const STOPA = 10, KWIAT = 20;

/** Zbiera siatkę: pozycja, normalna, rodzaj powierzchni i miejsce na okładzinie [m]. */
function bufor() {
  const p = [], n = [], r = [], w = [], ix = [];
  return {
    wierzch(x, y, z, a, b, c, k, u = 0, v = 0) { p.push(x, y, z); const l = Math.sqrt(a * a + b * b + c * c) || 1; n.push(a / l, b / l, c / l); r.push(k); w.push(u, v); return p.length / 3 - 1; },
    czworo(a, b, c, d) { ix.push(a, b, c, a, c, d); },
    geometria() { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setAttribute('rodzaj', new BufferAttribute(new Float32Array(r), 1)); g.setAttribute('okladzina', new BufferAttribute(new Float32Array(w), 2)); g.setIndex(ix); g.boundingSphere = new Sphere(new Vector3(), 1); g.instanceCount = 0; return g; }
  };
}

/** Filar: `d` — gęstość siatki, 1 z bliska, 0 z daleka, `wysoki` — kwiat nad morzem albo niska podpora. */
function filar(d, wysoki) {
  const KOR = wysoki ? KORONA : KORONA_NISKA, WYS = wysoki ? 1100 : 560;
  const B = bufor(), bok = d ? 64 : 16, pieter = d ? 34 : 12, T = Math.PI * 2;
  // Trzon: osiem płynnych żłobień, które przy gruncie rozchodzą się w korzenie. W żłobieniach wzdłuż toru biegnie światło.
  const R = (t, f) => promienTrzonu(t) * (1 + zlobienie(t) * Math.cos(8 * f)), poziom = (i) => Math.pow(i / pieter, 1.25);
  for (let k = 0; k < bok; k++) {
    const f0 = T * k / bok, f1 = T * (k + 1) / bok, fm = (f0 + f1) / 2, wZlobie = Math.cos(8 * fm) < -.9, rk = d && wZlobie ? (Math.abs(Math.cos(fm)) > .9 ? RODZAJ.lampa : RODZAJ.zloto) : RODZAJ.porcelana; let pop = null;
    for (let i = 0; i <= pieter; i++) {
      const t = poziom(i), u = [f0, f1].map((f) => { const r = R(t, f), dr = (R(t, f + .01) - R(t, f - .01)) / .02, c = Math.cos(f), s = Math.sin(f), pion = (R(Math.min(1, t + .01), f) - R(Math.max(0, t - .01), f)) / .02 / WYS; return B.wierzch(c * r * 1.12, s * r, t, c * r + s * dr, s * r - c * dr, -pion * r, rk, f * 200, t * WYS); });
      if (pop) B.czworo(pop[0], pop[1], u[1], u[0]); pop = u;
    }
  }
  /** Obręcz wokół trzonu na wysokości `t` albo, dla kwiatu, na `z` od kila. */
  const obrecz = (r, wys, gr, z, grupa) => {
    const n = d ? 48 : 16, m = d ? 8 : 4;
    for (let k = 0; k < n; k++) for (let j = 0; j < m; j++) {
      const w = (kk, jj) => { const f = T * kk / n, g = T * jj / m, c = Math.cos(f), s = Math.sin(f), o = r + gr * Math.cos(g); return B.wierzch(c * o * 1.12, s * o, z + (grupa === KWIAT ? wys * Math.sin(g) : wys * Math.sin(g) / WYS), c * Math.cos(g), s * Math.cos(g), Math.sin(g), grupa + (d && jj === 0 ? RODZAJ.lampa : RODZAJ.zloto)); };
      B.czworo(w(k, j), w(k + 1, j), w(k + 1, j + 1), w(k, j + 1));
    }
  };
  if (d) for (const t of wysoki ? [.20, .47, .74] : [.35]) obrecz(promienTrzonu(t) * 1.05, 22, 15, t, 0);
  obrecz(186, 58, 30, -KOR + 8, KWIAT);
  // Płatki: soczewka, której zewnętrzna krawędź jest złota.
  const c0 = [0, 0, 0], c1 = [0, 0, 0], c2 = [0, 0, 0], nb = d ? 12 : 4, nu = d ? 20 : 7;
  for (const q of wysoki ? PLATKI : PLATKI_NISKIE) {
    const pierscien = (u) => {
      punktPlatka(q, u, c0); punktPlatka(q, Math.min(1, u + .01), c1); punktPlatka(q, Math.max(0, u - .01), c2);
      const t = c1.map((v, i) => v - c2[i]), l = Math.hypot(...t); for (let i = 0; i < 3; i++) t[i] /= l;
      // Oś w poprzek płatka: dla niosących w poprzek toru, dla bocznych wzdłuż toru.
      const s = q.niesie ? [0, 1, 0] : [1, 0, 0], n = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]], ln = Math.hypot(...n); for (let i = 0; i < 3; i++) n[i] /= ln;
      if (n[2] > 0) for (let i = 0; i < 3; i++) n[i] = -n[i];      // krawędź zewnętrzna patrzy w dół
      const e = u * u * (3 - 2 * u), a = q.od[0] + (q.do[0] - q.od[0]) * e, b = q.od[1] + (q.do[1] - q.od[1]) * e;
      return { c: [...c0], s, n, a, b };
    };
    for (let j = 0; j < nb; j++) {
      const g0 = T * (j - .5) / nb, g1 = T * (j + .5) / nb, rk = KWIAT + (j === 0 ? RODZAJ.zloto : RODZAJ.porcelana); let pop = null;
      for (let i = 0; i <= nu; i++) {
        const P = pierscien(i / nu), u = [g0, g1].map((g) => { const x = Math.cos(g), y = Math.sin(g), sx = Math.sign(x) * Math.pow(Math.abs(x), .8), sy = Math.sign(y) * Math.pow(Math.abs(y), .8), v = [0, 1, 2].map((k) => P.c[k] + P.n[k] * sx * P.a + P.s[k] * sy * P.b); return B.wierzch(...v, ...[0, 1, 2].map((k) => P.n[k] * x / P.a + P.s[k] * y / P.b), rk, g * 60, i / nu * (wysoki ? 2700 : 1200)); });
        if (pop) B.czworo(pop[0], pop[1], u[1], u[0]); pop = u;
      }
    }
    if (d) {      // złota opaska w połowie płatka
      const P0 = pierscien(q.niesie ? .46 : .55), P1 = pierscien(q.niesie ? .485 : .575);
      for (let j = 0; j < 12; j++) { const w = (P, jj, k) => { const g = T * jj / 12, x = Math.cos(g), y = Math.sin(g), v = [0, 1, 2].map((i) => P.c[i] + P.n[i] * x * (P.a + k) + P.s[i] * y * (P.b + k)); return B.wierzch(...v, ...[0, 1, 2].map((i) => P.n[i] * x + P.s[i] * y), KWIAT + RODZAJ.zloto); }; B.czworo(w(P0, j, 12), w(P0, j + 1, 12), w(P1, j + 1, 12), w(P1, j, 12)); }
    }
  }
  // Stopa: taras wokół korzeni, na wodzie i na lądzie, ze złotym brzegiem i światłem.
  const pier = [[820, -260, 0], [820, 16, 0], [806, 26, 1], [770, 26, 3], [752, 20, 0], [0, 20, 0]], M = d ? 64 : 20;
  for (let k = 0; k + 1 < pier.length; k++) for (let i = 0; i < M; i++) {
    const [r0, z0] = pier[k], [r1, z1, rk] = pier[k + 1], a0 = T * i / M, a1 = T * (i + 1) / M, nz = r0 - r1, nr = z1 - z0, w = (a, r, z) => B.wierzch(Math.cos(a) * r * 1.1, Math.sin(a) * r, z, Math.cos(a) * nr, Math.sin(a) * nr, nz, STOPA + rk, a * 700, r);
    B.czworo(w(a0, r0, z0), w(a1, r0, z0), w(a1, r1, z1), w(a0, r1, z1));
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
  const vN = varyingProperty('vec3', 'vPodN'), vP = varyingProperty('vec4', 'vPodP'), vK = varyingProperty('float', 'vPodKat'), vO = varyingProperty('vec2', 'vPodOkl'), vG = varyingProperty('float', 'vPodOs');
  m.positionNode = Fn(() => {
    const g = attribute('position', 'vec3'), a = attribute('pod1', 'vec4'), b = attribute('pod2', 'vec4'), r = attribute('rodzaj', 'float');
    // pod1: jednostki względem oka i dół, góra [m]; pod2: cos, sin, długość, lustro.
    const stopa = r.greaterThan(9.5).and(r.lessThan(19.5)), kwiat = r.greaterThan(19.5), P = vec3(0).toVar();
    if (tryb === 'portal') P.assign(vec3(g.xy, g.z.add(a.w)));
    else if (tryb === 'filary') P.assign(vec3(g.xy, kwiat.select(a.w.add(g.z), stopa.select(max(b.w, a.z.add(52)).add(g.z), mix(a.z, a.w.sub(b.z), g.z)))));
    else P.assign(vec3(g.x.mul(b.z), g.y, g.z.add(a.w)));
    const xy = P.xy, rel = a.xy.toVar();
    const x = lf(rel.x.sub(U.reszta.x).mul(JED).add(xy.x.mul(b.x)).sub(xy.y.mul(b.y))), d = lf(rel.y.sub(U.reszta.y).mul(JED).add(xy.x.mul(b.y)).add(xy.y.mul(b.x)));
    const kat = lf(x.div(lad.r)), sp = lf(sin(kat.mul(.5))), rho = lf(float(lad.r + LICO).sub(P.z)), st = lf(rho.mul(sin(kat))), gora = lf(P.z.sub(U.wys).add(rho.mul(2).mul(sp.mul(sp))));
    const n = attribute('normal', 'vec3'); vN.assign(vec3(n.x.mul(b.x).sub(n.y.mul(b.y)), n.x.mul(b.y).add(n.y.mul(b.x)), n.z));
    vP.assign(vec4(P, r.mod(10))); vG.assign(a.w.add(tryb === 'filary' ? FILARY.kil : 0)); vK.assign(kat); if (tryb !== 'mosty') vO.assign(attribute('okladzina', 'vec2'));
    return vec3(st.mul(U.baza.y).sub(gora.mul(U.baza.x)), st.mul(U.baza.x).negate().sub(gora.mul(U.baza.y)), d);
  })();
  m.fragmentNode = Fn(() => {
    const rel = pozycjaWzglOka().toVar(), V = normalize(rel.negate()), ck = lf(cos(vK)), sk = lf(sin(vK));
    const pion = vec3(U.baza.x.mul(ck).add(U.baza.y.mul(sk)).negate(), U.baza.y.mul(ck).sub(U.baza.x.mul(sk)).negate(), 0).toVar(), wzdluz = vec3(pion.y.negate(), pion.x, 0);
    const N = normalize(wzdluz.mul(vN.x).add(vec3(0, 0, 1).mul(vN.y)).add(pion.mul(vN.z))).toVar(), L = normalize(cienCialUniforms.slonce.xyz.sub(rel)).toVar(), vis = lf(sunVisibility());
    const sp = lf(dot(L, pion)), wzn = lf(sp.div(max(length(L.sub(pion.mul(sp))), .05))), dzien = lf(vis.mul(smoothstep(-.012, .012, wzn.add(vP.z.div(90000)))));
    const k = lf(vP.w), je = (a) => smoothstep(.5, .3, abs(k.sub(a)));
    // Płyty okładziny: długie arkusze porcelany, sąsiednie przesunięte o pół arkusza.
    const uv = tryb !== 'mosty' ? vec2(vO.x.div(150), vO.y.div(330).add(vO.x.div(150).floor().mul(.5))) : vec2(vP.x.div(14), vP.z.div(3)), px = lf(max(uv.fwidth().x, uv.fwidth().y)), f = fract(uv).sub(.5).abs();
    const spoina = lf(smoothstep(px.mul(-1).add(.490), .498, max(f.x, f.y)).mul(smoothstep(.06, .012, px))), ton = texture(blacha, uv.mul(vec2(1 / 32, 1 / 16)).add(.013)).r;
    const kol = vec3(.262, .254, .238).mul(mix(1, ton.mul(.22).add(.88), smoothstep(.9, .2, px))).mul(spoina.mul(-.34).add(1)).toVar();
    kol.assign(mix(kol, vec3(.50, .34, .14), je(1))); kol.assign(mix(kol, vec3(.050, .056, .066), je(2)));
    const pada = lf(max(dot(N, L), 0).mul(dzien)), polysk = lf(clamp(dot(N, normalize(L.add(V))), 0, 1).pow(mix(48, 90, je(1))).mul(mix(.10, .55, je(1))).mul(dzien));
    const swiatlo = vec3(1, .96, .88).mul(pada.mul(1.48)).add(swiatloPlanety(rel, N)).add(vec3(.125, .168, .225).mul(sunFill(vis)).mul(dzien).mul(.75)).toVar();
    // Listwy toru świecą na kwiat i trzon pod szyną, a linie tunelu na kołnierz i łuki portalu.
    if (tryb === 'filary') swiatlo.addAssign(odListew(vec2(vP.y, vP.z.sub(vG)), vN.yz));
    if (tryb === 'portal') swiatlo.addAssign(odLiniiTunelu(vec2(vP.y, vP.z.sub(vG)), vN.yz).mul(smoothstep(4200, 300, abs(vP.x))).mul(.8));
    const noc = lf(smoothstep(.01, .10, sp.max(0).mul(dzien)).oneMinus()), lampa = je(3).mul(tryb !== 'mosty' ? .8 : smoothstep(.25, .1, abs(fract(vP.x.div(28)).sub(.5))));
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
  const mat = material(lad, U, blacha, 'filary'), F = [[0, false], [1, false], [0, true], [1, true]].map(([d, w]) => partia(C, `Terra Nova: ${w ? 'filary nad wodą' : 'podpory toru'} ${d}`, filar(d, w), mat, w ? 60 : 180));
  const M = partia(C, 'Terra Nova: mosty', most(), material(lad, U, blacha, 'mosty'), 160), P = partia(C, 'Terra Nova: portale tuneli', portalTunelu(bufor()), material(lad, U, blacha, 'portal'), 8), JED = lad.jednostka, partie = [...F, M, P], rura = tunelLadu(C, lad, U, blacha), lampy = lampyToru(C, lad, U);
  C.warmup.add({ name: 'Filary, portale i mosty ringu', objects: () => partie.map((q) => q.mesh), phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
  const roznica = (d) => d - Math.round(d / ILE_JEDN) * ILE_JEDN, krok = ILE_JEDN / filary.length;
  // Tor rysuje się do 440 km od oka i dalej filarów też nie ma. Pełny model wysokiego filaru stoi najdalej 45 km od oka, niskiej podpory 16 km.
  const ZASIEG = 436000, BLISKO = [16000, 45000], OKOLO = Math.ceil(ZASIEG / JED / krok);
  function ustaw(S, kam, mosty) {
    for (let i = 0; i < partie.length; i++) partie[i].n = 0;
    if (S.wys > -6000 && S.wys < ZASIEG) for (let i = -OKOLO, sr = Math.round(S.X / krok); i <= OKOLO; i++) {
      const q = filary[(((sr + i) % filary.length) + filary.length) % filary.length]; if (!q) continue;
      const x = roznica(q.s / JED - S.E0[0]), y = q.d / JED - S.E0[1], z = (S.wys - q.kil) / JED, d2 = (x * x + y * y + z * z) * JED * JED, w = q.wysoki ? 1 : 0;
      if (d2 < ZASIEG * ZASIEG) wpisz(F[2 * w + (d2 < BLISKO[w] * BLISKO[w] ? 1 : 0)], x, y, q.grunt, q.kil, 1, 0, w ? KORONA : KORONA_NISKA, q.lustro);
    }
    for (let i = 0; i < TUNELE_LADU.length; i++) for (let k = 0; k < 2; k++) {      // portal patrzy na zewnątrz tunelu
      const s = TUNELE_LADU[i][k], x = roznica(s / JED - S.E0[0]); if (Math.abs(x) * JED < 260000) wpisz(P, x, 75000 / JED - S.E0[1], 0, wysokoscToru(s), k ? 1 : -1, 0, 1, 0);
    }
    if (S.odl < 30000) for (let i = 0; i < mosty.length; i += 6) { const x = roznica(mosty[i] - S.E0[0]), y = mosty[i + 1] - S.E0[1]; if ((x * x + y * y) * JED * JED < 9e8) wpisz(M, x, y, 0, mosty[i + 5], mosty[i + 2], mosty[i + 3], mosty[i + 4], 0); }
    for (let i = 0; i < partie.length; i++) { const q = partie[i]; q.mesh.visible = q.n > 0; if (!q.n) continue; q.g.instanceCount = q.n; zbierzZakres(q.p1, 0, 4 * q.n); zbierzZakres(q.p2, 0, 4 * q.n); q.mesh.position.copy(kam.oko); q.mesh.updateMatrix(); q.mesh.matrixWorldNeedsUpdate = true; }
    rura.ustaw(S, kam); lampy.ustaw(S, kam);
  }
  return { ustaw, siatki: [...partie.map((q) => q.mesh), rura.mesh, lampy.mesh], stan: () => [...partie.map((q) => q.n), rura.stan(), lampy.stan()] };
}
