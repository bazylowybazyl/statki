// Paliwo z rozbitych zbiorników bazy piratów, które NIE zapłonęły (prośba użytkownika 2026-11-12). Wzory, stałe i wzorzec CPU: paliwoModel.js (test).
// Tylko obraz (zasada żelazna 1): nic stąd nie wraca do solvera ani do gry. Bez modułu solver i obraz mają WGSL bez zmian.
//
// kZbiornik (wątek na zbiornik, po kroku solvera): ruch sztywny z PROBKI węzłów ściany (środek, prędkość, obrót z najmniejszych kwadratów), wygładzone
//   przyspieszenie, PĘD PŁYNU (ściany ciągną płyn z tauPlynu, pole sceny działa na płyn tak samo jak na zbiornik: na uderzeniu płyn leci dalej z prędkością
//   i obrotem sprzed niego), pozorne ciążenie g − a, zasięg ściany wzdłuż niego i poziom płynu z budżetu porcji.
// kKrawedz (wątek na węzeł zbiornika): brzeg wyrwy (zerwane wiązania wobec maski z wczytania) pod poziomem płynu wylewa porcje (strumień przez pole dx²
//   z prędkością z ciśnienia par i słupa płynu), węzeł, który zginął, oddaje od razu swój udział rezerwuaru. Kłęby pary z brzegów (para ucieka też nad płynem).
// kKrople (wątek na porcję): lot w polu sceny (solver.gPole, ten sam sufit prędkości co węzły), wrzenie (kłęby pary przez pierwsze sekundy), rozbryzg o skałę
//   (promienSkalyNa solvera) i grunt sceny: korona po powierzchni i błysk pary, potem porcja gaśnie.
// Rysunek: porcja to KROPLE_NA_PORCJE kul-impostorów. Najpierw nachodzą na siebie (jedna bryła płynu), potem rozchodzą się (rozpad na krople), maleją z wrzeniem
//   i zamarzają w szron. Para: pierścień miękkich kłębów, które rozprężają się w próżni (krycie ∝ (r0 / r)²). Rozmiar na ekranie nie spada poniżej
//   ~1,5 px, z zachowaniem energii (wzór spalanie.js). Pozycje w układzie węzłów, w grafie modelViewMatrix: w grze siatka bierze ramkę bazy.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Return, Loop, instanceIndex, storage, uniform, uniformArray, uint, float, vec2, vec3, vec4, sqrt, max, min, dot, length, cross, normalize,
  clamp, smoothstep, exp, mix, abs, floor, atan, sign, atomicAdd, countOneBits, floatBitsToUint, positionGeometry, varyingProperty, modelViewMatrix, cameraProjectionMatrix,
  sin, cos,
} from 'three/tsl';
import { PALIWO as OP, ZB_MAX, PROBKI, KROPLE_NA_PORCJE as KR, budzetPorcji } from './paliwoModel.js';
import { STRONA } from './budowa.js';

export const CAP_PORCJI = 16384;
export const CAP_PARY = 16384;
export const CAP_WEZ_ZB = 16384; // węzłów wszystkich zbiorników (B1R przy dx = 40: 3 × ~2200)
const NS = 10; // vec4 stanu na zbiornik
const L_ZBIOR = 0, L_PORCJE = 8, L_PARA = 9; // liczniki: [0..3] porcje wydane ze zbiornika, [8] głowa pierścienia porcji, [9] głowa pierścienia pary
const MASKA_SPOCZ = 0x3ffff; // 18 kierunków wiązań (budowa.js, ND)
const BIT_ZGON = 0x80000000; // węzeł zbiornika, którego śmierć już rozliczono
const DT = 1 / 60;
const MIN_PX = 1.5;
const T_SMUGI = 1 / 60; // [s] kropla rozciągnięta wzdłuż ruchu na ekranie o drogę z tego czasu: strugi zamiast kulek
const SMUGA_MAX = 4; // najwyżej tyle promieni długości (dłuższe: zamarznięte krople spadające obok zbiornika na skale wyglądały jak białe pręty)
const ZYCIE_PARY = [0, 1.1, 1.8, 1.6]; // [s] kłąb: 1 wrzenie porcji, 2 wyrwa, 3 uderzenie
const V_PARY = [0, 80, 150, 220]; // [j./s] rozprężanie kłębu
/** Barwy: płyn (bursztyn, przy słońcu jak nafta), szron po zamarznięciu, mgiełka pary. */
const BARWA_PLYNU = [0.3, 0.16, 0.03];
const BARWA_SZRONU = [0.46, 0.49, 0.53];
const BARWA_PARY = [0.72, 0.76, 0.82];

/** Nazwa części zbiornika w scenie bazy (budujPaliwo w scenaBazy.js): P-1, P-2, P-3. Kolektor P-M i pomosty to nie zbiorniki. */
export const czyZbiornik = (nazwa) => /^P-\d+$/.test(nazwa ?? '');

function hasz(x) {
  const h = uint(0).toVar();
  h.assign(x.mul(uint(0x9E3779B1)));
  h.assign(h.bitXor(h.shiftRight(uint(15))).mul(uint(0x85EBCA77)));
  h.assign(h.bitXor(h.shiftRight(uint(13))).mul(uint(0xC2B2AE3D)));
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  return h;
}

/**
 * solver: createWokseleSolver. vMax: sufit prędkości solvera (par.vMax), żeby porcje spadały razem z gruzem.
 * swiatlo: w grze () => ({ slonce, otoczenie }) — węzły TSL mnożące człon słońca i otoczenia (maska słońca płaszczyzny gry: sunVisibility, sunFill),
 * wołane we fragmencie kropel i w wierzchołku pary. Bez niego (demo) oba 1.
 * Część pierwsza: kernele i siatki. `polacz(scena)`: siatki do sceny obrazu przed rozgrzewką. `wczytaj(w, budynki)`: zbiorniki z wypieku.
 */
export function createPaliwo({ solver, vMax = 4000, swiatlo = null }) {
  const MAX = solver.maxNodes;
  const A = solver.atrybuty;
  const { uN, uKulaR, uGinieC, uGruntZ } = solver.uniformy;

  // ── Bufory ──
  const aZbW = new THREE.StorageInstancedBufferAttribute(new Uint32Array(CAP_WEZ_ZB), 1); // maska spoczynku węzła zbiornika + BIT_ZGON
  const aProbki = new THREE.StorageInstancedBufferAttribute(new Uint32Array(ZB_MAX * PROBKI), 1);
  const aStan = new THREE.StorageInstancedBufferAttribute(new Float32Array(4 * NS * ZB_MAX), 4);
  const aLicz = new THREE.StorageInstancedBufferAttribute(new Uint32Array(16), 1);
  const aPorcje = new THREE.StorageInstancedBufferAttribute(new Float32Array(4 * 4 * CAP_PORCJI), 4);
  const aPara = new THREE.StorageInstancedBufferAttribute(new Float32Array(4 * 4 * CAP_PARY), 4);
  const wZbW = storage(aZbW, 'uint', CAP_WEZ_ZB).setName('wokPalZbW');
  const wProbkiR = storage(aProbki, 'uint', ZB_MAX * PROBKI).setName('wokPalProbki').toReadOnly();
  const wStan = storage(aStan, 'vec4', NS * ZB_MAX).setName('wokPalStan');
  const wStanR = storage(aStan, 'vec4', NS * ZB_MAX).setName('wokPalStan').toReadOnly();
  const wLiczA = storage(aLicz, 'uint', 16).setName('wokPalLicz').toAtomic();
  const wLiczR = storage(aLicz, 'uint', 16).setName('wokPalLicz').toReadOnly();
  const wPorcje = storage(aPorcje, 'vec4', 4 * CAP_PORCJI).setName('wokPalPorcje');
  const wPorcjeR = storage(aPorcje, 'vec4', 4 * CAP_PORCJI).setName('wokPalPorcje').toReadOnly();
  const wPara = storage(aPara, 'vec4', 4 * CAP_PARY).setName('wokPalPara');
  const wParaR = storage(aPara, 'vec4', 4 * CAP_PARY).setName('wokPalPara').toReadOnly();
  const wWezR = storage(A.wez, 'vec4', 3 * MAX).setName('wokWez').toReadOnly();
  const wMaskaR = storage(A.maska, 'uint', 2 * MAX).setName('wokMaska').toReadOnly();
  const wWiazR = storage(A.wiaz, 'vec4', STRONA * 2 * MAX).setName('wokWiaz').toReadOnly();

  // ── Uniformy ── uZb[k] = (od, n, budżet, włączony), uZb[ZB_MAX + k] = (baza w liście węzłów zbiorników, próbek, 0, 0).
  // AGENT: tablica vec4, nie uniform vec4 (błąd updateVector4 w three r183, solver.js § 1.7).
  const daneZb = Array.from({ length: 2 * ZB_MAX }, () => new THREE.Vector4());
  const uZb = uniformArray(daneZb, 'vec4').setName('uPalZb');
  const uIleZb = uniform(0, 'uint').setName('uPalIleZb');
  const uIleWez = uniform(0, 'uint').setName('uPalIleWez');
  const uKlatka = uniform(0).setName('uPalKlatka');
  const uDx = uniform(40).setName('uPalDx');
  const uG0 = uniform(400).setName('uPalG0');
  const uBezwl = uniform(1).setName('uPalBezwl'); // A/B: 0 = porcje bez pędu płynu (sam wylot), żeby było widać, co daje bezwładność
  const uTau = uniform(0).setName('uPalTau');
  const uPxSkala = uniform(500).setName('uPalPxSkala');
  const uMoc = uniform(1).setName('uPalMoc');
  const uSlonce = uniform(new THREE.Vector3(0.55, -0.45, 0.7).normalize()).setName('uPalSlonce'); // kierunek do słońca w układzie węzłów
  const uSlonceKolG = uniform(new THREE.Vector3(1.05, 1.0, 0.92)).setName('uPalSlonceKol');
  const uOtoczG = uniform(new THREE.Vector3(0.05, 0.055, 0.065)).setName('uPalOtocz');

  const fv = (e) => { const v = float(0).toVar(); v.assign(e); return v; };
  const uv_ = (e) => { const v = uint(0).toVar(); v.assign(e); return v; };
  const v3 = (e) => { const v = vec3(0).toVar(); v.assign(e); return v; };
  const v4 = (e) => { const v = vec4(0).toVar(); v.assign(e); return v; };
  const los = (h, s) => float(h.shiftRight(uint(s)).bitAnd(uint(1023))).div(1023);
  const kierLos = (h1, h2) => { // jednostkowy z dwóch losów 0…1
    const z = fv(h1.mul(2).sub(1));
    const r = fv(sqrt(max(float(1).sub(z.mul(z)), 0)));
    const a = fv(h2.mul(2 * Math.PI));
    return vec3(r.mul(cos(a)), r.mul(sin(a)), z);
  };
  const S = (k, j) => uint(NS).mul(k).add(uint(j));

  /** Kłąb pary do pierścienia. rodzaj: 1 wrzenie porcji, 2 wyrwa, 3 uderzenie. */
  const emitujPare = (x, v, r0, rodzaj, moc, g, ziarno) => {
    const k = uv_(atomicAdd(wLiczA.element(uint(L_PARA)), uint(1)).mod(uint(CAP_PARY)));
    const b = uv_(uint(4).mul(k));
    wPara.element(b).assign(vec4(x, uKlatka));
    wPara.element(b.add(uint(1))).assign(vec4(v, r0));
    wPara.element(b.add(uint(2))).assign(vec4(g, moc));
    wPara.element(b.add(uint(3))).assign(vec4(float(rodzaj), float(ziarno.bitAnd(uint(1023))), 0, 0));
  };

  // ── kZbiornik ── stan [k]: 0 (c, żywe próbki 0…1), 1 (v̄, udział węzła), 2 (a, zainicjowany), 3 (v płynu, wypełnienie), 4 (ω płynu, |g poz.|),
  // 5 (kierunek g poz., poziom), 6 (pMin, pMax, pozostało, budżet), 7 (v̄ poprzedni, 0), 8 (g w środku, 0).
  const kZbiornik = Fn(() => {
    const k = instanceIndex;
    If(k.greaterThanEqual(uIleZb), () => { Return(); });
    const zb = v4(uZb.element(k));
    const zb2 = v4(uZb.element(k.add(uint(ZB_MAX))));
    const baza = uv_(uint(PROBKI).mul(k)); // próbki zbiornika k: [k · PROBKI, k · PROBKI + ileP)
    const ileP = uv_(uint(zb2.y));
    const sx = v3(vec3(0));
    const sv = v3(vec3(0));
    const n = fv(0);
    Loop({ start: uint(0), end: ileP, type: 'uint', condition: '<', name: 'q1' }, ({ q1 }) => {
      const i3 = uv_(uint(3).mul(wProbkiR.element(baza.add(q1))));
      const p = v4(wWezR.element(i3));
      If(p.w.greaterThanEqual(0), () => {
        sx.addAssign(p.xyz);
        sv.addAssign(wWezR.element(i3.add(uint(1))).xyz);
        n.addAssign(1);
      });
    });
    If(n.lessThan(0.5), () => { wStan.element(S(k, 0)).w.assign(0); Return(); });
    const c = v3(sx.div(n));
    const vb = v3(sv.div(n));
    // Obrót z najmniejszych kwadratów: I ω = Σ r × (v − v̄), I = Σ (|r|² E − r rᵀ) (paliwoModel.ruchSztywny).
    const a11 = fv(0), a12 = fv(0), a13 = fv(0), a22 = fv(0), a23 = fv(0), a33 = fv(0);
    const L = v3(vec3(0));
    Loop({ start: uint(0), end: ileP, type: 'uint', condition: '<', name: 'q2' }, ({ q2 }) => {
      const i3 = uv_(uint(3).mul(wProbkiR.element(baza.add(q2))));
      const p = v4(wWezR.element(i3));
      If(p.w.greaterThanEqual(0), () => {
        const r = v3(p.xyz.sub(c));
        const u = v3(wWezR.element(i3.add(uint(1))).xyz.sub(vb));
        const r2 = fv(dot(r, r));
        a11.addAssign(r2.sub(r.x.mul(r.x))); a22.addAssign(r2.sub(r.y.mul(r.y))); a33.addAssign(r2.sub(r.z.mul(r.z)));
        a12.subAssign(r.x.mul(r.y)); a13.subAssign(r.x.mul(r.z)); a23.subAssign(r.y.mul(r.z));
        L.addAssign(cross(r, u));
      });
    });
    const eps = fv(a11.add(a22).add(a33).mul(1e-4).add(1e-9));
    a11.addAssign(eps); a22.addAssign(eps); a33.addAssign(eps);
    const c11 = fv(a22.mul(a33).sub(a23.mul(a23))), c12 = fv(a13.mul(a23).sub(a12.mul(a33))), c13 = fv(a12.mul(a23).sub(a13.mul(a22)));
    const c22 = fv(a11.mul(a33).sub(a13.mul(a13))), c23 = fv(a12.mul(a13).sub(a11.mul(a23))), c33 = fv(a11.mul(a22).sub(a12.mul(a12)));
    const det = fv(a11.mul(c11).add(a12.mul(c12)).add(a13.mul(c13)));
    const om = v3(vec3(
      c11.mul(L.x).add(c12.mul(L.y)).add(c13.mul(L.z)),
      c12.mul(L.x).add(c22.mul(L.y)).add(c23.mul(L.z)),
      c13.mul(L.x).add(c23.mul(L.y)).add(c33.mul(L.z)),
    ).div(det));
    // Pęd płynu: wygładzone przyspieszenie, płyn za ścianami z tauPlynu, pole sceny na płyn jak na zbiornik.
    const st2 = v4(wStan.element(S(k, 2)));
    const a = v3(st2.xyz);
    const vf = v3(wStan.element(S(k, 3)).xyz);
    const omf = v3(wStan.element(S(k, 4)).xyz);
    const vPop = v3(wStan.element(S(k, 7)).xyz);
    If(st2.w.lessThan(0.5), () => { vPop.assign(vb); vf.assign(vb); a.assign(vec3(0)); omf.assign(om); });
    const g = v3(solver.gPole(c, vb));
    const kA = 1 - Math.exp(-DT / OP.tauPrzysp), kF = 1 - Math.exp(-DT / OP.tauPlynu);
    a.addAssign(vb.sub(vPop).div(DT).sub(a).mul(kA));
    vf.addAssign(g.mul(DT).add(vb.sub(vf).mul(kF)));
    const vf2 = fv(dot(vf, vf));
    If(vf2.greaterThan(vMax * vMax), () => { vf.mulAssign(sqrt(float(vMax * vMax).div(vf2))); });
    omf.addAssign(om.sub(omf).mul(kF));
    const gApp = v3(g.sub(a));
    const gl = fv(length(gApp));
    const d = v3(vec3(0, 0, -1));
    If(gl.greaterThan(1e-3), () => { d.assign(gApp.div(gl)); });
    const pMin = fv(1e30), pMax = fv(-1e30);
    Loop({ start: uint(0), end: ileP, type: 'uint', condition: '<', name: 'q3' }, ({ q3 }) => {
      const p = v4(wWezR.element(uint(3).mul(wProbkiR.element(baza.add(q3)))));
      If(p.w.greaterThanEqual(0), () => {
        const pr = fv(dot(p.xyz.sub(c), d));
        pMin.assign(min(pMin, pr));
        pMax.assign(max(pMax, pr));
      });
    });
    const budzet = fv(zb.z);
    const poz = fv(max(budzet.sub(float(wLiczR.element(uint(L_ZBIOR).add(k)))), 0));
    const wyp = fv(float(OP.wypelnienie).mul(poz).div(max(budzet, 1)));
    const poziom = fv(pMax.sub(wyp.mul(pMax.sub(pMin))));
    const zyweP = fv(n.div(max(float(ileP), 1)));
    const udzial = fv(poz.div(max(zyweP.mul(zb.y), 1)));
    wStan.element(S(k, 0)).assign(vec4(c, zyweP));
    wStan.element(S(k, 1)).assign(vec4(vb, udzial));
    wStan.element(S(k, 2)).assign(vec4(a, 1));
    wStan.element(S(k, 3)).assign(vec4(vf, wyp));
    wStan.element(S(k, 4)).assign(vec4(omf, gl));
    wStan.element(S(k, 5)).assign(vec4(d, poziom));
    wStan.element(S(k, 6)).assign(vec4(pMin, pMax, poz, budzet));
    wStan.element(S(k, 7)).assign(vec4(vb, 0));
    wStan.element(S(k, 8)).assign(vec4(g, 0));
  })().compute(ZB_MAX).setName('wokPalZbiornik');

  // ── kKrawedz ── wątek na węzeł zbiornika (lista ciągła: zbiornik k ma węzły [baza_k, baza_k + n_k), węzeł solvera od_k + t − baza_k).
  const kKrawedz = Fn(() => {
    const t = instanceIndex;
    If(t.greaterThanEqual(uIleWez), () => { Return(); });
    const k = uv_(uint(0));
    for (let q = 1; q < ZB_MAX; q++) {
      If(uint(q).lessThan(uIleZb).and(t.greaterThanEqual(uint(uZb.element(uint(ZB_MAX + q)).x))), () => { k.assign(uint(q)); });
    }
    const zb = v4(uZb.element(k));
    const zb2 = v4(uZb.element(k.add(uint(ZB_MAX))));
    const i = uv_(uint(zb.x).add(t).sub(uint(zb2.x)));
    const rek = uv_(wZbW.element(t));
    If(rek.bitAnd(uint(BIT_ZGON)).notEqual(uint(0)), () => { Return(); });
    const i3 = uv_(uint(3).mul(i));
    const p = v4(wWezR.element(i3));
    const martwy = fv(float(p.w.lessThan(0)));
    // Śmierć rozliczona raz, także w zbiorniku wyłączonym (w grze przed HP 0 i zapalony): włączenie nie wylewa wtedy wszystkiego naraz.
    If(martwy.greaterThan(0.5), () => { wZbW.element(t).assign(rek.bitOr(uint(BIT_ZGON))); });
    If(zb.w.lessThan(0.5), () => { Return(); });
    const m0 = uv_(rek.bitAnd(uint(MASKA_SPOCZ)));
    const m = uv_(wMaskaR.element(i));
    const utrata = uv_(countOneBits(m0).sub(countOneBits(m0.bitAnd(m))));
    If(martwy.lessThan(0.5).and(utrata.lessThan(uint(OP.minUtrata))), () => { Return(); });
    // Otwarcie: zerwane wiązanie, którego sąsiad zginął albo odjechał (ponad 1,6 dx). Samo pęknięcie (sąsiad obok) nie jest wyrwą: strefa spękana
    // wokół krateru wylewała płyn jak dziura wielkości całej strefy (przebieg 2026-11-12).
    const otw = fv(0);
    If(martwy.lessThan(0.5), () => {
      Loop({ start: uint(0), end: uint(18), type: 'uint', condition: '<', name: 'd' }, ({ d }) => {
        const bit = uv_(uint(1).shiftLeft(d));
        If(m0.bitAnd(bit).notEqual(uint(0)).and(m.bitAnd(bit).equal(uint(0))), () => {
          const j = uv_(floatBitsToUint(wWiazR.element(uint(36).mul(i).add(uint(2).mul(d)).add(uint(1))).z).bitAnd(uint(0xffffff)));
          const pj = v4(wWezR.element(uint(3).mul(j)));
          const dd = v3(pj.xyz.sub(p.xyz));
          If(pj.w.lessThan(0).or(dot(dd, dd).greaterThan(uDx.mul(uDx).mul(2.56))), () => { otw.addAssign(1); });
        });
      });
      If(otw.lessThan(0.5), () => { Return(); });
    });
    const s0 = v4(wStanR.element(S(k, 0)));
    const s3 = v4(wStanR.element(S(k, 3)));
    const s4 = v4(wStanR.element(S(k, 4)));
    const s5 = v4(wStanR.element(S(k, 5)));
    const poz = fv(wStanR.element(S(k, 6)).z);
    const udzial = fv(wStanR.element(S(k, 1)).w);
    const g = v3(wStanR.element(S(k, 8)).xyz);
    const x = v3(p.xyz);
    const r = v3(x.sub(s0.xyz));
    const rl = fv(length(r));
    const nOut = v3(s5.xyz.negate());
    If(rl.greaterThan(1), () => { nOut.assign(r.div(rl)); });
    const h = uv_(hasz(t.mul(uint(7919)).add(uint(uKlatka).mul(uint(104729))).add(uint(17))));
    const vPlyn = v3(s3.xyz.add(cross(s4.xyz, r)).mul(uBezwl));
    // Para z brzegu wyrwy (także nad płynem).
    If(los(h, 22).lessThan(float(OP.paraWyrwy).add(martwy.mul(0.25))).and(poz.greaterThan(0.5)), () => {
      emitujPare(x, vPlyn.add(nOut.mul(OP.vPary * 1.4)), uDx.mul(0.9), 2, fv(float(0.6).add(martwy.mul(0.6))), g, h);
    });
    If(poz.lessThan(0.5), () => { Return(); });
    // Mokrość: pod poziomem w kierunku pozornego ciążenia, w nieważkości z prawdopodobieństwem wypełnienia.
    const pr = fv(dot(r, s5.xyz));
    const wetK = fv(smoothstep(s5.w.sub(uDx), s5.w.add(uDx), pr));
    const mN = fv(clamp(s4.w.div(uG0.mul(OP.niewazkosc)), 0, 1));
    const mokro = fv(mix(s3.w, wetK, mN));
    const gleb = fv(max(pr.sub(s5.w), 0));
    const vW = fv(min(sqrt(float(OP.vPary * OP.vPary).add(s4.w.mul(2).mul(gleb))), OP.vWylotMax));
    const ile = uv_(uint(0));
    If(martwy.greaterThan(0.5), () => {
      ile.assign(uint(min(floor(udzial.mul(mokro).add(los(h, 0))), float(OP.maxUdzial))));
    }).Else(() => {
      const szansa = fv(min(vW.mul(uDx).mul(uDx).mul(DT / OP.objPorcji).mul(mokro).mul(min(otw, 3).div(3)), 1));
      If(los(h, 0).lessThan(szansa), () => { ile.assign(uint(1)); });
    });
    Loop({ start: uint(0), end: ile, type: 'uint', condition: '<', name: 'e' }, ({ e }) => {
      const wydano = uv_(atomicAdd(wLiczA.element(uint(L_ZBIOR).add(k)), uint(1)));
      If(float(wydano).greaterThanEqual(zb.z), () => { Return(); });
      const he = uv_(hasz(h.add(e.mul(uint(0x68E31DA4)))));
      const kier = v3(normalize(nOut.add(kierLos(los(he, 0), los(he, 10)).mul(OP.stozekWylotu))));
      const vWyl = fv(vW.mul(float(1).add(los(he, 20).sub(0.5).mul(2 * OP.rozrzutWylotu))));
      const slot = uv_(atomicAdd(wLiczA.element(uint(L_PORCJE)), uint(1)).mod(uint(CAP_PORCJI)));
      const b = uv_(uint(4).mul(slot));
      const rP = fv(float(Math.cbrt((3 * OP.objPorcji) / (4 * Math.PI))).mul(los(he, 5).mul(0.5).add(0.7).add(float(los(he, 15).greaterThan(1 - OP.duzeBryly)).mul(0.9))));
      wPorcje.element(b).assign(vec4(x.add(kier.mul(uDx.mul(0.3))), rP));
      wPorcje.element(b.add(uint(1))).assign(vec4(vPlyn.add(kier.mul(vWyl)), uKlatka));
      wPorcje.element(b.add(uint(2))).assign(vec4(kier, -1));
      wPorcje.element(b.add(uint(3))).assign(vec4(0, float(k), float(he.bitAnd(uint(0xffff))), 0));
    });
  })().compute(CAP_WEZ_ZB).setName('wokPalKrawedz');

  // ── kKrople ── porcja: [0] (x, r porcji; 0 = pusty slot), [1] (v, klatka narodzin), [2] (kierunek wylotu albo normalna rozbryzgu, klatka rozbryzgu; −1 w locie),
  // [3] (prędkość uderzenia, zbiornik, ziarno, powierzchnia: 1 skała, 2 grunt).
  const vMax2 = vMax * vMax;
  const kKrople = Fn(() => {
    const q = instanceIndex;
    const b = uv_(uint(4).mul(q));
    const a = v4(wPorcje.element(b));
    If(a.w.lessThanEqual(0), () => { Return(); });
    const b1 = v4(wPorcje.element(b.add(uint(1))));
    const b2 = v4(wPorcje.element(b.add(uint(2))));
    const b3 = v4(wPorcje.element(b.add(uint(3))));
    const wiek = fv(uKlatka.sub(b1.w).div(60));
    If(wiek.greaterThan(OP.zycie), () => { wPorcje.element(b).assign(vec4(a.xyz, 0)); Return(); });
    const x = v3(a.xyz);
    const v = v3(b1.xyz);
    const h = uv_(hasz(q.add(uint(uKlatka).mul(uint(7))).add(uint(31337))));
    const g = v3(solver.gPole(x, v));
    If(b2.w.lessThan(0), () => {
      // W locie: pole sceny, sufit prędkości węzłów.
      v.addAssign(g.mul(DT));
      const v2 = fv(dot(v, v));
      If(v2.greaterThan(vMax2), () => { v.mulAssign(sqrt(float(vMax2).div(v2))); });
      x.addAssign(v.mul(DT));
      const nP = v3(vec3(0));
      const traf = fv(0);
      If(uKulaR.greaterThan(0), () => {
        const e = v3(x.sub(uGinieC));
        const dl = fv(length(e));
        const R = fv(solver.promienSkalyNa(x));
        If(dl.lessThan(R), () => { nP.assign(e.div(max(dl, 1))); x.assign(uGinieC.add(nP.mul(R))); traf.assign(1); });
      });
      If(traf.lessThan(0.5).and(x.z.lessThan(uGruntZ.add(2))), () => { nP.assign(vec3(0, 0, 1)); x.z.assign(uGruntZ.add(2)); traf.assign(2); });
      If(traf.greaterThan(0.5), () => {
        const vn = fv(dot(v, nP));
        const vS = fv(max(vn.negate(), 0));
        v.assign(v.sub(nP.mul(vn)).mul(OP.poslizg).add(nP.mul(vS.mul(OP.odbicie))));
        b2.assign(vec4(nP, uKlatka));
        b3.x.assign(vS);
        b3.w.assign(traf);
        const par = fv(smoothstep(OP.paraUderzenia[0], OP.paraUderzenia[1], vS));
        // Kłąb odsuwa się od powierzchni tak szybko, jak rośnie (dół przy skale): środek przy samej skale ciął go prosto przez test głębi.
        // Kłąb z co którejś porcji, losowej wielkości i z rozrzutem: tysiące jednakowych kłębów z jednego miejsca dawały w grze płaski biały talerz o ostrym brzegu (GRA1).
        If(los(h, 2).lessThan(OP.paraRozbryzgu), () => {
          const mocU = fv(mix(0.5, 1.5, par).mul(los(h, 22).mul(0.8).add(0.6)));
          const r0U = fv(a.w.add(vS.mul(0.02)).mul(los(h, 7).mul(0.9).add(0.55)));
          const vU = fv(mocU.mul(0.5).add(0.6).mul(V_PARY[3] * 0.9));
          const rozrzut = v3(kierLos(los(h, 12), los(h, 17)).mul(vU.mul(0.6)));
          emitujPare(x.add(nP.mul(r0U.mul(0.8))), v.mul(0.3).add(nP.mul(vU)).add(rozrzut.sub(nP.mul(dot(rozrzut, nP).mul(0.8)))), r0U, 3, mocU, g, h);
        });
      }).Else(() => {
        // Wrzenie w próżni: kłęby pary co kilka kroków, słabnące z odparowaną masą.
        If(wiek.lessThan(OP.tauWrzenia * 3).and(uint(uKlatka).add(h.bitAnd(uint(15))).mod(uint(OP.paraCo)).equal(uint(0))).and(los(h, 12).lessThan(OP.paraSzansa)), () => {
          emitujPare(x, v.add(kierLos(los(h, 0), los(h, 20)).mul(35)), fv(a.w.mul(2.2)), 1, fv(exp(wiek.div(-OP.tauWrzenia)).mul(0.35)), g, h);
        });
      });
    }).Else(() => {
      // Rozbryzg: poślizg po powierzchni z tarciem, porcja przyklejona do skały albo gruntu, potem gaśnie.
      const wiekS = fv(uKlatka.sub(b2.w).div(60));
      If(wiekS.greaterThan(OP.zycieRozbryzgu), () => { wPorcje.element(b).assign(vec4(a.xyz, 0)); Return(); });
      v.mulAssign(Math.exp(-DT / 0.5));
      x.addAssign(v.mul(DT));
      If(b3.w.lessThan(1.5).and(uKulaR.greaterThan(0)), () => {
        const e = v3(x.sub(uGinieC));
        x.assign(uGinieC.add(e.div(max(length(e), 1)).mul(solver.promienSkalyNa(x))));
      });
      If(b3.w.greaterThan(1.5), () => { x.z.assign(max(x.z, uGruntZ.add(2))); });
    });
    wPorcje.element(b).assign(vec4(x, a.w));
    wPorcje.element(b.add(uint(1))).assign(vec4(v, b1.w));
    wPorcje.element(b.add(uint(2))).assign(b2);
    wPorcje.element(b.add(uint(3))).assign(b3);
  })().compute(CAP_PORCJI).setName('wokPalKrople');

  const kZeruj = Fn(() => {
    const q = instanceIndex;
    const b = uv_(uint(4).mul(q));
    wPorcje.element(b).assign(vec4(0));
    wPara.element(b).assign(vec4(0));
    wPara.element(b.add(uint(3))).assign(vec4(0));
  })().compute(Math.max(CAP_PORCJI, CAP_PARY)).setName('wokPalZeruj');

  // ── Rysunek kropel ── instancja = (porcja, kropla). Wierzchołek poza bryłą obcinania, gdy slot pusty (pułapka 16).
  const ukryj = vec4(2, 2, 2, 1);
  const geoKwad = () => {
    const pl = new THREE.PlaneGeometry(2, 2);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = pl.index;
    geo.setAttribute('position', pl.attributes.position);
    return geo;
  };
  const vKc = varyingProperty('vec2', 'vPalKc'); // wzdłuż smugi (w promieniach, ± (1 + s)), w poprzek
  const vKs = varyingProperty('vec4', 'vPalKs'); // szron, krycie, s (pół długości odcinka w promieniach), 0
  const vKe = varyingProperty('vec2', 'vPalKe'); // kierunek smugi na ekranie
  const vKl = varyingProperty('vec3', 'vPalKl'); // kierunek do słońca w widoku
  const matKropli = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: true });
  matKropli.name = 'WokPalKrople';
  matKropli.map = null;
  blendPremul(matKropli);
  const geoKropli = geoKwad();
  geoKropli.instanceCount = CAP_PORCJI * KR;
  matKropli.vertexNode = Fn(() => {
    const id = instanceIndex;
    const q = uv_(id.div(uint(KR)));
    const j = uv_(id.sub(q.mul(uint(KR))));
    const c = vec2(positionGeometry.x, positionGeometry.y).toVar();
    const wy = v4(ukryj);
    const b = uv_(uint(4).mul(q));
    const a = v4(wPorcjeR.element(b));
    const szron = fv(0), krycie = fv(0), sm = fv(0);
    const e1 = vec2(1, 0).toVar();
    If(a.w.greaterThan(0), () => {
      const b1 = v4(wPorcjeR.element(b.add(uint(1))));
      const b2 = v4(wPorcjeR.element(b.add(uint(2))));
      const b3 = v4(wPorcjeR.element(b.add(uint(3))));
      const teraz = fv(uKlatka.add(uTau.mul(60)));
      const wiek = fv(max(teraz.sub(b1.w).div(60), 0));
      const h = uv_(hasz(uint(b3.z).mul(uint(KR)).add(j).add(uint(977))));
      const kier = v3(kierLos(los(h, 0), los(h, 10)));
      const masa = fv(float(1).sub(float(OP.odparowanie).mul(float(1).sub(exp(wiek.div(-OP.tauWrzenia))))));
      const bryla = fv(float(1).sub(smoothstep(0, OP.tauBryly * 2, wiek)));
      // Kropla: masa porcji / KR, w bryle większa (nachodzą na siebie: jedna struga płynu).
      const rK = fv(a.w.mul(Math.pow(KR, -1 / 3)).mul(los(h, 20).mul(0.6).add(0.7)).mul(masa.pow(1 / 3)).mul(bryla.mul(OP.brylaWzrost).add(1)));
      const rozl = fv(float(OP.vRozlotu * OP.tauRozlotu).mul(float(1).sub(exp(max(wiek.sub(OP.tauBryly), 0).div(-OP.tauRozlotu)))));
      const off = v3(kier.mul(a.w.mul(los(h, 5).mul(0.35).add(0.25)).mul(float(1).sub(bryla.mul(0.7))).add(rozl.mul(los(h, 15).mul(0.5).add(0.5)))));
      // Struga: wzdłuż kierunku wylotu kropla rozciąga się z wiekiem (przewężenia i bryły na długości strugi).
      off.addAssign(b2.xyz.mul(los(h, 25).sub(0.5).mul(min(wiek, 1.2).mul(60))));
      szron.assign(smoothstep(OP.tauZamarzania * 0.3, OP.tauZamarzania, wiek));
      krycie.assign(1);
      If(b2.w.greaterThanEqual(0), () => {
        // Korona rozbryzgu po płaszczyźnie stycznej, wysokość łukiem, potem gaśnie. Przy szybkim uderzeniu większość paruje.
        const wiekS = fv(max(teraz.sub(b2.w).div(60), 0));
        const n = v3(b2.xyz);
        const t1 = v3(normalize(cross(n, mix(vec3(1, 0, 0), vec3(0, 0, 1), float(abs(n.z).lessThan(0.9))))));
        const t2 = v3(cross(n, t1));
        const ang = fv(los(h, 10).mul(2 * Math.PI));
        const rad = fv(min(b3.x.mul(OP.vKorony * 0.35), OP.koronaMax).mul(float(1).sub(exp(wiekS.div(-0.35)))).mul(los(h, 0).mul(0.6).add(0.4)));
        const wys = fv(b3.x.mul(0.015).mul(sin(min(wiekS.div(0.9), 1).mul(Math.PI))).mul(los(h, 25)));
        off.assign(t1.mul(cos(ang)).add(t2.mul(sin(ang))).mul(rad).add(n.mul(wys.add(rK))));
        const par = fv(smoothstep(OP.paraUderzenia[0], OP.paraUderzenia[1], b3.x));
        krycie.assign(sqrt(max(float(1).sub(wiekS.div(OP.zycieRozbryzgu)), 0)).mul(float(1).sub(par.mul(0.45))));
        // Rozlana warstwa i bryzgi, nie bryły: pełne krople korony z bliska wyglądały jak białe kule na skale.
        rK.mulAssign(OP.kroplaKorony);
      });
      const xd = v3(a.xyz.add(b1.xyz.mul(uTau)).add(off));
      const vV = v3(modelViewMatrix.mul(vec4(xd, 1)).xyz);
      const dist = fv(max(vV.z.negate(), 1));
      const px = fv(rK.mul(uPxSkala).div(dist));
      const f = fv(max(float(1), float(MIN_PX).div(max(px, 1e-4))));
      const R = fv(rK.mul(f));
      // Smuga: ruch w czasie T_SMUGI rzucony na ekran (pochodna x / z, wzór spalanie.js). Spadek prosto od kamery daje kroplę, z boku strugę.
      // Względem zbiornika w locie (struga od wyrwy, także w spadającym zbiorniku), po rozbryzgu względem skały.
      const vZb = v3(wStanR.element(S(uint(b3.y), 1)).xyz.mul(float(b2.w.lessThan(0))));
      const vd = v3(modelViewMatrix.mul(vec4(b1.xyz.sub(vZb), 0)).xyz);
      const sd = vec2(0).toVar();
      sd.assign(vd.xy.sub(vV.xy.mul(vd.z.div(vV.z))));
      const ls = fv(length(sd));
      If(ls.greaterThan(1e-3), () => { e1.assign(sd.div(ls)); });
      sm.assign(min(ls.mul(T_SMUGI * 0.5).div(R), SMUGA_MAX));
      krycie.mulAssign(float(1).div(f.mul(f).mul(sm.mul(0.35).add(1))));
      const e2 = vec2(e1.y.negate(), e1.x);
      const cw = vec2(c.x.mul(sm.add(1)), c.y).toVar();
      wy.assign(cameraProjectionMatrix.mul(vec4(vV.xy.add(e1.mul(cw.x.mul(R))).add(e2.mul(cw.y.mul(R))), vV.z, 1)));
      c.assign(cw);
    });
    vKc.assign(c);
    vKe.assign(e1);
    vKs.assign(vec4(szron, krycie, sm, 0));
    vKl.assign(normalize(modelViewMatrix.mul(vec4(uSlonce, 0)).xyz));
    return wy;
  })();
  matKropli.fragmentNode = Fn(() => {
    // Kapsuła-impostor (kula rozciągnięta wzdłuż smugi): normalna z odległości od odcinka, odblask słońca (płyn gładki, szron szorstki),
    // prześwit bursztynu pod słońce, ciemna obwódka (płyn odbija czarne niebo).
    const q = vec2(max(abs(vKc.x).sub(vKs.z), 0).mul(sign(vKc.x)), vKc.y).toVar();
    const r2 = fv(dot(q, q));
    const nz = fv(sqrt(max(float(1).sub(r2), 0)));
    const ns = vec2(vKe.mul(q.x).add(vec2(vKe.y.negate(), vKe.x).mul(q.y))).toVar();
    const N = v3(vec3(ns.x, ns.y, nz));
    const Ls = v3(vKl);
    const szron = fv(vKs.x);
    const dif = fv(max(dot(N, Ls), 0));
    const Hh = v3(normalize(Ls.add(vec3(0, 0, 1))));
    const ndh = fv(max(dot(N, Hh), 0));
    const pot = fv(mix(160, 14, szron));
    const odbl = fv(exp(pot.mul(max(float(1).sub(ndh), 0)).negate()).mul(mix(5, 0.35, szron)));
    const brzeg = fv(float(1).sub(nz));
    const plyn = vec3(...BARWA_PLYNU), szr = vec3(...BARWA_SZRONU);
    const kol = v3(mix(plyn, szr, szron));
    const przes = fv(max(Ls.z.negate(), 0).mul(nz).mul(float(1).sub(szron)));
    const sw = swiatlo ? swiatlo() : null;
    const uSlonceKol = sw ? uSlonceKolG.mul(sw.slonce) : uSlonceKolG; // AGENT: hak światła gry (maska słońca), w demie sam uniform
    const uOtocz = sw ? uOtoczG.mul(sw.otoczenie) : uOtoczG;
    const rgb = v3(kol.mul(uOtocz.add(uSlonceKol.mul(dif.mul(mix(0.55, 1, szron)))).mul(float(1).sub(brzeg.mul(0.6).mul(float(1).sub(szron))))).add(uSlonceKol.mul(odbl)).add(plyn.mul(uSlonceKol).mul(przes.mul(2.2))));
    const al = fv(float(1).sub(smoothstep(0.82, 1, r2)).mul(vKs.y).mul(mix(0.82, 0.8, szron)));
    return vec4(rgb.mul(uMoc).mul(al), al);
  })();
  const meshKropli = new THREE.Mesh(geoKropli, matKropli);
  meshKropli.name = 'WokPalKrople';
  meshKropli.frustumCulled = false;
  meshKropli.renderOrder = 12;

  // ── Rysunek pary ── kłąb: środek x0 + v t + ½ g t², promień r0 + v_r t, krycie ∝ (r0 / r)² (rozprężanie w próżni), gaśnie z wiekiem.
  const vPc = varyingProperty('vec2', 'vPalPc');
  const vPk = varyingProperty('vec4', 'vPalPk'); // barwa od słońca (premul.) + krycie
  const vPo = varyingProperty('vec3', 'vPalPo'); // barwa od otoczenia (premul.): maska słońca gry mnoży je osobno we fragmencie
  const vPz = varyingProperty('float', 'vPalPz');
  const matPary = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: true });
  matPary.name = 'WokPalPara';
  matPary.map = null;
  blendPremul(matPary);
  const geoPary = geoKwad();
  geoPary.instanceCount = CAP_PARY;
  matPary.vertexNode = Fn(() => {
    const b = uv_(uint(4).mul(instanceIndex));
    const c = vec2(positionGeometry.x, positionGeometry.y).toVar();
    const wy = v4(ukryj);
    const s3 = v4(wParaR.element(b.add(uint(3))));
    const rodz = fv(s3.x);
    const kol = v4(vec4(0));
    const kolO = v3(vec3(0));
    If(rodz.greaterThan(0.5), () => {
      const s0 = v4(wParaR.element(b));
      const s1 = v4(wParaR.element(b.add(uint(1))));
      const s2 = v4(wParaR.element(b.add(uint(2))));
      const jeden = (r) => fv(float(1).sub(min(abs(rodz.sub(r)), 1)));
      const zycie = fv(jeden(1).mul(ZYCIE_PARY[1]).add(jeden(2).mul(ZYCIE_PARY[2])).add(jeden(3).mul(ZYCIE_PARY[3])));
      const vR = fv(jeden(1).mul(V_PARY[1]).add(jeden(2).mul(V_PARY[2])).add(jeden(3).mul(V_PARY[3]).mul(s2.w.mul(0.5).add(0.6))));
      const t = fv(uKlatka.add(uTau.mul(60)).sub(s0.w).div(60));
      If(t.greaterThanEqual(0).and(t.lessThan(zycie)), () => {
        const u = fv(t.div(zycie));
        const xc = v3(s0.xyz.add(s1.xyz.mul(t)).add(s2.xyz.mul(t.mul(t).mul(0.5))));
        const R = fv(s1.w.add(vR.mul(t)));
        const vV = v3(modelViewMatrix.mul(vec4(xc, 1)).xyz);
        const dist = fv(max(vV.z.negate(), 1));
        const px = fv(R.mul(uPxSkala).div(dist));
        const f = fv(max(float(1), float(1.2).div(max(px, 1e-4))));
        const r0R = fv(s1.w.div(R));
        const al = fv(s2.w.mul(0.3).mul(r0R.mul(r0R)).mul(float(1).sub(u)).mul(smoothstep(0, 0.06, u).mul(0.7).add(0.3)).div(f.mul(f)));
        wy.assign(cameraProjectionMatrix.mul(vec4(vV.xy.add(c.mul(R.mul(f))), vV.z, 1)));
        // Mgiełka w świetle słońca i otoczenia; świeża para przy płynie z odrobiną bursztynu.
        const Ls = v3(normalize(modelViewMatrix.mul(vec4(uSlonce, 0)).xyz));
        const barwa = v3(mix(vec3(...BARWA_PLYNU).mul(1.6), vec3(...BARWA_PARY), smoothstep(0, 0.25, u).mul(0.35).add(0.65)).mul(uMoc).mul(al));
        kol.assign(vec4(barwa.mul(uSlonceKolG.mul(Ls.z.mul(0.25).add(0.55))), al));
        kolO.assign(barwa.mul(uOtoczG.mul(2.5)));
      });
    });
    vPc.assign(c);
    vPk.assign(kol);
    vPo.assign(kolO);
    vPz.assign(s3.y);
    return wy;
  })();
  matPary.fragmentNode = Fn(() => {
    const r2 = fv(dot(vPc, vPc));
    const k = fv(max(float(1).sub(r2), 0));
    // Kłąb nieregularny: dwie fale po kącie z ziarnem kłębu (bez tekstury).
    const ang = fv(atan(vPc.y, vPc.x.add(1e-4)));
    const fala = fv(clamp(ang.mul(3).add(vPz).sin().mul(0.18).add(ang.mul(5).sub(vPz.mul(1.7)).sin().mul(0.12)).add(0.85), 0.5, 1.2));
    const w = fv(k.mul(k).mul(fala));
    const sw = swiatlo ? swiatlo() : null; // AGENT: hak światła gry (maska słońca czyta piksel ekranu: tylko we fragmencie)
    const rgb = v3(sw ? vPk.rgb.mul(sw.slonce).add(vPo.mul(sw.otoczenie)) : vPk.rgb.add(vPo));
    return vec4(rgb.mul(w), vPk.a.mul(w));
  })();
  const meshPary = new THREE.Mesh(geoPary, matPary);
  meshPary.name = 'WokPalPara';
  meshPary.frustumCulled = false;
  meshPary.renderOrder = 13;

  // ── Strona CPU ──
  const zbiorniki = []; // { nazwa, od, n, baza, budzet, wl }
  let wypiek = null, doZerowania = false, ileWezZb = 0;

  /**
   * Scena wczytana: zbiorniki z części wypieku (budynki: [{ start, n, nazwa }], nazwa P-1…), maski spoczynku, próbki, budżet z objętości wnętrza.
   * Wnętrze z obrysu węzłów części (walec o osi z), więc działa przy każdym dx. Wszystkie zbiorniki włączone (demo): gra wyłącza je do HP 0 (`wlacz`).
   */
  function wczytaj(w, budynki = []) {
    wypiek = w;
    zbiorniki.length = 0;
    uDx.value = w.dx;
    uG0.value = Math.abs(w.g?.[2] ?? w.g ?? 400) || 400;
    const zbW = aZbW.array, prob = aProbki.array;
    zbW.fill(0);
    prob.fill(0);
    let baza = 0;
    for (const c of budynki) {
      if (!czyZbiornik(c.nazwa) || zbiorniki.length >= ZB_MAX) continue;
      if (baza + c.n > CAP_WEZ_ZB) { console.warn('[paliwo] za dużo węzłów zbiorników', c.nazwa); break; }
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = c.start; i < c.start + c.n; i++) {
        zbW[baza + i - c.start] = (w.maska[i] & MASKA_SPOCZ) >>> 0;
        x0 = Math.min(x0, w.pos[3 * i]); x1 = Math.max(x1, w.pos[3 * i]);
        y0 = Math.min(y0, w.pos[3 * i + 1]); y1 = Math.max(y1, w.pos[3 * i + 1]);
        z0 = Math.min(z0, w.pos[3 * i + 2]); z1 = Math.max(z1, w.pos[3 * i + 2]);
      }
      const zb = { r: 0.5 * (x1 - x0 + w.dx), z0: z0 - 0.5 * w.dx, z1: z1 + 0.5 * w.dx };
      const k = zbiorniki.length;
      const ileP = Math.min(PROBKI, c.n);
      for (let q = 0; q < ileP; q++) prob[k * PROBKI + q] = c.start + Math.floor(((q + 0.5) * c.n) / ileP);
      const z = { nazwa: c.nazwa, od: c.start, n: c.n, baza, budzet: budzetPorcji(zb, w.dx), wl: true, zapalony: false, ileP, x0, x1, y0, y1 };
      zbiorniki.push(z);
      baza += c.n;
    }
    ileWezZb = baza;
    for (let k = 0; k < ZB_MAX; k++) {
      const z = zbiorniki[k];
      daneZb[k].set(z ? z.od : 0, z ? z.n : 0, z ? z.budzet : 0, z?.wl ? 1 : 0);
      daneZb[ZB_MAX + k].set(z ? z.baza : 1e9, z ? z.ileP : 0, 0, 0);
    }
    uIleZb.value = zbiorniki.length;
    uIleWez.value = ileWezZb;
    aZbW.needsUpdate = true;
    aProbki.needsUpdate = true;
    aStan.array.fill(0);
    aStan.needsUpdate = true;
    aLicz.array.fill(0);
    aLicz.needsUpdate = true;
    doZerowania = true;
  }

  /** Zbiornik (nazwa części) wylewa albo nie. Gra: wyłączone do HP 0. Zapalony nie wylewa nigdy (`zapal`). */
  function wlacz(nazwa, wl = true) {
    const k = zbiorniki.findIndex((z) => z.nazwa === nazwa);
    if (k < 0) return false;
    zbiorniki[k].wl = !!wl && !zbiorniki[k].zapalony;
    daneZb[k].w = zbiorniki[k].wl ? 1 : 0;
    return zbiorniki[k].wl;
  }
  function wlaczWszystkie(wl = true) { for (const z of zbiorniki) wlacz(z.nazwa, wl); }
  /** Punkt (x, y) układu węzłów nad zbiornikiem (rzut obrysu z wczytania, z zapasem): gra pokazuje płyn przed HP 0 dopiero od trafienia zbiornika. */
  function trafia(x, y, zapas = 0) {
    for (const z of zbiorniki) if (x >= z.x0 - zapas && x <= z.x1 + zapas && y >= z.y0 - zapas && y <= z.y1 + zapas) return true;
    return false;
  }
  /** Zbiornik w ogniu (gra: reakcja łańcuchowa albo pęknięcie pod ostrzałem gracza przed HP 0): płynu z niego nie ma, to osobna ścieżka ognia. Do wczytania sceny. */
  function zapal(nazwa) {
    const k = zbiorniki.findIndex((z) => z.nazwa === nazwa);
    if (k < 0) return false;
    zbiorniki[k].zapalony = true;
    return !wlacz(nazwa, false);
  }

  /** Po kroku solvera (ten sam numer klatki co jego zdarzenia). Pierwszy krok po wczytaniu czyści pierścienie kernelem. */
  function krok(renderer) {
    if (!zbiorniki.length) return;
    uKlatka.value = solver.fKlatka;
    if (doZerowania) { renderer.compute(kZeruj); doZerowania = false; }
    renderer.compute(kZbiornik);
    renderer.compute(kKrawedz);
    renderer.compute(kKrople);
  }

  /**
   * Przed rysunkiem: chwila między krokami, skala px (½ · wysokość kadru · P[1][1] kamery perspektywy), kierunek do słońca w układzie węzłów.
   * Siatki rysują się tylko ze zbiornikami w scenie i przy `widoczne` (gra: od HP 0 w kadrze, do zamrożenia ruin).
   */
  function klatka(camera, tau, wysokoscKadru, slonce = null, widoczne = true) {
    uTau.value = tau;
    uKlatka.value = solver.fKlatka;
    uPxSkala.value = 0.5 * wysokoscKadru * camera.projectionMatrix.elements[5];
    if (slonce) uSlonce.value.copy(slonce).normalize();
    const wid = widoczne && zbiorniki.length > 0;
    meshKropli.visible = wid;
    meshPary.visible = wid;
  }

  /** Siatki do sceny obrazu przed jej rozgrzewką (widoczne przy kompilacji, pułapka: siatka schowana wypada z compileAsync). */
  function polacz(scena) { scena.add(meshKropli, meshPary); }

  async function rozgrzej(renderer) {
    for (const k of [kZbiornik, kKrawedz, kKrople, kZeruj]) await renderer.computeAsync(k, [0, 1, 1]);
  }

  return {
    wczytaj, wlacz, wlaczWszystkie, zapal, trafia, krok, klatka, polacz, rozgrzej,
    get zbiorniki() { return zbiorniki.map((z) => ({ ...z })); },
    get ileWezlowZbiornikow() { return ileWezZb; },
    kernele: { kZbiornik, kKrawedz, kKrople, kZeruj },
    siatki: () => [meshKropli, meshPary],
    uniformy: { uBezwl, uMoc, uSlonce, uSlonceKol: uSlonceKolG, uOtocz: uOtoczG, uKlatka, uTau },
    atrybuty: { licz: aLicz, porcje: aPorcje, para: aPara, stan: aStan, zbW: aZbW },
    stale: { CAP_PORCJI, CAP_PARY, NS, L_ZBIOR, L_PORCJE, L_PARA },
  };
}

/** Kolor już pomnożony przez alfę: (ONE, ONE − alfa), wyjście bez premultiplyAlpha (pułapki 13, 43). */
function blendPremul(m) {
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.premultipliedAlpha = false;
  m.forceSinglePass = true;
}
