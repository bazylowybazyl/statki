// PALMA NOVA: ŚWIATŁA, SILNIKI, SMUGI, ŚLAD NA WODZIE I CIEŃ STATKÓW. Same kadłuby rysuje zestaw miasta (`ruchome.js`), ta część bierze z niego gotowe
// miejsca i dokłada to, po czym widać ruch z kilku kilometrów. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Park w ruchu i statki”.
//
//   const r = await wczytajRuch({ uklad, slonce, ctx, W });   grupa.add(...r.siatki);   r.klatka(oko, czas, widok);
//
// Dwa rysunki na wszystko. „Światła”: lampa (krążek ku oku) i smuga (odcinek ku oku) mają ten sam rekord z 16 liczb. „Ślady”: pasy po 28 punktów na
// wodzie; kilwater idzie prawdziwym torem statku sprzed chwili, a wodowanie i start zostawiają rozchodzące się kręgi. Co jest poza kadrem, nie trafia na listę.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, cross, exp, float, floor, fract, instanceIndex, length, max, min, mix, normalize, renderGroup, smoothstep, step, storage, uint, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { utworzRameToru } from '../../game/miastoB/kolejka.js';
import { POZA, pozaDoTablicy, STATKI } from '../../game/miastoB/ruch.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { cienMiasta } from './cienMiastaB.js';
import { doSceny, wzgledemOka } from './ramaB.js';
import { dzienZ, los2, natezenie, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';
import { CIENIE, ileCieni, ustawCienStatku } from './ruchomeCien.js';

const NAZWA = 'RingStocznia:B:ruch:', NA_LAMPE = 16, PUNKTOW = 28, NAJ_SWIATEL = 2600, NAJ_SLADOW = 40, u1 = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
const CZERWONE = [1, .10, .05], ZIELONE = [.10, 1, .32], BIALE = [1, .94, .82], STRUGA = [.42, .74, 1], CIEPLE = [1, .72, .40], KORAL = [1, .30, .12];

/**
 * Lampy i dysze w osiach modelu (X dziób, Y lewa burta, Z góra): [x, y, z, promień, barwa, moc, rytm]. Rytm: 0 — świeci stale, 1 — para błysków co 1,6 s, 2 — jeden krótki
 * błysk co 2,2 s, 3 — moc silnika, 4 — żar na postoju, ten sam w dzień i w nocy. `smuga` — [długość w sekundach lotu, najwięcej m, odcinków, pół szerokości, moc]; `zasieg` — dokąd rysować [m].
 */
export const OPRAWY = Object.freeze({
  liniowiec: { zasieg: 60000, smuga: [3.2, 260, 3, 7.5, .85], z: [[-318, 22, 18, 13, STRUGA, 1.15, 3], [-318, 22, -18, 13, STRUGA, 1.15, 3], [-318, -22, 18, 13, STRUGA, 1.15, 3], [-318, -22, -18, 13, STRUGA, 1.15, 3]],
    lampy: [[142, 53.5, 13, 2.6, CZERWONE, 1.5, 1], [142, -53.5, 13, 2.6, ZIELONE, 1.5, 1], [-237, 53.5, 0, 2.4, CZERWONE, 1.3, 1], [-237, -53.5, 0, 2.4, ZIELONE, 1.3, 1], [186.4, -3.6, 132, 2.6, BIALE, 1.8, 2], [313, 0, -10, 3.6, BIALE, 1.7, 0], [40, 0, 66, 2, CIEPLE, .8, 0], [-60, 0, 66, 2, CIEPLE, .8, 0]] },
  jacht: { zasieg: 40000, smuga: [5.5, 420, 5, 6, 1.35], z: [[-214, 55, -2, 12, STRUGA, 1.25, 3], [-214, -55, -2, 12, STRUGA, 1.25, 3], [-214, 0, 0, 10, STRUGA, 1.25, 3]],
    lampy: [[-124.8, 88, -6, 1.9, CZERWONE, 1.5, 1], [-124.8, -88, -6, 1.9, ZIELONE, 1.5, 1], [96, 43, 2, 1.5, CZERWONE, 1.1, 1], [96, -43, 2, 1.5, ZIELONE, 1.1, 1], [-50, 0, 59.5, 1.9, BIALE, 1.7, 2], [219, 0, -5, 2.4, BIALE, 1.5, 0]] },
  prom: { zasieg: 22000, smuga: [6, 380, 5, 3.1, 2.6], z: [[-47.5, 14.4, 0, 3.7, STRUGA, 1.6, 3], [-47.5, -13.6, 0, 3.7, STRUGA, 1.6, 3]],
    lampy: [[-45.8, 19.2, 0, .85, CZERWONE, 1.4, 1], [-39.1, -18, 0, .85, ZIELONE, 1.4, 1], [30.8, .4, 12.6, .8, BIALE, 1.6, 2], [47.4, 0, -10, 1.3, BIALE, 1.6, 0]] },
  taksowka: { zasieg: 9000, smuga: [2.6, 110, 2, .9, 1.15], z: [[-8.4, 0, .65, .8, KORAL, 1.2, 3]], lampy: [[4.35, 5.75, .25, .30, CZERWONE, 1.2, 1], [4.35, -5.75, .25, .30, ZIELONE, 1.2, 1], [8.1, 0, -.4, .45, BIALE, 1.5, 0]] },
  motorowka: { zasieg: 6000, smuga: null, z: [], lampy: [[0, 0, 21, .5, BIALE, 1.2, 0], [30, 3.5, 5, .35, CZERWONE, 1, 0], [30, -3.5, 5, .35, ZIELONE, 1, 0]] }
});
/** Drobne lampy wzdłuż burt jachtu (do 7 km od oka): ciepłe na relingu, co trzecia chłodna. */
const BURTY = [[-182, 72, 12], [-140, 85, 13], [-92, 85, 14], [-46, 77, 14], [2, 57, 12], [48, 52, 10], [96, 46, 8], [140, 36, 6], [178, 22, 4]].flatMap(([x, y, z], i) => [[x, y, z, .85, i % 3 === 1 ? [.35, .8, 1] : CIEPLE, .7, 0], [x, -y, z, .85, i % 3 === 1 ? [.35, .8, 1] : CIEPLE, .7, 0]]);
OPRAWY.jacht.lampy.push(...BURTY);
/** Gala na liniowcu (do 7 km od oka): ciepłe lampy na krawędziach dachów obu bloków kabin i sznur od dziobu przez maszt i kalenicę do rufy, co trzecia koralowa albo turkusowa. */
const GALA = [], KORALOWA = [1, .36, .20], TURKUS = [.25, .9, 1];
for (const [a, b] of [[-104, -26], [36, 104]]) for (let i = 0; i <= 8; i++) for (const y of [-46.5, 46.5]) GALA.push([a + (b - a) * i / 8, y, 35.5, .95, CIEPLE, .95, 0]);
for (const [[x0, y0, z0], [x1, y1, z1], ile, zwis] of [[[313, 0, 3], [186.4, -3.6, 131], 13, 9], [[186.4, -3.6, 131], [100, 0, 66], 8, 7], [[100, 0, 66], [-224, 0, 60], 20, 0]]) for (let i = 1; i <= ile; i++) { const f = i / ile; GALA.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f - zwis * 4 * f * (1 - f), .95, [CIEPLE, KORALOWA, CIEPLE, TURKUS][i % 4], .95, 0]); }
OPRAWY.liniowiec.lampy.push(...GALA);
/** Żar dysz na postoju, jak w projekcie: ciemniejszy i bardziej niebieski od strugi. `ZAR_POSTOJU` — najmniejsza moc dysz jachtu, który stoi albo dopływa. */
const ZAR = [.10, .42, 1], ZAR_POSTOJU = .30;
/** Jacht na stałym stanowisku mariny: światła postojowe, lampy wzdłuż pokładu i żar w dyszach. */
const POSTOJOWE = [...BURTY, [-50, 0, 59.5, 1.9, BIALE, 1.1, 0], [-124.8, 88, -6, 1.6, CZERWONE, .8, 0], [-124.8, -88, -6, 1.6, ZIELONE, .8, 0], [205, 0, 1, 1.4, CIEPLE, .9, 0], ...OPRAWY.jacht.z.map((l) => [l[0], l[1], l[2], l[3] * .92, ZAR, .40, 4])];

// ── Materiały ──
function materialSwiatel(U, W) {
  const mat = new THREE.MeshBasicNodeMaterial(), vU = varyingProperty('vec4', 'vRuU'), vC = varyingProperty('vec4', 'vRuC'); mat.name = 'Palma Nova / światła statków';
  mat.positionNode = Fn(() => {
    const q = attribute('position', 'vec3'), a = attribute('ruA', 'vec4'), b = attribute('ruB', 'vec4'), c = attribute('ruC', 'vec4'), d = attribute('ruD', 'vec4'), smuga = z1(step(.5, c.w)), u = z1(q.x.mul(.5).add(.5));
    const S = z3(mix(a.xyz, mix(a.xyz, b.xyz, u), smuga)), ku = z3(W.oko.sub(S)), odl = z1(max(length(ku), 1)), D = z3(ku.div(odl)), naj = z1(odl.mul(U.piksel).mul(mix(float(1.35), .85, smuga)));
    // mniejsza niż parę pikseli nie maleje dalej, tylko blednie wolniej, niż ubywa jej pola: sznur promów widać z drugiego końca laguny
    const w0 = z1(mix(a.w, mix(a.w, b.w, u), smuga)), w = z1(max(w0, naj)), blednie = z1(clamp(w0.div(w), 0, 1).pow(mix(float(.75), .85, smuga)));
    const os = z3(normalize(b.xyz.sub(a.xyz).add(vec3(1e-4, 0, 0)))), bokS = z3(normalize(cross(os, D).add(vec3(0, 0, 1e-5)))), prawo = z3(normalize(cross(vec3(0, 0, 1), D).add(vec3(1e-5, 0, 0)))), gora = z3(cross(D, prawo)), krok = mix(float(5), 2.2, smuga);
    vU.assign(vec4(q.xy, smuga, mix(d.x, d.y, u))); vC.assign(vec4(c.rgb, d.z.mul(blednie)));
    const lampa = prawo.mul(q.x).add(gora.mul(q.y)).mul(w.mul(krok)), pas = bokS.mul(q.y.mul(w).mul(krok));
    return S.add(mix(lampa, pas, smuga)).add(D.mul(min(mix(w0.mul(1.6), float(0), smuga), odl.mul(.2))));      // lampa wychodzi przed burtę
  })();
  mat.colorNode = Fn(() => {
    const p = vU.xy, l = z1(length(p).mul(5)), jadro = z1(exp(l.mul(l).mul(-1.3))), aura = z1(float(.085).div(l.mul(l).mul(.5).add(1)).mul(smoothstep(5, 1.5, l))), v = z1(abs(p.y).mul(2.2)), pas = z1(exp(v.mul(v).mul(-2.4)).add(exp(v.mul(v).mul(-16)).mul(.9)).mul(smoothstep(2.2, 1.6, v)));
    const lampa = vC.rgb.mul(jadro.add(aura).mul(1.6)).add(vec3(jadro.mul(jadro).mul(.9))), smuga = vC.rgb.mul(pas).add(vec3(exp(v.mul(v).mul(-16)).mul(.35))).mul(vU.w);
    return vec4(max(mix(lampa, smuga, vU.z).mul(vC.w), vec3(0)), 1);
  })();
  // dokłada światło, alfy celu nie rusza (znaczniki Słońca, reguła `slonce-gry`)
  Object.assign(mat, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, premultipliedAlpha: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false, map: null, alphaMap: null });
  return mat;
}

/** Piana i fala na wodzie. Punkt pasa: miejsce i pół szerokości, potem kierunek w bok, droga wzdłuż śladu 0…1 i siła (ujemna — krąg, a nie kilwater). */
function materialSladow(U, W, punkty) {
  const mat = new THREE.MeshBasicNodeMaterial(), cien = cienMiasta(W), P_ = storage(punkty, 'vec4', punkty.count).toReadOnly().setName('mbRuchSlady'), vA = varyingProperty('vec4', 'vRsA'), vB = varyingProperty('vec3', 'vRsB'), vS = varyingProperty('vec3', 'vRsS'); mat.name = 'Palma Nova / ślady statków';
  mat.positionNode = Fn(() => {
    const q = attribute('position', 'vec3'), i = instanceIndex.mul(uint(PUNKTOW)).add(uint(q.y.add(.5))).mul(uint(2)), a = vec4(0).toVar(), b = vec4(0).toVar(); a.assign(P_.element(i)); b.assign(P_.element(i.add(uint(1))));
    const odl = z1(max(length(a.xyz.sub(W.oko)), 1)), w = z1(max(a.w, odl.mul(U.piksel).mul(1.2))), y = z1(q.x.mul(w)), S = z3(vec3(a.x.add(b.x.mul(y)), a.y.add(b.y.mul(y)), a.z));
    vA.assign(vec4(q.x, b.z, abs(b.w).mul(a.w.div(w).pow(.7)), step(b.w, 0))); vB.assign(S.sub(W.oko)); vS.assign(widocznosc(wzgledemOka(W, S)));
    return S.add(W.oko.sub(S).div(odl).mul(min(odl.mul(.0014).add(.25), odl.mul(.2))));      // nad zmarszczkami lustra, bez migotania z daleka
  })();
  mat.colorNode = Fn(() => {
    const rel = z3(vB), P = z3(rel.add(W.oko)), m = z2(P.xy), u = z1(abs(vA.x)), s = z1(clamp(vA.y, 0, 1)), wid = z3(clamp(vS, 0, 1)), dzien = z1(dzienZ(wid)), noc = z1(max(dzien.oneMinus(), W.noc)), N = vec3(0, 0, 1), px = z1(max(length(rel).mul(U.piksel), .02));
    const szum = (o, v) => { const p = m.div(o).add(W.czas.mul(v)).toVar(), i = floor(p).toVar(), f = fract(p).toVar(), k = f.mul(f).mul(float(3).sub(f.mul(2))).toVar(); return mix(mix(mix(los2(i), los2(i.add(vec2(1, 0))), k.x), mix(los2(i.add(vec2(0, 1))), los2(i.add(1)), k.x), k.y), float(.5), smoothstep(o * .4, o * 1.1, px)); };
    const drobne = z1(szum(4.6, .05).mul(.55).add(szum(13, .02).mul(.45)).sub(.5));
    // kilwater: spieniony środek w strzępach i dwa ramiona fali; krąg: jasna grań, za nią strzępy
    const srodek = z1(smoothstep(mix(float(.74), .30, s), .06, u).mul(clamp(float(.98).sub(s.mul(.80)).add(drobne.mul(1.25)), 0, 1)).mul(s.oneMinus().pow(1.15))), ramie = z1(smoothstep(.16, .0, abs(u.sub(mix(float(.52), .88, s.pow(.5))))).mul(clamp(float(.62).add(drobne.mul(1.3)), 0, 1)).mul(s.oneMinus().pow(1.6)));
    const krag = z1(smoothstep(1, .15, u).mul(clamp(float(.42).add(drobne.mul(2.1)), 0, 1))), a = z1(clamp(mix(srodek.mul(.88).add(ramie.mul(.62)).mul(smoothstep(0, .02, s)), krag, vA.w).mul(vA.z), 0, .90)), cienP = z1(cien(P, N)), E = z3(natezenie({ W, N, NS: N, relS: z3(doSceny(W, rel)), wid, dzien, cien: cienP, ao: float(1), planeta: false }));
    return vec4(max(vec3(.80, .90, .91).mul(E.mul(1.06).add(vec3(.03, .05, .055))).add(vec3(.10, .42, .44).mul(noc.mul(.75))), vec3(0)), a);
  })();
  Object.assign(mat, { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }); mat.map = mat.alphaMap = null; return mat;
}

/** Długość śladu [s płynięcia, najwięcej m], pół szerokości na początku i na końcu wobec burty; kręgi: do jakiej wysokości stępki nad lustrem [m], zasięg, ile naraz. */
export const SLAD_STATKU = Object.freeze({ jacht: { sekund: 40, naj: 950, szer: [.52, 1.15], kreg: 130 }, motorowka: { sekund: 24, naj: 460, szer: [.9, 2.7], kreg: 0, moc: .72 }, prom: { sekund: 0, naj: 0, szer: [1, 1], kreg: 46 }, liniowiec: { sekund: 0, naj: 0, szer: [1, 1], kreg: 120 } });

export async function wczytajRuch({ uklad, ctx, W }) {
  const zestaw = ctx?.miastoB?.czesci?.find((c) => c.id === 'zestaw')?.O ?? ctx?.zestaw, R = zestaw?.ruchome; if (!R?.statki.length) return null;
  const statki = R.statki, S = R.pozy, U = { piksel: u1(.001, 'mbRuchPiksel') };
  // ── Światła ──
  const T = new Float32Array(NAJ_SWIATEL * NA_LAMPE), bT = new THREE.InstancedInterleavedBuffer(T, NA_LAMPE, 1), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  ['ruA', 'ruB', 'ruC', 'ruD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(bT, 4, i * 4))); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  // ── Ślady ──
  const Q = new Float32Array(NAJ_SLADOW * PUNKTOW * 8), bQ = new THREE.StorageBufferAttribute(Q, 4), h = new THREE.InstancedBufferGeometry(), KOL = 9, p = [], ix = []; for (let j = 0; j < PUNKTOW; j++) for (let i = 0; i < KOL; i++) p.push(i / (KOL - 1) * 2 - 1, j, 0); for (let j = 0; j < PUNKTOW - 1; j++) for (let i = 0; i < KOL - 1; i++) { const a = j * KOL + i; ix.push(a, a + 1, a + KOL + 1, a, a + KOL + 1, a + KOL); }
  h.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p), 3)); h.setIndex(ix); h.instanceCount = 1; h.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const siatka = (nazwa, geo, mat, kol) => { const m = new THREE.Mesh(geo, mat); m.name = NAZWA + nazwa; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = kol; return m; };
  const mat = { swiatla: materialSwiatel(U, W), slady: materialSladow(U, W, bQ) }, swiatla = siatka('światła', g, mat.swiatla, 2.5), slady = siatka('ślady', h, mat.slady, 1.72), siatki = [slady, swiatla], stan = { trojkaty: 0, rysunki: 0, instancje: 0, statkow: statki.length, swiatel: 0, sladow: 0, brak: 0 };

  // ── Stałe jachty mariny: miejsca lamp raz ──
  const E = zestaw.egzemplarze, stale = []; for (let i = 0; i < E.n; i++) { const m = zestaw.modele[E.model[i]]; if (!/^jacht_\d$/.test(m.id)) continue; const o = i * 16, D = E.dane, [qx, qy, qz, qw] = [D[o + 4], D[o + 5], D[o + 6], D[o + 7]]; for (const l of POSTOJOWE) { const [x, y, z] = l, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); stale.push({ x: D[o] + x + qw * tx + qy * tz - qz * ty, y: D[o + 1] + y + qw * ty + qz * tx - qx * tz, z: D[o + 2] + z + qw * tz + qx * ty - qy * tx, l }); } }
  // Liczby między funkcjami chodzą przez te tablice, nie przez argumenty: w V8 ułamek w argumencie albo polu jest nowym obiektem, a tu idzie ich kilka tysięcy na klatkę.
  const faza = Float64Array.from(statki, (_, i) => (i * .61803) % 1), q = new Float64Array(POZA.ILE), doRamy = utworzRameToru(uklad), C = new Float64Array(8), HW = uklad.dane.woda, zWody = uklad.rama(uklad.X0, 0, HW, { x: 0, y: 0, z: 0, kat: 0 }).z + .35;
  let n = 0, ns = 0;
  /** Błysk lampy do `C[0]`: `C[2]` — zegar, `C[3]` — faza statku, `C[4]` — moc napędu. */
  function blyskDo(rytm) {
    if (rytm === 0) C[0] = 1; else if (rytm === 3) C[0] = C[4];
    else if (rytm === 1) { const p = (C[2] / 1.6 + C[3]) % 1; C[0] = .10 + 1.5 * Math.max(0, 1 - Math.abs(p - .08) / .07, 1 - Math.abs(p - .27) / .07); }
    else C[0] = .05 + 2.4 * Math.max(0, 1 - Math.abs((C[2] / 2.2 + C[3]) % 1 - .06) / .05);
  }
  /** Lampa `l` z `OPRAWY` na statku o wierszu `s`; `C[0]` — moc. */
  function lampa(s, l) {
    if (n === NAJ_SWIATEL) { stan.brak++; return; } const o = n++ * NA_LAMPE, b = l[4], x = S[s] + S[s + 3] * l[0] + S[s + 6] * l[1] + S[s + 9] * l[2], y = S[s + 1] + S[s + 4] * l[0] + S[s + 7] * l[1] + S[s + 10] * l[2], z = S[s + 2] + S[s + 5] * l[0] + S[s + 8] * l[1] + S[s + 11] * l[2];
    T[o] = x; T[o + 1] = y; T[o + 2] = z; T[o + 3] = l[3]; T[o + 4] = x + 1; T[o + 5] = y; T[o + 6] = z; T[o + 7] = l[3]; T[o + 8] = b[0]; T[o + 9] = b[1]; T[o + 10] = b[2]; T[o + 11] = 0; T[o + 12] = T[o + 13] = 1; T[o + 14] = C[0]; T[o + 15] = 0;
  }
  /** Smuga: od dysz, dalej prawdziwym torem statku sprzed ułamków sekundy. `C[1]` — chwila w rozkładzie statku. */
  function smuga(st, s, op) {
    const M = op.smuga, ile = M[2], szer = M[3], v = S[s + 12], sila = Math.min(1, Math.max(0, (v / STATKI[st.rodzaj].v - .12) / .38)) * S[s + 13]; if (sila < .02) return; const t0 = Math.min(M[0], M[1] / Math.max(v, 1)), nz = op.z.length; if (n + ile * nz > NAJ_SWIATEL) { stan.brak += ile * nz; return; }
    const o0 = n; n += ile * nz;
    for (let k = 0; k <= ile; k++) {
      const f = (k / ile) ** 1.4, jasno = (1 - f) ** 1.25; q[0] = C[1] - f * t0; pozaDoTablicy(st.S, q); doRamy(q);
      for (let d = 0; d < nz; d++) {
        const l = op.z[d], x = q[0] + q[3] * l[0] - q[6] * l[1] + q[9] * l[2], y = q[1] + q[4] * l[0] - q[7] * l[1] + q[10] * l[2], w = q[2] + q[5] * l[0] - q[8] * l[1] + q[11] * l[2], pol = szer * (.35 + .65 * jasno);
        if (k < ile) { const o = (o0 + d * ile + k) * NA_LAMPE, b = l[4]; T[o] = x; T[o + 1] = y; T[o + 2] = w; T[o + 3] = pol; T[o + 8] = b[0]; T[o + 9] = b[1]; T[o + 10] = b[2]; T[o + 11] = 1; T[o + 12] = jasno; T[o + 14] = M[4] * sila; T[o + 15] = 0; }
        if (k > 0) { const o = (o0 + d * ile + k - 1) * NA_LAMPE; T[o + 4] = x; T[o + 5] = y; T[o + 6] = w; T[o + 7] = pol; T[o + 13] = jasno; }
      }
    }
  }
  /** Kilwater statku, który płynie: pas po jego torze, najświeższy punkt przy śródokręciu. */
  function kilwater(st, s, op) {
    const t = STATKI[st.rodzaj], v = S[s + 12], nad = S[s + 14] + t.pudlo[2] - HW; if (!op.sekund || nad > 4 || v < 1.2 || ns === NAJ_SLADOW) return; const dl = Math.min(op.sekund, op.naj / Math.max(v, 1)), k = ns++, sila = Math.min(1, v / (t.v * .16)) * (op.moc ?? 1); let ost = 1;
    for (let j = 0; j < PUNKTOW; j++) {
      const f = (j / (PUNKTOW - 1)) ** 1.25, o = (k * PUNKTOW + j) * 8; q[0] = C[1] - f * dl; pozaDoTablicy(st.S, q); if (q[2] + t.pudlo[2] - HW > 9) ost = Math.max(0, ost - .34); doRamy(q); const l = 1 / Math.sqrt(q[3] * q[3] + q[4] * q[4]), dx = q[3] * l, dy = q[4] * l, od = j ? 0 : t.pudlo[3] * .35;
      Q[o] = q[0] + dx * od; Q[o + 1] = q[1] + dy * od; Q[o + 2] = zWody; Q[o + 3] = t.pudlo[1] * (op.szer[0] + (op.szer[1] - op.szer[0]) * f ** .6); Q[o + 4] = -dy; Q[o + 5] = dx; Q[o + 6] = f; Q[o + 7] = Math.max(.001, sila * ost);
    }
  }
  /** Wodowanie i start: strumień spod kadłuba rozgania wodę w kręgi. `C[2]` — zegar. */
  function kregi(st, s, op) {
    const t = STATKI[st.rodzaj], nad = S[s + 14] + t.pudlo[2] - HW, ruszony = Math.min(1, S[s + 13] * 5), v = S[s + 12]; if (!op.kreg || nad > op.kreg || nad < -t.zanurzenie - 1 || ruszony < .05 || v > 12) return; const sila = (1 - Math.max(0, nad) / op.kreg) * ruszony * (1 - Math.max(0, v - 2) / 10), R0 = t.pudlo[1] * .9, dl = t.pudlo[3];
    for (let i = 0; i < 3 && ns < NAJ_SLADOW; i++) {
      const f = (C[2] / 4.2 + i / 3) % 1, k = ns++, r = R0 * (.6 + 1.5 * f), a = dl * (.80 + .42 * f), w = R0 * (.10 + .26 * f), m = Math.max(.001, sila * Math.sin(Math.PI * Math.min(1, f * 1.15 + .05)) * .9);
      for (let j = 0; j < PUNKTOW; j++) { const b = j / (PUNKTOW - 1) * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b), nx = cb / a, ny = sb / r, l = 1 / Math.sqrt(nx * nx + ny * ny), X = cb * a, Y = sb * r, dx = nx * l, dy = ny * l, o = (k * PUNKTOW + j) * 8; Q[o] = S[s] + S[s + 3] * X + S[s + 6] * Y; Q[o + 1] = S[s + 1] + S[s + 4] * X + S[s + 7] * Y; Q[o + 2] = zWody; Q[o + 3] = w; Q[o + 4] = S[s + 3] * dx + S[s + 6] * dy; Q[o + 5] = S[s + 4] * dx + S[s + 7] * dy; Q[o + 6] = .2; Q[o + 7] = -m; }
    }
  }

  // ── Cień i rozmycie: najważniejsze statki ──
  const waga = new Float64Array(CIENIE), kto = new Int32Array(CIENIE), M3 = new Float64Array(9); let rozmycie = null, zCieniem = 0;
  function cienie(oko) {
    let m = 0; for (let i = 0; i < statki.length; i++) { const r = statki[i].rodzaj; if (r === 'taksowka' || r === 'motorowka' || !S[i * 16 + 15]) continue; const s = i * 16, dx = S[s] - oko.x, dy = S[s + 1] - oko.y, dz = S[s + 2] - oko.z, w = STATKI[r].pudlo[3] / Math.sqrt(dx * dx + dy * dy + dz * dz + 1e4); if (w < .012 || (m === CIENIE && w <= waga[m - 1])) continue; let j = m < CIENIE ? m++ : m - 1; while (j > 0 && waga[j - 1] < w) { waga[j] = waga[j - 1]; kto[j] = kto[j - 1]; j--; } waga[j] = w; kto[j] = i; }
    for (let j = 0; j < m; j++) { const s = kto[j] * 16, t = STATKI[statki[kto[j]].rodzaj].pudlo, sr = (t[0] + t[3]) / 2, l = 1 / Math.max(1e-6, Math.sqrt(S[s + 3] ** 2 + S[s + 4] ** 2)); ustawCienStatku(j, S[s] + S[s + 3] * sr, S[s + 1] + S[s + 4] * sr, S[s + 2] + S[s + 5] * sr + (t[2] + t[4]) * .28, S[s + 3] * l, S[s + 4] * l, (t[3] - t[0]) / 2, t[1] * .80, (t[4] - t[2]) * .36); }
    ileCieni(m); zCieniem = m;
  }
  /** Pudła statków z własną prędkością dla rozmycia ruchu (`ctx.rozmycieRuchu.bryly`, scena, m/s). */
  function pudla(Rz) {
    if (!swiatla.parent || !swiatla.visible) return; const e = swiatla.parent.matrixWorld.elements;
    for (let j = 0; j < zCieniem; j++) { const s = kto[j] * 16, t = STATKI[statki[kto[j]].rodzaj].pudlo, v = S[s + 12]; if (v < 4 || waga[j] < .03) continue; for (let c = 0; c < 3; c++) for (let w = 0; w < 3; w++) M3[w * 3 + c] = e[w] * S[s + 3 + c * 3] + e[4 + w] * S[s + 4 + c * 3] + e[8 + w] * S[s + 5 + c * 3]; const x = S[s], y = S[s + 1], z = S[s + 2]; Rz.bryla(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], M3, t[3], t[1], Math.max(t[4], -t[2]), v * M3[0], v * M3[3], v * M3[6]); }
  }

  /** `oko` { x, y, z } w ramie miasta, `czas` [s] zegara klatki, `widok` { przod, fov, aspect, wiersze, gotowe, noc }. */
  function klatka(oko, czas, widok) {
    stan.rysunki = 0; if (!widok.gotowe) { swiatla.visible = slady.visible = false; ileCieni(0); return; }
    U.piksel.value = 2 * Math.tan(widok.fov * Math.PI / 360) / Math.max(400, widok.wiersze || 1080); n = ns = 0; stan.brak = 0;
    const f = widok.przod, tg = Math.tan(widok.fov * Math.PI / 360) * Math.sqrt(1 + widok.aspect * widok.aspect) * 1.02, sek = Math.sqrt(1 + tg * tg), dzien = 1 - (widok.noc || 0), jasno = .55 + .45 * (1 - dzien);
    C[2] = czas; const ox = oko.x, oy = oko.y, oz = oko.z, f0 = f[0], f1 = f[1], f2 = f[2];
    for (let i = 0; i < statki.length; i++) {
      const s = i * 16; if (!S[s + 15]) continue; const st = statki[i], op = OPRAWY[st.rodzaj], sl = SLAD_STATKU[st.rodzaj], dx = S[s] - ox, dy = S[s + 1] - oy, dz = S[s + 2] - oz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > op.zasieg * op.zasieg) continue;
      const r = 330 + Math.max(op.smuga ? op.smuga[1] : 0, sl ? sl.naj : 0), w = dx * f0 + dy * f1 + dz * f2; if (w < -r || Math.sqrt(Math.max(0, d2 - w * w)) - r * sek > Math.max(0, w) * tg) continue;
      const zanik = Math.min(1, (op.zasieg - Math.sqrt(d2)) / (op.zasieg * .2)), moc = S[s + 13]; C[1] = czas + st.faza; C[3] = faza[i]; C[4] = moc;
      for (let k = 0; k < op.lampy.length; k++) { const l = op.lampy[k]; if (d2 > 49e6 && l[3] < 1 && op.zasieg > 3e4) continue; blyskDo(l[6]); C[0] *= zanik * l[5] * jasno; if (C[0] > .02) lampa(s, l); }
      const zar = st.rodzaj === 'jacht' && moc < ZAR_POSTOJU ? ZAR_POSTOJU : moc; if (zar > .02) for (let k = 0; k < op.z.length; k++) { C[0] = op.z[k][5] * zar * zanik; lampa(s, op.z[k]); }
      if (op.smuga) smuga(st, s, op); if (sl && d2 < 196e6) { kilwater(st, s, sl); kregi(st, s, sl); }
    }
    for (let i = 0; i < stale.length; i++) {
      const p = stale[i], dx = p.x - ox, dy = p.y - oy, dz = p.z - oz, d2 = dx * dx + dy * dy + dz * dz, w = dx * f0 + dy * f1 + dz * f2; if (d2 > (p.l[3] < 1 ? 49e6 : 625e6) || w < 0 || Math.sqrt(Math.max(0, d2 - w * w)) > w * tg + 40 || n === NAJ_SWIATEL) continue;
      const o = n++ * NA_LAMPE, b = p.l[4]; T[o] = p.x; T[o + 1] = p.y; T[o + 2] = p.z; T[o + 3] = p.l[3]; T[o + 4] = p.x + 1; T[o + 5] = p.y; T[o + 6] = p.z; T[o + 7] = p.l[3]; T[o + 8] = b[0]; T[o + 9] = b[1]; T[o + 10] = b[2]; T[o + 11] = 0; T[o + 12] = T[o + 13] = 1; T[o + 14] = p.l[5] * (p.l[6] === 4 ? 1 : jasno) * Math.min(1, (25000 - Math.sqrt(d2)) / 5000); T[o + 15] = 0;
    }
    cienie(oko); swiatla.visible = n > 0; slady.visible = ns > 0; g.instanceCount = Math.max(1, n); h.instanceCount = Math.max(1, ns); if (n) zbierzZakres(bT, 0, n * NA_LAMPE); if (ns) zbierzZakres(bQ, 0, ns * PUNKTOW * 8);
    stan.swiatel = n; stan.sladow = ns; stan.instancje = n + ns; stan.trojkaty = n * 2 + ns * ix.length / 3; stan.rysunki = (n > 0 ? 1 : 0) + (ns > 0 ? 1 : 0); if (!rozmycie && ctx?.rozmycieRuchu?.bryly) { rozmycie = pudla; ctx.rozmycieRuchu.bryly.add(rozmycie); }
  }
  return { siatki, klatka, kroki: [], ekrany: [], stan, swiatla: T, slady: Q, bryly: pudla,
    dispose() { if (rozmycie) ctx.rozmycieRuchu.bryly.delete?.(rozmycie); ileCieni(0); g.dispose(); h.dispose(); mat.swiatla.dispose(); mat.slady.dispose(); } };
}
