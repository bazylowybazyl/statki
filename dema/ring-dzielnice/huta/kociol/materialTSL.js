// HUTA — KOCIOŁ: MATERIAŁ STREFY HUTY (wzorzec wyglądu; jeden graf TSL na wszystkie kotły).
//
// Powierzchnia = farba albo stal na PŁYTACH PANCERNYCH: szwy o stałej szerokości w jednostkach świata, fazy przy szwach
// (normalna odchylona — krawędź od słońca jaśniejsza, od cienia ciemniejsza), nity w narożach, odcień płyty, odpryski farby
// przy krawędziach, brud w szwach, zacieki na ścianach, okopcenie przy żarze. Wzory nie używają pochodnych ekranu:
// szczegół gaśnie z wielkością na ekranie (`px` / odległość) — bez mrugania przy oddaleniu.
// NAPISY z atlasu szablonów (`napisy.js`): próg na miękkim kryciu z szumem — ostry brzeg i wytarcia przy każdym zbliżeniu.
// ŚWIATŁO w układzie komory, analitycznie (bez świateł sceny): słońce z cieniem naczynia i pomostu (`vesselShadow`), cieniem
// przypór na płaszczu i cieniem wyposażenia na pomoście (pudła z bryły), niebo × zacienienie wierzchołka, żar kuli (światło
// na ściankach zwróconych do studni i poświata na koronie), plamy światła lamp (obrzeże, maszty, oprawy pod koroną), żar
// linii pod naczyniem. Emisja HDR tylko tam, gdzie coś świeci: klosze lamp, szczeliny emiterów, gardziel, stal stożka
// rozgrzana metalem w leju.
//
// EGZEMPLARZE: wartości kotła (kamera w jego układzie, stan lamp, żar, numer i metal) siedzą w `userData.kociol` siatki
// i wchodzą przez uniformy obiektu (`onObjectUpdate`) — trzy kotły baterii rysują się jednym grafem i jednym pipeline'em.
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, If, abs, atan, attribute, cameraProjectionMatrix, clamp, cos, cross, dot, float, floor, fract, length, max, min, mix,
  modelViewMatrix, normalize, pow, reflect, sign, sin, smoothstep, texture, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { hash21, noise3 } from '../wytop/wspolneTSL.js';
import { lineLight, vesselShadow } from '../formowanie/swiatloLinii.js';
import { HALA } from '../formowanie/geometria.js';
import { KORONA, MASZTY, PODSWIETLENIE, PRZYPORY, RODZ, U_OBW } from './bryla.js';
import { NAPISY } from './napisy.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/** Stan egzemplarza (domyślny — siatka bez `userData.kociol`). Wektory od zer (pułapka 46). */
export function createVesselState() {
  return {
    cam: new THREE.Vector3(0, 3000, 0),            // kamera w układzie komory (1:1)
    stan: new THREE.Vector4(0, 0, 0, 0),           // taśma jedzie, grzanie cewek, grawitacja, generator 0 g (0…1)
    zar: new THREE.Vector4(0, 0, 0, 0),            // moc światła kuli, wysokość źródła [y], żar ścian leja 0…1, żar gardzieli 0…1
    swiatlo: new THREE.Vector4(0, 0, 0, 0),        // barwa światła kuli (rgb), promień źródła [j.]
    egz: new THREE.Vector4(0, 0, 0, 0),            // cyfra numeru (0…9), metal (0 stal, 1 miedź, 2 glin), 0, ziarno wzoru
    przes: new THREE.Vector3(0, 0, 0)              // początek kotła w układzie linii (światło żaru linii)
  };
}
const DEFAULT_STATE = createVesselState();
/** Stan kotła dla obiektu (siatka albo przodek z `userData.kociol`). */
export function vesselStateOf(object) {
  for (let o = object; o; o = o.parent) {
    const k = o.userData && o.userData.kociol;
    if (k) return k;
  }
  return DEFAULT_STATE;
}

/** Uniformy wspólne wszystkich kotłów (słońce, czas, skala ekranu, strojenie). */
export function createVesselGlobals() {
  return {
    sunDir: uniform(new THREE.Vector3(0, 0, 0)),
    sunColor: uniform(new THREE.Vector3(0, 0, 0)),
    ambient: uniform(new THREE.Vector3(0, 0, 0)),
    time: uniform(0),
    px: uniform(1000),                                         // px na jednostkę × odległość (wysokość ekranu / 2 / tg(fov / 2))
    // strojenie: poświata żaru na koronie, światło żaru na ściankach, jasność lamp, plamy światła lamp
    tune: uniform(new THREE.Vector4(1, 1, 1, 1))
  };
}

const step01 = (x) => clamp(x.mul(1e6), 0.0, 1.0);

/**
 * Materiał kotła. `atlas` — tekstura napisów, `shadowBoxes` — pudła cienia z bryły, `line` — { U, LU } uniformy żaru linii
 * (opcjonalnie; bez nich spód naczynia nie dostaje światła pasma).
 */
export function createVesselMaterial({ G, atlas, shadowBoxes = [], line = null }) {
  const vP = varyingProperty('vec3', 'vKoP');
  const vN = varyingProperty('vec3', 'vKoN');
  const vC = varyingProperty('vec3', 'vKoC');
  const vK = varyingProperty('vec2', 'vKoK');
  const vU = varyingProperty('vec3', 'vKoU');
  const vD = varyingProperty('vec4', 'vKoD');
  const F1 = (e) => { const v = float(0.0).toVar(); v.assign(e); return v; };
  const V2 = (e) => { const v = vec2(0.0).toVar(); v.assign(e); return v; };
  const V3 = (e) => { const v = vec3(0.0).toVar(); v.assign(e); return v; };
  // uniformy obiektu
  const per = (init, key) => uniform(init).onObjectUpdate(({ object }) => vesselStateOf(object)[key]);
  const uCam = per(new THREE.Vector3(0, 0, 0), 'cam');
  const uStan = per(new THREE.Vector4(0, 0, 0, 0), 'stan');
  const uZar = per(new THREE.Vector4(0, 0, 0, 0), 'zar');
  const uSw = per(new THREE.Vector4(0, 0, 0, 0), 'swiatlo');
  const uEgz = per(new THREE.Vector4(0, 0, 0, 0), 'egz');
  const uPrz = per(new THREE.Vector3(0, 0, 0), 'przes');

  const vertex = Fn(() => {
    const p = attribute('position', 'vec3');
    vP.assign(p);
    vN.assign(attribute('aN', 'vec3'));
    vC.assign(attribute('aC', 'vec3'));
    vK.assign(attribute('aK', 'vec2'));
    vU.assign(attribute('aU', 'vec3'));
    vD.assign(attribute('aD', 'vec4'));
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(p, 1.0)));
  })();

  const fragment = Fn(() => {
    const P = V3(vP);
    const toCam = V3(uCam.sub(P));
    const dist = F1(max(length(toCam), 1.0));
    const V = V3(toCam.div(dist));
    const Ng = V3(normalize(vN));
    const flip = F1(sign(dot(Ng, V).add(1e-5)));
    const L = G.sunDir;
    const kind = F1(floor(vK.x.add(0.5)));
    const par = F1(vK.y);
    const is = (k) => F1(float(1.0).sub(min(abs(kind.sub(k)), 1.0)));
    const isPaint = is(RODZ.farba);
    const isSteel = is(RODZ.stal);
    const isCone = is(RODZ.stozek);
    const isHaz = is(RODZ.pasy);
    const isLamp = is(RODZ.lampa);
    const isGlass = is(RODZ.szklo);
    const isFin = is(RODZ.zebra);
    const isPipe = is(RODZ.rura);
    const isBore = is(RODZ.dysza);
    const isBlack = is(RODZ.czern);
    const rev = F1(step01(vU.z.sub(1.5)));
    const ao = F1(clamp(vU.z.sub(rev.mul(2.0)), 0.0, 1.0));
    const u = F1(vU.x);
    const v = F1(vU.y);
    // px na jednostkę świata w tym punkcie (szczegół mniejszy od piksela gaśnie)
    const ppu = F1(G.px.div(dist));
    const rho = F1(max(length(P.xz), 1.0));
    const phi = F1(atan(P.z, P.x));
    // napis: próbka atlasu przed gałęziami (komórka przesunięta o numer kotła albo metal)
    const variant = F1(floor(vD.w.add(0.5)));
    const isDigit = F1(float(1.0).sub(min(abs(variant.sub(1.0)), 1.0)));
    const isMetal = F1(float(1.0).sub(min(abs(variant.sub(2.0)), 1.0)));
    const uvA = V2(vec2(vD.x.add(isDigit.mul(uEgz.x).mul(NAPISY.digitStep)), vD.y.add(isMetal.mul(uEgz.y).mul(NAPISY.metalStep))));
    const cov = F1(texture(atlas, uvA).r);

    // --- układ styczny (ta sama reguła co współrzędne płyt w bryle) ----------------------------------------------------
    const top = F1(step01(abs(Ng.y).sub(0.7)));
    const hl = F1(max(length(vec2(Ng.x, Ng.z)), 1e-4));
    const Tp = V3(mix(vec3(Ng.z.div(hl), 0.0, Ng.x.negate().div(hl)), vec3(1.0, 0.0, 0.0), top));
    const Bp = V3(mix(vec3(0.0, 1.0, 0.0), vec3(0.0, 0.0, 1.0), top));
    const Tr = V3(vec3(P.z.negate().div(rho), 0.0, P.x.div(rho)));
    const Br = V3(cross(Ng, Tr));
    const T = V3(mix(Tp, Tr, rev));
    const Bt = V3(mix(Bp, Br, rev));

    // --- szumy -----------------------------------------------------------------------------------------------------------
    const fineK = F1(clamp(ppu.mul(4.0).sub(0.5), 0.0, 1.0));
    const nA = F1(noise3(P.mul(0.019).add(uEgz.w)));
    // drobny szum odprysków: dwie oktawy (plamki ~2,4 j. i ~0,9 j.), gaśnie poniżej ~1 px na plamkę
    const fineK2 = F1(clamp(ppu.mul(1.6).sub(0.4), 0.0, 1.0));
    // (dziedziny oktaw obrócone względem siebie — bez kratki szumu wzdłuż osi; trzecia oktawa ~0,35 j. tylko z bliska)
    const Pr1 = V3(vec3(P.x.mul(0.8).add(P.z.mul(0.6)), P.y, P.z.mul(0.8).sub(P.x.mul(0.6))));
    const Pr2 = V3(vec3(P.x.mul(0.6).sub(P.z.mul(0.8)), P.y.add(P.x.mul(0.3)), P.z.mul(0.6).add(P.x.mul(0.8))));
    // (koszt: oktawa liczy się tylko wtedy, gdy ma wagę — z daleka zostaje sam szum plam; zacieki tylko na ścianach i stożku)
    const kD = F1(clamp(ppu.mul(0.9).sub(0.3), 0.0, 1.0));
    const kE = F1(clamp(ppu.mul(0.5).sub(0.8), 0.0, 1.0));
    const nB = float(0.5).toVar();
    const nD = float(0.5).toVar();
    const nE = float(0.5).toVar();
    const nC = float(0.0).toVar();
    If(fineK2.greaterThan(0.0), () => { nB.assign(mix(float(0.5), noise3(P.mul(0.42).add(11.3)), fineK2)); });
    If(kD.greaterThan(0.0), () => { nD.assign(mix(float(0.5), noise3(Pr1.mul(1.13).add(vec3(5.1, 9.7, 2.3))), kD)); });
    If(kE.greaterThan(0.0), () => { nE.assign(mix(float(0.5), noise3(Pr2.mul(2.9).add(vec3(1.7, 4.2, 8.8))), kE)); });
    If(top.lessThan(0.5).or(isCone.greaterThan(0.5)), () => { nC.assign(noise3(vec3(u.mul(0.13), v.mul(0.0075), 2.0))); });

    // --- płyty: szwy, fazy, nity -----------------------------------------------------------------------------------------
    const ap = F1(abs(par));
    const plated = F1(max(max(isPaint, isSteel), isCone));
    const hasPl = F1(step01(ap.sub(0.5)).mul(plated));
    const su = F1(max(floor(ap.div(1000.0)), 1.0));
    const sv = F1(max(ap.sub(su.mul(1000.0)), 1.0));
    const row = F1(floor(v.div(sv)));
    const uo = F1(u.add(step01(par).mul(row.sub(floor(row.mul(0.5)).mul(2.0))).mul(su).mul(0.5)));
    const cu = F1(uo.div(su));
    const fu = F1(fract(cu));
    const fv = F1(fract(v.div(sv)));
    const du = F1(min(fu, float(1.0).sub(fu)).mul(su));
    const dv = F1(min(fv, float(1.0).sub(fv)).mul(sv));
    const dm = F1(min(du, dv));
    const WS = 1.1;
    const WB = 4.0;
    const wEff = F1(max(float(WS), float(0.85).div(ppu)));
    const seamK = F1(float(WS).div(wEff));
    const seam = F1(float(1.0).sub(smoothstep(wEff.mul(0.4), wEff, dm)).mul(hasPl));
    const bevK = F1(clamp(ppu.mul(WB * 0.5), 0.0, 1.0).mul(hasPl));
    const mu = F1(float(1.0).sub(smoothstep(wEff, wEff.add(WB), du)));
    const mv = F1(float(1.0).sub(smoothstep(wEff, wEff.add(WB), dv)));
    const sgu = F1(sign(fu.sub(0.5)));
    const sgv = F1(sign(fv.sub(0.5)));
    const gu = F1(sgu.negate().mul(mu).mul(bevK).mul(0.85));
    const gv = F1(sgv.negate().mul(mv).mul(bevK).mul(0.85));
    const edgeZone = F1(float(1.0).sub(smoothstep(0.0, 9.0, dm)).mul(hasPl));
    const tint = F1(mix(float(1.0), hash21(vec2(floor(cu), row).add(3.7)).mul(0.16).add(0.92), hasPl));
    // nity w narożach płyt (płyty ≥ 40 j.), gasną poniżej ~2 px
    const bx = F1(du.sub(8.0));
    const by = F1(dv.sub(8.0));
    const br = F1(max(length(vec2(bx, by)), 0.3));
    const boltK = F1(clamp(ppu.mul(2.2).sub(0.8), 0.0, 1.0).mul(hasPl).mul(step01(min(su, sv).sub(39.0))));
    const bolt = F1(float(1.0).sub(smoothstep(1.3, 2.1, br)).mul(boltK));
    const boltRim = F1(smoothstep(0.5, 1.3, br).mul(bolt));
    gu.addAssign(bx.div(br).mul(sgu).mul(boltRim).mul(0.9));
    gv.addAssign(by.div(br).mul(sgv).mul(boltRim).mul(0.9));

    // --- barwy ---------------------------------------------------------------------------------------------------------------
    const wallK = F1(float(1.0).sub(top));
    // farba: odcień płyty, plamy, zacieki na ścianach, odpryski do podkładu przy krawędziach płyt
    const streak = F1(smoothstep(0.52, 0.86, nC).mul(wallK));
    // odpryski: rzadkie plamki w polu płyty (~4 %), gęściej przy samej krawędzi płyty
    const edgeChip = F1(float(1.0).sub(smoothstep(0.0, 5.0, dm)).mul(hasPl));
    const chip = F1(smoothstep(0.68, 0.72, nB.mul(0.3).add(nD.mul(0.4)).add(nE.mul(0.3)).add(edgeChip.mul(0.13))).mul(kD));
    const paint0 = V3(vC.mul(tint).mul(nA.mul(0.26).add(0.84)));
    const paint1 = V3(mix(paint0, paint0.mul(vec3(0.74, 0.66, 0.56)), streak.mul(0.7)));
    // pod farbą: podkład tlenkowy (czerwonobrunatny), miejscami goła ciemna stal
    const under = V3(mix(vec3(0.13, 0.048, 0.034), vec3(0.05, 0.047, 0.045), smoothstep(0.4, 0.6, nA)));
    // stal: plamy, rdzawy nalot
    const rust = F1(smoothstep(0.5, 0.85, nB.mul(0.4).add(nA.mul(0.3)).add(nD.mul(0.3))).mul(fineK2));
    const steel = V3(mix(vC.mul(tint).mul(nA.mul(0.35).add(0.8)), vec3(0.12, 0.065, 0.038), rust.mul(0.3)));
    // stal stożka: przebarwienie cieplne ku gardzieli, rdzawe smugi po tworzącej
    const tk = F1(float(1.0).sub(smoothstep(-700.0, -380.0, P.y)));
    const cone0 = V3(mix(vC.mul(tint).mul(nA.mul(0.5).add(0.7)), vec3(0.05, 0.04, 0.065), tk.mul(0.5)));
    const cone = V3(mix(cone0, vec3(0.11, 0.05, 0.025), smoothstep(0.45, 0.8, nC).mul(0.5)));
    // pasy ostrzegawcze (krawędź wygładzona do piksela)
    const period = F1(max(par, 1.0));
    const tri = F1(abs(fract(u.add(v).div(period)).sub(0.5)).mul(2.0));
    const eH = F1(clamp(float(1.0).div(ppu.mul(period)), 0.02, 0.5));
    const stripe = F1(smoothstep(float(0.5).sub(eH), float(0.5).add(eH), tri));
    const haz = V3(mix(vec3(0.014, 0.014, 0.016), vC, stripe).mul(nA.mul(0.25).add(0.85)));
    // żebra radiatora (w poprzek v)
    const triF = F1(abs(fract(v.div(period)).sub(0.5)).mul(2.0));
    const gapF = F1(smoothstep(float(0.5).sub(eH), float(0.5).add(eH), triF));
    const fin = V3(vC.mul(mix(float(1.0), float(0.18), gapF)).mul(nA.mul(0.3).add(0.85)));
    // rura w izolacji z opaskami (wzdłuż v)
    const fb = F1(fract(v.div(period)));
    const strap = F1(float(1.0).sub(smoothstep(1.5, 2.5, min(fb, float(1.0).sub(fb)).mul(period))).mul(step01(par.sub(0.5))));
    const pipe = V3(mix(vC.mul(nA.mul(0.2).add(0.88)), vec3(0.05, 0.052, 0.058), strap));
    const alb = V3(paint1.mul(isPaint).add(steel.mul(isSteel)).add(cone.mul(isCone)).add(haz.mul(isHaz)).add(fin.mul(isFin))
      .add(pipe.mul(isPipe)).add(vC.mul(isGlass)));
    // napis szablonem (na farbie i stali): próg z szumem — wytarty brzeg; odpryski zdejmują także napis
    const inkId = F1(floor(vD.z.add(0.5)));
    const hasInk = F1(step01(inkId.sub(0.5)).mul(float(1.0).sub(isLamp)));
    const inkI = (k) => F1(float(1.0).sub(min(abs(inkId.sub(k)), 1.0)));
    const inkCol = V3(vec3(0.6, 0.59, 0.55).mul(inkI(1)).add(vec3(0.022, 0.022, 0.025).mul(inkI(2))).add(vec3(0.42, 0.036, 0.022).mul(inkI(3)))
      .add(vec3(0.62, 0.38, 0.03).mul(inkI(4))));
    const inkA = F1(smoothstep(0.38, 0.6, cov.mul(nB.mul(0.4).add(0.8))).mul(hasInk)
      .mul(float(1.0).sub(smoothstep(0.62, 0.9, nA).mul(0.35))).mul(0.93));
    alb.assign(mix(alb, inkCol.mul(nA.mul(0.15).add(0.9)), inkA));
    // odpryski (farba, pasy), szwy, brud przy szwach, nity, zacienione zakamarki
    alb.assign(mix(alb, under, chip.mul(0.85).mul(max(isPaint, isHaz))));
    alb.mulAssign(float(1.0).sub(seam.mul(0.8).mul(seamK)));
    alb.mulAssign(float(1.0).sub(edgeZone.mul(0.14).mul(nA.add(0.4))));
    alb.mulAssign(float(1.0).sub(bolt.mul(0.4)));
    alb.mulAssign(ao.mul(0.25).add(0.75));
    // okopcenie korony i pomostu przy studni (im bliżej żaru, tym ciemniej)
    const topUp = F1(step01(Ng.y.sub(0.5)).mul(step01(P.y.sub(396.0))));
    const soot = F1(float(1.0).sub(smoothstep(float(KORONA.lip - 10), 650.0, rho)).mul(topUp).mul(nA.mul(0.5).add(0.5)));
    alb.mulAssign(float(1.0).sub(soot.mul(0.5)));

    // --- normalna z faz, światło -----------------------------------------------------------------------------------------
    const finG = F1(sign(fract(v.div(period)).sub(0.5)).mul(gapF).mul(float(1.0).sub(gapF)).mul(2.4).mul(isFin).mul(clamp(ppu.mul(period).mul(0.3), 0.0, 1.0)));
    const N = V3(normalize(Ng.sub(T.mul(gu)).sub(Bt.mul(gv.add(finG)))).mul(flip));
    const ndl = F1(max(dot(N, L), 0.0));
    // cień naczynia i pomostu (punkt odsunięty od powierzchni — płaszcz nie leży na brzegu własnego cienia)
    const sv0 = F1(vesselShadow(G, P.add(Ng.mul(sign(dot(Ng, L).add(1e-5))).mul(6.0))));
    // cień przypór na płaszczu i jego osprzęcie: dwie najbliższe przypory (płaszczyzny promieniowe)
    const finZone = F1(step01(rho.sub(570.0)).mul(step01(float(664.0).sub(rho))).mul(step01(P.y.add(322.0))).mul(step01(float(356.0).sub(P.y))));
    const finV = float(1.0).toVar();
    If(finZone.greaterThan(0.5), () => {
      const st = PRZYPORY.step * DEG;
      const k0 = F1(floor(phi.sub(PRZYPORY.off * DEG).div(st)));
      const lxz = V2(vec2(L.x, L.z));
      const pxz = V2(P.xz);
      for (const dk of [0, 1]) {
        const a = F1(k0.add(dk).mul(st).add(PRZYPORY.off * DEG));
        const d = V2(vec2(cos(a), sin(a)));
        const den = F1(lxz.x.mul(d.y).sub(lxz.y.mul(d.x)));
        const t = F1(pxz.x.mul(d.y).sub(pxz.y.mul(d.x)).negate().div(den.add(sign(den.add(1e-9)).mul(1e-5))));
        const r = F1(dot(pxz.add(lxz.mul(t)), d));
        const yh = F1(P.y.add(L.y.mul(t)));
        const rOut = F1(float(650.0).sub(clamp(yh.add(320.0).div(58.0), 0.0, 1.0).mul(2.0)).sub(clamp(yh.add(262.0).div(302.0), 0.0, 1.0).mul(40.0))
          .add(clamp(yh.sub(290.0).div(54.0), 0.0, 1.0).mul(26.0)));
        const aDeg = F1(a.div(DEG));
        const exists = F1(float(1.0).sub(step01(aDeg.sub(140.0)).mul(step01(float(180.0).sub(aDeg)))));
        const hit = F1(step01(t.sub(2.0)).mul(smoothstep(570.0, 576.0, r)).mul(float(1.0).sub(smoothstep(rOut.sub(4.0), rOut.add(2.0), r)))
          .mul(step01(yh.add(320.0))).mul(step01(float(354.0).sub(yh))).mul(exists));
        finV.assign(min(finV, float(1.0).sub(hit)));
      }
    });
    // cień wyposażenia na pomoście i koronie (pudła osiowe z bryły)
    const boxV = float(1.0).toVar();
    If(P.y.greaterThan(396.0), () => {
      const inv = V3(vec3(1.0).div(L.add(sign(L.add(1e-9)).mul(1e-4))));
      for (const b of shadowBoxes) {
        const ta = V3(vec3(b[0], 400.0, b[1]).sub(P).mul(inv));
        const tb = V3(vec3(b[2], b[4], b[3]).sub(P).mul(inv));
        const lo = V3(min(ta, tb));
        const hi = V3(max(ta, tb));
        const tmin = F1(max(max(lo.x, lo.y), max(lo.z, 0.0)));
        const tmax = F1(min(min(hi.x, hi.y), hi.z));
        boxV.mulAssign(float(1.0).sub(smoothstep(0.0, 7.0, tmax.sub(tmin))));
      }
    });
    const sunV = F1(sv0.mul(finV).mul(boxV));
    const sky = V3(G.ambient.mul(N.y.mul(0.35).add(0.65)).mul(ao.mul(0.65).add(0.35)));
    // spód naczynia i nogi: odblask nasłonecznionego pokładu hali i wypełnienie (głęboko pod naczyniem)
    const below = F1(float(1.0).sub(smoothstep(-420.0, -300.0, P.y)));
    const deckGlow = F1(clamp(N.y.negate(), 0.0, 1.0).mul(smoothstep(float(HALA.deckY), float(HALA.deckY + 900), P.y).mul(-0.6).add(1.0)));
    const bounce = V3(G.sunColor.mul(L.y.mul(0.14)).mul(deckGlow).add(vec3(0.05, 0.044, 0.038).mul(N.y.mul(-0.3).add(0.7)).mul(below.mul(1.5).add(0.25))));
    // ŻAR KULI: światło na ściankach zwróconych do studni (nad koroną) i poświata oparów na koronie przy wardze
    const Db = V3(vec3(0.0, uZar.y, 0.0).sub(P));
    const db2 = F1(max(dot(Db, Db), 1.0));
    const Rb = F1(max(uSw.w, 1.0));
    const geoB = F1(Rb.mul(Rb).div(max(db2, Rb.mul(Rb).mul(1.15))));
    const wrapB = F1(clamp(dot(N, Db.div(pow(db2, 0.5))).add(0.32).div(1.32), 0.0, 1.0));
    const seeB = F1(smoothstep(384.0, 404.0, P.y));
    const haloB = F1(pow(clamp(float(1.0).sub(rho.sub(520.0).div(120.0)), 0.0, 1.0), 2.0).mul(step01(P.y.sub(396.0))).mul(N.y.mul(0.5).add(0.5)));
    const ballL = V3(uSw.xyz.mul(uZar.x).mul(geoB.mul(wrapB).mul(seeB).mul(G.tune.y).mul(2.2).add(haloB.mul(G.tune.x).mul(0.13))));
    // PLAMY ŚWIATŁA LAMP: obrzeże studni (32 lampy co 11,25°), maszty pomostu, oprawy pod koroną w osiach pól
    const pools = vec3(0.0).toVar();
    If(P.y.greaterThan(396.0), () => {
      const la = F1(floor(phi.div(TAU / 32).add(0.5)).mul(TAU / 32));
      const Dr = V3(vec3(cos(la).mul(KORONA.lampR), 409.0, sin(la).mul(KORONA.lampR)).sub(P));
      const dr2 = F1(dot(Dr, Dr));
      const pr = F1(float(1.0).div(dr2.div(24.0 * 24.0).add(1.0)));
      pools.addAssign(vec3(0.2, 0.85, 1.0).mul(pr.mul(pr).mul(clamp(dot(N, Dr.div(pow(max(dr2, 1.0), 0.5))).add(0.5), 0.0, 1.0)).mul(0.34)));
      for (const [mx, mz] of MASZTY.at) {
        const sx = -Math.sign(mx + 965); const sz = -Math.sign(mz);
        const Dm = V3(vec3(mx + sx * 9, 400 + MASZTY.h - 2, mz + sz * 9).sub(P));
        const dm2 = F1(max(dot(Dm, Dm), 1.0));
        pools.addAssign(vec3(1.0, 0.86, 0.66).mul(max(dot(N, Dm.div(pow(dm2, 0.5))), 0.0).div(dm2.div(170.0 * 170.0).add(1.0)).mul(0.42)));
      }
    });
    If(finZone.greaterThan(0.5), () => {
      const st = PRZYPORY.step * DEG;
      const lb = F1(floor(phi.div(st).add(0.5)).mul(st));
      const Dc = V3(vec3(cos(lb).mul(583.0), 307.0, sin(lb).mul(583.0)).sub(P));
      const dc2 = F1(max(dot(Dc, Dc), 1.0));
      pools.addAssign(vec3(1.0, 0.82, 0.58).mul(max(dot(N, Dc.div(pow(dc2, 0.5))), 0.0).div(dc2.div(64.0 * 64.0).add(1.0)).mul(0.5)));
    });
    // oprawy pod pierścieniem podpór: stożek, żebra i nogi czytają się od spodu i z ukosa
    If(P.y.lessThan(-380.0), () => {
      for (const az of PODSWIETLENIE.az) {
        const a = az * DEG;
        const Du = V3(vec3(Math.cos(a) * PODSWIETLENIE.r, PODSWIETLENIE.y - 4, Math.sin(a) * PODSWIETLENIE.r).sub(P));
        const du2 = F1(max(dot(Du, Du), 1.0));
        pools.addAssign(vec3(1.0, 0.84, 0.62).mul(clamp(dot(N, Du.div(pow(du2, 0.5))).add(0.15), 0.0, 1.0).div(du2.div(150.0 * 150.0).add(1.0)).mul(0.55)));
      }
    });
    pools.mulAssign(G.tune.w);
    // żar linii pod naczyniem (struga, rękaw, pasmo): nogi, żebra i stożek od spodu
    const lineL = vec3(0.0).toVar();
    if (line) If(P.y.lessThan(-300.0), () => { lineL.assign(lineLight(line.U, line.LU, P.add(uPrz), N)); });
    const light = V3(G.sunColor.mul(ndl.mul(sunV).mul(ao.mul(0.35).add(0.65))).add(sky).add(bounce).add(ballL).add(pools).add(lineL));
    const gloss = F1(isPaint.mul(0.16).add(isSteel.mul(0.5)).add(isCone.mul(0.35)).add(isHaz.mul(0.14)).add(isFin.mul(0.3)).add(isPipe.mul(0.28)).add(isGlass.mul(1.2)));
    const spec = F1(pow(max(dot(reflect(V.negate(), N), L), 0.0), 34.0).mul(sunV).mul(gloss).mul(float(1.0).sub(chip.mul(0.6))));
    const emitter = F1(max(max(isLamp, isBore), isBlack));
    const lit = V3(alb.mul(light).add(G.sunColor.mul(spec)).mul(float(1.0).sub(emitter)));
    // kolano jasności: farba w pełnym słońcu zostaje pod progiem poświaty
    const lum = F1(dot(lit, vec3(0.2126, 0.7152, 0.0722)));
    lit.mulAssign(float(1.0).div(max(lum.sub(0.42), 0.0).mul(1.6).add(1.0)));

    // --- emisja -------------------------------------------------------------------------------------------------------------
    const time = G.time;
    const chan = F1(floor(vD.x.add(0.5)));
    const ch = (k) => F1(float(1.0).sub(min(abs(chan.sub(k)), 1.0)));
    const chanV = F1(ch(0).add(mix(float(0.08), float(1.0), ch(1).mul(uStan.x).add(ch(2).mul(uStan.y)).add(ch(3).mul(uStan.z)).add(ch(4).mul(uStan.w))).mul(float(1.0).sub(ch(0)))));
    const fx = F1(floor(vD.y.add(0.5)));
    const blink = F1(float(1.0).sub(smoothstep(0.06, 0.11, fract(time.mul(0.62).add(vD.z)))));
    const chase = F1(float(1.0).sub(smoothstep(0.0, 0.5, fract(time.mul(0.8).sub(vD.z)))).mul(0.65).add(0.35));
    const fxV = F1(mix(mix(float(1.0), blink, step01(fx.sub(0.5))), chase, step01(fx.sub(1.5))));
    const lampE = V3(vC.mul(par).mul(chanV).mul(fxV).mul(G.tune.z));
    // szyba kabiny: światło wnętrza i odbicie nieba
    const fres = F1(pow(float(1.0).sub(clamp(dot(N, V), 0.0, 1.0)), 4.0));
    const glassE = V3(vec3(1.0, 0.74, 0.44).mul(par.mul(0.5)).mul(nA.mul(0.4).add(0.6)).add(G.ambient.mul(fres.mul(2.0))));
    // wnętrze wargi dyszy: żar metalu w gardzieli
    const flow = F1(hash21(vec2(floor(phi.mul(9.0)), floor(P.y.div(10.0).add(time.mul(9.0))))).mul(0.4).add(0.6));
    const tw = uZar.w;
    const throatCol = V3(mix(vec3(1.0, 0.04, 0.004), uSw.xyz, smoothstep(0.5, 0.92, tw)));
    const boreE = V3(throatCol.mul(tw.mul(tw).mul(tw).mul(flow).mul(smoothstep(-792.0, -770.0, P.y).mul(1.4).add(0.3))));
    // stal stożka i żeber rozgrzana metalem w leju: ciemna wiśnia w plamach, jaśniej ku gardzieli (pod progiem poświaty)
    const wallHeat = F1(uZar.z.mul(tk).mul(tk).mul(nA.mul(0.8).add(0.5)));
    const coneE = V3(vec3(1.0, 0.13, 0.016).mul(wallHeat.mul(0.5)).add(vec3(1.0, 0.26, 0.04).mul(tw.mul(tw).mul(float(1.0).sub(smoothstep(-745.0, -640.0, P.y))).mul(0.5))));
    const outc = V3(lit.add(lampE.mul(isLamp)).add(glassE.mul(isGlass)).add(boreE.mul(isBore)).add(coneE.mul(isCone)));
    return vec4(max(outc, vec3(0.0)), 1.0);
  })();

  const mat = new NodeMaterial();
  mat.name = 'KociolHuty';
  mat.vertexNode = vertex;
  mat.fragmentNode = fragment;
  mat.side = THREE.DoubleSide;
  mat.fog = false;
  mat.lights = false;
  mat.toneMapped = false;
  return mat;
}

export { U_OBW };
