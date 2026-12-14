// src/3d/warp/kilwater/lejekTSL.js — LEJEK KILWATERA: bryła refrakcji wokół toru lotu (TSL; demo `dema/warp-lejek.html`).
//
// Decyzja użytkownika 2026-12-14 („Lejek ze śladem”): kilwater skoku gracza staje się BRYŁĄ — przezroczystym lejkiem
// refrakcji wokół toru — a jego ślad idzie po prawdziwym, wygiętym torze. WYGLĄD JEST USTALONY (wzór Gemini przyjęty
// 2026-12-05…08: „wygląda super i nawet bym nie tonował w dół”) — nowa jest tylko geometria. Dlatego:
//   • pole wzoru to TA SAMA funkcja co tafla (`evaluateSpaceSurface` z kilwaterTSL.js — klin Kelvina, żyłki, ślad
//     środkowy, narastanie, osiadanie) z tymi samymi uniformami tafli (`U`), poza siłą i końcem klina (własne — tafla
//     w trybie „Lejek” ich nie rysuje) i efektami ładowania / kopu (na lejku zero — zostają na tafli);
//   • kolor, refrakcja z rozszczepieniem ×0,84 / ×1 / ×1,18, odcień, połysk i piana — kopia 1:1 fragmentu
//     `createWakePlaneMaterial` (kilwaterTSL.js), z kierunkiem refrakcji zawsze w osiach ekranu (jak `uOsEkranu` = 1:
//     J⁻¹ · spadek, długość przesunięcia ze wzoru). Bez nowych barw, świecenia i strojenia.
// GEOMETRIA: rura z pierścieni wzdłuż śladu (bufor `uTrail`: punkty względem początku siatki przy statku + s wzoru,
// styczne), przekrój — promień ramienia klina wzoru (+ zbocza; lejekSlad.js: promienLejka) w miejscu sW = s + przesunięcie
// osiadania, przez szerokość i ścieśnienie (U.uWideK, U.uWakeSqueeze). Siatka liczona w wierzchołkach z bufora (graf RAZ).
// WSPÓŁRZĘDNA WZORU NA ŚCIANCE: (s — wzdłuż toru [j. wzoru], u — w poprzek). u = rzut promienia przekroju na kierunek
// „w poprzek widoku” D (prostopadły do osi i do kierunku do kamery w przekroju): z zewnątrz lejek pokazuje klin wzoru
// od sylwetki do sylwetki (z góry D = prawa burta — obraz = tafla; z boku — klin z grubością), a u jest liniowe w ekranie,
// więc kierunek refrakcji z jakobianu jest gładki. Kamera W przekroju (wewnątrz lejka): D → prawa burta (kąt wokół osi:
// ramiona na lewej i prawej ściance, ślad środkowy u góry i u dołu tunelu). Ściany tylne — tylko z wnętrza (waga vIn).
// DWIE SIATKI na tej samej geometrii i tym samym grafie (dwa warianty materiału): ściany PRZEDNIE (zawsze) i TYLNE (tylko
// z kamerą w lejku albo przy nim — sterownik). Odrzucenie `Discard` w WGSL nie kończy pracy fragmentu (pułapka 13), więc
// tylne ściany jednej siatki DoubleSide liczyły całe pole wzoru także z zewnątrz (pomiar 5120 × 1440: ~+0,5 ms).
// RYSUNEK: pass Core3D `kilwater` (warstwa KILWATER_PLANE_LAYER — kopia tła pod passem gry), Z TESTEM GŁĘBI (wspólna
// głębia jednego świata: planeta bliżej kamery zasłania lejek), bez zapisu głębi; kadłub rysuje pass gry po nim (nie jest
// łamany). Pozycje świata: początek siatki (`mesh.position`, double) przy statku, bufor śladu — małe liczby (float32).
// Uniformy od zer (pułapka 46).

import * as THREE from 'three/webgpu';
import {
  Fn, If, Discard, abs, clamp, cos, cross, dot, float, int, length, max, min, normalize, positionGeometry, pow, screenUV,
  select, sin, smoothstep, sqrt, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, texture, dFdx, dFdy, frontFacing
} from 'three/tsl';
import { U, evaluateSpaceSurface, gs } from './kilwaterTSL.js';
import { LEJEK } from './lejekSlad.js';

const TAU = Math.PI * 2;

/** Uniformy lejka (własne). Wszystkie od zer albo wartości stałych (pułapka 46). */
export const UL = {
  // ślad: [0, N) — punkt (xyz względem początku siatki) + s wzoru; [N, 2N) — styczna (kierunek ruchu)
  uTrail: uniformArray(Array.from({ length: LEJEK.pierscienie * 2 }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName('lejekSlad'),
  uCamL: uniform(new THREE.Vector3(0, 0, 0)),   // kamera względem początku siatki [j. świata]
  uK: uniform(0),                               // skala wzoru [j. świata na j. wzoru] (długość kadłuba / 5,035)
  // pole wzoru na lejku: siła klina i jego koniec (tafla w trybie „Lejek” rysuje bez nich)
  uWakeStrength: uniform(0),
  uGrowEnd: uniform(-1e5),
  uGrowSoft: uniform(1),
  // stałe układu wzoru na ściance: P = (s, u) wprost (okręt wzoru w zerze, kurs wzdłuż osi s)
  uShipPos: uniform(new THREE.Vector2(0, 0)),
  uForward: uniform(new THREE.Vector2(1, 0)),
  uRight: uniform(new THREE.Vector2(0, 1)),
  // na lejku bez ładowania, kopu, błysku, fali doganiającej i podniesienia osiadania (zostają na tafli przy kadłubie)
  uZero: uniform(0),
  uZero2: uniform(new THREE.Vector2(0, 0))
};

/** Parametry pola wzoru na lejku: uniformy tafli (`U`) z podmianą siły / końca klina, układu wzoru i efektów przy kadłubie. */
const Q = Object.assign({}, U, {
  uShipPos: UL.uShipPos, uForward: UL.uForward, uRight: UL.uRight,
  uWakeStrength: UL.uWakeStrength, uGrowEnd: UL.uGrowEnd, uGrowSoft: UL.uGrowSoft,
  uOvertakeStrength: UL.uZero, uChargeTension: UL.uZero, uShockAlpha: UL.uZero, uFlashIntensity: UL.uZero,
  uKickFx: UL.uZero2, uSettle: UL.uZero2
});

/** Geometria rury: wierzchołek = (pierścień i, krok wokół j, 0); pozycję liczy shader z bufora śladu. */
export function geometriaLejka(N = LEJEK.pierscienie, M = LEJEK.wokol) {
  const nv = N * (M + 1);
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < N; i++) for (let j = 0; j <= M; j++) {
    const o = (i * (M + 1) + j) * 3;
    pos[o] = i; pos[o + 1] = j; pos[o + 2] = 0;
  }
  const idx = new Uint32Array((N - 1) * M * 6);
  let k = 0;
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * (M + 1) + j, b = a + 1, c = a + (M + 1), d = c + 1;
    // (a, b, c) — normalna na zewnątrz (θ od prawej burty ku górze, i wstecz toru)
    idx[k++] = a; idx[k++] = b; idx[k++] = c;
    idx[k++] = b; idx[k++] = d; idx[k++] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

/**
 * Materiał lejka (graf RAZ na wariant ścian). `backdrop` — Core3D.kilwaterBackdrop.texture (tło pod taflą: kopia przed
 * passem gry); `side` — THREE.FrontSide (ściany przednie) albo THREE.BackSide (tylne — waga vIn: tylko z kamerą w lejku).
 */
export function createLejekMaterial(backdrop, side = THREE.FrontSide, N = LEJEK.pierscienie, M = LEJEK.wokol) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = side === THREE.BackSide ? 'kilwater: lejek (tył)' : 'kilwater: lejek';
  m.transparent = false;                 // jak tafla: lista nieprzezroczystych z mieszaniem
  m.depthWrite = false;
  m.depthTest = true;                    // wspólna głębia: planeta bliżej kamery zasłania lejek
  m.side = side;
  m.lights = false;
  m.fog = false;
  m.blending = THREE.CustomBlending;     // jak tafla (NormalBlending wzoru: SrcAlpha, 1 − SrcAlpha; alfa celu bez zmian)
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.premultipliedAlpha = false;

  const vP = varyingProperty('vec2', 'vLejekP');     // (s, u) wzoru na ściance
  const vIn = varyingProperty('float', 'vLejekIn');  // kamera w przekroju (0 — z zewnątrz, 1 — w lejku)
  const T = UL.uTrail;
  m.positionNode = Fn(() => {
    const i = int(positionGeometry.x);
    const A = vec4(0.0).toVar();
    A.assign(T.element(i));
    const Tg = vec3(0.0).toVar();
    Tg.assign(normalize(T.element(i.add(N)).xyz));
    // promień przekroju [j. świata] (lejekSlad.js: promienLejka): ramię klina wzoru + zbocza, w miejscu sW = s + przesunięcie
    const sW = A.w.add(U.uWakeShift).toVar();
    const sB = max(0.0, float(2.4).sub(sW));
    const klin = float(0.38).add(sB.mul(0.202)).add(float(LEJEK.zbocza).mul(float(0.42).add(sB.mul(0.022))));
    const luk = sqrt(max(0.0, float(LEJEK.lukCzolo).sub(sW)).div(0.34)).add(LEJEK.lukGrzbiet).mul(gs(LEJEK.lukDo, LEJEK.lukOd, sW));
    const r = max(klin, luk).div(max(U.uWideK.mul(U.uWakeSqueeze), 1e-6)).mul(UL.uK).toVar();
    // przekrój: prawa burta Rh (poziomo), „góra” B; kąt θ od prawej burty ku górze
    const rh0 = cross(Tg, vec3(0.0, 0.0, 1.0));
    const Rh = rh0.div(max(length(rh0), 1e-6)).toVar();
    const Bv = cross(Rh, Tg).toVar();
    const th = positionGeometry.y.mul(TAU / M);
    const rho = Rh.mul(cos(th)).add(Bv.mul(sin(th))).mul(r).toVar();
    // kierunek w poprzek widoku D: z zewnątrz T × (kamera w przekroju), z wnętrza → prawa burta
    const c = UL.uCamL.sub(A.xyz).toVar();
    const cp = c.sub(Tg.mul(dot(c, Tg))).toVar();
    const cl = length(cp);
    const do0 = cross(Tg, cp);
    const Dout = do0.div(max(length(do0), 1e-6));
    const wIn = float(1.0).sub(smoothstep(r.mul(LEJEK.wnetrzeOd), r.mul(LEJEK.wnetrzeDo), cl)).toVar();
    const dm = Dout.mul(float(1.0).sub(wIn)).add(Rh.mul(wIn));
    const dl = length(dm);
    const D = select(dl.greaterThan(1e-3), dm.div(max(dl, 1e-6)), Rh);
    vP.assign(vec2(A.w, dot(rho, D).div(max(UL.uK, 1e-6))));
    vIn.assign(wIn);
    return A.xyz.add(rho);
  })();

  // baza tekstury z jawnym UV (pułapka 7), próbki .sample(uv).level(0) — jak tafla
  const bg = texture(backdrop, vec2(0.0, 0.0));
  const bgAt = (q) => bg.sample(clamp(q, 0.001, 0.999)).level(0);
  m.colorNode = Fn(() => {
    // ---- kopia fragmentu tafli (createWakePlaneMaterial); różnice: P = (s, u) ze ścianki, refrakcja w osiach ekranu,
    //      ściany tylne × vIn ----
    const P = vec2(vP).toVar();
    const eps = 0.16;
    const c0 = evaluateSpaceSurface(P, Q).toVar();
    const dH = vec4(0.0).toVar();
    dH.assign(vec4(dFdx(c0.x), dFdy(c0.x), dFdx(c0.z), dFdy(c0.z)));
    const dP = vec4(0.0).toVar();
    dP.assign(vec4(dFdx(P), dFdy(P)));
    const det = dP.x.mul(dP.w).sub(dP.y.mul(dP.z)).toVar();
    const inv = float(1.0).div(select(abs(det).lessThan(1e-12), float(1e-12), det)).toVar();
    const gT = vec2(dH.x.mul(dP.w).sub(dP.y.mul(dH.y)), dP.x.mul(dH.y).sub(dH.x.mul(dP.z))).mul(inv).toVar();
    const gR = vec2(dH.z.mul(dP.w).sub(dP.y.mul(dH.w)), dP.x.mul(dH.w).sub(dH.z.mul(dP.z))).mul(inv).toVar();
    const busy = abs(c0.x).add(abs(c0.y)).add(abs(c0.z)).add(length(gT)).add(length(gR)).greaterThanEqual(0.002);
    If(U.uLod.lessThan(1.5).or(U.uLod.lessThan(2.5).and(busy)), () => {
      const cx = evaluateSpaceSurface(P.add(vec2(eps, 0.0)), Q).toVar();
      const cz = evaluateSpaceSurface(P.add(vec2(0.0, eps)), Q).toVar();
      gT.assign(vec2(cx.x.sub(c0.x), cz.x.sub(c0.x)).div(eps));
      gR.assign(vec2(cx.z.sub(c0.z), cz.z.sub(c0.z)).div(eps));
    });
    const gradWorld = gT.add(gR).toVar();
    const gradAll = length(gradWorld).toVar();
    const gradMag = length(gT).toVar();
    const foam = c0.y.mul(U.uUserWake).toVar();
    // ściany tylne (od wnętrza lejka) tylko z kamerą w lejku — z zewnątrz rysuje się bliższa połowa (jedna warstwa)
    const face = select(frontFacing, float(1.0), vIn);
    const activity = gs(0.0025, 0.035, gradAll.mul(U.uUserRefraction).add(foam)).mul(U.uVis).mul(face).toVar();
    If(activity.lessThanEqual(0.001), () => { Discard(); });
    // długość przesunięcia jak we wzorze (sufit 0,065 kadru), kierunek: J⁻¹ · spadek w osiach ekranu [px, y w górę —
    // dFdy TSL to −dpdy, pułapka 26] → UV z y w dół; zdegenerowany jakobian — bez przesunięcia
    const ol = min(gradAll.mul(0.021).mul(U.uUserRefraction).mul(U.uRefrK), 0.065).toVar();
    const off = vec2(0.0).toVar();
    If(abs(det).greaterThan(1e-12), () => {
      const sx = dP.w.mul(gradWorld.x).sub(dP.z.mul(gradWorld.y)).mul(inv);
      const sy = dP.x.mul(gradWorld.y).sub(dP.y.mul(gradWorld.x)).mul(inv);
      const sl = length(vec2(sx, sy)).toVar();
      If(sl.greaterThan(1e-9), () => { off.assign(vec2(sx, sy.negate()).div(sl).mul(ol)); });
    });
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
    return vec4(refractedBg.add(waterTint).add(crestColor), activity);
  })();
  return m;
}

/** Siatki lejka na wspólnej geometrii: { przod, tyl } (warstwę i widoczność ustawia sterownik). */
export function createLejekMeshes(backdrop) {
  const geo = geometriaLejka();
  const przod = new THREE.Mesh(geo, createLejekMaterial(backdrop, THREE.FrontSide));
  przod.name = 'kilwater: lejek';
  przod.frustumCulled = false;
  przod.renderOrder = -9e5;              // po tafli (−1e6) w tym samym passie
  const tyl = new THREE.Mesh(geo, createLejekMaterial(backdrop, THREE.BackSide));
  tyl.name = 'kilwater: lejek (tył)';
  tyl.frustumCulled = false;
  tyl.renderOrder = -9.5e5;              // ściany dalsze przed bliższymi
  return { przod, tyl };
}
