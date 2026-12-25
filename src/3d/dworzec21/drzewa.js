// DRZEWA DWORCA: te same obrazki szesnastu gatunków co na torze (`tor21-drzewa`), miejsca z `drzewa.bin` zestawu dworca. Jeden rysunek na
// wszystkie moduły przy oku: egzemplarz to moduł, wierzchołki czytają miejsca z bufora (sześć na drzewo). Z daleka korony są bryłami modelu.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, acos, atan, attribute, clamp, cos, cross, dot, float, floor, fract, fwidth, int, length, max, min, mix, mod, normalize, pow, select, sin, sqrt, step, storage, texture, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { sloncePunktu, swiatloPortu } from '../swiatloKanalu.js';
import { zeZrodel } from '../swiatloZrodel.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { swiatloPlanety } from '../tor21/materialToru.js';
import { wczytajDrzewa21 } from '../tor21/drzewaToru.js';
import { LUNA, slonceZMapy, smoothstep } from './material.js';

/** Obrazki gatunków z zestawu toru i miejsca dworca; null, gdy któregoś brakuje. */
/** Średnio tyle drzew ma moduł: do licznika trójkątów. */
export const drzewaZapas = 300;
export async function wczytajDrzewaDworca(miejsca) {
  if (!miejsca?.length) return null;
  const D = await wczytajDrzewa21({ czesci: { dworzec: { drzewa: 1 } } }); if (!D) return null;
  const n = miejsca.length / 8, a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a.set(miejsca.subarray(i * 8, i * 8 + 4), i * 4); b.set(miejsca.subarray(i * 8 + 4, i * 8 + 8), i * 4); }
  return { a, b, n, opis: D.opis, barwa: D.barwa, ksztalt: D.ksztalt };
}

/** Egzemplarz: dw0 jak u brył; dw1 = pierwsze drzewo, ile, warstwa cienia, zasięg [m]; dw2 jak u brył. */
export function materialDrzewDworca({ U, D, slonce, mapaCienia }) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), O = D.opis, K = O.komorka, Z = O.zapas - 1, wiersze = Math.ceil(O.gatunki.length / O.kolumny) * O.wysokosci.length, kolumn = O.kolumny * O.strony, sl = slonceZMapy(U, mapaCienia), wspolne = swiatloRingu();
  mat.name = 'Dworzec / drzewa'; mat.alphaToCoverage = true; mat.map = mat.alphaMap = null;
  const zap = (K - 2 * Z) / (K - 2 * O.zapas), kadry = uniformArray(O.gatunki.flatMap((g) => O.wysokosci.map((el, i) => new THREE.Vector4(g.a * zap, g.kadry[i][0], g.kadry[i][1] * zap, Math.sin(el * Math.PI / 180))))).setName('dwDrzewaKadry');
  const mA = storage(new THREE.StorageBufferAttribute(D.a, 4), 'vec4', D.n).toReadOnly().setName('dwDrzewaA'), mB = storage(new THREE.StorageBufferAttribute(D.b, 4), 'vec4', D.n).toReadOnly().setName('dwDrzewaB');
  const vU = varyingProperty('vec4', 'vDwDrU'), vS = varyingProperty('vec3', 'vDwDrS'), vT = varyingProperty('vec3', 'vDwDrT'), vD = varyingProperty('vec3', 'vDwDrD');
  const prog = uniform(.06).setName('dwDrzewaProg').onRenderUpdate(({ renderer }) => ((renderer?.getRenderTarget?.()?.samples ?? 4) > 1 ? .06 : .45));

  mat.positionNode = Fn(() => {
    const t0 = attribute('dw0', 'vec4'), t1 = attribute('dw1', 'vec4'), t2 = attribute('dw2', 'vec4'), nr = vertexIndex.div(uint(6)).toVar(), rog = float(vertexIndex.mod(uint(6))).toVar(), wynik = vec3(t0.xyz).toVar();
    If(float(nr).lessThan(t1.y), () => {
      const i = uint(t1.x.add(.5)).add(nr).toVar(), A = vec4(0).toVar(), B = vec4(0).toVar(); A.assign(mA.element(i)); B.assign(mB.element(i));
      const h = A.w, c = cos(t0.w), s = sin(t0.w), P0 = vec3(0).toVar(); P0.assign(vec3(A.x.mul(c).sub(A.y.mul(s)), A.x.mul(s).add(A.y.mul(c)), A.z).add(t0.xyz));
      const ku = vec3(0).toVar(); ku.assign(U.oko.sub(P0).sub(vec3(0, 0, h.mul(.5)))); const odl = float(0).toVar(); odl.assign(length(ku));
      If(odl.lessThan(t1.w.mul(B.w.sub(.5).mul(.1).add(1))), () => {
        const d = vec3(0).toVar(), prawo = vec3(0).toVar(), gora = vec3(0).toVar(); d.assign(ku.div(odl)); prawo.assign(normalize(vec3(d.y.negate(), d.x, 0).add(vec3(1e-5, 0, 0)))); gora.assign(cross(d, prawo));
        const gat = float(0).toVar(), el = float(0).toVar(), ie = float(0).toVar(), strona = float(0).toVar(), kadr = vec4(0).toVar(); gat.assign(floor(B.y)); el.assign(float(Math.PI / 2).sub(acos(clamp(d.z, 0, 1))).mul(180 / Math.PI));
        ie.assign(clamp(floor(select(el.lessThan(30), el.div(30), el.sub(30).div(35).add(1)).add(.5).add(B.w.sub(.5).mul(.5))), 0, 2)); strona.assign(fract(atan(d.y, d.x).sub(t0.w).div(2 * Math.PI).sub(fract(B.y)).add(2)).mul(O.strony)); kadr.assign(kadry.element(int(gat.mul(O.wysokosci.length).add(ie).add(.5))));
        const cx = step(.5, rog).mul(step(rog, 2.5)).add(step(3.5, rog).mul(step(rog, 4.5))).mul(2).sub(1).toVar(), cy = step(1.5, rog).mul(step(rog, 2.5)).add(step(3.5, rog)).mul(2).sub(1).toVar(), sz = B.x, pion = float(0).toVar(); pion.assign(mix(h, sz, kadr.w));
        wynik.assign(P0.add(d.mul(min(h, sz).mul(.16))).add(prawo.mul(cx.mul(kadr.x).mul(sz))).add(gora.mul(kadr.y.add(cy.mul(kadr.z)).mul(pion))));
        const kol = mod(gat, O.kolumny), wiersz = floor(gat.div(O.kolumny)).mul(O.wysokosci.length).add(ie).toVar(), k0 = floor(strona).toVar(); vU.assign(vec4(mix(Z / K, 1 - Z / K, cx.mul(.5).add(.5)), mix(1 - Z / K, Z / K, cy.mul(.5).add(.5)), wiersz, smoothstep(.22, .78, strona.sub(k0))));
        // Słońce z mapy dworca: w koronie i w połowie pnia, nigdy zupełna ciemność
        const cl = cos(t2.w), m = vec3(A.x.mul(cl).add(t2.x), A.y.mul(cl).add(t2.y), A.z.add(t2.z).add(h.mul(select(cy.greaterThan(0), float(1), float(.55))))).toVar(), S = float(0).toVar(); S.assign(sl(t1.z, m, vec3(0, 0, 1))); S.assign(select(cy.greaterThan(0), mix(float(.24), 1, S), S.mul(.5).add(.5)));
        vS.assign(vec3(kol.mul(O.strony).add(mod(k0, O.strony)), kol.mul(O.strony).add(mod(k0.add(1), O.strony)), S)); vT.assign(vec3(floor(B.z.div(65536)), mod(floor(B.z.div(256)), 256), mod(B.z, 256)).div(127.5)); vD.assign(d);
      });
    });
    return wynik;
  })();

  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), siatka = vec2(1 / kolumn, 1 / wiersze), u0 = vec2(vS.x.add(vU.x), vU.z.add(vU.y)).mul(siatka).toVar(), u1 = vec2(vS.y.add(vU.x), vU.z.add(vU.y)).mul(siatka).toVar(), w = vU.w, tB = texture(D.barwa, vec2(0)), tK = texture(D.ksztalt, vec2(0)), pr = (t, u) => t.sample(u).bias(-.7);
    const c0 = vec4(0).toVar(), c1 = vec4(0).toVar(), n0 = vec2(0).toVar(), n1 = vec2(0).toVar(); c0.assign(pr(tB, u0)); c1.assign(pr(tB, u1)); n0.assign(pr(tK, u0).rg); n1.assign(pr(tK, u1).rg);
    const a = float(0).toVar(), alfa = float(0).toVar(); a.assign(mix(c0.a, c1.a, w)); alfa.assign(clamp(a.sub(.5).div(max(fwidth(a), .34)).add(.5), 0, 1)); Discard(alfa.lessThan(prog));
    const q = w.mul(c1.a.add(.01)).div(mix(c0.a, c1.a, w).add(.01)).toVar(), barwa = pow(mix(c0.rgb, c1.rgb, q), vec3(2.2)).mul(vT), xy = mix(n0, n1, q).mul(2).sub(1).toVar(), d = normalize(vD).toVar(), prawo = normalize(vec3(d.y.negate(), d.x, 0)).toVar(), gora = cross(d, prawo).toVar(), N = normalize(prawo.mul(xy.x).add(gora.mul(xy.y)).add(d.mul(sqrt(max(float(1).sub(dot(xy, xy)), .02))))).toVar();
    const L = vec3(slonce).toVar(), punkt = sloncePunktu(N, { wlasny: true }), nl = max(dot(N, L).add(.18).div(1.18), 0), E = vec3(swiatloPortu(N, L, 1.5, N.z.mul(.4).add(1.1), true, { wlasny: vS.z, punkt })).mul(1.9).toVar();
    const wSloncu = vS.z.mul(zeZrodel(1, punkt.lum));      // mapa dworca nie zna cienia planety
    E.addAssign(vec3(nl.mul(wSloncu).mul(.12)).add(vec3(...LUNA).mul(.055)).add(swiatloPlanety(P, N).mul(zeZrodel(1, 0))).add(max(dot(d, L).negate(), 0).mul(wSloncu).mul(.35)).mul(dot(E, vec3(.33)).mul(2).clamp(.15, 1))); E.addAssign(wspolne.walka(N, P));
    return vec4(max(barwa.mul(E), vec3(0)), alfa);
  })();
  return mat;
}
