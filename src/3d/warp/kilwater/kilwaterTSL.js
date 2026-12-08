// src/3d/warp/kilwater/kilwaterTSL.js
//
// KILWATER SKOKU GRACZA — TSL tafli przestrzeni i strug (wdrożenie dema `dema/warp-kilwater-gemini/kilwaterTSL.js`,
// 2026-12-08; opis i decyzje użytkownika: docs/WARP-KILWATER-wdrozenie.md, reguła `warp-efekty`). Wzory, stałe i barwy
// bez zmian względem dema (przekład 1:1 prototypu Gemini z uwagami użytkownika: szerokość, narastanie, efekty ładowania,
// kop „refrakcja do wewnątrz”, zakończenie „Osiadanie”). Różnice wobec dema — tylko droga obrazu w grze:
//   • tło pod taflą = `Core3D.kilwaterBackdrop` (kopia rozwiązanego celu sceny przed passem gry — pass `kilwater`,
//     core3d.js: _runKilwaterPass), nie `viewportTexture` w środku passa świata (demo wymagało msaaResolveOnce = false);
//     próbka `level(0)` (tekstura bez mipmap — ten sam teksel co `textureSample`, bez wymogu jednolitego przepływu);
//   • gradient tafli „auto” (jak LOD 0,5 partii jednostek dema): trzy próbki pola tylko tam, gdzie tafla ma treść (wartość
//     albo spadek z pochodnych ekranu ≥ 0,002 — poniżej obraz i tak znika, próg widoczności 0,0025); `U.uLod` = 1 —
//     gradient z pochodnych ekranu w całym kadrze (preset Niska), 0 — trzy próbki wszędzie (demo, A/B);
//   • siatki na warstwach passa `kilwater` (tafla — KILWATER_PLANE_LAYER, dolne strugi — KILWATER_UNDER_LAYER) i warstwie 0
//     (górne strugi — nad statkiem, jak w demie); płaszczyzna tafli 4000 × 4000 j. wzoru (demo: 360 — kadr stały, gra
//     oddala kamerę w skoku i przylocie, a klin sięga brzegu kadru).
// Układ: jak w demie — płaszczyzna XZ wzoru = płaszczyzna gry (X → x, Z → y gry, Y → z), jednostka wzoru = k j. gry
// (k = długość kadłuba / 5,035); siatki w układzie lokalnym (X, Y sceny) = (X, −Z) wzoru, mesh.position = początek wzoru,
// mesh.scale = k (kilwaterGracza.js). Uniformy od zer (pułapka 46).
//
// Różnice zapisu wzoru Gemini (jak w demie): smoothstep z krawędziami e0 > e1 — `gs`; potęgi całkowite mnożeniem;
// UV ekranu y w dół (TSL `screenUV`) — przesunięcie y z odwrotnym znakiem.

import * as THREE from 'three/webgpu';
import {
  Fn, If, Discard, abs, clamp, cos, dot, exp, float, floor, fract, length, max, min, mix, pow, positionGeometry, screenUV,
  select, sign, sin, sqrt, uniform, uv, varying, varyingProperty, vec2, vec3, vec4, texture, attribute, mod, dFdx, dFdy,
  uniformArray, instanceIndex, int
} from 'three/tsl';
import { IMPLOZJA } from './ksztalt.js';

// ---------------------------------------------------------------------------
// Uniformy tafli — nazwy i znaczenie jak we wzorze. Wszystkie od zer (pułapka 46).
// ---------------------------------------------------------------------------
export const U = {
  uTime: uniform(0),
  uWakePhase: uniform(0),
  uShipPos: uniform(new THREE.Vector2(0, 0)),
  uForward: uniform(new THREE.Vector2(0, 0)),
  uRight: uniform(new THREE.Vector2(0, 0)),
  uWakeStrength: uniform(0),
  uChargeTension: uniform(0),
  uFlashIntensity: uniform(0),
  uShockOrigin: uniform(new THREE.Vector2(0, 0)),
  uShockRadius: uniform(0),
  uShockAlpha: uniform(0),
  uOvertakeOffset: uniform(0),
  uOvertakeStrength: uniform(0),
  uUserRefraction: uniform(0),
  uUserWake: uniform(0),
  // ETAP 3 (sprzęg z wejściem i wyjściem z gry; nie ze wzoru): ścieśnienie klina i fali doganiającej w poprzek kursu
  // (mnożnik współrzędnej bocznej; 1 — kilwater wzoru bez zmian): kilwater rozchyla się z osi smugi kopu gry i zwija się
  // do osi w wyjściu. Od 1 (nie od zera — pułapka 46 dotyczy wartości wracających do zer; ta nigdy nie jest 0).
  uWakeSqueeze: uniform(1),
  uOverSqueeze: uniform(1),
  // KSZTAŁT I NARASTANIE (ksztalt.js — uwagi użytkownika 2026-12-05; nie ze wzoru). Wartości startowe = kilwater bez zmian
  // (mnożniki dają dokładnie 1): uWideK — 1 / szerokość (mnożnik współrzędnej w poprzek kursu klina i fali doganiającej),
  // uGrowEnd / uGrowSoft — koniec klina w ośrodku wzdłuż kursu względem okrętu i półszerokość jego miękkiego brzegu,
  // uOverFront / uOverSoft — długość fali doganiającej za jej wierzchołkiem i półszerokość miękkiego końca [j. wzoru;
  // > 1e4 — cała fala]. Żaden nie wraca do zera (pułapka 46).
  uWideK: uniform(1),
  uGrowEnd: uniform(-1e5),
  uGrowSoft: uniform(1),
  uOverFront: uniform(1e5),
  uOverSoft: uniform(1),
  // zanik ogona klina i czoła fali doganiającej [j. wzoru za / przed okrętem] — gracz bez zaniku (daleko)
  uTail: uniform(1e5),
  uFront: uniform(1e5),
  // poszerzanie fali doganiającej z przesunięciem (wzór: 1 / (1 + 0,014 · przesunięcie) — × 1,84 na końcu); mnożnik
  // współczynnika: 1 — wzór, 0 — fala nie poszerza się (ksztalt.js: overSpreadOf — przy węższej fali)
  uOverSpread: uniform(1),
  // ścieśnienie czoła fali doganiającej (łuk przed jej wierzchołkiem: parabola i obwiednia w poprzek) ponad szerokość —
  // wzór: łuk ~2 × szerzej niż ramiona klina; 1 — wzór (ksztalt.js: surgeNarrowOf)
  uSurgeK: uniform(1),
  // rozmiar pierścieni ładowania (napinanie metryki; ksztalt.js: chargeSize — wzór 1) i √rozmiaru (odstęp pierścieni)
  uChargeSize: uniform(1),
  uChargeWave: uniform(1),
  // EFEKTY ŁADOWANIA do łączenia (ksztalt.js: LADOWANIE, panel „Ładowanie”; 0 / 1): A = (1 wgniecenie, 2 zasysanie,
  // 3 fala dziobowa, 4 korytarz kursu), B = (5 pierścienie zbiegające się, 6 pęknięcia, pierścienie Gemini, —);
  // uChargeP — postęp ładowania 0…1 (liniowo; po kopie 1). Od zer (pułapka 46).
  uChargeFxA: uniform(new THREE.Vector4(0, 0, 0, 0)),
  uChargeFxB: uniform(new THREE.Vector4(0, 0, 0, 0)),
  uChargeP: uniform(0),
  // KOP (ksztalt.js: LADOWANIE, grupa „kop”): x — świetlny pierścień Gemini na zewnątrz (wzór), y — refrakcja do wewnątrz
  // (uwaga użytkownika 2026-12-06); uKickT — czas względem kopu [s] (przed kopem ujemny; poza ładowaniem daleko — 1e3).
  // Od zer / daleko (pułapka 46).
  uKickFx: uniform(new THREE.Vector2(0, 0)),
  uKickT: uniform(1e3),
  // środek wiru odlotu wzdłuż kursu względem środka okrętu wzoru [j. wzoru] — korytarz kursu kończy się w nim (daleko — bez
  // wiru: korytarz jak dotąd)
  uVortexS: uniform(1e5),
  // ZAKOŃCZENIE „Osiadanie” (ksztalt.js: OSIADANIE): klin zakotwiczony w ośrodku — wzór klina liczony w s + uWakeShift [j. wzoru]
  // (statek wysuwa się z niego), żyłki klina × uWakeDetail (1 → 0: żyłki gasną przed jasnością), podniesienie z samej
  // refrakcji uSettle = (s środka grzbietu, amplituda). Wartości startowe = kilwater bez zmian (bit w bit).
  uWakeShift: uniform(0),
  uWakeDetail: uniform(1),
  uSettle: uniform(new THREE.Vector2(0, 0)),
  // GRA (nie demo): LOD gradientu tafli (kilwaterGracza.js: KILWATER_LOD — 1 — trzy próbki wszędzie, jak demo; 2 — „auto”:
  // trzy próbki tylko na treści; 3 — z pochodnych ekranu w całym kadrze, preset Niska; bez zera — pułapka 46), widoczność
  // tafli (1; zero — tafla pusta, przy zerze i tak nic nie rysuje) i mnożnik przesunięcia refrakcji (1 = wzór).
  uLod: uniform(2),
  uVis: uniform(0),
  uRefrK: uniform(1)
};

/** smoothstep GLSL (t·t·(3 − 2t)) dla dowolnych krawędzi (także e0 > e1). */
export const gs = (e0, e1, x) => {
  const t = clamp(float(x).sub(e0).div(float(e1).sub(e0)), 0.0, 1.0);
  return t.mul(t).mul(float(3.0).sub(t.mul(2.0)));
};
const sq = (x) => x.mul(x);

// hash / vnoise / ridgedVeins wzoru. ridgedVeins = funkcja z layoutem (czysta: faza fal jako parametr, hash i vnoise
// wklejone — bez wołania innych funkcji z layoutem, pułapka 35).
function hash(p) {
  const q = fract(p.mul(vec2(123.34, 456.21))).toVar();
  q.addAssign(dot(q, q.add(45.32)));
  return fract(q.x.mul(q.y));
}
function vnoise(p) {
  const i = floor(p).toVar();
  const f0 = fract(p).toVar();
  const f = f0.mul(f0).mul(vec2(3.0).sub(f0.mul(2.0))).toVar();
  const a = hash(i);
  const b = hash(i.add(vec2(1.0, 0.0)));
  const c = hash(i.add(vec2(0.0, 1.0)));
  const d = hash(i.add(vec2(1.0, 1.0)));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
const ridgedVeins = Fn(([p0, wakePhase]) => {
  const p = vec2(p0).toVar();
  const sum = float(0.0).toVar();
  const amp = float(0.55).toVar();
  // mat2(0.80, -0.60, 0.60, 0.80) GLSL (kolumny): m·p = (0,8 px + 0,6 py, −0,6 px + 0,8 py)
  for (let i = 0; i < 4; i++) {
    const n = vnoise(p);
    const r0 = float(1.0).sub(abs(n.mul(2.0).sub(1.0))).toVar();
    const ridge = r0.mul(r0).mul(r0);
    sum.addAssign(ridge.mul(amp));
    const mp = vec2(p.x.mul(0.80).add(p.y.mul(0.60)), p.x.mul(-0.60).add(p.y.mul(0.80)));
    p.assign(mp.mul(2.12).add(vec2(wakePhase.mul(0.15), wakePhase.mul(-0.25))));
    amp.mulAssign(0.5);
  }
  return sum;
}).setLayout({ name: 'kilwaterGeminiRidgedVeins', type: 'float', inputs: [{ name: 'p0', type: 'vec2' }, { name: 'wakePhase', type: 'float' }] });

/** computeKelvinWakeProfile wzoru (wklejana): vec2(height, foam). */
function kelvinProfile(sRel, sideAbs, rawSide, flowPhase, wakeLenFade, wp, detail = null) {
  // 1. łuk dziobowy
  const bowCurve = float(2.95).sub(rawSide.mul(0.34).mul(rawSide));
  const dBow = sRel.sub(bowCurve).toVar();
  const bowEnv = exp(abs(rawSide).mul(-0.36)).mul(gs(-7.5, 1.2, sRel)).toVar();
  const bowCrest = exp(sq(dBow).negate().div(0.32)).mul(bowEnv).toVar();
  const bowSubWave = exp(sq(dBow.add(0.85)).negate().div(0.45)).mul(bowEnv).mul(0.45).toVar();
  // 2. klin V
  const sBehind = max(0.0, float(2.4).sub(sRel)).toVar();
  const inWakeRegion = gs(2.8, 1.2, sRel).toVar();
  const armPos = float(0.38).add(sBehind.mul(0.202)).toVar();
  const distToArm = sideAbs.sub(armPos).toVar();
  const armSigma = float(0.42).add(sBehind.mul(0.022));
  const outerArm = exp(sq(distToArm).negate().div(sq(armSigma))).toVar();
  const insideMask = gs(1.2, -0.35, distToArm).mul(gs(armPos.negate().sub(0.5), armPos.mul(-0.08), distToArm.negate())).toVar();
  const k0 = float(0.5).add(cos(distToArm.mul(4.6).sub(sBehind.mul(0.52)).add(flowPhase.mul(1.15))).mul(0.5));
  const kelvinOsc = pow(max(k0, 0.0), 3.2);
  const innerArms = kelvinOsc.mul(exp(max(0.0, distToArm.negate()).negate().div(float(1.8).add(sBehind.mul(0.095))))).mul(insideMask).toVar();
  const veinCoord = vec2(sBehind.mul(0.26).sub(flowPhase.mul(1.45)), rawSide.mul(1.05).sub(sign(rawSide).mul(sBehind).mul(0.19))).toVar();
  // detail (zakończenie „Osiadanie”): żyłki → średnia 0,45 (ramiona gładkie, ta sama jasność); 1 / brak — bez zmian
  const veinsRaw = ridgedVeins(veinCoord, wp);
  const fineRaw = ridgedVeins(veinCoord.mul(2.3).add(vec2(3.7, -1.9)), wp);
  const veins = (detail ? mix(float(0.45), veinsRaw, detail) : veinsRaw).toVar();
  const fineVeins = (detail ? mix(float(0.45), fineRaw, detail) : fineRaw).toVar();
  // ślad środkowy
  const centerEnv = exp(sq(rawSide).negate().div(float(0.48).add(sBehind.mul(0.045)))).mul(gs(0.6, -2.5, sRel));
  const turbRaw = ridgedVeins(vec2(sBehind.mul(0.38).sub(flowPhase.mul(2.1)), rawSide.mul(2.4)), wp);
  const centerTurbulence = detail ? mix(float(0.45), turbRaw, detail) : turbRaw;
  const centerTrack = centerEnv.mul(float(0.35).add(centerTurbulence.mul(0.85))).mul(exp(sBehind.mul(-0.012))).toVar();
  const longTail = exp(sBehind.negate().mul(wakeLenFade));
  const region = inWakeRegion.mul(longTail).toVar();
  const height = bowCrest.mul(1.35)
    .add(bowSubWave.mul(0.55))
    .add(region.mul(
      outerArm.mul(float(0.95).add(veins.mul(0.55)))
        .add(innerArms.mul(float(0.62).add(fineVeins.mul(0.48))))
        .add(centerTrack.mul(0.72))
        .add(insideMask.mul(veins.sub(0.45)).mul(0.32).mul(exp(sBehind.mul(-0.008))))
    ));
  const foam = bowCrest.mul(float(1.15).add(fineVeins.mul(0.5)))
    .add(bowSubWave.mul(0.4))
    .add(region.mul(
      outerArm.mul(float(0.68).add(pow(max(veins, 0.0), 1.35).mul(0.95)))
        .add(innerArms.mul(float(0.42).add(pow(max(fineVeins, 0.0), 1.5).mul(0.82))))
        .add(centerTrack.mul(0.78))
    ));
  return vec2(height, foam);
}

/**
 * EFEKTY ŁADOWANIA do łączenia (uwaga użytkownika 2026-12-05: „dodaj wszystkie 7 propozycji, checkboxy, żebym mógł łączyć”;
 * ksztalt.js: LADOWANIE). Wklejana (bez layoutu): s, u — wzdłuż kursu i w poprzek względem środka okrętu [j. wzoru], uw — u ×
 * szerokość fali, c — napięcie ładowania, cp — postęp ładowania; dopisuje wysokość (ugięcie tła) i pianę (światło grzbietów).
 * 7. efekt (wir iskier z gry dla gracza) — wejscieGry.js (drobiny WarpNurt), nie tafla.
 */
function chargeEffects(s, u, uw, c, cp, Q, totalH, totalFoam) {
  // 1. WGNIECENIE pod kadłubem: tafla zapada się pod statkiem (studnia — ugięcie tła na brzegu), słabe obrzeże
  If(Q.uChargeFxA.x.greaterThan(0.5), () => {
    const rd = length(vec2(u.mul(1.25), s.mul(0.62))).toVar();
    totalH.addAssign(exp(sq(rd).negate().div(9.0)).mul(-3.2).mul(c));
    totalFoam.addAssign(exp(sq(rd.sub(3.3)).negate().div(0.55)).mul(0.22).mul(c));
  });
  // 2. ZASYSANIE OŚRODKA: żyłki tafli (rysunek kilwatera) płyną do statku po lekkiej spirali, coraz szybciej
  If(Q.uChargeFxA.y.greaterThan(0.5), () => {
    const sy = s.mul(0.75);
    const pr = length(vec2(u, sy)).toVar();
    const inv = float(1.0).div(max(pr, 0.25));
    const ang = pr.mul(0.16);
    const ca = cos(ang).toVar(), sa = sin(ang).toVar();
    const nx = u.mul(inv).toVar(), ny = sy.mul(inv).toVar();
    // faza drogi: czas + przyspieszenie z postępem (cp²) — bez czas × prędkość(c) (skok fazy przy dużym czasie)
    const flow = Q.uTime.mul(0.8).add(cp.mul(cp).mul(6.0));
    const q = vec2(nx.mul(ca).sub(ny.mul(sa)), nx.mul(sa).add(ny.mul(ca))).mul(pr.add(flow.mul(2.2))).toVar();
    const vin = ridgedVeins(q.mul(0.42), Q.uWakePhase).toVar();
    // zasięg (uwaga użytkownika 2026-12-06: „zdecydowanie za duże — duże jednostki mają zasysanie na cały ekran”, widać było
    // kwadrat prostokąta rysunku): zero od pr = 5 (wzdłuż kursu ~1,3 długości kadłuba od środka, w poprzek ~1), łagodnie od 3;
    // pierwsza próba — zero od pr = 7 — wciąż ~2 długości (`.tmp/warp-kilwater-gemini/k2/para-025.jpg`)
    const env = gs(1.2, 2.2, pr).mul(gs(5.0, 3.0, pr)).mul(exp(pr.mul(-0.12))).toVar();
    totalFoam.addAssign(vin.mul(vin).mul(env).mul(1.1).mul(c));
    totalH.addAssign(vin.mul(env).mul(0.45).mul(c));
  });
  // 3. FALA DZIOBOWA W MIEJSCU: łuk fali dziobowej kilwatera (te same wzory i miejsce — przy kopie przechodzi w falę
  //    dziobową klina) narasta i drży, zanim statek ruszy
  If(Q.uChargeFxA.z.greaterThan(0.5), () => {
    const jit = sin(Q.uTime.mul(23.0)).mul(0.07).add(sin(Q.uTime.mul(37.0).add(1.3)).mul(0.045)).mul(c);
    const dB = s.sub(float(2.95).sub(uw.mul(0.34).mul(uw))).sub(jit).toVar();
    const env = exp(abs(uw).mul(-0.36)).mul(gs(-7.5, 1.2, s)).toVar();
    const crest = exp(sq(dB).negate().div(0.32)).mul(env).toVar();
    const sub = exp(sq(dB.add(0.85)).negate().div(0.45)).mul(env).mul(0.45).toVar();
    const k3 = c.mul(sqrt(c)).toVar();
    totalH.addAssign(crest.mul(1.35).add(sub.mul(0.55)).mul(k3));
    const fl = vnoise(vec2(uw.mul(2.5), Q.uTime.mul(6.0)));
    totalFoam.addAssign(crest.mul(float(1.0).add(fl.mul(0.5))).add(sub.mul(0.4)).mul(k3));
  });
  // 4. KORYTARZ KURSU: wąski, jaśniejący pas przed dziobem, wydłuża się z ładowaniem, światło płynie do przodu. Z wirem
  //    odlotu (uVortexS bliżej niż 1e4; uwaga użytkownika 2026-12-06: „korytarz kursu niech leci do wiru, nie za wir”) rośnie
  //    od dziobu do środka wiru (pełny przy 70% ładowania) i gaśnie w nim; bez wiru — jak dotąd (4 + 34 cp)
  If(Q.uChargeFxA.w.greaterThan(0.5), () => {
    const ahead = s.sub(3.0).toVar();
    const hasV = Q.uVortexS.lessThan(1e4);
    const toV = max(Q.uVortexS.sub(3.0), 4.0);
    const Lc = select(hasV, float(4.0).add(toV.sub(4.0).mul(min(cp.div(0.7), 1.0))), float(4.0).add(cp.mul(34.0))).toVar();
    const fadeFrom = select(hasV, Lc.sub(min(Lc.mul(0.3), 2.5)), Lc.mul(0.7));
    const inLane = gs(-0.5, 1.0, ahead).mul(gs(Lc, fadeFrom, ahead));
    const wl = float(0.32).add(max(ahead, 0.0).mul(0.012));
    const lane = exp(sq(u.div(wl)).negate()).mul(inLane).toVar();
    const ph = Q.uTime.mul(6.0).add(cp.mul(cp).mul(20.0));
    const fc = vnoise(vec2(ahead.mul(0.55).sub(ph), u.mul(3.0)));
    totalFoam.addAssign(lane.mul(float(0.45).add(fc.mul(0.75))).mul(c));
    totalH.addAssign(lane.mul(0.6).mul(c));
  });
  // 5. PIERŚCIENIE ZBIEGAJĄCE SIĘ: trzy pierścienie startują po kolei i kurczą się do kadłuba — w chwili kopu są przy nim
  If(Q.uChargeFxB.x.greaterThan(0.5), () => {
    const rr = length(vec2(u, s.mul(0.62))).toVar();
    const acc = float(0.0).toVar();
    for (let i = 0; i < 3; i++) {
      const st = i * 0.22;
      const q = clamp(cp.sub(st).div(1.0 - st), 0.0, 1.0).toVar();
      const om = float(1.0).sub(q).toVar();
      const R = float(2.2).add(om.mul(om).mul(7.8));
      const w = float(0.28).add(om.mul(0.3));
      const amp = gs(0.0, 0.12, q).mul(float(0.55).add(q.mul(0.45)));
      acc.addAssign(exp(sq(rr.sub(R).div(w)).negate()).mul(amp));
    }
    // trzy pierścienie zbiegają się przy kadłubie w chwili kopu — suma ograniczona (bez przepalonej bieli)
    const accC = min(acc, 1.3);
    totalFoam.addAssign(accC.mul(0.75).mul(c));
    totalH.addAssign(accC.mul(0.6).mul(c));
  });
  // 6. PĘKNIĘCIA METRYKI: cienkie jasne rysy pełzną po tafli wokół kadłuba (gęściej przy dziobie i rufie), migoczą
  If(Q.uChargeFxB.y.greaterThan(0.5), () => {
    const rc = length(vec2(u.mul(1.1), s.mul(0.6))).toVar();
    const reach = float(2.0).add(cp.mul(6.5)).toVar();
    const region = gs(reach, reach.mul(0.6), rc).mul(gs(1.3, 2.2, rc)).toVar();
    const bs = gs(0.0, 1.0, abs(s).div(abs(u).add(0.8)));
    const cr = ridgedVeins(vec2(u, s).mul(0.9).add(vec2(Q.uTime.mul(0.05), Q.uTime.mul(-0.03))), Q.uWakePhase).toVar();
    const thr = mix(float(0.95), float(0.68), c).toVar();   // rysy od ~⅓ ładowania, gęstnieją do kopu
    const crack = gs(thr, thr.add(0.06), cr).toVar();
    const flick = float(0.75).add(sin(Q.uTime.mul(31.0).add(rc.mul(3.0))).mul(0.25));
    totalFoam.addAssign(crack.mul(region).mul(float(0.6).add(bs.mul(0.6))).mul(flick).mul(c).mul(1.4));
    totalH.addAssign(crack.mul(region).mul(0.25).mul(c));
  });
}

/** evaluateSpaceSurface wzoru (wklejana; Q — parametry: U gracza albo jednostki): vec3(totalH, totalFoam, totalHr — sama refrakcja) w p [j. wzoru]. */
export function evaluateSpaceSurface(p, Q) {
  const rel = p.sub(Q.uShipPos).toVar();
  const s = dot(rel, Q.uForward).toVar();
  const u = dot(rel, Q.uRight).toVar();
  const totalH = float(0.0).toVar();
  const totalFoam = float(0.0).toVar();
  const totalHr = float(0.0).toVar();   // wysokość samej refrakcji (bez odcienia, połysku i piany) — refrakcja do wewnątrz
  // szerokość (ksztalt.js): klin i fala doganiająca liczą się we współrzędnej w poprzek × 1 / szerokość (wzór: × 1 — bit w bit)
  const uw = u.mul(Q.uWideK).toVar();
  const uwAbs = abs(uw).toVar();
  // narastanie: klin tylko przed swoim końcem w ośrodku (miękko; koniec daleko — dokładnie 1); zanik ogona klina i czoła
  // fali doganiającej (jednostki: tail / front; gracz: daleko — dokładnie 1) — tylko klin i fala, nie pierścień kopu,
  // elipsy ładowania ani błysk
  const grow = gs(Q.uGrowEnd.sub(Q.uGrowSoft), Q.uGrowEnd.add(Q.uGrowSoft), s)
    .mul(gs(Q.uTail.negate(), Q.uTail.mul(-0.75), s)).mul(gs(Q.uFront, Q.uFront.mul(0.8), s)).toVar();
  // A) kilwater V — wzór klina w s + uWakeShift (zakończenie „Osiadanie”: klin zakotwiczony w ośrodku; 0 — bez zmian), koniec
  //    klina i zaniki ogona / czoła w tym samym układzie
  If(Q.uWakeStrength.greaterThan(0.001), () => {
    const sW = s.add(Q.uWakeShift).toVar();
    const growW = gs(Q.uGrowEnd.sub(Q.uGrowSoft), Q.uGrowEnd.add(Q.uGrowSoft), sW)
      .mul(gs(Q.uTail.negate(), Q.uTail.mul(-0.75), sW)).mul(gs(Q.uFront, Q.uFront.mul(0.8), sW)).toVar();
    const mainWake = kelvinProfile(sW, uwAbs.mul(Q.uWakeSqueeze), uw.mul(Q.uWakeSqueeze), Q.uWakePhase, float(0.0042), Q.uWakePhase, Q.uWakeDetail).toVar();
    totalH.addAssign(mainWake.x.mul(Q.uWakeStrength).mul(growW));
    totalFoam.addAssign(mainWake.y.mul(Q.uWakeStrength).mul(growW));
  });
  // B) fala doganiająca przy hamowaniu
  If(Q.uOvertakeStrength.greaterThan(0.001), () => {
    const sOvertake = s.sub(Q.uOvertakeOffset).toVar();
    // narastanie od wierzchołka wstecz (ksztalt.js): ramiona fali tylko do F za jej wierzchołkiem, miękki koniec ±uOverSoft
    // (F > 1e4 — cała fala, dokładnie 1)
    const behindO = max(0.0, float(2.4).sub(sOvertake));
    const growO = select(Q.uOverFront.greaterThan(1e4), float(1.0), gs(Q.uOverFront.add(Q.uOverSoft), Q.uOverFront.sub(Q.uOverSoft), behindO)).toVar();
    const spreadScale = float(1.0).div(float(1.0).add(max(0.0, Q.uOvertakeOffset).mul(0.014).mul(Q.uOverSpread))).mul(Q.uOverSqueeze).toVar();
    const overWake = kelvinProfile(sOvertake, uwAbs.mul(spreadScale), uw.mul(spreadScale), Q.uWakePhase.mul(1.15).add(4.0), float(0.011), Q.uWakePhase).toVar();
    const usw = uw.mul(Q.uSurgeK).toVar();                       // czoło fali: współrzędna w poprzek (wzór: × 1 — bit w bit)
    const surgeArc = sOvertake.sub(float(2.2).sub(usw.mul(0.16).mul(usw).mul(spreadScale))).toVar();
    const surgeWave = exp(sq(surgeArc).negate().div(1.35)).mul(exp(abs(usw).mul(-0.14))).toVar();
    totalH.addAssign(overWake.x.add(surgeWave.mul(1.15)).mul(Q.uOvertakeStrength).mul(grow).mul(growO));
    totalFoam.addAssign(overWake.y.add(surgeWave.mul(0.95)).mul(Q.uOvertakeStrength).mul(grow).mul(growO));
  });
  // C) ŁADOWANIE — pierścienie Gemini (napinanie metryki wzoru) i efekty do łączenia (ksztalt.js: LADOWANIE, panel):
  //    c — napięcie ładowania wzoru (narasta w ładowaniu, przy kopie gaśnie w 0,22 s), cp — postęp ładowania 0…1
  If(Q.uChargeTension.greaterThan(0.001), () => {
    const c = Q.uChargeTension;
    const cp = Q.uChargeP;
    chargeEffects(s, u, uw, c, cp, Q, totalH, totalFoam);
  });
  If(Q.uChargeTension.greaterThan(0.001).and(Q.uChargeFxB.z.greaterThan(0.5)), () => {
    const ellip = vec2(u.mul(1.15), s.mul(0.55));
    // rozmiar (ksztalt.js — uwaga użytkownika 2026-12-05: „ogromne kółko, zdecydowanie za duże”): obwiednia, studnia i obrzeże
    // × rozmiar, odstęp pierścieni × √rozmiaru (gęste pierścienie przy małym rozmiarze migotałyby), wysokość × rozmiar
    // (te same nachylenia — to samo ugięcie tła); wzór: 1 — bit w bit
    const rRaw = length(ellip).toVar();
    const rEllip = rRaw.div(Q.uChargeSize).toVar();
    const rWave = rRaw.div(Q.uChargeWave).toVar();
    const well = exp(sq(rEllip).negate().div(28.0)).mul(-2.4);
    const ph = sin(rWave.mul(1.85).add(Q.uTime.mul(9.5))).toVar();
    const inRings = ph.mul(exp(rEllip.mul(-0.14))).mul(gs(0.6, 3.0, rEllip));
    totalH.addAssign(well.add(inRings.mul(0.48)).mul(Q.uChargeTension).mul(Q.uChargeSize));
    const g2 = sq(max(0.0, ph)).toVar();
    const ringGlow = g2.mul(g2).mul(exp(rEllip.mul(-0.16))).mul(gs(0.5, 2.5, rEllip));
    const coreRim = exp(sq(rEllip.sub(2.1)).negate().div(0.8));
    totalFoam.addAssign(ringGlow.mul(0.65).add(coreRim.mul(0.55)).mul(Q.uChargeTension));
  });
  // D) pierścień uderzeniowy (kop) — świetlny pierścień Gemini na zewnątrz (przełącznik „kop: pierścień Gemini”)
  If(Q.uShockAlpha.greaterThan(0.001).and(Q.uKickFx.x.greaterThan(0.5)), () => {
    const dShock = length(p.sub(Q.uShockOrigin));
    const diff = dShock.sub(Q.uShockRadius).toVar();
    const ringW = float(1.35).add(Q.uShockRadius.mul(0.035)).toVar();
    const shockWave = exp(sq(diff).negate().div(sq(ringW))).toVar();
    const shockEcho = exp(sq(diff.add(ringW.mul(1.6))).negate().div(ringW.mul(ringW).mul(0.8))).mul(0.45).toVar();
    totalH.addAssign(shockWave.mul(1.85).sub(shockEcho).mul(Q.uShockAlpha));
    totalFoam.addAssign(shockWave.mul(1.25).add(shockEcho.mul(0.45)).mul(Q.uShockAlpha));
  });
  // D2) REFRAKCJA DO WEWNĄTRZ (uwaga użytkownika 2026-12-06: „zamiast okręgu może refrakcja, ale nie na zewnątrz, tylko do
  //     wewnątrz”): w ostatnich IMPLOZJA.time s ładowania pierścień zagłębienia tafli zapada się do statku (od wolnego do
  //     szybkiego) i domyka DOKŁADNIE w chwili kopu — błysk kopu jest wtedy „wybiciem” (po kopie błysk zakrywał kadr przez
  //     ~0,3 s i refrakcji nie było widać, `.tmp/warp-kilwater-gemini/k1`); pod koniec zassanie w środku. Sama refrakcja
  //     (kanał totalHr — bez odcienia, połysku i piany; jak fale uderzeniowe gry)
  If(Q.uKickFx.y.greaterThan(0.5).and(Q.uKickT.greaterThan(-IMPLOZJA.time)).and(Q.uKickT.lessThan(0.0)), () => {
    const q = clamp(Q.uKickT.add(IMPLOZJA.time).div(IMPLOZJA.time), 0.0, 1.0).toVar();
    const Ri = float(11.0).mul(float(1.0).sub(q.mul(q))).toVar();
    const dK = length(p.sub(Q.uShipPos)).toVar();
    const w = float(1.25).add(Ri.mul(0.07)).toVar();
    const ring = exp(sq(dK.sub(Ri).div(w)).negate());
    const amp = sin(q.mul(3.14159265)).toVar();
    const core = exp(sq(dK).negate().div(2.2)).mul(gs(0.55, 0.95, q)).mul(float(1.0).sub(q));
    totalHr.addAssign(ring.mul(-2.4).mul(amp).add(core.mul(-1.6)));
  });
  // D3) OSIADANIE (ksztalt.js: OSIADANIE — uwaga użytkownika 2026-12-08: koniec bez „lecenia do przodu”): jedno łagodne
  //     podniesienie z SAMEJ refrakcji przechodzi przez kadłub od rufy i zamiera przed dziobem (w czasie błysku hamowania gry)
  If(Q.uSettle.y.greaterThan(0.001), () => {
    const dS = s.sub(Q.uSettle.x).toVar();
    totalHr.addAssign(exp(sq(dS.div(0.85)).negate()).mul(exp(sq(uw.div(2.6)).negate())).mul(Q.uSettle.y));
  });
  return vec3(totalH, totalFoam, totalHr);
}


/**
 * Materiał tafli. Siatka: płaszczyzna w układzie lokalnym (X, Y sceny) = (X, −Z) wzoru, skala k, początek wzoru.
 * Rysuje się w passie `kilwater` (Core3D) na kopii tła, bez testu i zapisu głębi. `backdrop` — tekstura tła pod taflą
 * (Core3D.kilwaterBackdrop.texture).
 */
export function createWakePlaneMaterial(backdrop) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'kilwater: tafla przestrzeni';
  m.transparent = false;                 // lista nieprzezroczystych z mieszaniem (jak w demie)
  m.depthWrite = false;
  m.depthTest = false;
  m.side = THREE.DoubleSide;
  m.lights = false;
  m.fog = false;
  m.blending = THREE.CustomBlending;     // NormalBlending wzoru (WebGL, bez premultiplied): SrcAlpha, 1 − SrcAlpha
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.ZeroFactor;    // alfa celu sceny bez zmian
  m.blendDstAlpha = THREE.OneFactor;
  m.premultipliedAlpha = false;
  const vWorldXZ = varying(vec2(positionGeometry.x, positionGeometry.y.negate()), 'vKilwaterXZ');
  // baza tekstury z jawnym UV (pułapka 7 — bez macierzy tekstury), próbki przez .sample(uv).level(0)
  const bg = texture(backdrop, vec2(0.0, 0.0));
  const bgAt = (q) => bg.sample(clamp(q, 0.001, 0.999)).level(0);
  m.colorNode = Fn(() => {
    const P = vec2(vWorldXZ).toVar();
    const eps = 0.16;
    const c0 = evaluateSpaceSurface(P, U).toVar();
    // pochodne ekranu — zawsze i jawnie przypisane tutaj (pułapki 15, 29: pochodna tylko w jednolitym przepływie sterowania)
    const dH = vec4(0.0).toVar();
    dH.assign(vec4(dFdx(c0.x), dFdy(c0.x), dFdx(c0.z), dFdy(c0.z)));
    const dP = vec4(0.0).toVar();
    dP.assign(vec4(dFdx(P), dFdy(P)));
    // gradient z pochodnych ekranu: [dP/dx; dP/dy] · g = (dH/dx, dH/dy) — tani; pusta część tafli i U.uLod = 3
    const det = dP.x.mul(dP.w).sub(dP.y.mul(dP.z)).toVar();
    const inv = float(1.0).div(select(abs(det).lessThan(1e-12), float(1e-12), det)).toVar();
    const gT = vec2(dH.x.mul(dP.w).sub(dP.y.mul(dH.y)), dP.x.mul(dH.y).sub(dH.x.mul(dP.z))).mul(inv).toVar();   // z odcieniem
    const gR = vec2(dH.z.mul(dP.w).sub(dP.y.mul(dH.w)), dP.x.mul(dH.w).sub(dH.z.mul(dP.z))).mul(inv).toVar();   // sama refrakcja
    // treść tafli w pikselu: wartość albo spadek ≥ progu — poniżej obraz i tak znika (próg widoczności 0,0025)
    const busy = abs(c0.x).add(abs(c0.y)).add(abs(c0.z)).add(length(gT)).add(length(gR)).greaterThanEqual(0.002);
    If(U.uLod.lessThan(1.5).or(U.uLod.lessThan(2.5).and(busy)), () => {
      // gradient wysokości z różnic (wzór): z odcieniem (gT) i samej refrakcji (gR)
      const cx = evaluateSpaceSurface(P.add(vec2(eps, 0.0)), U).toVar();
      const cz = evaluateSpaceSurface(P.add(vec2(0.0, eps)), U).toVar();
      gT.assign(vec2(cx.x.sub(c0.x), cz.x.sub(c0.x)).div(eps));
      gR.assign(vec2(cx.z.sub(c0.z), cz.z.sub(c0.z)).div(eps));
    });
    // refrakcja i widoczność — z obu, odcień i połysk — z gT
    const gradWorld = gT.add(gR).toVar();
    const gradAll = length(gradWorld).toVar();
    const gradMag = length(gT).toVar();
    const foam = c0.y.mul(U.uUserWake).toVar();
    // błysk zrywu
    const flashGlow = float(0.0).toVar();
    If(U.uFlashIntensity.greaterThan(0.001), () => {
      const dShip = length(P.sub(U.uShipPos));
      flashGlow.assign(exp(dShip.mul(-0.16)).mul(1.35).add(exp(dShip.mul(-0.045)).mul(0.42)).mul(U.uFlashIntensity));
    });
    const activity = gs(0.0025, 0.035, gradAll.mul(U.uUserRefraction).add(foam).add(flashGlow)).mul(U.uVis).toVar();
    If(activity.lessThanEqual(0.001), () => { Discard(); });
    // gradient XZ → przesunięcie UV (UV GL wzoru: (gx, −gz)); tu UV z y w dół → (gx, +gz)
    const uvOffset = vec2(gradWorld.x, gradWorld.y.negate()).mul(0.021).mul(U.uUserRefraction).mul(U.uRefrK).toVar();
    const offLen = length(uvOffset).toVar();
    If(offLen.greaterThan(0.065), () => { uvOffset.assign(uvOffset.div(offLen).mul(0.065)); });
    const off = vec2(uvOffset.x, uvOffset.y.negate()).toVar();
    const r = bgAt(screenUV.add(off.mul(0.84))).r;
    const g = bgAt(screenUV.add(off.mul(1.00))).g;
    const b = bgAt(screenUV.add(off.mul(1.18))).b;
    const refractedBg = vec3(r, g, b);
    const waterTint = vec3(0.08, 0.34, 0.72).mul(clamp(gradMag.mul(0.22), 0.0, 0.45));
    const ridgeLow = gs(0.06, 0.55, foam);
    const ridgeMid = gs(0.35, 1.05, foam);
    const ridgePeak = gs(0.82, 1.75, foam);
    const crestColor = vec3(0.07, 0.36, 0.88).mul(ridgeLow).mul(0.85)
      .add(vec3(0.24, 0.76, 1.00).mul(ridgeMid).mul(1.15))
      .add(vec3(0.92, 0.98, 1.00).mul(ridgePeak).mul(1.45)).toVar();
    const specularWave = pow(clamp(gradMag.mul(0.42), 0.0, 1.0), 2.4).mul(0.65);
    crestColor.addAssign(vec3(0.45, 0.85, 1.0).mul(specularWave).mul(U.uUserWake));
    crestColor.addAssign(vec3(0.68, 0.91, 1.0).mul(flashGlow));
    return vec4(refractedBg.add(waterTint).add(crestColor), activity);
  })();
  return m;
}

/** Bok płaszczyzny tafli [j. wzoru] — demo: 360 (kadr 96 j. wzoru); gra oddala kadr w skoku i przylocie. */
export const WAKE_PLANE_SIZE = 4000;

/** Płaszczyzna tafli w układzie lokalnym (X, Y sceny). */
export function createWakePlane(backdrop) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WAKE_PLANE_SIZE, WAKE_PLANE_SIZE), createWakePlaneMaterial(backdrop));
  mesh.name = 'kilwater: tafla';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1e6;
  return mesh;
}

// ---------------------------------------------------------------------------
// STRUGI (createCourseStreaks wzoru): wstęgi równoległe do kursu, instancje jednej płaszczyzny.
// Uniformy wspólne dla obu warstw (wzór pisze te same wartości do obu), siła krycia — per warstwa.
// ---------------------------------------------------------------------------
export const SU = {
  uForwardXZ: uniform(new THREE.Vector2(0, 0)),
  uRightXZ: uniform(new THREE.Vector2(0, 0)),
  uStreamDist: uniform(0),
  uWarpFactor: uniform(0),
  // korytarz kursu (efekt ładowania 4 — ksztalt.js): siła zbiegania strug przed dziobem (0 — strugi wzoru bez zmian) i miejsce
  // statku wzdłuż kursu względem początku tafli [j. wzoru]. AGENT: scena pisze 0 od 2026-12-06 (uwaga użytkownika: strugi
  // — „rozciągnięte gwiazdy” — schodzące się w ładowaniu do korytarza to „objętościowy efekt”, którego nie chce; korytarz ma
  // się po prostu pojawiać w linii) — węzły zostają, przy 0 strugi są bit w bit jak we wzorze
  uCorridor: uniform(0),
  uShipAlong: uniform(0)
};

/**
 * Atrybuty strug wzoru (kolejność losowań jak w createCourseStreaks). rnd — generator 0…1.
 * Zwraca Float32Array po 8 wartości na strugę: lateral, alongSeed, yHeight, length, width, speedMul, hueMix, (zapas).
 */
export function streakAttributes(count, yMin, yMax, rnd) {
  const a = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) {
    const o = i * 8;
    const sign = rnd() < 0.5 ? -1 : 1;
    const spread = Math.pow(rnd(), 0.85) * 62.0;
    a[o] = sign * (1.2 + spread);
    a[o + 1] = rnd();
    a[o + 2] = yMin + (yMax - yMin) * rnd();
    a[o + 3] = 6.0 + rnd() * 20.0;
    a[o + 4] = 0.055 + rnd() * 0.12;
    a[o + 5] = 0.75 + rnd() * 0.65;
    a[o + 6] = rnd();
  }
  return a;
}

/**
 * Warstwa strug. lower: true — pod taflą (rysuje się PRZED taflą, w kopii tła — tafla ją łamie, jak we wzorze),
 * false — nad statkiem (po Atlasie, lista przezroczystych). Addytywnie (wzór: AdditiveBlending, wkład col · 1,45 · alfa).
 */
export function createStreakLayer(data, count, opacityScale, lower) {
  const base = new THREE.PlaneGeometry(1, 1);
  base.rotateX(-Math.PI / 2);   // jak we wzorze: płaszczyzna XZ, pozycja z wzdłuż kursu
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  g.setAttribute('uv', base.attributes.uv);
  const ib = new THREE.InstancedInterleavedBuffer(data, 8, 1);
  g.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 4, 0));   // lateral, alongSeed, yHeight, length
  g.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 4, 4));   // width, speedMul, hueMix, —
  g.instanceCount = count;
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = lower ? 'kilwater: strugi dolne' : 'kilwater: strugi górne';
  m.transparent = !lower;
  m.depthWrite = false;
  m.depthTest = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.lights = false;
  m.fog = false;
  m.blending = THREE.CustomBlending;     // (One, One) na wyjściu już przemnożonym przez alfę = (SrcAlpha, One) wzoru
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.premultipliedAlpha = false;
  const A = attribute('aA', 'vec4');
  const B = attribute('aB', 'vec4');
  const span = 165.0;
  const along = mod(A.y.mul(span).sub(SU.uStreamDist.mul(B.y)), span).sub(span * 0.5);
  const vEdgeFade = varying(gs(-span * 0.5, -span * 0.32, along).mul(gs(span * 0.5, span * 0.32, along)), 'vStrugaKraj');
  const vHueMix = varying(B.z, 'vStrugaBarwa');
  // korytarz kursu (ładowanie, efekt 4): strugi przed dziobem zbiegają się do osi kursu i jaśnieją (0 — bit w bit wzór)
  const corr = SU.uCorridor.mul(gs(SU.uShipAlong.add(2.0), SU.uShipAlong.add(8.0), along));
  const vCorr = varying(corr, 'vStrugaKorytarz');
  const lat = A.x.mul(float(1.0).sub(corr.mul(0.95)));
  const curLen = A.w.mul(float(0.35).add(SU.uWarpFactor.mul(1.55)));
  const localRight = positionGeometry.x.mul(B.x);
  const localAlong = positionGeometry.z.mul(curLen);
  const wXZ = SU.uRightXZ.mul(lat.add(localRight)).add(SU.uForwardXZ.mul(along.add(localAlong)));
  m.positionNode = vec3(wXZ.x, wXZ.y.negate(), A.z);
  const uOpacity = uniform(opacityScale);
  m.colorNode = Fn(() => {
    const vUv = uv();
    const across = pow(clamp(float(1.0).sub(abs(vUv.x.mul(2.0).sub(1.0))), 0.0, 1.0), 2.2);
    const headTail = pow(clamp(sin(vUv.y.mul(3.14159265)), 0.0, 1.0), 1.35);
    const col = mix(vec3(0.38, 0.78, 1.0), vec3(0.85, 0.96, 1.0), vHueMix);
    const vis = max(gs(0.04, 0.45, SU.uWarpFactor), vCorr.mul(0.8));
    const alpha = across.mul(headTail).mul(vEdgeFade).mul(vis).mul(uOpacity).mul(U.uVis).toVar();
    If(alpha.lessThan(0.003), () => { Discard(); });
    return vec4(col.mul(1.45).mul(alpha), 0.0);
  })();
  const mesh = new THREE.Mesh(g, m);
  mesh.name = m.name;
  mesh.frustumCulled = false;
  mesh.renderOrder = lower ? -2e6 : 1e6;
  return mesh;
}

/** mulberry32 — ten sam generator, którym harness porównań sieje Math.random wzoru (ziarno 1234567). */
export function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// ETAP B (2026-12-08) — KILWATER JEDNOSTEK: partia tafli przylotów i odlotów NPC z dema (`dema/warp-kilwater-gemini/
// kilwaterTSL.js`: newUnitWakeParams, createUnitWakeBatch, packUnitSlot — wzory, stałe i barwy bez zmian). Różnica: tło
// z kopii celu Core3D (pass `kilwater`), próbki z poziomem jak w tafli gracza. Automat i LOD — kilwaterJednostek.js.
// ---------------------------------------------------------------------------
/** Parametry jednostki (`mesh.userData.gk`) — wartości startowe. */
export function newUnitWakeParams() {
  return {
    time: 0, wakePhase: 0, wake: 0, charge: 0, flash: 0, shockOrigin: new THREE.Vector2(0, 0), shockR: 0, shockA: 0,
    overOff: 0, over: 0, squeeze: 1, overSqueeze: 1, rect: new THREE.Vector4(0, 0, 0, 0), rot: new THREE.Vector2(1, 0),
    refrK: 1, pirate: 0, tail: 60, front: 32,
    // kształt i narastanie (ksztalt.js): jak U gracza — wartości startowe = kilwater bez zmian
    wideK: 1, growEnd: -1e5, growSoft: 1, overFront: 1e5, overSoft: 1, overSpread: 1, surgeK: 1, chargeSize: 1, chargeWave: 1,
    // efekty ładowania (ksztalt.js: LADOWANIE) i postęp ładowania — od zer (pułapka 46)
    fxA: new THREE.Vector4(0, 0, 0, 0), fxB: new THREE.Vector4(0, 0, 0, 0), chargeP: 0,
    kickFx: new THREE.Vector2(0, 0), kickT: 1e3, vortexS: 1e5,
    // zakończenie „Osiadanie”: przesunięcie klina w ośrodku, żyłki, podniesienie z samej refrakcji (s, amplituda)
    wakeShift: 0, wakeDetail: 1, settle: new THREE.Vector2(0, 0)
  };
}


// ---------------------------------------------------------------------------
// PARTIA TAFLI JEDNOSTEK (flota — uwaga użytkownika 2026-12-06: „LOD i stresstest — co jak przywołamy flotę 60 statków vs
// 60 statków”): wszystkie tafle jednostek JEDNYM rysunkiem (kwady instancji), parametry w bloku uniformów ze slotem
// (UNIT_STRIDE vec4 na jednostkę — pisze przyloty.js: packUnitSlot) zamiast ~35 uniformów na obiekt (onObjectUpdate) i rysunku
// na jednostkę (~15–25 µs CPU każdy w three r183). Ten sam obraz co tafla jednostki (createUnitWakePlane — zostaje dla A/B
// `?partia=0`). LOD na jednostkę (slot v2.w — przyloty.js wybiera z długości kadłuba na ekranie): 0 — gradient tafli z trzech
// próbek w każdym pikselu (jak dotąd), 0,5 — z trzech próbek tylko tam, gdzie tafla ma treść (wartość albo spadek z
// pochodnych ekranu ≥ progu — pusta reszta prostokąta wokół ramion klina idzie tanio, obraz bez zmian), 1 — gradient
// z pochodnych ekranu jednej próbki w całym prostokącie (~3 × taniej; okręty małe na ekranie — szczegół żył i tak poniżej
// piksela). Jednostki poza kadrem albo mniejsze niż próg — bez instancji.
// ---------------------------------------------------------------------------
export const UNIT_STRIDE = 14;
export const UNIT_BATCH_CAP = 144;

/**
 * Slot jednostki w bloku partii (A — tablica Vector4 bloku, i — numer instancji): gk — parametry tafli jednostki
 * (newUnitWakeParams), px, py — środek okrętu wzoru względem siatki partii (scena: y w górę), k — skala, lod — 0 / 1.
 */
export function packUnitSlot(A, i, gk, px, py, k, lod) {
  const o = i * UNIT_STRIDE;
  A[o].set(px, py, gk.rot.x, gk.rot.y);
  A[o + 1].set(gk.rect.x, gk.rect.y, gk.rect.z, gk.rect.w);
  A[o + 2].set(k, gk.refrK, gk.pirate, lod);
  A[o + 3].set(gk.time, gk.wakePhase, gk.wake, gk.charge);
  A[o + 4].set(gk.flash, gk.shockR, gk.shockA, gk.overOff);
  A[o + 5].set(gk.over, gk.squeeze, gk.overSqueeze, gk.wideK);
  A[o + 6].set(gk.growEnd, gk.growSoft, gk.overFront, gk.overSoft);
  A[o + 7].set(gk.tail, gk.front, gk.overSpread, gk.surgeK);
  A[o + 8].set(gk.chargeSize, gk.chargeWave, gk.chargeP, gk.kickT);
  A[o + 9].copy(gk.fxA);
  A[o + 10].copy(gk.fxB);
  A[o + 11].set(gk.shockOrigin.x, gk.shockOrigin.y, gk.kickFx.x, gk.kickFx.y);
  A[o + 12].set(gk.vortexS, gk.wakeShift, gk.wakeDetail, 0);
  A[o + 13].set(gk.settle.x, gk.settle.y, 0, 0);
}

/** Partia tafli jednostek: { mesh, slots (uniformArray — .array: Vector4), cap }; mesh.position = kamera (pisze wołający). */
export function createUnitWakeBatch(backdrop, cap = UNIT_BATCH_CAP) {
  const slots = uniformArray(Array.from({ length: cap * UNIT_STRIDE }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4')
    .setName('kilwaterUnitSlots');
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'kilwater: partia tafli jednostek';
  m.transparent = false;
  m.depthWrite = false;
  m.depthTest = false;
  m.side = THREE.DoubleSide;
  m.lights = false;
  m.fog = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.premultipliedAlpha = false;
  const vP = varyingProperty('vec2', 'vKwUnitP');
  const vI = varyingProperty('float', 'vKwUnitI');
  m.positionNode = Fn(() => {
    const b = int(instanceIndex).mul(UNIT_STRIDE).toVar();
    const v0 = slots.element(b).toVar();
    const v1 = slots.element(b.add(1)).toVar();
    const v2 = slots.element(b.add(2)).toVar();
    const sx = mix(v1.x, v1.y, positionGeometry.x.add(0.5)).toVar();
    const uz = mix(v1.z, v1.w, positionGeometry.y.add(0.5)).toVar();
    vP.assign(vec2(sx, uz));
    vI.assign(float(instanceIndex));
    // układ tafli (X = kurs, Y = −w poprzek) × k, obrót sceny o −kąt (rot = (cos, sin) kursu w świecie gry), środek okrętu
    const lx = sx.mul(v2.x).toVar();
    const ly = uz.negate().mul(v2.x).toVar();
    return vec3(v0.x.add(lx.mul(v0.z)).add(ly.mul(v0.w)), v0.y.sub(lx.mul(v0.w)).add(ly.mul(v0.z)), 0.0);
  })();
  // tło pod taflą — kopia celu sceny przed passem gry (Core3D.kilwaterBackdrop, pass `kilwater`), jak tafla gracza
  const bg = texture(backdrop, vec2(0.0, 0.0));
  const bgAt = (q) => bg.sample(clamp(q, 0.001, 0.999)).level(0);
  m.colorNode = Fn(() => {
    const bi = int(vI.add(0.5)).mul(UNIT_STRIDE).toVar();
    const v = [];
    for (let k = 0; k < UNIT_STRIDE; k++) v.push(slots.element(bi.add(k)).toVar());
    const Q = {
      uTime: v[3].x, uWakePhase: v[3].y, uShipPos: vec2(0.0, 0.0), uForward: vec2(1.0, 0.0), uRight: vec2(0.0, 1.0),
      uWakeStrength: v[3].z, uChargeTension: v[3].w, uFlashIntensity: v[4].x,
      uShockOrigin: vec2(v[11].x, v[11].y), uShockRadius: v[4].y, uShockAlpha: v[4].z,
      uOvertakeOffset: v[4].w, uOvertakeStrength: v[5].x, uWakeSqueeze: v[5].y, uOverSqueeze: v[5].z, uWideK: v[5].w,
      uGrowEnd: v[6].x, uGrowSoft: v[6].y, uOverFront: v[6].z, uOverSoft: v[6].w,
      uTail: v[7].x, uFront: v[7].y, uOverSpread: v[7].z, uSurgeK: v[7].w,
      uChargeSize: v[8].x, uChargeWave: v[8].y, uChargeP: v[8].z, uKickT: v[8].w,
      uChargeFxA: v[9], uChargeFxB: v[10], uKickFx: vec2(v[11].z, v[11].w), uVortexS: v[12].x,
      uWakeShift: v[12].y, uWakeDetail: v[12].z, uSettle: vec2(v[13].x, v[13].y)
    };
    const rot = vec2(v[0].z, v[0].w).toVar();
    const P = vec2(vP).toVar();
    const eps = 0.16;
    const c0 = evaluateSpaceSurface(P, Q).toVar();
    // pochodne ekranu — zawsze i jawnie przypisane tutaj (pułapki 15, 29: pochodna tylko w jednolitym przepływie sterowania)
    const dH = vec4(0.0).toVar();
    dH.assign(vec4(dFdx(c0.x), dFdy(c0.x), dFdx(c0.z), dFdy(c0.z)));
    const dP = vec4(0.0).toVar();
    dP.assign(vec4(dFdx(P), dFdy(P)));
    // gradient z pochodnych ekranu: [dP/dx; dP/dy] · g = (dH/dx, dH/dy) — zawsze (tani), LOD 1 i pusta część prostokąta
    const det = dP.x.mul(dP.w).sub(dP.y.mul(dP.z)).toVar();
    const inv = float(1.0).div(select(abs(det).lessThan(1e-12), float(1e-12), det)).toVar();
    const gl = vec2(dH.x.mul(dP.w).sub(dP.y.mul(dH.y)), dP.x.mul(dH.y).sub(dH.x.mul(dP.z))).mul(inv).toVar();   // z odcieniem
    const gr = vec2(dH.z.mul(dP.w).sub(dP.y.mul(dH.w)), dP.x.mul(dH.w).sub(dH.z.mul(dP.z))).mul(inv).toVar();   // sama refrakcja
    // treść tafli w pikselu (LOD 0,5): wartość albo spadek ≥ progu — poniżej obraz i tak znika (próg widoczności 0,0025)
    const lod = v[2].w;
    const busy = abs(c0.x).add(abs(c0.y)).add(abs(c0.z)).add(length(gl)).add(length(gr)).greaterThanEqual(0.002);
    If(lod.lessThan(0.25).or(lod.lessThan(0.75).and(busy)), () => {
      // LOD 0 (i 0,5 z treścią): trzy próbki tafli (jak createUnitWakePlane)
      const cx = evaluateSpaceSurface(P.add(vec2(eps, 0.0)), Q).toVar();
      const cz = evaluateSpaceSurface(P.add(vec2(0.0, eps)), Q).toVar();
      gl.assign(vec2(cx.x.sub(c0.x), cz.x.sub(c0.x)).div(eps));
      gr.assign(vec2(cx.z.sub(c0.z), cz.z.sub(c0.z)).div(eps));
    });
    const glr = gl.add(gr).toVar();
    const gradT = vec2(gl.x.mul(rot.x).sub(gl.y.mul(rot.y)), gl.x.mul(rot.y).add(gl.y.mul(rot.x))).toVar();
    const gradWorld = vec2(glr.x.mul(rot.x).sub(glr.y.mul(rot.y)), glr.x.mul(rot.y).add(glr.y.mul(rot.x))).toVar();
    const gradMag = length(gradT).toVar();
    const gradAll = length(gradWorld).toVar();
    const foam = c0.y.toVar();
    const flashGlow = float(0.0).toVar();
    If(Q.uFlashIntensity.greaterThan(0.001), () => {
      const dShip = length(P);
      flashGlow.assign(exp(dShip.mul(-0.16)).mul(1.35).add(exp(dShip.mul(-0.045)).mul(0.42)).mul(Q.uFlashIntensity));
    });
    const activity = gs(0.0025, 0.035, gradAll.add(foam).add(flashGlow)).toVar();
    If(activity.lessThanEqual(0.001), () => { Discard(); });
    const uvOffset = vec2(gradWorld.x, gradWorld.y.negate()).mul(0.021).mul(v[2].y).toVar();
    const offLen = length(uvOffset).toVar();
    If(offLen.greaterThan(0.065), () => { uvOffset.assign(uvOffset.div(offLen).mul(0.065)); });
    const off = vec2(uvOffset.x, uvOffset.y.negate()).toVar();
    const r = bgAt(screenUV.add(off.mul(0.84))).r;
    const g = bgAt(screenUV.add(off.mul(1.00))).g;
    const b = bgAt(screenUV.add(off.mul(1.18))).b;
    const refractedBg = vec3(r, g, b);
    const tint0 = vec3(0.08, 0.34, 0.72).mul(clamp(gradMag.mul(0.22), 0.0, 0.45)).toVar();
    const ridgeLow = gs(0.06, 0.55, foam);
    const ridgeMid = gs(0.35, 1.05, foam);
    const ridgePeak = gs(0.82, 1.75, foam);
    const crest0 = vec3(0.07, 0.36, 0.88).mul(ridgeLow).mul(0.85)
      .add(vec3(0.24, 0.76, 1.00).mul(ridgeMid).mul(1.15))
      .add(vec3(0.92, 0.98, 1.00).mul(ridgePeak).mul(1.45)).toVar();
    const specularWave = pow(clamp(gradMag.mul(0.42), 0.0, 1.0), 2.4).mul(0.65);
    crest0.addAssign(vec3(0.45, 0.85, 1.0).mul(specularWave));
    crest0.addAssign(vec3(0.68, 0.91, 1.0).mul(flashGlow));
    const crest = mix(crest0, vec3(crest0.z, crest0.y.mul(0.45), crest0.x), v[2].z);
    const tint = mix(tint0, vec3(tint0.z, tint0.y.mul(0.45), tint0.x), v[2].z);
    return vec4(refractedBg.add(tint).add(crest), activity);
  })();
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(base.index);
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('uv', base.getAttribute('uv'));
  geo.instanceCount = 2;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = m.name;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1e6 + 1;
  mesh.visible = false;
  return { mesh, slots, cap, geo };
}
