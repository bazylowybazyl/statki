// src/3d/warp/kilwater/nitkiTSL.js — NITKI ŁADOWANIA SKOKU: komety światła, które wpadają w kadłub po liniach napływu (TSL).
//
// Wstęgi obrócone do kamery, nie marsz przez objętość: nitka ma ~0,1–0,3 j. prototypu grubości, więc promień bryły musiałby
// iść krokiem ~0,1 (z bliska ponad 80 próbek na piksel). Obłok, wgniecenie tła, płaszcz przy burtach, czapę i zaczątek ogona
// rysuje bryła (brylaTSL.js); przebieg w czasie — naciag.js; uniformy `uLad*` wspólne (`UB`).
// TOR NITKI: linia przepływu wpadającego w odcinek rufa–dziób (zlew liniowy) — w układzie sferoidalnym odcinka hiperbola
// eta = const, bez osobliwości przed dziobem i za rufą; równe odstępy eta = równy napływ. `uLadZwez` pochyla dalekie końce
// do przodu (napływ sprzed dziobu). KOMETA: jasne czoło od strony okrętu, warkocz ku pustce; droga w czasie dolotu, więc przy
// burtach przyspiesza. Kadłub rysuje pass gry PO nitkach — zostaje czysty; planety zasłaniają nitki głębią.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraProjectionMatrix, clamp, cos, cross, exp, float, fract, int, length, log, max, mix, modelViewMatrix, normalize,
  positionGeometry, screenSize, sin, sqrt, varyingProperty, vec3, vec4
} from 'three/tsl';
import { gs } from './kilwaterTSL.js';
import { BRYLA, UB, barwaPiany, poleNaciagu, poprzek, zmienneNaciagu } from './brylaTSL.js';

/** Strojenie nitek [j. prototypu]: ile dookoła kadłuba, odcinków na nitce, grubość (σ przekroju) przy burtach i jej przyrost na j. */
export const NITKI = Object.freeze({ ile: 320, odcinki: 16, grubosc: 0.05, grubiej: 0.017, splaszczenie: 1.2, najwezszaPx: 1.4 });

/** Etykiety nitek: punkty spirali Fibonacciego na kuli z rozrzutem → [eta, kąt w przekroju, takt 0…1, długość 0…1, jasność]. */
export function etykietyNitek(n = NITKI.ile) {
  let ziarno = 20261222;
  const los = () => {
    ziarno = (ziarno + 0x6D2B79F5) | 0;
    let t = Math.imul(ziarno ^ (ziarno >>> 15), 1 | ziarno);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const P = new Float32Array(n * 5), odst = Math.sqrt(4 * Math.PI / n) * 0.7;
  for (let i = 0; i < n; i++) {
    const e0 = 1 - 2 * (i + 0.5) / n, k0 = i * Math.PI * (3 - Math.sqrt(5)), b = Math.sqrt(1 - e0 * e0);
    const x = e0 + (los() - 0.5) * odst, y = Math.cos(k0) * b + (los() - 0.5) * odst, z = Math.sin(k0) * b + (los() - 0.5) * odst;
    const r = Math.sqrt(x * x + y * y + z * z), j = los(), o = i * 5;
    P[o] = x / r; P[o + 1] = Math.atan2(z, y); P[o + 2] = los(); P[o + 3] = los();
    P[o + 4] = 0.18 + 0.82 * j * j * j;      // większość słabsza, co kilka mocna
  }
  return P;
}

/** Wstęgi: wierzchołek = (miejsce na nitce 0…1, brzeg −1 / +1, jasność nitki) + `nitka` (eta, kąt, takt, długość). */
export function geometriaNitek(n = NITKI.ile, K = NITKI.odcinki) {
  const E = etykietyNitek(n), W = (K + 1) * 2;
  const pos = new Float32Array(n * W * 3), nit = new Float32Array(n * W * 4), idx = new Uint16Array(n * K * 6);
  let q = 0;
  for (let i = 0; i < n; i++) {
    const e = i * 5;
    for (let k = 0; k <= K; k++) for (let b = 0; b < 2; b++) {
      const w = i * W + k * 2 + b;
      pos[w * 3] = k / K; pos[w * 3 + 1] = b * 2 - 1; pos[w * 3 + 2] = E[e + 4];
      for (let c = 0; c < 4; c++) nit[w * 4 + c] = E[e + c];
    }
    for (let k = 0; k < K; k++) {
      const a = i * W + k * 2;
      idx[q++] = a; idx[q++] = a + 1; idx[q++] = a + 2; idx[q++] = a + 2; idx[q++] = a + 1; idx[q++] = a + 3;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('nitka', new THREE.BufferAttribute(nit, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

/** Materiał nitek (graf RAZ): światło dodawane, alfa celu sceny bez zmian. */
export function createNitkiMaterial() {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'kilwater: nitki ładowania';
  m.transparent = true;                  // po bryle (jej kolor zastępuje piksel)
  m.depthWrite = false;
  m.depthTest = true;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.lights = false;
  m.fog = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.premultipliedAlpha = false;

  const vN = varyingProperty('vec4', 'vNitka');       // odległość od burt, brzeg −1…1, jasność, takt
  const vP = varyingProperty('vec3', 'vNitkaPole');   // pole ładowania, fale, zasięg nitki
  m.vertexNode = Fn(() => {
    const K = BRYLA.kadlub, c = (K.dziob - K.rufa) / 2, srodek = (K.dziob + K.rufa) / 2, S = UB.uSlad;
    const E = attribute('nitka', 'vec4');
    const eta = E.x;
    const bok = sqrt(max(float(1.0).sub(eta.mul(eta)), 0.0)).mul(c);
    // μ: od środka kadłuba (początek zasłania kadłub) do zasięgu nitek
    const q = UB.uLadZasieg.add(1.2).div(c);
    const miK = log(q.add(sqrt(q.mul(q).add(1.0)))).mul(1.05);
    const ex = float(0.0).toVar();
    ex.assign(exp(mix(float(0.10), miK, positionGeometry.x)));
    const sh = ex.sub(float(1.0).div(ex)).mul(0.5), ch = ex.add(float(1.0).div(ex)).mul(0.5);
    const ro = float(0.0).toVar(), dro = float(0.0).toVar();
    ro.assign(bok.mul(sh));
    dro.assign(bok.mul(ch));
    const x0 = float(0.0).toVar(), dx0 = float(0.0).toVar();
    x0.assign(eta.mul(ch).mul(c).add(srodek).add(UB.uLadZwez.mul(ro).mul(ro).div(ro.add(2.0))));
    dx0.assign(eta.mul(sh).mul(c).add(UB.uLadZwez.mul(dro).mul(ro.mul(ro).add(ro.mul(4.0))).div(ro.add(2.0).mul(ro.add(2.0)))));
    const ck = cos(E.y), sk = sin(E.y).div(NITKI.splaszczenie);
    const suv = vec3(0.0).toVar();
    suv.assign(vec3(x0, ro.mul(ck), ro.mul(sk)));
    const n = zmienneNaciagu();
    poleNaciagu(n, suv);
    // układ czoła bryły (oś ładowania jest prosta) → j. świata względem początku siatki
    const A = vec4(0.0).toVar();
    A.assign(S.element(int(0)));
    const Tg = vec3(0.0).toVar();
    Tg.assign(normalize(S.element(int(BRYLA.pierscienie)).xyz));
    const { Rh, Bv } = poprzek(Tg);
    const p = vec3(0.0).toVar();
    p.assign(A.xyz.add(Tg.mul(suv.x.sub(A.w)).add(Rh.mul(suv.y)).add(Bv.mul(suv.z)).mul(UB.uKP)));
    const styczna = Tg.mul(dx0).add(Rh.mul(dro.mul(ck))).add(Bv.mul(dro.mul(sk)));
    const wPoprzek = vec3(0.0).toVar();
    wPoprzek.assign(cross(normalize(styczna.add(vec3(1e-6, 0.0, 0.0))), normalize(UB.uCamL.sub(p))));
    wPoprzek.divAssign(max(length(wPoprzek), 1e-3));
    // grubość [j. prot.], najmniej ~1,4 px (węższa ciemnieje, zamiast migać)
    const wGlab = float(0.0).toVar();
    wGlab.assign(max(modelViewMatrix.mul(vec4(p, 1.0)).z.negate(), 1e-3));
    const piksel = wGlab.mul(2.0).div(max(abs(cameraProjectionMatrix.element(int(1)).y).mul(screenSize.y), 1.0)).div(max(UB.uKP, 1e-6));
    const sigma = n.D.mul(NITKI.grubiej).add(NITKI.grubosc);
    const polowa = float(0.0).toVar();
    polowa.assign(max(sigma.mul(2.0), piksel.mul(NITKI.najwezszaPx)));
    const bliska = cameraProjectionMatrix.element(int(3)).z.div(cameraProjectionMatrix.element(int(2)).z);   // bliska płaszczyzna kamery
    // napływ idzie sprzed dziobu: nitki od rufy krótsze i słabsze, więc kształt pokazuje kierunek skoku
    const odDziobu = float(0.0).toVar();
    odDziobu.assign(gs(-0.85, 0.55, eta));
    // za rufą świeci ślad lotu; przed dziobem nitki się zbiegają, więc każda świeci słabiej; przy samej kamerze gasną
    const jas = positionGeometry.z.mul(sigma.mul(2.0).div(polowa)).mul(gs(-3.6, -1.6, x0)).mul(mix(float(0.35), float(1.0), gs(0.15, 1.3, ro)))
      .mul(gs(bliska.mul(1.1), bliska.mul(2.4), wGlab)).mul(UB.uLad).mul(mix(float(0.3), float(1.0), odDziobu));
    vN.assign(vec4(n.D, positionGeometry.y, jas, E.z));
    vP.assign(vec3(n.pole, n.fala, UB.uLadZasieg.mul(E.w.mul(0.55).add(0.45)).mul(mix(float(0.4), float(1.15), odDziobu))));
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(p.add(wPoprzek.mul(polowa.mul(positionGeometry.y).mul(UB.uKP))), 1.0)));
  })();

  m.colorNode = Fn(() => {
    const D = float(0.0).toVar();
    D.assign(max(vN.x, 0.0));
    const przekroj = max(exp(vN.y.mul(vN.y).mul(-4.0)).sub(0.0183), 0.0);
    const takt = float(0.0).toVar();
    takt.assign(fract(D.add(0.5).mul(sqrt(D.add(0.5))).mul(0.11).add(UB.uLadFaza).add(vN.w)));
    const ogon = float(1.0).sub(takt);
    const puls = ogon.mul(ogon).mul(gs(0.0, 0.10, takt));
    const a = float(0.0).toVar();
    a.assign(przekroj.mul(clamp(vN.z, 0.0, 1.0)).mul(vP.x).mul(gs(vP.z, vP.z.mul(0.3), D)).mul(float(0.16).add(puls.mul(1.6)).add(vP.y.mul(0.6))));
    return vec4(barwaPiany(a.mul(2.6)).mul(float(1.0).sub(exp(a.mul(-1.6)))), 0.0);
  })();
  return m;
}

/** Siatka nitek; warstwę, początek i widoczność ustawia sterownik (lejek.js). */
export function createNitkiMesh() {
  const mesh = new THREE.Mesh(geometriaNitek(), createNitkiMaterial());
  mesh.name = 'kilwater: nitki ładowania';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1.9e6;             // zaraz po bryle
  return mesh;
}
