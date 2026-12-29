// Budowa miasta — COKOŁY BUDYNKÓW NA ZBOCZU: budynek stoi poziomo na wysokości swojego progu albo tarasu, a chodnik wzdłuż niego opada.
// Między podłogą a gruntem powstaje mur, do najniższego punktu rzutu. Jeden rysunek na całe miasto, rekord na budynek (położenie, rzut, łuk,
// wysokości, barwa ścian), gięcie tym samym wzorem co budynek (`giecieBudynkow.js`).
// DOLNE PIĘTRO: pod domem mur jest ścianą tego domu: ta sama barwa i płyty co nad nim, złota listwa, okna, a co trzecie przęsło wejście albo brama. Gdy
// podłoga jest tylko trochę wyżej niż chodnik, do drzwi prowadzą schody wzdłuż frontu z poręczą od strony ulicy (drugi rysunek).
// Mur działki w budowie rośnie od gruntu jako pierwszy (`t` rekordu, `WZROST.plac.mur` s), dopiero na nim rozwija się plac.
import * as THREE from 'three/webgpu';
import { Fn, If, abs, attribute, cameraWorldMatrix, ceil, clamp, dot, float, floor, fract, fwidth, max, min, mix, mod, normalLocal, normalWorld, normalize, positionGeometry, positionViewDirection, positionWorld, property, reflect, select, sin, smoothstep, step, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { odegnijZeSwiata, wygnijPunkt } from '../../src/game/cityPlan/giecieBudynkow.js';
import { wygnijKarta } from '../budynki-miasta/giecieKarty.js';
import { WZROST } from '../../src/game/cityBuilder/wzrostBudowy.js';
import { SCHODY as BIEG, schodyPrzyDrzwiach } from '../../src/game/cityBuilder/podlogaBudynku.js';
import { JEZYK_BUDOWY as J } from './jezykBudowy.js';
import { zapalone } from './zapalanie.tsl.js';
import { okolicaWSzybie } from './szkloMiasta.js';
import { SZKLO_CCG } from '../budynki-miasta/ccg.js';

const REKORD = 28, SEGMENTY = 8, BRAK = 1e4;
/** Cokół stoi równo ze spodem modelu, cofnięty o tyle, żeby nie bił się z jego ścianą, i wchodzi w grunt [m]; niższy niż `najnizszy` nie powstaje: szczelinę zakrywa grunt strefy. */
const COKOL = { cofniecie: 0.04, wGrunt: 0.6, najnizszy: 0.2, cios: [1.6, 0.5] };
/**
 * Dolna kondygnacja [m]: wysokość piętra (jak `TARASY.kondygnacja`), rozstaw przęseł, okno (od podłogi w dół, szerokość), wejście i brama (połowa
 * szerokości, wysokość), od jakiej różnicy są drzwi, brama i okna. Brama bywa niższa: garaż półpodziemny. Na końcu wygląd: płyta ściany jak na domach
 * Terra Novy, wysokość kamiennej podmurówki, złota listwa pod podłogą domu, szkło, drzwi i barwa ściany, gdy model jej nie mówi; jasna oprawa wejścia i
 * bramy (z boku, nad nimi), bo z daleka drzwi ginęły w rzędzie ciemnych okien, jej barwa i barwa bramy.
 */
const DOL = { pietro: 2.8, rozstaw: 3.2, okno: [0.5, 2.05, 2.2], drzwi: [0.85, 2.3], brama: [1.55, 2.3], prog: 2.4, garaz: 1.7, okna: 2.5, plyta: [2.4, 1.2], podmurowka: 0.3, listwa: [0.03, 0.11], szyba: [0.03, 0.075, 0.085], drewno: [0.3, 0.185, 0.105], sciana: [0.72, 0.705, 0.67], portal: [0.36, 0.42], kamien: [0.86, 0.845, 0.8], panel: [0.34, 0.35, 0.37] };
const ZLOTO = [0.78, 0.56, 0.24];
/** Schody: wymiary z `podlogaBudynku.js`, najwięcej stopni; poręcz [m]: wysokość, grubość, listwa w połowie, od ilu stopni jest. */
const SCHODY = { ...BIEG, ile: 16, porecz: [0.92, 0.055, 0.46], odStopni: 2 };

/** Pudło bez dna: x −0,5…0,5 w odcinkach, y 0…1, z 0…1; `bok` — normalna ściany. */
function pudlo() {
  const pos = [], nor = [], idx = [];
  const sciana = (P, n) => { const v = pos.length / 3; for (const p of P) { pos.push(...p); nor.push(...n); } for (let i = 0; i < P.length / 2 - 1; i++) idx.push(v + 2 * i, v + 2 * i + 2, v + 2 * i + 3, v + 2 * i, v + 2 * i + 3, v + 2 * i + 1); };
  const xs = Array.from({ length: SEGMENTY + 1 }, (_, i) => i / SEGMENTY - 0.5), wstecz = [...xs].reverse();
  sciana(xs.flatMap(x => [[x, 0, 0], [x, 0, 1]]), [0, -1, 0]);
  sciana(wstecz.flatMap(x => [[x, 1, 0], [x, 1, 1]]), [0, 1, 0]);
  sciana([[-0.5, 1, 0], [-0.5, 1, 1], [-0.5, 0, 0], [-0.5, 0, 1]], [-1, 0, 0]);
  sciana([[0.5, 0, 0], [0.5, 0, 1], [0.5, 1, 0], [0.5, 1, 1]], [1, 0, 0]);
  sciana(xs.flatMap(x => [[x, 0, 1], [x, 1, 1]]), [0, 0, 1]);
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint16Array.from(idx) };
}
/**
 * Bryły poręczy za stopniami, wzdłuż biegu: numer za `SCHODY.ile` → od, do [udziały: 0 — środek podestu, 1 — jego koniec, 2 — koniec stopni], rodzaj: 0 — poręcz,
 * 1 — listwa w połowie wysokości, 2 — słupek; `w poprzek` zamyka podest z drugiej strony.
 */
const PORECZ = [[-1, 1, 0], [1, 2, 0], [-1, 1, 1], [1, 2, 1], [-1, -1, 2], [0, 0, 2], [1, 1, 2], [1.5, 1.5, 2], [2, 2, 2], [-1, -1, 0, true], [-1, -1, 1, true]];
/** Podest, stopnie i poręcz: sześciany bez dna, `z` położenia niesie też numer bryły: z + 2 · numer. Plecy ma tylko poręcz, bo widać ją także od domu. */
function biegSchodow() {
  const pos = [], nor = [], por = [], idx = [];
  const sciana = (nr, P, n) => { const v = pos.length / 3, p = PORECZ[nr - SCHODY.ile]; for (const [x, y, z] of P) { pos.push(x, y, z + 2 * nr); nor.push(...n); por.push(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0, p?.[3] ? 1 : 0); } idx.push(v, v + 1, v + 2, v, v + 2, v + 3); };
  for (let i = 0; i < SCHODY.ile + PORECZ.length; i++) {
    sciana(i, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [0, -1, 0]);
    sciana(i, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], [1, 0, 0]);
    sciana(i, [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], [-1, 0, 0]);
    sciana(i, [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [0, 0, 1]);
    if (i >= SCHODY.ile) sciana(i, [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], [0, 1, 0]);
  }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), por: Float32Array.from(por), idx: Uint16Array.from(idx) };
}

/** `U` — uniformy okien miasta (`uNoc`, opcjonalnie `uOkna`). */
export function utworzCokoly({ U = { uNoc: uniform(0) } } = {}) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 });
  m.name = 'budowa: cokoły';
  const iA = attribute('iCoA', 'vec4'), iB = attribute('iCoB', 'vec4'), iC = attribute('iCoC', 'vec4'), iD = attribute('iCoD', 'vec4'), iE = attribute('iCoE', 'vec4'), iF = attribute('iCoF', 'vec4'), iG = attribute('iCoG', 'vec4');
  const uCzasW = uniform(0);
  const wzrost = smoothstep(0.0, WZROST.plac.mur, uCzasW.sub(iD.x)), gora = mix(iC.w, iC.z, wzrost);
  /** Punkt prostego budynku → świat, z normalną. */
  const wSwiat = (x, y, z, n) => {
    const c = iA.z, s = iA.w, { bx, by, sa, ca } = wygnijKarta(x, y, iC.x, iC.y);      // łuk ulicy; prosto przy κ = 0 co do ułamka milimetra
    const nx = n.x.mul(ca).sub(n.y.mul(sa)).toVar(), ny = n.x.mul(sa).add(n.y.mul(ca)).toVar();
    normalLocal.assign(vec3(nx.mul(c).sub(ny.mul(s)), nx.mul(s).add(ny.mul(c)), n.z));
    return vec3(bx.mul(c).sub(by.mul(s)).add(iA.x), bx.mul(s).add(by.mul(c)).add(iA.y), z);
  };
  m.positionNode = Fn(() => {
    const p = positionGeometry, n = attribute('normal', 'vec3');
    return wSwiat(mix(iB.x, iB.y, p.x.add(0.5)).toVar(), mix(iB.z, iB.w, p.y).toVar(), mix(iC.w, gora, p.z).toVar(), n);
  })();
  const nG = attribute('normal', 'vec3'), wBok = abs(nG.x).greaterThan(0.5), front = nG.y.lessThan(-0.5), tyl = nG.y.greaterThan(0.5);
  // Ściana w metrach: wzdłuż niej i od podłogi w dół.
  const uv = varying(vec2(select(wBok, mix(iB.z, iB.w, positionGeometry.y), mix(iB.x, iB.y, positionGeometry.x.add(0.5))), iC.z.sub(mix(iC.w, gora, positionGeometry.z))), 'vCokol');
  // Ile ściany wystaje z ziemi na obu jej końcach i gdzie one są; dalej gdzie na tej ścianie są drzwi i brama z sieci osiedla.
  const sciana = varying(vec4(select(front, iE.xy, select(tyl, iE.zw, select(nG.x.lessThan(0), iF.xy, iF.zw))), select(wBok, iB.zw, iB.xy)), 'vCokolSciana');
  const dom = step(3.5, iD.z), stronaA = iD.z.sub(dom.mul(4)), vDom = varying(vec4(iG.xyz, dom), 'vCokolDom');
  const otwory = varying(vec4(select(front, iD.y, float(BRAK)), select(front, select(abs(stronaA.sub(1)).lessThan(0.5), iD.w, float(BRAK)), select(tyl, select(abs(stronaA.sub(2)).lessThan(0.5), iD.w, float(BRAK)), float(BRAK))), abs(nG.z), step(iD.x, -1e3)), 'vCokolOtwory');
  // rosnący mur: linia pracy na jego krawędzi, ta sama co pod belką drukarki
  const praca = varying(vec2(gora.sub(iC.w).mul(float(1).sub(positionGeometry.z)), step(wzrost, 0.999).mul(step(0.001, wzrost)).mul(step(abs(attribute('normal', 'vec3').z), 0.5))), 'vCokolPraca');   // sama krawędź ściany, nie cały wierzch
  const los = (a, b) => fract(sin(a.mul(12.99).add(b.mul(78.23)).add(iA.x.mul(0.37))).mul(43758.55));
  const pas = (v, od, doo, w) => smoothstep(od.sub(w), od.add(w), v).mul(smoothstep(doo.sub(w), doo.add(w), v).oneMinus());
  /** Prostokąt o połowie szerokości `pol` stojący na ziemi, `wys` wysoki: `x` — odległość od jego osi, `nad` — wysokość nad ziemią. */
  const otwor = (x, nad, pol, wys, fw) => smoothstep(float(pol).sub(fw.x.mul(0.5)), float(pol).add(fw.x.mul(0.5)), x).oneMinus().mul(smoothstep(wys, wys.add(fw.y), nad).oneMinus());
  /** Ciosy podmurówki i murów bez domu. */
  const ciosy = (P, fw) => {
    const q = P.div(vec2(...COKOL.cios)).toVar(), rzad = floor(q.y).toVar(); q.x.addAssign(rzad.mul(0.5));
    const f = abs(fract(q).sub(0.5)).mul(-1).add(0.5).mul(vec2(...COKOL.cios)).toVar();
    const fuga = max(smoothstep(0.02, fw.x.add(0.03), f.x).oneMinus().mul(smoothstep(0.35, 0.9, fw.x).oneMinus()), smoothstep(0.02, fw.y.add(0.03), f.y).oneMinus().mul(smoothstep(0.12, 0.4, fw.y).oneMinus()));
    return vec3(0.41, 0.385, 0.345).mul(los(floor(q.x), rzad).mul(0.12).add(0.94)).mul(min(fuga, float(1)).mul(-0.34).add(1));
  };
  /** Ściana domu: płyty jak na modelu, złota listwa u góry (`P.y` od góry), nad samą ziemią (`nad`) kamienna podmurówka. Zwraca barwę i udział złota. */
  const elewacja = (P, nad, fw, barwa) => {
    const q = P.div(vec2(...DOL.plyta)).toVar(); q.x.addAssign(floor(q.y).mul(0.5));
    const g = abs(fract(q).sub(0.5)).mul(-1).add(0.5).mul(vec2(...DOL.plyta)).toVar(), spoina = max(smoothstep(0.008, fw.x.add(0.014), g.x).oneMinus().mul(smoothstep(0.3, 0.8, fw.x).oneMinus()), smoothstep(0.008, fw.y.add(0.014), g.y).oneMinus().mul(smoothstep(0.2, 0.6, fw.y).oneMinus()));
    const zl = pas(P.y, float(DOL.listwa[0]), float(DOL.listwa[1]), fw.y.mul(0.5)), kamien = smoothstep(DOL.podmurowka, fw.y.add(DOL.podmurowka + 0.02), nad).oneMinus();
    return { barwa: mix(mix(barwa.mul(los(floor(q.x), floor(q.y)).mul(0.05).add(0.975)).mul(spoina.mul(-0.2).add(1)), ciosy(P, fw), kamien), vec3(...ZLOTO), zl), zl };
  };
  /** Przęsło pod punktem: numer wzdłuż ściany i piętra, położenie w nim, ile wystaje z ziemi pośrodku. */
  const przeslo = () => {
    const u = uv.x, h = uv.y, R = DOL.rozstaw, u0 = sciana.z, dl = max(sciana.w.sub(u0), 0.1).toVar(), wyst = (x) => mix(sciana.x, sciana.y, clamp(x.sub(u0).div(dl), 0, 1));
    const n = floor(dl.div(R)).toVar(), t = u.sub(u0.add(dl.sub(n.mul(R)).mul(0.5))).div(R).toVar(), j = floor(t).toVar(), k = floor(h.div(DOL.pietro)).toVar(), srodek = u.sub(t.sub(j).sub(0.5).mul(R)).toVar();
    return { u, h, n, j, k, x: abs(t.sub(j).sub(0.5)).mul(R).toVar(), q: h.sub(k.mul(DOL.pietro)).toVar(), wyst, ws: wyst(srodek).toVar(), widac: min(wyst(srodek.sub(R / 2)), wyst(srodek.add(R / 2))), jest: step(0, j).mul(step(j.add(0.5), n)).toVar(), wolne: step(DOL.drzwi[0] + 1.6, abs(srodek.sub(otwory.x))).mul(step(DOL.brama[0] + 1.6, abs(srodek.sub(otwory.y)))).toVar(), daleko: step(4, abs(srodek.sub(otwory.x))).mul(step(4.6, abs(srodek.sub(otwory.y)))) };
  };
  /** Okno pod punktem, dla odbicia w szybie: numer, wysokość nad ziemią [m], los. Zapisuje je `dol`. */
  const wPokoju = property('vec3', 'cokolPokoj');
  /** Dolna kondygnacja: x — szyba, y — rama i skrzydło drzwi, z — brama garażu, w — ile światła pali się za szybą i nad wejściem. */
  const dol = Fn(() => {
    const { u, h, j, k, x, q, wyst, ws, widac, jest, wolne, daleko } = przeslo(), fw = max(fwidth(uv), vec2(1e-3)).toVar(), zanik = smoothstep(0.5, 1.6, max(fw.x, fw.y)).oneMinus().toVar();
    // co trzecie przęsło ma wejście albo bramę; przy tych z sieci osiedla nic się nie powtarza
    const wejscie = step(abs(mod(j, 3).sub(1)), 0.5).mul(jest).mul(daleko).toVar(), garaz = step(0.5, los(floor(j.div(3)).add(11), float(3))).toVar(), nadB = ws.sub(h).toVar();
    const wysB = min(ws.sub(0.22), DOL.brama[1]).toVar(), bramaM = otwor(x, nadB, 1.35, wysB, fw).mul(garaz).mul(step(DOL.garaz + 0.2, ws)).mul(wejscie), drzwiM = otwor(x, nadB, 0.6, float(2.25), fw).mul(garaz.oneMinus()).mul(step(DOL.prog, ws)).mul(wejscie).toVar();
    // na niższych piętrach okno skraca się tam, gdzie ulica podchodzi wyżej: bez tego obok wejścia zostawał kawał gołej ściany
    const [od, dnoOkna, szer] = DOL.okno, pol = szer / 2, zostaje = widac.sub(k.mul(DOL.pietro)).toVar(), doo = min(float(dnoOkna), zostaje.sub(0.35)).toVar();
    const zajete = wejscie.mul(mix(step(DOL.prog, ws), step(DOL.garaz + 0.2, ws), garaz)), nadOprawa = step(2.9, ws.sub(k.mul(DOL.pietro).add(doo)));   // okno nad oprawą wejścia zostaje całe albo go nie ma
    const pietro = step(mix(float(DOL.okna), float(od + 1.05), step(0.5, k)), zostaje).mul(jest).mul(step(0, h));
    const okno = pas(q, float(od), doo, fw.y.mul(0.5)).mul(smoothstep(float(pol).sub(fw.x.mul(0.5)), float(pol).add(fw.x.mul(0.5)), x).oneMinus()).mul(pietro).mul(max(wolne.mul(zajete.oneMinus()), nadOprawa)).toVar();
    const rama = max(max(smoothstep(0.02, float(0.035).add(fw.x), abs(x.sub(pol / 3))).oneMinus(), smoothstep(pol - 0.08, pol - 0.06, x)), max(smoothstep(od + 0.06, od + 0.08, q).oneMinus(), smoothstep(doo.sub(0.08), doo.sub(0.06), q))).mul(okno).toVar();
    const nadD = wyst(otwory.x).sub(h).toVar(), jestD = step(DOL.prog, wyst(otwory.x)).mul(step(otwory.x, BRAK / 2)), drzwi = max(otwor(abs(u.sub(otwory.x)), nadD, DOL.drzwi[0], float(DOL.drzwi[1]), fw).mul(jestD), drzwiM).toVar();
    const wB = wyst(otwory.y).toVar(), hB = min(wB.sub(0.22), DOL.brama[1]).toVar(), brama = max(otwor(abs(u.sub(otwory.y)), wB.sub(h), DOL.brama[0], hB, fw).mul(step(DOL.garaz, wB)).mul(step(otwory.y, BRAK / 2)), bramaM);
    const nadDrzwiami = select(drzwiM.greaterThan(0.5), nadB, nadD), naswietle = step(1.85, nadDrzwiami).mul(drzwi);
    // listwa świetlna nad wejściem, jak na modelach domów
    const lampa = max(pas(nadD, float(2.36), float(2.42), fw.y.mul(0.5)).mul(step(abs(u.sub(otwory.x)), DOL.drzwi[0])).mul(jestD), pas(nadB, float(2.31), float(2.37), fw.y.mul(0.5)).mul(step(x, 0.6)).mul(garaz.oneMinus()).mul(step(DOL.prog, ws)).mul(wejscie));
    const szyba = max(okno.sub(rama).max(0), naswietle).mul(zanik), pali = step(los(j, k), 0.62);
    wPokoju.assign(vec3(j.add(k.mul(17)), wyst(u).sub(h), los(j.add(5), k)));
    return vec4(max(szyba, lampa.mul(zanik)), max(rama, drzwi.sub(naswietle).max(0)).mul(zanik), brama.mul(zanik), max(max(okno.mul(pali), naswietle).mul(zapalone(U, los(j.add(3), k.add(5)))), lampa.mul(U.uOkna || U.uNoc).mul(1.4))).mul(step(otwory.z, 0.5)).mul(step(0.5, vDom.w));
  })();
  /**
   * Szyby jak w domach nad nimi: niebo i domy naprzeciwko (`szkloMiasta.js`). Same ciemne tafle wyglądały jak
   * dziury w ścianie. Liczą się tylko na szybach; pochodne muszą być przed rozgałęzieniem.
   */
  m.emissiveNode = Fn(() => {
    const D = dol.toVar(), Q = wPokoju.toVar(), naSzybie = D.x.mul(step(0.5, vDom.w)).mul(step(otwory.z, 0.5)).toVar(), swiatlo = vec3(1.0, 0.76, 0.46).mul(0.95).toVar(), odbicie = vec3(0).toVar();
    const n = normalWorld.normalize().toVar(), v = cameraWorldMatrix.mul(vec4(positionViewDirection, 0)).xyz.normalize().toVar(), miejsce = vec3(U.szkloMiasta?.pozycja ?? positionWorld).toVar();
    If(naSzybie.greaterThan(0.01), () => {
      // każda szyba stoi pod trochę innym kątem, więc nie zapalają się wszystkie naraz
      const r = reflect(v.negate(), normalize(n.add(vec3(Q.z, fract(Q.z.mul(57)), fract(Q.z.mul(31))).sub(0.5).mul(0.05)))).toVar(), f = float(1).sub(clamp(dot(n, v), 0, 1)).toVar(), F = SZKLO_CCG.f0.add(float(1).sub(SZKLO_CCG.f0).mul(f.mul(f).mul(f).mul(f).mul(f)));
      odbicie.assign(min(okolicaWSzybie(U, r, miejsce, Q.y).mul(F).mul(1.6), vec3(SZKLO_CCG.maks)).mul(naSzybie));
    });
    const linia = vec3(...J.linia).mul(J.mocLinii * 0.6).mul(smoothstep(0.0, max(float(J.szerLinii), fwidth(praca.x).mul(1.5)), praca.x).oneMinus()).mul(praca.y);
    return linia.add(odbicie).add(swiatlo.mul(D.x).mul(D.w).mul(otwory.w));   // w domu w budowie jeszcze nikt nie mieszka
  })();
  m.roughnessNode = mix(0.8, 0.16, dol.x);
  m.colorNode = Fn(() => {
    const fw = max(fwidth(uv), vec2(1e-3)).toVar(), { u, h, j, k, x, wyst, ws, jest, daleko } = przeslo(), E = elewacja(uv, wyst(u).sub(h), fw, vDom.xyz);
    const mur = mix(ciosy(uv, fw), E.barwa, vDom.w.mul(step(otwory.z, 0.5))).toVar();
    // kamienna oprawa wejść i bram, ze złotą krawędzią
    const [pb, pg] = DOL.portal, garaz = step(0.5, los(floor(j.div(3)).add(11), float(3))).toVar(), nadB = ws.sub(h), wD = wyst(otwory.x).toVar(), wB = wyst(otwory.y).toVar();
    const oprawa = (d) => max(max(otwor(x, nadB, mix(float(0.6), float(1.35), garaz).add(pb - d), mix(float(2.42), min(ws.sub(0.22), DOL.brama[1]), garaz).add(pg - d), fw).mul(mix(step(DOL.prog, ws), step(DOL.garaz + 0.2, ws), garaz)).mul(step(abs(mod(j, 3).sub(1)), 0.5)).mul(jest).mul(daleko),
      otwor(abs(u.sub(otwory.x)), wD.sub(h), DOL.drzwi[0] + pb - d, float(2.42 + pg - d), fw).mul(step(DOL.prog, wD)).mul(step(otwory.x, BRAK / 2))),
      otwor(abs(u.sub(otwory.y)), wB.sub(h), DOL.brama[0] + pb - d, min(wB.sub(0.22), DOL.brama[1]).add(pg - d), fw).mul(step(DOL.garaz, wB)).mul(step(otwory.y, BRAK / 2)));
    const portal = oprawa(0).mul(vDom.w).mul(step(otwory.z, 0.5)).toVar();
    mur.assign(mix(mur, mix(vec3(...ZLOTO), vec3(...DOL.kamien), oprawa(0.07)), portal));
    // brama: poziome panele, z daleka jednolita
    const panel = smoothstep(0.03, 0.05, abs(fract(h.div(0.46)).sub(0.5)).mul(0.46)).oneMinus().mul(0.35).mul(smoothstep(0.1, 0.3, fw.y).oneMinus());
    mur.assign(mix(mur, vec3(...DOL.panel).mul(float(1).sub(panel)), dol.z));
    const wejscie = step(abs(mod(j, 3).sub(1)), 0.5), drewno = max(step(abs(u.sub(otwory.x)), DOL.drzwi[0] + 0.1), wejscie.mul(step(0, h)).mul(daleko));
    mur.assign(mix(mur, mix(vec3(0.055, 0.06, 0.07), vec3(...DOL.drewno), drewno.mul(step(wyst(u).sub(h), 2.4))), dol.y));
    // za połową okien wisi roleta, każda opuszczona inaczej; same czarne szyby wyglądały jak dziury
    const roleta = step(h.sub(k.mul(DOL.pietro)), los(j.add(7), k).mul(1.25).add(DOL.okno[0])).mul(step(0.5, los(j, k.add(9)))).mul(step(2.5, wyst(u).sub(h)));
    return mix(mur, mix(vec3(...DOL.szyba), vec3(0.34, 0.32, 0.28), roleta), dol.x);
  })();

  // ------------------------------------------------------------------------------------------------ schody
  const mS = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 });
  mS.name = 'budowa: schody';
  // iCoB: x drzwi, kierunek biegu (±1), front domu y, różnica wysokości; iCoC: κ, yF, podest, dół
  const nr = floor(positionGeometry.z.div(2)), pS = vec3(positionGeometry.xy, positionGeometry.z.sub(nr.mul(2))), ile = max(ceil(iB.w.div(SCHODY.stopien[0])), 1), glS = SCHODY.stopien[1], iP = attribute('iPorecz', 'vec4'), porecz = step(SCHODY.ile - 0.5, nr), [wysP, grubP, polP] = SCHODY.porecz;
  /** Miejsce wzdłuż biegu z udziału: 0 — drzwi, 1 — koniec podestu, 2 — koniec stopni. */
  const wzdluz = (u) => min(u, float(1)).mul(SCHODY.podest).add(max(u.sub(1), float(0)).mul(ile).mul(glS));
  const poBiegu = select(iB.y.greaterThan(0), pS.x, pS.x.oneMinus()), polS = grubP / 2, slupek = step(1.5, iP.z), wPoprzek = iP.w;
  const od = select(porecz.greaterThan(0.5), wzdluz(iP.x).sub(polS), select(nr.lessThan(0.5), float(-SCHODY.podest), float(SCHODY.podest).add(nr.sub(1).mul(glS)))), doo = select(porecz.greaterThan(0.5), wzdluz(iP.y).add(polS), select(nr.lessThan(0.5), float(SCHODY.podest), float(SCHODY.podest).add(nr.mul(glS))));
  const s = mix(od, doo, poBiegu), listwa = iC.z.add(wysP).sub(iB.w.mul(clamp(s.sub(SCHODY.podest).div(ile.mul(glS)), 0, 1))).sub(step(0.5, iP.z).mul(slupek.oneMinus()).mul(polP));
  /** Wierzch i spód bryły w tym wierzchołku: stopień płaski od ziemi, poręcz opada razem ze stopniami. */
  const wierzch = mix(iC.z.sub(nr.mul(iB.w).div(ile)), listwa, porecz), spod = mix(iC.w, listwa.sub(mix(float(grubP), float(wysP + 0.3), slupek)), porecz), hS = mix(spod, wierzch, pS.z);
  mS.positionNode = Fn(() => {
    const jest = mix(step(nr, ile.sub(0.5)), step(SCHODY.odStopni - 0.5, ile), porecz).mul(step(0.999, wzrost));
    // odbija się przedział wzdłuż frontu, a nie bryła, więc przy biegu w drugą stronę ściany nie wywracają się na lewą stronę
    const prawo = iB.y.greaterThan(0), x = iB.x.add(mix(select(prawo, od, doo.negate()), select(prawo, doo, od.negate()), pS.x)), przod = iB.z.sub(SCHODY.bieg);
    const y = przod.add(mix(porecz.mul(0.04), mix(float(SCHODY.bieg + COKOL.cofniecie + 0.1), mix(float(0.04 + grubP), float(SCHODY.bieg - 0.02), wPoprzek), porecz), pS.y));
    return wSwiat(x.toVar(), y.toVar(), mix(iC.w, hS, jest).toVar(), attribute('normal', 'vec3'));
  })();
  const vS = varying(vec4(s, wierzch.sub(hS), porecz, abs(nG.z)), 'vSchody'), vS2 = varying(vec4(iG.xyz, poBiegu.oneMinus().mul(glS)), 'vSchodyBarwa'), vS3 = varying(vec2(hS.sub(iC.z.sub(iB.w)), step(iP.z, 0.5)), 'vSchodyNad');
  mS.colorNode = Fn(() => {
    const P = vec2(vS.x, vS.y), fw = max(fwidth(P), vec2(1e-3)).toVar(), E = elewacja(vec2(P.x, P.y.add(0.4)), vS3.x, fw, vS2.xyz);
    // stopnica z jasną krawędzią od strony zejścia, bok podestu i stopni jak ściana domu; słupki grafitowe, poręcz złota
    const krawedz = smoothstep(0.035, fw.x.add(0.045), vS2.w).oneMinus(), wierzchS = mix(vec3(0.5, 0.485, 0.455), vec3(0.76, 0.74, 0.7), krawedz);
    return mix(mix(E.barwa, wierzchS, step(0.5, vS.w)), mix(vec3(0.075, 0.08, 0.088), vec3(...ZLOTO), vS3.y), vS.z);
  })();
  mS.roughnessNode = mix(float(0.85), float(0.35), vS.z);

  const grupa = new THREE.Group();
  grupa.name = 'budowa: cokoły';
  /** Partia instancji: jedna geometria, rekord `REKORD` liczb. */
  function partia(ksztalt, material, nazwa) {
    const { pos, nor, por, idx } = ksztalt, aP = new THREE.BufferAttribute(pos, 3), aN = new THREE.BufferAttribute(nor, 3), aI = new THREE.BufferAttribute(idx, 1), aPor = por && new THREE.BufferAttribute(por, 4);
    const P = { siatka: null, cap: 0, dane: null, bufor: null };
    P.pojemnosc = (n) => {
      if (n <= P.cap) return;
      let cap = Math.max(64, P.cap); while (cap < n) cap *= 2;
      P.cap = cap; P.dane = new Float32Array(cap * REKORD); P.bufor = new THREE.InstancedInterleavedBuffer(P.dane, REKORD, 1);
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', aP); g.setAttribute('normal', aN); g.setIndex(aI); if (aPor) g.setAttribute('iPorecz', aPor);
      ['iCoA', 'iCoB', 'iCoC', 'iCoD', 'iCoE', 'iCoF', 'iCoG'].forEach((q, i) => g.setAttribute(q, new THREE.InterleavedBufferAttribute(P.bufor, 4, 4 * i)));
      g.instanceCount = 0;
      // AGENT: nowa siatka zamiast podmiany geometrii, bez `dispose` starej: wspólne atrybuty zniknęłyby z karty (jak `wypelnienia3D.js`)
      if (P.siatka) grupa.remove(P.siatka);
      const s = P.siatka = new THREE.Mesh(g, material);
      s.name = nazwa; s.frustumCulled = false; s.castShadow = s.receiveShadow = true; s.matrixAutoUpdate = false;
      grupa.add(s);
    };
    P.ustaw = (lista) => { const n = lista.length / REKORD; P.pojemnosc(n); P.dane.set(lista); P.siatka.geometry.instanceCount = n; P.bufor.clearUpdateRanges(); if (n) { P.bufor.addUpdateRange(0, n * REKORD); P.bufor.needsUpdate = true; } return n; };
    P.pojemnosc(1);
    return P;
  }
  const mury = partia(pudlo(), m, 'budowa: cokoły'), schody = partia(biegSchodow(), mS, 'budowa: schody');

  /**
   * `podstawy` — [{ id?, x, y, obrot, x0, x1, y0, y1 (obrys spodu), sciana? (barwa ścian), luk, z, t? }] budynków i placów (`t` — chwila startu muru
   * [s wzrostu], brak — stoi), `wysokosc(x, y)` — grunt miasta, `wejscia` — id → { drzwi, auto, bezOkien? } z sieci osiedla (punkty na ścianie, w świecie).
   * Zakład i budowla spoza osiedla stoją na gołym murze. Zwraca liczbę cokołów.
   */
  function ustaw(podstawy, wysokosc, wejscia = null) {
    const lista = [], biegi = [];
    for (const b of podstawy) {
      const c = Math.cos(b.obrot), s = Math.sin(b.obrot), kap = b.luk ? b.luk.kappa : 0, yF = b.luk ? b.luk.yF : 0, o = COKOL.cofniecie;
      const x0 = b.x0 + o, x1 = b.x1 - o, y0 = b.y0 + o, y1 = b.y1 - o, [r, g, bl] = b.sciana || DOL.sciana;
      if (x1 - x0 < 2 || y1 - y0 < 2) continue;
      const grunt = (x, y) => { const [bx, by] = kap ? wygnijPunkt(x, y, kap, yF) : [x, y]; return wysokosc(b.x + bx * c - by * s, b.y + bx * s + by * c); };
      let dol = Infinity;
      for (let i = 0; i <= 4; i++) for (const y of [y0, (y0 + y1) / 2, y1]) dol = Math.min(dol, grunt(x0 + (x1 - x0) * i / 4, y));
      if (b.z - dol < COKOL.najnizszy) continue;
      // ile ściany wystaje z ziemi: prosta pod wszystkimi próbkami, żeby okno nie wpadło w grunt
      const wystaje = (ax, ay, bx, by) => { const G = []; for (let i = 0; i <= 6; i++) G.push(b.z - grunt(ax + (bx - ax) * i / 6, ay + (by - ay) * i / 6)); let za = 0; for (let i = 1; i < 6; i++) za = Math.max(za, G[0] + (G[6] - G[0]) * i / 6 - G[i]); return [G[0] - za, G[6] - za]; };
      const z = 0.75, F = [...wystaje(x0, y0 - z, x1, y0 - z), ...wystaje(x0, y1 + z, x1, y1 + z), ...wystaje(x0 - z, y0, x0 - z, y1), ...wystaje(x1 + z, y0, x1 + z, y1)];
      const w = wejscia?.get(b.id), jakDom = !!w && !w.bezOkien; if (!jakDom) for (let i = 0; i < 8; i++) F[i] = Math.min(F[i], DOL.garaz - 0.1);
      const wLok = (p) => odegnijZeSwiata(p.x, p.y, { x: b.x, y: b.y, obrot: b.obrot, kappa: kap, yF }), wDrzwi = w?.drzwi ? wLok(w.drzwi) : null, wAuto = w?.auto ? wLok(w.auto) : null, sr = (y0 + y1) / 2;
      const xD = wDrzwi && wDrzwi[1] < sr ? Math.max(x0 + 1.4, Math.min(x1 - 1.4, wDrzwi[0])) : BRAK, stronaA = wAuto ? (wAuto[1] < sr ? 1 : 2) : 0, xA = wAuto ? Math.max(x0 + 2, Math.min(x1 - 2, wAuto[0])) : BRAK;
      lista.push(b.x, b.y, c, s, x0, x1, y0, y1, kap, yF, b.z + 0.04, dol - COKOL.wGrunt, b.t ?? -1e4, xD, stronaA + (jakDom ? 4 : 0), xA, ...F, r, g, bl, 0);
      // schody: od podestu przed drzwiami, równego z chodnikiem działki, wzdłuż frontu w stronę, w którą chodnik ulicy się wznosi
      if (xD === BRAK) continue;
      const bieg = schodyPrzyDrzwiach(xD, (x) => b.z + SCHODY.dzialka - SCHODY.chodnik - grunt(x, y0 - 1)); if (!bieg) continue;
      const { k, H, H0 } = bieg;
      biegi.push(b.x, b.y, c, s, xD, k, b.y0, H, kap, yF, b.z + SCHODY.dzialka, b.z - Math.max(H, H0) - 0.8, b.t ?? -1e4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, r, g, bl, 0);
    }
    schody.ustaw(biegi);
    return mury.ustaw(lista);
  }
  /** Rozgrzewka: dwa cokoły i dwa biegi schodów daleko od miasta; zwraca przywrócenie. */
  function wymusInstancje() {
    const bylo = [mury, schody].map((P) => P.siatka.geometry.instanceCount);
    for (const P of [mury, schody]) {
      if (P.siatka.geometry.instanceCount >= 2) continue;
      for (let i = 0; i < 2; i++) { const R = new Array(REKORD).fill(0); (P === mury ? [1e5 + i * 50, 1e5, 1, 0, -10, 10, -5, 5, 0, 0, 2, 0, -1e4, BRAK, 0, BRAK] : [1e5 + i * 50, 1e5, 1, 0, 0, 1, -5, 1, 0, 0, 2, 0, -1e4]).forEach((v, q) => { R[q] = v; }); P.dane.set(R, i * REKORD); }
      P.siatka.geometry.instanceCount = 2; P.bufor.needsUpdate = true;
    }
    return () => { [mury, schody].forEach((P, i) => { if (bylo[i] < 2) P.siatka.geometry.instanceCount = 0; }); };
  }
  /** Klatka: czas wzrostu zabudowy [s]. */
  const klatka = (s) => { uCzasW.value = s; };
  return { grupa, material: m, ustaw, klatka, wymusInstancje, get liczba() { return mury.siatka.geometry.instanceCount; }, get schodow() { return schody.siatka.geometry.instanceCount; } };
}
