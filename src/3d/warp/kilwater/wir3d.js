// src/3d/warp/kilwater/wir3d.js — wir odlotu gracza stojący w 3D (kopia `dema/warp-kilwater-gemini/wir3d.js` bez zmian
// w liczbach; wdrożenie 2026-12-08). W grze (etap A) źródłem jest TYLKO wir zbierania skoku gracza (kilwaterGracza.js —
// rekordy dopisane przez gracza do klatki drobin „Nurtu” i od razu z niej wyjęte); wiry odlotów NPC zostają płaskie do
// etapu B (kilwater jednostek).
//
// Opis z dema:
//
// WIR ODLOTU STOJĄCY W 3D (uwaga użytkownika 2026-12-06: „wir jest płaski — przystosowany do kamery gry — postaw go tak,
// żeby wlatywać w jego środek w 3D”). Wir zbierania gry (src/3d/warp/sparkRecipes.js: sparksDepartGather) leży
// w płaszczyźnie gry — był rysowany dla kamery z góry. Tu ten sam wir STOI w poprzek kursu w punkcie skoku (oś
// createWarpDeparture gry: 4 L przed dziobem), w osi statku: drobiny krążą w płaszczyźnie prostopadłej do kursu
// (prawa burta × pion sceny) i spływają po spirali do osi, cofając się w głąb (lejek otwarty ku statkowi) — statek wlatuje
// w środek wiru. Pochylona kamera gry (ścięcie w macierzy rzutu Core3D) pokazuje pion, więc wir widać jako stojący pierścień.
//
// ŹRÓDŁO REKORDÓW: rekordy wiru gry z klatki drobin WarpNurt (gracz — wejscieGry.js, jednostki — arrivals.js gry) —
// wejscieGry.js zamienia je tu (`fromGameRecord`) i wyjmuje z klatki drobin gry (płaski wir się nie rysuje). Te same pola co
// wir gry: środek, kurs, promień koła (build), wiek, jasność (gatherGain · build · widoczność), barwy frakcji, grubość,
// migotanie, ziarno — wygląd drobin (smuga z migawki 0,03 s, profil, energia na długość) jak shader drobin gry
// (src/3d/warp/sparks.js), tylko tor w 3D.
//
// OBRAZ: jedna siatka (kwady-smugi instancji: rekord × K), bez stanu na GPU — tor drobiny ze wzoru (hasz indeksu + rekord +
// wiek). Smuga w pikselach kadru z rzutu głowy i ogona prawdziwą kamerą passa (cameraProjectionMatrix · modelViewMatrix —
// ścięcie pochylenia w macierzy; siatka w kamerze, mesh.position = kamera: dane względem niej, highPrecision). Pass gry
// (warstwa 0), test głębi bez zapisu, mieszanie One / One — jak drobiny gry.

import * as THREE from 'three/webgpu';
import {
  Fn, float, int, uint, vec2, vec3, vec4, uniform, uniformArray, instanceIndex, hash, positionGeometry, varyingProperty,
  exp, sqrt, max, min, clamp, mix, smoothstep, fract, step, sin, cos, length, abs, cameraProjectionMatrix, modelViewMatrix
} from 'three/tsl';

/** Strojenie wiru 3D (kształt lejka w promieniach koła R; obraz drobin jak drobiny gry — sparks.js: SPARK_VIEW). */
export const WIR3D = Object.freeze({
  cap: 64,             // rekordów na klatkę (gracz + jednostki sceny 2; odlot floty 60 vs 60 — test obciążenia)
  // LOD (test obciążenia floty, 2026-12-06): udział drobin rekordu = promień koła na ekranie / lodPx (od lodMin do 1) —
  // wir mały na ekranie (oddalona flota) rysuje mniej drobin
  lodPx: 140,
  lodMin: 0.2,
  K: 1536,             // drobin na rekord (wir gry: K presetu × frac 0,5 — ~1250 przy „ultra”)
  kRef: 2048,          // jasność × √(kRef / K) — jak drobiny gry
  ringIn: 0.6,         // narodziny na promieniu R · (ringIn … 1)
  mouth: -0.22,        // wylot lejka: drobiny rodzą się R · mouth przed płaszczyzną wiru (ku statkowi) …
  apex: 0.55,          // … i spływają do osi R · apex za nią (w głąb wiru, wzdłuż kursu)
  swirl: 0.85,         // obrotów w drodze do osi (wir gry: 0,6 — tu więcej, wir widać z boku)
  shutter: 0.03,       // [s] migawka smugi
  minPx: 1.1,          // pół-szerokość smugi — najmniej [px bufora]
  maxLenPx: 160,       // najdłuższa smuga [px]
  normPx: 26,          // energia rozłożona na długość smugi
  renderOrder: 19      // jak drobiny gry (przed błyskami warpa)
});
const STRIDE = 5;
const TAU = 6.283185307;

export class Vortex3D {
  constructor(opts = {}) {
    this.cap = opts.cap || WIR3D.cap;
    this.K = opts.K || WIR3D.K;
    this.count = 0;
    this.slots = uniformArray(Array.from({ length: this.cap * STRIDE }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4')
      .setName('wir3dSlots');
    this.U = {
      K: uniform(this.K, 'uint'),
      kGain: uniform(Math.sqrt(WIR3D.kRef / this.K)),
      zoom: uniform(0.1),                                   // px bufora na j. świata
      half: uniform(new THREE.Vector2(800, 450)),           // pół kadru [px bufora]
      shutter: uniform(WIR3D.shutter),
      minPx: uniform(WIR3D.minPx),
      maxLenPx: uniform(WIR3D.maxLenPx),
      normPx: uniform(WIR3D.normPx),
      shape: uniform(new THREE.Vector4(WIR3D.ringIn, WIR3D.mouth, WIR3D.apex, WIR3D.swirl))
    };
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setIndex(base.index);
    geo.setAttribute('position', base.getAttribute('position'));
    geo.instanceCount = this.K;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.geo = geo;
    this.material = buildVortexMaterial(this.slots, this.U);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'kilwater: wir 3D';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = WIR3D.renderOrder;
    this.mesh.visible = false;
    this.mesh.layers.set(0);
  }

  begin() { this.count = 0; }

  /**
   * Rekord wiru gry (pola rekordu drobin sparkRecipes.js: mode 1, dist 0, ring 1 — pozycje względem kamery, świat y w dół)
   * → rekord wiru 3D. Zwraca false, gdy brak miejsca.
   */
  fromGameRecord(r, zoomPx = 0) {
    if (this.count >= this.cap) return false;
    const frac = zoomPx > 0 ? Math.max(WIR3D.lodMin, Math.min(1, (r.R * zoomPx) / WIR3D.lodPx)) : 1;
    const A = this.slots.array;
    const o = this.count * STRIDE;
    const dl = Math.sqrt(r.dirX * r.dirX + r.dirY * r.dirY) || 1;
    A[o].set(r.x, -r.y, 0, r.seed || 0);
    A[o + 1].set(r.dirX / dl, -r.dirY / dl, r.R, r.age);
    A[o + 2].set(r.gain, r.size, r.life0, r.life1);
    A[o + 3].set(r.c0[0], r.c0[1], r.c0[2], r.flicker || 0);
    A[o + 4].set(r.c1[0], r.c1[1], r.c1[2], frac);
    this.count++;
    return true;
  }

  /** Po rekordach klatki: siatka w kamerze, liczba instancji, skala kadru. */
  commit(camX, camY, zoom, bufW, bufH) {
    const n = this.count;
    this.mesh.visible = n > 0;
    // liczba instancji ≥ K (przejście 1 ↔ > 1 przebudowuje potok) — przy 0 rekordów siatka ukryta
    this.geo.instanceCount = Math.max(1, n) * this.K;
    if (!n) return;
    this.mesh.position.set(camX, -camY, 0);
    this.mesh.updateMatrixWorld(true);
    this.U.zoom.value = Math.max(1e-5, zoom);
    this.U.half.value.set(Math.max(1, bufW) * 0.5, Math.max(1, bufH) * 0.5);
  }

  /** Rozgrzewka: siatka z jednym rekordem (wariant jak w biegu — liczba instancji ≥ 2). */
  warmupMeshes() {
    this.geo.instanceCount = this.K;
    return [this.mesh];
  }
}

/** Materiał wiru: graf RAZ (wartości w bloku rekordów i uniformach). */
function buildVortexMaterial(S, U) {
  const mat = new THREE.NodeMaterial();
  mat.name = 'kilwater: wir 3D';
  mat.transparent = true;
  mat.depthWrite = false;
  mat.depthTest = true;
  mat.lights = false;
  mat.fog = false;
  mat.forceSinglePass = true;
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.OneFactor;
  mat.blendDst = THREE.OneFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor;
  mat.blendDstAlpha = THREE.OneFactor;
  mat.blendEquation = THREE.AddEquation;
  mat.blendEquationAlpha = THREE.AddEquation;

  const vCol = varyingProperty('vec3', 'vWirCol');
  const vAlong = varyingProperty('float', 'vWirAlong');
  const vSide = varyingProperty('float', 'vWirSide');
  const vLen = varyingProperty('float', 'vWirLen');
  const vW = varyingProperty('float', 'vWirW');

  // Wierzchołki bez rozgałęzień (pułapka 39): zmienne przypisane w miejscu, wybór maską 0 / 1.
  mat.vertexNode = Fn(() => {
    const corner = positionGeometry.xy;                       // PlaneGeometry(1, 1): −0,5..0,5
    const rec = instanceIndex.div(U.K).toVar();
    const j = instanceIndex.sub(rec.mul(U.K)).toVar();
    const b = int(rec).mul(STRIDE).toVar();
    const a0 = S.element(b).toVar();
    const a1 = S.element(b.add(1)).toVar();
    const a2 = S.element(b.add(2)).toVar();
    const a3 = S.element(b.add(3)).toVar();
    const a4 = S.element(b.add(4)).toVar();
    const seed = uint(a0.w).toVar();
    const hb = j.mul(uint(8)).bitXor(seed.mul(uint(0x9E3779B1))).toVar();
    const h0 = hash(hb).toVar();
    const h2 = hash(hb.add(uint(2))).toVar();
    const h3 = hash(hb.add(uint(3))).toVar();
    const h5 = hash(hb.add(uint(5))).toVar();
    const h6 = hash(hb.add(uint(6))).toVar();
    const h7 = hash(hb.add(uint(7))).toVar();

    const C = a0.xyz.toVar();                                 // środek wiru względem kamery (scena: y w górę)
    const dir = vec3(a1.x, a1.y, 0.0).toVar();                // kurs (scena)
    const side = vec3(a1.y.negate(), a1.x, 0.0).toVar();      // burta (w płaszczyźnie gry)
    const R = a1.z.toVar();
    const age = a1.w.toVar();
    const period = max(mix(a2.z, a2.w, h2), 0.05).toVar();
    const u = fract(age.div(period).add(h0)).toVar();
    const uT = max(u.sub(U.shutter.div(period)), 0.0).toVar();
    const rr = R.mul(mix(U.shape.x, float(1.0), h3)).toVar();
    const th0 = h5.mul(TAU).toVar();
    // tor: koło w płaszczyźnie burta × pion, spirala do osi kursu, lejek od wylotu (ku statkowi) w głąb
    const posAt = (uu) => {
      const th = th0.add(U.shape.w.mul(uu).mul(TAU));
      const r = rr.mul(float(1.0).sub(uu));
      const al = R.mul(mix(U.shape.y, U.shape.z, uu));
      return C.add(dir.mul(al)).add(side.mul(cos(th).mul(r))).add(vec3(0.0, 0.0, sin(th).mul(r)));
    };
    const head = posAt(u).toVar();
    const tail = posAt(uT).toVar();
    // jasność jak wir gry (sparks.js, tryb INFLOW): narasta, przy osi jaśniej; migotanie stylu (piraci)
    const pulse = smoothstep(0.15, 0.45, fract(age.mul(h6.mul(16.0).add(8.0)).add(h7))).mul(0.75).add(0.25);
    const flick = float(1.0).sub(a3.w.mul(float(1.0).sub(pulse)));
    // LOD: drobiny ponad udział rekordu (a4.w — wir mały na ekranie) nie rysują się; jasność × √(1 / udział) — ta sama energia
    const use = step(float(j).add(0.5), float(U.K).mul(a4.w)).toVar();
    const I = smoothstep(0.0, 0.15, u).mul(float(1.0).sub(smoothstep(0.85, 1.0, u))).mul(u.mul(0.65).add(0.35))
      .mul(a2.x).mul(U.kGain).mul(flick).mul(use).div(sqrt(max(a4.w, 0.05))).toVar();
    const col = mix(a4.xyz, a3.xyz, u).toVar();

    // rzut głowy i ogona prawdziwą kamerą passa → piksele kadru
    const cH = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(head, 1.0))).toVar();
    const cT = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(tail, 1.0))).toVar();
    const pH = cH.xy.div(cH.w).mul(U.half).toVar();
    const pT = cT.xy.div(cT.w).mul(U.half).toVar();
    const d = pH.sub(pT).toVar();
    const Lw = length(d).toVar();
    const has = step(1.0e-3, Lw).toVar();
    const dirS = d.div(max(Lw, 1.0e-3)).mul(has).add(vec2(1.0, 0.0).mul(float(1.0).sub(has))).toVar();
    const perpS = vec2(dirS.y.negate(), dirS.x);
    const Lc = min(Lw, U.maxLenPx).toVar();
    const w = max(a2.y.mul(U.zoom), U.minPx).toVar();
    const alongQ = mix(w.negate(), Lc.add(w), corner.x.add(0.5)).toVar();
    const sideQ = corner.y.mul(2.0).mul(w).toVar();
    const q = pH.sub(dirS.mul(Lc)).add(dirS.mul(alongQ)).add(perpS.mul(sideQ)).toVar();
    const norm = float(1.0).div(sqrt(float(1.0).add(Lc.div(U.normPx))));
    vCol.assign(col.mul(I.mul(norm)));
    vAlong.assign(alongQ);
    vSide.assign(sideQ);
    vLen.assign(Lc);
    vW.assign(w);
    const on = step(1.0e-4, I).toVar();
    const clip = vec4(q.div(U.half).mul(cH.w), cH.z, cH.w);
    return mix(vec4(2.0, 2.0, 2.0, 1.0), clip, on);
  })();

  mat.fragmentNode = Fn(() => {
    const da = max(max(vAlong.negate(), vAlong.sub(vLen)), 0.0);
    const d2 = da.mul(da).add(vSide.mul(vSide)).div(max(vW.mul(vW), 1.0e-6));
    const prof = exp(d2.mul(-2.3));
    const taper = mix(float(0.16), float(1.0), clamp(vAlong.div(max(vLen, 1.0e-3)), 0.0, 1.0));
    return vec4(vCol.mul(prof).mul(taper), 0.0);
  })();
  return mat;
}

/**
 * Rekord wiru gry w klatce drobin (sparkRecipes.js: sparksDepartGather — tryb 1 INFLOW, bez nici: dist 0, całe koło).
 * Nić zwiastuna przylotu ma ring < 1 i dist > 0 — nie jest wirem.
 */
export function isGameVortexRecord(r) {
  return r.mode === 1 && !(r.dist > 0) && r.ring >= 0.999;
}
