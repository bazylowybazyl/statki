// Lot Bellatorem nad miastem — PRÓBA „OKRĘT NA WOKSELACH”, iteracja 2 (uwaga użytkownika 2026-12-09: „sam woksel trochę
// nie pasuje, masa kwadratów — to powinny być blachy, gięcie, coś jak w BeamNG”): KRATOWNICA NIEWIDOCZNA, BLACHY NA NIEJ.
//
//  - PŁYTY: model LOD0 Bellatora (bez cięcia) — każda spójna składowa siatki to płyta / część z Blendera (`plytyModelu`
//    w `szablonOkretu.js`). Wierzchołek jest skórowany do ≤ 4 węzłów kratownicy (wagi trójliniowe po środkach komórek,
//    `skorPunktow`): x = Σ w_k (x_k + v_k τ + F_k (p − r_k)), F_k — rama węzła z kObraz. Odkształcona kratownica GNIE płytę
//    (wgniecenie, zgięcie), a płyta nie pęka na kwadraty.
//  - STAN PŁYTY (kernel `kPlyty` raz na krok fizyki, po kroku solvera i kObraz): 0 — przy okręcie (skór tylko do węzłów
//    żywych i połączonych z ramą — etykieta < cap: na brzegu rozdarcia płyta zostaje przy okręcie, wygięta „płatkiem”),
//    1 — na oderwanym kawałku (połączonych z ramą jest mniej niż połowa: skór do żywych węzłów — płyty jadą z kawałkiem
//    burty, wieży, segmentu), 2 — WOLNA PŁYTA (żywych mniej niż połowa — krater wyrwał węzły): sztywna bryła z pozą w chwili
//    oderwania, prędkością węzłów (albo ramy) i odrzutem od kadłuba, koziołkuje i spada (g sceny), staje na gruncie.
//    3 — ROZERWANA (rozjazd przewidywań środka części z jej węzłów > ROZJAZD: część na pęknięciu między kawałkami): sztywno
//    z jednym węzłem (strona połączona z podstawą); gdy ten zginie — wolna. Bez tego słup między odłamanym szczytem
//    a podstawą rozciągał się na setki metrów. Stan tylko rośnie (3 → 2).
//  - SZKIELET: belki kratownicy z Blendera (`assets/ships3d/pancernik-tn_szkielet.json`: dwuteowniki i skrzynki) jako
//    pudła między końcami skórowanymi tak samo — widać je w wyrwach pod zdjętymi płytami; belka rozciągnięta ponad
//    1,6 × długości (rozdarta) albo bez żywych węzłów znika.
// Materiał płyt: materiał kadłubów gry (`createShipMaterial({ shade: true })`, paleta TN), dwustronny (w wyrwie widać
// spód blach), osmalenie z uszkodzenia i żar trafienia jak budynki. Bez alokacji w klatce.
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, storage, instanceIndex, uniform, uniformArray, uint, int, float, vec2, vec3, vec4, positionGeometry, normalGeometry, normalLocal, normalize,
  varyingProperty, varying, select, exp, max, min, mix, smoothstep, mx_noise_float, cross, dot, length, sin, cos, sqrt, Return,
} from 'three/tsl';
import { createShipMaterial } from '../../src/3d/ships3d/shipMaterials3D.tsl.js';
import { WEZLY_PLYTY } from './szablonOkretu.js';

const ZAR_TAU = 1.1;
const ZAR_BARWA = [4.0, 1.25, 0.32];
const SADZA_MIN = 0.15;
/** vec4 na płytę-instancję w buforze stanu: (tryb, czas, 0, 0), C, V, Ω, R kolumny ×3. */
const PL_VEC4 = 7;
/** Rozjazd przewidywań środka części [j.], ponad który część jest rozerwana (tryb 3 — sztywno z jednym węzłem). */
const ROZJAZD = 8;
/** Wolna płyta: odrzut od kadłuba [j./s] (min, zakres), w górę, obrót [rad/s] (min, zakres), grawitacja, grunt. */
export const WOLNE_PLYTY = Object.freeze({ odrzut: [30, 90], wGore: 40, obrot: [0.6, 2.4], g: 400, grunt: 2 });

/**
 * o: { solver, obraz, d (dane pliku LOD0: position, normal, uv, mat, shade, index), skor ({ idx, wag } wierzchołków),
 * plyty ({ plyta, defs, nP }), szkielet ({ wezly, belki } albo null) + skorSzk, paleta, cap }. Wynik: { siatki, material
 * (śpiącego modelu), dodaj(k, od), usun(k), poza(k, c), krok(renderer), rozgrzewka() → przywróć, kernel, stats() }.
 */
export function utworzPlytyOkretu({ solver, obraz, d, skor, plyty, szkielet = null, skorSzk = null, paleta, cap = 16, materialSpi = null, materialPlyt = null, nazwa = 'Bellator-cel' }) {
  const MAX = solver.maxNodes;
  const nP = plyty.nP;
  const wWezR = storage(solver.atrybuty.wez, 'vec4', 3 * MAX).setName('wokWez').toReadOnly();
  const wStanR = storage(solver.atrybuty.stan, 'vec4', 4 * MAX).setName('wokStan').toReadOnly();
  const wRamaR = storage(obraz.atrybuty.rama, 'vec4', 3 * MAX).setName('wokRama').toReadOnly();
  const wDaneR = storage(obraz.atrybuty.dane, 'vec4', obraz.atrybuty.dane.count).setName('wokDane').toReadOnly();
  const wZarR = storage(solver.atrybuty.zar, 'float', MAX).setName('wokZar').toReadOnly();
  const { uTau, uKlatka } = obraz.uniformy;
  const uCap = solver.uniformy.uCap;

  // — definicje płyt (stałe) i stan płyt-instancji
  const aDefs = new THREE.StorageInstancedBufferAttribute(plyty.defs, 4);
  const wDefsR = storage(aDefs, 'vec4', 5 * nP).setName('okrPlytyDefs').toReadOnly();
  const stanDane = new Float32Array(4 * PL_VEC4 * nP * cap);
  const aStan = new THREE.StorageInstancedBufferAttribute(stanDane, 4);
  const wStanP = storage(aStan, 'vec4', PL_VEC4 * nP * cap).setName('okrPlytyStan');
  const wStanPR = storage(aStan, 'vec4', PL_VEC4 * nP * cap).setName('okrPlytyStan').toReadOnly();
  // instancje: [od, czynna, 0, 0], [C, kurs], [V, ω] — poza okrętu na koniec ostatniego kroku (wolna płyta bez żywych węzłów)
  const daneInst = Array.from({ length: 3 * cap }, () => new THREE.Vector4(0, 0, 0, 0));
  const uInst = uniformArray(daneInst, 'vec4').setName('uOkrInst');
  const uDt = uniform(1 / 60).setName('uOkrDt');

  const fv = (e, n) => { const v = float(0).toVar(n); v.assign(e); return v; };
  const v3 = (e, n) => { const v = vec3(0).toVar(n); v.assign(e); return v; };
  const v4 = (e, n) => { const v = vec4(0).toVar(n); v.assign(e); return v; };
  const hasz = (a) => {
    const h = uint(a).bitXor(uint(0x9E3779B1)).mul(uint(0x85EBCA77)).toVar();
    h.assign(h.bitXor(h.shiftRight(uint(13))).mul(uint(0xC2B2AE3D)));
    return h.bitXor(h.shiftRight(uint(16)));
  };
  const u01 = (h, s) => float(h.shiftRight(uint(s)).bitAnd(uint(1023))).div(1023);

  // — kernel płyt: tryb, oderwanie, lot wolnej płyty
  const W = WOLNE_PLYTY;
  const kPlyty = Fn(() => {
    const g = instanceIndex;
    If(g.greaterThanEqual(uint(nP * cap)), () => { Return(); });
    const k = uint(g.div(uint(nP))).toVar('kpK');
    const p = uint(g.sub(k.mul(uint(nP)))).toVar('kpP');
    const I0 = v4(uInst.element(k.mul(uint(3))), 'kpI0');
    If(I0.y.lessThan(0.5), () => { Return(); });
    const od = uint(I0.x).toVar('kpOd');
    const b = uint(g.mul(uint(PL_VEC4))).toVar('kpB');
    const s0 = v4(wStanP.element(b), 'kpS0');
    const tryb = fv(s0.x, 'kpTryb');
    If(tryb.greaterThan(1.5).and(tryb.lessThan(2.5)), () => {
      // wolna płyta: balistycznie, obrót wokół Ω, grunt
      const C = v3(wStanP.element(b.add(uint(1))).xyz, 'kpC');
      const V = v3(wStanP.element(b.add(uint(2))).xyz, 'kpV');
      const Om = v3(wStanP.element(b.add(uint(3))).xyz, 'kpOm');
      If(C.z.greaterThan(float(W.grunt)), () => {
        V.z.subAssign(float(W.g).mul(uDt));
        C.addAssign(V.mul(uDt));
        If(C.z.lessThanEqual(float(W.grunt)), () => { C.z.assign(float(W.grunt)); V.assign(vec3(0)); Om.assign(vec3(0)); });
        // R ← R + (Ω × R) dt, potem Gram–Schmidt
        const r0 = v3(wStanP.element(b.add(uint(4))).xyz, 'kpR0');
        const r1 = v3(wStanP.element(b.add(uint(5))).xyz, 'kpR1');
        r0.addAssign(cross(Om, r0).mul(uDt));
        r1.addAssign(cross(Om, r1).mul(uDt));
        r0.assign(normalize(r0));
        r1.assign(normalize(r1.sub(r0.mul(dot(r0, r1)))));
        wStanP.element(b.add(uint(1))).assign(vec4(C, 0));
        wStanP.element(b.add(uint(2))).assign(vec4(V, 0));
        wStanP.element(b.add(uint(3))).assign(vec4(Om, 0));
        wStanP.element(b.add(uint(4))).assign(vec4(r0, 0));
        wStanP.element(b.add(uint(5))).assign(vec4(r1, 0));
        wStanP.element(b.add(uint(6))).assign(vec4(cross(r0, r1), 0));
      });
      Return();
    });
    // liczenie węzłów płyty: żywe, połączone z ramą; SPÓJNOŚĆ CZĘŚCI: każdy żywy węzeł przewiduje środek części
    // (x + F (c − r)) — rozjazd przewidywań ponad ROZJAZD to część rozerwana między kawałkami (słup na pęknięciu)
    const d0 = v4(wDefsR.element(p.mul(uint(5))), 'kpD0');
    const n0 = fv(d0.x, 'kpN0');
    const cR0 = v3(d0.yzw, 'kpCr0');
    const zywe = fv(0, 'kpZywe');
    const przy = fv(0, 'kpPrzy');
    const pierwszy = int(-1).toVar('kpPierwszy');
    const kotwa = int(-1).toVar('kpKotwa');            // pierwszy żywy połączony z ramą (podstawą)
    const refC = v3(vec3(0), 'kpRefC');
    const rozjazd = fv(0, 'kpRozjazd');
    for (let q = 0; q < WEZLY_PLYTY; q++) {
      const dq = wDefsR.element(p.mul(uint(5)).add(uint(1 + (q >> 2))));
      const qq = [dq.x, dq.y, dq.z, dq.w][q & 3];
      If(qq.greaterThanEqual(0), () => {
        const i = uint(od.add(uint(qq))).toVar(`kpQi${q}`);
        const i3 = uint(i.mul(uint(3))).toVar(`kpQi3${q}`);
        const pw = v4(wWezR.element(i3), `kpQpw${q}`);
        If(pw.w.greaterThanEqual(0), () => {
          zywe.addAssign(1);
          const rel = v3(cR0.sub(wDaneR.element(i.mul(uint(2))).xyz), `kpQrel${q}`);
          const c = v3(pw.xyz.add(wRamaR.element(i3).xyz.mul(rel.x)).add(wRamaR.element(i3.add(uint(1))).xyz.mul(rel.y)).add(wRamaR.element(i3.add(uint(2))).xyz.mul(rel.z)), `kpQc${q}`);
          If(pierwszy.lessThan(0), () => { pierwszy.assign(int(i)); refC.assign(c); }).Else(() => { rozjazd.assign(max(rozjazd, length(c.sub(refC)))); });
          If(wStanR.element(i).z.lessThan(uCap), () => {
            przy.addAssign(1);
            If(kotwa.lessThan(0), () => { kotwa.assign(int(i)); });
          });
        });
      });
    }
    If(tryb.lessThan(0.5).and(przy.mul(2).lessThan(n0)), () => { tryb.assign(1); });
    // tryb 3: część rozerwana — jedzie sztywno z jednym węzłem (strona połączona z podstawą, inaczej pierwszy żywy)
    If(tryb.lessThan(2.5).and(tryb.lessThan(1.5)).and(rozjazd.greaterThan(float(ROZJAZD))), () => {
      tryb.assign(3);
      wStanP.element(b).assign(vec4(3, s0.y, float(select(kotwa.greaterThanEqual(0), kotwa, pierwszy)), 0));
      Return();
    });
    // tryb 3: węzeł części zginął → wolna płyta (niżej, przez warunek żywych)
    If(tryb.greaterThan(2.5), () => {
      const m = uint(s0.z).toVar('kpM');
      If(wWezR.element(m.mul(uint(3))).w.greaterThanEqual(0), () => { Return(); });
      zywe.assign(0);
    });
    If(zywe.mul(2).lessThan(n0).or(tryb.greaterThan(2.5)), () => {
      // oderwanie: poza z pierwszego żywego węzła (rama węzła) albo z ramy okrętu, odrzut od osi kadłuba, obrót z haszu
      // (z trybu 3: węzeł części zginął — pierwszy żywy z listy, jeśli jest)
      const cR = v3(d0.yzw, 'kpCr');
      const C = v3(vec3(0), 'kpCn');
      const V = v3(vec3(0), 'kpVn');
      const r0 = v3(vec3(1, 0, 0), 'kpRn0');
      const r1 = v3(vec3(0, 1, 0), 'kpRn1');
      const I1 = v4(uInst.element(k.mul(uint(3)).add(uint(1))), 'kpI1');
      const I2 = v4(uInst.element(k.mul(uint(3)).add(uint(2))), 'kpI2');
      const cs = fv(cos(I1.w), 'kpCs');
      const sn = fv(sin(I1.w), 'kpSn');
      If(pierwszy.greaterThanEqual(0), () => {
        const i = uint(pierwszy).toVar('kpIm');
        const i3 = uint(i.mul(uint(3))).toVar('kpIm3');
        const F0 = v3(wRamaR.element(i3).xyz, 'kpF0');
        const F1 = v3(wRamaR.element(i3.add(uint(1))).xyz, 'kpF1');
        const F2 = v3(wRamaR.element(i3.add(uint(2))).xyz, 'kpF2');
        const r = v3(wDaneR.element(i.mul(uint(2))).xyz, 'kpRw');
        const rel = v3(cR.sub(r), 'kpRel');
        C.assign(wWezR.element(i3).xyz.add(F0.mul(rel.x)).add(F1.mul(rel.y)).add(F2.mul(rel.z)));
        V.assign(wWezR.element(i3.add(uint(1))).xyz);
        r0.assign(normalize(F0));
        r1.assign(normalize(F1.sub(r0.mul(dot(r0, F1)))));
      }).Else(() => {
        const rx = fv(cR.x.mul(cs).sub(cR.y.mul(sn)), 'kpRx');
        const ry = fv(cR.x.mul(sn).add(cR.y.mul(cs)), 'kpRy');
        C.assign(I1.xyz.add(vec3(rx, ry, cR.z)));
        V.assign(I2.xyz.add(vec3(ry.mul(I2.w).negate(), rx.mul(I2.w), 0)));
        r0.assign(vec3(cs, sn, 0));
        r1.assign(vec3(sn.negate(), cs, 0));
      });
      const h = hasz(g.add(uint(77)));
      const odO = v3(C.sub(I1.xyz), 'kpOdO');
      const dl = fv(max(length(odO.xy), 1), 'kpDl');
      const kier = v3(vec3(odO.x.div(dl), odO.y.div(dl), 0), 'kpKier');
      V.addAssign(kier.mul(float(W.odrzut[0]).add(u01(h, 0).mul(W.odrzut[1]))));
      V.addAssign(vec3(0, 0, float(W.wGore).mul(u01(h, 10))));
      const os = v3(normalize(vec3(u01(h, 4).sub(0.5), u01(h, 14).sub(0.5), u01(h, 20).sub(0.5).add(1e-3))), 'kpOs');
      const Om = v3(os.mul(float(W.obrot[0]).add(u01(h, 2).mul(W.obrot[1]))), 'kpOmN');
      wStanP.element(b.add(uint(1))).assign(vec4(C, 0));
      wStanP.element(b.add(uint(2))).assign(vec4(V, 0));
      wStanP.element(b.add(uint(3))).assign(vec4(Om, 0));
      wStanP.element(b.add(uint(4))).assign(vec4(r0, 0));
      wStanP.element(b.add(uint(5))).assign(vec4(r1, 0));
      wStanP.element(b.add(uint(6))).assign(vec4(cross(r0, r1), 0));
      tryb.assign(2);
    });
    wStanP.element(b).assign(vec4(tryb, s0.y, 0, 0));
  })().compute(nP * cap).setName('okrPlyty');

  // — wierzchołek: skór do węzłów (tryb 0 / 1) albo sztywna wolna płyta (tryb 2)
  const vUszk = varyingProperty('vec2', 'vOkrPlUszk');
  // wierzchołek bez własnego dobrego węzła (krater zabrał jego węzły): 1 — fragmenty przy nim się nie rysują (wyrwa w blasze)
  const vMartwy = varyingProperty('float', 'vOkrPlMartwy');
  // Spójność skóry: przewidywanie wierzchołka z każdego węzła (x_k + F_k (p − r_k)); do średniej wchodzą tylko te w promieniu
  // SPOJNOSC od przewidywania pierwszego dobrego węzła (wagi z wypieku malejąco) — węzeł wyrwany kraterem nie ciągnie płyty
  // w długi kolec, płyta na rozdarciu rozrywa się (płatki).
  const SPOJNOSC = 14;
  const skora = (pRest, nRest, idx, wag, k, od, tryb, nazwa) => {
    const acc = v3(vec3(0), `${nazwa}Acc`);
    const nacc = v3(vec3(0), `${nazwa}Nacc`);
    const ws = fv(0, `${nazwa}Ws`);
    const us = vec2(0).toVar(`${nazwa}Us`);
    const ref = v3(vec3(0), `${nazwa}Ref`);
    const maRef = fv(0, `${nazwa}MaRef`);
    const ix = [idx.x, idx.y, idx.z, idx.w], wx = [wag.x, wag.y, wag.z, wag.w];
    for (let t = 0; t < 4; t++) {
      If(ix[t].greaterThanEqual(0), () => {
        const i = uint(od.add(uint(ix[t]))).toVar(`${nazwa}I${t}`);
        const i3 = uint(i.mul(uint(3))).toVar(`${nazwa}I3${t}`);
        const pw = v4(wWezR.element(i3), `${nazwa}Pw${t}`);
        const dobry = pw.w.greaterThanEqual(0).and(tryb.greaterThan(0.5).or(wStanR.element(i).z.lessThan(uCap)));
        If(dobry, () => {
          const F0 = v4(wRamaR.element(i3), `${nazwa}F0${t}`);
          const F1 = v3(wRamaR.element(i3.add(uint(1))).xyz, `${nazwa}F1${t}`);
          const F2 = v3(wRamaR.element(i3.add(uint(2))).xyz, `${nazwa}F2${t}`);
          const rel = v3(pRest.sub(wDaneR.element(i.mul(uint(2))).xyz), `${nazwa}Rel${t}`);
          const x = v3(pw.xyz.add(wWezR.element(i3.add(uint(1))).xyz.mul(uTau)), `${nazwa}X${t}`);
          const c = v3(x.add(F0.xyz.mul(rel.x)).add(F1.mul(rel.y)).add(F2.mul(rel.z)), `${nazwa}C${t}`);
          If(maRef.lessThan(0.5), () => { ref.assign(c); maRef.assign(1); });
          If(length(c.sub(ref)).lessThan(float(SPOJNOSC)), () => {
            acc.addAssign(c.mul(wx[t]));
            if (nRest) nacc.addAssign(F0.xyz.mul(nRest.x).add(F1.mul(nRest.y)).add(F2.mul(nRest.z)).mul(wx[t]));
            ws.addAssign(wx[t]);
            const zk = fv(wZarR.element(i), `${nazwa}Zk${t}`);
            const zar = fv(select(zk.greaterThan(0), exp(max(uKlatka.sub(zk), 0).div(60 * ZAR_TAU).negate()), float(0)), `${nazwa}Zar${t}`);
            us.assign(max(us, vec2(F0.w, zar)));
          });
        });
      });
    }
    return { acc, nacc, ws, us };
  };

  const pozycjaPlyt = Fn(() => {
    const iO = attribute('iOkrPl', 'vec4');
    const plA = attribute('aPlyta', 'float');
    const idx = attribute('aSkIdx', 'vec4');
    const wag = attribute('aSkWag', 'vec4');
    const nl = attribute('normal', 'vec3');
    const k = uint(iO.y.add(0.5)).toVar('plK');
    const od = uint(iO.x.add(0.5)).toVar('plOd');
    const pl = uint(plA.add(0.5)).toVar('plP');
    const b = uint(k.mul(uint(nP)).add(pl).mul(uint(PL_VEC4))).toVar('plB');
    const tryb = fv(wStanPR.element(b).x, 'plTryb');
    const P = v3(vec3(0), 'plPoz');
    const N = v3(nl, 'plN');
    const Us = vec2(0).toVar('plUs');
    const martwy = fv(0, 'plMartwy');
    If(tryb.greaterThan(2.5), () => {
      // tryb 3: sztywno z węzłem części
      const m = uint(wStanPR.element(b).z).toVar('plM');
      const m3 = uint(m.mul(uint(3))).toVar('plM3');
      const F0 = v4(wRamaR.element(m3), 'plMF0');
      const F1 = v3(wRamaR.element(m3.add(uint(1))).xyz, 'plMF1');
      const F2 = v3(wRamaR.element(m3.add(uint(2))).xyz, 'plMF2');
      const rel = v3(positionGeometry.sub(wDaneR.element(m.mul(uint(2))).xyz), 'plMrel');
      P.assign(wWezR.element(m3).xyz.add(wWezR.element(m3.add(uint(1))).xyz.mul(uTau)).add(F0.xyz.mul(rel.x)).add(F1.mul(rel.y)).add(F2.mul(rel.z)));
      N.assign(normalize(F0.xyz.mul(nl.x).add(F1.mul(nl.y)).add(F2.mul(nl.z))));
      Us.assign(vec2(F0.w, 0));
    }).ElseIf(tryb.greaterThan(1.5), () => {
      const C = v3(wStanPR.element(b.add(uint(1))).xyz.add(wStanPR.element(b.add(uint(2))).xyz.mul(uTau)), 'plC');
      const r0 = v3(wStanPR.element(b.add(uint(4))).xyz, 'plR0');
      const r1 = v3(wStanPR.element(b.add(uint(5))).xyz, 'plR1');
      const r2 = v3(wStanPR.element(b.add(uint(6))).xyz, 'plR2');
      const cR = v3(wDefsR.element(pl.mul(uint(5))).yzw, 'plCr');
      const rel = v3(positionGeometry.sub(cR), 'plRel');
      P.assign(C.add(r0.mul(rel.x)).add(r1.mul(rel.y)).add(r2.mul(rel.z)));
      N.assign(normalize(r0.mul(nl.x).add(r1.mul(nl.y)).add(r2.mul(nl.z))));
      Us.assign(vec2(0.6, 0));
    }).Else(() => {
      const s = skora(positionGeometry, nl, idx, wag, k, od, tryb, 'plS');
      If(s.ws.greaterThan(1e-4), () => {
        P.assign(s.acc.div(s.ws));
        N.assign(normalize(s.nacc));
        Us.assign(s.us);
      }).Else(() => {
        martwy.assign(1);
        // żaden węzeł wierzchołka nie pasuje do trybu (krater zabrał jego węzły): sztywno z pierwszym dobrym węzłem z listy
        // płyty; bez żadnego — wierzchołek zapada się w środek płyty w pozie okrętu (trójkąt bez pikseli)
        const jest = fv(0, 'plJest');
        const cR = v3(wDefsR.element(pl.mul(uint(5))).yzw, 'plCrF');
        for (let q = 0; q < WEZLY_PLYTY; q++) {
          const dq = wDefsR.element(pl.mul(uint(5)).add(uint(1 + (q >> 2))));
          const qq = [dq.x, dq.y, dq.z, dq.w][q & 3];
          If(jest.lessThan(0.5).and(qq.greaterThanEqual(0)), () => {
            const i = uint(od.add(uint(qq))).toVar(`plFi${q}`);
            const i3 = uint(i.mul(uint(3))).toVar(`plFi3${q}`);
            const pw = v4(wWezR.element(i3), `plFpw${q}`);
            If(pw.w.greaterThanEqual(0).and(tryb.greaterThan(0.5).or(wStanR.element(i).z.lessThan(uCap))), () => {
              const F0 = v4(wRamaR.element(i3), `plFF0${q}`);
              const F1 = v3(wRamaR.element(i3.add(uint(1))).xyz, `plFF1${q}`);
              const F2 = v3(wRamaR.element(i3.add(uint(2))).xyz, `plFF2${q}`);
              const rel = v3(positionGeometry.sub(wDaneR.element(i.mul(uint(2))).xyz), `plFrel${q}`);
              P.assign(pw.xyz.add(wWezR.element(i3.add(uint(1))).xyz.mul(uTau)).add(F0.xyz.mul(rel.x)).add(F1.mul(rel.y)).add(F2.mul(rel.z)));
              N.assign(normalize(F0.xyz.mul(nl.x).add(F1.mul(nl.y)).add(F2.mul(nl.z))));
              Us.assign(vec2(F0.w, 0));
              jest.assign(1);
            });
          });
        }
        If(jest.lessThan(0.5), () => {
          const I1 = v4(uInst.element(k.mul(uint(3)).add(uint(1))), 'plI1');
          const cs = fv(cos(I1.w), 'plCs');
          const sn = fv(sin(I1.w), 'plSn');
          P.assign(I1.xyz.add(vec3(cR.x.mul(cs).sub(cR.y.mul(sn)), cR.x.mul(sn).add(cR.y.mul(cs)), cR.z)));
        });
      });
    });
    vUszk.assign(Us);
    vMartwy.assign(martwy);
    normalLocal.assign(N);
    return P;
  })();

  // materiał śpiącego modelu i płyt: ten sam graf barw, płyty — inna pozycja, ślady trafień, dwustronny
  // budowla (`materialSpi`, `materialPlyt` — ten sam graf barw z węzłami colorNode, roughnessNode, emissiveNode): materiał z zewnątrz
  const material = materialSpi ?? createShipMaterial({ shade: true, palette: paleta, name: `${nazwa} — kadłub (śpi)` });
  const mat = materialPlyt ?? createShipMaterial({ shade: true, palette: paleta, name: `${nazwa} — płyty` });
  mat.positionNode = pozycjaPlyt;
  mat.maskNode = vMartwy.lessThan(0.5);
  // jednostronny jak model gry (dwustronny: spód nakładanych płyt przebijał przez kadłub — kratka trójkątów)
  const vPm = varying(positionGeometry, 'vOkrPlPm');
  const sadzaN = mx_noise_float(vPm.mul(0.07)).mul(0.5).add(0.5);
  const pokrycie = smoothstep(sadzaN, sadzaN.add(0.18), vUszk.x.mul(1.8));
  mat.colorNode = vec4(mat.colorNode.rgb.mul(mix(float(1), float(SADZA_MIN), pokrycie)), 1);
  mat.roughnessNode = mix(mat.roughnessNode, float(0.95), pokrycie);
  mat.emissiveNode = mat.emissiveNode.mul(float(1).sub(pokrycie.mul(0.9))).add(vec3(...ZAR_BARWA).mul(vUszk.y).mul(sadzaN.mul(0.6).add(0.4)));

  // geometria płyt: LOD0 indeksowany, atrybuty płyty i skóry przeplecione (limit 8 buforów wierzchołków)
  const m = d.position.length / 3;
  const ms = new Float32Array(4 * m);
  for (let v = 0; v < m; v++) { ms[4 * v] = d.mat[v]; ms[4 * v + 1] = d.shade ? d.shade[2 * v] : 0; ms[4 * v + 2] = d.shade ? d.shade[2 * v + 1] : 1; ms[4 * v + 3] = plyty.plyta[v]; }
  const bMs = new THREE.InterleavedBuffer(ms, 4);
  const sk = new Float32Array(8 * m);
  for (let v = 0; v < m; v++) for (let t = 0; t < 4; t++) { sk[8 * v + t] = skor.idx[4 * v + t]; sk[8 * v + 4 + t] = skor.wag[4 * v + t]; }
  const bSk = new THREE.InterleavedBuffer(sk, 8);
  const dInst = new Float32Array(4 * cap);
  const bInst = new THREE.InstancedInterleavedBuffer(dInst, 4, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(d.position), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(d.normal), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(d.uv), 2));
  g.setAttribute('aMat', new THREE.InterleavedBufferAttribute(bMs, 1, 0));
  g.setAttribute('aShade', new THREE.InterleavedBufferAttribute(bMs, 2, 1));
  g.setAttribute('aPlyta', new THREE.InterleavedBufferAttribute(bMs, 1, 3));
  g.setAttribute('aSkIdx', new THREE.InterleavedBufferAttribute(bSk, 4, 0));
  g.setAttribute('aSkWag', new THREE.InterleavedBufferAttribute(bSk, 4, 4));
  g.setAttribute('iOkrPl', new THREE.InterleavedBufferAttribute(bInst, 4, 0));
  g.setIndex(new THREE.BufferAttribute(d.index.slice(), 1));
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e7), new THREE.Vector3(1e7, 1e7, 1e7));
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = `${nazwa} — płyty`;
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = false;
  const siatki = [mesh];

  // — szkielet: pudło na belkę między końcami skórowanymi (tryb „żywe węzły”), rozdarta belka znika
  let meshSzk = null, bSzk = null, dSzk = null, nB = 0;
  const REK_B = 24;
  if (szkielet && skorSzk) {
    nB = szkielet.belki.length;
    dSzk = new Float32Array(REK_B * nB * cap);
    const wz = szkielet.wezly;
    for (let k = 0; k < cap; k++) {
      for (let q = 0; q < nB; q++) {
        const be = szkielet.belki[q], o = REK_B * (k * nB + q);
        for (let t = 0; t < 4; t++) {
          dSzk[o + t] = skorSzk.idx[4 * be.a + t]; dSzk[o + 4 + t] = skorSzk.wag[4 * be.a + t];
          dSzk[o + 8 + t] = skorSzk.idx[4 * be.b + t]; dSzk[o + 12 + t] = skorSzk.wag[4 * be.b + t];
        }
        dSzk[o + 16] = wz[be.a][0]; dSzk[o + 17] = wz[be.a][1]; dSzk[o + 18] = wz[be.a][2]; dSzk[o + 19] = be.przekroj?.w ?? 4;
        dSzk[o + 20] = wz[be.b][0]; dSzk[o + 21] = wz[be.b][1]; dSzk[o + 22] = wz[be.b][2]; dSzk[o + 23] = -1;   // od (−1 — śpi)
      }
    }
    bSzk = new THREE.InstancedInterleavedBuffer(dSzk, REK_B, 1);
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0.5, 0, 0);
    const gs = new THREE.InstancedBufferGeometry();
    gs.index = box.index;
    gs.setAttribute('position', box.attributes.position);
    gs.setAttribute('normal', box.attributes.normal);
    for (const [nazwa, off] of [['iSzAi', 0], ['iSzAw', 4], ['iSzBi', 8], ['iSzBw', 12], ['iSzA', 16], ['iSzB', 20]]) gs.setAttribute(nazwa, new THREE.InterleavedBufferAttribute(bSzk, 4, off));
    gs.instanceCount = 0;
    gs.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    gs.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e7), new THREE.Vector3(1e7, 1e7, 1e7));
    const ms2 = new THREE.MeshStandardNodeMaterial({ color: 0x5a5d61, metalness: 0.75, roughness: 0.5 });
    ms2.name = 'Bellator-cel — szkielet';
    ms2.positionNode = Fn(() => {
      const A = attribute('iSzA', 'vec4'), B = attribute('iSzB', 'vec4');
      const od = float(B.w).toVar('szOd');
      const P = v3(vec3(0, 0, -1e5), 'szP');
      const N = v3(normalGeometry, 'szN');
      If(od.greaterThanEqual(0), () => {
        const odU = uint(od.add(0.5)).toVar('szOdU');
        const sa = skora(A.xyz, null, attribute('iSzAi', 'vec4'), attribute('iSzAw', 'vec4'), uint(0), odU, float(1), 'szA');
        const sb = skora(B.xyz, null, attribute('iSzBi', 'vec4'), attribute('iSzBw', 'vec4'), uint(0), odU, float(1), 'szB');
        If(sa.ws.greaterThan(1e-4).and(sb.ws.greaterThan(1e-4)), () => {
          const a = v3(sa.acc.div(sa.ws), 'szAa');
          const bb = v3(sb.acc.div(sb.ws), 'szBb');
          const os = v3(bb.sub(a), 'szOs');
          const L = fv(length(os), 'szL');
          const L0 = fv(length(B.xyz.sub(A.xyz)), 'szL0');
          If(L.lessThan(L0.mul(1.6).add(2)).and(L.greaterThan(1e-3)), () => {
            const e = v3(os.div(L), 'szE');
            const u = v3(normalize(cross(e, select(e.z.abs().lessThan(0.9), vec3(0, 0, 1), vec3(1, 0, 0)))), 'szU');
            const w = v3(cross(e, u), 'szW');
            const s = fv(A.w, 'szS');
            P.assign(a.add(e.mul(positionGeometry.x.mul(L))).add(u.mul(positionGeometry.y.mul(s))).add(w.mul(positionGeometry.z.mul(s))));
            N.assign(normalize(e.mul(normalGeometry.x).add(u.mul(normalGeometry.y)).add(w.mul(normalGeometry.z))));
          });
        });
      });
      normalLocal.assign(N);
      return P;
    })();
    meshSzk = new THREE.Mesh(gs, ms2);
    meshSzk.name = `${nazwa} — szkielet`;
    meshSzk.frustumCulled = false; meshSzk.castShadow = true; meshSzk.receiveShadow = true; meshSzk.visible = false;
    siatki.push(meshSzk);
  }

  // — instancje (cele obudzone): rekordy siatki płyt, szkieletu i uniformy kernela
  const lista = [];                // { k, od }
  const doW = (a, s, c) => { a.addUpdateRange(s, c); a.needsUpdate = true; };
  const zapisz = () => {
    lista.forEach((e, j) => { dInst[4 * j] = e.od; dInst[4 * j + 1] = e.k; });
    bInst.needsUpdate = true;
    g.instanceCount = lista.length;
    mesh.visible = lista.length > 0;
    if (meshSzk) { meshSzk.geometry.instanceCount = nB * cap; meshSzk.visible = lista.length > 0; }
  };
  return {
    siatki, material, kernel: kPlyty, nP,
    /** Cel k obudzony w węzłach [od, …): stan płyt od zera (wszystkie przy okręcie), szkielet celu widoczny. */
    dodaj(k, od) {
      if (lista.some((e) => e.k === k)) return false;
      lista.push({ k, od });
      stanDane.fill(0, 4 * PL_VEC4 * nP * k, 4 * PL_VEC4 * nP * (k + 1));
      doW(aStan, 4 * PL_VEC4 * nP * k, 4 * PL_VEC4 * nP);
      daneInst[3 * k].set(od, 1, 0, 0);
      if (dSzk) { for (let q = 0; q < nB; q++) dSzk[REK_B * (k * nB + q) + 23] = od; doW(bSzk, REK_B * k * nB, REK_B * nB); }
      zapisz();
      return true;
    },
    usun(k) {
      const j = lista.findIndex((e) => e.k === k);
      if (j < 0) return;
      lista.splice(j, 1);
      daneInst[3 * k].set(0, 0, 0, 0);
      if (dSzk) { for (let q = 0; q < nB; q++) dSzk[REK_B * (k * nB + q) + 23] = -1; doW(bSzk, REK_B * k * nB, REK_B * nB); }
      zapisz();
    },
    /** Poza okrętu k na koniec kroku (wolna płyta bez żywych węzłów startuje z niej). */
    poza(k, c) { daneInst[3 * k + 1].set(c.x, c.y, c.z, c.kurs); daneInst[3 * k + 2].set(c.vx, c.vy, 0, c.om); },
    /** Po kroku solvera i kObraz: kernel płyt. */
    krok(renderer) { if (lista.length) renderer.compute(kPlyty); },
    async rozgrzejKernel(renderer) { await renderer.computeAsync(kPlyty); },
    /** Rozgrzewka pod kurtyną: instancja MARTWYCH węzłów (MAX − 2 — pula ich nie przydziela), szkielet z tym samym od. */
    rozgrzewka() {
      dInst[0] = MAX - 2; dInst[1] = 0; bInst.needsUpdate = true;
      g.instanceCount = 1; mesh.visible = true;
      if (meshSzk) { for (let q = 0; q < Math.min(2, nB); q++) dSzk[REK_B * q + 23] = MAX - 40; bSzk.needsUpdate = true; meshSzk.geometry.instanceCount = 2; meshSzk.visible = true; }
      return () => {
        if (meshSzk) { for (let q = 0; q < Math.min(2, nB); q++) dSzk[REK_B * q + 23] = -1; bSzk.needsUpdate = true; }
        zapisz();
      };
    },
    /** Narzędzia: liczba płyt celu k w trybach [przy, na oderwanym kawałku, wolne, rozerwane — sztywno z węzłem] (odczyt z karty). */
    async tryby(renderer, k) {
      const f = new Float32Array(await renderer.getArrayBufferAsync(aStan));
      const n = [0, 0, 0, 0];
      for (let p = 0; p < nP; p++) n[Math.min(3, Math.round(f[4 * PL_VEC4 * (k * nP + p)]))]++;
      return n;
    },
    stats: () => ({ instancje: lista.length, plyt: nP, wierzcholkow: m, trojkatow: d.index.length / 3, belek: nB, buforStanuMB: +(stanDane.byteLength / 1e6).toFixed(1) }),
  };
}
