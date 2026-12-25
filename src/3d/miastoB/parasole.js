// PALMA NOVA: PARASOLE Z BLISKA. Dalej niż kilkaset metrów plaża ma je narysowane w materiale piasku (`grunt.js: plaza`), a bliżej te same parasole
// stają w tych samych miejscach naprawdę: czasza z ośmiu klinów, maszt i dwa leżaki. Miejsce, barwę i to, czy parasol stoi, liczy wierzchołek tymi
// samymi wzorami co rysunek, więc listy nie ma, a przejście niczego nie przesuwa. Poza zasięgiem plaży część niczego nie rysuje.
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, dot, float, floor, fract, int, ivec2, length, max, mix, mod, normalize, step, texture, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { cienMiasta } from './cienMiastaB.js';
import { doSceny, wzgledemOka, zagnij } from './ramaB.js';
import { SWIATLO, dzienZ, gladko, los2, natezenie, trzy, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';

/** Układ plaży wspólny z rysunkiem: oczko [m], obrót siatki, promień czaszy, kwatera w oczkach. Sinus dokładny: przy ,57 modele na atolach stały 30 m od swoich cieni. */
export const PLAZA = Object.freeze({ oczko: 7.2, cos: .82, sin: Math.sqrt(1 - .82 * .82), promien: 2.6, kwatera: [11, 7], rozrzut: 2.1 });
/** Barwy parasoli na plaży kanałowej, jak w kadrze „promenada”: biel, żółć, koral, turkus. */
export const PARASOLE = [[.90, .85, .76], [.90, .62, .10], [.86, .20, .11], [.05, .52, .60]];
/** Zasięg [m]: do pierwszej liczby stoją modele, do drugiej rysunek przejmuje je płynnie. */
export const ZASIEG_PARASOLI = Object.freeze([330, 400]);
const { oczko: O, cos: C, sin: S_, promien: R0 } = PLAZA, BOK = 10, NAJ = 130, WYS = 2.7;

/**
 * Losy oczka `k`: { los, los_b, losK, wolne } — jedno źródło dla rysunku i modeli. Kwatery stoją jak cegły, każdy pas przesunięty o inną liczbę
 * oczek, więc z góry nie układają się w szachownicę; przejście to jedna pusta kolumna i co drugi rząd.
 */
export function losyParasola(k) {
  const [a, b] = PLAZA.kwatera, rzad = z1(floor(k.y.div(b))), kx = z1(k.x.add(floor(los2(vec2(rzad, 5.5)).mul(a)))), kw = z2(vec2(floor(kx.div(a)), rzad)), losK = z1(los2(kw.add(3))), los = z1(los2(k)), los_b = z1(los2(k.yx.add(7)));
  return { los, los_b, losK, wolne: step(.5, kx.sub(kw.x.mul(a))).mul(max(step(.5, k.y.sub(rzad.mul(b))), step(1, mod(rzad, 2)))).mul(step(.07, los2(kw.mul(1.7).add(8)))) };
}
const barwaKwatery = (losK) => { const b = z3(mix(trzy(PARASOLE[0]), trzy(PARASOLE[1]), step(.16, losK))); b.assign(mix(b, trzy(PARASOLE[2]), step(.46, losK))); b.assign(mix(b, trzy(PARASOLE[3]), step(.74, losK))); return b; }, drugaBarwa = (losK) => barwaKwatery(fract(losK.mul(7.31).add(.37)));
/** W kwaterze przeważa jedna barwa, do niej domieszana druga i biel. */
export function barwaParasola(losK, los_b) { const b = z3(mix(barwaKwatery(losK), drugaBarwa(losK), step(.50, los_b))); b.assign(mix(b, trzy(PARASOLE[0]), step(.76, los_b))); return b; }
/** Średnia barwa kwatery z daleka. */
export const sredniaParasoli = (losK) => barwaKwatery(losK).mul(.50).add(drugaBarwa(losK).mul(.26)).add(trzy(PARASOLE[0]).mul(.24));
/** Oczko plaży, w którym leży punkt planu `q` (x − X0, g): losy i środek parasola w planie. */
export function komorkaParasola(q) { const u = z2(vec2(q.x.mul(C).sub(q.y.mul(S_)), q.y.mul(C).add(q.x.mul(S_)))), k = z2(floor(u.div(O).add(.5))), los = losyParasola(k), s = z2(k.mul(O).add(vec2(los.los.sub(.5), los.los_b.sub(.5)).mul(PLAZA.rozrzut))); return { k, los, srodek: vec2(s.x.mul(C).add(s.y.mul(S_)), s.y.mul(C).sub(s.x.mul(S_))) }; }
/** Czy parasol stoi: suchy piasek, nie w kępie na atolu ani w miejscu baru, namiotu i boiska (kanał `plac`). `L`, `piasek` — metry od wody i szerokość plaży. */
export const wolnaPlaza = ({ los, L, piasek, plac, zarosla }) => los.wolne.mul(step(.08, los.los)).mul(step(18, L)).mul(step(L, piasek.sub(7))).mul(step(zarosla, .15)).mul(step(plac, .22));
/** To samo z map gruntu, dla wierzchołka. */
export const stoiParasol = ({ T, mapa, los, q }) => { const p = z2(mapa(T.plaza, q).rg); return z1(wolnaPlaza({ los, L: z1(mapa(T.brzeg, q).r), piasek: p.x.mul(255), plac: p.y, zarosla: mapa(T.grunt, q).z })); };

/** Jeden parasol z leżakami: [x, y, z, część] na wierzchołek i normalna. Część 0 czasza, 1 maszt, 2 leżak. Y wskazuje od Słońca, jak w rysunku. */
function model() {
  const p = [], n = [], tr = (a, b, c, q) => { const e = b.map((v, i) => v - a[i]), f = c.map((v, i) => v - a[i]), m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...m) || 1; for (const v of [a, b, c]) { p.push(...v, q); n.push(...m.map((x) => x / l)); } }, kw = (a, b, c, d, q) => { tr(a, b, c, q); tr(a, c, d, q); };
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4, m = a + Math.PI / 8, A = [R0 * Math.cos(a), R0 * Math.sin(a), WYS - .62], B = [R0 * Math.cos(b), R0 * Math.sin(b), WYS - .62], M = [R0 * .93 * Math.cos(m), R0 * .93 * Math.sin(m), WYS - .55], K = [R0 * .5 * Math.cos(m), R0 * .5 * Math.sin(m), WYS - .16], W = [0, 0, WYS]; tr(A, M, K, 0); tr(M, B, K, 0); tr(A, K, W, 0); tr(K, B, W, 0); }
  for (const [x, y] of [[.06, 0], [0, .06]]) kw([-x, -y, 0], [x, y, 0], [x, y, WYS - .1], [-x, -y, WYS - .1], 1);
  for (const x of [-.75, .75]) { kw([x - .34, -3.9, .34], [x + .34, -3.9, .34], [x + .34, -2.6, .34], [x - .34, -2.6, .34], 2); kw([x - .34, -2.6, .34], [x + .34, -2.6, .34], [x + .34, -2.05, .78], [x - .34, -2.05, .78], 2); }
  return { p, n, ile: p.length / 4 };
}

export function utworzParasole({ D, uklad, W, T }) {
  const M = D.mapy, X0 = uklad.X0, m0 = model(), n = BOK * BOK, P = new Float32Array(n * m0.ile * 4), N = new Float32Array(n * m0.ile * 3), K = new Float32Array(n * m0.ile * 2);
  for (let i = 0; i < n; i++) { P.set(m0.p, i * m0.ile * 4); N.set(m0.n, i * m0.ile * 3); for (let v = 0; v < m0.ile; v++) { K[(i * m0.ile + v) * 2] = i % BOK; K[(i * m0.ile + v) * 2 + 1] = Math.floor(i / BOK); } }
  const g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(NAJ * 2), 2); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * m0.ile * 3), 3)); g.setAttribute('parP', new THREE.BufferAttribute(P, 4)); g.setAttribute('parN', new THREE.BufferAttribute(N, 3)); g.setAttribute('parK', new THREE.BufferAttribute(K, 2)); g.setAttribute('kwadrat', a); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), wspolne = swiatloRingu(), cienB = cienMiasta(W), vK = varyingProperty('vec4', 'vParK'), vN = varyingProperty('vec3', 'vParN'), vR = varyingProperty('vec3', 'vParR'), vS = varyingProperty('vec3', 'vParS'); mat.name = 'Palma Nova / parasole'; mat.map = mat.alphaMap = null;
  const uv = (q) => q.sub(vec2(M.x0 - X0, M.g0)).div(M.krok).add(.5).div(vec2(M.nx, M.ny)), mapa = (t, q) => texture(t, vec2(0)).sample(uv(q)).level(0);
  mat.positionNode = Fn(() => {
    const p = attribute('parP', 'vec4'), nn = attribute('parN', 'vec3'), k = z2(attribute('kwadrat', 'vec2').add(attribute('parK', 'vec2'))), los = losyParasola(k), u = z2(k.mul(O).add(vec2(los.los.sub(.5), los.los_b.sub(.5)).mul(PLAZA.rozrzut))), q = z2(vec2(u.x.mul(C).add(u.y.mul(S_)), u.y.mul(C).sub(u.x.mul(S_)))), wynik = vec3(0).toVar();
    const ij = floor(q.sub(vec2(M.x0 - X0, M.g0)).div(M.krok).add(.5)), h = z1(texture(T.wysokosc).load(ivec2(int(ij.x), int(ij.y))).r), S = z3(zagnij(W, vec3(q.x, q.y.negate().sub(2160), h.sub(419)))), odl = z1(length(S.sub(W.oko)));
    const stoi = stoiParasol({ T, mapa, los, q }).mul(step(odl, ZASIEG_PARASOLI[1]));
    wynik.assign(S);
    If(stoi.greaterThan(.5), () => {      // osie siatki plaży → plan → rama (Y = −g)
      const r = p.xyz.mul(gladko(ZASIEG_PARASOLI[1], ZASIEG_PARASOLI[0], odl)), dq = vec2(r.x.mul(C).add(r.y.mul(S_)), r.y.mul(C).sub(r.x.mul(S_))), dn = vec2(nn.x.mul(C).add(nn.y.mul(S_)), nn.y.mul(C).sub(nn.x.mul(S_)));
      wynik.assign(S.add(vec3(dq.x, dq.y.negate(), r.z))); vN.assign(normalize(vec3(dn.x, dn.y.negate(), nn.z)));
    });
    vK.assign(vec4(p.xy, p.w, los.losK.add(floor(los.los_b.mul(64)).mul(2)))); vR.assign(wynik.sub(W.oko)); vS.assign(widocznosc(wzgledemOka(W, wynik))); return wynik;
  })();
  mat.colorNode = Fn(() => {
    const rel = z3(vR), relS = z3(doSceny(W, rel)), V = normalize(rel).negate(), N0 = z3(normalize(vN)), N = z3(N0.mul(mix(float(-1), 1, step(0, dot(N0, V))))), wid = z3(vS), dzien = z1(dzienZ(wid)), noc = z1(max(dzien.oneMinus(), W.noc)), cien = z1(cienB(rel.add(W.oko), vec3(0, 0, 1))), kod = floor(vK.z.add(.5)), pary = floor(vK.w.div(2).add(1e-3)), barwa = z3(barwaParasola(vK.w.sub(pary.mul(2)), pary.div(64)));
    // biały szew co 45 stopni i jaśniejszy brzeg z falbaną
    const od = z1(length(vK.xy)), kl = z1(fract(vK.x.atan(vK.y).div(Math.PI / 4).add(.5)).sub(.5).abs()); barwa.assign(mix(barwa, vec3(.86, .83, .76), gladko(.05, .02, kl.mul(od).div(R0)).mul(.55).mul(step(kod, .5)))); barwa.assign(mix(barwa, vec3(.72, .69, .62), step(.5, kod))); barwa.assign(mix(barwa, vec3(.80, .74, .62), step(1.5, kod)));
    const nl = z1(max(max(dot(N, W.slonce), 0), max(dot(N, W.slonce).negate(), 0).mul(.42).mul(step(kod, .5)))), E = z3(natezenie({ W, N, NS: doSceny(W, N), relS, wid, dzien, cien, ao: float(1), nl })); E.addAssign(trzy(SWIATLO.lampy).mul(noc).mul(.42)); E.addAssign(wspolne.walka(doSceny(W, N), relS));
    return vec4(max(barwa.mul(E), vec3(0)), 1);
  })();
  const m = new THREE.Mesh(g, mat); m.name = 'RingStocznia:B:morze:parasole'; m.renderOrder = .95; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false;
  const stan = { trojkaty: 0, rysunki: 0, kafli: 0 }, bok = BOK * O, Z = ZASIEG_PARASOLI[1], krz = .5 / uklad.r;
  /** Czy w kwadracie może być plaża: brzeg bliżej niż 330 m od jego środka i nie w głębi wody. */
  function jestPlaza(x, gg) { const i = Math.round((x - M.x0) / M.krok), j = Math.round((gg - M.g0) / M.krok); if (i < 0 || j < 0 || i >= M.nx || j >= M.ny) return false; const L = M.brzeg[j * M.nx + i] * .1; return L > -bok * .75 && L < 340; }
  function klatka(oko, widok) {
    const x = oko.x + X0, gg = -2160 - oko.y - oko.x * oko.x * krz, h = oko.z + 405, d = a.array, f = widok.przod; let k = 0;
    if (h < Z) {
      const tg = Math.tan(widok.fov * Math.PI / 360) * Math.sqrt(1 + widok.aspect * widok.aspect) * 1.04, sek = Math.sqrt(1 + tg * tg), kr = bok * .75;
      const qx = oko.x, u0 = qx * C - gg * S_, v0 = gg * C + qx * S_, r = Math.sqrt(Z * Z - Math.max(0, h) * Math.max(0, h)), i0 = Math.floor((u0 - r) / bok), i1 = Math.floor((u0 + r) / bok), j0 = Math.floor((v0 - r) / bok), j1 = Math.floor((v0 + r) / bok);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const u = (i + .5) * bok, v = (j + .5) * bok, px = u * C + v * S_, pg = v * C - u * S_, dx = px - qx, dg = pg - gg, w = dx * f[0] - dg * f[1] - h * f[2], d2 = dx * dx + dg * dg; if (d2 > (r + bok) * (r + bok) || w < -bok || Math.sqrt(Math.max(0, d2 + h * h - w * w)) - kr * sek > Math.max(0, w) * tg || k >= NAJ || !jestPlaza(px + X0, pg)) continue;
        d[k * 2] = i * BOK; d[k * 2 + 1] = j * BOK; k++;
      }
    }
    void x; g.instanceCount = Math.max(1, k); m.visible = k > 0; if (k) zbierzZakres(a, 0, k * 2); stan.kafli = k; stan.trojkaty = k * n * m0.ile / 3; stan.rysunki = k > 0 ? 1 : 0;
  }
  return { siatki: [m], klatka, stan, ukryj() { m.visible = false; stan.rysunki = 0; }, dispose() { g.dispose(); mat.dispose(); } };
}
