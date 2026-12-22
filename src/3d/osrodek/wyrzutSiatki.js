// WYRZUT — grafy: strugi ziemi i pył (kłęby), grudki i bryły. Jeden komplet na Core3D (graf raz), wspólny dla planet: barwy i rodzaj
// gruntu niosą dane, więc zmiana planety niczego nie buduje.
//
// AGENT: kurtyna wyrzutu NIE jest siatką. Płachta z szumem w alfie (jak korona pluska) wyglądała z ziemi jak podarty papier, a wycięta
// w ziarna jak pociągnięcia pędzla. Kurtynę składa wieniec wydłużonych elipsoid o gęstości Gaussa, rozrzucony wzdłuż kierunku wyrzutu.
//
// GRUDKI I BRYŁY są ze WZORU, bez stanu na karcie: porcja wyrzucona w chwili `s` leci odtąd swobodnie z oporem. Miejsce sypie, dopóki
// kadłub je zasila (`E` — jak długo dotąd). Są nieprzezroczyste i piszą głębię, więc pył miesza się z nimi poprawnie z obu stron.
//
// DANE MIEJSCA (`MIEJSCE_F` liczb, osie terenu: xy poziomo, z w górę, metry):
//   0 położenie, czas od pierwszego styku         1 promień, prędkość wyrzutu w pionie, ciążenie, opór powietrza [1/s]
//   2 kierunek poślizgu xy, udział bruzdy, pół długości odcinka bruzdy
//   3 jak długo sypie [s], ziarno, udział skał, krycie       4 barwa ziemi, stała zaniku prędkości [s]
//   5 normalna gruntu, droga w bok na metr w górę            6 przechył na zewnątrz kadłuba (układ: wzdłuż poślizgu, w bok)
import * as THREE from 'three/webgpu';
import { Discard, Fn, abs, attribute, cameraProjectionMatrix, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, int, length, max, min, mix, modelViewMatrix, normalize,
  positionGeometry, select, sin, smoothstep, sqrt, step, texture3D, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { cloudNoiseTexture } from '../planetGen/planetGenNoise3D.js';
import { obloczki } from '../tsl/obloczki.js';
import { widokWAtmosferze } from '../okretySzkielet/atmosfera.js';

export const MIEJSCE_F = 28, KLAB_F = 20;
/** Ostatnie porcje sypią się coraz słabiej: tyle [s] trwa wygaszanie, gdy kadłub pójdzie dalej. */
export const DOSYP = 0.55;
const TAU = 2 * Math.PI;
const odw = x => float(1).sub(x);
const zf = x => float(x).toVar(), z2 = x => vec2(x).toVar(), z3 = x => vec3(x).toVar(), z4 = x => vec4(x).toVar();
const losuj = (a, b) => fract(sin(a.mul(12.9898).add(b.mul(78.233))).mul(43758.5453));
/** Rzut z oporem k po czasie a: droga na jednostkę prędkości w poziomie, wysokość od prędkości pionowej. */
const droga = (a, k) => odw(exp(a.mul(k).negate())).div(k);
const wzlot = (vz, a, g, k, e) => vz.add(g.div(k)).mul(e).sub(g.mul(a).div(k));

function miejsce(bufor, i) {
  const k = i.mul(MIEJSCE_F / 4), e = n => z4(bufor.element(k.add(n)));
  const a = e(0), b = e(1), c = e(2), d = e(3), f = e(4), h = e(5), j = e(6);
  return { P: a.xyz, t: a.w, r: b.x, V: b.y, g: b.z, kd: b.w, T: c.xy, B: vec2(c.y.negate(), c.x), bruzda: c.z, l: c.w,
    E: d.x, ziarno: d.y, skaly: d.z, krycie: d.w, barwa: f.xyz, zanik: f.w, n: h.xyz, bok: h.w, wyp: j.xy };
}
const doOsi = (M, q) => M.T.mul(q.x).add(M.B.mul(q.y));

/**
 * Porcja gruntu wyrzucona w chwili `s` na obwodzie miejsca (`th`). Przy uderzeniu z góry obwód to okrąg i wychodzi stożek, w bruździe
 * to dwa boki odcinka i wychodzą dwa odkosy, jak za pługiem. Wszystkie wektory w układzie (kierunek poślizgu, w bok).
 */
function porcja(M, th, s) {
  const c = zf(cos(th)), si = zf(sin(th)), zi = M.ziarno;
  const u0 = z2(vec2(c, si)), odcinek = z2(vec2(clamp(c.mul(1.35), -1, 1), clamp(si.mul(2.1), -1, 1)));
  const u = z2(normalize(mix(u0, vec2(c.mul(0.30).add(0.22), odcinek.y), M.bruzda).add(1e-4)));
  const nierowno = sin(th.mul(2).add(zi.mul(1.7))).mul(0.10).add(sin(th.mul(3).add(zi.mul(4.2))).mul(0.08)).add(sin(th.mul(5).sub(zi.mul(1.7))).mul(0.05)).add(1);
  // Lej otwiera się od środka: pierwsze porcje idą spod samego kadłuba.
  const R = zf(M.r.mul(mix(odw(exp(s.mul(-3.2))).mul(0.55).add(0.45), float(0.92), M.bruzda)).mul(nierowno));
  const baza = z2(mix(u0.mul(R), vec2(odcinek.x.mul(M.l), odcinek.y.mul(R)), M.bruzda));
  // Bruzda: pełna siła na bokach, z przodu fala dziobowa, z tyłu nic. Miejsce przy burcie sypie na zewnątrz kadłuba.
  const boczna = smoothstep(0.10, 0.45, abs(si)), naZewnatrz = dot(u, M.wyp);
  const sila = zf(mix(float(1), mix(select(c.greaterThan(0), 0.50, 0.0), float(1), boczna), M.bruzda).mul(naZewnatrz.mul(0.75).add(1)).max(0));
  const V = zf(M.V.mul(exp(s.div(M.zanik).negate()).mul(0.62).add(0.38)).mul(smoothstep(0, DOSYP, M.E.sub(s))).mul(sila));
  return { u, baza, sila, vz: V, vh: zf(V.mul(M.bok)) };
}
/** Położenie porcji po locie `a` względem miejsca, w osiach terenu: rzut nad płaszczyzną gruntu, wyrzut idzie od niej, a nie od pionu. */
function lot(M, W, a, kd) {
  const e = zf(droga(a, kd)), b = doOsi(M, W.baza), skos = M.n.xy.div(M.n.z.max(0.35));
  const xy = b.add(doOsi(M, W.u).mul(W.vh).add(skos.mul(W.vz).mul(0.8)).mul(e)).toVar();
  return vec3(xy, wzlot(W.vz, a, M.g, kd, e).sub(dot(skos, b)));
}

function gotowa(g) { g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return g; }
/** Pary (miejsce, część) — `czesci` na każde miejsce, więc rysowanie pierwszych n miejsc to `instanceCount` = n · czesci. */
function zMiejscami(g, ile, czesci, wartosc) {
  const n = [];
  for (let i = 0; i < ile; i++) for (let c = 0; c < czesci; c++) n.push(i, wartosc(c));
  g.setAttribute('miejsce', new THREE.InstancedBufferAttribute(new Float32Array(n), 2));
  return gotowa(g);
}
function kwadraty(ile, naMiejsce) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  return zMiejscami(g, ile, naMiejsce, c => (c + 0.5) / naMiejsce);
}
function kamienie(ile, naMiejsce) {
  const b = new THREE.IcosahedronGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), p = b.attributes.position, mapa = new Map(), pos = [], ix = [];
  for (let i = 0; i < p.count; i++) {                        // sklejone wierzchołki: 42 zamiast 240
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map(x => x.toFixed(4)).join();
    if (!mapa.has(k)) { mapa.set(k, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    ix.push(mapa.get(k));
  }
  b.dispose();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
  return zMiejscami(g, ile, naMiejsce, c => (c + 0.5) / naMiejsce);
}
/** Ośmiokąt zamiast kwadratu: o jedną piątą mniej pustych pikseli na wielkim kłębie. Środek (z = 1) wychodzi ku oku. */
function osmiokaty(ile) {
  const g = new THREE.InstancedBufferGeometry(), pos = [0, 0, 1], ix = [], R = 1 / Math.cos(Math.PI / 8), n = new Float32Array(ile);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; pos.push(Math.cos(a) * R, Math.sin(a) * R, 0); ix.push(0, 1 + i, 1 + (i + 1) % 8); }
  for (let i = 0; i < ile; i++) n[i] = i;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
  g.setAttribute('klab', new THREE.InstancedBufferAttribute(n, 1));
  return gotowa(g);
}

const wycinany = nazwa => {
  const m = new THREE.MeshBasicNodeMaterial({ toneMapped: false, side: THREE.DoubleSide, alphaToCoverage: true });
  m.name = nazwa;
  return m;
};

/**
 * `miejsca`, `kleby` — bufory danych, `U` — uniformy klatki: `slonce` (kierunek w osiach terenu), `promien` i `niebo` (barwa światła
 * Słońca i nieba, już z porą dnia), `oko` (osie terenu), `pxK` (metry na piksel na metr odległości), `probki` (1 — cel z MSAA).
 */
export function siatkiWyrzutu({ miejsca, kleby, U, ileMiejsc, ileKlebow }) {
  const v = (t, n) => varyingProperty(t, n);
  const SZ = texture3D(cloudNoiseTexture(), vec3(0));
  const szum = q => z4(SZ.sample(q).level(0));
  const nr = () => attribute('miejsce', 'vec2');
  const naEkran = P => { const p = modelViewMatrix.mul(vec4(P, 1)).toVar(); v('vec3', 'vWyWidok').assign(p.xyz); return cameraProjectionMatrix.mul(p); };
  const ZA = vec3(0, 0, -1e6);
  /** Pokrycie próbek: przy MSAA miękki brzeg, bez niego zwykły próg. */
  const wytnij = a => { Discard(a.lessThan(mix(float(0.5), float(0.06), U.probki))); return a; };
  /** Matowa ziemia: Słońce z lekkim zawinięciem, niebo od góry, odbicie od gruntu od spodu. */
  const swiatlo = (n, cien) => U.promien.mul(dot(n, U.slonce).mul(0.86).add(0.14).max(0)).mul(cien).add(U.niebo.mul(n.z.mul(0.42).add(0.62)));

  // ------------------------------------------------------------------ rozsiane porcje: grudki i bryły
  /** Losowa porcja: chwila wyrzutu (najpierw salwa, potem równo, póki miejsce sypie), prędkość wokół strugi. */
  function rozsiana(M, k, i) {
    const n = zf(k.mul(977.3).add(float(i).mul(3.17))), h = j => zf(losuj(n.add(j * 1.713), M.ziarno));
    const h1 = h(0), h2 = h(1), h3 = h(2), h4 = h(3), h5 = h(4), h6 = h(5);
    const s = zf(select(h6.lessThan(0.5), h2.mul(h2).mul(1.1), h2.mul(11).add(0.3)));
    return { h1, h2, h3, h4, h5, s, jest: s.lessThan(M.E.sub(0.1)).and(M.t.greaterThan(s)).and(M.krycie.greaterThan(0.01)) };
  }

  const matGrudek = wycinany('wyrzut: grudki');
  matGrudek.vertexNode = Fn(() => {
    const kto = nr(), i = int(kto.x), M = miejsce(miejsca, i), Q = rozsiana(M, kto.y, kto.x), W = porcja(M, Q.h1.mul(TAU), Q.s);
    W.vz = zf(W.vz.mul(Q.h3.mul(Q.h3).mul(1.05).add(0.30))); W.vh = zf(W.vh.mul(Q.h4.mul(1.15).add(0.45)));
    const a = zf(max(M.t.sub(Q.s), 0)), kd = zf(M.kd.mul(mix(float(0.35), float(1.2), Q.h4)));
    const p = z3(lot(M, W, a, kd)), dt = 0.05, dalej = lot(M, W, a.add(dt), kd), ped = z3(dalej.sub(p).div(dt));
    const P = z3(M.P.add(p)), doOka = z3(U.oko.sub(P)), dal = zf(length(doOka)), V = z3(doOka.div(dal));
    const r0 = zf(sqrt(M.r.div(100)).mul(Q.h5.pow(5).mul(2.6).add(0.55))), r = zf(max(r0, dal.mul(U.pxK).mul(0.62)));
    // Grudka mniejsza od piksela rzednie w pokryciu próbek, zamiast migotać.
    const slab = zf(clamp(r0.div(r), 0, 1));
    const wb = z3(ped.sub(V.mul(dot(ped, V)))), pr = zf(length(wb)), ax = z3(select(pr.greaterThan(0.3), wb.div(max(pr, 0.01)), normalize(cross(V, vec3(0.3, 0.1, 1))))), ay = z3(cross(V, ax));
    const dl = zf(r.mul(1.1).add(pr.mul(0.016))), q = positionGeometry.xy;
    const zyje = Q.jest.and(p.z.greaterThan(-40)).and(W.sila.greaterThan(0.05)).and(slab.greaterThan(0.10));
    v('vec3', 'vWyP').assign(P); v('vec3', 'vWyN').assign(ax); v('vec3', 'vWyY').assign(ay);
    v('vec4', 'vWyA').assign(vec4(q, slab.mul(r.div(dl).sqrt()).mul(smoothstep(0, 0.05, a)), Q.h3)); v('vec4', 'vWyC').assign(vec4(M.barwa.mul(Q.h2.mul(0.7).add(0.55)), Q.h4));
    return naEkran(select(zyje, P.add(ax.mul(q.x).mul(dl)).add(ay.mul(q.y).mul(r)), ZA));
  })();
  matGrudek.fragmentNode = Fn(() => {
    const A = z4(v('vec4', 'vWyA')), C = z4(v('vec4', 'vWyC')), P = z3(v('vec3', 'vWyP')), V = z3(normalize(U.oko.sub(P)));
    const kat = sin(A.x.mul(5).add(A.w.mul(40))).mul(0.16).add(sin(A.y.mul(6).sub(A.w.mul(23))).mul(0.14)), d2 = zf(dot(A.xy, A.xy).mul(kat.add(1)));
    const alfa = zf(clamp(odw(d2).mul(2.4), 0, 1).mul(A.z));
    wytnij(alfa);
    const n = z3(normalize(v('vec3', 'vWyN').mul(A.x).add(v('vec3', 'vWyY').mul(A.y)).add(V.mul(sqrt(max(odw(d2), 0)).add(0.1)))));
    return vec4(C.rgb.mul(swiatlo(n, float(0.9))), alfa);
  })();
  widokWAtmosferze(matGrudek, false, v('vec3', 'vWyWidok'));

  const matBryl = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  matBryl.name = 'wyrzut: bryły';
  matBryl.vertexNode = Fn(() => {
    const kto = nr(), i = int(kto.x), M = miejsce(miejsca, i), Q = rozsiana(M, kto.y.add(0.391), kto.x), W = porcja(M, Q.h1.mul(TAU), Q.s);
    W.vz = zf(W.vz.mul(Q.h3.mul(0.85).add(0.28))); W.vh = zf(W.vh.mul(Q.h4.mul(0.95).add(0.35)));
    const wielkosc = zf(sqrt(M.r.div(100)).mul(Q.h5.pow(4).mul(8.5).add(1.1)).mul(M.skaly.mul(0.75).add(0.55)));   // promień [m]
    const a0 = zf(max(M.t.sub(Q.s), 0)), kd = zf(M.kd.mul(0.22).add(0.01));
    // Chwila upadku: lot bez oporu skrócony o jego pierwszy wyraz.
    const spadnie = zf(W.vz.mul(2).div(M.g).mul(odw(kd.mul(W.vz).div(M.g).mul(0.34).min(0.5)))), daleko = zf(W.vh.mul(spadnie).div(M.r));
    // Większość znika w gruncie z rozpędu. Część zostaje na wierzchu i po kilkunastu sekundach zapada się.
    const lezy = zf(select(a0.greaterThan(spadnie).and(fract(Q.h3.mul(7.13)).lessThan(0.62)).and(daleko.greaterThan(0.45)).and(daleko.lessThan(3.6)), 1, 0));
    const a = zf(mix(a0, min(a0, spadnie), lezy)), p = z3(lot(M, W, a, kd));
    p.z.subAssign(lezy.mul(wielkosc.mul(0.30).add(smoothstep(9, 15, a0.sub(spadnie).add(Q.h4.mul(4))).mul(wielkosc).mul(2.2))));
    // Obrót wokół losowej osi, tym szybszy, im mniejsza bryła.
    const os = z3(normalize(vec3(Q.h1.sub(0.5), Q.h2.sub(0.5), Q.h4.sub(0.5)).add(vec3(0.03, 0.02, 0.05)))), kat = zf(a.mul(Q.h3.mul(9).add(2)).div(sqrt(wielkosc)).add(Q.h5.mul(TAU))), ck = zf(cos(kat)), sk = zf(sin(kat));
    const g0 = z3(positionGeometry), los = szum(g0.mul(0.17).add(vec3(Q.h1, Q.h2, Q.h5)));
    const ksztalt = z3(g0.mul(vec3(Q.h2.mul(0.5).add(0.65), Q.h4.mul(0.45).add(0.6), Q.h1.mul(0.5).add(0.75))).mul(los.x.sub(0.5).mul(1.9).add(1).clamp(0.45, 1.6)));
    const obr = z3(ksztalt.mul(ck).add(cross(os, ksztalt).mul(sk)).add(os.mul(dot(os, ksztalt).mul(odw(ck)))));
    const srodek = z3(M.P.add(p)), dal = zf(length(U.oko.sub(srodek))), rr = zf(max(wielkosc, dal.mul(U.pxK).mul(0.7)));
    const zyje = Q.jest.and(p.z.greaterThan(-70)).and(W.sila.greaterThan(0.06)).and(wielkosc.div(rr).greaterThan(0.35)).and(W.vz.greaterThan(2)).and(a0.lessThan(spadnie.mul(1.5).add(lezy.mul(30))));
    const P = z3(srodek.add(obr.mul(rr).mul(smoothstep(0, 0.10, a0))));
    v('vec3', 'vWyP').assign(P); v('vec4', 'vWyC').assign(vec4(M.barwa, M.skaly)); v('vec4', 'vWyA').assign(vec4(g0, Q.h2)); v('vec4', 'vWyB').assign(vec4(obr, p.z.div(rr)));
    return naEkran(select(zyje, P, ZA));
  })();
  matBryl.fragmentNode = Fn(() => {
    const C = z4(v('vec4', 'vWyC')), A = z4(v('vec4', 'vWyA')), B = z4(v('vec4', 'vWyB')), W = z3(v('vec3', 'vWyWidok'));
    // Ściany łupane: normalna trójkąta z pochodnych położenia w widoku, obrócona do osi terenu.
    const nW = z3(normalize(cross(dFdx(W), dFdy(W)))), kuOku = z3(nW.mul(select(dot(nW, W).greaterThan(0), -1, 1)));
    const plaska = z3(normalize(vec4(kuOku, 0).mul(modelViewMatrix).xyz)), a = szum(A.xyz.mul(0.31).add(A.w.mul(3.1))), b = szum(A.xyz.mul(1.3).add(A.w));
    const n = z3(normalize(plaska.add(normalize(B.xyz).mul(0.35)).add(vec3(a.y, b.y, a.z).sub(0.45).mul(0.75))));
    const skala = mix(C.rgb, vec3(dot(C.rgb, vec3(0.3, 0.5, 0.2))).mul(vec3(1.15, 1.02, 0.92)), C.w.mul(0.55));
    const spod = mix(float(0.55), float(1), smoothstep(-0.7, 0.9, B.z.add(clamp(B.w, 0, 4).mul(0.4))));
    return vec4(skala.mul(a.z.mul(0.7).add(b.y.mul(0.6)).add(0.45)).mul(swiatlo(n, float(1))).mul(spod), 1);
  })();
  widokWAtmosferze(matBryl, false, v('vec3', 'vWyWidok'));

  // ------------------------------------------------------------------ pył
  // Położenie, promień i krycie kłębu liczy strona (sortuje od najdalszego), karta tylko go cieniuje.
  // Dane: 0 środek, promień · 1 barwa, krycie · 2 ziarno xy, obrót, cień chmury · 3 normalna gruntu, wysokość środka nad gruntem ·
  // 4 oś (długość wektora: ile razy kłąb jest dłuższy niż szerszy), ziarno strugi ziemi (rzadsze z daleka) albo wiek pyłu ze znakiem minus: stary rwie się w strzępy
  const matPylu = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true }), gaz = obloczki();
  matPylu.name = 'wyrzut: pył';
  matPylu.vertexNode = Fn(() => {
    const k = int(attribute('klab', 'float')).mul(KLAB_F / 4), A = z4(kleby.element(k)), B = z4(kleby.element(k.add(1))), C = z4(kleby.element(k.add(2))), D = z4(kleby.element(k.add(3))), E = z4(kleby.element(k.add(4)));
    const razy = zf(length(E.xyz)), c = z3(modelViewMatrix.mul(vec4(A.xyz, 1)).xyz), os = z3(modelViewMatrix.mul(vec4(E.xyz.div(razy), 0)).xyz), R = A.w;
    const klip = z4(gaz.rzut(c, os, R, R.mul(razy), B.rgb, B.w));
    // Karta stoi przed środkiem kłębu, bliżej oka w połowie niż na brzegu. Przecięcie z gruntem i kadłubem wypada tam, gdzie kłąb jest
    // już rzadki, a nie w równej kresce przez jego środek. Punkt zostaje na tym samym promieniu, więc obraz kłębu się nie zmienia. Kłąb wokół oka staje cały tuż przed nim.
    const w = z3(gaz.pozycja), dal = zf(max(length(w), 1)), blizej = zf(min(R.mul(positionGeometry.z.mul(0.75).add(0.55)), dal.mul(0.72)));
    blizej.assign(max(blizej, dal.mul(mix(float(0.78), float(0), smoothstep(1.3, 3.6, length(c).div(R))))));
    gaz.pozycja.assign(w.mul(odw(blizej.div(dal))));
    v('vec4', 'vWyA').assign(vec4(c, R)); v('vec4', 'vWyB').assign(C); v('vec4', 'vWyD').assign(vec4(os, razy.reciprocal().sub(1))); v('vec2', 'vWyE').assign(vec2(E.w, positionGeometry.z));
    v('vec4', 'vWyC').assign(vec4(modelViewMatrix.mul(vec4(D.xyz, 0)).xyz, D.w));
    return select(B.w.greaterThan(0.001), cameraProjectionMatrix.mul(vec4(gaz.pozycja, 1)), klip);
  })();
  matPylu.fragmentNode = Fn(() => {
    const G = z4(gaz.calka()), A = z4(v('vec4', 'vWyA')), B = z4(v('vec4', 'vWyB')), C = z4(v('vec4', 'vWyC')), D = z4(v('vec4', 'vWyD')), brzegKarty = v('vec2', 'vWyE').y, ziarnistosc = zf(v('vec2', 'vWyE').x), ziemia = step(0.01, ziarnistosc).toVar(), R = A.w;
    // Po ściśnięciu wzdłuż osi elipsoida jest kulą. Szum liczony w tym układzie sam wyciąga się w smugi wzdłuż strugi ziemi.
    const sc = x => x.add(D.xyz.mul(dot(D.xyz, x).mul(D.w))), d = z3(normalize(gaz.pozycja)), dS = z3(sc(d)), dl2 = zf(dot(dS, dS)), r = z3(dS.div(sqrt(dl2))), cS = z3(sc(A.xyz));
    const bok = z3(r.mul(dot(cS, r)).sub(cS)), q2 = zf(dot(bok, bok).div(R.mul(R)));                     // najbliżej środka kłębu, w odchyleniach
    // Promień wpada w grunt, zanim minie cały kłąb: z całki Gaussa zostaje część przed ziemią. Dlatego pył nie ma na gruncie krawędzi.
    // Promień w górę ziemi nie spotka, więc zostaje cały (także przy oku w środku kłębu).
    const mija = d.mul(dot(cS, dS).div(dl2)).sub(A.xyz), wdluz = R.div(sqrt(dl2)), nad = zf(C.w.add(dot(C.xyz, mija))), wgore = zf(dot(C.xyz, d)), przed = zf(odw(exp(nad.div(wdluz.mul(max(wgore.negate(), 0.05))).mul(1.7).add(max(wgore, 0).mul(90)).clamp(-12, 12)).add(1).reciprocal()));
    const kula = 1.75, h = zf(sqrt(max(odw(q2.div(kula * kula)), 0))), front = z3(bok.sub(r.mul(h.mul(R).mul(kula))));
    const doOsiT = x => vec4(x, 0).mul(modelViewMatrix).xyz, nT = z3(doOsiT(normalize(sc(front).sub(d.mul(0.001))))), lok = z3(doOsiT(front).div(R));
    // Kłąb toczy się: szum obraca się wokół poziomej osi razem z jego wiekiem. Ziemia leci prosto i jest drobniejsza.
    const cr = zf(cos(B.z)), sr = zf(sin(B.z)), obr = vec3(lok.x.mul(cr).sub(lok.z.mul(sr)), lok.y, lok.x.mul(sr).add(lok.z.mul(cr))), q = z3(obr.mul(mix(float(0.105), float(0.19), ziemia)).add(vec3(B.x, B.y, B.x.mul(1.7))));
    const a = szum(q), b = szum(q.mul(3.3).add(a.wyw.mul(0.06))), zi = szum(q.mul(mix(float(9.1), ziarnistosc.mul(9.1), ziemia)).add(0.37));
    const gr = zf(a.x.mul(0.52).add(a.y.mul(0.22)).add(b.y.mul(0.34)).add(zi.y.add(zi.z).mul(0.5).sub(0.42).mul(ziemia.mul(0.62).add(0.16))));
    const S = U.slonce, wSlonce = szum(q.add(vec3(S.x.mul(cr).sub(S.z.mul(sr)), S.y, S.x.mul(sr).add(S.z.mul(cr))).mul(0.055)));
    const cienKlebka = clamp(gr.sub(wSlonce.x.mul(0.52).add(wSlonce.y.mul(0.22)).add(0.17)).mul(3.4).add(0.52), 0, 1);
    // Brzeg jest kalafiorem, nie kołem. Struga ziemi rwie się ostrzej, pył coraz bardziej z wiekiem.
    const ro = zf(q2.sqrt()), prog = zf(ro.mul(mix(float(0.225), float(0.25), ziemia)).add(mix(ziarnistosc.negate().max(0).mul(0.20).add(0.04), float(0.10), ziemia)));
    const zjada = smoothstep(prog, prog.add(mix(float(0.30), float(0.17), ziemia)), gr);
    // Do brzegu karty nie dochodzi nic, inaczej w rzadkim pyle widać ośmiokąt. Tuż przy oku kłąb jest szerszy od karty,
    // więc sam odstęp od jego środka nie wystarcza.
    const alfa = zf(G.w.mul(zjada).mul(przed).mul(odw(smoothstep(2.2, 4.6, q2))).mul(smoothstep(0, 0.22, brzegKarty)).mul(1.35).min(0.97));
    Discard(alfa.lessThan(0.004));
    // Strugi to jedna ściana ziemi: własna kulistość każdej jest słabsza niż w kłębach pyłu.
    const oswietlony = dot(nT, S).mul(mix(float(0.55), float(0.30), ziemia)).add(0.45).max(0).mul(cienKlebka.mul(0.85).add(0.25)).mul(B.w);
    const zaSloncem = max(dot(vec4(d, 0).mul(modelViewMatrix).xyz, S), 0).pow(3).mul(odw(G.w)).mul(odw(ziemia.mul(0.8))).mul(0.5);
    // Trzeci składnik: światło, które odbiło się już w chmurze i od gruntu, więc ma jego barwę.
    const odbite = U.promien.mul(G.rgb).mul(U.slonce.z.max(0).mul(0.42)).mul(nT.z.mul(-0.25).add(0.75));
    const kolor = G.rgb.mul(U.promien.mul(oswietlony.add(zaSloncem)).add(odbite).add(U.niebo.mul(nT.z.mul(0.38).add(0.58)).mul(B.w.mul(0.55).add(0.45)).mul(gr.mul(0.8).add(0.55))));
    return vec4(kolor, alfa);
  })();
  widokWAtmosferze(matPylu, false, gaz.pozycja);

  // ------------------------------------------------------------------ siatki
  const zbuduj = (geo, mat, nazwa, kolej) => {
    const s = new THREE.Mesh(geo, mat);
    s.name = nazwa; s.frustumCulled = false; s.visible = false; s.renderOrder = kolej; s.matrixAutoUpdate = false;
    return s;
  };
  const GRUDEK = 150, BRYL = 36;
  return {
    zMiejsc: [zbuduj(kwadraty(ileMiejsc, GRUDEK), matGrudek, 'wyrzut: grudki', 1),
      zbuduj(kamienie(ileMiejsc, BRYL), matBryl, 'wyrzut: bryły', 1)],
    naMiejsce: [GRUDEK, BRYL],
    pyl: zbuduj(osmiokaty(ileKlebow), matPylu, 'wyrzut: pył', 5)
  };
}
