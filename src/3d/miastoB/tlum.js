// PALMA NOVA: LUDZIE. Spis osób powstaje raz (`src/game/miastoB/tlum.js`) i leży na karcie. Trzy rysunki:
//   · do `PROGI_LUDZI[0]` metrów postać z krokiem (te same postacie co na pokładach jachtu, `assets/ludzie/postacie.bin`, poziom uproszczony),
//   · do `PROGI_LUDZI[1]` figurka z 68 trójkątów,
//   · dalej sylwetka narysowana w pikselu, zwrócona do oka; tłum rzednie, zanim osoba zejdzie poniżej piksela. Ten rysunek rysuje też cienie.
// Chód, taniec, brodzenie i miejsce na leżaku liczy wierzchołek z czasu i losu osoby. Procesor wybiera porcje i numery osób przy oku dopiero, gdy
// oko przejedzie kilka metrów, więc na postoju nie robi nic.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, cross, dot, float, floor, fract, fwidth, int, ivec2, length, max, mix, mod, normalize, select, sin, step, storage, texture, uint, uniform, uniformArray, unpackSnorm2x16, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { LUZNO, PALETA, POLA_OSOBY, W_PORCJI, ZNACZNIK_H } from '../../game/miastoB/tlum.js';
import { cienMiasta } from './cienMiastaB.js';
import { lunaMiasta } from './morzeOdbicia.js';
import { poleMariny } from './marina.js';
import { doSceny, wzgledemOka, zagnij } from './ramaB.js';
import { SWIATLO, dzienZ, gladko, natezenie, trzy, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';
import { PLAZA, komorkaParasola, stoiParasol } from './parasole.js';

/** Progi postaci [m]: krok i twarz, figurka, koniec tłumu. */
export const PROGI_LUDZI = Object.freeze([75, 240, 950]);
const NAJ = [360, 1500], NAJ_PORCJI = 900, SKOK = 6, CYKL = 1.45, OBROT = .06;

/** Z `postacie.bin` zostają poziomy uproszczone i figurki: → { dane: Uint32Array [spis × 4 | trójkąty | wierzchołki], naroznikow: [postać, figurka], zasieg, figurka: pierwszy numer }. */
export function wezPostacie(ab) {
  const v = new DataView(ab); if (v.getUint32(0, true) !== 0x3144554c) throw new Error('postacie: to nie jest plik LUD1');
  const n = v.getUint32(4, true), G = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, n))), p = G.postaci, M = G.modele.slice(p, 2 * p + 4), I = new Uint32Array(ab, 8 + n, G.idx[1]), V = new Uint32Array(ab, 8 + n + G.idx[1] * 4, G.wierz[1] * 2);
  const uzyte = new Map(), sp = M.length * 4; let nI = 0, nV = 0; for (const m of M) { const k = `${m.idx[0]}:${m.wierz[0]}`; if (!uzyte.has(k)) { uzyte.set(k, [nI, nV]); nI += m.idx[1]; nV += m.wierz[1] * m.klatek; } }
  const dane = new Uint32Array(sp + nI + nV * 2), byly = new Set(); M.forEach((m, i) => { const k = `${m.idx[0]}:${m.wierz[0]}`, [a, b] = uzyte.get(k); dane.set([sp + a, m.idx[1], sp + nI + b * 2, m.wierz[1]], i * 4); if (byly.has(k)) return; byly.add(k); dane.set(I.subarray(m.idx[0], m.idx[0] + m.idx[1]), sp + a); dane.set(V.subarray(m.wierz[0] * 2, (m.wierz[0] + m.wierz[1] * m.klatek) * 2), sp + nI + b * 2); });
  const naj = (a, b) => Math.max(...M.slice(a, b).map((m) => m.idx[1])); return { dane, naroznikow: [naj(0, p), naj(p)], zasieg: G.zasieg, figurka: p };
}

/** `Q` — wynik `spiszLudzi`, `postacie` — `wezPostacie` albo null (bez pliku zostają sylwetki), `T` — tekstury gruntu. */
export function utworzTlum({ Q, postacie, uklad, W, T, D }) {
  const M = D.mapy, X0 = uklad.X0, wspolne = swiatloRingu(), cienB = cienMiasta(W), lunaP = lunaMiasta(W, X0), buf = (a, n, typ, nazwa) => { const b = new THREE.StorageBufferAttribute(a, n); return [b, storage(b, typ, b.count).toReadOnly().setName(nazwa)]; };
  const [aO, bO] = buf(Q.dane, 4, 'vec4', 'mbOsoby'), P = postacie ? buf(postacie.dane, 1, 'uint', 'mbPostacie') : null, paleta = uniformArray(PALETA.map((c) => new THREE.Vector4(...c, 0))).setName('mbPaletaLudzi'), okoL = uniform(new THREE.Vector3(0, 0, 1e6)).setName('mbOkoLudzi'), wiersz = uniform(.0009).setName('mbWierszLudzi');
  const uvG = (q) => q.sub(vec2(M.x0 - X0, M.g0)).div(M.krok), mapa = (t, q) => texture(t, vec2(0)).sample(uvG(q).add(.5).div(vec2(M.nx, M.ny))).level(0);
  /** Wysokość gruntu jak na siatce kafla. */
  const grunt = (q) => { const m = z2(uvG(q)), ij = z2(floor(m)), f = z2(m.sub(ij)), H = (a, b) => texture(T.wysokosc).load(ivec2(int(ij.x.add(a + .5)), int(ij.y.add(b + .5)))).r, h0 = z1(H(0, 0)), h1 = z1(H(1, 1)), hb = z1(select(f.x.greaterThan(f.y), H(1, 0), H(0, 1))); return z1(select(f.x.greaterThan(f.y), h0.add(hb.sub(h0).mul(f.x)).add(h1.sub(hb).mul(f.y)), h0.add(hb.sub(h0).mul(f.y)).add(h1.sub(hb).mul(f.x)))); };

  /** Osoba `nr` w chwili `W.czas`: gdzie stoi, w którą stronę patrzy, faza kroku. Wołane na początku każdego wierzchołka. */
  function osoba(nr) {
    const a = vec4(0).toVar(), b = vec4(0).toVar(); a.assign(bO.element(nr.mul(uint(2)))); b.assign(bO.element(nr.mul(uint(2)).add(uint(1))));
    const poza = z1(mod(b.x, 8)), kto = z1(floor(b.x.div(8))), los = b.y, t = W.czas, q = z2(a.xy), kat = z1(a.w), krok = z1(0), widac = z1(1), dh = z1(select(a.z.greaterThan(ZNACZNIK_H / 2), 0, a.z)), odl = z1(length(vec3(a.xy, select(a.z.greaterThan(ZNACZNIK_H / 2), a.z.sub(ZNACZNIK_H), float(20))).sub(okoL)));
    If(poza.greaterThan(.5).and(poza.lessThan(1.5)), () => {      // spacer tam i z powrotem
      const v = z1(los.mul(.5).add(.95)), d2 = z1(max(b.z, 1)), f = z1(fract(t.mul(v).div(d2.mul(4)).add(los.mul(7.3)))), d = z1(d2.mul(float(1).sub(abs(f.mul(2).sub(1)).mul(2))));
      q.addAssign(vec2(cos(kat), sin(kat)).mul(d)); krok.assign(f.mul(d2).mul(4)); kat.addAssign(step(.5, f).mul(Math.PI));
    }).ElseIf(poza.greaterThan(3.5), () => {      // taniec w takt podłogi (2 s), brodzenie, siatkówka
      const f = z1(los.mul(40)); q.addAssign(vec2(sin(t.mul(.71).add(f)), cos(t.mul(.53).add(f.mul(1.7)))).mul(b.z)); kat.addAssign(sin(t.mul(1.57).add(f)).mul(.8).add(sin(t.mul(.37).add(f)).mul(1.4))); krok.assign(t.add(los.mul(.25)).mul(CYKL)); dh.addAssign(abs(sin(t.mul(Math.PI).add(los))).mul(.05));
    }).ElseIf(poza.greaterThan(2.5), () => {      // leżak pod najbliższym parasolem: te same losy co w `parasole.js`; gdy parasola tam nie ma, nie ma i osoby
      const K = komorkaParasola(q), sr = z2(K.srodek), bok = select(los.lessThan(.5), float(-.75), .75); widac.assign(stoiParasol({ T, mapa, los: K.los, q: sr }));
      const lok = vec2(bok, -2.98); q.assign(sr.add(vec2(lok.x.mul(PLAZA.cos).add(lok.y.mul(PLAZA.sin)), lok.y.mul(PLAZA.cos).sub(lok.x.mul(PLAZA.sin))))); kat.assign(-Math.PI / 2 - Math.asin(PLAZA.sin)); dh.assign(.02);
    }).Else(() => { kat.addAssign(sin(t.mul(los.mul(.2).add(.16)).add(los.mul(60))).mul(.25).mul(step(poza, 1.5))); });
    If(abs(a.z.sub(LUZNO)).lessThan(1e-4), () => { const p = poleMariny(q, X0); widac.assign(step(p.los, .20).mul(step(length(p.f.div(vec2(29, 18))), 1)).oneMinus()); });
    const h = z1(select(a.z.greaterThan(ZNACZNIK_H / 2), a.z.sub(ZNACZNIK_H), grunt(q))); h.addAssign(dh); return { q, h, kat, krok, poza, kto, los, barwy: b.w, widac, odl, S: z3(zagnij(W, vec3(q.x, q.y.negate().sub(2160), h.sub(419)))) };
  }
  const barwa = (barwy, slot) => paleta.element(int(mod(floor(barwy.div(slot)), 16).add(.5))).xyz;
  /** Światło na człowieku: Słońce z cieniem miasta, niebo, lampy, podłoga świetlna pod nogami. */
  const swiatlo = (rel, N, wid) => { const relS = z3(doSceny(W, rel)), NS = z3(doSceny(W, N)), dzien = z1(dzienZ(wid)), noc = z1(max(dzien.oneMinus(), W.noc)), Pr = z3(rel.add(W.oko)), cien = z1(cienB(Pr, vec3(0, 0, 1))), E = z3(natezenie({ W, N, NS, relS, wid, dzien, cien, ao: float(1), nl: max(dot(N, W.slonce).add(.12).div(1.12), 0) })); E.addAssign(vec3(.05, .045, .036).mul(dzien).mul(float(1).sub(N.z))); E.addAssign(trzy(SWIATLO.lampy).mul(noc).mul(.44)); E.addAssign(lunaP(Pr, normalize(vec3(N.xy, -.4))).mul(1.6)); E.addAssign(wspolne.walka(NS, relS)); return { E, dzien, noc }; };
  const siatki = [], kula = new THREE.Sphere(new THREE.Vector3(), 1e7), siatka = (nazwa, g, mat, kolejnosc) => { g.boundingSphere = kula; mat.map = mat.alphaMap = null; const m = new THREE.Mesh(g, mat); m.name = 'RingStocznia:B:zielen:' + nazwa; m.renderOrder = kolejnosc; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; siatki.push(m); return m; };

  // ── Z daleka: sylwetka i cień, porcjami ──
  const gD = new THREE.InstancedBufferGeometry(), aP = new THREE.InstancedBufferAttribute(new Float32Array(NAJ_PORCJI * 2), 2); gD.setAttribute('porcja', aP); gD.setAttribute('position', new THREE.BufferAttribute(new Float32Array(W_PORCJI * 12 * 3), 3)); gD.setDrawRange(0, W_PORCJI * 12); gD.instanceCount = 1;
  const mD = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); mD.name = 'Palma Nova / ludzie z daleka'; mD.alphaToCoverage = true;
  {
    const vU = varyingProperty('vec4', 'vTlU'), vG = varyingProperty('vec3', 'vTlG'), vD_ = varyingProperty('vec3', 'vTlD'), vS = varyingProperty('vec3', 'vTlS'), vR = varyingProperty('vec4', 'vTlR'), vW = varyingProperty('vec3', 'vTlW');
    mD.positionNode = Fn(() => {
      const p = attribute('porcja', 'vec2'), k = vertexIndex.div(uint(12)).toVar(), rog = float(vertexIndex.mod(uint(12))).toVar(), wynik = z3(zagnij(W, vec3(0, -2160, -419)));
      If(float(k).lessThan(p.y.sub(.5)), () => {
        const o = osoba(uint(p.x.add(.5)).add(k)), cienQ = z1(step(5.5, rog)), h = z1(fract(o.los.mul(17.31)).mul(.17).add(1.62)), ku = z3(W.oko.sub(o.S).sub(vec3(0, 0, .9))), odl = z1(max(length(ku), .1)), pik = z1(odl.mul(wiersz)), lezy = z1(step(2.5, o.poza).mul(step(o.poza, 3.5))), siedzi = z1(step(1.5, o.poza).mul(step(o.poza, 2.5)));
        wynik.assign(o.S); const jest = z1(o.widac.mul(step(gladko(PROGI_LUDZI[2] * .42, PROGI_LUDZI[2], o.odl), fract(o.los.mul(91.7)))).mul(max(step(PROGI_LUDZI[1], o.odl), cienQ.mul(step(o.odl, 380)))));
        If(jest.greaterThan(.5), () => {
          const r = z1(mod(rog, 6)), cx = z1(step(.5, r).mul(step(r, 2.5)).add(step(3.5, r).mul(step(r, 4.5))).mul(2).sub(1)), cy = z1(step(1.5, r).mul(step(r, 2.5)).add(step(3.5, r))), d = z3(ku.div(odl)), prawo = z3(normalize(vec3(d.y.negate(), d.x, 0).add(vec3(1e-5, 0, 0)))), gora = z3(cross(d, prawo)), pion = z1(max(float(1).sub(d.z.mul(d.z)), 0).sqrt());
          const sz = z1(max(float(.36), pik.mul(.55))), wys = z1(max(h.mul(mix(float(1), .74, siedzi)).mul(pion).add(d.z.abs().mul(.5)), pik)), os = z2(vec2(cos(o.kat), sin(o.kat).negate())), postac = z3(o.S.add(vec3(0, 0, h.mul(mix(float(.5), .36, siedzi)))).add(d.mul(.35)).add(prawo.mul(cx.mul(sz))).add(gora.mul(cy.sub(.5).mul(wys))));
          postac.assign(mix(postac, o.S.add(vec3(os.mul(cy.sub(.5).mul(-1.8)).add(vec2(os.y.negate(), os.x).mul(cx.mul(sz))), .62)), lezy));
          // cień: elipsa od stóp w stronę od Słońca, tylko w dzień i z bliska
          const L2 = z2(W.slonce.xy.div(max(W.slonce.z, .35)).negate()), dl = z1(max(length(L2), .05)), kc = z2(L2.div(dl)), dlc = z1(dl.mul(h).mul(mix(float(1), .6, siedzi)).mul(lezy.oneMinus()).add(.5)), plama = z3(o.S.add(vec3(kc.mul(cy.mul(dlc).sub(.2)).add(vec2(kc.y.negate(), kc.x).mul(cx).mul(.30)), .06)).add(ku.div(odl).mul(odl.mul(.004))));
          wynik.assign(mix(postac, mix(o.S, plama, W.noc.oneMinus().mul(step(lezy, .5))), cienQ)); const faza = z1(o.krok.div(CYKL).mul(6.2832)), idzie = step(.5, o.poza).mul(step(o.poza, 1.5));
          vU.assign(vec4(mix(cx.mul(sz), cx, cienQ), cy, mix(float(.09), abs(sin(faza)).mul(.19).add(.05), idzie), cienQ)); vG.assign(barwa(o.barwy, 16)); vD_.assign(barwa(o.barwy, 256)); vS.assign(barwa(o.barwy, 1)); vR.assign(vec4(wynik.sub(W.oko), o.los)); vW.assign(widocznosc(wzgledemOka(W, wynik)));
        });
      });
      return wynik;
    })();
    mD.colorNode = Fn(() => {
      const x = abs(vU.x), y = z1(vU.y), cienQ = step(.5, vU.w), ap = z1(max(fwidth(vU.x), .004)), noga = z1(gladko(.078, .055, abs(x.sub(vU.z.mul(gladko(.5, 0, y)))))), tulow = z1(mix(float(.145), .225, gladko(.42, .80, y)).mul(gladko(.885, .80, y).mul(.62).add(.38))), glowa = z1(length(vec2(x, y.sub(.925).mul(1.7))));
      const cialo = z1(clamp(tulow.sub(x).div(ap).add(.5), 0, 1).mul(step(.43, y)).mul(step(y, .885))), a = z1(max(max(cialo, noga.mul(step(y, .46))), clamp(float(.115).sub(glowa).div(ap).add(.5), 0, 1))); a.assign(mix(a, float(.85), gladko(.12, .35, ap)));
      const el = z1(gladko(1, .30, length(vec2(vU.x, y.mul(2).sub(1)))).mul(.62)); a.assign(mix(a, el, cienQ)); Discard(a.lessThan(.08));
      const kol = z3(mix(mix(vD_, vG, step(.45, y)), vS, step(glowa, .118).mul(step(.86, y)))), wid = z3(clamp(vW, 0, 1)), kuOku = z3(normalize(vR.xyz).negate()), S_ = swiatlo(z3(vR.xyz), z3(normalize(vec3(kuOku.xy.mul(.8), .6))), wid);
      return vec4(max(mix(kol.mul(y.mul(.30).add(.76)).mul(S_.E), vec3(.030, .032, .034).mul(S_.dzien), cienQ), vec3(0)), a);
    })();
  }
  const daleko = siatka('ludzie', gD, mD, 1.25);

  // ── Z bliska: postać i figurka, ten sam materiał, różny numer pierwszej postaci ──
  const bliskie = []; if (P) {
    const mat = new THREE.MeshBasicNodeMaterial(), D_ = P[1], vN = varyingProperty('vec3', 'vTbN'), vK = varyingProperty('vec3', 'vTbK'), vR = varyingProperty('vec3', 'vTbR'), vW = varyingProperty('vec3', 'vTbW'); mat.name = 'Palma Nova / ludzie z bliska';
    mat.positionNode = Fn(() => {
      const w = attribute('osoba', 'vec2'), wynik = z3(zagnij(W, vec3(0, -2160, -419))), k = int(vertexIndex).toVar(), nor = vec3(0, 0, 1).toVar(), kol = vec3(0).toVar(), o = osoba(uint(w.x.add(.5))); wynik.assign(o.S);
      const fig = z1(w.y), pozaF = z1(select(o.poza.lessThan(.5), 0, select(o.poza.lessThan(1.5), 1, select(o.poza.lessThan(2.5), 2, select(o.poza.lessThan(3.5), 3, 1))))), nrM = int(mix(o.kto, pozaF.add(postacie.figurka), fig).add(.5)).mul(4).toVar();
      If(k.lessThan(int(D_.element(nrM.add(1)))).and(o.widac.greaterThan(.5)), () => {
        const e = uint(D_.element(int(D_.element(nrM)).add(k))).toVar(), wOd = int(D_.element(nrM.add(2))).toVar(), nV = int(D_.element(nrM.add(3))).toVar(), nr = int(e.bitAnd(uint(4095))).toVar(), slot = float(e.shiftRight(uint(12))).toVar(), rusza = step(.5, o.poza).mul(step(o.poza, 1.5)).add(step(3.5, o.poza));
        // klatki: stoi 0–3, idzie 4–15, siedzi 16–18, leży 19–20
        const f = z1(fract(o.krok.div(CYKL)).mul(12)), f0 = z1(floor(f)), stala = select(o.poza.lessThan(.5), floor(o.los.mul(3.99)), select(o.poza.lessThan(2.5), floor(o.los.mul(2.99)).add(16), floor(o.los.mul(1.99)).add(19))), k0 = z1(mix(stala, f0.add(4), rusza).mul(fig.oneMinus())), k1 = z1(mix(stala, mod(f0.add(1), 12).add(4), rusza).mul(fig.oneMinus())), u = z1(f.sub(f0).mul(rusza));
        const wierz = (kk) => wOd.add(int(kk.add(.5)).mul(nV).add(nr).mul(2)), i0 = int(wierz(k0)).toVar(), i1 = int(wierz(k1)).toVar(), h0 = uint(D_.element(i0.add(1))).toVar(), h1 = uint(D_.element(i1.add(1))).toVar(), p = z3(mix(vec3(unpackSnorm2x16(D_.element(i0)), unpackSnorm2x16(h0).x), vec3(unpackSnorm2x16(D_.element(i1)), unpackSnorm2x16(h1).x), u).mul(postacie.zasieg));
        const bajt = (ww, q) => float(int(ww.shiftRight(uint(q)).bitAnd(uint(255)).bitXor(uint(128))).sub(128)).div(127), osm = z2(vec2(bajt(h0, 16), bajt(h0, 24))), nz = z1(abs(osm.x).add(abs(osm.y)).oneMinus()), zg = z1(max(nz.negate(), 0)), zn = (q) => step(0, q).mul(2).sub(1), n = z3(normalize(vec3(osm.x.sub(zn(osm.x).mul(zg)), osm.y.sub(zn(osm.y).mul(zg)), nz)));
        p.mulAssign(fract(o.los.mul(17.31)).mul(.10).add(.95)); p.x.addAssign(p.z.mul(sin(W.czas.mul(o.los.mul(.5).add(.8)).add(o.los.mul(23))).mul(.013)).mul(step(o.poza, .5)));
        const c = z1(cos(o.kat)), s = z1(sin(o.kat).negate()), ob = (v) => vec3(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)), v.z); wynik.assign(o.S.add(ob(p))); nor.assign(ob(n)); kol.assign(paleta.element(int(mod(floor(o.barwy.div(float(16).pow(slot).add(.001))), 16).add(.5))).xyz.mul(gladko(0, 1.1, p.z).mul(.30).add(.72)));
      });
      vN.assign(nor); vK.assign(kol); vR.assign(wynik.sub(W.oko)); vW.assign(widocznosc(wzgledemOka(W, wynik))); return wynik;
    })();
    mat.colorNode = Fn(() => vec4(max(vK.mul(swiatlo(z3(vR), z3(normalize(vN)), z3(clamp(vW, 0, 1))).E), vec3(0)), 1))();
    for (const j of [0, 1]) { const g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(NAJ[j] * 2), 2); g.setAttribute('osoba', a); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(postacie.naroznikow[j] * 3), 3)); g.setDrawRange(0, postacie.naroznikow[j]); g.instanceCount = 1; bliskie.push({ a, g, m: siatka(j ? 'ludzie, figurki' : 'ludzie z bliska', g, mat, .72 + j * .02), n: 0 }); }
  }

  // ── Procesor: porcje i numery osób przy oku ──
  const N = Q.n, X = new Float32Array(N), G = new Float32Array(N), Hh = new Float32Array(N); for (let i = 0; i < N; i++) { const h = Q.dane[i * POLA_OSOBY + 2]; X[i] = Q.dane[i * POLA_OSOBY]; G[i] = Q.dane[i * POLA_OSOBY + 1]; Hh[i] = h > ZNACZNIK_H / 2 ? h - ZNACZNIK_H : 20; }
  const Po = Q.porcje, stan = { osob: N, porcji: 0, blisko: 0, figurek: 0, trojkaty: 0, rysunki: 0, brak: 0 }; let bylo = null;
  function przebuduj(x, g, h, widok, ek) {
    const f = widok.przod, tg = Math.tan(Math.min(1.5, Math.atan(Math.tan(widok.fov * Math.PI / 360) * Math.sqrt(1 + widok.aspect * widok.aspect)) + OBROT * 1.3 + .02)), sek = Math.sqrt(1 + tg * tg), zas = PROGI_LUDZI[2] + 12, d = aP.array, [r0, r1] = PROGI_LUDZI; let n = 0, n0 = 0, n1 = 0; stan.brak = 0; void ek;
    for (let o = 0; o < Po.length; o += 6) {
      const dx = Po[o + 2] - x, dg = Po[o + 3] - g, r = Po[o + 5], dh = Po[o + 4] - h, dd = dx * dx + dg * dg + dh * dh; if (dd > (zas + r) * (zas + r)) continue; const w = dx * f[0] - dg * f[1] + dh * f[2]; if (w < -r || Math.sqrt(Math.max(0, dd - w * w)) - r * sek > Math.max(0, w) * tg) continue;
      if (n < NAJ_PORCJI) { d[n * 2] = Po[o]; d[n * 2 + 1] = Po[o + 1]; n++; } else stan.brak++;
      if (!bliskie.length || dd > (r1 + r) * (r1 + r)) continue; for (let i = Po[o], e = Po[o] + Po[o + 1]; i < e; i++) { const a = X[i] - x, b = G[i] - g, c = Hh[i] - h, q = Math.sqrt(a * a + b * b + c * c); if (q >= r1) continue; const j = q < r0 && n0 < NAJ[0] ? 0 : 1; if (j ? n1 >= NAJ[1] : false) { stan.brak++; continue; } const t = bliskie[j].a.array, z = (j ? n1++ : n0++) * 2; t[z] = i; t[z + 1] = j; }
    }
    okoL.value.set(x, g, h); if (n) zbierzZakres(aP, 0, n * 2); gD.instanceCount = Math.max(1, n); stan.porcji = n; [n0, n1].forEach((ile, j) => { const B = bliskie[j]; if (!B) return; B.n = ile; B.g.instanceCount = Math.max(1, ile); if (ile) zbierzZakres(B.a, 0, ile * 2); });
    stan.blisko = n0; stan.figurek = n1; stan.trojkaty = n * W_PORCJI * 4 + (P ? n0 * postacie.naroznikow[0] / 3 + n1 * postacie.naroznikow[1] / 3 : 0);
  }
  function klatka(oko, widok) {
    const x = oko.px - X0, g = oko.g, h = oko.h, f = widok.przod; wiersz.value = 2 * Math.tan(widok.fov * Math.PI / 360) / Math.max(400, widok.wiersze || 1080);
    if (!bylo || (x - bylo[0]) ** 2 + (g - bylo[1]) ** 2 + (h - bylo[2]) ** 2 > SKOK * SKOK || f[0] * bylo[3] + f[1] * bylo[4] + f[2] * bylo[5] < 1 - OBROT * OBROT / 2 || widok.fov !== bylo[6] || widok.aspect !== bylo[7]) { przebuduj(x, g, h, widok); bylo ??= new Float64Array(8); bylo[0] = x; bylo[1] = g; bylo[2] = h; bylo[3] = f[0]; bylo[4] = f[1]; bylo[5] = f[2]; bylo[6] = widok.fov; bylo[7] = widok.aspect; }
    daleko.visible = stan.porcji > 0; stan.rysunki = +daleko.visible; for (const B of bliskie) { B.m.visible = B.n > 0; stan.rysunki += +B.m.visible; }
  }
  return { siatki, klatka, stan, bufory: [aO, ...(P ? [P[0]] : [])], ukryj() { for (const m of siatki) m.visible = false; stan.rysunki = 0; }, dispose() { for (const m of siatki) m.geometry.dispose(); mD.dispose(); bliskie[0]?.m.material.dispose(); } };
}
