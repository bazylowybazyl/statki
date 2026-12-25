// MIASTO ROZRYWKI: DRZEWA MODELI (palmy na liściach i tarasach, ogrody hoteli, aleje). Miejsca niosą modele (`opis['drzewa']`), a rysuje je jeden
// rysunek: obrazki szesnastu gatunków z toru (`src/3d/tor21/drzewaToru.js`), zwrócone do oka, osiem stron i trzy wysokości. Grunt miasta ma własne
// drzewa (`drzewaMorza.js`).
//   · Miejsca wszystkich drzew leżą raz w buforze; co przebudowę list zmienia się tylko spis numerów tych, które widać.
//   · Drzewo rośnie na ostatnich metrach swojego zasięgu, więc nic nie wyskakuje. Dalej zostaje zieleń namalowana na modelu.
//   · Krawędź wycina krycie próbek; bez MSAA zwykły próg.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, acos, atan, clamp, cross, dot, float, floor, fract, fwidth, instanceIndex, int, length, max, min, mix, mod, normalize, pow, screenCoordinate, select, sqrt, step, storage, texture, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { luminancjaWidocznosci, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { WYGLAD_DRZEW, obrazkiDrzew21 } from '../tor21/drzewaToru.js';
import { swiatloPlanety } from '../tor21/materialToru.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { cienMiasta } from './cienMiastaB.js';
import { doSceny } from './ramaB.js';
import { WYGLAD, ZE_ZRODEL, smoothstep } from './zestawMaterial.js';
import { zostawZrodla } from '../swiatloZrodel.js';

/** Zasięg drzewa: metry na metr wysokości, najmniej i najwięcej; ile drzew mieści spis. */
export const ZASIEG_DRZEW = Object.freeze({ naMetr: 270, od: 1100, do: 4200 }), NAJ_DRZEW = 60000;
const z1 = (w) => { const v = float(0).toVar(); v.assign(w); return v; }, z2 = (w) => { const v = vec2(0).toVar(); v.assign(w); return v; }, z3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; };

/** Obrazki drzew: jedna para tekstur na całą stronę, wspólna z torem i dworcami. */
export const obrazkiDrzew = () => podane ?? obrazkiDrzew21();
let podane = null;
/** Obrazki podane z zewnątrz: podgląd w Node nie czyta webp. */
export const podajObrazki = (D) => { podane = D ? Promise.resolve(D) : null; };

/** Drzewa w ramie miasta (`zbierzDrzewa` w `zestaw.js`) → dwa wektory na drzewo i grupy: po egzemplarzu modelu, z kulą i zakresem. */
export function spakujDrzewa({ n, dane, grupy }, gatunki, Zs = ZASIEG_DRZEW) {
  const a = new Float32Array(Math.max(1, n) * 4), b = new Float32Array(Math.max(1, n) * 4), G = [];
  for (let i = 0; i < n; i++) {
    const o = i * 10, g = Math.min(gatunki.length - 1, Math.max(0, Math.round(dane[o + 6]))), t = (k) => Math.min(255, Math.max(0, Math.round(dane[o + 7 + k] * 127.5))), s = Math.sin(i * 12.9898 + 4.1) * 43758.5453, r = dane[o + 5] / (2 * Math.PI);
    a[i * 4] = dane[o]; a[i * 4 + 1] = dane[o + 1]; a[i * 4 + 2] = dane[o + 2]; a[i * 4 + 3] = dane[o + 3]; b[i * 4] = dane[o + 4] / (gatunki[g].promien ?? .4); b[i * 4 + 1] = g + (r - Math.floor(r)) * .99; b[i * 4 + 2] = t(0) * 65536 + t(1) * 256 + t(2); b[i * 4 + 3] = s - Math.floor(s);
  }
  // egzemplarz z setkami drzew (liść palmy ma kilometr) dzieli się na kępy, żeby odsiew kadrem i odległością miał sens
  for (const [od, ile] of grupy) {
    const kub = new Map(); for (let i = od; i < od + ile; i++) { const k = `${Math.floor(a[i * 4] / 260)},${Math.floor(a[i * 4 + 1] / 260)}`; (kub.get(k) ?? kub.set(k, []).get(k)).push(i); }
    for (const l of kub.values()) { let x = 0, y = 0, z = 0, r = 0, h = 0; for (const i of l) { x += a[i * 4] / l.length; y += a[i * 4 + 1] / l.length; z += a[i * 4 + 2] / l.length; h = Math.max(h, a[i * 4 + 3]); } for (const i of l) r = Math.max(r, Math.hypot(a[i * 4] - x, a[i * 4 + 1] - y, a[i * 4 + 2] - z)); G.push({ x, y, z: z + h / 2, r: r + h, zasieg: zasieg(h, Zs), nr: Uint32Array.from(l) }); }
  }
  return { a, b, grupy: G, n };
}
const zasieg = (h, Zs) => Math.min(Zs.do, Math.max(Zs.od, h * Zs.naMetr));

function material({ W, D, aA, aB, aL, slonce, progi, blisko, Zs }) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), wspolne = swiatloRingu(), cien = cienMiasta(W), O = D.opis, K = O.komorka, Z = O.zapas - 1, wiersze = Math.ceil(O.gatunki.length / O.kolumny) * O.wysokosci.length, kolumn = O.kolumny * O.strony, zap = (K - 2 * Z) / (K - 2 * O.zapas);
  mat.name = 'Palma Nova / drzewa modeli'; mat.alphaToCoverage = true; mat.map = mat.alphaMap = null;
  const kadry = uniformArray(O.gatunki.flatMap((g) => O.wysokosci.map((el, i) => new THREE.Vector4(g.a * zap, g.kadry[i][0], g.kadry[i][1] * zap, Math.sin(el * Math.PI / 180))))).setName('mbZDrzewaKadry'), b = (a, t, n) => storage(a, t, a.count).toReadOnly().setName(n), mA = b(aA, 'vec4', 'mbZDrzewaA'), mB = b(aB, 'vec4', 'mbZDrzewaB'), mL = b(aL, 'uint', 'mbZDrzewaL');
  const vU = varyingProperty('vec4', 'vZDrzU'), vS = varyingProperty('vec4', 'vZDrzS'), vT = varyingProperty('vec3', 'vZDrzT'), vD = varyingProperty('vec3', 'vZDrzD'), vR = varyingProperty('vec3', 'vZDrzR'), vW = varyingProperty('vec3', 'vZDrzW');
  // drzewo z modelem z bliska (los powiększony o 2, `zielen.js`) oddaje mu piksele w pasie progu tym samym szumem, którym model się zaczyna
  const vB = blisko ? varyingProperty('float', 'vZDrzB') : null, progB = blisko ? blisko.prog.mul(progi) : null;
  const prog = uniform(.06).setName('mbZDrzewaProg').onRenderUpdate(({ renderer }) => ((renderer?.getRenderTarget?.()?.samples ?? 4) > 1 ? .06 : .45));
  mat.positionNode = Fn(() => {
    const nr = uint(0).toVar(), A = vec4(0).toVar(), B = vec4(0).toVar(); nr.assign(mL.element(instanceIndex)); A.assign(mA.element(nr)); B.assign(mB.element(nr)); const zModelem = float(0).toVar(); if (blisko) { zModelem.assign(step(1.5, B.w)); B.w.subAssign(zModelem.mul(2)); vB.assign(1); }
    const wynik = z3(A.xyz), ku0 = z3(W.oko.sub(A.xyz)), odl = z1(max(length(ku0), .1)), kon = z1(clamp(A.w.mul(Zs.naMetr), Zs.od, Zs.do).mul(progi).mul(B.w.mul(.3).add(.7))), rosnie = z1(gladkoSpada(kon, odl)), h = z1(A.w.mul(rosnie)), sz = z1(B.x.mul(rosnie));
    if (blisko) { vB.assign(mix(float(1), smoothstep(progB.mul(1 - blisko.pas), progB.mul(1 + blisko.pas), max(odl.sub(blisko.r), 0)), zModelem)); rosnie.mulAssign(step(.0001, vB)); }
    If(rosnie.greaterThan(.02), () => {
      const ku = z3(ku0.sub(vec3(0, 0, h.mul(.5)))), d = z3(normalize(ku)), prawo = z3(normalize(vec3(d.y.negate(), d.x, 0).add(vec3(1e-5, 0, 0)))), gora = z3(cross(d, prawo)), el = z1(float(Math.PI / 2).sub(acos(clamp(d.z, 0, 1))).mul(180 / Math.PI)), gat = z1(floor(B.y));
      const ie = z1(clamp(floor(select(el.lessThan(30), el.div(30), el.sub(30).div(35).add(1)).add(.5).add(B.w.sub(.5).mul(.5))), 0, 2)), strona = z1(fract(atan(d.y, d.x).div(2 * Math.PI).sub(fract(B.y)).add(2)).mul(O.strony)), kadr = vec4(0).toVar(); kadr.assign(kadry.element(int(gat.mul(O.wysokosci.length).add(ie).add(.5))));
      const r = z1(float(vertexIndex.mod(uint(6)))), cx = z1(step(.5, r).mul(step(r, 2.5)).add(step(3.5, r).mul(step(r, 4.5))).mul(2).sub(1)), cy = z1(step(1.5, r).mul(step(r, 2.5)).add(step(3.5, r)).mul(2).sub(1)), pion = mix(h, sz, kadr.w);
      wynik.assign(A.xyz.add(d.mul(min(h, sz).mul(.16))).add(prawo.mul(cx.mul(kadr.x).mul(sz))).add(gora.mul(kadr.y.add(cy.mul(kadr.z)).mul(pion))));
      const kol = mod(gat, O.kolumny), wiersz = floor(gat.div(O.kolumny)).mul(O.wysokosci.length).add(ie), k0 = z1(floor(strona));
      vU.assign(vec4(mix(Z / K, 1 - Z / K, cx.mul(.5).add(.5)), mix(1 - Z / K, Z / K, cy.mul(.5).add(.5)), wiersz, smoothstep(.22, .78, strona.sub(k0)))); vS.assign(vec4(kol.mul(O.strony).add(mod(k0, O.strony)), kol.mul(O.strony).add(mod(k0.add(1), O.strony)), z1(cien(A.xyz.add(vec3(0, 0, h.mul(cy.mul(.25).add(.70)))), vec3(0, 0, 1))), cy.mul(.5).add(.5)));
      vT.assign(vec3(floor(B.z.div(65536)), mod(floor(B.z.div(256)), 256), mod(B.z, 256)).div(127.5)); vD.assign(d); vR.assign(wynik.sub(W.oko)); vW.assign(vec3(widocznoscSlonca3D(doSceny(W, wynik.sub(W.oko)))));
    });
    return wynik;
  })();
  mat.colorNode = Fn(() => {
    if (blisko) Discard(fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189)).greaterThanEqual(vB));
    const siatka = vec2(1 / kolumn, 1 / wiersze), u0 = z2(vec2(vS.x.add(vU.x), vU.z.add(vU.y)).mul(siatka)), u1 = z2(vec2(vS.y.add(vU.x), vU.z.add(vU.y)).mul(siatka)), w = vU.w, tB = texture(D.barwa, vec2(0)), tK = texture(D.ksztalt, vec2(0)), pr = (t, u) => t.sample(u).bias(WYGLAD_DRZEW.ostrosc), c0 = vec4(0).toVar(), c1 = vec4(0).toVar(), n0 = vec2(0).toVar(), n1 = vec2(0).toVar(); c0.assign(pr(tB, u0)); c1.assign(pr(tB, u1)); n0.assign(pr(tK, u0).rg); n1.assign(pr(tK, u1).rg);
    const a = z1(mix(c0.a, c1.a, w)), alfa = z1(clamp(a.sub(.5).div(max(fwidth(a), .34)).add(.5), 0, 1)); Discard(alfa.lessThan(prog));
    const q = z1(w.mul(c1.a.add(.01)).div(mix(c0.a, c1.a, w).add(.01))), barwa = z3(pow(mix(c0.rgb, c1.rgb, q), vec3(2.2)).mul(vT)), xy = z2(mix(n0, n1, q).mul(2).sub(1)), d = z3(normalize(vD)), prawo = z3(normalize(vec3(d.y.negate(), d.x, 0).add(vec3(1e-5, 0, 0)))), gora = z3(cross(d, prawo)), N = z3(normalize(prawo.mul(xy.x).add(gora.mul(xy.y)).add(d.mul(sqrt(max(float(1).sub(dot(xy, xy)), .02))))));
    const wid = z3(clamp(vW, 0, 1)), dzien = z1(clamp(float(luminancjaWidocznosci(wid)), 0, 1)), noc = z1(max(dzien.oneMinus(), W.noc)), S1 = z1(mix(WYGLAD_DRZEW.wCieniu, 1, vS.z)), NS = z3(doSceny(W, N)), relS = z3(doSceny(W, vR)), nl = z1(max(dot(NS, vec3(slonce)).add(.18).div(1.18), 0)), gN = N.z.mul(.5).add(.5);
    // obrazek ma już w sobie cień środka korony, dlatego światło jest mocniejsze niż na murze (miary `WYGLAD_DRZEW`)
    const E = z3(wid.mul(S1).mul(vec3(1, .965, .905)).mul(nl.mul(WYGLAD.slonce * 2.7).add(max(dot(d, W.slonce).negate(), 0).mul(.55)))); E.addAssign(vec3(...WYGLAD.niebo).mul(zostawZrodla(ZE_ZRODEL.niebo)).mul(gN.mul(.75).add(.25)).mul(dzien).add(vec3(...WYGLAD.nocNieba).mul(zostawZrodla(ZE_ZRODEL.nocNieba))).mul(1.9)); E.addAssign(swiatloPlanety(relS, NS).mul(zostawZrodla(ZE_ZRODEL.planeta)));
    // nocą korony łapią od dołu ciepłe światło tarasów i lamp
    E.addAssign(vec3(1, .64, .32).mul(noc).mul(vS.w.oneMinus().mul(.34).add(.07))); E.mulAssign(mix(float(.5), 1, vS.w)); E.addAssign(wspolne.walka(NS, relS));
    return vec4(max(barwa.mul(E), vec3(0)), alfa);
  })();
  return mat;
}
const gladkoSpada = (kon, odl) => smoothstep(kon.mul(.84), kon, odl).oneMinus();

/** `blisko` = { prog (uniform), pas, r }: drzewa z modelem z bliska. → { siatka, przebuduj(oko, widok, skala) → ile drzew widać, stan, dispose } albo null, gdy modele nie mają drzew. */
export async function utworzDrzewaModeli({ drzewa, W, slonce, progi, blisko = null, zasieg: Zs = ZASIEG_DRZEW, nazwa = 'zestaw:drzewa', najwiecej = NAJ_DRZEW }) {
  if (!drzewa.n) return null; const D = await obrazkiDrzew(), S = spakujDrzewa(drzewa, D.opis.gatunki, Zs), lista = new Uint32Array(najwiecej), aA = new THREE.StorageBufferAttribute(S.a, 4), aB = new THREE.StorageBufferAttribute(S.b, 4), aL = new THREE.StorageBufferAttribute(lista, 1), g = new THREE.InstancedBufferGeometry(), G = S.grupy, kol = new Float64Array(G.length), widac = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3)); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); const mat = material({ W, D, aA, aB, aL, slonce, progi, blisko, Zs }), m = new THREE.Mesh(g, mat); m.name = 'RingStocznia:B:' + nazwa; m.renderOrder = .8; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false;
  const stan = { drzewa: S.n, widac: 0, brak: 0 };
  function przebuduj(oko, widok, skala) {
    const f = widok.przod, t = Math.tan(widok.fov * Math.PI / 360) * Math.sqrt(1 + widok.aspect * widok.aspect), tg = Math.tan(Math.min(1.5, Math.atan(t) + .08)), sek = Math.sqrt(1 + tg * tg); let n = 0; widac.length = 0; stan.brak = 0;
    for (let i = 0; i < G.length; i++) { const q = G[i], dx = q.x - oko.x, dy = q.y - oko.y, dz = q.z - oko.z, r = q.r + 60, k = dx * f[0] + dy * f[1] + dz * f[2]; if (k < -r) continue; const d2 = dx * dx + dy * dy + dz * dz, z = q.zasieg * skala + r; if (d2 > z * z || Math.sqrt(Math.max(0, d2 - k * k)) - r * sek > Math.max(0, k) * tg) continue; kol[i] = d2; widac.push(i); }
    if (widac.length > 1) widac.sort((x, y) => kol[x] - kol[y]);      // od najbliższych: gdy spis się przepełni, wypadają najdalsze
    for (let j = 0; j < widac.length; j++) { const q = G[widac[j]].nr; if (n + q.length > najwiecej) { stan.brak += q.length; continue; } lista.set(q, n); n += q.length; }
    if (n) zbierzZakres(aL, 0, n); g.instanceCount = Math.max(1, n); stan.widac = n; return n;
  }
  return { siatka: m, przebuduj, stan, lista, dane: S, dispose() { g.dispose(); mat.dispose(); } };
}
