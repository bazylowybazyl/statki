// PALMA NOVA: ŚLADY ŁODZI. Długi, wygięty kilwater za każdą płynącą łodzią i żaglówką zestawu: spieniony środek, który się rozpływa, i dwa ramiona
// fali. Krótki kilwater przy samej rufie ma model łodzi (`lodzie/zestaw.py`); z kilku kilometrów nie było go widać, a to on daje lagunie życie.
//
// Tor liczy wierzchołek z tych samych liczb co łódź (`zestawListy.js: ruch`), więc ślad nigdy się od niej nie odkleja i procesor niczego nie zapisuje.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, cos, dFdx, dFdy, float, length, max, min, mix, renderGroup, select, sin, smoothstep, step, texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { cienMiasta } from './cienMiastaB.js';
import { doSceny, wzgledemOka } from './ramaB.js';
import { dzienZ, natezenie, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';
import { RUCH } from './zestawListy.js';

/** Długość śladu [s płynięcia, najwięcej m], pół szerokości na początku i na końcu wobec pół szerokości łodzi, zasięg [m]. */
export const SLAD = Object.freeze({ sekund: 46, najdluzej: 620, szer: [.9, 2.6], zasieg: 9000, kol: 7, wier: 25 });

/** Płynące łodzie zestawu: 8 liczb na sztukę — miejsce w ramie (x, y, z), kąt, promień ze znakiem, prędkość kątowa, faza, pół szerokości łodzi. */
export function plynaceLodzie(zestaw) {
  const w = [], E = zestaw?.egzemplarze; if (!E) return new Float32Array(0);
  for (let i = 0; i < E.n; i++) { if (E.ruch[i] !== RUCH.rejs) continue; const o = i * 16, D = E.dane, m = zestaw.modele[E.model[i]], b = m.poziomy[0].pudlo; w.push(D[o], D[o + 1], D[o + 2], 2 * Math.atan2(D[o + 6], D[o + 7]), D[o + 12], D[o + 13], D[o + 14], (b[4] - b[1]) / 2 * D[o + 9]); }
  return Float32Array.from(w);
}

export function utworzSlady({ zestaw, W, T }) {
  const L = plynaceLodzie(zestaw), n = Math.max(1, L.length / 8), A = new Float32Array(n * 4), B = new Float32Array(n * 4); for (let i = 0; i < L.length / 8; i++) { A.set(L.subarray(i * 8, i * 8 + 4), i * 4); B.set(L.subarray(i * 8 + 4, i * 8 + 8), i * 4); }
  const { kol, wier } = SLAD, p = [], ix = []; for (let j = 0; j < wier; j++) for (let i = 0; i < kol; i++) p.push(2 * i / (kol - 1) - 1, (j / (wier - 1)) ** 1.35, 0); for (let j = 0; j < wier - 1; j++) for (let i = 0; i < kol - 1; i++) { const a = j * kol + i; ix.push(a, a + 1, a + kol + 1, a, a + kol + 1, a + kol); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p), 3)); g.setIndex(ix); g.setAttribute('slA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('slB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mat = new THREE.MeshBasicNodeMaterial(), czas = uniform(0).setName('mbSladCzas').setGroup(renderGroup), piksel = uniform(.001).setName('mbSladPiksel').setGroup(renderGroup), cien = cienMiasta(W), vA = varyingProperty('vec4', 'vSladA'), vB = varyingProperty('vec4', 'vSladB'), vS = varyingProperty('vec3', 'vSladS'); Object.assign(mat, { name: 'Palma Nova / ślady łodzi', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  mat.positionNode = Fn(() => {
    const q = attribute('position', 'vec3'), a = attribute('slA', 'vec4'), b = attribute('slB', 'vec4'), R = z1(abs(b.x)), zn = z1(select(b.x.greaterThan(0), float(1), float(-1))), dl = z1(min(abs(b.y).mul(R).mul(SLAD.sekund), SLAD.najdluzej)), dal = z1(q.y.mul(dl)), f = z1(b.y.mul(czas).add(b.z).sub(dal.div(max(R, 1)).mul(select(b.y.greaterThan(0), float(1), float(-1)))));
    const szer = z1(b.w.mul(mix(float(SLAD.szer[0]), SLAD.szer[1], q.y.pow(.7))).add(q.y.mul(7))), ck = cos(a.w), sk = sin(a.w), h = f.mul(zn), srod = z2(vec2(R.mul(sin(f)), b.x.mul(float(1).sub(cos(f)))));
    const naRamie = (x, y) => vec3(x.mul(ck).sub(y.mul(sk)).add(a.x), x.mul(sk).add(y.mul(ck)).add(a.y), a.z.add(.34)), S = z3(naRamie(srod.x, srod.y)), odl = z1(max(length(S.sub(W.oko)), 1)), szerP = z1(max(szer, odl.mul(piksel).mul(1.1))), y = z1(q.x.mul(szerP));
    const wynik = z3(naRamie(srod.x.sub(y.mul(sin(h))), srod.y.add(y.mul(cos(h))))), jest = z1(step(1, R).mul(smoothstep(SLAD.zasieg, SLAD.zasieg * .8, odl)));
    vA.assign(vec4(q.x, q.y, dal, jest.mul(szer.div(szerP).pow(.6)))); vB.assign(vec4(wynik.sub(W.oko), b.w)); vS.assign(widocznosc(wzgledemOka(W, wynik)));
    return mix(a.xyz, wynik.add(W.oko.sub(wynik).div(odl).mul(min(odl.mul(.0012).add(.2), odl.mul(.2)))), step(.001, jest));
  })();
  mat.colorNode = Fn(() => {
    const rel = z3(vB.xyz), P = z3(rel.add(W.oko)), m = z2(vec2(P.x, P.y)), mx = vec2(0).toVar(), my = vec2(0).toVar(); mx.assign(dFdx(m)); my.assign(dFdy(m)); const u = z1(abs(vA.x)), s = z1(vA.y), wid = z3(clamp(vS, 0, 1)), dzien = z1(dzienZ(wid)), noc = z1(max(dzien.oneMinus(), W.noc)), sz = texture(T.szum, vec2(0)), N = vec3(0, 0, 1);
    const pr = (o) => sz.sample(m.div(o)).grad(mx.div(o), my.div(o)), drobne = z1(pr(21).z.sub(.5).mul(6).add(pr(64).x.sub(.5).mul(5)));
    // spieniony środek zwęża się w strzępy, a dwa ramiona fali rozchodzą się i bledną
    const srodek = z1(smoothstep(mix(float(.62), .30, s), .05, u).mul(clamp(float(.86).sub(s.mul(.75)).add(drobne.mul(.34)), 0, 1)).mul(s.oneMinus().pow(1.1))), ramie = z1(smoothstep(.17, .0, abs(u.sub(mix(float(.45), .86, s.pow(.5))))).mul(clamp(float(.55).add(drobne.mul(.22)), 0, 1)).mul(s.oneMinus().pow(1.7))), poczatek = smoothstep(.0, .03, s);
    const a = z1(clamp(srodek.mul(.80).add(ramie.mul(.55)), 0, .85).mul(poczatek).mul(vA.w)), cienP = z1(cien(P, N)), E = z3(natezenie({ W, N, NS: N, relS: z3(doSceny(W, rel)), wid, dzien, cien: cienP, ao: float(1), planeta: false }));
    return vec4(max(vec3(.80, .90, .91).mul(E.mul(1.05).add(vec3(.03, .05, .055))).add(vec3(.10, .42, .44).mul(noc.mul(.75))), vec3(0)), a);
  })();
  mat.map = mat.alphaMap = null;
  const m = new THREE.Mesh(g, mat); m.name = 'RingStocznia:B:morze:ślady łodzi'; m.renderOrder = 1.7; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; const stan = { trojkaty: L.length ? n * ix.length / 3 : 0, rysunki: 0, lodzi: L.length / 8 };
  return { siatki: [m], stan, klatka(oko, t, widok) { czas.value = t % 86400; piksel.value = 2 * Math.tan(widok.fov * Math.PI / 360) / Math.max(400, widok.wiersze); m.visible = L.length > 0 && oko.z < 6000; stan.rysunki = m.visible ? 1 : 0; }, ukryj() { m.visible = false; stan.rysunki = 0; }, dispose() { g.dispose(); mat.dispose(); } };
}
