// PALMA NOVA: DRZEWA GRUNTU. Dżungla na wzgórzach, kępy w ogrodach, szpalery bulwarów, grobli i korony zapory. Obrazki szesnastu gatunków są te
// same co na torze (`drzewaToru.js`), tylko miejsca nie są zapisane: kafel 192 m ma stały rozrzut drzew, a wierzchołek czyta z map gruntu, co w tym
// miejscu rośnie, na jakiej wysokości i czy w ogóle. Dzięki temu 178 km² lasu kosztuje kilkaset liczb na klatkę i zawsze stoi na gruncie.
//   · Dalej niż `ZASIEG` drzewa przechodzą w rysunek koron w materiale gruntu (`grunt.js`): każde rośnie na ostatnich metrach swojego zasięgu.
//   · Palmy promenad (pas 24 m za plażą) mają prawdziwe miejsca i model z bliska: sadzi je `zycie.js`, rysuje `zielen.js`.
//   · Gdzie stoi budowla albo podłoga świetlna, drzewa nie ma (`zajeteMiejsca`: obrysy z zestawu modeli i siatki podłóg).
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, acos, attribute, atan, clamp, cross, dot, float, floor, fract, fwidth, int, ivec2, length, max, min, mix, mod, normalize, pow, select, sqrt, step, storage, texture, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { WYGLAD_DRZEW } from '../tor21/drzewaToru.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { obrazkiDrzew } from './zestawDrzewa.js';
import { cienMiasta } from './cienMiastaB.js';
import { doSceny, wzgledemOka, zagnij } from './ramaB.js';
import { SWIATLO, dzienZ, gladko, natezenie, trzy, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';
import { OCZEK } from './morzeTekstury.js';
import { drzewoMariny, wMarinie } from './marina.js';
import { maZrodloWelonu } from '../../game/miastoB/welon.js';

/**
 * Kafel zieleni: bok w oczkach rastra (12 m), drzew w kaflu, zasięg od oka [m], najwięcej kafli na klatkę. Ogrody i szpalery sięgają dalej niż dżungla,
 * bo z kanału (3,6 km od nabrzeża) były bez drzew płaskimi zielonymi plamami; las ma korony w rysunku gruntu.
 */
export const KAFEL_ZIELENI = Object.freeze({ oczek: 16, drzew: 306, zasieg: 2600, ogrody: 4200, najwiecej: 420 });
const { oczek: OCZ, drzew: ILE, zasieg: ZASIEG, ogrody: ZASIEG_OGRODU, najwiecej: NAJ } = KAFEL_ZIELENI, KOLUMN = 18;
/** Numery gatunków w `drzewa.json`. */
const G = { platan: 0, pinia: 6, kwitnace: 8, palma: 9, daktylowiec: 10, bananowiec: 11, krzew: 12, dab: 14, paproc: 15 };
/** Mieszanki z kontraktu („Zieleń”): [gatunek, waga, wysokość m]. */
export const MIESZANKI = Object.freeze({
  dzungla: [[G.palma, 3, 22], [G.bananowiec, 1, 9], [G.paproc, 1, 7], [G.platan, 2, 21], [G.dab, 1, 19], [G.pinia, 1, 21]],
  ogrod: [[G.palma, 4, 15], [G.daktylowiec, 3, 14], [G.pinia, 1, 15], [G.kwitnace, .5, 9], [G.krzew, 1, 4]],
  szpaler: [[G.palma, 5, 15.5], [G.daktylowiec, 3, 15]]
});

/** Stały rozrzut drzew w kaflu: siatka 18 × 17 z przesunięciami. Cztery liczby na drzewo: miejsce 0…1 i dwa losy. */
export function rozrzutKafla(ziarno = 3) {
  let a = ziarno; const los = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, w = new Float32Array(ILE * 4), W = ILE / KOLUMN;
  for (let i = 0; i < ILE; i++) { w[i * 4] = (i % KOLUMN + .5 + (los() - .5) * .86) / KOLUMN; w[i * 4 + 1] = (Math.floor(i / KOLUMN) + .5 + (los() - .5) * .86) / W; w[i * 4 + 2] = los(); w[i * 4 + 3] = los(); } return w;
}

/**
 * Miejsca, na których drzewo stać nie może, w oczkach rastra: podłogi świetlne, cokoły dominant i rzut brył z zestawu do 60 m nad gruntem.
 * `zestaw` = { modele, egzemplarze, wierzcholki, indeksy } (`brylyZestawu` w `laguna.js`) albo null.
 */
export async function zajeteMiejsca(D, uklad, zestaw = null, oddech = null) {
  const M = D.mapy, { nx, ny, krok, x0, g0 } = M, z = new Uint8Array(nx * ny);
  const trojkat = (ax, ag, bx, bg, cx, cg) => {      // rzut trójkąta w oczkach, powiększony o pół oczka
    const u0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - .5)), u1 = Math.min(nx - 1, Math.ceil(Math.max(ax, bx, cx) + .5)), v0 = Math.max(0, Math.floor(Math.min(ag, bg, cg) - .5)), v1 = Math.min(ny - 1, Math.ceil(Math.max(ag, bg, cg) + .5)), s = (bx - ax) * (cg - ag) - (bg - ag) * (cx - ax), q = Math.abs(s) < 1e-6 ? 0 : 1 / s;
    if ((u1 - u0) * (v1 - v0) > 40000) return;
    const su = Math.round((ax + bx + cx) / 3), sv = Math.round((ag + bg + cg) / 3); if (su >= 0 && sv >= 0 && su < nx && sv < ny) z[sv * nx + su] = 1;
    const la = Math.hypot(cx - bx, cg - bg) * Math.abs(q) * .6, lb = Math.hypot(ax - cx, ag - cg) * Math.abs(q) * .6, lc = Math.hypot(bx - ax, bg - ag) * Math.abs(q) * .6;
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) { if (!q) { z[v * nx + u] = 1; continue; } const b = ((u - ax) * (cg - ag) - (v - ag) * (cx - ax)) * q, c = ((bx - ax) * (v - ag) - (bg - ag) * (u - ax)) * q; if (b >= -lb && c >= -lc && 1 - b - c >= -la) z[v * nx + u] = 1; }
  };
  const X = (x) => (x - x0) / krok, Y = (g) => (g - g0) / krok;
  for (const p of D.podlogi) if (!p.woda && p.id !== 'zagiel' && p.id !== 'przystan') for (let t = 0; t < p.T.length; t += 3) { const [a, b, c] = [p.T[t] * 4, p.T[t + 1] * 4, p.T[t + 2] * 4], V = p.V; trojkat(X(V[a]), Y(V[a + 1]), X(V[b]), Y(V[b + 1]), X(V[c]), Y(V[c + 1])); }
  // koryto potoku: bez drzew po obu stronach wody
  for (const p of D.opis.wodospady.smugi) if (p.r === 'potok') for (const [x, g] of p.p) for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const i = Math.round(X(x)) + u, j = Math.round(Y(g)) + v; if (u * u + v * v < 6 && i >= 0 && j >= 0 && i < nx && j < ny) z[j * nx + i] = 1; }
  // za granią wzgórz grunt kończy się na granicy miasta: nad Planetą 21 stoi tam fala dawnego miasta, nad Ziemią drzewa wisiałyby nad gołym pokładem
  if (maZrodloWelonu(uklad.orbita) && uklad.granica) for (let j = Math.floor(Y(11000)); j < ny; j++) for (let i = 0; i < nx; i++) if (uklad.granica.odleglosc(x0 + i * krok, g0 + j * krok) > 0) z[j * nx + i] = 1;
  if (zestaw?.wierzcholki) {
    const { modele, egzemplarze: E, wierzcholki, indeksy } = zestaw, U16 = new Uint16Array(wierzcholki.buffer, wierzcholki.byteOffset, wierzcholki.byteLength >> 1), p = { x: 0, g: 0, h: 0 }, bufor = new Float32Array(300000);
    for (let i = 0; i < E.n; i++) {
      if (oddech && i % 400 === 399) await oddech();      // kurtyna ładowania ma się ruszać
      const m = modele[E.model[i]], g = m.poziomy[2] ?? m.poziomy[1]; if (m.ruch || !g || g.wierzcholki * 3 > bufor.length) continue;
      const Q = E.dane, o = i * 16, [qx, qy, qz, qw] = [Q[o + 4], Q[o + 5], Q[o + 6], Q[o + 7]], b = g.pudlo, k = [0, 1, 2].map((q) => (b[q + 3] - b[q]) / 65535 * Q[o + 8 + q]);
      for (let v = 0; v < g.wierzcholki; v++) { const w = (g.baza + v) * 8, x = b[0] * Q[o + 8] + U16[w] * k[0], y = b[1] * Q[o + 9] + U16[w + 1] * k[1], zz = b[2] * Q[o + 10] + U16[w + 2] * k[2], tx = 2 * (qy * zz - qz * y), ty = 2 * (qz * x - qx * zz), tz = 2 * (qx * y - qy * x); uklad.zRamy(x + qw * tx + qy * tz - qz * ty + Q[o], y + qw * ty + qz * tx - qx * tz + Q[o + 1], zz + qw * tz + qx * ty - qy * tx + Q[o + 2], p); bufor[v * 3] = X(p.x); bufor[v * 3 + 1] = Y(p.g); bufor[v * 3 + 2] = p.h; }
      for (let t = g.od; t < g.od + g.ile; t += 3) { const [a, c, d] = [indeksy[t] * 3, indeksy[t + 1] * 3, indeksy[t + 2] * 3], u = Math.round(bufor[a]), w = Math.round(bufor[a + 1]); if (u < 0 || w < 0 || u >= nx || w >= ny) continue; const gr = M.grunt[w * nx + u] * .1; if (Math.min(bufor[a + 2], bufor[c + 2], bufor[d + 2]) > gr + 60 || Math.max(bufor[a + 2], bufor[c + 2], bufor[d + 2]) < gr - 2) continue; trojkat(bufor[a], bufor[a + 1], bufor[c], bufor[c + 1], bufor[d], bufor[d + 1]); }
    }
  }
  return z;
}

const wMarinieB = (D, x, g) => !!D.marina && x > D.marina[0] - 300 && x < D.marina[1] + 200 && g > 2 && g < 700;
/** Poza palmą i Zapadliskiem, które mają własne drzewa. */
function ogrodTu(S, x, g) { const a = (x - S.zapad[0]) / S.zapad[2], b = Math.max(g - S.zapad[1], 0) / S.zapad[3]; return a * a + b * b > 1.17 && (x - S.palma[0]) ** 2 + (g - S.palma[1]) ** 2 > 2790 * 2790 && g > 0; }

/** Czy w kaflu cokolwiek może rosnąć: ląd poza podniesionymi liśćmi palmy, Zapadliskiem i dawnym miastem. */
export function kafleZieleni(D) {
  const M = D.mapy, S = D.opis.stale, kx = Math.ceil(M.nx / OCZ), ky = Math.ceil(M.ny / OCZ), w = new Uint8Array(kx * ky), lo = new Float32Array(kx * ky).fill(1e9), hi = new Float32Array(kx * ky).fill(-1e9), ogrod = new Uint16Array(kx * ky);
  for (let j = 0; j < M.ny; j++) for (let i = 0; i < M.nx; i++) { const k = j * M.nx + i, q = Math.floor(j / OCZ) * kx + Math.floor(i / OCZ), h = M.grunt[k] * .1; if (M.brzeg[k] > 0 && h > 8 && M.g0 + j * M.krok > S.grobla[0] - 12) { if (M.gory && M.gory[k] < 60 && M.brzeg[k] > (M.piasek[k] + 26) * 10 && (M.plac[k] < 64 || wMarinieB(D, M.x0 + i * M.krok, M.g0 + j * M.krok)) && ogrodTu(S, M.x0 + i * M.krok, M.g0 + j * M.krok)) ogrod[q]++; w[q] = 1; if (h < lo[q]) lo[q] = h; if (h > hi[q]) hi[q] = h; } }
  for (let q = 0; q < w.length; q++) if (ogrod[q] > 24) w[q] = 2;      // jest gdzie rosnąć ogrodom: kafel z dalszym zasięgiem
  return { kx, ky, w, lo, hi };
}

export function materialDrzewMorza({ W, T, S, M, X0, D, zajete }) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), wspolne = swiatloRingu(), cienB = cienMiasta(W), O = D.opis, K = O.komorka, Z = O.zapas - 1, wiersze = Math.ceil(O.gatunki.length / O.kolumny) * O.wysokosci.length, kolumn = O.kolumny * O.strony, zap = (K - 2 * Z) / (K - 2 * O.zapas);
  mat.name = 'Palma Nova / drzewa gruntu'; mat.alphaToCoverage = true; mat.map = mat.alphaMap = null;
  const kadry = uniformArray(O.gatunki.flatMap((g) => O.wysokosci.map((el, i) => new THREE.Vector4(g.a * zap, g.kadry[i][0], g.kadry[i][1] * zap, Math.sin(el * Math.PI / 180))))).setName('mbDrzewaKadry'), rozrzut = storage(new THREE.StorageBufferAttribute(rozrzutKafla(), 4), 'vec4', ILE).toReadOnly().setName('mbDrzewaRozrzut');
  const vU = varyingProperty('vec4', 'vZieU'), vS = varyingProperty('vec4', 'vZieS'), vT = varyingProperty('vec3', 'vZieT'), vD = varyingProperty('vec3', 'vZieD'), vR = varyingProperty('vec4', 'vZieR'), vW = varyingProperty('vec3', 'vZieW');
  const prog = uniform(.06).setName('mbDrzewaProg').onRenderUpdate(({ renderer }) => ((renderer?.getRenderTarget?.()?.samples ?? 4) > 1 ? .06 : .45));
  const mieszanka = (los, lista) => { const suma = lista.reduce((s, q) => s + q[1], 0); let nr = float(lista[0][0]), wys = float(lista[0][2]), od = 0; for (let i = 0; i < lista.length - 1; i++) { od += lista[i][1] / suma; const po = step(od, los); nr = mix(nr, float(lista[i + 1][0]), po); wys = mix(wys, float(lista[i + 1][2]), po); } return [nr, wys]; };
  const px = vec2(M.nx, M.ny), uv = (q) => q.sub(vec2(M.x0 - X0, M.g0)).div(M.krok).add(.5).div(px), mapa = (t, q) => texture(t, vec2(0)).sample(uv(q)).level(0), szum = (q, okres, k) => { const b = okres * OCZEK, t = texture(T.szum, vec2(0)), c = Math.cos(.71), s = Math.sin(.71); return t.sample(q.div(b)).level(1)[k].add(t.sample(vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c))).mul(.79).div(b).add(.37)).level(1)[k]).sub(1).mul(.72).add(.5); };

  mat.positionNode = Fn(() => {
    const kaf = attribute('kafel', 'vec4'), v = vertexIndex.toVar(), nr = v.div(uint(12)).toVar(), rog = float(v.mod(uint(12))).toVar(), los = vec4(0).toVar(), wynik = vec3(0).toVar(); los.assign(rozrzut.element(nr));
    // odbicie i obrót wzoru kafla: sąsiednie kafle nie są kopiami
    const o = z1(kaf.z), m0 = z2(los.xy), m1 = z2(mix(m0, m0.yx, step(.5, fract(o.mul(.5))))), m = z2(mix(m1, m1.oneMinus(), vec2(step(1.5, mod(o, 4)), step(3.5, mod(o, 8))))), q = z2(vec2(M.x0 - X0, M.g0).add(kaf.xy.add(m.mul(OCZ)).mul(M.krok))), l1 = z1(fract(los.z.add(o.mul(.381)))), l2 = z1(fract(los.w.add(o.mul(.727))));
    wynik.assign(vec3(kaf.x.mul(M.krok).add(M.x0 - X0), kaf.y.mul(M.krok).add(M.g0).negate().sub(2160), -419));
    const L = z1(mapa(T.brzeg, q).r), pS = z2(mapa(T.plaza, q).rg), g4 = vec4(0).toVar(), od = z1(L.sub(pS.x.mul(255))); g4.assign(mapa(T.grunt, q));
    const zapad = vec2(q.x.add(X0 - S.zapad[0]).div(S.zapad[2]), max(q.y.sub(S.zapad[1]), 0).div(S.zapad[3])), qz = z1(length(zapad)), rP = length(q.sub(vec2(S.palma[0] - X0, S.palma[1]))), wPalmie = step(rP, 2790), xg = q.x.add(X0), grobla = z1(step(q.y, -2).mul(step(S.grobla[0], q.y)).mul(step(S.grobla[1] + 12, xg)).mul(step(xg, S.grobla[2] - 12)));
    const korona = z1(step(1.004, qz).mul(step(qz, 1.080)).mul(step(8, q.y))), gory = z1(step(l1, g4.z.mul(1.25).sub(.12))), naLadzie = step(2, L), stromo = step(.60, sqrt(max(float(1).sub(dot(g4.xy.sub(.5), g4.xy.sub(.5)).mul(4.032)), .01)));
    // co tu rośnie: 1 dżungla, 2 ogród, 3 szpaler
    const kepa = z1(gladko(.50, .56, szum(q, 150, 'w').add(l2.sub(.5).mul(.06)))), ogrod = z1(max(step(25, od).mul(gory.oneMinus()).mul(step(pS.y, .25)).mul(step(l1, kepa.mul(.72).add(.05))), S.marina ? wMarinie(S, X0, q).mul(step(.5, pS.y)).mul(drzewoMariny(q, L, l1, X0)) : float(0)));
    // kępa na atolu leży w pasie plaży: tam rosną same palmy
    const typ = z1(select(gory.mul(stromo).greaterThan(.5), mix(float(1), 3, step(od, 0)), select(korona.add(grobla).greaterThan(.5), float(3), select(ogrod.greaterThan(.5), float(2), float(0)))));
    const dalej = z1(step(.5, typ).mul(naLadzie).mul(wPalmie.oneMinus()).mul(step(1.004, qz)).mul(step(-6, q.y.add(grobla.mul(1000)))));
    If(dalej.greaterThan(.5), () => {
      const p = z2(q);      // korona zapory i grobla: drzewo przesuwa się na linię szpaleru
      p.addAssign(vec2(q.x.add(X0 - S.zapad[0]), q.y.sub(S.zapad[1])).mul(select(qz.lessThan(1.04), float(1.0115), float(1.0695)).div(qz).sub(1)).mul(korona)); p.y.addAssign(select(q.y.lessThan(-422), float(-431), select(q.y.lessThan(-404), float(-413), float(-396))).sub(q.y).mul(grobla));
      const mijsce = z2(p.sub(vec2(M.x0 - X0, M.g0)).div(M.krok)), ij = z2(clamp(floor(mijsce), vec2(0), px.sub(2))), f = z2(mijsce.sub(ij)), H = (a, b) => texture(T.wysokosc).load(ivec2(int(ij.x.add(a + .5)), int(ij.y.add(b + .5)))).r, h00 = z1(H(0, 0)), h11 = z1(H(1, 1)), hb = z1(select(f.x.greaterThan(f.y), H(1, 0), H(0, 1))), h = z1(select(f.x.greaterThan(f.y), h00.add(hb.sub(h00).mul(f.x)).add(h11.sub(hb).mul(f.y)), h00.add(hb.sub(h00).mul(f.y)).add(h11.sub(hb).mul(f.x))));
      const wolne = texture(zajete).load(ivec2(int(mijsce.x.add(.5)), int(mijsce.y.add(.5)))).r.lessThan(.002), [n1, w1] = mieszanka(l2, MIESZANKI.dzungla), [n2, w2] = mieszanka(l2, MIESZANKI.ogrod), [n3, w3] = mieszanka(l2, MIESZANKI.szpaler), gat = z1(select(typ.lessThan(1.5), n1, select(typ.lessThan(2.5), n2, n3)).add(.01).floor());
      const P0 = z3(zagnij(W, vec3(p.x, p.y.negate().sub(2160), h.sub(419.35)))), ku0 = z3(W.oko.sub(P0)), odl = z1(max(length(ku0), .1)), kon = z1(select(typ.lessThan(1.5), float(ZASIEG), ZASIEG_OGRODU).mul(fract(l1.mul(7.31).add(l2)).mul(.38).add(.62))), rosnie = z1(gladko(kon, kon.mul(.86), odl)), wys = z1(select(typ.lessThan(1.5), w1, select(typ.lessThan(2.5), w2, w3)).mul(fract(l1.mul(3.7).add(l2.mul(5.3))).mul(.5).add(.76)).mul(rosnie));
      If(wolne.and(rosnie.greaterThan(.02)).and(h.greaterThan(6)), () => {
        const sz = z1(wys.mul(fract(l2.mul(9.1)).mul(.24).add(.90))), ku = z3(ku0.sub(vec3(0, 0, wys.mul(.5)))), d = z3(normalize(ku)), prawo = z3(normalize(vec3(d.y.negate(), d.x, 0).add(vec3(1e-5, 0, 0)))), gora = z3(cross(d, prawo)), el = z1(float(Math.PI / 2).sub(acos(clamp(d.z, 0, 1))).mul(180 / Math.PI));
        const ie = z1(clamp(floor(select(el.lessThan(30), el.div(30), el.sub(30).div(35).add(1)).add(.5).add(l1.sub(.5).mul(.5))), 0, 2)), strona = z1(fract(atan(d.y, d.x).div(2 * Math.PI).add(l2.mul(3.3)).add(2)).mul(O.strony)), kadr = vec4(0).toVar(); kadr.assign(kadry.element(int(gat.mul(O.wysokosci.length).add(ie).add(.5))));
        const r = z1(mod(rog, 6)), cx = z1(step(.5, r).mul(step(r, 2.5)).add(step(3.5, r).mul(step(r, 4.5))).mul(2).sub(1)), cy = z1(step(1.5, r).mul(step(r, 2.5)).add(step(3.5, r)).mul(2).sub(1)), cienDrzewa = z1(step(5.5, rog)), pion = mix(wys, sz, kadr.w);
        const karta = P0.add(d.mul(min(wys, sz).mul(.16))).add(prawo.mul(cx.mul(kadr.x).mul(sz))).add(gora.mul(kadr.y.add(cy.mul(kadr.z)).mul(pion)));
        // cień na trawniku i bulwarze: elipsa w stronę od Słońca; w zwartym lesie i nocą zwija się w punkt
        const L2 = W.slonce.xy.div(max(W.slonce.z, .35)).negate(), dl = z1(max(length(L2), .05)), os = z2(L2.div(dl)), pr = z1(sz.mul(.30)), sr = P0.xy.add(L2.mul(wys.mul(.62))), jest = step(1.5, typ).mul(step(odl, 1500)).mul(W.noc.oneMinus()), plama = vec3(sr.add(os.mul(cy.mul(pr.mul(1.15).add(wys.mul(.22).mul(dl))))).add(vec2(os.y.negate(), os.x).mul(cx).mul(pr)), P0.z.add(.55)).add(ku0.div(odl).mul(odl.mul(.004)));
        wynik.assign(mix(karta, mix(P0, plama, jest), cienDrzewa));
        const kol = mod(gat, O.kolumny), wiersz = floor(gat.div(O.kolumny)).mul(O.wysokosci.length).add(ie), k0 = z1(floor(strona));
        vU.assign(vec4(mix(mix(Z / K, 1 - Z / K, cx.mul(.5).add(.5)), cx, cienDrzewa), mix(mix(1 - Z / K, Z / K, cy.mul(.5).add(.5)), cy, cienDrzewa), wiersz, gladko(.22, .78, strona.sub(k0)))); vS.assign(vec4(kol.mul(O.strony).add(mod(k0, O.strony)), kol.mul(O.strony).add(mod(k0.add(1), O.strony)), cienDrzewa, cy.mul(.5).add(.5)));
        vT.assign(mix(vec3(.86, .92, .84), vec3(1.18, 1.10, 1.02), fract(l1.mul(11.7).add(l2.mul(3))))); vD.assign(d); vR.assign(vec4(wynik.sub(W.oko), typ)); vW.assign(widocznosc(wzgledemOka(W, wynik)));
      });
    });
    return wynik;
  })();

  mat.colorNode = Fn(() => {
    const siatka = vec2(1 / kolumn, 1 / wiersze), u0 = vec2(vS.x.add(vU.x), vU.z.add(vU.y)).mul(siatka), u1 = vec2(vS.y.add(vU.x), vU.z.add(vU.y)).mul(siatka), w = vU.w, plama = z1(step(.5, vS.z)), tB = texture(D.barwa, vec2(0)), tK = texture(D.ksztalt, vec2(0)), pr = (t, u) => t.sample(u).bias(WYGLAD_DRZEW.ostrosc), c0 = vec4(0).toVar(), c1 = vec4(0).toVar(), n0 = vec2(0).toVar(), n1 = vec2(0).toVar(); c0.assign(pr(tB, u0)); c1.assign(pr(tB, u1)); n0.assign(pr(tK, u0).rg); n1.assign(pr(tK, u1).rg);
    const a = z1(mix(c0.a, c1.a, w)), ostrosc = z1(max(fwidth(a), .34)), elipsa = z1(gladko(1, .35, length(vU.xy)).mul(.52)), alfa = z1(mix(clamp(a.sub(.5).div(ostrosc).add(.5), 0, 1), elipsa, plama)); Discard(alfa.lessThan(prog));
    const q = z1(w.mul(c1.a.add(.01)).div(mix(c0.a, c1.a, w).add(.01))), barwa = z3(pow(mix(c0.rgb, c1.rgb, q), vec3(2.2)).mul(vT)), xy = z2(mix(n0, n1, q).mul(2).sub(1)), d = z3(normalize(vD)), prawo = z3(normalize(vec3(d.y.negate(), d.x, 0).add(vec3(1e-5, 0, 0)))), gora = z3(cross(d, prawo)), N = z3(normalize(prawo.mul(xy.x).add(gora.mul(xy.y)).add(d.mul(sqrt(max(float(1).sub(dot(xy, xy)), .02))))));
    const rel = z3(vR.xyz), relS = z3(doSceny(W, rel)), wid = z3(clamp(vW, 0, 1)), dzien = z1(dzienZ(wid)), noc = z1(max(dzien.oneMinus(), W.noc)), cien = z1(cienB(rel.add(W.oko), vec3(0, 0, 1))), NS = z3(doSceny(W, N)), nl = z1(max(dot(N, W.slonce).add(.18).div(1.18), 0)), dolem = z1(mix(float(.42), 1, vS.w));
    // obrazek ma już w sobie cień środka korony, dlatego Słońce i niebo są mocniejsze niż na murze (miary `WYGLAD_DRZEW` toru)
    const E = z3(natezenie({ W, N, NS, relS, wid, dzien, cien, ao: float(1), nl: nl.mul(2.5) })); E.addAssign(wid.mul(cien).mul(max(dot(d, W.slonce).negate(), 0)).mul(trzy(SWIATLO.barwa)).mul(.55)); E.mulAssign(dolem.mul(mix(float(.46), .90, step(1.5, vR.w))));      // korona w zwartym lesie: sąsiednie zasłaniają jej pół nieba
    E.addAssign(trzy(SWIATLO.lampy).mul(noc).mul(vS.w.oneMinus().mul(.55).add(.10)).mul(step(1.5, vR.w))); E.addAssign(wspolne.walka(NS, relS));
    return vec4(mix(max(barwa.mul(E), vec3(0)), vec3(.030, .034, .026).mul(dzien), plama), alfa);
  })();
  return mat;
}

/** `zajete` — wynik `zajeteMiejsca`. Obrazki bierze z toru; bez nich (brak plików) część po prostu nie rysuje drzew. */
export async function utworzDrzewaMorza({ D, uklad, W, T, zajete, obrazki = null }) {
  const img = obrazki ?? await obrazkiDrzew(), M = D.mapy, K = kafleZieleni({ ...D, marina: uklad.dane.marina?.x }), tz = new THREE.DataTexture(zajete, M.nx, M.ny, THREE.RedFormat, THREE.UnsignedByteType); Object.assign(tz, { name: 'Palma Nova • miejsca bez drzew', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, unpackAlignment: 1, needsUpdate: true });
  const g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(NAJ * 4), 4); g.setAttribute('kafel', a); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ILE * 12 * 3), 3)); g.setDrawRange(0, ILE * 12);      // three rysuje najwyżej tyle wierzchołków, ile ma „position” g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const m = new THREE.Mesh(g, materialDrzewMorza({ W, T, S: { ...D.opis.stale, marina: uklad.dane.marina?.x }, M, X0: uklad.X0, D: img, zajete: tz })); m.name = 'RingStocznia:B:morze:drzewa'; m.renderOrder = 1.2; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false;
  const stan = { trojkaty: 0, rysunki: 0, kafli: 0, brak: 0 }, bok = OCZ * M.krok, X0 = uklad.X0, krz = .5 / uklad.r; if (maZrodloWelonu(uklad.orbita)) K.w.fill(0, Math.floor((11290 - M.g0) / bok) * K.kx);      // ostatni rząd kafli wystaje za raster, a nad Ziemią nic go tam nie zasłania
  function klatka(oko, widok) {
    const d = a.array, px = oko.x + X0, pg = -2160 - oko.y - oko.x * oko.x * krz, Z0 = ZASIEG_OGRODU, i0 = Math.max(0, Math.floor((px - Z0 - M.x0) / bok)), i1 = Math.min(K.kx - 1, Math.floor((px + Z0 - M.x0) / bok)), j0 = Math.max(0, Math.floor((pg - Z0 - M.g0) / bok)), j1 = Math.min(K.ky - 1, Math.floor((pg + Z0 - M.g0) / bok)), f = widok.przod, tg = Math.tan(widok.fov * Math.PI / 360) * Math.sqrt(1 + widok.aspect * widok.aspect) * 1.04, sek = Math.sqrt(1 + tg * tg), hz = oko.z + 419; let n = 0; stan.brak = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = j * K.kx + i; if (!K.w[q]) continue; const dx = M.x0 + (i + .5) * bok - px, dg = M.g0 + (j + .5) * bok - pg, hs = (K.lo[q] + K.hi[q]) / 2 + 10, dz = hs - hz, r = bok * .75 + (K.hi[q] - K.lo[q]) / 2 + 14, dd = dx * dx + dg * dg + dz * dz, zs = (K.w[q] === 2 ? ZASIEG_OGRODU : ZASIEG) + r; if (dd > zs * zs) continue;
      const w = dx * f[0] - dg * f[1] + dz * f[2], b = Math.sqrt(Math.max(0, dd - w * w)); if (b - r * sek > w * tg) continue; if (n >= NAJ) { stan.brak++; continue; }
      d[n * 4] = i * OCZ; d[n * 4 + 1] = j * OCZ; d[n * 4 + 2] = (i * 5 + j * 3 + ((i * j) % 7)) % 8; d[n * 4 + 3] = 0; n++;
    }
    g.instanceCount = n; m.visible = n > 0; if (n) zbierzZakres(a, 0, n * 4); stan.kafli = n; stan.trojkaty = n * ILE * 4; stan.rysunki = n > 0 ? 1 : 0;
  }
  return { siatki: [m], zajete: tz, klatka, stan, ukryj() { m.visible = false; stan.rysunki = 0; }, dispose() { g.dispose(); m.material.dispose(); tz.dispose(); } };
}
