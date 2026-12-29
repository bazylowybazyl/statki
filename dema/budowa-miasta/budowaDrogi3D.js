// Budowa miasta — DROGA W BUDOWIE (2026-12-27): prawdziwa siatka przyszłej drogi (`geometriaBudowyDrog.js` — ukos, naroża
// skrzyżowań, krawężnik i chodnik jak po budowie), odsłaniana wzdłuż osi w shaderze. Etapy z `jezykBudowy.js`, wszystko
// z wieku punktu = zegar budowy − chwila, w której czoło tu dochodzi (`bud.w`):
//   wiek < −PRZED        duch: półprzezroczysta nawierzchnia z pasami biegnącymi w stronę budowy
//   −PRZED … 0           plac: podbudowa rozwija się od osi do brzegów, obrzeże w pasy bursztyn / grafit
//   0                    linia pracy pod belką dronów — prosta, prostopadła do osi na całej szerokości z chodnikami
//   0 … stygnięcie       świeża nawierzchnia (żar, mokry asfalt) → zwykły wygląd gruntu
//   MALOWANIE …          pasy, linie i przejścia
// Dwa rysunki (nawierzchnia nieprzezroczysta, duch) na jednej siatce dynamicznej; materiały budowane raz i rozgrzane.
// Barwa, szorstkość i nocne latarnie to węzły materiału GRUNTU strony (`materialGruntu`), więc podmiana na gotowy grunt
// na końcu niczego nie zmienia na oko.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, float, fract, fwidth, max, mix, positionGeometry, smoothstep, step, uniform, varying, vec3 } from 'three/tsl';
import { JEZYK_BUDOWY as J } from './jezykBudowy.js';

export const DROGA_W_BUDOWIE = Object.freeze({
  przed: 2.6, rozwin: 1.3,                 // plac wyprzedza czoło o tyle sekund i tyle się rozwija
  malowanie: 1.0, blysk: 0.45,             // farba po tylu sekundach za czołem, błysk świeżej farby
  zarDrogi: 0.5,                           // czoło drogi jedzie 14 m/s: pełny żar domu barwiłby 20 m jezdni
  krycie: 0.42, pasy: 0.34, brzeg: 0.4, zDucha: 0.12, barwaDucha: [0.55, 0.95, 1.0],
  nigdy: 1e9, maksV: 98304, maksI: 393216
});

/** `U` — uniformy strony (`uNoc`), `materialGruntu` — materiał gruntu. Zwraca { siatki, ustaw, klatka, materialy, stats }. */
export function utworzBudoweDrogi3D({ U, materialGruntu }) {
  const D = DROGA_W_BUDOWIE;
  const uT = uniform(0), uS = uniform(0);
  const pos = new Float32Array(D.maksV * 3), nor = new Float32Array(D.maksV * 3), pow = new Float32Array(D.maksV * 4), noc = new Float32Array(D.maksV * 4), bud = new Float32Array(D.maksV * 4), idx = new Uint32Array(D.maksI);
  const g = new THREE.BufferGeometry();
  const atr = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), pow: new THREE.BufferAttribute(pow, 4), noc: new THREE.BufferAttribute(noc, 4), bud: new THREE.BufferAttribute(bud, 4) };
  for (const [k, a] of Object.entries(atr)) g.setAttribute(k, a);
  const aI = new THREE.BufferAttribute(idx, 1);
  g.setIndex(aI); g.setDrawRange(0, 0);

  // bud: s [m wzdłuż osi], bok (−1 … 1 szerokości), farba (0 / 1), chwila czoła [s]
  const B = varying(attribute('bud', 'vec4'), 'vBudDrogi');
  const poziom = varying(step(0.5, attribute('normal', 'vec3').z), 'vBudPoziom');
  const wiek = uT.sub(B.w);
  const plac = smoothstep(-D.przed, -D.przed + D.rozwin, wiek);
  const nawierzchnia = step(0.0, wiek);
  const bok = abs(B.y).min(1.0);
  const pasBrzegu = smoothstep(0.9, 0.93, abs(B.y)).mul(step(abs(B.y), 1.03));      // obrzeże placu; dalej (wyspa ronda) — bez pasów
  const widacPlac = step(bok, plac.mul(1.02)).mul(step(-D.przed, wiek)).mul(float(1.0).sub(B.z)).mul(poziom);      // plac jest płaski — bez ścianek krawężnika
  const widacDroge = nawierzchnia.mul(mix(float(1.0), step(D.malowanie, wiek), B.z));
  const zwykly = smoothstep(0.0, J.stygniecie, wiek);

  const m = new THREE.MeshStandardNodeMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.name = 'budowa: droga w budowie';
  m.maskNode = max(widacPlac, widacDroge).greaterThan(0.5);
  m.colorNode = Fn(() => {
    const fw = max(fwidth(B.x), 1e-4).toVar();
    const grunt = vec3(materialGruntu.colorNode).toVar();
    // podbudowa: ubita ziemia z poprzecznymi śladami walca (gasną z daleka), obrzeże w pasy
    const slady = fract(B.x.div(1.6)).sub(0.5).abs().mul(2.0).mul(0.22).mul(float(1.0).sub(smoothstep(0.3, 0.9, fw)));
    const pasy = step(0.5, fract(B.x.div(J.pasek).add(B.y.mul(1.5))));
    const obrzeze = pasBrzegu;
    const ziemia = vec3(...J.podbudowa).mul(slady.oneMinus());
    const dol = mix(ziemia, mix(vec3(...J.grafit), vec3(...J.bursztyn), pasy), obrzeze);
    // świeża nawierzchnia jest mokra i ciemniejsza, dochodzi do barwy gruntu w czasie stygnięcia
    return mix(dol, grunt.mul(mix(float(0.55), float(1.0), zwykly)), nawierzchnia);
  })();
  m.roughnessNode = mix(float(0.95), mix(float(0.38), float(materialGruntu.roughnessNode ?? 0.9), zwykly), nawierzchnia);
  m.metalnessNode = float(0.0);
  if (materialGruntu.normalNode) m.normalNode = materialGruntu.normalNode;      // z nią liczy się barwa ulicy (`ulica.tsl.js`)
  m.emissiveNode = Fn(() => {
    // linia pracy: co najmniej półtora piksela, w metrach drogi (czoło jedzie, wiek = metry / prędkość)
    const fw = max(fwidth(wiek), 1e-5).toVar();
    const linia = nawierzchnia.mul(float(1.0).sub(smoothstep(0.0, max(float(J.szerLinii / 10), fw.mul(1.5)), wiek)));
    const zar = nawierzchnia.mul(float(1.0).sub(smoothstep(0.0, J.czasZaru, wiek)));
    const farba = B.z.mul(step(D.malowanie, wiek)).mul(float(1.0).sub(smoothstep(D.malowanie, D.malowanie + D.blysk, wiek)));
    const obrys = float(1.0).sub(nawierzchnia).mul(pasBrzegu).mul(step(0.5, fract(B.x.div(J.pasek).add(B.y.mul(1.5)).sub(uS.mul(0.35)))));
    return vec3(materialGruntu.emissiveNode ?? vec3(0.0)).mul(zwykly)
      .add(vec3(...J.linia).mul(J.mocLinii).mul(linia)).add(vec3(...J.zar).mul(J.mocZaru * D.zarDrogi).mul(zar.mul(zar)))
      .add(vec3(0.75, 0.95, 1.0).mul(1.4).mul(farba)).add(vec3(...J.bursztyn).mul(obrys).mul(mix(float(0.12), float(0.6), U.uNoc)));
  })();

  const mD = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  mD.name = 'budowa: duch drogi w budowie';
  mD.positionNode = positionGeometry.add(vec3(0.0, 0.0, D.zDucha));
  mD.colorNode = vec3(...D.barwaDucha);
  mD.opacityNode = Fn(() => {
    const bieg = step(0.72, fract(B.x.sub(abs(B.y).mul(3.0)).div(7.0).sub(uS.mul(0.45))));
    const brzeg = pasBrzegu;
    const k = float(D.krycie).add(bieg.mul(D.pasy)).add(brzeg.mul(D.brzeg)).min(1.0);
    // farba w duchu — jaśniejsze linie; duch ustępuje placowi od osi do brzegów
    return k.mul(0.55).mul(mix(float(1.0), float(1.5), B.z)).mul(poziom).mul(step(bok, plac.mul(1.02)).mul(step(-D.przed, wiek)).oneMinus());
  })();

  const siatki = [[m, 'nawierzchnia', 1], [mD, 'duch', 7]].map(([mat, n, ro]) => {
    const s = new THREE.Mesh(g, mat);
    s.name = `budowa: droga w budowie — ${n}`;
    s.renderOrder = ro; s.frustumCulled = false; s.matrixAutoUpdate = false;
    s.updateMatrix(); s.updateMatrixWorld(true);
    return s;
  });
  siatki[0].receiveShadow = true;

  let nv = 0, ni = 0, obciete = 0;
  /**
   * Drogi w budowie: [{ g (`geometriaBudowyDrog`), tB (chwila startu kładzenia, null — czeka), v [m/s] }]. Przepisuje bufor
   * — tylko po poleceniu, starcie dronów i końcu zadania.
   */
  function ustaw(lista) {
    nv = 0; ni = 0; obciete = 0;
    for (const z of lista) {
      const q = z.g;
      if (!q) continue;
      if (nv + q.v > D.maksV || ni + q.indeksy.length > D.maksI) { obciete++; continue; }
      pos.set(q.pozycje, nv * 3); nor.set(q.normalne, nv * 3); pow.set(q.pow, nv * 4); noc.set(q.noc, nv * 4); bud.set(q.bud, nv * 4);
      for (let i = 0; i < q.v; i++) bud[(nv + i) * 4 + 3] = z.tB === null || z.tB === undefined ? D.nigdy : z.tB + (q.bud[i * 4] - q.od) / z.v;
      for (let i = 0; i < q.indeksy.length; i++) idx[ni + i] = q.indeksy[i] + nv;
      nv += q.v; ni += q.indeksy.length;
    }
    if (ni) {
      for (const a of Object.values(atr)) { a.clearUpdateRanges(); a.addUpdateRange(0, nv * a.itemSize); a.needsUpdate = true; }
      aI.clearUpdateRanges(); aI.addUpdateRange(0, ni); aI.needsUpdate = true;
    }
    g.setDrawRange(0, ni);
  }
  function klatka(tD, tS) { uT.value = tD; uS.value = tS; }
  /** Próbna droga do rozgrzewki: jeden czworokąt daleko poza kadrem. */
  const probka = () => ({
    g: { v: 4, pozycje: new Float32Array([1e5, 1e5, 0, 1e5 + 50, 1e5, 0, 1e5 + 50, 1e5 + 9, 0, 1e5, 1e5 + 9, 0]), normalne: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), pow: new Float32Array(16), noc: new Float32Array(16), bud: new Float32Array([0, -1, 0, 0, 50, -1, 0, 0, 50, 1, 0, 0, 0, 1, 0, 0]), indeksy: new Uint32Array([0, 1, 2, 0, 2, 3]), od: 0 },
    tB: 0, v: 14
  });
  return { siatki, ustaw, klatka, probka, materialy: [mD], stats: () => ({ wierzcholki: nv, trojkaty: ni / 3, obciete, rysunki: ni ? 2 : 0 }) };
}
